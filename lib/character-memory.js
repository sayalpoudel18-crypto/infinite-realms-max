import {adventureNpcLocation} from './custom.js';
import {chapterThreeContact} from './chapter-three.js';

const plain = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const has = (text, value) => value && (' '+plain(text)+' ').includes(' '+plain(value)+' ');
const response = narration => ({narration,resolved:false});
const slots = {name:'name',goal:'goal',promise:'promise',concern:'concern'};
const lines = {
  'Examiner Lin':'Lin lowers his voice.',
  'Guard Jae':'Jae tilts his head.',
  'Wen Ruo':'Wen sets his brush down.',
  'Courier Mei':'Mei looks up from her lantern.',
  'Marshal Sui':'Sui lets the silence settle.',
};
function roster(world,state) {
  if (world.id === 'h') {
    const contact = chapterThreeContact(state);
    const characters = [{name:'Examiner Lin',aliases:['lin','examiner'],present:state.location===world.setting || contact==='Examiner Lin'},
      {name:'Guard Jae',aliases:['jae'],present:state.location===world.setting}];
    if (state.clues.length >= 2) characters.push({name:'Wen Ruo',aliases:['wen','keeper','archivist'],present:state.location==='Sect Archive' || contact==='Wen Ruo'});
    if (state.chapterTwo) characters.push({name:'Courier Mei',aliases:['mei','courier'],present:state.location==='Bell Tower' || contact==='Courier Mei'},
      {name:'Marshal Sui',aliases:['sui','marshal'],present:state.location==='Rain Court' || contact==='Marshal Sui'});
    return characters;
  }
  return Object.values(world.npcs ?? {}).map(n => ({name:n.name,aliases:n.aliases,present:adventureNpcLocation(world,state,n)===state.location}));
}
function factsLines(facts) {
  if (!facts) return [];
  return Object.entries(slots).filter(([k])=>facts[k]).map(([k,label])=>label[0].toUpperCase()+label.slice(1)+': '+facts[k]);
}
const sayAs = (name,text) => (Object.hasOwn(lines,name) ? lines[name] : name+' listens.')+' “'+text+'”';
const confirmation = (name, field, value) => {
  if (name==='Narrator') return 'I’ll keep that in your story memory: '+slots[field]+' — '+value+'. It does not change the world or advance a turn.';
  if (field==='name') return sayAs(name, value+'. I’ll remember to call you that.');
  if (field==='goal') return sayAs(name,'I’ll remember your goal: '+value+'.');
  if (field==='promise') return sayAs(name,'I heard your promise to '+value+'. I won’t speak it for you.');
  return sayAs(name,'You’re concerned about '+value+'. I’ll keep that in mind.');
};
function normalizedValue(s,field) {
  s = s.trim().replace(/[!?.,]+$/u,'').trim();
  const pairs = {'"':'"', '“':'”', "'":"'", '‘':'’'};
  if (s.length >= 2 && pairs[s[0]] === s.at(-1)) s = s.slice(1,-1).trim();
  s = s.replace(/\s+/gu,' ').slice(0,120);
  if (field==='name' && !/^[\p{L}][\p{L}\p{M}'’-]*(?: [\p{L}][\p{L}\p{M}'’-]*){0,3}$/u.test(s)) return '';
  return s;
}

export function focusCharacter(state,name) {
  if (state.conversation?.person!==name) state.conversation={person:name};
}

