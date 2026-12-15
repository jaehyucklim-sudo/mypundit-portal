import {randomUUID} from './workflow-platform.mjs';
import {quoteEmailTemplate,validateEmailDraft} from '../src/quote-email.js';
import {notificationTemplate,validateNotificationDraft} from '../src/notification-email.js';
import {submissionCompleteTemplate,temporaryPasswordTemplate,draftCompleteTemplate,filingCompleteTemplate} from '../src/progress-email.js';

const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const timestamp=()=>new Date().toISOString();
export function initializeEmailTemplates(state){
  if(!state.quote_email_templates){
    const existing=state.quote_email_template||quoteEmailTemplate;
    state.quote_email_templates={revision:0,default_id:'quote-default',items:[{
      ...existing,kind:'QUOTE',id:'quote-default',name:'기본 견적 안내',active:true,updated_at:null
    }]};
  }
  const library=state.quote_email_templates;
  for(const item of library.items)item.kind ||= 'QUOTE';
  if(!library.general_initialized){
    library.items.push({...notificationTemplate,id:'notification-general',name:'범용 알림',active:true,updated_at:null});
    library.general_initialized=true;library.revision++;
  }
  if(!library.submission_template_initialized){
    library.items.push({...submissionCompleteTemplate,id:'notification-submission-complete',name:'자료 제출 완료 안내',active:true,updated_at:null});
    library.submission_template_initialized=true;library.revision++;
  }
  if(!library.password_template_initialized){
    library.items.push({...temporaryPasswordTemplate,id:'notification-temporary-password',name:'임시 비밀번호 발급 안내',active:true,updated_at:null});
    library.password_template_initialized=true;library.revision++;
  }
  if(!library.filing_templates_initialized){
    for(const [template,id,name] of [
      [draftCompleteTemplate,'notification-draft-complete','신고서 초안 완료 안내'],
      [filingCompleteTemplate,'notification-filing-complete','세금 신고 최종 완료 안내']
    ])if(!library.items.some(item=>item.id===id))library.items.push({...template,id,name,active:true,updated_at:null});
    library.filing_templates_initialized=true;library.revision++;
  }
}
export function defaultEmailTemplate(state){
  const library=state.quote_email_templates;
  return library.items.find(t=>t.id===library.default_id);
}
export function emailTemplateLibrary(state,canManage,kind){
  const library=state.quote_email_templates;
  return {...library,items:library.items.filter(t=>(canManage||t.active)&&(!kind||t.kind===kind)),can_manage:canManage};
}
function validatedFields(value,kind){
  if(kind==='GENERAL')return validateNotificationDraft(value,{template:true});
  const fields=validateEmailDraft(value);
  for(const text of [...Object.values(fields),...Object.values(fields.rich||{})].filter(v=>typeof v==='string'))for(const [,key] of text.matchAll(/\{\{(.*?)\}\}/g)){
    if(!['고객명','담당자명','담당자이메일','케이스명'].includes(key))fail('사용할 수 없는 자동 입력 변수입니다: '+key);
  }
  return fields;
}
export function manageEmailTemplate(state,value,actorId){
  const library=state.quote_email_templates;
  if(Number(value.library_revision)!==library.revision)fail('다른 화면에서 템플릿 목록이 변경되었습니다. 목록을 새로고침한 후 다시 시도해 주세요.',409);
  let item=value.id?library.items.find(t=>t.id===value.id):null;
  if(value.id&&!item)fail('템플릿을 찾을 수 없습니다.',404);
  if(value.mode==='save'||value.mode==='duplicate'){
    const name=String(value.name||'').trim();
    if(!name||name.length>80)fail('템플릿 이름을 1~80자로 입력해 주세요.');
    if(library.items.some(t=>t.name.toLowerCase()===name.toLowerCase()&&(value.mode==='duplicate'||t!==item)))fail('이미 사용 중인 템플릿 이름입니다. 다른 이름을 입력해 주세요.');
    if(value.mode==='duplicate'&&!item)fail('복제할 템플릿을 선택해 주세요.');
    const kind=item?.kind||value.kind||'QUOTE';
    if(!['QUOTE','GENERAL'].includes(kind)||item&&value.kind&&value.kind!==item.kind)fail('기존 템플릿의 형식은 변경할 수 없습니다. 새 템플릿을 추가해 주세요.');
    const fields=validatedFields(value.mode==='duplicate'?item:value,kind);
    if(!item||value.mode==='duplicate'){
      item={id:(kind==='GENERAL'?'notification-':'quote-')+randomUUID(),kind,active:true,revision:0};library.items.push(item);
    }
    // A legacy/plain-text save must not retain stale HTML that overrides the new wording.
    delete item.rich;Object.assign(item,fields,{name});
  }else if(value.mode==='default'){
    if(!item?.active)fail('사용 중인 템플릿만 기본으로 지정할 수 있습니다.');
    if(item.kind!=='QUOTE')fail('견적 안내 형식만 기본 견적 템플릿으로 지정할 수 있습니다.');
    library.default_id=item.id;
  }else if(value.mode==='archive'||value.mode==='restore'){
    if(!item)fail('템플릿을 선택해 주세요.');
    if(value.mode==='archive'&&library.default_id===item.id)fail('다른 템플릿을 기본으로 지정한 후 사용 중지해 주세요.');
    item.active=value.mode==='restore';
  }else fail('템플릿 작업을 확인해 주세요.');
  item.revision=(item.revision||0)+1;item.updated_at=timestamp();item.updated_by=actorId;
  library.revision++;
  // Keep the old API's default object compatible with earlier local clients.
  state.quote_email_template={...defaultEmailTemplate(state)};
  return item;
}
export function saveLegacyEmailTemplate(state,value,actorId){
  const template=defaultEmailTemplate(state);
  if(value.revision!==undefined&&Number(value.revision)!==Number(template.revision||0))fail('다른 화면에서 수정되었습니다. 새로고침 후 다시 시도해 주세요.',409);
  return manageEmailTemplate(state,{...value,id:template.id,name:template.name,mode:'save',library_revision:state.quote_email_templates.revision},actorId);
}
export function emailTemplateSource(state,value,previous,kind='QUOTE'){
  if(value.template_id===undefined)return previous?.template_id?{
    template_id:previous.template_id,template_revision:previous.template_revision,template_name:previous.template_name
  }:{};
  const item=state.quote_email_templates.items.find(t=>t.id===value.template_id);
  if(!item)fail('선택한 이메일 템플릿을 찾을 수 없습니다.');
  if(item.kind!==kind)fail('이메일 용도에 맞는 템플릿을 선택해 주세요.');
  const revision=Number(value.template_revision);
  if(!Number.isInteger(revision)||revision<0||revision>item.revision)fail('이메일 템플릿 버전을 확인해 주세요.');
  if(!item.active&&!(previous?.template_id===item.id&&previous.template_revision===revision))fail('사용 중지된 템플릿입니다. 다른 템플릿을 선택해 주세요.');
  return {template_id:item.id,template_revision:revision,template_name:item.name};
}
