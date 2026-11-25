#!/usr/bin/env node
/* Matatu Rush: phase 5 Career checks in Node (no browser). Drops 18 to 28: mtaa respect (dent, repair, ranks, gates,
   revision 8 pimping term and the 10% gate rule), Base upgrades and vehicle levels, the revision 7 parts in order
   (tyres, engine and brakes, night lights, suspension and seats), the revision 8 kits of phase 5 and option B's shared
   +6% trip bonus cap, crew skills, rain mud with the scripted first rain trip, wet tarmac, time of day and the night
   premium, fog on the hill run, and the floors and fairness rules that hold over all of them.

   Plan numbers are compared with the planning data itself (read only):
   /workspace/matatu-rush-plan/sim/design.cjs (override with MR_PLAN_DESIGN). Nothing outside this repo is written.

   Run alone:  node tests/career5-node.cjs        (also run as section 0e of node tests/run-tests.cjs) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILES = ['js/core.js', 'js/game.js', 'js/data.js', 'js/progress.js'];
const SRC = FILES.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
const KEY = 'matatuRush.save';
const DESIGN = process.env.MR_PLAN_DESIGN || '/workspace/matatu-rush-plan/sim/design.cjs';
const ROUTES = ['h1a', 'h1b', 'x12', 'h2a', 'h2b', 'x23', 'h3a', 'h3b'];
const VEH = ['tuk', 'car', 'mpv', 'van'];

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
const saved = (st) => JSON.parse(st.data[KEY]);
function hashLog(log) {
  let h = 2166136261;
  const s = JSON.stringify(log);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16);
}
/* run one autopilot trip with a config; returns the game and its log hash. watch(g) is called after every step. */
function runCfg(MR, cfg, seed, maxSec, watch) {
  const g = MR.createGame();
  g.start(seed, true, cfg);
  let n = 0;
  while (g.mode === 'running' && n < 120 * (maxSec || 300)) { g.step(); n++; if (watch) watch(g); }
  return { g, hash: hashLog(g.log), score: g.score, end: g.endReason, ticks: g.tick };
}
const t = (lic, trips, extra) => Object.assign({ lic, trips, runs: trips, best: 0 }, extra || {});
/* a well advanced hub 3 save (every route licensed, all four classes owned, the first rain seen).
   Phase 6 edit (revision 8.3): the fixture owns Headlights (flags.headlights 1), because the phase 5 checks built on it
   need night trips and the Night lights card from a save; without the flag the save would be day-only. */
const FULL = {
  cash: 900000, vehicles: { tuk: { dist: 20000 }, car: { dist: 20000 }, mpv: { dist: 20000 }, van: { dist: 20000 } },
  routes: { h1a: t(1, 9), h1b: t(1, 9), x12: t(1, 9), h2a: t(1, 9), h2b: t(1, 9), x23: t(1, 9), h3a: t(1, 9), h3b: t(1, 9) },
  flags: { firstRain: 1, headlights: 1 }
};
function T(route, vehicle, o) {
  return Object.assign({ route, vehicle, endReason: 'terminus', score: 500, dist: 450, pickups: 3, passengers: 9, nearMiss: 0, smashed: 0, hits: 0, bestCombo: 3, seed: 1, offences: [], contacts: 0 }, o || {});
}

