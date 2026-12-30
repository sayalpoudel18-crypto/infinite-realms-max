import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

const afterfall = world => world.id === 'a' && world.authored;
const reply = narration => ({narration, resolved: false});
const firstRule = 'Practice Rook’s hand signals';
const secondRule = 'Let Tomas call the roll';
const rationChoices = {tomas:'Give Tomas a ration',rook:'Give Rook a ration'};
const rationItem = item => item.name === 'Ration Pack' && Number.isSafeInteger(item.qty) && item.qty > 0;
const rationCount = state => state.inventory.filter(rationItem).reduce((n,item)=>n+item.qty,0);
const rationLabel = state => {const n=rationCount(state);return n+' ration pack'+(n===1?'':'s');};
const sharedWith = (state,id) => state.afterfallRations?.[id] === true;
const recipients = {tomas:'Medic Tomas',rook:'Rook'};
const reasons = {
  tomas:'Tomas sets the pack beside his medicine tin. “Some of the patients can’t leave their cots. I’ll make sure they get a share.”',
  rook:'Rook tucks the pack into her coat. “The next person on watch gets this. Nobody should have to leave the gate to look for food.”'
};

const namedContact=/^(?:ask|question|greet|talk to|speak to|hello|hi) (?:the )?(?:(?:medic )?(tomas)|(?:survivor )?(rook))\b/;
const shortAfterfall=text=>{
  const query=text.replace(/^ask (?:him |her |them |it )?/,'').replace(/[.!? ]+$/,'');
  return Boolean(shortFollowup(text.replace(/^ask it /,'ask '))||
    /^(?:how|how so|how does that work|tell me more|what (?:he|she|they) means?)$/.test(query));
};
const tag=(state,topic,speaker=null)=>({story:'afterfall',topic,speaker,place:state.location});
const contextual=(result,context)=>({...result,dialogueContext:context});
const speak=(state,topic,speaker,narration)=>contextual(reply(narration),tag(state,topic,speaker));
const peek=/^(?:(?:show|list|check) (?:me )?(?:my |the )?(?:stats|inventory|quests)|what is in (?:my |the )?(?:bag|inventory)|what am i carrying|do i have food)[.!? ]*$/i;
// Explicit evidence topics are separate from guesses about the escape route.
const evidenceTopics = [
  ['a1', /^(?:the )?(?:voice recording|recording(?: of the voice)?|radio recording)$/],
  ['a2', /^(?:the )?(?:salt ring|mud prints|tracks at the gate|prints at the gate|gate prints|salt at the gate)$/],
  ['a3', /^(?:the )?(?:vent grates?|clean grate|scraped grate|salted vents?|salt in the vents)$/],
  ['a4', /^(?:the )?(?:radio log|roll call list|missing-person list|missing person list|names on the radio)$/],
];
const evidenceSpeech={
  a1:{
    unseen:['“Rook has yesterday’s recording. We haven’t heard it together yet,” Tomas says. “I won’t guess what it proves.”','“Listen before we assume anything,” Rook says, touching the rewind button.'],
    found:['“You heard the same breaths and pauses twice,” Tomas says. “My daughter doesn’t speak like a recording.”','“The two calls have the same breaths and pauses,” Rook says. “That’s a repeat, not someone answering us.”'],
  },
  a2:{
    unseen:['“We haven’t checked the threshold,” Tomas says. “Keep the door shut until we know more.”','“We haven’t checked the threshold,” Rook says. “Look at the ground from inside, not through an open door.”'],
    found:['“The mud stops at the ring,” Tomas says. “That suggests a barrier. It doesn’t prove every entrance is safe.”','“Those prints stop at the salt,” Rook says. “Check the vents too. One safe doorway isn’t a safe shelter.”'],
  },
  a3:{
    unseen:['“We haven’t inspected the vents,” Tomas says. “I can’t promise our cots are safe until you do.”','“We haven’t inspected the vents,” Rook says. “Go check the grates before we make a plan.”'],
    found:['“The grate you found scraped clean is a gap,” Tomas says. “I need to know where the voice learned those sounds before moving patients.”','“The only clean grate is the weak spot,” Rook says. “The other vents still have salt. Check the radio log before deciding what we do.”'],
  },
  a4:{
    unseen:['“We haven’t read the log,” Tomas says. “It’s here when you have finished checking the physical traces.”','“We haven’t read the log,” Rook says. “Don’t call the people on it until we know what the voice is doing.”'],
    found:['“The names match yesterday’s roll call,” Tomas says. “My daughter’s name isn’t on it, but the voice could have heard her here.”','“The names were read out here,” Rook says. “It repeats what it hears, not a new conversation. We still have to choose whether to patch the grate or leave.”'],
  },
};
const evidenceTopic = text => evidenceTopics.find(([,pattern])=>pattern.test(text.replace(/[.!? ]+$/,'')))?.[0];
const evidenceFollow={
  a1:['“No guessing until we listen together,” Tomas says.','“The rewind button has more to tell us than the door,” Rook says.'],
  a2:['“One ring doesn’t protect the whole building,” Tomas says. “I need to know the wards around the patients are intact.”','“The prints stop at the salt, but we still have to check where the wall meets the vents,” Rook says.'],
  a3:['“If we move the cots too early, the sick lose their beds,” Tomas says.','“We can see a gap. The choice is whether to repair it or leave,” Rook says.'],
  a4:['“The names match yesterday’s list, not a new report from outside,” Tomas says. “I won’t call my daughter’s name into the dark.”','“A call can sound real and still be a repeat,” Rook says. “We need to keep the group within sight.”'],
};
function answerEvidence(state,person,id,follow=false){
  if(state.location!=='shelter')return reply(person+' is back at the shelter. You can review a clue you found here.');
  focusCharacter(state,person);
  state.conversation.afterfallTopic='evidence-'+id;
  const index=person===recipients.tomas?0:1,found=state.discovered.includes(id);
  let line = follow&&found?evidenceFollow[id][index]:evidenceSpeech[id][found?'found':'unseen'][index];
  if(id==='a2'&&found&&state.discovered.includes('a3')&&index===1)line=follow
    ? '“The clean grate showed why a safe gate wasn’t enough,” Rook says. “We need the barrier intact around the whole shelter.”'
    : '“Those prints stop at the salt,” Rook says. “You already found a gap at the clean vent grate.”';
  if(id==='a3'&&found&&state.discovered.includes('a4'))line=index===0
    ? '“The scraped grate is the gap,” Tomas says. “Now that we know how the voice learned our sounds, I can plan for the patients.”'
    : '“The only clean grate is the weak spot,” Rook says. “The log tells us what the voice heard. Now we decide whether to patch the grate or leave.”';
  return speak(state,'evidence-'+id,person,line);
}
const clueExplanation={
  a1:'The two recorded calls contain the exact same breaths and pauses. The voice repeats sounds it has heard instead of having a new conversation. Keep the door shut and check for physical traces.',
  a2:'The prints stop at the salt ring. That suggests salt is a barrier, but the gate alone does not tell us whether all the other entrances are safe.',
  a3:'The old salt covers the other vents, but the clean grate is a gap in that protection. The radio log may explain what the voice has learned. You have not chosen a route.',
  a4:'The names came from yesterday’s roll call, and the child’s voice could have been heard inside. It copies living voices and repeats them. The scraped grate is a gap in the salt barrier. You still choose whether to patch it or leave together.'
};
function recentAfterfall(world,state,turns){
  if(turns.length===1&&turns[0].who==='gm'&&turns[0].text===afterfallOpening(world)&&state.turn===0)
    return tag(state,'opening');
  for(let i=turns.length-1,seen=0;i>=1&&seen<5;i-=2,seen++){
    const gm=turns[i],player=turns[i-1];
    if(gm?.who!=='gm'||player?.who!=='player')break;
    const c=gm.dialogueContext;
    if(c?.story==='afterfall'&&c.place===state.location&&
        (clueExplanation[c.topic]&&state.discovered.includes(c.topic)||
         (['opening','voice','signal','ration','route'].includes(c.topic)||/^evidence-a[1-4]$/.test(c.topic))&&
         (c.speaker===null||state.location==='shelter'&&Object.values(recipients).includes(c.speaker))))return c;
    // The old saved transcript is still authoritative for clues that were physically found.
    for(const id of state.discovered){
      const clue=world.clues[id],body=state.clues[state.discovered.indexOf(id)];
      if(clue?.at===state.location&&body&&gm.text.startsWith('**'+clue.title+'**\n\n'+body+'\n\n'))return tag(state,id);
    }
    // The v0.9.31 save had no topic metadata. Identify its actual authored speech
    // and practice replies, never a player's assertion or a generic memory response.
    const person=state.conversation?.person,raw=player.text.normalize('NFKC').toLowerCase().trim();
    const contact=namedContact.exec(raw),address=contact?(contact[1]?recipients.tomas:recipients.rook):null;
    if(state.location==='shelter'&&Object.values(recipients).includes(person)){
      const hands=person===recipients.rook&&state.afterfallSignal==='hands'&&gm.text.startsWith('Rook lifts a closed fist: stop.');
      const roll=person===recipients.tomas&&state.afterfallSignal==='roll'&&gm.text.startsWith('Tomas tears the blank edge off an old triage sheet.');
      if(hands||roll)return tag(state,'signal',person);
      const recipient=Object.keys(recipients).find(id=>recipients[id]===person);
      if(recipient&&sharedWith(state,recipient)&&gm.text.startsWith(reasons[recipient]+' You have '))return tag(state,'ration',person);
      const direct=address===person||!address&&shortAfterfall(raw);
      const speaker=person===recipients.rook?/^(?:Rook (?:holds up a fist|turns down the radio|opens her fist|lifts her hand|looks at the children)|“[^”]+,” Rook says)/.test(gm.text):
        /^(?:Tomas (?:keeps his eyes|puts his pencil down|taps the paper|unfolds the sheet)|“[^”]+,” Tomas says)/.test(gm.text);
      if(direct&&speaker)return tag(state,state.conversation.afterfallTopic??'voice',person);
    }
    if(state.location==='shelter'&&state.discovered.includes('a4')){
      if(address===recipients.tomas&&gm.text.startsWith('Tomas pulls the medicine tin off the shelf.'))return tag(state,'route',address);
      if(address===recipients.rook&&gm.text.startsWith('Rook folds the blanket she used to muffle the radio.'))return tag(state,'route',address);
    }
    if(peek.test(raw))continue;
    break;
  }
  return null;
}
const routeReason=person=>person===recipients.tomas
  ? 'Tomas says, “I can pack the medicine, but some of the sick may need help climbing. If we stay, we keep the cots and treatment here, provided the grate is sealed.”'
  : person===recipients.rook
    ? 'Rook says, “The corridor lets us leave single file. We can’t carry the beds, but staying means trusting the barrier at a place the voice already knows.”'
    : 'The shelter has beds and medicine, but the damaged grate must be sealed to stay. Leaving means carrying only what you can and helping everyone through the corridor.';
