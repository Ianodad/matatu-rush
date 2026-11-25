#!/usr/bin/env node
/* Matatu Rush: phase 2 Career checks in Node (no browser). Loads js/core.js, js/game.js, js/data.js and js/progress.js
   into fresh vm contexts with a fake localStorage that the test can share between "tabs", inspect and make throw.
   Covers GAME-SYSTEM 12.1 to 12.6 for what phase 2 uses: bank on crash and terminus, purchase, reload, corrupt save,
   backup restore, newer version, storage throwing, a write that fails mid-session, a stale second tab, autopilot,
   Classic keys untouched, and the Career run config.

   Run alone:  node tests/career-node.cjs        (also run as section 0b of node tests/run-tests.cjs) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILES = ['js/core.js', 'js/game.js', 'js/data.js', 'js/progress.js'];
const SRC = FILES.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
const KEY = 'matatuRush.save', BAK = 'matatuRush.save.bak', BEST = 'matatuRush.best', MUTED = 'matatuRush.muted', PROBE = 'matatuRush.__probe';

/* a localStorage double. data can be shared between two booted pages (two tabs). */
function mkStorage(data) {
  const st = { data: data || {}, sets: [], gets: [], failSet: false, failGet: false, failAll: false };
  const own = (k) => Object.prototype.hasOwnProperty.call(st.data, k);
  st.api = {
    getItem(k) { st.gets.push(k); if (st.failAll || st.failGet) throw new Error('SecurityError'); return own(k) ? st.data[k] : null; },
    setItem(k, v) { if (st.failAll || st.failSet) throw new Error('QuotaExceededError'); if (k !== PROBE) st.sets.push(k); st.data[k] = String(v); },
    removeItem(k) { if (st.failAll) throw new Error('SecurityError'); delete st.data[k]; }
  };
  st.count = (k) => st.sets.filter((x) => x === k).length;
  st.reset = () => { st.sets.length = 0; st.gets.length = 0; };
  return st;
}
/* boot one page: a fresh window with its own MR; storage null = localStorage throws on access (private mode) */
function boot(st) {
  const win = { location: { search: '' }, matchMedia: () => ({ matches: false }) };
  if (st) win.localStorage = st.api;
  else Object.defineProperty(win, 'localStorage', { get() { throw new Error('SecurityError'); } });
  win.window = win;
  const ctx = vm.createContext({ window: win, console });
  for (const [f, src] of SRC) vm.runInContext(src, ctx, { filename: f });
  return win.MR;
}
function run(MR, routeId, vehicleId, seed, autopilot, maxSec) {
  const g = MR.createGame();
  g.start(seed, autopilot, MR.Data.runConfig(routeId, vehicleId));
  let n = 0;
  while (g.mode === 'running' && n < 120 * (maxSec || 400)) { g.step(); n++; }
  return g;
}
function result(g, routeId, vehicleId, over) {
  const st = g.stats;
  return Object.assign({ autopilot: false, route: routeId, vehicle: vehicleId, endReason: g.endReason, score: g.score, dist: Math.round(g.dist),
    pickups: st.pickups, passengers: st.passengers, nearMiss: st.nearMiss, smashed: st.smashed, hits: st.hits.pothole + st.hits.boda + st.hits.askari, bestCombo: st.bestCombo }, over || {});
}
const saved = (st) => JSON.parse(st.data[KEY]);

