import { norm, plain } from './text.js';

/**
 * Intent layer. Returns { type, topic?, action?, text, meta, deferred, asked, reason? }.
 * type: ACTION | STATS | ADVICE | HELP | QUESTION | DIALOGUE | UNCLEAR | META
 * Only ACTION and DIALOGUE can advance time (and only if the engine resolves them).
 */

const HELP = [
  /\bconfus(?:ed|ing)\b/,
  /\b(?:i am|feel|feeling)\s+(?:so |really |totally |completely |a bit |kind of |very )?(?:lost|stuck|overwhelmed|clueless)\b/,
  /^(?:lost|stuck|help|help me|i need help|need help|please help|help please|can you help me|how do i play|how to play|how does this work|how does this game work|what is going on|what is happening|what are the rules|tutorial|instructions|commands|controls)$/,
  /\bdo not (?:understand|get it|get this|know what|know how|know where)\b/,
  /\bno idea\b/,
  /\b(?:not sure|unsure|uncertain) (?:what|how|where|which)\b/,
  /\bwhat (?:am i|are we|should i be|do i need to be|am i meant to be) (?:supposed to be |meant to be |trying to be )?(?:doing|trying)\b/,
  /\bwhat am i (?:supposed|meant) to do\b/,
  /\bwhat (?:is|was) (?:the|my) (?:goal|objective|point|plot|mission|purpose|aim)\b/,
  /\bwhat (?:is )?(?:going on|happening)\b/,
  /\bwhat can i do\b/,
  /\bwhat are my (?:options|choices)\b/,
  /\bwhere (?:do|should) i (?:start|begin)\b/,
  /\bwhat (?:do|can) i (?:even )?do here\b/,
];

const ADVICE = [
  /\bwhat (?:do )?you (?:recommend|suggest|advise)\b/,
  /\b(?:recommend|recommendation|recommendations|suggest|suggestion|suggestions|advice|advise|hint|hints|tip|tips)\b/,
  /\bwhat (?:should|shall|do|could|would|will) i (?:do|try)(?: next| now| then| first| from here)?(?: then)?$/,
  /\b(?:where|how) (?:should|shall) i (?:go|start|begin|proceed|continue|progress|approach)\b/,
  /\bwhat(?: is)?(?: the)? (?:next|best)(?: next)? (?:step|move|option|choice|action|thing)\b/,
  /^(?:what next|now what|what now|then what|what is next|next)$/,
  /\bwhat should i (?:focus on|prioriti[sz]e)\b/,
];

const NEG = /^(?:(?:please|but|and|well|so|ok|okay|hey|um)\s+)*(?:do not|never|stop|nope|not|no|i do not|i will not|i would not|i would rather not|i am not|i refuse|without|rather than|instead of|anything but)\b/;

const THEORY = [
  /\b(?:i )?(?:think|believe|suspect|guess|bet|reckon|theory)\b.*\b(?:killer|culprit|murderer|murder|did it|behind|responsible|guilty|traitor|doing this)\b/,
  /^(?:i )?accuse\b/,
  /\bwho (?:is|was) (?:the )?(?:killer|culprit|murderer|behind|responsible)\b/,
  /\bwho (?:killed|did it)\b/,
];

const HYP = /^(?:what if|suppose|imagine|hypothetically|if i|if we|would it|will it|could it|is it (?:safe|possible|wise|dangerous|risky|a good idea|okay|ok)|can i|could i|may i|am i able|should i|should we|do i (?:need|have) to|is there|are there|how (?:do|can|could|would|might|should) i|what happens (?:if|when)|what would happen|what would i|would i|will i|could we|can we|(?:i )?(?:wonder|was wondering|am wondering|am thinking|was thinking|am considering|might|maybe|perhaps|think i should|think we should|believe i should)\b)/;
const Q_START = /^(?:who|what|where|when|why|how|which|whose|whom)\b|^(?:do|does|did|can|could|would|will|should|is|are|am|was|were|have|has) (?:i|you|we|he|she|they|it|this|that|there|my|anyone|someone|any|your)\b|^(?:is|are|was|were) the\b/;

