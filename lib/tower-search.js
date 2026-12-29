// An optional search agreement; Kade controls his own missing-person notice.
import {shortFollowup} from './follow-up.js';
import {focusCharacter} from './character-memory.js';
const isTower=w=>w.id==='t'&&w.authored;
const kade='Recruit Kade',iri='Warden Iri',title='Kade’s missing sister';
const ask='Ask Kade about the missing-person notice';
const askIri='Ask Iri about Kade’s search';
const notice='Help Kade post a missing-person notice';
const privateNote='Help Kade make a private search note';
const tag={story:'tower-search',speaker:kade};
const summary={
  public:'Kade copied his sister’s spare number onto a notice at the intake desk. Other recruits can leave a lead; no one has confirmed a sighting.',
  private:'Kade made a private search note with the spare number and the landing where you found the marks. He will ask people himself; no sighting is confirmed.'
};
const options='Kade offers two choices: help him post a missing-person notice so other recruits can leave leads, or help him make a private search note so he can ask people himself. Either takes one turn, with no XP or resource cost. Neither reveals your attempt log or proves where she is.';
const blocked=s=>s.ending?'This adventure has ended.':!s.discovered.includes('t3')?'Speak to Warden Iri about the stairwell marks first.':s.location!=='lobby'?'Kade is at the Tower Lobby.':s.stats.hp<=0?'Recover HP first.':'';
export function towerSearchPanel(world,s){
  if(!isTower(world)||!s.discovered.includes('t3'))return;
  const saved=summary[s.kadeSearch],reason=blocked(s);
  return {title,reviewCommand:'Review Kade’s search',summary:saved?(saved+(s.ending?' '+towerSearchEnding(s,s.ending.id):'')):(reason||options),completed:Boolean(saved),
    options:s.ending||s.location!=='lobby'?[]:saved?[ask,askIri]:reason?[]:[ask,notice,privateNote,askIri]};
}
const routeFor=cmd=>/^(?:help (?:recruit )?kade post (?:a |the )?missing[- ]person notice|post (?:a |the )?missing[- ]person notice with (?:recruit )?kade)$/.test(cmd)?'public':
  /^(?:help (?:recruit )?kade make (?:a |the )?private search note|make (?:a |the )?private search note with (?:recruit )?kade)$/.test(cmd)?'private':null;
