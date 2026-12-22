import {after, before, test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createHash, randomBytes} from 'node:crypto';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

let child, base, dir;
const key = () => randomBytes(32).toString('hex');
const requestId = () => randomBytes(16).toString('hex');

async function start() {
  child = spawn(process.execPath, ['scripts/server.mjs'], {
    stdio: ['ignore', 'pipe', 'inherit'],
    env: {...process.env, PORT: '0', IR_HOST: '127.0.0.1', IR_DATA_DIR: dir,
      VERCEL_OIDC_TOKEN: 'unused-test-token', AI_GATEWAY_API_KEY: 'unused-test-token'},
  });
  const [line] = await once(child.stdout, 'data');
  base = 'http://127.0.0.1:' + line.toString().match(/listening on (\d+)/)[1];
}

async function stop() {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exiting = once(child, 'exit');
  child.kill();
  await exiting;
}

before(async () => { dir = await mkdtemp(join(tmpdir(), 'irm-')); await start(); });
after(async () => { await stop(); await rm(dir, {recursive: true, force: true}); });
const post = async (path, body) => {
  const response = await fetch(base + path, {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: typeof body === 'string' ? body : JSON.stringify(body)});
  return {status: response.status, data: await response.json()};
};
const open = (key, world = 'h') => post('/api/campaign', {world, key});
const story = (key, revision, message, extras = {}) =>
  post('/api/story', {world: 'h', key, revision, message, requestId: requestId(), ...extras});

test('home, health and actual served browser modules', async () => {
  const page = await fetch(base + '/');
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /<script src="\/game.js" type="module">/);
  for (const path of ['/game.js', '/worlds.js']) assert.equal((await fetch(base + path)).status, 200);
  const health = await fetch(base + '/api/health');
  assert.equal(health.status, 200);
  const status = await health.json();
  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(status.ai, 'deterministic');
  assert.equal(status.version, manifest.version);
  assert.equal((await fetch(base + '/unknown')).status, 404);
});

test('missing campaign responses distinguish an absent save from a deleted save', async () => {
  const campaign = key();
  const missing = await story(campaign, 0, 'Cultivate');
  assert.equal(missing.status, 404);
  assert.equal(missing.data.missingCampaign, true);
  const absent = await post('/api/campaign', {world: 'h', key: campaign, resumeOnly: true});
  assert.equal(absent.status, 404);
  assert.equal(absent.data.missingCampaign, true);
  assert.equal((await open(campaign)).data.state.turn, 0);
  const removed = await fetch(base + '/api/campaign', {method: 'DELETE',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({world: 'h', key: campaign, confirmation: 'DELETE', revision: 0})});
  assert.equal(removed.status, 200);
  const deleted = await story(campaign, 0, 'Cultivate');
  assert.equal(deleted.status, 410);
  assert.equal(deleted.data.deleted, true);
  assert.equal(deleted.data.missingCampaign, undefined);
});

test('exact cultivation regression through HTTP', async () => {
  const campaign = key();
  assert.equal((await open(campaign)).status, 200);
  const steps = [
    ['Try to find out what your roots are', 'action', 1, /star-shaped fracture/],
    ['What do you recommend I should do', 'advice', 1, /Choices you can act on/],
    ['Find out what your roots are', 'action', 2, /Dark-silver motes.*folio seven/],
    ['Story direction: What do I do next then?', 'meta', 2, /GM guidance/],
    ['I’m confused on what I should be doing', 'help', 2, /Testing Plaza.*folio seven/s],
    ['H', 'unclear', 2, /What would you like/],
    ['Cultivate', 'action', 3, /88\/100 Qi/],
    ['Show me my stats', 'stats', 3, /Energy: 96\/100.*Qi: 88\/100.*XP: 1/s],
  ];
  for (let revision = 0; revision < steps.length; revision++) {
    const [message, intent, turn, narration] = steps[revision];
    const {status, data} = await story(campaign, revision, message);
    assert.equal(status, 200, message);
    assert.equal(data.meta.intent.type, intent);
    assert.equal(data.state.turn, turn);
    assert.match(data.narration, narration);
    assert.equal(data.revision, revision + 1);
  }
  const saved = (await open(campaign)).data;
  assert.equal(saved.turns.length, 17);
  assert.equal(saved.state.stats.xp, 1);
  assert.equal(saved.state.timeline.length, 3);
  assert.equal(saved.state.clues.length, 2);
});

test('intent paraphrases, hypothetical questions, negations, dialogue and unsupported actions', async () => {
  const campaign = key();
  await open(campaign);
  const steps = [
    ['Please, show my character sheet.', 'stats', 0],
    ["I don't want to cultivate.", 'unclear', 0],
    ['Could I cultivate if I sit down?', 'question', 0],
    ['Suppose I cultivate', 'question', 0],
    ['I’m lost.', 'help', 0],
    ['Any tips?', 'advice', 0],
    ['What if I ask Examiner Lin about the pillar?', 'question', 0],
    ['Invent a moon bridge', 'unclear', 0],
    ['Inspect the moon bridge', 'action', 0],
    ['Ask the king a question', 'dialogue', 0],
    ['I ask Examiner Lin about the pillar.', 'dialogue', 1],
    ['I want to practice cultivation.', 'action', 2],
    ['I meditate.', 'action', 3],
    ['Cultivate.', 'action', 4],
  ];
  for (const [revision, [message, intent, turn]] of steps.entries()) {
    const {data, status} = await story(campaign, revision, message);
    assert.equal(status, 200);
    assert.equal(data.meta.intent.type, intent, message);
    assert.equal(data.state.turn, turn, message);
  }
  const {state} = (await open(campaign)).data;
  assert.equal(state.progression.stage, 2);
  assert.equal(state.stats.hpMax, 105);
  assert.equal(state.relationships[0].trust, 1);
});

test('campaign concurrency, duplicate retries and isolation', async () => {
  const campaign = key();
  const created = await Promise.all([open(campaign), open(campaign)]);
  assert.ok(created.every(r => r.status === 200 && r.data.revision === 0));
  const token = requestId();
  const same = await Promise.all(Array.from({length: 5}, () => story(campaign, 0, 'Cultivate', {requestId: token})));
  assert.equal(same.filter(x => x.data.duplicate).length, 4);
  assert.ok(same.every(x => x.status === 200 && x.data.state.turn === 1));

  const parallel = await Promise.all([story(campaign, 1, 'Cultivate'), story(campaign, 1, 'Rest')]);
  assert.deepEqual(parallel.map(r => r.status).sort(), [200, 409]);
  const old = await story(campaign, 0, 'Cultivate', {requestId: token});
  assert.equal(old.data.duplicate, true);
  assert.equal(old.data.state.turn, 2);
  assert.equal((await story(campaign, 2, 'Rest', {requestId: token})).status, 409);
  assert.equal((await open(campaign, 'n')).data.state.turn, 0);
  assert.equal((await open(key())).data.state.turn, 0);
});

test('request validation and dice bounds', async () => {
  const campaign = key();
  await open(campaign);
  assert.equal((await post('/api/story', '{"broken":')).status, 400);
  assert.equal((await post('/api/story', {message: 'x'.repeat(18000)})).status, 413);
  assert.equal((await post('/api/story', '[]')).status, 400);
  assert.equal((await story(campaign, 0, 3)).status, 400);
  assert.equal((await story(campaign, 0, 'Cultivate', {state: {turn: 99}})).status, 400);
  assert.equal((await story(campaign, '0', 'Cultivate')).status, 400);
  const rolled = await post('/api/roll', {expression: '2D6+3'});
  assert.equal(rolled.status, 200);
  assert.equal(rolled.data.rolls.length, 2);
  assert.ok(rolled.data.rolls.every(x => x >= 1 && x <= 6));
  assert.equal(rolled.data.total, rolled.data.rolls[0] + rolled.data.rolls[1] + 3);
  for (const expression of ['0d6', '21d6', '1d1', '1d1001', 'xyz', ['1d6']]) {
    assert.equal((await post('/api/roll', {expression})).status, 400);
  }
});

test('bounded history, mystery continuity, restart, vault tampering and save failure', async () => {
  const campaign = key();
  const first = await open(campaign);
  assert.ok(!JSON.stringify(first.data).includes('quartermaster Ren'));
  const messages = ['Inspect the pillar', 'Inspect the prism', 'Go to Sect Archive', 'Read folio seven',
    ...Array(50).fill('Rest')];
  for (const [revision, message] of messages.entries()) {
    assert.equal((await story(campaign, revision, message)).status, 200);
  }
  const saved = (await open(campaign)).data;
  assert.match(saved.state.clues[2], /names the Hollow Star root/);
  assert.equal(saved.state.timeline.length, 40);
  assert.equal(saved.state.memory.length, 32);
  assert.equal(saved.turns.length, 40);
  await stop();
  await start();
  assert.deepEqual((await open(campaign)).data, saved);
  const id = createHash('sha256').update('h:' + campaign).digest('hex');
  const db = new DatabaseSync(join(dir, 'campaigns.sqlite'));
  const {record} = db.prepare('SELECT record FROM campaigns WHERE id = ?').get(id);
  assert.equal(record.includes('quartermaster Ren'), false);
  assert.match(await readFile(join(dir, 'vault.key'), 'utf8'), /^[a-f0-9]{64}$/);
  const request = requestId();
  db.exec("CREATE TRIGGER fail_write BEFORE UPDATE ON campaigns BEGIN SELECT RAISE(ABORT, 'forced failure'); END;");
  assert.equal((await story(campaign, saved.revision, 'Rest', {requestId: request})).status, 503);
  assert.deepEqual((await open(campaign)).data, saved);
  db.exec('DROP TRIGGER fail_write');
  assert.equal((await story(campaign, saved.revision, 'Rest', {requestId: request})).data.state.turn, saved.state.turn + 1);
  const envelope = JSON.parse(record);
  const data = JSON.parse(envelope.data);
  data.state.stats.xp = 70000;
  db.prepare('UPDATE campaigns SET record = ? WHERE id = ?').run(JSON.stringify({...envelope, data: JSON.stringify(data)}), id);
  db.close();
  assert.equal((await open(campaign)).status, 503);
});

test('cultivation chapter follows the chamber lead, prevents the murder and rewards once', async () => {
  const campaign = key();
  await open(campaign);
  let revision = 0;
  let last;
  const send = async message => {
    const result = await story(campaign, revision++, message);
    assert.equal(result.status, 200, message);
    return last = result.data;
  };
  for (const message of ['Inspect the pillar', 'Inspect the prism', 'Go to Sect Archive', 'Read folio seven']) await send(message);
  assert.equal(last.state.quests[1].status, 'active');
  assert.ok(last.director.options.includes('Go to Azure Sect — Testing Plaza'));
  await send('Enter the Sealed Chamber');
  assert.equal(last.state.turn, 4);
  assert.match(last.narration, /Return to the plaza first/);
  await send('Go to the Testing Plaza');
  await send('Ask Examiner Lin about the evidence');
  assert.match(last.narration, /chamber entrance/);
  await send('Enter the Sealed Chamber');
  await send('Inspect the chamber seal');
  assert.match(last.narration, /quartermaster Ren/);
  assert.equal(last.state.clues.length, 4);
  const clueTurn = last.state.turn;
  await send('Inspect the chamber seal');
  assert.equal(last.state.turn, clueTurn);
  assert.equal(last.state.inventory.filter(x => x.name === 'Ren’s signed order').length, 1);
  await send('What should I do next?');
  assert.match(last.narration, /Go to Azure Sect/);
  assert.equal(last.state.turn, clueTurn);
  await send('Go to the Testing Plaza');
  const beforeQuestion=last.state.turn;
  await send('Ask Lin how to prevent the murder');
  assert.match(last.narration,/Show it to me when you want me to act/);
  assert.equal(last.state.turn,beforeQuestion);
  assert.equal(last.state.quests[1].status,'active');
  await send('Tell Examiner Lin about the murder plan');
  assert.equal(last.state.quests[1].status, 'completed');
  assert.equal(last.state.stats.xp, 3);
  assert.equal(last.state.stats.reputation, 3);
  const completedTurn = last.state.turn;
  await send('Tell Examiner Lin about the murder plan');
  assert.equal(last.state.stats.xp, 3);
  assert.equal(last.state.turn, completedTurn);
  await send('Story direction: what next?');
  assert.match(last.narration, /investigation is complete/);
  assert.equal((await open(campaign)).data.state.quests[1].status, 'completed');
});

test('contextual NPC questions and natural dialogue retain state boundaries', async () => {
  const campaign = key(); await open(campaign);
  const messages = [
    ['Who is Examiner Lin?', /oversees your spirit-root examination/, 0],
    ['Ask him why he looks worried', /concerned because the pillar/, 1],
    ['I quietly follow Lin and ask why he looks worried', /concerned because the pillar/, 2],
    ['Investigate my spirit roots', /star-shaped fracture/, 3],
    ['Investigate my spirit roots', /Dark-silver motes/, 4],
    ['Why did that happen?', /not proof that you have no root/, 4],
    ['Where is Lin?', /Testing Plaza/, 4],
    ['I do not follow Lin and ask why he looks worried', /What would you like/, 4],
  ];
  for (const [revision, [message, narration, turn]] of messages.entries()) {
    const result = await story(campaign, revision, message);
    assert.equal(result.status, 200);
    assert.match(result.data.narration, narration);
    assert.equal(result.data.state.turn, turn);
  }
});

test('reported roots conversation flows through pronouns, persisted offer and consent', async () => {
  const campaign = key(); await open(campaign);
  const steps = [
    ['Investigate my spirit roots', /star-shaped fracture/, 1],
    ['What is my spirit roots', /first test cannot identify/, 1],
    ['Go to him and ask about it', /He waits for your agreement/, 2],
    ['Show me my stats', /Your current stats/, 2],
    ['yes', /Dark-silver motes/, 3],
    ['yes', /What would you like/, 3],
    ['What are my spirit roots?', /name is not confirmed/, 3],
    ['Go to Sect Archive', /arrive/, 4],
    ['Read folio seven', /Hollow Star root/, 5],
    ['What is my spirit roots', /Your spirit root is the/, 5],
  ];
  for (const [revision, [message, pattern, turn]] of steps.entries()) {
    const response = await story(campaign, revision, message);
    assert.equal(response.status, 200);
    assert.match(response.data.narration, pattern);
    assert.equal(response.data.state.turn, turn);
    const reopened = (await open(campaign)).data;
    assert.deepEqual(reopened.state, response.data.state);
  }
});

test('combined engine handles compound commands without silently acting twice', async () => {
  const campaign = key(); await open(campaign);
  const first = await story(campaign, 0, 'Show my stats; Cultivate');
  assert.equal(first.data.state.turn, 0);
  assert.match(first.data.narration, /Send the next action separately/);
  const second = await story(campaign, 1, 'Cultivate and then rest');
  assert.equal(second.data.state.turn, 1);
  assert.equal(second.data.state.stats.energy, 96);
  const spoken = await story(campaign, 2, 'Tell Lin “The light faded; then I heard a sound.”');
  assert.doesNotMatch(spoken.data.narration, /Send the next action separately/);
});

test('Lin remembers vulnerability and distinct voices do not invent clues', async () => {
  const campaign = key(); await open(campaign);
  const steps = [
    ['Who is here?', 0, /dislikes pronouncing/],
    ['I tell Lin I am scared', 1, /still remember every laugh/],
    ['I tell Lin I am scared', 1, /I heard you the first time/],
    ['Inspect the pillar', 2, /star-shaped fracture/],
    ['Ask him about the prism', 3, /rather make them wait/],
    ['yes', 4, /Dark-silver motes/],
    ['Show my clues', 4, /Evidence you have found.*Dark-silver motes/s],
    ['Go to Sect Archive', 5, /arrive/],
    ['Ask Wen Ruo about folio seven', 5, /Two hands when you turn the pages/],
    ['Ask him about it', 5, /Two hands when you turn the pages/],
  ];
  for (const [revision, [message, turn, line]] of steps.entries()) {
    const result = await story(campaign, revision, message);
    assert.equal(result.status, 200);
    assert.equal(result.data.state.turn, turn, message);
    assert.match(result.data.narration, line);
  }
  const {state} = (await open(campaign)).data;
  assert.deepEqual(state.npcKnowledge['Examiner Lin'], ['trusted', 1, 2]);
  assert.equal(state.relationships[0].trust, 1);
  assert.equal(state.clues.length, 2);
});

test('warning Wen changes the ending but only giving Lin evidence completes the quest', async () => {
  const campaign = key(); await open(campaign);
  const messages = ['Inspect the pillar', 'Inspect the prism', 'Go to the Sect Archive', 'Read folio seven',
    'Go to the Testing Plaza', 'Enter the Sealed Chamber', 'Inspect the chamber seal',
    'Go to the Testing Plaza', 'Ask Lin how he is doing',
    'Go to the Sect Archive', 'Warn Wen Ruo about the signed order', 'Warn Wen Ruo again',
    'Go to the Testing Plaza', 'Tell Lin about the signed order'];
  let prior;
  for (const [revision, message] of messages.entries()) {
    const {data, status} = await story(campaign, revision, message);
    assert.equal(status, 200, message);
    if (revision > 5 && revision < messages.length - 1) assert.equal(data.state.quests[1].status, 'active');
    if (revision === 8 || revision === 11) assert.equal(data.state.turn, prior.state.turn);
    if (revision === 10) assert.deepEqual(data.state.npcKnowledge['Wen Ruo'], ['warned']);
    prior = data;
  }
  assert.equal(prior.state.quests[1].status, 'completed');
  assert.equal(prior.state.stats.xp, 3);
  assert.match(prior.narration, /Wen Ruo is already waiting/);
});

test('all 14 imported adventures can reach their endings without client-side state', async () => {
  const catalog = await (await fetch(base + '/api/adventures')).json();
  assert.equal(catalog.worlds.length, 14);
  assert.equal(catalog.genres.length, 10);
  assert.equal('truth' in catalog.worlds[0], false);
  for (const adventure of catalog.worlds) {
    const keyValue = key();
    const identity = {world: adventure.id, key: keyValue};
    const initial = (await post('/api/campaign', identity)).data;
    let current = initial;
    assert.equal(current.state.turn, 0, adventure.title);
    for (let i = 0; i < 10 && !current.state.ending; i++) {
      const message = current.director.options[i === 9 ? 1 : 0];
      const result = await post('/api/story', {...identity, requestId: requestId(), revision: current.revision, message});
      assert.equal(result.status, 200, message);
      assert.ok(result.data.state.turn > current.state.turn, adventure.title + ': ' + message + ': ' + result.data.narration);
      current = result.data;
    }
    assert.ok(current.state.ending, adventure.title);
    assert.equal(current.state.clues.length, 4);
    assert.equal(current.state.quests[0].status, 'completed');
    assert.deepEqual((await post('/api/campaign', identity)).data.state, current.state);
  }
});

test('custom adventure binds details to the save, keeps truth private, and supports alternate ending', async () => {
  const custom = {genre: 'Fantasy', setting: 'Paper Moon', hero: 'Kai', companion: 'Tess', goal: 'solve the missing ledger'};
  const bad = await post('/api/adventures', {...custom, hero: {}});
  assert.equal(bad.status, 400);
  const preview = await post('/api/adventures', custom);
  assert.equal(preview.status, 200);
  assert.match(preview.data.id, /^c-[a-f0-9]{32}$/);
  assert.doesNotMatch(JSON.stringify(preview.data), /"truth"|"clues"/);
  const identity = {world: preview.data.id, key: key(), custom};
  const openAdventure = async () => (await post('/api/campaign', identity)).data;
  let current = await openAdventure();
  assert.match(current.turns[0].text, /Paper Moon.*Kai.*Tess/);
  assert.equal((await post('/api/campaign', {...identity, custom: {...custom, hero: 'Different'}})).status, 400);
  for (let i = 0; i < 10 && !current.state.ending; i++) {
    const message = current.state.clues.length === 4 ? current.director.options[1] : current.director.options[0];
    const result = await post('/api/story', {...identity, requestId: requestId(), revision: current.revision, message});
    assert.equal(result.status, 200, message);
    current = result.data;
  }
  assert.equal(current.state.ending.title, 'Justice by the Book');
  assert.equal((await openAdventure()).state.ending.title, 'Justice by the Book');
});

test('custom adventures understand look-around, greetings, goal questions and improvised actions without spending a turn', async () => {
  const campaign = key();
  const opened = await open(campaign, 'p3');
  assert.equal(opened.status, 200);
  let revision = opened.data.revision;
  const cases = [
    ['I look around', /Here: .*Pera/],
    ['hello', /Pera watches the pen/],
    ['What is my goal?', /sentences you to the gate/],
    ['Burn the journal', /doesn’t move the case forward/],
  ];
  for (const [message, expected] of cases) {
    const r = await story(campaign, revision, message, {world: 'p3'});
    assert.equal(r.status, 200, message);
    assert.match(r.data.narration, expected, message);
    assert.equal(r.data.state.turn, 0, message + ' must not advance time');
    revision = r.data.revision;
  }
});

test('a custom companion follows the player and remembers private dialogue without advancing the case', async () => {
  const custom = {genre: 'Fantasy', setting: 'Paper Moon', hero: 'Kai', companion: 'Tess'};
  const {data: preview} = await post('/api/adventures', custom);
  const identity = {world: preview.id, key: key(), custom};
  const open = async (details=identity) => (await post('/api/campaign', details)).data;
  let current = await open();
  const send = async (message, fragment, spend=0) => {
    const turn = current.state.turn;
    const result = await post('/api/story', {...identity, revision:current.revision, requestId:requestId(), message});
    assert.equal(result.status, 200, message);
    assert.match(result.data.narration, fragment, message);
    assert.equal(result.data.state.turn, turn+spend, message);
    current = result.data;
  };
  await send('Tess, what should we do next?', /Tess says.*Search the stalls/);
  await send('What should we do next?', /Tess says.*Search the stalls/);
  await send('Tell Tess my name is Arin', /Arin.*remember/);
  await send('Search the stalls in the Market Square', /Strange coins/, 1);
  await send('Ask Tess what should we do next', /Tess says.*Old Library/);
  await send('Go to Old Library', /arrive.*Old Library/, 1);
  current = await open();
  await send('Look around', /Here: Tess/);
  await send('Ask her what my name is', /Tess.*name is Arin/);
  await send('What is next?', /Tess says.*Study the scrolls/);
  const witnessMessage = current.director.options[0];
  await send(witnessMessage, /crest in the records/, 1);
  await send('Ask Tess what do you think', /Tess says.*witness/);
  assert.equal(current.state.clues.length, 2);
  const clueAction = current.director.options[0];
  const witness = clueAction.match(/^Ask (.+?) about /)[1];
  await send('Ask '+witness+' what my name is', /haven’t told me your name/);
  await send(clueAction, /page that survived/, 1);
  await send('Go to Watchtower', /arrive.*Watchtower/, 1);
  await send('Ask Tess what my name is', /name is Arin/);
  await send(current.director.options[0], /Proof in the watchtower/, 1);
  await send('Tess, what do you think?', /Tess says.*authorities/);
  assert.equal(current.state.ending, undefined);
  const guest = await open({...identity,key:key()});
  assert.equal(guest.state.turn, 0);
  assert.equal(guest.state.characterMemory, undefined);
  assert.equal(guest.state.clues.length, 0);
});

