/* Matatu Rush: phase 7 Career checks in the browser (Playwright, file:// only). Called by tests/run-tests.cjs as
   section 14. Revision 8, the Respect and pimping remainder: the Melody horn, the Settings sheet (low volume kits,
   reduced flash) and the kit preview. Driven by real clicks and keys; game state is only READ through
   window.MatatuRush. Storage is prepared by writing localStorage before a page load (GAME-SYSTEM 12.7).
   Screenshots go to out/career7/ (move them to .build-logs/phase-7-screenshots/ before restoring out/).

   Covers: the Melody horn card, the cabin view and the Settings sheet at 320x568, 844x390, 390x844 and 1280x720 (no
   scrolling, nothing clipped, text at least 14 px, no typographic dashes); the purchase by real clicks (one write, the
   cash and the kit together, the confirm line), the locked and not sold reasons, unequip keeping the Respect; previews
   on an owned, a not owned and an impounded van writing nothing and offering no buy path where there is none; the
   settings written one at a time from the Crew tab and from the pause sheet of a real trip, refused in a stale tab,
   the low volume level on both hooter styles, the preview pulse steady under reduced flash; Classic's pause sheet as
   it was. */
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
    if (!inView || !inBox || clipped) bad.push({ el: el.id || el.getAttribute('data-part') || el.className || el.tagName, top: Math.round(r.top), bottom: Math.round(r.bottom), clipped, inBox });
  }
  if (scrollBox) { const b = root.querySelector(scrollBox); if (b) b.scrollTop = 0; }
  return { n: items.length, bad, scrolls: root.scrollHeight > root.clientHeight + 1, sideways: document.documentElement.scrollWidth > innerWidth };
};
/* typographic dashes and curly quotes anywhere in the visible text of the page (built from code points) */
const DASHES = () => new RegExp('[' + String.fromCharCode(0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d) + ']').test(document.body.innerText);
/* the preview canvas: its size on screen, how much of it is painted, and whether its border is animating */
const CANVAS = () => {
  const c = document.getElementById('kpCanvas'); if (!c || !c.getClientRects().length) return { shown: false };
  /* read the pixels from a copy made for reading, so the page's own canvas is left as the game made it */
  const copy = document.createElement('canvas'); copy.width = c.width; copy.height = c.height;
  const cx = copy.getContext('2d', { willReadFrequently: true }); cx.drawImage(c, 0, 0);
  const r = c.getBoundingClientRect(), d = cx.getImageData(0, 0, c.width, c.height).data;
  let on = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) on++;
  const cap = document.getElementById('kpCap');
  return { shown: true, w: Math.round(r.width), h: Math.round(r.height), painted: on / (c.width * c.height), label: c.getAttribute('aria-label'), role: c.getAttribute('role'),
    anim: getComputedStyle(c).animationName, capShown: cap.getClientRects().length > 0, capPx: parseFloat(getComputedStyle(cap).fontSize), cap: cap.textContent,
    inView: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth };
};

