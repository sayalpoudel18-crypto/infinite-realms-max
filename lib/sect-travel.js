import {commandHint,availableTravel} from './command-hint.js';
import {backtrack,askPreviousStop,stopName} from './travel.js';
import {chapterThreeLead,gateForum} from './hollow-contacts.js';

const say=narration=>({narration,resolved:false});
const act=narration=>({narration,resolved:true});
const map=/^(?:(?:show|open|read|check) (?:me )?(?:the |my )?map|map|where (?:else )?(?:can|could) i go|what places can i visit)[.!? ]*$/;
const question=/^(?:how (?:can|do) i (?:get|go|travel|walk) to|where is|where's|(?:can|could|should) i (?:go|travel|walk|return) (?:back )?to) (.+)$/;
const move=/^(?:go|travel|journey|walk|head|leave|enter|return|visit|make my way|climb up|run)(?: back)?(?: (?:to|into))? (.+)$/;
const prohibited=/\b(?:if|would|could|maybe|don't|do not|never|instead of|unless|(?:after|once|when|before|as soon as) (?:i|we|you|it|resting))\b/;
const chamber='Sealed Chamber';
const archive='Sect Archive';
const tower='Bell Tower';
const court='Rain Court';

// All familiar locations remain available for revisits once Chapter II opens.
// Chapter III adds only the selected lead, not the other routes' destinations.
function stops(world,state){
  return [
    [world.setting,['testing plaza','plaza']],
    [archive,['archive','archives','records hall']],
    [tower,['watchroom','tower stairs']],
    [court,['outer court','rain courtyard','court steps']],
    ...(state.clues.length>=3?[[chamber,['chamber']]]:[]),
    ...(state.chapterThree?[[chapterThreeLead(state).place,[]],[gateForum,[]]]:[]),
  ];
}
function block(world,state,place){
  if(place===gateForum&&!state.chapterThree?.record)return 'Bring your evidence to the South Gate first.';
  if(place===chamber&&state.location!==world.setting&&state.location!==chamber)return 'The chamber entrance is beneath the Testing Plaza. Return to the plaza first.';
  return '';
}
const mapLine=(world,state,places)=>'You are at **'+state.location+'**.\n\nPlaces you can reach:\n'+places.filter(([name])=>name!==state.location)
  .map(([name])=>'• '+name+(name===chamber&&state.location!==world.setting?' (via the Testing Plaza)':name===gateForum&&!state.chapterThree?.record?' (after you collect the gate record)':'')).join('\n');
export function recordSectTravel(state,place,chapter){
  if(place!==state.location){
    state.sectPreviousStop={chapter,from:state.location,at:place};
    state.previousLocation=state.location;
    state.location=place;
  }
}
function previous(state,places,chapter){
  const valid=place=>place!==state.location&&places.some(([name])=>name===place);
  const record=state.sectPreviousStop;
  if(record?.chapter===chapter&&record.at===state.location&&valid(record.from))return record.from;
  // Older saves can have a stale prologue previousLocation. The most recent
  // distinct recorded location is stronger evidence; don't guess if omitted.
  const from=(state.timeline??[]).findLast(entry=>entry.location!==state.location)?.location;
  return valid(from)?from:undefined;
}
// Public map data is derived from the same destinations and guards as travel.
export function sectMap(world,state){
  const places=stops(world,state), chapter=state.chapterSix?6:state.chapterFive?5:state.chapterFour?4:state.chapterThree?3:2;
  const prior=previous(state,places,chapter);
  const destinations=places.filter(([name])=>name!==state.location).map(([name])=>({
    name,command:'Go to '+name,blockedBy:block(world,state,name)
  }));
  return {current:state.location,destinations,previous:destinations.find(p=>p.name===prior)?.name ?? null};
}
function familiarScene(world,state,place){
  if(place===chamber)return 'The old stone seal is still marked by the same incident. No new evidence has appeared.';
  if(place===court)return state.chapterTwo.ending?'The notice board is damp. Sui is nearby; the hearing decision already stands.':
    'Rain Court smells of wet cloth and ink. Marshal Sui watches the disciples gather. “If you want the council to listen, bring something it cannot explain away.”';
  if(place===tower)return state.chapterTwo.ending?'Mei is at the tower steps. The bell hangs in the watchroom.':
    'Mei sits on the tower steps oiling a lantern. Inside, the bell sways without a sound.';
  if(place===archive)return state.chapterTwo.ending?'Wen keeps the old ledgers at his desk.':
    'Wen pulls two ledgers apart and lays them end to end. “Only one of these is mine.”';
  return state.chapterThree?'Lin has left the practice lamps lit. The Testing Plaza is quiet.':
    'At the Testing Plaza, Lin has cleared the last test fixture away. He leaves one lamp lit for you.';
}
export function sectNavigation(world,state,intent,visit){
  if(!state.chapterTwo)return;
  const {text,type,action,deferred,incompleteQuote}=intent;
  const chapter=state.chapterSix?6:state.chapterFive?5:state.chapterFour?4:state.chapterThree?3:2;
  const places=stops(world,state);
  const overview=()=>mapLine(world,state,places);
  const find=target=>places.find(([name,aliases])=>[name,...aliases].some(x=>stopName(x)===stopName(target)))?.[0];
  if(map.test(text))return say(overview()+'\nNo time passed.');
  const q=question.exec(text);
  const back=backtrack.test(text), trace=askPreviousStop.test(text);
  const moving=move.exec(text);
  const advisory=['question','stats','help','advice','meta','plan','restart'].includes(type)||text.includes('?')||prohibited.test(text);
  let destination;
  if(back||trace){
    destination=previous(state,places,chapter);
    if(!destination)return say('This playthrough has no recorded previous stop in the current map. '+overview()+' No time passed.');
    if(trace||advisory)return say('Your previous stop was **'+destination+'**. You are still at **'+state.location+'**.'+(block(world,state,destination)?' '+block(world,state,destination):'')+' No time passed.');
  }else if(q){
    destination=find(q[1]);
    // A character/location query may belong to a more specific dialogue.
    if(!destination)return;
    if(destination===state.location)return say('You’re already at **'+destination+'**. No time passed.');
    return say((block(world,state,destination)||'Say “Go to '+destination+'” when you’re ready.')+' No time passed.');
  }else if(moving){
    destination=find(moving[1]);
    if(!destination){
      // Movement combined with a conversation is intentionally left to the
      // dialogue resolver unless it was classified as a plain travel command.
      if(action!=='travel')return;
      return commandHint(intent,availableTravel(sectMap(world,state)))??say('Choose a single place on this chapter’s map. '+overview()+' No time passed.');
    }
    if(advisory)return say((destination===state.location?'You’re already at **'+destination+'**.':block(world,state,destination)||'Say “Go to '+destination+'” when you’re ready.')+' No time passed.');
  }else return;
  if(advisory||deferred||incompleteQuote)return say('Send the travel command on its own when ready. No time passed.');
  if(destination===state.location)return say('You’re already at **'+destination+'**. No time passed.');
  const blocker=block(world,state,destination);
  if(blocker)return say(blocker+' No time passed.');
  recordSectTravel(state,destination,chapter);
  return act('You arrive at **'+destination+'**. '+(visit?.(destination)||familiarScene(world,state,destination)));
}
