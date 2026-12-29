import {adventureNpcLocation} from './custom.js';
import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

const applies=world=>world.custom&&/^c-[a-f0-9]{32}$/.test(world.id)&&world.genre==='Historical';
const invite='Invite the witness to speak at court';
const seal='Keep the witness account private';
const say=narration=>({narration,resolved:false});
const pathFor=cmd=>/^(?:invite|ask) (?:the |our )?(?:court )?witness to (?:speak|testify|appear) (?:at|before|in) (?:the )?court$/.test(cmd)?'public':
  /^(?:keep (?:the |our )?(?:court )?witness(?: s)? account private|seal (?:the )?(?:court )?witness(?: s)? account|ask (?:the )?(?:court )?witness to speak only in private)$/.test(cmd)?'private':null;
const present=(world,state)=>adventureNpcLocation(world,state,world.npcs.inf)===state.location;
const blocker=(world,state)=>state.clues.length<3?'Hear the witness first.':
  !present(world,state)?'Return to '+world.locations[adventureNpcLocation(world,state,world.npcs.inf)].name+' to speak with '+world.npcs.inf.name+'.':'';
const guidance='Invite the witness to speak at court if they agree, or keep their account sealed for a private audience. Either takes one turn. The register still has to prove the alteration; no extra clue or stat gain comes from the witness’s permission.';
const status=state=>state.courtWitnessPlan==='public'?'The witness agreed to speak about the household’s silk, not to identify its wearer.':
  state.courtWitnessPlan==='private'?'The witness agreed to a sealed account for a private audience only.':'No hearing arrangement is recorded.';
const proof=state=>state.clues.length<2?'The sleeve evidence is not established yet. Follow the current lead.':
  state.clues.length===2?'The ink-stained sleeve was found with the footprints. Its owner and wearer are not established yet.':
  'The witness recognizes silk from the official’s household, not who wore it. The sleeve alone cannot identify the person who altered the register.'+(state.clues.length>=4?' The original text in the register is separate evidence.':' Study the records in the Archive Hall to check the alteration.');
