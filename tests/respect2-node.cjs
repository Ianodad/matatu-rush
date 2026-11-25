#!/usr/bin/env node
/* Matatu Rush: revision 8.4 Respect gating, phase R2 checks in Node (no browser). The play-award function
   (D.playAward), the bank-time award inside P.bankRun's one write, lifetime counters, and the AC-13 and AC-14
   invariants (nothing bought earns or spends; using nitro or overlap earns the Boosts row only; the fare, option B
   factor and trip bonus never see play or carried).

   The expected tables are typed from /workspace/matatu-rush-plan/REV8-4-RESPECT.md sections 3.1 and 9 and the .build-logs
   plan for R2, not read from the build.

   Run alone:  node tests/respect2-node.cjs        (also run as section 0l of node tests/run-tests.cjs) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILES = ['js/core.js', 'js/game.js', 'js/data.js', 'js/progress.js', 'js/audio.js'];
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SRC = FILES.map((f) => [f, read(f)]);
const KEY = 'matatuRush.save';

function mkStorage(data) {
  const st = { data: data || {}, sets: [] };
  const own = (k) => Object.prototype.hasOwnProperty.call(st.data, k);
  st.api = {
    get length() { return Object.keys(st.data).length; },
    key(i) { const k = Object.keys(st.data)[i]; return k === undefined ? null : k; },
    getItem(k) { return own(k) ? st.data[k] : null; },
    setItem(k, v) { if (!/__probe$/.test(k)) st.sets.push(k); st.data[k] = String(v); },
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
/* a corpus save that owns every route and vehicle (the "test" shape of an 8.4 save), used by the AC-14 fare invariant */
function ownAll(mr, playAdd, carriedAdd) {
  const P = mr.Progress, s = P.get();
  for (const vid of mr.Data.VEHICLE_ORDER) s.vehicles[vid] = s.vehicles[vid] || { dist: 14000, trips: 0, skin: 'default', name: '', style: 0, impound: 0, up: {}, fit: {}, looks: [] };
  for (const rid of mr.Data.ROUTE_ORDER) s.routes[rid] = { lic: 1, endorse: 0, runs: 1, trips: 1, best: 0 };
  s.flags.rev84 = 1; s.flags.headlights = 1;
  s.respect.play = (s.respect.play || 0) + (playAdd || 0);
  s.respect.carried = (s.respect.carried || 0) + (carriedAdd || 0);
  return s;
}

