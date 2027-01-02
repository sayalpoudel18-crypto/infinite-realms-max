// Farm and Fox: the opening gives a physical apple seed, while the valley's
// seed sacks share one store of warmth. The player cannot conjure extra heat.
const applies=world=>world.id==='p8'&&world.custom;
const item='Warm apple seed';
const say=narration=>({narration,resolved:false});
export function syncOrchardSeed(world,state,turns=[]){
  if(!applies(world)||state.ending||state.farmPreparation?.id==='seed')return;
  // After clue 1 the quest description advances. The original GM opening
  // is also valid evidence while retained in the rolling chat; don't infer
  // custody solely from a later clue or a revised scene.
  const actualOpening=turns[0]?.who==='gm'&&turns[0]?.text?.startsWith(world.premise+'\n\n');
  if(state.quests?.[0]?.description!==world.premise&&!actualOpening)return;
  // Only materialize a gift established by the actual saved opening, never
  // invent it in legacy or completed stories. No existing item is removed.
  if(!state.inventory.some(i=>i.name===item&&i.qty>0))state.inventory.push({name:item,qty:1});
}
const owns=state=>state.inventory.some(i=>i.name===item&&i.qty>0);
const check='Try warming a frozen pear';
const blocked=state=>state.ending?'The chapter is complete.':state.farmPearTest?'You already tried to warm a frozen pear.':
  state.location!=='l1'?'Return to the Farm Orchard.':state.stats.hp<=0?'Your HP is 0. Rest first.':
  state.stats.energy<2?'You need 2 energy. Rest first.':'';
