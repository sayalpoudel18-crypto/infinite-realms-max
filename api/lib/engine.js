import { clamp, txt, hash } from './util.js';
import { plain } from './text.js';
import { classify, kindOf } from './intent.js';
import { limits, rankLabel, levelOf, dayOf, findLoc, findNpc, MAX_RANK } from './state.js';

/**
 * Deterministic rules engine. The AI (if any) may only re-word the `scene` text returned here;
 * it never decides stat changes, clue discovery or mystery truth.
 */

const pick = (arr, seed) => arr[hash(seed, arr.length)];
const bold = s => `**${s}**`;
const nm = (world, id) => world.locations[id].name;

const npcsHere = (world, s) =>
  Object.values(world.npcs).filter(n => s.npcs[n.id].loc === s.loc && s.npcs[n.id].status !== 'dead');
const availableClues = (world, s) =>
  Object.values(world.clues).filter(c => !s.clues.includes(c.id) && c.requires.every(r => s.clues.includes(r)));
const truthUnlocked = (world, s) => world.truth.unlockedBy.every(c => s.clues.includes(c));
const topicFor = (s, npc) =>
  npc.topics.find(t => !(s.flags[`tp:${npc.id}:${t.id}`] && !t.repeat) && t.requires.every(c => s.clues.includes(c))) || null;

// ------------------------------------------------------------------ suggestions
export function suggest(world, s) {
  const out = [];
  const a = s.stats;
  const push = (label, message, why) => { if (!out.some(o => o.message === message)) out.push({ label: txt(label, 70), message, why }); };
  if (s.ending) {
    push('What did I learn?', 'What do I know?', 'Review everything you uncovered.');
    push('Show my stats', 'Show me my stats', 'See how your character ended up.');
    return out;
  }
  if (a.energy < 30) push('Rest and recover', 'Rest', `Your energy is low (${a.energy}/${a.energyMax}).`);
  if (s.flags.truth && world.finale) {
    for (const o of world.finale.options) push(o.label, o.message, 'You know the truth. This is how you can end the story.');
  }
  if (world.cultivation && a.qi >= a.qiMax && a.energy >= 20 && s.progression.rank < MAX_RANK) push('Attempt a breakthrough', 'Break through to the next stage', 'Your Qi is full, so you can try to advance.');
  const av = availableClues(world, s);
  for (const c of av.filter(c => c.at === s.loc).slice(0, 2)) push(c.prompt, c.prompt, 'There is something concrete to find here.');
  for (const n of npcsHere(world, s)) if (topicFor(s, n)) push(`Talk to ${n.name}`, `Talk to ${n.name}`, `${n.name} may have something to tell you.`);
  const lastNext = s.clues.length ? world.clues[s.clues[s.clues.length - 1]].next : '';
  for (const c of av.filter(c => c.at !== s.loc).slice(0, 1)) push(`Go to ${nm(world, c.at)}`, `Go to ${nm(world, c.at)}`, lastNext || 'Your next lead is there.');
  // Someone elsewhere has something to say (for example, a warning that changes the ending): lead the player there.
  for (const n of Object.values(world.npcs)) {
    const st = s.npcs[n.id];
    if (st.status !== 'dead' && st.loc !== s.loc && topicFor(s, n)) push(`Go to ${nm(world, st.loc)}`, `Go to ${nm(world, st.loc)}`, `${n.name} has something to hear or say.`);
  }
  if (world.cultivation && a.qi < a.qiMax && a.energy >= 10) push('Cultivate', 'Cultivate', 'Raises your Qi and XP; costs 4 energy.');
  else if (!world.cultivation && a.energy >= 10) push('Train your skills', 'Train', 'Earn a little XP; costs 5 energy.');
  push('Rest', 'Rest', 'Recover HP and energy.');
  if (out.length < 3) push('Show my stats', 'Show me my stats', 'Check your current state.');
  return out.slice(0, 4);
}