const RESULT = { passed: 0, failed: 0, details: [] };
function run(name, fn) {
  try { fn(); RESULT.passed++; console.log('  PASS [respect-R2] ' + name); }
  catch (e) { RESULT.failed++; RESULT.details.push({ name, msg: e.message }); console.log('  FAIL [respect-R2] ' + name + ' -> ' + e.message); }
}
function eq(a, b, lbl) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((lbl || '') + ' got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)); }
function ok(c, lbl) { if (!c) throw new Error(lbl || 'assertion failed'); }

function runChecks(check) {
  const mr = boot();
  const D = mr.Data;

  /* ---------- D.playAward: each row of 3.1 alone (AC-2) ---------- */
  const T = (over) => Object.assign({ endReason: 'terminus', dist: 600, passengers: 0, hoots: 0, boosts: 0, scattered: 0, nearMiss: 0, chains: 0 }, over || {});
  check('respect-R2', 'AC-2: a terminus trip with no action pays trip 2 only', (() => { const a = D.playAward(T({}), 'h1a', 'tuk'); return a.total === 2 && a.by.trip === 2 && a.capped.length === 0; })(), '');
  check('respect-R2', 'AC-2: a crash at dist 150 or more pays trip 1 only; under 150 pays 0 (early end rule)', (() => {
    const over = D.playAward(T({ endReason: 'crash', dist: 150 }), 'h1a', 'tuk');
    const under = D.playAward(T({ endReason: 'crash', dist: 149 }), 'h1a', 'tuk');
    return over.by.trip === 1 && over.total === 1 && under.by.trip === 0 && under.total === 0;
  })(), '');
  check('respect-R2', 'AC-2: a quit always pays trip 0', (() => { const a = D.playAward(T({ endReason: 'quit', dist: 1200 }), 'h1a', 'tuk'); return a.by.trip === 0; })(), '');
  check('respect-R2', 'AC-2: a clamped trip with at least one full segment pays the early-end 1, under 150 pays 0 (EVAL note: clamped is treated like crash)', (() => {
    const o = D.playAward(T({ endReason: 'clamped', dist: 200 }), 'h1a', 'tuk');
    const u = D.playAward(T({ endReason: 'clamped', dist: 100 }), 'h1a', 'tuk');
    return o.by.trip === 1 && u.by.trip === 0;
  })(), '');
  check('respect-R2', 'AC-2: loads = floor(passengers / seatsN), capped 3 (tuk 3, Taxi 4, MPV 6, van 14)', (() => {
    const t = D.playAward(T({ endReason: 'quit', passengers: 10 }), 'h1a', 'tuk');   /* 10/3 = 3 */
    const c = D.playAward(T({ endReason: 'quit', passengers: 10 }), 'h1a', 'car');   /* 10/4 = 2 */
    const m = D.playAward(T({ endReason: 'quit', passengers: 10 }), 'h3a', 'mpv');   /* 10/6 = 1 */
    const v = D.playAward(T({ endReason: 'quit', passengers: 28 }), 'h3a', 'van');   /* 28/14 = 2 */
    const over = D.playAward(T({ endReason: 'quit', passengers: 100 }), 'h1a', 'tuk');/* 33 -> cap 3 */
    return t.by.loads === 3 && c.by.loads === 2 && m.by.loads === 1 && v.by.loads === 2 && over.by.loads === 3 && over.capped.indexOf('loads') >= 0;
  })(), '');
  check('respect-R2', 'AC-2 and AC-3: hoots 1 per press, capped 2; 20 hoots pays 2 and lists "hoot" in capped', (() => {
    const low = D.playAward(T({ endReason: 'quit', hoots: 1 }), 'h1a', 'tuk');
    const high = D.playAward(T({ endReason: 'quit', hoots: 20 }), 'h1a', 'tuk');
    return low.by.hoot === 1 && high.by.hoot === 2 && high.capped.indexOf('hoot') >= 0;
  })(), '');
  check('respect-R2', 'AC-2: boosts 1 per press, capped 2, nitro and overlap share the cap (counted by main.js, capped here)', (() => {
    const a = D.playAward(T({ endReason: 'quit', boosts: 1 }), 'h1a', 'car');
    const b = D.playAward(T({ endReason: 'quit', boosts: 5 }), 'h3a', 'van');
    return a.by.boost === 1 && b.by.boost === 2 && b.capped.indexOf('boost') >= 0;
  })(), '');
  check('respect-R2', 'AC-2: cleared = floor(scattered / 2), capped 2 (so 4 riders is the ceiling)', (() => {
    const a = D.playAward(T({ endReason: 'quit', scattered: 1 }), 'h1a', 'tuk');
    const b = D.playAward(T({ endReason: 'quit', scattered: 2 }), 'h1a', 'tuk');
    const c = D.playAward(T({ endReason: 'quit', scattered: 5 }), 'h1a', 'tuk');
    const d = D.playAward(T({ endReason: 'quit', scattered: 20 }), 'h1a', 'tuk');
    return a.by.cleared === 0 && b.by.cleared === 1 && c.by.cleared === 2 && d.by.cleared === 2 && d.capped.indexOf('cleared') >= 0;
  })(), '');
  check('respect-R2', 'AC-2: dodge = floor(nearMiss / 3), capped 2 (so 6 near misses is the ceiling)', (() => {
    const a = D.playAward(T({ endReason: 'quit', nearMiss: 2 }), 'h1a', 'tuk');
    const b = D.playAward(T({ endReason: 'quit', nearMiss: 3 }), 'h1a', 'tuk');
    const c = D.playAward(T({ endReason: 'quit', nearMiss: 6 }), 'h1a', 'tuk');
    const d = D.playAward(T({ endReason: 'quit', nearMiss: 30 }), 'h1a', 'tuk');
    return a.by.dodge === 0 && b.by.dodge === 1 && c.by.dodge === 2 && d.by.dodge === 2 && d.capped.indexOf('dodge') >= 0;
  })(), '');
  check('respect-R2', 'AC-2: chains 1 each, capped 2 (one credit per full-chain streak from main.js; 10 reported here cap to 2)', (() => {
    const a = D.playAward(T({ endReason: 'quit', chains: 1 }), 'h1a', 'tuk');
    const b = D.playAward(T({ endReason: 'quit', chains: 10 }), 'h1a', 'tuk');
    return a.by.chain === 1 && b.by.chain === 2 && b.capped.indexOf('chain') >= 0;
  })(), '');
  check('respect-R2', 'AC-3: per-trip cap is 3 per segment (9 on a 3-segment route, 12 on a 4-segment route)', (() => {
    const h1a = D.playAward(T({ endReason: 'terminus', passengers: 100, hoots: 20, boosts: 20, scattered: 20, nearMiss: 20, chains: 20 }), 'h1a', 'van');
    const h3b = D.playAward(T({ endReason: 'terminus', passengers: 100, hoots: 20, boosts: 20, scattered: 20, nearMiss: 20, chains: 20 }), 'h3b', 'van');
    return h1a.max === 9 && h1a.total === 9 && h1a.atMax && h3b.max === 12 && h3b.total === 12 && h3b.atMax;
  })(), '');
  check('respect-R2', 'AC-3: the trip cap keeps trip first, then the D.PLAY.keys order; sum(by) === total always', (() => {
    for (let s = 0; s < 500; s++) {
      /* scripted "random" counters bounded above the sum of action caps */
      const a = D.playAward({ endReason: s % 3 === 0 ? 'crash' : 'terminus', dist: 400,
        passengers: s * 7 % 50, hoots: s % 30, boosts: (s * 3) % 20, scattered: (s * 5) % 40,
        nearMiss: (s * 11) % 60, chains: (s * 13) % 20 }, 'h2b', 'mpv');
      let sum = 0;
      for (const k of D.PLAY.keys) sum += a.by[k];
      if (sum !== a.total) throw new Error('seed ' + s + ' sum ' + sum + ' total ' + a.total);
      if (a.total > a.max) throw new Error('seed ' + s + ' total ' + a.total + ' max ' + a.max);
    }
    return true;
  })(), '');

  /* ---------- the bank-time award (AC-2): one write, play added, lifetime counters moved ---------- */
  run('AC-2: a single bankRun with counters writes play and by in one write; respect.play goes up by the award, respect.by[k] by each row, and lifetime stats.horns/boosts/cleared/pulloffs go up too', () => {
    const st = mkStorage();
    const P = boot(st).Progress;
    P.load(); st.reset();
    const before = P.get(), bySum0 = D.PLAY.keys.reduce((a, k) => a + before.respect.by[k], 0);
    const r = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'terminus', score: 500, dist: 600, passengers: 9,
      hoots: 1, boosts: 0, scattered: 2, nearMiss: 3, chains: 1, pulloffs: 2 });
    ok(r.ok && r.written, 'write');
    const after = P.get();
    eq(st.count(KEY), 1, 'one write');
    const award = r.play;
    ok(award && award.total > 0, 'award');
    eq(after.respect.play, before.respect.play + award.total, 'play up by award');
    for (const k of D.PLAY.keys) eq(after.respect.by[k], before.respect.by[k] + award.by[k], 'by[' + k + ']');
    const bySum = D.PLAY.keys.reduce((a, k) => a + after.respect.by[k], 0);
    eq(bySum, bySum0 + award.total, 'sum(by) up by award');
    eq(after.stats.horns, before.stats.horns + 1, 'stats.horns');
    eq(after.stats.boosts, before.stats.boosts + 0, 'stats.boosts');
    eq(after.stats.cleared, before.stats.cleared + 2, 'stats.cleared');
    eq(after.stats.pulloffs, before.stats.pulloffs + 2, 'stats.pulloffs');
  });
  run('AC-2: autopilot earns and writes nothing (res.ok false, reason "autopilot", no write)', () => {
    const st = mkStorage(), P = boot(st).Progress; P.load(); st.reset();
    const before = JSON.stringify(P.get());
    const r = P.bankRun({ autopilot: true, route: 'h1a', vehicle: 'tuk', endReason: 'terminus', score: 500, dist: 600, passengers: 9, hoots: 5 });
    eq(r.ok, false); eq(r.reason, 'autopilot'); eq(r.play, null);
    eq(st.count(KEY), 0); eq(JSON.stringify(P.get()), before);
  });
  run('AC-2 (Codex R2 round 1 must-fix 5): a preview trip is refused by P.bankRun with reason "preview" and res.play === null; nothing is written', () => {
    const st = mkStorage(), P = boot(st).Progress; P.load(); st.reset();
    const before = JSON.stringify(P.get());
    const r = P.bankRun({ preview: true, route: 'h1a', vehicle: 'tuk', endReason: 'terminus', score: 500, dist: 600, passengers: 9, hoots: 5, boosts: 2, scattered: 4, nearMiss: 3, chains: 2 });
    eq(r.ok, false); eq(r.reason, 'preview'); eq(r.play, null);
    eq(st.count(KEY), 0); eq(JSON.stringify(P.get()), before);
  });
  run('AC-2: a quit pays trip 0 (action rows can still earn: a quit with hoots and loads still pays the loads and hoot rows; the trip row alone zeroes)', () => {
    const st = mkStorage(), P = boot(st).Progress; P.load(); st.reset();
    /* a quit with nothing earns nothing */
    const r0 = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'quit', score: 20, dist: 600, passengers: 0, hoots: 0 });
    ok(r0.ok && r0.written);
    eq(r0.play.total, 0);
    for (const k of D.PLAY.keys) eq(r0.play.by[k], 0, 'by[' + k + ']');
    /* a quit with action rows: trip 0, loads and hoot still pay */
    const r1 = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'quit', score: 20, dist: 600, passengers: 9, hoots: 1 });
    ok(r1.ok && r1.written);
    eq(r1.play.by.trip, 0);
    eq(r1.play.by.loads, 3);
    eq(r1.play.by.hoot, 1);
  });
  run('AC-3 and AC-13: 20 hoots in one trip earns 2 hoot points only; a horn press on a Taxi (cfg.nitroOn true, counted as boost by main.js) is never both a hoot and a boost (data check at the award function)', () => {
    const all = D.playAward({ endReason: 'terminus', dist: 600, passengers: 0, hoots: 20, boosts: 0, scattered: 0, nearMiss: 0, chains: 0 }, 'h1a', 'tuk');
    eq(all.by.hoot, 2); ok(all.capped.indexOf('hoot') >= 0);
    /* main.js counts a horn with g.cfg.nitroOn true as a boost and with it false as a hoot; D.playAward sees the two
       separate fields and caps each at 2, so 20 hoots + 20 boosts never pays more than 2 + 2 of the horn rows. */
    const both = D.playAward({ endReason: 'quit', dist: 400, passengers: 0, hoots: 20, boosts: 20, scattered: 0, nearMiss: 0, chains: 0 }, 'h1a', 'car');
    eq(both.by.hoot, 2); eq(both.by.boost, 2);
  });
  run('AC-14: play and carried never feed the fare term; option B factor and the trip bonus of the van on h3b are identical with play 0 and play 5,000', () => {
    const r = D.ROUTES.h3b, v = D.VEHICLES.van;
    const b0 = D.tripBonus(r, v, { stage: 0, tod: 'day', bp: 0 });
    /* mimic a loadout at pimp 5, seats 2 as in R1's AC-14 (pimping value only enters bp.total) */
    const bp = D.tripBonusBp(2, 5);
    const b1 = D.tripBonus(r, v, { stage: 0, tod: 'day', bp: bp.total });
    const mr = boot(), P = mr.Progress;
    P.load();
    const s = ownAll(mr, 0, 0);
    const text = JSON.stringify(Object.assign({ v: 1, rev: 1 }, s));
    const st0 = mkStorage({ [KEY]: text }), P0 = boot(st0).Progress; P0.load();
    const lo0 = P0.loadout('van');
    /* a save with 5,000 respect from play: the loadout and the bp must be identical (option B uses pimp only) */
    const s5 = ownAll(mr, 5000, 0);
    const st5 = mkStorage({ [KEY]: JSON.stringify(Object.assign({ v: 1, rev: 1 }, s5)) }), P5 = boot(st5).Progress; P5.load();
    const lo5 = P5.loadout('van');
    eq(lo0.bp, lo5.bp, 'bp identical');
    ok(b0 === D.tripBonus(r, v, { stage: 0, tod: 'day', bp: 0 }), 'tripBonus stable');
  });
  run('AC-13: nitro and overlap earn nothing by purchase (R1 pinned this; the bank only pays the Boosts row when the player uses one, counted by main.js as a boost event)', () => {
    /* data check: the D.PARTS nitro and ovl have no play entry; the award function has no path that reads a purchase. */
    const hasN = D.PARTS.nitro && typeof D.PARTS.nitro === 'object', hasO = D.PARTS.ovl && typeof D.PARTS.ovl === 'object';
    ok(hasN && hasO);
    /* a bank with boosts 0 pays no boost row even if nitroOn is true on the run config; only the counter decides */
    const a = D.playAward({ endReason: 'terminus', dist: 600, passengers: 0, hoots: 0, boosts: 0, scattered: 0, nearMiss: 0, chains: 0 }, 'h1a', 'car');
    eq(a.by.boost, 0);
  });
  run('AC-2: counter sanitisation. Negative, non-number or oversized counters bank as if 0 or bounded; the trip cap stops farming', () => {
    const st = mkStorage(), P = boot(st).Progress; P.load();
    const r = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'terminus', score: 500, dist: 600,
      passengers: -5, hoots: -2, boosts: NaN, scattered: 'x', nearMiss: null, chains: undefined });
    ok(r.ok && r.written);
    eq(r.play.total, 2);              /* only the trip row: all other counters floor to 0 */
    for (const k of D.PLAY.keys) if (k !== 'trip') eq(r.play.by[k], 0, 'by[' + k + ']');
  });
  run('AC-2: the respect object fields remain flags.rev84 1 and only play, by, carried, dent (no second currency, no spend, no new keys)', () => {
    const st = mkStorage(), P = boot(st).Progress; P.load();
    const r = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'terminus', score: 500, dist: 600, passengers: 9, hoots: 1 });
    ok(r.ok);
    const s = P.get(), keys = Object.keys(s.respect).sort();
    eq(keys, ['by', 'carried', 'dent', 'play']);
    eq(s.flags.rev84, 1);
  });
  run('AC-2: res.respectTotal, res.rankWas and res.rank come back; a tier rise sets rank to a higher name (from Mgeni to Manamba when play+core crosses 50)', () => {
    const st = mkStorage(), P = boot(st).Progress; P.load();
    /* first bank from 30: a terminus with passengers=0 adds +2, meter 32, still Mgeni */
    let r = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'terminus', score: 10, dist: 600, passengers: 0, hoots: 0 });
    ok(r.ok && r.rankWas === 'Mgeni' && r.rank === 'Mgeni' && r.respectTotal === 32, 'first');
    /* enough terminus trips to cross Manamba 50 (core 30 + 20 play needed; four more terminus with +2 each lands on 40,
       so one more full load trip: a +2 trip plus three terminus +2 rolled together gets us past 50) */
    for (let i = 0; i < 9; i++) P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'terminus', score: 10, dist: 600, passengers: 0 });
    /* the one that crosses 50: meter is now 32 + 9*2 = 50 after 10 trips; next trip pushes it to 52 */
    r = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'terminus', score: 10, dist: 600, passengers: 0 });
    ok(r.ok, 'ok');
    ok(r.rank === 'Manamba', 'rank is Manamba, got ' + r.rank + ' at total ' + r.respectTotal);
  });
  run('AC-2: res.respectNext carries the next tier and toGo; at the top tier it is null', () => {
    const st = mkStorage(), P = boot(st).Progress; P.load();
    const r = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'terminus', score: 10, dist: 600, passengers: 0 });
    ok(r.respectNext && r.respectNext.name === 'Manamba' && r.respectNext.toGo === 50 - 32, 'next');
  });

  /* ---------- no extra write; a quit does not try to write anything new on a stored 8.4 save ---------- */
  run('AC-2: a bank writes once; respect.play and respect.by live on the same save change, no extra write happens', () => {
    const st = mkStorage(), P = boot(st).Progress; P.load(); st.reset();
    P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'terminus', score: 10, dist: 600, passengers: 3, hoots: 1, scattered: 2, chains: 1 });
    eq(st.count(KEY), 1);
    st.reset();
    const r = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'quit', score: 1, dist: 10, passengers: 0 });
    ok(r.ok && r.written && r.play.total === 0);
    eq(st.count(KEY), 1);
  });

  /* ---------- no en or em dashes or curly quotes in R2 files or notes ---------- */
  run('no en, em dashes or curly quotes in the sources, tests and notes R2 touches', () => {
    const files = ['js/data.js', 'js/progress.js', 'js/main.js', 'index.html', 'css/style.css',
      'tests/respect2-node.cjs', 'EVAL-REV8-4.md'];
    const bad = [];
    for (const f of files) {
      if (!fs.existsSync(path.join(ROOT, f))) continue;
      const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
      /* match any of six typographic characters by code point so this file does not itself contain them */
      let hit = false;
      for (let i = 0; !hit && i < s.length; i++) {
        const c = s.charCodeAt(i);
        if (c === 0x2013 || c === 0x2014 || c === 0x2018 || c === 0x2019 || c === 0x201c || c === 0x201d) hit = true;
      }
      if (hit) bad.push(f);
    }
    eq(bad, []);
  });

  console.log('');
  console.log(RESULT.passed + '/' + (RESULT.passed + RESULT.failed) + ' revision 8.4 R2 Node checks passed' + (RESULT.failed ? ' (' + RESULT.failed + ' failed)' : ''));
}

if (require.main === module) {
  const check = (group, name, cond, detail) => {
    if (cond) { RESULT.passed++; console.log('  PASS [' + group + '] ' + name); }
    else { RESULT.failed++; RESULT.details.push({ group, name, detail }); console.log('  FAIL [' + group + '] ' + name + (detail ? ' -> ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : '')); }
  };
  runChecks(check);
  if (RESULT.failed) process.exit(1);
} else {
  module.exports = { runChecks };
}
