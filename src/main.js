import {resolveScreen} from './routes.js';
import {mountClient} from './client-runtime.js';
import {mountOffice} from './app-runtime.js';
import {request,wireLocalDownloads,migrateWorkbookEdits} from './local-api.js';
import {notice} from './interactions.js';
import {installNavigation, replacePageHead} from './navigation.js';
const manifestPromise=fetch('/pages/manifest.json').then(r=>r.json());
const pages=new Map();
const loadPage=n=>{if(!pages.has(n))pages.set(n,fetch('/pages/'+n+'.html').then(async r=>{if(!r.ok)throw Error('화면 양식을 찾을 수 없습니다: '+n);return (await r.text()).replaceAll('https://cdn.jsdelivr.net/','/external/cdn.jsdelivr.net/').replaceAll('https://fdk9.website.ne.kr','').replaceAll('http://fdk9.website.ne.kr','');}).catch(e=>{pages.delete(n);throw e;}));return pages.get(n);};
let current=null, navigation;
wireLocalDownloads();
async function renderPage(target,{commit=()=>{},started=performance.now(),soft=false}={}){
const location=target;

const query=new URLSearchParams(location.search),isAdmin=location.pathname.includes('/admin')||location.pathname==='/admin';
let view=query.get('view')||'dashboard';if(location.pathname.includes('customer-detail'))view='dashboard';if(location.pathname.includes('customer-cases'))view='cases';
const login=location.pathname.endsWith('/app/index.php'),find=location.pathname.includes('/find-');
let session;
if(login||find){try{const current=await request(null,'session');window.location.replace('/sub/portal/'+(current.actor.role==='CUSTOMER'?'app/dashboard.php':'admin/index.php'));return;}catch(e){if(e.status!==401)throw e;}}

if(!login&&!find){try{session=await request(null,'session');if(!isAdmin&&session.actor.role!=='CUSTOMER'&&!query.has('preview')&&!query.has('preview_case')){window.location.replace('/sub/portal/admin/index.php');return;}if(isAdmin&&session.actor.role==='CUSTOMER'){window.location.replace('/sub/portal/app/dashboard.php');return;}}catch(e){if(e.status===401){window.location.replace('/sub/portal/app/index.php');}throw e;}}
if(session?.actor.must_change)view='password';
const manifest=await manifestPromise,exists=n=>manifest.some(x=>x.name===n);
let name=resolveScreen(new URL(location.href),manifest);
const caseId=Number(query.get('case_id')||query.get('preview_case')||0);
let ctxError=null,ctx=null;try{ctx=caseId?await request({preview:query.get('preview_case')||(query.has('preview')?caseId:null)},'case',null,{case_id:caseId}):null;}catch(e){ctxError=e;}
if(!isAdmin&&view==='workbook'){const kind=ctx?.case.kind,prefix=['SDOP','SFOP'].includes(kind)?'customer-27-':'customer-';name=prefix+'workbook-'+(query.get('section')||'personal');if(!exists(name))name='customer-workbook-personal';}
if(!isAdmin&&view==='password')name='customer-profile';
if(!exists(name)){
 const prototypes=isAdmin?{payments:'admin-payments-34',history:'admin-history-35',reviews:'admin-history-35'}:{sign:'customer-preview-26-sign',payments:'customer-preview-26-payments',return:'customer-preview-26-return',reviews:'customer-preview-26-reviews',complete:'customer-preview-26-complete',filing:'customer-preview-26-filing'};
 name=prototypes[view]|| (isAdmin?'admin-dashboard':'customer-case');
}

let source=await loadPage(name),doc=new DOMParser().parseFromString(source,'text/html');
if(!isAdmin&&view==='workbook'&&ctx){
 const person=ctx.people.find(p=>String(p.id)===String(query.get('person_id')))||ctx.people[0];
 const section=query.get('section')||'personal';
 const dependentIndex=ctx.people.filter(p=>p.role==='DEPENDENT').findIndex(p=>p.id===person?.id)+1;
 const role=person?.role==='SPOUSE'?'배우자':person?.role==='DEPENDENT'?'부양가족'+(['travel','financial','pfic'].includes(section)?' '+dependentIndex:''):'주신고인';
 const withRole=text=>text.replace(/주신고인|배우자|부양가족(?:\s+\d+)?/g,role);
 doc.title=withRole(doc.title);const heading=doc.querySelector('h1');if(heading)heading.textContent=withRole(heading.textContent);
}
// Captured pages include late stylesheet links in the body; retain those too.
doc.querySelectorAll('body link[rel=stylesheet]').forEach(link=>doc.head.append(link));
if(!soft)document.documentElement.style.visibility='hidden';
if(!query.has('preview')&&!query.has('preview_case'))doc.querySelectorAll('.customer-preview-bar').forEach(e=>e.remove());
let pageError=null;
const update=async()=>{
commit();current?.controller.abort();window.PortalDate2?.close();
const controller=new AbortController();current={controller};
delete document.documentElement.dataset.localReady;delete document.documentElement.dataset.localTiming;delete document.documentElement.dataset.localError;
replacePageHead(doc.head);document.body.replaceChildren(...doc.body.childNodes);document.documentElement.lang='ko';
const localStyle=document.createElement('style');localStyle.textContent='[hidden]{display:none!important}dialog.local-dialog{margin:auto;border:0;border-radius:20px;width:min(440px,calc(100vw - 32px));padding:28px;color:#2c2c2c;font:inherit}dialog.local-dialog::backdrop{background:#0006}dialog.local-dialog h2{font-size:20px;margin:0 0 12px}dialog.local-dialog p{font-size:16px;line-height:1.7;white-space:pre-line}dialog.local-dialog .process-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:24px}dialog.local-dialog button{border:0;border-radius:100px;background:#121212;color:white;padding:14px 28px;font:inherit;cursor:pointer}';document.head.append(localStyle);
await Promise.all([...document.querySelectorAll('link[rel=stylesheet]')].map(l=>l.sheet?Promise.resolve():new Promise(r=>{l.onload=r;l.onerror=r;})));
if(!window.PortalDate2){const date=document.createElement('script');date.src='/portal-date2.js';document.head.append(date);await new Promise(resolve=>{date.onload=resolve;date.onerror=resolve;});}
try{
 if(ctxError){document.body.replaceChildren();const back=document.createElement('a');back.href=isAdmin?'/sub/portal/admin/index.php':'/sub/portal/app/dashboard.php';back.textContent='대시보드로 돌아가기';document.body.append(back);throw ctxError;}
 if(login){await mountOffice({view:'login',signal:controller.signal});}
 else if(find){const title=document.querySelector('main h2');if(title){title.textContent='\uACC4\uC815 \uD655\uC778·\uC7AC\uC124\uC815';const note=document.createElement('p');note.textContent='\uC544\uC774\uB514 \uD655\uC778\uC774\uB098 \uBE44\uBC00\uBC88\uD638 \uC7AC\uC124\uC815\uC740 \uB2F4\uB2F9\uC790\uC5D0\uAC8C \uC694\uCCAD\uD574 \uC8FC\uC138\uC694. \uAD00\uB9AC\uC790 \uD655\uC778 \uD6C4 \uCD08\uAE30 \uBE44\uBC00\uBC88\uD638\uB97C \uBC1C\uAE09\uD569\uB2C8\uB2E4.';if(title.nextElementSibling?.tagName==='P')title.nextElementSibling.textContent=note.textContent;else title.after(note);}await mountOffice({view:'login'});}
 else{
  const preview=query.get('preview_case')||(query.has('preview')?caseId:null);let actor=session.actor,staff=session.staff;
  if(preview){const data=await request(null,'customer',null,{customer_id:ctx.case.customer_id});actor=data.customer;const users=await request(null,'users');staff=users.find(u=>String(u.id)===String(ctx.case.staff_id));}
  const B={signal:controller.signal,navigate:(href,options)=>navigation.navigate(href,options),initialContext:ctx,view,case_id:Number(caseId),customer_id:Number(query.get('customer_id')||0),actor,staff,preview,preview_back:'/sub/portal/admin/customer-detail.php?case_id='+caseId,source,home:'/sub/portal/'+(isAdmin?'admin/index.php':'app/dashboard.php'),section:query.get('section')||'personal',person_id:query.get('person_id')||ctx?.people[0]?.id,tax_year:query.get('tax_year')||ctx?.case.collection_years[0],article_id:query.get('article_id')};
  current.B=B;
  if(!isAdmin&&view==='documents'){const completeSource=new DOMParser().parseFromString(await loadPage('customer-preview-26-documents'),'text/html'),completePanel=completeSource.querySelector('.docs-page-panel'),template=new DOMParser().parseFromString(B.source,'text/html');if(completePanel){const current=template.querySelector('.docs-page-panel');if(current)current.replaceWith(completePanel);else template.body.append(completePanel);B.source=template.documentElement.outerHTML;}}
  if(!preview)await migrateWorkbookEdits(B);
  const greeting=document.querySelector('.app-greeting-title');if(greeting)greeting.textContent='안녕하세요 '+actor.name+'님';
  if(isAdmin){const now=new Date(),day=document.querySelector('.app-pill-day'),month=document.querySelector('.date-col .muted'),weekday=document.querySelector('.date-col .strong');if(day)day.textContent=now.getDate();if(month)month.textContent=now.getFullYear()+'년 '+(now.getMonth()+1)+'월';if(weekday)weekday.textContent=['일요일','월요일','화요일','수요일','목요일','금요일','토요일'][now.getDay()];const identity=document.querySelector('.app-top-pills .app-pill:last-child .strong');if(identity)identity.textContent=actor.name;}
  if(isAdmin){
   if(view==='account'){
    const account=new DOMParser().parseFromString(await loadPage('admin-account'),'text/html');const f=account.querySelector('#office-account2');if(f){f.id='customer-create-form';const y=f.querySelector('[name=business_year]');if(y)y.name='year';const o=f.querySelector('[name=staff_id]');if(o)o.name='owner';}B.office_source=account.documentElement.outerHTML;
   }else B.office_source=await loadPage('admin-customer-detail');
   await mountOffice(B);
  }else await mountClient(B);
  if(preview){const banner=document.querySelector('.portal-preview2')||document.querySelector('[data-preview-banner]');if(!banner){const p=document.createElement('p');p.className='app-section-desc';p.textContent='관리자 미리보기 · 조회 전용';document.querySelector('main')?.prepend(p);}}
 }
 document.documentElement.style.visibility='';
 document.documentElement.dataset.localReady=name;
}catch(e){document.documentElement.style.visibility='';document.documentElement.dataset.localError=e.message;console.error(e);pageError=e;}

};
if(soft&&document.startViewTransition){const transition=document.startViewTransition(update);await transition.updateCallbackDone;await transition.finished;}else await update();
document.documentElement.style.visibility='';
await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
if(pageError){document.body.inert=false;void notice(pageError.message);}
document.documentElement.dataset.localTiming=JSON.stringify({readyMs:Math.round(performance.now()-started),mode:soft?'soft':'document',url:target.pathname+target.search,resources:performance.getEntriesByType('resource').filter(r=>r.startTime>=started).map(r=>({path:new URL(r.name).pathname+new URL(r.name).search,ms:Math.round(r.duration),bytes:r.transferSize}))});
return pageError?null:{restorePosition:current?.B?.restoreWorkbookPosition};
}
navigation=installNavigation({render:renderPage,isDirty:()=>!!current?.B?.isDirty?.(),onError:async e=>{document.documentElement.dataset.localError=e.message;console.error(e);await notice(e.message);}});
await renderPage(new URL(location.href),{started:0});
