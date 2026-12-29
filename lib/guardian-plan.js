import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

const applies=world=>world.custom&&/^c-[a-f0-9]{32}$/.test(world.id)&&world.genre==='Supernatural';
const charm='Prepared shrine charm';
const make='Prepare a spare shrine charm';
const refuge='Mark a quiet refuge';
const say=narration=>({narration,resolved:false});
const location=world=>world.clues.x3.at;
const owns=state=>state.inventory.some(i=>i.name===charm&&i.qty>0);
const pathFor=cmd=>/^(?:prepare|ready|make) (?:a |the )?(?:spare |new )?(?:shrine )?charm$/.test(cmd)?'charm':
  /^(?:mark|prepare|choose) (?:a |the )?(?:quiet |safe )?refuge(?: for (?:the )?guardian)?$/.test(cmd)?'refuge':null;
const available=(world,state)=>state.clues.length===0?'Inspect the shrine’s charms first.':
  state.clues.length===1?'Follow the tracks on the Forest Path first.':
  state.clues.length===2?'Ask the witness about the boot print first.':
  state.location!==location(world)?'Return to the Forest Path to prepare.':'';
const status=state=>state.guardianPlan==='charm'?(state.ending?'The prepared charm was put back to use at the shrine.':'You prepared a spare shrine charm. It is in your inventory until the ending.'):
  state.guardianPlan==='refuge'?'You marked a quiet refuge for the guardian and agreed to keep the villagers back.':'No guardian preparation is recorded.';
const guidance='Prepare a spare charm without altering the cut evidence, or mark a quiet place for the guardian to retreat. Either takes one turn and costs no stats. Neither compels the guardian or finds a new clue. You can still choose either ending without preparation.';
export function guardianPlanChoices(world,state){
  return applies(world)&&!state.ending&&!state.guardianPlan&&!available(world,state)?[make,refuge]:[];
}
export function guardianPlanOffer(world,state){
  return guardianPlanChoices(world,state).length
    ? world.npcs.ally.name+' lowers their voice. “We can preserve the cut charms as evidence and prepare a spare, or give the guardian a quiet place to retreat. It should not have to approach us.” '+guidance:'';
}
export function resolveGuardianPlan(world,state,intent,move,address){
  if(!applies(world))return;
  const {text,type,deferred,incompleteQuote}=intent;
  const cmd=text.replace(/[.!? ]+$/,'').trim();
  const ally=world.npcs.ally;
  const unique=Object.values(world.npcs).filter(n=>n.name===ally.name).length===1;
  const path=pathFor(cmd);
  const mentions=/\b(?:prepare|ready|make) (?:a |the )?(?:spare |new )?(?:shrine )?charm\b|\b(?:mark|prepare|choose) (?:a |the )?(?:quiet |safe )?refuge\b/.test(cmd);
  const query=/^(?:(?:show|check|review) (?:me )?(?:my |the |our )?(?:guardian plan|guardian preparation)|what (?:is (?:my |our |the )?(?:guardian plan|guardian preparation)|charm (?:can|should) i use|charm do i have)|where (?:did i get|can i find|is) (?:the |a |my )?(?:shrine )?charm|(?:do i have|have i got) (?:a |the )?(?:usable |prepared )?(?:shrine )?charm)$/.test(cmd);
  const about=address?.npc?.id==='ally'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&
    /^(?:about (?:the |our )?(?:guardian plan|guardian preparation|spare charm|shrine charm|charm|quiet refuge)|how (?:can|should) we prepare (?:for|to help) the guardian)$/.test(address.topic)||
    /^ask (?:your|my|the) companion about (?:the |our )?(?:guardian plan|guardian preparation|spare charm|shrine charm|charm|quiet refuge)$/.test(cmd);
  const follow=unique&&state.conversation?.person===ally.name&&state.conversation?.topic==='guardian-plan'&&
    (!address&&Boolean(shortFollowup(text))||address?.npc?.id==='ally'&&Boolean(shortFollowup(address.topic)));
  if(!path&&!mentions&&!query&&!about&&!follow)return;
  if(state.ending)return say(status(state)+' The chapter has ended; this record cannot be changed. No action taken.');
  const blocker=available(world,state);
  const explanation=(state.clues.length>=3?guidance:'We need to understand what happened before preparing.')+(blocker?' '+blocker:'');
  const current=owns(state)?'You have one prepared shrine charm.':
    'No usable shrine charm is in your inventory.'+
    (state.clues.length>=1?' The damaged charms are evidence, not a usable replacement.':'')+
    (state.clues.length>=3?' If you choose to calm the guardian at the end, you can take an intact spare from the shrine then.':'');
  if((about||follow)&&!deferred&&!incompleteQuote){
    if(unique){focusCharacter(state,ally.name);state.conversation.topic='guardian-plan';}
    else delete state.conversation;
    return say(ally.name+' says, “'+(state.clues.length<3?'Let’s finish following the tracks and hear what the witness knows.':
      state.guardianPlan==='charm'?'We kept the damaged charms as evidence. This spare is an invitation, not a command to obey.':
      state.guardianPlan==='refuge'?'The quiet refuge is there if the guardian wants it. It is not a command to obey.':
      follow?'The guardian needs somewhere it can choose to go. A charm is an invitation, not a command to obey.':'A spare charm might restore trust. A quiet refuge lets the guardian leave without passing the crowd.')+'” '+(state.guardianPlan?status(state):explanation));
  }
  if(!path||query||text.includes('?')||['question','advice','help','plan'].includes(type)||deferred||incompleteQuote)
    return say(status(state)+' '+current+' '+explanation+' No action taken.');
  if(state.guardianPlan)return say('You already chose your guardian preparation. '+status(state)+' No time spent.');
  if(blocker)return say(blocker+' No time spent.');
  state.guardianPlan=path;
  if(path==='charm')state.inventory.push({name:charm,qty:1});
  if(unique){focusCharacter(state,ally.name);state.conversation.topic='guardian-plan';}
  else delete state.conversation;
  return move(path==='charm'
    ? ally.name+' asks '+world.npcs.inf.name+' for an unused charm from the shrine supplies. You prepare it without touching the cut charms or the evidence. **Prepared shrine charm ×1.** It is a promise of a safe return, not a spell that forces obedience.'
    : ally.name+' points out a quiet refuge beyond the path, away from the village road. With '+world.npcs.inf.name+', you agree to keep the villagers back. The guardian can choose whether to use it. No charm or new evidence is taken.');
}

