// A private facsimile and a sealed court deposit are optional preparations.
// Neither is a new clue, an acceptance signature, or a verdict.
const applies=w=>w.id==='v'&&w.authored;
const say=narration=>({narration,resolved:false});
const copy='Copy the contract',file='Deposit the sealed contract copy';
const original='Engagement Contract',duplicate='Marked contract copy',receipt='Sealed copy receipt';
const has=(s,name)=>s.inventory.some(i=>i.name===name&&i.qty>0);
const copyBlocked=s=>s.ending?'This case has ended.':s.contractCopy?'You have already made the one marked copy.':s.location!=='study'?'Return to Your Study to make the copy.':!s.discovered.includes('v1')?'Inspect the engagement contract first so you know what to mark.':!has(s,original)?'The original Engagement Contract is not in your inventory.':s.stats.gold<2?'You need 2 in-game gold for paper and wax.':'';
const fileBlocked=s=>s.ending?'This case has ended.':!s.contractCopy?'Make a marked copy of the contract first.':s.contractCopy.filed?'The marked copy is already in the sealed court record.':!has(s,duplicate)?'Your marked contract copy is not in your inventory.':s.location!=='court'?'Go to the Court Hearing to deposit it.':!s.sceneEvents.includes('hearing')?'No summons has arrived. The clerk has not opened the docket yet.':'';
export function contractCopySummary(world,s){
 if(!applies(world)||!s.contractCopy)return '';
 const r=s.contractCopy;
 return 'Marked contract copy: '+(r.filed?'lodged under seal with the court clerk; receipt carried':'kept privately in your inventory')+'. You marked the copied seal'+(r.ink?' and the ink comparison already known at the time':' only; the ink comparison was not recorded in this copy')+'. It cost 2 in-game gold. Odile’s name is not on it, and it is not a ruling or new evidence.';
}
export function contractCopyChoices(world,s){
 if(!applies(world)||s.ending)return [];
 return [...(!copyBlocked(s)?[copy]:[]),...(!fileBlocked(s)?[file]:[])];
}
export function contractCopyEnding(world,s,id){
 if(!applies(world)||!s.contractCopy)return '';
 if(s.contractCopy.filed)return id==='court'
  ? 'The clerk matches your sealed-copy receipt to the marked contract in the docket. The judges still rule on the complete original evidence.'
  : 'Your sealed contract copy stays with the clerk. The private concession settles the case without a public ruling; the earlier deposit was not a verdict.';
 return 'You keep the marked contract copy in your own papers. It was never lodged with the court; the ending rests on the evidence you actually gathered.';
}
const copyCmd=/^(?:make|prepare|write|create) (?:a |one |the )?(?:marked |private |backup )?copy of (?:my |the )?(?:engagement )?contract$|^(?:try to )?(?:copy|duplicate|transcribe) (?:my |the )?(?:engagement )?contract$/;
const fileCmd=/^(?:deposit|lodge|file|submit) (?:my |the |a )?(?:sealed |marked )?(?:contract copy|copy of (?:the |my )?(?:engagement )?contract)(?: (?:at|with|to|in) (?:the )?(?:court|clerk|court hearing))?$/;
const review=/^(?:what (?:is|was) (?:in|on) (?:my |the )?(?:marked |sealed )?contract copy|(?:show|read|review|check) (?:my |the )?(?:marked |sealed )?(?:contract copy|copy of (?:the )?contract|sealed copy receipt)|did i (?:copy the contract|deposit (?:the )?(?:sealed )?contract copy))$/;
const titleQuery=/^(?:what (?:rank|title|status) (?:is|does) (?:my |our |the )?(?:house|family)(?: have)?|what (?:is|was) my (?:noble )?title|(?:who|whom) (?:am i|was i) (?:engaged|betrothed) to|who is my (?:fiance|fiancé|fiancee|fiancée|betrothed))$/;
const cancelQuery=/^(?:(?:can|could|should|how (?:can|do|could)) i (?:cancel|end|break off|annul|refuse|challenge) (?:the |my )?(?:engagement|engagement contract|contract)|(?:can|could) i (?:write|send) (?:a |the )?letter to (?:the )?court)$/;
export function resolveContractCopy(world,s,intent,move){
 if(!applies(world))return;
 const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
 if(titleQuery.test(cmd)){
  return say(/engaged|betrothed|fianc/.test(cmd)?'The contract concerns a planned engagement, but the intended spouse’s identity is not established in this chapter. Your immediate problem is the contract’s authenticity, not choosing a spouse. No action taken.':'You are a young member of a noble house whose '+(s.discovered.includes('v4')?'northern lands':'lands')+' are at stake. The exact rank or title of the family is not established. No action taken.');
 }
 if(cancelQuery.test(cmd)){
  return say(s.ending?'The case has ended. Review your recorded ruling or private settlement. No action taken.':
   (s.discovered.includes('v4')?'The papers now support a challenge. You can present the complete evidence at Court Hearing or take it privately to Voss.':'You can challenge the contract, but do not accept or cancel it by guesswork. Follow the seal, ink and other recorded leads first.')+
   ' You may also copy the contract and later deposit that marked copy under seal; depositing is not a verdict. No action taken.');
 }
 const hypothetical=cmd.replace(/^(?:(?:can|could|should|how (?:can|do|could)) i|what (?:happens|would happen) if i) /,'');
 const copying=copyCmd.test(cmd),filing=fileCmd.test(cmd),copyAsk=hypothetical!==cmd&&copyCmd.test(hypothetical),fileAsk=hypothetical!==cmd&&fileCmd.test(hypothetical),status=review.test(cmd);
 if(!copying&&!filing&&!copyAsk&&!fileAsk&&!status)return;
 if(intent.deferred||intent.incompleteQuote||intent.plan)return say('Make one decision at a time. No copy made or filed.');
 const q=intent.text.includes('?')||['question','advice','help','meta','plan','stats'].includes(intent.type);
 if(status)return say((contractCopySummary(world,s)||'You have not made a marked contract copy.')+' No action taken.');
 const block=filing||fileAsk?fileBlocked(s):copyBlocked(s);
 if(q||copyAsk||fileAsk){
  const explanation=filing||fileAsk?'A sealed deposit takes one turn and exchanges the marked copy for a clerk’s receipt. It does not choose the public or private ending.': 'A marked copy takes one turn and 2 in-game gold for paper and wax. It contains only the comparisons you know when you make it; keep the original. You may keep the copy private or deposit it later.';
  return say(explanation+' '+(block||'You can choose that action now.')+' No action taken.');
 }
 if(block)return say(block+' No time or resources spent.');
 if(copying){
  s.stats.gold-=2;s.inventory.push({name:duplicate,qty:1});s.contractCopy={ink:s.discovered.includes('v2'),filed:false};
  return move('You mark the shallow seal notch on a fresh copy'+(s.contractCopy.ink?' and annotate the ink comparison':'')+'. You label it “COPY,” not an original or an accepted signature. **Marked contract copy added · −2 in-game gold.** Odile’s name stays out of it. No new clue or verdict.');
 }
 const i=s.inventory.findIndex(item=>item.name===duplicate&&item.qty>0);
 if(--s.inventory[i].qty===0)s.inventory.splice(i,1);
 s.inventory.push({name:receipt,qty:1});s.contractCopy={...s.contractCopy,filed:true};
 return move('The clerk takes your marked contract copy, seals it in a docket sleeve and gives you a numbered receipt. **Sealed copy receipt added.** The original remains with you. No public ruling, witness testimony or settlement has been made.');
}
