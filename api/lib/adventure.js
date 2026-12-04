const known = state => state.clues.length;
const nextClue = (world, state) => Object.values(world.clues)[known(state)];
const namesHere = (world, state) => Object.values(world.npcs).filter(n => n.loc === state.location);
const place = (world, id) => world.locations[id].name;
const say = narration => ({narration, resolved: false});
const act = narration => ({narration, resolved: true});
const plain = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const has = (text, value) => Boolean(plain(value)) && (' ' + plain(text) + ' ').includes(' ' + plain(value) + ' ');

export function startAdventure(world) {
  return {
    state: {turn: 0, location: world.start, clues: [], timeline: [], memory: [],
      stats: {hp: 100, hpMax: 100, energy: 100, energyMax: 100, qi: 20, qiMax: 100, xp: 0, gold: 50, reputation: 0},
      progression: {realm: 'Investigator', level: 1, stage: 1},
      quests: [{title: 'The opening mystery', description: world.premise, status: 'active'}],
      inventory: world.startInventory.map(i => ({name: i.name, qty: i.qty})),
      relationships: Object.values(world.npcs).filter(n => n.id !== 'vil').map(n => ({name: n.name, trust: 0})),
      npcKnowledge: {}, factions: []},
    hidden: {truth: world.truth.reveal},
    turns: [{who: 'gm', text: world.premise + '\n\n' + world.locations[world.start].desc}],
    createdAt: new Date().toISOString(),
  };
}

export function adventureOptions(world, state) {
  if (state.ending) return ['Show my clues', 'Show my stats'];
  const clue = nextClue(world, state);
  if (!clue) return world.finale.options.map(o => o.message);
  const choices = [state.location === clue.at ? clue.prompt : 'Go to ' + place(world, clue.at)];
  const npc = namesHere(world, state).find(n => n.id !== 'vil');
  if (npc && !choices[0].includes(npc.name)) choices.push('Greet ' + npc.name);
  choices.push('Show my clues');
  return choices;
}

