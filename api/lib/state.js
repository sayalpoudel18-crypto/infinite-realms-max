import crypto from 'node:crypto';
import { clamp, txt, isObj, own, stable, ApiError } from './util.js';
import { plain } from './text.js';

/** Cultivation ladder. Rank (0..MAX_RANK) is the only stored progression value; labels are derived. */
export const LADDER = [
  { name: 'Body Tempering', stages: 9 },
  { name: 'Qi Condensation', stages: 9 },
  { name: 'Foundation Establishment', stages: 3 },
];
export const MAX_RANK = LADDER.reduce((a, l) => a + l.stages, 0) - 1;
export const levelOf = xp => Math.min(20, 1 + Math.floor(xp / 12));
export const dayOf = turn => 1 + Math.floor(turn / 4);

export function rankLabel(world, rank, xp) {
  if (!world.cultivation) return `Level ${levelOf(xp)}`;
  let r = rank;
  for (const l of LADDER) {
    if (r < l.stages) return `${l.name} — Stage ${r + 1}`;
    r -= l.stages;
  }
  return 'Peak';
}

export function limits(world, rank, xp) {
  if (world.cultivation) return { hpMax: 100 + 8 * rank, qiMax: 100 + 20 * rank, energyMax: 100 };
  return { hpMax: 100 + 5 * (levelOf(xp) - 1), qiMax: 100, energyMax: 100 };
}

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Longest alias match for a location in free text. Returns location id or null. */
export function findLoc(world, text) {
  const t = plain(text);
  let best = null, len = 0;
  for (const [id, l] of Object.entries(world.locations)) {
    for (const a of [l.name, ...l.aliases]) {
      const p = plain(a);
      if (p && p.length > len && new RegExp(`(?:^| )${esc(p)}(?: |$)`).test(t)) { best = id; len = p.length; }
    }
  }
  return best;
}

export function findNpc(world, text) {
  const t = plain(text);
  let best = null, len = 0;
  for (const n of Object.values(world.npcs)) {
    for (const a of [n.name, ...n.aliases]) {
      const p = plain(a);
      if (p && p.length > len && new RegExp(`(?:^| )${esc(p)}(?: |$)`).test(t)) { best = n; len = p.length; }
    }
  }
  return best;
}

export function newState(world) {
  const lim = limits(world, 0, 0);
  return {
    v: 2, cid: world.id, rev: 0, turn: 0,
    loc: world.start, location: world.locations[world.start].name,
    stats: { hp: lim.hpMax, hpMax: lim.hpMax, energy: 100, energyMax: 100, qi: world.cultivation ? 80 : 20, qiMax: lim.qiMax, gold: 50, xp: 0, reputation: 0 },
    progression: { rank: 0, realm: rankLabel(world, 0, 0), level: 1, skills: [] },
    inventory: world.startInventory.map(i => ({ ...i })),
    relationships: Object.fromEntries(Object.keys(world.npcs).map(id => [id, { value: 0, met: false }])),
    npcs: Object.fromEntries(Object.entries(world.npcs).map(([id, n]) => [id, { loc: n.loc, status: 'alive' }])),
    factions: Object.fromEntries(Object.keys(world.factions).map(id => [id, 0])),
    quests: [{ id: 'main', title: 'Opening thread', description: world.premise, status: 'active' }],
    clues: [], flags: {}, timeline: [],
    story: { tension: 20, openThreads: [], recentScenes: [], playerProfile: {} },
    memory: [], last: null, ending: null,
  };
}

const num = (o, k, d) => (isObj(o) && own(o, k) ? o[k] : d);
const NPC_STATUS = ['alive', 'dead', 'exposed'];
const QUEST_STATUS = ['active', 'done', 'failed', 'resolved'];
const FLAG_KEY = /^[a-z0-9:_-]{1,40}$/;

/**
 * Rebuild a state from untrusted input using a strict whitelist. Unknown keys are dropped, every
 * number is clamped to values derived from the (server-defined) rules, and legacy v0.9 saves are
 * migrated. Never spreads client objects.
 */
