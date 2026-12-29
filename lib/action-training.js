import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

// Generated hunter adventures have a clearance ladder, not an invented damage
// score. The original mystery and its four earned clues remain authoritative.
const applies=world=>world.custom&&/^c-[a-f0-9]{32}$/.test(world.id)&&world.genre==='Action';
const say=narration=>({narration,resolved:false});
const cost=3;
const drills={control:'Practice control',endurance:'Practice endurance'};
const ladder='Rank 1 permits supervised assignments; Rank 2 permits independent hunts; Rank 3 qualifies for the tower roster; Rank 4 permits leading a crew. Clearance is not leaderboard position, damage, XP or a guaranteed victory.';
const rankQuery=/^(?:what(?:'s| is) (?:my |the )?(?:true |actual |real |current |official |public |hunter |registered )?rank|what rank (?:am i|do i have)|what(?:'s| is) my (?:power level|strength)|how (?:strong|powerful) am i(?: now)?|(?:show|check|tell)(?: me)? (?:my |the )?(?:hunter |current |real )?rank|(?:about )?(?:my |the )?(?:hunter |real |official )?rank|(?:what are|explain|show(?: me)?) (?:the )?(?:hunter )?ranks|how (?:do|does) (?:the )?(?:hunter )?rank(?:s|ing)? work|(?:can|may) i (?:join|enter) (?:the )?(?:tower|roster|tower roster))$/;
const pathFor=cmd=>/^(?:practice|train) (?:my )?(?:control|precision)(?: drill)?(?: (?:on|at|in) (?:the )?training floor)?$/.test(cmd)?'control':
  /^(?:practice|train) (?:my )?(?:endurance|stamina)(?: drill)?(?: (?:on|at|in) (?:the )?training floor)?$/.test(cmd)?'endurance':null;
const practiceMention=/\b(?:practice|train|training|control drill|precision drill|stamina drill|endurance drill)\b.*\b(?:control|precision|endurance|stamina|drill|record)\b|\b(?:control|precision|endurance|stamina) drill\b/;
const practiceInfo='Each drill costs one turn and 3 energy, gives 1 XP and is recorded once. Control practices a measured strike; endurance practices maintaining a steady pace. No HP or Qi is spent. Neither raises clearance or discovers evidence.';
const trained=(state,kind)=>state.actionTraining?.[kind]===true;
const records=state=>['control','endurance'].map(kind=>kind[0].toUpperCase()+kind.slice(1)+': '+(trained(state,kind)?'practiced':'not practiced')).join(' · ');
const blocked=state=>state.ending?'The chapter has ended; nothing changed.':state.clues.length<2?'Test your strength on the Training Floor first.':state.location!=='l2'?'Return to the Training Floor.':state.stats.hp<=0?'Your HP is 0; you cannot practice.':state.stats.energy<cost?'You need 3 energy for this drill.':'';

