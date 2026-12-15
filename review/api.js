// GitHub Pages review only. Keep sessions and attachments local.
import {access,exchange,applyWorkspace,workspace,mergeCreated,pickDecision} from './shared.js';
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
      return sharedApi(action,input,token,preview,{key: options.headers?.['Idempotency-Key']});
    });
    return Response.json({ok:true,data});
  } catch (error) {
    return Response.json({ok:false,message:error.message,fields:error.fields},{status:error.status || 400});
  }
}


// The browser's workflow remains responsible for permissions, validation and undo on failure.
// One server revision covers the staff directory, cases, quotes and template library.
const staffWrites=new Set(['account_create','user_save','assign_customer','case_save','case_rename','case_delete',
  'quote_send','quote_email_send','quote_save','balance_quote_issue','review_action','quote_email_template_manage','quote_email_template_save']);
const refreshOn=new Set(['session','users','cases','case','customer','quote','quote_email_templates','quote_email_preview']);
const syncKey=session+':shared-v1';
const migratedKey=syncKey+':imported';
let checkedAt=0;

// Keep the test-only display value out of the public bundle in plain text.
// Re-seal with the shared publish key when rotating the demo verifier.
export async function customerPassword() {
  const token = localStorage.getItem(session);
  const sync = JSON.parse(localStorage.getItem(syncKey) || 'null');
  if (!token || sync?.token !== token || !sync.auth?.proof || sync.auth.login ||
      engine?.actorFor(token).role !== 'ADMIN') return '';
  const key = await crypto.subtle.importKey('raw',
    Uint8Array.from(sync.auth.proof.match(/../g),pair=>parseInt(pair,16)), 'AES-GCM',false,['decrypt']);
  const box = Uint8Array.from(atob('wvZXBrec+1C2hl6xv/LGVbTilgPpTGfcVQ76xe4vSQ3Ll5Xlaes='),c=>c.charCodeAt(0));
  const bytes = await crypto.subtle.decrypt({name:'AES-GCM',iv:box.slice(0,12)},key,box.slice(12));
  return new TextDecoder().decode(bytes);
}

async function hydrate(remote) {
  const policy=reviewAccounts();
  const initialize=policy.initialize;
  policy.initialize=async (state,id,createCase)=>{
    await initialize(state,id,createCase);
    applyWorkspace(state,id,createCase,policy.initialHash,remote);
  };
  store.importing=true;
  try {engine=await createWorkflow({seed,directory:store,portalOrigin:location.origin,accountPolicy:policy});}
  finally {store.importing=false;}
}
async function pull(sync,first) {
  const auth=sync.auth;
  const view=await exchange(auth,{op:auth.login?'customer':'load',version:first?undefined:sync.version});
  if (!view.unchanged) {
    if (auth.login) {
      if (view.account) await hydrate({accounts:[view.account],customer:true});
    } else {
      const before=workspace(engine.exportState());
      const remote=view.state;
      let migrate=!remote;
      if (remote) {
        if (first && !localStorage.getItem(migratedKey)) migrate=mergeCreated(before,remote);
        await hydrate(remote);
      }
      if (migrate) {
        const saved=await exchange(auth,{op:'save',version:view.version,state:workspace(engine.exportState())});
        view.version=saved.version;
      }
      if (first) localStorage.setItem(migratedKey,"1");
    }
    sync.version=view.version;
  }
  checkedAt=Date.now();
  return !!view.account;
}
async function sharedApi(action,input,token,preview,options) {
  if (action==='login') {
    const known=await reviewAccounts().find(engine.exportState().users,input.login);
    const staff=known && known.role!=='CUSTOMER';
    const auth=await access(input.password,input.login,staff);
    const sync={auth};
    if (auth && !staff) {
      const found=await pull(sync,true);
      if (!found && known?.sharedId && !known.reviewAlias) throw Object.assign(Error('아이디 또는 비밀번호가 올바르지 않습니다.'),{status:401});
    }
    const result=await engine.api(action,input,token);
    if (auth && staff) await pull(sync,true);
    localStorage.setItem(session,result.token);
    localStorage.setItem(syncKey,JSON.stringify({...sync,token:result.token}));
    return result;
  }
  if (action==='logout') {
    try {return await engine.api(action,input,token);}
    finally {localStorage.removeItem(session);localStorage.removeItem(syncKey);checkedAt=0;}
  }
  const sync=JSON.parse(localStorage.getItem(syncKey)||'null');
  if (token && sync?.token!==token && !['find_id','reset_request','reset','local_mail'].includes(action))
    throw Object.assign(Error('공용 검토본에 다시 로그인해 주세요.'),{status:401});
  if (!token || !sync?.auth) return engine.api(action,input,token,preview,options);
  const actor=engine.actorFor(token);
  if (refreshOn.has(action) && Date.now()-checkedAt>4000) {
    await pull(sync,false);
    localStorage.setItem(syncKey,JSON.stringify(sync));
  }
  const customer=actor.role==='CUSTOMER';
  const decision=customer && action==='review_action' && engine.exportState().cases[input.case_id]?.context.reviews
    .some(r=>r.target_type==='QUOTE' && String(r.id)===String(input.id));
  const sharing=(!customer && staffWrites.has(action)) || decision;
  if (sharing) store.publish=async state=>{
    const data=decision ? {op:'decision',...pickDecision(input,state)} : {op:'save',state:workspace(state)};
    const saved=await exchange(sync.auth,{...data,version:sync.version});
    sync.version=saved.version;
    checkedAt=Date.now();
    localStorage.setItem(syncKey,JSON.stringify(sync));
  };
  try {return await engine.api(action,input,token,preview,options);}
  catch(error){if(error.status===409) checkedAt=0;throw error;}
  finally {delete store.publish;}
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
