import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

const isNeon = world => world.id === 'n' && world.authored;
const say = narration => ({narration, resolved: false});
const sign = 'Sign the camera discrepancy report';
const wait = 'Keep the camera discrepancy private';

export function neonOpening(world) {
  if (!isNeon(world)) return;
  return 'Officer Pike has filled in every box on the incident report except one: whether the camera feed was live. His name is already printed at the bottom.\n\n' +
    '“I signed off on those cameras last week,” he says. “Quill Dynamics pays for half this precinct. If the feed’s wrong, I need to know exactly how wrong.” He slides the report toward you, then takes his hand off it.\n\n' +
    'Behind the tape, the tenant’s coffee has gone cold. The footage shows nobody entering or leaving. You can check the footage yourself before you put your name on anything.';
}

const shareBadge='Share the badge log with Pike', keepBadge='Keep the badge log private';
export function neonChoices(world, state) {
  if(!isNeon(world)||state.location!=='scene'||state.ending)return [];
  return [
    ...(state.discovered.includes('n1')&&!state.neonReport&&!state.sceneEvents.includes('seal')?[sign,wait]:[]),
    ...(state.discovered.includes('n3')&&!state.neonBadgePlan?[shareBadge,keepBadge]:[]),
    ...(state.discovered.includes('n3')?['Ask Pike about the badge log']:[]),
  ];
}

const pikeName = '(?:officer )?pike';
const quillName = '(?:(?:dr\\.?|doctor) )?(?:mara )?quill';
const proof = '(?:the |my )?(?:evidence|proof|recorder|logs|case file)';
const handoff = new RegExp('^(?:hand|give|bring|take|turn over|turn in) '+proof+' to '+pikeName+'$|'+
  '^(?:hand|give|bring) '+pikeName+' '+proof+'$');
const confrontation = new RegExp('^confront '+quillName+'(?: with '+proof+')?$');
const closeWords = /\b(?:confront|hand|give|bring|take|turn over|turn in)\b/;
const closePeople = /\b(?:pike|quill)\b/;
const normalizeCommand = text => text.trim().replace(/[.! ]+$/, '');

export function neonEndingChoice(intent) {
  const {text,type}=intent;
  if (intent.deferred || ['question','advice','help','meta','stats'].includes(type) || text.includes('?') ||
      /\b(?:not|never|if|unless|maybe|or|before|after|then|without)\b/.test(text)) return;
  const command=normalizeCommand(text);
  if (handoff.test(command)) return 'police';
  if (confrontation.test(command)) return 'confront';
}

function closeAdvice(state) {
  const record = state.neonReport==='signed' ? ' The first clock comparison is already on file with dispatch.' :
    state.neonReport==='private' ? ' You left the first report blank, so the recorder and your statement matter.' : '';
  return 'Hand the evidence to Pike at the crime scene if you want him to make the arrest and file the case. Confront Quill in the tower lobby if you want witnesses to see the proof for themselves.'+
    record+' Nothing has been handed over yet.';
}

function asksAboutReport(text) {
  const question = text.includes('?') || /^(?:should|could|can|what if|what happens if|ask)\b/.test(text);
  if (!question) return false;
  const subject = text.replace(/[.!? ]+$/, '').replace(
    /^(?:ask (?:officer )?pike (?:whether|if) (?:i|we) should |(?:should|can|could) (?:i|we) |what (?:happens )?if (?:i|we) )/, '');
  return /^(?:sign|co-sign) (?:the )?(?:camera discrepancy )?report(?: or keep (?:it|the report) private)?$|^keep (?:the camera discrepancy|the report) private$/.test(subject);
}

