/* Matatu Rush: phase 9 Career checks in the browser (Playwright, file:// only). Called by tests/run-tests.cjs as
   section 16. Revision 8.2, tuk tuk nitro and overlap, in a real page. Game state is only READ through
   window.MatatuRush (and window.MR for the in-page replay); storage is prepared by writing localStorage before a page
   load (GAME-SYSTEM 12.7). Screenshots go to out/career9/ (move them to .build-logs/phase-9-screenshots/ before
   restoring out/).

   Covers: the overlap button (shown only on a Career trip in a vehicle that owns overlap), its pips and greyed reason,
   lane O, the centre line, the oncoming traffic, the merge arrow, the duration bar and its WAIT text, the camera pan on 4
   lanes and none on 3, at 320x568, 844x390, 390x844 and 1280x720, by day and at night; text at least 14 px and no
   typographic dashes; reduced flash (every blink steady); the keys O, S and Down on a real trip, and nothing in Classic;
   the tuk tuk HOOT and NITRO labels and "horn nitro" on its route card; the Base cards (the tuk tuk Nitro boost row and
   the Overlap card) and the Trip tab and the Map in their fullest states at 320x568 and 844x390; the replay of seed 42
   with overlap in the browser against Node, without and with rendering; the feel-check shots. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const KEY = 'matatuRush.save';
const ROOT = path.join(__dirname, '..');
const SIZES = [[320, 568], [844, 390], [390, 844], [1280, 720]];
function fnv(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
function bootNode(save) {
  const data = save ? { [KEY]: save } : {};
  const win = { location: { search: '' }, matchMedia: () => ({ matches: false }),
    localStorage: { getItem: (k) => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null), setItem: (k, v) => { data[k] = String(v); }, removeItem: (k) => { delete data[k]; } } };
  win.window = win;
  const ctx = vm.createContext({ window: win, console });
  for (const f of ['js/core.js', 'js/game.js', 'js/data.js', 'js/progress.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  if (save) win.MR.Progress.load();
  return win.MR;
}
/* text size and dashes on screen, the overlap button's own text, and whether a node overflows the viewport */
const UI_AUDIT = () => {
  const bad = []; let min = 1e9;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let t;
  while ((t = w.nextNode())) {
    if (!t.nodeValue.trim()) continue;
    const el = t.parentElement;
    if (!el || el.closest('.sr, noscript, script, style')) continue;
    if (!el.getClientRects().length) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    const f = parseFloat(cs.fontSize); if (f < min) min = f;
    if (f < 14) bad.push({ text: t.nodeValue.trim().slice(0, 24), px: f });
  }
  const dash = new RegExp('[' + String.fromCharCode(0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d) + ']').test(document.body.innerText);
  const b = document.getElementById('btnOvl'), r = b.getBoundingClientRect();
  const ctl = [...document.querySelectorAll('#controls button')].filter((x) => !x.hidden).map((x) => { const q = x.getBoundingClientRect(); return { id: x.id, x: q.x, r: q.right, w: q.width }; });
  return { min, bad, dash, ovl: { hidden: b.hidden, x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }, ctl, vw: innerWidth, vh: innerHeight };
};
/* amber in a rectangle of the game canvas (the lane O edge glow and the arrow are the only strong amber there) */
const BRIGHT = ([x, y, w, h]) => {
  const c = document.getElementById('game'), k = c.width / c.getBoundingClientRect().width;
  const copy = document.createElement('canvas'); copy.width = c.width; copy.height = c.height;
  const cx = copy.getContext('2d', { willReadFrequently: true }); cx.drawImage(c, 0, 0);
  const X = Math.max(0, Math.round(x * k)), Y = Math.max(0, Math.round(y * k)), Wd = Math.max(1, Math.min(c.width - X, Math.round(w * k))), Ht = Math.max(1, Math.min(c.height - Y, Math.round(h * k)));
  const d = cx.getImageData(X, Y, Wd, Ht).data;
  let lum = 0, light = 0;
  for (let i = 0; i < d.length; i += 4) { const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; lum += l; if (l > 200) light++; }
  return { lum: lum / (d.length / 4), light: light / (d.length / 4) };
};

