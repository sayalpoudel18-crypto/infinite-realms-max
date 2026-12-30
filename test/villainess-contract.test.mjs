import test from 'node:test';import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';import {once} from 'node:events';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomBytes} from 'node:crypto';
import {resolveContractCopy,contractCopyChoices,contractCopySummary,contractCopyEnding} from '../lib/villainess-contract.js';import {interpret} from '../lib/intent.js';
const world={id:'v',authored:true};
const make=()=>({location:'study',discovered:['v1'],clues:['seal'],sceneEvents:[],stats:{gold:50,xp:1,hp:100,energy:100},inventory:[{name:'Engagement Contract',qty:1}]});
const move=narration=>({narration,resolved:true});const run=(s,line)=>resolveContractCopy(world,s,interpret(line),move);
test('Contract copy spends real gold once, remembers only earned comparisons, and deposit exchanges item for a receipt',()=>{
 const s=make(),before=structuredClone(s);
 for(const q of ['Can I make a copy of the contract?','Copy the contract?','Copy the contract and then Rest','Can I cancel the engagement?','Who am I engaged to?','What rank is my family?']){
  assert.equal(run(s,q).resolved,false,q);assert.deepEqual(s,before,q);
 }
 assert.match(run(s,'What rank is my family?').narration,/rank or title.*not established/);assert.doesNotMatch(run(s,'What rank is my family?').narration,/northern/);
 assert.match(run(s,'Copy the contract').narration,/−2 in-game gold/);assert.equal(s.stats.gold,48);assert.equal(s.stats.xp,1);
 assert.equal(s.contractCopy.ink,false);assert.equal(s.inventory.filter(i=>i.name==='Marked contract copy').length,1);assert.equal(s.inventory.length,2);
 assert.equal(s.ending,undefined);assert.deepEqual(s.clues,before.clues);
 s.discovered.push('v2');assert.match(run(s,'Review my contract copy').narration,/ink comparison was not recorded/);
 const copied=structuredClone(s);assert.match(run(s,'Copy the contract').narration,/already made/);assert.deepEqual(s,copied);
 assert.match(run(s,'Deposit the sealed contract copy').narration,/Go to the Court Hearing/);
 s.location='court';assert.match(run(s,'Deposit the sealed contract copy').narration,/No summons/);
 s.sceneEvents.push('hearing');const ready=structuredClone(s);
 assert.match(run(s,'Can I file the copy of the contract at court?').narration,/not choose/);assert.deepEqual(s,ready);
 assert.match(run(s,'Deposit the sealed contract copy').narration,/Sealed copy receipt added/);assert.equal(s.stats.gold,48);assert.equal(s.contractCopy.filed,true);assert.equal(s.ending,undefined);assert.deepEqual(s.clues,before.clues);
 assert.equal(s.inventory.filter(i=>i.name==='Engagement Contract').length,1);assert.equal(s.inventory.filter(i=>i.name==='Sealed copy receipt').length,1);assert.ok(!s.inventory.some(i=>i.name==='Marked contract copy'));
 assert.equal(s.odileWitness,undefined);assert.match(contractCopySummary(world,s),/Odile’s name is not on it/);
 const done=structuredClone(s);assert.match(run(s,'Deposit the sealed contract copy').narration,/already/);assert.deepEqual(s,done);
 assert.match(contractCopyEnding(world,s,'chancellor'),/without a public ruling/);
});
test('Copy and deposit require actual document, gold, location, no hidden ink or compound action',()=>{
 for(const change of [s=>s.discovered=[],s=>s.location='hall',s=>s.inventory=[],s=>s.stats.gold=1,s=>s.ending={id:'court'}]){
  const s=make();change(s);const before=structuredClone(s);assert.equal(run(s,'Copy the contract').resolved,false);assert.deepEqual(s,before);
 }
 const s=make();s.discovered.push('v2');assert.equal(run(s,'Copy the contract').resolved,true);assert.equal(s.contractCopy.ink,true);
 s.location='court';s.sceneEvents.push('hearing');s.inventory=s.inventory.filter(i=>i.name!=='Marked contract copy');const before=structuredClone(s);
 assert.match(run(s,'Deposit the sealed contract copy').narration,/not in your inventory/);assert.deepEqual(s,before);
 assert.equal(resolveContractCopy({id:'a',authored:true},s,interpret('Copy the contract'),move),undefined);
});
test('Both actual endings with private or deposited copy and Odile decision; 50+ resolved turns keep exact record',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'irm-contract-')),child=spawn(process.execPath,['scripts/server.mjs'],{stdio:['ignore','pipe','inherit'],env:{...process.env,PORT:'0',IR_HOST:'127.0.0.1',IR_DATA_DIR:dir,VERCEL_OIDC_TOKEN:'unused',AI_GATEWAY_API_KEY:'unused'}});
 try{
 const [line]=await once(child.stdout,'data');const base='http://127.0.0.1:'+line.toString().match(/listening on (\d+)/)[1];
 const post=async(path,body)=>{const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json()};
 for(const ending of ['court','chancellor'])for(const filed of [true,false]){
 const id={world:'v',key:randomBytes(32).toString('hex')};let d=await post('/api/campaign',id);
 const send=async message=>d=await post('/api/story',{...id,revision:d.revision,requestId:randomBytes(16).toString('hex'),message});
 const ask=async(message,expected)=>{const before=structuredClone(d.state);await send(message);assert.match(d.narration,expected);assert.deepEqual(d.state,before)};
 await ask('Who am I engaged to?',/identity is not established/);await ask('What rank is my family?',/rank or title/);await ask('Can I cancel the engagement?',/Follow the seal/);
 await ask('Copy the contract',/Inspect the engagement contract first/);await send('Inspect the engagement contract');
 if(!filed)await send('Compare the signature ink');
 await ask('Can I make a copy of the contract?',/2 in-game gold/);
 await send('Copy the contract');assert.equal(d.state.stats.gold,48);assert.equal(d.state.contractCopy.ink,!filed);
 if(filed)await send('Compare the signature ink');
 await send(ending==='court'?'Ask Odile to testify':'Keep Odile out of it');
 while(d.state.discovered.length<4)await send(d.director.options[0]);
 if(filed){
  await send('Go to Court Hearing');await send('Deposit the sealed contract copy');assert.equal(d.state.contractCopy.filed,true);assert.equal(d.state.ending,undefined);
  assert.match(d.director.courtStatus.copy,/lodged under seal/);
 }
 if(ending==='court'&&filed){await send('Go to Your Study');for(let i=0;i<52;i++)await send(i%2===0?'Go to Ballroom Gallery':'Go to Your Study');}
 const old=structuredClone(d.state.contractCopy);d=await post('/api/campaign',{...id,resumeOnly:true});assert.deepEqual(d.state.contractCopy,old);
 await ask('Recap the story',/Marked contract copy/);await ask('Review my contract copy',filed?/lodged under seal/:/kept privately/);
 await send(ending==='court'?'Go to Court Hearing':'Go to Ballroom Gallery');
 const choice=d.director.options.find(x=>ending==='court'?/present.*court/i.test(x):/confront.*privately/i.test(x));assert.ok(choice,d.director.options);
 await send(choice);assert.equal(d.state.ending.id,ending);assert.match(d.narration,filed?(ending==='court'?/sealed-copy receipt/:/without a public ruling/):/never lodged/);
 assert.match(d.narration,ending==='court'?/Odile steps to the docket/:/witness book/);
 }
 }finally{child.kill();await rm(dir,{recursive:true,force:true});}
});
