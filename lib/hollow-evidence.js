// Carried records are not unexplored objects, and conversation is not a report.
const say=narration=>({narration,resolved:false});
const order="Ren’s signed order";
const sheet="Copy of Jae’s duty sheet";
const token="Jae’s watch token";
const notes="Investigation notes";
const owns=(state,name)=>state.inventory.some(i=>i.name===name&&Number.isSafeInteger(i.qty)&&i.qty>0);
const orderName="(?:(?:my|the) )?(?:ren's )?(?:signed order|requisition)";
const sheetName="(?:(?:my|the) )?(?:copy of )?(?:jae's )?duty sheet";
const tokenName="(?:(?:my|the) )?(?:jae's )?watch token";
const notesName="(?:(?:my|the) )?investigation notes";
const deviceTargets=[[orderName,order],[sheetName,sheet],[tokenName,token],[notesName,notes]];
const sheetMeaning='The copy puts Jae at the lower stairs on the night of the third bell. The witness line is blank. It records a suspicious shift change, not who approved it.';
const tokenMeaning='Jae gave you his spare watch token after the chamber was secured. It is a keepsake, not an official key or a cultivation artifact.';
const readPattern=/^(?:(?:check|read|inspect|examine|review|study|look at|reread|re-read) |what does |what(?:'s| is) (?:written )?on )/.source;
const lin="(?:the )?(?:examiner )?lin";
const reportTopic="(?:(?:the |ren's |my )?(?:signed order|requisition|murder plan|murder|evidence|proof)|(?:the )?plan to (?:murder|kill) jae|ren's plan to (?:murder|kill) jae)";
const explicit=new RegExp('^(?:(?:tell|inform|warn) '+lin+' (?:about|of) '+reportTopic+
  '|(?:report) '+reportTopic+' to '+lin+
  '|(?:show|present|give|hand|bring|take) (?:'+lin+' '+reportTopic+'|'+reportTopic+' to '+lin+'))$');
const linAddress=new RegExp('^(?:(?:tell|inform|warn|show|present|give|hand|bring|take|report|ask|question) '+lin+'\\b|(?:show|present|give|hand|bring|take|report) .+ to '+lin+'(?: |$))');
const reportWords=/\b(?:murder|order|requisition|ren|evidence|proof|signed|duty sheet|watch token|investigation notes)\b/;
const clean=text=>text.trim().replace(/[.!? ]+$/,'');
export function readHollowRecord(world,state,intent){
  if(world.id!=='h')return;
  const cmd=clean(intent.text);
  // Do not mistake the separate bell order in Chapter II for Ren's order.
  if(state.chapterTwo&&!/\b(?:ren's|jae's|investigation notes)\b/.test(cmd))return;
  const reading=new RegExp(readPattern);
  const compare=new RegExp('^compare (?:'+sheetName+' (?:with|to|and) '+orderName+'|'+orderName+' (?:with|to|and) '+sheetName+')$').test(cmd);
  if(compare) {
    if(!owns(state,sheet)||!owns(state,order)||!state.clues[3])
      return say('You need both Jae’s copied duty sheet and the recovered signed order to compare them. No evidence discovered.');
    return say('The duty sheet puts Jae alone at the lower stairs without a witness signature. The signed order identifies who authorized the removal of the second guard. Together they link the changed post to the requisition. No new evidence discovered or time spent.');
  }
  if(!reading.test(cmd))return;
  const rest=cmd.replace(reading,'').replace(/ (?:say|mean|show)$/,'');
  const target=deviceTargets.find(([pattern])=>new RegExp('^'+pattern+'$').test(rest));
  // Even an explicitly deferred possession check must not examine the chamber.
  if(!target){
    if(deviceTargets.some(([pattern])=>new RegExp('^'+pattern+' (?:after|before|if|when|until|unless|and)\\b').test(rest)))
      return say('No record was examined. Send the record name by itself to read an item you actually carry.');
    return;
  }
  const name=target[1];
  if(!owns(state,name))return say('You are not carrying '+name+'. No evidence discovered.');
  if(name===order&&!state.clues[3])return say('You carry the order, but no recorded text is available in this save. No evidence discovered.');
  const contents=name===order?state.clues[3]:name===sheet?sheetMeaning:name===token?tokenMeaning:state.clues.slice(0,3).join('\n\n');
  return say('**'+name+'**\n\n'+(contents||'No recorded text is available in this save.')+'\n\nReading a carried record does not spend time or report it to anyone.');
}
export function prologueReport(world,state,intent,finish){
  if(world.id!=='h'||state.chapterTwo)return;
  const cmd=clean(intent.text);
  const candidate=linAddress.test(cmd)&&reportWords.test(cmd);
  if(!candidate)return;
  const isExplicit=explicit.test(cmd);
  const quest=state.quests.find(q=>q.title==='The chamber beneath the plaza');
  if(quest?.status==='completed'){
    if(isExplicit)return say('Lin already secured the chamber and detained Ren. The report is complete; no new reward.');
    return;
  }
  if(!isExplicit&&/^(?:ask|question)\b/.test(cmd)&&state.clues.length<4)return;
  // All discussion of other items or hypothetical reports is read-only.
  if(state.location!==world.setting)return say('Examiner Lin is at the Testing Plaza. No report has been made here.');
  if(/\b(?:duty sheet|watch token|investigation notes)\b/.test(cmd)){
    const item=/\bduty sheet\b/.test(cmd)?sheet:/\bwatch token\b/.test(cmd)?token:notes;
    return say(!owns(state,item)?'You are not carrying '+item+'. No report has been made.':
      'Lin says, “'+(item===sheet?'The missing witness signature matters, but it doesn’t identify who authorized the change.':item===token?'A watch token is not proof of a crime.':'These notes explain the examination, not who changed the watch.')+'” No report has been made.');
  }
  if(state.clues.length<4||!owns(state,order))
    return say((state.clues.length<3?'Lin needs evidence before taking action. Finish the examination first.':'Lin needs the recovered signed order before he can act. Follow the chamber lead.')+' No report has been made.');
  if(!isExplicit||intent.deferred||intent.incompleteQuote||intent.text.includes('?')||
      ['question','advice','help','meta','plan','stats'].includes(intent.type))
    return say('Lin says, “That signed order could stop the murder. Show it to me when you want me to act. But I won’t turn a question or a guess into an accusation.” Give him the signed order or tell him about the murder plan as a separate action. No report has been made.');
  return finish(quest);
}
