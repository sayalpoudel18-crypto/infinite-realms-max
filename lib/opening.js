import {jaeBooksCheckIn} from './jae-books.js';
import {focusCharacter} from './character-memory.js';

const act=narration=>({narration,resolved:true});
const say=narration=>({narration,resolved:false});
const JADE='Jae’s watch token';
export const warnJae='Warn Jae about the third bell';
export const askJae='Ask Jae to check the watch roster';
export const askJaeMotive='Ask Jae why he took the watch';
export const checkOnJae='Check on Jae';
export const showJae='Show Jae the signed order';
const witness='named-roster-witness';

export function openingNarration(world) {
  const signal=world.variant==='metal'?'You have a Metal root, Normal Grade. A clear note rings from the testing pillar although nobody has struck it.':world.variant==='earth'?'You have an Earth root, Normal Grade. Dust settles in a ring along the old fracture instead of falling.':
    world.variant==='fire'?'A red-gold flame folds back toward your hand.':
    world.variant==='dual'?'You have a Fire and Water, Normal Grade root. Both colors rise at once and steam drifts over the stone.':
    world.variant==='wood'?'You have a Wood root, Normal Grade. A green shoot splits the pillar’s wooden frame.':
    'You touch the stone. Even the reflection in its polish goes out.';
  return 'You return seven years into the past to the sound of Jae stealing the last sweet bun from your pocket. In your first life you left one at his grave every winter. He grins with his mouth full.\n\n'+
    '“You can have it back when you pass,” he says. Examiner Lin calls you to the testing pillar. '+signal+
    '\n\nThree nights from now, at the third bell, Jae is supposed to die. Last time, no one could tell you why he was alone. Right now he’s alive, and he’s about to walk back to his post.';
}

