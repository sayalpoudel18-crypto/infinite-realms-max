import test from 'node:test';import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';import {once} from 'node:events';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomBytes} from 'node:crypto';
test('Story endpoint accepts exact character budget and rejects excess before changing revision or state',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'irm-limit-')),child=spawn(process.execPath,['scripts/server.mjs'],{stdio:['ignore','pipe','inherit'],env:{...process.env,PORT:'0',IR_HOST:'127.0.0.1',IR_DATA_DIR:dir,VERCEL_OIDC_TOKEN:'unused',AI_GATEWAY_API_KEY:'unused'}});
 try{
  const [line]=await once(child.stdout,'data');const base='http://127.0.0.1:'+line.toString().match(/listening on (\d+)/)[1];
  const post=async(path,body)=>{const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,data:await r.json()}};
  const id={world:'h-fire',key:randomBytes(32).toString('hex')};const opened=await post('/api/campaign',id);assert.equal(opened.status,200);const before=opened.data;
  const send=message=>post('/api/story',{...id,revision:before.revision,requestId:randomBytes(16).toString('hex'),message});
  for(const text of ['x'.repeat(2501),'😀'.repeat(1250)+'x']){
   assert.equal(text.length,2501);const r=await send(text);assert.equal(r.status,400);assert.match(r.data.error,/2,500 characters/);
   const state=(await post('/api/campaign',{...id,resumeOnly:true})).data;assert.equal(state.revision,before.revision);assert.deepEqual(state.state,before.state);assert.deepEqual(state.turns,before.turns);
  }
  const exact='x'.repeat(2500);const r=await send(exact);assert.equal(r.status,200);assert.equal(r.data.revision,before.revision+1);assert.equal(r.data.state.turn,before.state.turn);assert.equal(r.data.turns.at(-2).text,exact);
 }finally{child.kill();await rm(dir,{recursive:true,force:true});}
});
