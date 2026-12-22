import {worlds} from './worlds.js';
import {backupLimit, createBackup, readBackup} from './save-transfer.js';

const narrowGame = matchMedia('(max-width: 850px)');
const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const fmt = text => esc(text).replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
const hex = length => Array.from(crypto.getRandomValues(new Uint8Array(length)), b => b.toString(16).padStart(2, '0')).join('');
const keyName = id => 'irm-v1-key-' + id;
const draftName = id => 'irm-v1-draft-' + id;
const rejectedName = id => 'irm-v1-rejected-' + id;
const pendingName = id => 'irm-v1-pending-' + id;
const openWorlds = new Map();
let current;
let legacy;
let catalog;
let catalogRequest;
let catalogNav = 0;
let catalogError = '';
let guestPresetId = '';
let presetResumeOnly = false;
let browse = false;
let savedOnly = false;
let creatorOpen = false;
const creatorDraftKey = 'irm-v1-creator-draft';
const creatorFields = {genre:40,setting:60,hero:30,companion:30,goal:120};
let creatorDraft = {};
try {
  const saved = JSON.parse(sessionStorage.getItem(creatorDraftKey));
  for (const [name,limit] of Object.entries(creatorFields))
    if (typeof saved?.[name]==='string') creatorDraft[name]=saved[name].slice(0,limit);
} catch { /* Drafts still survive navigation when tab storage is unavailable. */ }
function setCreatorDraft(draft) {
  creatorDraft=draft;
  try {
    if (Object.keys(draft).length) sessionStorage.setItem(creatorDraftKey,JSON.stringify(draft));
    else sessionStorage.removeItem(creatorDraftKey);
  } catch { /* Keep the live copy until this page closes. */ }
}
function creatorValues(form) {
  return Object.fromEntries(Object.entries(creatorFields).map(([name,limit])=>
    [name,form.elements[name].value.slice(0,limit)]));
}
let restoreOpen = false;
let rootsOpen = false;
const rootVariants = [
  {...worlds[0],id:'h-dual',title:'Path of the Twin Current',icon:'🌊',premise:'Fire and Water · Normal Grade. Learn why two elements woke together.'},
  {...worlds[0],id:'h-fire',title:'Path of the Sunheart',icon:'🔥',premise:'Fire · High Grade. Start with more Qi and learn to control it.'},
  {...worlds[0],id:'h-wood',title:'Path of the Jade Seed',icon:'🌱',premise:'Wood · Normal Grade. Learn to restore health with Wood Qi.'},
];
const notesKey = id => 'irm-v1-notes-' + id;
const readDevice = (key, fallback = '') => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
const hasSave = id => Boolean(openWorlds.get(id)?.data || readDevice(keyName(id)));
const deck = name => {
  try {
    const list = JSON.parse(readDevice('irm-' + name, '[]'));
    return Array.isArray(list) ? list.filter(id => typeof id === 'string').slice(0, 64) : [];
  } catch { return []; }
};
const actionList = (name, id) => {
  const list = deck(name);
  const next = list.includes(id) ? list.filter(x => x !== id) : [id, ...list].slice(0, 64);
  try { localStorage.setItem('irm-' + name, JSON.stringify(next)); return true; }
  catch { storageWarning('Your ' + name + ' could not be saved on this device.'); return false; }
};
const realms = {
  h:['#211c2d','#927f80','#e7c686','mountains'], t:['#1e2738','#4e6b89','#e3c687','tower'],
  n:['#17262b','#337477','#e5ac88','city'], v:['#341f30','#965d71','#e7c18c','palace'],
  a:['#343126','#747655','#dfc38e','city'], s:['#191b35','#655e95','#efc68c','orbit'],
};
function cover(w) {
  const [low, high, sun, shape] = realms[w.id[0]] ??
    (w.genres.includes('Sci-Fi') ? realms.s : w.genres.includes('Romance') ? realms.v : realms.h);
  const line = {
    mountains: 'M0 130L48 75 78 105 117 47 155 99 190 62 242 123 285 67 320 101V180H0Z',
    tower: 'M0 132L57 102 93 114 145 122 145 42 158 42 158 29 164 13 171 29 171 42 185 42 185 117 244 94 320 128V180H0Z',
    city: 'M0 127H27V96H40V121H59V76H88V115H103V50H119V114H141V85H162V110H181V66H212V119H231V91H253V123H275V101H292V129H320V180H0Z',
    palace: 'M0 137H40V108H70V93H87L111 79 141 98V67H150V56L163 37 176 55V66H186V95L214 79 240 98H259V113H285V136H320V180H0Z',
    orbit: 'M0 147Q124 81 320 140V180H0Z'
  }[shape];
  const id = 'cover-' + w.id;
  return `<div class="cover"><svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" focusable="false" aria-hidden="true">
    <defs><linearGradient id="${id}" x2="1" y2="1"><stop stop-color="${low}"/><stop offset="1" stop-color="${high}"/></linearGradient></defs>
    <rect width="320" height="180" fill="url(#${id})"/><circle cx="235" cy="51" r="28" fill="${sun}" opacity=".82"/>
    <path d="M55 42h2m39 15h2m39 -34h2m128 21h2m26 23h2m-90 -30h2M27 62h2m53 -26h2" stroke="${sun}" stroke-width="2" stroke-linecap="round"/>
    ${shape === 'orbit' ? '<ellipse cx="234" cy="52" rx="46" ry="11" transform="rotate(-22 234 52)" fill="none" stroke="#edcfaa" opacity=".68"/>' : ''}
    <path d="${line}" fill="${low}"/><path d="M0 149Q46 125 90 150T177 148T260 139T320 149V180H0Z" fill="#101014" opacity=".8"/>
    </svg><span class="cover-mark" aria-hidden="true">${esc(w.icon)}</span></div>`;
}
const shortChoices = {
  'Investigate my spirit roots': 'Test my spirit root',
  'Ask Examiner Lin about the evidence': 'Ask Lin',
  'Warn Jae about the third bell': 'Warn Jae',
  'Ask Jae to check the watch roster': 'Check Jae’s roster',
  'Ask Examiner Lin why the test matters': 'Ask Lin why',
  'Read Wen Ruo’s sealed letter': 'Read the letter',
  'Read folio seven': 'Read folio seven',
  'Compare the night ledger': 'Check the ledgers',
  'Ask Mei about the bell order': 'Ask Mei about the bell',
  'Inspect the bell rope': 'Check the rope',
  'Publish the evidence in Rain Court': 'Go public',
  'Give Lin the evidence for a private inquiry': 'Give the proof to Lin',
  'Make a deal with Sui to open the south gate': 'Make a deal with Sui',
  'Review the chapter evidence': 'Review clues',
  'Show me my stats': 'My stats',
  'Show my quests': 'My goals',
};
const choiceLabel = text => shortChoices[text] || text;
function publicWorldId(id) {
  return /^(?:[htnvas]|[tnvas]-full|h-dual|h-fire|h-wood|p(?:[1-9]|1[0-4]))$/.test(id) ? id : '';
}
function publicWorldLink(id) {
  const world = publicWorldId(id);
  if (!world) return '';
  return location.origin + '/?' + new URLSearchParams({play: world}).toString();
}
const discoveredEvidence = s => [...s.clues, ...Object.values(s.chapterTwo?.evidence ?? {}), ...(s.chapterThree?.record ? [s.chapterThree.record] : [])];
// Merely available quests and unearned findings stay out of the journal.
const recordedSideQuest = (state,director) => state.secondSignal && director.sideQuest;
const clueLines = entries => entries.length ? entries.map(e=>'• '+String(e)).join('\n') : 'None yet.';
function downloadStory(game) {
  const {state:s,turns,director}=game.data;
  const root=s.spiritRoot?.confirmed ? s.spiritRoot.elements.join(' and ')+' · '+s.spiritRoot.grade+' Grade' : '';
  const objective=s.quests.find(q=>q.status==='active')?.description || (s.ending ? 'Ending: '+s.ending.title : 'No active objective.');
  const evidence=discoveredEvidence(s);
  const side=recordedSideQuest(s,director);
  const transcript=turns.map(t=>(t.who === 'gm' ? 'Game Master' : 'You')+':\n'+t.text).join('\n\n');
  const text=[game.w.title+' — Story journal', 'Turn '+s.turn+' · '+s.location,
    'Realm: '+s.progression.realm, ...(root ? ['Confirmed root: '+root] : []),
    'Objective: '+objective, 'Discovered clues:\n'+clueLines(evidence),
    ...(side ? ['Side story: '+side.title+'\n'+side.summary+'\n'+clueLines(side.findings)] : []),
    'Recent transcript (up to 40 messages; not the full story):\n\n'+transcript].join('\n\n');
  downloadText(text, 'infinite-realms-' + game.w.id + '.txt');
}
function downloadText(text, filename) {
  const url = URL.createObjectURL(new Blob([text], {type: 'text/plain;charset=utf-8'}));
  const a = document.createElement('a'); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
}
const customDraftKey = 'irm-v1-customs';
let customDrafts = [];
function readCustomDrafts() {
  const stored = JSON.parse(localStorage.getItem(customDraftKey) || '[]');
  if (!Array.isArray(stored)) throw Error('The custom adventure list is unavailable.');
  return stored.filter(x => /^c-[a-f0-9]{32}$/.test(x?.id ?? '') && Array.isArray(x.genres) && x.custom && typeof x.title === 'string');
}
try { customDrafts = readCustomDrafts(); } catch {}
const expandedCopies = worlds.filter(w => /^[tnvas]$/.test(w.id)).map(w =>
  ({...w, id: w.id + '-full', title: w.title + ' (expanded)'}));
