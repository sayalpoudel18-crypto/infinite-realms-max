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