export function rememberOrRecall(world,state,intent) {
  const {type,text,raw,incompleteQuote}=intent;
  if (['restart','stats','help','advice'].includes(type)) return;
  const people=roster(world,state), here=people.filter(n=>n.present);
  // For “tell Jae my goal is to help Lin”, the goal is content, not an addressee.
  const address=plain(text).split(/\b(?:my (?:real |actual )?name is|call me|my goal is|i promise to|i(?: m| am) worried about)\b/,1)[0];
  const named=people.flatMap(n=>[n.name,...n.aliases].filter(a=>has(address,a))
    .map(a=>({npc:n,index:(' '+address+' ').indexOf(' '+plain(a)+' ')})))
    .sort((a,b)=>a.index-b.index)[0]?.npc;

  // Only an explicit address selects the narrator; a name inside the fact is content.
  const own = /^(?:(?:(?:i (?:quietly )?)?(?:ask|tell|say to|whisper to) (?:the )?)?(?:narrator|gm|out of character|ooc)\b|remember(?: that)?\s+)/.test(text);
  const factKey = name => 'actor:' + name;
  const focus = here.find(n => n.name===(state.conversation?.person ?? state.characterMemory?.lastPerson));
  const actor = own ? {name:'Narrator',present:true} : named ?? focus ?? (here.length===1 ? here[0] : undefined);
  const short = raw.normalize('NFKC').replace(/\s+/g,' ').trim();
  const capture = [
    ['name',/\b(?:my (?:real |actual )?name is(?: actually)?|call me)\s+([^?]+)$/i],
    ['goal',/\bmy goal is(?: to)?\s+([^?]+)$/i],
    ['promise',/\bi promise to\s+([^?]+)$/i],
    ['concern',/\bi(?:['’]m| am) worried about\s+([^?]+)$/i],
  ].map(([k,re])=>[k,short.match(re)]).find(([,match])=>match);
  const ask = /\b(?:what(?:'s| is) my name|what my (?:name|goal) is|(?:if|whether) my name is|do you remember my (?:name|goal)|remember what i (?:said|told|promised)|what did i (?:tell|say|promise)|what i (?:told|said|promised)|what do (?:you|they|he|she) remember|recall my (?:name|goal|promise)|do you remember me)\b/.test(text);
  const deliberate = own || /^(?:(?:i (?:quietly )?)?(?:tell|say|whisper)\b|my (?:real |actual )?name is\b|call me\b)/i.test(short);
  const canSave = capture && deliberate && !ask && !incompleteQuote && !short.includes('?') && !/\b(?:if|would|could|don't|never|do not|might)\b/i.test(short);
  // A distinct authored promise still goes through the chapter resolver and can change its plot.
  if (actor?.name==='Courier Mei' && capture?.[0]==='promise' && /\b(?:keep|protect)\b/i.test(short) && /\b(?:safe|secret|her)\b/i.test(short)) return;
  if (!canSave && !ask) {
    if (!actor?.present || actor.name==='Narrator' || type!=='dialogue') return;
    if (!/^(?:hello|hi|hey|greet|talk to|speak to|say hello)(?:\b|$)/.test(text)) return;
    // Only simple greetings; a topic directed at somebody still goes to the scene.
    if (/\b(?:about|why|what|how|ask|explain|evidence|bell|test|root|prism)\b/.test(text)) return;
    const n = state.characterMemory?.facts?.[factKey(actor.name)]?.name;
    if (n) {
      focusCharacter(state,actor.name);
      return response(sayAs(actor.name,'Good to see you again, '+n+'. What’s on your mind?'));
    }
    return;
  }
  if (!actor) {
    if (canSave && !here.length) return response('No one here heard that. Say it to a character in the scene, or start with “Narrator, remember that…” to keep it as your own story note.');
    if (here.length > 1) return response('Who should hear that? '+here.map(x=>x.name).join(' and ')+' are here.');
    return response('No one in this scene can answer that. Ask the narrator or find the character you told.');
  }
  if (!actor.present) return response(actor.name+' isn’t here to hear you. Find them before sharing that.');
  if (ask) {
    if (actor.name!=='Narrator') focusCharacter(state,actor.name);
    const facts=state.characterMemory?.facts?.[factKey(actor.name)];
    const field = /\bmy name\b/.test(text) ? 'name' : /\bmy goal\b/.test(text) ? 'goal' : null;
    const found=field ? facts?.[field] : undefined;
    if (field) {
      const message = found ? (field==='name' ? 'You told me your name is '+found+'.' : 'I remember your goal: '+found+'.') :
        'You haven’t told me your '+field+' yet.';
      return response(actor.name==='Narrator' ? message : sayAs(actor.name,message));
    }
    const items=factsLines(facts);
    return response(items.length ? '**'+actor.name+' remembers**\n\n'+items.map(i=>'• '+i).join('\n') :
      (actor.name==='Narrator' ? 'There are no personal facts in your story memory yet.' : sayAs(actor.name,'You haven’t told me anything to remember yet.')));
  }
  const [field,match]=capture;
  const opener=short.slice(0,match.index).trimEnd().at(-1);
  const closer=opener==='“' ? '”' : opener==='"' ? '"' : undefined;
  const value=match[1].trim().replace(/[!?.,]+$/u,'').trim();
  const clean=normalizedValue(closer && value.endsWith(closer) ? value.slice(0,-1) : value,field);
  if (!clean) return response('I didn’t catch the name. Try “Tell '+(actor.name==='Narrator' ? 'the narrator' : actor.name)+' my name is Arin.”');
  state.characterMemory ??= {facts:{}};
  state.characterMemory.facts[factKey(actor.name)] ??= {};
  state.characterMemory.facts[factKey(actor.name)][field]=clean;
  if (actor.name!=='Narrator') {
    state.characterMemory.lastPerson=actor.name;
    focusCharacter(state,actor.name);
  }
  return response(confirmation(actor.name,field,clean));
}
