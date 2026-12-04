// Real-browser acceptance test. Usage: BASE=http://localhost:3111 SHOTS=/dir node scripts/browser-qa.cjs
const { chromium, devices } = require('playwright');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:3111';
const SHOTS = process.env.SHOTS || '/tmp';
const results = [];
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (detail && !ok ? '  -> ' + detail : '')); };

const MSGS = ['Try to find out what your roots are', 'What do you recommend I should do', 'Find out what your roots are', 'Story direction: What do I do next then?', 'I’m confused on what I should be doing', 'H', 'Cultivate', 'Show me my stats'];

function watch(page, tag, sink) {
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') sink.push(`${tag} console.${m.type()}: ${m.text()}`); });
  page.on('pageerror', e => sink.push(`${tag} pageerror: ${e.message}`));
  page.on('requestfailed', r => { if (!r.failure().errorText.includes('ABORTED_BY_TEST')) sink.push(`${tag} requestfailed: ${r.url()} ${r.failure().errorText}`); });
  page.on('response', r => { if (r.status() >= 400 && !/\/api\/story$/.test(r.url())) sink.push(`${tag} http ${r.status()} ${r.url()}`); });
}
async function openCultivation(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.world');
  await page.locator('#worlds .world', { hasText: 'Hollow Star' }).click();
  await page.waitForSelector('#chips .chip');
}
async function send(page, text, how = 'enter') {
  const before = await page.locator('.msg.g').count();
  await page.fill('#msg', text);
  if (how === 'enter') await page.press('#msg', 'Enter'); else await page.click('#send');
  await page.waitForFunction(n => document.querySelectorAll('.msg.g').length > n && !document.querySelector('#send').disabled, before, { timeout: 15000 });
}
const turnOf = async page => { await page.evaluate(() => { document.getElementById('panel').hidden = false; document.getElementById('statsBtn').click(); document.getElementById('statsBtn').click(); }); return page.evaluate(() => { const m = document.getElementById('panel').textContent.match(/Turn: (\d+)/); return m ? +m[1] : -1; }); };


async function inView(page, label) {
  const o = await page.evaluate(() => ['msg', 'send', 'moreBtn'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return { id, top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight }; }));
  const bad = o.filter(x => x.bottom > x.vh || x.top < 0);
  const clipped = await page.evaluate(() => [...document.querySelectorAll('#chips .chip')].filter(c => { const r = c.getBoundingClientRect(), p = c.parentElement.getBoundingClientRect(); return r.bottom > p.bottom + 1 || c.offsetParent === null; }).length);
  check(`${label}: no suggestion chip is clipped`, clipped === 0, clipped);
  check(`${label}: input + tools visible without scrolling`, bad.length === 0, JSON.stringify(bad));
}
async function audit(page, label) {
  const o = await page.evaluate(() => {
    const vis = e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const small = [...document.querySelectorAll('button, textarea, input:not([type=file])')].filter(vis).map(e => { const r = e.getBoundingClientRect(); return { id: e.id || e.className, w: Math.round(r.width), h: Math.round(r.height) }; }).filter(r => r.h < 44 || r.w < 44);
    const over = [...document.querySelectorAll('body *')].filter(vis).filter(e => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('#log')).map(e => e.tagName + '#' + e.id + '.' + e.className).slice(0, 5);
    const fs = parseFloat(getComputedStyle(document.getElementById('msg')).fontSize);
    return { sw: document.documentElement.scrollWidth, iw: innerWidth, small, over, fs };
  });
  check(`${label}: no horizontal overflow`, o.sw <= o.iw && o.over.length === 0, JSON.stringify(o));
  check(`${label}: all touch targets >= 44px`, o.small.length === 0, JSON.stringify(o.small));
  check(`${label}: input font >= 16px (no iOS zoom)`, o.fs >= 16, o.fs);
}

