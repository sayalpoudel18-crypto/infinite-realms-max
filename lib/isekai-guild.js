import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

// Only the generated Isekai chapter gains this opt-in affiliation. Presets
// have their own plots and older saves must not acquire membership silently.
const applies=world=>world.custom&&/^c-[a-f0-9]{32}$/.test(world.id)&&world.genre==='Isekai';
const ask='Ask your companion about joining the guild';
const askContact='Ask the guild contact about membership';
const join='Join the guild';
const independent='Stay independent';
const leave='Leave the guild';
const badge='Guild member badge';
const faction='Adventurers’ Guild';
const say=narration=>({narration,resolved:false});
const pathFor=cmd=>/^(?:join (?:the |this )?guild|register (?:as|with) (?:a guild member|the guild)|become a guild member)$/.test(cmd)?'member':
  /^(?:stay|remain|travel as an?) independent(?: adventurer| traveler| traveller)?$/.test(cmd)?'independent':
  /^leave (?:the |this )?guild$/.test(cmd)?'leave':null;
const status=state=>state.guildAffiliation==='member'?'You are a registered guild member. Your badge and guild standing are recorded.':
  state.guildAffiliation==='independent'?'You chose to remain an independent adventurer. You have no guild badge or obligation.':'You have not chosen a guild affiliation.';
