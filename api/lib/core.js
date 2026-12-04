import {randomInt} from 'node:crypto';

const keeper = 'Wen Ruo';
const contacts = {
  h: {intro: 'Lin oversees your spirit-root examination. He dislikes pronouncing a verdict in front of a crowd.', approach: 'Lin sweeps the fallen grit into his sleeve before he answers.', greeting: '“Good. Someone in this plaza knows how to lower their voice.”'},
  t: {intro: 'Ara guides new arrivals and keeps count of everyone who makes it back through the gate.', approach: 'Ara makes a tiny tally on the back of her glove.', greeting: '“One more name. Try not to make me cross it out.”'},
  n: {intro: 'Vale runs the night desk and remembers more than he writes in the guest log.', approach: 'Vale puts the guest ledger away without taking his eyes off you.', greeting: '“If this is about the service bell, keep your voice down.”'},
  v: {intro: 'Ilya witnessed the signing. Her reputation depends on knowing which version of the contract is real.', approach: 'Ilya squares the edge of her blotter before looking up.', greeting: '“In this court, even a greeting can become part of the record.”'},
  a: {intro: 'Noor commands the shelter watch and refuses to open the gate on a voice alone.', approach: 'Noor raises one finger until the radio falls silent.', greeting: '“I can hear you. So can whatever is outside.”'},
  s: {intro: 'Sato maintains the Horizon relay. She trusts a repeatable reading more than anyone’s first impression.', approach: 'Sato sets a chipped mug on a stack of test readouts.', greeting: '“Tell me what you saw, not what you think the machine meant.”'},
};

const scenes = {
  h: {
    npc: 'Examiner Lin', site: 'Sect Archive', faction: 'Azure Sect', threat: 'training effigy',
    evidence: ['The testing pillar absorbs your Qi and a star-shaped fracture appears. Examiner Lin stops the test and brings out a spirit-jade prism.',
      'The prism also absorbs light. Dark-silver motes trace the same star shape. Lin points you to folio seven in the Sect Archive.',
      'Folio seven names the Hollow Star root. It absorbs ambient Qi, which explains both tests. Its last bearer guarded a sealed chamber beneath the plaza.'],
    truth: 'Hollow Star root. Azure Sect quartermaster Ren plans the murder beneath the plaza to open the sealed chamber.',
    reply: '“The pillar should show an element,” Lin says. “A blank stone usually means no root. A stone that draws in light is something else. Let me watch the prism.”',
  },
  t: {
    npc: 'Guide Ara', site: 'Gate Control', faction: 'Tower Guides', threat: 'gate sentinel',
    evidence: ['Your badge lists ninety-nine entries with the same timestamp.', 'The gate reader matches that timestamp to a reset command.', 'The control ledger names the sentinel as the reset operator.'],
    truth: 'The gate sentinel resets each clearance attempt when the lobby timer reaches zero.',
    reply: '“The badge and the gate reader use different clocks. Compare the timestamps before entering.”',
  },
  n: {
    npc: 'Concierge Vale', site: 'Maintenance Bay', faction: 'Neon Ward Security', threat: 'security drone',
    evidence: ['A fresh coolant smear leads from the body to the air-return grille.', 'The grille opens onto a service lift absent from the security footage.', 'The lift logs a maintenance badge at the time of death. The badge is registered to the tower engineer.'],
    truth: 'The tower engineer entered the locked room via the service lift.',
    reply: '“I heard the service bell after midnight. It rings when someone uses the old maintenance lift.”',
  },
  v: {
    npc: 'Notary Ilya', site: 'Hall of Records', faction: 'Imperial Court', threat: 'practice automaton',
    evidence: ['The engagement contract bears a seal pressed into still-warm wax over an older impression.', 'The older impression matches the court registry seal, whose ledger records a substituted clause.', 'The original clause binds the regent’s estate to your house. The substitute reverses that obligation.'],
    truth: 'The regent swapped the contract to gain control of your house at trial.',
    reply: '“I witnessed the original signing. The filed copy has a seal I never used. Compare it with the court ledger.”',
  },
  a: {
    npc: 'Warden Noor', site: 'Radio Room', faction: 'Shelter Watch', threat: 'mimic',
    evidence: ['The voice outside repeats the same three words at exactly the same interval.', 'A speaker wire runs from the outer gate to a radio patched into the evacuation channel.', 'The archive recording matches the voice. Something outside is using the radio to lure the watch away from the gate.'],
    truth: 'The mimic replays evacuation traffic to draw the watch out of the shelter.',
    reply: '“Keep the gate shut. Listen for the click between repetitions, then trace the speaker wire.”',
  },
  s: {
    npc: 'Engineer Sato', site: 'Communications Bay', faction: 'Horizon Crew', threat: 'malfunctioning repair drone',
    evidence: ['The signal includes the Horizon’s checksum, but its clock is forty-two years ahead.', 'A secondary carrier ties the transmission to a phase fault in the relay clock.', 'The return-path log shows the signal echoed from a future Horizon distress broadcast.'],
    truth: 'The communications relay is echoing a real distress call from Horizon’s future.',
    reply: '“The checksum matches our transmitter. Compare the clock drift with the secondary carrier before you answer.”',
  },
};

