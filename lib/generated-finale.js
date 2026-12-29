import {adventureNpcLocation} from './custom.js';
import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

export const generatedWorld=world=>world.custom&&/^c-[a-f0-9]{32}$/.test(world.id);
const plain=text=>String(text??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const escape=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

// Final choices are whole commands referring to the actual story object/recipient.
// A keyword inside unrelated dialogue must never close a generated adventure.
export function generatedEndingChoice(world,intent){
  if(!generatedWorld(world))return;
  const {text,type}=intent;
  if(text.includes('?')||['question','advice','help','meta','stats','plan'].includes(type))return;
  const cmd=plain(text),rival=plain(world.npcs.vil.name);
  if(!cmd)return;
  for(const option of world.finale.options)if(cmd===plain(option.message))return option.id;
  const who='(?:'+escape(rival)+'|the culprit|the person responsible)';
  const confront=subject=>new RegExp('^confront '+who+'(?: '+subject+')?$');
  const exact={
    Fantasy:[confront('(?:with|about) (?:the )?(?:proof|evidence|ledger|sealed writ)'),/^(?:take|bring|hand|give|deliver|report) (?:the )?(?:proof|evidence|ledger|surviving page|page) to (?:the )?(?:authorities|magistrate|guards)$/],
    'Sci-Fi':[confront('(?:on (?:the )?command deck|with (?:the )?(?:proof|evidence|sealed case|logs))'),/^(?:alert (?:the )?(?:whole )?crew(?: about (?:the )?(?:logs|evidence|case))?|broadcast (?:the )?(?:logs|evidence|case contents|proof) (?:to (?:the )?(?:whole )?crew|shipwide|ship wide))$/],
    Mystery:[confront('(?:with|about) (?:the )?(?:file|unredacted file|proof|evidence)'),/^(?:take|bring|send|give|deliver) (?:the )?(?:file|unredacted file|proof|record|evidence) to (?:the )?(?:newspapers?|press|papers|reporter)$/],
    Horror:[/^(?:burn|destroy) (?:the )?journal(?: to seal (?:the )?cellar)?$/,new RegExp('^confront (?:'+escape(rival)+'|the caretaker)(?: at (?:the )?cellar door)?$')],
    Romance:[new RegExp('^confront (?:'+escape(rival)+'|the sender)(?: gently| privately| gently on (?:the )?rooftop)?$'),/^read (?:the )?letters (?:aloud|publicly)(?: at (?:the )?festival)?$/],
    Isekai:[confront('(?:at (?:the )?sealed gate|with (?:the )?(?:proof|evidence|carved proof))'),/^(?:break|shatter) (?:the )?(?:gate seal|seal on (?:the )?gate|seal with (?:the )?guild|seal on (?:the )?gate with (?:the )?guild)$/],
    Action:[new RegExp('^(?:challenge '+escape(rival)+' to a duel|duel '+escape(rival)+')$'),/^(?:file|submit|report|give|deliver) (?:the )?(?:original )?(?:test results|results|proof|evidence) (?:with|to) (?:the )?(?:hunter )?council$/],
    'Slice of Life':[null,/^(?:win|enter and win) (?:the )?cooking contest(?: at (?:the )?festival)?$/],
    Historical:[confront('(?:before (?:the )?court|with (?:the )?(?:proof|evidence|register|altered register))'),/^(?:present|petition|give|deliver) (?:the )?(?:altered register|register|proof|evidence) to (?:the )?emperor$/],
    Supernatural:[confront('(?:at (?:the )?(?:village )?shrine|with (?:the )?(?:proof|evidence|receipt))'),/^(?:calm|soothe) (?:the )?(?:monster|guardian) with (?:the )?(?:shrine )?charm$/],
  }[world.genre];
  if(!exact)return;
  const index=exact.findIndex(pattern=>pattern?.test(cmd));
  if(index===0||index===1)return world.finale.options[index]?.id;
}

// These are distinct, grounded perspectives, not narrations of events that
// haven't happened. They are available only after the four clues were earned.
const voices={
  Fantasy:['“We can put the ledger in front of the patron ourselves, or let the authorities handle it. I would rather the page survive than win an argument.”','“The page took someone a great risk to preserve. A hearing is slower, but it makes the proof matter more than our strength.”'],
  'Sci-Fi':['“A confrontation on the Command Deck keeps the proof where the crew can check it. A shipwide broadcast tells every station at once. Either way, I want the original logs intact.”','“If we rely on one person’s word, the same log could disappear again. Everyone needs a record they can check.”'],
  Mystery:['“We can put the file in front of the buyer, or send it to the press. A public story is harder to bury, but people may lose control of what is printed.”','“Someone was afraid to speak. We should let the evidence do the work, not turn a frightened witness into the headline.”'],
  Horror:['“The journal holds both a record of the bargain and the way to break it. Burning it may quiet the house but destroys the record. Facing the caretaker keeps the record in our hands.”','“I don’t want the house to decide for us. We should know what we’re giving up before we choose.”'],
  Romance:['“If we speak to the sender privately, the people hurt by those letters keep their privacy. Reading the letters aloud exposes the deception, but people may be hurt all over again.”','“Finding out who wrote a letter doesn’t mean we get to decide how its recipient feels.”'],
  Isekai:['“We can confront the person who signed the orders, or break the gate’s seal with the guild. One forces an answer; the other changes the thing that kept heroes here.”','“Those old notices belonged to people, not just a sum of their strength. I want the next summoned person to have a choice.”'],
  Action:['“A duel makes your real strength visible to the hunters. Filing the original test asks the council to correct the actual record. I want your name on the roster, not another unfair test.”','“An impressive fight is not a fair ranking system by itself. The original results matter.”'],
  'Slice of Life':['“We can talk to the rival about returning the stock, or prove what our shop can do at the festival. A shared stall and a contest victory are different ways to go on.”','“I care about tomorrow’s customers. Winning once won’t matter if we cannot keep the shelves full.”'],
  Historical:['“Showing the altered register before the court lets people see the original text. Taking it to the Emperor means seeking a private ruling. Neither requires us to repeat the rumor.”','“I would rather the register speak than have the whole gallery repeat another accusation.”'],
  Supernatural:['“Expose the person who cut the charms at the shrine, or calm the guardian with the charm. One holds the culprit accountable; the other restores the protection first.”','“The guardian is frightened, not the source of this trouble. We should not confuse punishment with protection.”'],
};
const say=narration=>({narration,resolved:false});
const advice=/^(?:what (?:should|do) (?:i|we) do(?: now| next)?|what (?:s|is) next|what (?:do|does) (?:you|he|she|they) (?:think|recommend)(?: about (?:the |our )?(?:ending|choices|options|evidence))?|what (?:are|is) (?:our|my|the) (?:choices|options)|which (?:ending|option|choice|route) (?:should|would) (?:i|we|you) (?:take|choose|pick)|any ideas|about (?:the |our )?(?:ending|choices|options|next step)|(?:for )?advice)$/;
const feeling=/^(?:how (?:are|is) (?:you|he|she|they)(?: feeling)?|how (?:do|does) (?:you|he|she|they) feel(?: about (?:the |our )?(?:case|ending|evidence))?|about (?:the |your )?(?:feelings|case|decision))$/;
const prompted='Ask your companion about the ending';
export const generatedFinaleChoices=(world,state)=>generatedWorld(world)&&!state.ending&&state.clues.length===Object.keys(world.clues).length?[prompted]:[];
export function generatedFinaleDialogue(world,state,intent,address){
  if(!generatedWorld(world)||state.ending||state.clues.length!==Object.keys(world.clues).length)return;
  const {text,deferred,incompleteQuote}=intent;
  // After the evidence is complete, a greeting still reaches a present witness
  // rather than being replaced by the finale menu. The stored clue remains theirs.
  const witness=world.npcs.inf;
  if(address?.npc?.id==='inf'&&!address.topic&&/^(?:greet|wave to|say hello to|hello|hi|hey|thank|talk to|speak to)$/.test(address.verb)){
    if(deferred||incompleteQuote)return say('Send the greeting on its own. No action taken.');
    const there=adventureNpcLocation(world,state,witness);
    if(there!==state.location)return say(witness.name+' is at '+world.locations[there].name+'. No action taken.');
    if(Object.values(world.npcs).filter(n=>n.name===witness.name).length!==1)return say('Two characters share that name. Use their role. No action taken.');
    focusCharacter(state,witness.name);delete state.conversation.topic;
    return say(witness.name+' says, “Thank you for listening. You have my account in your journal. I don’t want to decide what comes next for you.”');
  }
  const a=world.npcs.ally;
  const unique=Object.values(world.npcs).filter(n=>n.name===a.name).length===1;
  const focus=unique&&state.conversation?.person===a.name;
  const cmd=plain(text), name=plain(a.name);
  // Explicit role works even for duplicate display names; pronouns never guess.
  const role=cmd.match(/^(?:ask|question|talk to|speak to|greet|thank) (?:your|my|the) companion(?: (.*))?$/);
  const direct=cmd.startsWith(name+' ')?cmd.slice(name.length+1):null;
  const addressed=address?.npc?.id==='ally'&&(!/^(?:ask|question|talk to|speak to|greet|wave to|say hello to|hello|hi|hey|thank)$/.test(address.verb)?false:true);
  const topic=role?.[1]??(addressed?address.topic:undefined)??(unique?direct:undefined)??(focus&&!address?cmd:undefined);
  const greeting=Boolean((addressed&&address.topic==='')||role&&(!role[1]));
  const follow=focus&&state.conversation?.topic==='generated-finale'&&Boolean(shortFollowup(text)||addressed&&shortFollowup(address.topic));
  if(!greeting&&!follow&&!(topic&&(advice.test(topic)||feeling.test(topic))))return;
  if(deferred||incompleteQuote||/\b(?:don't|do not|never|instead of)\b/.test(text))return say('Nothing has been decided. Ask your companion about the ending on its own.');
  if(unique){focusCharacter(state,a.name);state.conversation.topic='generated-finale';}
  else delete state.conversation;
  const lines=voices[world.genre];
  if(!lines)return;
  const options=world.finale.options.map(o=>'• '+o.message).join('\n');
  return say(a.name+' says, '+lines[follow?1:0]+'\n\n'+(follow?'You can still choose either route:':'Two choices remain:')+'\n'+options+'\nNo ending chosen. No time passed.');
}

// Arrival is part of an explicitly selected ending, not a separate action.
// The final saved location is where its last player scene occurs; the prior
// stop is where the player chose the ending. Supernatural handles its own
// charm/guardian arrival. Completed old saves never reach this helper.
export function generatedFinaleArrival(world,state,end){
  if(!generatedWorld(world)||world.genre==='Supernatural')return;
  const destinations={
    Fantasy:['l3','l1'],'Sci-Fi':['l1','l1'],Mystery:['l3','l3'],
    Horror:['l1','l1'],Romance:[state.romanceRelationship?'l1':'l3','l1'],
    Isekai:state.guildAffiliation?['l2','l2']:['l3','l3'],
    Action:['l2','l1'],'Slice of Life':['l2','l2'],Historical:['l1','l2'],
  }[world.genre];
  const dest=destinations?.[end==='a'?0:1];
  if(dest&&world.locations[dest]&&state.location!==dest){
    state.previousLocation=state.location;
    state.location=dest;
  }
}
