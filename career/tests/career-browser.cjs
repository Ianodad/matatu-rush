/* Matatu Rush: phase 2 Career checks in the browser (Playwright, file:// only). Called by tests/run-tests.cjs as
   section 9. Everything is driven by real clicks and keys; game state is only READ through window.MatatuRush.

   Storage is prepared the way GAME-SYSTEM 12.7 asks: by writing localStorage before a page load. A small init script
   (LS_SPY) wraps Storage.prototype to count writes per key and, for the mid-session test only, to make setItem throw
   on demand. It never touches game state. Screenshots go to out/career/. */
'use strict';
const fs = require('fs');
const path = require('path');

const KEY = 'matatuRush.save', BAK = 'matatuRush.save.bak', BEST = 'matatuRush.best', MUTED = 'matatuRush.muted';

/* runs in the page before any game script */
const LS_SPY = () => {
  const SP = Storage.prototype, set = SP.setItem, get = SP.getItem;
  const spy = window.__ls = { sets: {}, gets: 0, fail: false };
  SP.setItem = function (k, v) {
    if (spy.fail) throw new DOMException('quota exceeded', 'QuotaExceededError');
    if (k !== 'matatuRush.__probe') spy.sets[k] = (spy.sets[k] || 0) + 1;
    return set.call(this, k, v);
  };
  SP.getItem = function (k) { spy.gets++; return get.call(this, k); };
  spy.raw = (k) => get.call(window.localStorage, k);
};

/* every visible item in the root is on screen and unclipped, and the root does not scroll */
const CLIP = ([rootId, sel]) => {
  const root = document.getElementById(rootId);
  const items = Array.from(root.querySelectorAll(sel)).filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  const bad = [];
  for (const el of items) {
    const r = el.getBoundingClientRect();
    const inView = r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5 && r.width > 0;
    const clipped = el.scrollWidth > el.clientWidth + 1 || (el.tagName === 'BUTTON' && el.scrollHeight > el.clientHeight + 1);
    if (!inView || clipped) bad.push({ el: el.id || el.className || el.tagName, top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), clipped });
  }
  return { n: items.length, bad, scrolls: root.scrollHeight > root.clientHeight + 1, sideways: document.documentElement.scrollWidth > innerWidth };
};