export function generatedActionRank(world,state){
  if(!applies(world))return null;
  const confirmed=state.clues.length>=4||Boolean(state.ending);
  const tested=state.clues.length>=2||confirmed;
  return {registered:state.ending?'Rank 3':'Rank 1',
    verified:confirmed?'Rank 3':tested?'Above Rank 1; exact rank unverified':'Not yet verified',
    summary:state.ending?'Your original clearance is restored and you qualify for the tower roster.':
      confirmed?'The Vault’s original test verifies Rank 3. The public board still shows Rank 1 until you finish the case.':
      tested?'The measured strength exceeds the public Rank 1, but a drill is not an official clearance test. Find the original result.':
      state.clues.length?'The board’s Rank 1 entry was edited. The original rank is still unverified.':
      'The public clearance tag lists Rank 1. Inspect the board before trusting it.'};
}
const copies={public:'Prepare a public score copy',private:'Seal a private score copy'};
const copyItems={public:'Public score copy',private:'Sealed score copy'};
const copyPlan=state=>['public','private'].includes(state.actionScoreCopy)?state.actionScoreCopy:null;
const copyStatus=state=>{
  const plan=copyPlan(state);
  if(!plan)return 'No duplicate of the original test has been prepared.';
  if(plan==='private')return 'The sealed score copy stays in your own custody. Its contents are not read publicly.';
  if(state.ending?.id==='a')return 'Your public score copy was shown to the watching hunters; you retain the copy.';
  if(state.ending?.id==='b')return 'Your public score copy was displayed after the ruling; you retain the copy.';
  return 'Your public score copy is ready to show after the case is resolved. It has not been displayed yet.';
};
const copyBlocked=state=>state.ending?'The chapter has ended.':state.clues.length<4?'Find the original test in the Vault first.':state.location!=='l3'?'Return to the Vault to prepare a copy.':state.stats.hp<=0?'Your HP is 0; recover first.':'';
const copyAdvice='Prepare a public score copy to share the original figures when your rank is restored, or seal a private score copy to keep the figures in your own custody. Either takes one turn; neither changes your rank or selects an ending.';
export function actionTrainingChoices(world,state){
  if(!applies(world)||state.ending)return [];
  return ['Show my rank',...(!copyBlocked(state)&&!copyPlan(state)?Object.values(copies):[]),...(!blocked(state)?Object.keys(drills).filter(k=>!trained(state,k)).map(k=>drills[k]):[])];
}
export function actionRankFinding(world,state){
  const rank=generatedActionRank(world,state);
  return rank&&[1,2,4].includes(state.clues.length)
    ? '**Clearance record:** Public '+rank.registered+' · Verified: '+rank.verified+'. '+rank.summary:'';
}
export function resolveActionTraining(world,state,intent,move,address){
  const rank=generatedActionRank(world,state);if(!rank)return;
  const {text,type,deferred,incompleteQuote}=intent;
  const cmd=text.replace(/[.!? ]+$/,'').trim();
  const ally=world.npcs.ally;
  const unique=Object.values(world.npcs).filter(n=>n.name===ally.name).length===1;
  const named=address?.npc?.id==='ally'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&rankQuery.test(address.topic)||
    /^ask (?:your|my|the) companion about (?:my |the )?(?:hunter |actual |real )?rank$/.test(cmd);
  const follow=unique&&state.conversation?.person===ally.name&&state.conversation?.topic==='action-rank'&&
    (!address&&Boolean(shortFollowup(text))||address?.npc?.id==='ally'&&Boolean(shortFollowup(address.topic)));
  const path=pathFor(cmd);
  const copyPath=Object.keys(copies).find(k=>cmd===copies[k].toLowerCase());
  const copyMention=/\b(?:score cop(?:y|ies)|copy of (?:the |my )?(?:original )?(?:test|score|results))\b/.test(cmd);
  if(copyPath||copyMention){
    const problem=copyBlocked(state);
    if(!copyPath||text.includes('?')||['question','advice','help','plan','meta'].includes(type)||deferred||incompleteQuote)
      return say(copyStatus(state)+' '+(!state.ending?copyAdvice+' ':'')+(problem?problem+' ':'')+'No action taken.');
    if(copyPlan(state))return say('A copy is already prepared. '+copyStatus(state)+' No time spent.');
    if(problem)return say(problem+' No time spent.');
    state.actionScoreCopy=copyPath;
    state.inventory.push({name:copyItems[copyPath],qty:1});
    return move(copyPath==='public'
      ?ally.name+' sets a blank sheet beside the original test. You copy the figures and date, checking every line against the record. “Show them the numbers once the case is settled,” '+ally.name+' says. You keep **Public score copy ×1**. Nothing has been posted; no new clue or clearance was earned.'
      :ally.name+' watches as you copy the original figures and fold the sheet. You seal the edges with wax. “Your score belongs to you. The original will speak for itself.” You keep **Sealed score copy ×1** in your own custody. No new clue or clearance was earned.');
  }
  if(rankQuery.test(cmd)||named||follow){
    if((named||follow)&&!deferred&&!incompleteQuote&&!state.ending){
      if(unique){focusCharacter(state,ally.name);state.conversation.topic='action-rank';}
      else delete state.conversation;
    }
    return say((named||follow?ally.name+' taps your clearance tag. “It says what the guild permits you to do, not what you could survive.”\n\n':'')+
      '**Public rank: '+rank.registered+'**\nVerified rank: '+rank.verified+'. '+rank.summary+
      '\n\n'+ladder+' No action taken.');
  }
  const trainingTopic=/^(?:about (?:training|practice|the (?:control|endurance) drill|(?:my |the )?training record)|how (?:can|do) (?:i|we) train)$/;
  const trainingAsked=address?.npc?.id==='ally'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&trainingTopic.test(address.topic)||
    /^ask (?:your|my|the) companion about (?:training|practice|the (?:control|endurance) drill)$/.test(cmd);
  const trainingFollow=unique&&state.conversation?.person===ally.name&&state.conversation?.topic==='action-training'&&
    (!address&&Boolean(shortFollowup(text))||address?.npc?.id==='ally'&&Boolean(shortFollowup(address.topic)));
  const query=/^(?:(?:show|review|check) (?:me )?(?:my |the )?training record|what (?:have i practiced|skills have i learned)|how (?:do|can) i (?:train|practice)(?: (?:control|endurance|precision|stamina))?)$/.test(cmd);
  if(!path&&!query&&!trainingAsked&&!trainingFollow&&!practiceMention.test(cmd))return;
  const available=blocked(state);
  if(state.ending)return say('**Practice record:** '+records(state)+'. '+available);
  if((trainingAsked||trainingFollow)&&!deferred&&!incompleteQuote){
    if(unique){focusCharacter(state,ally.name);state.conversation.topic='action-training';}
    else delete state.conversation;
    return say(ally.name+' says, “'+(trainingFollow?'A drill teaches you how to handle your own strength. It does not make the guild’s altered record true.':'Train a measured strike for control, or keep a steady pace for endurance. We can practice each once, when you’re ready.')+'” '+practiceInfo+' **Practice record:** '+records(state)+'.'+(available?' '+available:'')+' No action taken.');
  }
  if(!path||query||text.includes('?')||['question','advice','help','plan'].includes(type)||deferred||incompleteQuote)
    return say('**Practice record:** '+records(state)+'. '+practiceInfo+(available?' '+available:'')+' No action taken.');
  if(trained(state,path))return say('You already completed the '+path+' drill. No time or energy spent.');
  if(available)return say(available+' No time or energy spent.');
  state.actionTraining={...state.actionTraining,[path]:true};
  if(unique){focusCharacter(state,ally.name);state.conversation.topic='action-training';}
  else delete state.conversation;
  state.stats.energy-=cost;state.stats.xp++;
  return move(path==='control'
    ? ally.name+' marks the center of the training target. You repeat a controlled movement, slowing down until each strike lands on the mark. The next strike is deliberate, not a lucky burst of power. Your control drill is recorded separately from the ranking evidence. **+1 XP · −3 energy.**'
    : ally.name+' sets a steady beat beside the practice frame. You keep the same pace through the last repetition instead of exhausting yourself at the start. Your endurance drill is recorded separately from the ranking evidence. **+1 XP · −3 energy.**');
}
export function actionTrainingEnding(world,state,end){
  if(!applies(world))return '';
  const lines=['The original test restores your public clearance to Rank 3. You have earned a place on the tower roster, not a guaranteed victory there.'];
  if(trained(state,'control'))lines.push(end==='a'?'Your control drill shows in the measured movement the watching hunters recognize.':'Your control drill remains a practice record; the council relies on the original test to restore your rank.');
  if(trained(state,'endurance'))lines.push(end==='a'?'Your endurance drill helps you keep a steady pace through the challenge.':'You keep the endurance drill on your own training record, ready for the next climb.');
  if(copyPlan(state)==='public')lines.push(end==='a'
    ? 'Only after the duel is over do you unfold your public score copy for the watching hunters. They can compare its figures to the restored rank. You keep the copy.'
    : 'After the ruling you display your public score copy beside the corrected lobby board. The original results, not the displayed copy, were the basis of the review. You keep the copy.');
  if(copyPlan(state)==='private')lines.push('You keep the sealed score copy closed. The original test establishes the correction; you do not disclose your duplicate to the crowd.');
  return lines.join(' ');
}

