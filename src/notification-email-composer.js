import {mountEmailEditors,readEmailForm,setEmailForm,setEmailEditorsReadOnly,validateEmailEditors,destroyEmailEditors} from './email-rich-editor.js';
import {emailEscape as h} from './quote-email.js';
import {notificationFieldMarkup,notificationValues,validateNotificationDraft,buildNotificationEmail} from './notification-email.js';
import {mountNotificationSteps} from './notification-step-editor.js';

export async function openNotificationComposer({api,template,signal,confirmDiscard,onSent=()=>{}}){
  const cases=await api('cases');
  let data=null,caseId='',saved='',busy=false,frame=0,closed=false;
  const dialog=document.createElement('dialog');dialog.className='qe-dialog qe-notification';dialog.setAttribute('aria-labelledby','notification-heading');
  dialog.innerHTML=`<header class="qe-header"><div><p class="qe-eyebrow">${h(template.name)}</p><h2 id="notification-heading">고객에게 보낼 알림 작성</h2></div><button type="button" class="qe-close" aria-label="알림 작성 닫기">×</button></header><div class="qe-mobile-tabs" aria-label="알림 화면 선택"><button type="button" data-pane="edit" aria-pressed="true">작성</button><button type="button" data-pane="preview" aria-pressed="false">미리보기</button></div><div class="qe-layout" data-pane="edit"><section class="qe-edit"><label class="qe-field">받을 고객 · 케이스<select aria-label="받을 고객 · 케이스"><option value="" disabled selected>고객을 선택해 주세요</option></select></label><div class="qe-recipient" hidden></div><form class="qe-form" hidden></form></section><section class="qe-preview" aria-label="알림 이메일 미리보기"><div class="qe-preview-head"><strong>고객이 받는 알림</strong><p>고객을 선택하면 실제 정보로 미리보기를 표시합니다.</p></div><div class="qe-notification-empty">받을 고객을 먼저 선택해 주세요.</div><iframe title="알림 이메일 미리보기" sandbox="allow-popups allow-popups-to-escape-sandbox" hidden></iframe></section></div><footer class="qe-footer"><div class="qe-feedback"><p class="qe-status" role="status" aria-live="polite"></p><p class="qe-error" role="alert" hidden></p><small>로컬 메일함에만 기록됩니다. 실제 이메일은 발송되지 않습니다.</small></div><div class="qe-actions"><button type="button" class="qe-button qe-cancel">취소</button><button type="button" class="qe-button qe-save" disabled>알림 초안 저장</button><button type="button" class="qe-button qe-primary qe-send" disabled>알림 전송</button></div></footer>`;
  const form=dialog.querySelector('form'),picker=dialog.querySelector('select'),iframe=dialog.querySelector('iframe');
  const pickerField=picker.parentElement;
  const searchField=document.createElement('div');searchField.className='qe-field qe-case-search';
  searchField.innerHTML='<label for="notification-case-search">고객·케이스 검색</label><input id="notification-case-search" type="search" placeholder="고객명 또는 케이스명 검색" autocomplete="off" aria-controls="notification-case" aria-describedby="notification-case-results">';
  pickerField.before(searchField);picker.id='notification-case';picker.setAttribute('aria-describedby','notification-case-results');
  const search=searchField.querySelector('input');
  const searchResult=document.createElement('p');searchResult.id='notification-case-results';searchResult.className='qe-help';searchResult.setAttribute('role','status');searchResult.setAttribute('aria-live','polite');
  pickerField.after(searchResult);
  const normalize=value=>String(value??'').normalize('NFKC').toLocaleLowerCase();
  const options=items=>items.map(c=>`<option value="${h(c.id)}">${h(c.customer_name)} · ${h(c.name)}</option>`).join('');
  const filterCases=()=>{
    const query=normalize(search.value).trim(),words=query.split(/\s+/).filter(Boolean);
    const matches=cases.filter(c=>words.every(word=>normalize(`${c.customer_name} ${c.name}`).includes(word)));
    const selected=cases.find(c=>String(c.id)===caseId),retained=selected&&!matches.includes(selected);
    picker.innerHTML=`<option value="" disabled>${matches.length?'고객을 선택해 주세요':'검색 결과가 없습니다'}</option>${retained?`<optgroup label="현재 선택">${options([selected])}</optgroup><optgroup label="검색 결과">${options(matches)}</optgroup>`:options(matches)}`;
    picker.value=caseId;picker.disabled=busy||!matches.length;search.disabled=busy||!cases.length;
    searchResult.textContent=!cases.length?'알림을 받을 고객의 케이스가 없습니다.':query?(matches.length?`검색 결과 ${matches.length}개`:'검색 결과가 없습니다. 다른 검색어를 입력해 주세요.'):`전체 ${cases.length}개`;
    if(retained)searchResult.textContent+=' · 현재 선택한 고객은 유지됩니다.';
  };
  search.oninput=filterCases;filterCases();
  const read=()=>notificationValues(readEmailForm(form));
  const dirty=()=>Boolean(data)&&JSON.stringify(read())!==saved;
  const status=message=>dialog.querySelector('.qe-status').textContent=message;
  const error=message=>{const el=dialog.querySelector('.qe-error');el.hidden=!message;el.textContent=message;};
  const pane=value=>{dialog.querySelector('.qe-layout').dataset.pane=value;dialog.querySelectorAll('.qe-mobile-tabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pane===value)));};
  const preview=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{if(!data||closed)return;iframe.srcdoc=buildNotificationEmail({...data.model,assetOrigin:location.origin},read(),{preview:true}).html;});};
  const cleanup=()=>{destroyEmailEditors(form);closed=true;cancelAnimationFrame(frame);window.removeEventListener('beforeunload',unload);dialog.remove();};
  const unload=e=>{if(dirty()){e.preventDefault();e.returnValue='';}};
  const close=async()=>{if(busy)return;if(dirty()&&!await confirmDiscard('알림 작성 닫기','저장하지 않은 알림 변경사항을 버릴까요?','닫기'))return;dialog.close();};
  const work=async task=>{
    if(busy)return;busy=true;setEmailEditorsReadOnly(form,true);error('');dialog.setAttribute('aria-busy','true');picker.disabled=true;search.disabled=true;dialog.querySelectorAll('button').forEach(b=>b.disabled=true);form.querySelectorAll('input,textarea').forEach(el=>el.readOnly=true);
    try{await task();}catch(e){if(!closed)error(e.message||'처리하지 못했습니다.');}finally{busy=false;if(!closed){dialog.removeAttribute('aria-busy');filterCases();dialog.querySelectorAll('button').forEach(b=>b.disabled=false);dialog.querySelector('.qe-save').disabled=!data;dialog.querySelector('.qe-send').disabled=!data;form.querySelectorAll('input,textarea').forEach(el=>el.readOnly=false);setEmailEditorsReadOnly(form,false);}}
  };
  picker.onchange=async()=>{
    const next=picker.value;if(!next||busy)return;
    if(dirty()&&!await confirmDiscard('받을 고객 변경','현재 작성 중인 알림을 버리고 다른 고객을 선택할까요?','고객 변경')){filterCases();return;}
    void work(async()=>{
      let result;try{result=await api('notification_email_preview',{case_id:next,template_id:template.id});}catch(e){picker.value=caseId;throw e;}
      if(closed)return;data=result;caseId=next;form.hidden=false;destroyEmailEditors(form);form.innerHTML=notificationFieldMarkup(data.draft);mountEmailEditors(form,data.draft);mountNotificationSteps(form,{confirmRemove:confirmDiscard});setEmailEditorsReadOnly(form,true);
      saved=JSON.stringify(notificationValues(data.draft));
      const recipient=dialog.querySelector('.qe-recipient');recipient.hidden=false;recipient.innerHTML=`<span>받는 사람</span><strong>${h(data.model.customer.name)}</strong><div>${h(data.model.customer.email)}</div><p>${h(data.model.case.name)}</p>`;
      dialog.querySelector('.qe-notification-empty').hidden=true;iframe.hidden=false;dialog.querySelector('.qe-preview-head p').textContent='입력한 내용이 이 고객의 알림에만 적용됩니다.';
      status(data.has_saved_draft?'저장된 고객별 알림 초안을 불러왔습니다.':'템플릿에 고객 정보를 반영했습니다. 안내 내용을 확인해 주세요.');preview();
    });
  };
  form.onsubmit=e=>e.preventDefault();form.oninput=()=>{status('작성 중 · 미리보기에 반영되었습니다.');preview();};
  const payload=email=>({case_id:caseId,template_id:template.id,template_revision:data.draft.template_revision,revision:data.draft.revision,email});
  dialog.querySelector('.qe-save').onclick=()=>work(async()=>{
    const result=await api('notification_email_draft_save',payload(read()));data.draft=result;
    setEmailForm(form,result);
    saved=JSON.stringify(read());status('이 고객의 알림 초안을 저장했습니다.');preview();
  });
  dialog.querySelector('.qe-send').onclick=()=>{
    if(!data||busy)return;if(!form.checkValidity()){pane('edit');form.reportValidity();return;}pane('edit');if(!validateEmailEditors(form))return;
    void work(async()=>{const email=validateNotificationDraft(read()),result=await api('notification_email_send',payload(email));saved=JSON.stringify(read());dialog.close();onSent(result);});
  };
  dialog.querySelector('.qe-close').onclick=close;dialog.querySelector('.qe-cancel').onclick=close;
  dialog.querySelectorAll('.qe-mobile-tabs button').forEach(button=>button.onclick=()=>pane(button.dataset.pane));
  dialog.oncancel=e=>{e.preventDefault();void close();};dialog.addEventListener('close',cleanup,{once:true});signal?.addEventListener('abort',cleanup,{once:true});window.addEventListener('beforeunload',unload);
  document.body.append(dialog);dialog.showModal();search.focus();return dialog;
}