let copies = [];
const restartKey = 'irm-v1-extra-runs';
let refreshVisibleShelf;
window.addEventListener('storage', event => {
  if (event.storageArea !== localStorage) return;
  const prefix = keyName('');
  const id = event.key?.startsWith(prefix) ? event.key.slice(prefix.length) : '';
  if (id) {
    const cached = openWorlds.get(id);
    // Don't discard an active story or its unsent draft. The server handles
    // conflicts there; the library should not advertise a deleted cached run.
    if (cached && cached !== current && cached.key && cached.key !== readDevice(keyName(id)))
      openWorlds.delete(id);
  }
  if (!current && (id || [customDraftKey,restartKey,'irm-bookmarks','irm-pins'].includes(event.key)))
    refreshVisibleShelf?.();
});
const isLinkedSave = w => w.linkedSave === true || /^run-[a-f0-9]{32}$/.test(w.id) &&
  w.title.endsWith(' (linked save)');
function readRunCards() {
  const saved = JSON.parse(localStorage.getItem(restartKey) || '[]');
  if (!Array.isArray(saved)) throw Error('The separate games list is unavailable.');
  return saved.filter(w =>
    /^run-[a-f0-9]{32}$/.test(w?.id ?? '') && typeof w.serverId === 'string' &&
    typeof w.title === 'string' && Array.isArray(w.genres));
}
try { copies = readRunCards(); } catch {}
function withRunCards(change) {
  const update = () => {
    copies = readRunCards();
    return change(copies);
  };
  return navigator.locks ? navigator.locks.request(restartKey, update) : update();
}
function writeRunCards(next) {
  localStorage.setItem(restartKey,JSON.stringify(next));
  copies = next;
}
const allWorlds = () => [...worlds, ...(catalog?.worlds ?? []), ...customDrafts, ...expandedCopies, ...rootVariants, ...copies];

function downloadBackup(text) {
  const url = URL.createObjectURL(new Blob([text], {type:'application/json'}));
  const a = document.createElement('a');
  a.href = url; a.download = 'infinite-realms-save.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
async function restoreCampaign(payload, stillOpening) {
  if (payload.world.startsWith('p')) await loadCatalog();
  if (!stillOpening()) return;
  const preflight = await api('/api/campaign', {...payload,resumeOnly:true});
  if (!stillOpening()) return;
  if (preflight.status !== 200) throw Error(preflight.result.error || 'This saved campaign could not be found.');
  let w = allWorlds().find(x => x.id === payload.world);
  if (payload.world.startsWith('c-')) {
    const {status,result} = await api('/api/adventures', payload.custom);
    if (!stillOpening()) return;
    if (status !== 200 || result.id !== payload.world) throw Error('The custom campaign details do not match this transfer file.');
    w = {...result,custom:payload.custom};
  }
  if (!w) throw Error('That world is unavailable on this preview.');
  const restoredId = await withRunCards(latest => {
    // The lock can outlast the form. Don't change cards after a cancellation.
    if (!stillOpening()) return;
    const existing = allWorlds().find(card=>(card.serverId ?? card.id)===payload.world &&
      (openWorlds.get(card.id)?.key ?? readDevice(keyName(card.id)))===payload.key);
    if (existing) return existing.id;
    if (latest.length >= 32) throw Error('This browser already has 32 separate runs. No save was changed.');
    const id = 'run-' + hex(16);
    const wCopy = {...w, id, serverId:payload.world, linkedSave:true, title:w.title + ' (linked save)'};
    try {
      localStorage.setItem(keyName(id),payload.key);
      writeRunCards([wCopy,...latest]);
      return id;
    } catch {
      try { localStorage.removeItem(keyName(id)); } catch {}
      throw Error('This browser could not store the restored save. Existing saves were not changed.');
    }
  });
  if (!restoredId || !stillOpening()) return;
  restoreOpen = false;
  await play(restoredId, true);
}
async function launchSeparately(game, type) {
  if (game.launchingCopy) return;
  game.launchingCopy = true;
  const source = game.w;
  const id = 'run-' + hex(16);
  const variant = rootVariants.find(w=>w.id==='h-'+type);
  const fire = Boolean(variant);
  const next = {
    ...(fire ? variant : source), id, serverId: fire ? variant.id : (source.serverId ?? source.id), linkedSave:false,
    title: fire ? variant.title : source.title.replace(/ \((?:new run|linked save)\)$/, '') + ' (new run)',
  };
  try {
    const added = await withRunCards(latest => {
      if (current !== game) return false;
      if (latest.length >= 32) {
        storageWarning('This browser already has 32 separate runs. Your current campaign was not changed.');
        return false;
      }
      writeRunCards([next,...latest]);
      return true;
    });
    if (added && current === game) play(id);
  } catch {
    storageWarning('The separate save could not be registered. Your current campaign was not changed.');
  } finally { game.launchingCopy = false; }
}


function loadCatalog() {
  if (catalog) return Promise.resolve();
  if (!catalogRequest) catalogRequest = (async () => {
    try {
      const {status, result} = await api('/api/adventures');
      if (status !== 200 || !Array.isArray(result.worlds)) throw Error('Could not load the adventure library.');
      catalog = result;
      catalogError = '';
    } catch { catalogError = 'Could not load the adventure library. Try opening it again.'; }
  })().finally(() => { catalogRequest = undefined; });
  return catalogRequest;
}

async function openGuestPreset() {
  const status = $('guest-preset-status'), retry = $('guest-preset-retry');
  const id = guestPresetId;
  if (!status || !retry || !id || retry.disabled) return;
  const opening = ++catalogNav;
  retry.disabled = true;
  status.textContent = presetResumeOnly ? 'Reopening your saved adventure…' : 'Opening your guest adventure…';
  await loadCatalog();
  // A late response must not replace a different story the guest just chose.
  if (opening !== catalogNav || !status.isConnected || current || guestPresetId !== id) return;
  if (catalog && allWorlds().some(w => w.id === id)) {
    await play(id, presetResumeOnly);
    return;
  }
  const trouble = catalog ? 'This guest adventure isn’t in the library.' : 'The adventure library couldn’t load.';
  status.textContent = trouble + (presetResumeOnly ? ' Retry opening your save, or pick another story below.'
    : ' Retry this link, or pick another story below.');
  catalog = undefined;
  retry.disabled = false;
}

function storageWarning(message) {
  $('storage-status').hidden = false;
  $('storage-status').textContent = message;
}
try {
  const raw = readDevice('ir-v09');
  if (raw) {
    legacy = JSON.parse(raw);
    if (!legacy || typeof legacy !== 'object' || Array.isArray(legacy)) throw Error();
  }
} catch {
  storageWarning('An older device save could not be read. This game did not change it.');
}

async function api(path, body, method = body ? 'POST' : 'GET') {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(path, {
      method, headers: {'Content-Type': 'application/json'},
      body: body ? JSON.stringify(body) : undefined, signal: controller.signal,
    });
    const result = await response.json();
    return {status: response.status, result};
  } finally {
    clearTimeout(timeout);
  }
}

const newFilters = () => ({query:'',genre:'',sort:''});
const libraryFilters = {all:newFilters(),saved:newFilters()};
const searchWords = value => String(value ?? '').normalize('NFKD').replace(/\p{M}/gu,'')
  .toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