// The final command includes the return journey, so the saved location must
// follow the narrated scene. Older completed saves are left completely alone.
export function guardianFinaleText(world,state,end){
  if(!applies(world))return '';
  const ally=world.npcs.ally.name,rival=world.npcs.vil.name,prepared=state.guardianPlan==='charm'&&owns(state);
  const destination=end==='a'?'l1':'l2';
  if(state.location!==destination){state.previousLocation=state.location;state.location=destination;}
  const lines=[];
  if(end==='a'){
    lines.push('You return to the Village Shrine and lay the blade and receipt before the villagers. '+rival+' cannot explain the purchase. The villagers stop blaming the guardian and take back the shrine from the person who staged the attacks.');
    if(prepared)lines.push('You place the prepared charm on the shrine rail. It replaces the protection that was cut without destroying the original evidence.');
    else lines.push('The cut charms and receipt remain as evidence. The villagers agree to restore the shrine rather than chase the guardian.');
    if(state.guardianPlan==='refuge')lines.push(ally+' shows the villagers the quiet refuge and tells them to leave that path clear.');
    lines.push('The guardian watches from the trees and retreats unpursued. Its trust will take time to rebuild.');
  }else{
    lines.push(prepared?'You return to the Forest Path with the prepared charm.':'On your way to the Forest Path, '+ally+' takes an intact spare charm from the shrine’s supplies. You carry it to the guardian instead of using the damaged charms.');
    if(state.guardianPlan==='refuge')lines.push('The quiet refuge is open, and the villagers remain outside it.');
    lines.push('You hold the charm where the guardian can see it and wait for it to choose. The guardian lowers its head, then walks back toward the shrine. '+ally+' places the charm on the shrine rail to renew the protection. The cut charms and the receipt remain to prove what '+rival+' did. The villagers bar '+rival+' from the shrine and keep the proof for a hearing. They agree to leave the guardian in peace.');
  }
  if(prepared)state.inventory=state.inventory.filter(i=>i.name!==charm);
  return lines.join(' ');
}

