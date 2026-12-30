import test from 'node:test';import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';import {once} from 'node:events';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomBytes} from 'node:crypto';
import {resolveAfterfallMeal,afterfallMealChoices,afterfallMealSummary} from '../lib/afterfall-meal.js';
import {resolveAfterfallSalvage} from '../lib/afterfall-salvage.js';import {interpret} from '../lib/intent.js';
const world={id:'a',authored:true};
const make=()=>({location:'shelter',discovered:['a1','a2'],clues:['voice','mud'],stats:{hp:100,hpMax:100,energy:100,energyMax:100,xp:2},inventory:[{name:'Ration Pack',qty:2}]});
const move=narration=>({narration,resolved:true});
const eat=(s,line)=>resolveAfterfallMeal(world,s,interpret(line),move);
const salvage=(s,line,roll=()=>{throw Error('Unexpected dice')})=>resolveAfterfallSalvage(world,s,interpret(line),move,roll);
test('One ration is real preparation, consumed exactly once, and modifies the actual salvage roll',()=>{
 for(const [roll,outcome] of [[7,'success'],[6,'failure']]){
  const s=make(),before=structuredClone(s);
  assert.match(eat(s,'Can I eat some food?').narration,/15 percentage points/);assert.deepEqual(s,before);
  assert.match(eat(s,'Eat a ration?').narration,/No action taken/);assert.deepEqual(s,before);
  assert.match(eat(s,'Eat a ration and then Rest').narration,/No ration was eaten/);assert.deepEqual(s,before);
  assert.ok(afterfallMealChoices(world,s).includes('Eat a ration'));
  assert.equal(eat(s,'Eat a ration').resolved,true);assert.equal(s.inventory[0].qty,1);assert.equal(s.afterfallMealFocus,true);
  assert.deepEqual(s.stats,before.stats);assert.deepEqual(s.clues,before.clues);
  const ready=structuredClone(s);assert.match(eat(s,'Eat a ration').narration,/Save the ration/);assert.deepEqual(s,ready);
  s.location='gate';assert.match(salvage(s,'Review gate salvage').narration,/70%/);
  assert.equal(salvage(s,'Retrieve the gate-side ration',()=>roll).resolved,true);assert.equal(s.afterfallSalvage.outcome,outcome);
  assert.equal(s.afterfallSalvage.chance,70);assert.equal(s.afterfallSalvage.mealFocusUsed,true);assert.equal(s.afterfallMealFocus,undefined);
  assert.equal(s.stats.energy,95);assert.equal(s.inventory[0].qty,outcome==='success'?2:1);
  const prior=structuredClone(s);assert.match(salvage(s,'Retrieve the gate-side ration').narration,/finished|Nothing further/);assert.deepEqual(s,prior);
  s.location='shelter';assert.match(eat(s,'Eat a ration').narration,/\+5 energy/);assert.equal(s.stats.energy,100);assert.equal(s.afterfallMealFocus,undefined);
  assert.match(afterfallMealSummary(world,s),/Rations eaten: 2; 5 energy recovered/);
 }
});
test('Food does not heal HP, create clues, imply hunger or consume on blocked/ambiguous actions',()=>{
 const s=make();s.stats.energy=20;s.stats.hp=50;
 assert.equal(eat(s,'Eat some food').resolved,true);assert.equal(s.stats.energy,55);assert.equal(s.stats.hp,50);
 assert.equal(eat(s,'Consume one ration pack').resolved,true);assert.equal(s.stats.energy,90);assert.equal(s.afterfallMealFocus,true);assert.equal(s.inventory.length,0);
 const before=structuredClone(s);assert.match(eat(s,'What happens if I run out of food?').narration,/no hunger countdown/);
 assert.match(eat(s,'Eat a ration').narration,/no Ration Pack/);assert.deepEqual(s,before);
 for(const patch of [s=>s.location='gate',s=>s.stats.hp=0,s=>s.ending={id:'salt'}]){
  const t=make();patch(t);const prior=structuredClone(t);assert.equal(eat(t,'Eat a ration').resolved,false);assert.deepEqual(t,prior);
 }
 for(const phrase of ['Do not eat a ration','Eat two rations','Eat a ration if I am hungry','Eat a ration after I rest','Give Tomas a ration']){const t=make();const prior=structuredClone(t);eat(t,phrase);assert.deepEqual(t,prior,phrase);}
 const t=make();t.discovered=[];assert.match(eat(t,'Can the mimic get inside?').narration,/not checked the threshold/);assert.doesNotMatch(eat(t,'Can the mimic get inside?').narration,/scraped clean|mimic/i);
 assert.equal(resolveAfterfallMeal({id:'h'},t,interpret('Eat a ration'),move),undefined);
});
test('Actual Afterfall both endings with a consumed pack, real shared supply and remembered retrieval',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'irm-meal-')),child=spawn(process.execPath,['scripts/server.mjs'],{stdio:['ignore','pipe','inherit'],env:{...process.env,PORT:'0',IR_HOST:'127.0.0.1',IR_DATA_DIR:dir,VERCEL_OIDC_TOKEN:'unused',AI_GATEWAY_API_KEY:'unused'}});
 try{
 const [line]=await once(child.stdout,'data');const base='http://127.0.0.1:'+line.toString().match(/listening on (\d+)/)[1];
 const post=async(path,body)=>{const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json()};
 const outcomes=new Set();
 for(let i=0;i<12;i++){
 const id={world:'a',key:randomBytes(32).toString('hex')};let d=await post('/api/campaign',id);
 const send=async message=>d=await post('/api/story',{...id,revision:d.revision,requestId:randomBytes(16).toString('hex'),message});
 const unchanged=async(message,expected)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,expected);assert.deepEqual(d.state,before)};
 if(i===0){await unchanged('Is it safe here?',/steel gate is shut/);await unchanged('Can I barricade the door?',/No barricade/);await unchanged('Check the door lock',/steel gate is shut/);await unchanged('Can I eat some food?',/15 percentage points/);}
 await send('Listen to the recording of the voice');await send('Eat a ration');assert.equal(d.state.turn,2);assert.equal(d.state.afterfallMeals.eaten,1);
 await send('Give Tomas a ration');assert.equal(d.state.afterfallRations.tomas,true);assert.ok(!d.state.inventory.some(v=>v.name==='Ration Pack'));
 await unchanged('Give Rook a ration',/don’t have a ration pack/);
 await send('Go to Sealed Gate');await send('Examine the mud at the gate');await unchanged('Review gate salvage',/70%/);
 await send('Retrieve the gate-side ration');const record=structuredClone(d.state.afterfallSalvage);outcomes.add(record.outcome);assert.equal(record.mealFocusUsed,true);
 assert.equal(d.state.stats.energy,95);assert.equal(d.state.afterfallMealFocus,undefined);
 if(i===0){for(let j=0;j<52;j++)await send(j%2===0?'Go to Evacuation Shelter':'Go to Sealed Gate');}
 d=await post('/api/campaign',{...id,resumeOnly:true});assert.deepEqual(d.state.afterfallSalvage,record);
 await unchanged('Recap the story',/Rations eaten: 1/);
 await send('Go to Evacuation Shelter');
 if(record.outcome==='success'){await send('Eat a ration');assert.equal(d.state.stats.energy,100);assert.equal(d.state.afterfallMeals.eaten,2);}
 else await unchanged('Eat a ration',/no Ration Pack/);
 await send('Go to Ventilation Corridor');await send('Inspect the vent grates');
 await send('Go to Evacuation Shelter');await send('Study the radio log');await send('Go to Ventilation Corridor');
 await send(i%2?'Lead the survivors out through the vents':'Re-salt the vent grates');assert.ok(d.state.ending);
 assert.match(d.narration,/You ate/);assert.match(d.narration,/ration you gave him/);
 }
 console.log('Actual meal-prepared retrieval results:',[...outcomes]);
 }finally{child.kill();await rm(dir,{recursive:true,force:true});}
});
