import {randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';
const base=(process.env.BASE_URL??'http://127.0.0.1:3161').replace(/\/$/,'');
if(!/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(base))throw Error('Use local disposable server only');
const post=async(path,body)=>{const r=await fetch(base+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});return {status:r.status,d:await r.json()}};
const worlds=['h','t','n','v','a','s','h-fire','h-dual','h-wood','h-earth','h-metal',...Array.from({length:14},(_,i)=>'p'+(i+1))];
const report=[];
for(const world of worlds){
 const id={world,key:randomBytes(32).toString('hex')};let d=(await post('/api/campaign',id)).d;const trace=[],issues=[];
 const seen=new Set();
 for(let n=0;n<14;n++){
  if(d.state.ending)break;
  const options=d.director.options,action=options[0];if(!action){issues.push({kind:'no visible action'});break;}
  const before=d.state,signature=JSON.stringify([action,before.location,before.clues,before.turn]);
  if(seen.has(signature)){issues.push({kind:'stuck same recommended action',action,location:before.location,turn:before.turn});break;}
  seen.add(signature);
  const r=await post('/api/story',{...id,revision:d.revision,requestId:randomBytes(16).toString('hex'),message:action});
  if(r.status!==200){issues.push({kind:'rejected visible action',action,status:r.status});break;}
  d=r.d;
  trace.push({action,priorLocation:before.location,turn:d.state.turn,clues:d.state.clues.length,narration:d.narration,options:d.director.options.slice(0,3)});
  if(n>0&&action===trace.at(-2).action&&!/^(?:Cultivate|Rest|Train|Train to next stage|Show my)/i.test(action))
    issues.push({kind:'consecutive identical suggested action',action,narration:d.narration});
  if(n>0&&d.narration===trace.at(-2).narration&&!/^(?:Cultivate|Rest|Train)/i.test(action))
    issues.push({kind:'consecutive identical narration',action,narration:d.narration});
 }
 report.push({world,ending:d.state.ending?.title,trace,issues});console.log(world,trace.length,d.state.ending?.title??'ongoing chapter',JSON.stringify(issues));
}
writeFileSync(process.env.FIRST_ACTION_OUTPUT??'/tmp/first-action-audit.json',JSON.stringify(report,null,2));
