// Adapted from Claude's authored worlds at c714f51. All mystery data stays on the server.
const L = (name, aliases, desc, ambient) => ({name, aliases, desc, ambient});
export const authored = {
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
        topics: [{ id: 'a', requires: ['t2'], gives: 't3', text: 'Iri sees the dust on your sleeve. “You found the marks again.” She catches the last word too late. “I can’t give you another start. Go to the second-floor gate. Look for what the others walked past.”' }],
        idle: ['Warden Iri folds her hands. "Questions are free. Answers cost something."', 'Iri watches the countdown, not you.'] },
      kade: { id: 'kade', name: 'Recruit Kade', aliases: ['kade', 'recruit', 'recruit kade'], role: 'Fellow recruit', loc: 'lobby',
        topics: [], idle: ['Kade shrugs. "I only got here an hour ago. You look like you have done this before."'] },
    },
    clues: {
      t1: { id: 't1', at: 'lobby', tags: ['interface', 'attempt', 'log', 'system', 'window', 'wristband', 'band'], requires: [], xp: 1, title: 'Ninety-nine earlier attempts',
        text: 'Your interface log lists 99 earlier attempts, each ending on floor 7, each stamped in your own time signature.', prompt: 'Read the interface log', next: 'Something on the stairs may corroborate this.' },
      t2: { id: 't2', at: 'stair', tags: ['wall', 'mark', 'marks', 'scratch', 'handwriting', 'stairs', 'tally', 'stair'], requires: ['t1'], xp: 1, title: 'Tally marks in your handwriting',
        text: 'On the landing wall: ninety-nine tally groups scratched in handwriting that is unmistakably yours.', prompt: 'Inspect the stairwell wall', next: 'Warden Iri might react to this.' },
      t3: { id: 't3', at: 'lobby', tags: ['marks', 'tallies', 'stairwell', 'handwriting', 'earlier attempts', 'what she was looking for'], requires: ['t2'], xp: 2, title: 'Iri remembers an earlier climb',
        text: 'Iri knew about the marks before you told her. She said you found them again. The previous attempts are more than records.', prompt: 'Question Warden Iri', next: 'Look at the sealed gate on Floor 2.' },
      t4: { id: 't4', at: 'gate2', tags: ['door', 'floor', 'zero', 'hidden', 'gate', 'seam'], requires: ['t3'], xp: 3, title: 'The door marked 0',
        text: 'Behind the seam on the Floor 2 gate is a hidden door stamped 0. It opens only to someone whose attempt counter reads 100.', prompt: 'Examine the seam in the Floor 2 gate', next: 'The door answers to your last attempt. Ask Iri what happened or go through.' },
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
      scene: L('Neon Ward — Crime Scene 14', ['scene', 'crime scene', 'crime scene 14', 'room', 'apartment', 'locked room'], 'A sealed penthouse office, tape across the door. The victim’s desk is untouched.', ['Rain taps the sealed window.', 'The air conditioner clicks with a pattern you almost recognise.']),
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
    truth: { culprit: 'Dr. Mara Quill', victim: 'Ivo Senn, the tower tenant',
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
      tomas: { id: 'tomas', name: 'Medic Tomas', aliases: ['tomas', 'medic', 'medic tomas'], role: 'Shelter medic', loc: 'shelter', topics: [], idle: ['Tomas rubs his eyes. "It sounded like her. She’s asleep behind the curtain."'] },
      rook: { id: 'rook', name: 'Rook', aliases: ['rook', 'survivor'], role: 'Wary survivor', loc: 'shelter', topics: [], idle: ['Rook keeps one hand on a pipe. "Do not open the gate. Whatever you hear."'] },
    },
    clues: {
      a1: { id: 'a1', at: 'shelter', tags: ['voice', 'voices', 'sound', 'recording', 'radio', 'outside'], requires: [], xp: 1, title: 'The voice repeats exact phrases',
        text: 'Two calls on yesterday’s recording are identical, right down to the breath between words. Tonight’s voice can copy the way a living person sounds, but it repeats what it has heard. It isn’t answering.', prompt: 'Listen to the recording of the voice', next: 'Check the gate for physical traces.' },
      a2: { id: 'a2', at: 'gate', tags: ['prints', 'mud', 'door', 'gate', 'scratches', 'ground'], requires: ['a1'], xp: 1, title: 'Prints that stop at the gate',
        text: 'Mud prints circle the gate but never cross the salt ring someone laid at the threshold.', prompt: 'Examine the mud at the gate', next: 'Salt might also matter in the vents.' },
      a3: { id: 'a3', at: 'vents', tags: ['vent', 'vents', 'air', 'duct', 'salt', 'grate', 'grates'], requires: ['a2'], xp: 2, title: 'Salted vent grates',
        text: 'Every vent grate is crusted with old salt. Only one, near the roof, has been scraped clean.', prompt: 'Inspect the vent grates', next: 'Check the radio log to see where the voices come from.' },
      a4: { id: 'a4', at: 'shelter', tags: ['log', 'radio', 'call', 'dana', 'names', 'list'], requires: ['a3'], xp: 3, title: 'The list read over the radio',
        text: 'The names match the missing-person list read aloud at yesterday’s roll call. It heard those names here. Tomas’s daughter isn’t on the list, but she has spoken in the shelter.', prompt: 'Study the radio log', next: 'You know what it is now, and what it cannot cross.' },
    },
    truth: { culprit: 'The mimic', victim: 'Lost survivors',
      reveal: 'The voice belongs to a **mimic** that copies what it hears. The scraped grate is the gap in the salt barrier. You can patch it and stay, or leave through the corridor together, laying salt behind you as you go.',
      unlockedBy: ['a3', 'a4'], next: 'At the vents: replace the salt to hold the shelter, or lead everyone out together.' },
    secrets: [{ term: 'mimic', after: 'a3' }], alertClues: [], qa: [],
    events: [{ id: 'name', turn: 6, text: 'Outside the gate, the voice reads two names in the same flat tone as yesterday’s radio roll call.', flag: 'name' }],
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
      horizon: { id: 'horizon', name: 'HORIZON', aliases: ['horizon', 'ship ai', 'ai', 'computer'], role: 'Ship AI', loc: 'lab', topics: [], idle: ['HORIZON replies in a level tone. "I can compare the packet against the ship’s key, but a date written in a message is not a clock reading."'] },
    },
    clues: {
      s1: { id: 's1', at: 'bridge', tags: ['signal', 'message', 'distress', 'timestamp', 'call'], requires: [], xp: 1, title: 'A timestamp forty-two years ahead',
        text: 'The ship’s own key signed this exact message. Its date says forty-two years in the future, but the signature doesn’t prove when the message was sent.', prompt: 'Analyze the signal', next: 'Run a voice analysis in the lab.' },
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

const finales = {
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
    { id: 'salt', at: 'vents', message: 'Re-salt the clean vent grate', label: 'Re-salt the clean vent grate', re: /\bre ?salt\b|\bsalt\b.*\b(?:grate|vent)\b/, title: 'The Shelter Holds',
      text: 'You climb into the vents with a bag of rock salt and seal the one clean grate. That night the voice tries every name it knows, and none of them gets past the salt. The shelter stays shut, and everyone inside lives to see morning.' },
    { id: 'escape', at: 'vents', message: 'Lead the survivors out through the vent', label: 'Lead the survivors out through the vent', re: /\b(?:lead|take|guide|evacuate)\b.*\b(?:survivors|vent|out)\b/, title: 'Out Before Dawn',
      text: 'You lead Tomas, Rook and the others through the ventilation corridor in single file, salt in every pocket. The last person lays a fresh line of salt. A voice calls from the dark, but nobody answers it. At the far grate there is grey morning light.' },
  ] },
  s: { options: [
    { id: 'turn', message: 'Change course away from Orion', label: 'Change course away from Orion', re: /\b(?:change|alter|turn|set)\b.*\b(?:course|away)\b|\bcourse\b.*\borion\b/, title: 'A New Heading',
      text: 'You and Navigator Eun plot a burn that fights the beacon’s pull. The Horizon shudders, strains, and slides out of the loop. Behind you the Orion beacon keeps singing, but your future self’s warning has finally been heard.' },
    { id: 'beacon', message: 'Destroy the Orion beacon', label: 'Destroy the Orion beacon', re: /\b(?:destroy|disable|shut|detonate|blow)\b.*\bbeacon\b/, title: 'The Silenced Beacon',
      text: 'You rig a survey probe with the hold’s entire reserve of charges and send it into the beacon. The signal in your own voice cuts off mid-word, and the loop breaks. For the first time, the future is not already written.' },
  ] },
};
const finalePlaces = {
  t: {confront: 'lobby', door: 'gate2'},
  n: {confront: 'lobby', police: 'scene'},
  v: {court: 'court', chancellor: 'hall'},
  a: {salt: 'vents', escape: 'vents'},
  s: {turn: 'bridge', beacon: 'hold'},
};
authored.v.locations.court = L('Court Hearing', ['court', 'hearing', 'courtroom'], 'A long desk stands under the Crown’s coat of arms.', ['Light falls in narrow bars across the stone.']);
for (const [id, world] of Object.entries(authored)) {
  world.authored = true;
  world.finale = finales[id];
  for (const option of world.finale.options) option.at = finalePlaces[id][option.id];
}
// The initial lobby announcement says only what the player has already heard.
authored.t.events[0].text = 'The countdown flashes red. The first cull begins and the lobby lights switch to emergency power.';
