// Chapter III adds a second place to meet each route contact. Keep this
// independent of the chapter and training resolvers to avoid import cycles.
const leads={
  public:{place:'Lantern Steps',npc:'Wen Ruo'},
  inquiry:{place:'Seal Room',npc:'Examiner Lin'},
  bargain:{place:'Wayside Shelter',npc:'Courier Mei'},
};
export const gateForum='South Gate';
export function chapterThreeLead(state) {
  const path=state.chapterThree?.path ?? state.chapterTwo?.ending?.id;
  return Object.hasOwn(leads,path)?leads[path]:null;
}
export function chapterThreeContact(state) {
  if(!state.chapterThree)return null;
  const lead=chapterThreeLead(state);
  return state.location===lead?.place?lead.npc:state.location===gateForum?'Marshal Sui':null;
}
export function hollowContactLocations(world,state,name) {
  const home={'Examiner Lin':world.setting,'Guard Jae':world.setting,
    'Wen Ruo':'Sect Archive','Courier Mei':'Bell Tower','Marshal Sui':'Rain Court'}[name];
  const extra=state.chapterThree && chapterThreeLead(state);
  return [...new Set([extra?.npc===name?extra.place:null,
    state.chapterThree && name==='Marshal Sui'?gateForum:null,home].filter(Boolean))];
}
export const hollowContactPresent=(world,state,name)=>hollowContactLocations(world,state,name).includes(state.location);

// An early visit establishes the keeper's identity without revealing folio
// seven. Recognize older saves by their actual recorded visit or memory.
export const hollowKeeperKnown=state=>state.clues.length>=2 || state.location==='Sect Archive' ||
  (state.npcKnowledge?.['Wen Ruo']??[]).includes('met-archive') ||
  (state.timeline??[]).some(entry=>entry.location==='Sect Archive') ||
  Boolean(state.characterMemory?.facts?.['actor:Wen Ruo']);
