/* Matatu Rush: phase 8 Career checks in the browser (Playwright, file:// only). Called by tests/run-tests.cjs as
   section 15. Revision 8.1, rural lane counts: the road art and the copy of a narrowing in a real page. Game state is
   only READ through window.MatatuRush; storage is prepared by writing localStorage before a page load (GAME-SYSTEM 12.7).
   Screenshots go to out/career8/ (move them to .build-logs/phase-8-screenshots/ before restoring out/).

   Covers: the 3-lane road, the warning sign, the taper hatching and chevrons, the hatched verge and the lane-opens sign
   at 320x568, 844x390, 390x844 and 1280x720, by day and at night (lit over the darkness); the banner, the status chips
   and the screen-reader lines; the kerb of a 3-lane road and the move off the verge by real keys; Classic and a town
   trip still four lanes wide; the replay of seed 42 on h2b in the browser against Node, without and with rendering;
   the feel-check shots of a pinch in the tuk tuk, the Taxi and the endorsed van by day and at night. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const KEY = 'matatuRush.save';
const ROOT = path.join(__dirname, '..');
const SIZES = [[320, 568], [844, 390], [390, 844], [1280, 720]];
const DASHES = () => new RegExp('[' + String.fromCharCode(0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d) + ']').test(document.body.innerText);
function fnv(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
/* the game sources in a Node vm, with a save in storage: the conditions of a preview trip, and the Node side of the replay */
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
/* yellow paint in a rectangle of the game canvas (CSS pixels): the hatching and the chevron boards are the only strong
   yellow on a murram road. Read from a copy, so the page's own canvas is left as the game made it. */
const YELLOW = ([x, y, w, h]) => {
  const c = document.getElementById('game'), k = c.width / c.getBoundingClientRect().width;
  const copy = document.createElement('canvas'); copy.width = c.width; copy.height = c.height;
  const cx = copy.getContext('2d', { willReadFrequently: true }); cx.drawImage(c, 0, 0);
  const X = Math.max(0, Math.round(x * k)), Y = Math.max(0, Math.round(y * k)), Wd = Math.max(1, Math.min(c.width - X, Math.round(w * k))), Ht = Math.max(1, Math.min(c.height - Y, Math.round(h * k)));
  const d = cx.getImageData(X, Y, Wd, Ht).data;
  let n = 0, bright = 0, lum = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    lum += 0.299 * r + 0.587 * g + 0.114 * b;
    if (r > 150 && g > 120 && b < 0.62 * g && r - b > 70) { n++; if (r > 215 && g > 170) bright++; }
  }
  return { share: n / (d.length / 4), bright: bright / (d.length / 4), lum: lum / (d.length / 4) };
};

