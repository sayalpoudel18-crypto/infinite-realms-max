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



test('Summoner’s Village answers basic lore and the nonbinding dilemma without making choices',async()=>{
 for(const ending of ['Ring the flood bell','Break the bell and open the gate by hand']){
  const world='p10',campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
  const ask=async(message,expected,not)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,expected,message);if(not)assert.doesNotMatch(d.narration,not,message);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,message)};
  await ask('What happened here?',/saved her brother.*river is rising/s,/missing bell|winch|Hollis/);
  await ask('Who is the guardian?',/rescued her brother/,/tether|winch|Hollis/);
  await ask('What is a summoner?',/Kuro.*summoner/s);
  await ask('How do I use my powers?',/not learned a separate spell/);
  await ask('Can I save the village without binding the guardian?',/may be possible/,/winch|another winter/);
  await ask('Ask Mei who is the guardian?',/Mei says.*rescued/s);
  await send(d.director.options[0]);await ask('What happened here?',/missing bell’s hook/,/marked boot|winch/);
  while(d.state.clues.length<2)await send(d.director.options[0]);
  await ask('What is the guardian?',/webbed tracks and separate boot print/,/river side|another winter/);
  d=(await open(campaign,world)).data;
  while(d.state.clues.length<3)await send(d.director.options[0]);
  await ask('Who is the guardian?',/trying to open the floodgate/);
  await ask('Can we save the village without binding the guardian?',/may be possible/,/market winch/);
  while(d.state.clues.length<4)await send(d.director.options[0]);
  await ask('Can I save the village without binding the guardian?',/Break the bell.*lower road will flood.*another winter/s);
  await ask('Is the guardian free?',/not yet rung or broken/);
  await send('Mark the safe road with Mei');
  await ask('Can I save the village without binding the guardian?',/preparation is recorded/);
  await send(ending);assert.ok(d.state.ending);
  d=(await open(campaign,world)).data;
  await ask('Is the guardian free?',ending.startsWith('Ring')?/not freed/:/swam away free/);
 }
});
test('legacy Summoner’s Village records are not overwritten or reinterpreted',async()=>{
 const {buildCustomWorld,byPreset}=await import('../lib/custom.js');
 const {startAdventure,resolveAdventure}=await import('../lib/adventure.js');
 const {interpret}=await import('../lib/intent.js');
 const legacy={...buildCustomWorld({genre:'Supernatural',setting:'Hollow Pine Village',hero:'Kuro',companion:'Mei',goal:'bind the monster haunting the village'},{preset:true}),id:'p10'};
 const world=byPreset.p10,session=startAdventure(legacy);
 session.state.clues=[legacy.clues.x1.text];const before=structuredClone(session.state);
 const result=resolveAdventure(world,session,interpret('What happened here?'));
 assert.match(result.narration,/original save records/);assert.match(result.narration,/cut by a blade/);
 assert.doesNotMatch(result.narration,/missing bell|red coat/);assert.deepEqual(session.state,before);
});