// ------------------------------------------------------------------ informational text
export function statsText(world, s) {
  const a = s.stats, p = s.progression;
  const lines = [
    `• HP: ${a.hp}/${a.hpMax}`, `• Energy: ${a.energy}/${a.energyMax}`,
    ...(world.cultivation ? [`• Qi: ${a.qi}/${a.qiMax}`] : []),
    `• XP: ${a.xp}`, `• Gold: ${a.gold}`, `• Reputation: ${a.reputation}`,
    `• ${world.cultivation ? 'Realm' : 'Level'}: ${p.realm}`,
    `• Location: ${s.location}`, `• Turn ${s.turn} · Day ${dayOf(s.turn)}`,
    `• Clues found: ${s.clues.length}/${Object.keys(world.clues).length}`,
  ];
  const tail = world.cultivation
    ? `\n\nA breakthrough needs full Qi (${a.qiMax}) and at least 20 energy.`
    : '';
  return `**Your current stats**\n\n${lines.join('\n')}${tail}\n\nNo time passed. Tell me what you want to try next.`;
}

function deadline(world, s) {
  if (!world.deadline) return '';
  const left = world.deadline.turn - s.turn;
  return left > 0
    ? `About ${left} more action${left === 1 ? '' : 's'} before ${world.deadline.text}.`
    : `The moment of ${world.deadline.text} has arrived or passed.`;
}

function objective(world, s) {
  if (s.flags.truth) return world.truth.next;
  const av = availableClues(world, s);
  const lastNext = s.clues.length ? world.clues[s.clues[s.clues.length - 1]].next : '';
  return lastNext || (av[0] ? 'Find out why this happened. Start by investigating what is right in front of you.' : world.stakes);
}

function knownList(world, s) {
  return s.clues.length ? s.clues.map(id => `• ${world.clues[id].title}`).join('\n') : '• Nothing concrete yet.';
}

function actionMenu(world, s) {
  const here = npcsHere(world, s).map(n => n.name);
  const elsewhere = Object.keys(world.locations).filter(id => id !== s.loc).map(id => nm(world, id));
  return [
    '• Investigate something specific (“inspect the pillar”) or just look around',
    here.length ? `• Talk to ${here.join(' or ')}` : '• Look for someone to talk to',
    `• Travel to ${elsewhere.join(', ')}`,
    world.cultivation ? '• Cultivate to raise Qi, or break through once Qi is full' : '• Train to earn XP',
    '• Rest to recover, or ask for advice, your stats, clues or inventory',
  ].join('\n');
}

export function helpText(world, s) {
  return [
    `**Where things stand**\nYou are at ${bold(s.location)} (Day ${dayOf(s.turn)}, turn ${s.turn}). ${world.stakes}`,
    `**Your objective:** ${objective(world, s)}`,
    `**What you know (${s.clues.length}/${Object.keys(world.clues).length} clues):**\n${knownList(world, s)}`,
    `**What you can do:**\n${actionMenu(world, s)}`,
    'You can type anything in plain words, or tap a suggestion. No time passed.',
  ].join('\n\n');
}

export function adviceText(world, s) {
  const o = suggest(world, s);
  return [
    '**Good options right now**',
    o.map((x, i) => `${i + 1}. ${bold(x.label)} — ${x.why}`).join('\n'),
    `**My recommendation:** ${o[0].label}.`,
    'Tap a suggestion or type anything else. No time passed.',
  ].join('\n\n');
}

function firstSentence(t) {
  const m = String(t).replace(/\*+/g, '').match(/^(.{20,220}?[.!?])(?:\s|$)/);
  return m ? m[1] : txt(String(t).replace(/\*+/g, ''), 200);
}

export function metaText(world, s) {
  const scenes = s.story.recentScenes.slice(-3).map(x => `• Turn ${x.turn}: ${firstSentence(x.summary)}`).join('\n');
  const o = suggest(world, s).slice(0, 3);
  return [
    '**GM direction**',
    `**Story so far:**\n${scenes || `• ${world.premise}`}`,
    `**What is at stake:** ${world.stakes} ${deadline(world, s)}`.trim(),
    `**Where the story wants to go next:**\n${o.map((x, i) => `${i + 1}. ${x.label} — ${x.why}`).join('\n')}`,
    'The mystery has a fixed answer. Your choices decide what you uncover and when, not what is true. No time passed.',
  ].join('\n\n');
}

