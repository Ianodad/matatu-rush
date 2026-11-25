#!/usr/bin/env node
/* Matatu Rush: golden event-log hashes for the simulation (phase 1, "parameterise the sim, zero behaviour change").

   The hashes in GOLDEN were recorded from js/game.js of v1.0.0 (git c5e0764, file sha256 in GOLDEN_SOURCE) BEFORE
   g.start(seed, autopilot, config) existed. They are a permanent test: the default config (no config, an empty one, or
   every hook at its neutral value) must replay v1.0.0 bit for bit.

   Hash method: each scenario loads js/core.js and js/game.js into a fresh Node vm (the same technique as
   tests/sim-balance.cjs and the Node replay in tests/run-tests.cjs), calls g.start, then steps the fixed-step sim until
   game over or MAX_TICK. Scripted scenarios also press lane and horn inputs from their own test-side mulberry32 stream.
   The digest is sha256 over JSON.stringify of: the whole event log (g.log), the event counter, tick, score, the exact
   float distance, speed and base speed, health, mode, best, stats and input counts. Any change to spawn order, an RNG
   draw, a timing, a score or an event field changes the hash.

   Run:     node tests/sim-golden.cjs              (checks the working js/game.js against GOLDEN)
   Record:  node tests/sim-golden.cjs --record REF (prints hashes for js/game.js at git REF, e.g. c5e0764) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const MAX_TICK = 120 * 300; /* 300 simulated seconds, far longer than any recorded autopilot run lives */

/* seeds: the demo seed (7), the replay seed (42), the near-miss seed (21), the keyboard seed (11) and a spread of others */
const SCENARIOS = [
  { name: 'auto-1', seed: 1, autopilot: true },
  { name: 'auto-2', seed: 2, autopilot: true },
  { name: 'auto-7', seed: 7, autopilot: true },
  { name: 'auto-11', seed: 11, autopilot: true },
  { name: 'auto-21', seed: 21, autopilot: true },
  { name: 'auto-42', seed: 42, autopilot: true },
  { name: 'auto-99', seed: 99, autopilot: true },
  { name: 'auto-1234', seed: 1234, autopilot: true },
  { name: 'auto-20261111', seed: 20261111, autopilot: true },
  { name: 'auto-big', seed: 4294967295, autopilot: true },
  { name: 'keys-11', seed: 11, autopilot: false, script: 0x51a7 },
  { name: 'keys-42', seed: 42, autopilot: false, script: 0x0bad },
  { name: 'keys-305', seed: 305, autopilot: false, script: 0x7e57 },
  { name: 'idle-3', seed: 3, autopilot: false }
];

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function loadMR(gameSrc) {
  const win = { location: { search: '' }, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} } };
  win.window = win;
  const ctx = vm.createContext(win);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/core.js'), 'utf8'), ctx);
  vm.runInContext(gameSrc, ctx);
  return win.MR;
}

/* startArgs: undefined = the two-argument call g.start(seed, autopilot); otherwise [config] is passed as the third argument */
function runScenario(gameSrc, sc, startArgs) {
  const MR = loadMR(gameSrc);
  const g = MR.createGame();
  if (startArgs === undefined) g.start(sc.seed, sc.autopilot);
  else g.start(sc.seed, sc.autopilot, startArgs[0]);
  const keys = sc.script ? mulberry32(sc.script) : null;
  const acts = ['left', 'right', 'left', 'right', 'horn'];
  while (g.mode === 'running' && g.tick < MAX_TICK) {
    if (keys && g.tick % 9 === 0) {
      const r = keys();
      if (r < 0.16) g.input(acts[Math.floor(keys() * acts.length)], r < 0.08 ? 'keyboard' : 'touch');
    }
    g.step();
  }
  const state = {
    log: g.log, seq: g.seq, tick: g.tick, score: g.score, dist: g.dist, speed: g.speed, baseSpeed: g.baseSpeed,
    health: g.health, mode: g.mode, best: g.best, stats: g.stats, inputs: g.inputs
  };
  const json = JSON.stringify(state);
  return {
    hash: crypto.createHash('sha256').update(json).digest('hex'),
    events: g.seq, tick: g.tick, score: g.score, mode: g.mode
  };
}

