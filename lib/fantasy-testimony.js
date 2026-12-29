import {adventureNpcLocation} from './custom.js';
import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

const signed='Record a signed witness statement';
const anonymous='Keep the witness anonymous';
const applies=world=>world.custom && /^c-[a-f0-9]{32}$/.test(world.id) && world.genre==='Fantasy';
const say=narration=>({narration,resolved:false});
const pathFor=text=>/^(?:record (?:a |the )?signed (?:witness )?statement|record signed testimony)$/.test(text)?'signed':
  /^(?:keep (?:the )?witness anonymous|record (?:an |the )?anonymous (?:witness )?statement|keep (?:the )?witness(?:'s)? name private)$/.test(text)?'anonymous':null;
const recorded=state=>state.fantasyWitnessPlan==='signed'?'You recorded a signed witness statement.':
  state.fantasyWitnessPlan==='anonymous'?'You kept the witness anonymous and recorded an unsigned statement.':'No testimony plan is recorded.';
const present=(world,state)=>adventureNpcLocation(world,state,world.npcs.inf)===state.location;
const ready=(world,state)=>!state.ending && state.clues.length>=3 && !state.fantasyWitnessPlan && present(world,state);
export const fantasyTestimonyChoices=(world,state)=>applies(world)&&ready(world,state)?[signed,anonymous]:[];

export function resolveFantasyTestimony(world,state,intent,move,address){
  if(!applies(world))return;
  const {text,type,deferred,incompleteQuote}=intent;
  const command=text.replace(/[.!? ]+$/,'').trim();
  const witness=world.npcs.inf;
  const askedSigner=address?.npc?.id==='inf' && address.verb==='ask' && /^(?:to sign (?:a |the )?(?:witness )?statement|to sign (?:the )?testimony)$/.test(address.topic);
  const path=pathFor(command) ?? (askedSigner?'signed':null);
  const hypothetical=command.replace(/^(?:should|can|could) (?:i|we) |^what (?:(?:happens|would happen) )?if (?:i|we) /,'');
  const asks=Boolean(path&&(text.includes('?')||['question','advice','plan','help'].includes(type))||hypothetical!==command&&pathFor(hypothetical));
  const about=address?.npc?.id==='inf' && /^(?:ask|question|talk to|speak to)$/.test(address.verb) &&
    /^(?:about (?:the |your )?(?:testimony|statement|signature|anonymity)|why (?:sign|stay anonymous))$/.test(address.topic);
  const follow=state.conversation?.person===witness.name&&state.conversation?.topic==='fantasy-testimony'&&Boolean(shortFollowup(text));
  const status=/^(?:what (?:did (?:i|we) decide about (?:the )?(?:witness|testimony)|is (?:my |our |the )?testimony plan|(?:testimony|witness) options (?:do i have|are available))|show (?:me )?(?:my |the )?testimony plan|(?:check|review) (?:my |the )?testimony plan)$/.test(command);
  if(!path&&!asks&&!about&&!follow&&!status)return;
  if(state.ending)return say(recorded(state)+' The chapter has ended; this record cannot be changed. No action taken.');
  const guidance='You can record a signed statement, so the witness can stand behind their own account, or keep the witness anonymous and rely on the independent records. Either takes one turn and makes a statement item, not a new clue or an ending.';
  const location=world.locations[adventureNpcLocation(world,state,witness)].name;
  const availability=state.clues.length<3?' Hear the witness’s account of the missing pages first.':!present(world,state)?' Go to '+location+' to speak with '+witness.name+'.':'';
  if(asks||path&&(deferred||incompleteQuote)||status)return say((state.fantasyWitnessPlan?recorded(state):guidance+availability)+' No action taken.');
  if(about||follow){
    if(!present(world,state))return say(witness.name+' is at '+location+'. No action taken.');
    if(state.clues.length<3)return say(witness.name+' looks down at the register. “Let me tell you what I know first.” No action taken.');
    focusCharacter(state,witness.name);state.conversation.topic='fantasy-testimony';
    if(state.fantasyWitnessPlan==='signed')return say(follow
      ? witness.name+' touches the signature. “I took the money. If I speak up, I must answer for that too.”'
      : witness.name+' says, “You have my signed statement. I’ll answer for my own words.”');
    if(state.fantasyWitnessPlan==='anonymous')return say(follow
      ? witness.name+' folds the unsigned copy. “Somebody may still suspect me. But I don’t have to put my name in their hands.”'
      : witness.name+' says, “Keep my name off the copy. The records can stand for themselves.”');
    return say(witness.name+' hesitates. “I can sign it, but then I must answer for taking the money. Or you can keep my name off it and let the records speak.” '+guidance);
  }
  if(state.fantasyWitnessPlan)return say(recorded(state)+' You do not need a second statement. No time spent.');
  if(state.clues.length<3)return say('Hear the witness’s account of the missing pages first. No time spent.');
  if(!present(world,state))return say('Go to '+location+' to speak with '+witness.name+'. No time spent.');
  state.fantasyWitnessPlan=path;
  state.inventory.push({name:path==='signed'?'Signed witness statement':'Unsigned witness statement',qty:1});
  focusCharacter(state,witness.name);state.conversation.topic='fantasy-testimony';
  return move(path==='signed'
    ? witness.name+' reads the copy of their account twice, then signs it. “Don’t say I was forced. I took the money.” You put the signed witness statement away. No new clue is found.'
    : 'You make a copy of the account without a name at the top. '+witness.name+' watches you leave the signature line blank. “I’ll let the records speak.” You keep the unsigned witness statement. No new clue is found.');
}

export function fantasyTestimonyEnding(world,state,path){
  if(!applies(world)||!state.fantasyWitnessPlan)return '';
  if(state.fantasyWitnessPlan==='signed')return path==='a'
    ? 'The signed witness statement is read beside the ledger. '+world.npcs.inf.name+' admits taking the money and answers questions about the missing pages in their own words.'
    : 'The authorities attach the signed witness statement to the ledger. '+world.npcs.inf.name+' is called to explain their own part, while the preserved records corroborate the account.';
  return path==='a'
    ? 'You keep the unsigned witness statement in your pocket. The ledger supplies the names and dates you read aloud; you do not identify the witness in the confrontation.'
    : 'You hand over the ledger and the unredacted evidence. The unsigned witness statement gives context without naming its author; the authorities must verify the case from the independent records.';
}
