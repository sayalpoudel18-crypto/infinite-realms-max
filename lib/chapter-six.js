import {sectNavigation,recordSectTravel} from './sect-travel.js';
import {rootProfile} from './spirit-roots.js';
import {shortFollowup} from './follow-up.js';
import {chapterFiveSuggestions} from './chapter-five.js';

const TITLE='The Measured Spring',START='Continue to Chapter VI',CHECK='Inspect the spring basin',LEDGER='Read the water ledger',QI='Measure the spring with Qi',MANUAL='Measure the spring by hand',SHARE='Open the common cistern',SAVE='Reserve the water for training',REVIEW='Review the spring record';
const ARCHIVE='Sect Archive',COURT='Rain Court';
const say=narration=>({narration,resolved:false}),act=narration=>({narration,resolved:true});
const clean=t=>t.trim().replace(/[.!? ]+$/,'');
const start=/^(?:continue|start|begin|play|open) (?:to )?(?:the )?(?:chapter (?:vi|6|six)|measured spring)$/;
const cmds={check:CHECK,ledger:LEDGER,qi:QI,manual:MANUAL,share:SHARE,reserve:SAVE,review:REVIEW};
const named=/^(?:ask|talk to|speak to) (?:the )?(examiner lin|lin|guard jae|jae|wen ruo|wen|marshal sui|sui) (.+)$/;
const actors={lin:'Examiner Lin','examiner lin':'Examiner Lin',jae:'Guard Jae','guard jae':'Guard Jae',wen:'Wen Ruo','wen ruo':'Wen Ruo',sui:'Marshal Sui','marshal sui':'Marshal Sui'};
const safe=i=>!i.deferred&&!i.incompleteQuote&&!['question','advice','help','meta','stats','plan','restart'].includes(i.type)&&!/\?|\b(?:if|would|could|maybe|don't|do not|never|instead of|unless|(?:after|before|once|when) (?:i|we|you|resting))\b/.test(i.text);
const reading={Fire:'A thin ember warms the cracked rim; the wet seam alone stays cold.',Water:'A thread of water traces the leak beneath the measuring mark.',Wood:'A living reed darkens precisely where the damp seam begins.',Earth:'The tile shifts against the hollow beneath the basin.',Metal:'A soft note rings unevenly across the hairline fracture.',Void:'Light dims along the hidden seam and returns when you withdraw your current.'};
const terms='A Qi reading costs 12 Qi and 3 energy; a manual reading costs 0 Qi and 5 energy. Either earns 2 XP and measures the same leak. Neither repairs it, grants mastery or raises your realm.';
const choices='The remaining water can fill only one vessel today. Open the common cistern (+2 Outer Disciples, −1 Inner Council) for the waiting households, or reserve the water for supervised training (+2 Inner Council, −1 Outer Disciples). Both cost one turn, earn 3 XP and record the allocation. Neither gives you extra Qi or repairs the spring.';
function tag(r,state,speaker){return {...r,dialogueContext:{chapter:'measured-spring',topic:'spring',speaker,place:state.location}};}
function blocked(state,method){
  if(state.stats.hp<=0)return 'Rest until you have HP.';
  if(state.conversation?.offer||state.prismOffer&&state.progression.level===3||state.chamberTrialOffered&&state.progression.level===6)return 'Finish the pending examination or realm choice first.';
  const e=method==='qi'?3:5;
  if(state.stats.energy<e||method==='qi'&&state.stats.qi<12)return 'Recover first: you need '+(method==='qi'?'12 Qi and ':'')+e+' energy.';
  return '';
}
function next(world,s){
  const c=s.chapterSix;
  return !c.evidence.basin?[world.setting,CHECK]:!c.evidence.ledger?[ARCHIVE,LEDGER]:!c.method?[world.setting,MANUAL]:!c.ending?[COURT,SHARE]:null;
}
function guide(w,s){
  const c=s.chapterSix,n=next(w,s);
  if(!n)return 'Chapter VI complete: '+c.ending.title+'. '+c.ending.summary;
  if(s.location!==n[0])return 'Go to '+n[0]+' first.';
  if(!c.evidence.basin||!c.evidence.ledger)return 'Next: '+n[1]+'.';
  if(!c.method)return terms+' '+(blocked(s,'qi')||'Qi reading available.')+' '+(blocked(s,'manual')||'Manual reading available.');
  return choices;
}
function scene(w,s,p){
  const c=s.chapterSix;
  if(p===w.setting)return c.ending?'Lin has marked the leaking basin for repair. The water was allocated as recorded.':'Lin holds a clay cup beneath the dripping basin. Jae sets the last two empty vessels beside it.';
  if(p===ARCHIVE)return 'Wen opens a water ledger; it is not the spirit-root folio or the training register.';
  if(p===COURT)return c.ending?'Sui keeps the allocation slip beside the water ledger.':'Two groups wait beside the empty vessels, each with a different claim to the remaining water.';
  return '';
}
function update(s,description,status='active'){const q=s.quests.find(q=>q.title===TITLE);if(q)Object.assign(q,{description,status});}
function recent(s,turns){
  for(let i=turns.length-1,n=0;i>=1&&n<5;i-=2,n++){
    const gm=turns[i],p=turns[i-1],c=gm?.dialogueContext;
    if(c?.chapter==='measured-spring'&&c.place===s.location&&Object.values(actors).includes(c.speaker))return c;
    if(gm?.who!=='gm'||p?.who!=='player'||!/^(?:show|check|list) (?:me )?(?:my |the )?(?:stats|inventory|quests)[.!? ]*$/i.test(p.text))break;
  }
}
export function chapterSixSuggestions(w,s){
  if(w.id!=='h'||!s.chapterSix)return null;
  const n=next(w,s),c=s.chapterSix;
  if(!n)return [REVIEW,...(chapterFiveSuggestions(w,s)||[]).filter(x=>x!==START),'Show my techniques'];
  if(s.location!==n[0])return ['Go to '+n[0],REVIEW,'Rest'];
  if(!c.evidence.basin||!c.evidence.ledger)return [n[1],REVIEW,'Rest'];
  if(!c.method)return [...(!blocked(s,'qi')?[QI]:[]),...(!blocked(s,'manual')?[MANUAL]:[]),'Ask Lin about the spring',REVIEW,'Rest'];
  return [...(s.stats.hp>0?[SHARE,SAVE]:['Rest']),'Ask Sui about the spring',REVIEW];
}
export function resolveChapterSix(w,s,i,turns=[]){
  if(w.id!=='h')return;
  const t=clean(i.text),starting=start.test(t);
  if(!s.chapterFive?.ending)return starting?say('Finish Chapter V before starting Chapter VI. No action taken.'):undefined;
  let c=s.chapterSix;
  if(!c){
    if(!starting)return;
    if(!safe(i))return say('Say “'+START+'” on its own when ready. No action taken.');
    c=s.chapterSix={priorPass:s.chapterFive.ending.id,evidence:{},method:null,ending:null};
    recordSectTravel(s,w.setting,6);
    s.quests.push({title:TITLE,status:'active',description:'Inspect the spring basin at the Testing Plaza.'});
    const past=c.priorPass==='pair'?'The apprentice from your shared pass arrives with a household water vessel.':'The apprentice who missed the formal slot arrives with a household water vessel.';
    return act('**Chapter VI: '+TITLE+'**\n\n'+past+' “We can wait for another practice slot,” she says, “but we cannot drink a promise.” '+scene(w,s,w.setting)+' The spring feeds both the household cistern and the supervised training yard.');
  }
  if(starting)return say(guide(w,s)+' No action taken.');
  if(t===REVIEW.toLowerCase())return say('**Spring record**\n\n'+Object.values(c.evidence).join('\n\n')+'\n\n'+guide(w,s)+' No action taken.');
  const nav=sectNavigation(w,s,i,p=>scene(w,s,p));if(nav)return nav;
  if(/^(?:look around|look about|look|what do i see)$/.test(t)&&scene(w,s,s.location))return say(scene(w,s,s.location)+' No action taken.');
  const m=named.exec(t),subject=m&&/\b(?:spring|water ledger|cistern|water allocation)\b/.test(m[2]);
  const prior=(shortFollowup(i.text)||m&&shortFollowup(m[2]))?recent(s,turns):null;
  if(prior&&m&&!subject&&actors[m[1]]!==prior.speaker)return say('Name a spring topic for that person first. No action taken.');
  const person=subject?actors[m[1]]:prior?.speaker;
  if(person){
    if(i.deferred||i.incompleteQuote||/^ask her\b/.test(t))return say('Ask one person one spring question at a time. No action taken.');
    const where=person==='Wen Ruo'?ARCHIVE:person==='Marshal Sui'?COURT:w.setting;
    if(s.location!==where)return say(person+' discusses the spring at '+where+'. No action taken.');
    const answer=c.ending?c.ending.summary:person==='Wen Ruo'?'Wen points to the two vessels in the ledger. “They share one inlet. Read the recorded measurements before dividing the last water.”':person==='Marshal Sui'?choices:person==='Guard Jae'?'Jae turns a vessel upside down. “Training can wait one day. The households need water too; the council still has a legitimate claim to the supervised slot.”':terms;
    return tag(say(answer+' No action taken.'),s,person);
  }
  const cmd=Object.keys(cmds).find(k=>cmds[k].toLowerCase()===t);
  if(!cmd&&!/\b(?:spring basin|water ledger|measure the spring|common cistern|reserve the water for training)\b/.test(t))return;
  if(!cmd||!safe(i)||c.ending)return say(guide(w,s)+' No action taken.');
  const n=next(w,s);
  if(cmd==='check'||cmd==='ledger'){
    const key=cmd==='check'?'basin':'ledger';
    if(c.evidence[key])return say(c.evidence[key]+' Already recorded. No action taken.');
    if(s.location!==n[0]||cmd==='ledger'&&!c.evidence.basin)return say(guide(w,s)+' No action taken.');
    c.evidence[key]=cmd==='check'?'The marked basin has a slow leak beneath its rim. The remaining measured water is clean; the basin itself needs repair.':'Wen’s ledger confirms that the remaining clean water fills one vessel, not both. The training reserve is separate from the household allocation.';
    s.stats.xp++;update(s,cmd==='check'?'Read the water ledger at the Sect Archive.':'Return to the Testing Plaza and choose how to measure the spring.');
    return tag(act(c.evidence[key]+' 1 XP gained.'),s,cmd==='check'?'Examiner Lin':'Wen Ruo');
  }
  if(cmd==='qi'||cmd==='manual'){
    if(c.method)return say('The measurement is already recorded. No resources spent.');
    if(!c.evidence.basin||!c.evidence.ledger||s.location!==w.setting)return say(guide(w,s)+' No action taken.');
    const b=blocked(s,cmd);if(b)return say(b+' No action taken.');
    const qi=cmd==='qi',e=qi?3:5,root=rootProfile(w,s);
    s.stats.energy-=e;if(qi)s.stats.qi-=12;s.stats.xp+=2;c.method=cmd;
    c.evidence.measurement=(qi?(root?.confirmed?root.elements.map(x=>reading[x]).filter(Boolean).join(' '):'Lin’s neutral indicator follows the leak.'): 'You place a marked cup beneath the seam and count equal intervals by hand.')+' Lin confirms the same measured leak. One vessel of clean water remains; the spring is not repaired.';
    update(s,'Go to Rain Court and choose where the remaining water goes.');
    return tag(act(c.evidence.measurement+' 2 XP gained; '+(qi?'12 Qi and ':'')+e+' energy spent. No realm or mastery change.'),s,'Examiner Lin');
  }
  if(!c.method||s.location!==COURT)return say(guide(w,s)+' No allocation made.');
  if(s.stats.hp<=0)return say('Rest until you have HP. No allocation made.');
  const share=cmd==='share',title=share?'Common Cistern':'Training Reserve';
  const summary=share?'Sui directs the last vessel into the common cistern so the households can draw it today. The supervised training yard must wait for a fresh supply.':'Sui locks the last vessel into the supervised training reserve. The households must use the ordinary well until the spring is repaired.';
  c.ending={id:cmd,title,summary};s.stats.xp+=3;
  for(const [name,delta] of [['Outer Disciples',share?2:-1],['Inner Council',share?-1:2]]){
    const f=s.factions.find(x=>x.name===name);if(f)f.standing+=delta;else s.factions.push({name,standing:delta});
  }
  update(s,summary+' The leak still needs repair.','completed');
  return tag(act('**'+title+'**\n\n'+summary+' The leak still needs repair. 3 XP gained. Chapter VI is complete.'),s,'Marshal Sui');
}
