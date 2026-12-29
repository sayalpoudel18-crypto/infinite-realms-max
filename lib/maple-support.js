import {shortFollowup} from './follow-up.js';
import {focusCharacter} from './character-memory.js';

const practice='Keep time for Mina’s rehearsal';
const quiet='Give Mina a quiet minute';
const isMaple=world=>world.id==='p1' && world.custom;
const say=narration=>({narration,resolved:false});
const canChoose=state=>state.location==='l2' && state.clues.length>=1 && state.clues.length<4 && !state.ending && !state.minaSupport;
export function mapleChoices(world,state) {
  return isMaple(world) && canChoose(state) ? [practice,quiet] : [];
}
const practicePattern=/^keep time for mina(?:'s)? rehearsal$/;
const quietPattern=/^give mina a quiet minute$/;
export function resolveMapleSupport(world,state,{text,type,deferred,incompleteQuote},move) {
  if(!isMaple(world) || state.ending) return;
  const cmd=text.replace(/[?!. ]+$/,'').trim();
  const choice=practicePattern.test(cmd)?'practice':quietPattern.test(cmd)?'quiet':null;
  const hypothetical=cmd.replace(/^(?:should|can|could) (?:i|we) |^what (?:(?:happens|would happen) )?if (?:i|we) /,'');
  const askingChoice=choice && (text.includes('?') || ['question','advice'].includes(type)) ||
    (hypothetical!==cmd && (practicePattern.test(hypothetical)||quietPattern.test(hypothetical)));
  const about=/^ask mina (?:about (?:her |the )?rehearsal|why she (?:stopped|won't) (?:practice|rehearse))[?!. ]*$/.test(text);
  const follow=state.conversation?.person==='Mina' && state.conversation?.topic==='maple-rehearsal' &&
    Boolean(shortFollowup(text));
  if(!choice && !askingChoice && !about && !follow) return;
  const guidance='You can keep time while Mina practices the first bars, or give her a quiet minute at the piano. Either takes one turn and earns no clue.';
  if(askingChoice || choice && (deferred || incompleteQuote)) return say(state.minaSupport
    ? 'You have already made that choice. Mina remembers it.'
    : 'Nothing has changed. '+guidance+(state.location==='l2'?'':' Go to the Music Room first.'));
  if(about || follow) {
    focusCharacter(state,'Mina');
    state.conversation.topic='maple-rehearsal';
    return say(state.minaSupport==='practice'
      ? follow ? '“I didn’t have to pretend someone else was on that stool,” Mina says. “You just kept the beat until I could start.”'
        : 'Mina taps four beats on her wrist. “You kept time when I couldn’t get through the first line. I think I could try it again.”'
      : state.minaSupport==='quiet'
        ? follow ? '“I needed a minute to decide for myself,” Mina says. “Thank you for not making me explain.”'
          : 'Mina turns the sheet music over. “You gave me a quiet minute. It helped to remember I didn’t owe the courtyard an explanation.”'
        : !state.clues.length ? 'Mina looks at the envelope. “Let’s look for the envelope first. I can’t think about rehearsal while this is hanging over us.”'
          : guidance);
  }
  if(state.minaSupport) return say('Mina remembers your choice. You don’t need to make it again.');
  if(!state.clues.length) return say('Look for the envelope first.');
  if(state.clues.length>=4) return say('Mina asks to settle the letters before returning to rehearsal.');
  if(state.location!=='l2') return say('Go to the Music Room to help Mina rehearse.');
  state.minaSupport=choice;
  focusCharacter(state,'Mina');
  state.conversation.topic='maple-rehearsal';
  return move(choice==='practice'
    ? 'Mina opens the score. You tap a slow count on the piano lid. She misses the first entrance, laughs once, then asks to try again. On the second pass she reaches the empty part without stopping. “Thanks for staying.”'
    : 'Mina sits by the closed piano. You wait by the window without asking what she is thinking. When she stands she has folded the sheet music herself. “All right. Let’s find out who wrote the letters.”');
}
export function mapleEnding(world,state,path) {
  if(!isMaple(world)||!state.minaSupport)return '';
  if(state.minaSupport==='practice')return path==='a'
    ? 'On the stairs Mina taps the rhythm you practiced onto the spare stool. “Tomorrow, if she comes, we know where to start.”'
    : 'Later Mina plays the opening bars without her partner, just as she practiced with you. She leaves the second part silent rather than asking someone else to fill it.';
  return path==='a'
    ? 'Mina doesn’t ask for a rehearsal today. She puts the score down and tells you she will wait for her partner to choose when to return.'
    : 'Mina doesn’t take the stage at all. Instead she watches the club put up the correction she asked for. She tells you she will play again when she wants to.';
}
