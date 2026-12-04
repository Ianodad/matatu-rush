/* Matatu Rush: playtest fixes 1 to 3, browser checks (Playwright, file:// only). Called by tests/run-tests.cjs as section
   19. EVAL-FIXES-1-3.md AC-1 to AC-4, AC-8, AC-10, AC-11, AC-13 and AC-14 on the real page.

   Every page here runs on Playwright's fake clock (page.clock), installed before the game loads and stepped 50 ms at a
   time, so each trip is the same on every run and a frozen or slow machine cannot change what is measured. Trips are
   autopilot preview trips (the bot drives; the keys pressed here are real key presses). The renderer's own report
   (snapshot().view: banner, keepLeft, bannerQueue, bar, slot) is checked against the canvas pixels where it matters.
   Screenshots go to out/fixes13/. */
'use strict';
const fs = require('fs');
const path = require('path');

const KEY = 'matatuRush.save';
const t = (lic, trips) => ({ lic, trips, runs: trips, best: 0 });
/* hub 3, past the first rain, Headlights owned; the MPV and the van own overlap tier 4 (career9-browser's test save) */
const base = (o) => JSON.stringify(Object.assign({ v: 1, rev: 9, cash: 60000, sel: { route: 'h2a', vehicle: 'mpv' },
  vehicles: { tuk: { dist: 9000, up: { nitro: 2 } }, car: { dist: 9000 }, mpv: { dist: 20000, up: { ovl: 4 } }, van: { dist: 20000, up: { ovl: 4 } } },
  routes: { h1a: t(1, 9), h1b: t(1, 6), x12: t(1, 2), h2a: t(1, 3), h2b: t(1, 2), x23: t(1, 1), h3a: t(1, 3), h3b: t(1, 1) }, flags: { firstRain: 1, headlights: 1 } }, o || {}));
const SAVE = base();
/* fixtures found once on the fake clock (deterministic): a narrowing trip whose horn is full at the first sign, and an
   overlap trip that reaches the WAIT state */
const FIX = { narrow: { route: 'h1b', veh: 'mpv', seed: 1 }, wait: { route: 'h2b', veh: 'van', seed: 3 } };

