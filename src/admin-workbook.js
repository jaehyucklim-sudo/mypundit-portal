import {workbookContext,localApi} from './workbook-store.js';
import {notice as dialogNotice} from './interactions.js';
const worksheetGuideTitles={personal:'개인정보 기본 안내',travel:'미국 출입국 기본 안내',financial:'금융자산 기본 안내',rental:'임대부동산 기본 안내',business:'사업소득 기본 안내',stocks:'주식·코인 기본 안내',gift_given:'증여 기본 안내',property:'부동산 매매 기본 안내',pfic:'PFIC 기본 안내',statement:'사유서 기본 안내'};
function worksheetGuideNote(context,key){
 return context.section_guides?.[key]??context.case?.worksheet_guide??'';
}
function worksheetGuidePreview(context,key,note,h){
 const entries=[['공통 워크시트 안내',context.guide_default],[worksheetGuideTitles[key],context.section_defaults?.[key]],['기타사항',note]];
 return entries.filter(([title,text])=>title&&String(text??'').trim()).map(([title,text])=>
  `<div class="ws-guide-item"><div class="ws-guide-text"><h3>${h(title)}</h3><p>${h(text.trim()).replace(/\r?\n/g,'<br>')}</p></div></div>`).join('');
}
/* Approved office markup backed exclusively by portal2 APIs. */
const officeCaseDetail2 = id => '/sub/portal/admin/customer-detail.php?case_id='+encodeURIComponent(id);
const officeCaseList2 = id => '/sub/portal/admin/customer-cases.php?customer_id='+encodeURIComponent(id);
const officeSteps2=['견적 확인 및 계약금 납부','워크시트 작성','자료 업로드','담당자 검토 및 신고서 작성','신고서 확인','서명 진행','잔금 납부','신고서 제출 중','신고 완료'],officeStepIndex2=stage=>({QUOTE:0,DEPOSIT:0,WORKBOOK:1,DOCUMENTS:2,REVIEW:3,PREPARATION:3,RETURN_CHECK:4,SIGNATURE:5,BALANCE:6,FILING:7,COMPLETED:8})[stage]??0,officeStage2=stage=>`${officeStepIndex2(stage)+1}. ${officeSteps2[officeStepIndex2(stage)]}`;
const newestCase2 = cases => [...cases].sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)) || Number(b.id)-Number(a.id))[0];
function officeWorkbookGroups2(def,row,caseKind,year){
 const groups=new Map();
 const add=(title,field,value)=>{
  if(!String(value??'').trim())return;
  if(!groups.has(title))groups.set(title,[]);
  groups.get(title).push({field,value:String(value).trim()});
 };
 const address=/^(personal_(?:6|7|8|9|10|11|15|16|17|18|19)|dependent_(?:49|50)|foreign_unit)$/;
 const id=/^(personal_(?:32|34|35|36)|id_number|document_number|no_id)$/;
 const bank=/^(personal_(?:38|39)|routing_number|account_number|no_bank)$/;
 const vehicle=key=>['distance_unit'].includes(key)||key.startsWith('vehicle_')&&key!=='vehicle_status';
 const rentalShift=['SFOP','SDOP'].includes(caseKind)?1:0;
 function classify(field){
  const k=field.key,n=Number(k.match(/^(?:field|business|vehicle)_(\d+)/)?.[1]);
  switch(def.key){
   case 'personal':case 'dependent':
    return address.test(k)?'주소':id.test(k)?'미국 신분증':bank.test(k)?'미국 은행 정보':/^(ssn_itin|immigration_other|personal_(25|26|30)|dependent_(52|53))$/.test(k)?'체류 및 신분번호':'기본정보';
   case 'financial':
    return field.year_offset||/^(maximum|closing|interest|dividend|interest_tax|dividend_tax|withholding)(_|$)/.test(k)?`${year-(field.year_offset||0)}년 잔액·소득`:k==='memo'?'전달사항':'계좌 정보';
   case 'rental':
    if(k==='memo')return '전달사항';
    if(k==='statement')return '연도별 수익·비용 입력';
    if(n>=15+rentalShift)return `${year-(field.year_offset||0)}년 ${n<19+rentalShift?'수익':'비용'}`;
    return '부동산 정보';
   case 'property':
    return n>=11||k==='sale_currency'||k==='memo'?'매도 정보':'취득 정보';
   case 'business':
    if(k==='currency')return '통화';
    if(['statement','note'].includes(k))return '연도별 수입·비용 입력';
    if(n===10)return '수입';
    if(n>=13&&n<=18)return '매출원가';
    if(k==='vehicle_status'||vehicle(k))return '사업용 차량';
    return n>=21||['equipment_rent','mortgage_interest'].includes(k)?'사업 관련 비용':'기본정보';
   default:return '';
  }
 }
 for(const field of def.fields){
  if(def.key==='business'&&row.vehicles?.length&&vehicle(field.key))continue;
  add(classify(field),field,row[field.key]);
 }
 for(const entry of row.extra||[]){
  if(!String(entry.name||entry.amount||'').trim())continue;
  const title=entry.kind==='income'?'기타수입':'기타비용';
  add(def.key==='rental'?`${year}년 ${title}`:title,{label:entry.name||title},entry.amount||'—');
 }
 if(def.key==='business'){
  (row.vehicles||[]).forEach((car,i)=>{
   for(const field of def.fields.filter(f=>vehicle(f.key))){
    const n=Number(field.key.slice(8));
    const group=field.key==='distance_unit'||n>=25&&n<=28?'연간 주행거리':n>=31?'실제 지출한 차량 비용':'차량 기본정보';
    add(`차량 ${i+1} · ${group}`,field,car[field.key]);
   }
  });
 }
 const rootOrder={
  personal:['기본정보','주소','체류 및 신분번호','미국 신분증','미국 은행 정보'],
  dependent:['기본정보','주소','체류 및 신분번호','미국 신분증','미국 은행 정보'],
  business:['기본정보','통화','연도별 수입·비용 입력','수입','기타수입','매출원가','사업용 차량'],
  property:['취득 정보','매도 정보']
 }[def.key]||[];
 const order=title=>rootOrder.includes(title)?rootOrder.indexOf(title):rootOrder.length+(title==='사업 관련 비용'?2:title==='기타비용'?3:0);
 return [...groups].sort(([left],[right])=>order(left)-order(right));
}

