import {inventoryEntries,inventoryLine} from '../public/inventory.js';

const say=narration=>({narration,resolved:false});
const bag='(?:inventory|bag|backpack|pack|pockets?)';
const location=new RegExp(' (?:in|inside) (?:my|our|the) '+bag+'$');
const all=new RegExp("^(?:(?:show|list|display|check|open|review) (?:me )?(?:my |our |the )?"+bag+"|(?:my |our )?"+bag+"|what(?:'s| is| are) (?:in|inside) (?:my|our|the) "+bag+"|what (?:do i have|have i got) (?:in|inside) (?:my|our|the) "+bag+"|what (?:am i|are we) carrying|what (?:do i have|have i got) on me|what(?:'s| is) (?:my|our) inventory|what are (?:my|our) items|what items (?:do i|do we) have|do (?:i|we) have any items|how many items (?:do i|do we) have)$");
const possession=/^(?:do (?:i|we) (?:have|carry|own)|have (?:i|we) got|am i carrying|are we carrying) (.+)$/;
const count=/^how many (.+?) (?:do (?:i|we) (?:have|carry|own)|am i carrying|are we carrying)$/;
const inside=new RegExp('^(?:is|are) (.+?) (?:in|inside) (?:my|our|the) '+bag+'$');
const itemHeads=new Set('item kit pack ration badge recorder contract flashlight torch tablet wristband token receipt statement account sword blade knife weapon armor armour shield charm talisman scroll manual book ring jade potion pill egg gem stone key order note record sheet copy evidence artifact artefact fragment coin crystal map letter document certificate seal tool bottle food ingredient stock basket sack cloak robe amulet spear staff bow arrow helmet boots glove necklace pendant herb balm elixir ticket permit medallion charm impression'.split(' '));
const normalize=name=>String(name??'').normalize('NFKC').toLowerCase()
  .replace(/[’‘']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\btraveler(s)?\b/g,'traveller$1');
function singular(word){
  if(word.length>4&&word.endsWith('ies'))return word.slice(0,-3)+'y';
  if(word.length>4&&/(?:ches|shes|xes|zes|sses)$/.test(word))return word.slice(0,-2);
  return word.length>3&&word.endsWith('s')&&!/(?:ss|us|is)$/.test(word)?word.slice(0,-1):word;
}
const key=name=>normalize(name).split(' ').map(singular).join(' ');
const stripArticle=name=>name.replace(/^(?:(?:a|an|the|any|my|our|some)\s+)+/,'').trim();
const carried=(entries,target)=>{
  const needle=key(target);
  if(!needle)return [];
  const exact=entries.filter(i=>key(i.name)===needle);
  if(exact.length)return exact;
  const partial=entries.filter(i=>(' '+key(i.name)+' ').includes(' '+needle+' '));
  if(partial.length)return partial;
  // Limited, explicit aliases for supplies already represented in the game.
  if(needle==='food')return entries.filter(i=>key(i.name)==='ration pack');
  if(needle==='light')return entries.filter(i=>['flashlight','torch'].includes(key(i.name)));
  return [];
};
const fullInventory=entries=>entries.length?
  '**Your inventory** ('+entries.reduce((sum,item)=>sum+item.qty,0)+' carried items)\n'+entries.map(i=>'• '+inventoryLine(i)).join('\n')+
    '\n\nThe Journal can also contain clues that are not carried items. No time spent.':
  'Your inventory is empty. The Journal can also contain clues that are not carried items. No time spent.';

// Narrow whole-question parser. No use/equip/drop/hand-over commands pass through
// it, and a missing item never causes a search or exposes future world content.
// More specific story/technique explanations are resolved before this helper.
export function resolveInventory(state,intent){
  const cmd=intent.text.replace(/[.!? ]+$/,'').trim();
  const entries=inventoryEntries(state);
  if(all.test(cmd))return say(fullInventory(entries));
  let target,explicit=false;
  const has=possession.exec(cmd),qty=count.exec(cmd),where=inside.exec(cmd);
  if(where){target=where[1];explicit=true;}
  else if(qty){target=qty[1];}
  else if(has){target=has[1];}
  else return;
  if(location.test(target)){target=target.replace(location,'');explicit=true;}
  target=stripArticle(target);
  if(!target)return;
  const cleaned=normalize(target);
  const matched=carried(entries,target);
  const alternatives=/\b(?:or|and|after|before|if|unless|then)\b/.test(cleaned);
  // Do not hijack normal root, stat, quest, relationship or story questions.
  const itemLike=cleaned.split(' ').some(word=>itemHeads.has(singular(word)));
  const nonItem=/^(?:enough |low |high |full |any )?(?:hp|health|energy|qi|xp|gold|reputation|power|spirit roots?|root|cultivation|level|rank|skills?|abilities|techniques?|friends?|allies|enemies|quests?|goals?|objectives?|chance|time|evidence|clues?|proof)(?: |$)/.test(cleaned);
  if(!explicit&&!matched.length&&(nonItem||!itemLike))return;
  if(alternatives)return say('Ask about one item at a time, or say “Show my inventory” to see the whole list. Nothing was used or moved. No time spent.');
  if(matched.length>1)return say('More than one carried item matches. Which do you mean?\n'+matched.map(i=>'• '+inventoryLine(i)).join('\n')+'\nNo time spent.');
  if(matched.length===1)return say('You are carrying **'+inventoryLine(matched[0])+'**. No time spent.');
  return say('You are not carrying '+target+' in your inventory. The Journal can also contain clues that are not carried items. No time spent.');
}