async function run(browser, h) {
  const { check, watch, snap, waitFor, fontAudit, fontsReady, sleep, URL, OUT } = h;
  const SH = path.join(OUT, 'career7');
  fs.mkdirSync(SH, { recursive: true });
  const shot = (page, name) => page.screenshot({ path: path.join(SH, name + '.png') });
  const G = 'phase7-ui';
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
  const live = (page) => txt(page, '#live');
  const t = (lic, trips, extra) => Object.assign({ lic, trips, runs: trips, best: 0 }, extra || {});
  const desktop = { viewport: { width: 1280, height: 720 } };
  const mk = (o) => JSON.stringify(Object.assign({ v: 1, rev: 7 }, o));
  const ROUTES = ['h1a', 'h1b', 'x12', 'h2a', 'h2b', 'x23', 'h3a', 'h3b'];
  const KITTED = {
    tuk: { dist: 20000, looks: ['sndS', 'trim1'], fit: { deck: 'sndS', trim: 'trim1' } },
    car: { dist: 20000, looks: ['sndS', 'sndM', 'hoot1', 'trim1'], fit: { deck: 'sndM', hoot: 'hoot1', trim: 'trim1' } },
    mpv: { dist: 20000, looks: ['sndS', 'sndM', 'hoot1', 'trim1', 'trim2'], fit: { deck: 'sndM', hoot: 'hoot1', trim: 'trim2' }, up: { extras: 1 } }
  };
  /* hub 3, every route licensed, all four classes: 430 Respect from vehicles and routes. kits = the other three classes
     carry 22 points of kits (so the meter is 454 with the Two-tone hooter on the van); van = the van's entry */
  const full = (van, o) => {
    o = o || {};
    const bare = { tuk: { dist: 20000 }, car: { dist: 20000 }, mpv: { dist: 20000 } }, src = o.kits === false ? bare : KITTED;
    return mk(Object.assign({ cash: o.cash === undefined ? 900000 : o.cash, sel: { route: 'h3a', vehicle: o.sel || 'mpv' },
      vehicles: { tuk: src.tuk, car: src.car, mpv: src.mpv, van: Object.assign({ dist: 20000 }, van || {}) },
      routes: Object.fromEntries(ROUTES.map((r) => [r, t(1, 9)])), flags: { firstRain: 1, headlights: 1 } }, o.extra || {}));
  };
  const VAN_H1 = { looks: ['hoot1'], fit: { hoot: 'hoot1' } };
  const VAN_H2 = { looks: ['hoot1', 'hoot2'], fit: { hoot: 'hoot2' } };
  /* hub 2 with the tuk tuk and the Taxi only: the van is not owned (and locked) */
  const noVan = mk({ cash: 60000, sel: { route: 'h2a', vehicle: 'car' }, vehicles: { tuk: { dist: 5000 }, car: { dist: 9000 } },
    routes: { h1a: t(1, 9), h1b: t(1, 6), x12: t(1, 2), h2a: t(1, 3) }, flags: { firstRain: 1, headlights: 1 } });
  const SIZES = [[320, 568, true], [844, 390, true], [390, 844, true], [1280, 720, false]];
  const boxOf = (tag) => (tag === '844x390' || tag === '1280x720' ? '#partList' : '.pscroll');
  const PARTS_SEL = '.tab, .pphead .pvn, .pphead button, #kpCanvas, [data-part], #partDetail button, #partDetail .mdl, #partDetail .ask, #partDetail .state';
  const CONFIRM = 'Buy Melody horn for KSh 2,800? It changes the sound of the horn only. Wallet after: KSh 897,200.';

  /* ===== 14a. Layouts at the four sizes: the Melody horn card, the cabin view, the confirm step, the Settings sheet,
     the Crew tab row, the Preview kits button, the pause sheet of a Career trip ===== */
  for (const [w, hh, touch] of SIZES) {
    const tag = w + 'x' + hh, big = tag === '1280x720';
    const ctx = await browser.newContext({ viewport: { width: w, height: hh }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
    const page = await open(ctx, 'p7-layout-' + tag, '?career=parts&preview=van&part=k:hoot2', { [KEY]: full(VAN_H1) });
    const c1 = await page.evaluate(CLIP, ['depot', PARTS_SEL, boxOf(tag)]);
    const f1 = await fontAudit(page), d1 = await page.evaluate(DASHES), k1 = await page.evaluate(CANVAS), s1 = await snap(page);
    const det1 = await txt(page, '#partDetail');
    check(G, tag + ' the Melody horn card on the van (Hooter style 2: Melody horn, KSh 2,800, +2 respect): the effect line ends "Tap the card to hear it.", the cabin view sits in the parts header and is painted; no scrolling, nothing clipped, text at least 14 px, no typographic dashes',
      c1.bad.length === 0 && !c1.scrolls && !c1.sideways && f1.bad.length === 0 && !d1 && k1.shown && k1.inView && k1.w >= 60 && k1.h >= 28 && k1.painted > 0.25 && k1.role === 'img' &&
      /Changes the sound of the horn and nothing else\. Obeys the low volume setting\. Tap the card to hear it\./.test(det1 || '') && /\+2 respect, \+0\.1% trip bonus \(nominal\)/.test(det1 || '') &&
      !!(await page.$('#btnPartBuy')) && s1.kitPreview.view === 'sound' && s1.kitPreview.caption === 'Sound preview: Melody horn' && (!k1.capShown || k1.capPx >= 14) && k1.capShown === big,
      { c1, font: f1.bad, k1, det1 });
    await shot(page, 'p7-' + tag + '-melody-horn-card');
    await page.click('#btnPartBuy'); await sleep(200);
    const c2 = await page.evaluate(CLIP, ['depot', '.tab, .pphead .pvn, .pphead button, #kpCanvas, #partDetail button, #partDetail .mdl, #partDetail .ask', boxOf(tag)]);
    const f2 = await fontAudit(page), ask = await txt(page, '#partAsk');
    check(G, tag + ' the Melody horn confirm step: "' + CONFIRM + '" with Buy and Cancel; no scrolling, nothing clipped, text at least 14 px',
      ask === CONFIRM && c2.bad.length === 0 && !c2.scrolls && !c2.sideways && f2.bad.length === 0 && !!(await page.$('#btnPartYes')) && !!(await page.$('#btnPartNo')), { ask, c2, font: f2.bad });
    await shot(page, 'p7-' + tag + '-melody-horn-confirm');
    await page.click('#btnPartNo'); await sleep(150);
    /* a cabin kit: Custom upholstery, not owned on this van, previewed before any purchase */
    await page.evaluate(() => document.querySelector('[data-part="k:trim2"]').scrollIntoView({ block: 'nearest' }));
    await page.click('[data-part="k:trim2"]'); await sleep(250);
    const c3 = await page.evaluate(CLIP, ['depot', PARTS_SEL, boxOf(tag)]);
    await page.evaluate(() => document.querySelector('[data-part="k:trim2"]').scrollIntoView({ block: 'nearest' }));
    const k3 = await page.evaluate(CANVAS), s3 = await snap(page), f3 = await fontAudit(page);
    check(G, tag + ' tapping Interior trim 2 shows it in the cabin view before any purchase (locked: Needs Seat covers first): the view draws Custom upholstery outlined, its label says what is previewed and that nothing is on the glass or the lamps; no scrolling, nothing clipped, text at least 14 px',
      c3.bad.length === 0 && !c3.scrolls && !c3.sideways && f3.bad.length === 0 && k3.shown && k3.inView && k3.painted > 0.25 && s3.kitPreview.view === 'cabin' && s3.kitPreview.kit === 'trim2' &&
      s3.kitPreview.drawn.trim === 'trim2' && s3.kitPreview.drawn.highlight === 'trim2' && s3.kitPreview.drawn.vehicle === 'van' && s3.kitPreview.caption === 'Cabin view: Custom upholstery' &&
      k3.label === 'Cabin view of the 14-seater van, previewing Custom upholstery. Nothing on the glass or the lamps.' && /Needs Seat covers first/.test((await txt(page, '#partReason')) || '') &&
      s3.progress.save.vehicles.van.looks.join() === 'hoot1', { c3, k3, prev: s3.kitPreview, font: f3.bad });
    await shot(page, 'p7-' + tag + '-cabin-view-upholstery');
    /* every cabin kit and the extras card are drawn at this size (the smallest canvas is 68 x 31 px) */
    const drawnAt = [];
    for (const k of ['k:sndS', 'k:sndM', 'k:trim1', 'p:extras']) {
      await page.evaluate((key) => document.querySelector('[data-part="' + key + '"]').scrollIntoView({ block: 'nearest' }), k);
      await page.click('[data-part="' + k + '"]'); await sleep(120);
      const s = await snap(page), kc = await page.evaluate(CANVAS);
      drawnAt.push({ k, hi: s.kitPreview.drawn ? s.kitPreview.drawn.highlight : null, painted: kc.painted, det: !!(await txt(page, '#partDetail .mdh')) });
    }
    check(G, tag + ' Door speakers, Boot box and amp, Seat covers and Charging ports are each drawn and outlined in the cabin view at this size, and the card detail shows with them',
      drawnAt.map((x) => x.hi).join() === 'sndS,sndM,trim1,ext1' && drawnAt.every((x) => x.painted > 0.25 && x.det), drawnAt);

    /* the Settings sheet and its way in from the Crew tab */
    await load(page, '?career=crew');
    await page.evaluate(() => document.getElementById('btnOpenSettings').scrollIntoView({ block: 'nearest' }));
    const c4 = await page.evaluate(CLIP, ['depot', '.tab, #btnOpenSettings, #btnOpenSettings span, #crewDetail button, #crewDetail .mdl', '#crewList']);
    await page.evaluate(() => document.getElementById('btnOpenSettings').scrollIntoView({ block: 'nearest' }));
    const row = await txt(page, '#btnOpenSettings'), f4 = await fontAudit(page);
    await shot(page, 'p7-' + tag + '-crew-settings-row');
    await page.click('#btnOpenSettings'); await sleep(200);
    const c5 = await page.evaluate(CLIP, ['settings', '.h2, .tag, .setlist button, .sethelp, #btnSetClose']);
    const f5 = await fontAudit(page), d5 = await page.evaluate(DASHES), s5 = await snap(page);
    const words = await page.$$eval('#setList li', (x) => x.map((e) => e.querySelector('button').textContent.trim() + ' | ' + e.querySelector('.sethelp').textContent.trim() + ' | ' + e.querySelector('button').getAttribute('aria-pressed')));
    check(G, tag + ' the Crew tab has a Settings box with the row "Kit sound and flash" and the current values; it opens the Settings sheet: two toggles with their help lines, both off, and Done; no scrolling, nothing clipped, text at least 14 px, no typographic dashes',
      c4.bad.length === 0 && !c4.scrolls && f4.bad.length === 0 && /^Kit sound and flashLow volume off, reduced flash offOpen$/.test(row || '') &&
      c5.bad.length === 0 && c5.n === 7 && !c5.scrolls && !c5.sideways && f5.bad.length === 0 && !d5 && s5.settingsOpen === 'depot' &&
      words.join(' / ') === 'Low volume kits: Off | Hooter styles and sound kits play at half volume. The plain horn and the music are not changed. | false / Reduced flash: Off | Kit lights and preview highlights stay steady. Nothing blinks. | false' &&
      (await txt(page, '#settings .tag')) === 'Loud and flashing are never needed to progress.', { c4, c5, row, words, font: f4.bad.concat(f5.bad) });
    await shot(page, 'p7-' + tag + '-settings-sheet');
    await page.click('#btnSetClose'); await sleep(150);

    /* the Base vehicle view of an impounded van and of a van that is not owned: the Preview kits button fits */
    const pH = await open(ctx, 'p7-layout-held-' + tag, '?career=base&preview=van', { [KEY]: full(Object.assign({ impound: 2 }, VAN_H1)) });
    const c6 = await pH.evaluate(CLIP, ['depot', '.tab, #pvAction button, #pvAction p, .tile']);
    const b6 = await txt(pH, '#btnParts'), f6 = await fontAudit(pH);
    await shot(pH, 'p7-' + tag + '-base-impounded-preview-kits');
    await pH.close();
    const pL = await open(ctx, 'p7-layout-locked-' + tag, '?career=base&preview=van', { [KEY]: noVan });
    const c7 = await pL.evaluate(CLIP, ['depot', '.tab, #pvAction button, #pvAction p, .tile']);
    const b7 = await txt(pL, '#btnParts'), f7 = await fontAudit(pL);
    await shot(pL, 'p7-' + tag + '-base-locked-preview-kits');
    await pL.click('#btnParts'); await sleep(250);
    const c8 = await pL.evaluate(CLIP, ['depot', '.tab, .pphead .pvn, .pphead button, #kpCanvas, #ppHold, #partDetail button, #partDetail .mdl, #partDetail .state', boxOf(tag)]);
    const hold = await txt(pL, '#ppHold'), f8 = await fontAudit(pL);
    await shot(pL, 'p7-' + tag + '-parts-not-owned');
    await pL.close();
    check(G, tag + ' Base: an impounded van and a van that is not owned both offer "Preview kits" beside their release or locked line, and the parts view of the van that is not owned says "Not owned: preview only. Buy the 14-seater van first."; no scrolling, nothing clipped, text at least 14 px',
      b6 === 'Preview kits' && b7 === 'Preview kits' && c6.bad.length === 0 && !c6.scrolls && c7.bad.length === 0 && !c7.scrolls && c8.bad.length === 0 && !c8.scrolls &&
      f6.bad.length === 0 && f7.bad.length === 0 && f8.bad.length === 0 && hold === 'Not owned: preview only. Buy the 14-seater van first.', { c6, c7, c8, hold, font: f6.bad.concat(f7.bad, f8.bad) });

    /* the pause sheet of a real Career trip: Settings is offered, and the sheet fits over it */
    const pT = await open(ctx, 'p7-layout-pause-' + tag, '?career=1&autostart=1&seed=4', { [KEY]: full(VAN_H2, { sel: 'van' }) });
    await waitFor(pT, (x) => x.mode === 'running' && x.tick > 20, 6000, 'p7 pause layout ' + tag);
    await pT.keyboard.press('p'); await sleep(250);
    const c9 = await pT.evaluate(CLIP, ['pause', '.h2, .tag, button']);
    const f9 = await fontAudit(pT), ps = await txt(pT, '#btnPauseSettings');
    await shot(pT, 'p7-' + tag + '-pause-with-settings');
    await pT.click('#btnPauseSettings'); await sleep(200);
    const c10 = await pT.evaluate(CLIP, ['settings', '.h2, .tag, .setlist button, .sethelp, #btnSetClose']);
    const s10 = await snap(pT), f10 = await fontAudit(pT);
    check(G, tag + ' the pause sheet of a real Career trip offers Settings (Resume, Sound, Settings, Quit to Depot) and the sheet opens over it while the trip stays paused; no scrolling, nothing clipped, text at least 14 px',
      ps === 'Settings' && c9.bad.length === 0 && c9.n === 6 && !c9.scrolls && f9.bad.length === 0 && c10.bad.length === 0 && !c10.scrolls && f10.bad.length === 0 && s10.settingsOpen === 'pause' && s10.mode === 'paused',
      { c9, c10, mode: s10.mode, font: f9.bad.concat(f10.bad) });
    await pT.close();
    await ctx.close();
  }

  /* ===== 14b. AC-1 to AC-3 by real clicks: reasons, the purchase, unequip ===== */
  {
    const ctx = await browser.newContext(desktop);
    /* 432 on the meter: locked by Respect */
    const pLow = await open(ctx, 'p7-low', '?career=parts&preview=van&part=k:hoot2', { [KEY]: full(VAN_H1, { kits: false }) });
    const why = await txt(pLow, '#partReason'), sLow = await snap(pLow), badge = await txt(pLow, '[data-part="k:hoot2"] .mb');
    await shot(pLow, 'p7-1280x720-melody-horn-needs-respect');
    /* revision 8.4 R3 edit (spec 7.3): kit lock line now reads "Locked: Needs Msee wa Route (Respect 450). You have 432, 18 to go." (the "Price KSh" tail is dropped for Respect-locked kits). */
    check(G, 'AC-1 (revision 8.4 R3 wording, spec 7.3): at 432 Respect the card reads "Locked: Needs Msee wa Route (Respect 450). You have 432, 18 to go." with a padlock badge and no buy button', why === 'Locked: Needs Msee wa Route (Respect 450). You have 432, 18 to go.' && badge === 'Locked' && !(await pLow.$('#btnPartBuy')) && sLow.progress.respect.total === 432, { why, badge });
    /* the other three classes: not sold */
    const ns = [];
    for (const v of ['tuk', 'car', 'mpv']) { await load(pLow, '?career=parts&preview=' + v + '&part=k:hoot2'); ns.push((await txt(pLow, '#partReason')) + '|' + (await txt(pLow, '[data-part="k:hoot2"] .mb')) + '|' + !!(await pLow.$('#btnPartBuy'))); }
    check(G, 'AC-1: on the tuk tuk, the Taxi and the MPV the card is "Not sold": "14-seater van and bigger only", with no buy button',
      ns.join(' / ') === 'Not sold for the Tuk tuk: 14-seater van and bigger only|Not sold|false / Not sold for the Taxi: 14-seater van and bigger only|Not sold|false / Not sold for the 7-seater MPV: 14-seater van and bigger only|Not sold|false', ns);
    await pLow.close();
    /* 454 on the meter: buy it */
    const page = await open(ctx, 'p7-buy', '?career=parts&preview=van&part=k:hoot2', { [KEY]: full(VAN_H1) });
    const s0 = await snap(page), sp0 = await spy(page);
    await page.click('#btnPartBuy'); await sleep(150);
    const ask = await txt(page, '#partAsk'), spAsk = await spy(page);
    await page.click('#btnPartYes'); await sleep(300);
    const sp1 = await spy(page), s1 = await snap(page), sv = JSON.parse(sp1.raw), said = await live(page);
    const sub = await txt(page, '[data-part="k:hoot2"] .ms'), det = await txt(page, '#partDetail'), stats = await txt(page, '#ppStats');
    check(G, 'AC-1: the purchase by real clicks: Buy, the confirm line, Buy again; nothing is written until the confirm, then one write with the cash and the kit together (KSh 900,000 to 897,200, hoot2 owned and fitted); the card reads "Owned, equipped" and the announcement names the purchase',
      !sp0.sets[KEY] && ask === CONFIRM && !spAsk.sets[KEY] && sp1.sets[KEY] === 1 && sv.cash === 897200 && sv.vehicles.van.looks.join() === 'hoot1,hoot2' && sv.vehicles.van.fit.hoot === 'hoot2' && sv.rev === 8 &&
      sub === 'Owned, equipped' && /Equipped/.test(det || '') && said === 'Bought Hooter style 2: Melody horn for the 14-seater van. Wallet KSh 897,200.' && s0.progress.respect.total === 454, { ask, sets: sp1.sets, sub, said });
    check(G, 'AC-2: after the purchase the meter reads 456 (454 + 2), the van carries 4 kit Respect and the stat panel shows the Respect fare at +0.2% nominal, 0.2% applied, under the +6% cap',
      s1.progress.respect.total === 456 && s1.progress.respect.pimpBy.van === 4 && /Kit respect4/.test(stats || '') && /Trip bonus\+0\.2% \/ 6%/.test(stats || '') && /Respect fare\+0\.2% nominal, 0\.2% applied/.test(stats || ''), { stats, total: s1.progress.respect.total });
    await shot(page, 'p7-1280x720-melody-horn-owned');
    await page.click('#btnUnequip'); await sleep(250);
    const sp2 = await spy(page), s2 = await snap(page), said2 = await live(page);
    await page.click('#btnEquip'); await sleep(250);
    const sp3 = await spy(page), s3 = await snap(page);
    check(G, 'AC-3: Unequip is one free write, the Melody horn stays owned and keeps its Respect (456 before and after, "It keeps its respect"); Equip fits it again',
      sp2.sets[KEY] === 2 && s2.progress.save.vehicles.van.fit.hoot === '' && s2.progress.save.vehicles.van.looks.join() === 'hoot1,hoot2' && s2.progress.respect.total === 456 && s2.progress.save.cash === 897200 &&
      said2 === 'Melody horn unequipped. It keeps its respect.' && sp3.sets[KEY] === 3 && s3.progress.save.vehicles.van.fit.hoot === 'hoot2', { sets: sp3.sets, said2 });
    await ctx.close();
  }

  /* ===== 14c. AC-6: previews write nothing and buy nothing, on an owned, a not owned and an impounded van ===== */
  {
    const ctx = await browser.newContext(desktop);
    const cases = [['owned', full(VAN_H1), 'Parts and kits'], ['not owned', noVan, 'Preview kits'], ['impounded', full(Object.assign({ impound: 2 }, VAN_H1)), 'Preview kits']];
    for (const [name, save, btn] of cases) {
      const page = await open(ctx, 'p7-preview-' + name, '?career=base', { [KEY]: save });
      await page.click('[data-vehicle="van"]'); await sleep(150);
      const label = await txt(page, '#btnParts');
      await page.click('#btnParts'); await sleep(250);
      const keys = await page.$$eval('[data-part]', (x) => x.map((e) => e.getAttribute('data-part')).filter((k) => k.charAt(0) === 'k' || k === 'p:extras'));
      const seen = [];
      let buyPaths = 0;
      for (const k of keys) {
        await page.evaluate((key) => document.querySelector('[data-part="' + key + '"]').scrollIntoView({ block: 'nearest' }), k);
        await page.click('[data-part="' + k + '"]'); await sleep(120);
        const s = await snap(page);
        if (await page.$('#btnPartBuy')) buyPaths++;
        if (await page.$('#btnEquip')) buyPaths++;
        if (await page.$('#btnUnequip')) buyPaths++;
        seen.push({ k, view: s.kitPreview.view, kit: s.kitPreview.kit, hi: s.kitPreview.drawn ? s.kitPreview.drawn.highlight : null, style: s.audio.style ? s.audio.style.id : null, taps: s.kitPreview.taps, said: await live(page) });
      }
      const sp = await spy(page), s = await snap(page), k = await page.evaluate(CANVAS);
      const cabinOk = seen.filter((x) => ['k:sndS', 'k:sndM', 'k:trim1', 'k:trim2', 'p:extras'].indexOf(x.k) >= 0).every((x) => x.view === 'cabin' && x.hi === x.kit && /^Preview: .+ in the cabin view of the 14-seater van\. Nothing is bought\.$/.test(x.said));
      const soundOk = seen.filter((x) => x.k === 'k:hoot1' || x.k === 'k:hoot2').every((x) => x.view === 'sound' && x.style === x.kit && /^Preview: (Two-tone hooter|Melody horn)\. The horn plays once\. Nothing is bought\.$/.test(x.said));
      const laterOk = seen.filter((x) => ['k:sndL', 'k:sndXL', 'k:trim3'].indexOf(x.k) >= 0).every((x) => x.view === '' && x.hi === '');
      const fired = s.audio.fired.kitPreview || 0;
      check(G, 'AC-6: on a van that is ' + name + ', the vehicle view offers "' + btn + '" and tapping every kit card (10 cards, locked and not sold ones included) previews it: cabin kits are drawn outlined, the two hooter styles play once (' + (s.audio.state === 'running' ? 'really scheduled' : 'audio not running here') + '), kits still marked later show the plain cabin; nothing is written, nothing is bought' + (name === 'owned' ? '' : ', and there is no buy, equip or unequip path'),
        label === btn && keys.length === 10 && cabinOk && soundOk && laterOk && !sp.sets[KEY] && sp.raw === save && s.progress.status.writes === 0 && k.painted > 0.25 &&
        s.audio.style.n === 2 && (s.audio.state !== 'running' || fired === 2) && (name === 'owned' ? buyPaths > 0 : buyPaths === 0) && s.kitPreview.taps === 7,
        { label, n: keys.length, cabinOk, soundOk, laterOk, sets: sp.sets, buyPaths, fired, audio: s.audio.state, rawSame: sp.raw === save, writes: s.progress.status.writes, painted: k.painted, styleN: s.audio.style.n, taps: s.kitPreview.taps, seen: seen.map((x) => x.k + ':' + x.view + ':' + x.hi) });
      if (name !== 'owned') await shot(page, 'p7-1280x720-preview-' + name.replace(' ', '-'));
      await page.close();
    }
    await ctx.close();
  }

  /* ===== 14d. AC-5: the settings, from the Crew tab and from the pause sheet; low volume; reduced flash; a stale tab ===== */
  {
    const ctx = await browser.newContext(desktop);
    const page = await open(ctx, 'p7-settings', '?career=parts&preview=van&part=k:trim1', { [KEY]: full(VAN_H2) });
    /* before any setting: a tap pulses the preview, and a hooter style plays at full level */
    await page.click('[data-part="k:sndS"]'); await sleep(60);
    const pulse0 = await page.evaluate(CANVAS);
    await page.click('[data-part="k:hoot2"]'); await sleep(120);
    const a0 = (await snap(page)).audio;
    await page.click('#tabCrew'); await sleep(150);
    await page.click('#btnOpenSettings'); await sleep(200);
    const sp0 = await spy(page);
    await page.click('[data-set="lowVolumeStyle"]'); await sleep(200);
    const sp1 = await spy(page), s1 = await snap(page), said1 = await live(page), b1 = await txt(page, '[data-set="lowVolumeStyle"]');
    const pressed1 = await page.getAttribute('[data-set="lowVolumeStyle"]', 'aria-pressed');
    await page.click('[data-set="reducedFlash"]'); await sleep(200);
    const sp2 = await spy(page), s2 = await snap(page), said2 = await live(page), b2 = await txt(page, '[data-set="reducedFlash"]');
    const v1 = JSON.parse(sp1.raw), v2 = JSON.parse(sp2.raw);
    check(G, 'AC-5: in the Settings sheet from the Crew tab, each toggle is one write of that one setting: Low volume kits (rev 7 to 8, settings.lowVolumeStyle 1, reducedFlash still 0), then Reduced flash (rev 9, settings.reducedFlash 1); the buttons read On and are pressed, the cash and kits are untouched, and each change is announced',
      !sp0.sets[KEY] && sp1.sets[KEY] === 1 && v1.rev === 8 && v1.settings.lowVolumeStyle === 1 && v1.settings.reducedFlash === 0 && sp2.sets[KEY] === 2 && v2.rev === 9 && v2.settings.reducedFlash === 1 && v2.settings.lowVolumeStyle === 1 &&
      v2.cash === 900000 && v2.vehicles.van.looks.join() === 'hoot1,hoot2' && b1 === 'Low volume kits: On' && pressed1 === 'true' && b2 === 'Reduced flash: On' &&
      said1 === 'Low volume kits on. Hooter styles and sound kits play at half volume. The plain horn and the music are not changed.' && said2 === 'Reduced flash on. Kit lights and preview highlights stay steady. Nothing blinks.' &&
      s1.audio.lowVolumeStyle === true && s1.reducedFlash === false && s2.reducedFlash === true, { sets: sp2.sets, said1, said2, b1, b2 });
    await shot(page, 'p7-1280x720-settings-both-on');
    await page.keyboard.press('Escape'); await sleep(150);
    const s3 = await snap(page), sum = await txt(page, '#setSummary');
    check(G, 'Escape closes the Settings sheet and returns to the Crew tab, whose row now reads "Low volume on, reduced flash on"', s3.settingsOpen === '' && s3.screen === 'depot' && sum === 'Low volume on, reduced flash on' && (await page.evaluate(() => document.getElementById('settings').hidden)), { sum });
    /* low volume on every hooter style, and no blink under reduced flash */
    await load(page, '?career=parts&preview=van&part=k:trim1');
    const lv = [];
    for (const k of ['hoot1', 'hoot2']) {
      await page.evaluate((key) => document.querySelector('[data-part="k:' + key + '"]').scrollIntoView({ block: 'nearest' }), k);
      await page.click('[data-part="k:' + k + '"]'); await sleep(120);
      const s = await snap(page); lv.push({ id: s.audio.style.id, level: s.audio.style.level, said: await live(page) });
    }
    await page.evaluate(() => document.querySelector('[data-part="k:sndS"]').scrollIntoView({ block: 'nearest' }));
    await page.click('[data-part="k:sndS"]'); await sleep(60);
    const pulse1 = await page.evaluate(CANVAS), spL = await spy(page);
    check(G, 'AC-5: with low volume on, both hooter styles play at the reduced level in the Base preview (0.5; it was 1 before the setting), the announcement says "at low volume", and the setting was loaded from the save with no write',
      a0.style.id === 'hoot2' && a0.style.level === 1 && lv.length === 2 && lv[0].id === 'hoot1' && lv[1].id === 'hoot2' && lv.every((x) => x.level === 0.5 && /The horn plays once, at low volume\. Nothing is bought\.$/.test(x.said)) && !spL.sets[KEY],
      { before: a0.style, lv });
    check(G, 'AC-5: with reduced flash on, no new element blinks: the preview pulse that a tap starts (animation "kpulse" before the setting) is off, and the frame stays steady',
      pulse0.anim === 'kpulse' && pulse1.anim === 'none' && (await page.evaluate(() => document.body.classList.contains('rflash'))) &&
      (await page.evaluate(() => Array.from(document.querySelectorAll('#depot *, #settings *')).filter((e) => getComputedStyle(e).animationName !== 'none').length)) === 0, { before: pulse0.anim, after: pulse1.anim });
    /* a stale tab: another tab writes, the sheet has no working toggle and nothing is written */
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('matatuRush.save')); s.rev++; s.cash += 1; Storage.prototype.setItem.call(localStorage, 'matatuRush.save', JSON.stringify(s)); });
    const spO = await spy(page);
    await page.click('#tabCrew'); await sleep(150);
    await page.click('#btnOpenSettings'); await sleep(200);
    const dis = await page.$$eval('#setList button', (x) => x.map((e) => e.disabled)), note = await txt(page, '#setNote');
    await page.evaluate(() => document.querySelector('[data-set="lowVolumeStyle"]').click()); await sleep(150);
    const spS = await spy(page), sS = await snap(page);
    check(G, 'AC-5: in a tab that fell behind, the Settings sheet says "Career was changed in another tab. Reload to change settings.", both toggles are disabled, and nothing is written',
      dis.join() === 'true,true' && note === 'Career was changed in another tab. Reload to change settings.' && spS.sets[KEY] === spO.sets[KEY] && sS.settings.lowVolumeStyle === 1 && sS.progress.status.readOnly === 'stale', { dis, note });
    await shot(page, 'p7-1280x720-settings-stale');
    await page.close();

    /* from the pause sheet of a real trip in the van with the Melody horn fitted */
    const pT = await open(ctx, 'p7-pause', '?career=1&autostart=1&seed=4', { [KEY]: full(VAN_H2, { sel: 'van' }) });
    const r0 = await waitFor(pT, (x) => x.mode === 'running' && x.tick > 30, 6000, 'p7 pause trip');
    const cfg = JSON.stringify(r0.loadout.config);
    await pT.keyboard.press('p'); await sleep(200);
    await pT.click('#btnPauseSettings'); await sleep(200);
    const tp0 = await spy(pT);
    await pT.click('[data-set="lowVolumeStyle"]'); await sleep(200);
    const tp1 = await spy(pT), t1 = await snap(pT);
    await pT.keyboard.press('p'); await sleep(150);          /* P does not resume under the sheet */
    const t2 = await snap(pT);
    await pT.click('#btnSetClose'); await sleep(150);
    const t3 = await snap(pT), focus = await pT.evaluate(() => document.activeElement && document.activeElement.id);
    await pT.keyboard.press('p'); await sleep(300);
    const t4 = await waitFor(pT, (x) => x.mode === 'running' && x.tick > t3.tick + 10, 6000, 'p7 resume');
    check(G, 'AC-5: from the pause sheet of a real trip (the van with the Melody horn fitted), Low volume kits is one write of that setting, applied to the horn at once; the trip stays paused under the sheet (P does not resume), Done returns to the pause sheet, and the trip resumes with the same run config',
      r0.audio.hooter === 'hoot2' && r0.audio.lowVolumeStyle === false && !tp0.sets[KEY] && tp1.sets[KEY] === 1 && JSON.parse(tp1.raw).settings.lowVolumeStyle === 1 && JSON.parse(tp1.raw).cash === 900000 &&
      t1.audio.lowVolumeStyle === true && t1.mode === 'paused' && t2.mode === 'paused' && t2.settingsOpen === 'pause' && t3.settingsOpen === '' && t3.screen === 'pause' && focus === 'btnPauseSettings' &&
      t4.mode === 'running' && JSON.stringify(t4.loadout.config) === cfg && !/hoot|lowVolume|reducedFlash/.test(cfg), { sets: tp1.sets, modes: [t1.mode, t2.mode, t3.screen, t4.mode], focus });
    await pT.close();
    /* Classic Rush, a Career autopilot trip and a preview trip: no Settings on the pause sheet */
    const hid = [];
    for (const q of ['?autostart=1&seed=7', '?career=1&autostart=1&autopilot=1&seed=4', '?career=1&trip=h3a&vehicle=van&seed=4']) {
      const pc = await open(ctx, 'p7-pause-none', q, { [KEY]: full(VAN_H2, { sel: 'van' }) });
      await waitFor(pc, (x) => x.mode === 'running' && x.tick > 20, 6000, 'p7 pause none');
      await pc.keyboard.press('p'); await sleep(200);
      const sn = await snap(pc);
      hid.push({ q, paused: sn.mode === 'paused', hidden: await pc.evaluate(() => { const b = document.getElementById('btnPauseSettings'); return b.hidden && b.getClientRects().length === 0; }), buttons: await pc.$$eval('#pause button', (x) => x.filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()).join(', ')), sets: (await spy(pc)).sets[KEY] || 0, hooter: sn.audio.hooter });
      await pc.close();
    }
    check(G, 'Classic Rush keeps its pause sheet as it was (Resume, Sound, Quit to menu: no Settings) and its plain horn; a Career autopilot trip and a preview trip, which write nothing, do not offer Settings either',
      hid.every((x) => x.paused && x.hidden && x.sets === 0) && /^ENDELEA\s*Resume, Sound: On, Quit to menu$/.test(hid[0].buttons) && hid[0].hooter === '' && !/Settings/.test(hid[1].buttons + hid[2].buttons), hid);
    await ctx.close();
  }
}

module.exports = { run };
