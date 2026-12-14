export function mountPortalMessages(host,{B,api,h,notes,office=false,badge=null}) {
 const stages={QUOTE:'견적 확인',DEPOSIT:'계약금 납부',WORKBOOK:'워크시트 작성',DOCUMENTS:'자료 업로드',REVIEW:'담당자 검토',PREPARATION:'신고서 작성',RETURN_CHECK:'신고서 확인',SIGNATURE:'서명 진행',BALANCE:'잔금 납부',FILING:'신고서 제출 중',COMPLETED:'신고 완료'};
 const inboxKey='portal2-message-seen:'+B.actor.id+':'+B.case_id;
 host.classList.add('portal-thread');
 host.innerHTML=`<div class="thread-tools"></div><div class="thread-list" aria-label="메시지 내역"></div>
 ${B.preview?'':`<form id="note-customer2"><label>메시지 작성<textarea name="body" rows="2" maxlength="10000" required></textarea></label><button class="process-btn process-btn-primary" type="submit">메시지 보내기</button></form>`}
 <p role="status" class="thread-status"></p>`;
 const tools=host.querySelector('.thread-tools'),list=host.querySelector('.thread-list'),form=host.querySelector('form'),status=host.querySelector('[role=status]');
 if(!badge){badge=document.createElement('span');badge.className='app-notice-badge';tools.append(badge);}
 else {badge.replaceWith(tools);tools.append(badge);}
 const refresh=document.createElement('button');refresh.type='button';refresh.className='process-btn process-btn-secondary';refresh.textContent='새로고침';tools.append(refresh);
 function draw(rows){
  let seen=0;
  try{seen=Number(localStorage.getItem(inboxKey))||0;}catch{}
  const incoming=rows.filter(n=>office?n.actor_role==='CUSTOMER':n.actor_role!=='CUSTOMER');
  badge.textContent='새 메시지 '+incoming.filter(n=>Number(n.id)>seen).length+'건';
  list.innerHTML=rows.map(n=>`<article class="thread-message ${String(n.actor_id)===String(B.actor.id)?'thread-mine':''}"><header>${n.sent_stage?`<span class="app-badge">${h(stages[n.sent_stage]||n.sent_stage)}</span>`:''}<strong>${h(n.actor_name)} · ${n.actor_role==='CUSTOMER'?'고객':'담당자'}</strong><time>${h(n.created_at)}</time></header><p>${h(n.body)}</p>${office?` <button type="button" data-delete-message="${Number(n.id)}">삭제</button>`:''}</article>`).join('')||'<p>아직 주고받은 메시지가 없습니다.</p>';
  if(!B.preview&&incoming.length)try{localStorage.setItem(inboxKey,String(Math.max(seen,Number(incoming[0].id))));}catch{}
 }
 async function load(){draw(await api('messages',null,{case_id:B.case_id}));}
 let busy=false;
 async function run(fn){
  if(busy)return;busy=true;refresh.disabled=true;if(form)form.querySelector('button').disabled=true;
  try{status.textContent='';await fn();}catch(err){status.textContent=err.message;}finally{busy=false;refresh.disabled=false;if(form)form.querySelector('button').disabled=false;}
 }
 refresh.onclick=()=>run(async()=>{await load();status.textContent='메시지를 새로고침했습니다.';});
 if(form)form.onsubmit=e=>{e.preventDefault();const input=form.elements.body,text=input.value.trim();if(!text){input.focus();return;}run(async()=>{
  await api('note_save',{case_id:B.case_id,visibility:'CUSTOMER',body:text});if(input.value.trim()===text)input.value='';
  await load();status.textContent='메시지를 보냈습니다.';
 });};
 if(office)list.onclick=e=>{const button=e.target.closest('[data-delete-message]');if(button&&confirm('이 메시지를 삭제할까요?'))run(async()=>{await api('note_delete',{case_id:B.case_id,id:Number(button.dataset.deleteMessage)});await load();});};
 draw(notes.filter(n=>n.visibility==='CUSTOMER'));
}
