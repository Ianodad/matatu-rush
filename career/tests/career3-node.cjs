#!/usr/bin/env node
/* Matatu Rush: phase 3 Career checks in Node (no browser). Towns, routes and licences: hubs 1 to 3, the plan tables,
   unlock rules and trip credit, hub reached only by link, the vehicle class filter, traffic by area, no reward on
   contact with a cyclist, yield zones (hoot and nitro off, no pickup inside, combo timer paused, never a stop),
   seed-stable encounters, herd and small-animal placement, hitboxes for the MPV and the van, and a balance probe.

   The plan numbers are compared with the planning data itself (read only):
   /workspace/matatu-rush-plan/sim/design.cjs (override with MR_PLAN_DESIGN). Nothing outside this repo is written.

   Run alone:  node tests/career3-node.cjs        (also run as section 0c of node tests/run-tests.cjs) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILES = ['js/core.js', 'js/game.js', 'js/data.js', 'js/progress.js'];
const SRC = FILES.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
const KEY = 'matatuRush.save', BAK = 'matatuRush.save.bak';
const DESIGN = process.env.MR_PLAN_DESIGN || '/workspace/matatu-rush-plan/sim/design.cjs';
const PHASE3 = ['h1a', 'h1b', 'x12', 'h2a', 'h2b', 'x23', 'h3a', 'h3b'];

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
const saved = (st) => JSON.parse(st.data[KEY]);
const T = (route, vehicle, over) => Object.assign({ autopilot: false, route, vehicle, endReason: 'terminus', score: 500, dist: 600, pickups: 5, passengers: 10, nearMiss: 0, smashed: 0, hits: 0, bestCombo: 3 }, over || {});

/* step a game while recording what the zone and contact rules need; nothing here feeds back into the sim */
function trace(g, opts) {
  opts = opts || {};
  const out = { pickupsInZone: 0, pickups: [], hornsInZone: 0, hornOff: 0, zoneSteps: 0, minZoneSpeed: Infinity, comboFrozen: 0, comboMoved: 0,
    cycleContacts: 0, cycleBad: [], kinds: {}, types: {}, scatteredBad: 0, smashBad: 0, nearBad: 0, nitroZoneEnd: 0, smashInZone: 0, steps: 0, zonesEntered: 0 };
  const kindById = {};
  let seen = 0, n = 0;
  while (g.mode === 'running' && n < 120 * (opts.maxSec || 300)) {
    const before = { y: g.yielding, combo: g.combo, ct: g.comboTimer, score: g.score, horn: g.horn, cyc: g.cycleHits, fareAcc: g.fareAcc, dist: g.dist };
    if (opts.onStep) opts.onStep(g, n);
    g.step(); n++;
    for (const e of g.ents) { kindById[e.id] = e.kind || e.type; out.types[e.type] = 1; if (e.kind) out.kinds[e.kind] = 1; if (e.scatter && (e.kind === 'cycle' || e.kind === 'car')) out.scatteredBad++; }
    const evs = g.log.filter((e) => e.i > seen); seen = g.seq;
    if (g.yielding) { out.zoneSteps++; out.minZoneSpeed = Math.min(out.minZoneSpeed, g.speed); }
    for (const e of evs) {
      if (e.type === 'pickup') { out.pickups.push(g.dist); if (before.y || g.yielding) out.pickupsInZone++; }
      if (e.type === 'horn' && before.y) out.hornsInZone++;
      if (e.type === 'hornOff') out.hornOff++;
      if (e.type === 'nitroEnd' && e.zone) out.nitroZoneEnd++;
      if (e.type === 'smash' && (kindById[e.id] === 'cycle' || kindById[e.id] === 'car')) out.smashBad++;
      if (e.type === 'smash' && before.y) out.smashInZone++;
      if (e.type === 'nearMiss' && kindById[e.id] === 'cycle') out.nearBad++;
    }
    /* combo timer paused in a zone: two yielding steps in a row with a live combo and no pickup keep the timer */
    if (before.y && g.yielding && before.combo > 0 && g.combo === before.combo && !evs.some((e) => e.type === 'pickup')) {
      if (g.comboTimer === before.ct) out.comboFrozen++; else out.comboMoved++;
    }
    /* a cyclist contact: no score beyond the distance fare of the step, no combo, no horn charge, no pickup or pay event */
    if (g.cycleHits > before.cyc) {
      out.cycleContacts++;
      const distPay = Math.floor(before.fareAcc + (g.dist - before.dist));
      const pay = evs.some((e) => e.type === 'pickup' || e.type === 'smash' || e.type === 'nearMiss' || e.type === 'repair');
      const hornUp = g.horn > before.horn + 0.01;
      if (pay || g.score > before.score + distPay || g.combo !== 0 || hornUp) out.cycleBad.push({ pay, d: g.score - before.score, distPay, combo: g.combo, hornUp });
    }
  }
  out.steps = n;
  out.zonesEntered = g.zoneState.filter((z) => z.t0 >= 0).length;
  return out;
}

