#!/usr/bin/env node
/* Matatu Rush: phase 7 Career checks in Node (no browser). Revision 8, the Respect and pimping remainder:
   the Melody horn (hoot2) on sale for the 14-seater van, the low volume and reduced flash settings, and the kit preview.
   AC-1 to AC-9 of /workspace/matatu-rush-plan/REV8-NEXT-PHASE-PLAN.md section 6, as far as Node can see them (the screens,
   the real clicks and the sound in a real page are in tests/career7-browser.cjs):
     the purchase and its one write, the reasons in their existing order, never sold for the other three classes,
     +2 Respect and +0.10% nominal, option B and its worked cases, unequip and dent, the same event log with and without
     the horn, no kit id in the run config, the Classic horn untouched, the settings write, the low volume level of every
     hooter style, previews that write nothing, Style 0, four offences, no buy path for a kit still marked later,
     the static check "with the Melody horn owned, no gate in the reference path moves", the cabin art off the glass and
     the lamps, and the dash scan.

   Nothing outside this repo is read or written. The reference hashes below were recorded from commit e59b19a (phase 6).

   Run alone:  node tests/career7-node.cjs        (also run as section 0h of node tests/run-tests.cjs) */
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
const VEH = ['tuk', 'car', 'mpv', 'van'];
/* the files phase 7 must not touch, as they are in commit e59b19a (sha256). js/render.js was allowed but not needed. */
const FROZEN = {
  'js/game.js': 'cfa922ebcc29bc81e020485344bdf50bd4821056f8ca7150251f3bc6a5d17b38',
  'js/core.js': 'ee20a56ccef8bbdbf551ccda29031c5a90cf7e50f6d83baeab7837434e1ac4c9',  /* was db7bbee99f0e79cc1841461795ef283e219b093396329119a1ebef0d2bd028fd through f4d7d6a; updated in ad3439c. */  /* fix r1: meta content "matatuRush" rejected. Was 0d695a0835a1d797f1c7a3cbea05bf63cae96b1005e64638c5846c94cc018cb6 at ad3439c..61a3561. */
  'js/render.js': '43bf1d05a21033bad8a1863cfe566b8eae85a740b15b9d79a7b813a81be51c4e'
};
/* FNV-1a of the phase 6 tables (commit e59b19a): every kit with its price share, points, fit and gates (with the Melody
   horn's later mark put back, the one field phase 7 changes), and the vehicles, routes, parts, Respect numbers, crew,
   hubs, kanjo table, ranks and reference path */
