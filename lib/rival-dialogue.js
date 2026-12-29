import {adventureNpcLocation} from './custom.js';
import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

// Stated priorities, not admissions or hidden facts. A real ending still
// requires the player's explicit choice after collecting evidence.
const voices = {
  Fantasy: ['“A patron must keep the gates open and the roads supplied. That is what I care about.”','“People expect order from me. A rumor cannot be the basis for a decree.”'],
  'Sci-Fi': ['“Every crew has to share one set of systems. I look at what keeps them running.”','“A decision on a ship affects more than the person who made it. Bring me a record we can actually check.”'],
  Mystery: ['“A reputation takes years to build and one headline to ruin. I pay attention to what gets printed.”','“Someone’s word is a beginning, not a conclusion. I want to see the original record.”'],
  Horror: ['“I keep watch here. Some doors should remain shut until we know what is behind them.”','“Fear makes people see patterns that may not be there. If you found something, keep it intact.”'],
  Romance: ['“Everyone thinks they know what other people want. I prefer to decide things for myself.”','“Please do not turn a private conversation into a public performance.”'],
  Isekai: ['“The realm depends on choices made by people who will never meet each other. I think about tomorrow’s order.”','“A promise is easy to make. A record is harder to change. Bring what you actually found.”'],
  Action: ['“People rely on the ranking board to know who can enter a gate. I have to take it seriously.”','“A claim about strength means very little without a test that can be checked.”'],
  'Slice of Life': ['“At the market, everyone has bills. I need enough customers to keep the doors open.”','“A good day’s trade can decide whether someone opens tomorrow. I would rather discuss a real order than a rumor.”'],
  Historical: ['“A title comes with duties. I have a place at court that I am expected to keep.”','“Words travel through these halls very quickly. A written record is worth more than gossip.”'],
  Supernatural: ['“People come here because they want protection. I cannot promise them something I cannot provide.”','“A strange track is not an answer by itself. Bring something we can examine.”'],
};
const presetVoices = {
  p7:['“I have a stall to pay for, just as you have a shop. Tonight’s festival has to pay its way.”','“There are only so many customers in Lantern Lane. I do not want my stall standing empty when the lanterns go out.”'],
  p8:['“Everyone wants enough produce for the fair. An empty cart puts a household in debt.”','“If something has gone wrong with the orchard, bring me what you found. I will not trade accusations at the fair.”'],
};

export function rivalDialogue(world,state,intent,address) {
  if (!world.custom || state.ending) return;
  const rival=world.npcs.vil;
  const short=shortFollowup(intent.text);
  const focused=state.conversation?.person===rival.name && state.conversation?.topic==='rival-stance';
  const addressed=address?.npc===rival && /^(?:ask|question|talk to|speak to|greet|wave to|say hello to|hello|hi|hey|thank)$/.test(address.verb);
  if (!addressed && !(short && focused && ['question','dialogue','unclear'].includes(intent.type))) return;
  const here=adventureNpcLocation(world,state,rival);
  if (state.location!==here) return {narration:rival.name+' is at '+world.locations[here].name+'.',resolved:false};
  const lines=presetVoices[world.id] ?? voices[world.genre];
  if (!lines) return;
  focusCharacter(state,rival.name);
  state.conversation.topic='rival-stance';
  const evidenceDiscussion=state.clues.length>=3 && /\b(?:evidence|proof|case|clue|accusation|record|file|stock|orders?)\b/.test(address?.topic ?? '');
  const line=evidenceDiscussion ? '“I hear you. Keep the evidence intact. We can settle what it means when you decide how to proceed.”'
    : lines[short || /^(?:why|what do you mean)\b/.test(address?.topic ?? '') ? 1 : 0];
  return {narration:rival.name+' says, '+line,resolved:false};
}
