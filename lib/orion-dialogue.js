import {orionSystemsChoices,resolveOrionSystems,orionSystemsSummary} from './orion-systems.js';
import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

const isOrion = world => world.id === 's' && world.authored;
const say = narration => ({narration, resolved: false});
const eun = 'Navigator Eun';
const horizon = 'HORIZON';
const shareWarning = 'Share the warning with Eun';
const heardWarning = 'heard-the-warning';
const briefed = state => state.npcKnowledge?.[eun]?.includes(heardWarning);
const hasTablet=state=>state.inventory.some(i=>i.name==='Survey Tablet'&&Number.isSafeInteger(i.qty)&&i.qty>0);
const archiveOption='Save findings to the survey tablet';
const homeAsk='Ask Eun about her message home';
const homeVoice='Help Eun record a message home';
const homeLetter='Give Eun time to write a private letter';
const homeSummary={
  voice:'Eun recorded a personal voice message for her brother. It stays in her own offline recorder until she decides to send it.',
  letter:'Eun wrote a private letter to her brother and folded it into her flight notebook. She has not shared its contents.',
};
const homeOptions='Help Eun record a message home, or give Eun time to write a private letter. Either takes one turn, no resources or XP. She decides whether to send it later; nothing is transmitted now.';
const homeAvailable=s=>s.location==='bridge'&&s.discovered.includes('s3')&&!s.ending&&s.stats.hp>0;

const tabletRecords=(world,state)=>state.discovered.flatMap((id,i)=>
  world.clues[id]&&typeof state.clues[i]==='string'&&state.clues[i]?
    [{id,title:world.clues[id].title,text:state.clues[i]}]:[]);
const complete=records=>['s1','s2','s3','s4'].every(id=>records.some(r=>r.id===id));
const archive=state=>Array.isArray(state.orionTabletArchive)?state.orionTabletArchive:[];
const formatRecords=records=>records.map((r,i)=>(i+1)+'. **'+r.title+'** — '+r.text).join('\n\n');

