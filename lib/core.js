import {isGoalQuestion} from './goal-query.js';
import {postponeTrial,trialOfferProfile,trialStoryReady} from './trial-offer.js';
import {rootVariantByType} from '../public/worlds.js';
import {hollowKeeperKnown} from './hollow-contacts.js';
import {commandHint,availableTravel} from './command-hint.js';
import {askJaeBooks} from './jae-books.js';
import {resolveHollowTiming} from './hollow-timing.js';
import {resolveResourceQuery,statLines} from './stat-query.js';
import {restGoal,restGoalRequest,repeatRestRequest,timedRest,freeRest,restDurationQuestion,restEnergy,restHp,restQuestion,restRecovery,recoveryText} from './recovery.js';
import {readHollowRecord,prologueReport} from './hollow-evidence.js';
import {resolveOrdinarySparring} from './qi-sparring.js';
import {sectMap} from './sect-travel.js';
import {travelStart,stopName,backtrack,askPreviousStop,previousStop,noPreviousStop} from './travel.js';
import {randomInt} from 'node:crypto';
import {chapterFourSuggestions,resolveChapterFour} from './chapter-four.js';
import {chapterSixSuggestions,resolveChapterSix} from './chapter-six.js';
import {chapterFiveSuggestions,resolveChapterFive} from './chapter-five.js';
import {chapterThreeSuggestions, resolveChapterThree} from './chapter-three.js';
import {chapterSuggestions, resolveChapterTwo} from './chapter-two.js';
import {openingNarration, resolveOpening, openingPayoff, warnJae, askJae, askJaeMotive, checkOnJae, showJae} from './opening.js';
import {rootHeading} from './spirit-roots.js';
import {advancement,trainingTerms,prismChoices,chamberChoices,cultivateStep} from './cultivation.js';

const keeper = 'Wen Ruo';
const contacts = {
  h: {intro: 'Lin oversees your spirit-root examination. He dislikes pronouncing a verdict in front of a crowd.', approach: 'Lin sweeps the fallen grit into his sleeve before he answers.', greeting: '“Good. Someone in this plaza knows how to lower their voice.”'},
  t: {intro: 'Ara guides new arrivals and keeps count of everyone who makes it back through the gate.', approach: 'Ara makes a tiny tally on the back of her glove.', greeting: '“One more name. Try not to make me cross it out.”'},
  n: {intro: 'Vale runs the night desk and remembers more than he writes in the guest log.', approach: 'Vale puts the guest ledger away without taking his eyes off you.', greeting: '“If this is about the service bell, keep your voice down.”'},
  v: {intro: 'Ilya witnessed the signing. Her reputation depends on knowing which version of the contract is real.', approach: 'Ilya squares the edge of her blotter before looking up.', greeting: '“In this court, even a greeting can become part of the record.”'},
  a: {intro: 'Noor commands the shelter watch and refuses to open the gate on a voice alone.', approach: 'Noor raises one finger until the radio falls silent.', greeting: '“I can hear you. So can whatever is outside.”'},
  s: {intro: 'Sato maintains the Horizon relay. She trusts a repeatable reading more than anyone’s first impression.', approach: 'Sato sets a chipped mug on a stack of test readouts.', greeting: '“Tell me what you saw, not what you think the machine meant.”'},
};

const scenes = {
  h: {
    npc: 'Examiner Lin', site: 'Sect Archive', faction: 'Azure Sect', threat: 'training effigy',
    evidence: ['Your Qi slips into the pillar like a coin dropped into a well. A star-shaped fracture opens under your thumb. Someone behind you whispers, “Rootless.” Lin reaches for a spirit-jade prism. “I heard you. I haven’t given a verdict.”',
      'The lamp burns low as you touch the prism. Dark-silver motes trace the fracture in the stone. Lin moves the lamp farther away; the light still bends toward your hand. “Two instruments, same result.” He writes folio seven on a scrap from his sleeve. “Ask Wen at the Sect Archive. Not the clerk at the front desk.”',
      'Folio seven names the Hollow Star root. It draws in ambient Qi instead of pushing it out. At the bottom of the page, a faded drawing shows the same star carved over the chamber beneath your feet. Someone has scraped the last keeper’s name off the page.'],
    truth: 'Hollow Star root. Azure Sect quartermaster Ren plans the murder beneath the plaza to open the sealed chamber.',
    reply: '“The pillar should show an element,” Lin says. “A blank stone usually means no root. A stone that draws in light is something else. Let me watch the prism.”',
  },
  t: {
    npc: 'Guide Ara', site: 'Gate Control', faction: 'Tower Guides', threat: 'gate sentinel',
    evidence: ['Your badge lists ninety-nine entries with the same timestamp.', 'The gate reader matches that timestamp to a reset command.', 'The control ledger names the sentinel as the reset operator.'],
    truth: 'The gate sentinel resets each clearance attempt when the lobby timer reaches zero.',
    reply: '“The badge and the gate reader use different clocks. Compare the timestamps before entering.”',
  },
  n: {
    npc: 'Concierge Vale', site: 'Maintenance Bay', faction: 'Neon Ward Security', threat: 'security drone',
    evidence: ['A fresh coolant smear leads from the body to the air-return grille.', 'The grille opens onto a service lift absent from the security footage.', 'The lift logs a maintenance badge at the time of death. The badge is registered to the tower engineer.'],
    truth: 'The tower engineer entered the locked room via the service lift.',
    reply: '“I heard the service bell after midnight. It rings when someone uses the old maintenance lift.”',
  },
  v: {
    npc: 'Notary Ilya', site: 'Hall of Records', faction: 'Imperial Court', threat: 'practice automaton',
    evidence: ['The engagement contract bears a seal pressed into still-warm wax over an older impression.', 'The older impression matches the court registry seal, whose ledger records a substituted clause.', 'The original clause binds the regent’s estate to your house. The substitute reverses that obligation.'],
    truth: 'The regent swapped the contract to gain control of your house at trial.',
    reply: '“I witnessed the original signing. The filed copy has a seal I never used. Compare it with the court ledger.”',
  },
  a: {
    npc: 'Warden Noor', site: 'Radio Room', faction: 'Shelter Watch', threat: 'mimic',
    evidence: ['The voice outside repeats the same three words at exactly the same interval.', 'A speaker wire runs from the outer gate to a radio patched into the evacuation channel.', 'The archive recording matches the voice. Something outside is using the radio to lure the watch away from the gate.'],
    truth: 'The mimic replays evacuation traffic to draw the watch out of the shelter.',
    reply: '“Keep the gate shut. Listen for the click between repetitions, then trace the speaker wire.”',
  },
  s: {
    npc: 'Engineer Sato', site: 'Communications Bay', faction: 'Horizon Crew', threat: 'malfunctioning repair drone',
    evidence: ['The signal includes the Horizon’s checksum, but its clock is forty-two years ahead.', 'A secondary carrier ties the transmission to a phase fault in the relay clock.', 'The return-path log shows the signal echoed from a future Horizon distress broadcast.'],
    truth: 'The communications relay is echoing a real distress call from Horizon’s future.',
    reply: '“The checksum matches our transmitter. Compare the clock drift with the secondary carrier before you answer.”',
  },
};

