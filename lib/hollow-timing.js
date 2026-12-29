// The remembered death is a plot stake, not a calendar or a hidden countdown.
// The prologue resolves only when the actual evidence is presented.
const savedJae=s=>s.quests.some(q=>q.title==='The chamber beneath the plaza'&&q.status==='completed');
const historic='In your first life, Jae died at the third bell, three nights after your examination.';
const completed='You changed that outcome: Lin secured the chamber, detained Ren and took Jae off the night watch. The original murder was prevented.';
const noClock='This adventure tracks story turns, not days or real time. The third bell does not count down while you train, rest, travel or reload.';
const questionOnly='No action taken. No time spent.';
const count=s=>s.turn+' story '+(s.turn===1?'turn':'turns')+' taken.';
export function hollowTiming(world,s){
  if(world.id!=='h')return;
  return {label:'Story time',text:count(s)+' '+(savedJae(s)?'The original third-bell threat is resolved.': 'The third-bell threat is still unresolved. No day countdown.')};
}
const event="(?:(?:the )?third bell|(?:the )?(?:original |planned )?murder|(?:guard )?jae(?:'s death| dies?| is killed| is murdered))";
const timeLeft=new RegExp('^(?:how (?:much time|many (?:days|nights|hours|turns)) (?:(?:do (?:i|we) have|is|are) (?:left|remaining)(?: (?:before|until) '+event+')?|(?:do (?:i|we) have )?(?:before|until) '+event+'|(?:do (?:i|we) have))|how long (?:before|until) '+event+'|when (?:is|was|will) '+event+'(?: happen| be| ring)?|(?:show|check|read)(?: me)? (?:the )?(?:timer|countdown)|(?:is there|do (?:i|we) have) (?:a )?(?:time limit|timer|countdown))$');
const elapsed=/^(?:how many (?:story )?turns (?:have (?:passed|elapsed)|have (?:i|we) (?:used|taken|spent))|what turn (?:am i|are we) on|what (?:day|time) (?:is it|are we on))$/;
const life=/^(?:is (?:guard )?jae (?:still )?(?:alive|dead|safe)|(?:did|have) (?:i|we) (?:already )?(?:saved? (?:guard )?jae|prevent(?:ed)? (?:the )?(?:original |planned )?murder|stop(?:ped)? (?:the )?(?:original |planned )?murder)|has (?:the )?(?:original |planned )?murder happened)$/;
const waitQuestion=new RegExp('^(?:can|could|should|will) (?:i|we) (?:rest|sleep|cultivate|train|wait)(?: (?:for )?(?:one|a few|[0-9]+) (?:turns?|days?|nights?))? (?:without (?:missing|triggering|causing|advancing) '+event+'|before '+event+'|or will '+event+' (?:happen|ring))$');
const waitForEvent=new RegExp('^(?:wait|rest|sleep|meditate|train|cultivate) (?:until|till) '+event+'$');
export function resolveHollowTiming(world,s,intent){
  if(world.id!=='h'||intent.incompleteQuote||intent.plan)return;
  const text=intent.text.replace(/[.!? ]+$/,'').trim();
  if(elapsed.test(text))return {narration:count(s)+' This is the total for this run, not a chapter counter. There is no fixed conversion from story turns to days or hours. '+questionOnly,resolved:false};
  if(!timeLeft.test(text)&&!life.test(text)&&!waitQuestion.test(text)&&!waitForEvent.test(text))return;
  let narrative=historic+'\n\n';
  if(savedJae(s)){
    narrative+=completed+' '+(s.chapterTwo||s.chapterThree?'That was the earlier case, not the current chapter’s objective.':'You can follow the next chapter when you are ready.')+' There is no third-bell countdown to check.';
  } else {
    // No unearned culprit or clue information. Only the player's actual earlier choices.
    narrative+='In this life, the death has not happened. '+(s.openingChoice==='warning'?'Jae agreed to take a second guard, but a warning alone does not prove who changed the watch.':
      s.openingChoice==='roster'?'You have a copy of his altered duty sheet, but haven’t stopped the threat yet.':
      'You can speak to Jae or pursue the examination.')+' '+noClock;
    if(waitQuestion.test(text)||waitForEvent.test(text))narrative+=' Training and recovery do not trigger the murder or stop you from finishing the investigation. Nothing is queued; send Rest or Cultivate separately to take one action.';
  }
  return {narration:narrative+'\n\n'+count(s)+' '+questionOnly,resolved:false};
}
