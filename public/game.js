import {worlds} from './worlds.js';

const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const fmt = text => esc(text).replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
const hex = length => Array.from(crypto.getRandomValues(new Uint8Array(length)), b => b.toString(16).padStart(2, '0')).join('');
const keyName = id => 'irm-v1-key-' + id;
const pendingName = id => 'irm-v1-pending-' + id;
const openWorlds = new Map();
let current;
let legacy;

function storageWarning(message) {
  $('storage-status').hidden = false;
  $('storage-status').textContent = message;
}
try {
  const raw = localStorage.getItem('ir-v09');
  if (raw) {
    legacy = JSON.parse(raw);
    if (!legacy || typeof legacy !== 'object' || Array.isArray(legacy)) throw Error();
  }
} catch {
  storageWarning('The previous device save could not be read. Its original data is still stored under ir-v09.');
}

async function api(path, body) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(path, {
      method: body ? 'POST' : 'GET', headers: {'Content-Type': 'application/json'},
      body: body ? JSON.stringify(body) : undefined, signal: controller.signal,
    });
    const result = await response.json();
    return {status: response.status, result};
  } finally {
    clearTimeout(timeout);
  }
}

function home() {
  current = null;
  $('app').innerHTML = `<div class="shell"><section class="hero"><h1>Infinite Realms Max</h1>
    <p>Choose a world, then describe what you want to do or ask.</p></section><div class="grid">${worlds.map(w => {
      let saved = openWorlds.has(w.id);
      try { saved ||= Boolean(localStorage.getItem(keyName(w.id))); } catch {}
      return `<article class="card"><div style="font-size:32px">${w.icon}</div>
        <span class="tag">${w.genres.slice(0, 3).join(' · ')}</span><h3>${w.title}</h3><p>${w.premise}</p>
        <button class="btn pri play" data-id="${w.id}" aria-label="${saved ? 'Continue' : 'Play'} ${w.title}">${saved ? 'Continue' : 'Play'}</button></article>`;
    }).join('')}</div></div>`;
  for (const button of document.querySelectorAll('.play')) button.onclick = () => play(button.dataset.id);
}

async function readKey(id) {
  const access = () => {
    const previous = localStorage.getItem(keyName(id));
    if (previous !== null && !/^[a-f0-9]{64}$/.test(previous)) throw Error('The device campaign key is damaged. Restore it from a browser backup before continuing.');
    if (previous) return previous;
    const key = hex(32);
    localStorage.setItem(keyName(id), key);
    return key;
  };
  return navigator.locks ? navigator.locks.request(keyName(id), access) : access();
}

