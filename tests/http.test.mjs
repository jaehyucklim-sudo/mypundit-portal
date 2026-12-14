import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createLocalHandler} from '../server/http.mjs';
import * as XLSX from '../public/vendor/xlsx.mjs';
test('HTTP multipart upload, private download, XLSX export and guide ZIP',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'mypundit-http-test-'));
 let server;
 try{
  const seed=JSON.parse(await readFile(new URL('../public/workflow-seed.json',import.meta.url),'utf8'));
  seed.settings.proof_guide={id:900000,name:'guide.zip',bundled:true};
  await mkdir(join(dir,'public/downloads'),{recursive:true});await writeFile(join(dir,'public/workflow-seed.json'),JSON.stringify(seed));await writeFile(join(dir,'public/downloads/proof-guide.zip'),'PK_LOCAL_GUIDE');
  const handler=await createLocalHandler(dir);server=createServer(async(req,res)=>{if(!await handler(req,res,new URL(req.url,'http://localhost')))res.end();});server.listen(0,'127.0.0.1');await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  async function api(action,data,token=''){const r=await fetch(base+'/local-api?action='+action,{method:'POST',headers:{'X-Local-Session':token,...(data instanceof FormData?{}:{'Content-Type':'application/json'})},body:data instanceof FormData?data:JSON.stringify(data)});const j=await r.json();assert.equal(j.ok,true,j.message);return j.data;}
  const admin=(await api('login',{login:'admin',password:'MypunditLocal!2026'})).token;
  const u=await api('account_create',{email:'http-test@example.test',name:'HTTP test',password:'LocalTest!2026',business_year:2026,kind:'REGULAR',staff_id:2},admin);
  const customer=(await api('login',{login:u.login,password:'LocalTest!2026'})).token,c=(await api('cases',{},customer))[0];
  const fd=new FormData();fd.set('case_id',c.id);fd.set('category','SOURCE');fd.set('file',new File(['MULTIPART_BYTES'],'한글자료.txt',{type:'text/plain'}));
  const f=await api('upload',fd,customer),url=base+'/sub/portal/portal_file2.php?case_id='+c.id+'&id='+f.id;
  const download=await fetch(url+'&token='+customer);assert.equal(download.status,200);assert.equal(await download.text(),'MULTIPART_BYTES');assert.ok(download.headers.get('content-disposition').includes(encodeURIComponent('한글자료.txt')));
  assert.equal((await fetch(url)).status,401);
  const workbook=await fetch(base+'/sub/portal/portal_file2.php?mode=workbook&case_id='+c.id+'&token='+admin);assert.equal(workbook.status,200);assert.ok(XLSX.read(await workbook.arrayBuffer(),{type:'array'}).SheetNames.length>10);
  const guide=await fetch(base+'/sub/portal/portal_file2.php?mode=proof_guide&token='+customer);assert.equal(guide.status,200);assert.equal(await guide.text(),'PK_LOCAL_GUIDE');
  await api('logout',{},customer);assert.equal((await fetch(url+'&token='+customer)).status,401);
 }finally{if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}await rm(dir,{recursive:true,force:true});}
});