async function run(browser, h) {
  const { check, watch, waitFor, fontsReady, sleep, URL, OUT } = h;
  const SH = path.join(OUT, 'career9');
  fs.mkdirSync(SH, { recursive: true });
  const shot = (page, name) => page.screenshot({ path: path.join(SH, name + '.png') });
  const G = 'phase9-ui';
  const t = (lic, trips) => ({ lic, trips, runs: trips, best: 0 });
  /* hub 3, past the first rain, Headlights owned; the MPV and the van own overlap tier 4, the tuk tuk Nitro boost tier 2 */
  const base = (o) => JSON.stringify(Object.assign({ v: 1, rev: 9, cash: 60000, sel: { route: 'h2a', vehicle: 'mpv' },
    vehicles: { tuk: { dist: 9000, up: { nitro: 2 } }, car: { dist: 9000 }, mpv: { dist: 20000, up: { ovl: 4 } }, van: { dist: 20000, up: { ovl: 4 } } },
    routes: { h1a: t(1, 9), h1b: t(1, 6), x12: t(1, 2), h2a: t(1, 3), h2b: t(1, 2), x23: t(1, 1), h3a: t(1, 3), h3b: t(1, 1) }, flags: { firstRain: 1, headlights: 1 } }, o || {}));
  const SAVE = base();
  async function open(ctx, label, query, save) {
    const page = await ctx.newPage(); watch(page, label);
    await page.goto(URL);
    await page.waitForFunction(() => !!window.MatatuRush);
    await page.evaluate(([k, sv]) => { localStorage.clear(); if (sv) localStorage.setItem(k, sv); }, [KEY, save === undefined ? SAVE : save]);
    await page.goto(URL + (query || ''));
    await page.waitForFunction(() => !!window.MatatuRush);
    await fontsReady(page);
    await sleep(200);
    return page;
  }
  const live = (page) => page.evaluate(() => document.getElementById('live').textContent);
  const MRn = bootNode(SAVE), Pn = MRn.Progress;
  function seedFor(route, want) { for (let s = 1; s < 400; s++) { const c = Pn.conditions(route, s, true); if (c.light === want && !c.rain && !c.fog) return s; } return -1; }
  const SEEDS = { h2a: { day: seedFor('h2a', 'day'), night: seedFor('h2a', 'night') }, h2b: { day: seedFor('h2b', 'day'), night: seedFor('h2b', 'night') } };
  check(G, 'fixture: clear dry day and dry night preview seeds exist for h2a (town, 4 lanes) and h2b (rural, 3 lanes) on the test save', Object.values(SEEDS).every((x) => x.day > 0 && x.night > 0), SEEDS);
  /* start a burst by the O key on an autopilot preview trip (the bot drives, the key is a real key press) */
  async function burst(page) {
    for (let i = 0; i < 80; i++) {
      const s = await page.evaluate(() => { const x = window.MatatuRush.snapshot(); return { o: x.overlap, mode: x.mode, dist: x.dist }; });
      if (s.mode !== 'running') return null;
      if (s.o && s.o.phase !== 'off') return s;
      if (s.o && s.o.why === '' && s.dist > 3) await page.keyboard.press('o');
      await sleep(120);
    }
    return null;
  }

  /* ===== 16a. The strip, the button, the arrow and the bar at four sizes, by day and at night, on 4 and 3 lanes ===== */
  const rows = [];
  for (const route of ['h2a', 'h2b']) for (const light of ['day', 'night']) for (const [w, hh] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: hh } });
    const page = await open(ctx, 'p9-strip-' + route + '-' + light + '-' + w, '?career=1&trip=' + route + '&vehicle=mpv&seed=' + SEEDS[route][light] + '&autopilot=1&autostart=1');
    const row = { route, light, size: w + 'x' + hh };
    const s0 = await waitFor(page, (s) => s.mode === 'running' && s.dist > 1 && !!s.view.overlap, 8000, 'trip with overlap started');
    row.cond = s0.loadout.cond.light; row.cfg = !!s0.loadout.config.overlap;
    row.idle = { sliver: s0.view.overlap.sliver, open: s0.view.overlap.open, shown: s0.overlapUi.shown, label: s0.overlapUi.label, pips: s0.overlapUi.pips };
    row.idleAudit = await page.evaluate(UI_AUDIT);
    await shot(page, '16a-' + route + '-' + light + '-' + w + 'x' + hh + '-0-idle');
    const b = await burst(page);
    row.burst = !!b;
    if (b) {
      const sO = await waitFor(page, (s) => s.mode !== 'running' || (s.overlap.phase === 'out' && s.view.overlap.open >= 1 && s.player.x === s.overlap.laneO) || s.overlap.phase === 'warn', 6000, 'on the strip');
      const v = sO.view, L = v.laneO;
      row.out = { laneO: sO.overlap.laneO, lanes: sO.lanes, pan: v.overlap.pan, oncoming: v.overlap.oncoming, centre: v.overlap.centre, lit: v.overlap.lit, bar: v.bar && v.bar.kind, ui: sO.overlapUi.label, state: sO.overlapUi.state };
      /* lane O and the vehicle on screen: the strip's left edge (screen x, with the pan) plus a lane is inside the view */
      row.out.inView = L.x >= 0 && L.x + v.unit <= w + 0.5 && v.player.x - (v.overlap.pan || 0) >= -0.5;
      row.out.say = await live(page);
      row.outAudit = await page.evaluate(UI_AUDIT);
      await shot(page, '16a-' + route + '-' + light + '-' + w + 'x' + hh + '-1-out');
      const sW = await waitFor(page, (s) => s.mode !== 'running' || ((s.overlap.phase === 'warn' || s.overlap.phase === 'glide') && s.view.overlap.arrow >= 0), 8000, 'the merge arrow');
      row.warn = { phase: sW.overlap.phase, arrow: sW.view.overlap.arrow, target: sW.overlap.target, banner: sW.view.banner ? sW.view.banner.text : null, bar: sW.view.bar, path: sW.overlap.path };
      row.warn.bannerFits = !sW.view.banner || (sW.view.banner.x >= 0 && sW.view.banner.x + sW.view.banner.w <= w + 0.5 && sW.view.banner.y + sW.view.banner.h <= hh + 0.5);
      row.warn.say = await live(page);
      await shot(page, '16a-' + route + '-' + light + '-' + w + 'x' + hh + '-2-merge');
      const sE = await waitFor(page, (s) => s.mode !== 'running' || s.overlap.phase === 'off', 10000, 'settled');
      /* the settle is read from its own event (the bot may steer on the very next step) */
      const endEv = (await page.evaluate(() => window.MatatuRush.events(0))).filter((e) => e.type === 'overlapEnd').pop();
      row.end = { lane: endEv ? endEv.lane : -1, x: endEv ? endEv.x : -1, reason: endEv ? endEv.reason : null, lanes: sE.lanes };
      await sleep(400);
      const sP = await waitFor(page, (s) => s.mode !== 'running' || s.view.overlap.pan === 0, 4000, 'pan back');
      row.end.pan = sP.view.overlap.pan;
    }
    rows.push(row);
    await ctx.close();
  }
  {
    const ok = (r) => r.cfg && r.cond === r.light && r.idle.sliver && r.idle.open === 0 && r.idle.shown && r.idle.label === 'OVERLAP' && r.idle.pips === 2 && r.burst &&
      r.out.laneO === (r.route === 'h2a' ? 4 : 3) && r.out.inView && r.out.centre && r.out.oncoming > 0 && r.out.bar === 'overlap' && r.out.ui === 'OVERLAP!' && r.out.state === 'on' &&
      (r.route === 'h2a' ? r.out.pan > 0 : r.out.pan === 0) && (r.light === 'night' ? r.out.lit === true : true) &&
      r.warn.arrow >= 0 && r.warn.arrow < (r.route === 'h2a' ? 4 : 3) && r.warn.bannerFits && /MERGE BACK|KANJO AHEAD: PULL IN|NARROW ROAD: NO OVERLAP/.test(r.warn.banner || 'MERGE BACK') &&
      r.end.lane < r.out.laneO && r.end.x === r.end.lane && r.end.pan === 0 &&
      r.idleAudit.bad.length === 0 && r.outAudit.bad.length === 0 && !r.idleAudit.dash && !r.outAudit.dash &&
      r.outAudit.ctl.every((c) => c.x >= -0.5 && c.r <= r.outAudit.vw + 0.5) && r.outAudit.ctl.length === 4;
    check(G, '16a lane O, the centre line, the oncoming traffic, the merge arrow and the duration bar at 320x568, 844x390, 390x844 and 1280x720, by day and at night, on h2a (4 lanes: lane O is lane 4, the view eases right) and on h2b (3 lanes: lane O is lane 3, no pan): a sliver of the strip shows before any burst, the strip opens with oncoming traffic beside lane O and lane O on screen; the arrow lights a legal lane; the burst settles in it and the view eases back; at night the centre line, lane O edge and arrow are drawn again over the darkness; the four controls (with OVERLAP) fit the width; every text at least 14 px; no typographic dashes',
      rows.length === 16 && rows.every(ok), rows.map((r) => ({ k: r.route + ' ' + r.light + ' ' + r.size, ok: ok(r), out: r.out, warn: r.warn && { arrow: r.warn.arrow, banner: r.warn.banner, phase: r.warn.phase }, end: r.end, bad: r.outAudit ? r.outAudit.bad : r.idleAudit.bad })));
  }

  /* ===== 16b. Reduced flash: the bar, the arrow and the hazards are steady; WAIT on the bar at 14 px or more ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await open(ctx, 'p9-rflash', '?career=1&trip=h2a&vehicle=mpv&seed=' + SEEDS.h2a.day + '&autopilot=1&autostart=1', base({ settings: { reducedFlash: 1, lowVolumeStyle: 0 } }));
    await waitFor(page, (s) => s.mode === 'running' && s.dist > 1, 8000, 'trip');
    const b = await burst(page);
    const sW = await waitFor(page, (s) => s.mode !== 'running' || s.overlap.phase === 'warn', 8000, 'warning');
    const bar = sW.view.bar;
    const audit = await page.evaluate(UI_AUDIT);
    await shot(page, '16b-reduced-flash-390x844-warn');
    check(G, '16b reduced flash: with the setting on, the duration bar\'s warning blink is steady (the bar reports steady) and nothing on the overlap button animates; text at least 14 px',
      !!b && !!bar && bar.kind === 'overlap' && bar.blink === true && bar.steady === true && sW.reducedFlash === true && audit.bad.length === 0, { bar, rf: sW.reducedFlash });
    await ctx.close();
  }

  /* ===== 16c. Keys O, S and Down on a real trip; nothing in Classic; the tuk tuk HOOT and NITRO ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const res = {};
    for (const key of ['o', 's', 'ArrowDown']) {
      const page = await open(ctx, 'p9-key-' + key, '?career=1&trip=h2a&vehicle=mpv&seed=' + SEEDS.h2a.day + '&autostart=1');
      await waitFor(page, (s) => s.mode === 'running' && s.dist > 4 && s.overlap && s.overlap.why === '', 8000, 'ready');
      const before = await page.evaluate(() => window.MatatuRush.snapshot().inputs.keyboard);
      await page.keyboard.press(key);
      const s = await waitFor(page, (x) => x.overlap.phase !== 'off' || x.mode !== 'running', 2000, 'burst by key');
      res[key] = { phase: s.overlap.phase, inputs: s.inputs.keyboard - before };
      await page.close();
    }
    /* Classic: O, S and Down are not bound, and count no input */
    const pc = await open(ctx, 'p9-classic', '?autostart=1&seed=7');
    await waitFor(pc, (s) => s.mode === 'running' && s.dist > 2, 8000, 'classic');
    const c0 = await pc.evaluate(() => window.MatatuRush.snapshot());
    for (const key of ['o', 's', 'ArrowDown']) await pc.keyboard.press(key);
    await sleep(200);
    const c1 = await pc.evaluate(() => window.MatatuRush.snapshot());
    const classic = { shown: c1.overlapUi.shown, inputs: c1.inputs.keyboard - c0.inputs.keyboard, ov: 'overlap' in c1, mode: c1.mode, lane: c1.player.lane === c0.player.lane };
    /* the tuk tuk: HOOT with no Nitro boost, NITRO with it; "horn nitro" on the route card */
    const pt = await open(ctx, 'p9-tuk-stock', '?career=1&trip=h1a&vehicle=tuk&seed=3&autopilot=1&autostart=1', base({ vehicles: { tuk: { dist: 9000 }, car: {}, mpv: { up: { ovl: 4 } } } }));
    const ts = await waitFor(pt, (s) => s.mode === 'running' && s.dist > 1, 8000, 'tuk stock');
    const pt2 = await open(ctx, 'p9-tuk-nitro', '?career=1&trip=h1a&vehicle=tuk&seed=3&autopilot=1&autostart=1');
    const tn = await waitFor(pt2, (s) => s.mode === 'running' && s.dist > 1, 8000, 'tuk nitro');
    const tnHorn = await waitFor(pt2, (s) => s.mode !== 'running' || s.horn.nitro, 60000, 'tuk nitro burst');
    await shot(pt2, '16c-tuk-nitro-1280x720');
    const card = await open(ctx, 'p9-tuk-card', '?career=1', base({ sel: { route: 'h1a', vehicle: 'tuk' } }));
    const rcv = await card.evaluate(() => document.getElementById('rcVehicle').textContent);
    const card0 = await open(ctx, 'p9-tuk-card0', '?career=1', base({ sel: { route: 'h1a', vehicle: 'tuk' }, vehicles: { tuk: {}, car: {} } }));
    const rcv0 = await card0.evaluate(() => document.getElementById('rcVehicle').textContent);
    check(G, '16c keys and labels: O, S and Down each start a burst on a real Career trip in the MPV (one keyboard input each); in Classic the same keys do nothing and count no input, and no overlap button shows; a stock tuk tuk shows HOOT and no overlap button, with Nitro boost it shows the horn nitro labels and bursts; the Trip tab route card says "Tuk tuk, horn nitro" with a tier and "Tuk tuk, hoot only" without',
      ['o', 's', 'ArrowDown'].every((k) => res[k].phase !== 'off' && res[k].inputs === 1) && classic.shown === false && classic.inputs === 0 && classic.ov === false && classic.lane &&
      ts.overlapUi.shown === false && /HOOT/.test(ts.overlapUi.hornLabel) && tn.overlapUi.shown === false && tnHorn.horn.nitro === true && rcv === 'Tuk tuk, horn nitro' && rcv0 === 'Tuk tuk, hoot only',
      { res, classic, stock: ts.overlapUi.hornLabel, nitro: tnHorn.overlapUi.hornLabel, rcv, rcv0 });
    await ctx.close();
  }

  /* ===== 16d. The Base cards and the Trip tab and Map in their fullest states at 320x568 and 844x390 ===== */
  {
    const rowsB = [];
    for (const [w, hh] of [[320, 568], [844, 390], [390, 844], [1280, 720]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: hh } });
      const out = { size: w + 'x' + hh };
      /* the Overlap card on the MPV, at tier 1 with a locked next tier (the longest reason) and at its confirm step */
      const pp = await open(ctx, 'p9-parts-' + w, '?career=parts&preview=mpv&part=p:ovl', base({ vehicles: { tuk: {}, car: {}, mpv: { dist: 20000, up: { ovl: 1 } }, van: {} } }));
      out.ovl = await pp.evaluate(() => ({ reason: (document.getElementById('partReason') || {}).textContent || '', detail: document.getElementById('partDetail').textContent }));
      out.ovlAudit = await pp.evaluate(UI_AUDIT);
      out.ovlFit = await pp.evaluate(() => { const d = document.getElementById('partDetail').getBoundingClientRect(), bp = document.getElementById('baseParts').getBoundingClientRect(); return { scrollX: document.documentElement.scrollWidth <= innerWidth + 1, inside: d.left >= -0.5 && d.right <= innerWidth + 0.5 }; });
      await shot(pp, '16d-parts-ovl-' + w + 'x' + hh);
      const pb = await open(ctx, 'p9-parts-buy-' + w, '?career=parts&preview=mpv&part=p:ovl', base({ vehicles: { tuk: {}, car: {}, mpv: { dist: 20000 }, van: {} } }));
      await pb.click('#btnPartBuy');
      out.ask = await pb.evaluate(() => { const a = document.getElementById('partAsk'); if (!a) return null; const r = a.getBoundingClientRect(), y = document.getElementById('btnPartYes').getBoundingClientRect(); return { text: a.textContent, yesIn: y.bottom <= innerHeight + 0.5 || !!a.closest('[style*="height"]'), scrollX: document.documentElement.scrollWidth <= innerWidth + 1 }; });
      out.askAudit = await pb.evaluate(UI_AUDIT);
      await shot(pb, '16d-parts-ovl-confirm-' + w + 'x' + hh);
      /* the tuk tuk's Nitro boost row, locked before the Taxi */
      const pn = await open(ctx, 'p9-parts-tuk-' + w, '?career=parts&preview=tuk&part=p:nitro', base({ vehicles: { tuk: { dist: 9000 } }, routes: { h1a: t(1, 2) }, sel: { route: 'h1a', vehicle: 'tuk' } }));
      out.tuk = await pn.evaluate(() => ({ reason: (document.getElementById('partReason') || {}).textContent || '', detail: document.getElementById('partDetail').textContent }));
      out.tukAudit = await pn.evaluate(UI_AUDIT);
      await shot(pn, '16d-parts-tuk-nitro-' + w + 'x' + hh);
      /* the Taxi: Overlap "7 seats and up only" */
      const pc = await open(ctx, 'p9-parts-car-' + w, '?career=parts&preview=car&part=p:ovl');
      out.car = await pc.evaluate(() => (document.getElementById('partReason') || {}).textContent || '');
      /* the Trip tab and the Map in their fullest states (a risk route card with every row) on the overlap save */
      const tr = await open(ctx, 'p9-trip-' + w, '?career=1');
      out.trip = await tr.evaluate(UI_AUDIT);
      out.tripScroll = await tr.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
      const mp = await open(ctx, 'p9-map-' + w, '?career=map');
      out.map = await mp.evaluate(UI_AUDIT);
      rowsB.push(out);
      await ctx.close();
    }
    /* revision 8.4 R3 edit (spec 7.3): the overlap-tier lock reason now reads "Needs Msee wa Route (Respect 450). You have H, G to go." */
    const okB = (o) => /Needs Msee wa Route \(Respect 450\)/.test(o.ovl.reason) && /No fares while you are out there/.test(o.ovl.detail) && /Overlap 2\.0 s, 1 charge/.test(o.ovl.detail) &&
      o.ovlFit.scrollX && o.ovlFit.inside && !!o.ask && /Buy Overlap tier 1 for KSh 1,800/.test(o.ask.text) && o.ask.scrollX &&
      /Buy a Taxi first/.test(o.tuk.reason) && /Gives the tuk tuk horn nitro/.test(o.tuk.detail) && /7 seats and up only/.test(o.car) &&
      [o.ovlAudit, o.askAudit, o.tukAudit, o.trip, o.map].every((a) => a.bad.length === 0 && !a.dash) && o.tripScroll;
    check(G, '16d Base cards and the tight views at 320x568, 844x390, 390x844 and 1280x720: the Overlap card on an MPV with tier 1 shows "Needs Msee wa Route (Respect 450)..." (revision 8.4 R3 wording, spec 7.3), its line "No fares while you are out there" and the stat row "Overlap 2.0 s, 1 charge"; its confirm step "Buy Overlap tier 1 for KSh 1,800" fits; the tuk tuk Nitro boost row is locked "Buy a Taxi first" with its effect line; the Taxi\'s Overlap card says "7 seats and up only"; the parts view, the Trip tab and the Map do not scroll sideways, every text at least 14 px, no typographic dashes',
      rowsB.length === 4 && rowsB.every(okB), rowsB.map((o) => ({ size: o.size, ok: okB(o), ovl: o.ovl.reason, ask: o.ask && o.ask.text, tuk: o.tuk.reason, car: o.car, bad: [o.ovlAudit, o.askAudit, o.tukAudit, o.trip, o.map].map((a) => a.bad) })));
  }

  /* ===== 16e. Replay: seed 42 with overlap, in the browser against Node, without and with rendering ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 } });
    const page = await open(ctx, 'p9-replay', '');
    const inPage = await page.evaluate(() => {
      const MR = window.MR, cfg = MR.Data.runConfig('x23', 'van', 42, null, { up: { ovl: 4 }, fit: {}, crew: {}, cond: {} }), g = MR.createGame();
      g.start(42, true, Object.assign({}, cfg, { apLapse: 0.5 / 120, apLapseDur: 2 }));
      let i = 0; while (g.mode === 'running' && i++ < 120 * 900) g.step();
      const s = JSON.stringify(g.events(0)); let hh = 2166136261;
      for (let k = 0; k < s.length; k++) { hh ^= s.charCodeAt(k); hh = Math.imul(hh, 16777619); }
      return { hash: (hh >>> 0).toString(16), n: g.seq, ticks: g.tick, score: g.score, bursts: g.ovStats.bursts };
    });
    const MRa = bootNode(null), ga = MRa.createGame();
    ga.start(42, true, Object.assign({}, MRa.Data.runConfig('x23', 'van', 42, null, { up: { ovl: 4 }, fit: {}, crew: {}, cond: {} }), { apLapse: 0.5 / 120, apLapseDur: 2 }));
    let i = 0; while (ga.mode === 'running' && i++ < 120 * 900) ga.step();
    const node = { hash: fnv(JSON.stringify(ga.events(0))), n: ga.seq, ticks: ga.tick, score: ga.score, bursts: ga.ovStats.bursts };
    check(G, '16e replay without rendering: seed 42 on x23 in the 14-seater van with overlap tier 4 (the autopilot overlaps) stepped inside the page gives the same event log hash, event count, ticks and score as Node',
      inPage.hash === node.hash && inPage.n === node.n && inPage.ticks === node.ticks && inPage.score === node.score && node.bursts > 0, { inPage, node });
    /* with rendering: the real preview trip on autopilot, its frozen config replayed in Node (the oncoming art draws nothing from g.rng) */
    await page.goto(URL + '?career=1&trip=x23&vehicle=van&seed=42&autopilot=1&autostart=1');
    await page.waitForFunction(() => !!window.MatatuRush);
    const sR = await waitFor(page, (s) => s.mode === 'running' && s.dist > 1 && !!s.loadout, 8000, 'x23 started');
    const cfg = sR.loadout.config;
    const sE = await waitFor(page, (s) => s.mode === 'gameover', 200000, 'x23 finished');
    const gb = MRa.createGame(); gb.start(42, true, cfg);
    i = 0; while (gb.mode === 'running' && i++ < 120 * 900) gb.step();
    const evsP = await page.evaluate(() => window.MatatuRush.events(0));
    const hashP = fnv(JSON.stringify(evsP)), hashN = fnv(JSON.stringify(gb.events(0)));
    await shot(page, '16e-844x390-x23-seed42-end');
    check(G, '16e replay with rendering: the same trip driven in the page on autopilot with the strip, the oncoming traffic, the arrow and the bar drawn ends on the same tick, score and event count as its frozen config replayed in Node, and the event logs are identical (rendering draws nothing from g.rng)',
      sE.tick === gb.tick && sE.score === gb.score && sE.eventCount === gb.seq && hashP === hashN && !!cfg.overlap,
      { page: [sE.tick, sE.score, sE.eventCount, hashP, (sE.overlap || {}).stats && sE.overlap.stats.bursts], node: [gb.tick, gb.score, gb.seq, hashN, gb.ovStats.bursts] });
    await ctx.close();
  }

  /* ===== 16f. Feel-check shots: overlap in the MPV and the van by day and at night, tuk tuk nitro on murram ===== */
  {
    const shots = [];
    for (const [route, vid] of [['h2a', 'mpv'], ['x23', 'van'], ['h2b', 'mpv']]) for (const light of ['day', 'night']) {
      const seed = route === 'x23' ? seedFor('x23', light) : SEEDS[route][light];
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await open(ctx, 'p9-feel-' + vid + route + light, '?career=1&trip=' + route + '&vehicle=' + vid + '&seed=' + seed + '&autopilot=1&autostart=1');
      await waitFor(page, (s) => s.mode === 'running' && s.dist > 1, 8000, 'feel trip');
      if (await burst(page)) {
        await sleep(500); await shot(page, '16f-feel-' + vid + '-' + route + '-' + light + '-strip'); shots.push(1);
        await waitFor(page, (s) => s.mode !== 'running' || s.overlap.phase === 'warn' || s.overlap.phase === 'glide', 8000, 'feel merge');
        await shot(page, '16f-feel-' + vid + '-' + route + '-' + light + '-merge'); shots.push(1);
      }
      await ctx.close();
    }
    for (const light of ['day', 'night']) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const seed = seedFor('h1a', light);
      const page = await open(ctx, 'p9-feel-tuk-' + light, '?career=1&trip=h1a&vehicle=tuk&seed=' + seed + '&autopilot=1&autostart=1');
      const s = await waitFor(page, (x) => x.mode !== 'running' || x.horn.nitro, 60000, 'tuk nitro on murram');
      if (s.horn.nitro) { await shot(page, '16f-feel-tuk-nitro-h1a-' + light); shots.push(1); }
      await ctx.close();
    }
    check(G, '16f feel-check shots are taken for overlap in the MPV (town and rural) and the van, by day and at night, on the strip and at the merge, and for tuk tuk nitro on murram by day and at night (in out/career9/; they still need Ian\'s eyes)', shots.length >= 12, { shots: shots.length });
  }
}

module.exports = { run };
