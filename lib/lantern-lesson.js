import {rootProfile} from './spirit-roots.js';
import {shortFollowup} from './follow-up.js';
import {resourceField} from './stat-query.js';

const title='Jae’s Lantern Lesson';
const ask='Ask Jae about the lantern drill';
const teach='Teach Jae steady breathing';
const show='Demonstrate my root to Jae';
const say=narration=>({narration,resolved:false});
const act=narration=>({narration,resolved:true});
const cost=2, qiCost=8;
const practiced=s=>(s.techniqueMastery?.['Still Breath']??0)>=3;
const ready=(world,s)=>s.progression.level>=4 && rootProfile(world,s)?.confirmed && practiced(s);
const paused=s=>Boolean(s.conversation?.offer || s.chamberTrialOffered && s.progression.level===6);
const outcomes={
  teach:'You taught Jae a steady breathing pattern for his next watch. Jae’s trust increased by 1.',
  show:'You demonstrated your root without damaging the lantern. Sect reputation increased by 1.',
};
const knowledge={teach:'lantern-lesson-breathing',show:'lantern-lesson-root'};
const lessonChoice=text=>/^teach (?:guard )?jae steady breathing$/.test(text)?'teach':
  /^demonstrate (?:my|the) (?:spirit )?root to (?:guard )?jae$/.test(text)?'show':null;
const options=s=>'Teach Jae steady breathing for 2 energy and up to 1 trust, or demonstrate your root for 8 Qi, 2 energy and 1 sect reputation. Neither awards XP.'+
  ((s.relationships??[]).find(r=>r.name==='Guard Jae')?.trust>=5?' Jae’s trust is already at its cap; teaching still helps him practice but adds no trust.':'');
const completedSummary=s=>s.lanternLesson==='teach'&&s.lanternLessonReward?.trustGained===0
  ?'You taught Jae a steady breathing pattern for his next watch. Jae’s trust was already at its cap and did not increase.':outcomes[s.lanternLesson];
