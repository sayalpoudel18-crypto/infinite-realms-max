import {readyTrialBlock} from './trial-offer.js';
import {randomInt} from 'node:crypto';
import {rootProfile} from './spirit-roots.js';
import {hollowContactLocations,hollowContactPresent} from './hollow-contacts.js';

// A fantasy training drill, separate from a named technique or a story fight.
// Spending Qi improves the d20 check but doesn't guarantee a hit.
const qiCost=8,energyCost=4,threshold=8,reward=3,injury=6;
const action='Spar with Qi';
export const ordinaryEnergy=energyCost;
const ordinaryThreshold=12,ordinaryReward=2;
const say=narration=>({narration,resolved:false});
const normalAction='Spar with the training effigy';
const injuryRisk=state=>({riskHp:state.trainingShield?0:Math.min(injury,state.stats.hp),shieldReady:Boolean(state.trainingShield)});
// Preparation is a saved, one-roll benefit, independent of the shield.
const focusCost=2,focusReduction=3;
const focusAction='Practice measured steps';
const focused=state=>state.trainingFocus===true;
export function prepareTrainingFocus(state,source){
  if(focused(state))return false;
  state.trainingFocus=true;
  state.trainingFocusSource=source;
  return true;
}
const sparThreshold=(base,state)=>base-(focused(state)?focusReduction:0);
const takeFocus=state=>{
  if(!focused(state))return '';
  delete state.trainingFocus;
  delete state.trainingFocusSource;
  return ' Your prepared focus is used.';
};
export function trainingFocusProfile(world,state){
  if(world.id!=='h')return null;
  const ready=focused(state),a=state.stats;
  const blockedBy=readyTrialBlock(world,state) ?? (ready?'Your focus is already prepared. It does not stack.':
    a.hp<=0?'Your HP is 0. Rest to recover HP first.':
    state.location!==world.setting?'Practice measured steps at the Testing Plaza.':
    a.energy<focusCost?'You need '+focusCost+' energy. Rest first.':null);
  return {action:focusAction,ready,remainingRolls:ready?1:0,
    source:ready&&typeof state.trainingFocusSource==='string'?state.trainingFocusSource:null,
    energy:focusCost,thresholdReduction:focusReduction,blockedBy};
}
export function resolveTrainingFocus(world,state,intent){
  const p=trainingFocusProfile(world,state);
  if(!p)return;
  const named=/^ask (?:examiner )?lin /;
  const command=intent.text.replace(named,'').replace(/[.!? ]+$/,'').trim();
  const exact=/^(?:practice measured steps|prepare (?:my |a )?sparring focus)$/.test(command);
  const status=/^(?:is my (?:sparring )?focus (?:still )?(?:ready|prepared|active)|do i (?:still )?have (?:a |any )?(?:prepared )?(?:sparring )?focus|what(?:'s| is) my (?:sparring )?focus(?: status| source)?|(?:show|check) my (?:sparring )?focus(?: status)?|how many (?:rolls|attempts) (?:does|will|can) (?:my )?(?:sparring )?focus (?:last|affect)|what (?:prepared|gave me) my (?:sparring )?focus|do (?:sparring )?focus (?:bonuses )?stack)$/.test(command);
  if(!exact&&!status&&!/\b(?:measured steps|sparring focus)\b/.test(command))return;
  if(named.test(intent.text)&&!hollowContactPresent(world,state,'Examiner Lin'))
    return say('Lin is at '+hollowContactLocations(world,state,'Examiner Lin').join(' or ')+'. Go there to ask him. No action taken.');
  if(!exact||named.test(intent.text)||intent.text.includes('?')||['question','advice','help','plan','meta'].includes(intent.type)||intent.deferred||intent.incompleteQuote){
    return say((p.ready?'Your sparring focus is ready: '+(p.source?'prepared by '+p.source+'. ':'the original source was not recorded in this save. ')+'1 roll remaining. ':'No sparring focus prepared. ')+'Measured steps cost '+p.energy+' energy and one turn, no Qi or XP. On your next ordinary or Qi-guided sparring roll, the required d20 result is 3 lower: 9 instead of 12 for ordinary (60% instead of 45%), or 5 instead of 8 for Qi-guided (80% instead of 65%). Focus is spent on either a hit or a miss, never stacks, and does not affect other actions or trials. '+(p.blockedBy??'You can prepare now.')+' No action taken.');
  }
  if(p.blockedBy)return say(p.blockedBy+' No energy or time spent.');
  state.stats.energy-=p.energy;
  prepareTrainingFocus(state,'Measured steps');
  return {narration:'You follow the painted steps around the practice frame, pausing between each pulse until the bell and your breathing line up. **Sparring focus prepared.** Your next ordinary or Qi-guided sparring roll needs a result 3 points lower. Cost: '+p.energy+' energy, no Qi or XP.',resolved:true};
}
export function ordinarySparProfile(world,state){
  if(world.id!=='h')return null;
  const a=state.stats;
  const blockedBy=readyTrialBlock(world,state) ?? (a.hp<=0?'Your HP is 0. Rest to recover HP first.':
    state.location!==world.setting?'The training effigy is at the Testing Plaza. Go there before sparring.':
    a.energy<energyCost?'You need '+energyCost+' energy. Rest first.':null);
  return {action:normalAction,blockedBy,qi:0,energy:energyCost,xp:ordinaryReward,threshold:sparThreshold(ordinaryThreshold,state),focusReady:focused(state),
    chance:(21-sparThreshold(ordinaryThreshold,state))*5,injury,...injuryRisk(state)};
}
const normalCommand=/^(?:spar|spar normally|ordinary sparring|normal sparring|spar without qi|(?:attack|fight|strike|punch|slash|spar (?:with|against)|practice against) (?:the )?(?:training )?effigy)$/;
const normalMention=/\b(?:spar(?:ring)?|(?:attack|fight|strike|punch|slash) (?:the )?(?:training )?effigy|practice against (?:the )?(?:training )?effigy)\b/;
const normalGuide=profile=>'**Ordinary sparring** at the Testing Plaza\n\nSpend '+profile.energy+' energy, no Qi. Roll '+profile.threshold+' or higher on a d20 ('+profile.chance+'% chance) for '+profile.xp+' XP. A miss costs up to '+profile.injury+' HP, unless your existing training shield catches the hit.'+
  (profile.shieldReady?' Your shield is ready and will be consumed on a miss.':profile.riskHp<profile.injury&&profile.riskHp>0?' With your current HP, a miss would cost '+profile.riskHp+' HP.':'')+
  (profile.focusReady?' Prepared focus lowers the required roll by 3 and is spent on this attempt.':'')+' '+(profile.blockedBy??'You can spar now.')+' No action taken.';
export function resolveOrdinarySparring(world,state,intent,roll=()=>randomInt(1,21)){
  const profile=ordinarySparProfile(world,state);
  if(!profile)return;
  const {text,type,deferred,incompleteQuote}=intent;
  const named=/^ask (?:examiner )?lin /;
  const command=text.replace(named,'').replace(/[.!? ]+$/,'').trim();
  const exact=normalCommand.test(command);
  if(!exact&&!normalMention.test(command))return;
  // Footwork and Qi-guided sparring are separate drills.
  if(/\bfootwork\b/.test(command)||/\b(?:qi[- ]guided|spar (?:with|using) qi|effigy (?:with|using) qi)\b/.test(command))return;
  if(named.test(text)&&!hollowContactPresent(world,state,'Examiner Lin')){
    const places=hollowContactLocations(world,state,'Examiner Lin');
    return say('Lin is at '+places.join(' or ')+'. Go there to ask him. No action taken.');
  }
  if(!exact||named.test(text)||text.includes('?')||['question','advice','help','plan'].includes(type)||deferred||incompleteQuote)
    return say(normalGuide(profile));
  if(profile.blockedBy)return say(profile.blockedBy+' No time spent.');
  const a=state.stats;
  a.energy-=profile.energy;
  const total=roll(),check={total,dc:profile.threshold},focus=takeFocus(state);
  if(total>=profile.threshold){
    a.xp+=profile.xp;
    return {narration:'You read the training effigy’s opening and land a clean hit. You gain '+profile.xp+' XP. Cost: '+profile.energy+' energy, no Qi.'+focus,resolved:true,check};
  }
  if(state.trainingShield){
    state.trainingShield=false;
    delete state.trainingShieldSource;
    return {narration:'Your shield catches the training effigy’s strike. You take no damage. No XP gained; '+profile.energy+' energy spent.'+focus,resolved:true,check};
  }
  const lost=profile.riskHp;
  a.hp-=lost;
  return {narration:'The training effigy catches you off balance. You lose '+lost+' HP. No XP gained; '+profile.energy+' energy spent.'+focus,resolved:true,check};
}
export function qiSparProfile(world,state){
  if(world.id!=='h')return null;
  const root=rootProfile(world,state),a=state.stats;
  const unlocked=state.progression.level>=4&&root.confirmed;
  const blockedBy=readyTrialBlock(world,state) ?? (a.hp<=0?'Your HP is 0. Rest to recover HP first.':
    state.progression.level<4?'Reach Qi Condensation, Stage 1 to use Qi-guided sparring.':
    !root.confirmed?'Finish your spirit-root examination and read folio seven first.':
    state.location!==world.setting?'Return to the Testing Plaza to spar.':
    a.qi<qiCost?'You need '+qiCost+' Qi. Recover Qi before sparring.':
    a.energy<energyCost?'You need '+energyCost+' energy. Rest first.':null);
  return {action,unlocked,blockedBy,qi:qiCost,energy:energyCost,xp:reward,threshold:sparThreshold(threshold,state),focusReady:focused(state),chance:(21-sparThreshold(threshold,state))*5,injury,...injuryRisk(state)};
}
const forms={
  Metal:'You guide Metal Qi around the practice chime and match its clear note.',
  Earth:'You settle Earth Qi into the practice frame and share its pressure across the base.',
  'Fire and Water':'You balance warm and cool currents around the wooden training effigy.',
  Fire:'A thin ring of Fire Qi follows the practice frame without scorching it.',
  Wood:'A strand of Wood Qi steadies the practice frame as you match its rhythm.',
  Void:'A dim point of Void Qi draws the effigy’s scattered light into a steady pulse.',
};
const commandFor=/^(?:spar with qi|qi[- ]guided spar(?:ring)?|spar (?:with|against) (?:the )?(?:training )?effigy (?:using|with) qi|practice qi[- ]guided sparring)$/;
const asks=/^(?:what (?:is|does) (?:qi[- ]guided sparring|sparring with qi)(?: do)?|how does qi[- ]guided sparring work|(?:can|could|should) i (?:spar (?:with|using) qi(?: now)?|use qi[- ]guided sparring)|what (?:are|is) (?:the )?(?:cost|chance|risk) (?:of|for) qi[- ]guided sparring|(?:compare|explain) (?:normal|regular|ordinary) (?:and|versus|vs) qi[- ]guided sparring)$/;
export function resolveQiSparring(world,state,intent,roll=()=>randomInt(1,21)){
  const profile=qiSparProfile(world,state);
  if(!profile)return;
  const {text,type,deferred,incompleteQuote}=intent,a=state.stats;
  const named=/^ask (?:examiner )?lin /;
  const command=text.replace(named,'').replace(/[.!? ]+$/,'').trim();
  const exact=commandFor.test(command);
  const question=asks.test(command)||exact&&(text.includes('?')||['question','advice','help','plan'].includes(type)||named.test(text));
  const mentions=/\b(?:qi[- ]guided spar(?:ring)?|spar (?:with|using) qi|spar (?:with|against) (?:the )?(?:training )?effigy (?:using|with) qi)\b/.test(command);
  if(!exact&&!question&&!mentions)return;
  if(named.test(text)&&!hollowContactPresent(world,state,'Examiner Lin')){
    const places=hollowContactLocations(world,state,'Examiner Lin');
    return say('Lin is at '+places.join(' or ')+'. Go there to ask him. No action taken.');
  }
  if(question||!exact||deferred||incompleteQuote){
    return say('**Qi-guided sparring** at the Testing Plaza\n\nSpend '+qiCost+' Qi and '+energyCost+' energy for one d20 check. Roll '+profile.threshold+' or higher ('+profile.chance+'% chance) for '+reward+' XP. A miss costs up to '+injury+' HP, unless your existing training shield catches the hit. '+(profile.shieldReady?'Your shield is ready and will be consumed on a miss. ':profile.riskHp<injury&&profile.riskHp>0?'With your current HP, a miss would cost '+profile.riskHp+' HP. ':'')+(profile.focusReady?' Prepared focus lowers the required roll by 3 and is spent on this attempt.':'')+' Ordinary sparring costs '+energyCost+' energy, no Qi, and succeeds on '+sparThreshold(ordinaryThreshold,state)+' or higher ('+((21-sparThreshold(ordinaryThreshold,state))*5)+'% chance) for '+ordinaryReward+' XP. This is practice, not a guaranteed victory or technique mastery. '+(profile.blockedBy??'You can spar with Qi now.')+' No action taken.');
  }
  if(profile.blockedBy)return say(profile.blockedBy+' No Qi, XP or time spent.');
  a.energy-=energyCost;a.qi-=qiCost;
  const total=roll(),check={total,dc:profile.threshold},focus=takeFocus(state);
  const form=forms[rootProfile(world,state).elements.join(' and ')]??'You gather your Qi around the practice frame.';
  if(total>=profile.threshold){
    a.xp+=reward;
    return {narration:form+' The effigy’s pulse steadies and you land a clean training hit. **+'+reward+' XP**. Cost: '+qiCost+' Qi, '+energyCost+' energy.'+focus,resolved:true,check};
  }
  if(state.trainingShield){
    state.trainingShield=false;
    delete state.trainingShieldSource;
    return {narration:form+' Your timing slips. Your shield catches the effigy’s strike. No XP or HP lost; '+qiCost+' Qi and '+energyCost+' energy spent.'+focus,resolved:true,check};
  }
  const lost=Math.min(injury,a.hp);
  a.hp-=lost;
  return {narration:form+' Your timing slips and the training effigy knocks your Qi out of rhythm. You lose '+lost+' HP. No XP gained; '+qiCost+' Qi and '+energyCost+' energy spent.'+focus,resolved:true,check};
}
