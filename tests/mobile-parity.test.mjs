import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createWorkflow} from '../server/workflow.mjs';
const seed=JSON.parse(await readFile(new URL('../public/workflow-seed.json',import.meta.url),'utf8'));
const password='MobileParity!2026';
const mask=v=>'\u2022'.repeat(4)+String(v).slice(-4);
test('customer masked account edits preserve original identifiers after deleting another row',async()=>{
 const e=await createWorkflow({seed,defaultPassword:password});const token=(await e.api('login',{login:'bomoon1234@gmail.com',password})).token;
 const params={case_id:35,person_id:80,tax_year:2026,section_key:'financial'};
 const raw=await e.api('workbook',{...params,reveal:1},token),shown=await e.api('workbook',params,token);
 assert.equal(shown.body.rows[0].account_number,mask(raw.body.rows[0].account_number));
 shown.body.rows.shift();shown.body.rows[0].maximum='98765';
 let saved=await e.api('workbook_save',{...params,revision:shown.revision,body:shown.body},token);
 assert.equal(saved.body.rows[0].account_number,mask(raw.body.rows[1].account_number));
 saved=await e.api('workbook',{...params,reveal:1},token);
 assert.equal(saved.body.rows[0].account_number,raw.body.rows[1].account_number);
 assert.equal(saved.body.rows[1].account_number,raw.body.rows[2].account_number);
 assert.equal(saved.body.rows[0].maximum,'98765');
 const next=await e.api('workbook',params,token);next.body.rows[0].account_number='NEW-ACCOUNT-1234';
 await e.api('workbook_save',{...params,revision:next.revision,body:next.body},token);
 assert.equal((await e.api('workbook',{...params,reveal:1},token)).body.rows[0].account_number,'NEW-ACCOUNT-1234');
});
test('copying masked primary bank details to spouse stores the original bank identifiers',async()=>{
 const e=await createWorkflow({seed,defaultPassword:password});const token=(await e.api('login',{login:'bomoon1234@gmail.com',password})).token;
 const base={case_id:35,tax_year:2026,section_key:'personal'};
 const primary=await e.api('workbook',{...base,person_id:80,reveal:1},token),spouse=await e.api('workbook',{...base,person_id:81},token);
 spouse.body.rows[0]._copy_bank=true;
 for(const key of ['routing_number','account_number'])spouse.body.rows[0][key]=mask(primary.body.rows[0][key]);
 await e.api('workbook_save',{...base,person_id:81,revision:spouse.revision,body:spouse.body},token);
 const saved=await e.api('workbook',{...base,person_id:81,reveal:1},token);
 for(const key of ['routing_number','account_number'])assert.equal(saved.body.rows[0][key],primary.body.rows[0][key]||'');
});
test('saved document catalog rows lose draft state and remain hideable across reloads',async()=>{
 const e=await createWorkflow({seed,defaultPassword:password}),token=(await e.api('login',{login:'admin',password})).token;
 const catalog=await e.api('catalog',{},token);catalog.documents.unshift({name:'Mobile test document',draft:true});
 const saved=await e.api('catalog_save',catalog,token);const doc=saved.documents[0];assert.ok(doc.id);assert.equal(doc.draft,undefined);
 saved.documents[0].hidden=true;await e.api('catalog_save',saved,token);
 const reopened=await e.api('catalog',{},token);assert.equal(reopened.documents[0].hidden,true);assert.equal(reopened.documents[0].id,doc.id);
 reopened.documents[0].hidden=false;await e.api('catalog_save',reopened,token);assert.equal((await e.api('catalog',{},token)).documents[0].hidden,false);
});
test('logout from a case page invalidates only that session without rolling it back during audit',async()=>{
 const e=await createWorkflow({seed,defaultPassword:password}),customer=(await e.api('login',{login:'bomoon1234@gmail.com',password})).token,admin=(await e.api('login',{login:'admin',password})).token;
 await e.api('logout',{case_id:35},customer,'',{key:'case-page-logout'});
 await assert.rejects(e.api('session',{},customer),error=>error.status===401);
 assert.equal((await e.api('session',{},admin)).actor.role,'ADMIN');
});