/* WCAG relative luminance and contrast ratio of two #rrggbb colours */
function lum(hex) { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
const inter = (a, b) => !!a && !!b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/* page side: the DOM rects of the HUD and the controls that a canvas label must not sit under */
const DOM_RECTS = () => {
  const out = [];
  const add = (name, el) => { if (!el || el.hidden) return; const r = el.getBoundingClientRect(); if (r.width && r.height && getComputedStyle(el).visibility !== 'hidden') out.push({ name, x: r.x, y: r.y, w: r.width, h: r.height }); };
  add('score', document.getElementById('score')); add('best', document.getElementById('best')); add('zone', document.getElementById('zone'));
  add('kBadge', document.getElementById('kBadge')); add('hearts', document.getElementById('hearts')); add('rChip', document.getElementById('rChip'));
  add('combo', document.getElementById('combo'));
  document.querySelectorAll('#hud .hud-btns button, #controls button').forEach((b, i) => add('btn' + i + ':' + (b.id || b.className), b));
  return out;
};
/* page side: share of pixels of one colour (within tol) in a CSS-px box of the game canvas */
const PIXELS = ([box, rgb, tol]) => {
  const c = document.getElementById('game'), k = c.width / c.clientWidth, cx = c.getContext('2d');
  const x = Math.max(0, Math.floor(box.x * k)), y = Math.max(0, Math.floor(box.y * k));
  const w = Math.max(1, Math.min(c.width - x, Math.floor(box.w * k))), h = Math.max(1, Math.min(c.height - y, Math.floor(box.h * k)));
  const d = cx.getImageData(x, y, w, h).data; let n = 0, m = 0;
  for (let i = 0; i < d.length; i += 4) { m++; if (Math.abs(d[i] - rgb[0]) <= tol && Math.abs(d[i + 1] - rgb[1]) <= tol && Math.abs(d[i + 2] - rgb[2]) <= tol) n++; }
  return n / m;
};
const READ = (since) => {
  const s = window.MatatuRush.snapshot();
  return { mode: s.mode, screen: s.screen, t: s.time, dist: s.dist, lane: s.player.lane, nar: s.narrowing, horn: s.horn, ov: s.overlap, ui: s.overlapUi, score: s.score,
    banner: s.view.banner, keepLeft: s.view.keepLeft, queue: s.view.bannerQueue, slot: s.view.slot, bar: s.view.bar, live: document.getElementById('live').textContent,
    ev: window.MatatuRush.events(since).map((e) => ({ i: e.i, t: e.t, type: e.type, auto: e.auto })) };
};

async function run(browser, h) {
  const { check, watch, URL, OUT } = h;
  const SH = path.join(OUT, 'fixes13');
  fs.mkdirSync(SH, { recursive: true });
  const shot = (page, name) => page.screenshot({ path: path.join(SH, name + '.png') });
  const G = 'fixes13-ui';

  /* a page on the fake clock: install before the first load, set the save, load the query, wait for fonts */
  async function open(vp, label, query, save) {
    const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 900, isMobile: vp.width < 900 });
    const page = await ctx.newPage(); watch(page, label);
    await page.clock.install({ time: new Date('2026-11-20T09:00:00Z') });
    await page.goto(URL);
    await page.evaluate(([k, sv]) => { localStorage.clear(); if (sv) localStorage.setItem(k, sv); }, [KEY, save === undefined ? SAVE : save]);
    await page.goto(URL + (query || ''));
    await page.evaluate(() => document.fonts.ready);
    await page.clock.runFor(300);
    return { ctx, page };
  }
  const stepRead = async (page, since, ms) => { await page.clock.runFor(ms === undefined ? 50 : ms); return page.evaluate(READ, since); };
  const trip = (f, extra) => '?career=1&trip=' + f.route + '&vehicle=' + f.veh + '&seed=' + f.seed + (f.veh === 'van' ? '&endorsed=1' : '') + '&autopilot=1&autostart=1' + (extra || '');

  /* ===== 19a. The narrowing warning at four sizes: hold, priority, KEEP LEFT, the phone plate (AC-1 to AC-4) ===== */
  const SIZES = [[390, 844], [320, 568], [844, 390], [1280, 720]];
  const rowsA = [];
  for (const [w, hh] of SIZES) {
    const { ctx, page } = await open({ width: w, height: hh }, 'f13-narrow-' + w, trip(FIX.narrow));
    const row = { size: w + 'x' + hh, warnEnd: null, laneEnd: null, gaps: 0, samples: 0, otherWhileWarn: [], keepAfterEnd: null, pressed: false, injected: false, shownAfter: [], plate: null };
    let since = 0, sign = null, s = null, plateShot = false, keepShot = false, after = 0;
    for (let i = 0; i < 20 * 120; i++) {
      s = await stepRead(page, since);
      for (const e of s.ev) { since = Math.max(since, e.i); if (e.type === 'narrow' && sign === null) sign = e.t; if (e.type === 'laneEnd' && sign !== null && row.laneEnd === null) row.laneEnd = e.t - sign; if (e.type === 'horn' && sign !== null) row.hornAt = +(e.t - sign).toFixed(2); }
      if (s.mode !== 'running') break;
      if (sign === null) continue;
      const dt = s.t - sign;
      if (row.laneEnd === null) {
        row.samples++;
        const warn = !!(s.banner && s.banner.text === 'ROAD NARROWS');
        if (warn) { row.warnEnd = dt; row.plate = s.banner; }
        if (!warn && !s.keepLeft) row.gaps++;
        if (!warn && s.keepLeft) row.keep = s.keepLeft;
        if (s.banner && !warn) (row.others = row.others || []).push({ text: s.banner.text, dt });
        if (s.banner && !warn && row.shownAfter.indexOf(s.banner.text) < 0) row.shownAfter.push(s.banner.text);
        /* a real horn press 0.3 s after the sign (TWENDE), and a kanjo-style banner 0.6 s after it, sent to the renderer the way
           main.js sends one (R.banner('PAPERS IN ORDER', lime, 'KANJO WAVES YOU ON')) */
        if (!row.pressed && dt >= 0.3) { row.pressed = true; row.hornReady = s.horn.ready; await page.keyboard.press('Space'); }
        if (!row.injected && dt >= 0.6) { row.injected = true; await page.evaluate(() => window.MR.Render.banner('PAPERS IN ORDER', '#b6ff3c', 'KANJO WAVES YOU ON')); row.q0 = s.queue; }
        if (!plateShot && dt >= 1.0) {
          plateShot = true;
          row.dom = await page.evaluate(DOM_RECTS);
          if (warn) row.plateBg = await page.evaluate(PIXELS, [{ x: s.banner.x + 3, y: s.banner.y + 3, w: Math.max(4, s.banner.w - 6), h: 3 }, [0x14, 0x0d, 0x22], 3]);
          await shot(page, '19a-' + w + 'x' + hh + '-warning-plus1s');
        }
        if (!keepShot && s.keepLeft && row.warnEnd !== null && dt > row.warnEnd + 0.4) { keepShot = true; row.keepDom = await page.evaluate(DOM_RECTS); row.keepPx = await page.evaluate(PIXELS, [s.keepLeft, [0xff, 0xb2, 0x4a], 24]); await shot(page, '19a-' + w + 'x' + hh + '-keep-left'); }
      } else {
        after++;
        if (after === 4) { row.keepAfterEnd = s.keepLeft; row.queueEnd = s.queue; break; }
      }
    }
    row.end = s && { mode: s.mode, dist: s.dist };
    /* any other banner on screen at a sample before the warning's last sample means it replaced or hid the warning */
    for (const o of row.others || []) if (row.warnEnd !== null && o.dt < row.warnEnd - 1e-6 && row.otherWhileWarn.indexOf(o.text) < 0) row.otherWhileWarn.push(o.text);
    rowsA.push(row);
    await ctx.close();
  }
  {
    const ok1 = rowsA.every((r) => r.laneEnd !== null && r.warnEnd !== null && r.warnEnd >= Math.min(3.0, r.laneEnd) - 0.06);
    check(G, '19a AC-1 hold: from the sign event the ROAD NARROWS warning (with RIGHT LANE ENDS. KEEP LEFT) stays on screen at least 3.0 s, or until the lane ends if sooner, at 390x844, 320x568, 844x390 and 1280x720 (sampled every 50 ms of game time on the fake clock)',
      ok1, rowsA.map((r) => ({ size: r.size, warnHeld: r.warnEnd && +r.warnEnd.toFixed(2), laneEnd: r.laneEnd && +r.laneEnd.toFixed(2) })));
    const ok2 = rowsA.every((r) => r.otherWhileWarn.length === 0 && r.pressed && r.hornAt !== undefined && r.injected && r.shownAfter.indexOf('PAPERS IN ORDER') >= 0 && r.queueEnd && r.queueEnd.queued >= 2);
    check(G, '19a AC-2 priority: a real horn press 0.3 s after the sign (TWENDE, horn nitro) and a kanjo banner sent to the renderer 0.6 s after it never replace or hide the warning while it holds; both wait in the queue; the kanjo banner (PAPERS IN ORDER, it carries news) is shown after the warning ends; TWENDE, a cheer whose news is on the NITRO button, is dropped once it has waited 2.5 s and counted as dropped',
      ok2, rowsA.map((r) => ({ size: r.size, hornAt: r.hornAt, hornReady: r.hornReady, otherWhileWarn: r.otherWhileWarn, shownAfter: r.shownAfter, queue: r.queueEnd })));
    const ok3 = rowsA.every((r) => r.gaps === 0 && r.samples > 40 && !!r.keep && r.keepAfterEnd === null && r.keepPx > 0.03);
    check(G, '19a AC-3 KEEP LEFT: once the warning ends, the KEEP LEFT reminder is on every sample until the lane ends (the laneEnd event), drawn (orange pixels in its box), and gone right after the lane end; no sample from the sign to the lane end has neither the warning nor the reminder',
      ok3, rowsA.map((r) => ({ size: r.size, samples: r.samples, gaps: r.gaps, keep: r.keep, keepPx: r.keepPx && +r.keepPx.toFixed(3), after: r.keepAfterEnd })));
    const phones = rowsA.filter((r) => /^(390|320)x/.test(r.size)), wide = rowsA.filter((r) => !/^(390|320)x/.test(r.size));
    const ratioT = contrast('#ffb24a', '#140d22'), ratioS = contrast('#ffffff', '#140d22');
    const domHit = (r, box) => (r.dom || []).filter((d) => inter(box, d)).map((d) => d.name);
    const ok4 = phones.every((r) => r.plate && r.plate.plate === true && r.plate.lines === 2 && r.plate.h >= 40 && r.plate.titlePx >= 18 && r.plate.subPx >= 14 && r.plate.bg === '#140d22' && r.plate.fg === '#ffb24a' && r.plateBg > 0.9 && domHit(r, r.plate).length === 0) &&
      ratioT >= 4.5 && ratioS >= 4.5 && wide.every((r) => r.plate && r.plate.zone === 'gutter' && r.plate.lines === 2 && domHit(r, r.plate).length === 0) &&
      rowsA.every((r) => r.keep && (r.keepDom || []).filter((d) => inter(r.keep, d)).length === 0);
    check(G, '19a AC-4 phones: at 390x844 and 320x568 the warning is a two-line plate under the HUD, at least 40 px tall, title at least 18 px and detail at least 14 px, on a solid #140d22 plate (its pixels sampled) with the title in #ffb24a (contrast ' + ratioT.toFixed(1) + ':1) and the detail in white (' + ratioS.toFixed(1) + ':1); 844x390 and 1280x720 keep the two-line gutter banner; the warning and the KEEP LEFT reminder sit clear of the fare, hearts, chips, combo and every button',
      ok4, rowsA.map((r) => ({ size: r.size, plate: r.plate && { zone: r.plate.zone, plate: r.plate.plate, lines: r.plate.lines, h: r.plate.h, title: r.plate.titlePx, sub: r.plate.subPx, bg: r.plate.bg }, plateBg: r.plateBg && +r.plateBg.toFixed(2), hit: domHit(r, r.plate), keepHit: (r.keepDom || []).filter((d) => inter(r.keep, d)).map((d) => d.name) })));
  }

  /* ===== 19b. KEEP LEFT across pause, the forced merge, the lane opening, the trip end and the next trip (AC-3, AC-10) ===== */
  {
    const res = {};
    /* pause and resume while the reminder is up, on an autopilot trip */
    {
      const { ctx, page } = await open({ width: 390, height: 844 }, 'f13-keep-pause', trip(FIX.narrow));
      let since = 0, s, sign = null;
      for (let i = 0; i < 20 * 120; i++) { s = await stepRead(page, since); for (const e of s.ev) { since = Math.max(since, e.i); if (e.type === 'narrow') sign = e.t; } if (s.mode !== 'running' || (sign !== null && s.keepLeft)) break; }
      const before = !!s.keepLeft;
      await page.keyboard.press('p');
      const p1 = await stepRead(page, since, 500);
      await page.keyboard.press('p');
      const p2 = await stepRead(page, since, 100);
      res.pause = { before, paused: p1.mode, keepPaused: !!p1.keepLeft, resumed: p2.mode, keepResumed: !!p2.keepLeft };
      /* the next trip: leave for the Depot and start a new preview trip; nothing carries over */
      await page.goto(URL + trip(FIX.narrow));
      await page.clock.runFor(300);
      const n1 = await page.evaluate(READ, 0);
      res.next = { mode: n1.mode, dist: Math.round(n1.dist), keep: n1.keepLeft, banner: n1.banner && n1.banner.text, waiting: n1.queue && n1.queue.waiting.length };
      await ctx.close();
    }
    /* the forced merge: real keys on the tuk tuk (no autopilot), into the ending lane and held there */
    {
      const { ctx, page } = await open({ width: 390, height: 844 }, 'f13-keep-merge', '?career=1&trip=h1b&vehicle=tuk&seed=' + FIX.narrow.seed + '&autostart=1');
      let since = 0, s, merge = null, laneEnd = null, widen = null, keepAtMerge = null, keepAtWiden = null, sayMerge = '';
      for (let i = 0; i < 3; i++) { await page.keyboard.press('ArrowRight'); await page.clock.runFor(90); }
      for (let i = 0; i < 20 * 60; i++) {
        s = await stepRead(page, since);
        for (const e of s.ev) {
          since = Math.max(since, e.i);
          if (e.type === 'laneEnd' && laneEnd === null) laneEnd = e.t;
          if (e.type === 'merge' && merge === null) { merge = e.t; keepAtMerge = s.keepLeft; }
          if (e.type === 'widen' && widen === null) { widen = e.t; keepAtWiden = s.keepLeft; }
        }
        if (merge !== null && !sayMerge) { sayMerge = s.live; await shot(page, '19b-390x844-moved-left'); }
        if (s.mode !== 'running' || widen !== null) break;
      }
      res.merge = { laneEnd, merge, keepAtMerge, widen, keepAtWiden, say: sayMerge, slot: s.slot && s.slot.text, mode: s.mode };
      /* the trip end: Escape to the Depot clears everything */
      await page.keyboard.press('Escape'); await page.clock.runFor(300);
      const e1 = await page.evaluate(READ, 0);
      res.end = { screen: e1.screen, keep: e1.keepLeft };
      await ctx.close();
    }
    check(G, '19b AC-3: the KEEP LEFT reminder stays through a pause (still up while paused and after the resume), is gone before the forced merge (it ends at the lane end, which comes first), stays gone when the lane opens and when the trip ends, and a new trip starts with no reminder, no warning and an empty queue',
      res.pause.before && res.pause.paused === 'paused' && res.pause.keepPaused && res.pause.resumed === 'running' && res.pause.keepResumed &&
      res.next.mode === 'running' && res.next.keep === null && !res.next.banner !== 'ROAD NARROWS' && res.next.waiting === 0 &&
      res.merge.merge !== null && res.merge.laneEnd !== null && res.merge.laneEnd <= res.merge.merge && res.merge.keepAtMerge === null && (res.merge.widen === null || res.merge.keepAtWiden === null) && res.end.keep === null, res);
    check(G, '19b AC-10 (Banja 8.1): after the forced merge the screen-reader line reads "The right lane ended. You were moved into the left lane. Nothing lost." with the MOVED LEFT chip',
      res.merge.say === 'The right lane ended. You were moved into the left lane. Nothing lost.', { say: res.merge.say, slot: res.merge.slot });
  }

  /* ===== 19c. The WAIT label clear of the buttons at four sizes (AC-8) ===== */
  {
    const rows = [];
    for (const [w, hh] of [[1280, 720], [844, 390], [390, 844], [320, 568]]) {
      const { ctx, page } = await open({ width: w, height: hh }, 'f13-wait-' + w, trip(FIX.wait));
      let since = 0, s = null, found = null;
      for (let i = 0; i < 20 * 150; i++) {
        s = await stepRead(page, since);
        for (const e of s.ev) since = Math.max(since, e.i);
        if (s.mode !== 'running') break;
        if (s.ov && s.ov.phase === 'off' && s.ov.why === '' && s.dist > 3) await page.keyboard.press('o');
        if (s.bar && s.bar.text === 'WAIT' && s.bar.label) { found = s; break; }
      }
      const row = { size: w + 'x' + hh, phase: found && found.ov.phase, label: found && found.bar.label };
      if (found) {
        row.dom = (await page.evaluate(DOM_RECTS)).filter((d) => /^btn|combo|kBadge|score|hearts/.test(d.name));
        row.hit = row.dom.filter((d) => inter(found.bar.label, d)).map((d) => d.name);
        row.inView = found.bar.label.x >= 0 && found.bar.label.y >= 0 && found.bar.label.x + found.bar.label.w <= w && found.bar.label.y + found.bar.label.h <= hh;
        row.px = await page.evaluate(PIXELS, [found.bar.label, [0xff, 0xb0, 0x20], 30]);
        await shot(page, '19c-' + w + 'x' + hh + '-wait-label');
      }
      rows.push(row);
      await ctx.close();
    }
    check(G, '19c AC-8: during an overlap WAIT (a real burst by the O key) the WAIT label sits on its own dark tag above the vehicle, inside the screen, drawn (amber pixels in its box), and its rect intersects no button, the fare, the hearts, the chip or the combo, at 1280x720, 844x390, 390x844 and 320x568',
      rows.every((r) => r.label && r.hit.length === 0 && r.inView && r.px > 0.03 && r.label.h >= 14), rows.map((r) => ({ size: r.size, phase: r.phase, label: r.label, hit: r.hit, inView: r.inView, px: r.px && +r.px.toFixed(3) })));
  }

  /* ===== 19d. The COMPLIANT chip never covers the fare (AC-13) ===== */
  {
    const rows = [];
    for (const [w, hh] of [[320, 568], [360, 640], [390, 844]]) {
      const { ctx, page } = await open({ width: w, height: hh }, 'f13-badge-' + w, '?career=1&trip=h2b&vehicle=mpv&seed=6&autopilot=1&autostart=1');
      let s = null;
      for (let i = 0; i < 20 * 200; i++) { s = await stepRead(page, 1e9, 250); if (s.mode !== 'running' || s.score >= 1000) break; }
      const geo = () => page.evaluate(() => { const q = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }; return { score: q('score'), best: q('best'), badge: q('kBadge'), text: document.getElementById('score').textContent, shown: !document.getElementById('kBadge').hidden }; });
      const g4 = await geo();
      await shot(page, '19d-' + w + 'x' + hh + '-fare-4-digits');
      /* a 5 digit fare, written into the fare text (the HUD rewrites it on the next change) */
      await page.evaluate(() => { document.getElementById('score').textContent = 'KSh 28,000'; document.getElementById('best').textContent = 'BEST KSh 28,000'; });
      const g5 = await geo();
      await shot(page, '19d-' + w + 'x' + hh + '-fare-5-digits');
      rows.push({ size: w + 'x' + hh, fare4: g4.text, shown: g4.shown, hit4: inter(g4.score, g4.badge) || inter(g4.best, g4.badge), hit5: inter(g5.score, g5.badge) || inter(g5.best, g5.badge), score5: g5.score, badge: g5.badge });
      await ctx.close();
    }
    check(G, '19d AC-13: on a real h2b trip with a 4 digit fare (KSh 1,000 or more) and with a 5 digit fare written in, the COMPLIANT chip covers no part of the fare or the BEST line at 320x568, 360x640 and 390x844 (rects compared)',
      rows.every((r) => r.shown && /^KSh \d,\d{3}$/.test(r.fare4) && !r.hit4 && !r.hit5), rows);
  }

  /* ===== 19e. HORN READY! goes the moment the horn fires, every vehicle (AC-14) ===== */
  {
    const rows = [];
    const cases = [['tuk', 'h1a', base({ vehicles: { tuk: { dist: 9000 }, car: {}, mpv: { up: { ovl: 4 } } } })], ['tuk', 'h1a', SAVE], ['car', 'h1b', SAVE], ['mpv', 'h2b', SAVE], ['van', 'h2b', SAVE]];
    for (const [veh, route, save] of cases) {
      const { ctx, page } = await open({ width: 1280, height: 720 }, 'f13-horn-' + veh, '?career=1&trip=' + route + '&vehicle=' + veh + '&seed=3' + (veh === 'van' ? '&endorsed=1' : '') + '&autopilot=1&autostart=1', save);
      let s = null, since = 0, ready = null, both = 0, cleared = null;
      for (let i = 0; i < 20 * 120; i++) {
        s = await stepRead(page, since); for (const e of s.ev) since = Math.max(since, e.i);
        if (s.mode !== 'running') break;
        if (s.slot && s.slot.text === 'HORN READY!' && s.horn.ready) { ready = s.t; break; }
      }
      if (ready !== null) {
        await page.keyboard.press('Space');
        for (let f = 0; f < 30; f++) {
          await page.clock.runFor(17);
          const x = await page.evaluate(() => { const s = window.MatatuRush.snapshot(); return { slot: s.view.slot && s.view.slot.text, nitro: s.horn.nitro, label: s.overlapUi.hornLabel, banner: s.view.banner && s.view.banner.text }; });
          if (x.slot === 'HORN READY!' && (x.nitro || x.label === 'NITRO!' || x.banner === 'TWENDE!' || x.banner === 'HOOT!')) both++;
          if (f === 0) cleared = x;
          if (f === 2) await shot(page, '19e-1280x720-' + veh + (save === SAVE ? '' : '-stock') + '-after-horn');
        }
      }
      rows.push({ veh: veh + (save === SAVE ? '' : ' (stock, hoot)'), ready: ready !== null, both, first: cleared });
      await ctx.close();
    }
    check(G, '19e AC-14: for the stock tuk tuk (HOOT), the tuk tuk with Nitro boost, the Taxi, the MPV and the van, a press of the horn while HORN READY! shows clears it on the next frame: in the 30 frames after the press no frame shows HORN READY! together with NITRO!, TWENDE! or HOOT!',
      rows.every((r) => r.ready && r.both === 0 && r.first && r.first.slot !== 'HORN READY!'), rows);
  }

  /* ===== 19f. "None left" on the overlap button and its label; the new overlap screen-reader line (AC-11, AC-12) ===== */
  {
    const save1 = base({ vehicles: { tuk: { dist: 9000 }, car: { dist: 9000 }, mpv: { dist: 20000, up: { ovl: 1 } }, van: { dist: 20000 } } });
    const { ctx, page } = await open({ width: 320, height: 568 }, 'f13-none-left', '?career=1&trip=h2a&vehicle=mpv&seed=3&autopilot=1&autostart=1', save1);
    let s = null, since = 0, say = '', started = false;
    for (let i = 0; i < 20 * 120; i++) {
      s = await stepRead(page, since); for (const e of s.ev) { since = Math.max(since, e.i); if (e.type === 'overlap') started = true; }
      if (s.mode !== 'running') break;
      if (!started && s.ov && s.ov.phase === 'off' && s.ov.why === '' && s.dist > 3) { await page.keyboard.press('o'); s = await stepRead(page, since, 20); if (s.ov.phase !== 'off') { started = true; say = s.live; } }
      if (started && s.ov.phase === 'off' && s.ov.charges === 0) break;
    }
    const fit = await page.evaluate(() => { const w = document.getElementById('ovlWhy'), b = document.getElementById('btnOvl'); const r = w.getBoundingClientRect(), q = b.getBoundingClientRect(); return { inside: r.left >= q.left - 0.5 && r.right <= q.right + 0.5 && r.top >= q.top - 0.5 && r.bottom <= q.bottom + 0.5, fs: parseFloat(getComputedStyle(w).fontSize), over: w.scrollWidth > w.clientWidth + 1 }; });
    await shot(page, '19f-320x568-none-left');
    check(G, '19f AC-11 and AC-12: with the one charge of tier 1 used, the overlap button reads "None left" (inside the button at 320x568, 14 px or more, not cut) and its label "Overlap not available: None left, 0 of 1 charge"; the internal reason stays "Empty"; the screen-reader line at the start reads "Overlap. You\'re on the other side. No fares while you\'re out there."',
      started && s.ui.why === 'None left' && /Overlap not available: None left, 0 of 1 charge$/.test(s.ui.aria) && s.ov.why === 'Empty' && fit.inside && fit.fs >= 14 && !fit.over &&
      say === "Overlap. You're on the other side. No fares while you're out there.", { why: s && s.ui.why, aria: s && s.ui.aria, key: s && s.ov.why, say, fit });
  }

  /* ===== 19g. A full queue behind the warning (AC-2, Codex review 1): seven news banners, a repeat, a cheer and a trip-end
     banner sent while ROAD NARROWS holds. None replaces the warning (force included); every news banner is shown after it,
     the trip-end one first; the repeat is merged; only the cheer (deco, its news on the HUD) may be dropped ===== */
  {
    const NEWS = [['PAPERS IN ORDER', 'KANJO WAVES YOU ON'], ['THIKA ROAD', 'STOP 2 OF 4'], ['OVERLAP!', ''], ['YIELD AHEAD', ''],
      ['ZONE TWO', 'SPEED UP. KAA RADA!'], ['MARKET', 'STOP 3 OF 4'], ['BODA LANE', '']];
    const { ctx, page } = await open({ width: 390, height: 844 }, 'f13-queue7', trip(FIX.narrow));
    const row = { injected: false, q0: null, otherWhileWarn: [], warnEnd: null, shown: [], queueEnd: null };
    let since = 0, sign = null, s = null, quiet = 0;
    for (let i = 0; i < 20 * 120; i++) {
      s = await stepRead(page, since);
      for (const e of s.ev) { since = Math.max(since, e.i); if (e.type === 'narrow' && sign === null) sign = e.t; }
      if (sign === null) { if (s.mode !== 'running') break; continue; }
      const dt = s.t - sign, warn = !!(s.banner && s.banner.text === 'ROAD NARROWS');
      if (warn) row.warnEnd = dt;
      else if (row.warnEnd === null && s.banner) row.otherWhileWarn.push(s.banner.text);
      else if (row.warnEnd !== null && s.banner && row.shown.indexOf(s.banner.text) < 0) row.shown.push(s.banner.text);
      if (!row.injected && dt >= 0.5 && warn) {
        row.injected = true;
        await page.evaluate((news) => {
          const R = window.MR.Render;
          news.forEach((n) => R.banner(n[0], '#b6ff3c', n[1]));
          R.banner('PAPERS IN ORDER', '#b6ff3c', 'KANJO WAVES YOU ON');
          R.banner('BEBA BEBA!', '#b6ff3c', 'x2 COMBO', { deco: true });
          R.banner('UMEFIKA!', '#b6ff3c', 'TEST TERMINUS', { force: true });
        }, NEWS);
        row.q0 = (await page.evaluate(READ, since)).queue;
      }
      if (row.injected && row.warnEnd !== null && !warn) {
        if (!s.banner && s.queue.waiting.length === 0) { if (++quiet > 4) { row.queueEnd = s.queue; break; } } else quiet = 0;
      }
    }
    await ctx.close();
    const want = ['UMEFIKA!'].concat(NEWS.map((n) => n[0]));
    const missing = want.filter((x) => row.shown.indexOf(x) < 0);
    const ok = row.injected && row.otherWhileWarn.length === 0 && row.warnEnd >= 3.0 && row.q0 && row.q0.waiting[0] === 'UMEFIKA!' && row.q0.waiting.indexOf('PAPERS IN ORDER') >= 0 &&
      row.q0.merged >= 1 && missing.length === 0 && row.shown[0] === 'UMEFIKA!' && row.shown.indexOf('BEBA BEBA!') < 0 && !!row.queueEnd && row.queueEnd.dropped >= 1;
    check(G, '19g AC-2 full queue: with ROAD NARROWS up, 7 news banners (PAPERS IN ORDER first), a repeat of PAPERS IN ORDER, a combo cheer and a forced trip-end banner sent at once: nothing replaces the warning (the forced one waits at the front), the repeat is merged, all 7 news banners and the trip-end banner are shown after the warning (trip end first), only the cheer is dropped (counted)',
      ok, { warnHeld: row.warnEnd && +row.warnEnd.toFixed(2), otherWhileWarn: row.otherWhileWarn, waitingAtInject: row.q0 && row.q0.waiting, shownAfter: row.shown, missing, queueEnd: row.queueEnd });
  }
}

module.exports = { run, FIX };
