import crypto from 'node:crypto';
import { plain } from './template-text.js';

/**
 * Custom adventures (free, deterministic, no AI). The player supplies a genre, setting, hero name,
 * companion and goal; the server fills a fixed mystery template (4-clue chain, 3 places, 3 characters,
 * 2 endings). The same inputs always rebuild the identical world, so the browser never needs the
 * hidden clue graph and a save is bound to its inputs through the world id.
 */

import {CUSTOM_GENRES, sanitizeCustom, CUSTOM_SUPPLIES, supplyDescription} from '../public/custom-setup.js';
export {CUSTOM_GENRES, sanitizeCustom};

const T = {
  Fantasy: {
    icon: '\u{1F9D9}', ally: 'Mira', goal: 'uncover who is poisoning the realm',
    villains: ['Lord Varek', 'Archmage Selene Voss', 'Baron Thorne'], informants: ['Archivist Pell', 'Scholar Imre', 'Sage Odalys'],
    vRole: 'Respected patron', iRole: 'Scholar',
    premise: 'You arrive in {S} as {H}, with {A} at your side, chasing a single goal: {G}. But the people of {S} are keeping a secret that stands in your way.',
    loc: [
      ['Market Square', ['market square', 'market', 'square'], 'The bustling heart of {S}, where rumors travel faster than coin.', ['A merchant haggles loudly over a cracked pot.', 'Pigeons scatter as a cart rattles past.']],
      ['Old Library', ['old library', 'library', 'scrolls'], 'A dusty library of crumbling scrolls beneath {S}.', ['Dust drifts through a single shaft of light.', 'Somewhere a page turns by itself.']],
      ['Watchtower', ['watchtower', 'tower'], 'A weathered tower overlooking every road into {S}.', ['Wind hums through the arrow slits.', 'A banner snaps overhead.']],
    ],
    clues: [
      ['Search the stalls in the Market Square', ['stalls', 'stall', 'market', 'square', 'crowd', 'rumor', 'coin', 'coins', 'search'], 'Strange coins in the market', 'Among the stalls of {S} you find coins stamped with an unfamiliar crest, always traced back to one patron. {A} murmurs that this is tied to your goal: “{G}”.', 'The Old Library may explain whose crest this is.'],
      ['Study the scrolls in the Old Library', ['scroll', 'scrolls', 'library', 'crest', 'records', 'study', 'books', 'shelves', 'old'], 'The crest in the records', 'In the Old Library you match the crest to a sealed register. Three pages have been torn out, and the margin names only a title: {V}. Someone wanted this connection forgotten.', 'Ask {I} about the missing pages.'],
      ['Ask {I} about the missing pages', ['pages', 'page', 'missing', 'torn'], 'The page that survived', 'A single surviving page names {V} as the one behind the trouble in {S}, and marks the Watchtower as their hiding place.', 'Examine the rooms in the Watchtower.'],
      ['Examine the rooms in the Watchtower', ['tower', 'watchtower', 'rooms', 'room', 'chest', 'examine', 'ledger', 'proof', 'floor'], 'Proof in the watchtower', 'Beneath the Watchtower floor you find {V}’s ledger and a sealed writ. Together with the surviving page, it proves everything. {A} grins at you. “Now we can end this.”', 'Decide how to confront {V}.'],
    ],
    topic: '{I} glances at the door and lowers their voice. “{V} paid me to burn those pages. I kept one. Whatever ‘{G}’ means to you, it ends where this page begins.”',
    truth: '**{V}** has been manipulating {S} from the shadows, hiding the truth behind forged registers and bought silence. Your goal, “{G}”, only became possible once you exposed them.',
    next: 'Confront {V}, or take the proof to the authorities.',
    ends: [
      ['Confront {V} with the proof', /\bconfront\b/, 'The Truth Unveiled', 'You stride into the Watchtower and lay the ledger on the table. {V} tries to bluster, but {A} reads aloud the names and dates until the room falls silent. {S} is safe, and your goal, “{G}”, can finally move forward.'],
      ['Take the proof to the authorities', /^(?:take|bring|hand|give|deliver|report)\b(?=.*\b(?:proof|evidence|ledger|page)\b)(?:\s+(?:the )?(?:authorities|magistrate|guards)\b|.*\bto (?:the )?(?:authorities|magistrate|guards)\b)/, 'Justice by the Book', 'You carry the ledger and the surviving page to the proper authorities. {V} is arrested before dawn, and {S} learns the truth through a fair hearing instead of a brawl. “{G}” follows naturally.'],
    ],
  },
  'Sci-Fi': {
    icon: '\u{1F680}', ally: 'Kai', goal: 'find out why the station went dark',
    villains: ['Director Hale', 'Chief Engineer Rourke', 'Admiral Kesh'], informants: ['Technician Juno', 'Analyst Pryce', 'Cadet Lio'],
    vRole: 'Senior officer', iRole: 'Crew member',
    premise: 'You wake aboard {S} as {H}. {A} is the only person who answers your call, and your goal is clear: {G}. The logs say nothing happened, and that is the first lie.',
    loc: [
      ['Command Deck', ['command deck', 'command', 'deck', 'bridge'], 'The command deck of {S}, lit by drifting status holograms.', ['A status hologram flickers and corrects itself.', 'The deck hums with a pitch just below hearing.']],
      ['Engineering Bay', ['engineering bay', 'engineering', 'bay'], 'A humming bay where {S} keeps its power cores alive.', ['Coolant ticks through a pipe overhead.', 'A warning light blinks once, then stops.']],
      ['Airlock Gallery', ['airlock gallery', 'airlock', 'airlocks', 'gallery'], 'A cold gallery of sealed airlocks and black viewports.', ['Frost creeps along a viewport seal.', 'Stars wheel slowly beyond the glass.']],
    ],
    clues: [
      ['Inspect the logs on the Command Deck', ['log', 'logs', 'deck', 'command', 'console', 'records', 'inspect', 'data', 'status'], 'A log that was edited', 'The command logs of {S} hide a gap of eleven minutes that someone edited out, using a senior authorization code.', 'The Engineering Bay keeps the raw power records.'],
      ['Scan the power records in the Engineering Bay', ['power', 'records', 'scan', 'engineering', 'bay', 'core', 'cores', 'readings'], 'The missing power draw', 'The raw readings show a hidden power draw during the missing minutes, routed to the Airlock Gallery. Something was done there that nobody was meant to see.', 'Ask {I} what they saw at the airlocks.'],
      ['Ask {I} about the airlocks', ['airlocks', 'airlock', 'witness', 'saw'], 'A witness at the airlocks', '{I} puts it on record: {V} was at the airlocks during the missing minutes.', 'Examine the sealed airlocks in the Airlock Gallery.'],
      ['Examine the sealed airlocks in the Airlock Gallery', ['airlock', 'airlocks', 'gallery', 'sealed', 'case', 'examine', 'viewport', 'seal', 'panel'], 'The sealed case', 'Behind a service panel you find a sealed case, still cold. Inside are {V}’s access keys and proof of what {S} has been used for.', 'Decide how to act on this.'],
    ],
    topic: '{I} swallows hard. “I saw {V} at the airlocks that night, carrying a sealed case. I was told to forget it. But ‘{G}’, you deserve to know.”',
    truth: '**{V}** used the quiet hours aboard {S} to smuggle something dangerous, and erased the logs to hide it. Everything you found points to them.',
    next: 'Confront {V}, or alert the whole crew.',
    ends: [
      ['Confront {V} on the Command Deck', /\bconfront\b/, 'Command Restored', 'You step onto the Command Deck and set the sealed case in front of {V}. {A} plays back the edited log beside the true one. With the whole deck watching, {V} has nowhere to go, and “{G}” is finally answered.'],
      ['Alert the whole crew', /^(?:alert|broadcast)\b.*\b(?:crew|everyone|shipwide|ship-wide)\b/, 'Open Channel', 'You broadcast the logs, the readings and the case contents to every screen aboard {S}. By the time {V} reaches the airlock, the crew is waiting. There are no more secrets on this ship.'],
    ],
  },
  Mystery: {
    icon: '\u{1F575}', ally: 'Sam', goal: 'solve the case no one wants solved',
    villains: ['Mr. Ashcroft', 'Dr. Lenore Vale', 'Inspector Crane'], informants: ['Bartender Nell', 'Courier Fitch', 'Clerk Dunmore'],
    vRole: 'Prominent citizen', iRole: 'Local witness', at: [0, 2, 1, 2],
    premise: 'You are {H}, and a case has landed on your desk in {S}. With {A} backing you up, your goal is simple to say and hard to do: {G}. Everyone you meet is hiding something.',
    loc: [
      ['The Scene', ['the scene', 'scene', 'crime scene'], 'The place in {S} where it all began, still marked by torn tape.', ['A draft lifts the tape and lets it fall.', 'Something drips steadily in the next room.']],
      ['Back-Alley Bar', ['back alley bar', 'bar', 'alley', 'tavern'], 'A dim bar in {S} where people talk quietly and tip loudly.', ['Glasses clink under low conversation.', 'A jukebox plays something slow and sad.']],
      ['Records Office', ['records office', 'records', 'office'], 'A cramped records office, files stacked to the ceiling.', ['A clock ticks too loudly.', 'Paper rustles in the dark.']],
    ],
    clues: [
      ['Search the scene for overlooked details', ['scene', 'search', 'details', 'floor', 'desk', 'window', 'detail', 'overlooked', 'tape'], 'A detail the police missed', 'Under the tape you find a torn receipt wedged behind the desk, dated the night everything began, for an item that should not exist in {S}. {A} bags it carefully.', 'The Records Office can trace who bought it.'],
      ['Check the purchase records in the Records Office', ['records', 'record', 'office', 'purchase', 'receipt', 'check', 'files', 'file', 'ledger'], 'The buyer’s name is blacked out', 'The records office confirms the sale, but the buyer’s name has been inked over by a careful hand. Someone at the bar was talking about it. Ask {I}.', 'Ask {I} about the receipt.'],
      ['Ask {I} about the receipt', ['receipt', 'visitor', 'asks', 'talk'], 'The visitor everyone fears', '{I} confirms that {V} has been quietly silencing everyone who asks about the receipt.', 'Examine the locked drawer in the Records Office.'],
      ['Examine the locked drawer in the Records Office', ['drawer', 'locked', 'folder', 'sealed', 'safe', 'examine', 'records', 'office', 'proof'], 'The unredacted file', 'Behind the clerk’s desk is a locked drawer. Inside, the unredacted purchase record shows {V}’s signature in full.', 'Decide how to use the file.'],
    ],
    topic: '{I} wipes a glass slowly. “Everyone who asks about that receipt gets a visit from {V}. Your goal, ‘{G}’, runs straight through them.”',
    truth: '**{V}** bought the item and has been covering the trail ever since, silencing anyone who asked questions in {S}.',
    next: 'Confront {V} with the file, or take it to the newspapers.',
    ends: [
      ['Confront {V} with the file', /\bconfront\b/, 'Case Closed', 'You lay the unredacted file on the table in front of {V}. {A} reads the dates aloud. For a long moment the room is silent, and then {V} stops pretending. “{G}” is solved.'],
      ['Take the file to the newspapers', /^(?:take|bring|send|give|deliver)\b(?=.*\b(?:file|proof|record|evidence)\b)(?:\s+(?:the )?(?:newspapers?|press|papers|reporter)\b|.*\bto (?:the )?(?:newspapers?|press|papers|reporter)\b)/, 'Front Page', 'You deliver the file to the morning paper. By noon, all of {S} is reading {V}’s signature in print. There is no hiding place left, and the case is closed in public.'],
    ],
  },
  Horror: {
    icon: '\u{1F56F}', ally: 'Ellis', goal: 'survive the night and learn what is in the house',
    villains: ['Father Aldous', 'Warden Brandt', 'Elder Marta'], informants: ['Keeper Wynn', 'Gravedigger Moss', 'Old Pip'],
    vRole: 'Caretaker', iRole: 'Frightened resident',
    premise: 'You arrive at {S} as {H}, with {A} close behind. Your goal: {G}. The doors lock behind you, and something below is listening.',
    loc: [
      ['Entrance Hall', ['entrance hall', 'entrance', 'hall', 'door'], 'The cold entrance hall of {S}, where the portraits all face the wall.', ['A floorboard creaks where no one is standing.', 'Your breath fogs in the still air.']],
      ['Cellar', ['cellar', 'basement'], 'A damp cellar beneath {S}, lit by a single bulb.', ['Water drips somewhere out of sight.', 'Something scrapes slowly behind the wall.']],
      ['Attic', ['attic', 'loft'], 'A cramped attic under {S}’s roof, thick with dust and old trunks.', ['Dust sifts down from the rafters.', 'A trunk lid lifts a finger’s width and settles again.']],
    ],
    clues: [
      ['Inspect the scratches on the Entrance Hall door', ['scratches', 'scratch', 'door', 'hall', 'entrance', 'inspect', 'marks', 'wood', 'floor'], 'Scratches from the inside', 'Deep scratches mark the inside of the door of {S}: whatever made them was trying to get out, not in. {A} goes pale.', 'Something is stirring below. Check the Cellar.'],
      ['Search the Cellar for what was locked away', ['cellar', 'search', 'locked', 'crate', 'crates', 'chains', 'basement', 'stairs', 'down'], 'A cell with fresh chains', 'In the cellar you find a cell with fresh chains, still warm to the touch. Someone has been feeding what was kept here. Ask {I} who has been coming down.', 'Ask {I} who has been coming down here.'],
      ['Ask {I} who has been coming down here', ['coming', 'down', 'visitor', 'lantern', 'feeds'], 'The one who feeds it', '{I} reveals that {V} has been feeding what lives in {S} every night.', 'Examine the old trunk in the Attic.'],
      ['Examine the old trunk in the Attic', ['attic', 'trunk', 'old', 'examine', 'journal', 'chest', 'diary', 'dust'], 'The journal in the attic', 'In the trunk is {V}’s journal: a record of a bargain made long ago, and the ritual that can end it.', 'Decide how to end this.'],
    ],
    topic: '{I} trembles. “{V} comes every night with a lantern and a bowl. I was told that if I spoke of it, it would come for me. ‘{G}’, that is how it began.”',
    truth: '**{V}** made a bargain with the thing beneath {S} and has been feeding it to keep the place alive. The journal also holds the way to break it.',
    next: 'Burn the journal and seal the cellar, or confront {V} at the cellar door.',
    ends: [
      ['Burn the journal and seal the cellar', /^(?:(?:burn|destroy)\b.*\bjournal\b|seal\b.*\bcellar\b)/, 'The Bargain Broken', 'You carry the journal down to the cellar, burn it in the cell, and seal the door with {A} holding the lantern. The scraping behind the wall stops. For the first time in years, {S} is quiet.'],
      ['Confront {V} at the cellar door', /\bconfront\b/, 'What the Dark Wanted', 'You stand with {A} at the cellar door as {V} descends with the bowl. You say the name from the journal aloud. The dark answers, and it does not want the bowl any more. It wants {V}.'],
    ],
  },
  'Romance': {
    icon: '💌', ally: 'Mina', goal: 'uncover who is sending the anonymous letters',
    villains: ['Student Council Head Reika', 'Rival Dante', 'Senior Cassian'], informants: ['Classmate Tomo', 'Club Mate Theo', 'Librarian Noor'],
    vRole: 'Popular senior', iRole: 'Classmate',
    premise: 'You are {H}, new at {S}, with {A} cheering you on. Anonymous letters keep appearing and your goal is to {G}. Everyone has a theory, and someone is playing games with hearts.',
    loc: [
      ['Courtyard', ['courtyard', 'garden', 'yard'], 'The sunlit courtyard of {S}, where everyone pretends not to watch each other.', ['Petals drift across the stone path.', 'Laughter echoes from a far bench.']],
      ['Music Room', ['music room', 'music', 'room'], 'A quiet music room in {S}, with a piano that never quite stays in tune.', ['A single note hangs in the air.', 'Sheet music rustles on a stand.']],
      ['Rooftop', ['rooftop', 'roof'], 'The rooftop of {S}, the one place nobody is supposed to go.', ['Wind tugs at your sleeve.', 'The city lights blink far below.']],
    ],
    clues: [
      ['Search the courtyard for dropped letters', ['courtyard', 'search', 'letters', 'letter', 'dropped', 'garden', 'envelope'], 'A letter with a pressed flower', 'Under a bench in the courtyard you find a letter sealed with a pressed flower of a kind only the music room window box grows. {A} whispers that this is tied to your goal: “{G}”.', 'Compare the handwriting in the Music Room.'],
      ['Study the handwriting in the Music Room', ['music', 'room', 'handwriting', 'study', 'notes', 'sheet', 'piano', 'compare'], 'Handwriting that matches', 'In the Music Room the handwriting on the sheet music matches the letters, but the signature has been scratched out. Someone close to the piano knows who wrote them.', 'Ask {I} about the handwriting.'],
      ['Ask {I} about the handwriting', ['handwriting', 'writer', 'letters', 'sender'], 'The sender has a name', '{I} hesitates, then admits that {V} has been writing the letters to steer everyone’s feelings.', 'Examine the locked locker on the Rooftop.'],
      ['Examine the locked locker on the Rooftop', ['rooftop', 'roof', 'locker', 'locked', 'examine', 'box', 'envelopes', 'proof'], 'The unsent letters', 'On the Rooftop you open a locker full of unsent letters in {V}’s own hand. They explain everything. {A} squeezes your hand. “Now you can decide what to do.”', 'Decide how to face {V}.'],
    ],
    topic: '{I} twists a sleeve. “{V} wrote those letters. They thought it was harmless. Please, whatever ‘{G}’ means to you, be kind.”',
    truth: '**{V}** has been writing the letters to nudge everyone at {S} together or apart, afraid of speaking honestly. Your goal, “{G}”, was answered the moment you found the locker.',
    next: 'Confront {V} gently, or confess everything at the festival.',
    ends: [
      ['Confront {V} gently on the Rooftop', /\bconfront\b/, 'Heart to Heart', 'You find {V} on the Rooftop and set the letters between you. {A} waits at the stairs. After a long silence {V} laughs, a little shakily, and apologises. “{G}” ends with a friend instead of an enemy.'],
      ['Read the letters aloud at the festival', /^(?:read|present)\b(?=.*\bletters?\b).*\b(?:aloud|festival|publicly)\b/, 'Confession Night', 'At the festival you take the stage and read the letters aloud. The hall goes quiet, then someone starts clapping. {V} steps up beside you, and the secret becomes the best story at {S}.'],
    ],
  },
  'Isekai': {
    icon: '🌀', ally: 'Pera', goal: 'find out why you were summoned',
    villains: ['Chancellor Orm', 'High Priest Daar', 'Duke Valen'], informants: ['Guildmaster Pera', 'Scribe Quill', 'Gate Keeper Sunn'],
    vRole: 'Royal advisor', iRole: 'Guild contact',
    premise: 'You open your eyes in {S} as {H}, with {A} the first person to speak to you. Everyone says you are a hero. Your goal: {G}. But the story they tell does not add up.',
    loc: [
      ['Summoning Hall', ['summoning hall', 'summoning', 'hall', 'circle'], 'A vaulted hall in {S} where a glowing circle still hums.', ['The circle pulses like a heartbeat.', 'Candle smoke curls toward the ceiling.']],
      ['Guild Hall', ['guild hall', 'guild', 'board'], 'A loud guild hall in {S}, walls covered in quest notices.', ['Adventurers argue over a map.', 'A bell rings for a new quest.']],
      ['Sealed Gate', ['sealed gate', 'gate', 'seal'], 'An ancient gate on the edge of {S}, wrapped in chains of light.', ['The chains of light hum softly.', 'The air beyond the gate tastes of ash.']],
    ],
    clues: [
      ['Inspect the summoning circle', ['summoning', 'circle', 'inspect', 'runes', 'hall', 'glyphs', 'floor', 'markings'], 'A circle drawn backwards', 'The runes of the summoning circle in {S} are drawn backwards: it was built to bring someone in, and to keep them from leaving. {A} swallows. “This is tied to your goal: ‘{G}’.”', 'The Guild Hall keeps the records of past summonings.'],
      ['Check the quest board in the Guild Hall', ['guild', 'hall', 'board', 'quest', 'check', 'records', 'notices', 'summonings'], 'Heroes who never returned', 'Old notices on the board list heroes summoned before you, and none of them returned. Someone ordered the quests to go unanswered. Ask {I}.', 'Ask {I} about the missing heroes.'],
      ['Ask {I} about the missing heroes', ['heroes', 'missing', 'hero', 'summoned'], 'The one who ordered it', '{I} lowers their voice: {V} signed every summoning order and every closure.', 'Examine the Sealed Gate.'],
      ['Examine the Sealed Gate', ['gate', 'sealed', 'examine', 'chains', 'seal', 'proof'], 'The hero’s seal', 'At the Sealed Gate you discover that {V} has been feeding each hero’s strength into the seal and calling it a sacrifice. The proof is carved into the stone.', 'Decide how to end this.'],
    ],
    topic: '{I} glances at the guild door. “{V} signed them all. I was told the heroes retired. Whatever ‘{G}’ is, you are next.”',
    truth: '**{V}** has been summoning heroes to power the seal on the gate and hiding what happens to them. Your goal, “{G}”, is the reason you can break the cycle.',
    next: 'Confront {V} at the gate, or break the seal with the guild.',
    ends: [
      ['Confront {V} at the Sealed Gate', /\bconfront\b/, 'The Hero Who Stayed', 'You face {V} at the Sealed Gate with the guild at your back. {A} reads the carved proof aloud. {V} cannot undo what the stone remembers, and the summoning stops for good. “{G}” is answered.'],
      ['Break the seal with the guild', /^(?:break|shatter)\b.*\bseal\b/, 'A New Pact', 'You and the guild break the seal together. The heroes’ strength flows home and the gate stays shut on its own terms. {V} loses their hold, and {S} writes a new law.'],
    ],
  },
  'Action': {
    icon: '⚔', ally: 'Rex', goal: 'climb the tower and reach the top floor',
    villains: ['Guild Master Drake', 'Rank-One Hunter Kael', 'Examiner Voss'], informants: ['Porter Ash', 'Registrar Lune', 'Rookie Dex'],
    vRole: 'Top-ranked hunter', iRole: 'Veteran',
    premise: 'You are {H}, a newly awakened hunter at {S}, with {A} as your partner. Your goal: {G}. The ranking system says you are weak, but someone changed your numbers.',
    loc: [
      ['Gate Lobby', ['gate lobby', 'lobby', 'gate'], 'The busy lobby of {S}, full of hunters checking their ranks.', ['A board flickers with new rankings.', 'Armor clanks as hunters push past.']],
      ['Training Floor', ['training floor', 'training', 'floor'], 'A scarred training floor in {S}, dented by years of practice.', ['A practice dummy swings slowly.', 'Chalk dust hangs in the air.']],
      ['Vault', ['vault', 'archive', 'records vault'], 'A locked vault beneath {S} where every hunter’s test is stored.', ['A lock clicks somewhere unseen.', 'Cold metal shelves line the walls.']],
    ],
    clues: [
      ['Scan the ranking board in the Gate Lobby', ['lobby', 'gate', 'ranking', 'board', 'scan', 'ranks', 'rank', 'numbers', 'list'], 'A rank that was edited', 'The ranking board in {S} shows your score was lowered by exactly the amount a senior key can change. {A} frowns. “This is tied to your goal: ‘{G}’.”', 'Test the damage on the Training Floor.'],
      ['Test your strength on the Training Floor', ['training', 'floor', 'test', 'strength', 'dummy', 'practice', 'measure'], 'Power the system missed', 'On the Training Floor your strikes break every dummy at a level well above your listed rank. Someone has been hiding your real numbers. Ask {I}.', 'Ask {I} who edits the rankings.'],
      ['Ask {I} who edits the rankings', ['rankings', 'edits', 'edit', 'numbers', 'rank'], 'The hand behind the numbers', '{I} tells you that only {V} has the key to change a rank.', 'Search the Vault for your original test.'],
      ['Search the Vault for your original test', ['vault', 'search', 'original', 'test', 'records', 'file', 'proof'], 'Your original results', 'In the Vault you find your original test results, untouched. They prove {V} lowered your rank to keep you off the tower roster.', 'Decide how to claim your place.'],
    ],
    topic: '{I} checks the corridor. “Only {V} holds the key. Ranks go down for people who might beat theirs. ‘{G}’, they know you could.”',
    truth: '**{V}** edited your rank so you could never join the climb, afraid of being beaten. The vault holds the real numbers.',
    next: 'Challenge {V} openly, or file the results with the hunter council.',
    ends: [
      ['Challenge {V} on the Training Floor', /\b(?:challenge|duel|face)\b/, 'Rank Restored', 'You call {V} out in front of every hunter on the Training Floor. The duel is short, and the truth is louder than the fight. Your rank is restored, and the tower roster has your name on it.'],
      ['File the results with the council', /^(?:file|submit|report|give|deliver)\b(?=.*\b(?:results?|proof|evidence)\b)(?:\s+(?:the )?(?:hunter )?council\b|.*\b(?:with|to) (?:the )?(?:hunter )?council\b)/, 'By the Book', 'You file the original results with the hunter council. The review takes a night. In the morning your rank is corrected and {V} is stripped of the key. “{G}” is within reach.'],
    ],
  },
  'Slice of Life': {
    icon: '🍜', ally: 'Haru', goal: 'save your small shop before the festival',
    villains: ['Rival Chef Bruno', 'Landlord Mr. Kessel', 'Critic Odette'], informants: ['Neighbor Yuki', 'Delivery Boy Piku', 'Grandma Oma'],
    vRole: 'Local rival', iRole: 'Neighbor',
    premise: 'You are {H}, running a small shop in {S}, with {A} helping out. Your goal: {G}. Lately ingredients vanish and orders get cancelled, and someone is clearly behind it.',
    loc: [
      ['Shop Kitchen', ['shop kitchen', 'kitchen', 'shop'], 'The warm little kitchen at the heart of {S}, smelling of broth and bread.', ['A kettle starts to sing.', 'Steam fogs the window.']],
      ['Morning Market', ['morning market', 'market', 'stalls'], 'The morning market near {S}, where everyone knows everyone’s business.', ['A fishmonger shouts the day’s prices.', 'Baskets bump past you in the crowd.']],
      ['Storeroom', ['storeroom', 'pantry', 'cellar'], 'The cool storeroom behind the shop, shelves half bare.', ['A shelf creaks under a single jar.', 'Cool air smells of spice.']],
    ],
    clues: [
      ['Check the pantry shelves in the Shop Kitchen', ['kitchen', 'shop', 'check', 'pantry', 'shelves', 'shelf', 'ingredients', 'supplies'], 'Ingredients that went missing', 'Shelf by shelf, the same three ingredients keep vanishing from {S}, always the ones your signature dish needs. {A} frowns. “This is tied to your goal: ‘{G}’.”', 'Ask around at the Morning Market.'],
      ['Search the Morning Market for who has been buying them up', ['market', 'morning', 'search', 'buying', 'stalls', 'stall', 'ingredients', 'buyer'], 'A buyer who pays double', 'At the market a vendor admits someone has been paying double for exactly those ingredients. Ask {I} who it was.', 'Ask {I} who is buying the ingredients.'],
      ['Ask {I} who is buying the ingredients', ['buying', 'buyer', 'ingredients', 'who'], 'The name on the order', '{I} confirms the orders are in {V}’s name.', 'Examine the Storeroom for the stolen stock.'],
      ['Examine the Storeroom for the stolen stock', ['storeroom', 'pantry', 'examine', 'stock', 'crates', 'stolen', 'proof'], 'The hidden stock', 'Behind a false wall in {V}’s storeroom you spot sacks stamped with your shop’s mark. It is all there, and it proves what happened.', 'Decide how to handle {V}.'],
    ],
    topic: '{I} lowers their basket. “It was {V}. They said it was just business. If ‘{G}’ matters to you, do not let them get away with it.”',
    truth: '**{V}** has been hoarding the ingredients your shop needs so that {S} would think you could not deliver. The stolen stock is the proof.',
    next: 'Talk to {V} kindly, or win the cooking contest in front of everyone.',
    ends: [
      ['Talk to {V} kindly in the Morning Market', /\b(?:talk|speak|kindly|forgive)\b/, 'A Fair Trade', 'You bring a plate of the dish itself and set it in front of {V}. The talk is awkward and honest, and by closing time the stock is back and the two shops share a stall. “{G}” becomes a joint success.'],
      ['Win the cooking contest at the festival', /^(?:win|cook|serve)\b.*\b(?:contest|festival)\b/, 'Festival Champion', 'You serve the dish at the festival with the recovered ingredients, and {S} lines up for seconds. {V} tastes it, nods, and admits defeat. The shop is saved.'],
    ],
  },
  'Historical': {
    icon: '🏯', ally: 'Akio', goal: 'clear your name at court',
    villains: ['Minister Fujiwara', 'Lady Shigeko', 'Captain Raiden'], informants: ['Archivist Sen', 'Court Poet Rei', 'Gardener Haku'],
    vRole: 'Court official', iRole: 'Court witness',
    premise: 'You are {H}, a minor courtier at {S}, with {A} as your only ally. Your goal: {G}. A theft has been blamed on you, and the court moves fast against the unlucky.',
    loc: [
      ['Palace Gallery', ['palace gallery', 'gallery', 'palace', 'corridor'], 'A long gallery of painted screens in {S}, where whispers never quite stop.', ['Silk robes whisper along the floor.', 'A screen creaks as someone listens behind it.']],
      ['Garden Pavilion', ['garden pavilion', 'garden', 'pavilion'], 'A moonlit pavilion in the gardens of {S}.', ['A koi breaks the pond’s surface.', 'Lanterns sway in the evening wind.']],
      ['Archive Hall', ['archive hall', 'archive', 'archives', 'scrolls'], 'A silent archive in {S}, thick with the smell of old ink.', ['A brush rests on a half-written page.', 'Paper rustles though the air is still.']],
    ],
    clues: [
      ['Examine the painted screens in the Palace Gallery', ['gallery', 'palace', 'screens', 'screen', 'examine', 'painting', 'paintings', 'paint'], 'A screen that was moved', 'One screen in the gallery of {S} has been moved, and behind it is a smear of ink in the shape of a seal. {A} whispers that this is tied to your goal: “{G}”.', 'The Garden Pavilion may show who passed there.'],
      ['Search the Garden Pavilion for footprints', ['garden', 'pavilion', 'search', 'footprints', 'prints', 'path', 'ground'], 'Footprints to the archive', 'In the Pavilion you find footprints in the damp earth, leading from the gallery to the Archive Hall, and a fallen ink-stained sleeve. Ask {I}.', 'Ask {I} about the sleeve.'],
      ['Ask {I} about the sleeve', ['sleeve', 'ink', 'stained', 'fabric'], 'Whose sleeve', '{I} recognises the silk at once: it belongs to {V}’s household.', 'Study the records in the Archive Hall.'],
      ['Study the records in the Archive Hall', ['archive', 'hall', 'study', 'records', 'scrolls', 'register', 'proof'], 'The altered register', 'In the Archive Hall the register that names you has been rewritten in a hand that matches {V}’s. Held to the lamp, the original text shows through.', 'Decide how to clear your name.'],
    ],
    topic: '{I} bows low. “That sleeve is {V}’s. I was told never to say so. ‘{G}’, you should hear it before the council does.”',
    truth: '**{V}** framed you for the theft by rewriting the register, trusting that nobody would hold it to the light.',
    next: 'Confront {V} before the court, or present the register to the Emperor.',
    ends: [
      ['Confront {V} before the court', /\bconfront\b/, 'Name Cleared', 'You stand before the court and hold the register to the lamp. The original text shows plainly. {V} cannot explain the sleeve or the seal, and your name is cleared. “{G}” is done.'],
      ['Present the register to the Emperor', /^(?:present|petition|give|deliver)\b(?=.*\b(?:register|proof|evidence)\b)(?:\s+(?:the )?emperor\b|.*\bto (?:the )?emperor\b)/, 'Imperial Justice', 'You take the register to the Emperor in private audience. The ruling is swift and quiet: {V} is dismissed and your name is restored by decree.'],
    ],
  },
  'Supernatural': {
    icon: '👹', ally: 'Kuro', goal: 'bind the monster haunting the village',
    villains: ['Shrine Master Oda', 'Summoner Zane', 'Merchant Hollis'], informants: ['Villager Mei', 'Fox Spirit Nuri', 'Monk Tadeo'],
    vRole: 'Respected summoner', iRole: 'Village witness',
    premise: 'You are {H}, a wandering summoner arriving in {S}, with {A} beside you. Your goal: {G}. The villagers blame a monster, but its tracks do not match the damage.',
    loc: [
      ['Village Shrine', ['village shrine', 'shrine', 'village'], 'A mossy shrine at the edge of {S}, ringed with paper charms.', ['A paper charm flutters though there is no wind.', 'Incense smoke leans toward the trees.']],
      ['Forest Path', ['forest path', 'forest', 'path', 'woods'], 'A winding forest path outside {S}, where the trees lean in.', ['Branches creak overhead.', 'Something small watches from the ferns.']],
      ['Bone Market', ['bone market', 'market', 'bones'], 'A night market near {S} where odd goods change hands.', ['A vendor hisses a price.', 'Lanterns glow green in the mist.']],
    ],
    clues: [
      ['Inspect the charms at the Village Shrine', ['shrine', 'village', 'charms', 'charm', 'inspect', 'paper', 'talismans'], 'Charms that were cut', 'The paper charms at the shrine of {S} were cut by a blade, not torn by claws. Someone removed the protection on purpose. {A} growls. “This is tied to your goal: ‘{G}’.”', 'Trace the tracks along the Forest Path.'],
      ['Trace the tracks on the Forest Path', ['forest', 'path', 'tracks', 'follow', 'trail', 'prints', 'track'], 'Tracks that stop at a boot print', 'On the Forest Path the monster’s tracks end at the print of a human boot, and a scrap of silk. Ask {I}.', 'Ask {I} about the boot print.'],
      ['Ask {I} about the boot print', ['boot', 'print', 'silk', 'who'], 'A summoner’s boot', '{I} says only {V} wears boots like that.', 'Search the Bone Market for the cutting blade.'],
      ['Search the Bone Market for the cutting blade', ['market', 'bone', 'search', 'blade', 'knife', 'vendor', 'proof'], 'The blade and the bill', 'At the Bone Market a vendor produces the blade and a receipt: {V} bought it the night before the first attack. It is the last proof you need.', 'Decide how to deal with {V} and the monster.'],
    ],
    topic: '{I} whispers. “It is not the monster. {V} wanted the village afraid. ‘{G}’, you must bind the right thing.”',
    truth: '**{V}** cut the shrine’s charms and staged the attacks to make {S} dependent on a hired summoner. The monster is only a frightened guardian.',
    next: 'Confront {V} at the shrine, or calm the monster with the charm.',
    ends: [
      ['Confront {V} at the Village Shrine', /\bconfront\b/, 'The Real Monster', 'You call {V} out at the shrine and lay the blade and the receipt on the altar. The villagers hear everything. {V} flees, and the monster stays quiet. “{G}” is answered.'],
      ['Calm the monster with the charm', /^(?:calm|bind|soothe)\b.*\b(?:monster|guardian)\b/, 'Guardian Restored', 'You walk the Forest Path alone and hold the charm out to the guardian. It lowers its head. With protection renewed, the village is safe, and {V}’s plan collapses.'],
    ],
  },
};