(async () => {
  const browser = await chromium.launch();
  const problems = [];      // clean sessions: must stay empty
  const injected = [];      // sessions where we deliberately break the network / tamper saves

  // ---------- Desktop: full flow, keyboard only
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage(); watch(page, 'desktop', problems);
    const storyReqs = []; page.on('request', r => { if (/\/api\/story$/.test(r.url())) storyReqs.push(r.postDataJSON()); });
    await page.goto(BASE, { waitUntil: 'networkidle' });
    check('desktop: menu lists 6 campaigns', (await page.locator('#worlds .world').count()) === 6);
    check('desktop: badge says built-in narrator (no AI claimed)', /Built-in/.test(await page.textContent('#badge')), await page.textContent('#badge'));
    await page.locator('#worlds .world', { hasText: 'Hollow Star' }).click();
    await page.waitForSelector('#chips .chip');
    check('desktop: intro + suggestions shown', (await page.locator('#chips .chip').count()) >= 2);
    await audit(page, 'desktop'); await inView(page, 'desktop');
    await page.screenshot({ path: `${SHOTS}/desktop-start.png` });

    for (const m of MSGS) await send(page, m);
    const log = await page.textContent('#log');
    check('desktop: no internal instruction leaked into the log', !/Resolve this action concretely|something in the world must react/i.test(log));
    check('desktop: final turn is 3', (await turnOf(page)) === 3, await turnOf(page));
    check('desktop: story requests carried recent history', storyReqs.slice(-1)[0].recentTurns.length >= 6, JSON.stringify(storyReqs.slice(-1)[0].recentTurns?.length));
    check('desktop: every request had a requestId', storyReqs.filter(r => r.message !== 'What should I do?' && r.message !== 'help').every(r => /^[0-9a-f]{24}$/.test(r.requestId)));
    const last = await page.locator('.msg.g').last().textContent();
    check('desktop: stats message shows real values', /HP: \d+\/\d+/.test(last) && /Qi: \d+\/\d+/.test(last) && /Realm: Body Tempering/.test(last), last.slice(0, 200));
    await page.screenshot({ path: `${SHOTS}/desktop-after-regression.png` });

    // chip click advances / informs
    const chip = page.locator('#chips .chip').first(); const chipText = await chip.textContent();
    await chip.click(); await page.waitForFunction(() => !document.querySelector('#send').disabled);
    check('desktop: suggestion chip works (' + chipText + ')', (await page.locator('.msg.p').last().textContent()).length > 0);

    // reload persistence
    const t1 = await turnOf(page);
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('#worlds .world', { hasText: 'saved game' }).first().click();
    await page.waitForSelector('#chips .chip');
    check('desktop: reload restores save', (await turnOf(page)) === t1 && (await page.locator('.msg').count()) > 8, `${await turnOf(page)} vs ${t1}`);

    // double-click send => one request
    const n0 = storyReqs.length; const tBefore = await turnOf(page);
    await page.fill('#msg', 'Cultivate'); await page.evaluate(() => { const b = document.getElementById('send'); b.click(); b.click(); b.click(); });
    await page.waitForFunction(() => !document.querySelector('#send').disabled);
    check('desktop: triple-click Send submits exactly once', storyReqs.length - n0 === 1, storyReqs.length - n0);
    const tAfter = await turnOf(page); check('desktop: turn advanced at most once', tAfter - tBefore <= 1, `${tBefore}->${tAfter}`);

    // dice + export + keyboard focus
    await page.click('#moreBtn'); await page.click('#roll'); await page.waitForFunction(() => /d20: \d+/.test(document.getElementById('log').textContent));
    check('desktop: dice roll displays', true);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export')]);
    const saved = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    check('desktop: export is valid JSON save', saved.id === 'h' && saved.state.v === 2);
    check('desktop: exported save has no hidden-GM plaintext', !/Han Zhuo|siphon|alert/.test(JSON.stringify(saved)));
    await ctx.close();
  }

  // ---------- Failure injection: lost response, retry exactly once
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage(); watch(page, 'retry', injected);
    await openCultivation(page);
    let calls = 0, ids = [];
    await page.route('**/api/story', async route => {
      const body = route.request().postDataJSON(); calls++; ids.push(body.requestId);
      if (calls === 1) { await route.fetch(); await route.abort('failed'); }   // server processed it, browser never got the answer
      else await route.continue();
    });
    await page.fill('#msg', 'Cultivate'); await page.press('#msg', 'Enter');
    await page.waitForSelector('#notice:not([hidden])');
    check('retry: user told the action was not lost', /Retry/.test(await page.textContent('#notice')));
    check('retry: button now says Retry', (await page.textContent('#send')) === 'Retry');
    await page.click('#send'); await page.waitForFunction(() => document.querySelector('#send').textContent === 'Send');
    check('retry: same requestId reused', ids.length === 2 && ids[0] === ids[1], ids.join(','));
    check('retry: action applied exactly once (turn 1)', (await turnOf(page)) === 1, await turnOf(page));
    check('retry: player message shown once', (await page.locator('.msg.p', { hasText: 'Cultivate' }).count()) === 1);
    await ctx.close();
  }

  // ---------- Two tabs, corrupted save
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const A = await ctx.newPage(), B = await ctx.newPage(); watch(A, 'tabA', injected); watch(B, 'tabB', injected);
    await openCultivation(A); await openCultivation(B);
    await send(A, 'Cultivate'); await send(A, 'Rest');
    await send(B, 'Cultivate');    // B started from turn 0 but A already reached turn 2
    check('tabs: second tab adopts newer state instead of overwriting it', (await turnOf(B)) === 3, await turnOf(B));
    check('tabs: user informed', /another tab/i.test(await B.textContent('#notice')));
    await A.evaluate(() => localStorage.setItem('irm2:save:h', '{not json'));
    await A.evaluate(() => localStorage.removeItem('irm2:save:h:bak'));
    await A.reload({ waitUntil: 'networkidle' });
    await A.locator('#worlds .world', { hasText: 'Hollow Star' }).click(); await A.waitForSelector('#chips .chip');
    check('corrupt save: game still opens (fresh start) with a notice', /damaged/i.test(await A.textContent('#notice')) && (await turnOf(A)) === 0);
    // tampered save in localStorage is rejected by the server and surfaced
    const tampered = await B.evaluate(() => { const o = JSON.parse(localStorage.getItem('irm2:save:h')); o.state.stats.xp = 99999; localStorage.setItem('irm2:save:h', JSON.stringify(o)); return true; });
    await B.reload({ waitUntil: 'networkidle' }); await B.locator('#worlds .world', { hasText: 'Hollow Star' }).click();
    await B.waitForSelector('#notice:not([hidden])');
    check('tampered save: rejected with a clear message', /rules cannot produce|not used/i.test(await B.textContent('#notice')), await B.textContent('#notice'));
    await ctx.close();
  }

  // ---------- iPhone viewport
  {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    const page = await ctx.newPage(); watch(page, 'iphone', problems);
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await audit(page, 'iphone menu');
    await page.screenshot({ path: `${SHOTS}/iphone-menu.png` });
    await page.locator('#worlds .world', { hasText: 'Hollow Star' }).tap(); await page.waitForSelector('#chips .chip');
    for (const m of MSGS.slice(0, 5)) await send(page, m, 'click');
    await page.tap('#statsBtn');
    await audit(page, 'iphone game');
    await page.tap('#statsBtn'); await inView(page, 'iphone (panel closed)'); await page.tap('#statsBtn'); await inView(page, 'iphone (panel open)'); await page.tap('#statsBtn');
    check('iphone: final turn after 5 msgs is 2', (await turnOf(page)) === 2, await turnOf(page));
    await page.screenshot({ path: `${SHOTS}/iphone-game.png` });
    await ctx.close();
  }

  // ---------- Game browser, custom adventure, ending (iPhone viewport, real taps)
  {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    const page = await ctx.newPage(); watch(page, 'iphone2', problems);
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.waitForSelector('#worlds .world');
    await page.fill('#q', 'cultivation'); 
    const nSearch = await page.locator('#worlds .world').count();
    check('menu: search narrows the list', nSearch >= 1 && nSearch < 6, nSearch);
    await page.fill('#q', 'zzzz-nothing');
    check('menu: empty search shows a message', /No adventures match/.test(await page.textContent('#menuMsg')));
    await page.fill('#q', '');
    await page.locator('.gchip', { hasText: 'Mystery' }).tap();
    const nGen = await page.locator('#worlds .world').count();
    check('menu: genre filter works', nGen >= 1 && nGen < 6, nGen);
    await page.locator('.gchip', { hasText: 'All' }).tap();
    await page.tap('#createBtn');
    await page.selectOption('#cGenre', 'Mystery');
    await page.fill('#cSetting', 'Neon Harbor'); await page.fill('#cHero', 'Rin'); await page.fill('#cCompanion', 'Sam'); await page.fill('#cGoal', 'find my missing brother');
    await page.tap('#cGo'); await page.waitForSelector('#chips .chip');
    check('custom: adventure starts with suggestions', (await page.locator('#chips .chip').count()) >= 1);
    check('custom: premise mentions the setting', /Neon Harbor/.test(await page.textContent('#log')));
    let ended = false, moves = 0;
    for (; moves < 25 && !ended; moves++) {
      const fin = page.locator('#chips .chip.finale').first();
      const chip = (await fin.count()) ? fin : page.locator('#chips .chip').first();
      const before = await page.locator('.msg.g').count();
      await chip.tap();
      await page.waitForFunction(n => document.querySelectorAll('.msg.g').length > n && !document.querySelector('#send').disabled, before, { timeout: 15000 });
      ended = await page.isVisible('#ending');
    }
    check('custom: tapping suggestions reaches an ending screen', ended, `moves=${moves}`);
    check('custom: ending shows title and stars', /The End/.test(await page.textContent('#endTitle')) && /★/.test(await page.textContent('#endStars')));
    await page.screenshot({ path: `${SHOTS}/iphone-ending.png` });
    await page.reload({ waitUntil: 'networkidle' });
    check('custom: finished game appears under Continue after reload', await page.isVisible('#continueBox'));
    await page.locator('#continueList .world').first().tap();
    await page.waitForSelector('#ending:not([hidden])');
    check('custom: ending screen restored on reload', true);
    await page.tap('#again'); await page.waitForSelector('#ending', { state: 'hidden' });
    check('custom: Play again starts a fresh game', (await page.locator('.msg.p').count()) === 0);
    await page.tap('#moreBtn');
    check('tools: More toggles the tools panel', await page.isVisible('#restart'));
    await ctx.close();
  }

  const failed = results.filter(r => !r.ok);
  check('no console errors / page errors / failed requests in the clean desktop + iPhone sessions', problems.length === 0, problems.slice(0, 6).join(' | '));
  console.log(`\n(expected noise from deliberately injected failures: ${injected.length} console/network events)`);
  console.log(`${results.filter(r => r.ok).length}/${results.length} passed`);
  await browser.close();
  process.exit(results.some(r => !r.ok) ? 1 : 0);
})().catch(e => { console.error('SCRIPT ERROR', e); process.exit(2); });
