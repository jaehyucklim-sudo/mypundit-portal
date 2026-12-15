// Only the public review build imports this module. No phone, password, form,
// attachment, private note, session or mailbox is copied into a quote.
import {matches} from '../server/workflow-platform.mjs';
import {demoVerifier} from './demo-verifiers.js';
const endpoint = 'https://mypundit-review-accounts.daintyscarf15.chatgpt.site/v1/record';
const normalize = v => String(v||'').trim().toLowerCase();
const enc = new TextEncoder();
const hex = b => Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
const sign = async (secret,scope) => crypto.subtle.sign('HMAC',
  await crypto.subtle.importKey('raw',secret,{name:'HMAC',hash:'SHA-256'},false,['sign']), enc.encode(scope));

export async function access(password,login,admin) {
  if (!await matches(String(password),demoVerifier)) return null;
  const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
  const master=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',
    salt:enc.encode('mypundit-portal:shared:v1'),iterations:150000},key,256);
  return admin ? {proof:hex(await sign(master,'publish'))} :
    {login:normalize(login),proof:hex(await sign(await sign(master,'read'),normalize(login)))};
}
export async function exchange(auth,data) {
  let res;
  try {
    res=await fetch(endpoint,{method:'POST',credentials:'omit',cache:'no-store',
      referrerPolicy:'no-referrer',body:JSON.stringify({...auth,...data}),signal:AbortSignal.timeout(15000)});
  } catch {throw Error('공용 서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.')}
  if (res.status===409) throw Object.assign(Error('다른 사람이 먼저 저장했습니다. 새로고침 후 변경된 내용을 확인하고 다시 저장해 주세요.'),{status:409});
  if (res.status===413) throw Error('공유할 자료의 크기가 큽니다. 템플릿 사진 크기를 줄여 주세요.');
  if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) throw Error('공용 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.');
  return res.json();
}
const fields = (o,list) => Object.fromEntries(list.split(' ').filter(k=>o[k]!==undefined).map(k=>[k,o[k]]));
const profile = 'name login email active staff_id customer_code phone phone_sub email_sub';
const caseFields = 'name business_year kind revision stage deleted_at';
const externalId = o=>o.sharedId??o.id;
export function workspace(state) {
  const accounts=state.users.filter(u=>u.role==='CUSTOMER').map(u=>({
    id:externalId(u),...fields(u,profile),
    cases:Object.values(state.cases).filter(s=>String(s.context.case.customer_id)===String(u.id)).map(s=>{
      const c=s.context.case;
      const review=s.context.reviews.find(r=>r.target_type==='QUOTE'&&!r.hidden&&r.status!=='SUPERSEDED');
      return {id:externalId(c),...fields(c,caseFields),quote:s.quote||null,review:review||null};
    })
  }));
  return {sequence:state.sequence,accounts,templates:state.quote_email_templates};
}
const sameLogin=(a,b)=>normalize(a.login)===normalize(b.login) || (a.email && normalize(a.email)===normalize(b.email));
export function applyWorkspace(state,nextId,createCase,initialHash,remote) {
  const admin=state.users.find(u=>u.role==='ADMIN');
  state.sequence=Math.max(state.sequence,remote.sequence||0);
  if (remote.templates) state.quote_email_templates=remote.templates;
  for (const row of remote.accounts) {
    const rows=state.users.filter(u=>u.role==='CUSTOMER');
    let user=rows.find(u=>sameLogin(u,row))||rows.find(u=>u.sharedId===row.id);
    if (!user) {
      if (state.users.some(u=>sameLogin(u,row))) throw Error('직원과 동일한 아이디는 사용할 수 없습니다.');
      const id=state.users.some(u=>u.id===row.id)?nextId():row.id;
      user={id,role:'CUSTOMER',phone:'',office_memo:'',memo_revision:0,password_hash:initialHash,must_change:0};
      state.users.push(user);
    }
    Object.assign(user,fields(row,profile),{sharedId:row.id,active:1});
    state.sequence=Math.max(state.sequence,user.id);
    const incoming=new Set(row.cases.map(c=>c.id));
    for (const s of Object.values(state.cases)) {
      const c=s.context.case;
      if (c.customer_id===user.id && c.sharedId && !incoming.has(c.sharedId)) c.deleted_at='shared';
    }
    for (const incomingCase of row.cases) {
      let item=Object.values(state.cases).find(s=>s.context.case.customer_id===user.id && externalId(s.context.case)===incomingCase.id);
      if (!item) {
        const created=createCase(admin,{...fields(incomingCase,'name business_year kind'),customer_id:user.id});
        item=state.cases[created.id];
        if (!state.cases[incomingCase.id]) {
          delete state.cases[created.id];
          item.context.case.id=incomingCase.id;
          state.cases[incomingCase.id]=item;
        }
      }
      const c=item.context.case;
      Object.assign(c,fields(incomingCase,caseFields),{deleted_at:incomingCase.deleted_at||null,staff_id:user.staff_id,sharedId:incomingCase.id});
      state.sequence=Math.max(state.sequence,c.id);
      if (!remote.customer || incomingCase.quote || item.quote?.sent) item.quote=incomingCase.quote;
      const review=incomingCase.review;
      if (review) item.context.reviews=[review,...item.context.reviews.filter(r=>r.id!==review.id)];
    }
    user.active=row.active;
  }
}

export function pickDecision(input,state) {
  return {...fields(input,'id revision decision consents comment'),case_id:externalId(state.cases[input.case_id].context.case)};
}
// Import existing device-only demo customers once, keeping newer team changes authoritative.
// Independently created accounts may have overlapping local sequence numbers.
export function mergeCreated(local,remote) {
  let dirty=false;
  let seq=Math.max(local.sequence,remote.sequence);
  const ids=new Set(remote.accounts.flatMap(a=>[a.id,...a.cases.map(c=>c.id)]));
  for (const row of local.accounts) {
    const match=remote.accounts.find(a=>sameLogin(a,row));
    if (!match && row.id>200000) {
      if (ids.has(row.id)) row.id=++seq;
      ids.add(row.id);
      for (const c of row.cases) {
        if (ids.has(c.id)) c.id=++seq;
        ids.add(c.id);
      }
      remote.accounts.push(row);
      dirty=true;
    } else if (match && row.id<=200000) {
      for (const c of row.cases) {
        const saved=match.cases.find(v=>v.id===c.id);
        if (saved && c.quote?.id>200000 && !(saved.quote?.id>200000)) {
          Object.assign(saved,c);
          dirty=true;
        }
      }
    }
  }
  if (local.templates && remote.templates &&
      Number(local.templates.revision)>Number(remote.templates.revision) && Number(remote.templates.revision)<=1) {
    remote.templates=local.templates;
    dirty=true;
  }
  if (dirty) remote.sequence=seq;
  return dirty;
}