const P6_KITS_HASH = 'cd3b65ef';
const P6_TABLES_HASH = '4e246bf3';
/* sha256 of the plain horn in js/audio.js at e59b19a: from "sfx(function (t) {" above "musical matatu horn" to "smash:" */
const P6_PLAIN_HORN = 'b6cf103c1bee586e34a7a758750bd1f89fabe8f5310b35376961871fc77cd64a';
/* the Respect each reference purchase needs, as phase 6 shipped them (permits gate nothing) */
const P6_GATES = { 'v:car': 20, 'r:h1b': 50, 'r:x12': 70, 'r:h2a': 90, 'v:mpv': 110, 'r:h2b': 160, 'r:x23': 180, 'r:h3a': 210, 'v:van': 240, 'r:h3b': 320 };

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
  return { st, MR, P, D: MR.Data, A: MR.Audio };
}
const saved = (st) => JSON.parse(st.data[KEY]);
const t = (lic, trips, extra) => Object.assign({ lic, trips, runs: trips, best: 0 }, extra || {});
function fnv(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const ALL_ROUTES = () => Object.fromEntries(ROUTES.map((r) => [r, t(1, 9)]));
/* a hub 3 save with every route licensed and all four classes owned: 430 Respect from vehicles and routes. van = the
   van's entry (kits, fit, extras); other = the same for the other three classes */
function full(van, o) {
  o = o || {};
  return Object.assign({
    cash: o.cash === undefined ? 900000 : o.cash,
    vehicles: { tuk: Object.assign({ dist: 20000 }, o.tuk || {}), car: Object.assign({ dist: 20000 }, o.car || {}), mpv: Object.assign({ dist: 20000 }, o.mpv || {}), van: Object.assign({ dist: 20000 }, van || {}) },
    routes: ALL_ROUTES(), respect: { dent: o.dent || 0 }, flags: { firstRain: 1, headlights: 1 }
  }, o.extra || {});
}
/* kits on the other three classes worth 22 points (tuk 3, Taxi 8, MPV 11): with these the meter is 452 before any van kit */
const KITTED = {
  tuk: { looks: ['sndS', 'trim1'], fit: { deck: 'sndS', trim: 'trim1' } },
  car: { looks: ['sndS', 'sndM', 'hoot1', 'trim1'], fit: { deck: 'sndM', hoot: 'hoot1', trim: 'trim1' } },
  mpv: { looks: ['sndS', 'sndM', 'hoot1', 'trim1', 'trim2'], fit: { deck: 'sndM', hoot: 'hoot1', trim: 'trim2' }, up: { extras: 1 } }
};
const VAN_H1 = { looks: ['hoot1'], fit: { hoot: 'hoot1' } };
function runTrip(MR, route, vehicle, seed, load) {
  const cfg = MR.Data.runConfig(route, vehicle, seed, null, load);
  const g = MR.createGame(); g.start(seed, true, cfg);
  let i = 0; while (g.mode === 'running' && i < 120 * 600) { g.step(); i++; }
  return { cfg: JSON.stringify(cfg), log: fnv(JSON.stringify(g.events(0))), n: g.events(0).length, ticks: g.tick, score: g.score, end: g.endReason };
}

function runChecks(check) {
  const G = 'phase7';
  const MR0 = boot(), D = MR0.Data;

  /* ---------- Must-Pass 1: version, schema, scope, older saves, untouched files ---------- */
  {
    const def = MR0.Progress.defaults();
    const cfg = D.runConfig('h1b', 'mpv', 4, null, { up: {}, crew: {}, cond: { light: 'night' } });
    const scope = D.HUB_ORDER.join() === 'H1,H2,H3' && D.ROUTE_ORDER.join() === ROUTES.join() && D.VEHICLE_ORDER.join() === VEH.join() &&
      !D.VEHICLES.minibus && !D.VEHICLES.bus && !D.ROUTES.x34 && !D.HUBS.H4 && D.VEHICLES.tuk.nitro === null && !!D.VEHICLES.tuk.boost && !!D.PARTS.ovl && D.PARTS.ovl.ovlOnly === true && !D.PARTS.overlap &&
      /* phase 9 edit (revision 8.2 is shipped): "nothing from 8.2" became "the tuk tuk keeps no stock nitro (a bought Nitro boost
         tier gives it), the Overlap card exists for 7 seats and up, and a config built with no tier carries no overlap" */
      true &&
      /* phase 8 edit: revision 8.1 (rural lanes) is shipped. Only the four rural routes carry lane tags, and a rural
         run config now has a lane table (tests/career8-node.cjs). Nothing from revision 8.2 is in the config. */
      !D.NGANYA && !D.STYLE && !D.STORY && ROUTES.every((r) => D.ROUTES[r].lanes === ({ h1a: '3n3', h1b: 'nn3', x12: 'nn33', h2b: '3nnn' })[r]) && !!cfg.lanes && cfg.lanes.count.join() === '3,3,3' && !('overlap' in cfg) &&
      D.PARTS.nitro.nitroOnly === true && MR0.LANES === 4 && !Object.keys(D.PARTS).some((k) => /rims|livery|art|glow|stage|style|nganya|workshop|screen/i.test(k));
    check(G, 'MR.VERSION is 1.9.0 (revision 8.4 R3), schema still 1, no new save field (the same top-level keys, flags and settings as phase 6) (revision 8.4 adds flags.rev84 and the additive respect and stats fields of tests/respect1-node.cjs); hubs H1 to H3, the 8 routes and tuk, car, mpv, van only; revision 8.1 lane tags on the four rural routes only (phase 8 edit, with the version 1.6.0 to 1.7.0); revision 8.2 only as built in phase 9 (tuk tuk Nitro boost, the Overlap card, no overlap in a config with no tier), Nairobi, the minibus, the bus, the workshop, Looks or story',
      /* revision 8.4 R3 edit: 1.8.0 to 1.9.0 (version bump pairs with the ?v=1.9.0 cache-busting query in index.html) */
      MR0.VERSION === '1.9.0' && MR0.Progress.SCHEMA_V === 1 && def.v === 1 && Object.keys(def.flags).join() === 'seenIntro,legacyBest,firstRain,headlights,rev84' /* revision 8.4 edit: flags.rev84 (the old-save credit is done; 1 on a new Career) is the one new flag, with respect.play, by, carried and four lifetime counters (tests/respect1-node.cjs) */ &&
      Object.keys(def.settings).join() === 'reducedFlash,lowVolumeStyle' && def.settings.reducedFlash === 0 && def.settings.lowVolumeStyle === 0 &&
      Object.keys(def).join() === 'v,rev,cash,sel,hubs,vehicles,routes,crew,respect,kanjo,story,skins,milestones,stats,settings,flags' &&
      Object.keys(def.vehicles.tuk).join() === 'dist,trips,skin,name,style,impound,up,fit,looks' && scope, { v: MR0.VERSION, scope });
    const sums = {};
    for (const f of Object.keys(FROZEN)) sums[f] = sha(fs.readFileSync(path.join(ROOT, f)));
    /* phase 8 edit: phase 8 changes js/game.js and js/render.js on purpose (revision 8.1 rural lanes), so this check now
       pins only the file phase 8 still leaves alone, js/core.js. The other two hashes stay in FROZEN for the record. */
    check(G, 'js/core.js is the Career store-namespace file (ad3439c, default-neutral). Phases 6 and 7 left the phase 6 bytes alone; this pin was updated when Career was prepared for its own link', sums['js/core.js'] === FROZEN['js/core.js'], { 'js/core.js': sums['js/core.js'] });

    /* phase 4, phase 5 and phase 6 shaped saves: what they own is kept, and loading writes nothing */
    const p4 = { cash: 5000, vehicles: { car: { dist: 3000, up: { nitro: 1, horn: 1 } } }, routes: { h1a: t(1, 6), h1b: t(1, 2) }, kanjo: { inspections: 3, caught: 1 } };
    const p5 = { cash: 70000, vehicles: { car: { dist: 9000, looks: ['sndS', 'hoot1'], fit: { deck: 'sndS', hoot: 'hoot1' }, up: { lamps: 1 } }, mpv: { dist: 9000, up: { extras: 1 } } },
      routes: { h1a: t(1, 9), h1b: t(1, 9), x12: t(1, 2), h2a: t(1, 3) }, settings: { reducedFlash: 1, lowVolumeStyle: 1 }, flags: { firstRain: 1 } };
    const p6 = Object.assign({}, p5, { flags: { firstRain: 1, headlights: 1 } });
    const a = fresh(p4), b = fresh(p5), c = fresh(p6);
    const sa = a.P.get(), sb = b.P.get(), sc = c.P.get();
    check(G, 'a phase 4, a phase 5 and a phase 6 shaped save load with what they own (tiers, kits, fit, extras, settings, Headlights), and loading writes nothing',
      sa.cash === 5000 && sa.vehicles.car.up.nitro === 1 && sa.vehicles.car.looks.length === 0 && sa.kanjo.caught === 1 && sa.settings.lowVolumeStyle === 0 &&
      sb.vehicles.car.looks.join() === 'sndS,hoot1' && sb.vehicles.car.fit.hoot === 'hoot1' && sb.vehicles.mpv.up.extras === 1 && sb.settings.reducedFlash === 1 && sb.settings.lowVolumeStyle === 1 &&
      sc.flags.headlights === 1 && sc.vehicles.car.up.lamps === 1 &&
      a.st.sets.length === 0 && b.st.sets.length === 0 && c.st.sets.length === 0, { p4: a.st.sets, p5: b.st.sets, p6: c.st.sets });
    /* phases 5 and 6 still work: the Headlights unlock and the day gate */
    const h = fresh({ cash: 500 });
    const d0 = D.conditions('h1b', 3, { runs: 9, firstRain: 1, dayOnly: true }), d1 = D.conditions('h1b', 3, { runs: 9, firstRain: 1 });
    const hb = h.P.buyPart('tuk', 'headlights');
    check(G, 'what phases 5 and 6 shipped still works: Headlights is one write of KSh 200, a save without it is day only (h1b seed 3 is a night trip only once owned), and the Two-tone hooter still sells from hub 2',
      hb.ok && h.st.count(KEY) === 1 && h.P.get().cash === 300 && h.P.get().flags.headlights === 1 && d0.light === 'day' && d1.light === 'night' &&
      fresh(full(null)).P.kitCard('car', 'hoot1').state === 'available', { d0: d0.light, d1: d1.light });
  }

  /* ---------- AC-1: the Melody horn on sale for the van ---------- */
  {
    const k = D.KITS.hoot2, van = D.VEHICLES.van;
    const core = VEH.reduce((n, v) => n + D.VEHICLES[v].respect, 0) + ROUTES.reduce((n, r) => n + D.ROUTES[r].respect, 0);
    const before = VEH.map((v) => Object.keys(D.KITS).filter((id) => id !== 'hoot2' && !D.KITS[id].later && D.kitSold(id, v)).reduce((n, id) => n + D.KITS[id].pts[v], 0));
    check(G, 'the Melody horn: 2.0% of the van price (KSh 2,800), +2 Respect, needs the Two-tone hooter and Respect 450, in the hoot slot, no later mark; with hubs 1 to 3 the meter holds 430 from vehicles and routes and at most 38 from the other kits on sale (3, 8, 11, 16), so 450 needs at least 20 kit points and little dent',
      k.pct === 0.02 && D.priceOf(van, k.pct) === 2800 && k.pts.van === 2 && Object.keys(k.pts).join() === 'van' && k.needKit === 'hoot1' && k.needRespect === 450 && k.slot === 'hoot' && !k.later && !k.hub && !k.needStage &&
      core === 430 && before.join() === '3,8,11,16' && D.KIT_IDS.indexOf('hoot2') === D.KIT_IDS.indexOf('hoot1') + 1, { core, before });

    /* the first failing reason, in the existing order: owned, hub, the kit below, Respect, impound, cash */
    const noVan = fresh({ cash: 900000, vehicles: { car: { dist: 9000 } }, routes: { h1a: t(1, 9), h1b: t(1, 9), x12: t(1, 2), h2a: t(1, 3) } }).P.kitCard('van', 'hoot2');
    const noH1 = fresh(full({}, KITTED)).P.kitCard('van', 'hoot2');
    const low = fresh(full(VAN_H1)), lowC = low.P.kitCard('van', 'hoot2');
    const lowBuy = low.P.buyKit('van', 'hoot2');
    const held = fresh(full(Object.assign({ impound: 2 }, VAN_H1), KITTED)).P.kitCard('van', 'hoot2');
    const poor = fresh(full(VAN_H1, Object.assign({ cash: 1000 }, KITTED))).P.kitCard('van', 'hoot2');
    const both = fresh(full({ impound: 2 }, { cash: 0 })).P.kitCard('van', 'hoot2');
    const ok = fresh(full(VAN_H1, KITTED)).P.kitCard('van', 'hoot2');
    /* revision 8.4 R3 edit (spec 7.3): kit lock reason now reads "Needs Msee wa Route (Respect 450). You have 432, 18 to go." */
    check(G, 'AC-1 (revision 8.4 R3 wording, spec 7.3): the card shows the first failing reason in the existing order: "Buy the 14-seater van first", "Needs Two-tone hooter first", "Needs Msee wa Route (Respect 450). You have 432, 18 to go." (432 on the meter, and no buy path), "Impounded: release it first", "KSh 1,800 short"; with all of them met it is available at KSh 2,800',
      noVan.state === 'locked' && noVan.reason === 'Buy the 14-seater van first' && noH1.state === 'locked' && noH1.reason === 'Needs Two-tone hooter first' &&
      low.P.respect().total === 432 && lowC.state === 'locked' && lowC.reason === 'Needs Msee wa Route (Respect 450). You have 432, 18 to go.' && !lowBuy.ok && low.st.sets.length === 0 &&
      held.state === 'locked' && held.reason === 'Impounded: release it first' && poor.state === 'locked' && poor.reason === 'KSh 1,800 short' &&
      both.reason === 'Needs Two-tone hooter first' && ok.state === 'available' && ok.buyable === true && ok.price === 2800 && ok.pts === 2,
      { noVan, noH1, lowC, held, poor, both, ok });

    /* never sold for the other three classes, whatever the save holds */
    const rich = fresh(full(VAN_H1, KITTED));
    const others = ['tuk', 'car', 'mpv'].map((v) => { const c = rich.P.kitCard(v, 'hoot2'), r = rich.P.buyKit(v, 'hoot2'); return { v, state: c.state, reason: c.reason, ok: r.ok }; });
    const forged = fresh(full(VAN_H1, { car: { looks: ['hoot1', 'hoot2'], fit: { hoot: 'hoot2' } }, mpv: { looks: ['hoot1', 'hoot2'] }, tuk: { looks: ['hoot2'] } }));
    const fs0 = forged.P.get();
    check(G, 'AC-1: never sold for the tuk tuk, the Taxi or the MPV: "14-seater van and bigger only", no buy path, no write; a save edited to hold it on those classes loads without it (and without it equipped)',
      others.every((o) => o.state === 'notsold' && o.reason === '14-seater van and bigger only' && !o.ok) && rich.st.sets.length === 0 &&
      ['tuk', 'car', 'mpv'].every((v) => fs0.vehicles[v].looks.indexOf('hoot2') < 0 && fs0.vehicles[v].fit.hoot !== 'hoot2') && fs0.vehicles.car.looks.join() === 'hoot1', { others, car: fs0.vehicles.car });

    /* the purchase: one write, the cash and the kit together */
    const b = fresh(full(VAN_H1, KITTED)), r0 = b.P.respect().total, s0 = b.P.get();
    const res = b.P.buyKit('van', 'hoot2'), s1 = saved(b.st), again = b.P.buyKit('van', 'hoot2');
    const rest = (s) => { const c = JSON.parse(JSON.stringify(s)); delete c.rev; delete c.cash; delete c.vehicles.van.looks; delete c.vehicles.van.fit.hoot; delete c.stats.spent; return JSON.stringify(c); };
    check(G, 'AC-1: buying it is one write with the cash and the kit together: KSh 900,000 to 897,200, hoot2 in the van looks and fitted in the hoot slot, spent +2,800, rev +1, nothing else in the save changed; a second buy is refused "owned" with no write',
      res.ok && res.written && res.price === 2800 && b.st.count(KEY) === 1 && s1.cash === 897200 && s1.vehicles.van.looks.join() === 'hoot1,hoot2' && s1.vehicles.van.fit.hoot === 'hoot2' &&
      s1.stats.spent === s0.stats.spent + 2800 && s1.rev === s0.rev + 1 && rest(s1) === rest(s0) && !again.ok && again.reason === 'owned' && b.st.count(KEY) === 1 && r0 === 454,
      { res, looks: s1.vehicles.van.looks, r0 });
    /* stale: another tab wrote */
    const sdt = fresh(full(VAN_H1, KITTED));
    const other = JSON.parse(sdt.st.data[KEY]); other.rev += 5; sdt.st.data[KEY] = JSON.stringify(other); sdt.st.reset();
    const sres = sdt.P.buyKit('van', 'hoot2');
    check(G, 'AC-1: the purchase is refused when another tab has written (stale), with no write', !sres.ok && sres.reason === 'stale' && sdt.st.sets.length === 0, sres);
    /* reload keeps it */
    const re = fresh(JSON.parse(b.st.data[KEY]));
    check(G, 'the bought Melody horn survives a reload: owned, fitted, card "owned, equipped", and loading writes nothing',
      re.P.get().vehicles.van.looks.join() === 'hoot1,hoot2' && re.P.get().vehicles.van.fit.hoot === 'hoot2' && re.P.kitCard('van', 'hoot2').state === 'owned' && re.P.kitCard('van', 'hoot2').equipped === true && re.st.sets.length === 0);
  }

  /* ---------- AC-2: +2 Respect, +0.10% nominal, option B unchanged ---------- */
  {
    const b = fresh(full(VAN_H1, KITTED));
    const x0 = b.P.respect(), l0 = b.P.loadout('van');
    b.P.buyKit('van', 'hoot2');
    const x1 = b.P.respect(), l1 = b.P.loadout('van');
    check(G, 'AC-2: owning it adds 2 Respect on the van (2 to 4 on that vehicle, 454 to 456 on the meter) and 0.10% to the nominal Respect term (10 to 20 basis points); the other classes are unchanged',
      x1.pimpBy.van - x0.pimpBy.van === 2 && x1.total - x0.total === 2 && x0.total === 454 && l1.pimp === 4 && l1.bp.term - l0.bp.term === 10 && l1.bp.term === 20 &&
      ['tuk', 'car', 'mpv'].every((v) => x1.pimpBy[v] === x0.pimpBy[v]), { before: x0.pimpBy, after: x1.pimpBy, term: [l0.bp.term, l1.bp.term] });
    const B = D.tripBonusBp;
    const cases = [B(0, 6), B(0, 80), B(1, 80), B(2, 80), B(3, 80), B(3, 0), B(0, 200)];
    /* the fully kitted van of this build: 16 + 2 = 18 points, 90 basis points nominal */
    const vanFull = [0, 1, 2, 3].map((s) => B(s, 18));
    check(G, 'AC-2: option B is unchanged. Worked cases of phase 5: stock seats take the full term (0.3% at 6 points, 4.0% at 80); tier 1 +2% and 4.0% give 6% with 4.0% applied; tier 2 leaves 2.0%; maxed seats squeeze any term to 0% applied while the nominal term is still computed; the term caps at 4.0%. The fully kitted van (18 points, 0.9% nominal) applies 0.9%, 0.9%, 0.9% and 0% at seats tier 0 to 3',
      cases[0].applied === 30 && cases[1].applied === 400 && cases[1].total === 400 && cases[2].total === 600 && cases[2].applied === 400 && cases[3].total === 600 && cases[3].applied === 200 &&
      cases[4].total === 600 && cases[4].applied === 0 && cases[4].term === 400 && cases[5].total === 600 && cases[5].applied === 0 && cases[6].term === 400 &&
      vanFull.map((v) => v.applied).join() === '90,90,90,0' && vanFull.every((v) => v.term === 90) && vanFull[3].total === 600 &&
      D.RESPECT.bpPerPoint === 5 && D.RESPECT.termCapBp === 400 && D.RESPECT.capBp === 600 && D.RESPECT.seatsBp === 200, { cases, vanFull });
    /* the maxed-seats case in a save: buying the horn changes the banked trip bonus by nothing */
    const m0 = fresh(full(Object.assign({ up: { seats: 3 } }, VAN_H1), KITTED)), m1 = fresh(full(Object.assign({ up: { seats: 3 } }, VAN_H1), KITTED));
    m1.P.buyKit('van', 'hoot2');
    const T = { route: 'h3a', vehicle: 'van', endReason: 'terminus', score: 5000, dist: 900, pickups: 3, passengers: 9, nearMiss: 0, smashed: 0, hits: 0, bestCombo: 3, seed: 2, offences: [], contacts: 0 };
    const r0 = m0.P.bankRun(T), r1 = m1.P.bankRun(T);
    const n0 = fresh(full(VAN_H1, KITTED)), n1 = fresh(full(VAN_H1, KITTED)); n1.P.buyKit('van', 'hoot2');
    const q0 = n0.P.bankRun(T), q1 = n1.P.bankRun(T);
    check(G, 'AC-2: with seats and cabin maxed the Melody horn adds nothing to the banked trip bonus (equal bonus with and without it); with stock seats the bonus is no lower with it, and never above the shared +6% cap',
      r0.ok && r1.ok && r0.bonus === r1.bonus && q1.bonus >= q0.bonus && m1.P.loadout('van').bp.applied === 0 && m1.P.loadout('van').bp.total === 600 && n1.P.loadout('van').bp.total === 20,
      { maxed: [r0.bonus, r1.bonus], stock: [q0.bonus, q1.bonus] });
  }

  /* ---------- AC-3: unequip keeps the Respect; a dent delays, never removes ---------- */
  {
    const b = fresh(full(VAN_H1, KITTED));
    b.P.buyKit('van', 'hoot2'); b.st.reset();
    const before = b.P.respect().total;
    const u = b.P.equipKit('van', 'hoot', ''), afterU = b.P.respect().total, cU = b.P.kitCard('van', 'hoot2');
    const e1 = b.P.equipKit('van', 'hoot', 'hoot1'), afterE = b.P.respect().total;
    const e2 = b.P.equipKit('van', 'hoot', 'hoot2');
    check(G, 'AC-3: unequipping the Melody horn keeps its Respect (456 before and after), it stays owned, and the Two-tone hooter can be fitted instead; each change is one free write',
      u.ok && afterU === before && before === 456 && cU.state === 'owned' && cU.equipped === false && e1.ok && afterE === before && e2.ok && b.st.count(KEY) === 3 && b.P.get().cash === 897200 && b.P.get().vehicles.van.fit.hoot === 'hoot2',
      { before, afterU, afterE });
    /* a dent can delay the purchase */
    const d = fresh(full(VAN_H1, Object.assign({ dent: 6 }, KITTED))), dc = d.P.kitCard('van', 'hoot2');
    const d2 = fresh(full(VAN_H1, Object.assign({ dent: 4 }, KITTED))), dc2 = d2.P.kitCard('van', 'hoot2');
    /* and never removes an owned kit: the worst dent on a save that owns it */
    const own = fresh(full({ looks: ['hoot1', 'hoot2'], fit: { hoot: 'hoot2' } }, Object.assign({ dent: 60 }, KITTED)));
    const oc = own.P.kitCard('van', 'hoot2'), os = own.P.get();
    /* revision 8.4 R3 edit (spec 7.3): the dent-delayed reason now reads "Needs Msee wa Route (Respect 450). You have 448, 2 to go." */
    check(G, 'AC-3 (revision 8.4 R3 wording, spec 7.3): a dent can delay the purchase (454 on the meter less a dent of 6 is 448: "Needs Msee wa Route (Respect 450). You have 448, 2 to go."; less 4 it is 450 and available) and never removes an owned kit (dent 60, meter 396: still owned, still fitted, still worth its 2 points, and loading wrote nothing)',
      d.P.respect().total === 448 && dc.state === 'locked' && dc.reason === 'Needs Msee wa Route (Respect 450). You have 448, 2 to go.' && !d.P.buyKit('van', 'hoot2').ok && d2.P.respect().total === 450 && dc2.state === 'available' &&
      own.P.respect().total === 396 && oc.state === 'owned' && oc.equipped === true && os.vehicles.van.looks.join() === 'hoot1,hoot2' && own.P.respect().pimpBy.van === 4 && own.st.sets.length === 0,
      { delayed: d.P.respect().total, dc, owned: own.P.respect().total });
  }

  /* ---------- AC-4: the same event log, no kit id in the run config, the Classic horn ---------- */
  {
    const b = fresh(full(VAN_H1, KITTED));
    const loA = b.P.loadout('van');
    b.P.buyKit('van', 'hoot2');
    const loB = b.P.loadout('van');
    b.P.equipKit('van', 'hoot', '');
    const loC = b.P.loadout('van');
    const out = [];
    for (const [route, seed] of [['h3a', 7], ['h3b', 11], ['x23', 5]]) {
      const cond = { light: 'day', rain: 0, fog: 0 };
      const mk = (lo) => ({ up: lo.up, fit: lo.fit, crew: lo.crew, cond: cond, bp: lo.bp, pimp: lo.pimp });
      const A0 = runTrip(b.MR, route, 'van', seed, mk(loA)), B0 = runTrip(b.MR, route, 'van', seed, mk(loB)), C0 = runTrip(b.MR, route, 'van', seed, mk(loC));
      out.push({ route, seed, same: A0.log === B0.log && B0.log === C0.log && A0.cfg === B0.cfg && B0.cfg === C0.cfg && A0.ticks === B0.ticks && A0.score === B0.score && A0.n === B0.n && A0.n > 50,
        clean: !/hoot|snd[SMLX]|trim\d|ext\d|pimp|looks|"fit"|lowVolume|reducedFlash/.test(B0.cfg), events: A0.n, ticks: A0.ticks });
    }
    check(G, 'AC-4: the same seed with the Two-tone hooter, with the Melody horn equipped and with it owned but unequipped gives the identical run config and the identical event log (three van trips: h3a, h3b, x23), and no kit id, fit slot, Respect figure or setting is in the run config',
      loB.fit.hoot === 'hoot2' && loA.fit.hoot === 'hoot1' && loC.fit.hoot === '' && out.every((o) => o.same && o.clean), out);
    /* settings change nothing either */
    const s = fresh(full(VAN_H1, KITTED));
    const r1 = runTrip(s.MR, 'h3a', 'van', 7, { up: {}, fit: { tyre: '' }, crew: {}, cond: { light: 'day' } });
    s.P.setSetting('lowVolumeStyle', true); s.P.setSetting('reducedFlash', true);
    const lo2 = s.P.loadout('van');
    const r2 = runTrip(s.MR, 'h3a', 'van', 7, { up: {}, fit: { tyre: '' }, crew: {}, cond: { light: 'day' } });
    check(G, 'AC-4: with both settings on, the loadout carries no setting and the same seed gives the identical run config and event log', r1.log === r2.log && r1.cfg === r2.cfg && !('settings' in lo2) && Object.keys(lo2).join() === 'up,fit,crew,pimp,bp,level');
    /* the Classic horn */
    const au = fs.readFileSync(path.join(ROOT, 'js/audio.js'), 'utf8');
    const i0 = au.indexOf('      sfx(function (t) {\n        /* musical matatu horn: pa pa paaa */'), i1 = au.indexOf('    smash:', i0);
    const A = b.A;
    A.setHooter(''); A.lastStyle = null; A.styleCount = 0; A.lowVolumeStyle = true;
    A.sfx.horn(); A.sfx.hornShort();
    const plain = A.lastStyle === null && A.styleCount === 0;
    A.setHooter('nonsense'); const bad = A.hooter;
    A.lowVolumeStyle = false;
    check(G, 'AC-4: the Classic horn is unchanged: the plain horn code in js/audio.js is byte for byte the phase 6 code (sha256), it is what plays when no hooter style is fitted (Classic always sets none), it never reads the low volume level, and an unknown style id falls back to it',
      i0 > 0 && i1 > i0 && sha(au.slice(i0, i1)) === P6_PLAIN_HORN && plain && bad === '' && /if \(A\.setHooter\) A\.setHooter\(''\); if \(A\.setRain\) A\.setRain\(false\);/.test(fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8')),
      { hash: i0 > 0 ? sha(au.slice(i0, i1)) : null, plain, bad });
    const gold = fs.readFileSync(path.join(ROOT, 'tests/sim-golden.cjs'), 'utf8');
    check(G, 'AC-4: tests/sim-golden.cjs is byte for byte the phase 6 file, so none of the 23 golden hashes was re-recorded (they are run in section 0)', sha(gold) === GOLDEN_FILE, sha(gold));
  }

  /* ---------- AC-5: the settings write and the low volume level ---------- */
  {
    const s = fresh(full(VAN_H1, KITTED)), s0 = s.P.get();
    const a = s.P.setSetting('lowVolumeStyle', true), s1 = saved(s.st), n1 = s.st.count(KEY);
    const same = s.P.setSetting('lowVolumeStyle', true), n2 = s.st.count(KEY);
    const bq = s.P.setSetting('reducedFlash', true), s2 = saved(s.st), n3 = s.st.count(KEY);
    const off = s.P.setSetting('lowVolumeStyle', false), s3 = saved(s.st), n4 = s.st.count(KEY);
    const unk = [s.P.setSetting('volume', true), s.P.setSetting('__proto__', true), s.P.setSetting('cash', true)], n5 = s.st.count(KEY);
    const rest = (x) => { const c = JSON.parse(JSON.stringify(x)); delete c.rev; delete c.settings; return JSON.stringify(c); };
    check(G, 'AC-5: each setting change is one write of that one field: low volume on (rev +1, settings.lowVolumeStyle 1), reduced flash on (rev +1, settings.reducedFlash 1), low volume off again; asking for the value already stored writes nothing; nothing else in the save changes (cash, kits, Respect, stats); an unknown key is refused with no write',
      a.ok && a.written && n1 === 1 && s1.settings.lowVolumeStyle === 1 && s1.settings.reducedFlash === 0 && s1.rev === s0.rev + 1 &&
      !same.ok && same.reason === 'same' && n2 === 1 && bq.ok && n3 === 2 && s2.settings.reducedFlash === 1 && s2.settings.lowVolumeStyle === 1 && s2.rev === s0.rev + 2 &&
      off.ok && n4 === 3 && s3.settings.lowVolumeStyle === 0 && s3.settings.reducedFlash === 1 && rest(s3) === rest(s0) && unk.every((u) => !u.ok && u.reason === 'unknown') && n5 === 3,
      { a, same, n: [n1, n2, n3, n4, n5] });
    const st = fresh(full(VAN_H1, KITTED));
    const o = JSON.parse(st.st.data[KEY]); o.rev += 3; st.st.data[KEY] = JSON.stringify(o); st.st.reset();
    const r1 = st.P.setSetting('lowVolumeStyle', true), r2 = st.P.setSetting('reducedFlash', true);
    check(G, 'AC-5: a settings change is refused when another tab has written (stale): no write, the working copy keeps the old values', !r1.ok && r1.reason === 'stale' && !r2.ok && r2.reason === 'stale' && st.st.sets.length === 0 &&
      st.P.settings().lowVolumeStyle === 0 && st.P.settings().reducedFlash === 0, { r1, r2 });
    const re = fresh(JSON.parse(s.st.data[KEY]));
    check(G, 'AC-5: the settings survive a reload, loading writes nothing, and a save with junk in them loads as 0 or 1',
      re.P.settings().reducedFlash === 1 && re.P.settings().lowVolumeStyle === 0 && re.st.sets.length === 0 &&
      JSON.stringify(fresh({ settings: { reducedFlash: 'yes', lowVolumeStyle: 7, extra: 1 } }).P.settings()) === '{"reducedFlash":0,"lowVolumeStyle":0}');
    /* the level every hooter style is played at */
    const A = s.A, seen = [];
    for (const low of [false, true]) {
      A.lowVolumeStyle = low;
      for (const id of ['hoot1', 'hoot2']) {
        A.setHooter(id); A.sfx.horn(); seen.push({ via: 'horn', id: A.lastStyle.id, level: A.lastStyle.level, low });
        A.setHooter(''); A.sfx.kitPreview(id); seen.push({ via: 'preview', id: A.lastStyle.id, level: A.lastStyle.level, low, fitted: A.hooter });
      }
    }
    const n0 = A.styleCount; A.sfx.kitPreview('sndS'); A.sfx.kitPreview('hoot3'); A.sfx.kitPreview();
    const src = fs.readFileSync(path.join(ROOT, 'js/audio.js'), 'utf8');
    const styledFn = src.slice(src.indexOf('function styled(id, t)'), src.indexOf('function playStyle'));
    check(G, 'AC-5: with low volume on, every hooter style (Two-tone and Melody, in a trip and in the Base preview) is played at the reduced level 0.5, and at 1 with it off; every gain in the styled sounds is multiplied by that level; the preview never changes the fitted hooter, and a kit that is not a hooter style plays nothing',
      seen.length === 8 && seen.every((x) => x.level === (x.low ? 0.5 : 1)) && seen.filter((x) => x.via === 'preview').every((x) => x.fitted === '') &&
      A.LOW_VOLUME === 0.5 && D.LOW_VOLUME === 0.5 && A.styleCount === n0 && (styledFn.match(/env\(g, [^;]*\* lv/g) || []).length === 2 && (styledFn.match(/env\(/g) || []).length === 2,
      seen);
    check(G, 'the settings table: two settings, each with a name and a help line, in the order the sheet shows them',
      D.SETTINGS.map((x) => x.key).join() === 'lowVolumeStyle,reducedFlash' && D.SETTINGS.every((x) => x.name && x.help && !/[.]$/.test(x.help)), D.SETTINGS);
  }

  /* ---------- AC-6 (Node part): reading a card, a loadout or a preview table writes nothing ---------- */
  {
    const saves = { owned: full(VAN_H1, KITTED), locked: { cash: 900000, vehicles: { car: { dist: 9000 } }, routes: { h1a: t(1, 9), h1b: t(1, 9), x12: t(1, 2), h2a: t(1, 3) } },
      impounded: full(Object.assign({ impound: 2 }, VAN_H1), KITTED) };
    const out = {};
    for (const name of Object.keys(saves)) {
      const x = fresh(saves[name]), raw = x.st.data[KEY], cash = x.P.cash();
      for (const k of Object.keys(D.KITS)) { x.P.kitCard('van', k); if (D.KIT_VIEW[k] === 'sound') x.A.sfx.kitPreview(k); }
      for (const p of Object.keys(D.PARTS)) x.P.partCard('van', p);
      x.P.loadout('van'); x.P.respect(); x.P.settings();
      out[name] = x.st.sets.length === 0 && x.st.data[KEY] === raw && x.P.cash() === cash && x.P.status().writes === 0;
    }
    check(G, 'AC-6: reading every kit card, part card, the loadout and the sound preview of the van writes nothing and buys nothing, on a save that owns it, one that does not and one where it is impounded', out.owned && out.locked && out.impounded, out);
    check(G, 'the preview table covers exactly the kits on sale: cabin art for Door speakers, Boot box and amp, Seat covers, Custom upholstery and Charging ports, sound for the two hooter styles, nothing for a kit still marked later',
      Object.keys(D.KITS).every((k) => D.KITS[k].later ? D.KIT_VIEW[k] === undefined : (D.KIT_VIEW[k] === (D.KITS[k].slot === 'hoot' ? 'sound' : 'cabin'))) &&
      MR0.Art.CABIN_KITS.slice().sort().join() === Object.keys(D.KIT_VIEW).filter((k) => D.KIT_VIEW[k] === 'cabin').sort().join(), D.KIT_VIEW);
    /* the cabin art: off the glass, the lamps and the indicators */
    const hit = (a, b) => a.x < b.x + b.w - 1e-9 && b.x < a.x + a.w - 1e-9 && a.y < b.y + b.h - 1e-9 && b.y < a.y + a.h - 1e-9;
    const inside = (a, f) => a.x >= f.x - 1e-9 && a.y >= f.y - 1e-9 && a.x + a.w <= f.x + f.w + 1e-9 && a.y + a.h <= f.y + f.h + 1e-9;
    const rows = VEH.map((v) => {
      const l = MR0.Art.cabinLayout(v), no = l.glass.concat(l.lamps);
      let onGlass = 0, outFloor = 0, over = 0, n = 0;
      for (const k of Object.keys(l.kits)) for (const r of l.kits[k]) { n++; if (no.some((q) => hit(r, q))) onGlass++; if (!inside(r, l.floor)) outFloor++; }
      if (no.some((q) => hit(l.floor, q))) onGlass++;
      for (const k of ['sndS', 'sndM', 'ext1']) for (const r of l.kits[k]) if (l.seats.some((q) => hit(r, q))) over++;
      const w = { x: l.wheel.x - l.wheel.r, y: l.wheel.y - l.wheel.r, w: 2 * l.wheel.r, h: 2 * l.wheel.r };
      for (const r of l.kits.sndS.concat(l.kits.ext1)) if (hit(r, w)) over++;
      return { v, n, onGlass, outFloor, over, glass: l.glass.length, lamps: l.lamps.length, seats: l.seats.length, body: inside(l.floor, l.body) };
    });
    check(G, 'the cabin view of the four built classes: every kit rectangle lies inside the cabin floor, the floor touches no glass and no lamp, so no kit art is on a windscreen, a window, a lamp or an indicator; speakers, the boot box and the ports sit clear of the seats and the wheel; there is no cabin art for a minibus or a bus',
      rows.every((r) => r.n > 0 && r.onGlass === 0 && r.outFloor === 0 && r.over === 0 && r.glass === 4 && r.lamps === 8 && r.body) && rows.map((r) => r.seats).join() === '3,5,7,15' &&
      MR0.Art.cabinLayout('minibus') === null && MR0.Art.cabinLayout('bus') === null, rows);
  }

  /* ---------- AC-8 and AC-9: Style 0, four offences, no buy path for a later kit ---------- */
  {
    const b = fresh(full(Object.assign({ style: 60 }, VAN_H1), Object.assign({ extra: { skins: ['gold'], milestones: { style: 1 } } }, KITTED)));
    const st0 = VEH.map((v) => b.P.get().vehicles[v].style);
    b.P.buyKit('van', 'hoot2'); b.P.setSetting('reducedFlash', true); b.P.equipKit('van', 'hoot', '');
    const st1 = VEH.map((v) => saved(b.st).vehicles[v].style);
    const srcs = ['js/data.js', 'js/progress.js', 'js/main.js'].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
    check(G, 'AC-8: Style stays 0 and is fed by nothing: a save edited to style 60 loads as 0, and it is still 0 on every vehicle after buying the Melody horn, changing a setting and unequipping; the only place the code assigns a style is the sanitizer line that sets it to 0',
      st0.join() === '0,0,0,0' && st1.join() === '0,0,0,0' && (srcs.match(/\.style\s*(\+|-)?=(?!=)/g) || []).length === 1 && /out\.style = 0;/.test(srcs), { st0, st1 });
    check(G, 'AC-8: still four kanjo offences (overload, offstage, pirate, oversize), none of them about sound, horns or lights',
      D.KANJO.ORDER.join() === 'overload,offstage,pirate,oversize' && Object.keys(D.KANJO.offences).join() === 'overload,offstage,pirate,oversize' &&
      !Object.keys(D.KANJO.offences).some((k) => /noise|sound|horn|hoot|light|flash/i.test(k + ' ' + D.KANJO.offences[k].name)), D.KANJO.ORDER);
    const later = Object.keys(D.KITS).filter((k) => D.KITS[k].later).sort();
    const max = fresh(full({ looks: ['sndS', 'sndM', 'hoot1', 'hoot2', 'trim1', 'trim2'], fit: { deck: 'sndM', hoot: 'hoot2', trim: 'trim2' }, up: { extras: 1 } }, KITTED));
    const tries = [];
    for (const v of VEH) for (const k of later) {
      const c = D.KITS[k].tier ? max.P.extrasCard(v) : max.P.kitCard(v, k);
      const r = D.KITS[k].tier ? max.P.buyPart(v, 'extras') : max.P.buyKit(v, k);
      tries.push({ v, k, state: c.state, buyable: !!c.buyable, ok: r.ok });
    }
    const forged = fresh(full({ looks: ['sndS', 'sndL', 'sndXL', 'trim1', 'trim2', 'trim3'], fit: { deck: 'sndL', trim: 'trim3' }, up: { extras: 2 } }, {})).P.get().vehicles.van;
    check(G, 'AC-9: every kit still marked later (Speaker stack, Club wall, VIP trim, Onboard Wi-Fi) has no buy path on any class, even on a save that owns everything else at 470 Respect: never buyable, the purchase is refused, nothing is written; a save edited to hold them loads without them (extras stops at tier 1)',
      later.join() === 'ext2,sndL,sndXL,trim3' && max.P.respect().total === 470 && tries.every((x) => !x.buyable && !x.ok && (x.state === 'locked' || x.state === 'notsold' || x.state === 'top')) && max.st.sets.length === 0 &&
      forged.looks.join() === 'sndS,trim1,trim2' && forged.fit.deck === '' && forged.fit.trim === '' && forged.up.extras === 1, { tries: tries.filter((x) => x.buyable || x.ok), forged });
  }

  /* ---------- Must-Pass 11: the static check, and no fare, gate, price or points change ---------- */
  {
    /* the thresholds, derived here from first principles: 80% of the Respect the reference order holds just before each
       purchase, rounded down to 10, from vehicles and routes only */
    let resp = D.VEHICLES.tuk.respect + D.ROUTES.h1a.respect; const mine = {};
    for (const it of D.GOLDEN_PATH) {
      if (it.charAt(0) === 'p') continue;
      const o = it.charAt(0) === 'v' ? D.VEHICLES[it.slice(2)] : D.ROUTES[it.slice(2)];
      mine[it] = Math.floor(resp * 0.8 / 10) * 10; resp += o.respect;
    }
    const shipped = {}; for (const it of Object.keys(P6_GATES)) shipped[it] = (it.charAt(0) === 'v' ? D.VEHICLES : D.ROUTES)[it.slice(2)].needRespect;
    /* a save that owns the Melody horn, and one that does not: every gate in the reference path reads the same threshold,
       and the card of every vehicle and route is in the same state */
    const without = fresh(full(VAN_H1, KITTED)), withIt = fresh(full({ looks: ['hoot1', 'hoot2'], fit: { hoot: 'hoot2' } }, KITTED));
    const cards = (P) => JSON.stringify([VEH.map((v) => { const c = P.vehicleCard(v); return [v, c.state, c.needRespect]; }), ROUTES.map((r) => { const c = P.routeCard(r); return [r, c.state, c.needRespect]; })]);
    /* the reference player buys no pimping: on its path the gate value is vehicles and routes only, with or without the horn in the catalogue */
    const ref = fresh({ cash: 0, vehicles: { car: { dist: 0 } }, routes: { h1a: t(1, 9), h1b: t(1, 9) } });
    check(G, 'static check: with the Melody horn owned, no gate in the reference path moves. The ten thresholds are the phase 6 values (20, 50, 70, 90, 110, 160, 180, 210, 240, 320), equal to 80% of the vehicles-and-routes Respect before each purchase rounded down to 10; they are the same on a save that owns the horn and one that does not; the horn counts toward a gate only inside the 10% share; a save with no kits reads vehicles and routes only',
      JSON.stringify(shipped) === JSON.stringify(P6_GATES) && JSON.stringify(mine) === JSON.stringify(P6_GATES) && cards(without.P) === cards(withIt.P) &&
      withIt.P.gateValue(320) - without.P.gateValue(320) === 2 && withIt.P.gateValue(20) === without.P.gateValue(20) && without.P.gateValue(20) === 432 &&
      ref.P.respect().pimp === 0 && ref.P.gateValue(70) === ref.P.respect().core, { shipped, mine });
    const K = JSON.parse(JSON.stringify(D.KITS)); K.hoot2.later = true;
    const ord = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, Object.keys(o[k]).sort().map((j) => [j, o[k][j]])]));
    /* phase 8 edit: the four rural routes gained a lane tag (route data, revision 8.1). The tag is taken out before the
       hash, so this still proves that no fare, price, gate, licence list or any other route field moved. */
    const routesNoLanes = JSON.parse(JSON.stringify(D.ROUTES, (k, v) => (k === 'lanes' ? undefined : v)));
    /* phase 9 edit: revision 8.2 added the tuk tuk's boost field, the Overlap card (D.PARTS.ovl) and the Nitro boost card's
       tuk tuk effect line. Those three additions are taken out before the hash, so it still proves that no existing fare,
       price, gate, licence list, part or vehicle stat moved. */
    const vehNo82 = JSON.parse(JSON.stringify(D.VEHICLES, (k, v) => (k === 'boost' ? undefined : v)));
    const partsNo82 = JSON.parse(JSON.stringify(D.PARTS, (k, v) => (k === 'ovl' || k === 'effectBoost' ? undefined : v)));
    /* revision 8.4 edit (DECISIONS rev 8.4 item 1): the rank ladder is replaced by the 8 named tiers, which
       tests/respect1-node.cjs pins row by row. The phase 6 ladder is put in its place before the hash, so the hash still
       proves that no vehicle, route, part, Respect number, crew, hub, kanjo or reference path value moved. */
    const P6_RANKS = [{ at: 0, name: 'Mgeni' }, { at: 100, name: 'Dere' }, { at: 300, name: 'Pilot' }, { at: 700, name: 'Mnoma' }, { at: 1200, name: 'Mkubwa wa Stage' }, { at: 1800, name: 'Legend ya Mtaa' }];
    const tables = fnv(JSON.stringify([vehNo82, routesNoLanes, partsNo82, D.RESPECT, D.CREW, D.HUBS, D.KANJO, P6_RANKS, D.GOLDEN_PATH]));
    check(G, 'no fare, gate, price or points change: apart from the Melody horn losing its later mark, the kit table (price shares, points, fit, gates) hashes to the phase 6 value, and so do the vehicles, routes, parts, Respect numbers, crew, hubs, kanjo table, ranks and reference path',
      fnv(ord(K)) === P6_KITS_HASH && tables === P6_TABLES_HASH, { kits: fnv(ord(K)), tables });
  }

  /* ---------- AC-7 (Node part): the dash scan ---------- */
  {
    const scan = ['index.html', 'css/style.css', 'js/data.js', 'js/progress.js', 'js/main.js', 'js/audio.js', 'js/art.js', 'tests/career7-node.cjs', 'tests/career7-browser.cjs', 'tests/run-tests.cjs',
      'tests/career6-node.cjs', 'tests/career5-node.cjs', 'tests/career5-browser.cjs', 'tests/career4-node.cjs', 'tests/career3-node.cjs', 'tests/career-node.cjs', 'EVAL-PHASE-7.md', 'NOTES.md', '.build-logs/BRIEF-PHASE-8.md'];
    /* en dash, em dash and the four curly quotes, built from their code points so that this file holds none of them */
    const DASHES = new RegExp('[' + String.fromCharCode(0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d) + ']', 'g');
    const hits = [];
    for (const f of scan) {
      const p = path.join(ROOT, f);
      if (!fs.existsSync(p)) continue;
      const m = fs.readFileSync(p, 'utf8').match(DASHES);
      if (m) hits.push(f + ' x' + m.length);
    }
    check(G, 'AC-7: no typographic en or em dashes and no curly quotes in the source, copy, tests and notes this phase wrote or edited', hits.length === 0, hits);
  }
}
/* sha256 of tests/sim-golden.cjs at e59b19a: the file that holds the 23 recorded golden hashes */
const GOLDEN_FILE = '0cd24cfb45bcd4b0a14459c0fb0217467178c56265e38d7eec2e8a59e8250afc';

module.exports = { runChecks };
if (require.main === module) {
  const res = [];
  runChecks((g, n, ok, d) => { res.push({ g, n, ok, d }); console.log((ok ? '  PASS ' : '  FAIL ') + '[' + g + '] ' + n + (ok ? '' : '  -> ' + JSON.stringify(d))); });
  const bad = res.filter((r) => !r.ok);
  console.log('\n' + (res.length - bad.length) + '/' + res.length + ' phase 7 Node checks passed');
  process.exit(bad.length ? 1 : 0);
}