function unclearText(world, s, it, message) {
  const o = suggest(world, s)[0];
  if (it.reason === 'negated') return `Understood — I won't do that, and no time passes. What would you like to do instead? For example: “${o.message}”.`;
  const shown = txt(message, 60).trim();
  const lead = it.reason === 'unrecognized'
    ? `I couldn't tell what your character does with “${shown}”.`
    : `I'm not sure what you meant by “${shown}”.`;
  return `${lead} I didn't take any action and no time passed. You can type naturally, for example “${o.message}”, “What should I do?” or “Show me my stats”.`;
}

function describeAction(world, s, kind) {
  const a = s.stats;
  switch (kind) {
    case 'cultivate':
      return world.cultivation
        ? `Cultivating costs 4 energy and gains about 6–12 Qi and 1 XP (Qi is ${a.qi}/${a.qiMax}). When Qi is full, you can attempt a breakthrough.`
        : 'Training costs 5 energy and earns 1 XP.';
    case 'breakthrough':
      return world.cultivation
        ? `A breakthrough needs full Qi (${a.qi}/${a.qiMax}) and at least 20 energy. It raises your stage, your Qi and HP caps, and gives XP.`
        : 'There is no cultivation realm here; your level rises with XP.';
    case 'rest': return 'Resting restores 24 energy and 8 HP, and time passes.';
    case 'investigate': {
      const here = availableClues(world, s).filter(c => c.at === s.loc).length;
      return here ? 'There is still something concrete to find here if you look closely.' : `You have found everything available at ${s.location} for now.`;
    }
    case 'travel': return `You could go to: ${Object.keys(world.locations).filter(id => id !== s.loc).map(id => nm(world, id)).join(', ')}.`;
    case 'attack': return 'Attacking someone would damage relationships and your reputation, and could hurt you if it fails.';
    case 'wait': return 'Waiting passes a little time and restores a few points of energy.';
    default: return 'That is a hypothetical, so I would resolve it as an improvised attempt if you actually do it.';
  }
}

function questionText(world, s, it, message) {
  const t = it.text;
  switch (it.topic) {
    case 'inventory':
      return s.inventory.length ? '**Inventory**\n\n' + s.inventory.map(i => `• ${i.name} ×${i.qty}`).join('\n') : 'Your inventory is empty right now.';
    case 'quests':
      return '**Current objectives**\n\n' + (s.quests.filter(q => q.status === 'active').map(q => `• ${q.title} — ${q.description}`).join('\n') || 'No formal quest; you can explore freely.') + `\n\n**Next lead:** ${objective(world, s)}`;
    case 'location': {
      const l = world.locations[s.loc];
      const here = npcsHere(world, s).map(n => n.name);
      return `You are at ${bold(l.name)}. ${l.desc}${here.length ? ` Present: ${here.join(', ')}.` : ' No one else is here.'}`;
    }
    case 'realm':
      return world.cultivation
        ? `You are ${bold(s.progression.realm)}, with ${s.stats.qi}/${s.stats.qiMax} Qi and ${s.stats.xp} XP.`
        : `You are ${bold(s.progression.realm)} with ${s.stats.xp} XP.`;
    case 'clues':
      return `**What you know (${s.clues.length}/${Object.keys(world.clues).length} clues)**\n\n${knownList(world, s)}${s.flags.truth ? `\n\n**The truth:** ${world.truth.reveal}` : ''}`;
    case 'npcs': {
      const here = npcsHere(world, s);
      return here.length ? `Here with you: ${here.map(n => `${bold(n.name)} (${n.role})`).join(', ')}.` : 'No one else is here right now.';
    }
    case 'time':
      return `It is Day ${dayOf(s.turn)}, turn ${s.turn}. ${deadline(world, s)}`.trim();
    case 'theory': {
      if (s.flags.truth) return `Your evidence now supports one conclusion: ${world.truth.reveal}\n\nNo time passed.`;
      return `I can't confirm or deny a theory yet. The answer is fixed, and what you can currently prove is:\n${knownList(world, s)}\n\nGather more evidence before you commit to a name. No time passed.`;
    }
    case 'hypothetical': {
      const hypo = it.hypo || '';
      const kind = hypo ? kindOf(hypo.replace(/^(?:i |we )?(?:should |could |can |would |might |will |may |to )*/, '')) : null;
      return `${describeAction(world, s, kind)}\n\n*Nothing happened and no time passed. Say it plainly when you want your character to actually do it.*`;
    }
    default: {
      const npc = findNpc(world, t);
      if (npc) {
        const met = s.relationships[npc.id].met;
        return `${bold(npc.name)} is ${npc.role.toLowerCase()}${met ? '' : '. You have not really spoken yet'}.${s.npcs[npc.id].status === 'dead' ? ' They are dead.' : ''} No time passed.`;
      }
      const loc = findLoc(world, t);
      if (loc) return `${bold(nm(world, loc))}: ${world.locations[loc].desc} No time passed.`;
      for (const q of world.qa || []) {
        if (q.re.test(t)) {
          const st = [...q.stages].reverse().find(x => x.needs.every(c => s.clues.includes(c)));
          if (st) return `${st.text}\n\nNo time passed.`;
        }
      }
      const o = suggest(world, s).slice(0, 2);
      return `That is not established from what your character currently knows. You can test it directly, ask someone who would know, or inspect the evidence.\n\n${o.map((x, i) => `${i + 1}. ${x.label}`).join('\n')}\n\nNo time passed.`;
    }
  }
}

