/* Matatu Rush: TEST MODE checks in the browser (Playwright, file:// only). Called by tests/run-tests.cjs as section 16.
   Game state is only READ through window.MatatuRush; storage is prepared by writing localStorage before a page load.
   Covers: without the flag no tag and the real keys; with ?testmode=1 the tag at 320x568, 844x390 and 1280x720 inside the
   screen, clear of the HUD and the touch controls and never taking a click; the Depot wallet and the snapshot showing
   the unlocks; a real-click purchase and a Classic run ending with a new best that write only test keys; the reset.
   Screenshots go to out/testmode/. */
'use strict';
const fs = require('fs');
const path = require('path');

const PREFIX = 'matatuRush.testmode.';
const KEY = 'matatuRush.save', BAK = 'matatuRush.save.bak', BEST = 'matatuRush.best', MUTED = 'matatuRush.muted';
const VEH = ['tuk', 'car', 'mpv', 'van'];
const ROUTES = ['h1a', 'h1b', 'x12', 'h2a', 'h2b', 'x23', 'h3a', 'h3b'];
const SIZES = [[320, 568], [844, 390], [1280, 720]];
const t = (lic, trips) => ({ lic, trips, runs: trips, best: 0 });
const REAL_SAVE = JSON.stringify({ v: 1, rev: 7, cash: 4321, sel: { route: 'h1b', vehicle: 'car' }, vehicles: { tuk: { dist: 900 }, car: { dist: 300 } },
  routes: { h1a: t(1, 5), h1b: t(1, 2) }, flags: { headlights: 0 } });
const REAL = { [KEY]: REAL_SAVE, [BAK]: REAL_SAVE, [BEST]: '5', [MUTED]: '1' };

