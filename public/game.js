import {customShareFragment,readCustomShare,CUSTOM_SUPPLIES,supplyDescription} from './custom-setup.js';
import {inventoryEntries,inventoryLine} from './inventory.js';
import {worlds,rootPathCatalog,rootVariantById,rootVariantByType} from './worlds.js';
import {backupLimit, createBackup, readBackup} from './save-transfer.js';

const narrowGame = matchMedia('(max-width: 850px)');
const $ = id => document.getElementById(id);
const storyMessageLimit = 2500;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const fmt = text => esc(text).replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
const hex = length => Array.from(crypto.getRandomValues(new Uint8Array(length)), b => b.toString(16).padStart(2, '0')).join('');
const keyName = id => 'irm-v1-key-' + id;
const openingName = id => 'irm-v1-opening-' + id;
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
let sharedSetup = null, sharedError = '';
function clearSharedSetup() {
  sharedSetup=null;sharedError='';
  if(location.hash.startsWith('#adventure=')){
    const url=new URL(location.href);url.hash='';
    try {history.replaceState(history.state,'',url)} catch {}
  }
}
function sharedSetupPanel() {
  if(sharedError)return `<section class="panel discovery"><h2>Shared adventure</h2><p role="alert">${esc(sharedError)}</p><button class="btn" id="dismiss-shared">Dismiss link</button></section>`;
  if(!sharedSetup)return '';
  const labels={genre:'Genre',setting:'Setting',hero:'Hero',companion:'Companion',goal:'Personal aim',opening:'Opening scene',supplies:'Starting resources',keepsake:'Starting keepsake',keepsakeNote:'Keepsake details'};
  return `<section class="panel discovery" aria-labelledby="shared-title" id="shared-setup"><h2 id="shared-title">${esc(sharedSetup.title||sharedSetup.setting)}</h2>
    <p>A shared adventure setup. Review it before starting. Your existing games and unfinished creator draft stay unchanged.</p>
    <dl>${Object.entries(labels).filter(([k])=>sharedSetup[k]).map(([k,label])=>'<dt>'+label+'</dt><dd>'+esc(k==='supplies'?supplyDescription(sharedSetup[k]):sharedSetup[k])+'</dd>').join('')}</dl>
    <button class="btn pri" id="start-shared" type="button">Start a separate adventure</button> <button class="btn" id="dismiss-shared" type="button">Dismiss link</button><p role="status" id="shared-status"></p></section>`;
}
async function startShared(button) {
  const setup=sharedSetup,status=$('shared-status');
  if(!setup||!status||button.disabled)return;
  button.disabled=true;
  status.textContent='Preparing a separate adventure…';
  const active=()=>button.isConnected&&!current&&sharedSetup===setup;
  try {
    const {status:code,result}=await api('/api/adventures',setup);
    if(!active())return;
    if(code!==200)throw Error(result.error||'This adventure could not be opened.');
    const id='run-'+hex(16);
    const added=await withRunCards(latest=>{
      if(!active())return false;
      if(latest.length>=32)throw Error('This browser already has 32 separate runs. Your existing playthroughs were not changed.');
      writeRunCards([{...result,custom:setup,id,serverId:result.id,linkedSave:false},...latest]);
      return true;
    });
    if(added&&active()){clearSharedSetup();await play(id);}
  } catch(error){if(active())status.textContent=error.message||'Could not open this shared adventure.';}
  finally{button.disabled=false;}
}

let presetResumeOnly = false;
let browse = false;
let savedOnly = false;
let creatorOpen = false;
const creatorDraftKey = 'irm-v1-creator-draft';
const creatorFields = {genre:40,title:60,setting:60,hero:30,companion:30,goal:120,opening:400,supplies:20,keepsake:40,keepsakeNote:240};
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
// Only one library task panel can be open. Creator drafts live separately.
function setLibraryPanel(panel = '') {
  rootsOpen = panel === 'roots';
  restoreOpen = panel === 'restore';
  creatorOpen = panel === 'creator';
}
const rootVariants = rootPathCatalog.map(({id,title,icon,premise})=>({...worlds[0],id,title,icon,premise}));
const rootPicker = [...rootPathCatalog.map(path=>({id:path.id,label:path.elements.join(' and ')+' · '+path.grade+' Grade',detail:path.detail})),
  {id:'h',label:'Mystery root',detail:'Discover your root and its potential through the examination. Its identity stays hidden until you find evidence.'},
];
const rootButtonText = (root,saved) => (openingNeedsCheck(root.id) ? 'Check opening: ' : saved ? 'Continue: ' : 'Start: ')+root.label;
const notesKey = id => 'irm-v1-notes-' + id;
const noteOwnerName = id => 'irm-v1-note-owner-' + id;
const noteDraftName = id => 'irm-v1-note-draft-' + id;
const savedNoteRecoveryName=id=>'irm-v1-saved-note-recovery-'+id;
const recoveredName=id=>'irm-v1-recovered-text-'+id;
const recoveredLabels={draft:'Older unsent draft',rejected:'Older rejected message',pending:'Earlier message awaiting confirmation',note:'Older private note draft',savedNote:'Older saved private note'};
function loadRecovered(game) {
  if(game.recovered)return;
  game.recovered=[];
  try {
    const saved=JSON.parse(sessionStorage.getItem(recoveredName(game.w.id)));
    if(Array.isArray(saved))game.recovered=saved.filter(r=>Object.hasOwn(recoveredLabels,r?.kind)&&typeof r.text==='string'&&r.text.trim());
  } catch { /* A blocked tab store must not stop normal play. */ }
  loadSavedNoteRecovery(game);
}
function loadSavedNoteRecovery(game) {
  try {
    const saved=JSON.parse(localStorage.getItem(savedNoteRecoveryName(game.w.id)));
    if(Array.isArray(saved))for(const value of saved)addRecovered(game,'savedNote',value);
  } catch { /* The original is retained if durable recovery cannot be written. */ }
}
function addRecovered(game,kind,text) {
  loadRecovered(game);
  if(typeof text==='string'&&text.trim()&&!game.recovered.some(r=>r.kind===kind&&r.text===text))game.recovered.push({kind,text});
}
function persistRecovered(game) {
  try {
    if(game.recovered?.length)sessionStorage.setItem(recoveredName(game.w.id),JSON.stringify(game.recovered));
    else sessionStorage.removeItem(recoveredName(game.w.id));
    game.recoveryUnstored=Boolean(game.savedRecoveryUnstored);
    return true;
  } catch {
    game.recoveryUnstored=true;
    return false;
  }
}
// These are local drafts from an earlier key, not saved server progress or
// pending requests for the new key. Never replay them or copy into the composer.
function collectOlderText(game,discard=false) {
  if(!game.key)return false;
  const id=game.w.id;
  const sources=[
    [draftName(id),'draft',r=>[r.text]],
    [rejectedName(id),'rejected',r=>Array.isArray(r.messages)?r.messages:[]],
    [pendingName(id),'pending',r=>[r.message]],
    [noteDraftName(id),'note',r=>[r.text]],
  ];
  const stale=[];
  for(const [name,kind,values] of sources)try {
    const r=JSON.parse(sessionStorage.getItem(name));
    if(r&&r.key!==game.key){
      if(!discard)for(const value of values(r))addRecovered(game,kind,value);
      stale.push(name);
    }
  } catch { /* Don't discard content we could not read. */ }
  if(discard||!game.recovered?.length||persistRecovered(game)){
    let removed=true;
    for(const name of stale)try{sessionStorage.removeItem(name);}catch{removed=false;}
    return removed;
  }
  return false;
}
// The plaintext format is retained for older browsers. Ownership is stored
// separately, and is assigned before a new key can inherit an unlinked note.
function ownedNote(game) {
  const id=game.w.id;
  return localStorage.getItem(noteOwnerName(id))===game.key
    ? localStorage.getItem(notesKey(id))??'' : '';
}
function collectOlderSavedNote(game,discard=false) {
  const id=game.w.id;
  if(localStorage.getItem(keyName(id))!==game.key)return false;
  const value=localStorage.getItem(notesKey(id));
  const older=value!==null&&localStorage.getItem(noteOwnerName(id))!==game.key;
  if(!older&&!discard)return true;
  if(older&&!discard){
    addRecovered(game,'savedNote',value);
    // A saved note was durable before the link changed. Keep it durable after
    // recovery as well, so closing the tab doesn't silently remove it.
    const archived=JSON.parse(localStorage.getItem(savedNoteRecoveryName(id))??'[]');
    if(!Array.isArray(archived))throw Error('Saved note recovery is unreadable');
    if(!archived.includes(value))localStorage.setItem(savedNoteRecoveryName(id),JSON.stringify([...archived,value]));
    if(game.recovered.some(r=>r.kind!=='savedNote'))persistRecovered(game);
  }
  // Archive first. If durable storage refuses the copy, retain the original
  // note and disallow replacement writes.
  if(older){
    localStorage.removeItem(notesKey(id));
    localStorage.removeItem(noteOwnerName(id));
  }
  if(discard)localStorage.removeItem(savedNoteRecoveryName(id));
  return true;
}
function keepOlderCachedText(game) {
  addRecovered(game,'draft',game.draft);
  for(const message of game.rejected??[])addRecovered(game,'rejected',message);
  addRecovered(game,'pending',game.pending?.message);
  addRecovered(game,'note',game.unsavedNote);
  addRecovered(game,'savedNote',game.noteCache);
  if(game.recovered.length)persistRecovered(game);
  // Retain a live recovery copy if storage refused it, but don't carry the
  // old key, pending receipt, draft or private notes into the new playthrough.
  openWorlds.set(game.w.id,{w:game.w,draft:'',recovered:game.recovered,recoveryUnstored:game.recoveryUnstored});
}
function recoveredPanel(game,open=false) {
  if(!game.recovered?.length)return '';
  return '<details class="panel" data-panel="recovered"'+(open||game.panels?.recovered?' open':'')+'><summary>Recovered text ('+game.recovered.length+')</summary>'+
    '<p class="muted">These messages and notes belong to an earlier playthrough. They stay in this browser and are not sent to the current game. A message awaiting confirmation may have been saved in the earlier story. If that story was deleted, it cannot be restored from these words.</p>'+
    (game.recoveryUnstored?'<p class="error" role="alert">This browser could not keep the recovered text after reload. Download or copy it before leaving.</p>':'')+
    game.recovered.map((r,i)=>'<label for="recovered-text-'+i+'">'+esc(recoveredLabels[r.kind])+'</label><textarea id="recovered-text-'+i+'" readonly>\n'+esc(r.text)+'</textarea>').join('')+
    '<button type="button" class="btn" id="download-recovered">Download recovered text</button> <button type="button" class="btn" id="discard-recovered">Discard recovered text</button>'+
    '<button type="button" class="btn" id="confirm-discard-recovered" hidden>Confirm discard recovered text</button><p id="recovered-status" role="status"></p></details>';
}
function bindRecovered(game) {
  const download=$('download-recovered');
  if(!download)return;
  download.onclick=()=>downloadText(game.recovered.map(r=>recoveredLabels[r.kind]+':\n'+r.text).join('\n\n'),'infinite-realms-recovered-text.txt');
  const discard=$('discard-recovered'),confirm=$('confirm-discard-recovered');
  discard.onclick=()=>{confirm.hidden=false;discard.hidden=true;confirm.focus();};
  confirm.onclick=async()=>{
    if(confirm.disabled)return;
    confirm.disabled=true;
    const old=game.recovered;game.recovered=[];
    if(!persistRecovered(game)){game.recovered=old;confirm.disabled=false;$('recovered-status').textContent='The browser could not discard this text. Nothing was removed.';return;}
    let cleared=false;
    try {cleared=await withCampaignKey(game.w.id,()=>collectOlderSavedNote(game,true)&&collectOlderText(game,true)&&(!game.deleted||clearDeletedDraftSources(game)));} catch {}
    if(!cleared){
      game.recovered=old;persistRecovered(game);
      confirm.disabled=false;
      if(current===game&&$('recovered-status'))$('recovered-status').textContent='The browser could not remove all older copies. The recovery text remains here.';
      return;
    }
    delete game.savedRecoveryUnstored;game.recoveryUnstored=false;
    if(current!==game)return;
    render();
    if(game.menuOpen)$('close-menu')?.focus();
    else $('story-heading')?.focus();
  };
}
function persistNoteDraft(game) {
  try {
    if(game.unsavedNote!==undefined && game.key)
      sessionStorage.setItem(noteDraftName(game.w.id),JSON.stringify({key:game.key,text:game.unsavedNote,base:game.noteCache??''}));
    else sessionStorage.removeItem(noteDraftName(game.w.id));
  } catch { /* The live text remains downloadable, even with blocked tab storage. */ }
}
const readDevice = (key, fallback = '') => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
// Theme is a device preference, not campaign data. Updating it never rebuilds
// a story, replaces an input, changes a save, or interrupts a pending reply.
let selectedTheme=readDevice('irm-theme','dark')==='light'?'light':'dark',themeNotSaved=false;
function applyTheme() {
  const light=selectedTheme==='light';
  document.documentElement.dataset.theme=selectedTheme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',light?'#f8f3e8':'#10100f');
  for(const id of ['theme-toggle','menu-theme-toggle']){
    const button=$(id);
    if(button)button.setAttribute('aria-pressed',String(light));
  }
  for(const [warning,status] of [['theme-warning','theme-status'],['menu-theme-warning','menu-theme-status']]){
    const box=$(warning),label=$(status);
    if(box)box.hidden=!themeNotSaved;
    if(label)label.textContent=themeNotSaved?'Theme works for this visit. This browser could not save it for next time.':'';
  }
}
function saveTheme(){
  try{localStorage.setItem('irm-theme',selectedTheme);themeNotSaved=false;}
  catch{themeNotSaved=true;}
  applyTheme();
}
function toggleTheme(){selectedTheme=selectedTheme==='light'?'dark':'light';saveTheme();}
function bindTheme(){
  for(const id of ['theme-toggle','menu-theme-toggle'])if($(id))$(id).onclick=toggleTheme;
  for(const id of ['retry-theme','menu-retry-theme'])if($(id))$(id).onclick=saveTheme;
  applyTheme();
}
// A blocked write must not undo the player's reading or choice mode on the next reply.
const readingTransient = Object.create(null);
const hasSave = id => Boolean(openWorlds.get(id)?.data || readDevice(keyName(id)));
// A device key records an intended opening, not necessarily a server-confirmed
// game. Never promise that it exists (or assume that it failed) after a lost reply.
function openingNeedsCheck(id) {
  const key=readDevice(keyName(id)),cached=openWorlds.get(id);
  return /^[a-f0-9]{64}$/.test(key) && readDevice(openingName(id))===key &&
    !(cached?.key===key && cached.openConfirmed);
}
const deck = name => {
  try {
    const list = JSON.parse(readDevice('irm-' + name, '[]'));
    return Array.isArray(list) ? list.filter(id => typeof id === 'string').slice(0, 64) : [];
  } catch { return []; }
};
// Recent means successfully opened on this device, not a fabricated global
// play count or a guess from the order of the built-in registry.
const recentKey = 'irm-recent';
async function rememberRecent(game) {
  try {
    const record = () => {
      if (current !== game || readDevice(keyName(game.w.id)) !== game.key || !game.data) return;
      localStorage.setItem(recentKey, JSON.stringify([game.w.id, ...deck('recent').filter(id=>id!==game.w.id)].slice(0,64)));
    };
    if (navigator.locks) await navigator.locks.request(recentKey, record);
    else record();
  } catch { /* Sorting preferences must not block an otherwise valid game. */ }
}
// Presets reuse the custom engine, but were authored as built-in adventures.
// Existing separate copies carry their source ID, including older saved cards.
const isPresetCard = w => /^p(?:[1-9]|1[0-4])$/.test(w.serverId ?? w.id);
const cardGenres = w => isPresetCard(w) ? w.genres.filter(genre=>genre!=='Custom') : w.genres;
const cardTags = w => isPresetCard(w) ? [...cardGenres(w),'Built-in'] : cardGenres(w);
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
// Only known static art IDs may enter an asset URL. Separate saves retain
// the source world's artwork; a custom story gets a decorative fallback,
// not a fabricated illustration of its actual characters or events.
// Card descriptions are original invitation copy. They never overwrite
// a saved quest, clue, character memory, or the Game Master's actual opening.
const worldBlurbs={
  h:'Return seven years to a mountain sect where your closest friend has three nights left to live. Learn your root, uncover the order behind the third bell, and earn power through choices and trials.',
  t:'A colossal tower gives humanity thirty days and ten floors. Your interface remembers ninety-nine failures that no one else can explain. Every climb is a choice.',
  n:'A high-rise murder has no visible entrance or escape. Follow the camera record, ask the people who were there, and decide what to do with evidence in a city that sells its own truth.',
  v:'An imperial capital remembers your ruin, but you wake a year before the trial. Challenge a contract, navigate divided loyalties, and decide who deserves your trust.',
  a:'The evacuation route has gone quiet. Inside a fragile shelter, a voice outside sounds impossibly familiar. Manage supplies and choose who to trust without mistaking a voice for proof.',
  s:'The Horizon receives a distress transmission in your own voice from forty-two years in the future. Investigate the signal, protect your crew, and decide whether to follow or silence it.',
  p1:'A sealed letter reaches Maple Academy at the wrong time. Explore the music room, ask the people caught in the rumor, and decide how to handle the truth.',
  p2:'A festival approaches, but unsigned letters have tangled several relationships. Follow the clues between the academy rooms before choosing how to confront the rival.',
  p3:'Wake inside a noble household on the brink of scandal. Follow the withheld records and choose whether to reveal what you learn or protect someone from the consequences.',
  p4:'A hero stands between duty and the truth of the summoned world. Explore the gate and the promises made around it before deciding which path is yours.',
  p5:'A single spire climbs into the clouds. Trace the marks, survive the uncertainty, and decide what the next ascent should cost.',
  p6:'Your public hunter rank does not reflect the work you have done. Search the guild records, prove what happened, and choose how to confront the system.',
  p7:'Forty festival bowls, an empty pantry, and one promise from your mother. Follow the missing ingredients through Lantern Lane and decide what keeping the shop alive is worth.',
  p8:'Frost has taken the orchard on fair day. A fox called Nuri carries a warm seed and an incomplete explanation. Discover where the warmth went and who needs it.',
  p9:'At the Heian Court, rumor can end a career before a judge speaks. Find the messages tying your name to the intrigue and choose how to present the truth.',
  p10:'A mountain village is haunted by a frightening presence. Follow the tracks and testimony to learn what the guardian actually needs before deciding how to act.',
  p11:'Poison threatens Emberfall. Seek evidence through the court and its hidden passages, question people with reasons to stay silent, and choose who will hear what you find.',
  p12:'Station Aurora has gone dark. Walk the empty steel corridors, trace the missing logs, and decide whether to expose or preserve what the station has recorded.',
  p13:'Rain washes the neon harbor clean, but your brother is missing. Follow the ferry records and eyewitnesses before deciding how to bring the truth home.',
  p14:'A house whispers from below the floorboards. Investigate the evidence, work with Wynn, and decide what to carry out alive.'
};
function cardBlurb(w){
  const id=(w.serverId??w.id).replace(/-full$/,'');
  if (worldBlurbs[id]) return worldBlurbs[id];
  if (w.custom && /^c-[a-f0-9]{32}$/.test(id)) {
    // The card is a short introduction; the full opening and personal aim stay in the story.
    const text=String(w.premise??'').split(/\n\s*\n/)[0];
    return text;
  }
  return w.premise;
}
const originalArtIds=new Set(['h','t','n','v','a','s',...Array.from({length:14},(_,i)=>'p'+(i+1)),'h-dual','h-fire','h-wood','h-earth','h-metal']);
function worldArt(w){
  const id=(w.serverId??w.id).replace(/-full$/,'');
  return originalArtIds.has(id)?id:(/^h-(?:dual|fire|wood|earth|metal)$/.test(id)?'h':null);
}
function artImage(id,extra=''){
  return '<img class="world-art" data-world-art data-art-id="'+id+'" src="/art/cover-'+id+'.svg" alt="" width="508" height="508" loading="lazy" decoding="async" '+extra+'>';
}
document.addEventListener('error',event=>{
  const img=event.target;
  if(img instanceof HTMLImageElement&&img.matches('[data-world-art]')){
    img.hidden=true;img.parentElement?.classList.add('art-failed');
  }
},true);
const knownPortraits={
  h:{'Guard Jae':'jae','Examiner Lin':'lin','Wen Ruo':'wen','Courier Mei':'mei','Marshal Sui':'sui'},
  t:{'Recruit Kade':'kade'}, n:{'Officer Pike':'pike'}, s:{'Navigator Eun':'eun'}
};
const portraitFlavor={
  jae:'A young guard with an ordinary life beyond the watch.',
  lin:'A patient examiner who prefers observation to public verdicts.',
  wen:'A meticulous keeper who treats records as a responsibility.',
  mei:'A courier carrying news through the sect’s shifting loyalties.',
  sui:'A marshal balancing duty with the people affected by his orders.',
  kade:'A fellow recruit trying to find a reason to keep climbing.',
  pike:'An officer caught between procedure and the evidence in front of him.',
  eun:'A navigator trying to make sense of an impossible transmission.'
};
function portraitId(w,person){
  const world=(w.serverId??w.id).replace(/-full$/,'').replace(/^h-(?:dual|fire|wood|earth|metal)$/,'h');
  return knownPortraits[world]?.[person.name];
}
function portrait(w,person){
  const id=portraitId(w,person);
  return '<span class="portrait" aria-hidden="true"><span class="portrait-fallback">'+esc(person.name.trim().at(0)??'?')+'</span>'+
    (id?'<img data-world-art src="/art/portrait-'+id+'.svg" alt="" width="192" height="192" loading="lazy" decoding="async">':'')+'</span>';
}
function artBanner(w){
  const id=worldArt(w);
  return id?'<figure class="world-banner" aria-label="World illustration">'+artImage(id)+'<figcaption>'+esc(w.title)+' · World illustration</figcaption></figure>':'';
}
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
  const id = 'cover-' + w.id, art=worldArt(w);
  return `<div class="cover${art?' has-art':''}"><svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" focusable="false" aria-hidden="true">
    <defs><linearGradient id="${id}" x2="1" y2="1"><stop stop-color="${low}"/><stop offset="1" stop-color="${high}"/></linearGradient></defs>
    <rect width="320" height="180" fill="url(#${id})"/><circle cx="235" cy="51" r="28" fill="${sun}" opacity=".82"/>
    <path d="M55 42h2m39 15h2m39 -34h2m128 21h2m26 23h2m-90 -30h2M27 62h2m53 -26h2" stroke="${sun}" stroke-width="2" stroke-linecap="round"/>
    ${shape === 'orbit' ? '<ellipse cx="234" cy="52" rx="46" ry="11" transform="rotate(-22 234 52)" fill="none" stroke="#edcfaa" opacity=".68"/>' : ''}
    <path d="${line}" fill="${low}"/><path d="M0 149Q46 125 90 150T177 148T260 139T320 149V180H0Z" fill="#101014" opacity=".8"/>
    </svg>${art?artImage(art):''}<span class="cover-mark" aria-hidden="true">${esc(w.icon)}</span></div>`;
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
const choiceCosts = {
  'Cook a budget tasting dish':'3 in-game gold, 2 energy; gain 1 XP',
  'Practice the signature dish':'6 in-game gold, 4 energy; gain 2 XP',
  'Wrap a pear cutting':'4 in-game gold, 3 energy; gain 1 XP',
  'Prepare a shared nursery bed':'5 energy; gain 2 XP',
};
const choiceLabel = text => shortChoices[text] || (choiceCosts[text]?text+' · '+choiceCosts[text]:text);
function publicWorldId(id) {
  return (/^(?:[htnvas]|[tnvas]-full|p(?:[1-9]|1[0-4]))$/.test(id) || rootVariantById(id)) ? id : '';
}
function publicWorldLink(id) {
  const world = publicWorldId(id);
  if (!world) return '';
  return location.origin + '/?' + new URLSearchParams({play: world}).toString();
}
const discoveredEvidence = s => [...s.clues, ...Object.values(s.chapterTwo?.evidence ?? {}), ...(s.chapterThree?.record ? [s.chapterThree.record] : []), ...Object.values(s.chapterFour?.evidence ?? {}), ...Object.values(s.chapterFive?.evidence ?? {}), ...Object.values(s.chapterSix?.evidence ?? {})];
// Merely available quests and unearned findings stay out of the journal.
const recordedSideQuest = (state,director) => state.secondSignal && director.sideQuest;
const courtWitness = state => state.courtWitnessPlan==='public'?'Witness agreed to identify the household silk, not its wearer.':state.courtWitnessPlan==='private'?'Sealed witness account for private audience only.':'';
const shopStock = state => state.shopStockReturned?'Marked stock returned to the shop kitchen.':state.shopStockPlan==='recovered'?'One marked batch recovered.':state.shopStockPlan==='held'?'Marked batch held by the market steward; custody receipt recorded.':'';
const guardianPlan = state => state.guardianPlan==='charm'?(state.ending?'Prepared charm returned to the shrine.':'Prepared shrine charm held for the ending.'):state.guardianPlan==='refuge'?'Quiet refuge marked for the guardian.':'';
const actionTraining = state => [state.actionTraining?.control===true?'Control drill completed':'',state.actionTraining?.endurance===true?'Endurance drill completed':''].filter(Boolean).join(' · ');
const guildAffiliation = state => state.guildAffiliation==='member'?'Registered guild member. Badge held; +1 guild standing.':state.guildAffiliation==='independent'?'Independent adventurer. No badge or guild obligation.':'';
const romanceRelationship = state => state.romanceRelationship==='date'?'You both agreed to one festival date. No promises beyond that.'
  : state.romanceRelationship==='friends'?'You agreed to meet at the festival as friends.':'';
