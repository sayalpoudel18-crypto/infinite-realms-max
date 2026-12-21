import {travelStart,stopName,backtrack,askPreviousStop,previousStop,noPreviousStop} from './travel.js';
import {adventureNpcLocation} from './custom.js';
import {focusCharacter} from './character-memory.js';
import {orionRedirect,resolveOrionDialogue,orionChoices,orionEnding} from './orion-dialogue.js';
import {towerOpening,towerChoices,resolveTowerOpening,towerEnding,towerEndingChoice} from './tower-opening.js';
import {neonOpening,neonChoices,resolveNeonOpening,neonEnding,neonEndingChoice} from './neon-opening.js';
import {afterfallOpening,afterfallChoices,resolveAfterfallOpening,afterfallEnding,afterfallEndingChoice} from './afterfall-opening.js';
import {villainessOpening,villainessChoices,villainessDescription,resolveVillainess,villainessEnding,villainessEndingChoice} from './villainess-opening.js';

const known = state => state.clues.length;
const nextClue = (world, state) => world.authored
  ? Object.values(world.clues).find(c => !state.discovered.includes(c.id) && c.requires.every(id => state.discovered.includes(id)))
  : Object.values(world.clues)[known(state)];
const sourceFor = (world, clue) => Object.values(world.npcs).find(n => n.topics.some(t => t.gives === clue.id));
const namesHere = (world, state) => Object.values(world.npcs).filter(n => adventureNpcLocation(world, state, n) === state.location);
const place = (world, id) => world.locations[id].name;
const say = narration => ({narration, resolved: false});
const act = narration => ({narration, resolved: true});
const plain = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const has = (text, value) => Boolean(plain(value)) && (' ' + plain(text) + ' ').includes(' ' + plain(value) + ' ');

