/**
 * Authoritative world definitions. Lives ONLY on the server.
 * The hidden mystery truth (`truth`), clue graph and secrets are never sent to the browser
 * until the player has earned them; the client only receives `publicWorld()`.
 *
 * clue: { id, at, tags[], requires[], xp, title, text, prompt, next }
 *   at       location id where the clue can be found by investigating
 *   requires clue ids that must already be known
 *   prompt   message offered as a suggestion button
 * npc topic: { id, requires[], gives?, text, flag?, repeat? }
 * event: { id, turn, text, unless?, altText?, npcStatus?{}, faction?{}, moveNpc?{} , flag? }
 */

const L = (name, aliases, desc, ambient) => ({ name, aliases, desc, ambient });

export const WORLDS = {
  h: {
    id: 'h', icon: '⚔️', title: 'Path of the Hollow Star', genre: 'Cultivation',
    genres: ['Cultivation', 'Regression', 'Academy', 'Mystery'], playerName: 'Sayal', cultivation: true,
    premise: 'You return seven years into the past as an Outer Sect disciple. During your spirit-root examination, the ancient testing pillar goes completely dark—and you remember that a murder three days from now once triggered the sect civil war.',
    rules: 'Power must be earned. Fixed mystery truth. NPCs know only what they learn.',
    stakes: 'A murder three days from now (about turn 12) once started the sect civil war. Learning why the pillar went dark may let you stop it.',
    deadline: { turn: 12, text: 'the murder you remember from your first life' },
    start: 'plaza',
    startInventory: [{ id: 'token', name: 'Outer Sect Token', qty: 1 }],
    factions: { azure: 'Azure Sect (Outer Court)', elders: 'Inner Elders' },
    locations: {
      plaza: L('Testing Plaza', ['plaza', 'testing plaza', 'pillar', 'testing pillar', 'azure sect'], 'A wide stone plaza ringed by lanterns. The testing pillar stands dark at its centre.', ['A disciple in line shifts nervously and avoids looking at the dark pillar.', 'Wind drags lantern light across stone that is a little too quiet.']),
      records: L('Restricted Records Hall', ['records', 'records hall', 'archive', 'library', 'restricted records', 'hall'], 'A hushed hall of shelved ledgers. Only disciples with a reason are admitted.', ['Dust motes hang above shelves of sealed ledgers.', 'A brush scratches softly behind a screen of paper lanterns.']),
      courtyard: L('Outer Courtyard', ['courtyard', 'outer courtyard', 'dormitory', 'dorms', 'lanterns'], 'The outer disciples’ courtyard, lined with lantern posts and sleeping quarters.', ['Two disciples whisper and stop when you pass.', 'Someone has left a half-eaten bun on a stone bench.']),
      ridge: L('Star-Fall Ridge', ['ridge', 'star fall ridge', 'star-fall ridge', 'cliff', 'star fall'], 'A windswept ridge above the sect where a meteor once fell. Forbidden after dusk.', ['Cold wind carries a faint metallic tang.', 'Far below, the lanterns of the plaza look like scattered embers.']),
    },
    npcs: {
      gu: { id: 'gu', name: 'Examiner Gu', aliases: ['examiner', 'gu', 'examiner gu'], role: 'Spirit-root examiner', loc: 'plaza',
        topics: [
          { id: 'a', requires: ['c1'], text: 'Examiner Gu lowers his voice. "Forty years I have tested roots, and yours reflects nothing. If you want answers, the Restricted Records Hall keeps old examination ledgers. Wen Ruo guards them, and he will not open them without a reason."' },
        ],
        idle: ['Examiner Gu waves the next disciple forward. "The pillar has spoken. Do not make a scene."', 'Gu studies you over his spectacles. "If you have a question, ask it plainly."'] },
      wen: { id: 'wen', name: 'Wen Ruo', aliases: ['wen', 'wen ruo', 'records keeper', 'keeper'], role: 'Records Keeper', loc: 'records',
        topics: [
          { id: 'warn', requires: ['c4'], text: 'You tell Wen Ruo that Deputy Elder Han’s sleeve was dusted with silver. His brush stops. "Then I should not be alone in this hall at night." He quietly arranges to sleep in the Elders’ guesthouse.', flag: 'warned' },
        ],
        idle: ['Wen Ruo peers over his ledger. "Records are restricted. Come back with a reason, and a real one."', 'Wen Ruo keeps his voice low. "Ask your question. Quickly."'] },
      lin: { id: 'lin', name: 'Lin Yue', aliases: ['lin', 'lin yue', 'friend', 'disciple'], role: 'Outer disciple and friend', loc: 'courtyard',
        topics: [
          { id: 'a', requires: ['c3'], gives: 'c4', text: 'Lin Yue glances around and whispers. "Two nights ago I saw Wen Ruo arguing with Deputy Elder Han under the lanterns. Han’s sleeve was dusted with silver, like he had been digging in moonlight."' },
        ],
        idle: ['Lin Yue grins nervously. "Everyone is talking about the pillar. What did you do to it?"', 'Lin Yue shrugs. "If you learn anything, tell me. I will not tell anyone."'] },
      han: { id: 'han', name: 'Deputy Elder Han', aliases: ['han', 'han zhuo', 'deputy elder', 'deputy elder han', 'elder han', 'deputy'], role: 'Deputy Elder', loc: 'courtyard',
        topics: [],
        idle: ['Deputy Elder Han smiles thinly. "The pillar’s silence is none of an outer disciple’s concern."', 'Han’s eyes flick to the ridge and back. "Go back to your training."'] },
    },
    clues: {
      c1: { id: 'c1', at: 'plaza', tags: ['root', 'roots', 'pillar', 'spirit root', 'stone', 'light', 'test', 'anomaly'], requires: [], xp: 1, title: 'The pillar swallows light',
        text: 'You circulate a thin thread of Qi beside the dark pillar. It produces no elemental color; instead the stone seems to swallow the light around your fingers and a tiny star-shaped fracture appears beneath its surface. The examiner notices and immediately stops the next disciple from approaching. This is not behaving like a normal failed spirit-root test.',
        prompt: 'Try to find out what your roots are', next: 'A second test might show whether this repeats.' },
      c2: { id: 'c2', at: 'plaza', tags: ['root', 'roots', 'jade', 'spirit jade', 'test', 'examiner', 'sample', 'anomaly'], requires: ['c1'], xp: 1, title: 'The spirit-jade stays blank',
        text: 'A second spirit-jade test also refuses to show an element. The jade turns nearly transparent while black-silver motes gather inside it, the same star-shaped pattern you saw in the pillar. The examiner cannot classify it and quietly suggests that only the old ledgers in the Restricted Records Hall might name it.',
        prompt: 'Find out what your roots are', next: 'The Restricted Records Hall keeps the old examination ledgers.' },
      c3: { id: 'c3', at: 'records', tags: ['ledger', 'ledgers', 'records', 'record', 'archive', 'page', 'hollow', 'star', 'root', 'roots', 'old'], requires: ['c2'], xp: 2, title: 'The ledger with a page cut out',
        text: 'Wen Ruo finally lets you read the oldest examination ledger. One page has been cut out with a clean blade, but the margin note survives: “Hollow Star: absorbs the light other roots reflect. Instruments read it as nothing. Last recorded three hundred years ago, sealed by the founder.” Someone wanted this page gone.',
        prompt: 'Search the ledgers in the Restricted Records Hall', next: 'Who would cut a page out of a sealed ledger? Ask around the courtyard.' },
      c4: { id: 'c4', at: 'courtyard', tags: ['han', 'wen', 'argument', 'lantern', 'lanterns', 'sleeve', 'dust', 'silver', 'witness', 'deputy', 'elder', 'lin', 'courtyard', 'flagstones'], requires: ['c3'], xp: 2, title: 'Silver dust on Han’s trail',
        text: 'Under the lantern posts you find a trace of fine silver dust on the flagstones, exactly the same black-silver as the motes in the spirit-jade. Disciples confirm that Wen Ruo and Deputy Elder Han argued here two nights ago, and that Han has been climbing to Star-Fall Ridge after dark.',
        prompt: 'Investigate the lantern posts in the courtyard', next: 'Star-Fall Ridge is forbidden after dusk. Something up there is leaving this dust.' },
      c5: { id: 'c5', at: 'ridge', tags: ['ridge', 'fissure', 'shard', 'dust', 'residue', 'silver', 'vein', 'siphon', 'drain', 'light', 'meteor', 'star'], requires: ['c3', 'c4'], xp: 3, title: 'The star-shard is being drained',
        text: 'At the ridge a narrow fissure leaks silver light into a hand-carved channel, running down toward the plaza. A fragment of the fallen star lies under the Testing Plaza, and someone is siphoning it into a sealed jar. The same dust coats the channel. This is why the pillar went dark around you: a Hollow Star root pulls on the shard the way nothing else can.',
        prompt: 'Investigate the fissure on Star-Fall Ridge', next: 'You now understand what Han is protecting, and why Wen Ruo is in danger.' },
    },
    truth: {
      culprit: 'Deputy Elder Han Zhuo', victim: 'Records Keeper Wen Ruo',
      reveal: 'The pillar went dark because you carry a **Hollow Star root**, which absorbs elemental light instead of reflecting it. **Deputy Elder Han Zhuo** has been siphoning the fallen star-shard beneath the plaza and cut the ledger page that named your root. **Wen Ruo** noticed, and Han intends to silence him.',
      unlockedBy: ['c3', 'c4', 'c5'],
      next: 'Warn Wen Ruo before the murder, or keep gathering proof.',
    },
    secrets: [{ term: 'han zhuo', after: 'c4' }, { term: 'siphon', after: 'c5' }, { term: 'hollow star root', after: 'c3' }, { term: 'star-shard', after: 'c5' }],
    alertClues: ['c4', 'c5'],
    qa: [{ re: /\broots?\b|\bspirit root\b/, stages: [
      { needs: [], text: 'You do not know yet. Every sign so far says the pillar did not fail normally. Testing it again may show more.' },
      { needs: ['c1'], text: 'You have seen the pillar swallow light instead of showing an element. A second test is the obvious next step.' },
      { needs: ['c2'], text: 'Two independent tests show the same star-shaped anomaly. The old ledgers in the Restricted Records Hall might name it.' },
      { needs: ['c3'], text: 'The ledger calls it a **Hollow Star** root: it absorbs the light other roots reflect, which is why instruments read nothing.' },
    ] }],
    events: [
      { id: 'rumor', turn: 8, text: 'Rumor spreads through the sect that Deputy Elder Han has been seen climbing Star-Fall Ridge after dark.', flag: 'rumor' },
      { id: 'murder', turn: 12, unless: 'warned',
        text: 'A cry rises from the Restricted Records Hall. Wen Ruo is dead, and the sect’s mourning bell begins to toll. The civil war you remember has begun.',
        altText: 'Han Zhuo slips into the Records Hall at night, but Wen Ruo is gone from his desk. Han leaves empty-handed, and by morning the elders whisper that someone tried to break into the Hall.',
        npcStatus: { wen: 'dead' }, altNpcStatus: { han: 'exposed' }, faction: { azure: -10 }, altFaction: { elders: 5 } },
    ],
  },

  t: {
    id: 't', icon: '🗼', title: 'The Hundredth Floor', genre: 'System',
    genres: ['System', 'Tower', 'Hunter'], playerName: 'Sayal', cultivation: false,
    premise: 'Humanity has 30 days to clear ten floors. Your interface shows one impossible line: Attempt 100/100.',
    rules: 'Fixed mystery truth. The Tower follows consistent rules.',
    stakes: 'The 30-day tower countdown is running. Understanding Attempt 100/100 may be the only way to survive.',
    deadline: { turn: 8, text: 'the tower timer hits its first cull' },
    start: 'lobby', startInventory: [{ id: 'band', name: 'Interface Wristband', qty: 1 }],
    factions: { hunters: 'Hunter Guild', tower: 'The Tower' },
    locations: {
      lobby: L('Tower Lobby — Floor 1', ['lobby', 'tower lobby', 'floor 1', 'floor one'], 'A cavernous lobby of black glass. A countdown glows above the stairwell.', ['Other recruits murmur beside the glowing countdown.', 'The floor hums faintly with each passing second.']),
      stair: L('Stairwell Landing', ['stairwell', 'stairs', 'landing', 'stair'], 'A concrete landing where the stairs turn upward into dark.', ['Cold air drifts down the stairs.', 'Your footsteps echo longer than they should.']),
      gate2: L('Floor 2 Gate', ['floor 2', 'floor two', 'gate', 'second floor', 'gate 2'], 'A sealed gate with a pale seam at its center.', ['The gate hums like a held breath.', 'A faint draft leaks through the seam.']),
    },
    npcs: {
      iri: { id: 'iri', name: 'Warden Iri', aliases: ['iri', 'warden', 'warden iri'], role: 'Tower Warden', loc: 'lobby',
        topics: [{ id: 'a', requires: ['t2'], gives: 't3', text: 'Warden Iri says, "Welcome back, Sayal." You never gave her your name. Her smile freezes. "I mean—welcome. That is all."' }],
        idle: ['Warden Iri folds her hands. "Questions are free. Answers cost something."', 'Iri watches the countdown, not you.'] },
      kade: { id: 'kade', name: 'Recruit Kade', aliases: ['kade', 'recruit', 'recruit kade'], role: 'Fellow recruit', loc: 'lobby',
        topics: [], idle: ['Kade shrugs. "I only got here an hour ago. You look like you have done this before."'] },
    },
    clues: {
      t1: { id: 't1', at: 'lobby', tags: ['interface', 'attempt', 'log', 'system', 'window', 'wristband', 'band'], requires: [], xp: 1, title: 'Ninety-nine earlier attempts',
        text: 'Your interface log lists 99 earlier attempts, each ending on floor 7, each stamped in your own time signature.', prompt: 'Read the interface log', next: 'Something on the stairs may corroborate this.' },
      t2: { id: 't2', at: 'stair', tags: ['wall', 'mark', 'marks', 'scratch', 'handwriting', 'stairs', 'tally', 'stair'], requires: ['t1'], xp: 1, title: 'Tally marks in your handwriting',
        text: 'On the landing wall: ninety-nine tally groups scratched in handwriting that is unmistakably yours.', prompt: 'Inspect the stairwell wall', next: 'Warden Iri might react to this.' },
      t3: { id: 't3', at: 'lobby', tags: ['warden', 'iri', 'name', 'voice'], requires: ['t2'], xp: 2, title: 'The warden knows your name',
        text: 'Warden Iri used your name before you gave it, and flinched when you noticed. She has met you before.', prompt: 'Question Warden Iri', next: 'Look at the sealed gate on Floor 2.' },
      t4: { id: 't4', at: 'gate2', tags: ['door', 'floor', 'zero', 'hidden', 'gate', 'seam'], requires: ['t3'], xp: 3, title: 'The door marked 0',
        text: 'Behind the seam on the Floor 2 gate is a hidden door stamped 0. It opens only to someone whose attempt counter reads 100.', prompt: 'Examine the seam in the Floor 2 gate', next: 'You know now why the Tower resets.' },
    },
    truth: { culprit: 'Warden Iri', victim: 'The previous ninety-nine attempts',
      reveal: '**Warden Iri**, the first climber, rewinds the Tower each time you die to protect humanity. **Attempt 100** is the last rewind she can afford, and the door marked 0 leads to the room where the loop began.',
      unlockedBy: ['t3', 't4'], next: 'Confront Warden Iri, or open the door marked 0.' },
    secrets: [{ term: 'first climber', after: 't3' }, { term: 'rewinds the tower', after: 't4' }], alertClues: [], qa: [],
    events: [{ id: 'cull', turn: 8, text: 'The countdown flashes red. The first cull begins as the lobby doors seal.', flag: 'cull' }],
  },

  n: {
    id: 'n', icon: '🕵️', title: 'Neon City Detective', genre: 'Mystery',
    genres: ['Mystery', 'Cyberpunk'], playerName: 'Sayal', cultivation: false,
    premise: 'A locked-room murder occurs in a tower whose cameras show nobody entering or leaving.',
    rules: 'Fixed mystery truth. Evidence is concrete.',
    stakes: 'The tower will be unsealed soon and the suspect may leave the city.',
    deadline: { turn: 6, text: 'the tower seal is lifted' },
    start: 'scene', startInventory: [{ id: 'badge', name: 'Detective Badge', qty: 1 }, { id: 'rec', name: 'Pocket Recorder', qty: 1 }],
    factions: { police: 'Neon Ward Police', corp: 'Quill Dynamics' },
    locations: {
      scene: L('Neon Ward — Crime Scene 14', ['scene', 'crime scene', 'room', 'apartment', 'locked room'], 'A sealed penthouse office, tape across the door. The victim’s desk is untouched.', ['Rain taps the sealed window.', 'The air conditioner clicks with a pattern you almost recognise.']),
      lobby: L('Tower Lobby', ['lobby', 'tower lobby', 'foyer', 'elevator', 'elevators'], 'A mirrored lobby with four elevators and a bored security desk.', ['The security guard studiously ignores you.', 'An elevator chimes with no one inside.']),
      roof: L('Service Roof', ['roof', 'service roof', 'rooftop', 'service'], 'A wind-scoured service roof with maintenance hatches.', ['Neon bleeds across wet gravel.', 'A drone hovers far off.']),
    },
    npcs: {
      quill: { id: 'quill', name: 'Dr. Mara Quill', aliases: ['mara', 'quill', 'dr quill', 'doctor', 'dr mara quill', 'mara quill', 'partner'], role: 'Victim’s business partner', loc: 'lobby',
        topics: [], idle: ['Dr. Quill straightens her coat. "I wish I could help, Detective. I was in the lab all night."'] },
      pike: { id: 'pike', name: 'Officer Pike', aliases: ['pike', 'officer', 'officer pike', 'cop'], role: 'Responding officer', loc: 'scene',
        topics: [], idle: ['Officer Pike sighs. "Cameras show nobody in or out. I do not like it either."'] },
    },
    clues: {
      n1: { id: 'n1', at: 'scene', tags: ['camera', 'cameras', 'feed', 'footage', 'timestamp', 'door', 'room'], requires: [], xp: 1, title: 'The feed drifts forty minutes',
        text: 'The camera feed’s clock drifts by exactly forty minutes at the moment of death. It was a recording, not a live feed.', prompt: 'Inspect the camera footage', next: 'Check the room for another way out.' },
      n2: { id: 'n2', at: 'scene', tags: ['duct', 'vent', 'hatch', 'scratches', 'ceiling'], requires: ['n1'], xp: 1, title: 'Fresh scratches on the duct hatch',
        text: 'The ceiling duct hatch has fresh scratches and a smear of lab-grade disinfectant. Someone left through the ducts.', prompt: 'Examine the ceiling duct', next: 'Who could reach the ducts? Check the elevator access logs.' },
      n3: { id: 'n3', at: 'lobby', tags: ['badge', 'log', 'logs', 'elevator', 'access', 'quill'], requires: ['n2'], xp: 2, title: 'Quill’s badge on Elevator 2',
        text: 'The elevator logs show Dr. Mara Quill’s access badge used on Elevator 2 at 22:10, an hour before she says she left the lab.', prompt: 'Check the elevator access logs', next: 'A device made that recording. Search the service roof.' },
      n4: { id: 'n4', at: 'roof', tags: ['roof', 'service', 'recorder', 'loop', 'device', 'drive', 'hatch'], requires: ['n3'], xp: 3, title: 'The loop recorder',
        text: 'On the service roof, a loop recorder is hidden under a maintenance hatch, still warm. It holds the “empty” footage and Quill’s fingerprints.', prompt: 'Search the service roof', next: 'You can now prove how the room was “locked”.' },
    },
    truth: { culprit: 'Dr. Mara Quill', victim: 'The tower tenant',
      reveal: '**Dr. Mara Quill** looped the camera feed with a recorder, climbed out through the duct, and re-entered the lobby with her badge. The “locked room” was never locked.',
      unlockedBy: ['n3', 'n4'], next: 'Confront Dr. Quill with the recorder and the elevator logs.' },
    secrets: [{ term: 'mara quill', after: 'n3' }, { term: 'loop recorder', after: 'n4' }], alertClues: [], qa: [],
    events: [{ id: 'seal', turn: 6, text: 'The tower seal is lifted. Dr. Quill books a transit pass out of the Ward.', flag: 'seal' }],
  },

  v: {
    id: 'v', icon: '👑', title: 'The Villainess Refuses the Ending', genre: 'Romance Fantasy',
    genres: ['Villainess', 'Politics', 'Romance'], playerName: 'Sayal', cultivation: false,
    premise: 'You awaken one year before the trial that destroys your house. The engagement contract is already on your desk.',
    rules: 'Fixed mystery truth. Courtly consequences.',
    stakes: 'The preliminary hearing is approaching and the forged evidence will be presented.',
    deadline: { turn: 7, text: 'the preliminary hearing' },
    start: 'study', startInventory: [{ id: 'contract', name: 'Engagement Contract', qty: 1 }],
    factions: { house: 'Your House', court: 'The Imperial Court' },
    locations: {
      study: L('Your Study', ['study', 'desk', 'room', 'office'], 'Your quiet study, ledgers stacked neatly beside the engagement contract.', ['Candlelight steadies on the contract’s red seal.', 'A servant’s footsteps pass and fade.']),
      hall: L('Ballroom Gallery', ['hall', 'ballroom', 'gallery', 'ballroom gallery'], 'A gallery above the ballroom where the court gossips unseen.', ['Silk rustles below as nobles circle each other.', 'A violin tunes somewhere beneath you.']),
      archive: L('Chancellery Archive', ['archive', 'chancellery', 'chancellery archive', 'records'], 'A locked archive of land deeds and treaties.', ['Ink and wax scent the cold air.', 'A clerk dozes over a ledger.']),
    },
    npcs: {
      odile: { id: 'odile', name: 'Steward Odile', aliases: ['odile', 'steward', 'steward odile'], role: 'Household steward', loc: 'study', topics: [], idle: ['Odile bows. "The Chancellor’s courier has called twice this week, my lady."'] },
      voss: { id: 'voss', name: 'Chancellor Aldric Voss', aliases: ['voss', 'aldric', 'chancellor', 'chancellor voss', 'aldric voss'], role: 'Imperial Chancellor', loc: 'hall', topics: [], idle: ['The Chancellor inclines his head. "Such a pity about your House’s troubles, my lady."'] },
    },
    clues: {
      v1: { id: 'v1', at: 'study', tags: ['contract', 'seal', 'engagement', 'clause', 'document'], requires: [], xp: 1, title: 'The seal does not match',
        text: 'The seal on the engagement contract is the right shape but cut one notch too shallow. It is a copy, not the Crown’s true seal.', prompt: 'Inspect the engagement contract', next: 'Compare the ink and signature.' },
      v2: { id: 'v2', at: 'study', tags: ['ink', 'signature', 'forged', 'handwriting', 'page'], requires: ['v1'], xp: 1, title: 'A forger’s ink',
        text: 'The signature ink contains iron-gall of the kind sold only to the Chancellery. Your father’s real letters are in plain black.', prompt: 'Compare the signature ink', next: 'Gossip in the gallery might reveal who carried the document.' },
      v3: { id: 'v3', at: 'hall', tags: ['courier', 'servant', 'letter', 'rumor', 'gossip', 'servants'], requires: ['v2'], xp: 2, title: 'The Chancellor’s courier',
        text: 'A servant mutters that the Chancellor’s courier delivered the contract in the night, and that the Chancellor paid in advance for “quiet hands”.', prompt: 'Listen to the gossip in the gallery', next: 'The land deeds in the Chancellery Archive may show why.' },
      v4: { id: 'v4', at: 'archive', tags: ['ledger', 'land', 'deed', 'transfer', 'archive', 'records', 'deeds'], requires: ['v3'], xp: 3, title: 'The land transfer clause',
        text: 'The archived deeds show your House’s northern lands pre-signed over to a Chancellery trust the day after your trial.', prompt: 'Search the Chancellery archive', next: 'You can now prove who forged the contract.' },
    },
    truth: { culprit: 'Chancellor Aldric Voss', victim: 'Your House',
      reveal: '**Chancellor Aldric Voss** forged the contract and the trial evidence to seize your House’s northern lands through a Chancellery trust.',
      unlockedBy: ['v3', 'v4'], next: 'Bring the deeds and the ink samples to the court.' },
    secrets: [{ term: 'aldric voss', after: 'v3' }, { term: 'chancellery trust', after: 'v4' }], alertClues: [], qa: [],
    events: [{ id: 'hearing', turn: 7, text: 'A formal summons arrives: the preliminary hearing is set for dawn.', flag: 'hearing' }],
  },

  a: {
    id: 'a', icon: '☣️', title: 'Afterfall', genre: 'Survival',
    genres: ['Survival', 'Horror'], playerName: 'Sayal', cultivation: false,
    premise: 'The evacuation route closes and something outside the shelter starts imitating human voices.',
    rules: 'Fixed mystery truth. Resources are scarce.',
    stakes: 'The voice outside grows bolder each night.',
    deadline: { turn: 6, text: 'the voice learns another name' },
    start: 'shelter', startInventory: [{ id: 'torch', name: 'Flashlight', qty: 1 }, { id: 'ration', name: 'Ration Pack', qty: 2 }],
    factions: { survivors: 'Shelter Survivors', outside: 'The Voices' },
    locations: {
      shelter: L('Evacuation Shelter', ['shelter', 'bunker', 'common room', 'radio'], 'A cramped concrete shelter with a crackling radio and a sealed steel door.', ['The radio hisses with something like breathing.', 'Someone coughs behind a cot curtain.']),
      vents: L('Ventilation Corridor', ['vents', 'vent', 'corridor', 'ventilation', 'ventilation corridor'], 'A narrow corridor of grated vents above the shelter.', ['Salt crunches under your boots.', 'Cold air carries distant murmuring.']),
      gate: L('Sealed Gate', ['gate', 'sealed gate', 'door', 'steel door', 'outside'], 'The steel gate that seals the shelter from outside.', ['Something taps the metal three times and stops.', 'Mud has dried in a ring at the threshold.']),
    },
    npcs: {
      tomas: { id: 'tomas', name: 'Medic Tomas', aliases: ['tomas', 'medic', 'medic tomas'], role: 'Shelter medic', loc: 'shelter', topics: [], idle: ['Tomas rubs his eyes. "It said my daughter’s name last night. She is not out there."'] },
      rook: { id: 'rook', name: 'Rook', aliases: ['rook', 'survivor'], role: 'Wary survivor', loc: 'shelter', topics: [], idle: ['Rook keeps one hand on a pipe. "Do not open the gate. Whatever you hear."'] },
    },
    clues: {
      a1: { id: 'a1', at: 'shelter', tags: ['voice', 'voices', 'sound', 'recording', 'radio', 'outside'], requires: [], xp: 1, title: 'The voice repeats exact phrases',
        text: 'Replaying the recording, the voice repeats Tomas’s phrases with identical pauses. It is copying, not conversing.', prompt: 'Listen to the recording of the voice', next: 'Check the gate for physical traces.' },
      a2: { id: 'a2', at: 'gate', tags: ['prints', 'mud', 'door', 'gate', 'scratches', 'ground'], requires: ['a1'], xp: 1, title: 'Prints that stop at the gate',
        text: 'Mud prints circle the gate but never cross the salt ring someone laid at the threshold.', prompt: 'Examine the mud at the gate', next: 'Salt might also matter in the vents.' },
      a3: { id: 'a3', at: 'vents', tags: ['vent', 'vents', 'air', 'duct', 'salt', 'grate', 'grates'], requires: ['a2'], xp: 2, title: 'Salted vent grates',
        text: 'Every vent grate is crusted with old salt. Only one, near the roof, has been scraped clean.', prompt: 'Inspect the vent grates', next: 'Compare it with the radio log of names.' },
      a4: { id: 'a4', at: 'shelter', tags: ['log', 'radio', 'call', 'dana', 'names', 'list'], requires: ['a3'], xp: 3, title: 'The radio log of dead names',
        text: 'The radio log shows the voice only ever uses the names of people already dead. It has never called anyone still alive.', prompt: 'Study the radio log', next: 'You know what it is now, and what it cannot cross.' },
    },
    truth: { culprit: 'The mimic', victim: 'Lost survivors',
      reveal: 'The voice belongs to a **mimic** that reuses the voices of the dead. It cannot cross salt, so your safest route out is the one vent grate that is still clean.',
      unlockedBy: ['a3', 'a4'], next: 'Re-salt the scraped vent grate and plan the escape.' },
    secrets: [{ term: 'mimic', after: 'a3' }], alertClues: [], qa: [],
    events: [{ id: 'name', turn: 6, text: 'Outside the gate, the voice calls out a name you have not mentioned to anyone.', flag: 'name' }],
  },

  s: {
    id: 's', icon: '🚀', title: 'Signal Beyond Orion', genre: 'Science Fiction',
    genres: ['Sci-Fi', 'Exploration', 'Mystery'], playerName: 'Sayal', cultivation: false,
    premise: 'Your ship receives a distress call in your own voice dated forty-two years in the future.',
    rules: 'Fixed mystery truth. Physics is consistent.',
    stakes: 'The ship is on course for the Orion beacon in a few hours.',
    deadline: { turn: 8, text: 'the ship reaches the Orion beacon' },
    start: 'bridge', startInventory: [{ id: 'tablet', name: 'Survey Tablet', qty: 1 }],
    factions: { crew: 'Horizon Crew', survey: 'Survey Command' },
    locations: {
      bridge: L('Survey Ship Horizon — Bridge', ['bridge', 'cockpit', 'helm'], 'The Horizon’s bridge, bathed in the signal’s amber waveform.', ['Consoles chirp in a rhythm you are not sure is random.', 'Stars slide slowly past the viewport.']),
      lab: L('Signal Lab', ['lab', 'signal lab', 'laboratory'], 'A compact lab full of spectrum analysers.', ['The analyser ticks in time with the waveform.', 'A coffee cup has gone cold beside the console.']),
      hold: L('Cargo Hold', ['hold', 'cargo', 'cargo hold'], 'A cavernous hold stacked with survey beacons and probes.', ['Crates creak under their webbing.', 'Your boots ring on the steel deck.']),
    },
    npcs: {
      eun: { id: 'eun', name: 'Navigator Eun', aliases: ['eun', 'navigator', 'navigator eun'], role: 'Ship navigator', loc: 'bridge', topics: [], idle: ['Eun frowns at the chart. "Our course is perfect. That is what worries me."'] },
      horizon: { id: 'horizon', name: 'HORIZON', aliases: ['horizon', 'ship ai', 'ai', 'computer'], role: 'Ship AI', loc: 'lab', topics: [], idle: ['HORIZON replies in a level tone. "I cannot verify the timestamp. It is not corrupted."'] },
    },
    clues: {
      s1: { id: 's1', at: 'bridge', tags: ['signal', 'message', 'distress', 'timestamp', 'call'], requires: [], xp: 1, title: 'A timestamp forty-two years ahead',
        text: 'The signal’s timestamp is valid and authenticated by the ship’s own key—forty-two years in the future.', prompt: 'Analyze the signal', next: 'Run a voice analysis in the lab.' },
      s2: { id: 's2', at: 'lab', tags: ['voice', 'voiceprint', 'print', 'spectrum', 'analysis', 'audio'], requires: ['s1'], xp: 1, title: 'Your own voiceprint',
        text: 'The voiceprint matches yours at 99.8%, aged by decades. It is not a distress call but a warning: “Do not follow the beacon.”', prompt: 'Run a voiceprint analysis in the lab', next: 'Check whether the ship’s course is drifting.' },
      s3: { id: 's3', at: 'bridge', tags: ['nav', 'navigation', 'drift', 'course', 'star', 'chart', 'charts'], requires: ['s2'], xp: 2, title: 'The course keeps bending',
        text: 'The navigation chart shows the ship’s course bending a fraction of a degree toward Orion every hour with no thruster burn.', prompt: 'Check the navigation chart', next: 'The survey beacons in the hold may be the cause.' },
      s4: { id: 's4', at: 'hold', tags: ['beacon', 'buoy', 'survey', 'probe', 'log', 'manifest', 'beacons'], requires: ['s3'], xp: 3, title: 'The beacon is an attractor',
        text: 'The beacon’s manifest log shows it emitting a pull that bends every ship within range back through the same loop.', prompt: 'Examine the survey beacons in the cargo hold', next: 'You understand who sent the message, and why.' },
    },
    truth: { culprit: 'The Orion beacon', victim: 'The Horizon',
      reveal: 'The message comes from **your future self**, sent back as a warning. The **Orion beacon** is an attractor that pulls ships through a loop, and following it will repeat the cycle.',
      unlockedBy: ['s3', 's4'], next: 'Change course away from Orion before the pull becomes irreversible.' },
    secrets: [{ term: 'attractor', after: 's4' }, { term: 'future self', after: 's2' }], alertClues: [], qa: [],
    events: [{ id: 'pull', turn: 8, text: 'The Orion beacon’s pull strengthens. The ship shudders as it enters the beacon’s range.', flag: 'pull' }],
  },
};

