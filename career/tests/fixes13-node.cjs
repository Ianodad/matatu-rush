#!/usr/bin/env node
/* Matatu Rush: playtest fixes 1 to 3, Node checks (no browser). EVAL-FIXES-1-3.md AC-7, AC-9, AC-10, AC-11, AC-12, AC-14
   (the code path), AC-1 to AC-3 (the code paths; the screen is in tests/fixes13-browser.cjs) and AC-19.
     AC-7  a safety pull-in that ends a burst within 0.5 s of its start gives the charge back, with no cooldown; the report's
           case (a checkpoint 0.15 s after the press) is replayed on the sim
     AC-9  the 7.5 s pocket hold of the playtest (h2b, van, Overlap tier 4, night: a boom over the free lanes and a slow
           cyclist in the only lane it leaves open) is replayed, and a grid of 333 hold cases shows no stop past 2.5 s and
           no hit during the burst or in the 1.5 s after it with no input
     strings, the internal reason key, Classic and the goldens untouched, no typographic dashes.
   Scripted cases clear the spawner and place entities by hand on a running game, like tests/career9-node.cjs.
   Run alone:  node tests/fixes13-node.cjs        (also run as section 0n of node tests/run-tests.cjs) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const FILES = ['js/core.js', 'js/game.js', 'js/data.js', 'js/progress.js'];
const SRC = FILES.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
const STEP = 1 / 120;
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
/* sha256 of tests/sim-golden.cjs since phase 6 (the 23 recorded golden hashes) and of js/core.js at ad3439c (Career store namespace hook, default-neutral; was db7bbee99f0e79cc1841461795ef283e219b093396329119a1ebef0d2bd028fd through f4d7d6a) */
const GOLDEN_FILE = '0cd24cfb45bcd4b0a14459c0fb0217467178c56265e38d7eec2e8a59e8250afc';
const CORE_FILE = 'ee20a56ccef8bbdbf551ccda29031c5a90cf7e50f6d83baeab7837434e1ac4c9';  /* fix r1: meta content "matatuRush" rejected. Was 0d695a0835a1d797f1c7a3cbea05bf63cae96b1005e64638c5846c94cc018cb6 at ad3439c..61a3561. */

function boot() {
  const store = {};
  const win = { location: { search: '' }, matchMedia: () => ({ matches: false }),
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } } };
  win.window = win;
  const ctx = vm.createContext({ window: win, console });
  for (const [f, s] of SRC) vm.runInContext(s, ctx, { filename: f });
  return win.MR;
}
const cfgOf = (D, route, vid, seed, up, cond) => D.runConfig(route, vid, seed, null, { up: up || {}, fit: {}, crew: {}, cond: cond || {} });
let nid = 70000;
const boda = (lane, d, kind, v) => ({ id: ++nid, type: 'boda', kind: kind || 'cruiser', lane, x: lane, d, v: v === undefined ? 2.6 : v, signal: 0, signalT: 0, weaveT: 1e9, spin: 0, vx: 0 });
const boom = (lane, d, span) => ({ id: ++nid, type: 'askari', lane, d, span: span || 2 });
/* a running Career game on the h2b 3-lane stretch (before the first sign), the spawner stopped, nothing on the road */
function bench(MR, o) {
  o = o || {};
  const D = MR.Data, g = MR.createGame();
  g.start(o.seed || 2, false, cfgOf(D, o.route || 'h2b', o.veh || 'van', o.seed || 2, { ovl: o.tier || 4 }, { tod: o.tod || 'night' }));
  g.nextRowAt = 1e9; g.ents.length = 0;
  g.dist = 40; g.speed = g.cfg.maxSpeed; g.baseSpeed = g.speed; g.lane = 1; g.px = 1;
  return g;
}
const evAfter = (g, s0) => g.log.filter((e) => e.i > s0);

/* one hold case: press overlap, 0.6 s later a boom over lanes 0 and 1 appears ahead and the cyclists ride; then 8 s more with
   no input after the burst ends */