const aboutLesson=/^(?:ask|talk to|speak to|question) (?:guard )?jae about (?:the )?lantern (?:lesson|drill)$/;
const tag=(result,s)=>({...result,dialogueContext:{story:'hollow-lantern-lesson',speaker:'Guard Jae',place:s.location}});
const oldLines=[
  'Jae exhales slowly. “I use the breathing you taught me before my watch. I don’t have to wait for another examiner to tell me I’m doing it right.”',
  '“I use the same count at each gate,” Jae says. “It gives me something to do besides listening for trouble.”',
  'Jae taps the unmarked lantern frame. “I remember your root demonstration. The other guards do too.”',
  '“You didn’t make the lantern brighter just to impress me,” Jae says. “You stopped at the mark. That was the part worth learning.”',
  'Jae holds a practice lantern at arm’s length. “I keep holding my breath when the flame dips. Could you show me steady breathing, or demonstrate your root so I can see how you stop the flow?” Teach Jae steady breathing for 2 energy and 1 trust, or demonstrate your root for 8 Qi, 2 energy and 1 sect reputation. Neither awards XP.'
];
// Legacy saves have no dialogue tags. Accept only an exact saved lesson
// reply with an appropriate player message, never the sticky speaker flag.
function oldLessonReply(s,player,gm){
  const q=player.text.toLowerCase().trim().replace(/[.!? ]+$/,'');
  const response=gm.text;
  if(aboutLesson.test(q)&&oldLines.includes(response))return true;
  // An untagged old short reply may itself have been the stale-topic bug.
  // It is only a continuation, not an anchor; look back for an actual lesson.
  if(shortFollowup(q)&&oldLines.includes(response))return 'continue';
  const route=lessonChoice(q);
  return route===s.lanternLesson&&(
    route==='teach'&&response==='You count each breath aloud. Jae follows until the lantern stops shaking. “I can use that at the gate tonight.” He gives back the lantern, careful to let your hands find the handle first. '+(trustGained?'+1 Jae trust':'Jae trust unchanged')+'; 2 energy spent.' ||
    route==='show'&&/^You guide (?:Fire|Water|Wood|Earth|Metal|Void|Fire and Water) Qi into the practice ring\. .+ Jae notices where you stopped, and calls over the other guards to see the unmarked frame\. \+1 sect reputation; 8 Qi and 2 energy spent\.$/.test(response));
}
function recentLesson(world,s,turns){
  if(s.location!==world.setting)return false;
  for(let i=turns.length-1,n=0;i>=1&&n<5;i-=2,n++){
    const gm=turns[i],player=turns[i-1],c=gm?.dialogueContext;
    if(gm?.who!=='gm'||player?.who!=='player')break;
    if(c?.story==='hollow-lantern-lesson'&&c.speaker==='Guard Jae'&&c.place===s.location)return true;
    if(!c){
      const legacy=oldLessonReply(s,player,gm);
      if(legacy===true)return true;
      if(legacy==='continue')continue;
    }
    const q=player.text.normalize('NFKC').toLowerCase().trim();
    if(!resourceField(q)&&!/^(?:(?:show|list|check|display) (?:me )?(?:my |the )?)?(?:stats|inventory|quests|quest log|character sheet)[.!? ]*$/.test(q))break;
  }
  return false;
}
function blocked(world,s,route) {
  if(s.progression.level<4)return 'The lantern lesson opens after the Prism Trial.';
  if(!rootProfile(world,s)?.confirmed)return 'Finish identifying your own spirit root first.';
  if(!practiced(s))return 'Practice Still Breath first. Reach Practiced with 3 successful uses before you teach another person.';
  if(s.location!==world.setting)return 'Jae and the lantern are at the Testing Plaza.';
  if(s.chamberTrialOffered&&s.progression.level===6)return 'Finish the Chamber Trial choice first.';
  if(s.conversation?.offer)return 'Finish the pending examination choice first.';
  if(s.stats.hp<=0)return 'Recover before the lesson. Your HP is 0. Rest to recover HP first.';
  if(s.stats.energy<cost)return 'Recover before the lesson. You need 2 energy.';
  if(route==='show'&&s.stats.qi<qiCost)return 'You need 8 Qi for the demonstration. Cultivate or use Still Breath first.';
  return '';
}
export function lanternLessonPanel(world,s) {
  if(world.id!=='h'||s.progression.level<4)return;
  const done=completedSummary(s), here=s.location===world.setting;
  const summary=done??(!rootProfile(world,s)?.confirmed?'Finish identifying your own spirit root first.':
    !practiced(s)?'Use Still Breath successfully 3 times to learn enough to teach Jae.':
    !here?'Return to the Testing Plaza for the lesson.':blocked(world,s,'teach')||options(s)+(blocked(world,s,'show')?' '+blocked(world,s,'show'):''));
  return {title,summary,options:here&&!paused(s)?[ask,...(!done&&ready(world,s)&&!blocked(world,s,'teach')?[teach,...(!blocked(world,s,'show')?[show]:[])]:[])]:[],completed:Boolean(done)};
}
export function resolveLanternLesson(world,s,{text,type,deferred,incompleteQuote},turns=[]) {
  if(world.id!=='h')return;
  const cmd=text.replace(/[?!. ]+$/,'').trim();
  const route=lessonChoice(cmd);
  const inquiry=lessonChoice(cmd.replace(/^(?:should|can|could) (?:i|we) |^what (?:(?:happens|would happen) )?if (?:i|we) /,''))&&!route;
  const about=aboutLesson.test(cmd);
  const addressed=cmd.match(/^ask (?:guard )?jae (.+)$/);
  const prior=recentLesson(world,s,turns),short=shortFollowup(addressed?addressed[1]:cmd);
  if(prior&&short&&/^ask her\b/.test(cmd))return tag(say('The recent lantern lesson was with Guard Jae. Name the person you want to ask. No action taken.'),s);
  const follow=prior&&Boolean(short);
  if(!route&&!inquiry&&!about&&!follow)return;
  if(deferred||incompleteQuote)return say('Ask or choose one lantern lesson action at a time. No action taken.');
  if(s.progression.level<4)return tag(say('The lantern lesson opens after the Prism Trial.'),s);
  if(s.location!==world.setting)return say('Jae and the lantern are at the Testing Plaza.');
  if(s.lanternLesson){
    if(about||follow){
      return tag(say(s.lanternLesson==='teach'
        ? follow?'“I use the same count at each gate,” Jae says. “It gives me something to do besides listening for trouble.”'
          :'Jae exhales slowly. “I use the breathing you taught me before my watch. I don’t have to wait for another examiner to tell me I’m doing it right.”'
        : follow?'“You didn’t make the lantern brighter just to impress me,” Jae says. “You stopped at the mark. That was the part worth learning.”'
          :'Jae taps the unmarked lantern frame. “I remember your root demonstration. The other guards do too.”'),s);
    }
    return tag(say('The lantern lesson is complete. '+completedSummary(s)),s);
  }
  if(!ready(world,s))return tag(say(blocked(world,s,route)),s);
  if(about||follow){
    return tag(say('Jae holds a practice lantern at arm’s length. “I keep holding my breath when the flame dips. Could you show me steady breathing, or demonstrate your root so I can see how you stop the flow?” '+options(s)+(blocked(world,s,'teach')?' '+blocked(world,s,'teach'):'')+(blocked(world,s,'show')&&blocked(world,s,'show')!==blocked(world,s,'teach')?' '+blocked(world,s,'show'):'')),s);
  }
  if(inquiry||deferred||incompleteQuote||type==='question'||text.includes('?'))return tag(say(options(s)+' Nothing has been chosen.'),s);
  const reason=blocked(world,s,route);
  if(reason)return tag(say(reason),s);
  s.lanternLesson=route;
  s.stats.energy-=cost;
  let trustGained=0;
  if(route==='teach'){
    s.relationships??=[];
    let rel=s.relationships.find(r=>r.name==='Guard Jae');
    if(!rel)s.relationships.push(rel={name:'Guard Jae',trust:0});
    trustGained=Math.min(1,Math.max(0,5-rel.trust));rel.trust+=trustGained;
  }else{
    s.stats.qi-=qiCost;s.stats.reputation++;
  }
  s.npcKnowledge??={};
  s.npcKnowledge['Guard Jae']=[...new Set([...(s.npcKnowledge['Guard Jae']??[]),knowledge[route]])];
  s.lanternLessonReward={trustGained,reputationGained:route==='show'?1:0};
  const element=rootProfile(world,s).elements.join(' and ');
  const detail={
    Metal:'A thin note rings from the lantern’s metal handle, while the flame stays steady and the frame remains cool.',
    Earth:'The grains of dust around the lantern base settle evenly, keeping its frame steady without forcing the flame.',
    Fire:'A thread of flame warms the lantern without touching its wick.',
    Wood:'Green strands curl around the handle and then unwind.',
    'Fire and Water':'A bead of steam gathers above the wick and disappears.',
    Void:'The space around the lantern dims for one breath and brightens again.',
  }[element];
  return tag(act(route==='teach'
    ? 'You count each breath aloud. Jae follows until the lantern stops shaking. “I can use that at the gate tonight.” He gives back the lantern, careful to let your hands find the handle first. '+(trustGained?'+1 Jae trust':'Jae trust unchanged')+'; 2 energy spent.'
    : 'You guide '+element+' Qi into the practice ring. '+detail+' Jae notices where you stopped, and calls over the other guards to see the unmarked frame. +1 sect reputation; 8 Qi and 2 energy spent.'),s);
}
