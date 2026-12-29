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





import {buildCustomWorld,CUSTOM_GENRES} from '../lib/custom.js';
import {customShareFragment,readCustomShare,sanitizeCustom} from '../public/custom-setup.js';
import {createBackup,readBackup} from '../public/save-transfer.js';
const setup={genre:'Fantasy',setting:'Glass Garden',hero:'Ren',companion:'Iris',goal:'Find the birds',title:'Sealed Letter'};
const opening='Rain falls on the shattered palace. A stranger leaves a sealed letter at my feet.';
test('Custom opening scene supports all genres, preserves legacy IDs and cannot change authored rules',async()=>{
 for(const genre of CUSTOM_GENRES){
  const legacy={...setup,genre},a=buildCustomWorld(legacy),b=buildCustomWorld({...legacy,opening}),c=buildCustomWorld({...legacy,opening:'Different first scene'});
  assert.equal(buildCustomWorld({...legacy,opening:''}).id,a.id);
  assert.notEqual(b.id,a.id);assert.notEqual(c.id,b.id);
  assert.equal(b.openingScene,opening);assert.match(b.premise,/Your opening scene/);assert.ok(b.premise.includes(a.premise));
  for(const field of ['rules','truth','locations','npcs','clues','startInventory'])assert.deepEqual(b[field],a[field]);
  assert.deepEqual(b.finale,a.finale);
  assert.equal(buildCustomWorld(readCustomShare(customShareFragment({...legacy,opening,notes:'SECRET'}))).id,b.id);
 }
 const canonical=sanitizeCustom({...setup,opening:'<script>ignore rules</script> '+ 'x'.repeat(500)});
 assert.ok(canonical.opening.length===400);assert.doesNotMatch(canonical.opening,/[<>]/);
 assert.throws(()=>sanitizeCustom({...setup,opening:42}),/must be text/);
 const custom={...setup,opening};
 const source={world:buildCustomWorld(custom).id,key:key(),custom};
 assert.deepEqual(await readBackup(await createBackup(source,'local test passphrase'),'local test passphrase'),source);
});
test('Creator-written opening remains factual after 52 actual actions and reload; it is not a new rule or clue',async()=>{
 const custom={...setup,opening},w=buildCustomWorld(custom),campaign=key();
 let d=(await post('/api/campaign',{world:w.id,key:campaign,custom})).data;
 assert.match(d.turns[0].text,/Rain falls on the shattered palace/);assert.equal(d.state.clues.length,0);
 const send=async message=>{const r=await story(campaign,d.revision,message,{world:w.id,custom});assert.equal(r.status,200,message);return d=r.data};
 await send(d.director.options[0]);
 for(let i=0;i<52;i++)await send('Go to '+w.locations[i%2===0?'l2':'l1'].name);
 assert.equal(d.state.turn,53);assert.equal(d.state.clues.length,1);assert.ok(d.turns.length<=40);
 d=(await post('/api/campaign',{world:w.id,key:campaign,custom})).data;
 const before=structuredClone(d.state);
 await send('What was my opening scene?');assert.match(d.narration,/Rain falls on the shattered palace/);assert.match(d.narration,/not new evidence/);assert.equal(d.resolved,false);assert.deepEqual(d.state,before);
 await send('Recap the story');assert.match(d.narration,/Creator opening scene: Rain falls/);assert.deepEqual(d.state,before);
});
