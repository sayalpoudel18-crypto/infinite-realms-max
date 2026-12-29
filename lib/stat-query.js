import {balmPrice,qiPillPrice} from './sect-supplies.js';
// Strict, read-only questions about a stored game resource. Cost, recovery,
// advancement, inventory objects and named characters keep their own resolvers.
const field='(hp|health(?: points)?|hit points|energy|qi|xp|experience points|gold(?: balance)?|reputation)';
const requests=[
  new RegExp('^(?:how (?:much|many) (?:my |current )?'+field+'(?: (?:do i have(?: left)?|have i got|is left|is remaining|remains|left|remaining))?)$'),
  new RegExp('^(?:what(?:’s|\'s| is)|how high is) (?:my |the )?(?:current |remaining )?'+field+'$'),
  new RegExp('^(?:(?:show|check|display|tell)(?: me)? (?:my |the )?(?:current |remaining )?|my )?'+field+'$'),
];
export function resourceField(text) {
  const command=text.replace(/[.!? ]+$/,'');
  const match=requests.map(re=>re.exec(command)).find(Boolean);
  if(!match)return;
  const term=match[1];
  if(/^(?:health|hit points)/.test(term))return 'hp';
  if(term==='experience points')return 'xp';
  if(term==='gold balance')return 'gold';
  return term;
}
const labels={hp:'HP',energy:'Energy',qi:'Qi',xp:'XP',gold:'Gold',reputation:'Reputation'};
export function statValue(stats,key) {
  const value=stats[key],max=stats[key+'Max'];
  return labels[key]+': '+value+(Number.isFinite(max)?'/'+max:'');
}
export function statLines(state,location) {
  return [...Object.keys(labels).map(key=>statValue(state.stats,key)),
    'Realm/Level: '+state.progression.realm,'Level: '+state.progression.level,'Location: '+location];
}
export function resolveResourceQuery(world,state,intent) {
  if(intent.incompleteQuote||intent.plan)return;
  const field=resourceField(intent.text);
  if(!field)return;
  let line=statValue(state.stats,field)+'.';
  if(field==='qi' && world.id!=='h' && !world.cultivation)line+=' Cultivation is not available in this adventure.';
  if(field==='gold')line+=world.id==='h' ? ' This is in-game gold. '+(state.clues.length>=3?'At the Testing Plaza supply booth, Willow Balm costs '+balmPrice+' gold and Qi Recovery Pill costs '+qiPillPrice+' gold.':'The sect supply booth opens after folio seven.') : ' This is your saved story balance; general shopping is not implemented.';
  return {narration:line+' No action taken.',resolved:false};
}
