/* Matatu Rush: phase 3 Career checks in the browser (Playwright, file:// only). Called by tests/run-tests.cjs as
   section 10. Driven by real clicks and keys; game state is only READ through window.MatatuRush. Storage is prepared
   by writing localStorage before a page load (GAME-SYSTEM 12.7). Screenshots go to out/career3/ (the suite runner
   moves nothing; copy them out before restoring out/).

   Covers: the Map tab and route card layout at 320x568, 844x390, 390x844 and 1280x720; the locked class lines on the
   Base preview; licence purchase as one write; hub arrival announced after a completed link trip; the Career result
   screen showing best combo at the class cap; the preview-trip and preview query flags; rural, mixed and town trips;
   yield zones in the browser (warning first, horn refused inside, the meter kept). */
'use strict';
const fs = require('fs');
const path = require('path');

const KEY = 'matatuRush.save', BEST = 'matatuRush.best';
const LS_SPY = () => {
  const SP = Storage.prototype, set = SP.setItem;
  const spy = window.__ls = { sets: {} };
  SP.setItem = function (k, v) { if (k !== 'matatuRush.__probe') spy.sets[k] = (spy.sets[k] || 0) + 1; return set.call(this, k, v); };
  spy.raw = (k) => Storage.prototype.getItem.call(window.localStorage, k);
};
/* elements matched by sel inside rootId: on screen and unclipped (rows inside a scroll box are scrolled into view first) */
const CLIP = ([rootId, sel, scrollBox]) => {
  const root = document.getElementById(rootId);
  const items = Array.from(root.querySelectorAll(sel)).filter((el) => el.getClientRects().length && !el.closest('[hidden]'));
  const bad = [];
  for (const el of items) {
    if (scrollBox && el.closest(scrollBox)) el.scrollIntoView({ block: 'nearest' });
    const r = el.getBoundingClientRect();
    const inView = r.top >= -0.5 && r.left >= -0.5 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5 && r.width > 0;
    const box = scrollBox && el.closest(scrollBox);
    const inBox = !box || (() => { const b = box.getBoundingClientRect(); return r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5; })();
    const clipped = el.scrollWidth > el.clientWidth + 1 || (el.tagName === 'BUTTON' && el.scrollHeight > el.clientHeight + 1);
    if (!inView || !inBox || clipped) bad.push({ el: el.id || el.getAttribute('data-route') || el.className || el.tagName, top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), clipped, inBox });
  }
  if (scrollBox) { const b = root.querySelector(scrollBox); if (b) b.scrollTop = 0; }
  return { n: items.length, bad, scrolls: root.scrollHeight > root.clientHeight + 1, sideways: document.documentElement.scrollWidth > innerWidth };
};

