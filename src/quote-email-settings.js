import {mountEmailEditors,readEmailForm,setEmailForm,setEmailEditorsReadOnly,validateEmailEditors,destroyEmailEditors} from './email-rich-editor.js';
import {notificationTemplate,notificationFieldMarkup,notificationVariableNames,fillNotificationTemplate,buildNotificationEmail} from './notification-email.js';
import {openNotificationComposer} from './notification-email-composer.js';
import {mountNotificationSteps} from './notification-step-editor.js';
import {buildQuoteEmail,fillEmailTemplate,emailEscape as h,quoteEmailTemplate} from './quote-email.js';

// Reusable wording lives here; customer drafts and sent snapshots are never edited here.
export async function mountQuoteEmailSettings({root,api,signal,onDirty=()=>{}}){
  for(const [id,href] of [['quote-email-style','/src/quote-email-composer.css'],['quote-email-settings-style','/src/quote-email-settings.css']]){
    if(document.getElementById(id))continue;
    const link=document.createElement('link');link.id=id;link.rel='stylesheet';link.href=href;
    await new Promise(resolve=>{link.onload=resolve;link.onerror=resolve;document.head.append(link);});
  }
  root.classList.add('qe-settings');
  let library,baseline='',dirty=false,busy=false,showArchived=false,frame=0;
  const model={sample:true,case:{id:'sample',name:'2026 정기신고'},customer:{name:'홍길동',email:'customer@example.test'},staff:{name:'김펀딧',email:'staff@example.test'},quote:{items:[{name:'Federal Tax Return – Basic',quantity:1,unit_price:300000},{name:'State Tax Return – Basic',quantity:1,unit_price:200000}],total:550000,vat:50000,deposit:275000},portalOrigin:location.origin,assetOrigin:location.origin};
  const markDirty=value=>{dirty=value;onDirty(value);};
  const read=()=>readEmailForm(root.querySelector('form'));
  const setStatus=(message,error=false)=>{const el=root.querySelector(error?'.qt-error':'.qt-status');el.textContent=message;el.hidden=!message;if(error&&message){el.tabIndex=-1;el.focus();el.scrollIntoView({block:'center'});}};
  const confirm=async(title,text,label='확인')=>{
    const dialog=document.createElement('dialog');dialog.className='qt-confirm';dialog.setAttribute('aria-label',title);
    dialog.innerHTML=`<h2>${h(title)}</h2><p>${h(text)}</p><div class="qt-actions"><button type="button" class="qe-button" data-answer="cancel">취소</button><button type="button" class="qe-button qe-primary" data-answer="ok">${h(label)}</button></div>`;
    document.body.append(dialog);dialog.showModal();
    return new Promise(resolve=>{const finish=value=>{dialog.close();dialog.remove();resolve(value);};dialog.oncancel=e=>{e.preventDefault();finish(false);};dialog.querySelectorAll('button').forEach(b=>b.onclick=()=>finish(b.dataset.answer==='ok'));signal?.addEventListener('abort',()=>finish(false),{once:true});});
  };
  const discard=()=>!dirty||confirm('템플릿 변경사항','저장하지 않은 변경사항을 버릴까요?','변경사항 버리기');
  const work=async task=>{
    if(busy)return;busy=true;const editing=root.querySelector('form');if(editing)setEmailEditorsReadOnly(editing,true);setStatus('',true);root.setAttribute('aria-busy','true');
    const controls=[...root.querySelectorAll('button,input,textarea,select')].map(el=>[el,el.disabled]);controls.forEach(([el])=>el.disabled=true);
    try{await task();}catch(error){setStatus(error.message||'처리하지 못했습니다.',true);}finally{busy=false;root.removeAttribute('aria-busy');controls.forEach(([el,disabled])=>el.disabled=disabled);if(editing)setEmailEditorsReadOnly(editing,false);}
  };
  const refresh=async()=>{library=await api('quote_email_templates');};
  const manage=async values=>{const result=await api('quote_email_template_manage',{...values,library_revision:library.revision});await refresh();return result;};
  const feedback=()=>'<p class="qt-status" role="status" aria-live="polite" hidden></p><p class="qt-error" role="alert" hidden></p>';
  function list(message=''){
    cancelAnimationFrame(frame);destroyEmailEditors(root.querySelector('form'));markDirty(false);
    const items=library.items.filter(t=>showArchived||t.active);
    root.innerHTML=`<div class="qt-heading"><div><h2 class="app-section-title">이메일 템플릿<span class="app-dot" aria-hidden="true"></span></h2><p class="app-section-desc">견적 안내와 범용 알림 템플릿을 만들고 고객별 이메일에 사용합니다.</p></div><button type="button" class="qe-button qe-primary" data-new>템플릿 추가</button></div><div class="qt-toolbar"><label><input type="checkbox" ${showArchived?'checked':''} data-archived> 사용 중지 포함</label><span>${items.length}개</span><button type="button" class="qe-button" data-refresh>목록 새로고침</button></div>${feedback()}<div class="qt-list">${items.map(t=>`<article class="qt-row"><div class="qt-row-main"><div class="qt-row-title"><strong>${h(t.name)}</strong><span class="qt-badge qt-muted-badge">${t.kind==='GENERAL'?'범용 알림':'견적 안내'}</span>${t.id===library.default_id?'<span class="qt-badge">기본</span>':''}${!t.active?'<span class="qt-badge qt-muted-badge">사용 중지</span>':''}</div><p>${h(t.subject)}</p><small>${t.updated_at?'수정 '+h(new Date(t.updated_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})):t.kind==='GENERAL'?'기본 제공 템플릿':'기존 공통 템플릿에서 가져옴'}</small></div><div class="qt-row-actions">${t.kind==='GENERAL'&&t.active?`<button type="button" class="qe-button" data-compose="${h(t.id)}" aria-label="${h(t.name)} 알림 작성">알림 작성</button>`:''}<button type="button" class="qe-button" data-edit="${h(t.id)}" aria-label="${h(t.name)} 수정">수정</button></div></article>`).join('')||'<p class="qt-empty">표시할 템플릿이 없습니다. 새 템플릿을 추가해 주세요.</p>'}</div><p class="qt-note">기본 견적 템플릿은 새 견적 이메일에 적용됩니다. 범용 알림은 알림 작성에서 고객을 선택해 사용하세요.</p>`;
    root.querySelector('[data-new]').onclick=()=>edit(null);
    root.querySelector('[data-archived]').onchange=e=>{showArchived=e.target.checked;list();};
    root.querySelector('[data-refresh]').onclick=()=>work(async()=>{await refresh();list('목록을 새로고침했습니다.');});
    root.querySelectorAll('[data-edit]').forEach(button=>button.onclick=()=>edit(library.items.find(t=>t.id===button.dataset.edit)));
    root.querySelectorAll('[data-compose]').forEach(button=>button.onclick=()=>work(()=>openNotificationComposer({api,template:library.items.find(t=>t.id===button.dataset.compose),signal,confirmDiscard:confirm,onSent:()=>setStatus('고객 알림을 로컬 메일함에 기록했습니다.')})));
    if(message)setStatus(message);
  }
  function edit(item,values=null,message=''){
    destroyEmailEditors(root.querySelector('form'));markDirty(false);
    const value=values||item||{...notificationTemplate,name:''},general=value.kind==='GENERAL';
    const field=(name,label,type='textarea')=>`<label class="qe-field">${label}${type==='input'?`<input name="${name}" aria-label="${label}" maxlength="${name==='name'?80:180}" value="${h(value[name])}" required>`:`<textarea name="${name}" aria-label="${label}" rows="${name==='consultation'?9:6}" maxlength="${name==='consultation'?12000:6000}" ${name==='consultation'?'required':''}>${h(value[name])}</textarea>`}</label>`;
    root.innerHTML=`<div class="qt-heading"><div><h2 class="app-section-title">${item?'템플릿 수정':'템플릿 추가'}<span class="app-dot" aria-hidden="true"></span></h2><p class="app-section-desc">${general?'견적 표 없이 제목, 본문, 안내 섹션과 버튼을 구성합니다. 본문은 서식 도구로 편집할 수 있습니다.':'이 문구는 선택한 고객의 정보와 견적으로 자동 완성됩니다.'}</p></div><button type="button" class="qe-button" data-back>목록으로</button></div>${item?`<div class="qt-toolbar"><span class="qt-badge ${item.active?'':'qt-muted-badge'}">${!item.active?'사용 중지':item.id===library.default_id?'기본 템플릿':'사용 중'}</span><div class="qt-actions"><button type="button" class="qe-button" data-duplicate>복제</button>${!general&&item.id!==library.default_id&&item.active?'<button type="button" class="qe-button" data-default>기본으로 지정</button>':''}<button type="button" class="qe-button" data-status ${item.id===library.default_id?'disabled title="다른 템플릿을 기본으로 지정한 후 중지할 수 있습니다."':''}>${item.active?'사용 중지':'다시 사용'}</button></div></div>`:''}<div class="qt-editor-tabs" aria-label="템플릿 화면 선택"><button type="button" class="qe-button" data-pane="edit" aria-pressed="true">문구 작성</button><button type="button" class="qe-button" data-pane="preview" aria-pressed="false">미리보기</button></div>${feedback()}<div class="qt-editor" data-pane="edit"><form class="qt-form"><label class="qe-field">템플릿 형식<select name="kind" aria-label="템플릿 형식" ${item?'disabled':''}><option value="GENERAL" ${general?'selected':''}>범용 알림</option><option value="QUOTE" ${!general?'selected':''}>견적 안내</option></select></label>${field('name','템플릿 이름','input')}<p class="qt-variables">자동 입력: ${(general?notificationVariableNames:['고객명','담당자명','담당자이메일','케이스명']).map(key=>`<span>{{${key}}}</span>`).join(' ')}</p>${general?notificationFieldMarkup(value,{template:true}):field('subject','메일 제목','input')+field('consultation','상담 안내 기본 문구')+field('closing','하단 안내 문구')}<p class="qe-help">${general?'강조 안내는 비워두면 표시하지 않습니다. 버튼을 빼려면 문구와 주소를 모두 비워 주세요. 주소는 {{포털주소}}, {{로그인주소}} 또는 직접 입력한 링크를 사용할 수 있습니다.':'발송 전 고객별 작성창에서 상담 내용을 수정할 수 있습니다.'}</p><div class="qt-save"><button type="submit" class="qe-button qe-primary">템플릿 저장</button><button type="button" class="qe-button" data-cancel>취소</button></div></form><section class="qt-preview" aria-label="템플릿 미리보기"><div class="qe-preview-head"><strong>샘플 이메일 미리보기</strong><p>${general?'예시 고객 정보입니다. 고객별 알림 작성 시 실제 정보로 바뀝니다.':'예시 고객·서비스·금액입니다. 실제 이메일에는 해당 고객의 견적이 반영됩니다.'}</p></div><iframe title="템플릿 샘플 미리보기" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe></section></div><p class="qt-note">여기서 저장한 변경사항은 이후 템플릿을 불러올 때 적용됩니다. 기존 고객 초안과 발송 기록은 유지됩니다.</p>`;
    const form=root.querySelector('form');mountEmailEditors(form,value);mountNotificationSteps(form,{confirmRemove:confirm});baseline=JSON.stringify(read());
    const preview=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{const rendered=general?buildNotificationEmail(model,fillNotificationTemplate(read(),model),{preview:true}):buildQuoteEmail(model,fillEmailTemplate(read(),model));root.querySelector('iframe').srcdoc=rendered.html.replace('href="'+h(rendered.href)+'" target="_blank" rel="noopener"','aria-disabled="true" title="샘플 미리보기에서는 이동하지 않습니다."');});};
    form.oninput=()=>{setStatus('',true);markDirty(JSON.stringify(read())!==baseline);setStatus(dirty?'저장하지 않은 변경사항이 있습니다.':'');preview();};
    form.elements.kind.onchange=async()=>{
      const current=read(),next=form.elements.kind.value;
      const changed=Object.entries(current).some(([key,value])=>key!=='kind'&&value!==JSON.parse(baseline)[key]);
      if(changed&&!await confirm('템플릿 형식 변경','형식을 바꾸면 작성 중인 문구가 새 형식의 기본 문구로 바뀝니다. 계속할까요?','형식 변경')){form.elements.kind.value=general?'GENERAL':'QUOTE';markDirty(JSON.stringify(read())!==baseline);return;}
      edit(null,{...(next==='GENERAL'?notificationTemplate:quoteEmailTemplate),kind:next,name:current.name});
    };
    const back=async()=>{if(busy||!await discard())return;list();root.querySelector('[data-new]').focus();};
    root.querySelector('[data-back]').onclick=back;root.querySelector('[data-cancel]').onclick=back;
    form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity()||!validateEmailEditors(form))return;const fields=read();void work(async()=>{const saved=await manage({mode:'save',id:item?.id,...fields});edit(library.items.find(t=>t.id===saved.id),null,'템플릿을 저장했습니다.');});};
    root.querySelector('[data-duplicate]')?.addEventListener('click',async()=>{
      if(busy||!await discard())return;
      let suffix=1,name;do{name=item.name.slice(0,65)+' (복사'+(suffix===1?'':' '+suffix)+')';suffix++;}while(library.items.some(t=>t.name===name));
      void work(async()=>{const saved=await manage({mode:'duplicate',id:item.id,name});edit(library.items.find(t=>t.id===saved.id),null,'템플릿을 복제했습니다. 이름과 문구를 수정해 주세요.');});
    });
    root.querySelector('[data-default]')?.addEventListener('click',async()=>{
      if(busy||!await discard())return;
      if(!await confirm('기본 템플릿 지정','새 이메일을 시작할 때 이 템플릿을 자동으로 적용할까요?','기본으로 지정'))return;
      void work(async()=>{await manage({mode:'default',id:item.id});edit(library.items.find(t=>t.id===item.id),null,'기본 템플릿으로 지정했습니다.');});
    });
    root.querySelector('[data-status]')?.addEventListener('click',async()=>{
      if(busy||!await discard())return;
      if(!await confirm(item.active?'템플릿 사용 중지':'템플릿 다시 사용',item.active?'고객별 작성창의 선택 목록에서 제외합니다. 기존 초안과 발송 기록은 유지됩니다.':'고객별 작성창에서 다시 선택할 수 있습니다.',item.active?'사용 중지':'다시 사용'))return;
      void work(async()=>{await manage({mode:item.active?'archive':'restore',id:item.id});edit(library.items.find(t=>t.id===item.id),null,item.active?'템플릿 사용을 중지했습니다.':'템플릿을 다시 사용할 수 있습니다.');});
    });
    root.querySelectorAll('.qt-editor-tabs button').forEach(button=>button.onclick=()=>{root.querySelector('.qt-editor').dataset.pane=button.dataset.pane;root.querySelectorAll('.qt-editor-tabs button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));});
    if(message)setStatus(message);preview();form.elements.name.focus({preventScroll:true});
  }
  const unload=e=>{if(dirty){e.preventDefault();e.returnValue='';}};
  window.addEventListener('beforeunload',unload,{signal});
  signal?.addEventListener('abort',()=>{cancelAnimationFrame(frame);destroyEmailEditors(root.querySelector('form'));},{once:true});
  root.innerHTML='<p role="status">이메일 템플릿을 불러오는 중입니다.</p>';
  try{await refresh();list();}catch(error){root.innerHTML=`<p class="qt-error" role="alert">${h(error.message)}</p><button type="button" class="qe-button">다시 불러오기</button>`;root.querySelector('button').onclick=()=>mountQuoteEmailSettings({root,api,signal,onDirty});}
  return {isDirty:()=>dirty};
}
