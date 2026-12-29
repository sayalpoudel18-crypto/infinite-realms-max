import {supplyCommand} from './sect-supplies.js';
import {techniqueCommand} from './cultivation.js';
import {resourceField} from './stat-query.js';

const investigation = /^(?:try to )?(?:find out|investigate|inspect|search|study|examine|look|observe|check|compare|review|listen|read|scan|trace|test)\b/;
const dialogue = /^(?:try to )?(?:hello|hi|hey|greetings|say|ask|tell|talk|speak|show|present|give|hand|reply|answer|question|greet|whisper|thank|warn|inform|introduce|wave)\b/;

// Find command boundaries in the original text so dialogue keeps its punctuation and case.
function firstCommand(message) {
  const separator = /[;；]|\s+and\s+then\s+/iy;
  const quoteEnd = {'"':'"', '“':'”', "'":"'", '‘':'’'};
  const word = /[\p{L}\p{M}\p{N}_]/u;
  let closingQuote;
  for (let i = 0; i < message.length; i++) {
    const ch = message[i];
    if (closingQuote) {
      // In a single-quoted span, O'Neill and it’s are not the end of the quote.
      if (ch === closingQuote && (!["'",'’'].includes(ch) || !word.test(message[i + 1] ?? '')))
        closingQuote = undefined;
      continue;
    }
    const singleStart = (ch === "'" || ch === '‘') && !word.test(message[i - 1] ?? '') &&
      /\S/u.test(message[i + 1] ?? '');
    if (ch === '"' || ch === '“' || singleStart) {
      closingQuote = quoteEnd[ch];
      continue;
    }
    separator.lastIndex = i;
    const match = separator.exec(message);
    if (match) return {raw: message.slice(0, i).trim(), deferred: Boolean(message.slice(separator.lastIndex).trim()), incompleteQuote: false};
  }
  return {raw: message.trim(), deferred: false, incompleteQuote: Boolean(closingQuote)};
}

