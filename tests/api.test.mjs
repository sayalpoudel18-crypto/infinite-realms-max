import test from 'node:test';
import assert from 'node:assert/strict';
import { call, play } from './helpers.mjs';

const story = (b) => call('story', b);
const ok = { campaign: { id: 'h' }, message: 'Cultivate' };

test('GET /api/health and /api/worlds', async () => {
  const h = await call('health', undefined, { method: 'GET' });
  assert.equal(h.status, 200); assert.equal(h.body.ok, true); assert.match(h.body.version, /^0\.10/);
  assert.equal(h.body.ai.verified, false, 'must not claim AI is connected');
  assert.equal(h.body.aiMode, 'deterministic');
  const w = await call('worlds', undefined, { method: 'GET' });
  assert.equal(w.body.worlds.length, 6);
  const s = JSON.stringify(w.body);
  for (const bad of ['Han Zhuo', 'Hollow Star root', 'siphon', 'Mara Quill', 'Aldric', 'mimic', 'truth', 'clues']) assert.ok(!s.includes(bad), bad);
});

test('dice: valid and invalid', async () => {
  for (const e of ['1d20', '2d6+3', '10d10-5', ' 1D20 ']) {
    const r = await call('roll', { expression: e }); assert.equal(r.status, 200, e);
    const t = r.body.rolls.reduce((a, b) => a + b, 0) + r.body.modifier; assert.equal(r.body.total, t);
    for (const x of r.body.rolls) assert.ok(x >= 1 && x <= 20 || e.includes('d6') || e.includes('d10'));
  }
  for (const e of ['0d20', '21d6', '1d1', '1d0', '1d10001', '1d20+99999', 'abc', '', '1d20; drop', '-1d20', '1.5d6', null, 5, {}, [], 'x'.repeat(50)]) {
    const r = await call('roll', { expression: e }); assert.equal(r.status, 400, JSON.stringify(e));
  }
  assert.equal((await call('roll', 'not json')).status, 400);
  assert.equal((await call('roll', undefined, { method: 'GET' })).status, 405);
});

test('malformed, oversized and mistyped story requests are rejected cleanly', async () => {
  assert.equal((await story('{bad json')).status, 400);
  assert.equal((await story(undefined)).status, 400);
  assert.equal((await story([])).status, 400);
  assert.equal((await story(null)).status, 400);
  assert.equal((await story({ ...ok, message: 42 })).status, 400);
  assert.equal((await story({ ...ok, message: ['a'] })).status, 400);
  assert.equal((await story({ ...ok, message: '   ' })).status, 400);
  assert.equal((await story({ ...ok, message: 'x'.repeat(2501) })).status, 413);
  assert.equal((await story({ ...ok, state: 'string' })).status, 400);
  assert.equal((await story({ ...ok, state: [] })).status, 400);
  assert.equal((await story({ message: 'hi' })).status, 400);
  assert.equal((await story({ campaign: 'h', message: 'hi' })).status, 400);
  assert.equal((await story({ campaign: { id: '__proto__' }, message: 'hi' })).status, 400);
  assert.equal((await story({ campaign: { id: 'constructor' }, message: 'hi' })).status, 400);
  assert.equal((await story({ ...ok, requestId: 5 })).status, 400);
  assert.equal((await story({ ...ok, requestId: 'a b' })).status, 400);
  assert.equal((await story({ ...ok, message: 'hi', padding: 'x'.repeat(200000) })).status, 413);
  assert.equal((await call('story', undefined, { method: 'GET' })).status, 405);
  assert.equal((await call('nope', {})).status, 404);
  assert.equal((await story({ ...ok, recentTurns: 'junk' })).status, 200);
  assert.equal((await story({ ...ok, recentTurns: [null, 5, { text: {} }] })).status, 200);
});

test('retry with the same requestId is applied exactly once', async () => {
  const first = await story({ ...ok, requestId: 'req-aaaaaaaa-1' });
  const state1 = first.body.state;
  assert.equal(state1.turn, 1);
  // client never saw the response: it retries with the OLD state (null) -> a fresh game, applied once
  const retryOld = await story({ ...ok, requestId: 'req-aaaaaaaa-1' });
  assert.equal(retryOld.body.state.turn, 1);
  // client DID save, then double-submits from the new state with the same id -> replay, no new action
  const dup = await story({ ...ok, requestId: 'req-aaaaaaaa-1', state: state1 });
  assert.equal(dup.body.meta.duplicate, true);
  assert.equal(dup.body.state.turn, 1);
  assert.equal(dup.body.state.stats.qi, state1.stats.qi);
  assert.equal(dup.body.narration, first.body.narration);
  // a new id does apply
  const next = await story({ ...ok, requestId: 'req-aaaaaaaa-2', state: state1 });
  assert.equal(next.body.state.turn, 2);
});

