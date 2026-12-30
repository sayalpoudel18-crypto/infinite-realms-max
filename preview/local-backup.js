import {CUSTOM_SUPPLIES} from './custom-setup.js';
import {rootVariantById} from './worlds.js';
import {getLocalSnapshot} from './engine/lib/store.js';
const type='infinite-realms-local-backup',version=1;
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const aad=encoder.encode(type+':v'+version);
const worldId=/^(?:[htnvas]|[tnvas]-full|p(?:[1-9]|1[0-4])|c-[a-f0-9]{32})$/;
export const backupLimit=2_000_000;
const invalid=()=>Error('Choose a valid Infinite Realms browser-only backup. Online transfer files cannot be restored here.');
const isObject=v=>v&&typeof v==='object'&&!Array.isArray(v);
const to64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);};
const from64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const newKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
function canonical(input){
  if(!isObject(input)||typeof input.world!=='string'||!(worldId.test(input.world)||rootVariantById(input.world)))throw invalid();
  const data={world:input.world};
  if(input.world.startsWith('c-')){
    if(!isObject(input.custom))throw invalid();
    data.custom={};
    for(const [k,n] of Object.entries({genre:50,setting:60,hero:30,companion:30,goal:120})){
      if(typeof input.custom[k]!=='string'||input.custom[k].length>n)throw invalid();
      data.custom[k]=input.custom[k];
    }
    if(input.custom.title!==undefined){
      if(typeof input.custom.title!=='string'||input.custom.title.length>60)throw invalid();
      data.custom.title=input.custom.title;
    }
    if(input.custom.opening!==undefined){
      if(typeof input.custom.opening!=='string'||input.custom.opening.length>400)throw invalid();
      data.custom.opening=input.custom.opening;
    }
    for(const [k,n] of Object.entries({keepsake:40,keepsakeNote:240})){
      if(input.custom[k]!==undefined){
        if(typeof input.custom[k]!=='string'||input.custom[k].length>n)throw invalid();
        data.custom[k]=input.custom[k];
      }
    }
    if(input.custom.supplies!==undefined){
      if(typeof input.custom.supplies!=='string'||!Object.hasOwn(CUSTOM_SUPPLIES,input.custom.supplies))throw invalid();
      data.custom.supplies=input.custom.supplies;
    }
  }
  const s=input.snapshot;
  if(!isObject(s)||!Number.isSafeInteger(s.revision)||s.revision<0||typeof s.record!=='string'||s.record.length>1_000_000||typeof s.version!=='string'||!/^\d+\.\d+\.\d+(?:-local\.\d+)?$/.test(s.version))throw invalid();
  let parsed;try{parsed=JSON.parse(s.record);}catch{throw invalid();}
  if(!isObject(parsed)||parsed.revision!==s.revision||!isObject(parsed.state)||!isObject(parsed.hidden)||
    !Number.isSafeInteger(parsed.state.turn)||parsed.state.turn<0||typeof parsed.state.location!=='string'||
    !isObject(parsed.state.stats)||!Array.isArray(parsed.turns)||parsed.turns.length>40||
    !parsed.turns.every(t=>isObject(t)&&['player','gm'].includes(t.who)&&typeof t.text==='string'))throw invalid();
  return {...data,snapshot:{revision:s.revision,record:s.record,version:s.version}};
}
async function passwordKey(passphrase,salt){
  if(typeof passphrase!=='string'||passphrase.length<10||passphrase.length>128)throw Error('Use a passphrase with 10 to 128 characters.');
  if(!crypto.subtle)throw Error('Use a secure HTTPS page.');
  const raw=await crypto.subtle.importKey('raw',encoder.encode(passphrase),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function createBackup(input,passphrase){
  if(!/^[a-f0-9]{64}$/.test(input.key))throw invalid();
  const snapshot=await getLocalSnapshot(input.world,input.key,input.previous===true);
  const data=canonical({...input,snapshot});
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await passwordKey(passphrase,salt);
  const payload=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},key,encoder.encode(JSON.stringify(data)));
  const file=JSON.stringify({type,version,salt:to64(salt),iv:to64(iv),payload:to64(new Uint8Array(payload))});
  if(file.length>backupLimit)throw Error('This backup exceeds the allowed file size.');
  return file;
}
export async function readBackup(source,passphrase){
  if(typeof source!=='string'||source.length>backupLimit)throw invalid();
  let file,salt,iv,payload;
  try{
    file=JSON.parse(source);
    if(file.type!==type||file.version!==version||[file.salt,file.iv,file.payload].some(v=>typeof v!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(v)))throw invalid();
    salt=from64(file.salt);iv=from64(file.iv);payload=from64(file.payload);
    if(salt.length!==16||iv.length!==12||payload.length<16||payload.length>1_500_000)throw invalid();
  }catch{throw invalid();}
  const key=await passwordKey(passphrase,salt);let plain;
  try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad},key,payload);}
  catch{throw Error('The passphrase is wrong, or the backup was changed. No save was imported.');}
  return {...canonical(JSON.parse(decoder.decode(plain))),key:newKey()};
}