async function run(browser, h) {
  const { check, watch, snap, waitFor, fontsReady, sleep, URL, OUT } = h;
  const SH = path.join(OUT, 'career8');
  fs.mkdirSync(SH, { recursive: true });
  const shot = (page, name) => page.screenshot({ path: path.join(SH, name + '.png') });
  const G = 'phase8-ui';
  const t = (lic, trips) => ({ lic, trips, runs: trips, best: 0 });
  /* hub 2, past the first rain, Headlights owned (so a preview trip can roll night), the endorsement for the van on h1b */
  const SAVE = JSON.stringify({ v: 1, rev: 9, cash: 60000, sel: { route: 'h1b', vehicle: 'car' },
    vehicles: { tuk: { dist: 5000 }, car: { dist: 9000 }, mpv: { dist: 2000 }, van: { dist: 2000 } },
    routes: { h1a: t(1, 9), h1b: t(1, 6), x12: t(1, 2), h2a: t(1, 3), h2b: t(1, 2), x23: t(1, 1), h3a: t(1, 1) }, flags: { firstRain: 1, headlights: 1 } });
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
  /* seeds for h1b preview trips on this save: a clear dry day and a dry night, found in Node from the save's own rolls */
  const MRn = bootNode(SAVE), Pn = MRn.Progress;
  function seedFor(route, want) {
    for (let s = 1; s < 400; s++) { const c = Pn.conditions(route, s, true); if (c.light === want && !c.rain && !c.fog) return s; }
    return -1;
  }
  const DAY = seedFor('h1b', 'day'), NIGHT = seedFor('h1b', 'night');
  check(G, 'fixture: a clear dry day seed and a dry night seed exist for h1b preview trips on the test save', DAY > 0 && NIGHT > 0, { DAY, NIGHT });

  /* ===== 15a. The road art at the four sizes, by day and at night ===== */
  for (const light of ['day', 'night']) {
    const rows = [];
    for (const [w, hh] of SIZES) {
      const ctx = await browser.newContext({ viewport: { width: w, height: hh } });
      const page = await open(ctx, 'p8-art-' + light + '-' + w, '?career=1&trip=h1b&vehicle=car&seed=' + (light === 'day' ? DAY : NIGHT) + '&autopilot=1&autostart=1');
      const row = { size: w + 'x' + hh, light };
      const s0 = await waitFor(page, (s) => s.mode === 'running' && s.dist > 2, 8000, 'trip started');
      const v0 = s0.view;
      row.cond = s0.loadout && s0.loadout.cond ? s0.loadout.cond.light : null;
      row.lanes = v0.lanes; row.roadOk = Math.abs(v0.road.w - 3 * v0.unit) < 1.5 && Math.abs(v0.road.x + v0.road.w / 2 - w / 2) < 1.5 && v0.road.x >= 0 && v0.road.x + v0.road.w <= w;
      row.unitOk = Math.abs(v0.unit - Math.min(w / 7.6, hh / 8.6)) < 0.02;
      row.table = !!(s0.trip && s0.trip.lanes && s0.trip.lanes.base === 3 && s0.trip.lanes.pinches.length === 2 && s0.trip.lanes.pinches[0].art);
      /* the sign: in view from about a screen before it; the banner comes with the narrow event */
      const sA = await waitFor(page, (s) => s.mode !== 'running' || (s.view.pinches[0] && s.view.pinches[0].sign && s.view.banner && s.view.banner.text === 'ROAD NARROWS'), 20000, 'sign and banner');
      row.sign = !!(sA.view.pinches[0] && sA.view.pinches[0].sign); row.signDist = sA.dist;
      const b = sA.view.banner;
      row.banner = b ? b.text : null;
      row.bannerFits = !!b && b.x >= 0 && b.y >= 0 && b.x + b.w <= w + 0.5 && b.y + b.h <= hh + 0.5 && b.h >= 14;
      row.say = await live(page);
      row.nar = sA.narrowing ? { dist: sA.narrowing.dist, signed: sA.narrowing.signed } : null;
      await shot(page, '15a-' + light + '-' + w + 'x' + hh + '-1-sign');
      /* the taper: hatching and chevron boards on the ending lane, the lane still counted */
      const sB = await waitFor(page, (s) => s.mode !== 'running' || (s.dist >= 61 && s.dist < 72 && s.view.pinches[0] && s.view.pinches[0].taper && s.view.pinches[0].chevrons >= 4), 20000, 'taper');
      const vB = sB.view, rl = vB.rightLane;
      row.taper = !!(vB.pinches[0] && vB.pinches[0].taper); row.chev = vB.pinches[0] ? vB.pinches[0].chevrons : 0; row.lit = vB.pinches[0] ? vB.pinches[0].lit : null;
      row.lanesTaper = sB.lanes; row.night = sB.loadout ? sB.loadout.nightLevel : null;
      /* yellow in the ending lane ahead of the vehicle, against the same strip of the merge lane beside it */
      const top = Math.max(0, vB.playerY - 5 * vB.unit), hgt = 3.5 * vB.unit;
      row.yEnd = await page.evaluate(YELLOW, [rl.x, top, rl.w, hgt]);
      row.yMerge = await page.evaluate(YELLOW, [rl.x - rl.w, top, rl.w, hgt]);
      /* far ahead, beyond the night reveal distance (8.5 to 12 lanes ahead), where the screen is tall enough to show it */
      const farTop = vB.playerY - 12 * vB.unit, farH = 3.5 * vB.unit;
      row.yFar = farTop >= 0 ? await page.evaluate(YELLOW, [rl.x, farTop, rl.w, farH]) : null;
      row.yFarMerge = farTop >= 0 ? await page.evaluate(YELLOW, [rl.x - rl.w, farTop, rl.w, farH]) : null;
      await shot(page, '15a-' + light + '-' + w + 'x' + hh + '-2-taper');
      /* the 2-lane stretch: the ending lane is hatched verge */
      const sC = await waitFor(page, (s) => s.mode !== 'running' || (s.dist >= 80 && s.dist < 92 && s.lanes === 2), 20000, 'two lanes');
      row.lanesPinch = sC.lanes; row.verge = !!(sC.view.pinches[0] && sC.view.pinches[0].verge);
      row.yVerge = await page.evaluate(YELLOW, [rl.x, Math.max(0, sC.view.playerY - 3 * sC.view.unit), rl.w, 2.5 * sC.view.unit]);
      await shot(page, '15a-' + light + '-' + w + 'x' + hh + '-3-verge');
      /* the widening: the small lane-opens sign, the chip and three lanes again */
      const sD = await waitFor(page, (s) => s.mode !== 'running' || (s.dist >= 105 && s.lanes === 3 && s.view.slot && s.view.slot.text === 'LANE OPENS'), 20000, 'widening');
      row.widenSeen = !!(sD.view.pinches[0] && sD.view.pinches[0].widen); row.lanesAfter = sD.lanes;
      const sl = sD.view.slot;
      row.slot = sl ? sl.text : null; row.slotFits = !!sl && sl.x >= 0 && sl.y >= 0 && sl.x + sl.w <= w + 0.5 && sl.y + sl.h <= hh + 0.5 && sl.h >= 14;
      row.sayWiden = await live(page);
      row.notes = sD.career ? sD.career.laneNotes : null;
      row.dashes = await page.evaluate(DASHES);
      row.sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight + 1);
      await shot(page, '15a-' + light + '-' + w + 'x' + hh + '-4-widen');
      rows.push(row);
      await ctx.close();
    }
    const base = (r) => r.cond === light && r.lanes === 3 && r.roadOk && r.unitOk && r.table && r.sign && r.taper && r.chev >= 4 && r.lanesTaper === 3 && r.lanesPinch === 2 && r.verge && r.widenSeen && r.lanesAfter === 3;
    check(G, '15a ' + light + ': at 320x568, 844x390, 390x844 and 1280x720 the rural road is 3 lanes wide (3 x the unchanged lane width, centred, inside the screen), the trip view carries the lane table and the pinch art, and the frame draws the warning sign, the taper hatching with its chevron boards (the lane still counted as 3), the hatched verge on the 2-lane stretch and the lane-opens sign at the widening',
      rows.length === 4 && rows.every(base), rows.map((r) => ({ size: r.size, cond: r.cond, lanes: r.lanes, roadOk: r.roadOk, unitOk: r.unitOk, table: r.table, sign: r.sign, taper: r.taper, chev: r.chev, lanesTaper: r.lanesTaper, lanesPinch: r.lanesPinch, verge: r.verge, widen: r.widenSeen, after: r.lanesAfter })));
    const far = rows.filter((r) => r.yFar);
    check(G, '15a ' + light + ': the hatching is painted on the ending lane and not on the merge lane beside it (share of bright yellow paint in the strip ahead on the taper, at least twice the merge lane\'s, and on the verge), at all four sizes' + (light === 'night' ? '; at full night the frame reports the lit pass, and on the screen tall enough to show it (390x844) the hatching 8.5 to 12 lanes ahead, beyond the night reveal distance, is bright paint while the merge lane beside it is dark (drawn over the darkness, not under it)' : ''),
      rows.every((r) => r.yEnd.bright > 0.06 && r.yEnd.bright > 2 * r.yMerge.bright && r.yVerge.bright > 0.1 && (light === 'day' ? (r.night === 0 && r.lit === false) : (r.night > 0.9 && r.lit === true))) &&
      far.length >= 1 && (light === 'day' || far.every((r) => r.yFar.bright > 0.05 && r.yFar.bright > 3 * r.yFarMerge.bright && r.yFarMerge.lum < 90)),
      rows.map((r) => ({ size: r.size, night: r.night, lit: r.lit, end: r.yEnd.bright, merge: r.yMerge.bright, verge: r.yVerge.bright, far: r.yFar && r.yFar.bright, farMerge: r.yFarMerge && r.yFarMerge.bright, farLum: r.yFarMerge && Math.round(r.yFarMerge.lum) })));
    check(G, '15a ' + light + ': the banner "ROAD NARROWS" (with "RIGHT LANE ENDS. KEEP LEFT") and the chip "LANE OPENS" are drawn inside the screen at 14 px or more at all four sizes, the sign is announced before the taper with the screen-reader line, the widening with its line, both are kept in the trip notes, the page has no typographic dashes and does not scroll',
      rows.every((r) => r.banner === 'ROAD NARROWS' && r.bannerFits && r.say === 'Road narrows ahead. The right lane ends. Keep left.' && r.signDist < 31 && r.nar && r.nar.dist >= 29 &&
        r.slot === 'LANE OPENS' && r.slotFits && r.sayWiden === 'Lane opens. Three lanes again.' && r.notes && r.notes.some((n) => /^narrow: ROAD NARROWS \/ RIGHT LANE ENDS\. KEEP LEFT$/.test(n)) && r.notes.some((n) => n === 'widen: LANE OPENS') && !r.dashes && !r.sideways),
      rows.map((r) => ({ size: r.size, banner: r.banner, fits: r.bannerFits, say: r.say, at: r.signDist, slot: r.slot, slotFits: r.slotFits, sayWiden: r.sayWiden, notes: r.notes, dashes: r.dashes, sideways: r.sideways })));
  }

  /* ===== 15b. Real keys on a 3-lane road: the kerb, and the move off the verge ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await open(ctx, 'p8-keys', '?career=1&trip=h1b&vehicle=tuk&seed=' + DAY + '&autostart=1');
    await waitFor(page, (s) => s.mode === 'running' && s.dist > 1, 8000, 'trip started');
    /* the kerb of a 3-lane road: three presses to the right from the start lane (lane 1) end in lane 2: one lane change, then two bumps */
    const ev0 = (await snap(page)).eventCount;
    for (let i = 0; i < 3; i++) { await page.keyboard.press('ArrowRight'); await sleep(90); }
    const s1 = await snap(page);
    const bumps = (await page.evaluate((n) => window.MatatuRush.events(n), ev0)).filter((e) => e.type === 'bump').length;
    /* stay in the ending lane with no further input: after the taper the game moves the tuk tuk into the merge lane */
    const s2 = await waitFor(page, (s) => s.mode !== 'running' || (s.view.slot && s.view.slot.text === 'MOVED LEFT') || s.dist > 100, 30000, 'moved left');
    const say = await live(page);
    const evs = await page.evaluate(() => window.MatatuRush.events(0));
    const mg = evs.filter((e) => e.type === 'merge')[0], hitsNear = mg ? evs.filter((e) => e.type === 'hit' && Math.abs(e.t - mg.t) < 1).length : -1;
    const laneIn = evs.filter((e) => e.type === 'lane' && mg && e.i > ev0 && e.i < mg.i && e.to < 2).length;
    await shot(page, '15b-390x844-moved-left');
    check(G, '15b real keys, tuk tuk on h1b: three presses to the right from the start lane (lane 1) end in lane 2 of 3: one lane change and two kerb bumps (the kerb is the edge of the lanes that exist); held in the ending lane with no further input, the tuk tuk is moved into the merge lane by the game just after the taper, with the chip "MOVED LEFT", the screen-reader line, no hit within 1 s and no lane change counted for it',
      s1.player.lane === 2 && s1.lanes === 3 && bumps === 2 && !!mg && mg.auto === true && mg.from === 2 && mg.to === 1 && laneIn === 0 && hitsNear === 0 && s2.view.slot && s2.view.slot.text === 'MOVED LEFT' &&
      /* playtest fixes 1 to 3 (AC-10, Banja 8.1, approved by Ian): the screen-reader line now says "You were moved" */
      say === 'The right lane ended. You were moved into the left lane. Nothing lost.' && s2.career.laneNotes.indexOf('merge: MOVED LEFT') >= 0,
      { lane: s1.player.lane, bumps, mg, hitsNear, slot: s2.view.slot && s2.view.slot.text, say, dist: s2.dist });
    await ctx.close();
  }

  /* ===== 15c. Classic and a town trip are still four lanes wide ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pc = await open(ctx, 'p8-classic', '?seed=42&autopilot=1&autostart=1', null);
    const sc = await waitFor(pc, (s) => s.mode === 'running' && s.dist > 3, 8000, 'classic started');
    const label = await pc.evaluate(() => document.getElementById('game').getAttribute('aria-label'));
    const pt = await open(ctx, 'p8-town', '?career=1&trip=h2a&vehicle=car&seed=' + DAY + '&autopilot=1&autostart=1');
    const stn = await waitFor(pt, (s) => s.mode === 'running' && s.dist > 3, 8000, 'town started');
    const four = (s) => s.lanes === 4 && s.view.lanes === 4 && Math.abs(s.view.road.w - 4 * s.view.unit) < 1.5 && Math.abs(s.view.rightLane.x - (s.view.road.x + 3 * s.view.unit)) < 1.5 && !('narrowing' in s) && s.view.pinches.length === 0;
    check(G, '15c Classic Rush and a town trip (h2a) are drawn four lanes wide as before, with no lane table, no narrowing field and no pinch art; the Classic canvas label still says "a four lane Nairobi road at night"',
      four(sc) && four(stn) && sc.trip === null && stn.trip && stn.trip.lanes === null && /four lane Nairobi road at night/.test(label), { classic: [sc.lanes, sc.view.road.w, sc.view.unit], town: [stn.lanes, stn.view.road.w, stn.trip && stn.trip.lanes], label });
    await ctx.close();
  }

  /* ===== 15d. Replay: seed 42 on h2b with its pinches, in the browser against Node ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 } });
    const page = await open(ctx, 'p8-replay', '');
    /* without rendering: the page's own copy of the sim, stepped to the end in the page */
    const inPage = await page.evaluate(() => {
      const MR = window.MR, cfg = MR.Data.runConfig('h2b', 'car', 42), g = MR.createGame();
      g.start(42, true, cfg);
      let i = 0; while (g.mode === 'running' && i++ < 120 * 900) g.step();
      const s = JSON.stringify(g.events(0)); let hh = 2166136261;
      for (let k = 0; k < s.length; k++) { hh ^= s.charCodeAt(k); hh = Math.imul(hh, 16777619); }
      return { hash: (hh >>> 0).toString(16), n: g.seq, ticks: g.tick, score: g.score, end: g.endReason, narrow: g.events(0).filter((e) => e.type === 'narrow').length };
    });
    const MRa = bootNode(null), ga = MRa.createGame();
    ga.start(42, true, MRa.Data.runConfig('h2b', 'car', 42));
    let i = 0; while (ga.mode === 'running' && i++ < 120 * 900) ga.step();
    const node = { hash: fnv(JSON.stringify(ga.events(0))), n: ga.seq, ticks: ga.tick, score: ga.score, end: ga.endReason };
    check(G, '15d replay without rendering: seed 42 on h2b (three pinches) stepped to the terminus inside the page gives the same event log hash, event count, ticks, score and end as Node',
      inPage.hash === node.hash && inPage.n === node.n && inPage.ticks === node.ticks && inPage.score === node.score && inPage.end === 'terminus' && node.end === 'terminus' && inPage.narrow === 3, { inPage, node });
    /* with rendering: the real trip on autopilot to the terminus; its frozen config, replayed in Node, ends on the same tick, score and event count */
    await page.goto(URL + '?career=1&trip=h2b&vehicle=car&seed=42&autopilot=1&autostart=1');
    await page.waitForFunction(() => !!window.MatatuRush);
    const sR = await waitFor(page, (s) => s.mode === 'running' && s.dist > 1 && !!s.loadout, 8000, 'h2b started');
    const cfg = sR.loadout.config;
    const sE = await waitFor(page, (s) => s.mode === 'gameover', 200000, 'h2b finished');
    const gb = MRa.createGame(); gb.start(42, true, cfg);
    i = 0; while (gb.mode === 'running' && i++ < 120 * 900) gb.step();
    const evsP = await page.evaluate(() => window.MatatuRush.events(0));
    const hashP = fnv(JSON.stringify(evsP)), hashN = fnv(JSON.stringify(gb.events(0)));
    await shot(page, '15d-844x390-h2b-seed42-end');
    check(G, '15d replay with rendering: the same trip driven in the page on autopilot (the frame loop, the art and the sound running) ends on the same tick, score, event count and end as its frozen config replayed in Node, and the event logs are identical (3 narrow and 3 widen events when it reaches the terminus)',
      sE.tick === gb.tick && sE.score === gb.score && sE.eventCount === gb.seq && sE.endReason === gb.endReason && hashP === hashN && !!cfg.lanes && cfg.lanes.pinches.length === 3 &&
      (gb.endReason !== 'terminus' || gb.events(0).filter((e) => e.type === 'widen').length === 3),
      { page: [sE.tick, sE.score, sE.eventCount, sE.endReason, hashP], node: [gb.tick, gb.score, gb.seq, gb.endReason, hashN] });
    await ctx.close();
  }

  /* ===== 15e. Feel-check shots: a pinch in the tuk tuk, the Taxi and the endorsed van, by day and at night ===== */
  {
    const got = [];
    for (const [veh, q] of [['tuk', ''], ['car', ''], ['van', '&endorsed=1']]) for (const light of ['day', 'night']) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await open(ctx, 'p8-feel-' + veh + '-' + light, '?career=1&trip=h1b&vehicle=' + veh + q + '&seed=' + (light === 'day' ? DAY : NIGHT) + '&autopilot=1&autostart=1');
      const a = await waitFor(page, (s) => s.mode !== 'running' || (s.dist >= 63 && s.dist < 72), 25000, 'feel taper');
      await shot(page, '15e-feel-' + veh + '-' + light + '-taper');
      const b = await waitFor(page, (s) => s.mode !== 'running' || (s.dist >= 82 && s.dist < 95), 25000, 'feel pinch');
      await shot(page, '15e-feel-' + veh + '-' + light + '-two-lanes');
      got.push({ veh, light, cond: a.loadout && a.loadout.cond.light, taper: a.mode === 'running' && a.lanes === 3, pinch: b.mode === 'running' && b.lanes === 2, vehicle: a.career && a.career.vehicle });
      await ctx.close();
    }
    check(G, '15e feel-check shots are taken for a pinch on h1b in the tuk tuk, the Taxi and the endorsed 14-seater van, by day and at night, on the taper and on the 2-lane stretch (12 shots in out/career8/; they still need Ian\'s eyes)',
      got.length === 6 && got.every((g) => g.cond === g.light && g.taper && g.pinch && g.vehicle === g.veh), got);
  }
}

module.exports = { run };