// ------------------------------------------------------------------ state mutation helpers
function discover(world, s, gm, c, { quiet = false } = {}) {
  s.clues.push(c.id);
  s.stats.xp += c.xp;
  if ((world.alertClues || []).includes(c.id)) gm.alert = Math.min(10, gm.alert + 1);
  s.story.openThreads = [
    ...s.story.openThreads.map(t => ({ ...t, status: 'done' })),
    { text: `Follow up: ${c.next}`, status: 'open' },
  ].slice(-30);
  let extra = '';
  if (truthUnlocked(world, s) && !s.flags.truth) {
    s.flags.truth = true;
    s.quests.push({ id: 'truth', title: 'Act on the truth', description: world.truth.next, status: 'active' });
    s.quests = s.quests.slice(-30);
    extra = `\n\n${bold('The truth comes together.')} ${world.truth.reveal}`;
  }
  return { text: `${quiet ? '' : c.text + '\n\n'}${bold(`Clue found — ${c.title}.`)}${extra}`, clue: c.id };
}

function refreshDerived(world, s, before) {
  const a = s.stats, pr = s.progression;
  const lim = limits(world, pr.rank, a.xp);
  a.hpMax = lim.hpMax; a.qiMax = lim.qiMax; a.energyMax = lim.energyMax;
  let up = '';
  if (!world.cultivation && levelOf(a.xp) > levelOf(before.xp)) {
    a.hp = Math.min(a.hpMax, a.hp + 5);
    up = `You reach ${bold('Level ' + levelOf(a.xp))}.`;
  }
  a.hp = clamp(a.hp, 0, a.hpMax); a.qi = clamp(a.qi, 0, a.qiMax); a.energy = clamp(a.energy, 0, a.energyMax);
  pr.realm = rankLabel(world, pr.rank, a.xp);
  pr.level = levelOf(a.xp);
  return up;
}

function fireEvents(world, s, gm) {
  const texts = [];
  for (const e of world.events) {
    if (s.turn < e.turn || s.flags[`ev:${e.id}`]) continue;
    s.flags[`ev:${e.id}`] = true;
    if (e.flag) s.flags[e.flag] = true;
    const alt = !!(e.unless && s.flags[e.unless]);
    const status = (alt ? e.altNpcStatus : e.npcStatus) || {};
    for (const [id, v] of Object.entries(status)) if (s.npcs[id]) s.npcs[id].status = v;
    const fac = (alt ? e.altFaction : e.faction) || {};
    for (const [id, v] of Object.entries(fac)) if (id in s.factions) s.factions[id] = clamp(s.factions[id] + v, -100, 100);
    const text = alt ? e.altText : e.text;
    s.timeline = [...s.timeline, { turn: s.turn, text }].slice(-30);
    texts.push(text);
  }
  // Hidden "alert" level of the culprit rises as the player closes in; at 2 he starts watching them.
  if (world.npcs.han && gm.alert >= 2 && !s.flags.watched) {
    s.flags.watched = true;
    s.timeline = [...s.timeline, { turn: s.turn, text: 'Deputy Elder Han has begun watching you.' }].slice(-30);
    s.relationships.han.value = clamp(s.relationships.han.value - 10, -100, 100);
    texts.push('You notice Deputy Elder Han watching you from across the courtyard.');
  }
  return texts;
}