function readLocalShelf() {
  try { copies = readRunCards(); } catch { /* Keep the last readable list. */ }
  try { customDrafts = readCustomDrafts(); } catch { /* Keep the last readable list. */ }
}
function home() {
  readLocalShelf();
  current = null;
  document.querySelector('header.top').inert = false;
  const card = w => {
    const saved = hasSave(w.id);
    const bookmarked = deck('bookmarks').includes(w.id), pinned = deck('pins').includes(w.id);
    return `<article class="card">
        <div class="card-controls">
          <button type="button" class="btn card-tool" data-deck="bookmarks" data-world="${esc(w.id)}" aria-pressed="${bookmarked}" aria-label="${bookmarked ? 'Remove bookmark for ' : 'Bookmark '}${esc(w.title)}">${bookmarked ? '★' : '☆'}</button>
          ${savedOnly && saved ? `<button type="button" class="btn card-tool" data-deck="pins" data-world="${esc(w.id)}" aria-pressed="${pinned}" aria-label="${pinned ? 'Unpin ' : 'Pin '}${esc(w.title)}">${pinned ? 'Pinned' : 'Pin'}</button>` : ''}
        </div>
        ${cover(w)}<div class="card-copy"><span class="tag">${esc(w.genres.slice(0, 2).join(' · '))}</span>
        <h3>${esc(w.title)}</h3><p>${esc(w.premise)}</p>
        <button class="btn pri play" data-id="${esc(w.id)}" data-resume="${saved}" aria-label="${saved ? 'Continue' : 'Play'} ${esc(w.title)}">${saved ? 'Continue story' : 'Play adventure'}</button></div></article>`;
  };
  const myGames = savedOnly ? 'All adventures' : 'Your games';
  const heading = savedOnly ? 'Your games' : browse ? 'Adventure library' : 'Featured adventures';
  $('app').innerHTML = `<div class="shell"><section class="hero"><span class="eyebrow">The adventure library</span><h1 id="library-heading" class="navigation-heading" tabindex="-1">${savedOnly ? 'Your games' : 'Select a game'}</h1>
    <p>${savedOnly ? 'Return to a story where you left off on this device.' : 'Pick a story. Tap a choice or type what you want to do. No sign-in needed.'}</p>
    <div class="discover-actions"><button class="btn" id="open-library">Search & discover</button><button class="btn" id="saved-view" aria-pressed="${savedOnly}">${myGames}</button>
    <button class="btn" id="show-restore" aria-expanded="${restoreOpen}">Open transferred save</button><button class="btn" id="show-roots" aria-expanded="${rootsOpen}">Choose a spirit root</button><button class="btn pri" id="show-creator" aria-expanded="${creatorOpen}">New game</button></div></section>
    ${guestPresetId ? `<section class="panel discovery" aria-labelledby="guest-preset-title"><h2 id="guest-preset-title">Guest adventure</h2>
      <p id="guest-preset-status" role="status">${presetResumeOnly ? 'Reopen the story on this device.' : 'Open the story from your guest link.'}</p>
      <button class="btn" id="guest-preset-retry" type="button">${presetResumeOnly ? 'Retry saved adventure' : 'Retry guest link'}</button></section>` : ''}
    ${rootsOpen ? `<section class="panel discovery" id="root-options"><h2>Choose your cultivation path</h2>
      <p class="muted">Each path has its own save. Your other games stay where they are.</p>
      <button class="btn pri" type="button" data-root="h-dual">Fire and Water · Normal Grade</button>
      <button class="btn" type="button" data-root="h-fire">Fire · High Grade</button>
      <button class="btn" type="button" data-root="h-wood">Wood · Normal Grade</button>
      <button class="btn" type="button" data-root="h">Mystery root</button></section>` : ''}
    ${restoreOpen ? `<section class="panel discovery"><form id="restore-campaign">
      <h2>Open an existing playthrough</h2><p class="muted">Use your encrypted file and passphrase. This opens the same online playthrough, not an independent copy. Private notes stay on the device where you wrote them.</p>
      <label>Encrypted save file <input type="file" name="backup" accept=".json,application/json" required></label>
      <label>File passphrase <input type="password" name="passphrase" minlength="10" maxlength="128" autocomplete="off" required></label>
      <button class="btn pri" type="submit">Open playthrough</button>
      <button class="btn" id="cancel-restore" type="button">Cancel transfer</button><p id="restore-status" role="status"></p></form></section>` : ''}
    ${creatorOpen ? `<section class="panel discovery">
    <form id="create-adventure"><h2>Custom adventure</h2><p class="muted">Choose the setting and the person at the center of the story.</p>
    <label>Genre <select name="genre" required>${(catalog?.genres || []).map(g => `<option>${esc(g)}</option>`).join('')}</select></label>
    <label>Setting <input name="setting" minlength="2" maxlength="60" placeholder="The drowned city of Vael" required></label>
    <label>Hero <input name="hero" maxlength="30" required></label>
    <label>Companion (optional) <input name="companion" maxlength="30"></label>
    <label>Goal (optional) <input name="goal" maxlength="120"></label>
    <button class="btn pri" type="submit" ${catalog ? '' : 'disabled'}>Create adventure</button>
    <p id="create-status" role="status"></p></form></section>` : ''}
    ${!catalog && catalogError && (browse || savedOnly || creatorOpen) ? `<section class="panel discovery">
      <p id="library-retry-status" role="status">${savedOnly ? 'Some saved adventures may be hidden until the library loads. Your saved progress hasn’t changed.' : 'The full adventure library couldn’t load. You can still open the stories shown here.'}</p>
      <button class="btn" id="library-retry" type="button">Retry adventure library</button></section>` : ''}
    ${browse || savedOnly ? `<div class="discover-tools">
      <label>Search <input id="filter" type="search" maxlength="120" placeholder="Title, genre, or story"></label>
      <label>Sort <select id="adventure-sort"><option value="">Featured</option><option value="az">Name A–Z</option><option value="saved">Saved first</option><option value="bookmarks">Bookmarks</option></select></label>
      <label>Genre <select id="genre-filter"><option value="">All genres</option>${[...new Set(allWorlds().flatMap(w => w.genres))].sort().map(g => `<option>${esc(g)}</option>`).join('')}</select></label>
      <button type="button" class="btn" id="clear-filters">Clear filters</button>
    </div><p id="library-results" class="library-results" role="status"></p>` : ''}
    <h2 class="section-title">${heading}</h2><div class="grid" id="world-list"></div>
    <div class="browse-footer"><button class="btn" id="browse" aria-expanded="${browse}">${browse ? 'Show original worlds' : 'Browse and create adventures'}</button></div></div>`;
  if ($('guest-preset-retry')) $('guest-preset-retry').onclick = openGuestPreset;
  if ($('library-retry')) $('library-retry').onclick = async event => {
    const retry = event.currentTarget, status = $('library-retry-status'), previous = status.textContent;
    const opening = ++catalogNav;
    retry.disabled = true;
    status.textContent = 'Loading the adventure library…';
    await loadCatalog();
    if (opening !== catalogNav || !retry.isConnected || current) return;
    if (!catalog) {
      status.textContent = previous;
      retry.disabled = false;
      retry.focus();
      return;
    }
    home();
    ($('filter') || $('create-adventure')?.querySelector('select') || $('open-library')).focus();
  };
  const filters = libraryFilters[savedOnly ? 'saved' : 'all'];
  const queryInput = $('filter'), genreSelect = $('genre-filter'), sortSelect = $('adventure-sort'), reset = $('clear-filters');
  if (queryInput) {
    queryInput.value=filters.query;
    genreSelect.value=filters.genre;
    sortSelect.value=filters.sort;
  }
  const list = () => {
    if (queryInput) Object.assign(filters,{query:queryInput.value,genre:genreSelect.value,sort:sortSelect.value});
    const query=searchWords(queryInput?.value);
    const genre=genreSelect?.value;
    const sort=sortSelect?.value;
    const additional = [...expandedCopies.filter(w => hasSave(w.id)), ...rootVariants.filter(w=>hasSave(w.id)), ...copies];
    const all = [...worlds, ...(catalog?.worlds ?? []), ...customDrafts, ...additional];
    const entries = savedOnly ? all.filter(w => hasSave(w.id)) : browse ? all : [...worlds, ...additional];
    const bookmarks = deck('bookmarks'), pins = deck('pins');
    const matches = entries.filter(w => {
      if (sort==='bookmarks' && !bookmarks.includes(w.id) || genre && !w.genres.includes(genre)) return false;
      const haystack=searchWords([w.title,w.genre,...w.genres,w.premise].join(' ')).join(' ');
      return query.every(word=>haystack.includes(word));
    });
    if (reset) {
      reset.disabled=!(filters.query || filters.genre || filters.sort);
      const count=matches.length+' '+(matches.length===1 ? 'adventure' : 'adventures');
      if ($('library-results').textContent!==count) $('library-results').textContent=count;
    }
    if (sort === 'az') matches.sort((a,b) => a.title.localeCompare(b.title));
    if (sort === 'saved') matches.sort((a,b) => Number(hasSave(b.id)) - Number(hasSave(a.id)));
    if (savedOnly) matches.sort((a,b) => Number(pins.includes(b.id)) - Number(pins.includes(a.id)));
    $('world-list').innerHTML = matches.length ? matches.map(card).join('') :
      '<p class="empty">' + (savedOnly && !entries.length ? (!catalog && catalogError ? 'No saved adventures are visible right now.' : 'You haven’t started a story on this device yet.') : sort==='bookmarks' && !bookmarks.length ? 'No bookmarks yet. Tap the star on an adventure to save it here.' : 'No adventures match those filters.') + '</p>';
    for (const button of document.querySelectorAll('.play')) button.onclick = () => play(button.dataset.id, button.dataset.resume === 'true');
    for (const button of document.querySelectorAll('.card-tool')) button.onclick = () => {
      const {deck: group, world: id} = button.dataset;
      if (!actionList(group, id)) return;
      list();
      const replacement = [...document.querySelectorAll('.card-tool')].find(b => b.dataset.world === id && b.dataset.deck === group);
      (replacement || $('adventure-sort') || $('open-library')).focus();
    };
  };
  const cardList = $('world-list');
  refreshVisibleShelf = () => {
    if (current || !cardList.isConnected) return;
    const focused = cardList.contains(document.activeElement) ? document.activeElement.dataset : null;
    readLocalShelf();
    list();
    if (!focused) return;
    const next = [...cardList.querySelectorAll('button')].find(button => focused.id
      ? button.dataset.id===focused.id
      : focused.world && button.dataset.world===focused.world && button.dataset.deck===focused.deck);
    (next || queryInput || $('library-heading'))?.focus();
  };
  list();
  if (queryInput) {
    queryInput.oninput = list;
    genreSelect.onchange = list;
    sortSelect.onchange = list;
    reset.onclick = () => {
      queryInput.value=''; genreSelect.value=''; sortSelect.value='';
      list();
      queryInput.focus();
    };
  }
  $('show-roots').onclick = () => {
    rootsOpen = !rootsOpen;
    home();
    ($('root-options')?.querySelector('button') ?? $('show-roots')).focus();
  };
  for (const button of document.querySelectorAll('[data-root]')) button.onclick = () => play(button.dataset.root);
  $('show-restore').onclick = () => {
    restoreOpen = !restoreOpen;
    if (restoreOpen) creatorOpen = false;
    home();
    if (restoreOpen) $('restore-campaign').querySelector('input').focus();
    else $('show-restore').focus();
  };
  if ($('cancel-restore')) $('cancel-restore').onclick = () => {
    restoreOpen = false;
    home();
    $('show-restore').focus();
  };
  const restoreForm = $('restore-campaign');
  if (restoreForm) {
    const button=restoreForm.querySelector('button[type="submit"]'), status=$('restore-status');
    let attempt;
    const changed = () => {
      if (!attempt) return;
      attempt = null;
      button.disabled = false;
      status.textContent = 'Selection changed. Choose Open playthrough to try again.';
    };
    restoreForm.oninput = changed;
    restoreForm.elements.backup.onchange = changed;
    restoreForm.onsubmit = async event => {
      event.preventDefault();
      if (attempt) return;
      const check = attempt = {};
      const active = () => restoreForm.isConnected && attempt === check;
      const file = restoreForm.elements.backup.files?.[0];
      const passphrase = restoreForm.elements.passphrase.value;
      button.disabled = true;
      status.textContent = 'Opening save file…';
      try {
        if (!file || file.size > backupLimit) throw Error('Choose an Infinite Realms backup JSON file.');
        const contents = await file.text();
        if (!active()) return;
        const data = await readBackup(contents,passphrase);
        if (!active()) return;
        restoreForm.elements.passphrase.value = '';
        await restoreCampaign(data, active);
      } catch (error) {
        if (active()) {
          status.textContent = error.message || 'The save could not be restored.';
          restoreForm.elements.passphrase.value = '';
        }
      } finally {
        if (attempt === check) {
          attempt = null;
          button.disabled = false;
        }
      }
    };
  }
  async function navigateLibrary(event, needsCatalog, update, focus) {
    const control = event.currentTarget, opening = ++catalogNav;
    if (needsCatalog) {
      control.setAttribute('aria-busy','true');
      await loadCatalog();
      control.removeAttribute('aria-busy');
    }
    if (opening !== catalogNav || !control.isConnected || current) return;
    update();
    home();
    focus()?.focus();
  }
  $('open-library').onclick = event => navigateLibrary(event, true,
    () => { savedOnly = false; browse = true; creatorOpen = false; }, () => $('filter'));
  $('saved-view').onclick = event => {
    const next = !savedOnly;
    return navigateLibrary(event, next, () => { savedOnly = next; }, () => $('saved-view'));
  };
  $('show-creator').onclick = event => {
    const next = !creatorOpen;
    return navigateLibrary(event, next, () => {
      creatorOpen = next;
      if (next) restoreOpen = false;
    }, () => next ? $('create-adventure')?.querySelector('select') : $('show-creator'));
  };
  $('browse').onclick = event => {
    const next = !browse;
    return navigateLibrary(event, next, () => { browse = next; savedOnly = false; creatorOpen = next; }, () => $('browse'));
  };
  const creatorForm=$('create-adventure');
  if (creatorForm) {
    for (const name of Object.keys(creatorFields)) {
      const field=creatorForm.elements[name], value=creatorDraft[name];
      if (typeof value==='string' && (name!=='genre' || catalog?.genres?.includes(value))) field.value=value;
    }
    const rememberCreator=()=>setCreatorDraft(creatorValues(creatorForm));
    creatorForm.oninput=rememberCreator;
    creatorForm.onchange=rememberCreator;
    creatorForm.onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const button = form.querySelector('button');
      if (button.disabled) return;
      button.disabled = true;
      const statusBox = $('create-status');
      statusBox.textContent = 'Creating your adventure…';
      const custom=creatorValues(form);
      setCreatorDraft(custom);
      const isCurrent=()=>form.isConnected && Object.keys(custom).every(name=>custom[name]===form.elements[name].value);
      try {
        const {status, result} = await api('/api/adventures', custom);
        if (status !== 200) throw Error(result.error);
        const keepAdventure = () => {
          if (!isCurrent()) return false;
          try {
            // Merge with the latest list, not the copy from when this tab opened.
            // A new card must never displace a playable older campaign.
            const drafts = [{...result, custom}, ...readCustomDrafts().filter(w => w.id !== result.id)];
            localStorage.setItem(customDraftKey, JSON.stringify(drafts));
            customDrafts = drafts;
            return true;
          } catch {
            throw Error('This browser couldn’t save the new adventure. Your other adventures were not changed.');
          }
        };
        const stored = navigator.locks ? await navigator.locks.request(customDraftKey, keepAdventure) : keepAdventure();
        if (!isCurrent()) {
          if (form.isConnected) statusBox.textContent='Your draft changed. Tap Create adventure again to use the new details.';
          return;
        }
        if (!stored) return;
        setCreatorDraft({});
        creatorOpen = false;
        await play(result.id);
      } catch (error) {
        statusBox.textContent = error.message || 'Could not create that adventure.';
      } finally { button.disabled = false; }
    };
  }
}

