const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const PREFIX='mypundit.local.v1.';
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(PREFIX+key))??fallback;}catch{return fallback;}};
const write=(key,value)=>localStorage.setItem(PREFIX+key,JSON.stringify(value));
export function notice(text,title='완료',confirm=false){return new Promise(resolve=>{const d=document.createElement('dialog');d.className='local-dialog';const h=document.createElement('h2');h.textContent=title;const p=document.createElement('p');p.textContent=text;const actions=document.createElement('div');actions.className='process-actions';if(confirm){const cancel=document.createElement('button');cancel.textContent='취소';cancel.onclick=()=>d.close('cancel');actions.append(cancel);}const ok=document.createElement('button');ok.textContent='확인';ok.onclick=()=>d.close('ok');actions.append(ok);d.append(h,p,actions);d.addEventListener('close',()=>{resolve(d.returnValue==='ok');d.remove();},{once:true});document.body.append(d);d.showModal();ok.focus();});}
function controls(root=document){return $$('input:not([type="password"]):not([type="file"]),select,textarea',root);}
function captureFields(root=document){return controls(root).map((e,i)=>({id:e.id,name:e.name,index:i,value:e.value,checked:e.checked}));}
function applyFields(fields,root=document){const all=controls(root);for(const f of fields||[]){const e=all[f.index];if(!e||e.name!==f.name)continue;e.value=f.value;if(['checkbox','radio'].includes(e.type))e.checked=f.checked;}}
function download(name,data,type='text/plain;charset=utf-8'){const a=document.createElement('a');a.href=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
function reindex(root,index){$$('[name]',root).forEach(el=>{el.name=el.name.replace(/^(\d+):\d+:/,'$1:'+index+':').replace(/-\d+$/,'-'+index);});$$('[data-row2]',root).forEach(el=>el.dataset.row2=index);$$('input,textarea',root).forEach(el=>{el.value='';el.checked=false;});$$('select',root).forEach(el=>el.selectedIndex=0);}
export function wirePage({name,query,isAdmin,workbook=false}){
 const pageKey=name+'.'+(query.get('case_id')||'35')+'.'+(query.get('person_id')||'80');
 const editable=$('#portal2-root')||$('#client-root2')||document.body;
 const saved=workbook?null:read('page.'+pageKey,null);if(saved){if(saved.content)editable.innerHTML=saved.content;applyFields(saved.fields);}
 function save(quiet=false){try{write('page.'+pageKey,{content:editable===document.body?null:editable.innerHTML,fields:captureFields(),savedAt:new Date().toISOString()});if(!quiet)notice('로컬에 저장되었습니다.');}catch{notice('브라우저 저장 공간이 부족합니다. 파일 크기를 줄여 주세요.','안내');}}
 const go=(params)=>{const next=new URL(location.href);for(const[k,v]of Object.entries(params))next.searchParams.set(k,v);location.href=next.pathname+next.search;};
 const tabs=(button)=>{const list=button.closest('[role="tablist"]');if(list)$$('[role="tab"]',list).forEach(b=>{b.classList.toggle('is-active',b===button);b.setAttribute('aria-selected',String(b===button));});};
 function filterUsers(){if(document.documentElement.dataset.localUsers)return;const form=$('#office-filter2');if(!form)return;const term=(form.elements.search?.value||'').trim().toLowerCase(),owner=form.elements.owner?.value,stage=form.elements.stage?.value;const rows=$$('tbody tr');let shown=0;for(const row of rows){const text=row.textContent.toLowerCase();const stageLabel=form.elements.stage?.selectedOptions[0]?.textContent;const ownerLabel=form.elements.owner?.selectedOptions[0]?.textContent;const match=(!term||text.includes(term))&&(!stage||stage==='all'||text.includes(stageLabel))&&(!owner||owner==='all'||text.includes(ownerLabel));row.hidden=!match;if(match)shown++;}let empty=$('[data-local-empty]');if(!empty){empty=document.createElement('p');empty.dataset.localEmpty='';empty.className='app-section-desc';$('table')?.after(empty);}empty.textContent=shown?'':'조건에 맞는 고객이 없습니다.';}
 function addRow(button){const travel=$$('.ws-entry-stack');if(travel.length){travel.forEach(stack=>{const c=stack.lastElementChild.cloneNode(true);const n=stack.children.length;reindex(c,n);if(c.tagName==='INPUT'){c.value='';c.setAttribute('aria-label','미국 체류일 수 '+(n+1));c.dataset.days2='0:'+n;}stack.append(c);});return;}const assets=$$('[data-asset-row]');if(assets.length){const last=assets.at(-1),c=last.cloneNode(true);reindex(c,assets.length);c.dataset.assetRow=assets.length;const h=$('.prop-head h3',c);if(h)h.textContent='부동산 '+(assets.length+1);last.after(c);return;}const unit=button.closest('[data-unit2]')?.closest('section,article')||button.closest('.ws-form-panel,.ws-unit2,form,section');let body=unit?.querySelector('tbody')||$('tbody',editable);if(body){const template=body.lastElementChild;if(!template)return;const row=template.cloneNode(true);reindex(row,body.children.length);body.append(row);row.querySelector('input,textarea')?.focus();return;}
 const card=button.closest('.ws-prop-card,.ws-card,.ws-property-card')||$('.ws-prop-card,.ws-card,.ws-property-card');if(card){const c=card.cloneNode(true);reindex(c,card.parentElement.children.length);card.after(c);c.querySelector('input')?.focus();return;}
 const form=$('.ws-fbar-form,.ws-fbar-detail,.ws-form-panel');if(form){controls(form).forEach(e=>{if(!e.readOnly)e.value='';});form.querySelector('input')?.focus();}}
 function renderFiles(){const list=$('#file-list2');if(!list)return;const files=read('files',[]);list.replaceChildren();for(const file of files){const row=document.createElement('div');row.className='local-selected-file';const label=document.createElement('span');label.textContent=file.name;const link=document.createElement('button');link.className='return-download-btn';link.type='button';link.textContent='다운로드';link.onclick=()=>{const bytes=Uint8Array.from(atob(file.data),c=>c.charCodeAt(0));download(file.name,new Blob([bytes],{type:file.type}));};const remove=document.createElement('button');remove.className='return-download-btn';remove.type='button';remove.textContent='삭제';remove.onclick=async()=>{if(await notice('이 로컬 파일을 삭제할까요?','내용 확인',true)){write('files',read('files',[]).filter(f=>f.getAttribute('id')!==file.id));renderFiles();}};row.append(label,link,remove);list.append(row);}const count=$('.upload-file-list-head .count');if(count)count.textContent=files.length+'건';}
 // File lists are hydrated by files.js after the captured source rows are preserved.
 document.addEventListener('click',async e=>{
  const b=e.target.closest('button,a,[role="radio"],[role="tab"]');if(!b||b.disabled)return;
  const text=b.textContent.trim();const act=b.dataset.act2;
  if(workbook&&e.composedPath().some(x=>x?.id==='client-root2'||x?.id==='portal2-root'))return;
  if(b.matches('.client-date-btn2')){e.preventDefault();window.PortalDate2?.open(b.parentElement.querySelector('input'),b);return;}
  if(b.matches('.app-sidebar-toggle')){e.preventDefault();const collapsed=$('.app-layout').classList.toggle('is-sidebar-collapsed');b.setAttribute('aria-expanded',String(!collapsed));b.setAttribute('aria-label',collapsed?'사이드바 펼치기':'사이드바 접기');return;}
  if(b.matches('.app-pill-btn')){e.preventDefault();const open=$('.app-top').classList.toggle('is-pills-open');b.setAttribute('aria-expanded',String(open));return;}
  if(b.matches('[data-client-logout2],#p2-logout')||text==='로그아웃'){e.preventDefault();location.href='/sub/portal/app/index.php';return;}
  if(b.matches('[data-setting2]')){e.preventDefault();tabs(b);$$('[id^="office-setting-"][role="tabpanel"]').forEach(p=>p.hidden=p.id!==b.getAttribute('aria-controls'));return;}
  if(b.matches('[data-kind2]')){e.preventDefault();go({tab:b.dataset.kind2});return;}
  if(b.matches('[data-wb-tab2]')){e.preventDefault();go({section:b.dataset.wbTab2});return;}
  if(b.matches('[data-ws-guide-toggle],.upload-check-collapse,#office-wb-toggle2,[data-ws-fbar-notice-toggle]')){e.preventDefault();const panel=b.closest('section,.ws-fbar-notice');const body=$('.ws-guide-body,.upload-check-grid,#office-workbook-body2,.ws-fbar-notice-body',panel||document);if(body){body.hidden=!body.hidden;b.setAttribute('aria-expanded',String(!body.hidden));const label=$('.ws-guide-collapse-label',b);if(label)label.textContent=body.hidden?'펼치기':'접기';}return;}
  if(b.matches('[data-wb-save2]')){e.preventDefault();save();const nav=$('.ws-nav-item.is-active');nav?.classList.add('is-done');return;}
  if(b.matches('[data-wb-submit2],[data-docs-submit2]')){e.preventDefault();if(await notice('작성한 내용을 로컬에서 제출 완료로 표시할까요?','내용 확인',true)){save(true);write('submitted.'+pageKey,true);await notice('로컬 제출이 완료되었습니다.');if(b.hasAttribute('data-wb-submit2'))location.href='/sub/portal/app/dashboard.php?view=files&case_id=35';else b.disabled=true;}return;}
  if(b.matches('[data-wb-withdraw2]')){e.preventDefault();write('submitted.'+pageKey,false);b.disabled=true;notice('로컬 제출을 회수했습니다.');return;}
  if(!document.documentElement.dataset.localUsers&&b.matches('[data-scope]')){e.preventDefault();$$('[data-scope]').forEach(x=>x.classList.toggle('is-active',x===b));$$('tbody tr').forEach(row=>row.hidden=b.dataset.scope==='mine'||(b.dataset.scope==='complete'&&!row.textContent.includes('완료')));return;}
  if(false&&b.matches('[data-page2]')){e.preventDefault();const rows=$$('tbody tr');rows.forEach(row=>row.hidden=false);notice('현재 복제본에는 원본에서 확인한 고객 목록이 저장되어 있습니다. 검색과 고객 상세 화면을 검토할 수 있습니다.','로컬 데이터 안내');return;}
  if(b.id==='catalog-add2'){e.preventDefault();addRow(b);return;}
  if(b.matches('[data-remove2]')){e.preventDefault();const row=b.closest('tr');row.hidden=true;row.dataset.localHidden='true';return;}
  if(b.id==='catalog-hidden2'){e.preventDefault();$$('[data-local-hidden]').forEach(row=>row.hidden=!row.hidden);return;}
  if(b.id==='office-year-add2'){e.preventDefault();const input=$('#office-years2 input');const year=input?.value||String(new Date().getFullYear()+1);const body=$('#office-years2 tbody');if(body&&!body.textContent.includes(year)){const row=body.lastElementChild.cloneNode(true);row.children[0].textContent=body.children.length+1;row.children[1].textContent=year+'년';const del=$('button',row);if(del)del.dataset.yearDel2=year;body.append(row);input.value='';}return;}
  if(b.matches('[data-year-del2]')){e.preventDefault();b.closest('tr')?.remove();return;}
  if(act==='add'){e.preventDefault();addRow(b);return;}
  if(act==='del-last'){e.preventDefault();const stacks=$$('.ws-entry-stack');if(stacks.length){stacks.forEach(s=>{if(s.children.length>1)s.lastElementChild.remove();});return;}const rows=$$('tbody tr',b.closest('section,.ws-form-panel')||editable);if(rows.length>1)rows.at(-1).remove();return;}
  if(act==='delete-selected'||act==='del-selected'||/선택.*삭제/.test(text)){e.preventDefault();$$('tbody tr').forEach(row=>{if($('input[type="checkbox"]:checked',row))row.remove();});return;}
  if(act==='del'){e.preventDefault();if(await notice('이 항목을 로컬에서 삭제할까요?','내용 확인',true)){const row=b.closest('tr,[data-asset-row],.ws-prop-card,.ws-card');if(row)row.remove();else controls($('.ws-form-panel')||editable).forEach(x=>{if(!x.readOnly)x.value='';});}return;}
  if(act==='pick'){e.preventDefault();const index=Number(b.dataset.row2);if(index<0)return;const old=$('.ws-fbar-account-item.is-active');if(old)write(pageKey+'.account.'+old.dataset.row2,captureFields($('.ws-form-panel')||editable));$$('.ws-fbar-account-item').forEach(x=>{x.classList.toggle('is-active',Number(x.dataset.row2)===index);x.setAttribute('aria-current',String(Number(x.dataset.row2)===index));});const stored=read(pageKey+'.account.'+index,null);if(stored)applyFields(stored,$('.ws-form-panel')||editable);else{const bank=$(`[data-act2="pick"][data-row2="${index}"] .ws-fbar-account-name`)?.textContent;const inp=$('input[name$=":financial_1"]')||$('.ws-form-panel input[type="text"]');if(inp&&bank)inp.value=bank;}return;}
  if(b.matches('[role="tab"]')&&!b.matches('a[href]')){e.preventDefault();tabs(b);const person=b.dataset.person2||b.dataset.person||text;write(pageKey+'.person',captureFields($('.ws-form-panel')||editable));const fields=read(pageKey+'.person.'+person,null);if(fields)applyFields(fields,$('.ws-form-panel')||editable);else if(text==='배우자'){controls($('.ws-form-panel')||editable).forEach(x=>{if(!x.readOnly&&!['checkbox','radio'].includes(x.type))x.value='';});}return;}
  if(b.matches('[role="radio"]')&&!b.matches('input')){e.preventDefault();const group=b.closest('[role="radiogroup"]');if(group)$$('[role="radio"]',group).forEach(x=>{x.classList.toggle('is-checked',x===b);x.setAttribute('aria-checked',String(x===b));});return;}
  if(b.matches('.upload-select-btn,.upload-dropzone')){e.preventDefault();$('#upload2 input[type="file"]')?.click();return;}
  if(act==='dependent-add'){e.preventDefault();const list=$('[role="tablist"][aria-label="작성 대상자"]');if(list){const t=$('[role="tab"]',list).cloneNode(true);t.textContent='부양가족 '+Math.max(1,list.children.length-1);t.classList.remove('is-active');t.setAttribute('aria-selected','false');list.append(t);notice('부양가족 탭을 추가했습니다. 로컬에서 입력 내용을 검토할 수 있습니다.');}return;}
  if(act==='load-account'||act==='import'||act==='copy-address'||act==='copy-bank'){e.preventDefault();notice('확보된 원본의 입력값을 기준으로 로컬에서 수정할 수 있습니다. 실제 고객 데이터 조회는 연결되어 있지 않습니다.','로컬 데이터 안내');return;}
  if(b.matches('[data-addr-search]')){e.preventDefault();notice('로컬 검토본에서는 주소 입력란에 직접 입력해 주세요.','주소 입력');return;}
  if(b.id==='office-wb-reveal2'){e.preventDefault();notice('원본에서 마스킹된 식별정보는 로컬에서도 마스킹을 유지합니다.','식별정보');return;}
  if(b.matches('[data-delete-message]')){e.preventDefault();if(await notice('이 로컬 메시지를 삭제할까요?','내용 확인',true)){b.closest('.portal-message2,.message-item,.thread-message2,article')?.remove();save(true);}return;}
  if(b.tagName==='A'){
   const url=new URL(b.href,location.href);
   if(false&&url.pathname.includes('portal_file2.php')){e.preventDefault();const entries=captureFields().filter(x=>x.name).map(x=>[x.name,x.value]);download('Mypundit-로컬-입력내용.csv','\uFEFF항목,입력값\n'+entries.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\n'),'text/csv;charset=utf-8');return;}
   if(false&&url.pathname.includes('/find-')){e.preventDefault();notice('로컬 검토용 로그인입니다. 관리자: admin / 고객: bomoon1234@gmail.com\n비밀번호는 임의의 값을 입력해도 됩니다.','로그인 안내');return;}
  }
  if(b.type==='submit'||b.closest('form')&&b.getAttribute('type')!=='button')return;
  if(/저장|등록|발송|배정|추가|완료|확인 요청/.test(text)){e.preventDefault();save();return;}
 });
 document.addEventListener('submit',async e=>{const f=e.target;if(f.method==='dialog'||workbook)return;e.preventDefault();
  if(f.getAttribute('id')==='login-form'){const login=f.elements.login?.value||f.elements.email?.value||$('input',f)?.value;location.href=String(login).toLowerCase()==='admin'?'/sub/portal/admin/index.php':'/sub/portal/app/dashboard.php';return;}
  if(f.getAttribute('id')==='office-filter2'){filterUsers();return;}
  if(f.querySelector('input[type="password"]')){notice('로컬 검토본에서 입력을 확인했습니다. 실제 계정 비밀번호는 변경되지 않습니다.');$$('input[type="password"]',f).forEach(x=>x.value='');return;}
  if(f.getAttribute('id')?.startsWith('note-')){const field=$('textarea',f);if(field?.value.trim()){const thread=f.parentElement.querySelector('[data-thread2],.portal-thread2,.message-list2')||f;const item=document.createElement('p');item.className='app-section-desc';item.textContent=field.value;thread.before(item);field.value='';save();}return;}
  save();
 });
 document.addEventListener('change',async e=>{const input=e.target;
  if(input.closest('#office-filter2'))filterUsers();
  if(input.type==='file'&&input.closest('#upload2')){const existing=read('files',[]);for(const f of input.files){if(f.size>3*1024*1024){notice('로컬 저장용 파일은 3MB 이하로 선택해 주세요.','파일 크기');continue;}const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=reject;r.readAsDataURL(f);});existing.push({id:crypto.randomUUID(),name:f.name,type:f.type,data});}try{write('files',existing);renderFiles();notice('파일을 로컬 브라우저에 저장했습니다.');}catch{notice('브라우저 저장 공간이 부족합니다.','안내');}}
  if(input.type==='checkbox'&&input.closest('.ws-none,.ws-none-row,.ws-not-applicable')){const panel=$('.ws-form-panel');if(panel)$$('input:not([type="checkbox"]),select,textarea',panel).forEach(el=>el.disabled=input.checked);}
  if(input.matches('input[data-memo2]')||input.matches('textarea[data-memo2]'))save(true);
 });
 document.addEventListener('input',e=>{if(e.target.closest('#office-filter2'))filterUsers();});
 document.addEventListener('reset',e=>{if(e.target.id==='office-filter2')setTimeout(filterUsers,0);});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('.app-top')?.classList.remove('is-pills-open');$('.app-pill-btn')?.setAttribute('aria-expanded','false');}});
 if(query.get('stage')&&$('#office-filter2 [name="stage"]')){$('#office-filter2 [name="stage"]').value=query.get('stage');filterUsers();}
 if(false&&query.get('case_id')==='27'){$$('.case-context strong').forEach(x=>x.textContent='2026 SDOP · 2026년');}
 if(read('submitted.'+pageKey,false)){$('[data-wb-withdraw2]')?.removeAttribute('disabled');}
}
