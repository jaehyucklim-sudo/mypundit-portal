import {emailEscape as h} from './quote-email.js';
import {normalizeRich,richValues,fillRich,renderRich,notificationRichKeys} from './email-rich-content.js';
import {buildProgressEmail} from './progress-email.js';
import {MAX_EMAIL_STEPS,emailStepCount,emailStepNumbers} from './email-step-fields.js';

export const notificationTemplate={
  kind:'GENERAL',revision:0,
  subject:'[마이펀딧] {{고객명}}님, 안내드립니다.',
  heading:'{{고객명}} 고객님,\n마이펀딧에서 안내드립니다.',
  body:'안녕하세요, {{고객명}}님.\n펀딧코리아입니다.\n\n고객님의 {{케이스명}} 관련하여 안내드립니다.\n자세한 내용은 마이펀딧에서 확인하실 수 있습니다.',
  highlight:'',
  closing:'궁금하신 사항은 담당자에게 문의해 주세요.\n감사합니다.\n펀딧코리아 드림',
  button_label:'마이펀딧에서 확인하기',button_url:'{{포털주소}}'
};
export const notificationFields=[
  {key:'subject',label:'메일 제목',limit:180,required:true},
  {key:'heading',label:'본문 제목',limit:240,rows:3,required:true},
  {key:'body',label:'안내 본문',limit:12000,rows:9,required:true},
  {key:'credential_title',label:'비밀번호 섹션 제목',limit:80,account:true},
  {key:'credential_value',label:'임시 비밀번호 (별도로 발급한 값)',limit:128,account:true},
  {key:'section_title',label:'안내 섹션 제목',limit:80,progress:true},
  {key:'highlight',label:'강조 안내 (선택)',limit:4000,rows:4},
  {key:'contact',label:'담당자 안내',limit:1000,rows:2,review:true},
  {key:'button_label',label:'버튼 문구 (선택)',limit:80},
  {key:'button_url',label:'버튼 이동 주소 (선택)',limit:2048},
  {key:'button_note',label:'버튼 아래 안내',limit:1000,rows:2,progress:true},
  {key:'notice_title',label:'추가 안내 제목',limit:80,completed:true},
  {key:'notice',label:'추가 안내사항 (선택)',limit:6000,rows:6,completed:true},
  {key:'closing',label:'하단 안내 문구',limit:6000,rows:5}
];
export const notificationVariableNames=['고객명','담당자명','담당자이메일','케이스명','로그인아이디','포털주소','로그인주소','임시비밀번호'];
const stepFields=n=>[
  {key:`step_${n}_title`,label:`${n}단계 제목`,limit:100,step:true},
  {key:`step_${n}_body`,label:`${n}단계 안내`,limit:4000,rows:4,step:true}
];
const fieldsFor=value=>[...notificationFields,...emailStepNumbers(value).flatMap(stepFields)];
const richFieldsFor=value=>notificationRichKeys.filter(key=>!key.startsWith('step_')||emailStepNumbers(value).some(n=>key===`step_${n}_body`));
export function notificationValues(value){
  const rich=richValues(value,richFieldsFor(value));
  return {...Object.fromEntries(fieldsFor(value).map(({key})=>[key,String(value?.[key]??'')])),layout:['PROGRESS','ACCOUNT','REVIEW','COMPLETED'].includes(value?.layout)?value.layout:'STANDARD',step_count:String(emailStepCount(value)),...(Object.keys(rich).length?{rich}:{})};
}
export function fillNotificationTemplate(template,model){
  const origin=new URL(model.portalOrigin||'http://localhost:4173').origin;
  const values={'고객명':model.customer?.name||'고객','담당자명':model.staff?.name||'담당자','담당자이메일':model.staff?.email||'','케이스명':model.case?.name||'','로그인아이디':model.customer?.login||model.customer?.email||'','포털주소':new URL('/sub/portal/app/dashboard.php'+(model.case?.id?'?case_id='+encodeURIComponent(model.case.id):''),origin).href,'로그인주소':new URL('/sub/portal/app/index.php',origin).href};
  values['임시비밀번호']=model.sample?'Sample2026!#':model.temporaryPassword||'';
  return fillRich(template,Object.fromEntries(Object.entries(notificationValues(template)).filter(([key])=>key!=='rich').map(([key,text])=>[key,text.replace(/\{\{(.*?)\}\}/g,(token,name)=>values[name]??token)])),values,richFieldsFor(template));
}
export function notificationHref(value,origin='http://localhost:4173'){
  if(!value)return '';
  if(/[\u0000-\u0020\u007f]/.test(value)||(!/^https?:\/\//i.test(value)&&(!value.startsWith('/')||value.startsWith('//'))))throw Error('버튼 주소는 http://, https:// 또는 /로 시작하는 사이트 경로를 입력해 주세요.');
  let url;try{url=new URL(value,origin);}catch{throw Error('버튼 이동 주소를 확인해 주세요.');}
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('버튼 이동 주소를 확인해 주세요.');
  return url.href;
}
export function validateNotificationDraft(value,{allowEmpty=false,template=false}={}){
  if(value?.layout==='REVIEW'&&value.step_count!==undefined&&(!/^\d+$/.test(String(value.step_count))||Number(value.step_count)>MAX_EMAIL_STEPS))throw Error(`진행 단계는 0~${MAX_EMAIL_STEPS}개로 설정해 주세요.`);
  const result=normalizeRich(value,notificationValues(value),richFieldsFor(value));
  for(const {key,label,limit,required} of fieldsFor(result)){result[key]=result[key].trim();if(result[key].length>limit)throw Error(label+' 입력 길이를 확인해 주세요.');if(!allowEmpty&&required&&!result[key])throw Error(label+'을 입력해 주세요.');}
  if(/[\r\n]/.test(result.subject))throw Error('이메일 제목에는 줄바꿈을 넣을 수 없습니다.');
  if(result.layout==='ACCOUNT'){
    if(template&&result.credential_value!=='{{임시비밀번호}}')throw Error('공통 템플릿에는 {{임시비밀번호}} 변수를 사용해 주세요. 고객별 작성창에서 발급된 값을 입력할 수 있습니다.');
    if(!template&&!allowEmpty&&(!result.credential_value||result.credential_value.includes('{{')))throw Error('이 고객에게 별도로 발급한 임시 비밀번호를 입력해 주세요. 이 작성창은 계정 비밀번호를 변경하지 않습니다.');
  }
  if(result.layout==='REVIEW'&&!allowEmpty)for(const n of emailStepNumbers(result))if(Boolean(result[`step_${n}_title`])!==Boolean(result[`step_${n}_body`]))throw Error(n+'단계 제목과 안내를 함께 입력하거나 둘 다 비워 주세요.');
  if(!allowEmpty&&Boolean(result.button_label)!==Boolean(result.button_url))throw Error('버튼 문구와 이동 주소를 함께 입력하거나 둘 다 비워 주세요.');
  if(result.button_url){const url=template?result.button_url.replace(/\{\{(포털주소|로그인주소)\}\}/g,'https://example.test/'):result.button_url;notificationHref(url);}
  if(template)for(const text of [...Object.values(result),...Object.values(result.rich||{})].filter(v=>typeof v==='string'))for(const [,name] of text.matchAll(/\{\{(.*?)\}\}/g))if(!notificationVariableNames.includes(name))throw Error('사용할 수 없는 자동 입력 변수입니다: '+name);
  return result;
}
function fieldMarkup({key,label,limit,required,rows},value,layout,{template=false}={}){
  if(layout!=='STANDARD')label=key==='body'?'상단 안내 본문':key==='highlight'?(layout==='ACCOUNT'?'로그인 방법 안내':layout==='REVIEW'?'진행 절차 소개':layout==='COMPLETED'?'신고 완료 안내 본문':'진행 안내 본문'):label;
  return `<label class="qe-field">${label}${rows?`<textarea name="${key}" aria-label="${label}" rows="${rows}" maxlength="${limit}" ${required?'required':''}>${h(value[key])}</textarea>`:`<input name="${key}" aria-label="${label}" maxlength="${limit}" value="${h(value[key])}" ${required?'required':''} ${template&&key==='credential_value'?'readonly':''} ${key==='credential_value'?'autocomplete="off"':''}>`}</label>`;
}
export function notificationStepMarkup(n,value){
  return `<div class="ne-step" data-step="${n}"><div class="ne-step-heading"><strong>${n}단계</strong><button type="button" class="qe-button" data-step-remove="${n}" data-editor-action aria-label="${n}단계 삭제">삭제</button></div>${stepFields(n).map(field=>fieldMarkup(field,value,'REVIEW')).join('')}</div>`;
}
function stepsMarkup(value){
  const count=emailStepCount(value);
  return `<section class="ne-steps" aria-label="진행 단계"><div class="ne-step-heading"><strong>진행 단계</strong><span data-step-count>${count}개 단계</span></div><input type="hidden" name="step_count" value="${count}"><div data-step-list>${emailStepNumbers(value).map(n=>notificationStepMarkup(n,value)).join('')}</div><button type="button" class="qe-button" data-step-add data-editor-action ${count>=MAX_EMAIL_STEPS?'disabled data-disabled-when-idle="true"':''}>+ 단계 추가</button><p class="qe-help" data-step-status role="status">${count?`최대 ${MAX_EMAIL_STEPS}단계까지 추가할 수 있습니다.`:'단계 추가를 눌러 안내를 작성해 주세요.'}</p></section>`;
}
export function notificationFieldMarkup(value,{template=false}={}){
  const layout=notificationValues(value).layout;
  return `<input type="hidden" name="layout" value="${layout}">`+notificationFields.filter(f=>(!f.progress||layout!=='STANDARD')&&(!f.account||layout==='ACCOUNT')&&(!f.review||layout==='REVIEW')&&(!f.completed||layout==='COMPLETED')).map(field=>(field.key==='contact'&&layout==='REVIEW'?stepsMarkup(value):'')+fieldMarkup(field,value,layout,{template})).join('')+(layout==='COMPLETED'?'<p class="qe-help">추가 안내사항은 비워두면 표시하지 않습니다. 출금 계좌·일정·납부액은 고객별 알림 작성 시 확인한 내용으로 입력해 주세요.</p>':'')+(layout==='ACCOUNT'?`<p class="qe-help">${template?'임시 비밀번호는 고객별 발급값을 넣는 변수입니다. 샘플 미리보기에는 예시를 표시합니다.':'계정에서 별도로 발급한 임시 비밀번호를 입력하세요. 알림 작성·전송으로 계정 비밀번호가 변경되지는 않습니다.'}</p>`:'');
}
export function buildNotificationEmail(model,draft,{preview=false}={}){
  const origin=new URL(model.portalOrigin||'http://localhost:4173');
  if(!['http:','https:'].includes(origin.protocol))throw Error('포털 주소가 올바르지 않습니다.');
  let href='';try{href=notificationHref(draft.button_url,origin);}catch(error){if(!preview)throw error;}
  const button=Boolean(draft.button_label&&href),assetOrigin=model.assetOrigin||origin;
  if(['PROGRESS','ACCOUNT','REVIEW','COMPLETED'].includes(draft.layout))return buildProgressEmail(model,draft,{href,button,assetOrigin});
  const fontFamily="'Pretendard',Arial,'Malgun Gothic',sans-serif";
  const fonts=[['Regular',400],['Bold',700]].map(([name,weight])=>`@font-face{font-family:'Pretendard';src:url("${h(new URL('/sub/portal/fonts/Pretendard-'+name+'.woff2',assetOrigin).href)}") format('woff2');font-weight:${weight};font-style:normal;font-display:swap}`).join('');
  const logo=new URL('/uploaded/site/brand/storage/web/1036e601ef66c1ea2eacb6c43a583d42305fbe57.png',assetOrigin).href;
  const paragraphs=text=>String(text||'').split(/\n\s*\n/).filter(Boolean).map(p=>`<p style="margin:0 0 16px;overflow-wrap:anywhere">${h(p).replaceAll('\n','<br>')}</p>`).join('');
  const html=`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(draft.subject)}</title><style>${fonts}body{margin:0}table{border-collapse:collapse}p,h1,a{overflow-wrap:anywhere}h1{word-break:keep-all}@media(max-width:520px){.email-pad{padding:24px 18px!important}.email-heading{font-size:26px!important}.email-contact{display:block!important;padding-top:20px!important;text-align:left!important}.email-logo{display:block!important}}</style></head><body style="background:#eef2f8;color:#172033;font-family:${fontFamily};line-height:1.7"><table role="presentation" width="100%" style="font-family:${fontFamily}"><tr><td style="padding:16px 8px"><table role="presentation" width="100%" style="max-width:760px;margin:auto;background:#fff;border:6px solid #203f71"><tr><td class="email-pad" style="padding:36px"><table role="presentation" width="100%"><tr><td class="email-logo"><img src="${h(logo)}" width="164" alt="PUNDIT U.S. TAX SERVICES" style="display:block;max-width:100%;height:auto"></td>${model.staff?.name||model.staff?.email?`<td class="email-contact" style="text-align:right;font-size:14px"><strong>${model.staff.name?'담당자 '+h(model.staff.name):''}</strong><br><span style="color:#526277">${h(model.staff.email||'')}</span></td>`:''}</tr></table><h1 class="email-heading" style="font-size:32px;line-height:1.4;margin:32px 0 24px;color:#10233f;font-weight:700">${h(draft.heading).replaceAll('\n','<br>')}</h1><div style="font-size:16px">${renderRich(draft,'body')}</div>${draft.highlight?.trim()?`<div style="background:#f0f5fc;border-left:3px solid #254ba9;border-radius:8px;padding:20px 22px;margin:24px 0;font-size:16px">${renderRich(draft,'highlight')}</div>`:''}${button?`<table role="presentation" style="margin:28px auto"><tr><td style="background:#254ba9;border-radius:8px;text-align:center"><a ${model.sample?'aria-disabled="true" title="샘플 미리보기에서는 이동하지 않습니다."':`href="${h(href)}" target="_blank" rel="noopener"`} style="display:inline-block;padding:16px 24px;color:#fff;text-decoration:none;font-size:16px;font-weight:700">${h(draft.button_label)} &nbsp;›</a></td></tr></table>`:''}${draft.closing?.trim()?`<div style="border-top:1px solid #dce3ee;padding-top:24px;margin-top:28px;font-size:14px;color:#526277">${renderRich(draft,'closing')}</div>`:''}</td></tr></table></td></tr></table></body></html>`;
  return {subject:draft.subject,html,body:[draft.heading,draft.body,draft.highlight,button?draft.button_label+'\n'+href:'',draft.closing].filter(Boolean).join('\n\n'),href:button?href:''};
}
