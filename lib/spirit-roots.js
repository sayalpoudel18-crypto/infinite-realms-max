// Root readings come from the campaign path and discovered evidence, never from player claims.
export function rootProfile(world, state) {
  if (world.id !== 'h') return null;
  const count = state.clues.length;
  if (state.rootPath === 'dual') return {elements:['Fire','Water'],grade:'Normal',kind:'Mixed',name:'Twin Current',confirmed:true};
  if (state.rootPath === 'fire') return {elements:['Fire'],grade:'High',kind:'Single element',name:count >= 3 ? 'Sunheart' : null,confirmed:true};
  if (state.rootPath === 'wood') return {elements:['Wood'],grade:'Normal',kind:'Single element',name:'Jade Seed',confirmed:true};
  if (count >= 3) return {elements:['Void'],grade:'Ancient',kind:'Mutated',name:'Hollow Star',confirmed:true};
  return {elements:[],grade:null,kind:null,name:null,confirmed:false};
}

export function rootHeading(world,state) {
  const root = rootProfile(world,state);
  return root?.confirmed ? '**Spirit root: '+root.elements.join(' and ')+' · '+root.grade+' Grade**' + (root.name?' ('+root.name+')':'') :
    '**Spirit root: not confirmed · Grade: not measured**';
}
