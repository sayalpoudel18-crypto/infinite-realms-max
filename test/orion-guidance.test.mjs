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



test('Orion stage-by-stage advice follows evidence and location, never takes the next action',async()=>{
 for(const ending of ['Change course away from Orion','Destroy the Orion beacon']){
  const world='s',campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
  const ask=async(message,expected,not)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,expected,message);if(not)assert.doesNotMatch(d.narration,not);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,message)};
  await send('Ask the navigator what happened');await send('Why?');
  for(const q of ['What should we do?','Ask Eun what we should do next','What now?','What’s our next step?'])await ask(q,/Analyze the signal/i,/attractor|future self|voiceprint matches/i);
  await ask('Ask her what we should do now',/Analyze the signal/i);
  await ask('Why?',/recorded date can be wrong/);
  await ask('Ask him what we should do now',/Who do you mean/);
  await ask('Ask HORIZON what should we do?',/signal lab/i);
  await send('Analyze the signal');await ask('What should I do now?',/Go to the signal lab/);
  await send('Go to Signal Lab');await ask('Ask HORIZON what should we do?',/Run a voiceprint analysis here/i,/aged by decades|loop/);
  d=(await open(campaign,world)).data;await ask('What next?',/voiceprint analysis here/);
  await ask('Ask it what we should do next',/voiceprint analysis here/);
  await send('Run a voiceprint analysis in the lab');await ask('What should we do next?',/Return to the bridge and check the navigation chart/);
  await send('Go to bridge');await ask('Ask Eun what do you recommend?',/Check the navigation chart here/i);
  await send('Check the navigation chart');await ask('What should we do?',/Go to the cargo hold and examine/i,/attractor|same loop/);
  await send('Go to Cargo Hold');await ask('What is our next move?',/Examine the survey beacons here/);
  await send('Examine the survey beacons in the cargo hold');await ask('What should we do?',/Turn away from Orion.*Silence the beacon/s);
  if(ending.startsWith('Change'))await send('Go to bridge');
  await ask('What should we do now?',/Neither choice has been made/);
  await send(ending);assert.ok(d.state.ending);
 }
});