async function run(browser, h) {
  const { check, watch, snap, waitFor, drive, keySteer, fontAudit, fontsReady, sleep, URL, OUT } = h;
  const SH = path.join(OUT, 'career3');
  fs.mkdirSync(SH, { recursive: true });
  const shot = (page, name) => page.screenshot({ path: path.join(SH, name + '.png') });
  const desktop = { viewport: { width: 1280, height: 720 } };
  const G = 'phase3-ui';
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
  const spy = (page) => page.evaluate(() => ({ sets: Object.assign({}, window.__ls.sets), raw: window.__ls.raw('matatuRush.save') }));
  const txt = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; }, sel);
  const visible = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && !e.closest('[hidden]'); }, sel);
  const t = (lic, trips) => ({ lic, trips, runs: trips, best: 0 });
  /* a Career well into hub 2: market run and link done, hub 2 reached, the MPV owned, h2a licensable */
  const MID = JSON.stringify({ v: 1, rev: 7, cash: 30000, vehicles: { car: {}, mpv: {} }, routes: { h1a: t(1, 5), h1b: t(1, 3), x12: t(1, 1) }, sel: { route: 'h1b', vehicle: 'mpv' } });

  /* ===== 10a. Trip, Map and Base layout at the four sizes ===== */
  {
    const sizes = [[320, 568, true], [844, 390, true], [390, 844, true], [1280, 720, false]];
    for (const [w, hh, touch] of sizes) {
      const tag = w + 'x' + hh;
      const ctx = await browser.newContext({ viewport: { width: w, height: hh }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
      /* phase 5 edit: seed 3 on the market run is now a night trip (no market day at night, 5.11); seed 50 is a day trip
         with market day, and on this save (market run already driven, first rain not yet seen) the scripted first rain */
      const page = await open(ctx, 'p3-layout-' + tag, '?career=1&seed=50', { [KEY]: MID });
      const trip = await page.evaluate(CLIP, ['depot', '.h2, .wallet, .tab, .route, .rsel, .rfacts div, .actions button']);
      const tf = await fontAudit(page);
      const line = await txt(page, '#rcLine');
      check(G, tag + ' Trip tab: the route picker (3 licensed routes), the route card with this trip\'s conditions (seed 50: market day), Drive, all on screen, no scrolling, text at least 14 px',
        trip.bad.length === 0 && !trip.scrolls && !trip.sideways && tf.bad.length === 0 && (await page.$$eval('#rcSelect option', (o) => o.length)) === 3 &&
        /* phase 4 edit: the market run now has kanjo (tier 1), so the card says "Kanjo: market town." where phase 3 said "No kanjo." */
        /Market day today/.test(line) && /^Murram for 2 stops, then tarmac for 1\. Kanjo: market town\./.test(line), { trip, font: tf.bad, line });
      await shot(page, 'p3-' + tag + '-trip');
      await page.click('#tabMap'); await sleep(150);
      const mapCheck = await page.evaluate(CLIP, ['depot', '.tab, .mdet, .mdet button, .hh, .mr', '.hubs']);
      const mf = await fontAudit(page);
      const map = await page.evaluate(() => ({
        hubs: Array.from(document.querySelectorAll('#mapHubs .hub')).map((x) => x.className + ':' + x.querySelector('.hh').textContent.trim()),
        rows: Array.from(document.querySelectorAll('#mapHubs .mr')).map((x) => x.getAttribute('data-route') + ':' + x.className.replace('mr ', '') + ':' + x.querySelector('.mb').textContent.trim())
      }));
      const want = ['h1a:licensed', 'h1b:licensed', 'x12:licensed link', 'h2a:available', 'h2b:locked', 'x23:locked link', 'h3a:locked', 'h3b:locked'];
      check(G, tag + ' Map tab: hubs 1 to 3 in order (hub 3 locked with how to reach it), 8 routes with their licence state, links marked; every row reachable in its scroll box, nothing clipped, text at least 14 px',
        map.hubs.length === 3 && /Hub 1/.test(map.hubs[0]) && /reached/.test(map.hubs[1]) && /locked/.test(map.hubs[2]) && /Reach it by the Murang'a to Thika via Kenol/.test(map.hubs[2]) &&
        want.every((wv, i) => map.rows[i] && map.rows[i].indexOf(wv) === 0) && mapCheck.bad.length === 0 && !mapCheck.sideways && mf.bad.length === 0, { map, mapCheck, font: mf.bad });
      await shot(page, 'p3-' + tag + '-map');
      await page.click('[data-route="h2b"]'); await sleep(120);
      const reason = await txt(page, '#mapReason');
      const lk = await page.evaluate(CLIP, ['depot', '.tab, .mdet, #mapReason', '.hubs']);
      check(G, tag + ' Map: a locked route shows its reason in the detail ("Locked: Needs 3 trips on the Murang\'a town circuit (0 of 3)"), on screen',
        /Locked: Needs 3 trips on the Murang'a town circuit \(0 of 3\)/.test(reason) && lk.bad.length === 0, { reason, lk });
      await shot(page, 'p3-' + tag + '-map-locked');
      await page.click('#tabBase'); await sleep(100);
      await page.click('[data-vehicle="mpv"]'); await sleep(120);
      const bs = await page.evaluate(CLIP, ['depot', '.tab, .tile, .pvc, .pvn, .pvs div, .pva button, .pva p']);
      const bf = await fontAudit(page);
      const cls = await page.evaluate(() => Array.from(document.querySelectorAll('#pvStats .cls')).map((x) => ({ t: x.textContent.trim(), lock: !!x.querySelector('svg.lk') })));
      check(G, tag + ' Base: four classes in the strip; the MPV preview shows "Seats: 6 paying (class)" and "Combo cap: x6 (class)" as locked class lines ("bigger class only"), no scrolling, text at least 14 px',
        (await page.$$eval('#strip .tile', (x) => x.length)) === 4 && cls.length === 2 && cls[0].lock && cls[1].lock && /^Seats: 6 paying \(class\)\s*bigger class only$/.test(cls[0].t) &&
        /^Combo cap: x6 \(class\)\s*bigger class only$/.test(cls[1].t) && bs.bad.length === 0 && !bs.scrolls && !bs.sideways && bf.bad.length === 0, { cls, bs, font: bf.bad });
      await shot(page, 'p3-' + tag + '-base-mpv');
      await page.click('[data-vehicle="van"]'); await sleep(120);
      const van = await page.evaluate(() => ({ cls: Array.from(document.querySelectorAll('#pvStats .cls')).map((x) => x.textContent.trim()), act: document.getElementById('pvAction').textContent.trim() }));
      const vb = await page.evaluate(CLIP, ['depot', '.tab, .tile, .pvc, .pvs div, .pva p']);
      check(G, tag + ' Base: the 14-seater van preview shows its class lines (14 paying, x9) and the locked reason "Reach Thika"',
        /Seats: 14 paying/.test(van.cls[0]) && /Combo cap: x9/.test(van.cls[1]) && /Locked: Reach Thika/.test(van.act) && vb.bad.length === 0 && !vb.scrolls, { van, vb });
      await shot(page, 'p3-' + tag + '-base-van');
      const s1 = await snap(page);
      check(G, tag + ' Trip, Map and Base: the simulation never ran (tick 0, mode title)', s1.tick === 0 && s1.mode === 'title' && s1.screen === 'depot');
      await ctx.close();
    }
  }

  /* ===== 10b. Licence purchase with real clicks: one write, then the route for the next trip ===== */
  {
    const ctx = await browser.newContext(desktop);
    await ctx.addInitScript(LS_SPY);
    const page = await open(ctx, 'p3-licence', '?career=map', { [KEY]: MID });
    await page.click('[data-route="h2a"]');
    await page.click('#btnLic');
    const ask = await txt(page, '#licAsk');
    await page.click('#btnLicNo');
    await page.click('#btnLic');
    const pre = await spy(page);
    check(G, 'Map: the licence prompt repeats the price and the wallet after ("KSh 10,000? Wallet after: KSh 20,000."); the prompt and Cancel write nothing',
      /KSh 10,000\? Wallet after: KSh 20,000\./.test(ask) && !pre.sets[KEY] && JSON.parse(pre.raw).rev === 7, { ask, sets: pre.sets });
    await page.click('#btnLicYes'); await sleep(150);
    const sp = await spy(page), save = JSON.parse(sp.raw);
    check(G, 'buy the Murang\'a town circuit licence: one write, cash and licence together (KSh 30,000 to 20,000, rev 7 to 8), the row turns Licensed, the wallet updates',
      sp.sets[KEY] === 1 && save.cash === 20000 && save.routes.h2a.lic === 1 && save.rev === 8 && (await txt(page, '#dWallet')) === 'KSh 20,000' &&
      /Licensed/.test(await txt(page, '[data-route="h2a"] .mb')) && await visible(page, '#btnSetRoute'), { sets: sp.sets, cash: save.cash });
    await shot(page, 'p3-licence-bought-1280x720');
    await page.click('#btnSetRoute'); await sleep(120);
    const s = await snap(page), sp2 = await spy(page);
    check(G, '"Drive this route next" sets the town circuit for the next trip with the MPV (the biggest owned class it takes) and writes nothing',
      s.depot.tab === 'trip' && s.progress.next.route === 'h2a' && s.progress.next.vehicle === 'mpv' && (await txt(page, '#rcName')) === "Murang'a town circuit" &&
      /Tarmac all the way/.test(await txt(page, '#rcLine')) && sp2.sets[KEY] === 1, { next: s.progress.next });
    await page.click('#btnDrive');
    const r = await waitFor(page, (x) => x.mode === 'running' && x.time > 1, 4000, 'h2a run');
    check(G, 'Drive starts the town circuit in the MPV: tarmac all the way, town theme, MPV hitbox and x6 cap, MPV sprite, 600 unit trip',
      r.loadout.route === 'h2a' && r.loadout.vehicle === 'mpv' && r.playerSprite === 'mpv' && r.loadout.config.pHalfW === 0.28 && r.loadout.config.pLen === 1.4 && r.loadout.config.comboCap === 6 &&
      r.loadout.config.tripLen === 600 && r.trip && r.trip.surf === 'tttt' && r.trip.area === 'town' && r.loadout.config.mixCar > 0, { trip: r.trip, sprite: r.playerSprite });
    await shot(page, 'p3-town-h2a-mpv-1280x720');
    await ctx.close();
  }

  /* ===== 10c. A completed link trip with real keys reaches hub 2, and the arrival is announced ===== */
  {
    const ctx = await browser.newContext(desktop);
    await ctx.addInitScript(LS_SPY);
    const prep = { [KEY]: JSON.stringify({ v: 1, rev: 4, cash: 900, vehicles: { car: {} }, routes: { h1a: t(1, 5), h1b: t(1, 3), x12: t(1, 0) }, sel: { route: 'x12', vehicle: 'car' } }) };
    const page = await open(ctx, 'p3-arrival', '?career=1&seed=31', prep);
    let s = null, banners = new Set(), attempts = 0;
    while (attempts < 4) {
      attempts++;
      await page.click('#tabTrip');
      await page.click('#btnDrive');
      await waitFor(page, (x) => x.mode === 'running', 3000, 'x12 run');
      await drive(page, { ms: 200000, mode: 'play', steer: keySteer(page), onTick: async (q) => { if (q.view.banner) banners.add(q.view.banner.text); } });
      await page.waitForSelector('#over:not([hidden])', { timeout: 5000 });
      s = await snap(page);
      if (s.endReason === 'terminus') break;
      await page.click('#btnMenu');
      await waitFor(page, (x) => x.screen === 'depot', 2000, 'depot again');
    }
    const sp = await spy(page), save = JSON.parse(sp.raw);
    const arrive = await txt(page, '#oArrive');
    check(G, 'a completed x12 trip with real keys reaches hub 2: "UMEFIKA! HUB 2" banner, the result screen says "New hub reached: Murang\'a town (hub 2)", and the save has hub 2 reached and the x12 trip credited',
      s.endReason === 'terminus' && s.career.result.arrived === 'H2' && banners.has('UMEFIKA! HUB 2') && /^New hub reached: Murang'a town \(hub 2\)/.test(arrive) && await visible(page, '#oArrive') &&
      save.hubs.H2 && save.hubs.H2.reached === 1 && save.routes.x12.trips === 1, { attempts, end: s.endReason, arrive, banners: Array.from(banners).slice(0, 12) });
    check(G, 'the mixed link changes surface mid-trip: a "TARMAC FROM HERE" stop banner at the murram to tarmac boundary, and the trip view has murram then tarmac',
      Array.from(banners).some((b) => /B25 JUNCTION/.test(b)) && s.trip && s.trip.surf === 'mmtt', { banners: Array.from(banners) });
    const of = await fontAudit(page);
    check(G, 'arrival result screen: every visible text is at least 14 px', of.bad.length === 0, of.bad);
    await shot(page, 'p3-arrival-result-1280x720');
    await page.click('#btnMenu');
    await waitFor(page, (x) => x.screen === 'depot', 2000, 'depot after arrival');
    await page.click('#tabMap'); await sleep(120);
    const hub2 = await page.evaluate(() => document.querySelectorAll('#mapHubs .hub')[1].className);
    await page.click('#tabBase'); await page.click('[data-vehicle="mpv"]'); await sleep(100);
    check(G, 'after arrival the Map shows hub 2 reached and Base offers the MPV at its price (no longer "Reach Murang\'a town")',
      /reached/.test(hub2) && !/Reach Murang'a town/.test(await txt(page, '[data-vehicle="mpv"] .tb')) && /KSh 45,000/.test(await txt(page, '[data-vehicle="mpv"] .tb')), { hub2 });
    await shot(page, 'p3-after-arrival-base-1280x720');
    await ctx.close();
  }

  /* ===== 10d. The Career result screen shows best combo at the class cap; Classic is unchanged ===== */
  {
    const ctx = await browser.newContext(desktop);
    const page = await open(ctx, 'p3-combo', '?career=1&trip=h1a&vehicle=tuk&autopilot=1&seed=1');
    await waitFor(page, (x) => x.mode === 'gameover', 160000, 'tuk trip end');
    await page.waitForSelector('#over:not([hidden])', { timeout: 4000 });
    const s = await snap(page), shown = await txt(page, '#oCombo');
    check(G, 'Career result screen: best combo shown at the tuk tuk\'s x3 cap (the HUD figure), not the raw chain length (seed 1 chain ' + s.stats.bestCombo + ')',
      s.stats.bestCombo > 3 && shown === 'x3' && s.loadout.config.comboCap === 3, { raw: s.stats.bestCombo, shown });
    await ctx.close();
    const ctx2 = await browser.newContext(desktop);
    /* a Classic run with no steering crashes quickly; its result screen keeps the raw chain */
    const p2 = await open(ctx2, 'p3-combo-classic', '?autostart=1&seed=42');
    await waitFor(p2, (x) => x.mode === 'gameover', 120000, 'classic crash');
    await p2.waitForSelector('#over:not([hidden])', { timeout: 4000 });
    const c = await snap(p2), cshown = await txt(p2, '#oCombo');
    check(G, 'Classic result screen is unchanged: it still shows the raw best chain', cshown === 'x' + c.stats.bestCombo && c.loadout === null, { raw: c.stats.bestCombo, cshown });
    await ctx2.close();
  }

  /* ===== 10e. Query flags for shots: preview trips (rural, mixed, town) and Base previews; nothing is written ===== */
  {
    const ctx = await browser.newContext(desktop);
    await ctx.addInitScript(LS_SPY);
    const res = {};
    for (const [rt, v, area, surf] of [['h1a', 'car', 'rural', 'mmm'], ['x12', 'mpv', 'rural', 'mmtt'], ['h3a', 'van', 'town', 'tttt'], ['x23', 'van', 'trunk', 'tttt']]) {
      const page = await open(ctx, 'p3-flag-' + rt, '?career=1&trip=' + rt + '&vehicle=' + v + '&seed=9');
      const s = await waitFor(page, (x) => x.mode === 'running' && x.dist > 25, 8000, 'preview ' + rt);
      res[rt] = { ok: s.career.preview && s.loadout.route === rt && s.playerSprite === v && s.trip.area === area && s.trip.surf === surf && !s.autopilot };
      await shot(page, 'p3-flag-' + rt + '-' + v + '-1280x720');
      await page.keyboard.press('p'); await waitFor(page, (x) => x.mode === 'paused', 2000, 'pause');
      await page.click('#btnQuit'); await waitFor(page, (x) => x.screen === 'depot', 2000, 'depot');
      const sp = await spy(page);
      res[rt].wrote = sp.sets[KEY] || 0;
      await page.close();
    }
    check(G, 'preview trip flags (?career=1&trip=ROUTE&vehicle=ID): a rural murram trip (h1a, car), a mixed trip (x12, MPV), a town tarmac trip (h3a, van) and a trunk trip (x23, van) open without the unlock path, with player input, and write nothing',
      Object.values(res).every((r) => r.ok && r.wrote === 0), res);
    /* phase 4 edit: the van on the market run is now the one class above its licence, a drivable oversize risk (or
       lawful with an endorsement), so this check uses the van on the village loop, which phase 4 still never allows
       (the village loop has no class above its licence) */
    const bad = await open(ctx, 'p3-flag-bad', '?career=1&trip=h1a&vehicle=van');
    const sb = await snap(bad);
    check(G, 'a preview flag for a pair the licence does not cover (the van on the village loop) is refused: the Depot opens and no trip runs', sb.screen === 'depot' && sb.mode === 'title' && sb.career === null);
    await bad.close();
    const pv = await open(ctx, 'p3-flag-preview', '?career=base&preview=mpv');
    const sp = await snap(pv);
    check(G, '?career=base&preview=mpv opens Base with the MPV in the preview (locked, "Reach Murang\'a town")', sp.depot.tab === 'base' && sp.depot.preview === 'mpv' && /Reach Murang'a town/.test(await txt(pv, '#pvAction')));
    await shot(pv, 'p3-flag-preview-mpv-1280x720');
    await ctx.close();
  }

  /* ===== 10f. Yield zones in the browser: warning first, horn refused inside, the meter kept ===== */
  {
    const ctx = await browser.newContext(desktop);
    /* phase 5 edit: seed 3 is now a night trip on h1b (no market day at night); seed 50 is a day trip with market day */
    const page = await open(ctx, 'p3-zone', '?career=1&trip=h1b&vehicle=car&seed=50');
    const z = (await snap(page)).loadout.config.zones;
    const market = z.find((q) => q.kind === 'market');
    let warnAt = null, inside = null, pressed = false, after = null, sawWarn = false;
    await drive(page, { ms: 120000, mode: 'play', steer: keySteer(page), onTick: async (q, evs) => {
      if (!sawWarn && q.view.banner && q.view.banner.text === 'MARKET DAY') { sawWarn = true; warnAt = q.dist; }
      if (q.yielding && !pressed && q.dist > market.at && q.horn.meter >= 0) {
        pressed = true; inside = { meter: q.horn.meter, dist: q.dist };
        await page.keyboard.press('Space'); await sleep(120);
        after = await snap(page);
        await shot(page, 'p3-zone-market-inside-1280x720');
      }
      if (pressed && q.dist > market.at + 40) return 'stop';
      return null;
    } });
    const evs = await page.evaluate(() => MatatuRush.events(0));
    const off = evs.filter((e) => e.type === 'hornOff'), hornIn = evs.filter((e) => e.type === 'horn' && e.t > 0 && after && e.t >= after.time - 0.2 && e.t <= after.time);
    check(G, 'market day (seed 50 on h1b): the warning banner comes a full screen of road before the zone, the matatu slows and keeps rolling inside',
      !!market && sawWarn && warnAt !== null && market.at - warnAt >= 12 && !!inside && after && after.speed > 0, { market, warnAt, inside, speed: after && after.speed });
    check(G, 'inside the zone Space does nothing: a hornOff event, no horn or nitro, the meter is kept, the slot says "NO HOOTING HERE"',
      off.length >= 1 && hornIn.length === 0 && !!after && !after.horn.nitro && Math.abs(after.horn.meter - inside.meter) < 0.06 && after.view.slot && after.view.slot.text === 'NO HOOTING HERE',
      { off: off.length, meter: [inside && inside.meter, after && after.horn.meter], slot: after && after.view.slot });
    await shot(page, 'p3-zone-market-1280x720');
    await ctx.close();
  }
}

module.exports = { run };