const FLUFF = /^(?:(?:and|then|now|ok|okay|so|well|alright|please|maybe|perhaps|um|uh|hey|just|next|first|actually|i guess|let us|i will|i want to|i would like to|i would love to|i am going to|i am trying to|i try to|i try|i am gonna|i decide to|i attempt to|i choose to|i can|try to|trying to|attempt to|try|i)\s+)+/;

const BREAK = /^(?:break ?through|breakthrough|advance (?:to |into )?(?:the |my )?(?:next )?(?:realm|stage|level)|level up|ascend|reach the next (?:realm|stage))\b/;
const CULT = /^(?:cultivate|cultivation|meditate|train|practice|practise|absorb|circulate|refine|temper|condense|channel|breathe)\b/;
const REST = /^(?:rest|sleep|recover|nap|heal|relax|camp|recuperate|recharge|take a (?:rest|break|nap))\b/;
const WAIT = /^(?:wait|stay|linger|pass (?:the )?time|hold (?:still|position)|stand by)\b/;
const FIGHT = /^(?:attack|fight|strike|punch|slash|shoot|stab|kick|hit|cast|duel|kill|ambush|assault|smash|blast|charge|tackle)\b/;
const TRAVEL = /^(?:run (?:to|towards?|back|away|home|up|down|out|into|inside|outside)|go|travel|walk|head|leave|enter|move|return|visit|proceed|climb|descend|sneak|hurry|rush|set off|make my way)\b/;
const INVEST = /^(?:run (?:an? |the |a full )?(?:\w+ )?(?:analysis|scan|test|check|diagnostic|sweep|trace)|find|investigate|inspect|search|examine|look|observe|check|test|analy[sz]e|probe|scan|read|decipher|figure|learn|discover|uncover|explore|scout|survey|trace|identify|detect|sense|scrutini[sz]e|study|watch|listen|smell|touch|dig|review|compare|peer|peek)\b/;
const OTHER = /^(?:take|grab|pick|use|equip|drink|eat|open|buy|sell|steal|give|offer|show|throw|push|pull|hide|jump|dance|sing|bow|wave|follow|carry|drop|light|burn|break|build|craft|write|draw|pray|wear|wield|lift|lock|unlock|close|knock|call|ring|press|turn|swim|fly|summon|scream|yell|laugh|cry|kneel|lean|sit|stand|stretch|bargain|trade|pay|bribe|disguise|swap|set|put|place|hold|catch|chase|escape|flee|avoid|block|dodge|defend|protect|help|save|rescue|signal)\b/;
const DIALOGUE = /^(?:say|tell|ask|talk|speak|greet|reply|answer|shout|whisper|chat|converse|thank|apologi[sz]e|introduce|confront|question|interrogate|persuade|convince|negotiate|plead|beg|warn|inform|salute)\b/;

function kindOf(r) {
  if (BREAK.test(r)) return 'breakthrough';
  if (CULT.test(r)) return 'cultivate';
  if (REST.test(r)) return 'rest';
  if (WAIT.test(r)) return 'wait';
  if (FIGHT.test(r)) return 'attack';
  if (TRAVEL.test(r)) return 'travel';
  if (INVEST.test(r)) return 'investigate';
  if (OTHER.test(r)) return 'improvise';
  return null;
}

function targetOf(r) {
  let t = r.split(' ').slice(1).join(' ');
  for (let i = 0; i < 4; i++) t = t.replace(/^(?:out|at|into|for|around|over|up|to|towards?|the|a|an|my|your|this|that|what|about)\s+/, '');
  return t.trim();
}

