import {readFile,writeFile} from 'node:fs/promises';
const base='http://127.0.0.1:4174',password='MypunditLocal!2026';
async function api(action,data={},token=''){const fd=Object.values(data).some(v=>v instanceof File)?new FormData():null;if(fd)for(const [k,v] of Object.entries(data))fd.append(k,v);const r=await fetch(base+'/local-api?action='+action,{method:'POST',headers:{'X-Local-Session':token,...(fd?{}:{'Content-Type':'application/json'})},body:fd||JSON.stringify(data)}),j=await r.json();if(!j.ok)throw Error(action+': '+j.message);return j.data;}
const admin=(await api('login',{login:'admin',password})).token;
let u=(await api('users',{},admin)).find(u=>u.login==='local-flow@example.test');
if(!u)u=await api('account_create',{name:'로컬 흐름 검증',email:'local-flow@example.test',password,staff_id:2,business_year:2026,kind:'REGULAR'},admin);
const customer=(await api('login',{login:u.login,password})).token;
if(u.must_change)await api('password',{current:password,password},customer);
let cases=await api('cases',{},customer),cid=cases[0].id;
const call=(action,data={},token=admin)=>api(action,{case_id:cid,...data},token);
if(cases.length===1){
 await call('case_rename',{revision:cases[0].revision,name:'QA · 견적 동의'});
 for(const title of ['QA · 자료와 워크시트','QA · 신고서 확인','QA · PDF 서명','QA · 잔금 납부','QA · 최종 서류']){
  const c=await api('case_save',{customer_id:u.id,name:title,business_year:2026,kind:'REGULAR'},admin);cid=c.id;
  const q=await call('quote_save',{items:[{name:'로컬 테스트 서비스',scope:'본인',quantity:1,unit_price:1000}],deposit:550});await call('quote_send',{revision:q.revision});let ctx=await call('case',{},customer),r=ctx.reviews[0];await call('review_action',{id:r.id,revision:r.revision,decision:'approve',consents:{terms:true,privacy:true}},customer);await call('payment_save',{installment:'DEPOSIT',amount:550,payer:'테스트',paid_date:'2026-12-11',status:'CONFIRMED'});
  await call('checklist_apply',{items:[{name:'로컬 테스트 자료',selected:true}]});
  if(title.includes('워크시트'))continue;const wbctx=await call('case'),defs=await call('templates');for(const p of wbctx.people)for(const d of defs.sections.filter(d=>d.roles.includes(p.role)))for(const y of wbctx.case.collection_years)await call('workbook_save',{person_id:p.id,tax_year:y,section_key:d.key,revision:0,body:{applicable:false,rows:[]}},customer);await call('workbook_submit',{},customer);let wr=(await call('case')).reviews[0];await call('review_action',{id:wr.id,revision:wr.revision,decision:'approve'});
  const source=await call('upload',{category:'SOURCE',file:new File(['LOCAL TEST ONLY'],'테스트자료.txt',{type:'text/plain'})},customer);await call('documents_submit',{},customer);ctx=await call('case');const check=ctx.checklist[0];await call('checklist_save',{...check,status:'APPROVED',file_ids:[source.id]});r=(await call('case')).reviews[0];await call('review_action',{id:r.id,revision:r.revision,decision:'approve'});
  const bytes=await readFile(new URL('../public/qa-empty.pdf',import.meta.url)),pdf=()=>new File([bytes],'로컬-검증.pdf',{type:'application/pdf'});
  const review=await call('upload',{category:'REVIEW',file:pdf()});await call('file_edit',{id:review.id,mode:'publish',public_customer:1});
  if(title.includes('신고서'))continue;
  r=(await call('case',{},customer)).reviews[0];await call('review_action',{id:r.id,revision:r.revision,decision:'approve'},customer);
  const sign=await call('upload',{category:'SIGN',file:pdf()});if(title.includes('PDF'))continue;
  await call('upload',{category:'SIGNED',source_file_id:sign.id,file:pdf()},customer);if(title.includes('잔금'))continue;
  await call('payment_save',{installment:'BALANCE',amount:550,payer:'테스트',paid_date:'2026-12-11',status:'CONFIRMED'});
  for(const category of ['FINAL','PROOF']){const f=await call('upload',{category,file:pdf()});await call('file_edit',{id:f.id,mode:'publish',public_customer:1});}
 }
 cid=cases[0].id;const q=await call('quote_save',{items:[{name:'로컬 테스트 서비스',quantity:1,scope:'본인',unit_price:1000}],deposit:550});await call('quote_send',{revision:q.revision});
}
cases=await api('cases',{},customer);await writeFile(new URL('../qa/workflow-fixtures.json',import.meta.url),JSON.stringify({login:u.login,cases:cases.map(c=>({id:c.id,name:c.name,stage:c.stage}))},null,2));console.log(JSON.stringify(cases.map(c=>({id:c.id,name:c.name,stage:c.stage}))));
