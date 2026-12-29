import {sectNavigation,recordSectTravel} from './sect-travel.js';
import {cultivationProfile,recoveryFirst} from './cultivation.js';
import {rootProfile} from './spirit-roots.js';
import {shortFollowup} from './follow-up.js';
import {chapterThreeLead,gateForum as FORUM,hollowContactLocations} from './hollow-contacts.js';
export {chapterThreeContact} from './hollow-contacts.js';
const TITLE='The Names We Keep';
const START='Continue to Chapter III';
const PUBLIC='Post the shared record';
const PRIVATE='Seal the shared record';
const routes={
  public:{
    command:'Ask Wen for the missing names',
    target:/^(?:ask|talk to|speak to)\b.*\bwen\b.*\b(?:names|witnesses|record)\b/,
    exact:/^(?:ask (?:wen(?: ruo)?|the records keeper) (?:for|about|to show(?: me)?) (?:the )?(?:missing names|witness accounts|witness statements|gate record)|ask (?:wen(?: ruo)?|the records keeper) what the witnesses saw|(?:talk to|speak to) wen(?: ruo)? about (?:the )?(?:missing names|witness accounts|witness statements))[.! ]*$/,
    advice:'Wen folds the sheet along the blank lines. “I can ask them what they saw. I cannot promise they will give us their names.”',
    followBefore:'Wen says, “Someone who gives evidence could lose their place in the sect. I want accounts that can be compared without treating a name as the price of being heard.”',
    followAfter:'Wen says, “The three accounts agree about the twelve people. That supports what happened at the gate. It still does not tell us that every witness wants to be named.”',
    resultAdvice:'Wen taps the three accounts. “They agree on where the twelve were. That does not give us permission to name anyone who spoke.”',
    coda:{public:'The basket maker points to her trade on the copy. “That is enough of a name for the board,” she says.',private:'Wen leaves the signature lines empty for anyone who has not agreed to sign. “A sealed room does not make a signature voluntary.”'},
    opening:'An open hearing sounded fair last night. By dawn someone has painted twelve blank squares on the steps. Wen is there with three people who want to be heard but won’t give their names to the council.',
    visit:'Wen has left three seats beside the lantern, all facing away from the watching crowd. “They’ll talk to us. The crowd is another matter.”',
    result:'Wen passes around a sheet with three blank lines. A basket maker fills one with her trade, not her name. Two others do the same. Taken together, their accounts place all twelve people inside the gate before it was locked.',
    proof:'Three accounts independently place all twelve people inside the gate before it was locked.',
  },
  inquiry:{
    command:'Check Lin’s second seal',
    target:/^(?:check|inspect|examine|compare|verify)\b.*\b(?:seal|wax|stamp)\b/,
    exact:/^(?:(?:check|inspect|examine|verify) (?:the |lin's )?second (?:wax )?seal(?: (?:by hand|with my hands))?|compare (?:the |lin's )?second (?:wax )?seal (?:with|to|against) (?:the )?register)[.! ]*$/,
    advice:'Lin turns the two keys over. “If the council denies the inquiry, we need something that can be compared with the register. Check the second seal, not the old requisition.”',
    followBefore:'Lin says, “A key can be returned and a person can deny a meeting. A matching mark in wax and in the register would be harder to explain away.”',
    followAfter:'Lin says, “The flaw is the same in two independent records. That is why we can say the hearing happened. It does not establish how the judges will rule.”',
    resultAdvice:'Lin sets the register beside the impression. “The same flaw appears on both. That proves the inquiry happened, not what the judges will decide.”',
    coda:{public:'Lin points to the matched seal in the public account. The council may dispute the testimony, but it can no longer claim there was no inquiry.',private:'Lin lays the record of both keepers beside the testimony. Each key holder can now verify that the first inquiry really took place.'},
    opening:'Lin’s private inquiry protected Mei, but the council now says the case was never opened. Lin asks you to meet him in the Seal Room before the second key is called back.',
    visit:'Lin has turned the two keys so their teeth face inward. “They can ask for the keys,” he says. “They can’t ask the wax to forget.”',
    result:'The first wax seal is clean. The second has a gap where a grain of sand sat when Wen sealed the case. Its register carries the same flaw: the inquiry did happen, with both keepers present.',
    proof:'The second seal matches the register, proving both keepers attended the inquiry.',
  },
  bargain:{
    command:'Ask Mei for the gate tally',
    target:/^(?:ask|talk to|speak to)\b.*\bmei\b.*\b(?:tally|count|list|gate)\b/,
    exact:/^(?:ask (?:courier )?mei (?:for|about|to show(?: me)?) (?:the )?(?:gate tally|shelter tally|arrival tally|keeper tally)|(?:talk to|speak to) (?:courier )?mei about (?:the )?(?:gate tally|shelter tally|arrival tally)|ask (?:courier )?mei how many people reached the shelter)[.! ]*$/,
    advice:'Mei sets an empty bowl on the bench. “People reaching the shelter is one promise. Having two keepers at the gate is another. We should check both.”',
    followBefore:'Mei says, “Counting the arrivals tells us whether the families got through. Checking the second signature tells us whether someone else has taken the watch. One cannot answer for the other.”',
    followAfter:'Mei says, “The tally tells us where the twelve are. The empty line tells us the second keeper has not signed in. The two promises must still be judged separately.”',
    resultAdvice:'Mei traces the empty signature line. “The families made it. Don’t let anyone count that as proof that Sui kept every part of the deal.”',
    coda:{public:'Mei pins the tally beside the public record. The blank second-keeper line stays visible, so the promise is still something the disciples can check.',private:'Mei slips the tally into the sealed file. “The families are safe for now. We will still need to ask who is covering the second watch.”'},
    opening:'Sui opened the gate as agreed. Mei reports that the new keeper never arrived. Meet her at the Wayside Shelter to learn whether those promises made it past the gate.',
    visit:'Mei is counting empty bowls instead of people. “Everyone can hold a bowl. Not everyone wants their name on the watch’s list.”',
    result:'Mei counts the twelve bowls with you, then shows you a blank second signature. The families got through. The second keeper did not report for duty.',
    proof:'Twelve people reached the shelter, but the promised second keeper never signed in.',
  },
};
const sealNotes={
  steady:'You hold the tracing paper flat without touching the wax. Lin watches the small gap come through. “Same hands as at the practice seal. The next person can check our work without taking my word for it.”',
  redirect:'By the window, you turn the lamp sideways until the small gap casts its own shadow. Lin moves the register beside it. “You found another way to show where the mark went. Just like with the spare groove.”',
};
const TRACE='Trace the second seal with Qi';
const traces={
  metal:{skill:'True Tone Lattice',detail:'A thin Metal Qi note follows the rim of the seal. The resonance changes at a tiny interruption where the grain of sand once rested. Lin marks the gap on clean tracing paper without touching the wax.'},
  earth:{skill:'Faultline Lattice',detail:'You spread a light Earth Qi lattice around the support beneath the wax. A shallow depression interrupts the pressure pattern where a grain of sand once sat. Lin sketches the matching gap in the register without disturbing the original.'},
  fire:{skill:'Ember Thread',detail:'A narrow line of warmth follows the rim. You stop before the wax softens. Lin holds fresh paper above the impression, where the trapped grain of sand leaves a small gap.'},
  dual:{skill:'Steam Spiral',detail:'A ribbon of cool mist settles around the rim. The gap interrupts the condensation. Lin copies its outline onto paper without rubbing the seal.'},
  wood:{skill:'Jade Lattice',detail:'The paper fibers rise under your Wood Qi. Lin places the sheet behind the wax, then follows the tiny break where the grain left its mark.'},
  void:{skill:'Star Compression',detail:'A dark point passes across the wax without touching it. The shadow changes at the tiny gap. Lin traces its outline onto a separate sheet.'},
};
function sealTraceSkill(world,state){
  if(state.progression.level<4 || !rootProfile(world,state)?.confirmed)return null;
  const trace=traces[state.rootPath ?? 'void'];
  const skill=trace && cultivationProfile(world,state)?.techniques.find(t=>t.name===trace.skill && t.unlocked);
  return skill ? {trace,skill}:null;
}
function traceBlock(world,state){
  const available=sealTraceSkill(world,state);
  if(!available)return 'Qi tracing opens after the Prism Trial in Qi Condensation, once your root is confirmed.';
  if(state.location!==chapterThreeLead(state)?.place)return 'Go to the Seal Room to trace the seal with Lin.';
  if(state.chamberTrialOffered && state.progression.level===6)return 'Finish choosing the Chamber Trial method before tracing the seal.';
  const {skill}=available;
  if(state.stats.hp<=0)return recoveryFirst;
  if(state.stats.qi<skill.qi || state.stats.energy<skill.energy)
    return 'You need '+skill.qi+' Qi and '+skill.energy+' energy for '+skill.name+'. Recover or cultivate at the Testing Plaza first.';
  return '';
}
function traceOffer(world,state){
  const available=sealTraceSkill(world,state);
  if(!available)return 'You can always check the second seal by hand.';
  const {skill}=available;
  return 'Use '+skill.name+' to make a separate Qi-traced seal impression: '+skill.qi+' Qi, '+skill.energy+
    ' energy, one turn, 1 XP for the clue and one successful use toward mastery. Checking by hand also takes one turn and earns the same clue and XP, without spending Qi or energy.';
}

