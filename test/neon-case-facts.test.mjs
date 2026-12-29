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



test('Neon basic case questions use public facts and only recorded evidence, without acting',async()=>{
 for(const ending of ['Hand the evidence to Officer Pike','Confront Dr. Quill with the recorder']){
  const world='n',campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
  const ask=async(message,expected,not)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,expected,message);if(not)assert.doesNotMatch(d.narration,not,message);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,message)};
  for(const line of ['Who died?','What is the victim’s name?','Who was murdered?','Ask Officer Pike who died'])await ask(line,/Ivo Senn/);
  await ask('What happened here?',/Ivo Senn.*sealed penthouse/s,/forty.minute|duct|22:10|fingerprints/);
  await ask('How did they die?',/no medical cause of death/,/recording|Quill|fingerprints/);
  await ask('Who killed them?',/do not yet have enough evidence/,/Quill/);
  await send('Ask Officer Pike what happened');await send('Inspect the camera footage');
  await ask('What happened here?',/forty-minute discrepancy/,/fresh scratches|22:10|fingerprints/i);
  await send('Keep the camera discrepancy private');
  await ask('Ask Pike what happened here',/findings you keep/,/forty|discrepancy/);
  d=(await open(campaign,world)).data;
  await ask('Who killed them?',/Examine the ceiling duct/,/Quill/);
  await send('Examine the ceiling duct');await ask('What happened here?',/left through the ceiling duct/,/22:10|fingerprints/);
  await send('Go to Tower Lobby');await ask('Ask Pike who died?',/at Crime Scene 14/);
  await ask('Ask Quill who died?',/Ivo Senn/);
  await send('Check the elevator access logs');
  await ask('Who is the killer?',/badge is not a person/,/fingerprints/);
  await ask('What happened here?',/22:10/,/fingerprints/);
  await send('Go to Service Roof');await send('Search the service roof');
  await ask('Who killed them?',/fingerprints.*Quill/s);
  await ask('What happened here?',/recovered.*fingerprints/s);
  await send(ending.startsWith('Hand')?'Go to Crime Scene 14':'Go to Tower Lobby');
  await send(ending);assert.ok(d.state.ending);
  await ask('What happened here?',/Case ending:/);
  await ask('How did they die?',/no medical cause of death/,/recording|Quill|fingerprints/);
 }
});
