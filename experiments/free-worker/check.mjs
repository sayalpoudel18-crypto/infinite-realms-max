import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

if (!process.env.IR_MINIFLARE_MODULE) throw Error('Set IR_MINIFLARE_MODULE to the local Miniflare entry file.');
const {Miniflare}=await import(process.env.IR_MINIFLARE_MODULE);
const dir=fileURLToPath(new URL('../../',import.meta.url));
const options={
  modules:true, modulesRoot:dir, scriptPath:resolve(dir,'experiments/free-worker/entry.mjs'),
  modulesRules:[{type:'ESModule',include:['**/*.js','**/*.mjs']}],
  compatibilityDate:'2026-07-30',compatibilityFlags:['nodejs_compat'],
  host:'127.0.0.1',port:0,d1Databases:{CAMPAIGNS:'local-playtest-test'},
  bindings:{IR_VAULT_KEY:'a'.repeat(64)},
  serviceBindings:{ASSETS: async request => {
    const name=new URL(request.url).pathname.slice(1);
    return new Response(await readFile(resolve(dir,'public',name)),{headers:{
      'content-type':name.endsWith('.css')?'text/css':'text/javascript'}})
  }},
};
const worker=new Miniflare(options);
const request=(path,body,method=body?'POST':'GET')=>worker.dispatchFetch('http://localhost'+path,
  {method,headers:{'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
const data=async(response,status)=>{
  const body=await response.json();
  assert.equal(response.status,status,JSON.stringify(body));
  return body;
};
try {
  const db=await worker.getD1Database('CAMPAIGNS');
  const schema=await readFile(new URL('./schema.sql',import.meta.url),'utf8');
  await db.batch(schema.split(';').map(x=>x.trim()).filter(Boolean).map(sql=>db.prepare(sql)));
  const health=await data(await request('/api/health'),200);
  assert.equal(health.storageConfigured,true);
  assert.equal(health.version,JSON.parse(await readFile(resolve(dir,'package.json'),'utf8')).version);
  assert.match(await (await request('/')).text(),/Infinite Realms Max/);
  assert.match(await (await request('/game.js')).text(),/function play/);
  assert.equal((await data(await request('/api/adventures'),200)).worlds.length,14);
  await data(await request('/not-an-api?route=health'),404);
  await data(await request('/api/adventures',{genre:'Action',hero:'X'.repeat(17000)}),413);
  const session={world:'h',key:'b'.repeat(64)};
  const other={world:'h',key:'c'.repeat(64)};
  assert.equal((await data(await request('/api/campaign',{...session,resumeOnly:true}),404)).missingCampaign,true);
  assert.equal((await data(await request('/api/story',{...session,revision:0,requestId:'d'.repeat(32),message:'Inspect the pillar'}),404)).missingCampaign,true);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM campaigns').first()).n,0);
  for (const guest of [session,other]) assert.equal((await data(await request('/api/campaign',guest),200)).state.turn,0);
  const action={...session,revision:0,requestId:'d'.repeat(32),message:'Inspect the pillar'};
  const competing={...action,requestId:'e'.repeat(32),message:'Cultivate'};
  const race=await Promise.all([request('/api/story',action),request('/api/story',competing)]);
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  const winnerIndex=race.findIndex(r=>r.status===200);
  const winner=[action,competing][winnerIndex], saved=await data(race[winnerIndex],200);
  assert.equal(saved.revision,1);
  const duplicate=await data(await request('/api/story',winner),200);
  assert.equal(duplicate.duplicate,true);
  assert.equal(duplicate.revision,1);
  assert.equal(duplicate.narration,saved.narration);
  await data(await request('/api/campaign',{...session,revision:0,confirmation:'DELETE'},'DELETE'),409);
  await data(await request('/api/campaign',{...session,revision:1,confirmation:'DELETE'},'DELETE'),200);
  await data(await request('/api/campaign',session),410);
  await data(await request('/api/story',winner),410);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM receipts').first()).n,1);
  assert.equal((await data(await request('/api/campaign',other),200)).state.turn,0);
  for (const [key,ending,command] of [
    ['1'.repeat(64),'a','Call the station tug'],
    ['2'.repeat(64),'b','Call independent rescue'],
  ]) {
    const identity={world:'p12',key};
    let state=await data(await request('/api/campaign',identity),200);
    const turn=async message=>state=await data(await request('/api/story',{
      ...identity,revision:state.revision,requestId:(state.revision+1).toString(16).padStart(32,'0'),message,
    }),200);
    await turn('Ask Kai about the knock');
    assert.match(state.narration,/Mara taught me that knock/);
    assert.equal(state.state.turn,0);
    for(let i=0;i<8 && state.state.clues.length<4;i++) await turn(state.director.options[0]);
    assert.equal(state.state.clues.length,4);
    await turn(command+'?');
    assert.equal(state.state.ending,undefined);
    await turn(command);
    assert.equal(state.state.ending.id,ending);
    assert.equal((await data(await request('/api/campaign',{...identity,resumeOnly:true}),200)).state.ending.id,ending);
  }
  console.log('Local Worker/D1: missing saves stay absent, retries are atomic, guest saves isolate, and both Aurora endings persist.');
} finally { await worker.dispose(); }