const fill = (s, v) => String(s).replace(/\{([SHAGVI])\}/g, (_, k) => v[k]);

// Optional witness follow-ups for newly generated worlds. Preset scenes keep their authored motives.
const witnessMotives = {
  Fantasy: '{I} smooths the saved page. “I took the money. That is why I kept my mouth shut. But I could not bring myself to burn the last page. Now at least someone else has seen it.”',
  'Sci-Fi': '{I} glances at the duty roster. “One signature can send me back to quarters and erase my access. I wanted somebody to have the raw power record first, so my word would not be all we had.”',
  Mystery: '{I} turns the glass upside down. “People stopped coming in after they asked questions. I was afraid I would be next. You have the receipt, so I can finally point to something more than a rumor.”',
  Horror: '{I} holds the lantern farther from the stairs. “I heard it answer when I said a name. I thought keeping quiet would keep me safe. But the door stayed locked anyway.”',
  Romance: '{I} folds the corner of a note. “I thought telling everyone would only spread another rumor. I should have told the people who got hurt instead. Please give them the chance to speak for themselves.”',
  Isekai: '{I} watches the quest notices sway. “I believed the retirement orders. I wanted to believe them. Seeing all those unanswered notices together made it harder to keep pretending.”',
  Action: '{I} runs a finger along the practice score. “I need my rank to join a crew. If I speak without a real test record, my name can vanish too. That is why I waited until you tested your strength.”',
  'Slice of Life': '{I} adjusts their basket. “I depend on the same people for my own orders. I was scared one complaint would cost me a week of work. Then I saw how empty your shelves had become.”',
  Historical: '{I} lowers their eyes toward the sleeve. “I still have to cross the gallery tomorrow. If I speak alone, nobody will admit they heard me. Take what I said to the records, where there can be proof.”',
  Supernatural: '{I} touches a frayed charm. “Everyone trusted the person who promised protection. I was afraid they would say I brought the trouble here. Those tracks gave me something I could actually show you.”',
};