function diffLine(b, a, cult) {
  const parts = [];
  if (a.hp !== b.hp) parts.push(`HP ${b.hp} → ${a.hp}`);
  if (a.energy !== b.energy) parts.push(`Energy ${b.energy} → ${a.energy}`);
  if (cult && a.qi !== b.qi) parts.push(`Qi ${b.qi} → ${a.qi}`);
  if (a.xp !== b.xp) parts.push(`XP ${b.xp} → ${a.xp}`);
  return parts.join(' · ');
}

// ------------------------------------------------------------------ action resolvers
const refuse = text => ({ advanced: false, text });
const done = (text, extra = {}) => ({ advanced: true, text, ...extra });

const CULT_SCENES = [
  'You sit cross-legged at {loc} and circulate Qi through your meridians. The flow is slow and deliberate, and you feel the next bottleneck pressing at the edge of your reach.',
  'Breathing in a steady rhythm at {loc}, you draw thin threads of Qi into your dantian. The effort leaves you warm and a little tired.',
  'At {loc} you cycle Qi through the same pathway again and again until the motion becomes smooth, noticing exactly where it still snags.',
];

const TRAIN_SCENES = [
  'You drill your skills at {loc} until your muscles burn, and a few techniques finally feel natural.',
  'At {loc} you repeat the same movement a hundred times, correcting a small mistake each time until it stops being a mistake.',
  'You spar against an imaginary opponent at {loc}, then replay the fight in your head and notice three openings you missed.',
  'You push your endurance at {loc} until your breathing steadies, and you realise you could have kept going a little longer.',
];

// ------------------------------------------------------------------ endings
const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);
export function endingInfo(world, ending) {
  if (!ending || !world.finale) return null;
  const o = world.finale.options.find(x => x.id === ending.id);
  if (!o) return null;
  return { id: o.id, title: ending.late && o.lateTitle ? o.lateTitle : o.title, stars: ending.stars, starText: stars(ending.stars), late: !!ending.late };
}

function matchFinale(world, it, message) {
  if (!world.finale) return null;
  const ok = it.type === 'ACTION' || it.type === 'DIALOGUE' || (it.type === 'UNCLEAR' && it.reason === 'unrecognized');
  if (!ok) return null;
  const p = plain(message);
  return world.finale.options.find(o => o.re.test(p)) || null;
}

function resolveFinale(world, state, gm, opt, it, message, ctx) {
  const info = text => ({ intent: it, state, gm, advanced: false, narration: text, scene: null, assemble: null });
  if (state.ending) return info('The story has already reached its ending. Start a new game to play again, or ask about what you learned. No time passed.');
  if (!state.flags.truth) {
    return info(`You do not have enough proof to do that yet. ${objective(world, state)} No time passed.`);
  }
  const s = JSON.parse(JSON.stringify(state));
  s.turn += 1; s.rev += 1;
  const late = !!(opt.late && s.flags['ev:murder'] && !s.flags.warned);
  const total = Object.keys(world.clues).length;
  const star = 1 + (s.clues.length >= total ? 1 : 0) + (s.turn <= world.deadline.turn + 1 && !late ? 1 : 0);
  s.ending = { id: opt.id, late, stars: star, turn: s.turn };
  s.flags.ended = true;
  s.quests = s.quests.map(q => ({ ...q, status: 'done' }));
  const body = late ? opt.late : opt.text + (s.flags.warned && opt.warnedText ? opt.warnedText : '');
  const e = endingInfo(world, s.ending);
  const narration = `${body}\n\n${bold('THE END')} — ${bold(e.title)}\n${e.starText}  ${s.clues.length}/${total} clues · ${s.turn} turns · ${s.stats.xp} XP\n\n*Start a new game to try a different ending.*`;
  s.story.tension = 100;
  s.story.recentScenes = [...s.story.recentScenes, { turn: s.turn, input: txt(message, 220), summary: txt(body, 500) }].slice(-10);
  s.memory.push({ turn: s.turn, text: `ending: ${e.title}`, importance: 10 });
  s.timeline = [...s.timeline, { turn: s.turn, text: `Ending: ${e.title}` }].slice(-30);
  s.last = { id: ctx.requestId || '', turn: s.turn, intent: 'finale', narration: txt(narration, 1200) };
  return { intent: it, advanced: true, narration, scene: body, assemble: x => x, sceneIsClue: true, state: s, gm };
}

