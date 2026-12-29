// The help examples use the current public scene, never the mystery truth.
// Asking for help does not execute the suggested action or change character facts.
import {roster} from './character-memory.js';
import {suggestions,coreMap} from './core.js';
import {adventureOptions,adventureMap} from './adventure.js';

const guideRequest=/^(?:how (?:do|can) i (?:play(?: (?:this|the) game)?|use (?:the |this )?game|type an action)|how to play|what (?:can|should|do) i type(?: here)?|what (?:commands|messages) (?:can|may) i (?:use|type|send)|how (?:do|can) i (?:type|send) (?:a |my )?(?:message|action)|(?:show|explain)(?: me)? (?:how to play|the game controls|the typing guide)|(?:game|typing|command) help|game controls)$/;

export function playerGuide(world,state,context={}){
  const adventure=Boolean(world.authored||world.custom);
  const options=context.options??(adventure?adventureOptions(world,state):suggestions(world,state));
  const navigation=context.navigation??(adventure?adventureMap(world,state):coreMap(world,state));
  const people=roster(world,state);
  // An example must not point at a remote or ambiguous actor, or expose
  // future cast; also omit unusual custom names that could act as syntax.
  const actor=!state.ending?people.find(x=>x.present&&people.filter(p=>p.name===x.name).length===1&&
    /^[\p{L}][\p{L}\p{M}'’.-]*(?: [\p{L}][\p{L}\p{M}'’.-]*){0,3}$/u.test(x.name)&&
    !/^(?:narrator|gm|you|me|him|her|them|it)$/i.test(x.name)):null;
  const next=!state.ending?options[0]??null:null;
  const travel=!state.ending?navigation.destinations.find(d=>!d.blockedBy)?.command??null:null;
  return {
    current:navigation.current,
    complete:Boolean(state.ending),
    next,
    travel:travel!==next?travel:null,
    actor:actor?.name??null,
    examples:state.ending?['Recap the story','Show my clues','Show my stats']:['Who’s here?','Show my clues','What is in my bag?','Show my stats'],
  };
}
export function resolvePlayerGuide(world,state,intent){
  if(intent.plan||intent.incompleteQuote||!guideRequest.test(intent.text.replace(/[.!? ]+$/,'')))return;
  const g=playerGuide(world,state);
  const lines=['**How to play**','Type what you want to do or say, in plain words. Send one action at a time. Suggested actions are real options in this scene, not automatic choices. The game understands many natural phrases, but not every possible action.'];
  if(g.complete)lines.push('This adventure is complete. You can review your story or replay separately without erasing this save.');
  else {
    lines.push('You are at **'+g.current+'**.');
    if(g.next)lines.push('Try: “'+g.next+'”.');
    if(g.travel)lines.push('To move somewhere: “'+g.travel+'”.');
    if(g.actor)lines.push('For conversation, name the person. For example: “Tell '+g.actor+' my name is Arin”. You can later ask “Ask '+g.actor+' what my name is”. Change Arin to your own name.');
    else lines.push('Use “Who’s here?” to find a person before speaking to them.');
  }
  lines.push('To review, try '+g.examples.map(x=>'“'+x+'”').join(', ')+'. These review commands do not spend a turn. Examining new evidence, moving, making choices and some conversations can spend time.');
  lines.push('In Game menu → How to play, you can fill the message box with an example before sending it. No action taken.');
  return {narration:lines.join('\n\n'),resolved:false};
}