const withCampaignKey = (id, change) =>
  navigator.locks ? navigator.locks.request(keyName(id), change) : change();

// An old tab must not remove a replacement run or its notes.
async function clearDeletedLocalKey(game, unpin = false) {
  const id = game.w.id;
  return withCampaignKey(id, () => {
    const stored = localStorage.getItem(keyName(id));
    if (stored !== null && stored !== game.key) return false;
    localStorage.removeItem(notesKey(id));
    localStorage.removeItem(keyName(id));
    if (unpin) localStorage.setItem('irm-pins', JSON.stringify(deck('pins').filter(x=>x!==id)));
    return true;
  });
}

async function readKey(id, allowCreate) {
  const access = () => {
    let previous;
    try { previous = localStorage.getItem(keyName(id)); }
    catch { throw Error('This browser couldn’t read your playthrough. Nothing was changed. Allow site storage, then retry loading.'); }
    if (previous !== null && !/^[a-f0-9]{64}$/.test(previous)) throw Error('The device campaign key is damaged. Restore it from a browser backup before continuing.');
    if (previous) return {key:previous, existing:true};
    if (!allowCreate) throw Error('This device is missing the key for that playthrough. Nothing was restarted. If you have its transfer file, you can reopen it from Worlds.');
    const key = hex(32);
    try { localStorage.setItem(keyName(id), key); }
    catch { throw Error('This browser couldn’t store a new playthrough. No new game was started. Allow site storage or free up space, then retry loading.'); }
    return {key, existing:false};
  };
  return withCampaignKey(id, access);
}

async function play(id, resumeOnly = false) {
  const w = allWorlds().find(w => w.id === id);
  if (!w) return;
  guestPresetId = '';
  presetResumeOnly = false;
  let game = openWorlds.get(id);
  if (!game) {
    game = {w, draft: ''};
    openWorlds.set(id, game);
  }
  current = game;
  game.resumeOnly ||= resumeOnly || isLinkedSave(w);
  if (game.busy) return render();
  game.busy = true;
  game.loading = true;
  game.error = '';
  render();
  try {
    if (!game.key) {
      // A transfer points at a particular server save, never a new campaign.
      const identity = await readKey(id,!game.resumeOnly);
      game.key = identity.key;
      game.resumeOnly ||= identity.existing;
      try {
        const savedDraft = JSON.parse(sessionStorage.getItem(draftName(id)));
        if (savedDraft?.key === game.key && typeof savedDraft.text === 'string') {
          setDraft(game, savedDraft.text.slice(0, 2500));
        } else if (savedDraft) {
          sessionStorage.removeItem(draftName(id));
        }
      } catch { /* A blocked or damaged tab store should not prevent play. */ }
    }
    if (!game.rejected) {
      game.rejected = [];
      try {
        const saved = JSON.parse(sessionStorage.getItem(rejectedName(id)));
        if (saved?.key === game.key && Array.isArray(saved.messages)) {
          game.rejected = saved.messages.filter(message => typeof message === 'string' && message.trim());
        } else if (saved) {
          sessionStorage.removeItem(rejectedName(id));
        }
      } catch { /* A blocked or damaged tab store should not prevent play. */ }
    }
    if (!game.pending) {
      try {
        const stored = JSON.parse(sessionStorage.getItem(pendingName(id)));
        if (stored?.key === game.key && /^[a-f0-9]{32}$/.test(stored.requestId) &&
            typeof stored.message === 'string' && Number.isSafeInteger(stored.revision)) game.pending = stored;
      } catch {
        storageWarning('The pending request could not be recovered from this tab.');
      }
    }
    const resume = game.resumeOnly;
    // After sending an open, an interrupted response might hide a committed save.
    // A retry must read it rather than create another campaign.
    game.resumeOnly = true;
    const {status, result} = await api('/api/campaign', {world: w.serverId ?? id, key: game.key, custom: w.custom, resumeOnly:resume});
    if (status !== 200) {
      if (status === 410 && result.deleted) { game.deleted = true; game.missingCampaign = false; game.data = null; setDraft(game, ''); setRejected(game, []); remember(game,null); }
      if (status === 404 && resume) {
        if (result.missingCampaign === true) {
          markMissingCampaign(game, game.pending);
          return;
        }
        throw Error('Could not find that saved playthrough. Nothing was restarted. Check that you are on the right game link and retry.');
      }
      throw Error(result.error);
    }
    game.deleted = false;
    game.missingCampaign = false;
    game.data = result;
    if (game.pending) await submit(game, game.pending);
    if (current === game && game.data) {
      // Even a public guest link becomes resume-only in this tab after play.
      // Keep a matching shareable URL, but discard a stale link after switching runs.
      const url = new URL(location.href);
      if (url.searchParams.get('play') !== id) url.searchParams.delete('play');
      if (history.state?.localResumeId !== id || url.href !== location.href) {
        try { history.replaceState({localResumeId:id}, '', url); } catch {}
      }
    }
  } catch (error) {
    if (game.resumeOnly) game.data = null;
    game.error = error.message || 'Could not load the campaign.';
  } finally {
    game.busy = false;
    game.loading = false;
    if (current === game) {
      render();
      // Don't pull focus back from a control the player reached while loading.
      if (document.activeElement === document.body) $('story-heading')?.focus();
    }
  }
}

