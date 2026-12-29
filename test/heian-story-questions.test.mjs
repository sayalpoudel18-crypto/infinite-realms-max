import {after, before, test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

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



test('Heian Court explains the accusation, stakes, trust and witness privacy from earned evidence',async()=>{
 for(const ending of ['Read the register in open court','File a sealed petition']){
  const world='p9',campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
  const ask=async(message,expected,not)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,expected,message);if(not)assert.doesNotMatch(d.narration,not,message);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,message)};
  await ask('What happened here?',/notice says flood-relief sacks.*did not hold it/s,/wet storehouse|Haku|own household/);
  await ask('Why am I here?',/notice says flood-relief sacks/);
  await ask('Ask Sen why I was accused',/Sen says.*storehouse key/s);
  await ask('Who is in danger?',/Flood-struck households/,/Haku/);
  await ask('Who can I trust?',/Sen gave you the petition.*alone does not prove/s);
  await ask('Can I save the witness without exposing them?',/not yet heard a witness/);
  await ask('Can I clear my name?',/not cleared your name yet/);
  await send(d.director.options[0]);await ask('What happened here?',/seal impression contradicts/,/inked sleeve|Haku|household/);
  d=(await open(campaign,world)).data;
  while(d.state.clues.length<2)await send(d.director.options[0]);
  await ask('What happened here?',/inked sleeve/,/Haku saw|own household/);
  while(d.state.clues.length<3)await send(d.director.options[0]);
  await ask('Can I save the witness without exposing them?',/Haku will sign a sealed statement.*need the original register/s,/tomorrow/);
  await ask('Who can I trust?',/Haku witnessed Raiden take the key.*not a verdict/s);
  await ask('Ask Haku can I protect the witness?',/I will sign a sealed statement/);
  while(d.state.clues.length<4)await send(d.director.options[0]);
  await ask('Can I save the witness without exposing them?',/File a sealed petition.*tomorrow.*requires Haku/s);
  await ask('Can I clear my name?',/not presented it.*not cleared until you choose/s);
  await ask('Ask Haku can I protect the witness?',/Garden Pavilion/);
  await send(ending);assert.ok(d.state.ending);
  d=(await open(campaign,world)).data;
  await ask('Was my name cleared?',ending.startsWith('Read')?/cleared in open court.*name was read aloud/s:/came off the notice.*name stayed out/s);
 }
});
test('legacy Heian records are not silently rewritten',async()=>{
 const {buildCustomWorld,byPreset}=await import('../lib/custom.js');
 const {startAdventure,resolveAdventure}=await import('../lib/adventure.js');
 const {interpret}=await import('../lib/intent.js');
 const legacy={...buildCustomWorld({genre:'Historical',setting:'the Heian Court',hero:'Akio',companion:'Sen',goal:'clear my name at court'},{preset:true}),id:'p9'};
 const session=startAdventure(legacy);session.state.clues=[legacy.clues.x1.text];const before=structuredClone(session.state);
 const result=resolveAdventure(byPreset.p9,session,interpret('What happened here?'));
 assert.match(result.narration,/original save records/);assert.ok(result.narration.includes(legacy.clues.x1.text));assert.doesNotMatch(result.narration,/flood-relief|Haku saw/);assert.deepEqual(session.state,before);
});