/* ---------- recorded from v1.0.0 before the change ---------- */
const GOLDEN_SOURCE = { ref: 'c5e0764', file: 'js/game.js', sha256: 'da6c2a86442dc7aa68f6e202e02c0552d260170a945617daacb09378b07692a6' };
const GOLDEN = {
  "auto-1": { hash: 'd13fb1587a6cebb5d63a3211008cc801e423840b52741342b86b6ca45922885a', events: 278, tick: 15288, score: 33016, mode: 'gameover' },
  "auto-2": { hash: 'f3120aebdf3cf072dbda8ae13b84cf76a7a42423f4b49ccd90d6c15623b4df3a', events: 492, tick: 25708, score: 44656, mode: 'gameover' },
  "auto-7": { hash: '7ffafe598da0d19e111a69a3b7ab1be03714b4acdec37588123aa5de1843268a', events: 589, tick: 36000, score: 58582, mode: 'running' },
  "auto-11": { hash: '233f1a46e62ee43c294d49a34b0489c15a039ace5c813f91b97a864abdc5bd3b', events: 349, tick: 19822, score: 42946, mode: 'gameover' },
  "auto-21": { hash: '451ac82e0fc150a79e7a7e783be7103461c8e696c16f33076ede21dcc676ba83', events: 415, tick: 22931, score: 47799, mode: 'gameover' },
  "auto-42": { hash: '32f4c5d716b2fb3d40e6a1e66502d23b6e215980e2b7d93edfb5325737f9ef89', events: 653, tick: 34408, score: 64369, mode: 'gameover' },
  "auto-99": { hash: '3d05351243d6319597f1b41f2b12d35d17ddcc04ed3eaa15b2e9d093da118903', events: 453, tick: 24357, score: 56394, mode: 'gameover' },
  "auto-1234": { hash: 'ff879f00bd123f66ab216638ebf75c6418b9bde87033ff7904cb5c893a033f6f', events: 181, tick: 11195, score: 22463, mode: 'gameover' },
  "auto-20261111": { hash: 'a4c3362d36b5f91a7b47c14d9b62e6422b6e09281dce9ef63d621595fc8f446c', events: 519, tick: 31448, score: 48785, mode: 'gameover' },
  "auto-big": { hash: '38c336ff8cb41234f3bd88c62fed3499bd826711b5f9a85f9fb119a6218fe387', events: 619, tick: 35554, score: 50990, mode: 'gameover' },
  "keys-11": { hash: '642c95b55b76eb7291a02ee32433b600e517f1ee3b8b4b6a0fca648b39e2d938', events: 68, tick: 2537, score: 1154, mode: 'gameover' },
  "keys-42": { hash: '20be706c37f5c67c315699560abb9f1dc505a17361970ea77af57be4925e9ea9', events: 64, tick: 2538, score: 989, mode: 'gameover' },
  "keys-305": { hash: '80f6cdf364a2bce77048b77b54ef1c7efd6be1737813bcd4d97dfd355e81f18a', events: 30, tick: 1196, score: 375, mode: 'gameover' },
  "idle-3": { hash: 'a703da1874d99c79f7c0145b4c71751e7c8332c6011c10738658c9d996c5a75f', events: 9, tick: 1967, score: 444, mode: 'gameover' }
};

