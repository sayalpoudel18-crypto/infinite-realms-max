import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCustomWorld} from '../lib/custom.js';
import {startAdventure,resolveAdventure} from '../lib/adventure.js';
import {interpret} from '../lib/intent.js';
import {CUSTOM_GENRES} from '../lib/custom.js';

test('asking whether one can rest here explains recovery without advancing any custom story',()=>{
 for(const genre of CUSTOM_GENRES){
  const world=buildCustomWorld({genre,title:'Cold River',setting:'Northwood',hero:'Ari',companion:'Kai',goal:'Find shelter'});
  const session=startAdventure(world);
  for(const energy of [100,40]){
   session.state.stats.energy=energy;
   const before=structuredClone(session);
   for(const question of ['Can I rest here?','Could we sleep here?','Can I take a break here now?']){
    const reply=resolveAdventure(world,session,interpret(question));
    assert.equal(reply.resolved,false,genre+' '+question);
    assert.match(reply.narration,/Rest does not restore Qi|resting now costs no turn/,genre+' '+question);
    assert.deepEqual(session,before,genre+' '+question);
   }
  }
  const before=session.state.stats.energy;
  assert.equal(resolveAdventure(world,session,interpret('Rest')).resolved,true);
  assert.equal(session.state.stats.energy,Math.min(100,before+24));
 }
});
