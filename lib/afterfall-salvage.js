import {randomInt} from 'node:crypto';

const action='Retrieve the gate-side ration';
const applies=w=>w.id==='a'&&w.authored;
const say=narration=>({narration,resolved:false});
const energyCost=5, injuryCost=8;
const command=/^(?:try to )?(?:retrieve|salvage|recover|grab|take|get|collect|reach for) (?:the )?(?:gate[- ]side ration(?: pack)?|ration(?: pack)? (?:at|beside|by) the gate)$/;
const mentions=/\b(?:gate[- ]side ration|ration(?: pack)? (?:at|beside|by) the gate|salvage (?:the )?ration|gate salvage)\b/;
function profile(state){
  const {hp,hpMax,energy,energyMax}=state.stats;
  const tired=energy<energyMax/2, hurt=hp<hpMax/2;
  const meal=state.afterfallMealFocus===true;
  const threshold=10+(tired?3:0)+(hurt?2:0)-(meal?3:0);
  return {threshold,chance:(21-threshold)*5,tired,hurt,meal,risk:Math.min(injuryCost,hp)};
}
function blocked(s){
  return s.ending?'This playthrough has ended.':s.afterfallSalvage?'You have already made your one retrieval attempt.':
    !s.discovered.includes('a2')?'Examine the mud at the gate first.':s.location!=='gate'?'Go to the Sealed Gate first.':
    s.stats.hp<=0?'Your HP is 0. Rest before trying.':s.stats.energy<energyCost?'You need 5 energy. Rest before trying.':null;
}
function description(s){
  const p=profile(s);
  return 'A sealed ration pack lies on a bent shelf on the shelter side of the gate, inside the salt ring. You can reach it without opening the gate, but reaching past the bent metal is risky. One attempt costs 5 energy. Your current chance is '+p.chance+'%'+
    (p.tired||p.hurt?(' ('+(p.tired&&p.hurt?'fatigue and injury':p.tired?'fatigue':'injury')+' reduce your chances).'):'.')+
    (p.meal?' Your meal preparation raises this chance by 15 percentage points. It will be spent on this attempt.':'')+
    ' Success earns one Ration Pack and 1 XP. A miss costs up to '+p.risk+' HP and dislodges the pack beyond reach. No clue or ending is chosen.';
}
export function afterfallSalvageChoices(w,s){
  if(!applies(w))return [];
  if(s.afterfallSalvage)return ['Review gate salvage'];
  if(!s.ending&&s.discovered.includes('a2')&&s.location==='gate')
    return [...(!blocked(s)?[action]:[]),'Review gate salvage'];
  return [];
}
export function resolveAfterfallSalvage(world,state,intent,move,roll=()=>randomInt(1,21)){
  if(!applies(world))return;
  const text=intent.text.trim().replace(/[.!? ]+$/,'');
  const exact=command.test(text),review=/^(?:review|show|check) (?:the |my )?gate salvage$/.test(text);
  if(!exact&&!review&&!mentions.test(text))return;
  if(state.afterfallSalvage)return say(state.afterfallSalvage.summary+' Nothing further changed.');
  const reason=blocked(state);
  if(reason)return say(reason+' No time or resources spent.');
  if(review||!exact||intent.deferred||intent.incompleteQuote||intent.text.includes('?')||['question','advice','help','meta','plan','stats','restart'].includes(intent.type))
    return say(description(state)+' Nothing attempted. Send “'+action+'” on its own to try.');
  const {threshold,chance,risk,meal}=profile(state);
  const hit=roll()>=threshold;
  state.stats.energy-=energyCost;
  if(meal)delete state.afterfallMealFocus;
  let summary;
  if(hit){
    const item=state.inventory.find(i=>i.name==='Ration Pack'&&Number.isSafeInteger(i.qty)&&i.qty>0);
    if(item)item.qty++;else state.inventory.push({name:'Ration Pack',qty:1});
    state.stats.xp++;
    summary='You ease the ration free and draw your hand back inside the salt ring. The gate remains sealed. Retrieved one Ration Pack; +1 XP, −5 energy.';
  }else{
    state.stats.hp-=risk;
    summary='The bent metal catches your sleeve and scrapes your arm. The ration slips behind the fixed shelf, out of reach. You retreat inside the salt ring; the gate remains sealed. Lost '+risk+' HP and 5 energy, no ration or XP gained.';
  }
  if(meal)summary+=' Your meal preparation was used on this attempt.';
  state.afterfallSalvage={...(meal?{mealFocusUsed:true}:{}),outcome:hit?'success':'failure',chance,energy:energyCost,hp:hit?0:risk,rations:hit?1:0,xp:hit?1:0,summary};
  return move(summary+' The gate-side retrieval is finished. Decide your next action yourself.');
}
