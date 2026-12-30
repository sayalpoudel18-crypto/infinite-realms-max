import {contractCopySummary} from './villainess-contract.js';
import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

const isCourtStory = world => world.id === 'v' && world.authored;
const say = narration => ({narration, resolved: false});
const callWitness = 'Ask Odile to testify';
const protectWitness = 'Keep Odile out of it';

export function villainessOpening(world) {
  if (!isCourtStory(world)) return;
  return 'The first time you saw this contract, your father’s lands were already gone. Now it’s on your desk a year early, and the ink is still wet.\n\n' +
    'Odile sets the household ledger beside it. “I signed for the delivery. Crown seal, court courier. It looked proper.” She starts to close the book but keeps a finger between the pages.\n\n' +
    'At your trial, the Chancellor called that signature proof your house had agreed. This time, you can look at the seal before anyone else signs.';
}

export function villainessDescription(world,state,id,arrival=false) {
  if (!isCourtStory(world) || id !== 'court') return;
  return state.sceneEvents.includes('hearing') || (arrival && state.turn + 1 >= world.deadline.turn)
    ? 'A clerk pins up the summons and opens the docket for tomorrow’s hearing. There is a place to file your evidence.'
    : 'The judges’ seats are empty. A clerk is cleaning yesterday’s ink off the desk. No hearing has been called yet.';
}

export function villainessChoices(world,state) {
  return isCourtStory(world) && state.location === 'study' && state.discovered.includes('v1')
    && !state.odileWitness ? [callWitness,protectWitness] : [];
}

const publicCase = /^(?:present|submit|file|hand|give|take|bring)\b.*\b(?:at|to|before|with|in) (?:the )?(?:court(?: hearing)?|judges?|hearing|clerk)$/;
const privateCase = /^(?:confront|meet|speak (?:to|with)|talk (?:to|with))\b.*\b(?:voss|chancellor)\b.*\b(?:privately|in private|alone)$/;
const goodProof = /\b(?:deeds|evidence|proof|ink samples?|case)\b/;
const courtMention = /\b(?:court|judges?|hearing|clerk|public(?:ly)?)\b/;
const privateMention = /\b(?:voss|chancellor|private(?:ly)?)\b/;
const talkAboutChoice = 'At the hearing, the judges can strike the contract from the public record. Taking the evidence to Voss privately puts pressure on him to withdraw it without a public ruling.';
const cleanCommand = text => text.trim().replace(/[.! ]+$/, '');

export function villainessEndingChoice(intent) {
  const {type,text}=intent, command=cleanCommand(text);
  if (intent.deferred || ['question','advice','help','meta','stats'].includes(type) || text.includes('?') ||
      /\b(?:not|never|if|unless|whether|or|maybe|before|after|instead|without|but|then)\b/.test(command)) return;
  if (courtMention.test(command) && privateMention.test(command)) return;
  if (publicCase.test(command) && goodProof.test(command)) return 'court';
  if (privateCase.test(command)) return 'chancellor';
}