function holdCase(MR, cycs, at) {
  const g = bench(MR);
  g.input('overlap', 'keyboard');
  let placed = false, held = 0, stop = 0, maxStop = 0, hitsIn = 0, offAt = -1, early = 0, phases = [];
  for (let i = 0; i < 120 * 60 && g.mode === 'running'; i++) {
    if (!placed && g.ov.phase !== 'off' && g.time - g.ov.startAt >= (at || 0.6)) {
      placed = true; g.ents.push(boom(0, 16, 2));
      for (const c of cycs) g.ents.push(boda(c.l, c.d, 'cycle', c.v));
    }
    const s0 = g.seq; g.step();
    const ph = g.ov.phase; if (phases[phases.length - 1] !== ph) phases.push(ph);
    if (ph === 'hold') held = Math.max(held, g.ov.holdT);
    if (ph !== 'off' && g.speed < 1e-6) { stop += STEP; maxStop = Math.max(maxStop, stop); } else stop = 0;
    for (const e of evAfter(g, s0)) if (e.type === 'hit') { if (offAt < 0) hitsIn++; else if (g.time - offAt < 1.5) early++; }
    if (placed && ph === 'off' && offAt < 0) offAt = g.time;
    if (offAt >= 0 && g.time - offAt > 8) break;
  }
  return { held: +held.toFixed(3), maxStop: +maxStop.toFixed(3), hitsIn, early, ended: offAt >= 0, phases: phases.join('>'), caps: g.ovStats.holdCaps, creeps: g.ovStats.creeps, follow: +g.ovStats.followTime.toFixed(2) };
}

