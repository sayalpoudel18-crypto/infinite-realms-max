// The player's Pocket Recorder is a private audio notebook, not the suspect's
// loop recorder. A memo preserves only findings that actually exist in a save.
const applies=w=>w.id==='n'&&w.authored;
const say=narration=>({narration,resolved:false});
const pocket='Pocket Recorder',memo='Recorded case memo',action='Record case memo';
const has=(s,name)=>s.inventory.some(i=>i.name===name&&i.qty>0);
const saved=s=>s.neonMemo??{entries:[],updates:0};
const pending=s=>s.clues.slice(saved(s).entries.length).filter(t=>typeof t==='string'&&t.trim());
const blocked=s=>s.ending?'The case has ended.':!has(s,pocket)?'Your Pocket Recorder is not in your inventory.':!s.clues.length?'Inspect the camera footage first; no finding has been recorded yet.':pending(s).length===0?'Your case memo already contains every finding you have earned.':'';
export function neonMemoSummary(world,s){
 if(!applies(world))return '';
 const r=saved(s);
 return r.updates?'Private Pocket Recorder memo: '+r.entries.length+' of '+s.clues.length+' earned findings saved in '+r.updates+' recording session'+(r.updates===1?'':'s')+'. No footage copied or memo shared.':'No private case memo recorded yet.';
}
export function neonMemoChoices(world,s){
 if(!applies(world))return [];
 return [...(!blocked(s)?[action]:[]),...(saved(s).updates?['Play back case memo']:[])];
}
export function neonMemoEnding(world,s){
 if(!applies(world)||!saved(s).updates)return '';
 return 'Your Pocket Recorder still holds your private spoken account of '+saved(s).entries.length+' earned finding'+(saved(s).entries.length===1?'':'s')+'. That is a personal record, separate from the physical loop recorder and the case evidence you chose to present.';
}
const recordCmd=/^(?:try to |i )?(?:record|dictate|make|update|add to) (?:a |my |the )?(?:private )?(?:case memo|audio memo|voice memo|case notes|audio notes|voice notes|case recording|findings|notes)(?: (?:on|with) (?:my |the )?pocket recorder)?$|^(?:record|dictate) (?:my |the )?(?:evidence|clues) (?:on|with) (?:my |the )?(?:pocket )?recorder$/;
const playback=/^(?:play|play back|playback|review|listen to|show|read) (?:my |the )?(?:private )?(?:case memo|audio memo|voice memo|case recording|recorded case memo|case notes|voice notes|recording)$|^(?:what (?:is|was) (?:on|in)|what (?:did|have) i record(?:ed)?) (?:my |the )?(?:pocket recorder|case memo)$/;
const gear=/^(?:(?:use|check|inspect|open) (?:my |the )?pocket recorder|use my recorder|what (?:can|does) (?:my |the )?(?:pocket )?recorder (?:do|record)|how (?:can|do) i use (?:my |the )?(?:pocket )?recorder|can i (?:record a copy of|record|copy|make a copy of|save|back up) (?:the )?(?:camera )?footage|(?:make (?:a )?(?:backup|copy) of|back up|copy|save|record) (?:the )?(?:camera )?footage)$/;
const askRecord=/^(?:can|could|should|how (?:can|do|could)) i (?:record|dictate|make|update) (?:a |my |the )?(?:case memo|audio memo|voice memo|case notes|findings)$/;
const forensic=/^(?:(?:check|inspect|examine) (?:the )?(?:body|victim)|(?:can|could|should|how (?:can|do)) i (?:take|collect|dust for|check) (?:the )?fingerprints|(?:take|collect|dust for|check) (?:the )?fingerprints)$/;
export function resolveNeonMemo(world,s,intent,move){
 if(!applies(world))return;
 const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
 if(forensic.test(cmd)){
  if(s.location!=='scene'&&!s.discovered.includes('n4'))return say('The incident scene is back at Crime Scene 14. No examination happened here.');
  return say((s.discovered.includes('n4')?'The recovered loop recorder has Quill’s fingerprints. That is part of the actual case evidence.':'The incident report identifies Ivo Senn; no medical cause of death or fingerprint result has yet been established.')+' There is no separate fingerprint kit or body examination mechanic in this chapter. No evidence added or time spent.');
 }
 if(/^(?:does (?:officer )?pike trust me|what is my relationship with (?:officer )?pike|how much does (?:officer )?pike trust me)$/.test(cmd)){
  const trust=s.relationships.find(r=>r.name==='Officer Pike')?.trust??0;
  return say('Officer Pike’s recorded trust: '+trust+'. '+(s.neonReport==='signed'?'He signed the clock comparison with you.':s.neonReport==='private'?'You chose to keep the first clock comparison private.':'No shared clock comparison is recorded.')+' This is not proof of his private intentions. No action taken.');
 }
 // Natural status questions must inspect the saved snapshot, not silently
 // record new findings or treat the private notebook as the suspect's device.
 const status=/^(?:(?:is|was) (?:my |the )?(?:private )?(?:case memo|audio memo|voice memo|pocket recorder) (?:up to date|current|complete|empty)|(?:what(?:'s| is) (?:on|in)|what did i (?:record|save)|what have i (?:recorded|saved)) (?:my |the )?(?:private )?(?:pocket recorder|case memo|audio memo|voice memo)|(?:what (?:is|am i) (?:missing|left to record)|what(?:'s| is) missing) (?:from|in|on) (?:my |the )?(?:private )?(?:case memo|audio memo|voice memo|pocket recorder))$/;
 if(status.test(cmd)){
  if(!has(s,pocket))return say('Your Pocket Recorder is not in your inventory. No action taken.');
  const r=saved(s),left=pending(s).length;
  if(/(?:missing|left to record)/.test(cmd))
   return say(left?'Your memo has not yet recorded these earned findings: '+pending(s).join(' | ')+' Recording them takes one turn. No action taken.':'There are no unrecorded earned findings. No action taken.');
  if(/^(?:is|was) /.test(cmd))
   return say((!r.updates?'No case memo has been recorded yet.':left?'Your memo is out of date.':'Your memo contains every earned finding.')+' '+neonMemoSummary(world,s)+' No action taken.');
  return say(r.updates?'**Your private spoken case memo**\n\n'+r.entries.map((x,i)=>(i+1)+'. '+x).join('\n\n')+'\n\n'+neonMemoSummary(world,s)+' No time spent.':'Your Pocket Recorder has no saved case memo. No action taken.');
 }
 const choose=recordCmd.test(cmd),read=playback.test(cmd),questions=gear.test(cmd)||askRecord.test(cmd);
 if(!choose&&!read&&!questions)return;
 if(intent.deferred||intent.incompleteQuote||intent.plan)return say('Send one recorder action on its own when you are ready. Nothing was recorded.');
 if(read){
  const r=saved(s);
  if(!has(s,pocket))return say('Your Pocket Recorder is not in your inventory. Nothing played.');
  return say(r.updates?'**Your private spoken case memo**\n\n'+r.entries.map((x,i)=>(i+1)+'. '+x).join('\n\n')+'\n\n'+neonMemoSummary(world,s)+' No time spent.':'Your Pocket Recorder has no saved case memo. It is an audio notebook, not the camera footage. No action taken.');
 }
 const reason=blocked(s);
 if(questions||intent.text.includes('?')||['question','advice','help','meta','plan','stats'].includes(intent.type)){
  return say('Your Pocket Recorder can hold a spoken copy of findings you actually earned, not video footage or new forensic evidence. One recording session costs one story turn; it stays private, and does not sign the camera report or share records with Pike. '+(reason||'Say “Record case memo” to add '+pending(s).length+' unrecorded finding'+(pending(s).length===1?'':'s')+'.')+' No action taken.');
 }
 if(reason)return say(reason+' Nothing was recorded or spent.');
 const r=saved(s),add=pending(s);
 s.neonMemo={entries:[...r.entries,...add],updates:r.updates+1};
 if(!has(s,memo))s.inventory.push({name:memo,qty:1});
 return move('You dictate '+add.length+' earned finding'+(add.length===1?'':'s')+' into your Pocket Recorder, then play back the first seconds to check the sound. **Private case memo recorded: '+s.neonMemo.entries.length+' finding'+(s.neonMemo.entries.length===1?'':'s')+'.** The memo stays with you. No footage copied, new clue found, or information shared.');
}
