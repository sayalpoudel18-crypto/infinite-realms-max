import {roster} from './character-memory.js';

const normalize = text => String(text ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/^the /,'');
const reply = narration => ({narration:narration+' No action taken.',resolved:false});
const note = 'These are recorded game scores, not a percentage or a promise of loyalty.';
function contacts(world,state) {
  const people=roster(world,state);
  // Older core saves have one NPC but no authored roster. Only use the
  // character stored in that save, not the newer world's cast.
  if(world.id!=='h' && !world.custom && !world.authored) return (state.relationships??[]).map(r=>({
    name:r.name,aliases:[],present:state.location===world.setting
  }));
  return people;
}
const distinct = (records,name) => records.filter(r=>r.name===name);
const visibleScore = (state,actor) => {
  const rows=distinct(state.relationships??[],actor.name);
  if(rows.length!==1 || !Number.isFinite(rows[0].trust))return;
  const known=actor.present || rows[0].trust!==0 || Boolean(state.npcKnowledge?.[actor.name]?.length) ||
    Boolean(Object.keys(state.characterMemory?.facts?.['actor:'+actor.name]??{}).length);
  if(known)return {name:actor.name,trust:rows[0].trust};
};
export function relationshipPanel(world,state) {
  const people=contacts(world,state);
  const trust=people.filter(actor=>distinct(people,actor.name).length===1).map(actor=>visibleScore(state,actor)).filter(Boolean);
  const rows=state.factions??[];
  // Most factions are preseeded at zero. Do not expose future names from
  // those defaults. Chapter II outcomes explicitly establish both factions.
  const standing=rows.filter(row=>Number.isFinite(row.standing) && distinct(rows,row.name).length===1 &&
    (row.standing!==0 || state.chapterTwo?.ending && ['Outer Disciples','Inner Council'].includes(row.name)))
    .map(({name,standing})=>({name,standing}));
  return {trust,standing};
}
const summary=/^(?:(?:show|check|list|display)(?: me)? (?:my |the )?(?:relationships|trust scores|faction standing|faction standings)|(?:my )?(?:relationships|trust scores|faction standing|faction standings))$/;
const named=/^(?:how much does (.+?) trust me|what(?:'s| is) (.+?)(?:'s|’s) trust score|what(?:'s| is) my trust score with (.+?))$/;
const addressed=/^ask (.+?) (?:how much (?:do you|they|he|she) trust me|what(?:'s| is) your trust score)$/;
const faction=/^(?:what(?:'s| is) my (?:faction )?standing with (.+?)|how high is my standing with (.+?))$/;
const matchesName=(actor,label)=>[actor.name,actor.role,...(actor.aliases??[])].some(value=>normalize(value)===normalize(label));
export function resolveRelationshipQuery(world,state,intent) {
  if(intent.plan||intent.incompleteQuote)return;
  const text=intent.text.replace(/[.!? ]+$/,'');
  if(summary.test(text)){
    const {trust,standing}=relationshipPanel(world,state);
    return reply('**Recorded relationships**\n\n'+[
      ...trust.map(x=>x.name+' — Trust: '+x.trust),
      ...standing.map(x=>x.name+' — Standing: '+x.standing),
      ...(!trust.length&&!standing.length?['No visible trust scores or standing changes yet.']:[])
    ].join('\n')+'\n\n'+note);
  }
  const group=faction.exec(text);
  if(group){
    const result=relationshipPanel(world,state).standing.filter(x=>normalize(x.name)===normalize(group[1]??group[2]));
    return reply(result.length===1 ? result[0].name+' — Standing: '+result[0].standing+'. '+note :
      'No visible recorded standing for that faction yet. This does not establish its attitude toward you.');
  }
  const direct=addressed.exec(text), request=direct??named.exec(text);
  if(!request)return;
  const label=request.slice(1).find(Boolean),people=contacts(world,state);
  const matches=people.filter(actor=>matchesName(actor,label));
  if(matches.length!==1 || distinct(people,matches[0]?.name).length!==1)
    return reply(matches.length>1||matches.length===1?'That name is ambiguous. I cannot distinguish the saved trust scores safely.':'No visible recorded trust score for that character yet.');
  const actor=matches[0],score=visibleScore(state,actor);
  if(direct&&!actor.present)return reply(score ? actor.name+' is not here to answer. You can review recorded scores in Game menu → Relationships.' : 'That character is not here to answer.');
  if(!score)return reply('No visible recorded trust score for that character yet. This does not mean they dislike you.');
  return reply(score.name+' — Trust: '+score.trust+'. '+note);
}