async function play(id) {
  const w = worlds.find(w => w.id === id);
  let game = openWorlds.get(id);
  if (!game) {
    game = {w, draft: ''};
    openWorlds.set(id, game);
  }
  current = game;
  if (game.busy) return render();
  game.busy = true;
  game.error = '';
  render();
  try {
    game.key ||= await readKey(id);
    if (!game.pending) {
      try {
        const stored = JSON.parse(sessionStorage.getItem(pendingName(id)));
        if (stored?.key === game.key && /^[a-f0-9]{32}$/.test(stored.requestId) &&
            typeof stored.message === 'string' && Number.isSafeInteger(stored.revision)) game.pending = stored;
      } catch {
        storageWarning('The pending request could not be recovered from this tab.');
      }
    }
    const {status, result} = await api('/api/campaign', {world: id, key: game.key});
    if (status !== 200) throw Error(result.error);
    game.data = result;
    if (game.pending) await submit(game, game.pending);
  } catch (error) {
    game.error = error.message || 'Could not load the campaign.';
  } finally {
    game.busy = false;
    if (current === game) render();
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

function render() {
  const game = current;
  if (!game) return;
  const {w, data, busy, error, pending} = game;
  const message = error ? `<div class="error" role="alert">${esc(error)}</div>` : '';
  if (!data) {
    $('app').innerHTML = `<div class="shell"><h1>${w.title}</h1>${message}${busy ? '<p role="status">Opening campaign…</p>' :
      '<button id="reload" class="btn">Retry loading</button>'}${archive(w.id)}</div>`;
    bindArchive(w.id);
    if ($('reload')) $('reload').onclick = () => play(w.id);
    return;
  }
  const {state: s, turns, director} = data;
  const a = s.stats;
  $('app').innerHTML = `<div class="game"><section class="story"><div class="head">
    <button id="back" class="btn" aria-label="Back to worlds">←</button>
    <div><b>${w.title}</b><div class="sub">${w.genre} · ${esc(s.location)} · Turn ${s.turn}</div></div></div>
    <div id="feed" class="feed" role="log">${turns.map(t => `<div class="turn ${t.who === 'gm' ? 'gm' : 'you'}"><div class="who">${t.who === 'gm' ? 'Game Master' : 'You'}</div>${fmt(t.text)}</div>`).join('')}</div>
    <div class="sug">${director.options.map(x => `<button class="pick" ${busy || pending ? 'disabled' : ''} data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>
    <div class="composer">${message}<textarea id="msg" aria-label="Your message" maxlength="2500" placeholder="Describe an action or ask a question…">${esc(game.draft)}</textarea>
    <div class="cbar"><button class="btn quick" data-v="Show me my stats" ${busy || pending ? 'disabled' : ''}>Stats</button>
    <button class="btn quick" data-v="What should I do next?" ${busy || pending ? 'disabled' : ''}>Advice</button>
    <button id="send" class="btn pri send" ${busy ? 'disabled' : ''}>${busy ? 'Working…' : pending ? 'Retry send' : 'Send'}</button></div></div>
    </section><aside class="side"><div class="panel"><h3>Character</h3>
    ${Object.entries({Realm: s.progression.realm, HP: a.hp + '/' + a.hpMax, Energy: a.energy + '/' + a.energyMax,
      Qi: a.qi + '/' + a.qiMax, XP: a.xp}).map(([label, value]) => `<div class="kv"><span>${label}</span><b>${esc(value)}</b></div>`).join('')}
    </div><div class="panel"><h3>Objective</h3><div class="muted">${esc(s.quests.find(q => q.status === 'active')?.description || 'Available chapter complete. You can train, rest, or choose another world.')}</div></div>
    ${archive(w.id)}</aside></div>`;
  bindArchive(w.id);
  $('back').onclick = home;
  $('feed').scrollTop = $('feed').scrollHeight;
  $('msg').oninput = event => { game.draft = event.target.value; };
  $('send').onclick = () => send(game);
  $('msg').onkeydown = event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      send(game);
    }
  };
  for (const button of document.querySelectorAll('.pick')) button.onclick = () => {
    game.draft = $('msg').value = button.dataset.v;
    $('msg').focus();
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

async function submit(game, request) {
  try {
    const {status, result} = await api('/api/story', request);
    if (status === 200) {
      game.data = result;
      if (game.draft === request.message) game.draft = '';
      remember(game, null);
      return;
    }
    if (status === 409 || status === 400 || status === 413) {
      if (result.state) game.data = result;
      game.draft ||= request.message;
      remember(game, null);
    }
    game.error = result.error;
  } catch {
    game.error = 'Connection interrupted. Retry send to check whether your action was saved.';
  }
}

async function send(game, quickMessage) {
  if (game.busy) return;
  const message = (quickMessage || game.draft).trim();
  if (!game.pending && !message) return;
  if (!game.pending) remember(game, {world: game.w.id, key: game.key, message,
    revision: game.data.revision, requestId: hex(16)});
  game.busy = true;
  game.error = '';
  render();
  await submit(game, game.pending);
  game.busy = false;
  if (current === game) render();
}

$('worlds').onclick = home;
home();
api('/api/health').then(({result}) => {
  $('st').textContent = result.storageConfigured ? '● Ready' : '● Campaign storage unavailable';
}).catch(() => { $('st').textContent = '● Offline'; });
