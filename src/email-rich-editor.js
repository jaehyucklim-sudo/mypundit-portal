import {Editor,StarterKit,TextStyleKit,TextAlign,TableKit,Image} from './vendor/email-editor.js';
import {escapeRich as h,plainToRich,sanitizeRich,richToText,safeRichLink,richKeys} from './email-rich-content.js';

const forms=new WeakMap();
function stylesheet(){if(document.getElementById('email-rich-style'))return;const link=document.createElement('link');link.id='email-rich-style';link.rel='stylesheet';link.href='/src/email-rich-editor.css';document.head.append(link);}
const button=(id,label,visual=label)=>`<button type="button" data-command="${id}" title="${label}" aria-label="${label}">${visual}</button>`;
const options=values=>values.map(([v,t])=>`<option value="${h(v)}">${h(t)}</option>`).join('');

function promptFields(title,fields,submit='삽입'){
 const dialog=document.createElement('dialog');dialog.className='re-prompt';dialog.setAttribute('aria-label',title);
 dialog.innerHTML=`<form><h2>${h(title)}</h2>${fields.map(f=>`<label>${h(f.label)}<input name="${h(f.key)}" type="${f.type||'text'}" value="${h(f.value??'')}" ${f.min?'min="'+f.min+'"':''} ${f.max?'max="'+f.max+'"':''} ${f.required?'required':''}></label>`).join('')}<p class="re-message" role="alert" hidden></p><footer><button type="button">취소</button><button type="submit" class="re-primary">${h(submit)}</button></footer></form>`;
 document.body.append(dialog);dialog.showModal();dialog.querySelector('input')?.focus();
 return new Promise(resolve=>{const finish=value=>{dialog.close();dialog.remove();resolve(value);};dialog.querySelector('button[type=button]').onclick=()=>finish(null);dialog.oncancel=e=>{e.preventDefault();e.stopPropagation();finish(null);};dialog.querySelector('form').onsubmit=e=>{e.preventDefault();if(dialog.querySelector('form').reportValidity())finish(Object.fromEntries(new FormData(e.target)));};});
}
async function imageData(file){
 if(!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type))throw Error('PNG, JPG, WebP, GIF 사진을 선택해 주세요.');
 if(file.size>5*1024*1024)throw Error('사진은 5MB 이하로 선택해 주세요.');
 const source=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('사진을 읽지 못했습니다. 다시 선택해 주세요.'));r.readAsDataURL(file);});
 const image=await new Promise((resolve,reject)=>{const img=new window.Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('손상된 사진입니다. 다른 파일을 선택해 주세요.'));img.src=source;});
 if(image.naturalWidth*image.naturalHeight>24000000)throw Error('사진 해상도가 너무 큽니다. 크기를 줄여 다시 선택해 주세요.');
 if(source.length<=700000&&image.naturalWidth<=1200)return {src:source,width:Math.min(600,image.naturalWidth)};
 if(file.type==='image/gif')throw Error('움직이는 GIF는 500KB 이하, 가로 1200px 이하로 선택해 주세요.');
 const canvas=document.createElement('canvas');let width=Math.min(1200,image.naturalWidth),result='';
 for(let i=0;i<5;i++){canvas.width=width;canvas.height=Math.round(width*image.naturalHeight/image.naturalWidth);canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);result=canvas.toDataURL(file.type==='image/png'?'image/png':'image/jpeg',.85);if(result.length<=700000)return {src:result,width:Math.min(600,width)};width=Math.round(width*.7);}
 throw Error('사진 용량을 줄이지 못했습니다. 더 작은 사진을 선택해 주세요.');
}