function reportAdvice(state) {
  if (state.neonReport === 'signed') return 'Dispatch already has your signed copy. You can still decide where the rest of the evidence goes.';
  if (state.neonReport === 'private') return 'You already chose to leave that box blank. You can still bring Pike the full evidence when the case is ready.';
  if (state.sceneEvents.includes('seal')) return 'The first report is closed now. You can still use the clock comparison to finish the case.';
  if (!state.discovered.includes('n1')) return 'Check the footage first. Until you compare the clocks, there’s nothing to sign.';
  const where = state.location==='scene' ? '' : 'Pike is back at Crime Scene 14. ';
  return where+'Sign and Pike sends a copy to dispatch with both your names. Leave it blank and you keep the clock comparison to yourself. Neither choice closes the case. Nothing was signed just now.';
}

const pike='Officer Pike', quill='Dr. Mara Quill';
const clueMeaning={
  n1:'The clock mismatch means the “live” video was actually a recording. The picture of an empty doorway cannot prove nobody left. The room itself may reveal another route.',
  n2:'Fresh scratches and disinfectant point to someone using the duct as an exit. That explains a possible way out without using the door, not who used it. Check the elevator access logs.',
  n3:'The badge was used an hour before Quill says she left the lab. Her account and the access record do not agree. A badge can be borrowed, so this alone does not prove who used it.',
  n4:'The recorder holds the same empty footage and Quill’s fingerprints. Together with the access log and the duct marks, it connects Quill to the staged camera feed. You still choose how to close the case.'
};
const tag=(state,topic,speaker=null)=>({story:'neon',place:state.location,topic,speaker});
const contextual=(state,topic,speaker,narration)=>({...say(narration),dialogueContext:tag(state,topic,speaker)});
const pikeSpeech=/^(?:“The screen says ‘LIVE,’” Pike says|Pike (?:lowers his voice|taps the dispatch receipt|looks at the empty box)|You leave the box blank\. Pike reaches|You write “forty minutes” in the empty box)/;
const quillSpeech=/^(?:Quill (?:looks toward the elevator|straightens her coat|adjusts the strap)|The entry you found says 22:10|Quill’s voice loses|“The building has access records,” Quill says|“I’m asking who handled the device,” Quill says|You haven’t (?:checked the elevator logs|found a recorder)\. Quill)/;
const neutralPeek=/^(?:(?:show|check|list) (?:me )?(?:my |the )?(?:stats|inventory|quests)|what am i carrying)[.!? ]*$/;
function recentTopic(world,state,turns){
  for(let i=turns.length-1,seen=0;i>=1&&seen<5;i-=2,seen++){
    const gm=turns[i],player=turns[i-1];
    if(gm?.who!=='gm'||player?.who!=='player')break;
    const t=gm.dialogueContext;
    if(t?.story==='neon'&&t.place===state.location&&
       (clueMeaning[t.topic]&&state.discovered.includes(t.topic)||
        t.speaker===pike&&state.location==='scene'&&['cameras','duct','report','badge-log'].includes(t.topic)||
        t.speaker===quill&&state.location==='lobby'&&['badge','recorder','alibi'].includes(t.topic)))return t;
    for(const id of state.discovered){
      const clue=world.clues[id],body=state.clues[state.discovered.indexOf(id)];
      if(clue?.at===state.location&&body&&gm.text.startsWith('**'+clue.title+'**\n\n'+body+'\n\n'))return tag(state,id);
    }
    // Old saves lack tagged speech. Match only actual authored replies, not player claims.
    if(state.location==='scene'&&state.conversation?.person===pike&&pikeSpeech.test(gm.text))
      return tag(state,/dispatch receipt|empty box|leave the box blank/.test(gm.text)?'report':'cameras',pike);
    if(state.location==='lobby'&&state.conversation?.person===quill&&quillSpeech.test(gm.text))
      return tag(state,state.conversation.quillTopic??'alibi',quill);
    const raw=player.text.normalize('NFKC').toLowerCase().trim();
    if(neutralPeek.test(raw)||gm.text==='Do you mean Quill or Pike? Name the person you want to question.')continue;
    break;
  }
  return null;
}

