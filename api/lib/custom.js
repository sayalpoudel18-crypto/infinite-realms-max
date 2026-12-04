import crypto from 'node:crypto';
import { ApiError, isObj, txt } from './util.js';
import { plain } from './text.js';

/**
 * Custom adventures (free, deterministic, no AI). The player supplies a genre, setting, hero name,
 * companion and goal; the server fills a fixed mystery template (4-clue chain, 3 places, 3 characters,
 * 2 endings). The same inputs always rebuild the identical world, so the browser never needs the
 * hidden clue graph and a save is bound to its inputs through the world id.
 */

export const CUSTOM_GENRES = ['Fantasy', 'Sci-Fi', 'Mystery', 'Horror'];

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
      ['Take the proof to the authorities', /\b(?:take|bring|hand|give|deliver)\b.*\b(?:proof|authorities|evidence)\b/, 'Justice by the Book', 'You carry the ledger and the surviving page to the proper authorities. {V} is arrested before dawn, and {S} learns the truth through a fair hearing instead of a brawl. “{G}” follows naturally.'],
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
      ['Alert the whole crew', /\balert\b.*\b(?:crew|everyone|all)\b|\bbroadcast\b/, 'Open Channel', 'You broadcast the logs, the readings and the case contents to every screen aboard {S}. By the time {V} reaches the airlock, the crew is waiting. There are no more secrets on this ship.'],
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
      ['Take the file to the newspapers', /\b(?:take|bring|send|give)\b.*\b(?:file|newspaper|newspapers|press|papers)\b/, 'Front Page', 'You deliver the file to the morning paper. By noon, all of {S} is reading {V}’s signature in print. There is no hiding place left, and the case is closed in public.'],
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
      ['Burn the journal and seal the cellar', /\b(?:burn|seal|destroy)\b/, 'The Bargain Broken', 'You carry the journal down to the cellar, burn it in the cell, and seal the door with {A} holding the lantern. The scraping behind the wall stops. For the first time in years, {S} is quiet.'],
      ['Confront {V} at the cellar door', /\bconfront\b/, 'What the Dark Wanted', 'You stand with {A} at the cellar door as {V} descends with the bowl. You say the name from the journal aloud. The dark answers, and it does not want the bowl any more. It wants {V}.'],
    ],
  },
};

const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001F\u007F*{}<>`\\[\]|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const fill = (s, v) => String(s).replace(/\{([SHAGVI])\}/g, (_, k) => v[k]);

export function sanitizeCustom(input) {
  if (!isObj(input)) throw new ApiError(400, 'invalid_custom', 'Custom adventure details are missing.');
  const genre = CUSTOM_GENRES.find(g => g === input.genre);
  if (!genre) throw new ApiError(400, 'invalid_custom', `Pick a genre: ${CUSTOM_GENRES.join(', ')}.`);
  const setting = clean(input.setting, 60), hero = clean(input.hero, 30);
  if (setting.length < 2) throw new ApiError(400, 'invalid_custom', 'Describe the setting in a few words (for example, “the drowned city of Vael”).');
  if (hero.length < 1) throw new ApiError(400, 'invalid_custom', 'Give your character a name.');
  return { genre, setting, hero, companion: clean(input.companion, 30), goal: clean(input.goal, 120) };
}

export function buildCustomWorld(input) {
  const p = sanitizeCustom(input);
  const t = T[p.genre];
  const digest = crypto.createHash('sha256').update(JSON.stringify([p.genre, p.setting, p.hero, p.companion, p.goal])).digest();
  const id = 'c-' + digest.toString('hex').slice(0, 10);
  const V = t.villains[digest[10] % t.villains.length];
  const I = t.informants[digest[11] % t.informants.length];
  const A = p.companion || t.ally;
  const v = { S: p.setting, H: p.hero, A, G: p.goal || t.goal, V, I };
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
    inf: { id: 'inf', name: I, aliases: words(I), role: t.iRole, loc: 'l2', topics: [{ id: 'a', requires: ['x2'], gives: 'x3', text: f(t.topic) }],
      idle: [`${I} keeps their eyes down. “I do not want any trouble.”`, `${I} shrugs. “Ask me when you know what to ask.”`] },
    vil: { id: 'vil', name: V, aliases: words(V), role: t.vRole, loc: 'l1', topics: [],
      idle: [`${V} smiles thinly. “I hear you have been asking questions in ${p.setting}.”`, `${V} studies you. “I would be careful where you look.”`] },
  };
  const finale = { options: t.ends.map((e, i) => ({ id: ['a', 'b'][i], message: f(e[0]), label: f(e[0]), re: e[1], title: e[2], text: f(e[3]) })) };
  return {
    id, icon: t.icon, title: p.setting, genre: p.genre, genres: [p.genre, 'Custom'], playerName: p.hero, cultivation: false, custom: true,
    premise: f(t.premise), rules: 'Fixed mystery truth. Evidence is concrete.',
    stakes: `Time is short. The longer you wait, the harder it gets to reach your goal: ${v.G}.`,
    deadline: { turn: 8, text: 'time runs out on your quest' },
    start: 'l1', startInventory: [{ id: 'kit', name: 'Traveller’s Kit', qty: 1 }],
    factions: { allies: 'Your allies', rivals: `${V}’s circle` },
    locations, npcs, clues,
    truth: { culprit: V, victim: p.setting, reveal: f(t.truth), unlockedBy: ['x3', 'x4'], next: f(t.next) },
    secrets: [{ term: V.toLowerCase(), after: 'x3' }], alertClues: [], qa: [],
    events: [{ id: 'bell', turn: 8, text: `Time is running out on your quest: ${v.G}.`, flag: 'late' }],
    finale,
  };
}