// Clearance, a duel, administrative discipline and climbing the tower are
// separate achievements. Only the actually chosen ending establishes either
// kind of case resolution; neither records a dungeon victory or a tower floor.
export function actionCaseRecord(world,state){
  if(!applies(world))return;
  const rank=generatedActionRank(world,state),end=state.ending?.id;
  const duel=end==='a'?'You fought the short public duel on the Training Floor, exposed the altered rank, and restored your clearance. The story does not record a knockout, a damage score or proof that you are the strongest hunter.':
    end==='b'?'You filed the original results with the council instead. No duel took place in your ending.':
    'No final duel has taken place. A practice drill or strength test is not a duel.';
  const council=end==='a'?'The public challenge restored your rank, but there is no recorded council ruling or removal of the senior key in this route.':
    end==='b'?'The council reviewed the original results overnight, corrected your rank, and stripped the person responsible of the key. No later punishment is recorded.':
    state.clues.length>=4?'You found the original results. They can support a formal review, but no council ruling has been made.':
    'No council review or ruling is recorded yet. Finish investigating the original test.';
  const tower=end?'Your restored '+rank.registered+' qualifies you for the tower roster. This chapter ends with clearance restored; no tower floor was entered or cleared.':
    state.clues.length>=4?'The original test verifies Rank 3, but the public board still shows Rank 1. Finish resolving the case before you qualify for the tower roster.':
    'Your public Rank 1 permits supervised assignments, not tower entry. The original result is still unverified. No tower floor has been cleared.';
  return {duel,council,tower,copy:copyStatus(state)};
}
const towerReview=/^(?:(?:can|could|may|will|am i allowed to|how (?:can|do|did)) (?:i |we )?(?:now )?(?:join|enter|climb|start climbing|go into|go to|get into) (?:the )?(?:tower|tower roster)(?: now)?|(?:did|have) (?:i|we) (?:climb|climbed|clear|cleared|enter|entered|reach|reached|finish|finished) (?:the )?(?:tower|top floor|first floor|tower floor|a tower floor)|(?:did|have) (?:i|we) (?:join|joined|qualify for|qualified for|make it onto|made it onto) (?:the )?(?:tower )?roster|am i (?:on|eligible for|qualified for) (?:the )?(?:tower )?roster|(?:what|which|how many) (?:tower )?floors? (?:have|did) (?:i|we) (?:clear|cleared|reach|reached)|what floor am i on|(?:climb|enter|go to) (?:the )?tower|(?:show|review|check) (?:my |the )?tower progress)$/;
const duelReview=/^(?:(?:did|have) (?:i|we) (?:win|won|fight|fought|finish|finished|lose|lost) (?:the |a )?duel|(?:did|has) (?:the )?duel (?:take place|happen|happened|end|ended)|(?:what happened in|what was the result of) (?:the )?duel|(?:show|review|check) (?:my |the )?duel record)$/;
const councilReview=/^(?:(?:did|has) (?:the )?(?:hunter )?council (?:rule|ruled|review|reviewed)(?: (?:on )?(?:the )?(?:case|results|test))?|(?:did|has) (?:the )?(?:hunter )?council (?:take|taken|remove|removed|revoke|revoked|confiscate|confiscated) (?:the |their |his |her )?(?:senior |ranking )?key|(?:was|is) (?:the )?(?:senior |ranking )?key (?:taken|removed|revoked|confiscated)|(?:did|have) (?:i|we) (?:file|filed|submit|submitted) (?:the )?(?:original )?(?:test |ranking )?results(?: (?:with|to) (?:the )?(?:hunter )?council)?|(?:show|review|check) (?:my |the )?(?:council record|council ruling|council case))$/;
const caseReview=/^(?:show|review|check|recall) (?:my |the )?(?:hunter case|hunter case record|rank case|rank case record)$/;
const keyPronoun=/^(?:did (?:they|the council) (?:take|remove|revoke|confiscate) it|(?:was|is) it (?:taken|removed|revoked|confiscated))$/;
export function reviewActionCase(world,state,intent,address,turns=[]){
  if(!applies(world)||intent.deferred||intent.incompleteQuote||intent.plan)return;
  const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
  const named=address?.npc?.id==='ally'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb);
  const role=cmd.match(/^(?:ask|question|talk to|speak to) (?:my |your |the )?companion (.+)$/);
  const spoken=role?.[1]??(named?address.topic:undefined);
  const topic=(spoken??cmd).replace(/^(?:if|whether) (i|we) (can|could|will|did|have) /,'$2 $1 ');
  let subject=caseReview.test(topic)?'record':towerReview.test(topic)?'tower':duelReview.test(topic)?'duel':councilReview.test(topic)?'council':null;
  const pronoun=keyPronoun.test(topic);
  const follow=!/^ask (?:him|her|them)\b/.test(cmd)&&shortFollowup(topic);
  if(!subject&&(pronoun||follow)){
    for(let i=turns.length-1,n=0;i>=1&&n<5;i-=2,n++){
      const gm=turns[i],player=turns[i-1];
      if(gm?.who!=='gm'||player?.who!=='player')break;
      const tag=gm.dialogueContext;
      if(tag?.story==='action-case'&&tag.place===state.location){
        if(pronoun&&tag.subject==='council'||follow&&['record','tower','duel','council'].includes(tag.subject))subject=tag.subject;
        break;
      }
      if(!/^(?:show|check|list) (?:me )?(?:my |the )?(?:stats|inventory|quests)[.!? ]*$/i.test(player.text.trim()))break;
    }
    if(!subject&&pronoun)return say('Which item do you mean? Ask about the ranking key by name. No action taken.');
  }
  if(!subject)return;
  const r=actionCaseRecord(world,state);
  const answer=subject==='record'?[r.duel,r.council,r.tower,r.copy].join('\n\n'):r[subject];
  const voice=spoken?world.npcs.ally.name+' says, “'+answer+'” ':answer+' ';
  return {...say(voice+'No action taken. No time spent.'),dialogueContext:{story:'action-case',subject,place:state.location}};
}