// Voluntary calm, physical capture and accountability are different outcomes.
// Completed older saves keep the resolution they actually narrated.
export function guardianCaseRecord(world,state){
  if(!applies(world))return;
  const end=state.ending?.id,known=state.clues.length>=4||Boolean(end);
  const recorded=String(state.quests?.[0]?.description||'');
  const modern=recorded.includes('retreats unpursued')||recorded.includes('walks back toward the shrine');
  const guardian=end==='a'?(modern?'The guardian watched from the trees and retreated unpursued. Its trust is not fully restored.':'The guardian stayed quiet after you exposed the culprit. Its later whereabouts are not established.'):
    end==='b'?(modern?'The guardian lowered its head, then chose to walk back toward the shrine. Its protection was renewed.':'The guardian lowered its head when you offered the charm, and the shrine’s protection was renewed. No capture was recorded.'):
    known?'The evidence identifies a frightened guardian, not the person who staged the attacks. You have not calmed or caught it.':
    state.clues.length>=2?'The tracks end at a human boot print. The creature’s role is still unconfirmed.':'The villagers blame a creature, but its role is not yet established.';
  const binding='No capture, forced binding, ownership or summoning contract is recorded. '+(end?'This chapter is complete.':known?'You can offer a charm voluntarily, or expose the culprit at the shrine.':'Find the evidence before deciding how to help the creature.');
  const culprit=end==='a'?(modern?'The villagers heard the receipt evidence and took back the shrine. No later hearing or punishment is recorded.':'The villagers heard the evidence and the culprit fled. No later punishment is established.'):
    end==='b'?(modern?'The villagers barred the culprit from the shrine and kept the proof for a hearing. No hearing or verdict has occurred.':'The culprit’s plan collapsed. No arrest or hearing is recorded.'):
    known?'The blade and receipt identify the person behind the attacks. No public accusation or hearing has occurred.':'The investigation is incomplete. No culprit has been publicly identified.';
  return {guardian,binding,culprit};
}
const guardianQuery=/^(?:(?:what happened to|where (?:is|did)) (?:the )?(?:guardian|monster|creature)(?: go| now)?|(?:did|have) (?:i|we) (?:calm|calmed|save|saved|help|helped|free|freed) (?:the )?(?:guardian|monster|creature)|(?:is|was) (?:the )?(?:guardian|monster|creature) (?:safe|calm|free|gone|still here))$/;
const bindingQuery=/^(?:(?:can|could|should|did|have) (?:i|we) (?:bind|bound|capture|captured|catch|caught|tame|tamed|enslave|summon|summoned|own) (?:the )?(?:guardian|monster|creature)(?: with (?:the )?(?:shrine )?charm)?|(?:is|was) (?:the )?(?:guardian|monster|creature) (?:bound|captured|tamed|mine|ours)|(?:bind|capture|catch|tame|enslave|summon) (?:the )?(?:guardian|monster|creature)(?: with (?:the )?(?:shrine )?charm)?)$/;
const culpritQuery=/^(?:(?:what happened to|where (?:is|did)) (?:the )?(?:culprit|summoner|person responsible)(?: go| now)?|(?:was|is) (?:the )?(?:culprit|summoner|person responsible) (?:arrested|punished|barred|convicted)|(?:did|has) (?:the )?(?:village|villagers|court) (?:arrest|arrested|punish|punished|bar|barred|convict|convicted) (?:the )?(?:culprit|summoner|person responsible)|(?:did|has) (?:the )?hearing (?:happen|happened|take place|taken place))$/;
const recordQuery=/^(?:review|show|check) (?:my |the )?guardian (?:case|case record|resolution)$/;
const bindingPronoun=/^(?:(?:did|can|could) (?:i|we) (?:bind|capture|catch|tame|own) it|(?:is|was) it (?:bound|captured|tamed|mine|ours))$/;
export function reviewGuardianCase(world,state,intent,address,turns=[]){
  const r=guardianCaseRecord(world,state);
  if(!r||intent.deferred||intent.incompleteQuote||intent.plan)return;
  const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
  const named=address?.npc?.id==='ally'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb);
  const role=cmd.match(/^(?:ask|question|talk to|speak to) (?:my |your |the )?companion (.+)$/);
  const spoken=role?.[1]??(named?address.topic:undefined);
  const topic=(spoken??cmd).replace(/^(?:if|whether) (i|we) (can|could|did|have) /,'$2 $1 ');
  const rival=world.npcs.vil.name.toLowerCase();
  const namedCulprit=['what happened to '+rival,'where is '+rival,'was '+rival+' arrested','was '+rival+' punished'].includes(topic);
  let subject=recordQuery.test(topic)?'record':guardianQuery.test(topic)?'guardian':bindingQuery.test(topic)?'binding':(culpritQuery.test(topic)||namedCulprit)?'culprit':null;
  if(!subject&&bindingPronoun.test(topic)){
    for(let i=turns.length-1,n=0;i>=1&&n<5;i-=2,n++){
      const gm=turns[i],player=turns[i-1];if(gm?.who!=='gm'||player?.who!=='player')break;
      const tag=gm.dialogueContext;
      if(tag?.story==='guardian-case'&&tag.place===state.location&&['guardian','binding'].includes(tag.subject)){subject='binding';break;}
      if(!/^(?:show|check|list) (?:me )?(?:my |the )?(?:stats|inventory|quests)[.!? ]*$/i.test(player.text.trim()))break;
    }
    if(!subject)return say('Which creature do you mean? Ask about the guardian by name. No action taken.');
  }
  if(!subject)return;
  const answer=subject==='record'?[r.guardian,r.binding,r.culprit].join('\n\n'):r[subject];
  return {...say((spoken?world.npcs.ally.name+' says, “'+answer+'” ':answer+' ')+'No action taken. No time spent.'),dialogueContext:{story:'guardian-case',subject,place:state.location}};
}
