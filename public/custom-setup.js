const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const invalid = message => Object.assign(new Error(message), {status: 400});
export const CUSTOM_GENRES = ['Fantasy', 'Sci-Fi', 'Mystery', 'Horror', 'Romance', 'Isekai', 'Action', 'Slice of Life', 'Historical', 'Supernatural'];

// Fixed, enforceable resource profiles. Values are shared by creator UI and engine.
export const CUSTOM_SUPPLIES = Object.freeze({
  standard: Object.freeze({label:'Standard',hp:100,hpMax:100,energy:100,energyMax:100,gold:50}),
  scarce: Object.freeze({label:'Scarce supplies',hp:60,hpMax:80,energy:30,energyMax:60,gold:5}),
  prepared: Object.freeze({label:'Well supplied',hp:100,hpMax:100,energy:100,energyMax:100,gold:100})
});
export function supplyDescription(mode='standard') {
  const p=CUSTOM_SUPPLIES[mode];
  return p.label+' — HP '+p.hp+'/'+p.hpMax+', energy '+p.energy+'/'+p.energyMax+', '+p.gold+' in-game gold';
}

const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001F\u007F*{}<>`\\[\]|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export function sanitizeCustom(input) {
  if (!isObj(input)) throw invalid('Custom adventure details are missing.');
  if (['genre', 'setting', 'hero', 'companion', 'goal', 'title', 'opening', 'supplies', 'keepsake', 'keepsakeNote'].some(k => input[k] !== undefined && typeof input[k] !== 'string')) throw invalid('Adventure details must be text.');
  const genre = CUSTOM_GENRES.find(g => g === input.genre);
  if (!genre) throw invalid(`Pick a genre: ${CUSTOM_GENRES.join(', ')}.`);
  const setting = clean(input.setting, 60), hero = clean(input.hero, 30);
  if (setting.length < 2) throw invalid('Describe the setting in a few words (for example, “the drowned city of Vael”).');
  if (hero.length < 1) throw invalid('Give your character a name.');
  const supplies=input.supplies||'standard';
  if(!Object.hasOwn(CUSTOM_SUPPLIES,supplies))throw invalid('Choose a valid starting resource rule.');
  const title = clean(input.title, 60), opening = clean(input.opening, 400);
  const keepsake=clean(input.keepsake,40), keepsakeNote=clean(input.keepsakeNote,240);
  if(keepsakeNote&&!keepsake)throw invalid('Name your starting keepsake before describing it.');
  return { genre, setting, hero, companion: clean(input.companion, 30), goal: clean(input.goal, 120), ...(title && title !== setting ? {title} : {}), ...(opening ? {opening} : {}), ...(supplies!=='standard'?{supplies}:{}), ...(keepsake?{keepsake,...(keepsakeNote?{keepsakeNote}:{})}:{}) };
}

// A share link contains only the canonical setup, never a campaign identity or state.
const prefix = '#adventure=';
export function customShareFragment(input) {
  return prefix + encodeURIComponent(JSON.stringify(sanitizeCustom(input)));
}
export function readCustomShare(fragment) {
  if (typeof fragment !== 'string' || !fragment.startsWith(prefix)) return null;
  if (fragment.length > 12000) throw invalid('This adventure link is too long.');
  try {
    const raw = JSON.parse(decodeURIComponent(fragment.slice(prefix.length)));
    if (!isObj(raw) || Object.keys(raw).some(k=>!['genre','setting','hero','title','companion','goal','opening','supplies','keepsake','keepsakeNote'].includes(k)))
      throw Error();
    return sanitizeCustom(raw);
  } catch { throw invalid('This adventure link is invalid or incomplete. Ask for a new link.'); }
}
