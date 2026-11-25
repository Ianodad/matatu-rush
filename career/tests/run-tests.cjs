#!/usr/bin/env node
/* Matatu Rush: end to end browser verification (Playwright + system Chrome, file:// only).
   Everything is driven through real keyboard / touch events. State is only ever READ, through
   window.MatatuRush.snapshot() and .events(). Nothing is injected into the game.

   Run:  node tests/run-tests.cjs
   Env:  PLAYWRIGHT_PATH=/path/to/node_modules/playwright  (optional)
         HEADED=1 (optional, watch it run) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'out');
const SHOTS = path.join(OUT, 'screenshots');
const URL = 'file://' + path.join(ROOT, 'index.html');
fs.mkdirSync(SHOTS, { recursive: true });

function loadPlaywright() {
  const cands = [process.env.PLAYWRIGHT_PATH, 'playwright', path.join(ROOT, 'node_modules', 'playwright'),
    '/home/box/claude-kits/vendor/herk-edit-kit/node_modules/playwright'].filter(Boolean);
  for (const c of cands) { try { return { pw: require(c), from: c }; } catch (e) { /* next */ } }
  console.error('Playwright not found. Set PLAYWRIGHT_PATH or run: npm i -D playwright (inside tests/)');
  process.exit(2);
}

const results = [];
const problems = { consoleErrors: [], consoleWarnings: [], pageErrors: [], failedRequests: [], nonFileRequests: [] };
let pagesWatched = 0, requestsSeen = 0;

function check(group, name, ok, detail) {
  results.push({ group, name, ok: !!ok, detail: detail === undefined ? '' : (typeof detail === 'string' ? detail : JSON.stringify(detail)) });
  console.log((ok ? '  PASS ' : '  FAIL ') + '[' + group + '] ' + name + (detail !== undefined ? '  -> ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''));
}
/* ---------- freeze-tolerant time (phase 6 harness fix, revised after the Codex review) ----------
   Root cause of the recurring "timeout waiting for ... game over" crashes: the game advances its simulation by frame time
   capped at 0.1 s a frame (js/main.js frame()), so when the machine freezes for a while (a paused VM or container: the
   wall clock jumps forward, nothing ran) the simulation gains at most 0.1 s, while every wait in this harness counted the
   whole jump against its budget. A 4 minute freeze used up any 3 s, 30 s or 160 s wait in one step, and drive() gave its
   run back still running, so the next short wait for the game over screen crashed the suite.

   The fix is to count only time in which the machine actually ran, and to learn that from one independent observer:
   a heartbeat timer in this process, due every HB ms. When the machine is frozen the heartbeat cannot fire, so a gap of
   more than STALL_GAP ms between two beats is a freeze, and its length (less the one beat that was due) is taken off the
   clock. Nothing else is ever taken off: a screenshot, a browser call or a callback that is simply slow leaves the
   heartbeat beating, so it costs its full time. activeNow() is wall time less the freezes seen so far, and less the one
   in progress if the heartbeat is overdue right now (so a look taken just after a freeze, before the next beat, is
   already right). Budgets keep their old values; they are budgets of running time. There are no retries.
   Limit, stated plainly: the heartbeat lives on this process's event loop, so synchronous work here that blocks it for
   more than STALL_GAP ms looks like a freeze. Nothing in the browser sections does that (they are awaits and short
   file writes); the long synchronous Node sections run before the heartbeat starts. */
const HB = 100, STALL_GAP = 1000;
const stalls = { count: 0, ms: 0, longest: 0 };
let hbLast = 0, hbTimer = null, frozenMs = 0;
function startHeartbeat() {
  if (hbTimer) return;
  hbLast = Date.now();
  hbTimer = setInterval(() => {
    const now = Date.now(), d = now - hbLast; hbLast = now;
    if (d > STALL_GAP) { frozenMs += d - HB; stalls.count++; stalls.ms += d - HB; stalls.longest = Math.max(stalls.longest, d - HB); }
  }, HB);
  hbTimer.unref();
}
/* running time in ms: wall time less every freeze the heartbeat has seen, and less one it is about to see */
function activeNow() {
  const now = Date.now(), overdue = hbTimer ? now - hbLast : 0;
  return now - frozenMs - (overdue > STALL_GAP ? overdue - HB : 0);
}
/* a stopwatch of running time: tick() is the running time since it was made */
function activeClock() {
  const c = { a0: activeNow(), wall0: Date.now() };
  c.tick = () => Math.max(0, activeNow() - c.a0);
  return c;
}
const rawSleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* sleep(ms) = ms of running time: after a freeze it keeps waiting, so the page really had that long to run */
async function sleep(ms) {
  const c = activeClock();
  for (;;) { const left = ms - c.tick(); if (left <= 0) return; await rawSleep(Math.min(100, Math.max(1, left))); }
}
/* Playwright's own timeouts are wall-clock and inside Playwright, so one freeze can use up a 30 s action timeout while
   nothing ran. Each page call below is therefore made once, with Playwright's timer off (timeout 0), and its budget (the
   caller's timeout, or Playwright's default 30 s) is enforced here on the running-time clock. The call is never repeated,
   so nothing depends on an action being safe to repeat, and no budget is ever renewed: a call that has had its budget of
   running time fails with a TimeoutError exactly as before. OPT is the index of the options argument of each method. */
const PW_DEFAULT_TIMEOUT = 30000;
const OPT = { click: 1, tap: 1, hover: 1, focus: 1, waitForSelector: 1, waitForFunction: 2, goto: 1, reload: 0, selectOption: 2, screenshot: 0, getAttribute: 2, textContent: 1 };
function activeBudget(target, name, optIndex) {
  const orig = target[name].bind(target);
  target[name] = function () {
    const args = Array.prototype.slice.call(arguments);
    while (args.length <= optIndex) args.push(undefined);
    const opts = Object.assign({}, args[optIndex] || {});
    const budget = typeof opts.timeout === 'number' ? opts.timeout : PW_DEFAULT_TIMEOUT;
    opts.timeout = 0;
    args[optIndex] = opts;
    const call = orig.apply(null, args);
    if (!(budget > 0)) return call;                      /* the caller asked for no timeout */
    const c = activeClock();
    let done = false;
    const guard = (async () => {
      while (!done) {
        if (c.tick() >= budget) {
          const e = new Error('page.' + name + ': Timeout ' + budget + 'ms of running time exceeded (' + String(typeof args[0] === 'string' ? args[0] : name).slice(0, 80) + '; wall ' + (Date.now() - c.wall0) + ' ms)');
          e.name = 'TimeoutError';
          throw e;
        }
        await rawSleep(Math.min(50, Math.max(5, budget - c.tick())));
      }
    })();
    call.then(() => { done = true; }, () => { done = true; });
    guard.catch(() => {});
    return Promise.race([call, guard.then(() => call)]);
  };
}
/* self-checks of the clock, run once before the browser sections (the heartbeat must be running) */
async function harnessChecks() {
  /* A real freeze of this machine can land inside either measurement; then the measurement (not a game check) is taken
     again, up to five times. */
  let slow = 0, healthy = false, tries = 0;
  /* two healthy slow operations of 1,200 ms each: the heartbeat keeps beating, so they cost their full time */
  for (; tries < 5 && !healthy; tries++) {
    const a = activeClock(), seen = stalls.count;
    await rawSleep(1200); await rawSleep(1200);
    slow = a.tick(); healthy = stalls.count === seen;
  }
  check('harness', 'a slow but healthy awaited operation keeps its full cost on the running-time clock (two waits of 1,200 ms count as at least 2,350 ms, and no freeze is recorded)', healthy && slow >= 2350 && slow < 3500, { ms: Math.round(slow), tries });
  /* a freeze, as this process can make one: the event loop held for 1,600 ms, so the heartbeat cannot beat. A real
     freeze of the machine may join it; the sums below hold either way. */
  let justAfter = 0, later = 0, wall = 0, off = 0, one = false;
  for (tries = 0; tries < 5 && !one; tries++) {
    const b = activeClock(), seen = stalls.count, ms0 = frozenMs, w0 = Date.now();
    while (Date.now() - w0 < 1600) { /* hold the event loop */ }
    justAfter = b.tick();
    await rawSleep(300);
    later = b.tick(); wall = Date.now() - w0; off = frozenMs - ms0;
    /* taken again only if another freeze is in progress at this very moment (the heartbeat is overdue), or two landed */
    one = stalls.count === seen + 1 && Date.now() - hbLast <= STALL_GAP;
  }
  check('harness', 'a gap in the heartbeat (nothing ran for 1,600 ms) is taken off the clock: already on the first look after it (under 400 ms shown), the whole hold (at least 1,400 ms), and once only (running time equals wall time less the one recorded gap)', one && justAfter < 400 && off >= 1400 && Math.abs(wall - off - later) <= 5, { justAfter: Math.round(justAfter), later: Math.round(later), wall, off, tries });
  /* a page call that never settles fails after its own budget of running time, is called once, and Playwright's timer is off */
  let calls = 0, sawTimeout = null;
  const fake = { waitForSelector(sel, o) { calls++; sawTimeout = o && o.timeout; return new Promise(() => {}); }, click(sel, o) { calls++; return Promise.resolve('clicked'); } };
  activeBudget(fake, 'waitForSelector', 1); activeBudget(fake, 'click', 1);
  const c = activeClock();
  let err = null;
  try { await fake.waitForSelector('#never', { timeout: 400 }); } catch (e) { err = e; }
  const took = c.tick(), ok = await fake.click('#x');
  check('harness', 'a page call is made once with its budget counted in running time: one that never settles fails with a TimeoutError after its 400 ms and is not tried again; one that settles returns its value', !!err && err.name === 'TimeoutError' && took >= 380 && took < 1500 && calls === 2 && sawTimeout === 0 && ok === 'clicked', { took: Math.round(took), calls, name: err && err.name });
}

function watch(page, label) {
  pagesWatched++;
  for (const m of Object.keys(OPT)) activeBudget(page, m, OPT[m]);
  page.on('console', (m) => {
    if (m.type() === 'error') problems.consoleErrors.push({ page: label, text: m.text() });
    if (m.type() === 'warning') problems.consoleWarnings.push({ page: label, text: m.text() });
  });
  page.on('pageerror', (e) => problems.pageErrors.push({ page: label, text: String(e && e.message || e) }));
  page.on('requestfailed', (r) => problems.failedRequests.push({ page: label, url: r.url() }));
  page.on('request', (r) => {
    requestsSeen++;
    const u = r.url();
    if (!(u.startsWith('file://') || u.startsWith('data:') || u.startsWith('blob:') || u === 'about:blank')) problems.nonFileRequests.push({ page: label, url: u });
  });
}

const read = (page, since) => page.evaluate((n) => ({ s: window.MatatuRush.snapshot(), e: window.MatatuRush.events(n) }), since || 0);
const snap = async (page) => (await read(page, 1e9)).s;

async function waitFor(page, pred, timeout, label) {
  const c = activeClock();
  let s;
  while (c.tick() < timeout) {
    s = await snap(page);
    if (pred(s)) return s;
    await sleep(30);
  }
  /* say why: is the page visible and focused, are frames still being drawn, did the simulation move in the last half second */
  let why = '';
  try {
    why = await page.evaluate(() => new Promise((res) => {
      let n = 0; const t0 = window.MatatuRush.snapshot().tick;
      const f = () => { n++; requestAnimationFrame(f); }; requestAnimationFrame(f);
      setTimeout(() => res('; page ' + document.visibilityState + (document.hasFocus() ? ', focused' : ', not focused') + ', ' + n + ' frames and ' + (window.MatatuRush.snapshot().tick - t0) + ' ticks in 500 ms, screen ' + window.MatatuRush.snapshot().screen), 500);
    }));
  } catch (e) { why = '; page not readable: ' + String(e && e.message || e).slice(0, 120); }
  throw new Error('timeout waiting for ' + label + ' (last mode ' + (s && s.mode) + ', tick ' + (s && s.tick) + why + ', budget ' + timeout + ' ms of running time, wall ' + (Date.now() - c.wall0) + ' ms)');
}

/* ---------- a test-side driver that only looks at the snapshot and presses real inputs ---------- */
const LEN = { pothole: 0.6, askari: 0.36, boda: 1.0 };
function covers(e, l) {
  if (e.type === 'askari') return l >= e.lane && l < e.lane + e.span;
  if (e.type === 'boda') return Math.abs(e.x - l) < 0.75 || e.lane === l || (e.signal && e.lane + e.signal === l);
  return e.lane === l;
}
function live(e) { return !e.hit && !e.gone && !e.crashed && !e.scatter; }
function decide(s, mode, want) {
  const cur = s.player.lane, T = [Infinity, Infinity, Infinity, Infinity], Rw = [0, 0, 0, 0];
  let target = null;
  if (mode === 'seek' && s.player.invuln <= 0 && !s.horn.nitro) {
    for (const e of s.entities) {
      if (!want.has(e.type) || !live(e) || e.d < 0.95 || e.d > 9) continue;
      if (!target || e.d < target.d) target = e;
    }
  }
  for (const e of s.entities) {
    if (e === target) continue;
    if (LEN[e.type] !== undefined && live(e)) {
      const half = (LEN[e.type] + 1.5) / 2;
      if (e.d < -half) continue;
      const rel = Math.max(0.5, s.speed - (e.v || 0));
      const t = Math.max(0, (e.d - half - 0.15) / rel);
      for (let l = 0; l < 4; l++) if (covers(e, l) && t < T[l]) T[l] = t;
    } else if ((e.type === 'stage' || e.type === 'repair') && !e.taken && e.d > 0.2 && e.d < 9) {
      Rw[e.lane] += (mode === 'seek' ? 0 : 30 - e.d * 2);
    }
  }
  if (target) {
    let tl = target.lane;
    if (target.type === 'askari') tl = Math.max(target.lane, Math.min(target.lane + target.span - 1, cur));
    if (target.type === 'boda') tl = Math.round(target.x);
    if (tl === cur) return 0;
    return tl > cur ? 1 : -1;
  }
  let best = cur, bv = -1e9;
  for (let l = 0; l < 4; l++) {
    const v = (T[l] > 1.7 ? 100 : T[l] * 55) + Rw[l] - Math.abs(l - cur) * 4;
    if (v > bv) { bv = v; best = l; }
  }
  if (best === cur) return 0;
  const dir = best > cur ? 1 : -1;
  if (s.horn.nitro || T[cur + dir] > 0.3 || T[cur + dir] >= T[cur]) return dir;
  return 0;
}

async function drive(page, opt) {
  const c = activeClock(), evs = [], seenTypes = new Set(), passed = new Set();
  let since = opt.since || 0, s = null;
  while (c.tick() < opt.ms) {
    const r = await read(page, since);
    s = r.s;
    for (const x of r.e) { evs.push(x); since = x.i; }
    for (const e of s.entities) {
      seenTypes.add(e.type);
      if (LEN[e.type] !== undefined && !e.hit && e.d < -1.3) passed.add(e.id);
    }
    if (opt.onTick) { const res = await opt.onTick(s, r.e, evs); if (res === 'stop') break; }
    if (s.mode !== 'running') break;
    const dir = decide(s, opt.mode || 'play', opt.want || new Set());
    if (dir) await opt.steer(dir);
    await sleep(22);
  }
  return { evs, s, seenTypes, passed, since };
}

const keySteer = (page) => (dir) => page.keyboard.press(dir < 0 ? 'ArrowLeft' : 'ArrowRight');

function validHitGeometry(ev) {
  const hw = ev.kind === 'askari' ? 0.96 : (ev.kind === 'boda' ? 0.25 : 0.28);
  const lat = Math.abs(ev.px - ev.entX) < hw + 0.3 - 0.08 + 0.02;
  const lon = Math.abs(ev.d) < (LEN[ev.kind] + 1.5) / 2 - 0.12 + 0.02;
  return lat && lon;
}

/* ---------- Node replay of the same simulation (cross-check for browser events) ---------- */
function nodeReplay(seed, maxTick) {
  const win = { location: { search: '' }, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} } };
  win.window = win;
  const ctx = vm.createContext(win);
  for (const f of ['js/core.js', 'js/game.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx);
  const g = win.MR.createGame();
  g.start(seed, true);
  while (g.mode === 'running' && g.tick < maxTick) g.step();
  return JSON.parse(JSON.stringify(g.log.filter((e) => e.tick <= maxTick)));
}

/* ---------- round 2 additions: short screens, banner placement, near-miss and repair ---------- */
const rectsOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

async function smallScreenChecks(browser) {
  const sizes = [[320, 568, true], [360, 640, true], [844, 390, true], [390, 844, true], [1280, 720, false]];
  for (const [w, h, touch] of sizes) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
    const page = await ctx.newPage(); watch(page, 'small-' + w + 'x' + h);
    await page.goto(URL + '?seed=7');
    await page.waitForFunction(() => !!window.MatatuRush);
    await fontsReady(page);
    await sleep(300);
    const fit = await page.evaluate(() => {
      const box = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height) }; };
      const inView = (b) => b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth;
      const st = box('btnStart'), demo = box('btnDemo'), mute = box('btnMute');
      return { scrollTop: document.getElementById('title').scrollTop, start: st, startIn: inView(st), demoIn: inView(demo), muteIn: inView(mute), startH: st.h, vh: innerHeight, sw: document.documentElement.scrollWidth, vw: innerWidth };
    });
    check('small', w + 'x' + h + ' title: Start fully on screen with no scrolling, at least 44 px tall, no sideways scroll',
      fit.scrollTop === 0 && fit.startIn && fit.startH >= 44 && fit.sw <= fit.vw, { startTop: fit.start.top, startBottom: fit.start.bottom, vh: fit.vh });
    if (h <= 640) check('small', w + 'x' + h + ' title: Watch demo and Sound buttons are also on screen without scrolling', fit.demoIn && fit.muteIn);
    if (w === 320 || w === 844) {
      await page.screenshot({ path: path.join(SHOTS, (w === 320 ? '08-title-320x568' : '09-title-844x390') + '.png') });
      /* start by a real tap at the un-scrolled position, then look at the opening banner */
      await page.touchscreen.tap((fit.start.left + fit.start.right) / 2, (fit.start.top + fit.start.bottom) / 2);
      const s = await waitFor(page, (x) => x.mode === 'running' && x.view.banner, 3000, 'banner ' + w);
      const v = s.view, b = v.banner, road = { x: v.roadX, y: v.hudBottom + 0.6 * v.unit, w: v.roadW, h: v.h };
      const lay = await page.evaluate(() => { const r = (id) => { const q = document.getElementById(id).getBoundingClientRect(); return q.top >= 0 && q.bottom <= innerHeight && q.left >= 0 && q.right <= innerWidth && q.width >= 44 && q.height >= 44; }; return r('btnLeft') && r('btnRight') && r('btnHorn') && r('btnPause'); });
      check('small', w + 'x' + h + ' play: a tap on the un-scrolled Start begins the run, controls on screen and at least 44 px', s.inputs !== undefined && lay, { zone: b.zone });
      check('banner', w + 'x' + h + ' banner (' + b.zone + ') stays out of the road ahead: no overlap with the road below the HUD strip',
        !rectsOverlap(b, road) && b.x >= 0 && b.x + b.w <= v.w && (b.zone === 'gutter' ? b.x + b.w <= v.roadX : b.h <= 0.9 * v.unit), { banner: b, roadX: v.roadX, hudBottom: v.hudBottom, unit: v.unit });
      await sleep(350);
      await page.screenshot({ path: path.join(SHOTS, (w === 320 ? '10-play-320x568' : '11-play-844x390') + '.png') });
    }
    await ctx.close();
  }
}

