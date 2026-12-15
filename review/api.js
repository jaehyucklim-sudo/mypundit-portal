// GitHub Pages has no server. Only read the public fixture and static assets over HTTP.
import {createWorkflow} from '../server/workflow.mjs';
import {reviewAccounts} from './accounts.js';
import {revision} from '../server/workflow-platform.mjs';

const session = 'mypundit-portal:review-session';
const filePath = new URL('../sub/portal/portal_file2.html',import.meta.url).pathname;
let seed, engine, store, queue = Promise.resolve();

async function run(work) {
  const version = await revision();
  if (!engine || store.revision !== version) {
    if (!seed) {
      const response = await fetch(new URL('../workflow-seed.json',import.meta.url));
      if (!response.ok) throw Error('검토용 자료를 불러오지 못했습니다. 새로고침해 주세요.');
      seed = await response.json();
    }
    store = {revision:version,pending:new Map()};
    engine = null;
    engine = await createWorkflow({seed,directory:store,portalOrigin:location.origin,accountPolicy:reviewAccounts()});
  }
  try { return await work(engine,localStorage.getItem(session) || ''); }
  finally { store.pending.clear(); }
}
function serialized(work) {
  const job = queue.then(() => navigator.locks
    ? navigator.locks.request('mypundit-portal:review',() => run(work))
    : run(work));
  queue = job.catch(() => {});
  return job;
}

export function loginTarget(role,base,quote) {
  const pending = sessionStorage.getItem('mypundit-portal:next');
  sessionStorage.removeItem('mypundit-portal:next');
  if (pending) {
    const target = new URL(pending,location.origin);
    const dir = base + (role === 'CUSTOMER' ? 'app/' : 'admin/');
    if (target.origin === location.origin && target.pathname.startsWith(dir)) return target.href;
  }
  return base + (role === 'CUSTOMER' ? 'app/dashboard.html' + quote : 'admin/index.html');
}
export async function reviewFetch(url,options = {}) {
  const params = Object.fromEntries(new URL(url,location.href).searchParams);
  const {action,preview_case:preview} = params;
  const body = options.body instanceof FormData ? Object.fromEntries(options.body) : JSON.parse(options.body || '{}');
  try {
    if (action==='session' && !localStorage.getItem(session))
      return Response.json({ok:false,message:'로그인해 주세요.'},{status:401});
    const data = await serialized(async (app,token) => {
      const input = {...params,...body};
      if (action === 'account_create') { input.role='CUSTOMER'; input.login=String(input.email || '').trim(); }
      if (action === 'stocks_import' || action === 'pfic_import') {
        const {importSheet} = await import('../server/excel.mjs');
        return importSheet(action,input.file,await app.api('templates',input,token,preview));
      }
      const result = await app.api(action,input,token,preview,{key: options.headers?.['Idempotency-Key']});
      if (action === 'login') localStorage.setItem(session,result.token);
      if (action === 'logout') localStorage.removeItem(session);
      return result;
    });
    return Response.json({ok:true,data});
  } catch (error) {
    return Response.json({ok:false,message:error.message,fields:error.fields},{status:error.status || 400});
  }
}

async function fileData(href) {
  const params = Object.fromEntries(new URL(href,location.href).searchParams);
  return serialized(async (app,token) => {
    const {mode,case_id,preview_case} = params;
    const xlsx = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (mode === 'workbook' || mode === 'customers') {
      const {workbookExcel,usersExcel} = await import('../server/excel.mjs');
      if (mode === 'customers') {
        const rows = await app.api('users',{},token);
        return {bytes:usersExcel(rows),name:'고객목록.xlsx',type:xlsx};
      }
      await app.api('workbook_export',{case_id},token,preview_case);
      const item = app.exportState().cases[case_id];
      return {bytes:workbookExcel(item),name:item.context.case.name+' 워크북.xlsx',type:xlsx};
    }
    if (mode === 'proof_guide') {
      app.actorFor(token);
      const guide = app.exportState().settings.proof_guide;
      if (!guide) throw Error('등록된 증빙 자료가 없습니다.');
      if (guide.bundled) {
        const res = await fetch(new URL('../downloads/proof-guide.zip',import.meta.url));
        if (!res.ok) throw Error('증빙 자료를 열 수 없습니다.');
        return {bytes:await res.arrayBuffer(),name:guide.name,type:'application/zip'};
      }
      params.id = guide.id;
      delete params.case_id;
    }
    const {bytes,meta} = await app.file({...params,token});
    return {bytes,name:meta.original_name,type:meta.mime || 'application/octet-stream'};
  });
}
export async function fileResponse(href) {
  try {
    const {bytes,type} = await fileData(href);
    return new Response(bytes,{headers:{'Content-Type':type}});
  } catch (error) { return Response.json({message:error.message},{status:error.status || 404}); }
}
export async function openFile(href) {
  const {bytes,type,name} = await fileData(href);
  const inline = new URL(href).searchParams.has('inline') && /^(application\/pdf|image\/(jpeg|gif|png|webp))$/i.test(type);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([bytes],{type:inline ? type : 'application/octet-stream'}));
  if (inline) { location.replace(link.href); return; }
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href),60000);
}
export function downloads() {
  document.addEventListener('click',event => {
    const link = event.target.closest?.('a[href]');
    if (!link || link.origin !== location.origin || link.pathname !== filePath || new URL(link.href).searchParams.has('inline')) return;
    event.preventDefault();
    openFile(link.href).catch(error => alert(error.message));
  },true);
}
