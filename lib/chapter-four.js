import {sectNavigation,recordSectTravel} from './sect-travel.js';
import {chapterThreeLead,gateForum} from './hollow-contacts.js';
import {shortFollowup} from './follow-up.js';
import {rootProfile} from './spirit-roots.js';

const TITLE='The Hall of Borrowed Light';
const START='Continue to Chapter IV';
const INSPECT='Inspect the training array';
const LEDGER='Read the maintenance ledger';
const TEST='Test the array with Qi';
const MARK='Mark the damaged array';
const COURTYARD='Open courtyard training';
const RESERVE='Reserve stones for repairs';
const ARCHIVE='Sect Archive',COURT='Rain Court';
const qiCost=12,energyCost=5;
const say=narration=>({narration,resolved:false});
const play=narration=>({narration,resolved:true});
const startPattern=/^(?:(?:continue|start|begin|play|open) (?:to )?(?:the )?(?:chapter (?:iv|4|four)|hall of borrowed light))$/;
const commands={
  array:/^(?:inspect|examine|check|study|look at) (?:the )?(?:damaged |cracked )?training array$/,
  ledger:/^(?:read|inspect|check|review|examine) (?:the )?maintenance ledger$/,
  test:/^(?:test|measure|check) (?:the )?(?:training )?array (?:with|using) (?:my )?qi$/,
  mark:/^(?:mark|label|record) (?:the )?(?:damaged|cracked) (?:training )?array$/,
  courtyard:/^(?:open|start|organize|organise|begin) (?:the )?(?:courtyard training|courtyard practice|a courtyard training group)$/,
  reserve:/^(?:reserve|save|set aside|keep) (?:the )?(?:spirit )?stones for (?:array )?repairs$/
};
const facts={
  array:'A cracked training-array channel runs beneath the first practice tile. Its warning line has faded. The damaged hall should not be used until repaired.',
  ledger:'The maintenance ledger records three replacement spirit stones waiting for allocation. No entry proves anyone stole them.',
  test:'Your controlled Qi test shows the cracked channel loses Qi even at the lowest flow. Lin stops the test and keeps the hall closed.',
  mark:'You mark the visible crack and the faded warning line. Lin keeps the hall closed. The array was not tested under flow.'
};
// Every root can make the same controlled observation. The visible response
// differs, but the measured report never claims a technique was cast or mastered.
const arrayReadings={
  fire:'The Fire Qi lights three etched marks in sequence. At the crack, the last mark goes dark before the first.',
  dual:'Your Fire and Water Qi form two thin currents. At the crack, both currents fade before reaching the final mark.',
  wood:'A thread of Wood Qi turns the etched marks pale green. The glow thins sharply where the channel splits.',
  earth:'Your Earth Qi settles into the tile like a light weight. At the split, the pressure mark drops before the end of the channel.',
  metal:'A quiet Metal Qi tone moves along the engraved line. The note fades abruptly at the crack before the final mark answers.',
  void:'Your Void Qi draws the indicator lights inward. At the crack the final indicator fails to return when Lin closes the test loop.'
};
function arrayReading(world,state){
  if(!rootProfile(world,state)?.confirmed)return 'The neutral indicator dims at the cracked channel before the final mark responds.';
  return arrayReadings[state.rootPath??'void']||'The neutral indicator dims at the cracked channel before the final mark responds.';
}
const methodSummary=c=>c.method==='test'
  ?'The measured report records the leak under controlled flow. It gives the repair team a baseline to compare after repairs.'
  :c.method==='mark'?'The marked report records visible damage only. The repair team still needs a controlled measurement before it can compare the repaired array.':'';
const methodOutcome=(c,courtyard)=>c.method==='test'
  ?'Lin files the measured flow report '+(courtyard?'for the next repair allocation.':'with the repair reserve.')+' The hall will need a comparison test before reopening.'
  : 'Lin files the marked report '+(courtyard?'for the next repair allocation.':'with the repair reserve.')+' A controlled measurement is still needed before the hall can reopen.';
