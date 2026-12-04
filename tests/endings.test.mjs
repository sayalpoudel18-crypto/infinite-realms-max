import { test } from 'node:test';
import assert from 'node:assert/strict';
import { call } from './helpers.mjs';
import { WORLDS } from '../api/lib/worlds.js';
import { CUSTOM_GENRES } from '../api/lib/custom.js';

const story = (campaign, message, state, extra = {}) => call('story', { campaign, message, state, ...extra });

/** Plays like a player who always taps the first suggestion, until the story ends (or the cap). */
async function autoplay(campaign, { cap = 40, pickFinale = 0 } = {}) {
  let r = await story(campaign, 'help', null);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  let state = r.body.state, opts = r.body.director.optionsDetail, last = r;
  const seen = [];
  for (let i = 0; i < cap && !last.body.meta.ended; i++) {
    let pick = opts[0];
    if (state.flags.truth) pick = opts.filter(o => o.why.includes('end the story'))[pickFinale] || opts[0];
    last = await story(campaign, pick.message, state);
    assert.equal(last.status, 200, JSON.stringify(last.body));
    state = last.body.state; opts = last.body.director.optionsDetail; seen.push(pick.message);
  }
  return { last, state, seen };
}

for (const id of Object.keys(WORLDS)) {
  for (const f of [0, 1]) {
    test(`campaign ${id}: following the suggestions leads to ending #${f + 1}`, async () => {
      const { last, state, seen } = await autoplay({ id }, { pickFinale: f });
      assert.equal(last.body.meta.ended, true, `never ended. Moves: ${seen.join(' | ')}`);
      assert.match(last.body.narration, /THE END/);
      assert.ok(state.ending && state.flags.ended && state.flags.truth);
      assert.ok(last.body.meta.ending.stars >= 1 && last.body.meta.ending.stars <= 3);
      assert.ok(seen.length <= 14, `took too long: ${seen.length}`);
      // After the ending nothing advances time and only review suggestions remain.
      const after = await story({ id }, 'Rest', state);
      assert.equal(after.body.meta.advanced, false);
      assert.equal(after.body.state.turn, state.turn);
      assert.ok(after.body.director.optionsDetail.every(o => /know|stats/i.test(o.message)));
      // A second finale attempt is refused and does not change the ending.
      const again = await story({ id }, WORLDS[id].finale.options[0].message, state);
      assert.equal(again.body.state.turn, state.turn);
    });
  }
}

test('finale is refused before the truth is known and costs no time', async () => {
  const r = await story({ id: 'h' }, 'Expose Deputy Elder Han before the elders', null);
  assert.equal(r.status, 200);
  assert.equal(r.body.meta.advanced, false);
  assert.equal(r.body.state.turn, 0);
  assert.match(r.body.narration, /not have enough proof/i);
});

test('cultivation: warning Wen Ruo changes the ending, and the suggestions lead the player there', async () => {
  const route = ['Try to find out what your roots are', 'Find out what your roots are', 'Search the ledgers in the Restricted Records Hall', 'Go to Outer Courtyard',
    'Investigate the lantern posts in the courtyard', 'Talk to Lin Yue', 'Go to Star-Fall Ridge', 'Investigate the fissure on Star-Fall Ridge'];
  let state = null, r;
  // Note: c3 needs the plaza clues first, then travel.
  const full = ['Try to find out what your roots are', 'Find out what your roots are', 'Go to Restricted Records Hall', ...route.slice(2)];
  for (const m of full) { r = await story({ id: 'h' }, m, state); state = r.body.state; }
  assert.ok(state.flags.truth, 'truth should be known');
  // From the ridge, with the murder still ahead, a suggestion must point at Wen Ruo's hall.
  assert.ok(r.body.director.optionsDetail.some(o => /Go to Restricted Records Hall/.test(o.message)), JSON.stringify(r.body.director.optionsDetail));
  let s2 = state;
  for (const m of ['Go to Restricted Records Hall', 'Talk to Wen Ruo']) { r = await story({ id: 'h' }, m, s2); s2 = r.body.state; }
  assert.ok(s2.flags.warned);
  const good = await story({ id: 'h' }, 'Expose Deputy Elder Han before the elders', s2);
  assert.equal(good.body.meta.ending.late, false);
  assert.match(good.body.narration, /Wen Ruo stands beside you/);
  // Ignoring Wen until the murder fires gives the late ending instead.
  let s3 = state;
  for (let i = 0; i < 4 && !s3.flags['ev:murder']; i++) { r = await story({ id: 'h' }, 'Rest', s3); s3 = r.body.state; }
  assert.ok(s3.flags['ev:murder'] && !s3.flags.warned);
  const late = await story({ id: 'h' }, 'Expose Deputy Elder Han before the elders', s3);
  assert.equal(late.body.meta.ending.late, true);
  assert.equal(late.body.meta.ending.title, 'Justice, Too Late');
  assert.ok(late.body.meta.ending.stars < good.body.meta.ending.stars);
});

