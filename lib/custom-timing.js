// The generated and preset mysteries are milestone-based, not timed.
// Authored scenes (e.g. the Tower's first cull) have their own pacing rules.
const isMystery=world=>Boolean(world.custom&&!world.authored);
const count=s=>s.turn+' story '+(s.turn===1?'turn':'turns')+' taken';
const progress=(world,s)=>s.clues.length+'/'+Object.keys(world.clues).length+' clues';
const noLimit='There is no turn limit or real-time countdown in this adventure.';
export function customTiming(world,s) {
  if(!isMystery(world))return;
  return {label:'Story time',text:count(s)+'. '+progress(world,s)+'. '+(s.ending?'This chapter is complete.':noLimit+' Follow the evidence at your own pace.')};
}
const timer=/^(?:how much time (?:do (?:i|we) have(?: left)?|is left|is remaining)|how many (?:story )?turns (?:are left|remain|do (?:i|we) have(?: left)?|have (?:passed|elapsed)|have (?:i|we) (?:taken|spent|used))|what turn (?:am i|are we) on|(?:show|check|read)(?: me)? (?:the |my )?(?:story time|timer|countdown|deadline)|(?:is there|do (?:i|we) have) (?:a )?(?:time limit|turn limit|timer|countdown|deadline)|(?:did|have) (?:i|we) (?:run out of time|miss(?:ed)? the deadline)|can (?:i|we) take (?:my|our) time)$/;
const restTime=/^(?:(?:can|could|should) (?:i|we) (?:rest|sleep|take a break|wait) (?:without (?:missing the deadline|running out of time)|before the deadline)|will (?:i|we) (?:fail|run out of time|miss the deadline) if (?:i|we) (?:rest|sleep|wait))$/;
const waitFor=/^(?:wait|rest|sleep) (?:until|till) (?:the )?(?:deadline|time runs out|countdown ends)$/;
export function resolveCustomTiming(world,s,intent) {
  if(!isMystery(world)||intent.incompleteQuote||intent.plan)return;
  const t=intent.text.replace(/[.!? ]+$/,'').trim();
  if(!timer.test(t)&&!restTime.test(t)&&!waitFor.test(t))return;
  const summary=customTiming(world,s).text;
  let extra='';
  if(s.ending)extra='The ending is recorded. No rest or further story turns are applied.';
  else if(restTime.test(t)||waitFor.test(t))extra='Rest can restore HP and energy; recovery uses one story turn when needed. No clue or ending expires while you recover. Send Rest separately when ready. Nothing is queued.';
  else extra='Questions, reviewing recorded clues and reloads do not advance the story. Travel and successful actions may spend a story turn; this is not a clock in hours or days.';
  return {narration:summary+' '+extra+' No action taken.',resolved:false};
}
