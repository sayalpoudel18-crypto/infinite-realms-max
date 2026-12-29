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
// Heian Court is an authored preset, not the generated historical template.
// Explain its public stakes and earned evidence without inventing a verdict.
export function reviewHeianStory(world,state,intent){
  if(!world.custom||world.id!=='p9')return;
  const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
  const speaker=/^ask (?:sen|(?:my |your |the )?companion|haku|(?:the )?witness)\b/.exec(cmd);
  const witness=speaker&&/(?:haku|witness)$/.test(speaker[0]);
  const q=(speaker?cmd.slice(speaker[0].length).trim():cmd).replace(/^about /,'');
  let topic;
  if(/^(?:what happened here|what(?:'s| is) happening here|what happened to the supplies|what(?:'s| is) this case about|why (?:am i|are we) here|why (?:was|am) i accused|why i (?:was|am) accused|what(?:'s| is) the accusation|what am i accused of|what did i do wrong)$/.test(q))topic='accusation';
  else if(/^(?:who (?:is|are) in danger|who needs help|who (?:is|was) affected|who (?:will|would) suffer|why does (?:the )?petition matter)$/.test(q))topic='stakes';
  else if(/^(?:who (?:can|should|could) (?:i|we) trust|who (?:is|are) (?:my|our) (?:allies|enemies)|(?:can|should) (?:i|we) trust (?:sen|haku|(?:captain )?raiden)|who (?:is|was) responsible|who stole (?:the )?(?:sacks|supplies))$/.test(q))topic='trust';
  else if(/^(?:(?:can|could|how (?:can|could|do|should)) (?:i|we) (?:save|help|protect) (?:the )?(?:witness|haku) without (?:exposing|naming|identifying) (?:him|her|them|haku|the witness)|(?:can|could|how (?:can|could|do|should)) (?:i|we) (?:protect|keep) (?:the )?(?:witness|haku)(?:'s name)?(?: (?:safe|private|secret))?|(?:can|could|how (?:can|could|do|should)) (?:i|we) keep (?:the )?(?:witness|haku)(?:'s)? (?:name|identity) (?:private|secret)|can (?:i|we) clear (?:my|our) name without (?:exposing|naming) (?:the witness|haku|them))$/.test(q))topic='privacy';
  else if(/^(?:(?:can|could|how (?:can|could|do|should)) (?:i|we) clear (?:my|our) name|(?:did|have) (?:i|we) (?:clear|cleared) (?:my|our) name|(?:am i|are we) (?:cleared|innocent)|was (?:my|our) name cleared|(?:did|was) (?:haku|the witness) (?:get exposed|exposed|named)|is (?:haku|the witness) (?:safe|anonymous))$/.test(q))topic='resolution';
  if(!topic)return;
  if(intent.deferred||intent.incompleteQuote)return say('Ask one story question at a time. No action taken.');
  if(witness&&adventureNpcLocation(world,state,world.npcs.inf)!==state.location)return say('Haku is at the Garden Pavilion. No action taken.');
  const n=state.clues.length,known=i=>state.clues[i]===world.clues['x'+(i+1)]?.text;
  const modern=state.quests?.[0]?.description===world.premise||n>0&&known(0);
  const ended=state.ending;
  let answer;
  if(ended){
    if(ended.title==='The Open Record')answer='Your name was cleared in open court. The storehouse opened by dusk and Sen’s mother received her sack. Haku’s name was read aloud; they were left standing by the side gate. Their later safety is not established.';
    else if(ended.title==='The Sealed Petition')answer='Your name came off the notice the next morning and Raiden lost the storehouse key. Haku signed privately; their name stayed out of the open hall. Sen’s mother waited another night for supplies. Haku’s later safety is not guaranteed.';
    else answer='Your older playthrough ended as '+ended.title+'. Its recorded outcome is unchanged. '+state.quests[0].description;
  }else if(!modern||state.clues.some((_,i)=>!known(i))){
    answer='Your original save records '+(n?state.clues.join(' '):state.quests[0].description)+' You can review the updated scene to see the revised version. Your actual clues and progress remain unchanged.';
  }else if(topic==='accusation'){
    answer='Akio, the notice says flood-relief sacks went missing while you held the storehouse key. You know you did not hold it that night. Sen’s mother petitioned for supplies, but Captain Raiden returned her appeal unopened.'+
      (known(0)?' The wet storehouse-seal impression contradicts the notice.':'')+
      (known(1)?' The prints and inked sleeve lead toward the archive.':'')+
      (known(2)?' Haku saw Raiden take the key and carry a wet register.':'')+
      (known(3)?' The original entry shows that Raiden sent the sacks to his household and the altered entry carries your name.':'');
  }else if(topic==='stakes'){
    answer='Flood-struck households need the missing sacks, including Sen’s mother. You face an accusation that could close the case before their petition is heard.'+
      (known(2)?' Haku also risks having to pass the guards after testifying; they asked you not to name them in the open hall.':'')+
      (known(3)?' An open reading brings help today but reveals Haku’s name. A sealed petition protects their name but delays help until tomorrow.':'');
  }else if(topic==='trust'){
    answer=known(3)?'The original register establishes Raiden’s diversion of the sacks. Haku’s account corroborates the key, but does not need to replace the register. Sen has brought you the petition; judge each claim against the evidence.':
      known(2)?'Sen has helped you find the petition and the trail. Haku witnessed Raiden take the key; their account is a lead, not a verdict. Compare it with the register.':
      'Sen gave you the petition and has reason to help the flood-struck households. Raiden returned it unopened, but that alone does not prove the theft. Verify claims rather than declaring someone guilty.';
  }else if(topic==='privacy'){
    answer=known(3)?'Yes. File a sealed petition: Haku’s name stays out of the open hall, and the steward can still act tomorrow. Reading the register in open court brings relief today but requires Haku’s name on the witness list. Neither choice has been made.':
      known(2)?'Haku will sign a sealed statement but asked not to be named in the open hall. You still need the original register to establish what the court can do with that statement.':
      'Do not promise to expose or name a witness before you know who saw what. You have not yet heard a witness’s account. Follow the evidence first.';
  }else{
    answer=known(3)?'The original register clears your name, but you have not presented it. Read the register in open court for help today, with Haku named, or file a sealed petition for a private decision tomorrow. Your name is not cleared until you choose.':
      'You have not cleared your name yet. The notice is an accusation, not proof. '+(known(2)?'The original register can confirm the witness’s account.':'Find the evidence before presenting the case.');
  }
  if(!ended&&modern&&state.clues.every((_,i)=>known(i))&&!known(3)){
    const next=world.clues['x'+(n+1)];if(next)answer+=' Next: '+(next.at!==state.location?'Go to '+world.locations[next.at].name+' and then ':'')+next.prompt+'.';
  }
  // The witness can report only their own actual recorded testimony; never have
  // them voice the narrator's later archive conclusion or a choice they did not see.
  if(witness&&!ended){
    answer=known(2)?'I saw Raiden take the key. I will sign a sealed statement, but please do not name me before the guards. I have to walk past them with my daughter.':'I have to be here again tomorrow. Find the trail first, then ask me what I saw.';
  }
  return say((speaker?(witness?'Haku':'Sen')+' says, “'+answer.trim()+'”':answer.trim())+' No action taken.');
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