function resolveRations(state,{text,type,deferred,incompleteQuote},move,followContext) {
  const plain=text.trim().replace(/[.!? ]+$/,'');
  const named = /^(?:give|offer|hand) (?:the )?(?:medic )?(tomas|rook) (?:a|one|my) ration(?: pack)?$/.exec(plain)
    ?? /^(?:give|offer|hand|share) (?:a|one|my) ration(?: pack)? (?:to|with) (?:the )?(?:medic )?(tomas|rook)$/.exec(plain);
  const advice = /^(?:should|can|could) i (?:give|offer|hand) (?:medic )?(tomas|rook) (?:a|one|my) ration(?: pack)?[.!? ]*$/.exec(text);
  const ask = /^ask (?:medic )?(tomas|rook) (?:about (?:the |my |our )?rations?(?: packs?)?|why (?:he|she|they) (?:want|wants|need|needs|kept) (?:the |a |my )?ration(?: pack)?)[.!? ]*$/.exec(text);
  const follow=followContext?.topic==='ration';
  const status=/^(?:who (?:did i|have i) (?:give|given|share|shared) (?:a |my |the )?rations?(?: packs?)?(?: to| with)?|(?:show|review) (?:my )?ration sharing)[.!? ]*$/.test(text);
  if(status){
    const given=Object.keys(recipients).filter(id=>sharedWith(state,id)).map(id=>recipients[id]);
    return reply((given.length?'You shared one ration pack with each of: '+given.join(', ')+'.':'You haven’t shared any ration packs.')+' Still carrying: '+rationLabel(state)+'.');
  }
  const id=named?.[1] ?? ask?.[1] ?? advice?.[1] ?? (follow?Object.keys(recipients).find(id=>recipients[id]===followContext.speaker):null);
  if(!id)return;
  if(follow && !named && !ask && !advice && ((id==='rook'&&/^ask him/.test(text))||(id==='tomas'&&/^ask her/.test(text))))return reply('Do you mean Tomas or Rook? No ration was shared.');
  if(state.ending)return reply('This playthrough has ended. No ration was shared.');
  if(state.location!=='shelter')return reply(recipients[id]+' is back at the shelter. No ration was shared here.');
  if(advice)return reply(sharedWith(state,id)?recipients[id]+' already received a ration from you.':
    rationCount(state)===0?'You don’t have a ration pack to give.':
    (id==='tomas'?'Tomas would reserve it for patients who cannot stand in line.':'Rook would set it aside for the next watch.')+' You have '+rationLabel(state)+'. It is your choice; no ration was shared.');
  if(ask||follow){
    focusCharacter(state,recipients[id]);state.conversation.afterfallTopic='ration';
    return speak(state,'ration',recipients[id],sharedWith(state,id)?id==='tomas'
      ? '“I’ve set your ration aside for the patients,” Tomas says. “Some can’t stand in line, so I’m keeping their share beside the medicine.”'
      : '“I remember your ration,” Rook says. “It stays with the watch. I don’t want an empty post while someone looks for food.”'
      : id==='tomas'?'“The people behind the curtains eat last if nobody brings food to them,” Tomas says. “Keep what you need, though.”'
      : '“Someone always has to watch the gate,” Rook says. “I could set a ration aside for the next shift, if you can spare one.”');
  }
  if(deferred||incompleteQuote||text.includes('?')||['question','advice','help','meta','plan','stats'].includes(type))return reply('Send the ration gift as a separate action when you decide. No ration was shared.');
  if(sharedWith(state,id))return reply(recipients[id]+' already received a ration from you. No additional pack was taken.');
  const item=state.inventory.find(rationItem);
  if(!item)return reply('You don’t have a ration pack to give. Nothing was shared.');
  item.qty--;
  if(item.qty===0)state.inventory.splice(state.inventory.indexOf(item),1);
  state.afterfallRations={...state.afterfallRations,[id]:true};
  focusCharacter(state,recipients[id]);state.conversation.afterfallTopic='ration';
  return contextual(move(reasons[id]+' You have '+rationLabel(state)+' left.'),tag(state,'ration',recipients[id]));
}


