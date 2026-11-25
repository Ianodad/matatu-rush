/* Matatu Rush: Career progress (GAME-SYSTEM 12). One working copy of the save per tab, sanitized on load, changed only
   through write(), which is revision checked. No DOM, no simulation. All storage goes through MR.store.

   Writes happen only when a Career run ends (one write with the whole result) and when the player buys in the Depot
   (one write, cash and ownership together, for a vehicle or a route licence). Never during a run, never per frame,
   never for a preview or a route pick, never on load.

   Phase 3: hubs 1 to 3. A hub is reached only by completing a trip on the link into it (5.2): sanitize derives
   hubs[H].reached from the link's licensed trip count, so no other path (and no hand-edited flag) can grant one.
   Autopilot never writes: main.js does not call bankRun for an autopilot run, and bankRun refuses one as well.

   Phase 4 (kanjo, 6.3 to 6.6): the risks a player may choose for the next trip (overloading, roadside pickups, a route
   with its requirements met but no licence, the one class above the licence) are held in memory only, like the route and
   vehicle picks; the overload toggle is saved in sel.overload with the next run result. A clamped run is one write:
   fare so far, the fines (the wallet never goes below zero), the counters, kanjo.last for the receipt, the respect dent
   (stored only) and the impound. A stage permit, a class endorsement and a release payment are each one write: the cash
   and the permit, endorsement or impound change together. No function here, or anywhere, pays an officer (6.9). */
