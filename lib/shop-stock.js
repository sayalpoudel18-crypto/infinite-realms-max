import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

const applies=world=>world.custom&&/^c-[a-f0-9]{32}$/.test(world.id)&&world.genre==='Slice of Life';
const recover='Recover the marked stock';
const hold='Ask the market steward to hold the stock';
const batch='Recovered shop stock';
const receipt='Market custody receipt';
const say=narration=>({narration,resolved:false});
const hasBatch=state=>state.inventory.some(i=>i.name===batch&&i.qty>0);
const pathFor=cmd=>/^(?:recover|reclaim|retrieve|take back|collect) (?:the |my |our )?(?:marked |stolen |missing |shop )?(?:stock|ingredients)$/.test(cmd)?'recovered':
  /^(?:ask (?:the )?(?:market )?steward to (?:hold|secure|keep) (?:the |our )?(?:marked |stolen |shop )?stock|have (?:the )?(?:market )?steward hold (?:the )?stock)$/.test(cmd)?'held':null;
const blocker=(world,state)=>state.clues.length<4?'Find the hidden stock first.':
  state.location!==world.clues.x4.at?'Return to the Storeroom to arrange the stock.':'';
const guidance='Recover one marked batch now, or ask the market steward to hold it until the dispute is settled. Either takes one turn, with no stat cost or new clue. Both endings remain available.';
function status(state){
  if(state.shopStockReturned)return 'The marked stock was returned to the kitchen. The shop’s remaining ingredients are not in your travel inventory.';
  if(state.ending)return 'This older completed story has no separate stock record.';
  if(state.shopStockPlan==='recovered'&&hasBatch(state))return 'You have one recovered batch of marked shop stock in your inventory.';
  if(state.shopStockPlan==='held')return 'The market steward is holding the marked stock. You have the custody receipt, not the ingredients.';
  return 'No recovered shop stock is in your inventory.'+(state.clues.length>=4?' The hidden stock has been located, not recovered.':'');
}
// Tasting rounds use separately bought sample ingredients, not the disputed
// stock or its receipt. A rehearsal cannot settle the dispute or win a contest.
const tastingCommands={budget:'Cook a budget tasting dish',signature:'Practice the signature dish'};
const tastingTerms={budget:{gold:3,energy:2,xp:1},signature:{gold:6,energy:4,xp:2}};
const tastingPath=cmd=>/^(?:cook|prepare|make) (?:a |the )?budget tasting dish$/.test(cmd)?'budget':
  /^(?:practice|rehearse|test) (?:the |my |our )?signature dish$/.test(cmd)?'signature':null;