const location=world=>world.clues.x2.at;
const available=(world,state)=>state.clues.length<2?' Read the quest board first.':state.location!==location(world)?' Return to the Guild Hall to make or change this choice.':'';
const guidance='Membership or independence is your choice. Joining gives a member badge and +1 standing with the guild; leaving returns the badge and removes that standing. Neither changes your strength, XP, gold or the evidence. You can change your mind at the Guild Hall before the ending. Guild help with the gate is available either way.';
export function isekaiGuildChoices(world,state){
  if(!applies(world)||state.ending)return [];
  if(state.location!==location(world))return [ask];
  if(state.clues.length<2)return [ask,askContact];
  return [ask,askContact,...(state.guildAffiliation==='member'?[leave]:state.guildAffiliation==='independent'?[join]:[join,independent])];
}
export function resolveIsekaiGuild(world,state,intent,move,address){
  if(!applies(world))return;
  const {text,type,deferred,incompleteQuote}=intent;
  const cmd=text.replace(/[.!? ]+$/,'').trim();
  const ally=world.npcs.ally,contact=world.npcs.inf;
  const unique=Object.values(world.npcs).filter(n=>n.name===ally.name).length===1;
  const addressed=address?.npc?.id==='ally';
  const focused=unique&&state.conversation?.person===ally.name&&state.conversation?.topic==='isekai-guild';
  const contactUnique=Object.values(world.npcs).filter(n=>n.name===contact.name).length===1;
  const contactFocused=contactUnique&&state.conversation?.person===contact.name&&state.conversation?.topic==='isekai-guild-contact';
  const asked=/^(?:ask|question|talk to|speak to)$/.test(address?.verb??'');
  const contactTopic=/^(?:about (?:membership|(?:the )?guild|joining the guild|guild membership|staying independent|the guild badge|the member ledger)|(?:why|whether|if) (?:i|we) should (?:join the guild|stay independent)|how (?:(?:do|can) (?:i|we)|(?:i|we) can) join the guild|what (?:does (?:guild membership|the guild badge) mean|is guild membership))$/;
  const contactAsked=asked&&address.npc?.id==='inf'&&contactTopic.test(address.topic);
  const contactAdvice=/^(?:what (?:should|do) (?:i|we) do(?: now| next)?|what do you (?:think|recommend)|any advice|(?:should|can|could) (?:i|we) (?:join the guild|stay independent))$/;
  const contactFollow=contactFocused&&(!address&&(Boolean(shortFollowup(text))||contactAdvice.test(cmd))||
    asked&&address.npc?.id==='inf'&&Boolean(shortFollowup(address.topic)));
  const role=/^(?:ask|talk to|speak to) (?:your |my |the )?companion about (?:joining the guild|guild membership|staying independent|the guild badge)$/.test(cmd);
  const topic=/^(?:about (?:joining the guild|guild membership|staying independent|the guild badge)|(?:why|whether|if) (?:i|we) should join the guild|(?:why|whether|if) (?:i|we) should stay independent)$/;
  const named=addressed&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&topic.test(address.topic);
  const follow=focused&&(Boolean(shortFollowup(text))||addressed&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&Boolean(shortFollowup(address.topic)));
  const choice=pathFor(cmd);
  const query=/^(?:(?:show|review|check) (?:me )?(?:my |the |our )?(?:guild status|guild affiliation|guild membership)|(?:am i|are we) (?:a )?guild member(?:s)?|what (?:is my guild affiliation|does (?:guild membership|the guild badge) (?:mean|do))|(?:why|how|should|can|could|must|do) (?:i|we) (?:have to |need to )?(?:join|leave) (?:the )?guild|(?:should|can|could) (?:i|we) stay independent)$/.test(cmd);
  const mentions=/\b(?:join(?:ing)? (?:the )?guild|stay(?:ing)? independent|leave (?:the )?guild|guild membership|guild badge|guild affiliation)\b/.test(cmd);
  if(!choice&&!query&&!role&&!named&&!follow&&!mentions&&!contactAsked&&!contactFollow)return;
  if(state.ending)return say(status(state)+' The chapter has ended; nothing changed.');
  if(asked&&!address.npc&&!role&&mentions)return say('Who are you asking about guild membership? Name your companion or the guild contact. No action taken.');
  if(contactAsked||contactFollow){
    if(deferred||incompleteQuote)return say('Ask the guild contact in a message on its own. No action taken.');
    if(state.location!==location(world))return say(contact.name+' is at the Guild Hall. You can speak with them there. No action taken.');
    if(contactUnique){focusCharacter(state,contact.name);state.conversation.topic='isekai-guild-contact';}
    else delete state.conversation;
    const line=state.guildAffiliation==='member'
      ? (contactFollow?'“Our ledger is not an oath. It lets us find you if a quest goes wrong. You can return that badge.”':'“I entered your name once. You have one member badge and a place on the roster, not a higher rank.”')
      : state.guildAffiliation==='independent'
        ? (contactFollow?'“Even now, your name is still yours. I’ll keep the guild’s help available without writing you into its roster.”':'“You chose to travel as an independent adventurer. I don’t need a signature from you to share the gate records.”')
        : state.clues.length<2
          ? (contactFollow?'“What belongs here is a person’s name, not a title. The board is the first record we should check.”':'“There is an ordinary member ledger beside the hero register. I can tell you what membership means, but read the quest notices before you decide.”')
          : state.clues.length<3
            ? (contactFollow?'“Membership is not a promise of safety. Those notices still need answers. I can tell you more about the missing heroes when you ask.”':'“I keep seeing the unanswered notices. I can register you in the ordinary ledger or leave it shut. Either way, ask me about the missing heroes before you go.”')
            : (contactFollow?'“The seals on those orders never said what happened to our travelers. The name in the ledger must mean more than an order number.”':'“You know who signed the orders now. I won’t let another hero title replace a name in my book. Join if you choose; my help with the gate is not a membership fee.”');
    // This is role-specific advice, not a clue or an affiliation action.
    return say(contact.name+' sets one hand on the ledger. '+line+' '+guidance+available(world,state));
  }
  const focus=()=>{
    if(unique){focusCharacter(state,ally.name);state.conversation.topic='isekai-guild';}
    else delete state.conversation;
  };
  if((role||named||follow)&&!deferred&&!incompleteQuote){
    focus();
    if(state.guildAffiliation==='member')return say(ally.name+' says, '+(follow
      ? '“You have a place on the roster now. If the guild’s clerk asks where you are, somebody has to give an answer. You can still return the badge.”'
      : '“That badge means you chose to belong here. It isn’t another summoning mark. You can return it if you ever want a different path.”'));
    if(state.guildAffiliation==='independent')return say(ally.name+' says, '+(follow
      ? '“The guild can help us without owning our names. I’m staying with you because I chose to, too.”'
      : '“No badge, no dues, no oath. We can ask them to stand with us just the same.”'));
    if(state.clues.length<2)return say(ally.name+(follow
      ? ' says, “I thought a title meant someone would look after them. I was wrong. Let the guild tell us what it actually records before you put your name anywhere.”'
      : ' turns their sleeve inside out. “The first person I escorted was given a hero’s title before anyone learned their name. I stayed in the hall when they left. They never came back for their coat. Let’s read the guild board before you decide who you want to be.”'));
    return say(ally.name+' says, '+(follow
      ? '“Every missing hero on that board had a title. I want your place here to be something you chose, not a promise somebody made for you.” '
      : '“The clerk can register you as a member, not a summoned weapon. Or you can keep your independence. I’ll walk beside you either way.” ')+guidance+available(world,state));
  }
  if(!choice||query||text.includes('?')||['question','advice','help','plan'].includes(type)||deferred||incompleteQuote)
    return say(status(state)+' '+guidance+available(world,state)+' No action taken.');
  const blocked=available(world,state);
  if(blocked)return say(blocked.trim()+' No action taken.');
  if(choice==='leave'&&state.guildAffiliation!=='member')return say(status(state)+' You do not have a badge to return. Choose “Stay independent” if that is your decision. No time spent.');
  const next=choice==='member'?'member':'independent';
  if(state.guildAffiliation===next)return say(status(state)+' No time spent.');
  // The only mechanical change is the reversible affiliation item and standing.
  const wasMember=state.guildAffiliation==='member';
  state.guildAffiliation=next;
  state.inventory=state.inventory.filter(item=>item.name!==badge);
  let guild=state.factions.find(f=>f.name===faction);
  if(!guild){guild={name:faction,standing:0};state.factions.push(guild);}
  guild.standing=next==='member'?1:0;
  if(next==='member')state.inventory.push({name:badge,qty:1});
  focus();
  return move(next==='member'
    ? 'At the Guild Hall counter, the clerk pushes the hero register aside and opens an ordinary member ledger. '+ally.name+' waits while you sign your own name. You receive one **Guild member badge** and +1 guild standing. No XP or gold is spent. You can still leave the guild.'
    : (wasMember?'You return the badge at the Guild Hall. The clerk removes your name from the member roster and returns your copy of the entry. ':'You tell the guild clerk you will not sign the roster. The clerk nods, and leaves the member ledger shut. ')+ally.name+' says, “Independent, then. We can still ask the guild for help.” No XP or gold is spent.');
}
export function isekaiGuildEnding(world,state,end){
  if(!applies(world)||!state.guildAffiliation)return '';
  const ally=world.npcs.ally.name;
  if(state.guildAffiliation==='member')return end==='a'
    ? 'At the Guild Hall you show your member badge. The clerk enters the testimony of the missing heroes in the guild ledger instead of filing them as completed quests. '+ally+' asks you to witness the record, not to take another title.'
    : 'Back at the Guild Hall, when the new pact is written, the guild gives its members the duty of reporting every future summons. You keep your badge and agree to inspect the new register with '+ally+'. No rank is awarded for the choice.';
  return end==='a'
    ? 'Back at the Guild Hall, the clerk offers to put you on the guild roster as thanks. You decline and leave your testimony as an independent traveler. '+ally+' waits by the Guild Hall doors with you; the guild keeps the evidence without claiming you.'
    : 'Back at the Guild Hall, the new pact gives travelers a right to refuse the guild’s roster. You leave the member ledger unsigned. '+ally+' says, “Now the next person can choose their own road, too.”';
}

