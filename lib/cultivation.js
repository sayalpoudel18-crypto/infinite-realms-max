import {trialEnergy,trialStoryReady,trialOfferProfile,readyTrialBlock,resolveTrialPostpone} from './trial-offer.js';
import {sectSuppliesPanel} from './sect-supplies.js';
import {rootPathCatalog,rootVariantByType} from '../public/worlds.js';
import {qiSparProfile,resolveQiSparring,ordinarySparProfile,resolveOrdinarySparring,ordinaryEnergy,trainingFocusProfile,resolveTrainingFocus,prepareTrainingFocus} from './qi-sparring.js';
import {rootProfile,rootHeading} from './spirit-roots.js';
import {hollowContactLocations,hollowContactPresent,hollowKeeperKnown} from './hollow-contacts.js';
import {resourceField} from './stat-query.js';

// Read-only explanations follow the character, but drills and trials still
// require the Testing Plaza. Existing pre-Chapter III directions stay familiar.
const linPresent=(world,state)=>hollowContactPresent(world,state,'Examiner Lin');
const namedGuideAway=(world,state,name='Examiner Lin')=>{
  const places=hollowContactLocations(world,state,name);
  const label=name==='Examiner Lin'?'Lin':name;
  const first=places[0]===world.setting?'the Testing Plaza':'the '+places[0];
  return say(label+(places.length>1?' can be found at '+first+' or '+(places[1]===world.setting?'the Testing Plaza':'the '+places[1]):' is at '+first)+
    '. Go there to ask him directly. No action taken.');
};
const stages = ['Body Tempering','Qi Condensation','Foundation Establishment','Spirit Core'];
const maxLevel=stages.length*3;
export const recoveryFirst='Your HP is 0. Rest to recover HP first.';
const atCap='Spirit Core, Stage 3 is the highest playable stage. You can still use techniques and continue the story.';
const realmAt = level => stages[Math.min(stages.length-1,Math.floor((level-1)/3))] + ' — Stage ' + ((level-1)%3+1);
const trials = {
  3: {name:'Prism Trial',requirement:'Finish the prism test first.',done:s=>trialStoryReady(s,3),
    scene:'Lin watches the light in the prism. You hold the flow until he lowers his hand. The current stays steady even after the jade goes dark.'},
  6: {name:'Chamber Trial',requirement:'Resolve the mystery beneath the plaza first.',done:s=>trialStoryReady(s,6)},
  9: {name:'Silent Bell Trial',requirement:'Finish The Bell Beneath the Rain first.',done:s=>trialStoryReady(s,9),
    scene:'The bell stays silent while you gather your Qi. You hold the circuit even when the courtyard erupts into noise. When you open your eyes, the current has settled into a single point.'},
};
export function trainingTerms(world,state) {
  const kind=rootProfile(world,state)?.kind;
  const variant=rootVariantByType(state.rootPath);
  if(variant)return {gain:variant.gain,cost:variant.cost};
  if (kind==='Mutated') return {gain:9,cost:5};
  return {gain:8,cost:4};
}
export function advanceStage(state) {
  const p=state.progression,a=state.stats;
  p.level++; p.stage=(p.level-1)%3+1; p.realm=realmAt(p.level);
  a.qi=0; a.hpMax+=5; a.hp=Math.min(a.hpMax,a.hp+5);
  return 'You advance to **'+p.realm+'** and gain 5 maximum HP.';
}
const techniques = [
  {name:'Still Breath',elements:[],level:1,qi:0,energy:3,description:'Recover up to 10 Qi. Does not award XP.'},
  {name:'Ember Thread',elements:['Fire'],level:1,qi:12,energy:2,description:'Practice a precise flame at the Testing Plaza. Gain 2 XP.'},
  {name:'Stillwater Veil',elements:['Water'],level:1,qi:10,energy:2,description:'Raise a shield that absorbs the next training hit.'},
  {name:'Vital Bloom',elements:['Wood'],level:1,qi:9,energy:2,description:'Heal up to 9 HP by gathering Wood Qi. No effect at full health.'},
  {name:'Stonepress Form',elements:['Earth'],level:1,qi:8,energy:3,trainingXp:1,trainingTarget:'practice stone',trainingShield:true,
    trainingScene:'You spread your weight through the practice stone until the loose grains settle without crushing. The current forms a steady layer around your stance.',
    description:'Anchor Earth Qi at the Testing Plaza. Gain 1 XP and raise a shield that absorbs the next missed training hit.'},
  {name:'Silver Thread',elements:['Metal'],level:1,qi:10,energy:3,trainingXp:2,trainingTarget:'practice chime',trainingFocus:true,
    trainingScene:'A silver thread of Qi follows the rim of the practice chime. You hear the clear note return and stop before it changes pitch.',
    description:'Practice Metal Qi resonance at the Testing Plaza. Gain 2 XP and prepare one sparring focus (next required roll 3 points lower, no stacking).'},
  {name:'Hollow Draw',elements:['Void'],level:2,qi:0,energy:6,description:'Recover up to 18 Qi. Does not award XP.'},
  {name:'Steam Spiral',elements:['Fire','Water'],level:4,qi:22,energy:6,description:'Train Fire and Water together at the Testing Plaza. Gain 3 XP and raise a shield.'},
  {name:'True Tone Lattice',elements:['Metal'],level:4,qi:20,energy:5,trainingXp:3,trainingTarget:'practice chime',trainingFocus:true,
    trainingScene:'You tune three small chimes to the same note. The last tone falls into place without the other two growing louder.',
    description:'Practice Metal Qi resonance at the Testing Plaza. Gain 3 XP and prepare one sparring focus (next required roll 3 points lower, no stacking).'},
  {name:'Jade Lattice',elements:['Wood'],level:4,qi:20,energy:6,description:'Grow and release a Wood Qi lattice at the Testing Plaza. Gain 3 XP and recover up to 4 HP. You can practice at full HP.'},
  {name:'Star Compression',elements:['Void'],level:4,qi:18,energy:4,description:'Hold a dense point of Void Qi at the Testing Plaza, then release it safely. Gain 3 XP.'},
  {name:'Faultline Lattice',elements:['Earth'],level:4,qi:18,energy:5,trainingXp:3,trainingTarget:'practice stone',trainingShield:true,
    trainingScene:'You sense two uneven seams in the practice stone and spread the load across both. The lattice holds without widening either crack.',
    description:'Balance pressure across two seams at the Testing Plaza. Gain 3 XP and raise a training shield.'},
  {name:'Sunforge Array',elements:['Fire'],level:7,qi:24,energy:4,trainingXp:4,trainingTarget:'practice lantern',
    trainingScene:'Four small flames circle the practice lantern. You guide their heat into the wick one by one without letting the paper scorch.',
    description:'Hold four controlled flames at the Testing Plaza. Gain 4 XP.'},
  {name:'Twin Current Mantle',elements:['Fire','Water'],level:7,qi:28,energy:5,trainingXp:4,trainingTarget:'practice frame',trainingShield:true,
    trainingScene:'You weave hot and cool currents around the training frame. The last ring of steam condenses into a protective mantle.',
    description:'Balance three alternating Fire and Water cycles at the Testing Plaza. Gain 4 XP and raise a shield.'},
  {name:'Emerald Canopy',elements:['Wood'],level:7,qi:24,energy:5,trainingXp:4,trainingTarget:'practice frame',trainingHeal:8,
    trainingScene:'Green branches of Qi arch over the frame. You let them fold inward, returning their warmth through your own meridians.',
    description:'Shape a canopy of Wood Qi at the Testing Plaza. Gain 4 XP and recover up to 8 HP. You can practice at full HP.'},
  {name:'Quiet Singularity',elements:['Void'],level:7,qi:20,energy:5,trainingXp:4,trainingTarget:'practice stone',
    trainingScene:'A dark point holds steady above the practice stone while the rest of the circuit keeps moving. You release it without disturbing the stone.',
    description:'Hold a stable Void Qi center while keeping your meridians in motion at the Testing Plaza. Gain 4 XP.'},
  {name:'Mirror Meridian',elements:['Metal'],level:7,qi:25,energy:5,trainingXp:4,trainingTarget:'practice chime',trainingFocus:true,
    trainingScene:'You let four notes travel through the practice frame, then listen for the instant they meet. Their reflection returns as a single tone.',
    description:'Practice Metal Qi resonance at the Testing Plaza. Gain 4 XP and prepare one sparring focus (next required roll 3 points lower, no stacking).'},
  {name:'Mountain Frame',elements:['Earth'],level:7,qi:23,energy:5,trainingXp:4,trainingTarget:'practice frame',trainingShield:true,
    trainingScene:'Four points of Earth Qi settle into the practice frame. Instead of leaning on the strongest corner, you share the weight evenly so the frame stays level.',
    description:'Spread pressure through four points at the Testing Plaza. Gain 4 XP and raise a training shield.'},
  {name:'Solar Meridian Crown',elements:['Fire'],level:10,qi:32,energy:6,trainingXp:6,trainingTarget:'practice lantern',
    trainingScene:'A ring of gold light rises from your core. The lantern stays still while six points of warmth trace the circuit. You release each point without burning the paper.',
    description:'Hold six controlled Fire currents at the Testing Plaza. Gain 6 XP.'},
  {name:'Tideglass Domain',elements:['Fire','Water'],level:10,qi:34,energy:7,trainingXp:5,trainingTarget:'practice frame',trainingShield:true,
    trainingScene:'Steam gathers in a clear ring around the frame. You balance the temperature until the ring holds without a ripple.',
    description:'Balance Fire and Water around the practice frame at the Testing Plaza. Gain 5 XP and raise a shield.'},
  {name:'Verdant Heart',elements:['Wood'],level:10,qi:30,energy:7,trainingXp:5,trainingTarget:'practice frame',trainingHeal:15,
    trainingScene:'Wood Qi spreads through the frame like a living branch. You draw its rhythm back into your core, restoring injured meridians without forcing them.',
    description:'Guide a Wood Qi circuit at the Testing Plaza. Gain 5 XP and recover up to 15 HP. You can practice at full HP.'},
  {name:'Silver Concord',elements:['Metal'],level:10,qi:31,energy:6,trainingXp:5,trainingTarget:'practice chime',trainingFocus:true,
    trainingScene:'Five chimes answer the same measured pulse. You release your Qi and the final note stays clear, neither louder nor softer than the first.',
    description:'Practice Metal Qi resonance at the Testing Plaza. Gain 5 XP and prepare one sparring focus (next required roll 3 points lower, no stacking).'},
  {name:'Deepstone Bastion',elements:['Earth'],level:10,qi:29,energy:6,trainingXp:5,trainingTarget:'practice stone',trainingShield:true,
    trainingScene:'A ring of Earth Qi rests around the stone. You redistribute the strain through five points, then lift the ring without letting the center crack.',
    description:'Stabilize five pressure points at the Testing Plaza. Gain 5 XP and raise a training shield.'},
  {name:'Stillstar Return',elements:['Void'],level:10,qi:0,energy:6,trainingXp:2,trainingTarget:'practice stone',qiRestore:24,
    trainingScene:'A thread of stray Qi bends toward the stone, settling into your core instead of dispersing. You release the stone without collapsing the circuit.',
    description:'Recover up to 24 Qi and gain 2 XP at the Testing Plaza. Requires space in your Qi reserve.'},
];
const techniqueStart = new RegExp('^(?:(?:try to )?(?:use|cast|activate|practice|practise|perform|channel)|try) (?:the )?(' +
  techniques.map(t=>t.name.toLowerCase()).join('|') + ')\\b');
export const techniqueCommand = text => techniqueStart.exec(text)?.[1];
export function techniqueTail(text) {
  const start=techniqueStart.exec(text);
  return start ? text.slice(start[0].length).trim().replace(/[.! ]+$/,'') : null;
}

export const effigyEnergy = ordinaryEnergy;
export const footworkEnergy = 2;
const asksFootwork = /^(?:what (?:is|does) (?:the )?footwork(?: drill)?(?: do)?|how does (?:the )?footwork(?: drill)? work|(?:(?:can|could|should) i )?practi[cs]e footwork(?: (?:with|at) (?:the )?training effigy)?)[.!? ]*$/;
const doFootwork = /^(?:try to )?practi[cs]e footwork(?: (?:with|at) (?:the )?training effigy)?[.! ]*$/;
const footworkLesson = 'Footwork at the Testing Plaza costs '+footworkEnergy+' energy for 1 XP. No Qi gained, no injury risk, and no shield used.';
function footworkBlocker(world,state,next) {
  if (state.location!==world.setting) return 'Return to the Testing Plaza to practice footwork.';
  if (!next) return atCap;
  if (state.stats.xp>=next.xpNeeded) return 'You already have enough XP for the next stage. '+next.hint;
  if (state.stats.hp<=0) return recoveryFirst;
  if (state.stats.energy<footworkEnergy) return 'Recover before practicing footwork. You need '+footworkEnergy+' energy.';
  return null;
}

