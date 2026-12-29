import {adventureNpcLocation} from './custom.js';
import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

const verify='Verify the log timeline';
const brief='Brief a neutral crew observer';
const applies=world=>world.custom && /^c-[a-f0-9]{32}$/.test(world.id) && world.genre==='Sci-Fi';
const say=narration=>({narration,resolved:false});
const pathFor=text=>/^(?:verify (?:the )?log timeline|check (?:the )?log timeline|verify (?:the )?evidence timeline)$/.test(text)?'verified':
  /^(?:brief (?:a |the )?(?:neutral )?crew observer|ask (?:a |the )?neutral crew observer to listen)$/.test(text)?'observer':null;
const recorded=state=>state.scifiEvidencePlan==='verified'?'You verified the log timeline with your companion.':
  state.scifiEvidencePlan==='observer'?'You briefed a neutral crew observer with your companion.':'No evidence plan is recorded.';
const location=world=>world.clues.x4.at;
const ready=(world,state)=>!state.ending&&state.clues.length>=4&&state.location===location(world)&&!state.scifiEvidencePlan;
// A witness can agree to be identified publicly or restrict the planned
// presentation. The original statement remains on record in either case.
const witnessChoices={public:'Invite the airlock witness to speak',private:'Keep the airlock witness out of the presentation'};
const witnessPath=cmd=>/^(?:invite|ask) (?:the )?airlock witness to speak(?: publicly)?$/.test(cmd)?'public':
  /^(?:keep|leave) (?:the )?airlock witness out of (?:the )?presentation$/.test(cmd)?'private':null;
const witnessMention=/\b(?:airlock witness to speak|airlock witness out of (?:the )?presentation|witness privacy|witness consent|witness plan)\b/;
const witnessPlace=(world,state)=>adventureNpcLocation(world,state,world.npcs.inf);
function witnessBlock(world,state){
  if(state.ending)return 'The chapter has ended.';
  if(state.clues.length<4)return 'Find the sealed case first.';
  const loc=witnessPlace(world,state);
  if(state.location!==loc)return 'Speak to the witness in the '+world.locations[loc].name+'.';
  return '';
}
function witnessStatus(state){
  if(state.scifiWitnessPlan==='public')return state.ending?'The witness chose to speak about the airlocks in the presentation. Their statement was limited to what they saw.':'The witness agreed to speak publicly about what they saw at the airlocks. No public statement has happened yet.';
  if(state.scifiWitnessPlan==='private')return state.ending?'You presented the physical evidence without reading the witness’s name or statement aloud. Their original statement remains on record.':'You agreed not to name the witness or read their statement aloud. The original named statement remains on record.';
  return 'No witness presentation plan is recorded.';
}
function witnessHelp(world,state){
  return witnessStatus(state)+' '+(state.ending?'The chapter is complete.':state.clues.length<4?'Find the sealed case before planning the presentation.':'You can invite the witness to speak voluntarily, or keep them out of the presentation. Either takes one turn. The original record and four clues stay intact; neither chooses an ending.')+' '+(witnessBlock(world,state)||'');
}
function witnessOptions(world,state){
  if(state.ending||state.clues.length<4||state.scifiWitnessPlan)return [];
  const loc=witnessPlace(world,state);
  return state.location===loc?Object.values(witnessChoices):['Go to '+world.locations[loc].name];
}
function resolveWitnessPlan(world,state,intent,move,address){
  const {type,text,deferred,incompleteQuote}=intent,cmd=text.replace(/[.!? ]+$/,'').trim(),path=witnessPath(cmd),witness=world.npcs.inf;
  const unique=Object.values(world.npcs).filter(n=>n.name===witness.name).length===1;
  const about=address?.npc?.id==='inf'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&
    /^(?:about (?:the |your )?(?:witness privacy|witness consent|witness plan|presentation)|whether (?:you|they) (?:want|wish) to speak)$/.test(address.topic);
  const follow=unique&&state.conversation?.person===witness.name&&state.conversation?.topic==='scifi-witness'&&(!address||address.npc?.id==='inf')&&Boolean(shortFollowup(address?.topic??text));
  if(!path&&!witnessMention.test(cmd)&&!about&&!follow)return;
  if(state.ending)return say(witnessStatus(state)+' The chapter has ended. No action taken.');
  const problem=witnessBlock(world,state);
  if((about||follow)&&!deferred&&!incompleteQuote&&!intent.plan){
    if(problem)return say(witnessHelp(world,state)+' No action taken.');
    if(unique){focusCharacter(state,witness.name);state.conversation.topic='scifi-witness';}else delete state.conversation;
    return say(witness.name+' says, “'+(state.scifiWitnessPlan==='public'?'I saw the officer at the airlocks. I will say that in my own words, but I did not inspect what was inside the case.':state.scifiWitnessPlan==='private'?'My original statement is already on record. Please let the evidence speak without bringing me in front of the crew.':follow?'I still have to work beside these people tomorrow. I can choose to speak, but I should not be made to.':'I was told to forget what I saw. If I speak, let me say only what I actually witnessed.')+'” '+witnessStatus(state)+' No action taken.');
  }
  if(!path||text.includes('?')||['question','advice','help','plan','meta','stats'].includes(type)||deferred||incompleteQuote)
    return say(witnessHelp(world,state)+' No action taken.');
  if(state.scifiWitnessPlan)return say('You already agreed on the witness’s presentation. '+witnessStatus(state)+' No time spent.');
  if(problem)return say(problem+' No time spent.');
  const item=path==='public'?'Witness presentation consent':'Witness privacy agreement';
  state.scifiWitnessPlan=path;state.inventory.push({name:item,qty:1});
  if(unique){focusCharacter(state,witness.name);state.conversation.topic='scifi-witness';}else delete state.conversation;
  return move(path==='public'
    ?witness.name+' closes the shift log. “I will speak about seeing the officer at the airlocks. I will not guess what was inside the case.” You record **Witness presentation consent ×1**. No new clue and no public statement yet.'
    :witness.name+' folds the shift log shut. “Keep the original statement intact, but please do not put my name on the crew screens.” You record **Witness privacy agreement ×1**. The original named statement remains on record. No new clue and no ending yet.');
}
export const scifiPlanChoices=(world,state)=>applies(world)&&!state.ending?[
  ...(ready(world,state)?[verify,brief]:state.clues.length>=4&&!state.scifiEvidencePlan?['Go to Airlock Gallery']:[]),
  ...witnessOptions(world,state)]:[];