// A plan with a prerequisite is not permission to spend a turn now.
const training = /^(?:try to )?(?:cultivate|train|meditate|practice cultivation)\b/;
const resting = /^(?:rest|sleep|recover|take a (?:break|rest)|catch (?:my|our) breath)\b/;
const travel = /^(?:go|travel|journey|walk|head|leave|enter|return|backtrack)\b/;
const actionCanWait = text => training.test(text) || resting.test(text) || techniqueCommand(text) || travel.test(text);
const prerequisite = /\s+(only if|if|unless|after|before|once|when|as soon as)\s+(.+)/;
// Keep names such as “The Room After Dark” valid travel destinations.
const temporalTravelPrerequisite = /\s+(after|before|once|when|until|as soon as)\s+((?:i|we|you|it|they|he|she|resting|sleeping|recovering)\b.*)/;
const conditionalTravelPrerequisite = /\s+(only if|if|unless)\s+(.+)/;
const leadingPrerequisite = /^(if|unless|after|before|once|when|as soon as)\s+(.+?)(?:,\s*|\s+then\s+)(.+)/;
function actionPlan(text) {
  const lead = text.match(leadingPrerequisite);
  const tail = travel.test(text) ? text.match(temporalTravelPrerequisite) ?? text.match(conditionalTravelPrerequisite)
    : actionCanWait(text) ? text.match(prerequisite) : null;
  const match = tail ?? (lead && actionCanWait(lead[3]) ? lead : null);
  if (!match) return;
  return ['after','once','when','as soon as'].includes(match[1]) && /^(?:(?:i|we) (?:rest|sleep|recover|(?:have )?(?:already )?rested)|(?:i|we)'ve rested|resting)\b/.test(match[2])
    ? 'rest-first' : 'wait';
}

export function interpret(message) {
  const command = firstCommand(message);
  const text = command.raw.normalize('NFKC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').toLowerCase().replace(/\s+/g,' ').trim();
  let m = text.replace(/\b(?:spirit|spiritual|spirt|sprit|sprite|spirrit|sprirt|spirtual|spirti|spiriit|spriti|spiirt)[ -]+(?:toots?|rooots?|rotts?|rootos?|rotos?|rot(?:s)?|root(?:s)?)\b/g, 'spirit root').replace(/^(?:please[, ]+|i (?:want to |will |would like to )?|let's )+/, '');
  m = m.replace(/^(?:quietly|carefully|slowly|gently)\s+/, '');
  // Only correct the leading question word for a complete read-only root
  // identity query. Never autocorrect an ambiguous or paid action.
  if(/^(?:waht|whta) (?:is|are) (?:my|the) (?:spirit )?root[.!? ]*$/.test(m))m=m.replace(/^(?:waht|whta)/,'what');
  if(/^(?:whats|wahts|whts) (?:my|the) (?:spirit )?root[.!? ]*$/.test(m))m=m.replace(/^(?:whats|wahts|whts)/,"what's");
  const is = (type, action) => ({type, action, text: m, ...command});
  if (/^(?:(?:can|could|would) (?:i|you|we)\s+)?(?:(?:reset|restart)(?: (?:my |the |this )?(?:game|campaign|story|adventure|playthrough)\b| with (?:a |an )?[^?;]+\b(?:spirit )?root[.!? ]*$|[.!? ]*$)|start over\b|start (?:a )?(?:new|fresh) (?:game|campaign|playthrough)\b)/.test(m) && !/\b(?:don't|do not|never|without)\b/.test(m)) return is('restart');
  if (/^(?:story direction|gm guidance|out of character|ooc|meta)\b/.test(text)) return is('meta');
  if (/\b(?:confused|lost on what|don'?t understand|what(?:'s| is) going on|what am i supposed to do|explain (?:the situation|my objective))\b|^(?:help|i(?:'m| am) lost)[.! ]*$/.test(text)) return is('help');
  if (/\b(?:don'?t|do not|not going to|won't|never|instead of)\b/.test(text)) return is(text.includes('?') ? 'question' : 'unclear');
  if (/^(?:what (?:do you recommend|should i do|do i do next|are my options)|where should i|(?:give me )?(?:some )?advice|recommend (?:a|my) next step|any (?:tips|recommendations))\b/.test(m)) return is('advice');
  if (resourceField(m)) return is('stats');
  if (/^(?:(?:show|list|display|check) (?:me )?(?:my |the )?|what (?:are|is) (?:my |the )?|how much )?(?:my )?(?:stats|attributes|character sheet|status screen|hp|health|energy|qi|xp|inventory|quest log|quests|objectives|cultivation realm|realm|level)\b/.test(m)) return is('stats');
  if (/^(?:where (?:can|could) i go|what now|what would you do|what can i do)\b/.test(m)) return is('advice');
  const plan = actionPlan(m);
  if (plan) return {...is('plan'), plan};
  if (/\b(?:only if|unless|if i|if we|maybe i should)\b/.test(text) && !dialogue.test(m)) return is('question');
  if (/^(?:follow|go|walk|head|approach)\s+.+\s+(?:and|to)\s+(?:ask|talk|speak|tell)\b/.test(m)) return is('dialogue');
  if (/^(?:my )?(?:spirit root|root grade|root elements?)[.!? ]*$/.test(m)) return is('question');
  if (/^(?:show (?:me )?(?:my )?(?:clues|evidence)|clue log)\b/.test(m)) return is('question');
  if (dialogue.test(m)) return is('dialogue');
  if (text.includes('?') || /^(?:who|what|where|when|why|how|can|could|would|should|is|are|do|does|did|if|suppose|imagine|hypothetically)\b/.test(m)) return is('question');
  const supply=supplyCommand(m.replace(/[.! ]+$/,''));
  if(supply)return is('action',supply);
  if (/^(?:train|cultivate) (?:to|until) (?:the )?next stage[.! ]*$/.test(m)) return is('action', 'train-stage');
  if (training.test(m)) return is('action', 'train');
  if (resting.test(m)) return is('action', 'rest');
  if (investigation.test(m)) return is('action', 'investigate');
  if (/^(?:go|travel|journey|walk|head|leave|enter|return)\b/.test(m)) return is('action', 'travel');
  if (/^(?:attack|fight|strike|punch|slash|shoot|cast)\b/.test(m) || /^(?:spar (?:with|against)|practice against) (?:the )?training effigy\b/.test(m)) return is('action', 'fight');
  return is('unclear');
}