function archive(id) {
  const old = legacy?.[id];
  if (!old || typeof old !== 'object') return '';
  const turns = Array.isArray(old.turns) ? old.turns.slice(-40) : [];
  return `<details class="panel"><summary>Previous device save</summary>
    <p>Your previous character and story are archived on this device. The server campaign starts from this world's opening.</p>
    <button id="export-save" class="btn">Export previous save</button>
    <p>Previous turn ${esc(old.state?.turn ?? '?')}, ${esc(old.state?.progression?.realm ?? '')}</p>
    ${turns.map(t => `<div class="turn"><b>${t?.who === 'gm' ? 'GM' : 'You'}</b><br>${fmt(t?.text)}</div>`).join('')}</details>`;
}

function bindArchive(world) {
  if (!$('export-save')) return;
  $('export-save').onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(legacy[world], null, 2)], {type: 'application/json'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'infinite-realms-v091-' + world + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
}

// Keep the real textarea mounted through turn updates. Recreating it closes the
// mobile keyboard and can discard Safari's in-progress edit or selection.
const composerOwners = new WeakMap();
const compositionBound = new WeakSet();
function appendStoryTurns(feed,nextFeed) {
  const old=[...feed.children], fresh=[...nextFeed.children];
  // History is capped, so a new pair can evict the oldest pair.
  let keep=Math.min(old.length,fresh.length);
  while (keep && !old.slice(-keep).every((row,i)=>row.isEqualNode(fresh[i]))) keep--;
  for (let i=0;i<old.length-keep;i++) old[i].remove();
  feed.append(...fresh.slice(keep));
}

function preserveReadingPosition(feed, preferRowStart = false) {
  const oldScroll=feed.scrollTop, top=feed.getBoundingClientRect().top;
  const followLatest=feed.scrollHeight-feed.clientHeight-oldScroll<=24;
  const rows = followLatest ? [] : [...feed.children];
  // On a font change, prefer a passage that begins near the top, not a sliver of the previous reply.
  const nearbyStart = preferRowStart && rows.find(row => {
    const start = row.getBoundingClientRect().top;
    return start >= top && start <= top + 32;
  });
  const anchor = nearbyStart || rows.find(row=>row.getBoundingClientRect().bottom>top);
  const offset=anchor ? anchor.getBoundingClientRect().top-top : 0;
  return () => {
    if (followLatest) feed.scrollTop=feed.scrollHeight;
    else if (anchor?.parentElement===feed) {
      feed.scrollTop+=anchor.getBoundingClientRect().top-feed.getBoundingClientRect().top-offset;
    } else feed.scrollTop=oldScroll;
  };
}

// A story reply can arrive while the player edits notes or changes a reading setting.
function paintGameTools(tools, nextTools) {
  const key = ['notes', 'reading'].find(name =>
    tools.querySelector(`[data-panel="${name}"]`)?.contains(document.activeElement));
  if (!key) {
    tools.replaceWith(nextTools);
    return;
  }
  // Leave the active controls mounted; moving them can interrupt a Safari edit.
  const panel = tools.querySelector(`[data-panel="${key}"]`);
  const scroll = tools.scrollTop;
  const next = [...nextTools.children];
  const anchor = next.findIndex(child => child.dataset.panel === key);
  for (const child of [...tools.children]) if (child !== panel) child.remove();
  panel.before(...next.slice(0, anchor));
  panel.after(...next.slice(anchor + 1));
  tools.scrollTop = scroll;
}

function paintStory(game, markup) {
  const app = $('app');
  const composer = app.querySelector('.composer');
  if (!composer || composerOwners.get(composer) !== game) {
    app.innerHTML = markup;
    composerOwners.set(app.querySelector('.composer'), game);
    return () => { const feed=$('feed'); feed.scrollTop=feed.scrollHeight; };
  }
  const fresh = document.createElement('template');
  fresh.innerHTML = markup;
  const next = fresh.content.querySelector('.composer');
  const story = composer.parentElement;
  const feed=story.querySelector('#feed'), nextFeed=fresh.content.querySelector('#feed');
  const restoreReadingPosition=preserveReadingPosition(feed);
  for (const part of [...story.children]) if (part!==feed && part!==composer) part.remove();
  let afterFeed=false;
  for (const part of [...next.parentElement.children]) {
    if (part===next) break;
    if (part===nextFeed) { afterFeed=true; continue; }
    (afterFeed ? composer : feed).before(part);
  }
  // Keep the live log mounted and append only new rows so old text isn't announced again.
  appendStoryTurns(feed,nextFeed);
  // Refresh status and buttons, but leave Safari's actual input element alone.
  const field = composer.querySelector('textarea');
  const replacement = next.querySelector('textarea');
  field.disabled = replacement.disabled;
  composer.querySelector('.composer-status').replaceWith(next.querySelector('.composer-status'));
  composer.querySelector('.cbar').replaceWith(next.querySelector('.cbar'));
  composer.querySelector('.rejected-draft').replaceWith(next.querySelector('.rejected-draft'));
  paintGameTools(app.querySelector('.game-tools'),fresh.content.querySelector('.game-tools'));
  return restoreReadingPosition;
}
function composerField(game) {
  const field = $('msg');
  return field && composerOwners.get(field.closest('.composer')) === game ? field : null;
}
function setDraft(game, value) {
  game.draft = value;
  if (game.key) {
    try {
      if (value) sessionStorage.setItem(draftName(game.w.id), JSON.stringify({key: game.key, text: value}));
      else sessionStorage.removeItem(draftName(game.w.id));
    } catch { /* Leave the live input usable if this tab cannot save it. */ }
  }
  const field = composerField(game);
  if (field && field.value !== value) field.value = value;
}

function setRejected(game, messages) {
  game.rejected = messages;
  if (!game.key) return;
  try {
    if (messages.length) sessionStorage.setItem(rejectedName(game.w.id), JSON.stringify({key:game.key, messages}));
    else sessionStorage.removeItem(rejectedName(game.w.id));
  } catch {
    if (messages.length) storageWarning('This browser couldn’t keep unsent text after reload. Keep this tab open to recover it.');
  }
}