test('concurrent requests from the same base state do not corrupt each other', async () => {
  const base = (await story({ ...ok })).body.state;
  const rs = await Promise.all(Array.from({ length: 25 }, (_, i) => story({ ...ok, state: base, requestId: `con-${String(i).padStart(8, '0')}` })));
  for (const r of rs) { assert.equal(r.status, 200); assert.equal(r.body.state.turn, 2); assert.equal(r.body.state.rev, 2); }
  const same = await Promise.all(Array.from({ length: 10 }, () => story({ ...ok, state: base, requestId: 'same-id-12345678' })));
  assert.equal(new Set(same.map(r => r.body.state.turn)).size, 1);
});

test('tampered or corrupted client state is neutralised', async () => {
  const base = (await play('h', ['Cultivate'])).state;
  const evil = JSON.parse(JSON.stringify(base));
  Object.assign(evil.stats, { xp: 99999, hp: 9e9, qi: -50, gold: 1e9, hpMax: 1e9 });
  const r = await story({ ...ok, state: evil });
  assert.equal(r.status, 409); assert.equal(r.body.code, 'state_implausible');

  const mild = JSON.parse(JSON.stringify(base));
  Object.assign(mild.stats, { hp: 9e9, qi: -50, energy: NaN, hpMax: 1e9 });
  mild.progression = { rank: 'x', realm: 'Immortal Emperor', skills: [{ a: 1 }, 'ok'] };
  mild.loc = '../../etc/passwd'; mild.flags = { truth: true, '__proto__': true, 'ev:murder': true, 'bad key!': true, good: 'yes' };
  mild.clues = ['c5', 'c4', 'zzz', 5]; mild.inventory = [{ name: 'Sword of Gods', qty: 1e9, id: '<script>' }, 7, null];
  mild.npcs = { gu: { loc: 'nowhere', status: 'godlike' }, evil: { loc: 'plaza' } }; mild.__proto__ = { polluted: 1 };
  mild.stats.__proto__ = { polluted: 1 };
  const m = await story({ ...ok, state: mild });
  // c5/c4 without prerequisites -> implausible (clue ordering); everything else is clamped
  assert.equal(m.status, 409);

  mild.flags.truth = true;
  const forged = await story({ ...ok, message: 'Show me my stats', state: mild });
  assert.equal(forged.status, 409); // a truth flag without the clues is implausible
  delete mild.flags.truth; mild.clues = [];
  const m2 = await story({ ...ok, message: 'Show me my stats', state: mild });
  assert.equal(m2.status, 200);
  const s = m2.body.state;
  assert.ok(s.stats.hp <= s.stats.hpMax && s.stats.hp >= 0 && s.stats.hpMax === 100);
  assert.ok(s.stats.qi >= 0 && Number.isFinite(s.stats.energy));
  assert.equal(s.progression.realm, 'Body Tempering — Stage 1');
  assert.equal(s.loc, 'plaza');
  assert.equal(s.flags.truth, undefined);
  assert.equal(s.flags['bad key!'], undefined); assert.equal(s.flags.good, undefined);
  assert.equal(({}).polluted, undefined);
  assert.equal(s.inventory.length, 1); assert.ok(s.inventory[0].qty <= 99); assert.ok(!/[<>]/.test(s.inventory[0].id));
  assert.equal(s.npcs.gu.status, 'alive'); assert.equal(s.npcs.evil, undefined);
});

test('a forged "truth" flag cannot reveal the mystery without the clues', async () => {
  const base = (await play('h', ['Cultivate'])).state;
  base.flags.truth = true;
  const r = await story({ ...ok, message: 'what clues do I have', state: base });
  assert.equal(r.status, 409); assert.equal(r.body.code, 'state_implausible');
  const r2 = await story({ ...ok, message: 'I think Han did it', state: (await play('h', ['Cultivate'])).state });
  assert.ok(!/Han Zhuo|Hollow Star/.test(r2.body.narration));
});

test('legacy v0.9 saves are migrated, not rejected', async () => {
  const legacy = { turn: 4, stats: { hp: 90, energy: 70, qi: 85, xp: 6, gold: 50 }, progression: { realm: 'Body Tempering — Stage 2' },
    location: 'Testing Plaza', inventory: [{ id: 'token', name: 'Outer Sect Token', qty: 1 }], memory: [{ turn: 1, text: 'root investigation: pillar' }, { turn: 3, text: 'root again' }] };
  const r = await story({ campaign: { id: 'h' }, message: 'Show me my stats', state: legacy });
  assert.equal(r.status, 200);
  assert.equal(r.body.state.v, 2); assert.equal(r.body.state.turn, 4);
  assert.equal(r.body.state.progression.rank, 1); assert.equal(r.body.state.stats.hp, 90);
});

test('save/load round-trips and exported state is accepted again', async () => {
  const { state } = await play('h', ['inspect the pillar', 'cultivate', 'rest']);
  const again = await story({ campaign: { id: 'h' }, message: 'Show me my stats', state: JSON.parse(JSON.stringify(state)) });
  assert.equal(again.status, 200); assert.equal(again.body.state.turn, state.turn); assert.equal(again.body.state.rev, state.rev);
});
