import {readFile,writeFile} from 'node:fs/promises';
import {createWorkflow} from '../server/workflow.mjs';
const seed=JSON.parse(await readFile(new URL('../public/workflow-seed.json',import.meta.url),'utf8'));
const directory=new URL('../.local-data-qa/',import.meta.url).pathname.replace(/^\/(.:)/,'$1');
const {fileURLToPath}=await import('node:url');
const e=await createWorkflow({seed,directory:fileURLToPath(new URL('../.local-data-qa',import.meta.url))}),password='MypunditLocal!2026',admin=(await e.api('login',{login:'admin',password})).token;
let user=(await e.api('users',{},admin)).find(u=>u.login==='parity-ui@example.test');if(!user)user=await e.api('account_create',{name:'버튼 검증 고객',email:'parity-ui@example.test',password,staff_id:2,business_year:2026,kind:'REGULAR'},admin);
const customer=(await e.api('login',{login:user.login,password})).token;if(user.must_change)await e.api('password',{current:password,password},customer);
const cases={};
for(const [name,kind,year] of [['revision','REGULAR',2026],['workbook','REGULAR',2026],['previous','REGULAR',2025],['pfic','SFOP',2026],['signature','REGULAR',2026],['balance','REGULAR',2026],['completion','REGULAR',2026]]){
 const c=await e.api('case_save',{customer_id:user.id,name:'PARITY · '+name,business_year:year,kind},admin);cases[name]={id:c.id};
 const call=(a,v={},token=admin)=>e.api(a,{case_id:c.id,...v},token);const q=await call('quote_save',{items:[{name:'검증 서비스',quantity:1,unit_price:1000,scope:'본인'}],deposit:0});await call('quote_send');
 if(name==='revision')continue;let ctx=await call('case'),r=ctx.reviews[0];await call('review_action',{id:r.id,revision:r.revision,decision:'approve',consents:{terms:true,privacy:true}},customer);
 ctx=await call('case');cases[name].person=ctx.people[0].id;cases[name].spouse=ctx.people[1].id;
 if(name==='previous'){await call('workbook_save',{person_id:ctx.people[0].id,tax_year:2024,section_key:'personal',revision:0,body:{applicable:true,rows:[{personal_4:'이전성',personal_5:'이전이름',personal_12:'PREVIOUS'}]}},customer);continue;}
 if(name==='workbook'){await call('workbook_save',{person_id:ctx.people[0].id,tax_year:2025,section_key:'personal',revision:0,body:{applicable:true,rows:[{personal_4:'현재성'}]}},customer);continue;}
 if(name==='pfic')continue;
 const template=await call('templates');for(const p of ctx.people)for(const d of template.sections.filter(d=>d.roles.includes(p.role)))for(const y of ctx.case.collection_years)await call('workbook_save',{person_id:p.id,tax_year:y,section_key:d.key,revision:0,body:{applicable:false,rows:[]}},customer);
 await call('workbook_submit',{},customer);r=(await call('case')).reviews[0];await call('review_action',{id:r.id,revision:r.revision,decision:'approve'});
 await call('upload',{category:'SOURCE',file:new File(['PARITY SOURCE'],'검증.txt')},customer);await call('documents_submit',{},customer);r=(await call('case')).reviews[0];await call('review_action',{id:r.id,revision:r.revision,decision:'approve'});
 const bytes=await readFile(new URL('../public/qa-empty.pdf',import.meta.url)),pdf=()=>new File([bytes],'버튼검증.pdf',{type:'application/pdf'});
 const review=await call('upload',{category:'REVIEW',file:pdf()});await call('file_edit',{id:review.id,mode:'publish',public_customer:1});r=(await call('case')).reviews[0];await call('review_action',{id:r.id,revision:r.revision,decision:'approve'},customer);
 const sign=await call('upload',{category:'SIGN',file:pdf()});if(name==='signature')continue;await call('upload',{category:'SIGNED',source_file_id:sign.id,file:pdf()},customer);
 if(name==='balance'){await call('balance_quote_issue',{previous_id:0,items:[{name:'검증 서비스',quantity:1,unit_price:1200,scope:'본인'}],reason:'추가 검증'});continue;}
 await call('payment_save',{installment:'BALANCE',amount:1100,payer:'검증',paid_date:'2026-12-11',status:'CONFIRMED'});
 for(const category of ['FINAL','PROOF']){const f=await call('upload',{category,file:pdf()});await call('file_edit',{id:f.id,mode:'publish',public_customer:1});}
}
await writeFile(new URL('../qa/parity-fixtures.json',import.meta.url),JSON.stringify({login:user.login,cases},null,2));console.log(JSON.stringify({login:user.login,cases}));
