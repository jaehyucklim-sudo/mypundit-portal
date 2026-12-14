import {createLocalHandler} from '../server/http.mjs';
import {createServer} from 'node:http';
import {createStaticReader} from '../server/static.mjs';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const project=resolve(fileURLToPath(new URL('..',import.meta.url)));
const args=process.argv.slice(2);const arg=(n,d)=>args.includes(n)?args[args.indexOf(n)+1]:d;
const port=Number(arg('--port','4173'));const host=arg('--host','127.0.0.1');const built=args.includes('--preview');
const root=built?resolve(project,'dist/client'):project;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.woff':'font/woff','.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','.pdf':'application/pdf'};
const localHandler=await createLocalHandler(project);
const readStatic=createStaticReader(),resolvedFiles=new Map();
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');if(await localHandler(req,res,url))return;
 if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);return res.end('Local prototype: no production API.');}
 const path=decodeURIComponent(new URL(req.url,'http://local').pathname);
 if(path.startsWith('/.local-data')||path.startsWith('/server')||path.startsWith('/reference')){res.writeHead(403);return res.end();}
 const entry=path==='/'||path==='/admin'||path==='/customer'||path.endsWith('.php');
 let file=entry?resolve(root,'index.html'):resolvedFiles.get(path)||resolve(root,'.'+path);
 if(!file.startsWith(root+sep)){res.writeHead(403);return res.end();}
 let asset;try{asset=await readStatic(file);}catch(error){
  if(entry||built||error.code!=='ENOENT')throw error;
  resolvedFiles.delete(path);file=resolve(root,'public','.'+path);
  if(!file.startsWith(root+sep)){res.writeHead(403);return res.end();}
  asset=await readStatic(file);
 }
 if(!entry)resolvedFiles.set(path,file);
 const headers={'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':entry?'no-store':'private, no-cache','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self' https://t1.kakaocdn.net; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-src 'self' blob: https://postcode.map.daum.net https://postcode.map.kakao.com http://postcode.map.kakao.com http://postcode.map.daum.net; object-src 'none'; form-action 'self'"};
 // Sandboxed email previews have an opaque origin; allow only these public font assets.
 if(/^\/sub\/portal\/fonts\/Pretendard-(Regular|Bold)\.woff2$/.test(path))headers['Access-Control-Allow-Origin']='*';
 if(!entry){headers.ETag=asset.etag;if(String(req.headers['if-none-match']||'').split(',').map(x=>x.trim().replace(/^W\//,'')).some(x=>x===asset.etag||x==='*')){res.writeHead(304,headers);return res.end();}}
 res.writeHead(200,{...headers,'Content-Length':asset.data.length});res.end(req.method==='HEAD'?undefined:asset.data);
 }catch{res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('파일을 찾을 수 없습니다.');}});
server.listen(port,host,()=>console.log(`My Pundit local: http://${host}:${port}`));