// A custom aim is a role-playing aspiration; the fixed chapter resolves only its
// actual conflict. Keep the original input in the digest and never infer an ending
// for an arbitrary goal that the engine does not track.
const chapterGoals={
  Fantasy:'uncover who hid the records in the realm',
  'Sci-Fi':'find out why the station logs were erased',
  Mystery:'trace the receipt and expose the hidden buyer',
  Horror:'discover and break the bargain beneath the house',
  Romance:'discover who wrote the anonymous letters',
  Isekai:'discover what happened to the summoned heroes',
  Action:'prove your true rank and earn a place on the roster',
  'Slice of Life':'recover the missing stock and save the shop',
  Historical:'clear your name by uncovering the stolen record',
  Supernatural:'discover who removed the village protection',
};
export function buildCustomWorld(input, {preset=false} = {}) {
  const p = sanitizeCustom(input);
  const t = T[p.genre];
  const digest = crypto.createHash('sha256').update(JSON.stringify([p.genre, p.setting, p.hero, p.companion, p.goal])).digest();
  // Preserve the exact legacy identity and character seed when no distinct title is supplied.
  const legacyIdentity = p.supplies && !preset ? crypto.createHash('sha256').update(JSON.stringify([p.genre,p.setting,p.hero,p.companion,p.goal,p.title||'', 'opening',p.opening||'', 'supplies',p.supplies])).digest() : p.opening && !preset ? crypto.createHash('sha256').update(JSON.stringify([p.genre,p.setting,p.hero,p.companion,p.goal,p.title||'', 'opening',p.opening])).digest() : p.title && !preset ? crypto.createHash('sha256').update(JSON.stringify([p.genre,p.setting,p.hero,p.companion,p.goal,p.title])).digest() : digest;
  const identity = !preset&&p.keepsake ? crypto.createHash('sha256').update(JSON.stringify([legacyIdentity,'keepsake',p.keepsake,p.keepsakeNote||''])).digest() : legacyIdentity;
  const keepsake = !preset&&p.keepsake ? {name:p.keepsake,note:p.keepsakeNote||'',item:'Keepsake: '+p.keepsake} : null;
  const supply = !preset&&p.supplies ? CUSTOM_SUPPLIES[p.supplies] : null;
  const id = 'c-' + identity.toString('hex').slice(0, 32);
  const V = t.villains[digest[10] % t.villains.length];
  const I = t.informants[digest[11] % t.informants.length];
  const A = p.companion || t.ally;
  const personalGoal=!preset && p.goal && plain(p.goal)!==plain(chapterGoals[p.genre]) ? p.goal : '';
  const chapterGoal=personalGoal ? chapterGoals[p.genre] : p.goal || t.goal;
  const v = { S: p.setting, H: p.hero, A, G: chapterGoal, V, I };
  const f = s => fill(s, v);
  const words = name => plain(name).split(' ').filter(w => w.length >= 3);
  const locIds = ['l1', 'l2', 'l3'];
  const locations = Object.fromEntries(t.loc.map((l, i) => [locIds[i], { name: l[0], aliases: l[1], desc: f(l[2]), ambient: l[3] }]));
  const cat = ['x1', 'x2', 'x3', 'x4'];
  const at = t.at || [0, 1, 1, 2];
  const clues = Object.fromEntries(t.clues.map((c, i) => [cat[i], {
    id: cat[i], at: locIds[at[i]], tags: c[1], requires: i === 0 ? [] : [cat[i - 1]], xp: i === 0 ? 1 : i === 1 ? 1 : i === 2 ? 2 : 3,
    title: f(c[2]), text: f(c[3]), prompt: f(c[0]), next: f(c[4]),
  }]));
  const npcs = {
    ally: { id: 'ally', name: A, aliases: [...new Set([...words(A), 'companion', 'friend', 'ally'])], role: 'Your companion', loc: 'l1', topics: [],
      idle: [`${A} nods. “I am with you, ${p.hero}. Where to next?”`, `${A} keeps watch. “Let us stay focused: ${v.G}.”`] },
    inf: { id: 'inf', name: I, aliases: [...words(I),...(!preset&&p.genre==='Isekai'?['guild contact','guild clerk','clerk']:[])], role: t.iRole, loc: 'l2', topics: [{ id: 'a', requires: ['x2'], gives: 'x3', text: f(!preset && p.genre==='Horror' ? '{I} cups the lantern flame. “{V} comes down every night with a bowl. Once I heard the dark call in the caretaker’s voice before they reached the stairs. I was told not to speak of it. Whatever is down there, it knows names.”' : !preset && p.genre==='Romance' ? '{I} turns the sheet music over. “I watched {V} copy a line someone had said in confidence. Then the same line came back in an unsigned letter to somebody else. I thought it would stop. It didn’t.”' : t.topic), ...(!preset ? {why:f(witnessMotives[p.genre])} : {}) }],
      idle: [`${I} keeps their eyes down. “I do not want any trouble.”`, `${I} shrugs. “Ask me when you know what to ask.”`] },
    vil: { id: 'vil', name: V, aliases: words(V), role: t.vRole, loc: 'l1', topics: [],
      idle: [`${V} smiles thinly. “I hear you have been asking questions in ${p.setting}.”`, `${V} studies you. “I would be careful where you look.”`] },
  };
  const finale = { options: t.ends.map((e, i) => ({ id: ['a', 'b'][i], message: f(e[0]), label: f(e[0]), re: e[1], ...(e[0].includes('{V}') ? {person: V} : {}), title: e[2], text: f(e[3]) })) };
  if(!preset && p.genre==='Romance'){
    // Keep the existing two ending IDs, titles, and available actions for old saves.
    // The public choice has a real cost; the private choice doesn't guarantee forgiveness.
    finale.options[0].text=f('On the Rooftop you show {V} the unsent letters. {A} waits by the stairs. {V} puts both hands on the locker. “I thought I could make everyone happier if I wrote what they were too afraid to say.” You tell {V} to stop pretending to speak for others. They agree to apologise to the people whose letters they wrote. Some may forgive them; that is their choice.');
    finale.options[1].text=f('At the festival you read the letters aloud. {V} cannot deny the handwriting and admits writing them. The rumor is broken, but a person whose feelings were published leaves the crowd. Others ask why their private words had to become a performance. The sender has been exposed; the damage will take longer to repair.');
  }
  if(!preset && p.genre==='Horror'){
    finale.options[0].text=f('You carry the journal to the cellar. {A} holds the lantern while you burn the written bargain and close the door. The scraping stops. The entrance latch lifts. The record of {V}’s deal is gone, but the house goes quiet.');
    finale.options[1].text=f('At the cellar door you hold up the journal as {V} descends with the bowl. You speak the name it records. The voice answers in the caretaker’s own tone. {V} turns towards it. The entrance latch lifts and you leave with {A}, keeping the journal as evidence. Behind you the voice calls again.');
  }
  if(!preset){
    // Put off-map hearings, deliveries and festivals in recognizable places.
    // These are the final scenes of newly chosen endings, not migrations of
    // previously completed campaigns.
    const [a,b]=finale.options;
    switch(p.genre){
      case 'Fantasy':
        a.text=f('At the Watchtower you lay the ledger on the table. {V} tries to bluster, but {A} reads aloud the names and dates until the room falls silent. {S} is safe, and your goal, “{G}”, can finally move forward.');
        b.text=f('At the Market Square you hand the ledger and the surviving page to the magistrate’s officers. {V} is arrested before dawn, and {S} learns the truth through a fair hearing instead of a brawl.');
        break;
      case 'Sci-Fi':
        b.text=f('From the Command Deck you broadcast the logs, readings and case contents to every screen aboard {S}. By the time {V} reaches the airlock, the crew is waiting. There are no more secrets on this ship.');
        break;
      case 'Mystery':
        a.text=f('At the Records Office you ask {V} to meet you and lay the unredacted file on the table. {A} reads the dates aloud. For a long moment the room is silent, and then {V} stops pretending. The case is solved.');
        b.text=f('At the Records Office you give the unredacted file to a reporter from the morning paper. By noon, all of {S} can read {V}’s signature in print. There is no hiding place left, and the case is closed in public.');
        break;
      case 'Horror':
        a.text+=' You and '+A+' return to the Entrance Hall, where the unlocked door stands open.';
        b.text=f('At the cellar door you hold up the journal as {V} descends with the bowl. You speak the name it records. The voice answers in the caretaker’s own tone. {V} turns towards it. The entrance latch lifts. You and {A} retreat to the open doorway of the Entrance Hall, keeping the journal as evidence. Behind you the voice calls again.');
        break;
      case 'Romance':
        b.text=b.text.replace('At the festival','At the festival in the Courtyard');
        break;
      case 'Isekai':
        b.text='At the Sealed Gate, '+b.text[0].toLowerCase()+b.text.slice(1);
        break;
      case 'Action':
        b.text=f('At the Gate Lobby you give the original results to the council registrar. The review takes a night. In the morning your rank is corrected on the lobby board and {V} is stripped of the key. “{G}” is within reach.');
        break;
      case 'Slice of Life':
        a.text='At the Morning Market, '+a.text[0].toLowerCase()+a.text.slice(1);
        b.text=b.text.replace('at the festival','at the festival in the Morning Market');
        break;
      case 'Historical':
        npcs.inf.aliases.push('witness','court witness');
        npcs.inf.topics[0].text=f('{I} holds the sleeve by its clean edge. “I recognize the silk from {V}’s household. I did not see who wore it. I was told to stay quiet. The records may tell you more than I can.”');
        a.text=f('You stand before the court assembled in the Palace Gallery and hold the altered register to the lamp. The original text shows plainly. {V} cannot account for the altered record; the seal and the household silk corroborate the trail without identifying its wearer. Your name is cleared.');

        b.text=b.text.replace('in private audience','in a private audience in the Garden Pavilion');
        break;
    }
  }
  return {
    id, icon: t.icon, title: p.title || p.setting, genre: p.genre, genres: [p.genre, 'Custom'], playerName: p.hero, cultivation: false, custom: true,
    premise: (!preset&&p.opening?'Your opening scene:\n\n'+p.opening+'\n\nThe adventure begins:\n\n':'')+f(t.premise)+(!preset&&p.genre==='Action'?' Your clearance tag reads Rank 1: supervised assignments. Your real strength has not been verified.':'')+(personalGoal?'\n\nYour longer-term aim: '+personalGoal+'. This chapter follows the local mystery. Your wider goal is not automatically completed by its ending.':'')+(supply?'\n\nStarting resources: '+supplyDescription(p.supplies)+'. The HP and energy limits persist; rest recovers only up to those limits. The mystery and dice rules are unchanged.':'')+(keepsake?'\n\nYou carry a keepsake: '+keepsake.name+'. Inspect your keepsake whenever you like.':''),
    ...(keepsake?{keepsake}:{}), ...(supply?{startingSupplies:p.supplies,startingResources:{hp:supply.hp,hpMax:supply.hpMax,energy:supply.energy,energyMax:supply.energyMax,gold:supply.gold}}:{}), ...(!preset&&p.opening?{openingScene:p.opening}:{}), ...(personalGoal?{personalGoal,chapterGoal}:{}), rules: 'Fixed mystery truth. Evidence is concrete.',
    stakes: `Follow the evidence to resolve the opening mystery. There is no turn deadline.`,
    start: 'l1', startInventory: [{ id: 'kit', name: 'Traveller’s Kit', qty: 1 },...(keepsake?[{id:'creator-keepsake',name:keepsake.item,qty:1}]:[])],
    factions: { allies: 'Your allies', rivals: `${V}’s circle` },
    locations, npcs, clues,
    truth: { culprit: V, victim: p.setting, reveal: f(t.truth), unlockedBy: ['x3', 'x4'], next: !preset && p.genre==='Romance' ? f('Speak privately to {V} with the proof, or read the letters aloud at the festival. A private apology may protect the people involved; public exposure will stop the rumor but may hurt them too.') : f(t.next) },
    secrets: [{ term: V.toLowerCase(), after: 'x3' }], alertClues: [], qa: [],
    events: [],
    finale,
  };
}