/* ---------- round 3 additions: popup overlap audit, font audit, layout, audio capture ---------- */
const fontsReady = (page) => page.evaluate(() => (document.fonts && document.fonts.ready) ? document.fonts.load('italic 900 20px "Barlow Condensed"').then(() => document.fonts.ready).then(() => true) : true);

function mkPopupAudit() { return { frames: 0, overlaps: [], both: 0, hornWithPickup: 0, slotSeen: 0, slotBad: [], hornInFloat: 0, floatOffRoad: 0, maxFloats: 0, copy: {} }; }
/* reads view.floats / view.slot / view.road / view.player from one snapshot; never writes anything */
function popupAudit(s, a) {
  const v = s.view, fl = v.floats || [];
  if (!fl.length && !v.slot) return null;
  a.frames++;
  a.maxFloats = Math.max(a.maxFloats, fl.length);
  const all = fl.map((f) => Object.assign({ kind: 'float' }, f)).concat(v.slot ? [Object.assign({ kind: 'slot' }, v.slot)] : []);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    if (rectsOverlap(all[i], all[j]) && a.overlaps.length < 8) a.overlaps.push({ t: s.time, a: all[i], b: all[j] });
  }
  const fare = fl.some((f) => /^\+KSh/.test(f.text)), beba = fl.some((f) => /^BEBA!/.test(f.text));
  if (fare && beba) a.both++;
  for (const f of fl) {
    if (/HORN/.test(f.text)) a.hornInFloat++;
    if (f.x < v.road.x - 0.5 || f.x + f.w > v.road.x + v.road.w + 0.5 || f.w <= 0 || f.h <= 0) a.floatOffRoad++;
  }
  let horn = false;
  if (v.slot) {
    a.slotSeen++; a.copy[v.slot.text] = (a.copy[v.slot.text] || 0) + 1;
    const sl = v.slot;
    const bad = rectsOverlap(sl, v.road) || rectsOverlap(sl, v.player) || sl.x < v.road.x + v.road.w || sl.x + sl.w > v.w || sl.y < 0 || sl.y + sl.h > v.h;
    if (bad && a.slotBad.length < 5) a.slotBad.push({ t: s.time, slot: sl, road: v.road, player: v.player });
    horn = /^HORN READY!?$/.test(sl.text);
    if (horn && (fare || beba)) a.hornWithPickup++;
  }
  return { fare, beba, horn };
}

/* runs in the page: every visible text node must be set at 14 px or more */
const FONT_AUDIT = () => {
  const bad = []; let n = 0, min = 1e9;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let t;
  while ((t = w.nextNode())) {
    if (!t.nodeValue.trim()) continue;
    const el = t.parentElement;
    if (!el || el.closest('.sr, noscript, script, style')) continue;
    if (!el.getClientRects().length) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    const fs = parseFloat(cs.fontSize); n++; if (fs < min) min = fs;
    if (fs < 14) bad.push({ text: t.nodeValue.trim().slice(0, 24), px: fs, on: el.id || el.className || el.tagName });
  }
  return { n, min, bad };
};
const fontAudit = (page) => page.evaluate(FONT_AUDIT);

/* Items 4 and 5 of the round 3 QC: text sizes, how-to-play never clipped, pause and mute off the
   right lane, a visible shop strip in portrait. Real clicks and keys only. */
