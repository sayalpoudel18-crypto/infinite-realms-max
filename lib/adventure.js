import {isGoalQuestion} from './goal-query.js';
import {horrorExitChoices,resolveHorrorExit,horrorExitEnding} from './horror-exit.js';
import {mysteryReceiptChoices,resolveMysteryReceipt,mysteryReceiptEnding} from './mystery-case-notes.js';
import {shrineWarningChoices,resolveShrineWarning,shrineWarningEnding} from './shrine-warning.js';
import {shopWorkChoices,resolveShopWork,shopWorkEnding} from './shop-work.js';
import {orionSystemsChoices} from './orion-systems.js';
import {resolveNeonMemo,neonMemoChoices,neonMemoEnding} from './neon-recorder.js';
import {resolveContractCopy,contractCopyChoices,contractCopyEnding} from './villainess-contract.js';
import {resolveAfterfallMeal,afterfallMealChoices} from './afterfall-meal.js';
import {reviewFantasyMagic,fantasyMagicChoices,fantasyMagicEnding} from './fantasy-magic.js';
import {reviewKeepsake,keepsakeChoices} from './creator-keepsake.js';
import {reviewOrchardStory,orchardChoices} from './orchard-story.js';
import {reviewFestivalStory,festivalChoices,festivalRehearsalEnding,festivalApologyEnding} from './festival-story.js';
import {reviewSpireStory,spireChoices,spireSlingEnding} from './spire-story.js';
import {supplyDescription} from '../public/custom-setup.js';
import {reviewAldmereStory,aldmereChoices,aldmereNameEnding} from './aldmere-story.js';
import {reviewRosethornStory} from './rosethorn-story.js';
import {reviewBlackwoodStory} from './blackwood-story.js';
import {reviewIronGateStory} from './iron-gate-story.js';
import {reviewHarborStory} from './harbor-story.js';
import {reviewAuroraStory,auroraSpeakerChoices,auroraSpeakerEnding} from './aurora-story.js';
import {afterfallSalvageChoices,resolveAfterfallSalvage} from './afterfall-salvage.js';
import {lanternServingChoices,resolveLanternService,lanternFinaleText} from './lantern-service.js';
import {farmPreparationChoices,resolveFarmPreparation,farmPreparationEnding} from './farm-preparation.js';
import {reviewBargainJournal} from './bargain-journal.js';
import {resolveCustomTiming} from './custom-timing.js';
import {commandHint,availableTravel} from './command-hint.js';
import {presetClueTag,presetRecordTag,resolvePresetClueContext} from './preset-clue-context.js';
import {resolveResourceQuery,statLines} from './stat-query.js';
import {adventureRestChoices,resolveAdventureRest} from './recovery.js';
import {resolveInventory} from './inventory-query.js';
import {courtWitnessChoices,courtWitnessOffer,reviewHeianStory,resolveCourtWitness,courtWitnessEnding} from './court-witness.js';
import {shopStockChoices,shopStockOffer,resolveShopStock,shopStockFinaleText} from './shop-stock.js';
import {guardianPlanChoices,guardianPlanOffer,resolveGuardianPlan,guardianFinaleText,guardianCaseRecord,reviewGuardianCase} from './guardian-plan.js';
import {actionTrainingChoices,resolveActionTraining,actionTrainingEnding,actionRankFinding,generatedActionRank,actionCaseRecord,reviewActionCase} from './action-training.js';
import {isekaiGuildChoices,resolveIsekaiGuild,isekaiGuildEnding,isekaiGateRecord,reviewIsekaiGate} from './isekai-guild.js';
import {generatedWorld,generatedEndingChoice,generatedFinaleChoices,generatedFinaleDialogue,generatedFinaleArrival} from './generated-finale.js';
import {romanceRelationshipChoices,resolveRomanceRelationship,romanceRelationshipEnding,reviewRomanceCase} from './romance-relationship.js';
import {horrorPreparationChoices,resolveHorrorPreparation,horrorPreparationEnding,horrorPreparationOffer} from './horror-preparation.js';
import {mysteryPlanChoices,resolveMysteryPlan,mysteryPlanEnding,mysteryPlanOffer} from './mystery-witness-plan.js';
import {scifiPlanChoices,resolveScifiPlan,scifiPlanEnding,scifiPlanOffer} from './scifi-evidence-plan.js';
import {fantasyTestimonyChoices,resolveFantasyTestimony,fantasyTestimonyEnding} from './fantasy-testimony.js';
import {pineChoices,reviewPineStory,resolvePinePlan,pineEnding} from './hollow-pine-plan.js';
import {ironGateChoices,resolveIronGateRetest,resolveIronGateRank,ironGateEnding,ironGateRank} from './iron-gate-retest.js';
import {rivalDialogue} from './rival-dialogue.js';
import {shortFollowup} from './follow-up.js';
import {blackwoodChoices,resolveBlackwoodSupport,blackwoodEnding} from './blackwood-support.js';
import {mapleChoices,resolveMapleSupport,mapleEnding} from './maple-support.js';
import {travelStart,stopName,backtrack,askPreviousStop,previousStop,noPreviousStop} from './travel.js';
import {adventureNpcLocation,revisedPresetScene,customGoalProgress} from './custom.js';
import {focusCharacter,speakerFacts} from './character-memory.js';
import {orionEndingChoice,resolveOrionDialogue,orionChoices,orionEnding} from './orion-dialogue.js';
import {towerCullChoices,resolveTowerCull,towerCullEnding} from './tower-cull.js';
import {towerOpening,towerChoices,resolveTowerOpening,towerEnding,towerEndingChoice,towerStairsTarget} from './tower-opening.js';
import {neonOpening,neonChoices,resolveNeonOpening,neonEnding,neonEndingChoice} from './neon-opening.js';
import {afterfallOpening,afterfallChoices,resolveAfterfallOpening,afterfallEnding,afterfallEndingChoice} from './afterfall-opening.js';
import {villainessOpening,villainessChoices,villainessDescription,resolveVillainess,villainessEnding,villainessEndingChoice} from './villainess-opening.js';

const known = state => state.clues.length;
const nextClue = (world, state) => world.authored
  ? Object.values(world.clues).find(c => !state.discovered.includes(c.id) && c.requires.every(id => state.discovered.includes(id)))
  : Object.values(world.clues)[known(state)];
const sourceFor = (world, clue) => Object.values(world.npcs).find(n => n.topics.some(t => t.gives === clue.id));
// The default companion greeting is the only generated idle line that
// addresses the hero by name. Do not rewrite authored dialogue or records.
function idleNarration(world,state,npc) {
  const line=npc.idle[known(state) % npc.idle.length];
  const template=npc.name+' nods. “I am with you, '+world.playerName+'. Where to next?”';
  if(world.custom && npc.id==='ally' && line===template) {
    const remembered=speakerFacts(world,state,npc)?.name;
    if(remembered)return npc.name+' nods. “I am with you, '+remembered+'. Where to next?”';
  }
  return line;
}
const namesHere = (world, state) => Object.values(world.npcs).filter(n => adventureNpcLocation(world, state, n) === state.location);
const place = (world, id) => world.locations[id].name;
const say = narration => ({narration, resolved: false});
const act = narration => ({narration, resolved: true});
const plain = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const has = (text, value) => Boolean(plain(value)) && (' ' + plain(text) + ' ').includes(' ' + plain(value) + ' ');

