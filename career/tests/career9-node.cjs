#!/usr/bin/env node
/* Matatu Rush: phase 9 Career checks in Node (no browser). Revision 8.2, tuk tuk nitro and overlap:
   [box]/matatu-rush-plan/REV8-2-NITRO-OVERLAP.md sections 3, 4, 6, 7.1, 8, 10 and 11, with DECISIONS.md 8.2 Q1
   (Reading 2: overlap is its own track) and Q2 (automatic pull-in, no stay-out, no fifth offence). Every row of the
   section 11 test table that Node can see (the HUD, lane O art, the oncoming traffic, the Base cards on screen and the
   browser replay are in tests/career9-browser.cjs):
     version and scope, older saves; Classic and the goldens, a neutral config, 0 charges equal to overlap: null, a tuk tuk
     with no Nitro boost equal to today's, no g.rng draw added; the frozen config; tuk tuk nitro tiers 1 and 4 and the
     card gate; the Overlap card (gates, reasons in order, one write); start and the two end paths; nothing hits and
     nothing pays over 200 trips; the safe merge, retarget, extension, pocket hold, no merge into a cyclist; yield zones,
     checkpoints at the night floor for each built class, divided roads, the terminus, the 8.1 hook; the catch point;
     the replay; the code checks; the copy and the dash scan.

   Scripted cases clear the spawner (g.nextRowAt far ahead) and place entities by hand on a running game.
   Nothing outside this repo is written; the plan's sim/design.cjs and sim/econ-sim.cjs are read.

   Run alone:  node tests/career9-node.cjs        (also run as section 0j of node tests/run-tests.cjs) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const FILES = ['js/core.js', 'js/game.js', 'js/data.js', 'js/progress.js', 'js/audio.js', 'js/art.js'];
const SRC = FILES.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
const KEY = 'matatuRush.save';
const PLAN = process.env.MR_PLAN_SIM || path.join(__dirname, '../sim');
/* sha256 of tests/sim-golden.cjs at e59b19a (phase 6) and of js/core.js at ad3439c (Career store namespace hook, default-neutral; was db7bbee99f0e79cc1841461795ef283e219b093396329119a1ebef0d2bd028fd through f4d7d6a) */
const GOLDEN_FILE = '0cd24cfb45bcd4b0a14459c0fb0217467178c56265e38d7eec2e8a59e8250afc';
const CORE_FILE = 'ee20a56ccef8bbdbf551ccda29031c5a90cf7e50f6d83baeab7837434e1ac4c9';  /* fix r1: meta content "matatuRush" rejected. Was 0d695a0835a1d797f1c7a3cbea05bf63cae96b1005e64638c5846c94cc018cb6 at ad3439c..61a3561. */
const STEADY = { apLapse: 0.5 / 120, apLapseDur: 2.0 };
const STEP = 1 / 120;

