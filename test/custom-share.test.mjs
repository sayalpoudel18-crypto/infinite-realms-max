import {test} from 'node:test';
import assert from 'node:assert/strict';
import {customShareFragment,readCustomShare} from '../public/custom-setup.js';
import {buildCustomWorld,CUSTOM_GENRES} from '../lib/custom.js';
const source={genre:'Fantasy',setting:'港の庭 & Vael',hero:'Ren 🔥',companion:'Iris',goal:'Find the birds',title:'The Glass Garden'};
const fragment=value=>'#adventure='+encodeURIComponent(JSON.stringify(value));
test('custom guest links preserve all ten genre identities but no private game data',()=>{
  for(const genre of CUSTOM_GENRES){
    const setup={...source,genre};
    const link=customShareFragment({...setup,key:'SECRET',state:{health:2},notes:'MY PRIVATE NOTE',turns:['SECRET TURN']});
    const decoded=JSON.parse(decodeURIComponent(link.slice('#adventure='.length)));
    assert.deepEqual(decoded,setup);
    assert.deepEqual(readCustomShare(link),setup);
    assert.equal(buildCustomWorld(readCustomShare(link)).id,buildCustomWorld(setup).id);
  }
});
test('malformed, oversized, unknown and credential-bearing links never start a world',()=>{
  for(const hash of ['#adventure=%xy','#adventure=', '#adventure='+ 'a'.repeat(12000), fragment(null),fragment([]),fragment({...source,key:'abc'}),fragment({...source,genre:'unknown'}),fragment({...source,hero:42}),fragment({...source,setting:' '})])
    assert.throws(()=>readCustomShare(hash),/link is/);
  assert.equal(readCustomShare('#different'),null);
  const safe=readCustomShare(fragment({...source,title:'<img onerror=alert(1)>',setting:'Oak & Ash'}));
  assert.equal(safe.title,'img onerror=alert(1)');
  assert.equal(safe.setting,'Oak & Ash');
});
