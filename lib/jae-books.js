// A small optional storylet: Jae's reason for taking the watch matters after
// the murder is prevented. Neither route buys anything or changes the mystery.
import {shortFollowup} from './follow-up.js';
const title='Jae’s schoolbooks';
export const askJaeBooks='Ask Jae about his sister’s books';
const fee='Help Jae file a watch fee claim', books='Help Jae find used schoolbooks';
const past=s=>s.quests.some(q=>q.title==='The chamber beneath the plaza'&&q.status==='completed');
const done=s=>s.jaeBooks==='fee'||s.jaeBooks==='books';
const tag={world:'h',speaker:'Guard Jae',topic:'schoolbooks'};
const say=narration=>({narration,resolved:false});
const local=(narration,resolved=false)=>({narration,resolved,dialogueContext:tag});
const summaries={
  fee:'Jae filed a signed claim for the original watch fee. The clerk gave him a receipt; the claim has not been paid yet.',
  books:'Jae arranged to borrow used primers from a senior guard. His sister can start school without waiting for the disputed fee.',
};
const options='Help Jae file a watch fee claim, or help him find used schoolbooks. Either takes one story turn and uses no gold, Qi or energy. Jae decides what happens with his own money.';
const open=s=>!s.chapterTwo?.ending&&!s.chapterThree;
const blocked=(w,s)=>!past(s)?'Resolve the third-bell threat first.':
  !open(s)?'The Chapter II hearing is over. This optional moment has passed.':
  s.location!==w.setting?'Jae is at the Testing Plaza.':
  s.stats.hp<=0?'Recover HP first.':
  (s.prismOffer&&s.progression.level===3)||(s.chamberTrialOffered&&s.progression.level===6)?'Finish the pending trial choice first.':null;
export function jaeBooksPanel(world,s){
  if(world.id!=='h'||!past(s))return;
  const completed=done(s), reason=blocked(world,s);
  return {title,summary:completed?summaries[s.jaeBooks]:reason??options,
    options:completed?(s.location===world.setting?[askJaeBooks]:[]):reason?[]:[askJaeBooks,fee,books],completed};
}
export const jaeBooksCheckIn=s=>s.jaeBooks==='fee'?'Jae taps his stamped receipt. “I kept a copy. They still owe me, but now they can’t say I never asked.”':
  s.jaeBooks==='books'?'Jae grins. “She complained the primers already have someone else’s notes in them. Then she started copying the good ones.”':null;
export const jaeBooksLetter=s=>s.jaeBooks==='fee'?' Jae adds a stamped copy of his wage claim to the envelope. “Not the answer yet. Just proof they heard me.”':
  s.jaeBooks==='books'?' Jae has tucked a scrap of paper into the envelope. His sister has written her name in a careful row of letters.': '';
export const jaeBooksHearing=s=>s.jaeBooks==='fee'?' Outside the hearing Jae keeps his wage receipt separate from the case records. “I’ll take this to the clerk,” he says. “Not everything needs a council hearing.”':
  s.jaeBooks==='books'?' On your way out, Jae waves a borrowed primer from the guard post. “She’s read half of it already. I’m taking the next one home.”':'';
const routeFor=cmd=>/^(?:help (?:guard )?jae (?:file|submit) (?:a |his |the )?watch fee claim|file (?:a |the )?watch fee claim with (?:guard )?jae)$/.test(cmd)?'fee':
  /^(?:help (?:guard )?jae (?:find|borrow|get) (?:some )?used (?:school ?books|primers)|find used (?:school ?books|primers) for (?:guard )?jae)$/.test(cmd)?'books':null;