/* ---------- neutral configs: every one of these must replay GOLDEN exactly ---------- */
function neutralSurface(n) { const t = []; for (let i = 0; i < n; i++) t.push({ speed: 1, lane: 1, pot: 1, rut: 0, wet: 1, wetZone: 1, fogPace: 1, fogReveal: 1, heat: 1 }); return t; }
const NEUTRAL = [
  { name: 'two-argument call g.start(seed, autopilot)', args: undefined },
  { name: 'third argument undefined', args: [undefined] },
  { name: 'third argument null', args: [null] },
  { name: 'empty config {}', args: [{}] },
  { name: 'explicit copy of MR.RUN_DEFAULTS', args: 'defaults' },
  { name: 'trip hooks off (tripLen 0, endReason false, fundiStop false, catchAt 0, recordBest true)',
    args: [{ tripLen: 0, endReason: false, fundiStop: false, catchAt: 0, recordBest: true }] },
  { name: 'revision 5 neutral: traffic mix 0, no zones, no contact hold, rain off',
    args: [{ mixCycle: 0, mixCar: 0, zones: [], vruHold: 0, rain: false, surface: null, surfaceRain: null }] },
  { name: 'revision 6 neutral: fare factor 1, night [0, 0], reveal 14, per-segment wet, fog and heat at 1',
    args: [{ fareFactor: 1, night: [0, 0], nightLoss: { pace: 0.13, reveal: 0.3 }, revealDay: 14, surface: neutralSurface(12) }] },
  { name: 'all hooks neutral at once (incl. a neutral rain table and a zone with slow 1)',
    args: [{ tripLen: 0, endReason: false, fundiStop: false, catchAt: 0, mixCycle: 0, mixCar: 0, vruHold: 0,
      zones: [{ at: 60, slow: 1, secs: 5 }], surface: neutralSurface(3), surfaceRain: neutralSurface(5), rain: true,
      fareFactor: 1, night: [0, 0], revealDay: 14, floors: { pace: 0.8, reveal: 0.75 }, apLapse: 0 }] }
];

function makeGame(gameSrc) { return loadMR(gameSrc).createGame(); }
function digestOf(g) {
  return crypto.createHash('sha256').update(JSON.stringify({
    log: g.log, seq: g.seq, tick: g.tick, score: g.score, dist: g.dist, speed: g.speed, baseSpeed: g.baseSpeed,
    health: g.health, mode: g.mode, best: g.best, stats: g.stats, inputs: g.inputs
  })).digest('hex');
}
function runTo(g, maxTick, each) { while (g.mode === 'running' && g.tick < maxTick) { g.step(); if (each) each(g); } return g; }

