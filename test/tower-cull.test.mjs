import test from 'node:test';import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';import {once} from 'node:events';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomBytes} from 'node:crypto';
import {resolveTowerCull,towerCullChoices,towerCullSummary,towerCullEnding} from '../lib/tower-cull.js';import {interpret} from '../lib/intent.js';
const world={id:'t',authored:true};
const make=()=>({location:'lobby',turn:1,sceneEvents:[],discovered:['t1'],clues:['Saved log'],stats:{hp:100,hpMax:100,energy:100,energyMax:100,xp:1,qi:20,qiMax:100,gold:50,reputation:0},progression:{level:1,realm:'Adventurer'},inventory:[{name:'Interface Wristband',qty:1}],relationships:[{name:'Recruit Kade',trust:0}],npcKnowledge:{'Recruit Kade':[]}});
const move=narration=>({narration,resolved:true});const run=(s,line,roll=()=>20)=>resolveTowerCull(world,s,interpret(line),move,roll);
test('Tower status, carried gear, log, missing sister and calibration advice answer actual facts without spending a turn',()=>{
 const s=make(),before=structuredClone(s);
 for(const [q,re] of [['What equipment do I have?',/Interface Wristband ×1/],['Whats my gear?',/Interface Wristband/],['Can I upgrade my gear?',/no weapon or armor shop/],['Can I check my status window?',/Level: 1/],['Can I train before climbing?',/2 energy and one story turn/],['What happens if I die?',/no automatic death/],['Where is Kade’s sister?',/No confirmed sighting/],['Can I save the information in the log?',/already saved/],['Can I use my wristband?',/status window/],['Can I buy a weapon?',/no weapon or armor shop/],['Calibrate wristband?',/No action taken/],['Calibrate wristband and then Rest',/No time or resources spent/],['Can I help Kade rescue the recruits?',/not started/],['Help Kade guide the recruits to safety',/not started/]]){const r=run(s,q);assert.match(r.narration,re,q);assert.equal(r.resolved,false);assert.deepEqual(s,before,q)}
 assert.ok(towerCullChoices(world,s).includes('Calibrate wristband'));
 assert.equal(run(s,'Calibrate my wristband').resolved,true);assert.equal(s.stats.energy,98);assert.ok(s.towerCalibration);assert.deepEqual(s.clues,before.clues);assert.deepEqual(s.inventory,before.inventory);
 const done=structuredClone(s);assert.equal(run(s,'Calibrate wristband').resolved,false);assert.deepEqual(s,done);
 for(const edit of [s=>s.inventory=[],s=>s.discovered=[],s=>s.sceneEvents=['cull'],s=>s.location='stair',s=>s.stats.energy=1,s=>s.stats.hp=0,s=>s.ending={id:'door'}]){const fresh=make();edit(fresh);const old=structuredClone(fresh);assert.equal(run(fresh,'Calibrate wristband').resolved,false);assert.deepEqual(fresh,old);assert.ok(!towerCullChoices(world,fresh).includes('Calibrate wristband'));}
 assert.equal(resolveTowerCull({id:'n',authored:true},s,interpret('Calibrate wristband'),move),undefined);
});
test('Rescue dice threshold, exactly one paid attempt, no secret or log disclosure, real saved costs and trust',()=>{
 for(const [calibrated,dice,success,chance] of [[false,9,false,55],[false,10,true,55],[true,6,false,70],[true,7,true,70]]){
  const s=make();if(calibrated)run(s,'Calibrate wristband');s.sceneEvents.push('cull');s.turn=8;
  const before=structuredClone(s);
  assert.match(run(s,'Can I help Kade rescue the recruits?').narration,new RegExp(chance+'%'));assert.deepEqual(s,before);
  for(const q of ['Help Kade guide the recruits to safety?','Help Kade guide the recruits to safety and then Rest','Can I rescue the recruits?']){assert.equal(run(s,q).resolved,false);assert.deepEqual(s,before);}
  assert.equal(run(s,'Help Kade guide the recruits to safety',()=>dice).resolved,true);
  assert.equal(s.towerCullResponse.outcome,success?'success':'failure');assert.equal(s.towerCullResponse.chance,chance);
  assert.equal(s.stats.energy,before.stats.energy-5);assert.equal(s.stats.hp,before.stats.hp-(success?0:8));assert.equal(s.stats.xp,before.stats.xp+(success?1:0));assert.equal(s.relationships[0].trust,success?1:0);
  assert.deepEqual(s.clues,before.clues);assert.deepEqual(s.inventory,before.inventory);assert.equal(s.towerLog,undefined);assert.equal(s.ending,undefined);assert.equal(s.towerCullResponse.rescued,success?2:0);
  const saved=structuredClone(s);assert.equal(run(s,'Help Kade guide the recruits to safety').resolved,false);assert.deepEqual(s,saved);
  assert.match(run(s,'Review the cull response').narration,success?/succeeded/:/failed/);assert.match(towerCullSummary(world,s),success?/succeeded/:/failed/);assert.match(towerCullEnding(world,s),/sister.*unconfirmed/);
 }
 const tired=make();tired.sceneEvents=['cull'];tired.stats.hp=4;tired.stats.energy=40;assert.match(run(tired,'Can I help Kade rescue the recruits?').narration,/30%.*up to 4 HP/s);run(tired,'Help Kade guide the recruits to safety',()=>1);assert.equal(tired.stats.hp,0);
 for(const edit of [s=>s.location='stair',s=>s.stats.energy=4,s=>s.stats.hp=0,s=>s.ending={id:'door'}]){const x=make();x.sceneEvents=['cull'];edit(x);const before=structuredClone(x);assert.equal(run(x,'Help Kade guide the recruits to safety').resolved,false);assert.deepEqual(x,before);}
});
test('Actual HTTP cull preparation, both endings, real rescue, 52 turns of memory and previous privacy preserved',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'irm-cull-')),child=spawn(process.execPath,['scripts/server.mjs'],{stdio:['ignore','pipe','inherit'],env:{...process.env,PORT:'0',IR_HOST:'127.0.0.1',IR_DATA_DIR:dir,VERCEL_OIDC_TOKEN:'unused',AI_GATEWAY_API_KEY:'unused'}});
 try{
  const [line]=await once(child.stdout,'data');const base='http://127.0.0.1:'+line.toString().match(/listening on (\d+)/)[1];
  const post=async(path,body)=>{const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json()};
  for(const ending of ['door','confront']){
   const id={world:'t',key:randomBytes(32).toString('hex')};let d=await post('/api/campaign',id);
   const send=async message=>d=await post('/api/story',{...id,revision:d.revision,requestId:randomBytes(16).toString('hex'),message});
   const ask=async(message,re)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,re,message);assert.deepEqual(d.state,before)};
   await ask('What equipment do I have?',/Interface Wristband/);await ask('Can I check my status window?',/First cull: not begun/);await ask('Calibrate wristband',/Read the interface log/);
   await send('Read the interface log');await send(ending==='door'?'Keep the log to yourself':'Show Kade the attempt log');
   if(ending==='door'){assert.ok(d.director.options.includes('Calibrate wristband'));await send('Calibrate wristband');assert.equal(d.state.stats.energy,98)}
   await send('Go upstairs');await send('Inspect the stairwell wall');await send('Go to Tower Lobby');await send('Question Warden Iri');
   while(d.state.turn<8){await send('Go to Stairwell Landing');await send('Go to Tower Lobby')}
   if(d.state.location!=='Tower Lobby — Floor 1')await send('Go to Tower Lobby');
   assert.ok(d.state.sceneEvents.includes('cull'));assert.ok(d.director.options.includes('Help Kade guide the recruits to safety'));
   await ask('Can I help Kade rescue the recruits?',ending==='door'?/70%/:/55%/);
   const before=structuredClone(d.state);await send('Help Kade guide the recruits to safety');
   assert.equal(d.state.turn,before.turn+1);assert.equal(d.state.stats.energy,before.stats.energy-5);assert.equal(d.state.towerLog,before.towerLog);assert.deepEqual(d.state.discovered,before.discovered);
   const record=structuredClone(d.state.towerCullResponse);await ask('Help Kade guide the recruits to safety',/Cull rescue/);
   if(ending==='door')for(let i=0;i<52;i++)await send(i%2===0?'Go to Stairwell Landing':'Go to Tower Lobby');
   d=await post('/api/campaign',{...id,resumeOnly:true});assert.deepEqual(d.state.towerCullResponse,record);
   await ask('Review the cull response',/Cull rescue/);await ask('Recap the story',/Cull rescue/);
   await send('Go to Floor 2 Gate');await send('Examine the seam in the Floor 2 gate');if(ending==='confront')await send('Go to Tower Lobby');
   await send(ending==='door'?'Open the door marked 0':'Confront Warden Iri');assert.equal(d.state.ending.id,ending);assert.match(d.narration,/recruits.*(?:unconfirmed|whereabouts)/s);assert.deepEqual(d.state.towerCullResponse,record);
   await ask('Review the cull response',/Cull rescue/);
  }
 }finally{child.kill();await rm(dir,{recursive:true,force:true});}
});
test('Failed rescue permits one separate intake check, with honest confirmation and no secret discovery',()=>{
 for(const die of [1,20]){
  const s=make();s.sceneEvents=['cull'];run(s,'Help Kade guide the recruits to safety',()=>1);
  const first=structuredClone(s.towerCullResponse),before=structuredClone(s);
  assert.ok(towerCullChoices(world,s).includes('Ask intake staff to check the recruits'));
  assert.match(run(s,'Can I ask intake staff to check the recruits?').narration,/75%/);
  assert.deepEqual(s,before);
  assert.equal(run(s,'Ask intake staff to check the recruits?',()=>{throw Error('rolled question')}).resolved,false);
  assert.deepEqual(s,before);
  const r=run(s,'Ask intake staff to check the recruits',()=>die);
  assert.equal(r.resolved,true);assert.equal(s.towerCullFollowup.found,die===20);
  assert.equal(s.stats.energy,before.stats.energy-3);
  assert.equal(s.stats.xp,before.stats.xp+(die===20?1:0));
  assert.deepEqual(s.towerCullResponse,first);assert.deepEqual(s.discovered,before.discovered);
  assert.equal(s.ending,undefined);assert.equal(s.towerLog,undefined);
  assert.match(towerCullEnding(world,s),die===20?/confirmed the two recruits/:/couldn’t confirm/);
  assert.match(run(s,'Are the two recruits safe?').narration,die===20?/confirmed both recruits arrived/:/still unconfirmed/);
  const after=structuredClone(s);assert.equal(run(s,'Ask intake staff to check the recruits').resolved,false);assert.deepEqual(s,after);
 }
 const s=make();assert.equal(run(s,'Ask intake staff to check the recruits').resolved,false);
 s.sceneEvents=['cull'];run(s,'Help Kade guide the recruits to safety',()=>1);
 for(const patch of [{location:'stair'},{stats:{...s.stats,energy:2}},{stats:{...s.stats,hp:0}},{ending:{id:'door'}}]){
  const a={...structuredClone(s),...patch},before=structuredClone(a);
  assert.equal(run(a,'Ask intake staff to check the recruits',()=>{throw Error('blocked rolled')}).resolved,false);assert.deepEqual(a,before);
 }
});