const speak=narration=>({narration,resolved:false});
const play=narration=>({narration,resolved:true});
const suiName='Marshal Sui';
const suiOpening='Sui taps the empty folders. “Post the account without names, or seal testimony so it can be used at a hearing. I can’t promise you both.”';
const dialogueTag=(route,c,topic)=>({chapter:'names-we-keep',path:c.path,topic,
  speaker:topic==='choice'?suiName:route.npc,place:topic==='choice'?FORUM:route.place});
const withDialogue=(result,route,c,topic)=>({...result,dialogueContext:dialogueTag(route,c,topic)});
const simplePeek=/^(?:(?:show|list|check) (?:me )?(?:my |the )?(?:stats|inventory|quests)|what is in (?:my |the )?(?:bag|inventory)|what am i carrying|review (?:the |my )?gate record)[.!? ]*$/i;
const namedShort=/^(?:ask|question) (?:the )?(?:(?:examiner )?(lin)|(wen(?: ruo)?|records keeper)|(courier mei|mei)|(?:marshal )?(sui)) (.+)$/;
function shortTopic(text){
  const named=namedShort.exec(text);
  const phrase=named?.[5]??text;
  const query=phrase.replace(/^ask (?:him |her |them )?/,'').replace(/[.!? ]+$/,'');
  if(!shortFollowup(phrase)&&! /^(?:how|how so|how does that work|how would that help|tell me more)$/.test(query)) return null;
  return {named:named?(named[1]?'Examiner Lin':named[3]?'Courier Mei':named[4]?suiName:'Wen Ruo'):null,
    pronoun:/^ask (him|her|them)\b/.exec(text)?.[1]};
}
// Read only server-authored context, not words the player put into a message.
// A new conversation or action breaks the chain; a status peek or successful
// travel may preserve the referent, but never permits a remote answer.
function recentDialogue(turns,route,c){
  for(let i=turns.length-1,seen=0;i>=1&&seen<5;i-=2,seen++){
    const gm=turns[i],player=turns[i-1];
    if(gm?.who!=='gm'||player?.who!=='player')break;
    const tag=gm.dialogueContext;
    for(const topic of ['record','choice']){
      const expected=dialogueTag(route,c,topic);
      if(tag&&Object.entries(expected).every(([key,value])=>tag[key]===value))return expected;
    }
    // Old saves have no dialogue tag. Accept only a known actual GM scene.
    if(c.record&&typeof gm.text==='string'&&gm.text.startsWith(route.result))return dialogueTag(route,c,'record');
    if(typeof gm.text==='string'&&[route.advice,route.resultAdvice].some(line=>gm.text.startsWith(line)))return dialogueTag(route,c,'record');
    if(gm.text===suiOpening&&c.record)return dialogueTag(route,c,'choice');
    if(simplePeek.test(player.text)||(/^you arrive at \*\*/i.test(gm.text)&&/^(?:go|walk|travel|head|return)\b/i.test(player.text)))continue;
    break;
  }
  return null;
}
function suiExplanation(c,follow){
  if(c.ending?.id==='public')return follow
    ? 'Sui says, “The facts are now public. The names are not. The council may still demand named testimony before it rules.”'
    : 'Sui nods toward the notice board. “You chose a public account without names. The disciples can cite it, but a formal hearing may still need witnesses.”';
  if(c.ending?.id==='private')return follow
    ? 'Sui says, “Two people hold the keys. That protects the testimony, but it means the disciples cannot read it for themselves.”'
    : 'Sui points to the locked folder. “You chose sealed testimony. Named witnesses can speak at a hearing, but the public cannot read their statements.”';
  return follow
    ? 'Sui says, “A public account lets the disciples challenge the court without exposing witnesses. A sealed account gives the hearing named testimony, but the public has to trust the keepers. Neither has been chosen.”'
    : suiOpening;
}
function contextualReply(world,state,route,c,intent,turns){
  const query=shortTopic(intent.text);
  if(!query)return;
  if(intent.deferred||intent.incompleteQuote)return speak('Ask the follow-up on its own. No action taken.');
  const previous=recentDialogue(turns,route,c);
  let selected=previous;
  // Explicit naming can establish a topic, but only for the actual chapter contact.
  if(query.named){
    if(query.named===route.npc)selected=dialogueTag(route,c,'record');
    else if(query.named===suiName&&c.record)selected=dialogueTag(route,c,'choice');
    else return speak('Which part should '+query.named+' explain? The current gate-record lead is with '+route.npc+' at '+route.place+'. No action taken.');
  }
  if(!selected)return speak('Which part do you mean? '+(state.location===route.place?'Ask '+route.npc+' about this chapter’s record.':state.location===FORUM?'Ask Sui about the two folders.':'Name the person you want to ask.')+' No action taken.');
  if((query.pronoun==='her'&&selected.speaker!=='Courier Mei')||(query.pronoun==='him'&&selected.speaker==='Courier Mei'))
    return speak('Do you mean '+selected.speaker+'? Name the person you want to ask. No action taken.');
  if(state.location!==selected.place)return withDialogue(speak(selected.speaker+' is at '+selected.place+'. Go there to continue that conversation. No action taken.'),route,c,selected.topic);
  if(selected.topic==='choice'&&!c.record)return speak('Collect the gate record before discussing the two folders. No action taken.');
  return withDialogue(speak((selected.topic==='choice'?suiExplanation(c,true):c.record?route.followAfter:route.followBefore)+' No action taken.'),route,c,selected.topic);
}
const routeFor=state=>{
  const id=state.chapterThree?.path ?? state.chapterTwo?.ending?.id;
  return Object.hasOwn(routes,id)?{...routes[id],...chapterThreeLead(state)}:null;
};
export function chapterThreeSuggestions(world,state) {
  const r=routeFor(state), c=state.chapterThree;
  if (!r) return null;
  if (!c) return [START,'Recap the story','Cultivate','Rest'];
  if (c.ending) return ['Review the gate record','Recap the story','Go to the Testing Plaza','Cultivate','Rest'];
  if (!c.record) return [state.location===r.place?r.command:'Go to '+r.place,
    ...(c.path==='inquiry'&&!traceBlock(world,state)?[TRACE]:[]),'Look around','Review the gate record','Rest'];
  if (state.location!==FORUM) return ['Go to the South Gate','Review the gate record','Rest'];
  return [PUBLIC,PRIVATE,'Ask Sui about the gate record','Review the gate record'];
}