async function layoutChecks(browser) {
  const sizes = [[320, 568, true, '20'], [844, 390, true, '30'], [390, 844, true, '40'], [1280, 720, false, '50']];
  for (const [w, h, touch, pre] of sizes) {
    const tag = w + 'x' + h;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
    const page = await ctx.newPage(); watch(page, 'layout-' + tag);
    await page.goto(URL + '?seed=7');
    await page.waitForFunction(() => !!window.MatatuRush);
    await fontsReady(page); await sleep(350);
    const clipInfo = (rootId, itemSel) => page.evaluate(([rootId, itemSel]) => {
      const root = document.getElementById(rootId);
      const items = Array.from(root.querySelectorAll(itemSel)).map((el) => { const r = el.getBoundingClientRect(); return { in: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5 && r.width > 0, clipped: el.scrollWidth > el.clientWidth + 1 || (/^(LI|BUTTON)$/.test(el.tagName) && el.scrollHeight > el.clientHeight + 1) }; });
      return { n: items.length, allIn: items.every((i) => i.in), noneClipped: items.every((i) => !i.clipped), scrolls: root.scrollHeight > root.clientHeight + 1, sideways: document.documentElement.scrollWidth > innerWidth };
    }, [rootId, itemSel]);
    const fam = await page.evaluate(() => ({ logo: getComputedStyle(document.querySelector('.l1')).fontFamily, body: getComputedStyle(document.body).fontFamily, barlow: document.fonts.check('italic 900 20px "Barlow Condensed"'), raj: document.fonts.check('700 16px "Rajdhani"'), loaded: Array.from(document.fonts).filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '') + ' ' + f.weight) }));
    if (pre === '50') check('fonts', 'bundled faces are loaded and in use: Barlow Condensed for display, Rajdhani for body', /^"?Barlow Condensed/.test(fam.logo) && /^"?Rajdhani/.test(fam.body) && fam.barlow && fam.raj && fam.loaded.some((f) => /Barlow/.test(f)) && fam.loaded.some((f) => /Rajdhani/.test(f)), fam.loaded);
    const tl = await clipInfo('title', '.legend li, .actions button, .logo, .tag, .bestline');
    const tf = await fontAudit(page);
    check('layout', tag + ' title: how-to-play icon row and every button fully on screen, nothing clipped, no scrolling', tl.n >= 9 && tl.allIn && tl.noneClipped && !tl.scrolls && !tl.sideways, tl);
    check('text', tag + ' title: every visible text is at least 14 px', tf.n > 8 && tf.bad.length === 0, { nodes: tf.n, min: tf.min, bad: tf.bad });
    await page.screenshot({ path: path.join(SHOTS, pre + '-' + tag + '-title.png') });
    await page.click('#btnHow'); await sleep(200);
    const hl = await clipInfo('howto', '.rules li, .rules li span, .keys, #btnHowClose, .h2');
    const hf = await fontAudit(page);
    check('layout', tag + ' How to play sheet: all five cards, controls and Close on screen, nothing clipped, no scrolling', hl.n >= 13 && hl.allIn && hl.noneClipped && !hl.scrolls, hl);
    check('text', tag + ' How to play sheet: every visible text is at least 14 px', hf.n > 10 && hf.bad.length === 0, { nodes: hf.n, min: hf.min, bad: hf.bad });
    await page.screenshot({ path: path.join(SHOTS, pre + '-' + tag + '-howto.png') });
    await page.keyboard.press('Escape'); await sleep(120);
    const closed = await page.evaluate(() => document.getElementById('howto').hidden && window.MatatuRush.snapshot().mode === 'title');
    await page.click('#btnStart');
    await waitFor(page, (x) => x.mode === 'running', 3000, 'layout run ' + tag);
    let gf = null, comboAudit = null, shot = false;
    const pa = mkPopupAudit();
    const run = await drive(page, {
      ms: 9000, mode: 'play', steer: keySteer(page),
      onTick: async (q) => {
        popupAudit(q, pa);
        if (!comboAudit && q.combo >= 2) comboAudit = await fontAudit(page);
        if (!shot && q.time > 4.2 && (q.view.floats.length || q.time > 7)) { shot = true; gf = await fontAudit(page); await page.screenshot({ path: path.join(SHOTS, pre + '-' + tag + '-play.png') }); }
        if (shot && comboAudit && q.time > 6) return 'stop';
      }
    });
    const s = run.s, v = s.view;
    const btn = await page.evaluate(() => { const r = (id) => { const q = document.getElementById(id).getBoundingClientRect(); return { x: q.left, y: q.top, w: q.width, h: q.height }; }; return { pause: r('btnPause'), mute: r('btnMuteHud'), vw: innerWidth, vh: innerHeight }; });
    const inView = (r) => r.x >= 0 && r.y >= 0 && r.x + r.w <= btn.vw && r.y + r.h <= btn.vh && r.w >= 44 && r.h >= 44;
    check('layout', tag + ' play: closing the sheet returned to the title and Start began the run', closed && s.time > 4, { time: s.time });
    check('layout', tag + ' play: pause and mute buttons do not cover the right lane (or any tarmac) and stay on screen at 44 px',
      !rectsOverlap(btn.pause, v.rightLane) && !rectsOverlap(btn.mute, v.rightLane) && !rectsOverlap(btn.pause, v.road) && !rectsOverlap(btn.mute, v.road) && inView(btn.pause) && inView(btn.mute) && !rectsOverlap(btn.pause, btn.mute),
      { pauseX: Math.round(btn.pause.x), muteX: Math.round(btn.mute.x), roadRight: v.road.x + v.road.w, rightLane: v.rightLane.x });
    const portrait = h > w;
    check('layout', tag + ' play: a shop strip is visible on both sides of the road' + (portrait ? ' in portrait (at least half a lane and 20 px each side)' : ''),
      v.shopsDrawn && v.shops.length === 2 && v.shops.every((r) => r.w === v.shopStrip) && v.shopStrip >= 0.5 * v.unit && v.shopStrip >= 20 && v.roadW < 0.6 * v.w, { shopStrip: v.shopStrip, unit: v.unit, roadX: v.roadX, roadW: v.roadW, w: v.w });
    check('text', tag + ' play: every visible HUD and control text is at least 14 px (combo chip included)', !!gf && gf.bad.length === 0 && !!comboAudit && comboAudit.bad.length === 0, { hud: gf && { nodes: gf.n, min: gf.min, bad: gf.bad }, combo: comboAudit && { min: comboAudit.min, bad: comboAudit.bad } });
    check('popup', tag + ' play: no two live floating popups overlap and all stay within the road width', pa.frames > 0 && pa.overlaps.length === 0 && pa.floatOffRoad === 0 && pa.slotBad.length === 0, { frames: pa.frames, maxFloats: pa.maxFloats, overlaps: pa.overlaps });
    if (s.mode === 'running') {
      await page.keyboard.press('p');
      await waitFor(page, (x) => x.mode === 'paused', 1500, 'layout pause');
      await sleep(150);
      const pf = await fontAudit(page);
      check('text', tag + ' pause: every visible text is at least 14 px', pf.n > 3 && pf.bad.length === 0, { nodes: pf.n, min: pf.min, bad: pf.bad });
      await page.screenshot({ path: path.join(SHOTS, pre + '-' + tag + '-pause.png') });
    } else check('text', tag + ' pause: run ended before the pause check', false, s.mode);
    await ctx.close();
  }
}

/* Recorder for the audio-on capture. Installed by the test before the page loads; it only taps the
   Web Audio graph (whatever is connected to the destination is also fed to a MediaRecorder). It
   never touches game state, and nothing is recorded until the game itself creates its context,
   which only happens after a real click. */
const AUDIO_TAP = () => {
  const rec = window.__rec = { chunks: [], startedAt: 0, mr: null, error: null };
  const orig = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest) {
    const r = orig.apply(this, arguments);
    try {
      if (dest === this.context.destination && !rec.mr) {
        const msd = this.context.createMediaStreamDestination();
        orig.call(this, msd);
        const mr = rec.mr = new MediaRecorder(msd.stream, { mimeType: 'audio/webm;codecs=opus' });
        mr.ondataavailable = (e) => { if (e.data && e.data.size) rec.chunks.push(e.data); };
        mr.onstart = () => { rec.startedAt = Date.now() / 1000; };
        mr.start(250);
      }
    } catch (e) { rec.error = String(e && e.message || e); }
    return r;
  };
  rec.stop = () => new Promise((res) => {
    if (!rec.mr) return res({ b64: null, error: rec.error || 'no recorder' });
    rec.mr.onstop = () => {
      const fr = new FileReader();
      fr.onload = () => res({ b64: String(fr.result).split(',')[1], startedAt: rec.startedAt, error: rec.error });
      fr.readAsDataURL(new Blob(rec.chunks, { type: 'audio/webm' }));
    };
    rec.mr.stop();
  });
};

/* Near-miss: steer at a hazard with real keys and swerve out at the last moment. Repair: take a
   hit, then drive into the fundi spanner. Both asserted from the event log only. */
async function nearMissAndRepair(browser, seed) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(); watch(page, 'nearmiss-repair');
  await page.goto(URL + '?seed=' + seed);
  await page.waitForFunction(() => !!window.MatatuRush);
  const out = { near: null, nearHit: false, repair: null, before: null, after: null, bannerBad: 0, bannerSeen: 0, runs: 0, hits: 0 };
  let since = 0;
  const nmClock = activeClock();
  for (let r = 0; r < 6 && nmClock.tick() < 110000 && !(out.near && out.repair); r++) {
    out.runs++;
    if (r === 0) await page.keyboard.press('Enter'); else { await sleep(750); await page.keyboard.press('Enter'); }
    await waitFor(page, (x) => x.mode === 'running', 3000, 'nm run ' + r);
    let prev = null, dodged = new Set();
    while (nmClock.tick() < 110000) {
      const rd = await read(page, since), s = rd.s;
      for (const x of rd.e) {
        since = x.i;
        if (x.type === 'hit') out.hits++;
        if (x.type === 'nearMiss' && !out.near) { out.near = x; out.nearHit = rd.e.some((y) => y.type === 'hit' && y.id === x.id); out.nearScore = { before: prev ? prev.score : null, after: s.score, stat: s.stats.nearMiss }; }
        if (x.type === 'repair' && !out.repair) { out.repair = x; out.before = prev ? { health: prev.health, score: prev.score, px: prev.player.x } : null; out.after = { health: s.health, score: s.score, repairs: s.stats.repairs }; }
      }
      if (s.view.banner) {
        out.bannerSeen++;
        const v = s.view;
        if (rectsOverlap(v.banner, { x: v.roadX, y: v.hudBottom + 0.6 * v.unit, w: v.roadW, h: v.h })) out.bannerBad++;
      }
      if (s.mode !== 'running' || (out.near && out.repair)) break;
      prev = s;
      const cur = s.player.lane;
      let dir = 0;
      const fix = s.entities.find((e) => e.type === 'repair' && !e.taken && e.d > 0.2 && e.d < 9);
      if (out.near && s.health === 3 && !out.repair) {
        dir = decide(s, 'seek', new Set(['pothole'])); /* need damage before a fundi can appear */
      } else if (fix && s.health < 3) {
        dir = fix.lane === cur ? decide(s, 'play', new Set()) * 0 : (fix.lane > cur ? 1 : -1);
      } else if (!out.near && s.player.invuln <= 0 && !s.horn.nitro) {
        /* late swerve: sit in a pothole's lane, leave when contact is about 0.12 s away */
        const tgt = s.entities.filter((e) => e.type === 'pothole' && live(e) && e.d > 0.9 && e.d < 9 && !dodged.has(e.id)).sort((a, b) => a.d - b.d)[0];
        if (tgt) {
          const tc = (tgt.d - 1.05) / Math.max(0.5, s.speed);
          if (tgt.lane !== cur && tc > 0.45) dir = tgt.lane > cur ? 1 : -1;
          else if (tgt.lane === cur && tc < 0.13) { dir = cur === 0 ? 1 : (cur === 3 ? -1 : (s.entities.some((e) => live(e) && LEN[e.type] !== undefined && covers(e, cur + 1) && Math.abs(e.d) < 2.5) ? -1 : 1)); dodged.add(tgt.id); }
          else if (tgt.lane !== cur) dir = decide(s, 'play', new Set());
        } else dir = decide(s, 'play', new Set());
      } else dir = decide(s, 'play', new Set());
      if (dir) await page.keyboard.press(dir < 0 ? 'ArrowLeft' : 'ArrowRight');
      await sleep(14);
    }
  }
  await ctx.close();
  return out;
}

if (require.main !== module) { module.exports = { loadPlaywright, smallScreenChecks, nearMissAndRepair, layoutChecks, results, problems }; return; }