export function newCampaign(world, now = new Date().toISOString()) {
  const scene = scenes[world.id];
  return {
    state: {
      turn: 0, location: world.setting,
      stats: {hp: 100, hpMax: 100, energy: 100, energyMax: 100, qi: world.id === 'h' ? 80 : 20, qiMax: 100, xp: 0, gold: 50, reputation: 0},
      progression: {realm: world.id === 'h' ? 'Body Tempering — Stage 1' : 'Level 1', level: 1, stage: 1},
      inventory: [], relationships: [{name: scene.npc, trust: 0}], factions: [{name: scene.faction, standing: 0}],
      quests: [{title: 'Opening thread', description: world.premise, status: 'active'}],
      npcKnowledge: {[scene.npc]: []}, timeline: [], memory: [], clues: [],
    },
    hidden: {truth: scene.truth, evidence: scene.evidence},
    turns: [{who: 'gm', text: world.premise + '\n\nDescribe what you try, or ask for advice.'}],
    createdAt: now,
  };
}

const chamber = 'Sealed Chamber';
const followupTitle = 'The chamber beneath the plaza';
const followup = state => state.quests.find(q => q.title === followupTitle);
function unlockChamber(world, state) {
  if (world.id === 'h' && state.clues.length >= 3 && !followup(state)) {
    state.quests.push({title: followupTitle, status: 'active',
      description: 'Return to the Testing Plaza, enter the Sealed Chamber, and inspect its seal.'});
  }
}

export function suggestions(world, state) {
  const scene = scenes[world.id];
  const choices = [];
  if (world.id === 'h' && state.clues.length >= 3) {
    const quest = followup(state);
    if (quest?.status === 'completed') return [state.location === world.setting ? 'Ask Examiner Lin about the evidence' : 'Go to ' + world.setting, 'Cultivate', 'Rest'];
    if (state.clues.length >= 4) return [state.location === world.setting ? 'Tell Examiner Lin about the murder plan' : 'Go to ' + world.setting,
      state.location === scene.site ? 'Warn Wen Ruo about the signed order' : 'Go to ' + scene.site, 'Show my quests'];
    return [state.location === chamber ? 'Inspect the chamber seal' : state.location === world.setting ? 'Enter the Sealed Chamber' : 'Go to ' + world.setting, 'Show my quests', 'Cultivate'];
  }
  if (world.id === 'h' && state.conversation?.offer === 'prism' && state.clues.length === 1) return ['Inspect the prism', 'Ask Examiner Lin why the test matters', 'Show me my stats'];
  if (state.clues.length === 2 && state.location !== scene.site) choices.push('Go to ' + scene.site);
  else if (state.clues.length < 3) choices.push(world.id === 'h' ? (state.clues.length === 2 ? 'Read folio seven' : 'Investigate my spirit roots') : 'Inspect the evidence');
  choices.push(state.location === world.setting ? 'Ask ' + scene.npc + ' about the evidence' : 'Go to ' + world.setting);
  if (world.id === 'h' && state.location === scene.site) choices.push('Ask Wen Ruo about folio seven');
  choices.push(world.id === 'h' && state.stats.energy >= 4 ? 'Cultivate' : 'Rest');
  return choices;
}

