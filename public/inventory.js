// Shared by the server's read-only inventory answers and the player's menu.
// Group only names actually carried; no world definitions or hidden clues.
const labelKey=name=>String(name??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase().replace(/[’‘]/g,"'");
export function inventoryEntries(state){
  const entries=new Map();
  for(const item of Array.isArray(state?.inventory)?state.inventory:[]){
    if(typeof item?.name!=='string'||!item.name.trim()||!Number.isSafeInteger(item.qty)||item.qty<=0)continue;
    const key=labelKey(item.name);
    const prior=entries.get(key);
    if(prior){const sum=prior.qty+item.qty;if(Number.isSafeInteger(sum))prior.qty=sum;}
    else entries.set(key,{name:item.name.trim(),qty:item.qty});
  }
  return [...entries.values()];
}
export const inventoryLine=item=>item.name+' ×'+item.qty;
