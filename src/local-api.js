export const sessionKey='mypundit.local.session';
export const sessionToken=()=>'';
const pending=new Map();
export async function request(B,action,data=null,query={}){
 const preview=B?.preview,params={action,...query,...(preview?{preview_case:preview}:{})};
 if(data!==null&&!(data instanceof FormData)&&B?.case_id&&!data.case_id)data={case_id:B.case_id,...data};
 const options={credentials:'same-origin',headers:{}};let fingerprint;
 if(data!==null){
  fingerprint=JSON.stringify([action,preview,query,data instanceof FormData?[...data.entries()].map(([k,v])=>[k,v instanceof File?[v.name,v.size,v.lastModified]:v]):data]);
  if(!pending.has(fingerprint))pending.set(fingerprint,crypto.randomUUID());
  options.method='POST';if(action!=='login'&&!['find_id','reset_request','reset_password'].includes(action))options.headers['Idempotency-Key']=pending.get(fingerprint);
  if(data instanceof FormData)options.body=data;else{options.headers['Content-Type']='application/json';options.body=JSON.stringify(data);}
 }
 let response,result;try{response=await fetch('/local-api?'+new URLSearchParams(params),options);}catch{throw Error('서버에 연결하지 못했습니다. 입력을 유지하고 있으니 다시 저장해 주세요.');}
 try{result=await response.json();}catch{throw Error('서버 응답을 확인하지 못했습니다. 입력은 유지됩니다.');}
 if(fingerprint&&response.status<500)pending.delete(fingerprint);
 if(!response.ok||!result.ok){const details=result.fields?Object.entries(result.fields).map(([k,v])=>`${Number(k.split('.')[0])+1}행: ${v}`).join('\n'):'';const e=Error((result.message||'처리하지 못했습니다.')+(details?'\n'+details:''));e.status=response.status;e.fields=result.fields;throw e;}
 if(action==='login'||action==='logout')sessionStorage.removeItem(sessionKey);
 return result.data;
}
export const fileLink=(caseId,id,inline=false,preview='')=>'/sub/portal/portal_file2.php?'+new URLSearchParams({case_id:caseId,id,...(inline?{inline:1}:{}),...(preview?{preview_case:preview}:{})});
export function wireLocalDownloads(){
 document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a)return;const u=new URL(a.href);if(u.origin===location.origin&&u.pathname.endsWith('portal_file2.php')){u.searchParams.delete('token');a.href=u.href;}},true);
}
export async function migrateWorkbookEdits(B){try{const workbooks=JSON.parse(localStorage.getItem('mypundit.local.v2.workbooks')||'{}');if(Object.keys(workbooks).length){await request(B,'migrate_workbooks',{workbooks});localStorage.removeItem('mypundit.local.v2.workbooks');}}catch(e){console.warn('기존 워크시트 이전:',e.message);}}