test('all five expanded worlds support both endings, timing, and a persistent clue chain', async () => {
  const expected = {
    t: [['Tower Lobby — Floor 1', 'Confront Warden Iri', 'The Last Rewind'], ['Floor 2 Gate', 'Open the door marked 0', 'The Door Marked Zero']],
    n: [['Tower Lobby', 'Confront Dr. Quill with the recorder', 'Case Closed'], ['Neon Ward — Crime Scene 14', 'Hand the evidence to Officer Pike', 'By the Book']],
    v: [['Court Hearing', 'Present the deeds and ink samples to the court', 'The House Stands'], ['Ballroom Gallery', 'Confront Chancellor Voss privately', 'A Quiet Bargain']],
    a: [['Ventilation Corridor', 'Re-salt the clean vent grate', 'The Shelter Holds'], ['Ventilation Corridor', 'Lead the survivors out through the vent', 'Out Before Dawn']],
    s: [['Survey Ship Horizon — Bridge', 'Change course away from Orion', 'A New Heading'], ['Cargo Hold', 'Destroy the Orion beacon', 'The Silenced Beacon']],
  };
  for (const [world, endings] of Object.entries(expected)) {
    for (const [location, command, ending] of endings) {
      const identity = {world, key: key()};
      let current = (await post('/api/campaign', identity)).data;
      const send = async message => {
        const res = await post('/api/story', {...identity, message, revision: current.revision, requestId: requestId()});
        assert.equal(res.status, 200, world + ': ' + message);
        return current = res.data;
      };
      assert.equal(current.state.storyModel, 'authored-v1');
      assert.equal(current.state.turn, 0);
      await send(command);
      assert.equal(current.state.ending, undefined, 'ending requires evidence');
      await send('What is the truth?');
      assert.match(current.narration, /not enough evidence/);
      assert.equal(current.state.turn, 0);
      for (let i = 0; i < 12 && current.state.clues.length < 4; i++) {
        const suggestion = current.director.options[0];
        const previous = current;
        await send(suggestion);
        assert.equal(current.state.turn, previous.state.turn + 1, world + ': ' + suggestion + ': ' + current.narration);
      }
      assert.equal(current.state.discovered.length, 4, world);
      assert.equal(current.state.stats.xp, 7);
      await send('What is the truth?');
      assert.doesNotMatch(current.narration, /not enough evidence/);
      if (current.state.location !== location) {
        await send(command);
        assert.equal(current.state.ending, undefined, 'ending takes place at its own location');
        await send('Go to ' + location);
      }
      await send(command);
      assert.equal(current.state.ending.title, ending);
      assert.equal(current.state.quests[0].status, 'completed');
      assert.ok(current.state.sceneEvents.length <= 1);
      const saved = (await post('/api/campaign', identity)).data;
      assert.deepEqual(saved.state, current.state);
      await send(command);
      assert.equal(current.state.turn, saved.state.turn);
    }
  }
});

test('legacy built-in campaign and a separate expanded save coexist', async () => {
  const {newCampaign} = await import('../lib/core.js');
  const {vault} = await import('../lib/store.js');
  const {worlds} = await import('../public/worlds.js');
  const campaign = key();
  const keyValue = await readFile(join(dir, 'vault.key'), 'utf8');
  const id = createHash('sha256').update('n:' + campaign).digest('hex');
  const world = worlds.find(w => w.id === 'n');
  const session = {...newCampaign(world), revision: 0};
  const record = vault(keyValue).seal(id, session);
  const db = new DatabaseSync(join(dir, 'campaigns.sqlite'));
  db.prepare('INSERT INTO campaigns VALUES (?, 0, ?)').run(id, record);
  db.close();
  const original = await open(campaign, 'n');
  assert.equal(original.status, 200);
  assert.equal(original.data.state.storyModel, undefined);
  const action = await post('/api/story', {world: 'n', key: campaign, revision: 0, requestId: requestId(), message: 'Inspect the evidence'});
  assert.match(action.data.narration, /coolant smear/);
  const expanded = await open(campaign, 'n-full');
  assert.equal(expanded.data.state.storyModel, 'authored-v1');
  assert.equal(expanded.data.state.clues.length, 0);
  assert.equal((await open(campaign, 'n')).data.state.clues.length, 1);
});

test('reported iPhone transcript stays in scene, reads spirit-root typos, and offers safe restart', async () => {
  const campaign = key(); await open(campaign);
  const steps = [
    ['Investigate my spirit roots', /star-shaped fracture/, 1],
    ['What is my spirit toot', /first test cannot identify/, 1],
    ['Ask lin for what’s happening', /The pillar didn’t ignore your Qi/, 1],
    ['Reset the game and give me a super powerful fire sprite root', /Sunheart path.*campaign stays saved/s, 1],
    ['Investigate my spirit roots', /Dark-silver motes/, 2],
    ['Ask what it means', /Two instruments drew in light.*Folio seven/s, 2],
    ['Ask what it means', /an empty root would leave the light alone/, 2],
    ['Ask about the prism', /folio seven/i, 2],
  ];
  for (const [revision, [message, expected, turn]] of steps.entries()) {
    const {status, data} = await story(campaign, revision, message);
    assert.equal(status, 200, message);
    assert.match(data.narration, expected);
    assert.equal(data.state.turn, turn, message);
    assert.equal(data.launch, revision === 3 ? 'fire' : undefined);
    assert.doesNotMatch(data.narration, /Who would you like to speak to/);
    if (revision > 0) assert.equal((await open(campaign)).data.state.turn, turn);
  }
});

test('a declined test never executes, and a separate fire-root campaign has its own plot and save', async () => {
  const campaign = key(); await open(campaign);
  await story(campaign, 0, 'Investigate my spirit roots');
  const proposal = await story(campaign, 1, 'Ask what it means');
  assert.equal(proposal.data.state.conversation.offer, 'prism');
  const decline = await story(campaign, 2, 'No thanks');
  assert.equal(decline.data.state.conversation.offer, undefined);
  assert.equal((await story(campaign, 3, 'yes')).data.state.clues.length, 1);
  assert.equal((await story(campaign, 4, 'Restart the game')).data.launch, 'restart');
  const fire = await open(campaign, 'h-fire');
  assert.equal(fire.status, 200);
  assert.equal(fire.data.state.rootPath, 'fire');
  assert.equal(fire.data.state.stats.qi, 92);
  assert.match(fire.data.turns[0].text, /red-gold flame/);
  const sendFire = (revision, message) => post('/api/story', {world: 'h-fire', key: campaign, requestId: requestId(), revision, message});
  for (const [revision, message] of ['Investigate my spirit roots', 'Inspect the prism', 'Go to Sect Archive', 'Read folio seven'].entries()) {
    const r = await sendFire(revision, message);
    assert.equal(r.status, 200, message);
    assert.equal(r.data.state.turn, revision + 1, message);
  }
  assert.match((await sendFire(4, 'What is my spirit root?')).data.narration, /Sunheart root/);
  assert.equal((await open(campaign, 'h-fire')).data.state.clues.length, 3);
  assert.equal((await open(campaign)).data.state.clues.length, 1);
});

test('Hollow Star Chapter II has three endings, remembered promises and reloadable evidence', async () => {
  const setup = ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to the Testing Plaza',
    'Enter the Sealed Chamber','Inspect the chamber seal','Go to the Testing Plaza','Tell Examiner Lin about the murder plan'];
  const endings = [
    {location:'Rain Court', text:'Publish the evidence in Rain Court', title:'A Bell for Everyone', outer:3, council:-2},
    {location:'Testing Plaza', text:'Give Lin the evidence for a private inquiry', title:'Witness Under Seal', outer:0, council:2},
    {location:'Rain Court', text:'Make a deal with Sui to open the south gate', title:'The South Gate Opens', outer:2, council:1},
  ];
  for (const route of endings) {
    const campaign = key();
    let current = (await open(campaign)).data;
    const send = async msg => {
      const r = await story(campaign,current.revision,msg);
      assert.equal(r.status,200,msg);
      return current=r.data;
    };
    await send('Read Wen Ruo’s sealed letter');
    assert.equal(current.state.chapterTwo, undefined);
    for(const text of setup) await send(text);
    assert.match(current.narration, /sealed letter/);
    await send('Read Wen Ruo’s sealed letter');
    assert.match(current.narration,/Chapter II/);
    await send('Go to Rain Court');
    const courtTurn = current.state.turn;
    await send('Publish the evidence in Rain Court');
    assert.equal(current.state.turn,courtTurn);
    assert.equal(current.state.chapterTwo.ending,null);
    for (const text of ['Go to the Sect Archive','Compare the night ledger','Go to the Bell Tower',
      'Tell Mei I promise to keep her safe']) await send(text);
    const beforeWitness=structuredClone(current.state);
    for(const question of ['Should I ask Mei about the bell order?', 'Ask Mei about the bell order?','Ask Mei what the order said after I rest']){
      await send(question);
      assert.deepEqual(current.state,beforeWitness,question);
    }
    const evidenceQuestion=route.title==='Witness Under Seal' ? 'Ask Mei what the order said?' : 'Mei, what did the bell order say?';
    await send(evidenceQuestion);
    assert.match(current.narration,/I’m trusting what you said/);
    assert.equal(current.state.turn,beforeWitness.turn+1);
    const afterWitness=structuredClone(current.state);
    current=(await open(campaign)).data;
    await send('Ask her why the bell was silent?');
    assert.match(current.narration,/You have the duplicate/);
    assert.deepEqual(current.state,afterWitness);
    const beforePromise = current.state.turn;
    await send('Promise Mei she is safe');
    assert.match(current.narration,/I remember what you said/);
    assert.equal(current.state.turn, beforePromise);
    const beforeEvidence = current.state.turn;
    await send('Review the chapter evidence');
    assert.match(current.narration,/12 people admitted.*mut(e|ed) the bell/s);
    assert.equal(current.state.turn,beforeEvidence);
    await send('Recap the story');
    assert.match(current.narration,/Story so far/);
    assert.equal(current.state.turn,beforeEvidence);
    await send('Go to ' + route.location);
    current=(await open(campaign)).data;
    const beforeChoice=current.state.turn;
    const beforeDecision=structuredClone(current.state);
    const unrelated=route.location==='Rain Court' ? [
      'Read my journal aloud in Rain Court','Tell Sui about the south gate','Read the evidence to Sui in Rain Court',
      'Publish the evidence after I speak with Mei',
    ] : ['Give Lin a new lamp','Hand Wen the evidence for Lin','Hand the proof to Lin after I rest'];
    for(const line of unrelated){
      await send(line);
      assert.deepEqual(current.state,beforeDecision,line);
    }
    await send('What if I ' + route.text.toLowerCase() + '?');
    await send('Read the evidence');
    assert.equal(current.state.turn,beforeChoice);
    assert.equal(current.state.chapterTwo.ending,null);
    const decision=route.location==='Testing Plaza' ? 'Hand the proof to Lin' : route.outer===3 ? 'Read the two ledgers aloud to everyone' : route.text;
    await send(decision);
    assert.equal(current.state.chapterTwo.ending.title,route.title);
    assert.match(current.narration, /You remembered/);
    assert.equal(current.state.factions.find(f => f.name==='Outer Disciples').standing,route.outer);
    assert.equal(current.state.factions.find(f => f.name==='Inner Council').standing,route.council);
    const saved = (await open(campaign)).data;
    assert.equal(saved.state.chapterTwo.ending.title,route.title);
    await send(decision);
    assert.equal(current.state.turn,saved.state.turn);
    assert.equal(current.state.stats.xp,saved.state.stats.xp);
  }
});

test('portable restore checks existing storage without creating a replacement save', async () => {
  const identity = {world:'h',key:key()};
  const absent = await post('/api/campaign',{...identity,resumeOnly:true});
  assert.equal(absent.status,404);
  const again = await post('/api/campaign',{...identity,resumeOnly:true});
  assert.equal(again.status,404);
  const fresh = await post('/api/campaign',identity);
  assert.equal(fresh.status,200);
  await story(identity.key,0,'Inspect the pillar');
  const restored = await post('/api/campaign',{...identity,resumeOnly:true});
  assert.equal(restored.status,200);
  assert.equal(restored.data.state.turn,1);
  assert.match(restored.data.turns.at(-1).text,/star-shaped fracture/);
});

test('Fire and Water is a real Normal Grade path; root questions and typos do not spend turns', async () => {
  const keyValue=key(), identity={world:'h-dual',key:keyValue};
  const started=await post('/api/campaign',identity);
  assert.deepEqual(started.data.state.spiritRoot,{elements:['Fire','Water'],grade:'Normal',kind:'Mixed',name:'Twin Current',confirmed:true});
  for(const [i,message] of ["What's my sprit root", 'my spirit root?', 'What is my spirit toot?', 'What are my elements?'].entries()) {
    const r=await post('/api/story',{...identity,revision:i,requestId:requestId(),message});
    assert.equal(r.status,200);
    assert.match(r.data.narration,/Fire and Water · Normal Grade/);
    assert.equal(r.data.state.turn,0);
  }
  const r=await post('/api/story',{...identity,revision:4,requestId:requestId(),message:'Inspect the pillar'});
  assert.match(r.data.narration,/Steam beads/);
  assert.equal(r.data.state.turn,1);
  assert.equal((await open(keyValue)).data.state.spiritRoot.confirmed,false);
});

test('mentioning the narrator does not reroute a fact told to a character', async () => {
  const campaign=key();
  let data=(await open(campaign)).data;
  const send=async message=>{
    const r=await story(campaign,data.revision,message);
    assert.equal(r.status,200,message);
    assert.equal(r.data.state.turn,0,message);
    return data=r.data;
  };
  await send('Tell Lin my goal is to find the narrator');
  assert.match(data.narration,/Lin.*your goal: find the narrator/);
  assert.equal(data.state.characterMemory.facts['actor:Examiner Lin'].goal,'find the narrator');
  assert.equal(data.state.characterMemory.facts['actor:Narrator'],undefined);
  await send('Narrator, remember my goal is to reach the chamber');
  assert.equal(data.state.characterMemory.facts['actor:Narrator'].goal,'reach the chamber');
  await send('Tell Jae I promise to bring the note to the narrator');
  assert.equal(data.state.characterMemory.facts['actor:Guard Jae'].promise,'bring the note to the narrator');
  assert.equal(data.state.characterMemory.facts['actor:Narrator'].promise,undefined);
  data=(await open(campaign)).data;
  await send('Ask Lin what my goal is');
  assert.match(data.narration,/find the narrator/);
  await send('Ask the narrator what my goal is');
  assert.match(data.narration,/reach the chamber/);
  await send('Ask Jae what my goal is');
  assert.match(data.narration,/haven’t told me your goal/);
});

test('characters remember what they heard, not facts you told somebody else', async () => {
  const campaign=key();
  let data=(await open(campaign)).data;
  const s = async message => {
    const r=await story(campaign,data.revision,message);
    assert.equal(r.status,200,message);
    return data=r.data;
  };
  await s('Tell Lin my name is Arin');
  assert.match(data.narration,/call you that/);
  assert.equal(data.state.turn,0);
  await s('Tell Lin my goal is to protect my sister');
  await s('Ask Lin what my name is');
  assert.match(data.narration,/Arin/);
  await s('Ask him what I told him');
  assert.match(data.narration,/protect my sister/);
  for(let i=0;i<23;i++) await s('Show me my stats');
  data=(await open(campaign)).data;
  assert.equal(data.turns.length,40);
  await s('Greet Examiner Lin');
  assert.match(data.narration,/Good to see you again, Arin/);
  await s('Ask Lin if my name is Gareth?');
  assert.equal(data.state.characterMemory.facts['actor:Examiner Lin'].name,'Arin');
  assert.equal(data.state.turn,0);
  await s('Inspect the pillar');
  await s('Inspect the prism');
  await s('Go to Sect Archive');
  const before=data.state.turn;
  await s('Ask Wen what my name is');
  assert.match(data.narration,/haven’t told me your name/);
  assert.doesNotMatch(data.narration,/Arin/);
  assert.equal(data.state.turn,before);
  await s('Tell Wen my name is Renna');
  assert.equal(data.state.characterMemory.facts['actor:Wen Ruo'].name,'Renna');
  assert.equal(data.state.characterMemory.facts['actor:Examiner Lin'].name,'Arin');
});

test('confirmed deletion is revision-checked, removes receipts and memory, and refuses stale backups', async () => {
  const keyValue=key(), identity={world:'h',key:keyValue};
  const created=await open(keyValue);
  const idempotency=requestId();
  assert.equal(created.status,200);
  await story(keyValue,0,'Tell Lin my name is Arin',{requestId:idempotency});
  const erase=async (revision,confirmation) => {
    const r=await fetch(base+'/api/campaign',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({...identity,revision,confirmation})});
    return {status:r.status,data:await r.json()};
  };
  assert.equal((await erase(1,'no')).status,400);
  assert.equal((await erase(0,'DELETE')).status,409);
  assert.equal((await open(keyValue)).data.state.characterMemory.facts['actor:Examiner Lin'].name,'Arin');
  const deleted=await erase(1,'DELETE');
  assert.equal(deleted.status,200);
  assert.equal(deleted.data.deleted,true);
  assert.equal((await erase(1,'DELETE')).status,200);
  assert.equal((await post('/api/campaign',{...identity,resumeOnly:true})).status,410);
  assert.equal((await open(keyValue)).status,410);
  assert.equal((await story(keyValue,0,'Tell Lin my name is Arin',{requestId:idempotency})).status,410);
  const id=createHash('sha256').update('h:'+keyValue).digest('hex');
  const db=new DatabaseSync(join(dir,'campaigns.sqlite'));
  assert.equal(db.prepare('SELECT length(record) AS n FROM campaigns WHERE id = ?').get(id).n,0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM receipts WHERE id = ?').get(id).n,0);
  db.close();
  const fresh=await open(key());
  assert.equal(fresh.data.state.turn,0);
  assert.equal(fresh.data.state.characterMemory,undefined);
});

test('techniques have real costs and locked or informational requests do not tick', async () => {
  const identity={world:'h-dual',key:key()};
  let current=(await post('/api/campaign',identity)).data;
  const apply=async message=>{
    const r=await post('/api/story',{...identity,revision:current.revision,requestId:requestId(),message});
    assert.equal(r.status,200,message);
    return current=r.data;
  };
  const before=current.state.stats;
  await apply('What’s my power level?');
  assert.match(current.narration,/Level 1 · Power 10/);
  await apply('Can I use Ember Thread?');
  assert.match(current.narration,/Ember Thread.*12 Qi.*Ready now/s);
  assert.doesNotMatch(current.narration,/Stillwater Veil/);
  await apply('When can I use Steam Spiral?');
  assert.match(current.narration,/Steam Spiral.*Unlocks at Qi Condensation.*22 Qi/s);
  assert.equal(current.state.turn,0);
  assert.deepEqual(current.state.stats,before);
  await apply('Use Steam Spiral');
  assert.match(current.narration,/unlocks at Qi Condensation/);
  assert.equal(current.state.turn,0);
  assert.deepEqual(current.state.stats,before);
  await apply('I use Ember Thread');
  assert.equal(current.state.turn,1);
  assert.equal(current.state.stats.qi,before.qi-12);
  assert.equal(current.state.stats.energy,before.energy-2);
  assert.equal(current.state.stats.xp,before.xp+2);
  await apply('Use Stillwater Veil');
  assert.equal(current.state.cultivation.shield,true);
  assert.equal(current.state.stats.qi,before.qi-22);
  const shieldTurn=current.state.turn;
  await apply('Should I cast Stillwater Veil again?');
  assert.match(current.narration,/shield is already up/);
  assert.equal(current.state.turn,shieldTurn);
  await apply('Use Stillwater Veil');
  assert.equal(current.state.turn,shieldTurn);
  assert.deepEqual((await post('/api/campaign',identity)).data.state,current.state);
  const {resolveCultivation}=await import('../lib/cultivation.js');
  const s={clues:[],rootPath:'dual',location:'Azure Sect — Testing Plaza',progression:{realm:'Qi Condensation — Stage 1',level:4},
    stats:{qi:50,qiMax:100,energy:70,xp:12}};
  const dual={id:'h',setting:'Azure Sect — Testing Plaza'};
  const training=resolveCultivation(dual,s,{text:'use steam spiral',type:'unclear'});
  assert.equal(training.resolved,true);
  assert.equal(s.stats.xp,15);
  assert.equal(s.stats.qi,28);
  assert.equal(s.trainingShield,true);
});

test('root grade differs from realm: a real realm trial needs preparation and an explicit choice', async () => {
  const identity={world:'h-fire',key:key()};
  let current=(await post('/api/campaign',identity)).data;
  const send=async message=>{
    const r=await post('/api/story',{...identity,revision:current.revision,requestId:requestId(),message});
    assert.equal(r.status,200,message);
    return current=r.data;
  };
  assert.equal(current.state.spiritRoot.grade,'High');
  assert.equal(current.state.progression.level,1);
  assert.equal(current.state.cultivation.training.gain,10);
  for(let i=0;i<35 && !(current.state.progression.level===3 && current.state.stats.qi===100);i++) {
    await send(current.state.stats.energy<4?'Rest':'Cultivate');
  }
  assert.equal(current.state.progression.level,3);
  assert.equal(current.state.stats.qi,100);
  const before=current.state.turn;
  await send('Break through');
  assert.match(current.narration,/Finish the prism test/);
  assert.equal(current.state.turn,before);
  await send('Inspect the pillar');
  await send('Inspect the prism');
  await send('What is my next realm?');
  assert.match(current.narration,/Prism Trial/);
  assert.equal(current.state.progression.level,3);
  const ready={turn:current.state.turn,stats:current.state.stats};
  await send('Break through');
  assert.match(current.narration,/Both routes lead to Qi Condensation/);
  assert.deepEqual(current.state.stats,ready.stats);
  assert.equal(current.state.turn,ready.turn);
  assert.ok(current.director.options.includes('Take the Prism Trial with Lin'));
  await send('Could I take the Prism Trial with Lin?');
  assert.equal(current.state.progression.level,3);
  current=(await post('/api/campaign',identity)).data;
  assert.ok(current.director.options.includes('Take the Prism Trial independently'));
  await send('Take the Prism Trial with Lin');
  assert.match(current.narration,/Prism Trial.*My student.*advance to.*Qi Condensation/s);
  assert.equal(current.state.stats.energy,ready.stats.energy-4);
  assert.equal(current.state.stats.qi,0);
  assert.equal(current.state.progression.level,4);
  assert.equal(current.state.spiritRoot.grade,'High');
  current=(await post('/api/campaign',identity)).data;
  assert.equal(current.state.progression.level,4);
  const advancedTurn=current.state.turn;
  await send('Take the Prism Trial independently');
  assert.equal(current.state.turn,advancedTurn);
  assert.match(current.narration,/already cleared/);
  for (const message of ['Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber',
    'Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter']) await send(message);
  assert.match(current.narration,/they don’t get to question my student/i);
});

test('Wood healing and practice mastery are real and resource-bounded', async () => {
  const {resolveCultivation}=await import('../lib/cultivation.js');
  const world={id:'h',setting:'Azure Sect — Testing Plaza'};
  const state={rootPath:'wood',clues:[],location:world.setting,quests:[],progression:{realm:'Body Tempering — Stage 1',level:1},
    stats:{hp:60,hpMax:100,qi:100,qiMax:100,energy:100,xp:0}};
  for(let i=0;i<3;i++) assert.equal(resolveCultivation(world,state,{text:'use vital bloom',type:'unclear'}).resolved,true);
  assert.equal(state.stats.hp,87);
  assert.equal(state.stats.energy,94);
  resolveCultivation(world,state,{text:'use vital bloom',type:'unclear'});
  assert.equal(state.stats.energy,93);
  resolveCultivation(world,state,{text:'use vital bloom',type:'unclear'});
  assert.equal(state.stats.hp,100);
  const before={...state.stats};
  assert.equal(resolveCultivation(world,state,{text:'use vital bloom',type:'unclear'}).resolved,false);
  assert.deepEqual(state.stats,before);
});