const badgeStatus=state=>(state.neonBadgePlan==='shared'?'You shared the badge log with Pike. He has a separate 22:10 note, not a dispatch copy or the recorder.':
  state.neonBadgePlan==='private'?'You kept the badge log private before the final decision.':
    'You haven’t decided whether to brief Pike on the badge log.')+
  ' The earlier camera report is a separate choice.'+(state.ending?' The case has ended; the original decision is unchanged.':'');
const badgeAction=/^(?:(?:share|show) (?:the |my )?(?:badge log|elevator log|access log) (?:with|to) (?:officer )?pike|brief (?:officer )?pike (?:on|about) (?:the |my )?(?:badge log|elevator log|access log))$/;
const privateBadge=/^keep (?:the |my )?(?:badge log|elevator log|access log) private$/;
const badgeQuestion=/^(?:(?:should|can|could) i |what (?:if|happens if) i )?(?:(?:share|show) (?:the |my )?(?:badge log|elevator log|access log) (?:with|to) (?:officer )?pike|brief (?:officer )?pike (?:on|about) (?:the |my )?(?:badge log|elevator log|access log)|keep (?:the |my )?(?:badge log|elevator log|access log) private)[.!? ]*$/;
function badgeConversation(state,follow=false){
  if(state.location!=='scene')return say('Pike is back at Crime Scene 14.');
  focusCharacter(state,pike);
  return contextual(state,'badge-log',pike,state.neonBadgePlan==='shared'?
    (follow?'Pike taps the page. “A badge doesn’t prove a face. If I write a time beside a person’s name, I need something that connects the two.”':
      'Pike turns over his little notebook. “22:10, Elevator 2. That’s the time you showed me. It doesn’t establish who used the badge.”'):
    'Pike closes his notebook. “I haven’t seen the elevator log. If you find something you want me to know, bring it here. The first camera report is a different record.”');
}
function resolveBadgePlan(state,intent,move){
  const {text,type}=intent,clean=text.trim().replace(/[.!? ]+$/,'');
  if(/^(?:review|show) (?:my |the )?badge log decision[.!? ]*$/.test(text))return say(badgeStatus(state));
  const plan=badgeAction.test(clean)?'shared':privateBadge.test(clean)?'private':null;
  const question=badgeQuestion.test(text)&&(text.includes('?')||['question','advice'].includes(type)||/^(?:should|can|could|what)\b/.test(text));
  if(!plan&&!question)return;
  if(state.ending)return say('The case has ended. '+badgeStatus(state)+' Nothing was changed.');
  if(!state.discovered.includes('n3'))return say('You need to find the elevator log first. Nothing was shared.');
  if(state.location!=='scene')return say('Pike is back at Crime Scene 14. Nothing was shared.');
  if(state.neonBadgePlan)return say('You already chose how to handle that log. '+badgeStatus(state));
  if(question)return say('Share only the badge log and Pike can make a separate note of the timestamp. Keep it private and he won’t have that finding yet. Neither changes the camera report or closes the case. Nothing was shared.');
  if(intent.deferred||intent.incompleteQuote||['question','advice','help','meta','stats','plan'].includes(type))
    return say('Send the badge log choice as a separate action. Nothing was shared.');
  state.neonBadgePlan=plan;focusCharacter(state,pike);
  if(plan==='shared')state.npcKnowledge[pike]=[...new Set([...(state.npcKnowledge[pike]??[]),'n3'])];
  const line=plan==='shared'?'Pike writes 22:10 in his own notebook beside Elevator 2. “That gives me a time to check, not a person to arrest. I’ll keep this separate from the first report.” You hold on to the evidence.':
    'You close your notebook without showing Pike the badge log. “All right,” he says. “I’ll wait until you decide what to bring me.” Your earlier camera report is unchanged.';
  return {...move(line),dialogueContext:tag(state,'badge-log',pike)};
}

