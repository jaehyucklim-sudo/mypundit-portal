// Public simulation only. No password, user entry or upload is sent to GitHub.
const encoder = new TextEncoder();
const hex = array => Array.from(new Uint8Array(array), v => v.toString(16).padStart(2,'0')).join('');
export const randomHex = n => hex(crypto.getRandomValues(new Uint8Array(n)));
export const randomUUID = () => crypto.randomUUID();
export const bytesOf = value => new Uint8Array(value);
export const digest = async value => hex(await crypto.subtle.digest('SHA-256', typeof value === 'string' ? encoder.encode(value) : value));
export const sessionId = token => 'review-' + token;
export const extname = name => name.match(/\.[^./\\]+$/)?.[0] || '';

async function encode(password, salt) {
  const key = await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:150000},key,256);
  return salt + ':' + hex(bits);
}
let publicExample;
export function hash(password) {
  // All fixture accounts start with the same publicly documented demonstration password.
  if (password === 'MypunditLocal!2026') return publicExample ??= encode(password,randomHex(16));
  return encode(password,randomHex(16));
}
export async function matches(password,encoded) {
  return encoded === await encode(password,encoded.split(':')[0]);
}

const database = 'mypundit-portal:public-review:v1';
let connection;
function open() {
  return connection ??= new Promise((resolve,reject) => {
    const req = indexedDB.open(database,1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('portal');
      req.result.createObjectStore('files');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function get(table,key) {
  const db = await open();
  return new Promise((resolve,reject) => {
    const req = db.transaction(table).objectStore(table).get(key);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
}
export const revision = async () => (await get('portal','revision')) || 0;
export const loadState = async store => {
  const state = await get('portal','state');
  store.restoring = !!state;
  return state;
};
export async function loadBytes(store,name) {
  const bytes = await get('files',name);
  if (!bytes) throw Error('첨부파일이 없습니다.');
  return bytes;
}
export const saveBytes = async (store,name,bytes) => store.pending.set(name,bytes);
export async function saveState(store,state) {
  // createWorkflow normalizes on startup. Do not dirty other tabs on a simple reload.
  if (store.restoring) { store.restoring = false; return; }
  const db = await open();
  await new Promise((resolve,reject) => {
    const tx = db.transaction(['portal','files'],'readwrite');
    const portal = tx.objectStore('portal');
    const check = portal.get('revision');
    let conflict = false;
    check.onsuccess = () => {
      if ((check.result || 0) !== store.revision) {
        conflict = true;
        tx.abort();
        return;
      }
      portal.put(state,'state');
      portal.put(store.revision+1,'revision');
      for (const [name,value] of store.pending) tx.objectStore('files').put(value,name);
    };
    tx.oncomplete = () => { store.revision++; store.pending.clear(); resolve(); };
    tx.onabort = () => reject(Error(conflict ? '다른 탭에서 변경했습니다. 새로고침 후 다시 시도해 주세요.' : '브라우저에 저장할 수 없습니다. 남은 용량을 확인해 주세요.'));
  });
}