function runChecks(check) {
  const G = 'career';
  /* ---------- version and the run config ---------- */
  {
    const st = mkStorage(), MR = boot(st), D = MR.Data;
    /* phase 3 raised the version (was 1.1.0 in phase 2); phase 4 raised it again to 1.3.0. The schema stays 1. */
    /* phase 5 raised it again to 1.4.0, phase 6 to 1.5.0, phase 7 to 1.6.0, phase 8 to 1.7.0 (phase 8 edit: the version string only, 1.6.0 to 1.7.0), phase 9 to 1.8.0 (phase 9 edit: the version string only, 1.7.0 to 1.8.0) */
    /* revision 8.4 R3 edit: 1.8.0 to 1.9.0 (version bump pairs with the ?v=1.9.0 cache-busting query on each <script src=...> in index.html) */
    check(G, 'MR.VERSION is 1.9.0 (revision 8.4 R3; schema version still 1)', MR.VERSION === '1.9.0' && MR.Progress.SCHEMA_V === 1, MR.VERSION);
    const ct = D.runConfig('h1a', 'tuk'), cc = D.runConfig('h1a', 'car');
    const built = MR.buildRunConfig(ct);
    const okT = ct.tripLen === 450 && ct.surface.length === 3 && ct.surface.every((s) => s.speed === 1 && s.lane === 1 && s.rut === 0 && s.pot === 1.2) &&
      ct.weights.askari === 0 && ct.askariFine === 0 && ct.nitroOn === false && ct.comboCap === 3 && ct.pHalfW === 0.22 && ct.pLen === 1 && ct.laneRate === 11 &&
      ct.startSpeed === 4.5 && ct.maxSpeed === 8 && ct.baseFare === 20 && ct.nearPay === 18 && ct.recordBest === false && ct.endReason === true && ct.fundiStop === true &&
      /* phase 3 adds the plan's rural traffic (bicycles, no private cars on all-murram h1a) and seed-rolled yield zones */
      Math.abs(built.mixCycle - 0.25 / 0.65) < 1e-9 && built.mixCar === 0 && built.weights.boda === 0.65 && built.zones.every((z) => z.slow > 0 && z.slow < 1) &&
      built.catchAt === 0 && built.night[0] === 0 && built.night[1] === 0 && built.rain === false;
    check(G, 'Career tuk tuk on h1a: bounded 3 x 150 unit trip, all murram, no kanjo, hoot only, x3 cap, tuk hitbox, no rain, night or inspection (phase 3: rural traffic 0.4 / 0.25 / 0, slow-down zones only)', okT,
      { tripLen: ct.tripLen, surface: ct.surface, fare: ct.baseFare, top: ct.maxSpeed });
    const okC = cc.tripLen === 450 && cc.surface.every((s) => s.speed === 0.94 && s.lane === 0.95 && s.rut === 0.6) && cc.nitroOn === true && cc.nitroTime === 2 &&
      cc.nitroMult === 1.5 && cc.comboCap === 4 && cc.pHalfW === 0.26 && cc.pLen === 1.25 && cc.maxSpeed === 8.5 && cc.baseFare === 25;
    check(G, 'Career taxi (id car) on h1a: murram grip 0.94 / 0.95 / 0.6 s rut, horn nitro 2 s at 1.5x, x4 cap, car hitbox', okC, { nitro: [cc.nitroTime, cc.nitroMult], surface: cc.surface[0] });
    check(G, 'plan numbers: taxi KSh 12,000 at hub 1, tuk tuk free, trip bonus 594 (tuk) and 756 (car), route h1a free and licensed',
      D.VEHICLES.car.price === 12000 && D.VEHICLES.car.hub === 'H1' && D.VEHICLES.tuk.price === 0 && D.tripBonus(D.ROUTES.h1a, D.VEHICLES.tuk) === 594 &&
      D.tripBonus(D.ROUTES.h1a, D.VEHICLES.car) === 756 && D.ROUTES.h1a.surf === 'mmm' && D.ROUTES.h1a.wAsk === 0);
    /* phase 3 scope (was hub 1, h1a and two classes in phase 2): nothing beyond hub 3 */
    check(G, 'this build ships hubs 1 to 3, routes h1a to h3b and four classes only (no x34, hub 4, minibus, bus or b2k)',
      Object.keys(D.HUBS).join() === 'H1,H2,H3' && Object.keys(D.ROUTES).join() === 'h1a,h1b,x12,h2a,h2b,x23,h3a,h3b' && Object.keys(D.VEHICLES).join() === 'tuk,car,mpv,van');
  }
  /* ---------- the sim with a Career config ---------- */
  {
    const st = mkStorage({ [BEST]: '5' }), MR = boot(st);
    st.reset();
    const g = run(MR, 'h1a', 'tuk', 3, true);
    const ev = g.log, over = ev[ev.length - 1];
    const spawnedAskari = ev.some((e) => e.type === 'hit' && e.kind === 'askari');
    check(G, 'an autopilot Career trip ends at the terminus after 450 units with endReason "terminus" in the log and snapshot',
      g.mode === 'gameover' && g.endReason === 'terminus' && g.dist >= 450 && over.type === 'gameover' && over.endReason === 'terminus' && g.snapshot().endReason === 'terminus',
      { dist: Math.round(g.dist), score: g.score, secs: Math.round(g.time) });
    check(G, 'a Career run never writes the Classic best (recordBest off), even with a fare above the stored best', st.count(BEST) === 0 && g.best === 5 && g.score > 5 && !spawnedAskari, { score: g.score, best: g.best });
    const g2 = run(MR, 'h1a', 'tuk', 3, true), g3 = run(MR, 'h1a', 'car', 3, true);
    check(G, 'Career trips are deterministic: same seed, same event log; the car drives a different trip', JSON.stringify(g.log) === JSON.stringify(g2.log) && JSON.stringify(g.log) !== JSON.stringify(g3.log));
    const crash = (() => { for (let s = 1; s < 400; s++) { const q = MR.createGame(); q.start(s, false, MR.Data.runConfig('h1a', 'tuk')); let n = 0; while (q.mode === 'running' && n < 120 * 120) { q.step(); n++; } if (q.endReason === 'crash') return q; } return null; })();
    check(G, 'a Career run with no input crashes before the terminus: endReason "crash", 3 hearts gone', !!crash && crash.health <= 0 && crash.dist < 450, crash && { dist: Math.round(crash.dist), score: crash.score });
  }
  /* ---------- first visit: defaults, migration, nothing written on load ---------- */
  {
    const st = mkStorage({ [BEST]: '777', [MUTED]: '1' }), MR = boot(st), P = MR.Progress;
    st.reset();
    P.load();
    const s = P.get();
    check(G, 'first Career visit: default save (KSh 0, tuk tuk, hub 1, h1a licensed), legacyBest flag set, and nothing is written on load',
      s.v === 1 && s.rev === 0 && s.cash === 0 && Object.keys(s.vehicles).join() === 'tuk' && s.hubs.H1.reached === 1 && s.routes.h1a.lic === 1 &&
      s.sel.vehicle === 'tuk' && s.sel.route === 'h1a' && s.flags.legacyBest === 1 && s.vehicles.tuk.name === 'Home Road' && st.sets.length === 0 && !(KEY in st.data), { sets: st.sets });
  }
  /* ---------- bank on crash and on terminus, one write each, rev up by one ---------- */
  let afterTwo = null;
  {
    const st = mkStorage({ [BEST]: '777', [MUTED]: '1' }), MR = boot(st), P = MR.Progress;
    P.load(); st.reset();
    const crash = { autopilot: false, route: 'h1a', vehicle: 'tuk', endReason: 'crash', score: 312, dist: 201, pickups: 6, passengers: 9, nearMiss: 1, smashed: 0, hits: 3, bestCombo: 3 };
    const r1 = P.bankRun(crash);
    const s1 = saved(st);
    check(G, 'bank on crash: the fare is banked with no trip bonus, in exactly one write of matatuRush.save, rev 0 to 1',
      r1.ok && r1.written && r1.banked === 312 && r1.bonus === 0 && st.count(KEY) === 1 && s1.cash === 312 && s1.rev === 1 && s1.routes.h1a.runs === 1 &&
      s1.routes.h1a.trips === 0 && s1.vehicles.tuk.trips === 0 && s1.vehicles.tuk.dist === 201 && s1.stats.runs === 1 && s1.stats.trips === 0 && s1.routes.h1a.best === 312,
      { sets: st.sets, cash: s1.cash, rev: s1.rev });
    st.reset();
    const term = Object.assign({}, crash, { endReason: 'terminus', score: 1400, dist: 452, hits: 1 });
    const r2 = P.bankRun(term);
    const s2 = saved(st);
    check(G, 'bank on terminus: fare plus the KSh 594 tuk tuk trip bonus, trip credit on route and vehicle, one write, rev 1 to 2, previous save copied to .bak',
      r2.ok && r2.banked === 1994 && r2.bonus === 594 && st.count(KEY) === 1 && st.count(BAK) === 1 && s2.cash === 312 + 1994 && s2.rev === 2 &&
      s2.routes.h1a.trips === 1 && s2.routes.h1a.runs === 2 && s2.vehicles.tuk.trips === 1 && s2.vehicles.tuk.dist === 653 && s2.stats.trips === 1 &&
      s2.stats.earned === 2306 && s2.routes.h1a.best === 1400 && JSON.parse(st.data[BAK]).rev === 1, { cash: s2.cash, sets: st.sets });
    check(G, 'Career writes leave the Classic keys exactly as they were (best 777, muted 1), and never write them', st.data[BEST] === '777' && st.data[MUTED] === '1' && st.count(BEST) === 0 && st.count(MUTED) === 0);
    /* a run result is whole: the fare can never be stored without the trip credit and stats of the same run */
    check(G, 'one run result is one stored object: cash, trip credit, distance and stats arrive together (no partial result in storage)',
      s2.cash - s1.cash === r2.banked && s2.stats.runs - s1.stats.runs === 1 && s2.routes.h1a.trips - s1.routes.h1a.trips === 1 && s2.stats.dist - s1.stats.dist === 452);
    st.reset();
    const q = P.bankRun(Object.assign({}, crash, { endReason: 'quit', score: 40, dist: 30 }));
    const s3 = saved(st);
    check(G, 'quit from pause banks the fare so far only: no trip bonus, no trip credit, no route best, one write',
      q.ok && q.banked === 40 && q.bonus === 0 && st.count(KEY) === 1 && s3.cash === 2346 && s3.routes.h1a.trips === 1 && s3.routes.h1a.best === 1400 && s3.rev === 3);
    st.reset();
    const a = P.bankRun(Object.assign({}, term, { autopilot: true }));
    check(G, 'autopilot guard in progress.js: an autopilot run result is refused and nothing is written', !a.ok && a.reason === 'autopilot' && st.sets.length === 0 && saved(st).cash === 2346);
    afterTwo = st;
  }
  /* ---------- persistence across a reload ---------- */
  {
    const MR2 = boot(afterTwo), P2 = MR2.Progress;
    afterTwo.reset();
    P2.load();
    const s = P2.get();
    check(G, 'reload: a new page loads the same Career (cash, rev, trips) and writes nothing on load',
      s.cash === 2346 && s.rev === 3 && s.routes.h1a.trips === 1 && afterTwo.sets.length === 0 && P2.status().loadedFrom === 'save', { cash: s.cash, rev: s.rev });
  }
  /* ---------- purchase ---------- */
  {
    const base = { v: 1, rev: 4, cash: 11999 };
    const st = mkStorage({ [KEY]: JSON.stringify(base) }), MR = boot(st), P = MR.Progress;
    P.load(); st.reset();
    const card = P.vehicleCard('car');
    const no = P.buyVehicle('car');
    check(G, 'Base: the taxi is locked when the wallet is short ("KSh 1 short") and a buy is refused with no write',
      card.state === 'locked' && card.reason === 'KSh 1 short' && !no.ok && st.sets.length === 0, { card });
    st.data[KEY] = JSON.stringify(Object.assign({}, base, { cash: 12500 }));
    const MRb = boot(st), Pb = MRb.Progress;
    Pb.load(); st.reset();
    const before = st.data[KEY];
    Pb.choose('car'); Pb.vehicleCard('car'); Pb.vehicleCard('tuk'); Pb.choose('tuk');
    check(G, 'a preview writes nothing: inspecting cards and picking vehicles in Base makes no storage write', st.sets.length === 0 && st.data[KEY] === before);
    const res = Pb.buyVehicle('car');
    const s = saved(st);
    check(G, 'purchase: one write takes KSh 12,000 and adds the taxi together (cash 12,500 to 500), rev 4 to 5, car selected, spent recorded',
      res.ok && st.count(KEY) === 1 && s.cash === 500 && !!s.vehicles.car && s.vehicles.tuk && s.rev === 5 && s.sel.vehicle === 'car' && s.stats.spent === 12000 &&
      JSON.parse(st.data[BAK]).cash === 12500 && Pb.current().vehicle === 'car', { sets: st.sets, cash: s.cash });
    st.reset();
    const again = Pb.buyVehicle('car');
    check(G, 'buying an owned vehicle is refused with no write', !again.ok && again.reason === 'owned' && st.sets.length === 0);
    const MRc = boot(st), Pc = MRc.Progress; Pc.load();
    const r = Pc.bankRun({ route: 'h1a', vehicle: 'car', endReason: 'terminus', score: 900, dist: 451 });
    check(G, 'after a reload the car is owned and a car trip banks its own KSh 756 trip bonus', Pc.owns('car') && r.ok && r.bonus === 756 && saved(st).cash === 500 + 900 + 756 && saved(st).vehicles.car.trips === 1);
  }
  /* ---------- corrupt save and backup ---------- */
  {
    const good = JSON.stringify({ v: 1, rev: 7, cash: 4321, vehicles: { tuk: { dist: 900 } } });
    const st = mkStorage({ [KEY]: '{"v":1,"cash":', [BAK]: good }), MR = boot(st), P = MR.Progress;
    st.reset();
    P.load();
    check(G, 'corrupt save: .bak is tried and restores the Career (KSh 4,321, rev 7) with a Depot notice; nothing written on load',
      P.get().cash === 4321 && P.get().rev === 7 && P.status().loadedFrom === 'backup' && P.notices().some((n) => n.id === 'backup') && st.sets.length === 0 && st.data[KEY] === '{"v":1,"cash":');
    P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'crash', score: 100, dist: 50 });
    check(G, 'the corrupt text is replaced only by the next real write, and is never copied into .bak', saved(st).cash === 4421 && saved(st).rev === 8 && st.data[BAK] === good);
    const st2 = mkStorage({ [KEY]: 'not json', [BAK]: '[]' }), MR2 = boot(st2), P2 = MR2.Progress;
    st2.reset(); P2.load();
    check(G, 'both save and .bak corrupt: Career starts from defaults in memory, the corrupt text stays untouched until the next write',
      P2.get().cash === 0 && P2.status().loadedFrom === 'defaults' && P2.notices().some((n) => n.id === 'corrupt') && st2.sets.length === 0 && st2.data[KEY] === 'not json');
    P2.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'crash', score: 60, dist: 40 });
    check(G, 'the first real write after a double corruption stores a valid save and leaves .bak alone', saved(st2).cash === 60 && saved(st2).rev === 1 && st2.data[BAK] === '[]');
  }
  /* ---------- sanitizing ---------- */
  {
    const raw = { v: 1, rev: 3.7, cash: -50, sel: { hub: 'H5', route: 'x99', vehicle: 'bus' },
      hubs: { H1: { reached: 0 }, H5: { reached: 1 } }, vehicles: { bus: { dist: 9 }, car: { dist: 12.9, impound: 9, up: { engine: 99, nitro: 7 }, fit: { tyre: 'm', rims: 'gold' }, looks: ['rims2'] } },
      routes: { h1a: { lic: 0, runs: 2.5, trips: -1 }, x99: { lic: 1 } }, story: { ch: 9, beats: { 'c9.x': 1 } }, respect: { dent: 500 }, junk: 1 };
    const st = mkStorage({ [KEY]: JSON.stringify(raw) }), MR = boot(st), P = MR.Progress;
    P.load();
    const s = P.get();
    check(G, 'sanitize: unknown hub, route and vehicle ids dropped, numbers floored and clamped, tuk tuk / hub 1 / h1a always present, tiers clamped, invalid sel falls back',
      s.rev === 3 && s.cash === 0 && !s.vehicles.bus && s.vehicles.tuk && s.vehicles.car.dist === 12 && s.vehicles.car.impound === 3 && s.vehicles.car.up.engine === 3 &&
      s.vehicles.car.up.nitro === 4 && s.vehicles.car.fit.tyre === '' && s.vehicles.car.fit.rims === '' && s.vehicles.car.looks.length === 0 && !s.hubs.H5 && s.hubs.H1.reached === 1 &&
      !s.routes.x99 && s.routes.h1a.lic === 1 && s.routes.h1a.runs === 2 && s.routes.h1a.trips === 0 && s.sel.vehicle === 'tuk' && s.sel.route === 'h1a' && s.sel.hub === 'H1' &&
      s.story.ch === 1 && Object.keys(s.story.beats).length === 0 && s.respect.dent === 60 && !('junk' in s) &&
      /* phase 9 (revision 8.2): the tuk tuk now carries up.nitro (its Nitro boost, sold once a Taxi is owned), sanitized to 0
         when absent; it was "no nitro key on the tuk tuk". The assertion stays as strict: the key exists and is 0. */
      s.vehicles.tuk.up.nitro === 0, s);
  }
  /* ---------- inherited property names as ids (Codex phase 2 HOLD, must-fix 1) ---------- */
  {
    const BAD = ['__proto__', 'constructor', 'toString'];
    const cases = [];
    for (const b of BAD) {
      /* bad route, owned car: the route falls back to h1a and the owned car (allowed on h1a) stays selected */
      cases.push([JSON.stringify({ v: 1, rev: 2, cash: 500, vehicles: { car: {} }, sel: { route: b, vehicle: 'car' } }), 'car']);
      cases.push([JSON.stringify({ v: 1, rev: 2, cash: 500, vehicles: { car: {} }, sel: { route: 'h1a', vehicle: b } }), 'tuk']);
      cases.push([JSON.stringify({ v: 1, rev: 2, cash: 500, sel: { route: b, vehicle: 'tuk' } }), 'tuk']);
      cases.push([JSON.stringify({ v: 1, rev: 2, cash: 500, sel: { hub: b, route: b, vehicle: b } }), 'tuk']);
    }
    /* hostile own keys as well: JSON.parse makes "__proto__" an own key, so it reaches sanitize as a real entry */
    cases.push(['{"v":1,"rev":2,"cash":500,"hubs":{"__proto__":{"reached":1}},"vehicles":{"__proto__":{"dist":1},"constructor":{"dist":2}},' +
      '"routes":{"__proto__":{"lic":1},"toString":{"lic":1}},"sel":{"hub":"__proto__","route":"__proto__","vehicle":"__proto__"}}', 'tuk']);
    cases.push(['{"v":1,"rev":2,"cash":500,"vehicles":{"constructor":{}},"routes":{"toString":{}},"sel":{"route":"toString","vehicle":"constructor"}}', 'tuk']);
    cases.push([JSON.stringify({ v: 1, rev: 2, cash: 500, sel: { route: ['h1a'], vehicle: { toString: 1 } } }), 'tuk']);
    const bad = [];
    for (const [text, want] of cases) {
      const st = mkStorage({ [KEY]: text }), MR = boot(st), P = MR.Progress;
      let err = null, s = null, cur = null, r = null;
      try {
        P.load(); s = P.get(); cur = P.current();
        r = P.bankRun({ route: cur.route, vehicle: cur.vehicle, endReason: 'terminus', score: 100, dist: 451 });
      } catch (e) { err = String(e); }
      const ok = !err && s.sel.route === 'h1a' && s.sel.vehicle === want && s.sel.hub === 'H1' && cur.route === 'h1a' && cur.vehicle === want &&
        Object.keys(s.vehicles).join() === (JSON.parse(text).vehicles && JSON.parse(text).vehicles.car ? 'tuk,car' : 'tuk') && Object.keys(s.routes).join() === 'h1a' && Object.keys(s.hubs).join() === 'H1' &&
        r.ok && r.written && saved(st).cash === 500 + 100 + (want === 'car' ? 756 : 594) && saved(st).rev === 3;
      if (!ok) bad.push({ text, err, sel: s && s.sel });
    }
    check(G, 'sel.route or sel.vehicle "__proto__", "constructor" or "toString" (and hostile own keys of those names): P.load() never throws, falls back to h1a and the tuk tuk (or the owned car when only the route is bad), and the Career plays and banks',
      bad.length === 0, bad);
    const st = mkStorage({ [KEY]: JSON.stringify({ v: 1, rev: 2, cash: 500, sel: { route: 'h1a', vehicle: 'tuk' } }) }), MR = boot(st), P = MR.Progress;
    P.load(); st.reset();
    let err = null, refused = true;
    try {
      for (const b of BAD) {
        P.choose(b);
        if (P.current().vehicle !== 'tuk' || P.owns(b)) refused = false;
        if (P.buyVehicle(b).ok || P.vehicleCard(b).state === 'owned' || typeof P.tripSeed(b) !== 'number') refused = false;
        const rr = P.bankRun({ route: b, vehicle: 'tuk', endReason: 'terminus', score: 9, dist: 9 });
        const rv = P.bankRun({ route: 'h1a', vehicle: b, endReason: 'terminus', score: 9, dist: 9 });
        if (rr.ok || rv.ok) refused = false;
      }
    } catch (e) { err = String(e); }
    check(G, 'inherited names passed to choose, owns, vehicleCard, buyVehicle, tripSeed and bankRun are refused without throwing and write nothing',
      !err && refused && st.sets.length === 0 && P.get().cash === 500, { err, refused, sets: st.sets });
    const stc = mkStorage({ [KEY]: JSON.stringify({ v: 1, rev: 2, cash: 500, vehicles: { car: {} }, sel: { route: 'h1a', vehicle: 'car' } }) }), Pc = boot(stc).Progress;
    Pc.load();
    check(G, 'control: a valid owned selection (taxi on h1a) still loads as saved', Pc.current().vehicle === 'car' && Pc.get().sel.vehicle === 'car');
  }
  /* ---------- newer version: read-only session ---------- */
  {
    const text = JSON.stringify({ v: 2, rev: 40, cash: 50000, vehicles: { car: {} }, future: { x: 1 } });
    const st = mkStorage({ [KEY]: text }), MR = boot(st), P = MR.Progress;
    st.reset(); P.load();
    const r = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'terminus', score: 500, dist: 451 });
    const b = P.buyVehicle('car');
    check(G, 'a save with a newer v is a read-only session: sanitized copy in memory, Depot notice, a run and a purchase write nothing, the stored text is untouched',
      P.status().readOnly === 'newer' && P.notices().some((n) => n.id === 'newer') && r.ok && !r.written && P.get().cash === 50000 + 500 + 594 &&
      !b.ok && st.sets.length === 0 && st.data[KEY] === text, { sets: st.sets });
  }
  /* ---------- storage throwing from the start ---------- */
  {
    const MR = boot(null), P = MR.Progress;
    P.load();
    const r = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'terminus', score: 1000, dist: 451 });
    const r2 = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'crash', score: 200, dist: 120 });
    check(G, 'localStorage throwing from the start: Career is playable in memory, store state "none", notice "Progress cannot be saved on this device"',
      MR.store.state() === 'none' && !MR.store.isOk() && r.ok && !r.written && r2.ok && P.get().cash === 1794 && P.get().rev === 2 &&
      P.notices().some((n) => n.text === 'Progress cannot be saved on this device'));
  }
  /* ---------- a write that fails mid-session ---------- */
  {
    const st = mkStorage({ [BEST]: '10' }), MR = boot(st), P = MR.Progress;
    P.load();
    const r1 = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'crash', score: 300, dist: 100 });
    const storedAfter1 = st.data[KEY];
    check(G, 'mid-session: with working storage the first run is written (store state "ok")', r1.ok && r1.written && MR.store.state() === 'ok' && MR.store.isOk() && saved(st).cash === 300);
    st.failSet = true; st.reset();
    const r2 = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'terminus', score: 1000, dist: 451 });
    const getsAt2 = st.gets.length;
    st.failSet = false; /* storage "works" again, but the session must stay memory only */
    const r3 = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'crash', score: 70, dist: 60 });
    MR.store.set(BEST, '999');
    const v = MR.store.get(KEY, null);
    check(G, 'mid-session failed write: the session turns memory only (state "failed", isOk false), with no further localStorage reads or writes',
      MR.store.state() === 'failed' && !MR.store.isOk() && st.sets.length === 0 && st.gets.length === getsAt2 && st.data[BEST] === '10', { gets: st.gets, sets: st.sets });
    check(G, 'mid-session failed write: later progress stays in the working copy and is never replaced by the older stored save',
      r2.ok && !r2.written && r3.ok && P.get().cash === 300 + 1594 + 70 && P.get().rev === 3 && JSON.parse(v).cash === 1964 && st.data[KEY] === storedAfter1 && saved(st).cash === 300,
      { working: P.get().cash, stored: saved(st).cash });
    check(G, 'mid-session failed write: Depot notice "Progress from this session cannot be saved"', P.notices().some((n) => n.text === 'Progress from this session cannot be saved'));
  }
  /* ---------- a read that fails mid-session (Codex phase 2 HOLD, must-fix 2) ---------- */
  {
    const text = JSON.stringify({ v: 1, rev: 4, cash: 1000 });
    const st = mkStorage({ [KEY]: text, [BEST]: '10' }), MR = boot(st), P = MR.Progress;
    P.load();
    check(G, 'read failure setup: an existing save loads at rev 4 with KSh 1,000 and storage "ok"', P.get().rev === 4 && P.get().cash === 1000 && MR.store.state() === 'ok');
    st.failGet = true; st.reset();
    const r1 = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'crash', score: 100, dist: 40 });
    const getsAt1 = st.gets.length;
    check(G, 'getItem throws before the first bank of a freshly loaded save: KSh 100 is banked in the working copy, reason "failed" not "stale", the tab is not read-only',
      r1.ok && !r1.written && r1.reason === 'failed' && r1.banked === 100 && P.get().cash === 1100 && P.get().rev === 5 && P.status().readOnly === '' && P.canChange() &&
      !P.notices().some((n) => n.id === 'stale'), { r1, status: P.status() });
    st.failGet = false; /* storage "works" again, but the session must stay memory only */
    const stale = P.checkStale();
    const r2 = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'terminus', score: 200, dist: 451 });
    MR.store.set(BEST, '999'); MR.store.get(KEY, null);
    check(G, 'after the failed read: later progress keeps adding up in the working copy (KSh 1,000 + 100 + 200 + 594, rev 6), checkStale says not stale',
      !stale && r2.ok && !r2.written && P.get().cash === 1894 && P.get().rev === 6 && P.get().routes.h1a.trips === 1 && P.status().readOnly === '', { cash: P.get().cash, rev: P.get().rev });
    check(G, 'after the failed read: no further localStorage reads or writes, isOk() false, state "failed", Depot notice "Progress from this session cannot be saved"',
      st.gets.length === getsAt1 && st.sets.length === 0 && st.data[BEST] === '10' && !MR.store.isOk() && MR.store.state() === 'failed' &&
      P.notices().some((n) => n.text === 'Progress from this session cannot be saved'), { gets: st.gets, sets: st.sets });
    check(G, 'after the failed read: the stored save is left exactly as it was (rev 4, KSh 1,000), and no .bak is written', st.data[KEY] === text && !(BAK in st.data));
    /* the same failure seen first by checkStale (Depot open, before Drive) */
    const st2 = mkStorage({ [KEY]: text }), MR2 = boot(st2), P2 = MR2.Progress;
    P2.load(); st2.failGet = true; st2.reset();
    const s2 = P2.checkStale();
    const getsAt2 = st2.gets.length;
    st2.failGet = false;
    const r3 = P2.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'crash', score: 100, dist: 40 });
    check(G, 'getItem throws inside checkStale: not stale, the session turns memory only, the next bank lands in the working copy with no further localStorage access',
      !s2 && P2.status().readOnly === '' && MR2.store.state() === 'failed' && r3.ok && !r3.written && P2.get().cash === 1100 && st2.gets.length === getsAt2 &&
      st2.sets.length === 0 && st2.data[KEY] === text, { s2, r3, gets: st2.gets });
    /* control: the real stale path (storage live, another tab really wrote) is unchanged in checkStale */
    const shared = { [KEY]: text };
    const Pa = boot(mkStorage(shared)).Progress, Pb = boot(mkStorage(shared)).Progress;
    Pa.load(); Pb.load();
    Pa.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'crash', score: 5, dist: 5 });
    check(G, 'control: with storage live, checkStale still marks a tab stale when another tab has written', Pb.checkStale() === true && Pb.status().readOnly === 'stale');
  }
  /* ---------- a second tab that has fallen behind ---------- */
  {
    const shared = {};
    const sa = mkStorage(shared), sb = mkStorage(shared);
    const A = boot(sa).Progress, B = boot(sb).Progress;
    A.load(); B.load();
    const ra = A.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'crash', score: 250, dist: 90 });
    const textA = shared[KEY];
    sb.reset();
    const rb = B.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'terminus', score: 900, dist: 451 });
    check(G, 'stale tab: tab B loaded before tab A wrote; B\'s run end does not write, Career turns read-only with "Career was changed in another tab. Reload to continue."',
      ra.ok && ra.written && !rb.ok && rb.reason === 'stale' && sb.sets.length === 0 && shared[KEY] === textA && B.status().readOnly === 'stale' &&
      B.notices()[0].text === 'Career was changed in another tab. Reload to continue.');
    shared[KEY] = JSON.stringify(Object.assign(JSON.parse(textA), { cash: 20000 }));
    const C = boot(mkStorage(shared)).Progress; C.load();
    const D2 = boot(mkStorage(shared)).Progress; D2.load();
    C.buyVehicle('car');
    const textC = shared[KEY];
    const bd = D2.buyVehicle('car');
    check(G, 'stale tab: a purchase in the tab that fell behind is refused and the other tab\'s save stands', !bd.ok && bd.reason === 'stale' && shared[KEY] === textC && D2.status().readOnly === 'stale');
    const E = boot(mkStorage(shared)).Progress; E.load();
    E.onStorageEvent({ key: KEY, newValue: '{"v":1,"rev":99}' });
    check(G, 'a storage event for a save this tab did not write marks the tab stale at once (faster notice; the revision check is the guard)', E.status().readOnly === 'stale');
    const F = boot(mkStorage(shared)).Progress; F.load();
    const own = F.bankRun({ route: 'h1a', vehicle: 'car', endReason: 'crash', score: 10, dist: 5 });
    F.onStorageEvent({ key: KEY, newValue: shared[KEY] });
    check(G, 'a tab that writes twice in a row is never told it is stale by its own writes', own.ok && F.bankRun({ route: 'h1a', vehicle: 'car', endReason: 'crash', score: 10, dist: 5 }).ok && F.status().readOnly === '');
  }
  /* ---------- static scan of the phase 2 files ---------- */
  {
    const files = ['js/data.js', 'js/progress.js', 'tests/career-node.cjs', 'tests/career-browser.cjs', 'EVAL-PHASE-2.md'];
    const dash = [], net = [];
    for (const f of files) {
      const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
      if (/[\u2014\u2013]/.test(src)) dash.push(f);
      if (f.startsWith('js/') && /https?:\/\/|\/\/cdn|@import|fetch\(|XMLHttpRequest|WebSocket|<img|<audio|<video|url\(|\bimport\s|require\(/i.test(src)) net.push(f);
    }
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    /* revision 8.4 R3 edit: each <script> tag now has a ?v=1.9.0 cache-busting query, so the prefix we look for is
       src="<file>?v=" (not just src="<file>"). The relative order still has to be the same. */
    const order = ['js/core.js', 'js/game.js', 'js/data.js', 'js/progress.js', 'js/main.js'].map((f) => html.indexOf('src="' + f + '?v='));
    check(G, 'phase 2 files: no em or en dashes in the new sources, tests and EVAL; js/data.js and js/progress.js are plain classic scripts with no network, modules or assets, loaded before js/main.js',
      dash.length === 0 && net.length === 0 && order.every((i) => i > 0) && order.every((v, i) => i === 0 || v > order[i - 1]), { dash, net, order });
  }
  /* ---------- MR.store with working storage is unchanged ---------- */
  {
    const st = mkStorage({ [BEST]: '120', [MUTED]: '0' }), MR = boot(st);
    MR.store.set(BEST, '130'); MR.store.set(MUTED, '1');
    check(G, 'MR.store with working storage: Classic best and mute read and write through localStorage exactly as before (state "ok")',
      MR.store.state() === 'ok' && MR.store.isOk() && st.data[BEST] === '130' && st.data[MUTED] === '1' && MR.store.get(BEST, '0') === '130' && MR.store.get('nope', 'd') === 'd');
  }
}

module.exports = { runChecks };
if (require.main === module) {
  let pass = 0, fail = 0;
  runChecks((group, name, ok, detail) => {
    if (ok) pass++; else fail++;
    console.log((ok ? '  PASS ' : '  FAIL ') + '[' + group + '] ' + name + (ok || detail === undefined ? '' : '  -> ' + JSON.stringify(detail)));
  });
  console.log('\n' + pass + '/' + (pass + fail) + ' Career Node checks passed.');
  process.exit(fail ? 1 : 0);
}