function resolve(world, s, gm, it, message, seed) {
  const a = s.stats, kind = it.action ? it.action.kind : 'dialogue';
  const lim = limits(world, s.progression.rank, a.xp);
  const loc = world.locations[s.loc];

  switch (kind) {
    case 'cultivate': {
      if (a.energy < 5) return refuse('You are too exhausted to cultivate safely. Rest first, then try again.');
      if (!world.cultivation) {
        a.energy -= 5; a.xp += 1;
        return done(pick(TRAIN_SCENES, seed).replace('{loc}', bold(loc.name)));
      }
      if (a.qi >= lim.qiMax) return refuse(`Your Qi is already full (${a.qi}/${lim.qiMax}). You have hit the bottleneck of ${bold(s.progression.realm)}; you need to break through before you can gain more.`);
      const g = 6 + hash(seed, 7);
      a.qi = Math.min(lim.qiMax, a.qi + g); a.energy -= 4; a.xp += 1;
      return done(pick(CULT_SCENES, seed).replace('{loc}', bold(loc.name)));
    }
    case 'breakthrough': {
      if (!world.cultivation) return refuse('There is no cultivation realm in this world. Your level rises as you earn XP.');
      if (s.progression.rank >= MAX_RANK) return refuse('You have reached the highest stage this campaign supports.');
      if (a.qi < lim.qiMax) return refuse(`A breakthrough needs full Qi (${a.qi}/${lim.qiMax}). Cultivate until your Qi is full.`);
      if (a.energy < 20) return refuse(`You are too drained to survive a breakthrough (energy ${a.energy}, need 20). Rest first.`);
      s.progression.rank += 1;
      const nl = limits(world, s.progression.rank, a.xp + 10);
      a.xp += 10; a.energy -= 20; a.qi = Math.round(nl.qiMax * 0.3); a.hp = Math.min(nl.hpMax, a.hp + 8);
      return done(`Qi surges through your meridians and your bottleneck gives way. You advance to ${bold(rankLabel(world, s.progression.rank, a.xp))}. Your Qi capacity and vitality both grow.`);
    }
    case 'rest':
      a.energy = Math.min(a.energyMax, a.energy + 24); a.hp = Math.min(a.hpMax, a.hp + 8);
      return done(`You rest at ${bold(loc.name)}. ${pick(loc.ambient, seed)} You recover some strength while the world keeps moving.`);
    case 'wait':
      a.energy = Math.min(a.energyMax, a.energy + 4);
      return done(`You wait at ${bold(loc.name)} and let time pass. ${pick(loc.ambient, seed)}`);
    case 'travel': {
      const t = findLoc(world, it.text);
      if (!t) return refuse(`You don't know a route to that place. Places you can reach: ${Object.values(world.locations).filter(l => l.name !== loc.name).map(l => l.name).join(', ')}.`);
      if (t === s.loc) return refuse(`You are already at ${bold(loc.name)}.`);
      s.loc = t; s.location = nm(world, t); a.energy = Math.max(0, a.energy - 2);
      const here = npcsHere(world, s).map(n => `${n.name} (${n.role})`);
      return done(`You make your way to ${bold(s.location)}. ${world.locations[t].desc}${here.length ? ` ${here.join(', ')} ${here.length > 1 ? 'are' : 'is'} here.` : ' No one else is here.'}`);
    }
    case 'investigate': return investigate(world, s, gm, it, seed);
    case 'attack': {
      const npc = findNpc(world, it.text);
      if (!npc || s.npcs[npc.id].loc !== s.loc || s.npcs[npc.id].status === 'dead') {
        return refuse('There is no hostile target here. If you mean to attack someone, name them. Think about the consequences first.');
      }
      const r = 1 + hash(seed, 20), dc = 12;
      s.relationships[npc.id].value = clamp(s.relationships[npc.id].value - 30, -100, 100);
      a.energy = Math.max(0, a.energy - 3);
      s.stats.reputation = clamp(s.stats.reputation - 5, -1000, 1000);
      if (npc.id === 'han') gm.alert = Math.min(10, gm.alert + 2);
      if (r >= dc) return done(`You strike ${bold(npc.name)} and they stagger back, shouting for help (roll ${r} vs DC ${dc}). Everyone nearby saw it, and your reputation suffers.`, { check: { total: r, dc } });
      a.hp = Math.max(0, a.hp - (4 + hash(seed + 'h', 8)));
      return done(`${bold(npc.name)} turns your attack aside and you take a hard counter (roll ${r} vs DC ${dc}). Everyone nearby saw it, and your reputation suffers.`, { check: { total: r, dc } });
    }
    default: {
      a.energy = Math.max(0, a.energy - 1);
      const here = npcsHere(world, s);
      const react = here.length ? `${here[0].name} watches you with a raised eyebrow.` : 'No one else reacts.';
      return done(`You try: “${txt(message, 80).trim()}”. It has no special effect beyond the effort and the passing time. ${pick(loc.ambient, seed)} ${react}`);
    }
  }
}

