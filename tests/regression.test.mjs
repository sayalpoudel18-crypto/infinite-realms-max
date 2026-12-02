import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from './helpers.mjs';

const MSGS = [
  'Try to find out what your roots are',
  'What do you recommend I should do',
  'Find out what your roots are',
  'Story direction: What do I do next then?',
  'I’m confused on what I should be doing',
  'H',
  'Cultivate',
  'Show me my stats',
];
const LEAK = /Resolve this action concretely|something in the world must react/i;

test('exact 8-message regression on a fresh cultivation campaign', async () => {
  const { outs, state } = await play('h', MSGS);
  const intents = outs.map(o => o.meta.intent.type);
  assert.deepEqual(intents, ['ACTION', 'ADVICE', 'ACTION', 'META', 'HELP', 'UNCLEAR', 'ACTION', 'STATS']);
  assert.deepEqual(outs.map(o => o.meta.advanced), [true, false, true, false, false, false, true, false]);
  assert.deepEqual(outs.map(o => o.meta.turn), [1, 1, 2, 2, 2, 2, 3, 3]);
  assert.equal(state.turn, 3, 'final turn must be 3');
  for (const o of outs) assert.ok(!LEAK.test(o.narration), 'internal instruction leaked: ' + o.narration);

  // 1 & 3: two connected clues
  assert.deepEqual(state.clues.slice(0, 2), ['c1', 'c2']);
  assert.match(outs[0].narration, /swallow|star-shaped/i);
  assert.match(outs[2].narration, /second|same star-shaped/i);
  assert.notEqual(outs[0].narration, outs[2].narration);
  // 2: actionable recommendation
  assert.match(outs[1].narration, /Good options right now/);
  assert.ok(outs[1].director.optionsDetail.length >= 2);
  // 4: GM guidance
  assert.match(outs[3].narration, /GM direction/);
  assert.match(outs[3].narration, /fixed answer/i);
  // 5: confusion explains situation, objective, actions
  assert.match(outs[4].narration, /Where things stand/);
  assert.match(outs[4].narration, /Your objective/);
  assert.match(outs[4].narration, /What you can do/);
  // 6: H -> clarification, no action invented
  assert.match(outs[5].narration, /didn't take any action|not sure what you meant/i);
  // 7: cultivate changes real stats
  const before = outs[6].state.stats, prev = outs[5].state.stats;
  assert.ok(before.qi > prev.qi, 'qi rises');
  assert.equal(before.energy, prev.energy - 4);
  assert.equal(before.xp, prev.xp + 1);
  // 8: stats text equals the real state
  const t = outs[7].narration;
  assert.ok(t.includes(`HP: ${state.stats.hp}/${state.stats.hpMax}`));
  assert.ok(t.includes(`Qi: ${state.stats.qi}/${state.stats.qiMax}`));
  assert.ok(t.includes(`Energy: ${state.stats.energy}/${state.stats.energyMax}`));
  assert.ok(t.includes(`XP: ${state.stats.xp}`));
  assert.equal(outs[7].state.rev, outs[6].state.rev, 'stats must not mutate state');
});

test('informational intents never change state at all', async () => {
  const { outs, state } = await play('h', ['Cultivate']);
  const snap = JSON.stringify({ ...state, sig: undefined });
  for (const m of ['Show me my stats', 'help', 'what should I do?', 'What is my inventory', 'who is here', 'asdf', 'Don\'t cultivate', 'Should I cultivate?']) {
    const r = await play('h', [m], state);
    assert.equal(r.outs[0].meta.advanced, false, m);
    assert.equal(JSON.stringify({ ...r.state, sig: undefined }), snap, `state changed by: ${m}`);
  }
  assert.ok(outs.length === 1);
});
