import {shortFollowup} from './follow-up.js';
import {focusCharacter} from './character-memory.js';

const count='Count the steps with Wynn';
const lead='Let Wynn lead with the lantern';
const isBlackwood=world=>world.id==='p14' && world.custom;
const say=narration=>({narration,resolved:false});
const ready=state=>state.location==='l2' && state.clues.length>=2 && state.clues.length<4 && !state.ending && !state.wynnSupport;
export function blackwoodChoices(world,state) {
  return isBlackwood(world) && ready(state) ? [count,lead] : [];
}
export function resolveBlackwoodSupport(world,state,intent,move) {
  if(!isBlackwood(world)||state.ending)return;
  const {text,type,deferred,incompleteQuote}=intent;
  const command=text.replace(/[.!? ]+$/,'').trim();
  const path=command.toLowerCase()===count.toLowerCase()?'count':command.toLowerCase()===lead.toLowerCase()?'lead':null;
  const hypothetical=command.replace(/^(?:should|can|could) (?:i|we) |^what (?:(?:happens|would happen) )?if (?:i|we) /,'');
  const asks=path && (text.includes('?')||['question','advice','plan'].includes(type)) ||
    hypothetical!==command && [count.toLowerCase(),lead.toLowerCase()].includes(hypothetical);
  const about=/^ask wynn about (?:the )?(?:stairs|lantern|steps|plan|fear)[.!? ]*$/.test(text);
  const follow=state.conversation?.person==='Wynn' && state.conversation?.topic==='blackwood-support' &&
    Boolean(shortFollowup(text));
  if(!path&&!asks&&!about&&!follow)return;
  const guidance='We can count our steps so we know when the house changes, or let Wynn lead with the lantern. Either takes one turn and finds no clue.';
  if(asks || path && (deferred||incompleteQuote))return say(state.wynnSupport?'Wynn remembers the plan. Nothing has changed.':'Nothing has changed. '+guidance);
  if(about||follow){
    focusCharacter(state,'Wynn');state.conversation.topic='blackwood-support';
    return say(state.wynnSupport==='count'
      ? follow?'“The house can copy a voice,” Wynn says. “But if the stair count changes, we both know something is wrong.”':'Wynn holds up ten fingers. “Eleven steps down. We counted them together.”'
      : state.wynnSupport==='lead'
        ? follow?'“I was tired of following something I couldn’t see,” Wynn says. “Holding the light let me choose where to look.”':'Wynn lifts the lantern. “You let me choose the way. I’m keeping the light in front of us.”'
        : state.clues.length<2?'Wynn looks downstairs. “Let’s see what is scratching first.”':guidance);
  }
  if(state.wynnSupport)return say('Wynn remembers your plan. You don’t need to make it again.');
  if(state.clues.length<2)return say('Find out what was kept in the Cellar first.');
  if(state.clues.length>=4)return say('You have the journal now. Decide how to end the bargain.');
  if(state.location!=='l2')return say('Go to the Cellar to make a plan with Wynn.');
  state.wynnSupport=path;
  focusCharacter(state,'Wynn');state.conversation.topic='blackwood-support';
  return move(path==='count'
    ? 'You and Wynn count eleven steps to the cellar floor. On the way back up, the house whispers twelve. Wynn counts the last step out loud anyway. Eleven. “Now we know which voice to trust.”'
    : 'Wynn takes the lantern from your hand. The light trembles at first, then steadies. Instead of following the whistle, Wynn lights each step before moving. “I get to decide where we look.”');
}
export function blackwoodEnding(world,state,path){
  if(!isBlackwood(world)||!state.wynnSupport)return '';
  if(state.wynnSupport==='count')return path==='a'
    ? 'On the way out Wynn counts eleven steps. No extra voice answers this time.'
    : 'Wynn counts eleven steps with you. At the door the house whispers twelve again, but neither of you turns back.';
  return path==='a'
    ? 'Wynn leads you through the hall with the lantern. At the open door, Wynn blows out the flame.'
    : 'Wynn shines the lantern on the journal as you cross the threshold. The proof leaves with you, not the voice.';
}