// Breaking a device that traps people is not the same as opening a safe
// portal home, and restoring their power is not proof they arrived safely.
export function isekaiGateRecord(world,state){
  if(!applies(world))return;
  const count=state.clues.length,end=state.ending?.id;
  const gate=end==='a'?'The summoning ended after you confronted the person responsible. Your ending does not record breaking the physical seal.':
    end==='b'?'You broke the seal with the guild. The gate remains shut, and the old sacrifice is ended.':
    count>=4?'You found the proof that the seal consumes the heroes’ strength. It has not been broken. The choice is yours.':
    count>=1?'The summoning circle was designed to bring people in and prevent them from leaving. The gate itself has not yet been fully examined.':
    'You have not examined the summoning circle. Its purpose and the gate’s condition are not established.';
  const heroes=end==='a'?'You stopped the forced summoning. The saved ending does not establish that the missing heroes returned home.':
    end==='b'?'The heroes’ strength flowed home when the seal broke. That is not evidence that the people themselves arrived safely; their whereabouts remain unconfirmed.':
    count>=4?'The carved proof shows that their strength was fed into the seal. It does not establish their individual whereabouts or survival.':
    count>=3?'The guild contact identified who signed their summoning orders. You still need the evidence at the gate to establish what happened to the heroes.':
    count>=2?'The quest board records that the earlier heroes did not return. Their fate is still unknown.':
    'You have not checked the quest records about the earlier heroes. Their fate is unknown.';
  const home=end==='a'?'You stopped the summoning, but no safe return portal was established. Your saved ending takes place in this world; it does not record you going home.':
    end==='b'?'The seal is broken, but the gate remains shut. No safe route to your original world or journey home is recorded.':
    count>=1?'The circle was designed to keep people here. Nobody has established a safe way back to your original world.':
    'You arrived as a summoned hero. No safe way back to your original world is established yet.';
  return {gate,heroes,home};
}