export function afterfallOpening(world) {
  if (!afterfall(world)) return;
  return 'Three taps on the shelter door. Then a little girl asks her father to let her in.\n\n' +
    'Tomas stops halfway through threading a needle. “My daughter is asleep behind that curtain.” He doesn’t turn around to check.\n\n' +
    'Rook pulls an old radio onto the table and presses rewind. “Before somebody opens that door, listen to what it said yesterday.”';
}

export function afterfallChoices(world,state) {
  if(!afterfall(world)||state.location!=='shelter'||!state.discovered.includes('a1'))return [];
  return [...(!state.afterfallSignal?[firstRule,secondRule]:[]),
    ...(rationCount(state)>0?Object.entries(rationChoices).filter(([id])=>!sharedWith(state,id)).map(([,label])=>label):[]),
    state.discovered.includes('a4')?'Ask Tomas about the radio log':state.discovered.includes('a3')?'Ask Rook about the vent grates':
      state.discovered.includes('a2')?'Ask Rook about the salt ring':'Ask Rook about the recording'];
}

export function afterfallEndingChoice({text,type}) {
  if (['question','advice','help','stats','meta','plan'].includes(type) ||
      /\?|\b(?:not|never|if|maybe|unless|when|after|before|would|could)\b/.test(text)) return;
  const command=text.trim().replace(/[.! ]+$/, '');
  if (/^(?:re-?salt|replace the salt on) (?:the )?(?:clean )?(?:vent )?grates?$/.test(command) ||
      /^(?:patch|seal|close|cover) (?:the )?(?:clean )?(?:(?:vent )?grates?|vents?) with (?:rock )?salt$/.test(command)) return 'salt';
  if (/^(?:lead|guide|take) (?:the )?(?:survivors|group|everyone|people|others) (?:out|to safety)(?: (?:through|via) (?:the )?(?:vents?|ventilation corridor))?$/.test(command) ||
      /^(?:evacuate|leave) (?:with )?(?:the )?(?:survivors|group|everyone|people|others)(?: through (?:the )?vents?)?$/.test(command)) return 'escape';
}