export function resolveChapterThree(world,state,intent,turns=[]) {
  const route=routeFor(state);
  if (!route) return;
  const {text,type,action}=intent;
  const advisory=['question','stats','help','advice','meta','plan'].includes(type) ||
    /\?|\b(?:if|would|could|maybe|don't|do not|never|instead of|unless|(?:after|once|when|before|as soon as) (?:i|we|you|resting))\b/.test(text);
  const start=/^(?:(?:continue|start|begin|play|open) (?:to )?(?:the )?(?:chapter (?:iii|3|three)|names we keep))[.! ]*$/.test(text);
  const review=/^(?:(?:review|read back|show) (?:the |my |our )?(?:gate record|chapter (?:iii|3|three) evidence)|what (?:is|was) (?:the |my |our )?gate record|what does (?:the |my |our )?gate record say|what did (?:i|we) learn here|what evidence do (?:i|we) have in chapter (?:iii|3|three))[.!? ]*$/.test(text);
  let c=state.chapterThree;
  if (!c) {
    if (!start) return;
    if (advisory || intent.deferred || intent.incompleteQuote) return speak('Chapter III follows your last choice. Say “Continue to Chapter III” on its own when you’re ready.');
    c=state.chapterThree={path:state.chapterTwo.ending.id,record:null,ending:null};
    recordSectTravel(state,route.place,3);
    state.quests.push({title:TITLE,status:'active',description:'At '+route.place+', '+route.command[0].toLowerCase()+route.command.slice(1)+'.'});
    return play('**Chapter III: '+TITLE+'**\n\n'+route.opening+'\n\n'+route.visit+
      (c.path==='inquiry'&&sealTraceSkill(world,state)?'\n\nLin slides a clean sheet beside the register. “If you want to use your Qi, we can make a separate impression. Or check it by hand.” '+traceOffer(world,state):''));
  }
  const quest=()=>state.quests.find(q=>q.title===TITLE);
  const sealNote=()=>c.path==='inquiry' && Object.hasOwn(sealNotes,c.sealMethod) ? '\n\n'+sealNotes[c.sealMethod] : '';
  const recordLine=()=>c.record || 'You haven’t collected your part of the gate record yet. '+quest().description;
  const traceNote=()=>c.traceTechnique?'\n\nYou used '+c.traceTechnique+' to make a separate Qi-traced seal impression. Lin kept the original seal intact.':'';
  // Read-only character directions must agree with the active chapter's
  // contact, not send the player back to Chapter I when someone is here.
  const direction=/^(?:where's|where (?:is|can i find|do i find)|how (?:can|do) i (?:find|reach|talk to|speak to)) (?:the )?(examiner lin|lin|wen ruo|wen|records keeper|archivist|courier mei|mei|marshal sui|sui|guard jae|jae)[.!? ]*$/.exec(text);
  if(direction){
    const name=({'examiner lin':'Examiner Lin',lin:'Examiner Lin','wen ruo':'Wen Ruo',wen:'Wen Ruo','records keeper':'Wen Ruo',archivist:'Wen Ruo',
      'courier mei':'Courier Mei',mei:'Courier Mei','marshal sui':'Marshal Sui',sui:'Marshal Sui','guard jae':'Guard Jae',jae:'Guard Jae'})[direction[1]];
    const places=hollowContactLocations(world,state,name);
    if(places.includes(state.location))return speak(name+' is here at **'+state.location+'**. No action taken.');
    // The South Gate route is not open before a record is collected.
    const reachable=places.filter(place=>place!==FORUM||c.record);
    return speak(name+' can be found at '+reachable.map(place=>'**'+place+'**').join(' or ')+
      '. Say “Go to '+reachable[0]+'” when you’re ready. No action taken.');
  }
  const navigation=sectNavigation(world,state,intent,destination=>destination===route.place?route.visit:destination===FORUM?
    (c.ending?'The two folders are gone. Your chosen record is already settled.':'Sui has set two empty folders on the gate bench. One goes to the public board; the other needs two keys. “Which record will they inherit from us?”'):'');
  if(navigation)return navigation;
  if (review) return speak('**Gate record**\n\n'+recordLine()+sealNote()+traceNote()+(c.ending?'\n\nYou chose **'+c.ending.title+'**.':''));
  const contextual=contextualReply(world,state,route,c,intent,turns);
  if(contextual)return contextual;
  // An explicit Qi-assisted examination is an alternative to the normal clue,
  // not another clue, a training drill, or a free duplicate mastery reward.
  const traceQuery=/\b(?:seal|wax)\b/.test(text)&&/\b(?:qi|spirit root|root technique)\b/.test(text)&&
    /^(?:trace|check|inspect|examine|read|verify|ask|what|how|should|can|could|would|do not|don'?t)\b/.test(text);
  if(traceQuery){
    if(c.path!=='inquiry')return speak('Qi tracing is an option in Lin’s private inquiry. Follow your own gate record lead here. No action taken.');
    if(c.record)return speak('You already collected the gate record. '+recordLine()+traceNote()+' No Qi or time spent.');
    const exact=/^(?:trace|check|inspect|examine|read|verify) (?:the |lin's )?(?:second )?seal (?:with|using) (?:my )?(?:qi|spirit root|root technique)[.! ]*$/.test(text);
    const blocker=traceBlock(world,state);
    if(advisory || intent.deferred || intent.incompleteQuote || !exact)
      return speak(traceOffer(world,state)+(blocker?' '+blocker:' Say “'+TRACE+'” on its own when ready.')+' No Qi or time spent.');
    if(blocker)return speak(blocker+' You can check the seal by hand instead. No Qi or time spent.');
    const {trace,skill}=sealTraceSkill(world,state);
    state.stats.qi-=skill.qi;state.stats.energy-=skill.energy;state.stats.xp++;
    state.techniqueMastery??={};
    state.techniqueMastery[skill.name]=Math.min(6,skill.uses+1);
    c.record=route.proof;c.traceTechnique=skill.name;
    if(Object.hasOwn(sealNotes,state.chamberTrialMethod))c.sealMethod=state.chamberTrialMethod;
    state.inventory.push({name:'Qi-traced seal impression',qty:1});
    state.npcKnowledge??={};
    state.npcKnowledge['Examiner Lin']=[...new Set([...(state.npcKnowledge['Examiner Lin']??[]),'qi-traced-seal'])];
    quest().description='Take what you found to the South Gate. Decide whether to post or seal the shared record.';
    return withDialogue(play('**'+skill.name+' — Qi tracing**\n\n'+trace.detail+
      ' “The impression can stand beside the register,” Lin says. “Not instead of it.”'+sealNote()+
      '\n\n'+c.record+' You keep the Qi-traced seal impression. 1 XP gained; '+skill.qi+' Qi and '+skill.energy+' energy spent.'),route,c,'record');
  }
  if (start) return speak(c.ending?'Chapter III is complete.':'You’re already in Chapter III. '+quest().description);
  // A broad topic is only enough to identify which explanation to give.
  // It cannot collect another person's record or inspect an unrelated seal.
  const localAdvice=c.path==='public'
    ? /^(?:ask|talk to|speak to) (?:wen(?: ruo)?|the records keeper)\b.*\b(?:why|how|witnesses|names|record|choice|evidence)\b/.test(text)
    : c.path==='inquiry'
      ? /^(?:ask|talk to|speak to) (?:examiner )?lin\b.*\b(?:seal|wax|register|inquiry|record|evidence|choice)\b/.test(text)
      : /^(?:ask|talk to|speak to) (?:courier )?mei\b.*\b(?:tally|gate|keeper|bowls|record|evidence|choice)\b/.test(text);
  const exact=route.exact.test(text);
  const candidate=route.target.test(text)||localAdvice||Object.values(routes).some(r=>r.exact.test(text)||r.target.test(text));
  if(candidate||exact){
    if(advisory||intent.deferred||intent.incompleteQuote||!exact) {
      if(state.location!==route.place)return speak('Your current gate-record lead is at '+route.place+'. To follow it, say “'+route.command+'” on its own. No evidence discovered.');
      const response=speak((localAdvice?(c.record?route.resultAdvice:route.advice)+' ':'')+
        (c.record?'You already collected your part of the record. Say “Review the gate record” to read it.':
          'To follow your current lead, say “'+route.command+'” on its own. No evidence discovered.'));
      return localAdvice&&!intent.deferred&&!intent.incompleteQuote?withDialogue(response,route,c,'record'):response;
    }
    if(c.record)return state.location===route.place?withDialogue(speak(recordLine()),route,c,'record'):speak(recordLine());
    if (state.location!==route.place) return speak('Go to '+route.place+' to follow that lead.');
    c.record=route.proof;
    if (c.path==='inquiry' && Object.hasOwn(sealNotes,state.chamberTrialMethod)) c.sealMethod=state.chamberTrialMethod;
    state.stats.xp++;
    quest().description='Take what you found to the South Gate. Decide whether to post or seal the shared record.';
    return withDialogue(play(route.result+sealNote()+'\n\n'+route.proof),route,c,'record');
  }
  const asksAboutChoice=/^(?:post|publish|share|seal|protect|lock away)\b.*\b(?:shared record|gate record)\b/.test(text) ||
    /^(?:(?:should|can|could|would) i|what (?:happens if|if) i|ask (?:marshal )?sui (?:whether|if|about))\b.*\b(?:post|publish|share|seal|protect|lock away)\b.*\b(?:shared record|gate record)\b/.test(text);
  const command=text.trim().replace(/[.! ]+$/,'');
  const choice=/^(?:post|publish|share) (?:the )?(?:shared record|gate record)(?: (?:at|on) (?:the )?(?:south gate|public board))?$/.test(command)?'public':
    /^(?:seal|protect|lock away) (?:the )?(?:shared record|gate record)(?: at (?:the )?south gate)?$/.test(command)?'private':null;
  if (asksAboutChoice) {
    if (c.ending) return speak('You already chose **'+c.ending.title+'**. The decision stands.');
    if (advisory || intent.deferred || intent.incompleteQuote || !choice){
      const answer='Posting makes the facts public without names. Sealing preserves named testimony for a hearing. Neither happens until you choose. Send only the choice you want to make.';
      if(/^ask (?:marshal )?sui\b/.test(text)&&c.record&&state.location===FORUM&&!intent.deferred&&!intent.incompleteQuote)
        return withDialogue(speak(suiOpening+' '+answer),route,c,'choice');
      return speak(answer);
    }
    if (!c.record) return speak('Collect your evidence before you decide. '+quest().description);
    if (state.location!==FORUM) return speak('Make that choice at the South Gate.');
    const openly=choice==='public';
    const title=openly?'On the Public Board':'Under Two Keys';
    const consequence=(openly?
      'The copied record goes on the notice board without names. The outer disciples have something to cite. Without named witnesses, the council can still delay a formal ruling.':
      'Each willing witness signs a sealed copy. Lin and a gate keeper take one key each. The case has named testimony, but the disciples outside have to take your word for it.')+
      ' '+route.coda[choice]+
      (c.traceTechnique?(openly?' The Qi-traced seal impression goes beside the public copy so readers can compare the original flaw with the register.':' The Qi-traced seal impression stays with the sealed testimony so both keepers can compare the flaw without handling the original wax again.'):'');
    c.ending={id:choice,title};
    Object.assign(quest(),{status:'completed',description:consequence});
    state.stats.xp+=4;
    for (const [name,delta] of [['Outer Disciples',openly?2:-1],['Inner Council',openly?-1:2]]) {
      const standing=state.factions.find(f=>f.name===name);
      if (standing) standing.standing+=delta;
      else state.factions.push({name,standing:delta});
    }
    return play('**'+title+'**\n\n'+consequence+'\n\nYou gain 4 XP. Chapter III is complete.');
  }
  const asksSui=/^(?:ask|question|talk to|speak to) (?:marshal )?sui\b.*\b(?:gate record|shared record|folders?|choices?|hearing|testimony|board|names|why|how)\b/.test(text);
  if(asksSui){
    if(!c.record)return speak('Collect your part of the gate record before discussing the folders. No action taken.');
    if(state.location!==FORUM)return speak('Marshal Sui is at the South Gate. Go there to discuss the record. No action taken.');
    if(intent.deferred||intent.incompleteQuote)return speak('Ask Sui one question at a time. No decision has been made.');
    return withDialogue(speak(suiExplanation(c,false)),route,c,'choice');
  }
  if(state.location===FORUM&&type==='dialogue'&&/\b(?:sui|record|folder|choices)\b/.test(text))
    return speak(suiExplanation(c,false));
  if (/^(?:look around|what do i see|who is here|who's here)[.!? ]*$/.test(text) &&
      (state.location===route.place || state.location===FORUM)) return speak(state.location===route.place?route.visit+
        (c.path==='inquiry'&&!c.record&&sealTraceSkill(world,state)?' '+traceOffer(world,state):''): 'Sui is at the South Gate beside the two folders.');
}
