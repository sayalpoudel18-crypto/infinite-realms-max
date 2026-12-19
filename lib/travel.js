// Named returns are different from the bare “go back” command.
export const travelStart = /^(?:go|travel|journey|walk|head|leave|enter|return)(?:\s+back(?=\s+(?:to|into)\b))?(?:\s+(?:to|into|the))*\s+/;
export const stopName = name => name.normalize('NFKC').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/^the /,'');
export const backtrack = /^(?:i )?(?:go back|head back|walk back|return|backtrack)(?: to (?:the |my )?(?:last|previous) (?:place|location|room|stop))?[.!? ]*$/;
export const askPreviousStop = /^(?:where (?:was i (?:before this|before i came here)|did i come from)|what was my (?:last|previous) (?:stop|location))[.!? ]*$/;

export function previousStop(state,start,allowed) {
  const valid = id => typeof id==='string' && id!==state.location && allowed.includes(id);
  if (valid(state.previousLocation)) return state.previousLocation;
  // Older saves only have the recorded timeline. Never guess after it is truncated.
  const history = state.timeline ?? [];
  const fromHistory = history.findLast(entry=>valid(entry.location));
  if (fromHistory) return fromHistory.location;
  if (history.length===state.turn && valid(start)) return start;
}
export const noPreviousStop = state => state.turn===0 ? 'You haven’t left your starting place yet.' :
  'This playthrough has no recorded previous stop.';
