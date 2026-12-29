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
import {customShareFragment,readCustomShare,sanitizeCustom,CUSTOM_SUPPLIES} from '../public/custom-setup.js';
import {startAdventure} from '../lib/adventure.js';
import {createBackup,readBackup} from '../public/save-transfer.js';
const setup={genre:'Slice of Life',setting:'Copper Market',hero:'Ren',companion:'Iris',goal:'Keep the shop open',title:'Bare Pantry',opening:'I arrive with almost nothing.'};
const stats=s=>Object.fromEntries(['hp','hpMax','energy','energyMax','gold'].map(k=>[k,s[k]]));
test('Starting resource profiles are real, canonically separate, and preserve old world identities, clues and endings',async()=>{
 for(const genre of CUSTOM_GENRES){
  const custom={...setup,genre},legacy=buildCustomWorld(custom),ordinary=buildCustomWorld({...custom,supplies:'standard'});
  assert.equal(legacy.id,ordinary.id);assert.deepEqual(legacy,ordinary);
  const ids=new Set([legacy.id]);
  for(const supplies of ['scarce','prepared']){
   const w=buildCustomWorld({...custom,supplies});
   assert.ok(!ids.has(w.id));ids.add(w.id);
   assert.deepEqual(stats(startAdventure(w).state.stats),stats(CUSTOM_SUPPLIES[supplies]));
   for(const field of ['rules','truth','locations','npcs','clues','finale','startInventory'])assert.deepEqual(w[field],legacy[field],genre+' '+field);
   assert.equal(buildCustomWorld(readCustomShare(customShareFragment({...custom,supplies,notes:'SECRET'}))).id,w.id);
  }
 }
 assert.throws(()=>sanitizeCustom({...setup,supplies:'unlimited'}),/valid starting resource/);
 assert.throws(()=>sanitizeCustom({...setup,supplies:100}),/must be text/);
 const custom={...setup,supplies:'scarce'},source={world:buildCustomWorld(custom).id,key:key(),custom};
 assert.deepEqual(await readBackup(await createBackup(source,'local test passphrase'),'local test passphrase'),source);
});
test('Scarce supplies limit rest and gold; signature tasting blocks while budget works; both routes still playable',async()=>{
 for(const supplies of ['scarce','prepared','standard']){
  const custom={...setup,supplies},w=buildCustomWorld(custom),campaign=key();
  const load=async()=>(await post('/api/campaign',{world:w.id,key:campaign,custom})).data;
  let d=await load();
  const send=async message=>{const r=await story(campaign,d.revision,message,{world:w.id,custom});assert.equal(r.status,200,message);return d=r.data};
  assert.deepEqual(stats(d.state.stats),stats(CUSTOM_SUPPLIES[supplies]));
  const before=structuredClone(d.state);
  await send('Review my starting resources');assert.match(d.narration,new RegExp(CUSTOM_SUPPLIES[supplies].label));assert.deepEqual(d.state,before);
  if(supplies==='scarce'){
   await send('Rest');assert.equal(d.state.stats.hp,68);assert.equal(d.state.stats.energy,54);
   await send('Rest');assert.equal(d.state.stats.hp,76);assert.equal(d.state.stats.energy,60);
   await send('Rest');assert.equal(d.state.stats.hp,80);assert.equal(d.state.stats.energy,60);
   const exact=structuredClone(d.state);await send('Rest');assert.deepEqual(d.state,exact);assert.match(d.narration,/already full/);
   d=await load();assert.deepEqual(d.state,exact);
  }else {await send('Rest');assert.deepEqual(d.state,before);}
  for(let i=0;i<9&&d.state.clues.length<4;i++)await send(d.director.options[0]);
  assert.equal(d.state.clues.length,4);
  await send('Go to Shop Kitchen');
  const prior=structuredClone(d.state);
  if(supplies==='scarce'){
   assert.ok(!d.director.options.includes('Practice the signature dish'));
   await send('Practice the signature dish');assert.match(d.narration,/need 6 in-game gold/);assert.deepEqual(d.state,prior);
   await send('Cook a budget tasting dish');assert.equal(d.state.stats.gold,2);assert.equal(d.state.stats.energy,prior.stats.energy-2);
  }else{
   await send('Practice the signature dish');assert.equal(d.state.stats.gold,prior.stats.gold-6);assert.equal(d.state.stats.energy,prior.stats.energy-4);
  }
  d=await load();assert.equal(d.state.stats.hpMax,CUSTOM_SUPPLIES[supplies].hpMax);assert.equal(d.state.stats.energyMax,CUSTOM_SUPPLIES[supplies].energyMax);
  await send('Recap the story');if(supplies!=='standard')assert.match(d.narration,/Starting resource rule/);
  // Reaching the ending remains possible without purchasing better supplies.
  for(let i=0;i<8&&!d.state.ending;i++)await send(d.director.options[0]);
  assert.ok(d.state.ending,supplies);
 }
});
