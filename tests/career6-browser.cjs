/* Matatu Rush: phase 6 Career checks in the browser (Playwright, file:// only). Called by tests/run-tests.cjs as
   section 13. Revision 8.3: Headlights as a purchasable, Career-wide unlock. Driven by real clicks; game state is only
   READ through window.MatatuRush. Storage is prepared by writing localStorage before a page load (GAME-SYSTEM 12.7).
   Screenshots go to out/career6/ (copy them out to .build-logs/phase-6-screenshots/ before restoring out/).

   Covers: the Headlights card (available, short of cash, owned on every vehicle), Night lights locked "Needs
   headlights", the padlock row on the Trip tab route card and the Map route detail at 320x568, 844x390, 390x844 and
   1280x720 (no scrolling, nothing clipped, text at least 14 px, the padlock aria-hidden and the text readable), the
   purchase by real clicks (one write, cash and flag together, the card and the trip card updated at once, village trip 4
   turning from day to night), real trips by hand and on autostart autopilot staying day without Headlights, preview
   trips rolling as if owned and writing nothing, and an older save that drove at night getting Headlights on load with
   no write. */
'use strict';
const fs = require('fs');
const path = require('path');

const KEY = 'matatuRush.save';
const ROW = 'Night trips locked: buy headlights in Base';
const LS_SPY = () => {
  const SP = Storage.prototype, set = SP.setItem;
  const spy = window.__ls = { sets: {} };
  SP.setItem = function (k, v) { if (k !== 'matatuRush.__probe') spy.sets[k] = (spy.sets[k] || 0) + 1; return set.call(this, k, v); };
  spy.raw = (k) => Storage.prototype.getItem.call(window.localStorage, k);
};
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
    if (!inView || !inBox || clipped) bad.push({ el: el.id || el.getAttribute('data-part') || el.className || el.tagName, top: Math.round(r.top), bottom: Math.round(r.bottom), clipped, inBox });
  }
  if (scrollBox) { const b = root.querySelector(scrollBox); if (b) b.scrollTop = 0; }
  return { n: items.length, bad, scrolls: root.scrollHeight > root.clientHeight + 1, sideways: document.documentElement.scrollWidth > innerWidth };
};
/* typographic dashes and curly quotes anywhere in the visible text of the page (built from code points) */
const DASHES = () => new RegExp('[' + String.fromCharCode(0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d) + ']').test(document.body.innerText);
/* the padlock row: is it shown, what a reader gets, is the glyph hidden from assistive technology, and its text size */
const ROWINFO = (sel) => {
  const e = document.querySelector(sel);
  if (!e || !e.getClientRects().length || e.closest('[hidden]')) return { shown: false };
  const svg = e.querySelector('svg'), span = e.querySelector('.nlt');
  return { shown: true, text: e.textContent.trim(), glyphHidden: !!svg && svg.getAttribute('aria-hidden') === 'true', glyphW: svg ? svg.getBoundingClientRect().width : 0,
    read: !e.closest('[aria-hidden="true"]') && !!span && !span.closest('[aria-hidden="true"]'), px: parseFloat(getComputedStyle(span || e).fontSize) };
};

