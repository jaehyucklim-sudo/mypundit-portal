// Build an isolated static review copy. Never read a working portal's .local-data.
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile,readFile,copyFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {initializeEmailTemplates} from '../server/quote-email-templates.mjs';

const base = '/mypundit-portal';
const out = 'dist/github-pages' + base;
const release = execFileSync('git',['rev-parse','--short=12','HEAD'],{encoding:'utf8'}).trim();
const stamp = '?v=' + release;

// Pages keeps files for ten minutes. Tie each module graph and its templates to the same revision.
function versioned(path,content) {
  if (/^(src|review|server)\/.*\.m?js$/.test(path)) {
    content = content.replace(/((?:\bfrom\s*|\bimport\s*\(?\s*)["']\.{1,2}\/[\w./-]+\.m?js)(["'])/g,'$1'+stamp+'$2');
    if (path === 'src/main.js') {
      content = patch(content,"/pages/manifest.json'", "/pages/manifest.json"+stamp+"'");
      content = patch(content,"/pages/'+n+'.html'", "/pages/'+n+'.html"+stamp+"'");
    }
    if (path === 'review/api.js') content = patch(content,"../workflow-seed.json'", "../workflow-seed.json"+stamp+"'");
  }
  if (path.endsWith('.html')) {
    content = content.replace(/(<script\b[^>]*\bsrc="[^"]+\.js)"/g,'$1'+stamp+'"');
    if (path==='index.html') content = content.replaceAll('./sub/portal/app/index.html','./sub/portal/app/index.html'+stamp);
  }
  return content;
}
const paths = execFileSync('git',['ls-files','-z','public','src'],{encoding:'utf8'}).split('\0')
  .filter(name => /^(?:src\/.*\.(?:js|css)|public\/(?:(?:pages|sub|external|uploaded|downloads|vendor)\/.+|workbook-seed\.json|portal-date2\.js|local-mail\.html))$/.test(name));
paths.push(...execFileSync('git',['ls-files','-z','review/fonts'],{encoding:'utf8'}).split('\0').filter(Boolean));
paths.push('server/workflow.mjs','server/validation.mjs','server/excel.mjs','server/quote-email-templates.mjs',
           'review/workflow-platform.mjs','review/api.js','review/file.js','review/accounts.js','review/demo-verifiers.js','review/shared.js');
const output = path => join(out,path);
const directories = new Map();
async function prepare(path) {
  const dir = dirname(output(path));
  if (!directories.has(dir)) directories.set(dir,mkdir(dir,{recursive:true}));
  await directories.get(dir);
}
async function save(path,body) {
  await prepare(path);
  await writeFile(output(path),versioned(path,body));
}
function patch(text,before,after) {
  if (!text.includes(before)) throw Error('Review build entry changed: ' + before);
  return text.replace(before,after);
}
// Scope root-relative portal assets to the GitHub project. Preserve ./ and ../ module paths.
function rebase(text) {
  return text.replaceAll('/external/cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css',base+'/review/fonts/pretendard.css')
    .replaceAll('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css',base+'/review/fonts/pretendard.css')
    .replace(/https?:\/\/fdk9\.website\.ne\.kr(?=\/sub\/|\/uploaded\/)/g,'')
    .replace(/(^|["'\x60(=\s])\/(?=(?:sub|src|external|uploaded|vendor|pages|downloads)\/|(?:portal-date2\.js|workbook-seed\.json|local-mail\.html)\b)/gm,'$1'+base+'/')
    .replace(/\.php\b/g,'.html');
}
function render(path,text) {
  if (path === 'src/navigation.js') {
    text = patch(text,'/^\\/sub\\/portal\\/(admin|app)\\/.+\\.php$/',
        '/^\\/'+base.slice(1)+'\\/sub\\/portal\\/(admin|app)\\/.+\\.html$/');
  }
  if (path === 'src/main.js') {
    text = patch(text,'if(e.status===401){window.location.replace(',
      "if(e.status===401){sessionStorage.setItem('mypundit-portal:next',location.href);window.location.replace(");
  }
  if (path === 'src/office-runtime.js') {
    text = "import {setUpAccountForm} from '../review/accounts.js';\nimport {customerPassword} from '../review/api.js';\n"+patch(text,
      "bindForm('office-account2',async v=>",
      "if (!u) setUpAccountForm(document.getElementById('office-account2'),customerForm,customerForm ? await customerPassword() : '');\n  bindForm('office-account2',async v=>");
  }
  if (path === 'server/workflow.mjs') {
    text = patch(text,"defaultPassword='MypunditLocal!2026'","defaultPassword=null");
  }
  if (path === 'src/app-runtime.js') {
    text = "import {loginTarget} from '../review/api.js';\n" + patch(text,
      "base+(result.actor.role==='CUSTOMER'?'app/dashboard.php'+quote:'admin/index.php')",
      'loginTarget(result.actor.role,base,quote)');
  }
  if (path === 'src/local-api.js') {
    text = "import {reviewFetch,downloads} from '../review/api.js';\n"+patch(text,
      "await fetch('/local-api?'", "await reviewFetch('/local-api?'");
    text = patch(text,'export function wireLocalDownloads(){','export function wireLocalDownloads(){\n downloads();');
  }
  if (['src/client-runtime.js','src/workbook-original.js'].includes(path)) {
    text = "import {fileResponse} from '../review/api.js';\n"+patch(text,'await fetch(fileUrl(', 'await fileResponse(fileUrl(');
  }
  if (path === 'server/excel.mjs') {
    text = patch(text,'../public/vendor/xlsx.mjs','../vendor/xlsx.mjs').replaceAll("type:'buffer'","type:'array'");
  }
  if (path === 'local-mail.html') text = text.replace('/sub/portal/css/app-common.css',base+'/review/fonts/pretendard.css');
  if (path === 'pages/login.html') {
    text = patch(text,'<h2>로그인</h2>','<h2>공개 검토용 로그인</h2>');
    text = text.replace(/<div class="login-help">[\s\S]*?<\/div>/,
      '<div class="login-help"><p class="login-help-contact">관리자 <strong>admin</strong> · 고객 <strong>bomoon1234@gmail.com</strong><br>기존 고객은 등록한 이메일로 로그인할 수 있습니다.</p><p class="login-help-contact">전달받은 공통 테스트 비밀번호를 입력해 주세요.<br>테스트 고객, 견적, 이메일 템플릿은 함께 사용합니다.<br>실제 개인정보나 비밀번호는 입력하지 마세요.</p></div>');
  }
  return rebase(text);
}

// Only previously published test fixtures and reviewed, reusable template copy.
const seed = JSON.parse(await readFile('public/workflow-seed.json','utf8'));
if (seed.users.some(u=>u.password_hash || u.password) || seed.sessions || seed.resets || seed.requests)
  throw Error('Review seed must not contain user credentials or sessions');
seed.mail = [];
initializeEmailTemplates(seed);
const copy = JSON.parse(await readFile('review/templates.json','utf8'));
for (const item of seed.quote_email_templates.items) Object.assign(item,copy[item.id]);
await save('workflow-seed.json',rebase(JSON.stringify(seed)));
const entry = rebase((await readFile('index.html','utf8')).replace('로컬 검토본','공개 검토본'));
const routes = [
  'admin/index','admin/customer-detail','admin/customer-cases',
  'app/index','app/dashboard','app/find-id','app/find-pw',
  'app/personal-primary','app/personal-spouse','app/personal-dependents'
];
for (const route of routes) await save('sub/portal/'+route+'.html',entry);
await save('index.html','<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="0;url=./sub/portal/app/index.html"><title>My Pundit</title><a href="./sub/portal/app/index.html">마이펀딧 검토용 로그인</a></html>');
await save('sub/portal/portal_file2.html','<!doctype html><html lang="ko"><meta charset="utf-8"><title>마이펀딧 문서</title><body>문서를 열고 있습니다.<script type="module" src="../../review/file.js"></script></body></html>');
await save('.nojekyll','');
console.log('Building '+paths.length+' public files');
await Promise.all(Array.from({length:20},async () => {
  while (paths.length) {
    const source = paths.pop();
    const path = source.replace(/^public\//,'').replace('review/workflow-platform.mjs','server/workflow-platform.mjs');
    if (/^review\/.*\.js$/.test(path)) {
      await save(path,await readFile(source,'utf8'));
    } else if (/\.(?:js|mjs|css|html)$/.test(path) && !/^(?:(?:src\/)?vendor|external|review|sub\/portal\/js)\//.test(path)) {
      await save(path,render(path,await readFile(source,'utf8')));
    } else {
      await prepare(path);
      await copyFile(source,output(path));
    }
  }
}));
console.log('Review ready at '+out);
