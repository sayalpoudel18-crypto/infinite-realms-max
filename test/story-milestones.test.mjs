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



test('recap preserves discoveries, optional choices and current goal after 54 resolved turns',async()=>{
 const world='p14',campaign=key();let d=(await open(campaign,world)).data;
 const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
 await send(d.director.options[0]);
 const clue=d.state.clues[0];
 await send('Whistle back');assert.equal(d.state.blackwoodEcho,true);
 await send('Tell Wynn my name is Elian');
 for(let i=0;i<52;i++)await send(i%2===0?'Go to Cellar':'Go to Entrance Hall');
 assert.equal(d.state.turn,54);assert.equal(d.turns.length,40);assert.ok(!d.state.memory.some(m=>m.text.includes(clue)));
 d=(await open(campaign,world)).data;
 const before=structuredClone(d.state);
 await send('Recap story');assert.deepEqual(d.state,before);assert.equal(d.resolved,false);
 assert.ok(d.narration.includes(clue));assert.match(d.narration,/house copied your note/);
 assert.match(d.narration,/Current objective.*Cellar/s);assert.match(d.narration,/not a complete transcript/);
 assert.doesNotMatch(d.narration,/Father Aldous has been feeding|Elian/);
 assert.ok(d.director.storyMilestones.sections[0].lines.some(l=>l.includes(clue)));
 await send('Ask Wynn what my name is');assert.match(d.narration,/Elian/);
 while(d.state.clues.length<4)await send(d.director.options[0]);
 await send('Burn the journal and seal the cellar');
 const ended=structuredClone(d.state);await send('Summarize my adventure');assert.deepEqual(d.state,ended);
 assert.match(d.narration,/Ending: The Bargain Broken/);assert.match(d.narration,/physical journal was burned/);
 assert.doesNotMatch(d.narration,/Next available action/);
});
test('chapter summaries are grounded in saved records and do not invent a future chapter',async()=>{
 const {storyMilestones,recapNarration}=await import('../lib/story-recap.js');
 const {worlds}=await import('../public/worlds.js');
 const {newCampaign}=await import('../lib/core.js');
 const w=worlds[0];const {state}=newCampaign(w);
 state.clues=['This is an older saved clue.'];state.quests[0].status='completed';state.quests[0].description='This is an older saved clue.';
 state.quests.push({title:'The chamber beneath the plaza',status:'completed',description:'The original saved chamber result.'});
 state.chapterTwo={evidence:{ledger:'An earned ledger finding.',witness:'An earned witness finding.'},ending:{id:'inquiry',title:'Witness Under Seal'}};
 state.quests.push({title:'The Bell Beneath the Rain',status:'completed',description:'The actual private inquiry outcome.'});
 state.chapterThree={path:'inquiry',record:'An earned gate record.',ending:null};
 state.quests.push({title:'The Names We Keep',status:'active',description:'Take the saved record to the gate.'});
 const before=structuredClone(state),m=storyMilestones(w,state),recap=recapNarration(w,state,'Go to South Gate');
 assert.deepEqual(state,before);
 assert.deepEqual(m.sections.slice(0,3).map(x=>x.status),['Complete','Complete','In progress']);
 for(const fact of ['This is an older saved clue.','The original saved chamber result.','An earned ledger finding.','Witness Under Seal','The actual private inquiry outcome.','An earned gate record.','Take the saved record to the gate.'])assert.ok(recap.includes(fact),fact);
 assert.doesNotMatch(recap,/Chapter IV|Chapter V|Chapter VI|Hollow Star root/);
});
test('fresh recaps for every entry path are read-only and contain no undiscovered clue',async()=>{
 for(const world of ['h','h-fire','h-dual','h-wood','h-earth','h-metal','t','n','v','a','s',...Array.from({length:14},(_,i)=>'p'+(i+1))]){
  const campaign=key();let d=(await open(campaign,world)).data;const before=structuredClone(d.state);
  const r=await story(campaign,d.revision,'Recap the story',{world});assert.equal(r.status,200,world);d=r.data;
  assert.equal(d.resolved,false);assert.deepEqual(d.state,before);assert.match(d.narration,/Story so far/);
  assert.doesNotMatch(d.narration,/Clue 1 —|Chapter II|Ending: /,world);
  assert.equal(d.director.storyMilestones.turn,0);
 }
});
test('real Hollow Star Chapter II completion and Chapter III start appear separately after reload',async()=>{
 const world='h',campaign=key();let d=(await open(campaign,world)).data;
 const send=async message=>{const r=await story(campaign,d.revision,message,{world});assert.equal(r.status,200,message);return d=r.data};
 for(const line of ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to the Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to the Testing Plaza','Tell Examiner Lin about the murder plan','Read Wen Ruo’s sealed letter','Go to the Sect Archive','Compare the night ledger','Go to the Bell Tower','Ask Mei about the bell order','Go to the Testing Plaza','Give Lin the evidence for a private inquiry','Continue to Chapter III'])await send(line);
 assert.ok(d.state.chapterThree);d=(await open(campaign,world)).data;
 const before=structuredClone(d.state);
 await send('Recap the story');
 assert.deepEqual(d.state,before);
 assert.match(d.narration,/Chapter I — Opening investigation \(Complete\)/);
 assert.match(d.narration,/Chapter II — The Bell Beneath the Rain \(Complete\)/);
 assert.match(d.narration,/Witness Under Seal/);
 assert.match(d.narration,/12 people admitted/);
 assert.match(d.narration,/Chapter III — The Names We Keep \(In progress\)/);
 assert.doesNotMatch(d.narration,/Chapter IV/);
});