export function normalizeState(input, world) {
  const s = isObj(input) ? input : {};
  const legacy = s.v !== 2;
  if (typeof s.cid === 'string' && s.cid !== world.id) throw new ApiError(409, 'state_wrong_campaign', 'This save belongs to a different campaign.');
  const out = newState(world);
  out.rev = clamp(s.rev, 0, 1e7);
  out.turn = clamp(s.turn, 0, 1e5);

  const st = isObj(s.stats) ? s.stats : {};
  const pr = isObj(s.progression) ? s.progression : {};
  out.stats.xp = clamp(num(st, 'xp', 0), 0, 1e6);
  out.stats.gold = clamp(num(st, 'gold', 50), 0, 1e6);
  out.stats.reputation = clamp(num(st, 'reputation', 0), -1000, 1000);

  let rank = 0;
  if (world.cultivation) {
    if (own(pr, 'rank')) rank = clamp(pr.rank, 0, MAX_RANK);
    else {
      const m = String(pr.realm || '').match(/stage\s*(\d+)/i);
      if (m) rank = clamp(Number(m[1]) - 1, 0, 8);
    }
  }
  out.progression.rank = rank;
  out.progression.skills = Array.isArray(pr.skills) ? pr.skills.filter(x => typeof x === 'string').slice(0, 20).map(x => txt(x, 40)) : [];
  const lim = limits(world, rank, out.stats.xp);
  out.stats.hpMax = lim.hpMax; out.stats.qiMax = lim.qiMax; out.stats.energyMax = lim.energyMax;
  out.stats.hp = clamp(num(st, 'hp', lim.hpMax), 0, lim.hpMax);
  out.stats.energy = clamp(num(st, 'energy', 100), 0, lim.energyMax);
  out.stats.qi = clamp(num(st, 'qi', world.cultivation ? 80 : 20), 0, lim.qiMax);
  out.progression.realm = rankLabel(world, rank, out.stats.xp);
  out.progression.level = levelOf(out.stats.xp);

  if (typeof s.loc === 'string' && own(world.locations, s.loc)) out.loc = s.loc;
  else if (typeof s.location === 'string') out.loc = findLoc(world, s.location) || world.start;
  out.location = world.locations[out.loc].name;

  if (Array.isArray(s.clues)) {
    for (const c of s.clues) if (typeof c === 'string' && own(world.clues, c) && !out.clues.includes(c)) out.clues.push(c);
  }
  // Legacy v0.9 cultivation saves recorded root investigations only in memory text.
  if (legacy && world.id === 'h' && !out.clues.length && Array.isArray(s.memory)) {
    const n = s.memory.filter(m => isObj(m) && /root|pillar/i.test(String(m.text || ''))).length;
    if (n >= 1) out.clues.push('c1');
    if (n >= 2) out.clues.push('c2');
  }

  if (Array.isArray(s.inventory)) {
    out.inventory = s.inventory.filter(isObj).slice(0, 40).map((i, k) => ({
      id: txt(i.id ?? `item${k}`, 30).replace(/[^a-zA-Z0-9_-]/g, '') || `item${k}`,
      name: txt(i.name, 60) || 'Item', qty: clamp(num(i, 'qty', 1), 1, 99),
    }));
  }

  const rel = isObj(s.relationships) ? s.relationships : {};
  for (const id of Object.keys(world.npcs)) {
    const r = own(rel, id) && isObj(rel[id]) ? rel[id] : {};
    out.relationships[id] = { value: clamp(num(r, 'value', 0), -100, 100), met: r.met === true };
  }
  const npcs = isObj(s.npcs) ? s.npcs : {};
  for (const id of Object.keys(world.npcs)) {
    const n = own(npcs, id) && isObj(npcs[id]) ? npcs[id] : {};
    out.npcs[id] = {
      loc: typeof n.loc === 'string' && own(world.locations, n.loc) ? n.loc : world.npcs[id].loc,
      status: NPC_STATUS.includes(n.status) ? n.status : 'alive',
    };
  }
  const fac = isObj(s.factions) ? s.factions : {};
  for (const id of Object.keys(world.factions)) out.factions[id] = clamp(num(fac, id, 0), -100, 100);

  if (isObj(s.flags)) {
    let n = 0;
    for (const [k, v] of Object.entries(s.flags)) {
      if (n >= 80) break;
      if (FLAG_KEY.test(k) && (v === true || v === false)) { out.flags[k] = v; n++; }
    }
  }
  if (Array.isArray(s.timeline)) {
    out.timeline = s.timeline.filter(isObj).slice(-30).map(e => ({ turn: clamp(e.turn, 0, 1e5), text: txt(e.text, 400) }));
  }
  if (Array.isArray(s.quests)) {
    const q = s.quests.filter(isObj).slice(-30).map((x, k) => ({
      id: txt(x.id ?? `q${k}`, 30).replace(/[^a-zA-Z0-9_-]/g, '') || `q${k}`,
      title: txt(x.title, 100) || 'Quest', description: txt(x.description, 500),
      status: QUEST_STATUS.includes(x.status) ? x.status : 'active',
    }));
    if (q.length) out.quests = q;
  }
  const story = isObj(s.story) ? s.story : {};
  out.story.tension = clamp(num(story, 'tension', 20), 0, 100);
  out.story.openThreads = (Array.isArray(story.openThreads) ? story.openThreads : []).filter(isObj).slice(-30)
    .map(t => ({ text: txt(t.text, 200), status: t.status === 'open' || t.status === undefined ? 'open' : 'done' }));
  out.story.recentScenes = (Array.isArray(story.recentScenes) ? story.recentScenes : []).filter(isObj).slice(-10)
    .map(t => ({ turn: clamp(t.turn, 0, 1e5), input: txt(t.input, 220), summary: txt(t.summary, 500) }));
  out.story.playerProfile = {
    lastIntent: txt(isObj(story.playerProfile) ? story.playerProfile.lastIntent : '', 40),
    lastMessage: txt(isObj(story.playerProfile) ? story.playerProfile.lastMessage : '', 240),
  };
  out.memory = (Array.isArray(s.memory) ? s.memory : []).filter(isObj).slice(-80)
    .map(m => ({ turn: clamp(m.turn, 0, 1e5), text: txt(m.text, 400), importance: clamp(num(m, 'importance', 3), 1, 10) }));
  if (isObj(s.last) && typeof s.last.id === 'string') {
    out.last = { id: txt(s.last.id, 64), turn: clamp(s.last.turn, 0, 1e5), intent: txt(s.last.intent, 40), narration: txt(s.last.narration, 1200) };
  }
  if (isObj(s.ending) && world.finale && typeof s.ending.id === 'string' && world.finale.options.some(o => o.id === s.ending.id)) {
    out.ending = { id: s.ending.id, late: s.ending.late === true, stars: clamp(s.ending.stars, 1, 3), turn: clamp(s.ending.turn, 0, 1e5) };
  }
  return out;
}