const horrorPreparation = state => state.horrorPreparation==='warning'?'You copied the ritual warning without reproducing the bargain.'
  : state.horrorPreparation==='signal'?'You and your companion agreed on a retreat signal.':'';
const mysteryWitnessPlan = state => state.mysteryWitnessPlan==='escort'?'You escorted the witness to the staffed Records Office.'
  : state.mysteryWitnessPlan==='check-in'?'The witness stayed at the bar and agreed to a check-in after the case.':'';
const scifiEvidencePlan = state => state.scifiEvidencePlan==='verified'?'You verified the log timeline with your companion.'
  : state.scifiEvidencePlan==='observer'?'You briefed a neutral crew observer with your companion.':'';
const fantasyTestimony = state => state.fantasyWitnessPlan==='signed'?'You recorded a signed witness statement.'
  : state.fantasyWitnessPlan==='anonymous'?'You kept the witness anonymous and recorded an unsigned statement.':'';
const pinePlan = state => state.pinePlan==='route' ? 'You marked the safe road with Mei.'
  : state.pinePlan==='winch' ? 'You prepared the market winch with Mei.' : '';
const minaRehearsal = state => state.minaSupport==='practice' ? 'You kept time for Mina’s rehearsal.'
  : state.minaSupport==='quiet' ? 'You gave Mina a quiet minute.' : '';
const dexRetest = state => state.dexRetest==='record' ? 'You completed a witnessed retest. Two hunters signed the practice slip.'
  : state.dexRetest==='private' ? 'You practiced privately with Dex, without recording a score.' : '';
const wynnPlan = state => state.wynnSupport==='count' ? 'You counted the steps with Wynn.'
  : state.wynnSupport==='lead' ? 'You let Wynn lead with the lantern.' : '';
const clueLines = entries => entries.length ? entries.map(e=>'• '+String(e)).join('\n') : 'None yet.';
// Search only the visible playthrough's saved dialogue and discovered clues.
// No draft text, private notes, hidden world data, or server round-trip.
const storySearchForm = text => String(text ?? '').normalize('NFKC')
  .replace(/\*\*/g,'').replace(/[‘’]/g,"'").replace(/[“”]/g,'"')
  .toLowerCase().replace(/\s+/g,' ').trim();
