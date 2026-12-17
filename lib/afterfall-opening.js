import {focusCharacter} from './character-memory.js';

const afterfall = world => world.id === 'a' && world.authored;
const reply = narration => ({narration, resolved: false});
const firstRule = 'Practice Rook’s hand signals';
const secondRule = 'Let Tomas call the roll';

export function afterfallOpening(world) {
  if (!afterfall(world)) return;
  return 'Three taps on the shelter door. Then a little girl asks her father to let her in.\n\n' +
    'Tomas stops halfway through threading a needle. “My daughter is asleep behind that curtain.” He doesn’t turn around to check.\n\n' +
    'Rook pulls an old radio onto the table and presses rewind. “Before somebody opens that door, listen to what it said yesterday.”';
}

export function afterfallChoices(world,state) {
  return afterfall(world) && state.location === 'shelter' && state.discovered.includes('a1') &&
    !state.afterfallSignal ? [firstRule,secondRule] : [];
}

export function afterfallEndingChoice({text,type}) {
  if (['question','advice','help','stats','meta','plan'].includes(type) ||
      /\?|\b(?:not|never|if|maybe|unless|when|after|before|would|could)\b/.test(text)) return;
  const command=text.trim().replace(/[.! ]+$/, '');
  if (/^(?:re-?salt|replace the salt on) (?:the )?(?:clean )?(?:vent )?grates?$/.test(command) ||
      /^(?:patch|seal|close|cover) (?:the )?(?:clean )?(?:(?:vent )?grates?|vents?) with (?:rock )?salt$/.test(command)) return 'salt';
  if (/^(?:lead|guide|take) (?:the )?(?:survivors|group|everyone|people|others) (?:out|to safety)(?: (?:through|via) (?:the )?(?:vents?|ventilation corridor))?$/.test(command) ||
      /^(?:evacuate|leave) (?:with )?(?:the )?(?:survivors|group|everyone|people|others)(?: through (?:the )?vents?)?$/.test(command)) return 'escape';
}

