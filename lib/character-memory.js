import {adventureNpcLocation} from './custom.js';
import {hollowContactPresent,hollowKeeperKnown} from './hollow-contacts.js';
import {shortFollowup} from './follow-up.js';
import {resourceField} from './stat-query.js';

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
export function roster(world,state) {
  if (world.id === 'h') {
    const characters = [{name:'Examiner Lin',aliases:['lin','examiner'],present:hollowContactPresent(world,state,'Examiner Lin')},
      {name:'Guard Jae',aliases:['jae'],present:hollowContactPresent(world,state,'Guard Jae')}];
    if (hollowKeeperKnown(state)) characters.push({name:'Wen Ruo',aliases:['wen','keeper','archivist'],present:hollowContactPresent(world,state,'Wen Ruo')});
    if (state.chapterTwo) characters.push({name:'Courier Mei',aliases:['mei','courier'],present:hollowContactPresent(world,state,'Courier Mei')},
      {name:'Marshal Sui',aliases:['sui','marshal'],present:hollowContactPresent(world,state,'Marshal Sui')});
    return characters;
  }
  return Object.values(world.npcs ?? {}).map(n => ({name:n.name,role:n.role,aliases:world.custom ? [...n.aliases,n.role,...(n.id==='ally'?['my companion','our companion']:[])] : n.aliases,present:adventureNpcLocation(world,state,n)===state.location}));
}
// Dialogue outside explicit recall may use only the current, unique speaker's
// own facts. Never borrow the narrator's or another character's memory.
export function speakerFacts(world,state,npc) {
  if(!world.custom || !npc || npc.name==='Narrator')return;
  const matches=roster(world,state).filter(n=>n.name===npc.name);
  if(matches.length!==1 || !matches[0].present)return;
  return state.characterMemory?.facts?.['actor:'+npc.name];
}
const labels = n => [n.name,...n.aliases].filter(Boolean).map(a=>plain(a).replace(/^the /,''));
const duplicateName = (people,actor) => actor && people.filter(n=>n.name===actor.name).length>1;
const memoryChoice = matches => 'Who do you mean? '+matches.map(n=>n.name+(n.role?' ('+n.role+')':'')).join(' or ')+
  '. Use a full name or a distinct role. No memory changed.';