(async () => {
  /* ===== 0. Golden event-log hashes (Node only, no browser): phase 1 run config, zero behaviour change ===== */
  console.log('0. Golden event-log hashes from v1.0.0 (tests/sim-golden.cjs)');
  require('./sim-golden.cjs').runChecks(check);
  console.log('');
  /* ===== 0b. Phase 2 Career save model and run config (Node only, tests/career-node.cjs) ===== */
  console.log('0b. Career save model, store failure modes and run config (tests/career-node.cjs)');
  require('./career-node.cjs').runChecks(check);
  console.log('');
  /* ===== 0c. Phase 3 towns, routes and licences (Node only, tests/career3-node.cjs) ===== */
  console.log('0c. Phase 3: unlocks, trip credit, hubs by link, class filter, traffic, contacts, yield zones, encounters, hitboxes, balance probe (tests/career3-node.cjs)');
  require('./career3-node.cjs').runChecks(check);
  console.log('');
  /* ===== 0d. Phase 4 kanjo, permits and impound (Node only, tests/career4-node.cjs) ===== */
  console.log('0d. Phase 4: plan numbers, compliant replay, offences, catch, clamp, fines, wallet floor, receipt, impound, release, permits, endorsements, no bribe, no encounter fine (tests/career4-node.cjs)');
  require('./career4-node.cjs').runChecks(check);
  console.log('');
  /* ===== 0e. Phase 5 respect, Base, crew, weather and night (Node only, tests/career5-node.cjs) ===== */
  console.log('0e. Phase 5: respect, ranks, dent and repair, gates and the 10% rule, Base parts and kits, option B, crew, rain and the first rain, wet tarmac, night and the premium, fog, floors, part effects (tests/career5-node.cjs)');
  require('./career5-node.cjs').runChecks(check);

  /* ===== 0f. Phase 6 Headlights unlock, revision 8.3 (Node only, tests/career6-node.cjs) ===== */
  console.log('0f. Phase 6: the Headlights unlock and its one write, Night lights "Needs headlights", the day gate in front of the unchanged roll, village trip 4, the four-trip bot path, the save flag and its inference, preview trips, Classic and fares untouched (tests/career6-node.cjs)');
  require('./career6-node.cjs').runChecks(check);

  /* ===== 0h. Phase 7 Respect and pimping remainder, revision 8 (Node only, tests/career7-node.cjs). It runs here, before
     the harness self-check 0g, because 0g must stay just before the browser launch and long synchronous Node work must
     not run once the heartbeat has started. ===== */
  console.log('0h. Phase 7: the Melody horn and its one write, the reasons in order, +2 Respect and option B, unequip and dent, the same event log, the Classic horn, the settings write and the low volume level, previews that write nothing, Style 0, four offences, later kits, the static gate check, the cabin art (tests/career7-node.cjs)');
  require('./career7-node.cjs').runChecks(check);
  console.log('');

  /* ===== 0i. Phase 8 rural lanes, revision 8.1 (Node only, tests/career8-node.cjs). Like 0h it runs before the harness
     self-check 0g, which must stay just before the browser launch. ===== */
  console.log('0i. Phase 8: lane tags and the frozen lane table, Classic and the 4-lane table equal to lanes: null, the open-lane guarantee at n - 1, narrowings and the warning, the wait on the verge with no forced merge, the widening, booms on fewer lanes, yield zones off every narrowing window, traffic in the ending lane, the replay, the hitboxes, the copy (tests/career8-node.cjs)');
  require('./career8-node.cjs').runChecks(check);
  /* ===== 0j. Phase 9 tuk tuk nitro and overlap, revision 8.2 (Node only, tests/career9-node.cjs). Like 0h and 0i it runs
     before the harness self-check 0g, which must stay just before the browser launch. ===== */
  console.log('0j. Phase 9: version and older saves, Classic and the goldens, 0 charges equal to overlap: null, a tuk tuk with no Nitro boost equal to today, the frozen overlap table, tuk tuk nitro and its card, the Overlap card, the two end paths, nothing hits or pays over 200 trips, no merge into a cyclist, retarget, extension and pocket hold, checkpoints at the night floor, the blocked places, kanjo, the replay, the code checks, the copy (tests/career9-node.cjs)');
  require('./career9-node.cjs').runChecks(check);
  console.log('');

  /* ===== 0j. Test mode (Node only, tests/testmode-node.cjs). Like 0h and 0i it runs before the harness self-check 0g. ===== */
  console.log('0j. Test mode: off by default, every key under the test prefix and the real save, backup, Classic best and mute untouched, everything built owned in the test save, an older test save topped up, the reset (tests/testmode-node.cjs)');
  require('./testmode-node.cjs').runChecks(check);

  /* ===== 0k. Revision 8.4 Respect gating, phase R1 (Node only, tests/respect1-node.cjs). Like 0h to 0j it runs before the
     harness self-check 0g. ===== */
  console.log('0k. Revision 8.4 R1: the 8-tier ladder, the play table, the meter with play and carried, the gate of every part tier, kit and overlap tier, cash alone never unlocks, the order of locked reasons, the old-save credit on a corpus of old saves, the dent, permits and crew, nothing bought earns or spends, option B, the untouched files, the test-mode slot (tests/respect1-node.cjs)');
  require('./respect1-node.cjs').runChecks(check);
  /* ===== 0l. Revision 8.4 Respect gating, phase R2 (Node only, tests/respect2-node.cjs). The pure award function
     D.playAward (each row and every cap), the bank-time award inside P.bankRun's one write, lifetime counters, the
     AC-13 and AC-14 invariants. Browser section 17 covers the HUD chip and the result rows. ===== */
  console.log('0l. Revision 8.4 R2: the play-award function and every cap, the bank-time award in one write, respect.play and respect.by in place, lifetime stats.horns/boosts/cleared/pulloffs, autopilot and quit rules, AC-13 and AC-14 (tests/respect2-node.cjs)');
  require('./respect2-node.cjs').runChecks(check);
  /* ===== 0m. Revision 8.4 Respect gating, phase R3 (Node only, tests/respect3-node.cjs). The locked-card wording of
     spec 7.3 (part/kit/overlap and route/vehicle), the tier tag on unlocked cards, the one test-mode Respect bypass
     (AC-15), the version bump to 1.9.0 with the ?v=1.9.0 cache-busting query, and the Banja string set (AC-18). Browser
     section 18 covers the Depot DOM at 320x568, 360x640, 844x390 and 390x844. ===== */
  console.log('0m. Revision 8.4 R3: Depot locked-card wording (spec 7.3), tier tags, test-mode Respect bypass (AC-15), version 1.9.0 and ?v=1.9.0 cache-busting, Banja string set (AC-18) (tests/respect3-node.cjs)');
  require('./respect3-node.cjs').runChecks(check);
  /* ===== 0n. Playtest fixes 1 to 3 (Node only, tests/fixes13-node.cjs): the overlap refund (AC-7), the 7.5 s hold replayed
     and capped with a 333-case guard (AC-9), the strings (AC-10 to AC-12), the horn status and banner code paths, Classic
     and the goldens untouched. Browser section 19 covers the screen. ===== */
  console.log('0n. Playtest fixes 1 to 3: overlap refund within 0.5 s (AC-7), the 7.5 s hold replayed and capped, 333-case guard (AC-9), Banja 8.1, 9.1, 9.2 (AC-10 to AC-12), HORN READY! clear and banner code paths, Classic and goldens untouched (tests/fixes13-node.cjs)');
  require('./fixes13-node.cjs').runChecks(check);
  console.log('');

  const { pw, from } = loadPlaywright();
  startHeartbeat();
  console.log('0g. Harness: the running-time clock (freezes are taken from heartbeat gaps only; a slow operation keeps its cost; page calls are made once)');
  await harnessChecks();
  console.log('');
  /* the throttling flags only stop headless Chrome from slowing requestAnimationFrame on a page it thinks is in the background */
  const launchOpts = { headless: !process.env.HEADED, args: ['--autoplay-policy=user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] };
  let browser, browserName;
  try { browser = await pw.chromium.launch(Object.assign({ channel: 'chrome' }, launchOpts)); browserName = 'system Google Chrome'; }
  catch (e) { browser = await pw.chromium.launch(launchOpts); browserName = 'Playwright Chromium'; }
  console.log('Playwright from ' + from + ', browser: ' + browserName + ' ' + browser.version());
  console.log('Game URL: ' + URL + '\n');
  const desktop = { viewport: { width: 1280, height: 720 } };
  const notes = {};
  const NM_SEED = 21;

  /* ===== 1. Title, offline, no audio before gesture ===== */
  console.log('1. Title screen / offline / no audio before gesture');
  {
    const ctx = await browser.newContext(desktop);
    const page = await ctx.newPage(); watch(page, 'title');
    await page.goto(URL);
    await page.waitForFunction(() => !!window.MatatuRush);
    await fontsReady(page);
    await sleep(1200);
    const s = await snap(page);
    check('title', 'opens from file:// with title screen', s.mode === 'title' && s.screen === 'title' && await page.isVisible('#btnStart'), { mode: s.mode });
    check('title', 'no AudioContext exists before any gesture', s.audio.created === false && s.audio.state === 'none', s.audio);
    const text = await page.evaluate(() => document.body.innerText);
    check('title', 'controls are explained on the title', /switch lane/i.test(text) && /horn nitro/i.test(text) && /pause/i.test(text) && /mute/i.test(text) && /Touch:/i.test(text));
    check('title', 'mute control present on title', await page.isVisible('#btnMute'));
    const names = await page.evaluate(() => Array.from(document.querySelectorAll('button')).map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim()));
    check('a11y', 'every button has an accessible name', names.every((n) => n.length > 0), names.length + ' buttons');
    check('a11y', 'start button has focus, live region exists', await page.evaluate(() => document.activeElement && document.activeElement.id === 'btnStart' && !!document.querySelector('[aria-live]')));
    await page.screenshot({ path: path.join(SHOTS, '01-title-desktop.png') });
    await ctx.close();
  }
  {
    const files = ['index.html', 'css/style.css', 'js/core.js', 'js/game.js', 'js/audio.js', 'js/art.js', 'js/render.js', 'js/main.js'];
    const bad = [], net = [], fontUrls = [], impact = [];
    for (const f of files) {
      const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
      if (/[\u2014\u2013]/.test(src)) bad.push(f);
      /* the only url() allowed anywhere is a relative link from css/style.css to a bundled .ttf in fonts/ */
      let scan = src;
      if (f === 'css/style.css') {
        scan = src.replace(/url\("\.\.\/fonts\/([A-Za-z0-9-]+\.ttf)"\)/g, (m, name) => { fontUrls.push(name); return 'LOCALFONT'; });
      }
      if (/https?:\/\/|\/\/cdn|@import|fetch\(|XMLHttpRequest|WebSocket|<img|<audio|<video|url\(/i.test(scan)) net.push(f);
      if (/\bImpact\b|Haettenschweiler/.test(src)) impact.push(f);
    }
    const css = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
    const small = [];
    css.replace(/font(?:-size)?\s*:\s*([^;}]+)/g, (m, val) => { (val.match(/(\d+(?:\.\d+)?)px/g) || []).forEach((px) => { if (parseFloat(px) < 14) small.push(m.trim()); }); return m; });
    const faces = (css.match(/@font-face/g) || []).length;
    const fontsOk = fontUrls.length === 4 && faces === 4 && fontUrls.every((n) => fs.existsSync(path.join(ROOT, 'fonts', n))) &&
      ['OFL-BarlowCondensed.txt', 'OFL-Rajdhani.txt'].every((n) => fs.existsSync(path.join(ROOT, 'fonts', n)));
    check('static', 'fonts: four @font-face rules, each a relative url to a bundled .ttf that exists, OFL texts present, no Impact left', fontsOk && impact.length === 0, { fontUrls, impact });
    check('static', 'no font size below 14 px anywhere in css/style.css', small.length === 0, small);
    {
    check('static', 'no em or en dashes anywhere in shipped source (covers all on-screen text)', bad.length === 0, bad);
    check('static', 'no remote URLs, fetch, XHR, image or media tags in shipped source (only local relative font urls allowed)', net.length === 0, net);
    check('static', 'inline data: favicon is declared, so http serving never requests /favicon.ico', /<link rel="icon"[^>]*href="data:image\/png;base64,[A-Za-z0-9+\/=]+"/.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')));
    }
  }

  /* ===== 2. Keyboard controls, audio on gesture, mute, pause ===== */
  console.log('\n2. Human keyboard controls, audio, mute, pause');
  {
    const ctx = await browser.newContext(desktop);
    const page = await ctx.newPage(); watch(page, 'keyboard');
    await page.goto(URL + '?seed=11');
    await page.waitForFunction(() => !!window.MatatuRush);
    await page.keyboard.press('Enter');
    let s = await waitFor(page, (x) => x.mode === 'running', 2000, 'running');
    check('keyboard', 'Enter starts the run', s.mode === 'running' && s.seed === 11 && s.autopilot === false, { seed: s.seed });
    check('audio', 'AudioContext created and running after the start gesture', s.audio.created && s.audio.state === 'running' && s.audio.musicOn, s.audio);
    const lanes = [];
    const press = async (k) => { await page.keyboard.press(k); await sleep(60); const q = await snap(page); lanes.push(k + ':' + q.player.lane); return q; };
    s = await press('ArrowRight'); const a = s.player.lane;
    s = await press('ArrowRight'); const b = s.player.lane;
    s = await press('ArrowRight'); const c = s.player.lane;
    s = await press('ArrowLeft'); const d = s.player.lane;
    s = await press('a'); const e2 = s.player.lane;
    s = await press('a'); const f = s.player.lane;
    s = await press('a'); const g2 = s.player.lane;
    s = await press('d'); const h = s.player.lane;
    check('keyboard', 'Arrow keys and A/D move exactly one lane, clamped at both kerbs', a === 2 && b === 3 && c === 3 && d === 2 && e2 === 1 && f === 0 && g2 === 0 && h === 1, lanes.join(' '));
    await sleep(350);
    s = await snap(page);
    const ev = (await read(page, 0)).e;
    const laneEv = ev.filter((x) => x.type === 'lane'), bumps = ev.filter((x) => x.type === 'bump');
    check('keyboard', 'lane events come from the keyboard source', laneEv.length === 6 && laneEv.every((x) => x.source === 'keyboard') && bumps.length === 2 && s.inputs.keyboard === 8 && s.inputs.autopilot === 0, { lane: laneEv.length, bump: bumps.length, inputs: s.inputs });
    check('keyboard', 'matatu settles in the centre of the chosen lane', Math.abs(s.player.x - s.player.lane) < 0.01, s.player);

    let peak = 0;
    for (let i = 0; i < 25; i++) { peak = Math.max(peak, (await snap(page)).audio.level); await sleep(50); }
    check('audio', 'synth music actually reaches the output (analyser RMS > 0)', peak > 0.005, { peakRms: peak });
    await page.keyboard.press('m');
    await sleep(350);
    let quiet = 0;
    for (let i = 0; i < 12; i++) { quiet = Math.max(quiet, (await snap(page)).audio.level); await sleep(50); }
    s = await snap(page);
    const stored = await page.evaluate(() => localStorage.getItem('matatuRush.muted'));
    check('audio', 'M mutes: output RMS drops to silence and the choice is stored', s.audio.muted === true && quiet < 0.0005 && stored === '1', { rms: quiet, stored });
    check('audio', 'HUD mute button reflects state', await page.getAttribute('#btnMuteHud', 'aria-pressed') === 'true');
    await page.click('#btnMuteHud');
    await sleep(300);
    let back = 0;
    for (let i = 0; i < 20; i++) { back = Math.max(back, (await snap(page)).audio.level); await sleep(50); }
    s = await snap(page);
    check('audio', 'mute button unmutes: sound returns', s.audio.muted === false && back > 0.005, { rms: back });

    if (s.mode === 'running') {
      await page.keyboard.press('p');
      const p1 = await waitFor(page, (x) => x.mode === 'paused', 1500, 'paused');
      await sleep(400);
      const p2 = await snap(page);
      check('pause', 'P pauses: simulation tick frozen, pause screen shown', p1.tick === p2.tick && p2.screen === 'pause' && await page.isVisible('#btnResume'), { tick: p2.tick });
      await page.keyboard.press('p');
      const p3 = await waitFor(page, (x) => x.mode === 'running', 1500, 'resume');
      await sleep(200);
      check('pause', 'P resumes', (await snap(page)).tick > p3.tick - 1 && p3.screen === 'game');
    } else check('pause', 'pause test skipped (run already ended)', false, s.mode);
    await ctx.close();
  }

  /* ===== 3. 26 s keyboard run: pickups, combo, horn, speed ===== */
  console.log('\n3. Keyboard-driven run (about 26 s): pickups, combo, horn nitro, progression');
  {
    const ctx = await browser.newContext(desktop);
    const page = await ctx.newPage(); watch(page, 'run');
    await page.goto(URL + '?seed=7');
    await page.waitForFunction(() => !!window.MatatuRush);
    await page.keyboard.press('Enter');
    const s0 = await waitFor(page, (x) => x.mode === 'running', 2000, 'running');
    let shotPlay = false, shotCombo = false, shotNitro = false, hornPressed = false, secondHorn = false, nitroSpeed = 0, nitroSnap = null;
    const pa = mkPopupAudit(); let runPeak = 0; const states = new Set();
    const run = await drive(page, {
      ms: 26500, mode: 'play', steer: keySteer(page),
      onTick: async (s, newEv) => {
        popupAudit(s, pa); runPeak = Math.max(runPeak, s.audio.level); states.add(s.audio.state);
        if (!shotPlay && s.time > 5.5) { shotPlay = true; await page.screenshot({ path: path.join(SHOTS, '02-gameplay-desktop.png') }); }
        if (!shotCombo && newEv.some((x) => x.type === 'pickup' && x.combo >= 2)) { shotCombo = true; await sleep(90); await page.screenshot({ path: path.join(SHOTS, '03-pickup-combo-desktop.png') }); }
        if (!hornPressed && s.time > 12 && s.horn.ready) { hornPressed = true; await page.keyboard.press('Space'); }
        else if (hornPressed && s.horn.nitro) {
          nitroSpeed = Math.max(nitroSpeed, s.speed / s.baseSpeed);
          if (!nitroSnap && s.horn.nitroTime < 2.2) nitroSnap = s;
          if (!shotNitro && s.horn.nitroTime < 2.0) { shotNitro = true; await page.screenshot({ path: path.join(SHOTS, '04-horn-nitro-desktop.png') }); }
          if (!secondHorn && s.horn.nitroTime < 1.2) { secondHorn = true; await page.keyboard.press('h'); }
        }
      }
    });
    const s = run.s, evs = run.evs;
    const picks = evs.filter((x) => x.type === 'pickup'), hits = evs.filter((x) => x.type === 'hit');
    notes.run = { simSeconds: s.time, dist: s.dist, score: s.score, pickups: picks.length, bestCombo: s.stats.bestCombo, hits: s.stats.hits, nearMiss: s.stats.nearMiss, smashed: s.stats.smashed, speedStart: s0.baseSpeed, speedEnd: s.baseSpeed, keyboardInputs: s.inputs.keyboard, dodged: run.passed.size };
    check('run', 'survived an automated 20 to 30 s input run with real keys', s.time >= 20 && s.time <= 30 && s.mode === 'running', { simSeconds: s.time, mode: s.mode, health: s.health });
    check('run', 'all steering came from keyboard events, none from autopilot', s.inputs.keyboard > 5 && s.inputs.autopilot === 0 && s.autopilot === false, s.inputs);
    check('pickup', 'real passenger pickups happened (>= 3)', picks.length >= 3 && s.stats.pickups === picks.length, { pickups: picks.length, passengers: s.stats.passengers });
    check('pickup', 'every pickup had the matatu physically inside the stage bay', picks.every((x) => Math.abs(x.px - x.lane) <= 0.625 && Math.abs(x.d) <= 1.255), { worstLateral: Math.max.apply(null, picks.map((x) => Math.abs(x.px - x.lane))), worstAhead: Math.max.apply(null, picks.map((x) => Math.abs(x.d))), limits: 'lateral < 0.62, ahead < 1.25 (values rounded to 0.01)' });
    check('combo', 'combo chain built and fares scale with it (fare = 50 x combo, x2 in nitro)', s.stats.bestCombo >= 2 && picks.every((x) => x.fare === 50 * x.mult || x.fare === 100 * x.mult) && picks.some((x) => x.mult >= 2), { bestCombo: s.stats.bestCombo, fares: picks.map((x) => x.fare).slice(0, 8) });
    const fares = picks.reduce((n, x) => n + x.fare, 0), fines = hits.reduce((n, x) => n + x.fine, 0);
    const expected = Math.floor(s.dist) + fares + 25 * evs.filter((x) => x.type === 'nearMiss').length + 10 * evs.filter((x) => x.type === 'smash').length + 25 * evs.filter((x) => x.type === 'repair').length - fines;
    check('run', 'score equals the sum of logged events (distance + fares + bonuses - fines)', Math.abs(expected - s.score) <= 2, { score: s.score, fromEvents: expected });
    check('progress', 'speed escalates during the run', s.baseSpeed > s0.baseSpeed + 0.4, { start: s0.baseSpeed, end: s.baseSpeed });
    check('obstacles', 'pothole, boda boda and askari checkpoint all appeared on the road', ['pothole', 'boda', 'askari', 'stage'].every((t) => run.seenTypes.has(t)), Array.from(run.seenTypes));
    check('fairness', 'obstacles passed in other lanes did no damage', run.passed.size >= 5 && s.health === 3 - hits.length, { dodged: run.passed.size, hits: hits.length, health: s.health });
    const horn = evs.find((x) => x.type === 'horn');
    check('horn', 'Space fires horn nitro from the keyboard when the meter is full', !!horn && horn.source === 'keyboard' && s.stats.horns === 1, horn);
    check('horn', 'nitro drains the meter and boosts speed (> 1.4x base)', !!nitroSnap && nitroSnap.horn.meter === 0 && nitroSpeed > 1.4, { peakSpeedRatio: +nitroSpeed.toFixed(2) });
    check('horn', 'pressing horn again with an empty meter does not re-trigger nitro', evs.some((x) => x.type === 'hornEmpty') && evs.filter((x) => x.type === 'horn').length === 1 && evs.some((x) => x.type === 'nitroEnd'));
    check('shots', 'gameplay, pickup/combo and nitro screenshots captured', shotPlay && shotCombo && shotNitro);
    notes.popupsKeyboardRun = { frames: pa.frames, maxFloats: pa.maxFloats, comboAndFareFrames: pa.both, hornReadyWithPickupFrames: pa.hornWithPickup, slotCopy: pa.copy };
    check('popup', 'keyboard run: no two live floating popups (or the horn slot) ever overlap; combo and fare seen together', pa.frames > 20 && pa.overlaps.length === 0 && pa.both > 0 && pa.floatOffRoad === 0, { frames: pa.frames, comboAndFare: pa.both, maxFloats: pa.maxFloats, overlaps: pa.overlaps });
    check('popup', 'keyboard run: horn status only ever appears in its gutter slot (off the road, clear of the matatu), never in the float stack', pa.slotSeen > 0 && pa.slotBad.length === 0 && pa.hornInFloat === 0 && Object.keys(pa.copy).every((k) => /^HORN (READY!?|CHARGING)$/.test(k)), { slotFrames: pa.slotSeen, copy: pa.copy, bad: pa.slotBad });
    const au = s.audio, fired = au.fired || {};
    notes.audioRun = { state: au.state, statesSeen: Array.from(states), musicOn: au.musicOn, sequencerSteps: au.steps, peakRms: runPeak, sfxFired: fired };
    console.log('  AUDIO  AudioContext state: ' + au.state + ', music on: ' + au.musicOn + ', sequencer steps: ' + au.steps + ', peak RMS: ' + runPeak + ', sfx fired: ' + JSON.stringify(fired));
    check('audio', 'during the run the context stays running, music is sequencing and the output is audible', au.state === 'running' && states.size === 1 && au.musicOn && au.steps > 100 && runPeak > 0.01, { state: au.state, steps: au.steps, peakRms: runPeak });
    check('audio', 'sound effects were triggered by real game events: one pickup sfx per pickup, horn, lane and start', fired.pickup === picks.length && fired.horn === 1 && fired.start === 1 && fired.lane >= 5 && fired.hornShort >= 1, fired);
    await ctx.close();
  }

  /* ===== 4. Collisions with each obstacle type, game over, restart, high score persistence ===== */
  console.log('\n4. Collisions (all three obstacle types), game over, restart, persistence');
  {
    const ctx = await browser.newContext(desktop);
    const page = await ctx.newPage(); watch(page, 'collide');
    await page.goto(URL + '?seed=5');
    await page.waitForFunction(() => !!window.MatatuRush);
    const want = new Set(['pothole', 'boda', 'askari']);
    const allHits = [], runs = [];
    let overFonts = null;
    let badGeom = 0, badHealth = 0, badGrace = 0, shotOver = false, bestSoFar = 0, restartOk = true, overUiOk = true, bestOk = true;
    for (let r = 0; r < 5 && (want.size > 0 || r < 2); r++) {
      if (r === 0) await page.keyboard.press('Enter');
      else { await sleep(750); await page.keyboard.press(r % 2 ? 'Enter' : 'r'); }
      const st = await waitFor(page, (x) => x.mode === 'running', 3000, 'run ' + r);
      if (r > 0 && !(st.health === 3 && st.score < 30 && st.time < 2 && st.combo === 0 && st.seed === 5)) restartOk = false;
      let health = 3, lastHitT = -9;
      const out = await drive(page, {
        ms: 90000, mode: 'seek', want: want.size ? want : new Set(['pothole', 'boda', 'askari']), steer: keySteer(page),
        onTick: async (s, newEv) => {
          for (const x of newEv) {
            if (x.type === 'repair') health = x.health;
            if (x.type !== 'hit') continue;
            allHits.push(x); want.delete(x.kind);
            if (!validHitGeometry(x)) badGeom++;
            if (x.health !== health - 1) badHealth++;
            if (x.t - lastHitT < 1.5) badGrace++;
            health = x.health; lastHitT = x.t;
          }
        }
      });
      const s = out.s, over = out.evs.find((x) => x.type === 'gameover');
      runs.push({ run: r + 1, score: s.score, simSeconds: s.time, hits: s.stats.hits, mode: s.mode });
      if (s.mode !== 'gameover' || !over) { overUiOk = false; break; }
      await page.waitForSelector('#over:not([hidden])', { timeout: 3000 });
      const ui = await page.evaluate(() => ({ score: document.getElementById('oScore').textContent, best: document.getElementById('oBest').textContent, nb: !document.getElementById('newBest').hidden, ls: localStorage.getItem('matatuRush.best') }));
      const fmt = (n) => 'KSh ' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      const expBest = Math.max(bestSoFar, s.score);
      if (ui.score !== fmt(s.score) || ui.best !== fmt(expBest)) overUiOk = false;
      if (s.best !== expBest || Number(ui.ls || 0) !== expBest || ui.nb !== (s.score > bestSoFar)) bestOk = false;
      bestSoFar = expBest;
      if (!shotOver) { shotOver = true; await sleep(250); overFonts = await fontAudit(page); await page.screenshot({ path: path.join(SHOTS, '05-gameover-desktop.png') }); }
    }
    notes.collisions = { runs, hits: allHits.map((x) => ({ kind: x.kind, px: x.px, entX: x.entX, d: x.d, health: x.health, fine: x.fine })) };
    const kinds = new Set(allHits.map((x) => x.kind));
    check('collision', 'drove into a pothole, a boda boda and an askari checkpoint with real keys', kinds.has('pothole') && kinds.has('boda') && kinds.has('askari'), Array.from(kinds));
    check('collision', 'each hit costs exactly one heart', badHealth === 0 && allHits.length >= 3, { hits: allHits.length });
    check('fairness', 'every hit had real hitbox overlap (lateral and longitudinal)', badGeom === 0, { checked: allHits.length });
    check('fairness', 'post-hit grace: no two hits within 1.5 s', badGrace === 0);
    const ask = allHits.filter((x) => x.kind === 'askari');
    check('collision', 'askari checkpoint also charges a fine (max KSh 100)', ask.length > 0 && ask.every((x) => x.fine >= 0 && x.fine <= 100) && ask.some((x) => x.fine > 0), ask.map((x) => x.fine));
    check('gameover', 'health reaching zero ends the run and shows the game over screen with the right numbers', overUiOk && runs.length >= 2, runs);
    check('text', 'game over screen: every visible text is at least 14 px', !!overFonts && overFonts.n > 8 && overFonts.bad.length === 0, overFonts && { nodes: overFonts.n, min: overFonts.min, bad: overFonts.bad });
    check('restart', 'Enter and R restart a clean run (3 hearts, zero score, same fixed seed)', restartOk && runs.length >= 2);
    check('persist', 'best score is the max across runs, flagged as new best only when beaten, written to localStorage', bestOk && bestSoFar > 0, { best: bestSoFar });
    await page.reload();
    await page.waitForFunction(() => !!window.MatatuRush);
    const s2 = await snap(page);
    const tb = await page.textContent('#titleBest');
    check('persist', 'best score survives a page reload and shows on the title', s2.best === bestSoFar && tb.replace(/[^0-9]/g, '') === String(bestSoFar), tb);
    await page.evaluate(() => localStorage.setItem('matatuRush.best', 'not-a-number'));
    await page.reload();
    await page.waitForFunction(() => !!window.MatatuRush);
    check('storage', 'corrupt stored best is ignored safely', (await snap(page)).best === 0);
    await ctx.close();
  }

  /* ===== 5. Touch on a phone viewport ===== */
  console.log('\n5. Touch controls on a 390x844 phone viewport');
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage(); watch(page, 'phone');
    await page.goto(URL + '?seed=7');
    await page.waitForFunction(() => !!window.MatatuRush);
    await fontsReady(page);
    await sleep(500);
    const fit = await page.evaluate(() => {
      const r = document.getElementById('btnStart').getBoundingClientRect();
      const p = document.querySelector('#title .panel').getBoundingClientRect();
      return { startVisible: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, panelBottom: Math.round(p.bottom), vh: innerHeight, sw: document.documentElement.scrollWidth, vw: innerWidth };
    });
    check('phone', 'title fits the phone: start button on screen, no sideways scroll', fit.startVisible && fit.sw <= fit.vw && fit.panelBottom <= fit.vh, fit);
    await page.screenshot({ path: path.join(SHOTS, '06-title-phone.png') });
    const centre = async (sel) => { const b = await page.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const tap = async (sel) => { const [x, y] = await centre(sel); await page.touchscreen.tap(x, y); await sleep(70); };
    await tap('#btnStart');
    let s = await waitFor(page, (x) => x.mode === 'running', 2000, 'running');
    check('touch', 'tapping TWENDE starts the run and unlocks audio', s.mode === 'running' && s.audio.created && s.audio.state === 'running', s.audio);
    const seq = [];
    await tap('#btnRight'); s = await snap(page); seq.push(s.player.lane);
    await tap('#btnLeft'); s = await snap(page); seq.push(s.player.lane);
    await page.touchscreen.tap(60, 380); await sleep(70); s = await snap(page); seq.push(s.player.lane);
    await page.touchscreen.tap(330, 380); await sleep(70); s = await snap(page); seq.push(s.player.lane);
    const ev = (await read(page, 0)).e;
    const le = ev.filter((x) => x.type === 'lane');
    check('touch', 'on-screen buttons and tapping the road sides change lanes', seq.join(',') === '2,1,0,1', seq.join(','));
    check('touch', 'those lane changes are logged with source touch', le.length === 4 && le.every((x) => x.source === 'touch') && s.inputs.touch === 4 && s.inputs.keyboard === 0, s.inputs);
    const lay = await page.evaluate(() => {
      const box = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight }; };
      const fs = (id) => parseFloat(getComputedStyle(document.getElementById(id)).fontSize);
      return { left: box('btnLeft'), right: box('btnRight'), horn: box('btnHorn'), pause: box('btnPause'), mute: box('btnMuteHud'), score: box('score'), hearts: box('hearts'), zone: box('zone'), scoreFont: fs('score'), sw: document.documentElement.scrollWidth, vw: innerWidth };
    });
    const big = (b) => b.in && b.w >= 44 && b.h >= 44;
    check('phone', 'touch targets are on screen and at least 44 px', big(lay.left) && big(lay.right) && big(lay.horn) && big(lay.pause) && big(lay.mute), { left: lay.left, horn: lay.horn, right: lay.right, pause: lay.pause });
    check('phone', 'HUD is on screen and legible (score font >= 24 px, no overflow)', lay.score.in && lay.hearts.in && lay.zone.in && lay.scoreFont >= 24 && lay.sw <= lay.vw, { scoreFont: lay.scoreFont, score: lay.score, zone: lay.zone });
    check('phone', 'matatu is drawn above the control bar', s.view.playerY + s.view.unit * 0.75 < 844 - 12 - 76 + 4, s.view);
    const [lx, ly] = await centre('#btnLeft'), [rx, ry] = await centre('#btnRight');
    let hornTapped = false, shot = false;
    const run = await drive(page, {
      ms: 12000, mode: 'play', since: ev.length ? ev[ev.length - 1].i : 0,
      steer: (dir) => page.touchscreen.tap(dir < 0 ? lx : rx, dir < 0 ? ly : ry),
      onTick: async (q, newEv) => {
        if (!hornTapped && q.time > 6 && q.horn.ready) { hornTapped = true; await tap('#btnHorn'); }
        if (!shot && q.time > 3 && newEv.some((x) => x.type === 'pickup')) { shot = true; await sleep(80); await page.screenshot({ path: path.join(SHOTS, '07-gameplay-phone.png') }); }
      }
    });
    if (!shot) await page.screenshot({ path: path.join(SHOTS, '07-gameplay-phone.png') });
    const hornEv = run.evs.find((x) => x.type === 'horn');
    const pk = run.evs.filter((x) => x.type === 'pickup');
    notes.phone = { simSeconds: run.s.time, pickups: run.s.stats.pickups, touchInputs: run.s.inputs.touch, hits: run.s.stats.hits };
    check('touch', 'tapping HORN fires nitro (source touch)', !!hornEv && hornEv.source === 'touch', hornEv);
    check('touch', 'touch-only play collects fares', run.s.stats.pickups >= 2 && run.s.inputs.keyboard === 0 && run.s.inputs.autopilot === 0, { pickups: run.s.stats.pickups, inputs: run.s.inputs, viaTouchRun: pk.length });
    if (run.s.mode === 'running') {
      await tap('#btnPause');
      const p = await waitFor(page, (x) => x.mode === 'paused', 1500, 'paused');
      await tap('#btnResume');
      const q = await waitFor(page, (x) => x.mode === 'running', 1500, 'resumed');
      check('touch', 'pause and resume buttons work by touch', p.mode === 'paused' && q.mode === 'running');
    } else check('touch', 'pause by touch (run ended early)', false, run.s.mode);
    await page.setViewportSize({ width: 844, height: 390 });
    await sleep(500);
    const land = await snap(page);
    check('phone', 'rotating to landscape re-lays out without errors', land.view.w === 844 && land.view.h === 390 && land.view.unit > 20, land.view);
    await ctx.close();
  }

  /* ===== 5b. Short screens: Start without scrolling, banner out of the road ===== */
  console.log('\n5b. Short screens (320x568, 360x640, 844x390) and banner placement');
  await smallScreenChecks(browser);

  /* ===== 5d. Round 3 layout: text sizes, how-to sheet, pause/mute placement, shop strip ===== */
  console.log('\n5d. Layout at 320x568, 844x390, 390x844 and 1280x720');
  await layoutChecks(browser);

  /* ===== 5c. Near-miss and repair with real keys ===== */
  console.log('\n5c. Near-miss bonus and fundi repair, driven by real keys');
  {
    const o = await nearMissAndRepair(browser, NM_SEED);
    notes.nearMissRepair = o;
    check('nearmiss', 'a last moment swerve past a hazard emits nearMiss, with no hit on that hazard', !!o.near && !o.nearHit && o.near.playerLane !== o.near.lane, o.near);
    check('nearmiss', 'near-miss pays its bonus (score rose by at least 25 across the event)', !!o.near && o.nearScore.before !== null && o.nearScore.after - o.nearScore.before >= 25 && o.nearScore.stat >= 1, o.nearScore);
    check('repair', 'driving into the fundi spanner emits repair and restores exactly one heart (max 3)', !!o.repair && !!o.before && o.before.health < 3 && o.after.health === o.before.health + 1 && o.repair.health === o.after.health, { before: o.before, after: o.after });
    check('repair', 'repair needed the matatu in that lane and pays KSh 25', !!o.repair && !!o.before && Math.abs(o.before.px - o.repair.lane) < 0.75 && o.after.score - o.before.score >= 25, o.repair);
    check('banner', 'every banner seen during that 1280x720 play sat in the kerb gutter, never over the road', o.bannerSeen > 0 && o.bannerBad === 0, { samples: o.bannerSeen, overlapping: o.bannerBad });
  }

  /* ===== 6. localStorage unavailable ===== */
  console.log('\n6. localStorage blocked (private mode style failure)');
  {
    const ctx = await browser.newContext(desktop);
    await ctx.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } });
    });
    const page = await ctx.newPage(); watch(page, 'nostorage');
    await page.goto(URL + '?seed=5');
    await page.waitForFunction(() => !!window.MatatuRush);
    let s = await snap(page);
    check('storage', 'game boots with localStorage throwing', s.mode === 'title' && s.storageOk === false, { storageOk: s.storageOk });
    await page.keyboard.press('Enter');
    await waitFor(page, (x) => x.mode === 'running', 2000, 'running');
    await page.keyboard.press('m'); await sleep(100); await page.keyboard.press('m');
    const out = await drive(page, { ms: 60000, mode: 'seek', want: new Set(['pothole', 'boda', 'askari']), steer: keySteer(page) });
    await page.waitForSelector('#over:not([hidden])', { timeout: 3000 });
    s = await snap(page);
    check('storage', 'full run to game over works, best kept in memory', out.s.mode === 'gameover' && s.best === out.s.score && s.best > 0, { best: s.best });
    await sleep(700); await page.keyboard.press('Enter');
    s = await waitFor(page, (x) => x.mode === 'running', 2000, 'restart');
    check('storage', 'restart works without storage', s.health === 3 && s.best > 0);
    await ctx.close();
  }

  /* ===== 7. Autopilot demo: determinism, no audio without gesture, video ===== */
  console.log('\n7. Seeded autopilot demo: determinism and recording');
  {
    const MAXTICK = 2280; /* 19 s of simulation at 120 Hz */
    const FRAMES = path.join(OUT, 'video-tmp');
    const grab = async (video) => {
      const ctx = await browser.newContext(desktop);
      const page = await ctx.newPage(); watch(page, 'demo');
      const frames = [];
      let cdp = null;
      if (video) {
        /* CDP screencast -> JPEG frames -> system ffmpeg (Playwright's own ffmpeg build is not installed here) */
        fs.rmSync(FRAMES, { recursive: true, force: true }); fs.mkdirSync(FRAMES, { recursive: true });
        try {
          cdp = await ctx.newCDPSession(page);
          cdp.on('Page.screencastFrame', (f) => {
            const file = path.join(FRAMES, 'f' + String(frames.length).padStart(5, '0') + '.jpg');
            fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
            frames.push({ file, ts: f.metadata.timestamp });
            cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
          });
        } catch (e) { cdp = null; }
      }
      await page.goto(URL + '?seed=42&autopilot=1&autostart=1');
      await page.bringToFront();
      await page.waitForFunction(() => !!window.MatatuRush);
      if (cdp) await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 82, maxWidth: 1280, maxHeight: 720, everyNthFrame: 2 });
      const s = await waitFor(page, (x) => x.tick >= MAXTICK + 60 || x.mode === 'gameover', 40000, 'demo ticks');
      const ev = (await read(page, 0)).e.filter((x) => x.tick <= MAXTICK);
      if (cdp) { await sleep(1500); await cdp.send('Page.stopScreencast').catch(() => {}); }
      await ctx.close();
      return { s, ev, frames };
    };
    const A = await grab(false), B = await grab(false);
    const node = nodeReplay(42, MAXTICK);
    const ja = JSON.stringify(A.ev), jb = JSON.stringify(B.ev), jn = JSON.stringify(node);
    notes.demo = { events: A.ev.length, pickups: A.ev.filter((x) => x.type === 'pickup').length, hits: A.ev.filter((x) => x.type === 'hit').length };
    check('demo', 'autopilot plays through the same input path (source autopilot) and scores', A.s.inputs.autopilot > 5 && A.s.autopilot === true && A.ev.filter((x) => x.type === 'pickup').length >= 3, A.s.inputs);
    check('audio', 'autostarted demo with no gesture never creates an AudioContext', A.s.audio.created === false && B.s.audio.created === false, A.s.audio);
    check('determinism', 'same seed gives an identical event log in two browser runs', A.ev.length > 10 && ja === jb, { events: A.ev.length });
    check('determinism', 'browser event log equals a pure Node replay of js/game.js (events are real simulation output)', ja === jn, { browser: A.ev.length, node: node.length });

    /* ----- 7b. Seed 7 demo started by a REAL click on "Watch demo": popups, audio, recording ----- */
    console.log('\n7b. Seed 7 demo after a real click: popup overlap audit, audio-on recording');
    const ctx = await browser.newContext(desktop);
    await ctx.addInitScript(AUDIO_TAP);
    const page = await ctx.newPage(); watch(page, 'demo-audio');
    const frames = [];
    let cdp = null;
    /* CDP screencast -> JPEG frames -> system ffmpeg (Playwright's own ffmpeg build is not installed here) */
    fs.rmSync(FRAMES, { recursive: true, force: true }); fs.mkdirSync(FRAMES, { recursive: true });
    try {
      cdp = await ctx.newCDPSession(page);
      cdp.on('Page.screencastFrame', (f) => {
        const file = path.join(FRAMES, 'f' + String(frames.length).padStart(5, '0') + '.jpg');
        fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
        frames.push({ file, ts: f.metadata.timestamp });
        cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
      });
    } catch (e) { cdp = null; }
    await page.goto(URL + '?seed=7');
    await page.waitForFunction(() => !!window.MatatuRush);
    await fontsReady(page); await sleep(300);
    const pre = await snap(page);
    const preRec = await page.evaluate(() => ({ hasRecorder: !!window.__rec.mr, chunks: window.__rec.chunks.length }));
    if (cdp) await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 82, maxWidth: 1280, maxHeight: 720, everyNthFrame: 2 });
    await sleep(250);
    await page.click('#btnDemo');
    const first = await waitFor(page, (x) => x.mode === 'running', 3000, 'demo click');
    const pa = mkPopupAudit();
    let since = 0, peak = 0, shotPop = false, demoFonts = null, last = first;
    const dEv = [], states = new Set();
    const demoClock = activeClock();
    while (demoClock.tick() < 40000) {
      const r = await read(page, since); last = r.s;
      for (const x of r.e) { dEv.push(x); since = x.i; }
      peak = Math.max(peak, last.audio.level); states.add(last.audio.state);
      const seen = popupAudit(last, pa);
      if (!demoFonts && last.time > 1) demoFonts = await fontAudit(page);
      if (!shotPop && seen && seen.horn && seen.fare && seen.beba) { shotPop = true; await page.screenshot({ path: path.join(SHOTS, '12-popups-fare-combo-hornready-desktop.png') }); }
      if (last.mode !== 'running' || last.time >= 21.2) break;
      await sleep(20);
    }
    const aud = await page.evaluate(() => window.__rec.stop());
    if (cdp) { await sleep(400); await cdp.send('Page.stopScreencast').catch(() => {}); }
    await ctx.close();
    const dp = dEv.filter((x) => x.type === 'pickup'), fired = last.audio.fired || {};
    notes.demoAudio = { seed: 7, simSeconds: last.time, pickups: dp.length, hornReadyEvents: dEv.filter((x) => x.type === 'hornReady').length, audioState: last.audio.state, statesSeen: Array.from(states), sequencerSteps: last.audio.steps, peakRms: peak, sfxFired: fired,
      popups: { frames: pa.frames, maxFloats: pa.maxFloats, comboAndFareFrames: pa.both, hornReadyWithPickupFrames: pa.hornWithPickup, slotFrames: pa.slotSeen, slotCopy: pa.copy } };
    console.log('  AUDIO  demo AudioContext state: ' + last.audio.state + ', sequencer steps: ' + last.audio.steps + ', peak RMS: ' + peak + ', sfx fired: ' + JSON.stringify(fired));
    check('audio', 'recording page: no AudioContext and no recorder before the click; the click on Watch demo starts audio (running, music on)', pre.audio.created === false && !preRec.hasRecorder && preRec.chunks === 0 && first.audio.created && first.audio.state === 'running' && first.audio.musicOn, { before: pre.audio.state, after: first.audio.state });
    check('audio', 'demo: output is audible and sfx come from real events (one pickup sfx per pickup, horn ready chime per hornReady)', peak > 0.01 && states.size === 1 && fired.pickup === dp.length && dp.length >= 5 && (fired.ready || 0) === dEv.filter((x) => x.type === 'hornReady').length && (fired.horn || 0) === dEv.filter((x) => x.type === 'horn').length, { peakRms: peak, fired, pickups: dp.length });
    check('popup', 'seed 7 demo: no two live floating popups (or the horn slot) overlap in any sampled frame', pa.frames > 50 && pa.overlaps.length === 0 && pa.floatOffRoad === 0, { frames: pa.frames, maxFloats: pa.maxFloats, overlaps: pa.overlaps });
    check('popup', 'seed 7 demo: combo (BEBA) and fare popups were visible in the same frame', pa.both > 0, { frames: pa.both });
    check('popup', 'seed 7 demo: HORN READY was visible at the same time as pickup text', pa.hornWithPickup > 0 && shotPop, { frames: pa.hornWithPickup });
    check('popup', 'seed 7 demo: HORN READY sits in its dedicated gutter slot: off the road, clear of the matatu sprite, never in the float stack', pa.slotSeen > 0 && pa.slotBad.length === 0 && pa.hornInFloat === 0 && Object.keys(pa.copy).every((k) => /^HORN (READY!?|CHARGING)$/.test(k)), { slotFrames: pa.slotSeen, copy: pa.copy, bad: pa.slotBad });
    check('text', 'demo HUD (short demo tag included): every visible text is at least 14 px', !!demoFonts && demoFonts.bad.length === 0, demoFonts && { nodes: demoFonts.n, min: demoFonts.min, bad: demoFonts.bad });

    let videoNote = 'not recorded', audioNote = 'no audio captured';
    if (frames.length > 30) {
      try {
        let list = 'ffconcat version 1.0\n';
        for (let i = 0; i < frames.length; i++) {
          const dur = i + 1 < frames.length ? Math.max(0.005, frames[i + 1].ts - frames[i].ts) : 0.04;
          list += 'file ' + path.basename(frames[i].file) + '\nduration ' + dur.toFixed(4) + '\n';
        }
        fs.writeFileSync(path.join(FRAMES, 'list.txt'), list);
        const mp4 = path.join(OUT, 'gameplay-demo.mp4');
        const args = ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(FRAMES, 'list.txt')];
        let hasAudio = false;
        if (aud && aud.b64 && aud.startedAt) {
          const webm = path.join(FRAMES, 'audio.webm');
          fs.writeFileSync(webm, Buffer.from(aud.b64, 'base64'));
          /* line the sound up with the picture: both clocks are wall-clock seconds */
          const off = aud.startedAt - frames[0].ts;
          args.push('-itsoffset', off.toFixed(3), '-i', webm, '-map', '0:v:0', '-map', '1:a:0', '-c:a', 'aac', '-b:a', '160k');
          hasAudio = true;
          audioNote = 'WebAudio destination recorded with MediaRecorder (opus, ' + Math.round(fs.statSync(webm).size / 1024) + ' KB), offset ' + off.toFixed(2) + ' s';
        } else audioNote = 'audio capture failed: ' + (aud && aud.error);
        args.push('-vf', 'fps=30,scale=1280:720', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', '-movflags', '+faststart', mp4);
        execFileSync('ffmpeg', args);
        const secs = frames[frames.length - 1].ts - frames[0].ts;
        videoNote = 'out/gameplay-demo.mp4 (' + frames.length + ' frames, ' + secs.toFixed(1) + ' s, ' + Math.round(fs.statSync(mp4).size / 1024) + ' KB, ' + (hasAudio ? 'with audio' : 'silent') + ')';
        if (hasAudio) {
          /* prove the muxed file really carries sound: stream present and not digital silence */
          const { spawnSync } = require('child_process');
          const probe = spawnSync('ffmpeg', ['-hide_banner', '-i', mp4, '-map', '0:a:0', '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
          const mean = /mean_volume:\s*(-?[\d.]+) dB/.exec(probe.stderr || ''), max = /max_volume:\s*(-?[\d.]+) dB/.exec(probe.stderr || '');
          notes.videoAudio = { note: audioNote, meanDb: mean ? +mean[1] : null, maxDb: max ? +max[1] : null };
          check('audio', 'out/gameplay-demo.mp4 has a muxed audio stream that is not silent (ffmpeg volumedetect)', !!mean && +mean[1] > -50 && !!max && +max[1] > -30, notes.videoAudio);
        } else check('audio', 'audio-on capture muxed into the recording', false, audioNote);
      } catch (e) { videoNote = 'encode failed: ' + String(e.message).slice(0, 200); }
    }
    fs.rmSync(FRAMES, { recursive: true, force: true });
    notes.video = videoNote;
    check('demo', 'gameplay recording saved', /gameplay-demo\.mp4/.test(videoNote), videoNote);
  }

  /* ===== 9. Phase 2 Career in the browser: Depot, Base, bank, purchase, failure modes (tests/career-browser.cjs) ===== */
  console.log('\n9. Career: Depot, Base, bank on crash and terminus, purchase, storage failure modes, stale tab, autopilot');
  await require('./career-browser.cjs').run(browser, { check, watch, snap, waitFor, drive, keySteer, fontAudit, fontsReady, sleep, activeClock, URL, OUT });

  /* ===== 10. Phase 3 in the browser: Map and route card layout, class lines, licence, arrival, combo cap, flags, zones ===== */
  console.log('\n10. Phase 3: Map tab, route card, licence purchase, hub arrival, Career combo cap, preview flags, yield zones (tests/career3-browser.cjs)');
  await require('./career3-browser.cjs').run(browser, { check, watch, snap, waitFor, drive, keySteer, fontAudit, fontsReady, sleep, activeClock, URL, OUT });

  /* ===== 11. Phase 4 in the browser: kanjo line and toggles, Permits, impound, receipt, inspections, a real catch ===== */
  console.log('\n11. Phase 4: risk toggles, Permits tab, Base impound and release, receipt, Papers in order, the overload pair, a real catch, the boom, the village loop (tests/career4-browser.cjs)');
  await require('./career4-browser.cjs').run(browser, { check, watch, snap, waitFor, drive, keySteer, fontAudit, fontsReady, sleep, activeClock, URL, OUT });

  /* ===== 12. Phase 5 in the browser: Crew and Respect, Base parts and kits, gates, conditions on the card and in the run ===== */
  console.log('\n12. Phase 5: Crew tab and respect, Base parts and kits, gates, route card conditions, first rain, rain, night and fog trips, layouts (tests/career5-browser.cjs)');
  await require('./career5-browser.cjs').run(browser, { check, watch, snap, waitFor, drive, keySteer, fontAudit, fontsReady, sleep, activeClock, URL, OUT });

  /* ===== 13. Phase 6 in the browser: the Headlights card, the padlock row, the purchase, gated and preview trips ===== */
  console.log('\n13. Phase 6: Headlights card states, Night lights lock, the padlock row on the Trip tab and the Map at four sizes, the purchase by real clicks, day-only real trips, preview trips, older saves (tests/career6-browser.cjs)');
  await require('./career6-browser.cjs').run(browser, { check, watch, snap, waitFor, drive, keySteer, fontAudit, fontsReady, sleep, activeClock, URL, OUT });

  /* ===== 14. Phase 7 in the browser: the Melody horn, the kit preview, the Settings sheet ===== */
  console.log('\n14. Phase 7: the Melody horn card and purchase by real clicks, the cabin view and sound previews on an owned, a not owned and an impounded van, the Settings sheet from the Crew tab and the pause sheet, low volume, reduced flash, layouts at four sizes (tests/career7-browser.cjs)');
  await require('./career7-browser.cjs').run(browser, { check, watch, snap, waitFor, drive, keySteer, fontAudit, fontsReady, sleep, activeClock, URL, OUT });

  /* ===== 15. Phase 8 in the browser: the 3-lane road, the pinch art, the signs and chevrons, the copy, the replay ===== */
  console.log('\n15. Phase 8: the 3-lane rural road and the pinch art at four sizes by day and at night, the banner, chips and screen-reader lines, the kerb and the move off the verge by real keys, Classic and town still four lanes, the replay in the browser, the feel-check shots (tests/career8-browser.cjs)');
  await require('./career8-browser.cjs').run(browser, { check, watch, snap, waitFor, drive, keySteer, fontAudit, fontsReady, sleep, activeClock, URL, OUT });
  console.log('\n16. Phase 9: lane O, the centre line, the oncoming traffic, the arrow and the bar at four sizes by day and at night, reduced flash, the keys and the tuk tuk labels, the Base cards and the tight views, the replay in the browser, the feel-check shots (tests/career9-browser.cjs)');
  await require('./career9-browser.cjs').run(browser, { check, watch, snap, waitFor, drive, keySteer, fontAudit, fontsReady, sleep, activeClock, URL, OUT });

  /* ===== 16. Test mode in the browser: the tag, the isolated save, the unlocks in the Depot, the reset ===== */
  console.log('\n16. Test mode: no tag and real keys without the flag; with ?testmode=1 the tag at three sizes clear of the controls, the Depot showing the unlocks, a Classic run and a purchase writing only test keys, the reset (tests/testmode-browser.cjs)');
  await require('./testmode-browser.cjs').run(browser, { check, watch, snap, waitFor, drive, keySteer, fontAudit, fontsReady, sleep, activeClock, URL, OUT });

  /* ===== 17. Revision 8.4 R2 in the browser: the HUD Respect chip, four sizes, Career only; the result-screen rows. ===== */
  console.log('\n17. Revision 8.4 R2: the HUD Respect chip on a Career trip at 320x568, 360x640, 844x390 and 390x844, hidden in Classic and preview and autopilot; the result-screen Respect DOM is present; 14 px minimum text (tests/respect2-browser.cjs)');
  await require('./respect2-browser.cjs').run(browser, { check, watch, snap, waitFor, drive, keySteer, fontAudit, fontsReady, sleep, activeClock, URL, OUT });

  /* ===== 18. Revision 8.4 R3 in the browser: Depot locked-card wording of spec 7.3 (part/kit/overlap and route/vehicle),
     tier tags on unlocked cards, test-mode gate bypass with the "Legend ya Mtaa (test)" tag, Crew tab Play row and
     ladder at 320x568, 360x640, 844x390 and 390x844. 14 px minimum text, no typographic dashes. ===== */
  console.log('\n18. Revision 8.4 R3: Depot locked-card wording (spec 7.3), tier tags, Crew tab Play row and ladder, test-mode Respect bypass at 320x568, 360x640, 844x390 and 390x844, 14 px minimum text (tests/respect3-browser.cjs)');
  await require('./respect3-browser.cjs').run(browser, { check, watch, snap, waitFor, drive, keySteer, fontAudit, fontsReady, sleep, activeClock, URL, OUT });

  /* ===== 19. Playtest fixes 1 to 3 in the browser, on the fake clock: the narrowing warning hold, priority, KEEP LEFT and
     the phone plate at four sizes; KEEP LEFT across pause, merge, lane opens, trip end and the next trip; the WAIT label
     clear of the buttons; the COMPLIANT chip clear of the fare; HORN READY! cleared on every vehicle; "None left". ===== */
  console.log('\n19. Playtest fixes 1 to 3: the narrowing warning (hold, priority, KEEP LEFT, phone plate) at 390x844, 320x568, 844x390 and 1280x720, KEEP LEFT lifecycle, WAIT label, COMPLIANT chip, HORN READY!, None left (tests/fixes13-browser.cjs)');
  await require('./fixes13-browser.cjs').run(browser, { check, watch, snap, waitFor, drive, keySteer, fontAudit, fontsReady, sleep, activeClock, URL, OUT });

  /* ===== 8. Contact sheet ===== */
  {
    const shots = fs.readdirSync(SHOTS).filter((f) => /^\d\d-.*\.png$/.test(f)).sort();
    const html = '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#07070f;color:#fff;font:600 15px system-ui,sans-serif;padding:18px}h1{font-size:22px;margin:0 0 14px}div{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start}figure{margin:0}img{height:340px;display:block;border:1px solid #444}figcaption{padding:5px 0;color:#b6ff3c}</style><h1>Matatu Rush: test screenshots</h1><div>' +
      shots.map((f) => '<figure><img src="screenshots/' + f + '"><figcaption>' + f + '</figcaption></figure>').join('') + '</div>';
    const tmp = path.join(OUT, 'contact-sheet.html');
    fs.writeFileSync(tmp, html);
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 900 } });
    const page = await ctx.newPage();
    await page.goto('file://' + tmp);
    await page.waitForLoadState('load');
    await page.screenshot({ path: path.join(OUT, 'contact-sheet.png'), fullPage: true });
    await ctx.close();
    fs.rmSync(tmp);
    const need = ['01-title-desktop.png', '02-gameplay-desktop.png', '03-pickup-combo-desktop.png', '05-gameover-desktop.png', '07-gameplay-phone.png'];
    check('shots', 'required screenshots and contact sheet exist', need.every((f) => shots.includes(f)) && fs.existsSync(path.join(OUT, 'contact-sheet.png')), shots);
  }

  await browser.close();

  /* ===== console report ===== */
  const clean = problems.consoleErrors.length === 0 && problems.pageErrors.length === 0 && problems.failedRequests.length === 0;
  check('console', 'no console errors, uncaught exceptions or failed requests in any page', clean, { consoleErrors: problems.consoleErrors.length, pageErrors: problems.pageErrors.length, failedRequests: problems.failedRequests.length, warnings: problems.consoleWarnings.length });
  check('offline', 'every request made by every page was file:// (no network)', problems.nonFileRequests.length === 0 && requestsSeen > 0, { requests: requestsSeen, nonFile: problems.nonFileRequests.length });
  fs.writeFileSync(path.join(OUT, 'console-errors.json'), JSON.stringify(Object.assign({ generated: new Date().toISOString(), pagesWatched, requestsSeen }, problems), null, 2));

  const failed = results.filter((r) => !r.ok);
  fs.writeFileSync(path.join(OUT, 'test-report.json'), JSON.stringify({
    generated: new Date().toISOString(), browser: browserName, url: URL,
    passed: results.length - failed.length, failed: failed.length, total: results.length, notes, stalls, results
  }, null, 2));
  console.log('\nMachine freezes seen by the harness heartbeat: ' + stalls.count + ' (' + Math.round(stalls.ms / 1000) + ' s in all, longest ' + Math.round(stalls.longest / 1000) + ' s). That time was taken off every wait budget; no call was retried.');
  console.log('\n' + (results.length - failed.length) + '/' + results.length + ' checks passed. Reports: out/test-report.json, out/console-errors.json');
  if (failed.length) { console.log('FAILED:\n' + failed.map((f) => ' - [' + f.group + '] ' + f.name + ' ' + f.detail).join('\n')); process.exit(1); }
})().catch((e) => { console.error('TEST RUN CRASHED:', e); process.exit(3); });