async function run(browser, h) {
  const { check, watch, snap, waitFor, drive, keySteer, fontAudit, fontsReady, sleep, URL, OUT } = h;
  const SH = path.join(OUT, 'career');
  fs.mkdirSync(SH, { recursive: true });
  const shot = (page, name) => page.screenshot({ path: path.join(SH, name + '.png') });
  const desktop = { viewport: { width: 1280, height: 720 } };
  const G = 'career-ui';

  async function open(ctx, label, query, prep) {
    const page = await ctx.newPage(); watch(page, label);
    if (prep) {
      await page.goto(URL);
      await page.waitForFunction(() => !!window.MatatuRush);
      await page.evaluate((items) => { localStorage.clear(); for (const k in items) localStorage.setItem(k, items[k]); }, prep);
    }
    await page.goto(URL + (query || ''));
    await page.waitForFunction(() => !!window.MatatuRush);
    await fontsReady(page);
    await sleep(250);
    return page;
  }
  const spy = (page) => page.evaluate(() => ({ sets: Object.assign({}, window.__ls.sets), gets: window.__ls.gets, raw: window.__ls.raw('matatuRush.save'), bak: window.__ls.raw('matatuRush.save.bak'), best: window.__ls.raw('matatuRush.best'), muted: window.__ls.raw('matatuRush.muted') }));
  const txt = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; }, sel);
  const visible = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && !e.closest('[hidden]'); }, sel);
  const ksh = (n) => 'KSh ' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  async function toDepot(page) { await page.click('#btnCareer'); await waitFor(page, (x) => x.screen === 'depot', 2000, 'depot'); }
  async function quickTrip(page, ms) {
    await page.click('#tabTrip');
    await page.click('#btnDrive');
    await waitFor(page, (x) => x.mode === 'running', 3000, 'career running');
    await sleep(ms || 2500);
    await page.keyboard.press('p');
    await waitFor(page, (x) => x.mode === 'paused', 2000, 'career paused');
    await page.click('#btnQuit');
    return waitFor(page, (x) => x.screen === 'depot', 2000, 'back to depot');
  }

  /* ===== 9a. Title to Depot to Base, then a Career crash run with real keys ===== */
  {
    const ctx = await browser.newContext(desktop);
    await ctx.addInitScript(LS_SPY);
    const page = await open(ctx, 'career-crash', '?seed=5', { [BEST]: '5', [MUTED]: '1' });
    check(G, 'title has a Career button beside the Classic Start, and the title best line is still the Classic record', await visible(page, '#btnCareer') && (await txt(page, '#btnCareer')) === 'Career' && /KSh 5$/.test(await txt(page, '#titleBest')));
    await toDepot(page);
    const t0 = await snap(page); await sleep(1000); const t1 = await snap(page);
    const sp0 = await spy(page);
    check(G, 'Career opens the Depot; nothing on the Depot screen runs the simulation (tick frozen, mode title) and opening it writes nothing',
      t1.screen === 'depot' && t1.mode === 'title' && t1.tick === t0.tick && t1.tick === 0 && Object.keys(sp0.sets).length === 0 && (await txt(page, '#dWallet')) === 'KSh 0', { tick: [t0.tick, t1.tick], sets: sp0.sets });
    await page.click('#tabBase'); await sleep(150);
    const base = await page.evaluate(() => ({
      tiles: Array.from(document.querySelectorAll('#strip .tile')).map((t) => t.textContent.trim()),
      sectionWords: /Performance|Comfort|Night lights|Looks|Workshop|Upgrades/.test(document.getElementById('paneBase').textContent),
      headers: document.querySelectorAll('#paneBase h3, #paneBase h4, #paneBase section').length,
      canvas: (() => { const c = document.getElementById('pvCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; })()
    }));
    /* phase 3 adds the MPV and the van to the strip (was two tiles in phase 2), each locked until its hub is reached */
    /* phase 4 follow-up (Ian, 6:39 PM): the rank-2 vehicle (id car) is shown as "Taxi" (was "Shared car") */
    check(G, 'Base is the Garage tab from its first build: a vehicle strip (tuk tuk owned, taxi KSh 12,000, MPV and van locked behind their hubs), a drawn preview, and no empty section headers',
      base.tiles.length === 4 && /Tuk tuk.*Owned/.test(base.tiles[0]) && /Taxi.*KSh 12,000/.test(base.tiles[1]) && /MPV.*Reach Murang'a town/.test(base.tiles[2]) &&
      /van.*Reach Thika/.test(base.tiles[3]) && base.canvas > 1000 && !base.sectionWords && base.headers === 0, base);
    await page.click('[data-vehicle="car"]'); await sleep(150);
    const prevSets = (await spy(page)).sets;
    check(G, 'previewing the taxi shows its stats and the locked reason "KSh 12,000 short", with no buy button and no write',
      /^Taxi/.test(await txt(page, '#pvName')) && /4 paying/.test(await txt(page, '#pvStats')) && /KSh 12,000 short/.test(await txt(page, '#pvAction')) &&
      !(await visible(page, '#btnBuy')) && Object.keys(prevSets).length === 0, prevSets);
    await shot(page, 'c01-base-locked-1280x720');
    await page.click('#tabTrip');
    await page.click('#btnDrive');
    let s = await waitFor(page, (x) => x.mode === 'running', 3000, 'career run');
    await sleep(400);
    const hudZone = await txt(page, '#zone'), hornLbl = await txt(page, '#hornLbl');
    check(G, 'Drive starts the village loop in the tuk tuk: Career config in the loadout (450 unit trip), tuk tuk sprite, HUD "STOP 1 OF 3", horn labelled HOOT',
      s.loadout && s.loadout.route === 'h1a' && s.loadout.vehicle === 'tuk' && s.loadout.config.tripLen === 450 && s.loadout.config.recordBest === false && s.playerSprite === 'tuk' &&
      hudZone === 'STOP 1 OF 3' && /^HOOT!?$/.test(hornLbl) && s.maxHealth === 3, { zone: hudZone, horn: hornLbl, sprite: s.playerSprite });
    await shot(page, 'c02-career-tuk-1280x720');
    const out = await drive(page, { ms: 90000, mode: 'seek', want: new Set(['pothole', 'boda']), steer: keySteer(page) });
    await page.waitForSelector('#over:not([hidden])', { timeout: 4000 });
    s = await snap(page);
    const sp = await spy(page), save = JSON.parse(sp.raw || 'null');
    const over = await page.evaluate(() => ({ h: document.getElementById('overH').textContent, banked: document.getElementById('oBanked').textContent, wallet: document.getElementById('oWallet').textContent, bonus: document.getElementById('oBonus').textContent, menu: document.getElementById('btnMenu').textContent, bestLbl: document.getElementById('oBestLbl').textContent }));
    check(G, 'crash: the run fare is banked in one write of matatuRush.save (rev 1), before the result screen; no trip bonus',
      out.s.mode === 'gameover' && s.endReason === 'crash' && save && save.cash === s.score && save.rev === 1 && sp.sets[KEY] === 1 && save.routes.h1a.runs === 1 && save.routes.h1a.trips === 0 && s.career.result.banked === s.score,
      { score: s.score, save: save && { cash: save.cash, rev: save.rev }, sets: sp.sets });
    check(G, 'Career result screen: Trip bonus, Banked, Wallet and Route best rows, a Depot button', over.banked === ksh(s.score) && over.wallet === ksh(s.score) && over.bonus === 'KSh 0' && over.menu === 'Depot' && over.bestLbl === 'Route best' && over.h === 'MWISHO WA SAFARI', over);
    const of = await fontAudit(page);
    check(G, 'Career result screen: every visible text is at least 14 px', of.bad.length === 0 && of.n > 10, { n: of.n, bad: of.bad });
    check(G, 'Classic best and mute keys are untouched by Career with working storage (still "5" and "1", never written)', sp.best === '5' && sp.muted === '1' && !sp.sets[BEST] && !sp.sets[MUTED] && s.best === 5, { best: sp.best, muted: sp.muted, sets: sp.sets });
    await shot(page, 'c03-career-crash-result-1280x720');
    /* persistence across a reload */
    await page.reload(); await page.waitForFunction(() => !!window.MatatuRush); await sleep(200);
    await toDepot(page);
    const r = await snap(page);
    check(G, 'reload: the wallet and the run count come back in the Depot', (await txt(page, '#dWallet')) === ksh(save.cash) && r.progress.save.cash === save.cash && r.progress.save.routes.h1a.runs === 1 && r.progress.save.rev === 1);
    /* Classic is unchanged after Career */
    await page.click('#btnDepotMenu');
    await waitFor(page, (x) => x.screen === 'title', 2000, 'title');
    await page.keyboard.press('Enter');
    const c = await waitFor(page, (x) => x.mode === 'running', 3000, 'classic');
    check(G, 'Classic after Career: no Career config (no loadout, no endReason in the snapshot), the matatu sprite, Nairobi zone names', c.loadout === null && c.endReason === undefined && c.playerSprite === 'van' && c.zone === 'TOM MBOYA ST' && c.career === null);
    const before = await spy(page);
    const cl = await drive(page, { ms: 90000, mode: 'seek', want: new Set(['pothole', 'boda', 'askari']), steer: keySteer(page) });
    await page.waitForSelector('#over:not([hidden])', { timeout: 4000 });
    const after = await spy(page), co = await snap(page);
    check(G, 'Classic Rush never writes the Career save, and still records its own best through matatuRush.best',
      cl.s.mode === 'gameover' && after.raw === before.raw && (after.sets[KEY] || 0) === (before.sets[KEY] || 0) && !after.sets[BAK] &&
      after.best === String(Math.max(5, co.score)) && (await txt(page, '#overH')) === 'MWISHO WA SAFARI' && (await txt(page, '#btnMenu')) === 'Menu' && co.career === null,
      { score: co.score, best: after.best });
    await ctx.close();
  }

  /* ===== 9b. Depot and Base layout at the four sizes ===== */
  {
    const sizes = [[320, 568, true], [844, 390, true], [390, 844, true], [1280, 720, false]];
    const prep = { [KEY]: JSON.stringify({ v: 1, rev: 2, cash: 12500 }) };
    for (const [w, hh, touch] of sizes) {
      const tag = w + 'x' + hh;
      const ctx = await browser.newContext({ viewport: { width: w, height: hh }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
      const page = await open(ctx, 'career-layout-' + tag, '?career=1', prep);
      const s0 = await snap(page);
      const trip = await page.evaluate(CLIP, ['depot', '.h2, .wallet, .tab, .route, .rfacts div, .actions button']);
      const tf = await fontAudit(page);
      check(G, tag + ' Depot Trip tab: wallet, tabs, route card and Drive fully on screen, nothing clipped, no scrolling, text at least 14 px',
        s0.screen === 'depot' && trip.n >= 9 && trip.bad.length === 0 && !trip.scrolls && !trip.sideways && tf.bad.length === 0, { trip, font: { min: tf.min, bad: tf.bad } });
      await shot(page, 'c1-' + tag + '-depot-trip');
      await page.click('#tabBase'); await sleep(120);
      await page.click('[data-vehicle="car"]'); await sleep(120);
      const bs = await page.evaluate(CLIP, ['depot', '.tab, .tile, .pvc, .pvn, .pvs div, .pva button']);
      const bf = await fontAudit(page);
      check(G, tag + ' Base tab: vehicle strip, preview canvas, stat panel and Buy fully on screen, nothing clipped, no scrolling, text at least 14 px',
        bs.n >= 12 && bs.bad.length === 0 && !bs.scrolls && !bs.sideways && bf.bad.length === 0 && await visible(page, '#btnBuy'), { base: bs, font: { min: bf.min, bad: bf.bad } });
      await shot(page, 'c2-' + tag + '-base');
      await page.click('#btnBuy'); await sleep(120);
      const cf = await page.evaluate(CLIP, ['depot', '.tab, .tile, .pvc, .pva button, .ask']);
      const cff = await fontAudit(page);
      check(G, tag + ' Base confirm step: the question repeats the price and the wallet after, Buy and Cancel on screen, text at least 14 px',
        /KSh 12,000\? Wallet after: KSh 500\./.test(await txt(page, '#buyAsk')) && cf.bad.length === 0 && !cf.scrolls && cff.bad.length === 0, { cf, font: cff.bad });
      await shot(page, 'c3-' + tag + '-base-confirm');
      const s1 = await snap(page);
      check(G, tag + ' Depot and Base: the simulation never ran (tick 0, mode title)', s1.tick === 0 && s1.mode === 'title' && s1.screen === 'depot');
      await ctx.close();
    }
  }

  /* ===== 9c. Purchase in Base, then the car on the road ===== */
  {
    const ctx = await browser.newContext(desktop);
    await ctx.addInitScript(LS_SPY);
    const prep = { [KEY]: JSON.stringify({ v: 1, rev: 3, cash: 12500 }), [BEST]: '40' };
    const page = await open(ctx, 'career-buy', '?seed=8', prep);
    await toDepot(page);
    await page.click('#tabBase');
    await page.click('[data-vehicle="car"]');
    await page.click('#btnBuy');
    await page.click('#btnBuyNo');
    await page.click('#btnBuy');
    const pre = await spy(page);
    check(G, 'previews, the buy prompt and Cancel write nothing', Object.keys(pre.sets).length === 0 && JSON.parse(pre.raw).rev === 3, pre.sets);
    await page.click('#btnBuyYes'); await sleep(150);
    const sp = await spy(page), save = JSON.parse(sp.raw);
    check(G, 'Buy the taxi: one write, cash and ownership change together (KSh 12,500 to KSh 500, rev 3 to 4), the taxi is set for the next trip',
      sp.sets[KEY] === 1 && save.cash === 500 && !!save.vehicles.car && save.rev === 4 && save.sel.vehicle === 'car' && (await txt(page, '#dWallet')) === 'KSh 500' &&
      /Owned/.test(await txt(page, '[data-vehicle="car"]')) && /next trip/i.test(await txt(page, '#pvAction')) && JSON.parse(sp.bak).cash === 12500, { sets: sp.sets, cash: save.cash });
    await shot(page, 'c04-base-car-owned-1280x720');
    await page.click('#tabTrip');
    check(G, 'the Trip card now shows the taxi with horn nitro and its KSh 756 trip bonus', /Taxi, horn nitro/.test(await txt(page, '#rcVehicle')) && (await txt(page, '#rcBonus')) === 'KSh 756');
    await page.click('#btnDrive');
    const s = await waitFor(page, (x) => x.mode === 'running' && x.time > 1.5, 4000, 'car run');
    check(G, 'the car drives the same village loop with its own config: car hitbox, x4 cap, horn nitro 2 s at 1.5x, car sprite, HORN label',
      s.loadout.vehicle === 'car' && s.loadout.config.pHalfW === 0.26 && s.loadout.config.comboCap === 4 && s.loadout.config.nitroOn === true && s.loadout.config.nitroTime === 2 &&
      s.loadout.config.nitroMult === 1.5 && s.playerSprite === 'car' && (await txt(page, '#hornLbl')) !== 'HOOT', { sprite: s.playerSprite, cfg: s.loadout.config.pHalfW });
    await shot(page, 'c05-career-car-1280x720');
    await page.keyboard.press('p');
    await waitFor(page, (x) => x.mode === 'paused', 2000, 'pause');
    await page.click('#btnQuit');
    await waitFor(page, (x) => x.screen === 'depot', 2000, 'depot');
    const sp2 = await spy(page), save2 = JSON.parse(sp2.raw);
    check(G, 'Quit to Depot banks the fare so far in one more write (no trip bonus), the Classic best is untouched',
      sp2.sets[KEY] === 2 && save2.rev === 5 && save2.cash > 500 && save2.routes.h1a.trips === 0 && save2.vehicles.car.dist > 0 && sp2.best === '40' && !sp2.sets[BEST], { cash: save2.cash });
    await ctx.close();
  }

  /* ===== 9d. Corrupt save with a good backup, and a save from a newer version ===== */
  {
    const ctx = await browser.newContext(desktop);
    await ctx.addInitScript(LS_SPY);
    const good = JSON.stringify({ v: 1, rev: 6, cash: 3210 });
    const page = await open(ctx, 'career-corrupt', '?career=1', { [KEY]: '{"v":1,"cash":3', [BAK]: good });
    const sp = await spy(page);
    check(G, 'corrupt save: the Depot loads the backup (KSh 3,210) with a notice, and the corrupt text is not overwritten on load',
      (await txt(page, '#dWallet')) === 'KSh 3,210' && /backup was loaded/.test(await txt(page, '#dNotices')) && sp.raw === '{"v":1,"cash":3' && Object.keys(sp.sets).length === 0);
    await ctx.close();
    const ctx2 = await browser.newContext(desktop);
    await ctx2.addInitScript(LS_SPY);
    const newer = JSON.stringify({ v: 2, rev: 30, cash: 77000, vehicles: { car: {} } });
    const p2 = await open(ctx2, 'career-newer', '?career=1', { [KEY]: newer });
    const noteOk = /newer version/.test(await txt(p2, '#dNotices'));
    await shot(p2, 'c06-depot-newer-notice-1280x720');
    await quickTrip(p2, 2000);
    const sp2 = await spy(p2), s2 = await snap(p2);
    check(G, 'newer save version: read-only session with a Depot notice; a trip is playable but nothing is ever written',
      noteOk && sp2.raw === newer && !sp2.sets[KEY] && !sp2.sets[BAK] && s2.progress.status.readOnly === 'newer' && s2.progress.save.cash > 77000, { sets: sp2.sets });
    await ctx2.close();
  }

  /* ===== 9e. Storage throwing from the start (private mode), with Career ===== */
  {
    const ctx = await browser.newContext(desktop);
    await ctx.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } });
    });
    const page = await ctx.newPage(); watch(page, 'career-nostorage');
    await page.goto(URL + '?seed=4');
    await page.waitForFunction(() => !!window.MatatuRush);
    await toDepot(page);
    const note = await txt(page, '#dNotices');
    await quickTrip(page, 2500);
    const s = await snap(page);
    check(G, 'storage throwing from the start: Career plays, the fare is banked in memory, Depot notice "Progress cannot be saved on this device"',
      /Progress cannot be saved on this device/.test(note) && s.storageState === 'none' && s.storageOk === false && s.progress.save.cash > 0 && (await txt(page, '#dWallet')) === ksh(s.progress.save.cash), { cash: s.progress.save.cash });
    await shot(page, 'c07-depot-nostorage-1280x720');
    await ctx.close();
  }

  /* ===== 9f. A write that fails mid-session after storage worked ===== */
  {
    const ctx = await browser.newContext(desktop);
    await ctx.addInitScript(LS_SPY);
    const page = await open(ctx, 'career-midfail', '?seed=6');
    await toDepot(page);
    await quickTrip(page, 2500);
    const a = await snap(page), spA = await spy(page), cash1 = a.progress.save.cash;
    check(G, 'mid-session: the first trip is written while storage works', spA.sets[KEY] === 1 && JSON.parse(spA.raw).cash === cash1 && cash1 > 0 && a.storageState === 'ok');
    await page.evaluate(() => { window.__ls.fail = true; });
    await quickTrip(page, 2500);
    const b = await snap(page), spB = await spy(page), cash2 = b.progress.save.cash;
    const note = await txt(page, '#dNotices');
    await page.evaluate(() => { window.__ls.fail = false; });
    await quickTrip(page, 2500);
    const c = await snap(page), spC = await spy(page), cash3 = c.progress.save.cash;
    check(G, 'mid-session failed write: isOk false, memory only for the rest of the session (no more localStorage reads or writes), Depot notice "Progress from this session cannot be saved"',
      b.storageOk === false && b.storageState === 'failed' && /Progress from this session cannot be saved/.test(note) && spC.sets[KEY] === 1 && spC.gets === spB.gets, { gets: [spB.gets, spC.gets], note });
    check(G, 'mid-session failed write: later progress stays in the working copy (three trips add up) and is never replaced by the older stored save',
      cash2 > cash1 && cash3 > cash2 && c.progress.save.rev === 3 && JSON.parse(spC.raw).cash === cash1 && JSON.parse(spC.raw).rev === 1 && (await txt(page, '#dWallet')) === ksh(cash3), { cash: [cash1, cash2, cash3], stored: JSON.parse(spC.raw).cash });
    await shot(page, 'c08-depot-midsession-failed-1280x720');
    await ctx.close();
  }

  /* ===== 9g. A second tab that has fallen behind ===== */
  {
    const ctx = await browser.newContext(desktop);
    await ctx.addInitScript(LS_SPY);
    const prep = { [KEY]: JSON.stringify({ v: 1, rev: 9, cash: 20000 }) };
    const A = await open(ctx, 'career-tabA', '?career=base', prep);
    const B = await ctx.newPage(); watch(B, 'career-tabB');
    await B.goto(URL + '?career=base'); await B.waitForFunction(() => !!window.MatatuRush); await sleep(200);
    await A.click('[data-vehicle="car"]'); await A.click('#btnBuy'); await A.click('#btnBuyYes'); await sleep(300);
    const afterA = await spy(A);
    const eventNotice = /another tab/.test(await txt(B, '#dNotices') || '');
    await B.click('[data-vehicle="car"]');
    if (await visible(B, '#btnBuy')) { await B.click('#btnBuy'); if (await visible(B, '#btnBuyYes')) await B.click('#btnBuyYes'); }
    await sleep(150);
    const spB = await spy(B), sb = await snap(B);
    await B.click('#tabTrip');
    check(G, 'stale second tab: after tab A buys, tab B writes nothing, shows "Career was changed in another tab. Reload to continue." and offers Reload instead of Drive',
      afterA.sets[KEY] === 1 && JSON.parse(afterA.raw).rev === 10 && !spB.sets[KEY] && spB.raw === afterA.raw && sb.progress.status.readOnly === 'stale' &&
      /Career was changed in another tab\. Reload to continue\./.test(await txt(B, '#dNotices')) && await visible(B, '#btnReload') && !(await visible(B, '#btnDrive')),
      { storageEventNotice: eventNotice, bSets: spB.sets });
    await shot(B, 'c09-depot-stale-tab-1280x720');
    await B.click('#btnReload');
    await B.waitForFunction(() => !!window.MatatuRush && window.MatatuRush.snapshot().screen === 'depot');
    const sr = await snap(B);
    check(G, 'Reload clears the stale state and shows tab A\'s save (car owned, KSh 8,000)', sr.progress.status.readOnly === '' && sr.progress.save.cash === 8000 && !!sr.progress.save.vehicles.car);
    await ctx.close();
  }

  /* ===== 9h. Terminus with real keys, and an autopilot Career trip that writes nothing (run side by side) ===== */
  {
    const human = (async () => {
      const ctx = await browser.newContext(desktop);
      await ctx.addInitScript(LS_SPY);
      const page = await open(ctx, 'career-terminus', '?career=1&seed=12');
      let s = null, sp = null, attempts = 0, stops = new Set(), banners = new Set();
      while (attempts < 3) {
        attempts++;
        const before = await spy(page);
        await page.click('#tabTrip');
        await page.click('#btnDrive');
        await waitFor(page, (x) => x.mode === 'running', 3000, 'terminus run');
        await drive(page, { ms: 150000, mode: 'play', steer: keySteer(page), onTick: async (q) => { if (q.view.banner) banners.add(q.view.banner.text); if (q.screen === 'game') stops.add(await txt(page, '#zone')); } });
        await page.waitForSelector('#over:not([hidden])', { timeout: 5000 });
        s = await snap(page); sp = await spy(page);
        sp.runWrites = (sp.sets[KEY] || 0) - (before.sets[KEY] || 0);
        if (s.endReason === 'terminus') break;
        await page.click('#btnMenu');
        await waitFor(page, (x) => x.screen === 'depot', 2000, 'depot again');
      }
      const save = JSON.parse(sp.raw);
      const over = await page.evaluate(() => ({ h: document.getElementById('overH').textContent, bonus: document.getElementById('oBonus').textContent, banked: document.getElementById('oBanked').textContent, tag: document.getElementById('overTag').textContent }));
      check(G, 'terminus with real keys: the trip ends at 450 units with endReason "terminus" and the arrival heading', s.endReason === 'terminus' && s.dist >= 450 && over.h === 'UMEFIKA!', { attempts, dist: s.dist, h: over.h });
      check(G, 'bank on terminus: fare plus the KSh 594 trip bonus in one write, trip credited on route and tuk tuk',
        s.career.result.bonus === 594 && s.career.result.banked === s.score + 594 && over.bonus === 'KSh 594' && over.banked === ksh(s.score + 594) && sp.runWrites === 1 &&
        save.routes.h1a.trips === 1 && save.vehicles.tuk.trips === 1 && save.stats.trips === 1, { score: s.score, writes: sp.runWrites, trips: save.routes.h1a.trips });
      check(G, 'the HUD and banners walk the three stops: STOP 1 OF 3 to STOP 3 OF 3, with the stop names', stops.has('STOP 1 OF 3') && stops.has('STOP 2 OF 3') && stops.has('STOP 3 OF 3') && banners.has('MANGO TREE') && banners.has('MARKET ROAD'), { stops: Array.from(stops), banners: Array.from(banners) });
      await shot(page, 'c10-career-arrival-result-1280x720');
      await ctx.close();
    })();
    const auto = (async () => {
      const ctx = await browser.newContext(desktop);
      await ctx.addInitScript(LS_SPY);
      const page = await open(ctx, 'career-autopilot', '?career=1&autostart=1&autopilot=1&seed=3', { [BEST]: '9' });
      const s0 = await waitFor(page, (x) => x.mode === 'running', 3000, 'autopilot career');
      await waitFor(page, (x) => x.mode === 'gameover', 160000, 'autopilot career end');
      await sleep(900);
      const s = await snap(page), sp = await spy(page);
      check(G, 'autopilot Career trip: runs the village loop to its end and writes nothing (no save, no backup, no best); guarded in main.js and progress.js',
        s0.autopilot === true && s0.loadout.route === 'h1a' && s.career.result.reason === 'autopilot' && s.career.result.banked === 0 && sp.raw === null && !sp.sets[KEY] && !sp.sets[BAK] && !sp.sets[BEST] &&
        sp.best === '9' && s.progress.save.rev === 0 && /Nothing was banked/.test(await txt(page, '#overTag')), { end: s.endReason, sets: sp.sets });
      await ctx.close();
    })();
    await Promise.all([human, auto]);
  }
}

module.exports = { run };
