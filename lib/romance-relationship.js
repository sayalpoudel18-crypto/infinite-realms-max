import {focusCharacter} from './character-memory.js';
import {shortFollowup} from './follow-up.js';

const applies=world=>world.custom&&/^c-[a-f0-9]{32}$/.test(world.id)&&world.genre==='Romance';
const ask='Ask your companion about your relationship';
const date='Ask your companion on a festival date';
const friends='Tell your companion you want to stay friends';
const say=narration=>({narration,resolved:false});
const becomeFriends=/^(?:(?:i )?(?:want|would like) to (?:stay|remain|be) friends|let(?:'s| us) (?:stay|remain|be) friends|i see you as a friend)$/;
const invite=/^(?:on a (?:festival )?date|to go (?:on a date|to the festival as a date)|to be my festival date)$/;
const relation=/^(?:about (?:our|your|the) (?:relationship|friendship|feelings|trust|letters)|(?:how (?:do|does) (?:you|he|she|they) feel about me)|(?:do you|does (?:he|she)) (?:trust|like) me|(?:if|whether) (?:you|he|she|they) (?:trust|trusts|like|likes) me)$/;
const status=/^(?:(?:show|review|check) (?:me )?(?:my|our|the) (?:relationship|festival plans?)|what (?:is|are) (?:my|our|the) (?:relationship|festival plans?))$/;
const durableWords=state=>state.romanceRelationship==='date'?'You both agreed to one festival date. There are no promises beyond that.':
  state.romanceRelationship==='friends'?'You agreed to stay friends and meet at the festival as friends.':'No relationship choice has been made.';
const pathFor=text=>/^(?:ask|invite) (?:your |my |the )?companion (?:on a (?:festival )?date|to go on a date|to the festival as a date)$/.test(text)?'date':
  /^(?:tell) (?:your |my |the )?companion (?:you|i) want to (?:stay|remain|be) friends$/.test(text)?'friends':null;
export function romanceRelationshipChoices(world,state){
  if(!applies(world)||state.ending)return [];
  if(state.clues.length<2)return [ask];
  return [ask,...(state.romanceRelationship==='date'?[]:[date]),...(state.romanceRelationship==='friends'?[]:[friends])];
}
export function resolveRomanceRelationship(world,state,intent,move,address){
  if(!applies(world))return;
  const {text,type,deferred,incompleteQuote}=intent;
  const command=text.replace(/[.!? ]+$/,'').trim();
  const ally=world.npcs.ally;
  const unique=Object.values(world.npcs).filter(n=>n.name===ally.name).length===1;
  const focused=unique&&state.conversation?.person===ally.name;
  const addressed=address?.npc?.id==='ally';
  const exactRoleAsk=/^(?:ask|talk to|speak to) (?:your |my |the )?companion about (?:your|our|the) (?:relationship|friendship|feelings|trust|letters)$/.test(command);
  const namedAsk=addressed&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&relation.test(address.topic);
  const directAsk=focused&&!address&&/^(?:do you (?:trust|like) me|how do you feel about me|are we friends|where do we stand|what are we)$/.test(command);
  const follow=focused&&state.conversation?.topic==='romance-relationship'&&
    Boolean(shortFollowup(text)||addressed&&/^(?:ask|question|talk to|speak to)$/.test(address.verb)&&shortFollowup(address.topic));
  const hypothetical=command.replace(/^(?:should|can|could) (?:i|we) |^what (?:(?:happens|would happen) )?if (?:i|we) /,'');
  const namedChoice=addressed&&(/^(?:ask)$/.test(address.verb)&&invite.test(address.topic)?'date':
    address.verb==='tell'&&becomeFriends.test(address.topic)?'friends':null);
  const path=pathFor(command)??namedChoice;
  const asks=Boolean(path&&(text.includes('?')||['question','advice','plan','help'].includes(type))||hypothetical!==command&&pathFor(hypothetical));
  const review=status.test(command);
  const decisionQuestion=!address&&(text.includes('?')||['question','advice','help'].includes(type))&&
    /\b(?:read|reading|confront|confronting|expose|exposing|exposure|public|private)\b/.test(command)&&
    /\b(?:letters?|festival|sender|ending)\b/.test(command);
  if(decisionQuestion&&!state.ending&&!path&&!asks){
    return say(state.clues.length<4?'You still need the unsent letters from the rooftop before choosing how to settle this. No ending chosen.':
      'A private conversation lets the sender apologise to the people they hurt without reading their letters to a crowd. Reading them aloud exposes the deception to everyone, but it also puts other people’s private feelings on display. Either resolves the mystery; neither decides your relationship for you. No ending chosen.');
  }

  if(!path&&!asks&&!exactRoleAsk&&!namedAsk&&!directAsk&&!follow&&!review)return;
  if(state.ending)return say(romanceCaseRecord(world,state).relationship+' The chapter has ended. Nothing changed.');
  const guidance='You can invite '+ally.name+' on a festival date, or agree to stay friends. Both require a conversation, not a promise of romance. A new choice takes one turn; it adds no evidence. You may change your mind before the ending.';
  const availability=state.clues.length<2?' First compare the handwriting. The two of you need a reason to trust your own conversation rather than the letters.':'';
  const focus=()=>{
    if(unique){focusCharacter(state,ally.name);state.conversation.topic='romance-relationship';}
    else delete state.conversation; // A duplicate display name cannot be a safe pronoun target.
  };
  if(review||asks||path&&(deferred||incompleteQuote))
    return say(durableWords(state)+' '+guidance+availability+' No action taken.');
  if(exactRoleAsk||namedAsk||directAsk||follow){
    if(!deferred&&!incompleteQuote)focus();
    if(state.romanceRelationship==='date')return say(ally.name+(follow
      ?' says, “One date is a chance to get to know each other. I want us to be free to decide how we feel tomorrow.”'
      :' says, “One date. I want to see whether we enjoy being together when nobody is passing notes about us. You can still say no.”'));
    if(state.romanceRelationship==='friends')return say(ally.name+(follow
      ?' says, “Our friendship isn’t a consolation prize. I want us to have something real without having to pretend it is something else.”'
      :' says, “I’m glad we talked instead of letting a note decide. I want our friendship to be something we both choose.”'));
    if(state.clues.length<2)return say(ally.name+(follow
      ?' says, “Because anything unsigned can be somebody else’s words. If you want an answer about me, ask me.”'
      :' folds a corner of their own blank paper. “I would rather you ask me what I think than believe anything unsigned. Let’s compare the handwriting first.”'));
    if(state.clues.length<3)return say(ally.name+(follow
      ?' says, “The handwriting matches, but a missing signature means we still don’t know who wrote it. I don’t want to make a decision about us based on that.” '
      :' looks at the sheet music. “Someone can copy a few words and make us believe something else. I want you to hear what I actually want, not what a letter claims.” ')+guidance);
    return say(ally.name+(follow
      ?' says, “The witness told us what the sender was doing. We don’t need another person to decide what we feel. We can tell each other.” '
      :' says, “Now we know someone has been trying to steer people’s feelings. I’d like to decide for ourselves. We can go to the festival together as friends, or try one date if we both want it.” ')+guidance);
  }
  if(state.clues.length<2)return say('Compare the handwriting first. '+ally.name+' says, “Let’s talk when we know a little more.” No time spent.');
  if(state.romanceRelationship===path)return say(durableWords(state)+' No time spent.');
  const old=state.romanceRelationship;
  state.romanceRelationship=path;
  focus();
  return move(path==='date'
    ? ally.name+' sets aside the letters. '+(old==='friends'?'“We said friends before. Are we both still free to change our minds? I think so.” ':'')+'“Yes, one festival date. We can leave early if it feels wrong. No promises past tonight.” You agree on that together.'
    : ally.name+' lets out a breath. '+(old==='date'?'“Thanks for telling me. We don’t have to keep a date just because we arranged it.” ':'')+'“Friends, then. Let’s still meet at the festival, because we want to, not because somebody wrote it down.” You agree together.');
}
export function romanceRelationshipEnding(world,state,path){
  if(!applies(world)||!state.romanceRelationship)return '';
  const name=world.npcs.ally.name;
  if(state.romanceRelationship==='date')return path==='a'
    ? name+' meets you in the Courtyard by the festival lanterns after the private conversation. “No audience this time.” You share a snack and make one ordinary memory that belongs only to you.'
    : name+' waits away from the stage. “I agreed to a date, not to tell strangers about us. Let’s take a walk somewhere quiet.” You walk together along the quiet edge of the Courtyard, without making a public pledge.';
  return path==='a'
    ? name+' waits in the Courtyard beside the festival lanterns. You laugh about how badly the two of you had misunderstood one another, then split a snack as friends.'
    : name+' joins you away from the stage. “I’m still your friend. Let’s give the people whose letters were read some room.” You sit together at the quiet edge of the Courtyard, without pretending the mystery made you a couple.';
}

// Agreement, action, and aftermath are different facts. Use the saved ending
// rather than retroactively assigning newer dialogue to older campaigns.
export function romanceCaseRecord(world,state){
  if(!applies(world))return;
  const end=state.ending?.id, saved=state.quests?.[0]?.description??'';
  const relationship=state.romanceRelationship==='date'?
    (end?'You shared the one festival date you agreed to. No ongoing romance or further date was promised.':'You both agreed to one festival date. It has not happened yet. No promises beyond that.'):
    state.romanceRelationship==='friends'?
      (end?'You spent time together at the festival as friends. No romantic relationship was agreed.':'You agreed to meet at the festival as friends. The meeting has not happened yet.'):
      'No relationship choice has been made. No festival date is recorded.';
  const letters=end==='a'?'You showed the letters privately on the Rooftop, without reading them to the festival crowd.':
    end==='b'?'You read the letters aloud at the festival. The sender was publicly exposed.':
    state.clues.length>=4?'You found the unsent letters. You have not chosen whether to show them privately or read them publicly.':
    'The letter mystery is still open. No public or private ending is recorded.';
  // Earlier builds recorded an immediate apology in the private route.
  // The newer route records a promise to apologise to the recipients instead.
  const apology=end==='a'?(saved.startsWith(world.finale.options[0].text)?
    'The sender agreed to apologise to the people affected. The apologies and their forgiveness have not been recorded.':
    saved.includes('laughs, a little shakily, and apologises.')?
      'In your saved Rooftop scene, the sender apologised. Whether every person affected forgave them is not recorded.':
      'The case was settled privately. Check your saved ending for the exact words; later apologies are not recorded.'):
    end==='b'?'The sender was publicly exposed. A later apology or forgiveness is not recorded.':
    'No apology is recorded. The case has not been settled.';
  return {relationship,letters,apology};
}

export function reviewRomanceCase(world,state,intent,turns=[]){
  if(!applies(world)||intent.incompleteQuote||intent.deferred||intent.plan)return;
  const cmd=intent.text.trim().replace(/[.!? ]+$/,'').replace(/[’']/g,' ');
  const dateQuery=/^(?:did (?:we|i) (?:go on|have|finish|enjoy) (?:the |our |a )?(?:festival )?date|has (?:the |our )?(?:festival )?date (?:happened|ended)|are we (?:dating|a couple|together|still friends)|are we friends now|did we meet at the festival|(?:show|review|check) (?:my |our |the )?(?:festival date record|festival plan|relationship record))$/;
  const lettersQuery=/^(?:(?:did|have) (?:i|we) (?:read|show|expose|read out) (?:the |our )?(?:unsent |anonymous )?letters(?: (?:aloud|publicly|privately|in private|at the festival|on the rooftop))?|were (?:the )?letters (?:read aloud|made public|kept private)|(?:show|check|review) (?:my |the )?(?:letters record|letter case|letter case record)|what happened to (?:the )?(?:unsent )?letters)$/;
  const sender=world.npcs.vil.name.toLowerCase().replace(/[’']/g,' ');
  const unique=Object.values(world.npcs).filter(n=>n.name.toLowerCase()===world.npcs.vil.name.toLowerCase()).length===1;
  const apologyMatch=cmd.match(/^(?:did|has) (.+?) (?:apologise|apologize|apologised|apologized|say sorry|said sorry|agree to apologise|agreed to apologise|agree to apologize|agreed to apologize)$/);
  const senderExplicit=apologyMatch&&(apologyMatch[1]==='the sender'||apologyMatch[1]==='sender'||unique&&state.clues.length>=3&&apologyMatch[1]===sender);
  const pronoun=apologyMatch&&/^(?:he|she|they)$/.test(apologyMatch[1]);
  const follow=!/^ask (?:him|her|them)\b/.test(cmd)&&shortFollowup(cmd);
  let subject=dateQuery.test(cmd)?'relationship':lettersQuery.test(cmd)?'letters':senderExplicit?'apology':null;
  if(!subject&&(pronoun||follow)){
    for(let i=turns.length-1,n=0;i>=1&&n<5;i-=2,n++){
      const gm=turns[i],player=turns[i-1];
      if(gm?.who!=='gm'||player?.who!=='player')break;
      if(gm.dialogueContext?.story==='romance-case'&&gm.dialogueContext.place===state.location){
        const old=gm.dialogueContext.subject;
        if(pronoun&&old==='apology'||follow&&['relationship','letters','apology'].includes(old))subject=old;
        break;
      }
      if(!/^(?:show|check|list) (?:me )?(?:my |the )?(?:stats|inventory|quests)[.!? ]*$/i.test(player.text.trim()))break;
    }
    if(!subject&&pronoun)return say('Who do you mean? Name the person, or ask whether the sender apologised. No action taken.');
  }
  if(!subject)return;
  const record=romanceCaseRecord(world,state);
  const reason=follow==='reason'?(subject==='relationship'?' The festival choice was separate from solving the letters; finding the sender never decides whether you become a couple.':subject==='letters'?(state.clues.length<4?' The rest of the letters must be found before you can settle their fate.':' The private route protects the recipients’ words; the public route exposes the handwriting to the crowd.'):' An apology and forgiveness are separate decisions. The chapter cannot decide how the recipients feel.'):'';
  return {...say(record[subject]+reason+' No action taken. No time spent.'),dialogueContext:{story:'romance-case',subject,place:state.location}};
}
