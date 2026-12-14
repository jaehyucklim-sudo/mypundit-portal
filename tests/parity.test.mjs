import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createWorkflow} from '../server/workflow.mjs';
import {workbookExcel} from '../server/excel.mjs';
import * as XLSX from '../public/vendor/xlsx.mjs';
const seed=JSON.parse(await readFile(new URL('../public/workflow-seed.json',import.meta.url),'utf8'));
const password='ParityTest!2026';
async function setup(kind='REGULAR'){
 const e=await createWorkflow({seed,defaultPassword:password}),admin=(await e.api('login',{login:'admin',password})).token;
 const user=await e.api('account_create',{name:'동작 검증',email:'parity@example.test',password,staff_id:2,business_year:2026,kind},admin);
 const customer=(await e.api('login',{login:user.login,password})).token,cid=(await e.api('cases',{},customer))[0].id;
 const call=(action,data={},actor=admin,options={})=>e.api(action,{case_id:cid,...data},actor,'',options);
 return {e,admin,customer,user,cid,call};
}
async function openWorkbook(t){await t.call('quote_save',{items:[{name:'검증 서비스',quantity:1,unit_price:1000}],deposit:0});await t.call('quote_send');const r=(await t.call('case')).reviews[0];await t.call('review_action',{id:r.id,revision:r.revision,decision:'approve',consents:{terms:true,privacy:true}},t.customer);}
const pdf=(name='test.pdf')=>new File(['%PDF-1.4\nPARITY'],name,{type:'application/pdf'});
test('revised quote sends a new customer-visible version, preserves old snapshot and 0% VAT',async()=>{
 const t=await setup();let q=await t.call('quote_save',{items:[{name:'서비스',quantity:1,unit_price:1000}],vat_rate:0,deposit:200});assert.equal(q.total,1000);await t.call('quote_send');
 let r=(await t.call('case')).reviews[0];await t.call('review_action',{id:r.id,revision:r.revision,decision:'changes',comment:'금액 수정'},t.customer);
 const result=await t.call('quote_save',{revision:q.revision,revise_sent_id:q.id,items:[{name:'서비스',quantity:1,unit_price:2000}],vat_rate:0,deposit:300});assert.equal(result.mailed,true);
 q=await t.call('quote',{},t.customer);assert.equal(q.total,2000);assert.equal(q.sent,1);assert.equal(q.version,2);assert.equal(q.vat_rate,0);
 const ctx=await t.call('case');assert.equal(ctx.reviews[0].status,'RESUBMITTED');assert.equal(ctx.reviews[1].snapshot.total,1000);
 await assert.rejects(t.call('quote_save',{revision:1,revise_sent_id:q.id,items:q.items}),/다른 화면|최신/);
 r=ctx.reviews[0];await t.call('review_action',{id:r.id,revision:r.revision,decision:'approve',consents:{terms:true,privacy:true}},t.customer);assert.equal((await t.call('case')).case.stage,'DEPOSIT');
});
test('personal import fills only blanks from same-kind earlier case and only primary/spouse',async()=>{
 const t=await setup();await openWorkbook(t);
 async function previous(kind,year,first){const c=await t.e.api('case_save',{customer_id:t.user.id,name:'이전 '+kind,business_year:year,kind},t.admin);const state=t.e.exportState();const person=state.cases[c.id].context.people[0];await t.e.api('payment_save',{case_id:c.id,installment:'DEPOSIT',amount:1,payer:'test',paid_date:'2026-12-11',status:'CONFIRMED'},t.admin);return {c,person,first};}
 // Seed controlled prior workbook states, then exercise the exact customer import request.
 const older=await previous('REGULAR',2024,'SAME_KIND'),different=await previous('SDOP',2025,'WRONG_KIND'),state=t.e.exportState();
 for(const v of [older,different])state.cases[v.c.id].workbooks[`${v.person.id}:${v.c.collection_years[0]}:personal`]={revision:1,body:{applicable:true,rows:[{personal_4:v.first,personal_5:'OLD_NAME'}]}};
 const e=await createWorkflow({seed:state,defaultPassword:password}),customer=(await e.api('login',{login:t.user.login,password})).token;
 const ctx=await e.api('case',{case_id:t.cid},customer),person=ctx.people[0];await e.api('migrate_workbooks',{workbooks:{[t.cid]:{workbooks:{[person.id+':2025:personal']:{revision:1,body:{applicable:true,rows:[{personal_4:'KEEP_CURRENT'}]}}}}}},customer);
 const result=await e.api('workbook_import',{case_id:t.cid,person_id:person.id,tax_year:2025,section_key:'personal'},customer),w=await e.api('workbook',{case_id:t.cid,person_id:person.id,tax_year:2025,section_key:'personal'},customer);
 assert.equal(result.source_year,2024);assert.equal(w.body.rows[0].personal_4,'KEEP_CURRENT');assert.equal(w.body.rows[0].personal_5,'OLD_NAME');assert.deepEqual(result.roles,['주신고인']);
 assert.deepEqual((await e.api('workbook_import',{case_id:t.cid,person_id:person.id,tax_year:2025,section_key:'personal'},customer)).roles,[]);
});
test('guide response updates every field and rejects stale parallel edits without overwriting',async()=>{
 const t=await setup(),ctx=await t.call('case'),payload={section:'personal',guide:'개별 안내',common:'공통 안내',sections:{personal:'개인 안내'},required:{personal:true},previous_common:ctx.guide_default,previous_sections:ctx.section_defaults,previous_required:ctx.section_required,previous:''};
 const r=await t.call('worksheet_guide_save',payload);assert.deepEqual(r,{guide:'개별 안내',common:'공통 안내',sections:{personal:'개인 안내'},required:{personal:true}});
 await assert.rejects(t.call('worksheet_guide_save',{...payload,common:'충돌'}),/다른 화면/);assert.equal((await t.call('case')).guide_default,'공통 안내');
});
test('saved signed PDF can be signed again while linking to its original signing target',async()=>{
 const t=await setup(),source=await t.call('upload',{category:'SIGN',file:pdf()}),first=await t.call('upload',{category:'SIGNED',source_file_id:source.id,file:pdf('test_서명.pdf')},t.customer),second=await t.call('upload',{category:'SIGNED',source_file_id:first.id,file:pdf('test_서명2.pdf')},t.customer);
 assert.equal(second.source_file_id,source.id);assert.equal(second.signed_from_id,first.id);assert.ok((await t.e.file({id:second.id,case_id:t.cid,token:t.customer})).bytes.length);
 await t.call('upload',{category:'SIGN',previous_id:source.id,file:pdf('replacement.pdf')});await assert.rejects(t.call('upload',{category:'SIGNED',source_file_id:first.id,file:pdf()},t.customer),/현재 서명 대상/);
});
test('Excel contains multiple vehicles, extra rental/business items and the original four PFIC years',async()=>{
 const t=await setup('SFOP');await openWorkbook(t);const ctx=await t.call('case'),p=ctx.people[0];
 await t.call('workbook_save',{person_id:p.id,tax_year:2025,section_key:'business',revision:0,body:{applicable:true,rows:[{business_2:'사업체',business_5:'본인',vehicles:[{vehicle_21:'CAR_ONE',vehicle_31:'100'},{vehicle_21:'CAR_TWO',vehicle_31:'200'}],extra:[{kind:'expense',name:'EXTRA_COST',amount:'300'}]}]}},t.customer);
 await t.call('workbook_save',{person_id:p.id,tax_year:2022,section_key:'pfic',revision:0,body:{applicable:false,rows:[]}},t.customer);
 const book=XLSX.read(workbookExcel(t.e.exportState().cases[t.cid]),{type:'buffer'}),text=JSON.stringify(book.SheetNames.map(name=>XLSX.utils.sheet_to_json(book.Sheets[name],{header:1})));
 for(const value of ['CAR_ONE','CAR_TWO','EXTRA_COST','2022'])assert.ok(text.includes(value),value);
 await assert.rejects(t.call('workbook_save',{person_id:p.id,tax_year:2021,section_key:'pfic',revision:0,body:{applicable:false,rows:[]}},t.customer),/연도/);
});
test('receipt proof is excluded from document submission and admin confirmation retains request details',async()=>{
 const t=await setup();await openWorkbook(t);
 const proof=await t.call('upload',{category:'SOURCE',folder:'증빙 발행 요청',file:pdf('사업자등록증.pdf')},t.customer);assert.equal(proof.receipt_attachment,1);
 const receipt=await t.call('receipt_save',{kind:'TAX',file_id:proof.id,revision:0},t.customer);await assert.rejects(t.call('documents_submit',{},t.customer),/자료를 먼저/);
 const confirmed=await t.call('receipt_save',{mode:'confirm',revision:receipt.revision,status:'CONFIRMED',note:'확인'});assert.equal(confirmed.kind,'TAX');assert.equal(confirmed.file_id,proof.id);
 const normal=await t.call('upload',{category:'SOURCE',file:new File(['source'],'source.txt')},t.customer);await t.call('documents_submit',{},t.customer);
 const review=(await t.call('case')).reviews.find(r=>r.target_type==='DOCUMENTS');assert.deepEqual(review.snapshot.file_ids,[normal.id]);
 const files=await t.call('files',{},t.customer);assert.deepEqual(files.filter(f=>!f.receipt_attachment).map(f=>f.id),[normal.id]);
});
test('historical events survive existing state upgrade; new events use source action names and no-op migration stays silent',async()=>{
 const t=await setup();assert.ok((await t.e.api('events',{case_id:35},t.admin)).length>=46);
 await t.call('note_save',{visibility:'CUSTOMER',body:'검증'},t.customer);const before=await t.call('events');assert.equal(before[0].event,'note_saved');await t.call('migrate_workbooks',{workbooks:{}});assert.equal((await t.call('events')).length,before.length);
 const state=t.e.exportState();state.cases['35'].events=[];const dir=await mkdtemp(join(tmpdir(),'mypundit-history-'));
 try{await createWorkflow({seed:state,directory:dir,defaultPassword:password});const e=await createWorkflow({seed,directory:dir,defaultPassword:password});assert.ok(e.exportState().cases['35'].events.length>=46);const again=await createWorkflow({seed,directory:dir,defaultPassword:password});assert.equal(again.exportState().cases['35'].events.length,e.exportState().cases['35'].events.length);}finally{await rm(dir,{recursive:true,force:true});}
});
test('request retry is exactly-once for create/upload and conflicting key reuse is rejected',async()=>{
 const t=await setup();const payload={visibility:'CUSTOMER',body:'one message'},options={key:'same-request'};
 const [a,b]=await Promise.all([t.call('note_save',payload,t.customer,options),t.call('note_save',payload,t.customer,options)]);assert.equal(a.id,b.id);assert.equal((await t.call('messages')).length,1);
 await assert.rejects(t.call('note_save',{...payload,body:'different'},t.customer,options),/같은 요청 번호/);
 const upload={category:'SOURCE',file:new File(['retry bytes'],'retry.txt')},u1=await t.call('upload',upload,t.customer,{key:'upload-key'}),u2=await t.call('upload',upload,t.customer,{key:'upload-key'});assert.equal(u1.id,u2.id);assert.equal((await t.call('files')).length,1);
});
test('session and successful request retry survive server restart',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'mypundit-session-'));
 try{let e=await createWorkflow({seed,directory:dir,defaultPassword:password});const token=(await e.api('login',{login:'admin',password})).token,result=await e.api('note_save',{case_id:35,body:'Restart once',visibility:'CUSTOMER'},token,'',{key:'restart'});e=await createWorkflow({seed,directory:dir,defaultPassword:password});assert.equal((await e.api('session',{},token)).actor.login,'admin');assert.equal((await e.api('note_save',{case_id:35,body:'Restart once',visibility:'CUSTOMER'},token,'',{key:'restart'})).id,result.id);await e.api('logout',{},token);await assert.rejects(e.api('session',{},token),/로그인/);}finally{await rm(dir,{recursive:true,force:true});}
});
test('financial import retains account identity, clears yearly amounts, updates saved status and checks revisions',async()=>{
 const t=await setup('SDOP');await openWorkbook(t);let state=t.e.exportState();state.cases[t.cid].context.case.collection_years=[2025,2024];t.e=await createWorkflow({seed:state,defaultPassword:password});t.admin=(await t.e.api('login',{login:'admin',password})).token;t.customer=(await t.e.api('login',{login:t.user.login,password})).token;t.call=(a,v={},token=t.admin)=>t.e.api(a,{case_id:t.cid,...v},token);const ctx=await t.call('case'),p=ctx.people[0],base={person_id:p.id,section_key:'financial'};
 await t.call('workbook_save',{...base,tax_year:2024,revision:0,body:{applicable:true,rows:[{institution:'은행',currency:'KRW',account_number:'123-456',maximum:'999',interest:'111'},{institution:'은행',currency:'KRW',account_number:'777',maximum:'800'}]}},t.customer);
 await t.call('workbook_save',{...base,tax_year:2025,revision:0,body:{applicable:true,rows:[{institution:'은행',currency:'KRW',account_number:'123456',maximum:'KEEP'}]}},t.admin).catch(()=>{});
 // Save a valid current-year amount and verify normalized duplicate matching.
 await t.call('workbook_save',{...base,tax_year:2025,revision:0,body:{applicable:true,rows:[{institution:'은행',currency:'KRW',account_number:'123456',maximum:'500'}]}},t.customer);
 const w=await t.call('workbook_import',{person_id:p.id,tax_year:2025,revision:1},t.customer);assert.equal(w.imported,1);assert.equal(w.body.rows[0].maximum,'500');assert.equal(w.body.rows[1].maximum,'');assert.ok((await t.call('workbook_status')).some(x=>x.tax_year===2025&&x.section_key==='financial'));
 await assert.rejects(t.call('workbook_import',{person_id:p.id,tax_year:2025,revision:1},t.customer),/다른 화면/);
});
test('required input errors identify the row/field and leave both values and revision intact',async()=>{
 const t=await setup();await openWorkbook(t);const p=(await t.call('case')).people[0],payload={person_id:p.id,tax_year:2025,section_key:'financial',revision:0,body:{applicable:true,rows:[{institution:'은행',account_number:'123',currency:'KRW',maximum:'100'}]}};
 const w=await t.call('workbook_save',payload,t.customer);assert.equal(w.revision,1);
 await assert.rejects(t.call('workbook_save',{...payload,revision:1,body:{applicable:true,rows:[{institution:'',account_number:'123',currency:'KRW',maximum:'BAD'}]}},t.customer),error=>error.status===422&&!!error.fields['0.institution']&&!!error.fields['0.maximum']);
 const unchanged=await t.call('workbook',payload,t.customer);assert.equal(unchanged.revision,1);assert.equal(unchanged.body.rows[0].maximum,'100');
 await assert.rejects(t.call('workbook_save',{person_id:p.id,tax_year:2025,section_key:'travel',revision:0,body:{applicable:true,rows:[{arrival:'2025-02-30',departure:'2025-03-01'}]}},t.customer),error=>!!error.fields['0.arrival']);
});
test('all report types isolate years and family records; deleted cases disappear and reject stale access',async()=>{
 const t=await setup();for(const kind of ['REGULAR','SFOP','SDOP','DFSP']){const c=await t.e.api('case_save',{customer_id:t.user.id,name:kind,business_year:2027,kind},t.admin),ctx=await t.e.api('case',{case_id:c.id},t.customer),defs=await t.e.api('templates',{case_id:c.id},t.customer);assert.deepEqual(c.collection_years,[2026]);assert.equal(defs.kind,kind);assert.deepEqual(defs.pfic_years,['SFOP','SDOP'].includes(kind)?[2023,2024,2025,2026]:[2026]);assert.equal(ctx.people.length,2);await t.e.api('case_delete',{case_id:c.id,revision:c.revision},t.admin);assert.equal((await t.e.api('cases',{},t.customer)).some(x=>x.id===c.id),false);await assert.rejects(t.e.api('case',{case_id:c.id},t.customer),/접근/);assert.ok(t.e.exportState().cases[c.id].context.case.deleted_at);}
});
test('multiple published returns stay together in review snapshot; guide conflict preserves latest value',async()=>{
 const t=await setup();const a=await t.call('upload',{category:'REVIEW',file:pdf('first.pdf')}),b=await t.call('upload',{category:'REVIEW',file:pdf('second.pdf')});
 await t.call('file_edit',{id:a.id,mode:'publish',public_customer:1});await t.call('file_edit',{id:b.id,mode:'publish',public_customer:1});const review=(await t.call('case')).reviews[0];assert.deepEqual(review.snapshot.file_ids,[a.id,b.id]);
 await t.call('return_guide_save',{guide:'최신 안내',previous:''});await assert.rejects(t.call('return_guide_save',{guide:'충돌',previous:''}),/변경/);assert.equal((await t.call('case')).case.return_guide,'최신 안내');
});
test('balance adjustment resend does not create a new quote, and early payments cannot skip review/signing',async()=>{
 const t=await setup();await openWorkbook(t);await t.call('payment_save',{installment:'BALANCE',amount:100,payer:'검증',paid_date:'2026-12-11',status:'CONFIRMED'});assert.equal((await t.call('case')).case.stage,'WORKBOOK');
 const state=t.e.exportState();state.cases[t.cid].context.case.stage='BALANCE';state.cases[t.cid].context.payments=[];
 const e=await createWorkflow({seed:state,defaultPassword:password}),admin=(await e.api('login',{login:'admin',password})).token;await e.api('balance_quote_issue',{case_id:t.cid,previous_id:0,items:[{name:'조정',quantity:1,unit_price:1200}],reason:'추가'},admin);
 const q=await e.api('quote',{case_id:t.cid},admin),result=await e.api('balance_quote_issue',{case_id:t.cid,previous_id:q.adjustment.id,resend:true},admin);assert.equal(result.mailed,true);assert.equal((await e.api('quote',{case_id:t.cid},admin)).adjustment.id,q.adjustment.id);
 await assert.rejects(e.api('balance_quote_issue',{case_id:t.cid,previous_id:0,resend:true},admin),/변경/);
});


