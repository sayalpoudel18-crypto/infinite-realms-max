import {focusCharacter} from './character-memory.js';

const isCourtStory = world => world.id === 'v' && world.authored;
const say = narration => ({narration, resolved: false});
const callWitness = 'Ask Odile to testify';
const protectWitness = 'Keep Odile out of it';

export function villainessOpening(world) {
  if (!isCourtStory(world)) return;
  return 'The first time you saw this contract, your father’s lands were already gone. Now it’s on your desk a year early, and the ink is still wet.\n\n' +
    'Odile sets the household ledger beside it. “I signed for the delivery. Crown seal, court courier. It looked proper.” She starts to close the book but keeps a finger between the pages.\n\n' +
    'At your trial, the Chancellor called that signature proof your house had agreed. This time, you can look at the seal before anyone else signs.';
}

export function villainessDescription(world,state,id,arrival=false) {
  if (!isCourtStory(world) || id !== 'court') return;
  return state.sceneEvents.includes('hearing') || (arrival && state.turn + 1 >= world.deadline.turn)
    ? 'A clerk pins up the summons and opens the docket for tomorrow’s hearing. There is a place to file your evidence.'
    : 'The judges’ seats are empty. A clerk is cleaning yesterday’s ink off the desk. No hearing has been called yet.';
}

export function villainessChoices(world,state) {
  return isCourtStory(world) && state.location === 'study' && state.discovered.includes('v1')
    && !state.odileWitness ? [callWitness,protectWitness] : [];
}

const publicCase = /^(?:present|submit|file|hand|give|take|bring)\b.*\b(?:at|to|before|with|in) (?:the )?(?:court(?: hearing)?|judges?|hearing|clerk)$/;
const privateCase = /^(?:confront|meet|speak (?:to|with)|talk (?:to|with))\b.*\b(?:voss|chancellor)\b.*\b(?:privately|in private|alone)$/;
const goodProof = /\b(?:deeds|evidence|proof|ink samples?|case)\b/;
const courtMention = /\b(?:court|judges?|hearing|clerk|public(?:ly)?)\b/;
const privateMention = /\b(?:voss|chancellor|private(?:ly)?)\b/;
const talkAboutChoice = 'At the hearing, the judges can strike the contract from the public record. Taking the evidence to Voss privately puts pressure on him to withdraw it without a public ruling.';
const cleanCommand = text => text.trim().replace(/[.! ]+$/, '');

export function villainessEndingChoice(intent) {
  const {type,text}=intent, command=cleanCommand(text);
  if (intent.deferred || ['question','advice','help','meta','stats'].includes(type) || text.includes('?') ||
      /\b(?:not|never|if|unless|whether|or|maybe|before|after|instead|without|but|then)\b/.test(command)) return;
  if (courtMention.test(command) && privateMention.test(command)) return;
  if (publicCase.test(command) && goodProof.test(command)) return 'court';
  if (privateCase.test(command)) return 'chancellor';
}

