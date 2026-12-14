import {openQuoteEmailComposer} from './quote-email-composer.js';
import {mountQuoteEmailSettings} from './quote-email-settings.js';
import {worksheetGuideTitles,worksheetGuideNote,worksheetGuidePreview,sentQuoteReviews,quoteHistoryPanel,balanceComparisonTable} from './original-helpers.js';
import {mountPortalMessages} from './original-messages.js';
import {request,fileLink,sessionToken} from './local-api.js';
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
function officeWorkHeadHTML({B,context,h,label,route}){if(!context?.case)return '';const panel=new URLSearchParams(location.search).get('panel'),titles={quote:'고객 상세 견적',work:'고객 워크북 보기',workbook:'고객 워크북 보기',files:panel==='uploads'?'업로드 자료 보기':'고객 구비서류 안내',sign:panel==='returns'?'신고서 업로드 하기':panel==='sign'?'서명자료 업로드 하기':'신고서 확인·서명',filing:'최종 신고서 및 제출증빙 업로드 및 관리',documents:'최종 신고서 및 제출증빙 업로드 및 관리',payments:'잔금 관리',reviews:'제출자료 검토·보완',history:'진행 기록'},title=titles[B.view];if(!title)return '';const c=context.case,detail=officeCaseDetail2(c.id);return `<div class="detail-breadcrumb"><a href="${route('users',0)}">고객 리스트</a><span>›</span><a href="${detail}">고객 상세</a><span>›</span><span>${h(title)}</span></div><section class="app-panel work-header-panel"><div class="detail-section-head"><div><h2 class="app-section-title">${h(title)}</h2><p class="app-section-desc">${h(c.customer_name)} · ${h(c.business_year)}년 · ${h(label(c.kind))} · 담당자 ${h(c.staff_name||'미배정')}</p></div><a href="${detail}" class="process-btn process-btn-secondary">고객 상세로</a></div></section>`;}
function canAdjustBalanceQuote2(context){
 return context.case.stage==='BALANCE' && !context.payments.some(p=>p.installment==='BALANCE' && p.status==='PENDING');
}
window.PortalOffice2={workHead:officeWorkHeadHTML,async render(X){
 const {B,root,api,h,label,money,opts,field,form,bindForm,notice,route,panel,table,fresh}=X,admin=B.actor.role==='ADMIN';
 if(B.view==='knowledge'){root.innerHTML=`<section class="app-panel"><h2 class="app-section-title">지식창고<span class="app-dot"></span></h2><p class="app-section-desc">고객 화면의 지식창고는 홈페이지 글을 보여 줍니다. 글 추가와 수정은 홈페이지에서 합니다.</p><a class="process-btn process-btn-primary" href="https://pundit.co.kr/knowledge/" target="_blank" rel="noopener noreferrer">홈페이지 지식창고 열기</a></section>`;return true;}if(false){if(!admin)return false;const q=new URLSearchParams(location.search),article=Number(q.get('article_id')||0),writing=q.get('write')==='1',fileHref=(id,inline=false)=>'/sub/portal/portal_file2.php?'+new URLSearchParams({mode:'knowledge',id,...(inline?{inline:1}:{})}),imageFile=f=>['png','jpg','jpeg'].includes(String(f.ext||'').toLowerCase())||String(f.type||'').startsWith('image/'),imageTag=(src,name)=>`<img class="knowledge-image2" src="${src}" alt="${h(name||'')}">`,fileRow=(f,extra)=>`<li class="return-file-row${imageFile(f)?' is-image':''}">${imageFile(f)?imageTag(fileHref(f.idx,true),f.ori_name):''}<p class="return-file-name">${h(f.ori_name)}</p>${extra}</li>`;
  if(writing){const post=article?await api('knowledge',null,{id:article}):null;if(article&&!post)throw new Error('게시물을 찾을 수 없습니다.');
   root.innerHTML=`<section class="app-panel"><div class="basic-heading"><h2 class="app-section-title">${article?'게시글 수정':'게시글 등록'}<span class="app-dot" aria-hidden="true"></span></h2></div><form id="office-knowledge2" class="p2-form">${field('subject','제목',post?.subject||'','text',null,true).replace('class=""','class="p2-wide"')+field('contents','내용',post?.contents||'','textarea',null,true)+field('hidden','비공개',post?.uselock==='Y','checkbox')}<label class="work-files-pick work-return-drop p2-wide"><img src="/sub/portal/images/app/icon-upload.svg" alt=""><span class="work-return-drop-title">첨부파일을 끌어다 놓으세요</span><span class="work-return-drop-desc">PDF, PNG, JPG, TXT, XLSX, DOCX · 파일당 최대 20MB</span><span class="process-btn process-btn-secondary">파일 선택</span><input type="file" name="files" multiple accept=".pdf,.png,.jpg,.jpeg,.txt,.xlsx,.docx,application/pdf,image/png,image/jpeg,text/plain" aria-label="첨부파일"></label><ul class="return-file-list p2-wide" id="office-knowledge-files2" hidden></ul>${(post?.files||[]).length?`<div class="return-file-block"><h3 class="return-file-head">등록된 첨부</h3><ul class="return-file-list">${post.files.map(f=>fileRow(f,`<span class="return-file-actions"><a class="return-download-btn" href="${fileHref(f.idx)}">다운로드</a><button type="button" class="work-compact-button" data-kfile-del2="${f.idx}">삭제</button></span>`)).join('')}</ul></div>`:''}<div class="p2-actions p2-wide"><a class="process-btn process-btn-secondary" href="${route('knowledge',0,article?{article_id:article}:{})}">목록</a><button type="submit" class="process-btn process-btn-primary">저장</button></div></form></section>`;
   root.querySelectorAll('[data-kfile-del2]').forEach(b=>b.onclick=async()=>{if(!confirm('이 첨부파일을 삭제하시겠습니까?'))return;await api('knowledge_file_delete',{id:b.dataset.kfileDel2});location.reload();});
   const queue=[],picked=root.querySelector('#office-knowledge-files2'),fileInput=root.querySelector('#office-knowledge2 input[name=files]');let previews=[];
   const drawFiles=()=>{previews.forEach(url=>URL.revokeObjectURL(url));previews=[];picked.hidden=!queue.length;picked.innerHTML=queue.map((f,i)=>{let img='';if(String(f.type||'').startsWith('image/')){const url=URL.createObjectURL(f);previews.push(url);img=imageTag(url,f.name);}return `<li class="return-file-row${img?' is-image':''}">${img}<p class="return-file-name">${h(f.name)}</p><button type="button" class="work-compact-button" data-kpick-del2="${i}">삭제</button></li>`;}).join('');picked.querySelectorAll('[data-kpick-del2]').forEach(b=>b.onclick=()=>{queue.splice(Number(b.dataset.kpickDel2),1);drawFiles();});};
   if(fileInput)fileInput.onchange=()=>{queue.push(...fileInput.files);fileInput.value='';drawFiles();};
   bindForm('office-knowledge2',async v=>{const saved=await api('knowledge_save',{id:article,subject:v.subject,contents:v.contents,hidden:v.hidden});for(const file of queue){const body=new FormData();body.append('id',saved.id);body.append('file',file);await api('knowledge_file',body);}location.href=route('knowledge',0,{article_id:saved.id});});return true;}
  if(article){const post=await api('knowledge',null,{id:article});root.innerHTML=`<section class="app-panel"><div class="basic-heading"><h2 class="app-section-title">${h(post.subject)}<span class="app-dot" aria-hidden="true"></span></h2></div><p class="app-section-desc">${h(post.name||'')} · ${h(post.wdate)}${post.uselock==='Y'?' · 비공개':''}</p><div class="app-section-desc" style="white-space:pre-wrap">${h(post.contents)}</div>${post.files?.length?`<div class="return-file-block"><h3 class="return-file-head">첨부파일</h3><ul class="return-file-list">${post.files.map(f=>fileRow(f,`<a class="return-download-btn" href="${fileHref(f.idx)}">다운로드</a>`)).join('')}</ul></div>`:''}<div class="p2-actions"><a class="process-btn process-btn-secondary" href="${route('knowledge',0,q.get('page')?{page:q.get('page')}:{})}">목록</a><a class="process-btn process-btn-secondary" href="${route('knowledge',0,{article_id:article,write:1})}">수정</a><button type="button" class="process-btn process-btn-primary" id="office-knowledge-del2">삭제</button></div></section>`;
   const del=document.querySelector('#office-knowledge-del2');if(del)del.onclick=async()=>{if(!confirm('이 게시글을 삭제하시겠습니까?'))return;await api('knowledge_delete',{id:article});location.href=route('knowledge',0);};return true;}
  const posts=await api('knowledge'),size=10;let page=Math.max(1,Number(q.get('page')||1));
  const draw=()=>{const pages=Math.max(1,Math.ceil(posts.length/size));page=Math.min(Math.max(1,page),pages);const rows=posts.slice((page-1)*size,page*size);root.innerHTML=`<section class="app-panel"><div class="basic-heading"><h2 class="app-section-title">지식창고<span class="app-dot" aria-hidden="true"></span><span class="basic-count">${posts.length}개</span></h2></div><p class="app-section-desc">업무에 참고할 글과 첨부파일을 게시판으로 관리합니다.</p><div class="work-scroll"><table class="work-table"><thead><tr><th scope="col">번호</th><th scope="col">제목</th><th scope="col">작성자</th><th scope="col">작성일</th><th scope="col">첨부</th></tr></thead><tbody>${rows.length?rows.map((p,i)=>`<tr><td>${posts.length-((page-1)*size+i)}</td><td><a href="${route('knowledge',0,{article_id:p.idx,page})}">${h(p.subject)}</a>${p.uselock==='Y'?' <span class="p2-muted">비공개</span>':''}</td><td>${h(p.name||'')}</td><td>${h(p.wdate)}</td><td>${Number(p.files)?'첨부 '+h(p.files):'—'}</td></tr>`).join(''):'<tr><td class="basic-empty" colspan="5">등록된 게시글이 없습니다.</td></tr>'}</tbody></table></div><div class="knowledge-board-footer"><nav class="admin-pagination" aria-label="지식창고 페이지"><button type="button" data-kpage2="${page-1}" ${page===1?'disabled':''} aria-label="이전 페이지">‹</button>${Array.from({length:pages},(_,n)=>`<button type="button" data-kpage2="${n+1}" ${n+1===page?'aria-current="page"':''}>${n+1}</button>`).join('')}<button type="button" data-kpage2="${page+1}" ${page===pages?'disabled':''} aria-label="다음 페이지">›</button></nav><a class="process-btn process-btn-primary" href="${route('knowledge',0,{write:1})}">글쓰기</a></div></section>`;
   root.querySelectorAll('[data-kpage2]').forEach(b=>b.onclick=()=>{if(b.disabled)return;page=Number(b.dataset.kpage2);const next=new URL(location.href);next.searchParams.set('page',String(page));history.replaceState(history.state,'',next);draw();});};
  draw();return true;}
 const heading=(t,d)=>`<div><h2 class="app-section-title">${h(t)}<span class="app-dot"></span></h2><p class="app-section-desc">${h(d)}</p></div>`;
 const compact=(t,url)=>`<a class="return-download-btn admin-table-btn" href="${url}">${h(t)}</a>`;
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
   const next=new URL(location.href);next.searchParams.set('view','work');next.searchParams.set('section',key);history.replaceState(history.state,'',next);body.setAttribute('aria-labelledby','office-wb-tab-'+key);body.innerHTML='<p class="app-section-desc">불러오는 중입니다.</p>';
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
 if(!B.case_id&&B.view==='dashboard'){const cases=await api('cases'),yearNow=String(new Date().getFullYear()),years=[...new Set([yearNow,...cases.map(c=>String(c.business_year))])].sort((a,b)=>Number(b)-Number(a)),stages=[['QUOTE','task-quote.svg'],['DEPOSIT','task-quote.svg'],['WORKBOOK','task-documents.svg'],['DOCUMENTS','task-documents.svg'],['REVIEW','task-return.svg'],['PREPARATION','task-return.svg'],['RETURN_CHECK','task-return.svg'],['SIGNATURE','task-sign.svg'],['BALANCE','task-quote.svg'],['FILING','task-final.svg'],['COMPLETED','kpi-complete.svg']];root.innerHTML=heading('대시보드','선택한 업무연도의 단계별 건수입니다. 항목을 누르면 해당 고객 리스트로 이동합니다.')+`<form class="app-panel admin-filter is-dash-year" role="search"><label class="admin-field"><select class="admin-select" id="office-dash-year2" aria-label="업무연도">${years.map(y=>`<option value="${h(y)}"${y===yearNow?' selected':''}>업무연도 : ${h(y)}년</option>`).join('')}</select></label></form><section class="admin-overview is-four" id="office-dash-queues2" aria-label="단계별 현황"></section>`;const drawDash=()=>{const year=document.querySelector('#office-dash-year2').value;document.querySelector('#office-dash-queues2').innerHTML=stages.map(([stage,icon])=>{const n=cases.filter(c=>String(c.business_year)===year&&c.stage===stage).length;return `<a class="admin-stat" href="${route('users',0,{year,stage})}"><span class="admin-kpi-icon"><img src="/sub/portal/images/admin/${icon}" alt=""></span><span class="admin-kpi-copy"><span class="admin-kpi-title">${h(label(stage))}</span><span class="admin-kpi-detail"><strong class="admin-stat-value">${n}</strong><span class="admin-kpi-desc">해당 단계 고객</span></span></span></a>`;}).join('');};document.querySelector('#office-dash-year2').onchange=drawDash;drawDash();return true;}
 if(!B.case_id&&B.view==='users'){
  const [all,cases]=await Promise.all([api('users'),api('cases')]),customers=all.filter(u=>u.role==='CUSTOMER'),staff=all.filter(u=>u.role==='STAFF');let scope='all',page=1;
  const memoPending=new Set();
  const cs=u=>cases.filter(c=>String(c.customer_id)===String(u.id));
  const complete=u=>cs(u).length&&cs(u).every(c=>c.stage==='COMPLETED');
  const stats=[['all','전체고객','전체 등록 고객 수',customers.length,'customers'],['mine','내 담당 고객','진행중 고객 수',customers.filter(u=>String(u.staff_id)===String(B.actor.id)&&!complete(u)).length,'mine'],['complete','신고완료','완료 고객 수',customers.filter(complete).length,'complete']];
  const listQuery=new URLSearchParams(location.search),yearNow=String(new Date().getFullYear()),queueStages={review:['DOCUMENTS','REVIEW'],prepare:['PREPARATION'],sign:['RETURN_CHECK','SIGNATURE'],pay:['DEPOSIT','BALANCE']}[listQuery.get('queue')||'']||null,yearChoices=[...new Set([yearNow,...cases.map(c=>String(c.business_year))])].sort((a,b)=>Number(b)-Number(a));
 root.innerHTML=heading('고객 리스트',queueStages||listQuery.get('stage')?'선택한 업무연도와 진행 단계의 고객입니다.':'고객별 신고 진행상황과 담당 업무를 한눈에 확인하세요.')+`<section class="admin-overview" aria-label="고객 현황">${stats.map(([s,t,d,n,icon])=>`<button type="button" class="admin-stat" data-scope="${s}" aria-pressed="${s===scope}"><span class="admin-kpi-icon"><img src="/sub/portal/images/admin/kpi-${icon}.svg" alt=""></span><span class="admin-kpi-copy"><span class="admin-kpi-title">${t}</span><span class="admin-kpi-detail"><strong class="admin-stat-value">${n}</strong><span class="admin-kpi-desc">${d}</span></span></span></button>`).join('')}</section>
  <form class="app-panel admin-filter${admin?'':' is-no-owner'}" id="office-filter2" role="search"><label class="admin-field admin-search"><img src="/sub/portal/images/admin/search.svg" alt=""><input class="admin-input" name="search" type="search" placeholder="고객명·고객번호·이메일 검색" aria-label="고객 검색"></label>${admin?`<label class="admin-field"><select class="admin-select" name="owner" aria-label="담당자">${opts([['','담당자 : 전체'],...staff.map(s=>[s.id,s.name])])}</select></label>`:''}<label class="admin-field"><select class="admin-select" name="stage" aria-label="진행단계">${opts([['','진행단계 : 전체'],...['QUOTE','DEPOSIT','WORKBOOK','DOCUMENTS','REVIEW','PREPARATION','RETURN_CHECK','SIGNATURE','BALANCE','FILING','COMPLETED'].map(s=>[s,label(s)])],listQuery.get('stage')||'')}</select></label><label class="admin-field"><select class="admin-select" name="year" aria-label="업무연도">${opts([['','업무연도 : 전체'],...yearChoices.map(y=>[y,y+'년'])],listQuery.get('year')||yearNow)}</select></label><button type="reset" class="admin-reset-figma"><img src="/sub/portal/images/admin/reset.svg" alt="">초기화</button></form>
  <section class="app-panel admin-list"><div class="admin-list-head"><div class="admin-list-title"><h2 class="app-section-title">고객리스트<span class="app-dot"></span></h2><span class="admin-count" id="office-count2"></span></div><div class="admin-list-actions"><a class="admin-heading-download" href="/sub/portal/portal_file2.php?mode=customers">엑셀 다운로드 ↓</a><select id="office-size2" aria-label="페이지당 고객 수"><option value="10">10개씩 보기</option><option value="20">20개씩 보기</option><option value="50">50개씩 보기</option></select></div></div><div class="admin-table-scroll" tabindex="0"><table class="admin-table"><thead><tr>${['고객명','이메일','전화번호','담당자','진행단계','메모 · 자동 저장','최근 업데이트','관리'].map(t=>`<th>${t}</th>`).join('')}</tr></thead><tbody id="office-rows2"></tbody></table></div><div class="office-pagination2" id="office-pages2"></div></section>`;
  const filter=document.querySelector('#office-filter2');
  function draw(){let v=Object.fromEntries(new FormData(filter));const match=c=>(!v.year||String(c.business_year)===v.year)&&(!v.stage||c.stage===v.stage)&&(!queueStages||queueStages.includes(c.stage));const rows=customers.filter(u=>[u.name,u.login,u.customer_code].join(' ').toLowerCase().includes(v.search.toLowerCase())&&(!v.owner||String(u.staff_id)===v.owner)&&(scope!=='mine'||String(u.staff_id)===String(B.actor.id))&&(scope!=='complete'||complete(u))&&((!v.year&&!v.stage&&!queueStages)||cs(u).some(match)||(v.year===yearNow&&!v.stage&&!queueStages&&scope!=='complete')));const size=Number(document.querySelector('#office-size2').value),pages=Math.max(1,Math.ceil(rows.length/size));page=Math.min(page,pages);
   document.querySelector('#office-count2').textContent=`(총 ${rows.length}건)`;
   document.querySelector('#office-rows2').innerHTML=rows.slice((page-1)*size,page*size).map(u=>{const list=cs(u),c=(!v.year?list.find(c=>Number(c.business_year)===new Date().getFullYear()&&match(c)):null)||list.find(match)||(!v.year&&!v.stage&&!queueStages?list[0]:null);return `<tr><td><span class="admin-name">${h(u.name)}</span><span class="admin-subline">${h(u.customer_code||'')}<br>${c?h(c.business_year+' · '+label(c.kind)):''}${c&&list.length>1?` · ${list.length}건`:''}${!list.some(item=>String(item.business_year)===yearNow)?(c?'<br>':'')+'<strong style="color:#b42318;font-weight:700">'+yearNow+' 개설 안내</strong>':''}</span></td><td>${h(u.email)}</td><td>${h(u.phone)}</td><td>${h(staff.find(s=>String(s.id)===String(u.staff_id))?.name||'미배정')}</td><td><span class="admin-stage" title="${c?h(label(c.stage)):''}">${c?h(officeStage2(c.stage)):'개설 대기'}</span></td><td><textarea class="admin-memo" maxlength="2000" data-memo2="${u.id}" aria-label="${h(u.name)} 고객 메모">${h(u.office_memo)}</textarea><small role="status"></small></td><td class="admin-updated">${h(c?.updated_at||u.created_at)}</td><td>${compact('상세보기',c?officeCaseDetail2(c.id):officeCaseList2(u.id))}${admin?compact('정보 수정',route('account',0,{user_id:u.id})):''}</td></tr>`;}).join('')||'<tr><td colspan="8" class="basic-empty">조건에 맞는 고객이 없습니다.</td></tr>';
   document.querySelector('#office-pages2').innerHTML=`<button type="button" ${page===1?'disabled':''} data-page2="${page-1}">이전</button><span>${page} / ${pages}</span><button type="button" ${page===pages?'disabled':''} data-page2="${page+1}">다음</button>`;
   document.querySelectorAll('[data-page2]').forEach(b=>b.onclick=()=>{page=Number(b.dataset.page2);draw();});
   document.querySelectorAll('[data-memo2]').forEach(el=>{let timer;const u=customers.find(u=>String(u.id)===el.dataset.memo2);let chain=Promise.resolve();el.oninput=()=>{memoPending.add(u.id);X.setDirty(true);clearTimeout(timer);el.nextElementSibling.textContent='저장 대기';timer=setTimeout(()=>{const memo=el.value;chain=chain.then(async()=>{try{const r=await api('office_memo',{customer_id:u.id,revision:u.memo_revision,memo});u.memo_revision=r.revision;u.office_memo=memo;if(el.value===memo){memoPending.delete(u.id);X.setDirty(memoPending.size>0);}el.nextElementSibling.textContent=el.value===memo?'저장됨':'저장 대기';}catch(e){el.nextElementSibling.textContent='저장 실패';notice(e.message);}});},600);};});
  }
  filter.oninput=()=>{page=1;draw();};filter.onchange=filter.oninput;filter.onreset=()=>setTimeout(()=>{scope='all';page=1;draw();},0);document.querySelector('#office-size2').onchange=()=>{page=1;draw();};document.querySelectorAll('[data-scope]').forEach(b=>b.onclick=()=>{scope=b.dataset.scope;page=1;document.querySelectorAll('[data-scope]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));draw();});draw();
  return true;
 }
 if(B.view==='account'){
  if(!admin)throw new Error('최고관리자 권한이 필요합니다.');const data=await api('users'),id=new URLSearchParams(location.search).get('user_id'),u=data.find(x=>String(x.id)===id),role=u?.role||(new URLSearchParams(location.search).get('role')==='STAFF'?'STAFF':'CUSTOMER'),customerForm=(!u&&role==='CUSTOMER')||u?.role==='CUSTOMER';
  if(!customerForm){
   root.innerHTML=heading(u?'계정 정보 수정':'고객 계정 생성','계정 발급과 담당자 배정 후 고객별 케이스를 개설합니다.')+panel('계정 정보',form('office-account2',`<input type="hidden" name="id" value="${u?.id||0}">`+field('name','이름',u?.name||'','text',null,true)+field('phone','연락처',u?.phone||'')+field('email','이메일',u?.email||'','email',null,true)+field(u?'reset_password':'password',u?'비밀번호 재설정 (선택, 10자 이상)':'초기 비밀번호 (10자 이상)','','password')+field('role','계정 유형',role,'text',['CUSTOMER','STAFF','ADMIN'])+field('staff_id','담당자',u?.staff_id||'','text',[['','선택'],...data.filter(x=>x.role==='STAFF'&&Number(x.active)).map(x=>[x.id,x.name])])+field('active','계정 사용',u?Number(u.active):true,'checkbox'),u?'계정 저장':'계정 생성'));
   if(u)['name','email'].forEach(key=>{const el=document.querySelector(`#office-account2 [name="${key}"]`);if(el){el.readOnly=true;el.setAttribute('aria-readonly','true');}});
  }else{
   const source=new DOMParser().parseFromString(B.office_source,'text/html'),original=source.querySelector('#customer-create-form'),head=source.querySelector('.account-page-head');if(!original||!head)throw new Error('고객 계정 화면을 찾지 못했습니다.');
   root.innerHTML='';root.append(head,original);original.id='office-account2';const editing=!!u;
   if(editing){
    head.querySelector('h2').innerHTML='고객 정보 수정<span class="app-dot" aria-hidden="true"></span>';head.querySelector('p').textContent='연락처, 임시 비밀번호, 담당자를 수정합니다.';
    original.querySelector('#account-number').textContent=u.customer_code||'미발급';original.querySelector('[name=name]').value=u.name;original.querySelector('[name=name]').readOnly=true;original.querySelector('[name=phone]').value=u.phone||'';
    const email=original.querySelector('[name=email]');email.value=u.email||u.login;email.readOnly=true;
    const password=original.querySelector('[name=password]');password.required=false;password.minLength=10;password.name='reset_password';password.placeholder='변경할 때만 입력해 주세요';password.closest('.ws-field').querySelector('p').textContent='비워 두면 현재 비밀번호를 유지합니다. 변경하면 10자 이상이며 다음 로그인 때 다시 변경합니다.';
    original.querySelector('#account-year').closest('.ws-row').remove();original.insertAdjacentHTML('afterbegin',`<input type="hidden" name="id" value="${h(u.id)}"><input type="hidden" name="active" value="${Number(u.active)?'1':'0'}">`);original.querySelector('[type=submit]').textContent='정보 저장';
   }else{
    const year=original.querySelector('[name=year]');year.name='business_year';const settings=await api('settings');year.innerHTML=opts(settings.years.map(y=>[y,y+'년']),new Date().getFullYear());
    original.querySelector('[name=kind]').innerHTML=opts(['REGULAR','SFOP','SDOP','DFSP'],'REGULAR');original.querySelector('[name=password]').minLength=10;
   }
   const owner=original.querySelector('[name=owner]');owner.name='staff_id';owner.innerHTML=opts([['','담당자 선택'],...data.filter(x=>x.role==='STAFF'&&(Number(x.active)||String(x.id)===String(u?.staff_id||''))).map(x=>[x.id,x.name])],u?.staff_id||'');owner.required=true;original.querySelector('a').href=route('users',0);
  }
  bindForm('office-account2',async v=>{const customerCreate=!u&&role==='CUSTOMER';if(customerCreate)v.login=v.email;const r=await api(customerCreate?'account_create':'user_save',v);X.setDirty(false);location.href=route(customerCreate?'customer':(u?.role==='CUSTOMER'?'users':'settings'),0,customerCreate?{customer_id:r.id}:{});});return true;
 }
 if((B.view==='customer'||B.view==='cases')&&B.customer_id){
  const {customer,cases}=await api('customer',null,{customer_id:B.customer_id});
  const latest=newestCase2(cases.filter(c=>Number(c.business_year)===new Date().getFullYear()));
  if(B.view==='customer'){
   location.replace(latest?officeCaseDetail2(latest.id):officeCaseList2(customer.id)+'&year='+new Date().getFullYear());
   return true;
  }
  const back=latest?officeCaseDetail2(latest.id):route('users',0);
  root.innerHTML=`<section class="app-panel case-heading">${heading('고객 케이스 관리',customer.name+' · '+(customer.customer_code||''))}<a class="process-btn process-btn-secondary" href="${back}">${h(latest?'고객 상세로':'고객 목록')}</a></section>`;
  if(!latest){
   const notice=document.createElement('strong');
   notice.style.color='#b42318';
   notice.textContent=` (${new Date().getFullYear()} 개설안내)`;
   root.querySelector('.case-heading h2 .app-dot').before(notice);
  }
  let editing=null;
  if(Number(customer.active)||cases.length){
   root.insertAdjacentHTML('beforeend',`<section class="app-panel" style="display:grid;gap:24px"><h3 class="app-section-title">신규 케이스 개설<span class="app-dot" aria-hidden="true"></span></h3><form id="office-case-create2" class="case-form"><label class="case-field"><span>케이스명</span><input class="process-input" name="name" required maxlength="120" autocomplete="off"></label><label class="case-field"><span>업무연도</span><input class="process-input" name="business_year" type="number" required min="1900" max="2100" value="${h(new URLSearchParams(location.search).get('year')||new Date().getFullYear())}"></label><label class="case-field"><span>신고유형</span><select class="process-input" name="kind">${opts([['REGULAR','정기신고'],['SFOP','SFOP'],['SDOP','SDOP'],['DFSP','DFSP']],'REGULAR')}</select></label><label class="case-field"><span>담당자</span><input class="process-input" value="${h(customer.staff_name||'미배정')}" readonly aria-readonly="true"></label><div class="case-form-actions"><button type="submit" class="process-btn process-btn-primary">케이스 개설</button></div></form></section>`);
   const editor=root.querySelector('#office-case-create2'),panel=editor.closest('section'),title=panel.querySelector('h3'),submit=editor.querySelector('[type=submit]'),cancel=document.createElement('button');
   cancel.type='button';cancel.className='process-btn process-btn-secondary';cancel.textContent='수정 취소';submit.after(cancel);
   const removeCase=document.createElement('button');
   removeCase.type='button';removeCase.className='process-btn process-btn-secondary';removeCase.textContent='삭제';
   removeCase.onclick=async()=>{
    const item=editing;
    if(!item||!confirm(`${item.business_year}년 · ${item.name} 케이스를 삭제할까요? 고객과 담당자 화면에서 이 케이스와 관련 자료를 열 수 없게 됩니다.`))return;
    removeCase.disabled=true;
    try{
     await api('case_delete',{case_id:item.id,revision:item.revision});
     location.reload();
    }catch(err){removeCase.disabled=false;notice(err.message);}
   };
   function selectCase(item){
    editing=item;editor.reset();panel.hidden=!item&&!Number(customer.active);panel.style.display=panel.hidden?'none':'grid';
    title.firstChild.textContent=item?'케이스 수정':'신규 케이스 개설';submit.textContent=item?'수정 저장':'케이스 개설';cancel.hidden=!item;
    if(item)submit.after(removeCase);else removeCase.remove();
    editor.elements.business_year.disabled=editor.elements.kind.disabled=!!item;
    if(item){editor.elements.name.value=item.name;editor.elements.business_year.value=item.business_year;editor.elements.kind.value=item.kind;editor.elements.name.focus();}
    X.setDirty(false);
   }
   cancel.onclick=()=>selectCase(null);
   root.addEventListener('click',e=>{const button=e.target.closest('[data-edit-case]');if(button)selectCase(cases.find(c=>String(c.id)===button.dataset.editCase));});
   selectCase(null);
   bindForm('office-case-create2',async values=>{
    if(editing){
     const item=editing,result=await api('case_rename',{case_id:item.id,revision:item.revision,name:values.name});
     Object.assign(item,result);selectCase(null);drawCases();notice('케이스명을 수정했습니다.',true);return;
    }
    const opened=await api('case_save',{...values,customer_id:customer.id});
    X.setDirty(false);
    location.href=officeCaseDetail2(opened.id);
   });
  }
  const years=[...new Set(cases.map(c=>String(c.business_year)))].sort().reverse();root.insertAdjacentHTML('beforeend',`<section class="app-panel"><div class="case-list-heading"><h2 class="app-section-title">케이스 목록<span class="app-dot" aria-hidden="true"></span></h2><select class="app-year-select case-year-select" id="office-case-year2" aria-label="업무연도">${opts([['','전체 연도'],...years.map(y=>[y,y+'년'])])}</select></div><div class="case-grid" id="office-case-grid2"></div></section>`);
  const drawCases=()=>{const y=document.querySelector('#office-case-year2').value,list=cases.filter(c=>!y||String(c.business_year)===y);document.querySelector('#office-case-grid2').innerHTML=list.map(c=>`<article class="app-task-card case-card"><div class="app-task-left"><div class="app-task-icon"><img alt="" src="/sub/portal/images/app/icon-worksheet.svg"></div><div class="case-card-copy"><h3 class="app-task-title">${h(c.name)}</h3><p class="app-task-desc">${h(c.business_year)}년 · ${h(label(c.kind))} · 담당자 ${h(c.staff_name||customer.staff_name||'미배정')}</p><p class="app-task-desc case-card-stage">Step ${officeStepIndex2(c.stage)+1} · ${h(officeSteps2[officeStepIndex2(c.stage)])} · ${c.stage==='COMPLETED'?'완료':'진행 중'}</p></div></div><div class="case-card-actions"><a class="process-btn process-btn-primary" href="${officeCaseDetail2(c.id)}">케이스 관리</a><button type="button" class="process-btn process-btn-secondary" data-edit-case="${Number(c.id)}">수정</button></div></article>`).join('')||'<p class="app-section-desc">개설된 케이스가 없습니다.</p>';};document.querySelector('#office-case-year2').onchange=drawCases;drawCases();
  return true;
 }
 if(B.view==='catalog'){
  if(!admin)throw new Error('최고관리자 권한이 필요합니다.');const data=await api('catalog');let kind='services',showHidden=false;
  root.innerHTML='<section class="app-panel basic-info-head">'+heading('기본정보 관리','고객별 견적과 필요 서류 지정에 사용할 공통 항목을 관리합니다.')+`<div class="ws-tabs is-simple"><div class="ws-tab-list" role="tablist">${[['services','견적 서비스 항목'],['documents','구비서류 목록']].map(([k,t])=>`<button type="button" class="ws-tab ${k===kind?'is-active':''}" role="tab" data-kind2="${k}" aria-selected="${k===kind}">${t}</button>`).join('')}</div></div></section><section class="app-panel basic-info-panel" id="office-catalog2"></section>`;
  function draw(){const service=kind==='services',shown=(data[kind]||[]).map((r,i)=>({r,i})).filter(x=>showHidden||!x.r.hidden),hiddenCount=(data[kind]||[]).filter(r=>r.hidden).length;
   document.querySelector('#office-catalog2').innerHTML=`<div class="basic-heading"><h3 class="app-section-title">${service?'견적 서비스 항목':'구비서류 목록'} <span class="basic-count">${shown.length}개</span></h3><div class="basic-heading-actions"><button class="work-compact-button${showHidden?' is-active':''}" type="button" id="catalog-hidden2" aria-pressed="${showHidden}"${hiddenCount||showHidden?'':' disabled'}>숨김 항목 ${showHidden?'표시 중':'표시'}${hiddenCount?` ${hiddenCount}`:''}</button><button class="work-compact-button" type="button" id="catalog-add2">${service?'서비스 항목 추가':'문서 추가'}</button></div></div><form id="catalog-form2"><div class="work-scroll"><table class="work-table${service?' services':''}"><thead><tr><th>번호</th><th>${service?'서비스 항목':'문서명'}</th>${service?'<th>기본 수임료 (원)</th><th>비고</th>':''}<th>관리</th></tr></thead><tbody>${shown.length?shown.map(({r},n)=>{const saved=service?r.id:!r.draft,lock=saved?' readonly':'',action=r.hidden?`<button type="button" class="work-compact-button" data-show2="${n}">다시 표시</button>`:`<button type="button" class="work-compact-button" data-remove2="${n}">${saved?'숨김':(service?'삭제':'취소')}</button>`;return `<tr class="${r.hidden?'is-hidden':''}"><td>${n+1}</td><td><input class="work-input" name="name-${n}" value="${h(r.name)}" required maxlength="150" aria-label="${n+1}번 항목명"${lock}></td>${service?`<td><input class="work-input" name="price-${n}" type="number" min="0" max="999999999" step="1" value="${h(r.price)}" required aria-label="${n+1}번 기본 수임료"${lock}></td><td><input class="work-input" name="note-${n}" value="${h(r.note||'')}" maxlength="200" placeholder="메모" aria-label="${n+1}번 비고"></td>`:''}<td>${action}</td></tr>`;}).join(''):`<tr><td class="basic-empty" colspan="${service?5:3}">${hiddenCount?'숨긴 항목이 있습니다. 위의 숨김 항목 표시를 눌러 확인하세요.':'등록된 항목이 없습니다.'}</td></tr>`}</tbody></table></div><div class="basic-actions"><button type="submit" class="process-btn process-btn-primary">${service?'서비스 항목 저장':'구비서류 목록 저장'}</button></div></form>`;
   const f=document.querySelector('#catalog-form2');f.oninput=()=>shown.forEach(({r},n)=>{if(service?!r.id:r.draft){r.name=f.elements['name-'+n].value;if(service)r.price=f.elements['price-'+n].value;}if(service)r.note=f.elements['note-'+n].value;});document.querySelector('#catalog-hidden2')?.addEventListener('click',()=>{showHidden=!showHidden;draw();});document.querySelector('#catalog-add2').onclick=()=>{X.setDirty(true);data[kind].unshift(service?{name:'',price:'0',note:''}:{name:'',draft:true});draw();};document.querySelectorAll('[data-remove2]').forEach(b=>b.onclick=()=>{X.setDirty(true);const row=shown[Number(b.dataset.remove2)].r;if(service?row.id:!row.draft)row.hidden=true;else data[kind].splice(data[kind].indexOf(row),1);draw();});document.querySelectorAll('[data-show2]').forEach(b=>b.onclick=()=>{X.setDirty(true);shown[Number(b.dataset.show2)].r.hidden=false;draw();});bindForm('catalog-form2',async()=>{const result=await api('catalog_save',data);data.services=result.services||[];data.documents=result.documents||[];data.revision=result.revision;draw();notice('기본정보를 저장했습니다.',true);});
  }
  document.querySelectorAll('[data-kind2]').forEach(b=>b.onclick=()=>{kind=b.dataset.kind2;showHidden=false;document.querySelectorAll('[data-kind2]').forEach(x=>{x.classList.toggle('is-active',x===b);x.setAttribute('aria-selected',String(x===b));});draw();});draw();return true;
 }
 if(B.view==='settings'){
  await X.settings();const users=await api('users');
  const operations=root.children[0];
  const staffPanel=document.createElement('section');staffPanel.className='app-panel basic-info-panel';staffPanel.id='office-setting-staff2';staffPanel.innerHTML=heading('담당자 관리','고객의 담당자 배정과 직원 계정을 관리합니다.')+table(['담당자명','이메일','상태','관리'],users.filter(u=>u.role!=='CUSTOMER').map(u=>[h(u.name),h(u.email||''),Number(u.active)?'사용':'중지',compact('수정',route('account',0,{user_id:u.id}))]))+`<div class="p2-actions">${compact('담당자 추가',route('account',0,{role:'STAFF'}))}${compact('고객 배정 관리',route('assignment',0))}</div>`;
  const yearInput=operations.querySelector('[name=years]'),yearLabel=yearInput.closest('label');yearInput.type='hidden';operations.querySelector('#settings2').append(yearInput);yearLabel.remove();
  const yearPanel=document.createElement('section');yearPanel.className='app-panel basic-info-panel';yearPanel.id='office-setting-years2';
  let years=[...new Set(yearInput.value.split(/[ ,]+/).filter(Boolean))];years.sort((a,b)=>Number(b)-Number(a));let draft=String(years.length?Math.max(...years.map(Number))+1:new Date().getFullYear());
  const drawYears=()=>{const now=new Date().getFullYear();yearPanel.innerHTML=`<form id="office-years2" novalidate><div class="basic-heading"><h3 class="app-section-title">업무연도 관리<span class="app-dot" aria-hidden="true"></span><span class="basic-count">${years.length}개</span></h3></div><p class="app-section-desc basic-help">현재 연도와 과거 연도는 유지되며, 미래 연도는 삭제할 수 있습니다. 변경 후 업무연도 저장을 눌러 주세요.</p><div class="settings-add"><label for="settings-new-year2">추가할 업무연도</label><input class="work-input" type="number" id="settings-new-year2" min="1900" max="2100" step="1" value="${h(draft)}" aria-label="추가할 업무연도"><button type="button" class="work-compact-button" id="office-year-add2">연도 추가</button></div><div class="work-scroll"><table class="work-table settings-years"><thead><tr><th scope="col">번호</th><th scope="col">업무연도</th><th scope="col">관리</th></tr></thead><tbody>${years.map((y,i)=>`<tr><td>${i+1}</td><td>${h(y)}년</td><td>${Number(y)>now?`<button type="button" class="work-compact-button" data-year-del2="${h(y)}">삭제</button>`:'—'}</td></tr>`).join('')||'<tr><td class="basic-empty" colspan="3">등록된 항목이 없습니다.</td></tr>'}</tbody></table></div><div class="basic-actions"><p class="basic-status" id="office-year-status2" role="status"></p><button type="submit" class="process-btn process-btn-primary">업무연도 저장</button></div></form>`;
   const input=yearPanel.querySelector('#settings-new-year2'),status=()=>yearPanel.querySelector('#office-year-status2');input.oninput=()=>{draft=input.value;};
   yearPanel.querySelector('#office-year-add2').onclick=()=>{const v=input.value.trim();if(!/^\d{4}$/.test(v)||Number(v)<1900||Number(v)>2100){status().textContent='4자리 업무연도를 입력해 주세요.';input.focus();return;}if(years.includes(v)){status().textContent='이미 등록된 업무연도입니다.';return;}years.push(v);years.sort((a,b)=>Number(b)-Number(a));draft=String(Number(v)+1);X.setDirty(true);drawYears();yearPanel.querySelector('#office-year-status2').textContent='변경사항을 저장해 주세요.';};
   yearPanel.querySelectorAll('[data-year-del2]').forEach(b=>b.onclick=()=>{const y=b.dataset.yearDel2;if(Number(y)<=now)return;years=years.filter(v=>v!==y);X.setDirty(true);drawYears();yearPanel.querySelector('#office-year-status2').textContent=y+'년을 목록에서 제외했습니다. 업무연도 저장을 눌러 적용해 주세요.';});
   yearPanel.querySelector('#office-years2').onsubmit=async e=>{e.preventDefault();const btn=e.target.querySelector('[type=submit]');btn.disabled=true;try{const v=Object.fromEntries(new FormData(document.querySelector('#settings2')));await api('settings_save',{years:years.join(', '),upload_mb:v.upload_mb,bank:{bank:v.bank_name,account:v.bank_account,holder:v.bank_holder}});yearInput.value=years.join(', ');X.setDirty(false);status().textContent='저장했습니다.';notice('업무연도를 저장했습니다.',true);}catch(err){status().textContent=err.message;notice(err.message);}finally{btn.disabled=false;}};};
  drawYears();
  operations.id='office-setting-operations2';
  const emailPanel=document.createElement('section');emailPanel.className='app-panel basic-info-panel';emailPanel.id='office-setting-email2';
  let emailMounted=false,emailDirty=false;const originalDirty=B.isDirty;B.isDirty=()=>originalDirty()||emailDirty;
  const entries=[['staff','담당자 관리',staffPanel],['years','업무연도 관리',yearPanel],['operations','운영 설정',operations],['email','이메일 템플릿',emailPanel]];
  const head=document.createElement('section');head.className='app-panel basic-info-head';head.innerHTML=heading('설정','직원, 업무연도, 운영 정보와 이메일 템플릿을 관리합니다.')+`<div class="ws-tabs is-simple"><div class="ws-tab-list" role="tablist" aria-label="설정 항목">${entries.map(([key,title])=>`<button type="button" id="office-tab-${key}2" class="ws-tab" role="tab" aria-controls="office-setting-${key}2" data-setting2="${key}">${title}</button>`).join('')}</div></div>`;
  root.replaceChildren(head,...entries.map(e=>e[2]));
  const select=async key=>{entries.forEach(([k,t,p])=>{p.hidden=k!==key;p.setAttribute('role','tabpanel');p.setAttribute('aria-labelledby',`office-tab-${k}2`);const b=head.querySelector(`[data-setting2="${k}"]`);b.classList.toggle('is-active',k===key);b.setAttribute('aria-selected',String(k===key));b.tabIndex=k===key?0:-1;});const url=new URL(location.href);url.searchParams.set('tab',key);history.replaceState(history.state,'',url);if(key==='email'&&!emailMounted){emailMounted=true;await mountQuoteEmailSettings({root:emailPanel,api,signal:B.signal,onDirty:value=>emailDirty=value});}};
  head.querySelectorAll('[data-setting2]').forEach(b=>{b.onclick=()=>select(b.dataset.setting2);b.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const i=entries.findIndex(x=>x[0]===b.dataset.setting2),key=entries[(i+(e.key==='ArrowRight'?1:-1)+entries.length)%entries.length][0];select(key);head.querySelector(`[data-setting2="${key}"]`).focus();};});const initial=new URL(location.href).searchParams.get('tab');await select(entries.some(e=>e[0]===initial)?initial:'staff');return true;
 }
 if(B.case_id&&B.view==='quote'){
  const [q,catalog,receipt]=await Promise.all([api('quote',null,{case_id:B.case_id}),api('catalog'),api('receipt',null,{case_id:B.case_id})]);
  const settings=admin?await api('settings'):null,bank=settings?.bank||X.context.bank||{};
  const adjustmentUrl=new URL(location.href);const adjusting=!!q&&canAdjustBalanceQuote2(X.context)&&adjustmentUrl.searchParams.get('mode')!=='summary';
  const finalQuote=Array.isArray(q?.adjustment?.items)?q.adjustment:null;
  const saved=(finalQuote?.items??q?.items??[]).map(i=>({...i})),used=new Set();
  const services=(catalog.services||[]).filter(s=>!s.hidden||saved.some(i=>Number(i.catalog_id)===Number(s.id)));
  let rows=services.map(s=>{const n=saved.findIndex((i,idx)=>!used.has(idx)&&(Number(i.catalog_id)===Number(s.id)||(!Number(i.catalog_id)&&i.name===s.name)));if(n>=0)used.add(n);const hit=n>=0?saved[n]:null;return {catalog_id:s.id,base_price:String(s.price??0),name:s.name,scope:hit?.scope||'',quantity:hit?String(hit.quantity):'0',unit_price:String(hit?.unit_price??s.price??0),selected:!!hit};});
  saved.forEach((i,n)=>{if(!used.has(n))rows.push({catalog_id:Number(i.catalog_id)||0,base_price:String(i.base_price??i.unit_price),name:i.name,scope:i.scope||'',quantity:String(i.quantity),unit_price:String(i.unit_price),selected:true});});
  let filter='';
  const payments=X.context.payments||[],review=X.context.reviews.find(r=>r.target_type==='QUOTE');
  const canRevise=Number(q?.sent)&&X.context.quote_revision_open&&!adjusting;
  const revising=canRevise&&adjustmentUrl.searchParams.get('edit_quote')===String(q.id);
  const locked=!adjusting&&!revising&&(canRevise||!X.context.quote_editable);
  const paid=payments.filter(p=>p.status==='CONFIRMED'),depositPaid=paid.filter(p=>p.installment==='DEPOSIT').reduce((s,p)=>s+Number(p.amount),0);
  const depositDone=!!q&&Number(q.deposit)>0&&depositPaid>=Number(q.deposit),balanceLeft=q?Math.max(0,Number((adjusting?q.adjustment?.total:null)??q.total)-paid.reduce((sum,p)=>sum+Number(p.amount),0)):0;
  const approval=finalQuote?'최종 조정 견적서 발행 완료':!q||!Number(q.sent)?'임시저장 상태 · 고객에게 전송하기 전입니다.':review?.status==='APPROVED'?'고객 견적 동의 완료':review?.status==='CHANGES_REQUESTED'?'고객 견적 조정 요청':'고객 견적 동의 대기';
  const depositState=payments.filter(p=>p.installment==='DEPOSIT'&&p.status==='CONFIRMED').at(-1),depositRequest=payments.filter(p=>p.installment==='DEPOSIT'&&p.status==='PENDING').at(-1);
  const proofLabel={CASH:'현금영수증',TAX:'세금계산서',NONE:'미발행'};
  const check=(name,checked,disabled)=>`<label class="work-check"><input class="process-proof-check-input" type="checkbox" ${name?`name="${h(name)}"`:''} ${checked?'checked':''} ${disabled?'disabled':''}><span class="process-proof-check-box" aria-hidden="true"></span></label>`;
  root.innerHTML=officeWorkHeadHTML({B,context:X.context,h,label,route})+heading(adjusting?'조정 견적서 수정':review?.status==='CHANGES_REQUESTED'?'견적 조정 · 수정 모드':'고객 상세 견적',adjusting?'서비스 항목·수량·수임료를 수정하고 조정 사유를 입력해 주세요.':locked?'발송된 견적은 조회만 가능합니다.':'서비스 항목을 선택하고 적용 범위·수량·수임료를 설정한 뒤 저장하거나 고객에게 전송합니다. 이미 보낸 견적을 저장하면 새 견적이 만들어지고, 다시 전송해야 고객에게 보입니다.')+`<section class="app-panel work-section"><h3 class="app-section-title">견적 및 납부금액<span class="app-dot" aria-hidden="true"></span></h3><p class="app-section-desc">고객 화면에 반영된 견적 기준입니다.</p><dl class="work-quote-summary"><div><dt>총 견적금액</dt><dd>${money(q?.total||0)}원</dd><span>부가세 포함</span></div><div><dt>계약금</dt><dd>${money(depositDone?depositPaid:q?.deposit||0)}원</dd><span>${depositDone?'입금 확인 완료':'입금 확인 대기'}</span></div><div><dt>잔금 <a class="work-compact-button work-balance-link" href="${route('payments')}">잔금 관리</a></dt><dd>${money(balanceLeft)}원</dd><span>${balanceLeft===0&&depositDone?'입금 확인 완료':'입금 확인 대기'}</span></div></dl></section>`+
  `<section class="app-panel work-quote-search" role="search" aria-label="서비스 항목 검색"><div class="work-quote-search-row"><label class="admin-field admin-search work-quote-search-field" for="quote-service-search"><span class="blind">서비스 항목 검색</span><img src="/sub/portal/images/admin/search.svg" alt=""><input class="admin-input" id="quote-service-search" type="search" placeholder="서비스 항목 검색" autocomplete="off"></label><button type="button" class="process-btn process-btn-secondary work-quote-search-btn" id="quote-search2">검색</button><button type="button" class="work-compact-button work-quote-search-reset" id="quote-reset2">초기화</button></div><p class="app-section-desc work-quote-search-status" id="quote-search-status2" role="status" hidden></p></section>`+
  `<div class="work-quote-layout"><section class="app-panel work-section work-quote-editor"><div class="work-quote-delete-bar work-section-head"><h3 class="app-section-title">${finalQuote&&!adjusting?'최종 조정 견적서 · 서비스 항목':'1. 서비스 항목 선택 및 수임료 설정'}<span class="app-dot" aria-hidden="true"></span></h3></div><div class="work-quote-toolbar"><div class="work-inline"${locked?' hidden':''}><input class="work-input" id="quote-custom2" type="text" placeholder="기타 서비스 항목" aria-label="추가 서비스 항목"><button type="button" class="work-compact-button" id="quote-add2">기타 항목 추가</button></div><div class="work-quote-selection-actions"><span class="work-quote-selection-count" id="quote-count2" role="status">0개 선택</span><button type="button" class="work-quote-delete-button" id="quote-delete2" disabled${locked?' hidden':''}>선택 항목 삭제</button></div></div><form id="office-quote2"><div class="work-scroll-wrap" data-ws-hscroll=""><div class="work-scroll ws-hscroll-pane" tabindex="0" role="region" aria-label="선택 · 서비스 항목 · 대상 / 적용 범위 · 수량 · 수임료 (원) 표"><table class="work-table wide"><thead><tr><th scope="col">${check('quote-all2',false,locked).replace('type="checkbox"','type="checkbox" id="quote-all2" aria-label="서비스 항목 전체 선택"')}</th><th scope="col">서비스 항목</th><th scope="col">대상 / 적용 범위</th><th scope="col">수량</th><th scope="col">수임료 (원)</th></tr></thead><tbody id="quote-rows2"></tbody></table></div></div></form></section>`+
  `<aside class="app-panel work-section work-quote-sidebar" aria-label="선택한 견적 항목과 합계"><h3 class="app-section-title">선택한 견적 항목<span class="app-dot" aria-hidden="true"></span></h3><p class="app-section-desc">${locked?'고객에게 전송한 견적이라 항목을 변경할 수 없습니다.':'선택 및 금액 변경이 바로 계산됩니다.'}</p><div class="work-quote-selected-list" id="quote-selected2"></div><div class="work-totals" id="quote-totals2"></div><p class="app-section-desc" id="quote-approval2" role="status">${h(approval)}</p><form id="office-quote-side2"><label class="work-management-field">계약금 (원)<input class="work-input" id="quote-deposit2" inputmode="numeric" value="${h(q?.deposit??'')}" aria-label="계약금 (원)"${locked?' disabled':''}></label><label class="quote-half-option"><input type="checkbox" id="quote-half2"${!q||q.deposit==null||q.deposit===''||Number(q.deposit)===Math.round(Number(q.total)/2)?' checked':''}${locked?' disabled':''}><span>계약금을 총 견적금액의 50%로 자동 계산</span></label><div class="work-quote-sidebar-actions"${locked?' hidden':''}><button type="button" class="process-btn process-btn-secondary" id="quote-draft2">임시저장</button><button type="button" class="process-btn process-btn-primary" id="quote-send2">저장 후 고객에게 전송</button>${Number(q?.sent)?'<button type="button" id="quote-resend2" class="process-btn process-btn-secondary">발행된 견적 메일 다시 보내기</button>':''}</div></form></aside></div>`+
  (review?.status==='CHANGES_REQUESTED'&&review.comment?`<section class="app-panel work-section quote-adjustment-memo"><h3 class="app-section-title">고객 조정 요청 메모</h3><div class="app-section-desc">${sentQuoteReviews(X.context.reviews).findIndex(r=>r.id===review.id)+1}차 견적서${review.processed_at?' · 요청일시 '+h(String(review.processed_at).slice(0,16)):''}</div><p>${h(review.comment)}</p></section>`:'')+
  `<section class="app-panel work-section"><h3 class="app-section-title">증빙 발행 정보<span class="app-dot" aria-hidden="true"></span></h3><div class="work-proof-options" aria-label="고객이 선택한 증빙 발행 방식">${['현금영수증','세금계산서','미발행'].map(type=>`<span class="work-proof-option${receipt&&proofLabel[receipt.kind]===type?' is-selected':''}"><span class="work-proof-dot" aria-hidden="true"></span>${type}${receipt&&proofLabel[receipt.kind]===type?' · 고객 선택':''}</span>`).join('')}</div><p class="app-section-desc">${receipt?'고객이 선택한 증빙 발행 정보입니다.':'증빙 발행 방식은 고객이 견적 화면에서 선택합니다. 담당자가 고르지 않아도 견적을 전송할 수 있습니다.'}</p>${receipt?.kind==='CASH'?`<dl class="work-management-info"><div><dt>현금영수증 발행 번호</dt><dd>${h(receipt.phone||'고객 입력 대기')}</dd></div></dl>`:''}${receipt?.kind==='TAX'?`<dl class="work-management-info"><div><dt>사업자등록증</dt><dd>${receipt.file_id?`<a href="/sub/portal/portal_file2.php?${new URLSearchParams({case_id:B.case_id,id:receipt.file_id,inline:1})}" target="_blank" rel="noopener">첨부 확인</a>`:'첨부 없음'}</dd></div><div><dt>전년도 사업자정보 재사용</dt><dd>${receipt.reuse_previous?'요청':'요청 안 함'}</dd></div></dl>`:''}${receipt?`<form id="office-receipt2" class="p2-form">${field('status','처리 상태',receipt.status==='CHANGES_REQUESTED'?'CHANGES_REQUESTED':'CONFIRMED','text',[['CONFIRMED','확인 완료'],['CHANGES_REQUESTED','보완 요청']])}${field('note','확인 메모 / 보완 의견',receipt.note||'','textarea')}<div class="p2-actions"><button type="submit" class="process-btn process-btn-secondary">증빙 요청 처리</button></div></form>`:''}</section>`+
  `<section class="app-panel work-section"><h3 class="app-section-title">납부 계좌 및 담당자 안내<span class="app-dot" aria-hidden="true"></span></h3>${!(bank.bank&&bank.account&&bank.holder)?'<p class="app-section-desc">저장된 납부 계좌가 없습니다. 기본 계좌는 설정 → 운영 설정에서 저장합니다.</p>':''}${admin?`<form id="office-bank2"><div class="work-management-grid"><label class="work-management-field">은행명<input class="work-input" name="bank" value="${h(bank.bank||'')}"></label><label class="work-management-field">계좌번호<input class="work-input" name="account" value="${h(bank.account||'')}"></label><label class="work-management-field">예금주<input class="work-input" name="holder" value="${h(bank.holder||'')}"></label></div><div class="p2-actions"><button type="submit" class="process-btn process-btn-secondary">납부 안내 반영</button></div></form>`:`<dl class="work-management-grid"><div><dt>은행명</dt><dd>${h(bank.bank||'—')}</dd></div><div><dt>계좌번호</dt><dd>${h(bank.account||'—')}</dd></div><div><dt>예금주</dt><dd>${h(bank.holder||'—')}</dd></div></dl><p class="app-section-desc">납부 계좌는 최고관리자만 수정할 수 있습니다.</p>`}</section>`+
  `<section class="app-panel work-section work-deposit-panel"><h3 class="app-section-title">계약금 입금 확인<span class="app-dot" aria-hidden="true"></span></h3><dl class="process-kv work-deposit-status"><div class="process-kv-row"><dt>입금 상태</dt><dd class="${depositState?'payment-confirmed2':depositRequest?'payment-requested2':''}">${depositState?'입금 확인 완료 · '+h(depositState.confirmed_at||''):depositRequest?`고객 입금 확인 요청 · ${h(depositRequest.payer)} · ${money(depositRequest.amount)}원 · ${h(depositRequest.paid_date)}`:'입금 확인 대기'}</dd></div></dl>${depositState?'':`<form id="office-deposit2">${depositRequest?`<input type="hidden" name="id" value="${h(depositRequest.id)}"><input type="hidden" name="revision" value="${h(depositRequest.revision)}">`:''}<div class="work-management-grid"><div class="work-management-field"><label>실제 계약금 입금액 (원)<input class="process-input" name="amount" inputmode="numeric" value="${h(depositRequest?.amount??'')}" placeholder="실제 입금된 금액을 입력해 주세요" aria-label="실제 계약금 입금액 (원)"></label><button type="submit" class="process-btn process-btn-primary">계약금 입금 확인</button></div></div></form>`}</section>`;
  const receivedTotal=paid.reduce((sum,p)=>sum+Number(p.amount),0);
  const difference=Number(q?.adjustment?.total??q?.total??0)-receivedTotal,balanceDue=Math.max(0,difference);
  const balanceRequest=payments.filter(p=>p.installment==='BALANCE'&&p.status==='PENDING').at(-1);
  const balanceState=paid.filter(p=>p.installment==='BALANCE').at(-1);
  const canConfirmBalance=balanceDue>0&&['BALANCE','FILING'].includes(X.context.case.stage);
  const balanceStatus=balanceRequest?`고객 입금 확인 요청 · ${h(balanceRequest.payer)} · ${money(balanceRequest.amount)}원 · ${h(balanceRequest.paid_date)}`:
   balanceDue===0&&balanceState?'입금 확인 완료 · '+h(balanceState.confirmed_at||''):
   !balanceDue&&q?'납부할 잔금 없음':canConfirmBalance?'입금 확인 대기':'잔금 납부 단계 전';
  root.querySelector('.work-deposit-panel').insertAdjacentHTML('afterend',`<section class="app-panel work-section work-deposit-panel office-balance-panel"><h3 class="app-section-title">잔금 입금 확인<span class="app-dot" aria-hidden="true"></span></h3>
   ${q?`<div class="office-balance-scroll" tabindex="0" role="region" aria-label="최초 견적과 최종 견적 비교"><table>${balanceComparisonTable(q,h,money)}</table></div>
   <dl class="work-quote-summary"><div><dt>최종 견적 금액</dt><dd>${money(q.adjustment?.total??q.total)}원</dd></div><div><dt>기납부액</dt><dd>${money(receivedTotal)}원</dd></div><div><dt>${difference<0?'초과 납부액':'납부할 잔금'}</dt><dd>${money(Math.abs(difference))}원</dd></div></dl>`:''}
   <dl class="process-kv work-deposit-status"><div class="process-kv-row"><dt>입금 상태</dt><dd class="${balanceRequest?'payment-requested2':balanceDue===0&&balanceState?'payment-confirmed2':''}">${balanceStatus}</dd></div></dl>
   ${canConfirmBalance?`<form id="office-balance2"><div class="work-management-grid"><div class="work-management-field"><label>실제 잔금 입금액 (원)<input class="process-input" name="amount" inputmode="numeric" required value="${h(balanceRequest?.amount??balanceDue)}"></label><button type="submit" class="process-btn process-btn-primary">잔금 입금 확인</button></div></div></form>`:''}</section>`);

  const whole=v=>{const s=String(v??'').trim();if(!/^\d{1,15}$/.test(s))return null;return s.replace(/^0+(?=\d)/,'')||'0';};
  function dialog2(title,text,actions){return new Promise(resolve=>{const dialog=document.createElement('dialog');dialog.className='office-result2';dialog.innerHTML=`<h2>${h(title)}</h2><p>${h(text)}</p><div class="process-actions">${actions.map(a=>`<button type="button" class="process-btn ${a.primary?'process-btn-primary':'process-btn-secondary'}" data-value="${h(a.value)}">${h(a.label)}</button>`).join('')}</div>`;let done=false;const finish=value=>{if(done)return;done=true;resolve(value);dialog.close();};dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null);});dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>finish(b.dataset.value)));document.body.append(dialog);dialog.showModal();dialog.querySelector('.process-btn-primary').focus();});}
  const alert2=(title,text)=>dialog2(title,text,[{value:'ok',label:'확인',primary:true}]);
  const confirm2=(title,text,okLabel)=>dialog2(title,text,[{value:'cancel',label:'취소'},{value:'ok',label:okLabel,primary:true}]).then(v=>v==='ok');
  function bindResult(id,title,fn){const f=document.getElementById(id);if(!f)return;f.addEventListener('submit',async e=>{e.preventDefault();const buttons=[...f.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);try{const text=await fn(Object.fromEntries(new FormData(f)));await fresh();await alert2(title,text);}catch(err){buttons.forEach(b=>b.disabled=false);await alert2(title,err.message||'처리하지 못했습니다.');}});}
  if(canRevise){
   const form=root.querySelector('#office-quote-side2');
   const button=document.createElement('button');
   button.type='button';button.className='process-btn process-btn-secondary';
   button.textContent=revising?'수정 취소':'견적 수정하기';
   button.setAttribute('aria-pressed',String(!!revising));
   button.onclick=()=>{
    if(revising)adjustmentUrl.searchParams.delete('edit_quote');
    else adjustmentUrl.searchParams.set('edit_quote',q.id);
    location.assign(adjustmentUrl.href);
   };
   form.after(button);
   if(revising){
    root.querySelector('#quote-draft2').hidden=true;
    root.querySelector('#quote-send2').textContent='수정 견적 발송';
    root.querySelector('#quote-resend2').hidden=true;
   }
  }
  if(locked){
   for(const id of ['quote-custom2','quote-add2','quote-draft2','quote-send2','quote-deposit2']){
    document.getElementById(id).disabled=true;
   }
   // A delivery retry sends the same published quote without changing its terms.
   const retry=document.querySelector('#quote-resend2');
   if(retry&&['REVIEW_REQUESTED','RESUBMITTED'].includes(review?.status)){
    document.querySelector('#office-quote-side2').after(retry);
   }
  }
  if(q&&(X.context.case.stage==='BALANCE'||q.adjustment)){
   const previous=q.adjustment, canEdit=adjusting;
   if(adjusting)adjustmentUrl.searchParams.set('mode','summary');else adjustmentUrl.searchParams.set('mode','adjustment');
   const actions=root.querySelector('.work-quote-editor .work-section-head');
   if(canAdjustBalanceQuote2(X.context))actions.insertAdjacentHTML('beforeend',`<a class="work-compact-button" href="${h(adjustmentUrl.href)}">${adjusting?'견적서 보기':'조정 견적서 수정'}</a>`);
   if(canEdit){
    const side=root.querySelector('#office-quote-side2');
    side.querySelector('.work-management-field').hidden=true;
    side.querySelector('.quote-half-option').hidden=true;
    side.querySelector('#quote-half2').checked=false;
    side.querySelector('#quote-draft2').hidden=true;
    side.querySelector('#quote-resend2')?.remove();
    side.querySelector('#quote-send2').textContent='조정 견적서 최종 발송';
    side.insertAdjacentHTML('afterbegin','<label class="work-management-field">조정 사유<textarea id="adjust-reason2" maxlength="2000" required></textarea></label><p id="adjust-due2"></p>');
    root.querySelector('#quote-approval2').textContent='조정 견적서 작성 중';
   }
   async function issue(button,data){button.disabled=true;try{const result=await api('balance_quote_issue',{case_id:B.case_id,previous_id:previous?.id||0,...data});await fresh();await alert2('견적조정',result.mailed?'고객에게 메일을 발송했습니다.':'포털에 반영했습니다. '+result.mail_error);}catch(e){await alert2(e.message);}finally{button.disabled=false;}}
   if(previous&&X.context.case.stage!=='COMPLETED'){
    const retry=document.createElement('button');retry.type='button';retry.className='work-compact-button';retry.textContent='최종 조정 견적서 메일 재발송';
    actions.append(retry);retry.onclick=()=>issue(retry,{resend:true});
   }
  }
  const versions=sentQuoteReviews(X.context.reviews);
  const adjustments=q?.adjustment_history||[];
  if(versions.length||adjustments.length){
   const search=root.querySelector('.work-quote-search');
   const picker=document.createElement('select');
   picker.className='admin-select quote-version-select';
   picker.setAttribute('aria-label','견적서 차수 선택');
   picker.add(new Option('이전 견적서 보기',''));
   versions.forEach((version,index)=>{
    const confirmed=index===versions.length-1&&version.status==='APPROVED';
    picker.add(new Option((index+1)+'차 견적'+(confirmed?' (확정)':''),String(version.id)));
   });
   adjustments.forEach((doc,index)=>{
    const settled=doc.payment_confirmed;
    picker.add(new Option((index+1)+'차 조정 견적서'+(settled?' (확정)':''),'adjustment-'+doc.id));
   });
   const controls=document.createElement('div');
   controls.className='quote-preview-controls';
   const view=document.createElement('button');
   view.type='button';view.className='work-compact-button';view.textContent='보기';if(finalQuote)picker.value='adjustment-'+finalQuote.id;view.disabled=!picker.value;
   controls.append(picker,view);search.querySelector('.work-quote-search-row').prepend(controls);
   const dialog=document.createElement('dialog');
   dialog.className='quote-preview-dialog';
   dialog.setAttribute('aria-labelledby','quote-preview-title');
   dialog.innerHTML='<div class="quote-preview-head"><h2 class="app-section-title" id="quote-preview-title"></h2><button type="button" class="work-compact-button">닫기</button></div>';
   const title=dialog.querySelector('h2'),close=dialog.querySelector('button');
   const history=quoteHistoryPanel(versions,B.case_id,api,h,money,label);
   history.querySelector('h3').remove();
   const adjustmentPreview=document.createElement('section');
   adjustmentPreview.className='app-panel';
   dialog.append(history,adjustmentPreview);root.append(dialog);
   const entries=Array.from(history.querySelectorAll('details'));
   picker.onchange=()=>{view.disabled=!picker.value;};
   view.onclick=()=>{
    title.textContent=picker.selectedOptions[0].text+' 미리보기';
    const doc=adjustments.find(item=>'adjustment-'+item.id===picker.value);
    history.hidden=!!doc;adjustmentPreview.hidden=!doc;
    if(doc)adjustmentPreview.innerHTML=`${doc.document_html||''}<p>조정 사유 · ${h(doc.reason)}</p><p>조정 총액 ${money(doc.total)}원 · 발행 당시 기납부액 ${money(doc.paid)}원</p>`;
    entries.forEach((entry,index)=>{
     const selected=String(versions[index].id)===picker.value;
     entry.hidden=!selected;entry.open=selected;
    });
    dialog.showModal();close.focus();
   };
   close.onclick=()=>dialog.close();
   dialog.onclose=()=>view.focus();
  }
  function paint(){const rate=Number(finalQuote?.vat_rate??q?.vat_rate??10),picked=rows.filter(r=>r.selected),supply=picked.reduce((s,r)=>s+Number(whole(r.quantity)||0)*Number(whole(r.unit_price)||0),0),vat=Math.round(supply*rate/100);
   document.querySelector('#quote-selected2').innerHTML=picked.map(r=>`<div class="work-quote-selected-item"><strong>${h(r.name||'기타 항목')}</strong><span>${h(r.quantity)} × ${money(r.unit_price)}원</span><strong>${money(Number(r.quantity||0)*Number(r.unit_price||0))}원</strong></div>`).join('')||'<p class="app-section-desc">왼쪽에서 서비스 항목을 선택해 주세요.</p>';
   document.querySelector('#quote-totals2').innerHTML=[['공급가액',supply],[`부가세 (${rate}%)`,vat],['총 견적 금액',supply+vat]].map(([name,amount])=>`<span>${name}<strong>${money(amount)}원</strong></span>`).join('');if(adjusting){const received=paid.reduce((n,p)=>n+Number(p.amount),0),diff=supply+vat-received;root.querySelector('#adjust-due2').textContent='기납부액 '+money(received)+'원 · '+(diff<0?'초과 납부액 ':'최종 잔금 ')+money(Math.abs(diff))+'원';}const half=document.querySelector('#quote-half2'),depositInput=document.querySelector('#quote-deposit2');if(!locked&&half?.checked&&depositInput)depositInput.value=String(Math.round((supply+vat)/2));
   document.querySelector('#quote-count2').textContent=`${picked.length}개 견적 포함`;
   const del=document.querySelector('#quote-delete2');del.hidden=locked;del.disabled=locked||!picked.length;const all=document.querySelector('#quote-all2');all.checked=rows.length>0&&picked.length===rows.length;all.indeterminate=picked.length>0&&picked.length<rows.length;all.disabled=locked||!rows.length;
   const status=document.querySelector('#quote-search-status2');if(!filter){status.hidden=true;status.textContent='';}else{const visible=rows.filter(r=>r.name.toLocaleLowerCase().includes(filter.toLocaleLowerCase())).length;status.hidden=false;status.textContent=`「${filter}」 검색 결과 ${visible}건`;}}
  function draw(){
   if(showFinalComparison){
    const term=filter.toLocaleLowerCase();
    const items=root.querySelectorAll('.work-quote-editor tbody tr');
    let count=0;
    for(const row of items){row.hidden=!row.cells[1].textContent.toLocaleLowerCase().includes(term);if(!row.hidden)count++;}
    const status=root.querySelector('#quote-search-status2');status.hidden=!filter;status.textContent=filter?`검색 결과 ${count}건`:'';
    return;
   }
   const body=document.querySelector('#quote-rows2'),visible=rows.filter(r=>!filter||r.name.toLocaleLowerCase().includes(filter.toLocaleLowerCase()));
   body.innerHTML=visible.map(r=>{const i=rows.indexOf(r),off=locked?' disabled':'';return `<tr class="${r.selected?'is-selected':''}"><td>${check('',r.selected,locked).replace('type="checkbox"',`type="checkbox" data-quote-check2="${i}" aria-label="${h(r.name)} 선택"`)}</td><td>${h(r.name)}</td><td><input class="work-input" type="text" data-quote-field2="${i}:scope" value="${h(r.scope)}" placeholder="대상 / 적용 범위 입력" aria-label="${h(r.name)} 대상 / 적용 범위"${off}></td><td><input class="work-input" type="number" min="0" step="1" data-quote-field2="${i}:quantity" value="${h(r.quantity)}" aria-label="${h(r.name)} 수량"${off}></td><td><input class="work-input" type="number" min="0" step="1" data-quote-field2="${i}:unit_price" value="${h(r.unit_price)}" aria-label="${h(r.name)} 수임료"${off}></td></tr>`;}).join('')||`<tr><td colspan="5">${rows.length?'검색 결과가 없습니다. 검색어를 변경하거나 초기화해 주세요.':'등록된 항목이 없습니다. 상단에서 서비스 항목을 추가해 주세요.'}</td></tr>`;
   body.querySelectorAll('[data-quote-check2]').forEach(input=>input.addEventListener('change',()=>{if(locked)return;const i=Number(input.dataset.quoteCheck2);rows[i].selected=input.checked;if(input.checked&&Number(rows[i].quantity)<=0)rows[i].quantity='1';X.setDirty(true);draw();}));
   body.querySelectorAll('[data-quote-field2]').forEach(input=>input.addEventListener('input',()=>{if(locked)return;const [i,key]=input.dataset.quoteField2.split(':');rows[i][key]=input.value;if(key==='unit_price'&&!Number(rows[i].catalog_id))rows[i].base_price=input.value;X.setDirty(true);paint();}));
   paint();}
  document.querySelector('#quote-all2').addEventListener('change',e=>{if(locked)return;rows.forEach(r=>{r.selected=e.target.checked;if(r.selected&&Number(r.quantity)<=0)r.quantity='1';});X.setDirty(true);draw();});
  document.querySelector('#quote-search2').onclick=()=>{filter=document.querySelector('#quote-service-search').value.trim();draw();};
  document.querySelector('#quote-service-search').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();document.querySelector('#quote-search2').click();}});
  document.querySelector('#quote-reset2').onclick=()=>{document.querySelector('#quote-service-search').value='';filter='';draw();document.querySelector('#quote-service-search').focus();};
  document.querySelector('#quote-add2').onclick=async()=>{if(locked)return;const name=document.querySelector('#quote-custom2');if(!name.value.trim()){await alert2('기타 항목 추가','추가할 서비스 항목 이름을 입력해 주세요.');name.focus();return;}rows.push({catalog_id:0,base_price:'0',name:name.value.trim(),scope:'',quantity:'1',unit_price:'0',selected:true});name.value='';X.setDirty(true);draw();document.querySelector('#quote-rows2 tr:last-child input')?.focus();};
  document.querySelector('#quote-delete2').onclick=async()=>{if(locked)return;const count=rows.filter(r=>r.selected).length;if(!count){await alert2('선택 항목 삭제','삭제할 항목을 먼저 선택해 주세요.');return;}if(!await confirm2('선택 항목 삭제',`견적에 선택한 ${count}개 항목을 목록에서 삭제할까요?`,'삭제'))return;rows=rows.filter(r=>!r.selected);X.setDirty(true);draw();await alert2('선택 항목 삭제','선택한 항목을 목록에서 뺐습니다. 임시저장하거나 고객에게 전송해야 반영됩니다.');};
  document.querySelector('#office-quote-side2').addEventListener('submit',e=>e.preventDefault());document.querySelector('#quote-deposit2').addEventListener('input',()=>{document.querySelector('#quote-half2').checked=false;X.setDirty(true);});document.querySelector('#quote-half2').addEventListener('change',()=>{const input=document.querySelector('#quote-deposit2');if(!document.querySelector('#quote-half2').checked)input.value='';X.setDirty(true);paint();});
  async function persist(send){const picked=rows.filter(r=>r.selected);if(!picked.some(r=>Number(r.quantity)>0))throw new Error('수량이 있는 견적 항목을 선택해 주세요.');if(picked.some(r=>whole(r.quantity)===null||Number(r.quantity)<=0||whole(r.unit_price)===null))throw new Error('선택한 항목의 수량과 수임료를 0 이상의 정수로 입력해 주세요.');if(adjusting){const reason=root.querySelector('#adjust-reason2').value.trim();if(!reason)throw new Error('조정 사유를 입력해 주세요.');const result=await api('balance_quote_issue',{case_id:B.case_id,previous_id:q.adjustment?.id||0,items:picked,reason});return result.mailed?'조정 견적서를 고객에게 발송했습니다.':'조정 견적서를 발행했습니다. '+result.mail_error;}const deposit=whole(document.querySelector('#quote-deposit2').value),agreement=q?.agreement||'';if(deposit===null)throw new Error('계약금은 0 이상의 정수로 입력해 주세요.');const payload={case_id:B.case_id,items:picked.map(r=>({name:r.name,scope:r.scope,quantity:whole(r.quantity),unit_price:whole(r.unit_price),catalog_id:r.catalog_id||0,base_price:r.base_price??r.unit_price})),vat_rate:Number(q?.vat_rate??10)===0?'0':'10',deposit,agreement};if(q)payload.revision=q.revision;
   if(revising){
    const result=await api('quote_save',{...payload,revise_sent_id:q.id});
    return result.mailed?'수정 견적을 고객에게 발송했습니다.':'수정 견적을 고객 포털에 등록했습니다. '+(result.mail_error||'메일 전송에 실패했습니다.');
   }
   const savedQuote=await api('quote_save',payload);if(!send)return Number(q?.sent)?'새 견적으로 저장했습니다. 고객에게는 다시 전송한 뒤에 보입니다.':'저장되었습니다.';const sent=await api('quote_send',{case_id:B.case_id,revision:savedQuote.revision});return sent?.mailed?'견적 메일을 보냈습니다.':'견적은 고객 포털에 올렸습니다. '+(sent?.mail_error||'메일 전송에 실패했습니다.');}
  async function run(button,send){button.disabled=true;const title=send?'고객에게 전송':'임시저장';try{const text=await persist(send);await fresh();await alert2(title,text);}catch(err){button.disabled=false;await alert2(title,err.message||'처리하지 못했습니다.');}}
  async function composeQuoteEmail(button,forceResend=false){
   button.disabled=true;
   try{
    const picked=rows.filter(r=>r.selected);
    if(picked.some(r=>whole(r.quantity)===null||Number(r.quantity)<=0||whole(r.unit_price)===null))throw Error('선택한 항목의 수량과 수임료를 확인해 주세요.');
    const deposit=whole(document.querySelector('#quote-deposit2').value);
    if(deposit===null)throw Error('계약금은 0 이상의 정수로 입력해 주세요.');
    const quote={items:picked.map(r=>({...r,quantity:Number(r.quantity),unit_price:Number(r.unit_price)})),vat_rate:Number(q?.vat_rate??10),deposit:Number(deposit),agreement:q?.agreement||'',revision:q?.revision,id:q?.id};
    await openQuoteEmailComposer({api,caseId:B.case_id,quote,mode:forceResend||locked&&Number(q?.sent)?'resend':revising?'revise':'new',signal:B.signal,confirmDiscard:confirm2,onSent:async()=>{await fresh();await alert2('견적 이메일','견적 이메일을 로컬 메일함에 기록했습니다. 실제 이메일은 발송되지 않습니다.');}});
   }catch(e){await alert2('이메일 작성',e.message);}finally{button.disabled=false;}
  }
  document.querySelector('#quote-draft2').onclick=e=>run(e.currentTarget,false);document.querySelector('#quote-send2').onclick=e=>adjusting?run(e.currentTarget,true):composeQuoteEmail(e.currentTarget);
  if(!adjusting&&!finalQuote&&X.context.case.stage!=='COMPLETED'){
   const open=document.createElement('button');open.type='button';open.id='quote-email-open2';open.className='process-btn process-btn-secondary';open.style.width='100%';open.style.marginTop='16px';open.textContent='이메일 작성 · 미리보기';open.onclick=()=>composeQuoteEmail(open);document.querySelector('#office-quote-side2').append(open);
  }
  if(admin)bindResult('office-bank2','납부 안내',async v=>{if(!String(v.bank||'').trim()||!String(v.account||'').trim()||!String(v.holder||'').trim())throw new Error('은행, 계좌번호, 예금주를 모두 입력해 주세요. 기본 계좌는 설정 → 운영 설정에서 저장합니다.');await api('settings_save',{years:settings.years,upload_mb:settings.upload_mb,bank:{bank:v.bank,account:v.account,holder:v.holder}});return '납부 계좌 안내를 반영했습니다.';});
  if(receipt)bindResult('office-receipt2','증빙 요청 처리',async v=>{await api('receipt_save',{...v,case_id:B.case_id,revision:receipt.revision,mode:'confirm'});return '증빙 요청을 처리했습니다.';});
  async function confirmPayment(installment,request,v){const amount=whole(v.amount);if(amount===null||amount==='0')throw new Error('실제 입금액을 확인해 주세요.');const today=new Date(),p=n=>String(n).padStart(2,'0'),body={case_id:B.case_id,installment,amount,status:'CONFIRMED',payer:request?.payer||B.actor.name,paid_date:request?.paid_date||`${today.getFullYear()}-${p(today.getMonth()+1)}-${p(today.getDate())}`};if(request){body.id=request.id;body.revision=request.revision;}await api('payment_save',body);return (installment==='BALANCE'?'잔금':'계약금')+' 입금을 확인했습니다.';}
  bindResult('office-deposit2','계약금 입금 확인',v=>confirmPayment('DEPOSIT',depositRequest,v));
  bindResult('office-balance2','잔금 입금 확인',v=>confirmPayment('BALANCE',balanceRequest,v));
  const resend=document.querySelector('#quote-resend2');if(resend)resend.onclick=()=>composeQuoteEmail(resend,true);
  const showFinalComparison=finalQuote&&!adjusting;
  if(showFinalComparison){
   const layout=root.querySelector('.work-quote-layout');
   layout.style.gridTemplateColumns='minmax(0,1fr)';
   layout.querySelector('.work-quote-sidebar').remove();
   const editor=layout.querySelector('.work-quote-editor');
   editor.querySelector('.work-quote-toolbar').remove();
   editor.querySelector('#office-quote2').outerHTML=`<div class="office-balance-scroll" tabindex="0" role="region" aria-label="최종 조정 견적서 비교"><table>${balanceComparisonTable(q,h,money)}</table></div>
    <dl class="work-quote-summary"><div><dt>최종 견적 금액</dt><dd>${money(finalQuote.total)}원</dd></div><div><dt>기납부액</dt><dd>${money(receivedTotal)}원</dd></div><div><dt>${difference<0?'초과 납부액':'납부할 잔금'}</dt><dd>${money(Math.abs(difference))}원</dd></div></dl>`;
  }
  draw();return true;
 }
 return false;
},async home({B,context,root,route,h,label,api}){
 const source=new DOMParser().parseFromString(B.office_source,'text/html'),overview=source.querySelector('.detail-overview'),tasks=source.querySelector('.detail-tasks-figma');if(!overview||!tasks)return;
 const c=context.case,cases=(await api('cases')).filter(x=>String(x.customer_id)===String(c.customer_id)),yearNow=new Date().getFullYear(),hasNow=cases.some(x=>Number(x.business_year)===yearNow);
 document.querySelector('#p2-context').innerHTML=`<section class="app-panel case-context case-toolbar"><div class="case-toolbar-fields"><strong>고객별 케이스</strong><select class="admin-select" id="office-year-switch2" aria-label="업무연도">${cases.map(x=>`<option value="${h(x.id)}"${String(x.id)===String(c.id)?' selected':''}>${h(x.business_year)}년 / ${h(x.name)} / ${h(label(x.kind))}</option>`).join('')}${hasNow?'':`<option value="new">${yearNow}년 · 케이스 없음</option>`}</select></div><div class="case-toolbar-actions">${canAdjustBalanceQuote2(context)?`<a class="process-btn process-btn-primary" href="${route('quote',c.id,{mode:'adjustment'})}">조정 견적서 수정</a>`:''}<a class="process-btn process-btn-secondary" href="${officeCaseList2(c.customer_id)}">케이스 목록 / 개설</a><a class="process-btn process-btn-secondary" href="/sub/portal/app/dashboard.php?case_id=${encodeURIComponent(c.id)}&preview=1" target="_blank" rel="noopener noreferrer">고객 화면 보기</a></div></section>`;document.querySelector('#office-year-switch2').onchange=e=>{const id=e.target.value;location.href=id==='new'?officeCaseList2(c.customer_id)+'&year='+yearNow:officeCaseDetail2(id);};overview.querySelector('#customer-name').textContent=c.customer_name;overview.querySelector('#customer-state').textContent=c.stage==='COMPLETED'?'완료':'진행 중';overview.querySelector('#customer-code').textContent=c.customer_code||'';
 overview.querySelector('#customer-email').textContent=c.customer_email||'';
 overview.querySelector('#customer-phone').textContent=c.customer_phone||'';
 overview.querySelector('[data-open=info],.detail-summary details').outerHTML=`<details><summary class="process-btn process-btn-secondary">고객 정보 보기</summary><p class="app-section-desc">담당자 ${h(c.staff_name||'미배정')}<br>케이스 ${h(c.name)} · ${h(c.business_year)}년 · ${h(label(c.kind))}</p>${B.actor.role==='ADMIN'?`<a class="return-download-btn" href="${route('account',0,{user_id:c.customer_id})}">계정 수정</a>`:''}</details>`;
 overview.querySelector('.detail-meta')?.remove();overview.querySelector('[data-open=history],.detail-progress-actions a').outerHTML=`<a class="return-download-btn" href="${route('history')}">진행 기록 보기</a>`;
 const stages=['견적 확인 및 계약금 납부','워크시트 작성','자료 업로드','담당자 검토 및 신고서 작성','신고서 확인','서명 진행','잔금 납부','신고서 제출 중','신고 완료'];
 const current=({QUOTE:0,DEPOSIT:0,WORKBOOK:1,DOCUMENTS:2,REVIEW:3,PREPARATION:3,RETURN_CHECK:4,SIGNATURE:5,BALANCE:6,FILING:7,COMPLETED:8})[c.stage]??0;
 overview.querySelector('#current-stage').textContent=`Step ${current+1} · ${stages[current]}`;overview.querySelector('#detail-steps').innerHTML=stages.map((s,i)=>`<li class="${i<current?'is-done':i===current?'is-current':''}"><span class="detail-step-node">${i<current?'<img src="/sub/portal/images/app/icon-check.svg" alt="완료">':i+1}</span><span class="detail-step-name">${h(s)}</span></li>`).join('');
 const views={quote:'quote',workbook:'workbook',documents:'files',uploads:'files',returns:'sign',sign:'sign',final:'filing',message:'dashboard'};
  tasks.querySelectorAll('[data-work]').forEach(a=>{const work=a.dataset.work,extra=work==='uploads'?{panel:'uploads'}:work==='documents'?{panel:'documents'}:work==='returns'?{panel:'returns'}:work==='sign'?{panel:'sign'}:{};a.href=work==='workbook'?route('work'):route(views[work],B.case_id,extra)+(work==='message'?'#office-notes2':'');});root.children[0].replaceWith(overview);root.children[1].replaceWith(tasks);const notesBox=root.querySelector('#office-notes2')?.closest('section');if(notesBox)root.append(notesBox);
},async documents({B,context,root,api,h,notice,fresh}){
 const catalog=await api('catalog'),key=name=>String(name||'').trim().toLocaleLowerCase(),master=catalog.documents.filter(d=>!d.hidden).map(d=>d.name).filter(Boolean),masterKeys=new Set(master.map(key));
 const plan=context.case.document_plan&&typeof context.case.document_plan==='object'?context.case.document_plan:{items:[],excluded:[]},excluded=new Set((plan.excluded||[]).map(key)),published=new Set(context.checklist.map(c=>key(c.label)));
 let docs=Array.isArray(plan.items)&&plan.items.length?plan.items.map(d=>({name:String(d.name||''),selected:!!d.selected||published.has(key(d.name))})).filter(d=>d.name):master.map(name=>({name,selected:published.has(key(name))}));
 context.checklist.forEach(c=>{if(!docs.some(d=>key(d.name)===key(c.label)))docs.push({name:c.label,selected:true});});
 master.forEach(name=>{if(!docs.some(d=>key(d.name)===key(name))&&!excluded.has(key(name)))docs.push({name,selected:false});});
 const draw=()=>{const rows=docs.length?docs.map((d,i)=>`<tr><td><label class="work-check"><input class="process-proof-check-input" type="checkbox" ${d.selected?'checked':''} aria-label="${h(d.name)} 필요 서류"><span class="process-proof-check-box" aria-hidden="true"></span></label></td><td><span class="${masterKeys.has(key(d.name))?'work-doc-common-name':''}">${h(d.name)}</span>${masterKeys.has(key(d.name))?'<span class="work-doc-common-badge">공통</span>':''}</td><td><button type="button" class="work-compact-button" data-doc-remove2="${i}" aria-label="${h(d.name)} 삭제">삭제</button></td></tr>`).join(''):'<tr><td colspan="3">등록된 필요 서류가 없습니다.</td></tr>';
  root.innerHTML=`<section class="app-panel work-section work-documents"><h3>필요 서류 지정</h3><p class="app-section-desc">고객에게 요청할 서류를 선택한 후 ‘구비서류 안내 반영’을 눌러 주세요.</p><div class="work-scroll-wrap"><div class="work-scroll" tabindex="0" role="region" aria-label="선택 · 문서명 · 관리 표"><table class="work-table files"><thead><tr><th scope="col">선택</th><th scope="col">문서명</th><th scope="col">관리</th></tr></thead><tbody>${rows}</tbody></table></div></div><div class="work-inline"><input class="work-input" id="doc-name2" aria-label="추가 문서명" placeholder="목록에 없는 문서명"><button type="button" class="work-compact-button" id="doc-add2">문서 추가</button></div><button type="button" class="process-btn process-btn-primary" id="docs-apply2">구비서류 안내 반영</button></section>`;
  root.querySelectorAll('tbody input[type=checkbox]').forEach((input,i)=>input.onchange=()=>{docs[i].selected=input.checked;});
  root.querySelectorAll('[data-doc-remove2]').forEach(b=>b.onclick=()=>{const d=docs[Number(b.dataset.docRemove2)];if(!window.confirm(`필요 서류 목록에서 ‘${d.name}’을 삭제하시겠습니까?`))return;if(masterKeys.has(key(d.name)))excluded.add(key(d.name));docs.splice(Number(b.dataset.docRemove2),1);draw();});
  root.querySelector('#doc-add2').onclick=()=>{const input=root.querySelector('#doc-name2'),name=input.value.trim();if(!name){notice('문서명을 입력해 주세요.');return;}if(docs.some(d=>key(d.name)===key(name))){notice('이미 등록된 문서입니다.');return;}excluded.delete(key(name));docs.push({name,selected:true});input.value='';draw();};
  root.querySelector('#docs-apply2').onclick=async()=>{const button=root.querySelector('#docs-apply2');button.disabled=true;try{await api('checklist_apply',{case_id:B.case_id,items:docs.map(d=>({name:d.name,selected:!!d.selected}))});await fresh();await notice('구비서류 안내를 반영했습니다.',true);}catch(e){notice(e.message);button.disabled=false;}};
 };draw();
}};