// Consent to speak is not testimony. The recorded ending determines whether
// the statement was actually made, and a summons is not a ruling.
export function courtCaseStatus(world,s) {
  if(!isCourtStory(world))return;
  const mode=s.odileWitness,ending=s.ending?.id;
  const hearing=ending==='court'?'The public ruling is recorded: the forged contract was struck from the record.':
    ending==='chancellor'?'The case ended by private settlement; the hearing was withdrawn and there is no public ruling.':
    s.sceneEvents.includes('hearing')?'The formal summons has arrived, but no ruling has been made. '+(s.discovered.includes('v4')?'Present the evidence at court or choose the private route.':'Finish gathering evidence before settling the case.'):
    'No summons has arrived. The hearing has not been called.';
  const witness=ending ? mode==='testify' ? ending==='court'
    ? 'Odile testified publicly: she named the courier and corrected the clerk’s record to say “received,” not accepted.'
    : 'Odile agreed to speak but did not testify publicly; she secured Voss’s signed concession and kept the ledger.'
    : mode==='private' ? ending==='court'
      ? 'Odile’s name never entered the court record. You kept your promise and used the papers.'
      : 'Odile was kept out of the witness book. The signed concession stayed with the deeds.'
      : 'No witness decision was recorded. The saved ending contains no recorded statement from Odile.'
    : mode==='testify' ? 'Odile agreed to testify about the delivery. She has not testified yet; the papers must prove the forgery.'
      : mode==='private' ? 'You promised to keep Odile out of the case. She has not testified, and her name stays private.'
      : 'No witness decision has been recorded. Odile has not testified.'+(s.discovered.includes('v1')?' You can discuss the choice with her in your study.':' Compare the contract seal first.');
  const copy=contractCopySummary(world,s);
  return {hearing,witness,...(copy?{copy}:{})};
}
const witnessReview=/^(?:(?:show|check|review|recall) (?:my |the |odile's )?(?:witness plan|testimony|testimony status|witness agreement)|(?:did|has|will) (?:steward )?odile (?:testify|testified|speak at court|spoken at court|agree to testify|agreed to testify)|(?:was|is) (?:steward )?odile's name (?:recorded|in (?:the )?(?:court record|witness book)|made public)|did i (?:promise to keep (?:steward )?odile out of it|ask (?:steward )?odile to testify)|ask (?:steward )?odile (?:if|whether) she (?:has )?(?:testified|agreed to testify))$/;
const witnessPronoun=/^(?:(?:did|has|will) she (?:testify|testified|speak at court|spoken at court|agree to testify|agreed to testify)|(?:was|is) her name (?:recorded|in (?:the )?(?:court record|witness book)|made public))$/;
const hearingReview=/^(?:(?:has|did) (?:the )?hearing (?:started|start|begun|begin|happened|happen|ended|end)|is (?:the )?hearing (?:open|over|finished|called)|(?:show|review|check) (?:the |my )?(?:case status|hearing status|court status|court record)|has (?:the )?court (?:ruled|made its ruling))$/;
function reviewCourtStatus(world,state,intent,turns) {
  if(intent.incompleteQuote||intent.plan)return;
  const cmd=intent.text.trim().replace(/[.!? ]+$/,'');
  const explicit=witnessReview.test(cmd),hearing=hearingReview.test(cmd),pronoun=witnessPronoun.test(cmd);
  if(!explicit&&!hearing&&!pronoun)return;
  let tag;
  // Status peeks can intervene without changing whom the question refers to.
  for(let i=turns.length-1,seen=0;i>=1&&seen<5;i-=2,seen++){
    const gm=turns[i],player=turns[i-1];
    if(gm?.who!=='gm'||player?.who!=='player')break;
    if(gm.dialogueContext?.story==='court-status'){tag=gm.dialogueContext;break;}
    if(!/^(?:show|check|list) (?:me )?(?:my |the )?(?:stats|inventory|quests)[.!? ]*$/i.test(player.text.trim()))break;
  }
  if(pronoun&&!(tag?.story==='court-status'&&tag.subject==='witness'&&tag.place===state.location||
    !state.ending&&state.location==='study'&&state.conversation?.person==='Steward Odile'))
    return say('Do you mean Odile? Ask whether Odile has testified to review her case record. No action taken.');
  const status=courtCaseStatus(world,state);
  return {...say('**Court case record**\n\n'+(hearing?status.hearing:status.witness)+(hearing?'\n\n'+status.witness:'')+'\n\nNo action taken. No time spent.'),
    dialogueContext:{story:'court-status',subject:hearing?'hearing':'witness',place:state.location}};
}

const clueExplanation = {
  v1:'The copied seal is evidence that the contract did not come from the Crown as claimed. It does not yet tell you who copied it. Compare the signature ink next.',
  v2:'Your father used plain black ink. The contract uses the Chancellery’s iron-gall. This narrows the source of the forgery but not the hand that signed it. Listen for the courier in the gallery.',
  v3:'The servant identified the courier and heard of a payment for silence. That is a witness account, not proof of the motive. Search the land deeds.',
  v4:'The pre-signed deeds show that your trial was meant to transfer the northern lands to the Chancellery trust. The papers now connect the forgery to a land grab. You can present them publicly or confront Voss privately.'
};
function clarifyCourtRecord(world,state,intent,turns) {
  if (!shortFollowup(intent.text) || /^ask (?:her|him|them)\b/.test(intent.text) ||
      intent.deferred || intent.incompleteQuote) return;
  const last=turns.at(-1);
  if (last?.who!=='gm') return;
  const tag=last.dialogueContext;
  const record=Object.values(world.clues).find(c=>state.discovered.includes(c.id) &&
    state.clues.includes(c.text) &&
    (tag?.story==='court-record' && tag.id===c.id && tag.location===state.location ||
     last.text?.startsWith('**'+c.title+'**\n\n'+c.text+'\n\n')));
  if (!record) return;
  return {narration:'**'+record.title+'**\n\n'+clueExplanation[record.id]+' No new evidence or time spent.',
    resolved:false,dialogueContext:{story:'court-record',id:record.id,location:state.location}};
}

export function resolveVillainess(world,state,intent,move,turns=[]) {
  const {text,type}=intent;
  if (!isCourtStory(world)) return;
  const caseRecord=reviewCourtStatus(world,state,intent,turns);
  if(caseRecord)return caseRecord;
  if(state.ending)return;
  const record=clarifyCourtRecord(world,state,intent,turns);
  if (record) return record;
  const cmd = cleanCommand(text);
  const asksOptions = (['question','advice','help'].includes(type) || text.includes('?')) &&
    (courtMention.test(text) && privateMention.test(text) ||
     /\b(?:ending|end this|what are my options|what should i do|what do i do next)\b/.test(text));
  const action = villainessEndingChoice(intent);
  const proofReady = state.discovered.includes('v4');
  const comparingRoutes = courtMention.test(text) && privateMention.test(text);
  if ((asksOptions && (proofReady || comparingRoutes)) || (action && !proofReady)) {
    if (!proofReady) return say('You need the full proof before choosing how to settle the case. Follow the current lead in your journal.');
    const witness = state.odileWitness === 'private' ? ' You promised to keep Odile’s name out of it.' :
      state.odileWitness === 'testify' ? ' Odile has agreed to say what she saw.' : '';
    return say(talkAboutChoice+witness+' Nothing has been decided.');
  }
  if (proofReady && !action && (
      goodProof.test(text) && /^(?:present|submit|file|hand|give|take|bring)\b/.test(cmd) ||
      privateMention.test(text) && /^confront\b/.test(cmd))) {
    return say('Nothing filed or agreed. Go to the Court Hearing to submit the evidence, or to the Ballroom Gallery to confront Voss privately.');
  }
  const choice = /^(?:ask|invite|tell) (?:steward )?odile to testify$/.test(cmd) ? 'testify'
    : /^(?:keep (?:steward )?odile out of it|leave (?:steward )?odile out of it)$/.test(cmd) ? 'private' : null;
  const witnessQuestion = (['question','advice'].includes(type) || text.includes('?')) &&
    /\b(?:ask|invite|tell) (?:steward )?odile to testify\b|\b(?:keep|leave) (?:steward )?odile out of it\b/.test(text);
  if (witnessQuestion || choice && (intent.deferred || intent.incompleteQuote)) {
    if (!state.discovered.includes('v1')) return say('Compare the seal first. Then decide whether to ask Odile to speak.');
    if (intent.deferred || intent.incompleteQuote) return say('Give one instruction at a time. Odile’s choice has not changed.');
    if (state.odileWitness === 'testify') return say('Odile has already agreed to speak. She will say only what she saw.');
    if (state.odileWitness === 'private') return say('You promised not to put Odile’s name in the case. The papers can speak for her.');
    return say('Asking Odile to testify puts her name on the public record and identifies the courier. Keeping her out means the papers must establish the forgery on their own.' +
      (state.location==='study' ? '' : ' She is in your study.')+' Nothing has been decided.');
  }
  if (choice) {
    if (state.location !== 'study') return say('Talk that through with Odile in your study.');
    if (!state.discovered.includes('v1')) return say('Compare the seal first. Right now Odile has no reason to doubt the delivery.');
    if (state.odileWitness) return say(state.odileWitness === 'testify'
      ? 'Odile has already agreed to speak.' : 'You promised not to put Odile’s name in the case.');
    state.odileWitness = choice;
    focusCharacter(state,'Steward Odile');
    state.conversation.odileTopic = 'testimony';
    return move(choice === 'testify'
      ? 'Odile looks at the space beside her signature. “I’ll tell them whose hand gave it to me. But I won’t pretend I knew it was false.” She writes the time of delivery while she can still remember it.'
      : 'You tell Odile you’ll build the case from the papers. She turns the ledger back toward you. “You can look. Just promise my name stays in this room.”');
  }
  if (['help','meta'].includes(type)) return;
  const named = text.match(/^(?:ask|question|talk to|speak to|greet|hello|hi) (?:the )?(?:(?:steward )?(odile)|(?:(?:chancellor )?(?:aldric )?(voss)|(?:the )?(chancellor)))\b/);
  const focus = state.conversation?.person;
  const pronoun = text.match(/^ask (her|him|them)\b/);
  const about = text.match(/^ask(?: (?:her|him|them))? about (.+)/);
  const inherited = Boolean(about || shortFollowup(text) || pronoun && /^ask (?:her|him|them) (?:why|how|what|who|when|where)\b/.test(text));
  const odile = 'Steward Odile', voss = 'Chancellor Aldric Voss';
  const person = named ? (named[1] ? odile : voss) : inherited ? focus : null;
  if (!named && inherited && person !== odile && person !== voss)
    return say('Who do you want to ask? Odile is in your study; Voss is in the gallery.');
  if (person !== odile && person !== voss) return;
  if (!named && (pronoun?.[1]==='him' && person===odile || pronoun?.[1]==='her' && person===voss))
    return say('Do you mean Odile or Chancellor Voss? Name the person you want to ask.');
  if (state.location !== (person === odile ? 'study' : 'hall')) return say(person + (person === odile ? ' is in your study.' : ' is in the gallery.'));
  // A named or explicit new topic takes precedence over the last topic.
  // Only a genuine short clarification inherits the earlier subject.
  const subject = named ? text.slice(named[0].length).trim() : about ? about[1] : pronoun ? text.slice(pronoun[0].length).trim() : text;
  const follow = Boolean(shortFollowup(subject)) && focus===person;
  const explicitAbout = Boolean(about || /^about\s+/.test(subject));
  const hasTopic = person===voss
    ? /\b(?:land|deeds?|transfer|archive|estate|courier|servant|gossip|delivery|quiet hands|ink|signature|forgery|contract|seal|engagement)\b/.test(subject)
    : /\b(?:testif(?:y|ies|ied)|testimony|seal|ink|signature|contract|delivery|courier|ledger|engagement|staff)\b/.test(subject);
  if (intent.deferred || intent.incompleteQuote) return say('Ask one question at a time. No action taken.');
  if (explicitAbout && !hasTopic) return say(person===odile
    ? 'Odile shakes her head. “I can tell you about the delivery, the seal or the signature. I don’t know about that.”'
    : 'Voss raises an eyebrow. “Ask me about the contract, ink, courier or land deeds. I cannot help with that.”');
  focusCharacter(state,person);
  if (person === voss) {
    const topic = /\b(?:land|deeds?|transfer|archive|estate)\b/.test(subject) ? 'land'
      : /\b(?:courier|servant|gossip|delivery|quiet hands)\b/.test(subject) ? 'courier'
      : /\b(?:ink|signature|forgery)\b/.test(subject) ? 'ink'
      : follow ? state.conversation.vossTopic : 'contract';
    state.conversation.vossTopic=topic ?? 'contract';
    if (topic==='ink') {
      if (!state.discovered.includes('v2')) return say('You haven’t compared the signature ink. Voss glances at the papers without touching them.');
      return say(follow
        ? '“The ink does not identify the hand,” Voss says. “If you mean to challenge a signature, I suggest you find more than a bottle.”'
        : 'Voss examines his cuff. “The Chancellery uses iron-gall for permanent records. Is that a crime now?”');
    }
    if (topic==='courier') {
      if (!state.discovered.includes('v3')) return say('You haven’t listened to the gallery gossip. Voss says, “Ask my office about deliveries.”');
      return say(follow
        ? '“The court expects discretion,” he says. “And discretion is not a crime.” He turns his ring so the crest faces his palm.'
        : 'You recall the servant’s words: “quiet hands.” Voss smiles without looking at you. “A courier is paid to carry letters, not discuss the contents.”');
    }
    if (topic==='land') {
      if (!state.discovered.includes('v4')) return say('You haven’t checked the land deeds. Voss says, “The archive clerk records every transfer.”');
      return say(follow
        ? 'Voss lowers his voice. “The court has not ruled. We can still arrange this to spare your family a scandal.” He waits for an answer you haven’t given.'
        : 'You know the deeds have been pre-signed. The Chancellor stops watching the dancers. “A prepared transfer is not a completed transfer. There are ways to settle such matters before a hearing.”');
    }
    return say(follow || /\bwhy\b/.test(text)
      ? 'Voss looks back at the ballroom. “A hearing is easier on a family when its affairs are already settled. Of course, that’s for you to decide.”'
      : 'Voss leans on the rail, watching the dancers. “I hear the contract reached your study safely. It would be a shame to keep the court waiting.”');
  }
  const topic = /\b(?:testif(?:y|ies|ied)|testimony)\b/.test(subject) ? 'testimony' :
    /\bseal\b/.test(subject) ? 'seal' : /\b(?:ink|signature)\b/.test(subject) ? 'ink' : follow ? state.conversation.odileTopic : 'delivery';
  if (topic) state.conversation.odileTopic = topic;
  if (follow && topic === 'testimony' && state.odileWitness)
    return say(state.odileWitness === 'testify'
      ? 'Odile leaves her thumb beside the signature. “I can tell them who carried it. I won’t swear I knew the seal was false. Let the papers prove that.”'
      : 'Odile closes the ledger slowly. “Once the clerk writes my name, the Chancellor can ask every house why it keeps me. The seal can speak without me.”');
  if (follow && topic === 'seal' && state.discovered.includes('v1'))
    return say('Odile traces the rim, not the crest. “The bird was copied well enough to fool me. The shallow notch is what gives away the false seal.”');
  if (topic === 'ink') {
    if (!state.discovered.includes('v2')) return say('Odile turns the contract over. “I cannot tell whose ink this is by looking. Compare it with your father’s letters first.”');
    return say(follow
      ? '“The signature looks like your father’s, but the ink differs. That tells us where to look, not who held the pen,” Odile says.'
      : 'Odile opens your father’s letter beside the contract. “His plain black ink fades at the fold. This iron-gall is much darker. Someone used a different bottle.”');
  }
  if (topic === 'testimony') return say(state.odileWitness === 'testify'
    ? '“I’ll say what I saw,” Odile says. “Nothing more.”'
    : state.odileWitness === 'private' ? 'Odile shuts the ledger. “You said I could stay out of it.”'
    : '“I can name the person who delivered it,” Odile says. “That would put me on the public record. Tell me if you want me to testify, or if you want to keep me out of it.”');
  if (topic === 'seal') return say(state.discovered.includes('v1')
    ? 'Odile angles the seal toward the window. “Now I see the shallow notch. I checked the bird, not the edge.”'
    : 'Odile points to the bird pressed into the wax. “That looked like the Crown’s seal to me. Bring it to the window and compare it yourself.”');
  if (follow || /\bwhy\b/.test(text)) return say('“An unsigned delivery gets charged against the staff,” Odile says. “I checked the seal and signed my own name so they wouldn’t blame the girl at the gate.”');
  return say('Odile opens the ledger to the line she signed. “The Chancellor’s courier brought it. I entered it as received, not agreed. There’s supposed to be a difference.”');
}

export function villainessEnding(world,state,id) {
  if (!isCourtStory(world) || !state.odileWitness) return '';
  if (state.odileWitness === 'testify') return id === 'court'
    ? 'Odile steps to the docket and names the courier. When the clerk reads her statement back, she makes him change “accepted” to “received.”'
    : 'Odile waits outside the gallery with the ledger. She makes Voss sign the concession before she closes it. He won’t be able to call this a misunderstanding tomorrow.';
  return id === 'court'
    ? 'The clerk asks who received the contract. You point him back to the forged seal. Odile’s name never enters the record.'
    : 'You keep the concession with the deeds, not in the witness book. When you come home, Odile asks if she should set out breakfast. You tell her yes.';
}
