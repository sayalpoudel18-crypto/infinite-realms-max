import test from 'node:test';import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';import {once} from 'node:events';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomBytes} from 'node:crypto';
import {buildCustomWorld} from '../lib/custom.js';import {startAdventure} from '../lib/adventure.js';import {resolveHorrorExit,horrorExitChoices,horrorExitSummary,horrorExitEnding} from '../lib/horror-exit.js';import {interpret} from '../lib/intent.js';
const custom={genre:'Horror',title:'The Last Lantern',setting:'Ash House',hero:'Ari',companion:'Kai',goal:'Survive the night'};
const w=buildCustomWorld(custom),make=()=>startAdventure(w).state,run=(s,line)=>resolveHorrorExit(w,s,interpret(line),n=>({narration:n,resolved:true}));
test('Horror safety, equipment, exit and companion questions stay factual and free',()=>{
 const s=make(),old=structuredClone(s);
 for(const [q,re] of [['Am I trapped?',/locked/],['Can I leave the house?',/Entrance Hall/],['Where is the exit?',/2 energy/],['What is listening?',/not identified/],['Is Kai safe?',/No injury/],['What equipment do I have?',/Traveller’s Kit/],['Can I use my flashlight?',/No separate flashlight/],['Can I call for help?',/No working phone/],['Can I hide?',/No hiding mechanic/],['Can I listen to the voice?',/not identified/],['Ask Kai if we should run',/Kai says/],['Can I cover the scratches?',/Inspect the door/],['Test the entrance door?',/No action taken/],['Test the entrance door and then Rest',/one action/]]){
  const r=run(s,q);assert.match(r.narration,re,q);assert.equal(r.resolved,false);assert.deepEqual(s,old,q);
 }
 assert.equal(run(s,"Don't open the door"),undefined);assert.equal(resolveHorrorExit({...w,id:'p10'},s,interpret('Test the entrance door'),()=>{}),undefined);
});
test('Exit check is optional, one time, location/resource guarded and does not solve the bargain',()=>{
 const s=make(),old=structuredClone(s);assert.ok(horrorExitChoices(w,s).includes('Test the entrance door'));
 assert.equal(run(s,'Test the entrance door').resolved,true);assert.equal(s.stats.energy,98);assert.equal(s.horrorExit.turn,1);assert.deepEqual(s.clues,old.clues);assert.deepEqual(s.inventory,old.inventory);assert.equal(s.stats.xp,old.stats.xp);
 const saved=structuredClone(s);assert.equal(run(s,'Test the entrance door').resolved,false);assert.deepEqual(s,saved);assert.match(run(s,'Review the exit check').narration,/Entrance check/);assert.match(horrorExitSummary(w,s),/door remains shut/);assert.match(horrorExitEnding(w,s),/did not open/);
 for(const edit of [s=>s.location='l2',s=>s.stats.energy=1,s=>s.stats.hp=0,s=>s.ending={id:'a'}]){const x=make();edit(x);const before=structuredClone(x);assert.equal(run(x,'Test the entrance door').resolved,false);assert.deepEqual(x,before);assert.ok(!horrorExitChoices(w,x).includes('Test the entrance door'));}
});
test('Actual HTTP exit check survives 52 moves, both preparations and both endings',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'irm-exit-')),child=spawn(process.execPath,['scripts/server.mjs'],{stdio:['ignore','pipe','inherit'],env:{...process.env,PORT:'0',IR_HOST:'127.0.0.1',IR_DATA_DIR:dir,VERCEL_OIDC_TOKEN:'unused',AI_GATEWAY_API_KEY:'unused'}});
 try{
  const [line]=await once(child.stdout,'data');const base='http://127.0.0.1:'+line.toString().match(/listening on (\d+)/)[1];
  const post=async(path,body)=>{const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json()};
  for(const ending of ['a','b']){
   const id={world:w.id,custom,key:randomBytes(32).toString('hex')};let d=await post('/api/campaign',id);
   const send=async message=>d=await post('/api/story',{...id,revision:d.revision,requestId:randomBytes(16).toString('hex'),message});
   const ask=async(message,re)=>{const old=structuredClone(d.state);await send(message);assert.match(d.narration,re,message);assert.deepEqual(d.state,old,message)};
   await ask('Ask Kai if we should run',/Kai says/);await ask('Can I leave the house?',/locked/);
   await send('Test the entrance door');assert.equal(d.state.stats.energy,98);const record=structuredClone(d.state.horrorExit);
   await ask('Test the entrance door',/already tested/);
   if(ending==='a')for(let i=0;i<52;i++)await send(i%2===0?'Go to Cellar':'Go to Entrance Hall');
   d=await post('/api/campaign',{...id,resumeOnly:true});assert.deepEqual(d.state.horrorExit,record);await ask('Recap the story',/Entrance check/);
   for(let n=0;d.state.clues.length<4&&n<12;n++)await send(d.director.options[0]);assert.equal(d.state.clues.length,4);
   await send(ending==='a'?'Copy the ritual warning':'Agree on a retreat signal');assert.ok(d.state.horrorPreparation);
   await send(w.finale.options.find(o=>o.id===ending).message);assert.equal(d.state.ending.id,ending);assert.match(d.narration,/entrance resisted/);assert.equal(d.state.stats.energy,98);assert.deepEqual(d.state.horrorExit,record);
   await ask('Can I leave the house?',/entrance opened/);
  }
 }finally{child.kill();await rm(dir,{recursive:true,force:true});}
});
