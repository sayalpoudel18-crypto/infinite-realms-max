import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

const warning='Mark the safe road with Mei';
const winch='Prepare the market winch with Mei';
const isPine=world=>world.custom&&world.id==='p10';
const say=narration=>({narration,resolved:false});
const ready=state=>state.clues.length>=4&&state.location==='l3'&&!state.ending&&!state.pinePlan;
const pathFor=text=>/^(?:mark (?:the )?safe road with mei|mark an evacuation route with mei|plan the safe route with mei|warn (?:the )?(?:lower road )?families with mei)$/.test(text)?'route':
  /^(?:prepare (?:the )?(?:market )?winch with mei|ready (?:the )?(?:market )?winch with mei|check (?:the )?(?:market )?winch with mei)$/.test(text)?'winch':null;
export const pineChoices=(world,state)=>isPine(world)&&ready(state)?[warning,winch]:[];

// The preset has a different mystery from the generated guardian template.
// Keep advice within the actual recorded version and never make the final choice.
export function reviewPineStory(world,state,intent){
  if(!isPine(world))return;
  const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
  const addressed=/^ask (?:mei|(?:my |your |the )?companion)\b/.exec(cmd);
  const q=(addressed?cmd.slice(addressed[0].length).trim():cmd).replace(/^about /,'');
  let topic;
  if(/^(?:what happened here|what happened to the village|what(?:'s| is) happening (?:here|to the village)|why (?:am i|are we) here|what(?:'s| is) the village (?:problem|trouble))$/.test(q))topic='scene';
  else if(/^(?:who (?:is|was) (?:the )?(?:guardian|monster|river creature)|what(?:'s| is) (?:the )?(?:guardian|monster|river creature)|is the (?:guardian|monster|creature) (?:evil|dangerous|the enemy)|what do we know about the guardian)$/.test(q))topic='guardian';
  else if(/^(?:what(?:'s| is) a summoner|what (?:does|can) a summoner do|how (?:do|can|should) i use my (?:powers|magic|abilities)|what (?:powers|magic|abilities|spells) do i have|can i (?:cast|use) magic)$/.test(q))topic='role';
  else if(/^(?:(?:can|could|how (?:can|could|do|should)) (?:i|we) (?:save|help|protect) (?:the )?village without (?:binding|hurting|capturing|trapping|enslaving) (?:the )?(?:guardian|monster|creature)|(?:is there|do (?:i|we) have) (?:another|a different) way(?: to (?:save|help) (?:the )?village)?|(?:can|could) (?:i|we) (?:free|release) the guardian and save the village)$/.test(q))topic='alternative';
  else if(/^(?:(?:did|have) (?:i|we) (?:bind|bound|free|freed|save|saved|capture|captured) (?:the )?(?:guardian|monster|creature)|is the (?:guardian|monster|creature) (?:bound|free|safe|still bound)|what happened to the (?:guardian|monster|creature))$/.test(q))topic='outcome';
  if(!topic)return;
  if(intent.deferred||intent.incompleteQuote)return say('Ask one story question at a time. No action taken.');
  const n=state.clues.length,known=i=>state.clues[i]===world.clues['x'+(i+1)]?.text;
  const modernOpening=state.quests?.[0]?.description===world.premise||n>0&&known(0);
  const end=state.ending;
  let answer;
  if(topic==='role')answer='You are Kuro, a wandering summoner. The village asked you to deal with the river creature. A summoner works with spirits, charms and tethers in this story, but you have not learned a separate spell or combat system. Examine the actual charms and use the choices you establish through the investigation.';
  else if(end){
    if(end.title==='One More Winter')answer='You rang the flood bell. The guardian opened the gate and kept the lower road dry, but the tether held it for another winter. It was not freed. '+(state.pinePlan==='winch'?'The prepared winch remains ready for future floods.':state.pinePlan==='route'?'The marked high road remains ready for future floods.':'');
    else if(end.title==='The First Watch')answer='You broke the bell and freed the guardian. Mei got the families to high ground and the villagers raised the gate by hand. The lower road flooded, but the guardian swam away free. '+(state.pinePlan==='winch'?'The prepared winch crew saved time.':state.pinePlan==='route'?'The marked route helped families carry essentials.':'');
    else answer='This older playthrough ended as '+end.title+'. Its recorded outcome is unchanged. '+state.quests[0].description;
  }else if(!modernOpening||state.clues.some((_,i)=>!known(i))){
    answer='Your original save records '+(n?state.clues.join(' '):state.quests[0].description)+' You can review the updated scene to see the revised version; your existing clues and progress remain unchanged. No new outcome has been chosen.';
  }else if(topic==='scene'){
    answer='The village fears a river creature, but Mei says it saved her brother during a flood and returned his red coat. The river is rising and the shrine charm is cut.'+
      (known(0)?' You found the missing bell’s hook and the closed floodgate.':'')+
      (known(1)?' Two different tracks reach the gate: webbed feet and a marked boot.':'')+
      (known(2)?' The witness says the bell was taken and the guardian tried to open the blocked gate.':'')+
      (known(3)?' The bill and inscription explain why the bell was removed and what ringing it costs.':'');
  }else if(topic==='guardian'||topic==='outcome'){
    answer=known(3)?'The guardian was trying to open the floodgate, not attack the villagers. The bell can pull it back into a tether for another winter. You have not yet rung or broken it.':
      known(2)?'The witness saw the guardian trying to open the floodgate from the river side. It has not been bound or freed by you.':
      known(1)?'The webbed tracks and separate boot print suggest the river creature was not the only visitor. Its role is not settled yet.':
      'Mei says the river creature rescued her brother in the flood and returned his red coat. The village fears it, but that does not prove it caused the damage.';
  }else {
    answer=known(3)?'Yes. Break the bell and free the guardian, then raise the gate by hand at the market winch. The lower road will flood while Mei evacuates the families. Ringing the bell opens the gate immediately and keeps homes dry, but binds the guardian for another winter. '+
      (state.pinePlan?'Your preparation is recorded; you still choose the finale.':'You can mark the safe road or prepare the winch with Mei first, then choose.'):
      'It may be possible, but you have not established how the protection works or what freeing the creature would cost. Discover the facts before promising a solution.';
  }
  if(!end&&topic!=='role'&&(!known(3)&&modernOpening&&state.clues.every((_,i)=>known(i)))){
    const next=world.clues['x'+(n+1)];
    if(next)answer+=' Next: '+(next.at!==state.location?'Go to '+world.locations[next.at].name+' and then ':'')+next.prompt+'.';
  }
  return say((addressed?'Mei says, “'+answer.trim()+'”':answer.trim())+' No action taken.');
}
export function resolvePinePlan(world,state,intent,move){
  if(!isPine(world)||state.ending)return;
  const {text,type,deferred,incompleteQuote}=intent;
  const command=text.replace(/[.!? ]+$/,'').trim();
  const path=pathFor(command);
  const hypothetical=command.replace(/^(?:should|can|could) (?:i|we) |^what (?:(?:happens|would happen) )?if (?:i|we) /,'');
  const question=Boolean(path&&(text.includes('?')||['question','advice','plan','help'].includes(type))||
    hypothetical!==command&&pathFor(hypothetical));
  const about=/^ask mei (?:about (?:the |our )?(?:flood plan|evacuation plan|safe road|market winch|preparation)|how (?:can|should) we prepare(?: for the flood)?)$/.test(command);
  const follow=state.conversation?.person==='Mei'&&state.conversation?.topic==='pine-plan'&&Boolean(shortFollowup(text));
  if(!path&&!question&&!about&&!follow)return;
  const guidance='Mei can mark the safe road so the lower families know where to carry their things, or help prepare the market winch so people know where to stand. Each takes one turn and records a different plan, not an ending. Choose one before deciding what to do with the bell.';
  const availability=state.clues.length<4?' Find the flood bell and read its inscription first.':state.location!=='l3'?' Return to the Bone Market first.':'';
  if(question||path&&(deferred||incompleteQuote))return say(state.pinePlan?'Mei remembers the preparation you already chose. No action taken.':'No action taken. '+guidance+availability);
  if(about||follow){
    focusCharacter(state,'Mei');state.conversation.topic='pine-plan';
    return say(state.pinePlan==='route'
      ? follow?'Mei touches the red marks. “The road may still flood. At least the families know which steps stay above the water.”':'Mei folds the marked route. “If the bell breaks, I know where to send each family. They won’t need to guess in the dark.”'
      :state.pinePlan==='winch'
        ?follow?'Mei winds the spare rope. “If we have to pull by hand, nobody should be learning where to stand while the water rises.”':'Mei checks the spare rope. “The crew knows which handle to take. I still have to get the people up here.”'
        :guidance+availability);
  }
  if(state.pinePlan)return say('Mei remembers the preparation you chose. There is no second preparation before the bell.');
  if(state.clues.length<4)return say('Find the flood bell and read its inscription first. No time spent.');
  if(state.location!=='l3')return say('Go to the Bone Market to prepare with Mei. No time spent.');
  state.pinePlan=path;
  focusCharacter(state,'Mei');state.conversation.topic='pine-plan';
  return move(path==='route'
    ? 'Mei uses a piece of red cloth to mark the higher steps on a scrap of the market map. You pass the map to the stallholders who know the lower road families. “If I call, they’ll know why,” she says. The flood bell remains untouched.'
    : 'You and Mei try the market winch just far enough to find the stiff joint. A stallholder brings spare rope while Mei shows the others where to stand. “One pull together,” she says. You leave the bell untouched.');
}
export function pineEnding(world,state,path){
  if(!isPine(world)||!state.pinePlan)return '';
  if(state.pinePlan==='route')return path==='a'
    ? 'The marked route stays beside the market board. Mei asks the families to remember the high steps for the next flood, even while the lower road is dry today.'
    : 'The marked route helps the last families reach the market with their medicine and dry shoes. Their homes are still wet. Mei hangs the red cloth beside the winch so nobody forgets the way up.';
  return path==='a'
    ? 'The prepared winch remains ready. Mei asks the crew to practice again tomorrow; she doesn’t want the next flood to depend on the guardian alone.'
    : 'The prepared winch crew finds their places as soon as Mei calls. They pull together without losing time to tangled rope. The lower road still floods, but the last family is already on high ground.';
}
