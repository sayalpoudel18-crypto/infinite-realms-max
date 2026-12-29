// Neon Harbor is a missing-person case, not Neon City's murder case.
// Answer only from the public premise, actual clues, and the recorded ending.
export function reviewHarborStory(world,state,intent,turns=[]){
  if(world.id!=='p13'||!world.custom)return;
  const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
  const follow=/^(?:ask (?:him|them) why|why)$/.test(cmd)&&turns.at(-1)?.dialogueContext?.story==='harbor-sam';
  const sam=/^(?:ask (?:sam|(?:my |the )?companion) (?:about )?|sam[,:]? )/.exec(cmd);
  const q=follow?'why are you helping me':sam?cmd.slice(sam[0].length):cmd;
  const person="(?:toma|my (?:missing )?brother|your brother|him)";
  let topic;
  if(new RegExp("^(?:where (?:is|was) "+person+"|what happened(?: here| to "+person+")?|why (?:was|is) "+person+" (?:taken|missing|held|detained)|why did "+person+" disappear|did "+person+" quit)$").test(q))topic='case';
  else if(new RegExp("^(?:is "+person+" (?:alive|safe|free)|(?:did|have) (?:we|i) (?:save|saved|rescue|rescued|find|found) "+person+"|what happened to (?:the )?(?:other|six other) workers|are (?:the )?(?:other|six other) workers (?:alive|safe|free))$").test(q))topic='status';
  else if(/^(?:why (?:(?:is|was) (?:he|sam)|(?:he|sam) (?:is|was)) helping (?:me|us)|why (?:are|were) you helping (?:me|us)|why (?:do|does) (?:you|he|sam) care|why did sam help (?:me|us))$/.test(q))topic='sam';
  else if(/^(?:who (?:can|should|could) (?:i|we) trust|who (?:is|was) responsible|(?:can|should) (?:i|we) trust (?:sam|(?:courier )?fitch|(?:mr\.? )?ashcroft))$/.test(q))topic='trust';
  else if(/^(?:what (?:does|did) (?:the )?(?:receipt|ticket|fare|duplicate|transfer order|repair report|locked drawer|buyer s name|buyer’s name|buyer\x27s name) (?:mean|prove|tell (?:me|us))|what(?:'s| is) (?:in|inside) (?:the )?(?:locked )?drawer)$/.test(q))topic='evidence';
  else if(/^(?:(?:(?:can|could|should|how (?:can|could|do|should)) (?:i|we) )?(?:go|travel|head|walk|take a ferry) to (?:the )?(?:old )?(?:quarantine )?pier|why can(?:not|'t) (?:i|we) (?:go|travel) to (?:the )?(?:old )?(?:quarantine )?pier)$/.test(q))topic='pier';
  else if(/^(?:(?:can|could|how (?:can|could|do|should)) (?:i|we) (?:save|rescue|release|help) (?:everyone|all (?:seven|the) workers|(?:the )?(?:other )?workers|toma|my brother)(?: tonight)?|what (?:are|were) (?:my|our|the) rescue options|what happens if (?:i|we) (?:publish (?:the )?transfer order|trade (?:the )?order(?: for toma(?:'s|’s) release)?|take (?:the )?order to (?:the )?paper))$/.test(q))topic='rescue';
  if(!topic)return;
  const say=narration=>({narration,resolved:false});
  if(intent.deferred||intent.incompleteQuote)return say('Ask one question or give one choice at a time. No action taken.');
  const n=state.clues.length,known=i=>state.clues[i]===world.clues['x'+(i+1)]?.text;
  const modern=(state.quests?.[0]?.description===world.premise||n>0&&known(0))&&state.clues.every((_,i)=>known(i));
  let answer;
  if(!modern){
    answer='Your original save records: '+(n?state.clues.join(' '):state.quests[0].description)+(state.ending?' Recorded outcome: '+state.quests[0].description:'')+' Your saved progress is unchanged.';
  }else if(state.ending){
    // The ending ID and actual original narrative remain authoritative, even
    // when a previous release used the less descriptive title Case Closed.
    answer=state.ending.id==='a'?'Toma returned on the launch tonight. He was the only worker released. The other six names stayed in Ashcroft’s office; their release is not established.':
      state.ending.id==='b'?'The morning paper named the pier. Toma and all six other workers came ashore at sunrise, with seven families waiting. You spent an extra night without him.':
      'Your recorded outcome is '+state.quests[0].description;
    if(topic==='case'||topic==='evidence')answer+=' The signed transfer order and repair report show that Ashcroft sent them there because they refused to take a damaged ferry out.';
    if(topic==='rescue'||topic==='pier')answer+=' The chapter has ended; no second rescue or new route has been started.';
  }else if(topic==='sam'){
    answer='Toma taught me to read the harbor marks. I owe him a search, not a guess. The harbor office says he quit, but he left the boots he saved three weeks to buy.'+
      (known(3)?' Now we have a signed order; your choice determines which workers come home.':known(2)?' Fitch saw him alive at the gate. We need the signed order.':known(1)?' The buyer’s name was blacked out. Fitch may know why.':known(0)?' The receipt links him to the old quarantine pier.':' Let’s look under his desk.');
  }else if(topic==='status'){
    answer=known(3)?'The signed order puts Toma and six other ferry workers behind the quarantine pier’s gate. Fitch heard Toma ask for his boots. His current condition and the others’ condition are not verified; nobody has been rescued yet.':
      known(2)?'Fitch saw Toma at the quarantine pier’s gate and heard him ask for his boots. That is a witness account that he was alive then, not proof of his current safety.':
      known(0)?'The receipt links Toma’s disappearance to the old quarantine pier, but does not establish whether he is alive or safe.':'Toma has missed two nights. The harbor says he quit, but he left his work boots. You do not yet know whether he is alive or where he is.';
  }else if(topic==='trust'){
    answer=known(3)?'The signed order and repair report establish Ashcroft’s role. Fitch’s eyewitness account supports the record; Sam wants Toma home. The choice is still yours.':
      known(2)?'Fitch says he saw Toma and that Ashcroft told him to keep quiet. That is testimony; find the signed order to corroborate it.':
      known(1)?'The clerk directed you to Fitch. The duplicate hides the buyer, so there is not enough evidence to blame anyone.':
      'Sam brought Toma’s boots and has a personal reason to help. The harbor office’s claim is unverified; check the receipt before judging anyone.';
  }else if(topic==='evidence'){
    answer=/\b(?:repair report|transfer order|drawer)\b/.test(q)?known(3)?'The signed transfer order puts seven workers behind the gate. The repair report explains why: they refused to take a damaged ferry out.':'The drawer is not open yet. '+(known(2)?'Fitch says the clerk kept the signed order there.':known(1)?'The clerk pointed toward it, but you have not seen its contents.':'First follow the receipt.'):
      /\b(?:duplicate|buyer)\b/.test(q)?known(1)?'The duplicate confirms the fare to the quarantine pier but the buyer’s name is blacked out. It does not establish who bought it.':'You have not checked the duplicate in the Records Office.':
      known(0)?'The receipt records a fare to the old quarantine pier on the night Toma disappeared. His note “not a passenger” suggests he did not make an ordinary ferry trip. Trace the buyer before assuming who put him there.':'You can see the wet receipt under the desk, but you have not inspected it.';
  }else if(topic==='pier'){
    answer=known(3)?'The quarantine pier is behind a closed gate; there is no direct travel route to it in this chapter. Use the signed order to arrange Toma’s launch tonight or publish it for the inspector’s morning launch. Neither rescue has been chosen.':
      known(0)?'The receipt points to the old quarantine pier, but it is not an open travel destination. The accessible places are the ferry scene, Records Office and Back-Alley Bar. '+(known(2)?'Find the signed order in the Records Office first.':known(1)?'Ask Courier Fitch about the fare.':'Trace the buyer at the Records Office.'):'You have not established a lead to a pier yet. Search Toma’s desk first.';
  }else if(topic==='rescue'){
    answer=known(3)?'Trade the order for Toma’s release tonight: only Toma comes home, and the other six names stay hidden. Publish the transfer order: all seven families learn where to look, but you wait until the morning launch. You have not chosen either route.':
      'You have not established a rescue route yet. '+(known(2)?'Fitch saw Toma at the gate. Find the signed order before committing.':known(1)?'Ask Fitch what he saw.':known(0)?'Trace the buyer at the Records Office.':'Inspect the receipt first.');
  }else{
    answer='Toma has missed two nights on the ferry. The office says he quit; Sam brought the boots he would not normally leave behind.'+
      (known(0)?' The receipt connects him to the old quarantine pier.':'')+(known(1)?' The duplicate hides the buyer.':'')+
      (known(2)?' Fitch saw him at the gate and says Ashcroft told him to stay quiet.':'')+
      (known(3)?' The signed order and repair report show Ashcroft sent Toma and six other workers there after they refused to take a damaged ferry out.':'');
  }
  if(modern&&!state.ending&&!known(3)&&!['sam','evidence','pier'].includes(topic)){
    const next=world.clues['x'+(n+1)];if(next)answer+=' Next: '+(next.at!==state.location?'Go to '+world.locations[next.at].name+' and then ':'')+next.prompt+'.';
  }
  if(modern&&!state.ending&&(sam||follow||topic==='sam'))answer='Sam says, “'+answer+'”';
  const response=say(answer+' No action taken.');
  if(sam||follow||topic==='sam')response.dialogueContext={story:'harbor-sam',world:world.id,speaker:'Sam',location:state.location};
  return response;
}