const fireScene = {
  ...scenes.h,
  evidence: [
    'The testing pillar turns black at the edges, then a red-gold flame folds inward across the star-shaped fracture. Lin moves the next disciple back and reaches for a spirit-jade prism.',
    'The prism holds steady for three breaths. On the fourth, a red-gold flame warms the jade from within. Lin points you to folio seven in the Sect Archive.',
    'Folio seven calls it the Sunheart root, a rare fire affinity. It stores heat instead of throwing it off. Its last bearer kept watch over a sealed chamber beneath the plaza.',
  ],
  truth: 'Sunheart root. Ren plans the murder beneath the plaza to open the sealed chamber.',
  reply: '“A bright flame would be easy to name,” Lin says. “A fire that turns inward is rarer. Let me see what happens to the prism.”',
};
const dualScene = {
  ...scenes.h,
  evidence: [
    'Steam beads across the black pillar. Two veins light up at once, red then blue, and a star-shaped fracture appears between them. Lin reaches for the spirit-jade prism.',
    'The prism holds a bead of water on one face and a tiny flame on the other. Both stay steady. Lin points you to folio seven in the Sect Archive.',
    'Folio seven records the Twin Current as a Normal Grade Fire and Water root. Its last keeper was charged with watching a sealed chamber under the plaza.',
  ],
  truth: 'Twin Current root. Ren plans the murder beneath the plaza to open the sealed chamber.',
  reply: '“Two elements, both steady,” Lin says. “That makes you unusual, not untested. Let’s see what happens in the prism.”',
};
const woodScene = {
  ...scenes.h,
  evidence: [
    'The wooden frame of the pillar puts out a green shoot. A star-shaped fracture opens beneath it. Lin asks everyone to step back.',
    'A leaf unfurls inside the prism even though it contains no seed. Lin points you to folio seven in the Sect Archive.',
    'Folio seven names the Jade Seed: a Normal Grade Wood root. Its last keeper used that affinity to maintain the chamber seal below the plaza.',
  ],
  truth: 'Jade Seed root. Ren plans the murder beneath the plaza to open the sealed chamber.',
  reply: '“That wasn’t a flame,” Lin says. “The timber grew. The prism will tell us whether the same thing happens twice.”',
};
const earthScene = {
  ...scenes.h,
  evidence:[
    'Dust settles into a thin ring around the testing pillar. A star-shaped fracture opens under your hand, but the loose pieces stay in place. Lin asks you to release your Qi slowly and reaches for the spirit-jade prism.',
    'Inside the hollow prism, grains of clay arrange into a tiny arch that supports its own weight. Lin turns the jade upside down; the arch holds. He points you to folio seven in the Sect Archive.',
    'Folio seven names the Deepstone root: Earth, Normal Grade. Its last keeper could sense and steady pressure in old stone. A drawing shows the same fracture on the chamber seal beneath the plaza.',
  ],
  truth:'Deepstone root. Ren plans the murder beneath the plaza to open the sealed chamber.',
  reply:'“Earth Qi can hold loose grains together,” Lin says. “The pillar should not fracture merely because you touched it. Let’s compare the prism.”',
};
const metalScene = {
  ...scenes.h,
  evidence:[
    'A clear note rings from the testing pillar. A second, thin note follows from the star-shaped fracture under your palm. Lin slides a blank brass disc toward you and reaches for the spirit-jade prism.',
    'Inside the prism, a sliver of silver trembles at two different pitches. Lin lifts the jade off the stone; the second note fades. He points you to folio seven in the Sect Archive.',
    'Folio seven names the Silver Chime root: Metal, Normal Grade. Its last keeper compared the tones of old engraved seals without touching their inscriptions. A drawing shows the same fracture on the chamber seal beneath the plaza.',
  ],
  truth:'Silver Chime root. Ren plans the murder beneath the plaza to open the sealed chamber.',
  reply:'“Metal Qi can find the pitch of a metal seal,” Lin says. “The pillar has two notes where it should have one. Let us listen to the prism.”',
};
const sceneFor = world => world.variant === 'metal' ? metalScene : world.variant === 'earth' ? earthScene : world.variant === 'wood' ? woodScene : world.variant === 'dual' ? dualScene : world.variant === 'fire' ? fireScene : scenes[world.id];
const rootLabel = world => rootVariantByType(world.variant)?.name ?? 'Hollow Star';
const rootReading = (world, count) => {
  if(world.variant==='metal')return count>=3?'Your **Silver Chime** root is Metal, Normal Grade. Folio seven connects resonance to the chamber seal.':'Your Metal root is Normal Grade. The Silver Chime examination will explain the second note from the pillar.';
  if(world.variant==='earth')return count>=3?'Your **Deepstone** root is Earth, Normal Grade. Folio seven connects pressure control to the chamber seal.':'Your Earth root is Normal Grade. The Deepstone examination will establish how it holds pressure without forcing the stone.';
  if (world.variant === 'wood') return count>=3 ? 'Your **Jade Seed** root is confirmed as Wood, Normal Grade. Folio seven connects it to the chamber below the plaza.' : 'Your Wood root is called **Jade Seed**. The examination will tell Lin how your Wood Qi reacts to the seal.';
  if (world.variant === 'dual') return count >= 3
    ? 'Your spirit root is the **Twin Current root**. Fire and Water are both confirmed at Normal Grade. Folio seven links your root to the sealed chamber below.'
    : 'You have a **Twin Current** root with Fire and Water, at Normal Grade. The examination will show why both elements appeared at once.';
  if (world.variant === 'fire') return [
    'This is the fire-root path, but Lin has not finished the examination. Inspect the pillar to see how your Qi reacts.',
    'The pillar showed a fire affinity, but the diagnostic is incomplete. Let Lin compare it with the spirit-jade prism.',
    'Your Qi heats the prism from inside instead of producing an ordinary flame. Lin points you to folio seven for the name.',
    'Folio seven calls it the **Sunheart root**. It stores heat and can release it in bursts once you learn to control it.',
  ][Math.min(count, 3)];
  return [
    'Your spirit root has not been identified yet. The pillar went dark during the examination. Start by inspecting it with Examiner Lin.',
    'Your root is unusual, but the first test cannot identify it. The pillar absorbed your Qi instead of showing an element. Lin is beside you with a spirit-jade prism for a second test. You can ask him about it or inspect the prism.',
    'Your root absorbs light and Qi, but its name is not confirmed yet. Lin found a matching description in folio seven at the Sect Archive. Read that entry to identify it.',
    'Your spirit root is the **Hollow Star root**. Folio seven confirms it absorbs ambient Qi, which explains the dark pillar and prism.',
  ][Math.min(count, 3)];
};
const prismInvitation = {
  metal:'Lin puts a sliver of silver inside the jade. “Let your Qi find its note. Don’t force it louder. Ready?”',
  earth:'Lin places a little clay inside the jade. “Hold it without crushing it. A strong foundation distributes pressure instead of pretending it isn’t there. Ready?”',
  fire: 'Lin holds the jade by one corner. “That flame folded inward. If the heat came from you, I should feel it here before anyone sees a spark. A thread of Qi, when you’re ready.”',
  dual: 'Lin turns the prism toward you. “One side for each element. Let a thread of Qi through when you’re ready.”',
  wood: 'Lin turns the jade in his hand so you can see clear through it. “There’s no seed in here. If a leaf grows like that shoot on the pillar, I’ll know the timber didn’t do it on its own. Ready?”',
  void: 'You step beside Lin and point to the dark pillar. He cups the prism in his palm so the disciples in line cannot see it. “They’re waiting to hear me call you rootless. I’d rather make them wait than make that mistake. Just a thread of Qi, if you’re willing.”',
};
const linExplain = (world, count) => {
  if(world.variant==='metal')return [
    'Lin listens at the rim of the pillar. “Metal, Normal Grade. Two notes, but only one of them should be here. Let us test the prism.”',
    prismInvitation.metal,
    'Lin lifts the jade. “The second note fades away from the pillar. This is resonance, not a second element. Ask Wen about folio seven.”',
    'Lin taps the drawing. “Silver Chime. You can compare traces without disturbing the original. Listen carefully before you enter the chamber.”',
  ][Math.min(count,3)];
  if(world.variant==='earth')return [
    'Lin brushes loose dust from the pillar. “Earth, Normal Grade. But the fracture should not be here. Let’s see whether your Qi makes the loose grains hold.”',
    prismInvitation.earth,
    'Lin rotates the jade. “The arch did not collapse. Your Qi steadies pressure, rather than making the stone harder. Ask Wen about folio seven.”',
    'Lin taps the drawing. “Deepstone. You can feel where a seal bears too much pressure. Learn to share the load before you enter that chamber.”',
  ][Math.min(count,3)];
  if (world.variant === 'wood') return [
    'Lin taps the pillar’s old wooden frame. “This timber’s been dry for years. Let’s see what your Qi does to it.”',
    prismInvitation.wood,
    'Lin watches the leaf press against the jade. “Wood Qi can wake a seed. There was nothing to sprout in this prism. Find Wen and ask why folio seven records a leaf like this.”',
    'Lin closes the folio. “The last Jade Seed keeper used that growth to mend the chamber seal. Before you try anything, find out why it needs mending.”',
  ][Math.min(count, 3)];
  if (world.variant === 'dual') return [
    'Lin wipes steam from the testing stone. “Fire and Water. Normal Grade. The strange part is that neither one pushed the other out.”',
    '“Watch the prism,” Lin says. “Most roots push one element out. Yours holds two at once. Ready to see if that happens twice?”',
    'Lin tilts the prism. “See the flame and the water? Both stay. That’s the Twin Current. Check folio seven to see who had it before you.”',
    'Lin closes the book. “The last Twin Current keeper guarded the chamber under the plaza. That could explain why the testing pillar reacted to you.”',
  ][Math.min(count,3)];
  if (world.variant === 'fire') return [
    'Lin studies the pillar. “It shouldn’t feel warm. Let’s see what your Qi does before we name it.”',
    'Lin shields the flame from the line. “Fire, yes. But it’s folding inward. A second test should tell me if that’s you or the stone.”',
    'Lin holds the prism between you. “The jade is hot inside and cool where I touch it. Your root is storing the heat. Folio seven records something like this.”',
    'Lin taps the folio. “Sunheart. You hold heat instead of losing it. Training is how you learn to let it out without losing control.”',
  ][Math.min(count, 3)];
  return [
    'Lin crouches beside the pillar. “A healthy pillar shows an element. This one went dark. Let’s inspect it before we call you rootless.”',
    'Lin turns the prism so you can see its untouched edge. “The pillar didn’t ignore your Qi. It swallowed it. That tells me something happened, but not what kind of root you have. We can test the prism next, if you want.”',
    'Lin tilts the jade. “Two instruments drew in light. That’s not proof that you have no root. It means your Qi is doing something the tests weren’t built to measure. Folio seven is the closest record I know.”',
    'Lin taps the margin. “Hollow Star. Instead of reflecting an element, you pull in ambient Qi. That’s why both tests went dark. The last person with this root kept watch under this plaza.”',
  ][Math.min(count, 3)];
};