test('all four cultivation paths uncover distinct, optional evidence and honor actual choices', async () => {
  const setup=['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to the Testing Plaza',
    'Enter the Sealed Chamber','Inspect the chamber seal','Go to the Testing Plaza','Tell Examiner Lin about the murder plan'];
  const paths=[
    ['h-fire','Sect Archive','Ember Thread','wax seal',12,/stamped twice/],
    ['h-wood','Sect Archive','Vital Bloom','pulp scrap',9,/Paper fibers/],
    ['h-dual','Bell Tower','Stillwater Veil','bell mark',10,/chalk mark/],
    ['h','Bell Tower','Hollow Draw','silent knot',0,/Qi imprint/],
  ];
  for (const [world,where,skill,target,qi,proof] of paths) {
    const identity={world,key:key()};
    let current=(await post('/api/campaign',identity)).data;
    const send=async message=>{
      const result=await post('/api/story',{...identity,revision:current.revision,requestId:requestId(),message});
      assert.equal(result.status,200,message);
      return current=result.data;
    };
    const command='Use '+skill+' on the '+target;
    await send(command);
    assert.equal(current.state.turn,0);
    for (const message of setup) await send(message);
    if (world==='h') {
      for(let i=0; current.state.progression.level<2 && i<15;i++) await send(i%3===2?'Rest':'Cultivate');
      assert.ok(current.state.progression.level>=2);
    }
    await send('Rest');
    await send('Cultivate');
    await send('Read Wen Ruo’s sealed letter');
    assert.ok(current.state.chapterTwo);
    await send(command);
    assert.match(current.narration,new RegExp('That clue is at the '+where));
    await send('Go to '+where);
    assert.ok(current.director.options.includes(command),JSON.stringify(current.director));
    if (current.state.stats.qi<qi) { await send('Use Still Breath'); await send('Use Still Breath'); }
    const {turn,stats}=current.state;
    await send(command+'?');
    assert.equal(current.state.turn,turn);
    assert.equal(current.state.stats.qi,stats.qi);
    assert.equal(current.state.chapterTwo.evidence.rootLead,undefined);
    await send(command+' after I rest');
    assert.match(current.narration,/No action taken/);
    assert.equal(current.state.turn,turn);
    assert.deepEqual(current.state.stats,stats);
    assert.equal(current.state.chapterTwo.evidence.rootLead,undefined);
    for(const suffix of [' without spending Qi','; rest',' and the door']) {
      await send(command+suffix);
      assert.match(current.narration,/No Qi or time spent/);
      assert.equal(current.state.turn,turn);
      assert.deepEqual(current.state.stats,stats);
      assert.equal(current.state.chapterTwo.evidence.rootLead,undefined);
    }
    await send(command);
    assert.equal(current.state.turn,turn+1,world+": "+current.narration);
    assert.equal(current.state.stats.qi,stats.qi-qi);
    assert.match(current.state.chapterTwo.evidence.rootLead,proof);
    assert.equal(current.state.techniqueMastery[skill],1);
    await send(command);
    assert.equal(current.state.turn,turn+1,world+": "+current.narration);
    assert.equal(current.state.stats.xp,stats.xp+1);
    await send('Go to Sect Archive');
    await send('Compare the night ledger');
    await send('Go to Rain Court');
    await send('Make a deal with Sui to open the south gate');
    assert.equal(current.state.chapterTwo.ending,null,'a magic clue is not a signed order');
    await send('Publish the evidence in Rain Court');
    assert.match(current.narration,/technique’s finding/);
    const restored=(await post('/api/campaign',identity)).data;
    assert.match(restored.state.chapterTwo.evidence.rootLead,proof);
    assert.equal(restored.state.chapterTwo.ending.title,'A Bell for Everyone');
  }
});

test('Chapter III preserves the previous decision and offers six persistent paths', async () => {
  const setup=['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to the Testing Plaza',
    'Enter the Sealed Chamber','Inspect the chamber seal','Go to the Testing Plaza','Tell Examiner Lin about the murder plan',
    'Read Wen Ruo’s sealed letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order'];
  const routes=[
    ['public','Go to Rain Court','Publish the evidence in Rain Court','Lantern Steps','Wen','Ask Wen for the missing names',/Three accounts/],
    ['inquiry','Go to Testing Plaza','Give Lin the evidence for a private inquiry','Seal Room','Lin','Check Lin’s second seal',/second seal matches/],
    ['bargain','Go to Rain Court','Make a deal with Sui to open the south gate','Wayside Shelter','Mei','Ask Mei for the gate tally',/second keeper never signed in/],
  ];
  for(const [path,travel,endTwo,place,npc,lead,proof] of routes) for(const postPublic of [true,false]) {
    const campaign=key();
    let current=(await open(campaign)).data;
    const send=async msg=>{
      const r=await story(campaign,current.revision,msg);
      assert.equal(r.status,200,msg); return current=r.data;
    };
    for(const msg of [...setup,travel,endTwo]) await send(msg);
    assert.equal(current.state.chapterTwo.ending.id,path);
    assert.ok(current.director.options.includes('Continue to Chapter III'));
    current=(await open(campaign)).data;
    await send('Continue to Chapter III');
    assert.equal(current.state.location,place);
    assert.match(current.narration,/The Names We Keep/);
    assert.ok(current.director.options.includes(lead));
    const t=current.state.turn;
    await send('Go to the South Gate');
    await send('Post the shared record');
    await send(lead+'?');
    assert.equal(current.state.turn,t);
    assert.equal(current.state.chapterThree.record,null);
    await send('Tell '+npc+' my name is Arin');
    assert.match(current.narration,/Arin.*remember/);
    await send(lead);
    assert.match(current.state.chapterThree.record,proof);
    const xp=current.state.stats.xp;
    await send(lead);
    assert.equal(current.state.stats.xp,xp);
    await send('Go to the South Gate');
    const before=current.state.turn;
    const decision=structuredClone(current.state);
    for(const question of ['Post the shared record?', 'Seal the shared record after I rest',
      'Post the shared record or seal it', 'Seal the shared record; then post it',
      'Post what Sui said about the shared record']) {
      await send(question);
      assert.match(current.narration,/Neither happens until you choose/);
      assert.deepEqual(current.state,decision,question);
    }
    assert.equal(current.state.turn,before);
    assert.equal(current.state.chapterThree.ending,null);
    const factions=Object.fromEntries(current.state.factions.map(f=>[f.name,f.standing]));
    await send(postPublic?'Post the shared record':'Seal the shared record');
    const title=postPublic?'On the Public Board':'Under Two Keys';
    assert.equal(current.state.chapterThree.ending.title,title);
    assert.equal(current.state.stats.xp,xp+4);
    assert.equal(current.state.factions.find(f=>f.name==='Outer Disciples').standing,factions['Outer Disciples']+(postPublic?2:-1));
    assert.equal(current.state.factions.find(f=>f.name==='Inner Council').standing,factions['Inner Council']+(postPublic?-1:2));
    await send(postPublic?'Seal the shared record':'Post the shared record');
    assert.equal(current.state.turn,before+1);
    const restored=(await open(campaign)).data;
    assert.equal(restored.state.chapterTwo.ending.id,path);
    assert.match(restored.state.chapterThree.record,proof);
    assert.equal(restored.state.chapterThree.ending.title,title);
  }
});

test('the rewritten opener gives saved choices, real follow-through, and honest clue actions', async () => {
  for (const [path,command,ending,chapterTwo] of [
    ['warning','I warn Jae that he dies in three nights',/spare watch token/,/volunteered to stand/],
    ['roster','Ask Jae to check the watch roster',/grounds to order an audit/,/confirming Lin’s audit/],
  ]) {
    const campaign=key();
    let current=(await open(campaign)).data;
    const send=async message=>{
      const r=await story(campaign,current.revision,message);
      assert.equal(r.status,200,message);
      return current=r.data;
    };
    assert.match(current.turns[0].text,/stealing the last sweet bun.*grave.*third bell/s);
    assert.ok(current.director.options.includes('Warn Jae about the third bell'));
    await send('Look around');
    await send('What do I remember in the future?');
    assert.match(current.narration,/not the same as having proof/);
    assert.ok(current.director.options.includes('Ask Jae why he took the watch'));
    await send('Why is Jae taking the night shift?');
    assert.match(current.narration,/first paid watch.*sister/is);
    assert.doesNotMatch(current.narration,/Ren|signed order/);
    assert.equal(current.state.turn,0);
    assert.equal(current.state.openingChoice,undefined);
    await send('Would it help to warn Jae about the third bell?');
    assert.equal(current.state.turn,0);
    assert.equal(current.state.openingChoice,undefined);
    await send(command);
    assert.equal(current.state.turn,1);
    assert.equal(current.state.openingChoice,path);
    current=(await open(campaign)).data;
    await send('Ask Jae about the roster');
    assert.equal(current.state.turn,1);
    assert.equal(current.state.openingChoice,path);
    await send('Inspect the prism');
    assert.equal(current.state.clues.length,0);
    await send('Inspect the pillar');
    await send('Inspect the pillar');
    assert.equal(current.state.clues.length,1);
    await send('Inspect the prism');
    await send('Inspect the prism');
    assert.equal(current.state.clues.length,2);
    for (const msg of ['Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber',
      'Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan']) await send(msg);
    assert.match(current.narration,ending);
    assert.equal(current.state.quests.find(q=>q.title==='The chamber beneath the plaza').status,'completed');
    if (path==='warning') assert.ok(current.state.inventory.some(x=>x.name==='Jae’s watch token'));
    else assert.ok(current.state.npcKnowledge['Examiner Lin'].includes('ordered-roster-audit'));
    current=(await open(campaign)).data;
    const finished=current.state;
    assert.ok(current.director.options.includes('Check on Jae'));
    await send('Check on Jae');
    assert.match(current.narration,path==='warning'?/sister.*cover.*bell/s:/sister.*blank witness line/s);
    assert.equal(current.state.turn,finished.turn);
    assert.deepEqual(current.state.stats,finished.stats);
    await send('Ask him if he is alright');
    assert.match(current.narration,/watch fee/);
    assert.equal(current.state.turn,finished.turn);
    await send('Read Wen Ruo’s sealed letter');
    assert.match(current.narration,chapterTwo);
    assert.equal((await open(campaign)).data.state.openingChoice,path);
  }
});

test('Jae can choose to testify after you share the order, including through reload', async () => {
  for (const share of [true, false]) {
    const campaign=key();
    let current=(await open(campaign)).data;
    const send=async text=>{
      const r=await story(campaign,current.revision,text);
      assert.equal(r.status,200,text);
      return current=r.data;
    };
    await send('Show Jae the signed order');
    assert.match(current.narration,/haven’t found that order/);
    assert.equal(current.state.turn,0);
    for (const text of ['Warn Jae about the third bell','Inspect the pillar','Inspect the prism',
      'Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber',
      'Inspect the chamber seal','Go to Testing Plaza']) await send(text);
    assert.ok(current.director.options.includes('Show Jae the signed order'));
    const turn=current.state.turn;
    await send('What if I show Jae the signed order?');
    assert.equal(current.state.turn,turn);
    assert.ok(!current.state.npcKnowledge['Guard Jae'].includes('named-roster-witness'));
    if (share) {
      await send('I quietly show Jae the signed order');
      assert.match(current.narration,/I was hoping you were wrong.*watched Ren’s clerk/s);
      assert.equal(current.state.turn,turn+1);
      current=(await open(campaign)).data;
      await send('Show Jae the signed order');
      assert.match(current.narration,/I’ll tell Lin myself/);
      assert.equal(current.state.turn,turn+1);
    }
    await send('Tell Lin about the plan to murder Jae');
    assert.equal(current.state.quests.find(q=>q.title==='The chamber beneath the plaza').status,'completed');
    assert.equal(current.narration.includes('Put that in the record'),share);
    await send('Read Wen Ruo’s sealed letter');
    assert.equal(current.narration.includes('learn to spell it instead'),share);
  }
});

test('both Prism Trial routes preserve equal advancement and produce different consequences', async () => {
  const {resolveCultivation}=await import('../lib/cultivation.js');
  const {resolveChapterTwo}=await import('../lib/chapter-two.js');
  const setting='Azure Sect — Testing Plaza';
  for (const rootPath of [undefined,'fire','dual','wood']) {
    const source={rootPath,progression:{level:3},location:setting,clues:['pillar','prism'],quests:[],
      stats:{qi:100,qiMax:100,xp:9,energy:12,hp:100,hpMax:100},npcKnowledge:{}};
    const results=[];
    for (const route of ['with Lin','independently']) {
      const world={id:'h',variant:rootPath,setting};
      const s=structuredClone(source);
      const attempt={text:'take the prism trial '+route.toLowerCase(),type:'unclear'};
      assert.equal(resolveCultivation(world,s,{...attempt,text:'could i '+attempt.text+'?',type:'question'}).resolved,false);
      assert.deepEqual(s,source);
      s.location='Sect Archive';
      assert.equal(resolveCultivation(world,s,attempt).resolved,false);
      s.location=setting;
      assert.equal(resolveCultivation(world,s,attempt).resolved,true);
      assert.equal(s.stats.energy,8);
      const again=resolveCultivation(world,s,{...attempt});
      assert.equal(again.resolved,false);
      assert.equal(s.stats.energy,8);
      results.push(s.progression.realm);
      const payoff=resolveChapterTwo(world,s,{text:'read wen ruo\'s sealed letter',type:'action'});
      assert.match(payoff.narration,route==='with Lin' ? /my student/ : /harder to order around/);
    }
    assert.equal(results[0],results[1]);
  }
  const veteran={progression:{level:4},location:setting,clues:['pillar','prism'],quests:[],
    stats:{qi:0,qiMax:100,xp:20,energy:12},npcKnowledge:{}};
  const prior=structuredClone(veteran);
  const reply=resolveCultivation({id:'h',setting},veteran,{type:'question',text:'what happened in my prism trial?'});
  assert.match(reply.narration,/already cleared/);
  assert.deepEqual(veteran,prior);
});


test('Jae keeps his own memory and answers short follow-ups without accepting another offer', async () => {
  const campaign=key();
  let current=(await open(campaign)).data;
  const send=async message=>{
    const r=await story(campaign,current.revision,message);
    assert.equal(r.status,200,message);
    return current=r.data;
  };
  await send('Who is here?');
  assert.match(current.narration,/Examiner Lin and Guard Jae are here/);
  await send('Inspect the pillar');
  await send('Ask Lin about the prism');
  assert.match(current.narration,/He waits/);
  await send('Ask Jae to check the watch roster');
  const turns=current.state.turn, stats=current.state.stats;
  current=(await open(campaign)).data;
  await send('Ask him why');
  assert.match(current.narration,/Nobody signed mine/);
  await send('Ask what it means');
  assert.match(current.narration,/empty witness line/);
  await send('Yes');
  assert.equal(current.state.clues.length,1,'Jae did not accept Lin’s prism offer');
  await send('Tell Jae my name is Arin');
  assert.match(current.narration,/Jae.*Arin/);
  await send('Tell Jae my goal is to help Lin');
  assert.equal(current.state.characterMemory.facts['actor:Guard Jae'].goal,'help Lin');
  current=(await open(campaign)).data;
  await send('Ask him what my name is');
  assert.match(current.narration,/Jae.*Arin/);
  await send('Ask Lin what my name is');
  assert.match(current.narration,/Lin.*haven’t told me your name/);
  await send('Ask him why the pillar went dark');
  assert.match(current.narration,/Lin/);
  assert.equal(current.state.turn,turns);
  assert.deepEqual(current.state.stats,stats);
  await send('Inspect the prism');
  await send('Go to Sect Archive');
  await send('Tell Jae my name is Other');
  assert.match(current.narration,/Guard Jae isn’t here/);
  assert.equal(current.state.characterMemory.facts['actor:Guard Jae'].name,'Arin');
  assert.equal(current.state.characterMemory.facts['actor:Examiner Lin'],undefined);
  const fresh=key();
  await open(fresh);
  const recall=(await story(fresh,0,'Ask Jae what my name is')).data;
  assert.match(recall.narration,/Jae.*haven’t told me your name/);
});

test('Tower recruits have a motive, and optional trust visibly changes either ending', async () => {
  for (const route of ['shared','private']) {
    for (const ending of ['door','confront']) {
      const identity={world:'t',key:key()};
      let current=(await post('/api/campaign',identity)).data;
      const send=async message=>{
        const r=await post('/api/story',{...identity,revision:current.revision,requestId:requestId(),message});
        assert.equal(r.status,200,message);
        return current=r.data;
      };
      assert.match(current.turns[0].text,/The other one’s my sister’s.*Attempt 100\/100/s);
      await send('Show Kade the attempt log');
      assert.equal(current.state.turn,0);
      await send('Ask Kade why he took two numbers');
      assert.match(current.narration,/She took the call so I wouldn’t have to/);
      await send('Read the interface log');
      assert.ok(current.director.options.includes('Show Kade the attempt log'));
      await send('Show Kade the attempt log?');
      assert.equal(current.state.turn,1);
      assert.equal(current.state.towerLog,undefined);
      const choice=route==='shared'?'Show Kade the attempt log':'Keep the log to yourself';
      await send(choice);
      assert.equal(current.state.turn,2);
      assert.equal(current.state.towerLog,route);
      current=(await post('/api/campaign',identity)).data;
      await send(choice);
      assert.equal(current.state.turn,2);
      assert.equal(current.state.npcKnowledge['Recruit Kade']?.includes('attempt-log')??false,route==='shared');
      for (const text of ['Go to Stairwell Landing','Inspect the stairwell wall','Go to Tower Lobby',
        'Question Warden Iri','Go to Floor 2 Gate','Examine the seam in the Floor 2 gate']) await send(text);
      assert.ok(current.state.sceneEvents.includes('cull'));
      if (ending==='confront') {
        await send('Go to Tower Lobby');
        if (route==='private') {
          const afterCull=structuredClone(current.state);
          assert.ok(!current.director.options.includes('Show Kade the attempt log'));
          await send('Show Kade the attempt log');
          assert.match(current.narration,/cull has started/);
          assert.deepEqual(current.state,afterCull);
        }
      }
      await send(ending==='confront'?'Confront Warden Iri':'Open the door marked 0');
      assert.equal(current.state.ending?.id,ending,current.narration);
      assert.match(current.narration,
        route==='shared' ? (ending==='door'?/knock twice/:/Show me where she stopped/) :
        (ending==='door'?/leaves his sister’s number on the step/:/he wasn’t part of it/));
    }
  }
});

test('Tower follow-ups survive reload and an unclear disclosure does not choose for the player', async () => {
  const identity={world:'t',key:key()};
  let current=(await post('/api/campaign',identity)).data;
  const send=async message=>{
    const r=await post('/api/story',{...identity,revision:current.revision,requestId:requestId(),message});
    assert.equal(r.status,200,message);
    return current=r.data;
  };
  await send('Ask Kade about his sister');
  current=(await post('/api/campaign',identity)).data;
  await send('Ask him why');
  assert.match(current.narration,/kettle on/);
  await send('What happened to her?');
  assert.match(current.narration,/I don’t know which floor/);
  assert.equal(current.state.turn,0);
  await send('Read the interface log');
  await send('Tell Iri my name is Arin');
  current=(await post('/api/campaign',identity)).data;
  const before=structuredClone(current.state);
  for (const msg of ['Show him the attempt log','Show the log','Show Kade and Iri the log','Show Kade the attempt log?','Show her the attempt log',
    'Show Kade the attempt log after I inspect the landing','Show Kade the attempt log tomorrow',
    'Keep the log private until I speak to Iri','Show Kade the attempt log without letting him read it']) {
    await send(msg);
    assert.match(current.narration,/Who should see the log|haven’t done either|Kade hasn’t seen it/);
    assert.deepEqual(current.state,before,msg);
  }
  await send('Ask Kade about his sister');
  await send('Go to Stairwell Landing');
  const later=current.state.turn;
  await send('Show him the attempt log');
  assert.equal(current.state.turn,later);
  await send('Go to Tower Lobby');
  await send('Show him the attempt log');
  assert.equal(current.state.towerLog,undefined);
  await send('Ask Kade about his sister');
  await send('Show him the attempt log');
  assert.equal(current.state.towerLog,'shared');
  assert.ok(current.state.npcKnowledge['Recruit Kade'].includes('attempt-log'));
  assert.equal(current.state.characterMemory.facts['actor:Warden Iri'].name,'Arin');
  assert.equal(current.state.characterMemory.facts['actor:Recruit Kade'],undefined);
});

test('Neon City tracks Pike, distinguishes signed and private reports, and pays off either choice in both endings', async () => {
  for (const [choice, expected, knowledge] of [
    ['Sign the camera discrepancy report', 'signed', ['n1']],
    ['Keep the camera discrepancy private', 'private', []],
  ]) {
    for (const [ending, path, payoff] of [
      ['confront', ['Go to Tower Lobby','I confront Mara Quill with the recorder'], expected === 'signed' ? /holds up the dispatch receipt/ : /give your own statement/],
      ['police', ['Go to Crime Scene 14','I give Pike the recorder'], expected === 'signed' ? /attaches the dispatch copy/ : /reads your clock comparison for the first time/],
    ]) {
      const campaign = key();
      let current = (await open(campaign, 'n')).data;
      const send = async message => {
        const r = await story(campaign, current.revision, message, {world:'n'});
        assert.equal(r.status,200,message);
        current = r.data;
        return current;
      };
      assert.match(current.turns[0].text,/Pike.*every box/s);
      await send(choice);
      assert.match((await send('Should I sign the camera discrepancy report?')).narration,/Check the footage first/);
      assert.match((await send('I give Pike the recorder')).narration,/Finish collecting the evidence/);
      assert.equal(current.state.turn,0);
      assert.equal(current.state.neonReport,undefined);
      await send('Ask Officer Pike about the cameras');
      current = (await open(campaign, 'n')).data;
      assert.match((await send('Ask him why')).narration,/complaint.*disappeared/);
      assert.equal(current.state.turn,0);
      await send('Inspect the camera footage');
      assert.ok(current.director.options.includes(choice));
      const beforeReport=structuredClone(current.state);
      for(const question of ['Should I sign the camera discrepancy report?','Sign the report?','Ask Pike whether I should sign the report']){
        await send(question);
        assert.match(current.narration,/copy to dispatch.*keep.*comparison to yourself/);
        assert.deepEqual(current.state,beforeReport);
      }
      assert.equal(current.state.turn,1);
      assert.equal(current.state.neonReport,undefined);
      await send(choice);
      assert.equal(current.state.turn,2);
      assert.equal(current.state.neonReport,expected);
      current=(await open(campaign,'n')).data;
      assert.match((await send('What if I sign the report?')).narration,expected==='signed' ? /already has your signed copy/ : /already chose to leave that box blank/);
      assert.equal(current.state.turn,2);
      assert.deepEqual(current.state.npcKnowledge['Officer Pike'] ?? [],knowledge);
      await send(choice);
      assert.equal(current.state.turn,2);
      for (const line of ['Examine the ceiling duct','Go to Tower Lobby','Check the elevator access logs','Go to Service Roof','Search the service roof',path[0]]) await send(line);
      const turn=current.state.turn;
      const options=await send('Should I give Pike the recorder or confront Quill?');
      assert.match(options.narration,/make the arrest.*witnesses to see the proof/);
      assert.match(options.narration,expected==='signed'?/on file with dispatch/:/first report blank/);
      assert.match((await send('Hand the badge to Pike')).narration,/Nothing was handed over/);
      assert.match((await send('Give Pike the recorder after I rest')).narration,/Nothing was handed over/);
      await send('Give Pike the recorder; then confront Quill');
      assert.equal(current.state.turn,turn);
      assert.equal(current.state.ending,undefined);
      await send(path[1]);
      assert.equal(current.state.ending?.id,ending,current.narration);
      assert.match(current.narration,payoff);
    }
  }
});

