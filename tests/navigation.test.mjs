import test from 'node:test';
import assert from 'node:assert/strict';
import {isLocalPage,installNavigation} from '../src/navigation.js';

test('internal navigation excludes downloads, authentication, fragments and external destinations',()=>{
 const base='http://localhost:4173/sub/portal/app/dashboard.php';
 for(const path of ['/sub/portal/admin/index.php?view=users','/sub/portal/app/dashboard.php?view=workbook&case_id=35','/sub/portal/admin/customer-detail.php?case_id=35']) assert.equal(isLocalPage(path,base),true,path);
 for(const path of ['/sub/portal/portal_file2.php?mode=workbook','/sub/portal/app/index.php','/sub/portal/app/find-pw.php','#details','https://pundit.co.kr/','http://localhost:4174/sub/portal/app/dashboard.php']) assert.equal(isLocalPage(path,base),false,path);
});

test('navigation delegates dirty visits to beforeunload; serializes clean visits and preserves canceled back',async()=>{
 const names=['window','document','location','history','scrollX','scrollY','scrollTo','confirm'];
 const previous=Object.fromEntries(names.map(n=>[n,Object.getOwnPropertyDescriptor(globalThis,n)]));
 const listeners={},entries=[{url:'http://localhost:4173/sub/portal/app/dashboard.php',state:null}];let pointer=0,dirty=false,approved=false;const rendered=[],positions=[],documentVisits=[];
 const loc={get href(){return entries[pointer].url;},assign(href){documentVisits.push(['assign',href]);},replace(href){documentVisits.push(['replace',href]);},reload(){assert.fail('unexpected reload');}};
 const hist={get state(){return entries[pointer].state;},replaceState(state,_,url){entries[pointer]={state,url:String(url)};},pushState(state,_,url){entries.splice(++pointer,Infinity,{state,url:String(url)});},go(delta){pointer+=delta;listeners.popstate({state:hist.state});}};
 Object.assign(globalThis,{window:{addEventListener:(k,fn)=>listeners[k]=fn},document:{body:{inert:false},documentElement:{dataset:{}},addEventListener:(k,fn)=>listeners[k]=fn},location:loc,history:hist,scrollX:0,scrollY:120,scrollTo:(...v)=>positions.push(v),confirm:()=>approved});
 try{
  const nav=installNavigation({isDirty:()=>dirty,onError:e=>{throw e;},render:async(url,{commit})=>{await new Promise(r=>setTimeout(r,1));commit();rendered.push(url.search);dirty=false;return url.searchParams.has('section')?{restorePosition:()=>{assert.equal(document.body.inert,false,'the workbook must be focusable after mounting');scrollTo(0,444);}}:undefined;}});
  dirty=true;await nav.navigate('?view=workbook');assert.equal(rendered.length,0);assert.equal(pointer,0);assert.deepEqual(documentVisits.at(-1),['assign','http://localhost:4173/sub/portal/app/dashboard.php?view=workbook']);assert.equal(document.body.inert,false,'canceling beforeunload must leave the current form usable');
  await nav.navigate('?view=profile',{replace:true});assert.equal(documentVisits.at(-1)[0],'replace');assert.equal(rendered.length,0);
  dirty=false;approved=true;await nav.navigate('?view=workbook');assert.equal(pointer,1);assert.equal(rendered.length,1);assert.equal(document.body.inert,false);
  await Promise.all([nav.navigate('?view=files'),nav.navigate('?view=profile')]);assert.deepEqual(rendered,['?view=workbook','?view=files','?view=profile']);assert.equal(pointer,3);
  dirty=true;approved=false;hist.go(-1);await new Promise(r=>setTimeout(r,5));assert.equal(pointer,3);assert.equal(rendered.length,3);assert.match(loc.href,/view=profile$/);
  dirty=false;hist.go(-1);await new Promise(r=>setTimeout(r,10));assert.equal(pointer,2);assert.equal(rendered.at(-1),'?view=files');assert.deepEqual(positions.at(-1),[0,120]);
  await nav.navigate('?view=workbook&section=travel');assert.deepEqual(positions.at(-1),[0,444],'section navigation must preserve the workbook target position');
 }finally{for(const n of names){if(previous[n])Object.defineProperty(globalThis,n,previous[n]);else delete globalThis[n];}}
});