function render() {
  const game = current;
  if (!game) return;
  const {w, data, busy, error, pending} = game;
  const message = error ? `<div class="error" role="alert">${esc(error)}</div>` : '';
  if (!data) {
    document.querySelector('header.top').inert = false;
    $('app').innerHTML = `<div class="shell"><h1 id="story-heading" class="navigation-heading" tabindex="-1">${esc(w.title)}</h1>${message}${busy ? '<p role="status">Opening campaign…</p>' :
      (game.deleted ? '<button id="start-after-delete" class="btn">Start a fresh playthrough</button>' : '<button id="reload" class="btn">Retry loading</button>')}${archive(w.id)}</div>`;
    if (!busy && !game.deleted) {
      const unsent = [game.draft, ...(game.rejected ?? [])].filter(text => text?.trim());
      const awaiting = pending && pending.fromComposer !== false && pending.message.trim() ? pending.message : '';
      const copyField = (label, text) => `<textarea aria-label="${label}" readonly>
${esc(text)}</textarea>`;
      if (unsent.length || awaiting) $('story-heading').parentElement.insertAdjacentHTML('beforeend', `<div class="panel draft-recovery">
        ${unsent.length ? '<p>Your unsent text is kept in this tab. You can copy it while the save is unavailable.</p>' +
          unsent.map(text => copyField('Unsent text', text)).join('') : ''}
        ${awaiting ? '<p>This message may already be saved. Retry loading to check it. You can copy it here too.</p>' +
          copyField('Message awaiting confirmation', awaiting) : ''}
      </div>`);
    }
    if (game.missingCampaign && !busy) $('reload')?.insertAdjacentHTML('afterend',
      ' <button type="button" id="start-without-save" class="btn">Start a separate playthrough</button>');
    bindArchive(w.id);
    if ($('start-without-save')) $('start-without-save').onclick = async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try { await launchSeparately(game, 'restart'); }
      finally { button.disabled = false; }
    };
    if ($('reload')) $('reload').onclick = () => play(w.id);
    if ($('start-after-delete')) $('start-after-delete').onclick = async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        if (isLinkedSave(w)) return await launchSeparately(game,'restart');
        const cleared = await clearDeletedLocalKey(game);
        if (current !== game) return;
        if (!cleared) return await launchSeparately(game,'restart');
        delete game.unsavedNote;
        delete game.noteCache;
        delete game.noteSaveError;
        delete game.noteWrite;
        setDraft(game, ''); setRejected(game, []); game.key = null; game.resumeOnly = false; game.deleted = false;
        await play(w.id);
      } catch { storageWarning('Could not clear the old playthrough on this device.'); }
      finally { button.disabled = false; }
    };
    return;
  }
  const {state: s, turns, director} = data;
  const a = s.stats;
  const replay = s.ending && !s.cultivation && !data.launch;
  const evidence = discoveredEvidence(s);
  const side = recordedSideQuest(s,director);
  const share = publicWorldLink(w.serverId ?? w.id);
  const restoreFeedScroll=paintStory(game, `<div class="game"><section class="story"><div class="head">
    <button id="back" class="btn" aria-label="Back to worlds">←</button>
    <div class="story-title"><h1 id="story-heading" class="navigation-heading" tabindex="-1"><b>${esc(w.title)}</b></h1><div class="sub">${esc(w.genre)} · ${esc(s.location)} · Turn ${s.turn}</div></div>
    <button type="button" class="btn menu-toggle" id="game-menu" aria-expanded="${game.menuOpen ? 'true' : 'false'}" aria-controls="game-tools">Game menu</button></div>
    <div id="feed" class="feed" role="log" aria-label="Story transcript" tabindex="0">${turns.map(t => `<div class="turn ${t.who === 'gm' ? 'gm' : 'you'}"><div class="who">${t.who === 'gm' ? 'Game Master' : 'You'}</div>${fmt(t.text)}</div>`).join('')}</div>
    ${data.launch && ['fire','dual','wood','restart'].includes(data.launch) ? `<div class="sug"><button type="button" class="btn pri" id="start-separate" ${busy || pending ? 'disabled' : ''}>${data.launch === 'wood' ? 'Start a separate Wood-root run' : data.launch === 'dual' ? 'Start a separate Fire and Water run' : data.launch === 'fire' ? 'Start a separate fire-root run' : 'Start a separate run'}</button></div>` : ''}
    ${replay ? `<div class="sug"><button type="button" class="btn" id="replay-separate" ${busy || pending ? 'disabled' : ''}>Replay as a separate game</button><span class="muted">Your finished story stays saved.</span></div>` : ''}
    <div class="sug">${director.options.map(x => `<button class="pick" ${busy || pending ? 'disabled' : ''} data-v="${esc(x)}" aria-label="${esc(x)}">${esc(choiceLabel(x))}</button>`).join('')}</div>
    <div class="composer"><div class="composer-status">${message}${pending ? '<p class="muted pending-preview">Waiting for confirmation: '+esc(pending.message.slice(0,120))+(pending.message.length>120?'…':'')+'</p>' : ''}<p class="choice-notice muted" id="choice-notice" role="status"></p></div><textarea id="msg" aria-label="Your message" ${game.loading ? 'disabled' : ''} maxlength="2500" placeholder="What do you do or say?" autocomplete="off">${esc(game.draft)}</textarea>
    <div class="cbar"><button class="btn quick" data-v="Show me my stats" ${busy || pending ? 'disabled' : ''}>Stats</button>
    <button class="btn quick" data-v="What should I do next?" ${busy || pending ? 'disabled' : ''}>Advice</button>
    <button type="button" id="clear-msg" class="btn clear-msg" aria-label="Clear message">Clear</button>
    <button id="send" class="btn pri send" ${busy ? 'disabled' : ''}>${busy ? 'Working…' : pending ? 'Retry send' : 'Send'}</button></div>
    <div class="rejected-draft">${game.rejected?.length ? '<button type="button" id="restore-draft" class="btn">Restore unsent text ('+game.rejected.length+')</button>' : ''}</div></div>
    <div class="composer-hint">Enter to send · Shift + Enter for a new line</div>
    </section><aside id="game-tools" class="side game-tools${game.menuOpen ? ' menu-open' : ''}"><div class="tools-heading"><h2 id="game-menu-title">Game menu</h2><button class="btn close-menu" type="button" id="close-menu">Close</button></div>
    <details class="panel" data-panel="character"${game.panels?.character ? ' open' : ''}><summary>Character</summary>
    ${Object.entries({Realm: s.progression.realm, HP: a.hp + '/' + a.hpMax, Energy: a.energy + '/' + a.energyMax,
      Qi: a.qi + '/' + a.qiMax, XP: a.xp, ...(s.spiritRoot ? {Root: s.spiritRoot.confirmed ? s.spiritRoot.elements.join(' and ') + ' · ' + s.spiritRoot.grade + ' Grade · ' + s.spiritRoot.kind : 'Not confirmed'} : {})}).map(([label, value]) => `<div class="kv"><span>${label}</span><b>${esc(value)}</b></div>`).join('')}
    </details>${s.cultivation ? `<details class="panel" data-panel="cultivation"${game.panels?.cultivation ? ' open' : ''}><summary>Realm and techniques</summary>
      <p>${esc(s.progression.realm)} · Level ${esc(s.cultivation.level)} · Power ${esc(s.cultivation.power)}${s.cultivation.shield ? ' · Shield ready' : ''}</p>
      <p class="muted">${s.cultivation.next ? 'Next: '+esc(s.cultivation.next.realm)+'. '+esc(s.cultivation.next.hint || '') : 'Highest playable stage reached. Techniques and story choices are still available.'}</p>
      ${s.cultivation.next ? `<p class="muted" id="stage-requirements">Next stage requirements: XP ${esc(a.xp)}/${esc(s.cultivation.next.xpNeeded)} · Qi ${esc(a.qi)}/${esc(s.cultivation.next.qiNeeded)}</p>` : ''}
      ${s.cultivation.next ? `<p class="muted">This root gains ${esc(s.cultivation.training.gain)} Qi per cultivation turn for ${esc(s.cultivation.training.cost)} energy. Root grade is not your realm rank.</p>` : ''}
      ${s.cultivation.next?.action && !(s.cultivation.next.ready && director.options.some(x=>x.startsWith('Take the Prism Trial ') || x==='Steady the practice seal')) ? `<button class="btn technique-action" data-command="${esc(s.cultivation.next.action)}" ${busy || pending ? 'disabled' : ''}>${esc(choiceLabel(s.cultivation.next.action))}</button>` : ''}
      ${s.cultivation.effigy?.here ? `<button class="btn technique-action" data-command="Spar with the training effigy" ${busy || pending || !s.cultivation.effigy.ready ? 'disabled' : ''}>Spar with the training effigy</button> <span class="muted">${esc(s.cultivation.effigy.energy)} energy</span>` : ''}
      ${s.cultivation.effigy?.here && s.cultivation.next ? `<p class="muted" id="footwork-info">1 XP · ${esc(s.cultivation.effigy.footworkEnergy)} energy · no Qi or injury risk.${s.cultivation.effigy.footworkBlockedBy ? ' '+esc(s.cultivation.effigy.footworkBlockedBy) : ''}</p>
        <button class="btn technique-action" data-command="Practice footwork" aria-describedby="footwork-info" ${busy || pending || s.cultivation.effigy.footworkBlockedBy ? 'disabled' : ''}>Practice footwork</button>` : ''}
      ${s.cultivation.training.canBatch ? `<p class="muted">Train in one session at the usual cost. Stop at your next stage, a trial or low energy.</p><button class="btn technique-action" data-command="Train to the next stage" ${busy || pending ? 'disabled' : ''}>Train to the next stage</button>` : ''}
      ${s.cultivation.techniques.map((t,i)=>`<div class="technique"><b>${esc(t.name)}</b><p>${esc(t.description)} <span class="muted">${esc(t.mastery)}</span></p>
        ${t.masteryHint ? `<p class="muted">${esc(t.masteryHint)}</p>` : ''}
        ${t.unlocked ? `<button class="btn technique-action" data-tech="${esc(t.name)}" ${t.blockedBy ? 'aria-describedby="technique-block-'+i+'"' : ''} ${busy || pending || t.blockedBy ? 'disabled' : ''}>Use ${esc(t.name)}</button> <span class="muted">${esc(t.qi)} Qi · ${esc(t.energy)} energy</span>${t.blockedBy ? '<p class="muted" id="technique-block-'+i+'">'+fmt(t.blockedBy)+'</p>' : ''}` : '<span class="muted">Unlocks at '+esc(t.opensAt)+'</span>'}</div>`).join('')}
    </details>` : ''}
    <details class="panel" data-panel="story"${game.panels?.story ? ' open' : ''}><summary>Story & objective</summary>
      <p class="muted">${esc(w.premise)}</p>${director.countdown ? `<p class="muted">${esc(director.countdown)}</p>` : ''}<p>${esc(s.quests.find(q => q.status === 'active')?.description || (s.ending ? 'Ending: ' + s.ending.title : 'Available chapter complete.'))}</p>
    </details>${director.sideQuest ? `<details class="panel" data-panel="signal"${game.panels?.signal ? ' open' : ''}><summary>${esc(director.sideQuest.title)}</summary>
      <p>${esc(director.sideQuest.summary)}</p>
      ${director.sideQuest.findings.length ? '<ul class="journal">'+director.sideQuest.findings.map(line=>'<li>'+esc(line)+'</li>').join('')+'</ul>' : ''}
      ${director.sideQuest.options.map(command=>`<button type="button" class="btn technique-action" data-command="${esc(command)}" ${busy || pending ? 'disabled' : ''}>${esc(command)}</button>`).join(' ')}
    </details>` : ''}<details class="panel" data-panel="journal"${game.panels?.journal ? ' open' : ''}><summary>Journal</summary>
      <p class="muted">Evidence discovered in this campaign.</p>${evidence.length ? '<ol class="journal">' + evidence.map(c => '<li>' + esc(c) + '</li>').join('') + '</ol>' : '<p>No evidence yet.</p>'}
      ${side ? `<h3>${esc(side.title)}</h3><p>${esc(side.summary)}</p>
        ${side.findings.length ? '<ul class="journal">'+side.findings.map(line=>'<li>'+esc(line)+'</li>').join('')+'</ul>' : '<p>No side story clues yet.</p>'}` : ''}
      <p class="muted">Download your clues and recent story as text. Not a playable save.</p><button type="button" class="btn" id="story-export">Download story journal</button>
    </details><details class="panel" data-panel="memory"${game.panels?.memory ? ' open' : ''}><summary>Character memory</summary>
      <p class="muted">Characters remember the details you tell them. Other characters don’t automatically know.</p><p class="muted">To remove one remembered detail, try “Tell Lin to forget my name.” It won’t erase earlier messages.</p>
      ${Object.entries(s.characterMemory?.facts ?? {}).map(([name,facts]) => '<h3>'+esc(name.replace(/^actor:/,''))+'</h3><ul class="journal">'+
        Object.entries(facts).map(([key,value])=>'<li>'+esc(key)+': '+esc(value)+'</li>').join('')+'</ul>').join('') ||
      '<p>Try “Tell Lin my name is Arin” or “Ask Lin what my name is”.</p>'}
    </details><details class="panel" data-panel="timeline"${game.panels?.timeline ? ' open' : ''}><summary>Story timeline</summary>
      <p class="muted">Recent events that changed your story.</p>${s.memory.length ? '<ol class="journal">' + [...s.memory].reverse().slice(0,12).map(m => '<li><b>Turn ' + esc(m.turn) + '</b> · ' + fmt(m.text) + '</li>').join('') + '</ol>' : '<p>Your story has just started.</p>'}
    </details>${share ? `<details class="panel" data-panel="share"${game.panels?.share ? ' open' : ''}><summary>Share this adventure</summary>
      <p class="muted">Anyone can open this adventure. Your notes and save are not shared.</p>
      <label for="guest-link">Guest link</label><input id="guest-link" type="url" readonly value="${esc(share)}"><button type="button" id="copy-guest-link" class="btn">Copy link</button><span id="copy-status" role="status"></span></details>` : ''}
    <details class="panel" data-panel="notes"${game.panels?.notes ? ' open' : ''}><summary>Private notes</summary>
      <label class="muted" for="my-notes">Saved on this device. Never sent to the game.</label>
      <textarea id="my-notes" maxlength="8000" aria-describedby="notes-status"></textarea>
      <button type="button" id="notes-download" class="btn" disabled>Download private notes</button>
      <p class="muted" id="notes-status" role="status"></p>
    </details><details class="panel" data-panel="reading"${game.panels?.reading ? ' open' : ''}><summary>Reading settings</summary>
      <label for="reading-size">Story text size</label><select id="reading-size"><option value="regular">Regular</option><option value="large">Large</option></select>
      <label for="choice-mode">When I tap a choice</label><select id="choice-mode"><option value="tap">Do it now</option><option value="draft">Fill the message for me</option></select>
      <label for="reading-font">Story font</label><select id="reading-font"><option value="serif">Serif</option><option value="sans">Sans serif</option></select>
    </details>
    <details class="panel" data-panel="backup"${game.panels?.backup ? ' open' : ''}><summary>Transfer this save</summary>
      <form id="make-backup"><p class="muted">Use this file to open the same online playthrough on another device. It does not make a copy or include private notes. Keep the file and passphrase private.</p>
      <label for="backup-passphrase">New transfer passphrase</label><input id="backup-passphrase" type="password" name="passphrase" minlength="10" maxlength="128" autocomplete="new-password" required>
      <button type="submit" class="btn">Download encrypted transfer file</button><p role="status" id="backup-status"></p></form>
    </details>
    <details class="panel" data-panel="delete"${game.panels?.delete ? ' open' : ''}><summary>Delete this playthrough</summary>
      <form id="delete-playthrough"><p class="muted">Permanently delete this playthrough and its in-game memories on every device. Any transfer files and linked cards for it will stop working. Separate playthroughs stay. To confirm, type DELETE.</p>
      <label for="confirm-delete">Type DELETE to confirm</label><input id="confirm-delete" name="confirmation" type="text" autocomplete="off" required>
      <button type="submit" class="btn" ${busy || pending ? 'disabled' : ''}>Delete playthrough</button><p id="delete-status" role="status"></p></form>
    </details>
    ${/^[tnvas]$/.test(w.id) && !s.storyModel ? '<div class="panel"><p class="muted">This is your original campaign. Its progress will be kept.</p><button id="expanded" class="btn">Play expanded story separately</button></div>' : ''}
    ${archive(w.id)}</aside></div>`);
  bindArchive(w.id);
  $('back').onclick = goToWorlds;
  if ($('start-separate')) $('start-separate').onclick = () => launchSeparately(game, data.launch);
  if ($('replay-separate')) $('replay-separate').onclick = () => launchSeparately(game, 'restart');
  const tools = $('game-tools');
  const openGameMenu = (open, restoreFocus = true) => {
    game.menuOpen = Boolean(open && narrowGame.matches);
    tools.classList.toggle('menu-open', game.menuOpen);
    $('game-menu').setAttribute('aria-expanded', String(game.menuOpen));
    document.querySelector('header.top').inert = game.menuOpen;
    tools.previousElementSibling.inert = game.menuOpen;
    if (game.menuOpen) {
      tools.setAttribute('role','dialog');
      tools.setAttribute('aria-modal','true');
      tools.setAttribute('aria-labelledby','game-menu-title');
      if (!tools.contains(document.activeElement)) $('close-menu').focus();
    } else {
      for (const name of ['role','aria-modal','aria-labelledby']) tools.removeAttribute(name);
      if (restoreFocus && narrowGame.matches) $('game-menu').focus();
    }
  };
  game.closeNarrowMenu = () => openGameMenu(false,false);
  openGameMenu(game.menuOpen,false);
  $('game-menu').onclick = () => openGameMenu(!game.menuOpen);
  $('close-menu').onclick = () => openGameMenu(false);
  tools.onkeydown = event => {
    if (!game.menuOpen) return;
    if (event.key === 'Escape') { event.preventDefault(); openGameMenu(false); return; }
    if (event.key !== 'Tab') return;
    const tabStops = [...tools.querySelectorAll('summary, input, textarea, select, button, a[href]')].filter(el =>
      !el.disabled && el.getClientRects().length &&
      (el.matches('summary') || !el.closest('details:not([open])')));
    const first = tabStops[0], last = tabStops.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };
  for (const panel of document.querySelectorAll('[data-panel]')) panel.ontoggle = () => {
    game.panels ||= {}; game.panels[panel.dataset.panel] = panel.open;
  };
  const notes = $('my-notes');
  const updateNotes = () => {
    const field=$('my-notes');
    if (current!==game || !field) return;
    $('notes-download').disabled = !field.value;
    $('notes-status').textContent = game.noteSaveError ?? '';
  };
  // Don't read the replacement campaign's note into a tab still showing the old campaign.
  if (document.activeElement !== notes) {
    if (game.key && readDevice(keyName(w.id))===game.key)
      game.noteCache = readDevice(notesKey(w.id),game.noteCache ?? '');
    // Assign as a value, not HTML: textarea parsing strips the first newline.
    notes.value = game.unsavedNote ?? game.noteCache ?? '';
  }
  updateNotes();
  $('notes-download').onclick = () => {
    if (notes.value) downloadText(notes.value, 'infinite-realms-private-notes.txt');
  };
  notes.oninput = async () => {
    const value=notes.value, key=game.key, attempt={};
    game.noteWrite=attempt;
    game.unsavedNote=value;
    updateNotes();
    try {
      const written=await withCampaignKey(w.id,()=>{
        if (!key || localStorage.getItem(keyName(w.id))!==key) return false;
        localStorage.setItem(notesKey(w.id),value);
        return true;
      });
      if (game.noteWrite!==attempt) return;
      if (written) {
        game.noteCache=value;
        delete game.unsavedNote;
        delete game.noteSaveError;
      } else {
        game.noteSaveError='This tab no longer has the current playthrough. Download or copy this note before closing the tab.';
      }
    } catch {
      if (game.noteWrite!==attempt) return;
      game.noteSaveError='This note could not be saved. Download or copy it before closing or reloading this tab.';
    }
    updateNotes();
  };
  $('story-export').onclick = () => downloadStory(game);
  $('delete-playthrough').onsubmit = async event => {
    event.preventDefault();
    const form=event.currentTarget,button=form.querySelector('button'),status=$('delete-status');
    const confirmation=form.elements.confirmation.value.trim();
    if (confirmation !== 'DELETE') { status.textContent='Type DELETE exactly. Nothing was deleted.'; return; }
    if (game.busy || game.pending) { status.textContent='Wait for the current turn to finish.'; return; }
    game.busy=true; button.disabled=true; status.textContent='Deleting this playthrough…';
    let refreshedMessage='';
    try {
      const {status:code,result}=await api('/api/campaign',{world:w.serverId??w.id,key:game.key,custom:w.custom,revision:game.data.revision,confirmation},'DELETE');
      if (code===409) {
        // Review the current save before allowing a fresh, explicit confirmation.
        form.elements.confirmation.value='';
        status.textContent='Nothing was deleted. Loading the latest scene…';
        const latest=await api('/api/campaign',{world:w.serverId??w.id,key:game.key,custom:w.custom,resumeOnly:true});
        if (latest.status!==200) throw Error(latest.result.error || 'Nothing was deleted. Reopen the playthrough to check the latest scene.');
        game.data=latest.result;
        refreshedMessage='Nothing was deleted. This scene changed on another device or tab. Review it, then type DELETE again only if you still want to erase the playthrough.';
        return;
      }
      if (code!==200 || !result.deleted) throw Error(result.error || 'Deletion could not be confirmed.');
      setDraft(game, '');
      setRejected(game, []);
      openWorlds.delete(w.id);
      let localFailure=false;
      try {
        const cleared=await clearDeletedLocalKey(game,true);
        if (cleared && /^run-[a-f0-9]{32}$/.test(w.id)) await withRunCards(latest=>{
          if (latest.some(copy=>copy.id===w.id)) writeRunCards(latest.filter(copy=>copy.id!==w.id));
        });
        sessionStorage.removeItem(pendingName(w.id));
      } catch { localFailure=true; }
      if (current===game) {
        goToWorlds();
        storageWarning(localFailure ? 'Server playthrough deleted. This browser could not clear all local notes or links.' : 'Playthrough deleted. Pick the world again to start at the beginning.');
      }
    } catch (error) { status.textContent=error.message || 'Deletion could not be confirmed.'; }
    finally {
      game.busy=false;
      button.disabled=false;
      if (refreshedMessage && current===game) {
        render();
        $('delete-status').textContent=refreshedMessage;
      }
    }
  };
  $('make-backup').onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget, button = form.querySelector('button'), status = $('backup-status');
    button.disabled = true;
    status.textContent = 'Encrypting on this device…';
    try {
      const data = await createBackup({world:w.serverId ?? w.id,key:game.key,custom:w.custom},form.elements.passphrase.value);
      form.elements.passphrase.value = '';
      downloadBackup(data);
      status.textContent = 'Transfer file downloaded.';
    } catch (error) { status.textContent = error.message || 'The backup could not be saved.'; }
    finally { button.disabled = false; }
  };
  if ($('copy-guest-link')) {
    const link=$('guest-link'), status=$('copy-status'), button=$('copy-guest-link');
    let request=0;
    button.onclick = async () => {
      const copying=++request;
      const stillHere=()=>copying===request && current===game && status.isConnected &&
        link.closest('details').open && (!narrowGame.matches || game.menuOpen);
      status.textContent='';
      try {
        await navigator.clipboard.writeText(share);
        if (stillHere()) status.textContent=' Link copied.';
      } catch {
        if (!stillHere()) return;
        link.focus();
        link.select();
        status.textContent=' Select and copy the address above.';
      }
    };
  }
  const reading = {size: readDevice('irm-reading-size','regular'), font: readDevice('irm-reading-font','serif')};
  for (const key of ['size', 'font']) {
    const setting = $('reading-' + key);
    setting.value = reading[key];
    const apply = () => { $('feed').dataset[key] = setting.value; };
    apply();
    setting.onchange = () => {
      const restore = preserveReadingPosition($('feed'), true);
      apply();
      restore();
      try { localStorage.setItem('irm-reading-' + key, setting.value); } catch {}
    };
  }
  if ($('expanded')) $('expanded').onclick = () => play(w.id + '-full');
  restoreFeedScroll();
  const field = $('msg');
  const notice = $('choice-notice');
  field.oninput = event => { notice.textContent=''; setDraft(game,event.target.value); };
  if (!compositionBound.has(field)) {
    field.addEventListener('compositionstart', () => { game.composing = true; });
    field.addEventListener('compositionend', () => { game.composing = false; setDraft(game, field.value); });
    field.addEventListener('blur', () => { game.composing = false; });
    compositionBound.add(field);
  }
  $('send').onclick = () => send(game);
  $('clear-msg').onclick = () => { notice.textContent=''; setDraft(game,''); field.focus(); };
  if ($('restore-draft')) $('restore-draft').onclick = () => {
    if (field.value.trim()) {
      game.error = 'Clear or send your current draft before restoring unsent text.';
    } else {
      setDraft(game, game.rejected[0]);
      setRejected(game, game.rejected.slice(1));
      game.error = '';
    }
    render();
    field.focus();
  };
  field.onkeydown = event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && !game.composing && event.keyCode !== 229) {
      event.preventDefault();
      send(game);
    }
  };
  $('choice-mode').value = readDevice('irm-choice-mode', 'tap') === 'draft' ? 'draft' : 'tap';
  $('choice-mode').onchange = () => {
    try { localStorage.setItem('irm-choice-mode', $('choice-mode').value); }
    catch { storageWarning('Your choice preference could not be saved on this device.'); }
  };
  for (const button of document.querySelectorAll('.pick')) button.onclick = () => {
    if ($('choice-mode').value === 'tap') return send(game, button.dataset.v);
    const choice=button.dataset.v;
    if (field.value.trim()) {
      if (field.value.trim()!==choice) notice.textContent='Your draft is still here. Send or clear it before adding a choice.';
    } else {
      notice.textContent='';
      setDraft(game,choice);
    }
    field.focus();
  };
  for (const button of document.querySelectorAll('.technique-action')) button.onclick = () => {
    if (game.menuOpen) openGameMenu(false);
    send(game, button.dataset.command || 'Use ' + button.dataset.tech);
  };
  for (const button of document.querySelectorAll('.quick')) button.onclick = () => send(game, button.dataset.v);
}