function runChecks(check) {
  const G = 'phase5';
  let DSN = null;
  try { DSN = require(DESIGN); } catch (e) { DSN = null; }
  const MR0 = boot(), D = MR0.Data;

  /* ===================== Must-Pass 1: version, schema, scope, a phase 4 save, Classic ===================== */
  /* phase 6 raised the version to 1.5.0 (this check said 1.4.0 in phase 5); phase 7 raised it to 1.6.0, phase 8 to 1.7.0 (phase 8 edit: the version string only, 1.6.0 to 1.7.0), phase 9 to 1.8.0 (phase 9 edit: the version string only, 1.7.0 to 1.8.0) */
  check(G, 'MR.VERSION is 1.8.0, schema still 1; hubs H1 to H3, routes h1a to h3b, vehicles tuk, car (shown as "Taxi"), mpv, van; no Nairobi, x34, minibus or bus',
    /* revision 8.4 R3 edit: 1.8.0 to 1.9.0 (version bump pairs with the ?v=1.9.0 cache-busting query in index.html) */
    MR0.VERSION === '1.9.0' && MR0.Progress.SCHEMA_V === 1 && D.HUB_ORDER.join() === 'H1,H2,H3' && D.ROUTE_ORDER.join() === ROUTES.join() &&
    D.VEHICLE_ORDER.join() === VEH.join() && D.VEHICLES.car.name === 'Taxi' && !D.ROUTES.x34 && !D.VEHICLES.minibus && !D.VEHICLES.bus && !D.HUBS.H4);
  {
    const later = Object.keys(D.KITS).filter((k) => D.KITS[k].later).sort();
    const soldIds = D.KIT_IDS.slice().sort();
    /* phase 7 edit: the Melody horn (hoot2) is now on sale for the van, so it joins the sold ids and leaves the later
       list. Every other part of this check is as phase 5 wrote it. */
    check(G, 'the build sells only the drop 18, 19 and 28 kits (Door speakers, Boot box and amp, Two-tone hooter, Seat covers, Custom upholstery, Charging ports) and, from phase 7, the Melody horn; Speaker stack, Club wall, VIP trim and Wi-Fi are later and never sold; no rims, livery, art, decorative lights, nganya stage or Style path',
      soldIds.join() === 'hoot1,hoot2,sndM,sndS,trim1,trim2' && later.join() === 'ext2,sndL,sndXL,trim3' && !D.KITS.ext1.later &&
      !Object.keys(D.PARTS).some((k) => /rims|livery|art|glow|stage|style|nganya|workshop/i.test(k)) && !D.NGANYA && !D.STYLE, { soldIds, later });
  }
  {
    /* a phase 4 save as phase 4 wrote it: kanjo record, impound, permit, endorsement, a dent, revision 7 up keys at 0 */
    const p4 = { v: 1, rev: 21, cash: 15400, sel: { hub: 'H2', route: 'h2a', vehicle: 'mpv', overload: 1 },
      hubs: { H1: { reached: 1, stagePermit: 1 }, H2: { reached: 1, stagePermit: 0 } },
      vehicles: { tuk: { dist: 3000, trips: 8, name: 'Home Road', up: { horn: 0, sound: 0 }, fit: { tyre: '' }, looks: [] }, car: { dist: 9000, trips: 14, impound: 2 }, mpv: { dist: 1200, trips: 2 } },
      routes: { h1a: t(1, 8), h1b: t(1, 6, { endorse: 1 }), x12: t(1, 2), h2a: t(1, 1) },
      respect: { dent: 12 }, kanjo: { inspections: 4, caught: 1, fines: 1, clamps: 1, impounds: 1, cleanStreak: 3, last: null },
      stats: { runs: 31, trips: 28, earned: 99000, spent: 83600 }, flags: { seenIntro: 1, legacyBest: 0, firstRain: 0 } };
    const st = mkStorage({ [KEY]: JSON.stringify(p4) }), MR = boot(st), P = MR.Progress;
    const lst = P.load();
    const s = P.get();
    check(G, 'a phase 4 Career save loads: cash, rev, trips, impound, permit, endorsement, dent and the selection kept; new fields default (no kits, extras 0, hoot and trim empty); nothing written on load',
      lst.loadedFrom === 'save' && s.cash === 15400 && s.rev === 21 && s.vehicles.car.impound === 2 && s.hubs.H1.stagePermit === 1 && s.routes.h1b.endorse === 1 &&
      s.respect.dent === 12 && P.current().route === 'h2a' && P.current().vehicle === 'mpv' && s.vehicles.mpv.up.extras === 0 && s.vehicles.mpv.fit.hoot === '' && s.vehicles.mpv.fit.trim === '' &&
      s.vehicles.tuk.looks.length === 0 && st.sets.length === 0, { sel: P.current(), s: s.vehicles });
  }

  /* ===================== Must-Pass 2: Respect, ranks, dent and repair, gates ===================== */
  if (!DSN) check(G, 'plan file readable for the number checks (' + DESIGN + ')', false, 'missing');
  else {
    const bad = [];
    for (const id of VEH) { const a = D.VEHICLES[id], b = DSN.vehicle(id); if (a.respect !== b.respect || a.needRespect !== b.needRespect) bad.push(id); }
    for (const id of ROUTES) { const a = D.ROUTES[id], b = DSN.route(id); if (a.respect !== b.respect || a.needRespect !== b.needRespect) bad.push(id); }
    check(G, 'respect per vehicle and route and every gate equal the plan (sim/design.cjs: 80% of the reference path, rounded down to 10): taxi 20, MPV 110, van 240; h1b 50, x12 70, h2a 90, h2b 160, x23 180, h3a 210, h3b 320',
      bad.length === 0 && D.VEHICLES.van.needRespect === 240 && D.ROUTES.h3b.needRespect === 320, bad);
  }
  {
    const { P } = fresh();
    const x = P.respect();
    const r = D.RANKS.map((k) => k.at + ':' + k.name).join(',');
    /* revision 8.4 edit (REV8-4-RESPECT 4.2, DECISIONS rev 8.4 item 1): the six placeholder ranks became the 8 named tiers
       (Manamba 50 and Msee wa Route 450 added, Dere 100 to 150, Mnoma 700 to 800). The rest of the check is unchanged. */
    check(G, 'a new Career holds 30 respect (tuk tuk 10, village loop 20), rank Mgeni, "Clean record"; ranks 0 Mgeni, 50 Manamba, 150 Dere, 300 Pilot, 450 Msee wa Route, 800 Mnoma, 1,200 Mkubwa wa Stage, 1,800 Legend ya Mtaa (revision 8.4)',
      x.total === 30 && x.core === 30 && x.pimp === 0 && x.rank === 'Mgeni' && x.trust === 'Clean record' && r === '0:Mgeni,50:Manamba,150:Dere,300:Pilot,450:Msee wa Route,800:Mnoma,1200:Mkubwa wa Stage,1800:Legend ya Mtaa', x);
  }
  {
    /* gameplay tiers, crew, permits and endorsements earn no respect; kits do */
    const { P } = fresh(FULL);
    const before = P.respect().total;
    const buys = [P.buyPart('car', 'sound'), P.buyPart('car', 'seats'), P.buyPart('mpv', 'lamps'), P.buyPart('van', 'engine'), P.buyCrew('makanga'), P.buyPermit('H2')];
    const mid = P.respect().total;
    const kit = P.buyKit('van', 'sndS');
    const after = P.respect();
    check(G, 'buying sound system, seats and cabin, night lights and engine tiers, a crew level and a stage permit earns no respect; Door speakers on the van earns 3',
      buys.every((b) => b.ok) && mid === before && kit.ok && after.total === before + 3 && after.pimp === 3 && after.pimpBy.van === 3, { before, mid, after: after.total, buys: buys.map((b) => b.reason) });
  }
  {
    /* revision 8 Respect per kit (REV8-RESPECT 5.2) for the four phase 5 classes */
    const want = { sndS: { tuk: 2, car: 2, mpv: 2, van: 3 }, sndM: { car: 3, mpv: 3, van: 4 }, hoot1: { car: 1, mpv: 1, van: 2 }, trim1: { tuk: 1, car: 2, mpv: 2, van: 2 }, trim2: { mpv: 2, van: 3 }, ext1: { mpv: 1, van: 2 } };
    const bad = [];
    for (const k in want) for (const v of VEH) { const got = D.kitSold(k, v) ? D.KITS[k].pts[v] : undefined; if (got !== want[k][v]) bad.push(k + '/' + v + ':' + got); }
    const pr = {};
    for (const k of ['sndS', 'sndM', 'hoot1', 'trim1', 'trim2', 'ext1']) pr[k] = VEH.map((v) => D.kitSold(k, v) ? D.priceOf(D.VEHICLES[v], D.KITS[k].pct) : '-').join('/');
    check(G, 'kit Respect and fit by class match the revision 8 tables (a dash where not sold), and kit prices are the shares of the vehicle price (tuk tuk on KSh 8,000)',
      bad.length === 0 && pr.sndS === '120/180/675/2100' && pr.sndM === '-/300/1125/3500' && pr.hoot1 === '-/120/450/1400' && pr.trim1 === '120/180/675/2100' && pr.trim2 === '-/-/1125/3500' && pr.ext1 === '-/-/675/2100', { bad, pr });
  }
  {
    /* dent: kanjo (phase 4, stored), contact with a cyclist 2, cap 60; repair 2 per clean completed trip */
    const base = Object.assign({}, FULL, { respect: { dent: 10 } });
    const { st, P } = fresh(base);
    const a = P.bankRun(T('h2a', 'car', { contacts: 1 }));
    const d1 = P.get().respect.dent;
    const b = P.bankRun(T('h2a', 'car'));
    const d2 = P.get().respect.dent;
    const c = P.bankRun(T('h2a', 'car', { endReason: 'crash' }));
    const d3 = P.get().respect.dent;
    const e = P.bankRun(T('h2a', 'car', { endReason: 'quit', contacts: 2 }));
    const d4 = P.get().respect.dent;
    check(G, 'a trip that touched a cyclist dents respect by 2 (one dent per trip); a clean completed trip repairs 2; a crash repairs nothing; a quit with contact still dents; each is the run\'s one write',
      a.ok && d1 === 12 && b.ok && d2 === 10 && c.ok && d3 === 10 && e.ok && d4 === 12 && st.count(KEY) === 4 && a.contact === true, [d1, d2, d3, d4]);
    const { P: P2 } = fresh(Object.assign({}, FULL, { respect: { dent: 59 } }));
    P2.bankRun(T('h2a', 'car', { contacts: 3 }));
    const { P: P3 } = fresh(Object.assign({}, FULL, { respect: { dent: 1 } }));
    P3.bankRun(T('h2a', 'car'));
    check(G, 'the dent is capped at 60 and never goes below 0; trust reads the clean trips still needed', P2.get().respect.dent === 60 && P3.get().respect.dent === 0 && P3.respect().trust === 'Clean record' &&
      P2.respect().trust === '30 clean trips to repair the dent');
  }
  {
    /* a kanjo catch still dents (phase 4 path) and an offence trip does not repair */
    const { P } = fresh(Object.assign({}, FULL, { respect: { dent: 4 } }));
    let seed = 0;
    for (let s = 1; s < 500 && !seed; s++) { const pl = D.tripPlan('h2a', 'car', s, { licensed: true, overload: true, tod: P.conditions('h2a', s).light }); if (!(pl.catchAt > 0)) seed = s; }
    const r = P.bankRun(T('h2a', 'car', { seed, overload: true, offences: ['overload'] }));
    check(G, 'a completed trip with an offence (overloading, not caught) does not repair the dent', r.ok && P.get().respect.dent === 4, { seed, dent: P.get().respect.dent });
  }
  {
    /* gates: Respect as well as cash; pimping counts up to 10% of the gate */
    const mk = (o) => fresh(Object.assign({ cash: 999999, flags: { firstRain: 1 } }, o)).P;
    const P1 = mk({ routes: { h1a: t(1, 3) } });
    const c1 = P1.routeCard('h1b');
    const P2 = mk({ vehicles: { car: {} }, routes: { h1a: t(1, 3) } });
    /* van gate 240: the hub 3 save below holds 225 from vehicles and routes (tuk tuk, taxi, MPV; h1a, x12, h2a, x23), so it needs 15 more */
    const near = { vehicles: { car: { dist: 9000 }, mpv: { dist: 9000 } }, routes: { h1a: t(1, 9), x12: t(1, 9), h2a: t(1, 9), x23: t(1, 1) } };
    const P3 = mk(near);
    const core3 = P3.respect().core, v3 = P3.vehicleCard('van');
    /* pimping of 19 points on the taxi and MPV: up to floor(10% x 240) = 24 counts toward the van gate */
    const looks = ['sndS', 'sndM', 'hoot1', 'trim1', 'trim2'];
    const P4 = mk(Object.assign({}, near, { vehicles: { car: { dist: 9000, looks: looks.slice(0, 4) }, mpv: { dist: 9000, looks, up: { extras: 1 } } } }));
    const x4 = P4.respect(), g4 = P4.gateValue(240), v4 = P4.vehicleCard('van');
    const P5 = mk(Object.assign({}, near, { respect: { dent: 20 }, vehicles: { car: { dist: 9000, looks: looks.slice(0, 4) }, mpv: { dist: 9000, looks, up: { extras: 1 } } } }));
    /* revision 8.4 R3 edit (spec 7.3): route/vehicle locked reason is "Needs Respect N (<tier> band)..."; the badge still reads "Needs respect N" (lower case) */
    check(G, 'gates: h1b needs respect 50 (the tuk tuk alone holds 30: "Needs Respect 50 (Manamba band)..."; with the taxi 70 it opens); the van needs 240 (R3 spec 7.3 wording)',
      c1.state === 'locked' && c1.need === 'respect' && /^Needs Respect 50 \(Manamba band\)/.test(c1.reason) && P2.routeCard('h1b').state === 'available' &&
      core3 === 225 && v3.state === 'locked' && v3.need === 'respect' && v3.badge === 'Needs respect 240', { c1, core3, v3 });
    check(G, 'the 10% rule: with 225 from vehicles and routes and 19 from kits, the gate of 240 counts min(19, 24) and opens; a dent of 20 closes it again; pimping over 10% of a gate never counts (11 kit points toward a gate of 100 count 10)',
      x4.pimp === 19 && g4 === 244 && v4.state === 'available' && P5.vehicleCard('van').state === 'locked' && P5.gateValue(240) === 224 &&
      mk(Object.assign({}, near, { vehicles: { car: { dist: 9000 }, mpv: { dist: 9000, looks, up: { extras: 1 } } } })).gateValue(100) === 225 + 10, { x4, g4, v4 });
  }
  {
    /* pimping kit gates (150; 450 and 800 shown later) and no gameplay part with a respect gate */
    const { P } = fresh(Object.assign({}, FULL));
    const total = P.respect().total;
    const m0 = P.kitCard('van', 'sndM');
    P.buyKit('van', 'sndS');
    const m1 = P.kitCard('van', 'sndM');
    const lowP = fresh({ cash: 99999, vehicles: { car: { dist: 9000 } }, routes: { h1a: t(1, 9), h1b: t(1, 9), x12: t(1, 1), h2a: t(1, 3) }, flags: { firstRain: 1 } }).P;
    lowP.buyKit('car', 'sndS');
    const m2 = lowP.kitCard('car', 'sndM');
    const partNeeds = [];
    for (const v of VEH) for (const p of Object.keys(D.PARTS)) { const c = P.partCard(v, p); if (c.need === 'respect') partNeeds.push(v + '/' + p); }
    const h2 = P.kitCard('van', 'hoot2'), l = P.kitCard('van', 'sndL'), xl = P.kitCard('van', 'sndXL'), t3 = P.kitCard('van', 'trim3'), w = P.kitCard('van', 'extras');
    /* revision 8.4 R3 edit (spec 7.3): kit lock reason now reads "Needs Dere (Respect 150). You have H, G to go." instead of the old "Needs respect 150" */
    check(G, 'Boot box and amp needs Door speakers first, then respect 150 (a save at 147 sees "Needs Dere (Respect 150). You have 147, 3 to go."); on this full save no gameplay part card is locked by respect (revision 8.4 edit: gameplay part tiers now have Respect gates, tests/respect1-node.cjs; this save, at 430 with stock parts, is above every gate its cards show)',
      total >= 150 && m0.state === 'locked' && m0.reason === 'Needs Door speakers first' && m1.state === 'available' && m2.state === 'locked' && /^Needs Dere \(Respect 150\)/.test(m2.reason) && partNeeds.length === 0,
      { m0, m1, m2, partNeeds, low: lowP.respect().total });
    check(G, 'later kits on the van are shown locked with a reason and no buy path: Melody horn ("Needs Two-tone hooter first"), Speaker stack ("Sold in Nairobi"), Club wall and VIP trim ("Minibus and bus only")',
      h2.state === 'locked' && h2.reason === 'Needs Two-tone hooter first' && l.state === 'locked' && l.reason === 'Sold in Nairobi' && xl.state === 'notsold' && xl.reason === 'Minibus and bus only' &&
      t3.state === 'notsold' && !P.buyKit('van', 'hoot2').ok && !P.buyKit('van', 'sndL').ok && D.KITS.hoot2.needRespect === 450 && D.KITS.sndXL.needRespect === 800, { h2, l, xl, t3, w });
    P.buyKit('van', 'hoot1');
    const { P: Pr } = fresh(Object.assign({}, FULL, { vehicles: Object.assign({}, FULL.vehicles, { van: { dist: 20000, looks: ['hoot1'] } }) }));
    const h2b = Pr.kitCard('van', 'hoot2');
    /* phase 7 edit: at 450 or more the card used to read "Not on sale yet" and was never buyable; the Melody horn is now
       on sale, so at 450 or more it is available and the purchase succeeds. Under 450 the check is as it was. */
    const under = Pr.respect().total < 450, h2buy = Pr.buyKit('van', 'hoot2');
    /* revision 8.4 R3 edit (spec 7.3): Melody horn lock reason now reads "Needs Msee wa Route (Respect 450). You have H, G to go." */
    check(G, 'Melody horn with Two-tone hooter owned but under respect 450: "Needs Msee wa Route (Respect 450)...", locked, no buy path; at 450 or more it is available and buyable (on sale from phase 7; R3 spec 7.3 wording)',
      under ? (/^Needs Msee wa Route \(Respect 450\)/.test(h2b.reason) && h2b.state === 'locked' && !h2buy.ok) : (h2b.state === 'available' && h2b.buyable === true && h2buy.ok), { h2b, total: Pr.respect().total, bought: h2buy.ok });
  }

  /* ===================== Must-Pass 3: Base upgrades, levels, parts in order, writes, locks, impound ===================== */
  if (DSN) {
    const bad = [];
    for (const v of VEH) {
      const dv = DSN.vehicle(v);
      for (const u of DSN.UPGRADES) {
        /* phase 9 edit (revision 8.2): the tuk tuk's Nitro boost is now sold (once a Taxi is owned), at the plan's tuk tuk
           prices (DSN.TUK_BOOST, the same shares of the notional KSh 8,000). Was: "not sold for the tuk tuk". */
        if (u.needsNitro && !dv.nitro) {
          if (fresh(FULL).P.partCard(v, 'nitro').state === 'notsold') bad.push(v + '/nitro not sold');
          for (let tier = 1; tier <= u.tiers; tier++) if (D.priceOf(D.VEHICLES[v], D.PARTS.nitro.pct[tier - 1]) !== DSN.round5(DSN.UPGRADE_BASE_MIN * DSN.TUK_BOOST.costPct[tier - 1])) bad.push(v + '/nitro' + tier);
          continue;
        }
        for (let tier = 1; tier <= u.tiers; tier++) if (D.priceOf(D.VEHICLES[v], D.PARTS[u.id].pct[tier - 1]) !== DSN.upgradeCost(dv, u, tier)) bad.push(v + '/' + u.id + tier);
      }
      for (const p of DSN.GARAGE.parts) {
        const mine = D.PARTS[p.id];
        if (!mine || mine.tiers !== p.tiers || JSON.stringify(mine.vehicles || null) !== JSON.stringify(p.vehicles || null) || ('H' + p.hub) !== mine.hub || !!p.needsRain !== !!mine.rain || (p.minLevel || 0) !== (mine.minLevel || 0)) { bad.push('def ' + p.id); continue; }
        for (let tier = 1; tier <= p.tiers; tier++) if (D.priceOf(D.VEHICLES[v], mine.pct[tier - 1]) !== DSN.partCost(dv, p, tier)) bad.push(v + '/' + p.id + tier);
      }
    }
    check(G, 'Base prices, tiers, hubs, the first-rain gate, vehicle filters and level gates of the five upgrades (4.1) and the eight revision 7 parts (4.6) equal the plan, tier by tier for the four classes', bad.length === 0, bad);
  }
  {
    const { st, P } = fresh(Object.assign({}, FULL, { cash: 5000, vehicles: { tuk: { dist: 0 }, car: { dist: 1600 } } }));
    const c1 = P.partCard('car', 'steer');
    const b1 = P.buyPart('car', 'steer');
    const s1 = saved(st);
    const c2 = P.partCard('car', 'steer');
    st.reset();
    const b2 = P.buyPart('car', 'steer');
    check(G, 'tier t needs vehicle level t: the taxi at level 2 buys steering tier 1 (one write: cash down by KSh 300 and the tier, together), then tier 2 (KSh 540), then tier 3 is locked "Needs vehicle level 3 (19.2 km to go)" with no buy path and no write',
      c1.state === 'available' && b1.ok && s1.cash === 4700 && s1.vehicles.car.up.steer === 1 && s1.rev === 2 && c2.price === 540 && b2.ok && P.get().vehicles.car.up.steer === 2 &&
      st.count(KEY) === 1 && (() => { st.reset(); const c3 = P.partCard('car', 'steer'), b3 = P.buyPart('car', 'steer'); return c3.state === 'locked' && c3.need === 'level' && c3.reason === 'Needs vehicle level 3 (19.2 km to go)' && !b3.ok && st.sets.length === 0; })(),
      { c1, c2, s1: s1.vehicles.car.up });
  }
  {
    /* hub gates and the first-rain gate (drop 23); the all-round tyre locked until Nairobi */
    const { P } = fresh({ cash: 99999, vehicles: { car: { dist: 20000 } }, routes: { h1a: t(1, 9), h1b: t(1, 1) } });
    const tm = P.partCard('car', 'tyreM'), tw = P.partCard('car', 'tyreW'), en = P.partCard('car', 'engine'), su = P.partCard('car', 'susp'), ta = P.partCard('car', 'tyreA'), la = P.partCard('car', 'lamps');
    const { P: Q } = fresh(Object.assign({}, FULL));
    const qa = Q.partCard('van', 'tyreA'), qm = Q.partCard('van', 'tyreM'), nm = Q.partCard('tuk', 'nitro');
    const nm0 = fresh({}).P.partCard('tuk', 'nitro');
    check(G, 'locked reasons, never hidden: murram tyres "After your first rain trip", wet road tyres, engine tune and night lights "Sold in Murang\'a town", suspension "Sold in Thika", the all-round tyre "Sold in Nairobi" (also on a hub 3 save); the tuk tuk nitro card is locked "Buy a Taxi first" until a Taxi is owned (phase 9)',
      tm.reason === 'After your first rain trip' && tw.reason === "Sold in Murang'a town" && en.reason === "Sold in Murang'a town" && la.reason === "Sold in Murang'a town" && su.reason === 'Sold in Thika' &&
      ta.reason === 'Sold in Nairobi' && qa.state === 'locked' && qa.reason === 'Sold in Nairobi' && !Q.buyPart('van', 'tyreA').ok && qm.state === 'available' &&
      /* phase 9 edit (revision 8.2): the tuk tuk's nitro card is on sale once a Taxi is owned and locked "Buy a Taxi first"
         before (was: not sold at all) */
      nm.state !== 'notsold' && nm0.state === 'locked' && nm0.reason === 'Buy a Taxi first' && !fresh({}).P.buyPart('tuk', 'nitro').ok,
      { tm, tw, en, su, ta, qa, nm, nm0 });
  }
  {
    /* one tyre compound fitted at a time, never one that is not owned */
    const { st, P } = fresh(Object.assign({}, FULL));
    const a = P.buyPart('car', 'tyreM');
    const f1 = P.get().vehicles.car.fit.tyre;
    const b = P.buyPart('car', 'tyreW');
    const f2 = P.get().vehicles.car.fit.tyre;
    st.reset();
    const sw = P.fitTyre('car', 'w');
    const f3 = P.get().vehicles.car.fit.tyre;
    const no = P.fitTyre('car', 'a');
    const stock = P.fitTyre('car', '');
    const lo = P.loadout('car');
    const forged = fresh(Object.assign({}, FULL, { vehicles: { car: { dist: 9000, up: { tyreM: 0, tyreW: 1 }, fit: { tyre: 'm' } } } })).P.get().vehicles.car.fit.tyre;
    check(G, 'tyres: the first compound bought is fitted; a second is owned but not fitted; switching is free and one write; the all-round tyre (not owned) cannot be fitted; a save that fits a compound it does not own loads with the stock tyre',
      a.ok && f1 === 'm' && b.ok && f2 === 'm' && sw.ok && f3 === 'w' && !no.ok && no.reason === 'notOwned' && stock.ok && lo.fit.tyre === '' && forged === '' && st.count(KEY) === 2, { f1, f2, f3, forged });
    const ty = D.tyreOf({ tyreM: 2, tyreW: 2 }, { tyre: 'm' }), tw = D.tyreOf({ tyreM: 2, tyreW: 2 }, { tyre: 'w' }), none = D.tyreOf({ tyreM: 0 }, { tyre: 'm' });
    check(G, 'one compound is applied at most: murram 2 gives back 35% on murram and nothing on wet tarmac; wet 2 gives back 45% on wet and nothing on murram; a fit without the tier applies nothing',
      ty.m === 0.35 && ty.w === 0 && ty.road === 0.99 && tw.w === 0.45 && tw.m === 0 && none.m === 0 && none.w === 0 && none.road === 1);
  }
  {
    /* impounded: inspect only */
    const { st, P } = fresh(Object.assign({}, FULL, { vehicles: Object.assign({}, FULL.vehicles, { car: { dist: 20000, impound: 2, up: { tyreM: 1 }, looks: ['sndS'], fit: { deck: 'sndS', tyre: 'm' } } }) }));
    const cards = ['steer', 'engine', 'seats', 'lamps', 'tyreW'].map((p) => P.partCard('car', p));
    const kc = P.kitCard('car', 'hoot1');
    const r = [P.buyPart('car', 'steer'), P.buyKit('car', 'hoot1'), P.fitTyre('car', ''), P.equipKit('car', 'deck', '')];
    check(G, 'an impounded vehicle cannot be upgraded: every card reads "Impounded: release it first", and buy, fit and equip are refused with no write',
      cards.every((c) => c.state === 'locked' && c.reason === 'Impounded: release it first') && kc.reason === 'Impounded: release it first' && r.every((x) => !x.ok) && st.sets.length === 0, { cards: cards.map((c) => c.reason), r: r.map((x) => x.reason) });
  }
  {
    /* stale tab and a newer save: no purchase is written */
    const shared = { [KEY]: JSON.stringify(Object.assign({ v: 1, rev: 4 }, FULL)) };
    const A = boot(mkStorage(shared)).Progress, B = boot(mkStorage(shared)).Progress;
    A.load(); B.load();
    const a = A.buyPart('car', 'steer'), b = B.buyKit('car', 'sndS'), c = B.buyCrew('rada');
    const st = mkStorage({ [KEY]: JSON.stringify(Object.assign({ v: 2, rev: 4 }, FULL)) }), Pn = boot(st).Progress;
    Pn.load(); st.reset();
    const n = Pn.buyPart('car', 'steer');
    check(G, 'a purchase in a tab that fell behind is refused (stale) and the other tab\'s write stands; a save from a newer version applies a purchase in memory only', a.ok && !b.ok && b.reason === 'stale' && !c.ok && c.reason === 'stale' && n.ok && !n.written && st.sets.length === 0);
  }
  {
    /* no part changes the stage fare, combo cap, hitbox or hearts (the five 4.1 upgrades keep their own effects) */
    const bad = [];
    for (const r of ROUTES) for (const v of VEH) {
      if (!D.drivable(r, v)) continue;
      const base = D.runConfig(r, v, 7, null, { up: {}, fit: {}, crew: {}, cond: {} });
      const top = {};
      for (const p of Object.keys(D.PARTS)) if (D.PARTS[p].tiers) top[p] = D.PARTS[p].tiers;
      top.body = 0; top.nitro = 0;
      const full = D.runConfig(r, v, 7, null, { up: top, fit: { tyre: 'm' }, crew: {}, cond: { rain: true, light: 'night', fog: true } });
      if (full.baseFare !== base.baseFare || full.comboCap !== base.comboCap || full.pHalfW !== base.pHalfW || full.pLen !== base.pLen || full.maxHealth !== base.maxHealth || full.nearPay !== base.nearPay) bad.push(r + '/' + v);
    }
    check(G, 'every revision 7 part and the five upgrades bar the body at its top tier: no change to the stage fare, near-miss pay, combo cap, hitbox or hearts on any route and class (body tier 2 alone adds its 4.1 heart)', bad.length === 0, bad);
  }

  /* ===================== Must-Pass 4: crew ===================== */
  {
    const { st, P } = fresh(Object.assign({}, FULL, { cash: 30000 }));
    const prices = D.CREW_ORDER.map((id) => D.CREW[id].costs.join('/')).join(' ');
    const a = P.buyCrew('makanga'); const sa = saved(st);
    const b = P.buyCrew('rada'); const c = P.buyCrew('stage');
    const lt = P.loadout('tuk'), lv = P.loadout('van');
    const cfgT = D.runConfig('h1a', 'tuk', 3, null, { up: {}, crew: lt.crew, cond: {} }), cfgV = D.runConfig('h3a', 'van', 3, null, { up: {}, crew: lv.crew, cond: {} });
    const bonus = D.tripBonus(D.ROUTES.h3a, D.VEHICLES.van, { stage: 1 });
    check(G, 'crew skills at the plan prices (Makanga 3,000 to 500,000; Dere reflexes 2,000 to 80,000; Stage connections 4,000 to 500,000), each level one write, and they carry to every vehicle: stage fare +5%, near-miss pay +50%, trip bonus +10%',
      prices === '3000/12000/50000/180000/500000 2000/15000/80000 4000/15000/60000/200000/500000' && a.ok && sa.crew.makanga === 1 && sa.cash === 27000 && b.ok && c.ok &&
      lt.crew.makanga === 1 && lv.crew.rada === 1 && cfgT.baseFare === Math.round(36 * 0.55 * 1.05) && cfgV.baseFare === Math.round(54 * 1.0 * 1.05) && cfgV.nearPay === Math.round(54 / 2 * 1.5) &&
      bonus === Math.round(D.tripBonusBase(D.ROUTES.h3a, D.VEHICLES.van) * 1.1), { prices, cfgT: cfgT.baseFare, cfgV: [cfgV.baseFare, cfgV.nearPay], bonus });
    if (DSN) check(G, 'crew prices equal the plan (sim/design.cjs CREW)', JSON.stringify(D.CREW_ORDER.map((id) => D.CREW[id].costs)) === JSON.stringify(DSN.CREW.map((c) => c.costs)));
  }

  /* ===================== Must-Pass 5: option B, Style, kanjo ===================== */
  {
    const cases = [[0, 0], [0, 6], [0, 80], [0, 200], [1, 80], [2, 80], [3, 0], [3, 80], [2, 10]].map(([s, p]) => { const b = D.tripBonusBp(s, p); return [s, p, b.seats, b.term, b.applied, b.total].join(':'); });
    check(G, 'option B: trip bonus factor = min(6%, seats 2% per tier + Respect term 0.05% per point capped at 4%); stock 0; tuk tuk kits +0.3%; 80 points cap the term at +4%; seats tier 1 leaves room for all of it, tier 2 for 2%; maxed seats (+6%) apply 0% of the term while it is still computed',
      cases.join(' ') === '0:0:0:0:0:0 0:6:0:30:30:30 0:80:0:400:400:400 0:200:0:400:400:400 1:80:200:400:400:600 2:80:400:400:200:600 3:0:600:0:0:600 3:80:600:400:0:600 2:10:400:50:50:450', cases);
    const r = D.ROUTES.h3a, v = D.VEHICLES.van;
    const seatsOnly = D.tripBonus(r, v, { bp: D.tripBonusBp(3, 0).total }), pimped = D.tripBonus(r, v, { bp: D.tripBonusBp(3, 16).total }), stock = D.tripBonus(r, v, { bp: 0 });
    check(G, 'the maxed-seats case pays exactly the seats-only bonus however pimped the van is; with no kit and no seats the bonus is the phase 4 bonus bit for bit', seatsOnly === pimped && stock === D.tripBonus(r, v) && seatsOnly === Math.round(D.tripBonusBase(r, v) * 1.06), { seatsOnly, pimped, stock });
  }
  {
    /* the bank pays it: van with seats 1 and 16 kit points -> +2% + 0.8% */
    const looks = ['sndS', 'sndM', 'hoot1', 'trim1', 'trim2'];
    const { P } = fresh(Object.assign({}, FULL, { vehicles: Object.assign({}, FULL.vehicles, { van: { dist: 20000, looks, up: { seats: 1, extras: 1 } } }) }));
    /* phase 6 edit: the seed search has a limit, so it can never spin for ever */
    let seed = 1; while (seed < 5000 && P.conditions('h3a', seed).light !== 'day') seed++;
    const res = P.bankRun(T('h3a', 'van', { seed }));
    const lo = P.loadout('van');
    check(G, 'a completed trip banks the bonus with the shared cap: the van with seats tier 1 and 16 kit points earns +2.8% on the trip bonus (and the Respect term shows 0.8%)',
      res.ok && lo.pimp === 16 && lo.bp.term === 80 && lo.bp.applied === 80 && res.bonus === Math.round(D.tripBonusBase(D.ROUTES.h3a, D.VEHICLES.van) * 1.028), { bonus: res.bonus, lo: lo.bp });
  }
  {
    const st0 = fresh(Object.assign({}, FULL, { vehicles: { van: { dist: 20000, style: 3, looks: ['sndS', 'trim1'] } } })).P.get().vehicles.van;
    const base = D.runConfig('h3a', 'van', 5, null, { up: {}, fit: {}, crew: {}, cond: {} });
    const kitted = D.runConfig('h3a', 'van', 5, null, { up: {}, fit: { deck: 'sndM', hoot: 'hoot1', trim: 'trim2' }, crew: {}, cond: {} });
    check(G, 'Style stays its own meter, not fed by kits (no nganya stage exists, so it stays 0); no kit id enters the run config: the same trip with every kit equipped has the identical config (fare load, combo cap, seats, everything)',
      st0.style === 0 && JSON.stringify(base) === JSON.stringify(kitted), { style: st0.style });
    const offs = D.offences('h2a', 'van', { licensed: true, endorsed: true, permit: true });
    check(G, 'no fifth offence: the four kanjo offences only, and a loud, lit build is compliant like any other', D.KANJO.ORDER.join() === 'overload,offstage,pirate,oversize' && offs.length === 0 && Object.keys(D.KANJO.offences).length === 4);
  }

  /* ===================== Must-Pass 6: rain mud, the first rain trip, wet tarmac ===================== */
  if (DSN) {
    const bad = [];
    for (const v of VEH) {
      for (const k of ['speed', 'lane', 'rut']) if (D.RAIN[v][k] !== DSN.RAIN[v][k]) bad.push('rain ' + v + k);
      if (D.WET.speed[v] !== DSN.WET.speed[v] || D.WET.lane[v] !== DSN.WET.lane[v]) bad.push('wet ' + v);
      if (D.NIGHT.lamp[v] !== DSN.NIGHT.lamp[v]) bad.push('lamp ' + v);
    }
    if (D.RAIN_POT !== DSN.RAIN_POT || D.RAIN_RULE.chance !== DSN.RAIN_RULE.chance || D.RAIN_RULE.stream !== DSN.RAIN_RULE.stream || D.RAIN_RULE.firstRoute !== DSN.RAIN_RULE.firstRoute) bad.push('rain rule');
    if (D.WET.zone !== DSN.WET.zone || D.FOG.stream !== DSN.FOG.stream || D.FOG.chance !== DSN.FOG.chance || D.FOG.reveal !== DSN.FOG.reveal || D.FOG.pace !== DSN.FOG.pace || D.FOG.segs.h2b !== DSN.FOG.segs.h2b) bad.push('wet zone or fog');
    if (D.TOD.stream !== DSN.TOD.stream || JSON.stringify(D.TOD.bands.map((b) => [b.id, b.from, b.to, b.light, b.p])) !== JSON.stringify(DSN.TOD.bands.map((b) => [b.id, b.from, b.to, b.light, b.p])) ||
      JSON.stringify(D.TOD.rural.bands.map((b) => [b.id, b.from, b.to, b.light, b.p])) !== JSON.stringify(DSN.TOD.rural.bands.map((b) => [b.id, b.from, b.to, b.light, b.p])) || D.TOD.dayFirst.runs !== DSN.TOD.dayFirst.runs) bad.push('tod');
    if (JSON.stringify(D.NIGHT.premium) !== JSON.stringify(DSN.NIGHT.premium) || D.NIGHT.cycleMult !== DSN.NIGHT.cycleMult || D.NIGHT.noEnc.join() !== DSN.NIGHT.noEnc.join()) bad.push('premium');
    for (const a of ['rural', 'trunk', 'town']) if (JSON.stringify(D.NIGHT.area[a]) !== JSON.stringify(DSN.NIGHT.area[a])) bad.push('area ' + a);
    if (D.STACK.paceFloor !== DSN.STACK.paceFloor || D.STACK.revealFloor !== DSN.STACK.revealFloor) bad.push('floors');
    for (const r of ROUTES) for (const v of VEH) if (D.drivable(r, v) && JSON.stringify(D.nightLoss(D.ROUTES[r], D.VEHICLES[v], { lamps: 2 })) !== JSON.stringify(DSN.nightLoss(DSN.route(r), DSN.vehicle(v), { lamps: 2 }))) bad.push('nightLoss ' + r + v);
    check(G, 'rain mud, wet tarmac, fog, the time of day bands on both clocks, the premiums, the night table, the lamps and the floors equal the plan (sim/design.cjs), and so do the streams of every roll', bad.length === 0, bad);
  }
  {
    /* never before the first rain; the scripted trip on both paths; then 20%, on every route */
    const N = 2000;
    let pre = 0, post = 0, postT = 0, murramNoRain = 0;
    for (let s = 1; s <= N; s++) {
      for (const r of ['h1a', 'x12', 'h2a', 'h2b', 'x23', 'h3a']) if (D.conditions(r, s, { firstRain: 0, runs: 5, licensed: true, h1bRuns: 0 }).rain) pre++;
      if (D.conditions('h2b', s, { firstRain: 1, runs: 5 }).rain) post++;
      if (D.conditions('h3a', s, { firstRain: 1, runs: 5 }).rain) postT++;
    }
    const fresh1 = D.conditions('h1b', 4242, { firstRain: 0, runs: 0, licensed: true, h1bRuns: 0 });
    const unl = D.conditions('h1b', 4242, { firstRain: 0, runs: 0, licensed: false, h1bRuns: 0 });
    const fb = ['h1a', 'x12', 'h2b'].map((r) => D.conditions(r, 4242, { firstRain: 0, runs: 3, licensed: true, h1bRuns: 2 }));
    const fbT = D.conditions('h2a', 4242, { firstRain: 0, runs: 3, licensed: true, h1bRuns: 2 });
    check(G, 'rain never falls before the first rain trip (no random rain on 12,000 trips with the flag clear); after it about 20% of trips on a murram route and on an all-tarmac route are rain trips',
      pre === 0 && Math.abs(post / N - 0.2) < 0.03 && Math.abs(postT / N - 0.2) < 0.03, { pre, post: post / N, postT: postT / N });
    check(G, 'the scripted first rain trip: a fresh save\'s first market-run trip after its licence (not an unlicensed one); a save that has already driven the market run: the next murram trip on h1a, x12 or h2b, never a tarmac route',
      fresh1.rain && fresh1.scripted && fresh1.mud && !unl.rain && fb.every((c) => c.rain && c.scripted) && !fbT.rain, { fresh1, fb: fb.map((c) => c.scripted), fbT });
  }
  {
    /* the flag is set by banking the scripted trip, in the same write; afterwards the roll decides */
    const { st, P } = fresh({ cash: 50000, vehicles: { car: {} }, routes: { h1a: t(1, 3), h1b: t(1, 0) } });
    const card0 = P.conditions('h1b', P.tripSeed('h1b'));
    const tm0 = P.partCard('car', 'tyreM');
    const res = P.bankRun(T('h1b', 'car', { seed: P.tripSeed('h1b') }));
    const s = saved(st);
    const tm1 = P.partCard('car', 'tyreM');
    const next = P.conditions('h1b', P.tripSeed('h1b'));
    check(G, 'fresh save: the first market-run trip is the scripted rain trip; banking it sets flags.firstRain in the run\'s one write; murram tyres then go on sale; the next trip\'s rain comes from the roll',
      card0.scripted && card0.rain && tm0.reason === 'After your first rain trip' && res.ok && st.count(KEY) === 1 && s.flags.firstRain === 1 && tm1.state === 'available' && !next.scripted &&
      next.rain === (D.roll(P.tripSeed('h1b'), D.RAIN_RULE.stream, D.routeSalt('h1b')) < 0.2), { card0, tm1, next });
  }
  {
    /* the route card's weather equals the run's and survives backing out; same seed, same weather */
    const { st, P } = fresh(Object.assign({}, FULL));
    const seed = P.tripSeed('h2b');
    const a = JSON.stringify(P.conditions('h2b', seed));
    P.choose('car'); P.chooseRoute('h2b'); P.chooseRoute('h2a'); P.chooseRoute('h2b');
    const P2 = boot(st).Progress; P2.load();
    const b = JSON.stringify(P2.conditions('h2b', P2.tripSeed('h2b')));
    const lo = P.loadout('car'), c1 = JSON.parse(a);
    const cfg = D.runConfig('h2b', 'car', seed, null, { up: lo.up, fit: lo.fit, crew: lo.crew, cond: c1 });
    check(G, 'the conditions on the route card come from the route\'s next trip seed (route id and run count): backing out, picking other routes and reloading change nothing, and the run config is built from the same conditions',
      a === b && P.tripSeed('h2b') === seed && st.sets.length === 0 && cfg.rain === c1.rain && JSON.stringify(cfg.night) === JSON.stringify(D.LIGHT_RAMP[c1.light]) && cfg.fareFactor === D.fareFactor(c1.light), { a, b });
  }
  {
    /* weather never changes a fare; rain mud and wet tarmac table values; nothing hidden under water */
    const bad = [];
    for (const r of ROUTES) for (const v of VEH) {
      if (!D.drivable(r, v)) continue;
      const dry = D.runConfig(r, v, 11, null, { up: {}, crew: {}, cond: {} }), wet = D.runConfig(r, v, 11, null, { up: {}, crew: {}, cond: { rain: true, fog: true } });
      if (dry.baseFare !== wet.baseFare || dry.nearPay !== wet.nearPay || dry.fareFactor !== wet.fareFactor) bad.push('fare ' + r + v);
      const rr = D.ROUTES[r];
      wet.surfaceRain.forEach((s, i) => {
        const ch = rr.surf.charAt(i);
        if (ch === 'm' && (s.speed !== D.RAIN[v].speed || s.lane !== D.RAIN[v].lane || s.rut !== D.RAIN[v].rut || Math.abs(s.pot - 1.2 * 1.15) > 1e-9 || s.wet !== 1)) bad.push('mud ' + r + v + i);
        if (ch === 't' && (s.wet !== D.WET.speed[v] || Math.abs(s.lane - D.WET.lane[v]) > 1e-12 || s.wetZone !== 1.25 || s.pot !== 1)) bad.push('wet ' + r + v + i);
        if (s.fogReveal < 1 && !(r === 'h2b' && i >= 1)) bad.push('fog ' + r + i);
      });
    }
    check(G, 'rain and fog never change a fare (stage fare, near-miss pay, fare factor); mud on murram uses the rain table with the pothole weight x1.15; wet tarmac uses the class factors and a x1.25 slow zone; fog only on h2b segments 2 to 4', bad.length === 0, bad);
    const MR = boot();
    let minU = 99;
    const cfg = MR.Data.runConfig('h2a', 'car', 21, null, { up: {}, crew: {}, cond: { rain: true } });
    runCfg(MR, cfg, 21, 120, (g) => { minU = Math.min(minU, g.revealU, g.revealL); });
    check(G, 'a rain trip by day keeps the full day view distance for every object the whole trip: nothing is hidden by rain or spray', minU === 14, minU);
  }
  {
    /* dry, clear day trips replay identically with every feature on */
    const MR = boot(), DD = MR.Data, bad = [];
    for (const [r, v] of [['h1a', 'tuk'], ['h1b', 'car'], ['x12', 'mpv'], ['h2a', 'mpv'], ['h2b', 'car'], ['x23', 'van'], ['h3a', 'van'], ['h3b', 'mpv']]) {
      for (const seed of [1, 7, 23]) {
        const a = runCfg(MR, DD.runConfig(r, v, seed), seed, 200);
        const b = runCfg(MR, DD.runConfig(r, v, seed, null, { up: {}, fit: { tyre: '' }, crew: { makanga: 0, rada: 0, stage: 0 }, cond: { light: 'day', rain: false, fog: false } }), seed, 200);
        if (a.hash !== b.hash || a.score !== b.score) bad.push(r + v + seed);
      }
    }
    check(G, 'with every part at stock, no crew, and a dry clear day, a trip replays identically (event log hash) with the phase 5 config on, on 8 routes x 3 seeds', bad.length === 0, bad);
  }

  /* ===================== Must-Pass 7: time of day, night, premium, fog, floors ===================== */
  {
    const N = 6000, cnt = { day: 0, dawn: 0, dusk: 0, night: 0 };
    let ruralClock = true, townClock = true, departOk = true;
    for (let s = 1; s <= N; s++) {
      const c = D.conditions('h2a', s, { runs: 9 });
      cnt[c.light]++;
      const cr = D.conditions('h1b', s, { runs: 9, firstRain: 1 });
      /* the same roll on the town clock gives the same light (the shares and order of the bands are the same) */
      const u = D.roll(s, D.TOD.stream, D.routeSalt('h1b'));
      let acc = 0, townLight = D.TOD.bands[2].light;
      for (const b of D.TOD.bands) { if (u < acc + b.p) { townLight = b.light; break; } acc += b.p; }
      if (cr.clock !== 'rural' || cr.light !== townLight) ruralClock = false;
      if (c.clock !== 'town') townClock = false;
      const b = D.TOD.rural.bands.find((x) => x.id === cr.band), m = (h) => +h.slice(0, 2) * 60 + +h.slice(3), d = m(cr.depart);
      let lo = m(b.from), hi = m(b.to), dd = d; if (hi <= lo) { hi += 1440; if (dd < lo) dd += 1440; }
      if (dd < lo || dd >= hi) departOk = false;
    }
    const sh = (k) => cnt[k] / N;
    const first3 = [0, 1, 2].every((runs) => [1, 2, 3, 4, 5, 6, 7, 8].every((s) => D.conditions('h1a', s, { runs }).light === 'day'));
    const fourth = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((s) => D.conditions('h1a', s, { runs: 3 }).light);
    check(G, 'time of day: about 60% day, 8% dawn, 10% dusk, 22% night; rural routes use the rural clock with the same light from the same roll and the same shares; the departure time sits inside its band; the first 3 village-loop trips are day trips, the fourth is rolled',
      Math.abs(sh('day') - 0.6) < 0.025 && Math.abs(sh('dawn') - 0.08) < 0.015 && Math.abs(sh('dusk') - 0.10) < 0.015 && Math.abs(sh('night') - 0.22) < 0.02 && ruralClock && townClock && departOk && first3 && fourth.some((l) => l !== 'day'),
      { cnt, first3, fourth });
  }
  {
    /* the night premium on fares, and a night fine is the same multiple of the night stage fare */
    const bad = [];
    for (const r of ROUTES) for (const v of VEH) {
      if (!D.drivable(r, v)) continue;
      const R0 = D.ROUTES[r], V0 = D.VEHICLES[v];
      for (const tod of ['day', 'dawn', 'dusk', 'night']) {
        const c = D.runConfig(r, v, 3, null, { up: {}, crew: {}, cond: { light: tod } });
        if (c.fareFactor !== D.NIGHT.premium[tod]) bad.push('ff ' + r + v + tod);
        if (R0.tier >= 1) for (const off of D.KANJO.ORDER) {
          const want = D.round5(D.KANJO.offences[off].fineS * D.KANJO.sizeMult[v] * D.KANJO.locMult[D.locOf(R0)] * Math.round(D.stageFare(R0, V0) * D.NIGHT.premium[tod]));
          if (D.fine(off, R0, V0, tod) !== want) bad.push('fine ' + r + v + tod + off);
          if (DSN && D.fine(off, R0, V0, tod) !== DSN.fine(off, DSN.route(r), DSN.vehicle(v), tod)) bad.push('plan fine ' + r + v + tod + off);
        }
      }
    }
    const MR = boot(), g = MR.createGame();
    g.start(5, true, MR.Data.runConfig('h2a', 'car', 5, null, { up: {}, crew: {}, cond: { light: 'night' } }));
    const sf = g.stageFare, np = g.nearPay;
    check(G, 'the night premium: x1.06 at night, x1.03 at dawn and dusk, x1 by day, applied once in the run (stage fare and near-miss pay rounded again); a fine on a night, dawn or dusk trip is the same multiple of that trip\'s stage fare, equal to the plan\'s fine() for every offence, route and class',
      bad.length === 0 && sf === Math.round(Math.round(44 * 0.7) * 1.06) && np === Math.round(22 * 1.06), { bad: bad.slice(0, 6), sf, np });
    const { P } = fresh(Object.assign({}, FULL));
    /* phase 6 edit: the seed search has a limit (a save without Headlights never rolls night, so it used to spin for ever);
       the FULL fixture owns Headlights */
    let seed = 1; while (seed < 5000 && P.conditions('h2a', seed).light !== 'night') seed++;
    P.choose('car'); P.chooseRoute('h2a'); P.setRisk('overload', true);
    const pl = P.plan(seed);
    check(G, 'the trip plan of a night trip lists the night fines (the receipt and the risk line show the same numbers)', pl.fines.overload === D.fine('overload', D.ROUTES.h2a, D.VEHICLES.car, 'night') && pl.fines.overload > D.fine('overload', D.ROUTES.h2a, D.VEHICLES.car), pl.fines);
  }
  {
    /* no school crossing or market day at night; fewer bicycles at night; fog only on its route */
    let leak = 0, kept = 0;
    for (let s = 1; s <= 3000; s++) {
      for (const r of ['h1b', 'h2a', 'x23', 'h3a']) {
        const night = D.encounters(r, s, 'night'), day = D.encounters(r, s, 'day');
        if (night.some((z) => z.kind === 'school' || z.kind === 'market')) leak++;
        const strip = day.filter((z) => z.kind !== 'school' && z.kind !== 'market');
        if (JSON.stringify(strip) === JSON.stringify(night)) kept++;
      }
    }
    const tn = D.traffic(D.ROUTES.h1b, true), td = D.traffic(D.ROUTES.h1b, false);
    let fogElsewhere = 0, fogH2b = 0;
    for (let s = 1; s <= 3000; s++) { for (const r of ROUTES) { const c = D.conditions(r, s, { firstRain: 1, runs: 9 }); if (c.fog && r !== 'h2b') fogElsewhere++; if (c.fog && r === 'h2b') fogH2b++; } }
    check(G, 'a night trip has no school crossing and no market day (the other zones of the same seed are unchanged); bicycles x0.5 at full night; fog only on the hill run, about 20% of its trips',
      leak === 0 && kept === 12000 && tn.cycle === Math.round(0.7 * 0.5 * 0.5 * 100) / 100 && td.cycle === 0.35 && fogElsewhere === 0 && Math.abs(fogH2b / 3000 - 0.2) < 0.03, { leak, kept, tn, fogH2b });
  }
  {
    /* floors: the reveal distance and the pace never under their floors; the darkest case sits on the reveal floor */
    const MR = boot(), DD = MR.Data, out = [];
    const cases = [['h2b', 'tuk', { light: 'night', fog: true }, {}], ['h2b', 'tuk', { light: 'night', fog: true }, { lamps: 3 }], ['h1b', 'tuk', { light: 'night' }, {}], ['h2b', 'mpv', { light: 'dawn', fog: true }, {}],
      ['x23', 'van', { light: 'night', rain: true }, {}], ['h1b', 'mpv', { light: 'night', rain: true }, { lamps: 3 }], ['h2a', 'car', { light: 'dusk', rain: true }, {}], ['x12', 'car', { light: 'night', rain: true }, { lamps: 3 }]];
    let ok = true;
    for (const [r, v, cond, up] of cases) {
      let minU = 99, minL = 99, minK = 9;
      const cfg = DD.runConfig(r, v, 9, null, { up, crew: {}, cond });
      runCfg(MR, cfg, 9, 200, (g) => {
        minU = Math.min(minU, g.revealU); minL = Math.min(minL, g.revealL);
        const n = g.nightLevel, s = g.seg;
        minK = Math.min(minK, Math.max(cfg.floors.pace, (1 - n * cfg.nightLoss.pace) * s.wet * s.fogPace * s.heat));
      });
      out.push([r, v, JSON.stringify(cond), up.lamps || 0, minU.toFixed(3), minL.toFixed(3), minK.toFixed(3)].join(' '));
      if (minU < 10.5 - 1e-9 || minL < 10.5 - 1e-9 || minK < 0.8 - 1e-9) ok = false;
    }
    const darkest = out[0].split(' ');
    check(G, 'the reveal floor is 75% of the day distance (10.5 units) and the pace floor 80%: over night, dawn, fog, rain and every lamp tier tried, the view distance and the condition pace never go under them; the darkest case (tuk tuk, night, fog on the hill run) sits on the reveal floor, with and without night lights',
      ok && darkest[darkest.length - 3] === '10.500' && out[1].split(' ')[out[1].split(' ').length - 3] === '10.500' && D.STACK.revealFloor === 0.75 && D.STACK.paceFloor === 0.8, out);
  }
  {
    /* rural nights stay darker than town nights, fully fitted, for every class and lamp tier; lamps cannot cross a floor */
    const bad = [];
    const town = 1 - (1 - D.NIGHT.area.town.reveal) * 1;   /* town night with average lamps: 85% */
    for (const v of VEH) for (let tier = 0; tier <= 3; tier++) {
      const V = D.VEHICLES[v], up = { lamps: tier };
      const rural = Math.max(0.75, 1 - D.nightLoss(D.ROUTES.h1b, V, up).reveal), townV = Math.max(0.75, 1 - D.nightLoss(D.ROUTES.h2a, V, up).reveal);
      if (!(rural < townV) || !(rural < town)) bad.push(v + tier + ' ' + rural + ' ' + townV);
      if (tier && !(D.lampFactor(V, up) < D.lampFactor(V, { lamps: tier - 1 }))) bad.push('lamp order ' + v + tier);
      if (Math.abs(D.lampFactor(V, up) - D.NIGHT.lamp[v] * (1 - 0.04 * tier)) > 1e-12) bad.push('lamp value ' + v + tier);
    }
    check(G, 'fully fitted (night lights tier 3) a rural night still reveals unlit hazards later than a town night in the same vehicle and than a town night with average lamps (85%), for every class and tier; lamp factors x0.96, x0.92, x0.88 of the class value', bad.length === 0, bad);
  }
  {
    /* the open lane rule at night and in fog: every spawned row leaves a lane open */
    const MR = boot(), DD = MR.Data;
    let rows = 0, closed = 0;
    for (const [r, v, cond] of [['h2b', 'tuk', { light: 'night', fog: true }], ['h1b', 'car', { light: 'night' }], ['x23', 'van', { light: 'night', rain: true }], ['h2b', 'mpv', { light: 'dusk', fog: true }]]) {
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        let lastRow = 0, seen = new Set();
        runCfg(MR, DD.runConfig(r, v, seed, null, { up: {}, crew: {}, cond }), seed, 200, (g) => {
          if (g.rowIndex !== lastRow) {
            lastRow = g.rowIndex; rows++;
            const blocked = new Set();
            for (const e of g.ents) {
              if (seen.has(e.id)) continue;
              seen.add(e.id);
              if (e.type === 'pothole') blocked.add(e.lane);
              if (e.type === 'askari') for (let k = 0; k < e.span; k++) blocked.add(e.lane + k);
            }
            if (blocked.size >= 4) closed++;
          }
        });
      }
    }
    check(G, 'the open lane rule holds at night and in fog: on 24 seeded trips (night, fog, rain, dusk) no spawned row of potholes and checkpoints closes all four lanes', rows > 500 && closed === 0, { rows, closed });
  }

  /* ===================== Must-Pass 8: each part changes only its own config values ===================== */
  {
    const route = 'h2b', veh = 'car', seed = 4, cond = { light: 'night', rain: true, fog: true };
    const cfg = (up, fit) => D.runConfig(route, veh, seed, null, { up, fit: fit || {}, crew: {}, cond });
    const base = cfg({});
    function diff(a, b, pre, out) {
      if (typeof a !== 'object' || a === null) { if (a !== b) out.add(pre.replace(/\[\d+\]/g, '[]')); return out; }
      for (const k of new Set(Object.keys(a).concat(Object.keys(b || {})))) diff(a[k], (b || {})[k], pre ? pre + (Array.isArray(a) ? '[' + k + ']' : '.' + k) : k, out);
      return out;
    }
    const want = {
      steer: ['laneRate'], horn: ['hornFill', 'hornPassive'], sound: ['comboTime'], nitro: ['nitroTime'],
      body: ['grace', 'maxHealth'], engine: ['surface[].speed', 'surfaceRain[].speed'], brakes: ['surfaceRain[].wetZone'],
      tyreM: ['surface[].speed', 'surface[].lane', 'surfaceRain[].speed', 'surfaceRain[].lane'], tyreW: ['surfaceRain[].wet', 'surfaceRain[].lane'],
      tyreA: ['surface[].speed', 'surface[].lane', 'surfaceRain[].speed', 'surfaceRain[].lane', 'surfaceRain[].wet'],
      susp: ['surface[].rut', 'surfaceRain[].rut', 'grace'], seats: [], lamps: ['nightLoss.pace', 'nightLoss.reveal', 'surface[].fogPace', 'surface[].fogReveal', 'surfaceRain[].fogPace', 'surfaceRain[].fogReveal'], extras: []
    };
    const bad = [];
    for (const p of Object.keys(want)) {
      const tier = p === 'extras' ? 1 : D.PARTS[p].tiers;
      const fit = { tyreM: { tyre: 'm' }, tyreW: { tyre: 'w' }, tyreA: { tyre: 'a' } }[p];
      const got = Array.from(diff(base, cfg({ [p]: tier }, fit), '', new Set())).sort();
      if (got.join() !== want[p].slice().sort().join()) bad.push(p + ': ' + got.join(','));
    }
    check(G, 'each part at its top tier changes only the run config values named for it in 4.1 and 4.6 (seats and cabin and passenger extras change none: they are the trip bonus only)', bad.length === 0, bad);
    const mx = D.runConfig('h2b', 'mpv', 4, null, { up: { engine: 3, brakes: 3, susp: 2, lamps: 3, tyreM: 2 }, fit: { tyre: 'm' }, crew: {}, cond });
    const st = D.runConfig('h2b', 'mpv', 4, null, { up: {}, crew: {}, cond });
    const capOk = mx.surface.every((s, i) => s.speed <= D.GRIP.mpv[D.ROUTES.h2b.surf.charAt(i)].speed * 1.045 + 1e-9 || D.ROUTES.h2b.surf.charAt(i) === 'm') &&
      mx.grace <= 2.0 && mx.surfaceRain.every((s) => s.wetZone >= 1) && mx.surfaceRain.filter((s, i) => D.ROUTES.h2b.surf.charAt(i) === 'm').every((s) => s.speed < D.GRIP.mpv.m.speed * 1.045);
    check(G, 'caps: engine at most +4.5%, the best tyre in mud still slower than dry murram with none, brakes never under the dry zone length, grace never above 2.0 s, lamps 12% of the class factor at most',
      capOk && Math.abs(mx.nightLoss.reveal / st.nightLoss.reveal - 0.88) < 1e-9 && D.runConfig('h2b', 'mpv', 4, null, { up: { body: 2, susp: 2 }, crew: {}, cond }).grace === 2.0, { grace: mx.grace });
  }
}

module.exports = { runChecks };
if (require.main === module) {
  const res = [];
  runChecks((g, n, ok, d) => { res.push({ g, n, ok, d }); console.log((ok ? '  PASS ' : '  FAIL ') + '[' + g + '] ' + n + (ok ? '' : '  -> ' + JSON.stringify(d))); });
  const bad = res.filter((r) => !r.ok);
  console.log('\n' + (res.length - bad.length) + '/' + res.length + ' phase 5 Node checks passed');
  process.exit(bad.length ? 1 : 0);
}
