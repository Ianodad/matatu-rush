/* Matatu Rush: phase 5 Career checks in the browser (Playwright, file:// only). Called by tests/run-tests.cjs as
   section 12. Driven by real clicks and keys; game state is only READ through window.MatatuRush. Storage is prepared by
   writing localStorage before a page load (GAME-SYSTEM 12.7). Screenshots go to out/career5/ (copy them out to
   .build-logs/phase-5-screenshots/ before restoring out/).

   Covers: the Crew tab (mtaa respect, rank, the rank ladder, dent and trust, crew skills, a crew purchase), the Base parts
   view (sections, card states, a locked card with its reason and no buy path, one write per purchase, the stat panel
   preview before buying, a tyre fit, a kit bought and equipped with its Respect and option B card line, an impounded
   vehicle inspect only), Respect gates on the Map and the vehicle strip, the route card's conditions against the run's
   (and after backing out and a reload), the scripted first rain trip set in one write, rain, night (rural and town) and
   fog trips with their reveal and fare factor, and every new screen at 320x568, 844x390, 390x844 and 1280x720 with no
   scrolling, nothing clipped, text at least 14 px and no typographic dashes or curly quotes.

   Written seeds (preview trips, ?career=1&trip=ROUTE&vehicle=ID&seed=N, on a save past the first rain):
     h1b seed 3: rural night, dry      h2a seed 7: town night, dry      h2a seed 6: day, wet road      h1b seed 1: day, rain
     h2b seed 1: day, fog on the hill  h2b seed 11: night and fog       x12 seed 50: night and rain    h2a seed 12: dusk */
'use strict';
const fs = require('fs');
const path = require('path');

const KEY = 'matatuRush.save';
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
    if (!inView || !inBox || clipped) bad.push({ el: el.id || el.getAttribute('data-part') || el.getAttribute('data-crew') || el.className || el.tagName, top: Math.round(r.top), bottom: Math.round(r.bottom), clipped, inBox });
  }
  if (scrollBox) { const b = root.querySelector(scrollBox); if (b) b.scrollTop = 0; }
  return { n: items.length, bad, scrolls: root.scrollHeight > root.clientHeight + 1, sideways: document.documentElement.scrollWidth > innerWidth };
};
/* typographic dashes and curly quotes anywhere in the visible text of the page */
const DASHES = () => /[\u2013\u2014\u2018\u2019\u201c\u201d]/.test(document.body.innerText);
/* mean brightness of the game canvas (0 to 255) */
const BRIGHT = () => {
  const c = document.getElementById('game'), x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height).data;
  let s = 0, n = 0;
  for (let i = 0; i < d.length; i += 4 * 37) { s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; n++; }
  return s / n;
};

