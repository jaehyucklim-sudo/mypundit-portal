import {emailEscape as h} from './quote-email.js';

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
  {key:'highlight',label:'강조 안내 (선택)',limit:4000,rows:4},
  {key:'closing',label:'하단 안내 문구',limit:6000,rows:5},
  {key:'button_label',label:'버튼 문구 (선택)',limit:80},
  {key:'button_url',label:'버튼 이동 주소 (선택)',limit:2048}
];
export const notificationVariableNames=['고객명','담당자명','담당자이메일','케이스명','로그인아이디','포털주소','로그인주소'];
export function notificationValues(value){return Object.fromEntries(notificationFields.map(({key})=>[key,String(value?.[key]??'')]));}
export function fillNotificationTemplate(template,model){
  const origin=new URL(model.portalOrigin||'http://localhost:4173').origin;
  const values={'고객명':model.customer?.name||'고객','담당자명':model.staff?.name||'담당자','담당자이메일':model.staff?.email||'','케이스명':model.case?.name||'','로그인아이디':model.customer?.login||model.customer?.email||'','포털주소':new URL('/sub/portal/app/dashboard.php'+(model.case?.id?'?case_id='+encodeURIComponent(model.case.id):''),origin).href,'로그인주소':new URL('/sub/portal/app/index.php',origin).href};
  return Object.fromEntries(Object.entries(notificationValues(template)).map(([key,text])=>[key,text.replace(/\{\{(.*?)\}\}/g,(token,name)=>values[name]??token)]));
}
export function notificationHref(value,origin='http://localhost:4173'){
  if(!value)return '';
  if(/[\u0000-\u0020\u007f]/.test(value)||(!/^https?:\/\//i.test(value)&&(!value.startsWith('/')||value.startsWith('//'))))throw Error('버튼 주소는 http://, https:// 또는 /로 시작하는 사이트 경로를 입력해 주세요.');
  let url;try{url=new URL(value,origin);}catch{throw Error('버튼 이동 주소를 확인해 주세요.');}
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('버튼 이동 주소를 확인해 주세요.');
  return url.href;
}
export function validateNotificationDraft(value,{allowEmpty=false,template=false}={}){
  const result=notificationValues(value);
  for(const {key,label,limit,required} of notificationFields){result[key]=result[key].trim();if(result[key].length>limit)throw Error(label+' 입력 길이를 확인해 주세요.');if(!allowEmpty&&required&&!result[key])throw Error(label+'을 입력해 주세요.');}
  if(/[\r\n]/.test(result.subject))throw Error('이메일 제목에는 줄바꿈을 넣을 수 없습니다.');
  if(!allowEmpty&&Boolean(result.button_label)!==Boolean(result.button_url))throw Error('버튼 문구와 이동 주소를 함께 입력하거나 둘 다 비워 주세요.');
  if(result.button_url){const url=template?result.button_url.replace(/\{\{(포털주소|로그인주소)\}\}/g,'https://example.test/'):result.button_url;notificationHref(url);}
  if(template)for(const text of Object.values(result))for(const [,name] of text.matchAll(/\{\{(.*?)\}\}/g))if(!notificationVariableNames.includes(name))throw Error('사용할 수 없는 자동 입력 변수입니다: '+name);
  return result;
}
export function notificationFieldMarkup(value){
  return notificationFields.map(({key,label,limit,required,rows})=>`<label class="qe-field">${label}${rows?`<textarea name="${key}" aria-label="${label}" rows="${rows}" maxlength="${limit}" ${required?'required':''}>${h(value[key])}</textarea>`:`<input name="${key}" aria-label="${label}" maxlength="${limit}" value="${h(value[key])}" ${required?'required':''}>`}</label>`).join('');
}
export function buildNotificationEmail(model,draft,{preview=false}={}){
  const origin=new URL(model.portalOrigin||'http://localhost:4173');
  if(!['http:','https:'].includes(origin.protocol))throw Error('포털 주소가 올바르지 않습니다.');
  let href='';try{href=notificationHref(draft.button_url,origin);}catch(error){if(!preview)throw error;}
  const button=Boolean(draft.button_label&&href),assetOrigin=model.assetOrigin||origin;
  const fontFamily="'Pretendard',Arial,'Malgun Gothic',sans-serif";
  const fonts=[['Regular',400],['Bold',700]].map(([name,weight])=>`@font-face{font-family:'Pretendard';src:url("${h(new URL('/sub/portal/fonts/Pretendard-'+name+'.woff2',assetOrigin).href)}") format('woff2');font-weight:${weight};font-style:normal;font-display:swap}`).join('');
  const logo=new URL('/uploaded/site/brand/storage/web/1036e601ef66c1ea2eacb6c43a583d42305fbe57.png',assetOrigin).href;
  const paragraphs=text=>String(text||'').split(/\n\s*\n/).filter(Boolean).map(p=>`<p style="margin:0 0 16px;overflow-wrap:anywhere">${h(p).replaceAll('\n','<br>')}</p>`).join('');
  const html=`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(draft.subject)}</title><style>${fonts}body{margin:0}table{border-collapse:collapse}p,h1,a{overflow-wrap:anywhere}h1{word-break:keep-all}@media(max-width:520px){.email-pad{padding:24px 18px!important}.email-heading{font-size:26px!important}.email-contact{display:block!important;padding-top:20px!important;text-align:left!important}.email-logo{display:block!important}}</style></head><body style="background:#eef2f8;color:#172033;font-family:${fontFamily};line-height:1.7"><table role="presentation" width="100%" style="font-family:${fontFamily}"><tr><td style="padding:16px 8px"><table role="presentation" width="100%" style="max-width:760px;margin:auto;background:#fff;border:6px solid #203f71"><tr><td class="email-pad" style="padding:36px"><table role="presentation" width="100%"><tr><td class="email-logo"><img src="${h(logo)}" width="164" alt="PUNDIT U.S. TAX SERVICES" style="display:block;max-width:100%;height:auto"></td>${model.staff?.name||model.staff?.email?`<td class="email-contact" style="text-align:right;font-size:14px"><strong>${model.staff.name?'담당자 '+h(model.staff.name):''}</strong><br><span style="color:#526277">${h(model.staff.email||'')}</span></td>`:''}</tr></table><h1 class="email-heading" style="font-size:32px;line-height:1.4;margin:32px 0 24px;color:#10233f;font-weight:700">${h(draft.heading).replaceAll('\n','<br>')}</h1><div style="font-size:16px">${paragraphs(draft.body)}</div>${draft.highlight?.trim()?`<div style="background:#f0f5fc;border-left:3px solid #254ba9;border-radius:8px;padding:20px 22px;margin:24px 0;font-size:16px">${paragraphs(draft.highlight)}</div>`:''}${button?`<table role="presentation" style="margin:28px auto"><tr><td style="background:#254ba9;border-radius:8px;text-align:center"><a ${model.sample?'aria-disabled="true" title="샘플 미리보기에서는 이동하지 않습니다."':`href="${h(href)}" target="_blank" rel="noopener"`} style="display:inline-block;padding:16px 24px;color:#fff;text-decoration:none;font-size:16px;font-weight:700">${h(draft.button_label)} &nbsp;›</a></td></tr></table>`:''}${draft.closing?.trim()?`<div style="border-top:1px solid #dce3ee;padding-top:24px;margin-top:28px;font-size:14px;color:#526277">${paragraphs(draft.closing)}</div>`:''}</td></tr></table></td></tr></table></body></html>`;
  return {subject:draft.subject,html,body:[draft.heading,draft.body,draft.highlight,button?draft.button_label+'\n'+href:'',draft.closing].filter(Boolean).join('\n\n'),href:button?href:''};
}
