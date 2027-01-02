import {randomInt} from 'node:crypto';
const applies=world=>world.id==='p2'&&world.custom;
const practice='Practice dancing with Theo';
const say=narration=>({narration,resolved:false});
const cost=3,maxAttempts=3;
const record=state=>state.festivalRehearsal??{attempts:0,success:false,energySpent:0,trustEarned:0};
const threshold=state=>Math.max(5,(state.stats.energy>=75?9:13)-2*record(state).attempts);
const blocked=state=>state.ending?'This chapter is complete.':record(state).success?'You have already completed the rehearsal successfully.':
  record(state).attempts>=maxAttempts?'You have used all three rehearsal attempts. The story can continue without a clean rehearsal.':
  !state.clues.length?'Theo wants to check the letter first. Search the courtyard for dropped letters.':
  state.location!=='l1'?'Return to the Courtyard to rehearse.':state.stats.hp<=0?'Your HP is 0. Rest first.':state.stats.energy<cost?'You need 3 energy. Rest first.':'';
const summary=state=>{
  const r=record(state);
  return r.attempts?'Rehearsal: '+r.attempts+' of 3 attempts, '+(r.success?'clean rehearsal achieved':'no clean rehearsal yet')+'. '+r.energySpent+' energy spent, '+r.trustEarned+' Theo trust gained.':'No rehearsal attempt is recorded.';
};
export function festivalChoices(world,state){
  if(!applies(world))return [];
  return [...(!blocked(state)?[practice]:[]),...(!state.ending&&!state.festivalApology&&state.location==='l1'&&state.clues.length?['Apologize to Theo']:[])];
}
export function festivalApologyEnding(world,state){
  return applies(world)&&state.festivalApology?'You apologized for leaving Theo unsure where he stood. He accepted the conversation, not responsibility for the forged letters. Your apology did not decide the festival result.':'';
}
export function festivalRehearsalEnding(world,state,ending){
  if(!applies(world)||!record(state).attempts)return '';
  const r=record(state);
  if(r.success)return ending==='a'?'Theo taps the rehearsal count into your palm before you dance. “We got it together once. Let’s enjoy it this time.”':
    'On the courtyard stones, Theo counts the same steps you practiced. The rehearsal helped you dance together; it did not win tonight’s key.';
  return ending==='a'?'Theo smiles when you miss the turn. “Remember how we kept getting tangled at practice? We can still finish.”':
    'Theo gives the courtyard stones a little pat with his shoe. “Even after all our missed steps, I’m glad we still get to dance.”';
}
export function reviewFestivalStory(world,state,intent,turns=[],move,roll=()=>randomInt(1,21)){
  if(!applies(world))return;
  const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
  // Recall the actual conversation, not the player's intent to apologize.
  const apologyRecall=/^(?:did i apologi[sz]e to theo|have i apologi[sz]ed to theo|did i say sorry to theo|what did i say to theo|does theo forgive me|did theo forgive me|has theo forgiven me|did theo accept my apology)$/.test(cmd);
  if(apologyRecall){
    const result=state.festivalApology
      ?'You apologized for leaving Theo unsure whether you chose him. He said, “I needed to hear that from you.” That is not a promise to forgive everything or evidence about the letters.'
      :'No apology to Theo is recorded. His opening question is not an apology or a decision to forgive you.';
    return say(result+' '+(state.ending?'The festival result is already recorded.':state.location==='l1'?'You can speak to Theo here.':'Theo is at the Courtyard.')+' No action taken.');
  }

  const named=/^(?:ask (?:theo|(?:my |the )?companion) (?:about )?|theo[,:]? )/.exec(cmd);
  const tag=turns.at(-1)?.dialogueContext;
  const follow=/^(?:ask (?:him|them) why|why|what (?:does|did) (?:that|it) mean)$/.test(cmd)&&tag?.story==='festival-motive'&&tag.location===state.location;
  const q=follow?'why are you upset':named?cmd.slice(named[0].length):cmd;
  const rehearse=/^(?:practice (?:dancing|the dance|the steps) with theo|rehearse(?: the dance)? with theo|try the dance again|practice the dance again|(?:i |we )?practice dancing with theo)$/.test(q);
  const rehearsalQuestion=/^(?:(?:can|could|should|how (?:can|do|could)) (?:i|we) (?:practice (?:dancing|the dance|the steps) with theo|rehearse(?: the dance)? with theo|try the dance again)|what happens if (?:i|we) (?:practice dancing with theo|rehearse with theo))$/.test(q);
  const status=/^(?:did (?:i|we) (?:practice|rehearse) (?:dancing )?with theo|(?:show|review|check) (?:my |our |the )?rehearsal(?: record| status)?|how (?:did|was) (?:my |our |the )?rehearsal)$/.test(q);
  let topic;
  const apologize=/^(?:(?:i )?apologi[sz]e to theo|(?:i )?say sorry to theo|tell theo (?:i am|i'm) sorry)$/.test(cmd);
  const apologyQuestion=/^(?:can|could|should|how (?:can|do|could)) i apologi[sz]e to theo$/.test(cmd);
  if(apologize||apologyQuestion)topic='apology';
  else if(rehearse||rehearsalQuestion||status)topic='practice';
  else if(/^(?:why (?:is theo|are you|is he|he is) (?:upset|sad|angry|worried|helping me)|who is theo|why (?:did|do) (?:theo|you) (?:pick|choose) me|why (?:does theo|do you) care)$/.test(q))topic='motive';
  else if(/^(?:what (?:is|was) (?:on|in) (?:the |that )?letter|what (?:does|did) (?:the |that )?letter (?:say|mean|prove)|who wrote (?:the |that |those )?(?:letter|letters)|who sent (?:the |that |those )?(?:letter|letters))$/.test(q))topic='letter';
  else if(/^(?:what happens if (?:i|we) (?:lose|win|refuse to compete|ask for a fair redraw|keep (?:my|our|the) slot)|(?:can|could|should) (?:i|we) (?:refuse to compete|give up (?:my|our|the) slot|choose not to compete|ask for a fair redraw)|what (?:is|was) (?:the )?(?:prize|festival prize))$/.test(q))topic='choice';
  else if(/^(?:(?:i )?apologi[sz]e to theo|(?:i )?say sorry to theo|tell theo (?:i am|i'm) sorry)$/.test(q))topic='apology';
  if(!topic)return;
  if(intent.deferred||intent.incompleteQuote||intent.plan)return say('Ask one question or give one action at a time. No action taken.');
  if(topic==='apology'){
    const problem=state.ending?'The festival choice is already complete.':state.festivalApology?'You already apologized to Theo.':state.location!=='l1'?'Theo is at the Courtyard. Return there to speak in person.':'';
    if(!apologize||intent.text.includes('?')||['question','advice','help','meta','plan','stats'].includes(intent.type))
      return say((problem||'You can apologize for leaving Theo unsure. It takes one turn, no energy, and does not admit writing the letter or choose a festival result.')+' No action taken.');
    if(problem)return say(problem+' No time spent.');
    state.festivalApology=true;
    let rel=state.relationships.find(x=>x.name==='Theo');
    if(!rel)state.relationships.push(rel={name:'Theo',trust:0});
    const gain=rel.trust<5?1:0;if(gain)rel.trust++;
    return move('You tell Theo you’re sorry he had to wonder whether your choice was real. He unfolds the ribbon. “I needed to hear that from you.” **Apology shared · '+(gain?'+1 Theo trust':'Theo trust already at cap')+'.** You have not chosen a festival outcome.');
  }
  if(topic==='practice'){
    const problem=blocked(state),r=record(state);
    if(!rehearse||rehearsalQuestion||status||named||intent.text.includes('?')||['question','advice','help','meta','stats','plan'].includes(intent.type)){
      return say(summary(state)+' '+(problem?problem:'A rehearsal takes 1 turn and 3 energy. Current chance of a clean rehearsal: '+((21-threshold(state))*5)+'%. Each miss costs the energy, but teaches you the timing for the next attempt. A clean rehearsal earns 1 XP and up to 1 Theo trust. No clue or festival result is awarded.')+' No action taken.');
    }
    if(problem)return say(problem+' No time or resources spent.');
    const succeeded=roll()>=threshold(state);
    state.stats.energy-=cost;
    let trust=0;
    if(succeeded){
      state.stats.xp++;
      let rel=state.relationships.find(x=>x.name==='Theo');if(!rel)state.relationships.push(rel={name:'Theo',trust:0});
      if(rel.trust<5){rel.trust++;trust=1;}
    }
    state.festivalRehearsal={attempts:r.attempts+1,success:succeeded,energySpent:r.energySpent+cost,trustEarned:r.trustEarned+trust};
    return move(succeeded?'Theo counts the eight steps. This time you land the turn together. He smiles and folds the ribbon into his pocket. **Clean rehearsal: +1 XP · −3 energy'+(trust?' · +1 Theo trust':'')+'.** You are practicing, not winning the festival.':
      'Theo counts the steps, but your feet catch the chalk line at the turn. He stops so neither of you falls. **Rehearsal missed · −3 energy.** '+(state.festivalRehearsal.attempts<maxAttempts?'“Let’s slow down and try again if you want.” Your next attempt has a better chance if you have the energy.':'Theo shakes out his shoes. “Enough for now. Let’s settle the letter.” All three attempts are used; you can still finish either story path.'));
  }
  const n=state.clues.length,ending=state.ending?.id;
  const next=n<4?world.clues['x'+(n+1)]:null;
  const lead=next?' Next: '+(next.at!==state.location?'Go to '+world.locations[next.at].name+'; ':'')+next.prompt+'.':'';
  const result=ending&&state.ending.title!==world.finale.options.find(o=>o.id===ending)?.title?state.quests?.[0]?.description||'Recorded ending: '+state.ending.title+'.':
    ending==='a'?'You and Theo won the rehearsal hall key by keeping your assigned slot. Two other pairs were left out of the program.':
    ending==='b'?'You asked for a fair redraw. All pairs got a turn, but no one won the hall key tonight. You and Theo danced without scores.':'';
  const choices='Keep your slot and compete with Theo for the hall key, leaving the two cut pairs out of tonight’s judged final. Ask for a fair redraw to give those pairs a chance, but nobody wins the key tonight. No choice has been made.';
  let answer;
  if(topic==='motive'){
    answer=ending?'Theo was your chosen dance partner. '+result:follow?'Theo says, “I don’t want a prize if we only danced together for the crowd. I said yes to you before the judges even saw our steps.”'+lead:
      'Theo says, “I thought we picked each other because we wanted to dance. The letter says you only picked me to impress the judges. I want to know whose words those are, not assume they are yours.”'+lead;
  }else if(topic==='letter'){
    answer=result||(n>=4?'The unused drafts and original slips show Reika rewrote the list and sent the anonymous letters. You and Theo chose each other before the changes.':
      n===3?'Noor saw Reika change the entries. Look for the original slips and unused drafts in the Rooftop locker.':
      n===2?'The same handwriting appears on the letters and changed entry slips. Ask Noor who could edit them; the writer has not been proved yet.':
      n===1?'There is a second letter with the same claim about a different pair. The envelopes have pressed flowers from the Music Room. The writer is not established.':
      'The letter claims you chose Theo to make a better story for the judges. No author has been established yet.');
    if(!ending)answer+=lead;
  }else if(topic==='choice'){
    answer=result||(n>=4?choices:'The winning pair gets a month in the rehearsal hall. You do not have to compete, and rehearsal alone cannot win the key. Gather the evidence before deciding how to respond.'+lead);
  }else{
    answer=ending?result:'Theo unfolds his ribbon. “Thank you for talking to me. I don’t want an apology for something you didn’t do. Let’s find out what the letter means.” Neither guilt nor forgiveness is decided by this conversation.'+lead;
  }
  const reply=say(answer+' No action taken.');
  if(topic==='motive'&&!ending)reply.dialogueContext={story:'festival-motive',location:state.location,speaker:'Theo'};
  return reply;
}