export function newCampaign(world, now = new Date().toISOString()) {
  const scene = sceneFor(world);
  return {
    state: {
      ...(rootVariantByType(world.variant) ? {rootPath: world.variant} : {}),
      turn: 0, location: world.setting,
      stats: {hp: 100, hpMax: 100, energy: 100, energyMax: 100, qi: rootVariantByType(world.variant)?.startingQi ?? (world.id === 'h' ? 80 : 20), qiMax: 100, xp: 0, gold: 50, reputation: 0},
      progression: {realm: world.id === 'h' ? 'Body Tempering — Stage 1' : 'Level 1', level: 1, stage: 1},
      inventory: [], relationships: [{name: scene.npc, trust: 0}], factions: [{name: scene.faction, standing: 0}],
      quests: [{title: 'Opening thread', description: world.premise, status: 'active'}],
      npcKnowledge: {[scene.npc]: []}, timeline: [], memory: [], clues: [],
    },
    hidden: {truth: scene.truth, evidence: scene.evidence},
    turns: [{who: 'gm', text: (world.id==='h'?openingNarration(world):world.premise) + '\n\nDescribe what you try, or ask for advice.'}],
    createdAt: now,
  };
}

const chamber = 'Sealed Chamber';
const followupTitle = 'The chamber beneath the plaza';
const followup = state => state.quests.find(q => q.title === followupTitle);
function unlockChamber(world, state) {
  if (world.id === 'h' && state.clues.length >= 3 && !followup(state)) {
    state.quests.push({title: followupTitle, status: 'active',
      description: 'Return to the Testing Plaza, enter the Sealed Chamber, and inspect its seal.'});
  }
}

export function suggestions(world, state) {
  const scene = sceneFor(world);
  const choices = [];
  const next=advancement(world,state);
  const recovery=world.id==='h' && state.stats.hp<=0;
  const withRecovery=options=>recovery?[...new Set([...options.filter(x=>x!=='Cultivate'&&x!=='Break through'),'Rest'])]:options;
  if (state.prismOffer && state.progression.level===3 && next?.ready)
    return [...prismChoices,postponeTrial,'Show my quests'];
  if (state.chamberTrialOffered && state.progression.level===6 && next?.ready)
    return [...chamberChoices,postponeTrial,'Show my quests'];
  const trainChoice=recovery?'Rest':world.id==='h' && !next ? null : next?.action ?? (next?.trial && next.prepared ? null :
    world.id==='h' && state.stats.energy>=trainingTerms(world,state).cost ? 'Cultivate' : 'Rest');
  // A migrated offer can be pending without the resources to complete it.
  // Keep its recovery and postponement visible on the main play screen.
  const pendingTrial=trialOfferProfile(world,state);
  if(pendingTrial && trialStoryReady(state,state.progression.level)) {
    const recoveryChoice=recovery?'Rest':state.location!==world.setting?'Go to '+world.setting:trainChoice ?? 'Rest';
    return [...new Set([recoveryChoice,postponeTrial,'Show my techniques','Show my quests'])];
  }
  const withChoice = (options, choice=next?.action) => withRecovery(choice && !options.includes(choice) ? [...options,choice] : options);
  if (world.id === 'h' && state.clues.length >= 3) {
    const quest = followup(state);
    if (quest?.status === 'completed') {
      const chapterOptions=(chapterSixSuggestions(world,state) ?? chapterFiveSuggestions(world,state) ?? chapterFourSuggestions(world,state) ?? chapterThreeSuggestions(world,state) ?? chapterSuggestions(world,state))
        .map(option => !next && option==='Cultivate' ? 'Show my techniques' : option);
      if (!state.chapterTwo && state.location===world.setting) return withChoice([...chapterOptions,checkOnJae,...(!state.jaeBooks?[askJaeBooks]:[])]);
      return withChoice(chapterOptions);
    }
    if (state.clues.length >= 4) {
      const atPlaza = state.location === world.setting;
      const atArchive = state.location === scene.site;
      const canWarn = !state.npcKnowledge['Wen Ruo']?.includes('warned');
      const report = atPlaza ? 'Tell Examiner Lin about the murder plan' : 'Go to ' + world.setting;
      return withChoice([
        ...(canWarn && atArchive ? ['Warn Wen Ruo about the signed order'] : []),
        report,
        ...(atPlaza && !state.npcKnowledge['Guard Jae']?.includes('named-roster-witness') ? [showJae] : []),
        ...(canWarn && !atArchive ? ['Go to ' + scene.site] : []),
        'Show my quests',
      ]);
    }
    return withChoice([state.location === chamber ? 'Inspect the chamber seal' : state.location === world.setting ? 'Enter the Sealed Chamber' : 'Go to ' + world.setting, 'Show my quests'], trainChoice);
  }
  if (world.id==='h' && state.clues.length<2 && state.location!==world.setting)
    return withChoice(['Go to '+world.setting, 'Show my quests'],trainChoice);
  if (world.id === 'h' && state.conversation?.offer === 'prism' && state.clues.length === 1) return withRecovery(['Inspect the prism', 'Ask Examiner Lin why the test matters', 'Show me my stats']);
  if (state.clues.length === 2 && state.location !== scene.site) choices.push('Go to ' + scene.site);
  else if (state.clues.length < 3) choices.push(world.id === 'h' ? (state.clues.length === 2 ? 'Read folio seven' : state.clues.length === 1 ? 'Inspect the prism' : 'Investigate my spirit roots') : 'Inspect the evidence');
  choices.push(state.location === world.setting ? 'Ask ' + scene.npc + ' about the evidence' : 'Go to ' + world.setting);
  if (world.id === 'h' && state.location === scene.site) choices.push('Ask Wen Ruo about folio seven');
  if (world.id==='h' && state.location===world.setting && state.clues.length<2 && !state.openingChoice) choices.splice(1,0,warnJae,askJae,askJaeMotive);
  if (trainChoice && !choices.includes(trainChoice)) choices.push(trainChoice);
  return withRecovery(choices);
}