const ask=/^(?:(?:what happened to (?:guard )?jae's (?:sister's )?|did (?:guard )?jae's sister get (?:her |the )?)(?:school ?books|books|primers)|ask (?:guard )?jae (?:if|whether) (?:his sister (?:got|has|received) (?:her|the) (?:school ?books|books|primers)|he (?:got|was) paid)|(?:ask|talk to|speak to) (?:guard )?jae (?:about|how (?:are|is)) (?:his sister's |the |his )?(?:school ?books|books|primers|watch fee|wage claim)|(?:how (?:are|is|did) (?:guard )?jae(?:'s sister's|'s)? (?:school ?books|books|primers|watch fee|wage claim)(?: turn out| coming along)?))$/;
export function resolveJaeBooks(world,s,intent,turns=[]){
  if(world.id!=='h'||intent.incompleteQuote||intent.plan)return;
  const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
  const route=routeFor(cmd);
  const named=ask.test(cmd);
  const recent=turns.at(-1)?.who==='gm'&&turns.at(-1)?.dialogueContext;
  const follow=recent?.world==='h'&&recent.speaker==='Guard Jae'&&recent.topic==='schoolbooks'&&
    (shortFollowup(cmd)||/^(?:how|how so|tell me more|ask him how|ask him if he got paid|did he get paid|did she get her books)$/.test(cmd));
  const mentions=/\bjae\b/.test(cmd)&&/\b(?:watch fee|wage claim|school ?books|primers|books)\b/.test(cmd)&&
    /^(?:(?:can|could|would|should) (?:i|we) |(?:don't|do not|never) |what (?:would|will|happens) if (?:i|we) )?(?:help|file|submit|find|pay|give|buy|borrow|get)\b/.test(cmd);
  if(!route&&!named&&!follow&&!mentions)return;
  if(!past(s)){
    if(named)return; // The opening motive remains available before the report.
    return say('Resolve the third-bell threat first. No books, money or claim changed.');
  }
  if(s.location!==world.setting)return say('Jae is at the Testing Plaza. No choice made.');
  if(done(s)){
    if(named||follow){s.conversation={person:'Guard Jae'};return local(jaeBooksCheckIn(s)+' '+summaries[s.jaeBooks]);}
    return say('You already helped Jae. '+summaries[s.jaeBooks]+' No further reward or cost.');
  }
  const reason=blocked(world,s);
  if(reason)return say(reason+' No choice made.');
  if(named||follow){
    if(intent.deferred)return say('Ask Jae one thing at a time. Nothing was chosen.');
    s.conversation={person:'Guard Jae'};
    return local(follow?'“The fee was for turning up,” Jae says. “They took me off the watch after I arrived. I can file a claim, or get her used books while they argue over it.” '+options:
      'Jae is folding his old duty slip around a list of schoolbooks. “She starts next week. The clerk says I didn’t finish the shift, so they won’t pay me. I could ask for a signed decision, or borrow primers from the senior guards.” '+options);
  }
  if(!route||intent.deferred||intent.text.includes('?')||['question','advice','help','plan'].includes(intent.type))
    return say(options+' Nothing was chosen. No gold spent.');
  s.jaeBooks=route;
  let rel=s.relationships.find(r=>r.name==='Guard Jae');
  if(!rel)s.relationships.push(rel={name:'Guard Jae',trust:0});
  const gain=Math.min(1,Math.max(0,5-rel.trust));rel.trust+=gain;
  s.npcKnowledge['Guard Jae']=[...new Set([...(s.npcKnowledge['Guard Jae']??[]),'schoolbooks:'+route])];
  s.conversation={person:'Guard Jae'};
  return local(route==='fee'
    ? 'You walk with Jae to the duty clerk. Jae explains the posting himself. The clerk stamps the duplicate claim and hands it back, without promising payment. Jae folds it around his list. “I’ll keep asking. At least now I have proof I asked.”'+(gain?' +1 Jae trust.':' Jae trusts you already.')
    : 'You help Jae check the secondhand primers at the guard post. He asks a senior guard to lend two, promising to return them at term’s end. He picks up the one with a torn cover. “This one has all the sums worked out. She’ll complain about that.” For the first time today, he laughs.'+(gain?' +1 Jae trust.':' Jae trusts you already.'),true);
}