async function run(browser, h) {
  const { check, watch, snap, waitFor, fontAudit, fontsReady, sleep, URL, OUT } = h;
  const SH = path.join(OUT, 'career6');
  fs.mkdirSync(SH, { recursive: true });
  const shot = (page, name) => page.screenshot({ path: path.join(SH, name + '.png') });
  const G = 'phase6-ui';
  async function load(page, query) {
    await page.goto(URL + (query || ''));
    await page.waitForFunction(() => !!window.MatatuRush);
    await fontsReady(page);
    await sleep(250);
  }
  async function open(ctx, label, query, prep) {
    const page = await ctx.newPage(); watch(page, label);
    await page.addInitScript(LS_SPY);
    if (prep) {
      await page.goto(URL);
      await page.waitForFunction(() => !!window.MatatuRush);
      await page.evaluate((items) => { localStorage.clear(); for (const k in items) localStorage.setItem(k, items[k]); }, prep);
    }
    await load(page, query);
    return page;
  }
  const spy = (page) => page.evaluate(() => ({ sets: Object.assign({}, window.__ls.sets), raw: window.__ls.raw('matatuRush.save') }));
  const txt = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; }, sel);
  const hiddenAttr = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !e || e.hidden; }, sel);
  const t = (lic, trips, extra) => Object.assign({ lic, trips, runs: trips, best: 0 }, extra || {});
  const desktop = { viewport: { width: 1280, height: 720 } };
  const mk = (o) => JSON.stringify(Object.assign({ v: 1, rev: 7 }, o));
  /* hub 2, past the first rain, the tuk tuk and the Taxi owned; hl = flags.headlights */
  const hub2 = (hl, cash) => mk({ cash: cash === undefined ? 60000 : cash, sel: { route: 'h2a', vehicle: 'car' },
    vehicles: { tuk: { dist: 5000 }, car: { dist: 9000 } }, routes: { h1a: t(1, 9), h1b: t(1, 6), x12: t(1, 2), h2a: t(1, 3), h2b: t(1, 0) },
    flags: { firstRain: 1, headlights: hl } });
  /* three village trips done: the next one is seed 1297168673, a night trip (05:18) once Headlights are owned */
  const trip4 = (hl, cash) => mk({ cash: cash === undefined ? 5000 : cash, vehicles: { tuk: { dist: 1400 } }, routes: { h1a: t(1, 3) }, flags: { headlights: hl } });
  const SIZES = [[320, 568, true], [844, 390, true], [390, 844, true], [1280, 720, false]];
  const boxOf = (tag) => (tag === '844x390' || tag === '1280x720' ? '#partList' : '.pscroll');

  /* ===== 13a. The padlock row, the Headlights card and the Night lights lock at the four sizes ===== */
  for (const [w, hh, touch] of SIZES) {
    const tag = w + 'x' + hh, keep = tag === '390x844' || tag === '320x568';
    const ctx = await browser.newContext({ viewport: { width: w, height: hh }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
    const page = await open(ctx, 'p6-layout-' + tag, '?career=1', { [KEY]: hub2(0) });
    const c1 = await page.evaluate(CLIP, ['depot', '.tab, .route, .rsel, .rline, #rcNight, .rfacts div, .actions button']);
    const f1 = await fontAudit(page), d1 = await page.evaluate(DASHES), r1 = await page.evaluate(ROWINFO, '#rcNight');
    const cond = await txt(page, '#rcCond'), s1 = await snap(page);
    check(G, tag + ' Trip tab without Headlights: the padlock row "' + ROW + '" sits under the conditions line of the route card; the conditions read as a day trip and say nothing of night; the padlock is aria-hidden and the text is read out; no scrolling, nothing clipped, text at least 14 px, no typographic dashes',
      c1.bad.length === 0 && !c1.scrolls && !c1.sideways && f1.bad.length === 0 && !d1 && r1.shown && r1.text === ROW && r1.glyphHidden && r1.read && r1.px >= 14 && r1.glyphW > 8 &&
      /^Departs \d\d:\d\d\. Day\.( Rain: wet road\.)?$/.test(cond || '') && !/night|dusk|dawn/i.test(cond || '') && s1.progress.save.flags.headlights === 0, { c1, font: f1.bad, r1, cond });
    await shot(page, 'p6-' + tag + '-trip-card-night-locked');
    await page.click('#tabMap'); await sleep(200);
    const c2 = await page.evaluate(CLIP, ['depot', '.tab, #mapDetail p, #mapDetail button', '#mapHubs']);
    const f2 = await fontAudit(page), r2 = await page.evaluate(ROWINFO, '#mapNight');
    await page.click('[data-route="h1b"]'); await sleep(150);
    const r2b = await page.evaluate(ROWINFO, '#mapNight');
    const c2b = await page.evaluate(CLIP, ['depot', '.tab, #mapDetail p, #mapDetail button', '#mapHubs']);
    check(G, tag + ' Map tab without Headlights: the same padlock row in the route detail, for the route set next and for another route picked on the map; padlock aria-hidden, text read out; no scrolling, nothing clipped, text at least 14 px',
      c2.bad.length === 0 && c2b.bad.length === 0 && !c2.scrolls && !c2b.scrolls && !c2.sideways && f2.bad.length === 0 && r2.shown && r2.text === ROW && r2.glyphHidden && r2.read && r2.px >= 14 && r2b.shown && r2b.text === ROW, { c2, c2b, font: f2.bad, r2 });
    await shot(page, 'p6-' + tag + '-map-route-detail-night-locked');
    /* Base, Night lights section of the tuk tuk: Headlights above Night lights */
    await load(page, '?career=parts&preview=tuk&part=p:headlights');
    const b1 = await page.evaluate(CLIP, ['depot', '.tab, .pphead .pvn, .pphead button, .ppstats div, [data-part], #partDetail button, #partDetail .mdl', boxOf(tag)]);
    const f3 = await fontAudit(page), d3 = await page.evaluate(DASHES);
    const order = await page.$$eval('#partList > li:last-child [data-part]', (x) => x.map((e) => e.getAttribute('data-part') + '|' + e.querySelector('.mn').textContent.trim() + '|' + e.querySelector('.ms').textContent.trim() + '|' + e.querySelector('.mb').textContent.trim()));
    const head = await page.$$eval('#partList > li:last-child .hn', (x) => x.map((e) => e.textContent.trim()).join());
    const det = await txt(page, '#partDetail'), buy = await txt(page, '#btnPartBuy');
    /* revision 8.4 R3 edit (spec 7.3): the part detail panel now shows a small .tiertag span beside the name
       (Headlights has gate 0 → "Mgeni" band), so the concatenated detail text reads "HeadlightsMgeniOpens night..."
       instead of "HeadlightsOpens night...". Allow an optional tier-tag word between name and effect text. */
    check(G, tag + ' Base, Night lights section of the tuk tuk (revision 8.4 R3 wording, spec 7.3): Headlights (Not owned, KSh 200) is listed above Night lights (Locked); its card says what it does and has a Buy KSh 200 button; no scrolling, nothing clipped, text at least 14 px, no dashes',
      b1.bad.length === 0 && !b1.scrolls && !b1.sideways && f3.bad.length === 0 && !d3 && head === 'Night lights' && order.length === 2 && order[0] === 'p:headlights|Headlights|Not owned|KSh 200' &&
      order[1] === 'p:lamps|Night lights|Tier 0 of 3|Locked' && /^Headlights[A-Za-z ]*?Opens night, dawn and dusk trips for every vehicle\. No fare bonus\./.test(det || '') && /^Buy\s*KSh 200$/.test(buy || ''), { b1, font: f3.bad, order, det, buy });
    if (keep) await shot(page, 'p6-' + tag + '-headlights-available');
    await page.click('#btnPartBuy'); await sleep(150);
    const b2 = await page.evaluate(CLIP, ['depot', '.tab, #partDetail button, #partDetail .ask, #partDetail .mdl', boxOf(tag)]);
    const ask = await txt(page, '#partAsk');
    check(G, tag + ' Headlights buy confirm step: "Buy headlights for KSh 200? Night, dawn and dusk trips open for every vehicle. Wallet after: KSh 59,800."; Buy and Cancel fully on screen, no scrolling; nothing written yet',
      b2.bad.length === 0 && !b2.scrolls && ask === 'Buy headlights for KSh 200? Night, dawn and dusk trips open for every vehicle. Wallet after: KSh 59,800.' && !((await spy(page)).sets[KEY]), { b2, ask });
    if (keep) await shot(page, 'p6-' + tag + '-headlights-confirm');
    await page.click('#btnPartNo'); await sleep(100);
    await page.click('[data-part="p:lamps"]'); await sleep(150);
    const b3 = await page.evaluate(CLIP, ['depot', '.tab, #partDetail button, #partDetail .mdl, #partReason', boxOf(tag)]);
    const lk = await txt(page, '#partReason');
    check(G, tag + ' Night lights without Headlights: "Locked: Needs headlights. Price KSh 160", with no buy button; nothing clipped',
      b3.bad.length === 0 && !b3.scrolls && lk === 'Locked: Needs headlights. Price KSh 160' && !(await page.$('#btnPartBuy')), { b3, lk });
    if (keep) await shot(page, 'p6-' + tag + '-night-lights-needs-headlights');
    /* short of cash */
    await page.evaluate((v) => localStorage.setItem('matatuRush.save', v), hub2(0, 150));
    await load(page, '?career=parts&preview=tuk&part=p:headlights');
    const b4 = await page.evaluate(CLIP, ['depot', '.tab, [data-part], #partDetail button, #partDetail .mdl, #partReason', boxOf(tag)]);
    const short = await txt(page, '#partReason'), rowS = await txt(page, '[data-part="p:headlights"] .mb');
    check(G, tag + ' Headlights with KSh 150 in the wallet: "Locked: KSh 50 short", the row shows the price with a padlock, no buy button; nothing clipped',
      b4.bad.length === 0 && !b4.scrolls && short === 'Locked: KSh 50 short' && rowS === 'KSh 200' && !(await page.$('#btnPartBuy')) && !!(await page.$('[data-part="p:headlights"] .mb svg.lk')), { b4, short, rowS });
    if (keep) await shot(page, 'p6-' + tag + '-headlights-short-of-cash');
    /* owned: the same state on the tuk tuk and the Taxi, the row gone from the Trip tab and the Map */
    await page.evaluate((v) => localStorage.setItem('matatuRush.save', v), hub2(1));
    await load(page, '?career=parts&preview=tuk&part=p:headlights');
    const b5 = await page.evaluate(CLIP, ['depot', '.tab, [data-part], #partDetail button, #partDetail .mdl, #hlOwned', boxOf(tag)]);
    const own = await txt(page, '#hlOwned'), subT = await txt(page, '[data-part="p:headlights"] .ms'), badge = await txt(page, '[data-part="p:headlights"] .mb');
    const lampRow = await txt(page, '[data-part="p:lamps"] .mb');
    if (keep) await shot(page, 'p6-' + tag + '-headlights-owned');
    await load(page, '?career=parts&preview=car&part=p:headlights');
    const ownCar = await txt(page, '#hlOwned'), subC = await txt(page, '[data-part="p:headlights"] .ms'), lampCar = await txt(page, '[data-part="p:lamps"] .mb');
    await load(page, '?career=1');
    const gone1 = await hiddenAttr(page, '#rcNight'), c6 = await page.evaluate(CLIP, ['depot', '.tab, .route, .rsel, .rline, .rfacts div, .actions button']);
    await page.click('#tabMap'); await sleep(150);
    const gone2 = !(await page.$('#mapNight'));
    check(G, tag + ' Headlights owned: the card reads "Owned, every vehicle" on the tuk tuk and on the Taxi, with no buy button; Night lights is on sale again (KSh 160 on the tuk tuk, KSh 240 on the Taxi); the padlock row is gone from the Trip tab and the Map; nothing clipped',
      b5.bad.length === 0 && !b5.scrolls && own === 'Owned, every vehicle' && subT === 'Owned, every vehicle' && badge === 'Owned' && ownCar === 'Owned, every vehicle' && subC === 'Owned, every vehicle' &&
      lampRow === 'KSh 160' && lampCar === 'KSh 240' && gone1 && gone2 && c6.bad.length === 0 && !c6.scrolls && !(await page.$('#btnPartBuy')), { b5, own, subT, badge, ownCar, lampRow, lampCar, gone1, gone2 });
    await ctx.close();
  }

  /* ===== 13b. The purchase by real clicks: one write, the card and the trip card at once, trip 4 turns to night ===== */
  for (const [w, hh, touch] of [[390, 844, true], [320, 568, true], [1280, 720, false]]) {
    const tag = w + 'x' + hh;
    const ctx = await browser.newContext({ viewport: { width: w, height: hh }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
    const page = await open(ctx, 'p6-buy-' + tag, '?career=1', { [KEY]: trip4(0) });
    const s0 = await snap(page), before = await txt(page, '#rcCond'), row0 = await page.evaluate(ROWINFO, '#rcNight'), bonus0 = await txt(page, '#rcBonus');
    await page.click('#tabBase'); await sleep(150);
    await page.click('#btnParts'); await sleep(200);
    await page.click('[data-part="p:headlights"]'); await sleep(150);
    const sp0 = await spy(page);
    await page.click('#btnPartBuy'); await sleep(150);
    await page.click('#btnPartYes'); await sleep(250);
    const sp1 = await spy(page), sv = JSON.parse(sp1.raw), live = await txt(page, '#live');
    /* at once, without leaving Base: the Trip tab's card behind this pane is already re-rendered */
    const rowNow = await hiddenAttr(page, '#rcNight'), condNow = await txt(page, '#rcCond'), bonusNow = await txt(page, '#rcBonus');
    const own = await txt(page, '#hlOwned'), sub = await txt(page, '[data-part="p:headlights"] .ms'), noBuy = !(await page.$('#btnPartBuy')) && !(await page.$('#btnPartYes'));
    const s1 = await snap(page);
    check(G, tag + ' buying Headlights by real clicks (village trip 4 next, KSh 5,000): one write with cash 4,800 and flags.headlights 1 together; the card reads "Owned, every vehicle" with no buy button; the announcement is "Headlights fitted. Night trips are open. Wallet KSh 4,800."; Respect is unchanged',
      !sp0.sets[KEY] && sp1.sets[KEY] === 1 && sv.cash === 4800 && sv.flags.headlights === 1 && sv.rev === 8 && own === 'Owned, every vehicle' && sub === 'Owned, every vehicle' && noBuy &&
      live === 'Headlights fitted. Night trips are open. Wallet KSh 4,800.' && s1.progress.respect.total === s0.progress.respect.total && JSON.stringify(sv.vehicles) === JSON.stringify(s0.progress.save.vehicles), { sets: sp1.sets, flags: sv.flags, cash: sv.cash, own, live });
    await page.click('#tabTrip'); await sleep(200);
    const after = await txt(page, '#rcCond'), c1 = await page.evaluate(CLIP, ['depot', '.tab, .route, .rline, .rfacts div, .actions button']), f1 = await fontAudit(page);
    check(G, tag + ' the trip card updates at once after the purchase: before, "Departs ' + before.slice(8, 13) + '. Day." with the padlock row and the day bonus KSh 594; after, the same seed reads "Departs 05:18. Night: slower, fare +6%.", bonus KSh 630, and the row is gone; no scrolling, nothing clipped, text at least 14 px',
      row0.shown && /^Departs \d\d:\d\d\. Day\.$/.test(before) && bonus0 === 'KSh 594' && rowNow && condNow === 'Departs 05:18. Night: slower, fare +6%.' && bonusNow === 'KSh 630' && after === condNow &&
      c1.bad.length === 0 && !c1.scrolls && f1.bad.length === 0, { before, bonus0, condNow, bonusNow, c1, font: f1.bad });
    await shot(page, 'p6-' + tag + '-trip-card-after-purchase-night');
    if (tag === '1280x720') {
      await page.click('#btnDrive');
      const s = await waitFor(page, (x) => x.mode === 'running', 3000, 'p6 night trip after purchase');
      await sleep(1500);
      const s2 = await snap(page);
      check(G, 'the run uses what the card shows: Drive after the purchase starts seed 1297168673 as a night trip (fare factor x1.06, night level 1, the canvas label says "at night")',
        s.career.seed === 1297168673 && s.loadout.cond.light === 'night' && s.loadout.cond.band === 'predawn' && s.loadout.config.fareFactor === 1.06 && s2.loadout.nightLevel === 1 && / at night/.test(s2.canvasLabel), { cond: s.loadout.cond, night: s2.loadout.nightLevel });
      await shot(page, 'p6-1280x720-trip4-night-run');
    }
    await ctx.close();
  }

  /* ===== 13c. Real trips without Headlights are day trips, by hand and on autostart autopilot ===== */
  {
    const ctx = await browser.newContext(desktop);
    /* by hand: village trip 4 (its seed rolls night) on a save without Headlights */
    const page = await open(ctx, 'p6-gated-hand', '?career=1', { [KEY]: trip4(0) });
    await page.click('#btnDrive');
    const s = await waitFor(page, (x) => x.mode === 'running', 3000, 'p6 gated by hand');
    await sleep(1500);
    const s2 = await snap(page), chip = await txt(page, '#live');
    check(G, 'a real trip by hand without Headlights: village trip 4 (seed 1297168673, a night seed) starts as a day trip: light day, fare factor x1, night level 0 (so no Career beam is drawn), the canvas label says "by day", and the start line names no night',
      s.career.seed === 1297168673 && s.loadout.cond.light === 'day' && s.loadout.cond.gated === true && s.loadout.config.fareFactor === 1 && JSON.stringify(s.loadout.config.night) === '[0,0]' &&
      s2.loadout.nightLevel === 0 && s2.trip.light === 'day' && / by day/.test(s2.canvasLabel) && !/night/i.test(s2.canvasLabel), { cond: s.loadout.cond, label: s2.canvasLabel, chip });
    await shot(page, 'p6-1280x720-trip4-gated-day-run');
    await page.close();
    /* autostart autopilot follows the save: night, dusk and dawn seeds on three routes, without and with Headlights */
    const CASES = [['h2a', 7, 'night'], ['h2a', 12, 'dusk'], ['h1b', 3, 'night'], ['h2b', 11, 'night']];
    const got = [];
    for (const [route, seed, natural] of CASES) {
      for (const hl of [0, 1]) {
        const save = JSON.parse(hub2(hl)); save.sel = { route, vehicle: 'car' };
        const p = await open(ctx, 'p6-auto-' + route + seed + hl, '?career=1&autostart=1&autopilot=1&seed=' + seed, { [KEY]: JSON.stringify(save) });
        const a = await waitFor(p, (x) => x.mode === 'running', 3000, 'p6 autostart ' + route + seed);
        await sleep(700);
        const b = await snap(p), sp = await spy(p);
        got.push({ route, seed, hl, natural, light: a.loadout.cond.light, fare: a.loadout.config.fareFactor, night: b.loadout.nightLevel, fog: a.loadout.cond.fog, preview: a.career.preview, wrote: !!sp.sets[KEY] });
        await p.close();
      }
    }
    const okNo = got.filter((x) => x.hl === 0).every((x) => x.light === 'day' && x.fare === 1 && x.night === 0 && !x.preview && !x.wrote);
    const okYes = got.filter((x) => x.hl === 1).every((x) => x.light === x.natural && x.fare > 1 && !x.wrote);
    check(G, 'a real Career trip on autostart autopilot follows the save: night and dusk seeds on the town circuit, the market run and the hill run are day trips (fare x1, night level 0) without Headlights and their natural night or dusk with them; the hill run keeps its day fog without Headlights; autopilot writes nothing',
      okNo && okYes && got.filter((x) => x.route === 'h2b').every((x) => x.fog === true), got);
    await ctx.close();
  }

  /* ===== 13d. Preview trips roll as if Headlights is owned and write nothing ===== */
  {
    const ctx = await browser.newContext(desktop);
    const SHOTS = [['h1b', 'car', 3, 'night'], ['h2a', 'car', 7, 'night'], ['h2a', 'car', 6, 'day'], ['h1b', 'car', 1, 'day'], ['h2b', 'car', 1, 'day'], ['h2b', 'tuk', 11, 'night'], ['h2a', 'car', 12, 'dusk']];
    const rows = [];
    for (const [route, veh, seed, light] of SHOTS) {
      const c = [];
      for (const hl of [0, 1]) {
        const p = await open(ctx, 'p6-preview-' + route + seed + hl, '?career=1&trip=' + route + '&vehicle=' + veh + '&seed=' + seed + '&autopilot=1', { [KEY]: hub2(hl) });
        const a = await waitFor(p, (x) => x.mode === 'running', 3000, 'p6 preview ' + route + seed);
        const sp = await spy(p);
        c.push({ cond: JSON.stringify(a.loadout.cond), light: a.loadout.cond.light, preview: a.career.preview, wrote: !!sp.sets[KEY], gated: a.loadout.cond.gated });
        await p.close();
      }
      rows.push({ route, seed, want: light, a: c[0].light, same: c[0].cond === c[1].cond, preview: c[0].preview && c[1].preview, wrote: c[0].wrote || c[1].wrote, gated: c[0].gated });
    }
    check(G, 'preview trips (?trip=) roll as if Headlights is owned: the seven phase 5 screenshot seeds give their phase 5 light (night, night, day, day, day, night, dusk) and identical conditions on a save without Headlights and a save with them; nothing is written, and the save without Headlights still has none',
      rows.every((r) => r.a === r.want && r.same && r.preview && !r.wrote && r.gated === undefined), rows);
    await ctx.close();
  }

  /* ===== 13e. An older save: the flag is inferred on load, with no write ===== */
  {
    const ctx = await browser.newContext(desktop);
    const up5 = { nitro: 0, horn: 1, sound: 0, steer: 0, body: 0, engine: 0, brakes: 0, tyreM: 0, tyreW: 0, tyreA: 0, susp: 0, seats: 0, lamps: 0, extras: 0 };
    const drove = mk({ cash: 900, vehicles: { tuk: { dist: 1800, up: up5 } }, routes: { h1a: t(1, 4) }, flags: { seenIntro: 0, legacyBest: 0, firstRain: 0 } });
    const dayOnly = mk({ cash: 900, vehicles: { tuk: { dist: 1400, up: up5 } }, routes: { h1a: t(1, 3) }, flags: { seenIntro: 0, legacyBest: 0, firstRain: 0 } });
    const phase4 = mk({ cash: 900, vehicles: { tuk: { dist: 9000, up: { horn: 1, sound: 0, steer: 0, body: 0 } } }, routes: { h1a: t(1, 30) }, flags: { seenIntro: 0, legacyBest: 0 } });
    const out = [];
    for (const [name, save] of [['drove', drove], ['dayOnly', dayOnly], ['phase4', phase4]]) {
      const p = await open(ctx, 'p6-old-' + name, '?career=1', { [KEY]: save });
      const s = await snap(p), sp = await spy(p), row = await p.evaluate(ROWINFO, '#rcNight');
      out.push({ name, flag: s.progress.save.flags.headlights, row: row.shown, wrote: !!sp.sets[KEY], stored: JSON.parse(sp.raw).flags.headlights });
      if (name === 'drove') await shot(p, 'p6-1280x720-older-save-headlights-inferred');
      await p.close();
    }
    check(G, 'older saves with no flags.headlights: a phase 5 save whose fourth village trip was the night trip opens with Headlights (no padlock row); a day-only phase 5 save and a phase 4 shaped save open without them (the row shows); none of the three loads writes, and the stored save still has no such key',
      out[0].flag === 1 && !out[0].row && out[1].flag === 0 && out[1].row && out[2].flag === 0 && out[2].row && out.every((x) => !x.wrote && x.stored === undefined), out);
    await ctx.close();
  }

  /* ===== 13f. An impounded vehicle's parts view stays inspect only; a stale tab cannot buy ===== */
  {
    const ctx = await browser.newContext(desktop);
    const held = mk({ cash: 60000, sel: { route: 'h2a', vehicle: 'tuk' }, vehicles: { tuk: { dist: 5000 }, car: { dist: 9000, impound: 2 } },
      routes: { h1a: t(1, 9), h1b: t(1, 6), x12: t(1, 2), h2a: t(1, 3) }, flags: { firstRain: 1, headlights: 0 } });
    const page = await open(ctx, 'p6-impound', '?career=parts&preview=car&part=p:headlights', { [KEY]: held });
    const why = await txt(page, '#partReason'), noBuy = !(await page.$('#btnPartBuy'));
    await load(page, '?career=parts&preview=tuk&part=p:headlights');
    const canBuy = !!(await page.$('#btnPartBuy'));
    /* another tab writes: this tab is stale and has no buy path */
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('matatuRush.save')); s.rev++; s.cash += 1; Storage.prototype.setItem.call(localStorage, 'matatuRush.save', JSON.stringify(s)); });
    const spOther = await spy(page);   /* the spy also counted the other tab's write made just above */
    await page.click('#btnPartBuy').catch(() => {}); await sleep(150);
    const yes = await page.$('#btnPartYes');
    if (yes) { await yes.click(); await sleep(200); }
    const sp = await spy(page), s = await snap(page), note = await txt(page, '#dNotices');
    check(G, 'the Headlights card on an impounded Taxi is inspect only ("Locked: Impounded: release it first. Price KSh 200", no buy button) while the free tuk tuk can buy; in a tab that fell behind the purchase is refused, nothing is written, and Career asks for a reload',
      why === 'Locked: Impounded: release it first. Price KSh 200' && noBuy && canBuy && sp.sets[KEY] === spOther.sets[KEY] && JSON.parse(sp.raw).flags.headlights === 0 && s.progress.save.flags.headlights === 0 && /Reload to continue/.test(note || ''), { why, noBuy, canBuy, sets: sp.sets, note });
    await ctx.close();
  }
}

module.exports = { run };
