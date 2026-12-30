// Optional bridge status reports. A read-only question does not run a check,
// reveal a clue, save an archive, send a transmission or select a course.
import {inventoryEntries,inventoryLine} from '../public/inventory.js';
import {statValue} from './stat-query.js';
const applies=w=>w.id==='s'&&w.authored;
const say=narration=>({narration,resolved:false});
const check='Check life support',review='Review the ship systems report';
const phase=s=>s.sceneEvents.includes('pull')?'pull':'initial';
const entries=s=>['initial','pull'].flatMap(key=>s.orionSystems?.[key]?[s.orionSystems[key]]:[]);
const block=s=>s.ending?'This adventure has ended.':s.location!=='bridge'?'Return to the bridge to read the systems panel.':s.stats.hp<=0?'Rest to recover HP first.':s.stats.energy<1?'You need 1 energy. Rest first.':'';
const reports=s=>entries(s).map(r=>r.summary).join('\n\n');
export function orionSystemsSummary(w,s){return applies(w)?reports(s):'';}
export function orionSystemsChoices(w,s){
 if(!applies(w))return [];
 return [...(!block(s)&&!s.orionSystems?.[phase(s)]?[check]:[]),...(entries(s).length?[review]:[])];
}
const life='(?:life[ -]?support|lifesuport|life suport|oxygen|oxigen|cabin pressure|air supply|ship systems)';
const inspect=new RegExp('^(?:try to )?(?:check|inspect|scan|test|run (?:a )?diagnostic (?:on|of)|read) (?:the |our |my )?'+life+'(?: (?:status|panel|readings))?$');
const readQ=new RegExp("^(?:(?:can|could|should|how (?:can|do)) (?:i|we) (?:check|inspect|scan|test|read) (?:the |our |my )?"+life+"(?: (?:status|panel|readings))?|(?:what(?:'s|s| is)|how is) (?:the |our |my )?"+life+"(?: (?:status|level|reading))?|(?:how much (?:oxygen|oxigen|air) (?:is left|remains|do (?:we|i) have(?: left)?)|how long (?:will|does) (?:the |our )?(?:oxygen|oxigen|air supply) last)|(?:is|are) (?:the |our )?"+life+" (?:safe|working|low|stable))$");
const gear=/^(?:what (?:equipment|gear|supplies|tools) (?:do (?:i|we) have(?: left)?|(?:am i|are we) carrying|are left|remain)|what(?:'s|s| is| are) (?:my |our |the )?(?:equipment|gear|supplies|tools)|(?:show|list|check) (?:me )?(?:my |our |the )?(?:gear|equipment|supplies|tools))$/;
const repair=/^(?:(?:can|could|should|how (?:can|do)) (?:i|we) )?(?:repair|fix|restore|maintain) (?:the |our )?(?:ship|horizon|life support|engines?)$/;
const contact=/^(?:(?:can|could|should|how (?:can|do)) (?:i|we) )?(?:contact|call|radio|message|send (?:a )?message to|transmit to) (?:home|earth|survey command|mission control)$/;
const crew=/^(?:what happened to (?:our|the) crew|(?:is|are) (?:our |the )?crew (?:safe|alive|hurt|okay|ok)|who (?:is|are) (?:on|in) (?:the |our )?(?:ship|crew|horizon)|what(?:'s|s| is) (?:the |our )?crew status)$/;
const reviewPattern=/^(?:review|read|show|check|recall) (?:the |my |our )?(?:ship systems report|life support report|systems report)$/;
export function resolveOrionSystems(w,s,intent,move){
 if(!applies(w))return;
 const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
 const checkAction=inspect.test(cmd),question=readQ.test(cmd),equipment=gear.test(cmd),fix=repair.test(cmd),radio=contact.test(cmd),people=crew.test(cmd),read=reviewPattern.test(cmd);
 if(!checkAction&&!question&&!equipment&&!fix&&!radio&&!people&&!read)return;
 if(intent.deferred||intent.incompleteQuote||intent.plan)return say('Ask or give one instruction at a time. No action taken.');
 if(equipment){
  const carried=inventoryEntries(s);
  return say('**Carried equipment**\n'+(carried.length?carried.map(i=>'• '+inventoryLine(i)).join('\n'):'Nothing carried.')+'\n'+statValue(s.stats,'energy')+'; '+statValue(s.stats,'hp')+'. The cargo hold contains survey equipment, not a counted personal supply. This chapter does not track oxygen, food or fuel quantities. No time spent.');
 }
 if(radio)return say('No live connection to home or Survey Command is established in this chapter. Your recorded findings stay in your Journal; a complete offline archive can be saved to the Survey Tablet after all four findings. '+(s.discovered.includes('s3')?'Eun can prepare her own offline message. ':'')+'Nothing was sent. No time spent.');
 if(fix)return say((s.sceneEvents.includes('pull')?'The ship shuddered when the pull strengthened. ':'')+'No mechanical fault has been confirmed. A repair would not establish the cause of the drifting course. '+(s.location==='bridge'?'You can check life support at the bridge.':'Return to the bridge to check life support.')+' No repair made. No time spent.');
 if(people)return say('Navigator Eun is at the helm; HORIZON is the ship AI in the signal lab. No crew casualty has been established. '+(s.sceneEvents.includes('pull')?'The ship has shuddered as the pull strengthened. ':'')+'The total crew count is not recorded in this chapter. No time spent.');
 if(read)return say(reports(s)||'No ship systems report has been recorded. Check life support at the bridge to make one. No time spent.');
 const current=s.orionSystems?.[phase(s)];
 if(current)return say(current.summary+' This is the saved reading, not a fresh check. No further time or energy spent.');
 const reason=block(s);
 if(question||intent.text.includes('?')||['question','advice','help','meta','plan','stats'].includes(intent.type)){
  return say((reports(s)?reports(s)+'\n\n':'')+'Current '+(phase(s)==='pull'?'post-pull':'initial')+' readings have not been recorded. No numeric oxygen or fuel gauge is simulated. Checking life support at the bridge costs 1 energy and one story turn. '+(reason||'Say “'+check+'” to make a check.')+' No action taken.');
 }
 if(reason)return say(reason+' No time or energy spent.');
 const key=phase(s);
 const summary='**Ship systems report — '+(key==='pull'?'after the shudder':'initial check')+'** (Turn '+(s.turn+1)+'). '+(key==='pull'?'The cabin-pressure and life-support panel shows no active warning despite the shudder.':'The cabin-pressure and life-support panel shows no active warning.')+' No exact oxygen amount is established. This is a local panel reading, not proof of safety throughout the ship or of the cause of the signal. −1 energy; no clue, XP or course change.';
 s.stats.energy--;s.orionSystems??={};s.orionSystems[key]={turn:s.turn+1,phase:key,summary};
 return move(summary);
}