export function customGoalProgress(world,state) {
  if(!world.personalGoal)return null;
  const total=Object.keys(world.clues).length;
  const found=Math.min(state.clues.length,total);
  return {personal:world.personalGoal,chapter:world.chapterGoal,found,total,
    status:state.ending?'Chapter completed':found===total?'Evidence collected — choose an ending':'Gather evidence',
    note:'Your personal aim is not tracked as a separate win condition.'};
}

// Keep scene dialogue and personal memory in agreement about who can hear the player.
export function adventureNpcLocation(world, state, npc) {
  if (!world.custom) return npc.loc;
  if (npc.id === 'ally') return state.location;
  if (npc.id === 'inf' && world.genre==='Mystery' && /^c-[a-f0-9]{32}$/.test(world.id) && state.mysteryWitnessPlan==='escort') return world.clues.x4.at;
  if (npc.id === 'inf' && state.clues.length === 2) return world.clues.x3.at;
  return npc.loc;
}

const presets = [
    ['Romance', 'Letters at Maple Academy', 'Maple Academy', 'Aoi', 'Mina', 'find out who is sending the anonymous letters'],
    ['Romance', 'The Festival Rival', 'Sakura Festival Town', 'Hana', 'Theo', 'win the festival without losing my best friend'],
    ['Isekai', 'Reborn as the Villainess', 'the Duchy of Rosethorn', 'Elara', 'Pera', 'rewrite the doom everyone says is written for me'],
    ['Isekai', 'The Hero Who Doubts', 'the Kingdom of Aldmere', 'Ren', 'Quill', 'find out why I was really summoned'],
    ['Action', 'Climb the Spire', 'the Spire Guild', 'Jin', 'Rex', 'reach the top floor of the Spire'],
    ['Action', 'Rank Zero Hunter', 'Iron Gate City', 'Kael', 'Dex', 'prove my real rank to the hunter council'],
    ['Slice of Life', 'The Noodle Shop on Lantern Lane', 'Lantern Lane', 'Yuki', 'Haru', 'save my noodle shop before the festival'],
    ['Slice of Life', 'Farm and Fox', 'Willow Creek Farm', 'Mei', 'Nuri', 'bring back the harvest before the fair'],
    ['Historical', 'Intrigue at the Heian Court', 'the Heian Court', 'Akio', 'Sen', 'clear my name at court'],
    ['Supernatural', 'The Summoner’s Village', 'Hollow Pine Village', 'Kuro', 'Mei', 'bind the monster haunting the village'],
    ['Fantasy', 'Poison in Emberfall', 'Emberfall', 'Sera', 'Mira', 'uncover who is poisoning the realm'],
    ['Sci-Fi', 'The Silent Station', 'Station Aurora', 'Juno', 'Kai', 'find out why the station went dark'],
    ['Mystery', 'The Neon Harbor Case', 'Neon Harbor', 'Rin', 'Sam', 'find my missing brother'],
    ['Horror', 'The House Below', 'Blackwood Manor', 'Ellis', 'Wynn', 'survive the night and learn what is in the house']
  ].map(([genre, title, setting, hero, companion, goal]) => ({title, spec: {genre, setting, hero, companion, goal}}));
export const byPreset = Object.fromEntries(presets.map(({title, spec}, i) =>
  ['p' + (i + 1), {...buildCustomWorld(spec,{preset:true}), title, id: 'p' + (i + 1)}]));