const sameNameMemory = name => 'Two characters in this adventure share the name '+name+'. Their old memory keys cannot be distinguished safely, so I won’t read or change their personal facts. No memory changed.';
function customAddressee(people,state,address) {
  const match=address.match(/^(?:i (?:quietly )?)?(?:tell|say to|whisper to|whisper|ask|question|talk to|speak to|greet|say hello to|hello|hi|hey) (?:the )?(.+)$/);
  if(!match)return;
  const rest=match[1].trim();
  if(/^(?:him|her|them)(?: |$)/.test(rest)) {
    const focus=state.conversation?.person ?? state.characterMemory?.lastPerson;
    return {matches:people.filter(n=>n.name===focus && n.present),pronoun:true};
  }
  const leads=people.flatMap(npc=>labels(npc).filter(label=>rest===label||rest.startsWith(label+' ')).map(label=>({npc,label})))
    .sort((a,b)=>b.label.length-a.label.length);
  const longest=leads[0]?.label.length;
  return {matches:[...new Set(leads.filter(x=>x.label.length===longest).map(x=>x.npc))]};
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

const speechStart=/^(?:i (?:quietly )?)?(?:tell|say|whisper)\b/;
function directFact(prefix,field,actor) {
  const lead=plain(prefix).replace(/\s+that$/,'');
  if (!lead) return field==='name';
  if (/^(?:remember|(?:narrator|gm|out of character|ooc)(?: remember)?)$/.test(lead))
    return actor?.name==='Narrator';
  if (!speechStart.test(lead)) return false;
  const who=lead.replace(speechStart,'').trim().replace(/^to /,'').replace(/^the /,'').replace(/ remember$/,'');
  if (!who || /^(?:him|her|them)$/.test(who)) return true;
  const names=actor?.name==='Narrator' ? ['narrator','gm','out of character','ooc'] : [actor?.name,...(actor?.aliases ?? [])];
  return names.some(name=>name && plain(name).replace(/^the /,'')===who);
}

export function focusCharacter(state,name) {
  if (state.conversation?.person!==name || state.conversation?.topic?.startsWith('personal-memory:')) state.conversation={person:name};
}

// A new personal exchange is a different topic from the companion's
// earlier story advice. Keep only the field name in focus, not a copy of
// the private fact; follow-ups must read the current actor's own memory.
function focusMemory(world,state,name,field) {
  focusCharacter(state,name);
  if(world.custom) state.conversation={person:name,topic:'personal-memory:'+field};
}
// The cultivation story has its own live examination offers. Keep personal
// topic focus in the saved dialogue instead of replacing those offers.
const personalTopic=(world,state,result,name,field)=>world.id==='h'&&name!=='Narrator'
  ? {...result,dialogueContext:{story:'hollow-personal-memory',speaker:name,field,place:state.location}}
  : result;
function recentPersonalTopic(state,turns){
  for(let i=turns.length-1,n=0;i>=1&&n<5;i-=2,n++){
    const gm=turns[i],player=turns[i-1];
    if(gm?.who!=='gm'||player?.who!=='player')break;
    const tag=gm.dialogueContext;
    if(tag?.story==='hollow-personal-memory'&&tag.place===state.location)return tag;
    const q=player.text.normalize('NFKC').toLowerCase().replace(/[‘’]/g,"'").trim();
    if(!resourceField(q)&&!/^(?:(?:show|list|check|display) (?:me )?(?:my |the )?)?(?:stats|inventory|quests|quest log|character sheet)[.!? ]*$/.test(q))break;
  }
}
function personalFollowup(world,state,people,intent,turns) {
  if(!['question','dialogue','unclear'].includes(intent.type))return;
  let person,field,question=intent.text;
  if(world.custom){
    if(!shortFollowup(question))return;
    const context=state.conversation;
    person=context?.person;
    field=context?.topic?.startsWith('personal-memory:')&&context.topic.slice('personal-memory:'.length);
  }else if(world.id==='h'){
    if(intent.incompleteQuote||intent.deferred)return;
    const tag=recentPersonalTopic(state,turns);
    if(!tag)return;
    person=tag.speaker;field=tag.field;
    const named=question.match(/^ask (.+?) (why|what (?:does|did) (?:it|that) mean|what (?:it|that) means|(?:can|could) you explain (?:it|that))[.!? ]*$/);
    if(named&&!/^(?:him|her|them)$/.test(named[1])){
      const targets=people.filter(n=>labels(n).includes(plain(named[1]).replace(/^the /,'')));
      if(targets.length!==1||targets[0].name!==person)return;
      question=named[2];
    }
    if(!shortFollowup(question))return;
    const pronoun=/^ask (him|her)\b/.exec(intent.text)?.[1];
    if(pronoun==='her'&&person!=='Courier Mei'||pronoun==='him'&&person==='Courier Mei')
      return response('Do you mean '+person+'? Name the person you want to ask. No action taken.');
  }else return;
  if(!field || ![...Object.keys(slots),'summary','greeting'].includes(field))return;
  const matches=people.filter(n=>n.name===person);
  if(matches.length!==1 || !matches[0].present)return;
  const facts=state.characterMemory?.facts?.['actor:'+person];
  const fact=facts?.[field];
  let line;
  if(field==='goal' && fact)line='I know your aim is to '+fact+'. Remembering it is not the same as completing it. We still have to work through the chapter.';
  else if(field==='name' && fact)line='I know you as '+fact+' because you told me that name. I can call you something else if you ask.';
  else if(field==='promise' && fact)line='I remember you promised to '+fact+'. It is your promise to keep; I cannot fulfill it for you.';
  else if(field==='concern' && fact)line='I remember you were worried about '+fact+'. If that changes, tell me.';
  else if(field==='summary' || field==='greeting')line='I can remember the personal facts you share with me. Tell me what you want to discuss next.';
  else line='You haven’t shared that '+field+' with me, or it has been forgotten. You can tell me directly if you want.';
  return personalTopic(world,state,response(sayAs(person,line)),person,field);
}

function forgetPersonalFact(world,state,people,intent) {
  const {text,deferred,incompleteQuote}=intent;
  const addressed=/^(?:tell|ask) (.+?) to forget my (name|goal|promise|concern)[.!? ]*$/.exec(text);
  const narrator=/^(?:narrator|gm),? forget my (name|goal|promise|concern)[.!? ]*$/.exec(text);
  if (!addressed && !narrator) return;
  if (deferred || incompleteQuote || text.includes('?'))
    return response('Nothing changed. To remove one remembered fact, ask the character directly in a message on its own.');
  const target=addressed ? plain(addressed[1]).replace(/^the /,'') : 'narrator';
  const field=addressed?.[2] ?? narrator[1];
  const matches=target==='narrator'||target==='gm' ? [{name:'Narrator',present:true}] :
    people.filter(n=>labels(n).includes(target));
  if(matches.length>1)return response(memoryChoice(matches));
  if (matches.length!==1)
    return response('Nothing changed. Name one character by their full name, or ask the narrator to forget its own note.');
  const {name,present}=matches[0];
  if(duplicateName(people,matches[0]))return response(sameNameMemory(name));
  if (!present) return response(name+' isn’t here. Nothing changed.');
  const key='actor:'+name, facts=state.characterMemory?.facts?.[key];
  if (!facts?.[field]) return response(name+' has no saved '+field+' for you. Nothing changed.');
  delete facts[field];
  if (!Object.keys(facts).length) delete state.characterMemory.facts[key];
  if(world.custom && name!=='Narrator') focusMemory(world,state,name,field);
  const owner=name==='Narrator' ? 'the narrator’s' : name+'’s';
  return personalTopic(world,state,response('I removed your '+field+' from '+owner+' character memory. The story transcript and everyone else’s memory are unchanged.'),name,field);
}

export function rememberOrRecall(world,state,intent,turns=[]) {
  const {type,text,raw,incompleteQuote}=intent;
  if (['restart','stats','help','advice'].includes(type)) return;
  const people=roster(world,state), here=people.filter(n=>n.present);
  const clarification=personalFollowup(world,state,people,intent,turns);
  if(clarification)return clarification;
  const forgotten=forgetPersonalFact(world,state,people,intent);
  if (forgotten) return forgotten;
  // For “tell Jae my goal is to help Lin”, the goal is content, not an addressee.
  const address=plain(text).split(/\b(?:my (?:real |actual )?name is|call me|my goal is|i promise to|i(?: m| am) worried about)\b/,1)[0];
  const named=people.flatMap(n=>[n.name,...n.aliases].filter(a=>has(address,a))
    .map(a=>({npc:n,index:(' '+address+' ').indexOf(' '+plain(a)+' ')})))
    .sort((a,b)=>a.index-b.index)[0]?.npc;

  // Only an explicit address selects the narrator; a name inside the fact is content.
  const own = /^(?:(?:(?:i (?:quietly )?)?(?:ask|tell|say to|whisper to) (?:the )?)?(?:narrator|gm|out of character|ooc)\b|remember(?: that)?\s+)/.test(text);
  const factKey = name => 'actor:' + name;
  const focus = here.find(n => n.name===(state.conversation?.person ?? state.characterMemory?.lastPerson));
  const addressed = world.custom && !own ? customAddressee(people,state,address) : undefined;
  const actor = own ? {name:'Narrator',present:true} : addressed ? (addressed.matches.length===1 ? addressed.matches[0] : undefined) :
    named ?? focus ?? (here.length===1 ? here[0] : undefined);
  const short = raw.normalize('NFKC').replace(/\s+/g,' ').trim();
  const capture = [
    ['name',/\b(?:my (?:real |actual )?name is(?: actually)?|call me)\s+([^?]+)$/i],
    ['goal',/\bmy goal is(?: to)?\s+([^?]+)$/i],
    ['promise',/\bi promise to\s+([^?]+)$/i],
    ['concern',/\bi(?:['’]m| am) worried about\s+([^?]+)$/i],
  ].map(([k,re])=>[k,short.match(re)]).filter(([,match])=>match)
    .sort((a,b)=>a[1].index-b[1].index)[0];
  const prefix=capture ? short.slice(0,capture[1].index).trimEnd() : '';
  const deliberate = capture && directFact(prefix,capture[0],actor);
  const promiseRecall = /\b(?:what (?:did i promise|i promised)|(?:remember|recall) my promise)\b/.test(text);
  const concernRecall = /\b(?:what (?:(?:was|am) i worried about|i (?:was|am) worried about)|(?:remember|recall) my concern)\b/.test(text);
  const ask = promiseRecall || concernRecall || /\b(?:what(?:'s| is) my name|what my (?:name|goal) is|(?:if|whether) my name is|do you remember my (?:name|goal)|remember what i (?:said|told|promised)|what did i (?:tell|say|promise)|what i (?:told|said|promised)|what do (?:you|they|he|she) remember|recall my (?:name|goal|promise)|do you remember me)\b/.test(text);
  const canSave = deliberate && !incompleteQuote && !short.includes('?');
  const greeting=type==='dialogue' && /^(?:hello|hi|hey|greet|talk to|speak to|say hello)(?:\b|$)/.test(text) &&
    !/\b(?:about|why|what|how|ask|explain|evidence|bell|test|root|prism)\b/.test(text);
  if(world.custom && (capture || ask || greeting)) {
    if(addressed?.matches.length>1)return response(memoryChoice(addressed.matches));
    if(addressed && !addressed.matches.length && (capture || ask))
      return response('Who do you want to address? Name a character or use their role. No memory changed.');
    if(actor && actor.name!=='Narrator' && duplicateName(people,actor))
      return response(sameNameMemory(actor.name));
  }
  // A reported statement may contain first-person words without being the player's fact.
  if (capture && !deliberate && speechStart.test(plain(prefix)) &&
      /\b(?:said|told|asked|promised|wrote|claims?|says|tells|thinks)\b/.test(plain(prefix)))
    return response('I heard that as someone else’s words, not a fact about you. Your memory is unchanged.');
  // A distinct authored promise still goes through the chapter resolver and can change its plot.
  if (actor?.name==='Courier Mei' && capture?.[0]==='promise' && /\b(?:keep|protect)\b/i.test(short) && /\b(?:safe|secret|her)\b/i.test(short)) return;
  if (!canSave && !ask) {
    if (!actor?.present || actor.name==='Narrator' || type!=='dialogue') return;
    if (!/^(?:hello|hi|hey|greet|talk to|speak to|say hello)(?:\b|$)/.test(text)) return;
    // Only simple greetings; a topic directed at somebody still goes to the scene.
    if (/\b(?:about|why|what|how|ask|explain|evidence|bell|test|root|prism)\b/.test(text)) return;
    const n = state.characterMemory?.facts?.[factKey(actor.name)]?.name;
    if (n) {
      focusMemory(world,state,actor.name,'greeting');
      return personalTopic(world,state,response(sayAs(actor.name,'Good to see you again, '+n+'. What’s on your mind?')),actor.name,'greeting');
    }
    return;
  }
  if (!actor) {
    if (canSave && !here.length) return response('No one here heard that. Say it to a character in the scene, or start with “Narrator, remember that…” to keep it as your own story note.');
    if (here.length > 1) return response('Who should hear that? '+here.map(x=>x.name).join(' and ')+' are here.');
    return response('No one in this scene can answer that. Ask the narrator or find the character you told.');
  }
  if (!actor.present) return response(actor.name+' isn’t here to hear you. Find them before sharing that.');
  if (ask && !canSave) {
    const facts=state.characterMemory?.facts?.[factKey(actor.name)];
    const field = promiseRecall ? 'promise' : concernRecall ? 'concern' :
      /\bmy name\b/.test(text) ? 'name' : /\bmy goal\b/.test(text) ? 'goal' : null;
    if (actor.name!=='Narrator') focusMemory(world,state,actor.name,field ?? 'summary');
    if (field) {
      const found=facts?.[field];
      let message;
      if (field==='promise') message=found ? 'You promised to '+found+'.' : 'You haven’t told me about a promise yet.';
      else if (field==='concern') message=found ? 'You told me you were worried about '+found+'.' : 'You haven’t told me what you’re worried about.';
      else message=found ? (field==='name' ? 'You told me your name is '+found+'.' : 'I remember your goal: '+found+'.') :
        'You haven’t told me your '+field+' yet.';
      return personalTopic(world,state,response(actor.name==='Narrator' ? message : sayAs(actor.name,message)),actor.name,field);
    }
    const items=factsLines(facts);
    return personalTopic(world,state,response(items.length ? '**'+actor.name+' remembers**\n\n'+items.map(i=>'• '+i).join('\n') :
      (actor.name==='Narrator' ? 'There are no personal facts in your story memory yet.' : sayAs(actor.name,'You haven’t told me anything to remember yet.'))),actor.name,'summary');
  }
  const [field,match]=capture;
  const opener=short.slice(0,match.index).trimEnd().at(-1);
  const closer={'"':'"', '“':'”', "'":"'", '‘':'’'}[opener];
  const value=match[1].trim().replace(/[!?.,]+$/u,'').trim();
  const fact=closer && value.endsWith(closer) ? value.slice(0,-1) : value;
  const clean=normalizedValue(fact,field);
  if (field==='name' && (/^(?:not|never|maybe|perhaps|probably|possibly|might)\b/i.test(clean) || /\s(?:if|unless|or)\s/i.test(clean)))
    return response('I won’t change your name from that. If you want me to use a different name, tell me what to call you.');
  if (!clean) return response('I didn’t catch the name. Try “Tell '+(actor.name==='Narrator' ? 'the narrator' : actor.name)+' my name is Arin.”');
  state.characterMemory ??= {facts:{}};
  state.characterMemory.facts[factKey(actor.name)] ??= {};
  state.characterMemory.facts[factKey(actor.name)][field]=clean;
  if (actor.name!=='Narrator') {
    state.characterMemory.lastPerson=actor.name;
    focusMemory(world,state,actor.name,field);
  }
  return personalTopic(world,state,response(confirmation(actor.name,field,clean)),actor.name,field);
}
