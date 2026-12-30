// A finite optional market commission for custom Slice of Life adventures.
// Wages are game gold, not real money. The work never reveals evidence or
// changes the stock custody, cooking contest or personal-aim status.
import {randomInt} from 'node:crypto';
import {customGoalProgress} from './custom.js';
const applies=w=>w.custom&&/^c-[a-f0-9]{32}$/.test(w.id)&&w.genre==='Slice of Life';
const say=narration=>({narration,resolved:false});
const commands={steady:'Pack market orders',rush:'Deliver the rush order'};
const costs={steady:3,rush:4};
const block=(s,kind)=>s.ending?'This chapter has ended.':s.shopWork?'The market’s one commission has already been settled.':!s.clues.length?'Check the pantry shelves first.':s.location!=='l2'?'Go to the Morning Market to ask for work.':s.stats.hp<=0?'Rest to recover HP first.':s.stats.energy<costs[kind]?'You need '+costs[kind]+' energy. Rest first.':'';
const threshold=s=>9+(s.stats.energy<s.stats.energyMax/2?3:0)+(s.stats.hp<s.stats.hpMax/2?2:0);
const chance=s=>(21-threshold(s))*5;
const status=s=>s.shopWork?.summary??'No market commission has been completed.';
export function shopWorkSummary(w,s){return applies(w)&&s.shopWork?status(s):'';}
export function shopWorkChoices(w,s){
 if(!applies(w))return [];
 return [...Object.keys(commands).filter(k=>!block(s,k)).map(k=>commands[k]),...(s.shopWork?['Review market work']:[])];
}
export function shopWorkEnding(w,s){
 if(!applies(w)||!s.shopWork)return '';
 return 'The market commission is settled separately from the festival and the returned stock. '+(s.shopWork.gold?'Your '+s.shopWork.gold+' in-game gold wage was added when you worked, not again at the festival.':'No rush-order wage was earned; the festival result does not retroactively pay it.');
}
const steady=/^(?:try to )?(?:pack|sort|label|prepare) (?:the |some )?(?:market |vendor )?(?:orders|ordres)$/;
const rush=/^(?:try to )?(?:deliver|carry|run) (?:the |a )?(?:rush|urgent) (?:market )?order$/;
const work=/^(?:what (?:can|could) (?:i|we) do (?:for work|to earn (?:money|mony|gold))|(?:how|where) (?:can|could|do) (?:i|we) (?:earn|make|get) (?:money|mony|gold|a living)|(?:can|could) (?:i|we) (?:earn|make|get) (?:money|mony|gold)(?: by working)?|(?:can|could|should) (?:i|we) (?:get|find|take) (?:a |some )?(?:job|work)|(?:can|could|should) (?:i|we) (?:work|volunteer|help out)(?: (?:in town|at (?:the )?market|to help))?|(?:help with the work|help out in town|look for work|look for a job|find work|work for (?:money|mony|gold)|earn money|earn gold)|what (?:jobs?|work) (?:are|is) available)$/;
const housing=/^(?:where do (?:i|we) live|where(?:'s|s| is) (?:my|our) (?:home|house)|(?:can|could|should|how (?:can|do)) (?:i|we) (?:buy|rent|build|get) (?:a |my |our )?(?:house|home|apartment)|(?:do|does) (?:i|we) (?:own|have) (?:a |my |our )?(?:house|home|apartment))$/;
const food=/^(?:can (?:i|we) (?:get|buy|eat|cook) (?:some |a )?(?:food|meal|breakfast|lunch|dinner)|(?:am i|are we) hungry|what (?:can|could) (?:i|we) eat)$/;
const clock=/^(?:what(?:'s|s| is) (?:the )?time(?: of day)?|what (?:day|date) is it|is it (?:morning|evening|night|daytime)|what time is it)$/;
const goal=/^(?:what(?:'s|s| is) (?:my|our|the) (?:goal|objective)|what (?:am i|are we) trying to (?:do|achieve))$/;
const review=/^(?:review|show|check|recall) (?:my |our |the )?(?:market work|work record|commission|work earnings|wage record)$/;
function info(s){
 if(s.shopWork)return status(s)+' No second commission is available this chapter.';
 return 'The Morning Market steward has one paid commission to offer after you check your pantry. Pack market orders: 3 energy, guaranteed 3 in-game gold. Deliver the rush order: 4 energy, '+chance(s)+'% current chance to earn 7 in-game gold; a miss earns no wage. Either takes one turn and settles the only commission. It does not use your gold, supplies or missing stock. '+(block(s,'steady')||'Choose the packing or rush job when ready.');
}
export function resolveShopWork(w,s,intent,move,address,roll=()=>randomInt(1,21)){
 if(!applies(w))return;
 const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
 const action=steady.test(cmd)?'steady':rush.test(cmd)?'rush':null;
 const stripped=cmd.replace(/^(?:can|could|should|how (?:can|do)) (?:i|we) /,'');
 const actionQuestion=stripped!==cmd&&(steady.test(stripped)||rush.test(stripped));
 const askWork=work.test(cmd),house=housing.test(cmd),meal=food.test(cmd),time=clock.test(cmd),aim=goal.test(cmd),record=review.test(cmd);
 const named=address?.npc?.id==='ally'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&/^(?:about (?:my |our |the )?(?:new life|work|jobs?|money|wages)|how (?:can|could) (?:i|we) earn (?:money|mony|gold))$/.test(address.topic);
 if(!action&&!actionQuestion&&!askWork&&!house&&!meal&&!time&&!aim&&!record&&!named)return;
 if(intent.deferred||intent.incompleteQuote||intent.plan)return say('Choose one action or question at a time. No work or payment recorded.');
 if(house)return say('You run a small shop. The Shop Kitchen is your established workplace; a separate home, rent, or property purchase is not simulated in this chapter. No house bought or gold spent.');
 if(meal)return say('Your kitchen has lost key ingredients. This chapter does not track hunger or ordinary meals. '+(s.clues.length===4?'You can choose a separately paid tasting round at the Shop Kitchen.':'Check the pantry and find the hidden stock before the optional tasting round.')+' No meal or purchase made.');
 if(time)return say('Story turn '+s.turn+'. Morning Market is a location name. There is no running clock or calendar in this chapter; the festival is an ending scene, not a timed deadline. No time spent.');
 if(aim){const personal=customGoalProgress(w,s);return say('Chapter objective: recover the missing stock and save the shop. '+(s.ending?'Completed.':s.clues.length+'/4 clues recorded.')+(personal?' Personal aim: '+personal.personal+'. '+personal.note:'')+' No time spent.');}
 if(record)return say(status(s)+' No time spent.');
 const q=intent.text.includes('?')||['question','advice','help','meta','plan','stats'].includes(intent.type);
 if(!action||q||actionQuestion||named)return say(info(s)+' No action taken.');
 const reason=block(s,action);if(reason)return say(reason+' '+(s.shopWork?status(s)+' ':'')+'No time or resources spent.');
 const odds=action==='rush'?chance(s):100,success=action==='steady'||roll()>=threshold(s);
 const gold=action==='steady'?3:success?7:0,energy=costs[action];s.stats.energy-=energy;s.stats.gold+=gold;
 const summary=action==='steady'?'**Market work completed:** you check the vendor’s packing list, tie parcels and receive 3 in-game gold.':
 success?'**Rush delivery succeeded:** you follow the stall numbers through the market and get the parcel to the correct counter on time. The steward pays 7 in-game gold.':
 '**Rush delivery failed:** two carts block the aisle. By the time you reach the counter, the deadline has passed. You return the intact parcel to the steward; no wage earned.';
 const detail=summary+' −'+energy+' energy; +'+gold+' in-game gold. The one commission is settled. No clue, XP, stock or relationship changed.';
 s.shopWork={kind:action,success,chance:odds,gold,energy,turn:s.turn+1,summary:detail};
 return move(detail);
}
