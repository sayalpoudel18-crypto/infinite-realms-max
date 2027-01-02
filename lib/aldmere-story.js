// Quill can speak a name at the gate without opening it or choosing a crossing.
const gateReady=(w,s)=>w.id==='p4'&&w.custom&&!s.ending&&s.location==='l3'&&
  s.clues.length===4&&s.clues.every((c,i)=>c===w.clues['x'+(i+1)]?.text);
export const aldmereChoices=(w,s)=>gateReady(w,s)&&!s.aldmereNameRead?['Ask Quill to read Eli’s name']:[];
export function aldmereNameEnding(w,s,id){
  if(w.id!=='p4'||!w.custom||!s.aldmereNameRead)return;
  return id==='a'?'Before you leave, Quill reads Eli’s name to the people beside the gate. You cannot tell whether Eli heard.':
    'Quill had read Eli’s name at the gate before the seal broke. When Eli steps out, he answers in the same voice Quill remembers.';
}
// The Hero Who Doubts: clarify the established story, never execute a choice.
// Keep the existing four-clue path and saved ending IDs intact.
export function reviewAldmereStory(world,state,intent,turns=[]){
  if(world.id!=='p4'||!world.custom)return;
  const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
  if (/^(?:ask quill to read eli['’]s name|have quill read eli['’]s name|read eli['’]s name with quill)$/.test(cmd)) {
    const say=narration=>({narration,resolved:false});
    if(intent.deferred||intent.incompleteQuote||intent.text.includes('?')||['question','advice','plan'].includes(intent.type))
      return say('Ask Quill to read the name only when you are ready. It does not open the gate. No action taken.');
    if(state.ending)return say('The gate has already closed. No action taken.');
    if(state.aldmereNameRead)return say('Quill has already read Eli’s name. No extra time spent.');
    if(!gateReady(world,state))return say('First examine the sealed gate in person. No action taken.');
    state.aldmereNameRead=true;
    return {narration:'Quill puts a finger beneath Eli’s name. “I wrote that you went home. I should have asked.” He reads it aloud to the people at the gate. No one turns a key. You still choose what happens next.',resolved:true};
  }
  const named=/^(?:ask (?:quill|(?:my |the )?companion) (?:about )?|quill[,:]? )/.exec(cmd);
  const tag=turns.at(-1)?.dialogueContext;
  const follow=/^(?:ask (?:him|them) why|why|what (?:does|did) (?:that|it) mean)$/.test(cmd)
    &&tag?.story==='aldmere-motive'&&tag.location===state.location;
  const q=follow?'why are you helping me':named?cmd.slice(named[0].length):cmd;
  // Comparing the keys is a question, not permission to open the gate.
  // Only describe what this particular save has actually established.
  if (/^(?:compare (?:the |my |both )?keys|what(?:'s| is) the difference between (?:the |my |both )?keys|which key (?:should|can|do) i use|can i use (?:either|both) keys)$/.test(q)) {
    if(intent.deferred||intent.incompleteQuote)return {narration:'Ask one question at a time. No action taken.',resolved:false};
    const n=state.clues.length, ending=state.ending;
    const modern=(n>0||state.quests?.[0]?.description===world.premise)&&state.clues.every((c,i)=>c===world.clues['x'+(i+1)]?.text);
    let answer;
    if(!modern)answer='Your original save does not establish a comparison of the keys. '+(state.quests?.[0]?.description||'');
    else if(ending)answer='This chapter is complete. Your recorded ending is '+ending.title+'. The keys cannot be used to choose a different ending in this save.';
    else if(n>=4)answer='Your front-door key opens the seam home for you alone. Quill’s worn key lights the names in the stone; breaking the seal frees the heroes but closes the road home. No ending has been chosen yet. Choose only when you are ready.';
    else if(n>=1)answer='Your front-door key came from home. Quill’s worn key shares the mark on the summoning runes. You have not proved what either key can open yet.';
    else answer='You have your own front-door key and Quill’s worn key from the earlier hero. They are different keys. You have not examined the runes yet, so you do not know what either can open.';
    return {narration:answer+' No action taken.',resolved:false};
  }
  let topic;
  if(/^(?:why (?:was i|am i) (?:summoned|brought here|here)|why did (?:they|the guild|daar) summon me|what (?:is|was) (?:the |my )?summoning (?:for|about)|what happened to me)$/.test(q))topic='summon';
  else if(/^(?:what happened to (?:the )?(?:(?:other|earlier|missing|previous|last|summoned) )?hero(?:es)?|(?:is|was) (?:eli|the (?:other|last|previous) hero) (?:alive|dead|safe|home|missing|free)|(?:are|were) (?:the )?(?:missing |other |earlier |previous )?heroes (?:alive|dead|safe|home|free)|(?:did|have) (?:the )?(?:missing |other |earlier )?heroes (?:go|gone|return|returned) (?:back )?home)$/.test(q))topic='heroes';
  else if(/^(?:what (?:is|was) (?:this|that|the|my|quill's|the old|the worn) key (?:for|used for)|what (?:does|did) (?:this|that|the|my|quill's|the old|the worn) key (?:mean|do|open|prove)|why (?:is|was) (?:the |my |quill's )?key (?:warm|glowing|marked))$/.test(q))topic='key';
  else if(/^(?:(?:can|could|may|will|did|how (?:can|do|could)) (?:i|we) (?:still |ever |already )?(?:go|return|get|travel|make it) (?:back )?(?:home|to (?:my|our|the) (?:original |old )?world|to earth)(?: now| safely)?|(?:am i|are we) (?:back )?home|(?:can|could|may) (?:i|we) leave (?:this world|aldmere)|what happens if (?:i|we) (?:go home|use (?:my |the )?key(?: to go home)?|take the road home))$/.test(q))topic='home';
  else if((q!=='who are you'||named)&&/^(?:who is quill|who are you|why (?:are you|is (?:he|quill)|(?:he|quill) is) helping (?:me|us)|why (?:do you|does quill) care|why did quill help (?:me|us))$/.test(q))topic='motive';
  else if(/^(?:(?:do|must|should|can|could) (?:i|we) (?:have to |need to )?(?:obey|join|serve|follow) (?:the )?guild|(?:can|could) (?:i|we) refuse (?:the )?(?:guild|summons|summoning)|(?:am i|are we) (?:a )?guild member(?:s)?)$/.test(q))topic='guild';
  else if(/^(?:(?:can|could|should|how (?:can|do|could)) (?:i|we) (?:save|free|rescue) (?:everyone|(?:all )?(?:the )?(?:captives|heroes|missing heroes))|what happens if (?:i|we) (?:break the seal(?: to free the heroes)?|free the heroes)|(?:can|could) (?:i|we) (?:save|free|rescue) (?:everyone|(?:the )?heroes) and (?:go|return) home)$/.test(q))topic='choice';
  if(!topic)return;
  const say=narration=>({narration,resolved:false});
  if(intent.deferred||intent.incompleteQuote)return say('Ask one question or give one action at a time. No action taken.');
  const n=state.clues.length, ending=state.ending?.id;
  const next=n<4?world.clues['x'+(n+1)]:null;
  const lead=next?' Next: '+(next.at!==state.location?'Go to '+world.locations[next.at].name+'; ':'')+next.prompt+'.':'';
  const result=ending&&state.ending.title!==world.finale.options.find(o=>o.id===ending)?.title
    ?state.quests?.[0]?.description||'Recorded ending: '+state.ending.title+'.'
    :ending==='a'?'You crossed home alone. You heard Quill reading Eli’s name before the seam closed. You did not see anyone else cross; their later fate is unknown.'
    :ending==='b'?'The missing heroes walked out into Aldmere, including Eli. The road home closed when you broke the seal. You remained in Aldmere.':'';
  const alternatives='There is enough strength for one crossing home. Use your key and you return alone, while the other heroes remain bound. Break the seal and they walk free in Aldmere, but the road home closes for everyone. Neither decision has been made.';
  let answer;
  if(topic==='summon'){
    answer=result||(n>=4?'The original summons and the gate prove that Daar bound summoned heroes to supply the gate’s strength. The promised homecoming was false.':
      n===3?'Pera confirmed that Daar signed the summons and false homecoming notices. Check the gate to find out what became of the heroes.':
      n===2?'The notices claim people went home, but the witness line is blank. That does not establish why they were summoned.':
      n===1?'The runes pull people into Aldmere and keep them from leaving. You have not established the reason for the summons yet.':
      'You were pulled from your own world into Aldmere. The woman called you a hero, but you did not agree to be summoned. You do not yet know who arranged it or why.');
    if(!ending)answer+=lead;
  }else if(topic==='heroes'){
    answer=result||(n>=4?'The missing heroes are alive and held in the gate. Their strength is being used against their will.':
      n===3?'Pera saw the last hero taken to the Sealed Gate, not sent home. You have not established whether the missing heroes survived.':
      n===2?'The old notices claim the heroes returned home, but the witness lines are blank. No return has been verified.':
      n===1?'The circle bears the same mark as the last hero’s worn key. A name was scraped away, and the original notices may identify it.':
      'The earlier hero left behind a key. Quill doubts that he really went home. No evidence of his fate has been established yet.');
    if(!ending)answer+=lead;
  }else if(topic==='key'){
    answer=result||(n>=4?'Your own front-door key lights the seam to your home. Quill’s worn key lights the names in the stone. They are not interchangeable. '+alternatives:
      n===3?'Quill’s worn key warmed when Pera confirmed the heroes were taken to the gate. That connects the key to the summons, but cannot yet open a passage.':
      n>=1?'Your key came from your home. The mark on Quill’s worn key also appears in the summoning circle. It is a lead, not proof the previous hero made it home.':
      'You hold two different keys: your own front-door key from home and the worn key Quill gave you from the earlier hero. You do not yet know what the summoning runes do with them.');
    if(!ending&&next)answer+=lead;
  }else if(topic==='home'||topic==='choice'){
    answer=result||(n>=4?alternatives:'There is no established crossing home yet. You need to find the missing heroes and investigate the gate first.'+lead);
  }else if(topic==='guild'){
    answer=result||'You are not registered as a guild member here. The summoning did not give the guild control over your decisions. You can ask for the old notices without joining or accepting an oath; this chapter has no guild membership requirement. '+(n<4?lead.trim():alternatives);
  }else{
    if(ending)answer='Quill was the scribe who helped you investigate. '+result;
    else if(follow)answer='Quill turns the worn key over. “I wrote Eli’s homecoming notice even though I never saw him cross. I told myself I could not be wrong. I want to see what really happened before I put another name on that wall.”'+lead;
    else answer='Quill says, “I’m the scribe who kept the old notices. Eli was the hero before you. We ate supper at the same table for nineteen days. When he never came back for his key, I started to doubt the official record.”'+lead;
  }
  const reply=say(answer+' No action taken.');
  if(topic==='motive'&&!ending)reply.dialogueContext={story:'aldmere-motive',location:state.location,speaker:'Quill'};
  return reply;
}