test('Afterfall explains the living voice and either signal changes the payoff for both endings', async () => {
  for (const [plan, keyName, stay, leave] of [
    ['Practice Rook’s hand signals','hands',/Rook gives the stop signal/,/Two people have fallen behind/],
    ['Let Tomas call the roll','roll',/answers only when she can see her father/,/daughter’s real voice/],
  ]) {
    for (const [action, ending, payoff] of [
      ['Re-salt the clean vent grate','salt',stay],
      ['Lead the survivors out through the vent','escape',leave],
    ]) {
      const campaign=key();
      let current=(await open(campaign,'a')).data;
      const send=async message=>{
        const r=await story(campaign,current.revision,message,{world:'a'});
        assert.equal(r.status,200,message);
        return current=r.data;
      };
      assert.match(current.turns[0].text,/asleep behind that curtain/);
      await send(plan);
      await send('What if we stay or leave?');
      assert.doesNotMatch(current.narration,/medicine|single file/i);
      assert.equal(current.state.turn,0);
      await send('Ask Tomas about the voice');
      current=(await open(campaign,'a')).data;
      assert.match((await send('Ask him why')).narration,/said Father/);
      await send('Ask Rook how we kept people together');
      assert.match(current.narration,/around a corner/);
      assert.match((await send('Ask him why')).narration,/Do you mean Tomas or Rook/);
      assert.equal(current.state.turn,0);
      assert.match((await send('Listen to the recording of the voice')).narration,/copy the way a living person sounds/);
      assert.ok(current.director.options.includes(plan));
      assert.match((await send(plan+'?')).narration,/Rook’s signals work without voices.*Tomas’s roll call/s);
      assert.equal(current.state.afterfallSignal,undefined);
      assert.equal(current.state.turn,1);
      await send(plan);
      assert.equal(current.state.afterfallSignal,keyName);
      assert.equal(current.state.turn,2);
      current=(await open(campaign,'a')).data;
      assert.match((await send('What signal did we practice?')).narration,
        keyName==='hands' ? /closed fist.*stop/s : /cot numbers.*see his face/s);
      assert.equal(current.state.turn,2);
      await send(plan);
      assert.equal(current.state.turn,2);
      for (const line of ['Go to Sealed Gate','Examine the mud at the gate','Go to Ventilation Corridor','Inspect the vent grates','Go to Evacuation Shelter','Study the radio log']) await send(line);
      assert.match(current.narration,/daughter isn’t on the list/);
      await send('What is the truth?');
      assert.match(current.narration,/copies what it hears/);
      assert.doesNotMatch(current.narration,/only.*dead|safest route.*clean/i);
      const shelterState=structuredClone(current.state);
      for(const [phrase,fragment] of [
        ['Ask Rook whether we should stay or leave',/Rook.*can’t take the beds.*single file/s],
        ['Ask Tomas if we should evacuate?',/Tomas.*carry the medicine.*Ventilation Corridor/s],
        ['Where do we decide whether to stay or leave?',/Ventilation Corridor/],
      ]) {
        await send(phrase);
        assert.match(current.narration,fragment);
        assert.deepEqual(current.state,shelterState);
      }
      await send(action);
      assert.equal(current.state.ending,undefined);
      assert.equal(current.state.turn,shelterState.turn);
      assert.match(current.narration,/at \*\*Ventilation Corridor/);
      await send('Go to Ventilation Corridor');
      const beforeChoice=current.state;
      await send(action+'?');
      assert.equal(current.state.ending,undefined,'Punctuating a choice as a question must not pick its ending');
      assert.equal(current.state.turn,beforeChoice.turn);
      assert.deepEqual(current.state.stats,beforeChoice.stats);
      assert.match(current.narration,/won’t choose/);
      await send('What if we stay or leave?');
      assert.equal(current.state.ending,undefined);
      assert.match(current.narration,/medicine.*single file/s);
      current=(await open(campaign,'a')).data;
      assert.equal(current.state.ending,undefined);
      await send(ending==='salt'?'I patch the vent with salt':'I lead everyone out through the vents');
      assert.equal(current.state.ending?.id,ending,current.narration);
      assert.match(current.narration,payoff);
    }
  }
});

test('Villainess: Odile remembers context, optional testimony pays off, and an early hearing is empty', async () => {
  for (const [choice,value,publicEnd,privateEnd] of [
    ['Ask Odile to testify','testify',/change “accepted” to “received/,/makes Voss sign/],
    ['Keep Odile out of it','private',/name never enters the record/,/not in the witness book/],
  ]) {
    for (const [id,where,end,payoff] of [
      ['court','Go to Court Hearing','I submit the evidence to the judges',publicEnd],
      ['chancellor','Go to Ballroom Gallery','I meet Voss in private',privateEnd],
    ]) {
      const campaign=key();
      let current=(await open(campaign,'v')).data;
      const send=async message=>{
        const r=await story(campaign,current.revision,message,{world:'v'});
        assert.equal(r.status,200,message);
        return current=r.data;
      };
      assert.match(current.turns[0].text,/ink is still wet/);
      await send(choice);
      assert.match((await send('Should I go to court or speak to Voss in private?')).narration,/need the full proof/);
      assert.match((await send('I submit the evidence to the judges')).narration,/need the full proof/);
      assert.equal(current.state.turn,0);
      assert.match((await send('Ask Odile who delivered the contract')).narration,/courier brought it/);
      current=(await open(campaign,'v')).data;
      assert.match((await send('Ask her why')).narration,/charged against the staff/);
      assert.match((await send('Ask Odile about the seal')).narration,/Crown’s seal to me/);
      assert.equal(current.state.turn,0);
      await send('Tell Odile my name is Iris');
      assert.match((await send('Ask Odile what my name is')).narration,/Iris/);
      assert.match((await send('Go to Court Hearing')).narration,/judges’ seats are empty/);
      assert.match((await send('Look around')).narration,/No hearing has been called/);
      assert.match((await send('Ask her why')).narration,/Who do you want to ask/);
      await send('Go to Your Study');
      await send('Inspect the engagement contract');
      assert.ok(current.director.options.includes(choice));
      assert.match((await send('Ask Odile about the seal')).narration,/shallow notch/);
      await send('Ask Odile to testify?');
      assert.equal(current.state.odileWitness,undefined);
      await send(choice);
      assert.equal(current.state.odileWitness,value);
      current=(await open(campaign,'v')).data;
      const afterChoice=structuredClone(current.state);
      await send('Ask her why');
      assert.match(current.narration,value==='testify'?/I can tell them who carried it/:/the clerk writes my name/);
      assert.deepEqual(current.state,afterChoice);
      await send('Ask Odile about the seal');
      assert.match((await send('What does that mean?')).narration,/bird was copied.*notch/s);
      assert.equal(current.state.turn,afterChoice.turn);
      for (const line of ['Compare the signature ink','Go to Ballroom Gallery','Listen to the gossip in the gallery','Go to Chancellery Archive','Search the Chancellery archive']) await send(line);
      assert.ok(current.state.sceneEvents.includes('hearing'));
      assert.match((await send('Go to Court Hearing')).narration,/opens the docket/);
      const turn=current.state.turn;
      const advice=await send('Should I go to court or speak to Voss in private?');
      assert.match(advice.narration,/public record.*without a public ruling/);
      assert.match(advice.narration,value==='private'?/keep Odile’s name out/:/agreed to say what she saw/);
      assert.match((await send('Bring the deeds to Odile')).narration,/Nothing filed/);
      assert.match((await send('File the evidence with the judges if Odile agrees')).narration,/Nothing filed/);
      assert.match((await send('Confront Voss privately')).narration,/Ballroom Gallery/);
      assert.equal(current.state.turn,turn);
      assert.equal(current.state.ending,undefined);
      if (id!=='court') {
        await send(where);
        await send('Ask Chancellor Voss why');
        assert.match((await send('Ask her why')).narration,/Do you mean Odile/);
        assert.equal(current.state.odileWitness,value);
      }
      await send(end);
      assert.equal(current.state.ending?.id,id,current.narration);
      assert.match(current.narration,payoff);
    }
  }
});

test('Orion understands alternate headings, explains the timestamp, and never chooses from a question', async () => {
  for (const final of ['Set a course away from Orion','Turn the ship away from Orion','Disable the Orion beacon']) {
    const campaign=key();
    let current=(await open(campaign,'s')).data;
    const send=async message=>{
      const r=await story(campaign,current.revision,message,{world:'s'});
      assert.equal(r.status,200,message);
      return current=r.data;
    };
    await send(final);
    assert.equal(current.state.turn,0);
    assert.equal(current.state.ending,undefined);
    assert.match((await send('Ask Navigator Eun why the course is perfect')).narration,/star keeps sliding/);
    current=(await open(campaign,'s')).data;
    assert.match((await send('Ask her why')).narration,/star keeps sliding/);
    assert.equal(current.state.turn,0);
    assert.match((await send('Analyze the signal')).narration,/doesn’t prove when/);
    await send('Go to lab');
    assert.match((await send('Ask her why')).narration,/Who do you want to ask/);
    assert.match((await send('Ask HORIZON about the timestamp')).narration,/The signature is valid/);
    current=(await open(campaign,'s')).data;
    assert.match((await send('Ask it why')).narration,/no independent clock/);
    const noScan=await send('Ask HORIZON about the voiceprint');
    assert.match(noScan.narration,/not run the voiceprint/);
    assert.equal(noScan.state.turn,2);
    await send('Run a voiceprint analysis in the lab');
    assert.match((await send('Ask HORIZON about the voiceprint')).narration,/aged by decades/);
    current=(await open(campaign,'s')).data;
    assert.match((await send('Ask it how')).narration,/compared the rhythm/);
    assert.equal(current.state.turn,3);
    await send('Ask HORIZON about the timestamp');
    assert.match((await send('Ask it why')).narration,/no independent clock/);
    for (const line of ['Go to bridge','Check the navigation chart','Go to cargo hold','Examine the survey beacons in the cargo hold']) await send(line);
    assert.equal(current.state.turn,7);
    if (final==='Disable the Orion beacon') {
      const before=structuredClone(current.state);
      for(const line of ['Destroy the spare beacon', 'Destroy the Orion beacon later',
        'Destroy the Orion beacon and then go to the bridge','Leave the beacon alone']) {
        await send(line);
        assert.deepEqual(current.state,before,line);
      }
      await send('What happens if I disable the beacon?');
      assert.match(current.narration,/out of the pull.*recorded warning/s);
      assert.deepEqual(current.state,before);
      await send(final+'?');
      assert.equal(current.state.ending,undefined);
      assert.equal(current.state.turn,7);
      await send(final);
      assert.equal(current.state.ending?.id,'beacon');
    } else {
      assert.match((await send(final)).narration,/Survey Ship Horizon/);
      assert.equal(current.state.turn,7);
      await send('Go to bridge');
      assert.ok(current.state.sceneEvents.includes('pull'));
      const before=structuredClone(current.state);
      await send(final+' and then check the map');
      assert.deepEqual(current.state,before);
      for (const line of ['Set a course away from Orion?','Change course away from Orion?','Do not turn the ship away from Orion','Set a course toward Orion']) {
        await send(line);
        assert.equal(current.state.turn,8);
        assert.equal(current.state.ending,undefined);
      }
      await send(final);
      assert.equal(current.state.ending?.id,'turn',current.narration);
    }
  }
});

test('Lin’s prism offer and follow-ups match all four roots across a saved reload', async () => {
  const paths = [
    ['h','star-shaped fracture','first test cannot identify','rootless','Dark-silver motes','Two instruments drew in light','Hollow Star'],
    ['h-fire','red-gold flame','Fire · High Grade','folded inward','warms the jade from within','storing the heat','Sunheart'],
    ['h-dual','Steam beads','Fire and Water · Normal Grade','One side for each element','bead of water','Both stay','Twin Current'],
    ['h-wood','green shoot','Wood · Normal Grade','no seed','leaf unfurls','nothing to sprout','Jade Seed'],
  ];
  for (const [world,pillar,root,offer,prism,meaning,label] of paths) {
    const campaign=key();
    let current=(await open(campaign,world)).data;
    const send=async (line,match,turn,clues) => {
      const res=await story(campaign,current.revision,line,{world});
      assert.equal(res.status,200,`${world}: ${line}`);
      current=res.data;
      assert.ok(current.narration.includes(match),`${world}: ${current.narration}`);
      assert.equal(current.state.turn,turn,`${world}: ${line}`);
      assert.equal(current.state.clues.length,clues);
    };
    await send('Investigate my spirit roots',pillar,1,1);
    await send('What is my spirit roots',root,1,1);
    await send('Go to him and ask about it',offer,2,1);
    if(world!=='h') assert.doesNotMatch(current.narration,/rootless|dark pillar/);
    const pending=(await open(campaign,world)).data;
    assert.deepEqual(pending.state,current.state);
    assert.equal(pending.state.conversation.offer,'prism');
    current=pending;
    await send('Not now','No Qi is spent',2,1);
    assert.equal(current.state.conversation.offer,undefined);
    await send('Yes','What would you like',2,1);
    await send('Go to him and ask about it',offer,3,1);
    await send('Yes',prism,4,2);
    assert.equal(current.state.conversation.offer,undefined);
    await send('Ask Lin what it means',meaning,4,2);
    await send('Go to Sect Archive','arrive',5,2);
    await send('Read folio seven',label,6,3);
  }
});

test('full Qi surfaces the real trial blocker without burning another cultivation turn', async () => {
  const world='h-fire', campaign=key();
  let data=(await open(campaign,world)).data;
  const send=async line=>{
    const r=await story(campaign,data.revision,line,{world});
    assert.equal(r.status,200,line);
    return data=r.data;
  };
  for(let i=0;i<23;i++) await send('Cultivate');
  assert.equal(data.state.progression.level,3);
  assert.deepEqual([data.state.stats.qi,data.state.stats.energy],[100,8]);
  assert.ok(!data.director.options.includes('Cultivate'));
  assert.match(data.state.cultivation.next.hint,/Finish the prism test/);
  await send('Investigate my spirit roots');
  await send('Go to him and ask about it');
  await send('Yes');
  assert.ok(data.director.options.includes('Go to Sect Archive'));
  assert.ok(data.director.options.includes('Break through'));
  assert.equal(data.state.cultivation.next.action,'Break through');
  assert.doesNotMatch(data.state.cultivation.next.hint,/Finish the prism/);
  const ready=structuredClone(data.state);
  await send('Cultivate');
  assert.match(data.narration,/ready for the Prism Trial/);
  assert.equal(data.resolved,false);
  assert.deepEqual([data.state.stats,data.state.turn],[ready.stats,ready.turn]);

  await send('Go to Sect Archive');
  assert.ok(!data.director.options.includes('Break through'));
  assert.match(data.state.cultivation.next.hint,/Go to the Testing Plaza/);
  await send('Go to Testing Plaza');
  for (const move of ['Use Ember Thread','Use Still Breath','Use Still Breath']) await send(move);
  assert.deepEqual([data.state.stats.qi,data.state.stats.energy],[100,0]);
  data=(await open(campaign,world)).data;
  assert.equal(data.state.cultivation.next.ready,false);
  assert.equal(data.state.cultivation.next.action,'Rest');
  assert.ok(data.director.options.includes('Rest'));
  assert.ok(!data.director.options.includes('Break through'));
  const tired=structuredClone(data.state);
  await send('Break through');
  assert.match(data.narration,/Rest to reach 4 energy/);
  assert.doesNotMatch(data.narration,/100 Qi|XP|Finish the prism/);
  assert.deepEqual([data.state.stats,data.state.turn],[tired.stats,tired.turn]);
  await send('Rest');
  assert.equal(data.state.cultivation.next.ready,true);
  await send('Break through');
  assert.ok(data.director.options.includes('Take the Prism Trial with Lin'));
  assert.ok(data.director.options.includes('Take the Prism Trial independently'));
  await send('Take the Prism Trial independently');
  assert.equal(data.state.progression.level,4);
});

test('training session charges the same drills and stops before a stage, low energy or a choice', async () => {
  const run=async world=>{
    const campaign=key();
    let current=(await open(campaign,world)).data;
    return {
      get data(){return current;},
      async send(message,requestIdValue=requestId(),revision=current.revision) {
        const r=await story(campaign,revision,message,{world,requestId:requestIdValue});
        assert.equal(r.status,200,message); return current=r.data;
      },
    };
  };
  for(const world of ['h','h-fire','h-wood','h-dual']){
    const burst=await run(world), manual=await run(world);
    for(const line of ['Train to the next stage?','Do not train to the next stage','Train to the next stage; Rest']) {
      assert.equal((await burst.send(line)).state.turn,0);
    }
    const beforeAdvice=structuredClone(burst.data.state);
    const advice=await burst.send('How many times do I have to cultivate?');
    assert.match(advice.narration,/3 cultivation turns left/);
    assert.deepEqual(advice.state,beforeAdvice);
    const realm=await burst.send('How many turns to reach the next realm?');
    const turns={'h':29,'h-fire':23,'h-wood':29,'h-dual':33}[world];
    assert.match(realm.narration,new RegExp(turns+' cultivation turns left.*Qi Condensation.*'+(turns*4+4)+' energy.*Prism Trial','s'));
    assert.deepEqual(realm.state,beforeAdvice);
    const revision=burst.data.revision,id=requestId();
    const first=await burst.send('Train to the next stage',id);
    assert.match(first.narration,/train for 3 turns/);
    const retry=await burst.send('Train to the next stage',id,revision);
    assert.equal(retry.duplicate,true);
    assert.deepEqual(retry.state,first.state);
    for(let i=0;i<3;i++) await manual.send('Cultivate');
    const fields=['stats','progression','timeline','memory','turn'];
    for(const f of fields) assert.deepEqual(burst.data.state[f],manual.data.state[f],world+': '+f);
    assert.equal(first.state.progression.level,2);
  }
  const dual=await run('h-dual');
  for(let i=0;i<3;i++) await dual.send('Train to the next stage');
  assert.deepEqual([dual.data.state.progression.level,dual.data.state.stats.qi,dual.data.state.stats.energy],[3,49,0]);
  const lowEnergy=structuredClone(dual.data.state);
  const notReady=await dual.send('Can I break through now?');
  assert.match(notReady.narration,/Finish the prism test first.*51 more Qi.*Rest to reach 4 energy/);
  assert.deepEqual(notReady.state,lowEnergy);
  const lowAdvice=await dual.send('Ask Lin how many times do I need to cultivate');
  assert.match(lowAdvice.narration,/8 cultivation turns left.*Prism Trial.*out of training energy.*Finish the prism test first/s);
  assert.deepEqual(lowAdvice.state,lowEnergy);
  await dual.send('Investigate my spirit roots');
  await dual.send('Ask Examiner Lin about the prism');
  assert.equal(dual.data.state.cultivation.training.canBatch,false);
  const turn=dual.data.state.turn;
  const blocked=await dual.send('Train to the next stage');
  assert.equal(blocked.state.turn,turn);
  assert.match(blocked.narration,/outstanding offer/);
  await dual.send('Yes');
  await dual.send('Rest');
  await dual.send('Rest');
  const full=await dual.send('Train to the next stage');
  assert.equal(full.state.progression.level,3);
  assert.equal(full.state.stats.qi,100);
  assert.match(full.narration,/Prism Trial/);
  const readiness=await dual.send('Ask Lin if I can break through now');
  assert.match(readiness.narration,/ready for the Prism Trial/);
  assert.deepEqual(readiness.state,full.state);
  const noMore=await dual.send('How much more training do I need?');
  assert.match(noMore.narration,/No more cultivation needed.*Prism Trial/s);
  assert.deepEqual(noMore.state,full.state);
  const again=await dual.send('Train to the next stage');
  assert.equal(again.state.turn,full.state.turn);
  assert.deepEqual(again.state.stats,full.state.stats);
  assert.ok(again.director.options.includes('Break through'));
  await dual.send('Break through');
  assert.ok(dual.data.director.options.includes('Take the Prism Trial with Lin'));
});

test('a deferred follow-up never spills into character memory or executes', async () => {
  for (const separator of [' and then ', '; ']) {
    const campaign=key();
    await open(campaign);
    const r=await story(campaign,0,'Tell Lin my name is Arin'+separator+'Cultivate');
    assert.equal(r.status,200);
    assert.equal(r.data.state.turn,0);
    assert.equal(r.data.state.stats.xp,0);
    assert.match(r.data.narration,/handled the first part/);
    const saved=(await open(campaign)).data;
    assert.equal(saved.state.characterMemory.facts['actor:Examiner Lin'].name,'Arin');
    assert.equal(saved.state.characterMemory.facts['actor:Guard Jae'],undefined);
    await story(campaign,saved.revision,'Tell Lin my name is actually Sora');
    const after=(await open(campaign)).data;
    assert.equal(after.state.characterMemory.facts['actor:Examiner Lin'].name,'Sora');
  }
  const campaign=key();
  await open(campaign);
  const quoted=await story(campaign,0,'Tell Lin "my goal is to breathe and then listen"');
  assert.equal(quoted.data.state.turn,0);
  assert.equal(quoted.data.state.characterMemory.facts['actor:Examiner Lin'].goal,'breathe and then listen');
});

test('quoted NPC facts keep internal separators and defer only outside commands', async () => {
  for (const [line, field, value, deferred] of [
    ["Tell Lin 'my goal is to breathe and then listen'; Cultivate",'goal','breathe and then listen',true],
    ["Tell Lin ‘my goal is to study; then it’s time to practice’",'goal','study; then it’s time to practice',false],
    ["Tell Lin 'my name is O'Neill' and then Cultivate",'name',"O'Neill",true],
    ["Tell Lin my name is O'Neill and then Cultivate",'name',"O'Neill",true],
    ["Tell Lin 'my goal is to breathe and then listen",'goal',undefined,false],
    ["Tell Lin my goal is to help the guards' captain; Cultivate",'goal',"help the guards' captain",true],
    ['Tell Lin “my goal is to learn” and then Cultivate','goal','learn',true],
    ['Tell Lin "my name is Arin"; Cultivate','name','Arin',true],
    ['Tell Lin “my name is O’Neill” AND THEN Cultivate','name','O’Neill',true],
    ['Tell Lin "my goal is to Breathe; then Listen and then Speak" and then Cultivate','goal','Breathe; then Listen and then Speak',true],
    ['Tell Lin “my goal is to breathe; then listen”','goal','breathe; then listen',false],
    ['Tell Lin “my goal is to breathe and then listen','goal',undefined,false],
    ['Tell Lin my goal is to master the “Deep Breath” technique; Cultivate','goal','master the “Deep Breath” technique',true],
  ]) {
    const campaign=key();
    const before=(await open(campaign)).data;
    const r=await story(campaign,before.revision,line);
    assert.equal(r.status,200,line);
    assert.equal(r.data.state.turn,before.state.turn,line);
    assert.deepEqual(r.data.state.stats,before.state.stats,line);
    assert.equal(/handled the first part/.test(r.data.narration),deferred,line);
    if (value===undefined) assert.match(r.data.narration,/quote looks unfinished/);
    const saved=(await open(campaign)).data;
    assert.equal(saved.state.characterMemory?.facts?.['actor:Examiner Lin']?.[field],value,line);
    const recall=await story(campaign,saved.revision,'Ask Lin what my '+field+' is. What did I tell you?');
    assert.equal(recall.status,200,line);
    assert.ok(recall.data.narration.includes(value ?? 'haven’t told me your '+field),recall.data.narration);
    assert.deepEqual(recall.data.state.stats,before.state.stats,line);
    const trained=await story(campaign,recall.data.revision,'Cultivate');
    assert.equal(trained.data.state.turn,before.state.turn+1,line);
  }
});

