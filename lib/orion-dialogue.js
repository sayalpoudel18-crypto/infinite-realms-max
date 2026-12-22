import {focusCharacter} from './character-memory.js';

const isOrion = world => world.id === 's' && world.authored;
const say = narration => ({narration, resolved: false});
const eun = 'Navigator Eun';
const horizon = 'HORIZON';
const shareWarning = 'Share the warning with Eun';
const heardWarning = 'heard-the-warning';
const briefed = state => state.npcKnowledge?.[eun]?.includes(heardWarning);

export function orionChoices(world,state) {
  return isOrion(world) && state.location==='bridge' && state.discovered.includes('s4') && !briefed(state)
    ? [shareWarning] : [];
}

export function orionEnding(world,state,path) {
  if (!isOrion(world) || !briefed(state)) return '';
  return path==='turn'
    ? 'Eun asks to include your voice in the outgoing warning. “They should hear it the way I did. Then they can make up their own minds.”'
    : 'Eun saved a copy of the warning before it went silent. “Not for the report,” she says. “In case you ever need to hear that you got us home.”';
}

const awayCommand=/^(?:(?:change|alter|set|plot|turn) (?:a |the |our )?(?:new )?(?:course|heading) away from (?:the )?orion(?: beacon)?|(?:turn|steer|point) (?:the |our )?(?:ship|horizon) away from (?:the )?orion(?: beacon)?)[.! ]*$/;
const beaconCommand=/^(?:destroy|disable|shut down|silence) (?:the )?(?:orion )?beacon[.! ]*$/;
const endingCommand=text=>awayCommand.test(text) ? 'turn' : beaconCommand.test(text) ? 'beacon' : null;
export function orionEndingChoice({text,deferred,incompleteQuote}) {
  return deferred || incompleteQuote ? null : endingCommand(text);
}

