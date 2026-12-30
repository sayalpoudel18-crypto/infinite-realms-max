import test from 'node:test';import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';import {once} from 'node:events';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomBytes} from 'node:crypto';
import {buildCustomWorld} from '../lib/custom.js';import {startAdventure} from '../lib/adventure.js';import {resolveMysteryReceipt,mysteryReceiptChoices,mysteryReceiptSummary,mysteryReceiptEnding} from '../lib/mystery-case-notes.js';import {interpret} from '../lib/intent.js';
const custom={genre:'Mystery',title:'Harbor of Secrets',setting:'Grayhaven',hero:'Ari',companion:'Kai',goal:'Find the truth'};
const w=buildCustomWorld(custom),make=()=>startAdventure(w).state,run=(s,line)=>resolveMysteryReceipt(w,s,interpret(line),n=>({narration:n,resolved:true}));
test('Basic case, inventory, camera, police, note and witness questions are accurate and do not reveal unearned evidence',()=>{
 const s=make(),before=structuredClone(s);
 for(const [q,re] of [['What is the case about?',/hidden buyer/],['Who is the victim?',/No named victim/],['What equipment do I have?',/Traveller’s Kit ×1/],['Can I take notes?',/automatically keeps/],['Do I have a camera?',/No working camera/],['Can I call the police?',/No call made/],['Can I examine the crime scene?',/Search the scene/],['Can I take a photo of evidence?',/No photograph taken/],['Can I copy the receipt?',/Once you find the receipt/],['Can I take the receipt with me?',/not found a receipt/],['Who signed it?',/hidden buyer/],['Can I ask the witness to help?',/Check the purchase records/],['Copy the receipt and then Rest',/one action or question/]]){
  const r=run(s,q);assert.match(r.narration,re,q);assert.doesNotMatch(r.narration,/bagged|behind the desk|inked over|blacked out|signature in full/);assert.ok(!r.narration.includes(w.npcs.vil.name));assert.equal(r.resolved,false);assert.deepEqual(s,before,q);
 }
 assert.equal(run(s,"Don't copy the receipt"),undefined);
 assert.equal(run(s,'Can I record the evidence?'),undefined); // preserve existing generic Journal answer
 assert.equal(resolveMysteryReceipt({...w,id:'p9'},s,interpret('Copy the receipt'),()=>{}),undefined);
});
test('Receipt copy is a single paid, actual inventory note; exact earned source and stage-based signature facts remain separate',()=>{
 const s=make();s.clues=[w.clues.x1.text];s.discovered=['x1'];s.turn=1;const old=structuredClone(s);
 assert.ok(mysteryReceiptChoices(w,s).includes('Copy the receipt details'));assert.match(run(s,'Can I copy the receipt?').narration,/1 energy/);assert.deepEqual(s,old);
 assert.equal(run(s,'Copy the receipt').resolved,true);assert.equal(s.stats.energy,99);assert.equal(s.mysteryReceiptNote.turn,2);assert.equal(s.mysteryReceiptNote.source,old.clues[0]);assert.ok(s.inventory.some(x=>x.name==='Receipt detail note'&&x.qty===1));assert.deepEqual(s.clues,old.clues);assert.deepEqual(s.relationships,old.relationships);assert.equal(s.stats.xp,old.stats.xp);
 const saved=structuredClone(s);assert.match(run(s,'Copy the receipt').narration,/No second copy/);assert.deepEqual(s,saved);assert.deepEqual(mysteryReceiptChoices(w,s),['Review the receipt note']);assert.match(mysteryReceiptSummary(w,s),/Recorded Journal finding/);assert.match(mysteryReceiptEnding(w,s),/not a substitute/);
 assert.match(run(s,'Who signed it?').narration,/buyer.*not recorded/);s.clues.push(w.clues.x2.text);assert.match(run(s,'Who signed it?').narration,/blacked out/);s.clues.push(w.clues.x3.text);assert.match(run(s,'Who signed it?').narration,/not yet a signed purchase record/);s.clues.push(w.clues.x4.text);assert.match(run(s,'Who signed it?').narration,/signature is on the purchase file/);
 for(const edit of [s=>s.location='l2',s=>s.stats.energy=0,s=>s.stats.hp=0,s=>s.ending={id:'a'}]){const x=make();x.clues=['first'];edit(x);const before=structuredClone(x);assert.equal(run(x,'Copy the receipt').resolved,false);assert.deepEqual(x,before);assert.ok(!mysteryReceiptChoices(w,x).includes('Copy the receipt details'));}
});
test('Actual HTTP case note, 52 movement turns and both existing witness arrangements and endings',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'irm-receipt-')),child=spawn(process.execPath,['scripts/server.mjs'],{stdio:['ignore','pipe','inherit'],env:{...process.env,PORT:'0',IR_HOST:'127.0.0.1',IR_DATA_DIR:dir,VERCEL_OIDC_TOKEN:'unused',AI_GATEWAY_API_KEY:'unused'}});
 try{
  const [line]=await once(child.stdout,'data');const base='http://127.0.0.1:'+line.toString().match(/listening on (\d+)/)[1];
  const post=async(path,body)=>{const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json()};
  for(const ending of ['a','b']){
   const id={world:w.id,custom,key:randomBytes(32).toString('hex')};let d=await post('/api/campaign',id);
   const send=async message=>d=await post('/api/story',{...id,revision:d.revision,requestId:randomBytes(16).toString('hex'),message});
   const ask=async(message,re)=>{const old=structuredClone(d.state);await send(message);assert.match(d.narration,re,message);assert.deepEqual(d.state,old,message)};
   await ask('What equipment do I have?',/Traveller’s Kit/);await ask('Ask Kai what we know about the case',/Kai says.*hidden buyer/s);await ask('Can I copy the receipt?',/Search the scene/);
   await send(d.director.options[0]);await ask('Can I copy the receipt?',/1 energy/);await ask('Can I record the evidence?',/A detail the police missed/);assert.ok(d.director.options.includes('Copy the receipt details'));await send('Copy the receipt details');assert.equal(d.state.stats.energy,99);assert.equal(d.state.turn,2);
   const note=structuredClone(d.state.mysteryReceiptNote);await ask('Copy the receipt',/No second copy/);await ask('What does the receipt mean?',/bagged a torn receipt/);
   if(ending==='a')for(let i=0;i<52;i++)await send(i%2===0?'Go to Records Office':'Go to The Scene');
   d=await post('/api/campaign',{...id,resumeOnly:true});assert.deepEqual(d.state.mysteryReceiptNote,note);await ask('Recap the story',/Receipt detail note made/);
   for(let n=0;d.state.clues.length<3&&n<10;n++)await send(d.director.options[0]);assert.equal(d.state.clues.length,3);
   await send(ending==='a'?'Escort the witness to the Records Office':'Arrange a witness check-in');assert.equal(d.state.mysteryWitnessPlan,ending==='a'?'escort':'check-in');
   while(d.state.clues.length<4)await send(d.director.options[0]);await ask('Who signed it?',/signature is on the purchase file/);
   await send(w.finale.options.find(o=>o.id===ending).message);assert.equal(d.state.ending.id,ending);assert.match(d.narration,/handwritten receipt note remains/);assert.match(d.narration,ending==='a'?/office clerk stays with/:/agreed check-in/);assert.equal(d.state.stats.energy,99);assert.deepEqual(d.state.mysteryReceiptNote,note);
   await ask('Review the receipt note',/Receipt detail note made/);
  }
 }finally{child.kill();await rm(dir,{recursive:true,force:true});}
});