function investigate(world, s, gm, it, seed) {
  const av = availableClues(world, s);
  const tokens = new Set(plain(it.action.target || it.text).split(' ').filter(Boolean));
  const score = c => c.tags.filter(t => t.split(' ').every(w => tokens.has(w))).length;
  const loc = world.locations[s.loc];
  const hereAv = av.filter(c => c.at === s.loc);
  const scored = hereAv.map(c => [c, score(c)]).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]);
  let c = scored.length ? scored[0][0] : null;
  const anyHit = Object.values(world.clues).some(k => score(k) > 0);
  if (!c && !anyHit && hereAv.length) c = hereAv[0];
  if (c) {
    const d = discover(world, s, gm, c);
    return done(d.text, { clue: c.id });
  }
  s.stats.energy = Math.max(0, s.stats.energy - 1);
  const lastNext = s.clues.length ? world.clues[s.clues[s.clues.length - 1]].next : '';
  const repeat = Object.values(world.clues).find(k => s.clues.includes(k.id) && score(k) > 0);
  if (repeat) return done(`You go over it again at ${bold(loc.name)} and find nothing beyond what you already learned: ${bold(repeat.title)}. ${lastNext}`.trim());
  if (!av.length) return done(`You have followed this trail as far as it goes at ${bold(loc.name)}. ${truthUnlocked(world, s) ? world.truth.next : ''}`.trim());
  return done(`You look carefully around ${bold(loc.name)} but find nothing new here. ${lastNext}`.trim());
}

function dialogue(world, s, gm, it, seed) {
  const here = npcsHere(world, s);
  const named = findNpc(world, it.text);
  let npc;
  if (named) {
    if (s.npcs[named.id].status === 'dead') return refuse(`${bold(named.name)} is dead. No one answers.`);
    if (s.npcs[named.id].loc !== s.loc) return refuse(`${bold(named.name)} isn't here. You are at ${bold(s.location)}.`);
    npc = named;
  } else if (here.length === 1) npc = here[0];
  else if (!here.length) return refuse('There is no one nearby to talk to.');
  else return refuse(`Who do you want to talk to? ${here.map(n => n.name).join(' or ')}.`);

  const rel = s.relationships[npc.id];
  rel.met = true;
  rel.value = clamp(rel.value + 1, -100, 100);
  const t = topicFor(s, npc);
  if (npc.id === 'han' && gm.alert >= 2) {
    rel.value = clamp(rel.value - 5, -100, 100);
    return done(`${bold(npc.name)}’s smile is gone. “You ask too many questions, disciple. Stay away from the ridge.” It is a warning, not advice.`);
  }
  if (!t) return done(`${bold(npc.name)}: ${pick(npc.idle, seed)}`);
  s.flags[`tp:${npc.id}:${t.id}`] = true;
  if (t.flag) s.flags[t.flag] = true;
  let text = t.text;
  let clue;
  if (t.gives && !s.clues.includes(t.gives)) {
    const d = discover(world, s, gm, world.clues[t.gives], { quiet: true });
    text += `\n\n${d.text}`;
    clue = t.gives;
  }
  return done(text, { clue });
}

