#!/usr/bin/env node
/* Matatu Rush: phase 8 Career checks in Node (no browser). Revision 8.1, rural lane counts:
   [box]/matatu-rush-plan/REV8-1-LANES.md sections 3 to 6 under the written rules of fix loop 1, and every row of
   the test table in its section 8 that Node can see (the road art, the signs, the banners and the browser replay are
   in tests/career8-browser.cjs):
     version and scope, older saves; Classic and the goldens, a neutral config, a 4-lane table equal to lanes: null;
     the frozen config (validation, deep freeze, nothing read from outside it, additive snapshot fields);
     the open-lane guarantee at n - 1 on 3 lanes and on 2 lanes, cyclists keep left;
     narrowings (the warning, the pinned safe lane, the ending lane, the scripted hold, no hit caused by a merge);
     the merge lane occupied through the run-off expiry, on every licensed class and the endorsed van;
     the widening and the empty new lane; checkpoints on fewer lanes; yield zones off every narrowing window;
     traffic in the ending lane and the pull-off; every lane covered by moving traffic; the replay; the hitboxes;
     the lane tags and the copy; the dash scan.

   The lane geometry is worked out here from the config on its own (laneFns below), not read back from the sim.
   Nothing outside this repo is read or written.

   Run alone:  node tests/career8-node.cjs        (also run as section 0i of node tests/run-tests.cjs) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const FILES = ['js/core.js', 'js/game.js', 'js/data.js', 'js/progress.js', 'js/audio.js', 'js/art.js'];
const SRC = FILES.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
const KEY = 'matatuRush.save';
const ROUTES = ['h1a', 'h1b', 'x12', 'h2a', 'h2b', 'x23', 'h3a', 'h3b'];
const RURAL = ['h1a', 'h1b', 'x12', 'h2b'];
const TAGS = { h1a: '3n3', h1b: 'nn3', x12: 'nn33', h2b: '3nnn' };
const VEH = ['tuk', 'car', 'mpv', 'van'];
/* every licensed class of each rural route, and the one class above by endorsement (the village loop has none) */
const CELLS = { h1a: ['tuk', 'car'], h1b: ['tuk', 'car', 'mpv', 'van'], x12: ['car', 'mpv', 'van'], h2b: ['tuk', 'car', 'mpv', 'van'] };
/* sha256 of tests/sim-golden.cjs at e59b19a (phase 6): the file that holds the 23 recorded golden hashes */
const GOLDEN_FILE = '0cd24cfb45bcd4b0a14459c0fb0217467178c56265e38d7eec2e8a59e8250afc';
/* sha256 of js/core.js at ad3439c (Career store namespace hook, default-neutral). Was db7bbee99f0e79cc1841461795ef283e219b093396329119a1ebef0d2bd028fd at e59b19a through f4d7d6a. MR.LANES stays 4. */
const CORE_FILE = 'ee20a56ccef8bbdbf551ccda29031c5a90cf7e50f6d83baeab7837434e1ac4c9';  /* fix r1: meta content "matatuRush" rejected. Was 0d695a0835a1d797f1c7a3cbea05bf63cae96b1005e64638c5846c94cc018cb6 at ad3439c..61a3561. */
/* the keys of a Classic snapshot as phase 7 shipped them */
const SNAP_KEYS = 'version,mode,seed,autopilot,tick,time,dist,speed,baseSpeed,level,zone,score,best,newBest,health,maxHealth,combo,comboTimer,horn,player,lanes,stats,inputs,entities,eventCount';
const STEADY = { apLapse: 0.5 / 120, apLapseDur: 2.0 };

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

/* the lane geometry of a config, worked out here: base count, the lanes that exist at a distance, the lanes a new row may
   use, the pinned merge lane, and the windows (sign to widening) */
function laneFns(cfg) {
  const L = cfg.lanes;
  if (!L) return { base: 4, phys: () => 4, spawn: () => 4, pin: () => -1, inWindow: () => false, wins: [] };
  const B = L.count[0], W = L.warn, T = L.taper, RO = L.runoff, N = L.pinches;
  const any = (f) => N.some(([p, q]) => f(p, q));
  return {
    base: B, wins: N.map(([p, q]) => ({ sign: p - W, p, te: p + T, re: p + T + RO, q })),
    phys: (x) => B - (any((p, q) => x >= p + T && x < q) ? 1 : 0),
    /* a row places potholes up to a quarter unit either side of its own distance and a second rider 1.3 units beyond
       it, so the rows that may not use the ending lane, and the rows whose safe lane is pinned, start 1.5 units before
       the sign (and the ending lane reopens to rows 1.5 units after the widening) */
    spawn: (x) => B - (any((p, q) => x >= p - W - 1.5 && x < q + 1.5) ? 1 : 0),
    pin: (x) => (any((p) => x >= p - W - 1.5 && x < p + T + RO + 0.5) ? B - 2 : -1),
    inWindow: (x) => any((p, q) => x >= p - W && x < q)
  };
}
/* a config with its lane table taken off: the same trip on four lanes (the encounters unshifted, as phase 7 built them) */
function fourLane(D, cfg, route, seed, tod) {
  const c = clone(cfg); delete c.lanes; delete c.laneDensity;
  c.zones = D.encounters(route, seed, tod || 'day');
  return c;
}
function covers(e, lane) { return e.type === 'askari' ? lane >= e.lane && lane < e.lane + e.span : e.lane === lane; }
function hitsOf(g) { return g.stats.hits.pothole + g.stats.hits.boda + g.stats.hits.askari; }
function overlapsPlayer(g, e) {
  const G = g.geom;
  return Math.abs(g.px - G.entX(e)) < G.halfW(e) + g.cfg.pHalfW - 0.08 && Math.abs(e.d) < (G.lenOf(e) + g.cfg.pLen) / 2 - 0.12;
}

/* One trip on autopilot with observers. o.pre(g) before each step, o.post(g, row) after it; row is set when a spawn row
   was made on that step: { pos, NL, safe, ents (the new entities), statics (lanes blocked), aligning (riders that were
   drawing level, by the game's own rule on the state the spawner saw) }. */
function drive(MR, cfg, seed, o) {
  o = o || {};
  const g = MR.createGame();
  g.start(seed, o.autopilot !== false, cfg);
  const F = laneFns(g.cfg), S = g.cfg.spawnD;
  let maxId = 0, guard = 0;
  while (g.mode === 'running' && guard++ < 120 * 900) {
    if (o.pre) o.pre(g, F);
    const row0 = g.rowIndex;
    const bodas = o.rows ? g.ents.filter((e) => e.type === 'boda' && !e.crashed && !e.scatter).map((e) => ({ d: e.d, v: e.v, kind: e.kind })) : null;
    const seq0 = g.seq;
    g.step();
    /* the events sent on this step, by sequence number (an event's tick is the tick before the step counts up) */
    g._ev = g.seq > seq0 ? g.log.filter((e) => e.i > seq0) : NONE;
    let row = null;
    if (o.rows && g.rowIndex !== row0) {
      const fresh2 = g.ents.filter((e) => e.id > maxId);
      const pos = g.dist + S, NL = F.spawn(pos), blocked = [];
      for (let l = 0; l < 4; l++) if (fresh2.some((e) => (e.type === 'pothole' || e.type === 'askari') && covers(e, l))) blocked.push(l);
      let aligning = 0, cycAlign = 0;
      for (const b of bodas) { const tt = (S - b.d) / b.v, dAt = b.d - (g.baseSpeed - b.v) * tt; if (dAt > -1.5) { aligning++; if (b.kind === 'cycle') cycAlign++; } }
      row = { pos, NL, safe: g.safe, ents: fresh2, statics: blocked, aligning, cycAlign };
    }
    for (const e of g.ents) if (e.id > maxId) maxId = e.id;
    if (o.post) o.post(g, row, F);
  }
  return g;
}
const NONE = [];
const evOf = (g, type) => { for (const e of g._ev) if (e.type === type) return e; return null; };
function runLog(MR, cfg, seed) {
  const g = MR.createGame(); g.start(seed, true, cfg);
  let i = 0; while (g.mode === 'running' && i++ < 120 * 900) g.step();
  return { hash: fnv(JSON.stringify(g.events(0))), n: g.seq, ticks: g.tick, score: g.score, end: g.endReason, snap: g.snapshot() };
}