test('pending quote can be revised before deposit; superseded request cannot be approved',async()=>{
 const t=await setup();const q=await t.call('quote_save',{items:[{name:'서비스',quantity:1,unit_price:1000}],deposit:100});await t.call('quote_send');const old=(await t.call('case')).reviews[0];assert.equal((await t.call('case')).quote_revision_open,true);
 await t.call('quote_save',{revise_sent_id:q.id,revision:q.revision,items:[{name:'수정 서비스',quantity:1,unit_price:2000}],deposit:200});const ctx=await t.call('case');assert.equal(ctx.reviews[0].snapshot.total,2200);assert.equal(ctx.reviews[1].status,'WITHDRAWN');
 await assert.rejects(t.call('review_action',{id:old.id,decision:'approve',consents:{terms:true,privacy:true}},t.customer),/이미 처리/);
});

test('adjustment history preserves each published document, resends without a new version, and locks settled version',async()=>{
 const t=await setup();await openWorkbook(t);const state=t.e.exportState();state.cases[t.cid].context.case.stage='BALANCE';const e=await createWorkflow({seed:state,defaultPassword:password});const admin=(await e.api('login',{login:'admin',password})).token;const call=(a,v={})=>e.api(a,{case_id:t.cid,...v},admin);
 await call('balance_quote_issue',{previous_id:0,reason:'첫 조정',items:[{name:'<서비스>',quantity:1,unit_price:2000}]});let q=await call('quote');const first=q.adjustment.id;assert.equal(q.adjustment.paid,0);assert.match(q.adjustment.document_html,/&lt;서비스&gt;/);
 await call('balance_quote_issue',{previous_id:first,resend:true});assert.equal((await call('quote')).adjustment_history.length,1);
 await call('balance_quote_issue',{previous_id:first,reason:'두번째 조정',items:[{name:'서비스',quantity:1,unit_price:3000}]});q=await call('quote');assert.equal(q.adjustment_history.length,2);assert.equal(q.adjustment_history[0].total,2200);assert.equal(q.adjustment_history[1].total,3300);
 await call('payment_save',{installment:'BALANCE',amount:3300,payer:'검증',paid_date:'2026-12-11',status:'CONFIRMED'});assert.equal((await call('quote')).adjustment_history[1].payment_confirmed,true);assert.equal((await call('case')).case.stage,'FILING');
});

test('office identifier reveal toggles masking without changing stored customer input',async()=>{
 const t=await setup();await openWorkbook(t);const state=t.e.exportState(),p=state.cases[t.cid].context.people[0];state.cases[t.cid].workbooks[p.id+':2025:personal']={saved:true,revision:1,body:{applicable:true,rows:[{ssn_itin:'123-45-6789',account_number:'1234567890'}]}};
 const e=await createWorkflow({seed:state,defaultPassword:password}),a=(await e.api('login',{login:'admin',password})).token,c=(await e.api('login',{login:t.user.login,password})).token,v={case_id:t.cid,person_id:p.id,tax_year:2025,section_key:'personal'};
 assert.equal((await e.api('workbook',v,a)).body.rows[0].ssn_itin,'••••6789');assert.equal((await e.api('workbook',{...v,reveal:1},a)).body.rows[0].ssn_itin,'123-45-6789');assert.equal((await e.api('workbook',v,c)).body.rows[0].account_number,'\u2022\u2022\u2022\u20227890');assert.equal((await e.api('events',{case_id:t.cid},a))[0].event,'sensitive_workbook_viewed');
});
