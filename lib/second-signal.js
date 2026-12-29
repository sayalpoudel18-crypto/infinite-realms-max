import {rootProfile} from './spirit-roots.js';

const title='The Second Signal';
const archive='Sect Archive';
const start='Ask Jae about the second signal';
const plate='Inspect the signal plate';
const schedule='Ask Wen about the signal schedule';
const warn='Sound the courier warning';
const follow='Follow the second signal';
const reviewPlate='Review the signal plate finding';
const reviewSchedule='Review Wen’s signal schedule';
const reviewCommands={plate:/^review (?:the )?signal plate(?: finding)?[.!? ]*$/,schedule:/^review wen(?: ruo)?(?:'s)? signal schedule[.!? ]*$/};
const examine={
  plate: /^inspect (?:the )?signal plate[.!? ]*$/,
  schedule:/^ask wen(?: ruo)? about (?:the )?signal schedule[.!? ]*$/,
};
const askJae=/^ask (?:guard )?jae about (?:the )?second signal[.!? ]*$/;
const choiceList = [
  ['warning',warn,/^sound (?:the )?courier warning[.!? ]*$/],
  ['echo',follow,/^follow (?:the )?second signal[.!? ]*$/],
];
// Recognize questions and decisions to wait without treating them as commands.
const choiceFor=text=>choiceList.find(([, ,pattern])=>pattern.test(text))?.[0];
function choiceInquiry(text) {
  const question=text.match(/^(?:should|can|could) (?:i|we) (.+)$|^what (?:happens )?if (?:i|we) (.+)$/);
  return question && choiceFor(question[1] ?? question[2]);
}
function choiceDeferred(text) {
  const negative=text.match(/^(?:do not|don't|never|won't|am not going to) (.+)$/);
  const later=text.match(/^(.+?) later[.!? ]*$/);
  return (negative && choiceFor(negative[1])) || (later && choiceFor(later[1]));
}
const rootTrace={
  Metal:'Metal Qi finds a second, dull note in the signal plate where an old inscription has been covered.',
  Earth:'Earth Qi lets you sense which side of the old signal plate still bears the weight of its mounting pins.',
  Fire:'The plate is cold, but your Fire Qi detects warmth trapped inside the mounting bolts.',
  Wood:'A crushed vine is still growing along one edge. Your Wood Qi can feel which way it was bent.',
  'Fire and Water':'Condensation beads along the old bolt holes where your Fire and Water Qi meet.',
  Void:'Your Void root feels a blank patch in the ambient Qi where the old signal post once stood.',
};
const clueTexts={
  plate:'A worn notch shows that the second signal comes one breath after the first. The plate was scraped from the direction of the abandoned watch stair.',
  schedule:'Wen finds a duty sheet folded under the new one. “One breath between the calls. Couriers take the lower landing on the second.” He lets you copy the old schedule.',
};
const routes='Sound the warning to get the couriers clear now, but whoever moved the signal will hear it too. Follow the second signal to find its source, and Jae will send the couriers by the longer route.';
const eligible=(world,state)=>world.id==='h' && state.progression.level>=4;
const paused=state=>state.prismOffer && state.progression.level===3 || state.chamberTrialOffered && state.progression.level===6;
const known=s=>Boolean(s?.plate || s?.schedule);
const say=narration=>({narration,resolved:false});
const act=narration=>({narration,resolved:true});
export function secondSignalPanel(world,state) {
  if (!eligible(world,state)) return;
  const here=state.location, q=state.secondSignal, found=known(q);
  const options=q?.choice ? (here===world.setting ? [start,...(q.plate?[reviewPlate]:[])] : here===archive && q.schedule ? [reviewSchedule] : []) :
    !q ? (here===world.setting ? [start] : []) : [
      ...(here===world.setting ? [...(q.plate?[]:[plate]),...(found?[warn,follow]:[])] : []),
      ...(here===archive && !q.schedule ? [schedule] : []),
    ];
  const summary=q?.choice ? (q.choice==='warning' ? 'You cleared the lower landing before the second signal.' : 'You traced the source while Jae took the couriers the long way.') :
    !q ? 'An optional errand. Ask Jae about the second signal at the Testing Plaza.' :
    found ? 'You have the timing. Decide with Jae at the Testing Plaza, or compare the other lead first.' :
    'Inspect the signal plate at the Testing Plaza or ask Wen about the signal schedule at the Sect Archive.';
  return {title,summary,options:paused(state)?[]:options,findings:[
    ...(q?.plate?[clueTexts.plate]:[]),...(q?.schedule?[clueTexts.schedule]:[]),
    ...(q?.plate && q?.schedule?['The two records agree: someone moved the signal, not the schedule.']:[]),
  ]};
}
export function resolveSecondSignal(world,state,intent) {
  if (world.id!=='h') return;
  const {text,type}=intent;
  const asks=askJae.test(text);
  const review=Object.entries(reviewCommands).find(([,pattern])=>pattern.test(text))?.[0];
  const leadSubject=text.replace(/^(?:should|can|could) (?:i|we) /,'');
  const lead=review || Object.entries(examine).find(([,pattern])=>pattern.test(leadSubject))?.[0];
  const inquiry=choiceInquiry(text), waiting=choiceDeferred(text);
  const choice=choiceFor(text)||inquiry||waiting;
  if (!asks && !lead && !choice) return;
  if (!eligible(world,state)) return say('Jae hasn’t brought up a second signal. This errand opens after the Prism Trial.');
  const question=type==='question'||text.includes('?')||Boolean(inquiry);
  if (intent.deferred) return say('Send that signal errand action on its own. Nothing changed.');
  const q=state.secondSignal;
  if (state.location!==(lead==='schedule'?archive:world.setting))
    return say(lead==='schedule'?'Wen is at the Sect Archive.':'Meet Jae at the Testing Plaza for the signal errand.');
  // Revisit the witness or plate, not an absent Jae. Only earned records
  // can be reviewed, and finishing the errand closes uncollected leads.
  if (lead && (q?.choice || review || question)) {
    if (q?.[lead]) return say('You recorded this finding:\n\n'+clueTexts[lead]+' No action taken.');
    if (q?.choice) return say('You didn’t record the signal '+lead+' before the errand ended. Your decision stands. No action taken.');
    if (review) return say('You haven’t recorded that finding yet. No action taken.');
    if (!q) return say('Ask Jae about the second signal to start the errand. No action taken.');
    return say(lead==='plate' ? 'You can inspect the plate to check the timing of the two calls. No action taken.' :
      'Ask Wen for the old duty sheet to compare the timing. No action taken.');
  }
  if (q?.choice) return say(q.choice==='warning' ?
    'Jae remembers you sounded the warning. The couriers got clear before the second call. “Whoever moved that post heard it too. I won’t pretend we got both things.”' :
    'Jae remembers you followed the second signal. “The couriers got there late, not hurt. You found where the call came from. I’d take that bargain again.”');
  if (waiting) return say('Jae holds off. Nothing is queued. You can choose when you’re ready.');
  if (question) return say(choice && known(q) ? routes+' No action taken.' : 'Jae can tell you about the errand. This question does not start it or record a clue.');
  if (paused(state)) return say('Finish the current trial choice before taking on the signal errand.');
  if (asks && !q) {
    state.secondSignal={};
    return act('**'+title+'**\n\nJae holds out a courier’s slip. “My little sister took this route last winter. The first call sends you down the stair. The second tells you where to turn. Today the second came from the wrong side.” Inspect the signal plate here, or ask Wen about the signal schedule at the Sect Archive.');
  }
  if (!q) return say('Ask Jae about the second signal first. The courier errand hasn’t started.');
  if (asks) return say(known(q) ? routes :
    '“I need the timing, not a guess,” Jae says. “The plate’s here. Wen might still have the old schedule.”');
  if (lead) {
    if (q[lead]) return say(clueTexts[lead]+' You already recorded this lead.');
    q[lead]=true;
    const touch=lead==='plate' ? rootTrace[rootProfile(world,state)?.elements.join(' and ')] : '';
    return act(clueTexts[lead]+(touch?' '+touch:'')+
      (q.plate&&q.schedule?' Together they show that someone moved the signal, not the schedule.':'')+
      ' Take what you learned to Jae at the Testing Plaza.');
  }
  if (!known(q)) return say('Find out when the second signal sounds before deciding. Check the plate or ask Wen about the schedule.');
  q.choice=choice;
  const proof=q.plate&&q.schedule?' You mark the old mounting spot on Jae’s slip so the change can’t be passed off as a new timetable.':'';
  return act(choice==='warning'?
    'You sound the warning. The last courier stops with one foot above the lower landing, then backs up. Jae counts every slip before he lets out his breath. By then the lookout on the watch stair has gone.'+proof:
    'Jae waves the couriers to the long way around. You follow the second signal to the abandoned watch stair and find the new post lashed under its rail. The couriers reach the gate late, but every one of them makes it.'+proof);
}
