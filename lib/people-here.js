import {roster} from './character-memory.js';

// Current scene only: never enumerate remote witnesses, unvisited places,
// future chapter cast, secret roles or clues. Older core saves keep their own
// actor instead of being remapped to an authored world's newer cast.
export function peopleHere(world,state) {
  const list=roster(world,state);
  if(world.id!=='h' && !world.custom && !world.authored && state.location===world.setting)
    return (state.relationships??[]).map(({name})=>({name}));
  return list.filter(actor=>actor.present).map(({name,role})=>({name,...(role?{role}:{})}));
}
const question=/^(?:who(?:'s| is) (?:here|nearby|around|with me)|who (?:else )?(?:can|could) i (?:talk|speak) to(?: here)?|who (?:can|could) i ask(?: here)?|(?:show|list|check)(?: me)? (?:the )?(?:people|characters|contacts) (?:here|nearby)|(?:people|characters|contacts) here)$/;
export function resolvePeopleHere(world,state,intent) {
  if(intent.plan||intent.incompleteQuote||!question.test(intent.text.replace(/[.!? ]+$/,'')))return;
  const people=peopleHere(world,state);
  let narration;
  if(state.ending) narration='This adventure is complete. '+(people.length?'Named people in your last scene: '+people.map(x=>x.name).join(', ')+'.':'No named contacts in your last scene.');
  else if(world.id==='h'&&!state.chapterTwo&&state.location===world.setting)
    narration='Examiner Lin and Guard Jae are here. Lin oversees your spirit-root examination. He dislikes pronouncing a verdict in front of a crowd.';
  else if(world.id==='h'&&state.location==='Sect Archive')narration='Wen Ruo, the records keeper, is at the desk.';
  else if(people.length)narration='**People here**\n\n'+people.map(p=>p.name+(p.role?', '+p.role:'')).join('\n');
  else narration='No named contacts are here. Check Locations in the game menu to decide where to go.';
  return {narration:narration+'\n\nNo time passed.',resolved:false};
}
