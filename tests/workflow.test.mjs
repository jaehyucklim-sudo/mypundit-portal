import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createWorkflow} from '../server/workflow.mjs';
import {workbookExcel,importSheet} from '../server/excel.mjs';
import * as XLSX from '../public/vendor/xlsx.mjs';
const seed=JSON.parse(await readFile(new URL('../public/workflow-seed.json',import.meta.url),'utf8'));
const pwd='LocalTest!2026';
async function setup(){const e=await createWorkflow({seed,defaultPassword:pwd});const admin=(await e.api('login',{login:'admin',password:pwd})).token;const user=await e.api('account_create',{name:'로컬 검증 고객',email:'local-test@example.test',password:pwd,staff_id:2,business_year:2026,kind:'REGULAR'},admin);const customer=(await e.api('login',{login:user.login,password:pwd})).token;const cid=(await e.api('cases',{},customer))[0].id;return {e,admin,customer,user,cid,call:(action,v={},actor=admin)=>e.api(action,{case_id:cid,...v},actor)};}
test('whole workflow: quote → deposit → workbook/documents → return → signature → balance → completion',async()=>{
 const {e,admin,customer,cid,call}=await setup();
 await assert.rejects(call('workbook_submit',{},customer));
 let q=await call('quote_save',{items:[{name:'서비스',scope:'본인',quantity:1,unit_price:1000}],deposit:550});
 await call('quote_send',{revision:q.revision});
 assert.equal((await e.api('local_mail')).length,2);
 let ctx=await call('case',{},customer),r=ctx.reviews[0];
 await assert.rejects(call('review_action',{id:r.id,revision:r.revision,decision:'approve',consents:{terms:false}},customer));
 await call('receipt_save',{kind:'NONE',revision:0},customer);
 await call('review_action',{id:r.id,revision:r.revision,decision:'approve',consents:{terms:true,privacy:true}},customer);
 assert.equal((await call('case',{},customer)).case.stage,'DEPOSIT');
 const p=await call('payment_save',{installment:'DEPOSIT',payer:'테스트',amount:550,paid_date:'2026-12-11'},customer);
 await call('payment_save',{...p,status:'CONFIRMED'});
 assert.equal((await call('case',{},customer)).workbook_access.allowed,true);
 ctx=await call('case',{},customer);const template=await call('templates',{},customer);
 for(const p of ctx.people)for(const d of template.sections.filter(d=>d.roles.includes(p.role)))for(const y of ctx.case.collection_years)await call('workbook_save',{person_id:p.id,tax_year:y,section_key:d.key,revision:0,body:{applicable:false,rows:[]}},customer);
 await call('workbook_submit',{},customer);r=(await call('case')).reviews[0];await call('review_action',{id:r.id,revision:r.revision,decision:'approve'});
 await call('checklist_apply',{items:[{name:'자료',selected:true}]});
 const source=await call('upload',{category:'SOURCE',file:new File(['test'],'source.txt',{type:'text/plain'})},customer);
 await call('documents_submit',{},customer);r=(await call('case')).reviews[0];
 await call('review_action',{id:r.id,revision:r.revision,decision:'changes',comment:'자료 보완'});
 assert.equal((await call('case',{},customer)).case.stage,'DOCUMENTS');
 const replacement=await call('upload',{category:'SOURCE',previous_id:source.id,file:new File(['updated'],'source.txt',{type:'text/plain'})},customer);
 assert.equal(replacement.version,2);
 await call('documents_submit',{},customer);r=(await call('case')).reviews[0];
 await assert.rejects(call('review_action',{id:r.id,revision:r.revision,decision:'approve'}));
 const check=(await call('case')).checklist[0];await call('checklist_save',{...check,status:'APPROVED',file_ids:[replacement.id]});
 await call('review_action',{id:r.id,revision:r.revision,decision:'approve'});
 assert.equal((await call('case')).case.stage,'PREPARATION');
 const pdf=()=>new File(['%PDF-1.4\nLOCAL TEST'],'local.pdf',{type:'application/pdf'});
 const review=await call('upload',{category:'REVIEW',file:pdf()});assert.equal((await call('files',{},customer)).some(f=>f.id===review.id),false);
 await call('file_edit',{id:review.id,mode:'publish',public_customer:1});r=(await call('case',{},customer)).reviews[0];
 assert.equal((await call('case',{},customer)).case.stage,'RETURN_CHECK');
 await call('review_action',{id:r.id,revision:r.revision,decision:'approve'},customer);
 const sign=await call('upload',{category:'SIGN',file:pdf()}),sign2=await call('upload',{category:'SIGN',file:pdf()});
 await call('upload',{category:'SIGNED',file:pdf(),source_file_id:sign.id},customer);
 assert.equal((await call('case')).case.stage,'SIGNATURE');await call('upload',{category:'SIGNED',file:pdf(),source_file_id:sign2.id},customer);assert.equal((await call('case')).case.stage,'BALANCE');
 await call('balance_quote_issue',{items:[{name:'서비스',scope:'본인',quantity:1,unit_price:1200}],reason:'추가 서비스'});
 const balance=await call('payment_save',{installment:'BALANCE',payer:'테스트',amount:770,paid_date:'2026-12-11'},customer);await call('payment_save',{...balance,status:'CONFIRMED'});
 assert.equal((await call('case')).case.stage,'FILING');
 for(const category of ['FINAL','PROOF']){const f=await call('upload',{category,file:pdf()});await call('file_edit',{id:f.id,mode:'publish',public_customer:1});}
 await call('filing_save',{tax_year:2025,person_id:ctx.people[0].id,fbar_bsa_id:'LOCAL-TEST-001',fbar_filing_name:'LOCAL FBAR',fbar_status:'Acknowledged'});
 ctx=await call('case');await call('complete',{revision:ctx.case.revision});
 assert.equal((await call('case',{},customer)).case.stage,'COMPLETED');
 assert.equal((await call('case',{},customer)).filings[0].fbar_details.bsa_id,'LOCAL-TEST-001');
 await assert.rejects(call('upload',{category:'FINAL',file:pdf()}));
 const exported=workbookExcel(e.exportState().cases[cid]),book=XLSX.read(exported,{type:'buffer'});assert.equal(book.SheetNames.length,template.sections.length);
 assert.ok((await call('events')).length>25);
});
test('account isolation, messages, revision conflicts, preview read only, password reset and one-time links',async()=>{
 const {e,admin,customer,user,cid,call}=await setup();
 await call('note_save',{visibility:'CUSTOMER',body:'고객 문의'},customer);await call('note_save',{visibility:'INTERNAL',body:'내부 메모'});
 assert.equal((await call('messages')).length,1);assert.equal((await call('case',{},customer)).notes.length,1);
 await assert.rejects(e.api('case',{case_id:35},customer));
 await assert.rejects(e.api('note_save',{case_id:cid,body:'preview'},admin,cid));
 const c=await call('case');await call('case_rename',{name:'변경',revision:c.case.revision});await assert.rejects(call('case_rename',{name:'충돌',revision:c.case.revision}),/새로고침/);
 await assert.rejects(e.api('login',{login:user.login,password:'wrong'}));
 await e.api('password',{current:pwd,password:'ChangedLocal!2026'},customer);await assert.rejects(e.api('login',{login:user.login,password:pwd}));
 await e.api('reset_request',{email:user.email});const mail=(await e.api('local_mail'))[0],token=new URL(mail.href,'http://localhost').searchParams.get('reset');
 await e.api('reset_password',{token,password:pwd});await assert.rejects(e.api('reset_password',{token,password:pwd}));
 assert.ok((await e.api('login',{login:user.login,password:pwd})).token);
});
test('all captured cases have independent people/workbooks and server persistence survives restart',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'mypundit-workflow-test-'));
 try{let e=await createWorkflow({seed,directory:dir,defaultPassword:pwd}),a=(await e.api('login',{login:'admin',password:pwd})).token;
 for(const c of await e.api('cases',{},a)){const ctx=await e.api('case',{case_id:c.id},a);assert.ok(ctx.people.length);for(const key of Object.keys(e.exportState().cases[c.id].workbooks))assert.ok(ctx.people.some(p=>String(p.id)===key.split(':')[0]));}
 const uploaded=await e.api('upload',{case_id:35,category:'SOURCE',file:new File(['PERSISTED_FILE_BYTES'],'새자료.txt',{type:'text/plain'})},a);await e.api('note_save',{case_id:35,visibility:'CUSTOMER',body:'PERSISTENCE_TEST'},a);e=await createWorkflow({seed,directory:dir,defaultPassword:pwd});a=(await e.api('login',{login:'admin',password:pwd})).token;assert.equal((await e.api('messages',{case_id:35},a))[0].body,'PERSISTENCE_TEST');assert.equal((await e.file({case_id:35,id:uploaded.id,token:a})).bytes.toString(),'PERSISTED_FILE_BYTES');
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('documents and workbook must both be submitted and approved; withdrawal reopens the correct step',async()=>{
 const {call,customer}=await setup();
 await call('quote_save',{items:[{name:'서비스',quantity:1,unit_price:1000}],deposit:100});await call('quote_send');let r=(await call('case')).reviews[0];
 await call('review_action',{id:r.id,revision:r.revision,decision:'approve',consents:{terms:true,privacy:true}},customer);
 await call('payment_save',{installment:'DEPOSIT',payer:'테스트',amount:100,paid_date:'2026-12-11',status:'CONFIRMED'});
 await call('upload',{category:'SOURCE',file:new File(['test'],'test.txt')},customer);await call('documents_submit',{},customer);
 assert.equal((await call('case')).case.stage,'WORKBOOK');r=(await call('case')).reviews[0];
 await call('review_action',{id:r.id,revision:r.revision,decision:'withdraw'},customer);assert.equal((await call('case')).reviews[0].status,'WITHDRAWN');
 await call('documents_submit',{},customer);r=(await call('case')).reviews[0];await call('review_action',{id:r.id,revision:r.revision,decision:'approve'});
 assert.equal((await call('case')).case.stage,'WORKBOOK');
 const ctx=await call('case'),template=await call('templates');
 for(const p of ctx.people)for(const d of template.sections.filter(d=>d.roles.includes(p.role)))for(const y of ctx.case.collection_years)await call('workbook_save',{person_id:p.id,tax_year:y,section_key:d.key,revision:0,body:{applicable:false,rows:[]}},customer);
 await call('workbook_submit',{},customer);assert.equal((await call('case')).case.stage,'REVIEW');r=(await call('case')).reviews[0];await call('review_action',{id:r.id,revision:r.revision,decision:'approve'});
 assert.equal((await call('case')).case.stage,'PREPARATION');await assert.rejects(call('person_save',{name:'잠금',role:'DEPENDENT'},customer));
});
test('original stock and PFIC Excel templates import real rows and dates',async()=>{
 const template=seed.cases['35'].templates;
 for(const [action,filename] of [['stocks_import','Stock_Coin_template.xlsx'],['pfic_import','PFIC_template.xlsx']]){
  const bytes=await readFile(new URL('../public/sub/portal/app/downloads/'+filename,import.meta.url));
  const book=XLSX.read(bytes,{type:'buffer'}),sheet=book.Sheets[book.SheetNames[0]],rows=XLSX.utils.sheet_to_json(sheet,{header:1,defval:''});
  const title=action==='stocks_import'?'주식명 / 가상화폐명':'최초취득일/매수일',start=rows.findIndex(r=>r.some(v=>String(v).includes(title)))+2;
  assert.ok(start>=2);XLSX.utils.sheet_add_aoa(sheet,action==='stocks_import'?[['LOCAL ASSET',2,45000,45500,100,150,'',3,'USD','검증']]:[['LOCAL FUND',45000,2,100,'','매도',45500,1,150]],{origin:start});
  const result=await importSheet(action,new File([XLSX.write(book,{type:'buffer',bookType:'xlsx'})],filename),template);
  const row=result.rows.find(r=>r.asset?.startsWith('LOCAL'));assert.ok(row);assert.match(row.acquired,/^2023-/);assert.equal(row.quantity,'2');
 }
});
