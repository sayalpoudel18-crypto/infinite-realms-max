const applies=world=>world.id==='p5'&&world.custom;
const buy='Buy a spare rescue sling';
const item='Spare rescue sling';
const say=narration=>({narration,resolved:false});
const blocker=state=>state.ending?'This chapter is complete.':state.spireSling?'You already prepared a spare rescue sling.':
  !state.clues.length?'Scan the ranking board first.':state.location!=='l1'?'Return to the Gate Lobby to buy a spare sling.':
  state.stats.hp<=0?'Your HP is 0. Rest first.':state.stats.gold<3?'You need 3 in-game gold.':
  state.stats.energy<2?'You need 2 energy. Rest first.':'';
const owns=state=>state.inventory.some(x=>x.name===item&&x.qty>0);
const terms='The spare rescue sling costs 3 in-game gold and 2 energy to purchase and fit to the stretcher. It takes one turn, earns no clue, and does not grant clearance for the ascent.';
export function spireChoices(world,state){
  return applies(world)&&!blocker(state)?[buy]:[];
}
export function spireSlingEnding(world,state,ending){
  if(!applies(world)||!state.spireSling||!owns(state))return '';
  return ending==='a'
    ?'Rex lifts the stretcher with the spare sling you bought folded at its foot. “One extra way to bring somebody back.” You take the sling with you; no rescue has yet been recorded.'
    :'At the next bell, Rex sets the spare sling with your crew’s stretcher. The other crews collect their own equipment. You keep the spare for your search; no rescue has yet been recorded.';
}
export function reviewSpireStory(world,state,intent,turns=[],move){
  if(!applies(world))return;
  const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
  const named=/^(?:ask (?:rex|(?:my |the )?companion) (?:about )?|rex[,:]? )/.exec(cmd);
  const tag=turns.at(-1)?.dialogueContext;
  const follow=/^(?:ask (?:him|them) why|why|what (?:does|did) (?:that|it) mean)$/.test(cmd)&&tag?.story==='spire-motive'&&tag.location===state.location;
  const q=follow?'why are you helping me':named?cmd.slice(named[0].length):cmd;
  const purchase=/^(?:buy|purchase|pack|prepare) (?:a |the )?spare (?:rescue )?sling$/.test(q);
  const purchaseQuestion=/^(?:(?:can|could|should) (?:i|we) |what happens if (?:i|we) )(?:buy|purchase|pack|prepare) (?:a |the )?spare (?:rescue )?sling$/.test(q);
  const purchaseReview=/^(?:(?:did|have) (?:i|we) (?:buy|bought|purchase|purchased|prepare|prepared|pack|packed) (?:a |the )?spare (?:rescue )?sling|(?:show|review|check) (?:my |the |our )?rescue (?:gear|preparation))$/.test(q);
  let topic;
  if(purchase||purchaseQuestion||purchaseReview)topic='sling';
  else if(/^(?:why (?:am i|are we|were we|was i) (?:crossed off|removed from) (?:the )?(?:list|board|roster)|what(?:'s| is) (?:my|our) (?:actual |real |hunter |public )?rank|what rank am i|why (?:is|was) (?:my|our) (?:rank|score) (?:low|too low|changed))$/.test(q))topic='rank';
  else if((q!=='who are you'||named)&&/^(?:who is rex|who are you|why (?:are you|is (?:he|rex)|(?:he|rex) is) helping (?:me|us)|why (?:do you|does rex) care|why did rex help (?:me|us))$/.test(q))topic='motive';
  else if(/^(?:(?:can|could|should|how (?:can|do|could)) (?:i|we) (?:save|rescue|find|help) (?:your|his|rex's) brother|(?:is|was) (?:your|his|rex's) brother (?:alive|dead|safe|still up there)|where is (?:your|his|rex's) brother|(?:did|have) (?:i|we) (?:save|saved|find|found|rescue|rescued) rex's brother)$/.test(q))topic='brother';
  else if(/^(?:(?:(?:can|could|should|how (?:can|do|could)) (?:i|we) )?(?:climb|ascend|enter) (?:the )?(?:tower|spire)|what (?:happens|will happen) when (?:the )?first bell rings|(?:has|did) (?:the )?first bell (?:ring|rung)|what does (?:the )?first bell mean|what happens if (?:i|we) (?:challenge kael|file (?:the )?results(?: with the council)?))$/.test(q))topic='ascent';
  else if(/^(?:(?:check|inspect|examine) (?:the )?(?:rescue |stretcher )?rope|(?:can|could|should) (?:i|we) (?:take|use) (?:the )?(?:rescue |stretcher )?rope|what (?:is|was) (?:the )?(?:rescue |stretcher )?rope (?:for|used for))$/.test(q))topic='rope';
  if(!topic)return;
  if(intent.deferred||intent.incompleteQuote||intent.plan)return say('Ask one question or give one action at a time. No action taken.');
  if(topic==='sling'){
    const problem=blocker(state);
    if(!purchase||purchaseQuestion||purchaseReview||named||intent.text.includes('?')||['question','advice','help','meta','stats','plan'].includes(intent.type)){
      return say((state.spireSling?'You bought a spare rescue sling. '+(owns(state)?'It is in your inventory. ':'It is not currently in your inventory. '):terms+' ')+(problem?problem+' ':'')+'No action taken.');
    }
    if(problem)return say(problem+' No time or resources spent.');
    state.spireSling=true;
    state.stats.gold-=3;state.stats.energy-=2;
    state.inventory.push({name:item,qty:1});
    let rel=state.relationships.find(r=>r.name==='Rex');if(!rel)state.relationships.push(rel={name:'Rex',trust:0});
    const gain=rel.trust<5?1:0;rel.trust+=gain;
    return move('The guild clerk sells you a folded spare sling for the stretcher. Rex fits it beside his brother’s rope. “If we find someone who cannot walk, we have a way to help.” You receive **Spare rescue sling ×1**. **−3 in-game gold · −2 energy'+(gain?' · +1 Rex trust':'')+'.** You have not found his brother or earned ascent clearance.');
  }
  const n=state.clues.length,ending=state.ending?.id;
  const next=n<4?world.clues['x'+(n+1)]:null;
  const lead=next?' Next: '+(next.at!==state.location?'Go to '+world.locations[next.at].name+'; ':'')+next.prompt+'.':'';
  const result=ending&&state.ending.title!==world.finale.options.find(o=>o.id===ending)?.title
    ?state.quests?.[0]?.description||'Recorded ending: '+state.ending.title+'.'
    :ending==='a'?'You and Rex earned a place on the first-bell rescue crew. The other three crews remain crossed off. You have not recorded a rescue or found Rex’s brother.'
    :ending==='b'?'All four crews were restored to the roster at the next bell. You missed the first ascent, and there is still no word from Rex’s brother.':'';
  const choices='Challenge Kael on the Training Floor to get you and Rex onto today’s first rescue crew, leaving the other crews crossed off. File all four test strips with the council to restore everyone at the next bell, but miss the first ascent. No choice has been made.';
  let answer;
  if(topic==='rank'){
    answer='There is no established numerical hunter rank for Jin in this story. The relevant status is rescue-roster clearance. '+(result||(n>=4?'The original strips prove your crew and three others passed the shared-lift test. The official roster is not corrected yet.':
      n===3?'Ash identifies Kael as the ranking-key holder. Find the original strips to establish which crews passed.':
      n===2?'Your shared lift cleared the rescue mark. That proves you and Rex can carry the load together, not your individual rank.':
      n===1?'The senior-key edit removed your shared-lift points. That is why your names are crossed out.':
      'You and Rex are crossed off the board. Inspect it to learn why; the gold badge on someone else is not your rank.'));
    if(!ending)answer+=lead;
  }else if(topic==='motive'){
    answer=ending?'Rex is your climbing partner. '+result:follow?
      'Rex says, “My brother taught me to hold the rope even if I was scared. When I saw the empty stretcher on the rack, I knew I could not sit here and wait for a name on a list.”'+lead:
      'Rex says, “I’m your climbing partner. My brother has not come down from the Spire. The rope on this stretcher belongs to him. I want us to earn a place on a rescue crew, not prove who can lift the most alone.”'+lead;
  }else if(topic==='brother'){
    answer=result||'Rex’s brother is missing in the Spire. You do not know his exact location or whether he is safe. '+(n>=4?choices:'Earn rescue clearance first.'+lead);
  }else if(topic==='ascent'){
    answer=result||(n>=4?choices:'The first bell signals today’s rescue ascent, not a hidden turn deadline. You are not on the approved crew yet. '+(next?lead.trim():''));
  }else{
    answer=result||'The rope belongs to Rex’s brother. It is already on your stretcher, not an item you can detach for your inventory. It does not equal an ascent permit. '+(state.spireSling?'You have already bought a spare sling.':n>=1?terms:'Check the ranking board first.')+(next?lead:'');
  }
  const reply=say(answer+' No action taken.');
  if(topic==='motive'&&!ending)reply.dialogueContext={story:'spire-motive',location:state.location,speaker:'Rex'};
  return reply;
}