function statReport(state, text) {
  if (/\binventory\b/.test(text)) return state.inventory.map(item => item.name + ' ×' + item.qty).join('\n') || 'Your inventory is empty.';
  if (/\b(?:quests?|objectives?)\b/.test(text)) return state.quests.map(q => q.title + ' (' + q.status + ') — ' + q.description).join('\n');
  return '**Your current stats**\n'+statLines(state,state.location).map(line=>'• '+line).join('\n');
}


function prologuePlaces(world,state,scene) {
  return [world.setting,scene.site,...(world.id==='h' && state.clues.length>=3?[chamber]:[])];
}
function prologueBlock(world,state,place) {
  return place===chamber && state.location!==world.setting && state.location!==chamber
    ? 'The chamber entrance is beneath the Testing Plaza. Return to the plaza first.' : '';
}
export function coreMap(world,state) {
  if(world.id==='h' && state.chapterTwo)return sectMap(world,state);
  const places=prologuePlaces(world,state,sceneFor(world));
  return {current:state.location,previous:previousStop(state,world.setting,places) ?? null,
    destinations:places.filter(name=>name!==state.location).map(name=>({
      name,command:name===chamber?'Enter the Sealed Chamber':'Go to '+name,blockedBy:prologueBlock(world,state,name)
    }))};
}

function hollowStarOrientation(world,state,scene,text) {
  if (world.id !== 'h' || state.chapterTwo) return;
  const here = state.location;
  const chamberKnown = state.clues.length >= 3;
  const canSee = /^(?:look(?: around| about)?|what (?:can|do) i see(?: here)?|describe (?:my surroundings|the scene|this place))[.!? ]*$/;
  const map = /^(?:(?:show|open|check) (?:me )?(?:the |my )?map|where (?:else )?(?:can|could) i go|what places can i visit|map)[.!? ]*$/;
  if (canSee.test(text)) return here===world.setting ?
    'Lin’s hand is still on the pillar. Several disciples have stopped watching the test and started watching you. Jae waits by the stairs, brushing crumbs off his sleeve.' :
    here===chamber ? 'Lantern wax has dripped over the old seal. Below it are fresh marks from a tool.' :
    'Wen has a stack of unopened duty sheets on the desk. The older folios are behind him.';
  if (map.test(text)) {
    const destinations = prologuePlaces(world,state,scene).filter(x=>x!==here);
    return 'You’re at **'+here+'**.\n\nPlaces you can reach:\n'+destinations.map(x=>'• '+x+(x===chamber && here!==world.setting ? ' (via the Testing Plaza)' : '')).join('\n');
  }
  const route = /^(?:how (?:can|do) i (?:get|go|walk) to|where is) (?:the )?(testing plaza|plaza|sect archive|archive|sealed chamber|chamber)[.!? ]*$/.exec(text);
  if (!route) return;
  const place = route[1].includes('chamber') ? chamber : route[1].includes('archive') ? scene.site : world.setting;
  if (place===here) return 'You’re already at **'+here+'**.';
  if (place!==chamber) return 'Say “Go to '+place+'” to travel there when you’re ready.';
  if (!chamberKnown) return 'You haven’t found a route there yet. Keep following the examination for now.';
  const fromHere = here===world.setting ? '' : 'Return to the Testing Plaza first. ';
  return fromHere+'Say “Enter the Sealed Chamber” from the plaza when you’re ready.';
}

// Physical examination, recorded evidence and the next unknown lead are
// different things. In particular, a visit to the archive cannot run Lin's
// tests remotely, and reviewing the pillar must not return the latest folio.
function prologueEvidenceGuard(world,state,scene,intent) {
  if(world.id!=='h'||state.chapterTwo||intent.action!=='investigate')return;
  const {text}=intent, n=state.clues.length;
  const say=narration=>({narration,resolved:false});
  const targets=[
    {test:/\b(?:pillar|testing stone|star-shaped fracture)\b/,label:'testing pillar',at:world.setting},
    {test:/\bprism\b/,label:'spirit-jade prism',at:world.setting},
    {test:/\b(?:folio|archive|record book)\b/,label:'folio seven',at:scene.site},
    {test:/\b(?:chamber|seal|order|requisition)\b/,label:'chamber seal',at:chamber},
  ];
  const matched=targets.flatMap((target,i)=>target.test.test(text)?[i]:[]);
  const review=/^(?:review|reread|re-read|recall|read back)\b/.test(text);
  const planned=intent.deferred||intent.incompleteQuote||/\b(?:after|before|once|when|until|unless|if|as soon as)\b/.test(text)||/\band\s+(?:go|walk|travel|tell|ask|report|rest|cultivate|train|inspect|read|test|examine)\b/.test(text);
  if(planned)return say('Nothing has been examined. Send the investigation by itself when you’re ready.');
  if(matched.length>1)return say('Which lead do you want to examine first? '+matched.map(i=>targets[i].label).join(' or ')+'. No time spent.');
  const explicit=matched[0];
  const latest=targets[Math.min(n,3)];
  const next=followup(state)?.status==='completed'?'The chamber investigation is complete. Read Wen Ruo’s sealed letter to continue.':
    n>=4?'Bring Ren’s signed order to Examiner Lin at the Testing Plaza.':
    n===3?'Enter the Sealed Chamber from the Testing Plaza and inspect its seal.':
    n===2?'Read folio seven at the Sect Archive.':
    n===1?'Inspect the prism with Lin at the Testing Plaza.':'Inspect the testing pillar with Lin at the Testing Plaza.';
  if(review){
    if(explicit===undefined&&!/\b(?:evidence|clues?|examination|test|roots?)\b/.test(text))return say('Which recorded clue would you like to review? '+next+' No time spent.');
    const index=explicit??n-1;
    if(index<0||index>=n)return say('You have not recorded that evidence yet. '+next+' No time spent.');
    return say('**Recorded '+targets[index].label+' evidence**\n\n'+state.clues[index]+'\n\n'+next+' No time spent.');
  }
  if(explicit!==undefined){
    if(explicit>n)return say('You have not uncovered that lead yet. '+next+' No time spent.');
    const target=targets[explicit];
    if(state.location!==target.at)return say('The '+target.label+' is at **'+target.at+'**. '+(explicit<n?'You can review the recorded evidence here. ': '')+next+' No time spent.');
    if(explicit<n)return say('You already examined the '+target.label+'. **Recorded evidence:**\n\n'+state.clues[explicit]+'\n\n'+next+' No time spent.');
    // Let the existing mutation path award the actual next evidence once.
    return;
  }
  const generic=/\b(?:spirit root|roots?|evidence|clues?|area|test|anomaly|stone|plaza)\b/.test(text);
  if(!generic)return;
  if(n>=3)return say('You have already recorded the examination evidence. '+next+' No time spent.');
  if(state.location!==latest.at)return say('Your next examination is at **'+latest.at+'**. '+next+' No time spent.');
}

