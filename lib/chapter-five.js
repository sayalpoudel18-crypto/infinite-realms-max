import {sectNavigation,recordSectTravel} from './sect-travel.js';
import {rootProfile} from './spirit-roots.js';
import {shortFollowup} from './follow-up.js';
import {prepareTrainingFocus} from './qi-sparring.js';

const TITLE='The Unwritten Name', START='Continue to Chapter V';
const RULES='Inspect the qualification rules', REGISTER='Check the practice register';
const QI='Demonstrate controlled Qi', FOOT='Demonstrate basic footwork';
const SOLO='Take a solo practice pass', PAIR='Request a paired practice pass';
const REVIEW='Review the qualification record', ARCHIVE='Sect Archive', COURT='Rain Court';
const say=narration=>({narration,resolved:false}), act=narration=>({narration,resolved:true});
const startPattern=/^(?:(?:continue|start|begin|play|open) (?:to )?(?:the )?(?:chapter (?:v|5|five)|unwritten name))$/;
const commands={rules:/^(?:inspect|read|check|review) (?:the )?qualification rules$/,
  register:/^(?:check|read|inspect|review) (?:the )?practice register$/,
  qi:/^(?:demonstrate|show|perform) (?:a |my )?controlled qi(?: demonstration)?$/,
  foot:/^(?:demonstrate|show|perform) (?:the )?basic footwork$/,
  solo:/^(?:take|accept|request) (?:a |the )?solo practice pass$/,
  pair:/^(?:request|take|accept) (?:a |the )?paired practice pass$/};