test('Chamber Trial waits for a saved approach and records distinct results without inventing a past failure', async () => {
  for(const [choice,value,result,recall] of [
    ['Steady the practice seal','steady',/tool marks remain clear/,/kept the tracing/],
    ['Redirect the surge','redirect',/rail rattles/,/scorched tile/],
  ]) {
    const world='h-fire', campaign=key();
    let data=(await open(campaign,world)).data;
    const send=async line=>{
      const r=await story(campaign,data.revision,line,{world});
      assert.equal(r.status,200,line);return data=r.data;
    };
    for(const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven',
      'Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan']) await send(line);
    for(const level of [3,6]) {
      for(let i=0;i<30 && !(data.state.progression.level===level && data.state.stats.qi===100);i++)
        await send(data.state.stats.energy<4?'Rest':'Train to the next stage');
      if(data.state.stats.energy<4) await send('Rest');
      assert.equal(data.state.progression.level,level);
      assert.equal(data.state.cultivation.next.ready,true,JSON.stringify({level,location:data.state.location,quests:data.state.quests,next:data.state.cultivation.next}));
      if(level===3) await send('Take the Prism Trial independently');
    }
    const ready=structuredClone(data.state);
    await send(choice);
    assert.match(data.narration,/set up the Chamber Trial/);
    await send('Break through');
    assert.match(data.narration,/cracked practice tile/);
    assert.doesNotMatch(data.narration,/once failed/);
    data=(await open(campaign,world)).data;
    assert.ok(data.director.options.includes(choice));
    await send('Could I redirect the surge?');
    await send('Do not steady the practice seal');
    assert.deepEqual(data.state.stats,ready.stats);
    assert.equal(data.state.turn,ready.turn);
    await send(choice);
    assert.match(data.narration,result);
    assert.equal(data.state.chamberTrialMethod,value);
    assert.equal(data.state.progression.level,7);
    assert.equal(data.state.stats.energy,ready.stats.energy-4);
    assert.equal(data.state.turn,ready.turn+1);
    data=(await open(campaign,world)).data;
    await send('What happened in my Chamber Trial?');
    assert.match(data.narration,recall);
    await send(choice);
    assert.equal(data.state.progression.level,7);
    assert.equal(data.state.turn,ready.turn+1);
  }
});

test('planned training waits for a separate command and does not queue work after reload', async () => {
  const campaign=key();
  let data=(await open(campaign)).data;
  const send=async message=>{
    const r=await story(campaign,data.revision,message);
    assert.equal(r.status,200,message);
    return data=r.data;
  };
  await send('Cultivate');
  const before=data.state;
  for (const [message,feedback] of [
    ['Cultivate after I rest', /rest first/],
    ['Train to the next stage after I rest', /rest first/],
    ['After I rest, cultivate', /rest first/],
    ['Train to the next stage once I’ve rested', /rest first/],
    ['Cultivate when I have enough energy', /when you’re ready/],
    ['Cultivate unless Lin says no', /when you’re ready/],
    ['Rest after I investigate', /when you’re ready/],
  ]) {
    const result=await send(message);
    assert.deepEqual(result.state,before,message);
    assert.match(result.narration,feedback,message);
    assert.match(result.narration,/No action taken/,message);
  }
  await send('Tell Lin “my goal is to cultivate after I rest”');
  assert.equal(data.state.characterMemory.facts['actor:Examiner Lin'].goal,'cultivate after I rest');
  data=(await open(campaign)).data;
  await send('Rest');
  assert.equal(data.state.turn,before.turn+1);
  assert.equal(data.state.stats.xp,before.stats.xp);
  await send('Train to the next stage');
  assert.ok(data.state.turn>before.turn+1);
  assert.ok(data.state.stats.xp>before.stats.xp);
});

test('Orion’s navigator recalls an explicit briefing after reload on either ending', async () => {
  for (const shared of [true,false]) for (const [command,result,payoff] of [
    ['Turn the ship away from Orion','turn',/in the outgoing warning/],
    ['Destroy the Orion beacon','beacon',/saved a copy of the warning/],
  ]) {
    const world='s', campaign=key();
    let data=(await open(campaign,world)).data;
    const send=async text=>{
      const r=await story(campaign,data.revision,text,{world});
      assert.equal(r.status,200,text);
      return data=r.data;
    };
    await send('Share the warning with Eun');
    assert.match(data.narration,/check the signal/);
    assert.equal(data.state.turn,0);
    assert.equal(data.state.npcKnowledge['Navigator Eun'],undefined);
    for (const line of ['Analyze the signal','Go to lab','Run a voiceprint analysis in the lab',
      'Go to bridge','Check the navigation chart','Go to cargo hold','Examine the survey beacons in the cargo hold']) await send(line);
    await send('Tell Eun about the warning');
    assert.match(data.narration,/on the bridge/);
    assert.equal(data.state.npcKnowledge['Navigator Eun'],undefined);
    await send('Go to bridge');
    const before=data.state;
    await send('Share the warning with Eun?');
    assert.match(data.narration,/You haven’t shared it yet/);
    assert.equal(data.state.npcKnowledge['Navigator Eun'],undefined);
    await send('Ask Eun what she thinks we should do');
    assert.match(data.narration,/someone else can still follow it/);
    data=(await open(campaign,world)).data;
    await send('Ask her why');
    assert.match(data.narration,/turn away from the bridge.*survey probe in the cargo hold/s);
    assert.equal(Boolean(data.state.npcKnowledge['Navigator Eun']?.includes('heard-the-warning')),false);
    assert.equal(data.state.turn,before.turn);
    assert.deepEqual(data.state.stats,before.stats);
    assert.equal(data.state.ending,undefined);
    if(shared) {
      assert.ok(data.director.options.includes('Share the warning with Eun'));
      await send('Tell Eun about the warning');
      assert.match(data.narration,/hear your own voice say that/);
      data=(await open(campaign,world)).data;
      await send('Ask her why');
      assert.match(data.narration,/You let me hear it instead/);
      assert.equal(data.state.turn,before.turn);
      assert.equal(data.state.ending,undefined);
    }
    if(result==='beacon') await send('Go to cargo hold');
    await send(command);
    assert.equal(data.state.ending?.id,result);
    assert.equal(payoff.test(data.narration),shared);
  }
});

test('technique plans do not drain resources and mastery discounts persist without stacking', async () => {
  const world='h-fire', campaign=key();
  let data=(await open(campaign,world)).data;
  const send=async line=>{
    const r=await story(campaign,data.revision,line,{world});
    assert.equal(r.status,200,line);
    return data=r.data;
  };
  const start=data.state;
  for (const line of ['Use Ember Thread after I rest','After I rest, use Ember Thread',
      'Practice Ember Thread when I have enough Qi','Cast Ember Thread before I go to the archive',
      'Use Still Breath instead of Ember Thread?','Use the sword instead of Still Breath', 'Use Ember Thread before I rest']) {
    await send(line);
    assert.deepEqual(data.state.stats,start.stats,line);
    assert.equal(data.state.turn,start.turn,line);
    assert.equal(data.state.techniqueMastery,undefined,line);
    if (line.includes('before I rest')) assert.doesNotMatch(data.narration,/rest first/);
  }
  await send('Tell Lin “my goal is to practice Ember Thread after I rest”');
  assert.equal(data.state.characterMemory.facts['actor:Examiner Lin'].goal,'practice Ember Thread after I rest');
  for(let i=0;i<7;i++) {
    while(data.state.stats.qi<12) await send('Use Still Breath');
    const {stats,turn}=data.state;
    await send(i===0?'Practice Ember Thread while thinking about Still Breath':'Practice Ember Thread');
    assert.equal(data.state.turn,turn+1);
    assert.equal(data.state.stats.xp,stats.xp+2);
    assert.equal(data.state.stats.qi,stats.qi-(i<6?12:10));
    assert.equal(data.state.stats.energy,stats.energy-(i<3?2:1));
    data=(await open(campaign,world)).data;
    assert.equal(data.state.techniqueMastery['Ember Thread'],Math.min(i+1,6));
  }
  const profile=data.state.cultivation.techniques.find(t=>t.name==='Ember Thread');
  assert.deepEqual([profile.mastery,profile.qi,profile.energy],['Mastered',10,1]);
  const mastered=structuredClone(data.state);
  await send('What does Ember Thread cost?');
  assert.match(data.narration,/10 Qi, 1 energy.*Mastered/);
  assert.deepEqual(data.state,mastered);
  await send('Can I use Steam Spiral?');
  assert.match(data.narration,/Steam Spiral requires Fire and Water/);
  assert.deepEqual(data.state,mastered);
  await send('Compare Ember Thread and Steam Spiral');
  assert.match(data.narration,/10 Qi, 1 energy.*Mastered.*Steam Spiral requires Fire and Water/s);
  assert.deepEqual(data.state,mastered);
});

test('all three trials are named correctly and Spirit Core stops spending turns at its cap', async () => {
  const world='h-fire', campaign=key();
  const load=async ()=>(await open(campaign,world)).data;
  let data=await load();
  const send=async message=>{
    const r=await story(campaign,data.revision,message,{world});
    assert.equal(r.status,200,message);
    return data=r.data;
  };
  for (const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza',
    'Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan']) await send(line);

  async function trainTo(level, ready) {
    for (let i=0;i<50 && !(data.state.progression.level===level && (!ready || data.state.stats.qi===100));i++)
      await send(data.state.stats.energy<4?'Rest':'Train to the next stage');
    assert.equal(data.state.progression.level,level);
    if (ready && data.state.stats.energy<4) await send('Rest');
  }
  async function noSpend(line, expected) {
    const {stats,turn,progression}=data.state;
    await send(line);
    assert.match(data.narration,expected,line);
    assert.equal(data.resolved,false);
    assert.deepEqual(data.state.stats,stats);
    assert.deepEqual(data.state.progression,progression);
    assert.equal(data.state.turn,turn);
  }

  await trainTo(3,true);
  await noSpend('Take the Chamber Trial',/opens at Qi Condensation/);
  await send('Take the Prism Trial independently');
  await trainTo(6,true);
  await noSpend('Take the Silent Bell Trial',/opens at Foundation Establishment/);
  await send('Take the Chamber Trial');
  await send('Steady the practice seal');
  await trainTo(9,true);
  await noSpend('Take the Silent Bell Trial',/Finish The Bell Beneath the Rain/);
  for (const line of ['Read the letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower',
    'Tell Mei I promise to keep her safe','Ask her what happened to the bell','Go to the Testing Plaza',
    'Give Lin the evidence for a private inquiry']) await send(line);
  assert.ok(data.state.chapterTwo.ending);
  await noSpend('Take the Prism Trial',/already passed the Prism Trial/);
  await noSpend('Try to take the Prism Trial',/already passed the Prism Trial/);
  await noSpend('Attempt the Chamber Trial',/already passed the Chamber Trial/);
  await noSpend('What is the Silent Bell Trial?',/separate circuit.*4 energy/s);
  assert.equal(data.state.progression.level,9);
  await send('Attempt the Silent Bell Trial');
  assert.equal(data.state.progression.level,10);
  await trainTo(12,false);
  assert.match(data.narration,/core keeps its rhythm/);
  assert.equal(data.state.cultivation.next,null);
  assert.equal(data.state.cultivation.training.canBatch,false);
  data=await load();
  assert.equal(data.state.progression.realm,'Spirit Core — Stage 3');
  assert.ok(!data.director.options.includes('Cultivate'));
  assert.ok(data.director.options.includes('Show my techniques'));
  for (const line of ['Cultivate','Train to the next stage','Break through','What is my next stage?'])
    await noSpend(line,/highest playable stage/i);
  if (data.state.stats.energy<3) await send('Rest');
  await send('Use Still Breath');
  assert.match(data.narration,/Qi settles/);
  assert.equal(data.state.progression.level,12);
});

test('authored exploration describes the scene without time and does not swallow targeted investigation', async () => {
  const campaign=key(), world='t';
  const load=async ()=>(await open(campaign,world)).data;
  let data=await load();
  const send=async (message,expected,spend=0)=>{
    const previous=data.state.turn;
    const r=await story(campaign,data.revision,message,{world});
    assert.equal(r.status,200,message);
    data=r.data;
    assert.match(data.narration,expected,message);
    assert.equal(data.state.turn,previous+spend,message);
  };
  await send('What do I see?',/Tower Lobby.*black glass.*Here: Warden Iri, Recruit Kade/s);
  await send('Show me the map',/Tower Lobby.*Stairwell Landing.*Floor 2 Gate/s);
  await send('How do I get to the stairs?',/Go to Stairwell Landing/);
  await send('Journey to Floor 1',/already at.*Tower Lobby/);
  await send('Go back',/haven’t left your starting place/);
  assert.deepEqual(data.state.clues,[]);
  await send('Observe the interface log',/Ninety-nine earlier attempts/,1);
  await send('Journey to the stairwell',/You arrive at.*Stairwell Landing/,1);
  data=await load();
  await send('Describe my surroundings',/Stairwell Landing.*concrete landing.*Cold air/s);
  assert.doesNotMatch(data.narration,/Warden Iri|Recruit Kade/);
  await send('Where am I?',/You’re at.*Stairwell Landing/);
  await send('Observe the tally marks',/Tally marks in your handwriting/,1);
  assert.equal(data.state.clues.length,2);
  await send('Where was I before this?',/previous stop was.*Tower Lobby/);
  await send('Go back?',/previous stop was.*Tower Lobby/);
  assert.equal(data.state.location,'Stairwell Landing');
  await send('Go back',/You arrive at.*Tower Lobby/,1);
  data=await load();
  await send('Return to the last place',/You arrive at.*Stairwell Landing/,1);
  assert.equal(data.state.clues.length,2);

  const {authored}=await import('../lib/authored.js');
  const {startAdventure,resolveAdventure}=await import('../lib/adventure.js');
  const old=startAdventure(authored.t);
  old.state.location='stair';
  old.state.turn=2;
  old.state.timeline=[{turn:1,action:'investigate',location:'lobby'},{turn:2,action:'travel',location:'stair'}];
  assert.match(resolveAdventure(authored.t,old,{text:'go back',type:'action',action:'travel'}).narration,/You arrive at.*Tower Lobby/);
  assert.equal(old.state.location,'lobby');
});

test('root guidance distinguishes inborn grade, elemental techniques, and earned realms', async () => {
  for (const [world,hint] of [['h',/not confirmed yet/],['h-fire',/Fire · High Grade.*Ember Thread/],
    ['h-dual',/Fire and Water · Normal Grade.*Steam Spiral.*7 Qi/],['h-wood',/Wood · Normal Grade.*Vital Bloom/]]) {
    const campaign=key(), load=async ()=>(await open(campaign,world)).data;
    let data=await load();
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    const before=data.state;
    await send('What does my spirit root do?');
    assert.match(data.narration,hint);
    assert.match(data.narration,/inborn potential, not your realm/);
    assert.deepEqual(data.state,before);
    if (world==='h') {
      assert.doesNotMatch(data.narration,/Void|Ancient|Hollow Draw/);
      for (const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven']) await send(line);
      data=await load();
      const stats=data.state.stats, turn=data.state.turn;
      await send('Ask Lin what does my spirit root do?');
      assert.match(data.narration,/Lin is at the Testing Plaza/);
      await send('What is the difference between root grade and realm?');
      assert.match(data.narration,/Void · Ancient Grade.*Hollow Draw/);
      assert.deepEqual(data.state.stats,stats);
      assert.equal(data.state.turn,turn);
    }
  }
});

test('Lin carries the Chamber Trial method into the Chapter III inquiry without making it a requirement', async () => {
  for (const [method,command,detail] of [['steady','Steady the practice seal',/tracing paper flat/],
     ['redirect','Redirect the surge',/turn the lamp sideways/],[null,null,null]]) {
    const world='h-fire', campaign=key(), load=async ()=>(await open(campaign,world)).data;
    let data=await load();
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    for (const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza',
      'Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan']) await send(line);
    if (command) {
      for (const level of [3,6]) {
        for (let i=0;i<30 && !(data.state.progression.level===level && data.state.stats.qi===100);i++)
          await send(data.state.stats.energy<4?'Rest':'Train to the next stage');
        if (data.state.stats.energy<4) await send('Rest');
        assert.equal(data.state.progression.level,level);
        assert.ok(data.state.cultivation.next.ready);
        if (level===3) await send('Take the Prism Trial independently');
      }
      await send('Take the Chamber Trial');
      await send(command);
    }
    for (const line of ['Read the letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower',
      'Ask Mei about the bell order','Go to Testing Plaza','Give Lin the evidence for a private inquiry','Continue to Chapter III']) await send(line);
    const turn=data.state.turn, xp=data.state.stats.xp;
    await send('Check Lin’s second seal?');
    assert.equal(data.state.turn,turn);
    assert.equal(data.state.chapterThree.record,null);
    await send('Check Lin’s second seal');
    assert.match(data.narration,/second seal matches the register/);
    assert.equal(data.state.chapterThree.sealMethod,method??undefined);
    assert.equal(data.state.stats.xp,xp+1);
    assert.equal(data.state.turn,turn+1);
    if (detail) assert.match(data.narration,detail);
    else assert.doesNotMatch(data.narration,/tracing paper flat|turn the lamp sideways/);
    data=await load();
    await send('Review the gate record');
    assert.equal(data.state.turn,turn+1);
    if (detail) assert.match(data.narration,detail);
    await send('Go to the South Gate');
    await send('Seal the shared record');
    assert.equal(data.state.chapterThree.ending.title,'Under Two Keys');
  }
});

test('Tower countdown follows paid turns, not questions, and expires once', async () => {
  const identity={world:'t',key:key()};
  const load=async ()=>(await post('/api/campaign',{...identity,resumeOnly:true})).data;
  let data=(await post('/api/campaign',identity)).data;
  const send=async message=>{
    const r=await post('/api/story',{...identity,revision:data.revision,requestId:requestId(),message});
    assert.equal(r.status,200,message);
    return data=r.data;
  };
  assert.equal(data.director.countdown,'8 turns until the first cull.');
  await send('Read the interface log');
  const before=structuredClone(data.state);
  await send('How much time do I have?');
  assert.match(data.narration,/7 turns until the first cull/);
  assert.deepEqual(data.state,before);
  for (const action of Array.from({length:6},(_,j)=>j%2?'Go to Tower Lobby':'Go to Stairwell Landing')) await send(action);
  data=await load();
  assert.equal(data.director.countdown,'1 turn until the first cull.');
  await send('Check the countdown');
  assert.equal(data.state.turn,7);
  assert.ok(!data.state.sceneEvents.includes('cull'));
  await send('Go to Stairwell Landing');
  assert.match(data.narration,/countdown flashes red/);
  assert.equal(data.director.countdown,'The first cull has begun.');
  await send('Go to Tower Lobby');
  assert.doesNotMatch(data.narration,/countdown flashes red/);
  await send('Show Kade the attempt log');
  assert.match(data.narration,/cull has started/);
  assert.equal(data.state.towerLog,undefined);
  assert.equal(data.state.sceneEvents.filter(e=>e==='cull').length,1);
});

test('Tower lets players reconsider secrecy before the cull without duplicating trust', async () => {
  const identity={world:'t',key:key()};
  let current=(await post('/api/campaign',identity)).data;
  const send=async message=>{
    const r=await post('/api/story',{...identity,revision:current.revision,requestId:requestId(),message});
    assert.equal(r.status,200,message);
    return current=r.data;
  };
  await send('Read the interface log');
  await send('Keep the log to yourself');
  current=(await post('/api/campaign',{...identity,resumeOnly:true})).data;
  assert.ok(current.director.options.includes('Show Kade the attempt log'));
  const before=structuredClone(current.state);
  await send('Should I show Kade the attempt log?');
  assert.match(current.narration,/change your mind before the cull/);
  assert.deepEqual(current.state,before);
  await send('Show Kade the attempt log');
  assert.match(current.narration,/waits for a nod/);
  assert.equal(current.state.towerLog,'shared');
  assert.equal(current.state.turn,before.turn+1);
  const shared=structuredClone(current.state);
  await send('Show Kade the attempt log');
  assert.deepEqual(current.state,shared);
  await send('Show Iri the attempt log');
  assert.match(current.narration,/Kade has already seen it/);
  await send('Keep the log to yourself');
  assert.deepEqual(current.state,shared);
});

