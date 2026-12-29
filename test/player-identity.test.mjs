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



const roles={
 h:/outer sect disciple/i,t:/tower recruit/i,n:/detective/i,v:/noble house/i,a:/survivor/i,s:/survey ship horizon/i,
 'h-fire':/outer sect disciple/i,'h-dual':/outer sect disciple/i,'h-wood':/outer sect disciple/i,'h-earth':/outer sect disciple/i,'h-metal':/outer sect disciple/i,
 p1:/Aoi.*student/s,p2:/Hana.*dancer/s,p3:/Elara.*Rosethorn/s,p4:/Ren.*summoned/s,p5:/Jin.*climber/s,p6:/Kael.*hunter/s,p7:/Yuki.*noodle shop/s,p8:/Mei.*orchard/s,p9:/Akio.*courtier/s,p10:/Kuro.*summoner/s,p11:/Sera.*Emberfall/s,p12:/Juno.*Station Aurora/s,p13:/Rin.*brother/s,p14:/Ellis.*Blackwood Manor/s,
};
test('ordinary identity questions answer the actual character in every entry and respect save boundaries',async()=>{
 for(const [world,role] of Object.entries(roles)){
  const campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
  const snapshot=structuredClone(d.state);
  for(const line of ['Who am I?','What is my role?',"What's my role?",'What character am I playing?','Narrator, who am I?']){
   await send(line);assert.match(d.narration,role,world+' '+line);assert.equal(d.resolved,false);assert.deepEqual(d.state,snapshot);
  }
  if(world==='h')assert.doesNotMatch(d.narration,/Hollow Star root|Dark-silver|Ren plans/);
  if(world==='v')assert.doesNotMatch(d.narration,/forged|Voss|chancellery trust/);
  if(world==='s')assert.doesNotMatch(d.narration,/attractor|future self/);
 }
});
test('identity does not borrow a private NPC name or overwrite a creator character',async()=>{
 const spec={genre:'Fantasy',setting:'Moonmere',hero:'Talar',companion:'Mira',goal:'build a library'};
 const c=await post('/api/adventures',spec);assert.equal(c.status,200);const world=c.data.id,campaign=key(),identity={world,key:campaign,custom:spec};let d=(await post('/api/campaign',identity)).data;
 const send=async message=>{const r=await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message});assert.equal(r.status,200,message);return d=r.data};
 await send('Tell Mira my name is PrivateAlias');
 await send('Who am I?');assert.match(d.narration,/Talar.*Moonmere/s);assert.doesNotMatch(d.narration,/PrivateAlias/);
 await send('Narrator, remember my name is Sora');const before=structuredClone(d.state);
 d=(await post('/api/campaign',identity)).data;await send('Who am I?');assert.match(d.narration,/Talar.*Sora/s);assert.deepEqual(d.state,before);
 await send('Ask Mira what my name is');assert.match(d.narration,/PrivateAlias/);assert.doesNotMatch(d.narration,/Sora/);
 await send('Narrator, forget my name');await send('Who am I?');assert.match(d.narration,/Talar/);assert.doesNotMatch(d.narration,/Sora|PrivateAlias/);
});

test('all ten creator genre templates report the selected character and never make a choice',async()=>{
 for(const genre of ['Fantasy','Sci-Fi','Mystery','Horror','Romance','Isekai','Action','Slice of Life','Historical','Supernatural']){
  const custom={genre,setting:'Aster Vale',hero:'Naia',companion:'Tess',goal:'find a quiet home'};
  const created=await post('/api/adventures',custom);assert.equal(created.status,200,genre);
  const identity={world:created.data.id,key:key(),custom};
  let d=(await post('/api/campaign',identity)).data;const before=structuredClone(d.state);
  d=(await post('/api/story',{...identity,revision:d.revision,requestId:requestId(),message:'Who am I?'})).data;
  assert.match(d.narration,/Naia.*Aster Vale/s,genre);assert.match(d.narration,/find a quiet home/);assert.deepEqual(d.state,before);
 }
});
