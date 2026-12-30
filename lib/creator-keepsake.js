// Creator setup is data. These details never override world rules or act as
// hidden evidence. Only an explicit inspection records the carried keepsake.
const plain = v => String(v??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const say = narration => ({narration,resolved:false});
const has = (state,k) => state.inventory.some(i=>i.name===k.item&&i.qty>0);
const applies = w => w.custom&&/^c-[a-f0-9]{32}$/.test(w.id);
const target = (v,k) => {
  const q=plain(v).replace(/^(?:(?:my|our|the|a|an) )+/,'');
  const name=plain(k.name);
  return q==='keepsake'||q===name||q===name.split(' ').at(-1)&&q.length>=4;
};
const details=k=>k.note?'Your creator-written details: “'+k.note+'”':'No additional contents or inscription were specified.';
export function keepsakeChoices(world,state){
  return applies(world)&&world.keepsake&&has(state,world.keepsake)&&!state.keepsakeInspected&&!state.ending?['Inspect my keepsake']:[];
}
export function reviewKeepsake(world,state,intent,move,address){
  if(!applies(world))return;
  const {text,deferred,incompleteQuote,type}=intent;
  const k=world.keepsake;
  const cmd=plain(text);
  // A named item must never steal the game's exact authored clue command.
  if(Object.values(world.clues).some(c=>plain(c.prompt)===cmd))return;
  const action=/^(?:try to )?(?:inspect|examine|open|read|look at|check) (.+)$/.exec(cmd);
  const possible=/^(?:can|could|should) (?:i|we) (?:inspect|examine|open|read|look at|check) (.+)$/.exec(cmd);
  const question=/^(?:what (?:is|was) (?:inside|in|on)|what (?:is|was)|what about|tell me about|what did (?:i|we) find in) (.+)$/.exec(cmd);
  const asked=address?.npc?.id==='ally'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)?/^about (.+)$/.exec(address.topic??''):null;
  const captured=action?.[1]??possible?.[1]??question?.[1]??asked?.[1];
  if(!captured)return;
  // Existing creator openings may mention arbitrary objects. Recognize a
  // concrete noun from the actual setup, but never invent its contents.
  if(!k||!target(captured,k)){
    if(!world.openingScene||deferred||incompleteQuote)return;
    const noun=plain(captured).replace(/^(?:(?:my|our|the|a|an) )+/,'');
    if(!noun||noun.length<4||noun.split(' ').length>5||!(' '+plain(world.openingScene)+' ').includes(' '+noun+' '))return;
    // Avoid taking over ordinary chapter targets/objects.
    const wordPresent=v=>(' '+plain(v)+' ').includes(' '+noun+' ');
    if(Object.values(world.clues).some(c=>[c.prompt,c.title,...c.tags].some(wordPresent))||
       Object.values(world.locations).some(l=>[l.name,...l.aliases].some(wordPresent))||
       state.inventory.some(i=>wordPresent(i.name)))return;
    return say('Your opening scene mentions this: “'+world.openingScene+'”\n\nThe chapter does not track it as a carried item or clue. Its contents and effects are not established. No action taken.');
  }
  if(!has(state,k))return say('Your keepsake is not in your current inventory. No action taken.');
  if(state.keepsakeInspected)return say('**'+k.name+'** — already inspected. '+details(k)+' No new evidence or time spent.');
  if(state.ending)return say('The chapter ended before you inspected '+k.name+'. You can still read the setup in your opening. No action taken.');
  if(!action||text.includes('?')||['question','advice','plan','help','meta'].includes(type)||deferred||incompleteQuote)
    return say((asked?address.npc.name+' says, “We can examine it when you are ready.” ':'')+'You carry '+k.name+'. Say “Inspect my keepsake” to examine it and record the creator-written details. It adds no clue. No action taken.');
  state.keepsakeInspected=true;
  return move('You inspect **'+k.name+'**. '+details(k)+' You record it in your story milestones. No new evidence, gold, XP or special power is gained.');
}