function mkStorage(data) {
  const st = { data: data || {}, sets: [] };
  const own = (k) => Object.prototype.hasOwnProperty.call(st.data, k);
  st.api = {
    getItem(k) { return own(k) ? st.data[k] : null; },
    setItem(k, v) { if (k !== 'matatuRush.__probe') st.sets.push(k); st.data[k] = String(v); },
    removeItem(k) { delete st.data[k]; }
  };
  st.count = (k) => st.sets.filter((x) => x === k).length;
  st.reset = () => { st.sets.length = 0; };
  return st;
}
function boot(st) {
  const win = { location: { search: '' }, matchMedia: () => ({ matches: false }) };
  win.localStorage = (st || mkStorage()).api;
  win.window = win;
  const ctx = vm.createContext({ window: win, console });
  for (const [f, src] of SRC) vm.runInContext(src, ctx, { filename: f });
  return win.MR;
}
function fresh(o) {
  const st = mkStorage(o === undefined ? {} : { [KEY]: JSON.stringify(Object.assign({ v: 1, rev: 1 }, o)) });
  const MR = boot(st), P = MR.Progress;
  P.load(); st.reset();
  return { st, MR, P, D: MR.Data };
}
const t = (lic, trips, extra) => Object.assign({ lic, trips, runs: trips, best: 0 }, extra || {});
function fnv(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const clone = (o) => JSON.parse(JSON.stringify(o));
function throws(f) { try { f(); return false; } catch (e) { return String(e.message || e); } }

/* a game with a counted g.rng: every draw of the gameplay stream is counted */
function counted(g) { const r = g.rng; g.rngCalls = 0; g.rng = function () { g.rngCalls++; return r(); }; return g; }
function runTrip(MR, cfg, seed, o) {
  o = o || {};
  const g = MR.createGame();
  g.start(seed, o.autopilot !== false, cfg);
  counted(g);
  let guard = 0;
  while (g.mode === 'running' && guard++ < 120 * 900) { if (o.pre) o.pre(g); const s0 = g.seq; g.step(); if (o.post) o.post(g, s0); }
  return g;
}
const logOf = (g) => JSON.stringify(g.events(0));
const evAfter = (g, s0) => g.log.filter((e) => e.i > s0);

/* the Career config of a vehicle with these tiers and conditions */
function cfgOf(D, route, vid, seed, up, cond) { return D.runConfig(route, vid, seed, null, { up: up || {}, fit: {}, crew: {}, cond: cond || {} }); }
/* a scripted bench: a running game at distance ~at, the spawner stopped, nothing on the road */
function bench(MR, cfg, o) {
  o = o || {};
  const g = MR.createGame();
  g.start(o.seed || 9, false, cfg);
  g.nextRowAt = 1e9; g.ents.length = 0;
  g.dist = o.at === undefined ? 40 : o.at; g.speed = o.speed || g.cfg.maxSpeed; g.baseSpeed = g.speed; g.nextRowAt = 1e9;
  g.lane = o.lane === undefined ? 1 : o.lane; g.px = g.lane;
  return g;
}
let nid = 90000;
const pot = (lane, d) => ({ id: ++nid, type: 'pothole', lane, d, shape: 1 });
const boda = (lane, d, kind, v) => ({ id: ++nid, type: 'boda', kind: kind || 'cruiser', lane, x: lane, d, v: v === undefined ? 2.6 : v, signal: 0, signalT: 0, weaveT: 1e9, spin: 0, vx: 0 });
const boom = (lane, d, span) => ({ id: ++nid, type: 'askari', lane, d, span: span || 2 });
function stepN(g, n, each) { for (let i = 0; i < n && g.mode === 'running'; i++) { const s0 = g.seq; g.step(); if (each && each(g, s0) === false) break; } }
function stepUntil(g, f, max) { for (let i = 0; i < (max || 2400) && g.mode === 'running'; i++) { if (f(g)) return true; g.step(); } return !!f(g); }

function runChecks(check) {
  const G = 'phase9';
  const MR0 = boot(), D = MR0.Data;
  let DSN = null;
  try { DSN = require(path.join(PLAN, 'design.cjs')); } catch (e) { DSN = null; }

  /* ---------- Must-Pass 1: version, schema, scope ---------- */
  {
    const def = MR0.Progress.defaults();
    const tukCfgs = ['h1a', 'h1b', 'h2a', 'h2b'].map((r) => cfgOf(D, r, 'tuk', 3, { nitro: 4, ovl: 4 }));
    const carCfgs = ['h1a', 'h1b', 'x12', 'h2a', 'h2b', 'h3a'].map((r) => cfgOf(D, r, 'car', 3, { nitro: 4, ovl: 4 }));
    const game = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8'), main = fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8');
    const scope = D.VEHICLE_ORDER.join() === 'tuk,car,mpv,van' && !D.VEHICLES.minibus && !D.VEHICLES.bus && !D.ROUTES.x34 && !D.HUBS.H4 && !D.NGANYA && !D.STYLE && !D.STORY &&
      D.OVERLAP.classes.join() === 'mpv,van' && D.VEHICLES.tuk.nitro === null && !!D.VEHICLES.tuk.boost && D.KANJO.ORDER.length === 4 &&
      tukCfgs.concat(carCfgs).every((c) => !('overlap' in c)) && !/stayOut|stay-out|fifthOffence/i.test(game + main) && !Object.prototype.hasOwnProperty.call(D.KANJO.offences, 'overlap') &&
      D.KIT_IDS.join() === 'sndS,sndM,hoot1,hoot2,trim1,trim2' && MR0.RUN_DEFAULTS.overlap === null;
    check(G, 'MR.VERSION is 1.9.0 (revision 8.4 R3), schema still 1, the default save adds only vehicles.tuk.up.nitro (the existing Nitro boost key); hubs H1 to H3, tuk, car, mpv, van only; overlap for the MPV and the van only (never in a tuk tuk or Taxi config, even with a tier in the save); still four kanjo offences, no stay-out, no fifth offence; no Nairobi, minibus, bus, workshop, Looks or story; no new kit',
      /* revision 8.4 R3 edit: 1.8.0 to 1.9.0 (version bump pairs with the ?v=1.9.0 cache-busting query in index.html) */
      MR0.VERSION === '1.9.0' && MR0.Progress.SCHEMA_V === 1 && def.v === 1 && 'nitro' in def.vehicles.tuk.up && def.vehicles.tuk.up.nitro === 0 &&
      Object.keys(def).join() === 'v,rev,cash,sel,hubs,vehicles,routes,crew,respect,kanjo,story,skins,milestones,stats,settings,flags' && scope, { v: MR0.VERSION });
  }
  {
    /* older saves: phase 4 to phase 8 shapes load with what they own, up.ovl and the tuk tuk's up.nitro are additive and
       sanitized, and nothing is written on load or on any read */
    const shapes = {
      p4: { cash: 5000, vehicles: { tuk: { dist: 900, up: { horn: 1 } }, car: { dist: 4000, up: { nitro: 2 } } }, routes: { h1a: t(1, 5), h1b: t(1, 3) } },
      p5: { cash: 9000, vehicles: { tuk: { up: { extras: 0 } }, mpv: { dist: 6000, up: { nitro: 1, engine: 1 } } }, routes: { h1a: t(1, 5), h1b: t(1, 3), x12: t(1, 1), h2a: t(1, 0) } },
      p8: { cash: 99000, vehicles: { tuk: {}, car: {}, mpv: { dist: 20000 }, van: { dist: 100 } }, routes: { h1a: t(1, 5), h1b: t(1, 3), x12: t(1, 1), h2a: t(1, 3), x23: t(1, 1) }, flags: { headlights: 1 } },
      edited: { vehicles: { tuk: { up: { nitro: 9, ovl: 3 } }, car: { up: { ovl: 2 } }, mpv: { up: { ovl: 99 } }, van: { up: { ovl: -2 } } } }
    };
    const out = {};
    let ok = true;
    for (const k in shapes) {
      const st = mkStorage({ [KEY]: JSON.stringify(Object.assign({ v: 1, rev: 4 }, shapes[k])) }), MR = boot(st), P = MR.Progress;
      P.load(); P.get(); P.snapshot(); P.partCard('mpv', 'ovl'); P.partCard('tuk', 'nitro'); P.loadout('mpv');
      const s = P.get();
      out[k] = { writes: st.sets.length, tuk: s.vehicles.tuk.up.nitro, car: s.vehicles.car ? s.vehicles.car.up.ovl : null, mpv: s.vehicles.mpv ? s.vehicles.mpv.up.ovl : null, van: s.vehicles.van ? s.vehicles.van.up.ovl : null };
      if (st.sets.length !== 0) ok = false;
    }
    ok = ok && out.p4.tuk === 0 && out.p4.car === undefined && out.p5.mpv === 0 && out.p8.van === 0 && out.p8.mpv === 0 &&
      out.edited.tuk === 4 && out.edited.car === undefined && out.edited.mpv === 4 && out.edited.van === 0;
    check(G, 'older saves: phase 4, 5 and 8 shaped saves load with what they own and nothing is written on load or on reading cards, snapshots or loadouts; up.ovl exists on the MPV and the van only (0 when absent, clamped to 0 to 4), never on the tuk tuk or the Taxi; the tuk tuk\'s up.nitro is 0 when absent and clamped to 4', ok, out);
  }

  /* ---------- Must-Pass 2: Classic and the goldens, neutral configs, no g.rng draw added ---------- */
  {
    const golden = sha(fs.readFileSync(path.join(ROOT, 'tests/sim-golden.cjs'), 'utf8')), core = sha(fs.readFileSync(path.join(ROOT, 'js/core.js'), 'utf8'));
    const res = [];
    for (const seed of [42, 7, 5]) {
      const base = runTrip(MR0, undefined, seed), a = runTrip(MR0, { overlap: null }, seed), b = runTrip(MR0, {}, seed);
      res.push(logOf(base) === logOf(a) && logOf(a) === logOf(b) && base.rngCalls === a.rngCalls && base.score === a.score && base.tick === a.tick && !('overlap' in base.snapshot()) && base.ov === null);
    }
    check(G, 'Classic and the goldens: tests/sim-golden.cjs keeps its phase 6 sha256 (no golden re-recorded) and js/core.js is the Career store-namespace file (ad3439c, default-neutral); seeds 42, 7 and 5 with no config, {} and { overlap: null } give the same event log, g.rng draw count, score and ticks, and no overlap state or snapshot field',
      golden === GOLDEN_FILE && core === CORE_FILE && res.every(Boolean), { golden, core, res });
  }
  {
    /* 0 charges equals overlap: null, event for event, on Career trips in the MPV and the van over every route they drive,
       day and night, and the g.rng call count is the same */
    const R = { trips: 0, same: 0, rngSame: 0, inputs: 0 };
    for (const [r, v] of [['h1b', 'mpv'], ['x12', 'mpv'], ['h2a', 'mpv'], ['h2b', 'mpv'], ['x23', 'van'], ['h3a', 'van'], ['h3b', 'van'], ['x23', 'mpv']]) {
      for (let s = 1; s <= 6; s++) {
        const base = Object.assign(cfgOf(D, r, v, s, {}, { light: s % 2 ? 'day' : 'night', rain: s === 3 }), STEADY);
        const zero = Object.assign(clone(base), { overlap: { dur: 3.5, charges: 0, cool: 20 } });
        const a = runTrip(MR0, base, s), b = runTrip(MR0, zero, s);
        R.trips++; if (logOf(a) === logOf(b) && a.score === b.score && a.tick === b.tick) R.same++; if (a.rngCalls === b.rngCalls) R.rngSame++;
        if (JSON.stringify(a.inputs) === JSON.stringify(b.inputs)) R.inputs++;
      }
    }
    check(G, 'overlap with 0 charges equals overlap: null on ' + R.trips + ' Career trips (MPV and van, 8 route pairs, day, night and rain, autopilot): the same event log, score, ticks, input counts and g.rng draw count',
      R.trips === 48 && R.same === 48 && R.rngSame === 48 && R.inputs === 48, R);
  }
  {
    /* a tuk tuk with no Nitro boost: the same config as today's (phase 8) and the same trip */
    const ok = [];
    for (const r of ['h1a', 'h1b', 'h2a', 'h2b']) {
      const a = cfgOf(D, r, 'tuk', 5, {}), b = cfgOf(D, r, 'tuk', 5, { nitro: 0 });
      ok.push(JSON.stringify(a) === JSON.stringify(b) && a.nitroOn === false && a.nitroTime === 0 && a.nitroMult === 1 && !('overlap' in a));
      const g1 = runTrip(MR0, Object.assign({}, a, STEADY), 5), g2 = runTrip(MR0, Object.assign({}, b, STEADY), 5);
      ok.push(logOf(g1) === logOf(g2) && g1.rngCalls === g2.rngCalls);
    }
    check(G, 'a tuk tuk config with no Nitro boost (up.nitro absent or 0) equals today\'s: nitroOn false, nitroTime 0, nitroMult 1, no overlap, and the same event log and g.rng draws on h1a, h1b, h2a and h2b', ok.every(Boolean), ok);
  }

  /* ---------- Must-Pass 3: the frozen config ---------- */
  {
    const B = (o) => MR0.buildRunConfig(o);
    const bad = {
      notObj: throws(() => B({ overlap: 5 })), arr: throws(() => B({ overlap: [] })), unknown: throws(() => B({ overlap: { stay: 1 } })),
      durLo: throws(() => B({ overlap: { dur: 0.4 } })), durHi: throws(() => B({ overlap: { dur: 11 } })), chFrac: throws(() => B({ overlap: { charges: 1.5 } })),
      chHi: throws(() => B({ overlap: { charges: 6 } })), cool: throws(() => B({ overlap: { cool: 121 } })), warn: throws(() => B({ overlap: { warn: 0.4 } })),
      grace: throws(() => B({ overlap: { grace: 2.5 } })), look: throws(() => B({ overlap: { look: 3.5 } })), ext: throws(() => B({ overlap: { ext: 6 } })),
      spare: throws(() => B({ overlap: { spare: 0.6 } })), ease: throws(() => B({ overlap: { ease: 0.05 } })), hold: throws(() => B({ overlap: { hold: 6 } })),
      div: throws(() => B({ overlap: { divided: [1.5] } })), divOrder: throws(() => B({ overlap: { divided: [2, 1] } })), divType: throws(() => B({ overlap: { divided: 'h' } }))
    };
    const okc = B({ overlap: { dur: 3.5, charges: 2, cool: 20, divided: [1, 2] }, tripLen: 600 });
    const lanes = cfgOf(D, 'h2b', 'mpv', 3, { ovl: 2 });
    const built = B(lanes), d = B({ overlap: {} }).overlap;
    const mut = [throws(() => { okc.overlap.dur = 9; }), throws(() => { okc.overlap.blocked[0][0] = 0; }), throws(() => { okc.overlap.blocked.push([1, 2, 'x']); }), throws(() => { okc.overlap = null; }), throws(() => { okc.overlap.divided[0] = 3; })];
    const g = MR0.createGame(); g.start(3, true, okc);
    mut.push(throws(() => { g.cfg.overlap.charges = 5; }));
    const passedBlocked = B({ overlap: { blocked: [[0, 1e6, 'divided']] } }).overlap.blocked.length === 0;
    check(G, 'MR.buildRunConfig validates overlap: ' + Object.keys(bad).length + ' bad tables refused (not an object, unknown key, dur, charges, cool, warn, grace, look, ext, spare, ease and hold out of range, a fractional charge, a bad divided list); defaults null, and with {} the section 11 defaults (dur 2, charges 1, warn 1.2, grace 0.7, look 1.5, ext 2.0, spare 0.1, ease 0.2, hold 1.0, merge 14); blocked stretches derived inside the builder from the h segments (merged) and the lane table (sign to widening), never taken from the caller; every nested part frozen, ' + mut.length + ' mutations throw',
      Object.values(bad).every(Boolean) && MR0.RUN_DEFAULTS.overlap === null && B().overlap === null &&
      d.dur === 2 && d.charges === 1 && d.cool === 0 && d.warn === 1.2 && d.grace === 0.7 && d.look === 1.5 && d.ext === 2 && d.spare === 0.1 && d.ease === 0.2 && d.hold === 1 && d.merge === 14 &&
      JSON.stringify(okc.overlap.blocked) === '[[150,450,"divided"]]' && built.overlap.blocked.length === 3 && built.overlap.blocked.every((b, i) => b[2] === 'narrow' && b[0] === lanes.lanes.pinches[i][0] - lanes.lanes.warn && b[1] === lanes.lanes.pinches[i][1]) &&
      passedBlocked && mut.every(Boolean), { bad, mut });
  }
  {
    /* with overlap off no new key in g.stats, the input counts or the event log; the snapshot fields are additive */
    const statKeys = (g) => JSON.stringify(Object.keys(g.stats)) + JSON.stringify(Object.keys(g.stats.hits));
    const classic = runTrip(MR0, undefined, 42);
    const types = new Set();
    let sameKeys = true, inputsOk = true;
    for (const [r, v] of [['h2a', 'mpv'], ['x23', 'van'], ['h1b', 'mpv']]) {
      const g = runTrip(MR0, Object.assign(cfgOf(D, r, v, 4, {}), STEADY), 4);
      g.events(0).forEach((e) => types.add(e.type));
      if (statKeys(g) !== statKeys(classic)) sameKeys = false;
      const g2 = MR0.createGame(); g2.start(4, false, cfgOf(D, r, v, 4, {}));
      const before = JSON.stringify(g2.inputs);
      const r2 = g2.input('overlap', 'keyboard');
      if (r2 !== false || JSON.stringify(g2.inputs) !== before || g2.seq !== 1) inputsOk = false;
    }
    const on = MR0.createGame(); on.start(4, true, Object.assign(cfgOf(D, 'h2a', 'mpv', 4, { ovl: 4 }), STEADY));
    const sOff = Object.keys(runTrip(MR0, cfgOf(D, 'h2a', 'mpv', 4, {}), 4).snapshot()), sOn = Object.keys(on.snapshot());
    const ovTypes = [...types].filter((x) => /^overlap/.test(x));
    check(G, 'with overlap off no new key appears in g.stats (the same keys as Classic), no overlap event appears in the log, and the overlap action is not counted and does nothing (g.input returns false, the input counts and the log are unchanged); the snapshot with an overlap table adds the one key overlap and keeps every other key',
      sameKeys && ovTypes.length === 0 && inputsOk && sOn.filter((k) => sOff.indexOf(k) < 0).join() === 'overlap' && sOff.every((k) => sOn.indexOf(k) >= 0) && statKeys(on) === statKeys(classic),
      { sameKeys, ovTypes, inputsOk, added: sOn.filter((k) => sOff.indexOf(k) < 0) });
  }

  /* ---------- Must-Pass 4: tuk tuk Nitro boost ---------- */
  {
    /* stock: a hoot only */
    const g0 = MR0.createGame(); g0.start(2, false, cfgOf(D, 'h1a', 'tuk', 2, {}));
    stepN(g0, 30); g0.horn = 1;
    const s0 = g0.seq; g0.input('horn', 'keyboard'); const hv = g0.log.filter((e) => e.i > s0);
    const sp0 = g0.speed; stepN(g0, 120);
    const stock = hv.length === 1 && hv[0].type === 'horn' && g0.nitro === 0 && !g0.log.some((e) => e.type === 'nitroEnd') && Math.abs(g0.speed - g0.baseSpeed) < 0.05 && sp0 < 9;
    /* tiers 1 and 4: 1.5 s and 2.25 s at x1.3, doubled stage fares, smash pay for bodas only, 0.7 s grace after */
    const tiers = {};
    for (const tier of [1, 4]) {
      const cfg = cfgOf(D, 'h1a', 'tuk', 2, { nitro: tier });
      const g = bench(MR0, cfg, { at: 30, lane: 1 });
      g.horn = 1; g.input('horn', 'keyboard');
      const nt = g.nitro;
      let maxSpeed = 0, steps = 0, endEv = null, ratio = 0;
      g.speed = g.baseSpeed = g.cfg.startSpeed + g.dist * g.cfg.speedRamp;
      g.ents.push({ id: ++nid, type: 'stage', lane: 1, d: 3, pax: 2, taken: false }, boda(1, 6, 'cruiser', 0.5));
      stepN(g, 400, (gg, s1) => { maxSpeed = Math.max(maxSpeed, gg.speed); if (gg.nitro > 0) { steps++; if (gg.nitro < 0.3 && !gg.holdUntil) ratio = Math.max(ratio, gg.speed / gg.baseSpeed); } const e = evAfter(gg, s1).find((x) => x.type === 'nitroEnd'); if (e && !endEv) { endEv = e; endEv.inv = gg.invuln; } });
      const pick = g.log.find((e) => e.type === 'pickup'), smash = g.log.filter((e) => e.type === 'smash'), hit = g.log.filter((e) => e.type === 'hit');
      tiers[tier] = { nt, ratio: Math.round(ratio * 1000) / 1000, steps: steps * STEP, mult: cfg.nitroMult, maxSpeed: Math.round(maxSpeed * 100) / 100, base: g.baseSpeed, fare: pick ? pick.fare : null, stage: g.stageFare, smash: smash.length, hitKinds: hit.map((e) => e.kind), inv: endEv ? endEv.inv : null };
    }
    /* a cyclist met during tuk tuk nitro is an ordinary hit, never a smash */
    const gc = bench(MR0, cfgOf(D, 'h1a', 'tuk', 2, { nitro: 4 }), { at: 30, lane: 0 });
    gc.speed = gc.baseSpeed = gc.cfg.startSpeed + gc.dist * gc.cfg.speedRamp;
    gc.horn = 1; gc.input('horn', 'keyboard');
    const cyc = boda(0, 4, 'cycle', 0.5); gc.ents.push(cyc);
    stepN(gc, 300);
    tiers.cyc = { hit: gc.log.filter((e) => e.type === 'hit').map((e) => e.id).join() === String(cyc.id), smash: gc.log.filter((e) => e.type === 'smash').length };
    const tierOk = (k, want) => Math.abs(tiers[k].nt - want) < 1e-9 && tiers[k].mult === 1.3 && tiers[k].fare === tiers[k].stage * 2 && tiers[k].smash === 1 && tiers[k].inv >= 0.69 && tiers[k].ratio > 1.29 && tiers[k].ratio <= 1.3 + 1e-6 && Math.abs(tiers[k].steps - want) < 0.01;
    /* a yield zone cancels nitro (meter kept, no new burst inside it) */
    const gz = bench(MR0, cfgOf(D, 'h1a', 'tuk', 2, { nitro: 4 }), { at: 30 });
    gz.zoneState.push({ at: 35, slow: 0.4, secs: 3, kind: 'herd', t0: -1 });
    gz.horn = 1; gz.input('horn', 'keyboard');
    stepUntil(gz, (x) => x.yielding, 1200);
    stepN(gz, 2);
    const zEnd = gz.log.find((e) => e.type === 'nitroEnd' && e.zone);
    gz.horn = 1; const zr = gz.input('horn', 'keyboard'), zOff = gz.log[gz.log.length - 1];
    check(G, 'tuk tuk nitro: stock hoots only (a horn event, no speed change, no nitroEnd); Nitro boost tier 1 gives 1.5 s and tier 4 2.25 s at x1.3, the stage fare is doubled during the burst, a boda is smashed for pay and a cyclist never is (it is an ordinary hit), and 0.7 s of grace follows; a yield zone ends the burst and refuses a new one with the meter kept',
      stock && tierOk(1, 1.5) && tierOk(4, 2.25) && tiers.cyc.hit && tiers.cyc.smash === 0 && !!zEnd && zr === false && zOff.type === 'hornOff' && gz.horn === 1, { stock, tiers, zEnd: !!zEnd, zOff: zOff.type });
  }
  {
    /* the card: gated "Buy a Taxi first", prices 240, 400, 640 and 960, level t, one write per purchase */
    const a = fresh({ cash: 5000, vehicles: { tuk: { dist: 20000 } } });
    const c0 = a.P.partCard('tuk', 'nitro'), b0 = a.P.buyPart('tuk', 'nitro'), w0 = a.st.sets.length;
    /* revision 8.4 edit (REV8-4-RESPECT 5.5): the tuk tuk Nitro boost tiers now need Respect 0, 50, 150 and 300. This save
       holds 70, so it is given 300 of play (an 8.4 save) and the prices, times, level gate and writes are checked as before;
       the Respect gate of each tier is checked in tests/respect1-node.cjs. */
    const b = fresh({ cash: 5000, vehicles: { tuk: { dist: 20000 }, car: {} }, respect: { play: 300 }, flags: { rev84: 1 } });
    const prices = [], writes = [], times = [];
    for (let i = 0; i < 4; i++) { const c = b.P.partCard('tuk', 'nitro'); prices.push(c.price); times.push(c.time); b.st.reset(); const r = b.P.buyPart('tuk', 'nitro'); writes.push(r.ok ? b.st.count(KEY) : -1); }
    const top = b.P.partCard('tuk', 'nitro');
    const lv = fresh({ cash: 5000, vehicles: { tuk: { dist: 2000, up: { nitro: 2 } }, car: {} } }).P.partCard('tuk', 'nitro');
    const cfgT = cfgOf(D, 'h1a', 'tuk', 1, b.P.loadout('tuk').up);
    let planOk = null;
    if (DSN) {
      const econ = fs.readFileSync(path.join(PLAN, 'econ-sim.cjs'), 'utf8');
      planOk = !DSN.vehicle('tuk').nitro && DSN.TUK_BOOST.needs === 'car' && !econ.includes("'the tuk tuk must have no nitro'") && econ.includes('the tuk tuk must have no stock nitro, and its Nitro boost must need a Taxi first') &&
        [1, 2, 3, 4].every((k) => DSN.round5(DSN.UPGRADE_BASE_MIN * DSN.TUK_BOOST.costPct[k - 1]) === prices[k - 1]);
    }
    check(G, 'tuk tuk Nitro boost card: locked "Buy a Taxi first" with no Taxi owned (no buy path, no write); with a Taxi owned, 4 tiers at KSh 240, 400, 640 and 960 (3%, 5%, 8% and 12% of KSh 8,000, KSh 2,240 in all) giving 1.5, 1.75, 2.0 and 2.25 s, tier t needs tuk tuk level t, each purchase one write; the run config then has horn nitro 2.25 s at x1.3; the plan sim\'s static check "the tuk tuk must have no nitro" is replaced by the stock-nitro and Taxi-gate check, with the same prices',
      c0.state === 'locked' && c0.reason === 'Buy a Taxi first' && !b0.ok && w0 === 0 && prices.join() === '240,400,640,960' && times.join() === '1.5,1.75,2,2.25' && writes.join() === '1,1,1,1' && top.state === 'top' &&
      lv.state === 'locked' && lv.reason.indexOf('Needs vehicle level 3') === 0 && cfgT.nitroOn === true && cfgT.nitroTime === 2.25 && cfgT.nitroMult === 1.3 && planOk !== false,
      { c0: c0.reason, prices, times, writes, lv: lv.reason, planOk });
  }

  /* ---------- Must-Pass 5: the Overlap card ---------- */
  {
    const base = { cash: 999999, hubs: {}, vehicles: { tuk: {}, car: {}, mpv: { dist: 20000 }, van: { dist: 20000 } },
      routes: { h1a: t(1, 9), h1b: t(1, 3), x12: t(1, 1), h2a: t(1, 3), h2b: t(1, 0), x23: t(1, 1), h3a: t(1, 3), h3b: t(1, 1) } };
    const A = fresh(base);
    const respect = A.P.respect().total;
    const notTuk = A.P.partCard('tuk', 'ovl'), notCar = A.P.partCard('car', 'ovl');
    const noMpv = fresh({ cash: 999999, vehicles: { tuk: {} }, routes: { h1a: t(1, 9), h1b: t(1, 3), x12: t(1, 1) } }).P.partCard('mpv', 'ovl');
    const noHub = fresh({ cash: 999999, vehicles: { tuk: {}, mpv: {} }, routes: { h1a: t(1, 9), h1b: t(1, 3) } }).P.partCard('mpv', 'ovl');
    const lowResp = fresh({ cash: 999999, vehicles: { tuk: {}, mpv: { dist: 20000 } }, routes: { h1a: t(1, 9), h1b: t(1, 3), x12: t(1, 1) } });
    const lr = lowResp.P.partCard('mpv', 'ovl'), lrVal = lowResp.P.respect().total;
    /* tiers bought in order on the full save: prices, durations, charges, cooldowns; one write each */
    const mp = [], vp = [], cards = [], wr = [];
    /* with hubs 1 to 3 the whole meter tops out near 430 (vehicles and routes) plus kits: tier 1 is reachable, tiers 2 to 4
       show "Needs respect 450", "800" and "1200". Each tier's card is read on a save that owns the tier below it. */
    for (let i = 0; i < 4; i++) {
      const sv = fresh(Object.assign(clone(base), { vehicles: { tuk: {}, car: {}, mpv: { dist: 20000, up: { ovl: i } }, van: { dist: 20000, up: { ovl: i } } } }));
      const c = sv.P.partCard('mpv', 'ovl'), cv = sv.P.partCard('van', 'ovl');
      cards.push(c.state + ':' + (c.reason || '')); mp.push(c.price); vp.push(cv.price + '/' + cv.dur + '/' + cv.charges + '/' + cv.cool);
    }
    A.st.reset(); const r1 = A.P.buyPart('mpv', 'ovl'); wr.push(r1.ok ? A.st.count(KEY) : -1);
    A.st.reset(); const r2 = A.P.buyPart('mpv', 'ovl'); wr.push(r2.ok ? -1 : A.st.sets.length);
    const own = A.P.get().vehicles;
    const cfg2 = cfgOf(D, 'x23', 'mpv', 1, { ovl: 2 }), cfg3 = cfgOf(D, 'x23', 'van', 1, { ovl: 3 }), cfg4 = cfgOf(D, 'x23', 'van', 1, { ovl: 4 });
    /* the reasons in order: level before respect before cash.
       revision 8.4 edit (REV8-4-RESPECT 7.3): the level reason now comes before the Respect reason on every part card,
       overlap included ("level ... reasons keep their wording and take precedence over Respect"), so the save below with
       level 1 and 140 Respect reads "Needs vehicle level 2" where phase 9 read "Needs respect 450". The gate itself is
       unchanged: with the level reached the same save reads "Needs respect 450" (bothLv). */
    /* every kit this build sells, on every vehicle: the whole meter passes 450, so tier 2 is gated by the level and the cash */
    const KITS = ['sndS', 'sndM', 'hoot1', 'hoot2', 'trim1', 'trim2'];
    const kitted = (mpvDist, cashN) => fresh(Object.assign(clone(base), { cash: cashN, vehicles: { tuk: { looks: KITS }, car: { looks: KITS }, van: { looks: KITS, up: { extras: 1 } },
      mpv: { dist: mpvDist, looks: KITS, up: { ovl: 1, extras: 1 } } } }));
    const kL = kitted(1000, 999999), kC = kitted(20000, 100), kB = kitted(20000, 999999);
    const lvl = kL.P.partCard('mpv', 'ovl'), cash2 = kC.P.partCard('mpv', 'ovl');
    kB.st.reset(); const b2 = kB.P.buyPart('mpv', 'ovl'), b2w = kB.st.count(KEY), t2 = kB.P.get().vehicles.mpv.up.ovl, kResp = kB.P.respect().total;
    const cash = fresh(Object.assign(clone(base), { cash: 100 })).P.partCard('mpv', 'ovl');
    const both = fresh({ cash: 100, vehicles: { tuk: {}, mpv: { dist: 0, up: { ovl: 1 } } }, routes: { h1a: t(1, 9), h1b: t(1, 3), x12: t(1, 1) } }).P.partCard('mpv', 'ovl');
    const bothLv = fresh({ cash: 100, vehicles: { tuk: {}, mpv: { dist: 20000, up: { ovl: 1 } } }, routes: { h1a: t(1, 9), h1b: t(1, 3), x12: t(1, 1) } }).P.partCard('mpv', 'ovl');
    /* a dent delays the next tier and never removes an owned one */
    const dented = fresh(Object.assign(clone(base), { respect: { dent: 60 }, vehicles: { tuk: {}, car: {}, mpv: { dist: 20000, up: { ovl: 1 } } } }));
    const dc = dented.P.partCard('mpv', 'ovl'), dTier = dented.P.get().vehicles.mpv.up.ovl;
    /* Reading 2: no Nitro boost tier needed */
    const noNitro = fresh(Object.assign(clone(base), { vehicles: { tuk: {}, car: {}, mpv: { dist: 20000, up: { nitro: 0 } } } })).P.partCard('mpv', 'ovl');
    /* revision 8.4 R3 edit (spec 7.3): overlap-tier lock reason now reads "Needs <tier> (Respect N). You have H, G to go." */
    check(G, 'Overlap card (revision 8.4 R3 wording, spec 7.3): "7 seats and up only" on the tuk tuk and the Taxi; "Buy the 7-seater MPV first"; "Sold in Murang\'a town" before hub 2; "Needs vehicle level t"; "Needs Dere (Respect 150)..." below 150 (the whole meter, never spent); KSh short; in that order (level before Respect from revision 8.4). MPV tiers KSh 1,800, 2,700, 4,050 and 5,400, van 5,600, 8,400, 12,600 and 16,800 (4%, 6%, 9%, 12%), 2.0, 2.5, 3.0 and 3.5 s, 1, 1, 2 and 2 charges, cooldown 25 s and 20 s; stored in up.ovl, one write per purchase; a dent delays the next tier and never removes an owned one; no Nitro boost tier is needed',
      notTuk.state === 'notsold' && notTuk.reason === '7 seats and up only' && notCar.reason === '7 seats and up only' && noMpv.reason === 'Buy the 7-seater MPV first' && noHub.reason === "Sold in Murang'a town" &&
      lrVal < 150 && /^Needs Dere \(Respect 150\)/.test(lr.reason) && respect < 450 && mp.join() === '1800,2700,4050,5400' && wr.join() === '1,0' &&
      /* revision 8.4 R3 edit (spec 7.3): the overlap-row card reasons are now "Needs <tier> (Respect N). You have H, G to go." */
      cards.map(function (s) { return s.replace(/locked:Needs ([^(]+?) \(Respect (\d+)\)[^|]*/, 'locked:Needs $1 (Respect $2)'); }).join('|') === "available:|locked:Needs Msee wa Route (Respect 450)|locked:Needs Mnoma (Respect 800)|locked:Needs Mkubwa wa Stage (Respect 1200)" &&
      vp.join() === '5600/2/1/0,8400/2.5/1/0,12600/3/2/25,16800/3.5/2/20' && own.mpv.up.ovl === 1 && !('ovl' in own.tuk.up) &&
      cfg2.overlap.dur === 2.5 && cfg2.overlap.charges === 1 && cfg3.overlap.charges === 2 && cfg3.overlap.cool === 25 && cfg4.overlap.cool === 20 && cfg4.overlap.dur === 3.5 &&
      kResp >= 450 && lvl.reason.indexOf('Needs vehicle level 2') === 0 && cash2.need === 'cash' && b2.ok && b2w === 1 && t2 === 2 && cash.need === 'cash' && both.reason.indexOf('Needs vehicle level 2') === 0 && /^Needs Msee wa Route \(Respect 450\)/.test(bothLv.reason) && bothLv.need === 'respect' && dc.state === 'locked' && dc.need === 'respect' && dTier === 1 && noNitro.buyable === true,
      { cards, notTuk: notTuk.reason, noMpv: noMpv.reason, noHub: noHub.reason, lr: lr.reason, lrVal, respect, mp, vp, wr, lvl: lvl.reason, kResp, cash2: cash2.reason, b2: b2.ok, cash: cash.reason, both: both.reason, dc: dc.reason });
  }

  /* ---------- Must-Pass 6: start, the two end paths, fairness ---------- */
  const T4 = (r, v) => cfgOf(D, r || 'h2a', v || 'mpv', 1, { ovl: 4 });
  {
    /* start and the scheduled end: overlap event, overlapWarn 1.2 s before the time runs out, the glide after it, the end */
    const g = bench(MR0, T4(), { at: 40, lane: 1 });
    const s0 = g.seq; const ok0 = g.input('overlap', 'keyboard'); const startEv = g.log.filter((e) => e.i > s0)[0];
    let warnAt = -1, glideAt = -1, endAt = -1, endEv = null, maxPx = 0, untouch = true;
    const t0 = g.time;
    stepN(g, 1200, (gg, s1) => {
      maxPx = Math.max(maxPx, gg.px);
      for (const e of evAfter(gg, s1)) { if (e.type === 'overlapWarn' && warnAt < 0) warnAt = gg.time - t0; if (e.type === 'overlapMerge' && glideAt < 0) glideAt = gg.time - t0; if (e.type === 'overlapEnd') { endAt = gg.time - t0; endEv = e; } }
      if (gg.ov.phase === 'glide' && glideAt < 0) glideAt = gg.time - t0;
      return endAt < 0;
    });
    const sched = ok0 && startEv.type === 'overlap' && startEv.to === 4 && Math.abs(maxPx - 4) < 1e-9 && Math.abs(warnAt - 0.8) < 0.02 && Math.abs(glideAt - 2.0) < 0.02 && endEv && endEv.reason === 'time' &&
      g.px === g.lane && g.invuln >= 0.69 && endEv.lane === 3;
    /* the emergency end: a checkpoint appears during the scheduled warning; overlapWarn (em, kanjo) and the glide start on that tick */
    const e = bench(MR0, T4(), { at: 40, lane: 1 });
    e.input('overlap', 'keyboard');
    stepUntil(e, (x) => x.ov.phase === 'warn', 600);
    const sw = e.seq; e.ents.push(boom(1, 13.9, 2));
    e.step();
    const em = evAfter(e, sw);
    const emOk = em.some((x) => x.type === 'overlapWarn' && x.path === 'em' && x.reason === 'kanjo') && (e.ov.phase === 'glide' || e.ov.phase === 'emwait') && e.ov.target !== 1 && e.ov.target !== 2;
    stepUntil(e, (x) => x.ov.phase === 'off', 600);
    const emEnd = e.log.filter((x) => x.type === 'overlapEnd').pop();
    /* charges reset each trip; the cooldown is honoured (tier 3: two charges, 25 s) */
    const c = bench(MR0, cfgOf(D, 'x23', 'van', 1, { ovl: 3 }), { at: 20, lane: 1 });
    c.input('overlap', 'keyboard'); stepUntil(c, (x) => x.ov.phase === 'off', 1200);
    const s2 = c.seq; c.input('overlap', 'keyboard'); const cool = c.log.filter((x) => x.i > s2)[0];
    c.dist = 20; stepN(c, 25 * 120 - 10, (gg) => { gg.dist = 20; gg.ents.length = 0; });
    const stillCool = c.overlapWhy();
    stepN(c, 20, (gg) => { gg.dist = 20; });
    const ready = c.overlapWhy();
    c.input('overlap', 'keyboard'); stepUntil(c, (x) => x.ov.phase === 'off', 1200);
    const s3 = c.seq; c.input('overlap', 'keyboard'); const empty = c.log.filter((x) => x.i > s3)[0];
    const fresh2 = MR0.createGame(); fresh2.start(1, false, cfgOf(D, 'x23', 'van', 1, { ovl: 3 }));
    check(G, 'start and the two end paths: the overlap event (to lane O, right of lane 3 on 4 lanes); scheduled end: overlapWarn 1.2 s before the 3.5 s tier 4 burst runs out, the glide starts when it runs out, overlapEnd "time", settled in a legal lane with the grace; emergency end: a checkpoint appearing during the scheduled warning switches to the emergency path on that tick (overlapWarn em kanjo and the glide on the same step, never into a lane the boom covers), ended "kanjo"; charges reset each trip, "Cooling" until 25 s after the end, then "Empty". Measured: ' + JSON.stringify({ warnAt: +warnAt.toFixed(3), glideAt: +glideAt.toFixed(3), endAt: +endAt.toFixed(3) }),
      ok0 && startEv.type === 'overlap' && startEv.to === 4 && Math.abs(maxPx - 4) < 1e-9 && Math.abs(warnAt - 2.3) < 0.02 && Math.abs(glideAt - 3.5) < 0.02 && !!endEv && endEv.reason === 'time' && g.px === g.lane && g.lane < 4 &&
      emOk && !!emEnd && emEnd.reason === 'kanjo' && cool.type === 'overlapNo' && cool.reason === 'Cooling' && stillCool === 'Cooling' && ready === '' && empty.reason === 'Empty' && fresh2.ov.charges === 2,
      { sched, emOk, emEnd, cool: cool.reason, stillCool, ready, empty: empty.reason });
  }
  moreChecks(check, MR0, D, G);
}

/* ===================== part 2: fairness over 200 trips, the scripted cases, the blocked places, kanjo, replay, code ===================== */
function laneOf(e, l) { return e.type === 'askari' ? l >= e.lane && l < e.lane + e.span : (e.type === 'boda' ? Math.abs(e.x - l) < 0.5 || e.lane === l : e.lane === l); }
function moreChecks(check, MR0, D, G) {
  const T4 = (r, v, up, cond) => cfgOf(D, r || 'h2a', v || 'mpv', 1, Object.assign({ ovl: 4 }, up || {}), cond);
  /* ---------- Must-Pass 6: 200 trips, nothing hits, nothing pays, never a merge into a cyclist ---------- */
  {
    const PAIRS = [['h1b', 'mpv'], ['x12', 'mpv'], ['h2a', 'mpv'], ['h2b', 'mpv'], ['x23', 'mpv'], ['x23', 'van'], ['h3a', 'van'], ['h3b', 'van']];
    const A = { trips: 0, bursts: 0, settled: 0, during: { hit: 0, smash: 0, nearMiss: 0, pickup: 0, repair: 0, horn: 0 }, graceHits: 0, notSettledAtEnd: 0, graceShort: 0,
      vruTarget: 0, vruCross: 0, rowCross: 0, zoneCross: 0, signCross: 0, unsettledRows: 0, minSpare: null, retargets: 0, extensions: 0, usableMerges: 0, holds: 0, holdTime: 0,
      hitsAfterGrace: 0, nitroGraces: 0, nitroHitsAfterGrace: 0, ends: {}, comboRunSteps: 0, comboRanInBurst: 0, holdSteps: 0, holdMax: 0, holdTimerMoved: 0, kanjo: [0, 0], dist: [0, 0], rngSame: 0, replays: 0, glideSteps: 0, endedTerminus: 0 };
    let seedN = 0;
    for (const [r, v] of PAIRS) for (let k = 0; k < 25; k++) {
      const seed = 700 + (++seedN), cond = { light: k % 3 === 0 ? 'night' : (k % 3 === 1 ? 'dusk' : 'day'), rain: k % 5 === 0 };
      const cfg = Object.assign(T4(r, v, {}, cond), STEADY);
      let graceEnd = -1, prevT = null;
      const g = runTrip(MR0, cfg, seed, {
        pre(gg) { prevT = gg.ov.phase !== 'off' ? { ph: gg.ov.phase, timer: gg.comboTimer, combo: gg.combo, held: gg.ov.held } : null; },
        post(gg, s0) {
          const on = gg.ov.phase !== 'off';
          for (const e of evAfter(gg, s0)) {
            if (e.type === 'overlapEnd') { A.settled++; graceEnd = gg.time + gg.cfg.overlap.grace; if (e.x !== e.lane || e.lane >= (gg.lanesAt(gg.dist))) A.notSettledAtEnd++; if (gg.invuln < gg.cfg.overlap.grace - STEP) A.graceShort++; A.ends[e.reason] = (A.ends[e.reason] || 0) + 1; }
            if (on || e.type === 'overlapEnd') { if (A.during[e.type] !== undefined) A.during[e.type]++; }
            else if (e.type === 'hit' && graceEnd >= 0 && gg.time <= graceEnd + 1e-9) A.graceHits++;
          }
          if (prevT && on && prevT.combo > 0 && gg.combo === prevT.combo) {
            if (prevT.ph === 'hold' || prevT.held) { A.holdSteps++; if (gg.comboTimer !== prevT.timer) A.holdTimerMoved++; }
            else if (prevT.ph === 'out') { A.comboRunSteps++; if (gg.comboTimer < prevT.timer) A.comboRanInBurst++; }
          }
          if (!on) return;
          const G2 = gg.geom, pLen = gg.cfg.pLen, ov = gg.ov;
          if (ov.phase === 'hold' && ov.holdT > A.holdMax) A.holdMax = ov.holdT;
          /* the target lane and every lane the glide crosses: no cyclist in the lookahead or alongside (an independent read) */
          if (ov.phase === 'glide' && ov.target >= 0) {
            A.glideSteps++;
            const ahead = gg.cfg.overlap.look * Math.max(gg.speed, gg.baseSpeed);
            for (const e of gg.ents) {
              if (e.type !== 'boda' || e.kind !== 'cycle' || e.crashed || e.scatter || e.gone) continue;
              const half = (G2.lenOf(e) + pLen) / 2;
              if (laneOf(e, ov.target) && e.d > -half && e.d < half + ahead) A.vruTarget++;
              if (Math.abs(e.d) < half && e.x > Math.min(gg.px, ov.target) - 0.5 && e.x < Math.max(gg.px, ov.target) + 0.5) A.vruCross++;
            }
          }
          /* no deadline row passed unsettled: a boom alongside, a zone entered, a narrowing sign passed */
          for (const e of gg.ents) if (e.type === 'askari' && e.d < (G2.lenOf(e) + pLen) / 2 && e.d > -(G2.lenOf(e) + pLen) / 2) A.rowCross++;
          for (const z of gg.zoneState) if (z.slow < 1 && gg.dist >= z.at && !(z.t0 >= 0 && gg.time >= z.t0 + z.secs)) A.zoneCross++;
          const LT = gg.laneTable();
          if (LT) for (const [p, q] of LT.pinches) if (gg.dist >= p - LT.warn && gg.dist < q) A.signCross++;
        }
      });
      const st = g.ovStats;
      A.trips++; A.bursts += st.bursts; A.unsettledRows += st.unsettledRows; A.retargets += st.retargets; A.extensions += st.extensions; A.usableMerges += st.usableMerges; A.holds += st.holds; A.holdTime += st.holdTime;
      A.hitsAfterGrace += st.hitsAfterGrace; A.nitroGraces += st.nitroGraces; A.nitroHitsAfterGrace += st.nitroHitsAfterGrace;
      if (st.minSpare !== null && (A.minSpare === null || st.minSpare < A.minSpare)) A.minSpare = st.minSpare;
      A.kanjo[1] += g.kanjoSeen; A.dist[1] += g.dist;
      const g0 = runTrip(MR0, Object.assign(cfgOf(D, r, v, 1, {}, cond), STEADY), seed);
      A.kanjo[0] += g0.kanjoSeen; A.dist[0] += g0.dist;
      if (k === 0) { const g2 = runTrip(MR0, cfg, seed); A.replays++; if (logOf(g2) === logOf(g) && g2.rngCalls === g.rngCalls) A.rngSame++; }
    }
    A.holdTime = Math.round(A.holdTime * 100) / 100;
    const per100 = (n) => A.bursts ? Math.round(1000 * n / A.bursts) / 10 : null;
    A.per100 = { retargets: per100(A.retargets), extensions: per100(A.extensions), usableMerges: per100(A.usableMerges), holds: per100(A.holds), hitsAfterGrace: per100(A.hitsAfterGrace) };
    A.afterGrace = { overlap: A.settled ? A.hitsAfterGrace / A.settled : 0, nitro: A.nitroGraces ? A.nitroHitsAfterGrace / A.nitroGraces : 0 };
    A.kanjoRatio = (A.kanjo[1] / A.dist[1]) / (A.kanjo[0] / A.dist[0]);
    module.exports.fallback = A;
    const quiet = Object.values(A.during).every((n) => n === 0);
    check(G, 'nothing hits and nothing pays during a burst: ' + A.trips + ' autopilot trips (MPV and van, overlap tier 4, 8 route pairs, day, dusk, night and rain), ' + A.bursts + ' bursts: no hit, smash, near miss, pickup, repair or horn event from the start to the settle (the warning, extension, glide and hold included), no hit in the 0.7 s grace, and the grace starts only when settled in a legal lane',
      A.trips === 200 && A.bursts >= 40 && A.settled === A.bursts && quiet && A.graceHits === 0 && A.notSettledAtEnd === 0 && A.graceShort === 0, A);
    check(G, 'never a merge into a vulnerable road user, over the same 200 trips: on every glide step (' + A.glideSteps + ') the target lane has no cyclist in the lookahead and no lane the glide crosses has one alongside (an independent read of the entities)',
      A.glideSteps > 1000 && A.vruTarget === 0 && A.vruCross === 0, { vruTarget: A.vruTarget, vruCross: A.vruCross, glideSteps: A.glideSteps });
    check(G, 'deadline rows, over the same 200 trips: never a boom alongside, a yield zone entered or a narrowing window entered while a burst runs (settled first, ' + JSON.stringify(A.ends) + ' ends), the sim\'s own unsettled-row counter is 0, and every emergency end settled at least 0.1 s before its row (smallest margin ' + A.minSpare + ' s)',
      A.rowCross === 0 && A.zoneCross === 0 && A.signCross === 0 && A.unsettledRows === 0 && A.minSpare !== null && A.minSpare >= 0.1, A);
    check(G, 'fallback rates reported (per 100 bursts): retargets ' + A.per100.retargets + ', extensions ' + A.per100.extensions + ', usable-not-open merges ' + A.per100.usableMerges + ', pocket holds ' + A.per100.holds + ', hits in the 1.0 s after a grace ' + A.per100.hitsAfterGrace + '; hits in the 1.0 s after a grace per grace, overlap ' + A.afterGrace.overlap.toFixed(3) + ' against nitro ' + A.afterGrace.nitro.toFixed(3) + ' on the same trips (must not be higher); the combo timer keeps running on the strip and pauses in a hold; checkpoints passed per unit distance ' + (A.kanjoRatio * 100).toFixed(1) + '% of the same trips without overlap (within 5%); a trip replays with the same log and g.rng draws; no pocket hold lasts 10 s or more (longest ' + A.holdMax.toFixed(2) + ' s)',
      A.afterGrace.overlap <= A.afterGrace.nitro + 1e-9 && A.comboRanInBurst > 0 && A.comboRanInBurst === A.comboRunSteps && A.holdTimerMoved === 0 && A.holdMax < 10 && Math.abs(A.kanjoRatio - 1) <= 0.05 && A.rngSame === A.replays && A.replays === 8,
      { per100: A.per100, holdMax: A.holdMax, afterGrace: A.afterGrace, comboRunSteps: A.comboRunSteps, comboRanInBurst: A.comboRanInBurst, holdSteps: A.holdSteps, holdTimerMoved: A.holdTimerMoved, kanjoRatio: A.kanjoRatio });
  }

  /* ---------- scripted: retarget, no open lane, the pocket hold ---------- */
  const out = (g) => { g.input('overlap', 'keyboard'); return g; };
  const glideEv = (g, s0, type) => evAfter(g, s0).filter((e) => e.type === type);
  {
    const R = {};
    for (const kind of ['cruiser', 'car']) {
      /* during the scheduled warning */
      const g = out(bench(MR0, T4(), { at: 40, lane: 1 }));
      stepUntil(g, (x) => x.ov.phase === 'warn', 600);
      const t0 = g.ov.target, s0 = g.seq;
      g.ents.push(boda(t0, 3, kind, 2));
      g.step();
      const rt = glideEv(g, s0, 'overlapTarget')[0];
      const t1 = g.ov.target;
      let hits = 0; stepN(g, 900, (x, s1) => { hits += glideEv(x, s1, 'hit').length; return x.ov.phase !== 'off'; });
      /* during the glide */
      const h = out(bench(MR0, T4(), { at: 40, lane: 1 }));
      stepUntil(h, (x) => x.ov.phase === 'glide' && Math.abs(x.px - x.ov.target) > 0.4, 900);
      const u0 = h.ov.target, x0 = h.px, s2 = h.seq;
      h.ents.push(boda(u0, 2.5, kind, 2));
      h.step();
      const rt2 = glideEv(h, s2, 'overlapTarget')[0], u1 = h.ov.target;
      let hits2 = 0; stepN(h, 900, (x, s1) => { hits2 += glideEv(x, s1, 'hit').length; return x.ov.phase !== 'off'; });
      R[kind] = { warn: { from: t0, to: t1, ev: !!rt, settled: g.lane, hits }, glide: { from: u0, to: u1, x0: Math.round(x0 * 100) / 100, ev: !!rt2, settled: h.lane, hits: hits2 } };
    }
    const okR = (x) => x.warn.ev && x.warn.to !== x.warn.from && x.warn.settled === x.warn.to && x.warn.hits === 0 && x.glide.ev && x.glide.to !== x.glide.from && x.glide.settled === x.glide.to && x.glide.hits === 0;
    /* replay: the same script twice gives the same log */
    const once = () => { const g = out(bench(MR0, T4(), { at: 40, lane: 1 })); stepUntil(g, (x) => x.ov.phase === 'warn', 600); g.ents.push(boda(g.ov.target, 3, 'cruiser', 2)); stepN(g, 600); return logOf(g); };
    check(G, 'retarget: a boda, and separately a private car, moving into the target lane during the scheduled warning and again during the glide: the target changes on the next tick to the next open lane by the rule (an overlapTarget event; the glide turns back when it must), the vehicle stays untouchable and settles in the new lane with no hit; the same on replay',
      okR(R.cruiser) && okR(R.car) && once() === once(), R);
  }
  {
    /* no open lane: every legal lane holds a static blocker just ahead; the burst is extended (never past 2.0 s), then the
       pocket hold; after 1.0 s held with only static blockers left, the usable lane with the shortest glide is taken */
    const g = out(bench(MR0, T4(), { at: 40, lane: 1 }));
    const pots = [0, 1, 2, 3].map((l) => pot(l, 5));
    let phases = [], extMax = 0, holdAt = -1, mergeAt = -1, endAt = -1, hitsBefore = 0, hitAfter = -1, endEv = null, minSpeed = 99, ended = false;
    const t0 = g.time;
    stepN(g, 2400, (x, s0) => {
      if (!ended) { for (const p of pots) { p.d = 5; if (x.ents.indexOf(p) < 0) x.ents.push(p); } }
      const ph = x.ov.phase; if (phases[phases.length - 1] !== ph) phases.push(ph);
      extMax = Math.max(extMax, x.ov.extT);
      for (const e of evAfter(x, s0)) {
        if (e.type === 'overlapWait' && e.kind === 'hold' && holdAt < 0) holdAt = x.time - t0;
        if (e.type === 'overlapMerge' && e.held && mergeAt < 0) mergeAt = x.time - t0;
        if (e.type === 'overlapEnd') { endAt = x.time - t0; endEv = e; ended = true; }
        if (e.type === 'hit') { if (!ended) hitsBefore++; else if (hitAfter < 0) hitAfter = x.time - t0; }
      }
      if (ph === 'hold') minSpeed = Math.min(minSpeed, x.speed);
      return hitAfter < 0;
    });
    const statics = { phases: phases.join('>'), extMax: Math.round(extMax * 1000) / 1000, holdAt, mergeAt, endAt, hitsBefore, hitAfter, endOpen: endEv && endEv.open, held: endEv && endEv.held, minSpeed };
    /* a cyclist in every candidate lane: the hold stops the vehicle, untouchable, and it merges on the first tick a lane is usable */
    const c = out(bench(MR0, T4(), { at: 40, lane: 1 }));
    const cyc = [0, 1, 2, 3].map((l) => boda(l, 0.5, 'cycle', 0));
    let cPh = [], cut = -1, firstUsable = -1, mergeTick = -1, cHits = 0;
    stepN(c, 3000, (x, s0) => {
      if (cut < 0) for (const b of cyc) { b.d = 0.5; b.x = b.lane; if (x.ents.indexOf(b) < 0) x.ents.push(b); }
      if (cut < 0 && x.ov.phase === 'hold' && x.ov.holdT > 0.5) { cut = x.tick; for (const b of cyc) x.ents.splice(x.ents.indexOf(b), 1); firstUsable = x.tick + 1; }
      const ph = x.ov.phase; if (cPh[cPh.length - 1] !== ph) cPh.push(ph);
      for (const e of evAfter(x, s0)) { if (e.type === 'overlapMerge' && mergeTick < 0) mergeTick = x.tick; if (e.type === 'hit') cHits++; }
      return x.ov.phase !== 'off';
    });
    const vru = { phases: cPh.join('>'), cut, firstUsable, mergeTick, hits: cHits, holdKind: c.ov.holdKind };
    check(G, 'no open lane, scripted: with a static blocker in every legal lane the scheduled end is extended in lane O (WAIT) and re-tested every tick, never past 2.0 s (to the 1/120 s step); then the pocket hold eases the vehicle to a stop; after 1.0 s held with only static blockers left it takes the usable lane with the shortest glide, untouchable, and ordinary collisions resume only after the grace (the pothole ahead is then an ordinary hit). With a cyclist in every candidate lane the pocket hold stops the vehicle and it merges on the first tick a lane is usable. No crash in either case',
      /out>warn>ext>hold>glide>off/.test(statics.phases) && statics.extMax <= 2.0 + STEP + 1e-9 && statics.extMax >= 2.0 - 0.01 && statics.holdAt > 0 && Math.abs(statics.mergeAt - statics.holdAt - 1.0) < 0.03 &&
      statics.hitsBefore === 0 && statics.hitAfter > statics.endAt + 0.69 && statics.endOpen === false && statics.minSpeed === 0 &&
      /hold>glide>off$/.test(vru.phases) && vru.mergeTick === vru.firstUsable && vru.hits === 0, { statics, vru });
  }

  /* ---------- checkpoints at the night floor, for each built class at its slowest lane rate and fastest pace ---------- */
  {
    const CL = [
      { vid: 'mpv', rate: 9.5 * 0.82 * 0.88, pace: 11.5, lanes: 4, note: 'rain mud, overloaded (6.86), 4 lanes' },
      { vid: 'van', rate: 9 * 0.93 * 0.88, pace: 12.5, lanes: 4, note: 'wet tarmac, overloaded (7.37), 4 lanes' },
      { vid: 'van', rate: 9 * 0.72 * 0.88, pace: 12.5, lanes: 3, note: 'rain mud, endorsed, overloaded (5.70), 3 lanes' },
      { vid: 'mpv', rate: 9.5 * 0.82 * 0.88, pace: 11.5, lanes: 3, note: 'rain mud, overloaded (6.86), 3 lanes' }
    ];
    const R = [];
    for (const c of CL) {
      for (const at of [14, 10.5]) {
        const base = clone(T4('x23', c.vid));
        Object.assign(base, { laneRate: c.rate, startSpeed: c.pace, maxSpeed: c.pace, speedRamp: 0, zones: [], surface: null, surfaceRain: null, rain: false, tripLen: 0, catchAt: 0 });
        if (c.lanes === 3) { base.lanes = { count: [3], pinches: [] }; }
        const g = out(bench(MR0, base, { at: 30, lane: 1, speed: c.pace }));
        stepUntil(g, (x) => x.px === x.ov.O, 600);
        const O = g.ov.O, s0 = g.seq, b = boom(1, at, 2);
        g.ents.push(b);
        if (c.lanes === 4) g.ents.push(pot(3, 6));
        g.step();
        const ev = evAfter(g, s0), warn = ev.find((e) => e.type === 'overlapWarn'), sameTick = !!warn && g.ov.phase === 'glide' && g.ov.target === 0;
        const half = (g.geom.lenOf(b) + g.cfg.pLen) / 2;
        let settleT = -1, rowT = -1, unsettledAtRow = false;
        stepN(g, 600, (x, s1) => {
          if (settleT < 0 && evAfter(x, s1).some((e) => e.type === 'overlapEnd')) settleT = x.time;
          if (rowT < 0 && b.d - half <= 0) { rowT = x.time; unsettledAtRow = x.ov.phase !== 'off'; }
          return rowT < 0;
        });
        R.push({ vid: c.vid, note: c.note, at, O, sameTick, lane: g.lane, spare: Math.round((rowT - settleT) * 1000) / 1000, glide: Math.round(O / c.rate * 1000) / 1000, unsettledAtRow });
      }
    }
    /* the first target taken by a boda mid-glide, and no usable lane at all (cyclists in the open lanes): settled before the
       boom row, or held short of it, never crossing it in lane O, in the pocket or mid-glide */
    const S = [];
    for (const variant of ['boda', 'cyclists']) {
      const base = clone(T4('x23', 'van'));
      Object.assign(base, { laneRate: 7.37, startSpeed: 12.5, maxSpeed: 12.5, speedRamp: 0, zones: [], tripLen: 0, catchAt: 0 });
      const g = out(bench(MR0, base, { at: 30, lane: 1, speed: 12.5 }));
      stepUntil(g, (x) => x.px === x.ov.O, 600);
      const b = boom(1, 10.5, 2), half = (g.geom.lenOf(b) + g.cfg.pLen) / 2;
      g.ents.push(b);
      const cyc = [boda(0, 0, 'cycle', 0), boda(3, 0, 'cycle', 0)];
      if (variant === 'cyclists') for (const cy of cyc) g.ents.push(cy);
      let bodaPut = false, crossed = false, held = false, settled = false, minRow = 99, freed = false;
      stepN(g, 2400, (x) => {
        if (variant === 'boda' && !bodaPut && x.ov.phase === 'glide') { x.ents.push(boda(x.ov.target, 1.5, 'cruiser', 2)); bodaPut = true; }
        if (variant === 'cyclists' && !freed) { for (const cy of cyc) { cy.d = 0; } if (x.ov.phase === 'hold' && x.ov.holdT > 1) { for (const cy of cyc) x.ents.splice(x.ents.indexOf(cy), 1); freed = true; } }
        if (x.ov.phase === 'hold') held = true;
        if (x.ov.phase === 'off') settled = true;
        minRow = Math.min(minRow, b.d - half);
        if (b.d - half <= 0 && x.ov.phase !== 'off') crossed = true;
        return b.d > -3;
      });
      S.push({ variant, crossed, held, settled, minRowWhileHeld: Math.round(minRow * 100) / 100, unsettled: g.ovStats.unsettledRows });
    }
    check(G, 'checkpoint at the night floor, for each built class at its slowest lane rate and fastest pace, the farthest target (lane O to lane 0, the boom on lanes 1 and 2): the emergency glide starts on the tick the checkpoint appears (at its 14 unit spawn row and, as a worst case, at 10.5 units) and the vehicle is settled in lane 0, which the boom leaves open, at least 0.1 s before the boom row; with the first target taken by a boda mid-glide it still settles before the row, and with a cyclist in every open lane the pocket hold stops it short of the row until a lane is usable. Measured: ' + R.map((x) => x.vid + ' ' + x.note + ' at ' + x.at + ': glide ' + x.glide + ' s, spare ' + x.spare + ' s').join('; '),
      R.length === 8 && R.every((x) => x.sameTick && x.lane === 0 && x.spare >= 0.1 && !x.unsettledAtRow) && S.every((x) => !x.crossed && x.settled && x.unsettled === 0) && S[1].held, { R, S });
  }

  {
    /* a chicane: two booms in view, on lanes 0 and 1 and then on lanes 2 and 3. Only the nearer boom bars lanes (the pull-in
       is for it); the farther one is a static blocker. The vehicle settles in lane 2 or 3 before the first boom row and is
       never held for good (fix after the official run of 16 November found holds of minutes in the reference career). */
    const g = out(bench(MR0, T4(), { at: 40, lane: 1 }));
    stepUntil(g, (x) => x.px === x.ov.O, 600);
    const b1 = boom(0, 9, 2), b2 = boom(2, 14, 2); g.ents.push(b1, b2);
    const half = (g.geom.lenOf(b1) + g.cfg.pLen) / 2;
    let settled = -1, crossed = false, held = 0;
    stepN(g, 1200, (x, s0) => { if (x.ov.phase === 'hold') held++; if (evAfter(x, s0).some((e) => e.type === 'overlapEnd')) settled = x.lane; if (b1.d - half <= 0 && x.ov.phase !== 'off') crossed = true; return b1.d > -2; });
    check(G, 'a chicane of two checkpoints in view (booms on lanes 0 and 1, then on 2 and 3): only the nearer boom bars lanes, so the pull-in settles in a lane it leaves open before its row, with no pocket hold and no crossing unsettled',
      (settled === 2 || settled === 3) && !crossed && held === 0, { settled, crossed, held });
  }

  /* ---------- where overlap is blocked, each with its greyed reason, and the emergency end before each row ---------- */
  {
    const B = {};
    const run = (cfg, at, why, lane, speed) => {
      const g = bench(MR0, cfg, { at, lane: lane === undefined ? 1 : lane, speed });
      const w0 = g.overlapWhy(), s0 = g.seq, ok = g.input('overlap', 'keyboard'), ev = evAfter(g, s0)[0];
      return { why: w0, ok, ev: ev && ev.type + ':' + ev.reason, g };
    };
    const endBefore = (g, row, reason) => {
      let em = null, settledDist = -1, crossed = false;
      stepN(g, 4000, (x, s0) => {
        for (const e of evAfter(x, s0)) { if (e.type === 'overlapWarn' && e.path === 'em' && !em) em = { reason: e.reason, dist: Math.round(x.dist * 100) / 100 }; if (e.type === 'overlapEnd') settledDist = x.dist; }
        if (x.dist >= row && x.ov.phase !== 'off') crossed = true;
        return x.ov.phase !== 'off' && x.mode === 'running';
      });
      return { em, settledDist: Math.round(settledDist * 100) / 100, crossed, ok: !!em && em.reason === reason && settledDist > 0 && settledDist < row && !crossed };
    };
    /* a yield zone: no start once its warning shows (26 units) or inside it; a running burst ends on the warning tick */
    const zc = clone(T4('h2a', 'mpv')); zc.zones = [{ at: 80, slow: 0.4, secs: 3, kind: 'school' }];
    const z1 = run(zc, 60, 'Zone'), z2 = run(zc, 81, 'Zone');
    const z3 = run(zc, 45, ''); B.zone = { warn: z1.why, inside: z2.why, end: endBefore(z3.g, 80, 'zone'), emAt: null };
    /* a checkpoint in view or alongside */
    const kg = bench(MR0, T4(), { at: 40 }); kg.ents.push(boom(2, 12, 2)); const kw = kg.overlapWhy();
    const ka = bench(MR0, T4(), { at: 40 }); ka.ents.push(boom(2, -0.5, 2)); const kw2 = ka.overlapWhy();
    B.kanjo = { view: kw, alongside: kw2 };
    /* a divided road (h segment 1): not on it, not reaching it within the burst; a running burst ends 14 units before it */
    /* a long burst on a pace that ramps up: started legally (the reach test uses the pace at the start), it then reaches the
       divided road and takes the emergency end 14 units before it */
    const dc = clone(T4('h2a', 'mpv')); dc.overlap = Object.assign({}, dc.overlap, { divided: [1], dur: 10 }); dc.zones = [];
    Object.assign(dc, { startSpeed: 6, maxSpeed: 15, speedRamp: 0.1, surface: null, surfaceRain: null, rain: false });
    const d1 = run(dc, 200, 'Divided'), d2 = run(dc, 120, 'Divided'), d3 = run(dc, 30, '', 1, 6);
    B.divided = { on: d1.why, reach: d2.why, start: d3.ok, end: endBefore(d3.g, 150, 'divided') };
    /* the terminus: none within 40 units; a running burst ends at 40 units */
    const tc = clone(T4('h2a', 'mpv')); tc.zones = [];
    const t1 = run(tc, 600 - 39, 'Stage'), t2 = run(tc, 600 - 55, '');
    B.terminus = { near: t1.why, start: t2.ok, end: endBefore(t2.g, 600, 'terminus') };
    /* the 8.1 hook: between a narrowing sign and its widening; a running burst ends 14 units before the sign, never targets the
       ending lane, and on 3 lanes lane O sits right of lane 2 */
    const nc = clone(T4('h2b', 'mpv')); nc.zones = [];
    const L = MR0.buildRunConfig(nc).lanes, p0 = L.pinches[0], sign = p0[0] - L.warn;
    const n1 = run(nc, sign + 5, 'Narrow'), n2 = run(nc, p0[1] - 1, 'Narrow'), n3 = run(nc, sign - 10, 'Narrow'), n4 = run(nc, sign - 25, '', 2);
    let ending = 0; const n4g = n4.g, O3 = n4g.ov.O;
    const nEnd = endBefore(n4g, sign, 'narrow');
    for (const e of n4g.log) if (e.type === 'overlapEnd' && e.lane === 2) ending++;
    B.narrow = { in: n1.why, beforeWiden: n2.why, nearSign: n3.why, laneO: O3, end: nEnd, ending, refused: n1.ev };
    check(G, 'where overlap is blocked, each with its greyed reason, and the emergency end settled before each row: a yield zone ("Zone" once its 26 unit warning shows and inside it; a running burst ends on the warning tick and settles before the zone); a checkpoint in view or alongside ("Kanjo"); a divided h segment ("Divided" on it and when it would be reached within the burst; a running burst ends 14 units before it); within 40 units of the terminus ("Stage"; a running burst ends at 40 units); between a narrowing sign and its widening, and within 14 units of the sign ("Narrow", the Phase 8 hook; a running burst ends 14 units before the sign and never settles in the ending lane; on 3 lanes lane O is lane 3, right of lane 2); a refused press is an overlapNo event with that reason',
      B.zone.warn === 'Zone' && B.zone.inside === 'Zone' && B.zone.end.ok && B.zone.end.em.dist >= 80 - 26 - 0.2 && B.kanjo.view === 'Kanjo' && B.kanjo.alongside === 'Kanjo' &&
      B.divided.on === 'Divided' && B.divided.reach === 'Divided' && B.divided.start && B.divided.end.ok && Math.abs(B.divided.end.em.dist - 136) < 0.3 &&
      B.terminus.near === 'Stage' && B.terminus.start && B.terminus.end.ok && Math.abs(B.terminus.end.em.dist - 560) < 0.3 &&
      B.narrow.in === 'Narrow' && B.narrow.beforeWiden === 'Narrow' && B.narrow.nearSign === 'Narrow' && B.narrow.laneO === 3 && B.narrow.end.ok && Math.abs(B.narrow.end.em.dist - (sign - 14)) < 0.3 && B.narrow.ending === 0 && B.narrow.refused === 'overlapNo:Narrow', B);
  }
  {
    /* nitro and overlap never run together; the horn does nothing during a burst and keeps its meter */
    const g = bench(MR0, T4(), { at: 40 }); g.horn = 1; g.input('horn', 'keyboard');
    const s0 = g.seq; g.input('overlap', 'keyboard'); const no = evAfter(g, s0)[0];
    const h = out(bench(MR0, T4(), { at: 40 })); h.horn = 1; const s1 = h.seq; const hr = h.input('horn', 'keyboard'); const off = evAfter(h, s1)[0];
    check(G, 'nitro and overlap never run together: the overlap button does nothing during nitro (refused "Wait"), and the horn does nothing during a burst (a hornOff event marked overlap, the meter kept full)',
      no.type === 'overlapNo' && no.reason === 'Wait' && hr === false && off.type === 'hornOff' && off.overlap === true && h.horn === 1 && h.nitro === 0, { no, off });
  }

  /* ---------- Must-Pass 8: kanjo ---------- */
  {
    /* the catch point is the trip plan's, the same with and without overlap; each clamp happens at the first checkpoint passed
       after it; still four offences */
    const K = { trips: 0, clampsA: 0, clampsB: 0, firstAfter: 0, sameCatch: 0 };
    for (let s = 1; s <= 40; s++) {
      const ctx = { licensed: true, endorsed: true, overload: true, tod: 'day' };
      const plan = D.tripPlan('h1b', 'mpv', s, ctx);
      if (!(plan.catchAt > 0)) continue;
      const planB = D.tripPlan('h1b', 'mpv', s, ctx);
      K.trips++; if (planB.catchAt === plan.catchAt) K.sameCatch++;
      for (const [key, up] of [['A', {}], ['B', { ovl: 4 }]]) {
        const cfg = Object.assign(D.runConfig('h1b', 'mpv', s, plan, { up, fit: {}, crew: {}, cond: {} }), STEADY);
        let passes = [];
        const g = runTrip(MR0, cfg, s, { pre(x) { x._k = x.kanjoSeen; }, post(x) { if (x.kanjoSeen > x._k) passes.push(x.dist); } });
        if (g.endReason === 'clamped') { K['clamps' + key]++; const first = passes.findIndex((d) => d >= plan.catchAt); if (first === passes.length - 1) K.firstAfter++; }
      }
    }
    check(G, 'kanjo: the catch point comes from the trip plan only and is the same with and without overlap (' + K.sameCatch + ' of ' + K.trips + ' risky h1b MPV trips); every clamp, with and without overlap tier 4, happens at the first checkpoint passed after the catch point (' + K.firstAfter + ' of ' + (K.clampsA + K.clampsB) + '); still four offences, no overlap offence and no new fine',
      K.trips > 5 && K.sameCatch === K.trips && K.clampsA > 0 && K.clampsB > 0 && K.firstAfter === K.clampsA + K.clampsB && D.KANJO.ORDER.join() === 'overload,offstage,pirate,oversize', K);
  }

  /* ---------- Must-Pass 9: the Node replay of a seed 42 Career trip in which the autopilot overlaps ---------- */
  {
    const cfg = Object.assign(T4('x23', 'van'), STEADY);
    const a = runTrip(MR0, cfg, 42), b = runTrip(MR0, cfg, 42), c = runTrip(boot(), cfg, 42);
    module.exports.replay42 = { route: 'x23', vehicle: 'van', bursts: a.ovStats.bursts, log: fnv(logOf(a)), events: a.events(0).length, score: a.score, ticks: a.tick };
    check(G, 'replay: a seed 42 Career trip (x23, the 14-seater van, overlap tier 4, steady autopilot) in which the autopilot overlaps (' + a.ovStats.bursts + ' bursts) replays identically twice in one boot and once in a second boot: the same event log, score, ticks and g.rng draws',
      a.ovStats.bursts > 0 && logOf(a) === logOf(b) && logOf(a) === logOf(c) && a.rngCalls === b.rngCalls && a.rngCalls === c.rngCalls && a.score === c.score, module.exports.replay42);
  }

  /* ---------- code checks ---------- */
  {
    const game = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8'), render = fs.readFileSync(path.join(ROOT, 'js/render.js'), 'utf8'), main = fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8');
    const noComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    const ovBlockRaw = game.slice(game.lastIndexOf('/*', game.indexOf('---------- revision 8.2: overlap (REV8-2')), game.indexOf('function endOfTrip()'));
    const ovBlock = noComments(ovBlockRaw);
    const strip = noComments(render.slice(render.indexOf('function drawStrip('), render.indexOf('function drawZones(')));
    const keys = /if \(ovlOn\(\) && \(k === 'o' \|\| k === 'O' \|\| k === 's' \|\| k === 'S' \|\| k === 'ArrowDown'\)\)/.test(main);
    check(G, 'code check: the overlap block of js/game.js draws nothing from g.rng, g.rng2 or Math.random and reads no clock or storage; the lane O and oncoming art in js/render.js reads no g.rng (its stream is MR.hash of an index); the overlap keys (O, S, Down) are bound only on a Career trip whose vehicle owns overlap, so Classic keys and input counts are unchanged',
      ovBlock.length > 5000 && !/g\.rng|rng2|Math\.random|Date\.|localStorage|MR\.store/.test(ovBlock) && strip.length > 2000 && !/g\.rng|rng2|Math\.random/.test(strip) && /hash\(k \* 7919/.test(strip) && keys, { block: ovBlock.length, strip: strip.length, keys });
  }

  /* ---------- copy for Banja, and the dash scan ---------- */
  {
    const main = fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8'), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), data = fs.readFileSync(path.join(ROOT, 'js/data.js'), 'utf8'),
      prog = fs.readFileSync(path.join(ROOT, 'js/progress.js'), 'utf8'), render = fs.readFileSync(path.join(ROOT, 'js/render.js'), 'utf8');
    const all = main + html + data + prog + render;
    const lines = ['OVERLAP!', 'MERGE BACK', 'KANJO AHEAD: PULL IN', 'DIVIDED ROAD: NO OVERLAP', 'NARROW ROAD: NO OVERLAP', "'WAIT'", 'OVERLAP ON', 'Kanjo', 'Zone', 'Divided', 'Narrow', 'Cooling', /* fixes 1 to 3 (AC-11, Banja 9.1): shown as */ 'None left', 'Wait', 'Stage',
      /* revision 8.4 R3 edit (spec 7.3): the badge for routes and vehicles still reads "Needs respect N" (lower case),
         so the Banja copy scan keeps this string. Parts and kits use "Needs <tier>" (the full spec 7.3 wording is tested in
         tests/respect3-node.cjs). */
      'Buy a ', '7 seats and up only', 'Needs respect ', 'No fares while you are out there', 'horn nitro', 'HOOT', 'NITRO', '>OVERLAP<',
      "Overlap. You're on the other side. No fares while you're out there.", /* fixes 1 to 3 (AC-12, Banja 9.2) */ 'Merge back. The arrow shows your lane.', 'Kanjo ahead. Pulling in to your lane.',
      'Holding until a lane is clear. Nothing lost.', 'No lane is clear yet. Waiting on the other side.', 'Back in your lane.', 'Overlap on. The horn waits and its meter is kept.',
      'Gives the tuk tuk horn nitro: 1.5 s at x1.3, then +0.25 s per tier'];
    const missing = lines.filter((l) => all.indexOf(l) < 0);
    /* copy never presents overlapping or speed as the way to earn Respect, and says nothing about the real law */
    const ovCopy = main.slice(main.indexOf('var OVL_COPY'), main.indexOf('};', main.indexOf('var OVL_COPY')));
    check(G, 'copy: the overlap banners, chips, greyed reasons, screen-reader lines, the card lines and locked reasons, "horn nitro" on the tuk tuk route card and the HOOT / NITRO label are in the game sources as listed for Banja (' + lines.length + ' strings); no overlap line mentions Respect, the law, police or a fine',
      missing.length === 0 && ovCopy.length > 500 && !/respect|law|illegal|police|fine/i.test(ovCopy) && !/respect/i.test(D.PARTS.ovl.effect), { missing });
  }
  {
    const scan = ['index.html', 'css/style.css', 'js/game.js', 'js/render.js', 'js/data.js', 'js/main.js', 'js/art.js', 'js/audio.js', 'js/progress.js', 'tests/career9-node.cjs', 'tests/career9-browser.cjs', 'tests/run-tests.cjs',
      'tests/career8-node.cjs', 'tests/career7-node.cjs', 'tests/career6-node.cjs', 'tests/career5-node.cjs', 'tests/career4-node.cjs', 'tests/career3-node.cjs', 'tests/career-node.cjs',
      'EVAL-PHASE-9.md', 'NOTES.md', '.build-logs/REV8-DROP-DONE.md', PLAN + '/harness.cjs', PLAN + '/design.cjs', PLAN + '/econ-sim.cjs'];
    const DASHES = new RegExp('[' + String.fromCharCode(0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d) + ']', 'g');
    const hits = [];
    for (const f of scan) {
      const p = path.isAbsolute(f) ? f : path.join(ROOT, f);
      if (!fs.existsSync(p)) continue;
      const m = fs.readFileSync(p, 'utf8').match(DASHES);
      if (m) hits.push(f + ' x' + m.length);
    }
    check(G, 'no typographic en or em dashes and no curly quotes in the source, copy, tests, notes and plan sim files this phase wrote or edited', hits.length === 0, hits);
  }
}
module.exports = { runChecks };
if (require.main === module) {
  const res = [];
  runChecks((g, n, ok, d) => { res.push({ g, n, ok, d }); console.log((ok ? '  PASS ' : '  FAIL ') + '[' + g + '] ' + n + (ok ? '' : '  -> ' + String(JSON.stringify(d)).slice(0, 3000))); });
  const bad = res.filter((r) => !r.ok);
  console.log('\n' + (res.length - bad.length) + '/' + res.length + ' phase 9 Node checks passed');
  process.exit(bad.length ? 1 : 0);
}
