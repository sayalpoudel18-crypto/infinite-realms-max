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
  assert.match(html, /<script src="\/startup.js" type="module">/);
  for (const path of ['/startup.js', '/game.js', '/worlds.js', '/inventory.js']) assert.equal((await fetch(base + path)).status, 200);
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
      const beforeFinal=structuredClone(current.state);
      for(const suffix of [' and then Rest','; show my stats']) {
        await send(command+suffix);
        assert.deepEqual(current.state,beforeFinal,world+': unfinished ending '+command+suffix);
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

test('all six cultivation paths uncover distinct, optional evidence and honor actual choices', async () => {
  const setup=['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to the Testing Plaza',
    'Enter the Sealed Chamber','Inspect the chamber seal','Go to the Testing Plaza','Tell Examiner Lin about the murder plan'];
  const paths=[
    ['h-fire','Sect Archive','Ember Thread','wax seal',12,/stamped twice/],
    ['h-wood','Sect Archive','Vital Bloom','pulp scrap',9,/Paper fibers/],
    ['h-dual','Bell Tower','Stillwater Veil','bell mark',10,/chalk mark/],
    ['h-earth','Bell Tower','Stonepress Form','threshold dust',8,/pressure impressions/],
    ['h-metal','Bell Tower','Silver Thread','bell hinge',10,/felt strip/],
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
    for(const msg of [...setup,travel]) await send(msg);
    const beforeTwo=structuredClone(current.state);
    for(const probe of [endTwo+'; Rest',endTwo+' and then Rest',endTwo+' or wait',
      'Should I '+endTwo.toLowerCase()+'?', 'What happens if I '+endTwo.toLowerCase()+'?']) {
      await send(probe);
      assert.match(current.narration,/haven’t made a decision yet/,probe);
      assert.deepEqual(current.state,beforeTwo,probe);
    }
    await send(endTwo);
    assert.equal(current.state.chapterTwo.ending.id,path);
    assert.ok(current.director.options.includes('Continue to Chapter III'));
    current=(await open(campaign)).data;
    const beforeThree=structuredClone(current.state);
    for(const probe of ['Continue to Chapter III; Rest','Continue to Chapter III and then Rest']) {
      await send(probe);
      assert.match(current.narration,/on its own/);
      assert.deepEqual(current.state,beforeThree);
    }
    await send('Continue to Chapter III');
    assert.equal(current.state.location,place);
    assert.match(current.narration,/The Names We Keep/);
    assert.ok(current.director.options.includes(lead));
    const t=current.state.turn;
    await send('Go to the South Gate');
    await send('Post the shared record');
    await send(lead+'?');
    const beforeLead=structuredClone(current.state);
    for(const probe of [lead+'; Rest',lead+' and then Rest']) {
      await send(probe);
      assert.match(current.narration,/on its own/);
      assert.deepEqual(current.state,beforeLead);
    }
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
      'Post what Sui said about the shared record','Should I post the shared record?',
      'What happens if I seal the shared record?', 'Can I protect the gate record?',
      'Ask Sui whether to post or seal the shared record']) {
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
  await send('Show my stats');
  current=(await post('/api/campaign',identity)).data;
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

test('Lin’s prism offer and follow-ups match all six roots across a saved reload', async () => {
  const paths = [
    ['h','star-shaped fracture','first test cannot identify','rootless','Dark-silver motes','Two instruments drew in light','Hollow Star'],
    ['h-fire','red-gold flame','Fire · High Grade','folded inward','warms the jade from within','storing the heat','Sunheart'],
    ['h-dual','Steam beads','Fire and Water · Normal Grade','One side for each element','bead of water','Both stay','Twin Current'],
    ['h-wood','green shoot','Wood · Normal Grade','no seed','leaf unfurls','nothing to sprout','Jade Seed'],
    ['h-earth','Dust settles','Earth · Normal Grade','Hold it without crushing','grains of clay','steadies pressure','Deepstone'],
    ['h-metal','A clear note','Metal · Normal Grade','Let your Qi find its note','sliver of silver','This is resonance','Silver Chime'],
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
  for(const world of ['h','h-fire','h-wood','h-dual','h-earth','h-metal']){
    const burst=await run(world), manual=await run(world);
    for(const line of ['Train to the next stage?','Do not train to the next stage','Train to the next stage; Rest']) {
      assert.equal((await burst.send(line)).state.turn,0);
    }
    const beforeAdvice=structuredClone(burst.data.state);
    const advice=await burst.send('How many times do I have to cultivate?');
    assert.match(advice.narration,/3 cultivation turns left/);
    assert.deepEqual(advice.state,beforeAdvice);
    const realm=await burst.send('How many turns to reach the next realm?');
    const turns={'h':29,'h-fire':23,'h-wood':29,'h-dual':33,'h-earth':29,'h-metal':29}[world];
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
  for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal'])
  for(const prism of ['independently','with Lin'])
  for(const method of ['Steady the practice seal','Redirect the surge']) {
  const campaign=key();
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
      await send(data.state.stats.energy<data.state.cultivation.training.cost?'Rest':'Train to the next stage');
    assert.equal(data.state.progression.level,level);
    if (ready) assert.equal(data.state.cultivation.next.prepared,true,world+' '+JSON.stringify(data.state.cultivation.next));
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
  async function noCommit(command) {
    const before=structuredClone(data.state);
    for(const suffix of [' and then Rest','; Show my stats']) {
      await noSpend(command+suffix,/send.*by itself/i);
      assert.deepEqual(data.state,before,command+suffix);
    }
  }
  await noCommit('Take the Prism Trial '+prism);
  await send('Take the Prism Trial '+prism);
  assert.equal(data.state.progression.level,4,world+' '+prism+' '+data.narration+' '+JSON.stringify(data.state.cultivation.next));
  await trainTo(6,true);
  await noSpend('Take the Silent Bell Trial',/opens at Foundation Establishment/);
  await noCommit('Take the Chamber Trial');
  await send('Take the Chamber Trial');
  await noCommit(method);
  await send(method);
  assert.equal(data.state.progression.level,7,world+' '+method);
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
  await noCommit('Attempt the Silent Bell Trial');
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
  }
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
    ['h-dual',/Fire and Water · Normal Grade.*Steam Spiral.*7 Qi/],['h-wood',/Wood · Normal Grade.*Vital Bloom/],['h-earth',/Earth · Normal Grade.*Stonepress Form.*8 Qi/],['h-metal',/Metal · Normal Grade.*Silver Thread.*8 Qi/]]) {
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
    ['Horror', ['Burn my spare shirt', 'Seal my bag', 'Burn a copy of the journal', 'Seal the cellar window', 'Seal the cellar'],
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
    for(const message of [...unrelated,command+'?',command+' after I rest',command+' once we have talked',command+' and then Rest',command+'; show my stats']){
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
      for (const probe of [choice+'?',choice+' after I rest',choice+' and then Rest',choice+'; show my stats']) {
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
  for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal']) {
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
  await send('Inspect the pillar');await send('Inspect the prism');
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
  await send('Inspect the pillar');await send('Inspect the prism');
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

test('The Second Signal allows both lead orders and both endings on all six root paths',async()=>{
  // Cross every root, single/both lead order, and finale (48 independent guests).
  const roots=[['h',/blank patch/],['h-fire',/warmth trapped/],
    ['h-dual',/Condensation beads/],['h-wood',/crushed vine/],['h-earth',/mounting pins/],['h-metal',/second, dull note/]];
  for(const [world,trace] of roots)
  for(const order of [['plate'],['schedule'],['plate','schedule'],['schedule','plate']])
  for(const pick of ['warning','echo']) {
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
    const started=structuredClone(data.state);
    await send('Inspect the signal plate?');
    assert.match(data.narration,/check the timing.*No action taken/s);
    assert.deepEqual(data.state,started);
    await send('Ask Wen about the signal schedule');
    assert.deepEqual(data.state,started,'wrong-location lead cannot be granted');
    await send('Go to Sect Archive');
    const atArchive=structuredClone(data.state);
    for(const line of ['Inspect the signal plate','Follow the second signal','Sound the courier warning']) {
      await send(line);
      assert.deepEqual(data.state,atArchive,'wrong-location command: '+line);
    }
    await send('Go to Testing Plaza');
    const pair={plate:'Inspect the signal plate',schedule:'Ask Wen about the signal schedule'};
    for(const lead of order) {
      const place=lead==='plate'?'Testing Plaza':'Sect Archive';
      if(!data.state.location.includes(place)) await send('Go to '+place);
      const earlier=data.state.turn;
      const waiting=structuredClone(data.state);
      await send(pair[lead]+'?');
      assert.match(data.narration,lead==='plate'?/check the timing.*No action taken/s:/old duty sheet.*No action taken/s);
      assert.deepEqual(data.state,waiting);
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
    for(const line of [command+'?',command+' later',command+' and then Cultivate','Do not '+command.toLowerCase(),'Should I '+command.toLowerCase()+'?','What happens if I '+command.toLowerCase()+'?']) {
      await send(line);
      assert.deepEqual(data.state,held,line);
      if (/^(?:Should I|What happens if I)/.test(line))
        assert.match(data.narration,/couriers clear now.*longer route/s,line);
      if (/^(?:Do not )/.test(line)||line.endsWith(' later'))
        assert.match(data.narration,/Nothing is queued|No action taken/,line);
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
    const ended=structuredClone(data.state);
    await send(pick==='warning'?'Follow the second signal':'Sound the courier warning');
    assert.deepEqual(data.state,ended,'a finished errand cannot change its outcome');
    // Finished errands preserve the record without inventing missing clues or
    // putting Jae in the archive when the player asks Wen to review his finding.
    await send('Review the signal plate finding');
    assert.deepEqual(data.state,ended);
    if(order.includes('plate')) assert.match(data.narration,/recorded.*worn notch/is);
    else assert.match(data.narration,/didn’t record the signal plate/i);
    await send('Go to Sect Archive');
    data=(await open(campaign,world)).data;
    const archiveDone=structuredClone(data.state);
    const scheduleReply=order.includes('schedule')?/recorded.*One breath between the calls/is:/didn’t record the signal schedule/i;
    await send('Ask Wen about the signal schedule');
    assert.match(data.narration,scheduleReply);
    assert.doesNotMatch(data.narration,/Jae remembers/);
    assert.deepEqual(data.state,archiveDone);
    await send('Review Wen’s signal schedule');
    assert.match(data.narration,scheduleReply);
    assert.deepEqual(data.state,archiveDone);
    assert.equal(data.director.sideQuest.options.includes('Review Wen’s signal schedule'),order.includes('schedule'));
    const stranger=(await open(key(),world)).data;
    assert.equal(stranger.state.secondSignal,undefined);
    assert.equal(stranger.state.turn,0);
  }
});

test('all custom genres have two playable finales and independent companion memories',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const {genres}=await (await fetch(base+'/api/adventures')).json();
  assert.equal(genres.length,10);
  for(const genre of genres) {
    const custom={genre,setting:'Glass Lantern',hero:'Ari',companion:'Tess',goal:'find the missing record'};
    const hidden=buildCustomWorld(custom).truth.reveal;
    const created=await post('/api/adventures',custom);
    assert.equal(created.status,200,genre);
    const endings=[];
    for(const [index,ending] of ['a','b'].entries()) {
      const identity={world:created.data.id,key:key(),custom};
      const load=async()=> (await post('/api/campaign',identity)).data;
      let current=await load();
      const send=async message=>{
        const r=await post('/api/story',{...identity,revision:current.revision,requestId:requestId(),message});
        assert.equal(r.status,200,genre+': '+message);
        return current=r.data;
      };
      await send('Ask Tess what my name is');
      assert.match(current.narration,/haven’t told me your name yet/,genre);
      assert.equal(current.state.turn,0);
      await send('Tell Tess my name is '+['Ash','Brook'][index]);
      assert.equal(current.state.turn,0);
      const early=structuredClone(current.state);
      await send('What is the truth?');
      assert.match(current.narration,/not enough evidence/,genre);
      assert.notEqual(current.narration,hidden);
      assert.deepEqual(current.state,early);
      assert.equal(current.state.turn,0);
      for(let i=0;i<10&&current.state.clues.length<4;i++){
        const prompt=current.director.options[0], before=current.state.turn;
        await send(prompt);
        assert.equal(current.state.turn,before+1,genre+': '+prompt+' → '+current.narration);
        if(current.state.clues.length===3) {
          const held=structuredClone(current.state);
          await send('Who is responsible?');
          assert.match(current.narration,/not enough evidence/,genre);
          assert.notEqual(current.narration,hidden);
          assert.deepEqual(current.state,held);
        }
      }
      assert.equal(current.state.clues.length,4,genre);
      current=await load();
      await send('Ask Tess what my name is');
      assert.match(current.narration,new RegExp('your name is '+['Ash','Brook'][index]),genre);
      const solved=structuredClone(current.state);
      await send('What is the truth?');
      assert.equal(current.narration,hidden,genre);
      assert.deepEqual(current.state,solved);
      const choice=current.director.options[index];
      assert.ok(choice,genre);
      const before=structuredClone(current.state);
      for(const probe of [choice+'?',choice+' after I rest',choice+' and then Rest',choice+'; Show my stats']) {
        await send(probe);
        assert.deepEqual(current.state,before,genre+': '+probe);
      }
      await send(choice);
      assert.equal(current.state.ending?.id,ending,genre+': '+choice+' → '+current.narration);
      endings.push(current.state.ending.title);
      assert.deepEqual((await load()).state.ending,current.state.ending);
    }
    assert.notEqual(endings[0],endings[1],genre);
  }
});

test('Lin answers natural technique questions without a question mark or casting',async()=>{
  for(const [world,skill,detail] of [
    ['h-fire','Ember Thread',/12 Qi, 2 energy/],
    ['h-dual','Stillwater Veil',/10 Qi, 2 energy/],
    ['h-dual','Steam Spiral',/Unlocks at Qi Condensation/],
    ['h-wood','Vital Bloom',/9 Qi, 2 energy/],
    ['h-earth','Stonepress Form',/8 Qi, 3 energy/],
    ['h-earth','Faultline Lattice',/Unlocks at Qi Condensation/],
    ['h-metal','Silver Thread',/10 Qi, 3 energy/],
    ['h-metal','True Tone Lattice',/Unlocks at Qi Condensation/],
    ['h-fire','Vital Bloom',/isn’t available on this path/],
    ['h','Still Breath',/0 Qi, 3 energy/],
  ]) {
    const campaign=key();
    let data=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    const start=structuredClone(data.state);
    for(const prompt of ['Ask Lin about '+skill,'Ask Examiner Lin how '+skill+' works','Tell me about '+skill]) {
      await send(prompt);
      assert.match(data.narration,detail,prompt);
      assert.match(data.narration,/No action taken/,prompt);
      assert.deepEqual(data.state,start,prompt);
    }
    await send('Go to Sect Archive');
    data=(await open(campaign,world)).data;
    const away=structuredClone(data.state);
    await send('Ask Lin about '+skill);
    assert.match(data.narration,/Lin is at the Testing Plaza/);
    assert.deepEqual(data.state,away);
  }
});

test('starter techniques charge the displayed mastery cost and report capped recovery',async()=>{
  const {resolveCultivation,cultivationProfile}=await import('../lib/cultivation.js');
  const world={id:'h',setting:'Azure Sect — Testing Plaza'};
  for(const [rootPath,skill,qi,energy] of [
    ['fire','Still Breath',0,3],['fire','Ember Thread',12,2],
    ['dual','Stillwater Veil',10,2],['dual','Steam Spiral',22,6],
    ['wood','Vital Bloom',9,2],['earth','Stonepress Form',8,3],['earth','Faultline Lattice',18,5],[undefined,'Hollow Draw',0,6],
  ]) {
    const state={rootPath,clues:['one','two','three'],location:world.setting,quests:[],
      progression:{level:4,realm:'Qi Condensation — Stage 1'},
      stats:{hp:98,hpMax:100,qi:95,qiMax:100,energy:100,energyMax:100,xp:12}};
    for(let i=0;i<8;i++){
      Object.assign(state.stats,{hp:98,qi:95,energy:100});
      state.trainingShield=false;
      const before=structuredClone(state.stats);
      const t=cultivationProfile(world,state).techniques.find(t=>t.name===skill);
      assert.deepEqual([t.qi,t.energy,t.uses],[Math.max(0,qi-(i>=6?2:0)),Math.max(1,energy-(i>=3?1:0)),Math.min(i,6)],skill);
      const result=resolveCultivation(world,state,{text:'use '+skill.toLowerCase(),type:'unclear'});
      assert.equal(result.resolved,true,skill);
      assert.equal(state.stats.energy,before.energy-t.energy,skill);
      const restore=['Still Breath','Hollow Draw'].includes(skill);
      assert.equal(state.stats.qi,restore?100:before.qi-t.qi,skill);
      assert.equal(state.stats.hp,skill==='Vital Bloom'?100:before.hp,skill);
      assert.equal(state.stats.xp,before.xp+(['Steam Spiral','Faultline Lattice'].includes(skill)?3:skill==='Ember Thread'?2:skill==='Stonepress Form'?1:0),skill);
      assert.equal(state.trainingShield,['Stillwater Veil','Steam Spiral','Stonepress Form','Faultline Lattice'].includes(skill),skill);
      assert.equal(state.techniqueMastery[skill],Math.min(i+1,6),skill);
      if(restore) assert.match(result.narration,/recover 5 Qi/);
      if(skill==='Vital Bloom') assert.match(result.narration,/recover 2 HP.*HP: 100\/100/s);
    }
  }
});

test('generated witness motives are distinct, earned, and stay available after reload',async()=>{
  const {buildCustomWorld,CUSTOM_GENRES}=await import('../lib/custom.js');
  const motives=new Set();
  for(const genre of CUSTOM_GENRES){
    const custom={genre,setting:'Glass Lantern',hero:'Ari',companion:'Tess'};
    const world=buildCustomWorld(custom), witness=world.npcs.inf.name;
    const identity={world:world.id,key:key(),custom};
    const load=async()=> (await post('/api/campaign',identity)).data;
    let data=await load();
    const send=async message=>{
      const r=await story(identity.key,data.revision,message,{world:world.id,custom});
      assert.equal(r.status,200,message);
      return data=r.data;
    };
    for(let i=0;i<8&&data.state.clues.length<2;i++) await send(data.director.options[0]);
    if(data.state.location!==world.clues.x3.at) await send('Go to '+world.locations[world.clues.x3.at].name);
    assert.equal(data.state.clues.length,2,genre);
    const early=structuredClone(data.state);
    await send('Ask '+witness+' why did you wait');
    assert.equal(data.state.turn,early.turn,genre);
    assert.equal(data.state.clues.length,2,genre);
    assert.ok(!data.narration.includes(world.clues.x3.text),genre);
    await send(world.clues.x3.prompt);
    assert.equal(data.state.clues.length,3,genre);
    data=await load();
    const after=structuredClone(data.state);
    await send('Ask them why');
    const motive=world.npcs.inf.topics[0].why;
    assert.ok(motive,genre);
    assert.equal(data.narration,motive,genre);
    assert.deepEqual(data.state,after,genre);
    motives.add(motive);
    for(const prompt of ['Why did you wait?','Ask '+witness+" why didn't you tell anyone",'Ask them why did you keep quiet']) {
      await send(prompt);
      assert.equal(data.narration,motive,genre+': '+prompt);
      assert.deepEqual(data.state,after);
    }
    await send('Can you remind me what you saw?');
    assert.match(data.narration,/What .* told you/);
    assert.ok(data.narration.includes(after.clues[2]));
    assert.deepEqual(data.state,after);
    const other=Object.keys(world.locations).find(id=>id!==world.clues.x3.at);
    await send('Go to '+world.locations[other].name);
    const away=structuredClone(data.state);
    await send('Ask '+witness+' why did you wait');
    assert.match(data.narration,/is at/);
    assert.deepEqual(data.state,away);
  }
  assert.equal(motives.size,10);
});

test('ordinary cultivation cost questions report stage and action costs on all six roots',async()=>{
  for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal']){
    const campaign=key();
    let data=(await open(campaign,world)).data;
    const send=async line=>{
      const r=await story(campaign,data.revision,line,{world});
      assert.equal(r.status,200,line);
      return data=r.data;
    };
    const current=structuredClone(data.state);
    const {training,next}=current.cultivation;
    const turns=Math.max(1,Math.ceil((next.qiNeeded-current.stats.qi)/training.gain),next.xpNeeded-current.stats.xp);
    for(const prompt of ['How much energy do I need for my next stage?','How much energy until the next stage?',
      'Ask Lin how much energy will it take to reach the next stage']){
      await send(prompt);
      assert.match(data.narration,new RegExp(turns*training.cost+' energy.*'+turns+' cultivation turns','s'),prompt);
      assert.deepEqual(data.state,current);
    }
    for(const prompt of ['How much energy does one cultivation turn cost?','How much energy does cultivating cost?']){
      await send(prompt);
      assert.match(data.narration,new RegExp('One cultivation turn costs '+training.cost+' energy','i'),prompt);
      assert.deepEqual(data.state,current);
    }
    await send('Go to Sect Archive');
    const away=structuredClone(data.state);
    await send('How can I earn XP?');
    assert.match(data.narration,/Practice footwork:.*Return to the Testing Plaza/);
    assert.deepEqual(data.state,away);
    await send('Go to Testing Plaza');
    // Three footwork drills meet the XP requirement without advancing or using Qi.
    for(let i=0;i<3;i++) await send('Practice footwork');
    data=(await open(campaign,world)).data;
    const trained=structuredClone(data.state);
    await send('How can I earn XP?');
    assert.match(data.narration,/Practice footwork:.*already have enough XP for the next stage/);
    assert.deepEqual(data.state,trained);
  }
});

test('Tower: Kade receives only deliberate disclosures and remembers a partial clue at the ending',async()=>{
  for (const [finish,ending,payoff] of [
    ['Open the door marked 0','door',/Kade.*folds the tally sketch/s],
    ['Confront Warden Iri','confront',/Kade.*asks Iri to check the landing/s]
  ]) {
    const identity={world:'t',key:key()};
    let game=(await post('/api/campaign',identity)).data;
    const send=async message=>{
      const r=await post('/api/story',{...identity,revision:game.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);
      return game=r.data;
    };
    await send('Read the interface log');
    let snapshot=structuredClone(game.state);
    for(const probe of ['Show Kade the attempt log and then Rest','Keep the log to yourself; Rest']) {
      await send(probe); assert.deepEqual(game.state,snapshot,probe);
    }
    for(const line of ['Go to Stairwell Landing','Inspect the stairwell wall','Go to Tower Lobby']) await send(line);
    snapshot=structuredClone(game.state);
    for(const probe of ['Tell Kade about the tally marks and then Rest','Tell Kade about the tally marks; Rest']) {
      await send(probe); assert.deepEqual(game.state,snapshot,probe);
    }
    await send('Tell Kade about the tally marks');
    assert.deepEqual(game.state.npcKnowledge['Recruit Kade'],['t2']);
    assert.equal(game.state.turn,snapshot.turn);
    game=(await post('/api/campaign',{...identity,resumeOnly:true})).data;
    assert.match((await send('Ask Kade about his sister')).narration,/which floor|marks you told me about/);
    for(const line of ['Question Warden Iri','Go to Floor 2 Gate','Examine the seam in the Floor 2 gate']) await send(line);
    if(ending==='confront') await send('Go to Tower Lobby');
    await send(finish);
    assert.equal(game.state.ending.id,ending);
    assert.match(game.narration,payoff);
    assert.equal(game.state.towerLog,undefined);
    assert.deepEqual((await post('/api/campaign',{...identity,resumeOnly:true})).data.state.npcKnowledge['Recruit Kade'],['t2']);
  }
});

test('Afterfall signal practice waits for a standalone choice and both survivors remember the plan',async()=>{
  for(const [plan,other,signal,rook,tomas] of [
    ['Practice Rook’s hand signals','Let Tomas call the roll','hands',/I can see your hands/,/cot numbers stay in my pocket/],
    ['Let Tomas call the roll','Practice Rook’s hand signals','roll',/count is Tomas’s job/,/counting cots, not names/],
  ]) {
    const world='a',campaign=key();
    let game=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,game.revision,message,{world}); assert.equal(r.status,200,message); return game=r.data;
    };
    await send('Ask Tomas about the roll call');
    assert.match(game.narration,/Listen to the recording first/);
    assert.equal(game.state.turn,0);
    await send('Listen to the recording of the voice');
    const withoutFocus=({conversation,...rest})=>rest;
    const before=structuredClone(game.state);
    for(const phrase of [plan+'; Rest',plan+' and then Rest',other+' and then Rest']) {
      await send(phrase); assert.deepEqual(game.state,before,phrase);
      assert.match(game.narration,/one instruction/);
    }
    await send('Ask Rook about the hand signals');
    assert.match(game.narration,/Rook.*without voices/s);
    assert.deepEqual(withoutFocus(game.state),withoutFocus(before));
    assert.equal(game.state.conversation.person,'Rook');
    await send('Ask Tomas about the roll call');
    assert.match(game.narration,/Tomas.*who’s missing/s);
    assert.deepEqual(withoutFocus(game.state),withoutFocus(before));
    assert.equal(game.state.conversation.person,'Medic Tomas');
    await send(plan);
    assert.equal(game.state.afterfallSignal,signal);
    assert.equal(game.state.turn,before.turn+1);
    game=(await open(campaign,world)).data;
    const practiced=structuredClone(game.state);
    for(const [phrase,expected] of [['Ask Rook about our signal',rook],['Ask Tomas about the roll call',tomas]]) {
      await send(phrase); assert.match(game.narration,expected); assert.deepEqual(withoutFocus(game.state),withoutFocus(practiced));
      game=(await open(campaign,world)).data;
      await send(phrase.includes('Rook')?'Ask her why':'Ask him why');
      assert.match(game.narration,signal==='hands' ? (phrase.includes('Rook') ? /raised hand/ : /count at each stop/) : (phrase.includes('Rook') ? /miss a hand signal/ : /cot list is new/));
      assert.deepEqual(withoutFocus(game.state),withoutFocus(practiced));
    }
    const afterTalk=structuredClone(game.state);
    await send(other); assert.deepEqual(game.state,afterTalk);
    await send('Go to Sealed Gate');
    const away=structuredClone(game.state);
    await send('Ask Tomas about the roll call');
    assert.match(game.narration,/Tomas is back at the shelter/);
    assert.doesNotMatch(game.narration,/“/);
    assert.deepEqual(game.state,away);
  }
});

test('Neon report decisions are standalone and Quill answers the evidence actually found',async()=>{
  for(const [choice,report,finish,ending] of [
    ['Sign the camera discrepancy report','signed','Confront Dr. Quill with the recorder','confront'],
    ['Keep the camera discrepancy private','private','Hand the evidence to Officer Pike','police'],
  ]) {
    const world='n',campaign=key(); let game=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,game.revision,message,{world}); assert.equal(r.status,200,message);
      return game=r.data;
    };
    await send('Inspect the camera footage');
    const before=structuredClone(game.state);
    for(const line of [choice+' and then Rest',choice+'; Rest']) {
      await send(line); assert.deepEqual(game.state,before,line);
      assert.match(game.narration,/one instruction/);
    }
    await send(choice);
    assert.equal(game.state.neonReport,report);
    await send('Examine the ceiling duct');
    await send('Ask Quill about her badge');
    assert.match(game.narration,/Quill is in the Tower Lobby/);
    assert.equal(game.state.discovered.length,2);
    await send('Go to Tower Lobby');
    const core=({conversation,...rest})=>rest;
    let snapshot=structuredClone(game.state);
    await send('Ask Quill about her badge');
    assert.match(game.narration,/haven’t checked the elevator logs/);
    assert.doesNotMatch(game.narration,/22:10|fingerprints/);
    assert.deepEqual(core(game.state),core(snapshot));
    await send('Ask Quill about her alibi');
    assert.match(game.narration,/lab all night/);
    game=(await open(campaign,world)).data;
    const focused=structuredClone(game.state);
    await send('Ask him why');
    assert.match(game.narration,/Do you mean Quill or Pike/);
    assert.deepEqual(game.state,focused);
    await send('Ask her why');
    assert.match(game.narration,/access records/);
    await send('Check the elevator access logs');
    snapshot=structuredClone(game.state);
    await send('Ask Quill about her badge');
    assert.match(game.narration,/22:10/);
    assert.equal(game.state.conversation.person,'Dr. Mara Quill');
    assert.deepEqual(core(game.state),core(snapshot));
    game=(await open(campaign,world)).data;
    await send('Ask her why');
    assert.match(game.narration,/badge is not a person/);
    await send('Ask Quill about the recorder');
    assert.match(game.narration,/haven’t found a recorder/);
    assert.doesNotMatch(game.narration,/fingerprints/);
    assert.equal(game.state.discovered.length,3);
    assert.equal(game.state.ending,undefined);
    await send('Go to Service Roof'); await send('Search the service roof');
    await send('Go to Tower Lobby');
    snapshot=structuredClone(game.state);
    await send('Ask Quill about the recorder');
    assert.match(game.narration,/chain of custody/);
    assert.deepEqual(core(game.state),core(snapshot));
    game=(await open(campaign,world)).data;
    await send('Ask her why');
    assert.match(game.narration,/not a confession/);
    assert.equal(game.state.ending,undefined);
    if(ending==='police') await send('Go to Crime Scene 14');
    await send(finish);
    assert.equal(game.state.ending.id,ending);
  }
});

test('Villainess asks about witness choices and Voss explains earned clues without deciding the case',async()=>{
  for(const [choice,value,end,ending] of [
    ['Ask Odile to testify','testify','Present the deeds and ink samples to the court','court'],
    ['Keep Odile out of it','private','Confront Chancellor Voss privately','chancellor']
  ]) {
    const world='v',campaign=key(); let game=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,game.revision,message,{world}); assert.equal(r.status,200,message);
      return game=r.data;
    };
    await send('Should I ask Odile to testify?');
    assert.match(game.narration,/Compare the seal first/);
    await send('Inspect the engagement contract');
    const before=structuredClone(game.state);
    for(const probe of [choice+'; Rest',choice+' and then Rest']) {
      await send(probe); assert.deepEqual(game.state,before,probe);
      assert.match(game.narration,/one instruction/);
    }
    for(const probe of ['Should I ask Odile to testify?','What happens if I keep Odile out of it?','Ask Odile to testify?']) {
      await send(probe); assert.deepEqual(game.state,before,probe);
      assert.match(game.narration,/public record.*papers/s);
    }
    await send(choice);
    assert.equal(game.state.odileWitness,value);
    await send('What happens if I ask Odile to testify?');
    assert.match(game.narration,value==='private'?/promised not to put Odile’s name/:/already agreed to speak/);
    await send('Compare the signature ink');
    await send('Ask Chancellor Voss about the ink');
    assert.match(game.narration,/is in the gallery/);
    await send('Go to Ballroom Gallery');
    const core=({conversation,...rest})=>rest;
    let snapshot=structuredClone(game.state);
    await send('Ask Voss about the land deeds');
    assert.match(game.narration,/haven’t checked the land deeds/);
    assert.doesNotMatch(game.narration,/pre-signed|trust/);
    assert.deepEqual(core(game.state),core(snapshot));
    await send('Ask Voss about the ink');
    assert.match(game.narration,/iron-gall/);
    game=(await open(campaign,world)).data;
    await send('Ask him why');
    assert.match(game.narration,/ink does not identify the hand/);
    await send('Ask Voss about the courier');
    assert.match(game.narration,/haven’t listened to the gallery gossip/);
    assert.doesNotMatch(game.narration,/quiet hands/);
    await send('Listen to the gossip in the gallery');
    await send('Ask Voss about the courier');
    assert.match(game.narration,/quiet hands/);
    game=(await open(campaign,world)).data;
    await send('Ask him why');
    assert.match(game.narration,/discretion is not a crime/);
    await send('Go to Chancellery Archive'); await send('Search the Chancellery archive');
    await send('Go to Ballroom Gallery');
    snapshot=structuredClone(game.state);
    await send('Ask Voss about the land deeds');
    assert.match(game.narration,/pre-signed/);
    assert.deepEqual(core(game.state),core(snapshot));
    game=(await open(campaign,world)).data;
    await send('Ask him why');
    assert.match(game.narration,/court has not ruled/);
    assert.equal(game.state.ending,undefined);
    if(ending==='court') await send('Go to Court Hearing');
    await send(end);
    assert.equal(game.state.ending.id,ending);
    assert.equal(game.state.odileWitness,value);
  }
});

test('Wood and Void advanced techniques unlock after the Prism Trial, train safely and report actual recovery',async()=>{
  const {resolveCultivation,cultivationProfile}=await import('../lib/cultivation.js');
  const {interpret}=await import('../lib/intent.js');
  const world={id:'h',setting:'Azure Sect — Testing Plaza'};
  for(const [rootPath,name,qi,energy,health,tail] of [
    ['wood','Jade Lattice',20,6,4,' on the practice frame'],
    [undefined,'Star Compression',18,4,0,' on the practice stone']
  ]) {
    const state={rootPath,clues:['one','two','three'],location:world.setting,quests:[],
      progression:{level:3,realm:'Body Tempering — Stage 3'},
      stats:{hp:98,hpMax:100,qi:100,qiMax:100,energy:100,energyMax:100,xp:12}};
    const skill=()=>cultivationProfile(world,state).techniques.find(t=>t.name===name);
    const send=line=>resolveCultivation(world,state,interpret(line));
    assert.equal(skill().unlocked,false);
    const locked=structuredClone(state);
    assert.match(send('Use '+name).narration,/unlocks at Qi Condensation/);
    assert.deepEqual(state,locked);
    assert.match(send('Ask Lin about '+name).narration,/Unlocks at Qi Condensation/);
    state.progression.level=4; state.progression.realm='Qi Condensation — Stage 1';
    assert.equal(skill().unlocked,true);
    for(const line of ['Use '+name+'?', 'Use '+name+'; Rest','Use '+name+' on Lin','Use '+name+' on a door']) {
      const snapshot=structuredClone(state);
      const result=send(line); assert.equal(result.resolved,false,line); assert.deepEqual(state,snapshot,line);
    }
    state.location='Sect Archive';
    assert.match(send('Use '+name).narration,/Testing Plaza/);
    state.location=world.setting;
    for(let i=0;i<8;i++){
      Object.assign(state.stats,{hp:i===1?100:98,qi:100,energy:100});
      const before=structuredClone(state.stats),t=skill();
      assert.deepEqual([t.qi,t.energy,t.uses],[qi-(i>=6?2:0),energy-(i>=3?1:0),Math.min(i,6)]);
      const result=send('Use '+name+tail);
      assert.equal(result.resolved,true);
      assert.equal(state.stats.qi,before.qi-t.qi);
      assert.equal(state.stats.energy,before.energy-t.energy);
      assert.equal(state.stats.xp,before.xp+3);
      assert.equal(state.stats.hp,Math.min(100,before.hp+health));
      assert.equal(state.progression.level,4);
      assert.equal(state.techniqueMastery[name],Math.min(i+1,6));
      assert.match(result.narration,/gain 3 XP/i);
      if(health) assert.match(result.narration,new RegExp('recover '+Math.min(health,100-before.hp)+' HP'));
    }
    Object.assign(state.stats,{qi:0,energy:100});
    const empty=structuredClone(state);
    assert.match(send('Use '+name).narration,/Cultivate first/);
    assert.deepEqual(state,empty);
  }
  for(const rootPath of ['fire','dual']) {
    const state={rootPath,clues:['one','two','three'],location:world.setting,quests:[],
      progression:{level:4,realm:'Qi Condensation — Stage 1'},
      stats:{hp:100,hpMax:100,qi:100,qiMax:100,energy:100,energyMax:100,xp:12}};
    const before=structuredClone(state);
    for(const name of ['Jade Lattice','Star Compression']) {
      assert.match(resolveCultivation(world,state,interpret('Use '+name)).narration,/can’t use/);
      assert.deepEqual(state,before);
    }
  }
});

test('Orion explains the beacon log only after discovery and Eun receives deliberate briefings',async()=>{
  for(const [ending,command] of [['turn','Turn the ship away from Orion'],['beacon','Destroy the Orion beacon']]){
    const world='s',campaign=key();let game=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,game.revision,message,{world});assert.equal(r.status,200,message);return game=r.data;
    };
    await send('Analyze the signal');await send('Go to lab');
    await send('Ask HORIZON about the beacon log');
    assert.match(game.narration,/haven’t examined the survey beacons/);
    assert.doesNotMatch(game.narration,/same loop/);
    assert.equal(game.state.discovered.length,1);
    await send('Run a voiceprint analysis in the lab');
    await send('Ask HORIZON who sent the signal');
    assert.match(game.narration,/voice match.*not prove/s);
    assert.doesNotMatch(game.narration,/future self/);
    for(const line of ['Go to bridge','Check the navigation chart','Go to cargo hold','Examine the survey beacons in the cargo hold','Go to lab'])await send(line);
    const noFocus=({conversation,...rest})=>rest;
    let snapshot=structuredClone(game.state);
    await send('Ask HORIZON about the beacon log');
    assert.match(game.narration,/same loop/);
    assert.deepEqual(noFocus(game.state),noFocus(snapshot));
    game=(await open(campaign,world)).data;
    await send('Ask it how');
    assert.match(game.narration,/no thruster burn/);
    await send('Ask HORIZON who sent the signal');
    assert.match(game.narration,/future self.*best explanation/s);
    game=(await open(campaign,world)).data;
    await send('Ask it why');
    assert.match(game.narration,/not an independent clock/);
    assert.deepEqual(noFocus(game.state),noFocus(snapshot));
    await send('Go to bridge');
    snapshot=structuredClone(game.state);
    for(const probe of ['Share the warning with Eun; Rest','Share the warning with Eun and then Rest','Should I share the warning with Eun?','What if I share the warning with Eun?']){
      await send(probe);assert.deepEqual(game.state,snapshot,probe);
      assert.match(game.narration,/haven’t shared|one instruction/);
    }
    await send('Ask Eun about the warning');
    assert.match(game.narration,/haven’t heard the full warning/);
    assert.equal(game.state.npcKnowledge['Navigator Eun'],undefined);
    game=(await open(campaign,world)).data;
    await send('Ask her why');
    assert.match(game.narration,/hear the same recording/);
    await send('Share the warning with Eun');
    assert.deepEqual(game.state.npcKnowledge['Navigator Eun'],['heard-the-warning']);
    game=(await open(campaign,world)).data;
    await send('Ask her why');
    assert.match(game.narration,/You let me hear it instead/);
    if(ending==='beacon')await send('Go to cargo hold');
    await send(command);assert.equal(game.state.ending.id,ending);
  }
});

test('Maple Academy: Mina can rehearse with support or take a quiet minute, with remembered ending consequences',async()=>{
  for(const [choice,value,finish,payoff] of [
    ['Keep time for Mina’s rehearsal','practice',0,/taps the rhythm.*spare stool/s],
    ['Give Mina a quiet minute','quiet',1,/doesn’t take the stage.*correction/s],
    ['Keep time for Mina’s rehearsal','practice',1,/plays the opening bars.*without her partner/s],
    ['Give Mina a quiet minute','quiet',0,/doesn’t ask for a rehearsal today/s],
  ]) {
    const world='p1',campaign=key();let game=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,game.revision,message,{world});assert.equal(r.status,200,message);return game=r.data;
    };
    await send('Ask Mina about rehearsal');
    assert.match(game.narration,/look for the envelope first/i);
    assert.equal(game.state.turn,0);
    await send('Search the courtyard for dropped letters');
    await send(choice);
    assert.match(game.narration,/Music Room/);
    assert.equal(game.state.minaSupport,undefined);
    await send('Go to Music Room');
    let snapshot=structuredClone(game.state);
    assert.ok(game.director.options.includes(choice));
    for(const probe of [choice+'; Rest',choice+' and then Rest','Should I keep time for Mina’s rehearsal?','What if I give Mina a quiet minute?']){
      await send(probe); assert.deepEqual(game.state,snapshot,probe);
    }
    await send(choice);
    assert.equal(game.state.minaSupport,value);
    assert.equal(game.state.turn,snapshot.turn+1);
    assert.deepEqual(game.state.clues,snapshot.clues);
    assert.equal(game.state.stats.xp,snapshot.stats.xp);
    game=(await open(campaign,world)).data;
    const chosen=structuredClone(game.state);
    await send('Ask Mina about rehearsal');
    assert.match(game.narration,value==='practice'?/you kept time/i:/you gave me a quiet minute/i);
    game=(await open(campaign,world)).data;
    await send('Ask her why');
    assert.match(game.narration,value==='practice'?/didn’t have to pretend/i:/needed a minute/i);
    assert.equal(game.state.turn,chosen.turn);
    assert.deepEqual(game.state.stats,chosen.stats);
    await send(choice);
    assert.equal(game.state.turn,chosen.turn);
    assert.equal(game.state.minaSupport,value);
    for(let i=0;i<8&&game.state.clues.length<4;i++) await send(game.director.options[0]);
    assert.equal(game.state.clues.length,4);
    await send(game.director.options[finish]);
    assert.equal(game.state.ending.id,finish===0?'a':'b');
    assert.match(game.narration,payoff);
    assert.equal((await open(campaign,world)).data.state.minaSupport,value);
  }
});

test('Jae lantern lesson rewards a deliberate mastered breathing lesson or a root demonstration exactly once',async()=>{
  for(const world of ['h','h-wood','h-fire','h-dual','h-earth','h-metal']) for(const [route,command] of [['teach','Teach Jae steady breathing'],['show','Demonstrate my root to Jae']]) {
    const campaign=key();let game=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,game.revision,message,{world});assert.equal(r.status,200,message);return game=r.data;
    };
    await send('Ask Jae about the lantern drill');
    assert.match(game.narration,/after the Prism Trial/);
    for(const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza']) await send(line);
    for(let i=0;i<50;i++){
      const s=game.state;
      if(s.progression.level===3&&s.stats.qi===100&&s.stats.energy>=4)break;
      await send(s.stats.energy<s.cultivation.training.cost || s.progression.level===3&&s.stats.qi===100?'Rest':'Train to the next stage');
    }
    await send('Take the Prism Trial independently');
    assert.equal(game.state.progression.level,4);
    await send('Ask Jae about the lantern drill');
    assert.match(game.narration,/Still Breath.*3 successful uses/s);
    await send('Rest');
    for(let i=0;i<3;i++)await send('Use Still Breath');
    assert.ok(game.director.lanternLesson.options.includes(command));
    await send('Go to Sect Archive');
    let before=structuredClone(game.state);
    await send(command);assert.deepEqual(game.state,before);
    assert.match(game.narration,/Testing Plaza/);
    await send('Go to Testing Plaza');
    before=structuredClone(game.state);
    for(const probe of [command+'?',command+' and then Rest',command+'; Rest','Should I demonstrate my root to Jae?']){
      await send(probe);assert.deepEqual(game.state,before,probe);
    }
    await send('Ask Jae about the lantern drill');
    assert.match(game.narration,/steady breathing.*root/s);
    before=structuredClone(game.state);
    await send(command);
    assert.equal(game.state.lanternLesson,route);
    assert.equal(game.state.turn,before.turn+1);
    assert.deepEqual(game.state.clues,before.clues);
    assert.equal(game.state.stats.xp,before.stats.xp);
    assert.equal(game.state.stats.energy,before.stats.energy-2);
    assert.equal(game.state.stats.qi,before.stats.qi-(route==='show'?8:0));
    assert.equal(game.state.stats.reputation,before.stats.reputation+(route==='show'?1:0));
    const trust=s=>s.relationships.find(r=>r.name==='Guard Jae')?.trust??0;
    assert.equal(trust(game.state),trust(before)+(route==='teach'?1:0));
    if(route==='show')assert.match(game.narration,new RegExp(game.state.spiritRoot.elements.join(' and '),'i'));
    game=(await open(campaign,world)).data;
    let chosen=structuredClone(game.state);
    await send(command);assert.deepEqual(game.state,chosen);
    await send('Ask Jae about the lantern drill');
    assert.match(game.narration,route==='teach'?/breathing you taught me/:/your root demonstration/);
    assert.equal(game.state.lanternLesson,route);
    game=(await open(campaign,world)).data;
    await send('Ask him why');
    assert.match(game.narration,route==='teach'?/same count at each gate/:/stopped at the mark/);
    assert.equal(game.state.turn,chosen.turn);
    assert.deepEqual(game.state.stats,chosen.stats);
    assert.equal(game.director.lanternLesson.options.length,1);
  }
});

test('Lantern lesson respects energy, Qi, unresolved trial, and unconfirmed root without changing a save',async()=>{
  const {resolveLanternLesson,lanternLessonPanel}=await import('../lib/lantern-lesson.js');
  const {interpret}=await import('../lib/intent.js');
  const world={id:'h',setting:'Azure Sect — Testing Plaza'};
  const create=()=>({rootPath:'wood',location:world.setting,clues:['a','b','c'],progression:{level:4},
    techniqueMastery:{'Still Breath':3},stats:{hp:100,energy:1,qi:7,reputation:0},relationships:[],npcKnowledge:{}});
  for(const [adjust,command,expected] of [
    [s=>{},'Teach Jae steady breathing',/need 2 energy/],
    [s=>{s.stats.energy=10},'Demonstrate my root to Jae',/need 8 Qi/],
    [s=>{s.stats.energy=10;s.progression.level=6;s.chamberTrialOffered=true},'Teach Jae steady breathing',/Finish the Chamber Trial/],
    [s=>{delete s.rootPath;s.clues=['a','b']},'Teach Jae steady breathing',/identifying your own spirit root/],
  ]) {
    const s=create();adjust(s);
    const before=structuredClone(s);
    assert.match(resolveLanternLesson(world,s,interpret(command)).narration,expected);
    assert.deepEqual(s,before);
    assert.ok(!lanternLessonPanel(world,s).options.includes(command));
  }
});

test('Blackwood: an earned safety plan changes the ending; unrelated burning and confrontation do not end it',async()=>{
  for(const [choice,value,ending,payoff] of [
    ['Count the steps with Wynn','count',0,/eleven steps.*No extra voice/s],
    ['Count the steps with Wynn','count',1,/whispers twelve again/],
    ['Let Wynn lead with the lantern','lead',0,/blows out the flame/],
    ['Let Wynn lead with the lantern','lead',1,/proof leaves with you/],
  ]){
    const world='p14',campaign=key(); let g=(await open(campaign,world)).data;
    const send=async message=>{const r=await story(campaign,g.revision,message,{world});assert.equal(r.status,200,message);return g=r.data;};
    await send(choice); assert.match(g.narration,/Find out what was kept/);assert.equal(g.state.turn,0);
    for(let i=0;i<5&&g.state.clues.length<2;i++)await send(g.director.options[0]);
    assert.equal(g.state.clues.length,2);
    assert.ok(g.director.options.includes(choice));
    const before=structuredClone(g.state);
    for(const probe of [choice+'?',choice+' and then Rest','What if I count the steps with Wynn?']){
      await send(probe);assert.deepEqual(g.state,before,probe);
    }
    await send(choice); assert.equal(g.state.wynnSupport,value);assert.equal(g.state.turn,before.turn+1);
    assert.deepEqual(g.state.stats,before.stats);assert.deepEqual(g.state.clues,before.clues);
    g=(await open(campaign,world)).data;
    await send('Ask Wynn about the stairs');g=(await open(campaign,world)).data;await send('Ask them why');
    assert.match(g.narration,value==='count'?/stair count changes/:/choose where to look/);
    const after=structuredClone(g.state);await send(choice);assert.deepEqual(g.state,after);
    for(let i=0;i<8&&g.state.clues.length<4;i++)await send(g.director.options[0]);
    const ready=structuredClone(g.state);const target=g.director.options[1].replace(' at the cellar door','');
    for(const probe of ['Burn a copy of the journal','Seal the cellar window',target+' about the scratches','Seal the cellar',g.director.options[ending]+'?']){
      await send(probe);assert.deepEqual(g.state,ready,probe);
    }
    await send(g.director.options[ending]);assert.equal(g.state.ending.id,ending?'b':'a');assert.match(g.narration,payoff);
    assert.equal((await open(campaign,world)).data.state.wynnSupport,value);
  }
});

test('realm roadmap and meridian guide track every stage, never change state, and name the next major realm',async()=>{
  const {resolveCultivation,cultivationProfile}=await import('../lib/cultivation.js');
  const {interpret}=await import('../lib/intent.js');
  const world={id:'h',setting:'Azure Sect — Testing Plaza'};
  const names=['Body Tempering','Qi Condensation','Foundation Establishment','Spirit Core'];
  const trials=['Prism Trial','Chamber Trial','Silent Bell Trial'];
  for(const rootPath of [undefined,'fire','dual','wood']) for(let level=1;level<=12;level++){
    const index=Math.floor((level-1)/3);
    const state={rootPath,clues:['one','two','three'],location:world.setting,quests:[],
      progression:{level,realm:names[index]+' — Stage '+((level-1)%3+1)},
      stats:{hp:100,hpMax:100,qi:50,qiMax:100,energy:100,energyMax:100,xp:level*3}};
    const profile=cultivationProfile(world,state);
    assert.deepEqual(profile.roadmap.map(r=>r.reached),names.map((_,i)=>Math.max(0,Math.min(3,level-i*3))));
    assert.equal(profile.roadmap.filter(r=>r.current).length,1);
    assert.equal(profile.roadmap[index].current,true);
    assert.deepEqual(profile.roadmap.slice(1).map(r=>r.entryCleared),[level>=4,level>=7,level>=10]);
    assert.equal(profile.roadmap[1].storyReady,true);
    assert.deepEqual(profile.roadmap.slice(1).map(r=>r.entryTrial),trials);
    const snapshot=structuredClone(state);
    const ask=line=>resolveCultivation(world,state,interpret(line));
    for(const question of ['What are all the cultivation realms?','Show me the cultivation roadmap','Ask Lin how many realms are there','How many meridians have I opened?']){
      const r=ask(question);assert.equal(r?.resolved,false,question);
      assert.match(r.narration,new RegExp(level+'/12 stages reached'));
      assert.deepEqual(state,snapshot,question);
    }
    const next=ask('What is my next realm?').narration;
    assert.match(next,index<3?new RegExp(names[index+1]+'\\*\\* is the next realm'):/Spirit Core is the highest playable realm/);
    const xp=ask('How do I gain XP?').narration;
    if(level>=4 && rootPath==='wood')assert.match(xp,/Jade Lattice: 3 XP/);
    if(level>=4 && rootPath===undefined)assert.match(xp,/Star Compression: 3 XP/);
    if(rootPath==='fire'||rootPath==='dual')assert.match(xp,/Ember Thread: 2 XP/);
    state.location='Sect Archive';
    assert.match(ask('Ask Lin what are the cultivation realms').narration,/Lin is at the Testing Plaza/);
  }
  const campaign=key();let g=(await open(campaign,'h-wood')).data;
  const before=structuredClone(g.state);
  const r=await story(campaign,g.revision,'What comes after Qi Condensation?',{world:'h-wood'});
  assert.match(r.data.narration,/Foundation Establishment.*Chamber Trial/s);
  assert.deepEqual(r.data.state,before);
  g=(await open(campaign,'h-wood')).data;assert.equal(g.state.cultivation.roadmap[0].reached,1);
});

test('natural clarifications remember the active companion or witness, including after reload',async()=>{
  for(const [world,ask,lines] of [
    ['p7','Ask Haru about the festival',[/promise is to feed people/,/person knew our broth/,/receipt proves someone paid extra/,/name isn’t a sack/,/One pot can’t do both/]],
    ['p8','Ask Nuri about the frost',[/frost came faster/,/tag is a lead/,/where it stopped/,/one mistake hurts three families/,/There isn’t enough heat/]],
    ['p2','Ask Theo about the festival',[/better headline/,/Two letters/,/who had access/,/old list/,/no one wins the key/]],
  ]){
    const campaign=key();let data=(await open(campaign,world)).data;
    const send=async message=>{const r=await story(campaign,data.revision,message,{world});assert.equal(r.status,200,message);return data=r.data;};
    await send('Ask what it means'); assert.match(data.narration,/Who are you asking/);assert.equal(data.state.turn,0);
    for(let i=0;i<5;i++){
      for(let j=0;j<4&&data.state.clues.length<i;j++)await send(data.director.options[0]);
      assert.equal(data.state.clues.length,i);
      await send(ask);
      const first=data.narration, snapshot=structuredClone(data.state);
      data=(await open(campaign,world)).data;
      for(const query of ['Ask what it means','What do you mean by that?','Can you explain that?','Why?']){
        await send(query);assert.match(data.narration,lines[i],world+': '+query);
        assert.notEqual(data.narration,first);assert.deepEqual(data.state,snapshot);
      }
      assert.equal(data.state.ending,undefined);
    }
  }
  const world='p9',campaign=key();let data=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,data.revision,message,{world});assert.equal(r.status,200,message);return data=r.data;};
  for(let i=0;i<4&&data.state.clues.length<3;i++)await send(data.director.options[0]);
  assert.equal(data.state.clues.length,3);
  data=(await open(campaign,world)).data;
  const snapshot=structuredClone(data.state);
  await send('Ask what it means');assert.match(data.narration,/Haku recognises the sleeve/);assert.deepEqual(data.state,snapshot);
  await send('Why is that?');assert.match(data.narration,/come back through the gate tomorrow/);assert.deepEqual(data.state,snapshot);
  await send('Go to Archive Hall');await send('Can you explain that?');
  assert.match(data.narration,/Who are you asking/);
  assert.equal(data.state.clues.length,3);
});

test('natural strength questions report actual power, root and next advancement without acting',async()=>{
  const {resolveCultivation,cultivationProfile}=await import('../lib/cultivation.js');
  const {interpret}=await import('../lib/intent.js');
  const world={id:'h',setting:'Azure Sect — Testing Plaza'};
  for(const rootPath of [undefined,'fire','dual','wood']) for(const level of [1,3,4,6,7,9,10,12]){
    const state={rootPath,clues:['one','two','three'],location:world.setting,quests:[],
      progression:{level,realm:'Stage '+level},stats:{hp:94,hpMax:100,qi:50,qiMax:100,energy:80,energyMax:100,xp:31+level}};
    const snapshot=structuredClone(state),profile=cultivationProfile(world,state);
    for(const line of ['How strong am I?','What is my power level?','How powerful am I right now?','What does my power rating mean?','Ask Lin how strong am I']){
      const r=resolveCultivation(world,state,interpret(line));
      assert.equal(r?.resolved,false,line);
      assert.match(r.narration,new RegExp('Power '+profile.power+'\\b'),line);
      assert.match(r.narration,/not a guaranteed combat result/);
      assert.match(r.narration,level===12?/highest playable stage/:/Next:/);
      assert.deepEqual(state,snapshot,line);
    }
    state.location='Sect Archive';
    assert.match(resolveCultivation(world,state,interpret('Ask Lin how strong am I')).narration,/Lin is at the Testing Plaza/);
  }
  const campaign=key();let g=(await open(campaign,'h-fire')).data;
  const before=structuredClone(g.state);
  let r=await story(campaign,g.revision,'How strong am I?',{world:'h-fire'});
  assert.equal(r.status,200);assert.deepEqual(r.data.state,before);
  assert.match(r.data.narration,/Power 10/);
  g=r.data;
  r=await story(campaign,g.revision,'Cultivate',{world:'h-fire'});g=r.data;
  const after=structuredClone(g.state);
  r=await story(campaign,g.revision,'What is my power rating?',{world:'h-fire'});
  assert.equal(r.status,200);assert.deepEqual(r.data.state,after);
  assert.match(r.data.narration,new RegExp('Power '+after.cultivation.power));
});

test('custom rivals speak for themselves without spoiling evidence or choosing an ending',async()=>{
  const {buildCustomWorld,CUSTOM_GENRES}=await import('../lib/custom.js');
  const voices=new Set();
  for(const genre of CUSTOM_GENRES){
    const custom={genre,setting:'The Copper Orchard',hero:'Ren',companion:'Iris'};
    const world=buildCustomWorld(custom),rival=world.npcs.vil;
    const identity={world:world.id,key:key(),custom};
    const load=async()=> (await post('/api/campaign',identity)).data;
    let data=await load();
    const send=async message=>{
      const r=await story(identity.key,data.revision,message,{world:world.id,custom});
      assert.equal(r.status,200,message);return data=r.data;
    };
    const start=structuredClone(data.state);
    await send('Ask '+rival.name+' what matters to you');
    assert.equal(data.state.conversation?.person,rival.name,genre);
    assert.ok(data.narration.includes(rival.name),genre);
    assert.equal(data.state.turn,start.turn);
    assert.deepEqual(data.state.stats,start.stats);
    assert.deepEqual(data.state.clues,[]);
    assert.ok(!data.narration.includes(world.truth.reveal),genre);
    voices.add(data.narration.replace(rival.name,''));
    data=await load();
    const snapshot=structuredClone(data.state);
    await send('What do you mean by that?');
    assert.match(data.narration,new RegExp(rival.name));
    assert.deepEqual(data.state,snapshot,genre);
    await send('What is the truth?');
    assert.match(data.narration,/not enough evidence/i);
    await send('Go to '+world.locations.l2.name);
    const away=structuredClone(data.state);
    await send('Ask '+rival.name+' about the case');
    assert.match(data.narration,/is at/);assert.deepEqual(data.state,away,genre);
    for(let i=0;i<9&&data.state.clues.length<4;i++)await send(data.director.options[0]);
    assert.equal(data.state.clues.length,4,genre);
    // Rival conversation is not a verdict, even after all evidence is found.
    if(data.state.location!==rival.loc)await send('Go to '+world.locations[rival.loc].name);
    const ready=structuredClone(data.state);
    await send('Talk to '+rival.name+' about the evidence');
    assert.equal(data.state.ending,undefined,genre);
    assert.equal(data.state.turn,ready.turn);
    assert.deepEqual(data.state.clues,ready.clues);
    assert.match(data.narration,new RegExp(rival.name));
    data=await load();
    const focused=structuredClone(data.state);
    await send('Why?');assert.deepEqual(data.state,focused);
    await send(world.finale.options[0].message);
    assert.equal(data.state.ending?.id,'a',genre);
  }
  assert.equal(voices.size,10);
});

test('Foundation techniques unlock for the correct roots, train safely and preserve mastered costs',async()=>{
  const {resolveCultivation,cultivationProfile}=await import('../lib/cultivation.js');
  const {interpret}=await import('../lib/intent.js');
  const world={id:'h',setting:'Azure Sect — Testing Plaza'};
  const cases=[
    ['fire','Sunforge Array',24,4,0,false,'practice lantern'],
    ['dual','Twin Current Mantle',28,5,0,true,'practice frame'],
    ['wood','Emerald Canopy',24,5,8,false,'practice frame'],
    ['earth','Mountain Frame',23,5,0,true,'practice frame'],
    [undefined,'Quiet Singularity',20,5,0,false,'practice stone'],
  ];
  for(const [rootPath,name,qi,energy,heal,shield,target] of cases){
    const state={rootPath,clues:['one','two','three'],location:world.setting,quests:[],
      progression:{level:6,realm:'Qi Condensation — Stage 3'},
      stats:{hp:90,hpMax:100,qi:100,qiMax:100,energy:100,energyMax:100,xp:40}};
    const skill=()=>cultivationProfile(world,state).techniques.find(t=>t.name===name);
    const send=line=>resolveCultivation(world,state,interpret(line));
    assert.equal(skill()?.unlocked,false,name);
    const before=structuredClone(state);
    assert.match(send('Use '+name).narration,/unlocks at Foundation Establishment/);
    assert.deepEqual(state,before);
    assert.match(send('Ask Lin about '+name).narration,/Unlocks at Foundation Establishment/);
    state.progression={level:7,realm:'Foundation Establishment — Stage 1'};
    assert.equal(skill().unlocked,true);
    for (const line of ['Use '+name+'?', 'Use '+name+' on Lin','Use '+name+'; Rest','Use '+name+' on a stranger','Use '+name+' after I rest']){
      const snap=structuredClone(state);
      const intent=interpret(line);
      if(intent.plan){assert.equal(intent.plan,'rest-first');continue;}
      assert.equal(send(line)?.resolved,false,line);
      assert.deepEqual(state,snap,line);
    }
    state.location='Sect Archive';
    assert.match(send('Use '+name).narration,/Testing Plaza/);
    state.location=world.setting;
    for(let i=0;i<8;i++){
      Object.assign(state.stats,{hp:i===1?100:90,qi:100,energy:100});
      const a=structuredClone(state.stats),cost=skill();
      assert.deepEqual([cost.qi,cost.energy,cost.uses],[qi-(i>=6?2:0),energy-(i>=3?1:0),Math.min(i,6)]);
      const result=send('Use '+name+' on the '+target);
      assert.equal(result.resolved,true,name);
      assert.match(result.narration,/gain 4 XP/i);
      assert.equal(state.stats.qi,a.qi-cost.qi);
      assert.equal(state.stats.energy,a.energy-cost.energy);
      assert.equal(state.stats.xp,a.xp+4);
      assert.equal(state.stats.hp,Math.min(100,a.hp+heal));
      assert.equal(Boolean(state.trainingShield),shield);
      assert.equal(state.progression.level,7);
      assert.equal(state.techniqueMastery[name],Math.min(i+1,6));
      if(heal)assert.match(result.narration,new RegExp('recover '+Math.min(heal,100-a.hp)+' HP'));
    }
    assert.match(send('How do I earn XP?').narration,new RegExp(name+': 4 XP'));
    Object.assign(state.stats,{qi:0,energy:100});
    const empty=structuredClone(state);
    assert.match(send('Use '+name).narration,/Cultivate first/);
    assert.deepEqual(state,empty);
    for(const [other,otherName] of cases){
      if(other===rootPath || rootPath==='dual'&&other==='fire')continue;
      assert.match(send('Use '+otherName).narration,/can’t use/);
      assert.deepEqual(state,empty);
    }
  }
});

test('Iron Gate retest is a deliberate witnessed/private practice choice with consequences',async()=>{
  for(const [choice,cmd,xp,rep] of [['record','Record a witnessed retest',1,1],['private','Practice privately with Dex',2,0]])
    for(const ending of ['a','b']){
      const campaign=key(),world='p6',load=async()=>(await open(campaign,world)).data;
      let data=await load();
      const send=async message=>{
        const r=await story(campaign,data.revision,message,{world});assert.equal(r.status,200,message);return data=r.data;
      };
      await send(cmd);
      assert.equal(data.state.turn,0);assert.equal(data.state.clues.length,0);
      assert.match(data.narration,/Test your strength/);
      await send(data.director.options[0]);await send(data.director.options[0]);await send(data.director.options[0]);
      assert.equal(data.state.clues.length,2);assert.equal(data.state.location,'Training Floor');
      assert.ok(data.director.options.includes(cmd));
      await send('Ask Dex about the retest');
      assert.match(data.narration,/3 energy.*1 XP.*1 reputation.*2 XP/s);
      const before=structuredClone(data.state);
      for(const ask of [cmd+'?',cmd+'; Rest','Should I '+cmd.toLowerCase()+'?']){
        await send(ask);assert.deepEqual(data.state,before,ask);
      }
      await send(ending==='a'?cmd:choice==='record'?'Let Dex record my retest':'Train privately with Dex');
      assert.equal(data.state.dexRetest,choice);
      assert.equal(data.state.turn,before.turn+1);
      assert.equal(data.state.stats.energy,before.stats.energy-3);
      assert.equal(data.state.stats.xp,before.stats.xp+xp);
      assert.equal(data.state.stats.reputation,before.stats.reputation+rep);
      assert.deepEqual(data.state.clues,before.clues);
      assert.deepEqual(data.state.progression,before.progression);
      assert.equal(data.state.ending,undefined);
      data=await load();
      const snapshot=structuredClone(data.state);
      await send('Why?');assert.match(data.narration,choice==='record'?/witnesses/:/your own pace/);
      assert.deepEqual(data.state,snapshot);
      await send(cmd);assert.deepEqual(data.state,snapshot);
      for(let i=0;i<8&&data.state.clues.length<4;i++)await send(data.director.options[0]);
      assert.equal(data.state.clues.length,4);
      if(ending==='a'){await send('Go to Training Floor');await send('Challenge Guild Master Drake on the Training Floor');}
      else await send('File the results with the council');
      assert.equal(data.state.ending?.id,ending);
      assert.match(data.narration,choice==='record'?/witnessed retest/:/private practice/);
      assert.equal((await load()).state.dexRetest,choice);
    }
});

test('Iron Gate practice is blocked by location, insufficient energy and expired opportunity',async()=>{
  const {resolveIronGateRetest,ironGateChoices}=await import('../lib/iron-gate-retest.js');
  const {interpret}=await import('../lib/intent.js');
  const world={id:'p6',custom:true};
  for(const [location,energy,clues,expected] of [
    ['l1',100,['one','two'],/Go to the Training Floor/],
    ['l2',2,['one','two'],/need 3 energy/],
    ['l2',100,['one','two','three','four'],/found the original result/],
  ]){
    const state={location,clues,stats:{energy,xp:10,reputation:0}};
    const snapshot=structuredClone(state);
    assert.deepEqual(ironGateChoices(world,state),[]);
    for(const cmd of ['Record a witnessed retest','Practice privately with Dex']){
      const r=resolveIronGateRetest(world,state,interpret(cmd),()=>assert.fail('Blocked action'));
      assert.match(r.narration,expected);assert.equal(r.resolved,false);assert.deepEqual(state,snapshot);
    }
  }
});

test('Iron Gate rank answers derive verified and official rank from evidence, not XP',async()=>{
  for(const ending of ['a','b']){
    const campaign=key(),world='p6';
    let data=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);return data=r.data;
    };
    for(let phase=0;phase<4;phase++){
      const before=data.state;
      const expected=phase===0?'Not yet verified':phase<3?'Above Rank 0; exact rank unverified':'Rank 3';
      assert.equal(before.hunterRank.registered,'Rank 0');
      for(const line of ['What is my rank?','How strong am I?','Show me my rank']){
        await send(line);
        assert.match(data.narration,/Public rank: Rank 0/);
        assert.equal(data.state.hunterRank.verified,expected);
        assert.deepEqual(data.state,before);
      }
      if(phase===0){await send(data.director.options[0]);await send(data.director.options[0]);await send(data.director.options[0]);}
      if(phase===1){
        await send('Ask Dex about my rank');assert.match(data.narration,/Dex looks at the broken practice dummy/);
        const saved=(await open(campaign,world)).data;data=saved;
        await send('Why?');assert.match(data.narration,/exact rank unverified/);
        assert.deepEqual(data.state,saved.state);
        await send('Record a witnessed retest');assert.equal(data.state.hunterRank.registered,'Rank 0');
      }
      if(phase===2){for(let i=0;i<8&&data.state.clues.length<4;i++)await send(data.director.options[0]);}
    }
    await send('Can I join the tower roster?');assert.match(data.narration,/remains unchanged/);
    assert.equal(data.state.ending,undefined);
    if(ending==='a'){await send('Go to Training Floor');await send('Challenge Guild Master Drake on the Training Floor');}
    else await send('File the results with the council');
    assert.equal(data.state.ending.id,ending);
    assert.equal(data.state.hunterRank.registered,ending==='a'?'Rank 0':'Rank 3');
    assert.equal(data.state.hunterRank.verified,'Rank 3');
    const old=data.state;
    await send('What is my real rank?');assert.match(data.narration,ending==='a'?/ledger still needs correction/:/rank is restored/);assert.deepEqual(data.state,old);
    data=(await open(campaign,world)).data;assert.equal(data.state.hunterRank.registered,ending==='a'?'Rank 0':'Rank 3');
  }
});

test('Spirit Core signatures respect affinity and unlock, cap healing and Qi recovery, and preserve mastery',async()=>{
  const {resolveCultivation,cultivationProfile}=await import('../lib/cultivation.js');
  const {interpret}=await import('../lib/intent.js');
  const world={id:'h',setting:'Azure Sect — Testing Plaza'};
  const cases=[
    ['fire','Solar Meridian Crown',32,6,6,0,0,false,'practice lantern'],
    ['dual','Tideglass Domain',34,7,5,0,0,true,'practice frame'],
    ['wood','Verdant Heart',30,7,5,15,0,false,'practice frame'],
    ['earth','Deepstone Bastion',29,6,5,0,0,true,'practice stone'],
    ['metal','Silver Concord',31,6,5,0,0,false,'practice chime'],
    [undefined,'Stillstar Return',0,6,2,0,24,false,'practice stone'],
  ];
  for(const [rootPath,name,qi,energy,xp,heal,recover,shield,target] of cases){
    const state={rootPath,clues:['one','two','three'],location:world.setting,quests:[],
      progression:{level:9,realm:'Foundation Establishment — Stage 3'},
      stats:{hp:85,hpMax:150,qi:70,qiMax:100,energy:100,energyMax:100,xp:70}};
    const skill=()=>cultivationProfile(world,state).techniques.find(t=>t.name===name);
    const send=line=>resolveCultivation(world,state,interpret(line));
    const before=structuredClone(state);
    assert.equal(skill().unlocked,false);
    assert.match(send('Use '+name).narration,/unlocks at Spirit Core/);
    assert.deepEqual(state,before);
    assert.match(send('Ask Lin about '+name).narration,/Unlocks at Spirit Core/);
    state.progression={level:10,realm:'Spirit Core — Stage 1'};
    assert.equal(skill().unlocked,true);
    for(const line of ['Use '+name+'?', 'Use '+name+' on Lin','Use '+name+'; Rest','Use '+name+' on a stranger','Use '+name+' after I rest']){
      const snapshot=structuredClone(state),intent=interpret(line);
      if(intent.plan){assert.equal(intent.plan,'rest-first');continue;}
      assert.equal(send(line)?.resolved,false,line);assert.deepEqual(state,snapshot,line);
    }
    state.location='Sect Archive';
    assert.match(send('Use '+name).narration,/Testing Plaza/);
    state.location=world.setting;
    if(recover){
      assert.match(send('How can I recover Qi?').narration,/Stillstar Return: recover 24 Qi for 6 energy and gain 2 XP/);
      state.stats.qi=100;const full=structuredClone(state);
      assert.match(send('Use '+name).narration,/Qi is full/);assert.deepEqual(state,full);
    }
    for(let i=0;i<8;i++){
      Object.assign(state.stats,{hp:i%2===0?140:150,qi:recover?(i%2===0?90:50):100,energy:100});
      const a=structuredClone(state.stats),cost=skill();
      assert.deepEqual([cost.qi,cost.energy,cost.uses],[Math.max(0,qi-(i>=6?2:0)),energy-(i>=3?1:0),Math.min(i,6)]);
      const result=send('Use '+name+(recover&&i%2===1?' to recover my Qi':' on the '+target));
      assert.equal(result.resolved,true,name);
      assert.match(result.narration,new RegExp('gain '+xp+' XP'));
      if(recover)assert.match(result.narration,new RegExp('recover '+Math.min(recover,100-a.qi)+' Qi'));
      assert.equal(state.stats.qi,Math.min(100,a.qi-cost.qi+recover));
      assert.equal(state.stats.energy,a.energy-cost.energy);
      assert.equal(state.stats.xp,a.xp+xp);
      assert.equal(state.stats.hp,Math.min(150,a.hp+heal));
      assert.equal(Boolean(state.trainingShield),shield);
      assert.equal(state.progression.level,10);
      assert.equal(state.techniqueMastery[name],Math.min(i+1,6));
    }
    state.progression={level:12,realm:'Spirit Core — Stage 3'};
    assert.equal(cultivationProfile(world,state).next,null);
    Object.assign(state.stats,{qi:recover?50:100,energy:100});
    assert.equal(send('Use '+name).resolved,true);
    assert.equal(state.progression.level,12);
    assert.match(send('How do I earn XP?').narration,new RegExp(name+': '+xp+' XP'));
    Object.assign(state.stats,{qi:recover?50:0,energy:0});
    const empty=structuredClone(state);assert.match(send('Use '+name).narration,/Rest/);assert.deepEqual(state,empty);
    for(const [other,otherName] of cases){
      if(other===rootPath||rootPath==='dual'&&other==='fire')continue;
      assert.match(send('Use '+otherName).narration,/can’t use/);assert.deepEqual(state,empty);
    }
  }
});

test('Hollow Pine offers a deliberate flood preparation and retains the original bell dilemma',async()=>{
  for(const [plan,action,alias,payoff] of [
    ['route','Mark the safe road with Mei','Mark an evacuation route with Mei',/marked route/],
    ['winch','Prepare the market winch with Mei','Ready the market winch with Mei',/prepared winch/],
  ]) for(const [ending,final] of [['a','Ring the flood bell'],['b','Break the bell and open the gate by hand']]){
    const campaign=key(),world='p10',load=async()=>(await open(campaign,world)).data;
    let data=await load();
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});assert.equal(r.status,200,message);return data=r.data;
    };
    await send(action);assert.equal(data.state.turn,0);assert.match(data.narration,/read its inscription/);
    for(let i=0;i<8&&data.state.clues.length<4;i++)await send(data.director.options[0]);
    assert.equal(data.state.clues.length,4);assert.equal(data.state.location,'Bone Market');
    assert.ok(data.director.options.includes(action));
    await send('Ask Mei about the flood plan');assert.match(data.narration,/Each takes one turn/);
    const before=structuredClone(data.state);
    for(const line of [action+'?',action+'; Ring the bell','Should I '+action.toLowerCase()+'?','What if I '+action.toLowerCase()+'?']){
      await send(line);assert.deepEqual(data.state,before,line);
    }
    await send('Go to Forest Path');const remote=structuredClone(data.state);
    await send(action);assert.match(data.narration,/Go to the Bone Market/);assert.deepEqual(data.state,remote);
    await send('Go to Bone Market');const returned=structuredClone(data.state);
    await send(ending==='a'?action:alias);
    assert.equal(data.state.pinePlan,plan);
    assert.equal(data.state.turn,returned.turn+1);
    assert.deepEqual(data.state.stats,returned.stats);
    assert.deepEqual(data.state.clues,returned.clues);
    assert.equal(data.state.ending,undefined);
    assert.ok(!data.director.options.includes(action));
    data=await load();
    const saved=structuredClone(data.state);
    await send('Why?');assert.match(data.narration,plan==='route'?/steps stay above/:/where to stand/);
    assert.deepEqual(data.state,saved);
    await send(action);assert.deepEqual(data.state,saved);
    await send(plan==='route'?'Prepare the market winch with Mei':'Mark the safe road with Mei');
    assert.deepEqual(data.state,saved);
    await send(final+'?');assert.deepEqual(data.state,saved);
    await send(final);assert.equal(data.state.ending?.id,ending);assert.match(data.narration,payoff);
    assert.match(data.narration,ending==='a'?/tether holds/:/Far downriver/);
    assert.equal((await load()).state.pinePlan,plan);
  }
});

test('revised preset briefing is read-only, limited to earned clues, and excludes finished/custom runs',async()=>{
  const {byPreset,buildCustomWorld,revisedPresetScene}=await import('../lib/custom.js');
  const {startAdventure,resolveAdventure,adventureOptions}=await import('../lib/adventure.js');
  const {interpret}=await import('../lib/intent.js');
  const world=byPreset.p10;
  const legacy={...buildCustomWorld({genre:'Supernatural',setting:'Hollow Pine Village',hero:'Kuro',companion:'Mei',goal:'bind the monster haunting the village'},{preset:true}),id:'p10'};
  const session=startAdventure(legacy);
  for(let earned=0;earned<=4;earned++){
    session.state.clues=Object.values(legacy.clues).slice(0,earned).map(c=>c.text);
    const before=structuredClone(session);
    const revision=revisedPresetScene(world,session.state);
    assert.ok(revision);
    assert.equal(revision.clues.length,earned);
    assert.ok(adventureOptions(world,session.state).includes('Review updated scene'));
    const result=resolveAdventure(world,session,interpret('Review updated scene'));
    assert.equal(result.resolved,false);
    assert.match(result.narration,/same saved progress/);
    for(const [i,clue] of Object.values(world.clues).entries()){
      if(i<earned)assert.ok(result.narration.includes(clue.text));
      else assert.ok(!result.narration.includes(clue.text));
    }
    const objective=resolveAdventure(world,session,interpret('What is my goal?'));
    assert.match(objective.narration,/Current story:/);
    const truth=resolveAdventure(world,session,interpret('What is the truth?'));
    if(earned===4)assert.match(truth.narration,/In the revised story:/);
    else assert.match(truth.narration,/not enough evidence/);
    assert.deepEqual(session,before);
  }
  session.state.ending={id:'a',title:'The Real Monster'};
  const completed=structuredClone(session);
  assert.equal(revisedPresetScene(world,session.state),null);
  assert.ok(!adventureOptions(world,session.state).includes('Review updated scene'));
  assert.equal(resolveAdventure(world,session,interpret('Review updated scene')).resolved,false);
  assert.deepEqual(session,completed);
  for(const preset of Object.values(byPreset)){
    const fresh=startAdventure(preset);
    assert.equal(revisedPresetScene(preset,fresh.state),null,preset.id);
    fresh.state.clues=Object.values(preset.clues).map(c=>c.text);
    assert.equal(revisedPresetScene(preset,fresh.state),null,preset.id);
  }
  assert.equal(revisedPresetScene({...legacy,id:'c-new'},startAdventure(legacy).state),null);
});

test('technique rejection questions report current eligibility, not invented past attempts, and cap rewards remain explicit',async()=>{
  const {resolveCultivation,cultivationProfile}=await import('../lib/cultivation.js');
  const {interpret}=await import('../lib/intent.js');
  const world={id:'h',setting:'Azure Sect — Testing Plaza'};
  const state={clues:['one','two','three'],location:world.setting,quests:[],
    progression:{level:12,realm:'Spirit Core — Stage 3'},
    stats:{hp:150,hpMax:150,qi:100,qiMax:100,energy:100,energyMax:100,xp:99}};
  const send=line=>resolveCultivation(world,state,interpret(line));
  const skill=()=>cultivationProfile(world,state).techniques.find(t=>t.name==='Stillstar Return');
  for(const [qi,energy,location,root,reason] of [
    [100,100,world.setting,undefined,/Qi is full/],
    [70,100,'Sect Archive',undefined,/Testing Plaza/],
    [70,0,world.setting,undefined,/Rest first/],
    [70,100,world.setting,'fire',/required affinity: Void/],
  ]){
    Object.assign(state.stats,{qi,energy});state.location=location;state.rootPath=root;
    const before=structuredClone(state);
    const reply=send("Why didn't Stillstar Return count?");
    assert.match(reply.narration,reason);
    assert.match(reply.narration,/current check.*Only completed uses count.*not which condition blocked a previous attempt/s);
    assert.equal(reply.resolved,false);assert.deepEqual(state,before);
    const blocked=send('Use Stillstar Return');assert.equal(blocked.resolved,false);
    assert.match(blocked.narration,/No (?:XP|time).*mastery gained/);assert.deepEqual(state,before);
  }
  Object.assign(state.stats,{qi:70,energy:100});state.rootPath=undefined;
  const before=structuredClone(state);
  assert.match(send("Why didn’t Stillstar Return count?").narration,/ready now.*not which condition blocked a previous attempt.*XP still contributes to Power/s);
  assert.deepEqual(state,before);
  const result=send('Use Stillstar Return');
  assert.match(result.narration,/gain 2 XP and recover 24 Qi.*Mastery: Learning \(1\/6\).*realm stays at the highest playable stage/s);
  assert.equal(state.stats.qi,94);assert.equal(state.stats.energy,94);
  assert.equal(state.stats.xp,101);assert.equal(skill().uses,1);
  assert.equal(state.progression.level,12);assert.equal(result.resolved,true);
  const reloaded=structuredClone(state);
  assert.equal(cultivationProfile(world,reloaded).techniques.find(t=>t.name==='Stillstar Return').uses,1);
  state.rootPath='fire';state.stats.qi=0;
  const fire=structuredClone(state);
  assert.match(send('Use Solar Meridian Crown').narration,/Use Still Breath to recover Qi/);
  assert.deepEqual(state,fire);
});

test('custom character directions are read-only and travel to the named person follows the actual scene',async()=>{
  const {buildCustomWorld,CUSTOM_GENRES,adventureNpcLocation}=await import('../lib/custom.js');
  for(const genre of CUSTOM_GENRES){
    const custom={genre,setting:'Copper Lantern '+genre,hero:'Aster',companion:'Iris'};
    const built=buildCustomWorld(custom),witness=built.npcs.inf;
    const identity={world:built.id,key:key(),custom};
    const load=async()=>(await post('/api/campaign',identity)).data;
    let data=await load();
    const send=async message=>{
      const r=await post('/api/story',{...identity,revision:data.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);return data=r.data;
    };
    let initial=structuredClone(data.state);
    assert.match((await send('Where is Iris?')).narration,/Iris is here with you/);
    assert.deepEqual(data.state,initial);
    assert.match((await send("Where's my companion?")).narration,/Iris is here with you/);
    assert.deepEqual(data.state,initial);
    assert.match((await send('Where is she?')).narration,/Who are you looking for/);
    assert.deepEqual(data.state,initial);
    const where=()=>built.locations[adventureNpcLocation(built,data.state,witness)].name;
    const firstPlace=where();
    assert.ok((await send('Where can I find '+witness.name+'?')).narration.includes(firstPlace));
    assert.deepEqual(data.state,initial);
    await send('Go to '+witness.name+'; Rest');
    assert.match(data.narration,/on its own/);assert.deepEqual(data.state,initial);
    await send('Go to '+witness.name);
    assert.equal(data.state.location,where());
    assert.equal(data.state.turn,1);assert.deepEqual(data.state.clues,[]);
    const at=structuredClone(data.state);
    assert.match((await send('Go to '+witness.name)).narration,/already here/);assert.deepEqual(data.state,at);
    await send('Tell '+witness.name+' my name is Aster');
    data=await load();
    const after=structuredClone(data.state);
    assert.ok((await send('Where are they?')).narration.includes(witness.name));
    assert.deepEqual(data.state,after);
    await send('Go back');
    assert.equal(data.state.location,built.locations[built.start].name);
    assert.equal(data.state.turn,2);
    assert.match((await send('Where is Iris?')).narration,/here with you/);
    assert.equal(data.state.turn,2);
    // A fresh guest remains completely independent.
    const outsider=(await post('/api/campaign',{...identity,key:key()})).data.state;
    assert.equal(outsider.turn,0);assert.equal(outsider.location,built.locations[built.start].name);assert.equal(outsider.characterMemory,undefined);
  }
  // A custom companion name may also be a witness alias; do not guess which person.
  const {startAdventure,resolveAdventure}=await import('../lib/adventure.js');
  const {interpret}=await import('../lib/intent.js');
  const w=buildCustomWorld({genre:'Fantasy',setting:'Copper Moon',hero:'Aster',companion:'Iris'});
  w.npcs.inf.aliases.push('iris');
  const s=startAdventure(w),before=structuredClone(s.state);
  for(const line of ['Where is Iris?','Go to Iris']){
    const response=resolveAdventure(w,s,interpret(line));
    assert.match(response.narration,/Who do you mean/);assert.deepEqual(s.state,before);
  }
  assert.match(resolveAdventure(w,s,interpret('Where is the '+w.npcs.inf.role+'?')).narration,/Old Library/);
  assert.deepEqual(s.state,before);
});

test('custom memory refuses shared aliases and keeps exact recipients and roles separate after reload',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const custom={genre:'Isekai',setting:'Silver Gate 3',hero:'Aster',companion:'Pera'};
  const w=buildCustomWorld(custom);assert.equal(w.npcs.inf.name,'Guildmaster Pera');
  const id={world:w.id,key:key(),custom};
  const load=async()=>(await post('/api/campaign',{...id,resumeOnly:true})).data;
  let data=(await post('/api/campaign',id)).data;
  const send=async message=>{
    const r=await post('/api/story',{...id,revision:data.revision,requestId:requestId(),message});
    assert.equal(r.status,200,message);return data=r.data;
  };
  await send('Go to Guild Hall');
  const before=structuredClone(data.state);
  for(const prompt of ['Tell Pera my name is Arin','Ask Pera what my name is','Tell Pera to forget my name','Talk to Pera']){
    await send(prompt);assert.match(data.narration,/Who do you mean.*Pera.*Guildmaster Pera/s);assert.deepEqual(data.state,before,prompt);
  }
  await send('Tell my companion my name is Arin');assert.match(data.narration,/Pera listens.*Arin/);
  await send('Tell Guildmaster Pera my name is Briar');assert.match(data.narration,/Guildmaster Pera listens.*Briar/);
  await send('Tell my companion my goal is to help Guildmaster Pera');assert.match(data.narration,/remember your goal: help Guildmaster Pera/);
  data=await load();
  const facts=data.state.characterMemory.facts;
  assert.deepEqual(facts['actor:Pera'],{name:'Arin',goal:'help Guildmaster Pera'});
  assert.deepEqual(facts['actor:Guildmaster Pera'],{name:'Briar'});
  await send('Ask my companion what my name is');assert.match(data.narration,/name is Arin/);
  await send('Ask the guild contact what my name is');assert.match(data.narration,/name is Briar/);
  const focus=structuredClone(data.state);
  await send('Ask Pera what my name is');assert.match(data.narration,/Who do you mean/);assert.deepEqual(data.state,focus);
  await send('Ask them what my name is');assert.match(data.narration,/name is Briar/);
  await send('Tell my companion to forget my name');assert.match(data.narration,/removed your name from Pera’s/);
  data=await load();assert.equal(data.state.characterMemory.facts['actor:Pera'].name,undefined);
  assert.equal(data.state.characterMemory.facts['actor:Pera'].goal,'help Guildmaster Pera');
  assert.equal(data.state.characterMemory.facts['actor:Guildmaster Pera'].name,'Briar');
  assert.equal(data.state.turn,before.turn);
  const other=(await post('/api/campaign',{...id,key:key()})).data;
  assert.equal(other.state.characterMemory,undefined);
  // Legacy exact-name collisions share a name-based key. Preserve it and refuse to read or write ambiguously.
  const {startAdventure}=await import('../lib/adventure.js');
  const {rememberOrRecall}=await import('../lib/character-memory.js');
  const {interpret}=await import('../lib/intent.js');
  w.npcs.ally.name=w.npcs.inf.name;
  const session=startAdventure(w);session.state.location='l2';
  session.state.characterMemory={facts:{'actor:Guildmaster Pera':{name:'Legacy'}}};
  const old=structuredClone(session.state);
  for(const prompt of ['Tell my companion my name is Arin','Ask my companion what my name is','Tell my companion to forget my name']){
    const reply=rememberOrRecall(w,session.state,interpret(prompt));
    assert.match(reply.narration,/share the name/);assert.deepEqual(session.state,old);
  }
});

test('distinct custom aims are not silently achieved by a fixed chapter ending',async()=>{
  const {buildCustomWorld,CUSTOM_GENRES}=await import('../lib/custom.js');
  for(const genre of CUSTOM_GENRES){
    const custom={genre,setting:'Amber Gate '+genre,hero:'Ren',companion:'Iris',goal:'become an immortal'};
    const w=buildCustomWorld(custom);
    assert.equal(w.personalGoal,custom.goal);assert.notEqual(w.chapterGoal,custom.goal);
    assert.ok(w.premise.includes(custom.goal));
    for(const clue of Object.values(w.clues))assert.ok(!clue.text.includes(custom.goal));
    assert.ok(!w.truth.reveal.includes(custom.goal));
    const preview=(await post('/api/adventures',custom)).data;
    assert.equal(preview.id,w.id);
    for(const [i,route] of ['a','b'].entries()){
      const id={world:w.id,key:key(),custom};
      const load=async()=>(await post('/api/campaign',id)).data;
      let data=await load();
      const send=async message=>{
        const r=await post('/api/story',{...id,revision:data.revision,requestId:requestId(),message});
        assert.equal(r.status,200,message);return data=r.data;
      };
      assert.equal(data.director.goalProgress.personal,custom.goal);
      assert.equal(data.director.goalProgress.found,0);
      const before=structuredClone(data.state);
      await send('What is my goal?');
      assert.match(data.narration,/Chapter objective.*0\/4 clues.*Personal aim.*become an immortal.*not tracked/s);
      assert.deepEqual(data.state,before);
      await send('What is the truth?');assert.match(data.narration,/not enough evidence/);
      for(let n=0;n<10&&data.state.clues.length<4;n++)await send(data.director.options[0]);
      assert.equal(data.state.clues.length,4);
      assert.equal(data.director.goalProgress.status,'Evidence collected — choose an ending');
      const solved=structuredClone(data.state);
      await send('Did I achieve my goal?');assert.match(data.narration,/4\/4 clues.*become an immortal.*not tracked/s);
      assert.deepEqual(data.state,solved);
      await send('What is the truth?');assert.ok(!data.narration.includes(custom.goal));assert.deepEqual(data.state,solved);
      await send(data.director.options[i]);
      assert.equal(data.state.ending.id,route);
      assert.match(data.narration,/Chapter complete.*personal aim: become an immortal.*not tracked/s);
      assert.equal(data.director.goalProgress.status,'Chapter completed');
      const ending=structuredClone(data.state);
      data=await load();
      await send('What did I achieve?');assert.ok(data.narration.includes(ending.ending.title));
      assert.match(data.narration,/Chapter completed.*Personal aim.*not tracked/s);
      assert.deepEqual(data.state,ending);
    }
  }
  const tower={genre:'Action',setting:'Amber Gate',hero:'Ren',goal:'climb the tower and reach the top floor'};
  const towerWorld=buildCustomWorld(tower);
  assert.equal(towerWorld.personalGoal,tower.goal);
  assert.match(towerWorld.chapterGoal,/prove your true rank/);
  const generated={genre:'Fantasy',setting:'Amber Gate',hero:'Ren',goal:''};
  const defaultWorld=buildCustomWorld(generated);
  assert.equal(defaultWorld.personalGoal,undefined);
  assert.equal((await post('/api/campaign',{world:defaultWorld.id,custom:generated,key:key()})).data.director.goalProgress,undefined);
  assert.equal((await open(key(),'p11')).data.director.goalProgress,undefined);
});

test('generated Fantasy has an optional witness statement that changes each ending without replacing the evidence',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const custom={genre:'Fantasy',setting:'The Jade Market',hero:'Ren',companion:'Iris',goal:'become an immortal'};
  const w=buildCustomWorld(custom),witness=w.npcs.inf.name;
  for(const [plan,command,item] of [
    ['signed','Record a signed witness statement','Signed witness statement'],
    ['anonymous','Keep the witness anonymous','Unsigned witness statement'],
  ])for(const [i,ending] of ['a','b'].entries()){
    const id={world:w.id,key:key(),custom};
    const load=async()=>(await post('/api/campaign',id)).data;
    let data=await load();
    const send=async message=>{
      const r=await post('/api/story',{...id,revision:data.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);return data=r.data;
    };
    const entry=structuredClone(data.state);await send(command);
    assert.match(data.narration,/missing pages first/);assert.deepEqual(data.state,entry);
    for(let j=0;j<10&&data.state.clues.length<3;j++)await send(data.director.options[0]);
    assert.equal(data.state.clues.length,3);
    assert.ok(data.director.options.includes(command));
    await send('Ask '+witness+' about testimony');assert.match(data.narration,/taking the money.*one turn/s);
    const before=structuredClone(data.state);
    for(const probe of [command+'?',command+'; Rest','What if I '+command.toLowerCase(),'Don’t '+command.toLowerCase()]){
      await send(probe);assert.deepEqual(data.state,before,probe);
    }
    await send('Go to Watchtower');
    const away=structuredClone(data.state);
    await send(command);assert.match(data.narration,/Old Library/);assert.deepEqual(data.state,away);
    await send('Go to '+witness);
    const present=structuredClone(data.state);
    await send(plan==='signed'?'Ask '+witness+' to sign a statement':command);
    assert.equal(data.state.fantasyWitnessPlan,plan);
    assert.equal(data.state.turn,present.turn+1);assert.deepEqual(data.state.clues,present.clues);
    assert.deepEqual(data.state.stats,present.stats);
    assert.deepEqual(data.state.inventory,[...present.inventory,{name:item,qty:1}]);
    data=await load();const selected=structuredClone(data.state);
    await send('Why?');assert.match(data.narration,plan==='signed'?/answer for that too/:/suspect me/);
    assert.deepEqual(data.state,selected);
    await send(plan==='signed'?'Keep the witness anonymous':'Record a signed witness statement');
    assert.match(data.narration,/second statement/);assert.deepEqual(data.state,selected);
    assert.ok(!data.director.options.includes(command));
    for(let j=0;j<6&&data.state.clues.length<4;j++)await send(data.director.options[0]);
    assert.equal(data.state.clues.length,4);
    await send(data.director.options[i]);assert.equal(data.state.ending.id,ending);
    assert.match(data.narration,plan==='signed'?(ending==='a'?/signed witness statement is read/:/attach the signed witness statement/):
      (ending==='a'?/do not identify the witness/:/without naming its author/));
    const endState=structuredClone(data.state);
    data=await load();
    await send('Show my testimony plan');assert.match(data.narration,/chapter has ended/);assert.deepEqual(data.state,endState);
  }
  const preset=await open(key(),'p11');assert.ok(!preset.data.director.options.includes('Keep the witness anonymous'));
});

test('root identity questions and change requests report actual grade without starting a diagnostic or changing the root',async()=>{
  for(const [world,element,grade,kind] of [['h-fire','Fire','High','Single element'],['h-dual','Fire and Water','Normal','Mixed'],['h-wood','Wood','Normal','Single element'],['h-earth','Earth','Normal','Single element'],['h-metal','Metal','Normal','Single element'],['h','Void','Ancient','Mutated']]){
    const campaign=key();let data=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);return data=r.data;
    };
    for(let stage=0;stage<4;stage++){
      if(stage===1)await send('Inspect the pillar');
      if(stage===2)await send('Inspect the prism');
      if(stage===3){await send('Go to Sect Archive');await send('Read folio seven');}
      const confirmed=world!=='h'||stage===3;
      const saved=structuredClone(data.state);
      const prompts=['What root do I have?','What grade is my spiritual root?','What type of spirit root do I have?',
        'Check my root grade','What is my root affinity?','Can I change my spirit root?',
        'How rare is my spirit root?','Is my spirit root lightning?'];
      if(stage<3)prompts.push('Ask Lin what my spirit root is','Ask Lin what grade my spirit root is');
      else prompts.push('Ask Wen what my spirit root is','Ask Wen what grade my spirit root is');
      for(const prompt of prompts){
        await send(prompt);
        if(confirmed)assert.match(data.narration,new RegExp(element+' · '+grade+' Grade'),world+': '+prompt);
        else {
          assert.match(data.narration,/Spirit root not confirmed.*not been measured/s,prompt);
          assert.doesNotMatch(data.narration,/Void|Ancient Grade|Hollow Star root/,prompt);
        }
        if(prompt.includes('change'))assert.match(data.narration,/fixed for this playthrough.*separate root path/s);
        assert.deepEqual(data.state,saved,world+': '+prompt);
      }
      if(stage===3){
        await send('Ask Lin what grade my spirit root is');
        assert.match(data.narration,/Lin is at the Testing Plaza/);
        assert.deepEqual(data.state,saved);
      }
      data=(await open(campaign,world)).data;
      assert.deepEqual(data.state,saved);
      assert.equal(data.state.spiritRoot.confirmed,confirmed);
    }
  }
});

test('named technique follow-ups use the immediately preceding technique and current eligibility after reload',async()=>{
  const campaign=key(),world='h-fire';let data=(await open(campaign,world)).data;
  const send=async message=>{
    const r=await story(campaign,data.revision,message,{world});
    assert.equal(r.status,200,message);return data=r.data;
  };
  const before=structuredClone(data.state);
  await send('What is Ember Thread?');
  data=(await open(campaign,world)).data;
  await send('How much Qi does it cost?');
  assert.match(data.narration,/Ember Thread.*12 Qi.*2 energy/s);
  assert.deepEqual(data.state,before);
  await send('How do I unlock it?');
  assert.match(data.narration,/Ember Thread.*already unlocked/s);
  assert.deepEqual(data.state,before);
  await send('What is Solar Meridian Crown?');
  await send('Why can’t I use it?');
  assert.match(data.narration,/Solar Meridian Crown.*Spirit Core — Stage 1/s);
  assert.deepEqual(data.state,before);
  await send('What is Stillwater Veil?');
  await send('Can I use it?');
  assert.match(data.narration,/Stillwater Veil.*Water.*isn’t available/s);
  assert.deepEqual(data.state,before);
  await send('What is Ember Thread?');
  await send('Compare Ember Thread and Still Breath');
  await send('How much does it cost?');
  assert.match(data.narration,/Which technique do you mean:.*Still Breath.*Ember Thread/);
  await send('What is Ember Thread?');
  await send('Inspect the pillar');await send('Inspect the prism');
  await send('Go to Sect Archive');
  const away=structuredClone(data.state);
  await send('How much Qi does it cost?');
  assert.doesNotMatch(data.narration,/^\*\*Ember Thread\*\*/);
  await send('What is Ember Thread?');
  await send('Why can’t I use it?');
  assert.match(data.narration,/Ember Thread.*Testing Plaza/s);
  assert.deepEqual(data.state,away);
  await send('Ask Lin how much Qi it costs');
  assert.match(data.narration,/Lin is at the Testing Plaza/);
  assert.deepEqual(data.state,away);
  await send('Go to Testing Plaza');
  for(let i=0;i<3;i++)await send('Use Ember Thread');
  const practiced=structuredClone(data.state);
  assert.equal(practiced.techniqueMastery['Ember Thread'],3);
  data=(await open(campaign,world)).data;
  await send('How much Qi does it cost?');
  assert.match(data.narration,/Ember Thread.*12 Qi, 1 energy.*Practiced/s);
  await send('How do I master it?');
  assert.match(data.narration,/3\/6 successful uses/);
  assert.deepEqual(data.state,practiced);
  await send('Ask Jae how much Qi it costs');
  assert.doesNotMatch(data.narration,/^\*\*Ember Thread\*\*/);
});

test('natural witness interviews uncover only the current earned lead and recall it without repeating the reward',async()=>{
  const {buildCustomWorld,CUSTOM_GENRES}=await import('../lib/custom.js');
  for(const [index,genre] of CUSTOM_GENRES.entries()){
    const custom={genre,setting:'Silver Orchard',hero:'Mina',companion:'Tess'};
    const world=buildCustomWorld(custom),witness=world.npcs.inf;
    const id={world:world.id,key:key(),custom};
    const load=async()=>(await post('/api/campaign',id)).data;
    let data=await load();
    const send=async message=>{const r=await story(id.key,data.revision,message,{world:world.id,custom});assert.equal(r.status,200,message);return data=r.data;};
    await send('Ask '+witness.name+' what they know');
    assert.equal(data.state.clues.length,0,genre);
    for(let i=0;i<8&&data.state.clues.length<2;i++)await send(data.director.options[0]);
    assert.equal(data.state.clues.length,2,genre);
    const other=Object.keys(world.locations).find(x=>x!==world.clues.x3.at);
    await send('Go to '+world.locations[other].name);
    const away=structuredClone(data.state);
    await send('Ask '+witness.name+' what happened');
    assert.match(data.narration,/is at/);assert.deepEqual(data.state,away);
    await send('Go to '+world.locations[world.clues.x3.at].name);
    await send('Greet Tess');
    const here=structuredClone(data.state);
    for(const prompt of ['What did you see?','Ask Tess what '+witness.name+' knows','Tell '+witness.name+' what happened','Ask '+witness.name+' why']) {
      await send(prompt);assert.equal(data.state.turn,here.turn,genre+': '+prompt);assert.deepEqual(data.state.clues,here.clues);
    }
    await send('Greet '+witness.name);
    data=await load();const before=structuredClone(data.state);
    const prompt=['Ask '+witness.name+' what they know','What did you see?','Ask '+witness.name+' what happened','Ask them what they heard'][index%4];
    await send(prompt);
    assert.equal(data.state.clues.length,3,genre+': '+prompt);
    assert.equal(data.state.turn,before.turn+1);
    assert.equal(data.state.stats.xp,before.stats.xp+world.clues.x3.xp);
    assert.equal(data.state.clues[2],world.clues.x3.text);
    data=await load();const saved=structuredClone(data.state);
    await send('What do you know?');
    assert.ok(data.narration.includes(saved.clues[2]),genre);
    assert.deepEqual(data.state,saved);
    await send('Ask '+witness.name+' what happened');
    assert.ok(data.narration.includes(saved.clues[2]),genre);
    assert.deepEqual(data.state,saved);
  }
});

test('generated Sci-Fi offers distinct evidence preparations with four ending payoffs',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const custom={genre:'Sci-Fi',setting:'Silver Meridian Station',hero:'Ren',companion:'Tess',goal:'map distant stars'};
  const world=buildCustomWorld(custom);
  for(const [plan,command,item] of [['verified','Verify the log timeline','Verified log timeline'],['observer','Brief a neutral crew observer','Crew observer note']])
    for(const [i,ending] of ['a','b'].entries()){
      const id={world:world.id,key:key(),custom};
      const load=async()=>(await post('/api/campaign',id)).data;
      let data=await load();
      const send=async message=>{const r=await story(id.key,data.revision,message,{world:id.world,custom});assert.equal(r.status,200,message);return data=r.data;};
      const start=structuredClone(data.state);
      await send(command);assert.match(data.narration,/Find the sealed case first/);assert.deepEqual(data.state,start);
      await send('Invite the airlock witness to speak');assert.match(data.narration,/Find the sealed case first/);assert.deepEqual(data.state,start);
      for(let j=0;j<10&&data.state.clues.length<4;j++)await send(data.director.options[0]);
      assert.equal(data.state.clues.length,4);
      assert.ok(data.director.options.includes(command));
      assert.match(data.narration,/Either preparation takes one turn.*straight to the final choice/);
      await send('Ask Tess about the evidence plan');assert.match(data.narration,/someone in who owes us nothing/);
      const before=structuredClone(data.state);
      for(const probe of [command+'?',command+'; Rest','What if I '+command.toLowerCase(),'Don’t '+command.toLowerCase()]){
        await send(probe);assert.deepEqual(data.state,before,probe);
      }
      await send('Go to Command Deck');
      const away=structuredClone(data.state);
      await send(command);assert.match(data.narration,/Airlock Gallery/);assert.deepEqual(data.state,away);
      await send('Go to Airlock Gallery');
      const here=structuredClone(data.state);
      await send(command);assert.equal(data.state.scifiEvidencePlan,plan);
      assert.equal(data.state.turn,here.turn+1);assert.deepEqual(data.state.stats,here.stats);
      assert.deepEqual(data.state.clues,here.clues);assert.deepEqual(data.state.inventory,[...here.inventory,{name:item,qty:1}]);
      assert.ok(!data.state.ending);
      data=await load();const recorded=structuredClone(data.state);
      await send('Why?');assert.match(data.narration,plan==='verified'?/check our sequence/:/here to agree/);assert.deepEqual(data.state,recorded);
      await send(plan==='verified'?'Brief a neutral crew observer':'Verify the log timeline');
      assert.match(data.narration,/No second preparation/);assert.deepEqual(data.state,recorded);
      const privatePlan=plan==='observer', witnessCommand=privatePlan?'Keep the airlock witness out of the presentation':'Invite the airlock witness to speak';
      await send(witnessCommand);assert.match(data.narration,/Engineering Bay/);assert.deepEqual(data.state,recorded);
      await send('Go to Engineering Bay');
      assert.ok(data.director.options.includes(witnessCommand));
      const initial=structuredClone(data.state);
      for(const probe of [witnessCommand+'?',witnessCommand+'; Rest','Do not '+witnessCommand.toLowerCase()]){
        await send(probe);assert.deepEqual(data.state,initial,probe);
      }
      await send(witnessCommand);
      assert.equal(data.state.scifiWitnessPlan,privatePlan?'private':'public');assert.equal(data.state.turn,initial.turn+1);
      for(const k of ['stats','clues','scifiEvidencePlan','quests','ending'])assert.deepEqual(data.state[k],initial[k]);
      assert.deepEqual(data.state.inventory,[...initial.inventory,{name:privatePlan?'Witness privacy agreement':'Witness presentation consent',qty:1}]);
      data=await load();const prep=structuredClone(data.state);
      await send('Why?');assert.match(data.narration,privatePlan?/original statement is already on record/:/did not inspect what was inside/);assert.deepEqual(data.state,prep);
      await send(witnessCommand);assert.match(data.narration,/already agreed/);assert.deepEqual(data.state,prep);
      await send('Review the witness plan');assert.match(data.narration,privatePlan?/original named statement remains/:/No public statement has happened yet/);assert.deepEqual(data.state,prep);
      await send(data.director.options[i]);assert.equal(data.state.ending.id,ending);
      assert.match(data.narration,plan==='verified'?(ending==='a'?/compare the original reading/:/broadcast includes the verified timeline/):
        (ending==='a'?/observer asks both sides/:/observer reads the unanswered questions/));
      assert.match(data.narration,privatePlan?/without reading the witness’s name or statement aloud/:ending==='a'?/chooses to speak on the Command Deck/:/chooses to speak on the open channel/);
      const final=structuredClone(data.state);
      data=await load();await send('Show my evidence plan');assert.match(data.narration,/chapter has ended/);
      assert.deepEqual(data.state,final);
      await send('Review the witness plan');assert.deepEqual(data.state,final);
      assert.match(data.narration,privatePlan?/without reading the witness’s name/:/chose to speak/);
    }
  assert.ok(!(await open(key(),'p12')).data.director.options.includes('Verify the log timeline'));
});

test('root practice advice answers ordinary phrasing using the actual unlocked element skills and current blockers', async()=>{
  for(const [world,label,skill,next] of [
    ['h-fire','Fire · High Grade','Ember Thread','Sunforge Array'],
    ['h-dual','Fire and Water · Normal Grade','Ember Thread','Steam Spiral'],
    ['h-wood','Wood · Normal Grade','Vital Bloom','Jade Lattice'],
    ['h-earth','Earth · Normal Grade','Stonepress Form','Faultline Lattice'],
    ['h-metal','Metal · Normal Grade','Silver Thread','True Tone Lattice'],
    ['h','Void · Ancient Grade','Hollow Draw','Hollow Draw']
  ]){
    const campaign=key();let data=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);return data=r.data;
    };
    let before=structuredClone(data.state);
    if(world==='h'){
      await send('What can I do with my root?');
      assert.match(data.narration,/not confirmed yet/);assert.doesNotMatch(data.narration,/Void|Hollow Draw|Ancient/);
      assert.deepEqual(data.state,before);
      for(const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven'])await send(line);
      before=structuredClone(data.state);
      await send('Ask Wen how should I train my root?');
      assert.match(data.narration,/Wen.*Void · Ancient Grade/s);
      assert.deepEqual(data.state,before);
      await send('Go to Testing Plaza');
    }
    before=structuredClone(data.state);
    for(const line of ['What can I do with my root?','How do I use my sprit root?','What powers does my spirit root give me?',
      'Ask Lin how should I train my root?','What skills can I learn with my root?']){
      await send(line);
      assert.match(data.narration,new RegExp(label),line);
      assert.match(data.narration,new RegExp(skill),line);
      assert.match(data.narration,new RegExp(next),line);
      assert.match(data.narration,/No action taken/);
      assert.deepEqual(data.state,before,line);
    }
    if(world==='h-wood')assert.match(data.narration,/HP is full already/);
    if(world==='h-dual')assert.match(data.narration,/Stillwater Veil/);
    if(world==='h')assert.match(data.narration,/Hollow Draw.*Body Tempering — Stage 2/s);
    if(world==='h-fire'){
      await send('Use Ember Thread');before=structuredClone(data.state);
      await send('What can I do with my root?');
      assert.match(data.narration,/Ember Thread.*12 Qi, 2 energy/);
      assert.deepEqual(data.state,before);
    }
    for(const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive']){
      if(world!=='h')await send(line);
    }
    if(world!=='h'){
      before=structuredClone(data.state);
      await send('Ask Lin how should I train my root?');assert.match(data.narration,/Lin is at the Testing Plaza/);
      await send('What can I do with my root?');
      if(world!=='h-wood')assert.match(data.narration,/Practice this at the Testing Plaza/);
      assert.deepEqual(data.state,before);
    }
    data=(await open(campaign,world)).data;
    before=structuredClone(data.state);
    await send('How should I train my root?');assert.match(data.narration,new RegExp(label));assert.deepEqual(data.state,before);
  }
});

test('root practice advice follows mastery, energy, trial readiness and the realm cap',async()=>{
  const {resolveCultivation}=await import('../lib/cultivation.js');
  const setting='Azure Sect — Testing Plaza',world={id:'h',setting},state={rootPath:'fire',location:setting,
    progression:{level:3,realm:'Body Tempering — Stage 3'},clues:['pillar','prism'],quests:[],
    stats:{hp:100,hpMax:100,qi:100,qiMax:100,energy:3,xp:9},techniqueMastery:{'Ember Thread':3}};
  const ask=()=>{
    const before=structuredClone(state);
    const reply=resolveCultivation(world,state,{text:'what can i do with my root?',type:'advice'});
    assert.equal(reply.resolved,false);assert.deepEqual(state,before);return reply.narration;
  };
  const prepared=ask();
  assert.match(prepared,/Ember Thread.*12 Qi, 1 energy/);
  assert.match(prepared,/No more cultivation needed.*Rest to reach 4 energy for the trial/);
  assert.doesNotMatch(prepared,/Cultivate for up to/);
  state.stats.energy=4;assert.match(ask(),/No more cultivation needed.*ready for the Prism Trial/);
  state.stats.qi=1;state.stats.energy=0;
  assert.match(ask(),/Rest first: you have 0 energy/);
  state.progression={level:12,realm:'Spirit Core — Stage 3'};
  const cap=ask();assert.match(cap,/Solar Meridian Crown.*32 Qi, 6 energy/);
  assert.match(cap,/all techniques.*highest playable stage/s);
  assert.doesNotMatch(cap,/Next root technique|Cultivate for up to/);
});

test('generated Mystery gives a frightened witness a choice of shelter or check-in, including real location and ending consequences',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const custom={genre:'Mystery',setting:'Foglight Borough',hero:'Ren',companion:'Tess',goal:'find my missing brother'};
  const world=buildCustomWorld(custom),witness=world.npcs.inf.name;
  for(const [plan,command] of [['escort','Escort the witness to the Records Office'],['check-in','Arrange a witness check-in']])
    for(const [i,ending] of ['a','b'].entries()){
      const id={world:world.id,key:key(),custom};
      const load=async()=>(await post('/api/campaign',id)).data;
      let data=await load();
      const send=async message=>{const r=await story(id.key,data.revision,message,{world:id.world,custom});assert.equal(r.status,200,message);return data=r.data;};
      const start=structuredClone(data.state);
      await send(command);assert.match(data.narration,/Hear the witness’s account first/);assert.deepEqual(data.state,start);
      for(let j=0;j<10&&data.state.clues.length<3;j++)await send(data.director.options[0]);
      assert.equal(data.state.clues.length,3);
      assert.match(data.narration,/one turn.*optional/s);
      assert.ok(data.director.options.includes(command));
      await send('Ask '+witness+' about their safety');
      assert.match(data.narration,/I want to choose where I wait/);
      const before=structuredClone(data.state);
      for(const probe of [command+'?',command+'; Rest','What if I '+command.toLowerCase(),'Don’t '+command.toLowerCase()]){
        await send(probe);assert.deepEqual(data.state,before,probe);
      }
      await send('Go to Records Office');
      const away=structuredClone(data.state);
      await send(command);assert.match(data.narration,/Back-Alley Bar/);assert.deepEqual(data.state,away);
      await send('Go to '+witness);
      const here=structuredClone(data.state);
      await send(command);assert.equal(data.state.mysteryWitnessPlan,plan);
      assert.equal(data.state.turn,here.turn+1);assert.deepEqual(data.state.stats,here.stats);
      assert.deepEqual(data.state.clues,here.clues);assert.deepEqual(data.state.inventory,here.inventory);
      assert.equal(data.state.location,plan==='escort'?'Records Office':'Back-Alley Bar');
      data=await load();const selected=structuredClone(data.state);
      await send('Why?');assert.match(data.narration,plan==='escort'?/not shut up alone/:/I know who comes through/);assert.deepEqual(data.state,selected);
      await send(plan==='escort'?'Arrange a witness check-in':'Escort the witness to the Records Office');
      assert.match(data.narration,/already agreed/);assert.deepEqual(data.state,selected);
      if(plan==='escort' && ending==='a'){
        await send('Where was I before this?');assert.match(data.narration,/Back-Alley Bar/);
      }
      await send('Ask '+witness+' what they know');assert.ok(data.narration.includes(selected.clues[2]));
      data=await load();
      await send('Why?');assert.match(data.narration,/People stopped coming in/);
      assert.equal(data.state.turn,selected.turn);assert.deepEqual(data.state.clues,selected.clues);
      await send('Ask '+witness+' about their safety');assert.match(data.narration,plan==='escort'?/wait here/:/staying here/);
      await send('Go to the scene');
      const absent=structuredClone(data.state);
      await send('Where is '+witness+'?');assert.match(data.narration,plan==='escort'?/Records Office/:/Back-Alley Bar/);assert.deepEqual(data.state,absent);
      await send('Tell '+witness+' my name is Ash');assert.match(data.narration,/isn’t here/);assert.deepEqual(data.state,absent);
      await send('Go to '+witness);
      assert.equal(data.state.location,plan==='escort'?'Records Office':'Back-Alley Bar');
      await send('Tell '+witness+' my name is Ren');await send('Ask '+witness+' what my name is');assert.match(data.narration,/Ren/);
      if(plan==='check-in')await send('Go to Records Office');
      await send('Examine the locked drawer in the Records Office');assert.equal(data.state.clues.length,4);
      await send(data.director.options[i]);assert.equal(data.state.ending.id,ending);
      assert.match(data.narration,plan==='escort'?(ending==='a'?/office clerk stays with/:/reporter visits the staffed office/):
        (ending==='a'?/returns to the bar for the agreed check-in/:/check-in takes place before the paper goes out/));
      data=await load();const final=structuredClone(data.state);
      await send('Show my witness plan');assert.match(data.narration,/chapter has ended/);assert.deepEqual(data.state,final);
    }
  const pk=key();let preset=(await open(pk,'p13')).data;for(let j=0;j<10&&preset.state.clues.length<3;j++)preset=(await story(pk,preset.revision,preset.director.options[0],{world:'p13'})).data;assert.equal(preset.state.clues.length,3);assert.ok(!preset.director.options.includes('Arrange a witness check-in'));
});

test('Chapter III root tracing uses actual unlocked affinity and mastery costs for an alternate seal record',async()=>{
  for(const [world,skill,detail] of [['h-fire','Ember Thread',/warmth follows the rim/],['h-dual','Steam Spiral',/mist settles around the rim/],
      ['h-wood','Jade Lattice',/paper fibers rise/],['h-earth','Faultline Lattice',/shallow depression/],['h-metal','True Tone Lattice',/resonance changes/],['h','Star Compression',/dark point passes across the wax/]])for(const ending of ['public','private']){
    const campaign=key();let data=(await open(campaign,world)).data;
    const send=async message=>{const r=await story(campaign,data.revision,message,{world});assert.equal(r.status,200,message);return data=r.data;};
    const opening=['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza',
      'Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan'];
    for(const line of opening)await send(line);
    for(let i=0;i<30&&!(data.state.progression.level===3&&data.state.stats.qi===100);i++)
      await send(data.state.stats.energy<5?'Rest':'Train to the next stage');
    if(data.state.stats.energy<4)await send('Rest');
    await send('Take the Prism Trial independently');assert.equal(data.state.progression.level,4);
    await send('Rest');for(let i=0;i<3;i++)await send('Use Still Breath');
    if(world==='h-fire'){
      await send('Use Still Breath');
      for(let i=0;i<3;i++)await send('Use Ember Thread');
      assert.equal(data.state.techniqueMastery['Ember Thread'],3);
      for(let i=0;i<3;i++)await send('Use Still Breath');
    }
    for(const line of ['Read the letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order',
      'Go to Testing Plaza','Give Lin the evidence for a private inquiry','Continue to Chapter III'])await send(line);
    assert.equal(data.state.location,'Seal Room');
    const command='Trace the second seal with Qi';
    assert.ok(data.director.options.includes(command));
    const before=structuredClone(data.state),t=before.cultivation.techniques.find(t=>t.name===skill);
    if(world==='h-fire')assert.equal(t.energy,1);
    for(const probe of ['Can I trace the second seal with Qi?',command+'?',command+'; Rest','What if I '+command.toLowerCase(),'Do not '+command.toLowerCase()]){
      await send(probe);assert.equal(data.state.turn,before.turn);assert.equal(data.state.chapterThree.record,null);
      assert.deepEqual(data.state.stats,before.stats);
    }
    await send('Go to Testing Plaza');
    const away=structuredClone(data.state);
    await send(command);assert.match(data.narration,/Seal Room/);assert.deepEqual(data.state,away);
    await send('Go to Seal Room');
    const here=structuredClone(data.state);
    await send(command);
    assert.match(data.narration,detail);assert.match(data.state.chapterThree.record,/second seal matches/);
    assert.equal(data.state.chapterThree.traceTechnique,skill);
    assert.equal(data.state.stats.qi,here.stats.qi-t.qi);assert.equal(data.state.stats.energy,here.stats.energy-t.energy);
    assert.equal(data.state.stats.xp,here.stats.xp+1);
    assert.equal(data.state.turn,here.turn+1);
    assert.equal(data.state.techniqueMastery[skill],Math.min(6,t.uses+1));
    assert.deepEqual(data.state.inventory,[...here.inventory,{name:'Qi-traced seal impression',qty:1}]);
    assert.equal(data.state.trainingShield,here.trainingShield);
    assert.equal(data.state.stats.hp,here.stats.hp);
    data=(await open(campaign,world)).data;
    const selected=structuredClone(data.state);
    await send('Review the gate record');assert.match(data.narration,new RegExp(skill));assert.deepEqual(data.state,selected);
    await send(command);assert.match(data.narration,/already/);assert.deepEqual(data.state,selected);
    await send('Check Lin’s second seal');assert.deepEqual(data.state,selected);
    await send('Go to the South Gate');
    await send(ending==='private'?'Seal the shared record':'Post the shared record');
    assert.equal(data.state.chapterThree.ending.id,ending);
    assert.match(data.narration,/Qi-traced seal impression/);
    assert.equal(data.state.chapterThree.traceTechnique,skill);
    data=(await open(campaign,world)).data;const finished=structuredClone(data.state);
    await send(command);assert.deepEqual(data.state,finished);
  }
});

test('Chapter III root tracing refuses unconfirmed roots, insufficient resources and already-recorded manual evidence',async()=>{
  const {resolveChapterThree,chapterThreeSuggestions}=await import('../lib/chapter-three.js');
  const world={id:'h',setting:'Azure Sect — Testing Plaza'};
  const state={rootPath:'fire',location:'Seal Room',chapterTwo:{ending:{id:'inquiry'}},
    chapterThree:{path:'inquiry',record:null,ending:null},clues:['pillar','prism','folio'],
    progression:{level:3,realm:'Body Tempering — Stage 3'},
    stats:{hp:100,hpMax:100,qi:10,qiMax:100,energy:1,xp:9},
    techniqueMastery:{'Ember Thread':3},inventory:[],npcKnowledge:{},
    quests:[{title:'The Names We Keep',status:'active',description:'Check the seal'}]};
  const command='Trace the second seal with Qi';
  const ask=()=>{
    const before=structuredClone(state);
    const result=resolveChapterThree(world,state,{text:command.toLowerCase(),type:'action'});
    assert.equal(result.resolved,false);assert.deepEqual(state,before);assert.ok(!chapterThreeSuggestions(world,state).includes(command));
    return result.narration;
  };
  assert.match(ask(),/opens after the Prism Trial/);
  state.progression={level:4,realm:'Qi Condensation — Stage 1'};
  delete state.rootPath;state.clues=['pillar'];
  assert.match(ask(),/root is confirmed/);
  state.rootPath='fire';state.clues=['pillar','prism','folio'];
  assert.match(ask(),/12 Qi and 1 energy/);
  state.stats.qi=20;state.stats.energy=0;assert.match(ask(),/1 energy/);
  state.stats.energy=3;state.stats.hp=0;assert.match(ask(),/Rest to recover HP/);
  state.stats.hp=100;assert.ok(chapterThreeSuggestions(world,state).includes(command));
  const manual=resolveChapterThree(world,state,{text:'check lin\'s second seal',type:'action'});
  assert.equal(manual.resolved,true);
  assert.equal(state.chapterThree.traceTechnique,undefined);
  assert.deepEqual(state.inventory,[]);
  assert.match(ask(),/already collected/);
});

test('Chapter III cultivation explanations and memory agree about the present route contact without moving or training',async()=>{
  const setup=['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza',
    'Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan',
    'Read the letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order'];
  const routes=[
    ['inquiry','Go to Testing Plaza','Give Lin the evidence for a private inquiry','Seal Room','Lin'],
    ['public','Go to Rain Court','Publish the evidence in Rain Court','Lantern Steps','Wen'],
    ['bargain','Go to Rain Court','Make a deal with Sui to open the south gate','Wayside Shelter','Mei'],
  ];
  for(const [path,travel,choice,place,npc] of routes){
    const k=key(),world='h-fire';let d=(await open(k,world)).data;
    const send=async message=>{const r=await story(k,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data;};
    for(const line of [...setup,travel,choice,'Continue to Chapter III'])await send(line);
    assert.equal(d.state.chapterThree.path,path);assert.equal(d.state.location,place);
    await send('Tell '+npc+' my name is Arin');assert.match(d.narration,/Arin.*remember/);
    d=(await open(k,world)).data;
    const before=structuredClone(d.state);
    await send('Where is '+npc+'?');assert.ok(d.narration.includes('here at **'+place+'**'));assert.deepEqual(d.state,before);
    if(path==='inquiry'){
      for(const [query,answer] of [
        ['Ask Lin what grade my spirit root is',/Fire.*High Grade/],
        ['Ask Lin what can I do with my root?',/Your unlocked root techniques/],
        ['Ask Lin what are the cultivation realms',/12 stages reached/],
        ['Ask Lin how strong am I',/Power \d+/],
        ['Ask Lin how much XP do I need?',/XP:/],
        ['Ask Lin how can I recover Qi?',/Qi:/],
        ['Ask Lin can I break through?',/Stage|trial|Qi/i],
        ['Ask Lin about the prism trial',/Prism Trial/],
        ['Ask Lin about Ember Thread',/Ember Thread/],
        ['Ask Lin how much does it cost?',/Current cost:/],
        ['Ask Lin why can’t I use Ember Thread?',/current check/],
        ['Ask Lin what are my abilities?',/Techniques/]
      ]){
        await send(query);assert.match(d.narration,answer,query);
        assert.doesNotMatch(d.narration,/Go there to ask him directly/,query);
        assert.deepEqual(d.state,before,query);
      }
      await send('Practice footwork');assert.match(d.narration,/Testing Plaza/);assert.deepEqual(d.state,before);
      await send('Use Ember Thread');assert.match(d.narration,/Testing Plaza|unlocks/i);assert.deepEqual(d.state,before);
      await send('Train to the next stage');assert.match(d.narration,/Testing Plaza/);assert.deepEqual(d.state,before);
      await send('Ask Wen what grade my spirit root is');assert.match(d.narration,/Sect Archive/);assert.deepEqual(d.state,before);
    }else if(path==='public'){
      for(const query of ['Ask Wen what grade my spirit root is','Ask Wen what can I do with my root?']){
        await send(query);assert.match(d.narration,/Wen.*Fire.*High Grade/s);assert.doesNotMatch(d.narration,/Go there to ask him directly/);assert.deepEqual(d.state,before);
      }
      await send('Ask Lin how strong am I');assert.match(d.narration,/Lin is at the Testing Plaza/);assert.deepEqual(d.state,before);
    }else{
      await send('Ask Lin about Ember Thread');assert.match(d.narration,/Lin is at the Testing Plaza/);assert.deepEqual(d.state,before);
      await send('Ask Wen what grade my spirit root is');assert.match(d.narration,/Sect Archive/);assert.deepEqual(d.state,before);
    }
    await send('Ask '+npc+' what my name is');assert.match(d.narration,/Arin/);
    await send('Go to Testing Plaza');
    const plaza=structuredClone(d.state);
    await send('Ask Lin what grade my spirit root is');assert.match(d.narration,/Fire.*High Grade/);assert.deepEqual(d.state,plaza);
    await send('Where is Lin?');assert.ok(d.narration.includes('here at **'+plaza.location+'**'));assert.deepEqual(d.state,plaza);
    if(path==='public'){
      await send('Ask Wen what grade my spirit root is');assert.match(d.narration,/Lantern Steps.*Sect Archive/);assert.deepEqual(d.state,plaza);
      await send('Where can I find Wen?');assert.match(d.narration,/Lantern Steps.*Sect Archive/);assert.deepEqual(d.state,plaza);
      await send('Go to Sect Archive');const archive=structuredClone(d.state);
      assert.equal(archive.location,'Sect Archive');
      await send('Ask Wen what grade my spirit root is');assert.match(d.narration,/Fire.*High Grade/);assert.deepEqual(d.state,archive);
    }
    if(path==='inquiry'){
      await send('Go to Sect Archive');const archive=structuredClone(d.state);
      await send('Ask Lin what grade my spirit root is');assert.match(d.narration,/Seal Room.*Testing Plaza/);assert.deepEqual(d.state,archive);
      await send('Where is Lin?');assert.match(d.narration,/Seal Room.*Testing Plaza/);assert.deepEqual(d.state,archive);
      await send('Go to Seal Room');assert.equal(d.state.location,'Seal Room');
      await send('Ask Lin what grade my spirit root is');assert.match(d.narration,/Fire.*High Grade/);
    }
  }
});

test('generated Horror gives the witness a coherent motive and offers two optional preparations with four ending payoffs',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  for(const [plan,command,item] of [
    ['warning','Copy the ritual warning','Ritual warning copy'],
    ['signal','Agree on a retreat signal',null],
  ])for(const [ending,index] of [['a',0],['b',1]]){
    const custom={genre:'Horror',setting:'The Pale Orchard',hero:'Ren',companion:'Tess',goal:'learn to fly'};
    const world=buildCustomWorld(custom),id={world:world.id,key:key(),custom};
    const load=async()=>(await post('/api/campaign',id)).data;
    let data=await load();
    const send=async message=>{const r=await story(id.key,data.revision,message,{world:id.world,custom});assert.equal(r.status,200,message);return data=r.data;};
    const start=structuredClone(data.state);
    await send(command);assert.match(data.narration,/Read the journal/);assert.deepEqual(data.state,start);
    for(let j=0;j<10&&data.state.clues.length<3;j++)await send(data.director.options[0]);
    assert.equal(data.state.clues.length,3);assert.match(data.narration,/knows names/);
    assert.doesNotMatch(data.narration,/learn to fly|that is how it began/);
    data=await load();const witness=structuredClone(data.state);
    await send('Why?');assert.match(data.narration,/keeping quiet would keep me safe/);assert.deepEqual(data.state,witness);
    for(let j=0;j<10&&data.state.clues.length<4;j++)await send(data.director.options[0]);
    assert.equal(data.state.clues.length,4);assert.match(data.narration,/Neither guarantees safety/);assert.ok(data.director.options.includes(command));
    await send('Ask Tess how should we prepare for the cellar?');assert.match(data.narration,/rather|leave something behind/);
    const before=structuredClone(data.state);
    for(const probe of [command+'?',command+'; Rest','What if I '+command.toLowerCase(),'Don’t '+command.toLowerCase()]){
      await send(probe);assert.deepEqual(data.state,before,probe);
    }
    await send('Go to Cellar');
    const away=structuredClone(data.state);await send(command);assert.match(data.narration,/Return to the Attic/);assert.deepEqual(data.state,away);
    await send('Go to Attic');
    const here=structuredClone(data.state);await send(command);
    assert.equal(data.state.horrorPreparation,plan);assert.equal(data.state.turn,here.turn+1);
    assert.deepEqual(data.state.stats,here.stats);assert.deepEqual(data.state.clues,here.clues);
    assert.deepEqual(data.state.inventory,item?[...here.inventory,{name:item,qty:1}]:here.inventory);
    data=await load();const selected=structuredClone(data.state);
    await send('Why?');assert.match(data.narration,plan==='warning'?/not the bargain itself/:/Two taps means we leave together/);
    assert.deepEqual(data.state,selected);
    await send(plan==='warning'?'Agree on a retreat signal':'Copy the ritual warning');assert.match(data.narration,/No second preparation/);assert.deepEqual(data.state,selected);
    const finish=data.director.options[index];await send(finish+'?');assert.deepEqual(data.state,selected);
    await send(finish);
    assert.equal(data.state.ending.id,ending);
    const part=plan==='warning'?(ending==='a'?/only written remnant/:/folded warning beside the intact journal/):
      (ending==='a'?/taps the banister twice/:/Two taps on the banister/);
    assert.match(data.narration,part);assert.match(data.narration,/personal aim: learn to fly.*not tracked/s);
    data=await load();const final=structuredClone(data.state);await send('Show my cellar preparation');assert.match(data.narration,/chapter has ended/);assert.deepEqual(data.state,final);
  }
  const pk=key();let preset=(await open(pk,'p14')).data;
  for(let j=0;j<10&&preset.state.clues.length<4;j++)preset=(await story(pk,preset.revision,preset.director.options[0],{world:'p14'})).data;
  assert.equal(preset.state.clues.length,4);assert.ok(!preset.director.options.includes('Copy the ritual warning'));
});

test('zero HP requires recovery before cultivation, trials and active techniques on every root path',async()=>{
  const {vault}=await import('../lib/store.js');
  const secret=await readFile(join(dir,'vault.key'),'utf8'), encryption=vault(secret);
  const roots=[
    ['h-fire','Ember Thread','Use Ember Thread on the wax seal','Sect Archive'],
    ['h-dual','Steam Spiral','Use Stillwater Veil on the bell mark','Bell Tower'],
    ['h-wood','Jade Lattice','Use Vital Bloom on the pulp scrap','Sect Archive'],
    ['h-earth','Faultline Lattice','Use Stonepress Form on the threshold dust','Bell Tower'],
    ['h-metal','True Tone Lattice','Use Silver Thread on the bell hinge','Bell Tower'],
    ['h','Star Compression','Use Hollow Draw on the silent knot','Bell Tower']
  ];
  for(const [world,skill,lead,place] of roots){
    const k=key(), id=createHash('sha256').update(world+':'+k).digest('hex');
    let d=(await open(k,world)).data;
    const load=async()=>(await open(k,world)).data;
    const send=async message=>{const r=await story(k,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data;};
    const seed=async(level,hp=0,qi=100,energy=40,offer=false)=>{
      const db=new DatabaseSync(join(dir,'campaigns.sqlite'));
      const row=db.prepare('SELECT record FROM campaigns WHERE id = ?').get(id);
      const session=encryption.open(id,row.record),s=session.state;
      const base=['Body Tempering','Qi Condensation','Foundation Establishment','Spirit Core'][Math.floor((level-1)/3)];
      s.progression={level,stage:(level-1)%3+1,realm:base+' — Stage '+((level-1)%3+1)};
      Object.assign(s.stats,{hp,qi,energy,xp:level*3});
      delete s.prismOffer;delete s.chamberTrialOffered;delete s.prismTrialPath;delete s.chamberTrialMethod;
      if(offer&&level===3)s.prismOffer=true;
      if(offer&&level===6)s.chamberTrialOffered=true;
      db.prepare('UPDATE campaigns SET record = ? WHERE id = ?').run(encryption.seal(id,session),id);
      db.close();d=await load();
    };
    for(const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza'])await send(line);
    await seed(2);
    let before=structuredClone(d.state);
    assert.equal(before.cultivation.next.prepared,true);assert.equal(before.cultivation.next.ready,false);
    assert.equal(before.cultivation.next.action,'Rest');assert.equal(before.cultivation.training.canBatch,false);
    assert.ok(d.director.options.includes('Rest'));assert.ok(!d.director.options.includes('Cultivate'));
    for(const line of ['Cultivate','Train to the next stage','Spar with the training effigy','Can I break through?','Can I train now?','What can I do with my root?','How much energy do I need to reach my next realm?']){
      await send(line);assert.match(d.narration,/HP is 0/,world+' '+line);assert.deepEqual(d.state,before,line);
    }
    // Healing/rest does not spend the saved stage requirements or advance a realm.
    if(world==='h-wood'){
      await send('Use Vital Bloom');assert.equal(d.state.stats.hp,9);assert.equal(d.state.stats.qi,before.stats.qi-9);
      assert.equal(d.state.progression.level,2);assert.equal(d.state.stats.xp,before.stats.xp);
    }else{
      await send('Rest');assert.equal(d.state.stats.hp,8);assert.equal(d.state.stats.qi,before.stats.qi);
      assert.deepEqual(d.state.progression,before.progression);
    }
    assert.equal(d.state.cultivation.healthBlockedBy,null);
    await seed(2,0,80);before=structuredClone(d.state);
    await send('Use Still Breath');assert.equal(d.state.stats.hp,0);assert.equal(d.state.stats.qi,90);assert.equal(d.state.stats.xp,before.stats.xp);
    assert.equal(d.state.progression.level,2);
    await seed(3,0,100,40,true);before=structuredClone(d.state);
    for(const command of ['Break through','Take the Prism Trial independently','Take the Prism Trial with Lin','Can I break through?']){
      await send(command);assert.match(d.narration,/HP is 0/);assert.deepEqual(d.state,before);
    }
    if(world==='h-dual'||world==='h-earth'){await send(world==='h-dual'?'Use Stillwater Veil':'Use Stonepress Form');assert.match(d.narration,/HP is 0/);assert.deepEqual(d.state,before);}
    assert.ok(!d.director.options.includes('Take the Prism Trial with Lin'));
    await send('Rest');assert.ok(d.director.options.includes('Take the Prism Trial independently'));
    await send('Take the Prism Trial independently');assert.equal(d.state.progression.level,4);
    for(const line of ['Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read the letter','Go to Sect Archive','Compare the night ledger','Go to '+place])await send(line);
    await seed(4);before=structuredClone(d.state);
    assert.ok(!d.director.options.includes(lead));
    await send(lead);assert.match(d.narration,/HP is 0/);assert.deepEqual(d.state,before);
    await send('Rest');assert.equal(d.state.stats.hp,8);
    await send('Go to Bell Tower');await send('Ask Mei about the bell order');await send('Go to Testing Plaza');
    await send('Give Lin the evidence for a private inquiry');
    await seed(6,0,100,40,true);before=structuredClone(d.state);
    for(const line of ['Break through','Steady the practice seal','Redirect the surge','Practice footwork','Use '+skill]){
      await send(line);assert.match(d.narration,/HP is 0/,line);assert.deepEqual(d.state,before,line);
    }
    assert.ok(d.director.options.includes('Rest'));assert.ok(!d.director.options.includes('Cultivate'));
    await send('Rest');await send('Steady the practice seal');assert.equal(d.state.progression.level,7);
    await seed(9,0,100,0);before=structuredClone(d.state);
    await send('Take the Silent Bell Trial');assert.match(d.narration,/HP is 0.*Rest to reach 4 energy/s);assert.deepEqual(d.state,before);
    await send('Rest');assert.equal(d.state.stats.energy,24);
    await send('Take the Silent Bell Trial');assert.equal(d.state.progression.level,10);
    await send('Continue to Chapter III');await seed(10);before=structuredClone(d.state);
    assert.ok(!d.director.options.includes('Trace the second seal with Qi'));
    await send('Trace the second seal with Qi');assert.match(d.narration,/HP is 0/);assert.deepEqual(d.state,before);
    // Manual evidence is always a non-training alternative.
    await send('Check Lin’s second seal');assert.ok(d.state.chapterThree.record);
    await seed(12);assert.ok(d.director.options.includes('Rest'));assert.equal(d.state.cultivation.training.canBatch,false);
    d=await load();assert.equal(d.state.stats.hp,0);
    await send('Rest');assert.equal(d.state.progression.level,12);assert.equal(d.state.stats.hp,8);
  }
});

test('Chapter II and III maps, exact travel and previous stops follow the selected branch and preserve evidence',async()=>{
  const routes=[
    ['inquiry','Give Lin the evidence for a private inquiry','Testing Plaza','Seal Room','Check Lin’s second seal'],
    ['public','Publish the evidence in Rain Court','Rain Court','Lantern Steps','Ask Wen for the missing names'],
    ['bargain','Make a deal with Sui to open the south gate','Rain Court','Wayside Shelter','Ask Mei for the gate tally']
  ];
  const setup=['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza',
    'Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read the letter'];
  for(const [path,choice,where,lead,record] of routes){
    const k=key(),world='h-fire';let d=(await open(k,world)).data;
    const load=async()=>(await open(k,world)).data;
    const send=async message=>{const r=await story(k,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data;};
    const still=async(message,fragment)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,fragment,message);assert.deepEqual(d.state,before,message);};
    for(const line of [...setup,'Go to Sect Archive','Compare the night ledger','Go to Bell Tower'])await send(line);
    await still('Show me the map',/Bell Tower.*Sect Archive.*Rain Court/s);
    await still('Where was I before this?',/Sect Archive/);
    await still('Go back?',/Sect Archive/);
    await still('Can I go to the Rain Court?',/Go to Rain Court/);
    await still('Go to Rain Court or Sect Archive',/single place/);
    const atTower=structuredClone(d.state);await send('Go back');
    assert.equal(d.state.location,'Sect Archive');assert.equal(d.state.turn,atTower.turn+1);
    assert.deepEqual(d.state.stats,atTower.stats);assert.deepEqual(d.state.chapterTwo,atTower.chapterTwo);
    d=await load();await still('Where did I come from?',/Bell Tower/);
    await send('Backtrack');assert.equal(d.state.location,'Bell Tower');
    await send('Ask Mei about the bell order');
    await send('Go to '+where);await send(choice);assert.equal(d.state.chapterTwo.ending.id,path);
    const finished=structuredClone(d.state.chapterTwo);
    await still('Where can I go?',/Places you can reach/);
    await send('Go to Bell Tower');assert.equal(d.state.location,'Bell Tower');
    assert.deepEqual(d.state.chapterTwo,finished);
    await send('Continue to Chapter III');assert.equal(d.state.location,lead);
    await still('Where was I before this?',/Bell Tower/);
    const before=structuredClone(d.state);await send('Show me the map');
    assert.ok(d.narration.includes(lead));assert.match(d.narration,/South Gate \(after you collect the gate record\)/);
    for(const other of routes.filter(r=>r[0]!==path).map(r=>r[3]))assert.ok(!d.narration.includes(other));
    assert.deepEqual(d.state,before);
    await still('Go to the South Gate',/Bring your evidence/);
    await still('Can I go to the South Gate?',/Bring your evidence/);
    await still('Go to '+routes.find(r=>r[0]!==path)[3],/single place/);
    await send('Go to Testing Plaza');d=await load();
    await still('Where was I before this?',new RegExp(lead));
    await still('Go back?',new RegExp(lead));
    await still('Go back; Rest',/on its own/);
    const atPlaza=structuredClone(d.state);await send('Go back');
    assert.equal(d.state.location,lead);assert.equal(d.state.turn,atPlaza.turn+1);
    assert.deepEqual(d.state.stats,atPlaza.stats);assert.equal(d.state.chapterThree.record,null);
    await send(record);assert.ok(d.state.chapterThree.record);
    await still('Where can I go?',/South Gate/);assert.doesNotMatch(d.narration,/after you collect/);
    await send('Go to South Gate');assert.equal(d.state.location,'South Gate');
    await still('Where was I before this?',new RegExp(lead));
    await send('Go back');assert.equal(d.state.location,lead);
    await send('Go back');assert.equal(d.state.location,'South Gate');
    await send('Post the shared record');assert.equal(d.state.chapterThree.ending.id,'public');
    const ended=structuredClone(d.state.chapterThree);
    await send('Go to Sect Archive');assert.equal(d.state.location,'Sect Archive');
    await still('Where is Wen?',path==='public'?/here at.*Sect Archive/:/here at.*Sect Archive/);
    await still('Where was I before this?',/South Gate/);
    await send('Go back');assert.equal(d.state.location,'South Gate');assert.deepEqual(d.state.chapterThree,ended);
  }
});

test('older chapter navigation ignores stale prologue location and avoids guessing after truncated history', async()=>{
  const {sectNavigation}=await import('../lib/sect-travel.js');
  const world={id:'h',setting:'Azure Sect — Testing Plaza'};
  const state={chapterTwo:{ending:null},clues:['x1','x2','x3'],location:'Bell Tower',previousLocation:world.setting,
    timeline:[{turn:11,location:world.setting},{turn:12,location:'Sect Archive'},{turn:13,location:'Bell Tower'}],turn:13};
  const snapshot=structuredClone(state);
  let r=sectNavigation(world,state,{text:'where was i before this?',type:'question'});
  assert.match(r.narration,/Sect Archive/);assert.deepEqual(state,snapshot);
  state.timeline=Array.from({length:40},(_,i)=>({turn:100+i,location:'Bell Tower'}));state.turn=139;
  const truncated=structuredClone(state);
  r=sectNavigation(world,state,{text:'go back',type:'action',action:'travel'});
  assert.match(r.narration,/no recorded previous stop/);assert.deepEqual(state,truncated);
});

test('location panel lists genuine travel commands without exposing hidden routes across all worlds',async()=>{
  const {buildCustomWorld,CUSTOM_GENRES}=await import('../lib/custom.js');
  const identities=['h','h-fire','h-dual','h-wood','t','v','n','a','s',...Array.from({length:14},(_,i)=>'p'+(i+1))].map(world=>({world}));
  for(const genre of CUSTOM_GENRES){
    const custom={genre,setting:'Glass Lantern',hero:'Ari',companion:'Tess',goal:'find the missing record'};
    identities.push({world:buildCustomWorld(custom).id,custom});
  }
  for(const entry of identities){
    const identity={...entry,key:key()};
    const load=async()=> (await post('/api/campaign',identity)).data;
    let d=await load();
    const send=async message=>{const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});assert.equal(r.status,200,entry.world+': '+message);return d=r.data;};
    const initial=structuredClone(d.state), menu=structuredClone(d.director.navigation);
    assert.equal(menu.current,initial.location);assert.equal(menu.previous,null);assert.ok(menu.destinations.length);
    assert.deepEqual((await load()).director.navigation,menu);
    assert.deepEqual((await load()).state,initial);
    assert.ok(menu.destinations.every(x=>x.name!==menu.current && !x.blockedBy));
    if(entry.world.startsWith('h')) assert.ok(!menu.destinations.some(x=>x.name==='Sealed Chamber'));
    for(const dest of menu.destinations){
      const previous=d.state.location,turn=d.state.turn;
      const available=d.director.navigation.destinations.find(x=>x.name===dest.name);
      assert.ok(available&&!available.blockedBy);
      await send(available.command);
      assert.equal(d.state.location,dest.name,entry.world+': '+available.command+' → '+d.narration);
      assert.equal(d.state.turn,turn+1,entry.world+': '+available.command);
      assert.equal(d.director.navigation.current,dest.name);
      assert.equal(d.director.navigation.previous,previous);
    }
    if(!entry.world.startsWith('h')){
      for(let i=0;i<15&&!d.state.ending;i++)await send(d.director.options[0]);
      assert.ok(d.state.ending,entry.world);
      assert.ok(d.director.navigation.destinations.every(x=>x.blockedBy.includes('ended')));
      const before=structuredClone(d.state);
      await send(d.director.navigation.destinations[0].command);
      assert.deepEqual(d.state,before);
      await send('Show me the map');assert.match(d.narration,/completed adventure/);
    }
  }
});

test('location panel reflects chapter route unlocks and previous stop across reload',async()=>{
  const k=key(),world='h-fire';let d=(await open(k,world)).data;
  const send=async message=>{const r=await story(k,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data;};
  const destination=name=>d.director.navigation.destinations.find(p=>p.name===name);
  for(const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven'])await send(line);
  assert.match(destination('Sealed Chamber').blockedBy,/Return to the plaza/);
  await send('Go to Testing Plaza');assert.equal(destination('Sealed Chamber').blockedBy,'');
  await send(destination('Sealed Chamber').command);
  for(const line of ['Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read the letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order','Go to Testing Plaza','Give Lin the evidence for a private inquiry','Continue to Chapter III'])await send(line);
  assert.equal(d.director.navigation.current,'Seal Room');
  assert.ok(!destination('Lantern Steps')&&!destination('Wayside Shelter'));
  assert.match(destination('South Gate').blockedBy,/gate/i);
  await send('Check Lin’s second seal');assert.equal(destination('South Gate').blockedBy,'');
  const before=structuredClone(d.state);
  await send(destination('South Gate').command);assert.equal(d.state.turn,before.turn+1);
  assert.equal(d.director.navigation.previous,'Seal Room');
  const nav=d.director.navigation;d=(await open(k,world)).data;assert.deepEqual(d.director.navigation,nav);
  await send('Post the shared record');assert.ok(d.state.chapterThree.ending);
  assert.equal(destination('Bell Tower').blockedBy,'');
});

test('generated Romance gives the companion agency, remembers changed relationship choices, and separates them from the mystery',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const custom={genre:'Romance',setting:'Amber Lantern Academy',hero:'Ari',companion:'Tess',goal:'become a famous musician'};
  const world=buildCustomWorld(custom);
  for(const path of ['date','friends'])for(const finale of ['a','b']){
    const identity={world:world.id,custom,key:key()};
    const load=async()=> (await post('/api/campaign',identity)).data;
    let d=await load();
    const send=async message=>{const r=await post('/api/story',{...identity,revision:d.revision,message,requestId:requestId()});assert.equal(r.status,200,message);return d=r.data;};
    const date='Ask your companion on a festival date',friends='Tell your companion you want to stay friends';
    const early=structuredClone(d.state);
    await send('Did we go on the date?');assert.match(d.narration,/No festival date is recorded/);assert.deepEqual(d.state,early);
    await send('Did the sender apologise?');assert.match(d.narration,/No apology is recorded/);assert.deepEqual(d.state,early);assert.ok(!d.narration.includes(world.npcs.vil.name));
    await send('What happened to the letters?');assert.match(d.narration,/mystery is still open/);assert.deepEqual(d.state,early);
    await send('Why?');assert.match(d.narration,/rest of the letters must be found/);assert.doesNotMatch(d.narration,/Rooftop|public route exposes/);assert.deepEqual(d.state,early);

    await send(date);assert.match(d.narration,/Compare the handwriting first/);assert.deepEqual(d.state,early);
    await send('Ask Tess how do you feel about me');
    assert.match(d.narration,/anything unsigned/);assert.equal(d.state.turn,0);
    assert.equal(d.state.conversation.person,'Tess');
    d=await load();await send('Why?');assert.match(d.narration,/anything unsigned/);
    for(let i=0;i<8&&d.state.clues.length<2;i++)await send(d.director.options[0]);
    assert.equal(d.state.clues.length,2);assert.ok(d.director.options.includes(date)&&d.director.options.includes(friends));
    const ready=structuredClone(d.state);
    for(const probe of [date+'?',friends+'; Rest','Do not ask your companion on a festival date','Tell your companion you want to stay friends after I rest','Should I ask your companion on a festival date?']){
      await send(probe);assert.equal(d.state.romanceRelationship,undefined,probe);assert.equal(d.state.turn,ready.turn,probe);
      assert.deepEqual(d.state.clues,ready.clues);assert.deepEqual(d.state.stats,ready.stats);
    }
    // Both choices can be tried and changed before the conclusion, without rewarding XP.
    const first=path==='date'?friends:date;
    await send(first);assert.equal(d.state.romanceRelationship,path==='date'?'friends':'date');
    assert.equal(d.state.turn,ready.turn+1);
    const firstState=structuredClone(d.state);await send(first);assert.deepEqual(d.state,firstState);
    await send(path==='date'?'Ask Tess on a festival date':'Tell Tess I want to stay friends');
    assert.equal(d.state.romanceRelationship,path);assert.equal(d.state.turn,ready.turn+2);
    assert.deepEqual(d.state.clues,ready.clues);assert.deepEqual(d.state.stats,ready.stats);assert.deepEqual(d.state.inventory,ready.inventory);
    assert.match(d.narration,path==='date'?/We said friends before/:/We don’t have to keep a date/);
    d=await load();const chosen=structuredClone(d.state);
    await send('Why?');assert.match(d.narration,path==='date'?/One date/:/friendship/);assert.deepEqual(d.state,chosen);
    await send('Ask Tess why');assert.match(d.narration,path==='date'?/One date is a chance/:/friendship isn’t a consolation prize/);assert.deepEqual(d.state,chosen);
    const witness=world.npcs.inf.name;await send('Greet '+witness);assert.equal(d.state.conversation.person,witness);
    await send('Why?');assert.doesNotMatch(d.narration,/One date|our friendship/);
    for(let i=0;i<8&&d.state.clues.length<4;i++)await send(d.director.options[0]);
    assert.equal(d.state.clues.length,4);assert.equal(d.state.romanceRelationship,path);
    const solved=structuredClone(d.state);
    await send('Did we go on the date?');assert.match(d.narration,/has not happened yet/);assert.deepEqual(d.state,solved);
    await send('Were the letters made public?');assert.match(d.narration,/not chosen/);assert.deepEqual(d.state,solved);
    await send('Should I read the letters aloud at the festival?');assert.match(d.narration,/private feelings on display/);assert.deepEqual(d.state,solved);
    for(const probe of ['Read my own letters aloud at the festival','Confront '+world.npcs.vil.name+' about the weather',world.finale.options[0].message+'?',world.finale.options[1].message+'; Rest']){
      await send(probe);assert.deepEqual(d.state,solved,probe);
    }
    await send(world.finale.options[finale==='a'?0:1].message);
    assert.equal(d.state.location,'Courtyard');assert.equal(d.state.previousLocation,'l3');
    assert.equal(d.state.timeline.at(-1).location,'l1');
    assert.equal(d.state.ending.id,finale);assert.equal(d.state.romanceRelationship,path);
    assert.match(d.narration,finale==='a'?/Some may forgive them/:/damage will take longer/);
    assert.match(d.narration,{date:{a:/No audience this time/,b:/I agreed to a date, not to tell strangers/},friends:{a:/split a snack as friends/,b:/I’m still your friend/}}[path][finale]);
    assert.match(d.narration,/not tracked/);
    const finished=structuredClone(d.state);d=await load();await send('Show my relationship');
    assert.match(d.narration,/chapter has ended/);assert.deepEqual(d.state,finished);
    await send(path==='date'?friends:date);assert.deepEqual(d.state,finished);
    await send('Did we go on the date?');assert.match(d.narration,path==='date'?/shared the one festival date/:/as friends/);assert.deepEqual(d.state,finished);
    await send('Are we a couple?');assert.match(d.narration,path==='date'?/No ongoing romance/:/No romantic relationship/);assert.deepEqual(d.state,finished);
    await send('Were the letters made public?');assert.match(d.narration,finale==='a'?/privately on the Rooftop/:/read the letters aloud/);assert.deepEqual(d.state,finished);
    await send('Did '+world.npcs.vil.name+' apologise?');assert.match(d.narration,finale==='a'?/agreed to apologise/:/publicly exposed/);assert.deepEqual(d.state,finished);
    d=await load();await send('Show my stats');await send('Did they apologise?');assert.match(d.narration,finale==='a'?/apologies and their forgiveness have not been recorded/:/later apology or forgiveness is not recorded/);assert.deepEqual(d.state,finished);
    await send('Did we go on the date?');await send('Did they apologise?');assert.match(d.narration,/Who do you mean/);assert.deepEqual(d.state,finished);
    assert.match(d.director.romanceRecord.letters,finale==='a'?/privately/:/publicly exposed/);
  }
  for(const preset of ['p1','p2']){
    const d=(await open(key(),preset)).data;
    assert.ok(!d.director.options.includes('Ask your companion about your relationship'));
  }
});

test('Qi-guided effigy sparring offers an honest resource tradeoff and checks every root, hit, miss and shield outcome',async()=>{
  const {resolveQiSparring,qiSparProfile}=await import('../lib/qi-sparring.js');
  const {interpret}=await import('../lib/intent.js');
  const world={id:'h',setting:'Azure Sect — Testing Plaza'};
  for(const [rootPath,fragment] of [['fire',/Fire Qi/],['dual',/warm and cool/],['wood',/Wood Qi/],['earth',/Earth Qi/],['metal',/Metal Qi/],[undefined,/Void Qi/]]){
    const fresh=()=>({rootPath,clues:['one','two','three'],location:world.setting,progression:{level:4,realm:'Qi Condensation — Stage 1'},stats:{hp:4,hpMax:100,qi:8,qiMax:100,energy:4,energyMax:100,xp:15}});
    for(const roll of [1,7,8,20])for(const shield of [false,true]){
      const state=fresh();if(shield)state.trainingShield=true;
      const ready=qiSparProfile(world,state);assert.equal(ready.chance,65);assert.equal(ready.blockedBy,null);
      const r=resolveQiSparring(world,state,interpret('Spar with Qi'),()=>roll);
      assert.equal(r.resolved,true);assert.deepEqual(r.check,{total:roll,dc:8});assert.match(r.narration,fragment);
      assert.equal(state.stats.qi,0);assert.equal(state.stats.energy,0);
      assert.equal(state.stats.xp,15+(roll>=8?3:0));assert.equal(state.stats.hp,roll>=8||shield?4:0);
      assert.equal(Boolean(state.trainingShield),shield&&roll>=8);
      assert.equal(state.progression.level,4);
    }
    for(const [alter,block] of [[s=>s.progression.level=3,/Qi Condensation/],[s=>s.stats.hp=0,/HP is 0/],[s=>s.stats.qi=7,/8 Qi/],
      [s=>s.stats.energy=3,/4 energy/],[s=>s.location='Sect Archive',/Testing Plaza/]]){
      const state=fresh();alter(state);const before=structuredClone(state);
      const r=resolveQiSparring(world,state,interpret('Spar with Qi'),()=>{throw Error('no roll on block');});
      assert.match(r.narration,block);assert.equal(r.resolved,false);assert.deepEqual(state,before);
      assert.match(qiSparProfile(world,state).blockedBy,block);
    }
    const state=fresh(),before=structuredClone(state);
    for(const message of ['Can I spar with Qi?','What is Qi-guided sparring?','Spar with Qi?','Spar with Qi; Rest','Spar with Qi after I rest','Do not spar with Qi','Spar with Qi against Examiner Lin']){
      const r=resolveQiSparring(world,state,interpret(message),()=>{throw Error('no roll for question or plan');});
      assert.equal(r.resolved,false,message);assert.deepEqual(state,before);assert.match(r.narration,/No action taken/);
    }
  }
  const unknown={location:world.setting,clues:[],progression:{level:4},stats:{hp:100,qi:100,energy:100,xp:100}};
  assert.match(qiSparProfile(world,unknown).blockedBy,/Finish your spirit-root examination/);
  assert.equal(resolveQiSparring(world,unknown,interpret('Spar with Qi')).resolved,false);
});

test('all six actual cultivation pathways unlock Qi sparring after the Prism Trial, and actual receipts preserve paid results',async()=>{
  for(const world of ['h-fire','h-dual','h-wood','h-earth','h','h-metal']){
    const k=key();let d=(await open(k,world)).data;
    const send=async (message,id=requestId())=>{
      const r=await post('/api/story',{world,key:k,revision:d.revision,message,requestId:id});
      assert.equal(r.status,200,message);return d=r.data;
    };
    const start=structuredClone(d.state);await send('Spar with Qi');assert.deepEqual(d.state,start);
    for(const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza'])await send(line);
    for(let i=0;i<30;i++){
      const a=d.state.stats;
      if(d.state.progression.level===3&&a.qi===100&&a.xp>=9){if(a.energy<4)await send('Rest');break;}
      await send(a.energy<6?'Rest':'Train to the next stage');
    }
    await send('Take the Prism Trial independently');assert.equal(d.state.progression.level,4,world);
    await send('Rest');await send('Use Still Breath');
    if(world==='h-dual'||world==='h-earth'){await send('Use Still Breath');await send(world==='h-dual'?'Use Stillwater Veil':'Use Stonepress Form');}
    const before=structuredClone(d.state);assert.equal(before.cultivation.effigy.qiSparring.blockedBy,null);
    await send('What is Qi-guided sparring?');assert.match(d.narration,/65% chance/);assert.deepEqual(d.state,before);
    const receipt=requestId(),revision=d.revision;await send('Spar with Qi',receipt);
    const after=structuredClone(d.state);
    assert.equal(after.turn,before.turn+1);assert.equal(after.stats.qi,before.stats.qi-8);assert.equal(after.stats.energy,before.stats.energy-4);
    assert.equal(after.stats.xp,before.stats.xp+(d.check.total>=8?3:0));
    assert.equal(after.stats.hp,before.stats.hp-(d.check.total<8&&!before.trainingShield?6:0));
    assert.deepEqual(after.progression,before.progression);assert.deepEqual(after.clues,before.clues);assert.deepEqual(after.techniqueMastery,before.techniqueMastery);
    const retry=await post('/api/story',{world,key:k,revision,message:'Spar with Qi',requestId:receipt});
    assert.equal(retry.status,200);assert.deepEqual(retry.data.state,after);assert.deepEqual(retry.data.check,d.check);
    d=(await open(k,world)).data;assert.deepEqual(d.state,after);
    await send('Go to Sect Archive');const away=structuredClone(d.state);
    await send('Spar with Qi');assert.match(d.narration,/Testing Plaza/);assert.deepEqual(d.state,away);
  }
});

test('generated finales never confuse unrelated commands with either ending, and companions explain real options',async()=>{
  const {buildCustomWorld,CUSTOM_GENRES}=await import('../lib/custom.js');
  const alternate={
    Fantasy:['Hand the ledger to the magistrate','Give my signed ledger to Tess and the clerk'],
    'Sci-Fi':['Broadcast the logs to the whole crew','Alert the whole crew about dinner'],
    Mystery:['Send the evidence to the press','Send a joke about the file to the newspapers'],
    Horror:['Confront the caretaker at the cellar door','Burn a copy of the journal'],
    Romance:['Read the letters publicly','Read my own letters aloud at the festival'],
    Isekai:['Break the gate seal','Break the seal on my luggage'],
    Action:['Submit the original test results to the hunter council','File the council schedule results in my bag'],
    'Slice of Life':['Win the cooking contest','Cook dinner for my friend at the festival'],
    Historical:['Present the altered register to the Emperor','Present my shopping register to the Emperor'],
    Supernatural:['Calm the guardian with the shrine charm','Calm the monster with food']
  };
  const advice=new Set(),explanations=new Set();
  for(const genre of CUSTOM_GENRES){
    const custom={genre,setting:'Amber Gate',hero:'Arin',companion:'Tess'};
    const w=buildCustomWorld(custom);
    for(const end of ['a','b']){
      const identity={world:w.id,key:key(),custom};
      const load=async()=> (await post('/api/campaign',identity)).data;
      let d=await load();
      const send=async message=>{const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});assert.equal(r.status,200,message);return d=r.data;};
      assert.ok(!d.director.options.includes('Ask your companion about the ending'));
      for(let i=0;i<10&&d.state.clues.length<4;i++)await send(d.director.options[0]);
      assert.equal(d.state.clues.length,4,genre);
      assert.ok(d.director.options.includes('Ask your companion about the ending'),genre);
      const ready=structuredClone(d.state);
      const first=w.finale.options[0].message,second=w.finale.options[1].message;
      // Search objects and irrelevant purposes must never pick a finale.
      for(const probe of ['Confront '+w.npcs.vil.name+' about the weather',alternate[genre][1],first+'?',second+' after I rest',first+'; Rest',second+' and then Rest','Do not '+first.toLowerCase()]){
        await send(probe);assert.equal(d.state.ending,undefined,genre+': '+probe);assert.equal(d.state.turn,ready.turn,probe);
        assert.equal(d.state.location,ready.location);assert.equal(d.state.previousLocation,ready.previousLocation);
        assert.deepEqual(d.state.stats,ready.stats);assert.deepEqual(d.state.clues,ready.clues);
      }
      await send('Ask your companion about the ending');
      assert.match(d.narration,/Tess says/);assert.ok(d.narration.includes(first)&&d.narration.includes(second),genre);
      assert.match(d.narration,/No ending chosen/);assert.equal(d.state.turn,ready.turn);
      assert.equal(d.state.conversation.person,'Tess');assert.equal(d.state.conversation.topic,'generated-finale');
      const initial=d.narration;advice.add(initial.split('\n')[0]);const focused=structuredClone(d.state);
      d=await load();
      await send('Why?');assert.notEqual(d.narration,initial);assert.match(d.narration,/Tess says/);assert.deepEqual(d.state,focused);
      explanations.add(d.narration.split('\n')[0]);
      await send('Ask Tess why');assert.deepEqual(d.state,focused);
      await send('How do you feel?');assert.match(d.narration,/Tess says/);assert.deepEqual(d.state,focused);
      // An unrelated speaker changes the conversation, not the ending.
      await send('Go to '+w.locations[w.npcs.inf.loc].name);
      const witness=w.npcs.inf.name;await send('Greet '+witness);
      assert.equal(d.state.conversation.person,witness);
      await send('Why?');assert.doesNotMatch(d.narration,/Tess says/);
      await send('Talk to Tess');assert.equal(d.state.conversation.person,'Tess');assert.match(d.narration,/Two choices remain/);
      const destination={
        Fantasy:['l3','l1'],'Sci-Fi':['l1','l1'],Mystery:['l3','l3'],
        Horror:['l1','l1'],Romance:['l3','l1'],Isekai:['l3','l3'],
        Action:['l2','l1'],'Slice of Life':['l2','l2'],
        Historical:['l1','l2'],Supernatural:['l1','l2'],
      }[genre][end==='a'?0:1];
      // Deliberately end from another mapped location so the last clue is
      // never mistaken for the final scene.
      const origin=Object.keys(w.locations).find(id=>id!==destination && w.locations[id].name!==d.state.location);
      await send('Go to '+w.locations[origin].name);
      assert.equal(d.state.location,w.locations[origin].name);
      const before=structuredClone(d.state);
      await send(end==='a'?first:alternate[genre][0]);
      assert.equal(d.state.ending.id,end,genre+': '+d.narration);assert.equal(d.state.turn,before.turn+1);
      assert.equal(d.state.location,w.locations[destination].name,genre+': '+end+' final scene');
      assert.equal(d.state.previousLocation,origin);
      assert.equal(d.state.timeline.at(-1).location,destination);
      assert.equal(d.director.navigation.current,w.locations[destination].name);
      assert.equal(d.director.navigation.previous,w.locations[origin].name);
      assert.ok(d.director.navigation.destinations.every(p=>p.blockedBy));
      assert.deepEqual(d.state.stats,before.stats);
      assert.deepEqual(d.state.clues,before.clues);
      const finished=structuredClone(d.state);d=await load();assert.deepEqual(d.state,finished);
      assert.ok(!d.director.options.includes('Ask your companion about the ending'));
    }
  }
  assert.equal(advice.size,10);assert.equal(explanations.size,10);
});

test('Hollow Star physical examination stays in the correct room and records each exact clue once',async()=>{
  for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal']){
    const campaign=key();let d=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);d=r.data;return d;
    };
    async function unchanged(message,pattern){
      const before=structuredClone(d.state);
      const r=await send(message);
      assert.deepEqual(r.state,before,world+': '+message);
      assert.match(r.narration,pattern,world+': '+message);
    }
    await send('Go to Sect Archive');
    assert.ok(d.director.options.includes('Go to Azure Sect — Testing Plaza'));
    assert.ok(!d.director.options.includes('Investigate my spirit roots'));
    await unchanged('Inspect the pillar',/testing pillar is at.*Testing Plaza/);
    await unchanged('Investigate my spirit roots',/next examination is at.*Testing Plaza/);
    await unchanged('Read folio seven',/not uncovered.*pillar/s);
    await unchanged('Review the pillar',/not recorded/);
    await send('Go to Testing Plaza');
    await unchanged('Inspect the pillar after I rest',/Nothing has been examined/);
    await unchanged('Inspect the pillar after resting',/Nothing has been examined/);
    await unchanged('Inspect the pillar and tell Lin',/Nothing has been examined/);
    await unchanged('Inspect the pillar and the prism',/Which lead/);
    await unchanged('Inspect the pillar; Rest',/Nothing has been examined/);
    await unchanged('Read folio seven',/not uncovered/);
    await send('Inspect the pillar');assert.equal(d.state.clues.length,1);
    const pillar=d.state.clues[0];
    await unchanged('Review the pillar',/Recorded testing pillar evidence/);
    assert.ok(d.narration.includes(pillar));
    await send('Ask Examiner Lin why the test matters');
    assert.equal(d.state.conversation.offer,'prism');
    await send('Go to Sect Archive');
    await unchanged('yes',/spirit-jade prism is at.*Testing Plaza/);
    await unchanged('Inspect the prism',/spirit-jade prism is at.*Testing Plaza/);
    await unchanged('Inspect the prism after I rest',/Nothing has been examined/);
    await unchanged('Read folio seven',/not uncovered/);
    await send('Go to Testing Plaza');
    await send('Inspect the prism');assert.equal(d.state.clues.length,2);
    const prism=d.state.clues[1];
    await unchanged('Review the prism',/Recorded spirit-jade prism evidence/);
    assert.ok(d.narration.includes(prism));
    await unchanged('Inspect the pillar',/already examined the testing pillar/);
    assert.ok(d.narration.includes(pillar));assert.ok(!d.narration.includes(prism));
    await unchanged('Read folio seven',/folio seven is at.*Sect Archive/);
    await send('Go to Sect Archive');await send('Read folio seven');
    assert.equal(d.state.clues.length,3);
    const folio=d.state.clues[2];
    await unchanged('Review the pillar',/Recorded testing pillar evidence/);
    assert.ok(d.narration.includes(pillar));assert.ok(!d.narration.includes(folio));
    d=(await open(campaign,world)).data;
    await unchanged('Review the prism',/Recorded spirit-jade prism evidence/);
    assert.ok(d.narration.includes(prism));assert.ok(!d.narration.includes(folio));
    await unchanged('Inspect the prism',/spirit-jade prism is at.*Testing Plaza/);
    await unchanged('Inspect the chamber seal',/chamber seal is at.*Sealed Chamber/);
    await send('Go to Testing Plaza');await send('Enter the Sealed Chamber');await send('Inspect the chamber seal');
    assert.equal(d.state.clues.length,4);
    await unchanged('Inspect the chamber seal',/already examined the chamber seal/);
    assert.equal(d.state.inventory.filter(i=>i.name==='Ren’s signed order').length,1);
  }
});

test('Numbered recorded clue review is read-only in every expanded, preset and generated adventure',async()=>{
  const {byPreset,buildCustomWorld,CUSTOM_GENRES}=await import('../lib/custom.js');
  const {authored}=await import('../lib/authored.js');
  const worlds=[
    ...Object.entries(authored).map(([id,w])=>({w,identity:{world:id}})),
    ...Object.entries(byPreset).map(([id,w])=>({w,identity:{world:id}})),
    ...CUSTOM_GENRES.map(genre=>{
      const custom={genre,setting:'Amber Record',hero:'Arin',companion:'Tess'};
      const w=buildCustomWorld(custom);return {w,identity:{world:w.id,custom}};
    }),
  ];
  assert.equal(worlds.length,29);
  for(const {w,identity:spec} of worlds){
    const identity={...spec,key:key()};
    const load=async()=> (await post('/api/campaign',identity)).data;
    let d=await load();
    const send=async message=>{
      const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});
      assert.equal(r.status,200,w.id+': '+message);return d=r.data;
    };
    const check=async(message,pattern)=>{
      const before=structuredClone(d.state);await send(message);
      assert.deepEqual(d.state,before,w.id+': '+message);
      assert.match(d.narration,pattern,w.id+': '+message);
      return d.narration;
    };
    assert.deepEqual(d.director.evidenceRecords,[]);
    await check('Review clue 1',/not been recorded/);
    for(let i=0;i<8&&d.state.clues.length<2;i++)await send(d.director.options[0]);
    assert.equal(d.state.clues.length,2,w.id);
    assert.deepEqual(d.director.evidenceRecords.map(r=>r.number),[1,2]);
    const [first,second]=d.state.clues;
    const [a,b]=d.director.evidenceRecords;
    for(const cmd of ['Review clue 1','Review '+a.title,'Remind me about '+a.title]){
      const msg=await check(cmd,/Clue 1/);assert.ok(msg.includes(first));assert.ok(!msg.includes(second));
    }
    const msg=await check('What did I learn from '+b.title+'?',/Clue 2/);
    assert.ok(msg.includes(second));assert.ok(!msg.includes(first));
    const unseen=await check('Review clue 3',/not been recorded/);
    assert.ok(!unseen.includes(Object.values(w.clues)[2].text));
    await check('Review the weather forecast',/no recorded clue matching/);
    d=await load();const afterReload=await check('Review clue #2',/Clue 2/);
    assert.ok(afterReload.includes(second));
    const list=await check('Review my evidence',/Clue 1.*Clue 2/s);
    assert.ok(list.includes(first)&&list.includes(second));
    for(let i=0;i<14&&!d.state.ending;i++)await send(d.director.options[0]);
    assert.ok(d.state.ending,w.id+': '+d.narration);
    const completed=await check('Review clue 1',/Clue 1/);
    assert.ok(completed.includes(first));assert.ok(!completed.includes(second));
  }
});

test('Review at an unexamined object cannot discover it; shared clue aliases ask for a number',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  for(const genre of ['Isekai','Mystery']){
    const custom={genre,setting:'Amber Gate',hero:'Arin',companion:'Tess'};
    const w=buildCustomWorld(custom),identity={world:w.id,key:key(),custom};
    let d=(await post('/api/campaign',identity)).data;
    const send=async message=>{
      const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);return d=r.data;
    };
    await send(d.director.options[0]);await send(d.director.options[0]);
    assert.equal(d.state.clues.length,1);const before=structuredClone(d.state);
    const next=Object.values(w.clues)[1];
    await send(genre==='Isekai'?'Review the quest board':'Review the purchase records');
    assert.match(d.narration,/no recorded clue matching/);assert.deepEqual(d.state,before);
    assert.ok(!d.narration.includes(next.text));
    await send(d.director.options[0]);assert.equal(d.state.clues.length,2);
    if(genre==='Mystery'){
      const snapshot=structuredClone(d.state);await send('Review the receipt');
      assert.match(d.narration,/Which recorded clue.*Clue 1.*Clue 2/s);assert.deepEqual(d.state,snapshot);
      assert.ok(!d.narration.includes(d.state.clues[0]));assert.ok(!d.narration.includes(d.state.clues[1]));
    }
  }
});

test('Generated Isekai guild affiliation is a reversible choice with a badge, standing and four ending consequences',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const custom={genre:'Isekai',setting:'Amber Gate',hero:'Arin',companion:'Tess',goal:'return to Earth'};
  const w=buildCustomWorld(custom);
  const ask='Ask your companion about joining the guild';
  for(const path of ['member','independent'])for(const end of ['a','b']){
    const identity={world:w.id,key:key(),custom};
    const load=async()=> (await post('/api/campaign',identity)).data;
    let d=await load();
    const send=async message=>{
      const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);return d=r.data;
    };
    const unchanged=async(message,pattern)=>{
      const before=structuredClone(d.state);await send(message);
      assert.deepEqual(d.state,before,message);
      if(pattern)assert.match(d.narration,pattern,message);
    };
    const affiliation=()=>d.state.guildAffiliation;
    const badge=()=>d.state.inventory.filter(i=>i.name==='Guild member badge');
    const standing=()=>d.state.factions.find(f=>f.name==='Adventurers’ Guild')?.standing;
    assert.equal(affiliation(),undefined);assert.equal(badge().length,0);
    assert.ok(d.director.options.includes(ask));assert.ok(!d.director.options.includes('Join the guild'));
    await unchanged('Can I go home?',/No safe way back/);
    await unchanged('What happened to the missing heroes?',/have not checked the quest records/);
    assert.doesNotMatch(d.narration,/strength was fed|sacrifice/);
    await unchanged('Is the gate open?',/not examined the summoning circle/);
    await unchanged('Join the guild',/Read the quest board/);
    await send(ask);assert.match(d.narration,/first person I escorted/);assert.equal(d.state.turn,0);
    d=await load();await unchanged('Why?',/thought a title meant/);
    await send(d.director.options[0]);await send(d.director.options[0]);
    await unchanged('Join the guild',/Read the quest board/);
    await send(d.director.options[0]);assert.equal(d.state.clues.length,2);
    await unchanged('Did the heroes return home?',/quest board records.*did not return/);
    await unchanged('Show my stats');await unchanged('Are they alive?',/fate is still unknown/);
    await unchanged('Ask Tess if I can go home',/Tess says.*designed to keep people here/);
    await unchanged('Ask Tess how we can get home',/Tess says.*safe way back/);
    await unchanged('Has the gate opened?',/gate itself has not yet been fully examined/);
    await unchanged('Did we break the seal?',/gate itself has not yet been fully examined/);
    assert.ok(d.director.options.includes('Join the guild')&&d.director.options.includes('Stay independent'));
    for(const cmd of ['Should I join the guild?','Join the guild?','Join the guild after I rest','Join the guild; Rest','Do not join the guild','Stay independent and then Rest','Leave the guild']){
      await unchanged(cmd);
      assert.equal(affiliation(),undefined);
    }
    if(path==='independent'){
      const untouched=structuredClone(d.state);await send('Stay independent');
      assert.equal(affiliation(),'independent');assert.equal(d.state.turn,untouched.turn+1);
      assert.equal(standing(),0);assert.equal(badge().length,0);assert.deepEqual(d.state.stats,untouched.stats);
      await unchanged('Stay independent',/independent adventurer/);
    }
    const before=structuredClone(d.state);
    await send('Join the guild');assert.equal(affiliation(),'member');
    assert.equal(d.state.turn,before.turn+1);assert.deepEqual(d.state.stats,before.stats);
    assert.deepEqual(d.state.clues,before.clues);assert.deepEqual(d.state.quests,before.quests);
    assert.deepEqual(badge(),[{name:'Guild member badge',qty:1}]);assert.equal(standing(),1);
    await unchanged('Join the guild',/registered guild member/);
    d=await load();await unchanged('Am I a guild member?',/registered guild member/);
    await unchanged('Why?',/place on the roster/);
    await send('Leave the guild');assert.equal(affiliation(),'independent');assert.equal(standing(),0);assert.equal(badge().length,0);
    await unchanged('Stay independent',/independent adventurer/);
    if(path==='member')await send('Join the guild');
    assert.equal(affiliation(),path);assert.equal(standing(),path==='member'?1:0);
    assert.equal(badge().length,path==='member'?1:0);
    await send(d.director.options[0]);assert.equal(d.state.clues.length,3);
    await unchanged('What happened to the missing heroes?',/still need the evidence at the gate/);
    await send(d.director.options[0]);assert.equal(d.state.location,'Sealed Gate');
    await unchanged(path==='member'?'Leave the guild':'Join the guild',/Return to the Guild Hall/);
    await send(d.director.options[0]);assert.equal(d.state.clues.length,4);
    await unchanged('Did we break the seal?',/has not been broken/);
    await unchanged('Are the heroes alive?',/does not establish their individual whereabouts or survival/);
    await unchanged('Go home',/Nobody has established a safe way back/);
    await unchanged('Can I return to Earth?',/Nobody has established a safe way back/);
    const final=structuredClone(d.state);
    await send(w.finale.options[end==='a'?0:1].message);
    assert.equal(d.state.location,'Guild Hall');assert.equal(d.state.previousLocation,'l3');
    assert.equal(d.state.timeline.at(-1).location,'l2');
    assert.equal(d.state.ending.id,end);assert.equal(d.state.turn,final.turn+1);
    assert.equal(affiliation(),path);assert.deepEqual(d.state.clues,final.clues);
    const ending=path==='member'?(end==='a'?/member badge.*missing heroes/s:/duty of reporting every future summons/):
      (end==='a'?/independent traveler.*without claiming you/s:/right to refuse the guild’s roster/);
    assert.match(d.narration,ending);
    d=await load();await unchanged('Join the guild',/chapter has ended/);
    assert.equal(affiliation(),path);
    await unchanged('Review the gate record',end==='a'?/summoning ended.*no safe return portal/is:/broke the seal.*gate remains shut/is);
    await unchanged('Did we break the seal?',end==='a'?/does not record breaking the physical seal/:/broke the seal with the guild/);
    d=await load();await unchanged('Show my stats');await unchanged('Did we break it?',end==='a'?/does not record breaking/:/broke the seal/);
    await unchanged('Did the heroes return home?',end==='a'?/does not establish.*returned home/:/not evidence that the people themselves arrived safely/);
    d=await load();await unchanged('Show my stats');await unchanged('Are they alive?',end==='a'?/does not establish/:/whereabouts remain unconfirmed/);
    await unchanged('Can I go home?',end==='a'?/does not record you going home/:/No safe route/);
    await unchanged('Can I leave this world?',end==='a'?/does not record you going home/:/No safe route/);
    await unchanged('Did we break it?',/Which object do you mean/);
    assert.match(d.director.gateRecord.home,/not record you going home|No safe route/);
  }
  // Reused preset Isekai worlds have separate authored story arcs.
  let d=(await open(key(),'p4')).data;assert.ok(!d.director.options.includes(ask));assert.equal(d.state.guildAffiliation,undefined);
});

test('Ordinary sparring reports the actual capped damage, odds and current readiness for every root',async()=>{
  const {resolveOrdinarySparring,ordinarySparProfile}=await import('../lib/qi-sparring.js');
  const {interpret}=await import('../lib/intent.js');
  const world={id:'h',setting:'Azure Sect — Testing Plaza'};
  for(const rootPath of ['fire','dual','wood','earth','metal',undefined]){
    const fresh=()=>({rootPath,clues:[],location:world.setting,progression:{level:1,realm:'Body Tempering — Stage 1'},stats:{hp:2,hpMax:100,qi:80,qiMax:100,energy:4,energyMax:100,xp:0}});
    for(const roll of [1,11,12,20])for(const shield of [false,true]){
      const s=fresh();if(shield)s.trainingShield=true;
      const p=ordinarySparProfile(world,s);
      assert.equal(p.chance,45);assert.equal(p.threshold,12);assert.equal(p.riskHp,shield?0:2);assert.equal(p.blockedBy,null);
      const d=resolveOrdinarySparring(world,s,interpret('Spar'),()=>roll);
      assert.equal(d.resolved,true);assert.deepEqual(d.check,{total:roll,dc:12});
      assert.equal(s.stats.energy,0);assert.equal(s.stats.qi,80);
      assert.equal(s.stats.xp,roll>=12?2:0);assert.equal(s.stats.hp,roll>=12||shield?2:0);
      assert.equal(Boolean(s.trainingShield),shield&&roll>=12);
      assert.equal(s.progression.level,1);
      assert.match(d.narration,roll>=12?/gain 2 XP/:shield?/no damage/:/lose 2 HP/);
      assert.doesNotMatch(d.narration,/lose 6 HP/);
    }
    for(const [alter,reason] of [[s=>s.stats.hp=0,/HP is 0/],[s=>s.stats.energy=3,/4 energy/],[s=>s.location='Sect Archive',/effigy is at the Testing Plaza/]]){
      const s=fresh();alter(s);const before=structuredClone(s);
      const r=resolveOrdinarySparring(world,s,interpret('Spar normally'),()=>{throw Error('no roll on block');});
      assert.match(r.narration,reason);assert.equal(r.resolved,false);assert.deepEqual(s,before);
      assert.match(ordinarySparProfile(world,s).blockedBy,reason);
    }
    const s=fresh(),before=structuredClone(s);
    for(const cmd of ['Can I spar?','What are the odds of ordinary sparring?','Spar?','Spar normally; Rest','Spar normally after I rest','Do not spar','Spar with Lin']){
      const r=resolveOrdinarySparring(world,s,interpret(cmd),()=>{throw Error('no roll on plan');});
      assert.equal(r.resolved,false,cmd);assert.deepEqual(s,before);assert.match(r.narration,/45% chance.*current HP.*2 HP.*No action taken/s);
    }
    assert.equal(resolveOrdinarySparring(world,s,interpret('Practice footwork with the training effigy')),undefined);
    assert.equal(resolveOrdinarySparring(world,s,interpret('Spar with Qi')),undefined);
  }
});

test('Simple ordinary spar commands work on all six live local campaign roots with exact-once receipts',async()=>{
  for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal']){
    const k=key();let d=(await open(k,world)).data;
    const send=async(message,id=requestId())=>{
      const r=await post('/api/story',{world,key:k,revision:d.revision,message,requestId:id});
      assert.equal(r.status,200,message);return d=r.data;
    };
    const start=structuredClone(d.state);
    assert.equal(start.cultivation.effigy.ordinarySparring.chance,45);
    await send('Can I spar?');assert.deepEqual(d.state,start);assert.match(d.narration,/45% chance/);
    await send('Go to Sect Archive');const away=structuredClone(d.state);
    await send('Spar normally');assert.deepEqual(d.state,away);assert.match(d.narration,/effigy is at the Testing Plaza/);
    await send('Go to Testing Plaza');
    if(world==='h-dual'||world==='h-earth')await send(world==='h-dual'?'Use Stillwater Veil':'Use Stonepress Form');
    const before=structuredClone(d.state),id=requestId(),revision=d.revision;
    await send('Spar without Qi',id);const after=structuredClone(d.state);
    assert.equal(after.turn,before.turn+1);assert.equal(after.stats.energy,before.stats.energy-4);assert.equal(after.stats.qi,before.stats.qi);
    assert.equal(after.stats.xp,before.stats.xp+(d.check.total>=12?2:0));
    assert.equal(after.stats.hp,before.stats.hp-(d.check.total<12&&!before.trainingShield?6:0));
    assert.deepEqual(after.progression,before.progression);assert.deepEqual(after.clues,before.clues);
    const retry=await post('/api/story',{world,key:k,revision,message:'Spar without Qi',requestId:id});
    assert.equal(retry.status,200);assert.deepEqual(retry.data.state,after);assert.deepEqual(retry.data.check,d.check);
    d=(await open(k,world)).data;assert.deepEqual(d.state,after);
  }
});

test('Generated Isekai guild contact gives distinct, local advice and remembers its conversation',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  for(const setting of ['Contact Library 0','Contact Library 1','Contact Library 4']) {
    const custom={genre:'Isekai',setting,hero:'Arin',companion:'Tess'};
    const w=buildCustomWorld(custom),name=w.npcs.inf.name,identity={world:w.id,key:key(),custom};
    const load=async()=> (await post('/api/campaign',identity)).data;
    let d=await load();
    const send=async(message,pattern)=>{
      const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);d=r.data;
      if(pattern)assert.match(d.narration,pattern,message);
      return d;
    };
    const noCost=async(message,pattern)=>{
      const before=structuredClone(d.state);await send(message,pattern);
      const after=structuredClone(d.state);delete before.conversation;delete after.conversation;
      assert.deepEqual(after,before,message);
    };
    const contactAsk='Ask the guild contact about membership';
    await noCost(contactAsk,/at the Guild Hall/);
    await noCost('Ask the clerk about the guild',/at the Guild Hall/);
    assert.equal(d.state.conversation,undefined);
    await send(d.director.options[0]);await send(d.director.options[0]);
    assert.equal(d.state.location,'Guild Hall');
    assert.equal(d.state.clues.length,1);
    assert.ok(d.director.options.includes(contactAsk));
    await noCost(contactAsk,/ordinary member ledger/);
    await noCost('Ask the guild clerk how I can join the guild',/ordinary member ledger/);
    assert.equal(d.state.conversation.person,name);assert.equal(d.state.conversation.topic,'isekai-guild-contact');
    d=await load();await noCost('Why?',/a person’s name, not a title/);
    assert.doesNotMatch(d.narration,new RegExp(w.npcs.vil.name));
    await send('Check the quest board in the Guild Hall');
    await noCost('Ask '+name+' about joining the guild',/unanswered notices/);
    d=await load();await noCost('Ask them what it means',/not a promise of safety/);
    await noCost('What do you think?',/not a promise of safety/);
    await noCost('Ask your companion about joining the guild',/Tess says/);
    await noCost('Why?',/Every missing hero/);
    await noCost('Ask the guild contact about guild membership; Rest',/No action taken/);
    assert.equal(d.state.conversation.person,'Tess');
    await send('Tell the guild contact my goal is to find my sister');
    await send('Tell Tess my goal is to master fire');
    await send('Ask the guild contact what my goal is',/find my sister/i);
    assert.doesNotMatch(d.narration,/master fire/i);
    await send('Ask Tess what my goal is',/master fire/i);
    assert.doesNotMatch(d.narration,/find my sister/i);
    await send('Ask '+name+' about the missing heroes');
    assert.equal(d.state.clues.length,3);
    await noCost(contactAsk,/signed the orders/);
    await send('Join the guild');assert.equal(d.state.guildAffiliation,'member');
    await noCost('Ask the guild contact about the guild badge',/one member badge/);
    d=await load();await noCost('Why?',/ledger is not an oath/);
    await send('Leave the guild');
    await noCost(contactAsk,/returned your badge|independent adventurer/);
    await noCost('Why?',/your name is still yours/);
    await send('Go to Sealed Gate');
    await noCost(contactAsk,/at the Guild Hall/);
    assert.notEqual(d.state.conversation?.person,name);
    await send('Examine the Sealed Gate');
    await send(w.finale.options[1].message);
    assert.equal(d.state.ending.id,'b');
    await noCost(contactAsk,/chapter has ended/);
  }
});

test('Generated Isekai guild contact handles shared names without selecting ambiguous speakers',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  let custom,w;
  for(let i=0;i<50;i++){
    custom={genre:'Isekai',setting:'Shared Guild Name '+i,hero:'Arin',companion:'Guildmaster Pera'};
    w=buildCustomWorld(custom);
    if(w.npcs.inf.name===custom.companion)break;
  }
  assert.equal(w.npcs.inf.name,custom.companion);
  const identity={world:w.id,key:key(),custom};
  let d=(await post('/api/campaign',identity)).data;
  const send=async(message,pattern)=>{
    const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});
    assert.equal(r.status,200,message);d=r.data;if(pattern)assert.match(d.narration,pattern,message);
  };
  await send(d.director.options[0]);await send(d.director.options[0]);await send(d.director.options[0]);
  const before=structuredClone(d.state);
  await send('Ask Guildmaster Pera about guild membership',/Who are you asking/);
  assert.deepEqual(d.state,before);
  await send('Ask the guild contact about membership',/unanswered notices/);
  assert.equal(d.state.conversation,undefined);
  await send('Why?',/Who are you asking/);
  assert.equal(d.state.turn,before.turn);assert.deepEqual(d.state.clues,before.clues);
  await send('Ask your companion about joining the guild',/clerk can register/);
  assert.equal(d.state.conversation,undefined);
  assert.equal(d.state.guildAffiliation,undefined);
});

test('Generated Action rank and practice distinguish proven clearance from skill experience',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const custom={genre:'Action',setting:'Ash Tower Guild',hero:'Arin',companion:'Rex',goal:'climb the tower and reach the top floor'};
  const w=buildCustomWorld(custom);
  for(const path of ['control','endurance','both'])for(const ending of ['a','b']){
    const identity={world:w.id,key:key(),custom};
    const load=async()=> (await post('/api/campaign',identity)).data;
    let d=await load();
    const send=async(message,pattern)=>{
      const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);d=r.data;if(pattern)assert.match(d.narration,pattern,message);
    };
    const unchanged=async(message,pattern)=>{
      const before=structuredClone(d.state);await send(message,pattern);assert.deepEqual(d.state,before,message);
    };
    await unchanged('What is my true rank?',/Public rank: Rank 1.*Verified rank: Not yet verified/s);
    assert.equal(d.state.hunterRank.registered,'Rank 1');
    assert.equal(d.state.hunterRank.verified,'Not yet verified');
    await unchanged('Can I climb the tower?',/Rank 1 permits supervised assignments, not tower entry/);
    await unchanged('Did I fight the duel?',/No final duel has taken place/);
    await unchanged('Did the council rule?',/No council review or ruling/);
    assert.doesNotMatch(d.narration,/stripped|overnight/);
    await unchanged('Practice control',/Test your strength/);
    await send(d.director.options[0]);await send(d.director.options[0]);
    await unchanged('Practice endurance',/Test your strength/);
    await send(d.director.options[0]);
    assert.equal(d.state.clues.length,2);assert.equal(d.state.location,'Training Floor');
    assert.ok(d.director.options.includes('Practice control')&&d.director.options.includes('Practice endurance'));
    await unchanged('What is my actual rank?',/Above Rank 1; exact rank unverified/);
    await unchanged('Show my stats',/Public rank: Rank 1.*Verified rank: Above Rank 1/s);
    const beforeTalk=structuredClone(d.state);
    await send('Ask Rex about training',/Rex says/);
    assert.equal(d.state.conversation.topic,'action-training');
    assert.deepEqual(d.state.stats,beforeTalk.stats);assert.equal(d.state.turn,beforeTalk.turn);
    d=await load();await unchanged('Why?',/does not make the guild’s altered record true/);
    for(const cmd of ['Should I practice control?','Practice control?','Practice endurance after I rest','Practice control; Rest','Do not practice endurance'])await unchanged(cmd,/No action taken/);
    for(const kind of (path==='both'?['control','endurance']:[path])){
      const before=structuredClone(d.state);
      await send('Practice '+kind,/\+1 XP.*−3 energy/);
      assert.equal(d.state.actionTraining[kind],true);
      assert.equal(d.state.turn,before.turn+1);assert.equal(d.state.stats.energy,before.stats.energy-3);
      assert.equal(d.state.stats.xp,before.stats.xp+1);assert.equal(d.state.stats.hp,before.stats.hp);
      assert.deepEqual(d.state.hunterRank,before.hunterRank);assert.deepEqual(d.state.clues,before.clues);
      await unchanged('Practice '+kind,/already completed/);
      assert.ok(!d.director.options.includes('Practice '+kind));
      d=await load();assert.equal(d.state.actionTraining[kind],true);
    }
    await unchanged('Show my training record',/Practice record/);
    await send(d.director.options[0]);await send(d.director.options[0]);
    assert.equal(d.state.location,'Vault');
    await unchanged('Practice control',/Training Floor|already completed/);
    await send(d.director.options[0]);
    assert.equal(d.state.clues.length,4);assert.equal(d.state.hunterRank.registered,'Rank 1');assert.equal(d.state.hunterRank.verified,'Rank 3');
    await unchanged('What is my true rank?',/Public rank: Rank 1.*Verified rank: Rank 3/s);
    await unchanged('Can I climb the tower?',/verifies Rank 3, but the public board still shows Rank 1/);
    await unchanged('Ask Rex if I can climb the tower',/Rex says.*Finish resolving the case/);
    await unchanged('Did I win the duel?',/No final duel has taken place/);
    await unchanged('Did the council take the key?',/no council ruling has been made/);
    if(ending==='a')await send('Go to Training Floor');
    await send(w.finale.options[ending==='a'?0:1].message);
    assert.equal(d.state.ending.id,ending);assert.equal(d.state.hunterRank.registered,'Rank 3');
    assert.equal(d.state.hunterRank.verified,'Rank 3');
    if(path!=='endurance')assert.match(d.narration,/control drill/);
    if(path!=='control')assert.match(d.narration,/endurance drill/);
    d=await load();await unchanged('Practice endurance',/chapter has ended/);
    await unchanged('Review the hunter case',/no tower floor was entered or cleared/);
    await unchanged('Did I win the duel?',ending==='a'?/fought the short public duel.*does not record a knockout/:/No duel took place/);
    await unchanged('Did the council take the key?',ending==='a'?/no recorded council ruling or removal/:/stripped the person responsible of the key/);
    d=await load();await unchanged('Show my stats');await unchanged('Did they take it?',ending==='a'?/no recorded council ruling/:/stripped the person responsible/);
    await unchanged('Can I climb the tower?',/Rank 3 qualifies.*no tower floor was entered or cleared/);
    await unchanged('Did I clear the tower?',/no tower floor was entered or cleared/);
    await unchanged('Climb the tower',/no tower floor was entered or cleared/);
    await unchanged('Did they take it?',/Which item do you mean/);
    assert.match(d.director.hunterCase.tower,/no tower floor/);
  }
  const preset=(await open(key(),'p6')).data;
  assert.equal(preset.state.hunterRank.registered,'Rank 0');assert.ok(!preset.director.options.includes('Practice control'));
});

test('Generated Action drills gate cost and never replay a paid drill',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const {resolveActionTraining,actionTrainingChoices}=await import('../lib/action-training.js');
  const {interpret}=await import('../lib/intent.js');
  const custom={genre:'Action',setting:'Practice Gate',hero:'Arin',companion:'Rex'};
  const w=buildCustomWorld(custom);
  const fresh=()=>({clues:['board','strength'],location:'l2',stats:{hp:100,energy:3,xp:2}});
  for(const [change,pattern] of [[s=>s.stats.hp=0,/HP is 0/],[s=>s.stats.energy=2,/need 3 energy/],[s=>s.location='l3',/Training Floor/]]){
    const s=fresh();change(s);const before=structuredClone(s);
    assert.ok(!actionTrainingChoices(w,s).includes('Practice control'));
    const r=resolveActionTraining(w,s,interpret('Practice control'),()=>{throw Error('blocked drill spent turn');});
    assert.equal(r.resolved,false);assert.match(r.narration,pattern);assert.deepEqual(s,before);
  }
  const s=fresh(),out=resolveActionTraining(w,s,interpret('Train precision on the Training Floor'),narration=>({narration,resolved:true}));
  assert.equal(out.resolved,true);assert.equal(s.stats.energy,0);assert.equal(s.actionTraining.control,true);
  assert.equal(s.stats.xp,3);assert.equal(s.stats.hp,100);
  const identity={world:w.id,key:key(),custom};
  let d=(await post('/api/campaign',identity)).data;
  for(let i=0;i<3;i++){
    d=(await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message:d.director.options[0]})).data;
  }
  const receipt={...identity,revision:d.revision,requestId:requestId(),message:'Practice endurance'};
  const paid=await post('/api/story',receipt),retry=await post('/api/story',receipt);
  assert.equal(paid.status,200);assert.equal(retry.status,200);
  assert.deepEqual(retry.data.state,paid.data.state);
  assert.equal(paid.data.state.stats.energy,d.state.stats.energy-3);
  assert.equal(paid.data.state.stats.xp,d.state.stats.xp+1);
  assert.equal(paid.data.state.turn,d.state.turn+1);
});

test('Generated Supernatural guardian preparation accounts for the charm and preserves the guardian’s choice',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const custom={genre:'Supernatural',setting:'Silver Willow',hero:'Arin',companion:'Tess'};
  const w=buildCustomWorld(custom);
  for(const plan of ['charm','refuge','none'])for(const end of ['a','b']){
    const identity={world:w.id,key:key(),custom};
    const load=async()=> (await post('/api/campaign',identity)).data;
    let d=await load();
    const send=async(message,pattern)=>{
      const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);d=r.data;if(pattern)assert.match(d.narration,pattern,message);
    };
    const unchanged=async(message,pattern)=>{
      const before=structuredClone(d.state);await send(message,pattern);assert.deepEqual(d.state,before,message);
    };
    await unchanged('Where did I get the charm?',/No usable shrine charm/);
    assert.doesNotMatch(d.narration,/damaged charms|calm the guardian/);
    await unchanged('Prepare a spare shrine charm',/Inspect the shrine/);
    await unchanged('Can I tame the guardian?',/No capture, forced binding/);
    assert.doesNotMatch(d.narration,/frightened guardian|person behind the attacks/);
    await unchanged('What happened to the guardian?',/role is not yet established/);
    for(let i=0;i<4;i++)await send(d.director.options[0]);
    assert.equal(d.state.clues.length,3);assert.equal(d.state.location,'Forest Path');
    assert.ok(d.director.options.includes('Prepare a spare shrine charm')&&d.director.options.includes('Mark a quiet refuge'));
    const beforeTalk=structuredClone(d.state);
    await send('Ask your companion about the guardian plan',/Tess says/);
    assert.equal(d.state.conversation.topic,'guardian-plan');assert.equal(d.state.turn,beforeTalk.turn);
    d=await load();await unchanged('Why?',/not a command to obey/);
    for(const cmd of ['Should I prepare a spare shrine charm?','Prepare a spare shrine charm after I rest','Mark a quiet refuge; Rest','Do not mark a quiet refuge'])await unchanged(cmd,/No action taken/);
    if(plan!=='none'){
      const before=structuredClone(d.state);
      await send(plan==='charm'?'Prepare a spare shrine charm':'Mark a quiet refuge');
      assert.equal(d.state.guardianPlan,plan);assert.equal(d.state.turn,before.turn+1);assert.deepEqual(d.state.stats,before.stats);
      assert.deepEqual(d.state.clues,before.clues);
      assert.equal(d.state.inventory.filter(i=>i.name==='Prepared shrine charm').length,plan==='charm'?1:0);
      d=await load();await unchanged('Mark a quiet refuge',/already chose/);
      assert.ok(!d.director.options.includes('Prepare a spare shrine charm'));
    }
    await send(d.director.options[0]);assert.equal(d.state.location,'Bone Market');
    if(plan==='none')await unchanged('Prepare a spare shrine charm',/Forest Path/);
    await send(d.director.options[0]);assert.equal(d.state.clues.length,4);
    await unchanged('What happened to the guardian?',/frightened guardian/);
    await unchanged('Show my stats');d=await load();
    await unchanged('Can I bind it?',/No capture, forced binding/);
    await unchanged('Bind the guardian with the charm',/No capture, forced binding/);
    await unchanged('Ask Tess if I can bind the guardian',/Tess says.*No capture, forced binding/);
    await unchanged('Did the villagers arrest the culprit?',/No public accusation or hearing/);
    const final=structuredClone(d.state);
    await send(w.finale.options[end==='a'?0:1].message);
    assert.equal(d.state.ending.id,end);assert.equal(d.state.turn,final.turn+1);assert.deepEqual(d.state.clues,final.clues);
    assert.equal(d.state.inventory.filter(i=>i.name==='Prepared shrine charm').length,0);
    assert.equal(d.state.location,end==='a'?'Village Shrine':'Forest Path');
    if(end==='a')assert.match(d.narration,/receipt.*villagers/s);
    else assert.match(d.narration,/guardian.*choose/s);
    if(plan==='charm')assert.match(d.narration,/prepared charm/);
    if(plan==='refuge')assert.match(d.narration,/quiet refuge/);
    if(plan!=='charm' && end==='b')assert.match(d.narration,/spare charm/);
    d=await load();await unchanged('Show my guardian plan',/chapter has ended/);
    assert.equal(d.state.guardianPlan,plan==='none'?undefined:plan);
    await unchanged('Review the guardian case',end==='a'?/retreated unpursued/:/chose to walk back toward the shrine/);
    await unchanged('Did I catch the guardian?',/No capture, forced binding/);
    await unchanged('Was the culprit punished?',end==='a'?/No later hearing or punishment/:/No hearing or verdict/);
    await unchanged('What happened to '+w.npcs.vil.name+'?',end==='a'?/No later hearing or punishment/:/No hearing or verdict/);
    await unchanged('What happened to the guardian?',end==='a'?/retreated unpursued/:/chose to walk back/);
    d=await load();await unchanged('Show my stats');await unchanged('Is it mine?',/No capture, forced binding/);
    await unchanged('Show my guardian plan',/chapter has ended/);
    await unchanged('Is it mine?',/Which creature do you mean/);
    assert.ok(d.director.guardianCase.binding.includes('No capture'));
  }
  const preset=(await open(key(),'p10')).data;
  assert.ok(!preset.director.options.includes('Prepare a spare shrine charm'));
});

test('Generated Supernatural prepared charm has an exact-once receipt and one ending use',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const custom={genre:'Supernatural',setting:'Lantern Creek',hero:'Arin',companion:'Tess'};
  const w=buildCustomWorld(custom),identity={world:w.id,key:key(),custom};
  let d=(await post('/api/campaign',identity)).data;
  for(let i=0;i<4;i++)d=(await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message:d.director.options[0]})).data;
  const receipt={...identity,revision:d.revision,requestId:requestId(),message:'Prepare a spare shrine charm'};
  const first=await post('/api/story',receipt),retry=await post('/api/story',receipt);
  assert.equal(first.status,200);assert.equal(retry.status,200);assert.deepEqual(first.data.state,retry.data.state);
  assert.deepEqual(first.data.state.inventory.filter(i=>i.name==='Prepared shrine charm'),[{name:'Prepared shrine charm',qty:1}]);
  assert.equal(first.data.state.turn,d.state.turn+1);d=first.data;
  for(let i=0;i<2;i++)d=(await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message:d.director.options[0]})).data;
  const ending={...identity,revision:d.revision,requestId:requestId(),message:'Calm the guardian with the shrine charm'};
  const settled=await post('/api/story',ending),settledRetry=await post('/api/story',ending);
  assert.equal(settled.status,200);assert.equal(settledRetry.status,200);assert.deepEqual(settled.data.state,settledRetry.data.state);
  assert.equal(settled.data.state.location,'Forest Path');assert.equal(settled.data.state.ending.id,'b');
  assert.equal(settled.data.state.inventory.filter(i=>i.name==='Prepared shrine charm').length,0);
  assert.equal(settled.data.state.turn,d.state.turn+1);
});

test('Generated shop stock is not silently acquired and each preparation has a real inventory and ending payoff',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const custom={genre:'Slice of Life',setting:'Willow Lantern Market',hero:'Ari',companion:'Tess'};
  const w=buildCustomWorld(custom),recover='Recover the marked stock',hold='Ask the market steward to hold the stock';
  for(const plan of ['recovered','held','none'])for(const end of ['a','b']){
    const identity={world:w.id,key:key(),custom};
    const load=async()=> (await post('/api/campaign',identity)).data;
    let d=await load();
    const send=async(message,pattern)=>{
      const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);d=r.data;if(pattern)assert.match(d.narration,pattern,message);
    };
    const unchanged=async(message,pattern)=>{
      const before=structuredClone(d.state);await send(message,pattern);assert.deepEqual(d.state,before,message);
    };
    await unchanged('Do I have the stolen stock?',/No recovered shop stock/);
    assert.doesNotMatch(d.narration,/false wall|market steward/);
    await unchanged(recover,/Find the hidden stock first/);
    await unchanged(hold,/Find the hidden stock first/);
    await unchanged('Cook a budget tasting dish',/Locate the hidden stock first/);
    await send('Check the ingredients');assert.equal(d.state.clues.length,1);
    for(let i=0;i<10&&d.state.clues.length<4;i++){
      if(d.state.clues.length===3&&d.state.location==='Storeroom')await send('Check the stock');
      else await send(d.director.options[0]);
    }
    assert.equal(d.state.clues.length,4);assert.equal(d.state.location,'Storeroom');
    assert.ok(d.director.options.includes(recover)&&d.director.options.includes(hold));
    await unchanged('Do I have the stolen stock?',/located, not recovered/);
    const original=structuredClone(d.state);
    await send('Ask your companion about the stock',/Tess says.*tomorrow/s);
    assert.equal(d.state.turn,original.turn);assert.equal(d.state.conversation.topic,'shop-stock');
    d=await load();await unchanged('Why?',/not a second batch/);
    await send('Go to Morning Market');
    await unchanged(recover,/Return to the Storeroom/);
    await send('Go to Storeroom');
    for(const probe of [recover+'?',hold+' after I rest',recover+'; Rest','Do not '+recover.toLowerCase(),"Recover my friend's stock",hold+' and then Rest'])await unchanged(probe);
    if(plan!=='none'){
      const before=structuredClone(d.state);
      const receipt={...identity,revision:d.revision,requestId:requestId(),message:plan==='recovered'?recover:hold};
      const paid=await post('/api/story',receipt),retry=await post('/api/story',receipt);
      assert.equal(paid.status,200);assert.equal(retry.status,200);assert.deepEqual(paid.data.state,retry.data.state);d=paid.data;
      assert.equal(d.state.shopStockPlan,plan);assert.equal(d.state.turn,before.turn+1);
      assert.deepEqual(d.state.stats,before.stats);assert.deepEqual(d.state.clues,before.clues);
      const item=plan==='recovered'?'Recovered shop stock':'Market custody receipt';
      assert.deepEqual(d.state.inventory.filter(i=>i.name===item),[{name:item,qty:1}]);
      d=await load();await unchanged(plan==='recovered'?hold:recover,/already arranged/);
      await unchanged('Do I have the stolen stock?',plan==='recovered'?/one recovered batch/i:/steward is holding/i);
    }
    const kind=plan==='none'?null:plan==='held'?'budget':'signature';
    const command=kind==='budget'?'Cook a budget tasting dish':'Practice the signature dish';
    await unchanged(command,/Return to the Shop Kitchen/);
    if(kind){
      assert.ok(d.director.options.includes('Go to Shop Kitchen'));
      await send('Go to Shop Kitchen');
      assert.ok(d.director.options.includes(command));
      await unchanged('Should I '+command.toLowerCase()+'?',/No action taken/);
      await unchanged(command+'; Rest',/No action taken/);
      await unchanged('Do not '+command.toLowerCase(),/No action taken/);
      const before=structuredClone(d.state);
      const input={...identity,revision:d.revision,requestId:requestId(),message:command};
      const paid=await post('/api/story',input),retry=await post('/api/story',input);
      assert.equal(paid.status,200);assert.equal(retry.status,200);assert.deepEqual(paid.data.state,retry.data.state);d=paid.data;
      const t=d.state.shopTasting;assert.equal(t.id,kind);assert.equal(d.state.turn,before.turn+1);
      assert.equal(d.state.stats.gold,before.stats.gold-(kind==='budget'?3:6));
      assert.equal(d.state.stats.energy,before.stats.energy-(kind==='budget'?2:4));
      assert.equal(d.state.stats.xp,before.stats.xp+(kind==='budget'?1:2));
      for(const k of ['hp','qi','reputation'])assert.equal(d.state.stats[k],before.stats[k]);
      for(const k of ['inventory','clues','shopStockPlan','ending','quests','progression'])assert.deepEqual(d.state[k],before[k],k);
      d=await load();await unchanged('Review the tasting record',/festival is still ahead/);
      await unchanged(command,/already completed/);
      await unchanged(kind==='budget'?'Practice the signature dish':'Cook a budget tasting dish',/already completed/);
    }
    const before=structuredClone(d.state);
    await send(w.finale.options[end==='a'?0:1].message);
    assert.equal(d.state.ending.id,end);assert.equal(d.state.turn,before.turn+1);assert.equal(d.state.location,'Morning Market');
    assert.equal(d.state.shopStockReturned,true);
    assert.deepEqual(d.state.stats,before.stats);assert.deepEqual(d.state.clues,before.clues);
    assert.equal(d.state.inventory.filter(i=>i.name==='Recovered shop stock').length,0);
    assert.equal(d.state.inventory.filter(i=>i.name==='Market custody receipt').length,plan==='held'?1:0);
    assert.match(d.narration,plan==='recovered'?/batch you recovered/:plan==='held'?/custody receipt/:/checks your shop’s mark/);
    assert.match(d.narration,end==='a'?/share a stall.*split/s:/shop’s name.*orders/s);
    if(kind==='budget')assert.match(d.narration,end==='a'?/budget broth notes to agree/:/budget broth notes to plan/);
    if(kind==='signature')assert.match(d.narration,end==='a'?/practiced serving order/:/rehearsed seasoning/);
    d=await load();await unchanged('Show my shop stock',/returned to the kitchen.*chapter has ended/s);
    await unchanged('Review the tasting record',/chapter is complete/);
  }
  const preset=(await open(key(),'p7')).data;assert.ok(!preset.director.options.includes(recover));
});

test('Generated Historical witness distinguishes household silk from its wearer and controls public testimony',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const custom={genre:'Historical',setting:'Jade Lantern Court',hero:'Ari',companion:'Tess'};
  const w=buildCustomWorld(custom),witness=w.npcs.inf.name;
  const publicChoice='Invite the witness to speak at court',privateChoice='Keep the witness account private';
  for(const plan of ['public','private','none'])for(const end of ['a','b']){
    const identity={world:w.id,key:key(),custom};
    const load=async()=> (await post('/api/campaign',identity)).data;
    let d=await load();
    const send=async(message,pattern)=>{
      const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);d=r.data;if(pattern)assert.match(d.narration,pattern,message);
    };
    const unchanged=async(message,pattern)=>{
      const before=structuredClone(d.state);await send(message,pattern);assert.deepEqual(d.state,before,message);
    };
    await unchanged('What does the sleeve prove?',/not established/i);
    assert.doesNotMatch(d.narration,new RegExp(w.npcs.vil.name));
    await unchanged(publicChoice,/Hear the witness first/);
    for(let i=0;i<10&&d.state.clues.length<3;i++){
      await send(d.state.clues.length===2?'Ask the court witness about the sleeve':d.director.options[0]);
    }
    assert.match(d.narration,/silk from .* household|silk from .*’s household/);
    assert.match(d.narration,/did not see who wore it/i);
    await unchanged('Did you see who wore it?',/not who wore it/);
    assert.equal(d.state.clues.length,3);assert.equal(d.state.location,'Garden Pavilion');
    assert.ok(d.director.options.includes(publicChoice)&&d.director.options.includes(privateChoice));
    await unchanged('What does the sleeve prove?',/household.*not who wore it/s);
    const beforeTalk=structuredClone(d.state);
    await send('Ask '+witness+' about the hearing',/I still have to cross the gallery tomorrow/);
    assert.equal(d.state.turn,beforeTalk.turn);assert.equal(d.state.conversation.topic,'court-witness');
    d=await load();await unchanged('Why?',/did not see who wore it/);
    await send('Go to Archive Hall');
    await unchanged('Ask '+witness+' about the hearing',/Garden Pavilion/);
    await unchanged(publicChoice,/Garden Pavilion/);
    await send('Go to Garden Pavilion');
    for(const probe of [publicChoice+'?',privateChoice+' after I rest',publicChoice+'; Rest','Do not '+publicChoice.toLowerCase(),privateChoice+' and then Rest'])await unchanged(probe);
    if(plan!=='none'){
      const before=structuredClone(d.state);
      const receipt={...identity,revision:d.revision,requestId:requestId(),message:plan==='public'?publicChoice:privateChoice};
      const paid=await post('/api/story',receipt),retry=await post('/api/story',receipt);
      assert.equal(paid.status,200);assert.equal(retry.status,200);assert.deepEqual(paid.data.state,retry.data.state);d=paid.data;
      assert.equal(d.state.courtWitnessPlan,plan);assert.equal(d.state.turn,before.turn+1);
      assert.deepEqual(d.state.stats,before.stats);assert.deepEqual(d.state.clues,before.clues);
      const item=plan==='public'?'Witness hearing consent':'Sealed witness account';
      assert.deepEqual(d.state.inventory.filter(i=>i.name===item),[{name:item,qty:1}]);
      d=await load();await unchanged('Why?',plan==='public'?/only what I know/:/not read aloud/);
      await unchanged(plan==='public'?privateChoice:publicChoice,/already agreed/);
    }
    for(let i=0;i<8&&d.state.clues.length<4;i++)await send(d.director.options[0]);
    assert.equal(d.state.clues.length,4);
    const before=structuredClone(d.state);
    await send(w.finale.options[end==='a'?0:1].message);
    assert.equal(d.state.ending.id,end);assert.equal(d.state.turn,before.turn+1);
    assert.equal(d.state.location,end==='a'?'Palace Gallery':'Garden Pavilion');
    assert.deepEqual(d.state.stats,before.stats);assert.deepEqual(d.state.clues,before.clues);
    if(plan==='public')assert.match(d.narration,end==='a'?/chooses to speak before the court/:/chooses to speak in private/);
    if(plan==='private')assert.match(d.narration,end==='a'?/sealed account stays closed/:/Emperor.*sealed account/s);
    if(plan==='none')assert.doesNotMatch(d.narration,/hearing consent|sealed account/);
    d=await load();await unchanged('Show my witness plan',/chapter has ended/);
  }
  const preset=(await open(key(),'p9')).data;assert.ok(!preset.director.options.includes(publicChoice));
});

test('Natural inventory requests report only actual carried items across all world variants without spending a turn',async()=>{
  const {buildCustomWorld,CUSTOM_GENRES}=await import('../lib/custom.js');
  const ids=['h','h-fire','h-dual','h-wood','t','n','a','v','s',...Array.from({length:14},(_,i)=>'p'+(i+1))].map(world=>({world}));
  for(const genre of CUSTOM_GENRES){const custom={genre,setting:'Amber Bag',hero:'Ari',companion:'Tess'};ids.push({world:buildCustomWorld(custom).id,custom});}
  for(const id of ids){
    const identity={...id,key:key()};
    let d=(await post('/api/campaign',identity)).data;
    const initial=structuredClone(d.state);
    const send=async(message,pattern)=>{
      const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);d=r.data;
      if(pattern)assert.match(d.narration,pattern,identity.world+': '+message);
      assert.deepEqual(d.state,initial,identity.world+': '+message);
      assert.equal(d.resolved,false);
      return d.narration;
    };
    const listing=await send('What is in my bag?',/Your inventory/);
    for(const item of initial.inventory)assert.ok(listing.includes(item.name+' ×'+item.qty));
    if(!initial.inventory.length)assert.match(listing,/empty/);
    await send('What am I carrying?',/Your inventory/);
    await send('What is my inventory?',/Your inventory/);
    const item=initial.inventory[0];
    if(item){
      const reply=await send('Do I have a '+item.name+'?',/carrying/);
      assert.ok(reply.includes(item.name+' ×'+item.qty));
      const count=await send('How many '+item.name+' do I have?',/carrying/);
      assert.ok(count.includes(item.name+' ×'+item.qty));
    }
    const missing=await send('Do I have a dragon egg in my inventory?',/not carrying.*dragon egg/i);
    assert.doesNotMatch(missing,/hidden|find it at|unlock/);
    await send('Do I have a moonstone sword?',/not carrying.*moonstone sword/i);
    await send('What is in my bag?; Rest',/Your inventory/);
    d=(await post('/api/campaign',identity)).data;assert.deepEqual(d.state,initial);
  }
});

test('Inventory quantities and named possession reflect actual rewards, consumed preparations, and unrelated questions',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const campaign=key();let d=(await open(campaign,'a')).data;
  const send=async(message,pattern)=>{
    const r=await story(campaign,d.revision,message,{world:'a'});assert.equal(r.status,200);d=r.data;assert.match(d.narration,pattern,message);
  };
  const before=structuredClone(d.state);
  await send('How many ration packs do I have?',/Ration Pack ×2/);assert.deepEqual(d.state,before);
  await send('Is the flashlight in my backpack?',/Flashlight ×1/);assert.deepEqual(d.state,before);
  await send('Do I have food?',/Ration Pack ×2/);assert.deepEqual(d.state,before);
  await send('Do I have a light?',/Flashlight ×1/);assert.deepEqual(d.state,before);
  await send('Do I have a ration pack or a flashlight?',/one item at a time/);assert.deepEqual(d.state,before);

  const h=key();let current=(await open(h)).data;
  const hollow=async(message,pattern)=>{const r=await story(h,current.revision,message);assert.equal(r.status,200);current=r.data;if(pattern)assert.match(current.narration,pattern,message);};
  await hollow('Do I have a duty sheet?',/not carrying.*duty sheet/i);
  await hollow('Ask Jae to check the watch roster');
  const snapshot=structuredClone(current.state);
  await hollow('Do I have Jae’s duty sheet?',/Copy of Jae’s duty sheet ×1/);assert.deepEqual(current.state,snapshot);
  await hollow('Do I have enough energy to train?',/energy/i);assert.doesNotMatch(current.narration,/inventory|not carrying/i);
  await hollow('Do I have a spirit root?',/root/i);assert.doesNotMatch(current.narration,/not carrying/i);
  await hollow('Do I have a duty sheet?; Cultivate',/Copy of Jae’s duty sheet ×1/);
  assert.equal(current.state.turn,snapshot.turn);assert.deepEqual(current.state.inventory,snapshot.inventory);

  const custom={genre:'Supernatural',setting:'Amber Shrine',hero:'Arin',companion:'Tess'},world=buildCustomWorld(custom);
  const identity={world:world.id,key:key(),custom};
  let g=(await post('/api/campaign',identity)).data;
  const go=async(message,pattern)=>{const r=await post('/api/story',{...identity,revision:g.revision,requestId:requestId(),message});assert.equal(r.status,200);g=r.data;if(pattern)assert.match(g.narration,pattern,message);};
  await go('Do I have a shrine charm?',/No usable shrine charm/);
  for(let i=0;i<4;i++)await go(g.director.options[0]);
  await go('Prepare a spare shrine charm');
  await go('How many prepared shrine charms do I have?',/Prepared shrine charm ×1/);
  for(let i=0;i<6&&g.state.clues.length<4;i++)await go(g.director.options[0]);
  await go('Calm the monster with the charm');
  await go('How many prepared shrine charms do I have?',/not carrying.*prepared shrine charms/i);
  assert.ok(g.state.ending);
});

test('Inventory matching is exact-first, quantity-accurate and does not imply permission to use an item',async()=>{
  const {inventoryEntries}=await import('../public/inventory.js');
  const {resolveInventory}=await import('../lib/inventory-query.js');
  const {interpret}=await import('../lib/intent.js');
  const state={inventory:[{name:'Silver Key',qty:1},{name:'silver key',qty:2},{name:'Bronze Key',qty:1},
    {name:'Key',qty:1},{name:'Spent Talisman',qty:0},{name:'Traveler’s Kit',qty:1}]};
  const snapshot=structuredClone(state);
  assert.deepEqual(inventoryEntries(state),[{name:'Silver Key',qty:3},{name:'Bronze Key',qty:1},{name:'Key',qty:1},{name:'Traveler’s Kit',qty:1}]);
  const reply=msg=>resolveInventory(state,interpret(msg))?.narration;
  assert.match(reply('How many silver keys do I have?'),/Silver Key ×3/);
  assert.match(reply('Do I have a key?'),/\*\*Key ×1\*\*/);
  assert.match(reply("Do I have a travellers kit?"),/Traveler’s Kit ×1/);
  assert.match(reply('Do I have a spent talisman?'),/not carrying/);
  assert.doesNotMatch(reply('What is in my bag?'),/Spent Talisman/);
  const ambiguous={...state,inventory:state.inventory.filter(i=>i.name!=='Key')};
  const answer=resolveInventory(ambiguous,interpret('Do I have a key?')).narration;
  assert.match(answer,/More than one carried item.*Silver Key ×3.*Bronze Key ×1/s);
  for(const command of ['Use the key','Hand the key to Jae','Equip the sword','Drop the silver key','Do I have enough energy to train?','Do I have a chance to win?','Do I have a fire spirit root?'])assert.equal(reply(command),undefined,command);
  assert.deepEqual(state,snapshot);
});

test('Afterfall ration sharing is optional, local, remembered, and spends one real pack per recipient',async()=>{
  for(const plan of ['none','tomas','rook','both'])for(const ending of ['escape','salt']){
    const world='a',campaign=key();let d=(await open(campaign,world)).data;
    const send=async(message,pattern,extras={})=>{
      const r=await story(campaign,d.revision,message,{world,...extras});assert.equal(r.status,200,message);d=r.data;
      if(pattern)assert.match(d.narration,pattern,message);
      return d;
    };
    const load=async()=>d=(await open(campaign,world)).data;
    const unchanged=async(message,pattern)=>{const old=structuredClone(d.state);await send(message,pattern);assert.deepEqual(d.state,old,message);};
    const count=()=>d.state.inventory.find(i=>i.name==='Ration Pack')?.qty??0;
    await send('Listen to the recording of the voice');
    assert.ok(d.director.options.includes('Give Tomas a ration'));
    await unchanged('Should I give Tomas a ration?',/your choice/);
    await unchanged('Give Tomas a ration?');
    await unchanged('Give Tomas a ration; Rest',/separate action/);
    await unchanged('Give Rook a ration and then Rest',/separate action/);
    await unchanged('Don’t give Tomas a ration');
    await unchanged('Give Tomas a ration if Rook agrees');
    await unchanged('Give Tomas and Rook a ration');
    await send('Ask Tomas about the ration',/eat last/);
    await send('Ask him why',/eat last/);
    await send('Practice Rook’s hand signals');
    const wanted=plan==='both'?['tomas','rook']:plan==='none'?[]:[plan];
    for(const id of wanted){
      const name=id==='tomas'?'Tomas':'Rook';
      const old=structuredClone(d.state),revision=d.revision,rid=requestId();
      const message=id==='tomas'?'Offer Tomas a ration':'Share one ration pack with Rook';
      await send(message,id==='tomas'?/patients/:/next person on watch/,{requestId:rid});
      assert.equal(d.resolved,true);assert.equal(d.state.turn,old.turn+1);
      assert.equal(count(),(old.inventory.find(i=>i.name==='Ration Pack')?.qty??0)-1);
      for(const k of ['stats','clues','progression','quests','location'])assert.deepEqual(d.state[k],old[k],k);
      const after=structuredClone(d.state);
      const duplicate=await story(campaign,revision,message,{world,requestId:rid});
      assert.equal(duplicate.data.duplicate,true);assert.deepEqual(duplicate.data.state,after);
      await load();
      assert.equal(d.state.afterfallRations[id],true);
      assert.ok(!d.director.options.includes('Give '+name+' a ration'));
      await unchanged('Give '+name+' a ration',/already received/);
      await send('Ask '+name+' about the ration',id==='tomas'?/set your ration aside for the patients/:/remember your ration/);
      await load();await unchanged(id==='tomas'?'Ask him why':'Ask her why',id==='tomas'?/keeping their share/:/empty post/);
      await unchanged('How many ration packs do I have?',count()?new RegExp('Ration Pack ×'+count()):/not carrying/);
      await unchanged('Do I have food?',count()?new RegExp('Ration Pack ×'+count()):/not carrying/);
    }
    await send('Go to Sealed Gate');
    await unchanged('Give Rook a ration',/back at the shelter/);
    for(const line of ['Examine the mud at the gate','Go to Ventilation Corridor','Inspect the vent grates','Go to Evacuation Shelter','Study the radio log','Go to Ventilation Corridor'])await send(line);
    await send(ending==='escape'?'Lead the survivors out through the vent':'Re-salt the clean vent grate');
    assert.equal(d.state.ending.id,ending);assert.equal(count(),2-wanted.length);
    assert.match(d.narration,ending==='escape'?/Two people have fallen behind/:/Rook gives the stop signal/);
    if(wanted.includes('tomas'))assert.match(d.narration,ending==='escape'?/Tomas carries the ration/:/Tomas divides the ration/);
    else assert.doesNotMatch(d.narration,/Tomas (?:carries|divides) the ration/);
    if(wanted.includes('rook'))assert.match(d.narration,ending==='escape'?/Rook passes your ration/:/Rook leaves your ration/);
    else assert.doesNotMatch(d.narration,/Rook (?:passes|leaves) your ration/);
    await load();await unchanged('Show my ration sharing',new RegExp('Still carrying: '+count()+' ration pack'));
    await unchanged('Give Rook a ration',/playthrough has ended/);
  }
});

test('Orion survey tablet never discovers clues, and explicit offline archives preserve recorded evidence on either ending',async()=>{
  const world='s';
  for(const saved of [false,true])for(const brief of [false,true])for(const ending of ['turn','beacon']){
    const campaign=key();let d=(await open(campaign,world)).data;
    const send=async(message,pattern,extras={})=>{
      const r=await story(campaign,d.revision,message,{world,...extras});assert.equal(r.status,200,message);d=r.data;
      if(pattern)assert.match(d.narration,pattern,message);return d;
    };
    const unchanged=async(message,pattern)=>{const old=structuredClone(d.state);await send(message,pattern);assert.deepEqual(d.state,old,message);};
    const load=async()=>d=(await open(campaign,world)).data;
    assert.ok(d.state.inventory.some(i=>i.name==='Survey Tablet'&&i.qty===1));
    await unchanged('Use my survey tablet',/No findings recorded yet/);
    await unchanged('What is on my survey tablet?',/0\/4/);
    await unchanged('Save findings to the survey tablet',/0\/4/);
    await unchanged('Show my tablet backup',/No offline archive/);
    await send('Analyze the signal');
    await unchanged('Check my tablet',/1\/4/);assert.doesNotMatch(d.narration,/99\.8%|attractor/);
    await send('Go to Signal Lab');await send('Run a voiceprint analysis in the lab');
    await unchanged('Open my survey tablet',/2\/4/);assert.doesNotMatch(d.narration,/attractor|no thruster burn/);
    await send('Go to bridge');await send('Check the navigation chart');await send('Go to Cargo Hold');
    // Regression: the broad "survey" investigation tag used to award s4 here.
    for(const probe of ['Check my survey tablet','Inspect the survey tablet','Check my survey tablet after I rest','Check my survey tablet; Rest','Don’t check my survey tablet','Save findings to the survey tablet']){
      await unchanged(probe);assert.doesNotMatch(d.narration,/beacon is an attractor|manifest log shows it emitting/);
      assert.deepEqual(d.state.discovered,['s1','s2','s3']);
    }
    await send('Examine the survey beacons in the cargo hold');
    await unchanged('Read my survey tablet log',/4\/4/);
    assert.ok(d.director.options.includes('Save findings to the survey tablet'));
    for(const probe of ['Save findings to the survey tablet?','Should I save findings to the survey tablet?','Save findings to the survey tablet; Rest','Save findings to the survey tablet and then Rest','Save findings to the survey tablet after I rest','Do not save findings to the survey tablet'])await unchanged(probe);
    if(saved){
      const before=structuredClone(d.state),revision=d.revision,id=requestId(),message='Save findings to the survey tablet';
      await send(message,/four recorded findings/,{requestId:id});
      assert.equal(d.state.turn,before.turn+1);assert.equal(d.resolved,true);
      assert.deepEqual(d.state.orionTabletArchive.map(r=>r.id),before.discovered);
      assert.deepEqual(d.state.orionTabletArchive.map(r=>r.text),before.clues);
      for(const k of ['stats','inventory','clues','discovered','quests','npcKnowledge','location'])assert.deepEqual(d.state[k],before[k],k);
      const receipt=await story(campaign,revision,message,{world,requestId:id});assert.equal(receipt.data.duplicate,true);assert.deepEqual(receipt.data.state,d.state);
      await load();await unchanged('Show my tablet archive',/offline archive/);
      assert.ok(!d.director.options.includes(message));
      await unchanged(message,/already saved/);
    }
    if(brief){await send('Go to bridge');await send('Share the warning with Eun');}
    if(ending==='turn'&&d.state.location!== 'Survey Ship Horizon — Bridge')await send('Go to bridge');
    if(ending==='beacon'&&d.state.location!== 'Cargo Hold')await send('Go to cargo hold');
    await send(ending==='turn'?'Turn the ship away from Orion':'Destroy the Orion beacon');
    assert.equal(d.state.ending.id,ending);
    assert.equal(/survey tablet archive/.test(d.narration),saved);
    assert.equal((ending==='turn'?/in the outgoing warning/:/saved a copy of the warning/).test(d.narration),brief);
    await load();await unchanged('Show my tablet archive',saved?/offline archive.*four|offline archive/s:/No offline archive/);
    await unchanged('Save findings to the survey tablet',/playthrough is complete/);
  }
});

test('Orion tablet commands require the actual carried device, never use hidden truth, and cannot change other worlds',async()=>{
  const {authored}=await import('../lib/authored.js');
  const {resolveOrionDialogue}=await import('../lib/orion-dialogue.js');
  const {interpret}=await import('../lib/intent.js');
  const {startAdventure}=await import('../lib/adventure.js');
  const world=authored.s,state=startAdventure(world).state;
  state.inventory=[];const copy=structuredClone(state);
  for(const command of ['Check my survey tablet','Show my tablet archive','Save findings to the survey tablet']){
    const d=resolveOrionDialogue(world,state,interpret(command),()=>{throw Error('unexpected action')});
    assert.match(d.narration,/not carrying a Survey Tablet/);assert.deepEqual(state,copy);
    assert.equal(resolveOrionDialogue(authored.a,state,interpret(command)),undefined);
  }
});

test('Hollow Star carried records and reporting are separate actions on all six roots',async()=>{
  for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal']){
    const campaign=key();let d=(await open(campaign,world)).data;
    const send=async(message,pattern,extras={})=>{
      const r=await story(campaign,d.revision,message,{world,...extras});assert.equal(r.status,200,message);d=r.data;
      if(pattern)assert.match(d.narration,pattern,message);return d;
    };
    const unchanged=async(message,pattern)=>{const old=structuredClone(d.state);await send(message,pattern);assert.deepEqual(d.state,old,world+': '+message);};
    const load=async()=>d=(await open(campaign,world)).data;
    await unchanged('Check my signed order',/not carrying/);
    await unchanged('Read my duty sheet',/not carrying/);
    await unchanged('Read Jae’s watch token',/not carrying/);
    await unchanged('Tell Lin about the murder plan',/No report has been made/);
    const roster=world==='h'||world==='h-dual';
    await send(roster?'Ask Jae to check the watch roster':'Warn Jae about the third bell');
    await unchanged('Read my duty sheet',roster?/witness line is blank/:/not carrying/);
    for(const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber'])await send(line);
    for(const probe of ['Check my signed order','Read the signed order','Inspect Ren’s signed order','Compare my duty sheet with the signed order','Check my signed order after I rest','Check my signed order; Rest']) {
      await unchanged(probe);assert.equal(d.state.clues.length,3);
    }
    await send('Inspect the chamber seal');assert.equal(d.state.clues.length,4);
    await unchanged('Read Ren’s signed order',/quartermaster Ren/);
    await unchanged('Compare my duty sheet with the signed order',roster?/Together they link/:/need both/);
    await unchanged('Show Lin the signed order',/Testing Plaza/);
    await send('Go to the Testing Plaza');
    for(const probe of ['Show Lin the duty sheet as evidence','Tell Lin that Ren is innocent','Tell Lin about the murder plan after I rest','Tell Lin about the murder plan; Rest','Tell Lin about the murder plan and then Rest','Tell Lin about the murder plan?','Tell Lin about the murder plan and go away','Ask Lin about the signed order']){
      await unchanged(probe,/No report has been made/);
      assert.equal(d.state.quests[1].status,'active');
    }
    await unchanged('Show Jae the signed order; Rest',/one thing at a time/);
    for(const probe of ['Show Jae the signed order and Cultivate','Show Jae the map and talk about Ren','Show the signed order to Jae later']) {
      const before=structuredClone(d.state);await send(probe,/show him the signed order/);
      const {conversation,...old}=before,{conversation:focus,...current}=d.state;assert.deepEqual(current,old);
    }
    await send('Show Jae the signed order',/watched Ren’s clerk/);
    await send('Go to Sect Archive');
    for(const probe of ['Ask Wen about the signed order','Warn Wen Ruo about the signed order; Rest','Warn Wen Ruo about the signed order after I rest']){
      const before=structuredClone(d.state);await send(probe,/No warning has been given/);
      const {conversation,...old}=before,{conversation:focus,...current}=d.state;assert.deepEqual(current,old);
    }
    await send('Warn Wen Ruo about the signed order',/guard post/);
    await send('Go to Testing Plaza');await load();
    const before=structuredClone(d.state),revision=d.revision,id=requestId();
    const command=world==='h'?'Tell Examiner Lin about the murder plan':world==='h-fire'?'Show Lin the signed order':world==='h-dual'?'Hand Ren’s signed order to Lin':'Tell Lin about the plan to murder Jae';
    await send(command,/This chapter is complete/,{requestId:id});
    assert.equal(d.state.quests[1].status,'completed');assert.equal(d.state.stats.xp,before.stats.xp+3);
    assert.match(d.narration,/Put that in the record.*Wen Ruo is already waiting/s);
    const retry=await story(campaign,revision,command,{world,requestId:id});assert.equal(retry.data.duplicate,true);assert.deepEqual(retry.data.state,d.state);
    await load();await unchanged(command,/already secured/);
    await unchanged('Read Jae’s watch token',roster?/not carrying/:/keepsake/);
    await unchanged('Read Ren’s signed order',/quartermaster Ren/);
    await send('Read Wen Ruo’s sealed letter');assert.ok(d.state.chapterTwo);
  }
});

test('Hollow Star report requires the actual positive quantity of the signed order',async()=>{
  const {prologueReport,readHollowRecord}=await import('../lib/hollow-evidence.js');
  const {interpret}=await import('../lib/intent.js');
  const world={id:'h',setting:'Testing Plaza'},state={location:world.setting,inventory:[{name:'Ren’s signed order',qty:0}],clues:['one','two','three','four'],quests:[{title:'The chamber beneath the plaza',status:'active'}]};
  const before=structuredClone(state);
  assert.match(prologueReport(world,state,interpret('Show Lin the signed order'),()=>{throw Error('unexpected finale')}).narration,/needs the recovered signed order/);
  assert.match(readHollowRecord(world,state,interpret('Read my signed order')).narration,/not carrying/);
  assert.deepEqual(state,before);
});

test('Chapter II distinguishes its own evidence, physical leads, and intentional hearing choices across all six roots',async()=>{
  const setup=['Ask Jae to check the watch roster','Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter'];
  for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal'])for(const path of ['public','inquiry','bargain']){
    const campaign=key();let d=(await open(campaign,world)).data;
    const send=async(message,pattern,extras={})=>{
      const r=await story(campaign,d.revision,message,{world,...extras});assert.equal(r.status,200,message);d=r.data;
      if(pattern)assert.match(d.narration,pattern,message);return d;
    };
    const unchanged=async(message,pattern)=>{const old=structuredClone(d.state);await send(message,pattern);assert.deepEqual(d.state,old,world+': '+message);};
    const load=async()=>d=(await open(campaign,world)).data;
    for(const line of setup)await send(line);
    await send('Go to Sect Archive');
    for(const probe of ['Compare my old records','Read the investment records','Compare the night ledger; Rest','Compare the night ledger after I rest','Compare the night ledger and go to the tower','Review the night ledger','What does Mei’s duplicate order say?']){
      await unchanged(probe,/No evidence discovered|No new evidence discovered/);
      assert.deepEqual(d.state.chapterTwo.evidence,{});
    }
    await send('Compare the night ledger',/Twelve names/);
    await unchanged('Review the night ledger',/12 people admitted/);
    await unchanged('What does Mei’s duplicate order say?',/not recorded/);
    await send('Go to Bell Tower');
    for(const probe of ['Inspect the bell rope; Rest','Inspect the bell rope and Cultivate','Ask Mei about Ren’s signed order','Ask Mei about the bell order; Rest','Ask Mei about the bell order and Cultivate','Tell Mei I promise to keep her safe; Rest']){
      await unchanged(probe);assert.deepEqual(Object.keys(d.state.chapterTwo.evidence),['ledger']);assert.ok(!d.state.chapterTwo.promise);
    }
    const physical=path!=='bargain'&&(world==='h-fire'||world==='h-wood');
    if(physical){
      await send('Inspect the bell rope',/knot faces inward/);
      await unchanged('Review the bell rope',/felt from inside/);
      await unchanged('Review Mei’s duplicate order',/not recorded/);
    }else{
      await send('Tell Mei I promise to keep her safe');
      await send('Ask Mei what the bell order said?',/duplicate|I carried this order/);
      await unchanged('What does Mei’s duplicate order say?',/mute the bell/);
    }
    await send('Go to Rain Court');
    for(const probe of ['Publish my investment records in Rain Court','Publish my investigation notes in Rain Court','Publish my records in Rain Court','Make a deal with Sui to sell my watch token','Make a deal with Sui to open the south gate and Cultivate','Read the chapter evidence aloud in Rain Court or wait','What if I publish the evidence in Rain Court?','Publish the chapter evidence; Rest']){
      await unchanged(probe,/haven’t made a decision yet/);
      assert.equal(d.state.chapterTwo.ending,null);
    }
    await unchanged('Give Lin the evidence for a private inquiry',/Testing Plaza/);
    await unchanged('Ask Sui about the bargain',physical?/Bring Mei’s duplicate order/:/name a second keeper/);
    if(physical)await unchanged('Make a deal with Sui to open the south gate',/Ask Mei for the duplicate order/);
    await unchanged('Review the chapter evidence',/12 people admitted/);
    await unchanged('What evidence do I have?',/12 people admitted/);
    await send('Go to Testing Plaza');
    await unchanged('Ask Lin about the private inquiry',/protect named witnesses/);
    for(const probe of ['Give Lin the duty sheet as evidence','Give Lin the evidence from the first chapter','Give Lin Ren’s signed order as evidence','Give Lin the records from my last life','Hand Wen the evidence for Lin','Give Lin the chapter II evidence after I rest','Give Lin the chapter II evidence; Rest','Give Lin the chapter II evidence?']){
      await unchanged(probe,/haven’t made a decision yet/);
    }
    if(path!=='inquiry'){
      await unchanged(path==='bargain'?'Make a deal with Sui to open the south gate':'Read the chapter evidence aloud in Rain Court',/Rain Court/);
      await send('Go to Rain Court');
    }
    await load();
    const before=structuredClone(d.state),revision=d.revision,id=requestId();
    const command=path==='inquiry'?(world==='h'?'Hand the proof to Lin':'Give Lin the chapter II evidence for a private inquiry'):
      path==='public'?(world==='h'?'Read the two ledgers aloud to everyone':'Read the chapter evidence aloud in Rain Court'):
      world==='h'?'Make a deal with Sui to open the south gate':'Negotiate with Marshal Sui to open the south gate';
    await send(command,/Chapter II is complete/,{requestId:id});
    assert.equal(d.state.chapterTwo.ending.id,path);
    assert.equal(d.state.stats.xp,before.stats.xp+(path==='public'?5:4));
    assert.deepEqual(d.state.chapterTwo.evidence,before.chapterTwo.evidence);
    assert.equal(d.narration.includes('You remembered'),!physical);
    const receipt=await story(campaign,revision,command,{world,requestId:id});assert.equal(receipt.data.duplicate,true);assert.deepEqual(receipt.data.state,d.state);
    await load();await unchanged(command,/already chose/);
    await send('Continue to Chapter III');assert.equal(d.state.chapterThree.path,path);
  }
});

test('Chapter III only earns the current route record through deliberate actions and both endings remember the route on all roots',async()=>{
  const setup=['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order'];
  const routes=[
    {path:'public',where:'Rain Court',decision:'Publish the evidence in Rain Court',place:'Lantern Steps',lead:'Ask Wen for the missing names',
      alternate:'Ask Wen what the witnesses saw',bad:['Ask Wen to erase the names','Ask Wen about names on the old records','Ask Wen about his shopping record'],
      advice:'Ask Wen why the witnesses won’t give names',before:/cannot promise/,after:/does not give us permission/,
      proof:/Three accounts/,public:/basket maker points to her trade/,private:/signature lines empty/},
    {path:'inquiry',where:'Testing Plaza',decision:'Give Lin the evidence for a private inquiry',place:'Seal Room',lead:'Check Lin’s second seal',
      alternate:'Compare the second seal with the register',bad:['Inspect Ren’s old seal','Inspect my seal stamp','Check Lin’s first seal','Check Lin’s second seal after I rest'],
      advice:'Ask Lin why the second seal matters',before:/compared with the register/,after:/not what the judges will decide/,
      proof:/second seal matches/,public:/matched seal in the public account/,private:/record of both keepers/},
    {path:'bargain',where:'Rain Court',decision:'Make a deal with Sui to open the south gate',place:'Wayside Shelter',lead:'Ask Mei for the gate tally',
      alternate:'Ask Courier Mei how many people reached the shelter',bad:['Ask Mei about her shopping list','Ask Mei about the gate from Chapter II','Ask Mei to erase the gate tally'],
      advice:'Ask Mei why the keeper tally matters',before:/one promise/,after:/not.*proof|Don’t let anyone count that as proof/,
      proof:/second keeper never signed in/,public:/blank second-keeper line/,private:/who is covering the second watch/}
  ];
  for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal'])for(const route of routes)for(const ending of ['public','private']){
    const campaign=key();let d=(await open(campaign,world)).data;
    const send=async(message,pattern,extras={})=>{
      const r=await story(campaign,d.revision,message,{world,...extras});assert.equal(r.status,200,message);d=r.data;
      if(pattern)assert.match(d.narration,pattern,message);return d;
    };
    const unchanged=async(message,pattern)=>{const old=structuredClone(d.state);await send(message,pattern);assert.deepEqual(d.state,old,world+': '+message);};
    const load=async()=>d=(await open(campaign,world)).data;
    for(const line of [...setup,'Go to '+route.where,route.decision,'Continue to Chapter III'])await send(line);
    assert.equal(d.state.chapterThree.path,route.path);
    assert.equal(d.state.location,route.place);
    await unchanged('Review the gate record',/haven’t collected/);
    await unchanged('What does my gate record say?',/haven’t collected/);
    await unchanged(route.advice,route.before);
    for(const probe of [...route.bad,route.lead+'?',route.lead+'; Rest',route.lead+' and Cultivate',routes.find(r=>r!==route).lead]){
      await unchanged(probe,/No evidence discovered/);assert.equal(d.state.chapterThree.record,null);
    }
    await unchanged('Post the shared record',/Collect your evidence before/);
    await send('Go to Testing Plaza');
    await unchanged(route.lead,new RegExp(route.place));
    await send('Go to '+route.place);
    const before=structuredClone(d.state),revision=d.revision,id=requestId(),command=world==='h'?route.lead:route.alternate;
    await send(command,route.proof,{requestId:id});assert.match(d.state.chapterThree.record,route.proof);
    assert.equal(d.state.turn,before.turn+1);assert.equal(d.state.stats.xp,before.stats.xp+1);
    for(const k of ['qi','energy','hp','gold','reputation'])assert.equal(d.state.stats[k],before.stats[k],k);
    assert.deepEqual(d.state.clues,before.clues);assert.deepEqual(d.state.inventory,before.inventory);
    const receipt=await story(campaign,revision,command,{world,requestId:id});assert.equal(receipt.data.duplicate,true);assert.deepEqual(receipt.data.state,d.state);
    await load();await unchanged(route.lead,route.proof);
    await unchanged(route.advice,route.after);
    await unchanged('Review chapter III evidence',route.proof);
    await unchanged('Seal the shared record',/South Gate/);
    await send('Go to South Gate');
    for(const probe of ['Post the shared record?','Seal the shared record; Rest','Post the shared record and Cultivate','Post the gate record from Chapter II','Seal the shared record after I rest'])await unchanged(probe,/Neither happens until you choose/);
    const prior=structuredClone(d.state);await send(ending==='public'?'Post the shared record':'Seal the shared record',route[ending]);
    assert.equal(d.state.chapterThree.ending.id,ending);
    assert.equal(d.state.chapterTwo.ending.id,route.path);
    assert.equal(d.state.stats.xp,prior.stats.xp+4);
    await load();await unchanged(ending==='public'?'Seal the shared record':'Post the shared record',/already chose/);
    await unchanged('Review the gate record',route.proof);
  }
});

test('Chapter III short follow-ups use confirmed current speakers across reload, with no remote or stale-topic dialogue',async()=>{
  const setup=['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order'];
  const routes=[
    {path:'public',where:'Rain Court',decision:'Publish the evidence in Rain Court',place:'Lantern Steps',lead:'Ask Wen for the missing names',npc:'Wen',full:'Wen Ruo',
      advice:'Ask Wen why the witnesses won’t give names',short:'Ask him why',wrong:'Ask her why',pre:/price of being heard/,after:/every witness wants to be named/},
    {path:'inquiry',where:'Testing Plaza',decision:'Give Lin the evidence for a private inquiry',place:'Seal Room',lead:'Check Lin’s second seal',npc:'Lin',full:'Examiner Lin',
      advice:'Ask Lin why the second seal matters',short:'What does that mean?',wrong:'Ask her how',pre:/matching mark in wax/,after:/two independent records/},
    {path:'bargain',where:'Rain Court',decision:'Make a deal with Sui to open the south gate',place:'Wayside Shelter',lead:'Ask Mei for the gate tally',npc:'Mei',full:'Courier Mei',
      advice:'Ask Mei why the keeper tally matters',short:'Ask her how',wrong:'Ask him why',pre:/One cannot answer for the other/,after:/two promises must still be judged separately/}
  ];
  for(const world of ['h','h-fire','h-dual','h-wood'])for(const route of routes){
    const campaign=key();let d=(await open(campaign,world)).data;
    const send=async(message,pattern)=>{
      const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);d=r.data;
      if(pattern)assert.match(d.narration,pattern,message);return d;
    };
    const unchanged=async(message,pattern)=>{const old=structuredClone(d.state);await send(message,pattern);assert.deepEqual(d.state,old,world+': '+message);assert.equal(d.resolved,false);};
    const load=async()=>d=(await open(campaign,world)).data;
    for(const line of [...setup,'Go to '+route.where,route.decision,'Continue to Chapter III'])await send(line);
    await unchanged('What does that mean?',/Which part do you mean/);
    await unchanged(route.advice);
    assert.equal(d.turns.at(-1).dialogueContext.speaker,route.full);
    await load();await unchanged(route.short,route.pre);
    assert.equal(d.state.chapterThree.record,null);
    await unchanged('Show my stats');
    await unchanged('Ask what it means?',route.pre);
    await unchanged(route.wrong,new RegExp('Do you mean '+route.full));
    await unchanged('Ask '+route.npc+' why',route.pre);
    await unchanged('Ask him why; Rest',/on its own/);
    await send(route.lead);
    assert.equal(d.turns.at(-1).dialogueContext.speaker,route.full);
    await load();await unchanged('What does that mean?',route.after);
    await unchanged('Review the gate record');
    await unchanged(route.short,route.after);
    await send('Tell '+route.npc+' my name is Arin',/Arin.*remember/);
    await unchanged('What does that mean?',/know you as Arin/);
    await unchanged('Ask '+route.npc+' what my name is',/Arin/);
    await unchanged('Ask '+route.npc+' why',/know you as Arin/);
    await unchanged(route.advice);
    await unchanged(route.short,route.after);
    await send('Go to South Gate');
    await unchanged(route.short,new RegExp(route.full+' is at '+route.place));
    await unchanged('Ask Sui about the gate record',/two|folders/);
    assert.equal(d.turns.at(-1).dialogueContext.speaker,'Marshal Sui');
    await load();await unchanged('Ask him why',/The public has to trust|public has to trust/);
    await unchanged('Ask her why',/Do you mean Marshal Sui/);
    await unchanged('Ask Sui whether to post or seal the shared record',/Neither happens until you choose/);
    await unchanged('What does that mean?',/Neither has been chosen/);
    await send('Go to '+route.place);
    await unchanged('Ask him why',/Marshal Sui is at South Gate/);
    await unchanged('Ask '+route.npc+' why',route.after);
    await send('Go to South Gate');
    const ending=world==='h'||world==='h-fire'?'public':'private';
    await send(ending==='public'?'Post the shared record':'Seal the shared record');
    await unchanged('Ask Sui about the gate record',ending==='public'?/You chose a public account/:/You chose sealed testimony/);
    await load();await unchanged('Ask him why',ending==='public'?/names are not/:/two people hold the keys/i);
    assert.equal(d.state.chapterThree.ending.id,ending);
    assert.equal(d.state.characterMemory.facts['actor:'+route.full].name,'Arin');
  }
});

test('Orion short follow-ups explain the recent actual finding or speaker, never stale topics',async()=>{
  for(const ending of ['turn','beacon']){
    const campaign=key(),world='s';let d=(await open(campaign,world)).data;
    const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data;};
    const stable=({conversation,...rest})=>rest;
    const ask=async (text,pattern)=>{
      const before=structuredClone(stable(d.state));await send(text);
      assert.match(d.narration,pattern,text);assert.deepEqual(stable(d.state),before,text);
      assert.equal(d.resolved,false,text);
    };
    await send('Analyze the signal');
    await ask('What does that mean?',/date inside the packet could be wrong/);
    await ask('Ask what it means',/do not yet know/);
    await send('Go to lab');
    await ask('What does that mean?',/Who do you want to ask/);
    await ask('Ask HORIZON about the timestamp',/signature is valid/);
    d=(await open(campaign,world)).data;
    await ask('Ask what it means',/no independent clock/);
    await ask('Ask HORIZON why',/no independent clock/);
    await send('Run a voiceprint analysis in the lab');
    d=(await open(campaign,world)).data;
    await ask('What does that mean?',/99.8% match/);
    await ask('Ask it why',/99.8% match/);
    await ask('Ask her why',/Which person do you mean/);
    await ask('Ask HORIZON about the voiceprint',/aged by decades/);
    await ask('Show me my stats',/current stats/);
    await ask('Ask what it means',/rhythm of the words/);
    await ask('Ask HORIZON why and then Destroy the Orion beacon',/follow-up on its own/);
    await send('Tell HORIZON my name is Arin');
    await ask('What does that mean?',/Who do you want to ask/);
    await ask('Ask HORIZON what my name is',/Arin/);
    await send('Go to bridge');await send('Check the navigation chart');
    await ask('Ask what it means',/outside pull.*not identify the cause/);
    await send('Go to cargo hold');await send('Examine the survey beacons in the cargo hold');
    await ask('What does that mean?',/same loop.*does not independently verify/s);
    await ask('Ask it why',/Which person do you mean/);
    await send('Go to bridge');await ask('Ask Eun about the warning',/haven’t heard the full warning/);
    await ask('Ask what it means',/hear the same recording/);
    await send('Share the warning with Eun');
    d=(await open(campaign,world)).data;
    await ask('Ask Eun why',/You let me hear it instead/);
    if(ending==='beacon')await send('Go to cargo hold');
    await send(ending==='turn'?'Turn the ship away from Orion':'Destroy the Orion beacon');
    assert.equal(d.state.ending.id,ending);
    assert.match(d.narration,ending==='turn'?/outgoing warning/:/saved a copy/);
  }
});

test('Afterfall clarifies the earned finding, ration, signal or route actually being discussed',async()=>{
  for(const [plan,ending] of [['hands','salt'],['roll','escape']]){
    const campaign=key(),world='a';let d=(await open(campaign,world)).data;
    const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data;};
    const stable=({conversation,...rest})=>rest;
    const ask=async(line,pattern)=>{
      const before=structuredClone(stable(d.state));await send(line);
      assert.match(d.narration,pattern,line);assert.deepEqual(stable(d.state),before,line);assert.equal(d.resolved,false,line);
    };
    await ask('What does that mean?',/asleep inside/);
    await ask('Ask Tomas about the voice',/almost answered/);
    await ask('Ask what it means',/said Father/);
    await send('Listen to the recording of the voice');
    d=(await open(campaign,world)).data;
    await ask('What does that mean?',/exact same breaths and pauses/);
    await ask('Ask what it means',/instead of having a new conversation/);
    await ask('Ask Rook and Tomas about hand signals',/Ask Tomas or Rook first/);
    await send(plan==='hands'?'Practice Rook’s hand signals':'Let Tomas call the roll');
    await ask(plan==='hands'?'Ask Rook why':'Ask Tomas why',plan==='hands'?/raised hand/:/cot list is new/);
    await ask('Show me my stats',/current stats/);
    await ask('Ask what it means',plan==='hands'?/raised hand/:/cot list is new/);
    await send('Give Tomas a ration');d=(await open(campaign,world)).data;
    await ask('Ask what it means',/keeping their share/);
    await ask('Ask her why',/Do you mean Tomas or Rook/);
    await ask('Ask Tomas why',/keeping their share/);
    await ask('Ask him why; Rest',/follow-up on its own/);
    await send('Tell Tomas my name is Arin');
    await ask('What does that mean?',/Which part do you mean/);
    await ask('Ask Tomas what my name is',/Arin/);
    await send('Go to Sealed Gate');await send('Examine the mud at the gate');
    await ask('Ask what it means',/salt is a barrier/);
    await ask('Ask her why',/back at the shelter/);
    await ask('What does that mean?',/salt is a barrier/);
    await send('Go to Ventilation Corridor');await send('Inspect the vent grates');
    await ask('What does that mean?',/gap in that protection/);
    await send('Go to Evacuation Shelter');await send('Study the radio log');
    await ask('What does that mean?',/copies living voices/);
    await ask('Ask Tomas whether we should stay or leave',/carry the medicine/);
    d=(await open(campaign,world)).data;
    await ask('Ask him why',/sick may need help climbing/);
    await ask('Ask Rook whether we should stay or leave',/single file/);
    await ask('Ask what it means',/place the voice already knows/);
    await send('Go to Ventilation Corridor');
    await ask('Should we stay or leave?',/single file/);
    await ask('What does that mean?',/damaged grate must be sealed/);
    await send(ending==='salt'?'Re-salt the clean vent grate':'Lead the survivors out through the vent');
    assert.equal(d.state.ending.id,ending);
    assert.match(d.narration,ending==='salt'?/Rook gives the stop signal/:/daughter’s real voice/);
    assert.match(d.narration,ending==='salt'?/Tomas divides the ration/:/Tomas carries the ration/);
  }
});

test('Tower log privacy requires the actual record and standalone recipient intent',async()=>{
  for(const [decision,ending] of [['Show Kade the attempt log','door'],['Keep the log to yourself','confront'],['Share my attempt log with Kade','confront'],['Let Kade read my interface log','door']]){
    const world='t',campaign=key();let d=(await open(campaign,world)).data;
    const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data;};
    await send('Read the interface log');
    await send('Ask Kade about his sister');
    const before=structuredClone(d.state);
    for(const phrase of ['Tell Kade I have an attempt log','Tell Kade about the attempt log','Give Kade a hug and read my log',
      'Show Kade the timer while I read the attempt log','Keep the log private or show Kade',
      'Share my water with Kade while I read the log','Show Kade the attempt log and shake his hand',
      'Show Kade my wristband','Give Kade the wristband','Show Kade the attempt log?','Show Kade and Iri the log',
      'Keep the log private until I speak to Iri','Show Kade the attempt log and then Rest']){
      await send(phrase);assert.deepEqual(d.state,before,phrase);assert.equal(d.resolved,false,phrase);
      assert.ok(!d.state.npcKnowledge['Recruit Kade']?.includes('attempt-log'),phrase);
    }
    d=(await open(campaign,world)).data;
    await send(decision);
    const shared=decision.startsWith('Keep')?false:true;
    assert.equal(d.state.towerLog,shared?'shared':'private');
    assert.equal(d.state.turn,before.turn+1);
    assert.equal(Boolean(d.state.npcKnowledge['Recruit Kade']?.includes('attempt-log')),shared);
    const chosen=structuredClone(d.state);await send(decision);assert.deepEqual(d.state,chosen);
    for(const line of ['Go to Stairwell Landing','Inspect the stairwell wall','Go to Tower Lobby','Question Warden Iri','Go to Floor 2 Gate','Examine the seam in the Floor 2 gate'])await send(line);
    if(ending==='confront')await send('Go to Tower Lobby');
    await send(ending==='door'?'Open the door marked 0':'Confront Warden Iri');
    assert.equal(d.state.ending.id,ending);
    assert.match(d.narration,shared?(ending==='door'?/knock twice/:/Show me where she stopped/):/he wasn’t part of it/);
  }
});

test('Neon short clarifications use actual recent clues or local speakers, not stale conversation focus',async()=>{
  for(const report of ['signed','private']){
    const world='n',campaign=key();let game=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,game.revision,message,{world});assert.equal(r.status,200,message);return game=r.data;
    };
    const ask=async(message,match)=>{
      const before=structuredClone(game.state);
      await send(message);assert.match(game.narration,match,message);assert.equal(game.resolved,false);
      assert.deepEqual(game.state,before,message);
    };
    await send('Ask Pike about the duct');
    assert.match(game.narration,/haven’t examined/);
    await send('Inspect the camera footage');
    await ask('What does that mean?',/actually a recording/);
    await send('Show my stats');
    game=(await open(campaign,world)).data;
    await ask('Can you explain that?',/actually a recording/);
    await send(report==='signed'?'Sign the camera discrepancy report':'Keep the camera discrepancy private');
    await ask('What does that mean?',report==='signed'?/dispatch still has the original/:/leave that blank/);
    await send('Examine the ceiling duct');
    await ask('What does that mean?',/duct as an exit/);
    await send('Ask Pike about the duct');
    assert.match(game.narration,/another way out/);
    game=(await open(campaign,world)).data;
    await ask('Ask him why',/fresh scratches/);
    await send('Go to Tower Lobby');
    await ask('Ask him why',/Which part do you mean/);
    await send('Ask Quill about her alibi');
    await send('Check the elevator access logs');
    await ask('What does that mean?',/hour before Quill/);
    await send('Ask Quill about her badge');
    await ask('Ask her why',/badge is not a person/);
    await send('Tell Quill my name is Arin');
    assert.match(game.narration,/Arin/);
    game=(await open(campaign,world)).data;
    await ask('What does that mean?',/Which part do you mean/);
    await send('Go to Service Roof');
    await send('Search the service roof');
    await ask('What does that mean?',/same empty footage and Quill’s fingerprints/);
    await ask('Ask her why',/Name the person/);
    await send(report==='signed'?'Go to Tower Lobby':'Go to Crime Scene 14');
    await send(report==='signed'?'Confront Dr. Quill with the recorder':'Hand the evidence to Officer Pike');
    assert.equal(game.state.ending.id,report==='signed'?'confront':'police');
  }
});

test('Non-cultivation adventures recover real energy after a paid drill, without changing rank or clues',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const custom={genre:'Action',setting:'Restful Tower',hero:'Ren',companion:'Tess'};
  for(const identity of [{world:'p6',key:key()},{world:buildCustomWorld(custom).id,key:key(),custom}]){
    const load=async()=> (await post('/api/campaign',identity)).data;
    let d=await load();
    const send=async message=>{
      const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);return d=r.data;
    };
    const unchanged=async (message,pattern)=>{
      const before=structuredClone(d.state);await send(message);assert.match(d.narration,pattern,message);
      assert.equal(d.resolved,false);assert.deepEqual(d.state,before,message);
    };
    await unchanged('Rest',/already full.*no turn/);
    assert.ok(!d.director.options.includes('Rest'));
    for(let i=0;i<3;i++)await send(d.director.options[0]);
    await send(identity.custom?'Practice control':'Record a witnessed retest');
    assert.equal(d.state.stats.energy,97);
    if(identity.custom){await send('Practice endurance');assert.equal(d.state.stats.energy,94);}
    const missing=100-d.state.stats.energy;
    assert.ok(d.director.options.includes('Rest'));
    for(const text of ['How much energy does rest restore?','Can I rest?','Rest?','How long does rest take?'])
      await unchanged(text,new RegExp('recover '+missing+' energy and 0 HP.*1 story turn'));
    for(const text of ['How many rests until full energy?','Rest until full energy'])
      await unchanged(text,/1 rest to refill energy.*Nothing is queued/);
    for(const text of ['Rest; Practice endurance','Rest for 3 turns','Rest without spending a turn?','Rest for two hours'])
      await unchanged(text,/No time passed/);
    await unchanged('Does rest restore Qi?',/not Qi/);
    d=await load();const before=structuredClone(d.state);
    const req={...identity,revision:d.revision,requestId:requestId(),message:'Rest'};
    const r=await post('/api/story',req);assert.equal(r.status,200);d=r.data;
    assert.equal(d.state.stats.energy,100);assert.equal(d.state.stats.hp,100);
    assert.equal(d.state.turn,before.turn+1);assert.equal(d.resolved,true);
    for(const field of ['xp','qi','gold','reputation'])assert.equal(d.state.stats[field],before.stats[field]);
    for(const field of ['hunterRank','clues','inventory','actionTraining','dexRetest','relationships','characterMemory'])assert.deepEqual(d.state[field],before[field]);
    const retry=await post('/api/story',req);assert.equal(retry.data.duplicate,true);assert.deepEqual(retry.data.state,d.state);
    d=await load();assert.equal(d.state.stats.energy,100);assert.ok(!d.director.options.includes('Rest'));
    await unchanged('Rest',/already full/);
    while(d.state.clues.length<4)await send(d.director.options[0]);
    await send(d.director.options[1]);assert.equal(d.state.ending.id,'b');
    await unchanged('Rest',/adventure is complete/);
  }
});

test('Adventure recovery has real caps, no Qi restoration, and no paid compound or full-health rest',async()=>{
  const {resolveAdventureRest,adventureRestChoices}=await import('../lib/recovery.js');
  const {interpret}=await import('../lib/intent.js');
  const state={stats:{hp:0,hpMax:100,energy:50,energyMax:100,qi:25,xp:2}};
  let moves=0;const move=narration=>({narration,resolved:++moves>0});
  const before=structuredClone(state);
  for(const q of ['Should I rest?','Rest?','Rest; Go to the Vault','Rest for 2 turns','Rest until fully recovered']){
    const out=resolveAdventureRest(state,interpret(q),move);assert.ok(out);assert.equal(out.resolved,false);
    assert.deepEqual(state,before,q);
  }
  assert.deepEqual(adventureRestChoices(state),['Rest']);
  const out=resolveAdventureRest(state,interpret('Rest'),move);assert.ok(out.resolved);
  assert.equal(state.stats.energy,74);assert.equal(state.stats.hp,8);assert.equal(state.stats.qi,25);assert.equal(moves,1);
  state.stats.energy=99;state.stats.hp=99;
  resolveAdventureRest(state,interpret('Rest'),move);
  assert.equal(state.stats.energy,100);assert.equal(state.stats.hp,100);
  const full=resolveAdventureRest(state,interpret('Rest'),move);assert.equal(full.resolved,false);assert.equal(moves,2);
  assert.deepEqual(adventureRestChoices(state),[]);
});

test('custom companion memory follow-ups replace stale story topics without leaking personal facts',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const custom={genre:'Isekai',setting:'Amber Gate',hero:'Ren',companion:'Tess'};
  for(const [id,npc,prompt,storyLine] of [
    [{world:'p1',key:key()},'Mina','Ask Mina about the letters',/duet partner/],
    [{world:buildCustomWorld(custom).id,key:key(),custom},'Tess','Ask Tess about joining the guild',/guild/],
  ]){
    const load=async()=>(await post('/api/campaign',id)).data;
    let d=await load();
    const send=async message=>{
      const r=await post('/api/story',{...id,revision:d.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);return d=r.data;
    };
    await send(prompt);assert.match(d.narration,storyLine);
    const original=structuredClone(d.state),oldTopic=d.state.conversation.topic;
    await send('Tell '+npc+' my goal is to learn music');
    assert.equal(d.state.conversation.topic,'personal-memory:goal');
    assert.equal(d.state.characterMemory.facts['actor:'+npc].goal,'learn music');
    d=await load();const goal=structuredClone(d.state);
    for(const line of ['Why?','Ask what it means','What does that mean?']){
      await send(line);assert.match(d.narration,/aim is to learn music.*not the same as completing it/);
      assert.deepEqual(d.state,goal);
    }
    await send('Tell '+npc+' my name is Arin');assert.equal(d.state.conversation.topic,'personal-memory:name');
    await send('Ask them why');assert.match(d.narration,/know you as Arin/);
    await send('Ask '+npc+' what my goal is');assert.match(d.narration,/remember your goal: learn music/);
    await send(prompt);assert.equal(d.state.conversation.topic,oldTopic);
    await send('Tell '+npc+' to forget my goal');const forgotten=structuredClone(d.state);
    await send('Why?');assert.match(d.narration,/has been forgotten/);assert.ok(!d.narration.includes('learn music'));
    assert.deepEqual(d.state,forgotten);
    await send('Ask '+npc+' what should we do next');assert.notEqual(d.state.conversation.topic,'personal-memory:goal');
    await send('Why?');assert.doesNotMatch(d.narration,/has been forgotten/);
    await send(prompt);assert.equal(d.state.conversation.topic,oldTopic);
    await send('Why?');assert.match(d.narration,storyLine);
    for(const field of ['turn','stats','clues','quests','inventory','ending'])assert.deepEqual(d.state[field],original[field]);
    assert.equal(d.state.characterMemory.facts['actor:'+npc].name,'Arin');
  }
});

test('companion idle and personal goal advice use only the present character’s saved facts',async()=>{
  const {buildCustomWorld,CUSTOM_GENRES}=await import('../lib/custom.js');
  for(const genre of CUSTOM_GENRES){
    const custom={genre,setting:'Amber Gate '+genre,hero:'Ren',companion:'Tess',goal:'find my sister'};
    const w=buildCustomWorld(custom),id={world:w.id,custom,key:key()};
    const load=async()=>(await post('/api/campaign',id)).data;
    let d=await load();
    const send=async message=>{
      const r=await post('/api/story',{...id,revision:d.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);return d=r.data;
    };
    const start=structuredClone(d.state),check=()=>{for(const k of ['turn','stats','clues','quests','inventory','progression','ending'])assert.deepEqual(d.state[k],start[k],genre+': '+k);};
    await send('Narrator, remember my goal is to become immortal');
    await send('Narrator, remember my name is Secret');
    await send('Ask Tess about my goal');
    assert.match(d.narration,/haven’t shared your personal goal/);assert.doesNotMatch(d.narration,/immortal|find my sister/);
    await send('Ask Tess about the weather');assert.match(d.narration,/with you, Ren/);
    await send('Tell Tess my name is Arin');
    d=await load();
    for(const input of ['Ask Tess about the weather','Ask my companion about the weather']){
      await send(input);assert.match(d.narration,/with you, Arin/);assert.doesNotMatch(d.narration,/Ren|Secret/);check();
    }
    await send('Tell Tess my goal is to find my sister');d=await load();
    for(const input of ['Ask Tess about my goal','Ask her for advice on my goal','Ask my companion about my goal','Ask my companion for help with my goal']){
      await send(input);
      assert.match(d.narration,/remember your goal: find my sister.*can’t promise this case will achieve it/);
      assert.ok(d.narration.includes(w.clues.x1.prompt));assert.doesNotMatch(d.narration,/immortal/);check();
    }
    await send('Tell Tess to forget my name');await send('Tell Tess to forget my goal');d=await load();
    await send('Ask Tess about the weather');assert.match(d.narration,/with you, Ren/);assert.doesNotMatch(d.narration,/Arin|Secret/);
    await send('Ask Tess about my goal');assert.match(d.narration,/haven’t shared/);assert.doesNotMatch(d.narration,/find my sister|immortal/);check();
    assert.equal(d.state.characterMemory.facts['actor:Narrator'].goal,'become immortal');
    const fresh=(await post('/api/campaign',{...id,key:key()})).data;assert.equal(fresh.state.characterMemory,undefined);
  }
  const {speakerFacts}=await import('../lib/character-memory.js');
  const {startAdventure,resolveAdventure}=await import('../lib/adventure.js');
  const {interpret}=await import('../lib/intent.js');
  const w=buildCustomWorld({genre:'Fantasy',setting:'Amber Gate',hero:'Ren',companion:'Narrator'});
  const s=startAdventure(w);
  s.state.characterMemory={facts:{'actor:Narrator':{name:'Secret',goal:'private goal'}}};
  assert.equal(speakerFacts(w,s.state,w.npcs.ally),undefined);
  const idle=resolveAdventure(w,s,interpret('Ask Narrator about the weather'));
  assert.match(idle.narration,/with you, Ren/);assert.doesNotMatch(idle.narration,/Secret/);
  const duplicate=buildCustomWorld({genre:'Fantasy',setting:'Amber Gate',hero:'Ren',companion:'Tess'});
  duplicate.npcs.inf.name='Tess';const ds=startAdventure(duplicate);
  ds.state.characterMemory={facts:{'actor:Tess':{name:'Ambiguous',goal:'private goal'}}};
  assert.equal(speakerFacts(duplicate,ds.state,duplicate.npcs.ally),undefined);
  assert.doesNotMatch(resolveAdventure(duplicate,ds,interpret('Ask my companion about the weather')).narration,/Ambiguous/);
});

test('natural resource questions and full stats show the actual saved balances across adventure models',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const {newCampaign}=await import('../lib/core.js');
  const {vault}=await import('../lib/store.js');
  const {worlds}=await import('../public/worlds.js');
  const custom={genre:'Action',setting:'Amber Gate',hero:'Ren',companion:'Tess'};
  const legacyKey=key(),legacyId=createHash('sha256').update('n:'+legacyKey).digest('hex');
  const legacy={...newCampaign(worlds.find(w=>w.id==='n')),revision:0};
  // Deliberate local fixture for non-default maxima/balances in older records.
  Object.assign(legacy.state.stats,{hp:77,hpMax:110,energy:63,energyMax:105,qi:14,qiMax:90,xp:5,gold:42,reputation:3});
  const database=new DatabaseSync(join(dir,'campaigns.sqlite'));
  database.prepare('INSERT INTO campaigns VALUES (?, 0, ?)').run(legacyId,vault(await readFile(join(dir,'vault.key'),'utf8')).seal(legacyId,legacy));
  database.close();
  for(const id of [...['h','h-fire','h-dual','h-wood','t','n-full','a','v','s','p6'].map(world=>({world,key:key()})),
    {world:buildCustomWorld(custom).id,key:key(),custom},{world:'n',key:legacyKey}]){
    const load=async()=>(await post('/api/campaign',id)).data;
    let d=await load();
    const send=async message=>{
      const r=await post('/api/story',{...id,revision:d.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);return d=r.data;
    };
    const snapshot=structuredClone(d.state),a=snapshot.stats;
    const targets=[
      ['How much gold do I have?','Gold: '+a.gold],
      ['What is my reputation?','Reputation: '+a.reputation],
      ['How much Qi do I have?','Qi: '+a.qi+'/'+a.qiMax],
      ['How many hit points do I have?','HP: '+a.hp+'/'+a.hpMax],
      ['How much energy is remaining?','Energy: '+a.energy+'/'+a.energyMax],
      ['What’s my current XP?','XP: '+a.xp],
      ['Show me my gold balance','Gold: '+a.gold],
    ];
    for(const [prompt,expected] of targets){
      await send(prompt);assert.ok(d.narration.includes(expected),id.world+': '+prompt);assert.match(d.narration,/No action taken/);
      assert.equal(d.meta.intent.type,'stats');assert.deepEqual(d.state,snapshot);assert.equal(d.resolved,false);
      if(prompt.includes('Qi'))assert.equal(d.narration.includes('Cultivation is not available'),!id.world.startsWith('h'));
    }
    d=await load();await send('Show me my stats');
    for(const [,expected] of targets)assert.ok(d.narration.includes(expected),id.world+': '+expected);
    assert.ok(d.narration.includes('Level: '+snapshot.progression.level));
    if(d.state.hunterRank){
      assert.ok(d.narration.includes('Public rank: '+d.state.hunterRank.registered));
      assert.ok(d.narration.includes('Verified rank: '+d.state.hunterRank.verified));
    }
    assert.deepEqual(d.state,snapshot);
    await send('How much gold do I have?; Rest');assert.match(d.narration,/Send the next action separately/);assert.deepEqual(d.state,snapshot);
    if(id.world.startsWith('h')){
      await send('How much XP do I need for my next stage?');assert.match(d.narration,/XP:.*more needed/s);assert.deepEqual(d.state,snapshot);
      await send('How much Qi am I missing?');assert.match(d.narration,/missing .* Qi/);assert.deepEqual(d.state,snapshot);
    }
    if(id.custom){
      while(!d.state.ending){await send(d.director.options[0]);}
      const finished=structuredClone(d.state);
      await send('How much gold do I have?');assert.match(d.narration,/Gold: 50/);assert.deepEqual(d.state,finished);
      await send('Show me my stats');assert.match(d.narration,/Public rank: Rank 3/);assert.deepEqual(d.state,finished);
    }
  }
  const {resourceField}=await import('../lib/stat-query.js');
  for(const phrase of ['buy a sword for 50 gold','how much gold would a sword cost','how much qi does it cost','how much energy does rest restore','how much xp do i need','ask lin what is my reputation','give my gold to tess','check my gold ring','health potion','how much qi do i need for my next stage']){
    assert.equal(resourceField(phrase),undefined,phrase);
  }
});

test('optional sect supplies cost only in-game gold, never advance cultivation and survive duplicate receipts',async()=>{
  const {resolveSectSupplies,sectSuppliesPanel}=await import('../lib/sect-supplies.js');
  const {newCampaign}=await import('../lib/core.js');
  const {worlds}=await import('../public/worlds.js');
  const {interpret}=await import('../lib/intent.js');
  const {vault}=await import('../lib/store.js');
  const w=worlds.find(w=>w.id==='h');
  for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal']){
    const k=key();let d=(await open(k,world)).data;
    const send=async(message,id=requestId())=>{
      const r=await post('/api/story',{world,key:k,revision:d.revision,message,requestId:id});
      assert.equal(r.status,200,message);return d=r.data;
    };
    const untouched=async(message,pattern)=>{
      const saved=structuredClone(d.state);
      await send(message);assert.match(d.narration,pattern,message);
      assert.equal(d.resolved,false,message);assert.deepEqual(d.state,saved,message);
    };
    assert.equal(d.director.supplies,undefined);
    await untouched('Buy Willow Balm',/folio seven/);
    await untouched('Do I have Willow Balm?',/not carrying/);
    for(const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven'])await send(line);
    await untouched('Buy Willow Balm',/Testing Plaza/);
    await send('Go to Testing Plaza');
    assert.equal(d.director.supplies.balance,50);assert.equal(d.director.supplies.buy.blockedBy,null);
    for(const message of ['How much does Willow Balm cost?','Can I buy Willow Balm?','Buy Willow Balm?','Buy Willow Balm after I rest','Buy Willow Balm and then Rest','Buy two Willow Balm','Buy Willow Balm or a sword','Do not buy Willow Balm','Use Willow Balm?']){
      await untouched(message,/Nothing bought or used/);
    }
    const before=structuredClone(d.state),receipt=requestId(),revision=d.revision;
    await send('Buy Willow Balm',receipt);
    assert.equal(d.state.turn,before.turn+1);assert.equal(d.state.stats.gold,38);
    assert.deepEqual(d.state.inventory,[...before.inventory,{name:'Willow Balm',qty:1}]);
    for(const field of ['hp','energy','qi','xp','reputation'])assert.equal(d.state.stats[field],before.stats[field]);
    for(const field of ['progression','clues','quests','relationships'])assert.deepEqual(d.state[field],before[field]);
    const afterBuy=structuredClone(d.state);
    const retry=await post('/api/story',{world,key:k,revision,message:'Buy Willow Balm',requestId:receipt});assert.equal(retry.status,200);assert.deepEqual(retry.data.state,afterBuy);
    await untouched('Use Willow Balm',/HP is full/);
    for(let i=0;i<3;i++)await send('Buy Willow Balm');
    assert.equal(d.state.stats.gold,2);assert.equal(d.director.supplies.quantity,4);
    await untouched('Buy Willow Balm',/need 12 gold/);
    d=(await open(k,world)).data;assert.equal(d.director.supplies.quantity,4);
    await untouched('How many Willow Balms do I have?',/Willow Balm ×4/);
  }
  // Exercise all health boundaries deterministically without depending on a die roll.
  for(const hp of [0,1,76,90,99,100]){
    const s=newCampaign(w).state;s.clues=['one','two','three'];
    s.stats.hp=hp;s.stats.gold=17;s.inventory=[{name:'Willow Balm',qty:2},{name:'Ren’s signed order',qty:1}];
    const original=structuredClone(s),panel=sectSuppliesPanel(w,s);
    assert.equal(panel.recovery,Math.min(24,100-hp));
    const r=resolveSectSupplies(w,s,interpret('Use Willow Balm'));
    assert.equal(r.resolved,hp<100);
    assert.equal(s.stats.hp,Math.min(100,hp+24));
    assert.equal(s.inventory[0].qty,hp===100?2:1);
    assert.deepEqual(s.inventory[1],original.inventory[1]);
    for(const field of ['energy','qi','xp','gold','reputation'])assert.equal(s.stats[field],original.stats[field]);
    assert.deepEqual(s.progression,original.progression);assert.deepEqual(s.clues,original.clues);
  }
  const k=key(),id=createHash('sha256').update('h:'+k).digest('hex'),saved={...newCampaign(w),revision:0};
  saved.state.clues=['one','two','three'];saved.state.stats.hp=52;saved.state.inventory=[{name:'Willow Balm',qty:1}];
  const db=new DatabaseSync(join(dir,'campaigns.sqlite'));db.prepare('INSERT INTO campaigns VALUES (?, 0, ?)').run(id,vault(await readFile(join(dir,'vault.key'),'utf8')).seal(id,saved));db.close();
  let d=(await open(k)).data;
  const revision=d.revision,receipt=requestId();
  const r=await story(k,revision,'Use Willow Balm',{requestId:receipt});assert.equal(r.status,200);d=r.data;
  assert.equal(d.state.stats.hp,76);assert.equal(d.state.stats.gold,50);assert.equal(d.state.turn,1);assert.equal(d.director.supplies.quantity,0);
  const retry=await story(k,revision,'Use Willow Balm',{requestId:receipt});assert.deepEqual(retry.data.state,d.state);
  const noItem=await story(k,d.revision,'Use Willow Balm');assert.equal(noItem.data.resolved,false);assert.deepEqual(noItem.data.state,d.state);
  assert.equal(resolveSectSupplies(worlds.find(w=>w.id==='t'),saved.state,interpret('Buy Willow Balm')),undefined);
  const locked=structuredClone(saved.state);locked.prismOffer=true;locked.progression.level=3;
  assert.match(resolveSectSupplies(w,locked,interpret('Buy Willow Balm')).narration,/pending trial/);
});

test('Hollow Star distinguishes remembered third-bell stakes from current story time and the saved outcome',async()=>{
  for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal']){
    const k=key();let d=(await open(k,world)).data;
    const send=async message=>{
      const r=await post('/api/story',{world,key:k,revision:d.revision,message,requestId:requestId()});
      assert.equal(r.status,200,message);return d=r.data;
    };
    const question=async(message,pattern)=>{
      const prior=structuredClone(d.state);
      await send(message);assert.match(d.narration,pattern,message);
      assert.equal(d.resolved,false);assert.deepEqual(d.state,prior,message);
      assert.ok(d.narration.includes(prior.turn+' story turn'+(prior.turn===1?'':'s')));
    };
    assert.match(d.director.storyTiming.text,/0 story turns.*unresolved.*No day countdown/);
    for(const message of ['How many days do I have left?','How much time until Jae dies?','When is the third bell?','Is Jae still alive?','Did I prevent the murder?','Can I rest without missing the third bell?']){
      await question(message,/first life.*three nights.*In this life, the death has not happened.*not days or real time/s);
      assert.doesNotMatch(d.narration,/Ren|signed order|chamber/);
    }
    await question('How many turns have passed?',/0 story turns.*no fixed conversion/);
    for(const message of ['Rest until the third bell','Wait until the third bell','Cultivate until Jae dies'])await question(message,/Nothing is queued/);
    if(world==='h-fire')await send('Warn Jae about the third bell');
    if(world==='h-wood')await send('Ask Jae to check the watch roster');
    for(let i=0;i<10;i++)await send(i%2===0?'Cultivate':'Rest');
    await question('How much time do I have before Jae dies?',/death has not happened/);
    if(world==='h-fire')assert.match(d.narration,/agreed to take a second guard/);
    if(world==='h-wood')assert.match(d.narration,/copy of his altered duty sheet/);
    d=(await open(k,world)).data;
    await question('How many turns have I taken?',/total for this run/);
    for(const message of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan'])await send(message);
    assert.equal(d.state.quests.find(q=>q.title==='The chamber beneath the plaza').status,'completed');
    assert.match(d.director.storyTiming.text,/original third-bell threat is resolved/);
    await question('Did I save Jae?',/changed that outcome.*detained Ren.*murder was prevented/);
    await send('Read Wen Ruo’s sealed letter');
    await question('When is the third bell?',/earlier case, not the current chapter/);
    await question('Is Jae still alive?; Cultivate',/murder was prevented.*Send the next action separately/s);
  }
  const k=key();let t=(await open(k,'t')).data;
  assert.equal(t.director.storyTiming,undefined);
  const r=await post('/api/story',{world:'t',key:k,revision:t.revision,message:'How much time is left?',requestId:requestId()});
  assert.match(r.data.narration,/turns until the first cull/);
  assert.equal(r.data.state.turn,0);
});

test('Jae schoolbooks make his watch motive a real optional scene with two remembered outcomes',async()=>{
  const {resolveJaeBooks}=await import('../lib/jae-books.js');
  const {interpret}=await import('../lib/intent.js');
  const {newCampaign}=await import('../lib/core.js');
  const {worlds}=await import('../public/worlds.js');
  for(const [world,route,startChapter] of [['h','fee',false],['h-fire','books',false],['h-dual','books',true],['h-wood','fee',true]]){
    const k=key();let d=(await open(k,world)).data;
    const send=async(message,id=requestId())=>{
      const r=await post('/api/story',{world,key:k,revision:d.revision,message,requestId:id});
      assert.equal(r.status,200,message);return d=r.data;
    };
    const noChoice=async(message,pattern)=>{
      const before=structuredClone(d.state);
      await send(message);assert.match(d.narration,pattern,message);assert.equal(d.resolved,false);
      for(const field of ['turn','stats','inventory','quests','progression','npcKnowledge','relationships','jaeBooks','chapterTwo'])assert.deepEqual(d.state[field],before[field],message+': '+field);
    };
    const fee='Help Jae file a watch fee claim',books='Help Jae find used schoolbooks';
    assert.equal(d.director.jaeBooks,undefined);
    await noChoice(fee,/Resolve the third-bell threat first/);
    await noChoice('Ask Jae about his sister’s books',/first paid watch.*sister/is);
    for(const line of ['Warn Jae about the third bell','Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan'])await send(line);
    assert.ok(d.director.jaeBooks.options.includes(fee));
    if(startChapter)await send('Read Wen Ruo’s sealed letter');
    await noChoice('Ask Jae about his sister’s books',/schoolbooks.*clerk.*borrow primers/s);
    d=(await open(k,world)).data;
    await noChoice('Ask him why',/fee was for turning up/);
    for(const message of ['Can I help Jae file a watch fee claim?','Help Jae find used schoolbooks?','Help Jae file a watch fee claim; Rest','Help Jae find used schoolbooks after I rest','Do not help Jae find used schoolbooks','Give Jae 12 gold for his schoolbooks','Help Jae file a watch fee claim and find used schoolbooks']){
      await noChoice(message,/Nothing was chosen|No action taken/);
    }
    await send('Go to Sect Archive');assert.deepEqual(d.director.jaeBooks.options,[]);
    await noChoice(fee,/Testing Plaza/);
    await send('Go to Testing Plaza');
    const before=structuredClone(d.state),receipt=requestId(),revision=d.revision,cmd=route==='fee'?fee:books;
    await send(cmd,receipt);
    assert.equal(d.state.jaeBooks,route);assert.equal(d.state.turn,before.turn+1);
    assert.deepEqual(d.state.stats,before.stats);assert.deepEqual(d.state.inventory,before.inventory);
    assert.deepEqual(d.state.progression,before.progression);assert.deepEqual(d.state.quests,before.quests);
    assert.equal(d.state.relationships.find(x=>x.name==='Guard Jae').trust,Math.min(5,before.relationships.find(x=>x.name==='Guard Jae').trust+1));
    assert.ok(d.state.npcKnowledge['Guard Jae'].includes('schoolbooks:'+route));
    const saved=structuredClone(d.state);
    const retry=await post('/api/story',{world,key:k,revision,message:cmd,requestId:receipt});assert.deepEqual(retry.data.state,saved);
    d=(await open(k,world)).data;assert.deepEqual(d.state,saved);
    await noChoice(route==='fee'?books:fee,/already helped Jae/);
    await noChoice('Ask Jae about his sister’s books',route==='fee'?/stamped receipt.*not been paid/s:/primers.*start school/s);
    if(!startChapter){await send('Read Wen Ruo’s sealed letter');assert.match(d.narration,route==='fee'?/stamped copy of his wage claim/:/written her name/);}
    await send('Go to Sect Archive');await send('Compare the night ledger');await send('Go to Bell Tower');await send('Ask Mei about the bell order');await send('Go to Testing Plaza');
    await send('Give Lin the evidence for a private inquiry');
    assert.match(d.narration,route==='fee'?/keeps his wage receipt separate/:/borrowed primer/);
    assert.equal(d.state.chapterTwo.ending.id,'inquiry');
    assert.equal(d.state.jaeBooks,route);
  }
  const w=worlds[0],s=newCampaign(w).state;
  s.quests.push({title:'The chamber beneath the plaza',status:'completed'});s.stats.hp=0;
  assert.match(resolveJaeBooks(w,s,interpret('Help Jae file a watch fee claim')).narration,/Recover HP/);
  s.stats.hp=100;s.chapterTwo={ending:{id:'public'}};
  assert.match(resolveJaeBooks(w,s,interpret('Help Jae find used schoolbooks')).narration,/moment has passed/);
  assert.equal(s.jaeBooks,undefined);
  assert.equal(resolveJaeBooks(worlds[1],s,interpret('Help Jae file a watch fee claim')),undefined);
});

test('all fourteen presets explain the actual recent clue without spending time or borrowing future evidence',async()=>{
  const {byPreset}=await import('../lib/custom.js');
  const {resolvePresetClueContext}=await import('../lib/preset-clue-context.js');
  const {interpret}=await import('../lib/intent.js');
  const {startAdventure}=await import('../lib/adventure.js');
  const phrases={
    p1:['flower connects','scratched-out signature','witness account','unsent drafts'],
    p2:['more than one pair','changes came after','Noor identifies Reika','request a redraw'],
    p3:['copies signatures without consent','wrong handwriting','before agreement','cutting them releases'],
    p4:['restraint as well','missing witness line','false notices','one trip home'],
    p5:['shared-lift points','rescue standard','original machine strips','four crews'],
    p6:['public rank was edited','exceed the listed rank','holder of the ranking key','original results prove'],
    p7:['broth ingredients vanished','arranged another cart','names Kessel','one full pot'],
    p8:['concentrated at one tree','rushed shipment','three farms','next season’s seed'],
    p9:['wet seal impression','inked cuff','sealed statement','delaying action'],
    p10:['missing bell','two separate tracks','trying to open','another winter'],
    p11:['numbered hearth credits','moves warmth','changing the payment','counter-key'],
    p12:['eleven-minute gap','during the blackout','might not have been empty','independent rescue'],
    p13:['links Toma’s disappearance','hiding the buyer','heard Toma alive','six other workers'],
    p14:['wanted to leave','used recently','entity','preserves proof']
  };
  for(const [world,w] of Object.entries(byPreset)){
    const k=key();let d=(await open(k,world)).data;
    const send=async message=>{
      const r=await post('/api/story',{world,key:k,revision:d.revision,message,requestId:requestId()});
      assert.equal(r.status,200,message);return d=r.data;
    };
    const opening=structuredClone(d.state);
    await send('Review latest clue');
    assert.match(d.narration,/No clues found yet/);
    assert.deepEqual(d.state,opening);
    await send('What does that mean?');
    assert.doesNotMatch(d.narration,/^\*\*Clue /);
    assert.deepEqual(d.state,opening);
    const matches=new Set();
    for(let i=0;i<4;i++){
      // The recommended action is travel or the next genuine lead.
      while(d.state.clues.length<=i)await send(d.director.options[0]);
      const before=structuredClone(d.state);d=(await open(k,world)).data;
      await send('What does that mean?');
      assert.ok(d.narration.toLowerCase().includes(phrases[world][i].toLowerCase()),world+': '+d.narration);
      assert.match(d.narration,new RegExp('Clue '+(i+1)+' —'));
      assert.deepEqual(d.state,before);assert.equal(d.resolved,false);
      assert.doesNotMatch(d.narration,/current wording may differ/);
      matches.add(d.narration);
      await send(i%2===0?'Ask what it means':'Why?');
      assert.match(d.narration,new RegExp('Clue '+(i+1)+' —'));assert.deepEqual(d.state,before);
      await send('What does that mean?; Rest');assert.match(d.narration,/Send the next action separately/);assert.deepEqual(d.state,before);
      await send('Look around');
      await send('What does that mean?');
      assert.doesNotMatch(d.narration,new RegExp('^\\*\\*Clue '+(i+1)+' —'));
      assert.deepEqual(d.state,before);
    }
    assert.equal(matches.size,4);
    // The latest-record reminder selects an exact earned record, regardless
    // of the previous topic or where the player is standing.
    const beforeLatest=structuredClone(d.state);
    for(const request of ['What did we just find?','Remind me of my latest clue','Review latest clue','Recall the last clue']){
      await send(request);
      assert.match(d.narration,/Clue 4 —/);
      assert.ok(d.narration.includes(beforeLatest.clues[3]),request);
      assert.deepEqual(d.state,beforeLatest);
      d=(await open(k,world)).data;
      await send('What does that mean?');
      assert.ok(d.narration.toLowerCase().includes(phrases[world][3].toLowerCase()),request+': '+d.narration);
      assert.deepEqual(d.state,beforeLatest);
    }
    // A numbered earned record selects its own older meaning, not the final clue.
    await send('Review clue 1');await send('What does that mean?');
    assert.match(d.narration,/Clue 1 —/);
    assert.ok(d.narration.toLowerCase().includes(phrases[world][0].toLowerCase()));
    // A list of all records is ambiguous and must not pick one as the latest topic.
    await send('Show my clues');await send('What does that mean?');
    assert.doesNotMatch(d.narration,/^\*\*Clue [1-4] —/);
  }
  const w=byPreset.p8,s=startAdventure(w).state;
  s.clues=['An older saved note about a receipt.'];s.location='l1';
  const turns=[{who:'gm',text:'**Older clue title**\n\n'+s.clues[0]+'\n\nAn old lead.'}];
  const older=resolvePresetClueContext(w,s,interpret('What does that mean?'),turns);
  assert.match(older.narration,/Original record.*older saved note.*Review updated scene/s);
  assert.doesNotMatch(older.narration,/warmth is concentrated|Piku/);
  const oldReminder=[{who:'gm',text:'**Latest clue**\n'+s.clues[0]}];
  assert.match(resolvePresetClueContext(w,s,interpret('What does that mean?'),oldReminder)?.narration??'',/Original record.*older saved note/s);
  assert.equal(resolvePresetClueContext(w,s,interpret('What does that mean?'),[{who:'gm',text:oldReminder[0].text+'\nSomething else.'}]),undefined);
  assert.equal(resolvePresetClueContext(w,s,interpret('Ask him why'),turns),undefined);
  assert.equal(resolvePresetClueContext(w,s,interpret('What does that mean?'),[{who:'player',text:turns[0].text}]),undefined);
});

test('Tower search agreement is a separate optional choice with a real countdown cost and either ending',async()=>{
  for(const route of ['public','private'])for(const ending of ['door','confront'])for(const log of ['private','shared',undefined]){
    const identity={world:'t',key:key()};
    let d=(await post('/api/campaign',identity)).data;
    const send=async message=>{
      const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);return d=r.data;
    };
    const command=route==='public'?'Help Kade post a missing-person notice':'Help Kade make a private search note';
    const before=structuredClone(d.state);
    await send(command);assert.deepEqual(d.state,before);assert.match(d.narration,/Warden Iri/);
    await send('Ask Kade if anyone has seen his sister');assert.match(d.narration,/No confirmed sighting/);assert.deepEqual(d.state,before);
    await send('Why?');assert.match(d.narration,/spare number, not a witness/);assert.deepEqual(d.state,before);
    await send('Review Kade’s search');assert.match(d.narration,/No missing-person search agreement/);assert.doesNotMatch(d.narration,/tally marks|hidden door|attempt log records/);assert.deepEqual(d.state,before);
    await send('Ask Iri about Kade’s sister');assert.match(d.narration,/no confirmed sighting/);assert.match(d.narration,/should not put it on the board without him/);
    assert.doesNotMatch(d.narration,/hidden door|rewind|earlier attempts/);
    const beforeIri={...before,conversation:d.state.conversation};assert.deepEqual(d.state,beforeIri);
    assert.equal(d.state.conversation.person,'Warden Iri');
    await send('Read the interface log');
    if(log)await send(log==='shared'?'Show Kade the attempt log':'Keep the log to yourself');
    for(const line of ['Go to Stairwell Landing','Inspect the stairwell wall','Go to Tower Lobby','Question Warden Iri'])await send(line);
    if(!log){
      await send('Go to Stairwell Landing');await send('Go to Tower Lobby');
      assert.equal(d.director.countdown,'1 turn until the first cull.');
    }
    let initial=structuredClone(d.state);
    await send('Ask Iri whether anyone has seen Kade’s sister');assert.match(d.narration,/no confirmed sighting/);
    assert.deepEqual(d.state,{...initial,conversation:d.state.conversation});
    initial=structuredClone(d.state);
    await send('Show my stats');d=(await post('/api/campaign',{...identity,resumeOnly:true})).data;
    await send('Ask her why');assert.match(d.narration,/intake entry is not a record/);assert.deepEqual(d.state,initial);
    for(const probe of ['Show him the attempt log','Show him the attempt log','Show her the attempt log','Ask Iri about Kade’s sister; Rest']){
      await send(probe);assert.deepEqual(d.state,initial,probe);
    }
    assert.ok(d.director.towerSearch.options.includes(command));
    await send('Ask Kade about the missing-person notice');assert.deepEqual(d.state,initial);
    d=(await post('/api/campaign',{...identity,resumeOnly:true})).data;
    await send('Why?');assert.match(d.narration,/I only have her number/);assert.deepEqual(d.state,initial);
    await send('Show my stats');assert.deepEqual(d.state,initial);
    await send('Has anyone seen her?');assert.match(d.narration,/No confirmed sighting/);assert.deepEqual(d.state,initial);
    for(const probe of [command+'?', 'Should I '+command.toLowerCase()+'?',command+'; Rest',command+' after I rest','Do not '+command.toLowerCase(),'Help Kade post a missing-person notice or make a private search note']){
      await send(probe);assert.deepEqual(d.state,initial,probe);
    }
    await send(command);
    assert.equal(d.state.kadeSearch,route);
    assert.equal(d.state.turn,initial.turn+1);
    if(!log){assert.match(d.narration,/first cull begins/);assert.equal(d.director.countdown,'The first cull has begun.');}
    for(const f of ['stats','inventory','quests','clues','discovered','towerLog'])assert.deepEqual(d.state[f],initial[f],f);
    assert.ok(d.state.npcKnowledge['Recruit Kade'].includes('search:'+route));
    assert.equal(d.state.npcKnowledge['Recruit Kade'].includes('attempt-log'),log==='shared');
    let saved=structuredClone(d.state);
    d=(await post('/api/campaign',{...identity,resumeOnly:true})).data;
    await send('Ask Kade about the missing-person notice');
    assert.match(d.narration,route==='public'?/empty space below the notice/:/folded paper/);assert.deepEqual(d.state,saved);
    await send('Check my inventory');assert.deepEqual(d.state,saved);
    await send('Any leads?');assert.match(d.narration,/No confirmed sighting/);assert.deepEqual(d.state,saved);
    assert.equal(d.narration.includes('Your log records your climbs'),log==='shared');
    await send('Ask Kade whether his sister reached floor 7');assert.match(d.narration,/don’t know which floor/);assert.deepEqual(d.state,saved);
    await send('Review Kade’s search');assert.deepEqual(d.state,saved);
    await send('What does that mean?');assert.match(d.narration,/spare number, not a witness/);assert.deepEqual(d.state,saved);
    await send('Review Kade’s search');assert.match(d.narration,/own earlier climbs/);assert.match(d.narration,/tally marks are in your handwriting/);assert.doesNotMatch(d.narration,/hidden door responds/);assert.deepEqual(d.state,saved);
    await send(command);assert.deepEqual(d.state,saved);
    await send('Ask Iri about Kade’s search');
    assert.match(d.narration,route==='public'?/notice at the desk is public/:/he can bring it himself/);
    assert.doesNotMatch(d.narration,/Your log records your climbs|sketches the landing|floor 7|hidden door/);
    assert.deepEqual(d.state,{...saved,conversation:d.state.conversation});
    assert.equal(d.state.conversation.person,'Warden Iri');saved=structuredClone(d.state);
    d=(await post('/api/campaign',{...identity,resumeOnly:true})).data;
    await send('Show my stats');await send('Why?');assert.match(d.narration,/intake entry is not a record/);assert.deepEqual(d.state,saved);
    await send('Ask Kade whether his sister reached floor 7');assert.match(d.narration,/Kade holds up the spare number/);assert.deepEqual(d.state,saved);
    await send('Ask Iri about Kade’s search');assert.deepEqual(d.state,saved);
    await send('Go to Floor 2 Gate');
    const away=structuredClone(d.state);
    await send(command);assert.match(d.narration,/Tower Lobby/);assert.deepEqual(d.state,away);
    await send('Ask Kade if anyone has seen his sister');assert.match(d.narration,/Tower Lobby/);assert.deepEqual(d.state,away);
    await send('Ask Iri about Kade’s search');assert.match(d.narration,/Warden Iri is at the Tower Lobby/);assert.deepEqual(d.state,away);
    await send('Review Kade’s search');assert.match(d.narration,/Her whereabouts and safety are not confirmed/);assert.doesNotMatch(d.narration,/hidden door responds/);assert.deepEqual(d.state,away);
    await send('Examine the seam in the Floor 2 gate');
    const found=structuredClone(d.state);
    await send('Review Kade’s search');assert.match(d.narration,/hidden door responds to your attempt counter/);assert.deepEqual(d.state,found);
    if(ending==='confront')await send('Go to Tower Lobby');
    await send(ending==='confront'?'Confront Warden Iri':'Open the door marked 0');
    assert.equal(d.state.ending.id,ending);
    assert.match(d.narration,route==='public'?ending==='door'?/two recruits have copied/:/leave Kade’s missing-person notice/:ending==='door'?/keeps his folded search note/:/check Kade’s private search note/);
    if(ending==='door'&&log==='private')assert.doesNotMatch(d.narration,/leaves his sister’s number on the step/);
    assert.equal(d.director.towerSearch.completed,true);assert.deepEqual(d.director.towerSearch.options,[]);assert.equal(d.director.towerSearch.reviewCommand,'Review Kade’s search');
    const ended=structuredClone(d.state);
    await send(command);assert.deepEqual(d.state,ended);
    d=(await post('/api/campaign',{...identity,resumeOnly:true})).data;
    await send('Review Kade’s search');assert.match(d.narration,/Her whereabouts and safety are not confirmed/);assert.match(d.narration,route==='public'?ending==='door'?/two recruits have copied/:/leave Kade’s missing-person notice/:ending==='door'?/keeps his folded search note/:/check Kade’s private search note/);
    assert.deepEqual(d.state,ended);
  }
});

test('Typos in visible actions and locations suggest exact commands without taking a turn',async()=>{
  for(const world of ['h','h-fire','h-wood','h-dual','t','p8']){
    const identity={world,key:key()};
    let d=(await post('/api/campaign',identity)).data;
    const send=async message=>{
      const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);return d=r.data;
    };
    const before=structuredClone(d.state);
    if(world.startsWith('h')){
      await send('Culitvate');
      assert.match(d.narration,/Did you mean “Cultivate”/);
      assert.deepEqual(d.state,before);assert.equal(d.resolved,false);
      d=(await post('/api/campaign',{...identity,resumeOnly:true})).data;
      await send('Cultivate');assert.equal(d.state.turn,before.turn+1);
      await send('Go to Sect Archve');assert.match(d.narration,/Did you mean “Go to Sect Archive”/);
      const after=structuredClone(d.state);await send('Go to Sect Archive');assert.equal(d.state.turn,after.turn+1);
    }else{
      const command=world==='t'?'Read the interface log':d.director.options[0];
      const typo=world==='t'?'Raed the interface log':command.replace(/(\p{L}{4})(\p{L})/u,'$1');
      assert.notEqual(typo,command);
      await send(typo);assert.match(d.narration,/Did you mean/);assert.ok(d.narration.includes(command));
      assert.deepEqual(d.state,before);assert.equal(d.resolved,false);
      await send(command);assert.equal(d.state.turn,before.turn+1);
      if(world==='t'){
        const saved=structuredClone(d.state);
        await send('Go to Stairwell Landng');assert.match(d.narration,/Did you mean “Go to Stairwell Landing”/);
        assert.deepEqual(d.state,saved);
        await send('Go to Stairwell Landing');assert.equal(d.state.turn,saved.turn+1);
      }
    }
    const saved=structuredClone(d.state);
    for(const probe of ['Culitvate?', 'Do not culitvate','Culitvate after I rest','Culitvate; Rest','abcdxyz','Go to an unknown hidden place']){
      await send(probe);assert.doesNotMatch(d.narration,/Did you mean/);assert.deepEqual(d.state,saved,probe);
    }
  }
});

test('Spelling hints reject ambiguous, exact, conditional and unavailable alternatives',async()=>{
  const {commandHint,availableTravel}=await import('../lib/command-hint.js');
  const {interpret}=await import('../lib/intent.js');
  const hint=(text,options)=>commandHint(interpret(text),options)?.narration;
  assert.match(hint('Rset',['Rest']),/“Rest”/);
  assert.match(hint('Cultivte',['Cultivate']),/“Cultivate”/);
  assert.match(hint('Cultivvate',['Cultivate']),/“Cultivate”/);
  assert.match(hint('Cultivaze',['Cultivate']),/“Cultivate”/);
  assert.equal(hint('Cultivate',['Cultivate','Cultivaze']),undefined);
  assert.equal(hint('Go to Halll',['Go to Hall','Go to Halls']),undefined);
  assert.equal(hint('Go to Halll',['Go to Hall','go to hall'])?.includes('“Go to Hall”'),true);
  assert.equal(hint('Read the lgo',['Read the log']),undefined); // too short to guess an object
  assert.equal(hint('Do not culitvate',['Cultivate']),undefined);
  assert.equal(hint('Culitvate or rest',['Cultivate']),undefined);
  assert.equal(hint('Culitvate; Rest',['Cultivate']),undefined);
  assert.equal(hint('Culitvate?',['Cultivate']),undefined);
  assert.equal(hint('Culitvate after I rest',['Cultivate']),undefined);
  assert.equal(hint('"Culitvate"',['Cultivate']),undefined);
  assert.equal(hint('Go to Sealed Chambr',availableTravel({destinations:[{command:'Go to Sealed Chamber',blockedBy:'Return to plaza'}]})),undefined);
  assert.equal(hint('Go to Sealed Chambr',['Go to Sect Archive']),undefined);
  assert.equal(hint('Go to Sealed Chambr',['Go to Sealed Chamber'])?.includes('“Go to Sealed Chamber”'),true);
});

test('Typo help follows the current cultivation chapter map without revealing blocked routes',async()=>{
  const identity={world:'h-fire',key:key()};
  let d=(await post('/api/campaign',identity)).data;
  const send=async message=>{
    const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});assert.equal(r.status,200,message);return d=r.data;
  };
  const before=structuredClone(d.state);
  await send('Go to Sealed Chambr');assert.doesNotMatch(d.narration,/Did you mean/);assert.deepEqual(d.state,before);
  for(const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter'])await send(line);
  const chapter=structuredClone(d.state);
  await send('Go to Bell Towr');assert.match(d.narration,/Did you mean “Go to Bell Tower”/);assert.deepEqual(d.state,chapter);
  await send('Go to Bell Tower');assert.equal(d.state.turn,chapter.turn+1);
  assert.equal(d.state.location,'Bell Tower');
  const atTower=structuredClone(d.state);
  await send('Go to Sealed Chambr');assert.doesNotMatch(d.narration,/Did you mean/);assert.deepEqual(d.state,atTower);
});

test('Visible first-lead spelling hints never mutate any preset or authored campaign',async()=>{
  const {commandHint}=await import('../lib/command-hint.js');
  const {interpret}=await import('../lib/intent.js');
  let checked=0;
  for(const world of ['t','n','v','a','s',...Array.from({length:14},(_,i)=>'p'+(i+1))]){
    const identity={world,key:key()};
    const d=(await post('/api/campaign',identity)).data;
    const command=d.director.options[0],match=/^(\p{L})(\p{L})(\p{L}{2,})/u.exec(command);
    if(!match)continue;
    const typo=match[2]+match[1]+command.slice(2);
    if(!commandHint(interpret(typo),d.director.options))continue;
    const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message:typo});
    assert.equal(r.status,200,world);
    assert.equal(r.data.resolved,false,world);assert.deepEqual(r.data.state,d.state,world);
    assert.ok(r.data.narration.includes('Did you mean “'+command+'”'),world+': '+r.data.narration);
    checked++;
  }
  assert.ok(checked>=15,'first leads checked: '+checked);
});

test('Technique recommendations use actual root, readiness, goal, mastery and effective recovery',async()=>{
  const {resolveCultivation,cultivationProfile}=await import('../lib/cultivation.js');
  const {newCampaign}=await import('../lib/core.js');
  const {worlds}=await import('../public/worlds.js');
  const {interpret}=await import('../lib/intent.js');
  const w=worlds.find(w=>w.id==='h');
  const ask=(s,text)=>{
    const before=structuredClone(s);const r=resolveCultivation(w,s,interpret(text),[]);
    assert.ok(r,text);assert.equal(r.resolved,false);assert.deepEqual(s,before,text);return r.narration;
  };
  const unknown=newCampaign(w).state;
  assert.match(ask(unknown,'What is my strongest technique?'),/root is not confirmed/);
  assert.doesNotMatch(ask(unknown,'What is my strongest technique?'),/Hollow Draw|Quiet Singularity/);
  const table=[
    ['fire','Solar Meridian Crown'],
    ['wood','Verdant Heart'],
    ['earth','Deepstone Bastion'],
    ['metal','Silver Concord'],
    ['dual','Solar Meridian Crown'],
    ['void','Quiet Singularity']
  ];
  for(const [root,xp] of table){
    const s=newCampaign({...w,variant:root}).state;
    s.rootPath=root;s.clues=['first','second','third'];
    s.progression={...s.progression,level:10,stage:1,realm:'Spirit Core — Stage 1'};
    s.stats={...s.stats,qi:60,qiMax:100,energy:60,hp:70,hpMax:100};
    const p=cultivationProfile(w,s);
    const chosen=p.techniques.find(t=>t.name===xp);
    assert.match(ask(s,'Which technique is best for XP?'),new RegExp(xp+'[^\\n]*'+chosen.qi+' Qi[^\\n]*'+chosen.energy+' energy'));
    assert.match(ask(s,'What is my strongest technique?'),/not a damage ranking/);
    s.techniqueMastery={[xp]:6};
    const mastered=cultivationProfile(w,s).techniques.find(t=>t.name===xp);
    assert.match(ask(s,'Which technique is best for XP?'),new RegExp(xp+'[^\\n]*'+mastered.qi+' Qi[^\\n]*'+mastered.energy+' energy[^\\n]*Mastered'));
    const efficient=ask(s,'Most efficient technique for XP');
    assert.match(efficient,/XP per energy/);
    if(root==='fire'||root==='dual'){
      s.techniqueMastery['Ember Thread']=6;
      assert.match(ask(s,'Most efficient technique for XP'),/Ember Thread.*2 XP.*10 Qi and 1 energy/);
    }
    let qi=ask(s,'Which technique should I use for Qi?');
    assert.match(qi,root==='void'?/Stillstar Return.*24 Qi/:/Still Breath.*10 Qi/);
    s.stats.qi=98;qi=ask(s,'What is the best technique for Qi recovery?');assert.match(qi,/Still Breath.*2 Qi/);
    s.stats.qi=100;assert.match(ask(s,'Best technique for Qi'),/already full/);
    s.stats.qi=60;
    if(root==='wood'){
      const healing=ask(s,'What is the best technique for healing?');
      assert.match(healing,/Verdant Heart.*15 HP/);
      s.stats.hp=98;assert.match(ask(s,'Best technique for HP'),/Vital Bloom.*2 HP/);
      s.stats.hp=100;assert.match(ask(s,'Best technique for HP'),/already full/);
    }else assert.match(ask(s,'Best technique for healing'),/no healing technique/);
    if(root==='dual'||root==='earth'){
      assert.match(ask(s,'Best technique for defense'),root==='dual'?/Stillwater Veil/:/Stonepress Form/);
      s.trainingShield=true;assert.match(ask(s,'Best technique for defense'),/already have a shield/);
      delete s.trainingShield;
    }else assert.match(ask(s,'Best technique for defense'),/no shield technique/);
    s.stats.energy=0;assert.match(ask(s,'Best technique for XP'),/No XP technique is ready.*Rest first/s);
    s.stats.energy=60;s.stats.hp=0;
    assert.match(ask(s,'Best technique for XP'),/No XP technique is ready.*HP is 0/s);
    s.stats.hp=70;
    const prior=s.progression;
    s.progression={...prior,level:3,stage:3,realm:'Body Tempering — Stage 3'};
    s.prismOffer=true;s.stats.qi=s.stats.qiMax;s.stats.xp=30;
    assert.match(ask(s,'Best technique for XP'),/trial choice is waiting/);
    delete s.prismOffer;s.progression=prior;s.stats.qi=60;
    s.stats.energy=60;s.location='Sect Archive';
    assert.match(ask(s,'Ask Lin which technique is best for XP'),/Lin is at/);
    assert.match(ask(s,'Best technique for XP'),/Testing Plaza/);
    s.location=w.setting;s.progression={...s.progression,level:12,stage:3,realm:'Spirit Core — Stage 3'};
    assert.match(ask(s,'Best technique for XP'),/highest playable stage/);
  }
});

test('relationship scores reflect actual choices, signed standing and known characters only',async()=>{
  const play=async world=>{
    const campaign=key();let d=(await open(campaign,world)).data;
    const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data;};
    const read=async(message,pattern)=>{
      const before=structuredClone(d.state);const r=await send(message);assert.match(r.narration,pattern,message);
      assert.equal(r.resolved,false);assert.deepEqual(r.state,before,message);return r;
    };
    return {send,read,get:()=>d,reload:async()=>d=(await open(campaign,world)).data};
  };
  for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal']){
    const g=await play(world);
    assert.deepEqual(g.get().director.relationships,{trust:[{name:'Examiner Lin',trust:0}],standing:[]});
    await g.read('How much does Lin trust me?',/Examiner Lin — Trust: 0/);
    await g.read('How much does Mei trust me?',/No visible recorded trust score/);
    await g.read('How much does Jae trust me?',/No visible recorded trust score/);
    await g.send('Ask Jae to check the watch roster');
    const jae=g.get().state.relationships.find(r=>r.name==='Guard Jae').trust;
    await g.read('How much does Jae trust me?',new RegExp('Guard Jae — Trust: '+jae));
    await g.read('Ask Lin how much do you trust me?',/Examiner Lin — Trust: 0/);
    for(const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven'])await g.send(line);
    await g.read('Ask Jae how much do you trust me?',/not here to answer/);
    await g.read('How much does Jae trust me?',new RegExp('Guard Jae — Trust: '+jae));
    await g.reload();
    await g.read('Show my relationships; Cultivate',/Guard Jae.*Trust:.*Send the next action separately/s);
    if(world!=='h')continue;
    for(const line of ['Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Tell Mei I promise to keep her safe','Ask Mei what the bell order said?','Go to Rain Court','Read the two ledgers aloud to everyone'])await g.send(line);
    assert.equal(g.get().state.chapterTwo.ending.id,'public');
    await g.reload();
    await g.read('What is my standing with Inner Council?',/Inner Council — Standing: -2/);
    await g.read('Show my relationships',/Outer Disciples — Standing: 3/);
  }
  const t=await play('t');
  await t.send('Read the interface log');await t.send('Show Kade the attempt log');
  await t.read('How much does Kade trust me?',/Recruit Kade — Trust: 1/);
  await t.send('Go to Stairwell Landing');await t.reload();
  await t.read('What is Kade’s trust score?',/Recruit Kade — Trust: 1/);
  await t.read('Ask Kade how much do you trust me?',/not here/);
  assert.ok(t.get().director.relationships.trust.some(r=>r.name==='Recruit Kade'&&r.trust===1));
  const n=await play('n');
  assert.ok(!n.get().director.relationships.trust.some(r=>r.name.includes('Quill')));
  await n.read('How much does Quill trust me?',/No visible recorded trust score/);
  const {relationshipPanel,resolveRelationshipQuery}=await import('../lib/relationship-query.js');
  const {buildCustomWorld}=await import('../lib/custom.js');
  const {startAdventure}=await import('../lib/adventure.js');
  const {interpret}=await import('../lib/intent.js');
  const custom=buildCustomWorld({genre:'Romance',setting:'Moon Festival',hero:'Ren',companion:'Tess'});
  custom.npcs.inf.name='Tess';
  const s=startAdventure(custom).state;
  assert.ok(!relationshipPanel(custom,s).trust.some(r=>r.name==='Tess'));
  assert.match(resolveRelationshipQuery(custom,s,interpret('How much does Tess trust me?')).narration,/ambiguous/);
  for(const line of ['Do you like me?','Ask Tess if she wants a date','Tell Tess my goal is to earn your trust','Do not show my relationships','If I show my relationships','Give Tess my trust score','Ask Tess why she trusts me','What is my reputation?']){
    assert.equal(resolveRelationshipQuery(custom,s,interpret(line)),undefined,line);
  }
});

test('current contacts agree with actual locations, early archive conversation and all chapter routes',async()=>{
  const play=async(world,custom)=>{
    const id={world,key:key(),...(custom?{custom}:{})};let d=(await post('/api/campaign',id)).data;
    const send=async message=>{const r=await post('/api/story',{...id,message,requestId:requestId(),revision:d.revision});assert.equal(r.status,200,message);return d=r.data;};
    const here=async(names,prompt='Who can I talk to?')=>{
      const old=structuredClone(d.state);await send(prompt);
      assert.deepEqual(d.director.peopleHere.map(p=>p.name),names,prompt);
      for(const name of names)assert.ok(d.narration.includes(name),d.narration);
      if(!names.length)assert.match(d.narration,/No named contacts/);
      assert.match(d.narration,/No time passed/);assert.deepEqual(d.state,old,prompt);assert.equal(d.resolved,false);
    };
    return {send,here,get:()=>d,reload:async()=>d=(await post('/api/campaign',id)).data};
  };
  for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal']){
    const g=await play(world);
    await g.here(['Examiner Lin','Guard Jae'],"Who's here?");
    await g.send('Go to Sect Archive');
    await g.here(['Wen Ruo']);
    await g.send('Who is Wen Ruo?');assert.match(g.get().narration,/keeps the Sect Archive/);
    for(const prompt of ['Ask Wen what grade my spirit root is','Ask Wen what can I do with my root?']){
      const early=structuredClone(g.get().state);await g.send(prompt);assert.match(g.get().narration,/Wen.*finished the examination/s);assert.doesNotMatch(g.get().narration,/folio seven|Void|Ancient Grade/);assert.deepEqual(g.get().state,early);
    }

    await g.send('Ask Wen about my examination');assert.match(g.get().narration,/Finish the examination/);
    assert.doesNotMatch(g.get().narration,/folio seven/i);
    await g.send('Ask him why');assert.doesNotMatch(g.get().narration,/folio seven/i);
    assert.equal(g.get().state.clues.length,0);
    await g.send('Tell Wen my name is Arin');
    await g.reload();await g.send('Ask Wen what my name is');
    assert.match(g.get().narration,/Arin/);
    await g.here(['Wen Ruo'],'Show me the people here; Cultivate');
    await g.send('Go to Testing Plaza');await g.here(['Examiner Lin','Guard Jae']);
    await g.reload();await g.send('Where is Wen Ruo?');assert.match(g.get().narration,/Wen Ruo is at the Sect Archive/);
    const away=structuredClone(g.get().state);await g.send('Ask Wen what grade my spirit root is');assert.match(g.get().narration,/Wen Ruo is at the Sect Archive/);assert.deepEqual(g.get().state,away);

    await g.send('Ask Wen what my name is');assert.match(g.get().narration,/isn’t here/);
  }
  for(const [decision,place,lead,npc] of [
    ['Read the two ledgers aloud to everyone','Rain Court','Ask Wen for the missing names','Wen Ruo'],
    ['Hand the proof to Lin','Testing Plaza','Check Lin’s second seal','Examiner Lin'],
    ['Make a deal with Sui to open the south gate','Rain Court','Ask Mei for the gate tally','Courier Mei']
  ]){
    const g=await play('h');
    for(const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal'])await g.send(line);
    await g.here([]);
    for(const line of ['Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower'])await g.send(line);
    await g.here(['Courier Mei'],'Who is nearby?');
    for(const line of ['Tell Mei I promise to keep her safe','Ask Mei what the bell order said?','Go to Rain Court'])await g.send(line);
    await g.here(['Marshal Sui']);
    if(place==='Testing Plaza')await g.send('Go to Testing Plaza');
    await g.send(decision);assert.ok(g.get().state.chapterTwo.ending);
    await g.send('Continue to Chapter III');await g.reload();await g.here([npc],'Who can I speak to here?');
    await g.send(lead);await g.send('Go to South Gate');await g.here(['Marshal Sui']);
  }
  const t=await play('t');
  await t.here(['Warden Iri','Recruit Kade']);
  await t.send('Go to Stairwell Landing');await t.here([],"Who's here?");
  const n=await play('n');await n.here(['Officer Pike']);
  await n.send('Go to Tower Lobby');await n.here(['Dr. Mara Quill']);
  const {byPreset,buildCustomWorld,adventureNpcLocation}=await import('../lib/custom.js');
  for(const world of Object.keys(byPreset)){
    const g=await play(world),w=byPreset[world];
    await g.here(Object.values(w.npcs).filter(n=>adventureNpcLocation(w,{location:w.start,clues:[]},n)===w.start).map(n=>n.name));
  }
  const custom={genre:'Mystery',setting:'Amber Harbor',hero:'Ren',companion:'Tess'};
  const w=buildCustomWorld(custom),g=await play(w.id,custom);
  assert.ok(g.get().director.peopleHere.some(p=>p.name==='Tess'));
  while(!g.get().state.ending){
    await g.send(g.get().director.options[0]);assert.ok(g.get().director.peopleHere.some(p=>p.name==='Tess'));
  }
  const finished=structuredClone(g.get().state);await g.send("Who's here?");
  assert.match(g.get().narration,/adventure is complete/);assert.deepEqual(g.get().state,finished);
});

test('Deepstone Earth path is an independent playable root with real defense, chapter leads, mastery and all three trials',async()=>{
  const {rootPathCatalog,rootVariantById,rootVariantByType,worlds}=await import('../public/worlds.js');
  const {newCampaign}=await import('../lib/core.js');
  const {resolveCultivation}=await import('../lib/cultivation.js');
  const {resolveOrdinarySparring,resolveQiSparring}=await import('../lib/qi-sparring.js');
  const {interpret}=await import('../lib/intent.js');
  assert.deepEqual(rootPathCatalog.map(p=>p.id),['h-dual','h-fire','h-wood','h-earth','h-metal']);
  for(const p of rootPathCatalog){
    assert.equal(rootVariantById(p.id),p);assert.equal(rootVariantByType(p.variant),p);
  }
  assert.equal(rootVariantById('h-earthx'),undefined);
  const campaign=key(),world='h-earth';
  let original=(await open(campaign,'h')).data;
  const launch=(await story(campaign,original.revision,'Reset the game and give me an Earth spirit root')).data;
  assert.equal(launch.launch,'earth');assert.deepEqual(launch.state,original.state);
  const mixed=(await story(campaign,launch.revision,'Reset with an Earth and Fire spirit root')).data;
  assert.equal(mixed.launch,undefined);assert.deepEqual(mixed.state,original.state);
  assert.match(mixed.narration,/mixed root is not available/);
  let data=(await open(campaign,world)).data;
  const send=async(message,extra={})=>{
    const r=await story(campaign,data.revision,message,{world,...extra});assert.equal(r.status,200,message);return data=r.data;
  };
  const noSpend=async(message,expected)=>{
    const old=structuredClone(data.state);await send(message);assert.equal(data.resolved,false,message);assert.deepEqual(data.state,old,message);
    if(expected)assert.match(data.narration,expected,message);
  };
  const reload=async()=>data=(await open(campaign,world)).data;
  assert.deepEqual(data.state.spiritRoot,{elements:['Earth'],grade:'Normal',kind:'Single element',name:'Deepstone',confirmed:true});
  assert.equal(data.state.stats.qi,80);assert.equal(data.state.rootPath,'earth');assert.equal(data.state.cultivation.training.gain,8);
  assert.match(data.turns[0].text,/Earth root, Normal Grade/);
  assert.deepEqual(data.state.cultivation.techniques.map(t=>[t.name,t.unlocked]),[
    ['Still Breath',true],['Stonepress Form',true],['Faultline Lattice',false],['Mountain Frame',false],['Deepstone Bastion',false]]);
  await noSpend('What is my spirit toot?',/Earth.*Normal Grade/);
  await noSpend('What does my root do?',/Stonepress Form.*Faultline Lattice.*Mountain Frame.*Deepstone Bastion/s);
  await noSpend('Best technique for defense',/Stonepress Form.*8 Qi and 3 energy/s);
  await noSpend('Use Faultline Lattice',/unlocks at Qi Condensation/);
  await noSpend('Use Ember Thread',/requires Fire/);
  await noSpend('Use Stonepress Form on Jae',/not for use on people/);
  await noSpend('Use Stonepress Form; Rest',/No Qi or time spent/);
  const before=structuredClone(data.state),receipt=requestId(),revision=data.revision;
  await send('Use Stonepress Form',{requestId:receipt});
  assert.equal(data.state.stats.qi,before.stats.qi-8);assert.equal(data.state.stats.energy,before.stats.energy-3);
  assert.equal(data.state.stats.xp,before.stats.xp+1);assert.equal(data.state.turn,before.turn+1);
  assert.equal(data.state.trainingShield,true);
  const duplicate=(await story(campaign,revision,'Use Stonepress Form',{world,requestId:receipt})).data;
  assert.equal(duplicate.duplicate,true);assert.deepEqual(duplicate.state,data.state);
  for(let i=1;i<6;i++)await send('Use Stonepress Form');
  assert.equal(data.state.techniqueMastery['Stonepress Form'],6);
  let skill=data.state.cultivation.techniques.find(t=>t.name==='Stonepress Form');
  assert.equal(skill.qi,6);assert.equal(skill.energy,2);assert.equal(skill.mastery,'Mastered');
  await noSpend('Best technique for defense',/already have a shield/);
  await reload();assert.equal(data.state.trainingShield,true);
  // Deterministic local rolls verify one shield only, without relying on chance.
  const variant=rootVariantById(world),w={...worlds[0],variant:variant.variant},s=newCampaign(w).state;
  const form=resolveCultivation(w,s,interpret('Use Stonepress Form'),[]);
  assert.equal(form.resolved,true);assert.equal(s.trainingShield,true);
  const guide=resolveOrdinarySparring(w,s,interpret('Can I spar?'));
  assert.match(guide.narration,/training shield/);assert.doesNotMatch(guide.narration,/Water shield/);
  const hp=s.stats.hp;
  assert.match(resolveOrdinarySparring(w,s,interpret('Spar with the training effigy'),()=>1).narration,/shield catches/);
  assert.equal(s.stats.hp,hp);assert.equal(s.trainingShield,false);
  assert.match(resolveOrdinarySparring(w,s,interpret('Spar with the training effigy'),()=>1).narration,/lose 6 HP/);
  s.progression.level=4;s.progression.realm='Qi Condensation — Stage 1';s.trainingShield=true;
  assert.match(resolveQiSparring(w,s,interpret('Spar with Qi'),()=>1).narration,/Earth Qi.*shield catches/s);
  assert.equal(s.trainingShield,false);
  for(const [line,pattern] of [
    ['Inspect the pillar',/Dust settles/],['Inspect the prism',/grains of clay/],
    ['Go to Sect Archive',/arrive/],['Read folio seven',/Deepstone root/],
    ['Go to Testing Plaza',/arrive/],['Enter the Sealed Chamber',/arrive/],
    ['Inspect the chamber seal',/requisition/],['Go to Testing Plaza',/arrive/],['Tell Lin about the murder plan',/chapter is complete/i]
  ]){await send(line);assert.match(data.narration,pattern,line);}
  const train=async(level,ready)=>{
    for(let i=0;i<60&&!(data.state.progression.level===level&&(!ready||data.state.stats.qi===100));i++)
      await send(data.state.stats.energy<data.state.cultivation.training.cost?'Rest':'Train to the next stage');
    assert.equal(data.state.progression.level,level);if(ready)assert.ok(data.state.cultivation.next.prepared);
    if(ready&&data.state.stats.energy<4)await send('Rest');
  };
  const refill=async(qi,energy=8)=>{
    while(data.state.stats.energy<energy)await send('Rest');
    for(let i=0;i<15&&data.state.stats.qi<qi;i++){if(data.state.stats.energy<4)await send('Rest');await send('Use Still Breath');}
    assert.ok(data.state.stats.qi>=qi);
    while(data.state.stats.energy<energy)await send('Rest');
  };
  await train(3,true);await send('Take the Prism Trial independently');assert.equal(data.state.progression.level,4);
  await refill(70,30);
  await send('Use Faultline Lattice');assert.match(data.narration,/spread the load/);
  await send('Demonstrate my root to Jae');assert.match(data.narration,/grains of dust.*unmarked frame/s);assert.doesNotMatch(data.narration,/undefined/);
  await send('Ask Jae about the second signal');await send('Inspect the signal plate');assert.match(data.narration,/Earth Qi.*mounting pins/s);
  await send('Go to Sect Archive');await send('Ask Wen about the signal schedule');await send('Go to Testing Plaza');await send('Sound the courier warning');
  assert.equal(data.state.secondSignal.choice,'warning');
  await train(6,true);await send('Take the Chamber Trial');await send('Steady the practice seal');assert.equal(data.state.progression.level,7);
  await refill(70,20);await send('Use Mountain Frame');assert.match(data.narration,/share the weight evenly/);
  for(const line of ['Read the letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower'])await send(line);
  assert.ok(data.director.options.includes('Use Stonepress Form on the threshold dust'));
  const lead='Use Stonepress Form on the threshold dust';
  await noSpend(lead+'?',/Asking does not spend/);await noSpend(lead+'; Rest',/on its own/);
  const prior=structuredClone(data.state);skill=prior.cultivation.techniques.find(t=>t.name==='Stonepress Form');
  await send(lead);assert.equal(data.state.stats.qi,prior.stats.qi-skill.qi);assert.equal(data.state.stats.energy,prior.stats.energy-skill.energy);
  assert.equal(data.state.stats.xp,prior.stats.xp+1);assert.match(data.state.chapterTwo.evidence.rootLead,/pressure impressions/);
  assert.equal(data.state.trainingShield,prior.trainingShield);
  await reload();await noSpend(lead,/already found/);
  await send('Go to Testing Plaza');await send('Give Lin the evidence for a private inquiry');assert.equal(data.state.chapterTwo.ending.id,'inquiry');
  await train(9,true);await send('Attempt the Silent Bell Trial');assert.equal(data.state.progression.level,10);
  await refill(50,10);await send('Use Deepstone Bastion');assert.match(data.narration,/five points/);
  await train(12,false);assert.equal(data.state.cultivation.next,null);
  await refill(40,20);await send('Continue to Chapter III');
  const trace='Trace the second seal with Qi';
  await noSpend(trace+'?',/one turn/);
  const traceBefore=structuredClone(data.state),traceSkill=traceBefore.cultivation.techniques.find(t=>t.name==='Faultline Lattice');
  await send(trace);assert.match(data.narration,/shallow depression/);assert.equal(data.state.chapterThree.traceTechnique,'Faultline Lattice');
  assert.equal(data.state.stats.qi,traceBefore.stats.qi-traceSkill.qi);assert.equal(data.state.stats.energy,traceBefore.stats.energy-traceSkill.energy);
  assert.equal(data.state.stats.xp,traceBefore.stats.xp+1);assert.equal(data.state.trainingShield,traceBefore.trainingShield);
  await reload();await noSpend(trace,/already/);await send('Go to South Gate');await send('Post the shared record');
  assert.equal(data.state.chapterThree.ending.id,'public');assert.match(data.narration,/Qi-traced seal impression/);
  assert.equal((await open(campaign,'h')).data.state.rootPath,undefined);
  assert.deepEqual((await open(campaign,'h')).data.state,original.state);
  assert.equal((await open(campaign,'h-fire')).data.state.rootPath,'fire');
  assert.equal((await open(campaign,'h-earthx')).status,400);
});

test('training shields expose their real source and one-miss limit without stacking or rewriting older saves',async()=>{
  const {resolveCultivation,cultivationProfile}=await import('../lib/cultivation.js');
  const {resolveOrdinarySparring,resolveQiSparring}=await import('../lib/qi-sparring.js');
  const {newCampaign}=await import('../lib/core.js');
  const {worlds}=await import('../public/worlds.js');
  const {interpret}=await import('../lib/intent.js');
  const original=worlds.find(w=>w.id==='h');
  for(const [root,first,drill] of [['dual','Stillwater Veil','Steam Spiral'],['earth','Stonepress Form','Faultline Lattice']]){
    const w={...original,variant:root},s=newCampaign(w).state;
    const profile=()=>cultivationProfile(w,s);
    const send=line=>resolveCultivation(w,s,interpret(line),[]);
    const ask=(line,pattern)=>{
      const before=structuredClone(s);const r=send(line);
      assert.equal(r.resolved,false);assert.match(r.narration,pattern,line);assert.deepEqual(s,before,line);
    };
    assert.deepEqual(profile().shieldInfo,{ready:false,remainingMisses:0,source:null});
    ask('Do I have a shield?',/No training shield is active.*0 missed strikes/);
    assert.ok(send('Use '+first).resolved);
    assert.deepEqual(profile().shieldInfo,{ready:true,remainingMisses:1,source:first});
    for(const question of ['Is my shield active?','What is my shield source?','How many hits can my shield block?','Do training shields stack?','Ask Lin is my shield still ready?']){
      ask(question,new RegExp(first+'.*1 missed strike.*do not stack','s'));
    }
    s.progression={level:4,stage:1,realm:'Qi Condensation — Stage 1'};
    const before=structuredClone(s.stats);
    assert.match(send('Use '+drill).narration,/keep your existing shield ready.*do not stack/);
    assert.equal(s.trainingShieldSource,first);assert.equal(s.stats.xp,before.xp+3);
    assert.equal(profile().shieldInfo.remainingMisses,1);
    s.location='Sect Archive';ask('Ask Lin is my shield active?',/Lin is at the Testing Plaza/);
    ask('Is my shield active?',new RegExp(first));
    s.location=w.setting;s.stats.energy=100;s.stats.qi=100;
    const hp=s.stats.hp;
    assert.match(resolveOrdinarySparring(w,s,interpret('Spar'),()=>20).narration,/clean hit/);
    assert.equal(s.trainingShieldSource,first);
    assert.match(resolveQiSparring(w,s,interpret('Spar with Qi'),()=>1).narration,/shield catches/);
    assert.equal(s.stats.hp,hp);assert.equal(s.trainingShieldSource,undefined);
    assert.deepEqual(profile().shieldInfo,{ready:false,remainingMisses:0,source:null});
    assert.match(resolveOrdinarySparring(w,s,interpret('Spar'),()=>1).narration,/lose 6 HP/);
    assert.equal(s.stats.hp,hp-6);
    // A pre-source save with an active shield remains active and anonymous.
    s.trainingShield=true;delete s.trainingShieldSource;
    ask('What is my shield status?',/original technique was not recorded.*1 missed strike/s);
    assert.ok(send('Use '+drill).resolved);assert.equal(profile().shieldInfo.source,null);
    assert.match(resolveOrdinarySparring(w,s,interpret('Spar'),()=>1).narration,/shield catches/);
    assert.equal(profile().shieldInfo.remainingMisses,0);
    assert.ok(send('Use '+drill).resolved);assert.equal(profile().shieldInfo.source,drill);
  }
  for(const [world,technique] of [['h-dual','Stillwater Veil'],['h-earth','Stonepress Form']]){
    const campaign=key();let d=(await open(campaign,world)).data;
    const send=async(message,id=requestId())=>{
      const r=await story(campaign,d.revision,message,{world,requestId:id});assert.equal(r.status,200,message);return d=r.data;};
    const id=requestId(),rev=d.revision;await send('Use '+technique,id);
    const activated=structuredClone(d.state);assert.equal(activated.trainingShieldSource,technique);
    const dup=await story(campaign,rev,'Use '+technique,{world,requestId:id});assert.ok(dup.data.duplicate);
    assert.deepEqual(dup.data.state,activated);
    d=(await open(campaign,world)).data;assert.deepEqual(d.state,activated);
    await send('How many hits can my shield block?; Rest');assert.match(d.narration,/1 missed strike.*Send the next action separately/s);
    assert.deepEqual(d.state,activated);
    await send('Spar');const result=structuredClone(d.state);
    if(d.check.total>=12){assert.equal(result.trainingShieldSource,technique);}
    else assert.equal(result.trainingShieldSource,undefined);
    d=(await open(campaign,world)).data;assert.deepEqual(d.state,result);
    await send('Is my shield active?');assert.deepEqual(d.state,result);
    assert.match(d.narration,result.trainingShield?/active: raised by/:/No training shield is active/);
  }
  const unknown=newCampaign(original).state;
  const noShield=resolveCultivation(original,unknown,interpret('What is my shield status?'),[]);
  assert.doesNotMatch(noShield.narration,/Void|Hollow Draw|Ancient/);
});

test('Measured steps offer a saved one-roll focus bonus independent of shield, training and trials',async()=>{
  const {resolveCultivation,cultivationProfile}=await import('../lib/cultivation.js');
  const {resolveTrainingFocus,trainingFocusProfile,resolveOrdinarySparring,resolveQiSparring,ordinarySparProfile,qiSparProfile}=await import('../lib/qi-sparring.js');
  const {interpret}=await import('../lib/intent.js');
  const world={id:'h',setting:'Azure Sect — Testing Plaza'};
  for(const rootPath of ['fire','dual','wood','earth','metal',undefined]){
    const fresh=()=>({rootPath,clues:['one','two','three'],location:world.setting,progression:{level:4,realm:'Qi Condensation — Stage 1'},stats:{hp:4,hpMax:100,qi:8,qiMax:100,energy:6,energyMax:100,xp:15}});
    for(const [spar,cmd,dc,xp,qi] of [[resolveOrdinarySparring,'Spar',9,2,0],[resolveQiSparring,'Spar with Qi',5,3,8]]){
      for(let roll=1;roll<=20;roll++)for(const shield of [false,true]){
        const s=fresh();s.trainingShield=shield;const before=structuredClone(s);
        assert.equal(resolveTrainingFocus(world,s,interpret('Practice measured steps')).resolved,true);
        assert.deepEqual(s.stats,{...before.stats,energy:4});
        assert.equal(trainingFocusProfile(world,s).ready,true);
        assert.equal(ordinarySparProfile(world,s).chance,60);assert.equal(qiSparProfile(world,s).chance,80);
        const prepared=structuredClone(s);
        for(const line of ['Practice measured steps','Should I practice measured steps?','Do not practice measured steps','What is my focus status?','Practice measured steps; Spar','Prepare sparring focus after I rest']){
          assert.equal(resolveTrainingFocus(world,s,interpret(line)).resolved,false,line);assert.deepEqual(s,prepared,line);
        }
        const info=spar(world,s,interpret(cmd+'?'),()=>{throw Error('no roll on question');});
        assert.match(info.narration,/Prepared focus/);assert.deepEqual(s,prepared);
        const result=spar(world,s,interpret(cmd),()=>roll);
        assert.deepEqual(result.check,{total:roll,dc});assert.match(result.narration,/prepared focus is used/);
        assert.equal(s.trainingFocus,undefined);assert.equal(s.stats.energy,0);
        assert.equal(s.stats.qi,8-qi);assert.equal(s.stats.xp,15+(roll>=dc?xp:0));
        assert.equal(s.stats.hp,roll>=dc||shield?4:0);
        assert.equal(Boolean(s.trainingShield),shield&&roll>=dc);
        assert.equal(ordinarySparProfile(world,s).chance,45);assert.equal(qiSparProfile(world,s).chance,65);
      }
    }
    for(const [alter,pattern] of [[s=>s.stats.hp=0,/HP is 0/],[s=>s.stats.energy=1,/2 energy/],[s=>s.location='Sect Archive',/Testing Plaza/]]){
      const s=fresh();alter(s);const before=structuredClone(s);
      assert.match(resolveTrainingFocus(world,s,interpret('Practice measured steps')).narration,pattern);
      assert.deepEqual(s,before);
    }
    const s=fresh();s.trainingFocus=true;
    for(const [alter,spar,cmd] of [[s=>s.stats.energy=3,resolveOrdinarySparring,'Spar'],[s=>s.stats.qi=7,resolveQiSparring,'Spar with Qi'],[s=>s.location='Sect Archive',resolveOrdinarySparring,'Spar']]){
      const blocked=structuredClone(s);alter(blocked);const before=structuredClone(blocked);
      assert.equal(spar(world,blocked,interpret(cmd),()=>{throw Error('blocked roll');}).resolved,false);
      assert.deepEqual(blocked,before);
    }
  }
  for(const world of ['h','h-earth']){
    const campaign=key();let d=(await open(campaign,world)).data;
    const send=async(message,id=requestId())=>{const r=await story(campaign,d.revision,message,{world,requestId:id});assert.equal(r.status,200,message);return d=r.data;};
    const start=structuredClone(d.state);
    for(const line of ['Can I practice measured steps?','Practice measured steps; Spar','Do not practice measured steps','Practice measured steps after I rest']){
      await send(line);assert.deepEqual(d.state,start,line);
    }
    const id=requestId(),rev=d.revision;await send('Practice measured steps',id);
    const ready=structuredClone(d.state);
    assert.equal(ready.turn,start.turn+1);assert.equal(ready.stats.energy,start.stats.energy-2);assert.equal(ready.trainingFocus,true);
    const dup=await story(campaign,rev,'Practice measured steps',{world,requestId:id});assert.ok(dup.data.duplicate);assert.deepEqual(dup.data.state,ready);
    d=(await open(campaign,world)).data;assert.deepEqual(d.state,ready);
    await send('How can I earn XP?');assert.match(d.narration,/60% chance/);assert.deepEqual(d.state,ready);
    await send('Cultivate');assert.equal(d.state.trainingFocus,true);
    await send('Spar');assert.equal(d.check.dc,9);assert.equal(d.state.trainingFocus,undefined);
    d=(await open(campaign,world)).data;assert.equal(d.state.trainingFocus,undefined);assert.equal(d.state.cultivation.effigy.ordinarySparring.chance,45);
  }
});

test('Silver Chime Metal is an independent root with precision training, costs, all three trials and alternate chapter leads',async()=>{
  const {rootVariantById,worlds}=await import('../public/worlds.js');
  const {newCampaign}=await import('../lib/core.js');
  const {resolveCultivation}=await import('../lib/cultivation.js');
  const {resolveOrdinarySparring,resolveQiSparring}=await import('../lib/qi-sparring.js');
  const {interpret}=await import('../lib/intent.js');
  const campaign=key(),world='h-metal';
  const original=(await open(campaign,'h')).data;
  const launch=(await story(campaign,original.revision,'Reset with a Metal spirit root')).data;
  assert.equal(launch.launch,'metal');assert.deepEqual(launch.state,original.state);
  for(const line of ['Reset with an Earth and Metal spirit root','Reset with a Metal and Water spirit root']){
    const mixed=(await story(campaign,(await open(campaign,'h')).data.revision,line)).data;
    assert.equal(mixed.launch,undefined);assert.deepEqual(mixed.state,original.state);assert.match(mixed.narration,/mixed root is not available/);
  }
  let d=(await open(campaign,world)).data;
  const send=async(message,extra={})=>{const r=await story(campaign,d.revision,message,{world,...extra});assert.equal(r.status,200,message);return d=r.data;};
  const reload=async()=>d=(await open(campaign,world)).data;
  const noSpend=async(line,pattern)=>{const before=structuredClone(d.state);await send(line);assert.equal(d.resolved,false,line);assert.deepEqual(d.state,before,line);assert.match(d.narration,pattern,line);};
  assert.deepEqual(d.state.spiritRoot,{elements:['Metal'],grade:'Normal',kind:'Single element',name:'Silver Chime',confirmed:true});
  assert.equal(d.state.stats.qi,80);assert.equal(d.state.cultivation.training.gain,8);
  assert.deepEqual(d.state.cultivation.techniques.map(t=>[t.name,t.unlocked]),[['Still Breath',true],['Silver Thread',true],['True Tone Lattice',false],['Mirror Meridian',false],['Silver Concord',false]]);
  await noSpend('What is my spirit toot?',/Metal.*Normal Grade/);
  await noSpend('What does my root do?',/Silver Thread.*True Tone Lattice.*Mirror Meridian.*Silver Concord/s);
  await noSpend('Best technique for XP',/Silver Thread.*10 Qi and 3 energy/);
  await noSpend('Use True Tone Lattice',/unlocks at Qi Condensation/);
  await noSpend('Use Ember Thread',/requires Fire/);
  await noSpend('Use Silver Thread on Jae',/not for use on people/);
  await noSpend('Use Silver Thread; Rest',/No Qi or time spent/);
  const before=structuredClone(d.state),receipt=requestId(),revision=d.revision;
  await send('Use Silver Thread',{requestId:receipt});
  assert.equal(d.state.stats.energy,before.stats.energy-3);assert.equal(d.state.stats.qi,before.stats.qi-10);assert.equal(d.state.stats.xp,before.stats.xp+2);
  assert.equal(d.state.turn,before.turn+1);assert.equal(d.state.trainingFocus,true);assert.ok(!d.state.trainingShield);
  const duplicate=(await story(campaign,revision,'Use Silver Thread',{world,requestId:receipt})).data;
  assert.equal(duplicate.duplicate,true);assert.deepEqual(duplicate.state,d.state);
  for(let i=1;i<6;i++){await send('Use Silver Thread');assert.match(d.narration,/focus does not stack/);}
  let skill=d.state.cultivation.techniques.find(t=>t.name==='Silver Thread');assert.equal(skill.mastery,'Mastered');assert.equal(skill.qi,8);assert.equal(skill.energy,2);
  await reload();await noSpend('Is my focus ready?',/focus is ready/);
  const w={...worlds[0],variant:rootVariantById(world).variant},s=newCampaign(w).state;
  const use=()=>resolveCultivation(w,s,interpret('Use Silver Thread'),[]);
  assert.ok(use().resolved);assert.equal(s.trainingFocus,true);
  assert.equal(resolveOrdinarySparring(w,s,interpret('Spar'),()=>9).check.dc,9);assert.equal(s.trainingFocus,undefined);
  assert.ok(use().resolved);assert.equal(resolveOrdinarySparring(w,s,interpret('Spar'),()=>8).check.dc,9);assert.equal(s.trainingFocus,undefined);
  s.progression.level=4;s.progression.realm='Qi Condensation — Stage 1';
  assert.ok(use().resolved);const spar=resolveQiSparring(w,s,interpret('Spar with Qi'),()=>5);
  assert.equal(spar.check.dc,5);assert.match(spar.narration,/Metal Qi.*clean training hit/s);assert.equal(s.trainingFocus,undefined);
  for(const [line,pattern] of [['Inspect the pillar',/clear note/],['Inspect the prism',/sliver of silver/],['Go to Sect Archive',/arrive/],['Read folio seven',/Silver Chime root/],['Go to Testing Plaza',/arrive/],['Enter the Sealed Chamber',/arrive/],['Inspect the chamber seal',/requisition/],['Go to Testing Plaza',/arrive/],['Tell Lin about the murder plan',/chapter is complete/i]]){await send(line);assert.match(d.narration,pattern,line);}
  const train=async(level,ready)=>{
    for(let i=0;i<60&&!(d.state.progression.level===level&&(!ready||d.state.stats.qi===100));i++)await send(d.state.stats.energy<d.state.cultivation.training.cost?'Rest':'Train to the next stage');
    assert.equal(d.state.progression.level,level);if(ready)assert.ok(d.state.cultivation.next.prepared);if(ready&&d.state.stats.energy<4)await send('Rest');
  };
  const refill=async(qi,energy=8)=>{
    for(let i=0;i<15&&d.state.stats.qi<qi;i++){if(d.state.stats.energy<4)await send('Rest');await send('Use Still Breath');}
    assert.ok(d.state.stats.qi>=qi);while(d.state.stats.energy<energy)await send('Rest');
  };
  await train(3,true);await send('Take the Prism Trial independently');assert.equal(d.state.progression.level,4);
  await refill(70,30);await send('Use True Tone Lattice');assert.match(d.narration,/three small chimes/);
  await send('Demonstrate my root to Jae');assert.match(d.narration,/metal handle.*unmarked frame/s);assert.doesNotMatch(d.narration,/undefined/);
  await send('Ask Jae about the second signal');await send('Inspect the signal plate');assert.match(d.narration,/Metal Qi.*second, dull note/);
  await send('Go to Sect Archive');await send('Ask Wen about the signal schedule');await send('Go to Testing Plaza');await send('Sound the courier warning');assert.equal(d.state.secondSignal.choice,'warning');
  await train(6,true);await send('Take the Chamber Trial');await send('Redirect the surge');assert.equal(d.state.progression.level,7);
  await refill(70,20);await send('Use Mirror Meridian');assert.match(d.narration,/four notes/);
  // Spend the prepared focus before the affinity-based clue to prove the clue does not grant it.
  await send('Spar');assert.equal(d.state.trainingFocus,undefined);
  for(const line of ['Read the letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower'])await send(line);
  const lead='Use Silver Thread on the bell hinge';assert.ok(d.director.options.includes(lead));
  await noSpend(lead+'?',/Asking does not spend/);await noSpend(lead+'; Rest',/on its own/);
  const prior=structuredClone(d.state);skill=prior.cultivation.techniques.find(t=>t.name==='Silver Thread');
  await send(lead);assert.equal(d.state.stats.qi,prior.stats.qi-skill.qi);assert.equal(d.state.stats.energy,prior.stats.energy-skill.energy);
  assert.equal(d.state.stats.xp,prior.stats.xp+1);assert.match(d.state.chapterTwo.evidence.rootLead,/felt strip/);assert.equal(d.state.trainingFocus,undefined);
  await reload();await noSpend(lead,/already found/);
  await send('Go to Testing Plaza');await send('Give Lin the evidence for a private inquiry');assert.equal(d.state.chapterTwo.ending.id,'inquiry');
  await train(9,true);await send('Attempt the Silent Bell Trial');assert.equal(d.state.progression.level,10);
  await refill(50,10);await send('Use Silver Concord');assert.match(d.narration,/Five chimes/);
  await train(12,false);assert.equal(d.state.cultivation.next,null);
  await refill(40,20);await send('Continue to Chapter III');
  const trace='Trace the second seal with Qi';await noSpend(trace+'?',/one turn/);
  const traceBefore=structuredClone(d.state),traceSkill=traceBefore.cultivation.techniques.find(t=>t.name==='True Tone Lattice');
  await send(trace);assert.match(d.narration,/resonance changes/);assert.equal(d.state.chapterThree.traceTechnique,'True Tone Lattice');
  assert.equal(d.state.stats.qi,traceBefore.stats.qi-traceSkill.qi);assert.equal(d.state.stats.energy,traceBefore.stats.energy-traceSkill.energy);
  assert.equal(d.state.stats.xp,traceBefore.stats.xp+1);assert.equal(d.state.trainingFocus,traceBefore.trainingFocus);
  await reload();await noSpend(trace,/already/);await send('Go to South Gate');await send('Post the shared record');
  assert.equal(d.state.chapterThree.ending.id,'public');
  assert.deepEqual((await open(campaign,'h')).data.state,original.state);assert.equal((await open(campaign,'h-metalx')).status,400);
});

test('Focus source and purpose-specific guidance follow actual prepared state, old saves, skills and mastery',async()=>{
  const {resolveCultivation,cultivationProfile}=await import('../lib/cultivation.js');
  const {resolveOrdinarySparring,resolveQiSparring}=await import('../lib/qi-sparring.js');
  const {newCampaign}=await import('../lib/core.js');
  const {worlds}=await import('../public/worlds.js');
  const {interpret}=await import('../lib/intent.js');
  for(const variant of ['fire','dual','wood','earth','metal',undefined]){
    const w={...worlds[0],variant},s=newCampaign(w).state;
    const send=line=>resolveCultivation(w,s,interpret(line),[]);
    const ask=(line,pattern)=>{const before=structuredClone(s);const r=send(line);assert.equal(r.resolved,false,line);assert.match(r.narration,pattern,line);assert.deepEqual(s,before,line);};
    const focus=()=>cultivationProfile(w,s).effigy.focus;
    for(const line of ['Best technique for focus','Which technique is best for sparring focus?','Ask Lin what technique is best for accuracy?']){
      ask(line,variant==='metal'?/Silver Thread.*2 XP.*10 Qi and 3 energy.*Measured steps/is:
        variant===undefined?/root is not confirmed.*Practice measured steps/is:/no focus technique.*Practice measured steps/is);
    }
    if(variant===undefined){assert.doesNotMatch(send('Best technique for focus').narration,/Void|Ancient|Silver Thread/);}
    assert.equal(focus().source,null);assert.equal(focus().remainingRolls,0);
    assert.ok(send('Practice measured steps').resolved);
    assert.equal(s.trainingFocusSource,'Measured steps');assert.equal(focus().source,'Measured steps');assert.equal(focus().remainingRolls,1);
    for(const line of ['How many rolls does my focus last?','What prepared my focus?','Is my sparring focus still ready?','Do focus bonuses stack?','Ask Lin what is my focus source?']){
      ask(line,/Measured steps.*1 roll remaining/s);
    }
    ask('Best technique for focus',/already ready from Measured steps/);
    if(variant==='metal'){
      assert.match(send('Use Silver Thread').narration,/focus does not stack/);
      assert.equal(s.trainingFocusSource,'Measured steps');
    }
    const s1=structuredClone(s);s1.stats.energy=0;
    assert.equal(resolveOrdinarySparring(w,s1,interpret('Spar')).resolved,false);assert.equal(s1.trainingFocusSource,'Measured steps');
    const hit=resolveOrdinarySparring(w,s,interpret('Spar'),()=>20);assert.equal(hit.check.dc,9);assert.equal(s.trainingFocusSource,undefined);
    assert.equal(focus().source,null);assert.equal(focus().remainingRolls,0);
    s.trainingFocus=true;delete s.trainingFocusSource;ask('What is my focus source?',/original source was not recorded.*1 roll remaining/s);
    if(variant==='metal'){assert.ok(send('Use Silver Thread').resolved);assert.equal(focus().source,null);}
    assert.equal(resolveOrdinarySparring(w,s,interpret('Spar'),()=>1).check.dc,9);assert.equal(s.trainingFocusSource,undefined);
    if(variant==='metal'){
      Object.assign(s.stats,{qi:100,energy:100});
      assert.ok(send('Use Silver Thread').resolved);assert.equal(focus().source,'Silver Thread');
      s.progression={level:4,realm:'Qi Condensation — Stage 1',stage:1};
      assert.ok(send('Use True Tone Lattice').resolved);assert.equal(focus().source,'Silver Thread');
      assert.equal(resolveQiSparring(w,s,interpret('Spar with Qi'),()=>5).check.dc,5);assert.equal(s.trainingFocusSource,undefined);
      s.techniqueMastery['Silver Thread']=6;ask('Which technique is most efficient for focus?',/Silver Thread.*8 Qi and 2 energy.*Mastered/s);
      s.stats.qi=0;ask('Best technique for focus',/No focus technique is ready.*8 Qi and 2 energy.*Practice measured steps/s);
    }
    s.location='Sect Archive';ask('Ask Lin what is my focus source?',/Lin is at .*Testing Plaza/);
    ask('Best technique for focus',/Testing Plaza/);
  }
  const campaign=key(),world='h-metal';let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data;};
  await send('Which technique is best for sparring focus?');assert.match(d.narration,/Silver Thread/);
  const before=structuredClone(d.state);d=(await open(campaign,world)).data;await send('How much does it cost?');assert.match(d.narration,/10 Qi, 3 energy/);assert.deepEqual(d.state,before);
  await send('Use Silver Thread');const prepared=structuredClone(d.state);d=(await open(campaign,world)).data;
  assert.deepEqual(d.state,prepared);assert.equal(d.state.trainingFocusSource,'Silver Thread');
  await send('Ask Lin what prepared my focus?');assert.match(d.narration,/Silver Thread.*1 roll remaining/s);assert.deepEqual(d.state,prepared);
  await send('Use Silver Thread');assert.equal(d.state.trainingFocusSource,'Silver Thread');
  await send('Spar');assert.equal(d.check.dc,9);assert.equal(d.state.trainingFocusSource,undefined);
});

test('Orion gives Eun a personal reason to get home, two optional private preparations and distinct remembered endings',async()=>{
  const choices=['Help Eun record a message home','Give Eun time to write a private letter'];
  for(const mode of ['none','voice','letter'])for(const ending of ['turn','beacon']){
    const world='s',campaign=key();let d=(await open(campaign,world)).data;
    const send=async(message,extra={})=>{const r=await story(campaign,d.revision,message,{world,...extra});assert.equal(r.status,200,message);return d=r.data;};
    const reload=async()=>d=(await open(campaign,world)).data;
    const noChange=async(line,match)=>{const before=structuredClone(d.state);await send(line);assert.equal(d.resolved,false,line);assert.match(d.narration,match,line);assert.deepEqual(d.state,before,line);};
    assert.ok(!d.director.options.includes(choices[0]));
    await noChange('Ask Eun about her message home',/Check the navigation chart/);
    await noChange(choices[0],/Check the navigation chart/);
    for(const line of ['Analyze the signal','Go to Signal Lab','Run a voiceprint analysis in the lab','Go to bridge','Check the navigation chart'])await send(line);
    for(const label of ['Ask Eun about her message home',...choices])assert.ok(d.director.options.includes(label),label);
    await noChange('Ask Eun about her message home',/brother drew.*message home/s);
    await reload();await noChange('Ask her why',/brother thinks I never get scared/);
    await noChange('Did Eun send her message home?',/No message has been prepared or sent/);
    await noChange('Did she send it?',/No message has been prepared or sent/);
    await noChange('Can I read Eun’s private letter?',/has not written a private letter/);
    await noChange('Can I hear her message?',/has not recorded a voice message/);
    await noChange('Ask Eun about her message home',/brother drew/);

    await noChange('Ask it why',/Do you mean Eun/);
    // Unrelated speech and moving rooms cannot inherit the home topic.
    for(const probe of ['Should I '+choices[0].toLowerCase()+'?',choices[1]+'; Rest','Do not '+choices[0].toLowerCase(),choices[0]+' after I rest']){
      await noChange(probe,/No choice made|No action taken/);
    }
    await send('Go to Cargo Hold');await noChange(choices[0],/Eun is on the bridge/);
    await send('Go to bridge');await noChange('Ask Eun about her message home',/brother drew/);
    if(mode!=='none'){
      const label=choices[mode==='voice'?0:1],old=structuredClone(d.state),receipt=requestId(),rev=d.revision;
      await send(label,{requestId:receipt});
      assert.equal(d.state.orionHomeMessage,mode);assert.equal(d.state.turn,old.turn+1);
      for(const k of ['stats','clues','discovered','inventory','quests'])assert.deepEqual(d.state[k],old[k],k);
      assert.equal(d.state.relationships.find(x=>x.name==='Navigator Eun').trust,old.relationships.find(x=>x.name==='Navigator Eun').trust+1);
      assert.ok(d.state.npcKnowledge['Navigator Eun'].includes('home-message:'+mode));
      assert.ok(!d.director.options.includes(choices[0]));
      const duplicate=(await story(campaign,rev,label,{world,requestId:receipt})).data;
      assert.ok(duplicate.duplicate);assert.deepEqual(duplicate.state,d.state);
      await reload();await noChange('Ask her why',mode==='voice'?/brother hears every false note/:/keeps the notebook closed/);
      await noChange(choices[mode==='voice'?1:0],/already prepared/);
      await noChange('Can I read Eun’s private letter?',mode==='voice'?/has not written a private letter/:/That letter is for my brother/);
      await noChange('Ask her what she wrote',mode==='voice'?/has not written a private letter/:/That letter is for my brother/);
      await noChange('Can I hear her message?',mode==='voice'?/checked the playback.*not yours to play/s:/has not recorded a voice message/);
      await noChange('Did Eun send her message home?',/Nothing has been transmitted/);
      await reload();await noChange('Did she send it?',/Nothing has been transmitted/);
      await noChange('Did Eun write a private letter?',mode==='voice'?/has not written a private letter/:/Yes.*private letter/s);
      await noChange('Did Eun record a message home?',mode==='voice'?/Yes.*voice message/s:/has not recorded a voice message/);
      await noChange('Can I read her letter and then Rest?',/Ask one thing at a time/);
    }
    // Independently keep the existing evidence archive and warning path.
    await send('Go to Cargo Hold');await send('Examine the survey beacons in the cargo hold');
    if(mode==='voice')await send('Save findings to the survey tablet');
    await send('Go to bridge');
    if(mode==='letter')await send('Share the warning with Eun');
    if(ending==='beacon')await send('Go to cargo hold');
    await send(ending==='turn'?'Change course away from Orion':'Destroy the Orion beacon');
    assert.equal(d.state.ending.id,ending);
    if(mode==='none')assert.doesNotMatch(d.narration,/flight notebook|own recorder|private letter/);
    else assert.match(d.narration,mode==='voice'?(ending==='turn'?/Both messages stay with her/:/Eun’s own recorder/):(ending==='turn'?/leaves the letter folded/:/notebook away unopened/));
    assert.equal(d.narration.includes('survey tablet archive'),mode==='voice');
    assert.equal(ending==='turn'?d.narration.includes('in the outgoing warning'):d.narration.includes('saved a copy of the warning'),mode==='letter');
    await reload();await noChange('Ask Eun about her message home',mode==='voice'?/offline recorder/:mode==='letter'?/has not shared its contents/:/No message home was prepared/);
    await noChange(choices[0],/playthrough is complete/);
  }
});

test('Contextual player guide uses actual visible choices and local actors without executing actions',async()=>{
  const {buildCustomWorld,CUSTOM_GENRES}=await import('../lib/custom.js');
  const {playerGuide}=await import('../lib/player-guide.js');
  const {startAdventure}=await import('../lib/adventure.js');
  const {newCampaign}=await import('../lib/core.js');
  const {worlds}=await import('../public/worlds.js');
  const identities=['h','h-fire','h-dual','h-wood','h-earth','h-metal','t','n','v','a','s',...Array.from({length:14},(_,i)=>'p'+(i+1))].map(world=>({world}));
  for(const genre of CUSTOM_GENRES){
    const custom={genre,setting:'Glass Lantern',hero:'Ari',companion:'Tess'};
    identities.push({world:buildCustomWorld(custom).id,custom});
  }
  const check=(d)=>{
    const g=d.director.playerGuide;
    assert.equal(g.current,d.director.navigation.current);
    assert.ok(g.next===null||g.next===d.director.options[0]);
    assert.ok(g.travel===null||d.director.navigation.destinations.some(x=>x.command===g.travel&&!x.blockedBy));
    assert.ok(g.actor===null||d.director.peopleHere.some(x=>x.name===g.actor));
    if(d.state.ending){assert.equal(g.next,null);assert.equal(g.travel,null);assert.equal(g.actor,null);}
    return g;
  };
  for(const identity of identities){
    const id={...identity,key:key()};let d=(await post('/api/campaign',id)).data;
    const send=async message=>{const r=await post('/api/story',{...id,revision:d.revision,requestId:requestId(),message});assert.equal(r.status,200,message);return d=r.data;};
    const start=structuredClone(d.state),guide=check(d);
    for(const prompt of ['How do I play?','What can I type?','What commands can I use?','Show me how to play','Typing help','How do I play?; Rest']){
      await send(prompt);assert.equal(d.resolved,false,prompt);assert.deepEqual(d.state,start,prompt);
      assert.match(d.narration,/How to play.*one action at a time/is);
      if(guide.next)assert.ok(d.narration.includes(guide.next),identity.world);
      if(guide.actor)assert.ok(d.narration.includes('Tell '+guide.actor+' my name is Arin'));
      assert.deepEqual(check(d),guide);
    }
    if(identity.world==='h')assert.doesNotMatch(d.narration,/Void|Ancient Grade|Sealed Chamber|Wen Ruo/);
    if(identity.world==='h-metal')assert.doesNotMatch(d.narration,/Void|Ancient Grade|Sealed Chamber/);
    for(const example of guide.examples){
      await send(example);assert.equal(d.resolved,false,example);assert.equal(d.state.turn,start.turn,example);
    }
    if(guide.travel){
      await send(guide.travel);const g=check(d);assert.notEqual(g.current,guide.current,identity.world);
      const before=structuredClone(d.state);await send('What can I type?');assert.deepEqual(d.state,before);assert.deepEqual(check(d),g);
    }
  }
  // Old core non-authored saves have no roster. Never invent a memory target.
  for(const w of worlds.filter(w=>w.id!=='h')){
    const s=newCampaign(w).state;const g=playerGuide(w,s);assert.equal(g.actor,null);assert.ok(g.next);
  }
  // Duplicate and unusual names cannot be turned into an ambiguous example.
  const custom=buildCustomWorld({genre:'Fantasy',setting:'Glass Lantern',hero:'Ari',companion:'Tess'});
  const duplicate=structuredClone(custom);for(const n of Object.values(duplicate.npcs)){n.name='Alex';n.loc=duplicate.start;}
  assert.equal(playerGuide(duplicate,startAdventure(duplicate).state).actor,null);
  const k=key();let d=(await open(k,'s')).data;
  for(const line of ['Analyze the signal','Go to Signal Lab','Run a voiceprint analysis in the lab','Go to bridge','Check the navigation chart','Go to Cargo Hold','Examine the survey beacons in the cargo hold','Go to bridge','Change course away from Orion']){
    d=(await story(k,d.revision,line,{world:'s'})).data;
  }
  assert.ok(d.state.ending);const finished=structuredClone(d.state);
  d=(await story(k,d.revision,'How do I play?',{world:'s'})).data;
  assert.deepEqual(d.state,finished);assert.match(d.narration,/adventure is complete/);assert.doesNotMatch(d.narration,/Try:|To move somewhere|Tell Navigator Eun/);
  assert.deepEqual(check(d).examples,['Recap the story','Show my clues','Show my stats']);
});

test('Court dialogue accepts short clarifications and topic switches after reload without inventing clues',async()=>{
  const world='v',campaign=key(); let game=(await open(campaign,world)).data;
  const send=async(message,pattern)=>{
    const r=await story(campaign,game.revision,message,{world});
    assert.equal(r.status,200,message); game=r.data;
    if(pattern)assert.match(game.narration,pattern,message);
    return game;
  };
  const reload=async()=>game=(await open(campaign,world)).data;
  await send('Ask her about the seal',/Who do you want to ask/);
  await send('Ask Odile about the seal',/Crown’s seal to me/);
  await send('Ask her about the ink',/Compare it with your father’s letters/);
  assert.deepEqual(game.state.discovered,[]);
  await send('Inspect the engagement contract');
  const firstClue=structuredClone(game.state);
  await send('What does that mean?',/did not come from the Crown/);
  await reload();
  await send('Ask what it means',/did not come from the Crown/);
  assert.deepEqual(game.state,firstClue);
  await send('Ask Odile about the seal',/shallow notch/);
  await reload();
  const core=({conversation,...rest})=>rest;
  const before=structuredClone(game.state);
  for(const msg of ['Ask what it means','What does that mean?','Can you explain that?','Ask Odile what it means'])
    await send(msg,/shallow notch/);
  await send('Ask him about the ink',/Do you mean Odile/);
  await send('Ask her about dragons',/don’t know about that/);
  await send('Ask her about the ink and then Rest',/one question at a time/);
  assert.deepEqual(core(game.state),core(before));
  await send('Compare the signature ink');
  await send('What does that mean?',/narrows the source/);
  await send('Ask about the ink',/iron-gall/);
  await reload();
  await send('What do you mean by that?',/not who held the pen/);
  await send('Go to Ballroom Gallery');
  await send('Ask Odile about the ink',/is in your study/);
  await send('Ask Voss about the ink',/iron-gall/);
  await reload();
  const hall=structuredClone(game.state);
  await send('Ask what it means',/ink does not identify the hand/);
  await send('Ask him about the land deeds',/haven’t checked the land deeds/);
  await send('Ask him about the courier',/haven’t listened to the gallery gossip/);
  await send('Ask him about dragons',/cannot help with that/);
  assert.deepEqual(core(game.state),core(hall));
  await send('Listen to the gossip in the gallery');
  await send('What does that mean?',/witness account, not proof/);
  await send('Ask him about the courier',/quiet hands/);
  await reload();
  await send('What does that mean?',/discretion is not a crime/);
  await send('Go to Chancellery Archive');
  await send('Search the Chancellery archive');
  await send('Ask what it means',/land grab/);
  await send('Go to Ballroom Gallery');
  await send('Ask Voss about the land deeds',/pre-signed/);
  await reload();
  await send('Ask what it means',/court has not ruled/);
  assert.equal(game.state.ending,undefined);
  await send('Confront Chancellor Voss privately');
  assert.equal(game.state.ending.id,'chancellor');
});

test('Spirit-root comparisons use real starting paths, preserve current progress, and do not reveal the mystery root early',async()=>{
  const {rootPathCatalog}=await import('../public/worlds.js');
  for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal']){
    const campaign=key();let game=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,game.revision,message,{world});
      assert.equal(r.status,200,message);game=r.data;return game;
    };
    const read=async(message,pattern)=>{
      const before=structuredClone(game.state);await send(message);
      assert.deepEqual(game.state,before,message);assert.match(game.narration,pattern,message);
      return game.narration;
    };
    let list=await read('Compare spirit roots',/no single strongest root/i);
    for(const path of rootPathCatalog){
      assert.ok(list.includes(path.elements.join(' and ')+' · '+path.grade+' Grade'),path.id);
      assert.ok(list.includes(path.startingQi+' starting Qi; up to '+path.gain+' Qi per '+path.cost+' energy'),path.id);
    }
    assert.doesNotMatch(list,/Void|Ancient Grade|Hollow Star/);
    await read('Which root is best for healing?',/For healing, Wood/);
    await read('Which spirit root is best for defense?',/For shielding, Earth.*Fire and Water/);
    await read('Which root is best for sparring?',/For sparring focus, Metal/);
    await read('Which root is best for XP?',/Fire, Fire and Water, and Metal can earn 2 XP/);
    await read('Which root is fastest?',/Fire leads.*10 Qi for 4 energy/);
    await read('Which spirit root has the fastest cultivation?',/Fire leads.*10 Qi for 4 energy/);
    await read('Show spirit roots',/Compare spirit roots/);
    await read('Show spirit root',world==='h'?/not confirmed/:/Spirit root:/);
    await read('What is the strongest spirit root?',/no single strongest root/i);
    await read('Is high grade better than normal grade?',/describe inborn aptitude, not earned rank/);
    await read('Compare my root grade and realm',/Realm describes earned advancement/);
    const pair=await read('Compare Fire and Water with Fire',/Root comparison/);
    assert.match(pair,/Fire and Water · Normal Grade.*7 Qi per 4 energy/s);
    assert.match(pair,/Fire · High Grade.*10 Qi per 4 energy/s);
    assert.doesNotMatch(pair,/• \*\*(?:Wood|Earth|Metal) ·/);
    await read('Compare Metal and Earth',/Silver Thread.*Stonepress Form/s);
    await read('Compare Sunheart vs Fire',/same root/);
    await read('Compare Fire with Lightning',/only established paths/);
    const unavailable=await read('Compare Void with Fire',/only established paths/);
    assert.doesNotMatch(unavailable,/Ancient Grade|Hollow Star|Hollow Draw/);
    await read('Compare Fire and Water',/one mixed root, not two separate/);
    await read('Ask Lin which root is best for healing?',/Lin.*Wood/s);
    await read('Ask Wen which root is best for healing?',/not met the records keeper/);
    await read('Compare spirit roots; Cultivate',/one comparison at a time/);
    const mine=await read('Is my root stronger than Fire?',world==='h'?/not confirmed yet/:/current root|same root/);
    if(world==='h')assert.doesNotMatch(mine,/Void|Ancient Grade|Hollow Star/);
    await send('Investigate my spirit roots');await send('Investigate my spirit roots');
    await send('Go to Sect Archive');
    await read('Ask Lin which root is best for healing?',/Lin is at the Testing Plaza/);
    await send('Read folio seven in the Sect Archive');
    game=(await open(campaign,world)).data;
    await read('Ask Wen which root is best for healing?',/Wen.*Wood/s);
    if(world==='h'){
      list=await read('Compare spirit roots',/Void · Ancient Grade/);
      assert.match(list,/Void · Ancient Grade.*9 Qi per 5 energy/s);
      assert.match(list,/Hollow Draw restores Qi at Stage 2/);
      await read('Compare my root with Fire',/Void · Ancient Grade.*Fire · High Grade/s);
      await read('Which root is fastest?',/Fire leads.*10 Qi for 4 energy/);
    }else{
      await read('Compare my root with Fire',world==='h-fire'?/same root/:/Root comparison/);
    }
  }
});

test('Chapter IV: investigate damaged training hall, choose measured or marked report, allocate stones deliberately with real costs and prior-record consequences',async()=>{
  const setup=['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order'];
  const roots=['h','h-fire','h-dual','h-wood','h-earth','h-metal'];
  const routes={
    inquiry:{commands:['Go to Testing Plaza','Give Lin the evidence for a private inquiry','Continue to Chapter III','Check Lin’s second seal'],lead:'Seal Room',opening:/second seal still matters/,oldScene:/matched wax impression/,courtyard:/outside the lesson can check/,reserve:/record the repair allocation/},
    public:{commands:['Go to Rain Court','Publish the evidence in Rain Court','Continue to Chapter III','Ask Wen for the missing names'],lead:'Lantern Steps',opening:/three blank name lines/,oldScene:/three accounts from Lantern Steps/,courtyard:/unnamed sign-up sheet/,reserve:/without listing the apprentices/},
    bargain:{commands:['Go to Rain Court','Bargain with Sui to open the south gate','Continue to Chapter III','Ask Mei for the gate tally'],lead:'Wayside Shelter',opening:/second keeper still hasn’t signed in/,oldScene:/unsigned watch line/,courtyard:/which lessons actually take place/,reserve:/promise, not a repaired hall/},
  };
  const readings={'h':/Your Void Qi draws/, 'h-fire':/The Fire Qi lights/, 'h-dual':/Fire and Water Qi form/, 'h-wood':/thread of Wood Qi/, 'h-earth':/Earth Qi settles/, 'h-metal':/Metal Qi tone/};
  const measuredRoots=new Set(),markedRoots=new Set();
  let index=0;
  for(const [route,meta] of Object.entries(routes))for(const prior of ['public','private'])for(const method of ['test','mark'])for(const ending of ['courtyard','reserve']){
    const world=roots[index++%roots.length],campaign=key();let d=(await open(campaign,world)).data;
    const send=async(message,id=requestId())=>{
      const r=await story(campaign,d.revision,message,{world,requestId:id});assert.equal(r.status,200,message);return d=r.data;
    };
    const unchanged=async(message,pattern)=>{
      const before=structuredClone(d.state);await send(message);
      assert.deepEqual(d.state,before,message);assert.match(d.narration,pattern,message);
    };
    await unchanged('Continue to Chapter IV',/Finish Chapter III/);
    for(const line of [...setup,...meta.commands,'Go to South Gate'])await send(line);
    await send(prior==='public'?'Post the shared record':'Seal the shared record');
    assert.equal(d.state.chapterThree.ending.id,prior);assert.equal(d.state.chapterTwo.ending.id,route);
    const oldTwo=structuredClone(d.state.chapterTwo),oldThree=structuredClone(d.state.chapterThree);
    assert.ok(d.director.options.includes('Continue to Chapter IV'));
    await unchanged('Continue to Chapter IV; Cultivate',/on its own/);
    await send('Continue to Chapter IV');
    assert.equal(d.state.chapterFour.priorRecord,prior);
    assert.match(d.narration,meta.opening);
    assert.match(d.narration,prior==='public'?/public gate record/:/sealed gate record/);
    assert.equal(d.state.location,'Azure Sect — Testing Plaza');
    assert.equal(d.state.chapterFour.method,null);
    await unchanged('Can I inspect the training array?',/No action taken/);
    await unchanged('Read the maintenance ledger',/No evidence discovered/);
    await unchanged('Open courtyard training',/No decision made/);
    await unchanged('Ask Lin about the training hall',/Inspect the training array/);
    await unchanged('Show map',new RegExp(meta.lead));
    await unchanged('Where was I before this?',/previous stop was.*South Gate/);
    await send('Go to '+meta.lead);assert.match(d.narration,meta.oldScene);
    await unchanged('Review the gate record',new RegExp(oldThree.ending.title));
    await send('Go back');assert.equal(d.state.location,'Azure Sect — Testing Plaza');
    let before=structuredClone(d.state);await send('Inspect the training array');
    assert.equal(d.state.turn,before.turn+1);assert.equal(d.state.stats.xp,before.stats.xp+1);
    assert.match(d.state.chapterFour.evidence.array,/cracked training-array channel/);
    await unchanged('Ask what it means',/warning line faded/);
    await unchanged('Inspect the training array',/Already recorded/);
    await send('Go to Sect Archive');
    await unchanged('Ask Wen about the maintenance ledger',/Read this page/);
    before=structuredClone(d.state);await send('Read the maintenance ledger');
    assert.equal(d.state.stats.xp,before.stats.xp+1);
    assert.match(d.state.chapterFour.evidence.ledger,/three replacement spirit stones/);
    d=(await open(campaign,world)).data;
    await unchanged('Test the array with Qi',/Go to Azure Sect/);
    await send('Go to Testing Plaza');
    await unchanged('Ask Lin about the training hall',/12 Qi, 5 energy/);
    d=(await open(campaign,world)).data;
    await unchanged('Show my inventory',/inventory|carrying|Inventory/i);
    await unchanged('Ask him why',/One test under gentle flow/);
    await unchanged('Ask Jae why',/Name the training-hall topic/);
    await unchanged('Ask Jae about the training hall',/first real lesson/);
    await unchanged('How so?',/beginner who misses/);
    await unchanged('Ask Lin about the training hall',/12 Qi, 5 energy/);
    await unchanged('Test the array with Qi?',/No action taken/);
    await unchanged('Mark the damaged array; Rest',/No action taken/);
    const cmd=method==='test'?'Test the array with Qi':'Mark the damaged array';
    if(method==='test'&&d.state.stats.qi<12)await send('Cultivate');
    before=structuredClone(d.state);const rev=d.revision,id=requestId();
    await send(cmd,id);
    assert.equal(d.state.chapterFour.method,method);
    if(method==='test'){measuredRoots.add(world);assert.match(d.state.chapterFour.evidence.survey,readings[world]);}
    else{markedRoots.add(world);assert.doesNotMatch(d.state.chapterFour.evidence.survey,readings[world]);}
    assert.deepEqual(d.state.techniqueMastery,before.techniqueMastery);
    assert.equal(d.state.stats.qi,before.stats.qi-(method==='test'?12:0));
    assert.equal(d.state.stats.energy,before.stats.energy-(method==='test'?5:0));
    assert.equal(d.state.stats.xp,before.stats.xp+(method==='test'?2:1));
    assert.equal(d.state.turn,before.turn+1);
    const name=method==='test'?'Measured array report':'Marked array report';
    assert.ok(d.state.inventory.some(i=>i.name===name&&i.qty===1));
    const retry=await story(campaign,rev,cmd,{world,requestId:id});assert.equal(retry.data.duplicate,true);assert.deepEqual(retry.data.state,d.state);
    await unchanged(method==='test'?'Mark the damaged array':'Test the array with Qi',/already recorded/);
    await unchanged('Review the training-hall report',method==='test'?/loses Qi even at the lowest flow/:/not tested under flow/);
    if(method==='test')assert.match(d.narration,readings[world]);
    await unchanged('Ask Lin about the training hall',method==='test'?/baseline to compare/:/still needs a controlled measurement/);
    await unchanged('Reserve stones for repairs',/Go to Rain Court/);
    await send('Go to Rain Court');
    await unchanged('Ask Sui about the training hall',/Both plans keep the damaged hall closed/);
    assert.match(d.narration,method==='test'?/baseline to compare/:/still needs a controlled measurement/);
    await unchanged('Review the training-hall report',/Training-hall report/);
    await unchanged('Tell me more',/cannot spend them twice/);
    await unchanged('Should I reserve stones for repairs?',/No action taken/);
    await unchanged('Open courtyard training; Cultivate',/No action taken/);
    d=(await open(campaign,world)).data;
    before=structuredClone(d.state);
    await send(ending==='courtyard'?'Open courtyard training':'Reserve stones for repairs');
    assert.equal(d.state.chapterFour.ending.id,ending);
    assert.equal(d.state.turn,before.turn+1);assert.equal(d.state.stats.xp,before.stats.xp+3);
    assert.equal(d.state.stats.qi,before.stats.qi);assert.equal(d.state.stats.energy,before.stats.energy);
    assert.equal(d.state.quests.find(q=>q.title==='The Hall of Borrowed Light').status,'completed');
    assert.equal(d.state.factions.find(f=>f.name==='Outer Disciples').standing,before.factions.find(f=>f.name==='Outer Disciples').standing+(ending==='courtyard'?2:-1));
    assert.equal(d.state.factions.find(f=>f.name==='Inner Council').standing,before.factions.find(f=>f.name==='Inner Council').standing+(ending==='courtyard'?-1:2));
    assert.match(d.narration,prior==='public'?/beside the earlier public record/:/sealed testimony stays under its two keys/);
    assert.match(d.narration,meta[ending]);
    assert.match(d.narration,method==='test'?/files the measured flow report/:/controlled measurement is still needed/);
    assert.deepEqual(d.state.chapterTwo,oldTwo);assert.deepEqual(d.state.chapterThree,oldThree);
    assert.equal(d.state.inventory.filter(i=>i.name===name).length,1);
    assert.match(d.narration,ending==='courtyard'?/chalks three practice circles/:/stones will not be spent on practice today/);
    d=(await open(campaign,world)).data;
    await unchanged('Review the training-hall report',ending==='courtyard'?/The Courtyard School/:/The Repair Reserve/);
    assert.match(d.narration,meta[ending]);
    assert.match(d.narration,method==='test'?/files the measured flow report/:/controlled measurement is still needed/);
    await unchanged(ending==='courtyard'?'Reserve stones for repairs':'Open courtyard training',/Chapter IV is complete/);
    await send('Go to Testing Plaza');assert.match(d.narration,ending==='courtyard'?/Jae counts beginners/:/Lin ties the repair reserve/);
    await unchanged('Ask Jae about the training hall',ending==='courtyard'?/count the turns/:/what the stones are waiting for/);
  }
  assert.equal(measuredRoots.size,6);assert.equal(markedRoots.size,6);
});

test('Chapter IV controlled test rejects empty Qi, low energy, zero HP and outstanding trials; marking remains available',async()=>{
  const {resolveChapterFour,chapterFourSuggestions}=await import('../lib/chapter-four.js');
  const {interpret}=await import('../lib/intent.js');
  const {worlds}=await import('../public/worlds.js');
  const world=worlds[0];
  for(const [stats,progression,offer,pattern] of [
    [{qi:11,energy:100,hp:100},{level:1},null,/needs 12 Qi/],
    [{qi:100,energy:4,hp:100},{level:1},null,/needs 12 Qi/],
    [{qi:100,energy:100,hp:0},{level:1},null,/HP is 0/],
    [{qi:100,energy:100,hp:100},{level:3},'prismOffer',/realm trial/],
    [{qi:100,energy:100,hp:100},{level:6},'chamberTrialOffered',/realm trial/]
  ]){
    const s={stats:{...stats,xp:0},progression,location:world.setting,chapterThree:{ending:{id:'public'}},
      chapterFour:{priorRecord:'public',evidence:{array:'crack',ledger:'ledger'},method:null,ending:null},
      inventory:[],quests:[{title:'The Hall of Borrowed Light',status:'active',description:'test'}],...(offer?{[offer]:true}:{})};
    const before=structuredClone(s);
    assert.doesNotMatch(chapterFourSuggestions(world,s).join('|'),/Test the array with Qi/);
    assert.ok(chapterFourSuggestions(world,s).includes('Mark the damaged array'));
    const r=resolveChapterFour(world,s,interpret('Test the array with Qi'));
    assert.match(r.narration,pattern);assert.equal(r.resolved,false);assert.deepEqual(s,before);
    const mark=resolveChapterFour(world,s,interpret('Mark the damaged array'));
    assert.equal(mark.resolved,true);assert.equal(s.chapterFour.method,'mark');assert.equal(s.stats.xp,1);
    assert.equal(s.stats.qi,stats.qi);assert.equal(s.stats.energy,stats.energy);
  }
});

test('Chapter IV does not invent a root reading or rewrite an earlier measured report',async()=>{
  const {resolveChapterFour}=await import('../lib/chapter-four.js');
  const {interpret}=await import('../lib/intent.js');
  const {worlds}=await import('../public/worlds.js');
  const world=worlds[0];
  const make=()=>({stats:{qi:100,energy:100,hp:100,xp:0},progression:{level:1},clues:[],location:world.setting,chapterThree:{ending:{id:'public'}},chapterFour:{priorRecord:'public',evidence:{array:'crack',ledger:'ledger'},method:null,ending:null},inventory:[],quests:[{title:'The Hall of Borrowed Light',status:'active',description:'test'}]});
  const s=make(),result=resolveChapterFour(world,s,interpret('Test the array with Qi'));
  assert.match(result.narration,/neutral indicator/);assert.doesNotMatch(result.narration,/Void Qi/);
  const old=make();old.chapterFour.method='test';old.chapterFour.evidence.survey='Your controlled Qi test shows the cracked channel loses Qi even at the lowest flow.';old.inventory.push({name:'Measured array report',qty:1});
  const before=structuredClone(old);
  const report=resolveChapterFour(world,old,interpret('Review the training-hall report'));
  assert.match(report.narration,/loses Qi even at the lowest flow/);assert.doesNotMatch(report.narration,/indicator/);
  assert.deepEqual(old,before);
});

test('Afterfall survivor evidence questions respect discovery, speaker, and location',async()=>{
  for(const ending of ['salt','escape']){
    const world='a',campaign=key();let d=(await open(campaign,world)).data;
    const send=async(message,pattern)=>{
      const result=await story(campaign,d.revision,message,{world});
      assert.equal(result.status,200,message);d=result.data;
      if(pattern)assert.match(d.narration,pattern,message);return d;
    };
    const ask=async(message,pattern)=>{
      const before=structuredClone(d.state);await send(message,pattern);
      assert.equal(d.resolved,false,message);
      for(const k of Object.keys(before).filter(x=>x!=='conversation'))assert.deepEqual(d.state[k],before[k],message+': '+k);
    };
    const load=async()=>d=(await open(campaign,world)).data;
    await ask('Ask Rook about the salt ring',/haven’t checked the threshold/);
    await ask('Ask her why',/haven’t checked the threshold/);
    await ask('Ask Tomas about the radio log',/haven’t read the log/);
    await send('Listen to the recording of the voice');
    await ask('Ask Rook about the recording',/same breaths and pauses/);
    await ask('Ask her about the vent grates',/haven’t inspected the vents/);
    await send('Go to Sealed Gate');
    await ask('Ask Rook about the salt ring',/back at the shelter/);
    await send('Examine the mud at the gate');
    await send('Go to Evacuation Shelter');
    await ask('Ask Rook about the salt ring',/prints stop at the salt/);
    await ask('Show me my stats',/current stats/);
    await load();
    await ask('Ask her why',/prints stop at the salt/);
    await ask('Ask him why',/Do you mean Tomas or Rook/);
    await ask('Ask Tomas about the salt ring',/doesn’t prove every entrance/);
    await ask('Ask him about the vent grates',/haven’t inspected the vents/);
    await send('Go to Ventilation Corridor');await send('Inspect the vent grates');
    await send('Go to Evacuation Shelter');
    await ask('Ask Rook about the vent grates',/only clean grate/);
    await ask('Ask Rook about the salt ring',/already found a gap/);
    await ask('Ask her why',/safe gate wasn’t enough/);
    await ask('Ask Tomas about the radio log',/haven’t read the log/);
    await send('Study the radio log');
    await ask('Ask Tomas about the radio log',/names match yesterday/);
    await ask('Ask him why',/names match yesterday/);
    await ask('Ask Rook about the radio log',/not a new conversation/);
    await ask('Ask Rook whether we should stay or leave',/single file/);
    await send('Go to Ventilation Corridor');
    await send(ending==='salt'?'Re-salt the clean vent grate':'Lead the survivors out through the vent');
    assert.equal(d.state.ending.id,ending);
  }
});

test('safe cultivation plans are read-only and actual practice reproduces quoted budgets on all six roots',async()=>{
  for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal']){
    const campaign=key();let d=(await open(campaign,world)).data;
    const send=async(message,pattern)=>{
      const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);d=r.data;
      if(pattern)assert.match(d.narration,pattern,message);return d;
    };
    const check=async(message,pattern)=>{
      const before=structuredClone(d.state);await send(message,pattern);assert.equal(d.resolved,false,message);assert.deepEqual(d.state,before,message);
      return d.narration;
    };
    await check('Compare safe training plans',/Safe training plan/);
    await send('Train to the next stage');
    await send('Rest');
    const before=structuredClone(d.state);
    const plan=await check('How can I train efficiently?',/Lowest energy with basic practice/);
    const chosen=plan.match(/Lowest energy with basic practice: (\d+) energy.*?\nSteps: ([^\n]+)/s);
    assert.ok(chosen,plan);
    const commands=chosen[2].split(' → ').flatMap(x=>{
      const m=x.match(/^(Cultivate|Use Still Breath|Practice footwork) ×(\d+)$/);
      assert.ok(m,x);return Array(Number(m[2])).fill(m[1]);
    });
    let energy=0;
    for(const command of commands){
      const prev=d.state.stats.energy;
      if(prev<4){await send('Rest');}
      const start=d.state.stats.energy;await send(command);assert.equal(d.resolved,true,command);energy+=start-d.state.stats.energy;
    }
    assert.equal(energy,Number(chosen[1]),world);
    assert.equal(d.state.progression.level,before.progression.level+1,world);
    assert.equal(d.state.stats.qi,0,world);
    await check('Compare safe training plans',/Prism Trial/);
    await send('Go to Sect Archive');
    const away=await check('Compare safe training plans',/Footwork is only available at the Testing Plaza/);
    assert.doesNotMatch(away,/Steps: [^\n]*Practice footwork/);
    await check('Ask Lin to compare safe training plans',/Testing Plaza/);
  }
});

test('basic training budgets handle mastery thresholds, trial preparation, full Qi, low health and cap',async()=>{
  const {resolveCultivation,cultivationProfile,basicTrainingPlan,cultivateStep}=await import('../lib/cultivation.js');
  const {newCampaign}=await import('../lib/core.js');
  const {worlds}=await import('../public/worlds.js');
  const {interpret}=await import('../lib/intent.js');
  const routes=['fire','dual','wood','earth','metal',undefined];
  for(const variant of routes)for(const level of [1,3,6,9,11,12])for(const [qi,xp,uses] of [[0,0,0],[90,level*3,2],[100,0,3],[100,level*3,6]])for(const here of [true,false]){
    const w={...worlds[0],variant},s=newCampaign(w).state;
    s.progression={...s.progression,level,stage:(level-1)%3+1,realm:'Test stage'};
    s.stats={...s.stats,qi,xp,energy:100};
    s.location=here?w.setting:'Sect Archive';
    s.techniqueMastery={'Still Breath':uses};
    const p=cultivationProfile(w,s),old=structuredClone(s);
    const checked=resolveCultivation(w,s,interpret('Compare safe training plans'),[]);
    assert.equal(checked.resolved,false);assert.deepEqual(s,old);
    const plan=basicTrainingPlan(w,s,p);
    if(level===12){assert.equal(plan,null);assert.match(checked.narration,/highest playable stage/);continue;}
    assert.ok(plan.efficient.energy<=plan.ordinary.energy);
    if(!here)assert.ok(!plan.efficient.steps.includes('Practice footwork'));
    let spent=0;
    for(const cmd of plan.efficient.steps){
      assert.equal(s.progression.level,level,'No advancement before final step');
      if(s.stats.energy<4)s.stats.energy=100; // independent energy refill; budget excludes rest
      const prior=s.stats.energy;
      const result=cmd==='Cultivate'?cultivateStep(w,s):resolveCultivation(w,s,interpret(cmd),[]);
      assert.ok(result?.resolved,cmd);spent+=prior-s.stats.energy;
    }
    assert.equal(spent,plan.efficient.energy,variant+' '+level+' '+qi+' '+xp+' '+uses);
    if(p.next.trial){
      assert.equal(s.progression.level,level);
      assert.equal(s.stats.qi,s.stats.qiMax);
      assert.ok(s.stats.xp>=p.next.xpNeeded);
      assert.match(checked.narration,new RegExp(p.next.trial+' is a separate 4 energy action'));
      assert.equal(basicTrainingPlan(w,s,cultivationProfile(w,s)).efficient.energy,0);
    }else{assert.equal(s.progression.level,level+1);assert.equal(s.stats.qi,0);}
    s.stats.hp=0;s.stats.energy=0;
    const recovery=resolveCultivation(w,s,interpret('Compare safe training plans'),[]);
    assert.match(recovery.narration,/HP is 0|highest playable stage/);
  }
});

test('Neon badge log disclosure is deliberate, distinct from the camera report and both endings',async()=>{
  for(const report of ['signed','private','none'])for(const plan of ['shared','private','none'])for(const ending of ['police','confront']){
    const world='n',campaign=key();let d=(await open(campaign,world)).data;
    const send=async(message,pattern,extra={})=>{
      const r=await story(campaign,d.revision,message,{world,...extra});assert.equal(r.status,200,message);d=r.data;
      if(pattern)assert.match(d.narration,pattern,message);return d;
    };
    const ask=async(message,pattern)=>{
      const before=structuredClone(d.state);await send(message,pattern);assert.equal(d.resolved,false,message);
      for(const k of Object.keys(before).filter(x=>x!=='conversation'))assert.deepEqual(d.state[k],before[k],message+': '+k);
    };
    await ask('Ask Pike about the badge log',/haven’t seen the elevator log/);
    await ask('Share the badge log with Pike',/find the elevator log first/);
    await send('Inspect the camera footage');
    if(report!=='none')await send(report==='signed'?'Sign the camera discrepancy report':'Keep the camera discrepancy private');
    await send('Examine the ceiling duct');await send('Go to Tower Lobby');await send('Check the elevator access logs');
    await ask('Share the badge log with Pike',/back at Crime Scene 14/);
    await send('Go to Crime Scene 14');
    await ask('Ask Pike about the badge log',/haven’t seen the elevator log/);
    assert.ok(d.director.options.includes('Share the badge log with Pike'));
    await ask('Should I share the badge log with Pike?',/only the badge log/);
    await ask('Share the badge log with Pike?',/only the badge log/);
    await ask('Should I brief Pike on the access log',/only the badge log/);
    await ask('Share the badge log with Pike; Rest',/separate action/);
    await ask('Don’t share the badge log with Pike');
    if(plan!=='none'){
      const before=structuredClone(d.state),rev=d.revision,rid=requestId();
      const cmd=plan==='shared'?(report==='none'?'Brief Pike on the access log':'Share the badge log with Pike'):'Keep the badge log private';
      await send(cmd,plan==='shared'?/writes 22:10/:/close your notebook/,{requestId:rid});
      assert.equal(d.resolved,true);
      assert.equal(d.state.turn,before.turn+1);
      assert.equal(d.state.neonBadgePlan,plan);
      for(const k of ['stats','clues','inventory','neonReport','relationships','progression'])assert.deepEqual(d.state[k],before[k],k);
      const retry=await story(campaign,rev,cmd,{world,requestId:rid});assert.equal(retry.data.duplicate,true);assert.deepEqual(retry.data.state,d.state);
      d=(await open(campaign,world)).data;
      await ask('Ask him why',plan==='shared'?/badge doesn’t prove a face/:/haven’t seen the elevator log/);
      await ask(plan==='shared'?'Keep the badge log private':'Share the badge log with Pike',/already chose/);
      assert.ok(!d.director.options.includes(cmd));
    }
    assert.equal((d.state.npcKnowledge['Officer Pike']??[]).includes('n3'),plan==='shared');
    assert.equal((d.state.npcKnowledge['Officer Pike']??[]).includes('n1'),report==='signed');
    await ask('Review badge log decision',plan==='shared'?/shared the badge log/:plan==='private'?/kept the badge log private/:/haven’t decided/);
    await send('Go to Service Roof');await send('Search the service roof');
    await send(ending==='police'?'Go to Crime Scene 14':'Go to Tower Lobby');
    await send(ending==='police'?'Hand the evidence to Officer Pike':'Confront Dr. Quill with the recorder');
    assert.equal(d.state.ending.id,ending);
    if(plan==='shared')assert.match(d.narration,/22:10 note/);
    if(plan==='private')assert.match(d.narration,/badge log you kept private/);
    d=(await open(campaign,world)).data;
    await ask('Review badge log decision',plan==='shared'?/shared the badge log/:plan==='private'?/kept the badge log private/:/haven’t decided/);
  }
});

test('Chapter V qualification recognizes all roots, keeps the hall decision and offers two real practice passes',async()=>{
  const setup=['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order','Go to Testing Plaza','Give Lin the evidence for a private inquiry','Continue to Chapter III','Check Lin’s second seal','Go to South Gate','Seal the shared record','Continue to Chapter IV','Inspect the training array','Go to Sect Archive','Read the maintenance ledger','Go to Testing Plaza'];
  const roots=['h','h-fire','h-dual','h-wood','h-earth','h-metal'];
  let i=0;
  for(const prior of ['courtyard','reserve'])for(const method of ['qi','foot'])for(const ending of ['solo','pair']){
    const world=roots[i++%6],campaign=key();let d=(await open(campaign,world)).data;
    const send=async(line,pattern,extras={})=>{const r=await story(campaign,d.revision,line,{world,...extras});assert.equal(r.status,200,line);d=r.data;if(pattern)assert.match(d.narration,pattern,line);return d;};
    const ask=async(line,pattern)=>{const before=structuredClone(d.state);await send(line,pattern);assert.equal(d.resolved,false,line);assert.deepEqual(d.state,before,line);};
    await ask('Continue to Chapter V',/Finish Chapter IV/);
    for(const line of setup)await send(line);
    await send(i%2?'Mark the damaged array':'Test the array with Qi');
    await send('Go to Rain Court');await send(prior==='courtyard'?'Open courtyard training':'Reserve stones for repairs');
    const old=structuredClone(d.state.chapterFour);
    assert.ok(d.director.options.includes('Continue to Chapter V'));
    await ask('Continue to Chapter V?',/on its own/);
    await send('Continue to Chapter V',prior==='courtyard'?/courtyard school/:/repair reserve is intact/);
    await ask('Check the practice register',/No evidence discovered/);
    await ask('Request a paired practice pass',/No decision made/);
    await send('Inspect the qualification rules',/not a particular root or realm/);
    await ask('Ask Lin why',/Demonstrate controlled Qi/);
    await send('Go to Sect Archive');await send('Check the practice register',/alternating turns/);
    await ask('Demonstrate basic footwork',/No demonstration recorded/);
    await send('Go back',/Testing Plaza/);
    await ask('Ask Jae about the qualification',/every appointment/);
    await send('Show my stats');d=(await open(campaign,world)).data;
    await ask('Ask him why',/stop when your partner says stop/);
    await ask('Demonstrate controlled Qi?',/10 Qi, 4 energy/);
    await ask('Demonstrate basic footwork; Rest',/No action taken/);
    const before=structuredClone(d.state);
    await send(method==='qi'?'Demonstrate controlled Qi':'Demonstrate basic footwork');
    assert.equal(d.state.stats.qi,before.stats.qi-(method==='qi'?10:0));assert.equal(d.state.stats.energy,before.stats.energy-(method==='qi'?4:3));
    assert.equal(d.state.stats.xp,before.stats.xp+(method==='qi'?2:1));
    assert.deepEqual(d.state.progression,before.progression);assert.deepEqual(d.state.techniqueMastery,before.techniqueMastery);
    await ask('Demonstrate basic footwork',/already recorded/);
    await send('Go to Rain Court');
    await ask('Ask Sui about the practice pass',/shares that one slot/);
    await ask('Take a solo practice pass?',/No action taken/);
    const priorState=structuredClone(d.state),rev=d.revision,rid=requestId();
    const cmd=ending==='solo'?'Take a solo practice pass':'Request a paired practice pass';
    await send(cmd,ending==='solo'?/only your name/:/same pass/,{requestId:rid});
    assert.equal(d.state.chapterFive.ending.id,ending);
    assert.equal(d.state.stats.xp,priorState.stats.xp+3);assert.deepEqual(d.state.progression,priorState.progression);
    assert.ok(d.state.inventory.some(x=>x.name===d.state.chapterFive.ending.title&&x.qty===1));
    assert.deepEqual(d.state.chapterFour,old);
    const retry=await story(campaign,rev,cmd,{world,requestId:rid});assert.equal(retry.data.duplicate,true);assert.deepEqual(retry.data.state,d.state);
    d=(await open(campaign,world)).data;await ask('Review the qualification record',new RegExp(d.state.chapterFive.ending.title));
    await ask('Review the training-hall report',new RegExp(old.ending.title));
    await ask('Request a paired practice pass',/Chapter V is complete/);
  }
});

test('Chapter V control demonstrations use confirmed affinity and respect health, energy, Qi and trial prerequisites',async()=>{
  const {resolveChapterFive,chapterFiveSuggestions}=await import('../lib/chapter-five.js');
  const {newCampaign}=await import('../lib/core.js');
  const {worlds}=await import('../public/worlds.js');
  const {interpret}=await import('../lib/intent.js');
  for(const [variant,pattern] of [[undefined,/indicator dims/],['fire',/flame follows/],['dual',/flame follows.*water current/],['wood',/pale green/],['earth',/tile settles/],['metal',/clear tone/]]){
    const w={...worlds[0],variant},s=newCampaign(w).state;
    s.clues=['pillar','prism','folio'];s.chapterFour={ending:{id:'reserve'},method:'mark'};
    s.chapterFive={priorHall:'reserve',evidence:{rules:'rules',register:'register'},method:null,ending:null};
    s.quests.push({title:'The Unwritten Name',status:'active',description:'ready'});
    const resolve=(state,line)=>resolveChapterFive(w,state,interpret(line),[]);
    for(const [set,reason] of [[x=>x.stats.hp=0,/HP is 0/],[x=>x.stats.energy=2,/requires/],[x=>x.stats.qi=9,/10 Qi/],[x=>{x.progression.level=3;x.prismOffer=true;},/outstanding/]]){
      const b=structuredClone(s);set(b);const before=structuredClone(b);
      const r=resolve(b,'Demonstrate controlled Qi');assert.equal(r.resolved,false);assert.match(r.narration,reason);assert.deepEqual(b,before);
      assert.ok(!chapterFiveSuggestions(w,b).includes('Demonstrate controlled Qi'));
    }
    const r=resolve(s,'Demonstrate controlled Qi');assert.equal(r.resolved,true);assert.match(s.chapterFive.evidence.demonstration,pattern);
  }
});

test('Chapter V practice passes redeem once with distinct real energy, XP, focus and trust effects',async()=>{
  const setup=['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order','Go to Testing Plaza','Give Lin the evidence for a private inquiry','Continue to Chapter III','Check Lin’s second seal','Go to South Gate','Seal the shared record','Continue to Chapter IV','Inspect the training array','Go to Sect Archive','Read the maintenance ledger','Go to Testing Plaza','Mark the damaged array','Go to Rain Court','Reserve stones for repairs','Continue to Chapter V','Inspect the qualification rules','Go to Sect Archive','Check the practice register','Go to Testing Plaza','Demonstrate basic footwork','Go to Rain Court'];
  for(const pass of ['solo','pair'])for(const focus of [false,true]){
    const world='h-fire',campaign=key();let d=(await open(campaign,world)).data;
    const send=async(line,pattern,extras={})=>{const r=await story(campaign,d.revision,line,{world,...extras});assert.equal(r.status,200,line);d=r.data;if(pattern)assert.match(d.narration,pattern,line);return d;};
    const ask=async(line,pattern)=>{const before=structuredClone(d.state);await send(line,pattern);assert.equal(d.resolved,false,line);assert.deepEqual(d.state,before,line);};
    await ask('Use practice pass',/not earned/);
    await ask('Coach the apprentice in footwork',/Complete the supervised practice lesson first/);
    for(const line of setup)await send(line);
    await send(pass==='solo'?'Take a solo practice pass':'Request a paired practice pass');
    await ask('Use practice pass',/Testing Plaza/);
    await send('Go to Testing Plaza');
    if(focus)await send('Practice measured steps');
    const before=structuredClone(d.state),cmd=pass==='solo'?'Use solo practice pass':'Use paired practice pass';
    assert.ok(d.director.options.includes(cmd));
    await ask('Review practice pass',/1 supervised lesson remaining/);
    await ask('What does my practice pass do?',/1 supervised lesson remaining/);
    await ask('Can I use my practice pass?',pass==='solo'?/6 energy.*3 XP/s:/3 energy.*2 XP/s);
    await ask(pass==='solo'?'Use paired practice pass':'Use solo practice pass',/only your recorded/);
    await ask(cmd+'; Rest',/separate action/);
    await ask('Don’t use practice pass');
    const rev=d.revision,rid=requestId();
    const action=focus?'Attend my supervised lesson':cmd;
    await send(action,pass==='solo'?/Jae marks your pass used/:/The apprentice takes her turn/,{requestId:rid});
    assert.equal(d.state.chapterFive.lesson.id,pass);assert.equal(d.state.turn,before.turn+1);
    assert.equal(d.state.stats.energy,before.stats.energy-(pass==='solo'?6:3));
    assert.equal(d.state.stats.xp,before.stats.xp+(pass==='solo'?3:2));
    assert.equal(d.state.stats.qi,before.stats.qi);assert.deepEqual(d.state.progression,before.progression);
    assert.deepEqual(d.state.techniqueMastery,before.techniqueMastery);
    assert.deepEqual(d.state.inventory,before.inventory);assert.deepEqual(d.state.chapterFour,before.chapterFour);
    assert.equal(Boolean(d.state.trainingFocus),pass==='solo'||focus);
    assert.equal(d.state.trainingFocusSource,focus?'Measured steps':pass==='solo'?'Solo practice lesson':undefined);
    const trust=s=>s.relationships.find(r=>r.name==='Guard Jae')?.trust??0;
    assert.equal(trust(d.state),pass==='pair'?Math.min(5,trust(before)+1):trust(before));
    assert.equal(d.state.stats.reputation,before.stats.reputation);
    const retry=await story(campaign,rev,action,{world,requestId:rid});assert.equal(retry.data.duplicate,true);assert.deepEqual(retry.data.state,d.state);
    d=(await open(campaign,world)).data;await ask('Review practice pass',/lesson completed/);
    await ask('Use practice pass',/already used/);
    assert.ok(!d.director.options.includes(cmd));
    await ask('Ask Jae about the practice pass',/lesson completed/);
    await ask('Review the qualification record',/lesson completed/);
    const kind=focus?'refine':'coach',command=focus?'Refine your footwork alone':'Coach the apprentice in footwork';
    await ask('Review practice follow-up',/Choose one optional extra round/);
    await ask('Ask Jae about the practice follow-up',/Jae says/);
    await ask('Should I '+command.toLowerCase()+'?',/No action taken/);
    await ask('Do not '+command.toLowerCase(),/No action taken/);
    await ask(command+'; Rest',/No action taken/);
    await send('Go to Rain Court');await ask(command,/Return to the Testing Plaza/);await ask('Ask Jae about the practice follow-up',/discusses practice at the Testing Plaza/);await send('Go to Testing Plaza');
    assert.ok(d.director.options.includes(command));
    const prior=structuredClone(d.state);const prevRev=d.revision,followRid=requestId();
    await send(command,/one practice follow-up is complete/,{requestId:followRid});
    const actual=d.state.chapterFive.followup;assert.equal(actual.id,kind);
    assert.equal(d.state.turn,prior.turn+1);assert.equal(d.state.stats.energy,prior.stats.energy-(focus?3:4));
    assert.equal(d.state.stats.xp,prior.stats.xp+(focus?1:2));
    for(const k of ['qi','hp','gold','reputation'])assert.equal(d.state.stats[k],prior.stats[k]);
    for(const k of ['progression','techniqueMastery','inventory','chapterFour','relationships'])assert.deepEqual(d.state[k],prior[k]);
    assert.deepEqual(d.state.chapterFive.lesson,prior.chapterFive.lesson);
    assert.equal(actual.standingGained,focus?0:1);
    const outer=s=>s.factions.find(f=>f.name==='Outer Disciples')?.standing??0;
    assert.equal(outer(d.state)-outer(prior),focus?0:1);
    assert.equal(d.state.trainingFocusSource,prior.trainingFocusSource); // already prepared in refine cases
    const again=await story(campaign,prevRev,command,{world,requestId:followRid});
    assert.equal(again.data.duplicate,true);assert.deepEqual(again.data.state,d.state);
    d=(await open(campaign,world)).data;await ask('Review practice follow-up',/Practice follow-up complete/);
    await ask(command,/already completed/);
    await ask(focus?'Coach the apprentice in footwork':'Refine your footwork alone',/already completed/);
    assert.ok(!d.director.options.includes(command));
    if(pass==='solo'||focus){
      await send('Spar with the training effigy');
      assert.equal(d.state.trainingFocus,undefined);
      assert.equal(d.check.dc,9);
    }
  }
});

test('redeeming a practice pass fails safely on missing items, low health or energy, outstanding offers and capped trust',async()=>{
  const {resolveChapterFive,chapterFiveSuggestions}=await import('../lib/chapter-five.js');
  const {newCampaign}=await import('../lib/core.js');
  const {worlds}=await import('../public/worlds.js');
  const {interpret}=await import('../lib/intent.js');
  const w=worlds[0];
  for(const [id,title,command] of [['solo','Solo Practice Pass','Use solo practice pass'],['pair','Paired Practice Pass','Use paired practice pass']]){
    const s=newCampaign(w).state;
    s.chapterFour={ending:{id:'reserve'},method:'mark'};
    s.chapterFive={evidence:{},ending:{id,title},method:'foot'};
    s.inventory.push({name:title,qty:1});s.relationships.push({name:'Guard Jae',trust:5});
    const send=(state,line)=>resolveChapterFive(w,state,interpret(line),[]);
    for(const [modify,expected] of [[x=>x.inventory=[],/not in your inventory/],[x=>x.stats.hp=0,/HP is 0/],
      [x=>x.stats.energy=0,/Rest first/],[x=>{x.prismOffer=true;x.progression.level=3;},/outstanding/],
      [x=>x.location='Rain Court',/Testing Plaza/]]){
      const copy=structuredClone(s);modify(copy);const before=structuredClone(copy);
      assert.equal(send(copy,command).resolved,false);
      assert.match(send(copy,command).narration,expected);
      assert.deepEqual(copy,before);
      assert.ok(!chapterFiveSuggestions(w,copy).includes(command));
    }
    s.progression.level=12;s.progression.stage=3;s.progression.realm='Spirit Core — Stage 3';s.stats.qi=100;
    const result=send(s,command);assert.ok(result.resolved);assert.equal(s.progression.level,12);
    assert.equal(s.relationships.find(r=>r.name==='Guard Jae').trust,5);
    assert.equal(s.chapterFive.lesson.trustGained,0);
    assert.match(send(s,command).narration,/already used/);
  }
});

test('All preset and generated mysteries disclose actual story time and can finish after turn eight',async()=>{
  const {buildCustomWorld,byPreset,CUSTOM_GENRES}=await import('../lib/custom.js');
  const entries=Object.values(byPreset).map(w=>({world:w.id,w}));
  for(const genre of CUSTOM_GENRES){
    const custom={genre,setting:'Quiet Crossing',hero:'Arin',companion:'Tessa',goal:'learn a new skill'};
    const w=buildCustomWorld(custom);entries.push({world:w.id,custom,w});
  }
  for(const {world,custom,w} of entries){
    const id={world,key:key(),...(custom?{custom}:{})};let d=(await post('/api/campaign',id)).data;
    const send=async message=>{const r=await post('/api/story',{...id,revision:d.revision,requestId:requestId(),message});assert.equal(r.status,200,message);return d=r.data;};
    const ask=async (line,match)=>{const old=structuredClone(d.state);await send(line);assert.equal(d.resolved,false,line);assert.deepEqual(d.state,old,line);assert.match(d.narration,match,world+' '+line);assert.match(d.director.storyTiming.text,new RegExp('^'+old.turn+' story turns? taken'));};
    await ask('How much time do I have?',/no turn limit/i);
    await ask('Is there a countdown?',/0\/4 clues/i);
    await ask('How many turns are left?',/no turn limit/i);
    await ask('Wait until the deadline',/Nothing is queued/);
    await ask('Can I rest without missing the deadline?',/Rest.*story turn/i);
    await ask('Check the timer; Rest',/Send the next action separately/);
    assert.equal(d.director.countdown,undefined);
    for(let i=0;i<9;i++){
      const step=d.director.navigation.destinations.find(x=>x.command&&!x.blockedBy&&x.name!==d.director.navigation.current);
      assert.ok(step,world);await send(step.command);
    }
    assert.equal(d.state.turn,9,world);assert.equal(d.state.clues.length,0,world);assert.equal(d.state.ending,undefined,world);
    d=(await post('/api/campaign',id)).data;
    await ask('Did I run out of time?',/9 story turns taken.*no turn limit/is);
    await ask('How many story turns have passed?',/9 story turns taken/);
    for(let i=0;i<14&&!d.state.ending;i++)await send(d.director.options[0]);
    assert.ok(d.state.ending,world);assert.equal(d.state.clues.length,4,world);assert.ok(d.state.turn>8,world);
    await ask('Show story time',/4\/4 clues.*complete/is);
    await ask('Can I rest without missing the deadline?',/complete.*no rest/is);
  }
  const d=(await open(key(),'t')).data;
  assert.equal(d.director.countdown,'8 turns until the first cull.');assert.equal(d.director.storyTiming,undefined);
});

test('Qi Recovery Pills trade real in-game gold for capped Qi without rank, XP or energy changes',async()=>{
  const {resolveSectSupplies}=await import('../lib/sect-supplies.js');
  const {newCampaign}=await import('../lib/core.js');
  const {worlds}=await import('../public/worlds.js');
  const {interpret}=await import('../lib/intent.js');
  const w=worlds.find(w=>w.id==='h');
  for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal']){
    const k=key();let d=(await open(k,world)).data;
    const send=async(message,id=requestId())=>{const r=await post('/api/story',{world,key:k,revision:d.revision,message,requestId:id});assert.equal(r.status,200,message);return d=r.data;};
    const untouched=async(line,pattern)=>{const before=structuredClone(d.state);await send(line);assert.equal(d.resolved,false,line);assert.deepEqual(d.state,before,line);assert.match(d.narration,pattern,line);};
    await untouched('Buy Qi Recovery Pill',/folio seven/);
    await untouched('Do I have Qi Recovery Pills?',/not carrying/);
    for(const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven'])await send(line);
    await untouched('Buy Qi Recovery Pill',/Testing Plaza/);
    await send('Go to Testing Plaza');
    assert.equal(d.director.supplies.qiPill.price,16);assert.equal(d.director.supplies.qiPill.quantity,0);
    await untouched('How can I recover my Qi?',/Qi Recovery Pill: optional 16 in-game gold.*no pill carried/);
    for(const line of ['How much does a Qi Recovery Pill cost?','Can I buy a Qi Recovery Pill?','Buy Qi Recovery Pill?','Buy Qi Recovery Pill; Rest','Buy Qi Recovery Pill after I rest','Buy two Qi Recovery Pills','Do not buy Qi Recovery Pill','Use Qi Recovery Pill?']){
      await untouched(line,/Nothing bought or used/);
    }
    const old=structuredClone(d.state),receipt=requestId(),rev=d.revision;
    await send('Buy Qi Recovery Pill',receipt);
    assert.equal(d.state.stats.gold,old.stats.gold-16);assert.equal(d.state.turn,old.turn+1);
    assert.deepEqual(d.state.inventory,[...old.inventory,{name:'Qi Recovery Pill',qty:1}]);
    for(const field of ['qi','hp','energy','xp','reputation'])assert.equal(d.state.stats[field],old.stats[field]);
    assert.deepEqual(d.state.progression,old.progression);
    const dup=await post('/api/story',{world,key:k,revision:rev,message:'Buy Qi Recovery Pill',requestId:receipt});
    assert.ok(dup.data.duplicate);assert.deepEqual(dup.data.state,d.state);
    d=(await open(k,world)).data;
    await untouched('How many Qi Recovery Pills do I have?',/Qi Recovery Pill ×1/);
    await untouched('How can I recover my Qi?',/Qi Recovery Pill: recover .*Qi in one turn.*1 carried/);
    await send('Go to Sect Archive');
    const before=structuredClone(d.state),useId=requestId(),useRev=d.revision;
    assert.ok(before.stats.qi<before.stats.qiMax,world);
    await send('Use Qi Recovery Pill',useId);
    assert.equal(d.state.stats.qi,Math.min(before.stats.qiMax,before.stats.qi+20));
    assert.equal(d.state.turn,before.turn+1);assert.equal(d.director.supplies.qiPill.quantity,0);
    for(const field of ['hp','energy','xp','gold','reputation'])assert.equal(d.state.stats[field],before.stats[field]);
    for(const field of ['progression','clues','quests','techniqueMastery','trainingShield','trainingFocus'])assert.deepEqual(d.state[field],before[field]);
    const retry=await post('/api/story',{world,key:k,revision:useRev,message:'Use Qi Recovery Pill',requestId:useId});
    assert.ok(retry.data.duplicate);assert.deepEqual(retry.data.state,d.state);
    await untouched('Use Qi Recovery Pill',/no Qi Recovery Pill/);
    d=(await open(k,world)).data;assert.equal(d.director.supplies.qiPill.quantity,0);
    await send('Go to Testing Plaza');await send('Buy Qi Recovery Pill');await send('Buy Qi Recovery Pill');
    assert.equal(d.state.stats.gold,2);assert.equal(d.director.supplies.qiPill.quantity,2);
    await untouched('Buy Qi Recovery Pill',/need 16 gold/);
    await untouched('Buy Willow Balm',/need 12 gold/);
  }
  for(const [qi,hp,trial,blocked] of [[100,100,false,/Qi is full/],[93,100,false,null],[0,100,false,null],[0,0,false,/Recover HP/],[50,100,true,/pending trial/]]){
    const s=newCampaign(w).state;s.clues=['one','two','three'];s.stats.qi=qi;s.stats.hp=hp;s.stats.energy=0;s.inventory=[{name:'Willow Balm',qty:1},{name:'Qi Recovery Pill',qty:2}];
    if(trial){s.prismOffer=true;s.progression.level=3;}
    const old=structuredClone(s),r=resolveSectSupplies(w,s,interpret('Use Qi Recovery Pill'));
    if(blocked){assert.equal(r.resolved,false);assert.match(r.narration,blocked);assert.deepEqual(s,old);}
    else{assert.ok(r.resolved);assert.equal(s.stats.qi,Math.min(100,qi+20));assert.equal(s.inventory[1].qty,1);assert.equal(s.inventory[0].qty,1);}
    for(const field of ['energy','hp','xp','gold','reputation'])assert.equal(s.stats[field],old.stats[field]);
    assert.deepEqual(s.progression,old.progression);
  }
  assert.equal(resolveSectSupplies(worlds.find(w=>w.id==='t'),newCampaign(w).state,interpret('Buy Qi Recovery Pill')),undefined);
});

test('Villainess case record distinguishes consent, summons, actual testimony and both endings',async()=>{
  const world='v';
  for(const plan of ['none','testify','private'])for(const ending of ['court','chancellor']){
    const k=key();let d=(await open(k,world)).data;
    const send=async message=>{const r=await story(k,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data;};
    const ask=async(line,match)=>{const old=structuredClone(d.state);await send(line);assert.equal(d.resolved,false,line);assert.deepEqual(d.state,old,line);assert.match(d.narration,match,line);};
    await ask('Did Odile testify?',/No witness decision has been recorded/);
    await ask('Has the hearing started?',/No summons has arrived/);
    await send('Inspect the engagement contract');
    await ask('Review the witness plan',/No witness decision has been recorded/);
    const before=structuredClone(d.state);
    if(plan!=='none')await send(plan==='testify'?'Ask Odile to testify':'Keep Odile out of it');
    else assert.deepEqual(d.state,before);
    await ask('Did Odile testify?',plan==='testify'?/agreed to testify.*has not testified/s:plan==='private'?/promised to keep Odile out.*has not testified/s:/No witness decision/);
    assert.equal(d.director.courtStatus.witness,d.narration.split('\n\n')[1]);
    d=(await open(k,world)).data;
    await ask('Has she testified?',plan==='testify'?/has not testified/:plan==='private'?/has not testified/:/No witness decision/);
    await send('Show my stats');
    await ask('Did she testify?',plan==='testify'?/has not testified/:plan==='private'?/has not testified/:/No witness decision/);
    await ask('Did Odile testify?; Rest',/Send the next action separately/);
    for(const line of ['Compare the signature ink','Go to Ballroom Gallery','Listen to the gossip in the gallery','Go to Chancellery Archive','Search the Chancellery archive'])await send(line);
    // No witness choice uses one fewer turn; make sure the summons actually arrived.
    if(!d.state.sceneEvents.includes('hearing'))await send('Go to Your Study');
    assert.ok(d.state.sceneEvents.includes('hearing'));
    await ask('Has the hearing started?',/summons has arrived.*no ruling/s);
    await ask('Was Odile’s name recorded?',plan==='private'?/promised to keep Odile out/:plan==='testify'?/agreed to testify.*has not testified/s:/No witness decision/);
    await send('Go to Ballroom Gallery');await send('Ask Voss about the courier');
    await ask('Did she testify?',/Do you mean Odile/);
    await send(ending==='court'?'Go to Court Hearing':'Go to Ballroom Gallery');
    await send(ending==='court'?'Present the deeds and ink samples to the court':'Confront Chancellor Voss privately');
    assert.equal(d.state.ending.id,ending);
    const witness=plan==='testify'?(ending==='court'?/testified publicly.*received/s:/did not testify publicly.*signed concession/s):plan==='private'?(ending==='court'?/name never entered the court record/:/kept out of the witness book/):/No witness decision was recorded/;
    await ask('Did Odile testify?',witness);
    d=(await open(k,world)).data;
    await ask('Did she testify?',witness);
    await ask('Has the hearing started?',ending==='court'?/public ruling is recorded/:/private settlement.*no public ruling/s);
    assert.match(d.director.courtStatus.witness,witness);
  }
});

test('Blackwood journal custody remains factual after either finale and does not spend a turn',async()=>{
  const world='p14';
  for(const plan of [null,'Count the steps with Wynn','Let Wynn lead with the lantern'])for(const end of [0,1]){
    const campaign=key();let d=(await open(campaign,world)).data;
    const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data;};
    const ask=async(line,pattern)=>{const before=structuredClone(d.state);await send(line);assert.match(d.narration,pattern,line);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,line);};
    const item=()=>d.state.inventory.filter(i=>i.name==='Bargain journal');
    await ask('Do I have the journal?',/not found the physical journal/i);assert.deepEqual(item(),[]);
    for(let i=0;i<8&&d.state.clues.length<2;i++)await send(d.director.options[0]);
    if(plan)await send(plan);
    await ask('What was our plan with Wynn?',plan?.startsWith('Count')?/counted the steps/i:plan?/lead with the lantern/i:/no safety plan/i);
    for(let i=0;i<12&&d.state.clues.length<4;i++)await send(d.director.options[0]);
    assert.equal(d.state.clues.length,4);assert.deepEqual(item(),[{name:'Bargain journal',qty:1}]);
    await ask('Did we burn the journal?',/intact.*no ending/i);
    await ask('Do I still have it?',/intact.*no ending/i);
    await ask('Show my inventory',/Bargain journal/);
    const clues=structuredClone(d.state.clues);
    await send(d.director.options[end]);assert.equal(d.state.ending.id,end?'b':'a');
    assert.deepEqual(d.state.clues,clues);assert.deepEqual(item(),end?[{name:'Bargain journal',qty:1}]:[]);
    d=(await open(campaign,world)).data;
    await ask('Do I have the journal?',end?/intact.*proof/i:/burned.*clue record/i);
    await ask('Show my stats',/HP/);
    await ask('Did we burn it?',end?/intact.*proof/i:/burned.*clue record/i);
    await ask('What was our plan with Wynn?',plan?.startsWith('Count')?/counted the steps/i:plan?/lead with the lantern/i:/no safety plan/i);
    assert.match(d.director.blackwoodRecord.journal,end?/intact.*proof/i:/burned.*clue record/i);
  }
});

test('generated Horror separates physical bargain journal from the warning copy and the clue log',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  for(const plan of [null,'Copy the ritual warning','Agree on a retreat signal'])for(const end of [0,1]){
    const custom={genre:'Horror',setting:'The Copper Orchard',hero:'Ren',companion:'Tess'};
    const world=buildCustomWorld(custom).id,campaign=key();
    const load=async()=>(await post('/api/campaign',{world,key:campaign,custom})).data;
    let d=await load();
    const send=async message=>{const r=await story(campaign,d.revision,message,{world,custom});assert.equal(r.status,200,message);return d=r.data;};
    const ask=async(message,pattern)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,pattern,message);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,message);};
    const count=name=>d.state.inventory.filter(i=>i.name===name).reduce((a,i)=>a+i.qty,0);
    await ask('Do I have the journal?',/not found the physical journal/i);
    await ask('Did we copy the warning?',/no separate warning copy/i);
    assert.equal(count('Bargain journal'),0);
    for(let i=0;i<12&&d.state.clues.length<4;i++)await send(d.director.options[0]);
    assert.equal(d.state.clues.length,4);assert.equal(count('Bargain journal'),1);
    await ask('Did we burn the journal?',/intact.*no ending/i);
    if(plan)await send(plan);
    const copied=plan==='Copy the ritual warning';
    await ask('Did we copy the warning?',copied?/warning copy.*not the original/i:/no separate warning copy/i);
    await ask('Do I still have it?',copied?/warning copy.*not the original/i:/no separate warning copy/i);
    const clues=structuredClone(d.state.clues);
    await send(d.director.options[end]);assert.equal(d.state.ending.id,end?'b':'a');
    assert.equal(count('Bargain journal'),end?1:0);assert.equal(count('Ritual warning copy'),copied?1:0);
    assert.deepEqual(d.state.clues,clues);
    d=await load();
    await ask('Did we burn the original journal?',end?/intact.*proof/i:/burned.*clue record/i);
    await ask('Show my stats',/HP/);
    await ask('Do I still have it?',end?/intact.*proof/i:/burned.*clue record/i);
    await ask('Do I still have the warning copy?',copied?/warning copy.*not the original/i:/no separate warning copy/i);
    assert.match(d.director.horrorRecord.journal,end?/intact.*proof/i:/burned.*clue record/i);
    assert.match(d.director.horrorRecord.warning,copied?/warning copy/i:/no separate warning copy/i);
  }
});

test('ready realm trial offers protect Qi, energy and focus until the player chooses or postpones',async()=>{
  const {resolveCultivation,cultivationProfile}=await import('../lib/cultivation.js');
  const {resolveOrdinarySparring,resolveQiSparring}=await import('../lib/qi-sparring.js');
  const {interpret}=await import('../lib/intent.js');
  const world={id:'h',setting:'Azure Sect — Testing Plaza'};
  for(const rootPath of ['fire','dual','wood','earth','metal',undefined])for(const level of [3,6]){
    const s={rootPath,clues:['one','two','three'],location:world.setting,
      progression:{level,stage:3,realm:level===3?'Body Tempering — Stage 3':'Qi Condensation — Stage 3'},
      quests:[{title:'The chamber beneath the plaza',status:'completed'}],
      stats:{hp:80,hpMax:100,qi:100,qiMax:100,energy:30,energyMax:100,xp:level*3},trainingShield:true,trainingShieldSource:'Test shield'};
    s[level===3?'prismOffer':'chamberTrialOffered']=true;
    const before=structuredClone(s),send=line=>resolveCultivation(world,s,interpret(line),[]);
    const check=(line,r)=>{assert.ok(r&&!r.resolved,line);assert.match(r.narration,/trial choice.*postpone/i,line);assert.deepEqual(s,before,line);};
    check('Spar',resolveOrdinarySparring(world,s,interpret('Spar'),()=>{throw Error('should not roll')}));
    check('Practice measured steps',send('Practice measured steps'));
    check('Spar with Qi',send('Spar with Qi'));
    for(const t of cultivationProfile(world,s).techniques.filter(t=>t.unlocked)){
      check('Use '+t.name,send('Use '+t.name));
      assert.match(t.blockedBy,/trial choice/i);
    }
    for(const line of ['Postpone the trial?','Do not postpone the trial','Postpone the trial; Spar']){
      const r=send(line);assert.ok(r&&!r.resolved,line);assert.deepEqual(s,before,line);
    }
    assert.match(cultivationProfile(world,s).effigy.ordinarySparring.blockedBy,/trial choice/i);
    const r=send('Postpone the trial');assert.equal(r.resolved,false);assert.match(r.narration,/postponed/i);
    const state=structuredClone(before);delete state[level===3?'prismOffer':'chamberTrialOffered'];assert.deepEqual(s,state);
    assert.equal(cultivationProfile(world,s).effigy.ordinarySparring.blockedBy,null);
    assert.equal(send('Break through').resolved,false);
    assert.deepEqual(s,before);
    // Older saves can have insufficient Qi after spending during an open offer.
    // Recovery and postponement must not lock them out of the trial.
    s.stats.qi=90;assert.ok(send('Use Still Breath').resolved);assert.equal(s.stats.qi,100);
    assert.equal(send('Postpone the trial').resolved,false);
  }
});

test('Generated hunter score copy has a deliberate custody choice, not a new clue or automatic ending',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const custom={genre:'Action',setting:'Copper Gate',hero:'Arin',companion:'Rex',goal:'climb the tower'};
  const w=buildCustomWorld(custom);
  for(const choice of ['public','private'])for(const end of ['a','b']){
    const identity={world:w.id,key:key(),custom};
    const load=async()=> (await post('/api/campaign',identity)).data;
    let d=await load();
    const send=async(message,pattern)=>{
      const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});
      assert.equal(r.status,200,message);d=r.data;if(pattern)assert.match(d.narration,pattern,message);
    };
    const unchanged=async(message,pattern)=>{
      const before=structuredClone(d.state);await send(message,pattern);assert.deepEqual(d.state,before,message);
    };
    const cmd=choice==='public'?'Prepare a public score copy':'Seal a private score copy';
    const item=choice==='public'?'Public score copy':'Sealed score copy';
    await unchanged(cmd,/Find the original test/);
    for(let i=0;i<10&&d.state.clues.length<4;i++)await send(d.director.options[0]);
    assert.equal(d.state.clues.length,4);assert.equal(d.state.location,'Vault');
    assert.ok(d.director.options.includes(cmd));
    await unchanged('Should I '+cmd.toLowerCase()+'?',/No action taken/);
    await unchanged('Do not '+cmd.toLowerCase(),/No action taken/);
    await unchanged(cmd+' and file the results with the council',/No action taken/);
    await send('Go to Training Floor');
    await unchanged(cmd,/Return to the Vault/);
    await send('Go to Vault');
    const before=structuredClone(d.state);
    await send(cmd,/score copy ×1/i);
    assert.equal(d.state.turn,before.turn+1);assert.equal(d.state.actionScoreCopy,choice);
    for(const k of ['stats','clues','hunterRank','quests','ending'])assert.deepEqual(d.state[k],before[k],k);
    assert.deepEqual(d.state.inventory,[...before.inventory,{name:item,qty:1}]);
    assert.ok(!d.director.options.includes(cmd));
    d=await load();await unchanged(cmd,/already prepared/);
    await unchanged(choice==='public'?'Seal a private score copy':'Prepare a public score copy',/already prepared/);
    await unchanged('Review the hunter case',choice==='public'?/has not been displayed yet/:/own custody/);
    await send('Go to '+(end==='a'?'Training Floor':'Gate Lobby'));
    await send(w.finale.options[end==='a'?0:1].message);
    assert.equal(d.state.ending.id,end);
    assert.match(d.narration,choice==='private'?/keep the sealed score copy closed/:end==='a'?/unfold your public score copy for the watching hunters/:/display your public score copy beside the corrected lobby board/);
    assert.equal(d.state.inventory.filter(i=>i.name===item).length,1);
    d=await load();await unchanged('Review the hunter case',choice==='private'?/own custody/:end==='a'?/shown to the watching hunters/:/displayed after the ruling/);
    await unchanged(cmd,/already prepared/);
  }
});


test('Chapter V extra practice requires an actual lesson and respects health, energy, focus and offers',async()=>{
  const {resolveChapterFive,chapterFiveSuggestions}=await import('../lib/chapter-five.js');
  const {newCampaign}=await import('../lib/core.js');
  const {worlds}=await import('../public/worlds.js');
  const {interpret}=await import('../lib/intent.js');
  const w=worlds[0];
  for(const [kind,cmd,cost,xp] of [['coach','Coach the apprentice in footwork',4,2],['refine','Refine your footwork alone',3,1]]){
    const s=newCampaign(w).state;s.chapterFour={ending:{id:'reserve'},method:'mark'};
    s.chapterFive={evidence:{},method:'foot',ending:{id:'pair',title:'Paired Practice Pass'},lesson:{id:'pair',summary:'Lesson complete.'}};
    const send=(state,line)=>resolveChapterFive(w,state,interpret(line),[]);
    for(const [modify,pat] of [[x=>delete x.chapterFive.lesson,/Complete the supervised/],[x=>x.stats.hp=0,/HP is 0/],[x=>x.stats.energy=cost-1,/You need/],[x=>{x.chamberTrialOffered=true;x.progression.level=6;},/outstanding/],[x=>x.location='Rain Court',/Testing Plaza/]]){
      const copy=structuredClone(s);modify(copy);const old=structuredClone(copy);
      const r=send(copy,cmd);assert.equal(r.resolved,false);assert.match(r.narration,pat);assert.deepEqual(copy,old);
      assert.ok(!chapterFiveSuggestions(w,copy).includes(cmd));
    }
    s.stats.energy=cost;s.progression.level=12;const before=structuredClone(s);
    assert.ok(send(s,cmd).resolved);assert.equal(s.stats.energy,0);assert.equal(s.stats.xp,before.stats.xp+xp);
    assert.equal(s.progression.level,12);
    assert.equal(s.chapterFive.followup.id,kind);
    assert.equal(Boolean(s.trainingFocus),kind==='refine');
    if(kind==='refine')assert.equal(s.trainingFocusSource,'Footwork refinement');
    assert.equal(s.stats.qi,before.stats.qi);assert.deepEqual(s.inventory,before.inventory);
    assert.match(send(s,cmd).narration,/already completed/);
  }
});


test('Shop tasting guards gold, health and energy without crossing into other worlds',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const {startAdventure}=await import('../lib/adventure.js');
  const {resolveShopStock,shopStockChoices}=await import('../lib/shop-stock.js');
  const {interpret}=await import('../lib/intent.js');
  const custom={genre:'Slice of Life',setting:'Stone Bowl',hero:'Ari',companion:'Tess'};
  const w=buildCustomWorld(custom);
  for(const [kind,cmd,gold,energy] of [['budget','Cook a budget tasting dish',3,2],['signature','Practice the signature dish',6,4]]){
    const s=startAdventure(w).state;s.clues=['x1','x2','x3','x4'];s.location='l1';
    const send=(state,line)=>resolveShopStock(w,state,interpret(line),narration=>({narration,resolved:true}));
    for(const [modify,pat] of [[x=>x.stats.gold=gold-1,/in-game gold/],[x=>x.stats.energy=energy-1,/energy/],[x=>x.stats.hp=0,/HP is 0/],[x=>x.location='l2',/Shop Kitchen/],[x=>x.ending={id:'a'},/chapter has ended/]]){
      const copy=structuredClone(s);modify(copy);const old=structuredClone(copy);
      const r=send(copy,cmd);assert.equal(r.resolved,false);assert.match(r.narration,pat);assert.deepEqual(copy,old);assert.ok(!shopStockChoices(w,copy).includes(cmd));
    }
    s.stats.gold=gold;s.stats.energy=energy;assert.ok(send(s,cmd).resolved);assert.equal(s.shopTasting.id,kind);assert.equal(s.stats.gold,0);assert.equal(s.stats.energy,0);
    assert.match(send(s,cmd).narration,/already completed/);
  }
  const other=buildCustomWorld({...custom,genre:'Action'}),os=startAdventure(other).state;
  const before=structuredClone(os);assert.equal(resolveShopStock(other,os,interpret('Cook a budget tasting dish'),()=>{throw Error('cross-world action');}),undefined);
  assert.deepEqual(os,before);

});

test('Sci-Fi witness presentation choice stands independently from evidence preparation and guards deferred dialogue',async()=>{
  const {buildCustomWorld}=await import('../lib/custom.js');
  const {startAdventure}=await import('../lib/adventure.js');
  const {resolveScifiPlan,scifiPlanEnding,scifiPlanChoices}=await import('../lib/scifi-evidence-plan.js');
  const {interpret}=await import('../lib/intent.js');
  const w=buildCustomWorld({genre:'Sci-Fi',setting:'Copper Survey Station',hero:'Ari',companion:'Tess'});
  const {inf,ally}=w.npcs;
  for(const [plan,cmd] of [['public','Invite the airlock witness to speak'],['private','Keep the airlock witness out of the presentation']]){
    const s=startAdventure(w).state;s.clues=['x1','x2','x3','x4'];s.location=inf.loc;
    const resolve=(state,line,address)=>resolveScifiPlan(w,state,interpret(line),narration=>({narration,resolved:true}),address);
    const before=structuredClone(s);
    const address={npc:inf,verb:'ask',topic:'about witness privacy'};
    const deferred={...interpret('Ask '+inf.name+' about witness privacy; Rest'),deferred:true};
    const r=resolveScifiPlan(w,s,deferred,()=>{throw Error('unexpected move');},address);
    assert.equal(r.resolved,false);assert.deepEqual(s,before);
    assert.ok(scifiPlanChoices(w,s).includes(cmd));
    const action=resolve(s,cmd);assert.ok(action.resolved);
    assert.equal(s.scifiWitnessPlan,plan);assert.equal(s.scifiEvidencePlan,undefined);
    assert.deepEqual(s.clues,before.clues);assert.deepEqual(s.stats,before.stats);
    assert.ok(scifiPlanChoices(w,s).includes('Go to Airlock Gallery'));
    assert.match(scifiPlanEnding(w,s,'a'),plan==='public'?/chooses to speak on the Command Deck/:/original statement remains/);
    assert.match(scifiPlanEnding(w,s,'b'),plan==='public'?/chooses to speak on the open channel/:/original statement remains/);
    assert.doesNotMatch(scifiPlanEnding(w,s,'a'),/verified timeline stays lit|neutral crew observer asks/);
    const prior=structuredClone(s);
    const compound={...interpret('Ask Tess about the evidence plan; Rest'),deferred:true};
    assert.equal(resolveScifiPlan(w,s,compound,()=>{throw Error('unexpected move');},{npc:ally,verb:'ask',topic:'about the evidence plan'}).resolved,false);
    assert.deepEqual(s,prior);
  }
});

test('technique questions retain the last specific answer through status checks but not unrelated scenes',async()=>{
  const campaign=key(),world='h-fire';let data=(await open(campaign,world)).data;
  const send=async message=>{
    const r=await story(campaign,data.revision,message,{world});
    assert.equal(r.status,200,message);return data=r.data;
  };
  const initial=structuredClone(data.state);
  await send('Use Solar Meridian Crown');
  await send('Show my stats');
  data=(await open(campaign,world)).data;
  await send('When can I learn it?');
  assert.match(data.narration,/Solar Meridian Crown.*Spirit Core — Stage 1/s);
  assert.deepEqual(data.state,initial);
  await send('Use Stillwater Veil');
  await send('How much Qi do I have?');
  await send('Why can’t I use it?');
  assert.match(data.narration,/Stillwater Veil.*Water.*isn’t available/s);
  assert.deepEqual(data.state,initial);
  await send('Ask Lin which technique is best for XP');
  assert.match(data.narration,/Lin compares your practice slips.*Ember Thread/s);
  await send('Show my inventory');
  await send('How much energy does it cost?');
  assert.match(data.narration,/Ember Thread.*12 Qi, 2 energy/s);
  assert.deepEqual(data.state,initial);
  await send('Compare Ember Thread and Still Breath');
  await send('Show my stats');
  await send('How much does it cost?');
  assert.match(data.narration,/Which technique do you mean:.*Still Breath.*Ember Thread/);
  await send('What is Ember Thread?');
  await send('Ask Lin about the evidence');
  const after=structuredClone(data.state);
  await send('How much does it cost?');
  assert.doesNotMatch(data.narration,/^\*\*Ember Thread\*\*/);
  assert.deepEqual(data.state,after);
  await send('What is Ember Thread?');
  for(let i=0;i<5;i++)await send('Show my stats');
  await send('How much does it cost?');
  assert.doesNotMatch(data.narration,/^\*\*Ember Thread\*\*/);
  await send('What is Ember Thread?');
  await send('How much does it cost? and then use Ember Thread');
  assert.match(data.narration,/one technique question at a time/);
  assert.deepEqual(data.state,after);
});

test('technique mastery planning uses actual per-use discounts and never queues or spends anything',async()=>{
  const {resolveCultivation,cultivationProfile}=await import('../lib/cultivation.js');
  const {newCampaign}=await import('../lib/core.js');
  const {worlds}=await import('../public/worlds.js');
  const {interpret}=await import('../lib/intent.js');
  const w={...worlds[0],variant:'fire'},s=newCampaign(w).state;
  s.stats.qi=100;s.stats.energy=100;
  const ask=(prompt,pattern)=>{
    const before=structuredClone(s),reply=resolveCultivation(w,s,interpret(prompt),[]);
    assert.equal(reply.resolved,false,prompt);
    assert.match(reply.narration,pattern,prompt);
    assert.deepEqual(s,before,prompt);
    return reply;
  };
  ask('Mastery plan for Ember Thread',/Practiced: 3 successful uses · 36 Qi spent · 6 energy spent.*Full mastery — Mastered: 6 successful uses · 72 Qi spent · 9 energy spent.*6 of 6 remaining uses/s);
  for(let i=0;i<2;i++)assert.equal(resolveCultivation(w,s,interpret('Use Ember Thread'),[]).resolved,true);
  ask('How much energy do I need to master Ember Thread?',/Learning \(2\/6.*1 successful use · 12 Qi spent · 2 energy spent.*4 successful uses · 48 Qi spent · 5 energy spent/s);
  for(let i=0;i<4;i++)assert.equal(resolveCultivation(w,s,interpret('Use Ember Thread'),[]).resolved,true);
  assert.equal(s.stats.qi,28);assert.equal(s.stats.energy,91);
  ask('Mastery plan for Ember Thread',/Mastered \(6\/6.*10 Qi and 1 energy.*No further mastery discount/s);
  ask('Mastery plan for Stillwater Veil',/requires Water.*isn’t available/s);
  ask('Mastery plan for Solar Meridian Crown',/Unlocks at Spirit Core — Stage 1/s);
  ask('Mastery plan for Still Breath and then Cultivate',/on its own.*Nothing is queued/s);
  s.stats.qi=95;
  ask('Mastery plan for Still Breath',/0 Qi spent.*1 of 6 remaining uses.*Qi is full/s);
  s.stats.qi=100;
  ask('Mastery plan for Still Breath',/0 of 6 remaining uses.*Qi is full/s);
  s.location='Sect Archive';
  ask('Ask Lin to plan mastery for Still Breath',/Lin is at the Testing Plaza/);

  const dual={...worlds[0],variant:'dual'},d=newCampaign(dual).state;
  d.stats.qi=100;d.stats.energy=100;
  const prior=structuredClone(d);
  const plan=resolveCultivation(dual,d,interpret('Mastery plan for Stillwater Veil'),[]);
  assert.match(plan.narration,/1 of 6 remaining uses.*shield is already up/s);
  assert.deepEqual(d,prior);
  const wood={...worlds[0],variant:'wood'},v=newCampaign(wood).state;
  v.stats.hp=v.stats.hpMax-1;v.stats.qi=100;v.stats.energy=100;
  const woodBefore=structuredClone(v);
  assert.match(resolveCultivation(wood,v,interpret('Mastery plan for Vital Bloom'),[]).narration,/1 of 6 remaining uses.*HP is full/s);
  assert.deepEqual(v,woodBefore);

  const campaign=key(),world='h-fire';let data=(await open(campaign,world)).data;
  const send=async message=>{
    const r=await story(campaign,data.revision,message,{world});assert.equal(r.status,200);return data=r.data;
  };
  const before=structuredClone(data.state);
  await send('Mastery plan for Ember Thread');
  assert.match(data.narration,/72 Qi spent · 9 energy spent/);
  assert.deepEqual(data.state,before);
  data=(await open(campaign,world)).data;
  await send('How much does it cost?');
  assert.match(data.narration,/Ember Thread.*12 Qi, 2 energy/s);
  assert.deepEqual(data.state,before);
});

test('mastery plan reflects every unlocked root technique and current trial blockers',async()=>{
  const {resolveCultivation,cultivationProfile}=await import('../lib/cultivation.js');
  const {newCampaign}=await import('../lib/core.js');
  const {worlds}=await import('../public/worlds.js');
  const {interpret}=await import('../lib/intent.js');
  for(const variant of ['fire','dual','wood','earth','metal',undefined]){
    const w={...worlds[0],variant},s=newCampaign(w).state;
    if(!variant)s.clues=['test observation 1','test observation 2','test observation 3'];
    s.progression={...s.progression,level:12,stage:3,realm:'Spirit Core — Stage 3'};
    s.stats={...s.stats,qi:65,energy:14,hp:s.stats.hpMax-9};
    for(const skill of cultivationProfile(w,s).techniques.filter(t=>t.unlocked)){
      assert.ok(skill.name);
      for(const uses of [0,2,3,5]){
        s.techniqueMastery={[skill.name]:uses};
        const prior=structuredClone(s),copy=structuredClone(s);
        const reply=resolveCultivation(w,s,interpret('Mastery plan for '+skill.name),[]);
        let possible=0;
        while(uses+possible<6){
          const result=resolveCultivation(w,copy,interpret('Use '+skill.name),[]);
          if(!result?.resolved)break;
          possible++;
        }
        assert.match(reply.narration,new RegExp(possible+' of '+(6-uses)+' remaining uses'),skill.name);
        assert.deepEqual(s,prior);
      }
    }
    s.progression={...s.progression,level:3,stage:3,realm:'Body Tempering — Stage 3'};
    s.stats={...s.stats,qi:s.stats.qiMax,xp:9,energy:10};
    s.clues=['test observation 1','test observation 2','test observation 3'];s.prismOffer=true;s.techniqueMastery={};
    const before=structuredClone(s),reply=resolveCultivation(w,s,interpret('Mastery plan for Still Breath'),[]);
    assert.match(reply.narration,/0 of 6 remaining uses.*Prism Trial choice is waiting/s);
    assert.deepEqual(s,before);
  }
});

test('Farm and Fox spring preparation has honest costs and distinct payoffs without creating warmth',async()=>{
  for(const planned of ['cutting','bed','none'])for(const end of ['a','b']){
    const world='p8',campaign=key();let data=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,data.revision,message,{world});
      assert.equal(r.status,200,message);return data=r.data;
    };
    await send('Wrap a pear cutting');
    assert.match(data.narration,/Finish looking/);assert.equal(data.state.turn,0);
    for(let i=0;i<10&&data.state.clues.length<4;i++)await send(data.director.options[0]);
    assert.equal(data.state.clues.length,4);
    const found=structuredClone(data.state);
    await send('Prepare a shared nursery bed');
    assert.match(data.narration,/Return to the Farm Orchard/);
    assert.deepEqual(found,data.state);
    await send('Go to Farm Orchard');
    const prior=structuredClone(data.state);
    assert.ok(data.director.options.includes('Wrap a pear cutting'));
    assert.ok(data.director.options.includes('Prepare a shared nursery bed'));
    for(const probe of ['Wrap a pear cutting?','Should I prepare a shared nursery bed?','Do not wrap a pear cutting','Wrap a pear cutting and then Rest']){
      await send(probe);assert.deepEqual(data.state,prior,probe);assert.match(data.narration,/No action taken/);
    }
    if(planned!=='none'){
      const cmd=planned==='cutting'?'Wrap a pear cutting':'Prepare a shared nursery bed';
      await send(cmd);
      assert.equal(data.state.turn,prior.turn+1);
      assert.equal(data.state.stats.gold,prior.stats.gold-(planned==='cutting'?4:0));
      assert.equal(data.state.stats.energy,prior.stats.energy-(planned==='cutting'?3:5));
      assert.equal(data.state.stats.xp,prior.stats.xp+(planned==='cutting'?1:2));
      assert.equal(data.state.stats.qi,prior.stats.qi);
      assert.deepEqual(data.state.clues,prior.clues);
      assert.deepEqual(data.state.progression,prior.progression);
      assert.equal(data.state.ending,prior.ending);
      assert.equal(data.state.inventory.some(i=>i.name==='Wrapped pear cutting'&&i.qty===1),planned==='cutting');
      const saved=structuredClone(data.state);
      data=(await open(campaign,world)).data;
      await send(planned==='cutting'?'Prepare a shared nursery bed':'Wrap a pear cutting');
      assert.match(data.narration,/already completed/);assert.deepEqual(data.state,saved);
      await send('Ask Nuri about spring preparation');assert.match(data.narration,planned==='cutting'?/one dormant cutting, not a new tree/:/haven’t planted anything yet/);
      data=(await open(campaign,world)).data;
      await send('Ask him why');assert.match(data.narration,planned==='cutting'?/one dormant cutting/:/haven’t planted anything yet/);
      assert.deepEqual(data.state.farmPreparation,saved.farmPreparation);
      assert.equal(data.state.turn,saved.turn);
    }
    await send(end==='a'?'Warm the orchard for the fair':'Keep the seed sacks warm');
    assert.equal(data.state.ending.id,end);
    assert.match(data.narration,end==='a'?/seed in the wool has frozen/:/three farmers carry a sack each/);
    if(planned==='cutting')assert.match(data.narration,end==='a'?/does not replace the frozen seed/:/No graft has been made yet/);
    if(planned==='bed')assert.match(data.narration,end==='a'?/frozen seed cannot be planted/:/not a harvest yet/);
    if(planned==='none')assert.equal(data.state.farmPreparation,undefined);
    const concluded=structuredClone(data.state);
    await send('Review spring preparation');
    assert.match(data.narration,/chapter has ended/);
    await send('Wrap a pear cutting');assert.deepEqual(data.state,concluded);
  }
});

test('farm preparation guards HP energy and gold and never affects other adventures',async()=>{
  const {byPreset}=await import('../lib/custom.js');
  const {startAdventure}=await import('../lib/adventure.js');
  const {resolveFarmPreparation,farmPreparationChoices}=await import('../lib/farm-preparation.js');
  const {interpret}=await import('../lib/intent.js');
  const w=byPreset.p8,s=startAdventure(w).state;
  s.clues=Object.values(w.clues).map(c=>c.text);
  for(const [hp,gold,energy,expected] of [[0,50,100,/HP is 0/],[100,3,100,/4 in-game gold/],[100,50,2,/3 energy/]]){
    Object.assign(s.stats,{hp,gold,energy});
    const before=structuredClone(s);
    const r=resolveFarmPreparation(w,s,interpret('Wrap a pear cutting'),()=>{throw Error('unexpected action')});
    assert.match(r.narration,expected);
    assert.deepEqual(s,before);
    assert.ok(!farmPreparationChoices(w,s).includes('Wrap a pear cutting'));
  }
  assert.equal(resolveFarmPreparation(byPreset.p7,s,interpret('Wrap a pear cutting'),()=>{}),undefined);
});

test('Hollow Star personal follow-ups preserve the live prism offer and never borrow another speaker’s facts',async()=>{
  for(const world of ['h','h-fire','h-dual']){
    const campaign=key();let d=(await open(campaign,world)).data;
    const send=async message=>{
      const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data;
    };
    await send('Inspect the pillar');
    await send('Ask Lin what it means');
    assert.equal(d.state.conversation.offer,'prism');
    await send('Tell Lin my goal is to protect my sister');
    assert.equal(d.state.conversation.offer,'prism');
    const goal=structuredClone(d.state);
    await send('Show my stats');
    d=(await open(campaign,world)).data;
    for(const text of ['Why?','Ask what it means','Ask Lin what that means']){
      await send(text);assert.match(d.narration,/Lin.*aim is to protect my sister.*not the same as completing it/s,text);
      assert.deepEqual(d.state,goal,text);
    }
    await send('Yes');
    assert.equal(d.state.clues.length,2);assert.equal(d.state.conversation.offer,undefined);
    await send('Tell Lin my name is Arin');
    await send('Ask Jae what my name is');
    assert.match(d.narration,/haven’t told me your name/);
    await send('Ask her why');assert.match(d.narration,/Do you mean Guard Jae/);
    await send('Ask Jae what my name is');
    await send('Ask him why');
    assert.match(d.narration,/Jae.*haven’t shared that name/s);
    assert.doesNotMatch(d.narration,/Arin/);
    await send('Tell Jae I promise to bring his sister a book');
    await send('Ask him why');assert.match(d.narration,/Jae.*promised to bring his sister a book/s);
    await send('Ask Lin why');assert.doesNotMatch(d.narration,/bring his sister a book/);
    await send('Ask Lin what my name is');
    await send('How much Qi do I have?');
    await send('Ask Lin why');
    assert.match(d.narration,/Lin.*know you as Arin/s);
    await send('Ask Lin about the prism');
    await send('Why?');assert.doesNotMatch(d.narration,/know you as Arin/);
    await send('Tell Lin I am worried about the third bell');
    await send('Why?');assert.match(d.narration,/worried about the third bell/);
    await send('Tell Lin to forget my concern');
    await send('What does that mean?');assert.match(d.narration,/has been forgotten/);
    assert.doesNotMatch(d.narration,/third bell/);
    await send('Go to Sect Archive');
    await send('Tell Wen my name is Sage');
    await send('Ask what it means');assert.match(d.narration,/Wen.*know you as Sage/s);
    await send('Go to Testing Plaza');
    await send('Ask what it means');assert.doesNotMatch(d.narration,/know you as Sage/);
    assert.equal(d.state.characterMemory.facts['actor:Examiner Lin'].name,'Arin');
    assert.equal(d.state.characterMemory.facts['actor:Wen Ruo'].name,'Sage');
  }
});

test('Chapter VI measured spring: all roots, both measurement paths and real allocation consequences',async()=>{
  const setup=['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order','Go to Testing Plaza','Give Lin the evidence for a private inquiry','Continue to Chapter III','Check Lin’s second seal','Go to South Gate','Seal the shared record','Continue to Chapter IV','Inspect the training array','Go to Sect Archive','Read the maintenance ledger','Go to Testing Plaza','Mark the damaged array','Go to Rain Court','Reserve stones for repairs','Continue to Chapter V','Inspect the qualification rules','Go to Sect Archive','Check the practice register','Go to Testing Plaza','Demonstrate basic footwork','Go to Rain Court'];
  for(const [index,world] of ['h','h-fire','h-dual','h-wood','h-earth','h-metal'].entries()){
    const campaign=key();let d=(await open(campaign,world)).data;
    const send=async(line,pat)=>{const r=await story(campaign,d.revision,line,{world});assert.equal(r.status,200,line);d=r.data;if(pat)assert.match(d.narration,pat,line);return d;};
    const ask=async(line,pat)=>{const before=structuredClone(d.state);await send(line,pat);assert.equal(d.resolved,false,line);assert.deepEqual(d.state,before,line);};
    await ask('Continue to Chapter VI',/Finish Chapter V/);
    for(const x of setup)await send(x);
    await send(index%2?'Take a solo practice pass':'Request a paired practice pass');
    const prior=structuredClone(d.state.chapterFive);
    assert.ok(d.director.options.includes('Continue to Chapter VI'));
    await ask('Continue to Chapter VI?',/on its own/);
    await send('Continue to Chapter VI',/Measured Spring/);
    await ask('Open the common cistern',/No allocation made/);
    await send('Inspect the spring basin',/slow leak/);
    await ask('Measure the spring with Qi',/No action taken/);
    await send('Go to Sect Archive');await send('Read the water ledger',/one vessel/);
    await send('Go to Testing Plaza');
    await ask('Ask Lin about the spring',/12 Qi/);
    await send('Show my stats');d=(await open(campaign,world)).data;
    await ask('Ask him why',/12 Qi/);
    await ask('Measure the spring with Qi?',/No action taken/);
    const before=structuredClone(d.state),qi=index!==3;
    await send(qi?'Measure the spring with Qi':'Measure the spring by hand',qi?[/Light dims/,/ember warms/,/ember warms.*thread of water/,null,/tile shifts/,/note rings/][index]:/marked cup/);
    assert.equal(d.state.stats.qi,before.stats.qi-(qi?12:0));assert.equal(d.state.stats.energy,before.stats.energy-(qi?3:5));assert.equal(d.state.stats.xp,before.stats.xp+2);
    assert.deepEqual(d.state.progression,before.progression);assert.deepEqual(d.state.techniqueMastery,before.techniqueMastery);
    await ask('Measure the spring by hand',/already recorded/);
    await send('Go to Rain Court');
    await ask('Ask Sui about the spring',/one vessel/);
    await ask('Reserve the water for training?',/No action taken/);
    const old=structuredClone(d.state),share=index%2===0;
    await send(share?'Open the common cistern':'Reserve the water for training',/Chapter VI is complete/);
    assert.equal(d.state.chapterSix.ending.id,share?'share':'reserve');
    assert.equal(d.state.stats.xp,old.stats.xp+3);assert.deepEqual(d.state.chapterFive,prior);
    for(const [name,delta] of [['Outer Disciples',share?2:-1],['Inner Council',share?-1:2]])assert.equal(d.state.factions.find(x=>x.name===name).standing,old.factions.find(x=>x.name===name).standing+delta);
    assert.deepEqual(d.state.progression,old.progression);
    d=(await open(campaign,world)).data;await ask('Review the spring record',share?/Common Cistern/:/Training Reserve/);
    await ask('Open the common cistern',/Chapter VI complete/);
    await send('Go to Testing Plaza');await send('Review practice pass',/lesson remaining/);
  }
});

test('Chapter VI measurement and allocation refuse impossible or compound actions, including Wood and both methods',async()=>{
  const {resolveChapterSix,chapterSixSuggestions}=await import('../lib/chapter-six.js');
  const {newCampaign}=await import('../lib/core.js');
  const {worlds}=await import('../public/worlds.js');
  const {interpret}=await import('../lib/intent.js');
  for(const method of ['qi','manual']){
    const w={...worlds[0],variant:'wood'},s=newCampaign(w).state;
    s.clues=['pillar','prism','folio'];s.chapterFive={ending:{id:'solo'}};
    s.chapterSix={evidence:{basin:'measured',ledger:'recorded'},method:null,ending:null};
    s.quests.push({title:'The Measured Spring',status:'active',description:'ready'});
    const cmd=method==='qi'?'Measure the spring with Qi':'Measure the spring by hand',cost=method==='qi'?3:5;
    const send=(state,line)=>resolveChapterSix(w,state,interpret(line),[]);
    const guards=[[x=>x.stats.hp=0,/Rest until/],[x=>x.stats.energy=cost-1,/Recover first/],[x=>{x.progression.level=3;x.prismOffer=true;},/pending examination/],[x=>x.location='Rain Court',/Go to/]];
    if(method==='qi')guards.push([x=>x.stats.qi=11,/12 Qi/]);
    for(const [edit,pattern] of guards){
      const copy=structuredClone(s);edit(copy);const old=structuredClone(copy);
      const r=send(copy,cmd);assert.equal(r.resolved,false);assert.match(r.narration,pattern);assert.deepEqual(copy,old);
      assert.ok(!chapterSixSuggestions(w,copy).includes(cmd));
    }
    for(const line of [cmd+'?',cmd+' after I Rest','Do not '+cmd,cmd+'; Cultivate']){
      const old=structuredClone(s),r=send(s,line);assert.equal(r.resolved,false,line);assert.deepEqual(s,old,line);
    }
    s.stats.energy=cost;s.stats.qi=12;const old=structuredClone(s),r=send(s,cmd);
    assert.equal(r.resolved,true);assert.match(r.narration,method==='qi'?/living reed/:/marked cup/);
    assert.equal(s.stats.energy,0);assert.equal(s.stats.qi,old.stats.qi-(method==='qi'?12:0));
  }
});

test('Lantern Lane itemizes every bowl and pays actual shared-stall earnings or contest reputation exactly once',async()=>{
  const world='p7',options={gift:'Reserve one bowl for the lantern lighter',service:'Keep all forty bowls for service'};
  for(const plan of ['gift','service',null])for(const end of ['a','b']){
    const campaign=key();let d=(await open(campaign,world)).data;
    const send=async(line,pattern,extra={})=>{const r=await story(campaign,d.revision,line,{world,...extra});assert.equal(r.status,200,line);d=r.data;if(pattern)assert.match(d.narration,pattern,line);return d;};
    const ask=async(line,pat)=>{const old=structuredClone(d.state);await send(line,pat);assert.equal(d.resolved,false,line);assert.deepEqual(d.state,old,line);};
    await ask(options.gift,/Find the marked sacks/);
    for(let n=0;n<8&&d.state.clues.length<4;n++)await send(d.director.options[0]);
    assert.equal(d.state.clues.length,4);assert.ok(d.director.options.includes(options.gift));
    await ask('How many bowls can we serve?',/exactly forty bowls/);
    await ask(options.gift+'?',/No action taken/);await ask(options.service+' after I rest',/No action taken/);
    await ask('Ask Haru about the serving plan',/Forty is forty/);
    await send('Show my stats');d=(await open(campaign,world)).data;await ask('Ask him why',/Forty is forty/);
    await ask('Ask her why',/Name the person/);
    if(plan){
      const opposite=plan==='gift'?'service':'gift';
      let old=structuredClone(d.state);await send(options[opposite],/not the food/);
      assert.equal(d.state.turn,old.turn+1);assert.deepEqual(d.state.stats,old.stats);assert.deepEqual(d.state.inventory,old.inventory);assert.deepEqual(d.state.clues,old.clues);assert.equal(d.state.ending,undefined);
      await send(options[plan],/crosses out/);assert.equal(d.state.lanternServingPlan,plan);
      await ask(options[plan],/Already selected/);
      d=(await open(campaign,world)).data;await ask('Review the serving plan',/Nothing has been served/);
      await ask('Ask Haru about the festival',plan==='gift'?/reserve one of forty/:/all forty bowls to service/);
    }
    const old=structuredClone(d.state),rev=d.revision,rid=requestId(),shared=end==='a';
    const cmd=shared?'Offer to share the festival stall':'Enter the festival cooking contest';
    await ask(cmd+'?',/No action|can try|choices|offer|contest/i);
    const r0=d.revision;
    const chosenGift=(plan??(shared?'gift':'service'))==='gift';
    await send(cmd,/Forty bowls served/,{requestId:rid});
    const record=d.state.lanternServiceResult,gift=chosenGift?1:0;
    assert.equal(d.state.ending.id,end);assert.equal(record.paid,shared?40-gift:0);assert.equal(record.tasting,shared?0:40-gift);assert.equal(record.gifted,gift);
    assert.equal(record.paid+record.tasting+record.gifted,40);assert.equal(record.gross,record.paid*2);
    assert.equal(d.state.stats.gold,old.stats.gold+record.paid);assert.equal(d.state.stats.reputation,old.stats.reputation+(shared?0:2));
    assert.equal(d.state.stats.energy,old.stats.energy);assert.equal(d.state.stats.xp,old.stats.xp);assert.deepEqual(d.state.clues,old.clues);assert.deepEqual(d.state.inventory,old.inventory);
    assert.equal(d.state.relationships.find(x=>x.name==='Haru').trust,old.relationships.find(x=>x.name==='Haru').trust+gift);
    const retry=await story(campaign,r0,cmd,{world,requestId:rid});assert.equal(retry.data.duplicate,true);assert.deepEqual(retry.data.state,d.state);
    d=(await open(campaign,world)).data;await ask('Review the serving plan',/Forty bowls served/);await ask(options.gift,/chapter has ended/);
  }
});

test('Lantern Lane old completed saves remain unchanged and service plans cannot affect other worlds',async()=>{
  const {resolveLanternService,lanternFinaleText}=await import('../lib/lantern-service.js');
  const {interpret}=await import('../lib/intent.js');
  const s={ending:{id:'a'},stats:{gold:50,reputation:0},relationships:[],clues:['a','b','c','d']},old=structuredClone(s);
  const w={id:'p7',custom:true};
  assert.match(resolveLanternService(w,s,interpret('Review the serving plan'),()=>{}).narration,/older completed festival/);
  assert.deepEqual(s,old);
  assert.equal(resolveLanternService({id:'p8',custom:true},s,interpret('Review the serving plan'),()=>{}),undefined);
  assert.equal(lanternFinaleText({id:'p8',custom:true},s,'a'),undefined);
});

test('Lantern lesson follows only a recent actual topic and never hijacks Jae roster or later training',async()=>{
  const world='h-fire',campaign=key();let d=(await open(campaign,world)).data;
  const send=async(line,pattern)=>{const r=await story(campaign,d.revision,line,{world});assert.equal(r.status,200,line);d=r.data;if(pattern)assert.match(d.narration,pattern,line);return d;};
  await send('Ask Jae to check the watch roster');
  for(const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza'])await send(line);
  for(let i=0;i<50;i++){
    const s=d.state;if(s.progression.level===3&&s.stats.qi===100&&s.stats.energy>=4)break;
    await send(s.stats.energy<s.cultivation.training.cost||s.progression.level===3&&s.stats.qi===100?'Rest':'Train to the next stage');
  }
  await send('Take the Prism Trial independently');assert.equal(d.state.progression.level,4);
  await send('Rest');for(let i=0;i<3;i++)await send('Use Still Breath');
  await send('Teach Jae steady breathing');
  await send('Ask Jae about the lantern drill',/breathing you taught me/);
  await send('Show my stats');d=(await open(campaign,world)).data;
  await send('Ask him why',/same count at each gate/);
  await send('Ask Jae to check the watch roster');d=(await open(campaign,world)).data;
  await send('Ask him why');
  assert.doesNotMatch(d.narration,/same count at each gate|breathing you taught me/);
  assert.match(d.narration,/blank witness line|copied it|witness signs/i);
  await send('Ask Jae about the lantern drill');
  await send('Use Still Breath');d=(await open(campaign,world)).data;
  await send('Why?');assert.doesNotMatch(d.narration,/same count at each gate|breathing you taught me/);
  await send('Ask Jae about the lantern drill');
  await send('Tell Jae my goal is to help my sister');
  await send('Why?',/aim is to help my sister/);
  await send('Ask Jae about the lantern drill');
  await send('Ask her why',/Name the person/);
  await send('Ask him why',/same count at each gate/);
  await send('Go to Sect Archive');await send('Go to Testing Plaza');
  await send('Why?');assert.doesNotMatch(d.narration,/same count at each gate|breathing you taught me/);
});

test('Lantern lesson cap, exact saved reward and pending examination stay honest',async()=>{
  const {resolveLanternLesson,lanternLessonPanel}=await import('../lib/lantern-lesson.js');
  const {interpret}=await import('../lib/intent.js');
  const world={id:'h',setting:'Azure Sect — Testing Plaza'};
  const base={rootPath:'wood',location:world.setting,clues:['a','b','c'],progression:{level:4},
    techniqueMastery:{'Still Breath':3},stats:{hp:100,energy:8,qi:20,reputation:0},relationships:[{name:'Guard Jae',trust:5}],npcKnowledge:{}};
  const command='Teach Jae steady breathing',s=structuredClone(base);
  assert.match(lanternLessonPanel(world,s).summary,/already at its cap/);
  const old=structuredClone(s),r=resolveLanternLesson(world,s,interpret(command));
  assert.ok(r.resolved);assert.match(r.narration,/trust unchanged/);assert.equal(s.relationships[0].trust,5);assert.equal(s.stats.energy,old.stats.energy-2);
  assert.equal(s.lanternLessonReward.trustGained,0);assert.match(lanternLessonPanel(world,s).summary,/did not increase/);
  assert.match(resolveLanternLesson(world,s,interpret(command)).narration,/did not increase/);
  const previously=structuredClone(s);delete previously.lanternLessonReward;
  assert.match(lanternLessonPanel(world,previously).summary,/increased by 1/);
  const pending=structuredClone(base);pending.conversation={person:'Examiner Lin',offer:'prism'};
  const before=structuredClone(pending);
  const denied=resolveLanternLesson(world,pending,interpret(command));
  assert.equal(denied.resolved,false);assert.match(denied.narration,/pending examination/);assert.deepEqual(pending,before);
  assert.ok(!lanternLessonPanel(world,pending).options.includes(command));
  const question=resolveLanternLesson(world,pending,interpret('Ask Jae about the lantern drill'));
  assert.match(question.narration,/pending examination/);assert.deepEqual(pending,before);
});

test('Lantern lesson migration rejects an old mistaken follow-up unless an actual lantern anchor precedes it',async()=>{
  const {resolveLanternLesson}=await import('../lib/lantern-lesson.js');
  const {interpret}=await import('../lib/intent.js');
  const world={id:'h',setting:'Azure Sect — Testing Plaza'};
  const state={rootPath:'wood',location:world.setting,clues:['a','b','c'],progression:{level:4},
    techniqueMastery:{'Still Breath':3},stats:{hp:100,energy:8,qi:20,reputation:0},relationships:[{name:'Guard Jae',trust:2}],npcKnowledge:{},
    conversation:{person:'Guard Jae',lanternTopic:'lesson'},lanternLesson:'teach'};
  const pair=(player,gm)=>[{who:'player',text:player},{who:'gm',text:gm}];
  const oldAsk=pair('Ask Jae about the lantern drill','Jae exhales slowly. “I use the breathing you taught me before my watch. I don’t have to wait for another examiner to tell me I’m doing it right.”');
  const oldWhy=pair('Why?','“I use the same count at each gate,” Jae says. “It gives me something to do besides listening for trouble.”');
  const roster=pair('Ask Jae to check the watch roster','Jae taps the corner of the duty sheet he copied for you. “You have my original posting. Find something we can put next to it.”');
  const before=structuredClone(state);
  assert.equal(resolveLanternLesson(world,state,interpret('Why?'),[...roster,...oldWhy]),undefined);
  assert.match(resolveLanternLesson(world,state,interpret('Why?'),[...oldAsk,...oldWhy]).narration,/same count at each gate/);
  assert.equal(resolveLanternLesson(world,state,interpret('Why?'),[...oldAsk,...roster,...oldWhy]),undefined);
  assert.deepEqual(state,before);
});

test('Root wording matrix: spelling, whitespace, punctuation and autocorrect preserve facts and turn counts',async()=>{
  const prefixes=['What is my','WHATS MY','Waht is my','Whta is my','What are my','What’s my'];
  const spirits=['spirit','sprit','spirt','spirti','spiriit','sprite','sprirt','spiritual'];
  const roots=['root','roots','toot','rott','rooto','rooot','rot'];
  const spaces=[' ','  ','\u00a0','\t','\u3000'];
  const punctuation=['','?','？','!'];
  let count=0;
  for(const [world,affinity] of [['h','not confirmed'],['h-fire','Fire'],['h-dual','Fire and Water'],['h-wood','Wood'],['h-earth','Earth'],['h-metal','Metal']]){
    const campaign=key();let d=(await open(campaign,world)).data;
    for(let i=0;i<35;i++){
      const words=prefixes[(i+count)%prefixes.length].split(' ').concat(spirits[(i*3+count)%spirits.length],roots[(i*5+count)%roots.length]);
      const line=' '+words.join(spaces[(i+count)%spaces.length])+punctuation[(i*3+count)%punctuation.length]+' ';
      const before=structuredClone(d.state);
      const r=await story(campaign,d.revision,line,{world});assert.equal(r.status,200,line);d=r.data;
      assert.equal(d.resolved,false,line);assert.deepEqual(d.state,before,line);
      assert.match(d.narration,new RegExp(affinity,'i'),line+' → '+d.narration);
      assert.match(d.narration,/Spirit root:/i,line+' → '+d.narration);
      if(world==='h')assert.doesNotMatch(d.narration,/Void · Ancient Grade|Hollow Star root/);
    }
    count++;
  }
});

test('Whitespace-tolerant command boundaries preserve exact personal text and defer separate actions',async()=>{
  const {interpret}=await import('../lib/intent.js');
  for(const space of ['  ','\t','\u00a0','\u3000']){
    const compound='Tell Lin "my goal is to breathe and'+space+'then listen" and'+space+'then Cultivate';
    const parsed=interpret(compound);
    assert.equal(parsed.raw,'Tell Lin "my goal is to breathe and'+space+'then listen"');
    assert.equal(parsed.deferred,true);
    const campaign=key();let d=(await open(campaign,'h-fire')).data;const before=structuredClone(d.state);
    const send=async line=>{const r=await story(campaign,d.revision,line,{world:'h-fire'});assert.equal(r.status,200,line);return d=r.data;};
    await send(compound);assert.equal(d.state.turn,before.turn);assert.deepEqual(d.state.stats,before.stats);
    assert.equal(d.state.characterMemory.facts['actor:Examiner Lin'].goal,'breathe and then listen');
    await send('Cultivate and'+space+'then Rest');assert.equal(d.state.turn,before.turn+1);assert.match(d.narration,/Send the next action separately/);
    await send('Go'+space+'to'+space+'Sect Archive');assert.equal(d.state.location,'Sect Archive');
    assert.equal(d.state.turn,before.turn+2);
  }
});

test('every preset companion understands natural indirect next-step questions, grounded feelings and follows the real lead',async()=>{
  const {byPreset}=await import('../lib/custom.js');
  for(const [world,w] of Object.entries(byPreset)){
    const identity={world,key:key()};
    let d=(await post('/api/campaign',identity)).data;
    const send=async(message)=>{const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});assert.equal(r.status,200,world+': '+message);return d=r.data;};
    const ally=w.npcs.ally.name;
    const invariant=()=>({turn:d.state.turn,stats:d.state.stats,clues:d.state.clues,inventory:d.state.inventory,ending:d.state.ending});
    const ask=async(line,pattern)=>{const old=structuredClone(invariant());await send(line);if(pattern)assert.match(d.narration,pattern,world+': '+line);assert.equal(d.resolved,false,line);assert.deepEqual(invariant(),old,line);};
    const prompt=w.clues.x1.prompt;
    await send('Tell '+ally+' my goal is to help my family');
    for(const line of ['Ask '+ally+' what I should do next','Ask my companion where we should go next','Ask '+ally+' how we should proceed']){
      await ask(line,/Try this|start with the witness/);assert.ok(d.narration.includes(prompt),world+': '+d.narration);
    }
    await send('Show my stats');d=(await post('/api/campaign',{...identity,resumeOnly:true})).data;
    await ask('Why?',/establish that part of the story/);assert.ok(d.narration.includes(prompt),d.narration);
    await ask('Ask '+ally+' how they are feeling');
    const scene=w.companionScene;assert.ok(scene?.lines?.[0],world+' missing scene');assert.ok(d.narration.includes(scene.lines[0]),world+': '+d.narration);
    await ask('I offer my companion a reassuring smile and ask how they are feeling');assert.ok(d.narration.includes(scene.lines[0]),world);
    await send(prompt);
    const clue=w.clues.x2;const next=d.state.location===clue.at?clue.prompt:w.locations[clue.at].name;
    await ask('Ask '+ally+' what we should do now');assert.ok(d.narration.includes(next),world+': '+d.narration);
    await ask('Ask '+ally+' how they are feeling');assert.ok(d.narration.includes(scene.lines[1]),world);
  }
});

test('Iron Gate companion Dex and Rookie Dex keep their separate identities through reload',async()=>{
  const {byPreset}=await import('../lib/custom.js'),w=byPreset.p6,world='p6',campaign=key();let d=(await open(campaign,world)).data;
  const send=async line=>{const r=await story(campaign,d.revision,line,{world});assert.equal(r.status,200,line);return d=r.data;};
  await send('Tell Dex my goal is to protect my family');assert.match(d.narration,/remember your goal: protect my family/);
  for(let i=0;i<8&&d.state.clues.length<2;i++)await send(d.director.options[0]);
  if(d.state.location!==w.clues.x3.at)await send('Go to '+w.locations[w.clues.x3.at].name);
  await send('Tell Rookie Dex my goal is to clear my record');assert.match(d.narration,/remember your goal: clear my record/);
  d=(await open(campaign,world)).data;await send('Ask Dex what my goal is');assert.match(d.narration,/protect my family/);assert.doesNotMatch(d.narration,/clear my record/);
  await send('Ask Rookie Dex what my goal is');assert.match(d.narration,/clear my record/);assert.doesNotMatch(d.narration,/protect my family/);
  await send('Ask Dex what I should do next');assert.ok(d.narration.includes(w.clues.x3.prompt),d.narration);
  assert.equal(d.state.characterMemory.facts['actor:Dex'].goal,'protect my family');
  assert.equal(d.state.characterMemory.facts['actor:Rookie Dex'].goal,'clear my record');
});

test('generated genres answer indirect companion advice without granting or revealing new evidence',async()=>{
  const {buildCustomWorld,CUSTOM_GENRES}=await import('../lib/custom.js');
  for(const genre of CUSTOM_GENRES){
    const custom={genre,setting:'Copper Gate '+genre,hero:'Arin',companion:'Tess',goal:'help my sister'},w=buildCustomWorld(custom),identity={world:w.id,custom,key:key()};
    let d=(await post('/api/campaign',identity)).data;
    for(const line of ['Ask Tess what I should do next','Ask my companion where we should go next','Ask Tess how we should continue','Show my stats','Why?']){
      const old=structuredClone(d.state),r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message:line});assert.equal(r.status,200);d=r.data;
      if(line!=='Show my stats')assert.ok(d.narration.includes(w.clues.x1.prompt),genre+': '+d.narration);
      assert.deepEqual(d.state.stats,old.stats);assert.deepEqual(d.state.clues,old.clues);assert.equal(d.state.turn,old.turn);assert.equal(d.state.ending,undefined);
    }
  }
});


// First-time players should never need to tap the same generic root action
// twice to discover what the examiner just put in front of them.
test('root examination shows a distinct next action after every clue across all six paths',async()=>{
  for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal']){
    const campaign=key();let d=(await open(campaign,world)).data;
    const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200);return d=r.data;};
    assert.equal(d.director.options[0],'Investigate my spirit roots');
    const first=await send(d.director.options[0]);
    assert.equal(first.state.clues.length,1);
    assert.equal(first.director.options[0],'Inspect the prism');
    assert.ok(!first.director.options.includes('Investigate my spirit roots'));
    d=(await open(campaign,world)).data;
    assert.equal(d.director.options[0],'Inspect the prism');
    const second=await send(d.director.options[0]);
    assert.equal(second.state.clues.length,2);
    assert.notEqual(second.narration,first.narration);
    assert.equal(second.director.options[0],'Go to Sect Archive');
    const oldTurn=d.state.turn;
    await send('Inspect the prism');
    assert.equal(d.state.turn,oldTurn);
    assert.match(d.narration,/already examined|already tested/i);
    await send('Go to Sect Archive');
    assert.equal(d.director.options[0],'Read folio seven');
    await send(d.director.options[0]);assert.equal(d.state.clues.length,3);
  }
});
