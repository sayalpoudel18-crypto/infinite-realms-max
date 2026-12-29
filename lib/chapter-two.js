import {jaeBooksLetter,jaeBooksHearing} from './jae-books.js';
import {sectNavigation} from './sect-travel.js';
import {cultivationProfile,techniqueCommand,techniqueTail,recoveryFirst} from './cultivation.js';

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
  metal:{skill:'Silver Thread',where:TOWER,target:'bell hinge',aliases:/\b(?:bell hinge|hinge)\b/,
    scene:'You send a thread of Metal Qi around the hinge of the watchroom bell. One surface answers with a dull note. Mei opens the cover and finds a felt strip pushed beneath it. “Someone did this from the inside.”',
    proof:'The felt strip beneath the bell hinge confirms someone worked on the bell from inside the bolted watchroom.'},
  earth:{skill:'Stonepress Form',where:TOWER,target:'threshold dust',aliases:/\b(?:threshold dust|dust imprint)\b/,
    scene:'You steady the loose dust along the watchroom threshold without forcing it into the gap. Two overlapping impressions become clear. Mei points to the inner edge. “That one was made after the door was bolted.”',
    proof:'Overlapping pressure impressions in the threshold dust show that someone worked on the bell side of the bolted watchroom door.'},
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
// A finale must identify this chapter's case, its recipient, and the actual
// decision. Broad evidence keywords alone are not permission to end the hearing.
const clean=text=>text.trim().replace(/[.!? ]+$/,'');
const currentCase="(?:(?:the|my|our|this) )?(?:(?:chapter (?:ii|2|two) |chapter |bell |current )?(?:evidence|proof)|(?:chapter (?:ii|2|two) |chapter |bell |current |two )records|(?:two|night) ledgers|(?:night ledger|two ledgers) and mei's (?:duplicate |bell )?order)";
const lin="(?:examiner )?lin";
const sui="(?:marshal )?sui";
const court="(?:in|at) (?:the )?rain court";
const privatePurpose="(?: for (?:a |the )?(?:private|sealed) inquiry)?";
const inquiryPattern=new RegExp('^(?:give|take|bring|hand|show|present|entrust) (?:'+lin+' '+currentCase+'|'+currentCase+' to '+lin+')'+privatePurpose+'$');
const publicPattern=new RegExp('^(?:(?:publish|announce|release|expose) '+currentCase+'(?: '+court+'| publicly| to (?:the )?(?:public|crowd))?|(?:read|show|present) '+currentCase+' (?:publicly|aloud(?: to everyone| to (?:the )?(?:public|crowd))?|to everyone|to (?:the )?(?:public|crowd))(?: '+court+')?)$');
const bargainPattern=new RegExp('^(?:(?:make|strike) (?:a |the )?(?:deal|bargain) with '+sui+'(?: to open (?:the )?south gate)?|(?:bargain|negotiate) with '+sui+' (?:to open (?:the )?south gate|about opening (?:the )?south gate)|offer '+sui+' (?:a |the )?(?:deal|bargain)(?: to open (?:the )?south gate)?)$');
function chapterDecision(text) {
  const command=clean(text);
  if(inquiryPattern.test(command))return 'inquiry';
  if(publicPattern.test(command))return 'public';
  if(bargainPattern.test(command))return 'bargain';
}
const oldRecord=/\b(?:first chapter|chapter (?:i|1|one)\b|ren's|jae's|duty sheet|watch token|investigation notes|prologue|old records|earlier evidence)\b/;
const decisionCandidate=text=>/^(?:publish|announce|release|expose)\b/.test(text) ||
  /^(?:read|show|present)\b.*\b(?:aloud|publicly|to everyone|to (?:the )?(?:public|crowd))\b/.test(text) ||
  /^(?:give|take|bring|hand|show|present|entrust)\b.*\b(?:lin|inquiry)\b/.test(text) ||
  /^(?:make|strike|offer|bargain|negotiate)\b.*\b(?:sui|deal|bargain|south gate)\b/.test(text);