function searchStory(game, query) {
  const term=storySearchForm(query);
  if (!term) return {status:'Enter a word or phrase to find it.',html:''};
  const {state, turns, director}=game.data;
  const messages=turns.slice(-40).map(t => ({
    label:t.who==='gm'?'Game Master':'You',body:t.text
  })).reverse();
  const clues=discoveredEvidence(state).map((body,i)=>({
    label:'Clue '+(i+1)+(director.evidenceRecords?.[i]?.title?' — '+director.evidenceRecords[i].title:''),
    body
  }));
  const side=recordedSideQuest(state,director);
  if(side) side.findings.forEach((body,i)=>clues.push({label:side.title+' · Clue '+(i+1),body}));
  const matches=entries=>entries.filter(({label,body})=>storySearchForm(label+' '+body).includes(term));
  const dialogue=matches(messages), evidence=matches(clues);
  const total=dialogue.length+evidence.length;
  const section=(title,entries)=>entries.length ? '<h3>'+esc(title)+'</h3><ul class="story-search-list">'+entries.map(({label,body})=>
    '<li><b>'+esc(label)+'</b><div>'+fmt(body)+'</div></li>').join('')+'</ul>' : '';
  return {
    status:total ? total+' '+(total===1?'match':'matches')+' ('+dialogue.length+' '+(dialogue.length===1?'message':'messages')+', '+evidence.length+' '+(evidence.length===1?'clue':'clues')+').':'No matches in recent dialogue or discovered clues.',
    html:section('Discovered clues',evidence)+section('Recent dialogue (newest first)',dialogue)
  };
}
function downloadStory(game) {
  const {state:s,turns,director}=game.data;
  const root=s.spiritRoot?.confirmed ? s.spiritRoot.elements.join(' and ')+' · '+s.spiritRoot.grade+' Grade' : '';
  const objective=s.quests.find(q=>q.status==='active')?.description || (s.ending ? 'Ending: '+s.ending.title : 'No active objective.');
  const evidence=discoveredEvidence(s);
  const side=recordedSideQuest(s,director);
  const transcript=turns.map(t=>(t.who === 'gm' ? 'Game Master' : 'You')+':\n'+t.text).join('\n\n');
  const text=[game.w.title+' — Story journal', 'Turn '+s.turn+' · '+s.location,
    'Realm: '+s.progression.realm, ...(s.hunterRank ? ['Public rank: '+s.hunterRank.registered+' · Verified rank: '+s.hunterRank.verified] : []), ...(root ? ['Confirmed root: '+root] : []),
    'Objective: '+objective, 'Carried inventory:\n'+clueLines(inventoryEntries(s).map(inventoryLine)), ...(director.goalProgress?['Chapter goal: '+director.goalProgress.chapter+' · '+director.goalProgress.status+' ('+director.goalProgress.found+'/'+director.goalProgress.total+' clues).','Personal aim: '+director.goalProgress.personal+'\n'+director.goalProgress.note]:[]), 'Discovered clues:\n'+clueLines(evidence.map((c,i)=>director.evidenceRecords?.[i]?.title ? 'Clue '+(i+1)+' — '+director.evidenceRecords[i].title+'\n'+c : c)),
    ...(s.chapterThree?.traceTechnique ? ['Seal impression: '+s.chapterThree.traceTechnique+' — Qi-traced seal impression.'] : []),
    ...(s.chapterFour?.ending ? ['Training-hall decision: '+s.chapterFour.ending.title] : []),
    ...(s.chapterFive?.ending ? ['Qualification decision: '+s.chapterFive.ending.title] : []),
    ...(s.chapterFive?.lesson ? ['Supervised practice: '+s.chapterFive.lesson.summary] : []),
    ...(s.chapterFive?.followup ? ['Practice follow-up: '+s.chapterFive.followup.summary] : []),
    ...(s.chapterSix?.ending ? ['Spring allocation: '+s.chapterSix.ending.title+' — '+s.chapterSix.ending.summary] : []),
    ...(side ? ['Side story: '+side.title+'\n'+side.summary+'\n'+clueLines(side.findings)] : []),
    ...(director.lanternLesson?.completed ? ['Side story: '+director.lanternLesson.title+'\n'+director.lanternLesson.summary] : []),
    ...(director.jaeBooks?.completed ? ['Side story: '+director.jaeBooks.title+'\n'+director.jaeBooks.summary] : []),
    ...(director.towerSearch?.completed ? ['Side story: '+director.towerSearch.title+'\n'+director.towerSearch.summary] : []),
    ...(guildAffiliation(s) ? ['Guild affiliation: '+guildAffiliation(s)] : []),
    ...(director.gateRecord ? ['Summoning gate: '+director.gateRecord.gate,'Missing heroes: '+director.gateRecord.heroes,'Return home: '+director.gateRecord.home] : []),
    ...(actionTraining(s) ? ['Training record: '+actionTraining(s)] : []),
    ...(director.hunterCase ? ['Duel: '+director.hunterCase.duel,'Council: '+director.hunterCase.council,'Tower progress: '+director.hunterCase.tower,'Score copy: '+director.hunterCase.copy] : []),
    ...(director.courtStatus ? ['Court case: '+director.courtStatus.hearing, 'Odile: '+director.courtStatus.witness,...(director.courtStatus.copy?[director.courtStatus.copy]:[])] : []),
    ...(courtWitness(s) ? ['Court witness: '+courtWitness(s)] : []),
    ...(shopStock(s) ? ['Shop stock: '+shopStock(s)] : []),
    ...(s.shopTasting ? ['Tasting round: '+s.shopTasting.summary] : []),
    ...(s.farmPreparation ? ['Spring preparation: '+s.farmPreparation.summary] : []),
    ...(s.afterfallSalvage ? ['Gate salvage: '+s.afterfallSalvage.summary] : []),
    ...(s.lanternServiceResult ? ['Festival serving record: '+s.lanternServiceResult.summary] : s.lanternServingPlan ? ['Festival serving plan: '+(s.lanternServingPlan==='gift'?'One bowl reserved for the lantern lighter; nothing served yet.':'All forty bowls for service; nothing served yet.')] : []),
    ...(guardianPlan(s) ? ['Guardian plan: '+guardianPlan(s)] : []),
    ...(director.guardianCase ? ['Guardian: '+director.guardianCase.guardian,'Binding: '+director.guardianCase.binding,'Culprit: '+director.guardianCase.culprit] : []),
    ...(director.romanceRecord ? ['Relationship: '+director.romanceRecord.relationship,'Letter case: '+director.romanceRecord.letters,'Apology: '+director.romanceRecord.apology] : romanceRelationship(s) ? ['Relationship: '+romanceRelationship(s)] : []),
    ...(horrorPreparation(s) ? ['Cellar preparation: '+horrorPreparation(s)] : []),
    ...(mysteryWitnessPlan(s) ? ['Witness plan: '+mysteryWitnessPlan(s)] : []),
    ...(scifiEvidencePlan(s) ? ['Evidence plan: '+scifiEvidencePlan(s)] : []),
    ...(s.scifiWitnessPlan ? ['Airlock witness: '+(s.scifiWitnessPlan==='public'?(s.ending?'Witness spoke voluntarily.':'Public presentation consent recorded; no statement yet.'):(s.ending?'Name and statement not read aloud; original record retained.':'Private presentation agreement; original statement retained.'))] : []),
    ...(fantasyTestimony(s) ? ['Witness testimony: '+fantasyTestimony(s)] : []),
    ...(pinePlan(s) ? ['Mei’s flood plan: '+pinePlan(s)] : []),
    ...(dexRetest(s) ? ['Dex’s retest: '+dexRetest(s)] : []),
    ...(director.blackwoodRecord ? ['Bargain journal: '+director.blackwoodRecord.journal,...(director.blackwoodRecord.echo?[director.blackwoodRecord.echo]:[])] : []),
    ...(director.horrorRecord ? ['Bargain journal: '+director.horrorRecord.journal, ...(s.clues.length>=4?['Warning copy: '+director.horrorRecord.warning]:[])] : []),
    ...(wynnPlan(s) ? ['Wynn’s plan: '+wynnPlan(s)] : []),
    ...(minaRehearsal(s) ? ['Mina’s rehearsal: '+minaRehearsal(s)] : []),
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
// A missing storage event must not erase an earlier tab's unsent work. Even
// inactive cached games retain it until the player can copy it explicitly.
const recoverableLocalText = game => Boolean(game?.draft?.trim() || game?.pending?.message?.trim() ||
  game?.rejected?.some(text=>text?.trim()) || game?.unsavedNote || game?.noteCache || game?.recoveryUnstored&&game?.recovered?.length);
function invalidateStaleShelfCache(id) {
  const cached = openWorlds.get(id);
  // Don't discard an active story or its unsent draft. Story requests recheck
  // the key; the library should not advertise a deleted cached run.
  if (cached && cached !== current && cached.key && !cached.busy && !recoverableLocalText(cached)) {
    try {
      if (cached.key !== localStorage.getItem(keyName(id))) openWorlds.delete(id);
    } catch { /* A storage read failure is not proof the link was removed. */ }
  }
}
function reconcileShelfCache() {
  for (const id of openWorlds.keys()) invalidateStaleShelfCache(id);
}
window.addEventListener('storage', event => {
  if (event.storageArea !== localStorage) return;
  const prefix = keyName('');
  const id = event.key?.startsWith(prefix) ? event.key.slice(prefix.length) : '';
  // Storage.clear() sends one event with a null key, not a delete for each card.
  if (event.key===null) reconcileShelfCache();
  else if (id) invalidateStaleShelfCache(id);
  if (!current && (event.key===null || id || event.key?.startsWith(openingName('')) || [customDraftKey,restartKey,'irm-bookmarks','irm-pins',recentKey].includes(event.key)))
    refreshVisibleShelf?.();
});
// Safari can suspend a tab and omit individual storage events. Reconcile the
// shelf on returning from page cache or another tab, without touching a story.
window.addEventListener('pageshow',event=>{if(event.persisted&&!current)refreshVisibleShelf?.();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!current)refreshVisibleShelf?.();});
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
  try {
    document.body.appendChild(a);
    a.click();
  } finally {
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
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
    // The shelf's current device link, not a cached tab identity, identifies
    // an existing card. Safari may miss storage events while suspended.
    if(payload.world.startsWith('c-'))customDrafts=readCustomDrafts();
    const existing = allWorlds().find(card=>(card.serverId ?? card.id)===payload.world &&
      localStorage.getItem(keyName(card.id))===payload.key);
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
  if(localStorage.getItem(keyName(restoredId))!==payload.key)
    throw Error('The device link changed while opening this transfer. Open the transfer file again. Nothing was restarted.');
  const cached=openWorlds.get(restoredId);
  if(cached?.key && cached.key!==payload.key && !cached.busy && !recoverableLocalText(cached))openWorlds.delete(restoredId);
  restoreOpen = false;
  await play(restoredId, true, false, payload.key);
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
  reconcileShelfCache();
  document.querySelector('header.top').inert = false;
  const card = w => {
    const saved = hasSave(w.id), checking=openingNeedsCheck(w.id);
    const bookmarked = deck('bookmarks').includes(w.id), pinned = deck('pins').includes(w.id);
    return `<article class="card">
        <div class="card-controls">
          <button type="button" class="btn card-tool" data-deck="bookmarks" data-world="${esc(w.id)}" aria-pressed="${bookmarked}" aria-label="${bookmarked ? 'Remove bookmark for ' : 'Bookmark '}${esc(w.title)}">${bookmarked ? '★' : '☆'}</button>
          ${savedOnly && saved ? `<button type="button" class="btn card-tool" data-deck="pins" data-world="${esc(w.id)}" aria-pressed="${pinned}" aria-label="${pinned ? 'Unpin ' : 'Pin '}${esc(w.title)}">${pinned ? 'Pinned' : 'Pin'}</button>` : ''}
        </div>
        ${cover(w)}<div class="card-copy"><span class="tag">${esc(cardTags(w).slice(0, 2).join(' · '))}</span>
        <h3>${esc(w.title)}</h3><p>${esc(cardBlurb(w))}</p>
        ${checking ? '<span class="card-status" id="opening-status-'+esc(w.id)+'">Opening not confirmed</span>' : ''}
        <button class="btn pri play" data-id="${esc(w.id)}" data-resume="${saved}" aria-label="${checking ? 'Check opening of' : saved ? 'Continue' : 'Play'} ${esc(w.title)}"${checking ? ' aria-describedby="opening-status-'+esc(w.id)+'"' : ''}>${checking ? 'Check opening' : saved ? 'Continue story' : 'Play adventure'}</button></div></article>`;
  };
  const myGames = savedOnly ? 'All adventures' : 'Your games';
  const heading = savedOnly ? 'Your games' : browse ? 'Adventure library' : 'Featured adventures';
  $('app').innerHTML = `<div class="shell"><section class="hero"><span class="eyebrow">The adventure library</span><h1 id="library-heading" class="navigation-heading" tabindex="-1">${savedOnly ? 'Your games' : 'Select a game'}</h1>
    <p>${savedOnly ? 'Return to a story or check an interrupted opening on this device. Pinned games stay first; recently opened games follow.' : 'Pick a story. Tap a choice or type what you want to do. No sign-in needed.'}</p>
    <div class="discover-actions"><button class="btn" id="open-library">Search & discover</button><button class="btn" id="saved-view" aria-pressed="${savedOnly}">${myGames}</button>
    <button class="btn" id="show-restore" aria-expanded="${restoreOpen}">Open transferred save</button><button class="btn" id="show-roots" aria-expanded="${rootsOpen}">Choose a spirit root</button><button class="btn pri" id="show-creator" aria-expanded="${creatorOpen}">New game</button></div></section>
    ${sharedSetupPanel()}
    ${guestPresetId ? `<section class="panel discovery" aria-labelledby="guest-preset-title"><h2 id="guest-preset-title">Guest adventure</h2>
      <p id="guest-preset-status" role="status">${presetResumeOnly ? 'Reopen the story on this device.' : 'Open the story from your guest link.'}</p>
      <button class="btn" id="guest-preset-retry" type="button">${presetResumeOnly ? 'Retry saved adventure' : 'Retry guest link'}</button></section>` : ''}
    ${rootsOpen ? `<section class="panel discovery" id="root-options"><h2>Choose your cultivation path</h2>
      <p class="muted">A root shapes your abilities, but every path earns its realms through training and trials. Starting another path keeps your other saves. Continue reopens it; Check opening checks the same run.</p>
      <div class="root-choices">${rootPicker.map(root=>`<article class="root-choice">
        <button class="btn" type="button" data-root="${root.id}" data-resume="${hasSave(root.id)}" aria-describedby="root-tip-${root.id}">${esc(rootButtonText(root,hasSave(root.id)))}</button>
        <p id="root-tip-${root.id}">${esc(root.detail)}</p></article>`).join('')}</div></section>` : ''}
    ${restoreOpen ? `<section class="panel discovery"><form id="restore-campaign">
      <h2>Open an existing playthrough</h2><p class="muted">Use your encrypted file and passphrase to reopen the same online playthrough, even if this browser lost its save link. This does not make a separate copy. Private notes are not in the transfer file.</p>
      <label>Encrypted save file <input type="file" name="backup" accept=".json,application/json" required></label>
      <label>File passphrase <input type="password" name="passphrase" minlength="10" maxlength="128" autocomplete="off" required></label>
      <button class="btn pri" type="submit">Open playthrough</button>
      <button class="btn" id="cancel-restore" type="button">Cancel transfer</button><p id="restore-status" role="status"></p></form></section>` : ''}
    ${creatorOpen ? `<section class="panel discovery">
    <form id="create-adventure"><h2>Custom adventure</h2><p class="muted">Name your story and choose its world and hero. Each genre offers an original playable mystery with no turn deadline. An optional personal aim is for role-play, not a separate guaranteed ending.</p>
    <label>Genre <select name="genre" required>${(catalog?.genres || []).map(g => `<option>${esc(g)}</option>`).join('')}</select></label>
    <label>Title (optional) <input name="title" maxlength="60" placeholder="The Bell Beneath the Waves" aria-describedby="creator-title-help"></label><p class="muted" id="creator-title-help">Leave blank to use the setting as the adventure name.</p>
    <label>Setting <input name="setting" minlength="2" maxlength="60" placeholder="The drowned city of Vael" required></label>
    <label>Hero <input name="hero" maxlength="30" required></label>
    <label>Companion (optional) <input name="companion" maxlength="30"></label>
    <label>Goal (optional) <input name="goal" maxlength="120" aria-describedby="personal-goal-help"></label><p class="muted" id="personal-goal-help">What does your character hope to achieve beyond this chapter?</p>
    <label>Opening scene (optional) <textarea name="opening" maxlength="400" rows="3" aria-describedby="creator-opening-help" placeholder="Rain falls on the shattered palace. A stranger leaves a sealed letter at my feet."></textarea></label><p class="muted" id="creator-opening-help">Write up to 400 characters to set the scene. Your text opens the story; it does not create inventory items, powers or evidence automatically.</p>
    <label>Starting keepsake (optional) <input name="keepsake" maxlength="40" placeholder="Sealed envelope" aria-describedby="keepsake-help"></label><p class="muted" id="keepsake-help">An actual item in your inventory. Inspect or open it once to record its details. It does not grant special powers or solve the mystery.</p>
    <label>What is inside or inscribed? (optional) <textarea name="keepsakeNote" maxlength="240" rows="2" placeholder="Return to the garden at dusk."></textarea></label><p class="muted">Creator-written details, included only if you share the setup.</p>
    <label>Starting resources <select name="supplies" aria-describedby="creator-supplies-preview creator-supplies-help">${Object.keys(CUSTOM_SUPPLIES).map(mode=>'<option value="'+mode+'">'+esc(CUSTOM_SUPPLIES[mode].label)+'</option>').join('')}</select></label><p id="creator-supplies-preview" role="status">${esc(supplyDescription())}</p><p class="muted" id="creator-supplies-help">This rule changes actual HP, energy, their limits and in-game gold. Rest respects those limits. The genre’s story and dice odds stay the same.</p>
    <button class="btn pri" type="submit" ${catalog ? '' : 'disabled'}>Create adventure</button>
    <p id="create-status" role="status"></p><div id="create-choices"></div>
    <p class="muted">This unfinished setup stays in this tab until you create or discard it.</p>
    <button type="button" class="btn" id="discard-creator" aria-expanded="false" aria-controls="discard-creator-confirm">Discard unfinished setup</button>
    <div id="discard-creator-confirm" hidden><p>Discard these unfinished details? Your saved adventures stay unchanged.</p>
      <button type="button" class="btn" id="keep-creator">Keep editing</button> <button type="button" class="btn" id="confirm-discard-creator">Discard setup</button></div></form></section>` : ''}
    ${!catalog && catalogError && (browse || savedOnly || creatorOpen) ? `<section class="panel discovery">
      <p id="library-retry-status" role="status">${savedOnly ? 'Some saved adventures may be hidden until the library loads. Your saved progress hasn’t changed.' : 'The full adventure library couldn’t load. You can still open the stories shown here.'}</p>
      <button class="btn" id="library-retry" type="button">Retry adventure library</button></section>` : ''}
    ${browse || savedOnly ? `<div class="discover-tools">
      <label>Search <input id="filter" type="search" maxlength="120" placeholder="Title, genre, or story"></label>
      <label>Sort <select id="adventure-sort"><option value="">${savedOnly ? 'Recently opened' : 'Featured'}</option><option value="az">Name A–Z</option>${savedOnly ? '' : '<option value="recent">Recently opened</option><option value="saved">Saved first</option>'}<option value="bookmarks">Bookmarks</option></select></label>
      <label>Genre <select id="genre-filter"><option value="">All genres</option>${[...new Set(['Custom',...allWorlds().flatMap(cardGenres)])].sort().map(g => `<option>${esc(g)}</option>`).join('')}</select></label>
      <button type="button" class="btn" id="clear-filters">Clear filters</button>
    </div><p id="library-results" class="library-results" role="status"></p>` : ''}
    <h2 class="section-title">${heading}</h2><div class="grid" id="world-list"></div>
    <div class="browse-footer"><button class="btn" id="browse" aria-expanded="${browse}">${browse ? 'Show original worlds' : 'Browse all adventures'}</button></div></div>`;
  if ($('start-shared')) $('start-shared').onclick=event=>startShared(event.currentTarget);
  if ($('dismiss-shared')) $('dismiss-shared').onclick=()=>{clearSharedSetup();home();$('library-heading').focus();};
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
    const bookmarks = deck('bookmarks'), pins = deck('pins');
    // A bookmark belongs to an adventure, not its current campaign. Keep a
    // starred public variant discoverable even after the player deletes its save.
    const preferred = w => hasSave(w.id) || bookmarks.includes(w.id);
    const additional = [...expandedCopies.filter(preferred), ...rootVariants.filter(preferred), ...copies];
    const all = [...worlds, ...(catalog?.worlds ?? []), ...customDrafts, ...additional];
    const entries = savedOnly ? all.filter(w => hasSave(w.id)) : browse ? all : [...worlds, ...additional];
    const matches = entries.filter(w => {
      if (sort==='bookmarks' && !bookmarks.includes(w.id) || genre && !cardGenres(w).includes(genre)) return false;
      const haystack=searchWords([w.title,w.genre,...cardGenres(w),w.premise,cardBlurb(w)].join(' ')).join(' ');
      return query.every(word=>haystack.includes(word));
    });
    if (reset) {
      reset.disabled=!(filters.query || filters.genre || filters.sort);
      const count=matches.length+' '+(matches.length===1 ? 'adventure' : 'adventures');
      if ($('library-results').textContent!==count) $('library-results').textContent=count;
    }
    if (sort === 'az') matches.sort((a,b) => a.title.localeCompare(b.title));
    if (sort==='recent' || (savedOnly && !sort)) {
      const recent = new Map(deck('recent').map((id,index)=>[id,index]));
      matches.sort((a,b)=>(recent.get(a.id)??65)-(recent.get(b.id)??65));
    }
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
  const refreshRoots = () => {
    for (const button of document.querySelectorAll('[data-root]')) {
      const root=rootPicker.find(root=>root.id===button.dataset.root);
      const saved=hasSave(root.id);
      const text=rootButtonText(root,saved);
      if (button.textContent!==text) button.textContent=text;
      button.dataset.resume=String(saved);
    }
  };
  const cardList = $('world-list');
  refreshVisibleShelf = () => {
    if (current || !cardList.isConnected) return;
    const focused = cardList.contains(document.activeElement) ? document.activeElement.dataset : null;
    readLocalShelf();
    reconcileShelfCache();
    list();
    refreshRoots();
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
    ++catalogNav;
    setLibraryPanel(rootsOpen ? '' : 'roots');
    home();
    ($('root-options')?.querySelector('button') ?? $('show-roots')).focus();
  };
  for (const button of document.querySelectorAll('[data-root]')) button.onclick = () => play(button.dataset.root,button.dataset.resume==='true');
  $('show-restore').onclick = () => {
    ++catalogNav;
    setLibraryPanel(restoreOpen ? '' : 'restore');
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
    () => { savedOnly = false; browse = true; setLibraryPanel(); }, () => $('filter'));
  $('saved-view').onclick = event => {
    const next = !savedOnly;
    return navigateLibrary(event, true, () => { savedOnly = next; if (!next) browse = true; setLibraryPanel(); }, () => $('saved-view'));
  };
  $('show-creator').onclick = event => {
    const next = !creatorOpen;
    return navigateLibrary(event, next, () => {
      setLibraryPanel(next ? 'creator' : '');
    }, () => next ? $('create-adventure')?.querySelector('select') : $('show-creator'));
  };
  $('browse').onclick = event => {
    const next = !browse;
    return navigateLibrary(event, next, () => { browse = next; savedOnly = false; setLibraryPanel(); }, () => $('browse'));
  };
  const creatorForm=$('create-adventure');
  if (creatorForm) {
    for (const name of Object.keys(creatorFields)) {
      const field=creatorForm.elements[name], value=creatorDraft[name];
      if (typeof value==='string' && (name!=='genre' || catalog?.genres?.includes(value)) && (name!=='supplies' || Object.hasOwn(CUSTOM_SUPPLIES,value))) field.value=value;
    }
    let creatorGeneration=0;
    const discard=$('discard-creator'),discardConfirm=$('discard-creator-confirm');
    const hasSetup=()=>Object.entries(creatorValues(creatorForm)).some(([name,value])=>
      name==='genre'?value!==(creatorForm.elements.genre.options[0]?.value??''):name==='supplies'?value!=='standard':value!=='');
    const discardVisibility=()=>{
      $('creator-supplies-preview').textContent=supplyDescription(creatorForm.elements.supplies.value||'standard');
      discard.disabled=!hasSetup();
      discardConfirm.hidden=true;
      discard.setAttribute('aria-expanded','false');
    };
    discardVisibility();
    discard.onclick=()=>{
      // Pause an in-flight request before showing confirmation: a fast reply
      // must not open a game while the player is deciding whether to discard.
      creatorGeneration++;
      if (creatorForm.querySelector('button[type="submit"]').disabled || $('create-choices').childElementCount) {
        $('create-choices').replaceChildren();
        $('create-status').textContent='Creation paused. Keep editing and choose Create adventure again to continue.';
      }
      discardConfirm.hidden=false;discard.setAttribute('aria-expanded','true');
      $('keep-creator').focus();
    };
    $('keep-creator').onclick=()=>{discardVisibility();discard.focus();};
    $('confirm-discard-creator').onclick=()=>{
      // Invalidates an outstanding create response or duplicate-playthrough choice.
      creatorGeneration++;
      creatorForm.reset();
      setCreatorDraft({});
      $('create-choices').replaceChildren();
      $('create-status').textContent='Setup discarded. Your saved adventures were not changed.';
      discardVisibility();
      creatorForm.elements.setting.focus();
    };
    const rememberCreator=()=>{
      creatorGeneration++;
      discardVisibility();
      setCreatorDraft(creatorValues(creatorForm));
      const choices=$('create-choices');
      if (choices?.childElementCount) {
        choices.replaceChildren();
        $('create-status').textContent='Your setup changed. Create adventure again to use the new details.';
      }
    };
    creatorForm.oninput=rememberCreator;
    creatorForm.onchange=rememberCreator;
    creatorForm.onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const button = form.querySelector('button');
      if (button.disabled) return;
      button.disabled = true;
      const statusBox = $('create-status'), choiceBox=$('create-choices');
      choiceBox.replaceChildren();
      const generation=++creatorGeneration;
      statusBox.textContent = 'Creating your adventure…';
      const custom=creatorValues(form);
      setCreatorDraft(custom);
      const isCurrent=()=>form.isConnected && creatorGeneration===generation &&
        Object.keys(custom).every(name=>custom[name]===form.elements[name].value);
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
        const openCreated=async (id,resumeOnly=false)=>{
          if (!isCurrent()) return;
          setCreatorDraft({});
          creatorOpen=false;
          await play(id,resumeOnly);
        };
        const handleCreated=async ()=>{
          const stored=keepAdventure();
          if (!isCurrent()) {
            if (form.isConnected && hasSetup() && discardConfirm.hidden) statusBox.textContent='Your draft changed. Tap Create adventure again to use the new details.';
            return;
          }
          if (!stored) return;
          if (!hasSave(result.id)) {
            // Hold the creator lock through the first open. Another creator
            // tab must not silently start sharing the same newly saved run.
            await openCreated(result.id);
            return;
          }
          statusBox.textContent='This adventure already has a saved playthrough. Continue it or start a separate one. Your old story stays saved.';
          choiceBox.innerHTML='<button type="button" class="btn" id="continue-created">Continue existing playthrough</button> <button type="button" class="btn pri" id="separate-created">Start separate playthrough</button>';
          const first=choiceBox.querySelector('#continue-created'), second=choiceBox.querySelector('#separate-created');
          let choosing=false;
          const choose=async separate=>{
            if (!isCurrent() || choosing) return;
            choosing=true; first.disabled=true; second.disabled=true; button.disabled=true;
            try {
              if (!separate) return await openCreated(result.id,true);
              const id='run-'+hex(16);
              const added=await withRunCards(latest=>{
                if (!isCurrent()) return false;
                if (latest.length>=32) throw Error('This browser already has 32 separate runs. Your existing playthrough was not changed.');
                writeRunCards([{...result,custom,id,serverId:result.id,linkedSave:false,title:result.title+' (new run)'},...latest]);
                return true;
              });
              if (added) await openCreated(id);
            } catch(error) {
              if (isCurrent()) statusBox.textContent=error.message || 'Could not start that separate playthrough.';
            } finally { choosing=false; first.disabled=false; second.disabled=false; button.disabled=false; }
          };
          first.onclick=()=>choose(false);
          second.onclick=()=>choose(true);
          first.focus();
        };
        if (navigator.locks) await navigator.locks.request(customDraftKey,handleCreated);
        else await handleCreated();
      } catch (error) {
        if (isCurrent()) statusBox.textContent = error.message || 'Could not create that adventure.';
        else if (form.isConnected && hasSetup() && discardConfirm.hidden) statusBox.textContent='Your draft changed. Tap Create adventure again to use the new details.';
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
    if(localStorage.getItem(noteOwnerName(id))===game.key){
      localStorage.removeItem(notesKey(id));
      localStorage.removeItem(noteOwnerName(id));
    }
    try {sessionStorage.removeItem(noteDraftName(id));} catch {}
    localStorage.removeItem(openingName(id));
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
    // A pre-ownership note can migrate only with a device key already present.
    // If that key was lost, mark the note unlinked before generating another.
    try {
      if(localStorage.getItem(notesKey(id))!==null && localStorage.getItem(noteOwnerName(id))===null)
        localStorage.setItem(noteOwnerName(id),previous??'unlinked');
    } catch { throw Error('This browser couldn’t preserve the private note’s ownership. Nothing was changed. Allow site storage and retry loading.'); }
    if (previous) return {key:previous, existing:true};
    if (!allowCreate) throw Error('This device is missing the key for that playthrough. Nothing was restarted. If you have its transfer file, you can reopen it from Worlds.');
    const key = hex(32);
    try { localStorage.setItem(keyName(id), key); }
    catch { throw Error('This browser couldn’t store a new playthrough. No new game was started. Allow site storage or free up space, then retry loading.'); }
    // This marker is only written with a brand-new key. Older saves and transferred
    // keys never qualify. If storage refuses it, default to safe resume-only.
    try { localStorage.setItem(openingName(id),key); } catch {}
    return {key, existing:false};
  };
  return withCampaignKey(id, access);
}

// A lost first request is different from a known save missing on another preview.
function unfinishedOpening(game) {
  return Boolean(game.key && !game.openConfirmed && !isLinkedSave(game.w) &&
    readDevice(keyName(game.w.id))===game.key && readDevice(openingName(game.w.id))===game.key);
}
// Safari tabs can miss storage events while suspended. A cached identity is
// not proof that the current device link still points at this campaign.
function requireCurrentKey(game) {
  let stored;
  try { stored=localStorage.getItem(keyName(game.w.id)); }
  catch { throw Error('This browser couldn’t read your playthrough. Nothing was changed. Allow site storage, then retry loading.'); }
  if(stored!==game.key) {
    game.identityChanged=true;
    game.data=null;
    game.deleted=false;
    game.missingCampaign=false;
    throw Error('This device’s save link changed. Nothing was restarted. Return to Worlds and open the current card. Copy any unsent text below before leaving.');
  }
  game.identityChanged=false;
}
async function confirmOpening(game) {
  await withCampaignKey(game.w.id,()=>{
    requireCurrentKey(game);
    game.openConfirmed=true;
    try {
      if (localStorage.getItem(openingName(game.w.id))===game.key) localStorage.removeItem(openingName(game.w.id));
    } catch {}
  });
}

// Retain the selected card once its device key is established, even if the
// first network reply is lost. On reload this id is always opened resume-only.
function rememberSelectedCard(game) {
  if(current!==game || !game.key)return;
  const id=game.w.id,url=new URL(location.href);
  if(url.searchParams.get('play')!==id)url.searchParams.delete('play');
  if(history.state?.localResumeId!==id || url.href!==location.href) {
    try { history.replaceState({localResumeId:id},'',url); } catch {}
  }
}

async function play(id, resumeOnly = false, finishOpening = false, expectedRestoreKey = null) {
  const w = allWorlds().find(w => w.id === id);
  if (!w) return;
  clearSharedSetup();
  guestPresetId = '';
  presetResumeOnly = false;
  let game = openWorlds.get(id);
  if (!game) {
    game = {w, draft: ''};
    openWorlds.set(id, game);
  }
  current = game;
  loadRecovered(game);
  loadSavedNoteRecovery(game);
  game.resumeOnly ||= resumeOnly || isLinkedSave(w);
  if (game.busy) return render();
  game.busy = true;
  game.loading = true;
  game.error = '';
  render();
  try {
    const requireTransferKey = stored => {
      if(expectedRestoreKey && stored!==expectedRestoreKey){
        game.identityChanged=true;
        game.data=null;
        game.deleted=false;
        throw Error('The device link changed while opening this transfer. Return to Worlds and open the transfer file again. Nothing was restarted.');
      }
    };
    if(game.key) await withCampaignKey(id,()=>{
      requireCurrentKey(game);
      requireTransferKey(game.key);
    });
    if (!game.key) {
      // A transfer points at a particular server save, never a new campaign.
      const identity = await readKey(id,!game.resumeOnly);
      requireTransferKey(identity.key);
      game.key = identity.key;
      game.resumeOnly ||= identity.existing;
      await withCampaignKey(id,()=>{
        requireCurrentKey(game);
        // Do not hide or destroy older text if the browser refuses preservation.
        try {collectOlderSavedNote(game);delete game.savedRecoveryUnstored;} catch {game.savedRecoveryUnstored=true;game.recoveryUnstored=true;}
      });
      collectOlderText(game);
      try {
        const savedDraft = JSON.parse(sessionStorage.getItem(draftName(id)));
        if (savedDraft?.key === game.key && typeof savedDraft.text === 'string') {
          setDraft(game, savedDraft.text);
        } else if (savedDraft?.key===game.key) {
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
        } else if (saved?.key===game.key) {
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
    // Recheck the marker under the shared key lock, even if an old tab still shows
    // the button. A confirmed save can only resume. The explicit fallback opens
    // the same key, so a delayed original request cannot create a duplicate.
    const finish = finishOpening && game.missingCampaign && !game.pending &&
      await withCampaignKey(id,()=>unfinishedOpening(game));
    const resume = game.resumeOnly && !finish;
    // Ordinary retries first check whether the original request committed.
    game.resumeOnly = true;
    await withCampaignKey(id,()=>{requireCurrentKey(game);rememberSelectedCard(game);});
    const {status, result} = await api('/api/campaign', {world: w.serverId ?? id, key: game.key, custom: w.custom, resumeOnly:resume});
    // Never mark a different device link confirmed, accept a stale response or
    // replay an older pending message if the link changed during this request.
    await withCampaignKey(id,()=>requireCurrentKey(game));
    if (status !== 200) {
      if (status === 410 && result.deleted) markDeletedCampaign(game);
      if (status === 404 && resume) {
        if (result.missingCampaign === true) {
          markMissingCampaign(game, game.pending);
          return;
        }
        throw Error('Could not find that saved playthrough. Nothing was restarted. Check that you are on the right game link and retry.');
      }
      throw Error(result.error);
    }
    await confirmOpening(game);
    game.deleted = false;
    game.missingCampaign = false;
    game.data = result;
    if (game.pending) await submit(game, game.pending);
    if (game.data) { rememberSelectedCard(game); await rememberRecent(game); }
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
const renderedSearchResults = new WeakMap();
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

// Keep the reader at the same panel when a pending reply refreshes the sidebar.
function rememberMenuPosition(tools) {
  if (!tools || !tools.getClientRects().length) return () => {};
  const active = tools.contains(document.activeElement) ? document.activeElement : null;
  const panelKey = active?.closest('[data-panel]')?.dataset.panel;
  const visibleTop = menu => Math.max(menu.getBoundingClientRect().top,
    menu.classList.contains('menu-open') ? menu.querySelector('.tools-heading').getBoundingClientRect().bottom : -Infinity);
  const top = visibleTop(tools);
  const activeBox = active?.getBoundingClientRect();
  const focusWasVisible = activeBox && activeBox.bottom > top && activeBox.top < tools.getBoundingClientRect().bottom;
  const scroll = tools.scrollTop;
  const panel = [...tools.querySelectorAll('[data-panel]')].find(el =>
    el.getBoundingClientRect().bottom > top);
  const offset = panel ? panel.getBoundingClientRect().top - top : 0;
  const anchorKey = panel?.dataset.panel;
  return () => {
    const next = $('game-tools');
    if (!next?.getClientRects().length) return;
    if (active && !active.isConnected) {
      const section = panelKey && next.querySelector(`[data-panel="${panelKey}"]`);
      // Never revive a deletion confirmation or backup passphrase after a refresh.
      const target = active.id && !['confirm-delete','backup-passphrase'].includes(active.id)
        ? document.getElementById(active.id) : null;
      const action = active.dataset.command || active.dataset.tech;
      const match = action && section && [...section.querySelectorAll('button')].find(
        el => (el.dataset.command || el.dataset.tech) === action);
      const candidate = target || match || section?.querySelector('summary');
      const fallback = section?.querySelector('summary') || $('close-menu');
      const focus = candidate && !candidate.disabled && candidate.getClientRects().length ? candidate : fallback;
      if (focus?.getClientRects().length) focus.focus({preventScroll:true});
    }
    const anchor = anchorKey && next.querySelector(`[data-panel="${anchorKey}"]`);
    next.scrollTop = scroll;
    if (anchor) next.scrollTop += anchor.getBoundingClientRect().top - visibleTop(next) - offset;
    if (focusWasVisible) revealMenuFocus(next);
  };
}

// A focused control must not disappear behind the sticky mobile header.
function revealMenuFocus(tools) {
  const active = document.activeElement;
  if (!tools.classList.contains('menu-open') || !tools.contains(active) ||
      active.closest('.tools-heading')) return;
  const top = tools.querySelector('.tools-heading').getBoundingClientRect().bottom;
  const box = active.getBoundingClientRect();
  if (box.top < top + 4) tools.scrollTop += box.top - top - 4;
}

// A story reply can arrive while the player edits notes, searches the story,
// or changes a reading setting.
function paintGameTools(tools, nextTools) {
  const key = ['notes', 'reading', 'story-search'].find(name =>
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
  const oldActions=story.querySelector('#story-actions');
  const newActions=fresh.content.querySelector('#story-actions');
  const oldChoices=[...(oldActions?.querySelectorAll('.pick') ?? [])];
  const newChoices=[...(newActions?.querySelectorAll('.pick') ?? [])];
  // Don't jump back to the first action while a read-only reply or retry is
  // pending. Only a changed set of choices should start at the top.
  const keepActions=oldActions && newActions && oldChoices.length===newChoices.length &&
    oldChoices.every((b,i)=>b.dataset.v===newChoices[i].dataset.v && b.textContent===newChoices[i].textContent);
  if(keepActions)oldChoices.forEach((b,i)=>{if(b.disabled!==newChoices[i].disabled)b.disabled=newChoices[i].disabled;});
  for (const part of [...story.children]) if (part!==feed && part!==composer && !(keepActions && part===oldActions)) part.remove();
  let afterFeed=false;
  for (const part of [...next.parentElement.children]) {
    if (part===next) break;
    if (part===nextFeed) { afterFeed=true; continue; }
    if(keepActions && part===newActions)continue;
    (afterFeed ? (keepActions ? oldActions : composer) : feed).before(part);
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
function updateActionScrollHint() {
  const list=$('action-choices'), hint=$('actions-scroll-hint');
  if(!list || !hint)return;
  const remaining=list.scrollHeight-list.clientHeight-list.scrollTop;
  hint.hidden=list.scrollHeight<=list.clientHeight+2;
  hint.textContent=remaining>2?'Scroll for more':'Scroll up for earlier actions';
}
window.addEventListener('resize',updateActionScrollHint);
function composerField(game) {
  const field = $('msg');
  return field && composerOwners.get(field.closest('.composer')) === game ? field : null;
}
// Storage denial must not erase the live composer or silently imply that
// a draft/retry receipt will survive a reload. Keep this warning local to
// this playthrough and only announce it when its wording actually changes.
function composerStorageMessage(game) {
  const notices=[];
  if(game.draftStorageProblem==='write')
    notices.push('Your latest draft could not be saved in this tab. Copy or download it before reloading.');
  if(game.draftStorageProblem==='remove')
    notices.push('The browser could not clear an older saved draft. It may reappear after reload.');
  if(game.pendingStorageProblem==='write')
    notices.push('Retry information could not be saved. Keep this tab open until the message is confirmed.');
  if(game.pendingStorageProblem==='remove')
    notices.push('The browser could not clear an older retry record. Retrying it checks the original message.');
  return notices.join(' ');
}
function updateComposerStorage(game) {
  if(!composerField(game))return;
  const status=$('composer-storage-status'), actions=$('composer-storage-actions'), download=$('download-composer-text');
  if(!status||!actions||!download)return;
  const message=composerStorageMessage(game);
  if(status.textContent!==message)status.textContent=message;
  actions.hidden=!message;
  download.hidden=!(game.draft?.trim() || game.pending?.message?.trim());
}
// Keep the full typed or pasted draft. The request limit is checked before a
// receipt is created, and never disables checking a different pending message.
function updateComposerLimit(game) {
  const field = composerField(game), count = $('composer-length'), warning = $('composer-limit-warning'), sendButton = $('send');
  if (!field || !count || !warning || !sendButton) return;
  const length = field.value.trim().length;
  const over = length > storyMessageLimit;
  const label = length.toLocaleString('en-US') + ' / 2,500 characters';
  if (count.textContent !== label) count.textContent = label;
  const message = over ? 'Too long. Shorten to send. Your full draft is kept.' : '';
  if (warning.textContent !== message) warning.textContent = message;
  field.setAttribute('aria-invalid', String(over));
  count.classList.toggle('over-limit', over);
  sendButton.disabled = Boolean(game.busy || (!game.pending && over));
}
function setDraft(game, value) {
  game.draft = value;
  if (game.key) {
    try {
      if (value) sessionStorage.setItem(draftName(game.w.id), JSON.stringify({key: game.key, text: value}));
      else sessionStorage.removeItem(draftName(game.w.id));
      delete game.draftStorageProblem;
    } catch { game.draftStorageProblem=value?'write':'remove'; }
  }
  const field = composerField(game);
  if (field && field.value !== value) field.value = value;
  updateComposerStorage(game);
  updateComposerLimit(game);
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
      (game.deleted ? '<button id="start-after-delete" class="btn">Start a fresh playthrough</button>' :
      game.identityChanged ? (/^[a-f0-9]{64}$/.test(readDevice(keyName(w.id))) ? '<button id="open-current-save" class="btn">Open current playthrough</button>' : '') :
      '<button id="reload" class="btn">Retry loading</button>')}${archive(w.id)}</div>`;
    if (!busy && !game.deleted) {
      const unsent = [game.draft, ...(game.rejected ?? [])].filter(text => text?.trim());
      const awaiting = pending?.message.trim() ? pending.message : '';
      const privateNote = game.unsavedNote ?? (game.identityChanged ? game.noteCache : '');
      const copyField = (label, text) => `<textarea aria-label="${label}" readonly>
${esc(text)}</textarea>`;
      if (unsent.length || awaiting || privateNote) $('story-heading').parentElement.insertAdjacentHTML('beforeend', `<div class="panel draft-recovery">
        ${unsent.length ? '<p>Your unsent text is kept in this tab. You can copy it while the save is unavailable.</p>' +
          unsent.map(text => copyField('Unsent text', text)).join('') : ''}
        ${awaiting ? (game.identityChanged
          ? '<p>This message belongs to the earlier playthrough. It may already be saved there. It will not be sent again using the current link. Copy it here before opening the current card.</p>'
          : '<p>This message may already be saved. Retry loading to check it. You can copy it here too.</p>') +
          copyField('Message awaiting confirmation', awaiting) : ''}
        ${privateNote ? '<p>This private note is the copy from this tab, not the replacement playthrough. Copy it before leaving.</p>'+copyField('Private note',privateNote) : ''}
      </div>`);
    }
    if(!busy&&game.recovered?.length){$('story-heading').parentElement.insertAdjacentHTML('beforeend',recoveredPanel(game,true));bindRecovered(game);}
    if (game.missingCampaign && !busy) $('reload')?.insertAdjacentHTML('afterend',
      (unfinishedOpening(game) ? ' <button type="button" id="finish-opening" class="btn pri">Finish starting this game</button>' : '') +
      ' <button type="button" id="start-without-save" class="btn">Start a separate playthrough</button>');
    if ($('finish-opening')) $('finish-opening').onclick = () => play(w.id,true,true);
    bindArchive(w.id);
    if ($('start-without-save')) $('start-without-save').onclick = async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try { await launchSeparately(game, 'restart'); }
      finally { button.disabled = false; }
    };
    if ($('reload')) $('reload').onclick = () => play(w.id);
    if ($('open-current-save')) $('open-current-save').onclick = () => {
      if(current!==game || game.busy)return;
      if(openWorlds.get(w.id)===game)keepOlderCachedText(game);
      play(w.id,true);
    };
    if ($('start-after-delete')) $('start-after-delete').onclick = async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        if (isLinkedSave(w) || game.recoveryUnstored && !persistRecovered(game)) return await launchSeparately(game,'restart');
        const cleared = await clearDeletedLocalKey(game);
        if (current !== game) return;
        if (!cleared) return await launchSeparately(game,'restart');
        delete game.unsavedNote;
        delete game.noteCache;
        delete game.noteSaveError;
        delete game.noteWrite;
        delete game.noteConflict;
        game.noteDraftLoaded=false;
        clearDeletedDraftSources(game); game.draft=''; game.rejected=[]; game.pending=null; game.key = null; game.openConfirmed = false; game.resumeOnly = false; game.deleted = false;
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
  let share = publicWorldLink(w.serverId ?? w.id);
  const customShare = !share && w.custom;
  const restoreMenuPosition=rememberMenuPosition(composerField(game) ? $('game-tools') : null);
  const restoreFeedScroll=paintStory(game, `<div class="game"><section class="story"><div class="head">
    <button id="back" class="btn" aria-label="Back to worlds">←</button>
    <div class="story-title"><h1 id="story-heading" class="navigation-heading" tabindex="-1"><b>${esc(w.title)}</b></h1><div class="sub">${esc(w.genre)} · ${esc(s.location)} · Turn ${s.turn}</div></div>
    <button type="button" class="btn menu-toggle" id="game-menu" aria-expanded="${game.menuOpen ? 'true' : 'false'}" aria-controls="game-tools">Game menu</button></div>
    <div id="feed" class="feed" role="log" aria-label="Story transcript" tabindex="0">${turns.map(t => `<div class="turn ${t.who === 'gm' ? 'gm' : 'you'}"><div class="who">${t.who === 'gm' ? 'Game Master' : 'You'}</div>${fmt(t.text)}</div>`).join('')}</div>
    ${data.launch && (data.launch==='restart'||rootVariantByType(data.launch)) ? `<div class="sug"><button type="button" class="btn pri" id="start-separate" ${busy || pending ? 'disabled' : ''}>${esc(rootVariantByType(data.launch)?.launchLabel ?? 'Start a separate run')}</button></div>` : ''}
    ${replay ? `<div class="sug"><button type="button" class="btn" id="replay-separate" ${busy || pending ? 'disabled' : ''}>Replay as a separate game</button><span class="muted">Your finished story stays saved.</span></div>` : ''}
    ${director.storyUpdate ? '<p class="muted" id="story-update-notice">'+esc(director.storyUpdate)+'</p>' : ''}
    ${game.recovered?.length ? '<p class="muted" role="status" id="older-text-notice">Earlier text kept separately. Game menu → Recovered text.'+(game.recoveryUnstored?' Download it before reloading.':'')+'</p>' : ''}
    <section id="story-actions" class="story-actions" aria-labelledby="actions-label">
    <div class="actions-heading"><span id="actions-label">Suggested actions · ${director.options.length}</span><span class="muted" id="action-mode-hint"></span><span id="actions-scroll-hint" aria-hidden="true" hidden>Scroll for more</span></div>
    <div class="sug" id="action-choices">${director.options.map(x => `<button type="button" class="pick" ${busy || pending ? 'disabled' : ''} data-v="${esc(x)}" aria-label="${esc(x)}" ${choiceCosts[x]?'aria-description="'+esc(choiceCosts[x])+'"':''}>${esc(choiceLabel(x))}</button>`).join('')}</div></section>
    <div class="composer"><div class="composer-status">${message}${pending ? '<p class="muted pending-preview">Waiting for confirmation: “'+esc(pending.message.slice(0,120))+(pending.message.length>120?'…':'')+'”. '+(busy?'You can write your next draft now.':'Retry send checks this earlier message only. Your next draft stays here.')+'</p>' : ''}<p class="choice-notice muted" id="choice-notice" role="status"></p><p id="composer-storage-status" role="status" class="composer-storage-status">${esc(composerStorageMessage(game))}</p><div id="composer-storage-actions" class="composer-storage-actions" ${composerStorageMessage(game)?'':'hidden'}><button type="button" class="btn" id="retry-composer-storage">Try saving text again</button> <button type="button" class="btn" id="download-composer-text" ${game.draft?.trim()||game.pending?.message?.trim()?'':'hidden'}>Download text</button></div></div><textarea id="msg" aria-label="Your message" aria-describedby="composer-length composer-limit-warning" aria-invalid="false" ${game.loading ? 'disabled' : ''} placeholder="What do you do or say?" autocomplete="off">\n${esc(game.draft)}</textarea>
    <div class="composer-limit"><span id="composer-length"></span><span id="composer-limit-warning" role="status"></span></div>
    <div class="cbar"><button class="btn quick" data-v="Show me my stats" ${busy || pending ? 'disabled' : ''}>Stats</button>
    <button class="btn quick" data-v="What should I do next?" ${busy || pending ? 'disabled' : ''}>Advice</button>
    <button type="button" id="clear-msg" class="btn clear-msg" aria-label="Clear message">Clear</button>
    <button id="send" class="btn pri send" ${busy ? 'disabled' : ''}>${busy ? 'Working…' : pending ? 'Retry send' : 'Send'}</button></div>
    <div class="rejected-draft">${game.rejected?.length ? '<button type="button" id="restore-draft" class="btn">Restore unsent text ('+game.rejected.length+')</button>' : ''}</div></div>
    <div class="composer-hint">Enter to send · Shift + Enter for a new line</div>
    </section><aside id="game-tools" class="side game-tools${game.menuOpen ? ' menu-open' : ''}"><div class="tools-heading"><h2 id="game-menu-title">Game menu</h2><button class="btn close-menu" type="button" id="close-menu">Close</button></div>
    ${artBanner(w)}
    ${recoveredPanel(game)}
    ${director.playerGuide ? `<details class="panel" data-panel="player-guide"${game.panels?.['player-guide'] ? ' open' : ''}><summary>How to play</summary>
      <p>Type what you want to do or say. One action at a time. The game understands many natural phrases, but not every possible action.</p>
      <p class="muted">${director.playerGuide.complete?'This adventure is complete. Review your story, or replay separately.':'Current scene: '+esc(director.playerGuide.current)+'. Suggested actions are choices, not things the game has done for you.'}</p>
      <p class="muted" id="player-guide-draft-info">Tap an example to fill the message box. It never sends automatically, and your existing draft stays safe.</p>
      <ul class="location-list">${[director.playerGuide.next,director.playerGuide.travel,...director.playerGuide.examples].filter(Boolean).map(cmd=>'<li><button type="button" class="btn" data-guide-draft="'+esc(cmd)+'" aria-describedby="player-guide-draft-info" '+(busy||pending?'disabled':'')+'>Fill: '+esc(cmd)+'</button></li>').join('')}</ul>
      ${director.playerGuide.actor?'<p><b>Talking and memory</b></p><p class="muted">Try “Tell '+esc(director.playerGuide.actor)+' my name is Arin”. Use your own name. Later, try “Ask '+esc(director.playerGuide.actor)+' what my name is”.</p>':''}
      <p class="muted">Reviewing clues, stats and inventory does not spend time. New investigations, travel, choices and some conversations can.</p>
    </details>` : ''}
    <details class="panel" data-panel="character"${game.panels?.character ? ' open' : ''}><summary>Character</summary>
    ${Object.entries({Realm: s.progression.realm, Level: s.progression.level, ...(s.hunterRank ? {'Public rank':s.hunterRank.registered,'Verified rank':s.hunterRank.verified} : {}), HP: a.hp + '/' + a.hpMax, Energy: a.energy + '/' + a.energyMax,
      Qi: a.qi + '/' + a.qiMax, XP: a.xp, Gold: a.gold, ...(actionTraining(s)?{'Training record':actionTraining(s)}:{}), Reputation: a.reputation, ...(s.spiritRoot ? {Root: s.spiritRoot.confirmed ? s.spiritRoot.elements.join(' and ') + ' · ' + s.spiritRoot.grade + ' Grade · ' + s.spiritRoot.kind : 'Not confirmed'} : {})}).map(([label, value]) => `<div class="kv"><span>${label}</span><b>${esc(value)}</b></div>`).join('')}
    </details><details class="panel" data-panel="relationships"${game.panels?.relationships ? ' open' : ''}><summary>Relationships</summary>
      <p class="muted">Recorded game scores. These are not percentages or promises of loyalty.</p>
      ${director.relationships?.trust?.length ? '<h3>Trust</h3><ul class="journal">'+director.relationships.trust.map(r=>'<li>'+esc(r.name)+' — Trust: '+esc(r.trust)+'</li>').join('')+'</ul>' : '<p>No visible trust scores yet.</p>'}
      ${director.relationships?.standing?.length ? '<h3>Faction standing</h3><ul class="journal">'+director.relationships.standing.map(r=>'<li>'+esc(r.name)+' — Standing: '+esc(r.standing)+'</li>').join('')+'</ul>' : '<p>No visible faction standing changes yet.</p>'}
      <p class="muted">Ask “Show my relationships” or ask how much a character trusts you. Reviewing scores costs no turn.</p>
    </details><details class="panel" data-panel="inventory"${game.panels?.inventory ? ' open' : ''}><summary>Inventory</summary>
      <p class="muted">Items and evidence records you carry. The Journal lists discovered clues separately.</p>
      ${inventoryEntries(s).length ? '<ul class="journal">'+inventoryEntries(s).map(item=>'<li>'+esc(inventoryLine(item))+'</li>').join('')+'</ul>' : '<p>Your inventory is empty.</p>'}
      <p class="muted">Ask “Do I have a key?” using an item’s name, or “What is in my bag?” No turn is spent.</p>
    </details>${director.supplies ? `<details class="panel" data-panel="supplies"${game.panels?.supplies ? ' open' : ''}><summary>${esc(director.supplies.title)}</summary>
      <p>${esc(director.supplies.description)}</p>
      <div class="kv"><span>Gold</span><b>${esc(director.supplies.balance)}</b></div><div class="kv"><span>Willow Balm</span><b>${esc(director.supplies.quantity)}</b></div>
      <p id="supply-buy-info">${esc(director.supplies.buy.blockedBy ?? (director.supplies.price+' gold for one dose.'))}</p>
      <button type="button" class="btn technique-action" data-command="${esc(director.supplies.buy.command)}" aria-describedby="supply-buy-info" ${busy || pending || director.supplies.buy.blockedBy ? 'disabled' : ''}>Buy Willow Balm</button>
      <p id="supply-use-info">${esc(director.supplies.use.blockedBy ?? ('Recover '+director.supplies.recovery+' HP now.'))}</p>
      <button type="button" class="btn technique-action" data-command="${esc(director.supplies.use.command)}" aria-describedby="supply-use-info" ${busy || pending || director.supplies.use.blockedBy ? 'disabled' : ''}>Use Willow Balm</button>
      ${director.supplies.qiPill ? `<h3>Qi Recovery Pill</h3><p>${esc(director.supplies.qiPill.description)}</p>
      <div class="kv"><span>Qi Recovery Pills carried</span><b>${esc(director.supplies.qiPill.quantity)}</b></div>
      <p id="pill-buy-info">${esc(director.supplies.qiPill.buy.blockedBy ?? (director.supplies.qiPill.price+' gold for one pill.'))}</p>
      <button type="button" class="btn technique-action" data-command="${esc(director.supplies.qiPill.buy.command)}" aria-describedby="pill-buy-info" ${busy || pending || director.supplies.qiPill.buy.blockedBy ? 'disabled' : ''}>Buy Qi Recovery Pill</button>
      <p id="pill-use-info">${esc(director.supplies.qiPill.use.blockedBy ?? ('Recover '+director.supplies.qiPill.recovery+' Qi now.'))}</p>
      <button type="button" class="btn technique-action" data-command="${esc(director.supplies.qiPill.use.command)}" aria-describedby="pill-use-info" ${busy || pending || director.supplies.qiPill.use.blockedBy ? 'disabled' : ''}>Use Qi Recovery Pill</button>` : ''}
    </details>` : ''}${s.cultivation ? `<details class="panel" data-panel="cultivation"${game.panels?.cultivation ? ' open' : ''}><summary>Realm and techniques</summary>
      <p>${esc(s.progression.realm)} · Level ${esc(s.cultivation.level)} · Power ${esc(s.cultivation.power)}${s.cultivation.shield ? ' · Shield ready' : ''}</p>
      ${s.cultivation.shieldInfo ? '<p class="muted" id="shield-status">'+(s.cultivation.shieldInfo.ready?'Training shield: 1 missed strike. '+(s.cultivation.shieldInfo.source?'Source: '+esc(s.cultivation.shieldInfo.source)+'.':'Original technique not recorded.')+' Shields do not stack.':'No training shield active.')+'</p>' : ''}
      <p class="muted">${s.cultivation.next ? 'Next: '+esc(s.cultivation.next.realm)+'. '+esc(s.cultivation.next.hint || '') : 'Highest playable stage reached. Techniques and story choices are still available. Earned XP still contributes to Power.'}</p>
      ${s.cultivation.trialOffer ? '<p class="muted">'+esc(s.cultivation.trialOffer.name)+' choice waiting. '+(s.cultivation.trialOffer.ready?'Postpone it to resume optional training without losing progress.':'Restore trial requirements or postpone it without losing progress.')+'</p>'+(!director.options.includes(s.cultivation.trialOffer.postpone)?'<button class="btn technique-action" data-command="'+esc(s.cultivation.trialOffer.postpone)+'" '+(busy||pending?'disabled':'')+'>Postpone the trial</button>':'') : ''}
      ${s.cultivation.healthBlockedBy && !s.cultivation.next ? '<p class="muted" id="health-block">'+esc(s.cultivation.healthBlockedBy)+'</p>' : ''}
      ${s.cultivation.healthBlockedBy && !s.cultivation.next ? '<button class="btn technique-action" data-command="Rest" '+(busy || pending ? 'disabled' : '')+'>Rest</button>' : ''}
      ${s.cultivation.next ? `<p class="muted" id="stage-requirements">Next stage requirements: XP ${esc(a.xp)}/${esc(s.cultivation.next.xpNeeded)} · Qi ${esc(a.qi)}/${esc(s.cultivation.next.qiNeeded)}</p>` : ''}
      ${s.cultivation.next ? `<p class="muted">This root gains ${esc(s.cultivation.training.gain)} Qi per cultivation turn for ${esc(s.cultivation.training.cost)} energy. Root grade is not your realm rank.</p>` : ''}
      ${s.cultivation.next ? `<button type="button" class="btn technique-action" data-command="Compare safe training plans" ${busy || pending ? 'disabled' : ''}>Compare safe training plans</button><p class="muted">Compare ordinary training with Still Breath and footwork. Read-only; nothing is queued.</p>` : ''}
      <p class="muted" id="root-comparison-hint">Ask “Compare spirit roots” or “Which root is best for healing?” to compare known paths without changing your root.</p>
      ${s.cultivation.next?.action && !(s.cultivation.next.ready && director.options.some(x=>x.startsWith('Take the Prism Trial ') || x==='Steady the practice seal')) ? `<button class="btn technique-action" data-command="${esc(s.cultivation.next.action)}" ${busy || pending ? 'disabled' : ''}>${esc(choiceLabel(s.cultivation.next.action))}</button>` : ''}
      ${s.cultivation.effigy?.focus && (s.cultivation.effigy.here || s.cultivation.effigy.focus.ready) ? `<div class="technique"><b>Sparring focus</b>
        <p class="muted" id="focus-info">${s.cultivation.effigy.focus.ready?'Ready · 1 roll. '+(s.cultivation.effigy.focus.source?'Source: '+esc(s.cultivation.effigy.focus.source)+'.':'Original source not recorded.')+' Next sparring roll needs a result 3 points lower. Used on hit or miss.':'2 energy · one turn · no Qi or XP. Next sparring roll needs a result 3 points lower.'}${s.cultivation.effigy.focus.blockedBy?' '+esc(s.cultivation.effigy.focus.blockedBy):''}</p>
        <button type="button" class="btn technique-action" data-command="${esc(s.cultivation.effigy.focus.action)}" aria-describedby="focus-info" ${busy || pending || s.cultivation.effigy.focus.blockedBy ? 'disabled' : ''}>Practice measured steps</button></div>` : ''}
      ${s.cultivation.effigy?.here ? `<div class="technique"><b>Ordinary sparring</b>
        <p class="muted" id="ordinary-sparring-info">${esc(s.cultivation.effigy.energy)} energy · no Qi${s.cultivation.effigy.ordinarySparring ? ' · '+esc(s.cultivation.effigy.ordinarySparring.chance)+'% chance of '+esc(s.cultivation.effigy.ordinarySparring.xp)+' XP. '+(s.cultivation.effigy.ordinarySparring.shieldReady?'Shield catches a miss and is used.':'A miss can cost '+esc(s.cultivation.effigy.ordinarySparring.riskHp)+' HP.')+(s.cultivation.effigy.ordinarySparring.blockedBy?' '+esc(s.cultivation.effigy.ordinarySparring.blockedBy):'') : ''}</p>
        <button class="btn technique-action" data-command="Spar with the training effigy" aria-describedby="ordinary-sparring-info" ${busy || pending || !s.cultivation.effigy.ready ? 'disabled' : ''}>Spar with the training effigy</button></div>` : ''}
      ${s.cultivation.effigy?.here && s.cultivation.effigy.qiSparring ? `<div class="technique"><b>Qi-guided sparring</b>
        <p class="muted" id="qi-sparring-info">${esc(s.cultivation.effigy.qiSparring.qi)} Qi · ${esc(s.cultivation.effigy.qiSparring.energy)} energy · ${esc(s.cultivation.effigy.qiSparring.chance)}% chance of ${esc(s.cultivation.effigy.qiSparring.xp)} XP. ${s.cultivation.effigy.qiSparring.shieldReady?'Shield catches a miss and is used.':'A miss can cost '+esc(s.cultivation.effigy.qiSparring.riskHp ?? s.cultivation.effigy.qiSparring.injury)+' HP.'}${s.cultivation.effigy.qiSparring.blockedBy?' '+esc(s.cultivation.effigy.qiSparring.blockedBy):''}</p>
        <button class="btn technique-action" type="button" data-command="${esc(s.cultivation.effigy.qiSparring.action)}" aria-describedby="qi-sparring-info" ${busy || pending || s.cultivation.effigy.qiSparring.blockedBy ? 'disabled' : ''}>Spar with Qi</button></div>` : ''}
      ${s.cultivation.effigy?.here && s.cultivation.next ? `<p class="muted" id="footwork-info">1 XP · ${esc(s.cultivation.effigy.footworkEnergy)} energy · no Qi or injury risk.${s.cultivation.effigy.footworkBlockedBy ? ' '+esc(s.cultivation.effigy.footworkBlockedBy) : ''}</p>
        <button class="btn technique-action" data-command="Practice footwork" aria-describedby="footwork-info" ${busy || pending || s.cultivation.effigy.footworkBlockedBy ? 'disabled' : ''}>Practice footwork</button>` : ''}
      ${s.cultivation.training.canBatch ? `<p class="muted">Train in one session at the usual cost. Stop at your next stage, a trial or low energy.</p><button class="btn technique-action" data-command="Train to the next stage" ${busy || pending ? 'disabled' : ''}>Train to the next stage</button>` : ''}
      ${s.cultivation.techniques.map((t,i)=>`<div class="technique"><b>${esc(t.name)}</b><p>${esc(t.description)} <span class="muted">${esc(t.mastery)}${t.unlocked ? ' · '+esc(t.uses)+'/6 uses' : ''}</span></p>
        ${t.masteryHint ? `<p class="muted">${esc(t.masteryHint)}</p>` : ''}
        ${t.unlocked && t.uses<6 ? `<button type="button" class="btn technique-action" data-command="Mastery plan for ${esc(t.name)}" ${busy || pending ? 'disabled' : ''}>Mastery plan for ${esc(t.name)}</button>` : ''}
        ${t.unlocked ? `<button class="btn technique-action" data-tech="${esc(t.name)}" ${t.blockedBy ? 'aria-describedby="technique-block-'+i+'"' : ''} ${busy || pending || t.blockedBy ? 'disabled' : ''}>Use ${esc(t.name)}</button> <span class="muted">${esc(t.qi)} Qi · ${esc(t.energy)} energy</span>${t.blockedBy ? '<p class="muted" id="technique-block-'+i+'">'+fmt(t.blockedBy)+'</p>' : ''}` : '<span class="muted">Unlocks at '+esc(t.opensAt)+'</span>'}</div>`).join('')}
    </details>${s.cultivation.roadmap ? `<details class="panel" data-panel="realm-map"${game.panels?.['realm-map'] ? ' open' : ''}><summary>Cultivation path</summary>
      <p>${esc(s.cultivation.level)}/12 stages reached. Each advancement grants 5 maximum HP, carries XP forward and resets Qi.</p>
      <ol class="journal realm-map">${s.cultivation.roadmap.map(r=>`<li><b>${esc(r.name)}</b> — ${esc(r.reached)}/3 stages reached${r.current ? ' · Current realm' : ''}
        ${r.entryTrial ? '<p class="muted">Entry: '+esc(r.entryTrial)+(r.entryCleared?' · Passed.':r.storyReady?' · Story requirement met.':'. '+esc(r.requirement))+'</p>' : ''}</li>`).join('')}</ol>
      <p class="muted">${s.cultivation.next ? 'Next: '+esc(s.cultivation.next.realm)+'. '+esc(s.cultivation.next.hint) : 'Highest playable stage reached.'}</p>
    </details>` : ''}` : ''}
    ${director.navigation ? `<details class="panel" data-panel="locations"${game.panels?.locations ? ' open' : ''}><summary>Locations</summary>
      <p><b>You are here:</b> ${esc(director.navigation.current)}</p>
      ${director.navigation.previous ? '<p class="muted">Previous stop: '+esc(director.navigation.previous)+'</p>' : ''}
      <div id="local-contacts"><h3>${s.ending ? 'People in your last scene' : 'People here'}</h3>
      ${director.peopleHere?.length ? '<ul class="journal">'+director.peopleHere.map(p=>'<li class="contact-art">'+portrait(w,p)+'<span><b>'+esc(p.name)+'</b>'+(p.role?'<br><span class="muted">'+esc(p.role)+'</span>':'')+(portraitFlavor[portraitId(w,p)]?'<br><span class="muted contact-description">'+esc(portraitFlavor[portraitId(w,p)])+'</span>':'')+'</span></li>').join('')+'</ul>' : '<p class="muted">No named contacts here.</p>'}
      </div>
      <p class="muted">Travel takes one turn. Viewing this list is free.</p>
      <ul class="location-list">${director.navigation.destinations.map((dest,i)=>`<li><button type="button" class="btn technique-action" data-command="${esc(dest.command)}" ${dest.blockedBy?'aria-describedby="location-block-'+i+'"':''} ${busy || pending || dest.blockedBy ? 'disabled' : ''}>${esc('Go to '+dest.name)}</button>${dest.blockedBy ? '<p class="muted" id="location-block-'+i+'">'+esc(dest.blockedBy)+'</p>' : ''}</li>`).join('')}</ul>
      ${director.navigation.destinations.length ? '' : '<p class="muted">No other places are available yet.</p>'}
    </details>` : ''}
    <details class="panel" data-panel="story"${game.panels?.story ? ' open' : ''}><summary>Story & objective</summary>
      <p class="muted">${esc(w.premise)}</p>${director.goalProgress ? `<p><b>Chapter goal:</b> ${esc(director.goalProgress.chapter)}.</p><p>${esc(director.goalProgress.status)} · ${esc(director.goalProgress.found)}/${esc(director.goalProgress.total)} clues</p><p><b>Personal aim:</b> ${esc(director.goalProgress.personal)}.</p><p class="muted">${esc(director.goalProgress.note)}</p>` : ''}${director.countdown ? `<p class="muted">${esc(director.countdown)}</p>` : ''}${director.storyTiming ? `<p id="story-time" class="muted"><b>${esc(director.storyTiming.label)}:</b> ${esc(director.storyTiming.text)}</p>` : ''}${director.storyUpdate ? '<p class="muted">Saved objective:</p>' : ''}<p>${esc(s.quests.find(q => q.status === 'active')?.description || (s.ending ? 'Ending: ' + s.ending.title : 'Available chapter complete.'))}</p>
    </details>${director.sideQuest ? `<details class="panel" data-panel="signal"${game.panels?.signal ? ' open' : ''}><summary>${esc(director.sideQuest.title)}</summary>
      <p>${esc(director.sideQuest.summary)}</p>
      ${director.sideQuest.findings.length ? '<ul class="journal">'+director.sideQuest.findings.map(line=>'<li>'+esc(line)+'</li>').join('')+'</ul>' : ''}
      ${director.sideQuest.options.map(command=>`<button type="button" class="btn technique-action" data-command="${esc(command)}" ${busy || pending ? 'disabled' : ''}>${esc(command)}</button>`).join(' ')}
    </details>` : ''}${director.lanternLesson ? `<details class="panel" data-panel="lantern-lesson"${game.panels?.['lantern-lesson'] ? ' open' : ''}><summary>${esc(director.lanternLesson.title)}</summary>
      <p>${esc(director.lanternLesson.summary)}</p>
      ${director.lanternLesson.options.map(command=>`<button type="button" class="btn technique-action" data-command="${esc(command)}" ${busy || pending ? 'disabled' : ''}>${esc(command)}</button>`).join(' ')}
    </details>` : ''}${director.jaeBooks ? `<details class="panel" data-panel="jae-books"${game.panels?.['jae-books'] ? ' open' : ''}><summary>${esc(director.jaeBooks.title)}</summary>
      <p>${esc(director.jaeBooks.summary)}</p>
      ${director.jaeBooks.options.map(command=>`<button type="button" class="btn technique-action" data-command="${esc(command)}" ${busy || pending ? 'disabled' : ''}>${esc(command)}</button>`).join(' ')}
    </details>` : ''}${director.towerSearch ? `<details class="panel" data-panel="tower-search"${game.panels?.['tower-search'] ? ' open' : ''}><summary>${esc(director.towerSearch.title)}</summary>
      <p>${esc(director.towerSearch.summary)}</p>
      ${[...(director.towerSearch.options??[]),...(director.towerSearch.reviewCommand?[director.towerSearch.reviewCommand]:[])].map(command=>`<button type="button" class="btn technique-action" data-command="${esc(command)}" ${busy || pending ? 'disabled' : ''}>${esc(command)}</button>`).join(' ')}
    </details>` : ''}<details class="panel" data-panel="journal"${game.panels?.journal ? ' open' : ''}><summary>Journal</summary>
      <p class="muted">Evidence discovered in this campaign.</p>${director.storyUpdate ? '<p class="muted">'+esc(director.storyUpdate)+'</p>' : ''}${evidence.length ? '<ol class="journal">' + evidence.map((c,i) => '<li>' + (director.evidenceRecords?.[i]?.title ? '<b>'+esc(director.evidenceRecords[i].title)+'</b><br>' : '') + esc(c) + '</li>').join('') + '</ol>' : '<p>No evidence yet.</p>'}${director.evidenceRecords?.length ? '<p class="muted">In the story, ask “Review clue 1” or use a clue’s title to read it again without spending a turn.</p>' : ''}
      ${side ? `<h3>${esc(side.title)}</h3><p>${esc(side.summary)}</p>
        ${side.findings.length ? '<ul class="journal">'+side.findings.map(line=>'<li>'+esc(line)+'</li>').join('')+'</ul>' : '<p>No side story clues yet.</p>'}` : ''}
      ${director.lanternLesson?.completed ? '<h3>'+esc(director.lanternLesson.title)+'</h3><p>'+esc(director.lanternLesson.summary)+'</p>' : ''}
      ${director.jaeBooks?.completed ? '<h3>'+esc(director.jaeBooks.title)+'</h3><p>'+esc(director.jaeBooks.summary)+'</p>' : ''}
      ${director.towerSearch?.completed ? '<h3>'+esc(director.towerSearch.title)+'</h3><p>'+esc(director.towerSearch.summary)+'</p>' : ''}
      ${s.chapterThree?.traceTechnique ? '<h3>Seal impression</h3><p>Traced with '+esc(s.chapterThree.traceTechnique)+'.</p>' : ''}
      ${s.chapterFour?.ending ? '<h3>Training-hall decision</h3><p>'+esc(s.chapterFour.ending.title)+'</p>' : ''}
      ${s.chapterFive?.ending ? '<h3>Qualification decision</h3><p>'+esc(s.chapterFive.ending.title)+'</p>' : ''}
      ${s.chapterFive?.lesson ? '<h3>Supervised practice</h3><p>'+esc(s.chapterFive.lesson.summary)+'</p>' : ''}
      ${s.chapterFive?.followup ? '<h3>Practice follow-up</h3><p>'+esc(s.chapterFive.followup.summary)+'</p>' : ''}
      ${s.chapterSix?.ending ? '<h3>Spring allocation</h3><p>'+esc(s.chapterSix.ending.title)+' — '+esc(s.chapterSix.ending.summary)+'</p>' : ''}
      ${guildAffiliation(s) ? '<h3>Guild affiliation</h3><p>'+esc(guildAffiliation(s))+'</p>' : ''}
      ${director.gateRecord ? '<h3>Summoning gate</h3><p>'+esc(director.gateRecord.gate)+'</p><p>'+esc(director.gateRecord.heroes)+'</p><p>'+esc(director.gateRecord.home)+'</p><p class="muted">Ask “Can I go home?” or “Did the heroes return home?”</p>' : ''}
      ${actionTraining(s) ? '<h3>Training record</h3><p>'+esc(actionTraining(s))+'</p>' : ''}
      ${director.hunterCase ? '<h3>Hunter case record</h3><p>'+esc(director.hunterCase.duel)+'</p><p>'+esc(director.hunterCase.council)+'</p><p>'+esc(director.hunterCase.tower)+'</p><p>'+esc(director.hunterCase.copy)+'</p><p class="muted">Ask “Did I fight the duel?” or “Can I climb the tower?”</p>' : ''}
      ${director.courtStatus ? '<h3>Court case record</h3><p>'+esc(director.courtStatus.hearing)+'</p><p>'+esc(director.courtStatus.witness)+'</p>'+(director.courtStatus.copy?'<p>'+esc(director.courtStatus.copy)+'</p>':'')+'<p class="muted">Ask “Did Odile testify?” or “Has the hearing started?” to review this record without spending time.</p>' : ''}
      ${courtWitness(s) ? '<h3>Court witness</h3><p>'+esc(courtWitness(s))+'</p>' : ''}
      ${shopStock(s) ? '<h3>Shop stock</h3><p>'+esc(shopStock(s))+'</p>' : ''}
      ${s.shopTasting ? '<h3>Tasting round</h3><p>'+esc(s.shopTasting.summary)+'</p>' : ''}
      ${s.farmPreparation ? '<h3>Spring preparation</h3><p>'+esc(s.farmPreparation.summary)+'</p>' : ''}
      ${s.afterfallSalvage ? '<h3>Gate salvage</h3><p>'+esc(s.afterfallSalvage.summary)+'</p>' : ''}
      ${s.lanternServiceResult ? '<h3>Festival serving record</h3><p>'+esc(s.lanternServiceResult.summary)+'</p>' : s.lanternServingPlan ? '<h3>Festival serving plan</h3><p>'+esc(s.lanternServingPlan==='gift'?'One bowl reserved for the lantern lighter; nothing served yet.':'All forty bowls for service; nothing served yet.')+'</p>' : ''}
      ${guardianPlan(s) ? '<h3>Guardian plan</h3><p>'+esc(guardianPlan(s))+'</p>' : ''}
      ${director.guardianCase ? '<h3>Guardian case record</h3><p>'+esc(director.guardianCase.guardian)+'</p><p>'+esc(director.guardianCase.binding)+'</p><p>'+esc(director.guardianCase.culprit)+'</p>' : ''}
      ${director.romanceRecord ? '<h3>Relationship</h3><p>'+esc(director.romanceRecord.relationship)+'</p><h3>Letter case</h3><p>'+esc(director.romanceRecord.letters)+'</p><p>'+esc(director.romanceRecord.apology)+'</p><p class="muted">Ask “Did we go on the date?” or “Did the sender apologise?”</p>' : romanceRelationship(s) ? '<h3>Relationship</h3><p>'+esc(romanceRelationship(s))+'</p>' : ''}
      ${horrorPreparation(s) ? '<h3>Cellar preparation</h3><p>'+esc(horrorPreparation(s))+'</p>' : ''}
      ${mysteryWitnessPlan(s) ? '<h3>Witness plan</h3><p>'+esc(mysteryWitnessPlan(s))+'</p>' : ''}
      ${scifiEvidencePlan(s) ? '<h3>Evidence plan</h3><p>'+esc(scifiEvidencePlan(s))+'</p>' : ''}
      ${s.scifiWitnessPlan ? '<h3>Airlock witness</h3><p>'+esc(s.scifiWitnessPlan==='public'?(s.ending?'Witness spoke voluntarily.':'Public presentation consent recorded; no statement yet.'):(s.ending?'Name and statement not read aloud; original record retained.':'Private presentation agreement; original statement retained.'))+'</p>' : ''}
      ${fantasyTestimony(s) ? '<h3>Witness testimony</h3><p>'+esc(fantasyTestimony(s))+'</p>' : ''}
      ${pinePlan(s) ? '<h3>Mei’s flood plan</h3><p>'+esc(pinePlan(s))+'</p>' : ''}
      ${dexRetest(s) ? '<h3>Dex’s retest</h3><p>'+esc(dexRetest(s))+'</p>' : ''}
      ${director.blackwoodRecord ? '<h3>Bargain journal</h3><p>'+esc(director.blackwoodRecord.journal)+'</p>'+(director.blackwoodRecord.echo?'<h3>Whistle test</h3><p>'+esc(director.blackwoodRecord.echo)+'</p>':'') : ''}
      ${director.horrorRecord ? '<h3>Bargain journal</h3><p>'+esc(director.horrorRecord.journal)+'</p>'+(s.clues.length>=4?'<p>'+esc(director.horrorRecord.warning)+'</p>':'') : ''}
      ${wynnPlan(s) ? '<h3>Wynn’s plan</h3><p>'+esc(wynnPlan(s))+'</p>' : ''}
      ${minaRehearsal(s) ? '<h3>Mina’s rehearsal</h3><p>'+esc(minaRehearsal(s))+'</p>' : ''}
      <p class="muted">Download your clues and recent story as text. Not a playable save.</p><button type="button" class="btn" id="story-export">Download story journal</button>
    </details><details class="panel" data-panel="story-search"${game.panels?.['story-search'] ? ' open' : ''}><summary>Find in recent story</summary>
      <p class="muted" id="story-search-help">Search discovered clues and the latest 40 saved messages, not the full story. Private notes are not included.</p>
      <label for="story-search">Word or phrase</label>
      <input type="text" id="story-search" autocomplete="off" maxlength="160" aria-describedby="story-search-help" value="${esc(game.storySearch?.key===game.key ? game.storySearch.query : '')}">
      <button type="button" class="btn" id="clear-story-search">Clear search</button>
      <p id="story-search-status" role="status" class="muted"></p><div id="story-search-results"></div>
    </details><details class="panel" data-panel="memory"${game.panels?.memory ? ' open' : ''}><summary>Character memory</summary>
      <p class="muted">Characters remember the details you tell them. Other characters don’t automatically know.</p><p class="muted">${director.playerGuide?.actor?'To remove one remembered detail, try “Tell '+esc(director.playerGuide.actor)+' to forget my name.”':'You can ask a character in the current scene to forget one remembered detail.'} It won’t erase earlier messages.</p>
      ${Object.entries(s.characterMemory?.facts ?? {}).map(([name,facts]) => '<h3>'+esc(name.replace(/^actor:/,''))+'</h3><ul class="journal">'+
        Object.entries(facts).map(([key,value])=>'<li>'+esc(key)+': '+esc(value)+'</li>').join('')+'</ul>').join('') ||
      (director.playerGuide?.actor?'<p>Try “Tell '+esc(director.playerGuide.actor)+' my name is Arin” or “Ask '+esc(director.playerGuide.actor)+' what my name is”.</p>':'<p>No character facts recorded yet. Find a character before sharing a detail.</p>')}
    </details><details class="panel" data-panel="timeline"${game.panels?.timeline ? ' open' : ''}><summary>Story timeline</summary>
      ${director.storyMilestones ? '<h3>Saved milestones</h3><p class="muted">Findings and decisions retained beyond recent chat. This is not a complete transcript.</p>'+director.storyMilestones.sections.map(section=>'<h4>'+esc(section.title)+' · '+esc(section.status)+'</h4><ul class="journal">'+section.lines.map(line=>'<li>'+fmt(line)+'</li>').join('')+'</ul>').join('')+(director.storyMilestones.objective?'<p><b>Current objective:</b> '+esc(director.storyMilestones.objective)+'</p>':'') : ''}
      <p class="muted">Recent events that changed your story.</p>${s.memory.length ? '<ol class="journal">' + [...s.memory].reverse().slice(0,12).map(m => '<li><b>Turn ' + esc(m.turn) + '</b> · ' + fmt(m.text) + '</li>').join('') + '</ol>' : '<p>Your story has just started.</p>'}
    </details>${share ? `<details class="panel" data-panel="share"${game.panels?.share ? ' open' : ''}><summary>Share this adventure</summary>
      <p class="muted">Anyone can open this adventure. Your notes and save are not shared.</p>
      <label for="guest-link">Guest link</label><input id="guest-link" type="url" readonly value="${esc(share)}"><button type="button" id="copy-guest-link" class="btn">Copy link</button><span id="copy-status" role="status"></span></details>` : customShare ? `<details class="panel" data-panel="share"${game.panels?.share ? ' open' : ''}><summary>Share this adventure</summary>
      <p class="muted">Your adventure is private by default. Create a link only if you want anyone with it to read the setup: title, genre, setting, hero, companion, personal aim, opening scene, starting resource rule and any starting keepsake and its details. Your saves, choices, notes and messages are never included.</p>
      <button class="btn" id="generate-custom-link" type="button">Create share link</button>
      <div id="custom-link-box" hidden><label for="guest-link">Guest link</label><input id="guest-link" type="url" readonly><button type="button" id="copy-guest-link" class="btn">Copy link</button></div><span id="copy-status" role="status"></span></details>` : ''}
    <details class="panel" data-panel="notes"${game.panels?.notes ? ' open' : ''}><summary>Private notes</summary>
      <label class="muted" for="my-notes">Saved on this device. Never sent to the game.</label>
      <textarea id="my-notes" maxlength="8000" aria-describedby="notes-status"></textarea>
      <button type="button" id="notes-download" class="btn" disabled>Download private notes</button>
      <p class="muted" id="notes-status" role="status"></p>
      <div id="notes-conflict" hidden><p class="muted">Saved version on this device:</p><pre id="saved-note-version" class="note-version"></pre>
      <button type="button" class="btn" id="keep-note-version">Save my version</button>
      <button type="button" class="btn" id="use-saved-note">Discard my edit and use saved note</button></div>
    </details><details class="panel" data-panel="reading"${game.panels?.reading ? ' open' : ''}><summary>Reading settings</summary>
      <button type="button" class="btn theme-toggle" id="menu-theme-toggle" aria-pressed="false">Light mode</button><div id="menu-theme-warning" class="theme-warning" hidden><p id="menu-theme-status" role="status"></p><button type="button" class="btn" id="menu-retry-theme">Retry saving theme</button></div><label for="reading-size">Story text size</label><select id="reading-size"><option value="regular">Regular</option><option value="large">Large</option><option value="extra">Extra large</option></select>
      <label for="choice-mode">When I tap a choice</label><select id="choice-mode"><option value="tap">Do it now</option><option value="draft">Fill the message for me</option></select>
      <label for="reading-font">Story font</label><select id="reading-font"><option value="serif">Serif</option><option value="sans">Sans serif</option></select>
      <label for="reading-spacing">Story spacing</label><select id="reading-spacing"><option value="regular">Regular</option><option value="spacious">More space between words and lines</option></select>
      <p class="muted" id="reading-status" role="status"></p><button type="button" id="retry-reading-settings" class="btn" hidden>Try saving settings again</button>
    </details>
    <details class="panel" data-panel="backup"${game.panels?.backup ? ' open' : ''}><summary>Transfer this save</summary>
      <form id="make-backup"><p class="muted">Use this file to reopen the same online playthrough on another device or after losing this browser’s save link. It is not a separate copy. Clearing browser data or leaving private browsing can remove your local links and notes. Save the file and passphrase somewhere safe; private notes are not included.</p>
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
  bindTheme();
  $('back').onclick = goToWorlds;
  if ($('start-separate')) $('start-separate').onclick = () => launchSeparately(game, data.launch);
  if ($('replay-separate')) $('replay-separate').onclick = () => launchSeparately(game, 'restart');
  const tools = $('game-tools');
  let cancelBackup = () => {};
  const openGameMenu = (open, restoreFocus = true) => {
    game.menuOpen = Boolean(open && narrowGame.matches);
    if (!game.menuOpen && narrowGame.matches) cancelBackup('Transfer cancelled. Open the panel and try again.');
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
  tools.onfocusin = () => revealMenuFocus(tools);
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
    if (panel.dataset.panel==='backup' && !panel.open) cancelBackup('Transfer cancelled. Open the panel and try again.');
  };
  bindRecovered(game);
  const notes = $('my-notes');
  const updateNotes = () => {
    const field=$('my-notes');
    if (current!==game || !field) return;
    $('notes-download').disabled = !field.value;
    $('notes-status').textContent = game.noteSaveError ?? '';
    $('notes-conflict').hidden=!game.noteConflict;
    $('saved-note-version').textContent=game.noteConflict ? game.noteConflict.latest || '(empty note)' : '';
  };
  const samePlaythrough=()=>Boolean(game.key && localStorage.getItem(keyName(w.id))===game.key);
  // Restore only a tab draft belonging to this exact save key. Never revive a
  // deleted or replacement campaign's notes. Nothing is written on reload.
  if(!game.noteDraftLoaded){
    game.noteDraftLoaded=true;
    try {
      const saved=JSON.parse(sessionStorage.getItem(noteDraftName(w.id)));
      if(saved?.key===game.key && samePlaythrough() && typeof saved.text==='string' && typeof saved.base==='string'){
        const latest=ownedNote(game);
        if(saved.text!==latest){
          game.noteCache=saved.base;
          game.unsavedNote=saved.text.slice(0,8000);
          game.noteConflict={latest};
          game.noteSaveError='Your unsaved edit was recovered. Review the saved version before choosing what to keep.';
        } else sessionStorage.removeItem(noteDraftName(w.id));
      } else if(saved?.key===game.key)sessionStorage.removeItem(noteDraftName(w.id));
    } catch {}
  }
  // Don't read the replacement campaign's note into a tab still showing the old campaign.
  if (document.activeElement !== notes) {
    if (game.unsavedNote===undefined && game.key && readDevice(keyName(w.id))===game.key)
      try {game.noteCache = ownedNote(game);} catch {}
    // Assign as a value, not HTML: textarea parsing strips the first newline.
    notes.value = game.unsavedNote ?? game.noteCache ?? '';
  }
  updateNotes();
  $('notes-download').onclick = () => {
    if (notes.value) downloadText(notes.value, 'infinite-realms-private-notes.txt');
  };
  const noteChangedElsewhere=latest=>{
    game.noteConflict={latest};
    game.noteSaveError='Private notes changed in another tab. Your edit is kept here. Review the saved version before deciding.';
  };
  const saveNote=async (value,replace=false)=>{
    const key=game.key,attempt={};
    game.noteWrite=attempt;
    game.unsavedNote=value;
    persistNoteDraft(game);
    updateNotes();
    try {
      const result=await withCampaignKey(w.id,()=>{
        // Fast edits from this tab supersede earlier queued edits.
        if(game.noteWrite!==attempt)return {kind:'superseded'};
        if(!key || localStorage.getItem(keyName(w.id))!==key)return {kind:'missing'};
        const latest=ownedNote(game);
        const expected=replace?game.noteConflict?.latest:game.noteCache??'';
        if(latest!==expected)return {kind:'conflict',latest};
        const owner=localStorage.getItem(noteOwnerName(w.id));
        if(owner!==key && localStorage.getItem(notesKey(w.id))!==null)
          return {kind:'older-note'};
        localStorage.setItem(noteOwnerName(w.id),key);
        localStorage.setItem(notesKey(w.id),value);
        // Update under the lock, before the next queued local input checks it.
        game.noteCache=value;
        return {kind:'saved'};
      });
      if(game.noteWrite!==attempt)return;
      if(result.kind==='saved'){
        delete game.unsavedNote;
        delete game.noteConflict;
        delete game.noteSaveError;
        persistNoteDraft(game);
      } else if(result.kind==='conflict'){
        noteChangedElsewhere(result.latest);
      } else if(result.kind==='older-note'){
        delete game.noteConflict;
        game.noteSaveError='This note could not be saved while an older note is still protected. Download or discard the older note in Recovered text before trying again.';
      } else if(result.kind==='missing'){
        delete game.noteConflict;
        game.noteSaveError='This tab no longer has the current playthrough. Download or copy this note before closing the tab.';
      }
    } catch {
      if(game.noteWrite!==attempt)return;
      game.noteSaveError='This note could not be saved. Download or copy it before closing or reloading this tab.';
    }
    updateNotes();
  };
  notes.oninput=()=>{
    if(game.noteConflict){
      game.noteWrite={};
      game.unsavedNote=notes.value;
      persistNoteDraft(game);
      updateNotes();
    } else saveNote(notes.value);
  };
  $('keep-note-version').onclick=()=>{
    if(game.noteConflict)saveNote(notes.value,true);
  };
  $('use-saved-note').onclick=async()=>{
    if(!game.noteConflict)return;
    const attempt={};
    game.noteWrite=attempt;
    try {
      const latest=await withCampaignKey(w.id,()=>samePlaythrough()?ownedNote(game):null);
      if(game.noteWrite!==attempt)return;
      if(latest===null){
        delete game.noteConflict;
        game.noteSaveError='This tab no longer has the current playthrough. Download or copy this note before closing the tab.';
      } else {
        game.noteCache=latest;
        delete game.unsavedNote;
        delete game.noteConflict;
        delete game.noteSaveError;
        persistNoteDraft(game);
        if(current===game && $('my-notes'))$('my-notes').value=latest;
      }
    } catch {
      if(game.noteWrite!==attempt)return;
      game.noteSaveError='The saved version could not be loaded. Your edit is kept here.';
    }
    updateNotes();
  };
  $('story-export').onclick = () => downloadStory(game);
  const searchField=$('story-search');
  const refreshStorySearch=()=>{
    if(current!==game || !game.data)return;
    const query=searchField.value;
    game.storySearch={key:game.key,query};
    const result=searchStory(game,query);
    const status=$('story-search-status'), results=$('story-search-results');
    // Keep the input and its caret/IME session mounted. Refresh the matches
    // against the new transcript, but don't announce identical counts or
    // replace unchanged results merely because a background reply arrived.
    if(status.textContent!==result.status)status.textContent=result.status;
    if(renderedSearchResults.get(results)!==result.html){
      results.innerHTML=result.html;
      renderedSearchResults.set(results,result.html);
    }
  };
  searchField.oninput=refreshStorySearch;
  $('clear-story-search').onclick=()=>{
    searchField.value='';
    refreshStorySearch();
    searchField.focus();
  };
  refreshStorySearch();

  $('delete-playthrough').onsubmit = async event => {
    event.preventDefault();
    const form=event.currentTarget,button=form.querySelector('button'),status=$('delete-status');
    const confirmation=form.elements.confirmation.value.trim();
    if (confirmation !== 'DELETE') { status.textContent='Type DELETE exactly. Nothing was deleted.'; return; }
    if (game.busy || game.pending) { status.textContent='Wait for the current turn to finish.'; return; }
    game.busy=true; button.disabled=true; status.textContent='Deleting this playthrough…';
    let refreshedMessage='';
    const validateDeleteLink = prefix => {
      try { requireCurrentKey(game); return true; }
      catch(error) {
        game.data=null;
        game.resumeOnly=true;
        game.error=prefix+' '+error.message;
        form.elements.confirmation.value='';
        return false;
      }
    };
    try {
      // The visible confirmation belongs to this exact current device link.
      // A suspended tab must not erase a previous run after the link changes.
      if (!validateDeleteLink('Nothing was deleted.')) return;
      const {status:code,result}=await api('/api/campaign',{world:w.serverId??w.id,key:game.key,custom:w.custom,revision:game.data.revision,confirmation},'DELETE');
      if (code===409) {
        if (!validateDeleteLink('Nothing was deleted.')) return;
        // Review the current save before allowing a fresh, explicit confirmation.
        form.elements.confirmation.value='';
        status.textContent='Nothing was deleted. Loading the latest scene…';
        const latest=await api('/api/campaign',{world:w.serverId??w.id,key:game.key,custom:w.custom,resumeOnly:true});
        if (!validateDeleteLink('Nothing was deleted.')) return;
        if (latest.status!==200) throw Error(latest.result.error || 'Nothing was deleted. Reopen the playthrough to check the latest scene.');
        game.data=latest.result;
        refreshedMessage='Nothing was deleted. This scene changed on another device or tab. Review it, then type DELETE again only if you still want to erase the playthrough.';
        return;
      }
      if (code!==200 || !result.deleted) throw Error(result.error || 'Deletion could not be confirmed.');
      setDraft(game, '');
      setRejected(game, []);
      if(openWorlds.get(w.id)===game)openWorlds.delete(w.id);
      let localFailure=false,cleared=false;
      try {
        cleared=await clearDeletedLocalKey(game,true);
        if (cleared && /^run-[a-f0-9]{32}$/.test(w.id)) await withRunCards(latest=>{
          if (latest.some(copy=>copy.id===w.id)) writeRunCards(latest.filter(copy=>copy.id!==w.id));
        });
        sessionStorage.removeItem(pendingName(w.id));
      } catch { localFailure=true; }
      if (current===game) {
        goToWorlds();
        storageWarning(localFailure ? 'Server playthrough deleted. This browser could not clear all local notes or links.' :
          cleared ? 'Playthrough deleted. Pick the world again to start at the beginning.' :
            'Earlier playthrough deleted. The current save link and notes were left unchanged.');
      }
    } catch (error) {
      if(validateDeleteLink('Deletion could not be confirmed.'))
        status.textContent=error.message || 'Deletion could not be confirmed.';
    }
    finally {
      game.busy=false;
      button.disabled=false;
      if (!game.data && current===game) render();
      else if (refreshedMessage && current===game) {
        render();
        $('delete-status').textContent=refreshedMessage;
      }
    }
  };
  const backupForm=$('make-backup'), backupButton=backupForm.querySelector('button'), backupStatus=$('backup-status');
  const backupPanel=backupForm.closest('details');
  let backupAttempt;
  cancelBackup = message => {
    if (!backupAttempt) return;
    backupAttempt = null;
    backupButton.disabled = false;
    backupStatus.textContent = message;
  };
  backupForm.elements.passphrase.oninput = () => cancelBackup('Passphrase changed. Download the transfer file again when ready.');
  // A quick close and reopen can coalesce the asynchronous details toggle event.
  backupPanel.querySelector('summary').addEventListener('click', () => {
    if (backupPanel.open) cancelBackup('Transfer cancelled. Open the panel and try again.');
  });
  backupForm.onsubmit = async event => {
    event.preventDefault();
    if (backupAttempt) return;
    const check=backupAttempt={key:game.key,passphrase:backupForm.elements.passphrase.value};
    const active=()=>backupAttempt===check && current===game && backupForm.isConnected &&
      backupPanel.open && (!narrowGame.matches || game.menuOpen) &&
      game.key===check.key && backupForm.elements.passphrase.value===check.passphrase;
    backupButton.disabled = true;
    backupStatus.textContent = 'Encrypting on this device…';
    try {
      const data = await createBackup({world:w.serverId ?? w.id,key:check.key,custom:w.custom},check.passphrase);
      if (!active()) return;
      try { downloadBackup(data); }
      catch {
        // Keep the current phrase in the live form for a deliberate retry.
        // The browser may refuse a blob URL or the link activation.
        backupStatus.textContent = 'This browser could not start the download. Your playthrough is unchanged. Try downloading again.';
        return;
      }
      backupForm.elements.passphrase.value = '';
      // The browser decides whether to save, prompt or open the file.
      backupStatus.textContent = 'Download requested. Check your Downloads or Files app for infinite-realms-save.json. If it did not arrive, try again.';
    } catch (error) {
      if (active()) backupStatus.textContent = error.message || 'The backup could not be saved.';
    } finally {
      if (backupAttempt===check) {
        if (!active() && backupStatus.textContent==='Encrypting on this device…')
          backupStatus.textContent='Transfer cancelled. Try again when ready.';
        backupAttempt=null;
        backupButton.disabled=false;
      }
    }
  };
  if ($('generate-custom-link')) $('generate-custom-link').onclick=()=>{
    try {
      share=location.origin+'/'+customShareFragment(w.custom);
      $('guest-link').value=share;
      $('custom-link-box').hidden=false;
      $('copy-status').textContent=' Link ready. Share it only with people you want to see this setup.';
    } catch { $('copy-status').textContent='This adventure setup could not be shared.'; }
  };
  if ($('copy-guest-link')) {
    const link=$('guest-link'), status=$('copy-status'), button=$('copy-guest-link');
    let request=0;
    button.onclick = async () => {
      if(!share)return;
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
  const readingDefaults = {size:'regular',font:'serif',spacing:'regular'};
  const settingsStorageKey = key => key==='choice'?'irm-choice-mode':'irm-reading-'+key;
  const saveReadingSetting = (key,value) => {
    try {
      localStorage.setItem(settingsStorageKey(key),value);
      delete readingTransient[key];
    } catch { readingTransient[key]=value; }
  };
  const readingStatus = () => {
    const pending=Object.keys(readingTransient).length>0;
    $('reading-status').textContent=pending
      ?'Your settings work for this visit. This browser could not save all changes for next time.':'';
    $('retry-reading-settings').hidden=!pending;
  };
  $('retry-reading-settings').onclick=()=>{
    for(const [key,value] of Object.entries(readingTransient))saveReadingSetting(key,value);
    if(!Object.keys(readingTransient).length)$('choice-mode').focus({preventScroll:true});
    readingStatus();
  };
  for (const [key,fallback] of Object.entries(readingDefaults)) {
    const setting = $('reading-' + key);
    const chosen=readingTransient[key]??readDevice('irm-reading-' + key,fallback);
    setting.value = [...setting.options].some(o=>o.value===chosen)?chosen:fallback;
    const apply = () => { $('feed').dataset[key] = setting.value; };
    apply();
    setting.onchange = () => {
      const restore = preserveReadingPosition($('feed'), true);
      apply();
      restore();
      saveReadingSetting(key,setting.value);
      readingStatus();
    };
  }
  readingStatus();
  if ($('expanded')) $('expanded').onclick = () => play(w.id + '-full');
  restoreFeedScroll();
  restoreMenuPosition();
  $('action-choices').onscroll = updateActionScrollHint;
  updateActionScrollHint();
  const field = $('msg');
  const notice = $('choice-notice');
  field.oninput = event => { notice.textContent=''; setDraft(game,event.target.value); };
  if (!compositionBound.has(field)) {
    field.addEventListener('compositionstart', () => { game.composing = true; });
    field.addEventListener('compositionend', () => { game.composing = false; setDraft(game, field.value); });
    field.addEventListener('blur', () => { game.composing = false; });
    compositionBound.add(field);
  }
  updateComposerStorage(game);
  updateComposerLimit(game);
  $('retry-composer-storage').onclick=()=>{
    if(game.draftStorageProblem)setDraft(game,field.value);
    if(game.pendingStorageProblem)remember(game,game.pending??null);
    updateComposerStorage(game);
  };
  $('download-composer-text').onclick=()=>{
    const parts=[];
    if(field.value.trim())parts.push('Unsent draft:\n'+field.value);
    if(game.pending?.message?.trim())parts.push('Message awaiting confirmation (may already be saved):\n'+game.pending.message);
    if(parts.length)downloadText(parts.join('\n\n'),'infinite-realms-unsent-text.txt');
  };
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
      // Enter means send the text in this field. A pending receipt belongs
      // to a different message, so retrying it must be an explicit choice.
      if (game.pending) {
        notice.textContent=game.busy ? 'Your next message stays here until this reply finishes.' :
          'Use Retry send to confirm the earlier message first. Your next draft stays here.';
        return;
      }
      send(game);
    }
  };
  const choiceSetting=$('choice-mode');
  choiceSetting.value=(readingTransient.choice??readDevice('irm-choice-mode','tap'))==='draft'?'draft':'tap';
  const updateChoiceMode=()=>{$('action-mode-hint').textContent=choiceSetting.value==='draft'?'Tap to fill message':'Tap to act';};
  updateChoiceMode();
  choiceSetting.onchange=()=>{
    saveReadingSetting('choice',choiceSetting.value);
    updateChoiceMode();
    readingStatus();
  };
  // Paid menu actions and story suggestions honor the same draft preference.
  const choose = choice => {
    if ($('choice-mode').value === 'tap') return send(game, choice);
    if (field.value.trim()) {
      if (field.value.trim()!==choice) notice.textContent='Your draft is still here. Send or clear it before adding a choice.';
    } else {
      notice.textContent='';
      setDraft(game,choice);
    }
    field.focus();
  };
  for(const button of document.querySelectorAll('[data-guide-draft]'))button.onclick=()=>{
    if(game.menuOpen)openGameMenu(false,false);
    if(field.value.trim()){
      if(field.value.trim()!==button.dataset.guideDraft)notice.textContent='Your draft is still here. Send or clear it before adding an example.';
    }else{
      setDraft(game,button.dataset.guideDraft);
      notice.textContent='Example added. Edit it or press Send when ready.';
    }
    field.focus();
  };
  for (const button of document.querySelectorAll('.pick')) button.onclick = () => choose(button.dataset.v);
  for (const button of document.querySelectorAll('.technique-action')) button.onclick = () => {
    if (game.menuOpen) openGameMenu(false);
    choose(button.dataset.command || 'Use ' + button.dataset.tech);
  };
  for (const button of document.querySelectorAll('.quick')) button.onclick = () => send(game, button.dataset.v);
}

function remember(game, request) {
  game.pending = request;
  try {
    if (request) sessionStorage.setItem(pendingName(game.w.id), JSON.stringify(request));
    else sessionStorage.removeItem(pendingName(game.w.id));
    delete game.pendingStorageProblem;
  } catch {
    game.pendingStorageProblem=request?'write':'remove';
    if(!composerField(game))storageWarning(composerStorageMessage(game));
  }
  updateComposerStorage(game);
}

function recoverUnsentMessage(game, request) {
  if (!request) return;
  const currentDraft = composerField(game)?.value ?? game.draft;
  // Rejected tapped choices have the same recovery rights as typed actions.
  // Keep them separate from the current draft; never execute them automatically.
  if (request.fromComposer !== false && !currentDraft && !game.composing) setDraft(game, request.message);
  else if (currentDraft !== request.message && !game.rejected?.includes(request.message))
    setRejected(game, [...(game.rejected ?? []), request.message]);
}

// A deletion from another device does not see this tab's unsent writing.
// Preserve only local unsent/uncertain messages, not deleted story progress.
// Never replay a pending request on the replacement run.
function clearDeletedDraftSources(game) {
  let cleared=true;
  for(const name of [draftName(game.w.id),rejectedName(game.w.id),pendingName(game.w.id)])try {
    const saved=JSON.parse(sessionStorage.getItem(name));
    if(saved?.key===game.key)sessionStorage.removeItem(name);
  } catch {cleared=false;}
  return cleared;
}
function markDeletedCampaign(game) {
  addRecovered(game,'draft',composerField(game)?.value ?? game.draft);
  for(const text of game.rejected??[])addRecovered(game,'rejected',text);
  addRecovered(game,'pending',game.pending?.message);
  // Write the recovery copy first. If storage refuses it, leave the original
  // records intact and allow the player to download or start a separate card.
  if(persistRecovered(game)&&!clearDeletedDraftSources(game))game.recoveryUnstored=true;
  game.draft='';
  game.rejected=[];
  game.pending=null;
  game.deleted=true;
  game.missingCampaign=false;
  game.data=null;
}

function markMissingCampaign(game, request) {
  recoverUnsentMessage(game, request);
  remember(game, null);
  game.data = null;
  game.resumeOnly = true;
  game.missingCampaign = true;
  game.error = unfinishedOpening(game) ?
    'This new game has not been confirmed by the server. Nothing was restarted. Finish starting it or retry loading to check if the first request succeeded.' :
    'Could not find that saved playthrough. Nothing was restarted. Retry loading, or try the original game link if you switched previews.';
}

// Keep the original receipt and text until we can verify that this tab still
// points to the same playthrough. Never replay a pending command for a replaced
// device link, or accept a delayed response as belonging to the new run.
function validateStoryLink(game, request) {
  try {
    requireCurrentKey(game);
    if (request.key !== game.key) throw Error('This message belongs to a different playthrough. Nothing was sent again.');
    return true;
  } catch (error) {
    game.data=null;
    game.resumeOnly=true;
    game.error=error.message;
    return false;
  }
}
async function submit(game, request) {
  if (!validateStoryLink(game,request)) return;
  try {
    const {status, result} = await api('/api/story', {...request, custom: game.w.custom});
    if (!validateStoryLink(game,request)) return;
    if (status === 200) {
      game.data = result;
      remember(game, null);
      return;
    }
    if (status === 410 && result.deleted) {
      markDeletedCampaign(game);
      game.error = result.error;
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
    if (validateStoryLink(game,request))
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
    if (message.length > storyMessageLimit) {
      if (fromComposer) updateComposerLimit(game);
      return;
    }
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
  ++catalogNav;
  if (!current) setLibraryPanel();
  clearSharedSetup();
  const previousId=current?.w.id;
  // The error view gives the player a chance to copy the old draft. Opening
  // from Worlds after that must read the current device link from scratch.
  if(current?.identityChanged && openWorlds.get(previousId)===current) keepOlderCachedText(current);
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
bindTheme();
function readSharedLocation() {
  sharedSetup=null;sharedError='';
  try {sharedSetup=readCustomShare(location.hash);}catch(error){sharedError=error.message;}
}
window.addEventListener('hashchange',()=>{
  if(!location.hash.startsWith('#adventure=')){
    if(sharedSetup||sharedError){clearSharedSetup();if(!current)home();}
    return;
  }
  readSharedLocation();
  ++catalogNav;guestPresetId='';presetResumeOnly=false;
  home();
  $('shared-title')?.scrollIntoView({block:'nearest'});
});
readSharedLocation();
const guestId = publicWorldId(new URLSearchParams(location.search).get('play') ?? '');
const localResume = history.state?.localResumeId ?? history.state?.customResumeId;
const localPreset = publicWorldId(localResume ?? '');
presetResumeOnly = localPreset.startsWith('p');
guestPresetId = presetResumeOnly ? localPreset : !localResume && guestId.startsWith('p') ? guestId : '';
home();
if (sharedSetup||sharedError) {
  $('shared-title')?.scrollIntoView({block:'nearest'});
} else if (allWorlds().some(w=>w.id===localResume)) {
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
