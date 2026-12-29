import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

const record='Record a witnessed retest';
const privateDrill='Practice privately with Dex';
const cost=3;
const pathFor=command=>/^(?:record a witnessed retest|let dex record (?:my |the )?retest|retest with witnesses)$/.test(command)?'record':
  /^(?:practice privately with dex|train privately with dex|retest privately with dex)$/.test(command)?'private':null;
const ironGate=world=>world.custom && world.id==='p6';
const say=narration=>({narration,resolved:false});

// The public rank is not the player's XP. Derive it from evidence and ending
// so older campaigns never lose their earned clues or need a data rewrite.
export function ironGateRank(world,state){
  if(!ironGate(world))return null;
  const confirmed=state.clues.length>=4||Boolean(state.ending);
  const tested=state.clues.length>=2||confirmed;
  const edited=state.clues.length>=1||tested;
  const restored=state.ending?.id==='b'||state.ending?.id==='a'&&state.quests?.[0]?.description?.includes('Your rank is restored');
  const invited=state.ending?.id==='a'&&!restored;
  return {registered:restored?'Rank 3':'Rank 0',
    verified:confirmed?'Rank 3':tested?'Above Rank 0; exact rank unverified':'Not yet verified',
    summary:restored?'Your rank is restored. You qualify for the tower roster.'
      :invited?'The hunters invited you onto the next roster, but the public ledger still needs correction.'
      :confirmed?'The original record confirms Rank 3. Your public Rank 0 remains unchanged until you settle the case.'
      :tested?'Your practice result exceeds Rank 0. Find the original test to verify your real rank.'
      :edited?'The board shows an edit. It does not prove the original rank yet.'
      :'The public board lists you at Rank 0. Check the board before trusting that label.'};
}
const rankQuery=/^(?:what(?:'s| is) (?:my |the )?(?:real |actual |true |current |official |hunter |registered |public )?rank(?:ing)?|what rank (?:am i|do i have)|what(?:'s| is) my (?:power level|strength)|how (?:strong|powerful) am i(?: now)?|(?:show|check|tell)(?: me)? (?:my |the )?(?:hunter |current |real )?rank(?:ing)?|(?:about )?(?:my |the )?(?:hunter |real |official )?rank(?:ing)?|(?:what are|explain|show(?: me)?) (?:the )?(?:hunter )?ranks|how (?:do|does) (?:the )?(?:hunter )?rank(?:s|ing)? work|(?:can|may) i (?:join|enter) (?:the )?(?:tower|roster|tower roster))[.!? ]*$/;
export function resolveIronGateRank(world,state,intent){
  const status=ironGateRank(world,state);
  if(!status)return;
  const named=intent.text.match(/^ask dex (.+)$/);
  const command=named?.[1]??intent.text;
  const follow=state.conversation?.person==='Dex'&&state.conversation?.topic==='iron-gate-rank'&&Boolean(shortFollowup(command));
  const authored=world.companionScene;
  if(!rankQuery.test(command)&&!follow&&!authored?.direct.test(intent.text.replace(/[.!? ]+$/,'')))return;
  if(named||follow||authored?.direct.test(intent.text.replace(/[.!? ]+$/,''))){
    focusCharacter(state,'Dex');state.conversation.topic='iron-gate-rank';
  }
  const ladder='Rank 0: no field clearance. Rank 1: supervised patrols. Rank 2: independent patrols. Rank 3: eligible for the tower roster. Rank 4: eligible to lead a crew. Clearance is not a guarantee of a win.';
  const speech=state.ending?'Dex looks at your tag. “At least people know what you earned.”':authored?.lines[Math.min(state.clues.length,4)]??'Dex taps the rank tag.';
  return say((named||follow||authored?.direct.test(intent.text.replace(/[.!? ]+$/,''))?speech+'\n\n':'')+
    '**Public rank: '+status.registered+'**\nVerified rank: '+status.verified+'. '+status.summary+
    '\n\n'+ladder+' XP and reputation track practice, not the official rank. No action taken.');
}

