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






test('Spire answers ordinary questions, records a real optional supply purchase, and distinguishes clearance from rescue',async()=>{
 for(const ending of ['a','b']){
  const world='p5',campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
  const ask=async(message,expected,not)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,expected,message);if(not)assert.doesNotMatch(d.narration,not,message);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,message)};
  await ask('Why are we crossed off the list?',/Inspect it to learn why/,/senior-key edit removed/);
  await ask('What rank am I?',/no established numerical hunter rank/);
  await ask('Who is Rex?',/climbing partner/);
  await ask('Ask Rex why he is helping me',/brother has not come down/);
  d=(await open(campaign,world)).data;
  await ask('Ask him why',/could not sit here and wait/);
  await ask('Can we save your brother?',/do not know his exact location/);
  await ask('Can I climb the tower?',/not a hidden turn deadline/);
  await ask('What happens when the first bell rings?',/not on the approved crew/);
  await ask('Check the rescue rope',/already on your stretcher/);
  await ask('Can I take the rope?',/not an item you can detach/);
  await ask('Buy a spare rescue sling',/Scan the ranking board first/);
  await send(d.director.options[0]);
  await ask('Why are we crossed off the list?',/senior-key edit removed your shared-lift points/);
  await ask('Can we buy a spare rescue sling?',/3 in-game gold and 2 energy/);
  await ask('Buy a spare rescue sling?',/3 in-game gold and 2 energy/);
  await ask('Buy a spare rescue sling and then rest',/one question or give one action|Send the action/);
  const prior=structuredClone(d.state);assert.ok(d.director.options.includes('Buy a spare rescue sling'));
  await send('Buy a spare rescue sling');assert.equal(d.state.turn,prior.turn+1);assert.equal(d.state.stats.gold,prior.stats.gold-3);assert.equal(d.state.stats.energy,prior.stats.energy-2);assert.equal(d.state.stats.xp,prior.stats.xp);assert.deepEqual(d.state.clues,prior.clues);
  assert.ok(d.state.inventory.some(x=>x.name==='Spare rescue sling'&&x.qty===1));assert.equal(d.state.relationships.find(x=>x.name==='Rex').trust,prior.relationships.find(x=>x.name==='Rex').trust+1);
  d=(await open(campaign,world)).data;
  await ask('Did we buy a spare rescue sling?',/in your inventory/);
  await ask('Buy a spare rescue sling',/already prepared/);
  await ask('Recap the story',/spare rescue sling for 3 in-game gold and 2 energy/);
  while(d.state.clues.length<2)await send(d.director.options[0]);
  await ask('What rank am I?',/shared lift cleared the rescue mark/);
  while(d.state.clues.length<4)await send(d.director.options[0]);
  await ask('Can I climb the tower?',/restore everyone at the next bell.*No choice has been made/s);
  const finish=ending==='a'?'Challenge Rank-One Hunter Kael on the Training Floor':'File the results with the council';
  await send(finish);assert.equal(d.state.ending.id,ending);assert.match(d.narration,/spare sling|spare for your search/);assert.match(d.narration,/no rescue has yet been recorded/);
  d=(await open(campaign,world)).data;
  await ask("Did we rescue Rex's brother?",ending==='a'?/not recorded a rescue/:/still no word/);
  await ask('Buy a spare rescue sling',/chapter is complete/);
 }
});
import {reviewSpireStory} from '../lib/spire-story.js';
test('Spire preparation checks exhaustion, resources, location and old ending without side effects',()=>{
 const world={id:'p5',custom:true,finale:{options:[{id:'a',title:'On the First Rope'}]}};
 const base={clues:['x'],location:'l1',stats:{hp:100,gold:2,energy:100},inventory:[],relationships:[]};
 for(const [changes,expected] of [
  [{stats:{hp:0,gold:50,energy:100}},/HP is 0/],
  [{stats:{hp:100,gold:2,energy:100}},/need 3 in-game gold/],
  [{stats:{hp:100,gold:50,energy:1}},/need 2 energy/],
  [{location:'l2'},/Return to the Gate Lobby/]
 ]){
  const state=structuredClone({...base,...changes}),before=structuredClone(state);
  const r=reviewSpireStory(world,state,{text:'buy a spare rescue sling',type:'action'},[],()=>{throw Error('unexpected action')});
  assert.match(r.narration,expected);assert.deepEqual(state,before);
 }
 const state={clues:[1,2,3,4],ending:{id:'a',title:'Old ending'},quests:[{description:'Original ending record'}]};
 const r=reviewSpireStory(world,state,{text:'can i climb the tower'});
 assert.match(r.narration,/Original ending record/);assert.doesNotMatch(r.narration,/first-bell rescue crew/);
});

test('Spire preparation and Rex trust survive a 54-resolved-turn run and rolling history',async()=>{
 const world='p5',campaign=key();let d=(await open(campaign,world)).data;
 const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
 await send(d.director.options[0]);await send('Buy a spare rescue sling');
 for(let i=0;i<52;i++)await send(i%2===0?'Go to Training Floor':'Go to Gate Lobby');
 assert.equal(d.state.turn,54);assert.ok(d.turns.length<=40);
 d=(await open(campaign,world)).data;
 const before=structuredClone(d.state);
 await send('Did we buy a spare rescue sling?');assert.match(d.narration,/in your inventory/);assert.deepEqual(d.state,before);
 await send('Recap the story');assert.match(d.narration,/spare rescue sling for 3 in-game gold and 2 energy/);assert.deepEqual(d.state,before);
 await send('Buy a spare rescue sling');assert.match(d.narration,/already prepared/);assert.deepEqual(d.state,before);
});