// ------------------------------------------------------------------ entry point
/**
 * handle() -> { intent, advanced, narration, scene, assemble(scene), state, gm, check? }
 * Informational intents never mutate state. Refused actions never mutate state or advance time.
 */
export function handle(world, state, gm, message, ctx = {}) {
  const it = classify(message);
  const base = { intent: it, state, gm };
  const info = text => ({ ...base, advanced: false, narration: text, scene: null, assemble: null });
  const fin = matchFinale(world, it, message);
  if (fin) return resolveFinale(world, state, gm, fin, it, message, ctx);
  switch (it.type) {
    case 'STATS': return info(statsText(world, state));
    case 'HELP': return info(helpText(world, state));
    case 'ADVICE': return info(adviceText(world, state));
    case 'META': return info(metaText(world, state));
    case 'QUESTION': return info(questionText(world, state, it, message));
    case 'UNCLEAR': return info(unclearText(world, state, it, message));
    default: break;
  }

  if (state.ending) {
    return info('The story has reached its ending, so nothing more can happen in it. Start a new game to play again, or ask about what you learned. No time passed.');
  }

  // Work on a copy so refusals cannot leak partial mutations.
  const s = JSON.parse(JSON.stringify(state));
  const g = { alert: gm.alert };
  const before = { ...s.stats };
  const seed = `${s.turn}|${s.rev}|${plain(message)}`;
  const r = it.type === 'DIALOGUE' ? dialogue(world, s, g, it, seed) : resolve(world, s, g, it, message, seed);
  if (!r.advanced) return { ...base, advanced: false, narration: r.text, scene: null, assemble: null };

  s.turn += 1; s.rev += 1;
  const up = refreshDerived(world, s, before);
  const events = fireEvents(world, s, g);
  s.story.tension = clamp(20 + 6 * s.clues.length + 2 * s.turn, 0, 100);

  const mech = diffLine(before, s.stats, world.cultivation);
  const tail = [
    mech ? `*${mech}*` : '',
    up,
    ...events.map(e => `${bold('World event:')} ${e}`),
    it.deferred ? `*I handle one thing at a time. Ask again for: “${txt(it.deferred, 80)}”.*` : '',
  ].filter(Boolean);
  const assemble = scene => [scene, ...tail].join('\n\n');
  const narration = assemble(r.text);

  const kindLabel = it.action ? it.action.kind : 'dialogue';
  s.story.playerProfile = { lastIntent: kindLabel, lastMessage: txt(message, 240) };
  s.story.recentScenes = [...s.story.recentScenes, { turn: s.turn, input: txt(message, 220), summary: txt(r.text, 500) }].slice(-10);
  s.memory.push({ turn: s.turn, text: `${kindLabel}: ${txt(message, 140)} → ${firstSentence(r.text)}`, importance: r.clue ? 8 : kindLabel === 'dialogue' ? 5 : 3 });
  while (s.memory.length > 80) {
    let idx = 0;
    for (let i = 1; i < s.memory.length; i++) if (s.memory[i].importance < s.memory[idx].importance) idx = i;
    s.memory.splice(idx, 1);
  }
  s.last = { id: ctx.requestId || '', turn: s.turn, intent: kindLabel, narration: txt(narration, 1200) };

  return {
    intent: it, advanced: true, narration, scene: r.text, assemble,
    sceneIsClue: !!r.clue, state: s, gm: g, check: r.check,
  };
}
