// A small optional in-world gold sink. No real money, random loot, or advancement.
import {restHp,restEnergy} from './recovery.js';
export const balmPrice=12, qiPillPrice=16;
const pillName='Qi Recovery Pill', pillRestore=20, pillBuy='Buy Qi Recovery Pill', pillUse='Use Qi Recovery Pill';
const name='Willow Balm', price=balmPrice, heal=24;
const buy='Buy Willow Balm', use='Use Willow Balm';
const say=narration=>({narration,resolved:false});
const act=narration=>({narration,resolved:true});
const entry=item=>item?.name===name&&Number.isSafeInteger(item.qty)&&item.qty>0;
const count=s=>(s.inventory??[]).filter(entry).reduce((n,item)=>n+item.qty,0);
const unlocked=s=>(s.clues?.length??0)>=3;
function buyBlock(w,s,cost=price){
  if(s.ending)return 'This story is complete.';
  if(!unlocked(s))return 'Finish the examination and read folio seven to open the sect supply booth.';
  if(s.location!==w.setting)return 'The supply booth is at the Testing Plaza. Return there to buy balm.';
  if((s.prismOffer&&s.progression.level===3)||(s.chamberTrialOffered&&s.progression.level===6))return 'Finish the pending trial choice first.';
  if(s.stats.hp<=0)return 'Recover HP before visiting the booth.';
  if(s.stats.gold<cost)return 'You need '+cost+' gold; you have '+s.stats.gold+'.';
  return null;
}
function useBlock(s){
  if(s.ending)return 'This story is complete.';
  if(!count(s))return 'You have no Willow Balm in your inventory.';
  if(s.stats.hp>=s.stats.hpMax)return 'Your HP is full. Keep the balm for later.';
  return null;
}
const info='Willow Balm costs '+price+' in-game gold per dose, restores up to '+heal+' HP, and does not restore Qi or energy. Buying and using each take one story turn. Rest is free and restores up to '+restHp+' HP and '+restEnergy+' energy. No real money.';
export function sectSuppliesPanel(world,s){
  if(world.id!=='h'||(!unlocked(s)&&!count(s)&&!pillCount(s)))return;
  return {title:'Sect supplies',description:info,price,balance:s.stats.gold,quantity:count(s),
    recovery:Math.max(0,Math.min(heal,s.stats.hpMax-s.stats.hp)),
    buy:{command:buy,blockedBy:buyBlock(world,s)},use:{command:use,blockedBy:useBlock(s)},
    qiPill:{description:pillInfo,price:qiPillPrice,quantity:pillCount(s),recovery:Math.max(0,Math.min(pillRestore,s.stats.qiMax-s.stats.qi)),
      buy:{command:pillBuy,blockedBy:buyBlock(world,s,qiPillPrice)},use:{command:pillUse,blockedBy:pillUseBlock(s)}}};
}
const purchase=/^(?:buy|purchase)(?: (?:one|1|a))? (?:the )?willow balm$/;
const apply=/^(?:use|apply)(?: (?:one|1|a|my|the))? willow balm$/;
const pillEntry=item=>item?.name===pillName&&Number.isSafeInteger(item.qty)&&item.qty>0;
const pillCount=s=>(s.inventory??[]).filter(pillEntry).reduce((n,item)=>n+item.qty,0);
const pillInfo='Qi Recovery Pill costs '+qiPillPrice+' in-game gold and restores up to '+pillRestore+' Qi without energy cost. Buying and using each take one story turn. It cannot grant XP, change your root or advance your realm. Still Breath recovers up to 10 Qi for energy instead of gold. No real money.';
const pillBuyPattern=/^(?:buy|purchase)(?: (?:one|1|a|the))? qi (?:recovery )?pill$/;
const pillUsePattern=/^(?:use|take|consume)(?: (?:one|1|a|the|my))? qi (?:recovery )?pill$/;
const pillMention=/\bqi (?:recovery )?pills?\b/;
const pillGuide=/^(?:(?:what (?:is|does)|explain) (?:a |the )?qi (?:recovery )?pill(?: do)?|how much (?:does (?:a |one |the )?qi (?:recovery )?pill cost|(?:is|for) (?:a |one |the )?qi (?:recovery )?pill)|how much qi (?:does|will) (?:a |the )?qi (?:recovery )?pill (?:restore|recover)|where (?:can|could) i buy (?:a |the )?qi (?:recovery )?pill)$/;
const pillPossession=/^(?:do (?:i|we) (?:have|carry|own) (?:a |any |the )?|how many )qi (?:recovery )?pills?(?: (?:do (?:i|we) (?:have|carry|own)))?$/;
function pillUseBlock(s){
  if(s.ending)return 'This story is complete.';
  if((s.prismOffer&&s.progression.level===3)||(s.chamberTrialOffered&&s.progression.level===6))return 'Finish the pending trial choice first.';
  if(s.stats.hp<=0)return 'Recover HP before taking the pill.';
  if(!pillCount(s))return 'You have no Qi Recovery Pill in your inventory.';
  if(s.stats.qi>=s.stats.qiMax)return 'Your Qi is full. Keep the pill for later.';
  return null;
}
function resolvePill(world,s,intent,cmd){
  const {text,type,deferred,incompleteQuote}=intent;
  const buying=pillBuyPattern.test(cmd),using=pillUsePattern.test(cmd);
  if(pillPossession.test(cmd))return say(pillCount(s)?'You are carrying **Qi Recovery Pill ×'+pillCount(s)+'**. No time spent.':'You are not carrying a Qi Recovery Pill. No time spent.');
  if(!buying&&!using&&!pillGuide.test(cmd)&&!(pillMention.test(cmd)&&
      /^(?:(?:can|could|should|would) i |(?:do not|don't|never) |(?:if|after|before|when) .+?[, ]+|what (?:happens|would happen) if i )?(?:buy|purchase|use|take|consume)\b/.test(cmd)))return;
  if(!buying&&!using||deferred||incompleteQuote||intent.plan||text.includes('?')||['question','help','advice','plan'].includes(type))
    return say(pillInfo+' You have '+s.stats.gold+' gold and '+pillCount(s)+' Qi Recovery Pill(s). '+(buyBlock(world,s,qiPillPrice)??'The booth is open.')+' '+(pillUseBlock(s)??'You can recover '+Math.min(pillRestore,s.stats.qiMax-s.stats.qi)+' Qi now.')+' Send “Buy Qi Recovery Pill” or “Use Qi Recovery Pill” on its own. Nothing bought or used. No time spent.');
  const blocked=buying?buyBlock(world,s,qiPillPrice):pillUseBlock(s);
  if(blocked)return say(blocked+' No gold, items or time spent.');
  if(buying){
    const existing=s.inventory.find(pillEntry);if(existing)existing.qty++;else s.inventory.push({name:pillName,qty:1});
    s.stats.gold-=qiPillPrice;
    return act('At the supply booth, the apothecary gives you a small wax-sealed pill. “This settles your Qi. It will not cultivate for you.” You pay '+qiPillPrice+' in-game gold. '+s.stats.gold+' gold and '+pillCount(s)+' Qi Recovery Pill(s) remaining.');
  }
  const index=s.inventory.findIndex(pillEntry);if(--s.inventory[index].qty===0)s.inventory.splice(index,1);
  const recovered=Math.min(pillRestore,s.stats.qiMax-s.stats.qi);s.stats.qi+=recovered;
  return act('You take one Qi Recovery Pill. Its warmth settles into your existing meridians. **+'+recovered+' Qi** ('+s.stats.qi+'/'+s.stats.qiMax+'). '+pillCount(s)+' Qi Recovery Pill(s) remaining. Your realm and XP have not changed.');
}
export const supplyCommand=cmd=>purchase.test(cmd)||pillBuyPattern.test(cmd)?'buy-supply':apply.test(cmd)||pillUsePattern.test(cmd)?'use-supply':undefined;
const guide=/^(?:show(?: me)? (?:the |my )?(?:sect supplies|supply booth)|(?:sect supplies|supply booth)|(?:what (?:is|does)|explain) (?:the )?willow balm(?: do)?|how much (?:does (?:one |the )?willow balm cost|(?:is|for) (?:one |the )?willow balm)|how much (?:hp|health) (?:does|will) willow balm (?:restore|heal)|where (?:can|could) i buy willow balm)$/;
const mention=/\bwillow balm\b/;
export function resolveSectSupplies(world,s,intent){
  if(world.id!=='h')return;
  const {text,type,deferred,incompleteQuote}=intent;
  const cmd=text.replace(/[.!? ]+$/,'').trim();
  const pill=resolvePill(world,s,intent,cmd);if(pill)return pill;
  const buying=purchase.test(cmd),using=apply.test(cmd);
  // Do not intercept inventory questions, memory, unrelated dialogue or other actions.
  const relevant=buying||using||guide.test(cmd)||mention.test(cmd)&&
    /^(?:(?:can|could|should|would) i |(?:do not|don't|never) |(?:if|after|before|when) .+?[, ]+|what (?:happens|would happen) if i )?(?:buy|purchase|use|apply)\b/.test(cmd);
  if(!relevant)return;
  if(!buying&&!using||deferred||incompleteQuote||intent.plan||text.includes('?')||['question','help','advice','plan'].includes(type)){
    return say(info+' You have '+s.stats.gold+' gold and '+count(s)+' Willow Balm. '+(buyBlock(world,s)??'The booth is open.')+' Send “Buy Willow Balm” or “Use Willow Balm” on its own. Nothing bought or used. No time spent.');
  }
  const blocked=buying?buyBlock(world,s):useBlock(s);
  if(blocked)return say(blocked+' No gold, items or time spent.');
  if(buying){
    const existing=s.inventory.find(entry);
    if(existing)existing.qty++;else s.inventory.push({name,qty:1});
    s.stats.gold-=price;
    return act('At the sect supply booth, you trade '+price+' in-game gold for a sealed tin of Willow Balm. You have '+s.stats.gold+' gold and '+count(s)+' Willow Balm. The booth makes no promises about your cultivation rank.');
  }
  const index=s.inventory.findIndex(entry);
  if(--s.inventory[index].qty===0)s.inventory.splice(index,1);
  const recovered=Math.min(heal,s.stats.hpMax-s.stats.hp);
  s.stats.hp+=recovered;
  return act('You open a tin of Willow Balm and tend to your training bruises. **+'+recovered+' HP** ('+s.stats.hp+'/'+s.stats.hpMax+'). '+count(s)+' Willow Balm remaining.');
}
