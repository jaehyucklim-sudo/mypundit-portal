import {normalizeRich,fillRich,renderRich} from './email-rich-content.js';
// Shared by the editor preview and the server's immutable delivery snapshot.
export const quoteEmailTemplate = {
  revision: 0,
  subject: '[마이펀딧] {{고객명}}님, 미국 세금 신고 견적 안내',
  consultation: '안녕하세요, {{고객명}} 님.\n펀딧코리아의 {{담당자명}} 담당자입니다. 먼저 저희에게 미국 세금 신고를 문의해 주셔서 감사드립니다.\n\n상담 내용을 바탕으로 고객님께 필요한 서비스의 견적을 준비했습니다. 상세한 서비스 항목과 금액은 마이펀딧(My Pundit)에서 확인하실 수 있습니다.',
  closing: '미국 세금 신고는 개인별 소득 및 금융자산 현황에 따라 준비해야 할 자료와 신고 내용이 달라질 수 있습니다. 신고를 진행하시면서 준비가 어려운 서류가 있거나, 워크북 작성 중 궁금한 사항이 있으시면 언제든 편하게 문의해 주세요. 고객님께서 신고 절차를 원활하게 진행하실 수 있도록 담당자가 단계별로 안내드리겠습니다.\n\n감사합니다.\n펀딧코리아 {{담당자명}} 드림'
};
export const emailFields = ['subject','consultation','closing'];
export const emailEscape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function fillEmailTemplate(template, model) {
  const values={'고객명':model.customer.name,'담당자명':model.staff.name||'담당자','담당자이메일':model.staff.email||'','케이스명':model.case.name};
  return fillRich(template,Object.fromEntries(emailFields.map(k=>[k,String(template[k]??'').replace(/\{\{(.*?)\}\}/g,(token,key)=>values[key]??token)])),values,['consultation','closing']);
}
export function validateEmailDraft(draft, {allowEmpty=false}={}) {
  const limits={subject:180,consultation:12000,closing:6000};
  const result=normalizeRich(draft,Object.fromEntries(emailFields.map(k=>[k,String(draft?.[k]??'').trim()])),['consultation','closing']);
  for(const key of emailFields){if(result[key].length>limits[key])throw Error('이메일 문구가 너무 깁니다. 입력 길이를 확인해 주세요.');}
  if(!allowEmpty&&(!result.subject||!result.consultation))throw Error('이메일 제목과 상담 안내 내용을 입력해 주세요.');
  if(/[\r\n]/.test(result.subject))throw Error('이메일 제목에는 줄바꿈을 넣을 수 없습니다.');
  return result;
}
export function buildQuoteEmail(model, draft) {
  const h=emailEscape, q=model.quote, customer=model.customer, staff=model.staff;
  const origin=new URL(model.portalOrigin||'http://localhost:4173');
  if(!['http:','https:'].includes(origin.protocol))throw Error('포털 주소가 올바르지 않습니다.');
  const href=new URL('/sub/portal/app/dashboard.php?view=quote&case_id='+encodeURIComponent(model.case.id),origin).href;
  const logo=new URL('/uploaded/site/brand/storage/web/1036e601ef66c1ea2eacb6c43a583d42305fbe57.png',model.assetOrigin||origin).href;
  const fontFamily="'Pretendard',Arial,'Malgun Gothic',sans-serif";
  const fontFaces=[['Regular',400],['Bold',700]].map(([name,weight])=>`@font-face{font-family:'Pretendard';src:url("${h(new URL('/sub/portal/fonts/Pretendard-'+name+'.woff2',model.assetOrigin||origin).href)}") format('woff2');font-weight:${weight};font-style:normal;font-display:swap}`).join('');
  const money=n=>Number(n||0).toLocaleString('ko-KR'), paragraphs=t=>String(t||'').split(/\n\s*\n/).map(p=>`<p style="margin:0 0 14px;white-space:normal">${h(p).replaceAll('\n','<br>')}</p>`).join('');
  const items=(q.items||[]).filter(i=>Number(i.quantity)>0);
  const body=[draft.consultation,'견적 안내','총 견적 금액 '+money(q.total)+'원 (부가세 '+money(q.vat)+'원 포함)','계약금 '+money(q.deposit)+'원',...items.map(i=>i.name),href,draft.closing].join('\n\n');
  const html=`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(draft.subject)}</title><style>${fontFaces}body{margin:0}table{border-collapse:collapse}p{overflow-wrap:anywhere}a{overflow-wrap:anywhere}@media(max-width:520px){.email-pad{padding:24px 18px!important}.email-heading{font-size:27px!important}.email-total{font-size:32px!important}.email-contact{display:block!important;padding-top:20px!important;text-align:left!important}.email-logo{display:block!important}.email-services td{font-size:14px!important}}</style></head><body style="margin:0;background:#eef2f8;color:#10233f;font-family:${fontFamily};line-height:1.65"><table role="presentation" width="100%" style="font-family:${fontFamily}"><tr><td style="padding:16px 8px"><table role="presentation" width="100%" style="max-width:760px;margin:0 auto;background:white;border:6px solid #203f71"><tr><td class="email-pad" style="padding:36px"><table role="presentation" width="100%"><tr><td class="email-logo"><img src="${h(logo)}" width="164" alt="PUNDIT U.S. TAX SERVICES" style="display:block;max-width:100%;height:auto"></td><td class="email-contact" style="text-align:right;font-size:14px"><strong>담당자 ${h(staff.name||'담당자')}</strong><br><span style="color:#526277">${h(staff.email||'')}</span></td></tr></table><h1 class="email-heading" style="font-size:34px;line-height:1.4;margin:30px 0 22px;font-weight:700">${h(customer.name)} 고객님,<br>U.S. Tax Return 견적이 도착했습니다.</h1><div style="background:#f0f5fc;border-radius:14px;padding:22px;font-size:16px;color:#172033">${renderRich(draft,'consultation')}</div><table role="presentation" width="100%" style="margin-top:26px;border:1px solid #bdc8d6"><tr><td style="padding:10px 18px;background:#254ba9;color:white;font-weight:700;font-size:22px">견적 안내</td></tr><tr><td style="padding:20px"><table role="presentation" width="100%" style="border:2px solid #254ba9;background:#f5f8fd"><tr><td style="padding:18px"><strong style="color:#254ba9">총 견적 금액</strong><br><strong class="email-total" style="font-size:40px;line-height:1.4">${money(q.total)} 원</strong><div style="font-size:14px;color:#526277">부가세 ${money(q.vat)}원 포함</div><div style="border-top:1px solid #bdc8d6;margin-top:12px;padding-top:12px;font-size:20px">계약금 &nbsp;<strong>${money(q.deposit)} 원</strong></div></td></tr></table><h2 style="font-size:18px;margin:24px 0 12px">이번 견적에 포함된 서비스 (총 ${items.length}개)</h2><table class="email-services" width="100%" style="border:1px solid #bdc8d6;font-size:15px;text-align:left"><thead><tr><th style="padding:10px 12px;background:#eaf2fc;border:1px solid #bdc8d6">서비스 항목 (신고 서식)</th></tr></thead><tbody>${items.length?items.map(i=>`<tr><td style="padding:9px 12px;border:1px solid #bdc8d6;overflow-wrap:anywhere">${h(i.name)}${i.scope?`<div style="font-size:13px;color:#69778d">${h(i.scope)}</div>`:''}</td></tr>`).join(''):'<tr><td style="padding:14px;color:#69778d">견적 화면에서 서비스를 선택해 주세요.</td></tr>'}</tbody></table><p style="font-size:12px;color:#526277;margin:12px 0 26px">※ 위 항목은 고객님의 신고 대상 및 제공받은 정보를 기준으로 작성되었으며, 최종 신고 범위는 자료 검토 과정에서 조정될 수 있습니다.</p><table role="presentation" style="margin:0 auto"><tr><td style="background:#254ba9;border-radius:10px;text-align:center"><a href="${h(href)}" target="_blank" rel="noopener" style="display:inline-block;padding:17px 22px;color:white;text-decoration:none;font-size:18px;font-weight:700">마이펀딧에 로그인하고 견적 확인하기 &nbsp;›</a></td></tr></table><p style="font-size:13px;text-align:center;color:#526277;margin:14px 0 0">서비스별 상세 견적 내역과 계약금 납부 방법은 마이펀딧에서 확인하실 수 있습니다.</p></td></tr></table><div style="margin-top:26px;font-size:15px;color:#172033">${renderRich(draft,'closing')}</div></td></tr></table></td></tr></table></body></html>`;
  return {subject:draft.subject,body,html,href};
}
