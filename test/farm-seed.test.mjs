import test from 'node:test';import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';import {once} from 'node:events';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomBytes} from 'node:crypto';
test('Reserved apple seed is actually handed over once, survives reload and pays off in either ending',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'irm-seed-')),child=spawn(process.execPath,['scripts/server.mjs'],{stdio:['ignore','pipe','inherit'],env:{...process.env,PORT:'0',IR_HOST:'127.0.0.1',IR_DATA_DIR:dir}});
 try{
 const [line]=await once(child.stdout,'data'),base='http://127.0.0.1:'+line.toString().match(/listening on (\d+)/)[1];
 const post=async(path,body)=>{let r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json()};
 for(const end of ['a','b']){
 const id={world:'p8',key:randomBytes(32).toString('hex')};let d=await post('/api/campaign',id);
 const send=async message=>d=await post('/api/story',{...id,revision:d.revision,requestId:randomBytes(16).toString('hex'),message});
 const ask=async(message,pattern)=>{let before=structuredClone(d.state);await send(message);assert.match(d.narration,pattern,message);assert.deepEqual(d.state,before)};
 await ask('Where is my apple seed?',/in your inventory/);
 await ask('Reserve the apple seed for spring',/Finish looking for the missing warmth/);
 for(let i=0;i<12&&d.state.clues.length<4;i++)await send(d.director.options[0]);
 assert.equal(d.state.clues.length,4);
 if(d.state.location!=='l1')await send('Go to Farm Orchard');
 await ask('Can I reserve the apple seed for spring?',/2 energy/);
 let before=structuredClone(d.state);await send('Reserve the apple seed for spring');
 assert.equal(d.state.turn,before.turn+1);assert.equal(d.state.stats.energy,before.stats.energy-2);
 assert.equal(d.state.farmPreparation.id,'seed');assert.ok(!d.state.inventory.some(i=>i.name==='Warm apple seed'&&i.qty>0));
 d=await post('/api/campaign',{...id,resumeOnly:true});
 await ask('Where is my apple seed?',/Nuri has the wrapped apple seed/);
 await ask('Can I plant the seed?',/gave Nuri the warm apple seed/);
 await ask('Accept a warm apple seed',/already has your seed/);
 await ask('Reserve the apple seed for spring',/already completed your one spring preparation/);
 await ask('Recap the story',/give Nuri the warm apple seed/);
 await send(end==='a'?'Warm the orchard for the fair':'Keep the seed sacks warm');
 assert.equal(d.state.ending.id,end);assert.match(d.narration,/apple seed/);
 }
 }finally{child.kill();await rm(dir,{recursive:true,force:true})}
});
