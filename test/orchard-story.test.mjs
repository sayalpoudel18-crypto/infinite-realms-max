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








import {syncOrchardSeed,reviewOrchardStory} from '../lib/orchard-story.js';
import {byPreset} from '../lib/custom.js';
import {startAdventure} from '../lib/adventure.js';
test('Apple seed inventory reflects the actual saved opening; never invents it in unrelated or completed legacy saves',()=>{
 const w=byPreset.p8,s=startAdventure(w).state;
 assert.ok(s.inventory.some(i=>i.name==='Warm apple seed'&&i.qty===1));
 s.inventory=s.inventory.filter(i=>i.name!=='Warm apple seed');const before=structuredClone(s);
 syncOrchardSeed(w,s);syncOrchardSeed(w,s);
 assert.equal(s.inventory.filter(i=>i.name==='Warm apple seed').length,1);assert.deepEqual(s.stats,before.stats);assert.deepEqual(s.clues,before.clues);assert.equal(s.turn,before.turn);
 const old=structuredClone(before);old.quests[0].description='Older generic opening';syncOrchardSeed(w,old);assert.ok(!old.inventory.some(i=>i.name==='Warm apple seed'));
 const progressed=structuredClone(before);progressed.quests[0].description='Check the delivery receipt';progressed.clues=[w.clues.x1.text];
 const original=[{who:'gm',text:w.premise+'\n\n'+w.locations.l1.desc}];
 syncOrchardSeed(w,progressed,original);syncOrchardSeed(w,progressed,original);
 assert.equal(progressed.inventory.filter(i=>i.name==='Warm apple seed').length,1);
 const truncated=structuredClone(before);truncated.quests[0].description='Check the delivery receipt';syncOrchardSeed(w,truncated,[{who:'gm',text:'Unrelated later scene'}]);
 assert.ok(!truncated.inventory.some(i=>i.name==='Warm apple seed'));
 const action=reviewOrchardStory(w,truncated,{text:'accept a warm apple seed',type:'action'},[],narration=>({narration,resolved:true}));
 assert.equal(action.resolved,true);assert.equal(truncated.inventory.filter(i=>i.name==='Warm apple seed').length,1);
 const done=structuredClone(before);done.ending={id:'a',title:'Old ending'};syncOrchardSeed(w,done);assert.ok(!done.inventory.some(i=>i.name==='Warm apple seed'));
});
test('Farm warming failure is real and bounded, natural questions honor distinct seeds and both endings',async()=>{
 for(const ending of ['a','b']){
  const world='p8',campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
  const ask=async(message,expected,not)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,expected,message);if(not)assert.doesNotMatch(d.narration,not,message);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,message)};
  assert.ok(d.state.inventory.some(i=>i.name==='Warm apple seed'&&i.qty===1));
  await ask('Why is my orchard frozen?',/Nuri admitted borrowing/,/three marked sacks hold/);
  await ask('Who is Nuri?',/smallest pear/);
  await ask('Ask Nuri why they took the warmth',/put the warmth back/);
  d=(await open(campaign,world)).data;await ask('Ask them why',/guessed wrong/);
  await ask('What is the seed for?',/in your inventory.*separate from the sacks/s);
  await ask('Can I plant the seed?',/no established way to plant/);
  await ask('Can I save the orchard?',/until you find where its warmth went/);
  await ask('What happens if I miss the fair?',/no hidden turn deadline/);
  await ask('Can I warm a frozen pear?',/1 turn and 2 energy/);
  await ask('Try warming a frozen pear?',/1 turn and 2 energy/);
  await ask('Try warming a frozen pear and then Rest',/one question or give one action|Send the action/);
  const before=structuredClone(d.state);
  await send('Try warming a frozen pear');assert.match(d.narration,/pear cannot be saved/);assert.equal(d.state.turn,before.turn+1);assert.equal(d.state.stats.energy,before.stats.energy-2);assert.deepEqual(d.state.inventory,before.inventory);assert.deepEqual(d.state.clues,before.clues);assert.equal(d.state.stats.xp,before.stats.xp);
  d=(await open(campaign,world)).data;await ask('Did I try warming a frozen pear?',/fruit stayed spoiled/);
  await ask('Try warming a frozen pear',/already tried/);
  await send('Rest');assert.equal(d.state.stats.energy,before.stats.energy);
  for(let i=0;i<8&&d.state.clues.length<4;i++)await send(d.director.options[0]);
  assert.equal(d.state.clues.length,4);
  await ask('Can I save the orchard?',/only one store of warmth.*neither has been made/s);
  await ask('Recap the story',/fallen frozen pear.*stayed spoiled/s);
  await send(ending==='a'?'Warm the orchard for the fair':'Keep the seed sacks warm');assert.equal(d.state.ending.id,ending);
  d=(await open(campaign,world)).data;await ask('What happens if I miss the fair?',ending==='a'?/valley’s seed froze/:/won no ribbon/);
  await ask('Try warming a frozen pear',/chapter is complete/);
 }
});
test('Orchard failed attempt cannot repeat or bypass location and resources',()=>{
 const w=byPreset.p8;
 for(const patch of [{location:'l2'},{stats:{hp:0,energy:100}},{stats:{hp:100,energy:1}},{farmPearTest:true}]){
  const state={...startAdventure(w).state,...patch},before=structuredClone(state);
  const r=reviewOrchardStory(w,state,{text:'try warming a frozen pear',type:'action'},[],()=>{throw Error('blocked moved')});
  assert.equal(r.resolved,false);assert.deepEqual(state,before);
 }
});
test('Orchard physical seed and failed warming trial survive 53 resolved turns and bounded history',async()=>{
 const world='p8',campaign=key();let d=(await open(campaign,world)).data;
 const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
 await send('Try warming a frozen pear');
 for(let i=0;i<52;i++)await send(i%2===0?'Go to Morning Market':'Go to Farm Orchard');
 assert.equal(d.state.turn,53);assert.ok(d.turns.length<=40);
 d=(await open(campaign,world)).data;assert.equal(d.state.inventory.filter(i=>i.name==='Warm apple seed').length,1);
 const before=structuredClone(d.state);
 await send('Did I try warming a frozen pear?');assert.match(d.narration,/fruit stayed spoiled/);assert.deepEqual(d.state,before);
 await send('Recap the story');assert.match(d.narration,/fallen frozen pear.*stayed spoiled/s);assert.deepEqual(d.state,before);
 await send('Can I plant the seed?');assert.match(d.narration,/in your inventory/);assert.deepEqual(d.state,before);
});