export function mountEmailEditors(form,value={},{append=false}={}){
 stylesheet();if(!append)destroyEmailEditors(form);const instances=append?(forms.get(form)||[]):[];forms.set(form,instances);
 for(const area of form.querySelectorAll('textarea[name]')){
  if(!richKeys.includes(area.name)||instances.some(item=>item.area===area))continue;
  const name=area.name,label=area.getAttribute('aria-label')||name,required=area.required;
  let initial=value.rich?.[name],touched=false,silent=false,expanded=null,readonly=false;
  // Keep the backing control in the form. The editor can move to a larger dialog.
  area.hidden=true;area.required=false;area.setAttribute('aria-hidden','true');
  const box=document.createElement('div');box.className='re-box';box.setAttribute('role','group');box.setAttribute('aria-label',label+' 편집기');
  const field=area.parentElement;if(field.tagName==='LABEL'){const replacement=document.createElement('div');replacement.className=field.className;field.replaceWith(replacement);replacement.append(...field.childNodes);}
  area.after(box);
  box.innerHTML=`<div class="re-toolbar" role="toolbar" aria-label="${h(label)} 서식"><div class="re-tools"><select data-style="font" aria-label="글꼴">${options([['Pretendard','Pretendard'],['Arial','Arial'],['Georgia','Georgia'],['Malgun Gothic','맑은 고딕']])}</select><select data-style="size" aria-label="글자 크기">${options([['','기본 크기'],...['12','14','16','18','20','24','28','32','40','48'].map(n=>[n+'px',n+'px'])])}</select>${button('expand','크게 편집','확대 ↗')}</div><div class="re-tools">${button('bold','굵게 (Ctrl+B)','<b>B</b>')}${button('italic','기울임 (Ctrl+I)','<i>I</i>')}${button('underline','밑줄 (Ctrl+U)','<u>U</u>')}${button('strike','취소선','<s>S</s>')}<label class="re-color" title="글자색">A<input type="color" data-color="text" aria-label="글자색" value="#172033"></label><label class="re-color re-highlight" title="하이라이트">가<input type="color" data-color="background" aria-label="하이라이트" value="#fff2a8"></label>${button('clear','서식 지우기','Tx')}${button('undo','실행 취소 (Ctrl+Z)','↶')}${button('redo','다시 실행 (Ctrl+Shift+Z)','↷')}</div><div class="re-tools"><select data-style="block" aria-label="문단 스타일">${options([['p','본문'],['h2','제목 2'],['h3','제목 3'],['quote','인용문']])}</select><select data-style="align" aria-label="문단 정렬">${options([['left','왼쪽 정렬'],['center','가운데 정렬'],['right','오른쪽 정렬'],['justify','양쪽 정렬']])}</select>${button('bullet','글머리 기호','• 목록')}${button('ordered','번호 목록','1. 목록')}${button('link','링크 삽입·수정','링크')}${button('unlink','링크 제거','링크 해제')}${button('image','사진 삽입','사진')}${button('table','표 삽입','표')}<select data-table aria-label="표 편집"><option value="">표 편집</option>${options([['addRowAfter','아래 행 추가'],['addColumnAfter','오른쪽 열 추가'],['deleteRow','행 삭제'],['deleteColumn','열 삭제'],['mergeCells','셀 병합'],['splitCell','셀 나누기'],['toggleHeaderRow','머리글 행'],['deleteTable','표 삭제']])}</select>${button('imageEdit','선택한 사진 설정','사진 설정')}</div></div><div class="re-content"></div><div class="re-foot"><span>사진·표 붙여넣기 가능 · 사진 최대 5MB</span><span data-count></span></div><p class="re-message" role="alert" hidden></p><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden data-file>`;
  const message=text=>{const el=box.querySelector('.re-message');el.textContent=text;el.hidden=!text;};
  const emit=()=>area.dispatchEvent(new Event('input',{bubbles:true}));
  const count=()=>box.querySelector('[data-count]').textContent=area.value.length.toLocaleString()+' / '+area.maxLength.toLocaleString();
  const sync=()=>{if(silent)return;touched=true;area.value=richToText(editor.getHTML());message(area.value.length>area.maxLength?'문구가 너무 깁니다. 내용을 줄여 주세요.':'');count();emit();};
  async function insertFiles(files){try{message('');for(const file of files){const data=await imageData(file);if(editor.isDestroyed)return;const total=editor.getHTML().length+data.src.length;if(total>2500000)throw Error('사진 용량이 너무 큽니다. 사진 개수를 줄여 주세요.');editor.chain().focus().setImage({...data,alt:file.name.replace(/\.[^.]+$/,'')}).run();}}catch(e){message(e.message);}}
  const editor=new Editor({element:box.querySelector('.re-content'),content:initial!==undefined?sanitizeRich(initial):plainToRich(area.value),extensions:[StarterKit.configure({codeBlock:false,code:false,heading:{levels:[2,3]},link:{openOnClick:false,autolink:false,defaultProtocol:'https',protocols:['https','http','mailto','tel']}}),TextStyleKit,TextAlign.configure({types:['heading','paragraph']}),TableKit.configure({table:{resizable:false}}),Image.configure({allowBase64:true})],editorProps:{attributes:{role:'textbox','aria-label':label,'aria-multiline':'true','aria-required':String(required),spellcheck:'true'},transformPastedHTML:html=>sanitizeRich(html),handlePaste:(view,event)=>{const files=[...event.clipboardData.files];if(files.length){event.preventDefault();void insertFiles(files);return true;}return false;},handleDrop:(view,event)=>{const files=[...(event.dataTransfer?.files||[])];if(files.length){event.preventDefault();void insertFiles(files);return true;}return false;}},onUpdate:sync,onSelectionUpdate:()=>update(),onTransaction:()=>queueMicrotask(()=>{if(!editor.isDestroyed)update();})});
  function update(){
   if(editor.isDestroyed)return;const active={bold:'bold',italic:'italic',underline:'underline',strike:'strike',bullet:'bulletList',ordered:'orderedList'};
   for(const [id,mark] of Object.entries(active))box.querySelector(`[data-command=${id}]`).setAttribute('aria-pressed',String(editor.isActive(mark)));
   box.querySelectorAll('button,select,input').forEach(el=>el.disabled=readonly);
   box.querySelector('[data-command=undo]').disabled=readonly||!editor.can().undo();box.querySelector('[data-command=redo]').disabled=readonly||!editor.can().redo();
   box.querySelector('[data-command=unlink]').disabled=readonly||!editor.isActive('link');box.querySelector('[data-table]').disabled=readonly||!editor.isActive('table');box.querySelector('[data-command=imageEdit]').disabled=readonly||!editor.isActive('image');
   for(const option of box.querySelector('[data-table]').options)if(option.value)option.disabled=readonly||!editor.can()[option.value]();
   const attributes=editor.getAttributes('textStyle');box.querySelector('[data-style=font]').value=attributes.fontFamily||'Pretendard';box.querySelector('[data-style=size]').value=attributes.fontSize||'';
   box.querySelector('.re-color').style.borderBottomColor=attributes.color||'#172033';box.querySelector('.re-highlight').style.backgroundColor=attributes.backgroundColor||'#fff2a8';
   box.querySelector('[data-style=block]').value=editor.isActive('heading',{level:2})?'h2':editor.isActive('heading',{level:3})?'h3':editor.isActive('blockquote')?'quote':'p';
   box.querySelector('[data-style=align]').value=editor.getAttributes(editor.isActive('heading')?'heading':'paragraph').textAlign||'left';
  }
  const commands={bold:c=>c.toggleBold(),italic:c=>c.toggleItalic(),underline:c=>c.toggleUnderline(),strike:c=>c.toggleStrike(),bullet:c=>c.toggleBulletList(),ordered:c=>c.toggleOrderedList(),undo:c=>c.undo(),redo:c=>c.redo(),clear:c=>c.unsetAllMarks().clearNodes().unsetTextAlign(),unlink:c=>c.extendMarkRange('link').unsetLink()};
  box.querySelector('.re-toolbar').onmousedown=e=>{if(e.target.closest('button'))e.preventDefault();};
  box.querySelectorAll('[data-command]').forEach(b=>b.onclick=async()=>{
   if(readonly)return;const id=b.dataset.command;message('');
   if(commands[id]){commands[id](editor.chain().focus()).run();return;}
   if(id==='image'){box.querySelector('[data-file]').click();return;}
   if(id==='expand'){
    const placeholder=document.createComment('email editor');box.before(placeholder);expanded=document.createElement('dialog');expanded.className='re-expanded';expanded.setAttribute('aria-label',label+' 크게 편집');expanded.innerHTML=`<header><h2>${h(label)}</h2><button type="button" aria-label="편집창 닫기">×</button></header><div class="re-expanded-body"></div><footer><span>편집한 내용은 작성창에 바로 반영됩니다.</span><button type="button" class="re-primary">편집 완료</button></footer>`;document.body.append(expanded);expanded.querySelector('.re-expanded-body').append(box);b.hidden=true;
    const close=()=>{const old=expanded;expanded=null;placeholder.replaceWith(box);b.hidden=false;old.close();old.remove();b.focus();};expanded.querySelectorAll('header button,footer button').forEach(button=>button.onclick=close);expanded.oncancel=e=>{e.preventDefault();e.stopPropagation();close();};expanded.showModal();editor.commands.focus();return;
   }
   const selection={from:editor.state.selection.from,to:editor.state.selection.to};
   if(id==='table'){const fields=await promptFields('표 삽입',[{key:'rows',label:'행 수',type:'number',value:3,min:1,max:20,required:true},{key:'cols',label:'열 수',type:'number',value:2,min:1,max:8,required:true}]);if(fields&&!editor.isDestroyed)editor.chain().focus().setTextSelection(selection).insertTable({rows:+fields.rows,cols:+fields.cols,withHeaderRow:true}).run();}
   if(id==='link'){const fields=await promptFields('링크 삽입·수정',[{key:'url',label:'링크 주소 (https://, mailto:, tel:)',value:editor.getAttributes('link').href||'https://',required:true}],'적용');if(fields&&!editor.isDestroyed){const href=safeRichLink(fields.url.trim());if(!href){message('http://, https://, mailto: 또는 tel: 링크를 입력해 주세요.');editor.commands.focus();return;}const chain=editor.chain().focus().setTextSelection(selection);if(selection.from===selection.to&&!editor.isActive('link'))chain.insertContent({type:'text',text:href,marks:[{type:'link',attrs:{href}}]}).run();else chain.extendMarkRange('link').setLink({href}).run();}}
   if(id==='imageEdit'){const attributes=editor.getAttributes('image');const fields=await promptFields('사진 설정',[{key:'alt',label:'사진 설명',value:attributes.alt},{key:'width',label:'표시 너비 (px)',type:'number',value:attributes.width||600,min:40,max:1200,required:true}],'적용');if(fields&&!editor.isDestroyed)editor.chain().focus().updateAttributes('image',{alt:fields.alt,width:+fields.width}).run();}
  });
  box.querySelector('[data-file]').onchange=e=>{void insertFiles([...e.target.files]);e.target.value='';};
  box.querySelectorAll('[data-style]').forEach(el=>el.onchange=()=>{const value=el.value,c=editor.chain().focus();if(el.dataset.style==='font')c.setFontFamily(value).run();if(el.dataset.style==='size')(value?c.setFontSize(value):c.unsetFontSize()).run();if(el.dataset.style==='align')c.setTextAlign(value).run();if(el.dataset.style==='block'){if(editor.isActive('blockquote'))c.toggleBlockquote();if(value==='quote')c.setParagraph().toggleBlockquote().run();else if(value==='p')c.setParagraph().run();else c.setHeading({level:Number(value.slice(1))}).run();}});
  box.querySelectorAll('[data-color]').forEach(el=>el.oninput=()=>{const c=editor.chain().focus();(el.dataset.color==='text'?c.setColor(el.value):c.setBackgroundColor(el.value)).run();});
  box.querySelector('[data-table]').onchange=e=>{const action=e.target.value;if(action)editor.chain().focus()[action]().run();e.target.value='';};
  instances.push({name,area,editor,read:()=>touched?sanitizeRich(editor.getHTML()):initial,set(value){silent=true;initial=value.rich?.[name];touched=false;area.value=String(value[name]||'');editor.commands.setContent(initial!==undefined?sanitizeRich(initial):plainToRich(area.value),{emitUpdate:false});silent=false;count();message('');update();},editable(value){readonly=!value;editor.setEditable(value,false);update();},valid(){const empty=editor.isEmpty;if(required&&empty||area.value.length>area.maxLength){message(empty?'내용을 입력해 주세요.':'문구가 너무 깁니다. 내용을 줄여 주세요.');editor.commands.focus();box.scrollIntoView({block:'center'});return false;}return true;},destroy(){expanded?.close();expanded?.remove();editor.destroy();box.remove();area.hidden=false;area.required=required;area.removeAttribute('aria-hidden');}});
  count();update();
 }
 return {destroy:()=>destroyEmailEditors(form)};
}
export function readEmailForm(form){
 const result=Object.fromEntries([...form.querySelectorAll('[name]')].map(el=>[el.name,el.value]));const rich={};
 for(const item of forms.get(form)||[]){const html=item.read();if(html!==undefined)rich[item.name]=html;}
 return {...result,...(Object.keys(rich).length?{rich}:{})};
}
export function setEmailForm(form,value){for(const el of form.querySelectorAll('[name]'))if(value[el.name]!==undefined)el.value=value[el.name];for(const item of forms.get(form)||[])item.set(value);}
export function setEmailEditorsReadOnly(form,readonly){for(const item of forms.get(form)||[])item.editable(!readonly);for(const button of form.querySelectorAll('[data-editor-action]'))button.disabled=readonly||button.dataset.disabledWhenIdle==='true';}
export function showEmailEditPane(form){const layout=form.closest('.qe-layout,.qt-editor');if(!layout)return;layout.dataset.pane='edit';layout.parentElement.querySelectorAll('.qe-mobile-tabs button,.qt-editor-tabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pane==='edit')));}
export function validateEmailEditors(form){const items=forms.get(form)||[];if(items.some(item=>item.editor.isEmpty&&item.editor.options.editorProps.attributes['aria-required']==='true'||item.area.value.length>item.area.maxLength))showEmailEditPane(form);return items.every(item=>item.valid());}
export function destroyEmailEditors(form,within){const keep=[];for(const item of forms.get(form)||[]){if(!within||within.contains(item.area))item.destroy();else keep.push(item);}if(within)forms.set(form,keep);else forms.delete(form);}