export function resolveAfterfallOpening(world,state,intent,move,turns=[]) {
  if (!afterfall(world)) return;
  const {text,type,deferred,incompleteQuote}=intent;
  const named=text.match(namedContact);
  const namedPerson=named?(named[1]?recipients.tomas:recipients.rook):null;
  if(named&&/^(?: and | or )(?:medic |survivor )?(?:tomas|rook)\b/.test(text.slice(named[0].length)))
    return reply('Ask Tomas or Rook first. They don’t agree on how to keep the group together.');
  const follow=named?shortAfterfall(text.slice(named[0].length).trim()):shortAfterfall(text);
  const addressedEvidence = /^(?:ask (?:him|her) about |ask (?:(?:medic )?tomas|(?:survivor )?rook) about )(.+)$/.exec(text);
  const requestedEvidence=addressedEvidence&&evidenceTopic(addressedEvidence[1]);
  const prior=(follow||requestedEvidence)&&!state.ending?recentAfterfall(world,state,turns):null;
  if(requestedEvidence&&!state.ending){
    if(deferred||incompleteQuote)return reply('Ask about one clue at a time. No action taken.');
    const target=namedPerson||(/^ask him/.test(text)?recipients.tomas:recipients.rook);
    if(state.location!=='shelter')return reply(target+' is back at the shelter. You can review a clue you found here.');
    if(!namedPerson&&prior?.speaker!==target)return reply('Do you mean Tomas or Rook? Ask by name so I know who should answer.');
    return answerEvidence(state,target,requestedEvidence);
  }
  if(follow&&!state.ending){
    if(deferred||incompleteQuote)return reply('Ask the follow-up on its own. No action taken.');
    const pronoun=/^ask (him|her|them|it)\b/.exec(text)?.[1];
    if(!prior)return reply('Which part do you mean? Ask Tomas or Rook by name, or name the clue you want explained.');
    const target=namedPerson||(pronoun==='him'?recipients.tomas:pronoun==='her'?recipients.rook:null);
    if(pronoun==='it'||target&&(state.location!=='shelter'||prior.speaker&&prior.speaker!==target)||
        pronoun==='them'&&state.location!=='shelter')
      return contextual(reply(state.location==='shelter'?'Do you mean Tomas or Rook? Neither has acted on your question.':'Tomas and Rook are back at the shelter. Name the clue you want explained.'),prior);
    if(clueExplanation[prior.topic]){
      const line=clueExplanation[prior.topic];
      return contextual(reply(target?target+' says, “'+line+'”':line),prior);
    }
    if(/^evidence-a[1-4]$/.test(prior.topic)&&prior.speaker)return answerEvidence(state,target??prior.speaker,prior.topic.slice(9),true);
    if(prior.topic==='opening')return contextual(reply('The voice sounds like Tomas’s child, but she is asleep inside. That is why Rook wants you to listen to yesterday’s recording before anyone opens the door.'),prior);
    if(prior.topic==='route'){
      if(prior.speaker&&state.location!=='shelter')return reply('Tomas and Rook are back at the shelter.');
      return contextual(reply(routeReason(target??prior.speaker)+' Nothing has been decided.'),prior);
    }
  }
  const ration=resolveRations(state,intent,move,follow?prior:null);
  if(ration)return ration;
  if(state.ending)return;
  const routeTopic = /\b(?:salt|grate|stay|leave|evacuate|out through|which route|which option)\b/.test(text);
  const askingSurvivor = text.match(/^ask (?:(?:(?:medic )?(tomas))|(?:(?:survivor )?(rook))) (?:whether|if|about whether|what|which|how)\b/);
  if (state.discovered.includes('a4') && routeTopic &&
      (type==='question' || type==='advice' || askingSurvivor) &&
      !/\b(?:truth|clues|evidence|who is here|where am i)\b/.test(text)) {
    const place = world.locations.vents.name;
    const location = state.location === 'vents' ? ' You’re at the decision point now.' : ' Go to the '+place+' to make either choice.';
    const options = 'Stay and patch the grate: you keep the medicine and warm beds, but the voice knows where to find you. Leave through the vents: take what you can carry, then get everyone through single file.';
    if (askingSurvivor) {
      const survivor = askingSurvivor[1] ? 'Tomas' : 'Rook';
      if (state.location !== 'shelter') return reply(survivor+' is at the Evacuation Shelter. '+options+location+' I won’t choose for you.');
      const line = survivor === 'Tomas'
        ? 'Tomas pulls the medicine tin off the shelf. “If we leave, I can carry the medicine. I can’t promise everyone will make that climb easily.”'
        : 'Rook folds the blanket she used to muffle the radio. “We can’t take the beds. But I can get them through single file if they stay close.”';
      return speak(state,'route',survivor==='Tomas'?recipients.tomas:recipients.rook,line+location+' Nothing has been decided.');
    }
    return speak(state,'route',null,options+location+' I won’t choose for you.');
  }
  const namedSignal = text.match(/^ask (?:(?:medic )?(tomas)|(?:survivor )?(rook))\b.*\b(?:hand signals?|signals?|call the roll|roll call|cot numbers)\b/);
  const signalFollow = follow && prior?.topic==='signal';
  if (namedSignal || signalFollow) {
    const person = namedSignal ? (namedSignal[1] ? 'Tomas' : 'Rook') : prior.speaker === 'Medic Tomas' ? 'Tomas' : 'Rook';
    if (!namedSignal && (/^ask him\b/.test(text) && person === 'Rook' || /^ask her\b/.test(text) && person === 'Tomas'))
      return reply('Do you mean Tomas or Rook? Neither has acted on your question.');
    if (state.location !== 'shelter') return reply(person+' is back at the shelter.');
    focusCharacter(state,person === 'Tomas' ? 'Medic Tomas' : 'Rook');
    state.conversation.afterfallTopic='signal';
    const said=line=>speak(state,'signal',person==='Tomas'?recipients.tomas:recipients.rook,line);
    if (!state.discovered.includes('a1')) return said('Listen to the recording first. Rook has it at the shelter.');
    if (signalFollow && state.afterfallSignal === 'hands') return said(person === 'Rook'
      ? '“The voice can repeat a sentence from the radio,” Rook says. “A raised hand tells me somebody is really in front of me.”'
      : '“If I call my daughter by name, it could repeat me,” Tomas says. “A count at each stop is enough.”');
    if (signalFollow && state.afterfallSignal === 'roll') return said(person === 'Rook'
      ? '“In a dark corridor I could miss a hand signal,” Rook says. “Tomas can check each person when we stop.”'
      : '“It has heard the names on the radio,” Tomas says. “The cot list is new. I want to keep it that way.”');
    if (state.afterfallSignal === 'hands') return said(person === 'Rook'
      ? 'Rook lifts her hand. “I can see your hands, and you can see mine. Closed fist means stop. Two fingers means two still coming. Don’t answer a voice alone.”'
      : 'Tomas taps the paper in his coat. “My cot numbers stay in my pocket. Rook’s hands are our signal. I can still check everyone is present when we stop.”');
    if (state.afterfallSignal === 'roll') return said(person === 'Rook'
      ? 'Rook looks at the children. “The count is Tomas’s job. Mine is to make sure no one answers a voice they can’t see.”'
      : 'Tomas unfolds the sheet. “We’re counting cots, not names. If you can’t see my face, don’t answer.”');
    return said(person === 'Rook'
      ? 'Rook opens her fist. “Hand signals work without voices, but we need to see one another. Tomas can count everyone instead.”'
      : 'Tomas puts his pencil down. “The roll tells us who’s missing, but everyone must see my face. Rook’s signals would be quieter.”');
  }
  const signalQuestion = ['question','advice'].includes(type) &&
    /\b(?:hand signals?|signal|signals|call the roll|roll call|cot numbers)\b/.test(text) &&
    !/\b(?:truth|clues?|evidence)\b/.test(text);
  if (signalQuestion) {
    if (state.afterfallSignal === 'hands')
      return reply('You practiced Rook’s hand signals. A closed fist means stop. Two fingers means two people still coming. Follow the person you can see, not a voice from around the corner.');
    if (state.afterfallSignal === 'roll')
      return reply('You practiced Tomas’s roll call. He calls cot numbers, not names. Answer only while you can see his face.');
    if (!state.discovered.includes('a1'))
      return reply('Listen to the recording before choosing a signal. Rook has it at the shelter.');
    const advice = 'Rook’s signals work without voices, as long as you can see the person ahead. Tomas’s roll call tells you who’s missing, but only answer if you can see him.';
    return reply(advice + (state.location === 'shelter'
      ? ' Pick one to practice with the group.'
      : ' Go to Evacuation Shelter to practice one with the group.'));
  }
  const plain = text.trim().replace(/[.! ]+$/, '');
  const plan = /^(?:practice|rehearse|use) (?:rook's |the )?hand signals$/.test(plain) ? 'hands'
    : /^(?:let|have) (?:medic )?tomas (?:call|take) (?:the )?roll$/.test(plain) ? 'roll' : null;
  if (plan) {
    if (deferred || incompleteQuote) return reply('Practice one instruction at a time. No signal has changed while you decide what to do.');
    if (state.location !== 'shelter') return reply('Choose a signal with the others back at the shelter.');
    if (!state.discovered.includes('a1')) return reply('Listen to the recording first. You need to know what you’re up against.');
    if (state.afterfallSignal) return reply('Everyone has already practiced the signal. No one changes it now.');
    state.afterfallSignal = plan;
    focusCharacter(state,plan === 'hands' ? 'Rook' : 'Medic Tomas');
    return contextual(move(plan === 'hands'
      ? 'Rook lifts a closed fist: stop. She holds up two fingers: two people still coming. Tomas shows the signs to his daughter without waking anyone else. You try them once with the lights off.'
      : 'Tomas tears the blank edge off an old triage sheet. He writes where everyone sleeps, no names. “I’ll call the cot numbers. Answer only while you can see my face.” He makes the group practice once.'),tag(state,'signal',plan==='hands'?recipients.rook:recipients.tomas));
  }
  if (['help','meta'].includes(type)) return;
  const person=namedPerson ?? (follow?prior?.speaker:null);
  if (person !== 'Medic Tomas' && person !== 'Rook') return;
  if (state.location !== 'shelter') return reply(person + ' is back at the shelter.');
  if (!named && (/^ask him\b/.test(text) && person === 'Rook' || /^ask her\b/.test(text) && person === 'Medic Tomas'))
    return reply('Do you mean Tomas or Rook? Neither has acted on your question.');
  if (named && /\b(?:tomas\s+(?:and|or)\s+rook|rook\s+(?:and|or)\s+tomas)\b/.test(text))
    return reply('Ask Tomas or Rook first. They don’t agree on how to keep the group together.');
  focusCharacter(state,person);
  delete state.conversation.afterfallTopic;
  if (person === 'Rook') return speak(state,'voice',person,follow || /\b(?:why|how|signal|signals|lights|together)\b/.test(text)
    ? 'Rook holds up a fist. “A voice can get around a corner. This can’t. You only stop when you see the person ahead of you stop.”'
    : 'Rook turns down the radio. “Ask me how we kept people together when the lights went out.”');
  const copy = state.discovered.includes('a1');
  return speak(state,'voice',person,follow || /\b(?:why|daughter|girl)\b/.test(text)
    ? 'Tomas keeps his eyes on the curtain. “My daughter calls me Pa. The voice said Father. That’s what stopped my hand.”'
    : copy ? '“Same pause twice,” Tomas says. “A real kid doesn’t ask like that.” He moves his chair between the door and the cot.'
    : '“I almost answered it,” Tomas says. “I knew she was in here. I still reached for the latch.”');
}

export function afterfallEnding(world,state,id) {
  if (!afterfall(world)) return '';
  const parts=[];
  if (state.afterfallSignal === 'hands') parts.push(id === 'escape'
    ? 'At the last bend, Rook’s fist goes up. Two people have fallen behind in the dark. You wait for her two fingers to drop before anyone moves again.'
    : 'Something knocks from the empty end of the corridor. Rook gives the stop signal. Nobody gets up until she brings her hand down.');
  if(state.afterfallSignal==='roll')parts.push(id === 'escape'
    ? 'At the far grate Tomas calls the cot numbers, face lit by your flashlight. For the first time that night he hears his daughter’s real voice.'
    : 'Tomas calls the cot numbers. From beyond the grate, the voice says a name instead. The child behind the curtain answers only when she can see her father.');
  if(sharedWith(state,'tomas'))parts.push(id==='escape'
    ? 'Tomas carries the ration you gave him beside the medicine, ready to divide it at the next safe stop.'
    : 'Tomas divides the ration you gave him among the people who cannot stand in line.');
  if(sharedWith(state,'rook'))parts.push(id==='escape'
    ? 'Rook passes your ration to the survivor who volunteers for the first watch outside.'
    : 'Rook leaves your ration beside the watch roster so the next guard does not have to leave the gate.');
  if(state.afterfallMeals?.eaten)parts.push('You ate '+state.afterfallMeals.eaten+' of the carried ration packs during the investigation. '+(state.afterfallSalvage?.mealFocusUsed?'The meal helped prepare you for the gate retrieval. ':'')+'The rest of the supplies depend on what you kept or shared.');
  return parts.join('\n\n');
}
