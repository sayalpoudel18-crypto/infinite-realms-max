import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

// Farm and Fox has a single magical source of warmth. Ordinary preparations
// can help next season, but cannot create heat or erase the main trade-off.
const applies=world=>world.id==='p8'&&world.custom;
const commands={cutting:'Wrap a pear cutting',bed:'Prepare a shared nursery bed',seed:'Reserve the apple seed for spring'};
const terms={cutting:{gold:4,energy:3,xp:1},bed:{gold:0,energy:5,xp:2},seed:{gold:0,energy:2,xp:1}};
const item='Wrapped pear cutting';
const say=narration=>({narration,resolved:false});
const pathFor=cmd=>/^(?:reserve|save|store|give) (?:my |the |a )?(?:warm )?apple seed (?:for spring|with nuri)$/.test(cmd)?'seed':/^(?:wrap|prepare|protect) (?:a |the )?(?:dormant )?pear cutting$/.test(cmd)?'cutting':
  /^(?:prepare|make|clear) (?:a |the )?(?:shared )?nursery bed$/.test(cmd)?'bed':null;
const mentions=/\b(?:pear cutting|(?:shared )?nursery bed|spring preparation|spring plan)\b/;
const review='Review spring preparation';
function blocker(world,state,kind){
  if(state.ending)return 'The chapter has ended.';
  if(state.clues.length<4)return 'Finish looking for the missing warmth first.';
  if(state.location!=='l1')return 'Return to the Farm Orchard.';
  if(state.stats.hp<=0)return 'Your HP is 0. Rest first.';
  if(kind==='seed'&&!state.inventory.some(i=>i.name==='Warm apple seed'&&i.qty>0))return 'You are not carrying the warm apple seed.';
  const t=terms[kind];
  if(state.stats.gold<t.gold)return 'You need '+t.gold+' in-game gold for the wrapping supplies.';
  if(state.stats.energy<t.energy)return 'You need '+t.energy+' energy. Rest first.';
  return '';
}
function status(state){
  return state.farmPreparation?.summary??'No spring preparation is recorded.';
}
function help(world,state){
  if(state.farmPreparation||state.ending)return status(state)+(state.ending?' The chapter is complete.':'');
  if(state.clues.length<4)return 'Finish looking for the warmth before planning for spring.';
  return 'Choose one optional preparation. Wrap a pear cutting: 4 in-game gold, 3 energy, 1 XP; carry a dormant cutting that may be grafted later, with no guarantee it takes. Prepare a shared nursery bed: 5 energy, 2 XP, no gold; make a place to plant after the frost. Or reserve your carried warm apple seed with Nuri for spring: 2 energy, 1 XP; the seed is no longer yours to carry. No seed is planted now, no warmth is moved, and none chooses the ending. Cutting: '+(blocker(world,state,'cutting')||'available.')+' Bed: '+(blocker(world,state,'bed')||'available.')+' Seed: '+(blocker(world,state,'seed')||'available.');
}
export function farmPreparationChoices(world,state){
  if(!applies(world))return [];
  if(state.farmPreparation)return [review];
  if(state.ending||state.clues.length<4)return [];
  if(state.location!=='l1')return ['Go to Farm Orchard',review];
  return [...Object.keys(commands).filter(k=>!blocker(world,state,k)).map(k=>commands[k]),review];
}
export function resolveFarmPreparation(world,state,intent,move,address){
  if(!applies(world))return;
  const cmd=intent.text.replace(/[.!? ]+$/,'').trim(),kind=pathFor(cmd.replace(/^(?:can|could|should) i /,''));
  const named=address?.npc?.id==='ally'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&
    /^(?:about (?:the |our )?(?:spring preparation|spring plan|pear cutting|nursery bed)|how (?:can|should) we prepare for spring)$/.test(address.topic);
  const follow=state.conversation?.person==='Nuri'&&state.conversation?.topic==='farm-spring'&&
    (!address&&Boolean(shortFollowup(intent.text))||address?.npc?.id==='ally'&&Boolean(shortFollowup(address.topic)));
  if(!kind&&!mentions.test(cmd)&&!named&&!follow)return;
  if(state.ending)return say(status(state)+' The chapter has ended; the record cannot change. No action taken.');
  if((named||follow)&&!intent.deferred&&!intent.incompleteQuote&&!/\b(?:don't|do not|never|instead of)\b/.test(intent.text)){
    focusCharacter(state,'Nuri');state.conversation.topic='farm-spring';
    return say('Nuri says, “'+(state.farmPreparation?.id==='cutting'?'We have one dormant cutting, not a new tree. We still have to decide where the warmth belongs.':
      state.farmPreparation?.id==='bed'?'There is a place to plant when the ground thaws. We haven’t planted anything yet.':
      state.clues.length<4?'I can’t decide what to prepare until you know where I put the warmth.':
      'I can’t make more warmth. We can put some work into next spring before we choose who needs it tonight.')+'” '+help(world,state));
  }
  if(!kind||intent.deferred||intent.incompleteQuote||intent.text.includes('?')||['question','advice','help','meta','stats','plan'].includes(intent.type))
    return say(help(world,state)+' No action taken.');
  if(state.farmPreparation)return say('You already completed your one spring preparation. '+status(state)+' No time spent.');
  const blocked=blocker(world,state,kind);
  if(blocked)return say(blocked+' No time or resources spent.');
  const t=terms[kind];
  state.stats.gold-=t.gold;state.stats.energy-=t.energy;state.stats.xp+=t.xp;
  if(kind==='cutting')state.inventory.push({name:item,qty:1});
  if(kind==='seed'){
    const seed=state.inventory.find(i=>i.name==='Warm apple seed'&&i.qty>0);
    seed.qty--;if(!seed.qty)state.inventory.splice(state.inventory.indexOf(seed),1);
  }
  const summary=(kind==='seed'
    ?'You give Nuri the warm apple seed. He wraps it in dry wool and marks it for the shared nursery. It is no longer in your inventory. The seed is stored, not planted; it cannot warm the orchard or guarantee a tree.'
    :kind==='cutting'
    ?'Nuri brings one dormant shoot from the old tree. You pay for clean wrapping and label the dormant pear cutting. It remains dormant, ready for a future grafting attempt, not a guarantee of a living tree. **Wrapped pear cutting ×1.**'
    :'With Nuri beside you, you clear a small nursery bed and mark three rows, one for each farm. The ground is still cold. There is nowhere near enough warmth to plant now; the bed is only prepared for spring.')+
    ' '+(t.gold?t.gold+' in-game gold and ':'')+t.energy+' energy spent; '+t.xp+' XP gained.';
  state.farmPreparation={id:kind,...t,summary};
  focusCharacter(state,'Nuri');state.conversation.topic='farm-spring';
  return move(summary+' No new clue, fruit, seed or warmth gained. The final choice is still yours.');
}
export function farmPreparationEnding(world,state,end){
  if(!applies(world)||!state.farmPreparation)return '';
  if(state.farmPreparation.id==='seed')return end==='a'
    ?'Nuri keeps the apple seed wrapped for spring. The farmers still need warmth for their own seeds; your small gift did not save their sacks.'
    :'Nuri brings the wrapped apple seed to the farmers. They agree to try it in spring, alongside their own seeds. Nothing has sprouted yet.';
  if(state.farmPreparation.id==='cutting')return end==='a'
    ?'You show the farmers the wrapped cutting. If a graft takes in spring, you can share a piece of the old pear tree. It does not replace the frozen seed or undo your decision.'
    :'At the barn door you show the farmers the wrapped cutting, still dormant. They offer to find a grafting stock when the frost breaks. No graft has been made yet.';
  return end==='a'
    ?'You show the farmers the empty nursery rows you prepared. The frozen seed cannot be planted; you offer them the space if they can obtain new seed elsewhere.'
    :'The farmers stop beside the three marked nursery rows. They agree to use the bed when the soil thaws. Your preparation has given them somewhere to start, not a harvest yet.';
}
