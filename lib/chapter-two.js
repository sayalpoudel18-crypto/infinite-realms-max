import {cultivationProfile,techniqueCommand,techniqueTail} from './cultivation.js';

const TITLE = 'The Bell Beneath the Rain';
const COURT = 'Rain Court';
const TOWER = 'Bell Tower';
const ARCHIVE = 'Sect Archive';
const LIN = 'Examiner Lin';
const WEN = 'Wen Ruo';
const SUI = 'Marshal Sui';
const MEI = 'Courier Mei';
const say = narration => ({narration, resolved: false});
const act = narration => ({narration, resolved: true});
const at = (state, where) => state.location === where;
const person = state => ({
  [COURT]: SUI, [TOWER]: MEI, [ARCHIVE]: WEN,
  'Azure Sect — Testing Plaza': LIN,
})[state.location];

const clues = {
  ledger: 'The night ledger records 12 people admitted under the south gate. The council’s copy lists none.',
  witness: 'Mei carried an order instructing the tower watch to mute the bell. She kept the waxed duplicate.',
  bell: 'The rope was wrapped in felt from inside the locked watchroom; a keyholder deliberately silenced it.',
};
// Optional ways to establish the same second lead; the normal investigation always works.
const rootLeads = {
  fire: {skill:'Ember Thread',where:ARCHIVE, target:'wax seal', aliases:/\b(?:wax|seal)\b/,
    scene:'You warm the wax until the top layer turns clear. Wen puts down his pen. “There. Two stamps, one on top of the other.” The council’s crest hides the mark of the bell watch.',
    proof:'The wax seal was stamped twice. The council’s crest covers the bell watch’s original mark.'},
  wood: {skill:'Vital Bloom',where:ARCHIVE,target:'pulp scrap',aliases:/\b(?:pulp|scrap|paper fibers)\b/,
    scene:'The torn paper drinks in your Wood Qi. Its fibers rise just enough for Wen to match them to the missing edge of the dispatch. “This didn’t tear in the rain. Someone pulled the order out.”',
    proof:'Paper fibers from the watch dispatch match the scrap left in the council’s records.'},
  dual: {skill:'Stillwater Veil',where:TOWER,target:'bell mark',aliases:/\b(?:bell mark|watch mark|chalk mark|chalk)\b/,
    scene:'You hold a thin sheet of water between the rain and the wall. Mei wipes the dry chalk with her sleeve; a second mark shows underneath. “That’s the watch’s code for holding the bell. I never thought to look under it.”',
    proof:'The watch’s chalk mark for holding the bell was painted over.'},
  void: {skill:'Hollow Draw',where:TOWER,target:'silent knot',aliases:/\b(?:silent knot|knot|void trace)\b/,
    scene:'You draw the stray Qi from the knot. It settles into a handprint on the inner latch. Mei takes a step back. “The latch was shut. Whoever did that was already in the watchroom.”',
    proof:'A Qi imprint under the knot confirms the bell was silenced from inside the locked room.'},
};
const leadFor = state => rootLeads[state.rootPath ?? 'void'];
const leadCommand = lead => 'Use '+lead.skill+' on the '+lead.target;
const finales = {
  public: {title: 'A Bell for Everyone', xp: 5, rep: 3, outer: 3, council: -2,
    line: 'You read the two records aloud in Rain Court and leave copies where both houses can see them. Wen keeps the originals for the hearing. The outer disciples demand an open hearing. Sui cannot bury the discrepancies now, but the council stops returning your messages.'},
  inquiry: {title: 'Witness Under Seal', xp: 4, rep: 1, outer: 0, council: 2,
    line: 'Lin locks the evidence in a case with two keys and gives one to Wen. The court agrees to question witnesses under seal. Mei’s name stays out of the record, but the official account does not change today.'},
  bargain: {title: 'The South Gate Opens', xp: 4, rep: 1, outer: 2, council: 1,
    line: 'Mei carries a copy to the shelter. You agree to hold back public release until Sui opens the south gate and names a second keeper. The twelve people get a safe route home, but you will have to watch Sui keep his word.'},
};

