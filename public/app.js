'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var KEY = 'irm2:save:';
  var S = { id: null, world: null, campaign: null, state: null, log: [], pending: null, busy: false, worlds: [], genres: [], q: '', genre: '', sort: '' };
  var CKEY = 'irm2:customs';

  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) { /* ignore */ } }

  function notice(text, info) {
    var n = $('notice');
    if (!text) { n.hidden = true; return; }
    n.textContent = text; n.className = 'notice' + (info ? ' info' : ''); n.hidden = false;
  }

  // ---- tiny, safe formatter: **bold**, *italic*; everything else stays text (no innerHTML)
  function fmt(el, text) {
    var re = /\*\*([^*]+)\*\*|\*([^*]+)\*/g, last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) el.appendChild(document.createTextNode(text.slice(last, m.index)));
      var t = document.createElement(m[1] !== undefined ? 'strong' : 'em');
      t.textContent = m[1] !== undefined ? m[1] : m[2];
      el.appendChild(t); last = re.lastIndex;
    }
    if (last < text.length) el.appendChild(document.createTextNode(text.slice(last)));
  }
  function addMsg(who, text, persist) {
    var d = document.createElement('div');
    d.className = 'msg ' + (who === 'player' ? 'p' : 'g');
    fmt(d, text);
    var log = $('log'); log.appendChild(d); log.scrollTop = log.scrollHeight;
    if (persist !== false) { S.log.push({ who: who, text: String(text).slice(0, 4000) }); if (S.log.length > 200) S.log = S.log.slice(-200); }
  }
  function renderLog() {
    var log = $('log'); log.textContent = '';
    S.log.forEach(function (m) { addMsg(m.who, m.text, false); });
  }

  // ---- persistence with backup, failure reporting
  function save() {
    if (!S.id || !S.state) return;
    var k = KEY + S.id, prev = lsGet(k);
    var data = JSON.stringify({ v: 2, id: S.id, state: S.state, log: S.log, savedAt: Date.now() });
    if (prev) lsSet(k + ':bak', prev);
    if (!lsSet(k, data)) notice('Could not save to this browser (storage full or blocked). Use “Export save” to keep your progress.');
  }
  function readSave(id, bak) {
    var raw = lsGet(KEY + id + (bak ? ':bak' : ''));
    if (!raw) return null;
    try {
      var o = JSON.parse(raw);
      if (o && o.id === id && o.state && typeof o.state === 'object') return o;
    } catch (e) { /* corrupted */ }
    return null;
  }
  function rev(o) { return o && o.state && typeof o.state.rev === 'number' ? o.state.rev : -1; }

  // ---- network
  function api(path, body, timeoutMs) {
    var ctl = new AbortController();
    var to = setTimeout(function () { ctl.abort(); }, timeoutMs || 25000);
    return fetch(path, { method: body ? 'POST' : 'GET', headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal })
      .then(function (r) { return r.json().catch(function () { return { error: 'Bad response from server', code: 'bad_response' }; }).then(function (j) { return { status: r.status, body: j }; }); })
      .finally(function () { clearTimeout(to); });
  }
  function rid() {
    var a = new Uint8Array(12);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }

  // ---- panel + chips
  function meter(label, v, max) {
    var w = document.createElement('div');
    var l = document.createElement('div'); l.textContent = label + ' ' + v + '/' + max;
    var m = document.createElement('div'); m.className = 'meter';
    var i = document.createElement('i'); i.style.width = Math.max(0, Math.min(100, max ? (100 * v) / max : 0)) + '%';
    m.appendChild(i); w.appendChild(l); w.appendChild(m); return w;
  }
  function renderPanel() {
    var p = $('panel'); p.textContent = '';
    var s = S.state; if (!s) return;
    var g = document.createElement('div'); g.className = 'grid';
    g.appendChild(meter('HP', s.stats.hp, s.stats.hpMax));
    g.appendChild(meter('Energy', s.stats.energy, s.stats.energyMax));
    if (S.world && S.world.cultivation !== false && s.progression && /Stage/.test(s.progression.realm)) g.appendChild(meter('Qi', s.stats.qi, s.stats.qiMax));
    ['XP: ' + s.stats.xp, 'Gold: ' + s.stats.gold, (/Stage/.test(s.progression.realm) ? 'Realm: ' : 'Level: ') + s.progression.realm.replace(/^Level /, ''),
      'Location: ' + s.location, 'Turn: ' + s.turn, 'Clues: ' + s.clues.length].forEach(function (t) {
      var d = document.createElement('div'); d.textContent = t; g.appendChild(d);
    });
    p.appendChild(g);
  }
  function renderChips(opts) {
    var c = $('chips'); c.textContent = '';
    (opts || []).slice(0, 4).forEach(function (o) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'chip';
      b.textContent = o.label; b.title = o.why || '';
      if (/end the story/.test(o.why || '')) b.className += ' finale';
      b.addEventListener('click', function () { submit(o.message); });
      c.appendChild(b);
    });
  }
  function showEnding(meta) {
    var e = meta && meta.ending, box = $('ending');
    if (!e) { box.hidden = true; return; }
    $('endTitle').textContent = 'The End — ' + e.title;
    $('endStars').textContent = e.starText || '';
    box.hidden = false;
  }
  function setBusy(b) {
    S.busy = b;
    $('send').disabled = b; $('msg').disabled = b;
    $('send').textContent = b ? '…' : (S.pending ? 'Retry' : 'Send');
    Array.prototype.forEach.call(document.querySelectorAll('.chip,#roll,#restart,#import'), function (x) { x.disabled = b; });
    if (!b && !$('game').hidden) { try { $('msg').focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }

  // ---- story request (serialized; the same requestId is reused on retry)
  function submit(text) {
    if (S.busy) return;
    text = String(text == null ? $('msg').value : text).trim();
    if (!S.pending) {
      if (!text) return;
      // Multi-tab: adopt a newer save written by another tab before acting on stale state.
      var other = readSave(S.id);
      if (other && rev(other) > rev({ state: S.state })) {
        S.state = other.state; S.log = other.log || S.log; renderLog(); renderPanel();
        notice('This game advanced in another tab. Updated to the newest state.', true);
      }
      S.pending = { requestId: rid(), message: text, state: S.state, shown: false };
    }
    var p = S.pending;
    if (!p.shown) { addMsg('player', p.message); p.shown = true; $('msg').value = ''; autosize(); }
    notice('');
    setBusy(true);
    var recent = S.log.slice(-11, -1).map(function (m) { return { who: m.who, text: m.text.slice(0, 500) }; });
    api('/api/story', { campaign: S.campaign, message: p.message, state: p.state, recentTurns: recent, requestId: p.requestId })
      .then(function (r) {
        if (r.status === 200 && r.body && r.body.state) {
          S.pending = null; S.state = r.body.state;
          addMsg('gm', r.body.narration);
          save(); renderPanel(); renderChips(r.body.director && r.body.director.optionsDetail); showEnding(r.body.meta);
        } else {
          // Definitive server answer: do not keep retrying the same request.
          S.pending = null;
          var code = r.body && r.body.code, msg = (r.body && r.body.error) || 'Request failed';
          if (code === 'state_tampered' || code === 'state_implausible' || code === 'invalid_state') {
            var bak = readSave(S.id, true);
            notice(msg + (bak ? ' You can restore the previous backup with “Import save” or start a new game.' : ' Start a new game or import a valid save.'));
          } else notice(msg);
          if (r.status !== 400 && r.status !== 413) { /* keep text so the player can edit it */ }
          $('msg').value = (code === 'empty_message' || code === 'message_too_long') ? p.message : '';
        }
      })
      .catch(function () {
        notice('Connection lost. Your action was not lost. Tap Retry and it will be applied exactly once.');
      })
      .finally(function () { setBusy(false); });
  }

  // ---- screens
  function autosize() { var t = $('msg'); t.style.height = 'auto'; t.style.height = Math.min(140, t.scrollHeight) + 'px'; }
  function show(game) { $('menu').hidden = game; $('game').hidden = !game; document.querySelector('.nav').hidden = game; if (!game) renderMenu(); }

  function hash(str) {
    var h = 5381, g = 52711;
    for (var i = 0; i < str.length; i++) { var c = str.charCodeAt(i); h = ((h * 33) ^ c) >>> 0; g = ((g * 31) + c) >>> 0; }
    return ('00000000' + h.toString(16)).slice(-8) + ('00000000' + g.toString(16)).slice(-8);
  }
  function loadCustoms() { try { var a = JSON.parse(lsGet(CKEY) || '[]'); return Array.isArray(a) ? a.filter(function (x) { return x && x.id && x.custom; }) : []; } catch (e) { return []; } }
  function saveCustoms(a) { lsSet(CKEY, JSON.stringify(a.slice(0, 20))); }
  function customWorld(c) {
    var prem = 'A ' + c.genre + ' adventure in ' + c.setting + '. You are ' + c.hero + (c.companion ? ', with ' + c.companion + ' at your side' : '') + '.' + (c.goal ? ' Your goal: ' + c.goal + '.' : '');
    return { id: 'c-' + hash(JSON.stringify([c.genre, c.setting, c.hero, c.companion, c.goal])), icon: '✨', title: c.setting, genre: c.genre, genres: [c.genre, 'Custom'], premise: prem, custom: c };
  }

  function card(w, cont) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'world' + (cont ? ' cont' : '');
    var t = document.createElement('b'); t.textContent = w.icon + ' ' + w.title;
    var s = document.createElement('small'); s.textContent = w.genres.join(' · ') + (cont ? ' — continue' : (readSave(w.id) ? ' — saved game' : ''));
    b.appendChild(t); b.appendChild(s);
    if (!cont && w.premise) { var p = document.createElement('p'); p.textContent = w.premise; b.appendChild(p); }
    b.addEventListener('click', function () { openWorld(w); });
    return b;
  }
  var PRESETS = [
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
  ].map(function (r) {
    var w = customWorld({ genre: r[0], setting: r[2], hero: r[3], companion: r[4], goal: r[5] });
    w.title = r[1]; w.sub = r[0]; return w;
  });
  function filt(list) {
    var q = S.q.trim().toLowerCase();
    var out = list.filter(function (w) {
      if (S.genre && w.genres.indexOf(S.genre) < 0) return false;
      return !q || (w.title + ' ' + w.genres.join(' ') + ' ' + (w.premise || '')).toLowerCase().indexOf(q) >= 0;
    });
    if (S.sort === 'az') out = out.slice().sort(function (a, b) { return a.title.localeCompare(b.title); });
    return out;
  }
  function fill(box, list, cont) { box.textContent = ''; list.forEach(function (w) { box.appendChild(card(w, cont)); }); }
  function renderMenu() {
    var customs = loadCustoms().map(function (x) { var w = customWorld(x.custom); w.id = x.id; return w; });
    var all = S.worlds.concat(PRESETS, customs);
    var gs = {}; all.forEach(function (w) { w.genres.forEach(function (g) { if (g !== 'Custom') gs[g] = 1; }); });
    var gb = $('genres'); gb.textContent = '';
    var go = document.createElement('option'); go.value = ''; go.textContent = 'All genres'; gb.appendChild(go);
    Object.keys(gs).forEach(function (g) { var o = document.createElement('option'); o.value = g; o.textContent = g; gb.appendChild(o); });
    gb.value = S.genre;
    var a = filt(S.worlds), b = filt(PRESETS), c = filt(customs);
    fill($('worlds'), a); fill($('presets'), b); fill($('mine'), c);
    $('trendBox').hidden = !a.length; $('popBox').hidden = !b.length; $('mineBox').hidden = !c.length;
    $('menuMsg').textContent = (a.length + b.length + c.length) ? '' : 'No adventures match. Try another word, or create your own.';
    var cont = all.filter(function (w) { return readSave(w.id); });
    $('continueBox').hidden = !cont.length;
    fill($('continueList'), cont, true);
  }

  function openWorld(w) {
    S.id = w.id; S.world = w; S.campaign = w.custom ? { id: 'custom', custom: w.custom } : { id: w.id }; S.pending = null; notice(''); $('ending').hidden = true; $('tools').hidden = true; $('moreBtn').setAttribute('aria-expanded', 'false');
    $('title').textContent = w.icon + ' ' + w.title;
    var a = readSave(w.id), b = readSave(w.id, true);
    var sv = a || b;
    if (!a && lsGet(KEY + w.id)) notice('Your save was damaged. ' + (b ? 'Loaded the previous backup.' : 'Starting fresh.'), !!b);
    show(true); $('panel').hidden = true; $('statsBtn').setAttribute('aria-expanded', 'false');
    if (sv) { S.state = sv.state; S.log = sv.log || []; renderLog(); renderPanel(); renderChips([]); refreshChips(); }
    else startNew();
  }
  function refreshChips() {
    // Ask the server for suggestions without advancing time ("what should I do?" is an ADVICE intent).
    api('/api/story', { campaign: S.campaign, message: 'What should I do?', state: S.state }).then(function (r) {
      if (r.status === 200) { renderChips(r.body.director.optionsDetail); showEnding(r.body.meta); }
      else if (r.body && r.body.code) notice(r.body.error + ' Start a new game or import a valid save.');
    }).catch(function () { /* offline: chips are optional */ });
  }
  function startNew() {
    S.state = null; S.log = []; $('log').textContent = ''; $('ending').hidden = true;
    addMsg('gm', S.world.premise);
    setBusy(true);
    api('/api/story', { campaign: S.campaign, message: 'help', recentTurns: [] }).then(function (r) {
      if (r.status === 200) { S.state = r.body.state; addMsg('gm', r.body.narration); save(); renderPanel(); renderChips(r.body.director.optionsDetail); }
      else notice((r.body && r.body.error) || 'Could not start the game.');
    }).catch(function () { notice('Could not reach the server. Check your connection and tap “New game”.'); })
      .finally(function () { setBusy(false); });
  }

  // ---- wiring
  $('genres').addEventListener('change', function () { S.genre = this.value; renderMenu(); });
  $('sort').addEventListener('change', function () { S.sort = this.value; renderMenu(); });
  $('newGame').addEventListener('click', function () { var f = $('custom'); if (f.hidden) $('createBtn').click(); f.scrollIntoView({ block: 'center' }); });
  $('yourGames').addEventListener('click', function () { var c = $('continueBox'); if (!c.hidden) c.scrollIntoView({ block: 'start' }); else $('menuMsg').textContent = 'No saved games yet. Start an adventure and it will appear here.'; });
  $('q').addEventListener('input', function () { S.q = this.value; renderMenu(); });
  $('createBtn').addEventListener('click', function () {
    var f = $('custom'); f.hidden = !f.hidden; this.setAttribute('aria-expanded', String(!f.hidden));
    if (!f.hidden) { try { $('cSetting').focus({ preventScroll: false }); } catch (e) { /* ignore */ } }
  });
  $('custom').addEventListener('submit', function (e) {
    e.preventDefault();
    var c = { genre: $('cGenre').value, setting: $('cSetting').value.trim(), hero: $('cHero').value.trim(), companion: $('cCompanion').value.trim(), goal: $('cGoal').value.trim() };
    if (!c.setting || !c.hero) { $('cMsg').textContent = 'Please give a setting and a character name.'; return; }
    var w = customWorld(c), list = loadCustoms().filter(function (x) { return x.id !== w.id; });
    list.unshift({ id: w.id, custom: c }); saveCustoms(list);
    $('cMsg').textContent = ''; openWorld(w);
  });
  $('moreBtn').addEventListener('click', function () { var t = $('tools'); t.hidden = !t.hidden; this.setAttribute('aria-expanded', String(!t.hidden)); });
  $('again').addEventListener('click', function () {
    if (S.busy) return;
    var cur = lsGet(KEY + S.id); if (cur) lsSet(KEY + S.id + ':bak', cur);
    lsDel(KEY + S.id); S.pending = null; notice(''); startNew();
  });
  $('endMenu').addEventListener('click', function () { show(false); });
  $('form').addEventListener('submit', function (e) { e.preventDefault(); submit(); });
  $('msg').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
  });
  $('msg').addEventListener('input', autosize);
  $('back').addEventListener('click', function () { if (S.busy) return; show(false); });
  $('statsBtn').addEventListener('click', function () {
    var p = $('panel'); p.hidden = !p.hidden; $('statsBtn').setAttribute('aria-expanded', String(!p.hidden)); if (!p.hidden) renderPanel();
  });
  $('restart').addEventListener('click', function () {
    if (S.busy) return;
    if (!window.confirm('Start a new game? Your current save is kept as a backup.')) return;
    var cur = lsGet(KEY + S.id); if (cur) lsSet(KEY + S.id + ':bak', cur);
    lsDel(KEY + S.id); S.pending = null; notice(''); startNew();
  });
  $('roll').addEventListener('click', function () {
    if (S.busy) return;
    api('/api/roll', { expression: '1d20' }).then(function (r) {
      if (r.status === 200) addMsg('gm', '🎲 d20: ' + r.body.total + ' (flavour roll only; it does not change the story)');
      else notice(r.body.error || 'Roll failed');
    }).catch(function () { notice('Roll failed. Check your connection.'); });
  });
  $('export').addEventListener('click', function () {
    if (!S.state) return;
    var blob = new Blob([JSON.stringify({ v: 2, id: S.id, state: S.state, log: S.log })], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'infinite-realms-' + S.id + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });
  $('import').addEventListener('click', function () { $('file').click(); });
  $('file').addEventListener('change', function () {
    var f = this.files && this.files[0]; this.value = '';
    if (!f) return;
    if (f.size > 400000) { notice('That file is too large to be a save.'); return; }
    var rd = new FileReader();
    rd.onload = function () {
      try {
        var o = JSON.parse(String(rd.result));
        if (!o || o.id !== S.id || !o.state || typeof o.state !== 'object') throw new Error('wrong');
        S.state = o.state; S.log = Array.isArray(o.log) ? o.log.slice(-200) : []; S.pending = null;
        renderLog(); renderPanel(); refreshChips(); save(); notice('Save imported. The server validates it on your next action.', true);
      } catch (e) { notice('That file is not a valid save for this campaign.'); }
    };
    rd.readAsText(f);
  });
  window.addEventListener('storage', function (e) {
    if (!S.id || e.key !== KEY + S.id || S.busy) return;
    var o = readSave(S.id);
    if (o && rev(o) > rev({ state: S.state })) {
      S.state = o.state; S.log = o.log || []; S.pending = null; renderLog(); renderPanel(); notice('Updated from another tab.', true);
    }
  });

  // ---- boot
  api('/api/health').then(function (r) {
    var b = $('badge'), h = r.body || {};
    b.textContent = h.ai && h.ai.verified ? 'AI narration' : 'Built-in narrator';
    b.title = 'Narration mode: ' + (h.aiMode || 'deterministic') + (h.ai && h.ai.verified ? ' (verified)' : ' (no AI request has succeeded)');
  }).catch(function () { $('badge').textContent = 'offline'; });
  api('/api/worlds').then(function (r) {
    if (r.status === 200) {
      S.worlds = r.body.worlds; S.genres = r.body.customGenres || [];
      var sel = $('cGenre'); S.genres.forEach(function (g) { var o = document.createElement('option'); o.value = g; o.textContent = g; sel.appendChild(o); });
      renderMenu();
    }
    else $('menuMsg').textContent = 'Could not load campaigns.';
  }).catch(function () { $('menuMsg').textContent = 'Could not reach the server. Reload to try again.'; });
})();
