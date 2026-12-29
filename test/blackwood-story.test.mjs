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



test('Blackwood answers danger, exit, motive and clue questions; the optional echo costs exactly once',async()=>{
 for(const ending of ['a','b']){
  const world='p14',campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
  const ask=async(message,expected,not)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,expected,message);if(not)assert.doesNotMatch(d.narration,not,message);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,message)};
  await ask('Why am I here?',/heard a tune near the manor/);
  await ask('Who is Wynn?',/your companion/);
  await ask('Ask Wynn why they are scared',/miss the third note/);
  d=(await open(campaign,world)).data;
  await ask('Ask them why',/sounded like a memory/);
  await ask('What is in the house?',/do not know what is in the house/,/bargain|journal|feeding/);
  await ask('Can the house hurt me?',/no turn deadline/);
  await ask('Try opening the front door',/will not open/);
  await ask('Leave the house',/no outside travel route/);
  await ask('Can I go outside?',/no outside travel route/);
  await ask('What happens if I whistle back?',/one turn and 2 energy/);
  await ask('Whistle back?',/one turn and 2 energy/);
  await ask('Whistle back; Rest',/one question or give one action/);
  if(ending==='a'){
   const before=structuredClone(d.state);
   await send('Whistle back');assert.equal(d.state.turn,before.turn+1);assert.equal(d.state.stats.energy,before.stats.energy-2);
   assert.deepEqual(d.state.clues,before.clues);assert.equal(d.state.blackwoodEcho,true);
   d=(await open(campaign,world)).data;
   await ask('Did I whistle back?',/copied|repeated your own note/);
   await ask('Whistle back',/No time or energy spent/);
   assert.match(d.director.blackwoodRecord.echo,/cost 2 energy/);
  }else await ask('Did I whistle back?',/not whistled back/);
  await send(d.director.options[0]);await ask('What do the scratches mean?',/inside|wanted to get out/);
  while(d.state.clues.length<2)await send(d.director.options[0]);
  await ask('What is in the cellar?',/warm chains.*identity is unknown/);
  while(d.state.clues.length<3)await send(d.director.options[0]);
  await ask('What is the entity?',/feeding.*do not know/);
  while(d.state.clues.length<4)await send(d.director.options[0]);
  await ask('Can we leave the house?',/two deliberate ways out.*physical proof/s);
  await ask('What happens if I burn the journal?',/destroys the physical proof/);
  await send(d.director.options[ending==='a'?0:1]);assert.equal(d.state.ending.id,ending);
  d=(await open(campaign,world)).data;
  await ask('Can I go outside?',ending==='a'?/journal was burned/:/immediate escape succeeded/);
  await ask('Whistle back',/chapter is complete/);
 }
});
test('Blackwood remembers a deliberate whistle and a private character fact after 52 real travels',async()=>{
 const world='p14',campaign=key();let d=(await open(campaign,world)).data;
 const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
 await send('Tell Wynn my name is Elian');assert.match(d.narration,/Elian.*remember to call you/i);
 await send('Whistle back');assert.equal(d.state.blackwoodEcho,true);
 for(let i=0;i<52;i++)await send(i%2===0?'Go to Cellar':'Go to Entrance Hall');
 assert.equal(d.state.turn,53);assert.equal(d.state.clues.length,0);assert.ok(d.turns.length<=40);
 d=(await open(campaign,world)).data;
 const before=structuredClone(d.state);
 await send('Did I whistle back?');assert.match(d.narration,/repeated your own note/);assert.deepEqual(d.state,before);
 await send('Ask Wynn what my name is');assert.match(d.narration,/Elian/);assert.equal(d.state.turn,53);
 await send('Whistle back');assert.match(d.narration,/No time or energy spent/);assert.equal(d.state.stats.energy,before.stats.energy);
});
