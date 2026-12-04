const act=narration=>({narration,resolved:true});
const say=narration=>({narration,resolved:false});
const JADE='Jae’s watch token';
export const warnJae='Warn Jae about the third bell';
export const askJae='Ask Jae to check the watch roster';

export function openingNarration(world) {
  const signal=world.variant==='fire'?'A red-gold flame folds back toward your hand.':
    world.variant==='dual'?'You have a Fire and Water, Normal Grade root. Both colors rise at once and steam drifts over the stone.':
    world.variant==='wood'?'You have a Wood root, Normal Grade. A green shoot splits the pillar’s wooden frame.':
    'You touch the stone. Even the reflection in its polish goes out.';
  return 'You return seven years into the past to the sound of Jae stealing the last sweet bun from your pocket. In your first life you left one at his grave every winter. He grins with his mouth full.\n\n'+
    '“You can have it back when you pass,” he says. Examiner Lin calls you to the testing pillar. '+signal+
    '\n\nThree nights from now, at the third bell, Jae is supposed to die. Last time, the sect tore itself apart over it. Right now he’s alive, and he’s about to walk back to his post.';
}

export function resolveOpening(world,state,intent) {
  if(world.id!=='h') return;
  const {text,type}=intent;
  const named=/\bjae\b/.test(text);
  const memory=/\b(?:remember the (?:first life|last life|third bell)|what (?:do i remember|happened) (?:in my first life|last time|in the future)|what do i know about the third bell)\b/.test(text);
  if (memory) return say('You remember Jae at the third bell, three nights after this test. You remember the bell cutting off halfway through. You saw the aftermath, not who did it. Knowing what happens is not the same as having proof.');
  if (!named) return;
  const past=state.quests.some(q=>q.title==='The chamber beneath the plaza'&&q.status==='completed');
  const choice=state.openingChoice;
  const inPlaza=state.location===world.setting;
  const guarded=/\?/.test(text)||['question','help','advice','stats','meta','restart'].includes(type)||
    /\b(?:could|would|maybe|if|never|don't|do not|instead of)\b/.test(text);
  const roster=/\b(?:roster|duty sheet|watch list|check (?:your |the )?(?:shift|watch))\b/.test(text);
  const warning=/\b(?:warn|tell|whisper|say|let)\b.*\b(?:third bell|in three nights|in three days|future|danger|die|death|kill|watch out)\b/.test(text);
  if (past) {
    if (!inPlaza) return say('You last saw Jae at the Testing Plaza after the chamber was secured.');
    return say('Jae turns the watch token over in his hand. “Still here. You can stop counting my breaths now.”');
  }
  if (!inPlaza) return say('Jae is on watch at the Testing Plaza.');
  if (choice) {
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
  if (state.openingChoice==='warning') {
    state.inventory.push({name:JADE,qty:1});
    return ' Jae unties his spare watch token and presses it into your palm. “For the night you got right.”';
  }
  if (state.openingChoice==='roster') {
    state.npcKnowledge['Examiner Lin'].push('ordered-roster-audit');
    return ' Lin lays Jae’s copy beside the altered register. The two together give him grounds to order an audit. Jae nudges your elbow. “Next time, just tell me what you’re afraid of.”';
  }
  return '';
}
