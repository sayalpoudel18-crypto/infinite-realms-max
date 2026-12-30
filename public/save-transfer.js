import {CUSTOM_SUPPLIES} from './custom-setup.js';
import {rootVariantById} from './worlds.js';
const type = 'infinite-realms-save';
const version = 1;
const utf8 = new TextEncoder();
const decoder = new TextDecoder('utf-8', {fatal: true});
const aad = utf8.encode(type + ':v' + version);
const to64 = bytes => btoa(String.fromCharCode(...bytes));
const from64 = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));
const gameId = /^(?:[htnvas]|[tnvas]-full|p(?:[1-9]|1[0-4])|c-[a-f0-9]{32})$/;
const capability = /^[a-f0-9]{64}$/;
export const backupLimit = 20_000;

function canonical(payload) {
  if (!payload || typeof payload.world !== 'string' || !(gameId.test(payload.world)||rootVariantById(payload.world)) ||
      typeof payload.key !== 'string' || !capability.test(payload.key)) throw Error('This campaign backup is not supported.');
  const data = {world: payload.world, key: payload.key};
  if (data.world.startsWith('c-')) {
    const custom = payload.custom;
    if (!custom || typeof custom !== 'object' || Array.isArray(custom)) throw Error('The custom adventure details are missing.');
    data.custom = {};
    for (const [field, max] of Object.entries({genre:50, setting:60, hero:30, companion:30, goal:120})) {
      const v = custom[field];
      if (typeof v !== 'string' || v.length > max) throw Error('The custom adventure details are invalid.');
      data.custom[field] = v;
    }
    // Older encrypted transfers have no title field. A titled adventure needs
    // its title to reconstruct the same world ID, so preserve it when present.
    if (custom.title !== undefined) {
      if (typeof custom.title !== 'string' || custom.title.length > 60) throw Error('The custom adventure details are invalid.');
      data.custom.title = custom.title;
    }
    if (custom.opening !== undefined) {
      if (typeof custom.opening !== 'string' || custom.opening.length > 400) throw Error('The custom adventure details are invalid.');
      data.custom.opening = custom.opening;
    }
    for(const [field,max] of Object.entries({keepsake:40,keepsakeNote:240})){
      if(custom[field]!==undefined){
        if(typeof custom[field]!=='string'||custom[field].length>max)throw Error('The custom adventure details are invalid.');
        data.custom[field]=custom[field];
      }
    }
    if(custom.supplies!==undefined){
      if(typeof custom.supplies!=='string'||!Object.hasOwn(CUSTOM_SUPPLIES,custom.supplies))throw Error('The custom adventure details are invalid.');
      data.custom.supplies=custom.supplies;
    }
  }
  return data;
}

async function passwordKey(passphrase, salt) {
  if (typeof passphrase !== 'string' || passphrase.length < 10 || passphrase.length > 128) throw Error('Use a passphrase with 10 to 128 characters.');
  if (!globalThis.crypto?.subtle) throw Error('This browser needs a secure HTTPS page to handle save backups.');
  const importKey = await crypto.subtle.importKey('raw', utf8.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2', salt, iterations:310000, hash:'SHA-256'},
    importKey, {name:'AES-GCM',length:256}, false, ['encrypt','decrypt']);
}

export async function createBackup(payload, passphrase) {
  const data = canonical(payload);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await passwordKey(passphrase, salt);
  const encrypted = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad}, key, utf8.encode(JSON.stringify(data)));
  return JSON.stringify({type,version,salt:to64(salt),iv:to64(iv),payload:to64(new Uint8Array(encrypted))});
}

export async function readBackup(source, passphrase) {
  const invalid = () => Error('That is not an Infinite Realms save backup.');
  if (typeof source !== 'string' || source.length > backupLimit) throw invalid();
  let file, salt, iv, bytes;
  try {
    file = JSON.parse(source);
    if (file.type !== type || file.version !== version ||
        [file.salt,file.iv,file.payload].some(x => typeof x !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(x))) throw invalid();
    salt = from64(file.salt); iv = from64(file.iv); bytes = from64(file.payload);
    if (salt.length !== 16 || iv.length !== 12 || bytes.length < 16 || bytes.length > 3000) throw invalid();
  } catch { throw invalid(); }
  const key = await passwordKey(passphrase, salt);
  let decrypted;
  try { decrypted = await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad}, key, bytes); }
  catch { throw Error('The passphrase is wrong, or the backup was changed. No save was imported.'); }
  return canonical(JSON.parse(decoder.decode(decrypted)));
}