export function resolveNeonOpening(world, state, intent, move, turns=[]) {
  const {text,type}=intent;
  if (!isNeon(world)) return;
  const badge=resolveBadgePlan(state,intent,move);
  if(badge)return badge;
  if(state.ending)return;
  if (asksAboutReport(text)) return say(reportAdvice(state));
  const clean = normalizeCommand(text);
  const addressedClarification=/^ask (?:officer )?pike (?:what (?:does |did )?(?:this|that|it) mean(?:s)?|to explain (?:this|that|it))[.!? ]*$/.test(text);
  const short=addressedClarification||shortFollowup(text)||/^(?:ask (?:him |her |them )?)?what (?:does this mean|this means)[.!? ]*$/.test(text)||/^(?:ask (?:him |her |them )?(?:how|what)|how so|how|tell me more)[.!? ]*$/.test(text);
  const prior=short?recentTopic(world,state,turns):null;
  if(short){
    if(intent.deferred||intent.incompleteQuote)return say('Ask the follow-up on its own. No action taken.');
    if(!prior)return say('Which part do you mean? Name the clue you want explained, or ask Pike or Quill about a specific topic.');
    // An examined clue supersedes the previous spoken topic, but the local
    // officer is still available. Explain the finding without silently sharing
    // private evidence or making a report decision.
    if(clueMeaning[prior.topic]&&state.location==='scene'&&
      ['n1','n2'].includes(prior.topic)&&(addressedClarification||/^ask him\b/.test(text)&&state.conversation?.person===pike)){
      if(addressedClarification)focusCharacter(state,pike);
      return contextual(state,prior.topic,null,clueMeaning[prior.topic]+
        ' Pike says, “Follow what you can verify, not what the screen claims.” You have not handed him anything just now.');
    }
    if(addressedClarification&&state.location!=='scene')return say('Officer Pike is at the crime scene.');
    if((/^ask him\b/.test(text)&&prior.speaker!==pike)||(/^ask her\b/.test(text)&&prior.speaker!==quill))
      return say(prior.speaker?'Do you mean Quill or Pike? Name the person you want to question.':'Name the person you want to ask. The clue itself can be explained with “What does that mean?”');
    if(prior.topic==='badge-log'&&prior.speaker===pike)return badgeConversation(state,true);
    if(clueMeaning[prior.topic])return contextual(state,prior.topic,null,clueMeaning[prior.topic]);
  }
  const evidenceReady=state.discovered.includes('n4');
  const routeQuestion=(['question','advice'].includes(type) || text.includes('?')) &&
    (closeWords.test(text) && closePeople.test(text) || /\b(?:solve the case|end the case|what should i do next|what are my options)\b/.test(text));
  if (evidenceReady && routeQuestion) return say(closeAdvice(state));
  const endingAction=neonEndingChoice(intent);
  if (!evidenceReady && endingAction) return say('Finish collecting the evidence first. The journal has your next lead.');
  if (evidenceReady && !endingAction && /^(?:hand|give|bring|take|turn over|turn in|confront)\b/.test(clean) &&
      closePeople.test(clean)) return say('Nothing was handed over or agreed. Name the evidence and who should receive it, or choose one of the case endings below.');
  const choice = /^(?:sign|co-sign) (?:the )?(?:camera discrepancy report|report)$/.test(clean) ? 'signed'
    : /^(?:keep the camera discrepancy private|keep the report private)$/.test(clean) ? 'private' : null;
  if (choice) {
    if (intent.deferred || intent.incompleteQuote) return say('Choose one instruction at a time. Nothing has been signed or left private just now.');
    if (state.location !== 'scene') return say('The report is with Pike at the crime scene.');
    if (state.neonReport) return say(state.neonReport === 'signed'
      ? 'You and Pike have already filed the report.' : 'You already chose to keep that finding out of the report.');
    if (!state.discovered.includes('n1')) return say('Check the footage before you decide what goes in the report.');
    if (state.sceneEvents.includes('seal')) return say('The seal has been lifted and the first report is closed. You can still finish the case.');
    state.neonReport = choice;
    focusCharacter(state, 'Officer Pike');
    if (choice === 'private') return {...move('You leave the box blank. Pike reaches for his pen, then puts it down. “All right. But if they ask, I’m not saying we checked it.” Only you have the clock comparison.'),dialogueContext:tag(state,'report',pike)};
    const officer = state.relationships.find(r => r.name === 'Officer Pike');
    if (officer) officer.trust += 1;
    state.npcKnowledge['Officer Pike'] = [...new Set([...(state.npcKnowledge['Officer Pike'] ?? []), 'n1'])];
    return {...move('You write “forty minutes” in the empty box and sign beside it. Pike reads it twice. Then he adds his initials and sends a copy to dispatch. There’s a record now that neither of you can quietly take back.'),dialogueContext:tag(state,'report',pike)};
  }

  // Quill is a suspect, not a clue dispenser. Her answers depend on earned evidence.
  const namedQuill = new RegExp('^(?:ask|question|talk to|speak to|greet|hello|hi) (?:the )?'+quillName+'\\b').test(text);
  const focusedQuill=state.conversation?.person==='Dr. Mara Quill';
  const quillFollow=short && prior?.speaker===quill &&
    !/\b(?:pike|officer|cop)\b/.test(text);
  if ((focusedQuill && /^ask him\b/.test(text)) ||
      (state.conversation?.person==='Officer Pike' && /^ask her\b/.test(text)))
    return say('Do you mean Quill or Pike? Name the person you want to question.');
  if (namedQuill || quillFollow) {
    if (state.location!=='lobby') return say('Dr. Mara Quill is in the Tower Lobby.');
    if (namedQuill && /\b(?:quill (?:and|or) (?:officer )?pike)\b/.test(text)) return say('Name one person to question first.');
    focusCharacter(state,'Dr. Mara Quill');
    const topic = /\b(?:recorder|fingerprints|device|loop)\b/.test(text) ? 'recorder'
      : /\b(?:badge|elevator|access log)\b/.test(text) ? 'badge'
      : /\b(?:alibi|lab|night|where)\b/.test(text) ? 'alibi'
      : quillFollow ? prior.topic : 'alibi';
    state.conversation.quillTopic=topic;
    if (topic==='badge') {
      if (!state.discovered.includes('n3')) return contextual(state,topic,quill,'You haven’t checked the elevator logs. Quill adjusts the strap on her badge. “My staff use that elevator all the time.”');
      return contextual(state,topic,quill,quillFollow
        ? 'Quill looks toward the elevator. “A badge is not a person, Detective. If you’re going to accuse me, you’ll need more than a swipe.”'
        : 'The entry you found says 22:10. Quill studies the elevator doors. “The log records a badge number. It doesn’t record a face.”');
    }
    if (topic==='recorder') {
      if (!state.discovered.includes('n4')) return contextual(state,topic,quill,'You haven’t found a recorder. Quill folds her arms. “I won’t guess at what equipment you mean.”');
      return contextual(state,topic,quill,quillFollow
        ? '“I’m asking who handled the device,” Quill says. “That’s not a confession.” She steps away from the security desk.'
        : 'Quill’s voice loses its practiced warmth. “Where was it found? Who touched it? I want the chain of custody before anyone starts making claims.” You still hold the evidence.');
    }
    return contextual(state,topic,quill,quillFollow
      ? '“The building has access records,” Quill says. “Ask security for them. I’m not the one who decides what gets logged.”'
      : 'Quill straightens her coat. “I was in the lab all night. You can ask me about the cameras, but I design systems. I don’t watch tenants.”');
  }

  const active = state.conversation?.person === 'Officer Pike';
  const named = /^(?:ask|question|talk to|speak to|greet|hello|hi)(?: the)?(?: officer)? pike\b|^(?:ask|question|talk to)(?: the)? officer\b(?! pike)/.test(text);
  const follow = short && prior?.speaker===pike &&
    !/\b(?:quill|mara|doctor)\b/.test(text);
  if (!named && !follow) return;
  if (type === 'help' || type === 'meta') return;
  if (state.location !== 'scene') return say('Officer Pike is at the crime scene.');
  focusCharacter(state, pike);
  if(/\b(?:badge log|access log|elevator log|badge|elevator)\b/.test(text))return badgeConversation(state);
  const topic=/\b(?:duct|vent|hatch|scratches|ceiling)\b/.test(text)?'duct'
    : /\b(?:report|sign|dispatch)\b/.test(text)?'report'
    : follow?prior.topic:'cameras';
  const speak=narration=>contextual(state,topic,pike,narration);
  if(topic==='duct'){
    if(!state.discovered.includes('n2'))return speak('Pike studies the ceiling. “We haven’t examined the duct hatch. Check it before we say anyone got out that way.”');
    return speak(follow?'Pike says, “A smear and fresh scratches tell us someone used the duct. The access logs might tell us who could reach it.”'
      :'Pike looks up at the duct hatch. “That’s another way out. The door camera doesn’t cover it. Check who could reach the service area.”');
  }
  if(topic==='cameras'&&state.discovered.includes('n1')&& /\b(?:camera|cameras|footage|feed|clock|recording)\b/.test(text)){
    const context=state.neonReport==='signed'?'Pike taps the dispatch receipt. “We have that comparison on record.”':
      state.neonReport==='private'?'Pike waits beside the blank report. You have not shown him your private clock comparison.':
      'Pike looks at the monitor. “If the feed is a recording, what matters is what it can actually prove.” The clock comparison is still yours to share or keep.';
    return contextual(state,'n1',null,clueMeaning.n1+' '+context);
  }
  if (state.neonReport === 'signed') return contextual(state,'report',pike,'Pike taps the dispatch receipt. “Your name and mine. If someone changes the report here, dispatch still has the original.”');
  if (state.neonReport === 'private') return contextual(state,'report',pike,'Pike looks at the empty box. “When you have enough to put it all together, come back. Until then I’ll leave that blank.”');
  if (follow || /\b(?:why|report|sign|quill dynamics)\b/.test(text)) return speak('Pike lowers his voice. “One complaint against the camera contract already disappeared. I don’t want to put another guess on paper. A time stamp we can check? That’s different.”');
  return speak('“The screen says ‘LIVE,’” Pike says. “That’s a label, not a test.” He turns the monitor so you can see the clock for yourself.');

}

