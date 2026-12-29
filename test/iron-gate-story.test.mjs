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



test('Rank Zero answers ordinary power, partner and ending questions without acting',async()=>{
 for(const ending of ['a','b']){
  const world='p6',campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
  const ask=async(message,expected,not)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,expected,message);if(not)assert.doesNotMatch(d.narration,not,message);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,message)};
  await ask('Why am I rank zero?',/no field clearance, not zero strength/,/Rank 3/);
  await ask('What is my power?',/Not yet verified/);
  await ask('Who is Dex?',/hunting partner.*brother/s);
  await ask('Ask Dex why he is helping me',/wrong number can cost/);
  d=(await open(campaign,world)).data;
  await ask('Ask him why',/brother/);
  await ask('What is my test?',/not in your possession/);
  await ask('Can I challenge the council?',/cannot settle the case yet/);
  await send(d.director.options[0]);
  await ask('Why is my rank so low?',/senior key.*not verified your actual strength/s);
  while(d.state.clues.length<2)await send(d.director.options[0]);
  await ask('What does my test prove?',/performance, not the exact rank/);
  while(d.state.clues.length<3)await send(d.director.options[0]);
  await ask('Who changed my rank?',/holder of the ranking key/);
  while(d.state.clues.length<4)await send(d.director.options[0]);
  await ask('What is my power?',/Verified rank: Rank 3/);
  await ask('Can I challenge the council?',/not a duel opponent.*ledger stays Rank 0.*Rank 3/s);
  await ask('What happens if I file the results with the council?',/Neither decision has been made/);
  if(ending==='a'){await send('Go to Training Floor');await send('Challenge Guild Master Drake on the Training Floor')}
  else await send('File the results with the council');
  assert.equal(d.state.ending.id,ending);
  assert.equal(d.state.ending.title,ending==='a'?'A Place on the Roster':'The Corrected Record');
  d=(await open(campaign,world)).data;
  await ask('Can I challenge the council?',/case has ended/);
  await ask('What is my power?',ending==='a'?/Public rank: Rank 0.*Verified rank: Rank 3/s:/Public rank: Rank 3.*Verified rank: Rank 3/s);
 }
});
test('older Rank Zero notes and finished title are not rewritten or credited with new opening',async()=>{
 const {buildCustomWorld,byPreset}=await import('../lib/custom.js');
 const {startAdventure,resolveAdventure}=await import('../lib/adventure.js');
 const {interpret}=await import('../lib/intent.js');
 const legacy={...buildCustomWorld({genre:'Action',setting:'Iron Gate City',hero:'Kael',companion:'Dex',goal:'prove my real rank to the hunter council'},{preset:true}),id:'p6'};
 const session=startAdventure(legacy);session.state.clues=[legacy.clues.x1.text];const before=structuredClone(session.state);
 const reply=resolveAdventure(byPreset.p6,session,interpret('Who is Dex?'));
 assert.match(reply.narration,/hunting partner/);assert.doesNotMatch(reply.narration,/brother/);assert.deepEqual(session.state,before);
 session.state.clues=Object.values(legacy.clues).map(c=>c.text);
 session.state.ending={id:'a',title:'Rank Restored'};session.state.quests[0].description=legacy.finale.options[0].text;
 const finished=resolveAdventure(byPreset.p6,session,interpret('What is my power?'));
 assert.match(finished.narration,/Public rank: Rank 3/);assert.equal(session.state.ending.title,'Rank Restored');
});