function statReport(state, text) {
  if (/\binventory\b/.test(text)) return state.inventory.map(item => item.name + ' ×' + item.qty).join('\n') || 'Your inventory is empty.';
  if (/\b(?:quests?|objectives?)\b/.test(text)) return state.quests.map(q => q.title + ' (' + q.status + ') — ' + q.description).join('\n');
  const {stats: a, progression, location} = state;
  return `**Your current stats**
• HP: ${a.hp}/${a.hpMax}
• Energy: ${a.energy}/${a.energyMax}
• Qi: ${a.qi}/${a.qiMax}
• XP: ${a.xp}
• Gold: ${a.gold}
• Reputation: ${a.reputation}
• Realm/Level: ${progression.realm}
• Location: ${location}`;
}

export function resolve(world, session, intent) {
  const {state, hidden} = session;
  let {text, type, action} = intent;
  const scene = scenes[world.id];
  const {stats: a, progression: p, clues} = state;
  const recentConversation = session.turns.slice(-8).map(t => t.text.toLowerCase()).join(' ');
  const atArchive = world.id === 'h' && state.location === scene.site;
  const namedKeeper = /\b(?:wen(?: ruo)?|records? keeper|archivist)\b/.test(text);
  const primary = contacts[world.id];
  const npcNamed = value => scene.npc.toLowerCase().split(' ').some(name => new RegExp('\\b' + name + '\\b').test(value));
  const pronoun = /\b(?:him|her|them)\b/.test(text);
  const keeperTarget = world.id === 'h' && (namedKeeper || (pronoun && state.conversation?.person === keeper && !npcNamed(text)));
  if (type === 'dialogue' && pronoun && !keeperTarget && (npcNamed(recentConversation) || state.conversation?.person === scene.npc)) text += ' ' + scene.npc.toLowerCase();
  // Resolve short replies only against a concrete offer made by the GM.
  const pending = state.conversation?.offer;
  if (type === 'unclear' && /^(?:yes|yes please|okay|ok|do it|go ahead|sure)[.! ]*$/.test(text) && pending === 'prism') {
    type = 'action'; action = 'investigate'; text = 'inspect the prism';
  }
  const choices = () => suggestions(world, state).map(x => '• ' + x).join('\n');
  unlockChamber(world, state);
  const objective = () => state.quests.find(q => q.status === 'active')?.description || 'The available investigation is complete. You can train, rest, or explore another world.';
  const say = narration => ({narration, resolved: false});
  const act = (narration, check) => ({narration, resolved: true, check});

  if (type === 'stats') return say(statReport(state, text));
  if (type === 'advice') return say('**Choices you can act on**\n\n' + choices());
  if (type === 'meta') return say('**GM guidance**\n\n' + objective() + '\n\nFor the next scene, try: ' + suggestions(world, state)[0] + '.');
  if (type === 'help') return say(`You're at **${state.location}**. ${objective()}\n\nOne step you can take now: ${suggestions(world, state)[0]}.`);
  if (type === 'unclear') return say('What would you like to try or ask? If you have a specific action in mind, name what you want to affect.\n\n' + choices());
  if (type === 'question') {
    if (/^(?:who (?:is )?(?:here|around|nearby)|who (?:else )?can i (?:talk|speak) to|who can i speak to)\b/.test(text)) {
      return say(atArchive ? 'Wen Ruo, the records keeper, is at the desk.' : state.location === world.setting ? scene.npc + ' is here. ' + primary.intro : 'No one is here to speak with.');
    }
    if (world.id === 'h' && namedKeeper && /^(?:who|where)\b/.test(text)) {
      if (clues.length < 2) return say('You have not met a records keeper yet. Lin is here at the examination.');
      return say('Wen Ruo keeps the Sect Archive. He treats every borrowed folio as a debt someone has to repay.');
    }
    if (/\b(?:what (?:clues|evidence) (?:do i have|have i found)|show (?:me )?(?:my )?(?:clues|evidence)|what (?:do we know|have we learned)|clue log)\b/.test(text)) {
      return say(clues.length ? '**Evidence you have found**\n\n' + clues.map((clue, i) => (i + 1) + '. ' + clue).join('\n') : 'You have not collected any evidence yet.');
    }
    if (world.id === 'h' && /\b(?:spirit roots?|my roots?|root type)\b/.test(text)) {
      state.conversation = {...state.conversation, person: scene.npc};
      return say(clues.length >= 3 ? 'Your spirit root is the **Hollow Star root**. Folio seven confirms it absorbs ambient Qi, which explains the dark pillar and prism.' : clues.length >= 2 ? 'Your root absorbs light and Qi, but its name is not confirmed yet. Lin found a matching description in folio seven at the Sect Archive. Read that entry to identify it.' : clues.length === 1 ? 'Your root is unusual, but the first test cannot identify it. The pillar absorbed your Qi instead of showing an element. Lin is beside you with a spirit-jade prism for a second test. You can ask him about it or inspect the prism.' : 'Your spirit root has not been identified yet. The pillar went dark during the examination. Start by inspecting it with Examiner Lin.');
    }
    if (/^who\b/.test(text) && npcNamed(text)) {
      state.conversation = {...state.conversation, person: scene.npc};
      return say(scene.npc + ' is at ' + world.setting + '. ' + primary.intro);
    }
    if (/\b(?:why|explain|mean|meaning)\b/.test(text) && /\b(?:that|this|it|pillar|prism|root|dark|light)\b/.test(text)) {
      if (world.id === 'h') return say(clues.length >= 3 ? 'The Hollow Star root absorbs ambient Qi. That explains why both the pillar and prism went dark. Folio seven links its last bearer to the chamber beneath the plaza.' : clues.length >= 2 ? 'Both the pillar and prism absorbed light around your Qi. That is evidence of an unusual root, not proof that you have no root. Folio seven in the Sect Archive is the next source to check.' : 'The examination has not established what your root is yet. Inspect the pillar and let Lin compare it with the prism.');
      return say(clues.at(-1) || objective());
    }
    if (/\b(?:where|find)\b/.test(text) && npcNamed(text)) return say(scene.npc + ' is at ' + world.setting + '.');
    if (/\b(?:where am i|current location)\b/.test(text)) return say('You are at **' + state.location + '**.');
    if (/\b(?:cultivat|meditat|train)/.test(text)) return say(world.id === 'h' ? 'Cultivating costs 4 energy and grants 8 Qi and 1 XP. When Qi is full and you have the required XP, you advance a stage.' : 'Training costs 4 energy and grants 1 XP.');
    if (/\b(?:clues?|evidence|roots?|pillar|happened)\b/.test(text)) return say(clues.at(-1) || objective());
    return say('I do not have an established answer to that yet. What you know so far: ' + (clues.at(-1) || objective()) + '\n\nYou can ask about ' + scene.npc + ', your evidence, your location, or training.');
  }
  if (type === 'dialogue') {
    if (keeperTarget) {
      if (clues.length < 2) return say('You have not met a records keeper yet. Lin is here at the examination.');
      if (!atArchive) return say('Wen Ruo is at the Sect Archive.');
      state.conversation = {...state.conversation, person: keeper};
      const notes = state.npcKnowledge[keeper] ?? [];
      if (/\b(?:warn|danger|protect|murder|order|ren)\b/.test(text)) {
        if (clues.length < 4) return say('Wen Ruo keeps his finger on the line he was reading. “I hear you. But tell me first what you actually found.”');
        if (notes.includes('warned')) return say('Wen Ruo slips the key from his desk into a pocket. “I remember. The night shift can find me at the guard post.”');
        state.npcKnowledge[keeper] = [...notes, 'warned'];
        return act('Wen Ruo reads the order twice. Then he locks the ledger and pockets the key. “For what it’s worth, I believe you. I’ll take the night register to the guard post. Bring that paper to Lin yourself.”');
      }
      if (/\b(?:folio|ledger|roots?|read|archive|it|that)\b/.test(text)) {
        return say(clues.length >= 3
          ? 'Wen Ruo closes folio seven. “Yes, it says Hollow Star. I can tell you what a book says. I can’t tell you who you owe for being born with it.”'
          : 'Wen Ruo holds out two fingers. “Folio seven. Two hands when you turn the pages. That book is older than everyone who has ever told me to hurry.”');
      }
      return say('Wen Ruo finishes the line in his register. “I keep the archive. If you want gossip, try someone who doesn’t make people sign for it.”');
    }
    const approaching = /^(?:go|walk|head|approach|follow)\b/.test(text);
    if (state.location !== world.setting) {
      if (approaching && npcNamed(text)) state.location = world.setting;
      else return say(scene.npc + ' is back at ' + world.setting + '. You can go there and speak to them.');
    }
    const target = scene.npc.toLowerCase().split(' ');
    if (!target.some(part => new RegExp('\\b' + part + '\\b').test(text)) && !/^(say|reply)\s+["']/.test(text)) {
      return say('Who would you like to speak to? ' + scene.npc + ' is here.');
    }
    state.conversation = {...state.conversation, person: scene.npc};
    if (world.id === 'h' && /\b(?:afraid|frightened|scared|nervous|trust|keep.*secret|between us|thank)\b/.test(text)) {
      const notes = state.npcKnowledge[scene.npc];
      if (!notes.includes('trusted') && clues.length < 4) {
        notes.push('trusted');
        state.relationships[0].trust = Math.min(5, state.relationships[0].trust + 1);
        return act('Lin sets the prism down. “My own examiner made me repeat my test in front of thirty people. I still remember every laugh. We can do yours in private. You decide when.”');
      }
      return say('Lin shifts so the line cannot see your face. “I heard you the first time. I won’t announce anything you haven’t agreed to.”');
    }
    if (/^(?:greet|hello|wave|introduce)\b/.test(text)) return say(primary.approach + ' ' + primary.greeting);
    if (world.id === 'h' && clues.length === 1 && /\b(?:it|that|roots?|prism|test|evidence)\b/.test(text)) {
      state.conversation.offer = 'prism';
      return act('You step beside Lin and point to the dark pillar. He cups the prism in his palm so the disciples in line cannot see it. “They’re waiting to hear me call you rootless. I’d rather make them wait than make that mistake. Just a thread of Qi, if you’re willing.” He waits for your agreement. You can say “yes”, inspect the prism yourself, or ask another question.');
    }
    if (world.id === 'h' && followup(state)?.status === 'completed') return say('Lin confirms the chamber remains guarded and Ren is in custody. This chapter is complete; you can continue training or choose another world.');
    if (/\b(?:worried|afraid|concern|dark|why)\b/.test(text) && world.id === 'h' && clues.length < 4) {
      state.relationships[0].trust = Math.min(5, state.relationships[0].trust + 1);
      return act(clues.length >= 3 ? 'Lin lowers his voice. “Your root is real. What worries me now is the chamber mentioned in that folio. Look for signs that someone has disturbed its seal.”' : 'Lin turns the prism in his hand. “I am concerned because the pillar should reveal an element, not swallow the light. I will not declare your roots empty on one strange result. Compare the tests, then check the archive.”');
    }
    state.npcKnowledge[scene.npc] = [...new Set([...state.npcKnowledge[scene.npc], ...clues.map((_, index) => index + 1)])];
    state.relationships[0].trust = Math.min(5, state.relationships[0].trust + 1);
    if (world.id === 'h' && clues.length >= 4 && /\b(?:murder|order|ren|report|warn|evidence|proof|signed|tell.*(?:it|that)|show.*(?:it|that))\b/.test(text)) {
      const quest = followup(state);
      quest.status = 'completed';
      quest.description = 'You brought Ren’s signed order to Lin. The sect secured the chamber and detained Ren before the planned murder.';
      a.xp += 3;
      a.reputation += 2;
      state.factions[0].standing += 2;
      const warning = state.npcKnowledge[keeper]?.includes('warned') ? ' At the guard post, Wen Ruo is already waiting with the night register. “I told you I would bring it.”' : '';
      return act('Lin compares the signed order with the sect register, then sends two guards to detain quartermaster Ren and secure the chamber. The murder planned for three days from now has been prevented. You gain 3 XP and 2 reputation. This chapter is complete.' + warning);
    }
    if (world.id === 'h' && clues.length >= 4) return say('Lin catches sight of the folded paper in your hand. “Is there something you want me to see?”');
    if (world.id === 'h' && clues.length >= 3) return act('“Folio seven explains your root,” Lin says. “The chamber entrance is beneath the Testing Plaza. Examine its seal, and bring me any evidence of tampering.”');
    return act(primary.approach + ' ' + (clues.length >= 2 ? scene.reply + ' The next lead is at **' + scene.site + '**.' : scene.reply));
  }
  if (action === 'investigate') {
    if (world.id === 'h' && /\b(?:chamber|seal|order)\b/.test(text)) {
      if (clues.length < 3) return say('You have not found a lead to that chamber yet. Follow the pillar and prism evidence first.');
      if (state.location !== chamber) return say('Enter the Sealed Chamber from the Testing Plaza to examine it.');
      if (clues.length >= 4) return say('You already recorded the signed order. Bring it to Examiner Lin at the Testing Plaza.');
      const clue = 'Behind the chamber seal, you find a signed supply order from quartermaster Ren. It schedules a guard’s death in three days and delivery of the stolen seal key. The matching sect stamp identifies the author.';
      clues.push(clue);
      state.inventory.push({name: 'Ren’s signed order', qty: 1});
      followup(state).description = 'Bring Ren’s signed order to Examiner Lin at the Testing Plaza so the sect can prevent the murder.';
      return act(clue);
    }
    const scope = {
      h: /\b(?:roots?|pillar|prism|archive|folio|evidence|clues?|area|plaza|stone|anomaly|test)\b/,
      t: /\b(?:badge|gate|reader|ledger|evidence|clues?|area|lobby)\b/,
      n: /\b(?:grille|lift|body|scene|evidence|clues?|area|coolant|camera|log)\b/,
      v: /\b(?:contract|seal|clause|ledger|records|evidence|clues?|area|desk)\b/,
      a: /\b(?:voice|speaker|wire|gate|radio|evidence|clues?|area|supplies|exits?)\b/,
      s: /\b(?:signal|relay|clock|carrier|log|evidence|clues?|area|call)\b/,
    };
    if (!scope[world.id].test(text)) return say('Which part of the scene are you investigating?\n\n' + choices());
    if (clues.length >= 3) return say('You review the evidence already collected. ' + clues.at(-1));
    if (clues.length === 2 && state.location !== scene.site) return say('You need access to **' + scene.site + '** to follow that lead.');
    const clue = hidden.evidence[clues.length];
    if (state.conversation) delete state.conversation.offer;
    clues.push(clue);
    state.npcKnowledge[scene.npc] = [...new Set([...state.npcKnowledge[scene.npc], ...clues.slice(0, 2).map((_, index) => index + 1)])];
    state.quests[0].description = clue;
    if (clues.length === 3) {
      state.quests[0].status = 'completed';
      state.inventory.push({name: 'Investigation notes', qty: 1});
      state.factions[0].standing++;
      a.reputation++;
      unlockChamber(world, state);
    }
    return act(clue);
  }
  if (action === 'train') {
    if (a.energy < 4) return say('You need 4 energy to train. Rest first.');
    a.energy -= 4;
    a.xp++;
    if (world.id !== 'h') {
      p.level = 1 + Math.floor(a.xp / 5);
      p.stage = p.level;
      p.realm = 'Level ' + p.level;
      return act(`You rehearse a steady stance and work through a controlled drill. You gain 1 XP and have ${a.energy} energy left.`);
    }
    a.qi = Math.min(a.qiMax, a.qi + 8);
    if (p.level < 9 && a.qi === a.qiMax && a.xp >= p.level * 3) {
      p.level++;
      p.stage = (p.level - 1) % 3 + 1;
      const realm = ['Body Tempering', 'Qi Condensation', 'Foundation Establishment'][Math.min(2, Math.floor((p.level - 1) / 3))];
      p.realm = realm + ' — Stage ' + p.stage;
      a.qi = 0;
      a.hpMax += 5;
      a.hp = Math.min(a.hpMax, a.hp + 5);
      return act(`Qi completes a full circuit and settles into a wider meridian. You advance to **${p.realm}** and gain 5 maximum HP.`);
    }
    return act(`You guide Qi through a full circuit and stop before your breathing falters. You have **${a.qi}/${a.qiMax} Qi**, **${a.xp} XP**, and **${a.energy} energy**.`);
  }
  if (action === 'rest') {
    a.energy = Math.min(a.energyMax, a.energy + 24);
    a.hp = Math.min(a.hpMax, a.hp + 8);
    return act(`You sit in a sheltered corner and catch your breath. HP is ${a.hp}/${a.hpMax} and energy is ${a.energy}/${a.energyMax}.`);
  }
  if (action === 'travel') {
    const places = [world.setting, scene.site];
    if (world.id === 'h' && clues.length >= 3) places.push(chamber);
    const target = places.find(place => text.includes(place.toLowerCase())) ||
      (world.id === 'h' && /\b(?:testing plaza|plaza)\b/.test(text) ? world.setting : undefined);
    if (target === chamber && state.location !== world.setting && state.location !== chamber) return say('The chamber entrance is beneath the Testing Plaza. Return to the plaza first.');
    if (!target || target === state.location) return say(`You are at ${state.location}. Reachable places: ${places.join(', ')}.`);
    state.location = target;
    return act('You arrive at **' + target + '**. ' + (target === chamber ? 'The old stone seal has fresh tool marks. Inspect it for evidence.' : target === scene.site ? 'You can inspect the evidence here.' : scene.npc + ' is waiting.'));
  }
  if (action === 'fight' && text.includes(scene.threat)) {
    if (a.hp === 0 || a.energy < 4) return say('You need to recover before fighting.');
    const total = randomInt(1, 21), dc = 12;
    a.energy -= 4;
    if (total >= dc) {
      a.xp += 2;
      return act(`You read the ${scene.threat}'s opening and land a clean hit. You gain 2 XP.`, {total, dc});
    }
    a.hp = Math.max(0, a.hp - 6);
    return act(`The ${scene.threat} catches you off balance. You lose 6 HP.`, {total, dc});
  }
  return say(`Which target do you mean? You can challenge the ${scene.threat}, or choose another action.\n\n` + choices());
}
