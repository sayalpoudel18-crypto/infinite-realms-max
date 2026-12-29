import {shortFollowup} from './follow-up.js';
const applies=w=>w.id==='p7'&&w.custom;
const commands={gift:'Reserve one bowl for the lantern lighter',service:'Keep all forty bowls for service'};
const review='Review the serving plan';
const say=narration=>({narration,resolved:false});
const tag=(r,s)=>({...r,dialogueContext:{story:'lantern-service',location:s.location,speaker:'Haru'}});
const route=t=>/^(?:reserve|save|set aside|keep) (?:one|a|the first) bowl for (?:the )?lantern lighter$/.test(t)?'gift':/^(?:keep|use|put) all (?:forty|40) bowls (?:for|into) service$/.test(t)?'service':null;
const subject=/\b(?:serving plan|bowl allocation|festival earnings|festival revenue|(?:(?:one|a|the first) bowl for (?:the )?lantern lighter)|all (?:forty|40) bowls (?:for|into) service)\b/;
const terms='One pot serves exactly forty bowls. Reserve one for the lantern lighter (39 other portions, one free bowl, up to +1 Haru trust), or use all forty for service (no free bowl). At the shared stall, each sold bowl earns 2 in-game gold, divided equally with Kessel: your share is 39 or 40 gold. At the contest, bowls are tastings, not sales; winning earns 2 reputation, not gold. This plan is reversible before the finale and does not cook or recover stock yet.';
function current(s){
  if(s.lanternServiceResult)return s.lanternServiceResult.summary;
  if(s.ending)return 'This older completed festival has no itemized serving or earnings record. Its outcome and balances are unchanged.';
  return s.lanternServingPlan==='gift'?'Current plan: reserve one of forty bowls for the lantern lighter. Nothing has been served.':s.lanternServingPlan==='service'?'Current plan: give all forty bowls to service. Nothing has been served.':'No serving plan selected. Without a separate plan, the shared stall reserves a bowl and the contest uses all forty.';
}
function guide(s){
  if(s.ending)return current(s);
  if(s.clues.length<4)return 'Find the marked sacks first. The number of portions is not confirmed.';
  return current(s)+' '+terms;
}
export function lanternServingChoices(w,s){
  if(!applies(w))return [];
  if(s.ending)return [review];
  if(s.clues.length<4)return [];
  return [...Object.keys(commands).filter(k=>s.lanternServingPlan!==k).map(k=>commands[k]),review];
}
function recent(s,turns){
  for(let i=turns.length-1,n=0;i>=1&&n<5;i-=2,n++){
    const gm=turns[i],p=turns[i-1],c=gm?.dialogueContext;
    if(c?.story==='lantern-service'&&c.location===s.location&&c.speaker==='Haru')return true;
    if(gm?.who!=='gm'||p?.who!=='player'||!/^(?:show|check|list) (?:me )?(?:my |the )?(?:stats|inventory|quests)[.!? ]*$/i.test(p.text))break;
  }
  return false;
}
export function resolveLanternService(w,s,i,move,address,turns=[]){
  if(!applies(w))return;
  const t=i.text.replace(/[.!? ]+$/,'').trim(),kind=route(t);
  const named=address?.npc?.id==='ally'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&
    (/^(?:about (?:the |our )?(?:serving plan|bowl allocation|festival earnings)|how many bowls (?:can|should) we (?:serve|sell))$/.test(address.topic)||Boolean(s.lanternServingPlan)&&/^about (?:the )?(?:festival|first bowl)$/.test(address.topic));
  const prior=recent(s,turns),short=shortFollowup(i.text);
  const follow=prior&&(short&&!/^ask her\b/.test(t)||address?.npc?.id==='ally'&&shortFollowup(address.topic));
  if(prior&&short&&/^ask her\b/.test(t))return say('The last serving-plan discussion was with Haru. Name the person you want to ask. No action taken.');
  const capacity=/^(?:how many bowls (?:can|could|will|should) we (?:serve|sell|cook|make)|how much (?:gold|money) (?:will|can) (?:the shared stall|the contest|we) (?:earn|make))$/.test(t);
  if(!kind&&!subject.test(t)&&!named&&!follow&&!capacity)return;
  if(/^ask (?:him|her|them)\b/.test(t)&&!follow&&!named&&!kind&&!subject.test(t))return;
  if(i.deferred||i.incompleteQuote||/\b(?:don't|do not|never|instead of)\b/.test(i.text))return say(guide(s)+' No action taken.');
  if(named||follow)return tag(say('Haru says, “'+(s.ending?'Look at the bowls we actually served, not the promises we made.':s.clues.length<4?'First find the missing ingredients.':'Forty is forty. The bowl we give away must come from the same pot, and contest tastings cannot pay the rent tonight.')+'” '+guide(s)+' No action taken.'),s);
  if(!kind||i.text.includes('?')||['question','advice','help','plan','meta','stats','restart'].includes(i.type))return say(guide(s)+' No action taken.');
  if(s.ending)return say(current(s)+' The chapter has ended. No action taken.');
  if(s.clues.length<4)return say(guide(s)+' No action taken.');
  if(s.lanternServingPlan===kind)return say(current(s)+' Already selected. No time spent.');
  const changed=Boolean(s.lanternServingPlan);
  s.lanternServingPlan=kind;
  return tag(move((changed?'Haru crosses out the previous plan. ':'Haru draws forty marks on the serving slate. ')+(kind==='gift'?'One mark gets a small lantern beside it. Thirty-nine remain for the other guests.':'All forty marks remain in the service column. The lantern lighter will not receive a separate bowl.')+' You have prepared the serving plan, not the food. No gold, ingredients or stats change. The final choice remains yours.'),s);
}
export function lanternFinaleText(w,s,end){
  if(!applies(w)||s.lanternServiceResult)return;
  const shared=end==='a',gift=(s.lanternServingPlan??(shared?'gift':'service'))==='gift';
  const gifted=gift?1:0,paid=shared?40-gifted:0,tasting=shared?0:40-gifted;
  const gross=paid*2,earned=paid,rep=shared?0:2;
  s.stats.gold+=earned;s.stats.reputation+=rep;
  let trust=0;
  if(gift){
    let row=s.relationships.find(r=>r.name==='Haru');
    if(!row)s.relationships.push(row={name:'Haru',trust:0});
    if(row.trust<5){row.trust++;trust=1;}
  }
  const summary='Forty bowls served: '+paid+' sold, '+tasting+' contest tastings, '+gifted+' free for the lantern lighter. '+(shared?'Stall sales '+gross+' in-game gold, half to Kessel; your share +'+earned+' gold.':'Contest tastings earned no sales gold; +2 reputation. Tomorrow’s orders are not yet paid.')+' '+(trust?'Haru trust +1.':'Haru trust unchanged.');
  s.lanternServiceResult={plan:gift?'gift':'service',priorPlan:s.lanternServingPlan??null,paid,tasting,gifted,gross,earned,rep,trust,summary};
  return (shared?'In the Morning Market, you arrange to take back your stock and split the festival stall with '+w.npcs.vil.name+'. Haru writes both names above the counter. You serve the entire pot. Half the stall money goes across the counter tonight. The shop can open tomorrow.':
    'You enter one pot in the festival contest. The judge comes back for seconds and reads your shop’s name out loud. Tomorrow’s order book starts filling, and your sign stays yours.')+
    (gift?' Haru hands the lantern lighter the bowl marked on the serving slate. “Forty portions, just as promised.”':shared?' The lantern lighter arrives after the last sold bowl; Haru sets their spoon aside for tomorrow.':' By the time the lantern lighter arrives, your pot has been scraped clean. Haru leaves their spoon on the counter for tomorrow.')+'\n\n'+summary;
}