export function advancement(world,state) {
  if (world.id!=='h' || state.progression.level>=maxLevel) return null;
  const level=state.progression.level, a=state.stats, trial=trials[level];
  const missing=[];
  if (a.qi<a.qiMax) missing.push((a.qiMax-a.qi)+' more Qi');
  if (a.xp<level*3) missing.push((level*3-a.xp)+' more XP');
  const prepared=!missing.length;
  const next={realm:realmAt(level+1),qiNeeded:a.qiMax,xpNeeded:level*3,trial:trial?.name ?? null,prepared,ready:prepared};
  if (!trial) return a.hp<=0 ? {...next,ready:false,action:'Rest',hint:recoveryFirst+(prepared?' The Qi and XP requirements are met.':' Gain '+missing.join(' and ')+'.')} :
    {...next,hint:prepared ? 'Cultivate to advance.' : 'Gain '+missing.join(' and ')+'.'};
  const requirements=[
    ...(a.hp<=0 ? [recoveryFirst] : []),
    ...(!trial.done(state) ? [trial.requirement] : []),
    ...(state.location!==world.setting ? ['Go to the Testing Plaza for the '+trial.name+'.'] : []),
    ...(!prepared ? ['Gain '+missing.join(' and ')+'.'] : []),
    ...(a.energy<trialEnergy ? ['Rest to reach '+trialEnergy+' energy for the trial.'] : []),
  ];
  const ready=!requirements.length;
  const action=a.hp<=0 ? 'Rest' : ready ? 'Break through' : prepared && trial.done(state) ?
    (state.location!==world.setting ? 'Go to '+world.setting : 'Rest') : null;
  return {...next,ready,action,hint:ready ? (state.prismOffer && level===3 ?
    'Choose whether to take the Prism Trial with Lin or independently.' :
    state.chamberTrialOffered && level===6 ? 'Choose how to handle the surge in the practice seal.' :
    'You’re ready for the '+trial.name+'. Choose “Break through”.') : requirements.join(' ')};
}

const batchLimit=20;
function batchBlock(world,state) {
  if (state.stats.hp<=0) return recoveryFirst;
  const pending=readyTrialBlock(world,state);
  if(pending)return pending;
  if(state.conversation?.offer)return 'Answer the outstanding offer before training.';
  if (state.location!==world.setting) return 'Return to the Testing Plaza to train in a session.';
  if (!advancement(world,state)) return atCap;
  return '';
}
export function canBatchTrain(world,state) {
  if (world.id!=='h' || batchBlock(world,state)) return false;
  const next=advancement(world,state);
  return !(next.trial && next.prepared) && state.stats.energy>=trainingTerms(world,state).cost;
}

// One paid drill, shared by both training controls. The trial is never run here.
export function cultivateStep(world,state) {
  const a=state.stats, before=advancement(world,state), terms=trainingTerms(world,state);
  if (!before) return say(atCap+' No energy or time spent.');
  if (a.hp<=0) return say(recoveryFirst+' No Qi, XP or time spent.');
  if (before.trial && before.prepared) return {narration:before.hint+' No energy or time spent.',resolved:false};
  if (a.energy<terms.cost) return {narration:'You need '+terms.cost+' energy to train. Rest first.',resolved:false};
  a.energy-=terms.cost;
  a.xp++;
  a.qi=Math.min(a.qiMax,a.qi+terms.gain);
  const next=advancement(world,state);
  if (next && !next.trial && next.ready) {
    const end=state.progression.level===maxLevel-1;
    return {narration:'Qi completes a full circuit and settles into a wider meridian. '+advanceStage(state)+
      (end ? '\n\nFor the first time, you open your eyes before the plaza bell rings. The core keeps its rhythm on its own. '+atCap : ''),resolved:true};
  }
  if (next?.trial && next.prepared)
    return {narration:'Your Qi is full. The next realm requires the **'+next.trial+'**. '+next.hint,resolved:true};
  return {narration:`You guide Qi through a full circuit and stop before your breathing falters. You have **${a.qi}/${a.qiMax} Qi**, **${a.xp} XP**, and **${a.energy} energy**.`,resolved:true};
}
function trainSession(world,state) {
  const blocked=batchBlock(world,state);
  if (blocked) return say(blocked+' No energy or time spent.');
  const start=state.progression.level, a=state.stats, energy=a.energy, rounds=[];
  for (let i=0;i<batchLimit;i++) {
    const step=cultivateStep(world,state);
    if (!step.resolved) {
      if (!rounds.length) return step;
      break;
    }
    rounds.push(step.narration);
    const next=advancement(world,state);
    if (state.progression.level!==start || (next?.trial && next.prepared)) break;
  }
  const next=advancement(world,state);
  const stopped=state.progression.level!==start || (next?.trial && next.prepared) ? '' :
    a.energy<trainingTerms(world,state).cost ? ' You’re out of training energy. Rest before continuing.' :
    ' You pause here. Train again when you’re ready.';
  return {narration:'You train for '+rounds.length+' '+(rounds.length===1?'turn':'turns')+' and spend '+(energy-a.energy)+' energy. '+
    rounds.at(-1)+stopped,resolved:true,trainingTurns:rounds};
}

const masteryCost = (t,uses) => ({
  qi:Math.max(0,t.qi-(uses>=6?2:0)),
  energy:Math.max(1,t.energy-(uses>=3?1:0)),
});
function masteryHint(t,uses) {
  if (uses>=6) return 'You’ve reached the highest mastery.';
  const threshold=uses>=3?6:3, title=threshold===6?'Mastered':'Practiced';
  const remaining=threshold-uses, now=masteryCost(t,uses), later=masteryCost(t,threshold);
  const savings=[now.energy>later.energy && (now.energy-later.energy)+' less energy',
    now.qi>later.qi && (now.qi-later.qi)+' less Qi'].filter(Boolean).join(' and ');
  return remaining+' more successful '+(remaining===1?'use':'uses')+' to reach '+title+'. '+
    (savings ? 'Then it costs '+savings+'.' : 'This technique’s cost won’t drop further at that milestone.');
}

export function cultivationProfile(world,state) {
  if (world.id!=='h') return null;
  const root=rootProfile(world,state), level=state.progression.level, a=state.stats;
  const allowed=techniques.filter(t=>t.elements.every(e=>root.elements.includes(e)));
  const next=advancement(world,state);
  const footworkBlockedBy=footworkBlocker(world,state,next);
  const roadmap=stages.map((name,i)=>{
    const first=i*3+1, reached=Math.max(0,Math.min(3,level-first+1));
    return {name,reached,current:level>=first&&level<first+3,
      ...(i>0 ? {entryTrial:trials[first-1].name,requirement:trials[first-1].requirement,entryCleared:level>=first,storyReady:trials[first-1].done(state)} : {})};
  });
  const trialOffer=trialOfferProfile(world,state);
  return {level,...(trialOffer?{trialOffer}:{}),power:level*10+Math.floor(a.xp/3),next,roadmap,healthBlockedBy:a.hp<=0?recoveryFirst:null,training:{...trainingTerms(world,state),canBatch:canBatchTrain(world,state)},
    effigy:{focus:trainingFocusProfile(world,state),here:state.location===world.setting,energy:effigyEnergy,ready:!ordinarySparProfile(world,state).blockedBy,footworkEnergy,footworkBlockedBy,ordinarySparring:ordinarySparProfile(world,state),qiSparring:qiSparProfile(world,state)},
    techniques:allowed.map(t=>{
      const uses=state.techniqueMastery?.[t.name] ?? 0;
      const skill={...t,uses,mastery:uses>=6?'Mastered':uses>=3?'Practiced':uses?'Learning':'New',
        ...masteryCost(t,uses), masteryHint:t.level<=level ? masteryHint(t,uses) : null,
        unlocked:t.level<=level,opensAt:realmAt(t.level)};
      const blocker=skill.unlocked ? techniqueBlocker(world,state,skill) : null;
      return {...skill,blockedBy:blocker ? blocker+' No XP or mastery gained.' : null};
    }),shield:Boolean(state.trainingShield),shieldInfo:{
      ready:Boolean(state.trainingShield),remainingMisses:state.trainingShield?1:0,
      // Legacy saves recorded only the boolean. Do not infer its source from
      // the player's root or last trained form; a different shield may remain.
      source:state.trainingShield?(allowed.find(t=>t.name===state.trainingShieldSource&&t.level<=level&&raisesShield(t))?.name??null):null
    }};

}

export const prismChoices = ['Take the Prism Trial with Lin','Take the Prism Trial independently'];
const prismOffer = 'Lin sets the prism on the rail. “I can stand beside you and keep your result out of the public roll. That makes you my student. When I call you to stand beside me, I’ll expect you to come.” He opens the public register. “Or you can do it without me. Everyone gets to see your result, but nobody gets to claim you.” Both routes lead to Qi Condensation. You may postpone the trial without losing progress.';

