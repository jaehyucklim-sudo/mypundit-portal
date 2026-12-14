import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {draftCompleteTemplate,filingCompleteTemplate} from '../src/progress-email.js';
import {fillNotificationTemplate,validateNotificationDraft,buildNotificationEmail} from '../src/notification-email.js';
import {initializeEmailTemplates} from '../server/quote-email-templates.mjs';
import {createWorkflow} from '../server/workflow.mjs';
const model={customer:{name:'고객 <A>'},staff:{name:'김담당',email:'staff@example.test'},case:{id:34,name:'정기신고'},portalOrigin:'https://portal.example.test'};

test('filing presets render ordered steps and optional rich completion notice with safe personalization',()=>{
 const review=validateNotificationDraft(fillNotificationTemplate(draftCompleteTemplate,model));
 const rendered=buildNotificationEmail(model,review);
 assert.equal((rendered.html.match(/class="progress-step"/g)||[]).length,3);
 assert.match(rendered.body,/1\. 신고서 초안 확인[\s\S]*2\. 서명 진행[\s\S]*3\. 잔금 납부/);
 assert.match(rendered.html,/고객 &lt;A&gt;/);assert.match(rendered.html,/김담당/);
 assert.equal(rendered.href,'https://portal.example.test/sub/portal/app/dashboard.php?case_id=34');
 assert.throws(()=>validateNotificationDraft({...review,step_2_body:''}),/2단계/);
 const complete=validateNotificationDraft(fillNotificationTemplate({...filingCompleteTemplate,rich:{notice:'<p><strong>{{고객명}}</strong> <span style="color:#1646a4;background-color:#fff2a8">별도 안내</span></p><script>bad()</script>'}},model));
 const email=buildNotificationEmail(model,complete);
 assert.match(email.html,/class="progress-notice"/);assert.match(email.html,/<strong>고객 &lt;A&gt;<\/strong>/);assert.match(email.body,/별도 안내/);assert.doesNotMatch(email.html,/<script>|HSBC|7,347/);
 assert.ok(email.html.indexOf('progress-button"')<email.html.indexOf('class="progress-notice"'));
 const empty=validateNotificationDraft({...complete,notice:'',rich:{notice:'<p></p>'}});
 assert.doesNotMatch(buildNotificationEmail(model,empty).html,/class="progress-notice"/);
});

test('preset migration adds new templates once and preserves customized and disabled templates',()=>{
 const state={};initializeEmailTemplates(state);
 const item=state.quote_email_templates.items.find(t=>t.id==='notification-draft-complete');item.heading='수정한 제목';item.active=false;
 const before=structuredClone(state);initializeEmailTemplates(state);assert.deepEqual(state,before);
 delete state.quote_email_templates.filing_templates_initialized;initializeEmailTemplates(state);
 assert.equal(state.quote_email_templates.items.filter(t=>t.id===item.id).length,1);assert.equal(item.heading,'수정한 제목');assert.equal(item.active,false);
});

test('new rich fields survive template/draft save and restart; local delivery is immutable and does not advance a case',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'mypundit-filing-email-'));
 const seed=JSON.parse(await readFile(new URL('../public/workflow-seed.json',import.meta.url),'utf8')),password='FilingEmailTest!2026';
 try{
  const e=await createWorkflow({seed,directory,defaultPassword:password}),token=(await e.api('login',{login:'admin',password})).token;
  for(const [id,key] of [['notification-draft-complete','step_4_body'],['notification-filing-complete','notice']]){
   const library=await e.api('quote_email_templates',{},token),template=library.items.find(t=>t.id===id);
   const saved=await e.api('quote_email_template_manage',{...template,...(key==='step_4_body'?{step_count:'4',step_4_title:'추가 확인'}:{}),mode:'save',rich:{[key]:'<p><strong>{{고객명}}</strong> 서식 보존</p>'},library_revision:library.revision},token);
   const preview=await e.api('notification_email_preview',{case_id:34,template_id:id},token);
   const payload={case_id:34,template_id:id,template_revision:saved.revision,revision:0,email:preview.draft};
   const draft=await e.api('notification_email_draft_save',payload,token),before=e.exportState();
   const sent=await e.api('notification_email_send',{...payload,revision:draft.revision,email:draft},token);
   const mail=(await e.api('local_mail')).find(m=>m.id===sent.mail_id);
   assert.match(mail.email_snapshot.rich[key],/<strong>/);assert.match(mail.html,/서식 보존/);assert.match(mail.body,/서식 보존/);
   assert.equal(e.exportState().cases[34].context.case.stage,before.cases[34].context.case.stage);assert.deepEqual(e.exportState().users,before.users);
   const restart=await createWorkflow({seed,directory,defaultPassword:password});
   assert.equal((await restart.api('notification_email_preview',{case_id:34,template_id:id},token)).draft.rich[key],draft.rich[key]);
   assert.deepEqual((await restart.api('local_mail')).find(m=>m.id===mail.id),mail);
  }
 }finally{await rm(directory,{recursive:true,force:true});}
});
