import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access,readdir} from 'node:fs/promises';
import {createWorkflow} from '../dist/github-pages/mypundit-portal/server/workflow.mjs';
import {isLocalPage} from '../dist/github-pages/mypundit-portal/src/navigation.js';
import {workbookExcel,usersExcel} from '../dist/github-pages/mypundit-portal/server/excel.mjs';
const root = 'dist/github-pages/mypundit-portal/';
const read = name => readFile(root+name,'utf8');
const seed = JSON.parse(await read('workflow-seed.json'));
const origin = 'https://jaehyucklim-sudo.github.io';
const base = '/mypundit-portal/';
const account = (app,login) => app.api('login',{login,password:'MypunditLocal!2026'});

test('only review assets and public seed reach the Pages root',async () => {
  const allowed = ['.nojekyll','downloads','external','index.html','local-mail.html','pages','portal-date2.js','review','server','src','sub','uploaded','vendor','workbook-seed.json','workflow-seed.json'];
  assert.deepEqual((await readdir(root)).filter(x=>x!=='desktop.ini').sort(),allowed.sort());
  assert.deepEqual((await readdir(root+'server')).sort(),['excel.mjs','quote-email-templates.mjs','validation.mjs','workflow-platform.mjs','workflow.mjs']);
  assert(!seed.sessions && !seed.requests && !seed.resets);
  assert(!seed.users.some(u => u.password || u.password_hash));
  assert.equal(seed.mail.length,0);
  assert((await read('pages/login.html')).includes(base+'review/fonts/pretendard.css'));
  assert.equal((await readdir(root+'review/fonts')).filter(f=>f.endsWith('.woff2')).length,9);
  await access(root+'review/fonts/LICENSE.txt');
  assert.match(await read('pages/login.html'),/공개 검토용 로그인/);
  assert.match(await read('src/local-api.js'),/await reviewFetch/);
  for (const path of ['admin/index','admin/customer-detail','admin/customer-cases','app/dashboard','app/index','app/find-id','app/find-pw']) {
    const html = await read('sub/portal/'+path+'.html');
    assert(html.includes('src="'+base+'src/main.js"'));
  }
  for (const file of ['src/main.js','pages/login.html','pages/admin-settings-staff.html']) {
    assert.doesNotMatch(await read(file),/["']\/(sub|src|pages|uploaded|vendor)\//);
  }
  assert(isLocalPage(base+'sub/portal/admin/index.html?view=settings&tab=email',origin+base));
  await access(root+'sub/portal/fonts/Pretendard-Regular.woff2');
});
test('browser workflow, editing, session restoration and customer access',async () => {
  let app = await createWorkflow({seed,portalOrigin:origin});
  await assert.rejects(app.api('quote_email_templates'),e=>e.status===401);
  const {token} = await account(app,'admin');
  const library = await app.api('quote_email_templates',{},token);
  assert.equal(library.items.length,6);
  const draft = library.items.find(item=>item.id==='notification-draft-complete');
  assert(draft);
  await app.api('quote_email_template_manage',{...draft,mode:'save',name:'단계 확인',step_count:'4',step_4_title:'검토',step_4_body:'추가 안내',library_revision:library.revision},token,'',{key:'review-save'});
  const state=app.exportState();
  app = await createWorkflow({seed:state,portalOrigin:origin});
  const templates = await app.api('quote_email_templates',{},token);
  assert(templates.items.some(item=>item.name==='단계 확인' && item.step_count==='4' && item.step_4_body==='추가 안내'));
  const users = await app.api('users',{},token);
  assert(usersExcel(users).byteLength > 100);
  const {token:customer} = await account(app,'bomoon1234@gmail.com');
  const cases = await app.api('cases',{},customer);
  assert(cases.length);
  assert(workbookExcel(state.cases[cases[0].id]).byteLength > 100);
  await assert.rejects(app.api('quote_email_templates',{},customer),e=>e.status===403);
  await app.api('logout',{},token);
  await assert.rejects(app.api('session',{},token),e=>e.status===401);
});
