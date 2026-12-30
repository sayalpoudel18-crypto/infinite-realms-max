import test from 'node:test';import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';import {once} from 'node:events';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomBytes} from 'node:crypto';
import {buildCustomWorld} from '../lib/custom.js';import {startAdventure} from '../lib/adventure.js';import {resolveShopWork,shopWorkChoices,shopWorkSummary,shopWorkEnding} from '../lib/shop-work.js';import {interpret} from '../lib/intent.js';
const custom={genre:'Slice of Life',title:'Market Days',setting:'Willowbrook',hero:'Ari',companion:'Kai',goal:'Build a peaceful life',supplies:'scarce'};
const w=buildCustomWorld(custom),make=()=>{const s=startAdventure(w).state;s.location='l2';s.clues=['pantry'];s.discovered=['x1'];s.turn=2;return s};
const run=(s,line,roll=()=>{throw Error('Unexpected dice')})=>resolveShopWork(w,s,interpret(line),n=>({narration:n,resolved:true}),undefined,roll);
test('Custom shop answers everyday questions and never accepts a contract on a question or compound command',()=>{
 const s=make(),before=structuredClone(s);
 for(const [q,re] of [['What can I do for work?',/guaranteed 3/],['How can I earn mony?',/7 in-game gold/],['Where do I live?',/not simulated/],['Can I buy a house?',/No house bought/],['Can I help out in town?',/commission/],['Can I get some food?',/does not track hunger/],['What is the time of day?',/no running clock/],['What is my goal?',/Chapter objective.*1\/4 clues.*Build a peaceful life/s],['Can I deliver the rush order?',/No action taken/],['Pack market orders?',/No action taken/],['Pack market orders and then Rest',/one action/],['Help with the work',/Choose the packing or rush job/]]){
  const r=run(s,q);assert.match(r.narration,re,q);assert.equal(r.resolved,false);assert.deepEqual(s,before);
 }
 assert.equal(run(s,"Don't deliver the rush order"),undefined);
 assert.equal(resolveShopWork({...w,id:'p8'},s,interpret('Pack market orders'),()=>{}),undefined);
});
test('One market commission: guaranteed wages, exact rush success/failure thresholds, fatigue, no double pay or stock/quest change',()=>{
 for(const [action,die,ok,wage,cost] of [['Pack market ordres',undefined,true,3,3],['Deliver the rush order',8,false,0,4],['Deliver the rush order',9,true,7,4]]){
  const s=make(),old=structuredClone(s);assert.ok(shopWorkChoices(w,s).includes('Pack market orders'));
  assert.equal(run(s,action,die===undefined?undefined:()=>die).resolved,true);
  assert.equal(s.stats.energy,old.stats.energy-cost);assert.equal(s.stats.gold,old.stats.gold+wage);assert.equal(s.stats.xp,old.stats.xp);assert.equal(s.stats.hp,old.stats.hp);assert.equal(s.shopWork.success,ok);assert.equal(s.shopWork.gold,wage);assert.equal(s.shopWork.turn,3);assert.deepEqual(s.clues,old.clues);assert.deepEqual(s.inventory,old.inventory);assert.deepEqual(s.relationships,old.relationships);
  const saved=structuredClone(s);assert.equal(run(s,'Pack market orders').resolved,false);assert.equal(run(s,'Deliver the rush order').resolved,false);assert.deepEqual(s,saved);assert.deepEqual(shopWorkChoices(w,s),['Review market work']);assert.match(shopWorkSummary(w,s),/commission is settled/);assert.match(shopWorkEnding(w,s),wage?/was added when you worked/:/No rush-order wage/);
 }
 const tired=make();tired.stats.energy=20;tired.stats.hp=30;assert.match(run(tired,'Can I deliver the rush order?').narration,/35%/);assert.equal(run(tired,'Deliver the rush order',()=>13).resolved,true);assert.equal(tired.shopWork.success,false);
 for(const edit of [s=>s.location='l1',s=>s.clues=[],s=>s.stats.energy=2,s=>s.stats.hp=0,s=>s.ending={id:'a'}]){const s=make();edit(s);const old=structuredClone(s);assert.equal(run(s,'Pack market orders').resolved,false);assert.deepEqual(s,old);assert.ok(!shopWorkChoices(w,s).includes('Pack market orders'));}
});
test('Actual custom HTTP play: first time questions, work wage funds later tasting, 52 moves and both original endings',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'irm-work-')),child=spawn(process.execPath,['scripts/server.mjs'],{stdio:['ignore','pipe','inherit'],env:{...process.env,PORT:'0',IR_HOST:'127.0.0.1',IR_DATA_DIR:dir,VERCEL_OIDC_TOKEN:'unused',AI_GATEWAY_API_KEY:'unused'}});
 try{
  const [line]=await once(child.stdout,'data');const base='http://127.0.0.1:'+line.toString().match(/listening on (\d+)/)[1];
  const post=async(path,body)=>{const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json()};
  const created=await post('/api/adventures',custom);
  for(const ending of ['a','b']){
   const id={world:created.id,custom,key:randomBytes(32).toString('hex')};let d=await post('/api/campaign',id);
   const send=async message=>d=await post('/api/story',{...id,revision:d.revision,requestId:randomBytes(16).toString('hex'),message});
   const ask=async(message,re)=>{const old=structuredClone(d.state);await send(message);assert.match(d.narration,re,message);assert.deepEqual(d.state,old,message)};
   await ask('What can I do for work?',/Check the pantry/);await ask('What is my goal?',/Chapter objective.*Build a peaceful life/s);await ask('Can I buy a house?',/No house bought/);
   await send(d.director.options[0]);await send(d.director.options[0]);
   await ask('Can I earn gold by working?',/60%/);assert.ok(d.director.options.includes('Pack market orders'));
   if(ending==='a')await send('Pack market orders');else await send('Deliver the rush order');
   const work=structuredClone(d.state.shopWork);assert.equal(d.state.stats.gold,5+work.gold);assert.equal(d.state.stats.energy,30-work.energy);
   await ask('Pack market orders',/already been settled/);await ask('Review market work',/commission is settled/);
   if(ending==='a')for(let i=0;i<52;i++)await send(i%2===0?'Go to Shop Kitchen':'Go to Morning Market');
   d=await post('/api/campaign',{...id,resumeOnly:true});assert.deepEqual(d.state.shopWork,work);await ask('Recap the story',/Market work completed|Rush delivery/);
   for(let n=0;d.state.clues.length<4&&n<9;n++)await send(d.director.options[0]);assert.equal(d.state.clues.length,4);
   await send(ending==='a'?'Recover the marked stock':'Ask the market steward to hold the stock');
   if(ending==='a'){await send('Go to Shop Kitchen');await send('Practice the signature dish');assert.equal(d.state.stats.gold,2);assert.equal(d.state.shopTasting.id,'signature');}
   const balance=d.state.stats.gold;const command=w.finale.options.find(o=>o.id===ending).message;
   if(!d.director.options.includes(command))await send('Go to Morning Market');await send(command);
   assert.equal(d.state.ending.id,ending);assert.match(d.narration,/market commission is settled separately/);assert.equal(d.state.stats.gold,balance);assert.deepEqual(d.state.shopWork,work);
   await ask('Review market work',/commission is settled/);
  }
 }finally{child.kill();await rm(dir,{recursive:true,force:true});}
});
