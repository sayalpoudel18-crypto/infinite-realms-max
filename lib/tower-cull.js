// Optional Tower preparation and one rescue attempt. No secret clue, sister
// sighting, combat/shop system or automatic ending is created.
import {randomInt} from 'node:crypto';
import {statLines} from './stat-query.js';
const applies=w=>w.id==='t'&&w.authored;
const say=narration=>({narration,resolved:false});
const followAction='Ask intake staff to check the recruits';
const band='Interface Wristband',calibrate='Calibrate wristband',assist='Help Kade guide the recruits to safety',review='Review the cull response';
const carries=s=>s.inventory.some(i=>i.name===band&&i.qty>0);
const started=s=>s.sceneEvents.includes('cull');
const calibrationCost=2,assistCost=5,injuryCost=8;
const prepBlock=s=>s.ending?'This adventure has ended.':s.towerCalibration?'Your wristband is already calibrated.':!carries(s)?'Your Interface Wristband is not in your inventory.':!s.discovered.includes('t1')?'Read the interface log first.':s.location!=='lobby'?'Return to the Tower Lobby first.':started(s)?'The first cull has already begun; the calibration station is no longer available.':s.stats.hp<=0?'Rest to recover HP first.':s.stats.energy<calibrationCost?'You need 2 energy. Rest before trying.':'';
const helpBlock=s=>s.ending?'This adventure has ended.':s.towerCullResponse?'Your one rescue attempt is already recorded.':!started(s)?'The first cull has not started.':s.location!=='lobby'?'Return to the Tower Lobby to help Kade.':s.stats.hp<=0?'Rest to recover HP first.':s.stats.energy<assistCost?'You need 5 energy. Rest before trying.':'';
const followBlock=s=>s.ending?'This adventure has ended.':
  s.towerCullFollowup?'The intake check is already recorded.':
  s.towerCullResponse?.outcome!=='failure'?'An unconfirmed failed rescue is required first.':
  s.location!=='lobby'?'Return to the Tower Lobby to reach intake staff.':
  s.stats.hp<=0?'Rest to recover HP first.':s.stats.energy<3?'You need 3 energy to check with intake staff. Rest first.':'';