const gateReview=/^(?:(?:did|have) (?:i|we) (?:break|broken|destroy|destroyed|open|opened) (?:the )?(?:(?:gate|hero s|hero's) )?seal(?: with (?:the )?guild)?|(?:is|was|has) (?:the )?(?:sealed )?gate (?:open|opened|closed|shut|broken|destroyed|sealed)|(?:is|was|has) (?:the )?(?:gate )?seal (?:broken|intact|destroyed)|(?:did|has) (?:the )?summoning (?:stop|stopped|end|ended)|what happened to (?:the )?(?:sealed gate|gate|seal|summoning circle))$/;
const heroReview=/^(?:what happened to (?:the )?(?:missing|other|earlier|summoned|previous) heroes|(?:did|have) (?:the )?(?:missing |other |earlier |summoned |previous )?heroes (?:return(?:ed)?|go|gone|get|got|make it|made it) (?:back )?home(?: safely)?|(?:are|were) (?:the )?(?:missing |other |earlier |summoned |previous )?heroes (?:alive|safe|dead|free|back home)|(?:did|have) (?:the )?(?:missing |other |earlier |summoned |previous )?heroes (?:return|returned|come back|came back)(?: safely)?|did (?:we|i) (?:save|rescue|free) (?:the )?(?:missing |other |earlier |summoned )?heroes)$/;
const homeReview=/^(?:(?:can|could|may|will|did|have|how (?:can|could|do|did)) (?:i|we) (?:still |ever |already )?(?:go|gone|return|returned|get|got|travel|travelled|traveled|make it|made it) (?:back )?(?:home|to (?:my|our|the) (?:original |old )?world|to earth)(?: safely| now)?|(?:go|return|travel) (?:back )?(?:home|to (?:my|our|the) (?:original |old )?world|to earth)|(?:am i|are we) (?:back )?home|(?:can|could|may|will) (?:i|we) (?:leave|escape) (?:this|the) world|(?:can|could) (?:i|we) open (?:a |the )?portal (?:back )?home|about (?:going|returning) (?:back )?home|is there (?:a |any )?(?:safe )?(?:way|route|portal) (?:back )?(?:home|to (?:my|our|the) (?:original |old )?world|to earth))$/;
const wholeReview=/^(?:show|check|review|recall) (?:me )?(?:my |the |our )?(?:gate record|summoning record|summoning case)$/;
const heroPronoun=/^(?:did|have) they (?:return(?:ed)?|come back|came back|go|gone|get|got|make it|made it)(?: (?:back )?home)?(?: safely)?$|^(?:are|were) they (?:alive|safe|dead|free|back home)$/;
const gatePronoun=/^(?:did|have) (?:i|we) (?:break|broken|destroy|destroyed|open|opened) it$|^(?:is|was) it (?:broken|intact|open|closed|shut)$/;

export function reviewIsekaiGate(world,state,intent,address,turns=[]){
  if(!applies(world)||intent.deferred||intent.incompleteQuote||intent.plan)return;
  const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
  const ally=world.npcs.ally;
  const role=cmd.match(/^(?:ask|question|talk to|speak to) (?:my |your |the )?companion (.+)$/);
  const spoken=role?.[1]??(address?.npc?.id==='ally'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)?address.topic:undefined);
  // "Ask Tess if I can go home" is a question to the travelling companion,
  // not a trip through the gate or a new clue from the guild contact.
  const topic=(spoken??cmd).replace(/^(?:if|whether) (i|we) (can|could|will|did|have) /,'$2 $1 ').replace(/^how (i|we) (can|could|do|did) /,'how $2 $1 ');
  let subject=wholeReview.test(topic)?'record':homeReview.test(topic)?'home':heroReview.test(topic)?'heroes':gateReview.test(topic)?'gate':null;
  const pronoun=heroPronoun.test(topic)?'heroes':gatePronoun.test(topic)?'gate':null;
  const follow=!/^ask (?:him|her|them)\b/.test(cmd)&&shortFollowup(topic);
  if(!subject&&(pronoun||follow)){
    for(let i=turns.length-1,n=0;i>=1&&n<5;i-=2,n++){
      const gm=turns[i],player=turns[i-1];
      if(gm?.who!=='gm'||player?.who!=='player')break;
      const tag=gm.dialogueContext;
      if(tag?.story==='isekai-gate'&&tag.place===state.location){
        if(pronoun===tag.subject||follow&&['gate','heroes','home','record'].includes(tag.subject))subject=tag.subject;
        break;
      }
      if(!/^(?:show|check|list) (?:me )?(?:my |the )?(?:stats|inventory|quests)[.!? ]*$/i.test(player.text.trim()))break;
    }
    if(!subject&&pronoun)return say('Which '+(pronoun==='heroes'?'people':'object')+' do you mean? Ask about the missing heroes or the gate by name. No action taken.');
  }
  if(!subject)return;
  const r=isekaiGateRecord(world,state);
  const answer=subject==='record'?[r.gate,r.heroes,r.home].join('\n\n'):r[subject];
  const voice=spoken?ally.name+' says, “'+answer+'” ':answer+' ';
  return {...say(voice+'No action taken. No time spent.'),dialogueContext:{story:'isekai-gate',subject,place:state.location}};
}