/**
 * Endings. Once the truth is known, the player picks how to act on it. Each option is matched by `re`
 * against the normalised message; `late` (cultivation only) is used when the murder already happened.
 */
const FINALES = {
  h: { options: [
    { id: 'expose', message: 'Expose Deputy Elder Han before the elders', label: 'Expose Han before the elders', re: /\b(?:expose|accuse|denounce|confront)\b.*\bhan\b|\bhan\b.*\b(?:expose|accuse|denounce|confront)\b/,
      title: 'The Star Unveiled', lateTitle: 'Justice, Too Late',
      text: 'You stand before the assembled elders with the silver dust, the cut ledger and the drained channel as proof. Han Zhuo denies everything, until the elders open the sealed jar on the ridge and the star-shard answers your Hollow Star root with a pulse of silver light no one can fake. Han is dragged from the hall, and the civil war never begins.',
      warnedText: ' Wen Ruo stands beside you, alive, and his testimony seals it.',
      late: 'The elders listen with grave faces. Wen Ruo cannot be saved, but Han Zhuo is dragged from the hall in chains before the sect splits. The civil war you remember is stopped, at a terrible price.' },
    { id: 'quiet', message: 'Take the proof to Examiner Gu', label: 'Take the proof to Examiner Gu quietly', re: /\b(?:take|bring|show|give|carry)\b.*\b(?:proof|evidence)\b/,
      title: 'The Quiet Verdict', lateTitle: 'A Silent Grave',
      text: 'You lay the evidence before Examiner Gu in private. He has watched that pillar for forty years, and he quietly gathers three honest elders. Han is stripped of his post before he can run, and the star-shard is sealed beneath the plaza for good.',
      warnedText: ' Wen Ruo, safe in the guesthouse, confirms every detail.',
      late: 'Gu moves swiftly, but Wen Ruo is already gone. Han is removed without a public trial, and the sect mourns without ever learning why.' },
  ] },
  t: { options: [
    { id: 'confront', message: 'Confront Warden Iri', label: 'Confront Warden Iri', re: /\b(?:confront|accuse|face)\b.*\b(?:iri|warden)\b/, title: 'The Last Rewind',
      text: 'You tell Warden Iri you know about the ninety-nine attempts. She does not deny it. "I was the first to climb," she says, "and I could not bear to watch humanity fail again." Together you agree that attempt 100 will be the last, and this time you climb as partners.' },
    { id: 'door', message: 'Open the door marked 0', label: 'Open the door marked 0', re: /\bopen\b.*\bdoor\b|\bdoor\b.*\b(?:0|zero)\b/, title: 'The Door Marked Zero',
      text: 'You press your palm to the door marked 0. Your counter reads 100, and the door opens onto the room where the loop began. You step through alone, carrying all ninety-nine memories with you.' },
  ] },
  n: { options: [
    { id: 'confront', message: 'Confront Dr. Quill with the recorder', label: 'Confront Dr. Quill with the recorder', re: /\bconfront\b.*\bquill\b|\bquill\b.*\brecorder\b/, title: 'Case Closed',
      text: 'You set the warm loop recorder on the lobby desk in front of Dr. Quill, next to the elevator logs. She looks at the badge, then at you, and for the first time all night she has nothing to say. The locked room was never locked, and now everyone knows.' },
    { id: 'police', message: 'Hand the evidence to Officer Pike', label: 'Hand the evidence to Officer Pike', re: /\b(?:hand|give|bring|take|turn)\b.*\b(?:evidence|pike|police)\b/, title: 'By the Book',
      text: 'You hand the recorder and the logs to Officer Pike and walk him through the timeline. Quill is stopped at the transit gate with her ticket still in her hand. It is a clean arrest, and the case file will hold up.' },
  ] },
  v: { options: [
    { id: 'court', message: 'Present the deeds and ink samples to the court', label: 'Present the deeds to the court', re: /\b(?:present|bring|take)\b.*\b(?:court|deeds|hearing)\b/, title: 'The House Stands',
      text: 'At the preliminary hearing you lay the pre-signed deeds and the iron-gall ink samples before the judges. The Chancellor’s smile thins, then breaks. The forged contract is struck from the record, and your House keeps its northern lands.' },
    { id: 'chancellor', message: 'Confront Chancellor Voss privately', label: 'Confront Chancellor Voss privately', re: /\bconfront\b.*\b(?:voss|chancellor)\b/, title: 'A Quiet Bargain',
      text: 'You meet the Chancellor alone with the deeds in your sleeve. He understands at once what you could do with them. By morning the trust is dissolved, the hearing is withdrawn, and a very polite letter arrives promising never to trouble your House again.' },
  ] },
  a: { options: [
    { id: 'salt', message: 'Re-salt the clean vent grate', label: 'Re-salt the clean vent grate', re: /\bre ?salt\b|\bsalt\b.*\b(?:grate|vent)\b/, title: 'The Shelter Holds',
      text: 'You climb into the vents with a bag of rock salt and seal the one clean grate. That night the voice tries every name it knows, and none of them gets past the salt. The shelter stays shut, and everyone inside lives to see morning.' },
    { id: 'escape', message: 'Lead the survivors out through the vent', label: 'Lead the survivors out through the vent', re: /\b(?:lead|take|guide|evacuate)\b.*\b(?:survivors|vent|out)\b/, title: 'Out Before Dawn',
      text: 'You lead Tomas, Rook and the others through the ventilation corridor in single file, salt in every pocket. The voice calls from the dark, using the names of the dead, but not one of you answers. At the far grate there is grey morning light.' },
  ] },
  s: { options: [
    { id: 'turn', message: 'Change course away from Orion', label: 'Change course away from Orion', re: /\b(?:change|alter|turn|set)\b.*\b(?:course|away)\b|\bcourse\b.*\borion\b/, title: 'A New Heading',
      text: 'You and Navigator Eun plot a burn that fights the beacon’s pull. The Horizon shudders, strains, and slides out of the loop. Behind you the Orion beacon keeps singing, but your future self’s warning has finally been heard.' },
    { id: 'beacon', message: 'Destroy the Orion beacon', label: 'Destroy the Orion beacon', re: /\b(?:destroy|disable|shut|detonate|blow)\b.*\bbeacon\b/, title: 'The Silenced Beacon',
      text: 'You rig a survey probe with the hold’s entire reserve of charges and send it into the beacon. The signal in your own voice cuts off mid-word, and the loop breaks. For the first time, the future is not already written.' },
  ] },
};
for (const id of Object.keys(FINALES)) WORLDS[id].finale = FINALES[id];

export const WORLD_IDS = Object.keys(WORLDS);

export function getWorld(id) {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(WORLDS, id) ? WORLDS[id] : null;
}

/** Safe-for-browser summary: no clues, truth, secrets, or NPC topics. */
export function publicWorld(w) {
  return {
    id: w.id, icon: w.icon, title: w.title, genre: w.genre, genres: w.genres,
    setting: w.locations[w.start].name, playerName: w.playerName, premise: w.premise,
  };
}