// Capture the older template wording before authored updates. This lets an old
// playthrough receive a transparent briefing without rewriting its saved evidence.
const presetOriginals=Object.fromEntries(Object.entries(byPreset).map(([id,world])=>[id,{
  premise:world.premise,clues:Object.values(world.clues).map(c=>c.text)
}]));
export function revisedPresetScene(world,state) {
  const original=presetOriginals[world.id];
  if(!world.custom||!original||state.ending)return null;
  const current=Object.values(world.clues);
  const oldOpening=state.quests?.[0]?.description===original.premise&&world.premise!==original.premise;
  const rewritten=state.clues.flatMap((text,i)=>text===original.clues[i]&&current[i]?.text!==text
    ? [{title:current[i].title,text:current[i].text}] : []);
  if(!oldOpening&&!rewritten.length)return null;
  return {opening:world.premise!==original.premise?world.premise:null,clues:rewritten,
    objective:state.clues.length>=current.length?world.truth.next:state.clues.length?current[state.clues.length-1].next:world.premise,
    message:'This story was revised since your save. Your original clues, choices and progress are kept. Review the current scene before continuing.'};
}
// Keep the preset ID, clue chain and ending IDs stable for older saves.
const maple=byPreset.p1;
maple.premise='You’re Aoi, the newest student at Maple Academy. At lunch, Mina carries the second piano stool into the courtyard. Her duet partner hasn’t come to practice since an unsigned letter went up on the festival board. Mina turns the stool so you can see the envelope tucked beneath its seat. “This one has my name on it. Will you help me find out who’s writing them?”';
maple.companionScene={
  prompt:'Ask Mina about the letters', topic:'maple-letters',
  direct:/^(?:ask mina about|mina what do you know about) (?:the )?(?:(?:anonymous|unsigned|unsent) )?letters?$/,
  follow:/^ask her (?:why|about (?:the )?letters?)$/,
  lines:[
  'Mina keeps both hands on the stool. “My duet partner stopped coming. I don’t want a grand confession. I want to know if it was something I did.”',
  'Mina holds the pressed flower by its stem. “That window box is right above our piano. Let’s compare the writing in the music room, not guess from a flower.”',
  '“Someone scratched out a name,” Mina says. “That’s all we can prove from this page. Let’s ask the person who knows the music room.”',
  'Mina reads the name once, then folds the corner of the paper out of sight. “We know who wrote them. I’d still like to hear why. Let’s check the locker first.”',
  'Mina keeps the envelopes in a stack. “If we talk on the roof, we can ask for an apology without an audience. If we read them at the festival, leave the private lines out. People need the correction, not more gossip.”',
  ],
};
maple.finale.options[0].text='On the roof you set the envelopes down with the addresses facing the table. '+maple.npcs.vil.name+' admits writing them and offers to apologize to Mina’s duet partner in person. Mina carries the spare stool back in. “We can try rehearsal tomorrow.” Downstairs, the rumors are still going. You didn’t promise to fix them all in one night.';
maple.finale.options[1].text='At the festival you read the parts of the letters that started the rumors and leave out the private lines. '+maple.npcs.vil.name+' comes to the microphone to say who wrote them. By morning there’s a correction on the music-room door. Mina leaves the spare stool out, but her partner needs another day before coming back.';
const blackwood=byPreset.p14;
blackwood.premise='Ellis, Wynn asked you to come after hearing a familiar tune near Blackwood Manor. Wynn stops you one step inside Blackwood Manor. Someone above you whistles two low notes and misses the third. “My dad always missed that note,” Wynn says. “He died before I was tall enough to reach the latch.” You turn to leave. The latch lifts by itself, then drops. Wynn backs away from the door.';
blackwood.companionScene={
  prompt:'Ask Wynn about the whistle', topic:'blackwood-whistle',
  direct:/^(?:ask wynn about|wynn what do you know about) (?:the )?(?:whistle|whistling|noise|sound)$/,
  follow:/^ask (?:her|him|them) (?:why|about (?:the )?(?:whistle|noise|sound))$/,
  lines:[
    'Wynn keeps a hand on the wall. “I used to finish the tune for him. Don’t whistle it back. Let’s see what’s wrong with the door first.”',
    'Wynn runs a finger just above the scratches. “These were made from our side. Before we try the latch again, let’s see what’s downstairs.”',
    'Wynn holds the lantern away from the chains. “Somebody comes down here on purpose. Let’s ask who, before we decide what the sound is.”',
    'Wynn watches the caretaker’s light move through the floorboards. “I wanted it to be my dad so badly I almost answered. Let’s read the journal first.”',
    'Wynn turns the journal so you can see the name on the last page. “Burn it, and we can seal the bargain without speaking to the dark. Keep it, and we still have a record of what the caretaker did. But we’ll have to stand at the cellar door and say the name.”',
  ],
};
blackwood.clues.x4.next='Burn the journal and seal the cellar to leave without the original proof, or confront Father Aldous at the cellar door to bring the evidence outside.';
blackwood.truth.next=blackwood.clues.x4.next;
blackwood.npcs.ally.idle=['Wynn keeps a hand near the door. “I heard the tune outside too. It isn’t supposed to be here.”','Wynn steadies the lantern. “We should believe what we can see, not what the house says.”'];
blackwood.finale.options[0].text='You feed the journal into the lantern and seal the cellar. The scratching stops. The house gives you two low notes and then nothing. Wynn finally finishes the tune. At the front door, Wynn looks back once. “I wish we still had the journal. I’m glad we’re leaving.”';
blackwood.finale.options[1].text='At the cellar door, Wynn keeps the journal open while you speak the name. '+blackwood.npcs.vil.name+' drops the bowl. The dark answers in the caretaker’s own voice, and the caretaker steps down to listen. The latch in the hall lifts. You and Wynn take the journal outside as proof. Behind you, the house starts the tune again.';
// Climb the Spire keeps the old routes, clue IDs, and ending commands.
const spire=byPreset.p5;
spire.premise='At the Spire Guild, you and Rex carry an empty stretcher to the ascent board. Both your names are crossed out. A hunter with a gold badge brushes past to join the rescue crew. Rex doesn’t move. The rope on that stretcher is his brother’s, and the first bell is about to ring.';
spire.locations.l1.desc='An empty brass hook marks each rescue crew. Only crews still on the board get a rope permit.';
spire.locations.l2.desc='A practice rig holds a stretcher load above a painted gap. Two ropes run from it, one to either side.';
spire.locations.l3.desc='The vault shelves hold brass test strips. Dust has settled in the grooves where the machine stamps both names.';
spire.npcs.ally.idle=['Rex sets the stretcher down carefully. “Leave the rope on.”','Rex checks the knot again. “We know what we can lift. Now we need somebody to look.”'];
spire.clues.x1.text='The board shows the edit in red. Your score lost the points for carrying with a partner after a senior key changed the entry. With those points gone, you and Rex don’t qualify for the ascent.';
spire.clues.x1.next='Try the shared load on the Training Floor.';
spire.clues.x2.text='You take one side of the practice rig and Rex takes the other. The load stays level. The needle clears the rescue mark before either of you could lift it alone. Porter Ash marks the result in chalk so it can’t go back into the same machine.';
spire.clues.x3.text='Porter Ash identifies Kael as the only holder of the ranking key. The printed board rewards solo lifts; the original machine strips still show both names.';
spire.npcs.inf.topics[0].text='Ash points at the chalk. “Kael asked what each of you could lift alone. He told me to leave the second name blank. The vault has what the machine actually printed.”';
spire.clues.x4.text='Your original test results are in the vault with the results of three other crews. Kael lowered each score after removing its shared lift. You can force a public rematch and make today’s ascent, or ask the council to fix the whole roster. They won’t review it before the first bell.';
spire.clues.x4.next='Challenge Kael for a place today, or file the results for all four crews.';
spire.truth.reveal='Kael edited the roster to count solo strength only. The original test strips prove which crews passed by lifting together.';
spire.truth.next=spire.clues.x4.next;
spire.companionScene={
  prompt:'Ask Rex about the rope',topic:'spire-rope',
  direct:/^(?:ask rex about|rex what do you know about) (?:the )?(?:rope|stretcher|rescue|first bell)$/,
  follow:/^ask (?:him|them) (?:why|about (?:the )?(?:rope|stretcher|rescue|first bell))$/,
  lines:[
    'Rex tucks the spare end of the rope out of the dust. “My brother’s still up there. He taught me to tie the knot one-handed, in case I was holding someone with the other.”',
    'Rex taps the red edit. “They count what one hunter can lift. Rescue doesn’t work like that. Let’s train with the load still on the rig.”',
    'Rex waits for the load to settle before he lets go. “You didn’t need to carry my side. I didn’t need to carry yours. Ask Ash what he was told to write down.”',
    'Rex rubs his hands on the rope. “If the vault has both names, it was never a question of whether we could climb.”',
    'Rex puts his brother’s rope back on the hook. “Make Kael face us and we can go up now. File the whole stack and the others can come, but they won’t hear our ropes at the first bell.”',
  ],
};
spire.finale.options[0].title='On the First Rope';
spire.finale.options[0].text='You challenge Kael on the Training Floor and have Rex hang the rescue load from the rig. Kael’s side tips. Yours holds level until Ash rings the first bell. The gatekeeper writes you and Rex onto today’s crew. The other names are still missing when you clip onto the rope.';
spire.finale.options[1].title='Both Names on the Board';
spire.finale.options[1].text='You give the council all four strips, not just yours. The first bell rings without you. By the next bell, Ash puts both names back on each crew and hangs four ropes on the hooks. You still have no word from Rex’s brother, but now there are enough crews to search a second landing.';
const ironGate=byPreset.p6;
ironGate.premise='Kael, the gate clerk slides your hunting tag back across the desk. Rank 0. No field clearance. You passed the awakening test yesterday, but today the board has crossed your name off the tower roster. Dex holds up the carbon copy of your appointment. “They did that to my brother after his injury. It was still stamped zero when he got better. Let’s check your numbers before you accept theirs.”';
ironGate.locations.l1.desc='The Gate Lobby is crowded with hunters collecting clearance tags. The ranking board updates over the clerk’s desk.';
ironGate.clues.x1.text='The ranking board shows your score was lowered by exactly the amount a senior key can change. A second timestamp appears below the original entry. Dex holds the tag beside it. “The number changed after your test. Now we need to see what your hands can do.”';
ironGate.clues.x4.next='Challenge Drake on the Training Floor for a roster invitation, or file the original result with the council to correct the official rank overnight.';
ironGate.truth.next=ironGate.clues.x4.next;
ironGate.finale.options[0].title='A Place on the Roster';
ironGate.finale.options[1].title='The Corrected Record';
// The companion's exact name is Dex; the different witness keeps their
// established full name Rookie Dex. Do not let a shared short alias make
// either character impossible to address or blend their saved memories.
if(ironGate.npcs.inf.name==='Rookie Dex')ironGate.npcs.inf.aliases=['rookie','rookie dex'];
ironGate.companionScene={
  prompt:'Ask Dex about my rank', topic:'iron-gate-rank',
  direct:/^(?:ask dex about (?:my|the|our) (?:board |hunter )?rank(?:ing)?|ask dex whether the board rank is what i can really do|dex what does my rank mean)$/,
  follow:/^ask (?:him|them) (?:why|about (?:my|the) rank)$/,
  lines:[
    'Dex taps your number on the public board. “The board decides which gates you’re allowed through. That’s not the same as knowing what you can do.”',
    '“The number was changed,” Dex says. “That tells us what’s wrong with the board. It doesn’t tell us what your hands can do. Try the Training Floor.”',
    'Dex looks at the broken practice dummy. “That was yours. No one gets to erase it. But we need the original test if we want to prove what they wrote down.”',
    '“We know who had the key,” Dex says. “That still isn’t the same as having the record. Find your original result in the Vault.”',
    'Dex steadies the paper while you read the original score. “File it if you want the council to correct the record. Or go to the Training Floor and win where the guild can see. You don’t have to fight just because he lied.”',
  ],
};
ironGate.finale.options[0].at='l2';
ironGate.finale.options[0].text='You challenge '+ironGate.npcs.vil.name+' on the Training Floor. When it’s over, the hunters who witnessed the contest call your name for the next gate roster. Dex holds up the original test. The crowd believes you, but someone still needs to change the number on the board.';
ironGate.finale.options[1].text='You file the original score. By morning the corrected result is in the ledger, and the council has taken back '+ironGate.npcs.vil.name+'’s key. There’s no crowd when you walk through the gate. Dex checks the board once more anyway.';
// Lantern Lane keeps the existing clue and ending IDs, including in old saves.
const lantern=byPreset.p7;
const rival=lantern.npcs.vil.name;
const marketWitness=lantern.npcs.inf.name;
lantern.premise='Yuki, you’ve promised forty bowls for tonight’s Lantern Lane festival. Haru is setting out spoons when you find the pantry almost bare. Your mother used to save the first bowl for whoever lit the street lanterns. Haru sets that spoon aside. “If we miss tonight, I don’t know how we open tomorrow.”';
lantern.companionScene={
  prompt:'Ask Haru about the festival', topic:'lantern-festival',
  direct:/^(?:ask haru about|haru what do you know about) (?:the )?(?:festival|shop|first bowl)$/,
  follow:/^ask (?:him|her|them) (?:why|about (?:the )?(?:festival|shop|first bowl))$/,
  lines:[
    'Haru counts out forty spoons, then puts one back. “The first bowl doesn’t count toward sales. Your mother never charged the lantern lighter. Let’s see exactly what’s missing before we buy a thing.”',
    'Haru runs a thumb over the empty shelf. “Not every sack. Just the things our broth needs. Whoever did this knew the recipe. That doesn’t tell us who. Let’s check the market orders.”',
    'Haru slips the receipt under your bowl. “Paying double means they needed the goods gone fast. It doesn’t tell us what happened to our own sacks. Ask '+marketWitness+' about the order.”',
    'Haru takes a breath before folding the receipt. “We have a name now. Before we accuse anybody in the market, find the sacks with our mark.”',
    'Haru sets down the spoon. “Make a deal and we can feed the lane tonight, but we’ll share the stall and the money. Enter the contest and the shop stays yours. We can only afford one pot. When it’s empty, it’s empty.”',
  ],
};
lantern.companionScene.clarify=[
  "Haru taps the extra spoon. “The promise is to feed people, not just sell bowls. We need the ingredients before we can decide how.”",
  "“If it was random theft, the jars beside them would be gone too,” Haru says. “The person knew our broth.”",
  "“The receipt proves someone paid extra,” Haru says. “It doesn’t tell us whose cart took our food. We need the vendor’s account.”",
  "“A name isn’t a sack of noodles,” Haru says. “Find our stock before you make an accusation.”",
  "“We can keep tonight’s promise by splitting the stall,” Haru says. “Or keep our own sign and try for tomorrow. One pot can’t do both.”"
];
lantern.clues.x1.text='The dried mushrooms, noodles and broth spices are gone. The jars at either side are untouched. Whoever emptied the shelf knew exactly what went into your mother’s broth.';
lantern.clues.x2.text='A vendor unfolds a receipt. Somebody paid twice the usual price to clear the market of the same three ingredients. The order came with a second cart for picking up sacks already marked for your shop.';
lantern.npcs.inf.topics[0].text=marketWitness+' taps the receipt. “I loaded the cart. It was '+rival+' who paid me. I thought you’d sent someone to help. I should have asked.”';
lantern.clues.x4.text='In the Storeroom, you find your mother’s shop mark on three sacks behind a false wall. The seal on the noodles is still intact. This is enough for one full pot, not two.';
lantern.finale.options[0].commands=['Offer Kessel a shared festival stall','Offer to share the festival stall'];
lantern.finale.options[1].commands=['Enter the festival cooking contest','Enter the cooking contest at the festival'];
lantern.finale.options[0].text='In the Morning Market, you arrange to take back your stock and split the festival stall with '+rival+'. Haru writes both names above the counter. You serve forty bowls and set one spoon aside for the lantern lighter. The shop can open tomorrow. Half the stall money goes across the counter tonight.';
lantern.finale.options[1].text='You enter one pot in the festival contest. The judge comes back for seconds and reads your shop’s name out loud. Tomorrow’s order book starts filling, and your sign stays yours. By the time the lantern lighter arrives, your pot has been scraped clean. Haru leaves their spoon on the counter for tomorrow.';
// Willow Creek has its own harvest mystery; the location, clue, and ending IDs stay stable.
const farm=byPreset.p8;
farm.icon='🦊';
farm.premise='Mei, yesterday your pears were green. This morning every branch shines with frost, and the fair opens at dusk. A fox named Nuri sits under the oldest tree with an apple seed on his tongue. “I borrowed your orchard’s warmth.” He drops the seed into your palm. It’s warm. “I thought I could put it back before you woke.”';
farm.startInventory=[...farm.startInventory,{id:'warm-apple-seed',name:'Warm apple seed',qty:1}];
farm.locations.l1={name:'Farm Orchard',aliases:['farm orchard','orchard','farm','shop kitchen','kitchen','shop'],
  desc:'Frost rims the branches. One trail of fox prints stops at a tree still warm to the touch.',
  ambient:['A pear drops without making a sound.','Nuri leaves a small circle of melted frost where he sits.']};
farm.locations.l2.desc='The fair stalls are going up. Piku’s cart is parked beside a receipt pinned to a sack.';
farm.locations.l3.desc='A quiet stone room below the barn. Three sacks are lined with wool to keep something inside warm.';
farm.npcs.ally.role='Fox companion';
farm.npcs.ally.idle=['Nuri looks down at his paws. “I can show you where the warmth went.”','Nuri draws a circle in the dust with the tip of his tail. “One orchard doesn’t make a valley.”'];
farm.npcs.inf.role='Farm courier';
farm.npcs.inf.idle=['Piku holds up a blank delivery slip. “Which order are you looking for?”','Piku ties a loose knot in the cart rope. “I moved the sacks so nothing would spoil.”'];
farm.npcs.vil.role='Fair judge';
farm.npcs.vil.idle=['Odette checks the sky. “An empty stall isn’t a crime, Mei.”','Odette folds the fair roster. “I can judge what grows. I can’t tell it when to grow.”'];
Object.assign(farm.clues.x1,{prompt:'Inspect the warm pear tree',tags:['pear tree','pear','tree','frost','warmth','fox prints'],
  title:'Warmth in the old tree',text:'Only the old pear tree is warm. A strip of wool hangs on its bark beside an empty delivery sack. The tag points to Piku’s cart at the Morning Market.',
  next:'Check the delivery receipt at the Morning Market.'});
Object.assign(farm.clues.x2,{prompt:'Check the delivery receipt',tags:['receipt','delivery','order','wool','cart'],
  title:'An urgent seed delivery',text:'The receipt lists three wool-lined seed sacks. Odette paid double to get them moved before dawn. The destination was left blank.',
  next:'Ask Delivery Boy Piku about the seed sacks.'});