export function courtWitnessChoices(world,state){
  return applies(world)&&!state.ending&&!state.courtWitnessPlan&&!blocker(world,state)?[invite,seal]:[];
}
export function courtWitnessOffer(world,state){
  return courtWitnessChoices(world,state).length?world.npcs.inf.name+' touches the ink-stained sleeve. “I recognize the household’s silk. I never saw who wore it. Decide who will hear that before we put my name into the gallery.” '+guidance:'';
}
export function resolveCourtWitness(world,state,intent,move,address){
  if(!applies(world))return;
  const {text,type,deferred,incompleteQuote}=intent;
  const cmd=text.replace(/[.!? ]+$/,'').trim().replace(/[’']/g,' ');
  const witness=world.npcs.inf;
  const unique=Object.values(world.npcs).filter(n=>n.name===witness.name).length===1;
  const path=pathFor(cmd)??(unique&&address?.npc?.id==='inf'&&address.verb==='ask'&&/^(?:to speak at court|to testify before the court)$/.test(address.topic)?'public':null);
  const mentions=/\b(?:invite|ask) (?:the |our )?(?:court )?witness to (?:speak|testify|appear)\b|\b(?:keep|seal) (?:the |our )?(?:court )?witness(?: s)? account\b/.test(cmd);
  const query=/^(?:(?:show|check|review) (?:me )?(?:my |the |our )?(?:witness plan|hearing arrangement|court witness plan)|what (?:is (?:my |the |our )?(?:witness plan|hearing arrangement)|did (?:we|i) decide about (?:the )?witness))$/.test(cmd);
  const proofQuestion=/^(?:what (?:does|can) (?:the )?sleeve (?:prove|tell us)|who (?:was wearing|wore) (?:the )?sleeve|did (?:the )?witness see who wore (?:it|the sleeve))$/.test(cmd)||
    (unique&&state.conversation?.person===witness.name&&/^(?:did you see who wore (?:it|the sleeve)|did you see the wearer|who wore it)$/.test(cmd))||
    (unique&&address?.npc?.id==='inf'&&/^(?:did you see who wore (?:it|the sleeve)|whether you saw who wore (?:it|the sleeve)|who wore (?:it|the sleeve))$/.test(address.topic));
  const role=/^(?:ask|question|talk to|speak to) (?:the |our )?(?:court )?witness (?:about (?:the |their )?(?:hearing|testimony|account|privacy|sealed account)|why (?:speak|stay private))$/.test(cmd);
  const addressed=unique&&address?.npc?.id==='inf'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&/^(?:about (?:the |your )?(?:hearing|testimony|account|privacy|sealed account)|why (?:speak|stay private))$/.test(address.topic);
  const follow=unique&&state.conversation?.person===witness.name&&state.conversation?.topic==='court-witness'&&
    (!address&&Boolean(shortFollowup(text))||address?.npc?.id==='inf'&&Boolean(shortFollowup(address.topic)));
  if(!path&&!mentions&&!query&&!proofQuestion&&!role&&!addressed&&!follow)return;
  if(proofQuestion)return say(address?.npc?.id==='inf'&&!present(world,state)?blocker(world,state)+' No action taken.':proof(state)+' No action taken.');
  if(state.ending)return say(status(state)+' The chapter has ended; this record cannot be changed. No action taken.');
  const problem=blocker(world,state);
  if((role||addressed||follow)&&!deferred&&!incompleteQuote&&!/\b(?:do not|never|instead of)\b/.test(text)){
    if(problem)return say(problem+' No action taken.');
    if(unique){focusCharacter(state,witness.name);state.conversation.topic='court-witness';}
    else delete state.conversation;
    const voice=state.courtWitnessPlan==='public'?'I agreed to speak, but only what I know. I did not see who wore it. The register must speak for itself.':
      state.courtWitnessPlan==='private'?'The sealed words are for a private audience, not read aloud in the gallery. I did not see who wore it.':
      follow?'I did not see who wore it. My word can confirm the household, not an accusation against a particular person.':
      'I still have to cross the gallery tomorrow. If I testify publicly, let me speak only to the silk I recognize. Otherwise keep my account for private ears.';
    return say(witness.name+' says, “'+voice+'” '+(state.courtWitnessPlan?status(state):guidance));
  }
  if(!path||query||text.includes('?')||['question','advice','help','plan'].includes(type)||deferred||incompleteQuote)
    return say(status(state)+(state.clues.length>=3&&!state.courtWitnessPlan?' '+guidance:'')+(problem?' '+problem:'')+' No action taken.');
  if(state.courtWitnessPlan)return say('You already agreed on how the witness can speak. '+status(state)+' No time spent.');
  if(problem)return say(problem+' No time spent.');
  state.courtWitnessPlan=path;
  state.inventory.push({name:path==='public'?'Witness hearing consent':'Sealed witness account',qty:1});
  if(unique){focusCharacter(state,witness.name);state.conversation.topic='court-witness';}
  else delete state.conversation;
  return move(path==='public'?
    witness.name+' straightens their sleeves. “I will answer in my own words, if the court asks. I can recognize that silk. I cannot name its wearer.” With '+world.npcs.ally.name+' as a witness to the agreement, you record **Witness hearing consent ×1**. You neither gain evidence of the theft nor decide the hearing yet.':
    witness.name+' writes only what they recognize, then folds and seals the account. “The Emperor may read this in a private audience, but do not read my words to the gallery.” You keep **Sealed witness account ×1**. The register remains your independent proof; no new clue is found.');
}
export function courtWitnessEnding(world,state,end){
  if(!applies(world)||!state.courtWitnessPlan)return '';
  const witness=world.npcs.inf.name;
  if(state.courtWitnessPlan==='public')return end==='a'?
    witness+' chooses to speak before the court. They identify the household’s silk but refuse to guess its wearer. The original register, not a claim about the sleeve, establishes the alteration.':
    witness+' chooses to speak in private when the Emperor calls for corroboration. They explain how they know the silk, and clearly state what they did not see. The register is the basis of the ruling.';
  return end==='a'?
    'The sealed account stays closed. You show the physical sleeve and register without reading the witness’s private words into the public record. The court clears you on the independent evidence.':
    'The Emperor receives the sealed account in the private audience. The witness’s limited observation corroborates the household connection, not the wearer. The decree cites the altered register, without reading the private account to the gallery.';
}
