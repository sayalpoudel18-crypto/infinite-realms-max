const TITLE='The Names We Keep';
const FORUM='South Gate';
const START='Continue to Chapter III';
const PUBLIC='Post the shared record';
const PRIVATE='Seal the shared record';
const routes={
  public:{
    place:'Lantern Steps', npc:'Wen Ruo', command:'Ask Wen for the missing names',
    target:/^(?:ask|talk to|speak to)\b.*\bwen\b.*\b(?:names|witnesses|record)\b/,
    opening:'An open hearing sounded fair last night. By dawn someone has painted twelve blank squares on the steps. Wen is there with three people who want to be heard but won’t give their names to the council.',
    visit:'Wen has left three seats beside the lantern, all facing away from the watching crowd. “They’ll talk to us. The crowd is another matter.”',
    result:'Wen passes around a sheet with three blank lines. A basket maker fills one with her trade, not her name. Two others do the same. Taken together, their accounts place all twelve people inside the gate before it was locked.',
    proof:'Three accounts independently place all twelve people inside the gate before it was locked.',
  },
  inquiry:{
    place:'Seal Room', npc:'Examiner Lin', command:'Check Lin’s second seal',
    target:/^(?:check|inspect|examine|compare|verify)\b.*\b(?:seal|wax|stamp)\b/,
    opening:'Lin’s private inquiry protected Mei, but the council now says the case was never opened. Lin asks you to meet him in the Seal Room before the second key is called back.',
    visit:'Lin has turned the two keys so their teeth face inward. “They can ask for the keys,” he says. “They can’t ask the wax to forget.”',
    result:'The first wax seal is clean. The second has a gap where a grain of sand sat when Wen sealed the case. Its register carries the same flaw: the inquiry did happen, with both keepers present.',
    proof:'The second seal matches the register, proving both keepers attended the inquiry.',
  },
  bargain:{
    place:'Wayside Shelter', npc:'Courier Mei', command:'Ask Mei for the gate tally',
    target:/^(?:ask|talk to|speak to)\b.*\bmei\b.*\b(?:tally|count|list|gate)\b/,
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
const speak=narration=>({narration,resolved:false});
const play=narration=>({narration,resolved:true});
const routeFor=state=>{
  const id=state.chapterThree?.path ?? state.chapterTwo?.ending?.id;
  return Object.hasOwn(routes,id)?routes[id]:null;
};
export function chapterThreeContact(state) {
  const r=routeFor(state);
  return state.chapterThree && (state.location===r?.place?r.npc:state.location===FORUM?'Marshal Sui':null);
}
export function chapterThreeSuggestions(state) {
  const r=routeFor(state), c=state.chapterThree;
  if (!r) return null;
  if (!c) return [START,'Recap the story','Cultivate','Rest'];
  if (c.ending) return ['Review the gate record','Recap the story','Go to the Testing Plaza','Cultivate','Rest'];
  if (!c.record) return [state.location===r.place?r.command:'Go to '+r.place,'Look around','Review the gate record','Rest'];
  if (state.location!==FORUM) return ['Go to the South Gate','Review the gate record','Rest'];
  return [PUBLIC,PRIVATE,'Ask Sui about the gate record','Review the gate record'];
}

export function resolveChapterThree(world,state,intent) {
  const route=routeFor(state);
  if (!route) return;
  const {text,type,action}=intent;
  const advisory=['question','stats','help','advice','meta','plan'].includes(type) ||
    /\?|\b(?:if|would|could|maybe|don't|do not|never|instead of|unless|(?:after|once|when|before|as soon as) (?:i|we|you|resting))\b/.test(text);
  const start=/^(?:(?:continue|start|begin|play|open) (?:to )?(?:the )?(?:chapter (?:iii|3|three)|names we keep))[.! ]*$/.test(text);
  const review=/\b(?:review (?:the )?gate record|what (?:is|was) (?:the )?gate record|what did we learn here)\b/.test(text);
  let c=state.chapterThree;
  if (!c) {
    if (!start) return;
    if (advisory) return speak('Chapter III follows your last choice. Say “Continue to Chapter III” when you’re ready.');
    c=state.chapterThree={path:state.chapterTwo.ending.id,record:null,ending:null};
    state.location=route.place;
    state.quests.push({title:TITLE,status:'active',description:'At '+route.place+', '+route.command[0].toLowerCase()+route.command.slice(1)+'.'});
    return play('**Chapter III: '+TITLE+'**\n\n'+route.opening+'\n\n'+route.visit);
  }
  const quest=()=>state.quests.find(q=>q.title===TITLE);
  const sealNote=()=>c.path==='inquiry' && Object.hasOwn(sealNotes,c.sealMethod) ? '\n\n'+sealNotes[c.sealMethod] : '';
  const recordLine=()=>c.record || 'You haven’t collected your part of the gate record yet. '+quest().description;
  if (review) return speak('**Gate record**\n\n'+recordLine()+sealNote()+(c.ending?'\n\nYou chose **'+c.ending.title+'**.':''));
  if (start) return speak(c.ending?'Chapter III is complete.':'You’re already in Chapter III. '+quest().description);
  const target=route.target.test(text);
  const locationWords=[
    [route.place, new RegExp('\\b'+route.place.toLowerCase()+'\\b')],
    [FORUM,/\bsouth gate\b/],
    [world.setting,/\b(?:testing plaza|plaza)\b/]];
  const destination=locationWords.find(([,pattern])=>pattern.test(text))?.[0];
  if (destination && action==='travel' && !advisory) {
    if (destination===state.location) return speak('You’re already at **'+destination+'**.');
    if (destination===FORUM && !c.record) return speak('Bring your evidence to the South Gate first. '+quest().description);
    state.location=destination;
    return play(destination===route.place?route.visit:destination===FORUM?
      'Sui has set two empty folders on the gate bench. One goes to the public board; the other needs two keys. “Which record will they inherit from us?”':
      'Lin has left the practice lamps lit. The Testing Plaza is quiet.');
  }
  if (target) {
    if (c.record) return speak(recordLine());
    if (advisory) return speak('That’s your lead at '+route.place+'. To follow it, say “'+route.command+'”.');
    if (state.location!==route.place) return speak('Go to '+route.place+' to follow that lead.');
    c.record=route.proof;
    if (c.path==='inquiry' && Object.hasOwn(sealNotes,state.chamberTrialMethod)) c.sealMethod=state.chamberTrialMethod;
    state.stats.xp++;
    quest().description='Take what you found to the South Gate. Decide whether to post or seal the shared record.';
    return play(route.result+sealNote()+'\n\n'+route.proof);
  }
  const asksAboutChoice=/^(?:post|publish|share|seal|protect|lock away)\b.*\b(?:shared record|gate record)\b/.test(text);
  const command=text.trim().replace(/[.! ]+$/,'');
  const choice=/^(?:post|publish|share) (?:the )?(?:shared record|gate record)(?: (?:at|on) (?:the )?(?:south gate|public board))?$/.test(command)?'public':
    /^(?:seal|protect|lock away) (?:the )?(?:shared record|gate record)(?: at (?:the )?south gate)?$/.test(command)?'private':null;
  if (asksAboutChoice) {
    if (c.ending) return speak('You already chose **'+c.ending.title+'**. The decision stands.');
    if (advisory || intent.deferred || !choice)
      return speak('Posting makes the facts public without names. Sealing preserves named testimony for a hearing. Neither happens until you choose. Send only the choice you want to make.');
    if (!c.record) return speak('Collect your evidence before you decide. '+quest().description);
    if (state.location!==FORUM) return speak('Make that choice at the South Gate.');
    const openly=choice==='public';
    const title=openly?'On the Public Board':'Under Two Keys';
    const consequence=openly?
      'The copied record goes on the notice board without names. The outer disciples have something to cite. Without named witnesses, the council can still delay a formal ruling.':
      'Each willing witness signs a sealed copy. Lin and a gate keeper take one key each. The case has named testimony, but the disciples outside have to take your word for it.';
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
  if (state.location===FORUM && type==='dialogue' && /\b(?:sui|record|folder|choices)\b/.test(text))
    return speak('Sui taps the empty folders. “Post the account without names, or seal testimony so it can be used at a hearing. I can’t promise you both.”');
  if (/^(?:look around|what do i see|who is here|who's here)[.!? ]*$/.test(text) &&
      (state.location===route.place || state.location===FORUM)) return speak(state.location===route.place?route.visit: 'Sui is at the South Gate beside the two folders.');
}
