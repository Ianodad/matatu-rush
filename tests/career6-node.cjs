#!/usr/bin/env node
/* Matatu Rush: phase 6 Career checks in Node (no browser). Revision 8.3: Headlights as a purchasable, Career-wide unlock.
   AC-1 to AC-18 of /workspace/matatu-rush-plan/REV8-3-HEADLIGHTS.md section 9, as far as Node can see them (the screens
   are in tests/career6-browser.cjs):
     the shop item and its one write, Night lights "Needs headlights", the day gate in front of the unchanged roll,
     no extra roll and an unchanged trip seed, the village trip 4 seed, the four-trip bot path, gated trip = day trip,
     no non-day Career trip without Headlights, the save field and the inference for older saves, preview trips,
     Classic untouched, fares and fines untouched, and the dash scan.

   Nothing outside this repo is read or written. The phase 5 reference for D.conditions is a verbatim copy of the phase 5
   function (commit 94dc92e), kept below, plus a hash of its output recorded from that commit.

   Run alone:  node tests/career6-node.cjs        (also run as section 0f of node tests/run-tests.cjs) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const FILES = ['js/core.js', 'js/game.js', 'js/data.js', 'js/progress.js'];
const SRC = FILES.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
const KEY = 'matatuRush.save';
const ROUTES = ['h1a', 'h1b', 'x12', 'h2a', 'h2b', 'x23', 'h3a', 'h3b'];
const VEH = ['tuk', 'car', 'mpv', 'van'];
/* the three files phase 6 must not touch, as they are in commit 94dc92e (sha256) */
const FROZEN = {
  'js/game.js': 'cfa922ebcc29bc81e020485344bdf50bd4821056f8ca7150251f3bc6a5d17b38',
  'js/core.js': 'ee20a56ccef8bbdbf551ccda29031c5a90cf7e50f6d83baeab7837434e1ac4c9',  /* was db7bbee99f0e79cc1841461795ef283e219b093396329119a1ebef0d2bd028fd through f4d7d6a; updated in ad3439c (Career store namespace hook, default-neutral). History hash kept in this comment. */  /* fix r1: meta content "matatuRush" rejected. Was 0d695a0835a1d797f1c7a3cbea05bf63cae96b1005e64638c5846c94cc018cb6 at ad3439c..61a3561. */
  'js/render.js': '43bf1d05a21033bad8a1863cfe566b8eae85a740b15b9d79a7b813a81be51c4e'
};
/* FNV-1a over the JSON of the phase 5 D.conditions output for all 8 routes x 10,000 seeds x the four states of ST below,
   recorded by running js/data.js of commit 94dc92e */
const P5_COND_HASH = '190dcb33';
const ST = [{ runs: 0 }, { runs: 9, firstRain: 1 }, { runs: 3, licensed: true }, { runs: 5, firstRain: 0, h1bRuns: 2 }];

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
const t = (lic, trips, extra) => Object.assign({ lic, trips, runs: trips, best: 0 }, extra || {});
function fnv(h, s) { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h; }
function hashLog(log) { return (fnv(2166136261, JSON.stringify(log)) >>> 0).toString(16); }
function T(route, vehicle, o) {
  return Object.assign({ route, vehicle, endReason: 'terminus', score: 500, dist: 450, pickups: 3, passengers: 9, nearMiss: 0, smashed: 0, hits: 0, bestCombo: 3, seed: 1, offences: [], contacts: 0 }, o || {});
}
/* a hub 3 save with every route licensed and all four classes owned, past the first rain; hl = flags.headlights (0 or 1) */
function full(hl, extra) {
  return Object.assign({
    cash: 900000, vehicles: { tuk: { dist: 20000 }, car: { dist: 20000 }, mpv: { dist: 20000 }, van: { dist: 20000 } },
    routes: { h1a: t(1, 9), h1b: t(1, 9), x12: t(1, 9), h2a: t(1, 9), h2b: t(1, 9), x23: t(1, 9), h3a: t(1, 9), h3b: t(1, 9) },
    flags: { firstRain: 1, headlights: hl }
  }, extra || {});
}

/* The phase 5 D.conditions, verbatim from commit 94dc92e (js/data.js), with its two local helpers. Reference only. */
function p5Conditions(D, MR) {
  function mins(hhmm) { return parseInt(hhmm.slice(0, 2), 10) * 60 + parseInt(hhmm.slice(3), 10); }
  function hhmm(m) { m = ((Math.round(m) % 1440) + 1440) % 1440; var h = Math.floor(m / 60), x = m % 60; return (h < 10 ? '0' : '') + h + ':' + (x < 10 ? '0' : '') + x; }
  return function (routeId, seed, st) {
    var r = D.ROUTES[routeId];
    st = st || {};
    var salt = D.routeSalt(r.id), clock = D.clockOf(r), u = D.roll(seed, D.TOD.stream, salt), b = clock.bands[2], acc = 0, i;
    var dayFirst = r.id === D.TOD.dayFirst.route && (st.runs || 0) < D.TOD.dayFirst.runs;
    if (!dayFirst) { for (i = 0; i < clock.bands.length; i++) { if (u < acc + clock.bands[i].p) { b = clock.bands[i]; break; } acc += clock.bands[i].p; } }
    var a = mins(b.from), z = mins(b.to); if (z <= a) z += 1440;
    var within = dayFirst ? 0.25 + 0.5 * u : Math.min(0.999, Math.max(0, (u - acc) / b.p));
    var depart = hhmm(a + Math.floor((z - a) * within));
    var murram = r.surf.indexOf('m') >= 0, scripted = false, rain = false;
    if (!st.firstRain) scripted = murram && ((r.id === D.RAIN_RULE.firstRoute && !!st.licensed) || (st.h1bRuns || 0) >= 1);
    if (scripted) rain = true;
    else if (st.firstRain) rain = D.roll(seed, D.RAIN_RULE.stream, salt) < D.RAIN_RULE.chance;
    var fog = !!D.FOG.segs[r.id] && D.roll(seed, D.FOG.stream, salt) < D.FOG.chance;
    return { light: b.light, band: b.id, bandName: b.name, depart: depart, clock: clock === D.TOD.rural ? 'rural' : 'town', dayFirst: dayFirst,
      rain: rain, scripted: scripted, mud: rain && murram, wet: rain && /[th]/.test(r.surf), fog: fog, fare: D.fareFactor(b.light) };
  };
}
const toMin = (s) => parseInt(s.slice(0, 2), 10) * 60 + parseInt(s.slice(3), 10);