async function run(browser, h) {
  const { check, watch, waitFor, fontsReady, sleep, URL, OUT } = h;
  const SH = path.join(OUT, 'testmode');
  fs.mkdirSync(SH, { recursive: true });
  const G = 'testmode-ui';
  const all = (page) => page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
  async function open(ctx, label, query, prep) {
    const page = await ctx.newPage(); watch(page, label);
    await page.goto(URL);
    await page.waitForFunction(() => !!window.MatatuRush);
    await page.evaluate((data) => { localStorage.clear(); for (const k of Object.keys(data)) localStorage.setItem(k, data[k]); }, prep === undefined ? REAL : prep);
    await page.goto(URL + (query || ''));
    await page.waitForFunction(() => !!window.MatatuRush);
    await fontsReady(page);
    await sleep(200);
    return page;
  }
  const realSame = (st) => Object.keys(REAL).every((k) => st[k] === REAL[k]);

  /* ===== 16a. Off by default ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await open(ctx, 'tm-off', '?career=trip');
    const s = await page.evaluate(() => window.MatatuRush.snapshot());
    const tag = await page.$('#testModeTag');
    const st = await all(page);
    check(G, 'off by default: no TEST MODE tag, no testMode key in the snapshot (ordinary output unchanged), the real save loaded (wallet KSh 4,321, no van), no test key in storage',
      !tag && !('testMode' in s) && s.progress.save.cash === 4321 && !s.progress.save.vehicles.van && Object.keys(st).every((k) => k.indexOf(PREFIX) !== 0) && realSame(st),
      { cash: s.progress.save.cash, keys: Object.keys(st) });
    await ctx.close();
  }

  /* ===== 16b. The tag at three sizes, the Depot with the unlocks, a trip HUD ===== */
  const rows = [];
  for (const [w, hh] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: hh }, hasTouch: w < 900 });
    const page = await open(ctx, 'tm-tag-' + w, '?testmode=1&career=trip');
    const row = { size: w + 'x' + hh };
    const s = await page.evaluate(() => window.MatatuRush.snapshot());
    row.testMode = s.testMode;
    row.wallet = await page.evaluate(() => { const e = document.querySelector('#depot') || document.body; return /KSh 1,000,000/.test(e.innerText); });
    const tagInfo = () => page.evaluate(() => {
      const e = document.getElementById('testModeTag'); if (!e) return null;
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      /* every visible button: the tag must not cover any of them */
      const over = [...document.querySelectorAll('button')].filter((b) => { const q = b.getBoundingClientRect(); return q.width > 0 && q.height > 0 && getComputedStyle(b).visibility !== 'hidden' &&
        q.x < r.right && q.right > r.x && q.y < r.bottom && q.bottom > r.y; }).map((b) => b.id || b.className);
      return { text: e.textContent, x: r.x, y: r.y, w: r.width, h: r.height, pe: cs.pointerEvents, visible: cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.5,
        font: parseFloat(cs.fontSize), hitTag: hit === e, over };
    });
    row.depot = await tagInfo();
    await page.screenshot({ path: path.join(SH, '16b-depot-' + w + 'x' + hh + '.png') });
    /* a Career trip in the endorsed van on a rural route: the HUD and the touch controls */
    await page.goto(URL + '?testmode=1&career=1&trip=h2b&vehicle=van&autopilot=1');
    await page.waitForFunction(() => !!window.MatatuRush);
    await waitFor(page, (x) => x.mode === 'running' && x.dist > 2, 8000, 'test mode trip started');
    row.trip = await tagInfo();
    await page.screenshot({ path: path.join(SH, '16b-trip-' + w + 'x' + hh + '.png') });
    const inside = (r) => !!r && r.x >= 0 && r.y >= 0 && r.x + r.w <= w + 0.5 && r.y + r.h <= hh + 0.5;
    row.ok = row.testMode === true && row.wallet && [row.depot, row.trip].every((r) => r && r.text === 'TEST MODE' && r.visible && inside(r) && r.pe === 'none' && !r.hitTag && r.font >= 14 && r.over.length === 0);
    rows.push(row);
    await ctx.close();
  }
  check(G, 'tag: TEST MODE shows at 320x568, 844x390 and 1280x720 in the Depot and on a trip, inside the screen, at least 14 px (the README floor for visible text), covering no button and never the target of a click or touch (pointer-events none); the Depot wallet reads KSh 1,000,000',
    rows.every((r) => r.ok), rows.map((r) => ({ size: r.size, ok: r.ok, depot: r.depot, trip: r.trip && { over: r.trip.over, hitTag: r.trip.hitTag } })));

  /* ===== 16c. Everything owned, a real-click purchase and a Classic run write only test keys ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await open(ctx, 'tm-iso', '?testmode=1&career=parts&preview=van&part=k:hoot2');
    const s = (await page.evaluate(() => window.MatatuRush.snapshot())).progress.save;
    const hootTxt = await page.evaluate(() => { const e = document.querySelector('[data-part="k:hoot2"] .mb'); return e ? e.textContent : ''; });
    check(G, 'unlocks in the page: every route licensed, all four classes owned (Taxi and the van included), every kit owned on the van, Headlights, hubs 2 and 3 reached with permits; the Melody horn card is not for sale (' + hootTxt + ')',
      ROUTES.every((r) => s.routes[r] && s.routes[r].lic === 1) && VEH.every((v) => !!s.vehicles[v]) && ['sndS', 'sndM', 'hoot1', 'hoot2', 'trim1', 'trim2'].every((k) => s.vehicles.van.looks.indexOf(k) >= 0) &&
      s.flags.headlights === 1 && ['H1', 'H2', 'H3'].every((x) => s.hubs[x] && s.hubs[x].stagePermit === 1) && s.routes.h2b.endorse === 1 && !/Buy|KSh/.test(hootTxt), { hootTxt });
    await page.goto(URL + '?testmode=1&career=parts&preview=van&part=p:engine');
    await page.waitForFunction(() => !!window.MatatuRush);
    await sleep(200);
    const cash0 = (await page.evaluate(() => window.MatatuRush.snapshot())).progress.save.cash;
    await page.click('#btnPartBuy');
    if (await page.$('#btnPartYes')) await page.click('#btnPartYes');
    await sleep(200);
    const after = (await page.evaluate(() => window.MatatuRush.snapshot())).progress.save;
    /* a Classic run with no steering: it ends with a crash and a new best over the empty test best */
    await page.goto(URL + '?testmode=1&autostart=1&seed=42');
    await page.waitForFunction(() => !!window.MatatuRush);
    const end = await waitFor(page, (x) => x.mode === 'gameover', 90000, 'test mode Classic game over');
    const st = await all(page);
    check(G, 'isolation: an engine tier bought by real clicks and a Classic run ending with a new best are written under ' + PREFIX + ' only; the real save, backup, Classic best ("5") and mute ("1") are unchanged',
      after.vehicles.van.up.engine === 1 && after.cash < cash0 && end.newBest === true && st[PREFIX + BEST] === String(end.best) && JSON.parse(st[PREFIX + KEY]).vehicles.van.up.engine === 1 && realSame(st) &&
      Object.keys(st).every((k) => k.indexOf(PREFIX) === 0 || k in REAL), { engine: after.vehicles.van.up.engine, best: end.best, keys: Object.keys(st) });
    /* the same tab without the flag: the real game is as it was */
    await page.goto(URL + '?career=trip');
    await page.waitForFunction(() => !!window.MatatuRush);
    const r = await page.evaluate(() => window.MatatuRush.snapshot());
    check(G, 'isolation: reloaded without the flag, the game shows the real save (KSh 4,321, no van), Classic best 5 and mute on, and no tag',
      r.progress.save.cash === 4321 && !r.progress.save.vehicles.van && r.best === 5 && r.audio.muted === true && !(await page.$('#testModeTag')), { cash: r.progress.save.cash, best: r.best });

    /* ===== 16d. Reset ===== */
    await page.goto(URL + '?testmode=1&testreset=1&career=trip');
    await page.waitForFunction(() => !!window.MatatuRush);
    await sleep(200);
    const z = await page.evaluate(() => ({ s: window.MatatuRush.snapshot(), href: location.href }));
    const st2 = await all(page);
    check(G, 'reset: ?testmode=1&testreset=1 wipes the test keys (the bought engine and the test best are gone), seeds a fresh test save with everything owned, keeps every real key, and drops testreset from the address',
      z.s.testMode && z.s.progress.save.vehicles.van.up.engine === 0 && z.s.progress.save.cash === 1000000 && VEH.every((v) => !!z.s.progress.save.vehicles[v]) &&
      !(PREFIX + BEST in st2) && realSame(st2) && !/testreset/.test(z.href) && /testmode=1/.test(z.href), { href: z.href.split('?')[1], keys: Object.keys(st2) });
    await ctx.close();
  }
}

module.exports = { run };
