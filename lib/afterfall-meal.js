// Food is a real shared inventory resource, not a fabricated hunger clock.
// A meal can prepare the player for one risky retrieval, and restores energy.
const applies=w=>w.id==='a'&&w.authored;
const say=narration=>({narration,resolved:false});
const meal='Eat a ration';
const ration=i=>i.name==='Ration Pack'&&Number.isSafeInteger(i.qty)&&i.qty>0;
const count=s=>s.inventory.filter(ration).reduce((n,i)=>n+i.qty,0);
const recovered=s=>Math.max(0,Math.min(35,s.stats.energyMax-s.stats.energy));
const newFocus=s=>!s.afterfallSalvage&&!s.afterfallMealFocus;
const blocked=s=>s.ending?'This playthrough has ended.':s.location!=='shelter'?'Return to the Evacuation Shelter to eat.':s.stats.hp<=0?'Your HP is 0. Rest first.':!count(s)?'You have no Ration Pack to eat.':!recovered(s)&&!newFocus(s)?'Your energy is full and no additional meal preparation would help. Save the ration.':'';
const record=s=>s.afterfallMeals??{eaten:0,energyRecovered:0};
export function afterfallMealSummary(world,s){
 if(!applies(world))return '';
 const r=record(s);return 'Rations eaten: '+r.eaten+'; '+r.energyRecovered+' energy recovered. '+(s.afterfallMealFocus?'Meal preparation available for the next risky retrieval.':s.afterfallSalvage?.mealFocusUsed?'Meal preparation used on the gate retrieval.':'No meal preparation active.')+' Still carrying: '+count(s)+' Ration Pack'+(count(s)===1?'':'s')+'.';
}
export function afterfallMealChoices(world,s){return applies(world)&&!blocked(s)?[meal]:[];}
const command=/^(?:i |try to )?(?:eat|consume|have|use|open and eat) (?:a |one |my |the |some )?(?:ration(?: pack)?|food|meal)$/;
const advice=/^(?:can|could|should|may) i (?:eat|consume|have|use) (?:a |one |my |the |some )?(?:ration(?: pack)?|food|meal)(?: (?:now|here))?$|^what (?:happens|would happen) if i (?:eat|consume|have|use) (?:a |one |my |the |some )?(?:ration(?: pack)?|food|meal)$/;
const foodQuery=/^(?:what happens if (?:i|we) run out of (?:food|rations?|ration packs?)|(?:do|will) (?:i|we) (?:need to eat|starve|get hungry)|(?:how|what) (?:does|do) (?:food|rations?|eating|a ration) (?:work|do)|(?:review|show|check) (?:my |the )?(?:meals?|ration(?: use| consumption)?|meal preparation)|what (?:did|have) i (?:eat|eaten))$/;
const safety=/^(?:is (?:it|this|the shelter|the gate|the door) safe(?: here)?|are we safe(?: here)?|can (?:the |that )?(?:mimic|voice|thing|creature) get inside|can i (?:barricade|fortify|lock|reinforce) (?:the )?(?:door|gate)|check (?:the )?(?:door|gate) lock|what can i use to defend myself)$/;
export function resolveAfterfallMeal(world,s,intent,move){
 if(!applies(world))return;
 const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
 if(safety.test(cmd)){
  if(s.ending)return say('This playthrough has ended. Review your recorded outcome. No action taken.');
  const ids=s.discovered??[];
  const gate=ids.includes('a2')?'You found prints stopping at the salt ring, not proof every entrance is safe.':'The steel gate is shut. You have not checked the threshold yet.';
  const vents=ids.includes('a3')?'One roof grate was scraped clean; that breach is still unresolved.':'The other entrances have not been verified.';
  return say(gate+' '+vents+' Keep the gate closed. No barricade or combat action is established; follow the evidence before deciding how to respond. No action taken.');
 }
 const exact=command.test(cmd),ask=advice.test(cmd),status=foodQuery.test(cmd);
 if(!exact&&!ask&&!status)return;
 const rule='One pack at the shelter restores up to 35 energy, not HP. Before a risky gate retrieval, a meal also raises that one roll’s chance by 15 percentage points; it does not stack. There is no hunger countdown or automatic starvation. Food you eat cannot be shared.';
 if(intent.deferred||intent.incompleteQuote||intent.plan)return say('Send one meal action separately when you decide. No ration was eaten.');
 const reason=blocked(s);
 if(ask||status||intent.text.includes('?')||['question','advice','help','meta','plan','stats'].includes(intent.type))
   return say(afterfallMealSummary(world,s)+' '+rule+' '+(reason||'Eating now would recover '+recovered(s)+' energy'+(newFocus(s)?' and prepare you for one risky retrieval':'')+'. Say “Eat a ration” if you choose.')+' No action taken.');
 if(reason)return say(reason+' No ration used, no time spent.');
 const item=s.inventory.find(ration);
 item.qty--;if(!item.qty)s.inventory.splice(s.inventory.indexOf(item),1);
 const gain=recovered(s),focus=newFocus(s),r=record(s);s.stats.energy+=gain;
 if(focus)s.afterfallMealFocus=true;
 s.afterfallMeals={eaten:r.eaten+1,energyRecovered:r.energyRecovered+gain};
 return move('You sit down by the cots and eat one ration pack. **+'+gain+' energy · −1 Ration Pack.** '+(focus?'You feel steadier; the next risky gate retrieval has a one-time meal preparation bonus. ':s.afterfallMealFocus?'Your earlier meal preparation remains; it does not stack. ':'')+' You have '+count(s)+' ration pack'+(count(s)===1?'':'s')+' left. No HP, XP or clue gained.');
}