/* check(group, name, ok, detail) is the same signature as tests/run-tests.cjs */
function runChecks(check) {
  const src = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
  const srcSha = crypto.createHash('sha256').update(src).digest('hex');
  const G = 'golden';

  /* 1. the golden table itself */
  check(G, 'golden table covers ' + SCENARIOS.length + ' scenarios over ' + new Set(SCENARIOS.map((x) => x.seed)).size + ' seeds (autopilot, scripted keys, idle), recorded from v1.0.0 ' + GOLDEN_SOURCE.ref,
    SCENARIOS.length >= 10 && SCENARIOS.every((x) => GOLDEN[x.name] && /^[0-9a-f]{64}$/.test(GOLDEN[x.name].hash)), { scenarios: SCENARIOS.length, recordedFromSha: GOLDEN_SOURCE.sha256.slice(0, 12), nowSha: srcSha.slice(0, 12) });

  /* 2. each neutral config replays every scenario bit for bit: event log, score, tick, distance, stats */
  const defaultsCopy = JSON.parse(JSON.stringify(loadMR(src).RUN_DEFAULTS));
  for (const v of NEUTRAL) {
    const bad = [];
    for (const sc of SCENARIOS) {
      const args = v.args === 'defaults' ? [JSON.parse(JSON.stringify(defaultsCopy))] : v.args;
      const r = runScenario(src, sc, args), gd = GOLDEN[sc.name];
      if (r.hash !== gd.hash || r.events !== gd.events || r.tick !== gd.tick || r.score !== gd.score || r.mode !== gd.mode) bad.push({ sc: sc.name, events: r.events, tick: r.tick, score: r.score });
    }
    check(G, v.name + ': all ' + SCENARIOS.length + ' event-log hashes, scores and ticks equal v1.0.0', bad.length === 0, bad.length ? bad.slice(0, 3) : 'ok');
  }

  /* 3. the defaults are today's constants */
  {
    const MR = loadMR(src), C = MR.CONST, D = MR.RUN_DEFAULTS;
    const pairs = [['startSpeed', 'START_SPEED'], ['maxSpeed', 'MAX_SPEED'], ['speedRamp', 'SPEED_RAMP'], ['laneRate', 'LANE_RATE'], ['spawnD', 'SPAWN_D'],
      ['zoneLen', 'ZONE_LEN'], ['maxHealth', 'MAX_HEALTH'], ['pHalfW', 'P_HALF_W'], ['pLen', 'P_LEN'], ['baseFare', 'BASE_FARE'], ['askariFine', 'ASKARI_FINE'],
      ['comboTime', 'COMBO_TIME'], ['nitroTime', 'NITRO_TIME'], ['revealDay', 'SPAWN_D']];
    const lit = { comboCap: 9, nitroMult: 1.65, hornFill: 0.34, hornPassive: 0.025, hornRange: 9, grace: 1.5, nearPay: 25, fareFactor: 1, levelBias: 0,
      mixCycle: 0, mixCar: 0, tripLen: 0, catchAt: 0, vruHold: 0, apLapse: 0, rutSpeed: 0.6 };
    const off = pairs.filter(([a, b]) => D[a] !== C[b]).concat(Object.keys(lit).filter((k) => D[k] !== lit[k]));
    const hooksOff = D.endReason === false && D.fundiStop === false && D.nitroOn === true && D.recordBest === true && D.rain === false && D.surface === null &&
      D.surfaceRain === null && D.zones.length === 0 && D.night[0] === 0 && D.night[1] === 0 && Object.values(D.weights).every((x) => x === 1);
    check(G, 'MR.RUN_DEFAULTS equal the v1.0.0 constants (MR.CONST and the literals in game.js) and every hook is off or neutral', off.length === 0 && hooksOff && C.SPAWN_D === 14, { mismatched: off, hooksOff });
  }

  /* 4. the config is frozen before the run and cannot be changed from outside */
  {
    const g = makeGame(src);
    const cfg = { tripLen: 900, surface: [{ speed: 1 }, { speed: 1 }], zones: [{ at: 20, slow: 1, secs: 1 }] };
    g.start(42, true, cfg);
    cfg.tripLen = 5; cfg.surface[0].speed = 0.1; cfg.zones.push({ at: 1, slow: 0, secs: 99 });
    let threw = false;
    try { g.cfg.tripLen = 1; } catch (e) { threw = true; }
    const deep = Object.isFrozen(g.cfg) && Object.isFrozen(g.cfg.surface) && Object.isFrozen(g.cfg.surface[0]) && Object.isFrozen(g.cfg.zones[0]) && Object.isFrozen(g.cfg.npc.car) && Object.isFrozen(g.cfg.night);
    check(G, 'run config is copied and deep-frozen at g.start: later edits to the caller object or to g.cfg change nothing', deep && g.cfg.tripLen === 900 && g.cfg.surface[0].speed === 1 && g.cfg.zones.length === 1 && g.cfg.tripLen !== 1,
      { deep, tripLen: g.cfg.tripLen, strictWriteThrew: threw });
  }

  /* 5. bad configs are rejected before any state changes */
  {
    const g = makeGame(src);
    g.start(7, true); runTo(g, 600);
    const before = digestOf(g);
    const bad = [{ tripLenn: 1 }, { night: [0] }, { mixCycle: 0.6, mixCar: 0.5 }, { surface: [] }, { surface: [{ sped: 1 }] }, { maxSpeed: NaN }, { rain: true }, { weights: { stage: 'x' } }, { zones: [{ at: -1 }] }, 'x'];
    const rejected = bad.filter((c) => { try { g.start(9, true, c); return false; } catch (e) { return /run config/.test(e.message); } });
    check(G, 'unknown keys, wrong types, NaN and out-of-range values throw a clear error and leave the current run untouched', rejected.length === bad.length && digestOf(g) === before && g.seed === 7, { rejected: rejected.length + '/' + bad.length });
  }

  /* 6. a config run does not leak into a later two-argument run on the same game object */
  {
    const g = makeGame(src);
    g.start(42, true, { tripLen: 500, mixCar: 0.3, night: [1, 1], nightLoss: { pace: 0.2, reveal: 0.4 }, fareFactor: 1.06, surface: [{ speed: 0.9, rut: 2 }] });
    runTo(g, 20000);
    g.start(42, true);
    runTo(g, MAX_TICK);
    check(G, 'after a run with every hook on, g.start(42, true) on the same game object still equals v1.0.0', digestOf(g) === GOLDEN['auto-42'].hash, { tick: g.tick, score: g.score });
  }

  /* ---------- the hooks are real: each one does what it says when it is switched on ---------- */
  /* 7. trip length and endReason */
  {
    const a = makeGame(src); a.start(42, true, { tripLen: 400, endReason: true }); runTo(a, MAX_TICK);
    const evA = a.log[a.log.length - 1];
    const b = makeGame(src); b.start(42, true, { tripLen: 400 }); runTo(b, MAX_TICK);
    const evB = b.log[b.log.length - 1];
    const c = makeGame(src); c.start(42, true); runTo(c, MAX_TICK);
    const evC = c.log[c.log.length - 1];
    const snapA = a.snapshot(), snapC = c.snapshot();
    check(G, 'tripLen ends the trip at the terminus; endReason reaches the log and snapshot only when its hook is on (Classic stays crash-only and unchanged)',
      a.mode === 'gameover' && a.dist >= 400 && a.dist < 401 && evA.type === 'gameover' && evA.endReason === 'terminus' && snapA.endReason === 'terminus' &&
      b.endReason === 'terminus' && !('endReason' in evB) && c.endReason === 'crash' && !('endReason' in evC) && !('endReason' in snapC),
      { dist: Math.round(a.dist * 100) / 100, logged: evA.endReason, hookOffLogged: 'endReason' in evB, classic: c.endReason });
  }
  /* 8. inspection hook */
  {
    const g = makeGame(src); g.start(42, true, { catchAt: 200, endReason: true }); runTo(g, MAX_TICK);
    const ev = g.log[g.log.length - 1];
    check(G, 'catchAt: the first checkpoint passed after that distance ends the trip as clamped (catchAt 0 never does)', g.endReason === 'clamped' && ev.endReason === 'clamped' && g.dist >= 200 && g.kanjoSeen >= 1, { dist: Math.round(g.dist), checkpointsSeen: g.kanjoSeen });
  }
  /* 9. fundi stop: checked on the exact step a row spawns. A row spawned while the stop is owed and the vehicle is
     damaged must be a new repair stop; a vehicle that healed on an ordinary pickup first is owed nothing yet. */
  {
    const g = makeGame(src); g.start(1234, true, { fundiStop: true });
    let served = 0, violations = 0;
    while (g.mode === 'running' && g.tick < MAX_TICK) {
      const owed0 = g.forceRepair, rows0 = g.rowIndex, hp0 = g.health, maxId0 = g.ents.reduce((m, e) => Math.max(m, e.id), 0), seq0 = g.seq;
      g.step();
      if (g.mode !== 'running' || g.rowIndex === rows0 || hp0 >= g.cfg.maxHealth) continue;
      const boundary = g.log.some((e) => e.i > seq0 && e.type === 'zone');
      if (!(owed0 || boundary)) continue;
      if (g.ents.some((e) => e.type === 'repair' && e.id > maxId0)) served++; else violations++;
    }
    const off = makeGame(src); off.start(1234, true); let everOwed = false;
    runTo(off, MAX_TICK, (gg) => { if (gg.forceRepair) everOwed = true; });
    check(G, 'fundiStop: after a segment boundary the first row spawned while damaged is a repair stop (never owed with the hook off)', served >= 3 && violations === 0 && !everOwed, { served, violations, owedWithHookOff: everOwed });
  }
  /* 10. revision 5 traffic mix */
  {
    const g = makeGame(src); g.start(42, true, { mixCycle: 0.3, mixCar: 0.3 });
    const kinds = new Set(), cycleLanes = new Set(), kindOf = {};
    let scatteredNpc = 0;
    runTo(g, MAX_TICK, (gg) => {
      for (const e of gg.ents) if (e.type === 'boda') {
        kinds.add(e.kind); kindOf[e.id] = e.kind;
        if (e.kind === 'cycle' && e.d > 13) cycleLanes.add(e.lane);
        if ((e.kind === 'cycle' || e.kind === 'car') && e.scatter) scatteredNpc++;
      }
    });
    const paidCycle = g.log.filter((e) => (e.type === 'smash' || e.type === 'nearMiss') && kindOf[e.id] === 'cycle').length;
    const horns = g.log.filter((e) => e.type === 'horn').length;
    check(G, 'traffic mix: cyclists and private cars spawn as boda-entity kinds, cyclists in an outer lane; no smash or near-miss pay on a cyclist, the horn never scatters a cyclist or car',
      kinds.has('cycle') && kinds.has('car') && kinds.has('cruiser') && [...cycleLanes].every((l) => l === 0 || l === 3) && paidCycle === 0 && scatteredNpc === 0 && horns > 0,
      { kinds: [...kinds], cycleLanes: [...cycleLanes], paidOnCyclist: paidCycle, scatteredCycleOrCar: scatteredNpc, horns, cycleHits: g.cycleHits, carHits: g.carHits });
  }
  /* 11. yield zone */
  {
    const g = makeGame(src); g.start(42, true, { zones: [{ at: 80, slow: 0.3, secs: 4 }] });
    let inZoneTicks = 0, minPace = 1;
    runTo(g, 120 * 40, (gg) => { if (gg.inZone) { inZoneTicks++; minPace = Math.min(minPace, gg.pace); } });
    check(G, 'yield zone: entered at its distance, holds the pace at its slow share for its seconds', Math.abs(inZoneTicks - 480) <= 1 && minPace === 0.3, { inZoneTicks, minPace });
  }
  /* 12. surface table and its rain variant, read by segment index */
  {
    const surf = [{ speed: 0.9 }, { speed: 0.8, lane: 0.5 }];
    const a = makeGame(src); a.start(42, true, { surface: surf, zoneLen: 150 });
    const seen = {};
    runTo(a, 120 * 60, (gg) => { seen[Math.floor(gg.dist / 150)] = gg.pace + '/' + gg.laneRate; });
    const b = makeGame(src); b.start(42, true, { surface: surf, surfaceRain: [{ speed: 0.6 }], rain: true }); b.step();
    const c = makeGame(src); c.start(42, true, { surface: surf, surfaceRain: [{ speed: 0.6 }], rain: false }); c.step();
    check(G, 'surface table: segment i applies entry i (the last entry holds beyond the table); rain: true switches to the rain variant',
      seen[0] === '0.9/9' && seen[1] === '0.8/4.5' && seen[2] === '0.8/4.5' && b.pace === 0.6 && c.pace === 0.9, { seen, rain: b.pace, dry: c.pace });
  }
  /* 13. revision 6: night level, reveal distance, floors, fare factor */
  {
    const g = makeGame(src); g.start(42, true, { night: [1, 1], nightLoss: { pace: 0.5, reveal: 0.6 } }); g.step();
    const night = { pace: g.pace, revealU: g.revealU, revealL: g.revealL };
    const fake = (type, d, kind) => ({ type, d, kind });
    const vis = [g.isRevealed(fake('pothole', 10.4)), g.isRevealed(fake('pothole', 10.6)), g.isRevealed(fake('boda', 13.9, 'cruiser')), g.isRevealed(fake('boda', 12, 'cycle'))];
    const ramp = makeGame(src); ramp.start(42, true, { tripLen: 300, night: [0, 1], nightLoss: { pace: 0.1, reveal: 0.2 } });
    let mid = null; runTo(ramp, MAX_TICK, (gg) => { if (mid === null && gg.dist >= 150) mid = gg.nightLevel; });
    const fogged = makeGame(src); fogged.start(42, true, { surface: [{ fogReveal: 0.8, fogPace: 0.9 }] }); fogged.step();
    const day = makeGame(src); day.start(42, true); day.step();
    check(G, 'night and fog: floors hold (pace 0.80, reveal 0.75 = 10.5 units), lit objects keep the day distance at night, fog cuts both, the night level ramps with distance',
      night.pace === 0.8 && night.revealU === 10.5 && night.revealL === 14 && vis.join() === 'true,false,true,false' &&
      Math.abs(fogged.revealU - 11.2) < 1e-9 && Math.abs(fogged.revealL - 11.2) < 1e-9 && fogged.pace === 0.9 && day.revealU === 14 && day.pace === 1 && mid > 0.49 && mid < 0.52,
      { night, visible: vis, fog: { revealU: fogged.revealU, pace: fogged.pace }, nightLevelAtHalfTrip: mid });
  }
  {
    /* the autopilot really is limited by the reveal distance: with a short distance and no floor its run differs */
    const g = makeGame(src); g.start(42, true, { night: [1, 1], nightLoss: { pace: 0, reveal: 0.5 }, floors: { pace: 0.8, reveal: 0.5 } }); runTo(g, MAX_TICK);
    const ff = makeGame(src); ff.start(42, true, { fareFactor: 1.06 });
    let firstFare = null; runTo(ff, 120 * 30, (gg) => { const p = gg.log.find((e) => e.type === 'pickup'); if (p && firstFare === null) firstFare = p; });
    check(G, 'autopilot obeys the reveal distance (a 7-unit night changes its run, pace unchanged); fareFactor 1.06 makes the stage fare round(50 x 1.06) = 53 per combo step',
      g.revealU === 7 && digestOf(g) !== GOLDEN['auto-42'].hash && ff.stageFare === 53 && ff.nearPay === 27 && !!firstFare && firstFare.mult === 1 && firstFare.fare === 53,
      { revealU: g.revealU, firstFare: firstFare && firstFare.fare, stageFare: ff.stageFare });
  }
  /* 14. same seed and same config replay identically with hooks on */
  {
    const cfg = { tripLen: 1500, endReason: true, fundiStop: true, catchAt: 900, mixCycle: 0.2, mixCar: 0.25, vruHold: 2.5, zones: [{ at: 120, slow: 0.35, secs: 4 }],
      surface: [{ speed: 0.94, lane: 0.95, rut: 0.6, pot: 1.2 }, { wet: 0.92, wetZone: 1.25, lane: 0.91 }], night: [0.5, 1], nightLoss: { pace: 0.1, reveal: 0.3 }, fareFactor: 1.03, apLapse: 0.05, apLapseDur: 0.5 };
    const a = makeGame(src); a.start(77, true, cfg); runTo(a, MAX_TICK);
    const b = makeGame(src); b.start(77, true, cfg); runTo(b, MAX_TICK);
    check(G, 'determinism with every hook on: same seed and config give the same event log', digestOf(a) === digestOf(b) && a.log.length > 20, { events: a.seq, end: a.endReason });
  }
}

module.exports = { SCENARIOS, GOLDEN, GOLDEN_SOURCE, NEUTRAL, runScenario, runChecks, loadMR, MAX_TICK };

if (require.main === module && process.argv.indexOf('--record') < 0) {
  let pass = 0, fail = 0;
  runChecks((group, name, ok, detail) => {
    if (ok) pass++; else fail++;
    console.log((ok ? '  PASS ' : '  FAIL ') + '[' + group + '] ' + name + (detail !== undefined ? '  -> ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''));
  });
  console.log('\n' + pass + '/' + (pass + fail) + ' golden checks passed.');
  process.exit(fail ? 1 : 0);
}

if (require.main === module) {
  const i = process.argv.indexOf('--record');
  if (i >= 0) {
    const ref = process.argv[i + 1] || 'HEAD';
    const src = execFileSync('git', ['show', ref + ':js/game.js'], { cwd: ROOT, encoding: 'utf8' });
    const sha = crypto.createHash('sha256').update(src).digest('hex');
    const out = {};
    for (const sc of SCENARIOS) out[sc.name] = runScenario(src, sc);
    console.log(JSON.stringify({ ref, sha256: sha, golden: out }, null, 2));
    process.exit(0);
  }
}
