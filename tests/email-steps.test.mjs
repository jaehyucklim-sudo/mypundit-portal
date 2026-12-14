import test from 'node:test';
import assert from 'node:assert/strict';
import {reorderEmailSteps,MAX_EMAIL_STEPS} from '../src/email-step-fields.js';
import {draftCompleteTemplate} from '../src/progress-email.js';
import {validateNotificationDraft,fillNotificationTemplate,buildNotificationEmail,notificationValues} from '../src/notification-email.js';
const model={customer:{name:'고객 <A>'},staff:{name:'담당자',email:'staff@example.test'},case:{id:34,name:'신고'},portalOrigin:'https://portal.example.test'};

test('a fourth rich step is personalized and remains aligned after deleting a middle step',()=>{
 const value={...draftCompleteTemplate,step_count:'4',step_4_title:'추가 안내',rich:{step_4_body:'<p><strong>{{고객명}}</strong> 확인 <span style="color:#1646a4">서류</span></p>'}};
 const draft=validateNotificationDraft(fillNotificationTemplate(value,model));
 assert.equal((buildNotificationEmail(model,draft).html.match(/class="progress-step"/g)||[]).length,4);
 const removed=validateNotificationDraft(reorderEmailSteps(draft,[1,3,4]));
 assert.equal(removed.step_2_title,draft.step_3_title);assert.equal(removed.step_3_title,'추가 안내');assert.equal(removed.rich.step_3_body,draft.rich.step_4_body);
 assert.equal(removed.rich.step_4_body,undefined);assert.equal(removed.step_4_title,undefined);
 const email=buildNotificationEmail(model,removed);
 assert.match(email.body,/3\. 추가 안내\n+고객 <A> 확인 서류/);assert.match(email.html,/<strong>고객 &lt;A&gt;<\/strong>/);assert.doesNotMatch(email.body,/서명 진행 \(초안 확인 후\)/);
});

test('zero steps cannot resurrect legacy content, and legacy drafts retain the original three steps',()=>{
 assert.equal(notificationValues(draftCompleteTemplate).step_count,'3');
 const empty=validateNotificationDraft(fillNotificationTemplate({...draftCompleteTemplate,step_count:'0',rich:{step_1_body:'<p>삭제된 안내</p>'}},model));
 assert.equal(empty.step_1_body,undefined);assert.equal(empty.rich,undefined);
 assert.doesNotMatch(buildNotificationEmail(model,empty).html,/class="progress-step"|삭제된 안내/);
});

test('new steps enforce limits, paired fields and sanitization just like the original steps',()=>{
 for(const count of ['-1','1.5','bad',String(MAX_EMAIL_STEPS+1)])assert.throws(()=>validateNotificationDraft({...draftCompleteTemplate,step_count:count}),/진행 단계/);
 assert.throws(()=>validateNotificationDraft({...draftCompleteTemplate,step_count:'4',step_4_title:'추가 안내'}),/4단계/);
 const safe=validateNotificationDraft({...draftCompleteTemplate,step_count:'4',step_4_title:'추가 안내',rich:{step_4_body:'<p>본문</p><script>alert(1)</script>'}},{template:true});
 assert.equal(safe.step_4_body,'본문');assert.doesNotMatch(safe.rich.step_4_body,/<script/);
 assert.throws(()=>validateNotificationDraft({...safe,rich:{step_4_body:'<p>{{알수없는변수}}</p>'}},{template:true}),/자동 입력 변수/);
});
