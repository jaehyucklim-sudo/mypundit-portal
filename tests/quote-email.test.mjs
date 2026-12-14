import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createWorkflow} from '../server/workflow.mjs';
const seed=JSON.parse(await readFile(new URL('../public/workflow-seed.json',import.meta.url),'utf8'));
const password='QuoteEmailTest!2026';
async function setup(directory){
 const e=await createWorkflow({seed,directory,defaultPassword:password});
 const admin=(await e.api('login',{login:'admin',password})).token;
 const user=await e.api('account_create',{name:'이메일 검증 고객',email:'quote-email@example.test',password,staff_id:2,business_year:2026,kind:'REGULAR'},admin);
 const client=(await e.api('login',{login:user.login,password})).token;
 const c=(await e.api('cases',{},client))[0];
 const call=(action,v={},actor=admin,options={})=>e.api(action,{case_id:c.id,...v},actor,'',options);
 return {e,admin,client,c,call};
}
const quote={items:[{name:'Federal Tax Return – Basic',quantity:1,unit_price:300000},{name:'FBAR',quantity:2,unit_price:50000}],vat_rate:10,deposit:220000,total:1};
const email={subject:'개별 견적 안내',consultation:'상담 내용입니다.\n<script>alert(1)</script>\n두 번째 문단 & 확인',closing:'감사합니다.'};
test('quote email uses canonical totals and assigned identities, sends atomically and freezes each revision',async()=>{
 const t=await setup();
 const preview=await t.call('quote_email_preview',{quote});
 assert.equal(preview.model.quote.total,440000);assert.equal(preview.model.quote.vat,40000);
 assert.equal(preview.model.customer.name,'이메일 검증 고객');assert.equal(preview.model.staff.name,seed.users.find(u=>u.id===2).name);
 assert.match(preview.draft.consultation,/이메일 검증 고객/);
 const draft=await t.call('quote_email_draft_save',{...email,revision:0});
 await assert.rejects(t.call('quote_email_send',{mode:'new',email,email_revision:draft.revision,quote:{...quote,deposit:999999}}),/계약금/);
 assert.equal((await t.call('quote_email_preview')).draft.revision,draft.revision);assert.equal(await t.call('quote'),null);
 const payload={mode:'new',quote,email,email_revision:draft.revision};
 const sent=await t.call('quote_email_send',payload,t.admin,{key:'quote-email-once'});
 assert.deepEqual(await t.call('quote_email_send',payload,t.admin,{key:'quote-email-once'}),sent);
 let mail=(await t.e.api('local_mail')).filter(m=>m.case_id===t.c.id);assert.equal(mail.length,1);
 assert.equal(mail[0].to,'quote-email@example.test');assert.match(mail[0].html,/440,000/);assert.match(mail[0].html,/40,000/);assert.match(mail[0].html,/220,000/);
 assert.match(mail[0].html,/&lt;script&gt;/);assert.ok(!mail[0].html.includes('<script>'));assert.equal(mail[0].quote_version,1);
 const frozen=JSON.stringify(mail[0]);const q=await t.call('quote');
 await t.call('quote_email_send',{mode:'revise',quote:{...quote,id:q.id,revision:q.revision,items:[{name:'수정 서비스',quantity:1,unit_price:500000}]},email:{...email,subject:'수정 견적'},email_revision:draft.revision+1});
 mail=(await t.e.api('local_mail')).filter(m=>m.case_id===t.c.id);assert.equal(mail.length,2);assert.equal(JSON.stringify(mail[1]),frozen);assert.equal(mail[0].quote_version,2);assert.match(mail[0].html,/550,000/);
 const revised=await t.call('quote');await t.call('quote_email_send',{mode:'resend',quote:{revision:revised.revision},email,email_revision:draft.revision+2});
 assert.equal((await t.call('case')).reviews.filter(r=>r.target_type==='QUOTE').length,2,'resending must not create a new quote version');
});
test('reusable template remains separate from customer drafts and enforces permissions and revision conflicts',async()=>{
 const t=await setup();const template=await t.e.api('quote_email_template',{},t.admin);
 const saved=await t.e.api('quote_email_template_save',{revision:template.revision,subject:'{{고객명}}님 견적',consultation:'{{고객명}}님, {{담당자명}}입니다.',closing:'{{담당자이메일}}'},t.admin);
 const view=await t.call('quote_email_preview');assert.equal(view.draft.subject,'이메일 검증 고객님 견적');
 await t.call('quote_email_draft_save',{...email,revision:0});
 await t.e.api('quote_email_template_save',{...saved,consultation:'공통 문구 수정'},t.admin);
 assert.equal((await t.call('quote_email_preview')).draft.consultation,email.consultation);
 await assert.rejects(t.call('quote_email_draft_save',{...email,revision:0}),e=>e.status===409);
 await assert.rejects(t.call('quote_email_draft_save',{...email,revision:1},t.client),e=>e.status===403);
 await assert.rejects(t.call('quote_email_preview',{},t.client),e=>e.status===403);
 await assert.rejects(t.e.api('quote_email_template_save',{...saved},t.client),e=>e.status===403);
 await assert.rejects(t.e.api('quote_email_preview',{case_id:t.c.id},t.admin,String(t.c.id)),e=>e.status===403);
 await assert.rejects(t.call('quote_email_send',{mode:'new',quote,email:{...email,subject:'header\ninjection'},email_revision:1}),/줄바꿈/);
});
test('saved email drafts and common template survive restart without leaking into a newly opened case',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'mypundit-email-'));
 try{
  const t=await setup(directory);await t.call('quote_email_draft_save',{...email,revision:0});
  await t.e.api('quote_email_template_save',{subject:'{{고객명}}님 저장된 기본 제목',consultation:'저장된 공통 상담 안내',closing:'공통 마무리',revision:0},t.admin);
  let e=await createWorkflow({seed,directory,defaultPassword:password});
  assert.equal((await e.api('quote_email_preview',{case_id:t.c.id},t.admin)).draft.consultation,email.consultation);
  assert.equal((await e.api('quote_email_template',{},t.admin)).consultation,'저장된 공통 상담 안내');
  const next=await e.api('case_save',{customer_id:t.c.customer_id,name:'다른 케이스',business_year:2026,kind:'REGULAR'},t.admin);
  assert.notEqual((await e.api('quote_email_preview',{case_id:next.id},t.admin)).draft.consultation,email.consultation);
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('settings template library migrates the existing common wording and survives restart',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'mypundit-email-library-'));
 try{
  const custom={...email,revision:7,subject:'이전 공통 {{고객명}}님'};
  let e=await createWorkflow({seed:{...seed,quote_email_template:custom},directory,defaultPassword:password});
  const admin=(await e.api('login',{login:'admin',password})).token;
  let library=await e.api('quote_email_templates',{},admin);
  assert.equal(library.items.filter(t=>t.kind==='GENERAL').length,5);assert.equal(library.items.filter(t=>t.kind==='QUOTE').length,1);assert.equal(library.items[0].subject,custom.subject);assert.equal(library.items[0].revision,7);
  const created=await e.api('quote_email_template_manage',{mode:'save',name:'수정 견적 안내',...email,library_revision:library.revision},admin);
  library=await e.api('quote_email_templates',{},admin);
  await e.api('quote_email_template_manage',{mode:'default',id:created.id,library_revision:library.revision},admin);
  e=await createWorkflow({seed,directory,defaultPassword:password});
  library=await e.api('quote_email_templates',{},admin);
  assert.equal(library.items.filter(t=>t.kind==='QUOTE').length,2);assert.equal(library.default_id,created.id);
  assert.equal((await e.api('quote_email_template',{},admin)).name,'수정 견적 안내');
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('template management validates names and variables, controls archive/default, and rejects stale or unauthorized writes',async()=>{
 const t=await setup();
 const staffLogin=t.e.exportState().users.find(u=>u.id===2).login;
 const staff=(await t.e.api('login',{login:staffLogin,password})).token;
 const get=async actor=>{const result=await t.e.api('quote_email_templates',{},actor||t.admin);return {...result,items:result.items.filter(item=>item.kind==='QUOTE')};};
 const change=async value=>t.e.api('quote_email_template_manage',{library_revision:(await get()).revision,...value},t.admin);
 let library=await get();const original=library.items[0];
 await assert.rejects(change({mode:'save',...email,name:''}),/이름/);
 await assert.rejects(change({mode:'save',...email,name:'잘못된 변수',subject:'{{비밀번호}}'}),/자동 입력 변수/);
 await assert.rejects(change({mode:'archive',id:original.id}),/다른 템플릿/);
 const second=await change({mode:'duplicate',id:original.id,name:'수정 견적'});
 assert.equal(second.consultation,original.consultation);assert.notEqual(second.id,original.id);
 await assert.rejects(t.e.api('quote_email_template_manage',{mode:'save',...email,name:'동시 생성',library_revision:library.revision},t.admin),e=>e.status===409);
 await assert.rejects(change({mode:'save',...email,name:'수정 견적'}),/이미 사용/);
 await change({mode:'default',id:second.id});
 await change({mode:'archive',id:original.id});
 assert.equal((await get()).items.length,2);assert.equal((await get(staff)).items.length,1);
 assert.equal((await get(staff)).can_manage,false);
 await assert.rejects(change({mode:'default',id:original.id}),/사용 중인/);
 await assert.rejects(t.e.api('quote_email_template_manage',{mode:'save',...email,name:'권한 검사',library_revision:(await get()).revision},staff),e=>e.status===403);
 await assert.rejects(get(t.client),e=>e.status===403);
 await assert.rejects(t.e.api('quote_email_templates',{},t.admin,String(t.c.id)),e=>e.status===403);
 await change({mode:'restore',id:original.id});assert.equal((await get(staff)).items.length,2);
});

test('selected template provenance and customer wording remain stable across default changes, archive and sending',async()=>{
 const t=await setup();
 const library=()=>t.e.api('quote_email_templates',{},t.admin);
 const change=async v=>t.e.api('quote_email_template_manage',{...v,library_revision:(await library()).revision},t.admin);
 const initial=await t.call('quote_email_preview');const first=initial.template;
 const source={template_id:first.id,template_revision:first.revision};
 let draft=await t.call('quote_email_draft_save',{...email,...source,revision:0});
 const next=await change({mode:'save',name:'다른 견적',...email,subject:'다른 기본 제목'});
 await change({mode:'default',id:next.id});await change({mode:'archive',id:first.id});
 const preview=await t.call('quote_email_preview');
 assert.equal(preview.draft.subject,email.subject);assert.equal(preview.draft.template_id,first.id);
 assert.equal(preview.templates.length,1);assert.equal(preview.default_template_id,next.id);
 await t.call('quote_email_send',{mode:'new',quote,email,email_revision:draft.revision,...source});
 const mail=(await t.e.api('local_mail')).find(m=>m.case_id===t.c.id);
 assert.equal(mail.template_id,first.id);assert.equal(mail.template_revision,first.revision);assert.equal(mail.email_snapshot.subject,email.subject);
 const frozen=JSON.stringify(mail);
 await change({mode:'save',id:first.id,name:first.name,...email,subject:'변경된 공통 제목'});
 assert.equal(JSON.stringify((await t.e.api('local_mail')).find(m=>m.id===mail.id)),frozen);
 const other=await t.e.api('case_save',{customer_id:t.c.customer_id,name:'새 케이스',business_year:2026,kind:'REGULAR'},t.admin);
 assert.equal((await t.e.api('quote_email_preview',{case_id:other.id},t.admin)).draft.subject,'다른 기본 제목');
 await assert.rejects(t.e.api('quote_email_draft_save',{case_id:other.id,...email,...source,revision:0},t.admin),/사용 중지/);
});