Object.assign(farm.clues.x3,{prompt:'Ask Delivery Boy Piku about the seed sacks',tags:['seed','seeds','sacks','delivery','receipt','order'],
  title:'Shelter under the barn',text:'Piku’s last stop was the Storeroom under your barn. The sacks hold seed from all three farms, not just yours.',
  next:'Inspect the seed sacks in the Storeroom.'});
farm.npcs.inf.topics[0].text='Piku points to the empty cart. “Odette paid me to get the valley’s seed under cover. Nuri came along to keep it warm. The sacks are down in your Storeroom.”';
Object.assign(farm.clues.x4,{prompt:'Inspect the seed sacks',tags:['seed','seeds','sack','sacks','wool','storeroom'],
  title:'One store of warmth',text:'Three sacks carry three different farm marks. Heat pulses inside the wool. Nuri borrowed the orchard’s warmth to protect the valley’s seed. He can still put it back into your trees for tonight’s fair, or leave it here until the frost passes.',
  next:'Decide where the warmth should stay.'});
farm.truth.reveal='Nuri borrowed the orchard’s warmth to keep the valley’s shared seeds alive through the frost. Odette paid to get those seeds under cover.';
farm.truth.next='Send the warmth back to your orchard for the fair, or keep it with the valley’s seeds for next year.';
farm.companionScene={
  prompt:'Ask Nuri about the frost',topic:'willow-frost',
  direct:/^(?:ask nuri about|nuri what do you know about) (?:the )?(?:frost|orchard|seeds|warmth)$/,
  follow:/^ask (?:him|them) (?:why|about (?:the )?(?:frost|orchard|seeds|warmth))$/,
  lines:[
    'Nuri noses a pear out of the grass. “Your mother used to leave the smallest one for me. I thought I could look after her tree and the valley at once. Start with the old tree.”',
    'Nuri looks at the torn wool. “Piku had to deliver sacks before the frost reached the low fields. Find his receipt at the market before we guess what was in them.”',
    'Nuri sets a paw on the blank line. “Odette paid for haste, not for silence. Ask Piku where he took the seed sacks.”',
    'Nuri waits at the barn steps. “I knew the sacks were warm. I didn’t know each farm had put all its seed in them. Let’s check the marks.”',
    'Nuri curls his tail around the wool. “Give the warmth back to your trees and you’ll have fruit tonight, but the seed may freeze. Leave it here and three farms can plant in spring. I’ll help you tell the fair why your basket is empty.”',
  ],
};
farm.companionScene.clarify=[
  "“I thought I could take just enough warmth and leave the tree alive,” Nuri says. “The frost came faster than I expected.”",
  "“That wool is for carrying something warm,” Nuri says. “The tag is a lead, not proof of what was in the sack.”",
  "“We know who paid for the cart, not where it stopped,” Nuri says. “Piku can answer that.”",
  "“If each sack belongs to a different farm, one mistake hurts three families,” Nuri says. “Read the marks before we decide.”",
  "“Warm fruit feeds us tonight,” Nuri says. “Warm seeds let three farms plant in spring. There isn’t enough heat to do both.”"
];
const [farmOrchard,farmSeeds]=farm.finale.options;
Object.assign(farmOrchard,{message:'Warm the orchard for the fair',label:'Warm the orchard for the fair',title:'The Last Basket',
  commands:['Warm the orchard for the fair','Return the warmth to the orchard'],
  text:'Nuri carries the warmth up to the old tree. By dusk you have a full basket of pears and a ribbon. Next morning, the seed in the wool has frozen. When the other farmers come to look, you take that ribbon off the basket and make room at your kitchen table.'});
Object.assign(farmSeeds,{message:'Keep the seed sacks warm',label:'Keep the seed sacks warm',title:'Enough to Plant',
  commands:['Keep the seed sacks warm','Save the valley’s seeds'],
  text:'You leave the warmth in the wool and take an empty basket to the fair. Nuri sits in it while you explain. You go home without a ribbon. When the frost breaks, three farmers carry a sack each out of the barn. One pauses to ask where you want help planting first.'});
// A preset-specific missing-person case. Keep the clue graph and save IDs intact.
const harbor=byPreset.p13;
harbor.premise='Rin, your brother Toma has missed two nights on the ferry. The harbor office says he quit. Sam sets Toma’s work boots on the desk. “He saved three weeks for these. He wouldn’t leave them behind.” A receipt sticks out from under the desk, still wet at one corner.';
harbor.companionScene={
  prompt:'Ask Sam about Toma', topic:'harbor-toma',
  direct:/^(?:ask sam about|sam what do you know about) (?:toma|my (?:missing )?brother|the missing ferry worker)$/,
  follow:/^ask (?:him|her|them) (?:why|about (?:toma|my brother))$/,
  lines:[
    'Sam puts the boots side by side. “Toma’s the one who taught me to read the harbor marks. I owe him a search, not a guess. Look under his desk.”',
    'Sam rubs a thumb over the receipt. “That ticket is for the old quarantine pier. The public ferries haven’t stopped there in years. The Records Office keeps a copy of every fare.”',
    'Sam holds the copy up to the light. “They crossed out the buyer, not the destination. Fitch runs supplies to that pier. Ask about the receipt, not just whether he’s seen Toma.”',
    'Sam puts one boot in your bag. “Fitch heard Toma alive. Ashcroft will deny it unless we can show where he sent him. Check the drawer the clerk mentioned.”',
    'Sam reads the signed order twice. “Show it to Ashcroft and we can put Toma’s boots back on him tonight, but the other names stay hidden. Give the order to the paper and all the families will know where to look. We’ll have to wait for the morning launch.”',
  ],
};
harbor.locations.l1.desc='The ferry office is closed. A strip of police tape lifts and falls against the desk leg.';
harbor.clues.x1.text='A receipt under Toma’s desk shows a fare to the old quarantine pier on the night he vanished. Toma wrote “not a passenger” on the back. Sam saves it flat between two pages of his notebook.';
harbor.clues.x2.text='The duplicate in the Records Office lists the same fare, but the buyer’s name is blacked out. A clerk quietly points you toward Courier Fitch, who carries supplies to that pier. Before you leave, the clerk taps the locked drawer under their desk.';
harbor.clues.x3.text='Fitch saw Toma through the quarantine pier’s gate and heard him ask for his boots. Ashcroft told Fitch to keep quiet. The signed transfer order is still in the clerk’s drawer.';
harbor.npcs.inf.topics[0].text='Courier Fitch grips the receipt. “Toma wasn’t a passenger. I heard him ask for his boots from behind the quarantine pier’s gate. Ashcroft sent the ferry and told me to say nothing. The clerk kept the signed order in that drawer.”';
harbor.clues.x4.text='The clerk unlocks the drawer. Ashcroft’s signed order puts Toma and six other ferry workers behind the quarantine pier’s gate. The attached repair report says the workers refused to take a damaged ferry out. Ashcroft marked them all as having quit.';
harbor.truth.reveal='**Mr. Ashcroft** sent Toma and six other ferry workers to the quarantine pier and marked them as having quit. The signed transfer and repair report show why: they refused to take a damaged boat out.';
harbor.truth.next='Trade the order for Toma’s release tonight (Toma only), or publish the transfer order to bring all seven families to the morning launch.';
harbor.clues.x4.next=harbor.truth.next;
const [harborPrivate,harborPublic]=harbor.finale.options;
harborPrivate.commands=[harborPrivate.message,'Trade the order for Toma’s release','Get Toma out tonight'];
harborPrivate.message=harborPrivate.label='Trade the order for Toma’s release';
harborPrivate.title='One on the Launch';
harborPrivate.text='Ashcroft reads his signature and sends a launch. You wait on the dock with both boots in your lap. Toma is the only worker on the launch. He stands with you on solid ground while Sam laces up the boots. The other six names never make it out of Ashcroft’s office tonight.';
harborPublic.commands=[harborPublic.message,'Publish the transfer order','Take the order to the paper'];
harborPublic.message=harborPublic.label='Publish the transfer order';
harborPublic.title='Seven at Sunrise';
harborPublic.text='The morning paper prints the pier’s name and the dates in the transfer order. Seven families meet the harbor inspector at the launch. Toma steps onto the dock at sunrise with six tired workers behind him. You spent another night without him. None of the other families has to spend another night guessing.';
// Same journey and evidence IDs; the summoning has a personal reason and a cost.
// Rosethorn retains its room, clue and ending IDs for existing runs.
const rose=byPreset.p3;
rose.premise='You wake as Elara beneath a banner that calls you the villain of Rosethorn. Pera, your maid, slides a decree under the rim of the summoning circle. It sentences you to the gate at dusk. At the bottom, beside High Priest Daar’s seal, is your own signature. “My sister signed one too,” Pera says. “She couldn’t even write.”';
rose.locations.l1.desc='A thin line of chalk divides the summoning hall. Someone has left a pen on your side.';
rose.locations.l2.desc='New notices hang over the old ones in the guild hall. Names show through wherever the paper has worn thin.';
rose.locations.l3.desc='The sealed gate ticks like a clock. A narrow strip of stone holds the names that keep it shut.';
rose.npcs.inf.aliases=['guildmaster','guildmaster pera'];
rose.npcs.ally.idle=['Pera watches the pen. “Don’t sign anything else.”','Pera folds the decree along the line where your name should have been yours to give.'];
rose.clues.x1.text='One rune in the circle copies each captive’s signature. A second keeps the captive from crossing the chalk until Daar lifts it. You rub that rune out with your heel. Pera points to a serial number next to the copied signature.';
rose.clues.x1.next='Look for the decree’s serial number at the Guild Hall.';
rose.clues.x2.text='The quest board hides a stack of old orders. The same serial stamp appears beside each missing hero’s signature. One order has the wrong hand listed for Pera’s sister. The guildmaster kept the unsigned copies.';
rose.npcs.inf.topics[0].text='Guildmaster Pera pulls a bundle from behind the board. “I kept the original order. Daar signed it alone. I didn’t speak up when they took the earlier heroes. I won’t ask you to keep quiet now.”';
rose.clues.x3.text='The unsigned copies and the guildmaster’s original order show Daar approved the summons before any hero agreed. The originals name people whose families still live within reach of the court.';
rose.clues.x3.next='Check how the names are bound to the Sealed Gate.';
rose.clues.x4.text='The gate drinks strength from each name cut into the seal. Daar carved the signed orders into the stone, so ordinary ink won’t prove the seal false. Read the names beside the originals and the guild can strike out your sentence in public. Cut the names out instead and the captives go free in private, but you lose the evidence that clears you.';
rose.clues.x4.next='Read the decree at the gate, or cut the names from the seal.';
rose.truth.reveal='Daar copied signatures and bound the earlier heroes to the gate. The orders at the guild and the names on the stone are two halves of the same proof.';
rose.truth.next=rose.clues.x4.next;
rose.companionScene={
  prompt:'Ask Pera about the decree', topic:'rose-decree',
  direct:/^(?:ask pera about|pera what do you know about) (?:the )?(?:decree|signature|order|seal|gate)$/,
  follow:/^ask (?:her|them) (?:why|about (?:the )?(?:decree|signature|order|seal|gate))$/,
  lines:[
    'Pera presses a thumb over the copied name. “My sister’s name was Petra. I taught her to draw a flower instead of signing. The clerk called the signature proof anyway.”',
    'Pera turns the decree over. “There’ll be an original order under that number. Let’s find it before we guess whose hand made this.”',
    'Pera doesn’t take her eyes off the notices. “Ask the guildmaster for the unsigned copy. I want somebody else to say it out loud.”',
    'Pera takes a breath. “The signatures are one part. At the gate, check if the stone remembers the same names.”',
    'Pera touches the first cut in the stone. “Clear your name if that’s what you need. Just know that mine won’t be the only family listening when they hear the list.”',
  ],
};
const [rosePublic,roseQuiet]=rose.finale.options;
Object.assign(rosePublic,{message:'Read the decree at the gate', label:'Read the decree at the gate',at:'l3',title:'A Name Cleared in Public',
  commands:['Read the decree at the gate','Read the names aloud','Confront High Priest Daar at the Sealed Gate'],
  text:'You read the original order beside the cut names. The guild breaks the false seal. Your sentence is struck out, and Daar gives up his keys. The families hear every name, including the ones they’ve kept out of the town’s stories. Pera reaches her sister before anyone can ask her for a statement.'});
Object.assign(roseQuiet,{message:'Cut the names from the seal', label:'Cut the names from the seal',at:'l3',title:'Nobody Owes the Gate',
  commands:['Cut the names from the seal','Free the captives quietly','Break the seal with the guild'],
  text:'You chip each name away while the guild holds the side door. The families can leave without being called to the gate as witnesses. Without the names, your sentence stays on the books. Pera offers you her sister’s spare cloak. The three of you leave before anyone closes the gate again.'});