export function resolveOrionDialogue(world,state,{text,type,deferred}) {
  if (!isOrion(world) || state.ending || ['help','meta'].includes(type)) return;
  if (deferred && endingCommand(text)) return say('You haven’t committed to a course or silenced anything. Send the finale choice by itself.');
  if ((type==='question' || text.includes('?')) &&
      /^(?:what (?:happens|would happen) if (?:i|we)|should (?:i|we)|can (?:i|we))\b.*(?:\b(?:disable|destroy|silence|shut down) (?:the )?(?:orion )?beacon\b|\b(?:turn|steer) (?:the ship )?away from orion\b)/.test(text)) {
    if (!state.discovered.includes('s4')) return say('Read the beacon log in the cargo hold before choosing what to do. No action taken.');
    return say('Turning away from the bridge gets this crew out of the pull, but the beacon stays on. Silencing it from the cargo hold keeps other ships from following it, but the recorded warning stops repeating. No action taken.');
  }
  const warningCommand=/^(?:(?:share|play) (?:the |my )?(?:recorded )?warning (?:with|for) (?:navigator )?eun|tell (?:navigator )?eun about (?:the |my )?warning|let (?:navigator )?eun hear the warning)[?!. ]*$/.test(text);
  if (warningCommand) {
    if (state.location!=='bridge') return say('Eun is on the bridge. Bring the warning to her there.');
    if (!state.discovered.includes('s4')) return say('Before you ask her to act on it, check the signal, the voiceprint, the course and the beacon log.');
    if (briefed(state)) return say('Eun taps the saved recording. “I heard you. I’m waiting for your call, not another playback.”');
    if (type==='question'||text.includes('?')) return say('You haven’t shared it yet. You can play the warning for Eun without picking a course.');
    focusCharacter(state,eun);
    state.conversation.eunTopic='warning';
    state.npcKnowledge ??= {};
    state.npcKnowledge[eun]=[...(state.npcKnowledge[eun]??[]),heardWarning];
    return say('Eun lets the recording finish. “What’s it like to hear your own voice say that?” She puts the speaker back between you. “I’ll stay at the helm. We haven’t made a decision yet.”');
  }
  const named = text.match(/^(?:ask|question|talk to|speak to|greet|hello|hi) (?:the )?(?:(navigator(?: eun)?|eun)|(ship ai|horizon|computer|ai))\b/);
  const follow = /^(?:ask (?:her|it|them) (?:why|how|what)\b|ask why[?!. ]*$|why[?!. ]*$|what (?:do you|does that) mean[?!. ]*$)/.test(text)
    && !/\b(?:eun|navigator|horizon|computer|ai)\b/.test(text);
  const person = named ? (named[1] ? eun : horizon) : follow ? state.conversation?.person : null;
  if (follow && person !== eun && person !== horizon) return say('Who do you want to ask? Eun is on the bridge and HORIZON can answer in the signal lab.');
  if (person !== eun && person !== horizon) return;
  if (!named && ((/^ask it\b/.test(text) && person === eun) || (/^ask her\b/.test(text) && person === horizon)))
    return say('Do you mean Eun or HORIZON? Name the one you want to ask.');
  if (state.location !== (person === eun ? 'bridge' : 'lab'))
    return say(person === eun ? 'Eun is on the bridge.' : 'You can speak with HORIZON in the signal lab.');
  focusCharacter(state,person);
  if (person === eun) {
    const asksChoice=/\b(?:should|recommend|choice|options|leave|destroy|decide|turn away|silence the beacon)\b/.test(text);
    const asksWarning=/\b(?:warning|recording)\b/.test(text);
    const discussed=state.conversation.eunTopic;
    if (state.discovered.includes('s4') && asksChoice) {
      state.conversation.eunTopic='choice';
      return say('“Turn away and we get our people out, but someone else can still follow it. Silence the beacon and nobody else gets pulled in. The warning goes silent too.” Eun shifts her hand away from the controls. “I won’t decide for you.”');
    }
    if (briefed(state) && (asksWarning || (follow && (discussed==='warning' || !discussed)))) {
      state.conversation.eunTopic='warning';
      return say('Eun looks at the speaker. “You could’ve told me to trust you. You let me hear it instead. That matters.”');
    }
    if (follow && discussed==='choice' && state.discovered.includes('s4'))
      return say('Eun points to the cargo hold on the ship diagram. “We can turn away from the bridge. That saves this crew, not the next one. The survey probe in the cargo hold can silence the beacon. We’d stop the pull, but we’d lose the signal that led us here.” Her hands stay off the controls.');
    state.conversation.eunTopic='course';
    if (state.discovered.includes('s3')) return say('Eun taps the old and new charts side by side. “Same thrust. Two different headings. Something out there is turning us without touching the controls.”');
    if (follow || /\b(?:why|course|drift|perfect|stars)\b/.test(text)) return say('Eun wipes a mark off the window and draws a fresh one. “Pick a star. Keep your eyes on it. The display says we’re dead on course, but that star keeps sliding sideways.”');
    return say('Eun keeps one hand on the helm. “The course display shows zero error. It’s too perfect.”');
  }
  if (!state.discovered.includes('s1')) return say('HORIZON says, “I haven’t checked the packet’s signature. The raw signal is on the bridge.”');
  const namedTopic = /\b(?:timestamp|time stamp|date|signature|signed|key|clock)\b/.test(text) ? 'timestamp'
    : /\b(?:voice|voiceprint|speaker|sounds)\b/.test(text) ? 'voiceprint' : null;
  const topic = namedTopic ?? (follow ? state.conversation.orionTopic : null) ?? 'timestamp';
  state.conversation.orionTopic = topic;
  if (topic === 'voiceprint') {
    if (!state.discovered.includes('s2'))
      return say('HORIZON says, “You have not run the voiceprint comparison. I can compare it with the bridge recordings when you’re ready.”');
    return say(follow
      ? '“I compared the rhythm of the words and how you form the vowels,” HORIZON says. “Both match your old bridge recordings. The voice sounds older, but a match is not proof of who sent it.”'
      : 'HORIZON says, “It matches your voice, aged by decades. That tells us who it sounds like, not when they spoke.”');
  }
  return say(follow
    ? '“A signature tells me which key signed the packet,” HORIZON says. “The date is written inside it. There is no independent clock in the packet to tell me when it was sent.”'
    : '“Our ship’s key signed this exact packet,” HORIZON says. “The packet says forty-two years from now. The signature is valid. The send time is still unknown.”');
}