const stageQuest = s => s.quests.find(q => q.title === TITLE);
const mark = (s, name, token) => { const list = s.npcKnowledge[name] ?? []; s.npcKnowledge[name] = [...new Set([...list, token])]; };
const adjust = (s, name, delta) => {
  let thing = s.relationships.find(rel => rel.name === name);
  if (!thing) s.relationships.push(thing = {name, trust: 0});
  thing.trust = Math.max(-5, Math.min(5, thing.trust + delta));
};
const know = (c, name) => Boolean(c.evidence[name]);
const ready = c => know(c, 'ledger') && (know(c, 'witness') || know(c, 'bell') || know(c, 'rootLead'));
// Mentioning a venue, person, or gate isn't a commitment to use the evidence.
function chapterDecision(text) {
  const evidence=/\b(?:evidence|proof|ledger|ledgers|records|duplicate order)\b/.test(text);
  const lin=/^(?:give|take|bring|hand|show|present|entrust)\b(?: (?:examiner )?lin\b|.*\bto (?:examiner )?lin\b)/.test(text);
  if (lin && evidence) return 'inquiry';
  if (evidence && (/^(?:publish|announce|release|expose)\b/.test(text) ||
      /^(?:read|show|present)\b.*\b(?:publicly|aloud|to (?:the )?(?:public|crowd)|to everyone)\b/.test(text))) return 'public';
  if (/^(?:make|strike) (?:a |the )?(?:deal|bargain) with (?:marshal )?sui\b/.test(text) ||
      /^(?:bargain|negotiate) with (?:marshal )?sui\b.*\b(?:south gate|deal|bargain)\b/.test(text) ||
      /^offer (?:marshal )?sui (?:a |the )?(?:deal|bargain)\b/.test(text)) return 'bargain';
}
const clip = (text, n=260) => text.length > n ? text.slice(0,n-1) + '…' : text;

export function chapterSuggestions(world, state) {
  const c = state.chapterTwo;
  if (!c) return ['Read Wen Ruo’s sealed letter', 'Cultivate', 'Show me my stats'];
  if (c.ending) return ['Recap the story', 'Cultivate', 'Rest'];
  const opts = [];
  if (!know(c, 'ledger')) opts.push(at(state, ARCHIVE) ? 'Compare the night ledger' : 'Go to the Sect Archive');
  if (!know(c, 'witness')) opts.push(at(state, TOWER) ? 'Ask Mei about the bell order' : 'Go to the Bell Tower');
  if (!know(c, 'bell') && at(state, TOWER)) opts.push('Inspect the bell rope');
  if (ready(c)) {
    opts.unshift(at(state, COURT) ? 'Publish the evidence in Rain Court' : 'Go to Rain Court',
      at(state, world.setting) ? 'Give Lin the evidence for a private inquiry' : 'Go to the Testing Plaza');
    if (know(c, 'witness')) opts.splice(2, 0, at(state, COURT) ? 'Make a deal with Sui to open the south gate' : 'Go to Rain Court');
  }
  const lead=leadFor(state);
  if (lead?.where===state.location && !know(c,'rootLead') && !know(c,'bell') && !ready(c) &&
      cultivationProfile(world,state)?.techniques.some(t=>t.name===lead.skill&&t.unlocked)) opts.unshift(leadCommand(lead));
  return [...new Set([...opts,'Review the chapter evidence'])].slice(0,5);
}

