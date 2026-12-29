// Shared custody of the physical book and copies in the two Horror paths.
const isBlackwood=world=>world.id==='p14' && world.custom;
const isGeneratedHorror=world=>world.custom && /^c-[a-f0-9]{32}$/.test(world.id) && world.genre==='Horror';
const applies=world=>isBlackwood(world)||isGeneratedHorror(world);
const say=narration=>({narration,resolved:false});
// The physical book is not the player's clue log. Old saves already record
// exactly when the book was obtained and whether the final ritual destroyed it.
const journalItem='Bargain journal';
const hasJournal=state=>state.clues.length>=4 && state.ending?.id!=='a';
export function syncBargainJournal(world,state) {
  if(!applies(world))return;
  const count=state.inventory.filter(i=>i.name===journalItem);
  const shouldCarry=hasJournal(state);
  if((shouldCarry && count.length===1 && count[0].qty===1) || (!shouldCarry&&!count.length))return;
  state.inventory=state.inventory.filter(i=>i.name!==journalItem);
  if(shouldCarry)state.inventory.push({name:journalItem,qty:1});
}
export function bargainJournalRecord(world,state) {
  if(!applies(world))return;
  const journal=state.clues.length<4?'You have not found the physical journal yet.':
    state.ending?.id==='a'?'The physical journal was burned. Your clue record remains readable; it is not the original book.':
    state.ending?.id==='b'?'The physical journal is intact and remains as proof; it was not burned.':
    'The physical journal is intact and in your inventory. No ending has been chosen.';
  const plan=state.wynnSupport==='count'?'You counted the steps with Wynn.':
    state.wynnSupport==='lead'?'You let Wynn lead with the lantern.':'No safety plan with Wynn has been recorded.';
  if(isBlackwood(world))return {journal,plan,...(state.blackwoodEcho?{echo:'You answered the whistle once; the house copied your note. The test cost 2 energy and earned no new clue.'}:{})};
  const warning=state.inventory.some(i=>i.name==='Ritual warning copy' && i.qty>0)
    ? 'You have the ritual warning copy. It contains only the caution about names, not the original bargain.'
    : 'No separate warning copy is in your inventory.';
  return {journal,warning};
}
const bookReview=/^(?:(?:do (?:i|we) (?:still )?have|am i (?:still )?carrying|are we (?:still )?carrying) (?:the |a |our )?(?:bargain |physical |original )?journal(?: in (?:my|our|the) (?:inventory|bag))?|(?:did (?:i|we) (?:burn|destroy|keep|save)|what happened to|where is|is) (?:the |our )?(?:bargain |physical |original )?journal(?: (?:intact|burned|destroyed|in (?:my|our|the) inventory))?|(?:show|check|review) (?:the |my |our )?(?:journal status|journal custody))$/;
const bookPronoun=/^(?:(?:do (?:i|we) (?:still )?have|did (?:i|we) (?:burn|destroy|keep|save)) it|is it (?:intact|burned|destroyed))$/;
const planReview=/^(?:what (?:was|is) (?:my|our|the) (?:safety |retreat )?plan with wynn|(?:show|check|review) (?:our |the )?(?:wynn's plan|wynn's safety plan|safety plan with wynn)|did (?:i|we) (?:count the steps with wynn|let wynn lead with the lantern))$/;
const warningReview=/^(?:(?:did|have) (?:i|we) (?:copy|copied|keep|kept|burn|burned) (?:the |a |our )?(?:ritual )?warning(?: copy)?|(?:do (?:i|we) (?:still )?have|am i (?:still )?carrying|are we (?:still )?carrying|what happened to|where is) (?:the |a |our )?(?:ritual )?warning(?: copy)?)$/;
export function reviewBargainJournal(world,state,intent,turns=[]) {
  if(!applies(world)||intent.incompleteQuote||intent.plan)return;
  const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
  const book=bookReview.test(cmd),plan=isBlackwood(world)&&planReview.test(cmd),warning=isGeneratedHorror(world)&&warningReview.test(cmd),pronoun=bookPronoun.test(cmd);
  if(!book&&!plan&&!pronoun&&!warning)return;
  let subject=plan?'blackwood-plan':warning?'horror-warning':'blackwood-journal';
  if(pronoun){
    let recent;
    for(let i=turns.length-1,n=0;i>=1&&n<5;i-=2,n++){
      const gm=turns[i],player=turns[i-1];
      if(gm?.who!=='gm'||player?.who!=='player')break;
      const tag=gm.dialogueContext?.story;
      if(tag==='blackwood-journal'||tag==='horror-warning'&&isGeneratedHorror(world)){recent=tag;break;}
      if(!/^(?:show|check|list) (?:me )?(?:my |the )?(?:stats|quests)[.!? ]*$/i.test(player.text.trim()))break;
    }
    if(!recent)return;
    subject=recent;
  }
  const r=bargainJournalRecord(world,state);
  return {...say((subject==='blackwood-plan'?r.plan:subject==='horror-warning'?r.warning:r.journal)+' No time spent. No action taken.'),
    dialogueContext:{story:subject}};
}