test('tampered endings are rejected', async () => {
  const base = (await story({ id: 'h' }, 'help', null)).body.state;
  for (const patch of [
    { ending: { id: 'expose', late: false, stars: 3, turn: 0 }, flags: { ended: true, truth: true } },
    { flags: { truth: true } },
    { flags: { ended: true } },
  ]) {
    const r = await story({ id: 'h' }, 'help', { ...base, ...patch, flags: { ...base.flags, ...(patch.flags || {}) } });
    assert.equal(r.status, 409, JSON.stringify(patch));
    assert.equal(r.body.code, 'state_implausible');
  }
});

// ----------------------------------------------------------------------------- custom adventures
const cust = (o = {}) => ({ genre: 'Mystery', setting: 'Neon Harbor', hero: 'Rin', companion: 'Sam', goal: 'find my missing brother', ...o });

for (const genre of CUSTOM_GENRES) {
  for (const f of [0, 1]) {
    test(`custom ${genre}: playable start to ending #${f + 1}`, async () => {
      const campaign = { id: 'custom', custom: cust({ genre }) };
      const { last, seen } = await autoplay(campaign, { pickFinale: f });
      assert.equal(last.body.meta.ended, true, `never ended: ${seen.join(' | ')}`);
      assert.ok(seen.length <= 14);
      assert.match(last.body.narration, /THE END/);
    });
  }
}

test('custom: the same inputs rebuild the same world, different inputs give a different campaign id', async () => {
  const a = await story({ id: 'custom', custom: cust() }, 'help', null);
  const b = await story({ id: 'custom', custom: cust() }, 'help', null);
  const c = await story({ id: 'custom', custom: cust({ setting: 'Other Harbor' }) }, 'help', null);
  assert.equal(a.body.state.cid, b.body.state.cid);
  assert.notEqual(a.body.state.cid, c.body.state.cid);
  assert.match(a.body.state.cid, /^c-[0-9a-f]{10}$/);
  // A save cannot be moved into a different custom campaign.
  const moved = await story({ id: 'custom', custom: cust({ setting: 'Other Harbor' }) }, 'help', a.body.state);
  assert.equal(moved.status, 409);
  assert.equal(moved.body.code, 'state_wrong_campaign');
  // ...nor into a built-in one.
  const moved2 = await story({ id: 'h' }, 'help', a.body.state);
  assert.equal(moved2.status, 409);
});

test('custom: input is validated and sanitised', async () => {
  for (const bad of [undefined, null, 'x', [], {}, cust({ genre: 'Western' }), cust({ setting: '' }), cust({ setting: ' ' }), cust({ hero: '' }), cust({ genre: ['Mystery'] })]) {
    const r = await story({ id: 'custom', custom: bad }, 'help', null);
    assert.equal(r.status, 400, JSON.stringify(bad));
    assert.equal(r.body.code, 'invalid_custom');
  }
  const r = await story({ id: 'custom', custom: cust({ setting: '<script>alert(1)</script> **{V}** Harbor', hero: 'Ri`n\\\u0007', companion: 'x'.repeat(500), goal: 'g'.repeat(5000) }) }, 'help', null);
  assert.equal(r.status, 200);
  const text = JSON.stringify(r.body);
  assert.ok(!/<script|\*\*\{V\}|\u0007/.test(text.replace(/\*\*[^*]+\*\*/g, '')), 'markup/template injection must be stripped');
  assert.ok(text.length < 20000);
});

test('custom: hidden truth and clue graph never reach the browser before they are earned', async () => {
  const r = await story({ id: 'custom', custom: cust() }, 'help', null);
  const w = await import('../api/lib/custom.js');
  const world = w.buildCustomWorld(cust());
  const dump = JSON.stringify(r.body).toLowerCase();
  // The villain is a visible character at the start, but the *reason* they matter is not.
  assert.ok(!dump.includes(world.truth.reveal.slice(10, 40).toLowerCase()));
  for (const c of Object.values(world.clues)) assert.ok(!dump.includes(c.text.slice(0, 40).toLowerCase()), 'clue text leaked');
  assert.ok(!dump.includes('unlockedby'));
});

test('worlds endpoint lists custom genres', async () => {
  const r = await call('worlds', undefined, { method: 'GET' });
  assert.deepEqual(r.body.customGenres, CUSTOM_GENRES);
});
