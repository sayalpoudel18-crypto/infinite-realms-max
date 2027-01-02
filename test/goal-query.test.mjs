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


test('plain goal questions report current objectives without spending turns',async()=>{
  for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal']){
    const identity={world,key:key()};let d=(await post('/api/campaign',identity)).data;
    for(const message of ['What is my goal?','What’s my objective?','What is my current mission?']){
      const before=structuredClone(d.state),r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});
      assert.equal(r.status,200);d=r.data;
      assert.match(d.narration,/Current objective/);
      assert.ok(d.narration.includes(before.quests.find(q=>q.status==='active').description));
      assert.deepEqual(d.state,before);
    }
    const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message:'Investigate my spirit roots'});d=r.data;
    const before=structuredClone(d.state),q=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message:'What is my goal?'});
    assert.deepEqual(q.data.state,before);
    assert.ok(q.data.narration.includes(before.quests.find(x=>x.status==='active').description));
  }
});
