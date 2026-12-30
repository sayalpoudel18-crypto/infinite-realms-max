import test from 'node:test';import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';import {once} from 'node:events';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomBytes} from 'node:crypto';
import {resolveOrionSystems,orionSystemsChoices,orionSystemsSummary} from '../lib/orion-systems.js';import {interpret} from '../lib/intent.js';
const w={id:'s',authored:true},make=()=>({location:'bridge',turn:0,sceneEvents:[],discovered:[],clues:[],stats:{hp:100,hpMax:100,energy:100,energyMax:100,xp:0,gold:50},inventory:[{name:'Survey Tablet',qty:1}]});
const run=(s,line)=>resolveOrionSystems(w,s,interpret(line),n=>({narration:n,resolved:true}));
test('Orion actual equipment, survival, crew and contact queries do not advance or fabricate facts',()=>{
 const s=make(),before=structuredClone(s);
 for(const [q,re] of [['What equipment do I have?',/Survey Tablet ×1/],['What supplies are left?',/does not track oxygen/],['Whats my gear?',/Survey Tablet/],['Can I check life support?',/costs 1 energy/],['Can I check oxigen?',/not been recorded/],['How much oxygen is left?',/No numeric oxygen/],['Can I contact home?',/Nothing was sent/],['Can I repair the ship?',/No mechanical fault/],['What happened to our crew?',/No crew casualty has been established/],['Check life support?',/No action taken/],['Check life support and then Rest',/one instruction/]]){
  const r=run(s,q);assert.match(r.narration,re,q);assert.equal(r.resolved,false);assert.deepEqual(s,before,q);
 }
 assert.equal(run(s,"Don't check life support"),undefined);
 assert.equal(resolveOrionSystems({id:'t',authored:true},s,interpret('Check life support'),()=>{}),undefined);
});
test('Two phase-specific diagnostics, exact energy, no clue or XP and guard against repeat/remote/ended action',()=>{
 const s=make(),before=structuredClone(s);assert.ok(orionSystemsChoices(w,s).includes('Check life support'));
 assert.equal(run(s,'Check the life support status').resolved,true);assert.equal(s.stats.energy,99);assert.equal(s.orionSystems.initial.turn,1);assert.deepEqual(s.clues,before.clues);assert.equal(s.stats.xp,0);
 let saved=structuredClone(s);assert.match(run(s,'Check life support').narration,/saved reading/);assert.deepEqual(s,saved);assert.ok(!orionSystemsChoices(w,s).includes('Check life support'));
 s.sceneEvents.push('pull');s.turn=8;assert.ok(orionSystemsChoices(w,s).includes('Check life support'));assert.match(run(s,'Can I check oxygen?').narration,/post-pull/);
 assert.equal(run(s,'Inspect oxygen').resolved,true);assert.equal(s.stats.energy,98);assert.equal(s.orionSystems.pull.turn,9);
 assert.match(orionSystemsSummary(w,s),/initial check.*after the shudder/s);saved=structuredClone(s);assert.equal(run(s,'Check oxygen').resolved,false);assert.deepEqual(s,saved);
 for(const edit of [s=>s.location='lab',s=>s.stats.energy=0,s=>s.stats.hp=0,s=>s.ending={id:'turn'}]){const x=make();edit(x);const old=structuredClone(x);assert.equal(run(x,'Check life support').resolved,false);assert.deepEqual(x,old);assert.ok(!orionSystemsChoices(w,x).includes('Check life support'));}
});
test('Actual HTTP reports, 52 moves, old clue state and both endings remain independent',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'irm-orion-')),child=spawn(process.execPath,['scripts/server.mjs'],{stdio:['ignore','pipe','inherit'],env:{...process.env,PORT:'0',IR_HOST:'127.0.0.1',IR_DATA_DIR:dir,VERCEL_OIDC_TOKEN:'unused',AI_GATEWAY_API_KEY:'unused'}});
 try{
  const [line]=await once(child.stdout,'data');const base='http://127.0.0.1:'+line.toString().match(/listening on (\d+)/)[1];
  const post=async(path,body)=>{const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json()};
  for(const ending of ['turn','beacon']){
   const id={world:'s',key:randomBytes(32).toString('hex')};let d=await post('/api/campaign',id);
   const send=async message=>d=await post('/api/story',{...id,revision:d.revision,requestId:randomBytes(16).toString('hex'),message});
   const ask=async(message,re)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,re,message);assert.deepEqual(d.state,before,message)};
   await ask('What equipment do I have?',/Survey Tablet/);await ask('Can I use my survey tablet?',/0\/4/);await ask('Can I check oxigen?',/1 energy/);
   assert.ok(d.director.options.includes('Check life support'));await send('Check life support');assert.equal(d.state.turn,1);assert.equal(d.state.stats.energy,99);
   await ask('Check life support',/saved reading/);await send('Analyze the signal');await send('Go to Signal Lab');
   await ask('Check oxygen',/saved reading/);
   await send('Run a voiceprint analysis in the lab');await send('Go to bridge');await send('Check the navigation chart');await send('Go to Cargo Hold');await send('Examine the survey beacons in the cargo hold');
   assert.ok(d.state.sceneEvents.includes('pull'));await ask('Check oxygen',/Return to the bridge/);await send('Go to bridge');const oldClues=structuredClone(d.state.clues);await send('Check oxygen');assert.equal(d.state.stats.energy,98);assert.deepEqual(d.state.clues,oldClues);assert.match(d.narration,/after the shudder/);
   const report=structuredClone(d.state.orionSystems);
   if(ending==='turn')for(let i=0;i<52;i++)await send(i%2===0?'Go to Signal Lab':'Go to bridge');
   d=await post('/api/campaign',{...id,resumeOnly:true});assert.deepEqual(d.state.orionSystems,report);await ask('Review the ship systems report',/initial check.*after the shudder/s);await ask('Recap the story',/Ship systems report/);
   if(ending==='beacon')await send('Go to Cargo Hold');await send(ending==='turn'?'Change course away from Orion':'Destroy the Orion beacon');
   assert.equal(d.state.ending.id,ending);assert.match(d.narration,/systems report remains/);await ask('Review the ship systems report',/initial check.*after the shudder/s);
  }
 }finally{child.kill();await rm(dir,{recursive:true,force:true});}
});