test('custom finales require the actual recipient or story target, not a single keyword', async () => {
  for (const [genre, unrelated, finish, ending] of [
    ['Fantasy', ['Give Tess the evidence', 'Give Tess the evidence about the authorities', 'Confront Tess about the culprit', 'Should I bring the ledger to the authorities?'],
      'Hand the ledger to the magistrate', 'Justice by the Book'],
    ['Mystery', ['Take the file to Tess', 'Deliver flowers to the newspaper'],
      'Send the evidence to the press', 'Front Page'],
    ['Horror', ['Burn my spare shirt', 'Seal my bag'],
      'Destroy the journal', 'The Bargain Broken'],
    ['Slice of Life', [], null, 'A Fair Trade'],
  ]) {
    const custom={genre,setting:'Paper Moon',hero:'Kai',companion:'Tess'};
    const {data:preview}=await post('/api/adventures',custom);
    const identity={world:preview.id,key:key(),custom};
    let current=(await post('/api/campaign',identity)).data;
    const send=async message=>{
      const r=await post('/api/story',{...identity,revision:current.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);
      return current=r.data;
    };
    for(let i=0;i<9&&current.state.clues.length<4;i++) await send(current.director.options[0]);
    assert.equal(current.state.clues.length,4,genre);
    current=(await post('/api/campaign',{...identity,resumeOnly:true})).data;
    const before=structuredClone(current.state);
    const command=finish ?? current.director.options[0];
    for(const message of [...unrelated,command+'?',command+' after I rest',command+' once we have talked']){
      await send(message);
      assert.deepEqual(current.state,before,message);
    }
    await send(command);
    assert.equal(current.state.ending?.title,ending,current.narration);
  }
});

test('custom investigation distinguishes an object, a location and a future action', async () => {
  const custom={genre:'Fantasy',setting:'Paper Moon',hero:'Kai',companion:'Tess'};
  const {data:preview}=await post('/api/adventures',custom);
  const identity={world:preview.id,key:key(),custom};
  const open=async()=> (await post('/api/campaign',{...identity,resumeOnly:true})).data;
  let current=(await post('/api/campaign',identity)).data;
  const send=async message=>{
    const r=await post('/api/story',{...identity,revision:current.revision,requestId:requestId(),message});
    assert.equal(r.status,200,message);
    return current=r.data;
  };
  const initial=structuredClone(current.state);
  for(const message of ['Search my bag','Search my bag in the Market Square','Check my coins','Search the stalls after I rest','Search the stalls after resting','Never search the stalls','Can I search the stalls?']){
    await send(message);
    assert.deepEqual(current.state,initial,message);
  }
  await send('Look for coins among the market stalls');
  assert.match(current.narration,/Strange coins/);
  current=await open();
  await send('Read about the crest');
  assert.match(current.narration,/Old Library/);
  assert.equal(current.state.turn,1);
  await send('Go to Old Library');
  await send('Check the scrolls');
  assert.match(current.narration,/crest in the records/);
  const witness=current.director.options[0];
  const before=structuredClone(current.state);
  await send(witness+' once we rest');
  assert.deepEqual(current.state,before);
  await send(witness);
  assert.match(current.narration,/page that survived/);
});

test('Hollow Star approach follow-ups keep Jae as the speaker after reload', async () => {
  const campaign=key();
  let current=(await open(campaign)).data;
  const send=async message=>{
    const r=await story(campaign,current.revision,message);
    assert.equal(r.status,200,message);
    return current=r.data;
  };
  await send('Investigate my spirit roots');
  await send('Ask Jae to check the watch roster');
  current=(await open(campaign)).data;
  const before=structuredClone(current.state);
  assert.equal(before.conversation.person,'Guard Jae');
  for(const message of ['Go to him and ask about it','Walk over to him and ask about it','Ask him why']){
    await send(message);
    assert.match(current.narration,/Nobody signed mine/,message);
    assert.deepEqual(current.state,before,message);
  }
  await send('Yes');
  assert.deepEqual(current.state,before);
  await send('Go to Lin and ask about it');
  assert.equal(current.state.conversation.person,'Examiner Lin');
  assert.equal(current.state.conversation.offer,'prism');
});

test('Tower: Kade remembers only evidence the player actually tells him', async () => {
  const identity={world:'t',key:key()};
  let current=(await post('/api/campaign',identity)).data;
  const send=async message=>{
    const r=await post('/api/story',{...identity,revision:current.revision,requestId:requestId(),message});
    assert.equal(r.status,200,message);
    return current=r.data;
  };
  const known=()=>current.state.npcKnowledge['Recruit Kade']??[];
  assert.match((await send('Tell Kade about the tally marks')).narration,/haven’t found any tally marks/);
  assert.equal(current.state.turn,0);
  for (const action of ['Read the interface log','Keep the log to yourself','Go to Stairwell Landing',
      'Inspect the stairwell wall','Go to Tower Lobby']) await send(action);
  const turn=current.state.turn;
  await send('Tell Kade about the tally marks?');
  assert.ok(!known().includes('t2'));
  assert.match((await send('Tell Kade about the tally marks')).narration,/You describe the scratches.*Iri/s);
  assert.deepEqual(known(),['t2']);
  assert.equal(current.state.towerLog,'private');
  assert.equal(current.state.turn,turn);
  current=(await post('/api/campaign',{...identity,resumeOnly:true})).data;
  assert.match((await send('Ask him what the marks mean')).narration,/marks you told me about/);
  await send('Tell Kade about the tally marks');
  assert.deepEqual(known(),['t2']);
  assert.equal(current.state.turn,turn);
});

test('adventure recaps report recorded evidence and the next lead without taking a turn', async () => {
  const custom={genre:'Fantasy',setting:'Paper Moon',hero:'Kai',companion:'Tess'};
  const {data:preview}=await post('/api/adventures',custom);
  for(const world of ['t','n',preview.id]){
    const identity={world,key:key(),...(world===preview.id ? {custom} : {})};
    let current=(await post('/api/campaign',identity)).data;
    const send=async message=>{
      const r=await post('/api/story',{...identity,revision:current.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);
      return current=r.data;
    };
    const opening=structuredClone(current.state);
    await send('Catch me up');
    assert.deepEqual(current.state,opening);
    assert.match(current.narration,/No clues found yet/);
    assert.ok(current.narration.includes(current.director.options[0]),current.narration);
    for(let i=0;i<8&&current.state.clues.length<2;i++) await send(current.director.options[0]);
    assert.equal(current.state.clues.length,2);
    current=(await post('/api/campaign',{...identity,resumeOnly:true})).data;
    const before=structuredClone(current.state);
    await send('What did I just find?');
    assert.deepEqual(current.state,before);
    assert.ok(current.narration.includes(before.clues.at(-1)),current.narration);
    assert.ok(!current.narration.includes(before.clues[0]),current.narration);
    await send('Remind me what happened');
    assert.deepEqual(current.state,before);
    assert.ok(current.narration.includes(current.director.options[0]),current.narration);
    assert.match(current.narration,/2 clues recorded/);
    await send('Show my clues');
    for(const clue of before.clues) assert.ok(current.narration.includes(clue),current.narration);
    if(world===preview.id){
      for(let i=0;i<10&&!current.state.ending;i++) await send(current.director.options[0]);
      assert.ok(current.state.ending,current.narration);
      const finished=structuredClone(current.state);
      await send('Recap the story');
      assert.deepEqual(current.state,finished);
      assert.ok(current.narration.includes(finished.ending.title),current.narration);
      assert.doesNotMatch(current.narration,/Next:/);
    }
  }
});

test('rest questions predict capped recovery and never spend a turn', async () => {
  const campaign=key();
  let current=(await open(campaign,'h-fire')).data;
  const send=async message=>{
    const r=await story(campaign,current.revision,message,{world:'h-fire'});
    assert.equal(r.status,200,message);
    return current=r.data;
  };
  const start=structuredClone(current.state);
  await send('Should I rest?');
  assert.deepEqual(current.state,start);
  assert.match(current.narration,/already full/);
  await send('Cultivate');
  current=(await open(campaign,'h-fire')).data;
  const tired=structuredClone(current.state);
  for(const message of ['What happens if I rest?','How much energy does resting restore?','Will resting restore my Qi?','Rest?']){
    await send(message);
    assert.deepEqual(current.state,tired,message);
    assert.match(current.narration,/recover 4 energy and 0 HP/);
    assert.match(current.narration,/1 turn.*does not restore Qi/);
  }
  await send('Rest');
  assert.equal(current.state.turn,tired.turn+1);
  assert.equal(current.state.stats.energy,tired.stats.energy+4);
  assert.equal(current.state.stats.qi,tired.stats.qi);
  assert.match(current.narration,/recover 4 energy and 0 HP/i);
  for(let i=0;i<7;i++) await send('Cultivate');
  const depleted=structuredClone(current.state);
  await send('How much energy will I get back if I rest?');
  assert.match(current.narration,/recover 24 energy/);
  assert.deepEqual(current.state,depleted);
  for (const line of ['How many rests to fully recover?','Rest until fully recovered']) {
    await send(line);
    assert.match(current.narration,/2 rests.*recover 24 energy.*nothing is queued/s);
    assert.deepEqual(current.state,depleted);
  }
  await send('How many rests to full health?');
  assert.match(current.narration,/HP is already full/);
  assert.deepEqual(current.state,depleted);
  await send('How many rests to full energy?');
  assert.match(current.narration,/2 rests.*to refill energy/);
  assert.deepEqual(current.state,depleted);
  for (const [line,answer] of [
    ['Rest until my energy is full',/2 rests.*refill energy/],
    ['How many rests until I have full energy?',/2 rests.*refill energy/],
    ['Sleep until my HP is full',/HP is already full/],
    ['Rest until my Qi is full',/Rest does not restore Qi/],
    ['Rest until the bell rings',/doesn’t queue repeated rests/],
    ['Take a break for 3 turns',/doesn’t queue repeated rests/],
    ['Rest for five minutes',/Rest uses story turns, not minutes or hours/],
    ['Sleep for 8 hours',/Rest uses story turns, not minutes or hours/],
    ['Rest for 1.5 hours',/Rest uses story turns, not minutes or hours/],
    ['Sleep overnight',/Rest uses story turns, not minutes or hours/],
    ['Rest without spending a turn',/Rest always takes 1 story turn/],
    ['Can I rest without advancing time?',/Rest always takes 1 story turn/],
    ['How long does resting take?',/Rest takes 1 turn/],
  ]) {
    await send(line);
    assert.match(current.narration,answer,line);
    assert.deepEqual(current.state,depleted,line);
  }
  await send('Catch my breath');
  assert.equal(current.state.stats.energy,depleted.stats.energy+24);
  assert.equal(current.state.turn,depleted.turn+1);
  const partlyRested=structuredClone(current.state);
  await send('Take a rest after I speak to Lin');
  assert.match(current.narration,/No action taken/);
  assert.deepEqual(current.state,partlyRested);
  await send('How many turns of rest do I need to recover?');
  assert.match(current.narration,/1 rest.*recover 4 energy/);
  await send('Take a rest');
  assert.equal(current.state.stats.energy,current.state.stats.energyMax);
  assert.equal(current.state.turn,partlyRested.turn+1);
});

test('technique comparisons answer both named moves without casting either', async () => {
  for (const world of ['h-fire','h-dual','h-wood']) {
    const campaign=key();
    const load=async()=>(await open(campaign,world)).data;
    let current=await load();
    const send=async message=>{
      const r=await story(campaign,current.revision,message,{world});
      assert.equal(r.status,200,message);
      return current=r.data;
    };
    const first=structuredClone(current.state);
    await send('What’s the difference between Ember Thread and Steam Spiral?');
    assert.deepEqual(current.state,first);
    assert.doesNotMatch(current.narration,/Still Breath/);
    assert.match(current.narration,/Ember Thread.*Steam Spiral/s);
    if(world==='h-wood') assert.match(current.narration,/Ember Thread requires Fire.*Steam Spiral requires Fire and Water/s);
    if(world==='h-fire') assert.match(current.narration,/12 Qi, 2 energy.*Steam Spiral requires Fire and Water/s);
    if(world!=='h-dual') continue;
    assert.match(current.narration,/Steam Spiral.*Unlocks at Qi Condensation/s);
    for(const line of ['Inspect the pillar','Inspect the prism']) await send(line);
    for(let i=0;i<12 && !(current.state.progression.level===3&&current.state.cultivation.next.ready);i++)
      await send(current.state.stats.energy<4?'Rest':'Train to the next stage');
    await send('Take the Prism Trial independently');
    assert.equal(current.state.progression.level,4);
    await send('How does Steam Spiral compare with Ember Thread?');
    assert.match(current.narration,/Steam Spiral.*Cultivate first/s);
    while(current.state.stats.qi<22 || current.state.stats.energy<6)
      await send(current.state.stats.energy<6?'Rest':'Cultivate');
    current=await load();
    const ready=structuredClone(current.state);
    await send('Ask Lin to compare Steam Spiral and Ember Thread');
    assert.match(current.narration,/Steam Spiral.*22 Qi, 6 energy.*Ready now.*Ember Thread.*12 Qi, 2 energy.*Ready now/s);
    assert.deepEqual(current.state,ready);
    await send('Use Steam Spiral');
    assert.equal(current.state.turn,ready.turn+1);
    assert.equal(current.state.stats.qi,ready.stats.qi-22);
    assert.equal(current.state.stats.energy,ready.stats.energy-6);
    assert.equal(current.state.stats.xp,ready.stats.xp+3);
    assert.equal(current.state.trainingShield,true);
  }
});

test('travel plans do not move the player or spend turns before their condition', async () => {
  const {interpret}=await import('../lib/intent.js');
  assert.equal(interpret('Go to The Room After Dark').action,'travel');
  assert.equal(interpret('Ask Lin to go to Sect Archive after I rest').type,'dialogue');
  for (const [world, destination] of [['h','Sect Archive'],['t','Stairwell Landing']]) {
    const campaign=key();
    const load=async ()=>(await open(campaign,world)).data;
    let data=await load();
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    const initial=structuredClone(data.state);
    for (const command of [
      `Go to ${destination} after I rest`,
      `After I rest, go to ${destination}`,
      `Head to ${destination} once we finish talking`,
      `Go to ${destination} only if it is safe`,
      `Go to ${destination} after resting and then Look around`,
    ]) {
      await send(command);
      assert.match(data.narration,/No action taken/,command);
      assert.doesNotMatch(data.narration,/I handled the first part/,command);
      assert.deepEqual(data.state,initial,command);
    }
    await send(`Go to ${destination}`);
    assert.match(data.narration,/You arrive at/);
    assert.equal(data.state.turn,initial.turn+1);
    assert.equal(data.state.location,destination);
    data=await load();
    const arrived=structuredClone(data.state);
    await send('Go back after I rest');
    assert.match(data.narration,/Send “Rest” to rest first/);
    assert.deepEqual(data.state,arrived);
  }
});

test('Hollow Star directions reveal the chamber only after reading folio seven', async () => {
  const campaign=key();
  const load=async()=>(await open(campaign)).data;
  let current=await load();
  const send=async message=>{
    const r=await story(campaign,current.revision,message);
    assert.equal(r.status,200,message);
    return current=r.data;
  };
  const start=structuredClone(current.state);
  await send('Show me the map');
  assert.match(current.narration,/Testing Plaza.*Sect Archive/s);
  assert.doesNotMatch(current.narration,/Sealed Chamber/);
  assert.deepEqual(current.state,start);
  await send('What do I see here?');
  assert.match(current.narration,/pillar.*Jae/s);
  assert.deepEqual(current.state,start);
  for (const command of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven']) await send(command);
  current=await load();
  const afterFolio=structuredClone(current.state);
  await send('How do I get to the Sealed Chamber?');
  assert.match(current.narration,/Testing Plaza first.*Enter the Sealed Chamber/s);
  assert.deepEqual(current.state,afterFolio);
  await send('Go to Testing Plaza');
  await send('Show me the map');
  assert.match(current.narration,/Sealed Chamber/);
  await send('Enter the Sealed Chamber');
  const chamber=structuredClone(current.state);
  await send('Describe my surroundings');
  assert.match(current.narration,/fresh marks/);
  assert.deepEqual(current.state,chamber);
  await send('Inspect the chamber seal');
  assert.match(current.narration,/folded requisition/);
  assert.equal(current.state.clues.length,chamber.clues.length+1);
});

test('Lantern Lane gives Haru a personal stake and waits for an explicit festival choice', async () => {
  for (const [option,message,endingText] of [
    ['a','Offer to share the festival stall',/Half the stall money/],
    ['b','Enter the festival cooking contest',/pot has been scraped clean/],
  ]) {
    const world='p7', campaign=key(), load=async()=>(await open(campaign,world)).data;
    let data=await load();
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    assert.match(data.turns[0].text,/forty bowls.*first bowl/s);
    await send('Ask Haru about the first bowl');
    assert.match(data.narration,/never charged the lantern lighter/);
    assert.equal(data.state.turn,0);
    await send(data.director.options[0]);
    data=await load();
    await send('Ask him why');
    assert.match(data.narration,/knew the recipe/);
    assert.equal(data.state.turn,1);
    for (let i=0;i<7 && data.state.clues.length<4;i++) await send(data.director.options[0]);
    assert.equal(data.state.clues.length,4);
    data=await load();
    const {turn,stats}=data.state;
    await send('Ask Haru about the festival');
    assert.match(data.narration,/share the stall and the money.*only afford one pot/s);
    assert.equal(data.state.turn,turn);
    assert.deepEqual(data.state.stats,stats);
    const before=structuredClone(data.state);
    for (const probe of ['Talk to Landlord Mr. Kessel kindly about the missing sacks','Cook for the contest judges to try a sample',message+'?']) {
      await send(probe);
      assert.deepEqual(data.state,before,probe);
    }
    await send(message);
    assert.equal(data.state.ending?.id,option);
    assert.match(data.narration,endingText);
    assert.equal((await load()).state.ending.id,option);
  }
});

test('every public preset reaches both of its own endings and keeps the choice after reload', async () => {
  const response=await fetch(base+'/api/adventures');
  assert.equal(response.status,200);
  const {worlds}=await response.json();
  assert.equal(worlds.length,14);
  for (const {id:world,title} of worlds) {
    const outcomes=[];
    for (const [index,ending] of ['a','b'].entries()) {
      const identity={world,key:key()};
      let current=(await post('/api/campaign',identity)).data;
      const send=async message=>{
        const result=await post('/api/story',{...identity,revision:current.revision,requestId:requestId(),message});
        assert.equal(result.status,200,title+': '+message);
        return current=result.data;
      };
      assert.equal(current.state.turn,0,title);
      for(let i=0;i<10&&current.state.clues.length<4;i++){
        const previous=current.state.turn;
        const action=current.director.options[0];
        await send(action);
        assert.equal(current.state.turn,previous+1,title+': '+action+' → '+current.narration);
        assert.equal(current.state.ending,undefined,title);
      }
      assert.equal(current.state.clues.length,4,title);
      if (world==='p6' && ending==='a') {
        assert.equal(current.director.options[0],'Go to Training Floor');
        await send(current.director.options[0]);
        assert.equal(current.state.ending,undefined);
      }
      const choice=current.director.options[index], turn=current.state.turn;
      assert.ok(choice,title+': missing ending '+ending);
      const before=structuredClone(current.state);
      for (const probe of [choice+'?',choice+' after I rest']) {
        await send(probe);
        assert.deepEqual(current.state,before,title+': '+probe+' changed progress');
      }
      await send(choice);
      assert.equal(current.state.ending?.id,ending,title+': '+choice+' → '+current.narration);
      assert.equal(current.state.turn,turn+1,title);
      const saved=await post('/api/campaign',{...identity,resumeOnly:true});
      assert.equal(saved.status,200,title);
      assert.deepEqual(saved.data.state.ending,current.state.ending,title);
      outcomes.push(saved.data.state.ending.title);
    }
    assert.notEqual(outcomes[0],outcomes[1],title);
  }
});


test('Maple Academy gives Mina a stake in the letters and counts two different costs', async () => {
  for (const [index,line] of [[0,/rehearsal tomorrow.*rumors/s],[1,/correction on the music-room door/]]) {
    const identity={world:'p1',key:key()};
    let current=(await post('/api/campaign',identity)).data;
    assert.match(current.turns[0].text,/second piano stool/);
    const send=async message=>{
      const result=await post('/api/story',{...identity,revision:current.revision,requestId:requestId(),message});
      assert.equal(result.status,200,message);
      return current=result.data;
    };
    await send('Ask Mina about the letters');
    assert.match(current.narration,/my duet partner stopped coming/i);
    assert.doesNotMatch(current.narration,/locker|wrote the letters/);
    assert.equal(current.state.turn,0);
    current=(await post('/api/campaign',{...identity,resumeOnly:true})).data;
    await send('Ask her why');
    assert.match(current.narration,/I don’t want a grand confession/);
    assert.equal(current.state.turn,0);
    for(let i=0;i<8&&current.state.clues.length<4;i++) await send(current.director.options[0]);
    assert.equal(current.state.clues.length,4);
    current=(await post('/api/campaign',{...identity,resumeOnly:true})).data;
    const existingTurn=current.state.turn;
    await send('Ask Mina about the letters');
    assert.match(current.narration,/leave the private lines out/);
    assert.equal(current.state.turn,existingTurn);
    assert.equal(current.state.ending,undefined);
    await send(current.director.options[index]);
    assert.match(current.narration,line);
  }
});

test('Hollow Star effigy practice is local, explicit, and honors the Water shield', async () => {
  const world='h-dual', campaign=key();
  let current=(await open(campaign,world)).data;
  const send=async message=>{
    const result=await story(campaign,current.revision,message,{world});
    assert.equal(result.status,200,message);
    return current=result.data;
  };
  const start=structuredClone(current.state);
  await send('Can I spar with the training effigy?');
  assert.match(current.narration,/Testing Plaza.*4 energy/s);
  assert.deepEqual(current.state,start);
  await send('Attack the training effigy after I rest');
  assert.match(current.narration,/No action taken/);
  assert.deepEqual(current.state,start);
  await send('Go to Sect Archive');
  const archive=structuredClone(current.state);
  await send('Attack the training effigy');
  assert.match(current.narration,/effigy is at the Testing Plaza/);
  assert.deepEqual(current.state,archive);
  await send('Go to Testing Plaza');
  await send('Use Stillwater Veil');
  current=(await open(campaign,world)).data;
  const shielded=structuredClone(current.state);
  await send('Spar with the training effigy');
  assert.equal(current.state.turn,shielded.turn+1);
  assert.equal(current.state.stats.energy,shielded.stats.energy-4);
  assert.equal(current.state.stats.hp,shielded.stats.hp);
  if (current.state.cultivation.shield) {
    assert.match(current.narration,/land a clean hit/);
    assert.equal(current.state.stats.xp,shielded.stats.xp+2);
  } else {
    assert.match(current.narration,/shield catches/);
    assert.equal(current.state.stats.xp,shielded.stats.xp);
  }
});

test('the signed-order choices stop suggesting a warning that Wen already heard', async () => {
  const campaign = key();
  await open(campaign);
  let revision = 0;
  async function send(message) {
    const {data,status} = await story(campaign, revision, message);
    assert.equal(status, 200, message);
    revision = data.revision;
    return data;
  }
  for (const message of ['Inspect the pillar','Inspect the prism','Go to the Sect Archive','Read folio seven',
    'Go to the Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal']) await send(message);
  const archive = 'Go to Sect Archive', plaza = 'Go to Azure Sect — Testing Plaza';
  const warning = 'Warn Wen Ruo about the signed order', report = 'Tell Examiner Lin about the murder plan';
  const detour = (await open(campaign)).data;
  assert.ok(detour.director.options.includes(archive));
  assert.ok(detour.director.options.includes(plaza));
  assert.ok((await send(archive)).director.options.includes(warning));
  const warned = await send(warning);
  assert.ok(!warned.director.options.includes(warning), 'hide an already completed optional warning');
  const reloaded = (await open(campaign)).data;
  assert.equal(reloaded.director.recommendedNext, plaza);
  assert.deepEqual(reloaded.director.options, warned.director.options);
  const repeat = await send(warning);
  assert.equal(repeat.state.turn, warned.state.turn);
  const returned = await send(plaza);
  assert.equal(returned.director.recommendedNext, report);
  assert.ok(!returned.director.options.includes(archive), 'no repeat detour now that Wen knows');
  assert.ok(returned.director.options.some(option => /Jae/.test(option)), 'a separate optional witness still matters');
  assert.match((await send(report)).narration, /Wen Ruo is already waiting/);
});

test('Blackwood Manor lets Wynn weigh the journal without committing to either ending', async () => {
  for (const [index,tradeoff] of [[0,/wish we still had the journal/],[1,/outside as proof.*starts the tune again/s]]) {
    const identity = {world:'p14',key:key()};
    let current = (await post('/api/campaign',identity)).data;
    assert.match(current.turns[0].text,/misses the third/);
    const send = async message => {
      const r = await post('/api/story',{...identity,revision:current.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);
      return current=r.data;
    };
    await send('Wynn, what do you know about the whistle?');
    assert.match(current.narration,/Don’t whistle it back/);
    assert.equal(current.state.turn,0);
    assert.doesNotMatch(current.narration,/journal|bargain/);
    current=(await post('/api/campaign',{...identity,resumeOnly:true})).data;
    await send('Ask them why');
    assert.match(current.narration,/finish the tune/);
    assert.equal(current.state.turn,0);
    for(let i=0;i<8&&current.state.clues.length<4;i++) await send(current.director.options[0]);
    assert.equal(current.state.clues.length,4);
    const before=current.state.turn;
    await send('Ask Wynn about the noise');
    assert.match(current.narration,/still have a record/);
    assert.equal(current.state.turn,before);
    assert.equal(current.state.ending,undefined);
    await send(current.director.options[index]);
    assert.match(current.narration,tradeoff);
    assert.equal(current.state.ending.id,index===0?'a':'b');
  }
});

test('Action adventures require an actual duel challenge; Iron Gate also requires the floor', async () => {
  const custom = {genre:'Action',setting:'Copper Spire',hero:'Ari',companion:'Ren'};
  const customWorld=(await post('/api/adventures',custom)).data.id;
  for (const [world,choice] of [['p6','a'],['p6','b'],['p5','a'],[customWorld,'a']]) {
    const identity={world,key:key(),...(world===customWorld?{custom}:{})};
    let current=(await post('/api/campaign',identity)).data;
    const send=async message=>{
      const {status,data}=await post('/api/story',{...identity,message,requestId:requestId(),revision:current.revision});
      assert.equal(status,200,message);
      return current=data;
    };
    if(world==='p6'){
      await send('Ask Dex about my rank');
      assert.match(current.narration,/board decides/);
      assert.equal(current.state.turn,0);
    }
    for(let i=0;i<8&&current.state.clues.length<4;i++) await send(current.director.options[0]);
    assert.equal(current.state.clues.length,4);
    current=(await post('/api/campaign',{...identity,resumeOnly:true})).data;
    const duel=world==='p6'?'Challenge Guild Master Drake on the Training Floor':current.director.options[0];
    const target=duel.replace(/^Challenge /,'').replace(/ on the Training Floor$/,'');
    const turn=current.state.turn, location=current.state.location;
    for(const probe of ['Challenge '+target+' to explain the ranking ledger','Should I challenge '+target+' to a duel?']){
      await send(probe);
      assert.equal(current.state.ending,undefined,probe);
      assert.equal(current.state.turn,turn,probe);
      assert.equal(current.state.location,location,probe);
    }
    if(world==='p6'){
      assert.equal(current.state.location,'Vault');
      assert.equal(current.director.options[0],'Go to Training Floor');
      assert.ok(current.director.options.includes('File the results with the council'));
      await send(duel);
      assert.match(current.narration,/Training Floor/);
      assert.equal(current.state.ending,undefined);
      assert.equal(current.state.turn,turn);
      assert.equal(current.state.location,location);
      await send('Ask Dex whether the board rank is what I can really do');
      assert.match(current.narration,/correct the record/);
      assert.equal(current.state.turn,turn);
      if(choice==='a'){
        await send('Go to Training Floor');
        assert.equal(current.state.location,'Training Floor');
        const atFloor=current.state.turn;
        await send('Challenge '+target+' to explain the ranking ledger');
        assert.equal(current.state.ending,undefined);
        assert.equal(current.state.turn,atFloor);
        await send('Challenge '+target+' to a duel');
        assert.match(current.narration,/witnessed the contest/);
      } else {
        await send('File the results with the council');
        assert.match(current.narration,/corrected result is in the ledger/);
      }
    } else await send(duel);
    assert.equal(current.state.ending?.id,choice,world);
    const saved=(await post('/api/campaign',{...identity,resumeOnly:true})).data;
    assert.deepEqual(saved.state.ending,current.state.ending);
  }
});

test('mastery advice shows real savings and counts only successful uses after reload', async () => {
  const campaign=key(), world='h-fire';
  let current=(await open(campaign,world)).data;
  const send=async message=>{
    const {status,data}=await story(campaign,current.revision,message,{world});
    assert.equal(status,200,message);
    return current=data;
  };
  const question='How many more uses until I master Ember Thread?';
  const start=current.state;
  await send(question);
  assert.match(current.narration,/3 more successful uses.*Practiced.*1 less energy/s);
  assert.deepEqual(current.state,start);
  await send('Use Ember Thread after I rest');
  assert.equal(current.state.turn,0);
  for(let i=0;i<3;i++) await send('Use Ember Thread');
  current=(await open(campaign,world)).data;
  const practiced=current.state;
  await send(question);
  assert.match(current.narration,/12 Qi, 1 energy.*3 more successful uses.*Mastered.*2 less Qi/s);
  assert.deepEqual(current.state,practiced);
  for(let i=0;i<3;i++) await send('Use Ember Thread');
  await send(question);
  assert.match(current.narration,/10 Qi, 1 energy.*Mastered.*highest mastery/s);
  assert.doesNotMatch(current.narration,/more successful uses/);
  await send('How does technique mastery work?');
  assert.match(current.narration,/costs never drop below 1 energy.*only successful uses/is);
});

test('Neon Harbor finds the missing brother and requires an explicit rescue choice', async () => {
  for (const [id, command, consequence] of [
    ['a','Trade the order for Toma’s release',/only worker on the launch/],
    ['b','Publish the transfer order',/six tired workers behind him/],
  ]) {
    const world='p13', campaign=key(), load=async()=>(await open(campaign,world)).data;
    let data=await load();
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    assert.match(data.turns[0].text,/Toma’s work boots/);
    await send('Ask Sam about my brother');
    assert.match(data.narration,/taught me to read the harbor marks/);
    assert.equal(data.state.turn,0);
    await send(data.director.options[0]);
    data=await load();
    await send('Ask him why');
    assert.match(data.narration,/old quarantine pier/);
    assert.equal(data.state.turn,1);
    for(let i=0;i<8 && data.state.clues.length<4;i++) await send(data.director.options[0]);
    assert.equal(data.state.clues.length,4);
    data=await load();
    await send('Ask Sam about Toma');
    assert.match(data.narration,/boots back on him tonight.*morning launch/s);
    const before=structuredClone(data.state);
    for(const probe of [command+'?','Confront Mr. Ashcroft about the order','Publish the weather report']) {
      await send(probe);
      assert.deepEqual(data.state,before,probe);
    }
    await send(command);
    assert.equal(data.state.ending?.id,id);
    assert.match(data.narration,consequence);
    assert.equal((await load()).state.ending.id,id);
  }
});

test('cultivation energy check distinguishes one drill from a full stage and includes trial cost', async () => {
  const campaign=key(), world='h-fire';
  let data=(await open(campaign,world)).data;
  const send=async line=>{
    const r=await story(campaign,data.revision,line,{world});
    assert.equal(r.status,200,line);
    return data=r.data;
  };
  let before=structuredClone(data.state);
  await send('Do I have enough energy to train?');
  assert.match(data.narration,/one cultivation turn costs 4 energy.*100/s);
  assert.deepEqual(data.state,before);
  await send('Can I reach the next stage without resting?');
  assert.match(data.narration,/12 energy.*3 cultivation turns/s);
  assert.deepEqual(data.state,before);
  await send('Train to the next stage');
  await send('Train to the next stage');
  await send('Spar with the training effigy');
  await send('Spar with the training effigy');
  assert.deepEqual([data.state.progression.level,data.state.stats.qi,data.state.stats.energy],[3,0,40]);
  data=(await open(campaign,world)).data;
  before=structuredClone(data.state);
  await send('Ask Lin can I reach the next stage without resting?');
  assert.match(data.narration,/44 energy.*10 cultivation turns.*4 for the Prism Trial.*40 energy now.*rest.*Finish the prism test/s);
  assert.deepEqual(data.state,before);
  await send('Train to the next stage');
  assert.equal(data.state.stats.energy,0);
  before=structuredClone(data.state);
  await send('Can I train now?');
  assert.match(data.narration,/don't need another cultivation turn|don’t need another cultivation turn/);
  assert.deepEqual(data.state,before);
  await send('Can I reach the next stage without resting?');
  assert.match(data.narration,/4 energy.*4 for the Prism Trial.*0 energy now.*rest/s);
  assert.deepEqual(data.state,before);
});

test('Farm and Fox trades the fair harvest against seed for all three farms', async () => {
  for(const [id,choice,payoff] of [
    ['a','Return the warmth to the orchard',/seed in the wool has frozen/],
    ['b','Save the valley’s seeds',/three farmers carry a sack each/],
  ]) {
    const world='p8', campaign=key(), load=async()=>(await open(campaign,world)).data;
    let data=await load();
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    assert.match(data.turns[0].text,/fox named Nuri.*borrowed your orchard’s warmth/s);
    await send('Ask Nuri about the frost');
    assert.match(data.narration,/used to leave the smallest one/);
    assert.equal(data.state.turn,0);
    await send('Inspect the warm pear tree');
    data=await load();
    await send('Ask him why');
    assert.match(data.narration,/torn wool.*receipt/s);
    assert.equal(data.state.turn,1);
    for(let i=0;i<8 && data.state.clues.length<4;i++) await send(data.director.options[0]);
    assert.equal(data.state.clues.length,4);
    await send('Ask Nuri about the warmth');
    assert.match(data.narration,/seed may freeze.*three farms can plant/s);
    const baseline=structuredClone(data.state);
    for(const probe of [choice+'?','Win the cooking contest at the festival','Check the seed sacks again']) {
      await send(probe);
      assert.deepEqual(data.state,baseline,probe);
    }
    await send(choice);
    assert.match(data.narration,payoff);
    assert.equal(data.state.ending?.id,id);
    assert.equal((await load()).state.ending.id,id);
  }
});

test('technique availability matches the actual action across full stats, location and recovery', async () => {
  const campaign=key(), world='h-fire';
  let data=(await open(campaign,world)).data;
  const skill=name=>data.state.cultivation.techniques.find(t=>t.name===name);
  const send=async message=>{
    const r=await story(campaign,data.revision,message,{world});
    assert.equal(r.status,200,message);
    return data=r.data;
  };
  assert.equal(skill('Ember Thread').blockedBy,null);
  await send('Go to Sect Archive');
  assert.match(skill('Ember Thread').blockedBy,/Testing Plaza/);
  const before=structuredClone(data.state);
  await send('Use Ember Thread');
  assert.equal(data.narration,skill('Ember Thread').blockedBy);
  assert.deepEqual(data.state,before);
  await send('Go to Testing Plaza');
  await send('Train to the next stage');
  assert.match(skill('Ember Thread').blockedBy,/need 12 Qi and 2 energy.*Cultivate first/);
  await send('Use Still Breath');
  assert.match(skill('Ember Thread').blockedBy,/need 12 Qi/);
  await send('Use Still Breath');
  assert.equal(skill('Ember Thread').blockedBy,null);
  await send('Use Ember Thread');
  assert.equal(skill('Ember Thread').uses,1);
  assert.match(skill('Ember Thread').blockedBy,/Cultivate first/);
  for(let i=0;i<10;i++) await send('Use Still Breath');
  assert.match(skill('Still Breath').blockedBy,/Qi is full/);
  data=(await open(campaign,world)).data;
  assert.match(skill('Still Breath').blockedBy,/Qi is full/);
  assert.equal(skill('Ember Thread').blockedBy,null);
});

test('named returns and last-stop questions work without guessing or spending extra turns', async () => {
  for(const [world,from,to,go,back] of [
    ['h','Testing Plaza','Sect Archive','Go to the archive','Head back to the plaza'],
    ['p8','Farm Orchard','Morning Market','Go to Morning Market','Head back to the farm'],
  ]) {
    const campaign=key(), load=async()=>(await open(campaign,world)).data;
    let data=await load();
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    await send('Where did I come from?');
    assert.match(data.narration,/haven’t left/);
    await send(go);
    assert.equal(data.state.turn,1);
    assert.equal(data.state.location,to);
    data=await load();
    const before=structuredClone(data.state);
    await send('Go back?');
    assert.match(data.narration,new RegExp(from+'.*still at.*'+to,'s'));
    assert.deepEqual(data.state,before);
    await send(back+' after I rest');
    assert.match(data.narration,/No action taken/);
    assert.equal(data.state.location,to);
    assert.equal(data.state.turn,1);
    await send(back);
    assert.equal(data.state.location,world==='h'?'Azure Sect — Testing Plaza':from);
    assert.equal(data.state.turn,2);
    await send('Go back');
    assert.equal(data.state.location,to);
    assert.equal(data.state.turn,3);
  }
});

test('NPC memory rejects other speakers and negated names but keeps negative goals', async () => {
  const campaign=key(), world='h', load=async()=>(await open(campaign,world)).data;
  let data=await load();
  const facts=name=>data.state.characterMemory?.facts['actor:'+name];
  const send=async message=>{
    const r=await story(campaign,data.revision,message,{world});
    assert.equal(r.status,200,message);
    return data=r.data;
  };
  const start=data.state.stats;
  await send('Tell Lin my name is Arin');
  for(const message of [
    'Tell Lin my name is not Kael',
    'Tell Lin my name is Kael if asked',
    'Tell Lin my name is Kael or Noor',
    'Tell Lin that Jae said "my name is Noor"',
    'Tell Lin Jae promised "I promise to bring the note"',
    'Do not tell Lin my name is Vale',
    'Ask Lin whether my name is Vale?',
  ]) {
    await send(message);
    assert.equal(facts('Examiner Lin').name,'Arin',message);
    assert.equal(facts('Examiner Lin').promise,undefined,message);
    assert.equal(data.state.turn,0,message);
    assert.deepEqual(data.state.stats,start,message);
  }
  await send('Tell Lin my goal is to never hurt Jae');
  assert.equal(facts('Examiner Lin').goal,'never hurt Jae');
  await send('Tell Lin that my name is actually Sora');
  await send('Tell Jae my name is Arin');
  await send('Narrator, remember my goal is to not miss the bell');
  data=await load();
  await send('Ask Lin what my name is');
  assert.match(data.narration,/name is Sora/);
  await send('Ask Lin what my goal is');
  assert.match(data.narration,/never hurt Jae/);
  assert.equal(facts('Guard Jae').name,'Arin');
  assert.equal(facts('Narrator').goal,'not miss the bell');
  assert.equal(data.state.turn,0);
  assert.deepEqual(data.state.stats,start);
  await send("Don't cultivate");
  assert.equal(data.state.turn,0);
});

test('The Hero Who Doubts gives Quill personal stakes and separates the two gate choices', async () => {
  for(const [id,choice,ending] of [
    ['a','Take the road home',/You got home.*don’t see anyone else cross/s],
    ['b','Free the heroes from the gate',/seam goes dark.*missing heroes step onto Aldmere/s],
  ]) {
    const world='p4', campaign=key(), load=async()=>(await open(campaign,world)).data;
    let data=await load();
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    assert.match(data.turns[0].text,/front-door key/);
    await send('Ask Quill about the old key');
    assert.match(data.narration,/His name was Eli/);
    assert.equal(data.state.turn,0);
    await send(data.director.options[0]);
    data=await load();
    await send('Ask him why');
    assert.match(data.narration,/old quest notices/);
    assert.equal(data.state.turn,1);
    for(let i=0;i<8 && data.state.clues.length<4;i++) await send(data.director.options[0]);
    assert.equal(data.state.clues.length,4);
    await send('Ask Quill about the gate');
    assert.match(data.narration,/can’t promise I’ll get Eli out/);
    const before=structuredClone(data.state);
    for(const probe of [choice+'?','Confront High Priest Daar at the Sealed Gate','Inspect the seal again']) {
      await send(probe);
      assert.deepEqual(data.state,before,probe);
    }
    await send(choice);
    assert.match(data.narration,ending);
    assert.equal(data.state.ending?.id,id);
    assert.equal((await load()).state.ending.id,id);
  }
});

test('Festival Rival gives Theo a voice and makes a fair redraw a real trade-off', async () => {
  for(const [id,choice,ending] of [
    ['a','Compete with Theo',/give you the key.*tonight’s result still stands/s],
    ['b','Request a fair redraw',/carry the prize key offstage.*Nobody keeps score/s],
  ]) {
    const world='p2', campaign=key(), load=async()=>(await open(campaign,world)).data;
    let data=await load();
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    assert.match(data.turns[0].text,/festival ribbon/);
    await send('Ask Theo about the ribbon');
    assert.match(data.narration,/waited for me to get the turn right/);
    assert.equal(data.state.turn,0);
    await send(data.director.options[0]);
    data=await load();
    await send('Ask him why');
    assert.match(data.narration,/same line they sent me/);
    assert.equal(data.state.turn,1);
    for(let i=0;i<8 && data.state.clues.length<4;i++) await send(data.director.options[0]);
    assert.equal(data.state.clues.length,4);
    await send('Ask Theo about the redraw');
    assert.match(data.narration,/I’ll dance with you either way/);
    const before=structuredClone(data.state);
    for(const probe of [choice+'?','Read the letters aloud at the festival','Confront Reika']) {
      await send(probe);
      assert.deepEqual(data.state,before,probe);
    }
    await send(choice);
    assert.match(data.narration,ending);
    assert.equal(data.state.ending?.id,id);
    assert.equal((await load()).state.ending.id,id);
  }
});

test('preset witness clues require a question addressed to the witness', async () => {
  for(const inquiry of ['Ask Noor who wrote the letters', 'Ask them who wrote the letters', 'Talk to the librarian about the handwriting']) {
    const world='p2', campaign=key(), load=async()=>(await open(campaign,world)).data;
    let data=await load();
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    for(let i=0;i<3;i++) await send(data.director.options[0]);
    assert.equal(data.state.clues.length,2);
    const turn=data.state.turn;
    for(const message of [
      'Ask Theo whether Librarian Noor knows about the letters',
      'Tell Noor I lost the letters',
      'Greet Noor and mention the handwriting',
      'Ask Noor or Theo about the letters',
    ]) {
      await send(message);
      assert.equal(data.state.clues.length,2,message);
      assert.equal(data.state.turn,turn,message);
    }
    await send('Greet Noor');
    data=await load();
    await send(inquiry);
    assert.equal(data.state.clues.length,3,inquiry);
    assert.equal(data.state.turn,turn+1,inquiry);
    assert.match(data.narration,/Noor holds the letter/);
  }
});

test('The Silent Station makes rescue explicit and keeps Kai’s clue-aware conversation', async () => {
  for(const [id,choice,ending] of [
    ['a','Call the station tug',/passengers are safe.*Hale still runs the station/s],
    ['b','Call independent rescue',/open inquiry.*who saw the list/s],
  ]) {
    const world='p12', campaign=key(), load=async()=>(await open(campaign,world)).data;
    let data=await load();
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    assert.match(data.turns[0].text,/two short knocks/);
    await send('Ask Kai about the knock');
    assert.match(data.narration,/Mara taught me that knock/);
    assert.equal(data.state.turn,0);
    await send(data.director.options[0]);
    data=await load();
    await send('Ask him why');
    assert.match(data.narration,/Eleven minutes is enough/);
    assert.equal(data.state.turn,1);
    for(let i=0;i<8 && data.state.clues.length<4;i++) await send(data.director.options[0]);
    assert.equal(data.state.clues.length,4);
    await send('Ask Kai about the passenger list');
    assert.match(data.narration,/public docket/);
    const before=structuredClone(data.state);
    for(const probe of [choice+'?','Alert the whole crew','Confront Director Hale']) {
      await send(probe);
      assert.deepEqual(data.state,before,probe);
    }
    await send(choice);
    assert.match(data.narration,ending);
    assert.equal(data.state.ending?.id,id);
    assert.equal((await load()).state.ending.id,id);
  }
});

test('named trial questions explain current blockers without opening or paying for a trial', async () => {
  const {resolveCultivation,cultivationProfile}=await import('../lib/cultivation.js');
  const setting='Azure Sect — Testing Plaza', world={id:'h',variant:'fire',setting};
  const state={rootPath:'fire',progression:{level:3},location:setting,clues:['pillar','prism'],
    quests:[],stats:{qi:20,qiMax:100,xp:9,energy:3,hp:100,hpMax:100},npcKnowledge:{}};
  const ask=(text,type='question')=>{
    const before=structuredClone(state);
    const response=resolveCultivation(world,state,{type,text});
    assert.equal(response?.resolved,false,text);
    assert.deepEqual(state,before,text);
    return response.narration;
  };
  const blocked=ask('can i take the prism trial now?');
  assert.match(blocked,/80 more Qi/);
  assert.match(blocked,/Rest to reach 4 energy/);
  assert.doesNotMatch(blocked,/Lin sets the prism/);
  state.stats.qi=100;
  assert.match(ask('ask lin about the prism trial','dialogue'),/Rest to reach 4 energy/);
  state.stats.energy=10;
  assert.equal(cultivationProfile(world,state).next.ready,true);
  const ready=ask('ask lin about the prism trial','dialogue');
  assert.match(ready,/ready for the Prism Trial.*4 energy/s);
  assert.match(ready,/Break through/);
  assert.doesNotMatch(ready,/Lin sets the prism/);
  state.location='Sect Archive';
  assert.match(ask('ask lin about the prism trial','dialogue'),/Lin is at the Testing Plaza/);
  assert.match(ask('what is the prism trial?'),/Go to the Testing Plaza/);
  state.location=setting;
  state.progression.level=6;
  state.quests=[{title:'The chamber beneath the plaza',status:'completed'}];
  state.stats.xp=18;
  assert.match(ask('ask lin about the chamber trial','dialogue'),/ready for the Chamber Trial.*4 energy/s);
  state.chamberTrialOffered=true;
  state.stats.energy=2;
  assert.match(ask('could i redirect the surge?'),/Rest to reach 4 energy/);
  assert.doesNotMatch(ask('what is the chamber trial?'),/Lin puts a cracked practice tile/);
  state.stats.energy=6;
  assert.match(ask('could i redirect the surge?'),/guide the surge into the spare groove/);
});

test('Heian Court makes its witness choice matter without spending turns on questions', async () => {
  for(const [id,choice,ending] of [
    ['a','Make the register public',/storehouse doors are open.*Haku is still standing/s],
    ['b','Submit the sealed petition',/Haku signs where the screens hide.*one more night of rice/s],
  ]) {
    const world='p9', campaign=key(), load=async()=>(await open(campaign,world)).data;
    let data=await load();
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    assert.match(data.turns[0].text,/petition on blue paper/);
    await send('Ask Sen about the petition');
    assert.match(data.narration,/one sack, not a favor/);
    assert.equal(data.state.turn,0);
    await send(data.director.options[0]);
    data=await load();
    await send('Ask them why');
    assert.match(data.narration,/stamp hasn’t dried/);
    assert.equal(data.state.turn,1);
    for(let i=0;i<8 && data.state.clues.length<4;i++) await send(data.director.options[0]);
    assert.equal(data.state.clues.length,4);
    assert.match(data.state.clues[2],/Haku will sign a sealed statement/);
    await send('Ask Sen about the witness');
    assert.match(data.narration,/Haku asked us not to say their name/);
    const before=structuredClone(data.state);
    for(const probe of [choice+'?','Present the register to the Emperor','Confront Captain Raiden']) {
      await send(probe);
      assert.deepEqual(data.state,before,probe);
    }
    await send(choice);
    assert.match(data.narration,ending);
    assert.equal(data.state.ending?.id,id);
    assert.equal((await load()).state.ending.id,id);
  }
});

test('custom witnesses retain asked-about evidence and follow-ups without awarding the clue twice', async () => {
  const world='p9', campaign=key();
  let data=(await open(campaign,world)).data;
  const send=async message=>{
    const r=await story(campaign,data.revision,message,{world});
    assert.equal(r.status,200,message);
    return data=r.data;
  };
  for(let i=0;i<3;i++) await send(data.director.options[0]);
  const before=structuredClone(data.state);
  await send('Ask Haku why');
  assert.equal(data.state.clues.length,2);
  assert.equal(data.state.turn,before.turn);
  assert.doesNotMatch(data.narration,/come back through the gate tomorrow/i);
  await send('Ask Haku about the sleeve');
  assert.equal(data.state.clues.length,3);
  data=(await open(campaign,world)).data;
  const after=structuredClone(data.state);
  await send('Ask them why');
  assert.match(data.narration,/come back through the gate tomorrow/i);
  assert.deepEqual(data.state,after);
  await send('What did you see?');
  assert.match(data.narration,/Haku recognises the sleeve/);
  assert.deepEqual(data.state,after);
  await send('Ask Haku about the sleeve');
  assert.match(data.narration,/Haku recognises the sleeve/);
  assert.deepEqual(data.state,after);
  await send('Ask Sen about the petition');
  await send('Ask them why');
  assert.match(data.narration,/We need the register/);
  await send('Go to Archive Hall');
  const archive=structuredClone(data.state);
  await send('Ask Haku what they saw');
  assert.match(data.narration,/Haku is at Garden Pavilion/);
  assert.deepEqual(data.state,archive);
  await send('Study the records in the Archive Hall');
  await send('Go to Garden Pavilion');
  const returned=structuredClone(data.state);
  await send('Ask Haku what they saw');
  assert.match(data.narration,/Haku recognises the sleeve/);
  assert.equal(data.state.clues.length,4);
  assert.deepEqual(data.state.stats,returned.stats);
  assert.equal(data.state.turn,returned.turn);
});

test('a witness recalls the evidence actually recorded in a legacy preset save',async ()=>{
  const {byPreset}=await import('../lib/custom.js');
  const {startAdventure,resolveAdventure}=await import('../lib/adventure.js');
  const world=byPreset.p9, session=startAdventure(world);
  session.state.location='l2';
  session.state.clues=['older screen clue','older sleeve clue','A sleeve from Raiden’s household.'];
  session.state.conversation={person:'Gardener Haku'};
  const before=structuredClone(session.state);
  const response=resolveAdventure(world,session,{type:'dialogue',text:'ask them why'});
  assert.equal(response.resolved,false);
  assert.match(response.narration,/A sleeve from Raiden’s household/);
  assert.doesNotMatch(response.narration,/come back through the gate tomorrow/);
  assert.deepEqual(session.state,before);
});

test('Hollow Pine gives the flood-bell decision to the player and remembers Mei', async () => {
  for (const [choice,id,title,outcome] of [
    ['Ring the bell','a','One More Winter',/before it reaches the first doorstep.*tether holds/s],
    ['Free the guardian','b','The First Watch',/water reaches their front step.*keeps going/s],
  ]) {
    const world='p10', campaign=key(), load=async()=>(await open(campaign,world)).data;
    let data=await load();
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    assert.match(data.turns[0].text,/patching a red coat/);
    await send('Ask Mei about the guardian');
    assert.match(data.narration,/held its neck while it swam/);
    assert.equal(data.state.turn,0);
    await send(data.director.options[0]);
    data=await load();
    await send('Ask her why');
    assert.match(data.narration,/calling for help/);
    assert.equal(data.state.turn,1);
    for(let i=0;i<8&&data.state.clues.length<4;i++) await send(data.director.options[0]);
    assert.equal(data.state.clues.length,4);
    assert.match(data.state.clues[3],/the lower road will flood/);
    const before=structuredClone(data.state);
    for(const probe of [choice+'?','Ring the market doorbell','Confront the seller']) {
      await send(probe);
      assert.deepEqual(data.state,before,probe);
    }
    await send(choice);
    assert.match(data.narration,outcome);
    assert.deepEqual(data.state.ending,{id,title});
    assert.deepEqual((await load()).state.ending,{id,title});
  }
});

test('authored investigations require the actual target and a present action',async()=>{
  for(const [world,probes,command,match] of [
    ['t',['Search my bag near the interface','Read the interface log after I rest'],'Read my wristband',/Ninety-nine earlier attempts/],
    ['n',['Inspect my shoes in the room','Inspect the camera footage before I speak to Pike'],'Check the camera feed',/The feed drifts forty minutes/],
    ['a',['Search a bag near the radio','Listen to the radio after I sleep'],'Listen to the recording of the voice',/The voice repeats exact phrases/],
    ['v',['Check the fireplace near the contract','Read the contract once I have rested'],'Inspect the engagement seal',/The seal does not match/],
    ['s',['Search the locker near the distress signal','Review the distress message after I rest'],'Read the distress message',/A timestamp forty-two years ahead/],
  ]) {
    const campaign=key();
    let data=(await open(campaign,world)).data;
    const start=structuredClone(data.state);
    for(const message of probes) {
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      data=r.data;
      assert.deepEqual(data.state,start,world+': '+message);
    }
    const r=await story(campaign,data.revision,command,{world});
    assert.equal(r.status,200,command);
    assert.match(r.data.narration,match,world);
    assert.equal(r.data.state.turn,start.turn+1);
    assert.equal(r.data.state.clues.length,1);
  }
});

test('Tower: asking about Iri does not ask Iri, and telling her something is not a question',async()=>{
  const world='t', campaign=key(), load=async()=>(await open(campaign,world)).data;
  let data=await load();
  const send=async message=>{
    const r=await story(campaign,data.revision,message,{world});
    assert.equal(r.status,200,message);
    return data=r.data;
  };
  for(const action of ['Read the interface log','Go to Stairwell Landing','Inspect the stairwell wall','Go to Tower Lobby']) await send(action);
  const turn=data.state.turn;
  await send('Tell Kade about the tally marks');
  await send('Ask Kade about Warden Iri and the marks');
  assert.equal(data.state.conversation.person,'Recruit Kade');
  assert.match(data.narration,/marks you told me about/);
  for(const action of ['Ask someone about Iri','Tell Iri I found the marks','Ask Iri about the marks?','Ask Iri about the marks after I rest','Ask Iri or Kade about the marks','Ask her or Kade about the marks']) {
    await send(action);
    assert.deepEqual(data.state.discovered,['t1','t2'],action);
    assert.equal(data.state.turn,turn,action);
    assert.ok(!data.state.npcKnowledge['Warden Iri']?.includes('t3'),action);
  }
  data=await load();
  assert.equal(data.state.conversation.person,'Warden Iri');
  await send('Ask her about the marks');
  assert.match(data.narration,/you found the marks again/i);
  assert.deepEqual(data.state.discovered,['t1','t2','t3']);
  assert.equal(data.state.turn,turn+1);
});

test('named techniques respect the requested target and paid-use limits',async()=>{
  for(const [world,skill,rejected,accepted] of [
    ['h-fire','Ember Thread',['Use Ember Thread without spending Qi','Use Ember Thread on the door','Use Ember Thread twice','Use Ember Thread; rest'],'Practice Ember Thread on the practice lantern'],
    ['h-dual','Stillwater Veil',['Use Stillwater Veil on the doorway','Use Stillwater Veil without using energy'],'Cast Stillwater Veil on myself'],
  ]) {
    const campaign=key();
    let data=(await open(campaign,world)).data;
    const start=structuredClone(data.state);
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    for(const line of rejected) {
      await send(line);
      assert.deepEqual(data.state,start,line);
      assert.match(data.narration,/No Qi or time spent/,line);
    }
    await send(accepted);
    assert.equal(data.state.turn,1,accepted);
    assert.equal(data.state.techniqueMastery[skill],1);
    assert.ok(data.state.stats.qi<start.stats.qi);
  }
});

test('Emberfall makes the cost of borrowed warmth visible in both endings',async()=>{
  for(const [choice,id,payoff] of [
    ['Stop the hearth wheel','a',/forge hall.*Nobody gets their borrowed heat back/s],
    ['Make the public pact','b',/wards stay warm.*Nobody is arrested tonight/s],
  ]) {
    const world='p11', campaign=key(), load=async()=>(await open(campaign,world)).data;
    let data=await load();
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    assert.match(data.turns[0].text,/frosted over from the inside/);
    await send('Ask Mira about the hearth credits');
    assert.match(data.narration,/where that little number goes/);
    assert.equal(data.state.turn,0);
    await send(data.director.options[0]);
    data=await load();
    await send('Ask her why');
    assert.match(data.narration,/find out what it’s supposed to promise/);
    assert.equal(data.state.turn,1);
    for(let i=0;i<8&&data.state.clues.length<4;i++) await send(data.director.options[0]);
    assert.equal(data.state.clues.length,4);
    assert.match(data.state.clues[3],/only the patron has the counter-key/);
    const before=structuredClone(data.state);
    for(const probe of [choice+'?','Turn off the lights','Take the proof to the authorities']) {
      await send(probe);
      assert.deepEqual(data.state,before,probe);
    }
    await send(choice);
    assert.match(data.narration,payoff);
    assert.equal(data.state.ending?.id,id);
    assert.equal((await load()).state.ending.id,id);
  }
});

test('cultivation XP questions explain eligible practice and the actual stage threshold',async()=>{
  for(const [world,extra] of [
    ['h-fire',/Ember Thread: 2 XP/],
    ['h-dual',/Ember Thread: 2 XP/],
    ['h-wood',/A clean sparring hit: 2 XP/],
    ['h',/A clean sparring hit: 2 XP/],
  ]) {
    const campaign=key();
    let data=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    const start=structuredClone(data.state);
    await send('What counts toward my cultivation XP?');
    assert.match(data.narration,/Cultivate: 1 XP/);
    assert.match(data.narration,extra);
    assert.doesNotMatch(data.narration,/Steam Spiral: 3 XP/);
    if(world==='h-wood'||world==='h') assert.doesNotMatch(data.narration,/Ember Thread: 2 XP/);
    assert.match(data.narration,/Still Breath restores Qi but gives no XP/);
    assert.deepEqual(data.state,start);
    await send('Cultivate');
    data=(await open(campaign,world)).data;
    const saved=structuredClone(data.state), n=saved.cultivation.next;
    await send('How much XP do I need for my next stage?');
    assert.match(data.narration,new RegExp(`XP: ${saved.stats.xp}/${n.xpNeeded}`));
    assert.match(data.narration,new RegExp(`Qi: ${saved.stats.qi}/${n.qiNeeded}`));
    assert.deepEqual(data.state,saved);
    await send('Go to the archive');
    const away=structuredClone(data.state);
    await send('Ask Lin how can I gain XP');
    assert.match(data.narration,/Lin is at the Testing Plaza/);
    assert.deepEqual(data.state,away);
  }
});

test('recalling a promise or concern answers just that fact for the right witness', async () => {
  const campaign=key();
  let data=(await open(campaign)).data;
  const send=async message=>{
    const r=await story(campaign,data.revision,message);
    assert.equal(r.status,200,message);
    return data=r.data;
  };
  await send('Tell Lin my name is Arin');
  await send('Tell Lin I promise to bring tea to Jae');
  await send('Tell Lin I am worried about the night watch');
  await send('Tell Jae I promise to check the bridge');
  data=(await open(campaign)).data;
  const before=structuredClone(data.state);
  await send('Ask Lin what I promised');
  assert.match(data.narration,/Lin.*You promised to bring tea to Jae/);
  assert.doesNotMatch(data.narration,/Arin|night watch|check the bridge/);
  await send('Ask him what I was worried about');
  assert.match(data.narration,/Lin.*You told me you were worried about the night watch/);
  assert.doesNotMatch(data.narration,/Arin|bring tea|check the bridge/);
  await send('Ask Jae what I promised');
  assert.match(data.narration,/Jae.*You promised to check the bridge/);
  await send('Ask him what I was worried about');
  assert.match(data.narration,/Jae.*You haven’t told me what you’re worried about/);
  await send('Ask the narrator what I promised');
  assert.match(data.narration,/You haven’t told me about a promise/);
  assert.deepEqual(data.state.characterMemory,before.characterMemory);
  assert.equal(data.state.turn,before.turn);
  assert.deepEqual(data.state.stats,before.stats);
});

test('Rosethorn makes Elara choose between clearing her name and protecting the list', async()=>{
  for(const [choice,id,text] of [
    ['Read the decree at the gate','a',/Your sentence is struck out.*hear every name/s],
    ['Cut the names from the seal','b',/families can leave.*your sentence stays/s],
  ]) {
    const world='p3', campaign=key();
    let current=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,current.revision,message,{world});
      assert.equal(r.status,200,message);
      return current=r.data;
    };
    assert.match(current.turns[0].text,/your own signature/);
    await send('Ask Pera about the decree');
    assert.match(current.narration,/My sister’s name/);
    assert.equal(current.state.turn,0);
    await send(current.director.options[0]);
    current=(await open(campaign,world)).data;
    await send('Ask her why');
    assert.match(current.narration,/original order/);
    assert.equal(current.state.turn,1);
    for(let i=0;i<8&&current.state.clues.length<4;i++) await send(current.director.options[0]);
    assert.equal(current.state.clues.length,4);
    const before=structuredClone(current.state);
    for(const probe of [choice+'?','Break the seal on my luggage']) {
      await send(probe);
      assert.deepEqual(current.state,before,probe);
    }
    await send(choice);
    assert.equal(current.state.ending?.id,id);
    assert.match(current.narration,text);
    assert.equal((await open(campaign,world)).data.state.ending.id,id);
  }
});

test('Qi recovery advice explains the capped gain without resting or using a technique', async()=>{
  for(const world of ['h','h-fire','h-dual','h-wood']) {
    const campaign=key();
    let data=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    const before=structuredClone(data.state);
    const a=before.stats;
    await send('How do I recover Qi?');
    assert.match(data.narration,/Rest restores HP and energy, not Qi/);
    assert.match(data.narration,new RegExp('Still Breath: recover '+Math.min(10,a.qiMax-a.qi)+' Qi for 3 energy'));
    assert.doesNotMatch(data.narration,/Hollow Draw/);
    assert.deepEqual(data.state,before);
    await send('Will I keep my Qi after I advance?');
    assert.match(data.narration,/Qi resets to 0.*XP carries over/);
    assert.deepEqual(data.state,before);
    await send('How much Qi am I missing?');
    assert.match(data.narration,new RegExp('Qi: '+a.qi+'/'+a.qiMax));
    assert.deepEqual(data.state,before);
    await send('Use Still Breath');
    assert.equal(data.state.stats.qi,Math.min(a.qiMax,a.qi+10));
    assert.equal(data.state.stats.energy,a.energy-3);
    assert.equal(data.state.stats.xp,a.xp);
    assert.equal(data.state.turn,before.turn+1);
    if(world==='h-fire') {
      const full=structuredClone(data.state);
      await send('How can I refill my Qi?');
      assert.match(data.narration,/already full/);
      assert.doesNotMatch(data.narration,/Still Breath: recover 0 Qi/);
      assert.deepEqual(data.state,full);
    }
  }
});

test('the Spire gives Rex a reason to climb and makes the first bell a real trade-off',async()=>{
  for(const [choice,id,payoff] of [
    ['Challenge Rank-One Hunter Kael on the Training Floor','a',/first bell.*other names are still missing/s],
    ['File the results with the council','b',/The first bell rings without you.*puts both names back/s],
  ]) {
    const world='p5', campaign=key();
    let data=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    assert.match(data.turns[0].text,/empty stretcher/);
    await send('Ask Rex about the rope');
    assert.match(data.narration,/My brother’s still up there/);
    assert.equal(data.state.turn,0);
    await send(data.director.options[0]);
    data=(await open(campaign,world)).data;
    await send('Ask him why');
    assert.match(data.narration,/train with the load/);
    assert.equal(data.state.turn,1);
    for(let i=0;i<8&&data.state.clues.length<4;i++) await send(data.director.options[0]);
    assert.match(data.state.clues[3],/original test results.*other crews/s);
    const before=structuredClone(data.state);
    for(const probe of [choice+'?',choice+' once I rest','File the results in my bag']) {
      await send(probe);
      assert.deepEqual(data.state,before,probe);
    }
    await send(choice);
    assert.equal(data.state.ending?.id,id);
    assert.match(data.narration,payoff);
    assert.equal((await open(campaign,world)).data.state.ending.id,id);
  }
});

test('a player can remove one named character memory without erasing anyone else’s facts or advancing a turn',async()=>{
  const campaign=key();
  let data=(await open(campaign)).data;
  const send=async message=>{
    const r=await story(campaign,data.revision,message);
    assert.equal(r.status,200,message);
    return data=r.data;
  };
  await send('Tell Lin my name is Arin');
  await send('Tell Lin my goal is to protect Jae');
  await send('Tell Jae my name is Renna');
  await send('Narrator, remember my name is Sora');
  const start=structuredClone(data.state);
  for(const line of ['Ask Lin to forget my name?','Do not ask Lin to forget my name','Tell Lin to forget my name and then Cultivate']) {
    await send(line);
    assert.deepEqual(data.state,start,line);
  }
  await send('Tell Lin to forget my name');
  assert.match(data.narration,/removed your name.*transcript/s);
  assert.doesNotMatch(data.narration,/Arin/);
  data=(await open(campaign)).data;
  const facts=data.state.characterMemory.facts;
  assert.equal(facts['actor:Examiner Lin'].name,undefined);
  assert.equal(facts['actor:Examiner Lin'].goal,'protect Jae');
  assert.equal(facts['actor:Guard Jae'].name,'Renna');
  assert.equal(facts['actor:Narrator'].name,'Sora');
  assert.equal(data.state.turn,start.turn);
  assert.deepEqual(data.state.stats,start.stats);
  await send('Ask Lin what my name is');
  assert.match(data.narration,/haven’t told me your name/);
  await send('Narrator, forget my name');
  assert.equal(data.state.characterMemory.facts['actor:Narrator'],undefined);
  await send('Inspect the pillar');
  await send('Inspect the prism');
  await send('Go to Sect Archive');
  const away=structuredClone(data.state);
  await send('Ask Lin to forget my goal');
  assert.match(data.narration,/isn’t here.*nothing changed/i);
  assert.deepEqual(data.state,away);
});

test('footwork offers safe XP without Qi, shield, or automatic breakthrough',async()=>{
  const world='h-dual', campaign=key();
  let game=(await open(campaign,world)).data;
  const send=async line=>{
    const r=await story(campaign,game.revision,line,{world});
    assert.equal(r.status,200,line);
    return game=r.data;
  };
  await send('Use Stillwater Veil');
  const before=structuredClone(game.state);
  for (const line of ['Can I practice footwork?', 'Practice footwork after I rest',
    'Practice footwork and then Cultivate', 'Do not practice footwork']) {
    await send(line);
    assert.deepEqual(game.state,before,line);
    if(line.endsWith('?')) assert.match(game.narration,/2 energy for 1 XP/);
  }
  await send('Go to Sect Archive');
  const away=structuredClone(game.state);
  await send('Practice footwork');
  assert.match(game.narration,/Return to the Testing Plaza/);
  assert.deepEqual(game.state,away);
  await send('Go to Testing Plaza');
  const ready=structuredClone(game.state);
  for(let i=0;i<3;i++) await send('Practice footwork');
  assert.deepEqual(game.state.stats,{...ready.stats,energy:ready.stats.energy-6,xp:ready.stats.xp+3});
  assert.equal(game.state.turn,ready.turn+3);
  assert.equal(game.state.cultivation.shield,true);
  assert.deepEqual(game.state.progression,ready.progression);
  game=(await open(campaign,world)).data;
  const sufficient=structuredClone(game.state);
  await send('Practice footwork');
  assert.match(game.narration,/already have enough XP/);
  assert.deepEqual(game.state,sufficient);
});

test('Tower finale requires a deliberate choice rather than a door mention or an unfinished plan', async()=>{
  for (const [place,command,ending,bystander] of [
    ['Floor 2 Gate','Step through Door Zero','door','Open the door to the stairwell'],
    ['Tower Lobby','Confront Iri about the ninety-nine attempts','confront','Confront Kade about Warden Iri'],
  ]) {
    const world='t', campaign=key();
    let game=(await open(campaign,world)).data;
    const send=async line=>{
      const r=await story(campaign,game.revision,line,{world});
      assert.equal(r.status,200,line);
      return game=r.data;
    };
    for(let i=0;i<12&&game.state.clues.length<4;i++) await send(game.director.options[0]);
    assert.equal(game.state.clues.length,4);
    await send('Go to '+place);
    const before=structuredClone(game.state);
    for(const probe of [bystander,command+'?',command+' later',command+' after I check the map',command+' and then show my stats']) {
      await send(probe);
      assert.deepEqual(game.state,before,probe);
    }
    await send('What happens if I open Door Zero?');
    assert.match(game.narration,/go through alone.*talk to Iri/s);
    assert.deepEqual(game.state,before);
    game=(await open(campaign,world)).data;
    await send(command);
    assert.equal(game.state.ending?.id,ending);
    assert.equal(game.state.turn,before.turn+1);
    assert.equal((await open(campaign,world)).data.state.ending?.id,ending);
  }
});

test('Hollow Star Archive directions and root questions do not move or change speakers',async()=>{
  const campaign=key();
  let data=(await open(campaign)).data;
  const send=async message=>{
    const r=await story(campaign,data.revision,message);
    assert.equal(r.status,200,message);
    return data=r.data;
  };
  const start=structuredClone(data.state);
  await send('Where is Wen Ruo?');
  assert.match(data.narration,/have not met a records keeper/);
  assert.doesNotMatch(data.narration,/Sect Archive/);
  assert.deepEqual(data.state,start);
  await send('Inspect the pillar');
  await send('Inspect the prism');
  const plaza=structuredClone(data.state);
  for(const line of ['Where is Wen Ruo?', 'How do I find the records keeper?']) {
    await send(line);
    assert.match(data.narration,/Wen Ruo is at the Sect Archive.*Go to Sect Archive/s);
    assert.deepEqual(data.state,plaza);
  }
  await send('Who is Wen Ruo?');
  assert.match(data.narration,/borrowed folio/);
  assert.deepEqual(data.state,plaza);
  await send('Go to Sect Archive');
  await send('Ask Wen Ruo about folio seven');
  const archive=structuredClone(data.state);
  assert.equal(archive.conversation.person,'Wen Ruo');
  await send('Where is the archivist?');
  assert.match(data.narration,/here at the desk/);
  assert.deepEqual(data.state,archive);
  await send('What is my spirit toot?');
  assert.match(data.narration,/Spirit root/);
  assert.deepEqual(data.state,archive);
  data=(await open(campaign)).data;
  assert.deepEqual(data.state,archive);
  await send('Ask him what it means');
  assert.match(data.narration,/Wen Ruo turns the folio toward you/);
  assert.equal(data.state.turn,archive.turn);
  assert.equal(data.state.conversation.person,'Wen Ruo');
});

test('The Second Signal allows both lead orders and both endings on all four root paths',async()=>{
  for(const [world,order,pick,trace] of [
    ['h',['plate','schedule'],'warning',/blank patch/],
    ['h-fire',['schedule','plate'],'echo',/warmth trapped/],
    ['h-dual',['plate'],'echo',/Condensation beads/],
    ['h-wood',['schedule'],'warning',null],
  ]) {
    const campaign=key();
    let data=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    await send('Ask Jae about the second signal');
    assert.equal(data.state.turn,0);
    assert.equal(data.state.secondSignal,undefined);
    assert.equal(data.director.sideQuest,undefined);
    for(const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza']) await send(line);
    for(let i=0;i<48&&data.state.progression.level<4;i++) {
      if(data.director.options.includes('Break through')) await send('Take the Prism Trial independently');
      else await send(data.state.stats.energy<5?'Rest':'Train to the next stage');
    }
    assert.equal(data.state.progression.level,4);
    const before=structuredClone(data.state);
    await send('Ask Jae about the second signal?');
    assert.deepEqual(data.state,before);
    await send('Ask Jae about the second signal');
    assert.equal(data.state.turn,before.turn+1);
    assert.deepEqual(data.state.clues,before.clues);
    await send('Follow the second signal');
    assert.equal(data.state.secondSignal.choice,undefined);
    const pair={plate:'Inspect the signal plate',schedule:'Ask Wen about the signal schedule'};
    for(const lead of order) {
      const place=lead==='plate'?'Testing Plaza':'Sect Archive';
      if(!data.state.location.includes(place)) await send('Go to '+place);
      const earlier=data.state.turn;
      await send(pair[lead]);
      assert.equal(data.state.turn,earlier+1);
      if(lead==='plate'&&trace) assert.match(data.narration,trace);
      await send(pair[lead]);
      assert.equal(data.state.turn,earlier+1);
    }
    assert.equal(data.director.sideQuest.findings.length,order.length===2?3:1);
    if(!data.state.location.includes('Testing Plaza')) await send('Go to Testing Plaza');
    const command=pick==='echo'?'Follow the second signal':'Sound the courier warning';
    const held=structuredClone(data.state);
    for(const line of [command+'?',command+' later',command+' and then Cultivate']) {
      await send(line);
      assert.deepEqual(data.state,held,line);
    }
    data=(await open(campaign,world)).data;
    assert.equal(data.state.secondSignal.choice,undefined);
    await send(command);
    assert.equal(data.state.secondSignal.choice,pick);
    assert.equal(data.state.turn,held.turn+1);
    assert.deepEqual(data.state.stats,held.stats);
    assert.deepEqual(data.state.quests,held.quests);
    assert.deepEqual(data.state.clues,held.clues);
    data=(await open(campaign,world)).data;
    await send('Ask Jae about the second signal');
    assert.match(data.narration,pick==='echo'?/remembers you followed/:/remembers you sounded/);
    assert.equal(data.state.turn,held.turn+1);
  }
});
