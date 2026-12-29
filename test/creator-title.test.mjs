import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {buildCustomWorld, sanitizeCustom, CUSTOM_GENRES} from '../lib/custom.js';
import {createBackup,readBackup} from '../public/save-transfer.js';

test('creator titles are optional and do not change legacy world IDs or story seeds',()=>{
  for(const genre of CUSTOM_GENRES){
    const original={genre,setting:'The drowned city of Vael',hero:'Ren',companion:'Iris',goal:'Find my sister'};
    const oldId='c-'+createHash('sha256').update(JSON.stringify(Object.values(original))).digest('hex').slice(0,32);
    const legacy=buildCustomWorld(original);
    assert.equal(legacy.id,oldId);
    for(const title of ['', '   ', original.setting])assert.deepEqual(buildCustomWorld({...original,title}),legacy);
    const named=buildCustomWorld({...original,title:'The Bell Beneath the Waves'});
    assert.notEqual(named.id,oldId);
    assert.equal(named.title,'The Bell Beneath the Waves');
    assert.equal(named.premise,legacy.premise);
    assert.deepEqual(named.npcs,legacy.npcs);
    assert.notEqual(buildCustomWorld({...original,title:'Another tale'}).id,named.id);
    assert.equal(buildCustomWorld({...original,title:'  The Bell Beneath the Waves  '}).id,named.id);
  }
  assert.throws(()=>sanitizeCustom({genre:'Fantasy',setting:'Vael',hero:'Ren',title:123}),/must be text/);
  assert.equal(sanitizeCustom({genre:'Fantasy',setting:'Vael',hero:'Ren',title:'<> {}'}).title,undefined);
});
test('encrypted transfer keeps an optional title without changing old transfer format',async()=>{
  const custom={genre:'Fantasy',setting:'The drowned city of Vael',hero:'Ren',companion:'Iris',goal:'Find my sister'};
  for(const form of [custom,{...custom,title:'The Bell Beneath the Waves'}]){
    const source={world:buildCustomWorld(form).id,key:'ab'.repeat(32),custom:form};
    const encrypted=await createBackup(source,'creator-test-passphrase');
    const result=await readBackup(encrypted,'creator-test-passphrase');
    assert.deepEqual(result,source);
    assert.equal(buildCustomWorld(result.custom).id,result.world);
  }
});

test('named adventures resolve and resume their own world through the API without displacing the original',async()=>{
  const {spawn}=await import('node:child_process');
  const {once}=await import('node:events');
  const {mkdtemp,rm}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const dir=await mkdtemp(join(tmpdir(),'irm-title-'));
  const server=spawn(process.execPath,['scripts/server.mjs'],{stdio:['ignore','pipe','inherit'],env:{...process.env,PORT:'0',IR_HOST:'127.0.0.1',IR_DATA_DIR:dir}});
  try {
    const [line]=await once(server.stdout,'data');
    const base='http://127.0.0.1:'+line.toString().match(/listening on (\d+)/)[1];
    const post=async(path,body)=>{const response=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:response.status,data:await response.json()}};
    const source={genre:'Fantasy',setting:'Vael',hero:'Ren',companion:'Iris',goal:''};
    const old=(await post('/api/adventures',source)).data;
    const titled={...source,title:'The Bell Beneath the Waves'};
    const newer=(await post('/api/adventures',titled)).data;
    assert.notEqual(newer.id,old.id);assert.equal(newer.title,titled.title);
    const identity={world:old.id,custom:source,key:'a1'.repeat(32)};
    const starting=await post('/api/campaign',identity);
    assert.equal(starting.status,200);
    const action=await post('/api/story',{...identity,revision:starting.data.revision,requestId:'1a'.repeat(16),message:starting.data.director.options[0]});
    assert.equal(action.status,200);assert.equal(action.data.state.turn,1);
    const namedIdentity={world:newer.id,custom:titled,key:'b2'.repeat(32)};
    const named=await post('/api/campaign',namedIdentity);
    assert.equal(named.status,200);assert.equal(named.data.state.turn,0);
    assert.equal((await post('/api/campaign',{...identity,custom:{...source,title:''},resumeOnly:true})).data.state.turn,1);
    const wrong=await post('/api/campaign',{...namedIdentity,custom:source,resumeOnly:true});
    assert.notEqual(wrong.status,200);
  } finally {const done=once(server,'exit');server.kill();await done;await rm(dir,{recursive:true,force:true})}
});