const find=text=>Object.entries(commands).find(([,pattern])=>pattern.test(text))?.[0];
const safe=intent=>!intent.deferred&&!intent.incompleteQuote&&!['question','advice','help','meta','stats','plan','restart'].includes(intent.type)&&
  !/\?|\b(?:if|would|could|maybe|don't|do not|never|instead of|unless|(?:after|before|once|when) (?:i|we|you|resting))\b/.test(intent.text);
const clean=text=>text.trim().replace(/[.!? ]+$/,'');
const tag=(state,topic,speaker)=>({chapter:'unwritten-name',topic,speaker,place:state.location});
const tagged=(result,state,topic,speaker)=>({...result,dialogueContext:tag(state,topic,speaker)});
const evidence={
  rules:'The qualification rules require a safe demonstration of control, not a particular root or realm. The broken hall is closed. No practice pass permits entry.',
  register:'Wen’s register has one supervised outdoor practice slot. Its rules allow two disciples to share the slot in alternating turns, with the same supervisor and no additional stones.'
};
const chooseText='A solo practice pass gives you the whole supervised slot (+2 Inner Council, −1 Outer Disciples). A paired practice pass shares that one slot with the waiting apprentice (+2 Outer Disciples, −1 Inner Council); you take turns under Jae’s supervision. Both award 3 XP and a real pass item, not a realm advancement. Redeeming the solo pass later costs 6 energy for 3 XP and one sparring focus; the paired lesson costs 3 energy for 2 XP and up to 1 trust with Jae.';
const demoText='Demonstrate controlled Qi for 10 Qi, 4 energy, one turn and 2 XP, or demonstrate basic footwork for 0 Qi, 3 energy, one turn and 1 XP. Neither awards technique mastery or opens a realm. Both qualify for either pass.';
function blocker(state,method){
  if(state.stats.hp<=0)return 'Your HP is 0. Rest to recover HP first.';
  if(state.conversation?.offer||state.prismOffer&&state.progression.level===3||state.chamberTrialOffered&&state.progression.level===6)return 'Finish the outstanding realm or examination choice first.';
  const energy=method==='qi'?4:3;
  if(state.stats.energy<energy||method==='qi'&&state.stats.qi<10)return 'This demonstration requires '+(method==='qi'?'10 Qi and ':'')+energy+' energy. Recover first.';
  return '';
}
const rootLines={Fire:'The flame follows the chalk line without touching the paper.',Water:'The water current stays within the marked circle.',Wood:'A pale green current reaches each mark in order.',Earth:'The tile settles evenly beneath your current.',Metal:'A single clear tone crosses all three marks.',Void:'The indicator dims and returns to its original brightness.'};
function controlledReading(world,state){
  const root=rootProfile(world,state);
  return root?.confirmed?root.elements.map(e=>rootLines[e]).filter(Boolean).join(' ')||'The neutral indicator stays within its marked range.':'The neutral indicator stays within its marked range.';
}
const PASS_REVIEW='Review practice pass';
const passTerms=id=>id==='solo'?{title:'Solo Practice Pass',command:'Use solo practice pass',energy:6,xp:3}:{title:'Paired Practice Pass',command:'Use paired practice pass',energy:3,xp:2};
function passBlock(world,state){
  const c=state.chapterFive,pass=passTerms(c?.ending?.id);
  if(!c?.ending)return 'You have not earned a practice pass yet.';
  if(c.lesson)return 'The practice pass is already used. The stamped pass remains in your inventory as a record.';
  if(!state.inventory.some(i=>i.name===pass.title&&Number.isSafeInteger(i.qty)&&i.qty>0))return 'The recorded pass is not in your inventory. No lesson can start.';
  if(state.location!==world.setting)return 'Return to the Testing Plaza to use your practice pass with Jae.';
  if(state.stats.hp<=0)return 'Your HP is 0. Rest to recover HP first.';
  if(state.conversation?.offer||state.prismOffer&&state.progression.level===3||state.chamberTrialOffered&&state.progression.level===6)
    return 'Finish choosing the outstanding realm or examination offer first.';
  if(state.stats.energy<pass.energy)return 'You need '+pass.energy+' energy for this lesson. Rest first.';
  return '';
}
const passHelp=(world,state)=>{
  const c=state.chapterFive;
  if(!c?.ending)return 'You have not earned a practice pass yet. Finish the qualification first.';
  if(c.lesson)return c.ending.title+' — lesson completed. '+c.lesson.summary+' The stamped pass is a record, not another lesson.';
  const pass=passTerms(c.ending.id);
  return pass.title+' — 1 supervised lesson remaining. '+pass.energy+' energy, '+pass.xp+' XP, no Qi.'+
    (c.ending.id==='solo'?' Prepare one sparring focus; focus never stacks.':' Share the lesson with the apprentice and gain up to 1 trust with Jae.')+
    ' No technique mastery or realm change. '+(passBlock(world,state)||'Jae is ready at the Testing Plaza.');
};
const usePass=/^(?:(?:use|redeem|present) (?:my |the )?(?:(solo|paired) )?practice pass|attend (?:my |the )?supervised (?:practice|lesson)|train with (?:guard )?jae (?:using|with) (?:my |the )?practice pass)$/;
const askPass=/^(?:(?:review|show|check|inspect) (?:my |the )?(?:(?:solo|paired) )?practice pass|(?:can|could|should) i (?:use|redeem|present) (?:my |the )?(?:(?:solo|paired) )?practice pass(?: now)?|how (?:do|can) i (?:use|redeem) (?:my |the )?practice pass|what (?:does|is) (?:my |the )?practice pass(?: do| for)?)$/;
function resolvePass(world,state,intent){
  const text=clean(intent.text),use=usePass.exec(text),question=askPass.test(text);
  if(!use&&!question)return;
  const c=state.chapterFive;
  if(!c?.ending)return say(passHelp(world,state)+' No action taken.');
  if(use?.[1]&&use[1]!== (c.ending.id==='solo'?'solo':'paired'))
    return say('You can use only your recorded '+c.ending.title+'. No action taken.');
  if(question||intent.text.includes('?')||['question','advice','help','meta','stats'].includes(intent.type))return say(passHelp(world,state)+' No action taken.');
  if(!safe(intent))return say('Send the practice pass command as a separate action when ready. No time or resources spent.');
  const blocked=passBlock(world,state);
  if(blocked)return say(blocked+' No time or resources spent.');
  const pass=passTerms(c.ending.id),solo=c.ending.id==='solo';
  state.stats.energy-=pass.energy;state.stats.xp+=pass.xp;
  let summary,focus=false,trust=0;
  if(solo){
    focus=prepareTrainingFocus(state,'Solo practice lesson');
    summary='Jae marks your pass used after a full round at the outdoor practice frame. '+(focus?'You prepare one sparring focus.':'You keep your existing sparring focus; it cannot stack.');
  }else{
    let rel=state.relationships.find(r=>r.name==='Guard Jae');
    if(!rel)state.relationships.push(rel={name:'Guard Jae',trust:0});
    if(rel.trust<5){rel.trust++;trust=1;}
    summary='The apprentice takes her turn, then you take yours. Jae marks both places on the shared pass. '+(trust?'Jae’s trust increases by 1.':'Jae’s trust is unchanged.');
  }
  summary+=' '+pass.xp+' XP gained, '+pass.energy+' energy spent. No Qi, realm or technique mastery change.';
  c.lesson={id:c.ending.id,energy:pass.energy,xp:pass.xp,focusPrepared:focus,trustGained:trust,summary};
  return tagged(act(summary+' Your one supervised lesson is complete.'),state,'qualification','Guard Jae');
}
// A single extra round after the formal lesson. The apprentice can learn
// ordinary footwork without being granted another formal slot or a realm.
const FOLLOW_REVIEW='Review practice follow-up';
const COACH='Coach the apprentice in footwork', REFINE='Refine your footwork alone';
const followCommands={
  coach:/^(?:coach|teach|help) (?:the )?apprentice (?:in |with )?(?:basic )?footwork$/,
  refine:/^(?:refine|rehearse|practice) (?:my |your )?footwork alone$/
};
function followBlock(world,state,kind){
  const c=state.chapterFive;
  if(!c?.lesson)return 'Complete the supervised practice lesson first.';
  if(c.followup)return 'You already completed your practice follow-up.';
  if(state.location!==world.setting)return 'Return to the Testing Plaza.';
  if(state.stats.hp<=0)return 'Your HP is 0. Rest to recover HP first.';
  if(state.conversation?.offer||state.prismOffer&&state.progression.level===3||state.chamberTrialOffered&&state.progression.level===6)
    return 'Finish the outstanding realm or examination choice first.';
  const energy=kind==='coach'?4:3;
  if(state.stats.energy<energy)return 'You need '+energy+' energy. Rest first.';
  return '';
}
function followHelp(world,state){
  const c=state.chapterFive;
  if(!c?.lesson)return 'Complete the supervised practice lesson first. No follow-up is available yet.';
  if(c.followup)return '**Practice follow-up complete.** '+c.followup.summary;
  return 'Choose one optional extra round. Coach the apprentice in footwork: 4 energy, 2 XP, +1 Outer Disciples standing; she learns ordinary steps, not an extra formal appointment. Refine your footwork alone: 3 energy, 1 XP, one sparring focus (never stacks). Neither spends Qi, raises your realm or grants technique mastery. '+(state.trainingFocus?'You already have prepared focus. ':'')+'Coach: '+(followBlock(world,state,'coach')||'available.')+' Refine: '+(followBlock(world,state,'refine')||'available.');
}
function followChoices(world,state){
  const c=state.chapterFive;
  if(!c?.lesson)return [];
  if(c.followup)return [FOLLOW_REVIEW];
  if(state.location!==world.setting)return ['Go to the Testing Plaza',FOLLOW_REVIEW];
  return [...(!followBlock(world,state,'coach')?[COACH]:[]),...(!followBlock(world,state,'refine')?[REFINE]:[]),FOLLOW_REVIEW];
}
function resolvePracticeFollowup(world,state,intent){
  const text=clean(intent.text),kind=Object.keys(followCommands).find(k=>followCommands[k].test(text));
  const subject=/\b(?:practice follow-up|(?:coach|teach|help) (?:the )?apprentice (?:in |with )?(?:basic )?footwork|(?:refine|rehearse|practice) (?:my |your )?footwork alone)\b/.test(text);
  if(!kind&&!subject)return;
  const c=state.chapterFive;
  if(!kind||!safe(intent)){
    const askJae=/^(?:ask|talk to|speak to) (?:guard )?jae about (?:the |my )?practice follow-up$/.test(text);
    if(askJae&&state.location!==world.setting)return say('Jae discusses practice at the Testing Plaza. No action taken.');
    const answer=followHelp(world,state)+' No action taken.';
    return askJae&&!intent.deferred&&!intent.incompleteQuote?tagged(say('Jae says, “'+answer+'”'),state,'qualification','Guard Jae'):say(answer);
  }
  const blocked=followBlock(world,state,kind);
  if(blocked)return say(blocked+' No time or resources spent.');
  const coach=kind==='coach',energy=coach?4:3,xp=coach?2:1;
  state.stats.energy-=energy;state.stats.xp+=xp;
  let focus=false,standing=0,summary;
  if(coach){
    let faction=state.factions.find(f=>f.name==='Outer Disciples');
    if(!faction)state.factions.push(faction={name:'Outer Disciples',standing:0});
    faction.standing++;standing=1;
    summary='You draw three footprints in the dust. The apprentice mirrors the first two, loses her balance on the third, then tries again at half speed. Jae nods when she stops safely. '+(c.ending.id==='solo'?'She still has no formal solo appointment; this was ordinary footwork, not another supervised slot.':'She keeps the lesson from your shared appointment separate from this informal practice.')+' Outer Disciples standing increases by 1.';
  }else{
    focus=prepareTrainingFocus(state,'Footwork refinement');
    summary='You repeat the corner step from the lesson until the change of direction is smooth, then stop before you lose your balance. '+(focus?'You prepare one sparring focus.':'You keep your existing sparring focus; it cannot stack.');
  }
  summary+=' '+xp+' XP gained, '+energy+' energy spent. No Qi, realm or technique mastery change.';
  c.followup={id:kind,energy,xp,focusPrepared:focus,standingGained:standing,summary};
  return tagged(act(summary+' Your one practice follow-up is complete.'),state,'qualification','Guard Jae');
}
function next(world,state){
  const c=state.chapterFive;
  return !c.evidence.rules?{place:world.setting,command:RULES}:!c.evidence.register?{place:ARCHIVE,command:REGISTER}:
    !c.method?{place:world.setting,command:FOOT}:!c.ending?{place:COURT,command:SOLO}:null;
}
function guide(world,state){
  const c=state.chapterFive,n=next(world,state);
  if(!n)return 'Chapter V is complete. '+REVIEW+'. '+(c.lesson?followHelp(world,state):passHelp(world,state));
  if(state.location!==n.place)return 'Go to '+n.place+' first.';
  if(!c.evidence.rules||!c.evidence.register)return 'Next: “'+n.command+'”.';
  if(!c.method)return demoText+(blocker(state,'qi')?' Controlled Qi: '+blocker(state,'qi'):'')+(blocker(state,'foot')?' Footwork: '+blocker(state,'foot'):'');
  return chooseText;
}
function updateQuest(state,description,status='active'){
  const q=state.quests.find(q=>q.title===TITLE);if(q)Object.assign(q,{description,status});
}
export function chapterFiveSuggestions(world,state){
  if(world.id!=='h'||!state.chapterFour?.ending)return null;
  const c=state.chapterFive;
  if(!c)return [START,'Review the training-hall report','Recap the story','Cultivate','Rest'];
  const n=next(world,state);
  if(!n)return ['Continue to Chapter VI',...(!c.lesson&&state.location!==world.setting?['Go to the Testing Plaza']:!passBlock(world,state)?[passTerms(c.ending.id).command]:[]),...followChoices(world,state),PASS_REVIEW,REVIEW,'Review the training-hall report','Cultivate','Rest'];
  if(state.location!==n.place)return ['Go to '+n.place,REVIEW,'Rest'];
  if(!c.evidence.rules||!c.evidence.register)return [n.command,'Look around',REVIEW,'Rest'];
  if(!c.method)return [...(!blocker(state,'qi')?[QI]:[]),...(!blocker(state,'foot')?[FOOT]:[]),'Ask Jae about the qualification',REVIEW,'Rest'];
  return [SOLO,PAIR,'Ask Sui about the practice pass',REVIEW];
}
function scene(world,state,place){
  const c=state.chapterFive;
  if(place===world.setting)return c.ending?(c.followup?'Jae checks the stamped pass. The extra practice is recorded, and the old hall is still closed.':c.lesson?'Jae checks the stamped pass. The apprentice studies the chalk footprints. You may choose one extra round of informal practice.':'Jae checks the new '+(c.ending.id==='solo'?'solo':'paired')+' pass beside the chalk circle. The closed hall is unchanged.'):
    'Jae watches a young apprentice brush a name from the wet sign-up slate. She has no space in the schedule. Lin has set a simple qualification board beside the outdoor circle.';
  if(place===ARCHIVE)return 'Wen has the practice register open beside the old maintenance ledger. He keeps the two records apart.';
  if(place===COURT)return c.ending?'Sui has recorded your '+c.ending.title+' in the Rain Court register.':'Sui holds one blank practice pass. He asks whether it should carry one name or two.';
  return '';
}
const names={'examiner lin':'Examiner Lin',lin:'Examiner Lin','guard jae':'Guard Jae',jae:'Guard Jae','wen ruo':'Wen Ruo',wen:'Wen Ruo','marshal sui':'Marshal Sui',sui:'Marshal Sui'};
function speech(world,state,person,follow){
  const c=state.chapterFive;
  if(person==='Guard Jae'&&c.ending)return (c.lesson?'Jae taps the stamped pass. ':c.ending.id==='pair'?'Jae points to the two names. “You take turns. I stay for both rounds.” ':'Jae folds the unused second name line. “Your time is yours.” ')+passHelp(world,state)+(c.lesson?' '+followHelp(world,state):'');
  if(person==='Guard Jae')return follow?'Jae says, “A rare root doesn’t make a person easy to teach. I want to see you stop when your partner says stop.”':
    'Jae watches the apprentice wipe the slate. “She can do the forms. She can’t train if every appointment goes to one person with a better root.”';
  if(person==='Examiner Lin')return c.method?'Lin checks the recorded demonstration. “That is evidence of control, not a realm rank.”':demoText;
  if(person==='Wen Ruo')return c.evidence.register?'Wen taps the two name lines. “One slot, two turns if you share. No extra stones are promised.”':'Wen says, “Read the register before deciding who must wait.”';
  return c.ending?'Sui closes the register. “The recorded decision stands: '+c.ending.title+'. Neither pass grants entry to the broken hall.”':c.method?chooseText:'Sui says, “Bring your recorded demonstration first. I will not award a pass for a promise.”';
}
function recent(state,turns){
  for(let i=turns.length-1,n=0;i>=1&&n<5;i-=2,n++){
    const gm=turns[i],player=turns[i-1],c=gm?.dialogueContext;
    if(c?.chapter==='unwritten-name'&&c.place===state.location&&Object.values(names).includes(c.speaker))return c;
    if(gm?.who!=='gm'||player?.who!=='player'||!/^(?:(?:show|list|check) (?:me )?(?:my |the )?(?:stats|inventory|quests)|review (?:the )?qualification record)[.!? ]*$/i.test(player.text))break;
  }
}
export function resolveChapterFive(world,state,intent,turns=[]){
  if(world.id!=='h')return;
  const followup=resolvePracticeFollowup(world,state,intent);if(followup)return followup;
  const redemption=resolvePass(world,state,intent);if(redemption)return redemption;
  const text=clean(intent.text),start=startPattern.test(text);
  if(!state.chapterFour?.ending)return start?say('Finish Chapter IV before starting Chapter V. No action taken.'):undefined;
  let c=state.chapterFive;
  if(!c){
    if(!start)return;
    if(!safe(intent))return say('Say “Continue to Chapter V” on its own when ready. No action taken.');
    c=state.chapterFive={priorHall:state.chapterFour.ending.id,priorMethod:state.chapterFour.method,evidence:{},method:null,ending:null};
    recordSectTravel(state,world.setting,5);
    state.quests.push({title:TITLE,status:'active',description:'Inspect the qualification rules at the Testing Plaza.'});
    const prior=c.priorHall==='courtyard'?'Your courtyard school gives the beginners a place to stand, but its supervised appointments are filling up.':
      'The repair reserve is intact. The hall remains closed, so Jae has arranged one outdoor appointment without spending the reserved stones.';
    return act('**Chapter V: '+TITLE+'**\n\n'+prior+' '+scene(world,state,world.setting)+'\n\n“Do I need a better spirit root just to get my name on the slate?” the apprentice asks. Lin turns the qualification board around. “No. Read the rules.”');
  }
  if(start)return say(c.ending?'Chapter V is already complete.':guide(world,state));
  if(/^(?:(?:review|show|read back) (?:the |my )?qualification record|what (?:is|does) (?:the |my )?qualification record(?: say)?)$/.test(text))
    return say('**Qualification record**\n\n'+(Object.values(c.evidence).join('\n\n')||'No qualification evidence recorded yet.')+'\n\n'+
      (c.ending?'Your decision: **'+c.ending.title+'**. '+(state.quests.find(q=>q.title===TITLE)?.description||'')+' '+passHelp(world,state)+(c.lesson?' '+followHelp(world,state):''):guide(world,state))+' No action taken.');
  const nav=sectNavigation(world,state,intent,place=>scene(world,state,place));if(nav)return nav;
  if(/^(?:look around|look about|look|what do i see)$/.test(text)&&[world.setting,ARCHIVE,COURT].includes(state.location))return say(scene(world,state,state.location)+' No action taken.');
  const named=/^(?:ask|talk to|speak to|question) (?:the )?(examiner lin|lin|guard jae|jae|wen ruo|wen|marshal sui|sui) (.+)$/.exec(text);
  const relevant=named&&/\b(?:qualification|practice pass|practice register|demonstration)\b/.test(named[2]);
  const short=shortFollowup(intent.text)||named&&shortFollowup(named[2]);
  const prior=short?recent(state,turns):null;
  if(prior&&named&&!relevant&&names[named[1]]!==prior.speaker)return say('Name a qualification topic for that person first. No action taken.');
  const person=relevant?names[named[1]]:prior?.speaker;
  if(person){
    if(intent.deferred||intent.incompleteQuote)return say('Ask one question at a time. No action taken.');
    if(/^ask her\b/.test(text))return say('Name the person you want to ask. No action taken.');
    const where=person==='Wen Ruo'?ARCHIVE:person==='Marshal Sui'?COURT:world.setting;
    if(state.location!==where)return say(person+' discusses the qualification at '+where+'. No action taken.');
    return tagged(say(speech(world,state,person,Boolean(prior))+' No action taken.'),state,'qualification',person);
  }
  const command=find(text),subject=/\b(?:qualification rules|practice register|controlled qi demonstration|demonstrate controlled qi|demonstrate basic footwork|solo practice pass|paired practice pass)\b/.test(text);
  if(!command&&!subject)return;
  if(c.ending)return say('Chapter V is complete: **'+c.ending.title+'**. No decision or resource changes.');
  if(!command||!safe(intent))return say(guide(world,state)+' No action taken.');
  const n=next(world,state);
  if(command==='rules'||command==='register'){
    if(c.evidence[command])return say(c.evidence[command]+' Already recorded. No action taken.');
    if(command==='register'&&!c.evidence.rules||state.location!==n.place)return say(guide(world,state)+' No evidence discovered.');
    c.evidence[command]=evidence[command];state.stats.xp++;
    updateQuest(state,command==='rules'?'Check the practice register at the Sect Archive.':'Return to the Testing Plaza for either demonstration.');
    return tagged(act(evidence[command]+' 1 XP gained.'),state,'qualification',command==='rules'?'Examiner Lin':'Wen Ruo');
  }
  if(command==='qi'||command==='foot'){
    if(c.method)return say('You already recorded your qualification demonstration. No Qi, XP or time spent.');
    if(!c.evidence.rules||!c.evidence.register||state.location!==world.setting)return say(guide(world,state)+' No demonstration recorded.');
    const blocked=blocker(state,command);if(blocked)return say(blocked+' No time or resources spent.');
    state.stats.energy-=command==='qi'?4:3;
    if(command==='qi')state.stats.qi-=10;
    const xp=command==='qi'?2:1;state.stats.xp+=xp;c.method=command;
    c.evidence.demonstration=command==='qi'?controlledReading(world,state)+' Lin signs the control observation.':
      'You trace the marked footwork pattern and stop on Jae’s signal without using Qi. Jae signs the control observation.';
    updateQuest(state,'Bring the recorded demonstration to Rain Court and choose one pass.');
    return tagged(act(c.evidence.demonstration+' '+xp+' XP gained. '+(command==='qi'?'10 Qi and 4 energy':'3 energy, no Qi')+' spent. No realm or mastery change.'),state,'qualification',command==='qi'?'Examiner Lin':'Guard Jae');
  }
  if(!c.method||state.location!==COURT)return say(guide(world,state)+' No decision made.');
  const pair=command==='pair',pass=pair?'Paired Practice Pass':'Solo Practice Pass';
  const outcome=pair?'Sui writes your name and the apprentice’s name on the same pass. Jae draws a line through the middle of the lesson time. You each get one turn with him.':
    'Sui writes only your name on the pass. You have the full supervised lesson. Jae tells the apprentice he will look for another opening; she does not have one yet.';
  const priorAllocation=c.priorHall==='courtyard'?'The courtyard school keeps its earlier allocation.':'The three repair stones remain reserved; the hall stays closed.';
  c.ending={id:command,title:pass};state.inventory.push({name:pass,qty:1});state.stats.xp+=3;
  for(const [name,delta] of [['Outer Disciples',pair?2:-1],['Inner Council',pair?-1:2]]){
    const faction=state.factions.find(f=>f.name===name);if(faction)faction.standing+=delta;else state.factions.push({name,standing:delta});
  }
  updateQuest(state,outcome+' '+priorAllocation,'completed');
  return tagged(act('**'+pass+'**\n\n'+outcome+' '+priorAllocation+' You receive the pass and gain 3 XP. It is not a sect promotion or realm breakthrough. Chapter V is complete.'),state,'qualification','Marshal Sui');
}
