export const worksheetGuideTitles={personal:'개인정보 기본 안내',travel:'미국 출입국 기본 안내',financial:'금융자산 기본 안내',rental:'임대부동산 기본 안내',business:'사업소득 기본 안내',stocks:'주식·코인 기본 안내',gift_given:'증여 기본 안내',property:'부동산 매매 기본 안내',pfic:'PFIC 기본 안내',statement:'사유서 기본 안내'};
export function worksheetGuideNote(context,key){
 return context.section_guides?.[key]??context.case?.worksheet_guide??'';
}
export function worksheetGuidePreview(context,key,note,h){
 const entries=[['공통 워크시트 안내',context.guide_default],[worksheetGuideTitles[key],context.section_defaults?.[key]],['기타사항',note]];
 return entries.filter(([title,text])=>title&&String(text??'').trim()).map(([title,text])=>
  `<div class="ws-guide-item"><div class="ws-guide-text"><h3>${h(title)}</h3><p>${h(text.trim()).replace(/\r?\n/g,'<br>')}</p></div></div>`).join('');
}
export function sentQuoteReviews(reviews) {
 return reviews.filter(r=>r.target_type==='QUOTE'&&r.status!=='DRAFT').sort((a,b)=>a.id-b.id);
}
export function quoteHistoryPanel(reviews,caseId,api,h,money,label) {
 const panel=document.createElement('section');
 panel.className='app-panel';
 const quotes=sentQuoteReviews(reviews);
 panel.hidden=!quotes.length;
 panel.innerHTML='<h3 class="app-section-title">발송된 견적서</h3>';
 quotes.forEach((review,index)=>{
  const entry=document.createElement('details');
  const status=review.status==='CHANGES_REQUESTED'?'조정 요청':label(review.status);
  entry.innerHTML=`<summary>${index+1}차 견적서 · ${h(status)} · ${h(review.created_at||'')}</summary><div></div>`;
  const body=entry.querySelector('div');
  let loaded=false;
  entry.ontoggle=async()=>{
   if(!entry.open||loaded)return;
   loaded=true;body.textContent='견적서를 불러오는 중입니다.';
   try{
    const {snapshot:q,comment}=await api('review',null,{case_id:caseId,id:review.id});
    body.innerHTML=`<div class="quote-table-wrap"><table class="quote-table"><thead><tr><th>항목</th><th>적용 범위</th><th>수량</th><th>단가</th><th>금액</th></tr></thead><tbody>${q.items.map(i=>`<tr><td>${h(i.name)}</td><td>${h(i.scope)}</td><td>${h(i.quantity)}</td><td>${money(i.unit_price)}원</td><td>${money(i.amount)}원</td></tr>`).join('')}</tbody></table></div>
    <p>공급가액 ${money(q.supply)}원 · 부가세 ${money(q.vat)}원 · 총 견적 ${money(q.total)}원</p>
    <p>계약금 ${money(q.deposit)}원 · 잔금 ${money(Number(q.total)-Number(q.deposit))}원</p><p>${h(q.agreement||'')}</p>
    ${comment?`<p style="white-space:pre-wrap">고객 메모 · ${h(comment)}</p>`:''}`;
   }catch(err){loaded=false;body.textContent=err.message;}
  };
  panel.append(entry);
 });
 return panel;
}

export function pairQuoteItems(initial,final){
 const remaining=final.slice();
 return initial.map(before=>{
  const same=item=>Number(before.catalog_id)||Number(item.catalog_id)
   ? Number(before.catalog_id)===Number(item.catalog_id) : before.name===item.name;
  let index=remaining.findIndex(item=>same(item)&&item.scope===before.scope);
  if(index<0)index=remaining.findIndex(same);
  return [before,index<0?null:remaining.splice(index,1)[0]];
 }).concat(remaining.map(after=>[null,after]));
}
export function balanceComparisonTable(q,h,money){
 const tone=n=>n>0?'quote-increase':n<0?'quote-decrease':'',signed=n=>n>0?`+${money(n)} 증가`:n<0?`-${money(-n)} 감소`:'0';
 const initial=q.items||[],adjusted=q.adjustment,final=adjusted?.items??initial;
 const rows=pairQuoteItems(initial,final).map(([old,item],i)=>{
  const before=Number(old?.amount??0),after=Number(item?.amount??0),delta=after-before;
  return `<tr><td>${i+1}</td><td>${h((item||old).name)}${!item?' (제외)':!old?' (추가)':''}</td><td>${h((item||old).scope)}</td><td>${h(item?.quantity??0)}</td><td>${money((item||old).unit_price)}</td><td class="col-amt">${money(before)}</td><td class="col-amt">${money(after)}</td><td class="col-amt ${tone(delta)}">${signed(delta)}</td></tr>`;
 }).join('');
 const baseVat=Number(q.vat),baseTotal=Number(q.total),finalVat=adjusted&&!adjusted.items?null:Number(adjusted?.vat??q.vat),issuedTotal=Number(adjusted?.total??q.total);
 return `<caption class="blind">최초 견적 및 최종 견적 비교</caption><thead><tr>${['No','서비스 항목','대상 / 적용 범위','수량','수임료','최초 금액','최종 금액','증감액'].map(t=>`<th scope="col">${t}</th>`).join('')}</tr></thead><tbody>${adjusted&&!adjusted.items?'<tr><td colspan="8">항목별 조정 내역 없음</td></tr>':rows}</tbody><tfoot><tr><td colspan="5">부가세 (VAT)</td><td class="col-amt">${money(baseVat)}</td><td class="col-amt">${finalVat===null?'—':money(finalVat)}</td><td class="${finalVat===null?'':tone(finalVat-baseVat)}">${finalVat===null?'—':signed(finalVat-baseVat)}</td></tr><tr><td colspan="5">총 견적금액</td><td class="col-amt">${money(baseTotal)}</td><td class="col-amt">${money(issuedTotal)}</td><td class="${tone(issuedTotal-baseTotal)}">${signed(issuedTotal-baseTotal)}</td></tr></tfoot>`;
}
