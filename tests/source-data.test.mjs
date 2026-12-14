import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createWorkflow} from '../server/workflow.mjs';
const seed=JSON.parse(await readFile(new URL('../public/workflow-seed.json',import.meta.url),'utf8'));
const capture=JSON.parse(await readFile(new URL('../reference/approved-source-inputs.json',import.meta.url),'utf8'));
const password='SourceDataTest!2026';
test('all approved saved inputs and historical snapshots exactly match source capture',async()=>{
 const e=await createWorkflow({seed,defaultPassword:password}),token=(await e.api('login',{login:'admin',password})).token;
 let inputs=0,reviews=0;
 for(const [case_id,d] of Object.entries(capture.details)){
  const actual=e.exportState().cases[case_id];assert.equal(Object.keys(actual.workbooks).length,d.status.length);
  for(const [key,source] of Object.entries(d.workbooks)){
   const [person_id,tax_year,section_key]=key.split(':');
   const local=await e.api('workbook',{case_id,person_id,tax_year,section_key,reveal:1},token);
   assert.deepEqual(local.body,source.body,case_id+':'+key);assert.equal(local.revision,source.revision);assert.equal(local.saved,source.saved);inputs++;
  }
  for(const [id,source] of Object.entries(d.reviews)){
   const local=await e.api('review',{case_id,id},token);assert.deepEqual(local.snapshot,source.snapshot);assert.equal(local.snapshot_captured,true);reviews++;
  }
 }
 assert.equal(inputs,220);assert.equal(reviews,11);
 for(const ref of capture.masking_references){
  const local=await e.api('workbook',{case_id:ref.case_id,person_id:ref.person_id,tax_year:ref.tax_year,section_key:ref.section_key},token);
  assert.deepEqual(local.body,ref.data.body);
 }
 const c=capture.details['27'].context,p=c.people.find(p=>p.role==='PRIMARY');
 assert.deepEqual((await e.api('workbook',{case_id:27,person_id:p.id,tax_year:c.case.collection_years[0],section_key:'personal'},token)).body,capture.unsaved_reference.body);
});
test('approved capture upgrade replaces unchanged source data and preserves local edits',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'mypundit-capture-'));
 try{
  const old=JSON.parse(await readFile(new URL('../qa/workflow-seed.before-approved-inputs.json',import.meta.url),'utf8'));
  let e=await createWorkflow({seed:old,directory,defaultPassword:password});let state=e.exportState();
  state.cases['35'].events.unshift({id:900001,event:'workbook_saved',created_at:'2026-12-11 15:00:00',actor_name:'local test'});
  const key=Object.keys(state.cases['35'].workbooks)[0];state.cases['35'].workbooks[key].body.rows=[{memo:'KEEP LOCAL CHANGE'}];
  await (await import('node:fs/promises')).writeFile(join(directory,'state.json'),JSON.stringify(state));
  e=await createWorkflow({seed,directory,defaultPassword:password});state=e.exportState();
  assert.deepEqual(state.cases['8'].workbooks,seed.cases['8'].workbooks);
  assert.deepEqual(state.cases['35'].workbooks[key].body.rows,[{memo:'KEEP LOCAL CHANGE'}]);
  assert.ok(state.cases['35'].context.reviews.every(r=>r.snapshot_captured!==false));
  e=await createWorkflow({seed,directory,defaultPassword:password});assert.deepEqual(e.exportState().cases['8'].workbooks,seed.cases['8'].workbooks);
 }finally{await rm(directory,{recursive:true,force:true});}
});