const scenePeek = /^(?:look(?: around| about)?|observe|survey(?: the (?:room|area|scene))?|what (?:can|do) i see(?: here| around me)?|describe (?:the |this )?(?:room|place|scene|area)|describe my surroundings)[.!? ]*$/;
const mapRequest = /^(?:(?:show|open|read|check) (?:me )?(?:the |my )?map|map|where (?:else )?(?:can|could) i go|what places can i visit)[.!? ]*$/;
const lastFindRequest = /^(?:what did (?:i|we) (?:just |last )(?:find|learn|discover)|(?:show|remind) me (?:of |about )?(?:my |our |the )?(?:last|latest|most recent) clue)[.!? ]*$/;
const recapRequest = /^(?:catch me up|recap(?: the (?:story|case|adventure))?|(?:give me )?(?:a |the )?recap|remind me what happened|what(?:'s| has) happened so far)[.!? ]*$/;
const directions = /^(?:how (?:can|do) i (?:get|go|travel|walk) to|where is) (.+)$/;
const destination = (world, name) => {
  const target = stopName(name);
  return Object.keys(world.locations).find(id => [world.locations[id].name,...world.locations[id].aliases]
    .some(alias => stopName(alias) === target));
};

// A verb or a location in the background is not the object being searched.
const searchVerb = /^(?:try to +)?(?:find out|investigate|inspect|search|study|examine|look|observe|check|compare|review|listen|read|scan|trace|test)\b\s*/;
const genericSearchTags = new Set(['investigate','inspect','search','study','examine','look','observe','check','compare','review','listen','read','scan','trace','test','find','ask','talk']);
function clueTarget(text,clue,custom) {
  if (plain(text)===plain(clue.prompt)) return true;
  const subject=text.replace(searchVerb,'').replace(/^(?:at|for|through|over|around|into|to|under|behind|beneath)\s+/,'');
  const object=subject.split(/\s+(?:in|at|on|near|inside|around|while)\s+/)[0].trim();
  if (custom && /^(?:my|our|your)\b/.test(object)) return false;
  return clue.tags.some(tag=>!genericSearchTags.has(tag) && has(object,tag));
}
const conditionalInvestigation = /\b(?:only if|unless|if (?:i|we|you|it)|(?:after|once|when|before|as soon as) (?:i|we|you|it|resting|sleeping|recovering)|maybe)\b/;

// A person mentioned inside a question is not the one being asked.
function dialogueAddress(contacts,state,text) {
  const opening = plain(text).match(/^(?:try to )?(ask|question|talk to|speak to|tell|say to|whisper to|greet|wave to|say hello to|hello|hi|hey|show|thank) (?:the )?(.+)$/);
  if (!opening) return;
  const [,verb,rest]=opening;
  const pronoun=rest.match(/^(?:him|her|them)(?: (.*))?$/);
  if (pronoun) {
    const topic = pronoun[1] ?? '';
    if (/^(?:and|or) /.test(topic)) return {verb,topic:''};
    return {verb,npc:contacts.find(n=>n.name===state.conversation?.person),topic};
  }
  const leads = contacts.flatMap(npc => [npc.name,...npc.aliases].map(plain)
    .filter(label=>label && (rest===label || rest.startsWith(label+' ')))
    .map(label=>({npc,label}))).sort((a,b)=>b.label.length-a.label.length);
  if (!leads.length || leads.some(entry=>entry.label===leads[0].label && entry.npc!==leads[0].npc))
    return {verb,topic:''};
  const topic=rest.slice(leads[0].label.length).trim();
  if (/^(?:and|or) /.test(topic)) return {verb,topic:''};
  return {verb,npc:leads[0].npc,topic};
}

// Read back only a clue this witness already gave, including its original text in older saves.
function customWitnessRecall(world,state,contacts,address,text,type) {
  if (!world.custom || state.ending || !['question','dialogue'].includes(type)) return;
  if (address && !/^(?:ask|question|talk to|speak to)$/.test(address.verb)) return;
  const speaker=address ? address.npc :
    type==='question' ? contacts.find(n=>n.name===state.conversation?.person) : undefined;
  if (!speaker?.topics.length) return;
  const words=address?.topic ?? plain(text);
  const reason=/^(?:why|why did you (?:keep quiet|not tell anyone|wait)|why are you (?:afraid|worried))$/.test(words);
  const readback=/^(?:what (?:did (?:you|they|he|she) (?:see|say|hear)|(?:they|he|she) (?:saw|said|heard)|happened)|can you repeat (?:that|what you said)|tell me again|about that)$/.test(words);
  const evidence = Object.values(world.clues);
  const noted = speaker.topics.map(topic=>{
    const index = evidence.findIndex(item => item.id === topic.gives);
    return {topic,clue:evidence[index],text:index>=0 ? state.clues[index] : null};
  }).reverse().find(item=>item.text &&
    (reason || readback || (address && /^about /.test(words) && item.clue.tags.some(tag=>has(words,tag)))));
  if (!noted) return;
  const there = adventureNpcLocation(world,state,speaker);
  if (there!==state.location) return say(speaker.name+' is at '+place(world,there)+'.');
  focusCharacter(state,speaker.name);
  // Do not substitute a revised clue or a new motive for what an older save actually heard.
  if (reason && noted.text===noted.clue.text && noted.topic.why) return say(noted.topic.why);
  return say('**What '+speaker.name+' told you**\n\n'+noted.text);
}

export function startAdventure(world) {
  return {
    state: {turn: 0, location: world.start, clues: [], timeline: [], memory: [],
      ...(world.authored ? {storyModel: 'authored-v1', discovered: [], sceneEvents: []} : {}),
      stats: {hp: 100, hpMax: 100, energy: 100, energyMax: 100, qi: 20, qiMax: 100, xp: 0, gold: 50, reputation: 0},
      progression: {realm: world.authored ? 'Adventurer' : 'Investigator', level: 1, stage: 1},
      quests: [{title: 'The opening mystery', description: world.premise, status: 'active'}],
      inventory: world.startInventory.map(i => ({name: i.name, qty: i.qty})),
      relationships: Object.values(world.npcs).filter(n => n.id !== 'vil').map(n => ({name: n.name, trust: 0})),
      npcKnowledge: {}, factions: Object.values(world.factions ?? {}).map(name => ({name, standing: 0}))},
    hidden: {truth: world.truth.reveal},
    turns: [{who: 'gm', text: towerOpening(world) ?? neonOpening(world) ?? afterfallOpening(world) ?? villainessOpening(world) ?? world.premise + '\n\n' + world.locations[world.start].desc}],
    createdAt: new Date().toISOString(),
  };
}

export function adventureOptions(world, state) {
  if (state.ending) return ['Show my clues', 'Show my stats'];
  const clue = nextClue(world, state);
  const companionChoice = world.companionScene ? [world.companionScene.prompt] : [];
  if (!clue) {
    const next = world.finale.options.map(o => !o.at || o.at === state.location ? o.message : 'Go to ' + place(world, o.at));
    return [...new Set([...next,...afterfallChoices(world,state),...villainessChoices(world,state),...orionChoices(world,state),...companionChoice])];
  }
  const choices = [state.location === clue.at ? clue.prompt : 'Go to ' + place(world, clue.at)];
  const npc = namesHere(world, state).find(n => n.id !== 'vil');
  if (npc && !choices[0].includes(npc.name)) choices.push('Greet ' + npc.name);
  choices.push(...towerChoices(world,state),...neonChoices(world,state),...afterfallChoices(world,state),...villainessChoices(world,state),...companionChoice,'Show my clues');
  return choices;
}

export function resolveAdventure(world, session, intent) {
  const {state} = session;
  const {type, text, action} = intent;
  const clue = nextClue(world, state);
  const move = narration => {
    if (!world.authored || state.ending) return act(narration);
    for (const event of world.events) {
      if (event.turn <= state.turn + 1 && !state.sceneEvents.includes(event.id)) {
        state.sceneEvents.push(event.id);
        narration += '\n\n' + event.text;
      }
    }
    return act(narration);
  };
  const contacts = Object.values(world.npcs).filter(n => n.id !== 'vil').sort((a, b) => b.name.length - a.name.length);
  const address = world.custom || world.id === 't' ? dialogueAddress(contacts,state,text) : undefined;
  const tower=resolveTowerOpening(world,state,intent,move,address);
  if (tower) return tower;
  const neon = resolveNeonOpening(world,state,intent,move);
  if (neon) return neon;
  const shelter = resolveAfterfallOpening(world,state,intent,move);
  if (shelter) return shelter;
  const court = resolveVillainess(world,state,intent,move);
  if (court) return court;
  const orion = resolveOrionDialogue(world,state,intent);
  if (orion) return orion;
  const description = (id,arrival=false) => villainessDescription(world,state,id,arrival) ?? world.locations[id].desc;
  const choices = () => adventureOptions(world, state).map(s => '• ' + s).join('\n');
  const hereName = place(world,state.location);
  const goingBack = backtrack.test(text);
  const prior = goingBack || askPreviousStop.test(text) ? previousStop(state,world.start,Object.keys(world.locations)) : undefined;
  const noPrior = noPreviousStop(state);
  if (askPreviousStop.test(text) || (goingBack && (type==='question' || text.includes('?')))) {
    return say(prior ? 'Your previous stop was **'+place(world,prior)+'**. You’re still at **'+hereName+'**.' :
      noPrior+' Say “Show me the map” to see where you can go.');
  }

  if (scenePeek.test(text)) {
    const here = world.locations[state.location];
    const who = namesHere(world,state).map(n=>n.name).join(', ');
    return say('**'+hereName+'**\n\n'+description(state.location)+' '+here.ambient[state.turn % here.ambient.length]+
      (who ? '\n\nHere: '+who+'.' : ''));
  }
  if (mapRequest.test(text)) {
    const options = Object.keys(world.locations).filter(id=>id!==state.location);
    return say('You’re at **'+hereName+'**.'+(options.length ?
      '\n\nPlaces you can visit:\n'+options.map(id=>'• '+place(world,id)).join('\n') :
      ' There are no other places you can visit yet.'));
  }
  if (lastFindRequest.test(text) || recapRequest.test(text)) {
    const latest = state.clues.at(-1);
    const count = state.clues.length;
    const item = Object.values(world.clues).find(record => record.text === latest);
    const last = latest ? '**' + (item?.title ?? 'Latest clue') + '**\n' + latest : 'No clues found yet.';
    if (lastFindRequest.test(text)) return say(last);
    const next = state.ending ? 'Ending: **' + state.ending.title + '**.'
      : 'Next: “' + adventureOptions(world,state)[0] + '”.';
    return say('**Story so far**\nYou’re at ' + hereName + '.' +
      (count ? ' ' + count + (count === 1 ? ' clue recorded.' : ' clues recorded.') : '') +
      '\n\n' + last + '\n\n' + next);
  }
  const way = type==='question' && text.match(directions);
  const target = way && destination(world,way[1]);
  if (target) return say(target === state.location ? 'You’re already at **'+hereName+'**.' :
    'You’re at **'+hereName+'**. To travel, say “Go to '+place(world,target)+'”.');
  if (type === 'stats') {
    if (/\binventory\b/.test(text)) return say(state.inventory.map(i => i.name + ' ×' + i.qty).join('\n') || 'Your inventory is empty.');
    if (/\b(?:quest|quests|objective|objectives)\b/.test(text)) return say(state.quests[0].description);
    return say('**Your current stats**\nHP: ' + state.stats.hp + '/100\nEnergy: ' + state.stats.energy + '/100\nXP: ' + state.stats.xp + '\nLocation: ' + place(world, state.location));
  }
  const evidence = () => state.clues.length ? '**Evidence you have found**\n\n' + state.clues.join('\n\n') : 'You have not collected evidence yet.';
  const npc = address ? address.npc
    : contacts.find(n => has(text, n.name)) ?? contacts.find(n => n.aliases.some(a => has(text, a)));
  const witnessRecall=customWitnessRecall(world,state,contacts,address,text,type);
  if (witnessRecall) return witnessRecall;
  // A companion can be addressed by name, and a short follow-up stays in that conversation.
  const companion = world.custom && !state.ending ? world.npcs.ally : null;
  if (companion) {
    const words = plain(text);
    const scene = world.companionScene;
    if (scene && (scene.direct.test(words) ||
        type==='dialogue' && state.conversation?.person===companion.name &&
        state.conversation?.topic===scene.topic && scene.follow.test(words))) {
      focusCharacter(state,companion.name);
      state.conversation.topic=scene.topic;
      return say(scene.lines[Math.min(state.clues.length,scene.lines.length-1)]);
    }
    const name = plain(companion.name);
    const direct = words.startsWith(name + ' ') ? words.slice(name.length + 1) : null;
    const focused = state.conversation?.person === companion.name;
    const shortAdvice = /^(?:what (?:should|do) (?:i|we) do(?: now| next)?|what (?:s|is) next|what do you think|any ideas)$/;
    const addressed = npc === companion;
    if ((direct && shortAdvice.test(direct)) || (focused && shortAdvice.test(words)) ||
        (type === 'dialogue' && (addressed || (focused && !npc && /^(?:ask (?:him|her|them)|what)\b/.test(text))) &&
          /\b(?:what (?:should|do) (?:i|we) do|what(?:'s| is) next|what do you think|any ideas|(?:advice|help) on|about (?:our|my|the) (?:goal|lead|clues?))\b/.test(text))) {
      focusCharacter(state,companion.name);
      const witness = clue && sourceFor(world,clue);
      const advice = !clue ? world.truth.next
        : state.location === clue.at ? (witness ? 'I’d start with the witness: ' : 'We’re in the right place. Try this: ') + clue.prompt + '.'
        : 'We’ve done what we can here. Let’s go to ' + place(world,clue.at) + '.';
      return say(companion.name + ' says, “' + advice + '”');
    }
  }
  if (type === 'question' && /\b(?:my )?(?:goal|objective|quest|mission)\b/.test(text)) return say(state.quests[0].description + '\n\n' + choices());
  if (type === 'question') {
    if (world.authored && /\b(?:who is responsible|who did it|what is the truth|why did this happen|solve the mystery)\b/.test(text)) {
      return say(world.truth.unlockedBy.every(id => state.discovered.includes(id)) ? session.hidden.truth : 'There is not enough evidence to settle that yet.\n\n' + choices());
    }
    if (/\b(?:who is here|who is nearby|who can i (?:talk|speak) to)\b/.test(text)) return say(namesHere(world, state).map(n => n.name + ', ' + n.role).join('\n') || 'No one is nearby.');
    if (/\b(?:where am i|current location)\b/.test(text)) return say('You’re at **'+hereName+'**. '+description(state.location));
    if (/\b(?:clues?|evidence|what do we know|what happened)\b/.test(text)) return say(evidence());
    return say(state.ending ? 'This adventure ended: **' + state.ending.title + '**.' : 'You are at ' + place(world, state.location) + '. Here’s what you can try:\n\n' + choices());
  }
  if (['meta', 'advice', 'help'].includes(type)) return say(state.quests[0].description + '\n\n' + choices());
  if (state.ending) return say('**' + state.ending.title + '** is already recorded. You can review your clues or start another adventure from Worlds.');
  // A conversational verb (e.g. "hand" or "talk") can still be a
  // question. Check wording before punctuation-insensitive choice matching.
  const choosesEnding = !['question','advice','help','meta','stats','plan'].includes(type) &&
    !/[?]/.test(text) && !conditionalInvestigation.test(text);
  const explicitEnding = choosesEnding && world.finale.options.find(o => {
    if (world.id === 't' && world.authored) return towerEndingChoice(intent)===o.id;
    if (world.id === 'n' && world.authored) return neonEndingChoice(intent)===o.id;
    if (world.id === 'a' && world.authored) return afterfallEndingChoice(intent)===o.id;
    if (world.id === 'v' && world.authored) return villainessEndingChoice(intent)===o.id;
    if (world.id === 's' && world.authored) {
      if (text.includes('?')) return false;
      if (o.id === 'turn') return orionRedirect(world,text,type);
    }
    if (o.commands) return [o.message,...o.commands].some(command=>plain(text)===plain(command));
    if (world.custom && world.genre === 'Action' && o.id === 'a') {
      const command = plain(text);
      const target = plain(o.person);
      return command === plain(o.message) || command === 'challenge '+target+' to a duel' ||
        command === 'duel '+target;
    }
    if (world.custom && o.person) {
      const target = plain(text).replace(/^(?:confront|challenge|duel|face|talk to|speak to) +/,'');
      if (![plain(o.person),'the culprit','the person responsible'].some(name => target===name || target.startsWith(name+' '))) return false;
    }
    return plain(text) === plain(o.message) ||
    (!/\b(?:not|never|if|maybe|no|after|before|once|when|unless|until)\b/.test(text) && o.re.test(text) &&
     /^(?:confront|take|bring|hand|give|deliver|send|alert|broadcast|burn|seal|destroy|read|present|petition|file|submit|report|challenge|duel|face|talk|speak|win|cook|serve|calm|bind|soothe|open|break|shatter|accept|expose|refuse|reject|join|step|remain|return|choose)\b/.test(text));
  });
  if (explicitEnding && !clue) {
    if (explicitEnding.at && state.location !== explicitEnding.at) return say('You can do that at **' + place(world, explicitEnding.at) + '**.');
    state.ending = {id: explicitEnding.id, title: explicitEnding.title};
    const callback=towerEnding(world,state,explicitEnding.id) || neonEnding(world,state,explicitEnding.id) || afterfallEnding(world,state,explicitEnding.id) || villainessEnding(world,state,explicitEnding.id) || orionEnding(world,state,explicitEnding.id);
    const ending=explicitEnding.text+(callback?'\n\n'+callback:'');
    state.quests[0] = {...state.quests[0], status: 'completed', description: ending};
    return act('**' + explicitEnding.title + '**\n\n' + ending);
  }
  const witness = clue && sourceFor(world, clue);
  if (action === 'travel' || goingBack) {
    const dest = goingBack ? prior : destination(world,text.replace(travelStart,''));
    if (!dest && goingBack) return say(noPrior+' Say “Show me the map” to see where you can go.');
    if (dest === state.location) return say('You’re already at **'+hereName+'**.');
    if (!dest) return say('Reachable places: ' + Object.values(world.locations).map(l => l.name).join(', ') + '.');
    if (['t','n','a','v','s'].includes(world.id) && world.authored) delete state.conversation;
    if (world.custom && state.conversation?.person !== world.npcs.ally.name) delete state.conversation;
    state.previousLocation = state.location;
    state.location = dest;
    return move('You arrive at **' + place(world, dest) + '**. ' + description(dest,true));
  }
  if (!clue) return say('You have the evidence. Choose how to end the story:\n\n' + choices());
  if (type === 'dialogue' && npc && adventureNpcLocation(world, state, npc) !== state.location) {
    return say(npc.name + ' is at ' + place(world, adventureNpcLocation(world, state, npc)) + '.');
  }
  const askedWitness = Boolean(witness && type === 'dialogue' && npc?.id === witness.id &&
    address && /^(?:ask|question|talk to|speak to)$/.test(address.verb) &&
    (plain(text)===plain(clue.prompt) || clue.tags.some(tag=>has(address.topic,tag)) ||
      world.id==='t' && address.verb==='question' && !address.topic));
  if (world.id==='t' && type==='dialogue' && address && !npc &&
      /^(?:ask|question|talk to|speak to)$/.test(address.verb))
    return say('Who are you asking? Name Warden Iri or Recruit Kade.');
  const investigated = !witness && (action === 'investigate' || plain(clue.prompt) === plain(text)) &&
    clueTarget(text,clue,world.custom);
  if ((investigated || askedWitness) && conditionalInvestigation.test(text))
    return say('You haven’t followed that lead yet. Give the action on its own when you’re ready.');
  if (world.id==='t' && askedWitness && text.includes('?')) {
    if (state.location!==clue.at) return say('Iri is in the Tower Lobby.');
    return say('If you want Iri to explain the marks, say “Ask Iri about the marks”. Nothing was asked just now.');
  }
  if (askedWitness || investigated) {
    if (state.location !== clue.at) return say('You need to follow that lead at **' + place(world, clue.at) + '**.');
    state.clues.push(clue.text);
    if (world.custom && askedWitness) focusCharacter(state,witness.name);
    if (world.authored) {
      state.discovered.push(clue.id);
      state.inventory.push({name: clue.title, qty: 1});
      if (askedWitness) {
        if (world.id==='t') focusCharacter(state,witness.name);
        const rel = state.relationships.find(r => r.name === witness.name);
        if (rel) rel.trust += 1;
        state.npcKnowledge[witness.name] = [...(state.npcKnowledge[witness.name] ?? []), clue.id];
      }
    }
    state.stats.xp += clue.xp;
    state.quests[0].description = clue.next;
    const topic = witness?.topics.find(t => t.gives === clue.id);
    return move((askedWitness ? topic.text + '\n\n' : '') + '**' + clue.title + '**\n\n' + clue.text + '\n\n' + clue.next);
  }
  if (type === 'dialogue' && npc) {
    if (world.custom || world.id==='t' && world.authored) focusCharacter(state,npc.name);
    return say(npc.idle[known(state) % npc.idle.length]);
  }
  if (type === 'dialogue') {
    const here = namesHere(world, state).filter(n => n.id !== 'vil');
    if (here.length === 1) return say(here[0].idle[known(state) % here[0].idle.length]);
  }
  if (action === 'investigate') {
    return say('That search hasn’t uncovered a clue. ' + (state.location===clue.at ?
      'The lead here is: “'+clue.prompt+'”.' : 'Your current lead is at **'+place(world,clue.at)+'**.'));
  }
  if (action === 'rest') return say('You pause to catch your breath. The lead is still open.\n\n' + choices());
  if (action === 'train') return say('There is no time to train. The lead is still open.\n\n' + choices());
  const here = world.locations[state.location];
  return say('That doesn’t move the case forward, but you take in the moment. ' + here.ambient[state.turn % here.ambient.length] + '\n\nTry one of these:\n' + choices());
}
