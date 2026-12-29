import {adventureNpcLocation} from './custom.js';
import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

const escort='Escort the witness to the Records Office';
const checkIn='Arrange a witness check-in';
const applies=world=>world.custom&&/^c-[a-f0-9]{32}$/.test(world.id)&&world.genre==='Mystery';
const say=narration=>({narration,resolved:false});
const pathFor=text=>/^(?:escort|walk|accompany) (?:the )?witness to (?:the )?records office$/.test(text)?'escort':
  /^(?:arrange|set up|agree on) (?:a |the )?(?:witness check[- ]?in|check[- ]?in with (?:the )?witness)$/.test(text)?'check-in':null;
const recorded=state=>state.mysteryWitnessPlan==='escort'?'You escorted the witness to the staffed Records Office.':
  state.mysteryWitnessPlan==='check-in'?'The witness chose to stay at the bar and agreed to a check-in after the case.':'No witness plan is recorded.';
const present=(world,state)=>adventureNpcLocation(world,state,world.npcs.inf)===state.location;
const ready=(world,state)=>!state.ending&&state.clues.length>=3&&!state.mysteryWitnessPlan&&present(world,state);
export const mysteryPlanChoices=(world,state)=>applies(world)&&ready(world,state)?[escort,checkIn]:[];
export const mysteryPlanOffer=(world,state)=>applies(world)&&state.clues.length===3&&ready(world,state)?
  world.npcs.inf.name+' looks toward the empty doorway. “I can wait at the staffed Records Office, or stay here if we agree when you’ll come back. I want to choose where I wait.” Either plan takes one turn and is optional. The file is still your next lead.':'';

export function resolveMysteryPlan(world,state,intent,move,address){
  if(!applies(world))return;
  const {text,type,deferred,incompleteQuote}=intent, witness=world.npcs.inf;
  const command=text.replace(/[.!? ]+$/,'').trim();
  const path=pathFor(command);
  const hypothetical=command.replace(/^(?:should|can|could) (?:i|we) |^what (?:(?:happens|would happen) )?if (?:i|we) /,'');
  const asks=Boolean(path&&(text.includes('?')||['question','advice','plan','help'].includes(type))||hypothetical!==command&&pathFor(hypothetical));
  const roleAsk=/^ask (?:the )?(?:local )?witness (?:about (?:their |your |the )?(?:safety|witness plan|check[- ]?in)|where (?:they|you) want to wait)$/.test(command);
  const unique=Object.values(world.npcs).filter(n=>n.name===witness.name).length===1;
  const about=roleAsk||address?.npc?.id==='inf'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&
    /^(?:about (?:their |your |the )?(?:safety|witness plan|check in)|where (?:they|you) want to wait)$/.test(address.topic);
  const follow=unique&&state.conversation?.person===witness.name&&state.conversation?.topic==='mystery-witness'&&Boolean(shortFollowup(text));
  const status=/^(?:(?:show|check|review) (?:me )?(?:my |our |the )?witness plan|what (?:is (?:my |our |the )?witness plan|did (?:i|we) decide about the witness))$/.test(command);
  if(!path&&!asks&&!about&&!follow&&!status)return;
  if(state.ending)return say(recorded(state)+' The chapter has ended; this plan cannot be changed. No action taken.');
  const guidance='Offer to escort the witness to the staffed Records Office (you travel together), or arrange a check-in after the case while they stay at the bar. Either takes one turn. Neither adds evidence or guarantees safety; the witness chooses to accept the arrangement.';
  const location=world.locations[adventureNpcLocation(world,state,witness)].name;
  const availability=state.clues.length<3?' Hear the witness’s account first.':!present(world,state)?' Go to '+location+' to speak with the witness.':'';
  const focus=()=>{
    if(unique){focusCharacter(state,witness.name);state.conversation.topic='mystery-witness';}
    else delete state.conversation;
  };
  if(asks||path&&(deferred||incompleteQuote)||status)return say((state.mysteryWitnessPlan?recorded(state):guidance+availability)+' No action taken.');
  if(about||follow){
    if(!present(world,state))return say(witness.name+' is at '+location+'. No action taken.');
    if(state.clues.length<3)return say(witness.name+' says, “Hear me out first. Then we can decide what to do.” No action taken.');
    focus();
    if(state.mysteryWitnessPlan==='escort')return say(follow
      ? witness.name+' pulls a chair closer to the clerk’s desk. “I wanted a place where I am not shut up alone. I can speak for myself here.”'
      : witness.name+' says, “The clerk said I can wait here while you look for the file. I came because I wanted to.”');
    if(state.mysteryWitnessPlan==='check-in')return say(follow
      ? witness.name+' glances at the door. “I know who comes through here. I wanted to stay, not disappear. Come back as we agreed.”'
      : witness.name+' says, “I’m staying here. We agreed you’ll come back after the case, and I know what to do if I need help.”');
    return say(witness.name+' says, “I want to choose where I wait. The office has staff, but I know this bar. Let’s agree what happens next.” '+guidance);
  }
  if(state.mysteryWitnessPlan)return say(recorded(state)+' You already agreed on an arrangement. No time spent.');
  if(state.clues.length<3)return say('Hear the witness’s account first. No time spent.');
  if(!present(world,state))return say('Go to '+location+' to speak with '+witness.name+'. No time spent.');
  state.mysteryWitnessPlan=path;
  if(path==='escort'){
    state.previousLocation=state.location;
    state.location=world.clues.x4.at;
  }
  focus();
  return move(path==='escort'
    ? witness.name+' sets the glass down. “Yes. The office clerk knows me. Let’s go together.” You and '+world.npcs.ally.name+' walk with the witness to the Records Office. The clerk brings out a chair. The witness chooses to wait beside the desk while you search for the file. No new clue is found.'
    : witness.name+' shakes their head at the door. “I would rather wait here. Come back after you deal with the file.” You and '+world.npcs.ally.name+' agree to check in after the case. The witness stays at the Back-Alley Bar, on their own terms. No new clue is found.');
}

export function mysteryPlanEnding(world,state,path){
  if(!applies(world)||!state.mysteryWitnessPlan)return '';
  const witness=world.npcs.inf.name,ally=world.npcs.ally.name;
  if(state.mysteryWitnessPlan==='escort')return path==='a'
    ? 'The office clerk stays with '+witness+' while you present the unredacted file. The witness is called to speak only if they choose to, rather than being brought into the confrontation without warning.'
    : 'The reporter visits the staffed office and asks '+witness+' whether they want to comment. The witness can decide for themselves; the file is published without making their cooperation a condition.';
  return path==='a'
    ? ally+' returns to the bar for the agreed check-in. '+witness+' hears that the case is closed directly from your companion rather than through a rumor.'
    : 'The agreed check-in takes place before the paper goes out. '+witness+' chooses not to give an interview; the independent record is enough for the story, and they hear what will appear in print.';
}
