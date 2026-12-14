import {readFile,writeFile} from 'node:fs/promises';
import {resolveScreen} from '../src/routes.js';
import assert from 'node:assert/strict';
const manifest=JSON.parse(await readFile(new URL('../public/pages/manifest.json',import.meta.url),'utf8'));
const pages=new Set(manifest.map(p=>p.name)),urls=new Set();
for(const p of manifest){if(p.url)urls.add(p.url);const html=await readFile(new URL('../public/pages/'+p.name+'.html',import.meta.url),'utf8');for(const match of html.matchAll(/href="([^"]+)"/g)){const raw=match[1].replaceAll('&amp;','&');try{const url=new URL(raw,'https://fdk9.website.ne.kr');if(url.hostname==='fdk9.website.ne.kr'&&url.pathname.includes('/sub/portal/')&&url.pathname.endsWith('.php')&&!url.pathname.endsWith('portal_file2.php'))urls.add(url.href);}catch{}}}
const missing=[],routes=[];for(const href of urls){const u=new URL(href);const screen=resolveScreen(u,manifest);if(!pages.has(screen))missing.push({url:u.pathname+u.search,screen});else routes.push({url:u.pathname+u.search,screen});}
assert.equal(resolveScreen(new URL('https://fdk9.website.ne.kr/sub/portal/app/find-id.php'),manifest),'find-id');
assert.equal(resolveScreen(new URL('https://fdk9.website.ne.kr/sub/portal/app/dashboard.php?view=workbook&case_id=27&section=statement'),manifest),'customer-27-workbook-statement');
assert.equal(resolveScreen(new URL('https://fdk9.website.ne.kr/sub/portal/admin/index.php?view=account&user_id=15'),manifest),'admin-account-15');
const report={pages:pages.size,links:urls.size,missing,routes};await writeFile(new URL('../qa/route-audit.json',import.meta.url),JSON.stringify(report,null,2));
console.log(JSON.stringify({pages:pages.size,links:urls.size,missing},null,2));
await writeFile(new URL('../public/qa-routes.json',import.meta.url),JSON.stringify(routes));