const ald=byPreset.p4;
ald.premise='When the light fades, a woman in the Summoning Hall asks you to raise your sword. You’re holding the front-door key you had in your hand at home. Your name is Ren. Nothing else the woman says about you is right. A scribe named Quill kneels at the edge of the circle and slides you a worn key of his own. “This belonged to the hero before you. They said he went home. Would he have left this?”';
ald.locations.l1.desc='The stone floor is cold, except for a line of runes that warms when you touch your key.';
ald.locations.l2.desc='Quest notices cover the Guild Hall wall. Old pieces of paper show around the edges of fresh ones.';
ald.locations.l3.desc='A thin seam of light runs down the sealed gate. A row of used keys hangs beside it.';
ald.npcs.ally.idle=['Quill turns the old key between his fingers. “Don’t hand them yours.”','Quill keeps looking for a familiar name. “The records can be wrong. I wrote some of them.”'];
ald.clues.x1.text='The runes pull people into Aldmere and keep them from leaving. The same mark is on Quill’s worn key. There was a name beside it once. Somebody scraped it away, but the Guild Hall keeps copies of old summoning notices.';
ald.clues.x2.text='Quill lifts the fresh notices. The older ones say the heroes went home, but each copy has the same blank space for a witness. Next to one name, a second copy bears Guildmaster Pera’s ink mark.';
ald.clues.x3.text='Pera confirms that High Priest Daar signed both the summons and the false homecoming notices. The heroes were sent to the Sealed Gate. The older of the two keys goes warm in your palm.';
ald.npcs.inf.topics[0].text='Pera sets both notices side by side. “I refused to sign the homecoming. I saw them take the last hero to the gate. Daar signed without a witness.”';
ald.clues.x4.text='At the Sealed Gate, your own key lights the seam. Behind it you glimpse your front steps. Quill’s key lights a row of names in the stone. The missing heroes are alive, lending their strength to the gate against their will. There’s enough for one trip home before the gate closes. Break the seal instead and the heroes can walk out here, but the road home will close for everyone.';
ald.clues.x4.next='Use your one crossing home, or break the seal to free the missing heroes.';
ald.truth.reveal='High Priest Daar bound earlier heroes to the gate and claimed they went home. Their names are still held in the stone.';
ald.truth.next=ald.clues.x4.next;
ald.companionScene={
  prompt:'Ask Quill about the key',topic:'aldmere-key',
  direct:/^(?:ask quill about|quill what do you know about) (?:the )?(?:(?:old )?key|missing heroes|summoning|gate)$/,
  follow:/^ask (?:him|them) (?:why|about (?:the )?(?:key|heroes|gate))$/,
  lines:[
    'Quill rubs the nick in the key. “His name was Eli. We ate supper at the same table for nineteen days. I wrote that he went home because I wanted to believe it. Check the circle before I write another thing.”',
    'Quill traces the mark on the key. “Find the old quest notices. If the same mark is there, we have more than my word.”',
    'Quill taps the empty witness line. “I filled in the others without asking. Pera left this one blank on purpose. Ask what they saw.”',
    'Quill puts the older key back in your hand. “If there’s a name at the gate, look for Eli. It’s been a year. He might still know my voice.”',
    'Quill looks at your front steps through the seam. “If you go home, I’ll stay and get people to the gate. I can’t promise I’ll get Eli out. If we break the seal, he can walk out here. Neither of you could go home that way.”',
  ],
};
const [aldHome,aldFree]=ald.finale.options;
Object.assign(aldHome,{message:'Use my key to go home',label:'Use my key to go home',title:'One Key Home',at:'l3',
  commands:['Use my key to go home','Take the road home','Step through the gate to go home'],
  text:'You turn your key. On your own front steps, the porch light comes on like nothing happened. Before the seam closes, you hear Quill reading Eli’s name out loud to the people who came to see you leave. You got home. You don’t see anyone else cross.'});
Object.assign(aldFree,{message:'Break the seal to free the heroes',label:'Break the seal to free the heroes',title:'Nobody Left in the Gate',at:'l3',
  commands:['Break the seal to free the heroes','Break the seal with the guild','Free the heroes from the gate'],
  text:'The seam goes dark before you can get one more look at home. One by one, the missing heroes step onto Aldmere’s stones. Eli recognises the key in Quill’s hand before he recognises Quill. That night, two places are set for you at the guild table: one for you, one for whoever you want to talk about from home.'});
// The festival keeps its locations, letter trail, and ending IDs for existing runs.
const festival=byPreset.p2;
festival.premise='At the courtyard rehearsal, Theo stops halfway through the turn you’ve practiced for weeks. He slips his festival ribbon off and folds it into a square. “I got a letter saying you picked me because it made us a better story for the judges. Did you?” The winning pair gets a month in the town’s only rehearsal hall. You want that room, but not if Theo has to pretend.';
festival.locations.l1.desc='Someone has chalked the first eight steps across the courtyard stones. Your two names are written above them.';
festival.locations.l2.desc='The Music Room smells of rain and old paper. Noor is sorting the festival’s entry slips by the piano.';
festival.locations.l3.desc='The Rooftop locker rattles whenever the wind catches it. You can see the festival stage from here.';
festival.npcs.ally.idle=['Theo folds the ribbon along the same seam. “I don’t mind losing. I mind finding out last.”','Theo marks the first eight steps with one foot. “I’d still dance with you if nobody scored it.”'];
festival.npcs.inf.idle=['Noor squares the stack of entry slips. “Bring me the letter. I can tell you whether it came through this room.”'];
festival.clues.x1.text='Under your rehearsal bench is a second anonymous letter, meant for another pair. The author claims their partner is only dancing for the judges. Both envelopes carry flowers pressed from the Music Room window box.';
festival.clues.x2.text='The same hand wrote both letters and made corrections on the festival entry slips. The names of partners were moved around after they signed. Noor was on duty when the entries changed.';
festival.clues.x3.text='Noor saw Reika rewrite the slips. Reika wanted a festival full of pairs the crowd would cheer for. The unused drafts and the original entries are still in the Rooftop locker.';
festival.npcs.inf.topics[0].text='Noor holds the letter up beside an entry slip. “Reika said the crowd had to care who danced together. Some pairs got letters to push them apart. Others got letters to push them onto the stage.”';
festival.clues.x4.text='In the Rooftop locker, you find the original slips and the unsent letters. You and Theo had chosen each other before Reika ever touched the list. But the final program puts you first and leaves two other pairs out. The rules let you keep your slot without a new draw. If you ask for a fair redraw, there won’t be time to run a judged final tonight.';
festival.clues.x4.next='Keep your slot and compete with Theo, or ask for a fair redraw and give up tonight’s prize.';
festival.truth.reveal='Reika used anonymous letters and changed the entry list to pair people up for the crowd. Your original slip shows you and Theo chose each other without any interference.';
festival.truth.next=festival.clues.x4.next;
festival.companionScene={
  prompt:'Ask Theo about the festival',topic:'festival-ribbon',
  direct:/^(?:ask theo about|theo what do you know about) (?:the )?(?:festival|letter|letters|ribbon|dance|redraw)$/,
  follow:/^ask (?:him|them) (?:why|about (?:the )?(?:letter|letters|ribbon|dance|festival|redraw))$/,
  lines:[
    'Theo opens the folded ribbon. “I said yes because you waited for me to get the turn right. The judges haven’t seen us once. I want to know who wrote the letter.”',
    'Theo reads the second letter and stops folding his ribbon. “That’s the same line they sent me. Let’s take both to the Music Room.”',
    'Theo leaves the entry slip where it is. “That isn’t your handwriting. Ask Noor who was allowed to change the entries.”',
    'Theo counts two empty spots on the list. “We might not be the only ones who lost a partner. Let’s find the originals in the locker.”',
    'Theo ties his ribbon back on. “I’ll dance with you either way. If we keep our slot, we can win the hall. If we ask for a redraw, the other pairs get a turn, but nobody gets the hall tonight.”',
  ],
};
festival.companionScene.clarify=[
  "Theo looks at the ribbon. “I want to know we chose each other, not that someone chose us for a better headline.”",
  "“Two letters mean it might not just be us,” Theo says. “Compare the paper and writing before we confront anyone.”",
  "“A changed entry slip is more than gossip,” Theo says. “But we still need to know who had access to it.”",
  "“If the original names were changed, we need the old list,” Theo says. “The locker should hold what the judges haven’t seen.”",
  "“Keeping our slot protects our chance at the room,” Theo says. “A redraw gives the others their chance back, but no one wins the key tonight.”"
];
const [festivalCompete,festivalRedraw]=festival.finale.options;
Object.assign(festivalCompete,{message:'Keep our slot and dance with Theo',label:'Keep our slot and dance with Theo',
  commands:['Keep our slot and dance with Theo','Compete with Theo','Keep our festival slot'],title:'Eight Counts Together',at:'l3',
  text:'Before you go down to the stage, you ask Theo once more. He takes your hand himself. On the eighth count you both miss the turn and laugh, then finish in step. The judges give you the key to the rehearsal hall. From the stairs, one of the cut pairs watches you take it. Tomorrow you and Theo can offer them practice time, but tonight’s result still stands.'});
Object.assign(festivalRedraw,{message:'Ask for a fair redraw',label:'Ask for a fair redraw',
  commands:['Ask for a fair redraw','Request a fair redraw','Give up our slot for a fair redraw'],title:'A Floor for Everyone',at:'l3',
  text:'You read the entry numbers over the microphone, not the letters. The judges put all the names back in the draw and carry the prize key offstage. The first song goes to a pair who had packed their shoes. Theo asks you to dance after them, out on the courtyard stones where you started. Nobody keeps score.'});
// Aurora keeps the old log, power trail, witness, and airlock clues in that order.
const aurora=byPreset.p12;
aurora.premise='The lights on Station Aurora come back in strips, one desk at a time. Kai holds a paper cup under a radio speaker so you can hear what’s left of the sound. From the sealed airlock, someone taps two short knocks, then one long. “That’s my sister’s knock,” Kai says. “Her shuttle is listed as empty. Juno, will you check the log before somebody makes me believe it?”';
aurora.locations.l1.desc='The Command Deck clock is running again. The log jumps ahead eleven minutes without a line between.';
aurora.locations.l2.desc='At the Engineering Bay, one meter keeps recording even after the main screens go dark.';
aurora.locations.l3.desc='A blunt red light shines over the last hatch in the Airlock Gallery. A paper cup has been wedged under its speaker.';
aurora.npcs.ally.idle=['Kai taps two short knocks and one long against the cup. “Help me find out who’s on the other side.”','Kai writes down the time. “We can be quick without just guessing.”'];
aurora.npcs.inf.idle=['Pryce tears a strip off the power printer. “Keep the paper. You can compare it with the command log.”'];
aurora.clues.x1.text='Someone used a senior code to cut eleven minutes from the command log. The docking list marks the last shuttle as empty. The Engineering Bay’s paper power meter runs independently of the log.';
aurora.clues.x2.text='The paper meter puts the missing power at the Airlock Gallery. A docked shuttle was warming up while the station was dark. Pryce signed the meter sheet for that shift.';
aurora.clues.x2.next='Ask Analyst Pryce about the airlocks.';
aurora.npcs.inf.topics[0].text='Pryce folds the meter strip at the spike. “Hale was at the airlocks with a sealed case. I heard someone knock. Hale told me the bay was empty, then ordered me to put the meter strip in the bin.”';
aurora.clues.x3.text='Pryce saw Director Hale at the last airlock and heard a knock from the shuttle. The sealed case was left in the Airlock Gallery.';
aurora.clues.x4.text='The case holds Hale’s original docking report. He cut power to move an unregistered shuttle into a closed berth. Its air pump was damaged on the way in, and he marked the shuttle empty rather than report it. You pass the speaker to Kai. “Mara?” His sister knocks back. The station’s tug crew can move everyone into the clinic without making their names public. The independent rescue desk can take over if you share the report, but it requires the full passenger list. Through the speaker, Mara says the people aboard have left that choice with you.';
aurora.clues.x4.next='Call the station tug for a private rescue, or send the full report to independent rescue.';
aurora.truth.reveal='Director Hale hid an occupied shuttle and erased the missing eleven minutes. Mara and the other passengers are still behind the last hatch.';
aurora.truth.next=aurora.clues.x4.next;
aurora.companionScene={
  prompt:'Ask Kai about the knock',topic:'aurora-knock',
  direct:/^(?:ask kai about|kai what do you know about) (?:the )?(?:knock|blackout|shuttle|rescue|passenger list)$/,
  follow:/^ask (?:him|them) (?:why|about (?:the )?(?:knock|blackout|shuttle|rescue))$/,
  lines:[
    'Kai keeps the cup on the speaker. “Mara taught me that knock when we shared a wall. If the log says the shuttle was empty, check what’s missing from the log.”',
    'Kai puts a finger in the gap in the log. “Eleven minutes is enough to dock a shuttle. The meter downstairs won’t care what they put in the log.”',
    'Kai hands you the warm strip from the printer. “Someone spent power keeping a shuttle warm. Pryce was on the shift. Let’s ask what they saw.”',
    'Kai holds the cup out to you. “Pryce heard it too. Let’s see what Hale left in the gallery.”',
    'Kai rests the cup on the sealed hatch. “The tug can help without putting Mara’s name on a public docket. The rescue desk can protect them from Hale, but only if we give the desk the names. Ask me again after they’re safe and I might have a different answer.”',
  ],
};
const [auroraPrivate,auroraIndependent]=aurora.finale.options;
Object.assign(auroraPrivate,{message:'Call the station tug for a private rescue',label:'Call the station tug for a private rescue',title:'Names Kept Safe',at:'l3',
  commands:['Call the station tug for a private rescue','Call the station tug','Use the station tug'],
  text:'The tug crew brings the passengers into the clinic under blanket numbers instead of names. Kai puts the cup in Mara’s hands and waits for her to stop shaking. When Hale asks who was on the shuttle, Pryce hands over a head count and nothing else. The passengers are safe. Hale still runs the station tonight.'});
Object.assign(auroraIndependent,{message:'Send the full report to independent rescue',label:'Send the full report to independent rescue',title:'On the Record',at:'l3',
  commands:['Send the full report to independent rescue','Send the report to the rescue desk','Call independent rescue'],
  text:'The rescue desk logs the passenger names and sends a crew from outside the station. The report becomes part of an open inquiry, and Hale loses access to the Command Deck. When Mara steps off the shuttle, she asks Kai who saw the list. You tell her the truth before he can change the subject.'});
