import {mkdir,copyFile,readdir,stat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const out=resolve('dist/client');await mkdir(out,{recursive:true});
const jobs=[];async function collect(from,to){await mkdir(to,{recursive:true});for(const e of await readdir(from,{withFileTypes:true})){const a=join(from,e.name),b=join(to,e.name);if(e.isDirectory())await collect(a,b);else jobs.push([a,b]);}}
jobs.push(['index.html',join(out,'index.html')]);await collect('src',join(out,'src'));await collect('public',out);
let copied=0,skipped=0;await Promise.all(Array.from({length:8},async()=>{while(jobs.length){const [a,b]=jobs.pop(),src=await stat(a);let dest;try{dest=await stat(b);}catch{}if(dest&&dest.size===src.size&&dest.mtimeMs>=src.mtimeMs){skipped++;continue;}await copyFile(a,b);copied++;}}));console.log(JSON.stringify({out,copied,skipped}));
