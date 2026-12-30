import {randomInt} from 'node:crypto';
const applies=w=>w.custom&&/^c-[a-f0-9]{32}$/.test(w.id)&&w.genre==='Fantasy';
const say=narration=>({narration,resolved:false});
const practice='Practice Lantern Spark',cast='Cast Lantern Spark';
const unlit='Glass practice lantern',lit='Lit practice lantern';
const record=s=>s.fantasyMagic??{attempts:0,learned:false,lit:false,energySpent:0};
const has=(s,name)=>s.inventory.some(i=>i.name===name&&i.qty>0);
const threshold=s=>Math.max(5,(s.stats.energy>=s.stats.energyMax*.75?9:13)-2*record(s).attempts);
const studyBlock=s=>s.ending?'This chapter has ended.':record(s).learned?'You already learned Lantern Spark.':record(s).attempts>=3?'All three supervised practice attempts are used. You can finish the chapter without magic.':!s.clues.length?'Find the market crest first.':s.location!=='l2'?'Go to the Old Library for the supervised lamp exercise.':s.stats.hp<=0?'Your HP is 0. Rest first.':s.stats.energy<3?'You need 3 energy. Rest first.':'';
const castBlock=s=>s.ending?'This chapter has ended.':!record(s).learned?'You have not learned Lantern Spark. Practice it first at the Old Library after finding the market crest.':record(s).lit?'Your practice lantern is already lit.':!has(s,unlit)?'Your glass practice lantern is not in your inventory.':s.stats.hp<=0?'Your HP is 0. Rest first.':s.stats.energy<2?'You need 2 energy. Rest first.':'';
export function magicSummary(world,s){
 if(!applies(world))return '';
 const r=record(s);
 return 'Lantern Spark: '+(r.learned?'learned':'not learned')+'; '+r.attempts+'/3 practice attempts; '+(r.lit?'portable lantern lit':r.learned?'glass practice lantern unlit':'no practice lantern received')+'; '+r.energySpent+' energy spent.';
}
export function fantasyMagicChoices(world,s){
 if(!applies(world)||s.ending)return [];
 return [...(!studyBlock(s)?[practice]:[]),...(!castBlock(s)?[cast]:[])];
}
export function fantasyMagicEnding(world,s){
 if(!applies(world)||!record(s).attempts)return '';
 const r=record(s);
 if(r.lit&&has(s,lit))return 'You leave with the lamp you lit using Lantern Spark. The light is yours to keep; the verdict was earned by the records.';
 if(r.learned)return 'You leave knowing Lantern Spark. The little exercise was separate from the evidence that decided the case.';
 return 'The supervised attempts did not light the practice wick. You still resolved the case by following the evidence, without learning the spell.';
}
const studyCmd=/^(?:try to |i |we )?(?:practice (?:lantern spark|magic|casting lantern spark)|train (?:magic|lantern spark)|learn lantern spark|try (?:the )?lamp exercise|(?:try|practice) the magic exercise)$/;
const castCmd=/^(?:try to |i |we )?(?:cast lantern spark|cast (?:a )?(?:small |little )?light(?: spell)?|try casting (?:a )?(?:small |little )?light|light (?:my |the )?(?:glass )?practice lantern(?: with lantern spark)?)$/;
const query=/^(?:what (?:magic|spells?|abilities) (?:can|could) (?:i|we) (?:use|learn|cast)|what (?:magic|spells?|abilities) (?:do (?:i|we) (?:have|know)|(?:is|are) (?:available|unlocked))|how (?:can|do|could) (?:i|we) (?:learn|practice|train|use) (?:magic|lantern spark|spells?)(?: here)?|(?:can|could|should) (?:i|we) (?:learn|practice|train|use|cast) (?:magic|lantern spark|spells?)(?: here)?|what (?:is|does) lantern spark(?: do)?|(?:show|review|check) (?:my |our |the )?(?:magic|spells?|lantern spark)(?: (?:ability|status|record))?|do (?:i|we) (?:know|have) (?:magic|lantern spark|spells?))$/;
export function reviewFantasyMagic(world,s,intent,move,address,roll=()=>randomInt(1,21)){
 if(!applies(world))return;
 const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
 const named=address?.npc?.id==='ally'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&
  /^(?:if (?:i|we) (?:can|could) (?:learn|practice|use|cast) (?:magic|lantern spark)|about (?:magic|lantern spark|spells?)|how (?:i|we) (?:can|could) (?:learn|practice) (?:magic|lantern spark))$/.test(address.topic);
 const hypothetical=cmd.replace(/^(?:(?:can|could|should) (?:i|we)|what (?:happens|would happen) if (?:i|we)) /,'');
 const studying=studyCmd.test(cmd),casting=castCmd.test(cmd);
 const studyQuestion=hypothetical!==cmd&&studyCmd.test(hypothetical),castQuestion=hypothetical!==cmd&&castCmd.test(hypothetical);
 if(!studying&&!casting&&!query.test(cmd)&&!named&&!studyQuestion&&!castQuestion)return;
 if(intent.deferred||intent.incompleteQuote||intent.plan)return say('Choose one magic action on its own when you are ready. No action taken.');
 const r=record(s), q=intent.text.includes('?')||['question','advice','help','meta','stats','plan'].includes(intent.type);
 const learnInfo='At the Old Library, a scholar supervises a safe Lantern Spark exercise. No other spell or combat magic is established here. Each attempt takes 1 turn and 3 energy (not Qi). Full energy gives a 60% starting chance, fatigue lowers it, and a miss improves the next chance. Up to three attempts; a success earns 1 XP and a glass practice lantern. It does not uncover evidence.';
 const castInfo='Lantern Spark lights your carried glass practice lantern for the rest of this chapter. It costs 1 turn and 2 energy, not Qi. No new clue, damage or XP.';
 if(!studying&&!casting||q||named||studyQuestion||castQuestion){
  const block=casting||castQuestion||r.learned?castBlock(s):studyBlock(s);
  const prefix=named?address.npc.name+' says, “The lamp exercise is safe. We can keep the investigation separate.” ':'';
  return say(prefix+magicSummary(world,s)+' '+(r.learned||casting||castQuestion?castInfo:learnInfo)+' '+(block||(!r.learned?'Current chance: '+((21-threshold(s))*5)+'%. Say “'+practice+'” when ready.':'Say “'+cast+'” when ready.'))+' No action taken.');
 }
 if(studying){
  const why=studyBlock(s);if(why)return say(why+' No time or resources spent.');
  const success=roll()>=threshold(s);s.stats.energy-=3;
  s.fantasyMagic={attempts:r.attempts+1,learned:success,lit:false,energySpent:r.energySpent+3};
  if(success){
   s.stats.xp++;s.inventory.push({name:unlit,qty:1});
   return move('The scholar sets a glass lamp beside a chalk circle. You hold the tiny spark steady inside the ring until it glows. **Lantern Spark learned · +1 XP · −3 energy.** The scholar gives you the unlit glass practice lantern. Cast Lantern Spark when you want to light it. No clue found.');
  }
  return move('The spark gutters out against the chalk rim. The scholar catches the bowl before hot ash spills. **Practice failed · −3 energy.** '+(s.fantasyMagic.attempts<3?'“Keep the motion smaller next time.” You can try again; the next attempt has a better chance.':'All three attempts are used. The records can still solve the mystery without magic.'));
 }
 const why=castBlock(s);if(why)return say(why+' No time or resources spent.');
 s.stats.energy-=2;
 const i=s.inventory.findIndex(item=>item.name===unlit&&item.qty>0);
 if(--s.inventory[i].qty===0)s.inventory.splice(i,1);
 s.inventory.push({name:lit,qty:1});
 s.fantasyMagic={...r,lit:true,energySpent:r.energySpent+2};
 return move('A bead of light settles into the glass. The wick holds a cool glow that will last through the chapter. **Lantern Spark cast · −2 energy.** You carry the lit practice lantern. No new clue or XP gained.');
}
