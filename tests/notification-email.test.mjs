import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createWorkflow} from '../server/workflow.mjs';
import {notificationTemplate,fillNotificationTemplate,validateNotificationDraft,buildNotificationEmail} from '../src/notification-email.js';
const seed=JSON.parse(await readFile(new URL('../public/workflow-seed.json',import.meta.url),'utf8'));
const password='GeneralEmailTest!2026';
const model={customer:{name:'테스트 고객',email:'recipient@example.test',login:'customer-login'},staff:{name:'김담당',email:'staff@example.test'},case:{id:34,name:'2026 신고'},portalOrigin:'https://portal.example.test'};

test('general email has editable content, optional highlight/button, safe links and the website font without quote sections',()=>{
 const draft=fillNotificationTemplate({...notificationTemplate,heading:'{{고객명}}님 신고서 확인',body:'{{담당자명}} · {{케이스명}} · {{로그인아이디}}',highlight:'<script>alert(1)</script>'},model);
 const rendered=buildNotificationEmail(model,validateNotificationDraft(draft));
 assert.match(rendered.html,/테스트 고객님 신고서 확인/);assert.match(rendered.body,/김담당 · 2026 신고 · customer-login/);
 assert.match(rendered.html,/&lt;script&gt;/);assert.ok(!rendered.html.includes('<script>'));
 assert.match(rendered.html,/Pretendard-Regular\.woff2/);assert.match(rendered.html,/Pretendard-Bold\.woff2/);
 assert.doesNotMatch(rendered.html,/총 견적 금액|서비스 항목|U\.S\. Tax Return 견적/);
 assert.equal(rendered.href,'https://portal.example.test/sub/portal/app/dashboard.php?case_id=34');
 const noButton=buildNotificationEmail(model,{...draft,highlight:'',button_label:'',button_url:''});
 assert.equal(noButton.href,'');assert.doesNotMatch(noButton.html,/<a /);assert.doesNotMatch(noButton.html,/border-left:3px/);
 for(const url of ['javascript:alert(1)','data:text/html,hello','//evil.example','https://user:password@example.test','https://example.test\ninjected'])assert.throws(()=>validateNotificationDraft({...draft,button_url:url}));
 assert.throws(()=>validateNotificationDraft({...draft,button_url:''}),/함께 입력/);
 assert.throws(()=>validateNotificationDraft({...notificationTemplate,subject:'{{잘못된변수}}'},{template:true}),/자동 입력 변수/);
 assert.doesNotThrow(()=>validateNotificationDraft(notificationTemplate,{template:true}));
});

async function setup(directory){
 const e=await createWorkflow({seed,directory,defaultPassword:password});
 const admin=(await e.api('login',{login:'admin',password})).token;
 const user=await e.api('account_create',{name:'범용 알림 고객',email:'notification@example.test',password,staff_id:2,business_year:2026,kind:'REGULAR'},admin);
 const client=(await e.api('login',{login:user.login,password})).token;
 const c=(await e.api('cases',{},client))[0];
 return {e,admin,client,c};
}

test('general templates stay out of quotes; per-template drafts and local deliveries preserve customer wording and workflow state',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'mypundit-general-'));
 try{
  const {e,admin,client,c}=await setup(directory);
  let library=await e.api('quote_email_templates',{},admin);const template=library.items.find(t=>t.kind==='GENERAL');
  assert.equal(library.items.filter(t=>t.kind==='GENERAL').length,3);
  assert.ok((await e.api('quote_email_preview',{case_id:c.id},admin)).templates.every(t=>t.kind==='QUOTE'));
  await assert.rejects(e.api('quote_email_template_manage',{mode:'default',id:template.id,library_revision:library.revision},admin),/견적 안내/);
  const preview=await e.api('notification_email_preview',{case_id:c.id,template_id:template.id},admin);
  assert.match(preview.draft.heading,/범용 알림 고객/);
  const email={...preview.draft,heading:'신고서 확인 안내',body:'고객별로 작성한 알림입니다.',highlight:'확인 후 회신해 주세요.'};
  const value={case_id:c.id,template_id:template.id,template_revision:template.revision,revision:0,email};
  const saved=await e.api('notification_email_draft_save',value,admin);
  await assert.rejects(e.api('notification_email_draft_save',value,admin),err=>err.status===409);
  const before=e.exportState().cases[c.id];
  const payload={...value,revision:saved.revision};
  const result=await e.api('notification_email_send',payload,admin,'',{key:'general-once'});
  assert.deepEqual(await e.api('notification_email_send',payload,admin,'',{key:'general-once'}),result);
  let mail=(await e.api('local_mail')).filter(m=>m.message_type==='NOTIFICATION'&&m.case_id===c.id);
  assert.equal(mail.length,1);assert.equal(mail[0].to,'notification@example.test');assert.equal(mail[0].email_snapshot.body,email.body);
  assert.equal(mail[0].template_id,template.id);assert.equal(e.exportState().cases[c.id].context.case.stage,before.context.case.stage);
  assert.deepEqual(e.exportState().cases[c.id].quote,before.quote);assert.deepEqual(e.exportState().cases[c.id].quote_email,before.quote_email);
  const frozen=JSON.stringify(mail[0]);
  await e.api('quote_email_template_manage',{...template,mode:'save',body:'공통 문구를 바꿨습니다.',library_revision:library.revision},admin);
  assert.equal((await e.api('notification_email_preview',{case_id:c.id,template_id:template.id},admin)).draft.body,email.body);
  assert.equal(JSON.stringify((await e.api('local_mail')).find(m=>m.id===mail[0].id)),frozen);
  await assert.rejects(e.api('notification_email_send',payload,client),err=>err.status===403);
  await assert.rejects(e.api('notification_email_preview',{case_id:c.id,template_id:template.id},admin,String(c.id)),err=>err.status===403);
  const restarted=await createWorkflow({seed,directory,defaultPassword:password});
  assert.equal((await restarted.api('notification_email_preview',{case_id:c.id,template_id:template.id},admin)).draft.body,email.body);
  assert.equal((await restarted.api('quote_email_templates',{},admin)).items.filter(t=>t.kind==='GENERAL').length,3);
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('general notifications work for completed cases, require office access, and cannot use disabled or quote templates',async()=>{
 const {e,admin,client,c}=await setup();
 const state=e.exportState();state.cases[c.id].context.case.stage='COMPLETED';
 const complete=await createWorkflow({seed:state,defaultPassword:password});
 const library=await complete.api('quote_email_templates',{},admin),template=library.items.find(t=>t.kind==='GENERAL');
 const args={case_id:c.id,template_id:template.id};
 const p=await complete.api('notification_email_preview',args,admin);
 await complete.api('notification_email_send',{...args,template_revision:template.revision,revision:0,email:p.draft},admin);
 assert.equal((await complete.api('case',{case_id:c.id},admin)).case.stage,'COMPLETED');
 await assert.rejects(complete.api('notification_email_preview',args,client),err=>err.status===403);
 await assert.rejects(complete.api('notification_email_preview',{...args,template_id:library.default_id},admin),/범용 알림/);
 await complete.api('quote_email_template_manage',{mode:'archive',id:template.id,library_revision:library.revision},admin);
 await assert.rejects(complete.api('notification_email_preview',args,admin),/사용 중인/);
});