export function resolveAdventure(world, session, intent) {
  const {state} = session;
  const {type, text, action} = intent;
  const clue = nextClue(world, state);
  const choices = () => adventureOptions(world, state).map(s => '• ' + s).join('\n');
  if (type === 'stats') {
    if (/\binventory\b/.test(text)) return say(state.inventory.map(i => i.name + ' ×' + i.qty).join('\n') || 'Your inventory is empty.');
    if (/\b(?:quest|quests|objective|objectives)\b/.test(text)) return say(state.quests[0].description);
    return say('**Your current stats**\nHP: ' + state.stats.hp + '/100\nEnergy: ' + state.stats.energy + '/100\nXP: ' + state.stats.xp + '\nLocation: ' + place(world, state.location));
  }
  const evidence = () => state.clues.length ? '**Evidence you have found**\n\n' + state.clues.join('\n\n') : 'You have not collected evidence yet.';
  if (type === 'question' && /\b(?:my )?(?:goal|objective|quest|mission)\b/.test(text)) return say(state.quests[0].description + '\n\n' + choices());
  if (type === 'question') {
    if (/\b(?:who is here|who is nearby|who can i (?:talk|speak) to)\b/.test(text)) return say(namesHere(world, state).map(n => n.name + ', ' + n.role).join('\n') || 'No one is nearby.');
    if (/\b(?:where am i|current location)\b/.test(text)) return say(world.locations[state.location].desc);
    if (/\b(?:clues?|evidence|what do we know|what happened)\b/.test(text)) return say(evidence());
    return say(state.ending ? 'This adventure ended: **' + state.ending.title + '**.' : 'You are at ' + place(world, state.location) + '. Here’s what you can try:\n\n' + choices());
  }
  if (/^(?:look|look around|observe|survey|what do i see|describe(?: the)? (?:room|place|scene|area))\b/.test(text) && !/\blook (?:at|for|into|through)\b/.test(text)) {
    const here = world.locations[state.location];
    const who = namesHere(world, state).map(n => n.name).join(', ');
    return say(here.desc + ' ' + here.ambient[state.turn % here.ambient.length] + (who ? '\n\nHere: ' + who + '.' : ''));
  }
  if (['meta', 'advice', 'help'].includes(type)) return say(state.quests[0].description + '\n\n' + choices());
  if (state.ending) return say('**' + state.ending.title + '** is already recorded. You can review your clues or start another adventure from Worlds.');
  const explicitEnding = world.finale.options.find(o => plain(text) === plain(o.message) ||
    (!/\b(?:not|never|if|maybe|no)\b/.test(text) && o.re.test(text) &&
     !['question', 'advice', 'help', 'meta', 'stats'].includes(type) &&
     /^(?:confront|take|bring|hand|give|deliver|alert|broadcast|burn|seal|destroy|read|present|petition|file|submit|report|challenge|duel|face|talk|speak|win|cook|serve|calm|bind|soothe|open|break|accept|expose|refuse|reject|join|step|remain|return|choose)\b/.test(text)));
  if (explicitEnding && !clue) {
    state.ending = {id: explicitEnding.id, title: explicitEnding.title};
    state.quests[0] = {...state.quests[0], status: 'completed', description: explicitEnding.text};
    return act('**' + explicitEnding.title + '**\n\n' + explicitEnding.text);
  }
  if (!clue) return say('You have the evidence. Choose how to end the story:\n\n' + choices());
  const witness = world.npcs.inf;
  const contacts = Object.values(world.npcs).filter(n => n.id !== 'vil').sort((a, b) => b.name.length - a.name.length);
  const npc = contacts.find(n => has(text, n.name)) ?? contacts.find(n => n.aliases.some(a => has(text, a)));
  if (action === 'travel') {
    const prefix = text.replace(/^(?:go|travel|walk|head|leave|enter|return)(?:\s+(?:to|into|the))*\s+/, '');
    const dest = Object.keys(world.locations).find(k => [world.locations[k].name, ...world.locations[k].aliases].some(a => plain(prefix) === plain(a)));
    if (!dest || dest === state.location) return say('Reachable places: ' + Object.values(world.locations).map(l => l.name).join(', ') + '.');
    state.location = dest;
    return act('You arrive at **' + place(world, dest) + '**. ' + world.locations[dest].desc);
  }
  if (type === 'dialogue' && npc && npc.loc !== state.location && !(npc.id === 'inf' && clue.id === 'x3' && clue.at === state.location)) {
    return say(npc.name + ' is at ' + place(world, npc.id === 'inf' && clue.id === 'x3' ? clue.at : npc.loc) + '.');
  }
  const witnessHere = clue.id === 'x3' && clue.at === state.location;
  const askedWitness = witnessHere && type === 'dialogue' && npc?.id === witness.id && (has(text, clue.prompt) || clue.tags.some(t => has(text, t)));
  const investigated = clue.id !== 'x3' && action === 'investigate' && clue.tags.some(t => has(text, t));
  if (askedWitness || investigated) {
    if (state.location !== clue.at) return say('You need to follow that lead at **' + place(world, clue.at) + '**.');
    state.clues.push(clue.text);
    state.stats.xp += clue.xp;
    state.quests[0].description = clue.next;
    return act((askedWitness ? witness.topics[0].text + '\n\n' : '') + '**' + clue.title + '**\n\n' + clue.text + '\n\n' + clue.next);
  }
  if (type === 'dialogue' && npc) return say(npc.idle[known(state) % npc.idle.length]);
  if (type === 'dialogue') {
    const here = namesHere(world, state).filter(n => n.id !== 'vil');
    if (here.length === 1) return say(here[0].idle[known(state) % here[0].idle.length]);
  }
  if (action === 'rest') return say('You pause to catch your breath. The lead is still open.\n\n' + choices());
  if (action === 'train') return say('There is no time to train. The lead is still open.\n\n' + choices());
  const here = world.locations[state.location];
  return say('That doesn’t move the case forward, but you take in the moment. ' + here.ambient[state.turn % here.ambient.length] + '\n\nTry one of these:\n' + choices());
}
