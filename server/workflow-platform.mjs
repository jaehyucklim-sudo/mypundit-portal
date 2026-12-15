// Filesystem and crypto primitives for the local Node server.
// The Pages build supplies a browser-only implementation of this interface.
import {createHash, randomBytes, scryptSync, timingSafeEqual} from 'node:crypto';
import {mkdir, readFile, writeFile, rename} from 'node:fs/promises';
import {resolve} from 'node:path';
export {extname} from 'node:path';
export {randomUUID} from 'node:crypto';

export const randomHex = size => randomBytes(size).toString('hex');
export const bytesOf = data => Buffer.from(data);
export const digest = data => createHash('sha256').update(data).digest('hex');
export const sessionId = token => digest(String(token));
export function hash(password) {
  const salt = randomHex(16);
  return salt + ':' + scryptSync(password, salt, 32).toString('hex');
}
export function matches(password, encoded) {
  try {
    const [salt, key] = encoded.split(':');
    return timingSafeEqual(Buffer.from(key,'hex'), scryptSync(password,salt,32));
  } catch { return false; }
}

export async function loadState(directory) {
  await mkdir(resolve(directory,'files'), {recursive:true});
  try { return JSON.parse(await readFile(resolve(directory, 'state.json'),'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}
export async function saveState(directory, state) {
  const target = resolve(directory, 'state.json');
  await writeFile(target + '.tmp', JSON.stringify(state), 'utf8');
  await rename(target + '.tmp', target);
}
export const loadBytes = (directory,name) => readFile(resolve(directory,'files',name));
export const saveBytes = (directory,name,data) => writeFile(resolve(directory,'files',name),data);
