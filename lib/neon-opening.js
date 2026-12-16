import {focusCharacter} from './character-memory.js';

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

export function neonChoices(world, state) {
  return isNeon(world) && state.location === 'scene' && state.discovered.includes('n1') &&
    !state.neonReport && !state.sceneEvents.includes('seal') ? [sign, wait] : [];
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

export function resolveNeonOpening(world, state, intent, move) {
  const {text,type}=intent;
  if (!isNeon(world) || state.ending) return;
  const clean = normalizeCommand(text);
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
    if (state.location !== 'scene') return say('The report is with Pike at the crime scene.');
    if (state.neonReport) return say(state.neonReport === 'signed'
      ? 'You and Pike have already filed the report.' : 'You already chose to keep that finding out of the report.');
    if (!state.discovered.includes('n1')) return say('Check the footage before you decide what goes in the report.');
    if (state.sceneEvents.includes('seal')) return say('The seal has been lifted and the first report is closed. You can still finish the case.');
    state.neonReport = choice;
    focusCharacter(state, 'Officer Pike');
    if (choice === 'private') return move('You leave the box blank. Pike reaches for his pen, then puts it down. “All right. But if they ask, I’m not saying we checked it.” Only you have the clock comparison.');
    const pike = state.relationships.find(r => r.name === 'Officer Pike');
    if (pike) pike.trust += 1;
    state.npcKnowledge['Officer Pike'] = [...new Set([...(state.npcKnowledge['Officer Pike'] ?? []), 'n1'])];
    return move('You write “forty minutes” in the empty box and sign beside it. Pike reads it twice. Then he adds his initials and sends a copy to dispatch. There’s a record now that neither of you can quietly take back.');
  }

  const active = state.conversation?.person === 'Officer Pike';
  const named = /^(?:ask|question|talk to|speak to|greet|hello|hi)(?: the)?(?: officer)? pike\b|^(?:ask|question|talk to)(?: the)? officer\b(?! pike)/.test(text);
  const follow = active && /^(?:ask him (?:why|what)|why[?!. ]*$|what (?:does that|do you) mean[?!. ]*$)/.test(text) &&
    !/\b(?:quill|mara|doctor)\b/.test(text);
  if (!named && !follow) return;
  if (type === 'help' || type === 'meta') return;
  if (state.location !== 'scene') return say('Officer Pike is at the crime scene.');
  focusCharacter(state, 'Officer Pike');
  if (state.neonReport === 'signed') return say('Pike taps the dispatch receipt. “Your name and mine. If someone changes the report here, dispatch still has the original.”');
  if (state.neonReport === 'private') return say('Pike looks at the empty box. “When you have enough to put it all together, come back. Until then I’ll leave that blank.”');
  if (follow || /\b(?:why|report|sign|quill dynamics)\b/.test(text)) return say('Pike lowers his voice. “One complaint against the camera contract already disappeared. I don’t want to put another guess on paper. A time stamp we can check? That’s different.”');
  return say('“The screen says ‘LIVE,’” Pike says. “That’s a label, not a test.” He turns the monitor so you can see the clock for yourself.');
}

export function neonEnding(world, state, id) {
  if (!isNeon(world) || !state.neonReport) return '';
  if (state.neonReport === 'signed') return id === 'police'
    ? 'Pike attaches the dispatch copy to the case. “They can go after my camera inspection,” he says. “They can’t say we changed the timeline after the arrest.”'
    : 'When tower security tries to clear the desk, Pike holds up the dispatch receipt. The original clock comparison is already on record. They leave the recorder where it is.';
  return id === 'police'
    ? 'Pike reads your clock comparison for the first time. “I can file this now,” he says. The case goes through, but the first report will always have that box blank.'
    : 'The onlookers see the recorder. There’s no dispatch copy of your first finding, so you stay to give your own statement before anyone can reduce the night to a rumor.';
}
