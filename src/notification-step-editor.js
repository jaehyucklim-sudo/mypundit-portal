import {mountEmailEditors,readEmailForm,destroyEmailEditors} from './email-rich-editor.js';
import {notificationStepMarkup} from './notification-email.js';
import {MAX_EMAIL_STEPS,emailStepNumbers,reorderEmailSteps} from './email-step-fields.js';

export function mountNotificationSteps(form,{confirmRemove}){
 const section=form.querySelector('.ne-steps');if(!section)return;
 const list=section.querySelector('[data-step-list]'),countInput=section.querySelector('[name="step_count"]'),add=section.querySelector('[data-step-add]');
 let confirming=false;
 const sync=message=>{
  const count=Number(countInput.value);
  section.querySelector('[data-step-count]').textContent=count+'개 단계';
  add.dataset.disabledWhenIdle=String(count>=MAX_EMAIL_STEPS);add.disabled=count>=MAX_EMAIL_STEPS;
  section.querySelector('[data-step-status]').textContent=message;
  form.dispatchEvent(new Event('input',{bubbles:true}));
 };
 section.onclick=async event=>{
  const button=event.target.closest('[data-step-add],[data-step-remove]');if(!button||button.disabled||confirming)return;
  if(button.hasAttribute('data-step-add')){
   const count=Number(countInput.value);if(count>=MAX_EMAIL_STEPS)return;
   countInput.value=String(count+1);list.insertAdjacentHTML('beforeend',notificationStepMarkup(count+1,{}));
   mountEmailEditors(form,{}, {append:true});sync((count+1)+'단계를 추가했습니다.');
   list.querySelector(`[name="step_${count+1}_title"]`).focus();return;
  }
  const removed=Number(button.dataset.stepRemove),value=readEmailForm(form);
  if(value[`step_${removed}_title`]?.trim()||value[`step_${removed}_body`]?.trim()){
   confirming=true;let approved;
   try{approved=await confirmRemove('단계 삭제',removed+'단계의 제목과 안내를 삭제할까요? 나머지 단계 번호는 자동으로 정리됩니다.','단계 삭제');}finally{confirming=false;}
   if(!approved||!form.isConnected)return;
  }
  const next=reorderEmailSteps(value,emailStepNumbers(value).filter(n=>n!==removed));
  destroyEmailEditors(form,list);list.innerHTML=emailStepNumbers(next).map(n=>notificationStepMarkup(n,next)).join('');countInput.value=next.step_count;
  mountEmailEditors(form,next,{append:true});sync(removed+'단계를 삭제했습니다.');
  (list.querySelector(`[name="step_${Math.min(removed,Number(next.step_count))}_title"]`)||add).focus();
 };
}