function resolveTablet(world,state,{text,type,deferred,incompleteQuote},move){
  const cmd=text.trim().replace(/[.!? ]+$/,'');
  const device='(?:(?:my|our|the) )?(?:survey )?tablet';
  const readCommand=cmd.replace(/^(?:can|could|how (?:can|do)) (?:i|we) /,'');
  const reading=new RegExp('^(?:(?:use|open|check|inspect|look at|review|read|show) '+device+'(?: (?:log|records|findings|evidence))?|what(?:\'s| is) (?:on|in) '+device+'(?: log)?|what does '+device+' say|'+device+' log)$').test(readCommand);
  const saved=new RegExp('^(?:(?:show|read|review|check|open) '+device+' (?:archive|backup)|(?:show|read|review) (?:my |the )?tablet (?:archive|backup)|what(?:\'s| is) (?:in|on) '+device+' (?:archive|backup))$').test(cmd);
  const copy=new RegExp('^(?:(?:save|copy|back up|archive) (?:my |our |the )?(?:findings|evidence|records|clues|survey log) (?:to|on|onto|in) '+device+')$');
  const askCopy=/^(?:should|can|could) (?:i|we) /.test(cmd)&&copy.test(cmd.replace(/^(?:should|can|could) (?:i|we) /,''));
  const makeCopy=copy.test(cmd);
  // Recognize explicit device commands before broad investigation tags such as "survey".
  const deviceAction=/^(?:(?:don'?t|do not|never) )?(?:use|open|check|inspect|review|read|save|copy|back up|archive|look at)\b.*\b(?:survey tablet|my tablet|the tablet)\b/.test(cmd);
  if(!reading&&!saved&&!makeCopy&&!askCopy&&!deviceAction)return;
  if(deferred||incompleteQuote)return say('Give one tablet instruction at a time. No change made.');
  if(!hasTablet(state))return say('You are not carrying a Survey Tablet. No records were opened or saved.');
  const records=tabletRecords(world,state),previous=archive(state);
  if(saved)return say(previous.length?'**Survey tablet — offline archive**\n\n'+formatRecords(previous)+'\n\nThis is the saved copy, not new evidence.':
    'No offline archive has been saved to the tablet. Your Journal still contains the findings you recorded.');
  if(reading)return say('**Survey tablet — recorded findings** ('+records.length+'/4)\n\n'+
    (records.length?formatRecords(records):'No findings recorded yet.')+'\n\n'+
    (previous.length?'An offline copy is saved.': 'No offline archive saved.')+' Reading does not discover clues or spend time.');
  if(state.ending)return say('This playthrough is complete. No tablet archive was changed.');
  if(!makeCopy&&!askCopy)return say('No action taken. Open the survey tablet to review recorded findings, or save the findings to it as a separate action.');
  if(!complete(records))return say('You have '+records.length+'/4 recorded findings. Finish the investigation before making the complete offline archive. No copy saved.');
  if(previous.length)return say('The complete survey archive is already saved. No second copy was made.');
  if(askCopy||deferred||incompleteQuote||text.includes('?')||['question','advice','help','meta','plan','stats'].includes(type))
    return say('An offline archive would preserve the four recorded findings even if the live warning stops. It takes one turn. Send the action by itself if you want to save it. No copy saved.');
  state.orionTabletArchive=records;
  return move('You save the four recorded findings to the survey tablet and switch its log to offline mode. The date, the voiceprint, the course chart and the manifest remain readable without a live signal. No new evidence discovered.');
}

export function orionChoices(world,state) {
  if(!isOrion(world))return [];
  return [...(state.location==='bridge'&&state.discovered.includes('s4')&&!briefed(state)?[shareWarning]:[]),
    ...(hasTablet(state)&&complete(tabletRecords(world,state))&&!archive(state).length?[archiveOption]:[]),
    ...(homeAvailable(state)&&!state.orionHomeMessage?[homeAsk,homeVoice,homeLetter]:[]),...orionSystemsChoices(world,state)];
}

export function orionEnding(world,state,path) {
  if (!isOrion(world)) return '';
  const lines=[];
  if(briefed(state))lines.push(path==='turn'
    ? 'Eun asks to include your voice in the outgoing warning. “They should hear it the way I did. Then they can make up their own minds.”'
    : 'Eun saved a copy of the warning before it went silent. “Not for the report,” she says. “In case you ever need to hear that you got us home.”');
  if(hasTablet(state)&&complete(archive(state)))lines.push(path==='turn'
    ? 'You include the saved survey tablet archive in the outgoing report: four findings, with the packet date marked as unverified.'
    : 'The live signal is gone. You open the offline survey tablet archive; the four findings are still there, including the warning transcribed before it fell silent.');
  if(state.orionHomeMessage==='voice')lines.push(path==='turn'
    ? 'Eun takes her own recorder from the helm and adds a second voice note. “We changed course. I’ll tell him the rest when we’re within reach of home.” Both messages stay with her until she chooses to send them.'
    : 'The warning cuts out. Eun’s own recorder is still in her pocket. She listens to the breath before her first word, then adds one sentence: “We are coming home.” Nothing has been transmitted.');
  if(state.orionHomeMessage==='letter')lines.push(path==='turn'
    ? 'Eun turns to the folded letter in her flight notebook, then writes the new heading on the outside. “I’ll give him this myself.” She leaves the letter folded.'
    : 'Eun tucks an extra blank page behind the private letter. “There’s something new to tell him now.” She puts the notebook away unopened.');
  if(orionSystemsSummary(world,state))lines.push('The systems report remains in your journal. Its local readings did not establish the cause of the signal or decide the crew’s route.');
  return lines.join('\n\n');
}

const awayCommand=/^(?:(?:change|alter|set|plot|turn) (?:a |the |our )?(?:new )?(?:course|heading) away from (?:the )?orion(?: beacon)?|(?:turn|steer|point) (?:the |our )?(?:ship|horizon) away from (?:the )?orion(?: beacon)?)[.! ]*$/;
const beaconCommand=/^(?:destroy|disable|shut down|silence) (?:the )?(?:orion )?beacon[.! ]*$/;
const endingCommand=text=>awayCommand.test(text) ? 'turn' : beaconCommand.test(text) ? 'beacon' : null;
export function orionEndingChoice({text,deferred,incompleteQuote}) {
  return deferred || incompleteQuote ? null : endingCommand(text);
}

const namedContact=/^(?:ask|question|talk to|speak to|greet|hello|hi) (?:the )?(?:(navigator(?: eun)?|eun)|(ship ai|horizon|computer|ai))\b/;
const shortOrion=phrase=>{
  const stripped=phrase.replace(/^ask it /,'ask ');
  const query=stripped.replace(/^ask (?:him |her |them )?/,'').replace(/[.!? ]+$/,'');
  return Boolean(shortFollowup(stripped)||/^(?:how|how so|how does that work|how would that help|tell me more)$/.test(query));
};
const clueClarification={
  s1:'The valid signature identifies the key used to sign the message. The date inside the packet could be wrong; we do not yet know when it was sent.',
  s2:'A 99.8% match means the voice sounds almost exactly like yours, but older. That alone does not prove the speaker’s identity or the send time. The warning says not to follow the beacon.',
  s3:'The ship is drifting toward Orion without firing its thrusters. The chart supports an outside pull, but it does not identify the cause on its own.',
  s4:'The manifest records the beacon pulling ships through the same loop. Together with your voiceprint and the drifting course, this supports the warning’s explanation. It does not independently verify the date.'
};
const contactPlace=person=>person===eun?'bridge':'lab';
const dialogueTag=(speaker,topic)=>({story:'orion',speaker,topic,place:contactPlace(speaker)});
const dialogueReply=(speaker,topic,narration)=>({...say(narration),dialogueContext:dialogueTag(speaker,topic)});
const clueTag=(world,id)=>({story:'orion',clue:id,place:world.clues[id].at});
const statusPeek=/^(?:(?:show|list|check) (?:me )?(?:my |the )?(?:stats|inventory|quests)|what is in (?:my |the )?(?:bag|inventory)|what am i carrying)[.!? ]*$/i;
function recentOrionContext(world,state,turns){
  for(let i=turns.length-1,seen=0;i>=1&&seen<5;i-=2,seen++){
    const gm=turns[i],player=turns[i-1];
    if(gm?.who!=='gm'||player?.who!=='player')break;
    const tag=gm.dialogueContext;
    if(tag?.story==='orion'&&tag.place===state.location){
      if(tag.clue&&state.discovered.includes(tag.clue)&&world.clues[tag.clue]?.at===tag.place)return tag;
      if([eun,horizon].includes(tag.speaker)&&contactPlace(tag.speaker)===tag.place&&
          ['warning','choice','course','timestamp','voiceprint','sender','beacon','home','guidance'].includes(tag.topic))return tag;
    }
    // Old save: match the title AND the actual recorded clue in the GM response.
    for(const id of state.discovered){
      const clue=world.clues[id],record=state.clues[state.discovered.indexOf(id)];
      if(clue?.at===state.location&&record&&gm.text.startsWith('**'+clue.title+'**\n\n'+record+'\n\n'))
        return clueTag(world,id);
    }
    // Legacy speech had no tag. Recover only an actual addressed exchange or
    // short clarification with the matching stored speaker, topic and location.
    const person=state.conversation?.person;
    const storedTopic=person===eun?state.conversation?.eunTopic:state.conversation?.orionTopic;
    // v0.9.31 saved only the speaker, not a topic. Recognize its own exact scene wording.
    const oldTopic=person===eun&&/^(?:Eun taps the old and new charts side by side\.|Eun wipes a mark off the window and draws a fresh one\.|Eun keeps one hand on the helm\.)/.test(gm.text)?'course':
      person===horizon&&gm.text==='HORIZON says, “It matches your voice, aged by decades. That tells us who it sounds like, not when they spoke.”'?'voiceprint':
      person===horizon&&/^(?:“Our ship’s key signed this exact packet,” HORIZON says\.|“A signature tells me which key signed the packet,” HORIZON says\.|HORIZON says, “I haven’t checked the packet’s signature\.)/.test(gm.text)?'timestamp':null;
    const topic=storedTopic??oldTopic;
    const raw=player.text.normalize('NFKC').toLowerCase().trim();
    const named=namedContact.exec(raw);
    const expected=named?(named[1]?eun:horizon):null;
    const legacyBrief=person===eun&&/^share the warning with eun[.! ]*$/.test(raw)&&gm.text.startsWith('Eun lets the recording finish.');
    const spoken=person===eun?/^(?:Eun (?:keeps|wipes|taps|gestures|looks|points|lets)|“[^”]+” Eun (?:says|shifts))/.test(gm.text):/^(?:HORIZON (?:says|displays|brings)|“[^”]+”[,]? HORIZON says|“[^”]+,” HORIZON says)/.test(gm.text);
    if(topic&&[eun,horizon].includes(person)&&contactPlace(person)===state.location&&
        (legacyBrief||((expected===person||(!named&&shortOrion(raw)))&&spoken&&
          !/^(?:Who do you|Do you mean|You haven.t|Eun is on|You can speak|Ask the|Which part)/.test(gm.text))))return dialogueTag(person,topic);
    if(statusPeek.test(raw))continue;
    break;
  }
  return null;
}

// Keep factual status and access questions separate from the emotional reason.
// Pronouns are resolved only within the actual local home-message exchange.
function homeQuestion(cmd,follow) {
  const person='(?:navigator )?eun';
  const explicit=[
    ['sent',new RegExp('^(?:did|has) '+person+' (?:send|sent|transmit|transmitted) (?:her |a |the )?(?:message home|home message|private letter|voice message)$')],
    ['written',new RegExp('^(?:did|has) '+person+' (?:write|written) (?:her |a |the )?(?:private letter|letter home)$')],
    ['recorded',new RegExp('^(?:did|has) '+person+' (?:record|recorded) (?:her |a |the )?(?:message home|voice message|voice note)$')],
    ['letter',new RegExp("^(?:(?:can|could|may) i (?:read|open) "+person+"'s (?:private )?letter|ask "+person+" what she wrote(?: in (?:her |the )?letter)?)$")],
    ['voice',new RegExp("^(?:(?:can|could|may) i (?:hear|listen to|play) "+person+"'s (?:message home|voice message|voice note)|ask "+person+" what she recorded(?: in (?:her |the )?message)?)$")],
  ];
  const named=explicit.find(([,pattern])=>pattern.test(cmd))?.[0];
  if(named||!follow)return named;
  if(/^(?:did|has) she (?:send|sent|transmit|transmitted) (?:it|(?:the |her )?message|(?:the |her )?letter)$/.test(cmd))return 'sent';
  if(/^(?:ask her what she wrote|(?:can|could|may) i (?:read|open) (?:her |the )?(?:private )?letter)$/.test(cmd))return 'letter';
  if(/^(?:ask her what she recorded|(?:can|could|may) i (?:hear|listen to|play) (?:her |the )?(?:message|voice note|voice message))$/.test(cmd))return 'voice';
  if(/^(?:did|has) she (?:write|written) (?:it|(?:a |the |her )?(?:private )?letter)$/.test(cmd))return 'written';
  if(/^(?:did|has) she (?:record|recorded) (?:it|(?:a |the |her )?(?:message|voice note|voice message))$/.test(cmd))return 'recorded';
}
function homeAnswer(mode,query) {
  if(query==='sent')return mode ? 'No. Nothing has been transmitted. '+homeSummary[mode] : 'No message has been prepared or sent.';
  if(query==='written')return mode==='letter'?'Yes. '+homeSummary.letter:'Eun has not written a private letter.'+(mode?' '+homeSummary[mode]:'');
  if(query==='recorded')return mode==='voice'?'Yes. '+homeSummary.voice:'Eun has not recorded a voice message.'+(mode?' '+homeSummary[mode]:'');
  if(query==='letter')return mode==='letter'
    ? 'Eun keeps the notebook closed. “That letter is for my brother. I will share it with him when I can.” '+homeSummary.letter
    : 'Eun has not written a private letter.'+(mode?' '+homeSummary[mode]:'');
  if(query==='voice')return mode==='voice'
    ? '“You checked the playback was clear,” Eun says, holding her own offline recorder. “It is not yours to play back or send.” '+homeSummary.voice
    : 'Eun has not recorded a voice message.'+(mode?' '+homeSummary[mode]:'');
}

// Eun's personal message is separate from the ship warning and evidence archive.
function resolveHomeMessage(world,state,intent,move,turns){
  const cmd=intent.text.replace(/[.!? ]+$/,'').trim();
  const voice=/^(?:help (?:navigator )?eun (?:record|make) (?:a |her )?message home|record (?:a |the )?message home with (?:navigator )?eun)$/;
  const letter=/^(?:give (?:navigator )?eun (?:some )?time to write (?:a |her )?private letter|give (?:navigator )?eun privacy to write (?:a |her )?letter|help (?:navigator )?eun write (?:a |her )?private letter)$/;
  const route=voice.test(cmd)?'voice':letter.test(cmd)?'letter':null;
  const named=/^(?:(?:ask|talk to|speak to) (?:navigator )?eun (?:about (?:her |the )?(?:message home|private letter|family|brother)|why (?:she wants to (?:record a message home|write a private letter|go home)|her brother matters)|what (?:she wrote|she recorded)(?: in (?:her |the )?(?:letter|message))?)|what(?:'s| is) (?:eun's|navigator eun's) (?:message home|private letter|home message)|did (?:navigator )?eun (?:send|record|write) (?:her |a )?(?:message home|private letter)|(?:can|could|may) i (?:read|open|hear|listen to) (?:eun's|navigator eun's) (?:private letter|message home))$/.test(cmd);
  const short=shortOrion(cmd)||Boolean(homeQuestion(cmd,true))||/^(?:ask her how|any news from home)$/.test(cmd);
  const prior=short?recentOrionContext(world,state,turns):null;
  const follow=prior?.speaker===eun&&prior.topic==='home';
  const mentioned=/\beun\b/.test(cmd)&&/\b(?:message home|private letter)\b/.test(cmd);
  const query=homeQuestion(cmd,follow);
  if(!route&&!named&&!follow&&!mentioned&&!query)return;
  if(follow&&/^ask (?:him|it|them)\b/.test(cmd))return say('Do you mean Eun? Her personal message is separate from HORIZON’s findings. No action taken.');
  const saved=homeSummary[state.orionHomeMessage];
  if(state.ending)return say('This playthrough is complete. '+(query&&!intent.deferred&&!intent.incompleteQuote?homeAnswer(state.orionHomeMessage,query):saved??'No message home was prepared.')+' No change made.');
  if(state.location!=='bridge')return say('Eun is on the bridge. No message or letter changed.');
  if(!state.discovered.includes('s3'))return say('Check the navigation chart with Eun first. No message or letter changed.');
  if(named||follow||query){
    if(intent.deferred||intent.incompleteQuote)return say('Ask one thing at a time. No message or letter changed.');
    if(query)return dialogueReply(eun,'home',homeAnswer(state.orionHomeMessage,query));
    const reason=saved?(state.orionHomeMessage==='voice'
      ? 'Eun touches the recorder. “My brother hears every false note in my voice. I wanted to leave him something real. I’ll send it myself when we have a link.”'
      : 'Eun keeps the notebook closed. “I can tell him things on paper that I cannot say into a microphone. I’ll decide when he reads it.”')
      : follow?'“My brother thinks I never get scared,” Eun says. “He’s wrong. I promised to tell him the truth about this trip, not just the good parts. I want something ready if we make it back.”'
      : 'Eun pulls a faded drawing from her flight notebook. A crooked arrow points to a tiny house. “My brother drew that route before my first survey. He thinks I can always find my way back.” She looks at the drifting chart. “Give me one minute. I can make a voice note, or keep a letter for him.”';
    return dialogueReply(eun,'home',reason+' '+(saved??homeOptions));
  }
  if(saved)return say('Eun has already prepared her message. '+saved+' No further time spent.');
  if(!route||intent.deferred||intent.incompleteQuote||intent.plan||intent.text.includes('?')||['question','advice','help','meta','plan','stats'].includes(intent.type))
    return say(homeOptions+' No choice made.');
  if(!homeAvailable(state))return say('Recover HP first. No choice made.');
  state.orionHomeMessage=route;
  state.npcKnowledge??={};
  state.npcKnowledge[eun]=[...new Set([...(state.npcKnowledge[eun]??[]),'home-message:'+route])];
  const relationship=state.relationships.find(r=>r.name===eun);
  const gain=relationship?Math.min(1,Math.max(0,5-relationship.trust)):1;
  if(relationship)relationship.trust+=gain;else state.relationships.push({name:eun,trust:1});
  focusCharacter(state,eun);
  const scene=route==='voice'
    ? 'You wait while Eun records a message on her own recorder. She starts with the words “I don’t know when this will reach you,” then asks you to check that the playback is clear. She switches the recorder to offline mode and keeps it.'
    : 'You hold the chart steady while Eun writes a page in her flight notebook. When she folds it, you look back at the stars rather than the paper. “Thank you,” she says, and puts it away.';
  return {...move(scene+' '+homeSummary[route]+(gain?' +1 Eun trust.':' Eun already trusts you.')),dialogueContext:dialogueTag(eun,'home')};
}
// Ordinary requests for direction are read-only. Use the player's recorded
// findings, not the hidden mystery truth. Recommend the next investigation,
// never spend a turn or make the crew's final decision.
const guidanceQuestion=/^(?:what (?:should|can|could) (?:i|we) do(?: (?:next|now))?|what(?:'s| is) (?:our |my |the )?next (?:step|move)|what now|what next|where (?:should|can|could|do) (?:i|we) go(?: (?:next|now))?|(?:any |some )?advice|what do you recommend|how (?:should|can|could) (?:i|we) proceed|what (?:(?:do|does) )?(?:you|she|he|it) (?:think|thinks|recommend|recommends)(?: (?:i|we) should do(?: (?:next|now))?)?|what (?:i|we) should do(?: (?:next|now))?|what should (?:i|we) do about (?:this|it))$/;
function guidance(world,state,text,deferred,incompleteQuote,turns){
  const cmd=text.trim().replace(/[.!? ]+$/,'');
  const named=namedContact.exec(cmd);
  const addressed=/^ask (her|him|it|them)\b/.exec(cmd);
  const prior=addressed?recentOrionContext(world,state,turns):null;
  const person=named?(named[1]?eun:horizon):addressed?prior?.speaker:null;
  const query=(named||addressed)?cmd.slice((named||addressed)[0].length).trim():cmd;
  if(!guidanceQuestion.test(query))return;
  if(deferred||incompleteQuote)return say('Ask for advice on its own. No action taken.');
  if(addressed&&(!person||addressed[1]==='him'||addressed[1]==='her'&&person!==eun||addressed[1]==='it'&&person!==horizon))return say('Who do you mean? Eun is on the bridge, and HORIZON can answer in the signal lab.');
  if(person&&state.location!==contactPlace(person))return say(person===eun?'Eun is on the bridge.':'You can speak with HORIZON in the signal lab.');
  const here=state.location==='bridge'?eun:state.location==='lab'?horizon:null;
  const speaker=person??here;
  const missing=['s1','s2','s3','s4'].find(id=>!state.discovered.includes(id));
  const at=state.location;
  let advice;
  if(missing==='s1')advice=(at==='bridge'?'Analyze the signal here first.':'Return to the bridge and analyze the signal first.')+' The display and the strange message are all we have. We need to know whether the packet came from our own ship.';
  else if(missing==='s2')advice='The ship’s key signed the packet, but its date is unverified. '+(at==='lab'?'Run a voiceprint analysis here.':'Go to the signal lab and run a voiceprint analysis.')+' Find out whose voice we heard before deciding what to believe.';
  else if(missing==='s3')advice='The voice sounds like yours, only older, and warns against the beacon. '+(at==='bridge'?'Check the navigation chart here.':'Return to the bridge and check the navigation chart.')+' We need to know if the ship is already drifting.';
  else if(missing==='s4')advice='The chart shows the course bending without a thruster burn. '+(at==='hold'?'Examine the survey beacons here.':'Go to the cargo hold and examine the survey beacons.')+' The manifest may tell us what is pulling the ship.';
  else advice='Turn away from Orion at the bridge and we get our people out, but someone else can still follow it. Silence the beacon from the cargo hold and nobody else gets pulled in; the recorded warning stops too. Neither choice has been made.';
  const narration=speaker===eun?'Eun says, “'+advice+(missing?' I’ll keep watch while you decide.':' I won’t decide for you.')+'”':speaker===horizon?'HORIZON says, “'+advice+' Awaiting your instruction.”':advice+' You make the next move.';
  return speaker?dialogueReply(speaker,missing?'guidance':'choice',narration):say(narration);
}
export function resolveOrionDialogue(world,state,intent,move,turns=[]) {
  if(!isOrion(world))return;
  const {text,type,deferred,incompleteQuote}=intent;
  const systems=resolveOrionSystems(world,state,intent,move);
  if(systems)return systems;
  const tablet=resolveTablet(world,state,intent,move);
  if(tablet)return tablet;
  const home=resolveHomeMessage(world,state,intent,move,turns);
  if(home)return home;
  if(state.ending||['meta'].includes(type))return;
  const advice=guidance(world,state,text,deferred,incompleteQuote,turns);
  if(advice)return advice;
  if(type==='help')return;
  if (deferred && endingCommand(text)) return say('You haven’t committed to a course or silenced anything. Send the finale choice by itself.');
  if ((type==='question' || text.includes('?')) &&
      /^(?:what (?:happens|would happen) if (?:i|we)|should (?:i|we)|can (?:i|we))\b.*(?:\b(?:disable|destroy|silence|shut down) (?:the )?(?:orion )?beacon\b|\b(?:turn|steer) (?:the ship )?away from orion\b)/.test(text)) {
    if (!state.discovered.includes('s4')) return say('Read the beacon log in the cargo hold before choosing what to do. No action taken.');
    return say('Turning away from the bridge gets this crew out of the pull, but the beacon stays on. Silencing it from the cargo hold keeps other ships from following it, but the recorded warning stops repeating. No action taken.');
  }
  const warningPattern=/^(?:(?:share|play) (?:the |my )?(?:recorded )?warning (?:with|for) (?:navigator )?eun|tell (?:navigator )?eun about (?:the |my )?warning|let (?:navigator )?eun hear the warning)[?!. ]*$/;
  const warningCommand=warningPattern.test(text);
  const warningQuestion=/^(?:should|can|could) (?:i|we) |^what (?:(?:happens|would happen) )?if (?:i|we) /.test(text) &&
    warningPattern.test(text.replace(/^(?:should|can|could) (?:i|we) |^what (?:(?:happens|would happen) )?if (?:i|we) /,''));
  if (warningCommand || warningQuestion) {
    if (state.location!=='bridge') return say('Eun is on the bridge. Bring the warning to her there.');
    if (!state.discovered.includes('s4')) return say('Before you ask her to act on it, check the signal, the voiceprint, the course and the beacon log.');
    if (briefed(state)) return say('Eun taps the saved recording. “I heard you. I’m waiting for your call, not another playback.”');
    if (deferred || incompleteQuote) return say('Give one instruction at a time. You haven’t shared the warning.');
    if (warningQuestion||type==='question'||text.includes('?')) return say('You haven’t shared it yet. You can play the warning for Eun without picking a course.');
    focusCharacter(state,eun);
    state.conversation.eunTopic='warning';
    state.npcKnowledge ??= {};
    state.npcKnowledge[eun]=[...(state.npcKnowledge[eun]??[]),heardWarning];
    return dialogueReply(eun,'warning','Eun lets the recording finish. “What’s it like to hear your own voice say that?” She puts the speaker back between you. “I’ll stay at the helm. We haven’t made a decision yet.”');
  }
  const named = text.match(namedContact);
  const namedPerson=named?(named[1]?eun:horizon):null;
  const short = named ? shortOrion(text.slice(named[0].length).trim()) : shortOrion(text);
  const follow=short||(!named&&/^ask (?:her|it|them) (?:why|how|what)\b/.test(text)&&/\b(?:warning|recording|course|drift|stars|beacon|attractor|loop|manifest|voice|voiceprint|timestamp|date|signature|key|clock|sender)\b/.test(text));
  const prior=follow?recentOrionContext(world,state,turns):null;
  const pronoun=/^ask (him|her|it|them)\b/.exec(text)?.[1];
  if(follow&&(deferred||incompleteQuote))return say('Ask the follow-up on its own. No action taken.');
  if(short&&prior?.clue){
    const here=state.location==='bridge'?eun:state.location==='lab'?horizon:null;
    const target=namedPerson||(pronoun==='it'?horizon:pronoun==='her'?eun:null);
    if(pronoun==='him'||target&&target!==here||pronoun==='them'&&!here)
      return say('Which person do you mean? Eun is on the bridge and HORIZON can answer in the signal lab.');
    const line=clueClarification[prior.clue];
    return {...say(target?target+' says, “'+line+'”':line),dialogueContext:prior};
  }
  const person = namedPerson ?? (follow ? prior?.speaker : null);
  if(follow&&(!person||!prior||prior.speaker!==person))
    return say(namedPerson ? 'Which part do you mean? Ask '+namedPerson+' about the signal, course or warning by name.' : 'Who do you want to ask? Eun is on the bridge and HORIZON can answer in the signal lab. Name the detail you mean.');
  if (person !== eun && person !== horizon) return;
  if (follow && prior?.topic==='guidance' && state.location===contactPlace(person) &&
      !((pronoun==='it'&&person===eun)||(pronoun==='her'&&person===horizon)||pronoun==='him')) {
    const missing=['s1','s2','s3','s4'].find(id=>!state.discovered.includes(id));
    const reason={s1:'A recorded date can be wrong. Checking the signature gives us a fact we can test.',
      s2:'The signature identifies a key, not a speaker. Comparing the recording may distinguish the two.',
      s3:'A warning alone is not proof of danger. The chart lets us compare where the ship is pointing with where it is actually going.',
      s4:'A drifting course does not tell us why it drifts. The beacon’s own log might explain the difference.'}[missing];
    if(reason)return dialogueReply(person,'guidance',person+' says, “'+reason+'”');
  }
  if (!named && ((/^ask it\b/.test(text) && person === eun) || (/^ask her\b/.test(text) && person === horizon) || /^ask him\b/.test(text)))
    return say('Do you mean Eun or HORIZON? Name the one you want to ask.');
  if (state.location !== contactPlace(person))
    return say(person === eun ? 'Eun is on the bridge.' : 'You can speak with HORIZON in the signal lab.');
  focusCharacter(state,person);
  const speak=narration=>dialogueReply(person,person===eun?state.conversation.eunTopic:state.conversation.orionTopic,narration);
  if (person === eun) {
    const asksChoice=/\b(?:should|recommend|choice|options|leave|destroy|decide|turn away|silence the beacon)\b/.test(text);
    const asksWarning=/\b(?:warning|recording)\b/.test(text);
    const discussed=follow?prior.topic:state.conversation.eunTopic;
    if (state.discovered.includes('s4') && asksChoice) {
      state.conversation.eunTopic='choice';
      return speak('“Turn away and we get our people out, but someone else can still follow it. Silence the beacon and nobody else gets pulled in. The warning goes silent too.” Eun shifts her hand away from the controls. “I won’t decide for you.”');
    }
    if (!briefed(state) && (asksWarning || follow && discussed==='warning')) {
      state.conversation.eunTopic='warning';
      return speak(!state.discovered.includes('s4')
        ? 'Eun keeps her eyes on the stars. “We haven’t finished checking the signal and the course. Let’s get the facts before we make a call.”'
        : follow ? '“If we’re going to act on that voice, I want us to hear the same recording,” Eun says. “Then we can disagree about what it means without disagreeing about what it says.”'
        : 'Eun gestures toward the speaker. “I haven’t heard the full warning. Play it for me if you’re ready. I won’t touch the controls until you decide.”');
    }
    if (briefed(state) && (asksWarning || (follow && (discussed==='warning' || !discussed)))) {
      state.conversation.eunTopic='warning';
      return speak('Eun looks at the speaker. “You could’ve told me to trust you. You let me hear it instead. That matters.”');
    }
    if (follow && discussed==='choice' && state.discovered.includes('s4')) {
      state.conversation.eunTopic='choice';
      return speak('Eun points to the cargo hold on the ship diagram. “We can turn away from the bridge. That saves this crew, not the next one. The survey probe in the cargo hold can silence the beacon. We’d stop the pull, but we’d lose the signal that led us here.” Her hands stay off the controls.');
    }
    state.conversation.eunTopic='course';
    if (state.discovered.includes('s3')) return speak('Eun taps the old and new charts side by side. “Same thrust. Two different headings. Something out there is turning us without touching the controls.”');
    if (follow || /\b(?:why|course|drift|perfect|stars)\b/.test(text)) return speak('Eun wipes a mark off the window and draws a fresh one. “Pick a star. Keep your eyes on it. The display says we’re dead on course, but that star keeps sliding sideways.”');
    return speak('Eun keeps one hand on the helm. “The course display shows zero error. It’s too perfect.”');
  }
  if (!state.discovered.includes('s1')) {state.conversation.orionTopic='timestamp';return speak('HORIZON says, “I haven’t checked the packet’s signature. The raw signal is on the bridge.”');}
  const namedTopic = /\b(?:who sent|who (?:is|was) the sender|where did the (?:signal|warning) come from|future self)\b/.test(text) ? 'sender'
    : /\b(?:beacon|attractor|loop|manifest)\b/.test(text) ? 'beacon'
    : /\b(?:timestamp|time stamp|date|signature|signed|key|clock)\b/.test(text) ? 'timestamp'
    : /\b(?:voice|voiceprint|speaker|sounds)\b/.test(text) ? 'voiceprint' : null;
  const topic = namedTopic ?? (follow ? prior.topic : null) ?? 'timestamp';
  state.conversation.orionTopic = topic;
  if (topic === 'beacon') {
    if (!state.discovered.includes('s4')) return speak('HORIZON says, “You haven’t examined the survey beacons in the cargo hold. I cannot explain the cause without that log.”');
    return speak(follow
      ? '“The course chart records a change with no thruster burn,” HORIZON says. “The manifest records a pull. Those findings agree. A navigation error alone does not explain both.”'
      : 'HORIZON displays the manifest you found. “The beacon pulls ships back through the same loop. That explains the changing course without a burn.”');
  }
  if (topic === 'sender') {
    if (!state.discovered.includes('s2')) return speak('HORIZON says, “Run the voiceprint comparison. We know the packet was signed with our key, but not whose voice it contains.”');
    if (!state.discovered.includes('s4')) return speak('“The voice match is very close,” HORIZON says. “That does not prove the identity of the sender. Check the course and beacon first.”');
    return speak(follow
      ? '“The manifest supports a repeating course, and the voice matches yours,” HORIZON says. “But the date in the packet is not an independent clock. I can explain the evidence, not guarantee the date.”'
      : 'HORIZON brings the voiceprint and manifest together. “Your future self is the best explanation for the warning. The beacon log supports the loop. The exact send time remains unknown.”');
  }
  if (topic === 'voiceprint') {
    if (!state.discovered.includes('s2'))
      return speak('HORIZON says, “You have not run the voiceprint comparison. I can compare it with the bridge recordings when you’re ready.”');
    return speak(follow
      ? '“I compared the rhythm of the words and how you form the vowels,” HORIZON says. “Both match your old bridge recordings. The voice sounds older, but a match is not proof of who sent it.”'
      : 'HORIZON says, “It matches your voice, aged by decades. That tells us who it sounds like, not when they spoke.”');
  }
  return speak(follow
    ? '“A signature tells me which key signed the packet,” HORIZON says. “The date is written inside it. There is no independent clock in the packet to tell me when it was sent.”'
    : '“Our ship’s key signed this exact packet,” HORIZON says. “The packet says forty-two years from now. The signature is valid. The send time is still unknown.”');
}
