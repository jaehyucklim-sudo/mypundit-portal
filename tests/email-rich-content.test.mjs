import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {sanitizeRich,richToText,renderRich} from '../src/email-rich-content.js';
import {fillEmailTemplate,validateEmailDraft,buildQuoteEmail,quoteEmailTemplate} from '../src/quote-email.js';
import {fillNotificationTemplate,validateNotificationDraft,buildNotificationEmail,notificationTemplate} from '../src/notification-email.js';
import {submissionCompleteTemplate,temporaryPasswordTemplate} from '../src/progress-email.js';
import {createWorkflow} from '../server/workflow.mjs';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNh0AAAAASUVORK5CYII=';
const body='<p><strong>{{고객명}}</strong> 안내 <span style="font-size:24px;color:#1646a4;background-color:#fff2a8">중요</span></p><table><tbody><tr><th>항목</th><th>내용</th></tr><tr><td>신고</td><td>검토</td></tr></tbody></table><p><img src="'+png+'" alt="첨부 사진" width="200"></p>';
const model={case:{id:34,name:'2026 신고'},customer:{name:'고객 <b>A&B</b>',login:'client@example.test'},staff:{name:'김담당',email:'staff@example.test'},portalOrigin:'https://portal.example.test',quote:{items:[],total:0,vat:0,deposit:0}};

test('rich content allowlist preserves safe formatting, tables and raster photos while rejecting active content and remote image tracking',()=>{
 const clean=sanitizeRich(body+'<script>alert(1)</script><iframe src="https://evil.test"></iframe><img src="data:image/svg+xml;base64,PHN2Zz4=" onerror="alert(2)"><img src="https://evil.test/track"><a href="javascript:alert(3)" onclick="alert(4)">bad</a><span style="position:fixed;background-image:url(https://evil.test);color:red">safe</span>');
 assert.match(clean,/<strong>/);assert.match(clean,/font-size:24px/);assert.match(clean,/background-color:#fff2a8/);assert.match(clean,/<table>/);assert.match(clean,/data:image\/png/);
 assert.doesNotMatch(clean,/<script|iframe|onerror|onclick|javascript:|image\/svg|evil\.test|position:|background-image/);
 assert.equal(sanitizeRich(clean),clean);assert.match(richToText(clean),/안내 중요\n항목\t내용\n신고\t검토/);assert.match(richToText(clean),/\[사진: 첨부 사진\]/);
 assert.match(renderRich({rich:{body:clean}},'body'),/table-layout:fixed/);assert.match(renderRich({rich:{body:clean}},'body'),/max-width:100%;height:auto/);
 assert.throws(()=>sanitizeRich('x'.repeat(2500001)),/용량/);
});

test('personalization escapes variables and retains legacy plain-text semantics in quote and general email',()=>{
 const draft=validateNotificationDraft(fillNotificationTemplate({...notificationTemplate,rich:{body}},model));
 const rendered=buildNotificationEmail(model,draft);assert.match(rendered.html,/고객 &lt;b&gt;A&amp;B&lt;\/b&gt;/);assert.doesNotMatch(rendered.html,/<b>A&B<\/b>/);assert.match(rendered.body,/고객 <b>A&B<\/b>/);assert.match(rendered.body,/항목\t내용/);
 const quote=validateEmailDraft(fillEmailTemplate({...quoteEmailTemplate,rich:{consultation:body}},model));assert.match(buildQuoteEmail(model,quote).html,/<table style="border-collapse:collapse;table-layout:fixed/);
 const legacy=buildQuoteEmail(model,{...quoteEmailTemplate,consultation:'<strong>그대로 적은 문자</strong>'});assert.match(legacy.html,/&lt;strong&gt;그대로/);
 assert.throws(()=>validateNotificationDraft({...notificationTemplate,rich:{body:'<script>only active content</script>'}},{template:true}),/안내 본문/);
});

test('reference presets have distinct editable sections and account passwords must be provided per customer without changing an account',()=>{
 const progress=buildNotificationEmail(model,validateNotificationDraft(fillNotificationTemplate(submissionCompleteTemplate,model)));
 assert.match(progress.html,/자료 제출이 완료되었습니다/);assert.match(progress.html,/진행 안내/);assert.match(progress.html,/김담당/);assert.doesNotMatch(progress.html,/총 견적 금액/);
 assert.doesNotThrow(()=>validateNotificationDraft(temporaryPasswordTemplate,{template:true}));
 assert.throws(()=>validateNotificationDraft({...temporaryPasswordTemplate,credential_value:'fixed-password'},{template:true}),/변수/);
 const draft=fillNotificationTemplate(temporaryPasswordTemplate,model);assert.equal(draft.credential_value,'');assert.throws(()=>validateNotificationDraft(draft),/별도로 발급/);
 const account=buildNotificationEmail(model,validateNotificationDraft({...draft,credential_value:'LocalExample!2026'}));assert.match(account.html,/LocalExample!2026/);assert.match(account.html,/마이펀딧 로그인 방법/);assert.equal(account.href,'https://portal.example.test/sub/portal/app/index.php');
});

test('server saves rich templates and customer drafts, freezes local mail, and seeds reference templates only once across restarts',async()=>{
 const seed=JSON.parse(await readFile(new URL('../public/workflow-seed.json',import.meta.url),'utf8'));
 const directory=await mkdtemp(join(tmpdir(),'mypundit-rich-')),password='RichEmailTest!2026';
 try{
  const e=await createWorkflow({seed,directory,defaultPassword:password}),token=(await e.api('login',{login:'admin',password})).token;
  let library=await e.api('quote_email_templates',{},token);const template=library.items.find(t=>t.id==='notification-submission-complete');
  const saved=await e.api('quote_email_template_manage',{...template,mode:'save',rich:{body},library_revision:library.revision},token);assert.match(saved.rich.body,/<table>/);
  const preview=await e.api('notification_email_preview',{case_id:34,template_id:template.id},token),before=e.exportState();
  const draft=await e.api('notification_email_draft_save',{case_id:34,template_id:template.id,template_revision:saved.revision,revision:0,email:preview.draft},token);
  const result=await e.api('notification_email_send',{case_id:34,template_id:template.id,template_revision:saved.revision,revision:draft.revision,email:draft},token);
  const mail=(await e.api('local_mail')).find(m=>m.id===result.mail_id);assert.match(mail.html,/data:image\/png/);assert.match(mail.email_snapshot.rich.body,/<table>/);assert.match(mail.body,/항목\t내용/);
  assert.deepEqual(e.exportState().users,before.users);assert.deepEqual(e.exportState().cases[34].quote,before.cases[34].quote);
  library=await e.api('quote_email_templates',{},token);const plain=await e.api('quote_email_template_manage',{...template,mode:'save',body:'평문으로 다시 저장',library_revision:library.revision},token);assert.equal(plain.rich,undefined);assert.equal(plain.body,'평문으로 다시 저장');
  library=await e.api('quote_email_templates',{},token);await e.api('quote_email_template_manage',{mode:'archive',id:template.id,library_revision:library.revision},token);
  const restarted=await createWorkflow({seed,directory,defaultPassword:password}),next=await restarted.api('quote_email_templates',{},token);
  assert.equal(next.items.filter(t=>t.id===template.id).length,1);assert.equal(next.items.find(t=>t.id===template.id).active,false);assert.deepEqual((await restarted.api('local_mail')).find(m=>m.id===result.mail_id),mail);
 }finally{await rm(directory,{recursive:true,force:true});}
});