export function orchardChoices(world,state){return applies(world)&&!state.ending?[...(!blocked(state)?[check]:[]),...(!owns(state)&&state.farmPreparation?.id!=='seed'&&state.location==='l1'?['Accept a warm apple seed']:[])]:[];}
export function reviewOrchardStory(world,state,intent,turns=[],move){
  if(!applies(world))return;
  const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
  const named=/^(?:ask (?:nuri|(?:my |the )?companion) (?:about )?|nuri[,:]? )/.exec(cmd);
  const tag=turns.at(-1)?.dialogueContext;
  const follow=/^(?:ask (?:him|them) why|why|what (?:does|did) (?:that|it) mean)$/.test(cmd)&&tag?.story==='orchard-motive'&&tag.location===state.location;
  const q=follow?'why did you take the warmth':named?cmd.slice(named[0].length):cmd;
  const test=/^(?:(?:try (?:to )?)?(?:warm|warming|thaw|thawing) (?:a |the )?(?:frozen |fallen )?pear(?: in (?:my|our) hands)?|(?:try )?warming a frozen pear again)$/.test(q);
  const testQuestion=/^(?:(?:can|could|should) (?:i|we) |what happens if (?:i|we) )(?:warm|thaw|try warming) (?:a |the )?(?:frozen |fallen )?pear(?: in (?:my|our) hands)?$/.test(q);
  const testReview=/^(?:did (?:i|we) (?:try warming|warm|thaw) (?:a |the )?(?:frozen |fallen )?pear|(?:show|review|check) (?:my |the |our )?pear test)$/.test(q);
  const acceptSeed=/^(?:accept|take|keep) (?:a |the )?warm apple seed$/.test(q);
  const askSeed=/^(?:(?:can|could|should) (?:i|we) |what happens if (?:i|we) )(?:accept|take|keep) (?:a |the )?warm apple seed$/.test(q);
  let topic;
  if(/^(?:where is (?:my|the) (?:warm )?apple seed|what happened to (?:my|the) (?:warm )?apple seed|did i (?:give|reserve|save) (?:my|the) (?:warm )?apple seed(?: (?:to nuri|for spring))?)$/.test(q))topic='seed-status';
  else if(acceptSeed||askSeed)topic='accept';
  else if(test||testQuestion||testReview)topic='test';
  else if(/^(?:why (?:is|was) (?:my|the|our) orchard (?:frozen|cold|covered in frost)|what happened to (?:my |the |our )?(?:orchard|pears|trees)|why are (?:my|the) pears frozen|where did (?:the )?warmth go)$/.test(q))topic='frost';
  else if(/^(?:who is nuri|why (?:did|does) (?:nuri|he|you|they) (?:take|borrow|steal) (?:the |my |our |orchard's )?warmth|why (?:is (?:nuri|he)|are (?:you|they)) helping me|why (?:nuri|he|they) (?:took|borrowed) (?:the |my |our )?warmth)$/.test(q))topic='motive';
  else if(/^(?:what (?:is|was) (?:this|the|my|that) (?:warm |apple )?seed (?:for|used for)|what (?:does|did) (?:this|the|my|that) (?:warm |apple )?seed (?:mean|do|prove)|(?:(?:can|could|should) (?:i|we) )?plant (?:this|the|my|that) (?:warm |apple )?seed|(?:check|inspect|examine) (?:this|the|my|that) (?:warm |apple )?seed)$/.test(q))topic='seed';
  else if(/^(?:(?:can|could|should|how (?:can|do|could)) (?:i|we) (?:save|restore|warm) (?:my |the |our )?orchard|what happens if (?:i|we) (?:miss the fair|warm the orchard(?: for the fair)?|keep the seed sacks warm|save the valley's seeds)|(?:do|must) (?:i|we) (?:have to |need to )?(?:go to|attend|win) the fair)$/.test(q))topic='choice';
  if(!topic)return;
  if(intent.deferred||intent.incompleteQuote||intent.plan)return say('Ask one question or give one action at a time. No action taken.');
  if(topic==='seed-status')return say((state.farmPreparation?.id==='seed'?'Nuri has the wrapped apple seed reserved for spring. It was not planted.':owns(state)?'The warm apple seed is in your inventory.':'No apple seed is recorded in your inventory.')+' No action taken.');
  if(topic==='accept'){
    const problem=state.ending?'The chapter is complete.':state.farmPreparation?.id==='seed'?'Nuri already has your seed reserved for spring.':owns(state)?'You already carry one warm apple seed.':state.location!=='l1'?'Return to the Farm Orchard to accept a seed from Nuri.':'';
    if(!acceptSeed||askSeed||named||intent.text.includes('?')||['question','advice','help','meta','stats','plan'].includes(intent.type))
      return say((problem||'Nuri offers to give you a warm apple seed now. Accepting it takes one turn, no energy or gold. It cannot create magical warmth or replace the shared seed sacks.')+' No action taken.');
    if(problem)return say(problem+' No time or resources spent.');
    state.inventory.push({name:item,qty:1});
    return move('Nuri places a warm apple seed in your palm. **Warm apple seed ×1.** This is a small gift, separate from the valley’s seeds. It creates no new magical warmth and earns no clue.');
  }
  if(topic==='test'){
    const problem=blocked(state);
    if(!test||testQuestion||testReview||named||intent.text.includes('?')||['question','advice','help','meta','stats','plan'].includes(intent.type))
      return say((state.farmPearTest?'You tried to warm a fallen pear. The fruit stayed spoiled; 2 energy and 1 turn were spent, no warmth or clue gained.':'You could try warming one already-fallen frozen pear in your hands for 1 turn and 2 energy. Ordinary warmth may soften the skin, but it cannot replace the orchard’s missing heat.')+' '+(problem?problem+' ':'')+'No action taken.');
    if(problem)return say(problem+' No time or resources spent.');
    state.farmPearTest=true;state.stats.energy-=2;
    return move('You cup a fallen frozen pear in your hands. The ice on its skin melts, but the flesh underneath has turned soft and brown. **The pear cannot be saved · −2 energy.** Nuri nudges the empty basket. “A warm hand cannot give a tree its spring back.” No fruit, clue or magical warmth gained. '+(state.clues.length?'Follow your current lead or rest.':'Inspect the warm pear tree for the first lead, or rest.'));
  }
  const n=state.clues.length,ending=state.ending?.id;
  const next=n<4?world.clues['x'+(n+1)]:null;
  const lead=next?' Next: '+(next.at!==state.location?'Go to '+world.locations[next.at].name+'; ':'')+next.prompt+'.':'';
  const result=ending&&state.ending.title!==world.finale.options.find(o=>o.id===ending)?.title?state.quests?.[0]?.description||'Recorded ending: '+state.ending.title+'.':
    ending==='a'?'You restored the orchard’s warmth and won the fair ribbon with a full basket. The valley’s seed froze, and the other farmers need a new plan for spring.':
    ending==='b'?'You kept the valley’s three seed sacks warm. Three farmers could plant when the frost broke; you went to the fair with an empty basket and won no ribbon.':'';
  const choices='There is only one store of warmth. Return it to your orchard for fruit at the fair, but the shared seed will freeze. Keep it with the three farms’ seeds so they can plant in spring, but go to the fair with an empty basket and no ribbon. Either choice has a cost; neither has been made.';
  let answer;
  if(topic==='frost'){
    answer=result||(n>=4?'The three marked sacks hold the warmth Nuri borrowed to keep the valley’s shared seeds alive. The orchard lost that heat.':
      n===3?'Piku says Nuri kept sacks from all three farms warm in the Storeroom. Examine the marks and what the wool holds.':
      n===2?'Odette paid to move three wool-lined seed sacks before dawn. You still need to learn where Piku took them.':
      n===1?'The old pear tree is the only warm tree; wool and an empty delivery sack link it to the market cart.':
      'Nuri admitted borrowing the orchard’s warmth before the frost. You know who took it, but not where it went or exactly why.');
    if(!ending)answer+=lead;
  }else if(topic==='motive'){
    answer=ending?'Nuri was your fox companion. '+result:follow?'Nuri looks at the old tree. “I thought I could borrow just enough warmth to help and put it back before the frost set in. I guessed wrong. I have to show you what happened.”'+lead:
      'Nuri says, “I’m the fox your mother used to leave the smallest pear for. I wanted to look after her tree and help the valley at once. I thought I could put the warmth back before you woke.”'+lead;
  }else if(topic==='seed'){
    answer=state.farmPreparation?.id==='seed'?'You gave Nuri the warm apple seed for spring. He has it wrapped, not planted. It cannot restore the orchard or replace the shared sacks.'+(ending?' '+result:''):(owns(state)?'Nuri gave you a warm apple seed; it is in your inventory. It is separate from the sacks of valley seed.':'There is no separate warm apple seed recorded in this older playthrough. If still at the orchard, you can ask Nuri for one with “Accept a warm apple seed.”')+
      (ending?' '+result:' The warmth of this one seed does not prove it can restore your entire orchard. You have no established way to plant it in frozen ground. Do not confuse it with the shared sacks.'+lead);
  }else{
    answer=result||(n>=4?choices:'The fair opens at dusk, but this story has no hidden turn deadline. You cannot establish how to restore the orchard until you find where its warmth went. You can decide not to pursue tonight’s ribbon. '+lead.trim());
  }
  const reply=say(answer+' No action taken.');
  if(topic==='motive'&&!ending)reply.dialogueContext={story:'orchard-motive',location:state.location,speaker:'Nuri'};
  return reply;
}