function remember(game, request) {
  game.pending = request;
  try {
    if (request) sessionStorage.setItem(pendingName(game.w.id), JSON.stringify(request));
    else sessionStorage.removeItem(pendingName(game.w.id));
  } catch {
    storageWarning('This browser could not save retry information. Keep this tab open until the request finishes.');
  }
}

function recoverUnsentMessage(game, request) {
  if (!request || request.fromComposer === false) return;
  const currentDraft = composerField(game)?.value ?? game.draft;
  if (!currentDraft && !game.composing) setDraft(game, request.message);
  else if (currentDraft !== request.message) setRejected(game, [...(game.rejected ?? []), request.message]);
}

function markMissingCampaign(game, request) {
  recoverUnsentMessage(game, request);
  remember(game, null);
  game.data = null;
  game.resumeOnly = true;
  game.missingCampaign = true;
  game.error = 'Could not find that saved playthrough. Nothing was restarted. Retry loading, or try the original game link if you switched previews.';
}

async function submit(game, request) {
  try {
    const {status, result} = await api('/api/story', {...request, custom: game.w.custom});
    if (status === 200) {
      game.data = result;
      remember(game, null);
      return;
    }
    if (status === 410 && result.deleted) {
      game.deleted = true;
      game.missingCampaign = false;
      game.data = null;
      game.error = result.error;
      setDraft(game, '');
      setRejected(game, []);
      remember(game,null);
      return;
    }
    if (status === 404 && result.missingCampaign === true) {
      markMissingCampaign(game, request);
      return;
    }
    if (status === 409 || status === 400 || status === 413) {
      if (result.state) game.data = result;
      recoverUnsentMessage(game, request);
      remember(game, null);
    }
    game.error = result.error;
  } catch {
    game.error = 'Connection interrupted. Retry send to check whether your action was saved.';
  }
}

