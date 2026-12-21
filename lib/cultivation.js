import {rootProfile} from './spirit-roots.js';

const stages = ['Body Tempering','Qi Condensation','Foundation Establishment','Spirit Core'];
const maxLevel=stages.length*3;
const atCap='Spirit Core, Stage 3 is the highest playable stage. You can still use techniques and continue the story.';
const realmAt = level => stages[Math.min(stages.length-1,Math.floor((level-1)/3))] + ' — Stage ' + ((level-1)%3+1);
const trials = {
  3: {name:'Prism Trial',requirement:'Finish the prism test first.',done:s=>s.clues.length>=2,
    scene:'Lin watches the light in the prism. You hold the flow until he lowers his hand. The current stays steady even after the jade goes dark.'},
  6: {name:'Chamber Trial',requirement:'Resolve the mystery beneath the plaza first.',done:s=>s.quests.some(q=>q.title==='The chamber beneath the plaza'&&q.status==='completed')},
  9: {name:'Silent Bell Trial',requirement:'Finish The Bell Beneath the Rain first.',done:s=>Boolean(s.chapterTwo?.ending),
    scene:'The bell stays silent while you gather your Qi. You hold the circuit even when the courtyard erupts into noise. When you open your eyes, the current has settled into a single point.'},
};
export function trainingTerms(world,state) {
  const kind=rootProfile(world,state)?.kind;
  if (state.rootPath==='fire') return {gain:10,cost:4};
  if (state.rootPath==='dual') return {gain:7,cost:4};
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
  {name:'Hollow Draw',elements:['Void'],level:2,qi:0,energy:6,description:'Recover up to 18 Qi. Does not award XP.'},
  {name:'Steam Spiral',elements:['Fire','Water'],level:4,qi:22,energy:6,description:'Train Fire and Water together at the Testing Plaza. Gain 3 XP and raise a shield.'},
];
const techniqueStart = new RegExp('^(?:(?:try to )?(?:use|cast|activate|practice|practise|perform|channel)|try) (?:the )?(' +
  techniques.map(t=>t.name.toLowerCase()).join('|') + ')\\b');
export const techniqueCommand = text => techniqueStart.exec(text)?.[1];
export function techniqueTail(text) {
  const start=techniqueStart.exec(text);
  return start ? text.slice(start[0].length).trim().replace(/[.! ]+$/,'') : null;
}

const trialEnergy = 4;
export const effigyEnergy = 4;
export const footworkEnergy = 2;
const asksFootwork = /^(?:what (?:is|does) (?:the )?footwork(?: drill)?(?: do)?|how does (?:the )?footwork(?: drill)? work|(?:(?:can|could|should) i )?practi[cs]e footwork(?: (?:with|at) (?:the )?training effigy)?)[.!? ]*$/;
const doFootwork = /^(?:try to )?practi[cs]e footwork(?: (?:with|at) (?:the )?training effigy)?[.! ]*$/;
const footworkLesson = 'Footwork at the Testing Plaza costs '+footworkEnergy+' energy for 1 XP. No Qi gained, no injury risk, and no shield used.';
function footworkBlocker(world,state,next) {
  if (state.location!==world.setting) return 'Return to the Testing Plaza to practice footwork.';
  if (!next) return atCap;
  if (state.stats.xp>=next.xpNeeded) return 'You already have enough XP for the next stage. '+next.hint;
  if (state.stats.hp===0 || state.stats.energy<footworkEnergy) return 'Recover before practicing footwork. You need '+footworkEnergy+' energy.';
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
  if (!trial) return {...next,hint:prepared ? 'Cultivate to advance.' : 'Gain '+missing.join(' and ')+'.'};
  const requirements=[
    ...(!trial.done(state) ? [trial.requirement] : []),
    ...(state.location!==world.setting ? ['Go to the Testing Plaza for the '+trial.name+'.'] : []),
    ...(!prepared ? ['Gain '+missing.join(' and ')+'.'] : []),
    ...(a.energy<trialEnergy ? ['Rest to reach '+trialEnergy+' energy for the trial.'] : []),
  ];
  const ready=!requirements.length;
  const action=ready ? 'Break through' : prepared && trial.done(state) ?
    (state.location!==world.setting ? 'Go to '+world.setting : 'Rest') : null;
  return {...next,ready,action,hint:ready ? (state.prismOffer && level===3 ?
    'Choose whether to take the Prism Trial with Lin or independently.' :
    state.chamberTrialOffered && level===6 ? 'Choose how to handle the surge in the practice seal.' :
    'You’re ready for the '+trial.name+'. Choose “Break through”.') : requirements.join(' ')};
}

