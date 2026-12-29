import {randomBytes} from 'node:crypto';
import fs from 'node:fs';
const base=(process.env.BASE_URL??'http://127.0.0.1:3160').replace(/\/$/,'');
if(!/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(base))throw Error('Use a disposable local server, not a hosted deployment.');
const post=async(path,body)=>{const r=await fetch(base+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});return {status:r.status,d:await r.json()}};
const catalog=(await (await fetch(base+'/api/adventures')).json()).worlds;
const ally=['Mina','Theo','Pera','Quill','Rex','Dex','Haru','Nuri','Sen','Mei','Mira','Kai','Sam','Wynn'];
const out=[];
for(const [index,w] of catalog.entries()){
 const branches=[];
 for(const [b,end] of ['a','b'].entries()){
  const id={world:w.id,key:randomBytes(32).toString('hex')};let d=(await post('/api/campaign',id)).d;
  const trace=[],issues=[];
  const send=async text=>{const before=d.state.turn;const result=await post('/api/story',{...id,revision:d.revision,requestId:randomBytes(16).toString('hex'),message:text});if(result.status!==200)throw Error(text+' '+result.status);d=result.d;trace.push({text,delta:d.state.turn-before,narration:d.narration,ending:d.state.ending?.id});return d;};
  const quiet=async text=>{const prev=d.state.turn,stats=JSON.stringify(d.state.stats);await send(text);if(d.state.turn!==prev||JSON.stringify(d.state.stats)!==stats)issues.push({kind:'unexpected-effect',text,narration:d.narration});};
  await quiet('Who can I talk to?');await quiet('What is my goal?');await quiet('Look around');
  await quiet('Tell '+ally[index]+' my goal is to help my family');
  await quiet('Ask '+ally[index]+' what my goal is');
  d=(await post('/api/campaign',{...id,resumeOnly:true})).d;
  await quiet('Ask '+ally[index]+' what I should do next');
  await quiet('I offer my companion a reassuring smile and ask how they are feeling');
  await quiet('Try to sneak away without being seen?');
  if(b===0){
   const first=d.director.options[0];
   await quiet('Do not '+first);await quiet(first+'?');
   // A command typo must not execute when it can be safely suggested.
   const typo=first.replace(/^(\p{L})(\p{L})(\p{L}{2,})/u,'$2$1$3');
   if(typo!==first)await quiet(typo);
  }
  for(let i=0;i<12&&d.state.clues.length<4;i++){
   const cmd=d.director.options[0],old=d.state.turn;
   await send(b===1?'Please '+cmd:cmd);
   if(d.state.turn!==old+1){
    issues.push({kind:'blocked-lead',text:cmd,narration:d.narration});
    await send(cmd);
   }
   if(d.state.ending)throw Error(w.id+' premature ending');
  }
  if(d.state.clues.length!==4)throw Error(w.id+' clue chain '+d.state.clues.length);
  if(w.id==='p6'&&end==='a')await send(d.director.options[0]);
  const chosen=d.director.options[b],pre=d.state.turn;await quiet(chosen+'?');
  await send(b===1?'Please '+chosen:chosen);
  if(!d.state.ending){
   issues.push({kind:'blocked-finale',text:chosen,narration:d.narration});await send(chosen);
  }
  if(d.state.ending?.id!==end)issues.push({kind:'wrong-ending',expected:end,actual:d.state.ending?.id});
  const after=d.state,loaded=(await post('/api/campaign',{...id,resumeOnly:true})).d;
  if(JSON.stringify(after)!==JSON.stringify(loaded.state))issues.push({kind:'reload-state-mismatch'});
  branches.push({end,turns:d.state.turn,plannedTurn:pre,ending:d.state.ending?.title,issues,trace});
 }
 out.push({id:w.id,title:w.title,branches});
 console.log(w.id,w.title,branches.map(x=>({end:x.end,turns:x.turns,ending:x.ending,issues:x.issues.length})));
}
fs.writeFileSync(process.env.PLAYTEST_OUTPUT??'/tmp/preset-experience.json',JSON.stringify(out,null,2));
