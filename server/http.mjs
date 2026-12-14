import {Readable} from 'node:stream';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createWorkflow} from './workflow.mjs';
import {importSheet,workbookExcel,usersExcel} from './excel.mjs';
export async function createLocalHandler(project){
 const seed=JSON.parse(await readFile(resolve(project,'public/workflow-seed.json'),'utf8'));
 const engine=await createWorkflow({seed,portalOrigin:process.env.MYPUNDIT_PORTAL_ORIGIN||'http://localhost:4173',directory:resolve(project,process.env.MYPUNDIT_DATA_DIR||'.local-data')});
 const json=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
 return async(req,res,url)=>{
  const api=url.pathname==='/local-api'||url.pathname==='/sub/portal/portal_api2.php',file=url.pathname==='/sub/portal/portal_file2.php';if(!api&&!file)return false;
  try{
   if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)throw Object.assign(new Error('허용되지 않는 요청입니다.'),{status:403});
   const cookieName='mypundit_session_'+String(req.headers.host||'local').split(':').pop().replace(/[^a-z0-9]/gi,''),cookies=Object.fromEntries(String(req.headers.cookie||'').split(';').map(x=>x.trim().split('='))),params=Object.fromEntries(url.searchParams),token=cookies[cookieName]||req.headers['x-local-session']||params.token||'';
   if(file){let bytes,name,mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if(params.mode==='workbook'){await engine.api('workbook_export',{case_id:params.case_id},token,params.preview_case);const s=engine.exportState().cases[params.case_id];bytes=workbookExcel(s);name=s.context.case.name+' 워크북.xlsx';}
    else if(params.mode==='customers'){const users=await engine.api('users',{},token);bytes=usersExcel(users);name='고객목록.xlsx';}
    else if(params.mode==='proof_guide'&&engine.exportState().settings.proof_guide?.bundled){engine.actorFor(token);bytes=await readFile(resolve(project,'public/downloads/proof-guide.zip'));name=engine.exportState().settings.proof_guide.name;mime='application/zip';}
    else {if(params.mode==='proof_guide'){const actor=engine.actorFor(token),guide=engine.exportState().settings.proof_guide;if(!guide)throw Object.assign(new Error('원본 가이드 ZIP은 로컬에 없습니다. 설정에서 가이드를 업로드하면 이 버튼으로 내려받을 수 있습니다.'),{status:404});params.id=guide.id;delete params.case_id;}const result=await engine.file({...params,token});bytes=result.bytes;name=result.meta.original_name;mime=result.meta.mime;}
    res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Disposition':(params.inline?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(name)});res.end(bytes);return true;
   }
   let data={...params};if(req.method==='POST'){
    const request=new Request('http://localhost'+req.url,{method:'POST',headers:req.headers,body:Readable.toWeb(req),duplex:'half'});
    const type=req.headers['content-type']||'';if(type.includes('multipart/form-data'))data={...params,...Object.fromEntries(await request.formData())};else data={...params,...await request.json()};
   }else if(req.method!=='GET')throw Object.assign(new Error('지원하지 않는 요청입니다.'),{status:405});
   const action=params.action;let result;
   if(['stocks_import','pfic_import'].includes(action)){const template=await engine.api('templates',data,token,params.preview_case);result=await importSheet(action,data.file,template);}else result=await engine.api(action,data,token,params.preview_case,{key:req.method==='POST'?req.headers['idempotency-key']:undefined});
   if(action==='login')res.setHeader('Set-Cookie',cookieName+'='+result.token+'; Path=/; HttpOnly; SameSite=Lax');if(action==='logout')res.setHeader('Set-Cookie',cookieName+'=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
   json(res,200,{ok:true,data:result});
  }catch(e){json(res,e.status||400,{ok:false,message:e.message,fields:e.fields});}
  return true;
 };
}
