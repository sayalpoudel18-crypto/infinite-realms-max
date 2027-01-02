import test from 'node:test';import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';import {once} from 'node:events';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomBytes} from 'node:crypto';
import {resolveNeonMemo,neonMemoChoices,neonMemoSummary,neonMemoEnding} from '../lib/neon-recorder.js';import {interpret} from '../lib/intent.js';
const world={id:'n',authored:true};
const make=()=>({location:'scene',discovered:['n1'],clues:['Actual older saved clock evidence'],stats:{gold:50,xp:1,hp:100,energy:100},inventory:[{name:'Pocket Recorder',qty:1}],relationships:[{name:'Officer Pike',trust:0}]});
const move=narration=>({narration,resolved:true});const run=(s,line)=>resolveNeonMemo(world,s,interpret(line),move);
test('Recorder stores only earned exact records, appends only once per new finding, stays private',()=>{
 const s=make(),before=structuredClone(s);
 for(const q of ['Use my recorder','Can I record a copy of the footage?','Make a backup of the footage','Record case memo?','Record case memo and then Rest']){
  assert.equal(run(s,q).resolved,false,q);assert.deepEqual(s,before,q);
 }
 assert.ok(neonMemoChoices(world,s).includes('Record case memo'));
 assert.match(run(s,'Record case memo').narration,/Private case memo recorded: 1/);
 assert.deepEqual(s.neonMemo,{entries:['Actual older saved clock evidence'],updates:1});
 assert.equal(s.inventory.filter(i=>i.name==='Recorded case memo').length,1);assert.deepEqual(s.stats,before.stats);assert.deepEqual(s.clues,before.clues);assert.equal(s.neonReport,undefined);
 const recorded=structuredClone(s);assert.match(run(s,'Record case memo').narration,/already contains every finding/);assert.deepEqual(s,recorded);
 assert.match(run(s,'Play back case memo').narration,/Actual older saved clock evidence/);assert.deepEqual(s,recorded);
 s.clues.push('Earned duct record');s.discovered.push('n2');
 assert.match(run(s,'Play back case memo').narration,/1 of 2/);assert.doesNotMatch(run(s,'Play back case memo').narration,/Earned duct record/);
 assert.match(run(s,'Update my case memo').narration,/2 findings/);assert.equal(s.neonMemo.updates,2);
 assert.deepEqual(s.neonMemo.entries,s.clues);assert.equal(s.inventory.filter(i=>i.name==='Recorded case memo').length,1);
 assert.match(neonMemoEnding(world,s),/separate from the physical loop recorder/);
});
test('No recording without actual recorder, earned clue or active case; forensic and trust answers do not invent',()=>{
 for(const change of [s=>s.clues=[],s=>s.inventory=[],s=>s.ending={id:'police'}]){
  const s=make();change(s);const before=structuredClone(s);assert.equal(run(s,'Record case memo').resolved,false);assert.deepEqual(s,before);
 }
 const s=make(),before=structuredClone(s);
 assert.match(run(s,'Can I take fingerprints?').narration,/no medical cause of death or fingerprint result/);
 assert.doesNotMatch(run(s,'Check the body').narration,/Quill/);assert.match(run(s,'Does Pike trust me?').narration,/trust: 0/);assert.deepEqual(s,before);
 assert.equal(resolveNeonMemo({id:'s',authored:true},s,interpret('Record case memo'),move),undefined);
});
test('Both actual endings and signed/private decisions coexist with recording and 52+ turns of memory',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'irm-memo-')),child=spawn(process.execPath,['scripts/server.mjs'],{stdio:['ignore','pipe','inherit'],env:{...process.env,PORT:'0',IR_HOST:'127.0.0.1',IR_DATA_DIR:dir,VERCEL_OIDC_TOKEN:'unused',AI_GATEWAY_API_KEY:'unused'}});
 try{
 const [line]=await once(child.stdout,'data');const base='http://127.0.0.1:'+line.toString().match(/listening on (\d+)/)[1];
 const post=async(path,body)=>{const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json()};
 for(const ending of ['police','confront']){
 const id={world:'n',key:randomBytes(32).toString('hex')};let d=await post('/api/campaign',id);
 const send=async message=>d=await post('/api/story',{...id,revision:d.revision,requestId:randomBytes(16).toString('hex'),message});
 const ask=async(message,expected)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,expected,message);assert.deepEqual(d.state,before)};
 await ask('Can I take fingerprints?',/no medical cause of death/);await ask('Use my recorder',/audio|spoken/);
 await ask('Can I record a copy of the footage?',/not video footage/);await ask('Record case memo',/Inspect the camera footage first/);
 await ask('Is my case memo up to date?',/No case memo has been recorded/);
 await ask("What's on my pocket recorder?",/no saved case memo/);
 await send('Inspect the camera footage');await send(ending==='police'?'Sign the camera discrepancy report':'Keep the camera discrepancy private');
 await ask('Can I record a case memo?',/one story turn/);
 const before=structuredClone(d.state);await send('Record case memo');assert.equal(d.state.turn,before.turn+1);assert.deepEqual(d.state.stats,before.stats);assert.deepEqual(d.state.neonMemo.entries,d.state.clues);
 await send('Examine the ceiling duct');assert.equal(d.state.neonMemo.entries.length,1);
 await ask('Play back case memo',/1 of 2/);
 await ask('Is my case memo up to date?',/out of date/);
 await ask('What is missing from my case memo?',/not yet recorded these earned findings/);
 await ask("What's on my case memo?",/1 of 2/);
 await send('Update my case memo');
 await ask('Is my case memo complete?',/contains every earned finding/);assert.equal(d.state.neonMemo.entries.length,2);
 await send('Go to Tower Lobby');await send('Check the elevator access logs');await send('Go to Crime Scene 14');
 await send(ending==='police'?'Share the badge log with Pike':'Keep the badge log private');
 await send('Go to Service Roof');await send('Search the service roof');
 assert.ok(d.director.options.includes('Record case memo'));
 await send('Record case memo');assert.equal(d.state.neonMemo.entries.length,4);assert.equal(d.state.neonMemo.updates,3);
 if(ending==='police')for(let i=0;i<52;i++)await send(i%2===0?'Go to Tower Lobby':'Go to Service Roof');
 const record=structuredClone(d.state.neonMemo);d=await post('/api/campaign',{...id,resumeOnly:true});assert.deepEqual(d.state.neonMemo,record);
 await ask('Play back case memo',/4 of 4/);await ask('Recap the story',/Private Pocket Recorder memo/);
 await send(ending==='police'?'Go to Crime Scene 14':'Go to Tower Lobby');
 await send(ending==='police'?'Hand the evidence to Officer Pike':'Confront Dr. Quill with the recorder');assert.equal(d.state.ending.id,ending);
 assert.match(d.narration,/private spoken account of 4 earned findings/);assert.match(d.narration,ending==='police'?/dispatch copy/:/no dispatch copy/i);
 assert.equal(d.state.neonReport,ending==='police'?'signed':'private');
 assert.equal(d.state.neonBadgePlan,ending==='police'?'shared':'private');
 await ask('Play back case memo',/4 of 4/);
 }
 }finally{child.kill();await rm(dir,{recursive:true,force:true});}
});