export const chamberChoices=['Steady the practice seal','Redirect the surge'];
const chamberOffer='Lin puts a cracked practice tile on the rail. “I copied the damage you found below the plaza. When the current rises, steady the crack a little at a time, or guide the surge into the spare groove. Show me you can control it without hiding what happened.” You may postpone the trial without losing progress.';
const chamberResult={
  steady:'You feed the crack one breath at a time. The tile holds, and the tool marks remain clear. Lin lays a strip of tracing paper over them. “Good. The next person can still see what went wrong.”',
  redirect:'You guide the surge into the spare groove. The rail rattles, but the crack stays cold. Lin traces the scorch mark with the end of his brush. “Good. Now we know where the force went.”',
};
const say = narration => ({narration,resolved:false});
const asksRootRole = /^(?:what does (?:my |(?:a |the )?spirit )?(?:spirit )?root (?:do|affect|change)|how does (?:my |a )?(?:spirit )?root (?:work|affect (?:my )?(?:training|cultivation)|change (?:my )?training)|what (?:can|does) (?:my (?:spirit )?root|my affinity) (?:let me do|do|give me)|what (?:are the )?benefits of my (?:spirit )?root|what does (?:my |the )?(?:root )?grade mean)[.!? ]*$/;
const comparesGrade = /^(?:what(?:'s| is) the difference between (?:my |a )?(?:root )?grade and (?:my |a )?(?:cultivation )?realm|is (?:my |a )?(?:(?:high|normal|ancient)[ -]grade (?:spirit )?root|(?:root )?grade) (?:the same as|different from) (?:my |a )?(?:cultivation )?realm)[.!? ]*$/;
const descriptions = {
  Metal:'Metal gives you **Silver Thread**, which earns 2 XP and prepares focus for one ordinary or Qi-guided sparring roll. True Tone Lattice opens at Qi Condensation, Mirror Meridian at Foundation Establishment and Silver Concord at Spirit Core. Focus lowers the required roll by 3, is spent on a hit or miss, and does not stack.',
  Earth:'Earth gives you **Stonepress Form**, which earns 1 XP and raises a shield against the next missed training hit. Faultline Lattice opens at Qi Condensation, Mountain Frame at Foundation Establishment and Deepstone Bastion at Spirit Core. Their shields do not stack.',
  Fire:'Fire gives you **Ember Thread**, a precise flame drill that earns XP. At Foundation Establishment you learn Sunforge Array, then Solar Meridian Crown at Spirit Core.',
  Wood:'Wood gives you **Vital Bloom**, which can mend injuries but does nothing at full health. At Qi Condensation, **Jade Lattice** earns XP and can mend a small injury. At higher realms you learn Emerald Canopy, then Verdant Heart at Spirit Core for stronger healing.',
  'Fire and Water':'Fire gives you **Ember Thread** and Water gives you **Stillwater Veil**. Together they unlock **Steam Spiral** at Qi Condensation, Twin Current Mantle at Foundation Establishment and Tideglass Domain at Spirit Core.',
  Void:'Void lets you learn **Hollow Draw** at Body Tempering, Stage 2. It restores Qi but earns no XP. At Qi Condensation, **Star Compression** earns XP by training control of dense Qi. Quiet Singularity opens at Foundation Establishment, and Stillstar Return at Spirit Core restores Qi while earning XP.',
};
// Identity, grade and root changes are different questions from performing a test.
const rootIdentity = [
  /^(?:my )?(?:root grade|root type|root affinity|root elements?|spirit root grade)[.!? ]*$/,
  /^(?:show|tell me|display)(?: me)? (?:my |the )?(?:spirit root|root grade|root affinity|root type|root elements?)[.!? ]*$/,
  /^check (?:my |the )?(?:root grade|root affinity|root type|root elements?|spirit root grade)[.!? ]*$/,
  /^(?:what (?:grade|type|kind|element|elements|affinity) (?:is|are) (?:my |the )?(?:spirit )?root|what (?:grade|type|kind|element|elements|affinity) (?:does|do) my (?:spirit )?root (?:have|use))[.!? ]*$/,
  /^what (?:kind|type|grade) of (?:spirit )?root do i have[.!? ]*$/,
  /^what (?:spirit )?root do i have[.!? ]*$/,
  /^what(?:'s| is| are) (?:my |the )?(?:root grade|root type|root affinity|root elements?|spirit root grade)[.!? ]*$/,
  /^what (?:my (?:spirit )?root is|(?:grade|element|type|kind|affinity) my (?:spirit )?root is)[.!? ]*$/,
  /^(?:is|would you call) my (?:spirit )?root (?:a |an )?(?:fire|water|wood|void|earth|metal|lightning|ice|wind|single|mixed|mutated|normal|high|ancient|heavenly|divine|supreme)(?: (?:and (?:fire|water)|grade|root|element|affinity))*[.!? ]*$/,
];
const rarityQuery=/^(?:how rare is my (?:spirit )?root|is my (?:spirit )?root (?:rare|common|powerful|strong)|what is the rarity of my (?:spirit )?root)[.!? ]*$/;
const rootChange=/^(?:(?:can|could|how (?:can|do)|is it possible for) i (?:change|upgrade|evolve|improve|replace) (?:my |the )?(?:spirit root|root grade|root affinity)|(?:can|could) i (?:awaken|learn|get|gain) (?:a |another |a second )?(?:second |new |different )?(?:spirit root|root element))[.!? ]*$/;
function rootIdentityAdvice(world,state,intent) {
  const {text,type}=intent;
  const named=text.match(/^ask (lin|examiner lin|wen|wen ruo|the records keeper) (.+)$/);
  const query=named?.[2] ?? text;
  const isRarity=rarityQuery.test(query), isChange=rootChange.test(query);
  const namedBasic=Boolean(named && /^(?:what(?:'s| is| are) (?:my |the )?(?:spirit )?root|about (?:my |the )?(?:spirit )?root (?:grade|affinity))[.!? ]*$/.test(query));
  if (!isRarity&&!isChange&&!namedBasic&&!rootIdentity.some(re=>re.test(query))) return;
  if (!['question','dialogue','unclear','action','stats'].includes(type))return;
  if(named && /lin/.test(named[1]) && !linPresent(world,state)) return namedGuideAway(world,state);
  if(named && !/lin/.test(named[1])) {
    if(!hollowKeeperKnown(state))return say('You have not met the records keeper yet. Follow the examination first. No action taken.');
    if(!hollowContactPresent(world,state,'Wen Ruo'))return namedGuideAway(world,state,'Wen Ruo');
    if(state.clues.length<2)return say('Wen closes the register. “I can help once Lin has finished the examination. Bring his observations first.” No action taken.');
  }
  const speaker=named?(/lin/.test(named[1])?'Lin checks the examination notes. ':'Wen checks the folio. '):'';
  const root=rootProfile(world,state);
  const next=state.clues.length===0?'Inspect the testing pillar.':state.clues.length===1?'Inspect the spirit-jade prism.':'Read folio seven in the Sect Archive.';
  const current=root.confirmed ? rootHeading(world,state)+' · '+root.kind+'.'+(root.name?'':' The examination has not established its name yet.') :
    '**Spirit root not confirmed.** Its elements and grade have not been measured yet. '+next;
  if(isChange)return say(speaker+current+'\n\nYour root is fixed for this playthrough. Training advances your realm and technique mastery, not the root’s inborn grade. To try another root, choose a separate root path from Worlds. No action taken.');
  return say(speaker+current+(isRarity&&root.confirmed?'\n\n'+root.grade+' Grade describes inborn potential. '+descriptions[root.elements.join(' and ')]+
    ' The game does not assign numerical rarity odds or guarantee strength from grade alone.':'')+' No action taken.');
}
function rootGuide(world,state,{text,type}) {
  if (type!=='question' && type!=='dialogue') return;
  const actor=text.match(/^ask (?:examiner )?lin (.+)$/);
  const query=actor ? actor[1] : text;
  if (!(asksRootRole.test(query) || comparesGrade.test(query))) return;
  if (actor && !linPresent(world,state)) return namedGuideAway(world,state);
  const concept=(actor ? 'Lin sets his brush down. “A root is what you start with. A realm is what you earn.” ' : '')+
    'Your root’s elements shape your techniques. Its grade describes its inborn potential, not your realm. You earn higher realms through training and trials.';
  const root=rootProfile(world,state);
  if (!root.confirmed) return say(concept+'\n\nYour own root is not confirmed yet. Keep following the examination before deciding which techniques fit you.');
  const element=root.elements.join(' and ');
  const {gain,cost}=trainingTerms(world,state);
  return say(concept+'\n\n**'+element+' · '+root.grade+' Grade**. '+descriptions[element]+' '+
    (advancement(world,state) ? 'A cultivation turn on this path restores up to '+gain+' Qi for '+cost+' energy. ' : '')+
    'Your current realm is **'+state.progression.realm+'**.');
}

// Public starting paths are not a universal hierarchy. Compare the same
// registry that creates a run and determines ordinary training costs.
// The mystery path is never enumerated until its own exam establishes it.
const rootSpecialty={
  fire:'Ember Thread: 2 XP from flame practice.',
  dual:'Ember Thread and Stillwater Veil; Steam Spiral at Qi Condensation.',
  wood:'Vital Bloom: heals injuries; Jade Lattice at Qi Condensation.',
  earth:'Stonepress Form: 1 XP and a training shield.',
  metal:'Silver Thread: 2 XP and one sparring focus.',
  void:'Hollow Draw restores Qi at Stage 2; Star Compression at Qi Condensation.'
};
function rootComparisonRows(world,state) {
  const rows=rootPathCatalog.map(p=>({key:p.variant,label:p.elements.join(' and '),name:p.name,grade:p.grade,
    startingQi:p.startingQi,gain:p.gain,cost:p.cost,specialty:rootSpecialty[p.variant]}));
  const root=rootProfile(world,state);
  if(root.confirmed && root.elements.includes('Void')) rows.push({key:'void',label:'Void',name:root.name,
    grade:root.grade,...trainingTerms(world,state),specialty:rootSpecialty.void});
  return rows;
}
const rootLine=r=>'• **'+r.label+' · '+r.grade+' Grade** ('+r.name+') — '+
  (r.startingQi===undefined?'':r.startingQi+' starting Qi; ')+'up to '+r.gain+' Qi per '+r.cost+' energy (ordinary cultivation). '+r.specialty;
const rootWords=s=>s.trim().replace(/^(?:a |an |the )/,'').replace(/ (?:spirit )?roots?$/,'').replace(/\s+/g,' ');
function comparisonRoot(ref,rows,world,state) {
  const word=rootWords(ref);
  if (word==='my'||word==='mine'||word==='my spirit'||word==='my current') {
    const root=rootProfile(world,state);
    return root.confirmed ? rows.find(r=>r.label===root.elements.join(' and ')) : null;
  }
  if(word==='fire and water'||word==='dual'||word==='dual element'||word==='mixed')return rows.find(r=>r.key==='dual');
  return rows.find(r=>word===r.label.toLowerCase()||word===r.name.toLowerCase());
}
export function rootComparisonAdvice(world,state,intent) {
  if(world.id!=='h')return;
  const named=intent.text.match(/^ask (lin|examiner lin|wen|wen ruo|the records keeper) (.+)$/);
  const q=(named?.[2]??intent.text).replace(/[.!? ]+$/,'');
  const all=/^(?:compare (?:the |all |my )?(?:spirit )?roots?|(?:show|list)(?: me)? (?:the |all )?(?:spirit )?(?:root types|root paths)|(?:show|list)(?: me)? all (?:spirit )?roots?|what (?:spirit )?roots? (?:are available|can i (?:choose|start with))|what (?:are|is) (?:the |all )?(?:available )?(?:spirit )?root (?:types|paths|grades))$/.test(q) ||
    /^(?:show|list)(?: me)? (?:the |all )?(?:spirit )?roots[.!? ]*$/i.test(intent.raw??'');
  const fastestQuestion=/^(?:which|what) (?:spirit )?root (?:cultivates fastest|has (?:the )?fastest cultivation(?: speed)?|gains qi (?:the )?fastest)$/;
  const goal=q.match(/^(?:(?:which|what) (?:spirit )?root(?: path)? (?:is (?:the )?(?:best|strongest|most powerful|fastest)|should i choose)|(?:what(?:'s| is) )?(?:the )?(?:best|strongest|most powerful|fastest) (?:spirit )?root)(?: for (healing|health|defen[cs]e|shielding|sparring|accuracy|focus|xp|experience|training|cultivation|cultivation speed|qi|qi recovery|combat|damage|strength|power|attack|survival))?$/) || (fastestQuestion.test(q)?[q,'cultivation speed']:null);
  const gradeRealm=/^compare (?:my |the )?(?:root )?grade (?:and|with|to|versus|vs\.?) (?:my |the )?(?:cultivation )?realm$/.test(q);
  const grade=/^(?:what(?:'s| is) the difference between (?:high grade and normal grade|normal grade and high grade)(?: roots?)?|is (?:high grade better than normal grade|normal grade worse than high grade)(?: roots?)?|what does (?:high|normal) grade mean)$/.test(q);
  const versus=q.match(/^compare (.+?) (?:with|to|versus|vs\.?) (.+)$/) ??
    q.match(/^is (.+?) (?:stronger|better|faster|more powerful) than (.+)$/) ??
    q.match(/^what(?:'s| is) the difference between (.+?) and (.+)$/);
  const andPair=!versus&&q.match(/^compare (.+?) and (.+)$/);
  const pair=versus||andPair;
  // Do not take over technique comparisons or generic difference questions.
  const rootMention=pair && (/\b(?:root|roots|fire|water|wood|earth|metal|void|sunheart|twin current|jade seed|deepstone|silver chime|hollow star)\b/.test(pair[1]+' '+pair[2])) &&
    !/\b(?:realm|stage|technique|skill|cultivation|qi|xp|energy|grade)\b/.test(pair[1]+' '+pair[2]);
  if(!all&&!goal&&!grade&&!gradeRealm&&!rootMention)return;
  if(!['question','dialogue','advice','action','unclear','stats'].includes(intent.type))return;
  if(intent.deferred||intent.incompleteQuote)return say('Ask one comparison at a time. No action taken.');
  if(named&&/lin/.test(named[1])&&!linPresent(world,state))return namedGuideAway(world,state);
  if(named&&!/lin/.test(named[1])){
    if(!hollowKeeperKnown(state))return say('You have not met the records keeper yet. Follow the examination first. No action taken.');
    if(!hollowContactPresent(world,state,'Wen Ruo'))return namedGuideAway(world,state,'Wen Ruo');
    if(state.clues.length<2)return say('Wen closes the register. “Bring Lin’s examination notes first.” No action taken.');
  }
  const speaker=named?(/lin/.test(named[1])?'Lin draws two lines on the practice board. “Talent is not a victory.” ':'Wen opens the sect register. “Read the whole entry, not only the grade.” '):'';
  const rows=rootComparisonRows(world,state), root=rootProfile(world,state);
  const conclusion='Every path earns the same realms through training and trials. Grade alone does not determine power, and the game has no universal damage ranking. Your root is unchanged.';
  const current=root.confirmed?'Your current root is **'+root.elements.join(' and ')+' · '+root.grade+' Grade**.':'Your own root is not confirmed yet.';
  if(gradeRealm)return say(speaker+'Root grade describes inborn aptitude. Realm describes earned advancement. '+current+' Your current realm is **'+state.progression.realm+'**. Training and the required trials advance your realm, not your root’s grade. No action taken.');
  if(grade)return say(speaker+'**Normal and High Grade** describe inborn aptitude, not earned rank. Sunheart is the selectable High Grade Fire path, with '+rows.find(r=>r.key==='fire').startingQi+' starting Qi and '+rows.find(r=>r.key==='fire').gain+' Qi per cultivation turn. The other selectable elemental paths are Normal Grade, with different abilities. '+conclusion+' '+current+' No action taken.');
  if(rootMention&&!all&&!goal){
    const left=comparisonRoot(pair[1],rows,world,state), right=comparisonRoot(pair[2],rows,world,state);
    if(!left||!right)return say(speaker+'I can compare only established paths. Fire and Water is one mixed root, not two separate selectable paths. The known choices are '+rows.map(r=>r.label).join(', ')+'. '+current+' No action taken.');
    if(left.key===right.key)return say(speaker+'Those names refer to the same root.\n\n'+rootLine(left)+'\n\n'+conclusion+' No action taken.');
    return say(speaker+'**Root comparison**\n'+rootLine(left)+'\n'+rootLine(right)+'\n\n'+conclusion+' '+current+' No action taken.');
  }
  const aim=goal?.[1]??'';
  let advice='There is no single strongest root. Choose the style you enjoy.';
  if(/healing|health/.test(aim))advice='For healing, Wood is the dedicated injury-recovery path. Vital Bloom does not heal above maximum HP.';
  else if(/defen[cs]e|shield/.test(aim))advice='For shielding, Earth combines XP practice with a training shield; Fire and Water can raise Stillwater Veil. Shields absorb one missed sparring strike, not every kind of damage.';
  else if(/sparring|accuracy|focus/.test(aim))advice='For sparring focus, Metal prepares one focused roll with Silver Thread. Any root may also practice measured steps.';
  else if(/xp|experience/.test(aim))advice='For starting XP drills, Fire, Fire and Water, and Metal can earn 2 XP per successful technique. Their Qi and energy costs differ. Ordinary cultivation earns 1 XP on every path.';
  else if(/training|cultivation|qi/.test(aim)||/fastest/.test(q)){
    const fastest=rows.reduce((best,r)=>r.gain/r.cost>best.gain/best.cost?r:best);
    advice='For ordinary cultivation Qi per energy, '+fastest.label+' leads these established paths: '+fastest.gain+' Qi for '+fastest.cost+' energy, capped at your Qi maximum. That does not measure all techniques or determine the strongest character. If you mean technique-based Qi recovery, ask which technique is best for Qi.';
  }else if(/combat|damage|strength|power|attack|survival/.test(aim))advice='For combat, the game has shields, healing and training focus, but no universal damage ranking by root. Choose according to the actual technique and situation.';
  return say(speaker+'**Compare spirit roots**\n'+advice+'\n\n'+rows.map(rootLine).join('\n')+'\n\n'+conclusion+' '+current+' To try another selectable path, start it separately from Worlds. No action taken.');
}

// A player's ordinary "what can I do with my root?" is practical advice,
// not a request to repeat the main quest choices or execute a technique.
const rootPractice=/^(?:what (?:can|could|should) i (?:do|learn|practice|practise|use|train) with my (?:spirit )?root|how (?:can|do|should) i (?:use|train|practice|practise|cultivate) (?:with )?my (?:spirit )?root|what (?:powers|abilities|skills|techniques) (?:does my (?:spirit )?root (?:give|teach) me|can i (?:learn|use|practice|practise) with my (?:spirit )?root)|what (?:are|is) my (?:spirit )?root(?:'s)? (?:powers|abilities|skills|techniques))[.!? ]*$/;
function rootPracticeAdvice(world,state,intent,profile) {
  const named=intent.text.match(/^ask (lin|examiner lin|wen|wen ruo|the records keeper) (.+)$/);
  const query=named?.[2] ?? intent.text;
  if (!rootPractice.test(query) || !['question','dialogue','advice'].includes(intent.type)) return;
  if(named && /lin/.test(named[1]) && !linPresent(world,state)) return namedGuideAway(world,state);
  if(named && !/lin/.test(named[1])) {
    if(!hollowKeeperKnown(state))return say('You have not met the records keeper yet. Follow the examination first. No action taken.');
    if(!hollowContactPresent(world,state,'Wen Ruo'))return namedGuideAway(world,state,'Wen Ruo');
    if(state.clues.length<2)return say('Wen closes the register. “I can help once Lin has finished the examination. Bring his observations first.” No action taken.');
  }
  const root=rootProfile(world,state);
  const speaker=named ? (/lin/.test(named[1])?'Lin says, “Start with the current you can control.” ':'Wen runs a finger down the training folio. ') : '';
  if(!root.confirmed) {
    const next=state.clues.length===0?'Inspect the testing pillar.':state.clues.length===1?'Inspect the spirit-jade prism.':'Read folio seven in the Sect Archive.';
    return say(speaker+'Your spirit root is not confirmed yet. '+next+' '+(state.stats.hp<=0?recoveryFirst:'Until then, cultivate normally.')+' No action taken.');
  }
  const specific=profile.techniques.filter(t=>t.elements.length>0);
  const available=specific.filter(t=>t.unlocked);
  const lines=available.map(t=>'• '+t.name+' — '+t.qi+' Qi, '+t.energy+' energy. '+t.description+' '+(t.blockedBy ?? 'Ready: type “Use '+t.name+'”.'));
  const next=specific.find(t=>!t.unlocked);
  const future=next?'Next root technique: **'+next.name+'** at '+next.opensAt+'.':'You have unlocked all techniques for this root.';
  const terms=profile.training, advancementHint=profile.healthBlockedBy ? recoveryFirst+' '+(profile.next?.hint.replace(recoveryFirst,'').trim()||(!profile.next?atCap:'')) : !profile.next ? atCap :
    profile.next.trial && profile.next.prepared ? 'No more cultivation needed. '+profile.next.hint :
    'Cultivate for up to '+terms.gain+' Qi and 1 XP per '+terms.cost+' energy. '+
    (state.stats.energy<terms.cost?'Rest first: you have '+state.stats.energy+' energy. ':'')+profile.next.hint;
  return say(speaker+'**'+root.elements.join(' and ')+' · '+root.grade+' Grade** — '+state.progression.realm+'.\n\n'+
    (lines.length?'**Your unlocked root techniques**\n'+lines.join('\n'):'No root-specific technique is unlocked yet. Still Breath is available to all roots when Qi is below maximum.')+
    '\n\n'+future+' '+advancementHint+' No action taken.');
}

// Show the actual four playable realms, rather than inventing future powers.
const realmMapQuestion=/^(?:what (?:are|is) (?:all (?:of )?)?(?:the )?(?:cultivation )?(?:realms|realm ranks|realm order|realm ladder|realm progression)|(?:show|list|explain|describe)(?: me)? (?:all )?(?:the |my )?(?:cultivation )?(?:realms|realm path|realm map|realm ladder|cultivation roadmap)|(?:how many|what are the) (?:cultivation )?realms(?: are there)?|what (?:is|are) (?:the )?highest (?:cultivation )?realm(?:s)?|what(?:'s| is) (?:my |the )?next realm(?: after this(?: one)?)?|what comes after (?:body tempering|qi condensation|foundation establishment|spirit core))[.!? ]*$/;
const meridianQuestion=/^(?:what (?:are|is) (?:my |the )?meridians?|how many meridians (?:have i opened|do i have|are open)|how do (?:my |the )?meridians work|what happens to (?:my |the )?meridians when i advance)[.!? ]*$/;
function realmRoadmap(world,state,intent,profile) {
  const named=intent.text.match(/^ask (?:examiner )?lin (.+)$/);
  const query=named?.[1] ?? intent.text;
  const aboutMeridians=meridianQuestion.test(query);
  if (!aboutMeridians && !realmMapQuestion.test(query)) return;
  if (named && !linPresent(world,state)) return namedGuideAway(world,state);
  const next=profile.roadmap.find(r=>r.reached===0);
  const aboutNext=/^(?:what(?:'s| is) (?:my |the )?next realm|what comes after)/.test(query);
  let target=next;
  const after=query.match(/^what comes after (body tempering|qi condensation|foundation establishment|spirit core)/)?.[1];
  if (after) target=profile.roadmap[stages.findIndex(n=>n.toLowerCase()===after)+1];
  const summary=aboutNext ? (target ? '**'+target.name+'** is the next realm'+(after?' after '+stages.find(n=>n.toLowerCase()===after):' for you')+'. Enter through the '+target.entryTrial+'. '+(target.entryCleared?'You already passed it.':target.storyReady?'Story requirement met.':target.requirement) :
    'Spirit Core is the highest playable realm. There is no higher realm in this build.') : '';
  const lines=profile.roadmap.map(r=>'• '+r.name+' — '+r.reached+'/3 stages reached'+(r.current?' (current realm)':'')+
    (r.entryTrial ? ' · '+r.entryTrial+(r.entryCleared?' passed.':r.storyReady?' — story requirement met.':' — '+r.requirement) : '.'));
  return say((named?'Lin draws four circles on a scrap of paper. ':'')+
    (aboutMeridians?'Meridians carry Qi through the body. In this adventure, each stage widens that circuit. Meridian openings are represented by your stage, not a separate spendable point system.\n\n':'')+
    (summary?summary+'\n\n':'')+'**Cultivation path · '+profile.level+'/12 stages reached**\n'+lines.join('\n')+
    '\n\nCurrent: '+state.progression.realm+'. '+(profile.next?'Next stage: '+profile.next.realm+'. '+profile.next.hint:atCap)+
    ' Every advancement grants 5 maximum HP, resets Qi, and keeps accumulated XP. Root grade is separate. No action taken.');
}

// A character's earned power is visible, even before their root is measured.
const powerQuestion=/^(?:how (?:strong|powerful) am i(?: right now| now)?|what(?:'s| is) my (?:power(?: level| rating)?|strength)|what does (?:my |the )?power(?: level| rating)? mean|how is (?:my |the )?power(?: level| rating)? calculated|(?:show|check)(?: me)? my power(?: level| rating)?)[.!? ]*$/;
function powerAdvice(world,state,intent,profile) {
  const named=intent.text.match(/^ask (?:examiner )?lin (.+)$/);
  if (!powerQuestion.test(named?.[1] ?? intent.text)) return;
  if (named && !linPresent(world,state)) return namedGuideAway(world,state);
  const a=state.stats,root=rootProfile(world,state);
  return say((named?'Lin studies your stance. “Talent is not the same thing as strength.”\n\n':'')+
    '**'+state.progression.realm+' · Level '+profile.level+' · Power '+profile.power+'**\n'+
    (root.confirmed?'Spirit root: '+root.elements.join(' and ')+' · '+root.grade+' Grade.':'Spirit root: not confirmed yet.')+'\n'+
    'HP '+a.hp+'/'+a.hpMax+' · Qi '+a.qi+'/'+a.qiMax+' · Energy '+a.energy+'/'+a.energyMax+'.\n\n'+
    'Power is a progression score, not a guaranteed combat result: 10 per level and 1 per 3 accumulated XP. Root grade, available Qi and technique mastery are separate. '+
    (profile.next?'Next: '+profile.next.realm+'. '+profile.next.hint:atCap)+' No action taken.');
}

function breakthroughAdvice(world,state,{text},profile) {
  const named = text.match(/^ask (?:examiner )?lin (.+)$/);
  const question = (named?.[1] ?? text).replace(/^(?:if|whether) i can /,'can i ');
  if (!/^(?:(?:(?:can|could|should) i|am i ready to) break ?through(?: now)?[.!? ]*|break ?through\?)$/.test(question)) return;
  if (named && !linPresent(world,state)) return namedGuideAway(world,state);
  const {next,training}=profile;
  if (!next) return say(atCap);
  if (next.trial) return say(next.hint+' The trial costs '+trialEnergy+' energy. No action taken.');
  const energy = state.stats.energy < training.cost ? ' Rest to reach '+training.cost+' energy before you cultivate.' : '';
  return say('This stage doesn’t have a separate trial. '+next.hint+energy+' No action taken.');
}

const oneDrillQuestion = /^(?:(?:do i have enough energy (?:to (?:train|cultivate)|for (?:training|one (?:drill|cultivation turn)))|can i (?:train|cultivate))(?: (?:now|without resting|before i rest))?)[.!? ]*$/;
const stageBudgetQuestion = /^(?:(?:do i have enough energy to (?:advance|reach (?:my |the )?next stage)|can i reach (?:my |the )?next stage)(?: (?:before i rest|now|without resting))?|how much energy (?:(?:do i need|will it take) (?:for|to reach)|until|to reach) (?:my |the )?next stage)[.!? ]*$/;
const drillCostQuestion = /^(?:how much energy (?:does (?:one |a )?(?:cultivation turn|training turn|cultivating|training|one drill) cost|do i need for (?:one |a )?(?:cultivation turn|training turn|drill)))[.!? ]*$/;
const trainingQuestions = [
  /^how many (?:times|turns|drills)(?: do i (?:need to|have to)| until i)? (?:cultivate|train|advance|break through)[.!? ]*$/,
  /^how (?:much|long) (?:more )?(?:do i need to )?(?:train|cultivate|training|cultivation)(?: (?:do i need|is left))?[.!? ]*$/,
  /^how many (?:training |cultivation )?(?:turns|drills) (?:until|to reach) (?:my |the )?next (?:stage|realm)[.!? ]*$/,
  /^how much energy (?:do i need to reach|will it take to reach|until|to reach) (?:my |the )?next realm[.!? ]*$/,
  /^(?:do i have enough energy (?:to|for) (?:break through)|can i reach (?:my |the )?next realm)(?: (?:before i rest|now|without resting))?[.!? ]*$/,
];
// Compare only repeatable, non-random practice actions. XP carries over;
// Still Breath mastery changes its cost after the third successful use.
// Advancing an ordinary stage still requires a final Cultivate; a realm trial
// instead stops as soon as the resources are prepared.
const safePlanQuestion=/^(?:(?:compare|show|review) (?:my |the )?safe training plans?|(?:plan|optimize|optimise) (?:my )?(?:cultivation|training)|how (?:can|do|should) i (?:train|cultivate) (?:efficiently|safely)|what(?:'s| is) (?:the )?(?:safest|most energy-efficient|lowest-energy) way to (?:advance|train|cultivate|reach (?:my |the )?next stage))[.!? ]*$/;
export function basicTrainingPlan(world,state,profile){
  const next=profile.next;
  if(!next)return null;
  const {gain,cost}=profile.training, a=state.stats;
  const qMax=next.qiNeeded,xMax=next.xpNeeded,here=state.location===world.setting;
  const startQ=Math.min(qMax,a.qi),startX=Math.min(xMax,a.xp);
  const breath=techniques.find(t=>t.name==='Still Breath');
  const startUses=Math.min(3,state.techniqueMastery?.[breath.name]??0);
  const memo=new Map();
  const empty={energy:0,steps:[]};
  const go=(q,x,uses)=>{
    const ready=q===qMax&&x===xMax;
    if(ready&&next.trial)return empty;
    const key=q+':'+x+':'+uses;
    if(memo.has(key))return memo.get(key);
    const candidates=[];
    const add=(command,energy,tail)=>candidates.push({energy:energy+tail.energy,steps:[command,...tail.steps]});
    const trainedQ=Math.min(qMax,q+gain),trainedX=Math.min(xMax,x+1);
    add('Cultivate',cost,!next.trial&&trainedQ===qMax&&trainedX===xMax?empty:go(trainedQ,trainedX,uses));
    if(q<qMax)add('Use '+breath.name,masteryCost(breath,uses).energy,go(Math.min(qMax,q+qiRestoreAmount(breath.name)),x,Math.min(3,uses+1)));
    if(here&&x<xMax)add('Practice footwork',footworkEnergy,go(q,x+1,uses));
    candidates.sort((p,n)=>p.energy-n.energy||p.steps.length-n.steps.length);
    memo.set(key,candidates[0]);return candidates[0];
  };
  const count=Math.max(next.trial?0:1,Math.ceil((qMax-startQ)/gain),xMax-startX);
  return {ordinary:{energy:count*cost,steps:Array(count).fill('Cultivate')},efficient:go(startQ,startX,startUses)};
}
function basicTrainingAdvice(world,state,intent,profile){
  const named=/^ask (?:examiner )?lin (?:to )?/.exec(intent.text);
  const query=named?intent.text.slice(named[0].length):intent.text;
  if(!safePlanQuestion.test(query))return;
  if(named&&!linPresent(world,state))return namedGuideAway(world,state);
  if(!profile.next)return say(atCap+' No action taken.');
  const next=profile.next, a=state.stats;
  const plan=basicTrainingPlan(world,state,profile);
  const compress=steps=>{
    const groups=[];
    for(const step of steps){
      if(groups.at(-1)?.command===step)groups.at(-1).count++;
      else groups.push({command:step,count:1});
    }
    return groups.map(g=>g.command+' ×'+g.count).join(' → ');
  };
  const summary=(label,route)=>label+': '+route.energy+' energy · '+route.steps.length+' practice turns.'+
    (route.steps.length?'\nSteps: '+compress(route.steps):' No more practice needed.');
  const trial=next.trial?' The '+next.trial+' is a separate '+trialEnergy+' energy action. '+next.hint:'';
  const total=plan.efficient.energy+(next.trial?trialEnergy:0);
  return say('**Safe training plan — '+next.realm+'**\n'+
    'Qi '+a.qi+'/'+next.qiNeeded+' · XP '+a.xp+'/'+next.xpNeeded+' · Energy '+a.energy+'/'+a.energyMax+'.\n\n'+
    summary('Cultivation only',plan.ordinary)+'\n\n'+summary('Lowest energy with basic practice',plan.efficient)+
    (plan.ordinary.energy>plan.efficient.energy?'\nSaves '+(plan.ordinary.energy-plan.efficient.energy)+' energy.':'')+
    '\n\n'+(total>a.energy?'You need to rest along the way; the total including any trial is '+total+' energy.':'You have enough energy for this budget; story requirements still apply.')+
    (state.location!==world.setting?' Footwork is only available at the Testing Plaza.':'')+
    (a.hp<=0?' '+recoveryFirst:'')+(state.conversation?.offer?' Answer the outstanding offer before training.':'')+
    trial+' These are estimates using current training rates and Still Breath mastery, not a comparison with every root technique or random sparring. Send each step when ready. Nothing is queued. No action taken.');
}

function realmTrainingAdvice(state,profile,world) {
  const {level,training:{gain,cost}}=profile;
  const last=Math.ceil(level/3)*3;
  const trial=trials[last];
  if (!trial) return say('Spirit Core is the highest realm. You can still advance to Stage 3. Ask how many turns you need for the next stage.'+(state.stats.hp<=0?' '+recoveryFirst:''));
  const a=state.stats;
  let qi=a.qi,xp=a.xp,turns=0;
  // XP carries forward, but every stage advance resets Qi to zero.
  for (let stage=level;stage<=last;stage++) {
    const count=Math.max(stage===last?0:1,Math.ceil((a.qiMax-qi)/gain),stage*3-xp);
    turns+=count; xp+=count; qi=0;
  }
  const total=turns*cost+trialEnergy;
  const intro=turns ? '**'+turns+' cultivation turn'+(turns===1?'':'s')+' left** at your current training rate' : '**No more cultivation needed**';
  return say(intro+' to reach **'+realmAt(last+1)+'**. Budget '+total+' energy total: '+turns*cost+
    ' for cultivation and '+trialEnergy+' for the **'+trial.name+'**.'+
    (total>a.energy ? ' You have '+a.energy+' energy now, so you’ll need to rest along the way.' : '')+
    (trial.done(state) ? '' : ' '+trial.requirement)+
    (state.location!==world.setting ? ' Take the trial at the Testing Plaza.' : '')+
    (a.hp<=0?' '+recoveryFirst:'')+' No action taken.');
}

const xpQuestion = /^(?:how (?:much|many) xp (?:do i need|am i missing)(?: (?:for|to reach) (?:my |the )?next stage)?|how (?:can|do) i (?:gain|get|earn) (?:cultivation )?xp|what (?:counts toward|gives) (?:my )?(?:cultivation )?xp)[.!? ]*$/;
function xpAdvice(world,state,intent,profile) {
  if (!['question','dialogue','stats'].includes(intent.type)) return;
  const named=intent.text.match(/^ask (?:examiner )?lin (.+)$/);
  if (!xpQuestion.test(named?.[1] ?? intent.text)) return;
  if (named && !linPresent(world,state)) return namedGuideAway(world,state);
  const a=state.stats, next=profile.next;
  const xpLeft=next ? Math.max(0,next.xpNeeded-a.xp) : 0;
  const progress=next ? '**'+next.realm+'**\nXP: '+a.xp+'/'+next.xpNeeded+
    (xpLeft ? ' ('+xpLeft+' more needed)' : ' (requirement met)')+
    ' · Qi: '+a.qi+'/'+next.qiNeeded+'.'+(next.trial ? ' '+next.hint : '') : atCap;
  const practice=[
    ...(next ? ['Cultivate: 1 XP and up to '+profile.training.gain+' Qi for '+profile.training.cost+' energy.'] : []),
    ...(next ? ['Practice footwork: 1 XP for '+footworkEnergy+' energy, no Qi or injury risk.'+(profile.effigy.footworkBlockedBy?' '+profile.effigy.footworkBlockedBy:'')] : []),
    'A clean sparring hit: 2 XP. Spar at the Testing Plaza ('+profile.effigy.ordinarySparring.chance+'% chance, 4 energy, no Qi).',
    ...(profile.effigy.qiSparring.unlocked ? ['Spar with Qi: 3 XP on a successful hit, 8 Qi and 4 energy at the Testing Plaza.'] : []),
    ...profile.techniques.filter(t=>t.unlocked && isDrill(t)).map(t=>t.name+': '+drillXp(t)+' XP at the Testing Plaza.'),
  ];
  return say(progress+(a.hp<=0?' '+recoveryFirst:'')+'\n\n'+practice.map(line=>'• '+line).join('\n')+
    '\n\nStill Breath restores Qi but gives no XP. XP carries over when you advance; Qi resets. No action taken.');
}

const qiRecoveryQuestion = /^(?:how (?:can|do) i (?:recover|restore|refill|regain|replenish|build up|fill up) (?:my )?qi|how (?:much|many) qi (?:am i missing|do i need)(?: (?:for|to reach) (?:my |the )?next stage)?)[.!? ]*$/;
const qiCarryQuestion = /^(?:will i keep (?:my )?qi (?:after|when) i (?:advance|break ?through)|does (?:my )?qi (?:reset|carry over) (?:after|when) i (?:advance|break ?through)|what happens to (?:my )?qi when i advance)[.!? ]*$/;
const qiRestoreAmount = name => techniques.find(t=>t.name===name)?.qiRestore ?? (name==='Still Breath' ? 10 : 18);

function qiAdvice(world,state,intent,profile) {
  if (!['question','dialogue','stats'].includes(intent.type)) return;
  const named=intent.text.match(/^ask (?:examiner )?lin (.+)$/);
  const query=named?.[1] ?? intent.text;
  const carry=qiCarryQuestion.test(query);
  if (!carry && !qiRecoveryQuestion.test(query)) return;
  if (named && !linPresent(world,state)) return namedGuideAway(world,state);
  if (carry) return say((profile.next ?
    'Qi resets to 0 when you advance a stage or finish a realm trial. XP carries over.' : atCap)+' No action taken.');
  const a=state.stats, missing=a.qiMax-a.qi;
  const status='Qi: '+a.qi+'/'+a.qiMax+
    (profile.next ? ' for '+profile.next.realm : '')+'.';
  if (!missing) return say(status+' Your Qi is already full.'+
    (profile.next?.trial ? ' '+profile.next.hint : a.hp<=0?' '+recoveryFirst:'')+' No action taken.');
  const options=[
    ...(profile.next ? ['Cultivate: recover '+Math.min(missing,profile.training.gain)+' Qi for '+profile.training.cost+' energy and gain 1 XP.'+
      (a.hp<=0 ? ' '+recoveryFirst : a.energy<profile.training.cost ? ' Rest first.' : '')] : []),
    ...profile.techniques.filter(t=>t.unlocked && restoresQi(t)).map(t=>
      t.name+': recover '+Math.min(missing,qiRestoreAmount(t.name))+' Qi for '+t.energy+' energy'+(isDrill(t)?' and gain '+drillXp(t)+' XP.':', no XP.')+(t.blockedBy?' '+t.blockedBy:'')),
  ];
  const pill=sectSuppliesPanel(world,state)?.qiPill;
  if(pill)options.push(pill.quantity
    ? 'Qi Recovery Pill: recover '+pill.recovery+' Qi in one turn, consumes one carried pill ('+pill.quantity+' carried), no energy or XP.'+(pill.use.blockedBy?' '+pill.use.blockedBy:'')
    : 'Qi Recovery Pill: optional '+pill.price+' in-game gold at the supply booth; no pill carried.'+(pill.buy.blockedBy?' '+pill.buy.blockedBy:''));
  return say(status+' You’re missing '+missing+' Qi.\n\n'+options.map(line=>'• '+line).join('\n')+
    '\n\nRest restores HP and energy, not Qi. If Cultivate advances a stage, your Qi resets then. No action taken.');
}

function trainingAdvice(world,state,intent,profile) {
  if (!['question','dialogue','stats'].includes(intent.type)) return;
  const named=intent.text.match(/^ask (?:examiner )?lin (.+)$/);
  const question=named?.[1] ?? intent.text;
  const oneDrill=oneDrillQuestion.test(question), stageBudget=stageBudgetQuestion.test(question), drillCost=drillCostQuestion.test(question);
  if (!oneDrill && !stageBudget && !drillCost && !trainingQuestions.some(pattern=>pattern.test(question))) return;
  if (named && !linPresent(world,state)) return namedGuideAway(world,state);
  const {next,training:{cost,gain,canBatch}}=profile;
  if (!next) return say(atCap);
  if (/\bnext realm\b|\bbreak through\b/.test(question)) return realmTrainingAdvice(state,profile,world);
  const a=state.stats;
  const turns=Math.max(next.trial ? 0 : 1,Math.ceil((next.qiNeeded-a.qi)/gain),next.xpNeeded-a.xp);
  const label=n=>n+' cultivation turn'+(n===1?'':'s');
  const trial=trials[profile.level];
  if (a.hp<=0) {
    const total=turns*cost+(trial?trialEnergy:0);
    return say(recoveryFirst+' One cultivation turn costs '+cost+' energy for up to '+gain+' Qi and 1 XP. '+
      (turns?turns+' cultivation '+(turns===1?'turn':'turns')+' remain. ':'No more cultivation needed. ')+
      (trial?'The '+trial.name+' costs '+trialEnergy+' more energy. ':'')+'Next-stage energy budget: '+total+'. No action taken.');
  }
  if (drillCost) return say('One cultivation turn costs '+cost+' energy for up to '+gain+' Qi and 1 XP. You have '+a.energy+' energy now.'+(trial&&!turns?' You don’t need another cultivation turn. '+next.hint:a.energy<cost?' Rest first.':'')+' No action taken.');
  if (oneDrill) {
    if (trial && !turns) return say('You don’t need another cultivation turn. '+next.hint+' No action taken.');
    return say((a.energy>=cost?'Yes, one':'Not yet. One')+' cultivation turn costs '+cost+' energy. You have '+a.energy+
      ' now.'+(a.energy<cost?' Rest first.':'')+' No action taken.');
  }
  if (stageBudget) {
    const total=turns*cost+(trial ? trialEnergy : 0);
    const factors=[
      ...(turns ? [turns*cost+' for '+label(turns)] : []),
      ...(trial ? [trialEnergy+' for the '+trial.name] : []),
    ];
    return say('You need **'+total+' energy** to reach **'+next.realm+'**: '+factors.join(' and ')+
      '. You have '+a.energy+' energy now, so you '+(a.energy<total?'need to rest.':'have enough energy.')+
      (trial && !trial.done(state) ? ' '+trial.requirement : '')+
      (trial && state.location!==world.setting ? ' Take the trial at the Testing Plaza.' : '')+' No action taken.');
  }
  if (!turns) return say('**No more cultivation needed.** '+next.hint+' The trial itself costs '+trialEnergy+' energy.');
  const available=Math.min(turns,Math.floor(a.energy/cost));
  const energy=available===0 ? 'You’re out of training energy. Rest first.' :
    available<turns ? 'You have energy for '+label(available)+' before you need to rest.' :
    'You have enough energy for all '+turns+'.';
  return say('**'+label(turns)+' left** until '+(next.trial?'you’re prepared for the '+next.trial:next.realm)+
    '. Each costs '+cost+' energy and gives up to '+gain+' Qi plus 1 XP. '+energy+
    (trial ? ' The trial is a separate choice and costs '+trialEnergy+' more energy.'+
      (trial.done(state) ? '' : ' '+trial.requirement) : '')+
    (state.conversation?.offer ? ' Lin is waiting on your answer to his earlier offer.' :
      canBatch ? ' You can choose “Train to the next stage” to do the drills in one session.' :
      state.location!==world.setting ? ' Return to the Testing Plaza to train in a session.' : ''));
}

const drillXp = t => t.trainingXp ?? (t.name==='Ember Thread' ? 2 : 3);
const restoresQi = t => t.name==='Still Breath'||t.name==='Hollow Draw'||Boolean(t.qiRestore);
const raisesShield = t => t.name==='Stillwater Veil'||t.name==='Steam Spiral'||Boolean(t.trainingShield);
const heals = t => t.name==='Vital Bloom';
const isDrill = t => Boolean(t.trainingXp) || ['Ember Thread','Steam Spiral','Jade Lattice','Star Compression'].includes(t.name);
const healingAmount=t=>heals(t)?9:t.trainingHeal??(t.name==='Jade Lattice'?4:0);

// Compare actual one-turn outcomes, not a made-up damage rating. Current
// mastery discounts, capped recovery, affinity and blocker come from profile.
const recommendationPattern=/^(?:(?:which|what) (?:of my )?(?:technique|skill|ability) (?:is (?:the )?(?:best|strongest|most powerful|most efficient)|should i (?:use|practice|learn))|(?:(?:what(?:'s| is)|which is) (?:my |the )?)?(?:best|strongest|most powerful|most efficient) (?:technique|skill|ability))(?: (?:for|to) (?:me |my )?(xp|experience|training|qi(?: recovery)?|(?:recover|restore|refill)(?:ing)? qi|heal(?:ing)?|hp|health|defen[cs]e|shield(?:ing)?|protection|damage|combat|(?:sparring )?focus|precision|accuracy))?(?: (?:right )?now)?[.!? ]*$/;
function techniqueRecommendation(world,state,intent,profile) {
  if(!['question','dialogue','advice','unclear'].includes(intent.type))return;
  const named=intent.text.match(/^ask (?:examiner )?lin (.+)$/);
  const query=named?.[1]??intent.text;
  const match=recommendationPattern.exec(query);
  if(!match)return;
  if(named&&!linPresent(world,state))return namedGuideAway(world,state);
  const a=state.stats,root=rootProfile(world,state);
  if(/^(?:(?:sparring )?focus|precision|accuracy)$/.test(match[1]??'')){
    const prep=profile.effigy.focus;
    const note=' Focus lowers the required roll by 3 for one ordinary or Qi-guided sparring attempt, never stacks and does not change trials. No action taken.';
    if(prep.ready)return say('Your sparring focus is already ready'+(prep.source?' from '+prep.source:' (original source not recorded)')+'. No additional focus is needed.'+note);
    const steps='Practice measured steps: '+prep.energy+' energy, no Qi or XP, one turn.'+(prep.blockedBy?' '+prep.blockedBy:' Ready now.');
    if(!root.confirmed)return say('Your spirit root is not confirmed yet, but you can prepare focus without a root technique. '+steps+note);
    if((state.prismOffer&&profile.level===3||state.chamberTrialOffered&&profile.level===6)&&profile.next?.ready)
      return say('Your trial choice is waiting. You can postpone the trial. '+profile.next.hint+' Focus does not affect trials. No action taken.');
    const compatible=profile.techniques.filter(t=>t.trainingFocus);
    const unlocked=compatible.filter(t=>t.unlocked).sort((x,y)=>x.qi-y.qi||x.energy-y.energy||drillXp(y)-drillXp(x));
    const ready=unlocked.find(t=>!t.blockedBy);
    if(ready)return say('**'+ready.name+'** — prepare focus and gain '+drillXp(ready)+' XP for '+ready.qi+' Qi and '+ready.energy+' energy. '+ready.mastery+'. Lowest Qi cost among ready focus techniques. '+steps+note);
    if(!compatible.length)return say('This root has no focus technique. '+steps+note);
    if(!unlocked.length)return say(compatible[0].name+' unlocks at '+compatible[0].opensAt+'. '+steps+note);
    return say('No focus technique is ready. '+unlocked[0].name+': '+unlocked[0].blockedBy+' '+steps+note);
  }
  if(!root.confirmed)return say('Your spirit root is not confirmed yet. Finish the examination before choosing a root technique. Still Breath can restore Qi when you have space in your reserve. No action taken.');
  const goal=match[1]??'general';
  const requested=/^(?:xp|experience|training)$/.test(goal)?'XP':/qi/.test(goal)?'Qi':
    /^(?:heal(?:ing)?|hp|health)$/.test(goal)?'HP':/^(?:defen[cs]e|shield|shielding|protection)$/.test(goal)?'shield':'general';
  const efficient=/\bmost efficient\b/.test(query);
  if((state.prismOffer&&profile.level===3||state.chamberTrialOffered&&profile.level===6)&&profile.next?.ready)
    return say('Your trial choice is waiting. You can postpone the trial. '+profile.next.hint+' No technique was used or resources spent.');
  const values={
    XP:t=>isDrill(t)?drillXp(t):0,
    Qi:t=>restoresQi(t)?Math.min(a.qiMax-a.qi,qiRestoreAmount(t.name)):0,
    HP:t=>Math.min(a.hpMax-a.hp,healingAmount(t)),
    shield:t=>raisesShield(t)?1:0
  };
  const supports={
    XP:t=>isDrill(t), Qi:t=>restoresQi(t),HP:t=>healingAmount(t)>0,shield:t=>raisesShield(t)
  };
  const lowerCost=(x,y)=>x.energy-y.energy||x.qi-y.qi;
  function line(kind) {
    if(kind==='Qi'&&a.qi>=a.qiMax)return 'Your Qi is already full.'+(profile.next?.trial?' '+profile.next.hint:'');
    if(kind==='HP'&&a.hp>=a.hpMax)return 'Your HP is already full.';
    if(kind==='shield'&&profile.shield)return 'You already have a shield'+(profile.shieldInfo.source?' from '+profile.shieldInfo.source:'')+'. Shields do not stack.';
    const compatible=profile.techniques.filter(supports[kind]);
    const unlocked=compatible.filter(t=>t.unlocked);
    if(!compatible.length)return 'You have no '+(kind==='HP'?'healing':kind==='shield'?'shield':kind)+' technique on this root.'+(kind==='HP'?' Rest restores HP.':'');
    if(!unlocked.length)return 'No '+kind+' technique is unlocked yet. '+compatible[0].name+' unlocks at '+compatible[0].opensAt+'.';
    const value=values[kind];
    const score=t=>efficient&&kind!=='shield'?value(t)/t.energy:value(t);
    const sort=(x,y)=>kind==='shield'?x.qi-y.qi||x.energy-y.energy:score(y)-score(x)||lowerCost(x,y);
    const ready=unlocked.filter(t=>!t.blockedBy&&value(t)>0).sort(sort);
    if(!ready.length){
      const candidate=[...unlocked].sort(sort)[0];
      return 'No '+kind+' technique is ready. '+candidate.name+': '+(candidate.blockedBy??'There is no effective recovery right now.');
    }
    const t=ready[0],effect=kind==='shield'?'raise a shield for the next missed training hit':(kind==='XP'?'gain ':'recover ')+value(t)+' '+kind;
    return '**'+t.name+'** — '+effect+' for '+t.qi+' Qi and '+t.energy+' energy. '+t.mastery+'.'+
      (efficient&&kind!=='shield'?' Best '+kind+' per energy among ready techniques; Qi cost is shown separately.':'');
  }
  const speaker=named?'Lin compares your practice slips. ':'';
  const cap=!profile.next?' '+atCap+' XP contributes to Power, not another realm.':'';
  const note=profile.next?.trial&&profile.next.prepared?' Your Qi and XP requirements are met; follow the trial requirement rather than spending Qi unnecessarily.':'';
  if(requested!=='general')return say(speaker+line(requested)+(requested==='shield'||efficient?'':' Comparing ready techniques by '+requested+' gained in one turn.')+cap+note+' No action taken.');
  return say(speaker+'There is no single strongest technique. This compares real training and support effects, not a damage ranking.'+
    '\n\n• XP: '+line('XP')+'\n• Qi recovery: '+line('Qi')+'\n• Healing: '+line('HP')+'\n• Defense: '+line('shield')+
    cap+note+' No action taken.');
}

// A technique name alone identifies a drill, not permission to substitute a different target.
function supportedTechniqueUse(text, skill) {
  const tail=techniqueTail(text);
  if (!tail || tail==='now' || techniques.some(t=>tail==='while thinking about '+t.name.toLowerCase())) return true;
  if (restoresQi(skill) && /^to (?:recover|restore|replenish|refill) (?:my )?qi$/.test(tail)) return true;
  if (skill.trainingTarget) return ['on '+skill.trainingTarget,'on the '+skill.trainingTarget,'on a '+skill.trainingTarget].includes(tail);
  if (skill.name==='Ember Thread') return /^on (?:the |a )?practice lantern$/.test(tail);
  if (skill.name==='Jade Lattice') return /^on (?:the |a )?practice frame$/.test(tail);
  if (skill.name==='Star Compression') return /^on (?:the |a )?practice stone$/.test(tail);
  if ((raisesShield(skill) && !isDrill(skill)) || heals(skill)) return /^on (?:myself|me)$/.test(tail);
  if (restoresQi(skill)) return /^to (?:recover|restore|replenish) (?:my )?qi$/.test(tail);
  return false;
}

function techniqueBlocker(world,state,t) {
  const a=state.stats;
  if (!t.unlocked) return '**'+t.name+'** unlocks at '+t.opensAt+'. No Qi or time spent.';
  const pending=readyTrialBlock(world,state);
  if(pending)return pending;
  // Recovery techniques remain available if the player can pay their cost.
  // Active forms, shields and XP drills require nonzero HP.
  if (a.hp<=0 && !heals(t) && !(restoresQi(t)&&!isDrill(t))) return recoveryFirst+' No Qi or time spent.';
  if (restoresQi(t) && a.qi===a.qiMax) return 'Your Qi is full already. No time spent.';
  if (heals(t) && a.hp===a.hpMax) return 'Your HP is full already. No Qi or time spent.';
  if (raisesShield(t) && state.trainingShield && !isDrill(t)) return 'Your shield is already up. No Qi or time spent.';
  if (isDrill(t) && state.location!==world.setting) return 'Practice this at the Testing Plaza. No Qi or time spent.';
  if (a.energy<t.energy || a.qi<t.qi) {
    const qiAdvice=state.progression.level>=maxLevel ? 'Use Still Breath to recover Qi.' : 'Cultivate first.';
    return 'You need '+t.qi+' Qi and '+t.energy+' energy. '+
      (a.energy<t.energy ? (a.qi<t.qi ? 'Rest first. '+qiAdvice : 'Rest first.') : qiAdvice);
  }
}

function techniqueDetails(profile,skill) {
  const t=profile.techniques.find(x=>x.name===skill.name);
  if (!t) return '**'+skill.name+'** — '+skill.description+' '+skill.name+' requires '+skill.elements.join(' and ')+
    '. It isn’t available on this path.';
  const cost=t.qi+' Qi, '+t.energy+' energy. Mastery: '+t.mastery+' ('+t.uses+'/6 successful uses recorded).';
  return '**'+t.name+'** — '+t.description+' '+
    (t.unlocked ? cost+' '+t.masteryHint+' '+(t.blockedBy ?? 'Ready now.') :
      'Unlocks at '+t.opensAt+'. '+cost);
}

// Estimate the exact paid technique uses to the next mastery milestone and
// to six successful uses. Simulate only that technique on a disposable copy;
// do not assume free recovery, a consumed shield, a successful breakthrough,
// or permission to perform the projected actions.
function masteryPlanAdvice(world,state,intent,profile){
  const named=/^ask (?:examiner )?lin (?:to )?/.exec(intent.text);
  const text=(named?intent.text.slice(named[0].length):intent.text).replace(/[.!? ]+$/,'');
  const match=text.match(/^(?:mastery plan for|plan (?:mastery for|my mastery of)|(?:show|review) (?:my |the )?mastery plan for|how (?:much (?:qi|energy)(?: and (?:qi|energy))? (?:do i need|will it take)|many (?:uses|times) (?:do i need|will it take)) to master) (.+)$/);
  if(!match)return;
  const skill=techniques.find(t=>t.name.toLowerCase()===match[1]);
  if(!skill)return say('Name one existing technique, such as “Mastery plan for Still Breath”. No action taken.');
  if(intent.deferred||intent.incompleteQuote)return say('Send the mastery question on its own. Nothing is queued. No action taken.');
  if(named&&!linPresent(world,state))return namedGuideAway(world,state);
  const t=profile.techniques.find(x=>x.name===skill.name);
  const heading='**'+skill.name+' — mastery plan**';
  if(!t||!t.unlocked)return techniqueTopic(say(heading+'\n'+techniqueDetails(profile,skill)+' Mastery requires successful uses after unlocking the technique. No action taken.'),state,skill.name);
  const uses=t.uses;
  if(uses>=6)return techniqueTopic(say(heading+'\nMastered (6/6 successful uses). Current cost: '+t.qi+' Qi and '+t.energy+' energy. No further mastery discount is available. No action taken.'),state,skill.name);
  const budget=target=>{
    let qi=0,energy=0;
    for(let i=uses;i<target;i++){
      const costs=masteryCost(skill,i);qi+=costs.qi;energy+=costs.energy;
    }
    return (target-uses)+' successful '+(target-uses===1?'use':'uses')+' · '+qi+' Qi spent · '+energy+' energy spent';
  };
  const target=uses<3?3:6;
  // Every predicted success passes the same action eligibility and payments
  // as real single-use practice. It is never persisted or included in receipts.
  const copy=structuredClone(state);
  let possible=0,reason='';
  while(uses+possible<6){
    const result=resolveCultivation(world,copy,{text:'use '+skill.name.toLowerCase(),type:'action'},[]);
    if(!result?.resolved){reason=result?.narration||'The technique cannot be used here.';break;}
    possible++;
  }
  const nextCost=masteryCost(skill,target);
  return techniqueTopic(say(heading+'\n'+t.mastery+' ('+uses+'/6 successful uses). Current cost: '+t.qi+' Qi and '+t.energy+' energy.\n\n'+
    'Next milestone — '+(target===3?'Practiced':'Mastered')+': '+budget(target)+'. After that: '+nextCost.qi+' Qi and '+nextCost.energy+' energy per use.'+
    (target===3?'\nFull mastery — Mastered: '+budget(6)+'. The energy discount after use 3 is included.':'')+
    '\n\nAt your current location and resources, '+possible+' of '+(6-uses)+' remaining uses can succeed consecutively without another action.'+
    (reason?' Stop reason: '+reason:' You can finish mastery with your current resources.')+
    '\n\nTotals cover successful technique uses only, not Rest, Qi recovery, shield consumption or other prerequisites. Recovery is based on missing HP or Qi. Each actual use takes one turn. Nothing is queued. No action taken.'),state,skill.name);
}

// A technique question can survive a few read-only status checks and reload.
// Never resurrect it after travel, another conversation, or an actual action.
const techniqueTopic=(result,state,name)=>({...result,dialogueContext:{
  chapter:'cultivation-technique',topic:name,place:state.location
}});
function recentTechnique(state,turns) {
  for(let i=(turns?.length??0)-1, n=0; i>=1&&n<5; i-=2,n++){
    const gm=turns[i],player=turns[i-1];
    if(gm?.who!=='gm'||player?.who!=='player')break;
    const context=gm.dialogueContext;
    if(context?.chapter==='cultivation-technique'&&context.place===state.location){
      const skill=techniques.find(t=>t.name===context.topic);
      if(skill)return [skill];
    }
    // Support saved transcripts from earlier releases and a single named
    // recommendation. Multiple distinct formatted technique names stay ambiguous.
    const compared=techniques.filter(t=>gm.text.includes('**'+t.name+'** — '));
    if(compared.length>1)return compared;
    const single=techniques.find(t=>gm.text.startsWith('**'+t.name+'** — ') ||
      gm.text.startsWith('**'+t.name+' — current check**\n') ||
      gm.text.startsWith('**'+t.name+'**\n\n') ||
      gm.text.startsWith('Lin compares your practice slips. **'+t.name+'** — '));
    if(single)return [single];
    const q=player.text.normalize('NFKC').toLowerCase().replace(/[‘’]/g,"'").trim();
    if(!resourceField(q)&&!/^(?:(?:show|list|check|display) (?:me )?(?:my |the )?)?(?:stats|inventory|quests|quest log|character sheet)[.!? ]*$/.test(q))break;
  }
  return [];
}
function techniqueFollowup(world,state,intent,profile,turns) {
  const named=/^ask (?:examiner )?lin /;
  const query=intent.text.replace(named,'').replace(/[.!? ]+$/,'');
  const unlock=/^(?:how (?:do|can) i unlock it|when (?:do|can) i (?:learn|unlock|use) it|what (?:level|realm) (?:do i need|does it unlock at))$/.test(query);
  const cost=/^(?:how much(?:(?: qi| energy)(?: and (?:qi|energy))?)? (?:does it cost|it costs)|what (?:does it cost|is its cost)|how much (?:qi|energy) (?:do i need for it|is needed for it))$/.test(query);
  const eligibility=/^(?:why (?:can(?:not|'t)|could(?: not|n't)) i use it|can i (?:use|practice) it(?: now)?|is it ready(?: now)?)$/.test(query);
  const mastery=/^(?:how (?:do|can) i master it|what is its mastery|how many (?:more )?(?:uses|times) (?:do i need|until mastery))$/.test(query);
  if (!unlock && !cost && !eligibility && !mastery) return;
  if(intent.incompleteQuote||intent.deferred)return say('Ask one technique question at a time. No action taken.');
  const matches=recentTechnique(state,turns);
  if(!matches.length)return;
  if(named.test(intent.text)&&!linPresent(world,state))return namedGuideAway(world,state);
  if(matches.length>1)return say('Which technique do you mean: '+matches.map(t=>t.name).join(', ')+'? Ask about one by name. No action taken.');
  const skill=matches[0], t=profile.techniques.find(x=>x.name===skill.name);
  if(!t)return techniqueTopic(say(techniqueDetails(profile,skill)+' No action taken.'),state,skill.name);
  const readiness=t.unlocked ? 'It is already unlocked. '+(t.blockedBy ?? 'Ready now.') : 'It unlocks at '+t.opensAt+'.';
  const progress='Mastery: '+t.mastery+' ('+t.uses+'/6 successful uses recorded). '+(t.masteryHint ?? 'Unlock the technique before practicing it.');
  return techniqueTopic(say('**'+t.name+'** — '+(cost ? 'Current cost: '+t.qi+' Qi, '+t.energy+' energy. '+readiness :
    unlock || eligibility ? readiness+' Current cost: '+t.qi+' Qi, '+t.energy+' energy.' : progress)+
    (mastery ? '' : ' '+progress)+' No action taken.'),state,t.name);
}

const shieldQuestion=/^(?:is my (?:training )?shield (?:still )?(?:up|active|ready)|do i (?:still )?have (?:a |an )?(?:active |training )?shield|how many (?:hits|strikes|misses) (?:can|will|does) my shield (?:block|absorb|stop|catch)|how many (?:training )?shields do i have|what(?:'s| is) my (?:training )?shield(?: status| source)?|(?:show|check)(?: me)? my (?:training )?shield(?: status)?|how (?:does my|do) (?:training )?shields? work|do (?:training )?shields stack)$/;
function shieldAdvice(world,state,intent,profile){
  const named=/^ask (?:examiner )?lin /;
  const query=intent.text.replace(named,'').replace(/[.!? ]+$/,'');
  if(!shieldQuestion.test(query))return;
  if(named.test(intent.text)&&!linPresent(world,state))return namedGuideAway(world,state);
  const ready=profile.shieldInfo;
  const line=ready.ready?'Your training shield is active: '+(ready.source?'raised by '+ready.source+'. ':'the original technique was not recorded in this save. ')+
    'It can catch 1 missed strike in ordinary or Qi-guided sparring. Successful hits do not consume it.': 'No training shield is active. It can catch 0 missed strikes right now.';
  const available=profile.techniques.filter(t=>t.unlocked&&raisesShield(t));
  const choices=ready.ready?'':available.length?' Shield techniques: '+available.map(t=>t.name+(t.blockedBy?' ('+t.blockedBy+')':' — '+t.qi+' Qi, '+t.energy+' energy')).join('; ')+'.':'';
  return say((named.test(intent.text)?'Lin checks your stance. ':'')+line+' Shields do not stack or protect against unrelated story events.'+choices+' No action taken.');
}

export function resolveCultivation(world,state,intent,turns) {
  const profile=cultivationProfile(world,state);
  if (!profile) return;
  const {text,type}=intent,a=state.stats;
  const masteryPlan=masteryPlanAdvice(world,state,intent,profile);
  if(masteryPlan)return masteryPlan;
  const postponement=resolveTrialPostpone(world,state,intent);
  if(postponement)return postponement;
  const recommendation=techniqueRecommendation(world,state,intent,profile);
  if(recommendation)return recommendation;
  const focus=resolveTrainingFocus(world,state,intent);
  if(focus)return focus;
  const qiSparring=resolveQiSparring(world,state,intent);
  if(qiSparring)return qiSparring;
  const ordinary=resolveOrdinarySparring(world,state,intent);
  if(ordinary)return ordinary;
  const shield=shieldAdvice(world,state,intent,profile);
  if(shield)return shield;
  const followup=techniqueFollowup(world,state,intent,profile,turns);
  if(followup)return followup;
  if (asksFootwork.test(text) && (type==='question' || text.includes('?'))) {
    return say(footworkLesson+' '+(profile.effigy.footworkBlockedBy ?? 'You can practice now.')+' No action taken.');
  }
  if (doFootwork.test(text) && !['question','advice','help','plan'].includes(type)) {
    if (intent.deferred) return say('Send “Practice footwork” by itself. No action taken.');
    if (profile.effigy.footworkBlockedBy) return say(profile.effigy.footworkBlockedBy+' No action taken.');
    a.energy-=footworkEnergy;
    a.xp++;
    return {narration:'You follow the scuffed marks around the wooden effigy without striking it. On the last pass, you stop exactly where you started. **+1 XP** for '+footworkEnergy+' energy. Your Qi and HP are unchanged.',resolved:true};
  }

  const guide=basicTrainingAdvice(world,state,intent,profile) || rootComparisonAdvice(world,state,intent) || rootIdentityAdvice(world,state,intent) || rootPracticeAdvice(world,state,intent,profile) || rootGuide(world,state,intent) || realmRoadmap(world,state,intent,profile) || powerAdvice(world,state,intent,profile) || breakthroughAdvice(world,state,intent,profile) || xpAdvice(world,state,intent,profile) || qiAdvice(world,state,intent,profile) || trainingAdvice(world,state,intent,profile);
  if (guide) return guide;
  if (intent.action==='train-stage') {
    if (intent.deferred) return say('Send “Train to the next stage” on its own. No energy or time spent.');
    return trainSession(world,state);
  }
  if (/^(?:(?:how does|how do) (?:technique )?mastery work|what is (?:technique )?mastery|how do i improve (?:my )?technique mastery)[.!? ]*$/.test(text))
    return say('A technique reaches Practiced after 3 successful uses (1 less energy) and Mastered after 6 (up to 2 less Qi). Technique costs never drop below 1 energy or 0 Qi. Only successful uses count. Ask about a named technique to see its progress. No action taken.');
  const info=/\b(?:my (?:power|power level|abilities|skills|techniques)|what (?:can|techniques can) i (?:use|learn)|next (?:realm|stage|breakthrough)|how (?:do|can) i advance|cultivation (?:path|progress|status)|show(?: me)? (?:my )?(?:techniques|abilities))\b/.test(text);
  const asksNamedTrial = type==='question' || text.includes('?') || /^(?:ask|tell me|explain|describe|recall|remember)\b/.test(text);
  const asksLin = /^ask (?:examiner )?lin\b/.test(text);
  const namedTrialQuestion = /\b(?:prism|chamber|silent bell) trial\b/.test(text);
  if (asksNamedTrial && asksLin && namedTrialQuestion && !linPresent(world,state)) return namedGuideAway(world,state);
  const trialReadiness = () => profile.next.hint+' The trial costs '+trialEnergy+' energy. No action taken.';
  const namedTrial = trials[profile.level];
  // Parse the explicitly named trial once. A paraphrase must not fall through to the current trial.
  const requestedTrial = /^(?:(?:try|attempt) to )?(?:take|do|try|attempt|start|begin) (?:the )?(prism|chamber|silent bell) trial[.! ]*$/.exec(text)?.[1];
  const applyTrial=Boolean(requestedTrial) || /^(?:try (?:to )?)?(?:break ?through|attempt (?:a |the )?breakthrough|advance to the next realm)[.! ]*$/.test(text);
  const requestedAt = requestedTrial && {prism:3,chamber:6,'silent bell':9}[requestedTrial];
  if (requestedAt && requestedAt!==profile.level) {
    const name=trials[requestedAt].name;
    return say((profile.level>requestedAt ? 'You already passed the '+name+'.' :
      'The '+name+' opens at '+realmAt(requestedAt)+'.')+' No energy or time spent.');
  }
  if (/\bsilent bell trial\b/.test(text) && asksNamedTrial) {
    if (profile.level>9) return say('You already passed the Silent Bell Trial. It opened Spirit Core. No action taken.');
    const detail='The Silent Bell Trial is a separate circuit at the Testing Plaza. Keep your Qi steady without using the bell to set your rhythm. It costs '+trialEnergy+' energy.';
    const next=profile.level===9 ? profile.next.hint :
      'It opens at '+realmAt(9)+'. '+trials[9].requirement;
    return say(detail+' '+next+' No action taken.');
  }
  const prismRoute = /^(?:take|do|try|attempt) (?:the )?prism trial (?:with (?:examiner )?lin|under lin(?:'s supervision)?)[.! ]*$/.test(text) ? 'guided' :
    /^(?:take|do|try|attempt) (?:the )?prism trial (?:independently|alone|on my own|in public)[.! ]*$/.test(text) ? 'independent' : null;
  const chamberMethod=/^(?:(?:try to|i) )?(?:(?:steady|stabilize|stabilise) (?:the )?(?:practice )?(?:seal|tile)|(?:hold|mend) (?:the )?crack)[.! ]*$/.test(text) ? 'steady' :
    /^(?:(?:try to|i) )?(?:redirect|guide|divert|channel) (?:the )?(?:qi )?surge(?: into (?:the )?(?:spare )?groove)?[.! ]*$/.test(text) ? 'redirect' : null;
  // A realm breakthrough or a trial choice must be a standalone action.
  if (intent.deferred && (applyTrial || prismRoute || chamberMethod))
    return say('Send the trial choice by itself when you’re ready. No Qi or time spent.');
  if (state.chamberTrialOffered && profile.level===6 && (type==='question' || text.includes('?')) &&
      /\b(?:seal|surge|groove)\b/.test(text)) return say(profile.next.ready ? chamberOffer : trialReadiness());
  if (/\bchamber trial\b/.test(text) && asksNamedTrial) {
    if (state.chamberTrialMethod==='steady') return say('Lin remembers you kept the tool marks clear while steadying the seal. He kept the tracing as a record.');
    if (state.chamberTrialMethod==='redirect') return say('Lin remembers you redirected the surge into the spare groove. He kept the scorched tile as a record.');
    if (profile.level>6) return say('You already cleared the Chamber Trial. This save has no recorded method.');
    if (profile.level<6) return say('The Chamber Trial opens at Qi Condensation, Stage 3, after you resolve the mystery beneath the plaza.');
    return say(profile.next.ready && state.chamberTrialOffered ? chamberOffer : trialReadiness());
  }
  if (chamberMethod && !['question','advice','help'].includes(type)) {
    if (profile.level<6) return say('Reach Qi Condensation, Stage 3 before taking the Chamber Trial.');
    if (profile.level>6) return say('You already cleared the Chamber Trial. No Qi or time spent.');
    if (!profile.next.ready) return say(profile.next.hint+' No time or Qi spent.');
    if (!state.chamberTrialOffered) return say('Choose “Break through” to have Lin set up the Chamber Trial first.');
    delete state.chamberTrialOffered;
    state.chamberTrialMethod=chamberMethod;
    a.energy-=trialEnergy;
    return {narration:'**Chamber Trial**\n\n'+chamberResult[chamberMethod]+' '+advanceStage(state),resolved:true};
  }
  const aboutPrism = /\bprism trial\b/.test(text) && asksNamedTrial;
  if (aboutPrism) {
    if (state.prismTrialPath==='guided') return say('Lin says, “Your result is in my private register. A student can ask for help here. A student can also be asked to show up.”');
    if (state.prismTrialPath==='independent') return say('Your name and the result are in the public register. Lin witnessed the trial, but no examiner can claim you as their student.');
    if (profile.level>3) return say('You already cleared the Prism Trial. Your advancement still stands.');
    if (profile.level<3) return say('The Prism Trial is the first realm breakthrough. Reach Body Tempering, Stage 3 and finish the prism test to prepare.');
    return say(profile.next.ready && state.prismOffer ? prismOffer : trialReadiness());
  }
  if (prismRoute && profile.level!==3)
    return say(profile.level>3 ? 'You already cleared the Prism Trial. No Qi or time spent.' : 'Reach Body Tempering, Stage 3 before taking the Prism Trial.');
  if ((applyTrial || prismRoute) && !['question','advice','help'].includes(type)) {
    if (!profile.next) return say(atCap+' No energy or time spent.');
    if (!namedTrial) return say(a.hp<=0 ? recoveryFirst+' No Qi or time spent.' :
      'Keep cultivating until you have '+profile.next.qiNeeded+' Qi and '+profile.next.xpNeeded+' total XP. This stage does not need a separate trial.');
    if (!profile.next.ready) return say(profile.next.hint+' No time or Qi spent.');
    if (profile.level===3) {
      if (!prismRoute) {
        state.prismOffer = true;
        return say('**Prism Trial**\n\n'+prismOffer);
      }
      delete state.prismOffer;
      state.prismTrialPath=prismRoute;
      a.energy-=trialEnergy;
      const scene=prismRoute==='guided'
        ? 'Lin shuts the shutters before he takes his place. When your hands start to shake, he doesn’t reach for the prism. “Your breath. Not mine.” You steady the current yourself. He records the result in his own book. “My student,” he says, as if he’s trying out how it sounds.'
        : 'You rest both hands on the prism where the line can see. Someone starts to laugh when the light falls. Then the current steadies, and the plaza goes quiet. Lin turns the public register toward you. You sign your own name in the space reserved for the examiner’s student.';
      return {narration:'**Prism Trial**\n\n'+scene+' '+advanceStage(state),resolved:true};
    }
    if (profile.level===6) {
      state.chamberTrialOffered=true;
      return say('**Chamber Trial**\n\n'+chamberOffer);
    }
    a.energy-=trialEnergy;
    return {narration:'**'+namedTrial.name+'**\n\n'+namedTrial.scene+' '+advanceStage(state),resolved:true};
  }
  const commanded=techniqueCommand(text);
  const mentioned=techniques.map(t=>[t,text.indexOf(t.name.toLowerCase())]).filter(([,at])=>at>=0)
    .sort((a,b)=>a[1]-b[1]).map(([t])=>t);
  const skill=commanded ? techniques.find(t=>t.name.toLowerCase()===commanded) : mentioned[0];
  const comparison = !commanded && mentioned.length>1 &&
    /^(?:compare|ask .*\b(?:compare|difference)|explain the difference)\b/.test(text);
  const techniqueInquiry = /^(?:ask (?:examiner )?lin (?:about|how|what|when|why|whether|if)\b|tell me about\b)/.test(text);
  const rejectedTechniqueQuestion = /^(?:(?:ask (?:examiner )?lin )?why (?:didn'?t|did not|won'?t|will not|doesn'?t|does not|can't|cannot|couldn't|could not)|what stopped)\b/.test(text);
  if (!commanded && mentioned.length===1 && rejectedTechniqueQuestion) {
    if (/^ask (?:examiner )?lin\b/.test(text) && !linPresent(world,state)) return namedGuideAway(world,state);
    const t=profile.techniques.find(x=>x.name===skill.name);
    const reason=!t ? 'Your current root lacks the required affinity: '+skill.elements.join(' and ')+'.' :
      !t.unlocked ? 'It unlocks at '+t.opensAt+'.' : t.blockedBy ?? 'It is ready now.';
    return say('**'+skill.name+' — current check**\n'+reason+
      (t?.unlocked ? ' Mastery: '+t.mastery+' ('+t.uses+'/6 successful uses recorded). '+t.masteryHint : '')+
      '\n\nOnly completed uses count toward mastery'+(isDrill(skill)?' and award '+drillXp(skill)+' XP':'')+
      '. I can check your current eligibility, but not which condition blocked a previous attempt.'+
      (!profile.next && isDrill(skill) ? ' You are at the highest playable stage; earned XP still contributes to Power, not another realm.' : '')+
      ' No action taken.');
  }
  if (mentioned.length && (type==='question' || text.includes('?') || /^explain\b/.test(text) || comparison || techniqueInquiry)) {
    const named = /^ask (?:examiner )?lin\b/.test(text);
    if (named && !linPresent(world,state)) return namedGuideAway(world,state);
    const heading = mentioned.length===1 ? '' : named ? 'Lin sets the technique slips side by side.\n\n' : '**Technique comparison**\n\n';
    return say(heading+mentioned.map(t=>techniqueDetails(profile,t)).join('\n\n')+'\n\nNo action taken.');
  }
  if (info) {
    if(asksLin && !linPresent(world,state))return namedGuideAway(world,state);
    const list=profile.techniques.map(t=>'• '+t.name+' — '+(t.unlocked ? t.qi+' Qi, '+t.energy+' energy. ' : 'Unlocks at '+t.opensAt+'. ')+t.description+' Mastery: '+t.mastery+'.').join('\n');
    return say('**'+state.progression.realm+' · Level '+profile.level+' · Power '+profile.power+'**\n'+
      (profile.next ? 'Next: '+profile.next.realm+'. '+profile.next.hint :
        atCap)+'\n\n**Techniques**\n'+list);
  }
  if (!skill || !commanded ||
      /\b(?:if|would|could|maybe|don'?t|do not|never|instead of)\b/.test(text)) return;
  const match=profile.techniques.find(t=>t.name===skill.name);
  if (!match) return techniqueTopic(say('You can’t use **'+skill.name+'** with your current root (requires '+skill.elements.join(' and ')+'). No time, XP or mastery gained. Ask “What techniques can I use?” for your list.'),state,skill.name);
  if (!match.unlocked) return techniqueTopic(say('**'+skill.name+'** unlocks at '+match.opensAt+'. No Qi or time spent.'),state,skill.name);
  if (/\b(?:lin|wen|mei|sui|jae|crowd|someone|a person)\b/.test(text)) {
    return say('These techniques are for training, not for use on people. No Qi or time spent.');
  }
  if (intent.deferred || intent.incompleteQuote || !supportedTechniqueUse(text,match))
    return say('No Qi or time spent. This technique costs '+match.qi+' Qi and '+match.energy+
      ' energy. Send “Use '+match.name+'” on its own to '+(isDrill(match)?'practice at the Testing Plaza.':'use it normally.'));
  const blocker=match.blockedBy;
  if (blocker) return techniqueTopic(say(blocker),state,skill.name);
  const restoring=restoresQi(match), shielding=raisesShield(match), healing=heals(match), drill=isDrill(match);
  const shieldWasReady=Boolean(state.trainingShield), focusWasReady=state.trainingFocus===true;
  a.energy-=match.energy;
  a.qi-=match.qi;
  const qiRecovered=restoring ? Math.min(a.qiMax-a.qi,qiRestoreAmount(match.name)) : 0;
  const hpRecovered=Math.min(a.hpMax-a.hp,healingAmount(match));
  if (restoring) a.qi+=qiRecovered;
  if (shielding&&!shieldWasReady){state.trainingShield=true;state.trainingShieldSource=match.name;}
  if(match.trainingFocus)prepareTrainingFocus(state,match.name);
  if (hpRecovered) a.hp+=hpRecovered;
  state.techniqueMastery ??= {};
  state.techniqueMastery[match.name]=Math.min(6,match.uses+1);
  if (drill) a.xp+=drillXp(match);
  const scene=match.trainingScene ? match.trainingScene+' You gain '+drillXp(match)+' XP'+
    (shielding?(shieldWasReady?' and keep your existing shield ready (shields do not stack)':' and raise a shield'):'')+(match.trainingFocus?(focusWasReady?' and keep your prepared focus ready (focus does not stack)':' and prepare one sparring focus'):'')+(restoring?' and recover '+qiRecovered+' Qi':'')+(match.trainingHeal?' and recover '+hpRecovered+' HP':'')+'.'+
    (match.trainingHeal?' HP: '+a.hp+'/'+a.hpMax+'.':'') : healing?'Wood Qi gathers like a bud opening. You recover '+hpRecovered+' HP. HP: '+a.hp+'/'+a.hpMax+'.':restoring?'You slow your breathing until the Qi settles. You recover '+qiRecovered+' Qi.':shielding&&!drill?
    'A thin film of water hangs in front of you, ready to catch the next training hit.':
    match.name==='Jade Lattice'?'You guide green strands around the practice frame. They bend without breaking, then unwind into your hands. You gain 3 XP and recover '+hpRecovered+' HP. HP: '+a.hp+'/'+a.hpMax+'.':
    match.name==='Star Compression'?'The practice stone dims as you hold a tiny point of dense Qi above it. You release it slowly until the stone brightens again. You gain 3 XP.':
    match.name==='Steam Spiral'?'Fire curls around a turn of water. You hold the two currents in balance until the steam clears. You gain 3 XP'+(shieldWasReady?' and keep your existing shield ready (shields do not stack).':' and raise a shield.'):
    'You guide a thread of flame into a practice lantern without scorching the wick. You gain 2 XP.';
  const uses=state.techniqueMastery[match.name], status=uses>=6?'Mastered':uses>=3?'Practiced':'Learning';
  return {narration:'**'+match.name+'**\n\n'+scene+'\n\nQi: '+a.qi+'/'+a.qiMax+' · Energy: '+a.energy+'/'+a.energyMax+
    ' · Mastery: '+status+' ('+uses+'/6).'+(match.uses<6 ? '' : ' Mastery already complete.')+
    (!profile.next && drill ? ' XP still contributes to Power; your realm stays at the highest playable stage.' : ''),resolved:true};
}
