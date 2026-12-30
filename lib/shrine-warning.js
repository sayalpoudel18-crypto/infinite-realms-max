// Early village protection and role questions in a generated Supernatural story.
// The factual notice protects evidence without naming the culprit, forcing the
// guardian, inventing an ability, or choosing the finale.
import {guardianCaseRecord,resolveGuardianPlan} from './guardian-plan.js';
const applies=w=>w.custom&&/^c-[a-f0-9]{32}$/.test(w.id)&&w.genre==='Supernatural';
const say=narration=>({narration,resolved:false});
const warn='Warn the villagers',review='Review the village warning';
const block=s=>s.ending?'This chapter has ended.':s.shrineWarning?'The village warning has already been posted.':!s.clues.length?'Inspect the shrine’s charms first so you have a fact to share.':s.location!=='l1'?'Return to the Village Shrine to speak to the people there.':s.stats.hp<=0?'Rest to recover HP first.':s.stats.energy<1?'You need 1 energy. Rest first.':'';
const guidance='You can tell the nearby villagers the charms were cut and ask them not to disturb the shrine or pursue the creature. Posting a factual warning costs 1 energy and one story turn. It does not accuse anyone, reveal a new clue or guarantee everyone’s safety.';
const status=s=>s.shrineWarning?.summary??'No village warning has been posted.';
export function shrineWarningSummary(w,s){return applies(w)&&s.shrineWarning?status(s):'';}
export function shrineWarningChoices(w,s){
 if(!applies(w))return [];
 return [...(!block(s)?[warn]:[]),...(s.shrineWarning?[review]:[])];
}
export function shrineWarningEnding(w,s){
 if(!applies(w)||!s.shrineWarning)return '';
 return 'Two villagers remember your earlier warning and keep the shrine rail clear while the evidence is explained. The notice did not establish that everyone was safe or compel the guardian.';
}
const warning=/^(?:try to )?(?:warn|alert|caution|inform) (?:the |nearby )?(?:villagers|village|people(?: at (?:the )?shrine)?)(?: (?:about|of) (?:the )?(?:cut charms|danger|broken protection))?$|^post (?:a |the )?(?:village |shrine )?(?:warning|warning notice)$/;
const questionWarning=/^(?:(?:can|could|should|how (?:can|do)) (?:i|we) (?:warn|alert|caution|inform|protect|help|keep safe) (?:the |nearby )?(?:villagers|village|people)(?: (?:about|of) (?:the )?(?:cut charms|danger|broken protection))?|how (?:can|do|could) (?:i|we) (?:protect|help|keep) (?:the )?villagers(?: safe)?)$/;
const power=/^(?:what (?:powers?|abilities|magic|spells?|skills?) (?:do (?:i|we) (?:have|know)|can (?:i|we) (?:use|cast|learn))|what(?:'s|s| is| are) (?:my |our )?(?:powers?|abilities|magic|spells?|skills?|role|class)|(?:can|could|how (?:can|do)) (?:i|we) (?:learn|use|train|practice) (?:to )?(?:sense spirits|spirit sensing|magic|summoning|spells?)|(?:can|could) (?:i|we) sense (?:the |a )?spirits?|(?:try to )?sense (?:the |a )?spirits?|am i (?:a |the )?(?:spirit hunter|summoner|shaman|exorcist)|(?:can|could) (?:i|we) (?:summon|cast) (?:a |my |the )?(?:spirit|spell|familiar))$/;
const spirit=/^(?:what (?:kind|type) of spirit (?:is|lives) (?:in|near) (?:the )?village|what (?:kind|type) of (?:spirit|creature|monster|guardian) is (?:it|this)|what(?:'s|s| is) (?:the |this )?(?:spirit|guardian|monster)|(?:can|could|should|how (?:can|do)) (?:i|we) (?:talk|speak|communicate) (?:to|with) (?:the )?(?:spirit|guardian|monster)|what is (?:the )?spirit doing)$/;
const danger=/^(?:are (?:we|i|the villagers) (?:in danger|safe)|is (?:the village|the shrine|my companion) safe|(?:can|could|how (?:can|do)) (?:i|we) (?:protect|help|keep safe) (?:my |our |the )?companion|(?:can|could|how (?:can|do)) (?:i|we) (?:protect|keep) [\p{L}\p{N} '-]{1,30}(?: safe)?)$/u;
const ward=/^(?:prepare|make|ready|create) (?:a |the )?(?:spare |new )?(?:shrine )?(?:ward|talisman|talisamn)$/;
const wardQ=/^(?:(?:can|could|should|how (?:can|do)) (?:i|we) (?:prepare|make|ready|create) (?:a |the )?(?:spare |new )?(?:shrine )?(?:ward|talisman|talisamn)|(?:can|could|should|how (?:can|do)) (?:i|we) (?:replace|restore|repair|fix) (?:the |cut |damaged )?charms?|(?:replace|restore|repair|fix) (?:the |cut |damaged )?charms?)$/;
const read=/^(?:review|show|check|recall) (?:the |my |our )?(?:village warning|shrine warning|warning notice)$/;
export function resolveShrineWarning(w,s,intent,move,address){
 if(!applies(w))return;
 const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
 const action=warning.test(cmd),askWarn=questionWarning.test(cmd),askPower=power.test(cmd),askSpirit=spirit.test(cmd),askWard=wardQ.test(cmd),prepare=ward.test(cmd),record=read.test(cmd);
 // A named character is only answered as an ally when the normal address
 // resolver actually identifies that person. A generic protect-X query may
 // match only the actual companion's name.
 const ally=w.npcs.ally.name,named=address?.npc?.id==='ally'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&/^(?:if|whether) (?:i|we) (?:are in danger|are safe|can protect (?:the )?villagers)$|^about (?:the )?(?:danger|village safety|protection)$/.test(address.topic);
 const companionTarget=cmd.endsWith(' '+ally.toLowerCase())||cmd.endsWith(' '+ally.toLowerCase()+' safe');
 const askDanger=danger.test(cmd)&&(!/^(?:can|could|how)/.test(cmd)||companionTarget||/\bcompanion\b/.test(cmd));
 if(!action&&!askWarn&&!askPower&&!askSpirit&&!askWard&&!prepare&&!record&&!named&&!askDanger)return;
 if(intent.deferred||intent.incompleteQuote||intent.plan)return say('Send one action or question at a time. No warning, ward or other action taken.');
 if(askPower)return say('You are a wandering summoner, not a registered spirit hunter. '+(s.guardianPlan==='charm'?'You prepared a spare shrine charm as an invitation, not a weapon or spell. ':'')+'This chapter does not establish a spell list, supernatural sensing skill, combat powers or a spirit contract. You can inspect physical evidence, prepare a spare charm after hearing the witness, or help the villagers. No ability learned or used.');
 if(askSpirit){
  const r=guardianCaseRecord(w,s);
  return say(r.guardian+' '+(s.ending?'The chapter is complete.':s.clues.length>=4?'The Forest Path ending lets you offer a charm and wait for its voluntary response; no conversation or binding is guaranteed.':'No direct spirit conversation has happened. Follow the evidence before deciding what the creature is.')+' No action taken.');
 }
 if(askWard||prepare){
  if(askWard&&/\b(?:replace|restore|repair|fix)\b/.test(cmd))return say((s.clues.length?'Leave the cut charms intact as evidence. ':'Inspect the shrine’s charms before attempting a repair. ')+(s.ending?'The chapter is complete.':'You can prepare a separate spare shrine charm on the Forest Path after hearing the witness, then choose how to restore protection.')+' No damaged charm replaced.');
  // "Ward" and "talisman" are common synonyms, not separate magic systems.
  const q=askWard||intent.text.includes('?')||['question','advice','help','meta','plan','stats'].includes(intent.type);
  return resolveGuardianPlan(w,s,{...intent,text:q?'can i prepare a spare shrine charm?':'Prepare a spare shrine charm'.toLowerCase(),type:q?'question':'action'},move,address);
 }
 if(record)return say(status(s)+' No time spent.');
 if(named||askDanger){
  const facts=s.ending?guardianCaseRecord(w,s).guardian:s.clues.length>=1?'The cut shrine charms show that protection was removed; no attack on you or '+ally+' has been recorded.':'The villagers report a monster, but you have not inspected the shrine. No attack on you or '+ally+' has been recorded.';
  return say((named?ally+' says, “'+facts+'”':facts)+' '+(s.ending?'The chapter is complete.':s.shrineWarning?status(s):s.clues.length?guidance:'Check the shrine first.')+' No action taken.');
 }
 if(s.shrineWarning)return say(status(s)+' No further time or energy spent.');
 if(askWarn||intent.text.includes('?')||['question','advice','help','meta','plan','stats'].includes(intent.type))return say((s.clues.length?guidance:'You can post a factual village warning after checking the shrine. It will cost 1 energy and one story turn; it will not accuse anyone or guarantee safety.')+' '+(block(s)||'Say “'+warn+'” to post the warning.')+' No action taken.');
 const reason=block(s);if(reason)return say(reason+' No time or resources spent.');
 s.stats.energy--;
 const summary='**Village warning posted:** you explain the cut charms to two villagers at the shrine and pin a notice asking people to leave the rail untouched and avoid pursuing the creature. They agree to pass the warning on. −1 energy; no culprit named, new clue, XP, ward or binding acquired. No village-wide safety guarantee.';
 s.shrineWarning={turn:s.turn+1,energy:1,summary};return move(summary);
}