export function neonEnding(world, state, id) {
  if (!isNeon(world)) return '';
  const parts=[];
  if(state.neonReport === 'signed')parts.push(id === 'police'
    ? 'Pike attaches the dispatch copy to the case. “They can go after my camera inspection,” he says. “They can’t say we changed the timeline after the arrest.”'
    : 'When tower security tries to clear the desk, Pike holds up the dispatch receipt. The original clock comparison is already on record. They leave the recorder where it is.');
  if(state.neonReport === 'private')parts.push(id === 'police'
    ? 'Pike reads your clock comparison for the first time. “I can file this now,” he says. The case goes through, but the first report will always have that box blank.'
    : 'The onlookers see the recorder. There’s no dispatch copy of your first finding, so you stay to give your own statement before anyone can reduce the night to a rumor.');
  if(state.neonBadgePlan==='shared')parts.push(id==='police'
    ? 'Pike sets his earlier 22:10 note beside the recorder evidence. “Now I can connect the time to the rest of the case.”'
    : 'Pike opens his 22:10 note while the witnesses listen. He can confirm what you told him earlier, separately from the recorder itself.');
  if(state.neonBadgePlan==='private')parts.push(id==='police'
    ? 'Pike reads the badge log you kept private as part of the final evidence. He records it now, not earlier.'
    : 'You read the badge log you kept private for the witnesses. Pike cannot vouch for an earlier briefing because you never gave him one.');
  return parts.join('\n\n');
}