export function resolve(world, session, intent) {
  const {state, hidden} = session;
  const timing=resolveHollowTiming(world,state,intent);
  if(timing)return timing;
  const resource=resolveResourceQuery(world,state,intent);
  if(resource)return resource;
  let {text, type, action} = intent;
  const scene = sceneFor(world);
  const {stats: a, progression: p, clues} = state;
  const recentConversation = session.turns.slice(-8).map(t => t.text.toLowerCase()).join(' ');
  const atArchive = world.id === 'h' && state.location === scene.site;
  const namedKeeper = /\b(?:wen(?: ruo)?|records? keeper|archivist)\b/.test(text);
  const primary = contacts[world.id];
  const npcNamed = value => scene.npc.toLowerCase().split(' ').some(name => new RegExp('\\b' + name + '\\b').test(value));
  const pronoun = /\b(?:him|her|them)\b/.test(text);
  const plainFollowUp = /^(?:(?:try to )?ask(?: (?:again|about))?|tell me|can you explain) (?:what|why|how|whether|it\b|that\b|this\b|about it\b|about that\b)/.test(text) ||
    /^ask about (?:the |my )?(?:prism|pillar|roots?|evidence|folio|test|clue)\b/.test(text);
  const contextual = (plainFollowUp || pronoun) && !npcNamed(text) && !namedKeeper;
  const keeperTarget = world.id === 'h' && (namedKeeper || (contextual && atArchive));
  const questionWords = /\b(?:what(?:'s| is| does| did| happened)|why|how|explain|tell me more|mean(?:s|ing)?|happening|going on|make of)\b/;
  const followUp = type === 'dialogue' && world.id === 'h' && (questionWords.test(text) || (clues.length >= 2 && plainFollowUp)) &&
    (npcNamed(text) || keeperTarget || contextual) && !/^(?:go|walk|head|approach|follow)\b/.test(text) &&
    !/\b(?:murder|order|ren|report|warn|kill|danger|worried|afraid|concern)\b/.test(text);
  if (type === 'dialogue' && contextual && !keeperTarget && (state.location === world.setting || npcNamed(recentConversation) || state.conversation?.person === scene.npc)) text += ' ' + scene.npc.toLowerCase();
  // Resolve short replies only against a concrete offer made by the GM.
  const pending = state.conversation?.offer;
  if (type === 'unclear' && /^(?:yes|yes please|okay|ok|do it|go ahead|sure)[.! ]*$/.test(text) && pending === 'prism') {
    type = 'action'; action = 'investigate'; text = 'inspect the prism';
  }
  const choices = () => suggestions(world, state).map(x => '• ' + x).join('\n');
  unlockChamber(world, state);
  const objective = () => state.quests.find(q => q.status === 'active')?.description || 'The available investigation is complete. You can train, rest, or explore another world.';
  const say = narration => ({narration, resolved: false});
  const act = (narration, check) => ({narration, resolved: true, check});
  const ordinary=resolveOrdinarySparring(world,state,intent);
  if(ordinary)return ordinary;
  const orientation = hollowStarOrientation(world,state,scene,text);
  if (orientation) return say(orientation);
  if (world.id==='h' && !state.chapterTwo) {
    const back=backtrack.test(text), trace=askPreviousStop.test(text);
    if (back || trace) {
      const allowed=prologuePlaces(world,state,scene);
      const prior=previousStop(state,world.setting,allowed);
      if (!prior) return say(noPreviousStop(state)+' Say “Show me the map” to see where you can go.');
      if (trace || type==='question' || text.includes('?'))
        return say('Your previous stop was **'+prior+'**. You’re still at **'+state.location+'**.');
      // Use the normal location rules even when returning to a recorded room.
      type='action'; action='travel'; text='go to '+prior.toLowerCase();
    }
  }


  if (type === 'restart') {
    if(world.id==='h' && /\b(?:metal|silver chime)\b/.test(text) && /\b(?:fire|flame|water|wood|void|earth|deepstone|sunheart|jade seed|twin current|ice|wind|lightning)\b/.test(text)) return {narration:'Metal is available as a single-element Silver Chime root. That mixed root is not available. Choose a separate root path from Worlds; this story stays saved.',resolved:false};
    if(world.id==='h' && /\b(?:metal|silver chime)\b/.test(text)) return {narration:'You can start a separate **Silver Chime** run: Metal, Normal Grade. Learn resonance and precision without erasing this campaign.',resolved:false,launch:'metal'};
    if(world.id==='h' && /\b(?:earth|deepstone)\b/.test(text) && /\b(?:fire|flame|water|wood|void|sunheart|jade seed|twin current)\b/.test(text)) return {narration:'Earth is available as a single-element Deepstone root. That mixed root is not available. Choose a separate root path from Worlds; this story stays saved.',resolved:false};
    if(world.id==='h' && /\b(?:earth|deepstone)\b/.test(text)) return {narration:'You can start a separate **Deepstone** run: Earth, Normal Grade. Learn pressure control and defensive techniques without erasing this campaign.',resolved:false,launch:'earth'};
    if (world.id === 'h' && /\b(?:wood|jade seed|wood root)\b/.test(text)) return {narration:'You can start a separate **Jade Seed** run: Wood, Normal Grade. This path learns healing techniques. Your current story stays saved.',resolved:false,launch:'wood'};
    const dual = world.id === 'h' && /\bfire\b/.test(text) && /\bwater\b/.test(text);
    if (dual) return {narration:'You can start a separate **Twin Current** run: Fire and Water, Normal Grade. Your current story stays saved.',resolved:false,launch:'dual'};
    const fire = world.id === 'h' && /\b(?:fire|flame|sunheart)\b/.test(text);
    return {narration: fire
      ? 'We can start a separate story with a rare fire spirit root. The **Sunheart path** starts with more Qi, but you still learn to control it. Use **Start a separate fire-root run** below. This campaign stays saved.'
      : 'We can start the story again without erasing this campaign. Use **Start a separate run** below. Your current story stays in Your games.',
      resolved: false, launch: fire ? 'fire' : 'restart'};
  }
  const carriedRecord=readHollowRecord(world,state,intent);
  if(carriedRecord)return carriedRecord;
  const report=prologueReport(world,state,intent,quest=>{
    state.conversation={...state.conversation,person:scene.npc};
    state.npcKnowledge[scene.npc]=[...new Set([...state.npcKnowledge[scene.npc],...clues.map((_,i)=>i+1)])];
    state.relationships[0].trust=Math.min(5,state.relationships[0].trust+1);
    quest.status = 'completed';
    quest.description = 'You brought Ren’s signed order to Lin. The sect secured the chamber and detained Ren before the planned murder.';
    a.xp += 3;
    a.reputation += 2;
    state.factions[0].standing += 2;
    const payoff=openingPayoff(state);
    const warning = state.npcKnowledge[keeper]?.includes('warned') ? ' At the guard post, Wen Ruo is already waiting with the night register. “I told you I would bring it.”' : '';
    return act('Lin puts the requisition next to the register. He doesn’t speak until he’s checked the seal himself. Then he sends two guards to detain quartermaster Ren and pulls Jae off the night watch. You watch Jae cross the plaza in daylight. Until this moment, you hadn’t let yourself picture him walking away alive. You gain 3 XP and 2 reputation. This chapter is complete. A sealed letter from Wen Ruo waits by the lamp.' + payoff + warning);
  });
  if(report)return report;
  const sixth=resolveChapterSix(world,state,intent,session.turns);
  if(sixth)return sixth;
  const fifth=resolveChapterFive(world,state,intent,session.turns);
  if(fifth)return fifth;
  const fourth=resolveChapterFour(world,state,intent,session.turns);
  if(fourth)return fourth;
  if (world.id === 'h' && followup(state)?.status === 'completed') {
    const chapter = resolveChapterThree(world, state, intent, session.turns) || resolveChapterTwo(world, state, intent);
    if (chapter) return chapter;
  }
  const opening = resolveOpening(world,state,intent);
  if (opening) return opening;
  if (pending === 'prism' && /^(?:no(?: thanks| thank you| not yet)?|not now|wait|hold on|i(?:'d| would) rather wait)[.! ,]*$/.test(text)) {
    delete state.conversation.offer;
    return say('Lin lowers the prism. “Then we wait. You don’t owe this crowd a performance.” No Qi is spent.');
  }
  if (followUp && keeperTarget && atArchive) {
    if(clues.length<2)return say('Wen Ruo closes the register. “Bring me the examiner’s observations first. I cannot identify your root before the examination.”');
    return say(clues.length >= 3 ? 'Wen Ruo leaves a finger between the pages. “' + rootLabel(world) + ' is what the folio calls it. The last bearer kept watch in the chamber beneath the plaza.”' :
      'Wen Ruo turns the folio toward you. “Lin can tell you what he saw. This is where we find out whether it’s happened before. Folio seven.”');
  }
  if (followUp && !keeperTarget && state.location === world.setting) {
    const repeated = state.conversation?.lastExplanation === clues.length;
    state.conversation = {...state.conversation, person: scene.npc, lastExplanation: clues.length};
    if (clues.length === 1) state.conversation.offer = 'prism';
    if (repeated && clues.length === 2 && !world.variant) {
      return say('Lin closes his fingers over the prism. “Think of it this way: an empty root would leave the light alone. Yours pulls it in. That is the difference. Let’s see what folio seven says before we name it.”');
    }
    return say(linExplain(world, clues.length) + (clues.length === 1 ? ' He waits for your answer. You can say “yes” or “not now”.' : ''));
  }
  const recoveryGoal=restGoal(text);
  if (recoveryGoal==='Qi')
    return say('Rest does not restore Qi. ' + (world.id==='h' ? 'Cultivate or use a Qi recovery technique to refill it. ' : '') + 'No time spent; nothing is queued.');
  if (recoveryGoal) {
    const goal=recoveryGoal;
    const energyTurns=Math.ceil((a.energyMax-a.energy)/restEnergy), hpTurns=Math.ceil((a.hpMax-a.hp)/restHp);
    const turns=Math.max(0,goal==='energy' ? energyTurns : goal==='HP' ? hpTurns : Math.max(energyTurns,hpTurns));
    const recovery=restRecovery(a);
    const full=goal==='HP and energy' ? 'Your HP and energy are already full.' : 'Your '+goal+' is already full.';
    return say((turns ? '**'+turns+' '+(turns===1 ? 'rest' : 'rests')+'** to refill '+goal+'. The next rest would '+
      recoveryText(recovery)+'. Send “Rest” to take one rest at a time.' : full)+
      ' Rest does not restore Qi. No time spent; nothing is queued.');
  }
  if (freeRest.test(text)) return say('Rest always takes 1 story turn. Checking recovery doesn’t. No time passed.');
  if (timedRest.test(text)) return say('Rest uses story turns, not minutes or hours. Send “Rest” to take one turn. No time passed.');
  if (restGoalRequest.test(text) || repeatRestRequest.test(text))
    return say('The game doesn’t queue repeated rests or wait for an event. Send “Rest” for one turn, or ask how many rests you need. No time spent.');
  if (restDurationQuestion.test(text) || restQuestion.test(text) || /^(?:rest|sleep|take a (?:break|rest)|catch (?:my|our) breath)\?$/.test(text)) {
    const recovery = restRecovery(a);
    return say((recovery.energy || recovery.hp ? 'Rest now and you would ' + recoveryText(recovery) + '.'
      : 'Your HP and energy are already full.') +
      ' Rest takes 1 turn and does not restore Qi. No time passed for this question.');
  }
  if (isGoalQuestion(intent)) {
    const next=state.ending?null:suggestions(world,state)[0];
    return say('**Current objective**\n\n' + objective() + (next?'\n\nNext available action: “'+next+'”.':'') + '\n\nNo time passed.');
  }
  if (type === 'stats') return say(statReport(state, text));
  if (type === 'advice') return say('**Choices you can act on**\n\n' + choices());
  if (type === 'meta') return say('**GM guidance**\n\n' + objective() + '\n\nFor the next scene, try: ' + suggestions(world, state)[0] + '.');
  if (type === 'help') return say(`You're at **${state.location}**. ${objective()}\n\nOne step you can take now: ${suggestions(world, state)[0]}.`);
  if (type === 'unclear') return commandHint(intent,[...suggestions(world,state),...availableTravel(coreMap(world,state))])??say('What would you like to try or ask? If you have a specific action in mind, name what you want to affect.\n\n' + choices());
  if (type === 'question') {
    if (/^(?:who (?:is )?(?:here|around|nearby)|who (?:else )?can i (?:talk|speak) to|who can i speak to)\b/.test(text)) {
      return say(atArchive ? 'Wen Ruo, the records keeper, is at the desk.' : state.location === world.setting ? scene.npc + (world.id==='h' ? ' and Guard Jae are here. ' : ' is here. ') + primary.intro : 'No one is here to speak with.');
    }
    const keeperLocation = /^(?:where\b|how (?:can|do|could) i (?:find|reach|get to|speak to|talk to)\b)/.test(text);
    if (world.id === 'h' && namedKeeper && (keeperLocation || /^who\b/.test(text))) {
      if (!hollowKeeperKnown(state)) return say('You have not met a records keeper yet. Follow the examination with Lin first.');
      if (keeperLocation) return say(atArchive ? 'Wen Ruo is here at the desk in the Sect Archive.' :
        'Wen Ruo is at the Sect Archive. Say “Go to Sect Archive” to visit him.');
      return say('Wen Ruo keeps the Sect Archive. He treats every borrowed folio as a debt someone has to repay.');
    }
    if (/\b(?:what (?:clues|evidence) (?:do i have|have i found)|show (?:me )?(?:my )?(?:clues|evidence)|what (?:do we know|have we learned)|clue log)\b/.test(text)) {
      return say(clues.length ? '**Evidence you have found**\n\n' + clues.map((clue, i) => (i + 1) + '. ' + clue).join('\n') : 'You have not collected any evidence yet.');
    }
    if (world.id === 'h' && /\b(?:spirit roots?|my roots?|root type|my (?:root )?elements?|my (?:root )?grade)\b/.test(text)) {
      return say(rootHeading(world,state) + '\n\n' + rootReading(world, clues.length));
    }
    if (/^who\b/.test(text) && npcNamed(text)) {
      state.conversation = {...state.conversation, person: scene.npc};
      return say(scene.npc + ' is at ' + world.setting + '. ' + primary.intro);
    }
    if (/\b(?:why|explain|mean|meaning)\b/.test(text) && /\b(?:that|this|it|pillar|prism|root|dark|light)\b/.test(text)) {
      if (world.variant) return say(rootHeading(world,state) + '\n\n' + rootReading(world, clues.length));
      if (world.id === 'h') return say(clues.length >= 3 ? 'The Hollow Star root absorbs ambient Qi. That explains why both the pillar and prism went dark. Folio seven links its last bearer to the chamber beneath the plaza.' : clues.length >= 2 ? 'Both the pillar and prism absorbed light around your Qi. That is evidence of an unusual root, not proof that you have no root. Folio seven in the Sect Archive is the next source to check.' : 'The examination has not established what your root is yet. Inspect the pillar and let Lin compare it with the prism.');
      return say(clues.at(-1) || objective());
    }
    if (/\b(?:where|find)\b/.test(text) && npcNamed(text)) return say(scene.npc + ' is at ' + world.setting + '.');
    if (/\b(?:where am i|current location)\b/.test(text)) return say('You are at **' + state.location + '**.');
    if (/\b(?:cultivat|meditat|train)/.test(text)) return say(world.id === 'h' ? 'Cultivating costs '+trainingTerms(world,state).cost+' energy and grants up to '+trainingTerms(world,state).gain+' Qi and 1 XP. Full Qi and enough XP advance a stage; a new realm also requires a trial.' : 'Training costs 4 energy and grants 1 XP.');
    if (/\b(?:clues?|evidence|roots?|pillar|happened)\b/.test(text)) return say(clues.at(-1) || objective());
    return say('I do not have an established answer to that yet. What you know so far: ' + (clues.at(-1) || objective()) + '\n\nYou can ask about ' + scene.npc + ', your evidence, your location, or training.');
  }
  if (type === 'dialogue') {
    if (keeperTarget) {
      if (!hollowKeeperKnown(state)) return say('You have not met a records keeper yet. Lin is here at the examination.');
      if (!atArchive) return say('Wen Ruo is at the Sect Archive.');
      state.conversation = {...state.conversation, person: keeper};
      if(clues.length<2)return say('Wen Ruo shifts a bundle of duty sheets. “Welcome to the archive. Finish the examination with Lin and bring his observations. Then we can look for a matching record.”');
      const notes = state.npcKnowledge[keeper] ?? [];
      if (/\b(?:warn|danger|protect|murder|order|ren)\b/.test(text)) {
        if (clues.length < 4 || !state.inventory.some(i=>i.name==='Ren’s signed order'&&Number.isSafeInteger(i.qty)&&i.qty>0)) return say('Wen Ruo keeps his finger on the line he was reading. “I hear you. But tell me first what you actually found.”');
        if (notes.includes('warned')) return say('Wen Ruo slips the key from his desk into a pocket. “I remember. The night shift can find me at the guard post.”');
        const warningCommand=/^(?:warn|tell|inform) (?:wen(?: ruo)?|(?:the )?(?:records? keeper|archivist)) (?:about|of) (?:the |ren's )?(?:signed order|requisition|murder plan|danger)[.! ]*$/.test(intent.text);
        if(!warningCommand||intent.deferred||intent.incompleteQuote||intent.text.includes('?'))
          return say('Wen Ruo looks at the register. “If you want me to take it to the guard post, warn me about the signed order directly.” No warning has been given.');
        state.npcKnowledge[keeper] = [...notes, 'warned'];
        return act('Wen Ruo reads the order twice. Then he locks the ledger and pockets the key. “For what it’s worth, I believe you. I’ll take the night register to the guard post. Bring that paper to Lin yourself.”');
      }
      if (/\b(?:folio|ledger|roots?|read|archive|it|that)\b/.test(text)) {
        return say(clues.length >= 3
          ? 'Wen Ruo closes folio seven. “Yes, it says ' + rootLabel(world) + '. I can tell you what a book says. I can’t tell you who you owe for being born with it.”'
          : 'Wen Ruo holds out two fingers. “Folio seven. Two hands when you turn the pages. That book is older than everyone who has ever told me to hurry.”');
      }
      return say('Wen Ruo finishes the line in his register. “I keep the archive. If you want gossip, try someone who doesn’t make people sign for it.”');
    }
    const approaching = /^(?:go|walk|head|approach|follow)\b/.test(text);
    if (state.location !== world.setting) {
      if (approaching && npcNamed(text)) state.location = world.setting;
      else return say(scene.npc + ' is back at ' + world.setting + '. You can go there and speak to them.');
    }
    const target = scene.npc.toLowerCase().split(' ');
    if (!target.some(part => new RegExp('\\b' + part + '\\b').test(text)) && !/^(say|reply)\s+["']/.test(text)) {
      return say('Who would you like to speak to? ' + scene.npc + ' is here.');
    }
    state.conversation = {...state.conversation, person: scene.npc};
    if (world.id === 'h' && /\b(?:afraid|frightened|scared|nervous|trust|keep.*secret|between us|thank)\b/.test(text)) {
      const notes = state.npcKnowledge[scene.npc];
      if (!notes.includes('trusted') && clues.length < 4) {
        notes.push('trusted');
        state.relationships[0].trust = Math.min(5, state.relationships[0].trust + 1);
        return act('Lin sets the prism down. “My own examiner made me repeat my test in front of thirty people. I still remember every laugh. We can do yours in private. You decide when.”');
      }
      return say('Lin shifts so the line cannot see your face. “I heard you the first time. I won’t announce anything you haven’t agreed to.”');
    }
    if (/^(?:greet|hello|wave|introduce)\b/.test(text)) return say(primary.approach + ' ' + primary.greeting);
    if (world.id === 'h' && clues.length === 1 && /\b(?:it|that|roots?|prism|test|evidence)\b/.test(text)) {
      state.conversation.offer = 'prism';
      return act((prismInvitation[world.variant] ?? prismInvitation.void) +
        ' He waits for your agreement. You can say “yes”, inspect the prism yourself, or ask another question.');
    }
    if (world.id === 'h' && followup(state)?.status === 'completed') return say('Lin confirms the chamber remains guarded and Ren is in custody. “Wen left a sealed letter for you. I didn’t open it.”');
    if (/\b(?:worried|afraid|concern|dark|why)\b/.test(text) && world.id === 'h' && clues.length < 4) {
      if (world.variant && clues.length < 3) {
        if (clues.length === 1) state.conversation.offer = 'prism';
        return say(linExplain(world, clues.length) + (clues.length === 1 ? ' You can say “yes” or “not now”.' : ''));
      }
      state.relationships[0].trust = Math.min(5, state.relationships[0].trust + 1);
      return act(clues.length >= 3 ? 'Lin lowers his voice. “Your root is real. What worries me now is the chamber mentioned in that folio. Look for signs that someone has disturbed its seal.”' : 'Lin turns the prism in his hand. “I am concerned because the pillar should reveal an element, not swallow the light. I will not declare your roots empty on one strange result. Compare the tests, then check the archive.”');
    }
    if (world.id === 'h' && clues.length >= 4 && /^(?:ask|question|talk|speak)\b/.test(text) &&
        /\b(?:murder|ren|order|evidence|proof)\b/.test(text)) {
      return say('Lin offers his hand. “That order could stop the murder. Show it to me when you want me to act. Until then, I’m listening.”');
    }
    state.npcKnowledge[scene.npc] = [...new Set([...state.npcKnowledge[scene.npc], ...clues.map((_, index) => index + 1)])];
    state.relationships[0].trust = Math.min(5, state.relationships[0].trust + 1);

    if (world.id === 'h' && clues.length >= 4) return say('Lin catches sight of the folded paper in your hand. “Is there something you want me to see?”');
    if (world.id === 'h' && clues.length >= 3) return act('“Folio seven explains your root,” Lin says. “The chamber entrance is beneath the Testing Plaza. Examine its seal, and bring me any evidence of tampering.”');
    return act(primary.approach + ' ' + (clues.length >= 2 ? scene.reply + ' The next lead is at **' + scene.site + '**.' : scene.reply));
  }
  if (action === 'investigate') {
    const evidenceGuard=prologueEvidenceGuard(world,state,scene,{...intent,text,type,action});
    if(evidenceGuard)return evidenceGuard;
    if (world.id==='h' && state.chapterTwo && /^(?:look around|look about|look)[.! ]*$/.test(text)) {
      return say(state.location===world.setting ? 'Lin’s hand is still on the pillar. Several disciples have stopped watching the test and started watching you. Jae waits by the stairs, brushing crumbs off his sleeve.' :
        state.location===chamber ? 'Lantern wax has dripped over the old seal. Below it are fresh marks from a tool.' :
        'Wen has a stack of unopened duty sheets on the desk. The older folios are behind him.');
    }
    if (world.id === 'h' && /\b(?:chamber|seal|order|requisition)\b/.test(text)) {
      if (clues.length < 3) return say('You have not found a lead to that chamber yet. Follow the pillar and prism evidence first.');
      if (state.location !== chamber) return say('Enter the Sealed Chamber from the Testing Plaza to examine it.');
      if (clues.length >= 4) return say('You already recorded the signed order. Bring it to Examiner Lin at the Testing Plaza.');
      const clue = 'A folded requisition sits behind the chamber seal. The stamp of quartermaster Ren authorizes a spare seal key and dismisses the second guard on the night of the third bell. In your first life everyone called it bad luck that Jae was alone. Now you can show Lin whose seal made sure of it.';
      clues.push(clue);
      state.inventory.push({name: 'Ren’s signed order', qty: 1});
      followup(state).description = 'Bring Ren’s signed order to Examiner Lin at the Testing Plaza so the sect can prevent the murder.';
      return act(clue);
    }
    const scope = {
      h: /\b(?:roots?|pillar|prism|archive|folio|evidence|clues?|area|plaza|stone|anomaly|test|record book|star-shaped fracture)\b/,
      t: /\b(?:badge|gate|reader|ledger|evidence|clues?|area|lobby)\b/,
      n: /\b(?:grille|lift|body|scene|evidence|clues?|area|coolant|camera|log)\b/,
      v: /\b(?:contract|seal|clause|ledger|records|evidence|clues?|area|desk)\b/,
      a: /\b(?:voice|speaker|wire|gate|radio|evidence|clues?|area|supplies|exits?)\b/,
      s: /\b(?:signal|relay|clock|carrier|log|evidence|clues?|area|call)\b/,
    };
    if (!scope[world.id].test(text)) return commandHint(intent,suggestions(world,state))??say('Which part of the scene are you investigating?\n\n' + choices());
    if (world.id==='h' && clues.length<3 && !/\b(?:roots?|evidence|clues?)\b/.test(text)) {
      if (/\b(?:pillar|stone)\b/.test(text) && clues.length>=1) return say('The star-shaped fracture is still there. To learn more, inspect the prism rather than the pillar again.');
      if (/\bprism\b/.test(text) && clues.length===0) return say('Lin hasn’t taken out the prism yet. Inspect the testing pillar first.');
      if (/\bprism\b/.test(text) && clues.length===2) return say('You already tested the prism. Lin’s lead is folio seven at the Sect Archive.');
      if (/\b(?:folio|archive)\b/.test(text) && clues.length<2) return say('Lin hasn’t found the right folio yet. Finish the pillar and prism tests first.');
    }
    if (clues.length >= 3) return say('You review the evidence already collected. ' + clues.at(-1));
    if (clues.length === 2 && state.location !== scene.site) return say('You need access to **' + scene.site + '** to follow that lead.');
    const clue = hidden.evidence[clues.length];
    if (state.conversation) delete state.conversation.offer;
    clues.push(clue);
    state.npcKnowledge[scene.npc] = [...new Set([...state.npcKnowledge[scene.npc], ...clues.slice(0, 2).map((_, index) => index + 1)])];
    state.quests[0].description = clue;
    if (clues.length === 3) {
      state.quests[0].status = 'completed';
      state.inventory.push({name: 'Investigation notes', qty: 1});
      state.factions[0].standing++;
      a.reputation++;
      unlockChamber(world, state);
    }
    return act(clue);
  }
  if (action === 'train') {
    if (world.id==='h') return cultivateStep(world,state);
    if (a.energy<4) return say('You need 4 energy to train. Rest first.');
    a.energy-=4;
    a.xp++;
    p.level = 1 + Math.floor(a.xp / 5);
    p.stage = p.level;
    p.realm = 'Level ' + p.level;
    return act(`You rehearse a steady stance and work through a controlled drill. You gain 1 XP and have ${a.energy} energy left.`);
  }
  if (action === 'rest') {
    const recovery = restRecovery(a);
    a.energy += recovery.energy;
    a.hp += recovery.hp;
    return act('You sit in a sheltered corner for one turn. ' +
      (recovery.energy || recovery.hp ? 'You ' + recoveryText(recovery) + '.' : 'Your HP and energy were already full.') +
      ` HP: ${a.hp}/${a.hpMax}. Energy: ${a.energy}/${a.energyMax}.`);
  }
  if (action === 'travel') {
    const places = prologuePlaces(world,state,scene);
    const targetName = stopName(text.replace(travelStart,''));
    const prologue = world.id==='h' && !state.chapterTwo;
    const aliases = {'archive':scene.site,'plaza':world.setting,'testing plaza':world.setting,'chamber':chamber};
    const target = prologue ? places.find(place => stopName(place)===targetName || aliases[targetName]===place) :
      places.find(place => text.includes(place.toLowerCase())) ||
      (world.id === 'h' && /\b(?:testing plaza|plaza)\b/.test(text) ? world.setting : undefined);
    const blocker=prologueBlock(world,state,target);
    if(blocker)return say(blocker);
    if (!target || target === state.location) return (!target?commandHint(intent,availableTravel(coreMap(world,state))):undefined)??say(`You are at ${state.location}. Reachable places: ${places.join(', ')}.`);
    state.previousLocation = state.location;
    state.location = target;
    if(prologue && target===scene.site && clues.length<2)state.npcKnowledge[keeper]=[...new Set([...(state.npcKnowledge[keeper]??[]),'met-archive'])];
    return act('You arrive at **' + target + '**. ' + (target === chamber ? 'The old stone seal has fresh tool marks. Inspect it for evidence.' : target === scene.site ? 'You can inspect the evidence here.' : scene.npc + ' is waiting.'));
  }
  if (world.id!=='h' && action === 'fight' && text.includes(scene.threat)) {
    const cost=4;
    if (a.hp<=0) return say('Your HP is 0. Rest to recover HP first. No time spent.');
    if (a.energy < cost) return say('You need to recover before fighting.');
    const total = randomInt(1, 21), dc = 12;
    a.energy -= cost;
    if (total >= dc) {
      a.xp += 2;
      return act(`You read the ${scene.threat}'s opening and land a clean hit. You gain 2 XP.`, {total, dc});
    }
    if (state.trainingShield) {
      state.trainingShield = false;
      delete state.trainingShieldSource;
      return act('Your shield catches the training effigy’s strike. You take no damage.', {total, dc});
    }
    a.hp = Math.max(0, a.hp - 6);
    return act(`The ${scene.threat} catches you off balance. You lose 6 HP.`, {total, dc});
  }
  return say(`Which target do you mean? You can challenge the ${scene.threat}, or choose another action.\n\n` + choices());
}
