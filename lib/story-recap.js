import {horrorExitSummary} from './horror-exit.js';
import {mysteryReceiptSummary} from './mystery-case-notes.js';
import {shrineWarningSummary} from './shrine-warning.js';
import {shopWorkSummary} from './shop-work.js';
import {orionSystemsSummary} from './orion-systems.js';
import {towerCullSummary} from './tower-cull.js';
import {neonMemoSummary} from './neon-recorder.js';
import {contractCopySummary} from './villainess-contract.js';
import {afterfallMealSummary} from './afterfall-meal.js';
import {magicSummary} from './fantasy-magic.js';
import {supplyDescription} from '../public/custom-setup.js';
import {recordedClues} from './adventure.js';
import {rootProfile} from './spirit-roots.js';
import {ironGateRank} from './iron-gate-retest.js';
import {generatedActionRank} from './action-training.js';
import {bargainJournalRecord} from './bargain-journal.js';
import {secondSignalPanel} from './second-signal.js';
import {lanternLessonPanel} from './lantern-lesson.js';
import {jaeBooksPanel} from './jae-books.js';
import {towerSearchPanel} from './tower-search.js';

// A recap is assembled from durable saved evidence, outcomes and choices,
// never the hidden plot or the rolling transcript. Older saves need no rewrite.
// We deliberately don't duplicate mutable facts or guess missing turn numbers.
const text = v=>typeof v==='string'&&v.trim()?v.trim():'';
const lines = values=>values.map(text).filter(Boolean);
const unique = items=>[...new Set(items)];
const chapters=[
  ['chapterTwo','Chapter II','The Bell Beneath the Rain'],
  ['chapterThree','Chapter III','The Names We Keep'],
  ['chapterFour','Chapter IV','The Hall of Borrowed Light'],
  ['chapterFive','Chapter V','The Unwritten Name'],
  ['chapterSix','Chapter VI','The Measured Spring']
];
const choiceLabels={
  openingChoice:{warning:'You warned Jae about the danger.',roster:'You investigated the watch roster with Jae.'},
  neonReport:{signed:'You signed the first clock comparison with Pike.',private:'You kept the first clock comparison private.'},
  wynnSupport:{count:'You counted the steps with Wynn.',lead:'You let Wynn lead with the lantern.'},
  dexRetest:{record:'You completed a witnessed retest. Two hunters signed the practice slip.',private:'You practiced privately with Dex without recording a score.'},
  minaSupport:{practice:'You kept time for Mina’s rehearsal.',quiet:'You gave Mina a quiet minute.'},
  pinePlan:{route:'You marked the safe road with Mei.',winch:'You prepared the market winch with Mei.'},
  guildAffiliation:{member:'You are a registered guild member.',independent:'You chose to remain independent.'},
  romanceRelationship:{date:'You both agreed to one festival date, not a longer commitment.',friends:'You agreed to meet at the festival as friends.'},
  horrorPreparation:{warning:'You copied the ritual warning.',signal:'You agreed on a retreat signal.'},
  mysteryWitnessPlan:{escort:'You escorted the witness to the staffed Records Office.', 'check-in':'The witness stayed at the bar and agreed to a check-in.'},
  scifiEvidencePlan:{verified:'You verified the log timeline with your companion.',observer:'You briefed a neutral crew observer.'},
  fantasyWitnessPlan:{signed:'You recorded a signed witness statement.',anonymous:'You kept the witness anonymous and recorded an unsigned statement.'},
  courtWitnessPlan:{public:'The witness agreed to identify the household silk, not its wearer.',private:'You agreed to keep the witness statement sealed.'},
};
export function storyMilestones(world,state){
  const sections=[],hollow=world.id==='h';
  const quests=Array.isArray(state.quests)?state.quests:[];
  const first=quests[0];
  const records=world.authored||world.custom?recordedClues(world,state).map(r=>'Clue '+r.number+' — '+r.title+': '+r.text):state.clues.map((c,i)=>'Clue '+(i+1)+': '+c);
  const opening=lines([...(world.startingSupplies&&(records.length||world.openingScene)?['Starting resource rule: '+supplyDescription(world.startingSupplies)+'.']:[]),...(world.openingScene?['Creator opening scene: '+world.openingScene]:[]),...records]);
  if(world.keepsake&&state.keepsakeInspected)opening.push('Inspected starting keepsake: '+world.keepsake.name+(world.keepsake.note?' — '+world.keepsake.note:'. No extra inscription or contents were specified.'))
  const chamber=quests.find(q=>q.title==='The chamber beneath the plaza');
  const initialDone=hollow?Boolean(state.chapterTwo||chamber?.status==='completed'):Boolean(state.ending||first?.status==='completed');
  if(!records.length&&!world.openingScene&&text(first?.description))opening.push(first.description);
  if(hollow){
    const root=rootProfile(world,state);
    if(root?.confirmed)opening.push('Confirmed spirit root: '+root.elements.join(' and ')+' · '+root.grade+' Grade'+(root.name?' · '+root.name:'')+'.');
    if(chamber?.status==='completed'&&text(chamber.description))opening.push(chamber.description);
  }
  if(initialDone&&text(first?.description)&&!state.clues.includes(first.description))opening.push(first.description);
  if(state.ending?.title)opening.push('Ending: '+state.ending.title+'.');
  sections.push({title:hollow?'Chapter I — Opening investigation':'Opening investigation',status:initialDone?'Complete':'In progress',lines:unique(opening)});
  for(const [key,label,title] of chapters){
    const c=state[key];if(!hollow||!c)continue;
    const q=quests.find(q=>q.title===title);
    const earned=lines([...(c.evidence&&typeof c.evidence==='object'?Object.values(c.evidence):[]),c.record]);
    if(c.ending?.title)earned.push('Decision: '+c.ending.title+'.');
    if(c.ending&&text(q?.description))earned.push(q.description);
    if(key==='chapterFive')earned.push(...lines([c.lesson?.summary,c.followup?.summary]));
    if(!earned.length&&text(q?.description))earned.push(q.description);
    sections.push({title:label+' — '+title,status:c.ending?'Complete':'In progress',lines:unique(earned)});
  }
  const choices=[];
  if(horrorExitSummary(world,state))choices.push(horrorExitSummary(world,state));
  if(mysteryReceiptSummary(world,state))choices.push(mysteryReceiptSummary(world,state));
  if(shrineWarningSummary(world,state))choices.push(shrineWarningSummary(world,state));
  if(shopWorkSummary(world,state))choices.push(shopWorkSummary(world,state));
  if(orionSystemsSummary(world,state))choices.push(orionSystemsSummary(world,state));
  if(towerCullSummary(world,state))choices.push(towerCullSummary(world,state));
  if(state.neonMemo?.updates&&neonMemoSummary(world,state))choices.push(neonMemoSummary(world,state));
  if(contractCopySummary(world,state))choices.push(contractCopySummary(world,state));
  if(state.afterfallMeals?.eaten&&afterfallMealSummary(world,state))choices.push(afterfallMealSummary(world,state));
  if(state.fantasyMagic?.attempts&&magicSummary(world,state))choices.push(magicSummary(world,state));
  for(const [key,map] of Object.entries(choiceLabels))if(typeof state[key]==='string'&&Object.hasOwn(map,state[key]))choices.push(map[state[key]]);
  const journal=bargainJournalRecord(world,state);
  if(journal&&state.clues.length>=4)choices.push(journal.journal);
  if(world.id==='p8'&&state.farmPearTest)choices.push('You tried warming a fallen frozen pear. It stayed spoiled; 2 energy and 1 turn spent, no magical warmth or new clue gained.');
  if(world.id==='p2'&&state.festivalApology)choices.push('You apologized to Theo for leaving him unsure. The apology did not choose the festival result.');
  if(world.id==='p2'&&state.festivalRehearsal?.attempts)choices.push('Festival rehearsal: '+state.festivalRehearsal.attempts+' attempt(s), '+(state.festivalRehearsal.success?'clean rehearsal achieved':'no clean rehearsal yet')+'. '+state.festivalRehearsal.energySpent+' energy spent; '+state.festivalRehearsal.trustEarned+' Theo trust gained.');
  if(world.id==='p5'&&state.spireSling)choices.push('You bought a spare rescue sling for 3 in-game gold and 2 energy. Its preparation is recorded; no rescue was established.');
  if(world.id==='p14'&&state.blackwoodEcho)choices.push('You answered the whistle once; the house copied your note. The test cost 2 energy and earned no new clue.');
  if(journal?.warning&&state.horrorPreparation==='warning')choices.push(journal.warning);
  const rank=ironGateRank(world,state)||generatedActionRank(world,state);
  if(rank)choices.push('Public rank: '+rank.registered+' · Verified rank: '+rank.verified+'. '+rank.summary);
  if(state.actionTraining?.control===true)choices.push('Control drill completed.');
  if(state.actionTraining?.endurance===true)choices.push('Endurance drill completed.');
  choices.push(...lines([state.shopTasting?.summary,state.farmPreparation?.summary,state.afterfallSalvage?.summary,state.lanternServiceResult?.summary]));
  if(hollow){
    const side=state.secondSignal&&secondSignalPanel(world,state);
    if(side)choices.push(...lines(side.findings??[]),...(state.secondSignal.choice?lines([side.summary]):[]));
    for(const panel of [lanternLessonPanel(world,state),jaeBooksPanel(world,state)])if(panel?.completed)choices.push(panel.title+': '+panel.summary);
  }
  const tower=towerSearchPanel(world,state);if(tower?.completed)choices.push(tower.title+': '+tower.summary);
  if(choices.length)sections.push({title:'Remembered choices and consequences',status:'Recorded',lines:unique(choices)});
  const active=quests.filter(q=>q.status==='active').at(-1);
  const location=world.locations?.[state.location]?.name??state.location;
  return {turn:state.turn,location,sections,objective:text(active?.description),ended:Boolean(state.ending)};
}
export function recapNarration(world,state,next){
  const m=storyMilestones(world,state);
  const parts=['**Story so far** — Turn '+m.turn+' · '+m.location,
    'These are your saved milestones, not a complete transcript.',
    ...m.sections.map(s=>'**'+s.title+' ('+s.status+')**\n'+(s.lines.length?s.lines.map(v=>'• '+v).join('\n'):'No findings recorded yet.'))];
  if(m.objective)parts.push('**Current objective:** '+m.objective);
  if(!m.ended&&next)parts.push('**Next available action:** '+next+'.');
  if(m.ended)parts.push('The chapter is complete.');
  return parts.join('\n\n')+'\n\nNo action taken.';
}
