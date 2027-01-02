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



test('Aurora explains the blackout, Kai, passenger uncertainty, evidence and rescue options without advancing',async()=>{
 for(const ending of ['Call the station tug for a private rescue','Send the full report to independent rescue']){
  const world='p12',campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
  const ask=async(message,expected,not)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,expected,message);if(not)assert.doesNotMatch(d.narration,not,message);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,message)};
  await ask('What happened here?',/lights are returning.*eleven minutes/s,/Hale cut|Mara responded|damaged air pump/);
  await ask('Is anyone alive?',/do not yet know who is alive/,/Mara responded/);
  await ask('Ask Kai what happened',/Kai says.*blackout/s);
  const earlier=d.narration;
  d=(await open(campaign,world)).data;
  await ask('Ask him why',/I stayed because I cannot ignore that sound/);
  await ask('Ask Kai why he stayed',/I stayed because I cannot ignore that sound/);
  assert.notEqual(d.narration,earlier);
  await ask('Who can I trust?',/position does not prove guilt/);
  await ask('Can I save the passengers?',/not established who is behind the hatch/);
  await send(d.director.options[0]);await ask('What do the logs mean?',/gap was cut using a senior code.*independent power meter/s);
  await ask('Is anyone alive?',/log gap makes the empty-shuttle entry suspect/,/Mara responded|damaged air pump/);
  d=(await open(campaign,world)).data;
  while(d.state.clues.length<2)await send(d.director.options[0]);
  await ask('What does the meter mean?',/shuttle was warming up.*Pryce signed/s);
  await ask('Is anyone alive?',/not the identity or condition/);
  while(d.state.clues.length<3)await send(d.director.options[0]);
  await ask('Who can I trust?',/Pryce says Hale.*testimony/s,/damaged air pump/);
  await ask('Is anyone alive?',/nobody has verified who/);
  while(d.state.clues.length<4)await send(d.director.options[0]);
  await ask('Is anyone alive?',/Mara responded.*not been rescued/s);
  await ask('Can I save the passengers without exposing their names?',/private rescue.*full passenger list.*Nobody has been rescued/s);
  await ask('What does the docking report mean?',/Hale cut power.*air pump/s);
  await send(ending);assert.ok(d.state.ending);
  d=(await open(campaign,world)).data;
  await ask('Is anyone alive?',ending.startsWith('Call')?/blanket numbers.*Hale still runs/s:/names are in the report.*Hale lost access/s);
 }
});
test('Aurora legacy saves keep original clues when asked for a recap',async()=>{
 const {buildCustomWorld,byPreset}=await import('../lib/custom.js');
 const {startAdventure,resolveAdventure}=await import('../lib/adventure.js');
 const {interpret}=await import('../lib/intent.js');
 const legacy={...buildCustomWorld({genre:'Sci-Fi',setting:'Station Aurora',hero:'Juno',companion:'Kai',goal:'find out why the station went dark'},{preset:true}),id:'p12'};
 const session=startAdventure(legacy);session.state.clues=[legacy.clues.x1.text];const before=structuredClone(session.state);
 const reply=resolveAdventure(byPreset.p12,session,interpret('What happened here?'));
 assert.match(reply.narration,/original save records/);assert.ok(reply.narration.includes(legacy.clues.x1.text));assert.doesNotMatch(reply.narration,/Mara responded|damaged air pump/);assert.deepEqual(session.state,before);
});

test('Aurora optional private speaker line is earned, exact once and remembered in either ending',async()=>{
 for(const ending of ['Call the station tug for a private rescue','Send the full report to independent rescue']){
  const world='p12',campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
  const before=structuredClone(d.state);await send('Keep the speaker open');assert.deepEqual(d.state,before);
  for(let i=0;i<20&&d.state.clues.length<4;i++)await send(d.director.options[0]);
  assert.equal(d.state.clues.length,4);assert.ok(d.director.options.includes('Keep the speaker open'));
  const turn=d.state.turn;await send('Keep the speaker open');assert.equal(d.state.turn,turn+1);
  assert.match(d.narration,/No names were broadcast/);assert.equal(d.state.ending,undefined);
  d=(await open(campaign,world)).data;assert.equal(d.state.auroraSpeaker.open,true);
  const saved=structuredClone(d.state);await send('Keep the speaker open');assert.deepEqual(d.state,saved);
  await send(ending);assert.ok(d.state.ending);assert.match(d.narration,/Kai keeps the (?:private )?line open/);
  const done=structuredClone(d.state);await send('Keep the speaker open');assert.deepEqual(d.state,done);
 }
});