async function run(browser, h) {
  const { check, watch, snap, waitFor, fontAudit, fontsReady, sleep, URL, OUT } = h;
  const SH = path.join(OUT, 'career5');
  fs.mkdirSync(SH, { recursive: true });
  const shot = (page, name) => page.screenshot({ path: path.join(SH, name + '.png') });
  const G = 'phase5-ui';
  async function open(ctx, label, query, prep) {
    const page = await ctx.newPage(); watch(page, label);
    await page.addInitScript(LS_SPY);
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
  const t = (lic, trips, extra) => Object.assign({ lic, trips, runs: trips, best: 0 }, extra || {});
  const desktop = { viewport: { width: 1280, height: 720 } };
  /* well into hub 2, past the first rain: the taxi at level 3 with steering 1, murram tyres fitted and Door speakers; a dent */
  const HUB2 = JSON.stringify({ v: 1, rev: 9, cash: 60000, sel: { route: 'h2a', vehicle: 'car' },
    vehicles: { tuk: { dist: 5000 }, car: { dist: 9000, up: { steer: 1, tyreM: 1 }, fit: { tyre: 'm', deck: 'sndS' }, looks: ['sndS'] }, mpv: { dist: 2000 } },
    routes: { h1a: t(1, 9), h1b: t(1, 6), x12: t(1, 2), h2a: t(1, 3), h2b: t(1, 0) }, hubs: { H1: { stagePermit: 1 } },
    /* phase 6 edit (revision 8.3): this fixture owns Headlights, because the night departure card, the Night lights card and
       the real night trips checked from it need a save that can roll night */
    crew: { makanga: 1 }, respect: { dent: 6 }, flags: { firstRain: 1, headlights: 1 } });
  /* hub 3 with the van impounded and the MPV fitted to the cap (seats tier 3) with kits, for the option B card line */
  const HUB3 = JSON.stringify({ v: 1, rev: 14, cash: 90000, sel: { route: 'h3a', vehicle: 'mpv' },
    vehicles: { tuk: {}, car: { dist: 9000 }, mpv: { dist: 20000, up: { seats: 3 }, looks: ['sndS', 'trim1'] }, van: { dist: 3000, impound: 2 } },
    /* phase 6 edit (revision 8.3): owns Headlights, so the impounded van's Night lights card still reads "Impounded: release it first" */
    routes: { h1a: t(1, 9), h1b: t(1, 9), x12: t(1, 2), h2a: t(1, 3), x23: t(1, 1), h3a: t(1, 2) }, flags: { firstRain: 1, headlights: 1 } });

  /* ===== 12a. The new screens at the four sizes ===== */
  {
    const sizes = [[320, 568, true], [844, 390, true], [390, 844, true], [1280, 720, false]];
    for (const [w, hh, touch] of sizes) {
      const tag = w + 'x' + hh;
      const ctx = await browser.newContext({ viewport: { width: w, height: hh }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
      const page = await open(ctx, 'p5-layout-' + tag, '?career=crew', { [KEY]: HUB2 });
      const c1 = await page.evaluate(CLIP, ['depot', '.tab, .rbox .rsn, .rbox .rparts div, .trust, .ranks li, [data-crew], #crewDetail button', '.hubs']);
      const f1 = await fontAudit(page), d1 = await page.evaluate(DASHES);
      const s1 = await snap(page);
      const rank = await txt(page, '#rsRank'), total = await txt(page, '#rsTotal'), trust = await txt(page, '#rsTrust'), ranks = await page.$$eval('.ranks li', (x) => x.map((e) => e.textContent.trim()));
      /* revision 8.4 R3 edit (spec 7.4): the Crew header now reads the rank plus gloss ("Dere (driver...)") and the
         ladder rows now carry the gloss and an "Opens: ..." line. Match the rank by prefix and the ladder rows by
         the opening "Name N" segment instead of equality. */
      check(G, tag + ' Crew tab (revision 8.4 R3 wording, spec 7.4): mtaa respect with its rank and the 8-tier rank ladder (Mgeni 0 to Legend ya Mtaa 1,800) with gloss and "Opens:" rows, vehicles, routes, kits and the dent, the trust line, and the three crew skills; every row reachable, no scrolling, nothing clipped, text at least 14 px, no typographic dashes',
        c1.bad.length === 0 && !c1.scrolls && !c1.sideways && f1.bad.length === 0 && !d1 && +total === s1.progress.respect.total && rank.indexOf(s1.progress.respect.rank) === 0 &&
        trust === '3 clean trips to repair the dent' && ranks.length === 8 /* revision 8.4 edit (REV8-4-RESPECT 4.2): the ladder has 8 named tiers, was 6 */ && /^Mgeni 0/.test(ranks[0]) && /^Manamba 50/.test(ranks[1]) && /^Legend ya Mtaa 1,800/.test(ranks[7]) && /Opens:/.test(ranks[0]) && (await page.$$('[data-crew]')).length === 3, { c1, font: f1.bad, total, rank, trust, ranks });
      await shot(page, 'p5-' + tag + '-crew-respect-ranks');
      await page.goto(URL + '?career=parts&preview=car'); await page.waitForFunction(() => !!window.MatatuRush); await fontsReady(page); await sleep(250);
      const b1 = await page.evaluate(CLIP, ['depot', '.tab, .pphead .pvn, .pphead button, .ppstats div, [data-part], #partDetail button, #partDetail .mdl', tag === '844x390' || tag === '1280x720' ? '#partList' : '.pscroll']);
      const f2 = await fontAudit(page), d2 = await page.evaluate(DASHES);
      const heads = await page.$$eval('#partList .hn', (x) => x.map((e) => e.textContent.trim()));
      check(G, tag + ' Base parts view of the taxi: the sections Performance, Comfort and capacity and Night lights, the stat panel with the locked class line, every card reachable in its scroll box, the picked card\'s detail and buy button; no scrolling, nothing clipped, text at least 14 px, no dashes',
        b1.bad.length === 0 && !b1.scrolls && !b1.sideways && f2.bad.length === 0 && !d2 && heads.join() === 'Performance,Comfort and capacity,Night lights' &&
        /bigger class only/.test(await txt(page, '#ppStats')) && (await page.$$('[data-part]')).length >= 20, { b1, font: f2.bad, heads });
      await shot(page, 'p5-' + tag + '-base-parts');
      /* the confirm step of a buy, and a locked card */
      await page.click('[data-part="p:engine"]'); await sleep(120);
      await page.click('#btnPartBuy'); await sleep(120);
      const b2 = await page.evaluate(CLIP, ['depot', '.tab, #partDetail button, #partDetail .ask, #partDetail .mdl', tag === '844x390' || tag === '1280x720' ? '#partList' : '.pscroll']);
      check(G, tag + ' Base buy confirm step (engine tune tier 1, KSh 360): the question repeats the price and the wallet after; Buy and Cancel fully on screen, no scrolling',
        b2.bad.length === 0 && !b2.scrolls && /^Buy Engine tune tier 1 for KSh 360\? Wallet after: KSh 59,640\.$/.test(await txt(page, '#partAsk')), { b2, ask: await txt(page, '#partAsk') });
      await shot(page, 'p5-' + tag + '-base-confirm');
      await page.click('#btnPartNo'); await sleep(80);
      await page.click('[data-part="p:tyreA"]'); await sleep(120);
      const lk = await txt(page, '#partReason');
      check(G, tag + ' a locked card shows its reason in words and has no buy path: All-round tyres, "Locked: Sold in Nairobi", no buy button', /Locked: Sold in Nairobi/.test(lk || '') && !(await page.$('#btnPartBuy')), lk);
      await shot(page, 'p5-' + tag + '-base-locked-card');
      await page.goto(URL + '?career=1&seed=3'); await page.waitForFunction(() => !!window.MatatuRush); await fontsReady(page); await sleep(250);
      await page.selectOption('#rcSelect', 'h1b'); await sleep(150);
      const t1 = await page.evaluate(CLIP, ['depot', '.tab, .route, .rsel, .rfacts div, .actions button']);
      const f3 = await fontAudit(page);
      check(G, tag + ' Trip tab with a night departure on the market run: the conditions in the route line ("Departs 20:52. Night: slower, fare +6%."); no scrolling, nothing clipped, text at least 14 px',
        t1.bad.length === 0 && !t1.scrolls && f3.bad.length === 0 && /Departs 20:52\. Night: slower, fare \+6%\./.test(await txt(page, '#rcCond')), { t1, cond: await txt(page, '#rcCond') });
      await shot(page, 'p5-' + tag + '-trip-night-card');
      await ctx.close();
    }
  }

  /* ===== 12b. Base purchases by real clicks: one write each; preview before buying; tyre fit; kit and its Respect ===== */
  {
    const ctx = await browser.newContext(desktop);
    const page = await open(ctx, 'p5-base-buy', '?career=parts&preview=car', { [KEY]: HUB2 });
    const before = JSON.parse((await spy(page)).raw);
    await page.click('[data-part="p:steer"]'); await sleep(120);
    const pv = await txt(page, '#ppStats'), chg = await txt(page, '#partDetail .chg');
    const sp0 = await spy(page);
    check(G, 'picking a card previews it before any purchase: the stat panel shows "Lane change 10.5 to 11" and the detail repeats the change; nothing is written',
      /Lane change\s*10\.5 to 11/.test(pv) && /Lane change 10\.5 to 11/.test(chg || '') && !sp0.sets[KEY], { pv, chg, sets: sp0.sets });
    await page.click('#btnPartBuy'); await sleep(100); await page.click('#btnPartYes'); await sleep(200);
    const sp1 = await spy(page), s1 = JSON.parse(sp1.raw);
    check(G, 'buying Steering tier 2 by clicks is one write: the wallet down by exactly KSh 540 and the tier up, together', sp1.sets[KEY] === 1 && s1.cash === before.cash - 540 && s1.vehicles.car.up.steer === 2 && s1.rev === before.rev + 1, { sets: sp1.sets, cash: s1.cash });
    await page.click('[data-part="p:tyreW"]'); await sleep(120);
    await page.click('#btnPartBuy'); await sleep(100); await page.click('#btnPartYes'); await sleep(200);
    const s2 = JSON.parse((await spy(page)).raw);
    await page.click('#btnFit'); await sleep(200);
    const sp3 = await spy(page), s3 = JSON.parse(sp3.raw);
    check(G, 'tyres: buying wet road tyres keeps the fitted murram tyres; "Fit for the next trip" switches the one fitted compound in one write, free',
      s2.vehicles.car.fit.tyre === 'm' && s2.vehicles.car.up.tyreW === 1 && s3.vehicles.car.fit.tyre === 'w' && s3.cash === s2.cash && sp3.sets[KEY] === 3, { fit: [s2.vehicles.car.fit.tyre, s3.vehicles.car.fit.tyre], sets: sp3.sets });
    await page.click('[data-part="k:hoot1"]'); await sleep(120);
    const line = await txt(page, '#partDetail .kitline');
    await page.click('#btnPartBuy'); await sleep(100); await page.click('#btnPartYes'); await sleep(200);
    const s4 = JSON.parse((await spy(page)).raw), snap4 = await snap(page);
    check(G, 'a kit (Two-tone hooter on the taxi, which has Door speakers): the card line shows "+1 respect, +0.05% trip bonus", the room left under the shared +6% cap (5.9%) and the step applied; bought in one write and equipped; Respect from kits goes from 2 to 3',
      /^\+1 respect, \+0\.05% trip bonus \(nominal\)\. Room under the \+6% cap: 5\.9%\. Applied now: \+0\.05%\.$/.test(line || '') && s4.vehicles.car.looks.indexOf('hoot1') >= 0 && s4.vehicles.car.fit.hoot === 'hoot1' &&
      snap4.progress.respect.pimpBy.car === 3, { line, looks: s4.vehicles.car.looks, fit: s4.vehicles.car.fit });
    await page.click('#btnUnequip'); await sleep(200);
    const s5 = JSON.parse((await spy(page)).raw), snap5 = await snap(page);
    check(G, 'unequipping a kit keeps its Respect (owned, not equipped) and is one free write', s5.vehicles.car.fit.hoot === '' && snap5.progress.respect.pimpBy.car === 3 && s5.cash === s4.cash, s5.vehicles.car.fit);
    await shot(page, 'p5-base-kit-1280x720');
    await page.click('[data-part="k:sndM"]'); await sleep(120);
    const m = await txt(page, '#partDetail');
    check(G, 'Boot box and amp on the taxi once Door speakers are owned and respect is over 150 (this save: 226): on sale, with its card line', /\+3 respect/.test(m || '') && !!(await page.$('#btnPartBuy')), m);
    await ctx.close();
    /* the same card on a save under respect 150 (taxi with Door speakers at hub 2, respect 122) */
    const ctxL = await browser.newContext(desktop);
    const LOW = JSON.stringify({ v: 1, rev: 5, cash: 9000, vehicles: { car: { dist: 9000, looks: ['sndS'], fit: { deck: 'sndS' } } }, routes: { h1a: t(1, 9), h1b: t(1, 9), x12: t(1, 1) }, flags: { firstRain: 1 } });
    const pl = await open(ctxL, 'p5-kit-gate', '?career=parts&preview=car&part=k:sndM', { [KEY]: LOW });
    const ml = await txt(pl, '#partReason');
    /* revision 8.4 R3 edit (spec 7.3): kit lock line now reads "Locked: Needs Dere (Respect 150). You have 122, 28 to go." with no "Price KSh X" tail (dropped for Respect-locked cards). */
    check(G, 'a revision 8 kit gate in words (revision 8.4 R3 wording, spec 7.3): Boot box and amp on a taxi at respect 122 reads "Locked: Needs Dere (Respect 150). You have 122, 28 to go.", with no buy button', /Locked: Needs Dere \(Respect 150\)\. You have \d+, \d+ to go\./.test(ml || '') && !(await pl.$('#btnPartBuy')), ml);
    await shot(pl, 'p5-base-kit-respect-gate-1280x720');
    await ctxL.close();
  }
  {
    /* option B card line on a vehicle whose seats and cabin are maxed; the impounded van is inspect only */
    const ctx = await browser.newContext(desktop);
    const page = await open(ctx, 'p5-base-cap', '?career=parts&preview=mpv', { [KEY]: HUB3 });
    await page.click('[data-part="k:sndM"]'); await sleep(150);
    const line = await txt(page, '#partDetail .kitline'), st = await txt(page, '#ppStats');
    check(G, 'option B on the stat panel and the card: the MPV with seats and cabin maxed shows "Trip bonus +6% / 6%" and "Respect fare +0.2% nominal, 0% applied", and Boot box and amp still shows its Respect with "Trip bonus already at its +6% cap"',
      /\+3 respect, \+0\.15% trip bonus \(nominal\)\. Trip bonus already at its \+6% cap\./.test(line || '') && /Trip bonus\s*\+6% \/ 6%/.test(st) && /Respect fare\s*\+0\.2% nominal, 0% applied/.test(st), { line, st });
    await page.click('[data-part="k:sndS"]'); await sleep(150);
    const ownedLine = await txt(page, '#partDetail .kitline'), stOwned = await txt(page, '#ppStats');
    check(G, 'option B on an already-owned kit at maxed seats: Door speakers (owned) still shows its Respect, the vehicle term (+0.2% nominal) and 0% applied',
      /^Earns 2 respect on this vehicle\. Respect term \+0\.2% nominal, 0% applied\.$/.test((ownedLine || '').trim()) && /Respect fare\s*\+0\.2% nominal, 0% applied/.test(stOwned), { ownedLine, stOwned });
    await shot(page, 'p5-base-option-b-cap-1280x720');
    await page.goto(URL + '?career=parts&preview=van'); await page.waitForFunction(() => !!window.MatatuRush); await sleep(250);
    const rows = await page.$$eval('[data-part]', (x) => x.map((e) => e.getAttribute('data-part')));
    const found = [];
    for (const k of ['p:steer', 'p:seats', 'k:sndS', 'p:tyreM', 'p:lamps']) {
      await page.click('[data-part="' + k + '"]'); await sleep(80);
      found.push({ k, buy: !!(await page.$('#btnPartBuy')), fit: !!(await page.$('#btnFit')), eq: !!(await page.$('#btnEquip')), why: await txt(page, '#partReason') });
    }
    const sp = await spy(page);
    check(G, 'an impounded vehicle in Base is inspect only: the hold line shows, every card reads "Impounded: release it first", and no buy, fit or equip button exists; nothing written',
      await visible(page, '#ppHold') && rows.length > 15 && found.every((f) => !f.buy && !f.fit && !f.eq && /Impounded: release it first/.test(f.why || '')) && !sp.sets[KEY], found);
    await shot(page, 'p5-base-impounded-1280x720');
    await page.goto(URL + '?career=base&preview=van'); await page.waitForFunction(() => !!window.MatatuRush); await sleep(250);
    /* phase 7 edit (REV8-RESPECT 7: "Impounded vehicles: preview yes, buy and equip no"): the impounded van now offers
       "Preview kits", which opens the same inspect-only view checked just above. It still offers Release and still does
       not offer "Parts and kits". Before phase 7 this check required that no such button existed at all. */
    check(G, 'the impounded van in the vehicle strip offers Release and, from phase 7, "Preview kits" (inspect only), not Parts and kits',
      (await txt(page, '#btnParts')) === 'Preview kits' && !!(await page.$('#btnRel')) && /Impounded/.test(await txt(page, '#pvAction')));
    await ctx.close();
  }

  /* ===== 12c. Respect gates on the Map and the vehicle strip; crew purchase by clicks ===== */
  {
    const ctx = await browser.newContext(desktop);
    const GATE = JSON.stringify({ v: 1, rev: 3, cash: 50000, routes: { h1a: t(1, 3) } });
    const page = await open(ctx, 'p5-gates', '?career=map', { [KEY]: GATE });
    await page.click('[data-route="h1b"]'); await sleep(150);
    const why = await txt(page, '#mapReason');
    /* revision 8.4 R3 edit (spec 7.3): route lock now reads "Locked: Needs Respect 50 (Manamba band). You have 30 toward it, 20 to go." (no "Licence KSh" tail for Respect-locked). */
    check(G, 'Map: the market run with its trips done and the cash in hand is locked by respect: "Locked: Needs Respect 50 (Manamba band). You have 30 toward it, 20 to go." (revision 8.4 R3 wording, spec 7.3)', /Needs Respect 50 \(Manamba band\)\. You have 30 toward it, 20 to go\./.test(why || '') && !(await page.$('#btnLic')), why);
    await shot(page, 'p5-map-respect-gate-1280x720');
    await page.goto(URL + '?career=crew'); await page.waitForFunction(() => !!window.MatatuRush); await sleep(250);
    await page.click('[data-crew="rada"]'); await sleep(100);
    await page.click('#btnCrewBuy'); await sleep(100);
    const ask = await txt(page, '#crewAsk');
    await page.click('#btnCrewYes'); await sleep(200);
    const sp = await spy(page), s = JSON.parse(sp.raw);
    check(G, 'Crew tab: Dere reflexes level 1 for KSh 2,000 by clicks, after a confirm that repeats the price; one write with the cash', /^Buy Dere reflexes level 1 for KSh 2,000\? Wallet after: KSh 48,000\.$/.test(ask || '') && sp.sets[KEY] === 1 && s.crew.rada === 1 && s.cash === 48000, { ask, sets: sp.sets });
    await ctx.close();
    const ctx2 = await browser.newContext(desktop);
    const p2 = await open(ctx2, 'p5-strip', '?career=base&preview=van', { [KEY]: JSON.stringify({ v: 1, rev: 3, cash: 200000, vehicles: { car: {}, mpv: {} }, routes: { h1a: t(1, 9), x12: t(1, 1), h2a: t(1, 3), x23: t(1, 1) } }) });
    const tile = await p2.$eval('[data-vehicle="van"]', (e) => e.textContent.trim());
    /* revision 8.4 R3 edit (spec 7.3): vehicle lock line now reads "Locked: Needs Respect 240 (Dere band). You have H toward it, G to go." (badge still "Needs respect 240" lower case). */
    check(G, 'Base vehicle strip: the van at hub 3 with the cash but respect 225 shows "Needs respect 240" badge on its tile and a locked reason, no buy button (revision 8.4 R3 wording, spec 7.3)', /Needs respect 240/.test(tile) && /Locked: Needs Respect 240 \(Dere band\)/.test(await txt(p2, '#pvAction')) && !(await p2.$('#btnBuy')), tile);
    await ctx2.close();
  }

  /* ===== 12d. The route card's conditions equal the run's, survive backing out and a reload; the scripted first rain ===== */
  {
    const ctx = await browser.newContext(desktop);
    const page = await open(ctx, 'p5-card-run', '?career=1', { [KEY]: HUB2 });
    const card = await txt(page, '#rcCond');
    await page.click('#tabMap'); await sleep(100); await page.click('#tabBase'); await sleep(100); await page.click('#tabTrip'); await sleep(100);
    const back = await txt(page, '#rcCond');
    await page.reload(); await page.waitForFunction(() => !!window.MatatuRush); await sleep(300);
    const reload = await txt(page, '#rcCond');
    await page.click('#btnDrive');
    const s = await waitFor(page, (x) => x.mode === 'running', 3000, 'p5 card run');
    const c = s.loadout.cond;
    const want = 'Departs ' + c.depart + '. ' + { day: 'Day', night: 'Night: slower, fare +6%', dusk: 'Dusk: light fades, fare +3%', dawn: 'Dawn: light comes up, fare +3%' }[c.light] + '.' +
      (c.rain ? (c.mud && c.wet ? ' Rain: the murram is mud, the tarmac is wet.' : (c.mud ? ' Rain: the murram is mud.' : ' Rain: wet road.')) : '') + (c.fog ? ' Fog on the hill.' : '');
    check(G, 'the conditions on the route card are the conditions of the run (departure, light, rain, fog), and backing out to other tabs or reloading does not change them',
      card === want && back === card && reload === card && s.loadout.config.fareFactor === c.fare && s.loadout.config.rain === c.rain, { card, back, reload, want });
    await ctx.close();
  }
  {
    /* fresh path: the first market-run trip after its licence is the scripted rain trip, and banking it sets the flag */
    const ctx = await browser.newContext(desktop);
    const FIRST = JSON.stringify({ v: 1, rev: 4, cash: 1000, vehicles: { car: {} }, routes: { h1a: t(1, 3), h1b: t(1, 0) }, sel: { route: 'h1b', vehicle: 'car' } });
    const page = await open(ctx, 'p5-first-rain', '?career=1', { [KEY]: FIRST });
    const note = await txt(page, '#rcFirstRain'), vis = await visible(page, '#rcFirstRain');
    await shot(page, 'p5-first-rain-card-1280x720');
    await page.click('#btnDrive');
    const s0 = await waitFor(page, (x) => x.mode === 'running', 3000, 'first rain run');
    await sleep(2500);
    await shot(page, 'p5-first-rain-trip-1280x720');
    await page.keyboard.press('p'); await sleep(200);
    const sp0 = await spy(page);
    await page.click('#btnQuit'); await sleep(300);
    const sp1 = await spy(page), sv = JSON.parse(sp1.raw);
    const after = await txt(page, '#rcFirstRain'), vis2 = await visible(page, '#rcFirstRain');
    check(G, 'the scripted first rain trip (fresh path): the card says "First rain: the murram is mud, the tarmac wet. Take a smaller vehicle, a tarmac route, or go slower."; the run is a rain trip; quitting banks it in one write with flags.firstRain set; the next card has no notice',
      vis && note === 'First rain: the murram is mud, the tarmac wet. Take a smaller vehicle, a tarmac route, or go slower.' && s0.loadout.cond.scripted && s0.loadout.config.rain &&
      (sp1.sets[KEY] || 0) - (sp0.sets[KEY] || 0) === 1 && sv.flags.firstRain === 1 && !vis2, { note, cond: s0.loadout.cond, flag: sv.flags, after });
    await ctx.close();
  }

  /* ===== 12e. Rain, night and fog trips: the run config, the reveal, the look ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const run = async (q, name, ms, untilDist) => {
      const page = await open(ctx, 'p5-' + name, q, { [KEY]: HUB2 });
      await waitFor(page, (x) => x.mode === 'running', 3000, name);
      if (untilDist) await waitFor(page, (x) => x.dist >= untilDist || x.mode !== 'running', 90000, name + ' dist');
      else await sleep(ms);
      const s = await snap(page), b = await page.evaluate(BRIGHT), label = await page.evaluate(() => document.getElementById('game').getAttribute('aria-label'));
      await shot(page, 'p5-' + name + '-390x844');
      await page.close();
      return { s, b, label };
    };
    const rn = await run('?career=1&trip=h1b&vehicle=car&seed=3&autopilot=1', 'rural-night-trip', 6000);
    const tn = await run('?career=1&trip=h2a&vehicle=car&seed=7&autopilot=1', 'town-night-trip', 6000);
    const day = await run('?career=1&trip=h1b&vehicle=car&seed=2&autopilot=1', 'rural-day-trip', 6000);
    const tday = await run('?career=1&trip=h2a&vehicle=car&seed=1&autopilot=1', 'town-day-trip', 6000);
    const wet = await run('?career=1&trip=h2a&vehicle=car&seed=6&autopilot=1', 'rain-wet-road-trip', 6000);
    const mud = await run('?career=1&trip=h1b&vehicle=car&seed=1&autopilot=1', 'rain-mud-trip', 6000);
    const fog = await run('?career=1&trip=h2b&vehicle=car&seed=1&autopilot=1', 'fog-hill-trip', 0, 175);
    const nf = await run('?career=1&trip=h2b&vehicle=tuk&seed=11&autopilot=1', 'night-fog-tuk-trip', 0, 175);
    const L = (x) => x.s.loadout;
    check(G, 'a rural night trip (h1b, seed 3): night light, fare factor x1.06, unlit objects revealed at 78.5% scaled by the taxi\'s lamps (about 10.7 units, over the 10.5 floor), lit objects at the full 14; the canvas label says "at night"; the picture is darker than the same road by day',
      L(rn).cond.light === 'night' && L(rn).config.fareFactor === 1.06 && L(rn).reveal.unlit > 10.5 && L(rn).reveal.unlit < 11.1 && L(rn).reveal.lit === 14 && / at night/.test(rn.label) && rn.b < day.b * 0.75,
      { cond: L(rn).cond, reveal: L(rn).reveal, bright: [rn.b, day.b] });
    check(G, 'a rural night stays darker than a town night: the town night (h2a, seed 7) reveals unlit objects further (85% scaled by the lamps), and against its own road by day the town night keeps more of its light than the rural night does (street lamps)',
      L(tn).cond.light === 'night' && L(tday).cond.light === 'day' && L(tn).reveal.unlit > L(rn).reveal.unlit && tn.b / tday.b > rn.b / day.b, { town: L(tn).reveal, rural: L(rn).reveal, bright: { tn: tn.b, tday: tday.b, rn: rn.b, day: day.b } });
    check(G, 'a rain trip on a town route (h2a, seed 6): wet road config, fare factor 1 and the same stage fare as dry, full view distance; the canvas label says "in the rain"; on the market run (seed 1) the murram is mud',
      L(wet).cond.rain && L(wet).config.rain && L(wet).config.fareFactor === 1 && L(wet).config.baseFare === Math.round(Math.round(44 * 0.7 * 1.05)) && L(wet).reveal.unlit === 14 && / in the rain/.test(wet.label) &&
      /* the taxi on this save has murram tyres tier 1 fitted: mud x0.84 with 20% of the loss given back */
      L(mud).cond.mud && Math.abs(L(mud).config.surfaceRain[0].speed - (1 - 0.16 * 0.8)) < 1e-9, { wet: L(wet).cond, base: L(wet).config.baseFare, mud: L(mud).cond });
    check(G, 'fog on the hill run (h2b, seed 1): inside the fogged segments every object is revealed later (lit and unlit under 14), never under the 10.5 floor; the label says fog; night and fog together in the tuk tuk (seed 11) sit on the 10.5 floor',
      L(fog).cond.fog && L(fog).reveal.lit < 14 && L(fog).reveal.lit >= 10.5 && /fog on the hill/.test(fog.label) && L(nf).cond.fog && L(nf).cond.light === 'night' && L(nf).reveal.unlit === 10.5 && L(nf).reveal.lit >= 10.5,
      { fog: L(fog).reveal, nf: L(nf).reveal, nfDist: nf.s.dist });
    await ctx.close();
  }
}

module.exports = { run };