function runChecks(check) {
  const G = 'phase3';
  let DSN = null;
  try { DSN = require(DESIGN); } catch (e) { DSN = null; }
  const MR0 = boot(), D = MR0.Data;

  /* ===== Must-Pass 1: scope, version, plan numbers ===== */
  /* phase 4 raised the version to 1.3.0 (this check said 1.2.0 in phase 3), phase 5 to 1.4.0, phase 6 to 1.5.0, phase 7 to 1.6.0, phase 8 to 1.7.0 (phase 8 edit: the version string only, 1.6.0 to 1.7.0), phase 9 to 1.8.0 (phase 9 edit: the version string only, 1.7.0 to 1.8.0); hubs, routes and vehicles are unchanged */
  check(G, 'MR.VERSION is 1.8.0 (phase 9), schema still 1; hubs H1 to H3, routes h1a to h3b, vehicles tuk, car, mpv, van; nothing from hub 4 or later, no optional branch',
    /* revision 8.4 R3 edit: 1.8.0 to 1.9.0 (version bump pairs with the ?v=1.9.0 cache-busting query in index.html) */
    MR0.VERSION === '1.9.0' && MR0.Progress.SCHEMA_V === 1 && D.HUB_ORDER.join() === 'H1,H2,H3' && D.ROUTE_ORDER.join() === PHASE3.join() &&
    D.VEHICLE_ORDER.join() === 'tuk,car,mpv,van' && !D.ROUTES.x34 && !D.ROUTES.b2k && !D.VEHICLES.minibus && !D.VEHICLES.bus && !D.HUBS.H4);
  check(G, 'vehicles on sale per plan: tuk tuk free (hub 1), taxi KSh 12,000 (hub 1), 7-seater MPV KSh 45,000 (hub 2), 14-seater van KSh 140,000 (hub 3)',
    D.VEHICLES.tuk.price === 0 && D.VEHICLES.tuk.hub === 'H1' && D.VEHICLES.car.price === 12000 && D.VEHICLES.car.hub === 'H1' &&
    D.VEHICLES.mpv.price === 45000 && D.VEHICLES.mpv.hub === 'H2' && D.VEHICLES.van.price === 140000 && D.VEHICLES.van.hub === 'H3');
  check(G, 'plan source available for the number checks (sim/design.cjs, read only)', !!DSN, DESIGN);
  if (DSN) {
    const vBad = [];
    for (const id of D.VEHICLE_ORDER) {
      const a = D.VEHICLES[id], b = DSN.VEHICLES.find((v) => v.id === id);
      const ok = a.load === b.lf && a.comboCap === b.cap && a.halfW === b.halfW && a.len === b.len && a.laneRate === b.rate && a.hearts === b.hearts && a.top === b.top &&
        a.hornRange === b.hornRange && a.price === b.cost && a.hub === 'H' + b.hub && JSON.stringify(a.nitro) === JSON.stringify(b.nitro) && a.rank === b.rank;
      if (!ok) vBad.push(id);
      for (const ch of ['m', 't']) if (JSON.stringify(D.GRIP[id][ch]) !== JSON.stringify(DSN.GRIP[id][ch])) vBad.push(id + '.' + ch);
    }
    check(G, 'vehicle stats and grip equal the plan for all four classes (load, cap, halfW, len, lane rate, hearts, top, nitro, horn range, price, hub, murram and tarmac grip)', vBad.length === 0, vBad);
    const rBad = [];
    for (const id of PHASE3) {
      const a = D.ROUTES[id], b = DSN.route(id);
      const ok = a.surf === b.surf && a.fare === b.fare && a.segs === b.segs && a.start === b.start && a.max === b.max && a.ramp === b.ramp && a.wPot === b.wPot &&
        a.wBoda === b.wBoda && a.wAsk === b.wAsk && a.levelBias === b.lBias && a.allow.join() === b.allow.join() && JSON.stringify(a.needs) === JSON.stringify(b.needs) &&
        a.price === b.permit && a.hub === 'H' + b.hub && a.kind === b.kind && (a.to || null) === (b.to ? 'H' + b.to : null) &&
        JSON.stringify(a.enc) === JSON.stringify(DSN.ENC[id] || {}) && D.tripBonus(a, D.VEHICLES.van) === Math.round(b.fare * 10 * b.segs);
      if (!ok) rBad.push(id);
      const ta = D.traffic(a), tb = DSN.traffic(b);
      if (ta.boda !== tb.boda || ta.cycle !== tb.cycle || ta.car !== tb.car || ta.area !== tb.area) rBad.push(id + ' traffic ' + JSON.stringify([ta, tb]));
    }
    check(G, 'route tables equal the plan for h1a to h3b (surface by segment, fare, segments, start, max, ramp, weights, allowed classes, needs, licence price, hub, link target, encounter chances, area traffic split)', rBad.length === 0, rBad);
    const eBad = [];
    for (const k in D.ENCOUNTERS) { const a = D.ENCOUNTERS[k], b = DSN.ENCOUNTERS[k]; if (!b || a.slow !== b.slow || a.secs !== b.secs || a.where !== b.where) eBad.push(k); }
    for (const k of ['cycle', 'car']) if (JSON.stringify(D.NPC[k]) !== JSON.stringify(DSN.NPC[k])) eBad.push('npc ' + k);
    if (D.VRU.hold !== DSN.VRU.hold || D.VRU.holdSpeed !== DSN.VRU.holdSpeed) eBad.push('vru');
    const streamSrc = /const ENC_STREAM = (0x[0-9a-f]+);/i.exec(fs.readFileSync(DESIGN, 'utf8'));
    if (!streamSrc || D.ENC_STREAM !== parseInt(streamSrc[1], 16)) eBad.push('stream');
    for (const k in D.AREAS) { const a = D.AREAS[k], b = DSN.AREAS[k]; if (a.boda !== b.boda || a.cycle !== b.cycle || a.car !== b.car) eBad.push('area ' + k); }
    check(G, 'encounter kinds (pace share, seconds, placement), ENC_STREAM, NPC sizes and speeds, the cyclist contact hold and the area multipliers equal the plan', eBad.length === 0, eBad);
    /* the plan's own trip numbers: stage fare and trip bonus per load factor */
    const fBad = [];
    for (const id of PHASE3) for (const vid of D.ROUTES[id].allow) {
      const r = D.ROUTES[id], v = D.VEHICLES[vid], br = DSN.route(id), bv = DSN.VEHICLES.find((x) => x.id === vid);
      if (D.stageFare(r, v) !== DSN.stageFare(br, bv, {}) || D.tripBonus(r, v) !== DSN.tripBonus(br, bv, {}, 'day', {}) || D.nearPay(r) !== DSN.nearPay(br, {}, 'day')) fBad.push(id + '/' + vid);
    }
    check(G, 'no retuning: stage fare, trip bonus and near-miss pay equal the plan functions for every licensed route and vehicle pair', fBad.length === 0, fBad);
  }
  {
    const cfgBad = [];
    for (const id of PHASE3) for (const vid of D.VEHICLE_ORDER) {
      if (!D.allows(id, vid)) continue;
      for (const seed of [1, 2, 3, 99]) {
        const c = MR0.buildRunConfig(D.runConfig(id, vid, seed));
        /* phase 4 edit: kanjo checkpoints now spawn at the plan weight wAsk (0 only on the village loop); the boom still
           never fines in Career and a compliant trip (the default plan) has no inspection waiting (catchAt 0) */
        if (c.weights.askari !== D.ROUTES[id].wAsk || c.askariFine !== 0 || c.catchAt !== 0 || c.night[0] !== 0 || c.night[1] !== 0 || c.rain !== false || c.fareFactor !== 1 ||
          c.recordBest !== false || c.surface.length !== D.ROUTES[id].segs || c.zones.some((z) => !(z.slow > 0 && z.slow < 1) || z.kind === 'wildlife' || z.kind === 'baboon' || z.kind === 'elephant')) cfgBad.push(id + '/' + vid + '/' + seed);
      }
    }
    check(G, 'every phase 3 trip config keeps phase 5 to 9 features off and phase 4 compliant: checkpoints at the plan weight, no boom fine, no inspection for a compliant crew, no night, no rain, no fare factor, no wildlife, only slow-down zones',
      cfgBad.length === 0 && !('wildlife' in D.ENCOUNTERS) && !('baboon' in D.ENCOUNTERS) && !('elephant' in D.ENCOUNTERS), cfgBad);
    const P = MR0.Progress;
    /* phase 4 edit: permits, endorsements, impound and the receipt now exist by design (this check forbade them in
       phase 3). Phase 5 edit: Respect, gates, parts, crew and weather now exist by design; it forbids what is never
       in scope, any path that pays an officer. */
    check(G, 'no bribe path exists in the progress API (never): nothing pays an officer, sorts it out or tips',
      !Object.keys(P).some((k) => /bribe|officer|sortOut|tip/i.test(k)), Object.keys(P));
  }
  {
    /* a phase 2 save (v1, village loop credit, car owned) still loads as it was */
    const p2 = { v: 1, rev: 12, cash: 3456, sel: { hub: 'H1', route: 'h1a', vehicle: 'car', overload: 0 }, hubs: { H1: { reached: 1, stagePermit: 0 } },
      vehicles: { tuk: { dist: 2000, trips: 4 }, car: { dist: 900, trips: 2 } }, routes: { h1a: { lic: 1, runs: 9, trips: 6, best: 1500 } }, stats: { runs: 9, trips: 6 } };
    const st = mkStorage({ [KEY]: JSON.stringify(p2) }), MR = boot(st), P = MR.Progress;
    st.reset(); P.load();
    const s = P.get();
    check(G, 'a phase 2 Career save loads unchanged (cash, rev, trips, car selected) and nothing is written on load; h1b is now licensable from its 6 village trips',
      s.cash === 3456 && s.rev === 12 && s.routes.h1a.trips === 6 && s.vehicles.car.trips === 2 && P.current().vehicle === 'car' && P.current().route === 'h1a' &&
      st.sets.length === 0 && P.routeCard('h1b').state === 'locked' && P.routeCard('h1b').need === 'cash' && Object.keys(s.hubs).join() === 'H1', { card: P.routeCard('h1b') });
  }

  /* ===== Must-Pass 2: unlock rules, trip credit, hub reached only by link, one write per licence ===== */
  {
    const st = mkStorage(), MR = boot(st), P = MR.Progress;
    P.load();
    const c0 = P.routeCard('h1b');
    check(G, 'fresh Career: h1a licensed and free; h1b locked with the reason "Needs 3 trips on the Brown Village loop (0 of 3)"; hubs 2 and 3 not reached',
      P.routeCard('h1a').state === 'licensed' && c0.state === 'locked' && c0.reason === 'Needs 3 trips on the Brown Village loop (0 of 3)' && !P.reached('H2') && !P.reached('H3'), c0);
    /* revision 8.4 R2: each banked trip now earns play Respect (REV8-4-RESPECT 3.1); with the shipped T() defaults
       (passengers 10) 5 banks in this block add 22 play to the meter (meter 52), which would clear the h1b gate 50
       before the trip-credit flow reaches 3 of 3. To keep this a pure trip-credit check, every bank below pins
       passengers, hoots, boosts, scattered, nearMiss and chains to 0, so only the trip-completion row earns (+2 per
       terminus, 7 total across the 5 banks here, meter 37 < 50); the later block then proves the Respect gate. */
    const T0 = (r, v, o) => Object.assign({}, T(r, v, o), { passengers: 0, hoots: 0, boosts: 0, scattered: 0, chains: 0, nearMiss: 0 });
    P.bankRun(T0('h1a', 'tuk')); P.bankRun(T0('h1a', 'tuk')); P.bankRun(T0('h1a', 'tuk', { endReason: 'crash', score: 9000 }));
    const c1 = P.routeCard('h1b');
    P.bankRun(T0('h1a', 'tuk', { endReason: 'quit', score: 100 }));
    const c1b = P.routeCard('h1b');
    check(G, 'trip credit counts completed trips only: 2 terminus trips plus a crash and a quit leave h1b locked (2 of 3), even with the cash',
      c1.state === 'locked' && /\(2 of 3\)/.test(c1.reason) && c1b.state === 'locked' && P.get().cash >= 4000 && P.get().routes.h1a.trips === 2, { c1, cash: P.get().cash });
    P.bankRun(T0('h1a', 'tuk'));
    /* phase 5 (2.3): the market run licence also needs respect 50; the tuk tuk and the village loop hold 30, so the
       reference order buys the taxi first. The flow below gives this save its taxi (as a reload of the stored save) and
       then checks the one-write licence purchase exactly as in phase 3. */
    const cR = P.routeCard('h1b');
    /* revision 8.4 R3 edit (spec 7.3): route locked reason is "Needs Respect N (<tier> band). You have H toward it, G to go." */
    check(G, 'phase 5: after 3 completed h1a trips with only the tuk tuk, h1b is locked by respect ("Needs Respect 50 (Manamba band)...", the plan gate, with the R3 spec 7.3 wording)',
      cR.state === 'locked' && cR.need === 'respect' && /^Needs Respect 50 \(Manamba band\)/.test(cR.reason), cR);
    { const sv = JSON.parse(st.data[KEY]); sv.vehicles.car = {}; st.data[KEY] = JSON.stringify(sv); }
    P.load();
    st.reset();
    const before = P.get().cash, c2 = P.routeCard('h1b');
    const buy = P.buyLicence('h1b');
    const s = saved(st);
    check(G, 'h1b after 3 completed h1a trips and KSh 4,000: the licence is one write (cash down by exactly 4,000 and lic 1 together, rev up by one)',
      c2.state === 'available' && c2.price === 4000 && buy.ok && st.count(KEY) === 1 && s.cash === before - 4000 && s.routes.h1b.lic === 1 && s.stats.spent === 4000, { c2, buy, cash: [before, s.cash] });
    st.reset();
    const again = P.buyLicence('h1b');
    check(G, 'a licence already held is not sold again (no write)', !again.ok && again.reason === 'licensed' && st.sets.length === 0);
    check(G, 'buying a licence does not reach a hub or touch the trip counts', !P.reached('H2') && P.get().routes.h1b.trips === 0 && P.get().routes.h1a.trips === 3);
  }
  {
    /* a save at the edge of each unlock: cash short, trips short, hub not reached */
    const base = (o) => JSON.stringify(Object.assign({ v: 1, rev: 1, cash: 0, vehicles: { car: {}, mpv: {}, van: {} } }, o));
    const t = (lic, trips) => ({ lic, trips, runs: trips, best: 0 });
    const cases = [
      ['x12 trips short', { cash: 99999, routes: { h1a: t(1, 9), h1b: t(1, 2) } }, 'x12', 'locked', /Needs 3 trips on the Maragua market run \(2 of 3\)/],
      ['x12 cash short', { cash: 7999, routes: { h1a: t(1, 9), h1b: t(1, 3) } }, 'x12', 'locked', /^KSh 1 short$/],
      ['x12 open', { cash: 8000, routes: { h1a: t(1, 9), h1b: t(1, 3) } }, 'x12', 'available', null],
      ['h2a before hub 2', { cash: 99999, routes: { h1a: t(1, 9), h1b: t(1, 9), x12: t(1, 0) } }, 'h2a', 'locked', /^Reach Murang'a town first/],
      ['h2a on arrival', { cash: 10000, routes: { h1a: t(1, 9), h1b: t(1, 9), x12: t(1, 1) } }, 'h2a', 'available', null],
      ['h2b trips short', { cash: 99999, routes: { x12: t(1, 1), h2a: t(1, 2) } }, 'h2b', 'locked', /Needs 3 trips on the Murang'a town circuit \(2 of 3\)/],
      ['h2b open', { cash: 14000, routes: { x12: t(1, 1), h2a: t(1, 3) } }, 'h2b', 'available', null],
      ['x23 cash short', { cash: 24999, routes: { x12: t(1, 1), h2a: t(1, 3) } }, 'x23', 'locked', /^KSh 1 short$/],
      ['x23 open', { cash: 25000, routes: { x12: t(1, 1), h2a: t(1, 3) } }, 'x23', 'available', null],
      ['h3a before hub 3', { cash: 99999, routes: { x12: t(1, 1), h2a: t(1, 9), x23: t(1, 0) } }, 'h3a', 'locked', /^Reach Thika first/],
      ['h3a on arrival', { cash: 25000, routes: { x12: t(1, 1), x23: t(1, 1) } }, 'h3a', 'available', null],
      ['h3b trips short', { cash: 99999, routes: { x12: t(1, 1), x23: t(1, 1), h3a: t(1, 2) } }, 'h3b', 'locked', /Needs 3 trips on the Thika town/],
      ['h3b open', { cash: 30000, routes: { x12: t(1, 1), x23: t(1, 1), h3a: t(1, 3) } }, 'h3b', 'available', null],
      ['h2b with a 60 point dent (the fixture owns three vehicles, so its respect still clears the gate of 160)', { cash: 14000, routes: { x12: t(1, 1), h2a: t(1, 3) }, respect: { dent: 60 } }, 'h2b', 'available', null]
    ];
    const bad = [];
    for (const [name, o, id, want, re] of cases) {
      const P = boot(mkStorage({ [KEY]: base(o) })).Progress; P.load();
      const c = P.routeCard(id);
      if (c.state !== want || (re && !re.test(c.reason))) bad.push({ name, c });
    }
    check(G, 'unlock table at its edges for x12, h2a, h2b, x23, h3a and h3b: trips short, cash short and hub not reached each lock with a reason; the plan amounts exactly unlock; phase 5: these fixtures own the taxi, MPV and van, so respect clears every gate', bad.length === 0, bad);
    /* unlocked routes never cost a different amount from the plan */
    const P = boot(mkStorage({ [KEY]: base({ cash: 999999, routes: { h1a: t(1, 9), h1b: t(1, 9), x12: t(1, 9), h2a: t(1, 9), x23: t(1, 9), h3a: t(1, 9) } }) })).Progress; P.load();
    const prices = PHASE3.slice(1).map((id) => P.routeCard(id).price);
    check(G, 'licence prices are the plan\'s: 4,000 / 8,000 / 10,000 / 14,000 / 25,000 / 25,000 / 30,000', prices.join() === '4000,8000,10000,14000,25000,25000,30000', prices);
  }
  {
    /* hub 2 is reached only by completing a trip on x12; hub 3 only on x23 */
    const mk = (o) => JSON.stringify(Object.assign({ v: 1, rev: 3, cash: 200000, vehicles: { car: {}, mpv: {} } }, o));
    const st = mkStorage({ [KEY]: mk({ vehicles: { car: {} }, routes: { h1a: { lic: 1, trips: 5 }, h1b: { lic: 1, trips: 5 }, x12: { lic: 1, trips: 0 } } }) }), MR = boot(st), P = MR.Progress;
    P.load(); st.reset();
    const cr = P.bankRun(T('x12', 'car', { endReason: 'crash' }));
    const qu = P.bankRun(T('x12', 'car', { endReason: 'quit' }));
    const ap = P.bankRun(T('x12', 'car', { autopilot: true }));
    const mpvLocked = P.vehicleCard('mpv').state === 'locked' && P.vehicleCard('mpv').reason === "Reach Murang'a town";
    check(G, 'a crash, a quit or an autopilot trip on x12 does not reach hub 2; the MPV stays "Reach Murang\'a town"', cr.ok && qu.ok && !ap.ok && !P.reached('H2') && mpvLocked && !cr.arrived);
    st.reset();
    const done = P.bankRun(T('x12', 'car'));
    const s = saved(st);
    check(G, 'the first completed x12 trip reaches hub 2 in the same single write as the fare, bonus and trip credit (arrived H2)',
      done.ok && done.arrived === 'H2' && st.count(KEY) === 1 && s.hubs.H2 && s.hubs.H2.reached === 1 && s.routes.x12.trips === 1 && P.reached('H2') && !P.reached('H3'), { done, hubs: s.hubs });
    const second = P.bankRun(T('x12', 'car'));
    check(G, 'after arrival: the MPV is on sale and h2a is licensable; a second x12 trip does not announce the arrival again',
      P.vehicleCard('mpv').state === 'available' && P.routeCard('h2a').state === 'available' && second.ok && second.arrived === null);
    /* every other path is refused */
    const forged = [
      { hubs: { H2: { reached: 1 }, H3: { reached: 1 } }, routes: { h1a: { lic: 1, trips: 9 } } },
      { hubs: { H2: { reached: 1 } }, routes: { x12: { lic: 0, trips: 5 } } },
      { routes: { h1b: { lic: 1, trips: 50 }, h2a: { lic: 1, trips: 9 } } },
      { hubs: { H3: { reached: 1 } }, routes: { x12: { lic: 1, trips: 1 }, x23: { lic: 1, trips: 0 }, h2a: { lic: 1, trips: 9 } } }
    ];
    const res = forged.map((o) => { const Q = boot(mkStorage({ [KEY]: mk(o) })).Progress; Q.load(); return [Q.reached('H2'), Q.reached('H3'), Q.buyVehicle('van').ok]; });
    check(G, 'no other path grants a hub: a forged reached flag, an unlicensed link with trips, trips on other routes, or h2a trips without an x23 trip never reach hub 2 or 3, and the van cannot be bought',
      JSON.stringify(res) === JSON.stringify([[false, false, false], [false, false, false], [false, false, false], [true, false, false]]), res);
    /* phase 5: the fixture also owns the taxi and the market run licence, so respect (245) clears the van (240) and h3a (210)
       gates and the locks below are the cash locks this check is about */
    const st2 = mkStorage({ [KEY]: mk({ cash: 0, routes: { h1b: { lic: 1, trips: 3 }, x12: { lic: 1, trips: 1 }, h2a: { lic: 1, trips: 3 }, x23: { lic: 1, trips: 0 } }, vehicles: { car: {}, mpv: {} } }) }), P2 = boot(st2).Progress;
    P2.load();
    const unl = P2.bankRun(T('h3a', 'mpv'));
    const t1 = P2.bankRun(T('x23', 'mpv'));
    check(G, 'x23: the first completed trip reaches hub 3 (Thika); a trip on an unlicensed route (h3a) is refused and banks nothing',
      !unl.ok && /^(notAllowed|invalid)$/.test(unl.reason) && t1.ok && t1.arrived === 'H3' && P2.reached('H3') && P2.vehicleCard('van').state === 'locked' && P2.vehicleCard('van').need === undefined &&
      P2.routeCard('h3a').state === 'locked' && P2.routeCard('h3a').need === 'cash');
  }
  {
    /* licence write: stale tab and newer save */
    /* phase 5: the taxi is owned so the h1b respect gate (50) is met */
    const shared = { [KEY]: JSON.stringify({ v: 1, rev: 4, cash: 50000, vehicles: { car: {} }, routes: { h1a: { lic: 1, trips: 3 } } }) };
    const A = boot(mkStorage(shared)).Progress, B = boot(mkStorage(shared)).Progress;
    A.load(); B.load();
    const a = A.buyLicence('h1b'), b = B.buyLicence('h1b');
    const s = JSON.parse(shared[KEY]);
    check(G, 'a licence bought in a tab that fell behind is refused and the other tab\'s save stands (cash charged once)', a.ok && !b.ok && b.reason === 'stale' && s.cash === 46000 && s.rev === 5);
    const st = mkStorage({ [KEY]: JSON.stringify({ v: 2, rev: 4, cash: 50000, vehicles: { car: {} }, routes: { h1a: { lic: 1, trips: 3 } } }) }), P = boot(st).Progress;
    P.load(); st.reset();
    const n = P.buyLicence('h1b');
    check(G, 'a save from a newer version: the licence is applied in memory only and nothing is written', n.ok && !n.written && st.sets.length === 0 && P.licensed('h1b'));
  }

  /* ===== Must-Pass 3: vehicle class filter ===== */
  {
    const allowTable = PHASE3.map((id) => id + ':' + D.VEHICLE_ORDER.filter((v) => D.allows(id, v)).join('+')).join(' ');
    check(G, 'class filter table: h1a tuk+car, h1b tuk+car+mpv, x12 car+mpv, h2a tuk+car+mpv, h2b tuk+car+mpv, x23 mpv+van, h3a car+mpv+van, h3b mpv+van',
      allowTable === 'h1a:tuk+car h1b:tuk+car+mpv x12:car+mpv h2a:tuk+car+mpv h2b:tuk+car+mpv x23:mpv+van h3a:car+mpv+van h3b:mpv+van', allowTable);
    const murramOk = PHASE3.filter((id) => D.ROUTES[id].surf.includes('m')).every((id) => D.VEHICLE_ORDER.every((v) => !D.allows(id, v) || D.VEHICLES[v].rank <= 3));
    /* phase 4 edit: the one class above the licence (the van on h1b, x12, h2a and h2b) is now drivable as an oversize
       risk or with an endorsement, so it no longer throws; every other uncovered pair still does */
    let threw = 0, over = [];
    for (const id of PHASE3) for (const v of D.VEHICLE_ORDER) if (!D.allows(id, v)) { try { D.runConfig(id, v, 1); over.push(id + '/' + v); } catch (e) { threw++; } }
    const disallowed = PHASE3.reduce((n, id) => n + D.VEHICLE_ORDER.filter((v) => !D.allows(id, v)).length, 0);
    check(G, 'the plan surface rule holds: no route with murram licenses anything above the MPV; a run config is refused for every pair the licence does not cover, except the one class above it (phase 4)',
      murramOk && threw === disallowed - 4 && disallowed === 12 && over.join() === 'h1b/van,x12/van,h2a/van,h2b/van' && over.every((p) => D.isOversize(...p.split('/'))), { threw, disallowed, over });
    const st = mkStorage({ [KEY]: JSON.stringify({ v: 1, rev: 2, cash: 0, vehicles: { car: {}, mpv: {}, van: {} },
      routes: { h1a: { lic: 1, trips: 9 }, h1b: { lic: 1 }, x12: { lic: 1, trips: 1 }, h2a: { lic: 1, trips: 3 }, x23: { lic: 1, trips: 1 }, h3a: { lic: 1 }, h3b: { lic: 1 } },
      sel: { route: 'h1b', vehicle: 'van' } }) });
    const MR = boot(st), P = MR.Progress;
    P.load();
    const loaded = P.current();
    const picks = [];
    for (const id of PHASE3) { P.chooseRoute(id); for (const v of D.VEHICLE_ORDER) { P.choose(v); const c = P.current(); picks.push([id, c.vehicle, !!c.vehicle && D.allows(c.route, c.vehicle) && P.canDrive(c.route, c.vehicle).ok]); } }
    check(G, 'a saved van on the mixed market run falls back to a class the route licenses; whatever is picked, the next trip is always an owned and allowed pair',
      loaded.route === 'h1b' && D.allows('h1b', loaded.vehicle) && picks.every((p) => p[2]), { loaded, bad: picks.filter((p) => !p[2]) });
    P.chooseRoute('x23');
    const big = P.current();
    st.reset();
    const nope = P.bankRun(T('h1b', 'van')), nope2 = P.bankRun(T('x23', 'car'));
    check(G, 'picking x23 sets the biggest owned class it takes (the van); P.canDrive refuses the van on h1b and the car on x23; such a result is never banked',
      big.route === 'x23' && big.vehicle === 'van' && !P.canDrive('h1b', 'van').ok && !P.canDrive('x23', 'car').ok && !nope.ok && !nope2.ok && st.sets.length === 0);
    const lone = boot(mkStorage({ [KEY]: JSON.stringify({ v: 1, rev: 1, routes: { x12: { lic: 1, trips: 1 }, h2a: { lic: 1, trips: 3 }, x23: { lic: 1 } } }) })).Progress;
    lone.load(); lone.chooseRoute('x23');
    check(G, 'a licensed route with no owned vehicle it takes (x23 with only the tuk tuk): no vehicle is offered and no trip can start', lone.current().vehicle === null && !lone.canDrive('x23', 'tuk').ok);
  }

  /* ===== Must-Pass 5: traffic by area and contacts ===== */
  {
    const runs = (route, veh, seeds, ap) => seeds.map((sd) => { const g = MR0.createGame(); g.start(sd, ap !== false, D.runConfig(route, veh, sd)); return trace(g); });
    const h1a = runs('h1a', 'car', [1, 2, 3, 4, 5, 6, 7, 8]);
    const town = runs('h3a', 'van', [1, 2, 3, 4, 5, 6]).concat(runs('h2a', 'mpv', [1, 2, 3, 4]));
    check(G, 'all-murram h1a: bicycles on the road and never a private car (8 seeds); the town routes h2a and h3a do carry private cars',
      h1a.every((t) => !t.kinds.car) && h1a.some((t) => t.kinds.cycle) && town.some((t) => t.kinds.car), { h1a: h1a.map((t) => Object.keys(t.kinds)), town: town.map((t) => Object.keys(t.kinds)) });
    /* contact with a cyclist: dense cyclists, a driver who never steers (contacts guaranteed) */
    const dense = (sd) => { const c = D.runConfig('h1b', 'car', sd); c.mixCycle = 0.6; c.mixCar = 0.3; c.weights.boda = 2; return c; };
    let cyc = 0, bad = [], near = 0, scat = 0, sm = 0, carSeen = 0;
    for (let sd = 1; sd <= 60; sd++) {
      const g = MR0.createGame(); g.start(sd, false, dense(sd));
      /* sit in an outer lane, where cyclists ride, and hoot now and then */
      const t = trace(g, { onStep: (q, n) => { if (n === 0) q.input(sd % 2 ? 'left' : 'right', 'keyboard'); if (n === 1 && sd % 2 === 0) q.input('right', 'keyboard'); if (n % 240 === 0) q.input('horn', 'keyboard'); } });
      cyc += t.cycleContacts; bad = bad.concat(t.cycleBad); near += t.nearBad; scat += t.scatteredBad; sm += t.smashBad; carSeen += t.kinds.car ? 1 : 0;
    }
    check(G, 'contact with a cyclist never pays: no score beyond the distance fare, no pickup, smash, near-miss or repair, combo reset, no horn charge (' + cyc + ' contacts over 60 seeds)', cyc > 20 && bad.length === 0, { cyc, bad: bad.slice(0, 5) });
    const ap = [];
    for (let sd = 1; sd <= 40; sd++) { const g = MR0.createGame(); g.start(sd, true, dense(sd)); ap.push(trace(g)); }
    near += ap.reduce((n, t) => n + t.nearBad, 0); scat += ap.reduce((n, t) => n + t.scatteredBad, 0); sm += ap.reduce((n, t) => n + t.smashBad, 0);
    const smashOk = ap.some((t) => t.steps > 0) && [1, 2, 3, 4, 5].some((sd) => { const g = MR0.createGame(); g.start(sd, true, D.runConfig('h2a', 'car', sd)); trace(g); return g.stats.smashed > 0 && g.log.some((e) => e.type === 'smash'); });
    check(G, 'the hoot never scatters a cyclist or a private car, the horn nitro never smashes one for pay, and a close pass on a cyclist is never a near miss (100 dense runs with horns)',
      near === 0 && scat === 0 && sm === 0 && carSeen > 0, { near, scat, sm });
    check(G, 'bodas keep today\'s smash pay on a Career route (a horn nitro smash of a boda still pays)', smashOk);
  }

  /* ===== Must-Pass 6: yield zones ===== */
  {
    /* same seed, same encounters; the roll is the planning harness exactly (own stream, three draws per kind) */
    const harness = (r, seed) => {
      const salt = (id) => { let h = 2166136261; for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
      const rnd = MR0.mulberry32((seed ^ ((salt(r.id) ^ 0x2f6e2b1) >>> 0)) >>> 0), out = [], mSegs = [];
      for (let i = 0; i < r.surf.length; i++) if (r.surf[i] === 'm') mSegs.push(i);
      for (const k of Object.keys(r.enc)) {
        const e = D.ENCOUNTERS[k], a = rnd(), b = rnd(), c = rnd();
        if (a >= r.enc[k]) continue;
        out.push({ at: e.where === 'm' && mSegs.length ? (mSegs[Math.floor(b * mSegs.length)] + 0.1 + 0.8 * c) * 150 : r.segs * 150 * (0.1 + 0.8 * b), slow: e.slow, secs: e.secs, kind: k });
      }
      return out;
    };
    let same = true, harnessOk = true, differs = false, cfgSame = true;
    for (const id of PHASE3) for (let sd = 0; sd < 300; sd++) {
      const a = D.encounters(id, sd), b = D.encounters(id, sd);
      if (JSON.stringify(a) !== JSON.stringify(b)) same = false;
      if (JSON.stringify(a) !== JSON.stringify(harness(D.ROUTES[id], sd))) harnessOk = false;
      if (sd && JSON.stringify(a) !== JSON.stringify(D.encounters(id, sd - 1))) differs = true;
      const v = D.ROUTES[id].allow.find((x) => D.allows(id, x));
      /* phase 8 edit (REV8-1-LANES 4.2 rule 5): on a rural route the trip config moves a zone whose whole interval would
         overlap a narrowing window to 2 units past that widening (MR.shiftZones, no random draw). So the config zones
         equal the route card's zones after that same shift, and the kinds, slow factors and seconds are untouched. */
      { const cfgZ = D.runConfig(id, v, sd), cardZ = D.tripConditions(id, sd).zones;
        if (JSON.stringify(cfgZ.zones) !== JSON.stringify(MR0.shiftZones(cardZ, cfgZ))) cfgSame = false;
        if (JSON.stringify(cfgZ.zones.map((z) => [z.kind, z.slow, z.secs])) !== JSON.stringify(cardZ.map((z) => [z.kind, z.slow, z.secs]))) cfgSame = false;
        if (!cfgZ.lanes && JSON.stringify(cfgZ.zones) !== JSON.stringify(cardZ)) cfgSame = false; }
    }
    check(G, 'same seed, same encounters: the zone roll is repeatable, equals the planning harness roll (ENC_STREAM, three draws per kind) on 2,400 route seeds, and the route card conditions equal the trip config',
      same && harnessOk && differs && cfgSame, { same, harnessOk, differs, cfgSame });
    const ga = MR0.createGame(), gb = MR0.createGame();
    ga.start(77, true, D.runConfig('h1b', 'mpv', 77)); gb.start(77, true, D.runConfig('h1b', 'mpv', 77));
    trace(ga); trace(gb);
    check(G, 'a trip with zones replays identically: same seed, route and vehicle, same event log', JSON.stringify(ga.log) === JSON.stringify(gb.log) && ga.zoneState.some((z) => z.t0 >= 0));
    /* rates over many seeds track the plan chances */
    const rate = (id, k) => { let n = 0; for (let sd = 0; sd < 4000; sd++) if (D.encounters(id, sd).some((z) => z.kind === k)) n++; return n / 4000; };
    const rates = { h1aHerd: rate('h1a', 'herd'), h1bMarket: rate('h1b', 'market'), h1bBump: rate('h1b', 'bump'), x23School: rate('x23', 'school') };
    check(G, 'encounter rates over 4,000 seeds match the plan chances (h1a herd 30%, h1b market 15%, h1b bump 100%, x23 school 20%)',
      Math.abs(rates.h1aHerd - 0.3) < 0.03 && Math.abs(rates.h1bMarket - 0.15) < 0.03 && rates.h1bBump === 1 && Math.abs(rates.x23School - 0.2) < 0.03, rates);
  }
  {
    /* the static zoning check, and proof that it fails when a herd or small animals are placed elsewhere */
    const placement = (Dx) => {
      const bad = [];
      for (const id of Object.keys(Dx.ROUTES)) {
        const r = Dx.ROUTES[id];
        for (const k of Object.keys(r.enc)) {
          if (Dx.ENCOUNTERS[k] && Dx.ENCOUNTERS[k].animal && (!r.surf.includes('m') || Dx.ANIMAL_HUBS.indexOf(r.hub) < 0)) bad.push(id + ':' + k);
          if (['wildlife', 'baboon', 'elephant'].includes(k)) bad.push(id + ':' + k);
          if ((k === 'school' || k === 'bump') && ['h1b', 'h2a', 'x23', 'h3a'].indexOf(id) < 0) bad.push(id + ':' + k);
          if (k === 'market' && id !== 'h1b') bad.push(id + ':' + k);
        }
        for (let sd = 0; sd < 400; sd++) for (const z of Dx.encounters(id, sd)) {
          if (Dx.ENCOUNTERS[z.kind].animal && r.surf[Math.floor(z.at / 150)] !== 'm') bad.push(id + ':' + z.kind + '@' + Math.round(z.at));
          if (z.at < 0 || z.at > r.segs * 150) bad.push(id + ':' + z.kind + ' off the trip');
        }
      }
      return bad;
    };
    const real = placement(D);
    const M1 = boot(), M2 = boot(), M3 = boot();
    M1.Data.ROUTES.h3a.enc = Object.assign({ herd: 0.3 }, M1.Data.ROUTES.h3a.enc);       /* tarmac, hub 3 */
    M2.Data.ROUTES.h2a.enc = Object.assign({ small: 0.3 }, M2.Data.ROUTES.h2a.enc);       /* no murram, hub 2 */
    M3.Data.ROUTES.h3b.surf = 'mttt'; M3.Data.ROUTES.h3b.enc = { herd: 1 };              /* murram, but hub 3 */
    const caught = [placement(M1.Data), placement(M2.Data), placement(M3.Data)].map((b) => b.length > 0);
    check(G, 'zoning (static check over the data and 3,200 rolled trips): herds and small animals only on murram segments of routes with murram in hubs 1 and 2; school crossing and speed bump only on h1b, h2a, x23, h3a; market day only on h1b; no wildlife',
      real.length === 0, real);
    check(G, 'the zoning check fails when a herd is put on h3a (tarmac, hub 3), small animals on h2a (no murram) or a herd on a murram h3b (hub 3)', caught.every(Boolean), caught);
  }
  {
    /* inside a zone: hoot and nitro do nothing (meter kept), a running nitro ends without smashing, no pickup, combo timer paused, never a stop */
    let agg = { pickupsInZone: 0, hornsInZone: 0, zoneSteps: 0, minZoneSpeed: Infinity, comboFrozen: 0, comboMoved: 0, smashInZone: 0, entered: 0, pickups: 0 };
    for (const id of ['h1a', 'h1b', 'x12', 'h2a', 'h2b', 'x23', 'h3a']) for (const v of D.VEHICLE_ORDER) {
      if (!D.allows(id, v)) continue;
      for (let sd = 1; sd <= 10; sd++) {
        const g = MR0.createGame(); g.start(sd, true, D.runConfig(id, v, sd));
        const t = trace(g);
        agg.pickupsInZone += t.pickupsInZone; agg.hornsInZone += t.hornsInZone; agg.zoneSteps += t.zoneSteps; agg.minZoneSpeed = Math.min(agg.minZoneSpeed, t.minZoneSpeed);
        agg.comboFrozen += t.comboFrozen; agg.comboMoved += t.comboMoved; agg.smashInZone += t.smashInZone; agg.entered += t.zonesEntered; agg.pickups += t.pickups.length;
      }
    }
    check(G, 'autopilot Career trips with zones (190 trips): zones are entered, the vehicle keeps rolling in every zone (speed never 0), no pickup is taken inside a zone, the combo timer never moves inside a zone',
      agg.entered > 150 && agg.minZoneSpeed > 0.5 && agg.pickupsInZone === 0 && agg.comboFrozen > 50 && agg.comboMoved === 0 && agg.smashInZone === 0 && agg.pickups > 1000, agg);
    /* scripted: horn inside a zone, and a nitro running into a zone */
    const cfg = D.runConfig('h2a', 'car', 5); cfg.zones = [{ at: 80, slow: 0.3, secs: 4, kind: 'school' }];
    const g = MR0.createGame(); g.start(5, false, cfg);
    let pressed = null, inZoneHorn = null, nit = null;
    const t = trace(g, { maxSec: 60, onStep: (q) => {
      if (!nit && q.dist > 70 && q.horn >= 1 && q.nitro <= 0) { q.input('horn', 'keyboard'); nit = { at: q.dist, nitro: q.nitro }; }
      if (q.yielding && !pressed) { pressed = { meter: q.horn }; q.horn = q.horn; const ok = q.input('horn', 'keyboard'); inZoneHorn = { ok, meter: q.horn, nitro: q.nitro }; }
    } });
    const offEv = g.log.filter((e) => e.type === 'hornOff');
    check(G, 'a horn press inside a zone does nothing: input refused, a hornOff event, the meter is kept and no nitro starts; the nitro running at the zone start ended there (nitroEnd zone) without a smash',
      !!nit && !!inZoneHorn && inZoneHorn.ok === false && inZoneHorn.nitro === 0 && inZoneHorn.meter === pressed.meter && offEv.length >= 1 && t.nitroZoneEnd === 1 && t.smashInZone === 0 && t.hornsInZone === 0,
      { nit, inZoneHorn, offEv: offEv.length, nitroZoneEnd: t.nitroZoneEnd });
    /* Classic never yields */
    let classicYield = 0;
    for (let sd = 1; sd <= 6; sd++) { const q = MR0.createGame(); q.start(sd, true); let n = 0; while (q.mode === 'running' && n < 120 * 60) { q.step(); n++; if (q.yielding || q.inZone) classicYield++; } }
    check(G, 'Classic Rush (no config) never enters a yield zone', classicYield === 0);
  }
  {
    /* people on foot have no hitbox: they are never entities */
    const types = {}, kinds = {};
    for (const id of PHASE3) for (const v of D.VEHICLE_ORDER) {
      if (!D.allows(id, v)) continue;
      for (const sd of [3, 9]) { const g = MR0.createGame(); g.start(sd, true, D.runConfig(id, v, sd)); const t = trace(g); Object.assign(types, t.types); Object.assign(kinds, t.kinds); }
    }
    const gsrc = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
    check(G, 'people on foot have no hitbox: the only sim entities are stage, pothole, boda (cruiser, weaver, loader, cycle, car), askari and repair; no herder, child, crowd, animal or cart entity exists, and js/game.js has no such type',
      Object.keys(types).every((k) => ['stage', 'pothole', 'boda', 'askari', 'repair'].includes(k)) && Object.keys(kinds).every((k) => ['cruiser', 'weaver', 'loader', 'cycle', 'car'].includes(k)) &&
      !/type:\s*'(person|herder|child|animal|cart|crowd|herd)'/.test(gsrc), { types: Object.keys(types), kinds: Object.keys(kinds) });
  }

  /* ===== static: no typographic dashes and no network or assets in the phase 3 files ===== */
  {
    const files = ['js/data.js', 'js/progress.js', 'js/main.js', 'js/art.js', 'js/render.js', 'js/audio.js', 'js/game.js', 'index.html', 'css/style.css',
      'tests/career3-node.cjs', 'tests/career3-browser.cjs', 'EVAL-PHASE-3.md'];
    const dash = [], net = [];
    for (const f of files) {
      const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
      if (/[\u2014\u2013]/.test(src)) dash.push(f);
      if (f.startsWith('js/') && /https?:\/\/|\/\/cdn|@import|fetch\(|XMLHttpRequest|WebSocket|<img|<audio|<video|url\(|new Image\(|\bimport\s|require\(/i.test(src)) net.push(f);
    }
    check(G, 'phase 3 files: no em or en dashes in sources, tests and EVAL; no network, modules, images or audio files in the scripts', dash.length === 0 && net.length === 0, { dash, net });
  }

  /* ===== Must-Pass 7: hitboxes and the balance probe ===== */
  {
    const g = MR0.createGame();
    const bad = [];
    for (const vid of ['mpv', 'van', 'car', 'tuk']) {
      const cfg = MR0.buildRunConfig(D.runConfig(D.ROUTE_ORDER.find((r) => D.allows(r, vid)), vid, 1));
      const v = D.VEHICLES[vid];
      if (cfg.pHalfW !== v.halfW || cfg.pLen !== v.len || cfg.laneRate !== v.laneRate || cfg.comboCap !== v.comboCap) bad.push(vid + ' config');
      g.start(1, false, cfg);
      const geo = g.geom, obs = [{ type: 'pothole', lane: 2 }, { type: 'askari', lane: 2, span: 2 }, { type: 'boda', kind: 'cruiser', x: 2, lane: 2 }, { type: 'boda', kind: 'loader', x: 2, lane: 2 },
        { type: 'boda', kind: 'cycle', x: 2, lane: 2 }, { type: 'boda', kind: 'car', x: 2, lane: 2 }];
      for (const e of obs) {
        const hit = (px, d) => Math.abs(px - geo.entX(e)) < geo.halfW(e) + cfg.pHalfW - 0.08 && Math.abs(d) < (geo.lenOf(e) + cfg.pLen) / 2 - 0.12;
        /* settled one lane over (the askari's two lanes are 2 and 3, so test lanes 1 and 4 for it) */
        const side = e.type === 'askari' ? [1, 4] : [1, 3];
        if (side.some((px) => hit(px, 0))) bad.push(vid + ' hits ' + (e.kind || e.type) + ' in the next lane');
        if (!hit(2, 0) && !(e.type === 'askari' && hit(2.5, 0))) bad.push(vid + ' misses ' + (e.kind || e.type) + ' in its own lane');
      }
    }
    check(G, 'hitboxes: the MPV (halfW 0.28, len 1.4) and the van (0.30, 1.5) use the plan sizes; settled in a lane each clears a pothole, a kanjo boom, a boda, a cyclist and a private car in the next lane, and meets them in its own lane (tuk tuk and car too)', bad.length === 0, bad);
  }
  {
    const rows = balanceProbe(MR0, D, 12);
    const timeouts = rows.filter((r) => r.timeouts > 0);
    const allPairs = rows.length === 20;
    check(G, 'balance probe: every vehicle the plan allows on every phase 3 route (20 pairs, 12 autopilot seeds each) drives to a terminus or a crash, never a timeout; completion and cash recorded',
      allPairs && timeouts.length === 0 && rows.every((r) => r.done + r.crash === r.n), rows.map((r) => r.route + '/' + r.vehicle + ' ' + r.donePct + '% KSh ' + r.cash).join('; '));
  }
}

/* Balance probe: autopilot (no lapses) on every allowed route and vehicle pair. cash = banked per trip (fare, plus the
   trip bonus on arrival), the same sum progress.js banks. Plan numbers unchanged; the probe only records. */
function balanceProbe(MR, D, nSeeds) {
  const rows = [];
  for (const id of D.ROUTE_ORDER) for (const vid of D.VEHICLE_ORDER) {
    if (!D.allows(id, vid)) continue;
    const r = D.ROUTES[id], v = D.VEHICLES[vid];
    let done = 0, crash = 0, timeouts = 0, cash = 0, secs = 0, zoneSecs = 0, cyc = 0, cars = 0;
    for (let sd = 1; sd <= nSeeds; sd++) {
      const g = MR.createGame(); g.start(sd * 7919, true, D.runConfig(id, vid, sd * 7919));
      let n = 0, z = 0;
      while (g.mode === 'running' && n < 120 * 400) { g.step(); n++; if (g.yielding) z++; }
      if (g.mode === 'running') timeouts++;
      else if (g.endReason === 'terminus') { done++; cash += g.score + D.tripBonus(r, v); }
      else { crash++; cash += g.score; }
      secs += g.time; zoneSecs += z / 120; cyc += g.cycleHits; cars += g.carHits;
    }
    rows.push({ route: id, vehicle: vid, n: nSeeds, done, crash, timeouts, donePct: Math.round(100 * done / nSeeds), cash: Math.round(cash / nSeeds),
      perMin: Math.round(cash / (secs / 60)), secs: Math.round(secs / nSeeds), zoneSecs: Math.round(10 * zoneSecs / nSeeds) / 10, cycleHits: cyc, carHits: cars });
  }
  return rows;
}

module.exports = { runChecks, balanceProbe, boot };
if (require.main === module) {
  let pass = 0, fail = 0;
  runChecks((group, name, ok, detail) => {
    if (ok) pass++; else fail++;
    console.log((ok ? '  PASS ' : '  FAIL ') + '[' + group + '] ' + name + (ok || detail === undefined ? '' : '  -> ' + JSON.stringify(detail).slice(0, 1500)));
  });
  if (process.argv.includes('--probe')) { const MR = boot(); console.table(balanceProbe(MR, MR.Data, 30)); }
  console.log('\n' + pass + '/' + (pass + fail) + ' phase 3 Node checks passed.');
  process.exit(fail ? 1 : 0);
}
