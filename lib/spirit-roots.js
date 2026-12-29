import {rootVariantByType} from '../public/worlds.js';
// Root readings come from the campaign path and discovered evidence, never from player claims.
export function rootProfile(world, state) {
  if (world.id !== 'h') return null;
  const count = state.clues.length;
  const variant=rootVariantByType(state.rootPath);
  if(variant)return {elements:[...variant.elements],grade:variant.grade,kind:variant.kind,
    name:state.rootPath==='fire'&&count<3?null:variant.name,confirmed:true};
  if (count >= 3) return {elements:['Void'],grade:'Ancient',kind:'Mutated',name:'Hollow Star',confirmed:true};
  return {elements:[],grade:null,kind:null,name:null,confirmed:false};
}

export function rootHeading(world,state) {
  const root = rootProfile(world,state);
  return root?.confirmed ? '**Spirit root: '+root.elements.join(' and ')+' · '+root.grade+' Grade**' + (root.name?' ('+root.name+')':'') :
    '**Spirit root: not confirmed · Grade: not measured**';
}
