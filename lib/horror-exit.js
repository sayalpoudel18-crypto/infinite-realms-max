// A single physical exit check in generated Horror. The locked entrance is
// established by the opening. Testing it neither solves nor advances the bargain.
import {inventoryEntries,inventoryLine} from '../public/inventory.js';
const applies=w=>w.custom&&/^c-[a-f0-9]{32}$/.test(w.id)&&w.genre==='Horror';
const say=narration=>({narration,resolved:false});
const check='Test the entrance door',review='Review the exit check';
const block=s=>s.ending?'The chapter is complete.':s.horrorExit?'You already tested the entrance.':s.location!=='l1'?'Return to the Entrance Hall to test the door.':s.stats.hp<=0?'Rest to recover HP first.':s.stats.energy<2?'You need 2 energy. Rest first.':'';
const record=s=>s.horrorExit?.summary??'No exit check is recorded.';
export function horrorExitSummary(w,s){return applies(w)&&s.horrorExit?record(s):'';}
export function horrorExitChoices(w,s){return applies(w)?[...(!block(s)?[check]:[]),...(s.horrorExit?[review]:[])]:[];}
export function horrorExitEnding(w,s){return applies(w)&&s.horrorExit?'You remember the entrance resisted your first attempt. The earlier check did not open it; the way out opened only after the bargain was addressed.':'';}
const action=/^(?:try to )?(?:test|try|open|unlock|check|pull) (?:the )?(?:entrance |front |exit )?(?:door|lock)$/;
const question=/^(?:(?:am i|are we) (?:trapped|locked in|safe)|(?:can|could|how (?:can|do)) (?:i|we) (?:leave|escape)(?: (?:the )?(?:house|now|here))?|where(?:'s|s| is) (?:the )?(?:exit|way out|entrance)|(?:can|could) (?:i|we) (?:open|unlock|test|try) (?:the )?(?:entrance |front |exit )?(?:door|lock))$/;
const danger=/^(?:what (?:is|was) (?:listening|in the house)|what(?:'s|s) (?:listening|downstairs)|is (?:my companion|your companion|the companion) safe|can (?:i|we) (?:hide|call for help|listen to the voice|cover the scratches)|(?:can|could|should) (?:i|we) (?:warn|protect) [\p{L} '-]{1,30})$/u;
const gear=/^(?:what (?:equipment|gear|tools) do (?:i|we) have|what(?:'s|s| is) (?:my |our )?(?:equipment|gear)|(?:can|could|do) (?:i|we) (?:use|have|carry) (?:my |a |the )?(?:flashlight|torch|lantern|phone))$/;
export function resolveHorrorExit(w,s,intent,move,address){
 if(!applies(w))return;
 const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
 const act=action.test(cmd),ask=question.test(cmd),safe=danger.test(cmd)||cmd===('is '+w.npcs.ally.name.toLowerCase()+' safe'),equipment=gear.test(cmd);
 const read=/^(?:review|show|read|check) (?:my |the )?exit check$/.test(cmd);
 const namedByName=cmd===('ask '+w.npcs.ally.name.toLowerCase()+' if we should run')||cmd===('ask '+w.npcs.ally.name.toLowerCase()+' if we should leave')||cmd===('ask '+w.npcs.ally.name.toLowerCase()+' if we are safe');
 const named=namedByName||address?.npc?.id==='ally'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&/^(?:if (?:i|we) (?:should|can) (?:run|leave|escape)|if (?:we are|we're) (?:safe|trapped)|about (?:the )?(?:exit|danger))$/.test(address.topic);
 if(!act&&!ask&&!safe&&!equipment&&!read&&!named)return;
 if(intent.deferred||intent.incompleteQuote||intent.plan)return say('Send one action or question at a time. No time spent.');
 if(read)return say(record(s)+' No time spent.');
 if(equipment){
  const items=inventoryEntries(s);
  return say('**Carried equipment**\n'+(items.length?items.map(i=>'• '+inventoryLine(i)).join('\n'):'Nothing carried.')+'\nNo separate flashlight or phone is established. The house has a lit cellar bulb, not a portable light. No time spent.');
 }
 if(safe){
  const ally=w.npcs.ally.name;
  if(/scratches/.test(cmd))return say(s.clues.length?'Leave the scratches intact. They are evidence of something trying to get out. No marks changed.':'Inspect the door first. You do not yet know what made the marks. No marks changed.');
  if(/voice|listening|downstairs|house/.test(cmd))return say((s.clues.length>=4?'The journal records a bargain with something beneath the house. The thing itself has not been identified.':s.clues.length>=2?'The warm chains suggest something was kept below. You have not seen it.':'Something below is listening. You have not identified it or seen it. '+(s.clues.length?'The scratches point toward the cellar.':'Inspect the entrance door first.'))+' No action taken.');
  if(/hide|call for help/.test(cmd))return say((/hide/.test(cmd)?'No hiding mechanic is established. ':'No working phone is established. ')+(s.ending?'The entrance is open.':'The entrance is locked until the bargain is addressed. You and your companion can plan a retreat signal after reading the journal.')+' No action taken.');
 }
 if(named||safe){
  const ally=w.npcs.ally.name,person=address?.npc?.id==='ally'||cmd.includes(ally.toLowerCase())||/companion/.test(cmd);
  const info=s.ending?'The entrance is open and you both got out.':s.clues.length?'Your companion is with you. No injury to them has been recorded. The entrance remains locked.':'Your companion is beside you. No injury has been recorded, but the door locked behind you.';
  return say((named?ally+' says, “'+(s.ending?'We got out together.':s.clues.length?'Let’s keep our voices low. The marks are on the inside. We should find out what was kept below.':'The door shut behind us. I’m here. Let’s check what happened before we split up.')+'” ':info+' ')+(s.ending?'The chapter has ended.':s.horrorPreparation==='signal'?'You have agreed on a two-tap retreat signal.':'No guarantee of safety or automatic escape.')+' No action taken.');
 }
 if(s.ending)return say('The entrance opened after the bargain was addressed. No additional action taken.');
 if(ask||intent.text.includes('?')||['question','advice','help','meta','plan'].includes(intent.type))
  return say('The entrance is in the Entrance Hall. It was locked when you arrived. '+(s.horrorExit?record(s):'You can test the door once for 2 energy and one story turn; it will not open the bargain for you.')+' No action taken.');
 const reason=block(s);if(reason)return say(reason+' '+(s.horrorExit?record(s)+' ':'')+'No time or energy spent.');
 s.stats.energy-=2;
 const summary='**Entrance check:** you pull the iron latch. It moves a little, then catches against the locked bolt. '+w.npcs.ally.name+' stays beside you. The door remains shut. −2 energy; no new clue or injury. The bargain is still unresolved.';
 s.horrorExit={turn:s.turn+1,summary};return move(summary);
}