export const scifiPlanOffer=(world,state)=>applies(world)&&ready(world,state)?
  world.npcs.ally.name+' holds up both versions of the records. “We can verify the timeline so the crew can check the dates, or ask a neutral observer to question us.” Either preparation takes one turn. You can also go straight to the final choice.':'';

export function resolveScifiPlan(world,state,intent,move,address){
  if(!applies(world))return;
  const witness=resolveWitnessPlan(world,state,intent,move,address);if(witness)return witness;
  const {text,type,deferred,incompleteQuote}=intent;
  const command=text.replace(/[.!? ]+$/,'').trim();
  const ally=world.npcs.ally;
  const path=pathFor(command);
  const hypothetical=command.replace(/^(?:should|can|could) (?:i|we) |^what (?:(?:happens|would happen) )?if (?:i|we) /,'');
  const asks=Boolean(path&&(text.includes('?')||['question','advice','plan','help'].includes(type))||hypothetical!==command&&pathFor(hypothetical));
  const about=address?.npc?.id==='ally'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&
    /^(?:about (?:the |our )?(?:evidence plan|log timeline|crew observer)|how (?:can|should) we present the evidence)$/.test(address.topic);
  const unique=Object.values(world.npcs).filter(n=>n.name===ally.name).length===1;
  const follow=unique&&state.conversation?.person===ally.name&&state.conversation?.topic==='scifi-evidence'&&Boolean(shortFollowup(text));
  const status=/^(?:(?:show|check|review) (?:me )?(?:my |the |our )?evidence plan|what (?:is (?:my |our |the )?evidence plan|did (?:i|we) decide about the evidence))$/.test(command);
  if(!path&&!asks&&!about&&!follow&&!status)return;
  if(state.ending)return say(recorded(state)+' The chapter has ended; this record cannot be changed. No action taken.');
  const guidance='Verify the log timeline together so you can show which entries were edited and how the power readings fit. Or brief a neutral crew observer so someone outside the investigation can question the presentation. Either takes one turn and creates a record, not a clue or an ending.';
  const availability=state.clues.length<4?' Find the sealed case first.':state.location!==location(world)?' Return to the Airlock Gallery to prepare.':'';
  if(asks||path&&(deferred||incompleteQuote)||status)return say((state.scifiEvidencePlan?recorded(state):guidance+availability)+' No action taken.');
  if(about||follow){
    if(deferred||incompleteQuote||intent.plan)return say('Ask one evidence question at a time. No action taken.');
    if(unique){focusCharacter(state,ally.name);state.conversation.topic='scifi-evidence';}else delete state.conversation;
    if(state.scifiEvidencePlan==='verified')return say(follow
      ? ally.name+' taps the gap on the timeline. “The erased minutes are the point, but our interpretation isn’t proof by itself. Anyone should be able to check our sequence.”'
      : ally.name+' says, “The timeline separates the original entries from the ones somebody edited. Both versions are still there.”');
    if(state.scifiEvidencePlan==='observer')return say(follow
      ? ally.name+' checks the observer’s note. “They aren’t here to agree with us. They’re here to make us answer the questions we would rather skip.”'
      : ally.name+' says, “A neutral observer has read the evidence and written down what they still want explained.”');
    if(state.clues.length<4)return say(ally.name+' says, “We have not found the complete record yet. We should not decide what to present until the case is in our hands.”'+availability);
    return say(ally.name+' says, “The crew needs more than our word. We can make the sequence easy to check, or bring someone in who owes us nothing.” '+guidance+availability);
  }
  if(state.scifiEvidencePlan)return say(recorded(state)+' No second preparation is needed. No time spent.');
  if(state.clues.length<4)return say('Find the sealed case first. No time spent.');
  if(state.location!==location(world))return say('Return to the Airlock Gallery to prepare. No time spent.');
  state.scifiEvidencePlan=path;
  state.inventory.push({name:path==='verified'?'Verified log timeline':'Crew observer note',qty:1});
  if(unique){focusCharacter(state,ally.name);state.conversation.topic='scifi-evidence';}else delete state.conversation;
  return move(path==='verified'
    ? 'You and '+ally.name+' lay out the edited entries and the raw power readings in order. You mark the missing minutes without filling in anything you cannot prove. “If they challenge us, we can show the original and the gap.” You keep the verified log timeline. No new clue is found.'
    : 'You ask a crew observer from a different shift to review your evidence. '+ally.name+' lets them read without interrupting. They write down the questions they will ask when the evidence is presented. “I am not promising to take your side,” they say. You keep the crew observer note. No new clue is found.');
}

