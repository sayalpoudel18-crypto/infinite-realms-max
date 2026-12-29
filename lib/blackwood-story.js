// Blackwood's door, voice and companion are part of its actual story. These
// explanations reveal nothing beyond the current evidence; only a deliberate
// call-and-response action consumes a turn, once per playthrough.
export function reviewBlackwoodStory(world,state,intent,turns=[],move){
  if(world.id!=='p14'||!world.custom)return;
  const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
  const last=turns.at(-1)?.dialogueContext;
  const follow=/^(?:ask (?:him|her|them) why|why|what (?:does|did) (?:that|it) mean)$/.test(cmd)&&last?.story==='blackwood-motive'&&last.location===state.location;
  const named=/^(?:ask (?:wynn|(?:my |the )?companion) (?:about )?|wynn[,:]? )/.exec(cmd);
  const q=follow?'why are you scared':named?cmd.slice(named[0].length):cmd;
  const whistle=/^(?:(?:try to )?whistle (?:back|the (?:missing )?note|the tune)|finish the tune|answer (?:the )?whistle)$/.test(q);
  const questionWhistle=/^(?:(?:can|could|should) (?:i|we) (?:whistle back|finish the tune|answer (?:the )?whistle)|what happens if (?:i|we) (?:whistle back|finish the tune|answer (?:the )?whistle))$/.test(q);
  let topic;
  if(whistle||questionWhistle)topic='whistle';
  else if(/^(?:did (?:i|we) whistle back|what happened when (?:i|we) whistled back|did (?:i|we) answer the whistle)$/.test(q))topic='echo';
  else if(/^(?:why (?:am i|are we) here|why did (?:i|we|you) come(?: here| to (?:the )?house)?|who is wynn|why (?:are you|is wynn|are they|they are|wynn is) (?:afraid|scared)|what (?:are you|is wynn|are they) afraid of)$/.test(q))topic='motive';
  else if(/^(?:what (?:is|was|lives) (?:in|inside|under|beneath) (?:the )?(?:house|manor|cellar)|what (?:is|was) (?:the )?(?:thing|creature|entity|monster|voice)|can (?:the )?(?:house|thing|monster|entity|voice) hurt (?:me|us)|is (?:the )?(?:house|thing|voice|entity) dangerous)$/.test(q))topic='danger';
  else if(/^(?:(?:(?:can|could|should|how (?:can|do|could)) (?:i|we) )?(?:leave|escape(?: from)?|get out of|go out of) (?:the )?(?:house|manor|blackwood manor)|(?:(?:can|could|should|how (?:can|do|could)) (?:i|we) )?(?:go|get|walk) outside|(?:(?:try (?:to )?|(?:can|could|should) (?:i|we) ))?(?:open|opening|unlock|unlocking|try) (?:the )?(?:front|entrance) (?:door|latch)|why (?:is|was) (?:the )?(?:front |entrance )?(?:door|latch) (?:locked|stuck|closed))$/.test(q))topic='exit';
  else if(/^(?:what (?:does|do|did) (?:the )?(?:scratches|chains|journal|bargain) (?:mean|prove)|what (?:are|were) (?:my|our|the) (?:options|choices)|what happens if (?:i|we) (?:burn (?:the )?journal(?: and seal the cellar)?|confront (?:father )?aldous(?: at the cellar door)?))$/.test(q))topic='clue';
  if(!topic)return;
  const say=narration=>({narration,resolved:false});
  if(intent.deferred||intent.incompleteQuote||intent.plan)return say('Ask one question or give one action at a time. No action taken.');
  if(state.ending&&!/outside|front door/i.test(state.quests?.[0]?.description??'')&&['motive','exit','danger','clue'].includes(topic))return say('Your original ending records: '+state.quests[0].description+' The chapter is complete. No action taken.');
  const n=state.clues.length,known=i=>state.clues[i]===world.clues['x'+(i+1)]?.text;
  const next=n<4?world.clues['x'+(n+1)]:null;
  let answer;
  if(topic==='echo'){
    answer=state.blackwoodEcho?'You whistled back once. The house repeated your own note from above, and you lost 2 energy. It did not reveal a new clue.':'You have not whistled back in this playthrough.';
  }else if(topic==='whistle'){
    if(state.ending)return say('You are outside now; the chapter is complete. No action taken.');
    if(questionWhistle||named||intent.text.includes('?')||['question','advice','help','plan','meta'].includes(intent.type))
      return say(state.blackwoodEcho?'You already tested the echo. Nothing else is established.':'Wynn asks you not to answer. Whistling back is optional; the house may imitate you. It takes one turn and 2 energy, and gives no clue. No action taken.');
    if(state.blackwoodEcho)return say('Wynn remembers your first answer. The house copied your note; another whistle will not establish anything new. No time or energy spent.');
    if(state.stats.energy<2||state.stats.hp<=0)return say('You are too exhausted to try that. No time or energy spent.');
    state.blackwoodEcho=true;state.stats.energy-=2;
    return move('You whistle the missing third note. The same note comes back from the ceiling in your own pitch, although your lips are closed. Wynn grips the lantern. “It can learn from us.” You steady your breathing. **−2 energy.** No new evidence recorded.');
  }else if(topic==='motive'){
    answer=follow?'I finished that tune for him as a child. That’s why the missing note frightened me. It sounded like a memory, but it could be a trick.':'I’m Wynn, your companion. I heard a tune near the manor and asked you to come with me. My dad used to miss the third note. He died years ago. I wanted to know who was playing it, but I don’t want to follow a voice I can’t see.';
    if(state.ending)answer+=' We made it outside.';
    else if(next)answer+=' Let’s '+next.prompt[0].toLowerCase()+next.prompt.slice(1)+'.';
    answer='Wynn says, “'+answer+'”';
  }else if(topic==='exit'){
    if(state.ending)answer=state.ending.id==='a'?'You and Wynn left through the front door. The cellar is sealed and the journal was burned.':'You and Wynn took the journal outside. The house began the tune again behind you. The immediate escape succeeded; the house is not established to be quiet.';
    else if(n>=4)answer='The front latch is still closed. The journal shows two deliberate ways out: burn it and seal the cellar, losing the physical proof; or confront '+world.npcs.vil.name+' at the cellar door with the journal, keeping the proof but risking a direct encounter. No ending chosen.';
    else answer=(state.location==='l1'?'The front latch rises and drops again. It will not open.':'You are not in the Entrance Hall. The front latch was locked when you entered.')+' There is no outside travel route yet. '+(next?'Follow the next lead: '+next.prompt+'.':'');
  }else if(topic==='danger'){
    answer=state.ending?(state.ending.id==='a'?'The scratching stopped when the cellar was sealed. You and Wynn escaped; the original journal was burned.':'The dark answered in the caretaker’s voice and the latch lifted. You and Wynn escaped with proof, but the house began the tune again.'):
      n>=4?'The journal records a bargain with the thing below the manor and a way to end it. You have not yet tried either ritual.':
      n===3?'The witness says '+world.npcs.vil.name+' has been feeding what lives in the house. You still do not know what the bargain requires.':
      n===2?'The warm chains establish that something was recently kept in the cellar and that somebody was tending it. Its identity is unknown.':
      n===1?'The scratches were made from the inside, not the outside. You do not yet know what made them.':
      'You heard the familiar whistle, and the latch moved by itself. You do not know what is in the house or whether the sound is a person.';
    if(!state.ending)answer+=' There is no turn deadline. Asking questions does not spend health or energy.';
  }else{
    if(/\bjournal|bargain\b/.test(q)&&n<4)answer='You have not found a journal or established the bargain yet.';
    else if(/\bchains\b/.test(q)&&n<2)answer='You have not examined the chains yet.';
    else if(/\bscratches\b/.test(q)&&n<1)answer='The scratches are visible, but you have not inspected them yet.';
    else if(state.ending)answer=state.ending.id==='a'?'The physical journal was burned to seal the cellar. The story is complete.':'You escaped with the intact journal as proof. The house began the tune again. The story is complete.';
    else if(/\bscratches\b/.test(q)&&n>=1)answer='The scratches are on the inside. Something wanted to get out, not in.';
    else if(/\bchains\b/.test(q)&&n>=2)answer='The chains were still warm, so the cell was used recently. Ask the witness who was coming down.';
    else if(n>=4)answer='Burning the original journal seals the cellar and destroys the physical proof. Confronting the caretaker at the door keeps the journal but requires you to speak the name. Both are your choice; nothing has been decided.';
    else if(n===2&&known(1))answer='The chains were still warm, so the cell was used recently. Ask the witness who was coming down.';
    else if(n>=1&&known(0))answer='The scratches are on the inside. Something wanted to get out, not in.';
    else answer=next?'There is not enough evidence yet. Next: '+next.prompt+'.':'The mystery is not resolved.';
  }
  const reply=say(answer+' No action taken.');
  if(topic==='motive')reply.dialogueContext={story:'blackwood-motive',world:world.id,location:state.location,speaker:'Wynn'};
  return reply;
}
