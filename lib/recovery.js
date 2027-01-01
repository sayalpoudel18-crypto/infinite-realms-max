const restPlan=/^(?:how many (?:rests?|rest turns)(?: (?:do i need(?: to)?|until|to))? (?:fully recover|recover|heal|full energy|full health)|how many turns (?:of rest )?(?:do i need to|will it take to) (?:fully recover|recover|heal)|(?:rest|sleep) until (?:full|fully recovered|i(?:'m| am) (?:fully recovered|at full energy|at full health)))[.!? ]*$/;
export const restGoalRequest = /^(?:how many (?:rests?|rest turns|turns of rest)(?: do i need)? (?:until|to)|(?:rest|sleep|take a (?:break|rest)|catch (?:my|our) breath) (?:until|to)) (.+?)[.!? ]*$/;
export const repeatRestRequest = /^(?:rest|sleep|take a (?:break|rest)|catch (?:my|our) breath) (?:for (?:[\d]+|one|two|three|four|five|six|several|a few)\s+(?:more )?(?:turns?|times?)|(?:[\d]+|once|twice|several|a few)\s*(?:times?)?)(?:[.!? ]*)$/;
export function restGoal(text) {
  const goal=restGoalRequest.exec(text)?.[1];
  if (goal && /\bqi\b/.test(goal)) return 'Qi';
  if (goal && /^(?:(?:both |my |our )?(?:hp|health) and (?:my |our )?energy|(?:both |my |our )?energy and (?:my |our )?(?:hp|health))(?: (?:are full|fully recover))?$/.test(goal))
    return 'HP and energy';
  if (goal && /^(?:(?:my |our )?(?:energy|health|hp) (?:is full|is maxed(?: out)?|fills up)|(?:(?:i|we) (?:am |are |have )?|i'm |we're )?(?:back |at )?(?:full|max(?:imum)?) (?:energy|health|hp)|(?:refill|restore|recover) (?:my |our )?(?:energy|hp|health))$/.test(goal))
    return /\benergy\b/.test(goal) ? 'energy' : 'HP';
  if (restPlan.test(text)) return /\bfull energy\b/.test(text) ? 'energy' : /\b(?:heal|full health)\b/.test(text) ? 'HP' : 'HP and energy';
  if (goal && /^(?:fully recover|fully recovered|recover|i recover|we recover)$/.test(goal)) return 'HP and energy';
}
export const timedRest = /^(?:rest|sleep|take a (?:break|rest)|catch (?:my|our) breath) (?:[^!?]*\b(?:seconds?|minutes?|hours?|days?|nights?)|overnight|until (?:dawn|morning|tomorrow))[.!? ]*$/;
export const freeRest = /^(?:(?:can|could) (?:i|we) )?(?:rest|sleep|take a (?:break|rest)|catch (?:my|our) breath) without (?:spending (?:a|any) turns?|(?:advancing|passing|spending|using|losing|taking) (?:any )?time)[.!? ]*$/;
export const restDurationQuestion = /^(?:how long does (?:a rest|rest|resting|sleep|sleeping) take|how many turns does (?:a rest|rest|resting|sleep|sleeping) (?:take|cost))[.!? ]*$/;
export const restEnergy=24, restHp=8;
export const restQuestion = /^(?:(?:should|can|could) (?:i|we) (?:rest|sleep|take a break)(?: (?:here(?: now)?|now|first))?|what happens if (?:i|we) (?:rest|sleep|take a break)|how much (?:energy|health|hp|qi) (?:does (?:rest|resting|sleep|sleeping) restore|(?:will|do) i (?:recover|get back) (?:if i rest|by resting))|(?:does|will) (?:rest|resting|sleep|sleeping) (?:restore|recover|heal|replenish) (?:my )?(?:qi|health|hp|energy))[.!? ]*$/;
export function restRecovery(stats) {
  return {energy: Math.max(0, Math.min(restEnergy, stats.energyMax - stats.energy)),
    hp: Math.max(0, Math.min(restHp, stats.hpMax - stats.hp))};
}
export const recoveryText = ({energy,hp}) => `recover ${energy} energy and ${hp} HP`;

// Unlike cultivation, an adventure at full health and energy has no need to
// spend a turn resting. Any actual recovery still uses one story turn.
const restCommand=/^(?:rest|sleep|recover|take a (?:break|rest)|catch (?:my|our) breath)[.! ]*$/;
export function adventureRestChoices(state) {
  const recovery=restRecovery(state.stats);
  return !state.ending&&(recovery.energy||recovery.hp)?['Rest']:[];
}
export function resolveAdventureRest(state,intent,move) {
  const {text,type,deferred,incompleteQuote}=intent;
  const command=restCommand.test(text);
  const question=restDurationQuestion.test(text)||restQuestion.test(text)||restCommand.test(text.replace(/\?$/,''));
  const goal=restGoal(text);
  const planning=freeRest.test(text)||timedRest.test(text)||restGoalRequest.test(text)||repeatRestRequest.test(text);
  if(!command&&!question&&!goal&&!planning)return;
  const say=narration=>({narration,resolved:false});
  if(state.ending)return say('This adventure is complete. You can review your stats, but no rest or recovery is applied.');
  const a=state.stats,recovery=restRecovery(a),needed=Boolean(recovery.energy||recovery.hp);
  const cost=needed?'Recovery costs 1 story turn.':'Your HP and energy are already full; resting now costs no turn.';
  if(goal==='Qi'||/\bqi\b/.test(text))return say('Rest restores HP and energy, not Qi. No time passed.');
  if(goal){
    const energyTurns=Math.ceil((a.energyMax-a.energy)/restEnergy),hpTurns=Math.ceil((a.hpMax-a.hp)/restHp);
    const turns=Math.max(0,goal==='energy'?energyTurns:goal==='HP'?hpTurns:Math.max(energyTurns,hpTurns));
    return say(turns+' '+(turns===1?'rest':'rests')+' to refill '+goal+'. The next rest would '+recoveryText(recovery)+'. '+cost+' Send “Rest” for one rest. Nothing is queued.');
  }
  if(planning||!command&&!question||deferred||incompleteQuote)return say('Rest is one deliberate action, not a queued or timed plan. '+cost+' Send “Rest” on its own when ready. No time passed.');
  if(type==='question'||type==='advice'||text.includes('?')||!command)return say((needed?'Rest now and you would '+recoveryText(recovery)+'. ':'')+cost+' Rest does not restore Qi. No time passed.');
  if(!needed)return say(cost+' No resources changed.');
  a.energy+=recovery.energy;a.hp+=recovery.hp;
  return move('You take one turn to recover your strength. You '+recoveryText(recovery)+'. HP: '+a.hp+'/'+a.hpMax+'. Energy: '+a.energy+'/'+a.energyMax+'.');
}
