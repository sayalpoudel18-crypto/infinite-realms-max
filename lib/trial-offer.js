// Shared requirement predicates keep the offer lock and advancement consistent.
export const trialEnergy=4;
export const trialStoryReady=(state,level)=>level===3?state.clues.length>=2:
  level===6?Boolean(state.quests?.some(q=>q.title==='The chamber beneath the plaza'&&q.status==='completed')):
  level===9?Boolean(state.chapterTwo?.ending):false;
export const postponeTrial='Postpone the trial';
export function trialOfferProfile(world,state){
  if(world.id!=='h')return null;
  const level=state.progression.level;
  const name=level===3&&state.prismOffer?'Prism Trial':level===6&&state.chamberTrialOffered?'Chamber Trial':null;
  if(!name)return null;
  const a=state.stats;
  const ready=trialStoryReady(state,level)&&state.location===world.setting&&
    a.hp>0&&a.qi>=a.qiMax&&a.xp>=level*3&&a.energy>=trialEnergy;
  return {name,ready,postpone:postponeTrial};
}
export function readyTrialBlock(world,state){
  const p=trialOfferProfile(world,state);
  return p?.ready?'Your '+p.name+' choice is waiting. Choose a route or “Postpone the trial” before spending training resources.':null;
}
export function resolveTrialPostpone(world,state,intent){
  if(world.id!=='h')return;
  const cmd=intent.text.replace(/[.!? ]+$/,'').trim();
  if(!/\b(?:postpone|delay) (?:the |my )?(?:(?:prism|chamber) )?trial\b/.test(cmd))return;
  const p=trialOfferProfile(world,state);
  const exact=/^(?:postpone|delay) (?:the |my )?(?:(?:prism|chamber) )?trial$/.test(cmd);
  const named=cmd.includes('prism trial')?'Prism Trial':cmd.includes('chamber trial')?'Chamber Trial':null;
  const say=narration=>({narration,resolved:false});
  if(!p)return say('No realm trial choice is waiting. No action taken.');
  if(named&&named!==p.name)return say('The waiting choice is the '+p.name+', not '+named+'. No action taken.');
  if(!exact||intent.text.includes('?')||intent.deferred||intent.incompleteQuote||intent.plan||['question','advice','help','plan'].includes(intent.type))
    return say('You can postpone the '+p.name+' without losing progress or spending time. Send “Postpone the trial” by itself if you wish. No action taken.');
  if(p.name==='Prism Trial')delete state.prismOffer;
  else delete state.chamberTrialOffered;
  return say('The '+p.name+' is postponed. Your Qi, XP, energy and progress stay unchanged. Choose “Break through” again when ready. No time spent.');
}
