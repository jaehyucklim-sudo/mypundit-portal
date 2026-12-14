import {escapeRich as h,renderRich} from './email-rich-content.js';

export const submissionCompleteTemplate={
 kind:'GENERAL',layout:'PROGRESS',revision:0,
 subject:'[마이펀딧] {{고객명}}님, 자료 제출이 완료되었습니다.',
 heading:'{{고객명}} 고객님,\n자료 제출이 완료되었습니다.',
 body:'안녕하세요, {{고객명}} 님.\n\n펀딧코리아에 세금 신고 자료를 제출해 주셔서 감사합니다.\n고객님께서 업로드하신 자료가 안전하게 접수되었습니다.',
 section_title:'진행 안내',
 highlight:'제출하신 자료를 바탕으로 담당자가 검토 후 U.S. Tax Return 신고서 작성을 시작할 예정입니다.\n\n자료 보완이 필요할 경우 담당자가 개별적으로 연락드리겠습니다.\n진행 상황이나 궁금한 점은 언제든지 담당자에게 이메일로 문의해 주세요.\n\n담당자: {{담당자명}} ({{담당자이메일}})',
 button_label:'마이펀딧에서 진행상황 확인하기',button_url:'{{포털주소}}',
 button_note:'마이펀딧(My Pundit)에서 진행 상태를 확인하실 수 있습니다.',
 closing:'본 메일은 시스템에 의해 자동 발송되는 발신전용 이메일입니다.\n\n감사합니다.\n펀딧코리아'
};
export const temporaryPasswordTemplate={
 kind:'GENERAL',layout:'ACCOUNT',revision:0,
 subject:'[마이펀딧] {{고객명}}님, 임시 비밀번호 발급 안내',
 heading:'{{고객명}} 고객님,\n마이펀딧 임시 비밀번호가 발급되었습니다.',
 body:'안녕하세요, {{고객명}} 님.\n\n고객님의 마이펀딧 계정 접속을 위한 임시 비밀번호가 자동 발급되었습니다.\n아래 임시 비밀번호를 확인하신 후 로그인해 주시기 바랍니다.',
 credential_title:'임시 비밀번호',credential_value:'{{임시비밀번호}}',
 section_title:'마이펀딧 로그인 방법',
 highlight:'• 아이디: {{로그인아이디}}\n\n• 비밀번호: 본 이메일로 받으신 임시 비밀번호 기입\n\n※ 최초 로그인 후에는 안전한 계정 관리를 위해 비밀번호를 꼭 변경해 주시기 바랍니다.',
 rich:{highlight:'<p><strong>• 아이디: {{로그인아이디}}</strong></p><p><strong>• 비밀번호: 본 이메일로 받으신 임시 비밀번호 기입</strong></p><p>※ 최초 로그인 후에는 안전한 계정 관리를 위해 비밀번호를 꼭 변경해 주시기 바랍니다.</p>'},
 button_label:'마이펀딧 로그인하러 가기',button_url:'{{로그인주소}}',
 button_note:"로그인 후 '비밀번호 변경'을 완료하시면 안전하게 서비스를 이용하실 수 있습니다.",
 closing:'본 메일은 시스템에 의해 자동 발송되는 발신전용 이메일입니다.\n로그인 및 세금 신고 진행과 관련하여 궁금한 사항이 있으시면 언제든 담당자에게 문의해 주세요.\n고객님께서 원활하게 진행하실 수 있도록 단계별로 안내해 드리겠습니다.\n\n감사합니다.\n펀딧코리아'
};
export function buildProgressEmail(model,draft,{href,button,assetOrigin}){
 const account=draft.layout==='ACCOUNT';
 const credential=account?`<table role="presentation" width="100%" style="border-collapse:separate;border-spacing:0;border:1px solid #bdc8d6;border-radius:12px;margin-top:28px;overflow:hidden"><tr><td class="progress-section-title" style="background:#1646a4;color:white;font-size:22px;font-weight:700;padding:12px 18px;border-radius:11px 11px 0 0">${h(draft.credential_title)}</td></tr><tr><td style="padding:14px"><div style="background:#f5f7fb;border:2px solid #c6d3e2;border-radius:10px;text-align:center;padding:26px 16px;font-size:36px;font-weight:700;color:#10233f;overflow-wrap:anywhere">${h(draft.credential_value)||'임시 비밀번호 입력'}</div></td></tr></table>`:'';
 const font="'Pretendard',Arial,'Malgun Gothic',sans-serif";
 const fonts=[['Regular',400],['Bold',700]].map(([name,weight])=>`@font-face{font-family:'Pretendard';src:url("${h(new URL('/sub/portal/fonts/Pretendard-'+name+'.woff2',assetOrigin).href)}") format('woff2');font-weight:${weight};font-style:normal;font-display:swap}`).join('');
 const logo=new URL('/uploaded/site/brand/storage/web/1036e601ef66c1ea2eacb6c43a583d42305fbe57.png',assetOrigin).href;
 const html=`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(draft.subject)}</title><style>${fonts}body{margin:0}table{border-collapse:collapse}p,h1,a{overflow-wrap:anywhere}h1{word-break:keep-all}.progress-copy p:last-child{margin-bottom:0!important}@media(max-width:520px){.email-pad{padding:32px 20px!important}.email-heading{font-size:29px!important;margin:44px 0 30px!important}.progress-copy{font-size:16px!important;padding:20px!important}.progress-logo{width:210px!important}.progress-footer{margin-top:32px!important}.progress-button{font-size:16px!important;padding:15px 18px!important}.progress-section-title{font-size:21px!important;padding:12px 20px!important}}</style></head><body style="background:#102c50;color:#10233f;font-family:${font};line-height:1.55"><table role="presentation" width="100%" style="font-family:${font}"><tr><td style="padding:6px"><table role="presentation" width="100%" style="max-width:760px;margin:auto;background:#fff;border-radius:14px"><tr><td class="email-pad" style="padding:50px 38px 44px"><img class="progress-logo" src="${h(logo)}" width="${account?164:236}" alt="PUNDIT U.S. TAX SERVICES" style="display:block;max-width:100%;height:auto"><h1 class="email-heading" style="font-size:${account?32:40}px;line-height:1.3;letter-spacing:-.02em;font-weight:700;margin:${account?44:78}px 0 38px;color:#10233f">${h(draft.heading).replaceAll('\n','<br>')}</h1><div class="progress-copy" style="background:#f1f4f9;border-radius:14px;padding:24px 22px;font-size:18px;color:#111">${renderRich(draft,'body')}</div>${credential}<table role="presentation" width="100%" style="border-collapse:separate;border-spacing:0;border:1px solid #bdc8d6;border-radius:12px;margin-top:32px;overflow:hidden">${draft.section_title?`<tr><td class="progress-section-title" style="background:#1646a4;color:#fff;font-weight:700;font-size:24px;padding:12px 22px;border-radius:11px 11px 0 0">${h(draft.section_title)}</td></tr>`:''}<tr><td class="progress-copy" style="padding:24px 22px;font-size:18px;color:#111">${account?'<div style="background:#f5f7fb;border:2px solid #c6d3e2;border-radius:10px;padding:22px 18px">':''}${renderRich(draft,'highlight')}${account?'</div>':''}${button?`<table role="presentation" style="margin:34px auto 8px;max-width:100%"><tr><td style="background:#1646a4;border-radius:10px;text-align:center"><a class="progress-button" ${model.sample?'aria-disabled="true" title="샘플 미리보기에서는 이동하지 않습니다."':`href="${h(href)}" target="_blank" rel="noopener"`} style="display:inline-block;padding:16px 27px;font-size:19px;font-weight:700;text-decoration:none;color:#fff">${h(draft.button_label)} &nbsp;›</a></td></tr></table>`:''}${draft.button_note?`<p style="font-size:14px;color:#526277;text-align:center;margin:10px 0 0">${h(draft.button_note).replaceAll('\n','<br>')}</p>`:''}</td></tr></table>${draft.closing?.trim()?`<div class="progress-copy progress-footer" style="margin-top:36px;font-size:16px;color:#111">${renderRich(draft,'closing')}</div>`:''}</td></tr></table></td></tr></table></body></html>`;
 return {subject:draft.subject,html,body:[draft.heading,draft.body,account?draft.credential_title+'\n'+draft.credential_value:'',draft.section_title,draft.highlight,button?draft.button_label+'\n'+href:'',draft.button_note,draft.closing].filter(Boolean).join('\n\n'),href:button?href:''};
}
