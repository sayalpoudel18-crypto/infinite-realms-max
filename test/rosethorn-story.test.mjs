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




test('Rosethorn answers ordinary questions, preserves Pera follow-up, and distinguishes both endings',async()=>{
 for(const ending of ['a','b']){
  const world='p3',campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
  const ask=async(message,expected,not)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,expected,message);if(not)assert.doesNotMatch(d.narration,not,message);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,message)};
  await ask('Why am I the villainess?',/not established what happened/,/Daar used copied/);
  await ask('What did I do?',/accusation/);
  await ask('Am I going to die?',/does not establish that you will die/);
  await ask('Can I leave the duchy?',/chalk prevents you crossing/);
  await ask('Who is Pera?',/your maid/);
  await ask('Ask Pera why she is helping me',/sister Petra/);
  d=(await open(campaign,world)).data;
  await ask('Ask her why',/draw a flower/);
  await ask('What does the signature mean?',/not established whether you signed/);
  await ask('Can we save everyone?',/Gather the evidence first/);
  await send(d.director.options[0]);
  await ask('What does the signature mean?',/copied your signature without consent/);
  await ask('Can I leave the duchy?',/no route out of the duchy/);
  await send(d.director.options[0]);
  await ask('Who is Pera?',/Guildmaster Pera keeps the orders/);
  await ask('Ask my companion why she is helping me',/sister Petra/);
  for(let i=0;i<8&&d.state.clues.length<4;i++)await send(d.director.options[0]);
  assert.equal(d.state.clues.length,4);
  await ask('Can we save everyone?',/Both plans free the captives.*sentence remains/s);
  await ask('What happens if I cut the names from the seal?',/Neither choice has been made/);
  await send(d.director.options[ending==='a'?0:1]);assert.equal(d.state.ending.id,ending);
  d=(await open(campaign,world)).data;
  await ask('Can I leave the duchy?',ending==='a'?/sentence was struck out/:/sentence remained/);
 }
});

import {reviewRosethornStory} from '../lib/rosethorn-story.js';
test('Older Rosethorn ending reports saved outcome, not a revised verdict',()=>{
 const world={id:'p3',custom:true,finale:{options:[{id:'a',title:'A Name Cleared in Public'}]}};
 const state={clues:[1,2,3,4],ending:{id:'a',title:'Old ending'},quests:[{description:'Original recorded outcome'}]};
 const r=reviewRosethornStory(world,state,{text:'can i leave the duchy'});
 assert.match(r.narration,/Original recorded outcome/);assert.doesNotMatch(r.narration,/sentence was struck out/);assert.equal(r.resolved,false);
});

test('Rosethorn answers about Petra without inventing consent or confusing the two Peras',async()=>{
 for(const ending of ['a','b']){
  const world='p3',campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
  const ask=async(msg,re)=>{const before=structuredClone(d.state);await send(msg);assert.match(d.narration,re,msg);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,msg)};
  await ask('Ask Pera about her sister',/sister is Petra/);
  d=(await open(campaign,world)).data;
  await ask('What does she want?',/don’t know what she wants/);
  for(let i=0;i<12&&d.state.clues.length<2;i++)await send(d.director.options[0]);
  assert.equal(d.state.location,'Guild Hall');
  await ask('Ask Pera about her sister',/two Peras/);
  await ask('Ask my companion about her sister',/sister is Petra/);
  for(let i=0;i<12&&d.state.clues.length<4;i++)await send(d.director.options[0]);
  await ask('Is Petra alive?',/not spoken to Petra/);
  await send(d.director.options[ending==='a'?0:1]);assert.equal(d.state.ending.id,ending);
  await ask('What does Petra want?',ending==='a'?/wishes are hers/:/not asked to testify/);
 }
});

test('Old Rosethorn records do not inherit new claims about Petra',()=>{
 const world={id:'p3',custom:true,premise:'New opening',clues:{x1:{text:'New clue'}}};
 const state={clues:['Old clue'],quests:[{description:'Old opening'}]};
 const r=reviewRosethornStory(world,state,{text:'ask pera about her sister'});
 assert.equal(r.resolved,false);assert.match(r.narration,/original save.*Old opening/);assert.doesNotMatch(r.narration,/drew a flower/);
});

test('Rosethorn understands ordinary sister questions without inventing Petra’s location or wishes',async()=>{
 const world='p3',campaign=key();let d=(await open(campaign,world)).data;
 const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
 const ask=async(message,expected)=>{const before=structuredClone(d.state);await send(message);assert.equal(d.resolved,false);assert.match(d.narration,expected,message);assert.deepEqual(d.state,before)};
 await ask('Ask Pera if Petra is alive',/not established who Petra is/);
 await ask('Ask my companion where her sister is',/sister is Petra.*don’t know where/s);
 await ask('Where is Petra?',/don’t know where/);
 await ask("Why couldn't Petra write?",/has not said why/);
 await ask('Is her sister alive?',/don’t know where/);
 await ask('What happened to her sister?',/don’t know where/);
 await ask('Ask my companion about Petra',/sister is Petra/);
});