// In this fictional court story, the old evidence slots and choice IDs remain valid.
const heian=byPreset.p9;
heian.premise='Akio, the court steward lays a folded notice on the floor in front of you. It says sacks meant for flood-struck households went missing while you held the storehouse key. You didn’t hold it that night. Behind a painted screen, Sen slips you a petition on blue paper. “My mother wrote this. Captain Raiden returned it unopened. If they read your name aloud tomorrow, the court can close the case without ever reading hers.”';
heian.locations.l1.desc='Painted screens break the Palace Gallery into narrow rooms. One stands at an angle, leaving a wet ink mark visible along its foot.';
heian.locations.l2.desc='In the Garden Pavilion, a path of damp earth runs between the gallery and the archive.';
heian.locations.l3.desc='The Archive Hall holds each official copy beside a narrow slot for corrections.';
heian.npcs.ally.idle=['Sen smooths the petition with two fingers. “Don’t let the accusation become the only paper anyone reads.”','Sen slips the petition back into its fold. “My mother sent it once. She hasn’t asked me to send it twice.”'];
heian.npcs.inf.idle=['Haku shifts the broom to their other hand. “Some of us have to be here again tomorrow.”'];
heian.clues.x1.text='The moved screen hid a wet ink stamp on the floor. The impression matches the storehouse seal, but the notice blaming you says the seal never left the archive. A trail of wet footprints crosses toward the Garden Pavilion.';
heian.clues.x2.text='The damp prints turn at the pavilion and head for the Archive Hall. On a splinter in the rail hangs a silk sleeve torn from an outer robe. Ink dots the cuff. Haku sweeps around the prints instead of brushing them away.';
heian.clues.x3.text='Haku recognises the sleeve as Captain Raiden’s. They saw Raiden take the key and later carry a wet register into the archive. Haku will sign a sealed statement, but asks you not to call them up by name in the open hall.';
heian.npcs.inf.topics[0].text='Haku puts the broom down. “I saw him take the key. You can put that in a sealed statement and I’ll sign it. Just don’t say my name in front of the guards. I have to walk past them when I bring my daughter home.”';
heian.clues.x4.text='The altered register carries your name. Under a lamp, the older entry shows that Raiden sent the sacks to his own household. The court clerk can read the register aloud now and order the storehouse opened, but the open procedure also requires Haku’s name on the witness list. A sealed petition keeps the name out of the hall and still lets the steward act, but it must wait until tomorrow.';
heian.clues.x4.next='Read the register in open court for help today, or file a sealed petition that protects Haku’s name.';
heian.truth.reveal='Captain Raiden diverted the flood supplies to his own household and put your name in the register. Haku saw who took the key.';
heian.truth.next=heian.clues.x4.next;
heian.companionScene={
  prompt:'Ask Sen about the petition',topic:'heian-petition',
  direct:/^(?:ask sen about|sen what do you know about) (?:the )?(?:petition|blue paper|register|seal|witness|hearing)$/,
  follow:/^ask (?:him|her|them) (?:why|about (?:the )?(?:petition|register|witness|hearing))$/,
  lines:[
    'Sen holds the petition by its dry corner. “My mother was asking for one sack, not a favor. A clerk told her the whole delivery had already gone out. If that seal moved, we can find where it went.”',
    'Sen turns the paper so the light catches the smear. “That stamp hasn’t dried. The prints go to the garden. Let’s follow them before the sweepers come.”',
    'Sen holds the sleeve beside the notice. “We have a cuff and a trail, not a name. Ask Haku what they saw.”',
    'Sen waits until Haku picks up the broom. “We need the register even if Haku signs. I’d rather show a record than ask anyone here to take my word.”',
    'Sen folds the petition around the register copy. “My mother will eat sooner if we read this now. Haku asked us not to say their name. If we leave it sealed, mother waits another night, but Haku goes home without the guards hearing.”',
  ],
};
const [heianOpen,heianSealed]=heian.finale.options;
Object.assign(heianOpen,{message:'Read the register in open court',label:'Read the register in open court',title:'The Open Record',at:'l3',
  commands:['Read the register in open court','Make the register public','Read the register aloud before the court'],
  text:'The clerk reads the old entry and then the new one. You read Haku’s name from the witness list and hear the broom stop in the corridor. By dusk, the storehouse doors are open and Sen’s mother has her sack. Your name is cleared before the court. Haku is still standing by the side gate when you leave.'});
Object.assign(heianSealed,{message:'File a sealed petition',label:'File a sealed petition',title:'The Sealed Petition',at:'l3',
  commands:['File a sealed petition','Submit the sealed petition','Give the clerk the sealed petition'],
  text:'Haku signs where the screens hide the table. The clerk seals the register with the blue petition and brings both to the steward. In the morning, your name comes off the notice and Raiden loses the storehouse key. At the flood shelter, Sen’s mother is already standing in line. She counted out one more night of rice before the doors opened.'});
heian.npcs.inf.topics[0].why='Haku keeps their voice low. “I can give you a name and still have to come back through the gate tomorrow. I’m asking you to let me do both.”';
festival.npcs.inf.topics[0].why='Noor looks at the empty music stand. “I let Reika call it stage management. Then I watched a pair pack up before they got a turn. That’s when I kept the original slips.”';
aurora.npcs.inf.topics[0].why='Pryce presses a fingernail into the crease of the meter strip. “I thought saving the paper was enough. Then I heard the knock a second time and knew no one had gone back for them.”';
// The village's old clue and ending IDs remain valid for existing campaigns.
const hollowPine=byPreset.p10;
const bellKeeper=hollowPine.npcs.vil.name;
const bellWitness=hollowPine.npcs.inf.name;
hollowPine.premise='Kuro, the village asked you to bind the thing that comes out of the river. Mei is patching a red coat when you arrive. Its sleeves are too short for her. “It dragged my brother out of the flood,” she says. “Last night it brought back his coat.” At the shrine, the charm over the flood mark hangs in two clean halves. The water is already above the lower half.';
hollowPine.locations.l1.desc='The Village Shrine stands on the old flood line. The knot that held its bell has been cut, not untied.';
hollowPine.locations.l2.desc='The Forest Path runs along the shuttered floodgate. The mud is deep enough to keep last night’s tracks.';
hollowPine.locations.l3.desc='The Bone Market was built on high ground. Its loading platform looks down on the floodgate.';
hollowPine.npcs.ally.idle=['Mei drapes the red coat over one arm. “I can be grateful it saved him and still wish it would stop coming to our door.”'];
hollowPine.npcs.inf.idle=[bellWitness+' scrapes the mud off one boot. “I came to see how high it’s got. It wasn’t this high when I left.”'];
hollowPine.clues.x1.text='The cut charm is a tether. One half still points toward the river and the other wraps around an empty bell hook. The bell is gone. From the path below comes the sound of water hitting a closed gate.';
hollowPine.clues.x2.text='Webbed tracks go from the river to the gate lever and turn back. A square heel stamped with a copper ring goes from the lever toward the market. The tracks do not belong to the same creature.';
hollowPine.clues.x3.text=bellWitness+' saw '+bellKeeper+' drag the flood bell down the trail and wedge the gate shut. The guardian was pulling at the gate from the water side, not trying to climb out.';
hollowPine.npcs.inf.topics[0].text=bellWitness+' points to the gate. “I saw the bell go past. '+bellKeeper+' told me it was for repairs. Then I saw the wedge go in. I should’ve walked up to the market right then.”';
hollowPine.npcs.inf.topics[0].why=bellWitness+' looks at the water line. “I thought the bell would fix it like it always does. I never thought about who had to do the pulling.”';
hollowPine.clues.x4.text='The bill under the flood bell names '+bellKeeper+' as the seller. The buyer hasn’t arrived. Its inscription says a single ring will pull the guardian back into the tether for another winter; it can lift the gate now but cannot leave. Break the bell instead and the guardian goes free. The village can raise the gate by hand from the market winch, but the lower road will flood while you get people up here.';
hollowPine.clues.x4.next='Ring the flood bell to open the gate now, or break the bell and get the village to the winch.';
hollowPine.truth.reveal=bellKeeper+' sold the flood bell and wedged the gate shut to force the village to buy it back. The guardian was trying to let the water through.';
hollowPine.truth.next=hollowPine.clues.x4.next;
hollowPine.companionScene={
  prompt:'Ask Mei about the guardian',topic:'hollow-pine-guardian',
  direct:/^(?:ask mei about|mei what do you know about) (?:the )?(?:guardian|red coat|bell|flood bell|floodgate)$/,
  follow:/^ask (?:her|them) (?:why|about (?:the )?(?:guardian|coat|bell|gate))$/,
  lines:[
    'Mei turns the coat over. “My brother held its neck while it swam. He says the bell rang and it had to let go before he could thank it.”',
    'Mei looks at the empty hook. “I heard that bell every flood. I thought it was calling for help, not telling someone they had to come.”',
    'Mei crouches by the tracks. “It pulled at the gate. You can see where its feet slid. Ask '+bellWitness+' about the other prints.”',
    'Mei shakes water out of the coat. “If the bell’s at the market, we should get there before whoever bought it.”',
    'Mei checks the winch. “If we use the bell, we can save the lower road and keep everyone dry. If we break it, I’ll go door to door. I know who lives down there.”',
  ],
};
const [pineBell,pineFree]=hollowPine.finale.options;
Object.assign(pineBell,{message:'Ring the flood bell',label:'Ring the flood bell',title:'One More Winter',at:'l3',
  commands:['Ring the flood bell','Ring the bell','Bind the guardian with the flood bell'],
  text:'One note rolls down the river. The guardian puts its shoulder against the gate until the wedge comes loose. The water falls below the road before it reaches the first doorstep. Mei takes the red coat to the riverbank. The guardian takes one step toward her, then stops where the tether holds.'});
Object.assign(pineFree,{message:'Break the bell and open the gate by hand',label:'Break the bell and open the gate by hand',title:'The First Watch',at:'l3',
  commands:['Break the bell and open the gate by hand','Break the flood bell','Break the bell','Free the guardian'],
  text:'The bell cracks without ringing. Mei brings the last family up the road just before the water reaches their front step. Six of you lean on the market winch until the gate rises. Wet blankets hang from the stalls that night. On the first watch, Mei ties a red strip to the winch handle. Far downriver, a head breaks the surface and keeps going.'});
// Save-compatible Emberfall: the magic moves warmth; it never creates it.
const emberfall=byPreset.p11;
const emberPatron=emberfall.npcs.vil.name;
const emberWitness=emberfall.npcs.inf.name;
emberfall.premise='Sera, at noon the fountain in Emberfall freezes around a falling coin. Across the square the patron’s glasshouse is warm enough for fruit. Mira gives you a slip stamped “hearth credit.” Her brother paid it yesterday. Last night his room frosted over from the inside. “They call it a winter sickness,” she says. “It only happens in houses that paid.”';
emberfall.locations.l1.desc='In the Market Square, the glasshouse windows sweat while water freezes on the stalls outside.';
emberfall.locations.l2.desc='The Old Library keeps the town’s first heating charter chained to a reading desk.';
emberfall.locations.l3.desc='The Watchtower holds the hearth wheel. Every number on its rim points to a house. Through the glass floor you can see the patron’s heated wards and the unheated streets below.';
emberfall.npcs.ally.idle=['Mira tucks the stamped slip into her sleeve. “I can bring my brother upstairs. I can’t carry up the whole street.”'];
emberfall.npcs.inf.idle=[emberWitness+' turns the chain on the reading desk over so the stamp faces up. “Signatures last longer than promises.”'];
emberfall.clues.x1.text='The same crest is stamped on Mira’s hearth credit and on the coins handed out at three freezing stalls. Every credit has a house number. The glasshouse takes none of those coins, but its crest is identical.';
emberfall.clues.x2.text='The charter says the hearth wheel can only move warmth between numbered places. It was built for people to lend warmth to their neighbors. Three pages showing who can collect a debt were cut out. A loose thread on the chain is the same blue as the librarian’s cuff.';
emberfall.clues.x3.text=emberWitness+' kept the last page. It records '+emberPatron+' changing payment from coin to warmth and sending the difference to the patron’s wards. The transfer sheet is under the Watchtower floor.';
emberfall.npcs.inf.topics[0].text=emberWitness+' takes a page out of their sleeve. “I signed as the witness. I thought they were moving heat from empty houses. When I saw your brother’s street on the sheet, I came back for this.”';
emberfall.npcs.inf.topics[0].why=emberWitness+' presses a thumb over the signature. “I kept it because my name is there too. Otherwise I could tell myself I was only the librarian.”';
emberfall.clues.x4.text='The transfer sheet names every house the wheel is draining. Lift the main gear and that stops at once, but the wards lose their heat too. Mira points out the forge hall as a place to move the patients. Keep the wheel turning and you can reverse the transfers one street at a time, without cooling the wards. For that, only the patron has the counter-key. You could get it by promising a hearing instead of an arrest today.';
emberfall.clues.x4.next='Stop the hearth wheel and move the ward patients, or make a public pact to reverse the transfers.';
emberfall.truth.reveal=emberPatron+' used hearth credits to take warmth from paying homes and heat the patron’s wards. The sickness is the wheel taking heat, not something spreading from person to person.';
emberfall.truth.next=emberfall.clues.x4.next;
emberfall.companionScene={
  prompt:'Ask Mira about the hearth credits',topic:'emberfall-hearth',
  direct:/^(?:ask mira about|mira what do you know about) (?:the )?(?:hearth credits?|coins?|charter|wheel|wards?|pact|her brother)$/,
  follow:/^ask (?:her|them) (?:why|about (?:the )?(?:credits?|charter|wheel|wards?|pact))$/,
  lines:[
    'Mira rubs the number on the slip. “He paid on time. The collector even congratulated him. I want to know where that little number goes.”',
    'Mira holds the credit against the crest on the glasshouse door. “Same stamp. Let’s find out what it’s supposed to promise.”',
    'Mira reads the last intact line of the charter. “It says lend, not take. Ask '+emberWitness+' what was on the missing pages.”',
    'Mira takes a breath. “We know where it goes. We need the sheet with the house numbers if we’re ever going to get it back.”',
    'Mira looks down at the ward windows. “If we stop it now, I can bring patients to the forge hall. If we reverse it, nobody in the ward has to move, but some homes stay cold until their turn. I’m not letting the patron write that promise alone.”',
  ],
};
const [emberStop,emberPact]=emberfall.finale.options;
Object.assign(emberStop,{message:'Stop the hearth wheel and move the patients',label:'Stop the hearth wheel and move the patients',title:'The Forge Hall',at:'l3',
  commands:['Stop the hearth wheel and move the patients','Stop the hearth wheel','Shut down the hearth wheel'],
  text:'The wheel stops. For the first time that day the frost on Mira’s brother’s sill doesn’t climb. You spend the evening carrying ward patients down the stairs to the forge hall. The smith takes the doors off to fit the last bed through. Nobody gets their borrowed heat back tonight. At dawn, the magistrate comes for the transfer sheet.'});
Object.assign(emberPact,{message:'Make a public pact to reverse the transfers',label:'Make a public pact to reverse the transfers',title:'The Counter-Key',at:'l3',
  commands:['Make a public pact to reverse the transfers','Reverse the transfers with a public pact','Make the public pact'],
  text:'Mira reads the terms from the tower steps before the patron hands over the counter-key. The wards stay warm. On the first street the frost runs off the walls in sheets; on the last, neighbors share blankets until morning. Nobody is arrested tonight. Mira pins the transfer sheet next to the pact so the hearing can start with the numbers instead of a promise.'});
export const publicAdventure = w => ({id: w.id, title: w.title, premise: w.premise,
  genre: w.genre, genres: w.genres, playerName: w.playerName, icon: w.icon});