const scenePeek = /^(?:look(?: around| about)?|observe|survey(?: the (?:room|area|scene))?|what (?:can|do) i see(?: here| around me)?|describe (?:the |this )?(?:room|place|scene|area)|describe my surroundings)[.!? ]*$/;
const mapRequest = /^(?:(?:show|open|read|check) (?:me )?(?:the |my )?map|map|where (?:else )?(?:can|could) i go|what places can i visit)[.!? ]*$/;
const lastFindRequest = /^(?:what did (?:i|we) (?:just |last )(?:find|learn|discover)|(?:(?:show|remind) me (?:of |about )?|review |recall )(?:my |our |the )?(?:last|latest|most recent) clue)[.!? ]*$/;
const recapRequest = /^(?:catch me up|recap(?: the (?:story|case|adventure))?|(?:give me )?(?:a |the )?recap|remind me what happened|what(?:'s| has) happened so far)[.!? ]*$/;
const directions = /^(?:how (?:can|do) i (?:get|go|travel|walk) to|where is|where's|where (?:can|do) i find) (.+)$/;
const personDirections=/^(?:where (?:is|are)|where's|where (?:can|do) i find|how (?:can|do) i (?:get|go|travel|walk) to) (.+)$/;
const destination = (world, name) => {
  const target = stopName(name);
  return Object.keys(world.locations).find(id => [world.locations[id].name,...world.locations[id].aliases]
    .some(alias => stopName(alias) === target));
};

// A completed adventure may be reviewed, but its timeline cannot advance.
export function adventureMap(world,state) {
  const places=Object.keys(world.locations);
  const prior=previousStop(state,world.start,places);
  return {current:place(world,state.location),previous:prior ? place(world,prior) : null,
    destinations:places.filter(id=>id!==state.location).map(id=>({
      name:place(world,id),command:'Go to '+place(world,id),
      blockedBy:state.ending?'This adventure has ended. Start a separate game to travel again.':''
    }))};
}
// Resolve exact character names/aliases using the same current presence as dialogue.
function personTarget(contacts,state,label) {
  const word=stopName(label).replace(/^(?:my|our) /,'');
  if (/^(?:he|she|they|him|her|them)$/.test(word)) {
    const focused=contacts.filter(n=>n.name===state.conversation?.person);
    return {matches:focused,pronoun:true};
  }
  return {matches:contacts.filter(n=>[n.name,n.role,...n.aliases].some(a=>stopName(a)===word)),pronoun:false};
}
const personChoice = matches => 'Who do you mean? '+matches.map(n=>n.name+' ('+n.role+')').join(' or ')+'. Use a name or role. No action taken.';
// A verb or a location in the background is not the object being searched.
const searchVerb = /^(?:try to +)?(?:find out|investigate|inspect|search|study|examine|look|observe|check|compare|review|listen|read|scan|trace|test)\b\s*/;
const genericSearchTags = new Set(['investigate','inspect','search','study','examine','look','observe','check','compare','review','listen','read','scan','trace','test','find','ask','talk']);
function clueTarget(text,clue,custom) {
  if (plain(text)===plain(clue.prompt)) return true;
  const subject=text.replace(searchVerb,'').replace(/^(?:at|for|through|over|around|into|to|under|behind|beneath)\s+/,'');
  const object=subject.split(/\s+(?:in|at|on|near|inside|around|while)\s+/)[0].trim();
  if (custom && /^(?:my|our|your)\b/.test(object)) return false;
  return clue.tags.some(tag=>!genericSearchTags.has(tag) && has(object,tag));
}
// Display and replay the record actually earned, never the current template's
// replacement wording. Some older presets were rewritten, so an unmatched
// saved clue receives a neutral label rather than borrowing a new title.
export function recordedClues(world,state) {
  const definitions=Object.values(world.clues);
  return state.clues.map((text,i)=>{
    const candidate=world.authored?world.clues[state.discovered[i]]:definitions[i];
    const def=candidate?.text===text?candidate:null;
    return {number:i+1,title:def?.title??'Original record',text,
      ...(def?{tags:def.tags,prompt:def.prompt}:{})};
  });
}
const withoutArticle=value=>plain(value).replace(/^(?:the|a|an|my|our) /,'');
const recordHeading=record=>'Clue '+record.number+' — '+record.title;
const recordText=record=>'**'+recordHeading(record)+'**\n\n'+record.text;
function singleRecord(world,state,record) {
  const result=say(recordText(record)+'\n\nNo time spent.');
  const dialogueContext=presetRecordTag(world,state,record.number-1);
  return dialogueContext?{...result,dialogueContext}:result;
}
const reviewRequest=/^(?:review(?:\s+(.+))?|recall\s+(.+)|remind me (?:about|of)\s+(.+)|what did (?:i|we) (?:learn|find|discover) (?:about|from)\s+(.+))$/;
function reviewEvidence(world,state,intent) {
  if(!['action','question','unclear','advice'].includes(intent.type)||lastFindRequest.test(intent.text))return;
  const match=reviewRequest.exec(plain(intent.text));
  if(!match)return;
  const target=withoutArticle((match[1]??match[2]??match[3]??match[4]??'').replace(/^(?:my |our |the )?clue (?:about|from|on) /,''));
  const records=recordedClues(world,state);
  const noTime=' No time spent.';
  const indexList=records.length?'Recorded clues:\n'+records.map(r=>'• '+recordHeading(r)).join('\n'):'You have not collected evidence yet.';
  if(!target||/^(?:all )?(?:(?:my|our|the) )?(?:clues|evidence|journal|records)$/.test(target))return say(records.length?
    '**Evidence you have found**\n\n'+records.map(recordText).join('\n\n')+'\n\n'+noTime:indexList+noTime);
  const number=/^(?:clue|record|evidence) (?:number )?(\d+)$/.exec(target);
  if(number){
    const record=records[Number(number[1])-1];
    return record?singleRecord(world,state,record):say('That clue has not been recorded.\n\n'+indexList+noTime);
  }
  const exact=records.filter(r=>r.title!=='Original record'&&withoutArticle(r.title)===target);
  const matching=exact.length?exact:records.filter(r=>{
    // Only exact tags, actual recorded words and a real physical prompt object
    // qualify. A single shared word in a long unrelated phrase isn't a match.
    const object=r.prompt&&withoutArticle(r.prompt.replace(searchVerb,'').replace(/^(?:at|for|through|over|around|into|to|under|behind|beneath)\s+/,'').split(/\s+(?:in|at|on|near|inside|around|while)\s+/)[0]);
    return (r.tags??[]).some(tag=>!genericSearchTags.has(tag)&&plain(tag)===target)||
      object===target||has(r.text,target);
  });
  if(matching.length===1)return singleRecord(world,state,matching[0]);
  if(matching.length>1)return say('Which recorded clue do you mean?\n'+matching.map(r=>'• '+recordHeading(r)).join('\n')+'\nSay “Review clue” followed by its number.'+noTime);
  return say('There is no recorded clue matching that yet.\n\n'+indexList+noTime);
}
const conditionalInvestigation = /\b(?:only if|unless|if (?:i|we|you|it)|(?:after|once|when|before|as soon as) (?:i|we|you|it|resting|sleeping|recovering)|maybe)\b/;

// A person mentioned inside a question is not the one being asked.
function dialogueAddress(contacts,state,text,custom=false) {
  const opening = plain(text).match(/^(?:try to )?(ask|question|talk to|speak to|tell|say to|whisper to|greet|wave to|say hello to|hello|hi|hey|show|thank) (?:the )?(.+)$/);
  if (!opening) return;
  const [,verb,rest]=opening;
  const pronoun=rest.match(/^(?:him|her|them)(?: (.*))?$/);
  if (pronoun) {
    const topic = pronoun[1] ?? '';
    if (/^(?:and|or) /.test(topic)) return {verb,topic:''};
    return {verb,npc:contacts.find(n=>n.name===state.conversation?.person),topic};
  }
  const leads = contacts.flatMap(npc => [npc.name,...npc.aliases,...(custom && npc.id==='ally'?['my companion','our companion','your companion']:[])].map(plain)
    .filter(label=>label && (rest===label || rest.startsWith(label+' ')))
    .map(label=>({npc,label}))).sort((a,b)=>b.label.length-a.label.length);
  if (!leads.length || leads.some(entry=>entry.label===leads[0].label && entry.npc!==leads[0].npc))
    return {verb,topic:''};
  const topic=rest.slice(leads[0].label.length).trim();
  if (/^(?:and|or) /.test(topic)) return {verb,topic:''};
  return {verb,npc:leads[0].npc,topic};
}

// Plain interview questions can advance the current witness lead. Never pick a
// witness from a name mentioned inside a question, or infer one without focus.
const interviewTopic=/^(?:what (?:do (?:you|they) know|does (?:he|she) know|did (?:you|they|he|she) (?:see|hear|notice)|(?:you|they) (?:know|saw|heard|noticed)|(?:he|she) (?:knows|saw|heard|noticed))|what happened|if (?:you|they|he|she) saw anything)$/;
const directInterview=/^(?:what do you know|what did you (?:see|hear|notice))$/;
function interviewSpeaker(world,state,contacts,address,text,type) {
  if(!world.custom || state.ending)return;
  if(address) {
    if(type==='dialogue' && /^(?:ask|question|talk to|speak to)$/.test(address.verb) &&
      interviewTopic.test(address.topic) && address.npc &&
      contacts.filter(n=>n.name===address.npc.name).length===1)return address.npc;
    return;
  }
  if(type!=='question' || !directInterview.test(plain(text)))return;
  const focused=contacts.filter(n=>n.name===state.conversation?.person);
  if(focused.length===1 && adventureNpcLocation(world,state,focused[0])===state.location)return focused[0];
}

// Read back only a clue this witness already gave, including its original text in older saves.
function customWitnessRecall(world,state,contacts,address,text,type) {
  const short=shortFollowup(text);
  if (!world.custom || state.ending || !['question','dialogue','unclear'].includes(type)) return;
  if (address && !/^(?:ask|question|talk to|speak to)$/.test(address.verb)) return;
  const speaker=address?.npc ?? ((short || !address && type==='question')
    ? contacts.find(n=>n.name===state.conversation?.person) : undefined);
  if (!speaker?.topics.length) return;
  const words=address?.topic ?? plain(text);
  const reason=short==='reason'||/^(?:why|why did you (?:keep quiet|not tell anyone|wait|stay silent)|why didn t you (?:tell anyone|say anything|speak up)|why are you (?:afraid|worried))$/.test(words);
  const readback=short==='clarify'||(interviewSpeaker(world,state,contacts,address,text,type)===speaker)||/^(?:what (?:did (?:you|they|he|she) (?:see|say|hear)|(?:they|he|she) (?:saw|said|heard)|happened)|can you repeat (?:that|what you said)|can you remind me what you (?:saw|heard|said)|tell me again|about that)$/.test(words);
  const evidence = Object.values(world.clues);
  const noted = speaker.topics.map(topic=>{
    const index = evidence.findIndex(item => item.id === topic.gives);
    return {topic,clue:evidence[index],text:index>=0 ? state.clues[index] : null};
  }).reverse().find(item=>item.text &&
    (reason || readback || (address && /^about /.test(words) && item.clue.tags.some(tag=>has(words,tag)))));
  if (!noted) return;
  const there = adventureNpcLocation(world,state,speaker);
  if (there!==state.location) return say(speaker.name+' is at '+place(world,there)+'.');
  focusCharacter(state,speaker.name);
  // An actual question about evidence changes the subject; a subsequent
  // “why?” must not inherit an older safety or testimony conversation.
  delete state.conversation.topic;
  // Do not substitute a revised clue or a new motive for what an older save actually heard.
  if (reason && noted.text===noted.clue.text && noted.topic.why) return say(noted.topic.why);
  return say('**What '+speaker.name+' told you**\n\n'+noted.text);
}

export function startAdventure(world) {
  return {
    state: {turn: 0, location: world.start, clues: [], timeline: [], memory: [],
      ...(world.authored ? {storyModel: 'authored-v1', discovered: [], sceneEvents: []} : {}),
      stats: {hp: 100, hpMax: 100, energy: 100, energyMax: 100, qi: 20, qiMax: 100, xp: 0, gold: 50, reputation: 0,...world.startingResources},
      progression: {realm: world.authored ? 'Adventurer' : 'Investigator', level: 1, stage: 1},
      quests: [{title: 'The opening mystery', description: world.premise, status: 'active'}],
      inventory: world.startInventory.map(i => ({name: i.name, qty: i.qty})),
      relationships: Object.values(world.npcs).filter(n => n.id !== 'vil').map(n => ({name: n.name, trust: 0})),
      npcKnowledge: {}, factions: Object.values(world.factions ?? {}).map(name => ({name, standing: 0}))},
    hidden: {truth: world.truth.reveal},
    turns: [{who: 'gm', text: towerOpening(world) ?? neonOpening(world) ?? afterfallOpening(world) ?? villainessOpening(world) ?? world.premise + '\n\n' + world.locations[world.start].desc}],
    createdAt: new Date().toISOString(),
  };
}

export function adventureOptions(world, state) {
  if (state.ending) return ['Show my clues', 'Show my stats',...(isekaiGateRecord(world,state)?['Review the gate record']:[]),...(actionCaseRecord(world,state)?['Review the hunter case']:[]),...(guardianCaseRecord(world,state)?['Review the guardian case']:[]),...lanternServingChoices(world,state),...farmPreparationChoices(world,state),...afterfallSalvageChoices(world,state),...neonMemoChoices(world,state),...towerCullChoices(world,state),...orionSystemsChoices(world,state),...shopWorkChoices(world,state),...shrineWarningChoices(world,state),...mysteryReceiptChoices(world,state),...horrorExitChoices(world,state)];
  const clue = nextClue(world, state);
  const companionChoice = world.companionScene ? [world.companionScene.prompt] : [];
  const revisedChoice=revisedPresetScene(world,state)?['Review updated scene']:[];
  if (!clue) {
    const next = world.finale.options.map(o => !o.at || o.at === state.location ? o.message : 'Go to ' + place(world, o.at));
    return [...new Set([...next,...towerCullChoices(world,state),...neonMemoChoices(world,state),...afterfallChoices(world,state),...afterfallMealChoices(world,state),...afterfallSalvageChoices(world,state),...villainessChoices(world,state),...contractCopyChoices(world,state),...orionChoices(world,state),...pineChoices(world,state),...fantasyTestimonyChoices(world,state),...fantasyMagicChoices(world,state),...scifiPlanChoices(world,state),...horrorPreparationChoices(world,state),...horrorExitChoices(world,state),...mysteryPlanChoices(world,state),...mysteryReceiptChoices(world,state),...romanceRelationshipChoices(world,state),...isekaiGuildChoices(world,state),...actionTrainingChoices(world,state),...guardianPlanChoices(world,state),...shrineWarningChoices(world,state),...shopStockChoices(world,state),...shopWorkChoices(world,state),...lanternServingChoices(world,state),...farmPreparationChoices(world,state),...courtWitnessChoices(world,state),...generatedFinaleChoices(world,state),...auroraSpeakerChoices(world,state),...aldmereChoices(world,state),...spireChoices(world,state),...festivalChoices(world,state),...orchardChoices(world,state),...adventureRestChoices(state),...revisedChoice,...companionChoice,...keepsakeChoices(world,state)])];
  }
  const choices = [state.location === clue.at ? clue.prompt : 'Go to ' + place(world, clue.at)];
  const npc = namesHere(world, state).find(n => n.id !== 'vil');
  if (npc && !choices[0].includes(npc.name)) choices.push('Greet ' + npc.name);
  choices.push(...towerChoices(world,state),...towerCullChoices(world,state),...neonChoices(world,state),...neonMemoChoices(world,state),...afterfallChoices(world,state),...afterfallMealChoices(world,state),...afterfallSalvageChoices(world,state),...villainessChoices(world,state),...contractCopyChoices(world,state),...orionChoices(world,state),...mapleChoices(world,state),...spireChoices(world,state),...festivalChoices(world,state),...orchardChoices(world,state),...blackwoodChoices(world,state),...ironGateChoices(world,state),...fantasyTestimonyChoices(world,state),...fantasyMagicChoices(world,state),...scifiPlanChoices(world,state),...horrorPreparationChoices(world,state),...horrorExitChoices(world,state),...mysteryPlanChoices(world,state),...mysteryReceiptChoices(world,state),...romanceRelationshipChoices(world,state),...isekaiGuildChoices(world,state),...actionTrainingChoices(world,state),...guardianPlanChoices(world,state),...shrineWarningChoices(world,state),...shopStockChoices(world,state),...shopWorkChoices(world,state),...lanternServingChoices(world,state),...farmPreparationChoices(world,state),...courtWitnessChoices(world,state),...adventureRestChoices(state),...revisedChoice,...companionChoice,...keepsakeChoices(world,state),'Show my clues');
  if (world.custom && adventureNpcLocation(world,state,world.npcs.vil)===state.location)
    choices.push('Talk to '+world.npcs.vil.name);
  return choices;
}

export function resolveAdventure(world, session, intent) {
  const {state} = session;
  const timing=resolveCustomTiming(world,state,intent);
  if(timing)return timing;
  const resource=resolveResourceQuery(world,state,intent);
  if(resource)return resource;
  const {type, text, action} = intent;
  const contextualClue=resolvePresetClueContext(world,state,intent,session.turns);
  if(contextualClue)return contextualClue;
  const clue = nextClue(world, state);
  const move = narration => {
    if (!world.authored || state.ending) return act(narration);
    for (const event of world.events) {
      if (event.turn <= state.turn + 1 && !state.sceneEvents.includes(event.id)) {
        state.sceneEvents.push(event.id);
        narration += '\n\n' + event.text;
      }
    }
    return act(narration);
  };
  const recovery=resolveAdventureRest(state,intent,move);
  if(recovery)return recovery;
  const contacts = Object.values(world.npcs).filter(n => world.custom || n.id !== 'vil').sort((a, b) => b.name.length - a.name.length);
  const address = world.custom || world.id === 't' ? dialogueAddress(contacts,state,text,world.custom) : undefined;
  const revised=revisedPresetScene(world,state);
  const personal=customGoalProgress(world,state);
  const personalObjective=()=> '**Chapter objective**: '+personal.chapter+'.\n'+personal.status+' ('+personal.found+'/'+personal.total+' clues).'+
    (state.ending?' Ending: '+state.ending.title+'.':' Next: “'+adventureOptions(world,state)[0]+'”.')+
    '\n\n**Personal aim**: '+personal.personal+'. '+personal.note;
  const objective=()=>personal?personalObjective():revised?'Current story: '+revised.objective:state.quests[0].description;
  if(isGoalQuestion(intent)){
    const next=state.ending||personal?null:adventureOptions(world,state)[0];
    return say('**Current objective**\n\n'+objective()+(next?'\n\nNext available action: “'+next+'”.':'')+'\n\nNo time passed.');
  }
  if (/^(?:review (?:the )?updated scene|what (?:changed|has changed) (?:in my |in the )?story|(?:show|explain) (?:the )?story update)[.!? ]*$/.test(text)) {
    if(!revised)return say('There is no updated scene to review for this playthrough. No action taken.');
    const parts=['**Updated scene — same saved progress**',revised.message];
    if(revised.opening)parts.push('**Revised opening**\n'+revised.opening);
    if(revised.clues.length)parts.push('**Revised wording for clues you already found**\n'+
      revised.clues.map(c=>'• '+c.title+': '+c.text).join('\n'));
    parts.push('Your journal still contains the original records. Next: “'+adventureOptions(world,state)[0]+'”. No action taken.');
    return say(parts.join('\n\n'));
  }
  if(/^\s*(?:(?:recall|review|show) (?:me )?(?:my |the )?opening scene|what (?:was|is) (?:my |the )?opening scene)[.!? ]*$/.test(text) && world.custom && !intent.deferred && !intent.incompleteQuote)
    return say(world.openingScene?'**Your opening scene**\n\n'+world.openingScene+'\n\nThis is your creator-written story setup, not new evidence. No action taken.':'This adventure has no custom opening scene. Review the story milestones to see your recorded progress. No action taken.');
  if(world.custom && /^c-[a-f0-9]{32}$/.test(world.id) && /^(?:what (?:are|were|is|was) (?:my |the )?(?:starting resources|starting resource rule|starting supplies|resource rules)|(?:show|review|check) (?:my |the )?(?:starting resources|starting supplies|resource rules))[.!? ]*$/.test(text) && !intent.deferred && !intent.incompleteQuote)
    return say('**Starting resource rule:** '+supplyDescription(world.startingSupplies)+'. HP and energy limits persist. Your current HP is '+state.stats.hp+'/'+state.stats.hpMax+', energy '+state.stats.energy+'/'+state.stats.energyMax+', gold '+state.stats.gold+'. No action taken.');
  const orchardStory=reviewOrchardStory(world,state,intent,session.turns,move);
  if(orchardStory)return orchardStory;
  const festivalStory=reviewFestivalStory(world,state,intent,session.turns,move);
  if(festivalStory)return festivalStory;
  const spireStory=reviewSpireStory(world,state,intent,session.turns,move);
  if(spireStory)return spireStory;
  const aldmereStory=reviewAldmereStory(world,state,intent,session.turns);
  if(aldmereStory)return aldmereStory;
  const rosethornStory=reviewRosethornStory(world,state,intent,session.turns);
  if(rosethornStory)return rosethornStory;
  const harborStory=reviewHarborStory(world,state,intent,session.turns);
  if(harborStory)return harborStory;
  const auroraStory=reviewAuroraStory(world,state,intent,session.turns);
  if(auroraStory)return auroraStory;
  const heianStory=reviewHeianStory(world,state,intent);
  if(heianStory)return heianStory;
  const courtPlan=resolveCourtWitness(world,state,intent,move,address);
  if(courtPlan)return courtPlan;
  const lanternService=resolveLanternService(world,state,intent,move,address,session.turns);
  if(lanternService)return lanternService;
  const farm=resolveFarmPreparation(world,state,intent,move,address);
  if(farm)return farm;
  const work=resolveShopWork(world,state,intent,move,address);
  if(work)return work;
  const shop=resolveShopStock(world,state,intent,move,address);
  if(shop)return shop;
  const shrine=resolveShrineWarning(world,state,intent,move,address);
  if(shrine)return shrine;
  const guardianCase=reviewGuardianCase(world,state,intent,address,session.turns);
  if(guardianCase)return guardianCase;
  const guardian=resolveGuardianPlan(world,state,intent,move,address);
  if(guardian)return guardian;
  const hunterCase=reviewActionCase(world,state,intent,address,session.turns);
  if(hunterCase)return hunterCase;
  const hunterPractice=resolveActionTraining(world,state,intent,move,address);
  if(hunterPractice)return hunterPractice;
  const gateRecord=reviewIsekaiGate(world,state,intent,address,session.turns);
  if(gateRecord)return gateRecord;
  const guild=resolveIsekaiGuild(world,state,intent,move,address);
  if(guild)return guild;
  const romanceRecord=reviewRomanceCase(world,state,intent,session.turns);
  if(romanceRecord)return romanceRecord;
  const romance=resolveRomanceRelationship(world,state,intent,move,address);
  if(romance)return romance;
  const exitCheck=resolveHorrorExit(world,state,intent,move,address);
  if(exitCheck)return exitCheck;
  const horrorPlan=resolveHorrorPreparation(world,state,intent,move,address);
  if(horrorPlan)return horrorPlan;
  const mysteryReceipt=resolveMysteryReceipt(world,state,intent,move,address);
  if(mysteryReceipt)return mysteryReceipt;
  const mysteryPlan=resolveMysteryPlan(world,state,intent,move,address);
  if(mysteryPlan)return mysteryPlan;
  const scifiPlan=resolveScifiPlan(world,state,intent,move,address);
  if(scifiPlan)return scifiPlan;
  const magic=reviewFantasyMagic(world,state,intent,move,address);
  if(magic)return magic;
  const testimony=resolveFantasyTestimony(world,state,intent,move,address);
  if(testimony)return testimony;
  const pineStory=reviewPineStory(world,state,intent);
  if(pineStory)return pineStory;
  const pine=resolvePinePlan(world,state,intent,move);
  if (pine) return pine;
  const rankStory=reviewIronGateStory(world,state,intent,session.turns);
  if(rankStory)return rankStory;
  const rank=resolveIronGateRank(world,state,intent);
  if (rank) return rank;
  const retest=resolveIronGateRetest(world,state,intent,move);
  if (retest) return retest;
  const bargainRecord=reviewBargainJournal(world,state,intent,session.turns);
  if(bargainRecord)return bargainRecord;
  const blackwoodStory=reviewBlackwoodStory(world,state,intent,session.turns,move);
  if(blackwoodStory)return blackwoodStory;
  const blackwood=resolveBlackwoodSupport(world,state,intent,move);
  if (blackwood) return blackwood;
  const maple=resolveMapleSupport(world,state,intent,move);
  if (maple) return maple;
  const cull=resolveTowerCull(world,state,intent,move);
  if(cull)return cull;
  const tower=resolveTowerOpening(world,state,intent,move,address,session.turns);
  if (tower) return tower;
  const memo=resolveNeonMemo(world,state,intent,move);
  if(memo)return memo;
  const neon = resolveNeonOpening(world,state,intent,move,session.turns);
  if (neon) return neon;
  const meal = resolveAfterfallMeal(world,state,intent,move);
  if(meal)return meal;
  const salvage = resolveAfterfallSalvage(world,state,intent,move);
  if (salvage) return salvage;
  const shelter = resolveAfterfallOpening(world,state,intent,move,session.turns);
  if (shelter) return shelter;
  const contract=resolveContractCopy(world,state,intent,move);
  if(contract)return contract;
  const court = resolveVillainess(world,state,intent,move,session.turns);
  if (court) return court;
  const orion = resolveOrionDialogue(world,state,intent,move,session.turns);
  if (orion) return orion;
  const keepsake=reviewKeepsake(world,state,intent,move,address);
  if(keepsake)return keepsake;
  const inventory=resolveInventory(state,intent);
  if(inventory)return inventory;
  const evidenceReview=reviewEvidence(world,state,intent);
  if(evidenceReview)return evidenceReview;
  const description = (id,arrival=false) => (villainessDescription(world,state,id,arrival) ?? world.locations[id].desc)+(world.custom&&/^c-[a-f0-9]{32}$/.test(world.id)&&world.genre==='Fantasy'&&id==='l2'&&state.clues.length?' A scholar has set out a glass lamp for supervised Lantern Spark practice.':'');
  const choices = () => adventureOptions(world, state).map(s => '• ' + s).join('\n');
  const hereName = place(world,state.location);
  const goingBack = backtrack.test(text);
  const prior = goingBack || askPreviousStop.test(text) ? previousStop(state,world.start,Object.keys(world.locations)) : undefined;
  const noPrior = noPreviousStop(state);
  if (askPreviousStop.test(text) || (goingBack && (type==='question' || text.includes('?')))) {
    return say(prior ? 'Your previous stop was **'+place(world,prior)+'**. You’re still at **'+hereName+'**.' :
      noPrior+' Say “Show me the map” to see where you can go.');
  }

  if (scenePeek.test(text)) {
    const here = world.locations[state.location];
    const who = namesHere(world,state).map(n=>n.name).join(', ');
    return say('**'+hereName+'**\n\n'+description(state.location)+' '+here.ambient[state.turn % here.ambient.length]+
      (who ? '\n\nHere: '+who+'.' : ''));
  }
  if (mapRequest.test(text)) {
    const options = adventureMap(world,state).destinations;
    return say('You’re at **'+hereName+'**.'+(options.length ?
      (state.ending?'\n\nPlaces in this completed adventure (travel closed):\n':'\n\nPlaces you can visit:\n')+options.map(p=>'• '+p.name).join('\n') :
      ' There are no other places you can visit yet.'));
  }
  if (lastFindRequest.test(text) || recapRequest.test(text)) {
    const latest = state.clues.at(-1);
    const count = state.clues.length;
    const item = Object.values(world.clues).find(record => record.text === latest);
    const last = latest ? '**' + (item?.title ?? 'Latest clue') + '**\n' + latest : 'No clues found yet.';
    if (lastFindRequest.test(text)) return count?singleRecord(world,state,recordedClues(world,state).at(-1)):say(last);
    const next = state.ending ? 'Ending: **' + state.ending.title + '**.'
      : 'Next: “' + adventureOptions(world,state)[0] + '”.';
    return say('**Story so far**\nYou’re at ' + hereName + '.' +
      (count ? ' ' + count + (count === 1 ? ' clue recorded.' : ' clues recorded.') : '') +
      '\n\n' + last + '\n\n' + next);
  }
  const personWay = world.custom && type==='question' && text.match(personDirections);
  if (personWay && !destination(world,personWay[1])) {
    const {matches,pronoun}=personTarget(contacts,state,personWay[1]);
    if(matches.length>1)return say(personChoice(matches));
    if(pronoun&&!matches.length)return say('Who are you looking for? Name the character or ask “Who can I talk to?”');
    if(matches.length===1) {
      const npc=matches[0],there=adventureNpcLocation(world,state,npc);
      return say(npc.name+' is '+(there===state.location?'here with you at **'+hereName+'**.':
        'at **'+place(world,there)+'**. Say “Go to '+place(world,there)+'” or “Go to '+npc.name+'”.')+' No action taken.');
    }
  }
  const way = type==='question' && text.match(directions);
  const target = way && destination(world,way[1]);
  if (target) return say(target === state.location ? 'You’re already at **'+hereName+'**.' :
    'You’re at **'+hereName+'**. To travel, say “Go to '+place(world,target)+'”.');
  if (type === 'stats') {
    if (/\binventory\b/.test(text)) return say(state.inventory.map(i => i.name + ' ×' + i.qty).join('\n') || 'Your inventory is empty.');
    if (/\b(?:quest|quests|objective|objectives)\b/.test(text)) return say(objective());
    const hunter=generatedActionRank(world,state) || ironGateRank(world,state);
    return say('**Your current stats**\n'+statLines(state,place(world,state.location)).join('\n')+(hunter?'\nPublic rank: '+hunter.registered+'\nVerified rank: '+hunter.verified:''));
  }
  const evidence = () => state.clues.length ? '**Evidence you have found**\n\n' + recordedClues(world,state).map(recordText).join('\n\n') : 'You have not collected evidence yet.';
  const npc = address ? address.npc
    : contacts.find(n => has(text, n.name)) ?? contacts.find(n => n.aliases.some(a => has(text, a)));
  const interview = interviewSpeaker(world,state,contacts,address,text,type);
  const naturalWitness = Boolean(clue && interview && sourceFor(world,clue)?.id===interview.id &&
    state.location===clue.at && adventureNpcLocation(world,state,interview)===state.location);
  const witnessRecall=customWitnessRecall(world,state,contacts,address,text,type);
  if (witnessRecall) return witnessRecall;
  const finalTalk=generatedFinaleDialogue(world,state,intent,address);
  if(finalTalk)return finalTalk;
  // A companion can be addressed by name, and a short follow-up stays in that conversation.
  const companion = world.custom && !state.ending ? world.npcs.ally : null;
  if (companion) {
    const words = plain(text);
    const scene = world.companionScene;
    const short=shortFollowup(text);
    if (scene && short && ['question','dialogue','unclear'].includes(type) &&
        state.conversation?.person===companion.name && state.conversation?.topic===scene.topic) {
      const index=Math.min(state.clues.length,scene.lines.length-1);
      // Keep established explicit follow-ups intact; other natural phrasings can add clarification.
      return say(!scene.follow.test(words) && scene.clarify?.[index] ? scene.clarify[index] : scene.lines[index]);
    }
    if (scene && (scene.direct.test(words) ||
        type==='dialogue' && state.conversation?.person===companion.name &&
        state.conversation?.topic===scene.topic && scene.follow.test(words))) {
      focusCharacter(state,companion.name);
      state.conversation.topic=scene.topic;
      return say(scene.lines[Math.min(state.clues.length,scene.lines.length-1)]);
    }
    const name = plain(companion.name);
    const direct = words.startsWith(name + ' ') ? words.slice(name.length + 1) : null;
    const focused = state.conversation?.person === companion.name;
    // Direct and indirect speech should have the same intent: players
    // routinely ask "what I should do next", not only "what should I do".
    const shortAdvice = /^(?:what (?:should|do) (?:i|we) do(?: now| next)?|what (?:i|we) (?:should|could|can) do(?: now| next)?|where (?:should (?:i|we)|(?:i|we) should) go(?: now| next)?|how (?:should (?:i|we)|(?:i|we) should) (?:proceed|continue)|what (?:s|is) next|what do you think|any ideas)$/;
    const leadTag={story:'companion-lead',world:world.id,speaker:companion.name,location:state.location};
    const leadReply=narration=>({narration,resolved:false,dialogueContext:leadTag});
    function recentLead(){
      const turns=session.turns??[];
      for(let i=turns.length-1,n=0;i>=1&&n<5;i-=2,n++){
        const gm=turns[i],player=turns[i-1],c=gm?.dialogueContext;
        if(gm?.who!=='gm'||player?.who!=='player')break;
        if(c?.story==='companion-lead'&&c.world===world.id&&c.speaker===companion.name&&c.location===state.location)return true;
        if(!/^(?:(?:show|list|check|display) (?:me )?(?:my |the )?)?(?:stats|inventory|quests|quest log|character sheet)[.!? ]*$/i.test(player.text))break;
      }
      return false;
    }
    const addressed = npc === companion;
    const directAsk=addressed&&/^(?:ask|question|talk to|speak to)$/.test(address?.verb??'');
    const aboutFeelings=directAsk&&/^(?:how (?:are you|(?:is|are) (?:he|she|they)|(?:he|she|they|you) (?:is|are)) feeling|how (?:do you|does (?:he|she)|do they) feel|how (?:you|they) feel|how (?:he|she) feels|how (?:are you|is (?:he|she)|are they) doing|if (?:you are|(?:he|she) is|they are) (?:all right|alright|okay))$/.test(address.topic);
    const gentleCheck=/^(?:i )?(?:offer|give) (?:my|our|the) companion (?:a )?reassuring smile and ask how they are feeling$/.test(words);
    if((aboutFeelings||gentleCheck)&&!intent.deferred&&!intent.incompleteQuote){
      focusCharacter(state,companion.name);
      if(scene){
        state.conversation.topic=scene.topic;
        return say(scene.lines[Math.min(state.clues.length,scene.lines.length-1)]);
      }
      return say(idleNarration(world,state,companion));
    }
    const asksPersonalGoal=addressed && /^(?:ask|question|talk to|speak to)$/.test(address?.verb ?? '') &&
      /^(?:about|for (?:advice|help) (?:on|with|about)) my goal$/.test(address?.topic ?? '');
    const namedLeadFollow=directAsk&&Boolean(shortFollowup(address.topic));
    const leadFollow=(namedLeadFollow||(!address&&Boolean(short))||addressed&&Boolean(short))&&recentLead();
    if (leadFollow || directAsk&&shortAdvice.test(address.topic) || asksPersonalGoal || (direct && shortAdvice.test(direct)) || (focused && shortAdvice.test(words)) ||
        (type === 'dialogue' && (addressed || (focused && !npc && /^(?:ask (?:him|her|them)|what)\b/.test(text))) &&
          /\b(?:what (?:should|do) (?:i|we) do|what(?:'s| is) next|what do you think|any ideas|(?:advice|help) on|about (?:our|my|the) (?:goal|lead|clues?))\b/.test(text))) {
      focusCharacter(state,companion.name);
      state.conversation.topic='current-lead';
      const witness = clue && sourceFor(world,clue);
      const advice = !clue ? world.truth.next
        : state.location === clue.at ? (witness ? 'I’d start with the witness: ' : 'We’re in the right place. Try this: ') + clue.prompt + '.'
        : 'We’ve done what we can here. Let’s go to ' + place(world,clue.at) + '.';
      // If the player specifically asks for personal-goal advice, acknowledge
      // what this companion actually heard, then distinguish the chapter lead.
      const remembered=asksPersonalGoal ? speakerFacts(world,state,companion)?.goal : null;
      const personalLead=asksPersonalGoal ? (remembered
        ? 'I remember your goal: '+remembered+'. I can’t promise this case will achieve it. Here’s our current lead. '
        : 'You haven’t shared your personal goal with me yet. Here’s our current lead. ') : '';
      return leadReply(companion.name + ' says, “' + (leadFollow?(clue?'We need to establish that part of the story before choosing the outcome. ':'We have collected the chapter’s clues; now the choice is yours. '):'')+ personalLead + advice + '”');
    }
  }
  if (shortFollowup(text)) {
    const rivalReply=rivalDialogue(world,state,intent,address);
    if (rivalReply) return rivalReply;
  }
  if (world.custom && !state.ending && shortFollowup(text) && !state.conversation?.person) {
    const present=namesHere(world,state).filter(n=>n.id!=='vil').map(n=>n.name);
    return say(present.length ? 'Who are you asking? Here with you: '+present.join(', ')+'.' : 'There is no one here to ask. Say “Look around” to see your surroundings.');
  }
  if (personal && type==='question' && /^(?:what (?:did i achieve|have i achieved|have i accomplished)|did i (?:win|complete (?:the |my )?adventure|achieve (?:my |the )?(?:goal|aim)))[.!? ]*$/.test(text))
    return say(personalObjective());
  if (type === 'question' && /\b(?:my )?(?:goal|objective|quest|mission)\b/.test(text)) return say(objective() + (personal?'':'\n\n' + choices()));
  if (type === 'question' && !naturalWitness) {
    if ((world.authored || world.custom) && /\b(?:who is responsible|who did it|what is the truth|why did this happen|solve the mystery)\b/.test(text)) {
      // Authored games track clue IDs; custom/legacy games use ordered clue text.
      // Read the saved truth, not revised clue text, and don't spoil the culprit.
      const ids=Object.keys(world.clues);
      const earned=id=>world.authored ? state.discovered.includes(id) : ids.indexOf(id)>=0 && Boolean(state.clues[ids.indexOf(id)]);
      return say(world.truth.unlockedBy.every(earned) ? (revised ? 'In the revised story: '+world.truth.reveal : personal ? world.truth.reveal : session.hidden.truth) : 'There is not enough evidence to settle that yet.\n\n' + choices());
    }
    if (/\b(?:who is here|who is nearby|who can i (?:talk|speak) to)\b/.test(text)) return say(namesHere(world, state).map(n => n.name + ', ' + n.role).join('\n') || 'No one is nearby.');
    if (/\b(?:where am i|current location)\b/.test(text)) return say('You’re at **'+hereName+'**. '+description(state.location));
    if (/\b(?:clues?|evidence|what do we know|what happened)\b/.test(text)) return say(evidence());
    return say(state.ending ? 'This adventure ended: **' + state.ending.title + '**.' : 'You are at ' + place(world, state.location) + '. Here’s what you can try:\n\n' + choices());
  }
  if (['meta', 'advice', 'help'].includes(type)) return say(objective() + '\n\n' + choices());
  if (state.ending) return say('**' + state.ending.title + '** is already recorded. You can review your clues or start another adventure from Worlds.');
  // A conversational verb (e.g. "hand" or "talk") can still be a
  // question. Check wording before punctuation-insensitive choice matching.
  const choosesEnding = !['question','advice','help','meta','stats','plan'].includes(type) &&
    !/[?]/.test(text) && !conditionalInvestigation.test(text);
  const explicitEnding = choosesEnding && world.finale.options.find(o => {
    if (world.id === 't' && world.authored) return towerEndingChoice(intent)===o.id;
    if (world.id === 'n' && world.authored) return neonEndingChoice(intent)===o.id;
    if (world.id === 'a' && world.authored) return afterfallEndingChoice(intent)===o.id;
    if (world.id === 'v' && world.authored) return villainessEndingChoice(intent)===o.id;
    if (world.id === 's' && world.authored) return orionEndingChoice(intent)===o.id;
    if(generatedWorld(world))return generatedEndingChoice(world,intent)===o.id;
    if (world.custom && world.genre==='Horror') {
      const cmd=plain(text);
      const target=plain(o.person ?? '');
      if(o.id==='a') return [plain(o.message),'burn the journal','destroy the journal','burn the journal to seal the cellar'].includes(cmd);
      return [plain(o.message),'confront '+target,'confront the caretaker at the cellar door','confront the caretaker'].includes(cmd);
    }
    if (o.commands) return [o.message,...o.commands].some(command=>plain(text)===plain(command));
    if (world.custom && world.genre==='Slice of Life' && o.id==='a')
      return plain(text)===plain(o.message);
    if (world.custom && world.genre === 'Action' && o.id === 'a') {
      const command = plain(text);
      const target = plain(o.person);
      return command === plain(o.message) || command === 'challenge '+target+' to a duel' ||
        command === 'duel '+target;
    }
    if (world.custom && o.person) {
      const target = plain(text).replace(/^(?:confront|challenge|duel|face|talk to|speak to) +/,'');
      if (![plain(o.person),'the culprit','the person responsible'].some(name => target===name || target.startsWith(name+' '))) return false;
    }
    return plain(text) === plain(o.message) ||
    (!/\b(?:not|never|if|maybe|no|after|before|once|when|unless|until)\b/.test(text) && o.re.test(text) &&
     /^(?:confront|take|bring|hand|give|deliver|send|alert|broadcast|burn|seal|destroy|read|present|petition|file|submit|report|challenge|duel|face|talk|speak|win|cook|serve|calm|bind|soothe|open|break|shatter|accept|expose|refuse|reject|join|step|remain|return|choose)\b/.test(text));
  });
  if (explicitEnding && !clue) {
    // Endings are irreversible. Do not commit a truncated first clause.
    if (intent.deferred || intent.incompleteQuote)
      return say('No ending has been chosen. Send the final choice by itself when you are ready.');
    if (explicitEnding.at && state.location !== explicitEnding.at) return say('You can do that at **' + place(world, explicitEnding.at) + '**.');
    state.ending = {id: explicitEnding.id, title: explicitEnding.title};
    const callback=festivalRehearsalEnding(world,state,explicitEnding.id) || spireSlingEnding(world,state,explicitEnding.id) || farmPreparationEnding(world,state,explicitEnding.id) || courtWitnessEnding(world,state,explicitEnding.id) || actionTrainingEnding(world,state,explicitEnding.id) || isekaiGuildEnding(world,state,explicitEnding.id) || romanceRelationshipEnding(world,state,explicitEnding.id) || horrorPreparationEnding(world,state,explicitEnding.id) || mysteryPlanEnding(world,state,explicitEnding.id) || scifiPlanEnding(world,state,explicitEnding.id) || fantasyTestimonyEnding(world,state,explicitEnding.id) || pineEnding(world,state,explicitEnding.id) || ironGateEnding(world,state,explicitEnding.id) || blackwoodEnding(world,state,explicitEnding.id) || mapleEnding(world,state,explicitEnding.id) || towerEnding(world,state,explicitEnding.id) || neonEnding(world,state,explicitEnding.id) || afterfallEnding(world,state,explicitEnding.id) || villainessEnding(world,state,explicitEnding.id) || orionEnding(world,state,explicitEnding.id) || auroraSpeakerEnding(world,state,explicitEnding.id) || aldmereNameEnding(world,state,explicitEnding.id);
    const ending=(lanternFinaleText(world,state,explicitEnding.id)||guardianFinaleText(world,state,explicitEnding.id)||shopStockFinaleText(world,state,explicitEnding.id)||explicitEnding.text)+(callback?'\n\n'+callback:'')+(fantasyMagicEnding(world,state)?'\n\n'+fantasyMagicEnding(world,state):'')+(contractCopyEnding(world,state,explicitEnding.id)?'\n\n'+contractCopyEnding(world,state,explicitEnding.id):'')+(neonMemoEnding(world,state)?'\n\n'+neonMemoEnding(world,state):'')+(towerCullEnding(world,state)?'\n\n'+towerCullEnding(world,state):'')+(shopWorkEnding(world,state)?'\n\n'+shopWorkEnding(world,state):'')+(shrineWarningEnding(world,state)?'\n\n'+shrineWarningEnding(world,state):'')+(mysteryReceiptEnding(world,state)?'\n\n'+mysteryReceiptEnding(world,state):'')+(horrorExitEnding(world,state)?'\n\n'+horrorExitEnding(world,state):'')+
      (personal?'\n\n**Chapter complete.** Your personal aim: '+personal.personal+'. '+personal.note:'')+(festivalApologyEnding(world,state)?'\n\n'+festivalApologyEnding(world,state):'');
    generatedFinaleArrival(world,state,explicitEnding.id);
    state.quests[0] = {...state.quests[0], status: 'completed', description: ending};
    return act('**' + explicitEnding.title + '**\n\n' + ending);
  }
  const rivalReply=rivalDialogue(world,state,intent,address);
  if (rivalReply) return rivalReply;
  const witness = clue && sourceFor(world, clue);
  if (action === 'travel' || goingBack) {
    let dest = goingBack ? prior : towerStairsTarget(world,state,text) ?? destination(world,text.replace(travelStart,''));
    if (!dest && !goingBack && world.custom) {
      const {matches,pronoun}=personTarget(contacts,state,text.replace(travelStart,''));
      if(matches.length>1)return say(personChoice(matches));
      if(pronoun&&!matches.length)return say('Who do you want to find? Name the character first. No action taken.');
      if(matches.length===1) {
        const npc=matches[0];
        if(intent.deferred)return say('Send “Go to '+npc.name+'” on its own when you are ready. No action taken.');
        dest=adventureNpcLocation(world,state,npc);
        if(dest===state.location)return say(npc.name+' is already here with you at **'+hereName+'**. No action taken.');
      }
    }
    if (!dest && goingBack) return say(noPrior+' Say “Show me the map” to see where you can go.');
    if (dest === state.location) return say('You’re already at **'+hereName+'**.');
    if (!dest) return commandHint(intent,availableTravel(adventureMap(world,state)))??say('Reachable places: ' + Object.values(world.locations).map(l => l.name).join(', ') + '.');
    if (['t','n','a','v','s'].includes(world.id) && world.authored) delete state.conversation;
    if (world.custom && state.conversation?.person !== world.npcs.ally.name) delete state.conversation;
    state.previousLocation = state.location;
    state.location = dest;
    return move('You arrive at **' + place(world, dest) + '**. ' + description(dest,true));
  }
  if (!clue) return say('You have the evidence. Choose how to end the story:\n\n' + choices());
  if (type === 'dialogue' && npc && adventureNpcLocation(world, state, npc) !== state.location) {
    return say(npc.name + ' is at ' + place(world, adventureNpcLocation(world, state, npc)) + '.');
  }
  const askedWitness = naturalWitness || Boolean(witness && type === 'dialogue' && npc?.id === witness.id &&
    address && /^(?:ask|question|talk to|speak to)$/.test(address.verb) &&
    (plain(text)===plain(clue.prompt) || clue.tags.some(tag=>has(address.topic,tag)) ||
      world.id==='t' && address.verb==='question' && !address.topic));
  if (world.id==='t' && type==='dialogue' && address && !npc &&
      /^(?:ask|question|talk to|speak to)$/.test(address.verb))
    return say('Who are you asking? Name Warden Iri or Recruit Kade.');
  const investigated = !witness && (action === 'investigate' || plain(clue.prompt) === plain(text)) &&
    clueTarget(text,clue,world.custom);
  if ((investigated || askedWitness) && conditionalInvestigation.test(text))
    return say('You haven’t followed that lead yet. Give the action on its own when you’re ready.');
  if (world.id==='t' && askedWitness && text.includes('?')) {
    if (state.location!==clue.at) return say('Iri is in the Tower Lobby.');
    return say('If you want Iri to explain the marks, say “Ask Iri about the marks”. Nothing was asked just now.');
  }
  if (askedWitness || investigated) {
    if (state.location !== clue.at) return say('You need to follow that lead at **' + place(world, clue.at) + '**.');
    state.clues.push(clue.text);
    if (world.custom && askedWitness) focusCharacter(state,witness.name);
    if (world.authored) {
      state.discovered.push(clue.id);
      state.inventory.push({name: clue.title, qty: 1});
      if (askedWitness) {
        if (world.id==='t') focusCharacter(state,witness.name);
        const rel = state.relationships.find(r => r.name === witness.name);
        if (rel) rel.trust += 1;
        state.npcKnowledge[witness.name] = [...(state.npcKnowledge[witness.name] ?? []), clue.id];
      }
    }
    state.stats.xp += clue.xp;
    state.quests[0].description = clue.next;
    const topic = witness?.topics.find(t => t.gives === clue.id);
    const preparation=courtWitnessOffer(world,state) || shopStockOffer(world,state) || guardianPlanOffer(world,state) || actionRankFinding(world,state) || horrorPreparationOffer(world,state) || scifiPlanOffer(world,state) || mysteryPlanOffer(world,state);
    const result=move((askedWitness ? topic.text + '\n\n' : '') + '**' + clue.title + '**\n\n' + clue.text + '\n\n' + clue.next+
      (preparation?'\n\n'+preparation:''));
    const dialogueContext=presetClueTag(world,state,clue);
    return dialogueContext?{...result,dialogueContext}:result;
  }
  if (type === 'dialogue' && npc) {
    if (world.custom || world.id==='t' && world.authored) focusCharacter(state,npc.name);
    return say(idleNarration(world,state,npc));
  }
  if (type === 'dialogue') {
    if (world.custom && address && !npc && /^(?:ask|question|talk to|speak to)$/.test(address.verb))
      return say('Who are you asking? Here with you: '+namesHere(world,state).map(n=>n.name).join(', ')+'.');
    const here = namesHere(world, state).filter(n => n.id !== 'vil');
    if (here.length === 1) return say(idleNarration(world,state,here[0]));
  }
  if (action === 'investigate') {
    return commandHint(intent,adventureOptions(world,state))??say('That search hasn’t uncovered a clue. ' + (state.location===clue.at ?
      'The lead here is: “'+clue.prompt+'”.' : 'Your current lead is at **'+place(world,clue.at)+'**.'));
  }
  if (action === 'rest') return say('No rest was taken. Send “Rest” on its own to recover HP and energy.');
  if (action === 'train') return say('There is no time to train. The lead is still open.\n\n' + choices());
  const here = world.locations[state.location];
  return commandHint(intent,[...adventureOptions(world,state),...availableTravel(adventureMap(world,state))])??say('That doesn’t move the case forward, but you take in the moment. ' + here.ambient[state.turn % here.ambient.length] + '\n\nTry one of these:\n' + choices());
}
