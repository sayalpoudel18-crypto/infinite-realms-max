// Separate, explicitly browser-only preview. Never read or call cloud storage.
// The original online build and its AES vault remain unchanged.
export function vault(){return {seal:(_id,state)=>JSON.stringify(state),open:(_id,text)=>JSON.parse(text)};}
export function redisStore(){throw Error('Cloud storage is disabled in this preview');}
const prefix='irm-browser-record-v1:';
const read=id=>JSON.parse(localStorage.getItem(prefix+id)||'null');
const put=(id,row)=>localStorage.setItem(prefix+id,JSON.stringify(row));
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
    put(id,{revision:revision+1,record,receipts});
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