function runChecks(check) {
  const G = 'phase8';
  const MR0 = boot(), D = MR0.Data;
  const cfgOf = (r, v, seed, cond) => D.runConfig(r, v, seed, null, cond ? { up: {}, fit: {}, crew: {}, cond } : undefined);

  /* ---------- Must-Pass 1: version, schema, scope, older saves ---------- */
  {
    const def = MR0.Progress.defaults();
    const town = ['h2a', 'x23', 'h3a', 'h3b'].map((r) => D.runConfig(r, D.ROUTES[r].allow[0], 5));
    const scope = D.HUB_ORDER.join() === 'H1,H2,H3' && D.ROUTE_ORDER.join() === ROUTES.join() && D.VEHICLE_ORDER.join() === VEH.join() &&
      !D.VEHICLES.minibus && !D.VEHICLES.bus && !D.ROUTES.x34 && !D.HUBS.H4 && !D.ROUTES.h5b && !D.ROUTES.h6b && !D.ROUTES.h8b && !D.ROUTES.b2k &&
      D.VEHICLES.tuk.nitro === null && !!D.VEHICLES.tuk.boost && !!D.PARTS.ovl && D.PARTS.ovl.ovlOnly === true && !D.PARTS.overlap &&
      /* phase 9 edit (revision 8.2 is shipped): "nothing from 8.2" became "the tuk tuk keeps no stock nitro (a bought Nitro boost
         tier gives it), the Overlap card exists for 7 seats and up, and a config built with no tier carries no overlap" */
      true && !D.NGANYA && !D.STYLE && !D.STORY && MR0.LANES === 4 &&
      ROUTES.every((r) => D.ROUTES[r].lanes === TAGS[r]) && town.every((c) => !('lanes' in c) && !('laneDensity' in c) && !('overlap' in c)) &&
      town.every((c) => MR0.buildRunConfig(c).lanes === null) && MR0.RUN_DEFAULTS.overlap === null /* phase 9 edit: was "no overlap key"; the default is now null (neutral) */ && D.KIT_IDS.join() === 'sndS,sndM,hoot1,hoot2,trim1,trim2';
    check(G, 'MR.VERSION is 1.9.0 (revision 8.4 R3), schema still 1, no new save field (the same top-level keys, flags and settings as phase 7) (revision 8.4 adds flags.rev84 and the additive respect and stats fields of tests/respect1-node.cjs); hubs H1 to H3, the 8 routes and tuk, car, mpv, van only; lane tags on the four rural routes only (no town or trunk route is narrowed, and h5b, h6b, h8b and b2k are not in the build); revision 8.2 only as built in phase 9 (tuk tuk Nitro boost, the Overlap card, no overlap in a config with no tier), Nairobi, the minibus, the bus, the workshop, Looks or story; no new kit',
      /* revision 8.4 R3 edit: 1.8.0 to 1.9.0 (version bump pairs with the ?v=1.9.0 cache-busting query in index.html) */
      MR0.VERSION === '1.9.0' && MR0.Progress.SCHEMA_V === 1 && def.v === 1 && Object.keys(def.flags).join() === 'seenIntro,legacyBest,firstRain,headlights,rev84' /* revision 8.4 edit: flags.rev84 (the old-save credit is done; 1 on a new Career) is the one new flag, with respect.play, by, carried and four lifetime counters (tests/respect1-node.cjs) */ &&
      Object.keys(def.settings).join() === 'reducedFlash,lowVolumeStyle' &&
      Object.keys(def).join() === 'v,rev,cash,sel,hubs,vehicles,routes,crew,respect,kanjo,story,skins,milestones,stats,settings,flags' &&
      Object.keys(def.vehicles.tuk).join() === 'dist,trips,skin,name,style,impound,up,fit,looks' && scope, { v: MR0.VERSION, scope });

    /* phase 4 to phase 7 shaped saves: what they own is kept, and loading writes nothing */
    const p4 = { cash: 5000, vehicles: { car: { dist: 3000, up: { nitro: 1, horn: 1 } } }, routes: { h1a: t(1, 6), h1b: t(1, 2) }, kanjo: { inspections: 3, caught: 1 } };
    const p5 = { cash: 70000, vehicles: { car: { dist: 9000, looks: ['sndS', 'hoot1'], fit: { deck: 'sndS', hoot: 'hoot1' }, up: { lamps: 1 } }, mpv: { dist: 9000, up: { extras: 1 } } },
      routes: { h1a: t(1, 9), h1b: t(1, 9), x12: t(1, 2), h2a: t(1, 4) }, crew: { makanga: 2 }, respect: { dent: 4 }, flags: { firstRain: 1 } };
    const p6 = Object.assign(clone(p5), { flags: { firstRain: 1, headlights: 1 } });
    const p7 = { cash: 30000, vehicles: { tuk: { dist: 9000 }, car: { dist: 9000 }, mpv: { dist: 9000 }, van: { dist: 9000, looks: ['hoot1', 'hoot2'], fit: { hoot: 'hoot2' } } },
      routes: Object.fromEntries(ROUTES.map((r) => [r, t(1, 9)])), settings: { lowVolumeStyle: 1, reducedFlash: 1 }, flags: { firstRain: 1, headlights: 1 } };
    const loads = [['p4', p4], ['p5', p5], ['p6', p6], ['p7', p7]].map(([name, sv]) => {
      const f = fresh(sv), before = f.st.data[KEY], s = f.P.get();
      f.P.respect(); f.P.current(); f.P.routeCard('h1b'); f.P.vehicleCard('car'); f.P.conditions('h1a', 7);
      return { name, writes: f.st.count(KEY), same: f.st.data[KEY] === before, cash: s.cash === sv.cash, car: !!s.vehicles.car === !!sv.vehicles.car,
        looks: JSON.stringify((s.vehicles.van && s.vehicles.van.looks) || []) === JSON.stringify((sv.vehicles.van && sv.vehicles.van.looks) || []),
        h1b: s.routes.h1b.trips === sv.routes.h1b.trips, noLaneField: !/lane/i.test(f.st.data[KEY]) };
    });
    check(G, 'phase 4, 5, 6 and 7 shaped saves load with what they own (cash, vehicles, kits, trips), loading and reading them writes nothing, and no lane field is ever stored',
      loads.every((l) => l.writes === 0 && l.same && l.cash && l.car && l.looks && l.h1b && l.noLaneField), loads);
    check(G, 'js/core.js is the Career store-namespace file (ad3439c, default-neutral; MR.LANES stays 4) and tests/sim-golden.cjs still has the phase 6 sha256: no golden hash was re-recorded',
      sha(fs.readFileSync(path.join(ROOT, 'js/core.js'))) === CORE_FILE && sha(fs.readFileSync(path.join(__dirname, 'sim-golden.cjs'))) === GOLDEN_FILE && MR0.CONST.LANES === 4);
  }

  /* ---------- Must-Pass 2: Classic and neutrality ---------- */
  {
    const classic = [42, 7, 5].map((seed) => {
      const run = (cfg, argless) => { const g = MR0.createGame(); if (argless) g.start(seed, true); else g.start(seed, true, cfg); let i = 0; while (g.mode === 'running' && i++ < 120 * 60) g.step(); return fnv(JSON.stringify(g.events(0))) + ':' + g.score + ':' + g.tick + ':' + JSON.stringify(g.snapshot()); };
      const a = run(null, true);
      return { seed, empty: run({}) === a, nul: run({ lanes: null }) === a, neutral: run(clone(MR0.RUN_DEFAULTS)) === a,
        four: run({ lanes: { count: [4, 4, 4], pinches: [], warn: 30, taper: 14, runoff: 14 } }).split(':{')[0] === a.split(':{')[0],
        dens: run({ lanes: { count: [4], pinches: [] }, laneDensity: { hazard: { l2: 0.1, l3: 0.2 }, stage: { l2: 0.3, l3: 0.4 }, traffic: { l2: 0.5, l3: 0.6 }, askBoost: 3 } }).split(':{')[0] === a.split(':{')[0] };
    });
    check(G, 'Classic: a missing, empty, lanes: null and fully neutral config give the v1.0.0 run on seeds 42, 7 and 5 (same event log, score, ticks and snapshot), and so does a 4-lane lane table, with any laneDensity (event log, score and ticks; the snapshot only gains its additive fields)',
      classic.every((c) => c.empty && c.nul && c.neutral && c.four && c.dens), classic);

    /* Career: a 4-lane table equals lanes: null event for event, on town and trunk configs and on rural configs put on four lanes */
    const bad = []; let n = 0;
    for (const r of ROUTES) for (const v of D.ROUTES[r].allow.slice(0, 2)) for (const seed of [3, 11, 42]) {
      const base = RURAL.indexOf(r) >= 0 ? fourLane(D, D.runConfig(r, v, seed), r, seed) : D.runConfig(r, v, seed);
      const four = Object.assign(clone(base), { lanes: { count: Array(D.ROUTES[r].segs).fill(4), pinches: [], warn: 30, taper: 14, runoff: 14 },
        laneDensity: { hazard: { l2: 0.5, l3: 0.75 }, stage: { l2: 0.75, l3: 0.875 }, traffic: { l2: 0.5, l3: 0.75 }, askBoost: 1.7 } });
      const a = runLog(MR0, Object.assign(clone(base), { lanes: null }), seed), b = runLog(MR0, four, seed), c = runLog(MR0, base, seed);
      n++;
      if (a.hash !== b.hash || a.score !== b.score || a.ticks !== b.ticks || a.end !== b.end || a.hash !== c.hash) bad.push(r + ' ' + v + ' ' + seed);
      if (b.snap.lanes !== 4 || b.snap.narrowing !== null || 'narrowing' in a.snap || 'road' in a.snap) bad.push('snap ' + r + v + seed);
    }
    check(G, 'a Career config with a 4-lane lane table gives the same event log, score, ticks and end as the same config with lanes: null and with no lanes key, on ' + n + ' trips over all 8 routes (the rural ones put on four lanes); the general code is neutral at 4',
      bad.length === 0 && n === 48, { n, bad });

    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    check(G, 'Classic copy is kept: the canvas label still says "a matatu driving up a four lane Nairobi road at night", and the How to play line still says the kanjo checkpoint is two lanes',
      /a matatu driving up a four lane Nairobi road at night/.test(html) && /Two lanes\. A heart and a fine\./.test(html), {});
  }

  /* ---------- Must-Pass 3: the frozen config ---------- */
  {
    const base = D.runConfig('h2b', 'car', 42);
    const B = (patch) => MR0.buildRunConfig(Object.assign(clone(base), patch));
    const L = (patch) => ({ lanes: Object.assign(clone(base.lanes), patch) });
    const errs = {
      count5: throws(() => B(L({ count: [3, 5, 3, 3] }))),
      count0: throws(() => B(L({ count: [] }))),
      mixed: throws(() => B(L({ count: [3, 2, 3, 3], pinches: [] }))),
      pinchOn2: throws(() => B(L({ count: [2, 2, 2, 2] }))),
      unknown: throws(() => B(L({ lanes: 3 }))),
      notObj: throws(() => B({ lanes: [3, 3, 3, 3] })),
      warn29: throws(() => B(L({ warn: 29 }))),
      early: throws(() => B(L({ pinches: [[20, 80]] }))),
      short: throws(() => B(L({ pinches: [[210, 230]] }))),
      overlap: throws(() => B(L({ pinches: [[210, 255], [270, 320]] }))),
      order: throws(() => B(L({ pinches: [[360, 405], [210, 255]] }))),
      pastEnd: throws(() => B(L({ pinches: [[560, 620]] }))),
      pinchShape: throws(() => B(L({ pinches: [[210]] }))),
      /* 3.0 s at the top pace: a faster vehicle on the warning stretch needs more than 30 units */
      warnPace: throws(() => B({ maxSpeed: 12, surface: base.surface.map((s) => Object.assign({}, s, { speed: 1 })) })),
      dens: throws(() => B({ laneDensity: { hazard: { l2: 1.5, l3: 1 }, stage: { l2: 1, l3: 1 }, traffic: { l2: 1, l3: 1 }, askBoost: 1 } })),
      densKey: throws(() => B({ laneDensity: { hazard: { l2: 1, l3: 1, l4: 1 } } })),
      zone: throws(() => B({ zones: [{ at: 200, slow: 0.5, secs: 3, kind: 'cart' }] }))
    };
    const allThrow = Object.keys(errs).every((k) => typeof errs[k] === 'string' && /Matatu Rush run config/.test(errs[k]));
    const ok = B({}), okPace = B({ maxSpeed: 12, surface: base.surface.map((s) => Object.assign({}, s, { speed: 1 })), lanes: Object.assign(clone(base.lanes), { warn: 36 }) });
    check(G, 'MR.buildRunConfig validates lanes and laneDensity: a count outside 2, 3 and 4, an empty or mixed count, a pinch on a 2-lane road, an unknown key, a table that is not an object, a warning under 30 units or under 3.0 s at the top pace, a pinch inside the warning distance of the start, too short, overlapping, out of order or past the terminus, a density outside its range, and a yield zone that overlaps a narrowing window are all refused; the valid table is accepted (and a 12 unit pace is accepted with a 36 unit warning)',
      allThrow && ok.lanes.count.join() === '3,3,3,3' && ok.lanes.pinches.length === 3 && okPace.lanes.warn === 36, errs);

    const frozen = [ok.lanes, ok.lanes.count, ok.lanes.pinches, ok.lanes.pinches[0], ok.laneDensity, ok.laneDensity.hazard, ok.laneDensity.stage, ok.laneDensity.traffic].every((o) => Object.isFrozen(o));
    const mut = {
      warn: throws(() => { ok.lanes.warn = 5; }), count: throws(() => { ok.lanes.count[1] = 4; }), pinch: throws(() => { ok.lanes.pinches[0][0] = 1; }),
      push: throws(() => { ok.lanes.pinches.push([1, 2]); }), dens: throws(() => { ok.laneDensity.hazard.l3 = 1; }), swap: throws(() => { ok.lanes = null; })
    };
    const g = MR0.createGame(); g.start(42, true, base);
    const gm = { cfg: throws(() => { g.cfg.lanes.warn = 1; }), tbl: throws(() => { g.laneTable().pinches[0][1] = 999; }) };
    const D0 = MR0.RUN_DEFAULTS;
    check(G, 'lanes and laneDensity are deep-frozen: every nested object is frozen, a mutation of the built config or of the running game\'s config throws, and the defaults are neutral (lanes null, every density 1)',
      frozen && Object.values(mut).every((m) => typeof m === 'string') && Object.values(gm).every((m) => typeof m === 'string') &&
      D0.lanes === null && JSON.stringify(D0.laneDensity) === '{"hazard":{"l2":1,"l3":1},"stage":{"l2":1,"l3":1},"traffic":{"l2":1,"l3":1},"askBoost":1}', { mut, gm });

    /* nothing outside the config: the same lane run with the route table, MR.LANES and the Classic constant changed after the config is built */
    const a = runLog(MR0, base, 42);
    const MRb = boot(), cfgB = MRb.Data.runConfig('h2b', 'car', 42);
    MRb.Data.ROUTES.h2b.lanes = '3333'; MRb.Data.LANE.warn = 99; MRb.Data.LANE.density.hazard.l3 = 0.1; MRb.LANES = 2; MRb.CONST.LANES = 9;
    const b = runLog(MRb, cfgB, 42);
    const game = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
    check(G, 'a run never reads a lane count from outside its config: the h2b seed 42 run is identical after the route lane tags, D.LANE, MR.LANES and the Classic constant are changed once the config is built; js/game.js never reads MR.Data, the save, a clock or Math.random',
      a.hash === b.hash && a.score === b.score && a.ticks === b.ticks && !/MR\.Data|MR\.Progress|Math\.random|Date\.|performance\./.test(game.replace(/\/\*[\s\S]*?\*\//g, '')), { a: a.hash, b: b.hash });

    const sn = MR0.createGame(); sn.start(42, true);
    const s4 = sn.snapshot(), sl = runLog(MR0, base, 42).snap;
    const g2 = MR0.createGame(); g2.start(42, true, base); while (g2.dist < 230 && g2.mode === 'running') g2.step();
    const mid = g2.snapshot();
    check(G, 'snapshot fields are additive: a Classic snapshot has exactly the phase 7 keys and lanes 4; with a lane table it has the same keys plus narrowing and road; lanes reports the lane count at the vehicle (2 inside the pinch at 230 units on h2b) and narrowing gives the distance and the side',
      Object.keys(s4).join() === SNAP_KEYS && s4.lanes === 4 && Object.keys(sl).filter((k) => SNAP_KEYS.split(',').indexOf(k) < 0).sort().join() === 'endReason,narrowing,road' &&
      mid.lanes === 2 && mid.narrowing && mid.narrowing.at === 210 && mid.narrowing.side === 'right' && mid.narrowing.dist === 0 && mid.narrowing.widens === 255 && mid.road.base === 3,
      { extra: Object.keys(sl).filter((k) => SNAP_KEYS.split(',').indexOf(k) < 0), lanes: mid.lanes, narrowing: mid.narrowing });
  }

  /* ---------- Must-Pass 9 (data): lane tags, geometry, density ---------- */
  {
    const rows = RURAL.map((r) => {
      const c = D.runConfig(r, D.ROUTES[r].allow[0], 1), L = c.lanes, info = D.laneInfo(D.ROUTES[r]);
      const exp = []; TAGS[r].split('').forEach((ch, i) => { if (ch === 'n') exp.push([i * 150 + 60, i * 150 + 105]); });
      const share = 1 - exp.length * 75 / (D.ROUTES[r].segs * 150);
      return { r, tags: D.ROUTES[r].lanes, ok: D.ROUTES[r].lanes === TAGS[r] && L.count.join() === Array(D.ROUTES[r].segs).fill(3).join() && JSON.stringify(L.pinches) === JSON.stringify(exp) &&
        L.warn === 30 && L.taper === 14 && L.runoff === 14 && info.pinches === exp.length && info.narrowUnits === 31 * exp.length &&
        exp.every(([p]) => D.ROUTES[r].surf.charAt(Math.floor(p / 150)) === 'm') &&
        JSON.stringify(c.laneDensity.hazard) === '{"l2":0.5,"l3":0.75}' && JSON.stringify(c.laneDensity.stage) === '{"l2":0.75,"l3":0.875}' && JSON.stringify(c.laneDensity.traffic) === '{"l2":0.5,"l3":0.75}' &&
        Math.abs(c.laneDensity.askBoost - 1.15 / share) < 1e-9, askBoost: c.laneDensity.askBoost };
    });
    check(G, 'lane tags from the spec (3.3): h1a 3 n 3, h1b n n 3, x12 n n 3 3, h2b 3 n n n. Each n is one pinch on a murram segment: sign at 30, taper 60 to 74, run-off to 88, widening at 105 units into the segment (31 units on 2 lanes). Density of section 6: hazards x0.75 and x0.5, stages x0.875 and x0.75, traffic cap x0.75 and x0.5, checkpoint weight on 3-lane rows 1.15 over the share of the trip outside the narrowing windows (x1.38, x1.725, x1.533 and x1.84)',
      rows.every((x) => x.ok) && rows.map((x) => (Math.round(x.askBoost * 1000) / 1000).toFixed(3)).join() === '1.380,1.725,1.533,1.840', rows);
  }

  /* ---------- Must-Pass 4: the open-lane guarantee at n - 1 ---------- */
  const rowStats = { rows: 0, safeBlocked: 0, over: 0, overMoving: 0, outside: 0, cycRight: 0, cyc: 0, boomIn2: 0, boomInWindow: 0, boom1Edge: 0, boom1: 0, boom2: 0, boomSafe: 0, endingNew: 0, pinMiss: 0, pinRows: 0, rows2: 0, rows3: 0, trips: 0 };
  const rowBad = [];
  function rowCheck(g, row, F, tag) {
    const st = rowStats;
    st.rows++; if (row.NL === 2) st.rows2++; else if (row.NL === 3) st.rows3++;
    const repair = row.ents.some((e) => e.type === 'repair');
    if (!repair && row.statics.indexOf(row.safe) >= 0) { st.safeBlocked++; rowBad.push(tag + ' safe'); }
    if (row.statics.length > row.NL - 1) { st.over++; rowBad.push(tag + ' over'); }
    if (row.statics.length + row.aligning > Math.max(row.statics.length ? row.NL - 1 : 99, 0)) { st.overMoving++; rowBad.push(tag + ' moving'); }
    for (const e of row.ents) {
      const top = e.type === 'askari' ? e.lane + e.span - 1 : e.lane, epos = g.dist + e.d;
      /* by the row's lane count, and by the lanes that exist where the entity itself stands */
      if (top >= row.NL || e.lane < 0 || top >= F.phys(epos)) { st.outside++; rowBad.push(tag + ' outside'); }
      if (e.type === 'boda' && e.kind === 'cycle') { st.cyc++; if (e.lane !== 0) { st.cycRight++; rowBad.push(tag + ' cyc'); } }
      if (e.type === 'askari') {
        if (row.NL === 2) st.boomIn2++;
        if (F.inWindow(row.pos) || F.inWindow(epos)) st.boomInWindow++;
        if (e.span === 1) { st.boom1++; if (row.safe !== 1 || row.NL !== 3) { st.boom1Edge++; rowBad.push(tag + ' boom1'); } } else st.boom2++;
        if (covers(e, row.safe)) st.boomSafe++;
      }
      if ((F.inWindow(row.pos) || F.inWindow(epos)) && top >= F.base - 1) st.endingNew++;
    }
    const pin = F.pin(row.pos);
    if (pin >= 0) { st.pinRows++; if (row.safe !== pin) { st.pinMiss++; rowBad.push(tag + ' pin'); } }
  }
  {
    /* 200 seeded trips on h1a and h2b (the spec's two routes), then 120 more on h1b and x12 */
    const plan = [['h1a', 100], ['h2b', 100], ['h1b', 60], ['x12', 60]];
    for (const [r, n] of plan) for (let s = 0; s < n; s++) {
      const v = CELLS[r][s % CELLS[r].length], seed = 8100 + s;
      const cfg = Object.assign(D.runConfig(r, v, seed), STEADY);
      drive(MR0, cfg, seed, { rows: true, post: (g, row, F) => { if (row) rowCheck(g, row, F, r + v + seed); } });
      rowStats.trips++;
    }
    const st = rowStats;
    check(G, '3-lane roads, every spawn row of ' + st.trips + ' seeded trips (100 on h1a, 100 on h2b, 60 on h1b, 60 on x12; ' + st.rows + ' rows): no static blocker in the safe lane, at most n - 1 static blockers (2 on 3 lanes, 1 on 2 lanes), static blockers plus riders drawing level never above n - 1, no entity in a lane that does not exist, and every cyclist (' + st.cyc + ') in lane 0',
      st.trips === 320 && st.rows > 20000 && st.safeBlocked === 0 && st.over === 0 && st.overMoving === 0 && st.outside === 0 && st.cycRight === 0 && st.cyc > 100 && st.rows2 > 1000 && st.rows3 > 10000, { st, bad: rowBad.slice(0, 6) });
    check(G, 'checkpoints on fewer lanes, same rows: no boom on a 2-lane row or inside a narrowing window (' + st.boomIn2 + ', ' + st.boomInWindow + '); a 2-lane boom (' + st.boom2 + ') never covers the safe lane; a 1-lane boom (' + st.boom1 + ') stands only on a 3-lane row with the safe lane in the middle, never with the safe lane at an edge',
      st.boomIn2 === 0 && st.boomInWindow === 0 && st.boomSafe === 0 && st.boom1Edge === 0 && st.boom1 > 20 && st.boom2 > 100, st);
    check(G, 'narrowing rows, same trips: from the warning sign to the end of the run-off the safe lane is the merge lane on every row (' + st.pinRows + ' rows), and from the sign to the widening the ending lane gets no new entity of any kind (' + st.endingNew + ')',
      st.pinRows > 2000 && st.pinMiss === 0 && st.endingNew === 0, st);
  }
  {
    /* a test route of 2-lane segments: the h1b numbers on a lane table of 2s (allowed by the data, used by no route) */
    const st2 = { rows: 0, over: 0, safe: 0, booms: 0, outside: 0, cycRight: 0, cyc: 0, cycRows: 0, cycRowBlocked: 0, kanjo: 0, trips: 0 };
    for (let s = 0; s < 100; s++) {
      const v = ['tuk', 'car', 'mpv'][s % 3], seed = 8400 + s, base = D.runConfig('h1b', v, seed);
      const cfg = Object.assign(fourLane(D, base, 'h1b', seed), STEADY, { lanes: { count: [2, 2, 2], pinches: [], warn: 30, taper: 14, runoff: 14 }, laneDensity: base.laneDensity });
      const g = drive(MR0, cfg, seed, { rows: true, post: (g2, row) => {
        if (!row) return;
        st2.rows++;
        if (row.statics.length > 1) st2.over++;
        if (!row.ents.some((e) => e.type === 'repair') && row.statics.indexOf(row.safe) >= 0) st2.safe++;
        for (const e of row.ents) {
          if (e.type === 'askari') st2.booms++;
          if ((e.type === 'askari' ? e.lane + e.span - 1 : e.lane) > 1) st2.outside++;
          if (e.type === 'boda' && e.kind === 'cycle') { st2.cyc++; if (e.lane !== 0) st2.cycRight++; }
        }
        /* a cyclist drawing level with the new row takes the whole cap: no static blocker at all, so lane 1 is clear */
        if (row.cycAlign > 0) { st2.cycRows++; if (row.statics.length) st2.cycRowBlocked++; }
      } });
      st2.kanjo += g.kanjoSeen; st2.trips++;
    }
    check(G, '2-lane road (a test route of 2-lane segments, 100 trips, ' + st2.rows + ' rows): at most 1 static blocker, never in the safe lane, nothing in lane 2 or 3, no checkpoint at all (0 booms spawned, 0 passed), cyclists in lane 0 only, and on the ' + st2.cycRows + ' rows with a cyclist drawing level there is no static blocker, so lane 1 is clear',
      st2.trips === 100 && st2.rows > 5000 && st2.over === 0 && st2.safe === 0 && st2.booms === 0 && st2.kanjo === 0 && st2.outside === 0 && st2.cycRight === 0 && st2.cyc > 50 && st2.cycRows > 50 && st2.cycRowBlocked === 0, st2);
  }

  /* ---------- Must-Pass 5: narrowings ---------- */
  {
    /* the warning, by day and at night: the narrow event comes at the sign, at least 30 units and 3.0 s before the taper */
    const W = { day: { ev: 0, minUnits: 99, minSecs: 99, minSecsAny: 99, warn: 99, need: 0 }, night: { ev: 0, minUnits: 99, minSecs: 99, minSecsAny: 99, warn: 99, need: 0 } };
    const statics = { inMerge: 0, seen: 0 };
    let trips = 0, pace = { day: 0, night: 0, nd: 0, nn: 0 };
    for (const tod of ['day', 'night']) for (const r of RURAL) for (let s = 0; s < 25; s++) {
      const v = CELLS[r][s % CELLS[r].length], seed = 8600 + s;
      const cfg = Object.assign(cfgOf(r, v, seed, { light: tod }), STEADY), F = laneFns(cfg), w = W[tod];
      const top = cfg.maxSpeed * Math.max.apply(null, cfg.surface.map((x) => x.speed));
      w.warn = Math.min(w.warn, cfg.lanes.warn); w.need = Math.max(w.need, 3.0 * cfg.maxSpeed * Math.max.apply(null, F.wins.map((x) => cfg.surface[Math.floor(x.p / 150)].speed)));
      let cur = null, nitroSeen = false, born = {};
      drive(MR0, cfg, seed, { post: (g) => {
        const last = evOf(g, 'narrow');
        if (last) { cur = { at: last.at, t: g.time, d: g.dist }; nitroSeen = false; w.ev++; w.minUnits = Math.min(w.minUnits, last.at - g.dist); }
        if (cur) {
          if (g.nitro > 0) nitroSeen = true;
          if (g.dist >= cur.at) { const secs = g.time - cur.t; w.minSecsAny = Math.min(w.minSecsAny, secs); if (!nitroSeen) w.minSecs = Math.min(w.minSecs, secs); cur = null; }
        }
        /* every static blocker by where it stands: none in the merge lane from the sign to the end of the run-off */
        for (const e of g.ents) if ((e.type === 'pothole' || e.type === 'askari') && !born[e.id]) {
          born[e.id] = 1; const pos = g.dist + e.d;
          for (const x of F.wins) if (pos >= x.sign && pos < x.re) { statics.seen++; if (covers(e, F.base - 2)) statics.inMerge++; }
        }
        if (tod === 'day') { pace.day += g.speed; pace.nd++; } else { pace.night += g.speed; pace.nn++; }
      } });
      trips++;
      void top;
    }
    check(G, 'the warning, on ' + trips + ' trips (25 per rural route by day and 25 at night): the narrow event is sent at the sign, never less than 30 units before the taper (day ' + W.day.minUnits.toFixed(2) + ', night ' + W.night.minUnits.toFixed(2) + '), the warning distance is at least 3.0 s at the top pace of the stretch, and the measured time from the sign to the taper is at least 3.0 s on every pinch driven without nitro (day ' + W.day.minSecs.toFixed(2) + ' s, night ' + W.night.minSecs.toFixed(2) + ' s); night is never shorter than day in units, and longer in seconds',
      W.day.ev > 150 && W.night.ev > 150 && W.day.minUnits >= 30 && W.night.minUnits >= 30 && W.day.warn >= 30 && W.night.warn >= 30 && W.day.warn >= W.day.need - 1e-9 && W.night.warn >= W.night.need - 1e-9 &&
      W.day.minSecs >= 3.0 && W.night.minSecs >= 3.0 && W.night.warn >= W.day.warn && pace.night / pace.nn < pace.day / pace.nd, { W, statics });
    check(G, 'from the sign to the end of the run-off the merge lane holds no static blocker: ' + statics.seen + ' potholes and booms stood on those stretches, none in the merge lane',
      statics.seen > 300 && statics.inMerge === 0, statics);
  }
  const mergeStats = { trips: 0, merges: 0, hits: 0, hitTrips: [], natural: 0, naturalMerges: 0, naturalHits: 0, pinches: 0, leftEarly: 0, onVergeHits: 0, changes: 0, nearMiss: 0 };
  {
    /* a player held in the ending lane by script (no input of its own while it is there) is moved across by the game
       without a hit; 200 trips on the four rural routes. A hit is "caused by the merge" if it happens on the verge or
       within 1 s of the move. */
    for (let s = 0; s < 200; s++) {
      const r = RURAL[s % 4], v = CELLS[r][Math.floor(s / 4) % CELLS[r].length], seed = 8800 + s;
      const cfg = D.runConfig(r, v, seed);
      let lastMerge = -9, lc0 = 0, nm0 = 0;
      const g = drive(MR0, cfg, seed, {
        pre: (g2, F) => {
          for (const x of F.wins) if (g2.dist >= x.sign && g2.dist < x.te) g2.lane = F.base - 1;   /* the script holds the lane */
          if (g2.verge || g2.lane >= F.phys(g2.dist)) g2.apCool = 0.02;                              /* and keeps its hands off on the verge */
          g2._h = hitsOf(g2); g2._v = g2.verge;
        },
        post: (g2) => {
          if (evOf(g2, 'merge')) { lastMerge = g2.time; mergeStats.merges++; lc0 = g2.stats.laneChanges; nm0 = g2.stats.nearMiss; }
          if (g2.time - lastMerge < 1 && g2.stats.nearMiss > nm0 && g2.stats.laneChanges === lc0) mergeStats.nearMiss++;
          if (hitsOf(g2) > g2._h) { if (g2._v || g2.verge) mergeStats.onVergeHits++; if (g2._v || g2.verge || g2.time - lastMerge < 1) { mergeStats.hits++; mergeStats.hitTrips.push(r + v + seed); } }
        }
      });
      mergeStats.trips++; void g;
    }
    /* and 200 natural trips (steady bot, nothing scripted): the bot sees the closing lane and leaves it */
    for (let s = 0; s < 200; s++) {
      const r = RURAL[s % 4], v = CELLS[r][Math.floor(s / 4) % CELLS[r].length], seed = 9000 + s;
      const cfg = Object.assign(D.runConfig(r, v, seed), STEADY);
      let lastMerge = -9, seenTe = {};
      drive(MR0, cfg, seed, {
        pre: (g2) => { g2._h = hitsOf(g2); g2._v = g2.verge; },
        post: (g2, row, F) => {
          if (evOf(g2, 'merge')) { lastMerge = g2.time; mergeStats.naturalMerges++; }
          if (hitsOf(g2) > g2._h && (g2._v || g2.verge || g2.time - lastMerge < 1)) mergeStats.naturalHits++;
          for (const x of F.wins) if (!seenTe[x.p] && g2.dist >= x.p) { seenTe[x.p] = 1; mergeStats.pinches++; if (g2.lane < F.base - 1) mergeStats.leftEarly++; }
        }
      });
      mergeStats.natural++;
    }
    const m = mergeStats;
    check(G, 'scripted hold, 200 trips: the player is held in the ending lane from the sign to the end of the taper with no input of its own; the game moves it into the merge lane ' + m.merges + ' times; zero hits on the verge or within 1 s of the move, and no near-miss pay comes from the move',
      m.trips === 200 && m.merges > 300 && m.hits === 0 && m.onVergeHits === 0 && m.nearMiss === 0, m);
    check(G, 'zero hits caused by a merge over 200 natural trips (steady bot, nothing scripted): ' + m.naturalMerges + ' moves by the game, 0 hits on the verge or within 1 s of one; the autopilot sees the closing lane and is out of it before the taper starts on ' + m.leftEarly + ' of ' + m.pinches + ' pinches',
      m.natural === 200 && m.naturalHits === 0 && m.pinches > 300 && m.leftEarly / m.pinches > 0.97, m);
  }

  /* ---------- Must-Pass 5: the merge lane occupied through the run-off expiry ---------- */
  {
    /* 200 trips on h1b and 200 on h2b (25 seeds x every licensed class and the endorsed van x 2 cases). The player is
       held in the ending lane by script and makes no input on the verge. A scripted vehicle is put alongside in the merge
       lane: case A, 1 unit before the taper end, moving at the player's pace or at 80% of it; case B, half a unit
       before the run-off ends, moving at 60%, 50% or 40% of it. So the merge lane is occupied when the taper ends and
       through the end of the run-off. */
    const H = { trips: 0, injected: 0, waits: 0, waitPast: 0, waitAtWiden: 0, maxWait: 0, hits: 0, overlapHeld: 0, overlapAfter: 0, placedBusy: 0, notEased: 0, easedSteps: 0, heartLost: 0, fareLost: 0, comboLost: 0, timerMoved: 0, comboWaitSteps: 0, endedOff: 0, classes: {}, movedWhileAlongside: 0 };
    const cases = [['taper', 1.0], ['taper', 0.8], ['runoff', 0.6], ['runoff', 0.5], ['runoff', 0.4]];
    for (const r of ['h1b', 'h2b']) for (const v of CELLS[r]) for (let s = 0; s < 25; s++) for (let half = 0; half < 2; half++) {
      const seed = 9300 + s, cs = half === 0 ? cases[s % 2] : cases[2 + (s % 3)];
      const cfg = D.runConfig(r, v, seed);
      const done = {}; let lastMerge = -9, stress = [], wait0 = null;
      drive(MR0, cfg, seed, {
        pre: (g, F) => {
          for (const x of F.wins) {
            if (g.dist >= x.sign && g.dist < x.te) g.lane = F.base - 1;
            const at = cs[0] === 'runoff' ? x.re - 0.5 : x.te - 1;
            if (!done[x.p] && g.dist >= at && g.lane >= F.base - 1) {
              done[x.p] = 1; H.injected++;
              const e = { id: 900000 + H.injected, type: 'boda', kind: 'cruiser', lane: F.base - 2, x: F.base - 2, d: 0.1, v: g.speed * cs[1], signal: 0, signalT: 0, weaveT: 99, spin: 0, vx: 0, stress: 1 };
              g.ents.push(e); stress.push(e);
            }
          }
          if (g.verge || g.lane >= F.phys(g.dist)) g.apCool = 0.02;   /* no input of its own while it is on the verge */
          g._h = hitsOf(g); g._v = g.verge; g._hp = g.health; g._sc = g.score; g._lane = g.lane; g._busy = g.verge ? g.mergeBusy(F.phys(g.dist) - 1) : false;
          g._cb = g.combo; g._ct = g.comboTimer; g._past = !F.wins.some((x) => g.dist >= x.sign && g.dist < x.re);
        },
        post: (g, row, F) => {
          const merged = !!evOf(g, 'merge');
          if (merged) {
            lastMerge = g.time;
            /* the move happened on this step: the clear-alongside test must have said "clear" on the state before it */
            const ml = g.lane;
            if (stress.some((e) => !e.crashed && !e.scatter && !e.hit && Math.abs(g.geom.entX(e) - ml) < g.geom.halfW(e) + g.cfg.pHalfW && e.d > -((g.geom.lenOf(e) + g.cfg.pLen) / 2 + 0.3) + 0.2 && e.d < (g.geom.lenOf(e) + g.cfg.pLen) / 2 + 1.2)) H.placedBusy++;
            if (wait0 !== null) { H.maxWait = Math.max(H.maxWait, g.dist - wait0); wait0 = null; }
          }
          if (g._v && g.verge) {
            /* still waiting: it must be on the verge, and past the run-off it must be eased to half pace */
            if (wait0 === null) wait0 = g.dist;
            /* past the run-off as the step began (the game decides on the state before it moves anything) */
            if (g._past) { H.easedSteps++; if (!g.easing) H.notEased++; }
            if (g.health < g._hp) H.heartLost++;
            if (g.score < g._sc) H.fareLost++;
            /* the wait costs no combo, by any path: a combo that is broken by a hit OR runs out on its own timer while
               the vehicle waits on the verge is a failure (the timer is paused for the whole wait). Timer expiry is
               not excluded. The timer itself must not move while it waits. */
            if (g.combo < g._cb) H.comboLost++;
            if (g.combo > 0 && g.comboTimer !== g._ct) H.timerMoved++;
            if (g.combo > 0) H.comboWaitSteps++;
            if (g.lane !== g._lane) H.movedWhileAlongside++;
          }
          if (g._v && !g.verge && !merged) {
            /* the wait ended without a move: the widening came and the verge is the reopened lane */
            const np = F.phys(g.dist);
            if (np === F.base && g.lane === F.base - 1) H.waitAtWiden++; else H.endedOff++;
            if (wait0 !== null) { H.maxWait = Math.max(H.maxWait, g.dist - wait0); wait0 = null; }
          }
          for (const e of stress) {
            if (e.crashed || e.hit) continue;
            if (overlapsPlayer(g, e)) { if (g.verge) H.overlapHeld++; else if (g.time - lastMerge < 1.0) H.overlapAfter++; }
          }
          if (hitsOf(g) > g._h && (g._v || g.verge || g.time - lastMerge < 1)) H.hits++;
          if (evOf(g, 'verge')) H.waitPast++;
        }
      });
      H.trips++; H.classes[r + ':' + v] = (H.classes[r + ':' + v] || 0) + 1;
    }
    check(G, 'merge lane occupied through the run-off expiry: ' + H.trips + ' trips (200 on h1b, 200 on h2b; tuk tuk, Taxi, MPV and the endorsed van, 25 seeds each, a vehicle alongside at the player\'s pace or slower), ' + H.injected + ' scripted vehicles. The player is never hit on the verge or within 1 s of being moved, never overlaps the vehicle alongside while it waits or after it is moved, and is never moved while the clear-alongside test says occupied',
      H.trips === 400 && Object.keys(H.classes).length === 8 && Object.values(H.classes).every((n) => n === 50) && H.injected > 800 && H.hits === 0 && H.overlapHeld === 0 && H.overlapAfter === 0 && H.placedBusy === 0, H);
    check(G, 'the wait on the verge: ' + H.waitPast + ' waits went past the end of the run-off (longest ' + H.maxWait.toFixed(1) + ' units) and ' + H.waitAtWiden + ' lasted to the widening, where the wait ends with the player in the reopened lane and no hit. While it waits the player stays in the ending lane, is eased to half pace on every step past the run-off (' + H.easedSteps + ' steps), and loses no heart, fare or combo: no combo ends during a wait by a hit or by its own timer running out (timer expiry counts as a loss here), and the combo timer does not move on any of the ' + H.comboWaitSteps + ' steps waited with a combo running',
      H.waitPast > 100 && H.waitAtWiden > 0 && H.notEased === 0 && H.easedSteps > 1000 && H.heartLost === 0 && H.fareLost === 0 && H.comboLost === 0 && H.timerMoved === 0 && H.comboWaitSteps > 1000 && H.movedWhileAlongside === 0 && H.endedOff === 0, H);

    /* the code check: no path moves the player into a lane the clear-alongside test reports occupied */
    const game = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
    const sets = game.match(/g\.lane = [^;]+;/g) || [];
    /* phase 9 edit (revision 8.2): overlap adds two named lane moves in its own block after laneStep: the move out to lane O
       (ovStart, g.lane = ov.O) and the settle in the merge target (ovSettle, g.lane = ov.target). The Phase 8 paths are
       counted as before (reset, input, the move off the verge), the narrowing code is sliced up to the overlap block, and
       the rule this protects is unchanged: the only move off the verge is guarded by mergeBusy. */
    const ovSets = (game.match(/g\.lane = ov\.O;/g) || []).length === 1 && (game.match(/g\.lane = ov\.target;/g) || []).length === 1;
    const ls = game.slice(game.indexOf('function laneStep()'), game.indexOf('---------- revision 8.2: overlap (REV8-2'));
    const guard = /if \(!mergeBusy\(ml\)\) \{[\s\S]{0,80}g\.lane = ml;/.test(ls);
    const harnessFile = process.env.MR_PLAN_HARNESS || path.join(__dirname, '../sim/harness.cjs');
    const harness = fs.existsSync(harnessFile) ? fs.readFileSync(harnessFile, 'utf8') : null;
    check(G, 'code check: js/game.js assigns the player\'s lane in exactly three Phase 8 places (the reset, the player\'s own input, and the move off the verge) plus the two named overlap paths of phase 9 (the move out to lane O and the settle in the merge target), the move is inside "if (!mergeBusy(ml))" and nowhere else in the narrowing code, and there is no forced-merge fallback (no "past" or "forced" branch that merges while busy)' + (harness ? '; the plan harness has the same single guarded path' : ''),
      sets.length === 5 && ovSets && guard && (ls.match(/g\.lane = /g) || []).length === 1 && !/forced/i.test(game) && !/\|\| past/.test(game) &&
      (!harness || (!/forcedMerge|\|\| past/.test(harness) && /if \(!busy\) \{ LS\.autoMerge\+\+; g\.lane = ml;/.test(harness) && (harness.match(/g\.lane = /g) || []).length === 2 && (harness.match(/g\.lane = S\.O;/g) || []).length === 1)), { sets, guard });   /* phase 9 edit: plus the overlap move out (g.lane = S.O) */
  }

  /* ---------- Must-Pass 5: the widening ---------- */
  {
    const Wd = { widen: 0, pinches: 0, laneEnd: 0, notEmpty: 0, lanesAfter: 0, trips: 0, usedLater: 0 };
    for (const r of RURAL) for (let s = 0; s < 30; s++) {
      const v = CELLS[r][s % CELLS[r].length], seed = 9600 + s, cfg = Object.assign(D.runConfig(r, v, seed), STEADY);
      let done = true;
      const g = drive(MR0, cfg, seed, { rows: true, post: (g2, row, F) => {
        const last = evOf(g2, 'widen');
        if (last) {
          Wd.widen++;
          /* the reopened lane is empty at the widening: anything in it stands at or beyond the widening point */
          for (const e of g2.ents) {
            const lane = e.type === 'boda' ? Math.round(e.x) : (e.type === 'askari' ? e.lane + e.span - 1 : e.lane);
            if (e.pulled || e.scatter || e.crashed || e.hit || e.gone) continue;
            if (lane >= F.base - 1 && g2.dist + e.d < last.at - 0.6) Wd.notEmpty++;
          }
          if (g2.snapshot().lanes === F.base) Wd.lanesAfter++;
        }
        if (row && row.NL === F.base && F.wins.some((x) => row.pos >= x.q && row.pos < x.q + 20) && row.ents.some((e) => e.lane === F.base - 1)) Wd.usedLater++;
      } });
      done = g.endReason === 'terminus';
      Wd.trips++;
      if (done) { Wd.pinches += cfg.lanes.pinches.length; Wd.laneEnd += g.log.filter((e) => e.type === 'laneEnd').length; Wd.widenDone = (Wd.widenDone || 0) + g.log.filter((e) => e.type === 'widen').length; }
    }
    check(G, '2-to-3 widening, 120 trips: a widen event is sent at every widening reached (' + Wd.widen + '; every pinch of every completed trip has its narrow, lane end and widen events), the snapshot is back to 3 lanes, the new lane is empty at the widening (nothing in it short of the widening point), and new rows use it from that point on (' + Wd.usedLater + ' rows)',
      Wd.widen > 200 && Wd.widenDone === Wd.pinches && Wd.laneEnd === Wd.pinches && Wd.notEmpty === 0 && Wd.lanesAfter === Wd.widen && Wd.usedLater > 50, Wd);
  }

  /* ---------- Must-Pass 6: checkpoints per trip, yield zones ---------- */
  {
    const K = {}; let k1 = 0, k0 = 0, n = 0;
    for (const r of ['h1b', 'x12', 'h2b']) {
      K[r] = { lanes: 0, four: 0, n: 0 };
      for (let s = 0; s < 60; s++) {
        const v = CELLS[r][s % CELLS[r].length], seed = 7000 + s;
        const a = Object.assign(D.runConfig(r, v, seed), STEADY), b = Object.assign(fourLane(D, D.runConfig(r, v, seed), r, seed), STEADY);
        const ga = drive(MR0, a, seed), gb = drive(MR0, b, seed);
        K[r].lanes += ga.kanjoSeen; K[r].four += gb.kanjoSeen; K[r].n++; k1 += ga.kanjoSeen; k0 += gb.kanjoSeen; n++;
      }
      K[r].ratio = Math.round(1000 * K[r].lanes / K[r].four) / 1000;
    }
    const ratio = k1 / k0;
    check(G, 'checkpoints per trip on the three rural routes with kanjo (h1b, x12, h2b; the village loop has none and b2k is not built), 180 trips on lanes against the same trips on four lanes: ' + (k1 / n).toFixed(2) + ' against ' + (k0 / n).toFixed(2) + ', ' + ((ratio - 1) * 100).toFixed(1) + '%, inside the 15% bound. Per route (not bounded by the spec, reported): h1b ' + K.h1b.ratio + ', x12 ' + K.x12.ratio + ', h2b ' + K.h2b.ratio,
      n === 180 && Math.abs(ratio - 1) <= 0.15 && k0 > 500, { K, ratio });
  }
  {
    const Z = { cfgs: 0, zones: 0, moved: 0, overlap: 0, past: 0, replay: 0, kinds: 0, rainCfgs: 0, live: 0, liveSteps: 0, liveTrips: 0, movedRain: 0 };
    for (const r of RURAL) for (let seed = 0; seed < 200; seed++) for (const rain of [false, true]) {
      const v = CELLS[r][seed % CELLS[r].length];
      const cond = { light: 'day', rain, fog: false };
      const cfg = cfgOf(r, v, seed, cond), again = cfgOf(r, v, seed, cond), raw = D.encounters(r, seed, 'day');
      const tbl = rain ? cfg.surfaceRain : cfg.surface;
      const wz = Math.max(1, ...tbl.map((x) => x.wetZone || 1)), spk = Math.max(1, ...tbl.map((x) => x.speed));
      Z.cfgs++; if (rain) Z.rainCfgs++;
      if (JSON.stringify(cfg.zones) !== JSON.stringify(again.zones)) Z.replay++;
      if (JSON.stringify(cfg.zones.map((z) => [z.kind, z.slow, z.secs])) !== JSON.stringify(raw.map((z) => [z.kind, z.slow, z.secs]))) Z.kinds++;
      cfg.zones.forEach((z, i) => {
        Z.zones++;
        if (z.at !== raw[i].at) { Z.moved++; if (rain) Z.movedRain++; }
        /* the whole interval: start to start plus seconds x wet multiplier x slow x top pace x 1.65 */
        const ext = z.secs * wz * z.slow * cfg.maxSpeed * spk * 1.65;
        for (const [p, q] of cfg.lanes.pinches) if (z.at < q && z.at + ext > p - cfg.lanes.warn) Z.overlap++;
        if (z.at >= cfg.tripLen) Z.past++;
      });
      /* and in the run itself: the vehicle is never inside a zone while it is inside a narrowing window */
      if (seed < 15) {
        const F = laneFns(cfg);
        drive(MR0, Object.assign(clone(cfg), STEADY), seed, { post: (g) => { if (g.inZone) { Z.liveSteps++; if (F.inWindow(g.dist)) Z.live++; } } });
        Z.liveTrips++;
      }
    }
    check(G, 'yield zones: on ' + Z.cfgs + ' trip configs (200 seeds per rural route, rain off and on) no zone\'s whole interval (start to start plus seconds x wet-weather multiplier x slow x top pace x 1.65) overlaps any narrowing window, sign to widening (' + Z.zones + ' zones, ' + Z.moved + ' moved to 2 units past a widening, ' + Z.movedRain + ' of them in rain); the shift is the same on a rebuild, changes no kind, slow factor or seconds, and pushes no zone past the terminus; on ' + Z.liveTrips + ' driven trips the vehicle is never inside a zone while inside a window (' + Z.liveSteps + ' zone steps)',
      Z.cfgs === 1600 && Z.rainCfgs === 800 && Z.zones > 1200 && Z.moved > 300 && Z.overlap === 0 && Z.past === 0 && Z.replay === 0 && Z.kinds === 0 && Z.live === 0 && Z.liveSteps > 5000, Z);
  }

  /* ---------- Must-Pass 7: traffic, replay, hitboxes ---------- */
  {
    /* traffic in the ending lane: 200 trips. A rider never moves into the player's lane at close range, no live rider is
       ever in a lane that does not exist at its place, and a rider that pulled off never touches the player. */
    const T = { trips: 0, cuts: 0, ghost: 0, pulloffs: 0, pullHits: 0, closed: 0, steps: 0, closed4: 0, steps4: 0, intoEnding: 0 };
    for (let s = 0; s < 200; s++) {
      const r = RURAL[s % 4], v = CELLS[r][Math.floor(s / 4) % CELLS[r].length], seed = 9800 + s;
      const cfg = Object.assign(D.runConfig(r, v, seed), STEADY);
      const lanesBefore = {}, pulled = {};
      const g = drive(MR0, cfg, seed, {
        pre: (g2) => { for (const e of g2.ents) if (e.type === 'boda') lanesBefore[e.id] = e.lane; },
        post: (g2, row, F) => {
          const np = F.phys(g2.dist); let cov = 0;
          for (let l = 0; l < np; l++) if (g2.ents.some((e) => (e.type === 'pothole' || e.type === 'askari' || e.type === 'boda') && !e.hit && !e.gone && !e.scatter && !e.crashed && e.d > 0 && e.d < 3 && Math.abs(g2.geom.entX(e) - l) < g2.geom.halfW(e) + cfg.pHalfW - 0.08)) cov++;
          if (cov >= np) T.closed++;
          T.steps++;
          for (const e of g2.ents) {
            if (e.type !== 'boda') continue;
            if (e.pulled) pulled[e.id] = 1;
            if (e.crashed || e.scatter) continue;
            const was = lanesBefore[e.id];
            if (was !== undefined && was !== e.lane) {
              /* the rule is checked on the state before the step moves anything; one step of travel is under 0.1 units */
              if (e.lane === g2.lane && e.d < 3.1 && e.d > -1.4) T.cuts++;
              if (e.lane >= F.spawn(g2.dist + e.d)) T.intoEnding++;
            }
            if (e.x === e.lane && e.lane >= F.phys(g2.dist + e.d)) T.ghost++;
          }
          const last = evOf(g2, 'hit');
          if (last && pulled[last.id]) T.pullHits++;
        }
      });
      T.pulloffs += g.laneStats.pulloffs; T.trips++;
      if (s < 80) {
        const b = Object.assign(fourLane(D, D.runConfig(r, v, seed), r, seed), STEADY);
        drive(MR0, b, seed, { post: (g2) => {
          let cov = 0;
          for (let l = 0; l < 4; l++) if (g2.ents.some((e) => (e.type === 'pothole' || e.type === 'askari' || e.type === 'boda') && !e.hit && !e.gone && !e.scatter && !e.crashed && e.d > 0 && e.d < 3 && Math.abs(g2.geom.entX(e) - l) < g2.geom.halfW(e) + b.pHalfW - 0.08)) cov++;
          if (cov >= 4) T.closed4++;
          T.steps4++;
        } });
      }
    }
    check(G, 'traffic in the ending lane, 200 trips: no rider changes into the player\'s lane at close range (' + T.cuts + '), none changes into a lane that is ending (' + T.intoEnding + '), no live rider sits in a lane that does not exist at its place (' + T.ghost + '), and no rider that pulled off touches the player (' + T.pulloffs + ' pull-offs, ' + T.pullHits + ' contacts)',
      T.trips === 200 && T.cuts === 0 && T.intoEnding === 0 && T.ghost === 0 && T.pullHits === 0, T);
    const share = T.closed / T.steps, share4 = T.closed4 / T.steps4;
    check(G, 'every lane covered just ahead by moving or static traffic: ' + (share * 100).toFixed(3) + '% of driving time over 200 trips on the rural routes, inside the 0.15% bound (the same measure on four lanes, 80 of those trips: ' + (share4 * 100).toFixed(3) + '%)',
      share <= 0.0015 && T.steps > 1000000, { share, share4, closed: T.closed, steps: T.steps });

    /* the pull-off, forced: a rider in the ending lane boxed in by a slow vehicle alongside leaves the road at the lane end */
    const P = { cases: 0, pulled: 0, hits: 0, removed: 0, ghost: 0 };
    for (let s = 0; s < 30; s++) {
      const seed = 9950 + s, cfg = D.runConfig('h2b', ['tuk', 'car', 'mpv', 'van'][s % 4], seed);
      let inj = false, ids = [];
      const g = drive(MR0, cfg, seed, {
        pre: (g2, F) => {
          const x = F.wins[0];
          if (!inj && g2.dist >= x.te - 9) {
            inj = true; P.cases++;
            const mk = (lane, d, v2, id) => ({ id, type: 'boda', kind: 'loader', lane, x: lane, d, v: v2, signal: 0, signalT: 0, weaveT: 99, spin: 0, vx: 0 });
            /* 5 units ahead in the ending lane, with two riders boxing it in alongside in the merge lane, all at the player's pace */
            const a = mk(F.base - 1, 5.0, g2.speed, 800001), b = mk(F.base - 2, 5.3, g2.speed, 800002), c = mk(F.base - 2, 4.4, g2.speed, 800003);
            g2.ents.push(a, b, c); ids = [a];
          }
          g2._h = hitsOf(g2);
        },
        post: (g2, row, F) => {
          for (const e of ids) { if (!e.pulled && !e.crashed && !e.scatter && e.x === e.lane && e.lane >= F.phys(g2.dist + e.d)) P.ghost++; }
          const last = evOf(g2, 'hit');
          if (last && last.id === 800001 && ids[0].pulled) P.hits++;
        }
      });
      if (ids[0] && ids[0].pulled) { P.pulled++; if (g.ents.indexOf(ids[0]) < 0) P.removed++; }
      else if (ids[0] && (ids[0].lane < 2 || ids[0].crashed || ids[0].scatter)) P.merged = (P.merged || 0) + 1;
    }
    check(G, 'the pull-off, forced on 30 trips: a rider boxed in in the ending lane either merges under the fairness rule or pulls off onto the verge at the lane end (' + P.pulled + ' pulled off, ' + (P.merged || 0) + ' merged or were scattered); it is never left riding in a lane that has ended, a pulled-off rider is taken off the road, and none touches the player',
      P.cases === 30 && P.pulled >= 10 && P.pulled + (P.merged || 0) === 30 && P.removed === P.pulled && P.hits === 0 && P.ghost === 0, P);
  }
  {
    const cfg = D.runConfig('h2b', 'car', 42);
    const a = runLog(MR0, cfg, 42), b = runLog(boot(), boot().Data.runConfig('h2b', 'car', 42), 42);
    const g = MR0.createGame(); g.start(42, true, cfg); let i = 0; while (g.mode === 'running' && i++ < 120 * 900) g.step();
    const kinds = {}; for (const e of g.events(0)) kinds[e.type] = (kinds[e.type] || 0) + 1;
    check(G, 'replay: seed 42 on h2b with its three pinches replays identically twice in Node (two fresh game instances and a second boot of the sources): same event log hash, event count, ticks, score and end; the log holds 3 narrow, 3 laneEnd and 3 widen events',
      a.hash === b.hash && a.n === b.n && a.ticks === b.ticks && a.score === b.score && a.end === b.end && a.end === 'terminus' && kinds.narrow === 3 && kinds.laneEnd === 3 && kinds.widen === 3, { a: [a.hash, a.n, a.ticks, a.score, a.end], kinds });
  }
  {
    /* the static clearance checks of the spec (5.1) for the four built classes, with the 1-lane boom (half width 0.46) */
    const exp = { tuk: [0.42, 1.10, 0.60], car: [0.46, 1.14, 0.64], mpv: [0.48, 1.16, 0.66], van: [0.50, 1.18, 0.68] };
    const rows = VEH.map((v) => {
      const hw = D.VEHICLES[v].halfW, pot = 0.28 + hw - 0.08, b2 = 0.96 + hw - 0.08, b1 = 0.46 + hw - 0.08;
      const r2 = (x) => Math.round(x * 100) / 100;
      return { v, pot: r2(pot), b2: r2(b2), b1: r2(b1), ok: pot < 1 && b2 < 1.5 && b1 < 1 && r2(pot) === exp[v][0] && r2(b2) === exp[v][1] && r2(b1) === exp[v][2] };
    });
    /* and in the sim, on a 3-lane road: a 1-lane boom in the next lane is cleared by a settled vehicle on either side, and
       hits one in its own lane; a 2-lane boom on lanes 1 and 2 is cleared from lane 0 */
    const dyn = VEH.map((v) => {
      const r = v === 'van' ? 'h2b' : (v === 'tuk' ? 'h1a' : 'h2b'), base = D.runConfig(r, v, 3);
      const cfg = Object.assign(clone(base), { weights: { stage: 0, pothole: 0, boda: 0, askari: 0 }, zones: [], grace: 0 });
      const pass = (playerLane, boomLane, span) => {
        const g = MR0.createGame(); g.start(3, false, cfg);
        g.lane = playerLane; g.px = playerLane; g.ents.length = 0;
        const e = { id: 700000, type: 'askari', lane: boomLane, span, d: 6 }; g.ents.push(e);
        const half = g.geom.halfW(e);
        let i = 0; while (g.mode === 'running' && i++ < 600 && g.ents.indexOf(e) >= 0) { g.ents = g.ents.filter((x) => x === e); g.step(); }
        return { hit: g.stats.hits.askari, half };
      };
      const left = pass(1, 0, 1), right = pass(1, 2, 1), own = pass(1, 1, 1), two = pass(0, 1, 2);
      return { v, ok: left.hit === 0 && right.hit === 0 && own.hit === 1 && two.hit === 0 && Math.abs(left.half - 0.46) < 1e-9 && Math.abs(two.half - 0.96) < 1e-9 };
    });
    check(G, 'hitboxes, the four built classes: a settled vehicle clears a pothole in the next lane (0.42, 0.46, 0.48, 0.50 lanes, needs under 1), a 2-lane boom in the next lanes (1.10, 1.14, 1.16, 1.18, needs under 1.5) and the new 1-lane boom in the next lane (0.60, 0.64, 0.66, 0.68, needs under 1; boom half width 0.46); in the sim on a 3-lane road each class passes a 1-lane boom on its left and on its right without a hit, hits one in its own lane, and passes a 2-lane boom on lanes 1 and 2 from lane 0',
      rows.every((x) => x.ok) && dyn.every((x) => x.ok), { rows, dyn });
  }

  /* ---------- Must-Pass 9: copy ---------- */
  {
    const main = fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8'), all = FILES.concat(['js/main.js', 'js/render.js', 'index.html']).map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
    const lines = ['ROAD NARROWS', 'RIGHT LANE ENDS. KEEP LEFT', 'Road narrows ahead. The right lane ends. Keep left.', 'MOVED LEFT', /* fixes 1 to 3 (AC-10, Banja 8.1) */ 'The right lane ended. You were moved into the left lane. Nothing lost.',
      'WAIT ON THE VERGE', 'Waiting on the verge at half pace until the lane beside you is clear. Nothing lost.', 'LANE OPENS', 'Lane opens. Three lanes again.', 'Lane opens. The verge is a lane again. Three lanes.'];
    const missing = lines.filter((l) => main.indexOf("'" + l + "'") < 0);
    check(G, 'copy: the sign banner, the status chips and the screen-reader lines for a narrowing, a move by the game, a wait on the verge and a widening are in js/main.js as listed for Banja (' + lines.length + ' strings); the rank-2 vehicle is "Taxi" (id car) and "Shared car" appears nowhere in the game sources',
      missing.length === 0 && D.VEHICLES.car.name === 'Taxi' && D.VEHICLES.car.id === 'car' && !/Shared car/i.test(all) && /case 'narrow':/.test(main) && /case 'merge':/.test(main) && /case 'verge':/.test(main) && /case 'widen':/.test(main), { missing });
  }

  /* ---------- the dash scan ---------- */
  {
    const scan = ['index.html', 'css/style.css', 'js/game.js', 'js/render.js', 'js/data.js', 'js/main.js', 'js/art.js', 'tests/career8-node.cjs', 'tests/career8-browser.cjs', 'tests/run-tests.cjs',
      'tests/career7-node.cjs', 'tests/career6-node.cjs', 'tests/career5-node.cjs', 'tests/career4-node.cjs', 'tests/career3-node.cjs', 'tests/career-node.cjs',
      'tests/career3-browser.cjs', 'tests/career4-browser.cjs', 'tests/career5-browser.cjs', 'tests/career6-browser.cjs', 'tests/career7-browser.cjs', 'tests/career-browser.cjs',
      'EVAL-PHASE-8.md', 'NOTES.md', '.build-logs/BRIEF-PHASE-9.md', '.build-logs/phase-8-sim-scratch/apply-lanes-sim-patch.py', '.build-logs/phase-8-sim-scratch/apply-lanes-harness.py'];
    const DASHES = new RegExp('[' + String.fromCharCode(0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d) + ']', 'g');
    const hits = [];
    for (const f of scan) {
      const p = path.join(ROOT, f);
      if (!fs.existsSync(p)) continue;
      const m = fs.readFileSync(p, 'utf8').match(DASHES);
      if (m) hits.push(f + ' x' + m.length);
    }
    check(G, 'no typographic en or em dashes and no curly quotes in the source, copy, tests, notes and sim patches this phase wrote or edited', hits.length === 0, hits);
  }
}

module.exports = { runChecks };
if (require.main === module) {
  const res = [];
  runChecks((g, n, ok, d) => { res.push({ g, n, ok, d }); console.log((ok ? '  PASS ' : '  FAIL ') + '[' + g + '] ' + n + (ok ? '' : '  -> ' + String(JSON.stringify(d)).slice(0, 3000))); });
  const bad = res.filter((r) => !r.ok);
  console.log('\n' + (res.length - bad.length) + '/' + res.length + ' phase 8 Node checks passed');
  process.exit(bad.length ? 1 : 0);
}