export function resolveOpening(world,state,intent) {
  if(world.id!=='h') return;
  const {text,type}=intent;
  const named=/\bjae\b/.test(text);
  const inPlaza=state.location===world.setting;
  const pronounFollow=/^(?:(?:try to )?(?:ask|tell|show|say|speak to) (?:him|them|you)\b|(?:ask|tell me|can you explain) (?:why|what|how)(?:\s|[.!?]|$)|(?:why|what does (?:it|that) mean|what do you mean|how so|tell me more)[.!? ]*$)/.test(text);
  const approachFollow=/^(?:go|walk|head|approach|follow)(?: (?:over|up))?(?: to)? (?:him|them) (?:and|to) (?:ask|talk|speak)\b/.test(text);
  const other=/\b(?:lin|examiner|wen|archivist|mei|courier|sui|marshal)\b/.test(text);
  const follow=!named && !other && state.conversation?.person==='Guard Jae' &&
    (pronounFollow || approachFollow) && !/\b(?:prism|pillar|roots?|cultivat\w*|realm|test|stats)\b/.test(text);
  const memory=/\b(?:remember the (?:first life|last life|third bell)|what (?:do i remember|happened) (?:in my first life|last time|in the future)|what do i know about the third bell)\b/.test(text);
  if (memory) return say('You remember Jae at the third bell, three nights after this test. You remember the bell cutting off halfway through. You saw the aftermath, not who did it. Knowing what happens is not the same as having proof.');
  if (!named && !follow) return;
  if (['restart','help','stats','meta'].includes(type)) return;
  if (/^(?:try to )?(?:tell|show|give|present|hand|ask|warn|inform|report) (?:the )?(?:(?:examiner|archivist) )?(?:lin|wen)\b/.test(text)) return;
  const past=state.quests.some(q=>q.title==='The chamber beneath the plaza'&&q.status==='completed');
  const choice=state.openingChoice;
  const guarded=follow || intent.deferred || intent.incompleteQuote || /\?/.test(text)||['question','help','advice','stats','meta','restart'].includes(type)||
    /\b(?:could|would|maybe|if|never|don't|do not|instead of|after|before|once|when|until|unless|later)\b/.test(text);
  const roster=/\b(?:roster|duty sheet|watch list|check (?:your |the )?(?:shift|watch))\b/.test(text);
  const warning=/\b(?:warn|tell|whisper|say|let)\b.*\b(?:third bell|in three nights|in three days|future|danger|die|death|kill|watch out)\b/.test(text);
  if ((intent.deferred || intent.incompleteQuote) && (warning || roster || /\b(?:signed order|requisition)\b/.test(text)))
    return say('Ask or show Jae one thing at a time. No warning, roster or witness choice has been made.');
  if (inPlaza) focusCharacter(state,'Guard Jae');
  if (past) {
    if (!inPlaza) return say('You last saw Jae at the Testing Plaza after the chamber was secured.');
    if (/\b(?:how (?:are|is)|alright|all right|okay|watch fee|sister)\b/.test(text)) {
      if(jaeBooksCheckIn(state))return say(jaeBooksCheckIn(state));
      return say('“Shaken,” Jae says. “And I’m still asking them for the watch fee. I turned up for my shift. They’re the ones who changed it.”');
    }
    if (/\b(?:check on|see|talk to|what .*now)\b/.test(text)) {
      const thanks=choice==='warning'
        ? '“My sister said I owe you a bun. I told her the guard I asked to cover the third bell gets one too.”'
        : choice==='roster'
          ? '“My sister says I need to stop bringing work home. I told her the blank witness line was the one thing worth copying.”'
          : '“I’m going to see my sister. I thought I’d have to work through supper. I don’t mind being wrong about that.”';
      return say('Jae takes off his duty belt and leaves it on the bench. '+thanks+(jaeBooksCheckIn(state)?' '+jaeBooksCheckIn(state):''));
    }
    return say('Jae leans against the rail. “Lin took me off the watch. I’m going home before anyone decides to put my name on another sheet.”');
  }
  if (!inPlaza) return say('Jae is on watch at the Testing Plaza.');
  const motive=/\b(?:why|reason|sister|watch fee)\b/.test(text) && /\b(?:watch|shift|duty|post|sister|fee)\b/.test(text);
  if (motive && !/\b(?:roster|ren|order|proof|witness|signed)\b/.test(text)) {
    return say('Jae pulls his duty slip out of his sleeve. “First paid watch they’ve given me. My sister starts school next week. The shop will let me take her books if I can put down a deposit.” He folds it again. “I’m not giving up the shift just because I’m nervous.”');
  }
  const order=/\b(?:ren|requisition|signed (?:order|paper)|murder plan)\b/.test(text);
  if (order && /\b(?:show|give|hand|tell|present|ask|what|would|could)\b/.test(text)) {
    if (!state.inventory.some(item=>item.name==='Ren’s signed order'&&Number.isSafeInteger(item.qty)&&item.qty>0))
      return say('“I can tell you my next shift,” Jae says. “But if there’s an order with Ren’s seal, I need to see it.” You haven’t found that order yet.');
    const notes=state.npcKnowledge['Guard Jae'] ?? [];
    if (notes.includes(witness))
      return say('Jae taps the signature. “That’s the seal I saw. I’ll tell Lin myself. You don’t have to speak for me.”');
    const showOrder=/^(?:try to )?(?:show|give|hand|present) (?:(?:guard )?jae (?:the |ren's |my )?(?:signed order|requisition)|(?:the |ren's |my )?(?:signed order|requisition) to (?:guard )?jae)[.! ]*$/.test(text);
    if (guarded || !showOrder)
      return say('Jae looks from you to the folded paper. “Is that about my shift?” You can show him the signed order or take it straight to Lin.');
    state.npcKnowledge['Guard Jae']=[...notes,witness];
    const reaction=choice==='warning'
      ? '“I believed you,” he says. “I was hoping you were wrong.”'
      : choice==='roster'
        ? 'He sets his copy beside the order. One makes sense of the other.'
        : '“You could’ve taken this straight to Lin. Thanks for coming to me first.”';
    return act('Jae smooths the fold in the order. '+reaction+' “I watched Ren’s clerk change the roster. He said he was correcting a mistake. I can tell Lin exactly what I saw.” Jae offers to go with you.');
  }
  if (choice) {
    if (follow && choice==='warning') return say('Jae checks that no one is listening. “I don’t know what happens at the third bell. But you looked like you’d already lost me. That’s enough reason not to go alone.”');
    if (follow && choice==='roster') return say('Jae taps the empty witness line. “A witness signs if they approve a shift change. Nobody signed mine. I copied it so they can’t say I was sent down there by mistake.”');
    if (choice==='warning') return say('Jae keeps his voice low. “Third bell. I heard you. I’m not going alone.”');
    return say('Jae taps the corner of the duty sheet he copied for you. “You have my original posting. Find something we can put next to it.”');
  }
  if ((warning||roster)&&guarded) return say('You can warn Jae about what you remember, or ask him to check the roster without telling him why. Neither has happened yet.');
  if (warning) {
    state.openingChoice='warning';
    state.npcKnowledge['Guard Jae']=['third-bell-warning'];
    state.relationships.push({name:'Guard Jae',trust:2});
    return act('Jae waits for you to laugh. When you don’t, he sets the half-eaten bun down. “I don’t know how you know that,” he says. “But I know how you say my name when you’re scared. I’ll take a second guard.”');
  }
  if (roster && /^(?:ask|tell|show|check|compare|inspect|look)\b/.test(text)) {
    state.openingChoice='roster';
    state.npcKnowledge['Guard Jae']=['copied-duty-sheet'];
    state.inventory.push({name:'Copy of Jae’s duty sheet',qty:1});
    state.relationships.push({name:'Guard Jae',trust:1});
    return act('Jae lays a finger on his name. It’s been moved to the lower stairs on the night of the third bell. The witness line is blank. He copies both lines. “If they change it again, we’ll know.” He gives you the copy without asking how you knew to look.');
  }
  if (/\b(?:look|ask|who|talk|speak|greet|tell|hi|hello|where)\b/.test(text))
    return say('Jae is your friend and a junior guard. He catches you staring at his hands. “It’s a night shift. I’ve done a hundred.” Not this one, you think.');
}

export function openingPayoff(state) {
  const testified=state.npcKnowledge['Guard Jae']?.includes(witness)
    ? ' When Lin asks about the change, Jae steps forward before you can answer. “I saw the clerk move my name. Put that in the record.” Lin writes it down and lets Jae read it back.' : '';
  if (state.openingChoice==='warning') {
    state.inventory.push({name:JADE,qty:1});
    return testified+' Jae unties his spare watch token and presses it into your palm. “For the night you got right.”';
  }
  if (state.openingChoice==='roster') {
    state.npcKnowledge['Examiner Lin'].push('ordered-roster-audit');
    return testified+' Lin lays Jae’s copy beside the altered register. The two together give him grounds to order an audit. Jae nudges your elbow. “Next time, just tell me what you’re afraid of.”';
  }
  return testified;
}
