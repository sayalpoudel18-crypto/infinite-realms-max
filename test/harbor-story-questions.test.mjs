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



test('Neon Harbor contextual questions and guarded pier travel never choose a rescue',async()=>{
 for(const [ending,title] of [['Trade the order for Toma’s release','One on the Launch'],['Publish the transfer order','Seven at Sunrise']]){
  const world='p13',campaign=key();let d=(await open(campaign,world)).data;
  const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
  const ask=async(message,expected,not)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,expected,message);if(not)assert.doesNotMatch(d.narration,not,message);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,message)};
  await ask('Where is my brother?',/missed two nights/,/six other|signed order|Fitch saw/);
  await ask('Is Toma alive?',/do not yet know whether he is alive/);
  await ask('Ask Sam what happened to my brother',/Sam says.*missed two nights/s);
  d=(await open(campaign,world)).data;
  await ask('Ask him why',/taught me to read the harbor marks/);
  await ask('Ask Sam why he is helping me',/owe him a search/);
  await ask('Who can I trust?',/claim is unverified/);
  await send(d.director.options[0]);
  await ask('What does the receipt mean?',/not a passenger.*ordinary ferry trip/s,/signed transfer/);
  await ask('Can I go to the pier?',/not an open travel destination.*Records Office/s);
  await ask('Go to the quarantine pier',/not an open travel destination/);
  while(d.state.clues.length<2)await send(d.director.options[0]);
  await ask('What does the duplicate mean?',/buyer’s name is blacked out/);
  while(d.state.clues.length<3)await send(d.director.options[0]);
  await ask('Is Toma alive?',/alive then, not proof of his current safety/);
  await ask('Who can I trust?',/testimony.*signed order/s);
  while(d.state.clues.length<4)await send(d.director.options[0]);
  assert.match(d.narration,/Toma only.*morning launch/s);
  await ask('Can I save everyone tonight?',/only Toma.*all seven.*morning launch/s);
  await ask('What happens if I publish the transfer order?',/You have not chosen either route/);
  await ask('Why was my brother taken?',/refused to take a damaged ferry out/);
  await ask('Is Toma alive?',/nobody has been rescued yet/);
  await send(ending);assert.equal(d.state.ending.title,title);
  d=(await open(campaign,world)).data;
  await ask('Is Toma alive?',title==='One on the Launch'?/only worker released.*release is not established/s:/all six other workers came ashore/);
  await ask('Can I save everyone?',/chapter has ended/);
 }
});
test('original Harbor saves never get rewritten and older ending titles remain readable',async()=>{
 const {buildCustomWorld,byPreset}=await import('../lib/custom.js');
 const {startAdventure,resolveAdventure}=await import('../lib/adventure.js');
 const {interpret}=await import('../lib/intent.js');
 const legacy={...buildCustomWorld({genre:'Mystery',setting:'Neon Harbor',hero:'Rin',companion:'Sam',goal:'find my missing brother'},{preset:true}),id:'p13'};
 const session=startAdventure(legacy);session.state.clues=[legacy.clues.x1.text];const before=structuredClone(session.state);
 const reply=resolveAdventure(byPreset.p13,session,interpret('Where is my brother?'));
 assert.match(reply.narration,/original save records/);assert.ok(reply.narration.includes(legacy.clues.x1.text));assert.deepEqual(session.state,before);
 const modern=startAdventure(byPreset.p13);modern.state.clues=Object.values(byPreset.p13.clues).map(c=>c.text);
 modern.state.ending={id:'a',title:'Case Closed'};modern.state.quests[0].description=byPreset.p13.finale.options[0].text;
 const old=resolveAdventure(byPreset.p13,modern,interpret('Is Toma alive?'));
 assert.match(old.narration,/other six names.*release is not established/s);assert.equal(modern.state.ending.title,'Case Closed');
});