// The earlier case is a different record. Carry its consequences forward
// without awarding new evidence or revealing sealed witness names.
const priorCase={
  public:{
    opening:'Wen brings three blank name lines like the ones on Lantern Steps. “They should be able to report a faulty hall without putting their places in the sect at risk.”',
    scene:'Wen keeps the three accounts from Lantern Steps separate from the new maintenance ledger.',
    courtyard:'Wen leaves an unnamed sign-up sheet beside the practice circles so the beginners can attend without becoming witnesses.',
    reserve:'Wen posts the closure and the repair allocation without listing the apprentices who complained.'
  },
  inquiry:{
    opening:'Lin puts a spare sheet beside the warning tile. “What we learned from the second seal still matters. Let someone else compare our account with the thing itself.”',
    scene:'Lin keeps the matched wax impression and the old inquiry register in their separate folder.',
    courtyard:'Lin leaves a copy of the allocation with Wen so someone outside the lesson can check what the stones were used for.',
    reserve:'Lin asks Wen to record the repair allocation before the stones leave the register. They will check it against the actual work.'
  },
  bargain:{
    opening:'Mei passes through on her way from the shelter. “The twelve reached the shelter. The second keeper still hasn’t signed in. Make this new promise one someone can check, too.”',
    scene:'Mei keeps the tally of twelve arrivals and the unsigned watch line on separate pages.',
    courtyard:'Mei asks Jae to record which lessons actually take place, rather than let a promise of practice stand in for the lesson.',
    reserve:'Mei asks for the date of the next inspection to be recorded. Holding the stones is a promise, not a repaired hall.'
  }
};
const oldCase=state=>priorCase[state.chapterThree?.path];
const reportName=mode=>mode==='test'?'Measured array report':'Marked array report';
const title=mode=>mode==='courtyard'?'The Courtyard School':'The Repair Reserve';
const clean=text=>text.trim().replace(/[.!? ]+$/,'');
const findCommand=text=>Object.entries(commands).find(([,re])=>re.test(text))?.[0];
const advisory=intent=>['question','stats','help','advice','meta','plan','restart'].includes(intent.type)||
  intent.deferred||intent.incompleteQuote||/\?|\b(?:if|would|could|maybe|don't|do not|never|instead of|unless|(?:after|once|when|before|as soon as) (?:i|we|you|resting))\b/.test(intent.text);
const tag=(state,topic,speaker)=>({chapter:'borrowed-light',topic,speaker,place:state.location});
const tagged=(result,state,topic,speaker)=>({...result,dialogueContext:tag(state,topic,speaker)});
const optionsText='Both plans keep the damaged hall closed. Open courtyard training to use the three replacement stones for supervised beginner practice outside the hall (+2 Outer Disciples, −1 Inner Council). Or reserve the stones for repairs (+2 Inner Council, −1 Outer Disciples); the beginners miss their next practice. Neither plan repairs the hall instantly. Both award 3 XP.';
function testBlock(state){
  if(state.stats.hp<=0)return 'Your HP is 0. Rest to recover HP first.';
  if(state.prismOffer&&state.progression.level===3||state.chamberTrialOffered&&state.progression.level===6)return 'Finish choosing your realm trial method first.';
  if(state.stats.qi<qiCost||state.stats.energy<energyCost)return 'The controlled test needs '+qiCost+' Qi and '+energyCost+' energy. Recover first, or mark the visible damage instead.';
  return '';
}
const testText='With Lin supervising, you can run a controlled test for 12 Qi, 5 energy and one turn, earning 2 XP and a measured report. Or mark the visible crack for one turn and 1 XP without consuming Qi or energy. Both produce evidence; only the controlled test confirms the leak under flow and supplies a baseline for later repairs.';
function updateQuest(state,text){const q=state.quests.find(q=>q.title===TITLE);if(q)q.description=text;}
function nextLead(world,state){
  const c=state.chapterFour;
  return !c.evidence.array?{where:world.setting,command:INSPECT}:
    !c.evidence.ledger?{where:ARCHIVE,command:LEDGER}:
    !c.method?{where:world.setting,command:MARK}:
    !c.ending?{where:COURT,command:COURTYARD}:null;
}
function guide(world,state){
  const next=nextLead(world,state);
  return !next?'Chapter IV is complete. You can review the training-hall report.':
    state.location!==next.where?'Go to '+next.where+' first.':
    !state.chapterFour.method&&state.chapterFour.evidence.ledger?testText+(testBlock(state)?' '+testBlock(state):''):
    state.chapterFour.method?methodSummary(state.chapterFour)+' '+optionsText:'Next: “'+next.command+'”.';
}
export function chapterFourSuggestions(world,state){
  if(world.id!=='h'||!state.chapterThree?.ending)return null;
  const c=state.chapterFour;
  if(!c)return [START,'Review the gate record','Recap the story','Cultivate','Rest'];
  if(c.ending)return ['Review the training-hall report','Recap the story','Go to the Testing Plaza','Cultivate','Rest'];
  const next=nextLead(world,state);
  if(state.location!==next.where)return ['Go to '+next.where,'Review the training-hall report','Rest'];
  if(!c.evidence.array||!c.evidence.ledger)return [next.command,'Look around','Review the training-hall report','Rest'];
  if(!c.method)return [...(!testBlock(state)?[TEST]:[]),MARK,'Ask Lin about the training hall','Review the training-hall report','Rest'];
  return [COURTYARD,RESERVE,'Ask Sui about the training hall','Review the training-hall report'];
}
function scene(world,state,place){
  const c=state.chapterFour;
  if(place===world.setting)return c.ending?
    (c.ending.id==='courtyard'?'Jae counts beginners on the courtyard stones. The broken hall remains closed.':'Lin ties the repair reserve shut. The broken hall remains closed.'):
    'At the edge of the Testing Plaza, apprentices wait beside a small, empty practice hall. Lin has barred its damaged array. Jae has drawn one training circle outside.';
  if(place===ARCHIVE)return 'Wen has opened the maintenance ledger beside a stack of unanswered requisitions. He waits for you to check it.';
  if(place===COURT)return c.ending?'Sui has written your training-hall decision into the Rain Court register.':
    'Sui waits with three allocation tags laid on a dry bench. The damaged hall will stay closed. The decision is what the three stones will be used for.';
  if(place===chapterThreeLead(state)?.place)return (oldCase(state)?.scene||'The earlier gate record is settled.')+' The training-hall inquiry is a separate matter.';
  if(place===gateForum)return 'The earlier gate-record decision stands: '+state.chapterThree.ending.title+'. The training-hall inquiry is a separate matter.';
}
function recentTopic(state,turns){
  // Allow a read-only status check between an actual answer and a follow-up,
  // but never cross a travel/action response or guess from player assertions.
  for(let i=turns.length-1,seen=0;i>=1&&seen<5;i-=2,seen++){
    const last=turns[i],c=last?.dialogueContext;
    if(last?.who!=='gm')break;
    if(c?.chapter==='borrowed-light'&&c.place===state.location)return c;
    const player=turns[i-1];
    if(player?.who!=='player'||!/^(?:(?:show|list|check) (?:me )?(?:my |the )?(?:stats|inventory|quests)|what is in (?:my |the )?(?:bag|inventory)|what am i carrying|review (?:the |my )?training[- ]hall report)[.!? ]*$/i.test(player.text))break;
  }
  return null;
}
function talk(world,state,speaker,topic,follow=false){
  const c=state.chapterFour;
  if(speaker==='Examiner Lin'){
    if(!c.evidence.array)return 'Lin lays a hand on the closed door. “I won’t let them practice inside until we know what is wrong. Inspect the training array first.”';
    if(!c.evidence.ledger)return follow?'Lin says, “The warning line faded where the channel cracked. The hall stays closed. Wen’s ledger can tell us whether replacements are waiting.”':'Lin points at the damaged channel. “The crack is real. We still need Wen’s record to know what supplies are available.”';
    if(!c.method)return follow?'“One test under gentle flow can show more than a sketch,” Lin says. “But you can mark the damage without spending your Qi. Either way the hall stays closed.” '+testText:testText;
    return c.method==='test'?'“The leak showed itself even under your small current,” Lin says. “That report is proof of the fault, not proof that someone caused it deliberately.” '+methodSummary(c):
      '“We have a clear mark of the crack, not a measured flow,” Lin says. “That is still enough to keep the hall closed while we arrange repairs.” '+methodSummary(c);
  }
  if(speaker==='Wen Ruo')return c.evidence.ledger&&follow?'Wen says, “A missing approval is a gap in the paperwork, not a confession. Record the three stones and the missing signatures separately.”':c.evidence.ledger?'Wen taps three unsent requisitions. “Three stones, still waiting. The missing signatures tell us the request stalled. They do not tell us who is at fault.”':
    'Wen turns the ledger to a page with a faded ribbon. “Read this page before you accuse anyone.”';
  if(speaker==='Guard Jae')return c.ending?.id==='courtyard'?'Jae says, “No one here has to pretend they already know the forms. I can count the turns while Lin teaches.”':
    c.ending?.id==='reserve'?'Jae folds the practice circle marker. “They will be disappointed, but I can tell them what the stones are waiting for.”':
    follow?'Jae says, “A beginner who misses the first lesson may not come back. But nobody should learn their first technique on a broken array.”':
    'Jae points at the apprentice with the polished practice sword. “She has been waiting all week for her first real lesson. We can train outside without pretending the damaged hall is safe.”';
  return c.ending?'Sui taps the register. “The decision stands: '+c.ending.title+'. The hall itself stays closed until repaired.”':
    !c.method?'Sui says, “Bring an actual report before we assign the stones. No decision today without it.”':
    follow?'Sui says, “There are only three stones in the ledger. They can support a lesson now or be held for repairs. I cannot spend them twice. We will keep the damaged hall closed in either case.” '+methodSummary(c)+' '+optionsText:methodSummary(c)+' '+optionsText;
}
export function resolveChapterFour(world,state,intent,turns=[]){
  if(world.id!=='h')return;
  const text=clean(intent.text),start=startPattern.test(text);
  if(!state.chapterThree?.ending)return start?say('Finish Chapter III before starting Chapter IV. Nothing was started.'):undefined;
  let c=state.chapterFour;
  if(!c){
    if(!start)return;
    if(advisory(intent))return say('Say “Continue to Chapter IV” on its own when you are ready. No action taken.');
    c=state.chapterFour={priorRecord:state.chapterThree.ending.id,evidence:{},method:null,ending:null};
    recordSectTravel(state,world.setting,4);
    state.quests.push({title:TITLE,status:'active',description:'Inspect the training array at the Testing Plaza.'});
    const prior=c.priorRecord==='public'?'After your public gate record, the apprentices no longer whisper their complaints. They have gathered where everyone can see them.':
      'After your sealed gate record, the council asks Lin to keep the apprentices’ complaint off the board until he has proof.';
    return play('**Chapter IV: '+TITLE+'**\n\n'+prior+'\n\n'+(oldCase(state)?.opening||'')+'\n\nA small training hall is dark at the edge of the plaza. One apprentice stands outside with a wooden practice sword she has polished until the handle shines. “They said today,” she tells Jae. Lin holds up a warning tile. “Not until we know why the array failed.” '+scene(world,state,world.setting));
  }
  if(start)return say(c.ending?'Chapter IV is already complete.':guide(world,state));
  const review=/^(?:(?:review|show|read back) (?:the |my |our )?training[- ]hall report|what (?:is|does) (?:the |my |our )?training[- ]hall report(?: say)?|review (?:the )?chapter (?:iv|4|four) evidence)$/.test(text);
  if(review)return say('**Training-hall report**\n\n'+(Object.values(c.evidence).join('\n\n')||'No training-hall evidence recorded yet.')+
    '\n\n'+(c.ending?'Your decision: **'+c.ending.title+'**. '+(state.quests.find(q=>q.title===TITLE&&q.status==='completed')?.description||''):guide(world,state))+' No action taken.');
  const nav=sectNavigation(world,state,intent,place=>scene(world,state,place));if(nav)return nav;
  if(/^(?:look around|look about|look|what do i see)$/.test(text)&&[world.setting,ARCHIVE,COURT].includes(state.location))return say(scene(world,state,state.location)+' No action taken.');
  const named=/^(?:ask|talk to|speak to|question) (?:the )?(examiner lin|lin|wen ruo|wen|records keeper|guard jae|jae|marshal sui|sui) (.+)$/.exec(text);
  const names={'examiner lin':'Examiner Lin',lin:'Examiner Lin','wen ruo':'Wen Ruo',wen:'Wen Ruo','records keeper':'Wen Ruo','guard jae':'Guard Jae',jae:'Guard Jae','marshal sui':'Marshal Sui',sui:'Marshal Sui'};
  const where={'Examiner Lin':world.setting,'Guard Jae':world.setting,'Wen Ruo':ARCHIVE,'Marshal Sui':COURT};
  const short=phrase=>shortFollowup(phrase)||/^(?:ask (?:him |her |them )?)?(?:how|how so|how does that work|how would that help|tell me more)[.!? ]*$/.test(phrase);
  const prior=(short(intent.text)||named&&short(named[2]))?recentTopic(state,turns):null;
  const relevant=named&&/\b(?:training hall|training array|maintenance ledger|repair reserve|courtyard training|repair stones|damaged array|array test)\b/.test(named[2]);
  if(prior&&named&&names[named[1]]!==prior.speaker&&!relevant)return say('Name the training-hall topic you want to discuss with '+names[named[1]]+'. No action taken.');
  const person=relevant?names[named[1]]:prior?.speaker;
  if(person){
    if(intent.deferred||intent.incompleteQuote)return say('Ask one question at a time. No action taken.');
    if(state.location!==where[person])return say('For this training-hall conversation, meet '+person+' at '+where[person]+'. No action taken.');
    if(prior&&/^ask her\b/.test(text))return say('Which person do you mean? Name the person you want to ask. No action taken.');
    return tagged(say(talk(world,state,person,'hall',Boolean(prior))+' No action taken.'),state,'hall',person);
  }
  const command=findCommand(text);
  // Questions and plans with these subjects must not reach a generic
  // investigation or the earlier chapter's choice handler.
  const subject=/\b(?:training array|damaged array|maintenance ledger|array with qi|array using qi|courtyard training|courtyard practice|stones for repairs|training hall)\b/.test(text);
  if(!command&&!subject)return;
  if(c.ending)return say('Chapter IV is complete: **'+c.ending.title+'**. No decision or resource changes.');
  if(!command||advisory(intent))return say(guide(world,state)+' No action taken.');
  const next=nextLead(world,state);
  if(command==='array'||command==='ledger'){
    if(c.evidence[command])return say(c.evidence[command]+' Already recorded. No action taken.');
    if((command==='ledger'&&!c.evidence.array)||next.where!==state.location)return say(guide(world,state)+' No evidence discovered.');
    c.evidence[command]=facts[command];state.stats.xp++;
    updateQuest(state,command==='array'?'Go to the Sect Archive and read the maintenance ledger.':'Return to the Testing Plaza. Test the array with Qi or mark the visible damage.');
    return tagged(play((command==='array'?'Lin kneels beside the faded line in the floor. ':'Wen runs a finger down the unsigned requests. ')+facts[command]+' You gain 1 XP.'),state,'hall',command==='array'?'Examiner Lin':'Wen Ruo');
  }
  if(command==='test'||command==='mark'){
    if(c.method)return say('You already recorded the '+reportName(c.method)+'. No Qi, XP or time spent.');
    if(!c.evidence.array||!c.evidence.ledger||state.location!==world.setting)return say(guide(world,state)+' No evidence discovered.');
    if(command==='test'&&testBlock(state))return say(testBlock(state)+' No Qi or time spent.');
    const xp=command==='test'?2:1;
    if(command==='test'){state.stats.qi-=qiCost;state.stats.energy-=energyCost;}
    state.stats.xp+=xp;c.method=command;c.evidence.survey=command==='test'?arrayReading(world,state)+' '+facts.test:facts.mark;
    state.inventory.push({name:reportName(command),qty:1});
    updateQuest(state,'Bring your training-hall report to Rain Court and decide how to allocate the three stones.');
    return tagged(play(c.evidence.survey+' Lin hands you the '+reportName(command)+'. '+xp+' XP gained.'+(command==='test'?' 12 Qi and 5 energy spent.':' No Qi or energy spent.')),state,'hall','Examiner Lin');
  }
  if(!c.method||state.location!==COURT)return say(guide(world,state)+' No decision made.');
  const courtyard=command==='courtyard';
  const outcome=(courtyard?'Sui signs the courtyard allocation. Jae chalks three practice circles in the open air, and Lin takes the first lesson. The stones will support supervised practice today, but the damaged hall will have to wait for another repair allocation.':
    'Sui seals the three stones in the repair register. Lin and Wen will check the repair before the hall reopens. Outside, Jae tells the beginners why their lesson must wait. The stones will not be spent on practice today.')+' '+(oldCase(state)?.[command]||'')+' '+methodOutcome(c,courtyard);
  const history=c.priorRecord==='public'?'A nameless copy of the new report goes beside the earlier public record.':
    'The new allocation is posted without witness names. The earlier sealed testimony stays under its two keys.';
  c.ending={id:command,title:title(command)};
  const q=state.quests.find(q=>q.title===TITLE);Object.assign(q,{status:'completed',description:outcome+' '+history});
  for(const [name,delta] of [['Outer Disciples',courtyard?2:-1],['Inner Council',courtyard?-1:2]]){
    const faction=state.factions.find(f=>f.name===name);if(faction)faction.standing+=delta;else state.factions.push({name,standing:delta});
  }
  state.stats.xp+=3;
  return tagged(play('**'+c.ending.title+'**\n\n'+outcome+' '+history+'\n\nYou gain 3 XP. Chapter IV is complete.'),state,'hall','Marshal Sui');
}