export function resolveAfterfallOpening(world,state,{text,type},move) {
  if (!afterfall(world) || state.ending) return;
  const routeTopic = /\b(?:salt|grate|stay|leave|evacuate|out through|which route|which option)\b/.test(text);
  const askingSurvivor = text.match(/^ask (?:(?:(?:medic )?(tomas))|(?:(?:survivor )?(rook))) (?:whether|if|about whether|what|which|how)\b/);
  if (state.discovered.includes('a4') && routeTopic &&
      (type==='question' || type==='advice' || askingSurvivor) &&
      !/\b(?:truth|clues|evidence|who is here|where am i)\b/.test(text)) {
    const place = world.locations.vents.name;
    const location = state.location === 'vents' ? ' You’re at the decision point now.' : ' Go to the '+place+' to make either choice.';
    const options = 'Stay and patch the grate: you keep the medicine and warm beds, but the voice knows where to find you. Leave through the vents: take what you can carry, then get everyone through single file.';
    if (askingSurvivor) {
      const survivor = askingSurvivor[1] ? 'Tomas' : 'Rook';
      if (state.location !== 'shelter') return reply(survivor+' is at the Evacuation Shelter. '+options+location+' I won’t choose for you.');
      const line = survivor === 'Tomas'
        ? 'Tomas pulls the medicine tin off the shelf. “If we leave, I can carry the medicine. I can’t promise everyone will make that climb easily.”'
        : 'Rook folds the blanket she used to muffle the radio. “We can’t take the beds. But I can get them through single file if they stay close.”';
      return reply(line+location+' Nothing has been decided.');
    }
    return reply(options+location+' I won’t choose for you.');
  }
  const signalQuestion = ['question','advice'].includes(type) &&
    /\b(?:hand signals?|signal|signals|call the roll|roll call|cot numbers)\b/.test(text) &&
    !/\b(?:truth|clues?|evidence)\b/.test(text);
  if (signalQuestion) {
    if (state.afterfallSignal === 'hands')
      return reply('You practiced Rook’s hand signals. A closed fist means stop. Two fingers means two people still coming. Follow the person you can see, not a voice from around the corner.');
    if (state.afterfallSignal === 'roll')
      return reply('You practiced Tomas’s roll call. He calls cot numbers, not names. Answer only while you can see his face.');
    if (!state.discovered.includes('a1'))
      return reply('Listen to the recording before choosing a signal. Rook has it at the shelter.');
    const advice = 'Rook’s signals work without voices, as long as you can see the person ahead. Tomas’s roll call tells you who’s missing, but only answer if you can see him.';
    return reply(advice + (state.location === 'shelter'
      ? ' Pick one to practice with the group.'
      : ' Go to Evacuation Shelter to practice one with the group.'));
  }
  const plain = text.trim().replace(/[.! ]+$/, '');
  const plan = /^(?:practice|rehearse|use) (?:rook's |the )?hand signals$/.test(plain) ? 'hands'
    : /^(?:let|have) (?:medic )?tomas (?:call|take) (?:the )?roll$/.test(plain) ? 'roll' : null;
  if (plan) {
    if (state.location !== 'shelter') return reply('Choose a signal with the others back at the shelter.');
    if (!state.discovered.includes('a1')) return reply('Listen to the recording first. You need to know what you’re up against.');
    if (state.afterfallSignal) return reply('Everyone has already practiced the signal. No one changes it now.');
    state.afterfallSignal = plan;
    focusCharacter(state,plan === 'hands' ? 'Rook' : 'Medic Tomas');
    return move(plan === 'hands'
      ? 'Rook lifts a closed fist: stop. She holds up two fingers: two people still coming. Tomas shows the signs to his daughter without waking anyone else. You try them once with the lights off.'
      : 'Tomas tears the blank edge off an old triage sheet. He writes where everyone sleeps, no names. “I’ll call the cot numbers. Answer only while you can see my face.” He makes the group practice once.');
  }
  if (['help','meta'].includes(type)) return;
  const named = text.match(/^(?:ask|question|greet|talk to|speak to|hello|hi) (?:the )?(?:(?:medic )?(tomas)|(?:survivor )?(rook))\b/);
  const focus = state.conversation?.person;
  const follow = /^(?:ask (?:him|her|them) (?:why|how|what)(?:[.!? ]*$| (?:that|he|she|they)\b)|why[.!? ]*$|what (?:do you|does that) mean[.!? ]*$)/.test(text)
    && !/\b(?:tomas|rook)\b/.test(text);
  let person = named ? (named[1] ? 'Medic Tomas' : 'Rook') : follow ? focus : null;
  if (person !== 'Medic Tomas' && person !== 'Rook') return;
  if (state.location !== 'shelter') return reply(person + ' is back at the shelter.');
  if (!named && (/^ask him\b/.test(text) && person === 'Rook' || /^ask her\b/.test(text) && person === 'Medic Tomas'))
    return reply('Do you mean Tomas or Rook? Neither has acted on your question.');
  if (named && /\b(?:tomas\s+(?:and|or)\s+rook|rook\s+(?:and|or)\s+tomas)\b/.test(text))
    return reply('Ask Tomas or Rook first. They don’t agree on how to keep the group together.');
  focusCharacter(state,person);
  if (person === 'Rook') return reply(follow || /\b(?:why|how|signal|signals|lights|together)\b/.test(text)
    ? 'Rook holds up a fist. “A voice can get around a corner. This can’t. You only stop when you see the person ahead of you stop.”'
    : 'Rook turns down the radio. “Ask me how we kept people together when the lights went out.”');
  const copy = state.discovered.includes('a1');
  return reply(follow || /\b(?:why|daughter|girl)\b/.test(text)
    ? 'Tomas keeps his eyes on the curtain. “My daughter calls me Pa. The voice said Father. That’s what stopped my hand.”'
    : copy ? '“Same pause twice,” Tomas says. “A real kid doesn’t ask like that.” He moves his chair between the door and the cot.'
    : '“I almost answered it,” Tomas says. “I knew she was in here. I still reached for the latch.”');
}

export function afterfallEnding(world,state,id) {
  if (!afterfall(world) || !state.afterfallSignal) return '';
  if (state.afterfallSignal === 'hands') return id === 'escape'
    ? 'At the last bend, Rook’s fist goes up. Two people have fallen behind in the dark. You wait for her two fingers to drop before anyone moves again.'
    : 'Something knocks from the empty end of the corridor. Rook gives the stop signal. Nobody gets up until she brings her hand down.';
  return id === 'escape'
    ? 'At the far grate Tomas calls the cot numbers, face lit by your flashlight. For the first time that night he hears his daughter’s real voice.'
    : 'Tomas calls the cot numbers. From beyond the grate, the voice says a name instead. The child behind the curtain answers only when she can see her father.';
}