function evidenceEnding(world,state,path){
  if(!applies(world)||!state.scifiEvidencePlan)return '';
  if(state.scifiEvidencePlan==='verified')return path==='a'
    ? 'The verified timeline stays lit beside the case. When the senior officer disputes the hour, the crew can compare the original reading with the changed log instead of trusting a claim.'
    : 'The broadcast includes the verified timeline. Crewmates compare the missing minutes with their shift records and use the sequence to make sense of the evidence.';
  return path==='a'
    ? 'The neutral crew observer asks both sides to explain the missing minutes in front of the deck. Their note records the questions and answers rather than declaring victory on your behalf.'
    : 'The neutral crew observer reads the unanswered questions over the open channel. The crew asks for a hearing where the original records and the officer’s response can both be heard.';
}

export function scifiPlanEnding(world,state,path){
  if(!applies(world))return '';
  const evidence=evidenceEnding(world,state,path);
  const witness=world.npcs.inf.name;
  const statement=state.scifiWitnessPlan==='public'?(path==='a'
    ?witness+' chooses to speak on the Command Deck, describing only the officer’s presence by the airlocks. The case itself establishes what was hidden, not their guess.'
    :witness+' chooses to speak on the open channel about seeing the officer at the airlocks. They explicitly leave the contents of the case to the recorded evidence.')
    :state.scifiWitnessPlan==='private'?'You present the edited logs, power readings and case without reading the witness’s name or statement aloud. Their original statement remains on record for any later review.':'';
  return [evidence,statement].filter(Boolean).join(' ');
}