(function () {
  'use strict';
  var MR = window.MR, D = MR.Data;
  var KEY = 'matatuRush.save', BAK = 'matatuRush.save.bak', BEST_KEY = 'matatuRush.best';
  var SCHEMA_V = 1;

  /* tier caps from GAME-SYSTEM 4.1 and 4.6; nitro exists only for a vehicle with nitro */
  var UP_MAX = { horn: 3, sound: 4, steer: 3, body: 2, engine: 3, brakes: 3, tyreM: 2, tyreW: 2, tyreA: 1, susp: 2, seats: 3, lamps: 3, extras: 2 };
  var NITRO_MAX = 4;
  /* revision 7 fit slots, plus revision 8 hoot and trim (sound install kits use the revision 7 deck slot) */
  var FIT_SLOTS = ['tyre', 'rims', 'livery', 'art', 'glow', 'deck', 'hoot', 'trim'];
  var CREW_MAX = { makanga: 5, rada: 3, stage: 5 };
  var KANJO_KEYS = ['inspections', 'caught', 'fines', 'clamps', 'impounds', 'cleanStreak'];
  var STAT_KEYS = ['runs', 'trips', 'earned', 'spent', 'pickups', 'passengers', 'nearMiss', 'smashed', 'hits', 'dist', 'bestCombo',
    /* revision 8.4: lifetime counters from 8.4 on (REV8-4-RESPECT 6 step 6); they start at 0 on an older save */
    'horns', 'boosts', 'cleared', 'pulloffs'];
  var LEVELS = [0, 1500, 4000, 8000, 14000];
  var NUM_MAX = 999999999;

  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function obj(v) { return isObj(v) ? v : {}; }
  /* own-property membership for ids that come from a save or a caller: '__proto__', 'constructor', 'toString' and other
     inherited names are never treated as a route, vehicle or hub */
  function has(o, k) { return typeof k === 'string' && !!o && Object.prototype.hasOwnProperty.call(o, k); }
  function nn(v, def, max) {
    v = (typeof v === 'number' && isFinite(v)) ? Math.floor(v) : def;
    if (v < 0) v = 0;
    var hi = max === undefined ? NUM_MAX : max;
    return v > hi ? hi : v;
  }
  function bit(v) { return v === 1 || v === true ? 1 : 0; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  var KO = D.KANJO.ORDER;
  function defaultVehicle(id) {
    var up = {}, k;
    /* revision 8.2: the tuk tuk's Nitro boost uses the same key; overlap tiers live in up.ovl (MPV and van) */
    if (D.VEHICLES[id].nitro || D.VEHICLES[id].boost) up.nitro = 0;
    if (D.hasOverlap(id)) up.ovl = 0;
    for (k in UP_MAX) up[k] = 0;
    return { dist: 0, trips: 0, skin: 'default', name: D.VEHICLES[id].plate, style: 0, impound: 0, up: up,
      fit: { tyre: '', rims: '', livery: '', art: '', glow: '', deck: '', hoot: '', trim: '' }, looks: [] };
  }
  function playBy() { var o = {}; for (var i = 0; i < D.PLAY.keys.length; i++) o[D.PLAY.keys[i]] = 0; return o; }
  function defaults() {
    return {
      v: SCHEMA_V, rev: 0, cash: 0,
      sel: { hub: 'H1', route: 'h1a', vehicle: 'tuk', overload: 0 },
      hubs: { H1: { reached: 1, stagePermit: 0 } },
      vehicles: { tuk: defaultVehicle('tuk') },
      routes: { h1a: { lic: 1, endorse: 0, runs: 0, trips: 0, best: 0 } },
      crew: { makanga: 0, rada: 0, stage: 0 },
      /* revision 8.4: play = banked play awards, by = the same by action, carried = the one-time old-save gate cover.
         All earned, never spent; only dent subtracts. flags.rev84 = the 8.4 old-save credit is done (a new Career has none). */
      respect: { dent: 0, play: 0, by: playBy(), carried: 0 },
      kanjo: { inspections: 0, caught: 0, fines: 0, clamps: 0, impounds: 0, cleanStreak: 0, last: null },
      story: { on: 1, ch: 0, beats: {}, choices: {} },
      skins: [], milestones: {},
      stats: { runs: 0, trips: 0, earned: 0, spent: 0, pickups: 0, passengers: 0, nearMiss: 0, smashed: 0, hits: 0, dist: 0, bestCombo: 0, horns: 0, boosts: 0, cleared: 0, pulloffs: 0 },
      settings: { reducedFlash: 0, lowVolumeStyle: 0 },
      flags: { seenIntro: 0, legacyBest: 0, firstRain: 0, headlights: 0, rev84: 1 }
    };
  }

  function cleanName(v, def) {
    return (typeof v === 'string' && v.length > 0 && v.length <= 14 && !/[\u2013\u2014<>]/.test(v)) ? v : def;
  }
  function cleanVehicle(id, src) {
    src = obj(src);
    var out = defaultVehicle(id), up = obj(src.up), fit = obj(src.fit), k;
    out.dist = nn(src.dist, 0);
    out.trips = nn(src.trips, 0);
    out.name = cleanName(src.name, out.name);
    /* no colour skins, looks or nganya stages exist in this build: unknown ids fall back to the default */
    out.skin = 'default';
    out.style = 0;
    out.impound = id === 'tuk' ? 0 : nn(src.impound, 0, 3);
    for (k in out.up) out.up[k] = nn(up[k], 0, k === 'nitro' ? NITRO_MAX : k === 'ovl' ? D.OVERLAP.tiers : UP_MAX[k]);
    var tyre = fit.tyre, tyreKey = { m: 'tyreM', w: 'tyreW', a: 'tyreA' }[tyre];
    out.fit.tyre = (tyreKey && out.up[tyreKey] > 0) ? tyre : '';
    for (var i = 1; i < FIT_SLOTS.length; i++) out.fit[FIT_SLOTS[i]] = '';
    /* revision 8 kits (phase 5): owned kit ids sold for this class are kept, in the build's order, each once; an equipped
       kit must be owned and belong to that slot. Colour skins, rims, liveries and other looks are later phases. */
    var looks = Array.isArray(src.looks) ? src.looks : [];
    out.looks = D.KIT_IDS.filter(function (k) { return looks.indexOf(k) >= 0 && D.kitSold(k, id); });
    /* a kit above another needs the one below it: an edited save with Boot box and amp but no Door speakers keeps neither */
    out.looks = out.looks.filter(function (k) { var nk = D.KITS[k].needKit; return !nk || out.looks.indexOf(nk) >= 0; });
    var slots = ['deck', 'hoot', 'trim'];
    for (i = 0; i < slots.length; i++) {
      var f = fit[slots[i]];
      if (typeof f === 'string' && out.looks.indexOf(f) >= 0 && D.KITS[f].slot === slots[i]) out.fit[slots[i]] = f;
    }
    /* passenger extras: only the tiers sold for this class in this build (Charging ports, MPV and van) */
    var exMax = 0;
    for (i = 0; i < D.EXTRAS.length; i++) if (D.kitSold(D.EXTRAS[i], id) && !D.KITS[D.EXTRAS[i]].later) exMax = i + 1;
    out.up.extras = Math.min(out.up.extras, exMax);
    return out;
  }

  /* 12.3 steps 3, 4 and 7: field by field. Unknown ids are dropped, numbers floored and clamped, the tuk tuk, hub 1 and
     h1a are always present, sel falls back to the tuk tuk on h1a. Loading never takes away something a player owns. */
  function sanitize(src) {
    src = obj(src);
    var out = defaults(), k;
    out.rev = nn(src.rev, 0);
    out.cash = nn(src.cash, 0, D.CASH_MAX);
    var vs = obj(src.vehicles);
    for (k in D.VEHICLES) if (k === 'tuk' || isObj(vs[k])) out.vehicles[k] = cleanVehicle(k, vs[k]);
    var rs = obj(src.routes);
    for (k in D.ROUTES) {
      var r = obj(rs[k]);
      if (k !== 'h1a' && !isObj(rs[k])) continue;
      /* an endorsement exists only where the route has a class above its licence (never on the village loop) */
      out.routes[k] = { lic: k === 'h1a' ? 1 : bit(r.lic), endorse: D.nextClass(D.ROUTES[k]) ? bit(r.endorse) : 0, runs: nn(r.runs, 0), trips: nn(r.trips, 0), best: nn(r.best, 0) };
    }
    /* 5.2: a hub other than the start is reached only by a completed trip on its link, so it is derived from that
       link's licensed trip count. Only reached hubs are kept, each with its stage permit (4.3) if one was bought. */
    out.hubs = hubsFrom(out.routes);
    var hs = obj(src.hubs);
    for (k in out.hubs) out.hubs[k].stagePermit = bit(obj(hs[k]).stagePermit);
    var crew = obj(src.crew);
    for (k in CREW_MAX) out.crew[k] = nn(crew[k], 0, CREW_MAX[k]);
    var rsp = obj(src.respect);
    out.respect.dent = nn(rsp.dent, 0, 60);
    var kj = obj(src.kanjo);
    for (var i = 0; i < KANJO_KEYS.length; i++) out.kanjo[KANJO_KEYS[i]] = nn(kj[KANJO_KEYS[i]], 0);
    out.kanjo.last = cleanLast(kj.last);
    var story = obj(src.story);
    out.story.on = story.on === undefined ? 1 : bit(story.on);
    /* chapter clamped to the furthest reached hub's chapter: hub 1 holds chapters 0 and 1, hub 2 chapter 2, hub 3 chapter 3 */
    out.story.ch = nn(story.ch, 0, reached(out, 'H3') ? 3 : (reached(out, 'H2') ? 2 : 1));
    var st = obj(src.stats);
    for (i = 0; i < STAT_KEYS.length; i++) out.stats[STAT_KEYS[i]] = nn(st[STAT_KEYS[i]], 0);
    var se = obj(src.settings);
    out.settings.reducedFlash = bit(se.reducedFlash); out.settings.lowVolumeStyle = bit(se.lowVolumeStyle);
    var fl = obj(src.flags);
    out.flags.seenIntro = bit(fl.seenIntro); out.flags.legacyBest = bit(fl.legacyBest); out.flags.firstRain = bit(fl.firstRain);
    /* phase 6 (revision 8.3): Headlights, one Career-wide unlock. A stored 0 or 1 is kept, and an owned flag is never
       removed. A save from before this phase has no such key: it is inferred below. This is a sanitize rule, not a
       migration, and nothing is written on load: the value lives in the working copy and goes out with the next write. */
    out.flags.headlights = has(fl, 'headlights') ? bit(fl.headlights) : inferHeadlights(src, out);
    /* Revision 8.4 (REV8-4-RESPECT 6, 10). A save an 8.4 build has written (flags.rev84 1) keeps its stored play, by and
       carried, clamped. Any other save is an old save and gets the one-time credit below. Like Headlights above this is
       a sanitize rule and nothing is written on load: the credit is derived from the stored save alone (the same answer
       on every load), lives in the working copy with flags.rev84 1, and goes out with the next write, after which it is
       never computed again. Ownership is not re-checked here or anywhere: a gate applies to the next purchase only. */
    if (bit(fl.rev84) === 1) {
      out.respect.play = nn(rsp.play, 0, D.PLAY.playMax);
      out.respect.carried = nn(rsp.carried, 0, D.PLAY.carriedMax);
      var by = obj(rsp.by);
      for (i = 0; i < D.PLAY.keys.length; i++) out.respect.by[D.PLAY.keys[i]] = nn(by[D.PLAY.keys[i]], 0, D.PLAY.playMax);
    } else creditOldSave(out);
    out.flags.rev84 = 1;
    /* the saved selection: a licensed route and an owned, free vehicle that is legal there (the licence class, or the
       next class with the route's endorsement), else the tuk tuk on h1a. Overloading is never offered on the village loop. */
    var sel = obj(src.sel), route = has(D.ROUTES, sel.route) && has(out.routes, sel.route) && out.routes[sel.route].lic ? sel.route : 'h1a';
    var veh = (has(D.VEHICLES, sel.vehicle) && has(out.vehicles, sel.vehicle) && out.vehicles[sel.vehicle].impound === 0 && legalIn(out, route, sel.vehicle)) ? sel.vehicle : null;
    /* a saved vehicle that is now impounded: the biggest free lawful owned class on that route; anything else that is
       not valid falls back to the tuk tuk on h1a, as in phase 2 */
    var heldSel = has(out.vehicles, sel.vehicle) && out.vehicles[sel.vehicle].impound > 0;
    for (var vi = D.VEHICLE_ORDER.length - 1; heldSel && !veh && vi >= 0; vi--) {
      var cand = D.VEHICLE_ORDER[vi];
      if (has(out.vehicles, cand) && out.vehicles[cand].impound === 0 && legalIn(out, route, cand)) veh = cand;
    }
    if (!veh) veh = 'tuk';
    if (!legalIn(out, route, veh)) route = 'h1a';
    out.sel = { hub: D.ROUTES[route].hub, route: route, vehicle: veh, overload: D.ROUTES[route].tier >= 1 ? bit(sel.overload) : 0 };
    return out;
  }
  /* Revision 8.4, section 6 (DECISIONS item 7). The highest 8.4 Respect gate among everything save s owns: vehicles and
     licensed routes (their needRespect), every bought part tier (tuk tuk Nitro boost and overlap tiers included), kits,
     passenger extras; Headlights is 0. */
  function ownedGate(s) {
    var need = 0, k, pid, t, i;
    for (k in s.vehicles) {
      if (!has(D.VEHICLES, k)) continue;
      var ve = s.vehicles[k];
      need = Math.max(need, D.VEHICLES[k].needRespect || 0);
      for (pid in ve.up) if (has(D.PARTS, pid)) for (t = 1; t <= ve.up[pid]; t++) need = Math.max(need, D.partGate(pid, t));
      for (i = 0; i < ve.looks.length; i++) need = Math.max(need, D.kitGate(ve.looks[i]));
    }
    for (k in s.routes) if (has(D.ROUTES, k) && s.routes[k].lic === 1) need = Math.max(need, D.ROUTES[k].needRespect || 0);
    return need;
  }
  /* The one-time credit of an old save, on the sanitized copy s. Step 2: play = 2 for each completed trip on record (the
     8.4 completion award, once per trip, so it cannot have been spammed) and nothing else: no past horn, boost, load,
     near miss or combo is rebuilt, so by stays all zero. Step 3: carried = what is still missing to cover the highest
     gate the save already passed, ignoring the dent (a dent is a live penalty that clean trips repair). Steps 4 and 5:
     the dent is kept as stored, and there is no top-up to a next tier. Step 6: the four lifetime counters start at 0. */
  function creditOldSave(s) {
    s.respect.play = Math.min(D.PLAY.playMax, D.PLAY.trip.done * s.stats.trips);
    s.respect.by = playBy();
    s.respect.carried = 0;
    var x = respectOf(s);
    s.respect.carried = Math.min(D.PLAY.carriedMax, Math.max(0, ownedGate(s) - (x.core + x.pimp + s.respect.play)));
    s.stats.horns = 0; s.stats.boosts = 0; s.stats.cleared = 0; s.stats.pulloffs = 0;
  }
  /* 12.2: the seed of the trip a route starts when its run counter is at runs (P.tripSeed uses the save's counter) */
  function seedAt(routeId, runs) {
    return (MR.hash((D.routeSalt(routeId) ^ Math.imul(runs + 1, 0x9e3779b1)) | 0) * 4294967296) >>> 0;
  }
  /* Revision 8.3, Ian's answer 3: a save written before Headlights existed gets them free only if it has already driven
     a night, dawn or dusk trip. The save stores no per-trip light, so its run counters are replayed: run k of a route
     had the default seed of counter k, and its light is what D.conditions gives for that seed without the gate. Only a
     phase 5 build rolled time of day, and only a phase 5 build wrote up.extras on the tuk tuk, so a save without that
     key (phase 4 and earlier) gets 0. Stops at the first non-day run. REPLAY_MAX bounds the work on an edited save with a
     huge counter; a real save finds a non-day run within a few trips (about 40% of rolled trips are not day). */
  var REPLAY_MAX = 5000;
  function inferHeadlights(src, out) {
    var tuk = obj(obj(src.vehicles).tuk);
    if (!has(obj(tuk.up), 'extras')) return 0;
    for (var i = 0; i < D.ROUTE_ORDER.length; i++) {
      var id = D.ROUTE_ORDER[i], n = has(out.routes, id) ? Math.min(out.routes[id].runs, REPLAY_MAX) : 0;
      for (var k = 0; k < n; k++) if (D.conditions(id, seedAt(id, k), { runs: k }).light !== 'day') return 1;
    }
    return 0;
  }
  /* lawful pair in save s: the route licence covers the class, or it is the next class and the route is endorsed */
  function legalIn(s, routeId, vehicleId) {
    if (D.allows(routeId, vehicleId)) return true;
    return D.isOversize(routeId, vehicleId) && has(s.routes, routeId) && s.routes[routeId].endorse === 1;
  }
  /* kanjo.last, the receipt of the last catch (12.2), so the receipt screen survives a reload. Anything malformed is null. */
  function cleanLast(l) {
    if (!isObj(l) || !has(D.ROUTES, l.route) || !has(D.VEHICLES, l.vehicle) || !Array.isArray(l.offences)) return null;
    var offs = KO.filter(function (k) { return l.offences.indexOf(k) >= 0; }), f = obj(l.fines), fines = {}, total = 0;
    if (!offs.length || D.ROUTES[l.route].tier < 1) return null;
    for (var i = 0; i < offs.length; i++) { fines[offs[i]] = nn(f[offs[i]], 0); total += fines[offs[i]]; }
    var imp = l.vehicle === 'tuk' ? 0 : nn(l.impound, 0, D.KANJO.IMPOUND_TRIPS);
    return { n: nn(l.n, 0), route: l.route, vehicle: l.vehicle, offences: offs, fines: fines, fine: total, paid: Math.min(total, nn(l.paid, 0)),
      fare: nn(l.fare, 0), impound: imp, release: imp ? D.VEHICLES[l.vehicle].release : 0, cash: nn(l.cash, 0) };
  }
  function hubsFrom(routes) {
    var hubs = { H1: { reached: 1, stagePermit: 0 } };
    for (var i = 0; i < D.HUB_ORDER.length; i++) {
      var h = D.HUBS[D.HUB_ORDER[i]], link = h.reachedBy;
      if (link && has(routes, link) && routes[link].lic && routes[link].trips >= 1) hubs[h.id] = { reached: 1, stagePermit: 0 };
    }
    return hubs;
  }
  function reached(s, hubId) { return has(s.hubs, hubId) && s.hubs[hubId].reached === 1; }

  function parse(raw) {
    if (typeof raw !== 'string') return null;
    try {
      var o = JSON.parse(raw);
      return (isObj(o) && typeof o.v === 'number' && isFinite(o.v) && o.v >= 0) ? o : null;
    } catch (e) { return null; }
  }
  /* 12.3 step 6: migrations from older schema versions, run in order. Version 1 is the first, so there are none yet. */
  var MIGRATIONS = [];
  function migrate(o) {
    for (var v = Math.floor(o.v); v < SCHEMA_V; v++) if (MIGRATIONS[v]) o = MIGRATIONS[v](o);
    o.v = SCHEMA_V;
    return o;
  }

  /* ---------- session state ---------- */
  var P = MR.Progress = {};
  var work = null;           /* the working copy: every change is applied to this, never to a fresh read */
  var lastRaw = null;        /* the stored string this tab last loaded or wrote ('' when the key was missing) */
  var loadedFrom = 'new';    /* 'new' | 'save' | 'backup' | 'defaults' (both corrupt) */
  var readOnly = '';         /* '' | 'newer' (save from a newer build) | 'stale' (another tab wrote) */
  var writes = 0, failedWrites = 0;
  var chosen = null;         /* vehicle picked in Base for the next trip; persisted with the run result, not on its own */
  var chosenRoute = null;    /* route picked on the Trip or Map tab for the next trip; also persisted only with a run */
  /* phase 4 risks for the next trip, memory only (labelled in the Depot before Drive): */
  var chosenOver = null;     /* the route on which the player picked the one class above the licence (an oversize risk) */
  var overloadOn = false;    /* the overload toggle (saved as sel.overload with the next run result) */
  var roadsideOn = false;    /* stop at roadside pickups without the hub's stage permit */
  P.onChange = null;

  function changed() { if (P.onChange) { try { P.onChange(); } catch (e) { /* UI only */ } } }
  function live() { return MR.store.state() === 'ok'; }
  function readRaw() { var r = MR.store.get(KEY, null); return r === null ? '' : r; }
  function markStale() {
    if (readOnly === 'stale') return;
    readOnly = 'stale';
    changed();
  }

  P.KEY = KEY; P.BAK = BAK; P.SCHEMA_V = SCHEMA_V; P.LEVELS = LEVELS;
  P.sanitize = function (o) { return sanitize(o); };
  P.defaults = defaults;

  /* 12.3: read, parse, fall back to .bak, then defaults. A corrupt string is left untouched until the next real write. */
  P.load = function () {
    readOnly = ''; writes = 0; failedWrites = 0; chosen = null; chosenRoute = null; chosenOver = null; overloadOn = false; roadsideOn = false;
    var raw = MR.store.get(KEY, null);
    lastRaw = raw === null ? '' : raw;
    var o = null;
    if (raw === null) {
      /* 12.4: first Career visit. Classic keys stay exactly as they are; nothing is written until a real change. */
      loadedFrom = 'new';
      work = defaults();
      var best = parseInt(MR.store.get(BEST_KEY, '0'), 10);
      if (isFinite(best) && best > 0) work.flags.legacyBest = 1;
      if (MR.testMode) testUnlock(true);
      return P.status();
    }
    o = parse(raw);
    loadedFrom = 'save';
    if (!o) {
      o = parse(MR.store.get(BAK, null));
      loadedFrom = o ? 'backup' : 'defaults';
    }
    if (!o) { work = defaults(); if (MR.testMode) testUnlock(true); return P.status(); }
    if (o.v > SCHEMA_V) readOnly = 'newer';
    else if (o.v < SCHEMA_V) o = migrate(o);
    work = sanitize(o);
    overloadOn = work.sel.overload === 1;
    if (MR.testMode) testUnlock(false);
    return P.status();
  };

  /* TEST MODE only (js/testmode.js, ?testmode=1; MR.store then reads and writes test keys only, never the real save).
     Everything this build ships is made owned through the normal save model, as one revision-checked write that
     sanitize() validates: every route licensed and endorsed where the class above is built, a completed trip on each hub
     link (so hubs 2 and 3 are reached the only way sanitize allows), every stage permit, every vehicle, Headlights,
     every kit sold for each class (the Melody horn on the van included) and the passenger extras tier. A fresh test
     save starts with MR.TEST_CASH; an existing one is topped back up to it when it falls below a tenth of it. Run on
     every test-mode load, so an older test save gains anything new; nothing is written when it already has it all. */
  function testUnlock(fresh) {
    var before = JSON.stringify(work);
    var want = function (s) {
      var i, k;
      if (fresh || s.cash < MR.TEST_CASH / 10) s.cash = Math.max(s.cash, MR.TEST_CASH);
      for (i = 0; i < D.VEHICLE_ORDER.length; i++) {
        var vid = D.VEHICLE_ORDER[i];
        if (!has(s.vehicles, vid)) s.vehicles[vid] = defaultVehicle(vid);
        var ve = s.vehicles[vid];
        for (k = 0; k < D.KIT_IDS.length; k++) if (D.kitSold(D.KIT_IDS[k], vid) && ve.looks.indexOf(D.KIT_IDS[k]) < 0) ve.looks.push(D.KIT_IDS[k]);
        for (k = 0; k < D.EXTRAS.length; k++) if (D.kitSold(D.EXTRAS[k], vid) && !D.KITS[D.EXTRAS[k]].later) ve.up.extras = Math.max(ve.up.extras, k + 1);
      }
      for (i = 0; i < D.ROUTE_ORDER.length; i++) {
        var rid = D.ROUTE_ORDER[i];
        if (!has(s.routes, rid)) s.routes[rid] = { lic: 1, endorse: 0, runs: 0, trips: 0, best: 0 };
        s.routes[rid].lic = 1;
        var nc = D.nextClass(D.ROUTES[rid]);
        if (nc && has(D.VEHICLES, nc)) s.routes[rid].endorse = 1;
      }
      for (i = 0; i < D.HUB_ORDER.length; i++) {
        var link = D.HUBS[D.HUB_ORDER[i]].reachedBy;
        if (link && s.routes[link].trips < 1) { s.routes[link].trips = 1; s.routes[link].runs = Math.max(s.routes[link].runs, 1); }
      }
      s.hubs = hubsFrom(s.routes);
      for (k in s.hubs) s.hubs[k].stagePermit = 1;
      s.flags.headlights = 1;
    };
    var probe = clone(work); want(probe); probe = sanitize(probe); probe.rev = work.rev;
    if (JSON.stringify(probe) === before) return;
    write(want);
  }

  /* Revision-checked write (12.5, Q34 default). If the stored save is not the one this tab last loaded or wrote, another
     tab has written: nothing is written, Career turns read-only and the Depot asks for a reload. Otherwise the change is
     applied to the working copy, rev goes up by one, the previous stored string goes to .bak if it parses, then the new
     save is stored. Once MR.store is memory only (unavailable from the start, or failed mid-session) no other tab can
     reach this tab's memory, so the check is skipped and the working copy keeps every later change. */
  function write(mutate) {
    if (readOnly === 'stale') return { ok: false, written: false, reason: 'stale' };
    if (readOnly === 'newer') {
      /* 12.3 step 5: play from the sanitized copy in memory, never write */
      var mem = clone(work); mutate(mem); work = sanitize(mem); work.rev = mem.rev;
      changed();
      return { ok: true, written: false, reason: 'newer' };
    }
    var raw = '';
    if (live()) {
      raw = readRaw();
      /* compare only while storage is still live after the read. If the read itself failed, MR.store is now memory only
         and raw is just the fallback, not another tab's save: carry on from the working copy (12.6), never mark stale. */
      if (!live()) raw = '';
      else if (raw !== lastRaw) { markStale(); return { ok: false, written: false, reason: 'stale' }; }
    }
    var next = clone(work);
    /* revision 8.4: a mutator must change fields of s.flags and s.respect in place and never replace either object.
       sanitize() below treats a save without flags.rev84 = 1 as an old save and would credit it again. */
    mutate(next);
    var rev = work.rev + 1;
    next = sanitize(next);
    next.rev = rev;
    var text = JSON.stringify(next);
    if (raw && parse(raw)) MR.store.set(BAK, raw);
    MR.store.set(KEY, text);
    work = next;
    lastRaw = text;
    writes++;
    if (!live()) failedWrites++;
    changed();
    return { ok: true, written: live(), reason: live() ? '' : MR.store.state() };
  }

  /* a cheap check on Depot open and before Drive: has another tab written since this tab last loaded or wrote? */
  P.checkStale = function () {
    if (readOnly === '' && live()) {
      var raw = readRaw();
      /* a read that failed turns the session memory only; that is not a change from another tab */
      if (live() && raw !== lastRaw) markStale();
    }
    return readOnly === 'stale';
  };
  /* the storage event is only a faster notice; the check inside write() is the guard */
  P.onStorageEvent = function (e) {
    var physical = MR.storeKey ? MR.storeKey(MR.store.key ? MR.store.key(KEY) : KEY) : (MR.store.key ? MR.store.key(KEY) : KEY);
    if (!e || (e.key !== physical && e.key !== null) || !live() || readOnly) return;
    var nv = e.key === null ? '' : (e.newValue === null ? '' : e.newValue);
    if (nv !== lastRaw) markStale();
  };

  P.status = function () {
    return { storage: MR.store.state(), storageOk: MR.store.isOk(), loadedFrom: loadedFrom, readOnly: readOnly,
      writes: writes, rev: work ? work.rev : 0 };
  };
  P.canChange = function () { return readOnly !== 'stale'; };

  /* Depot notices, most important first. Plain sentences, no dashes. */
  P.notices = function () {
    var out = [], st = MR.store.state();
    if (readOnly === 'stale') out.push({ id: 'stale', text: 'Career was changed in another tab. Reload to continue.' });
    if (readOnly === 'newer') out.push({ id: 'newer', text: 'This save is from a newer version of Matatu Rush. You can drive, but nothing will be saved here.' });
    if (st === 'none') out.push({ id: 'nostore', text: 'Progress cannot be saved on this device' });
    if (st === 'failed') out.push({ id: 'failed', text: 'Progress from this session cannot be saved' });
    if (loadedFrom === 'backup') out.push({ id: 'backup', text: 'The last save could not be read, so the backup was loaded.' });
    if (loadedFrom === 'defaults') out.push({ id: 'corrupt', text: 'The saved Career could not be read, so it starts fresh. The old save stays until your next trip.' });
    return out;
  };

  P.get = function () { return clone(work); };
  P.cash = function () { return work.cash; };
  P.owns = function (id) { return has(work.vehicles, id); };
  P.level = function (dist) { var l = 1; for (var i = 1; i < LEVELS.length; i++) if (dist >= LEVELS[i]) l = i + 1; return l; };

  P.reached = function (hubId) { return reached(work, hubId); };
  P.licensed = function (routeId) { return has(D.ROUTES, routeId) && has(work.routes, routeId) && work.routes[routeId].lic === 1; };
  P.endorsed = function (routeId) { return has(D.ROUTES, routeId) && has(work.routes, routeId) && work.routes[routeId].endorse === 1; };
  P.permit = function (hubId) { return reached(work, hubId) && work.hubs[hubId].stagePermit === 1; };
  P.impound = function (id) { return has(work.vehicles, id) ? work.vehicles[id].impound : 0; };
  /* lawful: the licence class filter (5.6), or the next class on an endorsed route (also the lawful murram exception) */
  P.legal = function (routeId, vehicleId) { return legalIn(work, routeId, vehicleId); };
  function free(id) { return has(D.VEHICLES, id) && has(work.vehicles, id) && work.vehicles[id].impound === 0; }
  /* owned, free (not impounded) vehicles that are lawful on the route, smallest class first (the vehicle class filter) */
  P.vehiclesFor = function (routeId) {
    var out = [];
    for (var i = 0; i < D.VEHICLE_ORDER.length; i++) { var id = D.VEHICLE_ORDER[i]; if (free(id) && P.legal(routeId, id)) out.push(id); }
    return out;
  };
  /* Can a trip start lawfully with this pair? A licensed route, an owned vehicle that is not impounded, lawful there. */
  P.canDrive = function (routeId, vehicleId) {
    if (!P.licensed(routeId)) return { ok: false, reason: 'No licence for this route' };
    if (!has(D.VEHICLES, vehicleId) || !has(work.vehicles, vehicleId)) return { ok: false, reason: 'You do not own a vehicle for this route' };
    if (work.vehicles[vehicleId].impound > 0) return { ok: false, reason: 'The ' + D.VEHICLES[vehicleId].name + ' is impounded' };
    if (!P.legal(routeId, vehicleId)) return { ok: false, reason: 'The ' + D.VEHICLES[vehicleId].name + ' is not licensed on this route' };
    return { ok: true, reason: '' };
  };
  /* 6.4 "No route licence": a route whose trip requirements are met (hub reached, the listed trips done) but whose
     licence has not been bought can be driven as a labelled risk. Never the village loop (licensed from the start). */
  P.pirateOk = function (routeId) {
    if (!has(D.ROUTES, routeId) || P.licensed(routeId) || D.ROUTES[routeId].tier < 1) return false;
    var c = P.routeCard(routeId);
    return c.state === 'available' || (c.state === 'locked' && (c.need === 'cash' || c.need === 'respect'));
  };
  /* Can a trip start at all, lawful or as a chosen risk? The route licensed or pirate-able, the vehicle owned and free,
     and either lawful or the one class above the licence. */
  P.canStart = function (routeId, vehicleId) {
    if (!P.licensed(routeId) && !P.pirateOk(routeId)) return { ok: false, reason: 'No licence for this route' };
    if (!free(vehicleId)) return { ok: false, reason: has(work.vehicles, vehicleId) ? 'The ' + D.VEHICLES[vehicleId].name + ' is impounded' : 'You do not own a vehicle for this route' };
    if (!P.legal(routeId, vehicleId) && !D.isOversize(routeId, vehicleId)) return { ok: false, reason: 'The ' + D.VEHICLES[vehicleId].name + ' is not licensed on this route' };
    return { ok: true, reason: '' };
  };
  /* the vehicle for the next trip: the one picked in Base (no write), else the saved selection. risk = true picks the
     one class above the route licence (an oversize risk, labelled in Base and on the Trip tab). */
  P.choose = function (id, risk) {
    var route = P.current().route;
    if (!free(id)) return P.current();
    if (P.legal(route, id)) { chosen = id; chosenOver = null; }
    else if (risk && D.isOversize(route, id)) { chosen = id; chosenOver = route; }
    return P.current();
  };
  /* the route for the next trip (no write). If the vehicle set for the next trip is not lawful there, the biggest
     owned class that is takes its place (never an oversize pick); if none is owned, current().vehicle is null and Drive
     is not offered. risk = true picks a route without its licence, when its requirements are met. */
  P.chooseRoute = function (id, risk) {
    if (!P.licensed(id) && !(risk && P.pirateOk(id))) return P.current();
    chosenRoute = id;
    var cur = P.current();
    if (cur.vehicle && cur.vehicle !== chosen) { chosen = cur.vehicle; chosenOver = null; }
    return cur;
  };
  /* the two pre-trip toggles (no write). Neither is offered on the village loop, and roadside pickups are lawful stops,
     not a toggle, where the hub's stage permit is owned. */
  P.setRisk = function (kind, on) {
    if (kind === 'overload') overloadOn = !!on;
    else if (kind === 'roadside') roadsideOn = !!on;
    return P.current();
  };
  P.current = function () {
    var route = (chosenRoute && (P.licensed(chosenRoute) || P.pirateOk(chosenRoute))) ? chosenRoute : work.sel.route;
    var want = (chosen && free(chosen)) ? chosen : work.sel.vehicle, v = null;
    if (free(want) && (P.legal(route, want) || (want === chosen && chosenOver === route && D.isOversize(route, want)))) v = want;
    else { var list = P.vehiclesFor(route); v = list.length ? list[list.length - 1] : null; }
    var r = D.ROUTES[route], kj = r.tier >= 1, permit = kj && P.permit(r.hub);
    return { hub: r.hub, route: route, vehicle: v, licensed: P.licensed(route), endorsed: P.endorsed(route), permit: permit,
      overload: kj && overloadOn, offstage: kj && !permit && roadsideOn, oversize: !!v && D.isOversize(route, v) && !P.endorsed(route) };
  };
  function ctxOf(c) { return { licensed: c.licensed, endorsed: c.endorsed, permit: c.permit, overload: c.overload, offstage: c.offstage }; }
  /* the kanjo plan of the next trip with this seed (offences, catch chance, inspection point, listed fines, release).
     Phase 5: the fines use that trip's time of day (a night fine is the same multiple of the night stage fare). */
  P.plan = function (seed) {
    var c = P.current();
    if (!c.vehicle) return null;
    var x = ctxOf(c); x.tod = condIn(work, c.route, seed).light;
    return D.tripPlan(c.route, c.vehicle, seed, x);
  };
  /* 12.2: the seed of a route's next trip comes from the route id and its run count */
  P.tripSeed = function (routeId) {
    return seedAt(routeId, has(work.routes, routeId) ? work.routes[routeId].runs : 0);
  };

  /* Base card state for a vehicle (4.6): owned, available (with price), or locked with its reason. Derived, never stored. */
  P.vehicleCard = function (id) {
    if (!has(D.VEHICLES, id)) return { id: id, state: 'locked', badge: '', reason: 'unknown', price: 0 };
    var v = D.VEHICLES[id];
    if (has(work.vehicles, id)) {
      var imp = work.vehicles[id].impound;
      /* revision 8.4 R3: carry the band tag on every card (owned too), so the Base strip and the Map can show it */
      return { id: id, state: 'owned', badge: imp ? 'Impounded' : 'Owned', price: v.price, level: P.level(work.vehicles[id].dist), impound: imp, release: imp ? v.release : 0, needRespect: v.needRespect, rank: D.rankOf(v.needRespect).name };
    }
    if (!reached(work, v.hub)) return { id: id, state: 'locked', badge: 'Reach ' + D.HUBS[v.hub].name, reason: 'Reach ' + D.HUBS[v.hub].name, price: v.price, hub: v.hub, needRespect: v.needRespect, rank: D.rankOf(v.needRespect).name };
    /* phase 5 (2.3): a vehicle needs Respect as well as cash; pimping counts up to 10% of the gate.
       Revision 8.4 R3 (spec 7.3): the reason names the band and the points to go on the gate value (play + carried + core
       + up-to-10%-pimp less dent). If cash is also short, the second line is "KSh N short" (set on shortCash and
       appended by main.js so the renderer stays the single owner of the layout). */
    if (!P.gatePass(v.needRespect)) {
      var vhave = P.gateValue(v.needRespect);
      var vshort = work.cash < v.price ? v.price - work.cash : 0;
      return Object.assign({ id: id, state: 'locked', badge: routeBadge(v.needRespect), reason: routeReason(v.needRespect, vhave), price: v.price, need: 'respect', shortCash: vshort }, gateInfo(v.needRespect, vhave));
    }
    if (work.cash < v.price) {
      var short = v.price - work.cash;
      return { id: id, state: 'locked', badge: MR.formatKsh(v.price), reason: MR.formatKsh(short) + ' short', price: v.price, short: short, needRespect: v.needRespect, rank: D.rankOf(v.needRespect).name };
    }
    return { id: id, state: 'available', badge: MR.formatKsh(v.price), price: v.price, needRespect: v.needRespect, rank: D.rankOf(v.needRespect).name };
  };

  /* A purchase is one write: the cash and the new vehicle change together, and the new vehicle is selected. */
  P.buyVehicle = function (id) {
    if (!has(D.VEHICLES, id)) return { ok: false, reason: 'unknown' };
    var v = D.VEHICLES[id];
    if (readOnly === 'stale' || P.checkStale()) return { ok: false, reason: 'stale' };
    var card = P.vehicleCard(id);
    if (card.state !== 'available') return { ok: false, reason: card.state === 'owned' ? 'owned' : 'locked' };
    var res = write(function (s) {
      s.cash -= v.price;
      s.vehicles[id] = defaultVehicle(id);
      s.stats.spent += v.price;
      /* the new vehicle is set for the next trip when the route set now allows it (the class filter) */
      if (D.allows(s.sel.route, id)) s.sel.vehicle = id;
    });
    if (res.ok && D.allows(P.current().route, id)) chosen = id;
    return res;
  };

  /* Route licence card (4.3, 5.5): licensed, available (with price) or locked with its reason. Derived, never stored.
     Unlock: the route's hub reached, the listed completed licensed trips on the feeding route, Respect (phase 5, 2.3:
     80% of the reference path, pimping counting up to 10% of the gate, less the dent) and the licence price. */
  P.routeCard = function (id) {
    if (!has(D.ROUTES, id)) return { id: id, state: 'locked', reason: 'unknown', price: 0 };
    var r = D.ROUTES[id], i;
    /* revision 8.4 R3: the band tag goes on every card (licensed and locked alike), so the Map rows and the detail
       can show the tier name beside the route name even when the card itself is not Respect-locked */
    var rankName = D.rankOf(r.needRespect).name;
    if (P.licensed(id)) return { id: id, state: 'licensed', badge: 'Licensed', price: r.price, needRespect: r.needRespect, rank: rankName };
    if (!reached(work, r.hub)) {
      var hb = D.HUBS[r.hub];
      return { id: id, state: 'locked', badge: 'Locked', reason: 'Reach ' + hb.name + ' first (finish a trip on the ' + D.ROUTES[hb.reachedBy].name + ')', price: r.price, need: 'hub', needRespect: r.needRespect, rank: rankName };
    }
    for (i = 0; i < r.needs.length; i++) {
      var nid = r.needs[i][0], n = r.needs[i][1], have = has(work.routes, nid) ? work.routes[nid].trips : 0;
      if (have < n) return { id: id, state: 'locked', badge: 'Locked', reason: 'Needs ' + n + (n === 1 ? ' trip' : ' trips') + ' on the ' + D.ROUTES[nid].name + ' (' + Math.min(have, n) + ' of ' + n + ')', price: r.price, need: 'trips', needRespect: r.needRespect, rank: rankName };
    }
    if (!P.gatePass(r.needRespect)) {
      var rhave = P.gateValue(r.needRespect);
      var rshort = work.cash < r.price ? r.price - work.cash : 0;
      return Object.assign({ id: id, state: 'locked', badge: routeBadge(r.needRespect), reason: routeReason(r.needRespect, rhave), price: r.price, need: 'respect', shortCash: rshort }, gateInfo(r.needRespect, rhave));
    }
    if (work.cash < r.price) {
      var short = r.price - work.cash;
      return { id: id, state: 'locked', badge: MR.formatKsh(r.price), reason: MR.formatKsh(short) + ' short', price: r.price, short: short, need: 'cash', needRespect: r.needRespect, rank: rankName };
    }
    return { id: id, state: 'available', badge: MR.formatKsh(r.price), price: r.price, needRespect: r.needRespect, rank: rankName };
  };
  /* A licence purchase is one write: the cash and the licence change together. It does not select the route. */
  P.buyLicence = function (id) {
    if (!has(D.ROUTES, id)) return { ok: false, reason: 'unknown' };
    var r = D.ROUTES[id];
    if (readOnly === 'stale' || P.checkStale()) return { ok: false, reason: 'stale' };
    var card = P.routeCard(id);
    if (card.state !== 'available') return { ok: false, reason: card.state === 'licensed' ? 'licensed' : 'locked' };
    return write(function (s) {
      s.cash -= r.price;
      var ro = has(s.routes, id) ? s.routes[id] : { lic: 0, endorse: 0, runs: 0, trips: 0, best: 0 };
      ro.lic = 1;
      s.routes[id] = ro;
      s.stats.spent += r.price;
    });
  };

  /* One write per run end (12.5): fare, trip bonus, trip credit, distance and stats together, so a reload can never
     keep the fare and drop the rest. r: { autopilot, route, vehicle, endReason ('terminus' | 'crash' | 'quit' |
     'clamped'), score, dist, pickups, passengers, nearMiss, smashed, hits, bestCombo, and from phase 4: seed, overload,
     offstage, offences (the trip plan's list), checkpoints (passed this trip) }. A quit from pause banks the fare so far,
     with no trip bonus, no trip credit and no route best (2.1 edge rules).
     Phase 4: the offences are recomputed here from the save and the two toggles, and must equal the list the trip was
     started with, so a pair the licence does not cover never banks unless it was driven as a declared risk. A clamp is
     valid only with an offence and only if the trip seed's inspection roll hit (a compliant crew is never penalised).
     A clamped run banks the fare so far and charges the listed fines in the same write: no trip bonus, no trip credit,
     the wallet floored at zero with no debt, kanjo.last for the receipt, the dent (capped at 60) and the impound (3 trips;
     never the tuk tuk). A completed trip in another vehicle takes one trip off every impound. */
  P.tripBonus = function (routeId, vehicleId) { return D.tripBonus(D.ROUTES[routeId], D.VEHICLES[vehicleId]); };
  function sameList(a, b) { return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every(function (x, i) { return x === b[i]; }); }
  P.bankRun = function (r) {
    var refuse = function (why) { return { ok: false, written: false, reason: why, banked: 0, bonus: 0, play: null }; };
    if (!r || r.autopilot) return refuse('autopilot');
    /* revision 8.4 (R2, Codex round 1 must-fix 5): a preview trip banks nothing and earns nothing, the same way as
       an autopilot trip. main.js never calls bankRun for a preview, but the contract must hold here too so a
       defensive call (a test, a tool, a future caller) cannot slip play through this path. */
    if (r.preview) return refuse('preview');
    if (!has(D.ROUTES, r.route) || !has(D.VEHICLES, r.vehicle) || !has(work.vehicles, r.vehicle)) return refuse('invalid');
    var route = D.ROUTES[r.route], veh = D.VEHICLES[r.vehicle];
    var licensed = P.licensed(route.id);
    if (!licensed && !P.pirateOk(route.id)) return refuse('invalid');
    if (work.vehicles[veh.id].impound > 0) return refuse('impounded');
    /* the vehicle class filter is a guard here as well: a pair that is neither lawful nor the one class above never banks */
    if (!P.legal(route.id, veh.id) && !D.isOversize(route.id, veh.id)) return refuse('notAllowed');
    var kj = route.tier >= 1, permit = kj && P.permit(route.hub);
    var ctx = { licensed: licensed, endorsed: P.endorsed(route.id), permit: permit, overload: kj && !!r.overload, offstage: kj && !permit && !!r.offstage };
    var offs = D.offences(route.id, veh.id, ctx);
    /* a risk that was not declared when the trip started (pirate, oversize, or a toggle) is refused, never banked */
    if (!sameList(offs, Array.isArray(r.offences) ? r.offences : [])) return refuse('notAllowed');
    var seed = nn(r.seed, 0, 4294967295);
    /* phase 5: the trip's conditions are recomputed from the save and the seed, as the trip was started with them */
    var cond = condIn(work, route.id, seed);
    ctx.tod = cond.light;
    var plan = D.tripPlan(route.id, veh.id, seed, ctx), lo = P.loadout(veh.id);
    var clamped = r.endReason === 'clamped';
    if (clamped && (!offs.length || !(plan.catchAt > 0) || nn(r.dist, 0) < Math.floor(plan.catchAt))) return refuse('invalid');
    var done = r.endReason === 'terminus';
    /* a completed licensed trip on a link reaches its hub, in the same write as the rest of the result */
    var arrived = done && licensed && route.to && !reached(work, route.to) ? route.to : null;
    /* the trip bonus (2.1): Stage connections, the night premium and option B's shared +6% cap for this vehicle */
    var score = nn(r.score, 0), bonus = done ? D.tripBonus(route, veh, { stage: work.crew.stage, tod: cond.light, bp: lo.bp.total }) : 0, banked = score + bonus;
    /* 2.3 and 5.10: a trip that touched a cyclist, an animal or a cart dents respect by 2; a completed trip with no offence
       and no such contact repairs 2 */
    var contact = nn(r.contacts, 0) > 0, dent0 = work.respect.dent;
    /* Revision 8.4 (REV8-4-RESPECT 3.1, 3.3, 9). Play award: computed from clamped integer counters the Career layer
       counts off g.onEvent (hoots and boosts from a horn event with g.cfg.nitroOn off and on, boosts also from an
       overlap event, scattered from ev.scattered on each horn, chains from a pickup whose combo hits the class comboCap,
       pulloffs lifetime only). D.playAward is pure; this one line is what writes play to the save. A refused bank
       (autopilot, preview, invalid, stale) does not reach here and earns nothing. */
    var play0 = respectOf(work), rankWas = play0.rank, totalWas = play0.total;
    var counts = { endReason: r.endReason, dist: nn(r.dist, 0), passengers: nn(r.passengers, 0),
      hoots: nn(r.hoots, 0), boosts: nn(r.boosts, 0), scattered: nn(r.scattered, 0),
      nearMiss: nn(r.nearMiss, 0), chains: nn(r.chains, 0) };
    var award = D.playAward(counts, route.id, veh.id);
    var last = null;
    var res = write(function (s) {
      var ve = s.vehicles[veh.id];
      if (!has(s.routes, route.id)) s.routes[route.id] = { lic: 0, endorse: 0, runs: 0, trips: 0, best: 0 };
      var ro = s.routes[route.id], kjs = s.kanjo;
      s.cash = Math.min(D.CASH_MAX, s.cash + banked);
      /* the selection is saved only for a lawful, licensed pair; a risk pick stays a memory-only choice */
      if (licensed && P.legal(route.id, veh.id)) s.sel = { hub: route.hub, route: route.id, vehicle: veh.id, overload: ctx.overload ? 1 : 0 };
      else s.sel.overload = D.ROUTES[s.sel.route].tier >= 1 && ctx.overload ? 1 : 0;
      ve.dist += nn(r.dist, 0);
      if (done) ve.trips++;
      ro.runs++;
      if (done && ro.lic) ro.trips++;
      if (r.endReason !== 'quit') ro.best = Math.max(ro.best, score);
      var st = s.stats;
      st.runs++;
      if (done) st.trips++;
      st.earned += banked;
      st.pickups += nn(r.pickups, 0); st.passengers += nn(r.passengers, 0); st.nearMiss += nn(r.nearMiss, 0);
      st.smashed += nn(r.smashed, 0); st.hits += nn(r.hits, 0); st.dist += nn(r.dist, 0);
      st.bestCombo = Math.max(st.bestCombo, nn(r.bestCombo, 0));
      /* Revision 8.4 (REV8-4-RESPECT 3.1, 3.3, 10). Play Respect: add the award to s.respect.play and s.respect.by in
         place, so sanitize() on this same write keeps the stored play exactly (the file-level comment above write()
         says: a mutator must change fields of s.respect in place, never replace the object, or sanitize would treat
         the save as an old save and credit it again). Lifetime counters (hoots since 8.4, boosts, cleared riders,
         pulloffs) go up too, from the clamped integer counters; pulloffs earn no Respect. */
      if (award && award.total > 0) {
        s.respect.play = Math.min(D.PLAY.playMax, s.respect.play + award.total);
        for (var pk = 0; pk < D.PLAY.keys.length; pk++) {
          var pkey = D.PLAY.keys[pk];
          s.respect.by[pkey] = Math.min(D.PLAY.playMax, (s.respect.by[pkey] || 0) + (award.by[pkey] || 0));
        }
      }
      st.horns += nn(r.hoots, 0); st.boosts += nn(r.boosts, 0);
      st.cleared += nn(r.scattered, 0); st.pulloffs += nn(r.pulloffs, 0);
      /* first arrival only: do not replace an existing hub record (that would wipe a bought stage permit) */
      if (arrived) s.hubs[arrived] = { reached: 1, stagePermit: 0 };
      kjs.inspections += nn(r.checkpoints, 0, 999);
      if (offs.length) kjs.cleanStreak = 0; else if (done) kjs.cleanStreak++;
      if (contact) s.respect.dent = Math.min(D.RESPECT.dentCap, s.respect.dent + D.RESPECT.contactDent);
      else if (done && !offs.length) s.respect.dent = Math.max(0, s.respect.dent - D.RESPECT.repair);
      /* 5.9: the scripted first rain trip, once driven, sets the flag; random rain may follow */
      if (cond.scripted) s.flags.firstRain = 1;
      /* a completed trip takes one trip off every vehicle held at the pound (the vehicle driven is never held) */
      if (done) for (var k in s.vehicles) if (k !== veh.id && s.vehicles[k].impound > 0) s.vehicles[k].impound--;
      if (clamped) {
        var listed = plan.fineTotal, have = s.cash, paid = Math.min(have, listed);
        s.cash = have - paid;   /* never below zero; no debt is carried */
        kjs.caught++; kjs.clamps++; kjs.fines += offs.length;
        s.respect.dent = Math.min(D.KANJO.DENT_CAP, s.respect.dent + plan.dent);
        if (plan.impound) { ve.impound = D.KANJO.IMPOUND_TRIPS; kjs.impounds++; }
        last = { n: kjs.caught, route: route.id, vehicle: veh.id, offences: offs.slice(), fines: plan.fines, fine: listed, paid: paid,
          fare: score, impound: plan.impound ? D.KANJO.IMPOUND_TRIPS : 0, release: plan.release, cash: s.cash };
        kjs.last = last;
      }
    });
    res.banked = res.ok ? banked : 0; res.bonus = bonus; res.fare = score; res.cash = work.cash;
    res.arrived = res.ok && arrived && reached(work, arrived) ? arrived : null;
    res.routeBest = has(work.routes, route.id) ? work.routes[route.id].best : 0;
    res.offences = offs; res.licensed = licensed;
    res.cond = cond; res.contact = contact; res.dent = work.respect.dent; res.dentWas = dent0;
    res.clamped = res.ok && clamped;
    res.receipt = res.ok && clamped ? clone(work.kanjo.last) : null;
    /* Revision 8.4 (REV8-4-RESPECT 7.2). The result screen reads play, rankWas, rank, respectTotal and respectTotalWas
       off res; the new rank line is shown when rank differs from rankWas. On a refused bank the res carries no play
       object (refuse() sets it to null above), so the result screen leaves the Respect rows blank. */
    if (res.ok) {
      var now = respectOf(work);
      res.play = { by: clone(award.by), capped: award.capped.slice(), total: award.total, max: award.max, atMax: award.atMax };
      res.rankWas = rankWas; res.rank = now.rank;
      res.respectTotal = now.total; res.respectTotalWas = totalWas;
      res.respectNext = now.next ? { name: now.next.name, at: now.next.at, toGo: Math.max(0, now.next.at - now.total) } : null;
    } else {
      res.play = null;
    }
    return res;
  };

  /* ======================= Phase 5: Respect (drop 18), Base (drops 19, 23, 24, 27, 28), crew (drop 20) =======================
     Everything here is derived from the save on demand and never stored; only respect.dent (and, from revision 8.4,
     respect.play, respect.by and respect.carried) is stored. Every purchase,
     fit and equip below is one write that changes the cash and the item together. Nothing here runs during a trip. */

  /* 2.3, revision 8 and revision 8.4 (4.1): mtaa respect = vehicles owned + routes licensed + pimping owned + play
     (banked play awards) + carried (the one-time old-save cover) - dent, never below 0. One meter, earned and checked,
     never spent: no purchase takes any of it away.
     Revision 8.4 R3 (REV8-4-RESPECT 11, AC-15): in TEST MODE the meter reads the top tier so every gate passes.
     real = the normal derived values; tm = the test-mode override. The real save and Classic best are never touched:
     testmode.js already prefixes every storage key, so write() only ever lands in the test slot. */
  var TEST_TOP = { name: 'Legend ya Mtaa (test)', min: 1800 };
  function respectOf(s) {
    var veh = 0, rts = 0, pimp = 0, by = {}, k;
    for (k in s.vehicles) if (has(D.VEHICLES, k)) { veh += D.VEHICLES[k].respect; by[k] = D.pimpOf(k, s.vehicles[k]); pimp += by[k]; }
    for (k in s.routes) if (has(D.ROUTES, k) && s.routes[k].lic === 1) rts += D.ROUTES[k].respect;
    var core = veh + rts, dent = s.respect.dent, play = s.respect.play, carried = s.respect.carried, real = Math.max(0, core + pimp + play + carried - dent);
    var tm = !!MR.testMode;
    var total = tm ? Math.max(TEST_TOP.min, real) : real;
    var rankName = tm ? TEST_TOP.name : D.rankOf(total).name;
    return { vehicles: veh, routes: rts, core: core, pimp: pimp, pimpBy: by, play: play, carried: carried, by: clone(s.respect.by), dent: dent, earned: core + pimp + play + carried, total: total, real: real,
      rank: rankName, testMode: tm, next: tm ? null : D.nextRank(total), trust: dent === 0 ? 'Clean record' : Math.ceil(dent / D.RESPECT.repair) + (Math.ceil(dent / D.RESPECT.repair) === 1 ? ' clean trip' : ' clean trips') + ' to repair the dent' };
  }
  P.respect = function () { return respectOf(work); };
  /* the value that counts toward a route or vehicle gate: pimping only up to 10% of the gate, rounded down (revision 8);
     play and carried count in full (revision 8.4, 4.1). Revision 8.4 R3: in test mode the gate value reads at least the
     gate, so every Respect gate passes (the single bypass; every card function reads it through gatePass or gateValue). */
  P.gateValue = function (thr) {
    if (MR.testMode) return Math.max(Math.max(0, thr || 0), TEST_TOP.min);
    var x = respectOf(work);
    return Math.max(0, x.core + x.play + x.carried + Math.min(x.pimp, Math.floor((thr || 0) * D.RESPECT.gateShare)) - x.dent);
  };
  /* Revision 8.4 R3 (REV8-4-RESPECT 7.3, AC-11): what a locked card says about a Respect gate. The parts/kits/overlap
     format names the tier and the points to go on the whole meter; a route or vehicle uses "band" wording on its gate
     value. Called by every card function, locked or unlocked, so the card always carries the tier tag for the strip. */
  function gateInfo(gate, have) { return { needRespect: gate, rank: D.rankOf(gate).name, have: have, toGo: Math.max(0, gate - have) }; }
  function partReason(gate, have) {
    /* spec 7.3 part/kit/overlap/headlights row: "Needs Dere (Respect 150). You have 112, 38 to go." */
    return 'Needs ' + D.rankOf(gate).name + ' (Respect ' + gate + '). You have ' + have + ', ' + Math.max(0, gate - have) + ' to go.';
  }
  function routeReason(gate, have) {
    /* spec 7.3 route/vehicle row: "Needs Respect 70 (Manamba band). You have 58 toward it, 12 to go." */
    return 'Needs Respect ' + gate + ' (' + D.rankOf(gate).name + ' band). You have ' + have + ' toward it, ' + Math.max(0, gate - have) + ' to go.';
  }
  function partBadge(gate) { return 'Needs ' + D.rankOf(gate).name; }               /* spec 7.3 part/kit/overlap/headlights badge */
  function routeBadge(gate) { return 'Needs respect ' + gate; }                      /* spec 7.3 route/vehicle badge (lower-case "respect") */
  P.gateOk = function (thr) { return !(thr > 0) || P.gateValue(thr) >= thr; };
  /* Revision 8.4 R3: the one bypass the test mode bypass lives on. Every Respect gate in every card function reads it,
     so a single flag flip (MR.testMode) opens every gate at once, and no real-mode path can reach the "true" below. */
  P.gatePass = function (thr) { if (MR.testMode) return true; return P.gateOk(thr); };

  function levelNeed(dist, lv) { var need = D.LEVELS[lv - 1] - dist; return (need * 8 / 1000).toFixed(1) + ' km to go'; }
  function sellsFor(p, vid) {
    if (p.nitroOnly && !D.VEHICLES[vid].nitro && !D.VEHICLES[vid].boost) return false;
    if (p.ovlOnly && !D.hasOverlap(vid)) return false;
    return !p.vehicles || p.vehicles.indexOf(vid) >= 0;
  }
  P.levelOf = function (vid) { return has(work.vehicles, vid) ? D.levelOf(work.vehicles[vid].dist) : 1; };

  /* The card of a tiered part or a tyre compound for one vehicle (4.6 card states): owned / available / locked /
     notsold / top. The next tier is shown with its price; a locked card has its reason and no buy path. */
  P.partCard = function (vid, pid) {
    if (!has(D.VEHICLES, vid) || !has(D.PARTS, pid)) return { state: 'notsold', reason: 'unknown' };
    var p = D.PARTS[pid], v = D.VEHICLES[vid], own = has(work.vehicles, vid) ? work.vehicles[vid] : null;
    if (p.kind === 'extras') return P.extrasCard(vid);
    if (p.kind === 'unlock') return P.headlightsCard(vid);
    if (p.kind === 'kit') return { id: pid, vid: vid, kind: 'family', state: 'family', kits: p.kits.slice() };   /* its kits have their own cards */
    var tier = own ? own.up[pid] || 0 : 0, max = p.tiers, base = { id: pid, vid: vid, kind: p.kind, tier: tier, max: max };
    if (p.kind === 'tyre') base.fitted = !!own && own.fit.tyre === p.compound;
    /* revision 8.4 R3 (spec 7.3): the band tag goes on every card (notsold, top, locked, available, owned). For the
       notsold and top states the rank reads from the card's highest or lowest tier gate; main.js then renders the
       tag beside the name wherever the card ends up (Codex round 1 R3 fix: notsold/top returned no rank). */
    if (!sellsFor(p, vid)) {
      base.needRespect = 0; base.rank = D.rankOf(0).name;
      return Object.assign(base, { state: 'notsold', reason: p.ovlOnly ? '7 seats and up only' : (p.nitroOnly ? 'The tuk tuk has no nitro. It keeps its plain hoot' : 'Not sold for the ' + v.name + ': no route with murram takes it') });
    }
    if (tier >= max) {
      var topGate = D.partGate(pid, max);
      base.needRespect = topGate; base.rank = D.rankOf(topGate).name;
      return Object.assign(base, { state: 'top', reason: 'Fully fitted' });
    }
    var next = tier + 1, price = D.priceOf(v, p.pct[next - 1]), lv = Math.max(next, p.minLevel || 0);
    Object.assign(base, { next: next, price: price, needLevel: lv });
    /* revision 8.2: what the next tier gives (shown on the card) */
    if (pid === 'nitro') { var nb = D.nitroOf(v, next); base.time = nb.time; base.mult = nb.mult; }
    if (pid === 'ovl') { base.dur = D.OVERLAP.dur[next - 1]; base.charges = D.OVERLAP.charges[next - 1]; base.cool = D.OVERLAP.cool[next - 1]; }
    /* revision 8.4 (5.3, 5.5): the Respect gate of the next tier and its tier name, on every card, locked or not */
    var gate = D.partGate(pid, next);
    base.needRespect = gate; base.rank = D.rankOf(gate).name;
    if (!own) return Object.assign(base, { state: 'locked', reason: 'Buy the ' + v.name + ' first', need: 'owned' });
    if (!reached(work, p.hub)) return Object.assign(base, { state: 'locked', reason: 'Sold in ' + (D.HUBS[p.hub] ? D.HUBS[p.hub].name : 'Nairobi'), need: 'hub' });
    if (p.rain && !work.flags.firstRain) return Object.assign(base, { state: 'locked', reason: 'After your first rain trip', need: 'rain' });
    /* revision 8.3: Night lights need Headlights first (after the owned and hub checks). An owned tier is never removed. */
    if (p.needUnlock && work.flags[D.PARTS[p.needUnlock].flag] !== 1) return Object.assign(base, { state: 'locked', reason: 'Needs ' + D.PARTS[p.needUnlock].name.toLowerCase(), need: 'headlights' });
    /* revision 8.2 (3.4): the tuk tuk's Nitro boost is gated, not hidden, until a Taxi is owned (protects the first-car window) */
    if (pid === 'nitro' && v.boost && !has(work.vehicles, v.boost.needs)) return Object.assign(base, { state: 'locked', reason: 'Buy a ' + D.VEHICLES[v.boost.needs].name + ' first', need: 'taxi' });
    if (D.levelOf(own.dist) < lv) return Object.assign(base, { state: 'locked', reason: 'Needs vehicle level ' + lv + ' (' + levelNeed(own.dist, lv) + ')', need: 'level' });
    /* revision 8.4 (5.1, 7.3): every part tier needs the whole respect meter at its gate (overlap, revision 8.2, keeps its
       four numbers), checked and never spent. The hub, rain, Headlights, Taxi and level reasons come first, so a card
       states the first thing to do; then Respect, then the impound and the cash. A dent can delay the next tier; it never
       removes a tier already owned.
       Revision 8.4 R3 (spec 7.3, AC-11): the reason names the tier and the points to go on the whole meter
       ("Needs Dere (Respect 150). You have 112, 38 to go."); the badge drops the number for the tier name
       ("Needs Dere"). If cash is also short, shortCash is set so main.js can show "KSh N short" as a second line. */
    if (!P.gatePass(gate)) {
      var tot = respectOf(work).total;
      var pshort = work.cash < price ? price - work.cash : 0;
      return Object.assign(base, { state: 'locked', badge: partBadge(gate), reason: partReason(gate, tot), need: 'respect', shortCash: pshort }, gateInfo(gate, tot));
    }
    if (own.impound > 0) return Object.assign(base, { state: 'locked', reason: 'Impounded: release it first', need: 'impound' });
    if (work.cash < price) return Object.assign(base, { state: 'locked', reason: MR.formatKsh(price - work.cash) + ' short', need: 'cash', short: price - work.cash });
    return Object.assign(base, { state: tier > 0 ? 'owned' : 'available' , buyable: true });
  };
  /* Revision 8.3: the Headlights card. One shared state for the whole Career, shown in the Night lights section of every
     vehicle's parts view: owned ("Owned, every vehicle"), available, or locked "KSh [n] short". Never "not sold" for any
     class, no Respect, level, hub-beyond-1 or rain gate. vid only matters for an impounded vehicle on view, whose parts
     view stays inspect only (no buy path there; the card still shows the shared owned state). */
  P.headlights = function () { return work.flags.headlights === 1; };
  P.headlightsCard = function (vid) {
    /* revision 8.4 (5.3, DECISIONS item 5): tier Mgeni, gate 0, so it is always met and never a reason */
    var p = D.PARTS.headlights, base = { id: 'headlights', vid: vid, kind: 'unlock', price: p.price, owned: work.flags.headlights === 1, needRespect: 0, rank: D.rankOf(0).name };
    if (base.owned) return Object.assign(base, { state: 'owned' });
    if (has(work.vehicles, vid) && work.vehicles[vid].impound > 0) return Object.assign(base, { state: 'locked', reason: 'Impounded: release it first', need: 'impound' });
    if (work.cash < p.price) return Object.assign(base, { state: 'locked', reason: MR.formatKsh(p.price - work.cash) + ' short', need: 'cash', short: p.price - work.cash });
    return Object.assign(base, { state: 'available', buyable: true });
  };
  /* Buying Headlights is one write: the cash and flags.headlights together. Refused when stale, read-only, short or
     already owned. It touches no vehicle, no up key, no Respect, no Style and no trip bonus factor. This is the only
     purchase path (P.buyPart hands the headlights id to it). */
  P.buyHeadlights = function (vid) {
    var g0 = buyGuard(); if (g0) return g0;
    if (readOnly === 'newer') return { ok: false, reason: 'readonly' };
    var c = P.headlightsCard(vid);
    if (!c.buyable) return { ok: false, reason: c.state === 'owned' ? 'owned' : 'locked', card: c };
    var res = write(function (s) { s.cash -= c.price; s.flags.headlights = 1; s.stats.spent += c.price; });
    res.price = c.price;
    return res;
  };
  /* passenger extras: bought tiers, always on (revision 8). Phase 5 sells tier 1, Charging ports; Wi-Fi is later. */
  P.extrasCard = function (vid) {
    var v = D.VEHICLES[vid], own = has(work.vehicles, vid) ? work.vehicles[vid] : null, tier = own ? own.up.extras || 0 : 0;
    var base = { id: 'extras', vid: vid, kind: 'extras', tier: tier, max: 2 };
    /* revision 8.4 R3 (spec 7.3, Codex round 1 R3 fix): carry the band tag on every card (top/notsold/locked/available) */
    var kid = D.EXTRAS[tier];
    if (!kid) {
      var prevKid = D.EXTRAS[Math.max(0, tier - 1)], prevGate = prevKid ? D.kitGate(prevKid) : 0;
      base.needRespect = prevGate; base.rank = D.rankOf(prevGate).name;
      return Object.assign(base, { state: 'top', reason: 'Fully fitted' });
    }
    var k = D.KITS[kid];
    Object.assign(base, { next: tier + 1, kit: kid, price: D.priceOf(v, k.pct), pts: k.pts[vid] || 0 });
    var curGate = D.kitGate(kid);
    base.needRespect = curGate; base.rank = D.rankOf(curGate).name;
    if (!D.kitSold(kid, vid)) return Object.assign(base, { state: tier ? 'top' : 'notsold', reason: tier ? 'All this class takes' : k.only });
    return kitGate(base, k, vid, own);
  };
  function kitGate(base, k, vid, own) {
    var v = D.VEHICLES[vid];
    /* revision 8.4 R3 (spec 7.3, Codex round 1 R3 fix): the band tag goes on every card (locked or unlocked), so
       main.js can show it beside the name. Set the Respect gate first, before any early-exit lock. */
    var gate = D.kitGate(k.id);
    base.needRespect = gate; base.rank = D.rankOf(gate).name;
    if (!own) return Object.assign(base, { state: 'locked', reason: 'Buy the ' + v.name + ' first', need: 'owned' });
    if (k.hub && !reached(work, k.hub)) return Object.assign(base, { state: 'locked', reason: 'Sold in ' + (D.HUBS[k.hub] ? D.HUBS[k.hub].name : 'Nairobi'), need: 'hub' });
    if (k.needKit && own.looks.indexOf(k.needKit) < 0 && !(k.tier && (own.up.extras || 0) >= k.tier - 1)) return Object.assign(base, { state: 'locked', reason: 'Needs ' + D.KITS[k.needKit].name + ' first', need: 'kit' });
    if (k.needStage) return Object.assign(base, { state: 'locked', reason: 'Needs ' + (k.needStage >= 4 ? 'Full nganya' : 'Lights and screens') + ' on this vehicle', need: 'stage' });
    /* revision 8.4 (5.4): a kit keeps its number (150 / 450 / 800); one with none takes the floor of the hub that sells it.
       Revision 8.4 R3 (spec 7.3, AC-11): the reason names the tier and the points to go; shortCash carries any cash gap
       so main.js shows "KSh N short" as a second line. P.gatePass is the single bypass for test mode. */
    if (!P.gatePass(gate)) {
      var tot = respectOf(work).total;
      var kshort = work.cash < base.price ? base.price - work.cash : 0;
      return Object.assign(base, { state: 'locked', badge: partBadge(gate), reason: partReason(gate, tot), need: 'respect', shortCash: kshort }, gateInfo(gate, tot));
    }
    if (k.later) return Object.assign(base, { state: 'locked', reason: 'Not on sale yet', need: 'later' });
    if (own.impound > 0) return Object.assign(base, { state: 'locked', reason: 'Impounded: release it first', need: 'impound' });
    if (work.cash < base.price) return Object.assign(base, { state: 'locked', reason: MR.formatKsh(base.price - work.cash) + ' short', need: 'cash', short: base.price - work.cash });
    return Object.assign(base, { state: 'available', buyable: true });
  }
  /* a revision 8 kit (sound install, hooter style, interior trim) on one vehicle: owned (and whether equipped),
     available, locked with its reason, or not sold for this class */
  P.kitCard = function (vid, kid) {
    if (!has(D.VEHICLES, vid) || !has(D.KITS, kid)) return { state: 'notsold', reason: 'unknown' };
    var k = D.KITS[kid], v = D.VEHICLES[vid], own = has(work.vehicles, vid) ? work.vehicles[vid] : null;
    /* A passenger extras tier (ext1, ext2) is in the kit table for its price, points and gate, but it is not a kit: it is
       a bought tier in up.extras with its own card (P.extrasCard) and its own purchase (P.buyPart 'extras'). It has no
       kit card and so no P.buyKit path, which would take the cash and store a look that sanitize drops (Codex, R1). */
    if (k.tier) return { state: 'notsold', reason: 'unknown' };
    /* revision 8.4 R3 (spec 7.3, Codex round 1 R3 fix): carry the band tag on every card (owned, notsold, locked, available) */
    var kitRespect = D.kitGate(kid);
    var base = { id: kid, vid: vid, kind: 'kit', slot: k.slot, price: D.priceOf(v, k.pct), pts: k.pts[vid] || 0, needRespect: kitRespect, rank: D.rankOf(kitRespect).name };
    if (!D.kitSold(kid, vid)) return Object.assign(base, { state: 'notsold', reason: k.only || 'Not sold for this vehicle' });
    if (own && own.looks.indexOf(kid) >= 0) return Object.assign(base, { state: 'owned', equipped: own.fit[k.slot] === kid, impound: own.impound > 0 });
    return kitGate(base, k, vid, own);
  };

  function buyGuard() { if (readOnly === 'stale' || P.checkStale()) return { ok: false, reason: 'stale' }; return null; }
  /* Buying the next tier of a part, a tyre compound or passenger extras is one write: the cash and the tier together. */
  P.buyPart = function (vid, pid) {
    if (has(D.PARTS, pid) && D.PARTS[pid].kind === 'unlock') return P.buyHeadlights(vid);
    var g0 = buyGuard(); if (g0) return g0;
    var c = P.partCard(vid, pid);
    if (!c.buyable) return { ok: false, reason: c.state === 'top' ? 'top' : 'locked', card: c };
    var key = pid === 'extras' ? 'extras' : pid;
    var res = write(function (s) {
      s.cash -= c.price;
      s.vehicles[vid].up[key] = c.next;
      s.stats.spent += c.price;
      /* the first compound bought is fitted at once, so it is never owned but idle by surprise; one fitted at a time */
      if (D.PARTS[pid].kind === 'tyre' && !s.vehicles[vid].fit.tyre) s.vehicles[vid].fit.tyre = D.PARTS[pid].compound;
    });
    res.price = c.price; res.tier = c.next;
    return res;
  };
  /* Changing the fitted tyre is free and one write, between trips only. '' = the stock tyre. Never a compound not owned. */
  P.fitTyre = function (vid, compound) {
    var g0 = buyGuard(); if (g0) return g0;
    if (!has(work.vehicles, vid)) return { ok: false, reason: 'unknown' };
    var ve = work.vehicles[vid], key = { m: 'tyreM', w: 'tyreW', a: 'tyreA' }[compound];
    if (ve.impound > 0) return { ok: false, reason: 'impound' };
    if (compound !== '' && !(key && ve.up[key] > 0)) return { ok: false, reason: 'notOwned' };
    if (ve.fit.tyre === compound) return { ok: false, reason: 'same' };
    return write(function (s) { s.vehicles[vid].fit.tyre = compound; });
  };
  /* Buying a kit is one write: the cash, the kit in looks and the kit equipped in its slot, together. */
  P.buyKit = function (vid, kid) {
    var g0 = buyGuard(); if (g0) return g0;
    var c = P.kitCard(vid, kid);
    if (!c.buyable) return { ok: false, reason: c.state === 'owned' ? 'owned' : 'locked', card: c };
    var res = write(function (s) {
      s.cash -= c.price;
      s.vehicles[vid].looks.push(kid);
      s.vehicles[vid].fit[D.KITS[kid].slot] = kid;
      s.stats.spent += c.price;
    });
    res.price = c.price;
    return res;
  };
  /* Equip an owned kit in its slot, or clear the slot (kid ''), one write and free. Unequipping keeps its Respect. */
  P.equipKit = function (vid, slot, kid) {
    var g0 = buyGuard(); if (g0) return g0;
    if (!has(work.vehicles, vid) || ['deck', 'hoot', 'trim'].indexOf(slot) < 0) return { ok: false, reason: 'unknown' };
    var ve = work.vehicles[vid];
    if (ve.impound > 0) return { ok: false, reason: 'impound' };
    if (kid !== '' && !(ve.looks.indexOf(kid) >= 0 && D.KITS[kid].slot === slot)) return { ok: false, reason: 'notOwned' };
    if (ve.fit[slot] === kid) return { ok: false, reason: 'same' };
    return write(function (s) { s.vehicles[vid].fit[slot] = kid; });
  };

  /* Phase 7 (revision 8): the two settings, low volume style and reduced flash. One write per change, of that one field
     and nothing else (no cash, no kit, no Respect). Refused when another tab has written (stale), for a key that is not a
     setting, and when the value is already the one asked for (so a repeat costs no write). This is the one write that may
     happen while a trip is paused: it touches settings only, and the run result still goes out as its own single write. */
  P.settings = function () { return clone(work.settings); };
  P.setSetting = function (key, on) {
    var ok = false;
    for (var i = 0; i < D.SETTINGS.length; i++) if (D.SETTINGS[i].key === key) ok = true;
    if (!ok) return { ok: false, written: false, reason: 'unknown' };
    var g0 = buyGuard(); if (g0) return g0;
    var v = on ? 1 : 0;
    if (work.settings[key] === v) return { ok: false, written: false, reason: 'same' };
    return write(function (s) { s.settings[key] = v; });
  };

  /* 4.2 crew skills: global, carry across every vehicle, no gate but cash */
  P.crewCard = function (id) {
    if (!has(D.CREW, id)) return { state: 'locked', reason: 'unknown' };
    var c = D.CREW[id], lv = work.crew[id], max = c.costs.length;
    if (lv >= max) return { id: id, level: lv, max: max, state: 'top' };
    var price = c.costs[lv];
    if (readOnly !== 'stale' && work.cash >= price) return { id: id, level: lv, max: max, price: price, state: 'available', buyable: true };
    return { id: id, level: lv, max: max, price: price, state: 'locked', reason: MR.formatKsh(price - work.cash) + ' short', short: price - work.cash, need: 'cash' };
  };
  P.buyCrew = function (id) {
    var g0 = buyGuard(); if (g0) return g0;
    var c = P.crewCard(id);
    if (!c.buyable) return { ok: false, reason: c.state === 'top' ? 'top' : 'locked' };
    var res = write(function (s) { s.cash -= c.price; s.crew[id] = c.level + 1; s.stats.spent += c.price; });
    res.price = c.price;
    return res;
  };

  /* What a trip in this vehicle carries into the run config and the fares (derived): the tiers, the fitted slots, the
     crew, and the trip bonus factor of option B for this vehicle. A vehicle not owned (a preview trip) is stock. */
  P.loadout = function (vid) {
    var ve = has(work.vehicles, vid) ? work.vehicles[vid] : null;
    var up = ve ? clone(ve.up) : {}, fit = ve ? clone(ve.fit) : { tyre: '' }, pimp = ve ? D.pimpOf(vid, ve) : 0;
    return { up: up, fit: fit, crew: clone(work.crew), pimp: pimp, bp: D.tripBonusBp(up.seats || 0, pimp), level: ve ? D.levelOf(ve.dist) : 1 };
  };
  /* the conditions of the next trip on a route with this seed, from the save (5.9, 5.11) */
  /* Phase 6 (revision 8.3): a save without Headlights drives by day only (dayOnly: the roll is made, then a non-day band
     becomes the day band). The route card, P.plan and bankRun all come through here, so the card, the run, the fines and
     the banked bonus agree. A preview trip (?trip=) uses the same flags and counters but rolls as if Headlights is owned,
     so the written screenshot seeds keep their light; it banks and writes nothing. */
  function condIn(s, routeId, seed, preview) {
    var ro = has(s.routes, routeId) ? s.routes[routeId] : null;
    return D.conditions(routeId, seed, { runs: ro ? ro.runs : 0, firstRain: s.flags.firstRain, licensed: !!ro && ro.lic === 1,
      h1bRuns: has(s.routes, 'h1b') ? s.routes.h1b.runs : 0, dayOnly: s.flags.headlights !== 1 && !preview });
  }
  P.conditions = function (routeId, seed, preview) { return has(D.ROUTES, routeId) ? condIn(work, routeId, seed, !!preview) : null; };

  /* ---------- Permits tab (4.3): hub stage permits and class endorsements; Base: the impound release ---------- */
  /* stage permit card for a hub: owned, available, or locked with its reason. Derived, never stored. */
  P.permitCard = function (hubId) {
    if (!has(D.HUBS, hubId)) return { id: hubId, state: 'locked', reason: 'unknown', price: 0 };
    var h = D.HUBS[hubId], price = h.stagePermit;
    if (!reached(work, hubId)) return { id: hubId, state: 'locked', reason: 'Reach ' + h.name + ' first', price: price, need: 'hub' };
    if (work.hubs[hubId].stagePermit === 1) return { id: hubId, state: 'owned', price: price };
    if (work.cash < price) return { id: hubId, state: 'locked', reason: MR.formatKsh(price - work.cash) + ' short', price: price, need: 'cash', short: price - work.cash };
    return { id: hubId, state: 'available', price: price };
  };
  /* A stage permit purchase is one write: the cash and hubs[id].stagePermit change together. No respect (phase 5). */
  P.buyPermit = function (hubId) {
    if (!has(D.HUBS, hubId)) return { ok: false, reason: 'unknown' };
    if (readOnly === 'stale' || P.checkStale()) return { ok: false, reason: 'stale' };
    var card = P.permitCard(hubId);
    if (card.state !== 'available') return { ok: false, reason: card.state === 'owned' ? 'owned' : 'locked' };
    return write(function (s) {
      s.cash -= card.price;
      s.hubs[hubId].stagePermit = 1;
      s.stats.spent += card.price;
    });
  };
  /* class endorsement card for a route: only where the plan offers one (tier 1 and up). 'none' on the village loop;
     'later' where the class above is not in this build (the minibus); locked until the route is licensed. */
  P.endorseCard = function (routeId) {
    if (!has(D.ROUTES, routeId)) return { id: routeId, state: 'none', price: 0 };
    var r = D.ROUTES[routeId], nc = D.nextClass(r), price = D.endorsePrice(r);
    if (!nc) return { id: routeId, state: 'none', price: 0 };
    if (P.endorsed(routeId)) return { id: routeId, state: 'owned', price: price, cls: nc };
    if (!has(D.VEHICLES, nc)) return { id: routeId, state: 'later', price: price, cls: nc, reason: 'The class above this licence is not in the game yet' };
    if (!P.licensed(routeId)) return { id: routeId, state: 'locked', price: price, cls: nc, need: 'licence', reason: 'Buy the route licence first' };
    if (work.cash < price) return { id: routeId, state: 'locked', price: price, cls: nc, need: 'cash', short: price - work.cash, reason: MR.formatKsh(price - work.cash) + ' short' };
    return { id: routeId, state: 'available', price: price, cls: nc };
  };
  /* An endorsement purchase is one write: the cash and routes[id].endorse change together. No respect (phase 5). */
  P.buyEndorse = function (routeId) {
    if (!has(D.ROUTES, routeId)) return { ok: false, reason: 'unknown' };
    if (readOnly === 'stale' || P.checkStale()) return { ok: false, reason: 'stale' };
    var card = P.endorseCard(routeId);
    if (card.state !== 'available') return { ok: false, reason: card.state === 'owned' ? 'owned' : 'locked' };
    return write(function (s) {
      s.cash -= card.price;
      s.routes[routeId].endorse = 1;
      s.stats.spent += card.price;
    });
  };
  /* Paying the release fee is one write: the cash and the impound change together. The fee is the vehicle's fixed
     release price (3.1): no location factor, no fine, never for the tuk tuk. */
  P.payRelease = function (id) {
    if (!has(D.VEHICLES, id) || !has(work.vehicles, id)) return { ok: false, reason: 'unknown' };
    if (readOnly === 'stale' || P.checkStale()) return { ok: false, reason: 'stale' };
    var fee = D.VEHICLES[id].release;
    if (work.vehicles[id].impound <= 0) return { ok: false, reason: 'free' };
    if (work.cash < fee) return { ok: false, reason: 'cash', short: fee - work.cash };
    return write(function (s) {
      s.cash -= fee;
      s.vehicles[id].impound = 0;
      s.stats.spent += fee;
    });
  };
  P.lastReceipt = function () { return work.kanjo.last ? clone(work.kanjo.last) : null; };

  /* read-only view for MatatuRush.snapshot().progress: a deep copy of the sanitized save plus derived values */
  P.snapshot = function () {
    /* the test API can be read after this script has run and before boot() calls P.load() (the page is still loading):
       there is no save to show yet, so say so instead of throwing */
    if (!work) return null;
    var s = clone(work), levels = {};
    for (var k in s.vehicles) levels[k] = P.level(s.vehicles[k].dist);
    return { save: s, levels: levels, status: P.status(), notices: P.notices().map(function (n) { return n.id; }), next: P.current(), respect: respectOf(work) };
  };
})();
