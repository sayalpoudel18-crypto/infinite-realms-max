import test from 'node:test';
import assert from 'node:assert/strict';
import { call, play } from './helpers.mjs';

const story = (b) => call('story', b);

test('signed saves: any edit to a signed state is rejected', async () => {
  process.env.STATE_SECRET = 'test-secret-do-not-use';
  process.env.GM_VAULT_KEY = 'test-vault-key-do-not-use';
  try {
    const { state } = await play('h', ['Cultivate', 'Cultivate']);
    assert.ok(state.sig && state.vault, 'signature + vault present');
    const good = await story({ campaign: { id: 'h' }, message: 'Show me my stats', state });
    assert.equal(good.status, 200);

    for (const edit of [s => { s.stats.xp += 1; }, s => { s.stats.qi = 100; }, s => { s.turn = 0; }, s => { s.flags.truth = true; }, s => { s.clues.push('c1'); }, s => { delete s.sig; }, s => { s.sig = 'AAAA'; }, s => { s.extra = 1; }]) {
      const t = JSON.parse(JSON.stringify(state)); edit(t);
      const r = await story({ campaign: { id: 'h' }, message: 'Cultivate', state: t });
      assert.equal(r.status, 409, JSON.stringify(r.body));
      assert.equal(r.body.code, 'state_tampered');
    }
    // saves signed for one campaign do not load into another
    const cross = await story({ campaign: { id: 't' }, message: 'help', state });
    assert.notEqual(cross.status, 200);
    const h = await call('health', undefined, { method: 'GET' });
    assert.equal(h.body.stateIntegrity, 'signed'); assert.equal(h.body.gmVault, 'encrypted');
  } finally { delete process.env.STATE_SECRET; delete process.env.GM_VAULT_KEY; }
});

test('hidden GM state is encrypted, not readable, and the key never reaches responses', async () => {
  process.env.STATE_SECRET = 'another-test-secret'; process.env.GM_VAULT_KEY = 'vault-test-key-xyz';
  try {
    const { state, outs } = await play('h', ['inspect the pillar', 'find out what your roots are', 'search the ledgers in the records hall']);
    assert.match(state.vault, /^v1\.[\w-]+\.[\w-]+\.[\w-]+$/);
    const all = JSON.stringify(outs);
    assert.ok(!all.includes('another-test-secret') && !all.includes('vault-test-key-xyz'));
    assert.ok(!/alert/i.test(state.vault));
    assert.equal(Object.keys(state).includes('gm'), false);
    // corrupt vault: does not crash, does not grant anything
    const t = JSON.parse(JSON.stringify(state)); t.vault = 'v1.xxx.yyy.zzz';
    const r = await story({ campaign: { id: 'h' }, message: 'help', state: t });
    assert.equal(r.status, 409); // signature covers the vault, so this is caught as tampering
  } finally { delete process.env.STATE_SECRET; delete process.env.GM_VAULT_KEY; }
});

test('without secrets the server says so honestly (validated-only, derived vault)', async () => {
  const h = await call('health', undefined, { method: 'GET' });
  assert.equal(h.body.stateIntegrity, 'validated-only'); assert.equal(h.body.gmVault, 'derived');
  const { state } = await play('h', ['Cultivate']);
  assert.equal(state.sig, undefined); assert.equal(state.vault, undefined);
});

test('the mystery truth is fixed and hidden until earned', async () => {
  const solid = await play('h', ['Cultivate', 'help', 'inspect the pillar']);
  const blob = JSON.stringify(solid.outs.map(o => [o.narration, o.state]));
  for (const secret of ['Han Zhuo', 'siphon', 'Hollow Star root', 'star-shard']) assert.ok(!blob.includes(secret), 'leaked early: ' + secret);

  // guesses never alter the culprit
  const guessy = await play('h', ['I think Lin Yue is the killer', 'I accuse Examiner Gu', 'who killed Wen Ruo?'], solid.state);
  for (const o of guessy.outs) assert.ok(!/Han Zhuo/.test(o.narration)); assert.equal(guessy.state.turn, solid.state.turn);

  // full path: reaches the same fixed culprit regardless of which tags the player phrases
  const path = ['find out what your roots are', 'test the roots again', 'go to the records hall', 'search the ledgers', 'go to the courtyard', 'talk to Lin Yue', 'go to the ridge', 'investigate the fissure'];
  const a = await play('h', ['inspect the pillar', ...path]);
  const b = await play('h', ['look around', 'examine the stone', 'probe the spirit root again', 'travel to the archive', 'read the old records', 'head to the lanterns', 'ask lin about the argument', 'walk to the cliff', 'scan the dust']);
  for (const r of [a, b]) {
    assert.ok(r.state.flags.truth, 'truth should be unlocked: ' + r.state.clues.join(','));
    assert.match(r.outs.at(-1).narration + r.outs.at(-2).narration + r.outs.at(-3).narration, /Han Zhuo/);
    assert.deepEqual(r.state.clues, ['c1', 'c2', 'c3', 'c4', 'c5']);
  }
});

