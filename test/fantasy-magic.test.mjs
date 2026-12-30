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


import {buildCustomWorld} from '../lib/custom.js';
import {startAdventure} from '../lib/adventure.js';
import {reviewFantasyMagic,fantasyMagicChoices,fantasyMagicEnding} from '../lib/fantasy-magic.js';
import {interpret} from '../lib/intent.js';
const custom={genre:'Fantasy',setting:'Vael',hero:'Iris',companion:'Ren',goal:'Learn the art of magic',title:'Lanterns of Vael'};
const world=buildCustomWorld(custom);
const stub=()=>{const {state}=startAdventure(world);state.clues=['market crest'];state.location='l2';state.turn=2;return state};
const tryMagic=(state,cmd,roll=()=>{throw Error('Unexpected dice roll')})=>reviewFantasyMagic(world,state,interpret(cmd),narration=>{state.turn++;return {narration,resolved:true}},undefined,roll);
test('Lantern Spark has actual bounded miss, retry, skill reward and lantern transformation',()=>{
 const s=stub();
 const original=structuredClone(s);
 assert.match(tryMagic(s,'Can I practice Lantern Spark?').narration,/60%/);assert.deepEqual(s,original);
 assert.match(tryMagic(s,'Practice Lantern Spark',()=>1).narration,/Practice failed/);
 assert.equal(s.stats.energy,97);assert.equal(s.stats.xp,0);assert.equal(s.turn,3);
 assert.match(tryMagic(s,'How can I learn magic?').narration,/70%/);
 assert.match(tryMagic(s,'Train magic',()=>7).narration,/Lantern Spark learned/);
 assert.equal(s.stats.energy,94);assert.equal(s.stats.xp,1);
 assert.deepEqual(s.fantasyMagic,{attempts:2,learned:true,lit:false,energySpent:6});
 assert.equal(s.stats.qi,20);assert.ok(s.inventory.some(i=>i.name==='Glass practice lantern'&&i.qty===1));
 assert.deepEqual(fantasyMagicChoices(world,s),['Cast Lantern Spark']);
 const before=structuredClone(s);
 assert.match(tryMagic(s,'Can I cast Lantern Spark?').narration,/2 energy/);assert.deepEqual(s,before);
 assert.match(tryMagic(s,'Cast Lantern Spark and then Rest').narration,/No action taken/);assert.deepEqual(s,before);
 assert.match(tryMagic(s,'Try casting a small light').narration,/Lantern Spark cast/);
 assert.equal(s.stats.energy,92);assert.equal(s.stats.xp,1);assert.equal(s.turn,5);assert.equal(s.stats.qi,20);
 assert.ok(s.inventory.some(i=>i.name==='Lit practice lantern'&&i.qty===1));assert.ok(!s.inventory.some(i=>i.name==='Glass practice lantern'));
 const done=structuredClone(s);assert.match(tryMagic(s,'Cast Lantern Spark').narration,/already lit/);assert.deepEqual(s,done);
 assert.match(fantasyMagicEnding(world,s),/verdict was earned by the records/);
});
test('No magic can be invented, or earned if location, clue, resources or attempts disallow it',()=>{
 for(const modify of [s=>s.location='l1',s=>s.clues=[],s=>s.stats.hp=0,s=>s.stats.energy=2,s=>s.ending={id:'a',title:'End'}]){
  const s=stub();modify(s);const before=structuredClone(s);
  assert.match(tryMagic(s,'Practice Lantern Spark').narration,/No time or resources spent/);assert.deepEqual(s,before);
 }
 const s=stub();s.stats.energy=60;assert.match(tryMagic(s,'What magic can I use?').narration,/40%/);
 for(let i=0;i<3;i++)assert.match(tryMagic(s,'Practice Lantern Spark',()=>1).narration,/Practice failed/);
 const before=structuredClone(s);assert.match(tryMagic(s,'Practice Lantern Spark').narration,/All three/);assert.deepEqual(s,before);
 assert.match(tryMagic(s,'Cast Lantern Spark').narration,/not learned/);assert.deepEqual(s,before);
 assert.equal(s.stats.energy,51);assert.equal(s.stats.xp,0);assert.match(fantasyMagicEnding(world,s),/without learning the spell/);
 // Scarce players at their actual cap are not treated as tired.
 const scarce=stub();scarce.stats.energyMax=60;scarce.stats.energy=60;assert.match(tryMagic(scarce,'Can I practice magic here?').narration,/60%/);
});
test('Actual Fantasy guest requests, rolls, memory and both original endings',async()=>{
 const outcomes=new Set();let long=false;
 for(let i=0;i<12;i++){
  const campaign=key();let d=(await post('/api/campaign',{world:world.id,key:campaign,custom})).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world:world.id,custom});assert.equal(r.status,200,message);return d=r.data};
  const ask=async (message,expected)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,expected,message);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,message);};
  if(i===0){
   await ask('What magic can I use?',/Lantern Spark/);await ask('How can I learn magic?',/Old Library/);await ask('Ask Ren if I can learn magic',/Ren says/);
   await ask('Try casting a small light',/not learned/);await ask('Train magic',/market crest/);
  }
  await send(d.director.options[0]);await ask('Can I practice magic here?',/Go to the Old Library/);
  await send(d.director.options[0]);assert.match(d.narration,/supervised Lantern Spark/);assert.equal(d.state.turn,2);
  await ask('Can I practice magic here?',/60%/);await ask('Practice Lantern Spark?',/60%/);
  for(let j=0;j<3&&!d.state.fantasyMagic?.learned;j++){
   const before=structuredClone(d.state);await send('Practice Lantern Spark');assert.equal(d.state.turn,before.turn+1);
   assert.equal(d.state.stats.energy,before.stats.energy-3);assert.deepEqual(d.state.clues,before.clues);
   outcomes.add(d.state.fantasyMagic.learned?'learned':'miss');
   assert.equal(d.state.stats.xp,before.stats.xp+(d.state.fantasyMagic.learned?1:0));
  }
  if(d.state.fantasyMagic.learned){
   const before=structuredClone(d.state);await send('Cast Lantern Spark');assert.equal(d.state.stats.energy,before.stats.energy-2);assert.equal(d.state.stats.qi,before.stats.qi);
   assert.equal(d.state.stats.xp,before.stats.xp);assert.ok(d.state.inventory.some(i=>i.name==='Lit practice lantern'&&i.qty===1));
   await ask('Cast Lantern Spark',/already lit/);
   if(!long){for(let j=0;j<52;j++)await send(j%2===0?'Go to Market Square':'Go to Old Library');long=true;}
  }
  const record=structuredClone(d.state.fantasyMagic);
  d=(await post('/api/campaign',{world:world.id,key:campaign,custom})).data;assert.deepEqual(d.state.fantasyMagic,record);
  await ask('Recap the story',/Lantern Spark:/);
  while(d.state.clues.length<4)await send(d.director.options[0]);
  // Record the existing testimony choice as well; the old and new callbacks must coexist.
  await send('Go to Old Library');await send('Keep the witness anonymous');
  assert.equal(d.state.fantasyWitnessPlan,'anonymous');
  const ending=world.finale.options[i%2];if(ending.at&&world.locations[ending.at].name!==d.state.location)await send('Go to '+world.locations[ending.at].name);
  await send(ending.message);assert.equal(d.state.ending.id,ending.id);assert.match(d.narration,/unsigned witness statement/);
  assert.match(d.narration,record.lit?/lamp you lit/:record.learned?/knowing Lantern Spark/:/without learning the spell/);
 }
 assert.ok(long);assert.ok(outcomes.has('learned'));console.log('Actual dice outcomes:',[...outcomes]);
});