export function resolveVillainess(world,state,intent,move) {
  const {text,type}=intent;
  if (!isCourtStory(world) || state.ending) return;
  const cmd = cleanCommand(text);
  const asksOptions = (['question','advice','help'].includes(type) || text.includes('?')) &&
    (courtMention.test(text) && privateMention.test(text) ||
     /\b(?:ending|end this|what are my options|what should i do|what do i do next)\b/.test(text));
  const action = villainessEndingChoice(intent);
  const proofReady = state.discovered.includes('v4');
  const comparingRoutes = courtMention.test(text) && privateMention.test(text);
  if ((asksOptions && (proofReady || comparingRoutes)) || (action && !proofReady)) {
    if (!proofReady) return say('You need the full proof before choosing how to settle the case. Follow the current lead in your journal.');
    const witness = state.odileWitness === 'private' ? ' You promised to keep Odile’s name out of it.' :
      state.odileWitness === 'testify' ? ' Odile has agreed to say what she saw.' : '';
    return say(talkAboutChoice+witness+' Nothing has been decided.');
  }
  if (proofReady && !action && (
      goodProof.test(text) && /^(?:present|submit|file|hand|give|take|bring)\b/.test(cmd) ||
      privateMention.test(text) && /^confront\b/.test(cmd))) {
    return say('Nothing filed or agreed. Go to the Court Hearing to submit the evidence, or to the Ballroom Gallery to confront Voss privately.');
  }
  const choice = /^(?:ask|invite|tell) (?:steward )?odile to testify$/.test(cmd) ? 'testify'
    : /^(?:keep (?:steward )?odile out of it|leave (?:steward )?odile out of it)$/.test(cmd) ? 'private' : null;
  if (choice) {
    if (state.location !== 'study') return say('Talk that through with Odile in your study.');
    if (!state.discovered.includes('v1')) return say('Compare the seal first. Right now Odile has no reason to doubt the delivery.');
    if (state.odileWitness) return say(state.odileWitness === 'testify'
      ? 'Odile has already agreed to speak.' : 'You promised not to put Odile’s name in the case.');
    state.odileWitness = choice;
    focusCharacter(state,'Steward Odile');
    state.conversation.odileTopic = 'testimony';
    return move(choice === 'testify'
      ? 'Odile looks at the space beside her signature. “I’ll tell them whose hand gave it to me. But I won’t pretend I knew it was false.” She writes the time of delivery while she can still remember it.'
      : 'You tell Odile you’ll build the case from the papers. She turns the ledger back toward you. “You can look. Just promise my name stays in this room.”');
  }
  if (['help','meta'].includes(type)) return;
  const named = text.match(/^(?:ask|question|talk to|speak to|greet|hello|hi) (?:the )?(?:(?:steward )?(odile)|(?:(?:chancellor )?(?:aldric )?(voss)|(?:the )?(chancellor)))\b/);
  const focus = state.conversation?.person;
  const follow = /^(?:ask (?:her|him|them) (?:why|how|what)\b|why[?!. ]*$|what (?:do you|does that) mean[?!. ]*$)/.test(text)
    && !/\b(?:odile|voss|chancellor)\b/.test(text);
  const odile = 'Steward Odile', voss = 'Chancellor Aldric Voss';
  const person = named ? (named[1] ? odile : voss) : follow ? focus : null;
  if (follow && person !== odile && person !== voss) return say('Who do you want to ask? Odile is in your study; Voss is in the gallery.');
  if (person !== odile && person !== voss) return;
  if (!named && (/^ask him\b/.test(text) && person === odile || /^ask her\b/.test(text) && person === voss))
    return say('Do you mean Odile or Chancellor Voss? Name the person you want to ask.');
  if (state.location !== (person === odile ? 'study' : 'hall')) return say(person + (person === odile ? ' is in your study.' : ' is in the gallery.'));
  focusCharacter(state,person);
  if (person === voss) return say(follow || /\bwhy\b/.test(text)
    ? 'Voss looks back at the ballroom. “A hearing is easier on a family when its affairs are already settled. Of course, that’s for you to decide.”'
    : 'Voss leans on the rail, watching the dancers. “I hear the contract reached your study safely. It would be a shame to keep the court waiting.”');
  const topic = /\b(?:testif(?:y|ies|ied)|testimony)\b/.test(text) ? 'testimony' :
    /\bseal\b/.test(text) ? 'seal' : follow ? state.conversation.odileTopic : 'delivery';
  if (topic) state.conversation.odileTopic = topic;
  if (follow && topic === 'testimony' && state.odileWitness)
    return say(state.odileWitness === 'testify'
      ? 'Odile leaves her thumb beside the signature. “I can tell them who carried it. I won’t swear I knew the seal was false. Let the papers prove that.”'
      : 'Odile closes the ledger slowly. “Once the clerk writes my name, the Chancellor can ask every house why it keeps me. The seal can speak without me.”');
  if (follow && topic === 'seal' && state.discovered.includes('v1'))
    return say('Odile traces the rim, not the crest. “The bird was copied well enough to fool me. The shallow notch is what gives away the false seal.”');
  if (topic === 'testimony') return say(state.odileWitness === 'testify'
    ? '“I’ll say what I saw,” Odile says. “Nothing more.”'
    : state.odileWitness === 'private' ? 'Odile shuts the ledger. “You said I could stay out of it.”'
    : '“I can name the person who delivered it,” Odile says. “That would put me on the public record. Tell me if you want me to testify, or if you want to keep me out of it.”');
  if (topic === 'seal') return say(state.discovered.includes('v1')
    ? 'Odile angles the seal toward the window. “Now I see the shallow notch. I checked the bird, not the edge.”'
    : 'Odile points to the bird pressed into the wax. “That looked like the Crown’s seal to me. Bring it to the window and compare it yourself.”');
  if (follow || /\bwhy\b/.test(text)) return say('“An unsigned delivery gets charged against the staff,” Odile says. “I checked the seal and signed my own name so they wouldn’t blame the girl at the gate.”');
  return say('Odile opens the ledger to the line she signed. “The Chancellor’s courier brought it. I entered it as received, not agreed. There’s supposed to be a difference.”');
}

export function villainessEnding(world,state,id) {
  if (!isCourtStory(world) || !state.odileWitness) return '';
  if (state.odileWitness === 'testify') return id === 'court'
    ? 'Odile steps to the docket and names the courier. When the clerk reads her statement back, she makes him change “accepted” to “received.”'
    : 'Odile waits outside the gallery with the ledger. She makes Voss sign the concession before she closes it. He won’t be able to call this a misunderstanding tomorrow.';
  return id === 'court'
    ? 'The clerk asks who received the contract. You point him back to the forged seal. Odile’s name never enters the record.'
    : 'You keep the concession with the deeds, not in the witness book. When you come home, Odile asks if she should set out breakfast. You tell her yes.';
}
