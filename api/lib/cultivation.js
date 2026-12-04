import {rootProfile} from './spirit-roots.js';

const stages = ['Body Tempering','Qi Condensation','Foundation Establishment'];
const realmAt = level => stages[Math.min(2,Math.floor((level-1)/3))] + ' — Stage ' + ((level-1)%3+1);
const techniques = [
  {name:'Still Breath',elements:[],level:1,qi:0,energy:3,description:'Recover up to 10 Qi. Does not award XP.'},
  {name:'Ember Thread',elements:['Fire'],level:1,qi:12,energy:2,description:'Practice a precise flame at the Testing Plaza. Gain 2 XP.'},
  {name:'Stillwater Veil',elements:['Water'],level:1,qi:10,energy:2,description:'Raise a shield that absorbs the next training hit.'},
  {name:'Hollow Draw',elements:['Void'],level:2,qi:0,energy:6,description:'Recover up to 18 Qi. Does not award XP.'},
  {name:'Steam Spiral',elements:['Fire','Water'],level:4,qi:22,energy:6,description:'Train Fire and Water together at the Testing Plaza. Gain 3 XP and raise a shield.'},
];
export function cultivationProfile(world,state) {
  if (world.id!=='h') return null;
  const root=rootProfile(world,state), level=state.progression.level, a=state.stats;
  const allowed=techniques.filter(t=>t.elements.every(e=>root.elements.includes(e)));
  return {level,power:level*10+Math.floor(a.xp/3),next:level<9?{realm:realmAt(level+1),qiNeeded:a.qiMax,xpNeeded:level*3}:null,
    techniques:allowed.map(t=>({...t,unlocked:t.level<=level,opensAt:realmAt(t.level)})),shield:Boolean(state.trainingShield)};
}

const say = narration => ({narration,resolved:false});
export function resolveCultivation(world,state,intent) {
  const profile=cultivationProfile(world,state);
  if (!profile) return;
  const {text,type}=intent,a=state.stats;
  const info=/\b(?:my (?:power|power level|abilities|skills|techniques)|what (?:can|techniques can) i (?:use|learn)|next (?:realm|stage|breakthrough)|how (?:do|can) i advance|cultivation (?:path|progress|status)|show(?: me)? (?:my )?(?:techniques|abilities))\b/.test(text);
  const skill=techniques.find(t=>text.includes(t.name.toLowerCase()));
  if (info || (skill && (type==='question'||text.includes('?')))) {
    const list=profile.techniques.map(t=>'• '+t.name+' — '+(t.unlocked ? t.qi+' Qi, '+t.energy+' energy. ' : 'Unlocks at '+t.opensAt+'. ')+t.description).join('\n');
    return say('**'+state.progression.realm+' · Level '+profile.level+' · Power '+profile.power+'**\n'+
      (profile.next ? 'Next: '+profile.next.realm+'. Reach '+profile.next.qiNeeded+' Qi and '+profile.next.xpNeeded+' total XP, then cultivate.' :
        'You’ve reached the highest stage available in this story.')+'\n\n**Techniques**\n'+list);
  }
  if (!skill || !/^(?:use|cast|activate|try|practice|practise|perform|channel)\b/.test(text) ||
      /\b(?:if|would|could|maybe|don'?t|do not|never)\b/.test(text)) return;
  const match=profile.techniques.find(t=>t.name===skill.name);
  if (!match) return say('You can’t use **'+skill.name+'** with your current root. Ask “What techniques can I use?” for your list.');
  if (!match.unlocked) return say('**'+skill.name+'** unlocks at '+match.opensAt+'. No Qi or time spent.');
  if (/\b(?:lin|wen|mei|sui|crowd|someone|a person)\b/.test(text)) {
    return say('These techniques are for training, not for use on people. No Qi or time spent.');
  }
  if (a.energy<match.energy || a.qi<match.qi) return say('You need '+match.qi+' Qi and '+match.energy+' energy. Rest or cultivate first.');
  const restoring=match.name==='Still Breath'||match.name==='Hollow Draw';
  const shielding=match.name==='Stillwater Veil'||match.name==='Steam Spiral';
  const drill=match.name==='Ember Thread'||match.name==='Steam Spiral';
  if (restoring && a.qi===a.qiMax) return say('Your Qi is full already. No time spent.');
  if (shielding && state.trainingShield && !drill) return say('Your shield is already up. No Qi or time spent.');
  if (drill && state.location!==world.setting) return say('Practice this at the Testing Plaza. No Qi or time spent.');
  a.energy-=match.energy;
  a.qi-=match.qi;
  if (restoring) a.qi=Math.min(a.qiMax,a.qi+(match.name==='Still Breath'?10:18));
  if (shielding) state.trainingShield=true;
  if (drill) a.xp+=match.name==='Steam Spiral'?3:2;
  const scene=restoring?'You slow your breathing until the Qi settles.':shielding&&!drill?
    'A thin film of water hangs in front of you, ready to catch the next training hit.':
    match.name==='Steam Spiral'?'Fire curls around a turn of water. You hold the two currents in balance until the steam clears. You gain 3 XP and raise a shield.':
    'You guide a thread of flame into a practice lantern without scorching the wick. You gain 2 XP.';
  return {narration:'**'+match.name+'**\n\n'+scene+'\n\nQi: '+a.qi+'/'+a.qiMax+' · Energy: '+a.energy+'/'+a.energyMax,resolved:true};
}