function runChecks(check) {
  const G = 'fixes13';
  const MR = boot(), D = MR.Data;
  const main = fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8'), game = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8'),
    render = fs.readFileSync(path.join(ROOT, 'js/render.js'), 'utf8'), css = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');

  /* ---------- AC-7: the instant-cancel refund ---------- */
  {
    const res = {};
    for (const after of [0.15, 0.45, 0.6]) {
      const g = bench(MR, { tier: 4 });
      const c0 = g.ov.charges;
      g.input('overlap', 'keyboard');
      const c1 = g.ov.charges;
      let placed = false, refund = null, end = null;
      for (let i = 0; i < 120 * 10 && g.mode === 'running'; i++) {
        if (!placed && g.time - g.ov.startAt >= after - 1e-9) { placed = true; g.ents.push(boom(0, 18, 2)); }
        const s0 = g.seq; g.step();
        for (const e of evAfter(g, s0)) { if (e.type === 'overlapRefund') refund = e; if (e.type === 'overlapEnd') end = e; }
        if (end) break;
      }
      res[after] = { c0, c1, c2: g.ov.charges, refund: refund && refund.after, cool: Math.round(Math.max(0, g.ov.coolUntil - g.time) * 100) / 100, endReason: end && end.reason, refunded: end && end.refunded, stats: g.ovStats.refunds };
    }
    /* tier 1 (one charge): the refunded charge is usable again; the button would say Kanjo while the boom is in view */
    const g1 = bench(MR, { tier: 1 });
    g1.input('overlap', 'keyboard');
    let placed = false;
    for (let i = 0; i < 120 * 10 && g1.mode === 'running'; i++) {
      if (!placed && g1.time - g1.ov.startAt >= 0.15) { placed = true; g1.ents.push(boom(0, 18, 2)); }
      g1.step();
      if (placed && g1.ov.phase === 'off') break;
    }
    const why1 = g1.overlapWhy(), ch1 = g1.ov.charges;
    let whyLater = '';
    for (let i = 0; i < 120 * 8 && g1.mode === 'running'; i++) { g1.step(); if (g1.overlapWhy() === '') { whyLater = 'ready'; break; } }
    const r = res;
    check(G, 'AC-7 instant-cancel refund (chosen: refund, not refusal; the checkpoint does not exist yet when the button is pressed, the spawner places it after): a checkpoint appearing 0.15 s after the press (the playtest case) ends the burst at once and gives the charge back (tier 4: 2, 1 while out, 2 after), with no cooldown, an overlapRefund event and overlapEnd refunded true; at 0.45 s the same; at 0.6 s no refund and the normal 20 s cooldown. Tier 1: the one charge comes back, the reason is "Kanjo" while the boom is in view, then ready again',
      r[0.15].c0 === 2 && r[0.15].c1 === 1 && r[0.15].c2 === 2 && r[0.15].refund !== null && r[0.15].refund <= 0.5 && r[0.15].cool === 0 && r[0.15].refunded === true && r[0.15].endReason === 'kanjo' && r[0.15].stats === 1 &&
      r[0.45].c2 === 2 && r[0.45].refunded === true && r[0.6].c2 === 1 && r[0.6].refunded === false && r[0.6].cool > 19 && r[0.6].stats === 0 &&
      ch1 === 1 && why1 === 'Kanjo' && whyLater === 'ready', { res, tier1: { charges: ch1, why: why1, later: whyLater } });
  }

  /* ---------- AC-9: the 7.5 s hold, replayed and capped ---------- */
  {
    const play = holdCase(MR, [{ l: 2, d: 1.5, v: 1.1 }]);
    let n = 0, maxHeld = 0, maxStop = 0, over = 0, hitsIn = 0, early = 0, notEnded = 0, caps = 0, creeps = 0;
    const ds = []; for (let d = -4; d <= 14; d += 0.5) ds.push(d);
    for (const v of [1.1, 1.35, 1.6]) for (const d of ds) for (const second of [null, 1, 3]) {
      const cycs = [{ l: 2, d, v }];
      if (second !== null) cycs.push({ l: second === 3 ? 2 : 1, d: d + (second === 3 ? 3 : 0.4), v: 1.1 + (v - 1.1) / 2 });
      const r = holdCase(MR, cycs); n++;
      maxHeld = Math.max(maxHeld, r.held); maxStop = Math.max(maxStop, r.maxStop); if (r.maxStop > 2.5) over++;
      hitsIn += r.hitsIn; early += r.early; if (!r.ended) notEnded++; caps += r.caps; creeps += r.creeps;
    }
    const grid = { cases: n, maxHeld: +maxHeld.toFixed(3), maxStop: +maxStop.toFixed(3), stoppedOver2_5: over, hitsDuringBurst: hitsIn, hitsWithin1_5sAfter: early, notEnded, caps, creeps };
    module.exports.hold = { playtestCase: play, grid };
    check(G, 'AC-9 the playtest hold replayed on js/game.js (h2b, the van, Overlap tier 4, night; a boom over lanes 0 and 1 appears 0.6 s into the burst and a cyclist at 1.1 units/s rides 1.5 units ahead in lane 2, the only lane the boom leaves): the build before this fix held 7.475 s at a full stop (7.383 s stopped); now the hold ends at the 2.2 s cap, the vehicle is stopped at most 2.5 s, glides untouchable into lane 2 behind the cyclist and follows it at its pace, with no hit during the burst or after it',
      play.ended && play.maxStop <= 2.5 && play.held <= 2.2 + 2 * STEP && play.hitsIn === 0 && play.early === 0 && play.caps === 1 && /hold>glide>off/.test(play.phases) && play.follow > 0, play);
    check(G, 'AC-9 guard over ' + n + ' hold cases (one or two cyclists from 4 units behind to 14 ahead at 1.1, 1.35 and 1.6 units/s, beside and in the free lane): no case leaves the vehicle stopped more than 2.5 s on the oncoming side (longest ' + grid.maxStop + ' s; the build before this fix: 159 cases over 2.5 s, longest 12.38 s), every burst ends, no hit during a burst and none in the 1.5 s after it with no input',
      grid.stoppedOver2_5 === 0 && grid.maxStop <= 2.5 && grid.notEnded === 0 && grid.hitsDuringBurst === 0 && grid.hitsWithin1_5sAfter === 0 && grid.caps > 0, grid);
    const capOk = /OV_HOLD_CAP = 2\.2/.test(game) && /ov\.holdT >= OV_HOLD_CAP/.test(game) && /OV_CREEP/.test(game) && !/Math\.random|Date\.now|performance\.now/.test(game.slice(game.indexOf('function ovCapLane'), game.indexOf('function ovWhy')));
    check(G, 'AC-9 code guard: the cap is a fixed constant in js/game.js (OV_HOLD_CAP 2.2 s in hold, plus at most one held glide, keeps a stop within 2.5 s), the creep and the follow draw nothing from g.rng, Math.random or a clock', capOk);
  }

  /* ---------- the 200-trip safety net, overlap on, with the refund and the cap in play ---------- */
  {
    const routes = ['h2b', 'x12', 'h1b', 'h2a'], vehs = ['van', 'mpv'], tods = ['day', 'night'];
    let trips = 0, bursts = 0, refunds = 0, holds = 0, hitsIn = 0, maxStop = 0;
    for (let k = 0; k < 64; k++) {
      const route = routes[k % 4], veh = vehs[(k >> 2) % 2], tod = tods[(k >> 3) % 2], seed = 1 + k;
      const g = MR.createGame();
      g.start(seed, true, cfgOf(D, route, veh, seed, { ovl: 4 }, { tod }));
      trips++;
      let stop = 0;
      for (let i = 0; i < 120 * 400 && g.mode === 'running'; i++) {
        if (g.ov.phase === 'off' && g.overlapWhy() === '') g.input('overlap', 'keyboard');
        const s0 = g.seq; g.step();
        for (const e of evAfter(g, s0)) { if (e.type === 'hit' && g.ov.phase !== 'off') hitsIn++; }
        if (g.ov.phase !== 'off' && g.speed < 1e-6) { stop += STEP; maxStop = Math.max(maxStop, stop); } else stop = 0;
      }
      bursts += g.ovStats.bursts; refunds += g.ovStats.refunds; holds += g.ovStats.holds;
    }
    check(G, 'AC-7 and AC-9 on autopilot trips (' + trips + ' trips, MPV and van, Overlap tier 4, h1b, x12, h2a and h2b, day and night, overlap pressed whenever it can start): ' + bursts + ' bursts, ' + refunds + ' refunds, ' + holds + ' holds; no hit during a burst, no stop past 2.5 s',
      bursts > 100 && hitsIn === 0 && maxStop <= 2.5, { trips, bursts, refunds, holds, hitsIn, maxStop: +maxStop.toFixed(3) });
  }

  /* ---------- Classic and the goldens untouched ---------- */
  {
    const golden = sha(fs.readFileSync(path.join(ROOT, 'tests/sim-golden.cjs'), 'utf8')), core = sha(fs.readFileSync(path.join(ROOT, 'js/core.js'), 'utf8'));
    const g = MR.createGame(); g.start(42, true);
    while (g.mode === 'running' && g.time < 120) g.step();
    const noOv = g.ov === null && !('overlap' in g.snapshot());
    check(G, 'Classic and the goldens: tests/sim-golden.cjs keeps its phase 6 sha256 (no golden re-recorded) and js/core.js is the Career store-namespace file (ad3439c, default-neutral); a Classic run has no overlap state; every new overlap rule runs only with an overlap table (OV)',
      golden === GOLDEN_FILE && core === CORE_FILE && noOv && /if \(OV && g\.ov\.phase === 'off' && g\.ov\.follow >= 0\) ovFollowStep\(dt\);/.test(game), { golden, core });
  }

  /* ---------- strings (AC-10 to AC-12), the reason key (AC-11), the horn status (AC-14), the banner rules (AC-1 to AC-3) ---------- */
  {
    const has = (s) => main.indexOf(s) >= 0;
    check(G, 'AC-10 (Banja 8.1): mergeSay reads exactly "The right lane ended. You were moved into the left lane. Nothing lost." and the old "The matatu was moved" line is gone',
      has("mergeSay: 'The right lane ended. You were moved into the left lane. Nothing lost.'") && !/The matatu was moved/.test(main));
    check(G, 'AC-12 (Banja 9.2): startSay reads exactly "Overlap. You\'re on the other side. No fares while you\'re out there." and "untouched" is gone from the overlap copy',
      has('startSay: "Overlap. You\'re on the other side. No fares while you\'re out there."') && !/untouched/.test(main.slice(main.indexOf('var OVL_COPY'), main.indexOf('function pauseGame'))));
    const g = bench(MR, { tier: 1 }); g.ov.charges = 0;
    check(G, 'AC-11 (Banja 9.1): the player-facing reason for no charges left is "None left" (button text and its aria label both read OVL_COPY.why), while the internal reason key stays "Empty" in js/game.js (so the sim, the event log and the goldens do not move)',
      has("Empty: 'None left'") && !/why: \{[^}]*'Empty'/.test(main) && g.overlapWhy() === 'Empty' && /\(OVL_COPY\.why\[why\] \|\| why\)/.test(main) && /OVL_COPY\.why\[why\] \|\| ''/.test(main));
    check(G, 'AC-14: on every horn press that fires (a horn nitro or a plain hoot), main.js clears the HORN READY! status at once (R.clearStatus) before the TWENDE or HOOT banner; render.js clears the slot only when it still shows that line',
      (main.match(/if \(R\.clearStatus\) R\.clearStatus\('HORN READY!'\);/g) || []).length === 2 && /R\.clearStatus = function \(str\) \{ if \(slot && \(!str \|\| slot\.s === str\)\) slot = null; \};/.test(render));
    check(G, 'AC-1 to AC-3 code paths: the narrowing banner is a priority banner held NARROW_HOLD = 3.5 s with a plate; nothing replaces it, not even a forced trip-end banner (that one waits at the front of the queue); other banners wait in the queue, repeats merge, news banners are never dropped (only cheers whose news is on the HUD, after 2.5 s or past 8 waiting, counted); the KEEP LEFT reminder is read every frame from the sim\'s per-pinch event counter (sign sent, lane end not yet) and R.clearFx clears the queue and the reminder',
      /var NARROW_HOLD = 3\.5;/.test(main) && /\{ prio: true, plate: true, hold: NARROW_HOLD \}/.test(main) && /if \(R\.keepLeft\) R\.keepLeft\(keepLeftOn\(\)\);/.test(main) && /g\.laneEv\[i\] === 1/.test(main) &&
      /if \(banner && banner\.prio && !b\.prio\) \{/.test(render) && !/opt\.force\) bq\.length = 0/.test(render) && !/bq\.shift\(\); bqStats\.dropped\+\+/.test(render) && /if \(bq\[k\]\.deco\) \{ bq\.splice\(k, 1\)/.test(render) && /bq\.length = 0; keepLeft = false; keepBox = null;/.test(render) && /\{ force: true \}/.test(main));
    check(G, 'AC-13 code path: up to 420 px wide the COMPLIANT chip drops below the fare and BEST lines (css/style.css)', /@media \(max-width: 420px\) \{\s*\.hud-mid \.kbadge \{ margin-top: 38px; \}/.test(css));
  }

  /* ---------- AC-19: no typographic dashes or curly quotes in the files this fix wrote ---------- */
  {
    const files = ['js/main.js', 'js/render.js', 'js/game.js', 'css/style.css', 'tests/fixes13-node.cjs', 'tests/fixes13-browser.cjs', 'EVAL-FIXES-1-3.md'].filter((f) => fs.existsSync(path.join(ROOT, f)));
    const BAD = new RegExp('[\\u2013\\u2014\\u201c\\u201d]');
    const bad = files.filter((f) => BAD.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
    check(G, 'AC-19: no em or en dashes and no curly double quotes in js/main.js, js/render.js, js/game.js, css/style.css, the fixes13 tests and EVAL-FIXES-1-3.md', bad.length === 0, bad);
  }
}

if (require.main === module) {
  let pass = 0, fail = 0;
  const check = (group, name, ok, detail) => {
    if (ok) { pass++; console.log('  PASS [' + group + '] ' + name + (detail !== undefined ? '  -> ' + JSON.stringify(detail) : '')); }
    else { fail++; console.log('  FAIL [' + group + '] ' + name + ' -> ' + JSON.stringify(detail)); }
  };
  runChecks(check);
  console.log(pass + '/' + (pass + fail) + ' fixes 1 to 3 Node checks passed');
  process.exit(fail === 0 ? 0 : 1);
}
module.exports.runChecks = runChecks;