/** Reject values that the rules could not have produced (tampered / corrupted saves). */
export function assertPlausible(world, s) {
  const bad = [];
  if (s.stats.xp > 14 * s.turn) bad.push('xp');
  if (s.progression.rank > s.turn) bad.push('rank');
  if (s.clues.length > s.turn) bad.push('clues');
  if (s.stats.gold > 50) bad.push('gold');
  if (Math.abs(s.stats.reputation) > 5 * s.turn) bad.push('reputation');
  if (s.rev > s.turn) bad.push('rev');
  if (s.flags.truth && !world.truth.unlockedBy.every(c => s.clues.includes(c))) bad.push('truth');
  if (s.flags.warned && !s.clues.includes('c4')) bad.push('warned');
  if (s.ending && (!s.flags.truth || !s.flags.ended || s.ending.turn > s.turn)) bad.push('ending');
  if (s.flags.ended && !s.ending) bad.push('ending');
  for (const r of Object.values(s.relationships)) if (Math.abs(r.value) > 30 * s.turn) bad.push('relationship');
  for (const c of s.clues) {
    if (!world.clues[c].requires.every(r => s.clues.includes(r))) { bad.push('clue-order'); break; }
  }
  if (bad.length) throw new ApiError(409, 'state_implausible', 'This save contains values the game rules cannot produce. It was not used.', { fields: [...new Set(bad)] });
}

// ---------------------------------------------------------------- integrity + vault
const secret = () => process.env.STATE_SECRET || '';
const vaultKey = () => {
  const k = process.env.GM_VAULT_KEY || process.env.STATE_SECRET;
  return k ? crypto.createHash('sha256').update('ir-vault:' + k).digest() : null;
};
export const integrityMode = () => (secret() ? 'signed' : 'validated-only');
export const vaultMode = () => (vaultKey() ? 'encrypted' : 'derived');

export function sign(obj) {
  const { sig, ...rest } = obj; // eslint-disable-line no-unused-vars
  return crypto.createHmac('sha256', secret()).update(stable(rest)).digest('base64url');
}
function verify(raw) {
  if (!secret() || !isObj(raw) || raw.v !== 2) return; // unsigned legacy saves are migrated, then sealed
  const ok = typeof raw.sig === 'string' && (() => {
    const a = Buffer.from(raw.sig), b = Buffer.from(sign(raw));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  })();
  if (!ok) throw new ApiError(409, 'state_tampered', 'This save failed its integrity check. It was not used.');
}

export function sealVault(gm) {
  const k = vaultKey();
  if (!k) return undefined;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(gm), 'utf8'), c.final()]);
  return 'v1.' + [iv, c.getAuthTag(), ct].map(b => b.toString('base64url')).join('.');
}
export function openVault(str) {
  const k = vaultKey();
  if (!k || typeof str !== 'string') return null;
  try {
    const [p, a, b, c] = str.split('.');
    if (p !== 'v1') return null;
    const d = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(a, 'base64url'));
    d.setAuthTag(Buffer.from(b, 'base64url'));
    const o = JSON.parse(Buffer.concat([d.update(Buffer.from(c, 'base64url')), d.final()]).toString('utf8'));
    return isObj(o) ? o : null;
  } catch { return null; }
}

/** Hidden GM state. Never sent to the browser in readable form. */
export function derivedAlert(world, s) {
  return s.clues.filter(c => (world.alertClues || []).includes(c)).length;
}

export function loadState(raw, world) {
  if (raw != null && !isObj(raw)) throw new ApiError(400, 'invalid_state', 'State must be an object.');
  verify(raw);
  const state = normalizeState(raw, world);
  assertPlausible(world, state);
  const v = isObj(raw) ? openVault(raw.vault) : null;
  const gm = { alert: Math.max(clamp(v?.alert ?? 0, 0, 10), derivedAlert(world, state)) };
  return { state, gm };
}

/** Attach vault + signature. Call as the last step before sending state to the client. */
export function exportState(state, gm) {
  const out = JSON.parse(JSON.stringify(state));
  delete out.sig; delete out.vault;
  const v = sealVault(gm);
  if (v) out.vault = v;
  if (secret()) out.sig = sign(out);
  return out;
}