async function send(game, quickMessage) {
  if (game.busy) return;
  if (!game.pending) {
    const fromComposer = quickMessage === undefined;
    if (fromComposer && game.composing) return;
    const message = (fromComposer ? (composerField(game)?.value ?? game.draft) : quickMessage).trim();
    if (!message) return;
    remember(game, {world: game.w.serverId ?? game.w.id, key: game.key, message, fromComposer,
      revision: game.data.revision, requestId: hex(16)});
    // Only consume the draft the player actually sent, including its whitespace.
    if (fromComposer) setDraft(game, '');
  }
  game.busy = true;
  game.error = '';
  render();
  await submit(game, game.pending);
  game.busy = false;
  if (current === game) render();
}

function goToWorlds() {
  const previousId=current?.w.id;
  guestPresetId = '';
  presetResumeOnly = false;
  const url = new URL(location.href);
  if (url.searchParams.has('play') || history.state?.localResumeId || history.state?.customResumeId) {
    url.searchParams.delete('play');
    try { history.replaceState(null, '', url); } catch {}
  }
  home();
  const previousCard = previousId && [...$('app').querySelectorAll('button.play, button[data-root]')]
    .find(button => (button.dataset.id ?? button.dataset.root) === previousId);
  (previousCard || $('library-heading'))?.focus();
}
narrowGame.addEventListener('change', () => { if (!narrowGame.matches && $('game-tools')) current?.closeNarrowMenu?.(); });
$('worlds').onclick = goToWorlds;
const guestId = publicWorldId(new URLSearchParams(location.search).get('play') ?? '');
const localResume = history.state?.localResumeId ?? history.state?.customResumeId;
const localPreset = publicWorldId(localResume ?? '');
presetResumeOnly = localPreset.startsWith('p');
guestPresetId = presetResumeOnly ? localPreset : !localResume && guestId.startsWith('p') ? guestId : '';
home();
if (allWorlds().some(w=>w.id===localResume)) {
  play(localResume, true);
} else if (guestPresetId) {
  openGuestPreset();
} else if (localResume) {
  storageWarning('This device could not find the card for your saved run. Nothing was restarted. If you have its transfer file, open it from Worlds.');
} else if (guestId) {
  play(guestId);
}
api('/api/health').then(({result}) => {
  $('st').textContent = result.storageConfigured ? '● Ready' : '● Campaign storage unavailable';
}).catch(() => { $('st').textContent = '● Offline'; });
