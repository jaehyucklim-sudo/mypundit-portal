import sanitize,{Parser} from './vendor/email-sanitizer.js';
import {stepRichKeys} from './email-step-fields.js';

export const notificationRichKeys=['body','highlight','closing',...stepRichKeys,'notice'];
export const richKeys=['consultation',...notificationRichKeys];
export const escapeRich=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const plainToRich=text=>String(text||'').split(/\n\s*\n/).map(p=>'<p>'+escapeRich(p).replaceAll('\n','<br>')+'</p>').join('');
const color=/^(#[a-f0-9]{3,8}|rgba?\([\d\s,.%]+\)|[a-z]{3,20})$/i;
const size=/^(1[0-9]|[2-5][0-9]|60)px$/;
const styles={'*':{'color':[color],'background-color':[color],'font-size':[size],'font-family':[/^(Pretendard|Arial|Georgia|'?Times New Roman'?|'?Malgun Gothic'?)$/i],'font-weight':[/^(bold|normal|400|700)$/],'font-style':[/^(italic|normal)$/],'text-decoration':[/^(underline|line-through|none)$/],'text-align':[/^(left|center|right|justify)$/],'line-height':[/^(1(\.[0-9])?|2(\.0)?)$/]}};
export function safeRichLink(value){try{if(!/^(https?:\/\/|mailto:|tel:)/i.test(value)||/[\s\u0000-\u001f\u007f]/.test(value))return '';const u=new URL(value);return u.username||u.password?'':u.href;}catch{return '';}}
export function safeRichImage(value){
 if(!/^data:image\/(png|jpeg|gif|webp);base64,[a-z\d+/]+={0,2}$/i.test(value||'')||value.length>700000)return '';
 const encoded=value.slice(value.indexOf(',')+1);
 // Match raster signatures, never accept SVG/HTML disguised as an image.
 if(value.startsWith('data:image/png;')&&!encoded.startsWith('iVBORw0KGgo'))return '';
 if(value.startsWith('data:image/jpeg;')&&!encoded.startsWith('/9j/'))return '';
 if(value.startsWith('data:image/gif;')&&!/^R0lGOD[dl]/.test(encoded))return '';
 if(value.startsWith('data:image/webp;')){try{const bytes=atob(encoded.slice(0,24));if(!bytes.startsWith('RIFF')||bytes.slice(8,12)!=='WEBP')return '';}catch{return '';}}
 return value;
}
export function sanitizeRich(html){
 if(String(html).length>2500000)throw Error('사진을 포함한 문구 용량이 너무 큽니다. 사진 크기나 개수를 줄여 주세요.');
 return sanitize(String(html||''),{
  allowedTags:['p','br','strong','b','em','i','u','s','strike','span','a','ul','ol','li','blockquote','h2','h3','hr','table','thead','tbody','tr','th','td','img'],
  allowedAttributes:{'*':['style'],a:['href','target','rel'],img:['src','alt','width'],td:['colspan','rowspan'],th:['colspan','rowspan'],ol:['start']},
  allowedStyles:styles,allowedSchemes:['https','http','mailto','tel'],allowedSchemesByTag:{img:['data']},allowProtocolRelative:false,
  transformTags:{
   a:(tag,a)=>({tagName:tag,attribs:{...a,href:safeRichLink(a.href||''),target:'_blank',rel:'noopener noreferrer'}}),
   img:(tag,a)=>({tagName:tag,attribs:{src:safeRichImage(a.src),alt:String(a.alt||'').slice(0,160),width:String(Math.max(40,Math.min(1200,parseInt(a.width)||600)))}}),
   td:(tag,a)=>({tagName:tag,attribs:{...a,colspan:String(Math.min(12,Math.max(1,parseInt(a.colspan)||1))),rowspan:String(Math.min(50,Math.max(1,parseInt(a.rowspan)||1)))}}),
   th:(tag,a)=>({tagName:tag,attribs:{...a,colspan:String(Math.min(12,Math.max(1,parseInt(a.colspan)||1))),rowspan:String(Math.min(50,Math.max(1,parseInt(a.rowspan)||1)))}})
  },exclusiveFilter:frame=>frame.tag==='img'&&!frame.attribs.src
 });
}
export function richToText(html){
 let output='',cellDepth=0;const parser=new Parser({ontext:text=>output+=text,onopentag:(tag,a)=>{if(['td','th'].includes(tag))cellDepth++;if(tag==='br')output+='\n';if(tag==='img')output+='[사진'+(a.alt?': '+a.alt:'')+']';},onclosetag:tag=>{if(['p','h2','h3','li','blockquote','tr'].includes(tag))output+=cellDepth?' ':'\n';if(['td','th'].includes(tag)){output=output.trimEnd()+'\t';cellDepth=Math.max(0,cellDepth-1);}}},{decodeEntities:true});parser.write(sanitizeRich(html));parser.end();return output.replace(/\t+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}
export function richValues(value,keys=richKeys){return Object.fromEntries(keys.filter(k=>typeof value?.rich?.[k]==='string').map(k=>[k,value.rich[k]]));}
export function normalizeRich(value,result,keys=richKeys){
 const rich=richValues(value,keys);if(!Object.keys(rich).length)return result;
 for(const k of Object.keys(rich)){rich[k]=sanitizeRich(rich[k]);result[k]=richToText(rich[k]);}
 if(JSON.stringify(rich).length>4000000)throw Error('이메일 사진 용량이 너무 큽니다. 사진 크기나 개수를 줄여 주세요.');
 return {...result,rich};
}
export function fillRich(value,result,variables,keys=richKeys){
 const rich=richValues(value,keys);if(!Object.keys(rich).length)return result;
 for(const k of Object.keys(rich))rich[k]=sanitizeRich(rich[k].replace(/\{\{(.*?)\}\}/g,(token,key)=>variables[key]===undefined?token:escapeRich(variables[key])));
 return normalizeRich({rich},result,keys);
}
export function renderRich(value,key){
 const html=typeof value?.rich?.[key]==='string'?sanitizeRich(value.rich[key]):plainToRich(value?.[key]);
 // Email-compatible inline styles; keep the user's allowlisted formatting.
 return html.replace(/<(p|h2|h3|blockquote|table|td|th|img|ul|ol)(\s[^>]*?)?>/g,(tag,name,attrs='')=>{
  const defaults={p:'margin:0 0 16px;overflow-wrap:anywhere',h2:'margin:16px 0;font-size:24px',h3:'margin:14px 0;font-size:20px',blockquote:'border-left:3px solid #bdc8d6;margin:12px 0;padding-left:16px',table:'border-collapse:collapse;table-layout:fixed;width:100%;margin:14px 0',td:'border:1px solid #bdc8d6;padding:8px;vertical-align:top;overflow-wrap:anywhere',th:'border:1px solid #bdc8d6;padding:8px;vertical-align:top;background:#eaf2fc;overflow-wrap:anywhere',img:'display:block;max-width:100%;height:auto;margin:12px 0',ul:'padding-left:24px;margin:12px 0',ol:'padding-left:24px;margin:12px 0'};
  return '<'+name+(attrs.includes('style="')?attrs.replace('style="','style="'+defaults[name]+';'):attrs+' style="'+defaults[name]+'"')+'>';
 });
}
