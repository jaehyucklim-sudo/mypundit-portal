import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';

// Revalidate metadata on each request so local edits are visible immediately.
export function createStaticReader({maxBytes=64*1024*1024}={}){
 const cache=new Map();let totalBytes=0;
 return async file=>{
  const meta=await stat(file),version=[meta.size,meta.mtimeMs,meta.ctimeMs].join(':');
  const old=cache.get(file);if(old?.version===version)return old;
  const data=await readFile(file),entry={version,data,etag:'"'+createHash('sha256').update(data).digest('base64url')+'"'};
  if(old){totalBytes-=old.data.length;cache.delete(file);}
  if(data.length<=maxBytes){
   while(totalBytes+data.length>maxBytes&&cache.size){const key=cache.keys().next().value;totalBytes-=cache.get(key).data.length;cache.delete(key);}
   cache.set(file,entry);totalBytes+=data.length;
  }
  return entry;
 };
}
