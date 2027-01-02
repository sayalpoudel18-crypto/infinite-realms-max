// Rosethorn's opening establishes a sentence, not the truth of the charge.
// Questions are observations; only the existing clue and ending actions alter the case.
export function reviewRosethornStory(world,state,intent,turns=[]){
  if(world.id!=='p3'||!world.custom)return;
  const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
  // Pera's sister is not a source of testimony. A question about her
  // wishes must not turn into a generic greeting or invent her consent.
  const lastTag=turns.at(-1)?.dialogueContext;
  const sisterFollow=/^(?:ask (?:her|them) (?:what she wants|if (?:she|petra) (?:is alive|agrees))|what does (?:she|petra) want|what does that mean)$/.test(cmd)
    &&lastTag?.story==='rosethorn-sister'&&lastTag.location===state.location;
  const sisterAsk=/^(?:ask (?:pera|my companion|the maid) about (?:her|your|the) sister|ask (?:pera|my companion|the maid) (?:what (?:her|your) sister wants|if (?:her|your) sister is alive|if petra is alive|about petra|where (?:her|your) sister is)|(?:what does (?:her sister|your sister|petra) want|is (?:petra|her sister|your sister) (?:alive|safe)|where is (?:petra|her sister|your sister)|what happened to (?:petra|her sister|your sister)|why (?:couldn't|could not) petra write|what does pera know about petra))$/.test(cmd);
  if(sisterAsk||sisterFollow){
    const say=narration=>({narration,resolved:false});
    if(intent.deferred||intent.incompleteQuote)return say('Ask one question at a time. No action taken.');
    if(/^ask pera\b/.test(cmd)&&state.location==='l2'&&!state.ending)
      return say('There are two Peras here: your maid and Guildmaster Pera. Say “Ask my companion about her sister” to speak to your maid. No action taken.');
    const n=state.clues.length, ending=state.ending;
    const modern=(state.quests?.[0]?.description===world.premise||n>0&&state.clues[0]===world.clues.x1.text)
      &&state.clues.every((c,i)=>c===world.clues['x'+(i+1)]?.text);
    if(!modern)return say('Your original save does not establish Petra’s wishes. '+(state.quests?.[0]?.description||'Review the evidence in your journal.')+' No action taken.');
    const known=turns.some(t=>t.dialogueContext?.story==='rosethorn-sister')||n>=3;
    if(!known&&/\bpetra\b/.test(cmd))
      return say('You have not established who Petra is. Ask your companion about her sister first. No action taken.');
    let answer;
    if(ending&&ending.title===world.finale.options.find(o=>o.id===ending.id)?.title)
      answer=ending.id==='a'?'Pera reached Petra before anyone could ask her for a statement. Her wishes are hers to tell.':'Pera, Petra and you left with the spare cloak. Petra was not asked to testify.';
    else if(ending)answer='Your original ending is recorded as '+ending.title+'. '+(state.quests?.[0]?.description||'');
    else if(/\b(?:couldn't|could not) petra write\b/.test(cmd))
      answer='Pera knows Petra drew a flower instead of signing. She has not said why Petra could not write.';
    else if(sisterFollow||/\b(?:wants?|want)\b/.test(cmd))
      answer='Pera says, “I want to find my sister. I don’t know what she wants me to tell the court. I won’t speak for her.” '+(n>=4?'The gate binds the captives; you can choose a public or quiet release.':'You have not yet established that Petra is at the gate.');
    else if(n>=4)answer='Pera says, “The names in the stone bind the captives. That gives us a way to free them. We have not spoken to Petra yet.”';
    else answer='Pera says, “My sister is Petra. She drew a flower instead of signing. The court accepted a signature for her anyway. I don’t know where she is now.”';
    const reply=say(answer+' No action taken.');
    if(!ending)reply.dialogueContext={story:'rosethorn-sister',location:state.location,speaker:'Pera'};
    return reply;
  }
  const named=/^(?:ask (?:pera|(?:my |the )?companion) (?:about )?|pera[,:]? )/.exec(cmd);
  const last=turns.at(-1)?.dialogueContext;
  const follow=/^(?:ask (?:her|them) why|why|what (?:does|did) (?:that|it) mean)$/.test(cmd)
    &&last?.story==='rosethorn-motive'&&last.location===state.location;
  const q=follow?'why are you helping me':named?cmd.slice(named[0].length):cmd;
  let topic;
  if(/^(?:why (?:am i|was i) (?:the |a )?villain(?:ess)?|what (?:did i do|am i accused of|have i done)|why (?:am i|was i) (?:accused|sentenced|condemned))$/.test(q))topic='charge';
  else if(/^(?:am i going to die|will i die|(?:am i|are we) (?:going to be )?(?:executed|killed)|what (?:happens|will happen) (?:at dusk|to me at the gate)|(?:(?:can|could|should|how (?:can|do|could)) (?:i|we) )?(?:leave|escape(?: from)?) (?:the )?(?:duchy|summoning hall|circle|rosethorn))$/.test(q))topic='escape';
  else if((q!=='who are you'||named)&&/^(?:who is pera|who are you|why (?:are you|is (?:she|pera)|(?:she|pera) is) helping (?:me|us)|why (?:do you|does pera) care|why did pera help (?:me|us))$/.test(q))topic='motive';
  else if(/^(?:what (?:does|did) (?:the |my |that )?(?:signature|serial number|decree|orders?) (?:mean|prove)|(?:did|have) i (?:sign|signed) (?:the |my |that )?(?:decree|order)|why is my signature (?:on (?:it|the decree)|there))$/.test(q))topic='signature';
  else if(/^(?:(?:can|could|should|how (?:can|do|could)) (?:i|we) (?:save|free|rescue) (?:everyone|(?:all )?(?:the )?(?:captives|heroes|families))|what happens if (?:i|we) (?:read (?:the )?(?:decree|names)(?: at the gate| aloud)?|cut (?:the )?names from the seal|free the captives quietly))$/.test(q))topic='choice';
  if(!topic)return;
  const say=narration=>({narration,resolved:false});
  if(intent.deferred||intent.incompleteQuote)return say('Ask one question or give one action at a time. No action taken.');
  const n=state.clues.length, ending=state.ending?.id;
  let answer;
  const next=n<4?world.clues['x'+(n+1)]:null;
  const lead=next?' Next: '+(next.at!==state.location?'Go to '+world.locations[next.at].name+'; ':'')+next.prompt+'.':'';
  // Completed older saves may have different titles and ending prose. Report their actual record.
  const result=ending&&state.ending.title!==world.finale.options.find(o=>o.id===ending)?.title
    ? (state.quests?.[0]?.description||'The recorded ending is '+state.ending.title)+'.' : ending==='a'?'The guild broke the false seal and your sentence was struck out in public. The families heard the names. Pera reached her sister.':
    ending==='b'?'The captives were freed quietly. The carved names were destroyed, so your sentence remained on the books. You left with Pera and her sister.':'';
  if(topic==='motive'&&state.location==='l2'&&!follow&&(/^ask pera\b/.test(cmd)||q==='who is pera'))
    return say('Pera is your travelling maid; Guildmaster Pera keeps the orders in the Guild Hall. Ask my companion or ask Guildmaster Pera by title to tell them apart. No action taken.');
  if(topic==='charge'){
    answer='Elara is named the villain of Rosethorn in the decree. '+(result||(
      n>=4?'The orders and the gate establish that Daar used copied names to bind earlier heroes. You have evidence to contest the sentence, not a verdict yet.':
      n===3?'The original order shows Daar approved the summons before anyone agreed. Check the gate to learn what the signatures bind.':
      n>=1?'The circle copied signatures without consent. The accusation is not proof of your guilt.':
      'You woke under that accusation. You have not established what happened before you arrived, or whether the signature is genuine.'));
    if(!ending)answer+=lead;
  }else if(topic==='escape'){
    if(result)answer=result;
    else if(n===0)answer='The decree sentences you to the gate at dusk, but it does not establish that you will die. The chalk prevents you crossing until you inspect the circle. Dusk is a story threat, not a hidden turn deadline. '+lead.trim();
    else if(n<4)answer='You rubbed out the rune that kept you inside the circle. You can travel through the known locations, but no route out of the duchy is established yet. '+lead.trim();
    else answer='You can resolve the gate by reading the decree in public or cutting the names to free the captives quietly. The second route leaves your official sentence in place. Neither has happened yet.';
  }else if(topic==='motive'){
    answer=follow?'Pera folds the decree. “Petra used to draw a flower instead of writing her name. Nobody asked her whether she wanted to go. When I saw your signature, I could not pretend it was a choice.”':
      'Pera says, “I am your maid. My sister Petra was taken under a decree like yours. She could not write, yet the court accepted her signature. I want to find her and stop another person being taken.”';
    if(ending)answer+=' '+result;
    else if(next)answer+=lead;
  }else if(topic==='signature'){
    answer=result|| (n>=4?'The original order and carved names together prove the gate binds people through copied signatures. Ordinary ink alone cannot free them.':
      n===3?'Daar signed the original order before the heroes agreed. The gate may explain why the names mattered.':
      n===2?'The orders share the same serial stamp; one lists the wrong writing hand for Pera’s sister. You still need the original order.':
      n===1?'The circle copied your signature without consent. Its serial number points to the original order at the Guild Hall.':
      'Your name is on the decree, but you have not established whether you signed it. Inspect the summoning circle before drawing a conclusion.');
    if(!ending)answer+=lead;
  }else{
    answer=result|| (n<4?'You cannot know how to free everyone yet. Gather the evidence first.'+lead:
      'Both plans free the captives. Reading the decree at the gate clears your name in public, but exposes every captive’s name. Cutting the names from the seal frees them quietly and protects their privacy, but your sentence remains on record. Neither choice has been made.');
  }
  const reply=say(answer+' No action taken.');
  if(topic==='motive')reply.dialogueContext={story:'rosethorn-motive',location:state.location,speaker:'Pera'};
  return reply;
}
