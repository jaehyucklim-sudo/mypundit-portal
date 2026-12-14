import {mountEmailEditors,readEmailForm,setEmailForm,setEmailEditorsReadOnly,validateEmailEditors,destroyEmailEditors,showEmailEditPane} from './email-rich-editor.js';
import {buildQuoteEmail,fillEmailTemplate,validateEmailDraft,emailEscape as h} from './quote-email.js';

export async function openQuoteEmailComposer({api,caseId,quote,mode='new',onSent,signal,confirmDiscard}) {
  const data=await api('quote_email_preview',{case_id:caseId,quote:mode==='resend'?undefined:quote});
  if(!document.getElementById('quote-email-style')){const link=document.createElement('link');link.id='quote-email-style';link.rel='stylesheet';link.href='/src/quote-email-composer.css';document.head.append(link);await new Promise(resolve=>{link.onload=resolve;link.onerror=resolve;});}
  let draft={...data.draft},templates=data.templates||[data.template],source=provenance(draft),saved=JSON.stringify({...fields(draft),...source}),busy=false,frame=0;
  const dialog=document.createElement('dialog');dialog.className='qe-dialog';dialog.setAttribute('aria-labelledby','qe-heading');
  const field=(key,label,type='textarea',value=draft[key])=>`<label class="qe-field">${label}${type==='input'?`<input aria-label="${label}" name="${key}" value="${h(value)}" maxlength="180" required>`:`<textarea aria-label="${label}" name="${key}" rows="${key==='consultation'?11:7}" maxlength="${key==='consultation'?12000:6000}" ${key==='consultation'?'required':''}>${h(value)}</textarea>`}</label>`;
  dialog.innerHTML=`<header class="qe-header"><div><p class="qe-eyebrow">견적 안내</p><h2 id="qe-heading">고객에게 보낼 이메일 작성</h2></div><button type="button" class="qe-close" aria-label="이메일 작성 닫기">×</button></header><div class="qe-mobile-tabs" aria-label="이메일 화면 선택"><button type="button" data-pane="edit" aria-pressed="true">작성</button><button type="button" data-pane="preview" aria-pressed="false">미리보기</button></div><div class="qe-layout" data-pane="edit"><section class="qe-edit"><div class="qe-recipient"><span>받는 사람</span><strong>${h(data.model.customer.name)}</strong><div>${h(data.model.customer.email)}</div><p>담당자 ${h(data.model.staff.name)}${data.model.staff.email?' · '+h(data.model.staff.email):''}</p></div><div class="qe-template-picker"><label class="qe-field">사용할 템플릿<select aria-label="사용할 템플릿">${templates.map(t=>`<option value="${h(t.id)}" ${t.id===(draft.template_id||data.default_template_id)?'selected':''}>${h(t.name)}${t.id===data.default_template_id?' (기본)':''}</option>`).join('')}</select></label><div class="qe-picker-actions"><button type="button" class="qe-button qe-load">템플릿 불러오기</button><button type="button" class="qe-button qe-refresh">목록 새로고침</button></div><p class="qe-help qe-source">${data.has_saved_draft?'저장된 고객별 초안을 불러왔습니다.':'기본 템플릿으로 새 이메일을 시작합니다.'}</p>${data.can_edit_template?'<a class="qe-manage-link" href="/sub/portal/admin/index.php?view=settings&amp;tab=email" target="_blank" rel="noopener">설정에서 템플릿 관리 ↗</a>':''}</div><form class="qe-form">${field('subject','메일 제목','input')}${field('consultation','상담 안내 내용')}<p class="qe-help">고객별 상담 내용을 직접 작성해 주세요. 이메일의 연한 파란색 영역에 표시됩니다.</p>${field('closing','하단 안내 문구')}</form></section><section class="qe-preview" aria-label="이메일 미리보기"><div class="qe-preview-head"><strong>고객이 받는 이메일</strong><span>서비스 ${data.model.quote.items.length}개 · 총 ${Number(data.model.quote.total).toLocaleString('ko-KR')}원</span><p>${data.model.quote.items.length?"서비스·금액·계약금은 현재 견적에서 자동으로 반영됩니다.":"견적 화면에서 서비스를 선택하면 전송할 수 있습니다."}</p></div><iframe title="견적 이메일 미리보기" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe></section></div><footer class="qe-footer"><div class="qe-feedback"><p class="qe-status" role="status" aria-live="polite"></p><p class="qe-error" role="alert" hidden></p><small>로컬 메일함에만 기록됩니다. 실제 이메일은 발송되지 않습니다.</small></div><div class="qe-actions"><button type="button" class="qe-button qe-cancel">취소</button><button type="button" class="qe-button qe-save">메일 초안 저장</button><button type="button" class="qe-button qe-primary qe-send">${mode==='resend'?'이메일 다시 전송':'견적 저장 후 전송'}</button></div></footer>`;
  const form=dialog.querySelector('.qe-form'),picker=dialog.querySelector('.qe-template-picker select');
  function provenance(v){return v.template_id?{template_id:v.template_id,template_revision:v.template_revision}:{};}
  function fields(v){return {...Object.fromEntries(['subject','consultation','closing'].map(k=>[k,v[k]||''])),...(v.rich?{rich:v.rich}:{})};}
  mountEmailEditors(form,draft);const read=readEmailForm;
  const dirty=()=>JSON.stringify({...read(form),...source})!==saved;
  const status=text=>dialog.querySelector('.qe-status').textContent=text;
  const error=text=>{const el=dialog.querySelector('.qe-error');el.hidden=!text;el.textContent=text;};
  const preview=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{dialog.querySelector('iframe').srcdoc=buildQuoteEmail({...data.model,assetOrigin:location.origin},read(form)).html;});};
  const unload=e=>{if(dirty()){e.preventDefault();e.returnValue='';}};
  const cleanup=()=>{destroyEmailEditors(form);cancelAnimationFrame(frame);window.removeEventListener('beforeunload',unload);dialog.remove();};
  const close=async()=>{if(busy)return;if(dirty()&&!await confirmDiscard('이메일 작성 닫기','저장하지 않은 이메일 변경사항을 버릴까요?','닫기'))return;dialog.close();};
  dialog.addEventListener('cancel',e=>{e.preventDefault();void close();});dialog.addEventListener('close',cleanup,{once:true});
  dialog.querySelector('.qe-close').onclick=close;dialog.querySelector('.qe-cancel').onclick=close;
  window.addEventListener('beforeunload',unload);signal?.addEventListener('abort',cleanup,{once:true});
  const work=async fn=>{if(busy)return;busy=true;setEmailEditorsReadOnly(form,true);picker.disabled=true;error('');dialog.setAttribute('aria-busy','true');dialog.querySelectorAll('button').forEach(b=>b.disabled=true);form.querySelectorAll('input,textarea').forEach(e=>e.readOnly=true);try{await fn();}catch(e){error(e.message||'처리하지 못했습니다.');}finally{busy=false;picker.disabled=false;dialog.removeAttribute('aria-busy');dialog.querySelectorAll('button').forEach(b=>b.disabled=false);dialog.querySelector('.qe-send').disabled=!data.model.quote.items.length;form.querySelectorAll('input,textarea').forEach(e=>e.readOnly=false);setEmailEditorsReadOnly(form,false);}};
  form.onsubmit=e=>e.preventDefault();form.oninput=()=>{status('작성 중 · 미리보기에 반영되었습니다.');preview();};
  dialog.querySelector('.qe-save').onclick=()=>work(async()=>{draft=await api('quote_email_draft_save',{case_id:caseId,revision:draft.revision,...read(form),...source});setEmailForm(form,draft);preview();source=provenance(draft);saved=JSON.stringify({...fields(draft),...source});data.has_saved_draft=true;status('이 고객의 이메일 초안을 저장했습니다.');});
  dialog.querySelector('.qe-send').onclick=()=>{if(!form.checkValidity()){showEmailEditPane(form);form.reportValidity();return;}if(!validateEmailEditors(form))return;void work(async()=>{const email=validateEmailDraft(read(form));if(!data.model.quote.items.length)throw Error('견적 화면에서 수량이 있는 서비스 항목을 선택해 주세요.');const result=await api('quote_email_send',{case_id:caseId,mode,quote,email,email_revision:draft.revision,...source});saved=JSON.stringify({...email,...source});dialog.close();await onSent(result);});};
  dialog.querySelector('.qe-refresh').onclick=()=>work(async()=>{
    const library=await api('quote_email_templates'),selected=picker.value;
    templates=library.items.filter(t=>t.active&&t.kind!=='GENERAL');data.default_template_id=library.default_id;
    picker.replaceChildren(...templates.map(t=>{const option=document.createElement('option');option.value=t.id;option.textContent=t.name+(t.id===library.default_id?' (기본)':'');return option;}));
    picker.value=templates.some(t=>t.id===selected)?selected:library.default_id;
    status('템플릿 목록을 새로고침했습니다. 작성 중인 고객별 문구는 유지됩니다.');
  });
  dialog.querySelector('.qe-load').onclick=async()=>{
    if(busy)return;
    const template=templates.find(t=>t.id===picker.value);if(!template)return;
    if((dirty()||data.has_saved_draft)&&!await confirmDiscard('템플릿 불러오기','현재 고객별 이메일 문구를 선택한 템플릿으로 바꿀까요? 저장한 초안은 다시 저장하기 전까지 유지됩니다.','불러오기'))return;
    const values=fillEmailTemplate(template,data.model);setEmailForm(form,values);
    source=provenance({template_id:template.id,template_revision:template.revision});
    dialog.querySelector('.qe-source').textContent=template.name+' 템플릿을 적용했습니다.';
    preview();status('고객별 내용을 확인한 후 초안을 저장하거나 전송해 주세요.');
  };
  dialog.querySelectorAll('[data-pane]').forEach(b=>{if(b.tagName!=='BUTTON')return;b.onclick=()=>{dialog.querySelector('.qe-layout').dataset.pane=b.dataset.pane;dialog.querySelectorAll('.qe-mobile-tabs button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));};});
  dialog.querySelector('.qe-send').disabled=!data.model.quote.items.length;document.body.append(dialog);dialog.showModal();form.elements.subject.focus();preview();
  return dialog;
}
