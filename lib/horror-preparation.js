import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

const COPY='Copy the ritual warning';
const SIGNAL='Agree on a retreat signal';
const applies=world=>world.custom && /^c-[a-f0-9]{32}$/.test(world.id) && world.genre==='Horror';
const say=narration=>({narration,resolved:false});
const pathFor=text=>/^(?:copy (?:the )?ritual warning|make a copy of (?:the )?ritual warning)$/.test(text)?'warning':
  /^(?:agree on (?:a |the )?retreat signal|plan (?:a |the )?retreat signal)$/.test(text)?'signal':null;
const record=state=>state.horrorPreparation==='warning'?'You copied the ritual warning without reproducing the bargain.':
  state.horrorPreparation==='signal'?'You and your companion agreed on a retreat signal.':'No cellar preparation is recorded.';
const location=world=>world.clues.x4.at;
const ready=(world,state)=>!state.ending&&state.clues.length>=4&&state.location===location(world)&&!state.horrorPreparation;
export const horrorPreparationChoices=(world,state)=>applies(world)&&ready(world,state)?[COPY,SIGNAL]:[];
export const horrorPreparationOffer=(world,state)=>applies(world)&&ready(world,state)?
  world.npcs.ally.name+' turns the journal over. “If we burn it, its warning will be gone too. We could copy just the warning. Or agree on a signal to leave if the voice starts using our names.” Either preparation takes one turn. Neither guarantees safety, and you can choose an ending without preparing.':'';

export function resolveHorrorPreparation(world,state,intent,move,address){
  if(!applies(world))return;
  const {text,type,deferred,incompleteQuote}=intent;
  const cmd=text.replace(/[.!? ]+$/,'').trim(), ally=world.npcs.ally;
  const path=pathFor(cmd);
  const hypothetical=cmd.replace(/^(?:should|can|could|would) (?:i|we) |^what (?:(?:happens|would happen) )?if (?:i|we) /,'');
  const asks=Boolean(path&&(text.includes('?')||['question','advice','plan','help'].includes(type))||hypothetical!==cmd&&pathFor(hypothetical));
  const about=address?.npc?.id==='ally'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&
    /^(?:about (?:the |our )?(?:cellar preparation|ritual warning|retreat signal)|how (?:can|should) we prepare for the cellar)$/.test(address.topic);
  const follow=state.conversation?.person===ally.name&&state.conversation?.topic==='horror-preparation'&&Boolean(shortFollowup(text));
  const status=/^(?:(?:show|check|review) (?:me )?(?:my |the |our )?(?:cellar preparation|retreat plan)|what (?:is (?:my |our |the )?(?:cellar preparation|retreat plan)|did (?:i|we) decide about the cellar))$/.test(cmd);
  if(!path&&!asks&&!about&&!follow&&!status)return;
  if(state.ending)return say(record(state)+' The chapter has ended; this record cannot be changed. No action taken.');
  const early=state.clues.length<4;
  const guidance=early?'Read the journal in the Attic first. We do not know how the bargain works yet.':
    'Copy only the caution about names so it can survive if the journal is burned. Or agree on a retreat signal together, without calling out a name. Either takes one turn; neither grants protection or new evidence.';
  const availability=!early&&state.location!==location(world)?' Return to the Attic to prepare.':'';
  if(asks||path&&(deferred||incompleteQuote)||status)return say((state.horrorPreparation?record(state):guidance+availability)+' No action taken.');
  if(about||follow){
    focusCharacter(state,ally.name);state.conversation.topic='horror-preparation';
    if(state.horrorPreparation==='warning')return say(ally.name+' touches the folded note. “We kept the warning, not the bargain itself. If somebody comes looking for answers after tonight, at least they will have that.”');
    if(state.horrorPreparation==='signal')return say(ally.name+' taps twice against the banister. “If I hear your voice from the wrong end of the room, I won’t answer it. Two taps means we leave together.”');
    if(early)return say(ally.name+' keeps the lantern low. “I would rather know what was promised before we make any plans.” '+guidance);
    return say(ally.name+' says, “I don’t know what is waiting downstairs. We can leave something behind for the next person, or make sure we know when to go.” '+guidance+availability);
  }
  if(state.horrorPreparation)return say(record(state)+' No second preparation is needed. No time spent.');
  if(early)return say('Read the journal in the Attic first. No time spent.');
  if(state.location!==location(world))return say('Return to the Attic to prepare. No time spent.');
  state.horrorPreparation=path;
  if(path==='warning')state.inventory.push({name:'Ritual warning copy',qty:1});
  focusCharacter(state,ally.name);state.conversation.topic='horror-preparation';
  return move(path==='warning'?
    'You copy the journal’s caution about using names, leaving out the invocation and signature. '+ally.name+' folds the new sheet and gives it to you. “Someone should know what not to repeat.” You keep the ritual warning copy. The original remains intact. No new clue is found.':
    ally.name+' puts the lantern down and taps the banister twice. You return the signal. “If either of us hears a name in the dark, we won’t answer. Two taps means leave together.” The agreement is yours, not a promise from the house. No new clue is found.');
}

export function horrorPreparationEnding(world,state,ending){
  if(!applies(world))return '';
  if(state.horrorPreparation==='warning')return ending==='a'?
    'At the open entrance, your warning copy is the only written remnant of the ritual. It tells the next visitor what to avoid without preserving the bargain itself.':
    'At the open entrance, you place the folded warning beside the intact journal. The note warns anyone reading the record why they should not repeat the name aloud.';
  if(state.horrorPreparation==='signal')return ending==='a'?
    'Your companion taps the banister twice as the last scratch fades. You stop at the open doorway together without calling back into the dark.':
    'The voice calls again from the cellar. Two taps on the banister cut through it. You both reach the open entrance without answering, leaving the caretaker to face the bargain they made.';
  return '';
}
