// Generated Mystery: keep the initial receipt and its evidentiary limits clear.
// A handwritten copy records only the already-earned clue, not a new signature.
import {inventoryEntries,inventoryLine} from '../public/inventory.js';
import {adventureNpcLocation} from './custom.js';
const applies=w=>w.custom&&/^c-[a-f0-9]{32}$/.test(w.id)&&w.genre==='Mystery';
const say=narration=>({narration,resolved:false});
const note='Receipt detail note',copy='Copy the receipt details',review='Review the receipt note';
const has=s=>s.inventory.some(i=>i.name===note&&i.qty>0);
const block=s=>s.ending?'This chapter has ended.':s.mysteryReceiptNote?'A receipt note is already recorded.':!s.clues.length?'Search the scene for overlooked details first.':!['l1','l3'].includes(s.location)?'Return to the Scene or the Records Office to make the copy.':s.stats.hp<=0?'Rest to recover HP first.':s.stats.energy<1?'You need 1 energy. Rest first.':'';
const guide='You can make one handwritten note of the receipt’s visible details at the Scene or the Records Office. It costs 1 energy and one story turn. The original stays bagged; a handwritten note is not an independent original or proof of a signature.';
const status=s=>s.mysteryReceiptNote?s.mysteryReceiptNote.summary+'\n\nRecorded Journal finding: '+s.mysteryReceiptNote.source+'\n\n'+(has(s)?'You carry the note.':'The written note is recorded in the journal but is not in your inventory.'):'No receipt note has been made.';
export function mysteryReceiptSummary(w,s){return applies(w)&&s.mysteryReceiptNote?status(s):'';}
export function mysteryReceiptChoices(w,s){
 if(!applies(w))return [];
 return [...(!block(s)?[copy]:[]),...(s.mysteryReceiptNote?[review]:[])];
}
export function mysteryReceiptEnding(w,s){
 if(!applies(w)||!s.mysteryReceiptNote)return '';
 return 'The handwritten receipt note remains in your own case records. It was made before the final choice and was not a substitute for the unredacted purchase file or automatically handed to anyone.';
}
function facts(w,s){
 const n=s.clues.length;
 if(n===0)return 'The case is about tracing a receipt and finding a hidden buyer. There is no named victim or confirmed murder. Search the scene first.';
 if(n===1)return 'Your companion '+w.npcs.ally.name+' bagged a torn receipt from behind the desk. Its exact item, buyer and calendar date are not recorded; it is dated the night the case began. The Records Office may trace the purchase.';
 if(n===2)return 'The purchase records confirm the sale, but the buyer’s name is blacked out. The receipt alone does not establish who bought the item. The witness at the Back-Alley Bar is the next lead.';
 if(n===3)return 'The witness identified '+w.npcs.vil.name+' as the person pressuring people who ask about the receipt. That is not yet a signed purchase record. Examine the locked drawer in the Records Office.';
 return 'The unredacted purchase file shows '+w.npcs.vil.name+'’s signature. The signature is on the purchase file, not an identified signature on the torn receipt. '+(s.ending?'The chapter ended as '+s.ending.title+'.':'You can decide whether to confront them privately or take the file to the newspapers.');
}
const copying=/^(?:try to )?(?:copy|transcribe|write down|record) (?:the |my |our )?receipt(?: details)?$|^(?:take|make|write|create) (?:a |the )?(?:written |handwritten )?(?:receipt (?:note|copy)|(?:note|copy) of (?:the |my |our )?receipt|notes? (?:on|about|of) (?:the |my |our )?receipt)$/;
const noteQuery=/^(?:review|read|show|check|recall) (?:my |our |the )?(?:receipt note|receipt detail note|written receipt copy)$/;
const caseQ=/^(?:what(?:'s|s| is) (?:the |my |our )?case(?: about)?|what (?:do|should) (?:i|we) know about (?:the |our )?case|what (?:happened|is going on) (?:at|in) (?:the )?crime scene|what are we investigating)$/;
const victim=/^(?:who (?:is|was) (?:the )?victim|who (?:died|was killed|was murdered)|was anyone (?:killed|murdered)|is this (?:a )?murder(?: case)?)$/;
const gear=/^(?:what (?:equipment|gear|tools) (?:do (?:i|we) have|(?:am i|are we) carrying)|what(?:'s|s| is| are) (?:my |our |the )?(?:gear|equipment|tools)|(?:show|list|check) (?:me )?(?:my |our |the )?(?:gear|equipment|tools))$/;
const camera=/^(?:(?:do|can|could|may|should) (?:i|we) (?:have|use|get|buy) (?:a |the |my |our )?(?:camera|phone|recorder)|(?:(?:can|could|should) (?:i|we) )?(?:take|snap|make) (?:a |the )?(?:photo|picture|photograph) of (?:the |my |our )?(?:receipt|evidence|scene|purchase record)|(?:(?:can|could|should) (?:i|we) )?(?:photograph|photo) (?:the |my |our )?(?:receipt|evidence|scene))$/;
const police=/^(?:(?:can|could|should|how (?:can|do)) (?:i|we) )?(?:call|contact|phone|report to|notify) (?:the )?police$/;
const inspect=/^(?:can|could|should|how (?:can|do)) (?:i|we) (?:examine|inspect|search|investigate) (?:the )?(?:crime scene|scene)$/;
const notes=/^(?:(?:can|could|should|how (?:can|do)) (?:i|we) )?(?:take|write|make|keep) (?:case |investigation )?notes$/;
const possession=/^(?:(?:can|could|should) (?:i|we) (?:take|carry|keep|bring) (?:the |my |our )?receipt(?: with (?:me|us))?|(?:do|did) (?:i|we) (?:have|take|carry|bag) (?:the |a |my |our )?receipt|(?:where(?:'s|s| is)|what happened to) (?:the |my |our )?receipt|(?:take|collect|pick up|keep) (?:the |my |our )?receipt(?: with (?:me|us))?)$/;
const receiptQ=/^(?:what (?:does|did) (?:the |my |our )?receipt (?:mean|show|say)|what(?:'s|s| is) (?:on|in) (?:the |my |our )?receipt|who (?:signed|bought) (?:the |my |our )?receipt|who signed (?:it|the (?:file|purchase record))|(?:who is|who was) (?:the )?buyer)$/;
const witness=/^(?:can|could|should|how (?:can|do)) (?:i|we) (?:ask|talk to|speak to|interview) (?:the |a )?witness(?: (?:to help|about (?:the )?case))?$/;
export function resolveMysteryReceipt(w,s,intent,move,address){
 if(!applies(w))return;
 const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
 const action=copying.test(cmd),stripped=cmd.replace(/^(?:can|could|should|how (?:can|do)) (?:i|we) /,''),askCopy=stripped!==cmd&&copying.test(stripped);
 const read=noteQuery.test(cmd),caseAsk=caseQ.test(cmd),who=victim.test(cmd),equip=gear.test(cmd),photo=camera.test(cmd),cop=police.test(cmd),search=inspect.test(cmd),noting=notes.test(cmd),held=possession.test(cmd),receipt=receiptQ.test(cmd),contact=witness.test(cmd);
 const named=address?.npc?.id==='ally'&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&/^(?:what (?:i|we) know about (?:the )?case|about (?:the |our )?(?:case|receipt|case notes)|what (?:the )?receipt means)$/.test(address.topic);
 if(!action&&!askCopy&&!read&&!caseAsk&&!who&&!equip&&!photo&&!cop&&!search&&!noting&&!held&&!receipt&&!contact&&!named)return;
 if(intent.deferred||intent.incompleteQuote||intent.plan)return say('Send one action or question at a time. No evidence copied or moved.');
 if(caseAsk||receipt||named)return say((named?w.npcs.ally.name+' says, “'+facts(w,s)+'”':facts(w,s))+' No action taken.');
 if(who)return say('No named victim, confirmed death or murder has been established in this chapter. Your case concerns a hidden purchase and the people suppressing questions about it. No action taken.');
 if(equip){const items=inventoryEntries(s);return say('**Carried equipment**\n'+(items.length?items.map(i=>'• '+inventoryLine(i)).join('\n'):'No carried items.')+'\nThe Journal keeps evidence separately. No working camera, forensic testing kit or phone is established. No time spent.');}
 if(photo)return say('No working camera or photography system is established here. '+(s.clues.length?guide:'Find the receipt at the scene first. You can then write a note.')+' No photograph taken.');
 if(cop)return say('No phone call or police dispatch is simulated in this chapter. '+(s.ending?'The chapter is complete.':'Follow the evidence and choose how to use the purchase file when it is found.')+' No call made.');
 if(search)return say(s.clues.length?'You have already searched the scene. '+facts(w,s)+' No time spent.':(s.location==='l1'?'Say “Search the scene for overlooked details” to examine this place.':'Return to the Scene to examine it.')+' No action taken.');
 if(held)return say(s.clues.length?w.npcs.ally.name+' already bagged the original receipt when you found it. The finding is in your Journal; no separate original receipt is tracked in the travel inventory. '+(s.mysteryReceiptNote?status(s):guide)+' No item moved.':'You have not found a receipt yet. Search the scene first. No item moved.');
 if(contact){
  if(s.clues.length<2)return say('Check the purchase records before approaching the witness. No conversation started.');
  const place=w.locations[adventureNpcLocation(w,s,w.npcs.inf)].name;
  return say(w.npcs.inf.name+' is at '+place+'. '+(s.clues.length===2?'Ask them about the receipt.':'You heard their account. You can discuss a voluntary witness safety arrangement.')+' No conversation started.');
 }
 if(read)return say(status(s)+' No time spent.');
 if(noting)return say('Your Journal automatically keeps earned findings. '+(s.clues.length?guide:'Search the scene before making a specific receipt note.')+' No note made.');
 if(s.mysteryReceiptNote)return say(status(s)+' No second copy or energy cost.');
 if(askCopy||intent.text.includes('?')||['question','advice','help','meta','plan','stats'].includes(intent.type))return say((s.clues.length?guide:'Once you find the receipt, you can write a note of its visible details for 1 energy and one turn.')+' '+(block(s)||'Say “'+copy+'” to make it.')+' No action taken.');
 const reason=block(s);if(reason)return say(reason+' No time or resources spent.');
 const original=s.clues[0];
 const summary='**Receipt detail note made:** '+w.npcs.ally.name+' holds up the bagged receipt while you make a written note of the details you already recorded. A torn receipt was found behind the desk, dated the night the case began; its exact item, buyer and calendar date were not recorded. −1 energy. No new clue, original signature, XP or file disclosure.';
 s.stats.energy--;s.inventory.push({name:note,qty:1});s.mysteryReceiptNote={turn:s.turn+1,energy:1,source:original,summary};
 return move(summary+' **Receipt detail note ×1.**');
}