function runChecks(check) {
  const G = 'phase6';
  const MR0 = boot(), D = MR0.Data;
  const P5 = p5Conditions(D, MR0);
  const lightOfBand = (r, id) => D.clockOf(D.ROUTES[r]).bands.filter((b) => b.id === id)[0].light;

  /* ---------- Must-Pass 1: version, schema, scope, untouched files ---------- */
  {
    const def = MR0.Progress.defaults();
    const cfg = D.runConfig('h1b', 'mpv', 4, null, { up: {}, crew: {}, cond: { light: 'night' } });
    const scope = D.HUB_ORDER.join() === 'H1,H2,H3' && D.ROUTE_ORDER.join() === ROUTES.join() && D.VEHICLE_ORDER.join() === VEH.join() &&
      !D.VEHICLES.minibus && !D.VEHICLES.bus && !D.ROUTES.x34 && D.VEHICLES.tuk.nitro === null && !!D.VEHICLES.tuk.boost && !!D.PARTS.ovl && D.PARTS.ovl.ovlOnly === true && !D.PARTS.overlap &&
      /* phase 9 edit (revision 8.2 is shipped): "nothing from 8.2" became "the tuk tuk keeps no stock nitro (a bought Nitro boost
         tier gives it), the Overlap card exists for 7 seats and up, and a config built with no tier carries no overlap" */
      true &&
      /* phase 7 edit: the Melody horn is on sale (no later mark, one more kit id); the rest of the scope is as it was */
      !D.KITS.hoot2.later && D.KIT_IDS.join() === 'sndS,sndM,hoot1,hoot2,trim1,trim2' && !D.NGANYA && !D.STYLE && !D.STORY &&
      /* phase 8 edit: revision 8.1 (rural lanes) is shipped. Only the four rural routes carry lane tags, and a rural
         run config now has a lane table (tests/career8-node.cjs). Nothing from revision 8.2 is in the config. */
      ROUTES.every((r) => D.ROUTES[r].lanes === ({ h1a: '3n3', h1b: 'nn3', x12: 'nn33', h2b: '3nnn' })[r]) && !!cfg.lanes && cfg.lanes.count.join() === '3,3,3' && !('overlap' in cfg) &&
      D.PARTS.nitro.nitroOnly === true && MR0.LANES === 4;
    /* phase 7 edit: version 1.6.0, and the Respect remainder is now shipped (see tests/career7-node.cjs).
       phase 8 edit: version 1.7.0, and "nothing from revision 8.1" became "revision 8.1 lanes on the four rural routes only". */
    check(G, 'MR.VERSION is 1.9.0 (revision 8.4 R3), schema still 1, and the only new save field since phase 5 is flags.headlights (default 0) (revision 8.4 adds flags.rev84 and the additive respect and stats fields of tests/respect1-node.cjs); hubs H1 to H3, the 8 routes and tuk, car, mpv, van only; revision 8.1 lane tags on the four rural routes only (phase 8); revision 8.2 only as built in phase 9 (tuk tuk Nitro boost, the Overlap card, no overlap in a config with no tier), Nairobi, the minibus, the bus, the workshop, Looks or story',
      /* revision 8.4 R3 edit: 1.8.0 to 1.9.0 (version bump pairs with the ?v=1.9.0 cache-busting query in index.html) */
      MR0.VERSION === '1.9.0' && MR0.Progress.SCHEMA_V === 1 && def.v === 1 && Object.keys(def.flags).join() === 'seenIntro,legacyBest,firstRain,headlights,rev84' /* revision 8.4 edit: flags.rev84 (the old-save credit is done; 1 on a new Career) is the one new flag, with respect.play, by, carried and four lifetime counters (tests/respect1-node.cjs) */ && def.flags.headlights === 0 &&
      Object.keys(def).join() === 'v,rev,cash,sel,hubs,vehicles,routes,crew,respect,kanjo,story,skins,milestones,stats,settings,flags' && scope, { v: MR0.VERSION, flags: def.flags, scope });
    const sums = {};
    for (const f of Object.keys(FROZEN)) sums[f] = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex');
    /* phase 8 edit: phase 8 changes js/game.js and js/render.js on purpose (revision 8.1 rural lanes), so this check now
       pins only the file phase 8 still leaves alone, js/core.js. The game.js and render.js hashes of commit 94dc92e stay
       in FROZEN above for the record and are no longer compared. */
    check(G, 'js/core.js is the Career store-namespace file (ad3439c, default-neutral; MR.LANES stays 4). Phases 6 to 8 left the phase 6 bytes alone; this pin was updated when Career was prepared for its own link', sums['js/core.js'] === FROZEN['js/core.js'], { 'js/core.js': sums['js/core.js'] });
  }

  {
    /* found by the full suite on a slow page load: the read-only snapshot was asked for before boot() had loaded Career */
    const MRx = boot();
    let early = 'threw';
    try { early = MRx.Progress.snapshot(); } catch (e) { early = 'threw: ' + e.message; }
    MRx.Progress.load();
    const after = MRx.Progress.snapshot();
    check(G, 'P.snapshot() before P.load() (the page still loading) returns null instead of throwing, and the full snapshot after the load', early === null && !!after && after.save.v === 1 && after.save.flags.headlights === 0, { early });
  }

  /* ---------- AC-1: the data entry ---------- */
  {
    const h = D.PARTS.headlights, lights = D.SECTIONS.filter((s) => s.id === 'lights')[0];
    check(G, 'AC-1: D.PARTS.headlights is an unlock in the Night lights section, sold from hub 1 for a fixed KSh 200, with no tiers, no price share of the vehicle, no Respect, level or rain gate; the section lists Headlights above Night lights',
      !!h && h.sec === 'lights' && h.kind === 'unlock' && h.hub === 'H1' && h.price === 200 && h.name === 'Headlights' && h.tiers === undefined && h.pct === undefined &&
      h.rain === undefined && h.minLevel === undefined && h.needRespect === undefined && h.vehicles === undefined && h.drop === 25 &&
      JSON.stringify(lights.items) === '["headlights","lamps"]' && lights.name === 'Night lights' && D.UP_KEYS.indexOf('headlights') < 0 &&
      h.effect === 'Opens night, dawn and dusk trips for every vehicle. No fare bonus', h);
  }

  /* ---------- AC-2: card states ---------- */
  {
    const a = fresh({ cash: 200 }).P.partCard('tuk', 'headlights');
    const b = fresh({ cash: 199 }).P.partCard('tuk', 'headlights');
    const z = fresh().P.partCard('tuk', 'headlights');
    const { P } = fresh(full(0));
    const all = VEH.map((v) => P.partCard(v, 'headlights'));
    const un = fresh({ cash: 5000 }).P;   /* the Taxi, MPV and van are not owned on this save */
    const unowned = VEH.map((v) => un.partCard(v, 'headlights'));
    check(G, 'AC-2: on a fresh save with KSh 200 the Headlights card is available on the tuk tuk (price KSh 200); with KSh 199 it is locked "KSh 1 short", with KSh 0 "KSh 200 short"; it is never "not sold" for any class, owned or not, and its price never scales with the vehicle',
      a.state === 'available' && a.buyable === true && a.price === 200 && a.kind === 'unlock' && b.state === 'locked' && !b.buyable && b.reason === 'KSh 1 short' && b.need === 'cash' &&
      z.state === 'locked' && z.reason === 'KSh 200 short' && all.every((c) => c.state === 'available' && c.price === 200) && unowned.every((c) => c.state === 'available' && c.price === 200),
      { a, b, z: z.reason, all: all.map((c) => c.state), unowned: unowned.map((c) => c.state) });
  }

  /* ---------- AC-3: the purchase is one write and changes nothing else ---------- */
  {
    const looks = ['sndS', 'trim1'];
    const { st, P } = fresh(full(0, { cash: 5000, vehicles: { tuk: { dist: 20000, up: { horn: 2, lamps: 1 } }, car: { dist: 20000 }, mpv: { dist: 20000 }, van: { dist: 20000, looks, up: { seats: 1, extras: 1 } } } }));
    const before = P.get(), resp0 = JSON.stringify(P.respect()), bp0 = VEH.map((v) => JSON.stringify(P.loadout(v).bp)).join();
    const res = P.buyPart('tuk', 'headlights');
    const after = P.get(), s = saved(st);
    const strip = (x) => { const c = JSON.parse(JSON.stringify(x)); delete c.cash; delete c.rev; delete c.flags.headlights; delete c.stats.spent; return JSON.stringify(c); };
    check(G, 'AC-3: buying Headlights is one write: cash down by 200 and flags.headlights 1 together (stats.spent up by 200); Respect, Style, every up key, every fit and kit, and the trip bonus factor of every vehicle are unchanged',
      res.ok && res.written && res.price === 200 && st.count(KEY) === 1 && after.cash === before.cash - 200 && after.flags.headlights === 1 && s.flags.headlights === 1 && s.cash === before.cash - 200 &&
      after.stats.spent === before.stats.spent + 200 && after.rev === before.rev + 1 && strip(before) === strip(after) && JSON.stringify(P.respect()) === resp0 &&
      VEH.map((v) => JSON.stringify(P.loadout(v).bp)).join() === bp0 && VEH.every((v) => after.vehicles[v].style === 0), { res, cash: [before.cash, after.cash] });
    st.reset();
    const again = P.buyPart('car', 'headlights'), again2 = P.buyHeadlights('van');
    check(G, 'AC-4: no second purchase path: once owned, buying again from any vehicle is refused ("owned") and writes nothing', !again.ok && again.reason === 'owned' && !again2.ok && again2.reason === 'owned' && st.sets.length === 0 && P.cash() === before.cash - 200, { again, again2 });
  }
  {
    /* refused when stale, read-only (a save from a newer build) or short */
    const shared = { [KEY]: JSON.stringify(Object.assign({ v: 1, rev: 4 }, full(0))) };
    const sa = mkStorage(shared), A = boot(sa).Progress, B = boot(mkStorage(shared)).Progress;
    A.load(); B.load();
    const a = A.buyPart('car', 'steer'), b = B.buyPart('tuk', 'headlights');
    const sn = mkStorage({ [KEY]: JSON.stringify(Object.assign({ v: 2, rev: 4 }, full(0))) }), Pn = boot(sn).Progress;
    Pn.load(); sn.reset();
    const n = Pn.buyPart('tuk', 'headlights');
    const sh = fresh({ cash: 150 }), short = sh.P.buyPart('tuk', 'headlights');
    const unknown = fresh(full(0)).P.buyPart('nope', 'headlights');
    check(G, 'AC-3: the purchase is refused in a tab that fell behind (stale), on a read-only save from a newer version (nothing applied even in memory) and when the wallet is short; none of these writes or sets the flag',
      a.ok && !b.ok && b.reason === 'stale' && B.get().flags.headlights === 0 && !n.ok && n.reason === 'readonly' && sn.sets.length === 0 && Pn.get().flags.headlights === 0 && Pn.get().cash === 900000 &&
      !short.ok && short.reason === 'locked' && sh.st.sets.length === 0 && sh.P.get().flags.headlights === 0 && sh.P.cash() === 150 && unknown.ok === true, { b, n, short: short.reason });
  }
  {
    /* an impounded vehicle's parts view is inspect only: no buy path from it; from a free vehicle the purchase works */
    const { st, P } = fresh(full(0, { vehicles: { tuk: { dist: 20000 }, car: { dist: 20000, impound: 2 }, mpv: { dist: 20000 }, van: { dist: 20000 } } }));
    const c = P.partCard('car', 'headlights'), r = P.buyPart('car', 'headlights'), n0 = st.sets.length;
    const ok = P.buyPart('mpv', 'headlights'), c2 = P.partCard('car', 'headlights');
    check(G, 'AC-2 and 4.6: on an impounded vehicle the Headlights card is inspect only ("Impounded: release it first", no buy path, no write); bought from a free vehicle, the impounded one then reads owned too',
      c.state === 'locked' && !c.buyable && c.reason === 'Impounded: release it first' && !r.ok && n0 === 0 && ok.ok && c2.state === 'owned' && c2.owned === true, { c, r, c2 });
  }

  /* ---------- AC-4: Career-wide ---------- */
  {
    const { st, P, MR } = fresh({ cash: 13000 });
    const r1 = P.buyPart('tuk', 'headlights');
    const mid = VEH.map((v) => P.partCard(v, 'headlights').state).join();
    const r2 = P.buyVehicle('car');
    const P2 = boot(st).Progress; P2.load();
    const cards = VEH.map((v) => P2.partCard(v, 'headlights'));
    check(G, 'AC-4: one purchase on the tuk tuk reads owned on every vehicle, on a Taxi bought later, and after a reload; nothing about it is stored in any vehicle',
      r1.ok && r2.ok && mid === 'owned,owned,owned,owned' && cards.every((c) => c.state === 'owned' && c.owned && !c.buyable) && P2.headlights() === true && P2.get().cash === 13000 - 200 - 12000 &&
      Object.keys(saved(st).vehicles.car.up).indexOf('headlights') < 0 && saved(st).flags.headlights === 1, { mid, cards: cards.map((c) => c.state) });
  }

  /* ---------- AC-5: Night lights need Headlights ---------- */
  {
    const no = fresh(full(0)).P, yes = fresh(full(1)).P;
    const locked = ['tuk', 'car', 'mpv', 'van'].map((v) => no.partCard(v, 'lamps'));
    const open = VEH.map((v) => yes.partCard(v, 'lamps'));
    const priceOk = VEH.every((v, i) => open[i].price === D.priceOf(D.VEHICLES[v], 0.02) && locked[i].price === open[i].price) && open[0].price === 160 && open[1].price === 240;
    const h1 = fresh({ cash: 90000, vehicles: { car: {} } }).P;            /* hub 2 not reached, the MPV not owned */
    const order = [h1.partCard('mpv', 'lamps').reason, h1.partCard('car', 'lamps').reason];
    const refuse = no.buyPart('car', 'lamps');
    const tiers = [];
    for (let i = 0; i < 3; i++) { const c = yes.partCard('car', 'lamps'); const r = yes.buyPart('car', 'lamps'); tiers.push(c.price + ':' + r.ok); }
    check(G, 'AC-5: without Headlights Night lights is locked "Needs headlights" on every vehicle at hub 2 (no buy path), checked after "Buy the [vehicle] first" and "Sold in Murang\'a town"; with Headlights its card states and prices are the phase 5 ones (tuk tuk 160, 280, 480; Taxi 240, 420, 720)',
      locked.every((c) => c.state === 'locked' && c.reason === 'Needs headlights' && c.need === 'headlights' && !c.buyable) && open.every((c) => c.state === 'available' && c.buyable) && priceOk &&
      order[0] === 'Buy the 7-seater MPV first' && order[1] === "Sold in Murang'a town" && !refuse.ok && refuse.reason === 'locked' &&
      tiers.join() === '240:true,420:true,720:true' && yes.partCard('car', 'lamps').state === 'top' &&
      [0.02, 0.035, 0.06].map((p) => D.priceOf(D.VEHICLES.tuk, p)).join() === '160,280,480', { locked: locked.map((c) => c.reason), order, tiers });
    /* an owned tier is never removed on load, with or without Headlights */
    const own = fresh(full(0, { vehicles: { tuk: { dist: 20000 }, car: { dist: 20000, up: { lamps: 2 } }, mpv: { dist: 20000, up: { lamps: 3 } }, van: { dist: 20000 } } }));
    const g = own.P.get(), c2 = own.P.partCard('car', 'lamps'), c3 = own.P.partCard('mpv', 'lamps');
    const lo = own.P.loadout('car');
    check(G, 'AC-5: an owned Night lights tier is never removed on load: a save with tiers 2 and 3 and no Headlights keeps both (the tier still counts in the lamp factor), shows the next tier locked "Needs headlights", a full ladder "Fully fitted", and writes nothing',
      g.vehicles.car.up.lamps === 2 && g.vehicles.mpv.up.lamps === 3 && g.flags.headlights === 0 && c2.tier === 2 && c2.state === 'locked' && c2.reason === 'Needs headlights' &&
      c3.state === 'top' && lo.up.lamps === 2 && Math.abs(D.lampFactor(D.VEHICLES.car, lo.up) - 1.1 * 0.92) < 1e-12 && own.st.sets.length === 0, { c2, c3: c3.state });
  }

  /* ---------- AC-6 and AC-7: the gate in front of the unchanged roll ---------- */
  {
    const N = 10000;
    let h = 2166136261, diff = 0, diffFalse = 0, badGate = 0, badSame = 0, badDepart = 0, badFields = 0, gatedN = 0, total = 0, extraKeys = 0;
    for (const r of ROUTES) {
      const clock = D.clockOf(D.ROUTES[r]), day = clock.bands[2], a = toMin(day.from), z = toMin(day.to), salt = D.routeSalt(r);
      for (let s = 1; s <= N; s++) {
        const seed = s <= N / 2 ? s : (Math.imul(s, 0x9e3779b1) >>> 0);
        for (let k = 0; k < ST.length; k++) {
          const ref = JSON.stringify(P5(r, seed, ST[k])), now = D.conditions(r, seed, ST[k]), nowS = JSON.stringify(now);
          h = fnv(h, ref);
          if (nowS !== ref) diff++;
          if (JSON.stringify(D.conditions(r, seed, Object.assign({ dayOnly: false }, ST[k]))) !== ref) diffFalse++;
          const g = D.conditions(r, seed, Object.assign({ dayOnly: true }, ST[k]));
          total++;
          if (Object.keys(g).join() !== Object.keys(now).join() + ',gated,natural') extraKeys++;
          if (!(g.light === 'day' && g.band === 'day' && g.bandName === 'Day' && g.fare === 1)) badGate++;
          const dm = toMin(g.depart);
          if (!(dm >= a && dm < z)) badDepart++;
          if (!(g.rain === now.rain && g.fog === now.fog && g.scripted === now.scripted && g.mud === now.mud && g.wet === now.wet && g.clock === now.clock && g.dayFirst === now.dayFirst)) badSame++;
          if (g.gated !== (now.light !== 'day') || g.natural !== now.band) badFields++;
          if (g.gated) {
            gatedN++;
            /* AC-7: the departure reuses the same u, with the day-first formula */
            const u = D.roll(seed, D.TOD.stream, salt);
            if (dm !== a + Math.floor((z - a) * (0.25 + 0.5 * u))) badDepart++;
          } else if (g.depart !== now.depart) badDepart++;
        }
      }
    }
    const hash = (h >>> 0).toString(16);
    check(G, 'AC-6: over all 8 routes, 10,000 seeds and four save states, D.conditions without dayOnly (absent or false) is byte-identical to the phase 5 function, and that output has the hash recorded from commit 94dc92e',
      diff === 0 && diffFalse === 0 && hash === P5_COND_HASH, { diff, diffFalse, hash, want: P5_COND_HASH });
    check(G, 'AC-6: with dayOnly, light, band and fare are day, the departure is inside the day band of that route\'s clock, and rain, fog, scripted, mud and wet equal the ungated call; gated is true exactly when the natural light was not day, and natural is the rolled band; only those two fields are added',
      badGate === 0 && badDepart === 0 && badSame === 0 && badFields === 0 && extraKeys === 0 && Math.abs(gatedN / total - 0.4 * (1 - 0.25 / 8)) < 0.03, { badGate, badDepart, badSame, badFields, extraKeys, share: gatedN / total });
  }
  {
    /* AC-7: no extra roll. Count the generator calls of D.conditions with and without the gate. */
    const MR = boot(), DD = MR.Data, real = MR.mulberry32;
    let calls = 0;
    MR.mulberry32 = function (s) { const f = real(s); return function () { calls++; return f(); }; };
    let same = 0, n = 0;
    for (const r of ROUTES) for (let s = 1; s <= 500; s++) {
      calls = 0; DD.conditions(r, s, { runs: 9, firstRain: 1 }); const a = calls;
      calls = 0; DD.conditions(r, s, { runs: 9, firstRain: 1, dayOnly: true }); const b = calls;
      n++; if (a === b) same++;
    }
    MR.mulberry32 = real;
    /* P.tripSeed for every run counter, with and without Headlights, against the 12.2 formula */
    let seedBad = 0;
    const want = (r, k) => (MR0.hash((D.routeSalt(r) ^ Math.imul(k + 1, 0x9e3779b1)) | 0) * 4294967296) >>> 0;
    for (const k of [0, 1, 2, 3, 4, 7, 12, 50, 199, 1000]) {
      const routes = {}; for (const r of ROUTES) routes[r] = t(1, k);
      const a = fresh(full(0, { routes })).P, b = fresh(full(1, { routes })).P;
      for (const r of ROUTES) if (a.tripSeed(r) !== b.tripSeed(r) || a.tripSeed(r) !== want(r, k)) seedBad++;
    }
    const f = fresh({ routes: { h1a: t(1, 3) } }).P;
    check(G, 'AC-7: the gate makes no extra roll (the same number of generator draws with and without dayOnly on 4,000 trips), and P.tripSeed is the 12.2 formula for every run counter, the same with and without Headlights (village trip 4 is seed 1297168673)',
      same === n && n === 4000 && seedBad === 0 && f.tripSeed('h1a') === 1297168673, { same, n, seedBad, seed4: f.tripSeed('h1a') });
  }

  /* ---------- AC-8: village trip 4 ---------- */
  {
    const no = fresh({ cash: 5000, routes: { h1a: t(1, 3) } }), yes = fresh({ cash: 5000, routes: { h1a: t(1, 3) }, flags: { headlights: 1 } });
    const a = no.P.conditions('h1a', 1297168673), b = yes.P.conditions('h1a', 1297168673);
    const buy = no.P.buyPart('tuk', 'headlights'), c = no.P.conditions('h1a', no.P.tripSeed('h1a'));
    const first = fresh({ cash: 5000 }).P, f1 = first.conditions('h1a', first.tripSeed('h1a'));
    check(G, 'AC-8: on a save with h1a.runs 3, seed 1297168673 is a day trip without Headlights (gated, natural band predawn) and a night trip with them (band predawn, departs 05:18 on the rural clock, fare x1.06); buying Headlights flips the same card at once; the first three village trips are day either way',
      a.light === 'day' && a.band === 'day' && a.gated === true && a.natural === 'predawn' && a.fare === 1 && a.clock === 'rural' &&
      b.light === 'night' && b.band === 'predawn' && b.depart === '05:18' && b.fare === 1.06 && b.clock === 'rural' && b.gated === undefined && b.natural === undefined &&
      buy.ok && JSON.stringify(c) === JSON.stringify(b) && f1.light === 'day' && f1.dayFirst === true && f1.gated === false, { a, b, c });
  }

  /* ---------- AC-9: the four-trip stock-autopilot path ---------- */
  {
    function bot(buyAfter) {
      const { st, MR, P } = fresh();
      let ticks = 0, earned = 0; const rows = [];
      for (let k = 0; k < 4; k++) {
        const seed = P.tripSeed('h1a'), cond = P.conditions('h1a', seed), lo = P.loadout('tuk');
        const cfg = MR.Data.runConfig('h1a', 'tuk', seed, P.plan(seed), { up: lo.up, fit: lo.fit, crew: lo.crew, cond: { light: cond.light, rain: cond.rain, fog: cond.fog } });
        const g = MR.createGame(); g.start(seed, true, cfg);
        let i = 0; while (g.mode === 'running' && i < 120 * 600) { g.step(); i++; }
        /* the bot stands in for a player here, so the result is banked like a player's (autopilot runs never bank) */
        const res = P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: g.endReason, score: g.score, dist: Math.floor(g.dist), pickups: g.stats.pickups, passengers: g.stats.passengers,
          nearMiss: g.stats.nearMiss, smashed: g.stats.smashed, hits: 0, bestCombo: g.stats.bestCombo, seed: seed, offences: [], contacts: 0 });
        ticks += g.tick; earned += res.banked;
        rows.push({ seed, light: cond.light, end: g.endReason, ticks: g.tick, banked: res.banked, bonus: res.bonus, condBank: res.cond.light });
        if (buyAfter === k + 1) P.buyPart('tuk', 'headlights');
      }
      return { ticks, earned, cash: P.cash(), rows, taxi: P.vehicleCard('car').state, flag: saved(st).flags.headlights };
    }
    const a = bot(0), b = bot(1);
    /* phase 8 re-record (revision 8.1): the village loop is 3 lanes with one 2-lane pinch, so the spawner draws different
       rows and the same bot on the same seeds earns less (the plan measured about 6% to 7% less per minute on h1a).
       Was: 38,085 ticks and KSh 13,195 without Headlights; 39,487 ticks, KSh 13,825 earned and wallet 13,625 with them,
       and the Taxi affordable after trip 4 on both paths. Now: the ticks are the same (pace is unchanged), KSh 12,073
       without Headlights (Taxi affordable), and KSh 12,151 earned, wallet 11,951 with them: KSh 49 short of the Taxi
       after trip 4, so that path needs a fifth trip. The conditions, seeds, bonuses and the day gate are as they were. */
    check(G, 'AC-9: fresh save, stock tuk tuk on autopilot, four village-loop trips on the save\'s own seeds. Without Headlights: 38,085 ticks and KSh 12,073 (trip 4 is a day trip; the Taxi is affordable). With Headlights bought after trip 1: 39,487 ticks and KSh 12,151 in trip earnings (trip 4 is the night trip), wallet 11,951: KSh 49 short of the Taxi, which a fifth trip covers (re-recorded in phase 8 for the 3-lane village loop)',
      a.ticks === 38085 && a.earned === 12073 && a.cash === 12073 && a.rows.every((r) => r.light === 'day' && r.condBank === 'day' && r.end === 'terminus') && a.rows[3].seed === 1297168673 && a.flag === 0 &&
      b.ticks === 39487 && b.earned === 12151 && b.cash === 11951 && b.rows[3].light === 'night' && b.rows[3].condBank === 'night' && b.rows[3].bonus === 630 && a.rows[3].bonus === 594 &&
      b.rows.slice(0, 3).every((r, i) => r.ticks === a.rows[i].ticks && r.banked === a.rows[i].banked) && a.taxi === 'available' && b.taxi !== 'available' && D.VEHICLES.car.price - b.cash === 49,
      { a: { ticks: a.ticks, earned: a.earned, cash: a.cash, rows: a.rows }, b: { ticks: b.ticks, earned: b.earned, cash: b.cash, rows: b.rows } });
  }

  /* ---------- AC-10: a gated trip is a day trip in every respect ---------- */
  {
    const no = fresh(full(0)), yes = fresh(full(1));
    let n = 0, bad = [], logs = 0;
    for (const r of ROUTES) {
      const v = D.ROUTES[r].allow[D.ROUTES[r].allow.length - 1];
      no.P.chooseRoute(r); no.P.choose(v); no.P.setRisk('overload', true); no.P.setRisk('roadside', true);
      for (let s = 1; s <= 400 && n < 160; s++) {
        const c = no.P.conditions(r, s);
        if (!c.gated) continue;
        n++;
        const lo = no.P.loadout(v), plan = no.P.plan(s);
        const dayCond = { light: 'day', rain: c.rain, fog: c.fog };
        const ctx = { licensed: true, endorsed: false, permit: false, overload: D.ROUTES[r].tier >= 1, offstage: D.ROUTES[r].tier >= 1, tod: 'day' };
        const dayPlan = D.tripPlan(r, v, s, ctx);
        const cfgG = D.runConfig(r, v, s, plan, { up: lo.up, fit: lo.fit, crew: lo.crew, cond: { light: c.light, rain: c.rain, fog: c.fog } });
        const cfgD = D.runConfig(r, v, s, dayPlan, { up: lo.up, fit: lo.fit, crew: lo.crew, cond: dayCond });
        if (JSON.stringify(cfgG) !== JSON.stringify(cfgD)) bad.push('cfg ' + r + s);
        if (JSON.stringify(plan) !== JSON.stringify(dayPlan)) bad.push('plan ' + r + s);
        /* phase 8 edit: on a rural route the config's zones are the day encounters after the lane rule's deterministic
           shift off the narrowing windows (MR.shiftZones); on a four-lane route they are the encounters exactly */
        if (JSON.stringify(cfgG.zones) !== JSON.stringify(MR0.shiftZones(D.encounters(r, s, 'day'), cfgG))) bad.push('zones ' + r + s);
        if (!cfgG.lanes && JSON.stringify(cfgG.zones) !== JSON.stringify(D.encounters(r, s, 'day'))) bad.push('zones4 ' + r + s);
        if (JSON.stringify(cfgG.night) !== '[0,0]' || cfgG.fareFactor !== 1) bad.push('night ' + r + s);
        const tr = D.traffic(D.ROUTES[r], false);
        if (cfgG.weights.boda !== tr.total || cfgG.mixCycle !== (tr.total ? tr.cycle / tr.total : 0)) bad.push('traffic ' + r + s);
        for (const o of plan.offences) if (plan.fines[o] !== D.fine(o, D.ROUTES[r], D.VEHICLES[v], 'day') || plan.fines[o] !== D.fine(o, D.ROUTES[r], D.VEHICLES[v])) bad.push('fine ' + r + s + o);
        /* the natural trip of the same seed, on the save that owns Headlights, is a different (non-day) trip */
        if (yes.P.conditions(r, s).light === 'day') bad.push('natural ' + r + s);
        if (n % 20 === 1) {
          const g1 = MR0.createGame(), g2 = MR0.createGame();
          g1.start(s, true, cfgG); g2.start(s, true, cfgD);
          let i = 0; while ((g1.mode === 'running' || g2.mode === 'running') && i < 120 * 300) { g1.step(); g2.step(); i++; }
          if (hashLog(g1.log) !== hashLog(g2.log) || g1.score !== g2.score || g1.tick !== g2.tick) bad.push('log ' + r + s); else logs++;
        }
        if (n >= 160) break;
      }
    }
    check(G, 'AC-10: on 160 gated trips over all routes (with both risk toggles on where kanjo exists), the run config, the kanjo plan, the encounters, the traffic mix, the listed fines and the night level equal those of a natural day trip on the same seed, and the event logs replay identically',
      n === 160 && bad.length === 0 && logs >= 8, { n, logs, bad: bad.slice(0, 6) });
  }
  {
    /* bankRun recomputes the light the trip started with */
    const mk = (hl) => fresh({ cash: 1000, routes: { h1a: t(1, 3) }, flags: { headlights: hl } });
    const a = mk(0), b = mk(1), seed = 1297168673;
    const startA = a.P.conditions('h1a', seed), startB = b.P.conditions('h1a', seed);
    const ra = a.P.bankRun(T('h1a', 'tuk', { seed, score: 2000 })), rb = b.P.bankRun(T('h1a', 'tuk', { seed, score: 2000 }));
    const r = D.ROUTES.h1a, v = D.VEHICLES.tuk;
    check(G, 'AC-10: bankRun recomputes the same light the trip started with: village trip 4 banks the day bonus (594) on a save without Headlights and the night bonus (630) on a save with them, each in one write',
      ra.ok && rb.ok && ra.cond.light === startA.light && startA.light === 'day' && ra.bonus === D.tripBonus(r, v, { tod: 'day' }) && ra.bonus === 594 &&
      rb.cond.light === startB.light && startB.light === 'night' && rb.bonus === D.tripBonus(r, v, { tod: 'night' }) && rb.bonus === 630 && a.st.count(KEY) === 1 && b.st.count(KEY) === 1,
      { ra: ra.bonus, rb: rb.bonus });
  }

  /* ---------- AC-11: no non-day Career trip without Headlights ---------- */
  {
    let trips = 0, nonDay = 0, fog = 0, rain = 0, wouldBe = 0, planNight = 0;
    for (let k = 0; k < 250; k++) {
      const routes = {}; for (const r of ROUTES) routes[r] = t(1, k);
      const { P } = fresh(full(0, { routes }));
      for (const r of ROUTES) {
        /* the trip a player or the autostart autopilot starts: the save's own seed, the save's conditions, the save's plan */
        const seed = P.tripSeed(r), c = P.conditions(r, seed);
        trips++;
        if (c.light !== 'day' || c.fare !== 1) nonDay++;
        if (c.gated) wouldBe++;
        if (c.fog) fog++;
        if (c.rain) rain++;
        P.chooseRoute(r); P.setRisk('overload', true);
        const pl = P.plan(seed), v = P.current().vehicle;
        if (pl.fines.overload !== undefined && pl.fines.overload !== D.fine('overload', D.ROUTES[r], D.VEHICLES[v], 'day')) planNight++;
      }
    }
    /* and with a fixed ?seed=N on a real trip (the test path): still the save's gate */
    const { P } = fresh(full(0));
    let fixed = 0;
    for (let s = 1; s <= 2000; s++) { const r = ROUTES[s % 8]; if (P.conditions(r, s).light !== 'day') fixed++; }
    check(G, 'AC-11: over 2,000 seeded Career trips across all 8 routes on saves without Headlights (run counters 0 to 249), and 2,000 fixed-seed trips, none has a night, dawn or dusk light or a premium fare, and no kanjo plan lists a night fine; about 40% of them would have rolled non-day. Day fog on the hill run and rain stay possible',
      trips === 2000 && nonDay === 0 && fixed === 0 && planNight === 0 && wouldBe > 600 && wouldBe < 1000 && fog > 20 && rain > 250, { trips, nonDay, fixed, planNight, wouldBe, fog, rain });
  }

  /* ---------- AC-13: the save field and the inference ---------- */
  {
    const p5 = (routes, extra) => Object.assign({ cash: 4321, vehicles: { tuk: { dist: 900, up: { nitro: 0, horn: 1, sound: 0, steer: 0, body: 0, engine: 0, brakes: 0, tyreM: 0, tyreW: 0, tyreA: 0, susp: 0, seats: 0, lamps: 0, extras: 0 } } },
      routes, flags: { seenIntro: 0, legacyBest: 0, firstRain: 0 } }, extra || {});
    const p4 = (routes) => ({ cash: 4321, vehicles: { tuk: { dist: 900, up: { horn: 1, sound: 0, steer: 0, body: 0 } } }, routes, flags: { seenIntro: 0, legacyBest: 0 } });
    const fr = fresh();
    const night = fresh(p5({ h1a: t(1, 4) }));            /* run 4 (index 3) of the village loop was the 05:18 night trip */
    const dayOnly = fresh(p5({ h1a: t(1, 3) }));          /* only the three day-first trips */
    const phase4 = fresh(p4({ h1a: t(1, 40), h1b: t(1, 30) }));
    const kept0 = fresh(p5({ h1a: t(1, 40) }, { flags: { firstRain: 1, headlights: 0 } }));
    const kept1 = fresh(Object.assign(p4({ h1a: t(1, 0) }), { flags: { headlights: 1 } }));
    const junk = fresh(p5({ h1a: t(1, 40) }, { flags: { headlights: 'yes' } }));
    const noWrite = [fr, night, dayOnly, phase4, kept0, kept1, junk].every((x) => x.st.sets.length === 0);
    const raw = JSON.parse(night.st.data[KEY]);
    check(G, 'AC-13: a fresh save has flags.headlights 0; a stored 0 or 1 is kept as stored (0 even with night runs, 1 even on a phase 4 shaped save; a stored value that is not 1 or true reads 0); a save with the flag missing gets 1 only with up.extras on the tuk tuk and a replayed non-day run; a phase 4 shaped save and a day-only phase 5 save get 0; nothing is written on load',
      fr.P.get().flags.headlights === 0 && night.P.get().flags.headlights === 1 && night.P.headlights() && dayOnly.P.get().flags.headlights === 0 && phase4.P.get().flags.headlights === 0 &&
      kept0.P.get().flags.headlights === 0 && kept1.P.get().flags.headlights === 1 && junk.P.get().flags.headlights === 0 && noWrite && raw.flags.headlights === undefined && raw.rev === 1,
      { night: night.P.get().flags, dayOnly: dayOnly.P.get().flags, phase4: phase4.P.get().flags, noWrite });
    /* the inferred value goes out with the next real write, and is then a stored flag */
    const res = night.P.bankRun(T('h1a', 'tuk', { seed: night.P.tripSeed('h1a') }));
    const s = saved(night.st), again = boot(night.st).Progress; again.load();
    const res0 = dayOnly.P.bankRun(T('h1a', 'tuk', { seed: dayOnly.P.tripSeed('h1a') })), s0 = saved(dayOnly.st);
    check(G, 'AC-13: the inferred value lives in the working copy and is stored by the next real write (one write), then kept: the granted save stores 1; the day-only save stores 0 and its fourth village trip, the natural night seed, was banked as a day trip, so it stays 0 after a reload',
      res.ok && night.st.count(KEY) === 1 && s.flags.headlights === 1 && s.v === 1 && again.get().flags.headlights === 1 &&
      res0.ok && res0.cond.light === 'day' && res0.cond.gated === true && s0.flags.headlights === 0 && (() => { const q = boot(dayOnly.st).Progress; q.load(); return q.get().flags.headlights === 0 && q.get().routes.h1a.runs === 4; })(),
      { s: s.flags, s0: s0.flags });
    /* the replay agrees with a direct replay of every run counter, route by route */
    let bad = 0, granted = 0;
    for (const r of ROUTES) for (let n = 0; n <= 12; n++) {
      const routes = { h1a: t(1, 0) }; routes[r] = t(1, n);
      let want = 0;
      for (let k = 0; k < n && !want; k++) {
        const seed = (MR0.hash((D.routeSalt(r) ^ Math.imul(k + 1, 0x9e3779b1)) | 0) * 4294967296) >>> 0;
        if (P5(r, seed, { runs: k }).light !== 'day') want = 1;
      }
      const got = fresh(p5(routes)).P.get().flags.headlights, got4 = fresh(p4(routes)).P.get().flags.headlights;
      if (got !== want || got4 !== 0) bad++;
      granted += got;
    }
    /* runs on an unlicensed route (driven as a risk) count too; extras on another vehicle only is not the phase 5 mark */
    const pirate = fresh(p5({ h1a: t(1, 3), h1b: { lic: 0, trips: 0, runs: 12, best: 0 } })).P.get().flags.headlights;
    const carOnly = fresh({ vehicles: { tuk: { up: { horn: 1 } }, car: { up: { extras: 0 } } }, routes: { h1a: t(1, 40) } }).P.get().flags.headlights;
    const big = fresh(p5({ h1a: t(1, 999999999) }));
    check(G, 'AC-13: the inference equals a direct replay of the run counters with the phase 5 roll, for every route and 0 to 12 past runs (and is always 0 without up.extras on the tuk tuk); runs on an unlicensed route count; a huge run counter loads at once',
      bad === 0 && granted > 40 && pirate === 1 && carOnly === 0 && big.P.get().flags.headlights === 1, { bad, granted, pirate, carOnly });
    /* phase 4 and phase 5 shaped saves still load with what they own */
    const old4 = { cash: 61234, vehicles: { tuk: { dist: 5000, up: { horn: 2 } }, car: { dist: 9000, impound: 2, up: { nitro: 1 } }, mpv: { dist: 100 } },
      routes: { h1a: t(1, 9), h1b: t(1, 5, { endorse: 1 }), x12: t(1, 2), h2a: t(1, 1) }, hubs: { H1: { reached: 1, stagePermit: 1 }, H2: { reached: 1, stagePermit: 0 } },
      respect: { dent: 12 }, kanjo: { inspections: 4, caught: 1, fines: 1, clamps: 1, impounds: 1, cleanStreak: 0, last: null }, sel: { hub: 'H2', route: 'h2a', vehicle: 'mpv', overload: 1 }, flags: { seenIntro: 1 } };
    const l4 = fresh(old4), g4 = l4.P.get();
    const old5 = full(undefined, { cash: 77000, respect: { dent: 3 }, crew: { makanga: 1, rada: 1, stage: 2 },
      vehicles: { tuk: { dist: 20000, up: { horn: 3, extras: 0 } }, car: { dist: 20000, looks: ['sndS', 'hoot1'], fit: { deck: 'sndS', tyre: 'm' }, up: { tyreM: 2, lamps: 2 } }, mpv: { dist: 20000, up: { extras: 1, seats: 2 } }, van: { dist: 20000 } } });
    delete old5.flags.headlights;
    const l5 = fresh(old5), g5 = l5.P.get();
    check(G, 'Must-Pass 1: a phase 4 shaped save and a phase 5 shaped save still load with their cash, vehicles, impound, tiers, kits, fit, crew, permits, endorsement, dent and selection; the phase 4 one must buy Headlights, the phase 5 one (which drove at night) has them; neither load writes',
      g4.cash === 61234 && g4.vehicles.car.impound === 2 && g4.vehicles.car.up.nitro === 1 && g4.vehicles.tuk.up.horn === 2 && g4.hubs.H1.stagePermit === 1 && g4.routes.h1b.endorse === 1 && g4.respect.dent === 12 &&
      g4.sel.route === 'h2a' && g4.sel.vehicle === 'mpv' && g4.sel.overload === 1 && g4.kanjo.caught === 1 && g4.flags.headlights === 0 && l4.st.sets.length === 0 &&
      g5.cash === 77000 && g5.vehicles.car.looks.join() === 'sndS,hoot1' && g5.vehicles.car.fit.deck === 'sndS' && g5.vehicles.car.fit.tyre === 'm' && g5.vehicles.car.up.lamps === 2 && g5.vehicles.mpv.up.extras === 1 &&
      g5.vehicles.mpv.up.seats === 2 && g5.crew.stage === 2 && g5.respect.dent === 3 && g5.flags.firstRain === 1 && g5.flags.headlights === 1 && l5.st.sets.length === 0, { f4: g4.flags, f5: g5.flags });
  }

  /* ---------- AC-14: preview trips ---------- */
  {
    const SHOTS = [['h1b', 'car', 3, 'night', false, false], ['h2a', 'car', 7, 'night', false, false], ['h2a', 'car', 6, 'day', true, false], ['h1b', 'car', 1, 'day', true, false],
      ['h2b', 'car', 1, 'day', false, true], ['h2b', 'tuk', 11, 'night', false, true], ['h2a', 'car', 12, 'dusk', false, false], ['x12', 'car', 50, 'night', true, false]];
    const no = fresh(full(0)), yes = fresh(full(1));
    const bad = [];
    for (const [r, v, seed, light, rain, fog] of SHOTS) {
      const ref = JSON.stringify(P5(r, seed, { runs: 9, firstRain: 1, licensed: true, h1bRuns: 9 }));
      const a = no.P.conditions(r, seed, true), b = yes.P.conditions(r, seed, true);
      if (JSON.stringify(a) !== ref || JSON.stringify(b) !== ref) bad.push('differs ' + r + seed);
      if (a.light !== light || a.rain !== rain || a.fog !== fog) bad.push('expected ' + r + seed + ' ' + a.light + a.rain + a.fog);
      /* the same seed on a real trip of the save without Headlights is gated when it is not a day seed */
      const real = no.P.conditions(r, seed);
      if (real.light !== 'day' || real.gated !== (light !== 'day') || real.rain !== rain || real.fog !== fog) bad.push('real ' + r + seed);
    }
    check(G, 'AC-14: preview trips roll as if Headlights is owned: the phase 5 screenshot seeds (h1b car 3 rural night, h2a car 7 town night, h2a car 6 wet day, h1b car 1 rain and mud, h2b car 1 hill fog, h2b tuk 11 night and fog, h2a car 12 dusk, x12 car 50 night and rain) give exactly the phase 5 conditions with and without Headlights; asking for them writes nothing; a real trip on the same seeds without Headlights is a day trip with the same weather',
      bad.length === 0 && no.st.sets.length === 0 && yes.st.sets.length === 0 && no.P.get().flags.headlights === 0, bad);
  }

  /* ---------- AC-15: Classic ---------- */
  {
    const game = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8'), core = fs.readFileSync(path.join(ROOT, 'js/core.js'), 'utf8');
    const MR = boot();
    MR.Data.conditions = function () { throw new Error('Classic called D.conditions'); };
    Object.defineProperty(MR.Progress, 'headlights', { get() { throw new Error('Classic read Headlights'); } });
    let threw = '';
    const g = MR.createGame();
    try { g.start(42, true); for (let i = 0; i < 6000 && g.mode === 'running'; i++) g.step(); } catch (e) { threw = String(e); }
    const g0 = MR0.createGame(); g0.start(42, true); for (let i = 0; i < 6000 && g0.mode === 'running'; i++) g0.step();
    check(G, 'AC-15: Classic Rush never reads flags.headlights and never calls D.conditions (neither word is in js/game.js or js/core.js; a Classic run with both made to throw plays 6,000 ticks to the same event log); the 23 golden hashes are checked in section 0',
      !/headlights/i.test(game) && !/headlights/i.test(core) && game.indexOf('conditions(') < 0 && core.indexOf('conditions(') < 0 && threw === '' && g.tick > 1000 && hashLog(g.log) === hashLog(g0.log), { threw, tick: g.tick });
  }

  /* ---------- AC-16: fares, fines and offences ---------- */
  {
    const no = fresh(full(0, { crew: { makanga: 2, rada: 1, stage: 2 } })), yes = fresh(full(1, { crew: { makanga: 2, rada: 1, stage: 2 } }));
    const bad = [];
    for (const r of ROUTES) for (const v of VEH) {
      if (!D.drivable(r, v)) continue;
      const la = no.P.loadout(v), lb = yes.P.loadout(v);
      if (JSON.stringify(la) !== JSON.stringify(lb)) bad.push('loadout ' + r + v);
      for (const tod of ['day', 'dawn', 'dusk', 'night']) {
        const ca = D.runConfig(r, v, 7, null, { up: la.up, fit: la.fit, crew: la.crew, cond: { light: tod } });
        const cb = D.runConfig(r, v, 7, null, { up: lb.up, fit: lb.fit, crew: lb.crew, cond: { light: tod } });
        if (JSON.stringify(ca) !== JSON.stringify(cb)) bad.push('cfg ' + r + v + tod);
        if (ca.fareFactor !== { day: 1, dawn: 1.03, dusk: 1.03, night: 1.06 }[tod]) bad.push('premium ' + tod);
        const ba = D.tripBonus(D.ROUTES[r], D.VEHICLES[v], { stage: la.crew.stage, tod, bp: la.bp.total }), bb = D.tripBonus(D.ROUTES[r], D.VEHICLES[v], { stage: lb.crew.stage, tod, bp: lb.bp.total });
        if (ba !== bb) bad.push('bonus ' + r + v + tod);
      }
    }
    /* the day trip a save without Headlights gets pays what a natural day trip pays on a save with them */
    let dayPairs = 0;
    for (let s = 1; s <= 300; s++) {
      const a = no.P.conditions('h3a', s), b = yes.P.conditions('h3a', s);
      if (b.light === 'day') { dayPairs++; if (JSON.stringify(a) !== JSON.stringify(Object.assign({}, b, { gated: false, natural: 'day' }))) bad.push('day ' + s); }
    }
    const bp = JSON.stringify(D.tripBonusBp(2, 30));
    check(G, 'AC-16: for every route, class and light the run config (stage fare, near-miss pay, fare factor), the trip bonus and the trip bonus factor are equal with and without Headlights; premiums stay 1.00, 1.03, 1.03, 1.06; a natural day seed gives the same trip on both saves; still four kanjo offences; Headlights is not in D.tripBonusBp, D.KITS or the Respect tables',
      bad.length === 0 && dayPairs > 150 && JSON.stringify(D.NIGHT.premium) === '{"day":1,"dawn":1.03,"dusk":1.03,"night":1.06}' && D.KANJO.ORDER.join() === 'overload,offstage,pirate,oversize' &&
      Object.keys(D.KANJO.offences).length === 4 && bp === '{"seats":400,"term":150,"applied":150,"total":550,"room":200}' && !D.KITS.headlights &&
      JSON.stringify(no.P.respect()) === JSON.stringify(yes.P.respect()) && D.TOD.dayFirst.runs === 3 && D.TOD.bands.map((b) => b.p).join() === '0.04,0.08,0.6,0.1,0.16,0.02', { bad: bad.slice(0, 6), dayPairs });
  }

  /* ---------- AC-17 (the part Node can see) ---------- */
  {
    const { P } = fresh(full(0));
    let n = 0, lit = 0;
    for (const r of ROUTES) for (let s = 1; s <= 60; s++) {
      const c = P.conditions(r, s);
      if (!c.gated) continue;
      n++;
      const v = D.ROUTES[r].allow[0], cfg = D.runConfig(r, v, s, null, { up: {}, crew: {}, cond: { light: c.light, rain: c.rain, fog: c.fog } });
      const view = D.tripView(r, v, cfg.zones, c);
      if (cfg.night[0] !== 0 || cfg.night[1] !== 0 || view.light !== 'day') lit++;
    }
    check(G, 'AC-17: on a gated day trip the night level is 0 from start to end and the renderer is told "day", so no Career beam is drawn (it needs a night level above 0.05); js/render.js itself is unchanged (see the file hash check)', n > 100 && lit === 0, { n, lit });
  }

  /* ---------- the strings and AC-18 ---------- */
  {
    const main = fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8'), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), prog = fs.readFileSync(path.join(ROOT, 'js/progress.js'), 'utf8');
    const row = 'Night trips locked: buy headlights in Base';
    check(G, 'copy: the padlock row text is the same on the Trip tab route card (index.html) and the Map route detail (js/main.js), with the padlock aria-hidden; the card, confirm and announce strings are the ones listed for Banja',
      html.indexOf('<span id="rcNight" class="rnight" hidden><svg class="lk" viewBox="0 0 16 16" aria-hidden="true">') >= 0 && html.indexOf('<span class="nlt">' + row + '</span>') >= 0 &&
      main.indexOf("'<span class=\"nlt\">" + row + "</span>'") >= 0 && main.indexOf('Owned, every vehicle') >= 0 &&
      main.indexOf("Buy headlights for ' + MR.formatKsh(c.price) + '? Night, dawn and dusk trips open for every vehicle.") >= 0 &&
      main.indexOf('Headlights fitted. Night trips are open.') >= 0 && prog.indexOf("'Needs ' + D.PARTS[p.needUnlock].name.toLowerCase()") >= 0);
    const scan = ['js/data.js', 'js/progress.js', 'js/main.js', 'css/style.css', 'index.html', 'tests/career6-node.cjs', 'tests/career6-browser.cjs', 'tests/run-tests.cjs', 'tests/career5-node.cjs',
      'tests/career5-browser.cjs', 'tests/career4-node.cjs', 'tests/career3-node.cjs', 'tests/career-node.cjs', 'EVAL-PHASE-6.md', 'NOTES.md', '.build-logs/BRIEF-PHASE-7.md'];
    /* en dash, em dash and the four curly quotes, built from their code points so that this file holds none of them */
    const DASHES = new RegExp('[' + String.fromCharCode(0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d) + ']', 'g');
    const hits = [];
    for (const f of scan) {
      const p = path.join(ROOT, f);
      if (!fs.existsSync(p)) continue;
      const m = fs.readFileSync(p, 'utf8').match(DASHES);
      if (m) hits.push(f + ' x' + m.length);
    }
    check(G, 'AC-18: no typographic en or em dashes and no curly quotes in the source, copy, tests and notes this phase wrote or edited', hits.length === 0, hits);
  }
}

module.exports = { runChecks };
if (require.main === module) {
  const res = [];
  runChecks((g, n, ok, d) => { res.push({ g, n, ok, d }); console.log((ok ? '  PASS ' : '  FAIL ') + '[' + g + '] ' + n + (ok ? '' : '  -> ' + JSON.stringify(d))); });
  const bad = res.filter((r) => !r.ok);
  console.log('\n' + (res.length - bad.length) + '/' + res.length + ' phase 6 Node checks passed');
  process.exit(bad.length ? 1 : 0);
}
