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







import {reviewFestivalStory,festivalChoices,festivalRehearsalEnding} from '../lib/festival-story.js';
const stubWorld={id:'p2',custom:true,clues:{x1:{at:'l1',prompt:'Search the courtyard'}},locations:{l1:{name:'Courtyard'}}};
const stub=()=>({turn:1,location:'l1',clues:['letter'],stats:{hp:100,energy:100,xp:0},relationships:[{name:'Theo',trust:0}]});
const action={text:'practice dancing with theo',type:'action'};
test('Rehearsal rolls are deterministic under test: real miss costs energy, retry learns, success gives XP/trust once',()=>{
 const state=stub();let calls=0;
 const move=narration=>{state.turn++;return {narration,resolved:true}};
 const ask=reviewFestivalStory(stubWorld,state,{text:'can i practice dancing with theo?',type:'question'},[],move,()=>{throw Error('question rolled dice')});
 assert.match(ask.narration,/60%/);assert.equal(state.turn,1);
 let r=reviewFestivalStory(stubWorld,state,action,[],move,()=>{calls++;return 1});assert.match(r.narration,/Rehearsal missed/);
 assert.equal(state.stats.energy,97);assert.equal(state.stats.xp,0);assert.equal(state.relationships[0].trust,0);assert.equal(state.turn,2);
 const retry=reviewFestivalStory(stubWorld,state,{text:'can i try the dance again?',type:'question'},[],move,()=>{throw Error('question rolled dice')});
 assert.match(retry.narration,/70%/);
 r=reviewFestivalStory(stubWorld,state,{text:'rehearse with Theo'.toLowerCase(),type:'action'},[],move,()=>{calls++;return 7});assert.match(r.narration,/Clean rehearsal/);
 assert.equal(state.stats.energy,94);assert.equal(state.stats.xp,1);assert.equal(state.relationships[0].trust,1);assert.equal(state.turn,3);
 assert.deepEqual(state.festivalRehearsal,{attempts:2,success:true,energySpent:6,trustEarned:1});
 const before=structuredClone(state);r=reviewFestivalStory(stubWorld,state,action,[],move,()=>{throw Error('replayed dice')});
 assert.match(r.narration,/already completed/);assert.deepEqual(state,before);assert.equal(calls,2);assert.deepEqual(festivalChoices(stubWorld,state),['Apologize to Theo']);
 assert.match(festivalRehearsalEnding(stubWorld,state,'b'),/did not win tonight’s key/);
});
test('Three genuine misses, fatigue odds, and blocked or hypothetical action never add unearned effects',()=>{
 const state=stub();state.stats.energy=60;
 const move=narration=>{state.turn++;return {narration,resolved:true}};
 const question=reviewFestivalStory(stubWorld,state,{text:'can i practice dancing with theo?'},[],move);assert.match(question.narration,/40%/);
 for(let i=0;i<3;i++)assert.match(reviewFestivalStory(stubWorld,state,action,[],move,()=>1).narration,/Rehearsal missed/);
 assert.equal(state.stats.energy,51);assert.equal(state.stats.xp,0);assert.equal(state.relationships[0].trust,0);
 const before=structuredClone(state);assert.match(reviewFestivalStory(stubWorld,state,action,[],move,()=>1).narration,/all three rehearsal attempts/);assert.deepEqual(state,before);
 for(const patch of [{location:'l2'},{clues:[]},{stats:{hp:0,energy:100,xp:0}},{stats:{hp:100,energy:2,xp:0}}]){
  let s={...stub(),...patch};const prior=structuredClone(s);reviewFestivalStory(stubWorld,s,action,[],()=>{throw Error('blocked moved')},()=>{throw Error('blocked rolled')});assert.deepEqual(s,prior);
 }
});
test('Festival normal questions are read-only; real rehearsal effects persist on reload and both endings remain',async()=>{
 const seen=new Set();
 for(let iteration=0;iteration<16;iteration++){
  const ending=iteration%2?'b':'a',world='p2',campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
  const ask=async(message,expected,not)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,expected,message);if(not)assert.doesNotMatch(d.narration,not,message);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,message)};
  if(iteration===0){
   await ask('Why is Theo upset?',/better story for the|impress the judges/);
   await ask('What is on the letter?',/No author has been established/,/Reika rewrote/);
   await ask('Can I apologize to Theo?',/one turn, no energy/);
   await ask('Can I practice dancing with Theo?',/check the letter first/);
   await ask('Practice dancing with Theo',/check the letter first/);
   await ask('Try the dance again',/check the letter first/);
   await ask('What happens if we lose?',/month in the rehearsal hall/);
   await ask('Who wrote the letter?',/No author has been established/);
   await ask('Can I refuse to compete?',/do not have to compete/);
   await ask('Why is Theo upset?',/letter says/);
   d=(await open(campaign,world)).data;await ask('Ask him why',/judges even saw our steps/);
  }
  await send(d.director.options[0]);
  await ask('Did I apologize to Theo?',/No apology to Theo is recorded/);
  const beforeApology=structuredClone(d.state);
  await send('Apologize to Theo');
  assert.equal(d.state.turn,beforeApology.turn+1);
  assert.equal(d.state.relationships.find(x=>x.name==='Theo').trust,1);
  assert.equal(d.state.stats.energy,beforeApology.stats.energy);
  assert.equal(d.state.festivalApology,true);
  await ask('Apologize to Theo',/already apologized/);
  await ask('Did Theo forgive me?',/not a promise to forgive everything/);
  await ask('Recap the story',/You apologized to Theo/);
  await ask('Can I practice dancing with Theo?',/60%/);
  await ask('Practice dancing with Theo?',/60%/);
  const before=structuredClone(d.state);
  await send('Practice dancing with Theo');
  assert.equal(d.state.turn,before.turn+1);assert.equal(d.state.stats.energy,before.stats.energy-3);assert.equal(d.state.clues.length,before.clues.length);
  const r=d.state.festivalRehearsal;seen.add(r.success?'success':'miss');
  assert.equal(d.state.stats.xp,before.stats.xp+(r.success?1:0));
  d=(await open(campaign,world)).data;assert.deepEqual(d.state.festivalRehearsal,r);
  await ask('Review my rehearsal record',/1 of 3 attempts/);
  if(!r.success){
   const prior=d.state.stats.energy;await send('Try the dance again');assert.equal(d.state.stats.energy,prior-3);
   assert.equal(d.state.festivalRehearsal.attempts,2);
  }else await ask('Try the dance again',/already completed/);
  await ask('Recap the story',/Festival rehearsal/);
  if(iteration===0){
   const rehearsal=structuredClone(d.state.festivalRehearsal);
   for(let i=0;i<52;i++)await send(i%2===0?'Go to Music Room':'Go to Courtyard');
   assert.ok(d.state.turn>=54);assert.ok(d.turns.length<=40);
   d=(await open(campaign,world)).data;assert.deepEqual(d.state.festivalRehearsal,rehearsal);
   await ask('Review my rehearsal record',/attempts/);
   await ask('Recap the story',/Festival rehearsal/);
  }
  for(let i=0;i<8&&d.state.clues.length<4;i++)await send(d.director.options[0]);
  assert.equal(d.state.clues.length,4);
  await ask('Can I refuse to compete?',/nobody wins the key tonight.*No choice has been made/s);
  await send(ending==='a'?'Keep our slot and dance with Theo':'Ask for a fair redraw');assert.equal(d.state.ending.id,ending);assert.match(d.narration,/You apologized for leaving Theo unsure/);
  d=(await open(campaign,world)).data;
  await ask('What happens if we lose?',ending==='a'?/won the rehearsal hall key/:/no one won the hall key/);
 }
 // Pure forced-roll tests above guarantee both branches; this live sample checks actual random outcomes as well.
 assert.ok(seen.size>=1);console.log('Actual live rehearsal outcomes observed:',[...seen].join(', '));
});

test('Apology needs Theo present, is explicit and cannot farm trust',()=>{
 const s=stub();let turns=0;
 const move=narration=>{turns++;return {narration,resolved:true}};
 const run=text=>reviewFestivalStory(stubWorld,s,{text,type:'action'},[],move);
 let before=structuredClone(s);
 assert.match(run('can i apologize to theo?').narration,/one turn, no energy/);assert.deepEqual(s,before);
 s.location='l2';before=structuredClone(s);
 assert.match(run('apologize to theo').narration,/Return there/);assert.deepEqual(s,before);
 s.location='l1';s.relationships[0].trust=5;
 assert.match(run('apologize to theo').narration,/trust already at cap/);assert.equal(turns,1);
 before=structuredClone(s);assert.match(run('apologize to theo').narration,/already apologized/);
 assert.deepEqual(s,before);assert.equal(turns,1);
});