export function resolveRootLead(world,state,intent) {
  const commanded=techniqueCommand(intent.text);
  if (world.id!=='h'||!commanded) return;
  const c=state.chapterTwo, lead=Object.values(rootLeads).find(x=>commanded===x.skill.toLowerCase()&&x.aliases.test(intent.text));
  if (!lead) return;
  if (lead!==leadFor(state)) return say('That approach needs a different spirit-root path. You can investigate the bell rope or ask Mei about the order instead. No Qi or time spent.');
  if (['question','stats','help','advice','meta','restart'].includes(intent.type) ||
      /\?|\b(?:if|would|could|maybe|don'?t|do not|never|instead of)\b/.test(intent.text)) {
    return say('That technique can reveal evidence at the '+lead.where+' during Chapter II. Asking does not spend Qi or time.');
  }
  const target=techniqueTail(intent.text)?.match(/^on (?:the |a )?(.+)$/)?.[1];
  if (intent.deferred || !target || (target!==lead.target && target.match(lead.aliases)?.[0]!==target))
    return say('No Qi or time spent. Send “'+leadCommand(lead)+'” on its own to follow this lead at the usual cost.');
  if (!c) return say('That lead opens in Chapter II. No Qi or time spent.');
  if (c.ending) return say('The hearing is over. You can still review the chapter evidence.');
  if (!at(state,lead.where)) return say('That clue is at the '+lead.where+'. No Qi or time spent.');
  if (know(c,'rootLead')) return say('You already found this clue: '+c.evidence.rootLead);
  const skill=cultivationProfile(world,state)?.techniques.find(t=>t.name===lead.skill);
  if (!skill?.unlocked) return say('You haven’t unlocked '+lead.skill+' yet. You can compare the ledgers, inspect the bell rope, or ask Mei for the order instead.');
  const a=state.stats;
  if (a.qi<skill.qi || a.energy<skill.energy) return say('You need '+skill.qi+' Qi and '+skill.energy+' energy. Rest or cultivate first.');
  a.qi-=skill.qi; a.energy-=skill.energy;
  state.techniqueMastery ??= {};
  state.techniqueMastery[skill.name]=Math.min(6, skill.uses+1);
  if (!know(c,'bell')) a.xp++;
  c.evidence.rootLead=lead.proof;
  mark(state,person(state),'witnessed-root-technique');
  if (ready(c)) stageQuest(state).description='You have enough proof to go public or give it to Lin. To bargain with Sui, bring Mei’s order.';
  return act('**'+skill.name+'**\n\n'+lead.scene+'\n\n'+lead.proof);
}

export function resolveChapterTwo(world, state, intent) {
  const {text, type, action} = intent;
  let c = state.chapterTwo;
  // Questions or conditional/hypothetical language must never choose for the player.
  const planned = /\b(?:if|would|could|maybe|don'?t|do not|never|instead of|unless|(?:after|once|when|before|as soon as) (?:i|we|you|resting))\b/.test(text);
  const advisory = ['question','stats','help','advice','meta','restart'].includes(type) || planned || text.includes('?');
  const start = /^(?:open|read|inspect|follow|accept|take|break|start|continue|check)\b.*\b(?:sealed letter|(?:the |wen(?: ruo)?(?:'s)? )?letter|letter from wen|chapter (?:two|2)|bell beneath the rain)\b/.test(text);
  if (!c) {
    if (!start || advisory) return;
    c = state.chapterTwo = {evidence: {}, ending: null};
    state.quests.push({title: TITLE, status: 'active',
      description: 'Go to the Sect Archive. Compare the night ledgers. Then check the Bell Tower.'});
    const warned = state.npcKnowledge[WEN]?.includes('warned');
    const jae = state.openingChoice==='warning' ? ' Jae has added a note in his cramped handwriting. He volunteered to stand outside the hearing.' :
      state.openingChoice==='roster' ? ' Wen has attached a notice confirming Lin’s audit. Someone has started destroying other records before it can begin.' : '';
    const testimony=state.npcKnowledge['Guard Jae']?.includes('named-roster-witness')
      ? ' In the margin Jae has written, “They asked me to take my name off the statement. I told them to learn to spell it instead.”' : '';
    const trial=state.prismTrialPath==='guided'
      ? ' Lin has left his seal beneath the letter. “Come in by my door,” he wrote. “They don’t get to question my student without me there.”'
      : state.prismTrialPath==='independent'
        ? ' Wen adds a line: “They read out your trial result at the meeting. You put no examiner’s name beside yours. That makes you harder to order around, and easier to blame.”' : '';
    return act('**Chapter II: ' + TITLE + '**\n\n' +
      (warned ? 'Wen’s letter begins, “Last time you brought me a warning. This time I owe you one.”' : 'The letter is unsigned. You recognize Wen’s handwriting from folio seven.') +
      ' “The bell did not ring the night Ren was caught. The council wants the night ledger destroyed.”'+jae+testimony+trial+'\n\nThe rain has started. Go to the Sect Archive to compare the records, or find the courier at the Bell Tower.');
  }
  const next = () => chapterSuggestions(world,state).map(x=>'• '+x).join('\n');
  const isEvidence = /\b(?:chapter evidence|our clues|what evidence|what conclusions|what do we know|what did we find)\b/.test(text) ||
    /^(?:read|review|list|show me) (?:the |my |our )?(?:evidence|clues?)[.!? ]*$/.test(text);
  const updateObjective = () => {
    stageQuest(state).description = ready(c)
      ? 'You have enough proof. Go public, give it to Lin, or make a deal with Sui if you have Mei’s order.'
      : know(c,'ledger') ? 'The ledgers don’t match. Check the bell, ask Mei, or follow a clue suited to your root.'
      : 'Go to the Sect Archive and compare the two ledgers.';
  };
  if (isEvidence) return say(Object.keys(c.evidence).length
    ? '**What you can prove**\n\n' + Object.values(c.evidence).map(x=>'• '+x).join('\n')
    : 'Wen’s letter is a warning, not proof. The archive and the tower are your leads.');
  if (c.ending) {
    const repeated = /\b(?:publish|inquiry|bargain|deal|south gate|release the evidence)\b/.test(text);
    if (repeated || chapterDecision(text)) return say('You already chose **' + c.ending.title + '**. The decision and its consequences stand.');
    return;
  }
  if (start) return say('Wen’s letter is already open.\n\n'+next());
  const inChapterLocation = [COURT,TOWER].includes(state.location);
  const places = [
    [COURT,/\b(?:rain court|outer court|rain courtyard|court steps)\b/],
    [TOWER,/\b(?:bell tower|watchroom|tower stairs)\b/],
    [ARCHIVE,/\b(?:sect archive|archives?|records hall)\b/],
    [world.setting,/\b(?:testing plaza|plaza)\b/],
  ];
  const place = places.find(([,aliases])=>aliases.test(text))?.[0];
  const travel = action === 'travel' || /^(?:make my way|visit|climb up|head back|run to)\b/.test(text);
  if (travel && place && !advisory) {
    if (place===state.location) return say('You are already at **'+place+'**.\n\n'+next());
    state.location = place;
    return act(place===COURT ? 'Rain Court smells of wet cloth and ink. Marshal Sui watches the disciples gather. “If you want the council to listen, bring something it cannot explain away.”' :
      place===TOWER ? 'Mei sits on the tower steps oiling a lantern. Inside, the bell sways without a sound.' :
      place===ARCHIVE ? 'Wen pulls two ledgers apart and lays them end to end. “Only one of these is mine.”' :
      'At the Testing Plaza, Lin has cleared the last test fixture away. He leaves one lamp lit for you.');
  }
  if (/^(?:(?:take a )?look around|look\s*[.!?]*$|what do i see|describe the scene|who(?:'s| is) (?:here|nearby))\b/.test(text) && person(state)) {
    const who = person(state), lead=leadFor(state);
    const opportunity=lead?.where===state.location && !know(c,'rootLead') &&
      cultivationProfile(world,state)?.techniques.some(t=>t.name===lead.skill&&t.unlocked) ?
      ' Your root gives you another lead: '+leadCommand(lead)+'.' : '';
    return say((at(state,TOWER) ? 'The bell hangs above a narrow watchroom. Its rope vanishes behind the watchroom door. Mei is on the steps, looking at the rain instead of at you.' :
      at(state,COURT) ? 'Water runs down the notice board. Sui is here, along with outer disciples waiting to hear why the south gate stayed shut.' :
      who===WEN ? 'Wen stands behind two open ledgers. The room smells of damp paper.' : 'Lin is here under a single lamp. The examination tables are empty.')+opportunity);
  }
  const endings = chapterDecision(text);
  if (endings && advisory)
    return say('You haven’t made a decision yet. When you’re ready, give the action on its own.\n\n'+next());
  if (endings) {
    if (!ready(c)) return say('You need the ledger discrepancy and independent proof first.\n\n'+next());
    if (endings==='bargain' && !know(c,'witness')) return say('Sui won’t bargain on an inference alone. Ask Mei for the duplicate order at the Bell Tower.');
    const where=endings==='inquiry' ? world.setting : COURT;
    if (!at(state,where)) return say('You can make that choice at **'+where+'**.');
    const end=finales[endings];
    c.ending={id:endings,title:end.title};
    const witnessOutcome = c.promise && know(c,'witness')
      ? ' Mei spots a copy with her courier mark covered. Wen keeps the unaltered original safe. “You remembered,” she says.'
      : '';
    const rootOutcome = know(c,'rootLead') && !know(c,'witness') && !know(c,'bell')
      ? ' Wen adds your technique’s finding to the record separately from the ledgers.'
      : '';
    const line = end.line + witnessOutcome + rootOutcome;
    Object.assign(stageQuest(state),{status:'completed',description:line});
    state.stats.xp+=end.xp; state.stats.reputation+=end.rep;
    state.factions.push({name:'Outer Disciples',standing:end.outer},{name:'Inner Council',standing:end.council});
    adjust(state,endings==='inquiry' ? LIN : SUI,endings==='public' ? -1 : 2);
    return act('**'+end.title+'**\n\n'+line+'\n\nYou gain '+end.xp+' XP. Chapter II is complete. Continue to Chapter III when you’re ready.');
  }
  const search = action === 'investigate' || /^(?:pull|check|study|compare|open|inspect|read|trace|look at)\b/.test(text);
  if (search && !advisory && /\b(?:night ledger|two ledgers|council(?:'s)? copy|records|ledger)\b/.test(text)) {
    if (!at(state,ARCHIVE)) return say('Both ledgers are at the Sect Archive. Wen won’t carry the originals out in this rain.');
    if (know(c,'ledger')) return say('You already copied the discrepancy: '+clues.ledger);
    c.evidence.ledger = clues.ledger;
    state.stats.xp++;
    mark(state,WEN,'matched-ledgers');
    updateObjective();
    return act('Wen holds each page to the same lamp. The inks look identical until the second line. “Twelve names,” he says. “Someone wants the sect to think they never came home.”\n\n'+clues.ledger);
  }
  if (search && !advisory && /\b(?:bell rope|rope|felt|watchroom|clapper)\b/.test(text)) {
    if (!at(state,TOWER)) return say('The rope and the watchroom are at the Bell Tower.');
    if (know(c,'bell')) return say('You already recorded how the rope was muffled.');
    c.evidence.bell = clues.bell;
    if (!know(c,'rootLead')) state.stats.xp++; updateObjective();
    return act('Behind the watchroom door you find the rope wrapped in gray felt. The knot faces inward. Anyone who did this had to be inside when the door was locked.\n\n'+clues.bell);
  }
  const addressingMei = /\b(?:mei|courier)\b/.test(text) || (at(state,TOWER) && /^(?:ask|tell|talk|speak|thank|reassure|promise|ask about)\b/.test(text) && !/\b(?:lin|sui|wen)\b/.test(text));
  if (addressingMei) {
    if (!at(state,TOWER)) return say('Mei is waiting at the Bell Tower.');
    if (/\b(?:promise|trust|safe|protect|thank|reassure|keep.*(?:safe|secret))\b/.test(text) && !advisory) {
      if (c.promise) return say('Mei nods once. “I remember what you said. You don’t have to say it twice.”');
      c.promise=true; adjust(state,MEI,1); mark(state,MEI,'promised-care');
      return act('Mei finally looks up. “Then talk about the order first, not about who carried it.” She moves closer so the watch can’t hear.');
    }
    // A question spoken to Mei is dialogue. A question about whether to
    // approach her, or an intention to ask later, must not award evidence.
    const spokenQuestion = !planned && /^(?:ask (?:courier )?(?:mei|her) |(?:courier )?mei[:,] +)(?:who|what|why|how)\b/.test(text);
    if (/\b(?:order|bell|witness|what happened|why|mean|ledger|who)\b/.test(text) &&
        (spokenQuestion || !advisory && type==='dialogue')) {
      if (know(c,'witness')) return say('Mei touches the oilcloth pouch at her belt. “You have the duplicate. The seal is how you prove it is real. Don’t let anyone tell you I just misheard the bell.”');
      c.evidence.witness=clues.witness; state.stats.xp++; updateObjective(); adjust(state,MEI,1); mark(state,MEI,'gave-duplicate-order');
      return act((c.promise ? 'Mei puts the waxed duplicate in your palm. “I’m trusting what you said.”' : 'Mei checks the watchroom door twice before holding out an oilcloth pouch.')+' “I carried this order. I didn’t know who was outside.”\n\n'+clues.witness);
    }
    return say(know(c,'witness') ? '“I just want them home,” Mei says. “Whatever you do with the order, remember that.”' : 'Mei rubs oil off her thumb. “I know what the bell should sound like. I heard nothing that night.”');
  }
  if (type==='dialogue' && person(state) && (inChapterLocation || /\b(?:ledger|south gate|court|council|chapter|letter|bell)\b/.test(text))) {
    return say(at(state,COURT) ? (ready(c) ? 'Sui dips his head toward the notice board. “You can make your case to everyone, or give me a specific condition. I won’t answer a rumor.”' :
      'Sui puts down his brush. “Tell me what is written, not what people think I wanted.”') :
      at(state,ARCHIVE) ? 'Wen slides the two copies closer. “Start at the south gate entry. If you think it’s a copying error, look at what came after it.”' :
      'Lin moves the lamp to the middle of the bench. “I can protect a witness during an inquiry. I cannot make the court act if we bring it nothing.”');
  }
  if (type==='question' && /\b(?:where|what.*happened|reason|why|what.*next|what now)\b/.test(text) && inChapterLocation) {
    return say(clip(stageQuest(state).description)+'\n\n'+next());
  }
}
