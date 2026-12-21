import {focusCharacter} from './character-memory.js';

const isTower=world=>world.id==='t' && world.authored;
const say=narration=>({narration,resolved:false});
export const shareTowerLog='Show Kade the attempt log';
export const hideTowerLog='Keep the log to yourself';
export function towerOpening(world) {
  if (!isTower(world)) return;
  return 'The Tower won’t open the stairs until everyone takes a number. The recruit beside you takes two.\n\n'+
    '“Kade,” he says. “The other one’s my sister’s. She got the call yesterday and didn’t come home.” He puts the extra number in his pocket, careful not to bend it.\n\n'+
    'A sign says ten floors in thirty days. Your wristband says something the sign doesn’t: **Attempt 100/100**. The other bands all read **1**. Warden Iri looks straight at yours, then asks everyone to keep their hands where she can see them.';
}
const haveLog=state=>state.discovered.includes('t1');
const kade = 'Recruit Kade';
const toldMarks = state => state.npcKnowledge?.[kade]?.includes('t2');
const discussMarks = 'Tell Kade about the tally marks';
export function towerChoices(world,state) {
  if (!isTower(world) || state.location!=='lobby') return [];
  const choices = [];
  if (haveLog(state) && state.towerLog!=='shared' && !state.sceneEvents.includes('cull')) {
    choices.push(shareTowerLog);
    if (state.towerLog!=='private') choices.push(hideTowerLog);
  }
  if (state.discovered.includes('t2') && !toldMarks(state)) choices.push(discussMarks);
  return choices;
}
export function towerCountdown(world,state) {
  if (!isTower(world) || state.ending) return;
  const event=world.events.find(e=>e.id==='cull');
  if (!event) return;
  if (state.sceneEvents.includes('cull')) return 'The first cull has begun.';
  const left=Math.max(1,event.turn-state.turn);
  return left+' '+(left===1 ? 'turn' : 'turns')+' until the first cull.';
}
const asksCountdown=/^(?:(?:(?:show|check|read) (?:me )?(?:the )?|what does (?:the )?)(?:tower )?(?:timer|countdown)(?: say)?|how much time (?:is left|do i have)(?: before (?:the )?(?:first )?cull)?|(?:how (?:long|many turns) until|when (?:does|will)) (?:the )?(?:first )?cull(?: (?:start|begin))?)[.!? ]*$/;
// A finale is irreversible for this run. Mentioning the door or Iri is not consent.
const zeroDoor = '(?:the )?door (?:marked (?:0|zero)|(?:0|zero))';
const takeDoor = new RegExp('^(?:(?:open|enter) |(?:step|walk|go) through )'+zeroDoor+'[.! ]*$');
const confrontIri = /^(?:confront|face) (?:the )?(?:warden(?: iri)?|iri)(?: about (?:the )?(?:loops?|(?:ninety-nine|99) attempts|(?:earlier|previous) attempts))?[.! ]*$/;
export function towerEndingChoice({text,deferred,incompleteQuote}) {
  if (deferred || incompleteQuote) return;
  if (takeDoor.test(text)) return 'door';
  if (confrontIri.test(text)) return 'confront';
}
const asksFinale = /^(?:what (?:happens|would happen) if i|should i|can i|could i)\b.*(?:door (?:marked (?:0|zero)|(?:0|zero))|confront (?:warden )?iri)\b/;