const chapterReview=/^(?:(?:read|review|list|show(?: me)?) (?:the |my |our )?(?:chapter (?:ii |2 |two )?(?:evidence|clues?)|evidence|clues?)|(?:what (?:evidence|conclusions|clues) (?:do (?:i|we) have|have (?:i|we) found|can (?:i|we) prove)|what do (?:i|we) know(?: so far)?|what did (?:i|we) find(?: so far)?|our clues|what evidence|what conclusions))[.!? ]*$/;
const evidenceTopic=[
  ['ledger',/^(?:review|read back|what (?:does|did)|what (?:is|was) (?:in|on)) (?:the |my |our )?(?:night ledger|two ledgers|ledger discrepancy|council(?:'s)? copy)(?: (?:say|show|prove))?[.!? ]*$/],
  ['witness',/^(?:review|read back|what (?:does|did)|what (?:is|was) (?:in|on)) (?:the |my |our )?(?:mei's (?:duplicate |bell )?order|waxed duplicate|duplicate order|bell order)(?: (?:say|show|prove))?[.!? ]*$/],
  ['bell',/^(?:review|read back|what (?:does|did)|what (?:is|was) (?:in|on)) (?:the |my |our )?(?:bell rope|felt knot|watchroom evidence)(?: (?:say|show|prove))?[.!? ]*$/],
  ['rootLead',/^(?:review|read back|what (?:does|did)|what (?:is|was) (?:in|on)) (?:the |my |our )?(?:root (?:clue|evidence|finding)|qi (?:clue|evidence|finding))(?: (?:say|show|prove))?[.!? ]*$/]
];
const physicalLedger=/^(?:compare|check|study|open|inspect|read|examine|look at|investigate|search) (?:the )?(?:night ledger|night ledgers|two ledgers|council(?:'s)? copy|ledger|ledgers)(?: (?:at|in) (?:the )?sect archive)?[.! ]*$/;
const physicalBell=/^(?:pull|check|study|open|inspect|read|trace|look at|examine|investigate|search) (?:the )?(?:bell rope|rope|felt|felt knot|watchroom|clapper|muffled bell rope)(?: (?:at|in) (?:the )?bell tower)?[.! ]*$/;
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
  if (state.stats.hp>0 && lead?.where===state.location && !know(c,'rootLead') && !know(c,'bell') && !ready(c) &&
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
  if (a.hp<=0) return say(recoveryFirst+' You can investigate by hand. No Qi or time spent.');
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
    if(intent.deferred||intent.incompleteQuote)return say('Read Wen’s sealed letter as a separate action when you are ready. Chapter II has not started.');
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
      ' “The bell did not ring the night Ren was caught. The council wants the night ledger destroyed.”'+jae+testimony+trial+jaeBooksLetter(state)+'\n\nThe rain has started. Go to the Sect Archive to compare the records, or find the courier at the Bell Tower.');
  }
  const next = () => chapterSuggestions(world,state).map(x=>'• '+x).join('\n');
  const isEvidence = chapterReview.test(text);
  const updateObjective = () => {
    stageQuest(state).description = ready(c)
      ? 'You have enough proof. Go public, give it to Lin, or make a deal with Sui if you have Mei’s order.'
      : know(c,'ledger') ? 'The ledgers don’t match. Check the bell, ask Mei, or follow a clue suited to your root.'
      : 'Go to the Sect Archive and compare the two ledgers.';
  };
  if (isEvidence) return say(Object.keys(c.evidence).length
    ? '**What you can prove**\n\n' + Object.values(c.evidence).map(x=>'• '+x).join('\n')
    : 'Wen’s letter is a warning, not proof. The archive and the tower are your leads.');
  const recorded=evidenceTopic.find(([,pattern])=>pattern.test(text));
  if(recorded) {
    const id=recorded[0], value=c.evidence[id];
    return say(value?'**Recorded Chapter II evidence**\n\n'+value+'\n\nReviewing it does not spend time.':
      'You have not recorded that Chapter II evidence yet. '+(id==='ledger'?'Compare the night ledger in the Sect Archive.':id==='witness'?'Ask Mei about the bell order at the Bell Tower.':id==='bell'?'Inspect the bell rope at the Bell Tower.':'Follow a lead suited to your root.')+' No evidence discovered.');
  }
  if(!state.chapterThree){const navigation=sectNavigation(world,state,intent);if(navigation)return navigation;}
  if (c.ending) {
    const repeated = /\b(?:publish|inquiry|bargain|deal|south gate|release the evidence)\b/.test(text);
    if (repeated || chapterDecision(text)) return say('You already chose **' + c.ending.title + '**. The decision and its consequences stand.');
    return;
  }
  if (start) return say('Wen’s letter is already open.\n\n'+next());
  const inChapterLocation = [COURT,TOWER].includes(state.location);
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
  const tentative = text.replace(/^(?:should (?:i|we)|can (?:i|we)|could (?:i|we)|would (?:i|we)|what (?:happens if|would happen if|if) (?:i|we))\s+/,'');
  const endingInquiry = tentative!==text && chapterDecision(tentative);
  if (endingInquiry || endings && (advisory || intent.deferred || intent.incompleteQuote || /\bor\b/.test(text)))
    return say('You haven’t made a decision yet. Public evidence lets the disciples demand a hearing. A private inquiry protects named witnesses. A bargain with Sui opens the gate if you have Mei’s order. When you’re ready, give the action on its own.\n\n'+next());
  if (!endings && decisionCandidate(tentative)) {
    const message=oldRecord.test(text)
      ? 'The earlier examination and chamber records are from Chapter I. This hearing needs the night ledger and independent evidence from Chapter II.'
      : /\b(?:deal|bargain|negotiate)\b/.test(text)
        ? 'Sui’s offer concerns opening the south gate and protecting the twelve people. A different bargain does not choose that ending.'
        : 'That wording does not commit the current Chapter II case to a public release or a private inquiry.';
    return say(message+' You haven’t made a decision yet. Review your chapter evidence or send one of these choices on its own.\n\n'+next());
  }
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
    const line = end.line + witnessOutcome + rootOutcome + jaeBooksHearing(state);
    Object.assign(stageQuest(state),{status:'completed',description:line});
    state.stats.xp+=end.xp; state.stats.reputation+=end.rep;
    state.factions.push({name:'Outer Disciples',standing:end.outer},{name:'Inner Council',standing:end.council});
    adjust(state,endings==='inquiry' ? LIN : SUI,endings==='public' ? -1 : 2);
    return act('**'+end.title+'**\n\n'+line+'\n\nYou gain '+end.xp+' XP. Chapter II is complete. Continue to Chapter III when you’re ready.');
  }
  const namedAdvice=/^(?:ask|question|talk to|speak to) (?:the )?(?:(?:examiner )?(lin)|(?:marshal )?(sui)|(?:wen(?: ruo)?|records keeper|archivist))\b.*\b(?:inquiry|private|evidence|proof|hearing|public|publish|bargain|deal|gate|choice|options|what should (?:i|we) do)\b/.exec(text);
  if(namedAdvice){
    const who=namedAdvice[1]?LIN:namedAdvice[2]?SUI:WEN;
    const here=who===LIN?world.setting:who===SUI?COURT:ARCHIVE;
    if(!at(state,here))return say(who+' is at '+here+'. No choice has been made.');
    if(!ready(c))return say(who===LIN?'Lin says, “A private hearing needs actual evidence. Bring the ledger discrepancy and another independent finding.”':
      who===SUI?'Sui says, “I can’t bargain on a rumor. Bring the two ledger entries and independent evidence.”':
      'Wen says, “Compare the ledger entries first, then find out what happened at the tower.”');
    if(who===LIN)return say('Lin closes the case with one hand. “A sealed inquiry would protect named witnesses. I can’t promise the council will correct the public record today.” You can give him the Chapter II evidence if that is your choice.');
    if(who===SUI)return say(know(c,'witness')?
      'Sui points to the gate list. “Give me time before publishing it, and I’ll open the south gate and name a second keeper. You’ll have to hold me to that.” No bargain has been made.':
      'Sui says, “The rope and the ledgers are enough to question the story. They are not enough for my bargain. Bring Mei’s duplicate order.” No bargain has been made.');
    return say('Wen separates the copies. “Publish them and the outer disciples can demand a hearing. A private inquiry protects witnesses but keeps the official record closed for now.” No choice has been made.');
  }
  const search = action === 'investigate' || /^(?:pull|check|study|compare|open|inspect|read|trace|look at)\b/.test(text);
  if (search && /\b(?:night ledger|two ledgers|council(?:'s)? copy|records|ledger)\b/.test(text)) {
    if(advisory||intent.deferred||intent.incompleteQuote||!physicalLedger.test(text))
      return say('No new evidence discovered. To examine the actual Chapter II ledgers, say “Compare the night ledger” at the Sect Archive. To read a finding you already recorded, say “Review the night ledger”.');
    if (!at(state,ARCHIVE)) return say('Both ledgers are at the Sect Archive. Wen won’t carry the originals out in this rain.');
    if (know(c,'ledger')) return say('You already copied the discrepancy: '+clues.ledger);
    c.evidence.ledger = clues.ledger;
    state.stats.xp++;
    mark(state,WEN,'matched-ledgers');
    updateObjective();
    return act('Wen holds each page to the same lamp. The inks look identical until the second line. “Twelve names,” he says. “Someone wants the sect to think they never came home.”\n\n'+clues.ledger);
  }
  if (search && /\b(?:bell rope|rope|felt|watchroom|clapper)\b/.test(text)) {
    if(advisory||intent.deferred||intent.incompleteQuote||!physicalBell.test(text))
      return say('No new evidence discovered. To examine the actual Chapter II rope, say “Inspect the bell rope” at the Bell Tower. To read a finding you already recorded, say “Review the bell rope”.');
    if (!at(state,TOWER)) return say('The rope and the watchroom are at the Bell Tower.');
    if (know(c,'bell')) return say('You already recorded how the rope was muffled.');
    c.evidence.bell = clues.bell;
    if (!know(c,'rootLead')) state.stats.xp++; updateObjective();
    return act('Behind the watchroom door you find the rope wrapped in gray felt. The knot faces inward. Anyone who did this had to be inside when the door was locked.\n\n'+clues.bell);
  }
  const addressingMei = /\b(?:mei|courier)\b/.test(text) || (at(state,TOWER) && /^(?:ask|tell|talk|speak|thank|reassure|promise|ask about)\b/.test(text) && !/\b(?:lin|sui|wen)\b/.test(text));
  if (addressingMei) {
    if (!at(state,TOWER)) return say('Mei is waiting at the Bell Tower.');
    if(oldRecord.test(text))return say('Mei says, “That earlier record is not the bell order I carried. Ask me about the bell order if you want to follow this lead.” No evidence discovered.');
    if(intent.deferred||intent.incompleteQuote||/\band\s+(?:go|walk|travel|tell|ask|show|rest|cultivate|train|inspect|read|examine|publish|give|hand)\b/.test(text))return say('Speak to Mei about one thing at a time. No evidence or promise was recorded.');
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