const allowed=state=>state.clues.length>=2&&state.clues.length<4&&state.location==='l2'&&!state.ending&&!state.dexRetest;
export function ironGateChoices(world,state){
  return ironGate(world)&&allowed(state)&&state.stats.energy>=cost?[record,privateDrill]:[];
}
export function resolveIronGateRetest(world,state,intent,move){
  if(!ironGate(world)||state.ending)return;
  const {text,type,deferred,incompleteQuote}=intent;
  const command=text.replace(/[.!? ]+$/,'').trim();
  const path=pathFor(command);
  const hypothetical=command.replace(/^(?:should|can|could) (?:i|we) |^what (?:(?:happens|would happen) )?if (?:i|we) /,'');
  const question=path&&(text.includes('?')||['question','advice','plan'].includes(type))||
    hypothetical!==command&&Boolean(pathFor(hypothetical));
  const about=/^ask dex about (?:the |my )?(?:retest|practice test|training test)[.!? ]*$/.test(text);
  const follow=state.conversation?.person==='Dex'&&state.conversation?.topic==='iron-gate-retest'&&Boolean(shortFollowup(text));
  if(!path&&!question&&!about&&!follow)return;
  const explanation='Either takes one turn and 3 energy. A witnessed retest earns 1 XP and 1 reputation; two hunters can verify your practice. Private practice earns 2 XP, without public witnesses. Neither changes the official rank or finds a clue.';
  const availability=state.clues.length<2?' Test your strength on the Training Floor first.'
    :state.clues.length>=4?' You already found the original result; the practice opportunity has passed.'
    :state.location!=='l2'?' Return to the Training Floor.'
    :state.stats.energy<cost?' You don’t have enough energy for practice.':'';
  if(question||path&&(deferred||incompleteQuote))return say(state.dexRetest?'Dex remembers the retest. Nothing has changed.':'Nothing has changed. '+explanation+availability);
  if(about||follow){
    focusCharacter(state,'Dex');state.conversation.topic='iron-gate-retest';
    return say(state.dexRetest==='record'
      ? follow?'Dex folds the test slip. “The witnesses are proof that someone saw you train. They aren’t proof of what happened to the rank.”':'Dex holds up the test slip. “Two hunters signed it. I’m keeping it until you choose what to do with the record.”'
      :state.dexRetest==='private'
        ?follow?'“You could find your own pace,” Dex says. “Nobody else gets to decide when you are ready.”':'Dex looks at the repaired target. “No names on a board. You repeated the movement until it felt right.”'
        :state.clues.length<2?'Dex points to the board. “Test your strength on the Training Floor first.”':explanation+availability);
  }
  if(state.dexRetest)return say('Dex remembers your practice. You don’t need to do it again.');
  if(state.clues.length<2)return say('Test your strength on the Training Floor first. No energy or time spent.');
  if(state.clues.length>=4)return say('You found the original result. Decide how to claim your place. No energy or time spent.');
  if(state.location!=='l2')return say('Go to the Training Floor to practice with Dex. No energy or time spent.');
  if(state.stats.energy<cost)return say('You need 3 energy for either practice. No time spent.');
  state.dexRetest=path;
  state.stats.energy-=cost;
  state.stats.xp+=path==='record'?1:2;
  if(path==='record')state.stats.reputation++;
  focusCharacter(state,'Dex');state.conversation.topic='iron-gate-retest';
  return move(path==='record'
    ? 'Dex sets a weighted target on the training frame and asks two hunters to watch. You complete the drill at a steady pace. They sign the slip without changing the public rank. Dex keeps the witnessed retest separate from the investigation. **+1 XP, +1 reputation; −3 energy.**'
    : 'Dex closes the practice screens, leaving the public board outside. You repeat the same measured movement until the weighted target returns to its mark. Dex helps you correct the angle, but nobody records your score. **+2 XP; −3 energy.**');
}
export function ironGateEnding(world,state,path){
  if(!ironGate(world)||!state.dexRetest)return '';
  if(state.dexRetest==='record')return path==='a'
    ? 'The two hunters from your witnessed retest step forward. They recognize the same measured movement they saw earlier, before anyone called it a victory.'
    : 'Dex keeps the witnessed retest beside the public roster. The original result settles the case, and the two practice witnesses now know what changed.';
  return path==='a'
    ? 'You use the steady rhythm from your private practice. Dex nods once, but does not turn the moment into another public test.'
    : 'Dex leaves the private practice unrecorded. The original result is enough, and you can return to training without an audience.';
}