function infoTopic(s) {
  const regain = /\b(?:regain|restore|recover|increase|raise|gain|get more|improve|replenish|boost|refill)\b/;
  if (
    /^(?:show|check|view|display|see|give|open|pull up|list|tell)?\s*(?:me )?(?:my |the |your )?(?:current )?(?:stats?|status|character sheet|attributes|stat sheet)(?: screen| page| sheet)?$/.test(s) ||
    (/\b(?:my|me)\b.*\b(?:stats?|character sheet|attributes)\b/.test(s) && /\b(?:show|check|view|see|display|give|tell|what|open|list)\b/.test(s)) ||
    (/^(?:what|how much|how many|how|can you|could you|tell me|show me|give me)\b/.test(s) && /\b(?:hp|health|qi|energy|xp|experience|stamina|gold|reputation)\b/.test(s) && /\b(?:i|my|me)\b/.test(s) && !regain.test(s)) ||
    /^what (?:is|are) my (?:hp|health|qi|energy|xp|gold)\b/.test(s)
  ) return 'stats';
  if (/\b(?:inventory|backpack|what am i carrying|what items|my items|my gear|what i carry)\b/.test(s) || (/\bwhat do i have\b/.test(s) && !/\bhave to\b/.test(s))) return 'inventory';
  if (/\b(?:quest log|my quests?|current quest|current objective|objectives?|my mission|what is my (?:quest|mission|task))\b/.test(s)) return 'quests';
  if (/\b(?:where am i|current location|my location|what is this place|where is this|what place is this)\b/.test(s)) return 'location';
  if (/\b(?:my realm|my cultivation|cultivation (?:realm|level|stage)|what (?:level|realm|stage) am i|my (?:level|stage|rank))\b/.test(s)) return 'realm';
  if (/\b(?:my clues?|clue (?:log|list|journal)|what (?:clues|evidence) (?:do i have|have i)|what (?:do|have) (?:i|we) (?:know|learned|learnt|found|discovered|uncovered)|what do we know|case (?:notes|file|board))\b|^(?:open |check |read |show )?(?:my |the )?journal\??$/.test(s)) return 'clues';
  if (/\b(?:who is (?:here|around|nearby|present|there)|who (?:else )?is (?:here|nearby)|who can i talk to|people (?:here|nearby))\b/.test(s)) return 'npcs';
  if (/\b(?:what (?:day|time) is it|how many (?:days|turns)|how long (?:until|till|before)|when does)\b/.test(s)) return 'time';
  return null;
}

export function classify(raw) {
  let t = norm(raw);
  let meta = false;
  const mm = t.match(/^(?:\((?:story[ -]?direction|gm|ooc|meta|out of character)\)\s*[:\-]?|(?:story[ -]?direction|gm|ooc|meta|out of character)\s*[:\-])\s*(.*)$/);
  if (mm) { meta = true; t = mm[1]; }
  const parts = t.split(/\s*;\s*|\s+and then\s+/);
  const first = parts[0];
  const deferred = parts.slice(1).join('; ');
  const asked = /\?\s*["')\]]*$/.test(first);
  const s = plain(first);
  const res = (type, extra = {}) => ({ type, text: s, meta, deferred, asked, ...extra });

  if (meta) return infoTopic(s) === 'stats' ? res('STATS') : res('META');
  if (!/[a-z0-9]/.test(s)) return res('UNCLEAR', { reason: 'empty' });

  const w = s.replace(/"/g, '').split(' ').filter(Boolean);
  if (HELP.some(re => re.test(s))) return res('HELP');
  if (ADVICE.some(re => re.test(s)) && !/^i (?:suggest|recommend)\b/.test(s)) return res('ADVICE');
  const topic = infoTopic(s);
  if (topic === 'stats') return res('STATS');
  if (topic) return res('QUESTION', { topic });
  if (THEORY.some(re => re.test(s))) return res('QUESTION', { topic: 'theory' });
  if (NEG.test(s)) return res('UNCLEAR', { reason: 'negated' });

  const r = s.replace(FLUFF, '').trim();
  const known = kindOf(r) || DIALOGUE.test(r);
  if (w.length === 1 && !known) return res('UNCLEAR', { reason: 'too_short' });

  if (HYP.test(s)) return res('QUESTION', { topic: 'hypothetical', hypo: s.replace(HYP, '').replace(FLUFF, '').trim() });
  if (Q_START.test(s)) return res('QUESTION', { topic: 'general' });
  if (asked && known) return res('QUESTION', { topic: 'hypothetical', hypo: r });

  if (DIALOGUE.test(r) || s.includes('"')) return res('DIALOGUE', { target: targetOf(r) });
  const kind = kindOf(r);
  const firstPerson = /^(?:(?:and|then|now|ok|okay|so|well|please|maybe)\s+)*i\b/.test(s);
  if (kind) return res('ACTION', { action: { kind, verb: r.split(' ')[0], target: targetOf(r) } });
  if (w.length >= 2 && firstPerson) return res('ACTION', { action: { kind: 'improvise', verb: r.split(' ')[0], target: targetOf(r) } });
  return res('UNCLEAR', { reason: 'unrecognized' });
}

export { kindOf };