const batchLimit=20;
function batchBlock(world,state) {
  if (state.conversation?.offer || ((state.prismOffer && state.progression.level===3 || state.chamberTrialOffered && state.progression.level===6) && advancement(world,state)?.ready))
    return 'Answer the outstanding offer before training.';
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
  return {level,power:level*10+Math.floor(a.xp/3),next,training:{...trainingTerms(world,state),canBatch:canBatchTrain(world,state)},
    effigy:{here:state.location===world.setting,energy:effigyEnergy,ready:a.hp>0 && a.energy>=effigyEnergy,footworkEnergy,footworkBlockedBy},
    techniques:allowed.map(t=>{
      const uses=state.techniqueMastery?.[t.name] ?? 0;
      const skill={...t,uses,mastery:uses>=6?'Mastered':uses>=3?'Practiced':uses?'Learning':'New',
        ...masteryCost(t,uses), masteryHint:t.level<=level ? masteryHint(t,uses) : null,
        unlocked:t.level<=level,opensAt:realmAt(t.level)};
      return {...skill,blockedBy:skill.unlocked ? techniqueBlocker(world,state,skill) ?? null : null};
    }),shield:Boolean(state.trainingShield)};

}

export const prismChoices = ['Take the Prism Trial with Lin','Take the Prism Trial independently'];
const prismOffer = 'Lin sets the prism on the rail. “I can stand beside you and keep your result out of the public roll. That makes you my student. When I call you to stand beside me, I’ll expect you to come.” He opens the public register. “Or you can do it without me. Everyone gets to see your result, but nobody gets to claim you.” Both routes lead to Qi Condensation.';