const tastingMention=/\b(?:budget tasting dish|(?:practice|rehearse|test) (?:the |my |our )?signature dish|signature dish rehearsal|tasting record|tasting plan|tasting round)\b/;
function tastingBlock(world,state,kind){
  if(state.ending)return 'The chapter has ended.';
  if(state.clues.length<4)return 'Locate the hidden stock first.';
  if(state.location!=='l1')return 'Return to the Shop Kitchen.';
  if(state.stats.hp<=0)return 'Your HP is 0. Rest first.';
  const t=tastingTerms[kind];
  if(state.stats.gold<t.gold)return 'You need '+t.gold+' in-game gold for sample ingredients.';
  if(state.stats.energy<t.energy)return 'You need '+t.energy+' energy. Rest first.';
  return '';
}
function tastingStatus(state){
  const t=state.shopTasting;
  if(!t)return 'No tasting round is recorded.';
  return t.summary+(state.ending?' The chapter is complete.':' The festival is still ahead.');
}
function tastingGuide(world,state){
  if(state.shopTasting)return tastingStatus(state);
  if(state.ending)return tastingStatus(state)+' The chapter is complete.';
  return 'Choose one optional tasting round using separately purchased sample ingredients. Cook a budget tasting dish: 3 in-game gold, 2 energy, 1 XP. Practice the signature dish: 6 in-game gold, 4 energy, 2 XP. Each takes one turn. No stolen stock, HP or Qi is used, and neither decides the ending. Budget: '+(tastingBlock(world,state,'budget')||'available.')+' Signature: '+(tastingBlock(world,state,'signature')||'available.');
}
function tastingChoices(world,state){
  if(state.ending||state.shopTasting||state.clues.length<4)return [];
  if(state.location!=='l1')return ['Go to Shop Kitchen'];
  return [...Object.keys(tastingCommands).filter(k=>!tastingBlock(world,state,k)).map(k=>tastingCommands[k]),'Review the tasting plan'];
}
function resolveTasting(world,state,intent,move){
  const cmd=intent.text.replace(/[.!? ]+$/,'').trim(),kind=tastingPath(cmd);
  if(!kind&&!tastingMention.test(cmd))return;
  const {type,text,deferred,incompleteQuote}=intent;
  if(!kind||text.includes('?')||['question','advice','help','plan','meta','stats'].includes(type)||deferred||incompleteQuote)
    return say(tastingGuide(world,state)+' No action taken.');
  if(state.shopTasting)return say('You already completed your tasting round. '+tastingStatus(state)+' No time spent.');
  const problem=tastingBlock(world,state,kind);
  if(problem)return say(problem+' No time or resources spent.');
  const t=tastingTerms[kind],ally=world.npcs.ally.name;
  state.stats.gold-=t.gold;state.stats.energy-=t.energy;state.stats.xp+=t.xp;
  const summary=(kind==='budget'
    ?ally+' buys a handful of inexpensive, unmarked vegetables with your gold. You cook a small broth, taste it together and record how much each serving needs. The broth uses no marked stock. “This could stretch tomorrow’s portions without watering down the flavor.”'
    :ally+' obtains a small, separately paid sample of the signature ingredients. You test the seasoning and serving order on two tasting plates, then write down the timing. The marked stock stays untouched. “Now we can serve it hot instead of making everyone wait.”')+
    ' '+t.gold+' in-game gold and '+t.energy+' energy spent; '+t.xp+' XP gained.';
  state.shopTasting={id:kind,...t,summary};
  return move(summary+' Your tasting round is recorded. No new clue, contest victory or stock transfer.');
}
export function shopStockChoices(world,state){
  return applies(world)&&!state.ending?[...(!state.shopStockPlan&&!blocker(world,state)?[recover,hold]:[]),...tastingChoices(world,state)]:[];
}
export function shopStockOffer(world,state){
  return applies(world)&&!state.ending&&!state.shopStockPlan&&!blocker(world,state)?world.npcs.ally.name+' checks the marks without moving the sacks. “They’re ours, but finding them is not the same as getting them back.” '+guidance:'';
}
export function resolveShopStock(world,state,intent,move,address){
  if(!applies(world))return;
  const tasting=resolveTasting(world,state,intent,move);if(tasting)return tasting;
  const {text,type,incompleteQuote,deferred}=intent;
  const cmd=text.replace(/[.!? ]+$/,'').trim();
  const ally=world.npcs.ally;
  const unique=Object.values(world.npcs).filter(n=>n.name===ally.name).length===1;
  const path=pathFor(cmd);
  const mentions=/\b(?:recover|reclaim|retrieve|take back|collect) (?:the |my |our )?(?:marked |stolen |missing |shop )?(?:stock|ingredients)\b|\b(?:market )?steward (?:to )?(?:hold|secure|keep) (?:the |our )?(?:marked |stolen |shop )?stock\b/.test(cmd);
  const stock='(?:marked |stolen |missing |shop |recovered )?(?:stock|ingredients)';
  const query=new RegExp('^(?:(?:show|review) (?:me )?(?:my |our |the )?'+stock+'|check (?:my |our )'+stock+'|(?:do (?:i|we) have|have (?:i|we) recovered|where (?:is|are)|what happened to) (?:my |our |the )?'+stock+'|is (?:the )?'+stock+' (?:back|recovered|safe))$').test(cmd);
  const about=address?.npc?.id==='ally'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&/^(?:about (?:the |our )?(?:stock|ingredients|stock plan|custody receipt)|how (?:can|should) we (?:recover|get back) (?:the |our )?stock)$/.test(address.topic)||
    /^ask (?:your|my|the) companion about (?:the |our )?(?:stock|ingredients|stock plan|custody receipt)$/.test(cmd);
  const follow=unique&&state.conversation?.person===ally.name&&state.conversation?.topic==='shop-stock'&&
    (!address&&Boolean(shortFollowup(text))||address?.npc?.id==='ally'&&Boolean(shortFollowup(address.topic)));
  if(!path&&!mentions&&!query&&!about&&!follow)return;
  if(state.ending)return say(status(state)+' The chapter has ended; the record cannot be changed. No action taken.');
  const problem=blocker(world,state);
  const explanation=state.clues.length>=4?guidance:'Find the hidden stock first.';
  if((about||follow)&&!deferred&&!incompleteQuote&&!/\b(?:do not|never|instead of)\b/.test(text)){
    if(unique){focusCharacter(state,ally.name);state.conversation.topic='shop-stock';}
    else delete state.conversation;
    const voice=state.clues.length<4?'We need to find our ingredients before we can bring anything home.':
      follow?'The mark proves which batch is ours. A custody receipt is proof of that batch, not a second batch.':
      state.shopStockPlan==='recovered'?'We have our batch. Let’s make sure tomorrow’s customers can actually get a meal.':
      state.shopStockPlan==='held'?'The steward has the batch on record. Tomorrow’s customers matter more than another argument.':
      'I want the shop to open tomorrow. We can bring the stock home now, or leave it in neutral custody until the market hears the dispute.';
    return say(ally.name+' says, “'+voice+'” '+status(state)+(state.shopStockPlan?'':' '+explanation)+(problem?' '+problem:''));
  }
  if(!path||query||text.includes('?')||['question','advice','help','plan'].includes(type)||deferred||incompleteQuote)
    return say(status(state)+' '+(state.shopStockPlan?'':explanation)+(problem?' '+problem:'')+' No action taken.');
  if(state.shopStockPlan)return say('You already arranged custody of the stock. '+status(state)+' No time spent.');
  if(problem)return say(problem+' No time spent.');
  state.shopStockPlan=path;
  state.inventory.push({name:path==='recovered'?batch:receipt,qty:1});
  if(unique){focusCharacter(state,ally.name);state.conversation.topic='shop-stock';}
  else delete state.conversation;
  return move(path==='recovered'?
    ally.name+' brings the market steward to the Storeroom. The steward checks your shop’s mark against the order record before releasing the marked sacks. You carry **Recovered shop stock ×1** (one batch, not new evidence). Nothing else is taken.':
    ally.name+' brings the market steward to the Storeroom. The steward counts the marked sacks, records your shop’s claim and locks them in neutral custody. You keep a **Market custody receipt ×1**. The ingredients remain with the steward until the dispute is settled. No new clue found.');
}
export function shopStockFinaleText(world,state,end){
  if(!applies(world))return '';
  const ally=world.npcs.ally.name,rival=world.npcs.vil.name;
  const plan=state.shopStockPlan;
  const returned=plan==='recovered'&&hasBatch(state)?
    'You bring the batch you recovered to the Shop Kitchen. '+ally+' checks the marked sacks off the list.':
    plan==='held'?'You show the custody receipt to the market steward, who releases the recorded batch to your Shop Kitchen. '+ally+' checks the marked sacks off the list.':
    'The market steward checks your shop’s mark against the order record and releases the marked batch to your Shop Kitchen. '+ally+' checks the sacks off the list.';
  state.inventory=state.inventory.filter(i=>i.name!==batch);
  state.shopStockReturned=true;
  const finale=end==='a'?
    'At the Morning Market you offer '+rival+' a plate from your own kitchen and lay out the evidence. They admit what happened and agree that the recovered stock belongs to your shop. You agree to share a stall for the festival, with the stall earnings split between both shops. Your own shelves stay stocked; sharing the stall means giving up part of the festival income.':
    'With the stock back, you prepare your signature dish in the Shop Kitchen. At the festival in the Morning Market, the judge returns for seconds and announces your shop’s name. '+rival+' tastes it and admits defeat. Tomorrow’s orders begin filling your book, and your shop keeps its own stall. '+ally+' keeps enough ingredients aside to open again in the morning.';
  const tasting=state.shopTasting?.id==='budget'?(end==='a'
    ?'At the shared stall you use the budget broth notes to agree on smaller, affordable portions without diluting the recipe.'
    :'You use the budget broth notes to plan the next day’s portions while keeping enough of the restored signature ingredients for the contest.')
    :state.shopTasting?.id==='signature'?(end==='a'
    ?'You follow the practiced serving order so the plate for the rival is still hot when you sit down to talk.'
    :'You follow your rehearsed seasoning and serving order. The tasting was practice; the judge’s verdict comes from today’s actual dish.'):'';
  return returned+' '+finale+(tasting?' '+tasting:'');
}