export async function mountAdminWorkbook(query){
 const id=query.get('case_id')||'35';const context=await workbookContext(id);const root=document.getElementById('portal2-root');
 const B={view:'work',case_id:Number(id),actor:{role:'ADMIN'}};
 const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const label=v=>({REGULAR:'정기신고',PRIMARY:'주신고인',SPOUSE:'배우자',DEPENDENT:'부양가족',REVIEW_REQUESTED:'검토 대기',APPROVED:'확인 완료'}[v]||v);
 const api=(action,data=null,q={})=>localApi(id,action,data,q);
 const route=(view,cid)=>'/sub/portal/admin/index.php?'+new URLSearchParams({view,...(cid?{case_id:cid}:{})});
 const notice=(msg)=>dialogNotice(msg);const X={context,setDirty:()=>{}};
 const bindForm=(id,fn)=>document.getElementById(id).addEventListener('submit',async e=>{e.preventDefault();try{await fn(Object.fromEntries(new FormData(e.target)))}catch(e){await notice(e.message)}});
 if((B.view==='work'||B.view==='workbook')&&B.case_id){const c=X.context.case,[template,status]=await Promise.all([api('templates',null,{case_id:B.case_id}),api('workbook_status',null,{case_id:B.case_id})]),review=X.context.reviews.find(r=>r.target_type==='WORKBOOK');
  const groups=[['personal','개인정보',['personal','dependent']],['travel','미국 출입국 내역',['travel']],['financial','금융자산 정보 (FBAR & FATCA)',['financial']],['rental','임대부동산 자산',['rental']],['business','사업소득',['business']],['stocks','주식 / 코인',['stocks']],['gift_given','증여신고',['gift_given','gift_received']],['property','부동산 매매',['property']],['pfic','PFIC',['pfic']],['statement','사유서',['statement']]].map(([k,t,keys])=>[k,t,keys.filter(key=>template.sections.some(s=>s.key===key))]).filter(([, ,keys])=>keys.length);
  const want=new URLSearchParams(location.search).get('section'),initial=groups.find(([k])=>k===want)?.[0]||groups[0]?.[0]||'';
  const savedGuides=X.context.section_guides||{},noteFor=k=>worksheetGuideNote(X.context,k);
  const initialGuide=noteFor(initial);
  root.innerHTML=`<div class="detail-breadcrumb"><a href="${route('users',0)}">고객 리스트</a><span>›</span><a href="${officeCaseDetail2(c.id)}">고객 상세</a><span>›</span><span>고객 워크북 보기</span></div><section class="app-panel work-header-panel"><div class="detail-section-head"><div><h2 class="app-section-title">고객 워크북 보기</h2><p class="app-section-desc">${h(c.customer_name)} · ${h(c.business_year)}년 · ${h(label(c.kind))} · 담당자 ${h(c.staff_name||'미배정')}</p></div><a href="${officeCaseDetail2(c.id)}" class="process-btn process-btn-secondary">고객 상세로</a></div></section>
  <div class="app-stack work-workbook"><section class="app-panel work-section"><div class="office-wb-heading2"><h3 class="app-section-title">고객 워크북<span class="app-dot" aria-hidden="true"></span></h3><button type="button" class="work-compact-button" id="office-wb-toggle2" aria-expanded="true" aria-controls="office-workbook-body2">접기</button></div><p class="app-section-desc work-workbook-status" role="status">저장된 입력 ${status.length}건 · 워크시트 상태 ${h(review?label(review.status):'작성 중')}</p><div class="work-links" role="tablist" aria-label="고객 워크북">${groups.map(([k,t,keys])=>`<button type="button" class="work-workbook-link" role="tab" id="office-wb-tab-${h(k)}" aria-controls="office-workbook-body2" data-wb-tab2="${h(k)}"><span>${h(t)}${status.some(s=>keys.includes(s.section_key))?'':' <small class="p2-muted">미저장</small>'}</span><img src="/sub/portal/images/app/icon-arrow-right.svg" alt=""></button>`).join('')}</div><div class="p2-actions"><a class="return-download-btn" href="/sub/portal/portal_file2.php?${new URLSearchParams({mode:'workbook',case_id:B.case_id})}">전체 워크북 엑셀</a></div></section>
  <section class="app-panel work-section" id="office-workbook-body2" role="tabpanel"></section>
  <section class="app-panel work-section"><h3 class="app-section-title">워크시트 작성 안내<span class="app-dot" aria-hidden="true"></span></h3><form id="office-guide2"><label for="office-guide-common2">공통 워크시트 안내</label><textarea id="office-guide-common2" class="work-editor office-guide-editor2" name="common" maxlength="5000">${h(X.context.guide_default||'')}</textarea>${Object.entries(worksheetGuideTitles).map(([key,title])=>`<div class="office-guide-label2"><label for="office-guide-${key}">${h(title)}</label><label><input type="checkbox" name="required_${key}" ${X.context.section_required?.[key]?'checked':''}> 필수</label></div><textarea id="office-guide-${key}" class="work-editor office-guide-editor2" name="guide_${key}" maxlength="2000">${h(X.context.section_defaults?.[key]||'')}</textarea>`).join('')}<label for="office-guide-note2">기타사항</label><textarea id="office-guide-note2" class="work-editor office-guide-editor2" name="guide" maxlength="8000" aria-label="기타사항" data-section="${h(initial)}" placeholder="이 고객에게 추가로 안내할 내용을 입력해 주세요.">${h(initialGuide)}</textarea><div class="p2-actions"><button type="submit" class="process-btn process-btn-primary">안내 내용 저장</button></div></form></section></div>`;
  const workbookBody=root.querySelector('#office-workbook-body2');
  const workbookToggle=root.querySelector('#office-wb-toggle2');
  workbookToggle.onclick=()=>{
   const expanded=workbookBody.hidden;
   workbookBody.hidden=!expanded;
   workbookToggle.setAttribute('aria-expanded',String(expanded));
   workbookToggle.textContent=expanded?'접기':'펼치기';
  };
  let guideKey=initial;
  const guideArea=root.querySelector('#office-guide-note2');
  const common=root.querySelector('#office-guide-common2');
  const sectionValues={...X.context.section_defaults};
  root.querySelector('#office-guide2').addEventListener('input',()=>{X.setDirty(true);});
  bindForm('office-guide2',async v=>{
   const key=guideKey;
   const result=await api('worksheet_guide_save',{case_id:B.case_id,section:key,guide:v.guide,common:v.common,sections:Object.fromEntries(Object.keys(worksheetGuideTitles).map(k=>[k,v['guide_'+k]])),required:Object.fromEntries(Object.keys(worksheetGuideTitles).map(k=>[k,!!v['required_'+k]])),previous_required:X.context.section_required,previous_sections:sectionValues,previous_common:X.context.guide_default,previous:savedGuides[key]||''});
   X.context.guide_default=result.common;
   X.context.section_required=result.required;
   Object.assign(sectionValues,result.sections);
   for(const k of Object.keys(worksheetGuideTitles)){
    const area=root.querySelector('#office-guide-'+k);
    if(area.value===v['guide_'+k])area.value=sectionValues[k];
   }
   X.context.section_guides=savedGuides;
   savedGuides[key]=result.guide;
   if(common.value===v.common)common.value=result.common;
   if(guideKey===key&&guideArea.value===v.guide){guideArea.value=result.guide;}
   notice('이 케이스의 워크시트 안내를 저장했습니다.',true);
  });
  const people=X.context.people||[],years=(c.collection_years||[]).map(Number),defs=new Map(template.sections.map(s=>[s.key,s]));
  let personId=String(people.find(p=>p.role==='PRIMARY')?.id||people[0]?.id||''),year=years[0]||0,reveal=false,token=0;
  const who=p=>`${label(p.role)} · ${p.name}`;
  async function show(key){const mine=++token,group=groups.find(([k])=>k===key)||groups[0],body=root.querySelector('#office-workbook-body2');if(!group){body.innerHTML='<p class="app-section-desc">표시할 워크북 항목이 없습니다.</p>';return;}key=group[0];if(guideArea.dataset.section!==key){if(guideArea.dataset.section&&guideArea.value!==noteFor(guideKey)&&!confirm('저장하지 않은 안내를 닫을까요?'))return;guideKey=key;guideArea.dataset.section=key;guideArea.value=noteFor(key);}
   root.querySelectorAll('[data-wb-tab2]').forEach(b=>{const on=b.dataset.wbTab2===key;b.classList.toggle('is-active',on);b.setAttribute('aria-selected',String(on));on?b.setAttribute('aria-current','true'):b.removeAttribute('aria-current');});
   const next=new URL(location.href);next.searchParams.set('view','work');next.searchParams.set('section',key);history.replaceState(null,'',next);body.setAttribute('aria-labelledby','office-wb-tab-'+key);body.innerHTML='<p class="app-section-desc">불러오는 중입니다.</p>';
   const keys=group[2],fit=p=>keys.filter(k=>(defs.get(k)?.roles||[]).includes(p.role)),members=people.filter(p=>fit(p).length);if(members.length&&!members.some(p=>String(p.id)===personId))personId=String(members[0].id);if(years.length&&!years.includes(Number(year)))year=years[0];
   const person=members.find(p=>String(p.id)===personId),packs=[];if(person){for(const sectionKey of fit(person)){packs.push([defs.get(sectionKey),await api('workbook',null,{case_id:B.case_id,person_id:person.id,tax_year:year,section_key:sectionKey,...(reveal?{reveal:1}:{})})]);if(mine!==token)return;}}if(mine!==token)return;
   const scope=`${members.length>1?`<div class="ws-tabs is-simple office-wb-scope2"><div class="ws-tab-list" role="tablist" aria-label="작성 대상자">${members.map(p=>`<button type="button" class="ws-tab${String(p.id)===personId?' is-active':''}" data-wb-person2="${h(p.id)}" aria-selected="${String(p.id)===personId}">${h(who(p))}</button>`).join('')}</div></div>`:''}${years.length>1?`<div class="ws-tabs is-simple office-wb-scope2"><div class="ws-tab-list" role="tablist" aria-label="귀속 연도">${years.map(y=>`<button type="button" class="ws-tab${Number(y)===Number(year)?' is-active':''}" data-wb-year2="${h(y)}" aria-selected="${Number(y)===Number(year)}">${h(y)}년</button>`).join('')}</div></div>`:''}`;
   const blocks=packs.map(([def,data])=>{
    const title=`<h3 class="app-section-title">${h(def.title)}<span class="app-dot" aria-hidden="true"></span></h3>`;
    const block=content=>`<article class="office-wb-block2">${title}${content}</article>`;
    if(!data.saved)return block('<p class="office-wb-empty2">저장된 입력이 없습니다.</p>');
    if(data.body?.applicable===false)return block('<p class="office-wb-empty2">해당 없음</p>');
    const rows=data.body?.rows||[];
    const cards=rows.map((row,i)=>{
     const groups=officeWorkbookGroups2(def,row,c.kind,Number(year));
     const multiple=def.repeat||rows.length>1;
     const caption=multiple?`<h4 class="office-wb-row2">${h(def.title)} ${i+1}</h4>`:'';
     const detail=groups.map(([title,fields])=>`<div class="office-wb-group2">${title?`<h5>${h(title)}</h5>`:''}<dl class="office-wb-fields2">${fields.map(({field,value})=>`<div${field.type==='textarea'?' class="office-wb-wide2"':''}><dt>${h(field.label)}</dt><dd>${h(value)}</dd></div>`).join('')}</dl></div>`).join('')||'<p class="office-wb-empty2">입력된 값이 없습니다.</p>';
     return multiple?`<section class="office-wb-record2">${caption}${detail}</section>`:detail;
    }).join('');
    return block(cards||'<p class="office-wb-empty2">입력된 값이 없습니다.</p>');
   }).join('');
   body.innerHTML=`<h3 class="app-section-title">${h(group[1])}<span class="app-dot" aria-hidden="true"></span></h3><p class="app-section-desc">${person?`${h(who(person))} · ${h(year)}년`:'이 항목에 해당하는 대상자가 없습니다.'}</p>${scope}${blocks||'<p class="app-section-desc">표시할 입력이 없습니다.</p>'}<div class="p2-actions"><button type="button" class="process-btn process-btn-secondary" id="office-wb-reveal2">${reveal?'가린 값으로 되돌리기':'식별정보 원문 조회'}</button></div>`;
   body.querySelectorAll('[data-wb-person2]').forEach(b=>b.onclick=()=>{personId=b.dataset.wbPerson2;reveal=false;show(key);});body.querySelectorAll('[data-wb-year2]').forEach(b=>b.onclick=()=>{year=Number(b.dataset.wbYear2);reveal=false;show(key);});const revealBtn=body.querySelector('#office-wb-reveal2');if(revealBtn)revealBtn.onclick=()=>{reveal=!reveal;show(key);};}
  root.querySelectorAll('[data-wb-tab2]').forEach(b=>b.onclick=()=>{reveal=false;show(b.dataset.wbTab2);});if(initial)await show(initial);return true;}

}
