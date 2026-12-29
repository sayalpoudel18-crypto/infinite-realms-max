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


test('Neon first-player follow-up explains the discovered camera clue instead of reverting to the opening',async()=>{
  {
    const world='n',campaign=key();let d=(await open(campaign,world)).data;
    d=(await story(campaign,d.revision,'Inspect the camera footage',{world})).data;
    const before=d.state;
    d=(await story(campaign,d.revision,'Ask Pike what this means',{world})).data;
    assert.match(d.narration,/recording.*empty doorway/s);
    assert.equal(d.state.conversation.person,'Officer Pike');
    const {conversation,...rest}=d.state;assert.deepEqual(rest,before);
  }
  for(const decision of [null,'Keep the camera discrepancy private','Sign the camera discrepancy report']){
    const world='n',campaign=key();let d=(await open(campaign,world)).data;
    const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
    await send('Ask Officer Pike what happened');
    await send('Inspect the camera footage');
    const base=structuredClone(d.state);
    await send('Ask him what this means');
    assert.match(d.narration,/recording.*empty doorway/s);
    assert.deepEqual(d.state,base);
    d=(await open(campaign,world)).data;
    await send('What does this mean?');
    assert.match(d.narration,/recording/);
    assert.deepEqual(d.state,base);
    await send('Ask Pike about the cameras');
    assert.match(d.narration,/recording/);
    assert.doesNotMatch(d.narration,/screen says ‘LIVE,’/);
    assert.deepEqual(d.state,base);
    if(decision)await send(decision);
    const before=structuredClone(d.state);
    await send('Ask Pike about the cameras');
    assert.match(d.narration,/recording/);
    assert.deepEqual(d.state,before);
    if(decision==='Keep the camera discrepancy private')assert.match(d.narration,/not shown|private/);
    await send('Examine the ceiling duct');
    const duct=structuredClone(d.state);
    await send('Ask him what this means');
    assert.match(d.narration,/duct.*exit/s);
    assert.deepEqual(d.state,duct);
    await send('Go to Tower Lobby');
    const away=structuredClone(d.state);
    await send('Ask him what this means');
    assert.match(d.narration,/Which part|Name the person/);
    assert.deepEqual(d.state,away);
  }
});
