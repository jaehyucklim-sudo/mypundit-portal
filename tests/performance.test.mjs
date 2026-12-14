import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm,stat,utimes} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import {createWorkflow} from '../server/workflow.mjs';
import {createStaticReader} from '../server/static.mjs';
const seed=JSON.parse(await readFile(new URL('../public/workflow-seed.json',import.meta.url),'utf8'));
const password='PerformanceOnly!2026';
async function cleanup(dir){assert.ok(resolve(dir).startsWith(resolve(tmpdir())+sep));await rm(dir,{recursive:true,force:true});}

test('ordinary authenticated queries leave persisted state untouched and return isolated values',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'mypundit-perf-'));
 try{
  const e=await createWorkflow({seed,directory,defaultPassword:password}),token=(await e.api('login',{login:'admin',password})).token;
  const file=join(directory,'state.json'),before=await readFile(file,'utf8'),mtime=(await stat(file,{bigint:true})).mtimeNs;
  const params={case_id:35,person_id:80,tax_year:2026,section_key:'financial'};
  for(const action of ['session','cases','case','users','settings','catalog','templates','workbook','workbook_status','files','quote','receipt','messages','events','archive','signatures','knowledge'])await e.api(action,params,token);
  const current=await e.api('case',{case_id:35},token);current.case.name='MUST NOT LEAK';assert.notEqual((await e.api('case',{case_id:35},token)).case.name,current.case.name);
  await assert.rejects(e.api('case',{case_id:35},'invalid-token'),error=>error.status===401);
  assert.equal(await readFile(file,'utf8'),before);assert.equal((await stat(file,{bigint:true})).mtimeNs,mtime);
 }finally{await cleanup(directory);}
});

test('reads observe completed writes and audited disclosures still persist across restarts',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'mypundit-perf-'));
 try{
  const e=await createWorkflow({seed,directory,defaultPassword:password}),token=(await e.api('login',{login:'admin',password})).token;
  const saving=e.api('profile_save',{phone_sub:'PERF-SAVED'},token),reading=e.api('session',{},token);
  await saving;assert.equal((await reading).actor.phone_sub,'PERF-SAVED');
  const params={case_id:35,person_id:80,tax_year:2026,section_key:'financial',reveal:1};await e.api('workbook',params,token);
  const review=seed.cases['35'].context.reviews[0];assert.ok(review);await e.api('review',{case_id:35,id:review.id},token);
  const restored=await createWorkflow({seed,directory,defaultPassword:password});assert.equal((await restored.api('session',{},token)).actor.phone_sub,'PERF-SAVED');
  const events=await restored.api('events',{case_id:35},token);assert.ok(events.some(x=>x.event==='sensitive_workbook_viewed'));assert.ok(events.some(x=>x.event==='snapshot_viewed'));
 }finally{await cleanup(directory);}
});

test('static cache detects edits of the same length and never returns a deleted file',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'mypundit-perf-'));try{
  const file=join(dir,'asset.js'),read=createStaticReader({maxBytes:16});await writeFile(file,'version-one');const a=await read(file),b=await read(file);assert.equal(b.etag,a.etag);assert.equal(b.data.toString(),'version-one');
  await writeFile(file,'version-two');const stamp=new Date(Date.now()+1000);await utimes(file,stamp,stamp);const c=await read(file);assert.notEqual(c.etag,a.etag);assert.equal(c.data.toString(),'version-two');
  await rm(file);await assert.rejects(read(file),error=>error.code==='ENOENT');
 }finally{await cleanup(dir);}
});
