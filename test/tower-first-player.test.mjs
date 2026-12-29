import {after, before, test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createHash, randomBytes} from 'node:crypto';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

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



test('Tower explains the visible attempt counter and routes without inventing clues or taking the player turn',async()=>{
 const world='t',campaign=key();let d=(await open(campaign,world)).data;
 const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
 const ask=async(message,match)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,match,message);assert.equal(d.resolved,false);assert.deepEqual(d.state,before,message)};
 await ask('What does attempt 100 mean?',/other.*1.*not know/s);
 assert.doesNotMatch(d.narration,/floor 7|rewind|door marked 0/i);
 await ask('How do I get upstairs?',/Stairwell Landing/);
 await send('Read the interface log');
 await ask('What does attempt 100 mean?',/99 earlier attempts.*floor 7/s);
 assert.doesNotMatch(d.narration,/rewind|door marked 0/i);
 await send('Ask Iri why my band is different');
 assert.match(d.narration,/Iri.*number.*log/s);assert.equal(d.state.turn,1);
 assert.equal(d.state.discovered.length,1);
 assert.deepEqual(d.state.npcKnowledge['Recruit Kade']??[],[]);
 d=(await open(campaign,world)).data;
 await ask('Tell me what attempt 100 means',/99 earlier attempts/);
 await ask('Go upstairs?',/Stairwell Landing/);
 await ask('Go upstairs; then Rest',/No action taken|No travel taken|separately|one action/);
 await send('Go upstairs');
 assert.equal(d.state.location,'Stairwell Landing');assert.equal(d.state.turn,2);
 await ask('How do I get upstairs?',/Floor 2 Gate/);
 await send('Inspect the stairwell wall');
 await ask('What does my attempt counter mean?',/handwriting/);
 await send('Go to Tower Lobby');await send('Question Warden Iri');
 await ask('What does attempt 100 mean?',/found the marks again/);
 await send('Go to Floor 2 Gate');await send('Examine the seam in the Floor 2 gate');
 await ask('What does attempt 100 mean?',/last rewind/);
 await ask('Go upstairs?',/sealed gate/);
 assert.equal(d.state.ending,undefined);
 await send('Open the door marked 0');assert.equal(d.state.ending.id,'door');
});