test('clue order is enforced: a clue is never given before its prerequisites', async () => {
  const r = await play('h', ['go to the ridge', 'investigate the fissure', 'search the ledgers', 'inspect the siphon']);
  assert.deepEqual(r.state.clues, []);
  assert.equal(r.outs[1].meta.advanced, true);
});

test('long session (400 turns) keeps all invariants and stays bounded', async () => {
  const pool = ['Cultivate', 'Rest', 'inspect the pillar', 'go to the records hall', 'search the ledgers', 'go to the courtyard', 'talk to Lin Yue', 'go to the ridge', 'investigate the fissure', 'wait', 'break through', 'attack Deputy Elder Han', 'go to the plaza', 'say "hello"', 'juggle stones', 'Show me my stats', 'help', 'H', 'what should I do'];
  let state = null, adv = 0, maxSize = 0;
  for (let i = 0; i < 400; i++) {
    const m = pool[(i * 7 + (i >> 2)) % pool.length];
    const r = await story({ campaign: { id: 'h' }, message: m, state, requestId: `long-${String(i).padStart(8, '0')}` });
    assert.equal(r.status, 200, `${i} ${m} ${JSON.stringify(r.body)}`);
    if (r.body.meta.advanced) adv++;
    state = JSON.parse(JSON.stringify(r.body.state));
    const s = state, st = s.stats;
    assert.ok(st.hp >= 0 && st.hp <= st.hpMax && st.qi >= 0 && st.qi <= st.qiMax && st.energy >= 0 && st.energy <= st.energyMax, 'bounds');
    assert.ok(s.memory.length <= 80 && s.timeline.length <= 30 && s.story.recentScenes.length <= 10 && s.quests.length <= 30 && s.inventory.length <= 40);
    assert.equal(s.turn, adv, 'turn == number of advancing actions');
    maxSize = Math.max(maxSize, JSON.stringify(state).length);
  }
  assert.ok(maxSize < 60000, 'state size ' + maxSize);
  assert.ok(state.progression.rank >= 1, 'long play should break through at least once');
});

test('cultivation follows explicit rules', async () => {
  const say = (message, state) => story({ campaign: { id: 'h' }, message, state }).then(r => r.body);
  const early = await say('break through', null);
  assert.equal(early.meta.advanced, false); assert.equal(early.state.progression.rank, 0);
  assert.match(early.narration, /needs full Qi/);

  let state = null, n = 0;
  while (n++ < 60 && !(state && state.stats.qi >= state.stats.qiMax)) {
    const msg = state && state.stats.energy < 8 ? 'rest' : 'Cultivate';
    const b = await say(msg, state); state = b.state;
  }
  assert.equal(state.stats.qi, state.stats.qiMax, 'Qi reaches its cap');
  const full = await say('cultivate', state);
  assert.equal(full.meta.advanced, false); assert.match(full.narration, /bottleneck/i);
  assert.equal(full.state.turn, state.turn);
  while (state.stats.energy < 20) state = (await say('rest', state)).state;   // rest does not change Qi
  const keepQi = state.stats.qi;
  const bt = await say('break through', state);
  assert.equal(bt.meta.advanced, true);
  assert.equal(bt.state.progression.rank, 1);
  assert.equal(bt.state.progression.realm, 'Body Tempering \u2014 Stage 2');
  assert.ok(bt.state.stats.qiMax > state.stats.qiMax && bt.state.stats.hpMax > state.stats.hpMax);
  assert.ok(bt.state.stats.qi < keepQi, 'Qi is spent by a breakthrough');
  assert.equal(bt.state.stats.xp, state.stats.xp + 10);
  // forging a higher stage in the save is rejected as implausible for that turn count
  const forged = JSON.parse(JSON.stringify(bt.state)); forged.progression.rank = 20;
  assert.equal((await story({ campaign: { id: 'h' }, message: 'help', state: forged })).status, 409);
});

test('dead / absent NPCs, travel and world events stay consistent', async () => {
  let state = null;
  for (let i = 0; i < 12; i++) state = (await story({ campaign: { id: 'h' }, message: 'wait', state })).body.state;
  assert.equal(state.npcs.wen.status, 'dead', 'murder event fires at turn 12 unless prevented');
  const t = await story({ campaign: { id: 'h' }, message: 'go to the records hall', state });
  const talk = await story({ campaign: { id: 'h' }, message: 'talk to Wen Ruo', state: t.body.state });
  assert.match(talk.body.narration, /dead/i); assert.equal(talk.body.meta.advanced, false);
  const far = await story({ campaign: { id: 'h' }, message: 'talk to Lin Yue', state });
  assert.match(far.body.narration, /isn't here/); assert.equal(far.body.meta.advanced, false);
});
