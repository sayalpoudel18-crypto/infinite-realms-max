// Separate browser-only preview: never call cloud storage. Preserve the last
// working snapshot when a new preview release first changes a campaign.
import {createHash} from './browser-crypto.js';
import {releaseVersion} from './build-info.js';
export function vault(){return {seal:(_id,state)=>JSON.stringify(state),open:(_id,text)=>JSON.parse(text)};}
export function redisStore(){throw Error('Cloud storage is disabled in this preview');}
const prefix='irm-browser-record-v1:';
const read=id=>JSON.parse(localStorage.getItem(prefix+id)||'null');
const put=(id,row)=>localStorage.setItem(prefix+id,JSON.stringify(row));
const campaignId=(world,key)=>createHash('sha256').update(world+':'+key).digest('hex');
const versionOf=row=>row.version||'0.9.125-local.1';
const snapshotOf=row=>({revision:row.revision,record:row.record,version:versionOf(row)});
const locked=fn=>{
  if(!navigator.locks)throw Error('A current browser with safe save support is required.');
  return navigator.locks.request('irm-browser-engine-v1',fn);
};
export const browserStore={
  read(id,request='load'){
    const row=read(id);
    if(!row)return {};
    if(row.deleted)return {deleted:true};
    return {record:row.record,receipt:row.receipts?.[request]};
  },
  commit(id,revision,request,record,receipt){
    const row=read(id);
    if(row?.deleted||(row?.revision??-1)!==revision||Object.hasOwn(row?.receipts??{},request))return false;
    const receipts=Object.fromEntries([...Object.entries(row?.receipts??{}),[request,receipt]].slice(-128));
    const prior=row?.record && versionOf(row)!==releaseVersion?snapshotOf(row):row?.prior;
    put(id,{revision:revision+1,record,receipts,version:releaseVersion,...(prior?{prior}:{})});
    return true;
  },
  erase(id,revision){
    const row=read(id);
    if(!row)return -1;
    if(row.deleted)return 1;
    if(row.revision!==revision)return 0;
    put(id,{deleted:true});
    return 1;
  }
};
export async function getLocalSnapshot(world,key,previous=false){
  return locked(()=>{
    const row=read(campaignId(world,key));
    if(!row||row.deleted)throw Error('This local playthrough was not found.');
    const snapshot=previous?row.prior:snapshotOf(row);
    if(!snapshot)throw Error('No older-version checkpoint is saved yet. Download the current backup instead.');
    return snapshot;
  });
}
export async function installLocalSnapshot(world,key,snapshot,stillOpening){
  return locked(()=>{
    if(!stillOpening())return false;
    const id=campaignId(world,key);
    if(read(id))throw Error('A save with this identity already exists. Nothing was overwritten.');
    put(id,{...snapshot,receipts:{}});return true;
  });
}
export async function discardLocalImport(world,key){
  return locked(()=>localStorage.removeItem(prefix+campaignId(world,key)));
}