export function resolveTowerOpening(world,state,{text,type},move,address) {
  if (!isTower(world)) return;
  if (asksCountdown.test(text)) {
    const clock=towerCountdown(world,state);
    return say(clock ? clock+' Checking it doesn’t spend a turn. It only moves when the story advances.' :
      'This story already ended. There’s no countdown to check.');
  }
  if (state.ending) return;
  if ((type==='question' || text.includes('?')) && asksFinale.test(text)) {
    if (!state.discovered.includes('t4')) return say('Follow the current lead before choosing what to do about the loop. You haven’t chosen an ending.');
    return say('At the Floor 2 Gate, you can open the door marked 0 and go through alone. Or return to the Tower Lobby and talk to Iri about the earlier climbs. Neither choice happens until you give the action.');
  }
  const brief = /^(?:i )?(?:tell|brief) (?:recruit )?kade (?:about|on) (?:the )?(?:(?:stairwell|landing|wall) (?:marks|tallies)|tally marks|tallies)[.!? ]*$/.test(text);
  if (brief) {
    if (state.location!=='lobby') return say('Kade is in the Tower Lobby.');
    if (!state.discovered.includes('t2')) return say('You haven’t found any tally marks. Look at the stairwell wall first.');
    if (/[?]/.test(text) || !['dialogue','action','unclear'].includes(type))
      return say('You can describe the marks to Kade without showing him your log. You haven’t told him anything just now.');
    focusCharacter(state,kade);
    if (toldMarks(state)) return say('Kade remembers your description. The marks didn’t tell either of you where his sister went.');
    state.npcKnowledge[kade] = [...(state.npcKnowledge[kade]??[]),'t2'];
    return say('You describe the scratches on the stairwell wall. Kade stops rolling the spare number between his fingers. “When I walked past, Iri was watching that wall, not the timer. Ask her what she was looking for.”');
  }
  const askingAboutDisclosure=/^(?:should|can|could|would) (?:i|we)\b.*\b(?:show|share|give|hand|tell|keep)\b.*\b(?:log|wristband|attempts?)\b/.test(text);
  if (askingAboutDisclosure) {
    if (state.towerLog==='shared') return say('Kade has already seen the log. Putting it away won’t change what he knows.');
    if (state.sceneEvents.includes('cull')) return say('Kade is helping the recruits. You missed the chance to show him before the cull.');
    if (!haveLog(state)) return say('Read the log on your wristband first. Then decide who gets to see it.');
    if (state.location!=='lobby') return say('Kade is in the Tower Lobby. You can talk to him there before the cull.');
    const choice='Showing Kade lets him help with the recruits while you look for answers.';
    return say(choice+(state.towerLog==='private' ? ' He hasn’t seen it. You can still change your mind before the cull.' :
      ' Keeping it private means he won’t know about the earlier climbs.'));
  }
  const names=/(?:kade|iri|warden|him|her|them)/;
  const disclosure=/^(?:show|share|hand|give|tell)\b/.test(text) && !/^(?:show|tell) me\b/.test(text) && /\b(?:log|wristband|attempts?)\b/.test(text);
  const target=disclosure && (text.match(new RegExp('^(?:show|share|hand|give|tell) (?:the )?(?:recruit )?('+names.source+')\\b'))?.[1] ??
    text.match(new RegExp('\\b(?:to|with) (?:the )?(?:recruit )?('+names.source+')\\b'))?.[1]);
  const hide=/^(?:keep|hide|pocket)\b.*\b(?:log|wristband)\b.*\b(?:myself|yourself|private|quiet)\b/.test(text);
  const explicitKade=address?.npc?.id==='kade' &&
    /^(?:ask|question|talk to|speak to|greet|hello|hi|hey)$/.test(address.verb);
  const activeKade=state.conversation?.person==='Recruit Kade';
  const follow=activeKade &&
    /^(?:ask (?:him|them) (?:why|how|what)|what happened to her|what happened to (?:his|your) sister|why[.!? ]*$|what (?:do you|does that) mean[.!? ]*$)/.test(text);
  if (!disclosure && !hide && !explicitKade && !follow) return;
  if (state.location!=='lobby') return hide || disclosure || explicitKade
    ? say('You can make that choice with Kade in the Tower Lobby.') : undefined;
  if (disclosure && !hide) {
    if (target==='iri'||target==='warden'||(target==='her'&&state.conversation?.person==='Warden Iri'))
      return say('Iri won’t take the log. “Read it for yourself first,” she says. '+(state.towerLog==='shared' ? 'Kade has already seen it.' : 'Kade hasn’t seen it.'));
    if (/\b(?:kade (?:and|or) (?:iri|the warden)|(?:iri|warden) (?:and|or) kade)\b/.test(text) || target!=='kade' && !((target==='him'||target==='them') && activeKade))
      return say('Who should see the log? Name Kade if you want him to read it. '+(state.towerLog==='shared' ? 'Kade has already seen it.' : 'You haven’t shown it to anyone.'));
  }
  if (!disclosure && !hide) {
    focusCharacter(state,'Recruit Kade');
    if (follow && /\b(?:her|sister)\b/.test(text)) return say('Kade looks down at the number. “She never came home. I don’t know which floor she reached. That’s why I came.”');
    if (toldMarks(state) && (follow || /\b(?:marks|tallies|stairwell|landing)\b/.test(text)))
      return say('“The marks you told me about weren’t on the Tower’s screen,” Kade says. “Somebody left them by hand. The Warden’s the only person I’ve seen stop to look.”');
    if (follow && state.towerLog!=='shared') return say('Kade runs his thumb over the spare number. “When the summons came, she told me to stay home and put the kettle on. I was still waiting when it went cold.”');
    if (state.towerLog==='shared') return say('Kade keeps his voice low. “I believe what you showed me. Now we need to work out what it means. Did you check the landing?”');
    return say('Kade rubs the number he took for his sister. “She took the call so I wouldn’t have to. If you see anything from the climbs before ours, tell me. I want to know where she got to.”');
  }
  if (!haveLog(state)) return say('You still need to read the log on your wristband.');
  if (state.towerLog==='shared') return say('Kade has already seen your log.');
  if (state.towerLog==='private' && hide) return say('You already put the log away. Kade hasn’t seen it.');
  if (state.sceneEvents.includes('cull')) return say('The cull has started. Kade is helping the other recruits away from the stairs.');
  if (/[?]/.test(text) || !['dialogue','unclear','action'].includes(type) ||
      /\b(?:if|would|could|maybe|not|don't|never|after|before|once|when|unless|until|later|tomorrow|eventually|without)\b/.test(text))
    return say(state.towerLog==='private' ? 'The log is still private. Kade hasn’t seen it.' : 'You can show Kade your attempt log, or keep it to yourself. You haven’t done either.');
  const reversed=state.towerLog==='private';
  state.towerLog=hide?'private':'shared';
  focusCharacter(state,'Recruit Kade');
  if (!hide) {
    const kade=state.relationships.find(r=>r.name==='Recruit Kade');
    if (kade) kade.trust++;
    state.npcKnowledge['Recruit Kade']=[...(state.npcKnowledge['Recruit Kade']??[]),'attempt-log'];
    return move((reversed ? 'You pull back your sleeve. Kade waits for a nod before he takes the band. ' : '')+'Kade counts the entries twice. “Ninety-nine. Were any of them with her?” You can’t remember. He swallows and gives the band back. “All right. I’ll keep the other recruits away from the stairwell while you look.”');
  }
  return move('You pull your sleeve over the band. Kade waits for you to say something. When you don’t, he pockets his sister’s number again. “Fair enough. I wouldn’t trust me yet either.”');
}
export function towerEnding(world,state,id) {
  if (!isTower(world) || !state.towerLog) return '';
  if (state.towerLog==='shared') return id==='door'
    ? 'Before you go, you show Kade where the hidden door is. He stays with the stranded recruits and makes you promise to knock twice if you find a way back.'
    : 'Kade brings the other recruits out from under the stairs. He gives Iri his sister’s number. “I’m coming too. Show me where she stopped.” Iri makes room beside her.';
  return id==='door'
    ? 'Kade sees the door shut but doesn’t know what you found. He leaves his sister’s number on the step so she can find it if she comes back.'
    : 'Kade watches you and Iri leave. He keeps the spare number. Whatever deal you made, he wasn’t part of it.';
}
