import {ironGateRank} from './iron-gate-retest.js';

// Interpret only complete read-only questions in Rank Zero Hunter. A request
// for the consequences of a challenge never performs it or spends resources.
export function reviewIronGateStory(world,state,intent,turns=[]){
  if(world.id!=='p6'||!world.custom)return;
  const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
  const follow=/^(?:ask (?:him|them) why|why|what (?:does|did) (?:that|it) mean)$/.test(cmd)
    &&turns.at(-1)?.dialogueContext?.story==='iron-gate-motive'
    &&turns.at(-1)?.dialogueContext?.location===state.location;
  const named=/^(?:ask (?:dex|(?:my |the )?companion) (?:about )?|dex[,:]? )/.exec(cmd);
  const q=follow?'why are you helping me':named?cmd.slice(named[0].length):cmd;
  let topic;
  if(/^(?:why (?:am i|was i|is my rank) (?:rank )?(?:zero|0)|why (?:is|was) my rank (?:so )?low|why did (?:my rank|the board) change|what happened to my rank|what(?:'s| is) my power)$/.test(q))topic='rank';
  else if((q!=='who are you'||named)&&/^(?:who is dex|who are you|why (?:are you|is (?:he|dex)|(?:he|dex) is) helping (?:me|us)|why (?:do you|does dex) care|why did dex help (?:me|us))$/.test(q))topic='motive';
  else if(/^(?:what(?:'s| is) (?:my|the) (?:test|original test)|what (?:does|did) (?:the |my )?(?:test|ranking board|original score|original result) (?:mean|prove)|how (?:can|do) i prove my (?:real |true )?(?:rank|strength)|who (?:(?:can|could|did) (?:edit|change|lower)|edited|changed|lowered) (?:my|the) (?:rank|score|numbers))$/.test(q))topic='proof';
  else if(/^(?:(?:can|could|should) (?:i|we) challenge (?:the )?(?:(?:hunter )?council|(?:guild master )?drake)(?: to a duel)?|what (?:are|were) (?:my|our|the) (?:options|choices)|what happens if (?:i|we) (?:file (?:the )?(?:results|score)(?: with the council)?|challenge (?:guild master )?drake(?: on the training floor)?))$/.test(q))topic='choice';
  if(!topic)return;
  const say=narration=>({narration,resolved:false});
  if(intent.deferred||intent.incompleteQuote)return say('Ask one question or give one action at a time. No action taken.');
  const rank=ironGateRank(world,state),n=state.clues.length;
  const modern=state.quests?.[0]?.description===world.premise||state.clues[0]===world.clues.x1.text;
  const next=n<4?world.clues['x'+(n+1)]:null;
  let answer;
  if(topic==='rank'){
    answer='**Public rank: '+rank.registered+'** · Verified rank: '+rank.verified+'. '+rank.summary;
    if(!state.ending&&n<1)answer+=' Rank 0 means no field clearance, not zero strength. Your starting rank is a claim on the board, not proof of your ability.';
    else if(!state.ending&&n===1)answer+=' The board was edited by a senior key; you have not verified your actual strength or the holder yet.';
    else if(!state.ending&&n===2)answer+=' Your strikes exceeded the listed rank, but you still need the original result.';
    else if(!state.ending&&n===3)answer+=' The witness identifies '+world.npcs.vil.name+' as the key holder; the original score is still missing.';
  }else if(topic==='motive'){
    answer=!state.ending&&modern?'I’m your hunting partner, Dex. My brother’s patrol tag was marked zero after his injury. He was never allowed back to the crew, even after he healed. I know what a wrong number can cost. I want your test to count, not somebody’s favor.':
      'I’m your hunting partner, Dex. The board controls clearance, not what you can actually do. A test and a record are better than rumors.';
    if(state.ending)answer+=' Your case is closed: '+rank.summary;
    else if(n>=4)answer+=' We have the real score. You decide how to use it.';
    else if(next)answer+=' Next we should '+next.prompt[0].toLowerCase()+next.prompt.slice(1)+'.';
  }else if(topic==='proof'){
    answer=n>=4?'Your original test in the Vault verifies Rank 3 and proves the ranking edit. Public clearance is '+rank.registered+'.':
      n===3?'The witness names '+world.npcs.vil.name+' as the holder of the ranking key. That is testimony, not the original result.':
      n===2?'Your strikes exceeded Rank 0 on the Training Floor. That proves performance, not the exact rank or who edited the record.':
      n===1?'The ranking board shows a senior-key edit. It does not tell you the original score or who used that key.':
      'The original test is not in your possession. The public tag only says Rank 0.';
    if(next)answer+=' Next: '+(next.at!==state.location?'Go to '+world.locations[next.at].name+' and then ':'')+next.prompt+'.';
  }else{
    answer=state.ending?'The case has ended. '+rank.summary:
      n<4?'You cannot settle the case yet. '+(n===0?'Inspect the board first.':n===1?'Test your strength on the Training Floor first.':n===2?'Ask the witness who edits the rankings.':'Find the original result in the Vault.') :
      'The council is the record-keeping authority, not a duel opponent. Challenge '+world.npcs.vil.name+' on the Training Floor to earn a place on the next roster from the watching hunters, while the public ledger stays Rank 0. File the results with the council to correct the ledger to Rank 3 and remove Drake’s ranking key; the review takes a night. Neither decision has been made.';
  }
  if(topic==='motive'&&(named||follow||q==='who is dex'||q==='who are you'))answer='Dex says, “'+answer+'”';
  const reply=say(answer+' No action taken.');
  if(topic==='motive')reply.dialogueContext={story:'iron-gate-motive',world:world.id,location:state.location,speaker:'Dex'};
  return reply;
}