const followChance=s=>s.stats.hp<s.stats.hpMax/2?65:75;
function odds(s){
 const calibrated=Boolean(s.towerCalibration&&carries(s));
 const tired=s.stats.energy<s.stats.energyMax/2,hurt=s.stats.hp<s.stats.hpMax/2;
 const threshold=10+(tired?3:0)+(hurt?2:0)-(calibrated?3:0);
 return {threshold,chance:(21-threshold)*5,calibrated,tired,hurt,risk:Math.min(injuryCost,s.stats.hp)};
}
function prepInfo(s){
 return 'Before the cull, the lobby’s marked practice panel can synchronize your carried Interface Wristband with the visible emergency light signals. Calibration costs 2 energy and one story turn. It makes one later rescue attempt 15 percentage points more likely to succeed; it does not find a clue or disclose the log. '+(prepBlock(s)||'Say “'+calibrate+'” to prepare.');
}
function rescueInfo(s){
 const p=odds(s);
 return 'When the first cull begins, Kade is directing recruits away from the stairs. You can help two disoriented recruits follow the visible emergency lights to the staffed corner of the lobby. One attempt costs 5 energy and one story turn. Current chance: '+p.chance+'%.'+
  (p.calibrated?' The calibrated wristband adds 15 percentage points.':'')+(p.tired||p.hurt?' Fatigue or injury reduces the chance.':'')+
  ' Success earns 1 XP and 1 Kade trust. A miss costs up to '+p.risk+' HP and leaves their safe arrival unconfirmed. '+(helpBlock(s)||'Say “'+assist+'” to try.');
}
export function towerCullSummary(w,s){
 if(!applies(w))return '';
 const pieces=[];
 if(s.towerCalibration)pieces.push('Interface Wristband calibrated before the cull: 2 energy, one turn. '+(s.towerCullResponse?(s.towerCullResponse.calibrated?'The rescue used its 15-point bonus.':'The rescue did not use its bonus.'):'15-point rescue bonus if carried.'));
 if(s.towerCullResponse)pieces.push(s.towerCullResponse.summary);
 if(s.towerCullFollowup)pieces.push(s.towerCullFollowup.summary);
 return pieces.join(' ');
}
export function towerCullChoices(w,s){
 if(!applies(w))return [];
 return [...(!followBlock(s)?[followAction]:[]),...(!prepBlock(s)?[calibrate]:[]),...(!helpBlock(s)?[assist]:[]),...(s.towerCalibration||s.towerCullResponse?[review]:[])];
}
export function towerCullEnding(w,s){
 if(!applies(w)||!s.towerCullResponse)return '';
 if(s.towerCullFollowup?.found)return 'Intake staff confirmed the two recruits after your first attempt. Kade remembers the follow-up; his sister’s whereabouts remain unconfirmed.';
 return s.towerCullResponse.outcome==='success'
 ?'Two recruits you guided during the cull are with the intake staff. Kade remembers the help, but his sister’s whereabouts remain unconfirmed.'
 :'Kade remembers your attempt to help during the cull. You couldn’t confirm the two recruits reached the staffed corner; their fate and his sister’s whereabouts remain unconfirmed.';
}
const status=/^(?:(?:(?:show|check|open|view|read|display) (?:me )?(?:my |the )?|(?:can|could|how (?:can|do)) i (?:check|open|view|read|see) (?:my |the )?|what (?:is|does) (?:my |the )?)(?:status window|system status|status screen)(?: (?:say|show))?|status window)$/;
const equipment=/^(?:(?:what (?:equipment|gear|weapons?|armor|armour) (?:do i have|am i carrying)|(?:what (?:is|are)|what's|whats) (?:my |the )?(?:equipment|gear|weapons?|armor|armour)|(?:show|check|list) (?:me )?(?:my |the )?(?:equipment|gear|weapons?|armor|armour))|(?:(?:can|could|how (?:can|do)) i )?(?:buy|upgrade|equip|get) (?:my |a |the )?(?:gear|equipment|weapons?|armor|armour))$/;
const bandQuestion=/^(?:(?:use|check|inspect|open) (?:my |the )?(?:interface )?wristband|(?:can|could|how (?:can|do)) i use (?:my |the )?(?:interface )?wristband(?: to find (?:a |the )?safe route)?|what (?:can|does) (?:my |the )?(?:interface )?wristband do|(?:can|could|how (?:can|do)) i (?:save|copy|record) (?:the )?(?:information in (?:my |the )?log|(?:attempt |interface )?log))$/;
const training=/^(?:(?:can|could|should|how (?:can|do)) i (?:train|practice)(?: before climbing| in (?:the )?lobby)?|(?:train|practice) (?:before climbing|in (?:the )?lobby))$/;
const prepare=/^(?:try to )?(?:calibrate|synchronize|sync|test) (?:my |the )?(?:interface )?wristband$/;
const prepareQ=/^(?:can|could|should|how (?:can|do)) i (?:calibrate|synchronize|sync|test) (?:my |the )?(?:interface )?wristband$/;
const rescue=/^(?:try to )?(?:help (?:recruit )?kade (?:guide (?:the )?recruits to safety|rescue (?:the )?recruits|help (?:the )?recruits)|(?:guide|escort) (?:the )?(?:two )?recruits to safety|rescue (?:the )?recruits)$/;
const rescueQ=/^(?:can|could|should|how (?:can|do)) i (?:help (?:recruit )?kade (?:guide (?:the )?recruits to safety|rescue (?:the )?recruits|help (?:the )?recruits)|(?:guide|escort) (?:the )?(?:two )?recruits to safety|rescue (?:the )?recruits)$/;
const cullQ=/^(?:what (?:happens|happened) to (?:the )?(?:trapped |other )?recruits|are (?:the )?(?:trapped |other )?recruits safe|(?:review|show|check) (?:the |my )?cull response)$/;
const sister=/^(?:where(?:'s| is) kade(?:'s)? (?:missing )?sister|what happened to kade(?:'s)? sister|is kade(?:'s)? sister (?:safe|alive))$/;
const death=/^(?:what (?:happens|would happen) if i (?:die|lose all (?:my )?hp|reach 0 hp)|can i die)$/;
export function resolveTowerCull(w,s,intent,move,roll=()=>randomInt(1,21)){
 if(!applies(w))return;
 const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
 const follow=/^(?:ask (?:the )?intake (?:staff|team) to check (?:the )?recruits|check (?:with )?intake (?:staff|team)(?: about (?:the )?recruits)?)$/.test(cmd);
 const followQ=/^(?:(?:can|could|should|how (?:can|do)) i ask (?:the )?intake (?:staff|team) to check (?:the )?recruits|(?:did|have) (?:i|we) (?:ask|asked) (?:the )?intake (?:staff|team)(?: about (?:the )?recruits)?|(?:are|were) (?:the )?two recruits (?:safe|found))$/.test(cmd);
 if(follow||followQ){
  if(/^(?:are|were) (?:the )?two recruits (?:safe|found)$/.test(cmd)){
   const original=s.towerCullResponse?.outcome,check=s.towerCullFollowup;
   return say((original==='success'?'You guided the two recruits to the staffed corner.':
    check?.found?'Intake staff confirmed both recruits arrived.':
    original==='failure'?'Their arrival is still unconfirmed.':'No rescue of the two recruits is recorded yet.')+' No action taken.');
  }
  const reason=followBlock(s);
  if(intent.deferred||intent.incompleteQuote||intent.plan)return say('Send one intake action at a time. No resources spent.');
  if(followQ||intent.text.includes('?')||['question','advice','help','meta','plan'].includes(intent.type))
   return say((s.towerCullFollowup?.summary|| (reason||'Ask intake staff to check the two recruits for 3 energy and one turn. Current chance of confirmation: '+followChance(s)+'%. A failed check leaves their safety unconfirmed.'))+' No action taken.');
  if(reason)return say(reason+' No resources spent.');
  const found=roll()>=21-followChance(s)/5;
  s.stats.energy-=3;
  let trust=0;
  if(found){s.stats.xp++;const k=s.relationships.find(r=>r.name==='Recruit Kade');if(k&&k.trust<5){k.trust++;trust=1;}}
  const summary=found?'Intake staff match the two recruits to their arrival slips. Kade thanks you for checking. **Intake confirmed · +1 XP · '+(trust?'+1 Kade trust · ':'')+'−3 energy.**':
   'The intake slips are still being sorted. You cannot confirm the two recruits arrived. **Intake check failed · −3 energy.** No XP or trust gained.';
  s.towerCullFollowup={found,energy:3,trust,summary};
  return move(summary+' No new clue or sister sighting. The first rescue attempt remains on record.');
 }
 const prep=prepare.test(cmd),help=rescue.test(cmd),askPrep=prepareQ.test(cmd)||training.test(cmd)||/^(?:what is|explain|tell me about|ask about) (?:the )?(?:wristband calibration|calibration)$/.test(cmd),askHelp=rescueQ.test(cmd)||cullQ.test(cmd);
 const simpleStatus=status.test(cmd),gear=equipment.test(cmd),bandInfo=bandQuestion.test(cmd),missing=sister.test(cmd),dying=death.test(cmd);
 if(!prep&&!help&&!askPrep&&!askHelp&&!simpleStatus&&!gear&&!bandInfo&&!missing&&!dying)return;
 if(intent.deferred||intent.incompleteQuote||intent.plan)return say('Send one action or question at a time. No time or resources spent.');
 if(simpleStatus)return say('**Interface status window**\n'+statLines(s,w.locations?.[s.location]?.name??s.location).join('\n')+'\n'+(carries(s)?'Wristband: '+(s.towerCalibration?'calibrated.':'carried, not calibrated.'):'Wristband: not carried.')+'\n'+(started(s)?'First cull: begun.':'First cull: not begun.')+'\nNo time spent.');
 if(gear)return say('Equipment: '+(carries(s)?band+' ×'+s.inventory.find(i=>i.name===band&&i.qty>0).qty+(s.towerCalibration?' (calibrated)':''):'No Interface Wristband carried')+'. There is no weapon or armor shop in this chapter. '+(/\b(?:buy|upgrade|equip|get)\b/.test(cmd)?(!s.towerCalibration?'Ask about wristband calibration for an optional rescue preparation.':'Your wristband has already been calibrated.')+' ':'')+'No action taken.');
 if(missing)return say('Kade’s sister did not come home after her summons. No confirmed sighting, floor, or safety is established. '+(s.kadeSearch?'His search agreement is recorded; say “Review Kade’s search” to see it.':'You can ask Kade about his sister in the Tower Lobby.')+' No time spent.');
 if(dying)return say('HP reaching zero blocks the risky rescue action; Rest can recover HP. There is no automatic death or restart action in this chapter. The reason for your unusual attempt counter must be learned from your actual evidence. No action taken.');
 if(bandInfo)return say((carries(s)?'Your Interface Wristband displays the attempt counter, status window, and interface log.':'Your Interface Wristband is not carried.')+' '+(s.discovered.includes('t1')?'The earned log is already saved in your story journal.':'Read the interface log to record its actual contents.')+(/safe route/.test(cmd)?' '+(s.towerCalibration?'It is calibrated for the emergency-light rescue check, not a hidden route.':'Calibration can help one cull rescue check; it cannot reveal a hidden route.'): ' You can ask about calibration before the cull.')+' No time spent.');
 if(askHelp&&s.towerCullResponse)return say(towerCullSummary(w,s)+' No further action taken.');
 if(askHelp&&cullQ.test(cmd)&&cmd.startsWith('review'))return say((towerCullSummary(w,s)||'No cull preparation or rescue attempt recorded.')+' No time spent.');
 const question=intent.text.includes('?')||['question','advice','help','meta','plan','stats'].includes(intent.type);
 if(askPrep||prep&&question)return say(prepInfo(s)+' No action taken.');
 if(askHelp||help&&question)return say(rescueInfo(s)+' No action taken.');
 if(prep){
  const reason=prepBlock(s);if(reason)return say(reason+' No time or resources spent.');
  s.stats.energy-=calibrationCost;s.towerCalibration=true;
  return move('You match the wristband’s pulse to the lobby practice panel. **Interface Wristband calibrated.** Its emergency-light guidance improves your one later rescue check by 15 percentage points. −2 energy. No clue gained, log shared or XP awarded.');
 }
 const reason=helpBlock(s);if(reason)return say((s.towerCullResponse?.summary||reason)+' No further time or resources spent.');
 const p=odds(s),hit=roll()>=p.threshold;
 s.stats.energy-=assistCost;
 let summary;
 if(hit){
  s.stats.xp++;
  const kade=s.relationships.find(r=>r.name==='Recruit Kade');if(kade)kade.trust++;
  summary='You guide two disoriented recruits to the staffed corner under the emergency lights. Kade counts them in and gives you a grateful nod. **Cull rescue succeeded:** 2 recruits reached the staffed corner; +1 XP, +1 Kade trust, −5 energy.';
 }else{
  s.stats.hp-=p.risk;
  summary='The crowd surges across the lobby. You stumble against a railing and lose sight of the two recruits. Kade calls for the intake staff; you cannot confirm the recruits reached the corner. **Cull rescue failed:** −'+p.risk+' HP, −5 energy; no XP or trust awarded.';
 }
 if(p.calibrated)summary+=' Your calibrated wristband supplied the 15-point bonus.';
 summary+=' No clue gained, sister sighting confirmed, log shared or ending chosen.';
 s.towerCullResponse={outcome:hit?'success':'failure',chance:p.chance,calibrated:p.calibrated,energy:assistCost,hp:hit?0:p.risk,xp:hit?1:0,trust:hit?1:0,rescued:hit?2:0,summary};
 return move(summary);
}
