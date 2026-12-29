import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {resolveAfterfallSalvage,afterfallSalvageChoices} from '../lib/afterfall-salvage.js';
import {interpret} from '../lib/intent.js';
const world={id:'a',authored:true};
const make=()=>({location:'gate',discovered:['a1','a2'],clues:['voice','mud'],stats:{hp:100,hpMax:100,energy:100,energyMax:100,xp:2},inventory:[{name:'Ration Pack',qty:2}]});
const move=narration=>({narration,resolved:true});
const run=(s,line,roll=()=>20)=>resolveAfterfallSalvage(world,s,interpret(line),move,roll);
test('gate retrieval hit and miss have real costs, fatigue modifiers and capped injury',()=>{
  const hit=make(),miss=make();
  assert.match(run(hit,'Review gate salvage').narration,/55%/);
  assert.equal(run(hit,'Retrieve the gate-side ration',()=>10).resolved,true);
  assert.equal(hit.stats.energy,95);assert.equal(hit.stats.xp,3);assert.equal(hit.inventory[0].qty,3);assert.equal(hit.stats.hp,100);
  assert.equal(hit.afterfallSalvage.outcome,'success');assert.equal(hit.afterfallSalvage.chance,55);
  miss.stats.energy=49;miss.stats.hp=7;
  assert.match(run(miss,'Review gate salvage').narration,/30%/);
  assert.equal(run(miss,'Try to grab the ration at the gate',()=>14).resolved,true);
  assert.equal(miss.stats.hp,0);assert.equal(miss.stats.energy,44);assert.equal(miss.stats.xp,2);assert.equal(miss.inventory[0].qty,2);
  assert.deepEqual(miss.clues,['voice','mud']);assert.equal(miss.ending,undefined);
  const before=structuredClone(miss);assert.equal(run(miss,'Retrieve the gate-side ration').resolved,false);assert.deepEqual(miss,before);
});
test('gate retrieval is explicit and guarded without consuming randomness',()=>{
  for(const line of ['Could I retrieve the gate-side ration?','Retrieve the gate-side ration?','Do not retrieve the gate-side ration','Retrieve the gate-side ration and then Rest','Retrieve the gate-side ration after I rest','Review gate salvage']){
    const s=make(),before=structuredClone(s);assert.equal(run(s,line,()=>{throw Error('roll must not run')}).resolved,false,line);assert.deepEqual(s,before,line);
  }
  for(const mutate of [s=>s.discovered=['a1'],s=>s.location='shelter',s=>s.stats.hp=0,s=>s.stats.energy=4,s=>s.ending={id:'salt'}]){
    const s=make();mutate(s);const before=structuredClone(s);assert.equal(run(s,'Retrieve the gate-side ration',()=>{throw Error('roll must not run')}).resolved,false);assert.deepEqual(s,before);assert.ok(!afterfallSalvageChoices(world,s).includes('Retrieve the gate-side ration'));
  }
  assert.equal(resolveAfterfallSalvage({id:'n',authored:true},make(),interpret('Retrieve the gate-side ration'),move),undefined);
});
test('local HTTP gate retrieval persists once with receipt and both unchanged finale choices',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'irm-salvage-'));
  const child=spawn(process.execPath,['scripts/server.mjs'],{stdio:['ignore','pipe','inherit'],env:{...process.env,PORT:'0',IR_HOST:'127.0.0.1',IR_DATA_DIR:dir,VERCEL_OIDC_TOKEN:'unused',AI_GATEWAY_API_KEY:'unused'}});
  try {
    const [line]=await once(child.stdout,'data');const base='http://127.0.0.1:'+line.toString().match(/listening on (\d+)/)[1];
    const key=randomBytes(32).toString('hex'), id={world:'a',key};
    const post=async(path,body)=>{const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json()};
    let d=await post('/api/campaign',id);
    const send=async(message)=>{d=await post('/api/story',{...id,revision:d.revision,requestId:randomBytes(16).toString('hex'),message});return d};
    for(const line of ['Listen to the recording of the voice','Go to Sealed Gate','Examine the mud at the gate'])await send(line);
    assert.ok(d.director.options.includes('Retrieve the gate-side ration'));
    const before=structuredClone(d.state);
    await send('Retrieve the gate-side ration?');assert.deepEqual(d.state,before);
    const request={...id,revision:d.revision,requestId:randomBytes(16).toString('hex'),message:'Retrieve the gate-side ration'};
    d=await post('/api/story',request);assert.equal(d.state.turn,before.turn+1);assert.equal(d.state.stats.energy,before.stats.energy-5);
    assert.ok(['success','failure'].includes(d.state.afterfallSalvage.outcome));assert.deepEqual(d.state.clues,before.clues);assert.equal(d.state.ending,undefined);
    const replay=await post('/api/story',request);assert.equal(replay.duplicate,true);assert.deepEqual(replay.state,d.state);
    d=await post('/api/campaign',{...id,resumeOnly:true});const saved=structuredClone(d.state);await send('Retrieve the gate-side ration');assert.deepEqual(d.state,saved);
    for(const line of ['Go to Ventilation Corridor','Inspect the vent grates','Go to Evacuation Shelter','Study the radio log','Go to Ventilation Corridor'])await send(line);
    assert.equal(d.state.discovered.length,4);assert.ok(d.director.options.some(s=>/salt/i.test(s)));assert.ok(d.director.options.some(s=>/survivors|everyone/i.test(s)));
  } finally {child.kill();await rm(dir,{recursive:true,force:true});}
});
