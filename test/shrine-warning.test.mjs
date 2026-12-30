import test from 'node:test';import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';import {once} from 'node:events';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomBytes} from 'node:crypto';
import {buildCustomWorld} from '../lib/custom.js';import {startAdventure} from '../lib/adventure.js';import {resolveShrineWarning,shrineWarningChoices,shrineWarningSummary,shrineWarningEnding} from '../lib/shrine-warning.js';import {interpret} from '../lib/intent.js';
const custom={genre:'Supernatural',title:'Moonlit village',setting:'Willow Hollow',hero:'Ari',companion:'Kai',goal:'Protect the villagers'};
const w=buildCustomWorld(custom),make=()=>startAdventure(w).state;
const run=(s,line)=>resolveShrineWarning(w,s,interpret(line),n=>({narration:n,resolved:true}));
test('Natural summoner questions, ward aliases and safety advice do not reveal unearned evidence or spend resources',()=>{
 const s=make(),before=structuredClone(s);
 for(const [q,re] of [['What kind of spirit is in the village?',/role is not yet established/],['What powers do I have?',/wandering summoner/],['Am I a spirit hunter?',/not a registered spirit hunter/],['How can I protect the villagers?',/Inspect the shrine/],['Can I prepare a ward?',/Inspect the shrine/],['Can I talk to the spirit?',/No direct spirit conversation/],['Can I learn to sense spirits?',/no|does not establish/i],['Can I replace the charms?',/Inspect the shrine/],['Can I warn the villagers?',/Inspect the shrine/],['Try to sense the spirit',/No ability learned/],['Can I protect Kai?',/No attack/],['Warn the villagers?',/No action taken/],['Warn the villagers and then Rest',/one action or question/],['Can I prepare a talisamn?',/Inspect the shrine/]]){
  const r=run(s,q);assert.match(r.narration,re,q);assert.doesNotMatch(r.narration,/cut charms|blade|boot print|frightened guardian/,q);assert.equal(r.resolved,false);assert.deepEqual(s,before,q);
 }
 assert.equal(run(s,"Don't warn the villagers"),undefined);assert.equal(run(s,'Can I protect a random dragon?'),undefined);
 assert.equal(resolveShrineWarning({...w,id:'p12'},s,interpret('Warn the villagers'),()=>{}),undefined);
});
test('Factual early warning is one paid action; ward synonyms preserve original charm choice and physical evidence',()=>{
 const s=make();s.clues=[w.clues.x1.text];s.discovered=['x1'];s.turn=1;const old=structuredClone(s);
 assert.ok(shrineWarningChoices(w,s).includes('Warn the villagers'));assert.match(run(s,'Can I warn the villagers?').narration,/1 energy/);assert.deepEqual(s,old);
 assert.equal(run(s,'Warn the villagers').resolved,true);assert.equal(s.stats.energy,99);assert.equal(s.shrineWarning.turn,2);assert.deepEqual(s.clues,old.clues);assert.deepEqual(s.relationships,old.relationships);assert.deepEqual(s.inventory,old.inventory);assert.equal(s.stats.xp,old.stats.xp);assert.equal(s.guardianPlan,undefined);
 const saved=structuredClone(s);assert.match(run(s,'Post a warning notice').narration,/No further time/);assert.deepEqual(s,saved);assert.deepEqual(shrineWarningChoices(w,s),['Review the village warning']);assert.match(shrineWarningSummary(w,s),/Village warning posted/);assert.match(shrineWarningEnding(w,s),/Two villagers remember/);
 for(const edit of [s=>s.location='l2',s=>s.stats.energy=0,s=>s.stats.hp=0,s=>s.ending={id:'a'}]){const x=make();x.clues=['first'];edit(x);const before=structuredClone(x);assert.equal(run(x,'Warn the villagers').resolved,false);assert.deepEqual(x,before);assert.ok(!shrineWarningChoices(w,x).includes('Warn the villagers'));}
 const charm=make();charm.clues=['one','two','three'];charm.discovered=['x1','x2','x3'];charm.location='l2';
 assert.match(run(charm,'Can I prepare a ward?').narration,/Prepare a spare charm/);assert.equal(charm.guardianPlan,undefined);
 assert.equal(run(charm,'Prepare a talisman').resolved,true);assert.equal(charm.guardianPlan,'charm');assert.ok(charm.inventory.some(i=>i.name==='Prepared shrine charm'));
});
test('Actual supernatural HTTP play, early warning, 52 movement turns, both original preparations and endings',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'irm-shrine-')),child=spawn(process.execPath,['scripts/server.mjs'],{stdio:['ignore','pipe','inherit'],env:{...process.env,PORT:'0',IR_HOST:'127.0.0.1',IR_DATA_DIR:dir,VERCEL_OIDC_TOKEN:'unused',AI_GATEWAY_API_KEY:'unused'}});
 try{
  const [line]=await once(child.stdout,'data');const base='http://127.0.0.1:'+line.toString().match(/listening on (\d+)/)[1];
  const post=async(path,body)=>{const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json()};
  for(const ending of ['a','b']){
   const id={world:w.id,custom,key:randomBytes(32).toString('hex')};let d=await post('/api/campaign',id);
   const send=async message=>d=await post('/api/story',{...id,revision:d.revision,requestId:randomBytes(16).toString('hex'),message});
   const ask=async(message,re)=>{const old=structuredClone(d.state);await send(message);assert.match(d.narration,re,message);assert.deepEqual(d.state,old,message)};
   await ask('What powers do I have?',/wandering summoner/);await ask('Ask Kai if we are in danger',/Kai says.*not inspected/s);await ask('Can I prepare a ward?',/Inspect the shrine/);
   await send(d.director.options[0]);await ask('Can I warn the villagers?',/1 energy/);assert.ok(d.director.options.includes('Warn the villagers'));await send('Warn the villagers');assert.equal(d.state.stats.energy,99);assert.equal(d.state.turn,2);
   const warning=structuredClone(d.state.shrineWarning);await ask('Warn the villagers',/No further/);
   if(ending==='a')for(let i=0;i<52;i++)await send(i%2===0?'Go to Forest Path':'Go to Village Shrine');
   d=await post('/api/campaign',{...id,resumeOnly:true});assert.deepEqual(d.state.shrineWarning,warning);await ask('Recap the story',/Village warning posted/);
   for(let n=0;d.state.clues.length<3&&n<10;n++)await send(d.director.options[0]);assert.equal(d.state.clues.length,3);
   if(ending==='a')await send('Prepare a ward');else await send('Mark a quiet refuge');assert.equal(d.state.guardianPlan,ending==='a'?'charm':'refuge');
   while(d.state.clues.length<4)await send(d.director.options[0]);await ask('What kind of spirit is in the village?',/frightened guardian/);
   await send(w.finale.options.find(o=>o.id===ending).message);assert.equal(d.state.ending.id,ending);assert.match(d.narration,/Two villagers remember your earlier warning/);assert.equal(d.state.stats.energy,99);assert.deepEqual(d.state.shrineWarning,warning);
   await ask('Review the village warning',/Village warning posted/);await ask('Can I talk to the spirit?',/chapter is complete/i);
  }
 }finally{child.kill();await rm(dir,{recursive:true,force:true});}
});
