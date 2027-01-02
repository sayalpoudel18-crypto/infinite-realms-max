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





test('Aldmere answers natural questions, separates the keys, and never spends a turn or picks an ending',async()=>{
 for(const ending of ['a','b']){
  const world='p4',campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
  const ask=async(message,expected,not)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,expected,message);if(not)assert.doesNotMatch(d.narration,not,message);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,message)};
  await ask('Why was I summoned?',/do not yet know who arranged it/,/Daar bound/);
  await ask('What happened to the other hero?',/No evidence of his fate/);
  await ask('What is this key for?',/two different keys/);
  await ask('Can I go home?',/no established crossing home/);
  await ask('Who is Quill?',/scribe who kept the old notices/);
  await ask('Ask Quill why he is helping me',/nineteen days/);
  d=(await open(campaign,world)).data;
  await ask('Ask him why',/never saw him cross/);
  await ask('Do I have to obey the guild?',/no guild membership requirement/);
  await ask('Can we save everyone?',/no established crossing home/);
  await ask('Are the heroes alive?',/No evidence of his fate/,/alive and held/);
  await send(d.director.options[0]);
  await ask('What does this key mean?',/mark on Quill’s worn key/);
  while(d.state.clues.length<2)await send(d.director.options[0]);
  await ask('What happened to the other hero?',/witness lines are blank/);
  while(d.state.clues.length<3)await send(d.director.options[0]);
  await ask('Are the heroes alive?',/not established whether.*survived/);
  while(d.state.clues.length<4)await send(d.director.options[0]);
  await ask('Are the heroes alive?',/alive and held in the gate/);
  await ask('Can I go home?',/one crossing home.*Neither decision/s);
  await ask('Can we save everyone and go home?',/road home closes for everyone/);
  await send(d.director.options[ending==='a'?0:1]);assert.equal(d.state.ending.id,ending);
  d=(await open(campaign,world)).data;
  await ask('Can I go home?',ending==='a'?/crossed home alone/:/road home closed/);
  await ask('What happened to the other hero?',ending==='a'?/later fate is unknown/:/walked out into Aldmere/);
  await ask('Who is Quill?',/was the scribe/,/Quill says/);
 }
});
import {reviewAldmereStory} from '../lib/aldmere-story.js';
test('Aldmere older ending reports original recorded outcome without inventing a new rescue',()=>{
 const world={id:'p4',custom:true,finale:{options:[{id:'a',title:'One Key Home'}]}};
 const state={clues:[1,2,3,4],ending:{id:'a',title:'Old ending'},quests:[{description:'Original ending record'}]};
 const r=reviewAldmereStory(world,state,{text:'can i go home'});
 assert.match(r.narration,/Original ending record/);assert.doesNotMatch(r.narration,/crossed home alone/);assert.equal(r.resolved,false);
});

test('Aldmere key comparison follows earned evidence without opening a gate',async()=>{
 for(const ending of ['a','b']){
  const world='p4',campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200);return d=r.data};
  const ask=async(pattern)=>{const before=structuredClone(d.state);await send('Which key should I use?');assert.match(d.narration,pattern);assert.equal(d.resolved,false);assert.deepEqual(d.state,before)};
  await ask(/not examined the runes/);
  await send(d.director.options[0]);await ask(/shares the mark/);
  for(let i=0;i<20&&d.state.clues.length<4;i++)await send(d.director.options[0]);
  assert.equal(d.state.clues.length,4);await ask(/No ending has been chosen/);
  await send(d.director.options[ending==='a'?0:1]);assert.equal(d.state.ending.id,ending);
  await ask(/chapter is complete/);
 }
});

test('Aldmere can read Eli’s name once without deciding the gate, across reload and both endings',async()=>{
 for(const ending of ['a','b']){
  const world='p4',campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
  await send('Ask Quill to read Eli’s name');assert.equal(d.resolved,false);
  for(let i=0;i<25&&d.state.clues.length<4;i++)await send(d.director.options[0]);
  assert.equal(d.state.clues.length,4);
  const option='Ask Quill to read Eli’s name';
  assert.ok(d.director.options.includes(option));
  const before=structuredClone(d.state);
  await send('Ask Quill to read Eli’s name?');assert.equal(d.resolved,false);assert.deepEqual(d.state,before);
  await send(option);assert.equal(d.resolved,true);assert.match(d.narration,/No one turns a key/);
  assert.equal(d.state.ending,undefined);assert.ok(!d.director.options.includes(option));
  d=(await open(campaign,world)).data;
  await send(option);assert.equal(d.resolved,false);assert.match(d.narration,/already read/);
  await send(d.director.options[ending==='a'?0:1]);assert.equal(d.state.ending.id,ending);
  assert.match(d.narration,ending==='a'?/cannot tell whether Eli heard/:/he answers in the same voice/);
 }
});