const statusQuestion=/^(?:any (?:new )?leads|any news|did anyone see her|has anyone seen her|has anyone found her|where is she|which floor (?:did she reach|is she on)|did she reach (?:floor [0-9]+|the (?:second floor|gate))|what do (?:you|we) know about (?:her|your sister|his sister)|is she (?:alive|safe)|what happened to her)$/;
const namedStatus=/^(?:ask|question|talk to|speak to) (?:recruit )?kade (?:about (?:his sister|her whereabouts|new leads|the search progress|any sightings)|(?:if|whether) (?:anyone (?:has seen|saw|found) (?:her|his sister)|his sister (?:is (?:alive|safe)|reached (?:floor [0-9]+|the gate)))|where (?:his sister|she) is|which floor (?:his sister|she) reached|what happened to (?:her|his sister))$/;
const readback=/^(?:review|show|read back|recap) (?:the )?(?:kade(?:'s)? (?:search|missing-person search|search note)|missing-person search)(?: progress| status)?$/;
const peek=/^(?:(?:show|list|check) (?:me )?(?:my |the )?(?:stats|inventory|quests|map|countdown|timer)|what is in (?:my |the )?(?:bag|inventory)|what am i carrying|review (?:the )?(?:kade(?:'s)? search|missing-person search))[.!? ]*$/i;
export function recentTowerDialogue(turns){
  // Only a trusted recent answer, plus bounded read-only checks, can supply "her".
  for(let i=turns.length-1,seen=0;i>=1&&seen<5;i-=2,seen++){
    const gm=turns[i],player=turns[i-1];
    if(gm?.who!=='gm'||player?.who!=='player')break;
    if(gm.dialogueContext?.story===tag.story&&[iri,kade].includes(gm.dialogueContext.speaker))return gm.dialogueContext;
    if(!peek.test(player.text.replace(/[’‘]/g,"'")))break;
  }
  return null;
}
const iriQuestion=/^(?:ask|question|talk to|speak to) (?:the )?(?:warden(?: iri)?|iri) (?:about (?:kade(?:'s)? (?:sister|search|missing sister|missing-person notice|private search note)|(?:his|the) missing sister|(?:the )?(?:missing[- ]person notice|private search note|search progress|intake records))|(?:if|whether) (?:she (?:has seen|saw|knows where) (?:kade(?:'s)? sister|his sister)(?: is)?|anyone (?:has seen|saw|found) (?:kade(?:'s)? sister|his sister|her)|kade(?:'s)? sister (?:is (?:alive|safe)|reached (?:floor [0-9]+|the gate)))|where kade(?:'s)? sister is|what happened to kade(?:'s)? sister)$/;
function iriSearchReply(s,clarify){
  const base=clarify?'Iri turns the intake book toward herself. “An intake entry is not a record of which floor a climber reached. I can’t call someone safe just because their number appears.”':
    'Iri runs her finger down the intake book. “I have no confirmed sighting of Kade’s sister. These records track arrivals, not where every climber went.”';
  if(s.kadeSearch==='public')return base+' “The notice at the desk is public. Let people record firsthand sightings with a floor and time. A rumor is not a match.”';
  if(s.kadeSearch==='private')return base+' “If Kade wants me to compare a note with the register, he can bring it himself. I won’t ask you to read out someone else’s private information.”';
  return base+' “Ask Kade what he wants to do with his spare number. We should not put it on the board without him.”';
}
function searchReview(s){
  const known=s.discovered??[];
  const lines=[summary[s.kadeSearch]??'No missing-person search agreement was recorded.'];
  if(known.includes('t1'))lines.push('The attempt log records your own earlier climbs, not a confirmed sighting of Kade’s sister.');
  if(known.includes('t2'))lines.push('The tally marks are in your handwriting; they do not identify her.');
  if(known.includes('t3'))lines.push('Iri recognized the marks. She did not say where Kade’s sister is.');
  if(known.includes('t4'))lines.push('The hidden door responds to your attempt counter, not to her number.');
  if(s.ending&&s.kadeSearch)lines.push(towerSearchEnding(s,s.ending.id));
  lines.push('Her whereabouts and safety are not confirmed. No action taken.');
  return '**Kade’s search — current record**\n\n'+lines.join('\n\n');
}
function statusReply(s){
  const knowledge=s.npcKnowledge?.[kade]??[];
  return 'Kade holds up the spare number. “No confirmed sighting. I don’t know which floor she reached, or whether she’s safe.” '+
    (s.kadeSearch?summary[s.kadeSearch]:'He has not made a search agreement yet.')+
    (knowledge.includes('t2')?' “The tally marks you described give me somewhere to look, not proof she was there.”':'')+
    (knowledge.includes('attempt-log')?' “Your log records your climbs, not hers.”':'');
}
export function resolveTowerSearch(world,s,intent,move,turns=[]){
  if(!isTower(world))return;
  const cmd=intent.text.replace(/[.!? ]+$/,'');
  const route=routeFor(cmd);
  const mentioned=/\bkade\b/.test(cmd)&&/\b(?:missing[- ]person notice|private search note)\b/.test(cmd);
  const named=/^(?:ask|talk to|speak to) (?:recruit )?kade about (?:the |his |a )?(?:missing[- ]person notice|private search note|search note|search plan)$/.test(cmd);
  const wantsStatus=namedStatus.test(cmd);
  const statusFollow=statusQuestion.test(cmd.replace(/^ask him /,''));
  const review=readback.test(cmd);
  const follow=shortFollowup(cmd)&&!/^ask (?:her|them)\b/.test(cmd)||/^(?:ask him how|how so|did anyone see her|has anyone seen her|any leads)$/.test(cmd);
  const currentIri=iriQuestion.test(cmd);
  const prior=recentTowerDialogue(turns);
  const iriFollow=prior?.speaker===iri&&(shortFollowup(cmd)&&!/^ask (?:him|them)\b/.test(cmd)||statusQuestion.test(cmd.replace(/^ask her /,''))||/^(?:how so|tell me more|ask her how)$/.test(cmd));
  const recent=(follow||statusFollow)&&prior?.speaker===kade?prior:null;
  const current=Boolean(recent);
  if(!route&&!named&&!current&&!mentioned&&!review&&!wantsStatus&&!currentIri&&!iriFollow)return;
  const say=narration=>({narration,resolved:false});
  const reply=(narration,topic='plan')=>({...say(narration),dialogueContext:{...tag,topic}});
  const reason=blocked(s);
  if(review)return say(searchReview(s));
  if(currentIri||iriFollow){
    if(intent.deferred||intent.incompleteQuote)return say('Ask one thing at a time. No search agreement changed.');
    if(s.ending)return say(searchReview(s));
    if(s.location!=='lobby')return say('Warden Iri is at the Tower Lobby. Review Kade’s search for the recorded facts from here. No action taken.');
    focusCharacter(s,iri);
    return {...say(iriSearchReply(s,Boolean(iriFollow&&!currentIri&&!statusQuestion.test(cmd.replace(/^ask her /,''))))+' No action taken.'),dialogueContext:{...tag,speaker:iri,topic:'intake'}};
  }
  if(wantsStatus||current&&(statusFollow||recent.topic==='status')){
    if(intent.deferred||intent.incompleteQuote)return say('Ask one thing at a time. No search agreement changed.');
    if(s.ending)return say(searchReview(s));
    if(s.location!=='lobby')return say('Kade is at the Tower Lobby. Review Kade’s search for the recorded facts from here. No action taken.');
    return reply(current&&!statusFollow&&!wantsStatus
      ? 'Kade says, “I have her spare number, not a witness. It doesn’t prove she climbed a particular floor. Until someone can tell me what they saw, I won’t call her safe or lost.” '+(s.kadeSearch?summary[s.kadeSearch]:'He turns the number over. “When the summons came, she told me to put the kettle on. I was still waiting when it went cold.” No search agreement has been made yet.')
      : statusReply(s),'status');
  }
  if(s.ending)return say('The story has ended. '+(summary[s.kadeSearch]??'No missing-person search agreement was recorded.'));
  if(!s.discovered.includes('t3')||s.location!=='lobby')return say(reason+' No search agreement changed.');
  if(named||current) {
    if(intent.deferred||intent.incompleteQuote)return say('Ask one thing at a time. No search agreement changed.');
    if(s.kadeSearch)return reply((s.kadeSearch==='public'
      ? 'Kade points to the empty space below the notice. “I asked them to leave a floor and the time they saw her. I don’t want guesses passed off as news.”'
      : 'Kade taps the folded paper in his pocket. “I can ask without putting her number where everyone can see it. No one’s told me where she reached yet.”')+' '+summary[s.kadeSearch]);
    return reply(current?'“I only have her number,” Kade says. “A public notice might reach someone I don’t know, but I don’t want a rumor about her becoming a fact.” '+options:
      'Kade unfolds the spare number. “Iri keeps records, but not every recruit comes back to the desk. I could put up a notice or keep a note and ask around myself.” '+options);
  }
  if(s.kadeSearch)return say('Kade already made his search agreement. '+summary[s.kadeSearch]+' No further time spent.');
  if(!route||intent.deferred||intent.incompleteQuote||intent.plan||intent.text.includes('?')||['question','advice','help','plan'].includes(intent.type))
    return say(options+' No choice made.');
  if(reason)return say(reason+' No choice made.');
  s.kadeSearch=route;
  s.npcKnowledge[kade]=[...new Set([...(s.npcKnowledge[kade]??[]),'search:'+route])];
  focusCharacter(s,kade);
  const result=move(route==='public'
    ? 'Kade copies the spare number himself and pins the notice at the intake desk. “A floor and a time,” he adds to the bottom. “Not a story you heard from somebody else.” He keeps the original number in his pocket. No sighting confirmed.'
    : 'Kade copies the spare number onto a folded search note and sketches the landing. He tucks it behind the original number. “I’ll ask people one at a time. If someone saw her, I want to hear it from them.” No sighting confirmed.');
  return {...result,dialogueContext:{...tag,topic:'plan'}};
}
export function towerSearchEnding(s,id){
  if(s.kadeSearch==='public')return id==='door'
    ? 'At the intake desk, two recruits have copied Kade’s notice. They agree to record any firsthand sightings, not guesses.'
    : 'Iri agrees to leave Kade’s missing-person notice at the intake desk for returning climbers. There is still no confirmed sighting.';
  if(s.kadeSearch==='private')return id==='door'
    ? 'Kade keeps his folded search note with him. He will ask anyone who returns from the landing.'
    : 'Iri offers to check Kade’s private search note against the intake records without posting his sister’s number. No match has been confirmed.';
  return '';
}
