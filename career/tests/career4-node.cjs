#!/usr/bin/env node
/* Matatu Rush: phase 4 Career checks in Node (no browser). Kanjo, permits and impound (GAME-SYSTEM 4.3, 6.1 to 6.10,
   12.2 to 12.6): checkpoints as inspections, the four offences and their gains, the catch roll on its own stream, the
   clamp, fines with the size and location factors, the wallet floor, the receipt record, impound and release, hub stage
   permits, class endorsements, and the save rules around all of them.
   Phase 4 follow-up (Ian, 11 November 2026): the Taxi rename (id car) and the six-class vehicle ladder, with the
   minibus and bus as non-playable reference rows (D.LADDER_LATER) that are never sold or started.

   The plan numbers are compared with the planning data itself (read only):
   /workspace/matatu-rush-plan/sim/design.cjs (override with MR_PLAN_DESIGN). Nothing outside this repo is written.

   Run alone:  node tests/career4-node.cjs        (also run as section 0d of node tests/run-tests.cjs) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILES = ['js/core.js', 'js/game.js', 'js/data.js', 'js/progress.js'];
const SRC = FILES.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
const KEY = 'matatuRush.save', BAK = 'matatuRush.save.bak';
const DESIGN = process.env.MR_PLAN_DESIGN || '/workspace/matatu-rush-plan/sim/design.cjs';
const ROUTES = ['h1a', 'h1b', 'x12', 'h2a', 'h2b', 'x23', 'h3a', 'h3b'];
const OFF = ['overload', 'offstage', 'pirate', 'oversize'];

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
const t = (lic, trips, extra) => Object.assign({ lic, trips, runs: trips, best: 0 }, extra || {});
/* FNV-1a over the event log, the same idea as the phase 1 goldens */
function hashLog(log) {
  let h = 2166136261;
  const s = JSON.stringify(log);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16);
}
function runTrip(MR, route, veh, seed, plan, ap, maxSec) {
  const D = MR.Data, g = MR.createGame();
  g.start(seed, ap !== false, D.runConfig(route, veh, seed, plan));
  let n = 0, clampStepSeen = null;
  while (g.mode === 'running' && n < 120 * (maxSec || 400)) {
    const seen = g.kanjoSeen;
    g.step(); n++;
    if (g.endReason === 'clamped' && clampStepSeen === null) clampStepSeen = g.kanjoSeen > seen;
  }
  return { g, log: g.log, end: g.endReason, dist: g.dist, seen: g.kanjoSeen, score: g.score, clampAtCheckpoint: clampStepSeen };
}
/* a bank request the way main.js builds it */
function B(D, route, vehicle, seed, ctx, over) {
  const plan = D.tripPlan(route, vehicle, seed, ctx);
  return Object.assign({ autopilot: false, route, vehicle, endReason: 'terminus', score: 500, dist: 600, pickups: 5, passengers: 10, nearMiss: 0, smashed: 0, hits: 0,
    bestCombo: 3, seed, overload: !!ctx.overload, offstage: !!ctx.offstage, offences: plan.offences, checkpoints: 2 }, over || {});
}
/* the first seed whose inspection roll for this route and offence count hits (and one that does not) */
function seedWhere(D, route, n, hit) { for (let s = 1; s < 5000; s++) { const i = D.inspection(route, s, n); if ((i.at > 0) === hit) return s; } return -1; }

