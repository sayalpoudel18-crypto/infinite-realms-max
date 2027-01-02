// The Silent Station has an authored rescue mystery. These are answers to
// questions, never actions or new evidence; the player decides the rescue.
// A private line is optional, not a broadcast or a rescue decision.
const speakerReady=(world,s)=>world.id==='p12'&&world.custom&&!s.ending&&
  s.clues.length===4&&s.clues[3]===world.clues.x4.text&&s.location==='l3';
export const auroraSpeakerChoices=(world,s)=>speakerReady(world,s)&&!s.auroraSpeaker
  ? ['Keep the speaker open'] : [];
export function auroraSpeakerEnding(world,s,id) {
  if(world.id!=='p12'||!world.custom||!s.auroraSpeaker)return;
  return id==='a'?'Kai keeps the private line open until the tug arrives. Mara hears him say her name, but no passenger list is broadcast.':
    'Kai keeps the line open while the independent crew takes over. Mara hears that the full report has been sent.';
}

export function reviewAuroraStory(world, state, intent, turns=[]) {
  if (world.id !== 'p12' || !world.custom) return;
  const cmd = intent.text.trim().replace(/[.!? ]+$/, '');
  if (/^(?:keep (?:the )?(?:speaker|line) open|ask kai to keep (?:the )?(?:speaker|line) open)$/.test(cmd)) {
    const say=narration=>({narration,resolved:false});
    if(intent.deferred||intent.incompleteQuote)return say('Send the speaker action on its own. No action taken.');
    if(state.ending)return say('The rescue is already complete. The line is closed. No action taken.');
    if(state.auroraSpeaker)return say('Kai is already keeping the line open. No extra turn spent.');
    if(!speakerReady(world,state))return say('You need to confirm the occupied shuttle at the Airlock Gallery first. No action taken.');
    state.auroraSpeaker={open:true};
    state.conversation={...state.conversation,person:'Kai'};
    return {narration:'Kai holds the speaker close. “I’m still here, Mara.” She taps back once. The private line stays open while you decide how to call the rescue. No names were broadcast and no rescue was ordered.',resolved:true};
  }
  const follow = /^(?:ask (?:him|them) why|why)$/.test(cmd) && turns.at(-1)?.dialogueContext?.story==='aurora-kai';
  const kai = /^(?:ask (?:kai|(?:my |the )?companion) (?:about )?|kai[,:]? )/.exec(cmd);
  const q = follow ? 'why did you stay' : kai ? cmd.slice(kai[0].length) : cmd;
  let topic;
  if (/^(?:what happened(?: here| to (?:the |this )?station)?|what(?:'s| is) happening here|why (?:am i|are we) here|what (?:caused|started) (?:the )?(?:blackout|outage)|why did (?:the )?station go dark)$/.test(q)) topic='case';
  else if (/^(?:is anyone (?:still )?alive|(?:are there|are any) (?:any )?(?:survivors|passengers|people) (?:alive|left|on board|aboard)|who (?:is|are) (?:alive|in danger|behind (?:the )?(?:airlock|hatch))|is (?:your|his|kai's) sister (?:alive|safe|on board|aboard)|is mara (?:alive|safe)|(?:did|have) (?:we|i) (?:save|saved|rescue|rescued) (?:the )?(?:passengers|survivors|mara))$/.test(q)) topic='life';
  else if (/^(?:why (?:did )?(?:he|you) (?:stay|stayed|wait|waited)|why (?:are|were) you (?:here|waiting)|why (?:is|was) kai (?:here|waiting)|why did kai stay|why (?:do|does) (?:you|he|kai) care)$/.test(q)) topic='kai';
  else if (/^(?:who (?:can|should|could) (?:i|we) trust|who (?:is|was) responsible|who (?:cut|erased|deleted) (?:the )?(?:log|logs|power)|(?:can|should) (?:i|we) trust (?:kai|(?:analyst )?pryce|(?:director )?hale))$/.test(q)) topic='trust';
  else if (/^(?:what (?:do|does|did) (?:the )?(?:log|logs|meter|evidence|power readings|knock|knocks|docking report) (?:mean|prove|tell (?:us|me))|what(?:'s| is) (?:wrong with|in) (?:the )?(?:log|logs|meter))$/.test(q)) topic='evidence';
  else if (/^(?:(?:can|could|how (?:can|could|do|should)) (?:i|we) (?:save|rescue|help) (?:the )?(?:passengers|survivors|people|mara|kai's sister)(?: without (?:exposing|sharing|revealing|publishing) (?:their )?(?:names|identities|the passenger list))?|what (?:are|were) (?:my|our|the) rescue options|what(?:'s| is) the difference between (?:the )?(?:station tug|tug) and (?:the )?(?:independent rescue|rescue desk)|what happens if (?:i|we) (?:call (?:the )?(?:station tug|independent rescue)|send (?:the )?report(?: to independent rescue)?))$/.test(q)) topic='rescue';
  if (!topic) return;
  const say=narration=>({narration,resolved:false});
  if(intent.deferred||intent.incompleteQuote)return say('Ask one story question at a time. No action taken.');
  const n=state.clues.length;
  const known=i=>state.clues[i]===world.clues['x'+(i+1)]?.text;
  const modern=(state.quests?.[0]?.description===world.premise||n>0&&known(0))&&state.clues.every((_,i)=>known(i));
  let answer;
  if(!modern){
    answer='Your original save records: '+(n?state.clues.join(' '):state.quests[0].description)+(state.ending?' Your recorded ending is '+state.ending.title+'.':'')+' Your original progress remains unchanged.';
  }else if(state.ending){
    answer=state.ending.title==='Names Kept Safe'?'The tug crew brought the passengers into the clinic under blanket numbers instead of names. Mara is with Kai. Hale still runs the station tonight.':
      state.ending.title==='On the Record'?'The independent rescue crew brought the passengers out. Their names are in the report and Hale lost access to the Command Deck. Mara asked Kai who saw the list.':
      'Your recorded ending is '+state.ending.title+'. The recorded evidence is unchanged.';
  }else if(topic==='kai'){
    answer='The knock is a pattern my sister Mara and I used when we shared a wall. Her shuttle is listed as empty. I stayed because I cannot ignore that sound.'+
      (known(3)?' Mara knocked back when I called her name. We have a choice about how to get her and the others out.':known(2)?' Pryce heard a knock as well. We need to find what Hale left behind.':known(1)?' The paper meter shows a shuttle warming up. Pryce signed it.':known(0)?' Someone cut eleven minutes from the log. The meter is independent of that record.':' I need you to check the log before we assume anything.');
  }else if(topic==='life'){
    answer=known(3)?'Mara responded to Kai through the speaker, and the docking report confirms an occupied shuttle with a damaged air pump. The people are still behind the hatch. They have not been rescued yet.':
      'Kai heard a knock that he recognizes as his sister’s. The docking list says her shuttle was empty. '+(known(2)?'Pryce heard a knock too, but nobody has verified who is behind the hatch.':known(1)?'The meter supports the presence of a warm shuttle, not the identity or condition of any passenger.':known(0)?'The log gap makes the empty-shuttle entry suspect.':'We do not yet know who is alive.')+' Do not assume the passenger list is correct.';
  }else if(topic==='trust'){
    answer=known(3)?'The original docking report establishes that Hale cut power and concealed an occupied shuttle. Pryce’s meter sheet and testimony corroborate it. Kai wants his sister safe; the passengers have left the rescue choice to you.':
      known(2)?'Pryce says Hale was at the last airlock, heard a knock, and ordered the meter strip thrown away. That is testimony; the sealed case can confirm what happened.':
      known(1)?'Pryce signed the independent power meter sheet. Kai recognizes the knock, but neither observation proves who cut the log. Ask Pryce about the airlocks.':
      'Kai is asking you to check the record rather than trust his guess. Director Hale’s position does not prove guilt. '+(known(0)?'The log was altered with a senior code, not necessarily Hale’s.':'Check the log first.');
  }else if(topic==='rescue'){
    answer=known(3)?'You can call the station tug for a private rescue, keeping passenger names off the public record but leaving Hale in charge tonight. Or send the full report to independent rescue; its outside crew takes over, but the report requires the full passenger list. Nobody has been rescued or named just yet.':
      'The knock may be a survivor, but you have not established who is behind the hatch or what rescue routes are available. '+(known(2)?'Find the sealed case left in the gallery.':known(1)?'Ask Pryce what happened at the airlocks.':known(0)?'Check the independent meter.':'Inspect the missing log first.');
  }else if(topic==='evidence'){
    const wantsLog=/\b(?:log|logs)\b/.test(q),wantsMeter=/\b(?:meter|power readings)\b/.test(q),wantsReport=/\bdocking report\b/.test(q),wantsKnock=/\bknocks?\b/.test(q);
    answer=wantsLog?(known(0)?'The eleven-minute gap was cut using a senior code. The last shuttle is listed as empty, but the gap means the record cannot settle whether it was occupied. The independent power meter can corroborate it.':'The visible log jumps eleven minutes. Inspect it to find out why.'):
      wantsMeter?(known(1)?'The independent meter recorded power at the Airlock Gallery while the main screens were dark. A docked shuttle was warming up; Pryce signed that shift’s sheet. It does not identify the passengers.':'You have not checked the paper power meter yet.'):
      wantsReport?(known(3)?'The original report shows Hale cut power to dock an unregistered occupied shuttle, then classified it as empty after its air pump was damaged.':'You have not found the original docking report yet.'):
      wantsKnock?(known(3)?'Mara answered when Kai called her name. That confirms the knock came from his sister.':known(2)?'Both Kai and Pryce heard the knock; its source has not been confirmed.':'Kai recognizes the pattern as his sister’s, but it has not been verified.'):
      n?state.clues[n-1]:'The clock skips eleven minutes. The only visible lead is the gap in the command log.';
  }else{
    answer='The station lights are returning after a blackout. The command log jumps eleven minutes, and Kai heard his sister’s knock from the sealed airlock, despite her shuttle being listed as empty.'+
      (known(0)?' The log was cut using a senior code.':'')+(known(1)?' The independent meter shows a shuttle warming up at the gallery.':'')+
      (known(2)?' Pryce saw Hale there and heard a knock.':'')+(known(3)?' Hale’s original report confirms the concealed occupied shuttle and damaged air pump; Mara responded to Kai.':'');
  }
  if(!state.ending&&modern&&!known(3)&&!['kai','evidence'].includes(topic)){
    const next=world.clues['x'+(n+1)];
    if(next)answer+=' Next: '+(next.at!==state.location?'Go to '+world.locations[next.at].name+' and then ':'')+next.prompt+'.';
  }
  // The explicit personal question is told in Kai's voice. For other named
  // questions present the same established facts without changing memory.
  if(topic==='kai'&&!kai&&modern&&!state.ending)answer='Kai says, “'+answer+'”';
  else if(kai&&modern)answer='Kai says, “'+answer+'”';
  const response=say(answer+' No action taken.');
  if(kai||follow||topic==='kai')response.dialogueContext={story:'aurora-kai',world:world.id,speaker:'Kai',location:state.location};
  return response;
}