export const chamberChoices=['Steady the practice seal','Redirect the surge'];
const chamberOffer='Lin puts a cracked practice tile on the rail. “I copied the damage you found below the plaza. When the current rises, steady the crack a little at a time, or guide the surge into the spare groove. Show me you can control it without hiding what happened.”';
const chamberResult={
  steady:'You feed the crack one breath at a time. The tile holds, and the tool marks remain clear. Lin lays a strip of tracing paper over them. “Good. The next person can still see what went wrong.”',
  redirect:'You guide the surge into the spare groove. The rail rattles, but the crack stays cold. Lin traces the scorch mark with the end of his brush. “Good. Now we know where the force went.”',
};
const say = narration => ({narration,resolved:false});
const asksRootRole = /^(?:what does (?:my |(?:a |the )?spirit )?(?:spirit )?root (?:do|affect|change)|how does (?:my |a )?(?:spirit )?root (?:work|affect (?:my )?(?:training|cultivation)|change (?:my )?training)|what (?:can|does) (?:my (?:spirit )?root|my affinity) (?:let me do|do|give me)|what (?:are the )?benefits of my (?:spirit )?root|what does (?:my |the )?(?:root )?grade mean)[.!? ]*$/;
const comparesGrade = /^(?:what(?:'s| is) the difference between (?:my |a )?(?:root )?grade and (?:my |a )?(?:cultivation )?realm|is (?:my |a )?(?:(?:high|normal|ancient)[ -]grade (?:spirit )?root|(?:root )?grade) (?:the same as|different from) (?:my |a )?(?:cultivation )?realm)[.!? ]*$/;
const descriptions = {
  Fire:'Fire gives you **Ember Thread**, a precise flame drill that earns XP.',
  Wood:'Wood gives you **Vital Bloom**, which can mend injuries but does nothing at full health.',
  'Fire and Water':'Fire gives you **Ember Thread** and Water gives you **Stillwater Veil**. Together they unlock **Steam Spiral** at Qi Condensation.',
  Void:'Void lets you learn **Hollow Draw** at Body Tempering, Stage 2. It restores Qi but earns no XP.',
};
function rootGuide(world,state,{text,type}) {
  if (type!=='question' && type!=='dialogue') return;
  const actor=text.match(/^ask (?:examiner )?lin (.+)$/);
  const query=actor ? actor[1] : text;
  if (!(asksRootRole.test(query) || comparesGrade.test(query))) return;
  if (actor && state.location!==world.setting) return say('Lin is at the Testing Plaza. Find him there to ask him directly.');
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

function breakthroughAdvice(world,state,{text},profile) {
  const named = text.match(/^ask (?:examiner )?lin (.+)$/);
  const question = (named?.[1] ?? text).replace(/^(?:if|whether) i can /,'can i ');
  if (!/^(?:(?:(?:can|could|should) i|am i ready to) break ?through(?: now)?[.!? ]*|break ?through\?)$/.test(question)) return;
  if (named && state.location!==world.setting) return say('Lin is at the Testing Plaza. Go there to ask him directly.');
  const {next,training}=profile;
  if (!next) return say(atCap);
  if (next.trial) return say(next.hint+' The trial costs '+trialEnergy+' energy. No action taken.');
  const energy = state.stats.energy < training.cost ? ' Rest to reach '+training.cost+' energy before you cultivate.' : '';
  return say('This stage doesn’t have a separate trial. '+next.hint+energy+' No action taken.');
}

const oneDrillQuestion = /^(?:(?:do i have enough energy (?:to (?:train|cultivate)|for (?:training|one (?:drill|cultivation turn)))|can i (?:train|cultivate))(?: (?:now|without resting|before i rest))?)[.!? ]*$/;
const stageBudgetQuestion = /^(?:do i have enough energy to (?:advance|reach (?:my |the )?next stage)|can i reach (?:my |the )?next stage)(?: (?:before i rest|now|without resting))?[.!? ]*$/;
const trainingQuestions = [
  /^how many (?:times|turns|drills)(?: do i (?:need to|have to)| until i)? (?:cultivate|train|advance|break through)[.!? ]*$/,
  /^how (?:much|long) (?:more )?(?:do i need to )?(?:train|cultivate|training|cultivation)(?: (?:do i need|is left))?[.!? ]*$/,
  /^how many (?:training |cultivation )?(?:turns|drills) (?:until|to reach) (?:my |the )?next (?:stage|realm)[.!? ]*$/,
  /^how much energy (?:do i need to reach|will it take to reach|until|to reach) (?:my |the )?next realm[.!? ]*$/,
  /^(?:do i have enough energy (?:to|for) (?:break through)|can i reach (?:my |the )?next realm)(?: (?:before i rest|now|without resting))?[.!? ]*$/,
];
function realmTrainingAdvice(state,profile,world) {
  const {level,training:{gain,cost}}=profile;
  const last=Math.ceil(level/3)*3;
  const trial=trials[last];
  if (!trial) return say('Spirit Core is the highest realm. You can still advance to Stage 3. Ask how many turns you need for the next stage.');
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
    ' No action taken.');
}

const xpQuestion = /^(?:how (?:much|many) xp (?:do i need|am i missing)(?: (?:for|to reach) (?:my |the )?next stage)?|how (?:can|do) i (?:gain|get|earn) (?:cultivation )?xp|what (?:counts toward|gives) (?:my )?(?:cultivation )?xp)[.!? ]*$/;
function xpAdvice(world,state,intent,profile) {
  if (!['question','dialogue','stats'].includes(intent.type)) return;
  const named=intent.text.match(/^ask (?:examiner )?lin (.+)$/);
  if (!xpQuestion.test(named?.[1] ?? intent.text)) return;
  if (named && state.location!==world.setting) return say('Lin is at the Testing Plaza. Go there to ask him directly. No action taken.');
  const a=state.stats, next=profile.next;
  const xpLeft=next ? Math.max(0,next.xpNeeded-a.xp) : 0;
  const progress=next ? '**'+next.realm+'**\nXP: '+a.xp+'/'+next.xpNeeded+
    (xpLeft ? ' ('+xpLeft+' more needed)' : ' (requirement met)')+
    ' · Qi: '+a.qi+'/'+next.qiNeeded+'.'+(next.trial ? ' '+next.hint : '') : atCap;
  const practice=[
    ...(next ? ['Cultivate: 1 XP and up to '+profile.training.gain+' Qi for '+profile.training.cost+' energy.'] : []),
    ...(next ? ['Practice footwork: 1 XP for '+footworkEnergy+' energy, no Qi or injury risk.'] : []),
    'A clean sparring hit: 2 XP. Spar at the Testing Plaza.',
    ...profile.techniques.filter(t=>t.unlocked && isDrill(t)).map(t=>t.name+': '+(t.name==='Steam Spiral'?3:2)+' XP at the Testing Plaza.'),
  ];
  return say(progress+'\n\n'+practice.map(line=>'• '+line).join('\n')+
    '\n\nStill Breath restores Qi but gives no XP. XP carries over when you advance; Qi resets. No action taken.');
}

const qiRecoveryQuestion = /^(?:how (?:can|do) i (?:recover|restore|refill|regain|replenish|build up|fill up) (?:my )?qi|how (?:much|many) qi (?:am i missing|do i need)(?: (?:for|to reach) (?:my |the )?next stage)?)[.!? ]*$/;
const qiCarryQuestion = /^(?:will i keep (?:my )?qi (?:after|when) i (?:advance|break ?through)|does (?:my )?qi (?:reset|carry over) (?:after|when) i (?:advance|break ?through)|what happens to (?:my )?qi when i advance)[.!? ]*$/;
const qiRestoreAmount = name => name==='Still Breath' ? 10 : 18;

function qiAdvice(world,state,intent,profile) {
  if (!['question','dialogue','stats'].includes(intent.type)) return;
  const named=intent.text.match(/^ask (?:examiner )?lin (.+)$/);
  const query=named?.[1] ?? intent.text;
  const carry=qiCarryQuestion.test(query);
  if (!carry && !qiRecoveryQuestion.test(query)) return;
  if (named && state.location!==world.setting) return say('Lin is at the Testing Plaza. Go there to ask him directly. No action taken.');
  if (carry) return say((profile.next ?
    'Qi resets to 0 when you advance a stage or finish a realm trial. XP carries over.' : atCap)+' No action taken.');
  const a=state.stats, missing=a.qiMax-a.qi;
  const status='Qi: '+a.qi+'/'+a.qiMax+
    (profile.next ? ' for '+profile.next.realm : '')+'.';
  if (!missing) return say(status+' Your Qi is already full.'+
    (profile.next?.trial ? ' '+profile.next.hint : '')+' No action taken.');
  const options=[
    ...(profile.next ? ['Cultivate: recover '+Math.min(missing,profile.training.gain)+' Qi for '+profile.training.cost+' energy and gain 1 XP.'+
      (a.energy<profile.training.cost ? ' Rest first.' : '')] : []),
    ...profile.techniques.filter(t=>t.unlocked && restoresQi(t)).map(t=>
      t.name+': recover '+Math.min(missing,qiRestoreAmount(t.name))+' Qi for '+t.energy+' energy, no XP.'+(t.blockedBy?' Rest first.':'')),
  ];
  return say(status+' You’re missing '+missing+' Qi.\n\n'+options.map(line=>'• '+line).join('\n')+
    '\n\nRest restores HP and energy, not Qi. If Cultivate advances a stage, your Qi resets then. No action taken.');
}

function trainingAdvice(world,state,intent,profile) {
  if (intent.type!=='question' && intent.type!=='dialogue') return;
  const named=intent.text.match(/^ask (?:examiner )?lin (.+)$/);
  const question=named?.[1] ?? intent.text;
  const oneDrill=oneDrillQuestion.test(question), stageBudget=stageBudgetQuestion.test(question);
  if (!oneDrill && !stageBudget && !trainingQuestions.some(pattern=>pattern.test(question))) return;
  if (named && state.location!==world.setting) return say('Lin is at the Testing Plaza. Go there to ask him directly.');
  const {next,training:{cost,gain,canBatch}}=profile;
  if (!next) return say(atCap);
  if (/\bnext realm\b|\bbreak through\b/.test(question)) return realmTrainingAdvice(state,profile,world);
  const a=state.stats;
  const turns=Math.max(next.trial ? 0 : 1,Math.ceil((next.qiNeeded-a.qi)/gain),next.xpNeeded-a.xp);
  const label=n=>n+' cultivation turn'+(n===1?'':'s');
  const trial=trials[profile.level];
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

const restoresQi = t => t.name==='Still Breath'||t.name==='Hollow Draw';
const raisesShield = t => t.name==='Stillwater Veil'||t.name==='Steam Spiral';
const heals = t => t.name==='Vital Bloom';
const isDrill = t => t.name==='Ember Thread'||t.name==='Steam Spiral';

// A technique name alone identifies a drill, not permission to substitute a different target.
function supportedTechniqueUse(text, skill) {
  const tail=techniqueTail(text);
  if (!tail || tail==='now' || techniques.some(t=>tail==='while thinking about '+t.name.toLowerCase())) return true;
  if (skill.name==='Ember Thread') return /^on (?:the |a )?practice lantern$/.test(tail);
  if ((raisesShield(skill) && !isDrill(skill)) || heals(skill)) return /^on (?:myself|me)$/.test(tail);
  if (restoresQi(skill)) return /^to (?:recover|restore|replenish) (?:my )?qi$/.test(tail);
  return false;
}

function techniqueBlocker(world,state,t) {
  const a=state.stats;
  if (!t.unlocked) return '**'+t.name+'** unlocks at '+t.opensAt+'. No Qi or time spent.';
  if (restoresQi(t) && a.qi===a.qiMax) return 'Your Qi is full already. No time spent.';
  if (heals(t) && a.hp===a.hpMax) return 'Your HP is full already. No Qi or time spent.';
  if (raisesShield(t) && state.trainingShield && !isDrill(t)) return 'Your shield is already up. No Qi or time spent.';
  if (isDrill(t) && state.location!==world.setting) return 'Practice this at the Testing Plaza. No Qi or time spent.';
  if (a.energy<t.energy || a.qi<t.qi) return 'You need '+t.qi+' Qi and '+t.energy+' energy. '+
    (a.energy<t.energy ? (a.qi<t.qi ? 'Rest, then cultivate to build Qi.' : 'Rest first.') : 'Cultivate first.');
}

function techniqueDetails(profile,skill) {
  const t=profile.techniques.find(x=>x.name===skill.name);
  if (!t) return '**'+skill.name+'** — '+skill.description+' '+skill.name+' requires '+skill.elements.join(' and ')+
    '. It isn’t available on this path.';
  const cost=t.qi+' Qi, '+t.energy+' energy. Mastery: '+t.mastery+'.';
  return '**'+t.name+'** — '+t.description+' '+
    (t.unlocked ? cost+' '+t.masteryHint+' '+(t.blockedBy ?? 'Ready now.') :
      'Unlocks at '+t.opensAt+'. '+cost);
}

export function resolveCultivation(world,state,intent) {
  const profile=cultivationProfile(world,state);
  if (!profile) return;
  const {text,type}=intent,a=state.stats;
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

  const guide=rootGuide(world,state,intent) || breakthroughAdvice(world,state,intent,profile) || xpAdvice(world,state,intent,profile) || qiAdvice(world,state,intent,profile) || trainingAdvice(world,state,intent,profile);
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
  if (asksNamedTrial && asksLin && namedTrialQuestion && state.location!==world.setting)
    return say('Lin is at the Testing Plaza. Go there to ask him directly. No action taken.');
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
    if (!namedTrial) return say('Keep cultivating until you have '+profile.next.qiNeeded+' Qi and '+profile.next.xpNeeded+' total XP. This stage does not need a separate trial.');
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
  if (mentioned.length && (type==='question' || text.includes('?') || /^explain\b/.test(text) || comparison)) {
    const named = /^ask (?:examiner )?lin\b/.test(text);
    if (named && state.location!==world.setting) return say('Lin is at the Testing Plaza. Go there to ask him directly.');
    const heading = mentioned.length===1 ? '' : named ? 'Lin sets the technique slips side by side.\n\n' : '**Technique comparison**\n\n';
    return say(heading+mentioned.map(t=>techniqueDetails(profile,t)).join('\n\n')+'\n\nNo action taken.');
  }
  if (info) {
    const list=profile.techniques.map(t=>'• '+t.name+' — '+(t.unlocked ? t.qi+' Qi, '+t.energy+' energy. ' : 'Unlocks at '+t.opensAt+'. ')+t.description+' Mastery: '+t.mastery+'.').join('\n');
    return say('**'+state.progression.realm+' · Level '+profile.level+' · Power '+profile.power+'**\n'+
      (profile.next ? 'Next: '+profile.next.realm+'. '+profile.next.hint :
        atCap)+'\n\n**Techniques**\n'+list);
  }
  if (!skill || !commanded ||
      /\b(?:if|would|could|maybe|don'?t|do not|never|instead of)\b/.test(text)) return;
  const match=profile.techniques.find(t=>t.name===skill.name);
  if (!match) return say('You can’t use **'+skill.name+'** with your current root. Ask “What techniques can I use?” for your list.');
  if (!match.unlocked) return say('**'+skill.name+'** unlocks at '+match.opensAt+'. No Qi or time spent.');
  if (/\b(?:lin|wen|mei|sui|crowd|someone|a person)\b/.test(text)) {
    return say('These techniques are for training, not for use on people. No Qi or time spent.');
  }
  if (intent.deferred || !supportedTechniqueUse(text,match))
    return say('No Qi or time spent. This technique costs '+match.qi+' Qi and '+match.energy+
      ' energy. Send “Use '+match.name+'” on its own to '+(isDrill(match)?'practice at the Testing Plaza.':'use it normally.'));
  const blocker=match.blockedBy;
  if (blocker) return say(blocker);
  const restoring=restoresQi(match), shielding=raisesShield(match), healing=heals(match), drill=isDrill(match);
  a.energy-=match.energy;
  a.qi-=match.qi;
  if (restoring) a.qi=Math.min(a.qiMax,a.qi+qiRestoreAmount(match.name));
  if (shielding) state.trainingShield=true;
  if (healing) a.hp=Math.min(a.hpMax,a.hp+9);
  state.techniqueMastery ??= {};
  state.techniqueMastery[match.name]=Math.min(6,match.uses+1);
  if (drill) a.xp+=match.name==='Steam Spiral'?3:2;
  const scene=healing?'Wood Qi gathers like a bud opening. You recover up to 9 HP.':restoring?'You slow your breathing until the Qi settles.':shielding&&!drill?
    'A thin film of water hangs in front of you, ready to catch the next training hit.':
    match.name==='Steam Spiral'?'Fire curls around a turn of water. You hold the two currents in balance until the steam clears. You gain 3 XP and raise a shield.':
    'You guide a thread of flame into a practice lantern without scorching the wick. You gain 2 XP.';
  return {narration:'**'+match.name+'**\n\n'+scene+'\n\nQi: '+a.qi+'/'+a.qiMax+' · Energy: '+a.energy+'/'+a.energyMax,resolved:true};
}