function runChecks(check) {
  const G = 'phase4';
  let DSN = null;
  try { DSN = require(DESIGN); } catch (e) { DSN = null; }
  const MR0 = boot(), D = MR0.Data;

  /* ===== Must-Pass 1 and 10: version, scope ===== */
  /* phase 5 raised the version to 1.4.0 and kept the phase 4 scope of places and classes; phase 6 raised it to 1.5.0, phase 7 to 1.6.0, phase 8 to 1.7.0 (phase 8 edit: the version string only, 1.6.0 to 1.7.0), phase 9 to 1.8.0 (phase 9 edit: the version string only, 1.7.0 to 1.8.0) */
  check(G, 'MR.VERSION is 1.8.0, schema still 1; still hubs H1 to H3, routes h1a to h3b and tuk, car, mpv, van only (no Nairobi, x34, minibus or bus)',
    /* revision 8.4 R3 edit: 1.8.0 to 1.9.0 (version bump pairs with the ?v=1.9.0 cache-busting query in index.html) */
    MR0.VERSION === '1.9.0' && MR0.Progress.SCHEMA_V === 1 && D.HUB_ORDER.join() === 'H1,H2,H3' && D.ROUTE_ORDER.join() === ROUTES.join() &&
    D.VEHICLE_ORDER.join() === 'tuk,car,mpv,van' && !D.ROUTES.x34 && !D.VEHICLES.minibus && !D.VEHICLES.bus && !D.HUBS.H4);
  {
    const P = MR0.Progress;
    /* phase 5 adds Respect, gates, parts, crew and weather to the progress API by design; the officer rule stands */
    check(G, 'nothing in the progress API pays an officer (no bribe, sort, tip or chai path), and the permit, endorsement and release paths exist',
      !Object.keys(P).some((k) => /bribe|officer|sort|tip|chai/i.test(k)) &&
      ['permitCard', 'buyPermit', 'endorseCard', 'buyEndorse', 'payRelease', 'lastReceipt'].every((k) => typeof P[k] === 'function'), Object.keys(P));
  }

  /* ===== Must-Pass 7: plan numbers, never retuned ===== */
  if (!DSN) check(G, 'plan file readable for the number checks (' + DESIGN + ')', false, 'missing');
  else {
    const bad = [];
    const K = D.KANJO, PK = DSN.KANJO;
    if (JSON.stringify(K.catchTrip) !== JSON.stringify(PK.catchTrip)) bad.push('catchTrip');
    for (const o of OFF) {
      const a = K.offences[o], b = PK.offences[o];
      if (a.fineS !== b.fineS || a.dent !== b.dent || a.impound !== b.impound || a.fareMult !== b.fareMult || a.laneMult !== b.laneMult || a.stageMult !== b.stageMult) bad.push('offence ' + o);
    }
    if (JSON.stringify(K.sizeMult) !== JSON.stringify(PK.sizeMult)) bad.push('sizeMult');
    if (JSON.stringify(K.locMult) !== JSON.stringify(PK.locMult)) bad.push('locMult');
    if (K.IMPOUND_TRIPS !== PK.IMPOUND_TRIPS || K.DENT_CAP !== PK.DENT_CAP || K.STAGE_PERMIT_MULT !== PK.STAGE_PERMIT_MULT || K.ENDORSE_PCT !== PK.ENDORSE_PCT) bad.push('constants');
    for (const v of D.VEHICLE_ORDER) if (D.VEHICLES[v].release !== DSN.vehicle(v).release) bad.push('release ' + v);
    for (const h of D.HUB_ORDER) if (D.HUBS[h].stagePermit !== DSN.HUBS.find((x) => x.id === h).stagePermit) bad.push('permit ' + h);
    for (const id of ROUTES) {
      const r = D.ROUTES[id], br = DSN.route(id), nc = DSN.nextClass(br);
      if (r.tier !== br.tier || r.wAsk !== br.wAsk || r.price !== br.permit) bad.push('route ' + id);
      if (D.locOf(r) !== DSN.locOf(br)) bad.push('loc ' + id);
      if (D.endorsePrice(r) !== DSN.endorsePrice(br)) bad.push('endorse ' + id);
      if ((nc ? nc.id : null) !== D.nextClass(r)) bad.push('next ' + id);
      for (let n = 1; n <= 4; n++) if (Math.abs(D.catchP(r, n) - DSN.catchP(br, n)) > 1e-12) bad.push('catchP ' + id + n);
      for (const v of D.VEHICLE_ORDER) for (const o of OFF) if (D.fine(o, r, D.VEHICLES[v]) !== DSN.fine(o, br, DSN.vehicle(v))) bad.push('fine ' + id + '/' + v + '/' + o);
    }
    check(G, 'no retuning: catch chances, fine multiples, dents, impound rule, size and location factors, release fees, stage permit prices, endorsement prices, kanjo tiers and checkpoint weights equal sim/design.cjs; every fine for every route, vehicle and offence equals the plan fine()',
      bad.length === 0, bad);
    check(G, 'the plan\'s published examples: tuk tuk on h1b overloading KSh 1,755; taxi on h3a overloading KSh 5,435 and too big KSh 2,965; MPV on h1b overloading KSh 5,350; van on x23 overloading KSh 11,000 and wrong stage KSh 9,000; stage permits 3,000 / 8,000 / 20,000; release 1,000 / 2,500 / 6,000',
      D.fine('overload', D.ROUTES.h1b, D.VEHICLES.tuk) === 1755 && D.fine('overload', D.ROUTES.h3a, D.VEHICLES.car) === 5435 && D.fine('oversize', D.ROUTES.h3a, D.VEHICLES.car) === 2965 &&
      D.fine('overload', D.ROUTES.h1b, D.VEHICLES.mpv) === 5350 && D.fine('overload', D.ROUTES.x23, D.VEHICLES.van) === 11000 && D.fine('offstage', D.ROUTES.x23, D.VEHICLES.van) === 9000 &&
      D.HUBS.H1.stagePermit === 3000 && D.HUBS.H2.stagePermit === 8000 && D.HUBS.H3.stagePermit === 20000 && D.VEHICLES.car.release === 1000 && D.VEHICLES.mpv.release === 2500 && D.VEHICLES.van.release === 6000);
    /* the inspection roll: the planning harness formula, seed by seed */
    const rb = [];
    for (const id of ROUTES) for (let n = 1; n <= 4; n++) for (let s = 1; s <= 400; s++) {
      const p = DSN.catchP(DSN.route(id), n);
      let at = 0;
      if (p > 0) { const r3 = MR0.mulberry32((s ^ 0x51ed270b ^ DSN.salt(id)) >>> 0); if (r3() < p) at = DSN.tripLen(DSN.route(id)) * (0.15 + 0.75 * r3()); }
      if (D.inspection(id, s, n).at !== at) rb.push(id + '/' + n + '/' + s);
    }
    check(G, 'the inspection roll is the planning harness roll on its own stream (seed ^ 0x51ed270b ^ salt(route)), for every route, 1 to 4 offences and 400 seeds', rb.length === 0, rb.slice(0, 5));
    /* the run config gains equal the plan config */
    const cb = [];
    for (const id of ROUTES) for (const v of D.VEHICLE_ORDER) {
      if (!D.drivable(id, v) || D.ROUTES[id].tier < 1) continue;
      for (const ov of [false, true]) {
        const c = D.runConfig(id, v, 1, D.tripPlan(id, v, 1, { licensed: true, endorsed: true, overload: ov }));
        const pc = DSN.config(DSN.route(id), DSN.vehicle(v), {}, {}, { overload: ov });
        if (c.baseFare !== pc.BASE_FARE || Math.abs(c.laneRate - pc.LANE_RATE) > 1e-9 || c.weights.askari !== pc.W_ASK || c.askariFine !== 0) cb.push(id + '/' + v + '/' + ov);
      }
      const ro = D.runConfig(id, v, 1, D.tripPlan(id, v, 1, { licensed: true, endorsed: true, offstage: true })), rp = D.runConfig(id, v, 1, D.tripPlan(id, v, 1, { licensed: true, endorsed: true, permit: true }));
      if (ro.weights.stage !== DSN.config(DSN.route(id), DSN.vehicle(v), {}, {}, { offstage: true }).W_STAGE || rp.weights.stage !== 1.3) cb.push('stage ' + id + '/' + v);
    }
    check(G, 'gains wired as in the plan config: overloading stage fare x1.25 (rounded) and lane change rate x0.88, roadside pickups and a stage permit stage weight x1.3, checkpoint weight wAsk, boom fine 0', cb.length === 0, cb);
  }

  /* ===== Must-Pass 2: inspections, compliant replay ===== */
  {
    const bad = [], h1a = [];
    for (const id of ROUTES) for (const v of D.VEHICLE_ORDER) {
      if (!D.allows(id, v)) continue;
      for (const seed of [1, 2, 3]) {
        const plan = D.tripPlan(id, v, seed, { licensed: true });
        const cfgOn = D.runConfig(id, v, seed, plan);
        const cfgOff = JSON.parse(JSON.stringify(cfgOn)); delete cfgOff.catchAt;   /* the same trip with no inspection hook at all */
        const a = MR0.createGame(); a.start(seed, true, cfgOn); while (a.mode === 'running' && a.tick < 120 * 300) a.step();
        const b = MR0.createGame(); b.start(seed, true, cfgOff); while (b.mode === 'running' && b.tick < 120 * 300) b.step();
        if (!plan.compliant || plan.catchAt !== 0 || hashLog(a.log) !== hashLog(b.log) || a.endReason === 'clamped') bad.push(id + '/' + v + '/' + seed);
        if (id === 'h1a' && cfgOn.weights.askari !== 0) h1a.push(v);
      }
    }
    check(G, 'compliant runs replay identically with the feature on: for every licensed pair and 3 seeds, the trip with the inspection hook wired (catchAt from the plan) has the same event log hash as the same trip without it, and is never clamped',
      bad.length === 0, bad);
    check(G, 'checkpoint density uses the plan wAsk on every route (the village loop is 0), and the boom never fines in Career (askariFine 0)',
      h1a.length === 0 && ROUTES.every((id) => D.allows(id, D.ROUTES[id].allow[0]) && D.runConfig(id, D.ROUTES[id].allow[0], 1).weights.askari === D.ROUTES[id].wAsk && D.runConfig(id, D.ROUTES[id].allow[0], 1).askariFine === 0));
    /* a boom hit in Career: a heart and no fine */
    let boom = null;
    for (let s = 1; s <= 30 && !boom; s++) {
      const g = MR0.createGame(); g.start(s, false, D.runConfig('h2a', 'car', s));
      let n = 0;
      while (g.mode === 'running' && n < 120 * 120) {
        const a = g.ents.find((e) => e.type === 'askari' && e.d > 0.5 && e.d < 4);
        if (a && g.lane !== a.lane) g.input(g.lane < a.lane ? 'right' : 'left', 'keyboard');
        const before = g.score, hb = g.health, seq = g.seq;
        g.step(); n++;
        const hit = g.log.filter((e) => e.i > seq && e.type === 'hit' && e.kind === 'askari')[0];
        if (hit) { boom = { fine: hit.fine, health: hit.health, before: hb, lost: before - g.score }; break; }
      }
    }
    check(G, 'Career: driving into the kanjo boom on a town route costs a heart and no fine (fine 0, the fare is not reduced)', !!boom && boom.fine === 0 && boom.health === boom.before - 1 && boom.lost <= 0, boom);
    /* same seed, same inspection outcome */
    const ctx = { licensed: true, overload: true };
    const s5 = runTrip(MR0, 'h1b', 'tuk', 5, D.tripPlan('h1b', 'tuk', 5, ctx)), s5b = runTrip(MR0, 'h1b', 'tuk', 5, D.tripPlan('h1b', 'tuk', 5, ctx)), s1 = runTrip(MR0, 'h1b', 'tuk', 1, D.tripPlan('h1b', 'tuk', 1, ctx));
    check(G, 'same seed, same inspection: the written overload pair (tuk tuk on h1b, autopilot) gives seed 5 clamped and seed 1 waved through to the terminus, and seed 5 replays to the same event log',
      s5.end === 'clamped' && s5b.end === 'clamped' && hashLog(s5.log) === hashLog(s5b.log) && s1.end === 'terminus' && s1.seen >= 1, { s5: s5.end, s1: s1.end, seen1: s1.seen });
  }

  /* ===== Must-Pass 3: offences, catch, clamp ===== */
  {
    const P = boot().Progress;
    P.load();
    const all = { licensed: false, endorsed: false, permit: false, overload: true, offstage: true };
    check(G, 'the village loop offers no offence: with every toggle on and no licence the offence list is empty, the catch chance is 0, there is no class above its licence, no endorsement and no unlicensed start',
      D.offences('h1a', 'car', all).length === 0 && D.tripPlan('h1a', 'car', 3, all).p === 0 && D.nextClass(D.ROUTES.h1a) === null &&
      P.endorseCard('h1a').state === 'none' && !P.pirateOk('h1a') && D.runConfig('h1a', 'tuk', 1, D.tripPlan('h1a', 'tuk', 1, all)).weights.stage === 1 &&
      D.runConfig('h1a', 'tuk', 1, D.tripPlan('h1a', 'tuk', 1, all)).baseFare === D.stageFare(D.ROUTES.h1a, D.VEHICLES.tuk));
    P.load(); P.setRisk('overload', true); P.setRisk('roadside', true);
    const c = P.current();
    check(G, 'village loop in the progress API: the overload and roadside toggles have no effect there (current().overload and .offstage false, plan compliant)', c.route === 'h1a' && !c.overload && !c.offstage && P.plan(1).compliant);
    /* the four offences, each by its own trigger */
    const o1 = D.offences('h1b', 'tuk', { licensed: true, overload: true }), o2 = D.offences('h1b', 'tuk', { licensed: true, offstage: true }),
      o2p = D.offences('h1b', 'tuk', { licensed: true, offstage: true, permit: true }), o3 = D.offences('h1b', 'car', { licensed: false }),
      o4 = D.offences('h2a', 'van', { licensed: true }), o4e = D.offences('h2a', 'van', { licensed: true, endorsed: true }), o5 = D.offences('h2a', 'mpv', { licensed: true });
    check(G, 'the four triggers: overload toggle, roadside pickups without the hub permit (none with it), no route licence, the one class above the licence (none with the endorsement); a compliant crew has none',
      o1.join() === 'overload' && o2.join() === 'offstage' && o2p.length === 0 && o3.join() === 'pirate' && o4.join() === 'oversize' && o4e.length === 0 && o5.length === 0);
    check(G, 'oversize is offered only for the class right above the licence and only where it exists in this build: the van on h1b, x12, h2a and h2b; nothing on h1a, x23, h3a, h3b (the minibus is phase 6)',
      ROUTES.filter((id) => D.nextPlayable(D.ROUTES[id])).join() === 'h1b,x12,h2a,h2b' && D.VEHICLE_ORDER.every((v) => !D.isOversize('h1a', v)) && !D.isOversize('h1b', 'car') && !D.isOversize('x12', 'tuk'));
    /* compounding: measured over seeds */
    const share = (id, n) => { let k = 0; for (let s = 1; s <= 6000; s++) if (D.inspection(id, s, n).at > 0) k++; return k / 6000; };
    const m = { h1b1: share('h1b', 1), h1b2: share('h1b', 2), h2a1: share('h2a', 1), h2a3: share('h2a', 3) };
    check(G, 'catch chance per trip: 15% with one offence on a market-town route, 1 - 0.85^2 = 27.75% with two, 25% on a county-town route, 1 - 0.75^3 = 57.8% with three (6,000 seeds each, within 2 points)',
      Math.abs(m.h1b1 - 0.15) < 0.02 && Math.abs(m.h1b2 - 0.2775) < 0.02 && Math.abs(m.h2a1 - 0.25) < 0.02 && Math.abs(m.h2a3 - 0.578) < 0.02 &&
      Math.abs(D.catchP(D.ROUTES.h1b, 2) - 0.2775) < 1e-9, m);
    /* clamps: point between 15% and 90%, at the first checkpoint after it, never with catchAt 0 */
    const cl = [];
    let clamps = 0, missed = 0;
    for (let s = 1; s <= 60; s++) for (const [id, v] of [['h2a', 'mpv'], ['x23', 'van'], ['h1b', 'car']]) {
      const plan = D.tripPlan(id, v, s, { licensed: true, overload: true, offstage: true });
      const r = runTrip(MR0, id, v, s, plan);
      const len = D.tripLen(D.ROUTES[id]);
      if (plan.catchAt > 0 && (plan.catchAt < 0.15 * len - 1e-9 || plan.catchAt > 0.9 * len + 1e-9)) cl.push('point ' + id + s);
      if (r.end === 'clamped') {
        clamps++;
        if (!(plan.catchAt > 0) || r.dist < plan.catchAt || !r.clampAtCheckpoint || r.g.score > r.score) cl.push('clamp ' + id + s);
      } else if (plan.catchAt > 0) missed++;
    }
    check(G, 'a catch ends the trip with endReason "clamped" at the first checkpoint passed after the inspection point (15% to 90% of the trip), never before it and never without an inspection waiting (' + clamps + ' clamps in 180 risky autopilot trips)',
      cl.length === 0 && clamps > 10, { cl, clamps, missed });
  }

  /* ===== Must-Pass 4 and 5: the banks, one write each ===== */
  {
    const base = { v: 1, rev: 5, cash: 50000, vehicles: { car: {}, mpv: {}, van: {} }, hubs: { H1: {}, H2: {} },
      routes: { h1a: t(1, 9), h1b: t(1, 3), x12: t(1, 1), h2a: t(1, 3), x23: t(1, 1) }, sel: { route: 'h1b', vehicle: 'car' } };
    const fresh = (over) => { const st = mkStorage({ [KEY]: JSON.stringify(Object.assign({}, base, over || {})) }); const MR = boot(st); MR.Progress.load(); st.reset(); return { st, MR, P: MR.Progress, D: MR.Data }; };

    /* compliant terminus */
    {
      const { st, P } = fresh();
      const r = P.bankRun(B(D, 'h1b', 'car', 1, { licensed: true }, { checkpoints: 3 }));
      const s = P.get();
      check(G, 'compliant trip at the terminus: one write; fare plus trip bonus, trip credit, 3 inspections counted, clean streak up, no fine, no dent, no receipt',
        r.ok && st.count(KEY) === 1 && s.cash === 50000 + 500 + D.tripBonus(D.ROUTES.h1b, D.VEHICLES.car) && s.routes.h1b.trips === 4 && s.kanjo.inspections === 3 &&
        s.kanjo.cleanStreak === 1 && s.kanjo.caught === 0 && s.respect.dent === 0 && s.kanjo.last === null && !r.receipt, { r, k: s.kanjo });
    }
    /* overload clamped */
    {
      const { st, P } = fresh();
      const seed = seedWhere(D, 'h1b', 1, true), ctx = { licensed: true, overload: true }, plan = D.tripPlan('h1b', 'car', seed, ctx);
      const r = P.bankRun(B(D, 'h1b', 'car', seed, ctx, { endReason: 'clamped', score: 700, dist: Math.ceil(plan.catchAt) + 10, checkpoints: 2 }));
      const s = P.get(), fine = D.fine('overload', D.ROUTES.h1b, D.VEHICLES.car);
      check(G, 'overloading caught: one write; the fare so far is banked and the fine (KSh ' + fine + ', rural x0.95) charged together; no trip bonus, no trip credit; caught, clamp and fine counted; dent +8 stored; kanjo.last holds the receipt; no impound',
        r.ok && r.clamped && st.count(KEY) === 1 && s.cash === 50000 + 700 - fine && r.bonus === 0 && s.routes.h1b.trips === 3 && s.routes.h1b.runs === 4 &&
        s.kanjo.caught === 1 && s.kanjo.clamps === 1 && s.kanjo.fines === 1 && s.kanjo.cleanStreak === 0 && s.respect.dent === 8 && s.vehicles.car.impound === 0 &&
        s.kanjo.last && s.kanjo.last.offences.join() === 'overload' && s.kanjo.last.fine === fine && s.kanjo.last.paid === fine && s.kanjo.last.fare === 700 && s.kanjo.last.impound === 0 &&
        s.sel.overload === 1, { r, s: s.kanjo, cash: s.cash });
    }
    /* wrong stage, two offences, wallet floor */
    {
      const { st, P } = fresh({ cash: 300 });
      const ctx = { licensed: true, overload: true, offstage: true }, seed = seedWhere(D, 'x12', 2, true), plan = D.tripPlan('x12', 'mpv', seed, ctx);
      const r = P.bankRun(B(D, 'x12', 'mpv', seed, ctx, { endReason: 'clamped', score: 900, dist: 600 }));
      const s = P.get(), listed = D.fine('overload', D.ROUTES.x12, D.VEHICLES.mpv) + D.fine('offstage', D.ROUTES.x12, D.VEHICLES.mpv);
      check(G, 'two offences caught with a thin wallet: the listed fine (KSh ' + listed + ') is on the receipt, the wallet goes to KSh 0 (300 + 900 fare paid), never below, no debt carried; one write',
        r.ok && st.count(KEY) === 1 && s.cash === 0 && s.kanjo.last.fine === listed && s.kanjo.last.paid === 1200 && s.kanjo.last.offences.join() === 'overload,offstage' &&
        s.kanjo.fines === 2 && s.respect.dent === 12 && plan.fineTotal === listed && s.vehicles.mpv.impound === 0, { r, last: s.kanjo.last, cash: s.cash });
    }
    /* pirate caught: impound, no licence granted; tuk tuk never impounded */
    {
      const { st, P } = fresh({ routes: Object.assign({}, base.routes, { h2a: t(0, 0), h2b: undefined }), cash: 20000 });
      const can = P.pirateOk('h2a') && P.canStart('h2a', 'car').ok && !P.canDrive('h2a', 'car').ok;
      const ctx = { licensed: false }, seed = seedWhere(D, 'h2a', 1, true);
      const r = P.bankRun(B(D, 'h2a', 'car', seed, ctx, { endReason: 'clamped', score: 400, dist: 600 }));
      const s = P.get(), fine = D.fine('pirate', D.ROUTES.h2a, D.VEHICLES.car);
      check(G, 'no route licence (h2a, requirements met, not bought): offered as a risk (canStart yes, canDrive no); caught means one write with fine KSh ' + fine + ' (town x1.00), the car impounded for 3 trips, release KSh 1,000 on the receipt, the licence still not owned, no trip credit, dent +12',
        can && r.ok && st.count(KEY) === 1 && s.cash === 20000 + 400 - fine && s.vehicles.car.impound === 3 && s.kanjo.impounds === 1 && s.kanjo.last.release === 1000 &&
        s.kanjo.last.impound === 3 && s.routes.h2a.lic === 0 && s.routes.h2a.trips === 0 && s.respect.dent === 12, { r, s: s.kanjo, car: s.vehicles.car });
      const { P: P2 } = fresh({ routes: Object.assign({}, base.routes, { h2a: t(0, 0) }) });
      const seed2 = seedWhere(D, 'h2a', 1, true);
      const r2 = P2.bankRun(B(D, 'h2a', 'tuk', seed2, ctx, { endReason: 'clamped', score: 100, dist: 600 }));
      check(G, 'the starter tuk tuk is never impounded: caught without a licence it is fined, but impound stays 0 and the receipt shows no hold or release fee',
        r2.ok && P2.get().vehicles.tuk.impound === 0 && P2.get().kanjo.last.impound === 0 && P2.get().kanjo.last.release === 0 && D.tripPlan('h2a', 'tuk', seed2, ctx).impound === false, r2);
      /* sanitize: a tuk tuk impound in an edited save is forced to 0 */
      const { P: P3 } = fresh({ vehicles: { tuk: { impound: 3 }, car: { impound: 7 } } });
      check(G, 'sanitize: the tuk tuk impound is forced to 0 and any impound is clamped to 3', P3.get().vehicles.tuk.impound === 0 && P3.get().vehicles.car.impound === 3);
    }
    /* oversize caught; endorsed is legal */
    {
      const { st, P } = fresh();
      P.chooseRoute('h2a');
      const refused = P.choose('van').vehicle !== 'van';
      const picked = P.choose('van', true);
      const ctx = { licensed: true }, seed = seedWhere(D, 'h2a', 1, true);
      const r = P.bankRun(B(D, 'h2a', 'van', seed, ctx, { endReason: 'clamped', score: 600, dist: 600 }));
      const s = P.get(), fine = D.fine('oversize', D.ROUTES.h2a, D.VEHICLES.van);
      check(G, 'vehicle too big (the van on h2a): never picked by accident, offered as a labelled risk pick; caught means one write with fine KSh ' + fine + ' and the van held for 3 trips (release KSh 6,000)',
        refused && picked.vehicle === 'van' && picked.oversize && r.ok && st.count(KEY) === 1 && s.cash === 50000 + 600 - fine && s.vehicles.van.impound === 3 && s.kanjo.last.release === 6000, { picked, r });
    }
    /* undeclared risks and invalid clamps are refused */
    {
      const { st, P } = fresh({ routes: Object.assign({}, base.routes, { h2a: t(0, 0) }) });
      const sNo = seedWhere(D, 'h1b', 1, false), sYes = seedWhere(D, 'h1b', 1, true);
      const a = P.bankRun(B(D, 'h1b', 'car', 1, { licensed: true }, { endReason: 'clamped' }));              /* compliant: never penalised */
      const b = P.bankRun(B(D, 'h1b', 'car', sNo, { licensed: true, overload: true }, { endReason: 'clamped' })); /* the roll did not hit */
      const c = P.bankRun(Object.assign(B(D, 'h2a', 'van', 1, { licensed: false }), { offences: [] }));   /* pirate and oversize not declared */
      const d = P.bankRun(Object.assign(B(D, 'h1b', 'car', sYes, { licensed: true, overload: true }), { offences: [] })); /* toggle not declared */
      const e = P.bankRun(B(D, 'h1b', 'car', sYes, { licensed: true, overload: true }, { endReason: 'clamped', dist: 10 })); /* before the inspection point */
      check(G, 'a clamp is refused for a compliant crew, for a seed whose roll did not hit, and before the inspection point; a risk that was not declared at the start never banks; nothing is written',
        !a.ok && !b.ok && !c.ok && !d.ok && !e.ok && st.sets.length === 0, [a.reason, b.reason, c.reason, d.reason, e.reason]);
    }
    /* pirate terminus: fare, no credit, no hub */
    {
      const { st, P } = fresh({ routes: { h1a: t(1, 9), h1b: t(1, 3), x12: t(0, 0) }, hubs: { H1: {} }, cash: 0 });
      const ok = P.pirateOk('x12');
      const r = P.bankRun(B(D, 'x12', 'car', seedWhere(D, 'x12', 1, false), { licensed: false }));
      const s = P.get();
      check(G, 'an unlicensed trip that is not caught earns the fare and the trip bonus but no trip credit, and an unlicensed link trip never reaches the next hub (hub reached stays derived from licensed link trips)',
        /* phase 5: the trip bonus carries this trip's time of day (the night premium), from the same seed */
        ok && r.ok && st.count(KEY) === 1 && s.cash === 500 + D.tripBonus(D.ROUTES.x12, D.VEHICLES.car, { tod: r.cond.light }) && s.routes.x12.trips === 0 && s.routes.x12.runs === 1 && !P.reached('H2') && !r.arrived && s.kanjo.cleanStreak === 0, { r, x12: s.routes.x12 });
    }
    /* impound countdown and release */
    {
      const { st, P } = fresh({ vehicles: { car: {}, mpv: {}, van: { impound: 3 } }, sel: { route: 'x23', vehicle: 'van' } });
      const c0 = P.current();
      const blocked = !P.canStart('x23', 'van').ok && !P.canDrive('x23', 'van').ok && c0.vehicle === 'mpv';
      const nb = P.bankRun(B(D, 'x23', 'van', 1, { licensed: true }));
      P.bankRun(B(D, 'x23', 'mpv', 1, { licensed: true }, { endReason: 'crash' }));
      const afterCrash = P.get().vehicles.van.impound;
      P.bankRun(B(D, 'x23', 'mpv', 1, { licensed: true }));
      const after1 = P.get().vehicles.van.impound;
      const card = P.vehicleCard('van');
      check(G, 'an impounded vehicle cannot start or bank a trip and is never picked for the next trip; a crash does not count; each completed trip in another vehicle takes one trip off (3 to 2); Base card shows "Impounded" with the counter and the release fee',
        blocked && !nb.ok && nb.reason === 'impounded' && afterCrash === 3 && after1 === 2 && card.state === 'owned' && card.badge === 'Impounded' && card.impound === 2 && card.release === 6000, { c0, nb, afterCrash, after1, card });
      st.reset();
      const cash0 = P.cash();
      const rel = P.payRelease('van');
      const s = P.get();
      check(G, 'paying the release fee is one write: cash down by exactly KSh 6,000 (the fixed fee, no location factor) and the impound cleared together; then the van can start again',
        rel.ok && st.count(KEY) === 1 && s.cash === cash0 - 6000 && s.vehicles.van.impound === 0 && P.canStart('x23', 'van').ok, { rel, cash: s.cash });
      const again = P.payRelease('van');
      check(G, 'release refused for a free vehicle, and nothing written', !again.ok && again.reason === 'free' && st.count(KEY) === 1);
      const { st: st2, P: P2 } = fresh({ cash: 500, vehicles: { car: { impound: 2 } } });
      const short = P2.payRelease('car');
      check(G, 'release refused when the wallet is short (KSh 500 of 1,000): nothing written, the car stays held', !short.ok && short.reason === 'cash' && st2.sets.length === 0 && P2.get().vehicles.car.impound === 2);
      /* three completed trips free a held vehicle */
      const { P: P4 } = fresh({ vehicles: { car: { impound: 3 }, mpv: {} } });
      for (let i = 0; i < 3; i++) P4.bankRun(B(D, 'h1a', 'tuk', 1, { licensed: true }));
      check(G, 'after three completed trips in other vehicles the impounded car is free (counter 3, 2, 1, 0)', P4.get().vehicles.car.impound === 0 && P4.canStart('h1b', 'car').ok);
    }
    /* location factor: once on each fine, never on a release fee */
    {
      const lb = [];
      for (const id of ROUTES) for (const v of D.VEHICLE_ORDER) for (const o of OFF) {
        const r = D.ROUTES[id], vv = D.VEHICLES[v], loc = D.KANJO.locMult[D.locOf(r)];
        const sf = Math.round(D.stageFare(r, vv));
        if (D.fine(o, r, vv) !== D.round5(D.KANJO.offences[o].fineS * D.KANJO.sizeMult[v] * loc * sf)) lb.push('once ' + id + v + o);
        if (D.fine(o, r, vv) === D.round5(D.KANJO.offences[o].fineS * D.KANJO.sizeMult[v] * loc * loc * sf) && loc !== 1 && D.fine(o, r, vv) !== D.round5(D.KANJO.offences[o].fineS * D.KANJO.sizeMult[v] * sf)) lb.push('twice ' + id + v + o);
      }
      const rel = D.VEHICLE_ORDER.filter((v) => v !== 'tuk').every((v) => {
        const fees = ROUTES.filter((id) => D.drivable(id, v) && D.ROUTES[id].tier > 0).map((id) => D.tripPlan(id, v, 1, { licensed: false }).release);
        return fees.length && fees.every((f) => f === D.VEHICLES[v].release);
      });
      check(G, 'the location factor is applied exactly once to each fine (rural x0.95 on h1b, x12, h2b; town x1.00 elsewhere), and a release fee is the same fixed price on rural and town routes (never multiplied)',
        lb.length === 0 && rel && D.locOf(D.ROUTES.h1b) === 'rural' && D.locOf(D.ROUTES.x12) === 'rural' && D.locOf(D.ROUTES.h2b) === 'rural' && D.locOf(D.ROUTES.h2a) === 'town' && D.locOf(D.ROUTES.x23) === 'town', lb);
      const u = D.tripPlan('h1b', 'mpv', 1, { licensed: true, overload: true }), up = D.tripPlan('h1b', 'mpv', 1, { licensed: true, overload: true });
      check(G, 'the fine uses the stock stage fare: overloading (which raises the trip fare x1.25) does not change the listed fine, and the plan is the same on every call',
        u.fines.overload === D.fine('overload', D.ROUTES.h1b, D.VEHICLES.mpv) && JSON.stringify(u) === JSON.stringify(up));
    }
    /* stage permit and endorsement purchases */
    {
      const { st, P } = fresh({ cash: 12000, routes: Object.assign({}, base.routes, { x23: t(1, 0) }) });
      const lockH3 = P.permitCard('H3');
      const r = P.buyPermit('H1');
      const s = P.get();
      const after = D.offences('h1b', 'car', { licensed: true, permit: P.permit('H1'), offstage: true });
      P.chooseRoute('h1b'); P.setRisk('roadside', true);
      const cur = P.current(), pl = P.plan(3);
      check(G, 'stage permit for hub 1 (KSh 3,000): one write, cash and hubs.H1.stagePermit together, no respect field touched; Thika locked until reached; afterwards roadside pickups on hub 1 routes with kanjo are legal stops (no offence, stage weight x1.3)',
        r.ok && st.count(KEY) === 1 && s.cash === 9000 && s.hubs.H1.stagePermit === 1 && s.respect.dent === 0 && lockH3.state === 'locked' && lockH3.need === 'hub' &&
        after.length === 0 && cur.permit && !cur.offstage && pl.compliant && pl.roadside && D.runConfig('h1b', 'car', 3, pl).weights.stage === 1.3 &&
        D.runConfig('h1a', 'car', 3, D.tripPlan('h1a', 'car', 3, { licensed: true, permit: true })).weights.stage === 1, { r, cur, pl });
      st.reset();
      const twice = P.buyPermit('H1');
      check(G, 'a permit already owned cannot be bought again (nothing written)', !twice.ok && twice.reason === 'owned' && st.sets.length === 0);
      /* Codex loop 1, 11 November 2026: a later licensed trip on the same link must not wipe a bought stage permit. */
      {
        const cases = [
          { hub: 'H2', price: 8000, link: 'x12', veh: 'mpv', local: 'h2a' },
          { hub: 'H3', price: 20000, link: 'x23', veh: 'van', local: 'h3a' }
        ];
        const results = cases.map((c) => {
          const { st, P } = fresh({ cash: 50000 });
          const buy = P.buyPermit(c.hub);
          const cashAfterBuy = P.get().cash;
          st.reset();
          const bank = P.bankRun(B(D, c.link, c.veh, 1, { licensed: true }));
          const s = P.get();
          const legal = D.offences(c.local, c.veh, { licensed: true, permit: P.permit(c.hub), offstage: true });
          const P2 = boot(st).Progress; P2.load();
          st.reset();
          const again = P2.buyPermit(c.hub);
          return { c, buy, bank, s, legal, reloaded: P2.permit(c.hub), card: P2.permitCard(c.hub), again, cashAfterBuy,
            expectCash: cashAfterBuy + 500 + D.tripBonus(D.ROUTES[c.link], D.VEHICLES[c.veh], { tod: bank.cond.light }) };
        });
        check(G, 'a bought stage permit on hub 2 survives a later licensed trip on x12: still owned after the bank and a reload, roadside pickups on hub 2 routes stay legal, and a second buy is refused with no write',
          results[0].buy.ok && results[0].cashAfterBuy === 42000 && results[0].bank.ok && results[0].s.hubs.H2.stagePermit === 1 && results[0].s.cash === results[0].expectCash &&
          results[0].legal.length === 0 && results[0].reloaded && results[0].card.state === 'owned' && !results[0].again.ok && results[0].again.reason === 'owned', results[0]);
        check(G, 'a bought stage permit on hub 3 survives a later licensed trip on x23: still owned after the bank and a reload, roadside pickups on hub 3 routes stay legal, and a second buy is refused with no write',
          results[1].buy.ok && results[1].cashAfterBuy === 30000 && results[1].bank.ok && results[1].s.hubs.H3.stagePermit === 1 && results[1].s.cash === results[1].expectCash &&
          results[1].legal.length === 0 && results[1].reloaded && results[1].card.state === 'owned' && !results[1].again.ok && results[1].again.reason === 'owned', results[1]);
      }
      const { st: st2, P: P2 } = fresh({ cash: 10000 });
      const pre = P2.endorseCard('h1b'), noLic = boot(mkStorage()).Progress; noLic.load();
      const e = P2.buyEndorse('h1b');
      const s2 = P2.get();
      P2.chooseRoute('h1b');
      const legal = P2.choose('van');
      const plan = P2.plan(7), cfg = D.runConfig('h1b', 'van', 7, plan);
      check(G, 'class endorsement for the market run: price KSh 3,750 (75% of max(4,000, 5,000)), one write (cash and routes.h1b.endorse); the van is then lawful there, the lawful exception to the murram cap, at the plan murram pace (82%); "Papers in order" (no offence)',
        pre.state === 'available' && pre.price === 3750 && e.ok && st2.count(KEY) === 1 && s2.cash === 6250 && s2.routes.h1b.endorse === 1 &&
        legal.vehicle === 'van' && !legal.oversize && P2.canDrive('h1b', 'van').ok && plan.compliant && cfg.surface[0].speed === 0.82 && cfg.surface[2].speed === 1, { pre, e, legal, plan });
      check(G, 'endorsement rules: none on the village loop, locked until the route is licensed, and the minibus endorsements (x23, h3a, h3b) are not sold in this build',
        P2.endorseCard('h1a').state === 'none' && noLic.endorseCard('h1b').state === 'locked' && noLic.endorseCard('h1b').need === 'licence' &&
        ['x23', 'h3a', 'h3b'].every((id) => P2.endorseCard(id).state === 'later') && !P2.buyEndorse('x23').ok);
    }
    /* receipt survives a reload; sanitize */
    {
      const st = mkStorage({ [KEY]: JSON.stringify(base) }), MR = boot(st), P = MR.Progress;
      P.load();
      const seed = seedWhere(D, 'h2a', 2, true), ctx = { licensed: true, overload: true, offstage: true };
      P.bankRun(B(D, 'h2a', 'van', seed, Object.assign({}, ctx), { endReason: 'clamped', score: 820, dist: 600 }));
      const last0 = P.lastReceipt();
      const P2 = boot(st).Progress; P2.load();
      const last1 = P2.lastReceipt();
      check(G, 'kanjo.last survives a reload: the receipt read back after a fresh load equals the one written with the clamped bank (offences, each fine, total, paid, fare, hold and release)',
        !!last0 && JSON.stringify(last0) === JSON.stringify(last1) && last1.offences.join() === 'overload,offstage,oversize' && last1.impound === 3 && last1.release === 6000, { last0, last1 });
      const bad = { v: 1, rev: 1, hubs: { H1: { stagePermit: 1 }, H3: { stagePermit: 1 } }, routes: { h1a: { lic: 1, endorse: 1 }, h1b: { lic: 1, endorse: 1 } },
        respect: { dent: 400 }, sel: { route: 'h1a', vehicle: 'tuk', overload: 1 }, kanjo: { last: { route: 'h1a', vehicle: 'tuk', offences: ['overload'] } } };
      const P3 = boot(mkStorage({ [KEY]: JSON.stringify(bad) })).Progress; P3.load();
      const s3 = P3.get();
      const P4 = boot(mkStorage({ [KEY]: JSON.stringify({ v: 1, kanjo: { last: { route: 'h2a', vehicle: 'car', offences: ['bribe', 'overload'], fines: { overload: -5 } } } }) })).Progress; P4.load();
      check(G, 'sanitize: a stage permit is kept only for a reached hub, no endorsement on the village loop, the dent capped at 60, overloading off on the village loop, and a receipt for the village loop (no kanjo) or with unknown offences is cleaned',
        s3.hubs.H1.stagePermit === 1 && !s3.hubs.H3 && s3.routes.h1a.endorse === 0 && s3.routes.h1b.endorse === 1 && s3.respect.dent === 60 && s3.sel.overload === 0 && s3.kanjo.last === null &&
        P4.get().kanjo.last.offences.join() === 'overload' && P4.get().kanjo.last.fines.overload === 0, { s3: s3.kanjo, p4: P4.get().kanjo.last });
      /* a phase 3 save (no phase 4 fields) still loads */
      const p3 = { v: 1, rev: 14, cash: 41000, vehicles: { car: { dist: 900 }, mpv: {} }, hubs: { H1: { reached: 1, stagePermit: 0 }, H2: { reached: 1, stagePermit: 0 } },
        routes: { h1a: { lic: 1, endorse: 0, runs: 9, trips: 9, best: 900 }, h1b: { lic: 1, endorse: 0, runs: 3, trips: 3, best: 700 }, x12: { lic: 1, endorse: 0, runs: 1, trips: 1, best: 500 } },
        kanjo: { inspections: 0, caught: 0, fines: 0, clamps: 0, impounds: 0, cleanStreak: 0, last: null }, sel: { hub: 'H2', route: 'x12', vehicle: 'mpv', overload: 0 } };
      const st5 = mkStorage({ [KEY]: JSON.stringify(p3) }), P5 = boot(st5).Progress; P5.load();
      const s5 = P5.get();
      check(G, 'a phase 3 Career save loads: cash, rev, licences, trips, hubs and the selection as saved, no permit or endorsement invented, nothing written on load',
        s5.cash === 41000 && s5.rev === 14 && P5.reached('H2') && P5.current().route === 'x12' && P5.current().vehicle === 'mpv' && !P5.permit('H1') && !P5.endorsed('h1b') && st5.sets.length === 0);
    }
    /* stale tab, newer save, autopilot */
    {
      const st = mkStorage({ [KEY]: JSON.stringify(Object.assign({}, base, { vehicles: { car: {}, mpv: {}, van: { impound: 2 } } })) });
      const A = boot(st).Progress, Bp = boot(st).Progress;
      A.load(); Bp.load();
      A.bankRun(B(D, 'h1a', 'tuk', 1, { licensed: true }));
      st.reset();
      const r1 = Bp.buyPermit('H2'), r2 = Bp.buyEndorse('h1b'), r3 = Bp.payRelease('van');
      check(G, 'a tab that has fallen behind cannot buy a permit or an endorsement or pay a release (stale, nothing written)', !r1.ok && !r2.ok && !r3.ok && r1.reason === 'stale' && st.sets.length === 0);
      const stN = mkStorage({ [KEY]: JSON.stringify(Object.assign({}, base, { v: 9 })) }), PN = boot(stN).Progress; PN.load();
      const n1 = PN.buyPermit('H1');
      check(G, 'a save from a newer version: a permit purchase applies in memory only and nothing is written', n1.ok && !n1.written && PN.permit('H1') && stN.sets.length === 0);
      const stA = mkStorage({ [KEY]: JSON.stringify(base) }), PA = boot(stA).Progress; PA.load(); stA.reset();
      const seed = seedWhere(D, 'h1b', 1, true);
      const ap = PA.bankRun(B(D, 'h1b', 'car', seed, { licensed: true, overload: true }, { endReason: 'clamped', autopilot: true }));
      check(G, 'autopilot writes nothing, clamped or not', !ap.ok && ap.reason === 'autopilot' && stA.sets.length === 0);
    }
  }

  /* ===== Must-Pass 4: no bribe path, no fine from an encounter ===== */
  {
    const srcs = ['js/game.js', 'js/data.js', 'js/progress.js', 'js/main.js', 'index.html'].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8'));
    const all = srcs.join('\n');
    const words = /bribe|kitu kidogo|sort (it|this) out|look away|pay the officer|tip the|cheaper fine|argue the fine|break the clamp|drive off/i;
    const hits = all.split('\n').filter((l) => words.test(l) && !/no (path|button|way)|never|not offer|there is no|no option|no bribe|No function|No button|nothing that pays/i.test(l));
    check(G, 'no path that pays an officer: no bribe, "sort it out", cheaper unofficial fine, look-away, argue or drive-off wording outside the comments that rule them out', hits.length === 0, hits);
    const game = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
    const caughtSet = game.split('\n').filter((l) => /g\.caught = true/.test(l));
    check(G, 'js/game.js sets the clamp in exactly one place, inside the kanjo checkpoint branch (q.type === "askari"); no encounter, animal, cyclist or car can set it',
      caughtSet.length === 1 && /q\.type === 'askari'/.test(game.slice(game.indexOf(caughtSet[0]) - 200, game.indexOf(caughtSet[0]))), caughtSet);
    /* encounters with every risk on: every clamp happens on a step where a checkpoint passed; encounter contacts never move cash */
    const bad = [];
    let enc = 0, clamps = 0;
    for (let s = 1; s <= 40; s++) for (const [id, v] of [['h1b', 'tuk'], ['h2b', 'car'], ['x12', 'mpv']]) {
      const plan = D.tripPlan(id, v, s, { licensed: true, overload: true, offstage: true });
      const r = runTrip(MR0, id, v, s, plan);
      enc += r.g.zoneState.filter((z) => z.t0 >= 0).length;
      if (r.end === 'clamped') { clamps++; if (!r.clampAtCheckpoint) bad.push(id + s); }
      const cp = runTrip(MR0, id, v, s, D.tripPlan(id, v, s, { licensed: true }));
      if (cp.end === 'clamped') bad.push('compliant ' + id + s);
    }
    check(G, 'no fine or receipt from an animal or any road encounter: on the rural routes with herds, small animals and carts (' + enc + ' zones entered), every clamp (' + clamps + ') happened on the step a kanjo checkpoint passed, and the same trips driven compliant are never clamped',
      bad.length === 0 && enc > 20 && clamps > 0, bad);
  }

  /* ===== Must-Pass 13: the rank-2 vehicle is shown as "Taxi" (Ian, 11 November 2026, 6:39 PM); id stays car ===== */
  {
    const srcs = ['js/core.js', 'js/game.js', 'js/data.js', 'js/progress.js', 'js/main.js', 'js/art.js', 'js/render.js', 'js/audio.js', 'index.html', 'css/style.css']
      .filter((f) => fs.existsSync(path.join(ROOT, f)));
    const left = srcs.filter((f) => /shared[ -]?car/i.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
    const c = D.VEHICLES.car;
    check(G, 'Taxi rename: D.VEHICLES.car.name is "Taxi" with the id still "car" (rank 2, 4 paying, KSh 12,000, hitbox 0.26 x 1.25, lane rate 10, top 11.5), and no "Shared car" is left in any game source',
      c.name === 'Taxi' && c.id === 'car' && D.VEHICLE_ORDER[1] === 'car' && c.rank === 2 && c.seatsN === 4 && c.price === 12000 && c.halfW === 0.26 && c.len === 1.25 &&
      c.laneRate === 10 && c.top === 11.5 && left.length === 0, { name: c.name, left });
    if (DSN) check(G, 'Taxi rename in the plan data: sim/design.cjs names the car class "Taxi", so the plan and the build agree', DSN.vehicle('car').cls === 'Taxi', DSN.vehicle('car').cls);
  }

  /* ===== Must-Pass 14: the vehicle ladder (Ian, 11 November 2026, 6:44 PM) ===== */
  {
    const L = D.LADDER_LATER || {};
    const six = ['tuk', 'car', 'mpv', 'van'].map((id) => D.VEHICLES[id]).concat([L.minibus, L.bus]);
    const want = { minibus: [0.32, 1.65, 8.5, 13.0], bus: [0.34, 1.80, 8.0, 13.5] };
    const fit = ['minibus', 'bus'].every((id) => !!L[id] && JSON.stringify([L[id].halfW, L[id].len, L[id].laneRate, L[id].top]) === JSON.stringify(want[id]) && L[id].playable === false);
    const bad = [];
    for (let i = 1; i < six.length; i++) {
      const a = six[i - 1], b = six[i], dl = +(b.len - a.len).toFixed(3), dw = +(b.halfW - a.halfW).toFixed(3), dr = +(a.laneRate - b.laneRate).toFixed(3), dt = +(b.top - a.top).toFixed(3);
      if (!(dl > 0 && dl <= 0.25)) bad.push(b.id + ' length step ' + dl);
      if (!(dw > 0 && dw <= 0.04)) bad.push(b.id + ' halfW step ' + dw);
      if (!(dr > 0 && dr <= 1.0)) bad.push(b.id + ' lane rate step ' + dr);
      /* the tuk tuk to taxi top speed step (+3.5) is left as it is; from the taxi up each step is +0.5 */
      if (i >= 2 && !(dt > 0 && dt <= 0.5)) bad.push(b.id + ' top step ' + dt);
      if (i === 1 && !(dt > 0)) bad.push(b.id + ' top step ' + dt);
    }
    const clear = six.filter((v) => !!v).every((v) => 0.28 + v.halfW - 0.08 < 1 && 0.96 + v.halfW - 0.08 < 1.5);
    check(G, 'ladder: every class from the tuk tuk to the bus is a little longer and wider than the one below it, with a slower lane change and a higher top speed, in small steps (length up to +0.25, half width up to +0.04, lane rate down by at most 1.0, top +0.5 from the taxi up); minibus 0.32 / 1.65 / 8.5 / 13.0 and bus 0.34 / 1.80 / 8.0 / 13.5; every class still clears a pothole and a kanjo boom in the next lane',
      fit && bad.length === 0 && clear, { fit, bad, clear });
    if (DSN) {
      const pb = [];
      for (const v of six) { const b = DSN.vehicle(v.id); if (!b || b.halfW !== v.halfW || b.len !== v.len || b.rate !== v.laneRate || b.top !== v.top) pb.push(v.id); }
      check(G, 'ladder: the build data and sim/design.cjs agree on half width, length, lane rate and top speed for all six classes', pb.length === 0, pb);
    }
    /* art against hitbox (js/art.js draw sizes, in lanes): the taxi and MPV match their hitbox; the tuk tuk and the van
       carry the same length and a little visual padding in width (mirrors), never narrower than the hitbox */
    const art = fs.readFileSync(path.join(ROOT, 'js/art.js'), 'utf8');
    const size = (fn) => { const m = new RegExp('Art\\.' + fn + ' = function[^{]*\\{\\s*var w = ([0-9.]+) \\* s, l = ([0-9.]+) \\* s').exec(art); return m ? [+m[1], +m[2]] : null; };
    const A = { tuk: size('drawTuk'), car: size('drawCar'), mpv: size('drawMpv'), van: size('drawMatatu') };
    const artOk = Object.keys(A).every((id) => { const a = A[id], v = D.VEHICLES[id]; if (!a) return false; const w = +(2 * v.halfW).toFixed(3);
      return a[1] === v.len && a[0] >= w && a[0] - w <= 0.021 && ((id !== 'car' && id !== 'mpv') || a[0] === w); });
    check(G, 'ladder: art agrees with the hitbox for the four playable classes (taxi 0.52 x 1.25 and MPV 0.56 x 1.4 exact; tuk tuk 0.46 x 1.0 and van 0.62 x 1.5 drawn the hitbox length with at most 0.02 of mirror padding in width)', artOk, A);
    /* not on sale, not startable */
    const base = { v: 1, rev: 5, cash: 5000000, vehicles: { car: {}, mpv: {}, van: {} }, hubs: { H1: {}, H2: {}, H3: {} },
      routes: { h1a: t(1, 9), h1b: t(1, 3), x12: t(1, 1), h2a: t(1, 3), h2b: t(1, 3), x23: t(1, 3), h3a: t(1, 3), h3b: t(1, 3) }, sel: { route: 'h3a', vehicle: 'van' } };
    const st = mkStorage({ [KEY]: JSON.stringify(base) }), MR = boot(st), P = MR.Progress; P.load(); st.reset();
    const refused = ['minibus', 'bus'].map((id) => {
      let threw = 0;
      for (const r of ROUTES) { try { MR.Data.runConfig(r, id, 1); } catch (e) { threw++; } }
      const card = P.vehicleCard(id), buy = P.buyVehicle(id), pick = P.choose(id, true);
      return !Object.prototype.hasOwnProperty.call(MR.Data.VEHICLES, id) && MR.Data.VEHICLE_ORDER.indexOf(id) < 0 && card.state === 'locked' && !buy.ok && pick.vehicle !== id &&
        ROUTES.every((r) => !MR.Data.drivable(r, id) && !P.canStart(r, id).ok) && threw === ROUTES.length && !P.owns(id);
    });
    check(G, 'the minibus and bus stay off sale and cannot start: not in D.VEHICLES or D.VEHICLE_ORDER, locked card, a buy is refused (with KSh 5,000,000 and hub 3 reached) and writes nothing, never picked, no route drives them, and the run config refuses them',
      refused.every(Boolean) && st.count(KEY) === 0 && P.cash() === 5000000, refused);
  }

  /* ===== Must-Pass 9: no typographic dashes in phase 4 files ===== */
  {
    const files = ['js/data.js', 'js/progress.js', 'js/main.js', 'index.html', 'css/style.css', 'tests/career4-node.cjs', 'tests/career4-browser.cjs', 'EVAL-PHASE-4.md'];
    const bad = files.filter((f) => fs.existsSync(path.join(ROOT, f)) && /[\u2013\u2014]/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
    check(G, 'no en or em dashes (U+2013, U+2014) in the phase 4 sources, tests and EVAL', bad.length === 0, bad);
  }
}

module.exports = { runChecks };
if (require.main === module) {
  let pass = 0, fail = 0;
  runChecks((g, name, ok, detail) => {
    if (ok) pass++; else fail++;
    console.log((ok ? '  PASS ' : '  FAIL ') + '[' + g + '] ' + name + (ok || detail === undefined ? '' : '  -> ' + JSON.stringify(detail)));
  });
  console.log('\n' + pass + '/' + (pass + fail) + ' phase 4 Node checks passed.');
  process.exit(fail ? 1 : 0);
}
