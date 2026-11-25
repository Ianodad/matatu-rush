/* Matatu Rush: Career data tables (phase 3: hubs 1 to 3, routes h1a to h3b, tuk tuk, taxi, MPV and van;
   phase 4: kanjo tiers, the four offences, fines, catch chances, stage permits, class endorsements, release fees).
   Plain data, no DOM, no storage. Numbers are the GAME-SYSTEM revision 7.2 plan defaults copied from sim/design.cjs
   (sections 3.1, 3.4, 5.2, 5.5, 5.6, 5.10). Every number here is a game balancing value, not a real fare or rule.
   Ids that this build does not know are dropped when a save loads. */
(function () {
  'use strict';
  var MR = window.MR;
  var D = MR.Data = {};

  /* Phase 6 is version 1.5.0 (phase 5 was 1.4.0, phase 4 1.3.0, phase 3 1.2.0). js/core.js (where 1.1.0 was set) is not
     on the phase file lists, so the version is raised here; js/data.js loads straight after js/game.js and before
     anything reads MR.VERSION. Schema stays 1 (phases 5 and 6 add fields only; phase 6 adds flags.headlights). Phase 7
     adds no field: the Melody horn is one more id in vehicles.van.looks, and settings.lowVolumeStyle and
     settings.reducedFlash have been stored since phase 5. Phase 8 (1.7.0, revision 8.1 rural lanes) adds no save field
     at all: lane counts are route data and live in the run config only. Phase 9 (1.8.0, revision 8.2 tuk tuk nitro and
     overlap) adds vehicles[id].up.ovl for the 7-seater MPV and the 14-seater van, and vehicles.tuk.up.nitro (the existing
     Nitro boost key, now sold for the tuk tuk too). Both are additive and sanitized to 0 when absent. */
  /* revision 8.4 R3: 1.8.0 to 1.9.0 (version bump pairs with the ?v=1.9.0 cache-busting query on each
     <script src=...> in index.html, so a stale cached data.js is never read with a new progress.js) */
  MR.VERSION = '1.9.0';

  D.SEG_LEN = 150;            /* one trip segment, the same 150 units as a Classic zone */
  D.CASH_MAX = 999999999;
  D.RUT_SPEED = 0.6;          /* share of pace held after a pothole on a rutted surface (3.4) */

  /* 3.1 capacity classes. halfW, len and laneRate are the player hitbox and lane change rate in js/game.js.
     top is the top speed in sim units (HUD km/h = units x 8). nitro null = no stock nitro: a stock tuk tuk hoots only.
     Revision 8.2 (3.1, 3.2): boost = the tuk tuk's horn nitro from a bought Nitro boost tier, time base + step x tier
     (1.5 to 2.25 s) at mult, sold only once a vehicle of class needs (the Taxi) is owned.
     rank orders the classes (the surface rule in 5.6 caps murram routes at rank 3). Plates are invented.
     release = the impound release fee (3.1, game number; the tuk tuk is never impounded). */
  D.VEHICLES = {
    tuk: { id: 'tuk', rank: 1, name: 'Tuk tuk', respect: 10, seats: '3 paying', seatsN: 3, load: 0.55, comboCap: 3, halfW: 0.22, len: 1.0, laneRate: 11,
      hearts: 3, top: 8.0, nitro: null, boost: { base: 1.25, step: 0.25, mult: 1.3, needs: 'car' }, hornRange: 9, price: 0, release: 0, hub: 'H1', plate: 'Home Road' },
    car: { id: 'car', rank: 2, name: 'Taxi', respect: 40, seats: '4 paying', seatsN: 4, load: 0.7, comboCap: 4, halfW: 0.26, len: 1.25, laneRate: 10,
      hearts: 3, top: 11.5, nitro: { time: 2.0, mult: 1.5 }, hornRange: 9, price: 12000, release: 1000, hub: 'H1', plate: 'Twende Kazi' },
    mpv: { id: 'mpv', rank: 3, name: '7-seater MPV', respect: 60, seats: '6 paying', seatsN: 6, load: 0.85, comboCap: 6, halfW: 0.28, len: 1.4, laneRate: 9.5,
      hearts: 3, top: 12.0, nitro: { time: 2.3, mult: 1.6 }, hornRange: 9, price: 45000, release: 2500, hub: 'H2', plate: 'Safari Saba' },
    /* today's Classic matatu, earned: the same hitbox, lane rate, nitro and cap as v1.0.0 */
    van: { id: 'van', rank: 4, name: '14-seater van', respect: 100, seats: '14 paying', seatsN: 14, load: 1.0, comboCap: 9, halfW: 0.30, len: 1.5, laneRate: 9,
      hearts: 3, top: 12.5, nitro: { time: 2.6, mult: 1.65 }, hornRange: 9, price: 140000, release: 6000, hub: 'H3', plate: 'Kazi Ni Kazi' }
  };
  D.VEHICLE_ORDER = ['tuk', 'car', 'mpv', 'van'];
  /* The rest of the 3.1 ladder, for reference only (Ian, 11 November 2026, 6:44 PM): the minibus and the bus continue the
     size, speed and handling steps of the four classes above, in small monotonic steps (length +0.15, halfW +0.02,
     laneRate -0.5, top +0.5 from the van). The same values are in sim/design.cjs and GAME-SYSTEM 3.1.
     NOT PLAYABLE in this build: not in D.VEHICLES or D.VEHICLE_ORDER, never sold, never a Base tile, never startable
     (D.runConfig, P.choose, P.buy and the ?vehicle= preview flag all refuse an id that is not in D.VEHICLES).
     No art exists for them yet. Grip for them stays in the plan (sim/design.cjs GRIP) until they ship. */
  D.LADDER_LATER = {
    minibus: { id: 'minibus', rank: 5, name: 'Minibus', halfW: 0.32, len: 1.65, laneRate: 8.5, top: 13.0, playable: false },
    bus: { id: 'bus', rank: 6, name: 'Bus', halfW: 0.34, len: 1.80, laneRate: 8.0, top: 13.5, playable: false }
  };
  D.MURRAM_MAX_RANK = 3;      /* 5.6: a route with any murram licenses nothing above the MPV */

  /* 5.2 hubs. reachedBy = the link whose first completed trip reaches the hub. Hub 1 is the start.
     stagePermit = the one-off county stage permit price (4.3, game number). */
  D.HUBS = {
    H1: { id: 'H1', n: 1, name: 'Maragua area', place: 'Brown Village, a fictional village near Maragua', reachedBy: null, stagePermit: 3000 },
    H2: { id: 'H2', n: 2, name: "Murang'a town", place: "Murang'a town", reachedBy: 'x12', stagePermit: 8000 },
    H3: { id: 'H3', n: 3, name: 'Thika', place: 'Thika', reachedBy: 'x23', stagePermit: 20000 }
  };
  D.HUB_ORDER = ['H1', 'H2', 'H3'];

  /* 3.4 handling by surface, per vehicle (GUESS). pot multiplies the route pothole weight on that surface. */
  D.SURFACES = { m: { name: 'Murram', pot: 1.2 }, t: { name: 'Tarmac', pot: 1.0 } };
  D.GRIP = {
    tuk: { m: { speed: 1.00, lane: 1.00, rut: 0 }, t: { speed: 1, lane: 1, rut: 0 } },
    car: { m: { speed: 0.94, lane: 0.95, rut: 0.6 }, t: { speed: 1, lane: 1, rut: 0 } },
    mpv: { m: { speed: 0.90, lane: 0.92, rut: 0.9 }, t: { speed: 1, lane: 1, rut: 0 } },
    van: { m: { speed: 0.82, lane: 0.85, rut: 1.4 }, t: { speed: 1, lane: 1, rut: 0 } }
  };

  /* 5.10 traffic by area. The route's base traffic weight (wBoda) is split into bodas, bicycles and private cars.
     Rules on top: an all-murram route has no private cars; a route with a highway segment has no bicycles (none in phase 3). */
  D.AREAS = {
    rural: { name: 'Rural murram or mixed road', boda: 0.80, cycle: 0.50, car: 0.05 },
    town: { name: 'Town street', boda: 0.85, cycle: 0.08, car: 0.15 },
    trunk: { name: 'Trunk road between hubs', boda: 0.80, cycle: 0.02, car: 0.20 }
  };
  /* NPC sizes and speeds (plan NPC), the same values as the js/game.js defaults; contact hold for a cyclist (plan VRU) */
  D.NPC = { cycle: { vMin: 1.1, vRange: 0.5, halfW: 0.2, len: 1.0 }, car: { vMin: 3.4, vRange: 1.0, halfW: 0.3, len: 1.5 } };
  D.VRU = { hold: 2.5, holdSpeed: 0.3 };

  /* 5.10 road encounters: signed yield zones, every one a slow-down (slow > 0, never a full stop in this phase).
     where 'm' = on a murram segment, 'any' = from 10% to 90% of the trip. Wildlife, baboons and elephants are later phases. */
  D.ENCOUNTERS = {
    herd: { name: 'Herd crossing', sign: 'HERD CROSSING', slow: 0.35, secs: 4.0, where: 'm', animal: true },
    small: { name: 'Small animals', sign: 'ANIMALS ON THE ROAD', slow: 0.60, secs: 2.0, where: 'm', animal: true },
    cart: { name: 'Cart ahead', sign: 'CART AHEAD', slow: 0.50, secs: 3.0, where: 'any' },
    school: { name: 'School crossing', sign: 'SCHOOL CROSSING', slow: 0.30, secs: 4.0, where: 'any' },
    market: { name: 'Market day', sign: 'MARKET DAY', slow: 0.45, secs: 5.0, where: 'any' },
    bump: { name: 'Speed bump', sign: 'SPEED BUMP', slow: 0.50, secs: 1.2, where: 'any' }
  };
  D.ENC_STREAM = 0x2f6e2b1;
  /* the hubs and kinds the zoning rule allows (5.10): herds and small animals only on routes with murram in hubs 1 and 2 */
  D.ANIMAL_HUBS = ['H1', 'H2'];

  /* 6.3 to 6.5 kanjo (county askaris): GAME RULES, not law, and every number a game balancing value copied from the plan's
     KANJO table in sim/design.cjs. catchTrip[tier] = chance per trip that an inspection is waiting while the crew commits
     ONE offence; with n offences it is 1 - (1 - p)^n. A compliant crew is never penalised. fineS = the fine as a multiple
     of the stock stage fare; dent = respect lost (stored only; Respect is phase 5); impound = held for IMPOUND_TRIPS trips
     unless the release fee is paid. gain = what the crew gets while not caught. sizeMult and locMult: 6.5. There is no
     path that pays an officer (6.9): no bribe, no cheaper unofficial fine, no skill that makes kanjo look away. */
  D.KANJO = {
    catchTrip: [0, 0.15, 0.25, 0.36, 0.48],
    tierName: ['Village, no kanjo', 'Market town', 'County town', 'City', 'City centre'],
    offences: {
      overload: { id: 'overload', name: 'Overloading', fineS: 220, dent: 8, impound: false, fareMult: 1.25, laneMult: 0.88,
        legal: 'Leave the overload toggle off. For more seats, drive a bigger licensed class.' },
      offstage: { id: 'offstage', name: 'Wrong stage (roadside pickups)', fineS: 180, dent: 4, impound: false, stageMult: 1.3,
        legal: 'A stage permit for this hub makes the roadside pickups legal stops.' },
      pirate: { id: 'pirate', name: 'No route licence', fineS: 100, dent: 12, impound: true,
        legal: 'A route licence for this route.' },
      oversize: { id: 'oversize', name: 'Vehicle too big for the route', fineS: 120, dent: 8, impound: true,
        legal: 'A class endorsement for this route, or a vehicle class the licence covers.' }
    },
    ORDER: ['overload', 'offstage', 'pirate', 'oversize'],
    sizeMult: { tuk: 0.4, car: 0.65, mpv: 0.8, van: 1, minibus: 1, bus: 1 },
    /* light location factor on every fine (revision 5). Nairobi and its centre exist in the formula for later hubs only. */
    locMult: { rural: 0.95, town: 1.00, nairobi: 1.15, cbd: 1.20 },
    locName: { rural: 'Rural', town: 'Town', nairobi: 'Nairobi', cbd: 'Nairobi centre' },
    IMPOUND_TRIPS: 3, DENT_CAP: 60,
    STAGE_PERMIT_MULT: 1.3,    /* a stage permit makes the extra roadside pickup points legal stops */
    ENDORSE_PCT: 0.75,         /* class endorsement price as a share of max(route licence price, 5000) */
    STREAM: 0x51ed270b         /* the inspection roll's own stream (the planning harness), salted by the route id */
  };
  D.CLASS_BY_RANK = ['', 'tuk', 'car', 'mpv', 'van', 'minibus', 'bus'];

  /* 5.5 route tables. surf: one letter per 150-unit segment (m murram, t tarmac). wBoda is the route's base traffic
     weight, split by area class. wAsk is the plan's kanjo checkpoint weight (phase 4: used as the spawn weight; the
     village loop is 0). tier is the kanjo tier (6.3): 0 village (no kanjo), 1 market town, 2 county town.
     needs: [route, completed licensed trips]. to: the hub a link reaches. enc: chance per trip of each encounter kind,
     in the plan's order. Stop names are fictional labels.
     lanes (revision 8.1, REV8-1-LANES 3): one lane tag per segment beside the surface tag. '4' four lanes (the default
     when a route has no lane string), '3' three lanes, 'n' three lanes with one 2-lane pinch, '2' two lanes end to end
     (allowed by the data, used by no route). Only the rural routes carry tags: h1a 3 n 3, h1b n n 3, x12 n n 3 3,
     h2b 3 n n n. Town, trunk and every later country run stay at four lanes (DECISIONS.md, 8.1 Q1). */
  function R(o) { o.ramp = o.segs >= 6 ? 0.005 : 0.006; o.levelBias = 0; return o; }
  D.ROUTES = {
    h1a: R({ id: 'h1a', respect: 20, tier: 0, hub: 'H1', kind: 'local', name: 'Brown Village loop', place: 'A murram loop from Brown Village, a fictional village near Maragua',
      surf: 'mmm', lanes: '3n3', fare: 36, segs: 3, start: 4.5, max: 8.5, wPot: 1.0, wBoda: 0.5, wAsk: 0, allow: ['tuk', 'car'], needs: [], price: 0,
      enc: { herd: 0.30, small: 0.30, cart: 0.15 },
      stops: ['BROWN VILLAGE', 'MANGO TREE', 'MARKET ROAD'], terminus: 'MARKET ROAD STAGE' }),
    h1b: R({ id: 'h1b', respect: 20, tier: 1, hub: 'H1', kind: 'local', name: 'Maragua market run', place: 'Murram out of the village, then tarmac into the market',
      surf: 'mmt', lanes: 'nn3', fare: 38, segs: 3, start: 5.0, max: 9.0, wPot: 1.0, wBoda: 0.7, wAsk: 0.2, allow: ['tuk', 'car', 'mpv'], needs: [['h1a', 3]], price: 4000,
      enc: { herd: 0.25, small: 0.20, cart: 0.20, market: 0.15, school: 0.25, bump: 1.0 },
      stops: ['BROWN VILLAGE', 'POSHO MILL', 'MARKET GATE'], terminus: 'MARAGUA MARKET STAGE' }),
    x12: R({ id: 'x12', respect: 30, tier: 1, hub: 'H1', kind: 'link', to: 'H2', name: "Maragua to Murang'a town", place: 'The B25 corridor: two murram segments, then tarmac',
      surf: 'mmtt', lanes: 'nn33', fare: 42, segs: 4, start: 5.0, max: 9.5, wPot: 1.0, wBoda: 0.8, wAsk: 0.3, allow: ['car', 'mpv'], needs: [['h1b', 3]], price: 8000,
      enc: { herd: 0.20, small: 0.10, cart: 0.15 },
      stops: ['BROWN VILLAGE', 'RIDGE CORNER', 'B25 JUNCTION', 'TOWN ROAD'], terminus: "MURANG'A MAIN STAGE" }),
    h2a: R({ id: 'h2a', respect: 25, tier: 2, hub: 'H2', kind: 'local', name: "Murang'a town circuit", place: 'A town loop between the main stage and the Mukuyu side',
      surf: 'tttt', fare: 44, segs: 4, start: 5.0, max: 9.5, wPot: 1.1, wBoda: 0.9, wAsk: 0.5, allow: ['tuk', 'car', 'mpv'], needs: [['x12', 1]], price: 10000,
      enc: { school: 0.25, bump: 1.0, cart: 0.15 },
      stops: ['MAIN STAGE', 'MARKET STREET', 'MUKUYU SIDE', 'HOSPITAL ROAD'], terminus: 'MAIN STAGE' }),
    h2b: R({ id: 'h2b', respect: 25, tier: 1, hub: 'H2', kind: 'local', name: "Murang'a hill run", place: 'Out of town on tarmac, then three murram segments up the Kangema side',
      surf: 'tmmm', lanes: '3nnn', fare: 47, segs: 4, start: 5.0, max: 10.0, wPot: 1.1, wBoda: 0.6, wAsk: 0.3, allow: ['tuk', 'car', 'mpv'], needs: [['h2a', 3]], price: 14000,
      enc: { herd: 0.30, small: 0.25, cart: 0.15 },
      stops: ['MAIN STAGE', 'HILL TURN', 'TEA SHED', 'RIDGE SCHOOL'], terminus: 'HILLTOP STAGE' }),
    x23: R({ id: 'x23', respect: 40, tier: 2, hub: 'H2', kind: 'link', to: 'H3', name: "Murang'a to Thika via Kenol", place: 'All tarmac: the B25 to Kenol, then the A2',
      surf: 'tttt', fare: 50, segs: 4, start: 5.5, max: 11.0, wPot: 1.0, wBoda: 1.0, wAsk: 0.6, allow: ['mpv', 'van'], needs: [['h2a', 3]], price: 25000,
      enc: { school: 0.20, bump: 1.0 },
      stops: ["MURANG'A MAIN STAGE", 'B25 BRIDGE', 'KENOL', 'A2 ROAD'], terminus: 'THIKA MAIN BUS PARK' }),
    h3a: R({ id: 'h3a', respect: 30, tier: 2, hub: 'H3', kind: 'local', name: 'Thika town: Main Bus Park to Makongeni', place: 'Town service between the two stage areas',
      surf: 'tttt', fare: 54, segs: 4, start: 5.5, max: 10.5, wPot: 1.0, wBoda: 1.1, wAsk: 0.8, allow: ['car', 'mpv', 'van'], needs: [['x23', 1]], price: 25000,
      enc: { school: 0.20, bump: 1.0 },
      stops: ['MAIN BUS PARK', 'CENTRAL STREET', 'KAMENU', 'MAKONGENI'], terminus: 'MAKONGENI BUS PARK' }),
    h3b: R({ id: 'h3b', respect: 30, tier: 2, hub: 'H3', kind: 'local', name: 'Thika: Garissa Road side', place: 'An outward run toward Landless and Gatuanyaga',
      surf: 'tttt', fare: 57, segs: 4, start: 6.0, max: 11.5, wPot: 1.1, wBoda: 0.9, wAsk: 0.6, allow: ['mpv', 'van'], needs: [['h3a', 3]], price: 30000,
      enc: {},
      stops: ['MAIN BUS PARK', 'GARISSA ROAD', 'LANDLESS', 'GATUANYAGA'], terminus: 'GATUANYAGA STAGE' })
  };
  D.ROUTE_ORDER = ['h1a', 'h1b', 'x12', 'h2a', 'h2b', 'x23', 'h3a', 'h3b'];

  /* ---------- revision 8.1: rural lane counts (REV8-1-LANES 3, 4.1 and 6). Every number is a GUESS for balancing. ----------
     One pinch, in units into its segment: sign at pinchAt - warn (30), taper pinchAt to pinchAt + taper (60 to 74),
     run-off to 88, ordinary 2-lane stretch to the widening at pinchAt + pinchLen (105). density: the per-lane spawn
     rule on 3-lane (l3) and 2-lane (l2) rows. askExtra: the extra checkpoint weight for the rows that become pothole
     rows under the strict 1-lane boom rule. art: what each pinch is drawn as, per route (fictional places). */
  D.LANE = {
    warn: 30, taper: 14, runoff: 14, pinchAt: 60, pinchLen: 45,
    density: { hazard: { l2: 0.5, l3: 0.75 }, stage: { l2: 0.75, l3: 0.875 }, traffic: { l2: 0.5, l3: 0.75 } },
    askExtra: 1.15, askShareMin: 0.3,
    art: { h1a: ['market'], h1b: ['bridge', 'cutting'], x12: ['cutting', 'bridge'], h2b: ['bridge', 'cutting', 'market'] },
    artName: { bridge: 'Narrow bridge', cutting: 'Road cutting', market: 'Market street' }
  };
  /* the lane tags of a route as a plain summary: base lane count (4 with no tags), pinches per trip, units on 2 lanes */
  D.laneInfo = function (r) {
    var t = r.lanes || '', n = 0, i, base = 4;
    if (t) {
      if (t.length !== r.segs) throw new Error('Matatu Rush Career: route ' + r.id + ' needs one lane tag per segment');
      for (i = 0; i < t.length; i++) if ('234n'.indexOf(t.charAt(i)) < 0) throw new Error('Matatu Rush Career: unknown lane tag on ' + r.id);
      base = /^4+$/.test(t) ? 4 : /^2+$/.test(t) ? 2 : /^[3n]+$/.test(t) ? 3 : 0;
      if (!base) throw new Error('Matatu Rush Career: route ' + r.id + ' mixes lane counts without a pinch (not built)');
      for (i = 0; i < t.length; i++) if (t.charAt(i) === 'n') n++;
    }
    return { base: base, pinches: n, narrowUnits: n * (D.LANE.pinchLen - D.LANE.taper), tags: t };
  };
  /* The lane part of a run config: { lanes, laneDensity } for a route with lane tags, or null for a four-lane route.
     c is the config being built (its pace and surface tables set the shortest legal warning: 30 units, and 3.0 s at
     the top pace). The checkpoint weight on 3-lane rows is divided by the share of the trip where a checkpoint may
     stand (outside every narrowing window) and multiplied by askExtra, so checkpoints per trip stay near the
     4-lane figure. */
  D.laneConfig = function (r, c) {
    var info = D.laneInfo(r), K = D.LANE;
    if (info.base === 4) return null;
    var count = [], pinches = [], i;
    for (i = 0; i < r.segs; i++) {
      count.push(info.base);
      if (r.lanes.charAt(i) === 'n') { var p = i * D.SEG_LEN + K.pinchAt; pinches.push([p, p + K.pinchLen]); }
    }
    /* 30 units, or more where 3.0 s at the top pace on the warning stretch needs it (a pinch is on murram, where no
       class holds more than its route pace, so this is 30 unless tuning lifts a class past it) */
    var warn = Math.max(K.warn, Math.ceil(MR.laneWarnMin(c, pinches) * 100) / 100), out = pinches.length * (K.pinchLen + warn);
    var share = Math.max(K.askShareMin, 1 - out / D.tripLen(r));
    return {
      lanes: { count: count, pinches: pinches, warn: warn, taper: K.taper, runoff: K.runoff },
      laneDensity: { hazard: { l2: K.density.hazard.l2, l3: K.density.hazard.l3 }, stage: { l2: K.density.stage.l2, l3: K.density.stage.l3 },
        traffic: { l2: K.density.traffic.l2, l3: K.density.traffic.l3 }, askBoost: K.askExtra / share }
    };
  };

  /* ---------- revision 8.2: overlap (REV8-2-NITRO-OVERLAP 4.1, 4.2; DECISIONS.md 8.2 Q1 Reading 2, Q2 automatic pull-in).
     Every number is a GUESS for balancing. Its own track in Base, gated by Respect (the whole meter, checked and never
     spent), the vehicle level and cash. Tier t: respect[t - 1], burst dur seconds, charges per trip, cool seconds between
     charges, pct of the vehicle price. classes: the classes this build sells it for (7 seats and up); the minibus and the
     bus are plan data only (sim/design.cjs) until those vehicles ship. ---------- */
  D.OVERLAP = { classes: ['mpv', 'van'], tiers: 4, respect: [150, 450, 800, 1200], dur: [2.0, 2.5, 3.0, 3.5], charges: [1, 1, 2, 2],
    cool: [0, 0, 25, 20], pct: [0.04, 0.06, 0.09, 0.12], hub: 'H2' };
  D.hasOverlap = function (vid) { return D.OVERLAP.classes.indexOf(vid) >= 0; };
  /* the horn of a vehicle with its Nitro boost tier: { on, time, mult } (the tuk tuk: none until tier 1 is bought) */
  D.nitroOf = function (v, tier) {
    tier = tier || 0;
    if (v.nitro) return { on: true, time: v.nitro.time + 0.25 * tier, mult: v.nitro.mult };
    if (v.boost && tier > 0) return { on: true, time: v.boost.base + v.boost.step * tier, mult: v.boost.mult };
    return { on: false, time: 0, mult: 1 };
  };
  /* the overlap part of a run config for a vehicle with tier t (null with no tier, or a class that has no overlap).
     divided: the trip's h segments (none on hubs 1 to 3). */
  D.overlapConfig = function (r, v, tier) {
    var O = D.OVERLAP;
    if (!D.hasOverlap(v.id) || !(tier > 0)) return null;
    var t = Math.min(O.tiers, tier) - 1, dv = [];
    for (var i = 0; i < r.surf.length; i++) if (r.surf.charAt(i) === 'h') dv.push(i);
    return { dur: O.dur[t], charges: O.charges[t], cool: O.cool[t], divided: dv };
  };

  D.tripLen = function (r) { return r.segs * D.SEG_LEN; };
  /* crew (phase 5, 4.2) is optional: with no crew these are the phase 4 values exactly */
  D.stageFare = function (r, v, crew) { return Math.round(r.fare * v.load * (1 + 0.05 * ((crew && crew.makanga) || 0))); };
  D.tripBonusBase = function (r, v) { return Math.round(r.fare * v.load * 10 * r.segs); };
  /* The trip bonus paid at the terminus (2.1, 4.6, revision 8 option B). o = { stage, tod, bp }: Stage connections level,
     the time of day (night premium) and the trip bonus factor in basis points, min(600, seats 200 per tier + Respect term).
     One rounding at the end, as the plan's tripBonus. With no o it is the phase 4 bonus exactly. */
  D.tripBonus = function (r, v, o) {
    var b = D.tripBonusBase(r, v);
    if (!o) return b;
    return Math.round(b * (1 + 0.10 * (o.stage || 0)) * D.fareFactor(o.tod) * (1 + (o.bp || 0) / 10000));
  };
  D.nearPay = function (r, crew) { return Math.round(r.fare / 2 * (1 + 0.5 * ((crew && crew.rada) || 0))); };
  D.kmh = function (units) { return Math.round(units * 8); };

  /* route-level surface word, derived from the segment tags (5.9): murram, mixed or tarmac */
  D.surfaceOf = function (r) {
    var m = r.surf.indexOf('m') >= 0, t = r.surf.indexOf('t') >= 0;
    return m && t ? 'mixed' : (m ? 'murram' : 'tarmac');
  };
  /* area class (5.10, the plan's areaOf for hubs 1 to 3): any murram is rural, a link is trunk, the rest is town */
  D.areaOf = function (r) {
    if (r.surf.indexOf('m') >= 0) return 'rural';
    if (r.kind === 'link') return 'trunk';
    return 'town';
  };
  function r2(x) { return Math.round(x * 100) / 100; }
  /* the plan's traffic(r) for a day trip: spawn weights of bodas, bicycles and private cars */
  D.traffic = function (r, night) {
    var a = D.AREAS[D.areaOf(r)];
    /* revision 6: on a full night trip the bicycle weight is x0.5 of the day weight (5.11). Day, dawn and dusk keep it. */
    var t = { area: D.areaOf(r), boda: r2(r.wBoda * a.boda), cycle: r2(r.wBoda * a.cycle * (night ? D.NIGHT.cycleMult : 1)), car: /^m+$/.test(r.surf) ? 0 : r2(r.wBoda * a.car) };
    t.total = r2(t.boda + t.cycle + t.car);
    return t;
  };
  /* 5.6 vehicle class filter: the route licence covers these classes; a murram or mixed route never above the MPV */
  D.allows = function (routeId, vehicleId) {
    var r = D.ROUTES[routeId], v = D.VEHICLES[vehicleId];
    if (!r || !v || !Object.prototype.hasOwnProperty.call(D.ROUTES, routeId) || !Object.prototype.hasOwnProperty.call(D.VEHICLES, vehicleId)) return false;
    if (r.allow.indexOf(vehicleId) < 0) return false;
    return !(r.surf.indexOf('m') >= 0 && v.rank > D.MURRAM_MAX_RANK);
  };

  /* ---------- kanjo formulas (the plan's locOf, fine, catchP, endorsePrice, nextClass, round5) ---------- */
  D.round5 = function (n) { return Math.round(n / 5) * 5; };
  /* location class of a route for the fine factor: hub 1 routes and the mixed rural locals are rural, the rest town */
  D.locOf = function (r) {
    if (r.id === 'h4a') return 'cbd';
    if (r.hub === 'H4') return 'nairobi';
    if (r.hub === 'H1' || (r.surf.indexOf('m') >= 0 && r.kind !== 'link')) return 'rural';
    return 'town';
  };
  /* Fine = round5(fineS x size factor x location factor x stock stage fare). The stock stage fare ignores overloading,
     upgrades, crew, unloading and the wallet. Phase 5: on a night, dawn or dusk trip the stock stage fare is the premium
     fare (5.11), so the fine rises by the same factor; tod absent or 'day' is the phase 4 fine exactly. The location
     factor is applied here once and nowhere else; a release fee never passes through this function. */
  D.fine = function (offId, r, v, tod) {
    return D.round5(D.KANJO.offences[offId].fineS * D.KANJO.sizeMult[v.id] * D.KANJO.locMult[D.locOf(r)] * Math.round(D.stageFare(r, v) * D.fareFactor(tod)));
  };
  D.catchP = function (r, nOff) { return nOff > 0 ? 1 - Math.pow(1 - D.KANJO.catchTrip[r.tier], nOff) : 0; };
  D.endorsePrice = function (r) { return D.round5(Math.max(r.price, 5000) * D.KANJO.ENDORSE_PCT); };
  /* the one class above the licence, if any (the only oversize the game offers). null on the village loop (tier 0). */
  D.nextClass = function (r) {
    if (!r || r.tier < 1) return null;
    var top = 0;
    for (var i = 0; i < r.allow.length; i++) top = Math.max(top, D.VEHICLES[r.allow[i]].rank);
    return D.CLASS_BY_RANK[top + 1] || null;
  };
  /* the next class exists in this build (the minibus is phase 6, so x23, h3a and h3b have no playable oversize) */
  D.nextPlayable = function (r) { var n = D.nextClass(r); return n && Object.prototype.hasOwnProperty.call(D.VEHICLES, n) ? n : null; };
  /* is this vehicle the one class above the route licence (playable in this build)? */
  D.isOversize = function (routeId, vehicleId) {
    var r = Object.prototype.hasOwnProperty.call(D.ROUTES, routeId) ? D.ROUTES[routeId] : null;
    return !!r && D.nextPlayable(r) === vehicleId;
  };
  /* a pair the sim can drive at all: the licence class filter, or the one class above it (an oversize risk, or legal
     with the route's class endorsement, which is also the lawful exception to the murram cap) */
  D.drivable = function (routeId, vehicleId) { return D.allows(routeId, vehicleId) || D.isOversize(routeId, vehicleId); };

  /* The offences of one trip. ctx = { licensed, endorsed, permit, overload, offstage }. The village loop (tier 0) offers
     none at all. A stage permit makes roadside pickups legal; an endorsement makes the next class legal. */
  D.offences = function (routeId, vehicleId, ctx) {
    var r = D.ROUTES[routeId], out = [];
    ctx = ctx || {};
    if (!r || r.tier < 1) return out;
    if (ctx.overload) out.push('overload');
    if (ctx.offstage && !ctx.permit) out.push('offstage');
    if (!ctx.licensed) out.push('pirate');
    if (D.isOversize(routeId, vehicleId) && !ctx.endorsed) out.push('oversize');
    return out;
  };
  /* The inspection roll for one trip, from the trip seed on its own stream (the planning harness, exactly): the first
     draw decides whether an inspection is waiting, the second where (15% to 90% of the trip). With no offence nothing is
     drawn and nothing is waiting, so a compliant trip is the same trip with or without this feature. */
  D.inspection = function (routeId, seed, nOff) {
    var r = D.ROUTES[routeId], p = r ? D.catchP(r, nOff) : 0;
    if (!(p > 0)) return { p: 0, at: 0 };
    var rnd = MR.mulberry32(((seed >>> 0) ^ D.KANJO.STREAM ^ D.routeSalt(r.id)) >>> 0);
    return { p: p, at: rnd() < p ? D.tripLen(r) * (0.15 + 0.75 * rnd()) : 0 };
  };
  /* The full kanjo plan of one trip: offences, catch chance, inspection point, the fines that a catch would list, the
     release fee if a catch would impound (never for the tuk tuk), and the gains wired into the run config. */
  D.tripPlan = function (routeId, vehicleId, seed, ctx) {
    var r = D.ROUTES[routeId], v = D.VEHICLES[vehicleId], offs = D.offences(routeId, vehicleId, ctx || {});
    var ins = D.inspection(routeId, seed === undefined ? 0 : seed, offs.length), fines = {}, total = 0, impound = false, dent = 0;
    for (var i = 0; i < offs.length; i++) {
      var o = D.KANJO.offences[offs[i]];
      fines[offs[i]] = D.fine(offs[i], r, v, ctx && ctx.tod); total += fines[offs[i]]; dent += o.dent;
      if (o.impound) impound = true;
    }
    if (vehicleId === 'tuk') impound = false;
    var permitHere = !!(ctx && ctx.permit) && r.tier >= 1;
    return { offences: offs, compliant: offs.length === 0, p: ins.p, catchAt: ins.at, fines: fines, fineTotal: total, dent: dent,
      impound: impound, release: impound ? v.release : 0,
      overload: offs.indexOf('overload') >= 0, roadside: permitHere || offs.indexOf('offstage') >= 0, permit: permitHere };
  };

  /* Stable per-route salt for the trip seed and the encounter stream (the plan's salt(id), FNV-1a). */
  D.routeSalt = function (id) {
    var h = 2166136261;
    for (var i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };

  /* 5.10 road encounters for one trip, rolled from the trip seed on their own stream (the planning harness, exactly):
     three draws per kind in the plan's order, so one kind never shifts another. A herd or small animals are placed on a
     murram segment; the rest anywhere from 10% to 90% of the trip. Returns the zones in roll order. Same seed, same zones. */
  D.encounters = function (routeId, seed, tod) {
    var r = D.ROUTES[routeId], out = [];
    if (!r) return out;
    var rnd = MR.mulberry32(((seed >>> 0) ^ ((D.routeSalt(r.id) ^ D.ENC_STREAM) >>> 0)) >>> 0), len = D.tripLen(r), mSegs = [], i;
    for (i = 0; i < r.surf.length; i++) if (r.surf.charAt(i) === 'm') mSegs.push(i);
    for (var k in r.enc) {
      if (!Object.prototype.hasOwnProperty.call(r.enc, k)) continue;
      var e = D.ENCOUNTERS[k], a = rnd(), b = rnd(), c = rnd();
      /* revision 6: no school crossing and no market day on a night trip (the draws are still made) */
      if (a >= (tod === 'night' && D.NIGHT.noEnc.indexOf(k) >= 0 ? 0 : r.enc[k])) continue;
      var at = e.where === 'm' && mSegs.length ? (mSegs[Math.floor(b * mSegs.length)] + 0.1 + 0.8 * c) * D.SEG_LEN : len * (0.1 + 0.8 * b);
      out.push({ at: at, slow: e.slow, secs: e.secs, kind: k });
    }
    return out;
  };
  /* What the route card shows before departure for the trip with this seed: market day is a trip condition (5.10). */
  D.tripConditions = function (routeId, seed, tod) {
    var z = D.encounters(routeId, seed, tod), kinds = {};
    for (var i = 0; i < z.length; i++) kinds[z[i].kind] = 1;
    return { zones: z, market: !!kinds.market, kinds: kinds };
  };
  /* pace (sim units) of vehicle v at distance d into route r: the plan's paceAt, on that segment's grip */
  D.paceAt = function (r, v, d) {
    var ch = r.surf.charAt(Math.min(r.segs - 1, Math.floor(d / D.SEG_LEN))), g = D.GRIP[v.id][ch];
    return Math.min(Math.min(r.max, v.top), Math.min(r.start, v.top) + d * r.ramp) * g.speed;
  };
  /* the roadside length of a zone, for drawing only: the distance covered at the zone pace for the zone time */
  D.zoneSpan = function (r, v, z) { return Math.max(3, Math.round(z.secs * z.slow * D.paceAt(r, v, z.at) * 10) / 10); };

  /* The run config for one Career trip (the phase 1 hooks of g.start). Plain data; js/game.js validates and freezes it.
     Classic Rush never calls this. Night, weather and rain stay at their neutral defaults. Phase 4: kanjo checkpoints
     spawn at the route's plan weight (wAsk; the village loop is 0), the boom costs a heart but never a fine in Career
     (askariFine 0), and the inspection point (catchAt) comes from the trip plan: 0 for a compliant crew, so a compliant
     trip is identical with the feature on. Overloading and roadside pickups change only the stage fare, the lane change
     rate and the stage weight, as in the plan. seed is the trip seed: it decides the yield zones and the inspection.
     plan: D.tripPlan(...) or nothing (a compliant trip without a stage permit). */
  D.runConfig = function (routeId, vehicleId, seed, plan, load) {
    var r = Object.prototype.hasOwnProperty.call(D.ROUTES, routeId) ? D.ROUTES[routeId] : null;
    var v = Object.prototype.hasOwnProperty.call(D.VEHICLES, vehicleId) ? D.VEHICLES[vehicleId] : null;
    if (!r || !v) throw new Error('Matatu Rush Career: unknown route or vehicle ' + routeId + ' / ' + vehicleId);
    if (!D.drivable(routeId, vehicleId)) throw new Error('Matatu Rush Career: the ' + v.name + ' cannot be driven on ' + r.name);
    /* load (phase 5, optional): { up, fit, crew, cond: { light, rain, fog } }. Absent = the phase 4 config exactly. */
    var L = load || null, up = (L && L.up) || {}, crew = (L && L.crew) || {}, cond = (L && L.cond) || {};
    var tod = cond.light || 'day', night = tod === 'night';
    plan = plan || D.tripPlan(routeId, vehicleId, seed, { licensed: true, endorsed: true, tod: tod });
    var O = D.KANJO.offences;
    var surface = [], wetTable = null, ty = D.tyreOf(up, (L && L.fit) || {}), G = D.GARAGE;
    var eng = 1 + G.engine.pace * (up.engine || 0), rutK = 1 - G.susp.rut * (up.susp || 0);
    var wetZone = 1 + (D.WET.zone - 1) * (1 - G.brakes.zoneCut * (up.brakes || 0)), fl = D.fogLoss(v, up);
    var fogSegs = cond.fog && D.FOG.segs[r.id] ? D.FOG.segs[r.id] : '';
    function gb(x, share) { return share ? 1 - (1 - x) * (1 - share) : x; }
    function seg(ch, i, rainy) {
      var mud = rainy && ch === 'm', g = mud ? D.RAIN[v.id] : D.GRIP[v.id][ch], onM = ch === 'm', wetT = rainy && ch !== 'm';
      var o = { speed: (onM ? gb(g.speed, ty.m) : g.speed * ty.road) * eng, lane: (onM ? gb(g.lane, ty.m) : g.lane) * (wetT ? gb(D.WET.lane[v.id], ty.w) : 1),
        rut: g.rut * rutK, pot: D.SURFACES[ch].pot * (mud ? D.RAIN_POT : 1) };
      if (!L) return o;
      var fogS = fogSegs.charAt(i) === '1';
      o.wet = wetT ? gb(D.WET.speed[v.id], ty.w) : 1; o.wetZone = wetT ? wetZone : 1;
      o.fogPace = fogS ? 1 - fl.pace : 1; o.fogReveal = fogS ? 1 - fl.reveal : 1;
      return o;
    }
    for (var i = 0; i < r.segs; i++) surface.push(seg(r.surf.charAt(i), i, false));
    if (L && cond.rain) { wetTable = []; for (i = 0; i < r.segs; i++) wetTable.push(seg(r.surf.charAt(i), i, true)); }
    var tr = D.traffic(r, night);
    var c = {
      startSpeed: Math.min(r.start, v.top), maxSpeed: Math.min(r.max, v.top), speedRamp: r.ramp,
      laneRate: (v.laneRate + 0.5 * (up.steer || 0)) * (plan.overload ? O.overload.laneMult : 1),
      levelBias: r.levelBias,
      weights: { stage: plan.roadside ? D.KANJO.STAGE_PERMIT_MULT : 1, pothole: r.wPot, boda: tr.total, askari: r.wAsk },
      mixCycle: tr.total ? tr.cycle / tr.total : 0, mixCar: tr.total ? tr.car / tr.total : 0,
      npc: JSON.parse(JSON.stringify(D.NPC)), vruHold: D.VRU.hold, vruHoldSpeed: D.VRU.holdSpeed,
      zones: D.encounters(routeId, seed === undefined ? 0 : seed, tod),
      maxHealth: v.hearts + ((up.body || 0) >= 2 ? 1 : 0), pHalfW: v.halfW, pLen: v.len,
      baseFare: Math.round(D.stageFare(r, v, crew) * (plan.overload ? O.overload.fareMult : 1)), nearPay: D.nearPay(r, crew), askariFine: 0, comboCap: v.comboCap,
      /* revision 8.2: the tuk tuk's horn is nitro only with a bought Nitro boost tier; with none it is today's config */
      nitroOn: D.nitroOf(v, up.nitro).on, nitroTime: D.nitroOf(v, up.nitro).time, nitroMult: D.nitroOf(v, up.nitro).mult, hornRange: v.hornRange,
      tripLen: D.tripLen(r), endReason: true, fundiStop: true, recordBest: false, catchAt: plan.catchAt,
      surface: surface, rutSpeed: D.RUT_SPEED
    };
    /* revision 8.2: overlap only for a class that has it and an owned tier (never Classic, the tuk tuk or the Taxi) */
    var ovc = D.overlapConfig(r, v, up.ovl || 0);
    if (ovc) c.overlap = ovc;
    if (!L) return withLanes(c, r);
    /* phase 5: upgrades, crew, rain and wet tarmac, time of day, fog (4.1, 4.2, 4.6, 5.9, 5.11). The night premium is the
       fare factor of the trip; weather never changes a fare. A stock vehicle on a clear day trip gives the same run. */
    c.grace = Math.min(G.susp.graceMax, ((up.body || 0) >= 1 ? 1.8 : 1.5) + G.susp.grace * (up.susp || 0));
    c.comboTime = 5.5 + 0.4 * (up.sound || 0);
    c.hornFill = 0.34 + 0.04 * (up.horn || 0);
    c.hornPassive = 0.025 * (1 + 0.25 * (up.horn || 0));
    c.fareFactor = D.fareFactor(tod);
    c.surfaceRain = wetTable; c.rain = !!wetTable;
    c.night = D.LIGHT_RAMP[tod].slice();
    c.nightLoss = D.nightLoss(r, v, up);
    c.floors = { pace: D.STACK.paceFloor, reveal: D.STACK.revealFloor };
    return withLanes(c, r);
  };
  /* revision 8.1: the lane table and density of a rural route, added last because the warning distance and the yield
     zone bound read the finished pace and surface tables. A yield zone whose whole interval would overlap a narrowing
     window is moved to 2 units past that widening (MR.shiftZones: no random draw, same seed same zones). A route
     without lane tags gets nothing here, so its config is the phase 7 config exactly. */
  function withLanes(c, r) {
    var lc = D.laneConfig(r, c);
    if (!lc) return c;
    c.lanes = lc.lanes; c.laneDensity = lc.laneDensity;
    c.zones = MR.shiftZones(c.zones, c);
    return c;
  }
  /* what the renderer needs for one trip: surfaces, area and the zones with a drawn length (MR.Render.setTrip), and from
     phase 5 the trip's conditions (light, rain, fog segments) */
  D.tripView = function (routeId, vehicleId, zones, cond, lanes) {
    var r = D.ROUTES[routeId], v = D.VEHICLES[vehicleId], out = [];
    for (var i = 0; i < zones.length; i++) out.push({ at: zones[i].at, kind: zones[i].kind, span: D.zoneSpan(r, v, zones[i]) });
    cond = cond || {};
    /* revision 8.1: the lane table of the run config (or null) and what each pinch is drawn as */
    var lv = null;
    if (lanes) {
      lv = { base: lanes.count[0], warn: lanes.warn, taper: lanes.taper, runoff: lanes.runoff, pinches: [] };
      var art = D.LANE.art[r.id] || [];
      for (var li = 0; li < lanes.pinches.length; li++) lv.pinches.push({ at: lanes.pinches[li][0], widens: lanes.pinches[li][1], art: art[li % Math.max(1, art.length)] || 'cutting' });
    }
    return { route: r.id, surf: r.surf, area: D.areaOf(r), segLen: D.SEG_LEN, zones: out, lanes: lv,
      light: cond.light || 'day', rain: !!cond.rain, fog: cond.fog && D.FOG.segs[r.id] ? D.FOG.segs[r.id] : '' };
  };

  /* ======================= Phase 5 (drops 18 to 28): Respect, Base parts and kits, crew, weather, night =======================
     Every number below is a GAME-SYSTEM plan default (revision 7.2 and the revision 8 fold-in), copied from
     sim/design.cjs and REV8-RESPECT.md, and a game balancing value. None is a real price, rule or measurement. */

  /* ---------- 2.3 mtaa respect (drop 18) and revision 8 ---------- */
  /* Revision 8.4 (REV8-4-RESPECT 4.2, DECISIONS item 1): the 8 named tiers read the whole meter. Every Respect gate
     number a part, kit or overlap tier uses (50, 150, 300, 450, 800, 1,200) is exactly a tier, so "Needs Dere" means one
     thing everywhere. gloss = the English reading shown beside the name. Names are proposed until Banja's check. */
  D.RANKS = [{ at: 0, name: 'Mgeni', gloss: 'newcomer, a stranger at the stage' },
    { at: 50, name: 'Manamba', gloss: 'stage caller, the one who shouts the route for passengers' },
    { at: 150, name: 'Dere', gloss: 'driver, a proper matatu driver' },
    { at: 300, name: 'Pilot', gloss: 'ace driver, trusted with a full vehicle' },
    { at: 450, name: 'Msee wa Route', gloss: "the route's own, known end to end of the route" },
    { at: 800, name: 'Mnoma', gloss: 'the cool one, the crew everyone wants to ride with' },
    { at: 1200, name: 'Mkubwa wa Stage', gloss: 'big boss of the stage' },
    { at: 1800, name: 'Legend ya Mtaa', gloss: 'legend of the neighbourhood' }];
  /* Revision 8.4 play Respect (REV8-4-RESPECT 3.1 and 9; every number a GUESS for balancing). Awards are added at bank
     time from the trip's own events, each row with its per-trip cap, and the sum capped at perSeg per route segment.
     trip: completed 2, an early end after one full segment 1, a quit 0. loads: 1 per full load of the class's paying
     seats. hoot: a full-meter horn that started no nitro. boost: a nitro burst or an overlap charge started (one shared
     cap). cleared: 1 per 2 riders the horn scattered. dodge: 1 per 3 near misses. chain: the fare combo reaching the
     class cap. keys = the order of respect.by in the save. Data only until the bank-time award is built (phase R2);
     the old-save credit of section 6 uses trip.done. */
  D.PLAY = { perSeg: 3, keys: ['trip', 'loads', 'hoot', 'boost', 'cleared', 'dodge', 'chain'],
    trip: { done: 2, early: 1, minDist: 150 },
    loads: { pts: 1, cap: 3 }, hoot: { pts: 1, cap: 2 }, boost: { pts: 1, cap: 2 },
    cleared: { pts: 1, per: 2, cap: 2 }, dodge: { pts: 1, per: 3, cap: 2 }, chain: { pts: 1, cap: 2 },
    playMax: 1000000, carriedMax: 2000 };
  /* Revision 8.4 (REV8-4-RESPECT 3.1 and 9). Pure play-award function: never reads the save, never writes, never draws
     a random number. Takes integer counters of one trip and gives the awards by action, the capped-action list, the
     raw sum before the trip cap, the trip total after it, the trip cap and whether the total hit it. Called twice: the
     HUD chip updates from running counters (so the chip and the bank agree by construction), and P.bankRun calls it
     once more with the final counters inside its one write. An autopilot, a preview or a refused bank does not call it.
     counts = { endReason: 'terminus'|'crash'|'clamped'|'quit', dist, passengers, hoots, boosts, scattered, nearMiss, chains }.
     Rows (REV8-4-RESPECT 3.1): trip 2 on a terminus, 1 on a 'crash' or 'clamped' with dist at or above 150 (EVAL note:
     a clamped early end earns the +1 like a crash, since the dent already punishes it), 0 on 'quit' and on an early end
     under 150. loads = floor(passengers / seatsN), capped 3. hoots capped 2; boosts capped 2 (nitro and overlap share,
     and main.js counts a horn-nitro press as a boost and a stock hoot as a hoot, never both). cleared = floor(scattered
     / 2), capped 2. dodge = floor(nearMiss / 3), capped 2. chain capped 2.
     Trip cap: perSeg x route.segs (9 on a 3-segment route, 12 on a 4-segment route). When the raw sum is above it, cut
     in a fixed, documented order: keep trip first, then the D.PLAY.keys order (loads, hoot, boost, cleared, dodge,
     chain), so sum(by) === total always. capped lists the action only when its own cap cut something (for the muted
     "Hoots capped" word on the result; a trip cap alone does not list an action). */
  D.playAward = function (counts, routeId, vehicleId) {
    var r = has(D.ROUTES, routeId) ? D.ROUTES[routeId] : null, v = has(D.VEHICLES, vehicleId) ? D.VEHICLES[vehicleId] : null;
    var P = D.PLAY, by = {}, capped = [];
    for (var i = 0; i < P.keys.length; i++) by[P.keys[i]] = 0;
    var dist = Math.max(0, nn(counts && counts.dist, 0));
    var passengers = Math.max(0, nn(counts && counts.passengers, 0));
    var hoots = Math.max(0, nn(counts && counts.hoots, 0));
    var boosts = Math.max(0, nn(counts && counts.boosts, 0));
    var scattered = Math.max(0, nn(counts && counts.scattered, 0));
    var nearMiss = Math.max(0, nn(counts && counts.nearMiss, 0));
    var chains = Math.max(0, nn(counts && counts.chains, 0));
    var endReason = counts && counts.endReason;
    /* trip row: 'terminus' 2, an early end (crash or clamped) with at least one full segment 1, else 0 */
    if (endReason === 'terminus') by.trip = P.trip.done;
    else if ((endReason === 'crash' || endReason === 'clamped') && dist >= P.trip.minDist) by.trip = P.trip.early;
    else by.trip = 0;
    /* loads: paying seats per full load; capped. A missing vehicle takes the smallest class (3) so a sanitize-bound
       counter never pays more than 3 here anyway. */
    var seatsN = (v && v.seatsN) || 3;
    var loadsRaw = Math.floor(passengers / seatsN);
    by.loads = Math.min(loadsRaw, P.loads.cap);
    if (loadsRaw > by.loads) capped.push('loads');
    /* hoots: one press one point (main.js counts only horn events whose cfg.nitroOn is false); boosts: nitro and overlap
       share the same cap (main.js counts a horn with cfg.nitroOn as a boost and an overlap event as a boost). */
    by.hoot = Math.min(hoots, P.hoot.cap);
    if (hoots > by.hoot) capped.push('hoot');
    by.boost = Math.min(boosts, P.boost.cap);
    if (boosts > by.boost) capped.push('boost');
    /* cleared the way: 1 point per 2 scattered riders, capped 2 (so 4 scattered riders is the ceiling) */
    var clearedRaw = Math.floor(scattered / P.cleared.per);
    by.cleared = Math.min(clearedRaw, P.cleared.cap);
    if (clearedRaw > by.cleared) capped.push('cleared');
    /* dodges: 1 point per 3 near misses, capped 2 (so 6 near misses is the ceiling) */
    var dodgeRaw = Math.floor(nearMiss / P.dodge.per);
    by.dodge = Math.min(dodgeRaw, P.dodge.cap);
    if (dodgeRaw > by.dodge) capped.push('dodge');
    /* chains: one per combo-cap pickup counted by main.js (pickup event where ev.combo === class comboCap), capped 2 */
    by.chain = Math.min(chains, P.chain.cap);
    if (chains > by.chain) capped.push('chain');
    /* trip cap: perSeg per route segment. Keep trip first, then the D.PLAY.keys order; cut what is over. */
    var raw = 0;
    for (i = 0; i < P.keys.length; i++) raw += by[P.keys[i]];
    var segs = (r && r.segs) || 4, max = P.perSeg * segs, total = Math.min(raw, max);
    if (raw > total) {
      var left = total - by.trip;                                                      /* trip is kept first */
      if (left < 0) { by.trip = total; left = 0; }                                     /* unreachable with 2 and segs >= 3 */
      for (i = 1; i < P.keys.length; i++) {
        var k = P.keys[i];
        if (by[k] <= left) left -= by[k];
        else { by[k] = Math.max(0, left); left = 0; }
      }
    }
    return { by: by, capped: capped, raw: raw, total: total, max: max, atMax: total >= max };
  };
  function nn(v, def) { return (typeof v === 'number' && isFinite(v)) ? Math.floor(v) : def; }
  /* own-property check used by D.playAward; progress.js has its own copy and this one is kept local */
  function has(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  /* dent: kanjo 4 to 12 per offence (KANJO table), contact with a cyclist, animal or cart 2 per trip, capped at 60;
     each clean completed trip repairs 2. gateShare: pimping counts toward a route or vehicle gate up to 10% of it. */
  D.RESPECT = { contactDent: 2, repair: 2, dentCap: 60, gateShare: 0.10, bpPerPoint: 5, termCapBp: 400, capBp: 600, seatsBp: 200 };
  D.rankOf = function (n) { var k = D.RANKS[0]; for (var i = 0; i < D.RANKS.length; i++) if (n >= D.RANKS[i].at) k = D.RANKS[i]; return k; };
  D.nextRank = function (n) { for (var i = 0; i < D.RANKS.length; i++) if (n < D.RANKS[i].at) return D.RANKS[i]; return null; };
  /* Gates (Q4): each vehicle and route licence needs 80% of the respect the reference purchase order holds just before it,
     rounded down to 10, derived exactly as sim/design.cjs does (permits give none and gate nothing). Only the part of the
     reference order this build ships is walked; the gates of later items depend only on items before them. */
  D.GATE_SHARE = 0.8;
  D.GOLDEN_PATH = ['v:car', 'r:h1b', 'p:H1', 'r:x12', 'r:h2a', 'v:mpv', 'p:H2', 'r:h2b', 'r:x23', 'r:h3a', 'v:van', 'p:H3', 'r:h3b'];
  (function deriveGates() {
    var resp = D.VEHICLES.tuk.respect + D.ROUTES.h1a.respect;
    D.VEHICLES.tuk.needRespect = 0; D.ROUTES.h1a.needRespect = 0;
    for (var i = 0; i < D.GOLDEN_PATH.length; i++) {
      var kind = D.GOLDEN_PATH[i].charAt(0), id = D.GOLDEN_PATH[i].slice(2);
      if (kind === 'p') continue;
      var it = kind === 'v' ? D.VEHICLES[id] : D.ROUTES[id];
      it.needRespect = Math.floor(resp * D.GATE_SHARE / 10) * 10;
      resp += it.respect;
    }
  })();

  /* ---------- 3.3 vehicle levels: tier t of an upgrade or part needs level t ---------- */
  D.LEVELS = [0, 1500, 4000, 8000, 14000];
  D.levelOf = function (dist) { var l = 1; for (var i = 1; i < D.LEVELS.length; i++) if (dist >= D.LEVELS[i]) l = i + 1; return l; };
  D.BASE_MIN = 8000;          /* the free tuk tuk is priced on a notional KSh 8,000 */
  D.priceOf = function (v, pct) { return D.round5(Math.max(v.price, D.BASE_MIN) * pct); };

  /* ---------- 4.1 and 4.6: everything Base sells in phase 5. kind: tier (bought, always on), tyre (bought, one fitted),
     kit (revision 8 pimping kit: bought, equipped one per slot, earns Respect). sec: perf | comfort | lights.
     hub = sold once that hub is reached (once for all vehicles). rain = also needs the first rain trip. vehicles = classes
     it exists for (absent = all). minLevel raises the level gate (the all-round tyre needs level 3).
     Phase 6 (revision 8.3): kind unlock = one purchase for the whole Career, no tiers, a fixed KSh price that does not
     scale with the vehicle on view, stored in flags.headlights and not in any vehicle. needUnlock = that unlock first. ---------- */
  var MURRAM_CLASSES = ['tuk', 'car', 'mpv', 'van'];
  D.PARTS = {
    nitro: { id: 'nitro', sec: 'perf', kind: 'tier', name: 'Nitro boost', tiers: 4, pct: [0.03, 0.05, 0.08, 0.12], nitroOnly: true, hub: 'H1', drop: 19,
      effect: 'Nitro time +0.25 s per tier', effectBoost: 'Gives the tuk tuk horn nitro: 1.5 s at x1.3, then +0.25 s per tier' },
    /* revision 8.2: the Overlap card, its own track (Reading 2), after Nitro boost. Ships with drop 19. */
    ovl: { id: 'ovl', sec: 'perf', kind: 'tier', name: 'Overlap', tiers: 4, pct: D.OVERLAP.pct, ovlOnly: true, hub: 'H2', drop: 19, needRespect: D.OVERLAP.respect,
      effect: 'Cross to the other side and drive straight past the traffic, then merge back. No fares while you are out there' },
    horn: { id: 'horn', sec: 'perf', kind: 'tier', name: 'Horn charger', tiers: 3, pct: [0.025, 0.045, 0.075], hub: 'H1', drop: 19,
      effect: 'Meter fill per fare +0.04, idle charge +25% per tier' },
    steer: { id: 'steer', sec: 'perf', kind: 'tier', name: 'Steering', tiers: 3, pct: [0.025, 0.045, 0.075], hub: 'H1', drop: 19,
      effect: 'Lane change rate +0.5 per tier' },
    body: { id: 'body', sec: 'perf', kind: 'tier', name: 'Body and bull bar', tiers: 2, pct: [0.05, 0.15], hub: 'H1', drop: 19,
      effect: 'Tier 1: grace after a hit 1.8 s. Tier 2: +1 heart' },
    engine: { id: 'engine', sec: 'perf', kind: 'tier', name: 'Engine tune', tiers: 3, pct: [0.03, 0.05, 0.08], hub: 'H2', drop: 24,
      effect: 'Pace +1.5% per tier on every surface. A faster vehicle meets everything sooner' },
    brakes: { id: 'brakes', sec: 'perf', kind: 'tier', name: 'Brakes', tiers: 3, pct: [0.015, 0.025, 0.04], hub: 'H2', drop: 24,
      effect: 'A slow zone that starts on a wet road lasts x1.20, x1.15, x1.10 as long instead of x1.25' },
    tyreM: { id: 'tyreM', sec: 'perf', kind: 'tyre', compound: 'm', name: 'Murram tyres', tiers: 2, pct: [0.02, 0.035], hub: 'H1', rain: true, vehicles: MURRAM_CLASSES, drop: 23,
      effect: 'While fitted: gives back 20%, then 35% of what murram costs, dry or in mud. Pace x0.99 on tarmac' },
    tyreW: { id: 'tyreW', sec: 'perf', kind: 'tyre', compound: 'w', name: 'Wet road tyres', tiers: 2, pct: [0.02, 0.035], hub: 'H2', rain: true, drop: 23,
      effect: 'While fitted: gives back 25%, then 45% of what a wet road costs. Nothing on murram' },
    tyreA: { id: 'tyreA', sec: 'perf', kind: 'tyre', compound: 'a', name: 'All-round tyres', tiers: 1, pct: [0.05], hub: 'H4', minLevel: 3, vehicles: MURRAM_CLASSES, drop: 23,
      effect: 'While fitted: gives back 12% on murram and 15% on a wet road' },
    hoot: { id: 'hoot', sec: 'perf', kind: 'kit', slot: 'hoot', name: 'Hooter style', drop: 19, kits: ['hoot1', 'hoot2'],
      effect: 'Changes the sound of the horn and nothing else. Obeys the low volume setting' },
    sound: { id: 'sound', sec: 'comfort', kind: 'tier', name: 'Sound system', tiers: 4, pct: [0.025, 0.04, 0.065, 0.10], hub: 'H1', drop: 19,
      effect: 'Combo window +0.4 s per tier', install: ['sndS', 'sndM', 'sndL', 'sndXL'] },
    susp: { id: 'susp', sec: 'comfort', kind: 'tier', name: 'Suspension', tiers: 2, pct: [0.025, 0.045], hub: 'H3', drop: 28,
      effect: 'Ruts after a pothole on murram -15% per tier. Grace after a hit +0.1 s per tier, never above 2.0 s' },
    seats: { id: 'seats', sec: 'comfort', kind: 'tier', name: 'Seats and cabin', tiers: 3, pct: [0.02, 0.035, 0.06], hub: 'H3', drop: 28,
      effect: 'Trip bonus +2% per tier, shared +6% cap. No paying seat is added' },
    trim: { id: 'trim', sec: 'comfort', kind: 'kit', slot: 'trim', name: 'Interior trim', drop: 28, kits: ['trim1', 'trim2', 'trim3'],
      effect: 'A cared for cabin. No seat added or removed' },
    extras: { id: 'extras', sec: 'comfort', kind: 'extras', name: 'Passenger extras', tiers: 2, drop: 28,
      effect: 'For Respect and a cared for cabin. No road effect' },
    /* revision 8.3: Headlights open night, dawn and dusk trips for every vehicle. KSh 200 is a GUESS. No Respect, no
       level or rain gate, no fare effect (0% under option B), no lamp factor: the beam is presentation only. */
    headlights: { id: 'headlights', sec: 'lights', kind: 'unlock', name: 'Headlights', price: 200, hub: 'H1', drop: 25, flag: 'headlights',
      effect: 'Opens night, dawn and dusk trips for every vehicle. No fare bonus' },
    lamps: { id: 'lamps', sec: 'lights', kind: 'tier', name: 'Night lights', tiers: 3, pct: [0.02, 0.035, 0.06], hub: 'H2', drop: 27, needUnlock: 'headlights',
      effect: 'Lamp factor x0.96, x0.92, x0.88: night and fog cost less view and pace' }
  };
  D.SECTIONS = [{ id: 'perf', name: 'Performance', items: ['nitro', 'ovl', 'horn', 'steer', 'body', 'engine', 'brakes', 'tyreM', 'tyreW', 'tyreA', 'hoot'] },
    { id: 'comfort', name: 'Comfort and capacity', items: ['sound', 'susp', 'seats', 'trim', 'extras'] },
    { id: 'lights', name: 'Night lights', items: ['headlights', 'lamps'] }];
  /* the existing five keep their 4.1 keys in vehicles[id].up; the rest are revision 7 keys, plus extras (revision 8) */
  D.UP_KEYS = ['nitro', 'ovl', 'horn', 'sound', 'steer', 'body', 'engine', 'brakes', 'tyreM', 'tyreW', 'tyreA', 'susp', 'seats', 'lamps', 'extras'];
  D.GARAGE = { engine: { pace: 0.015 }, brakes: { zoneCut: 0.2 }, tyre: { m: { rec: [0.20, 0.35], road: 0.99 }, w: { rec: [0.25, 0.45] }, a: { m: 0.12, w: 0.15 } },
    susp: { rut: 0.15, grace: 0.1, graceMax: 2.0 }, lamps: { cut: 0.04 } };

  /* Revision 8 pimping kits (REV8-RESPECT 3, 4, 5.2, 5.3, 8). pts = Respect for owning it on that class (a class with no
     entry is "not sold"). needKit = the kit below it first; needRespect = the whole meter. later = shown, never sold in
     this build (phase 10 and later). slot = the fit key it is equipped in (deck is the revision 7 sound install slot).
     Phase 7: the Melody horn (hoot2) is on sale for the 14-seater van: 2.0% of its price, +2 Respect, needs the Two-tone
     hooter on that vehicle and Respect 450 on the whole meter. It ships with drop 19, not drop 33 (BUILD-PLAN.md). */
  D.KITS = {
    sndS: { id: 'sndS', slot: 'deck', size: 'S', name: 'Door speakers', pct: 0.015, hub: 'H2', pts: { tuk: 2, car: 2, mpv: 2, van: 3 } },
    sndM: { id: 'sndM', slot: 'deck', size: 'M', name: 'Boot box and amp', pct: 0.025, needKit: 'sndS', needRespect: 150, pts: { car: 3, mpv: 3, van: 4 }, only: 'Taxi and bigger only' },
    sndL: { id: 'sndL', slot: 'deck', size: 'L', name: 'Speaker stack', pct: 0.04, hub: 'H4', needStage: 3, pts: { van: 6 }, only: '14-seater van and bigger only', later: true },
    sndXL: { id: 'sndXL', slot: 'deck', size: 'XL', name: 'Club wall', pct: 0.06, needKit: 'sndL', needStage: 4, needRespect: 800, pts: {}, only: 'Minibus and bus only', later: true },
    hoot1: { id: 'hoot1', slot: 'hoot', size: '1', name: 'Two-tone hooter', pct: 0.01, hub: 'H2', pts: { car: 1, mpv: 1, van: 2 }, only: 'Taxi and bigger only. The tuk tuk keeps its plain hoot' },
    hoot2: { id: 'hoot2', slot: 'hoot', size: '2', name: 'Melody horn', pct: 0.02, needKit: 'hoot1', needRespect: 450, pts: { van: 2 }, only: '14-seater van and bigger only' },
    trim1: { id: 'trim1', slot: 'trim', size: '1', name: 'Seat covers', pct: 0.015, hub: 'H3', pts: { tuk: 1, car: 2, mpv: 2, van: 2 } },
    trim2: { id: 'trim2', slot: 'trim', size: '2', name: 'Custom upholstery', pct: 0.025, needKit: 'trim1', needRespect: 150, pts: { mpv: 2, van: 3 }, only: '7-seater MPV and bigger only' },
    trim3: { id: 'trim3', slot: 'trim', size: '3', name: 'VIP trim', pct: 0.04, needKit: 'trim2', needStage: 4, needRespect: 800, pts: {}, only: 'Minibus and bus only', later: true },
    ext1: { id: 'ext1', tier: 1, size: '1', name: 'Charging ports', pct: 0.015, hub: 'H3', pts: { mpv: 1, van: 2 }, only: '7-seater MPV and bigger only' },
    ext2: { id: 'ext2', tier: 2, size: '2', name: 'Onboard Wi-Fi', pct: 0.03, needRespect: 450, pts: {}, only: 'Minibus and bus only', later: true }
  };
  D.KIT_IDS = ['sndS', 'sndM', 'hoot1', 'hoot2', 'trim1', 'trim2'];     /* the kits this build sells as owned looks */
  D.EXTRAS = ['ext1', 'ext2'];                                  /* passenger extras, bought tiers in up.extras */
  D.FIT_KEYS = ['tyre', 'rims', 'livery', 'art', 'glow', 'deck', 'hoot', 'trim'];
  D.kitSold = function (kid, vid) { var k = D.KITS[kid]; return !!k && Object.prototype.hasOwnProperty.call(k.pts, vid); };
  /* Revision 8.4 Respect gates (REV8-4-RESPECT 5.1, 5.3 to 5.6; DECISIONS items 4 and 5). A gameplay part tier needs the
     higher of its hub floor (where it is sold) and its tier step, on the whole meter. Overlap keeps its own four numbers,
     Headlights is Mgeni (0). A kit or extras tier keeps its number (150 / 450 / 800); one with no number takes its hub
     floor. Checked, never spent. Routes and vehicles keep needRespect (their gate value caps pimping at 10%). */
  D.HUB_FLOOR = { H1: 0, H2: 50, H3: 150, H4: 300 };
  D.TIER_STEP = [0, 50, 150, 300];
  D.partGate = function (pid, tier) {
    var p = D.PARTS[pid];
    if (!p || !(tier >= 1)) return 0;
    if (p.kind === 'unlock') return 0;
    if (p.kind === 'extras') return D.EXTRAS[tier - 1] ? D.kitGate(D.EXTRAS[tier - 1]) : 0;
    if (p.kind !== 'tier' && p.kind !== 'tyre') return 0;
    if (p.needRespect) return p.needRespect[Math.min(tier, p.needRespect.length) - 1];
    var floor = D.HUB_FLOOR[p.hub] || 0, step = D.TIER_STEP[Math.min(tier, D.TIER_STEP.length) - 1];
    return Math.max(floor, step);
  };
  D.kitGate = function (kid) {
    var k = D.KITS[kid];
    if (!k) return 0;
    return k.needRespect || (k.hub ? D.HUB_FLOOR[k.hub] || 0 : 0);
  };
  /* Phase 7 (revision 8, sections 7 and 10). How a kit is previewed before any purchase: 'cabin' = drawn in the cabin
     view of the vehicle, 'sound' = no art, the sound plays once. A kit with no entry has no preview art in this build
     (the kits still marked later). The preview is presentation only: it never enters the run config or the save. */
  D.KIT_VIEW = { sndS: 'cabin', sndM: 'cabin', trim1: 'cabin', trim2: 'cabin', ext1: 'cabin', hoot1: 'sound', hoot2: 'sound' };
  /* The two settings of revision 8 (closed 3:54 PM EAT, 11 November 2026: loud sound, melody horns and decorative lights
     stay flavour, with volume and flash settings). Stored in settings since phase 5; phase 7 adds the control. Low volume:
     every hooter style and sound kit sound plays at LOW_VOLUME of its level, from the first tier. Reduced flash: any kit
     blink is steady. Neither changes a fare, a gate, the run config or the event log. The level is a GUESS. */
  D.LOW_VOLUME = 0.5;
  D.SETTINGS = [
    { key: 'lowVolumeStyle', name: 'Low volume kits', help: 'Hooter styles and sound kits play at half volume. The plain horn and the music are not changed' },
    { key: 'reducedFlash', name: 'Reduced flash', help: 'Kit lights and preview highlights stay steady. Nothing blinks' }
  ];
  /* pimping Respect of one vehicle entry of the save: owned kits plus extras tiers, for that class */
  D.pimpOf = function (vid, ve) {
    var n = 0, i;
    if (!ve) return 0;
    var looks = ve.looks || [];
    for (i = 0; i < D.KIT_IDS.length; i++) if (looks.indexOf(D.KIT_IDS[i]) >= 0 && D.kitSold(D.KIT_IDS[i], vid)) n += D.KITS[D.KIT_IDS[i]].pts[vid];
    var ex = (ve.up && ve.up.extras) || 0;
    for (i = 0; i < Math.min(ex, D.EXTRAS.length); i++) if (D.kitSold(D.EXTRAS[i], vid)) n += D.KITS[D.EXTRAS[i]].pts[vid];
    return n;
  };
  /* Option B (closed 3:54 PM EAT, 11 November 2026): trip bonus factor = min(6%, seats-and-cabin % + Respect %), in basis
     points. Respect term = 5 bp per pimping point on the vehicle driven, capped at 400 bp. The term is always computed
     and shown; the applied share is what is left under the cap. */
  D.tripBonusBp = function (seatsTier, pimp) {
    var X = D.RESPECT, seats = X.seatsBp * (seatsTier || 0), term = Math.min(X.termCapBp, X.bpPerPoint * (pimp || 0));
    var total = Math.min(X.capBp, seats + term);
    return { seats: seats, term: term, applied: Math.max(0, total - seats), total: total, room: Math.max(0, X.capBp - seats) };
  };

  /* ---------- 4.2 crew skills, global ---------- */
  D.CREW = {
    makanga: { id: 'makanga', name: 'Makanga hustle', costs: [3000, 12000, 50000, 180000, 500000], effect: 'All stage fares +5% per level' },
    rada: { id: 'rada', name: 'Dere reflexes', costs: [2000, 15000, 80000], effect: 'Rada (near miss) pay +50% per level' },
    stage: { id: 'stage', name: 'Stage connections', costs: [4000, 15000, 60000, 200000, 500000], effect: 'Trip bonus +10% per level' }
  };
  D.CREW_ORDER = ['makanga', 'rada', 'stage'];

  /* ---------- 5.9 rain mud and 5.11 wet tarmac, time of day, night, fog (revision 6, 7.2) ---------- */
  D.RAIN = { tuk: { speed: 0.92, lane: 0.92, rut: 0.5 }, car: { speed: 0.84, lane: 0.86, rut: 1.0 }, mpv: { speed: 0.78, lane: 0.82, rut: 1.4 },
    van: { speed: 0.68, lane: 0.72, rut: 2.1 } };
  D.RAIN_POT = 1.15;
  D.RAIN_RULE = { chance: 0.20, firstRoute: 'h1b', stream: 0x7a1d3c55 };
  D.WET = { speed: { tuk: 0.97, car: 0.96, mpv: 0.95, van: 0.94 }, lane: { tuk: 0.96, car: 0.95, mpv: 0.94, van: 0.93 }, zone: 1.25 };
  /* fog only on the marked hill run segments in this build (x67 and x68 are phase 8) */
  D.FOG = { stream: 0x1b873593, chance: 0.20, reveal: 0.75, pace: 0.90, segs: { h2b: '0111' } };
  D.STACK = { paceFloor: 0.80, revealFloor: 0.75 };
  function band(id, name, from, to, light, p) { return { id: id, name: name, from: from, to: to, light: light, p: p }; }
  D.TOD = {
    stream: 0x3c6ef372, sunrise: '06:30', sunset: '18:40', dayFirst: { route: 'h1a', runs: 3 },
    bands: [band('predawn', 'Before dawn', '05:00', '06:10', 'night', 0.04), band('dawn', 'Dawn', '06:10', '06:50', 'dawn', 0.08),
      band('day', 'Day', '06:50', '18:20', 'day', 0.60), band('dusk', 'Dusk', '18:20', '19:00', 'dusk', 0.10),
      band('evening', 'Evening', '19:00', '23:00', 'night', 0.16), band('late', 'Late night', '23:00', '05:00', 'night', 0.02)],
    /* revision 7.2 (Q38): the play lighting clock of rural and country routes, a play choice and not astronomy */
    rural: { areas: ['rural', 'country'], sunrise: '06:15', sunset: '18:55',
      bands: [band('predawn', 'Before dawn', '05:00', '05:55', 'night', 0.04), band('dawn', 'Dawn', '05:55', '06:35', 'dawn', 0.08),
        band('day', 'Day', '06:35', '18:35', 'day', 0.60), band('dusk', 'Dusk', '18:35', '19:15', 'dusk', 0.10),
        band('evening', 'Evening', '19:15', '23:00', 'night', 0.16), band('late', 'Late night', '23:00', '05:00', 'night', 0.02)] }
  };
  D.LIGHT_RAMP = { day: [0, 0], night: [1, 1], dusk: [0, 1], dawn: [1, 0] };
  D.NIGHT = {
    area: { rural: { reveal: 0.785, pace: 0.90 }, country: { reveal: 0.785, pace: 0.90 }, trunk: { reveal: 0.75, pace: 0.92 },
      town: { reveal: 0.85, pace: 0.95 }, city: { reveal: 0.90, pace: 0.97 }, cbd: { reveal: 1.00, pace: 0.98 } },
    lamp: { tuk: 1.3, car: 1.1, mpv: 1.0, van: 1.0 },
    premium: { day: 1.00, dawn: 1.03, dusk: 1.03, night: 1.06 },
    cycleMult: 0.5, noEnc: ['school', 'market']
  };
  D.fareFactor = function (tod) { return D.NIGHT.premium[tod] || 1; };
  D.clockOf = function (r) { return r && D.TOD.rural.areas.indexOf(D.areaOf(r)) >= 0 ? D.TOD.rural : D.TOD; };
  /* lamp factor with the night lights tier: stock is exactly the class value */
  D.lampFactor = function (v, up) { var t = (up && up.lamps) || 0; return t ? D.NIGHT.lamp[v.id] * (1 - D.GARAGE.lamps.cut * t) : D.NIGHT.lamp[v.id]; };
  D.nightLoss = function (r, v, up) { var a = D.NIGHT.area[D.areaOf(r)], k = D.lampFactor(v, up); return { pace: (1 - a.pace) * k, reveal: (1 - a.reveal) * k }; };
  D.fogLoss = function (v, up) { var k = D.lampFactor(v, up); return { pace: (1 - D.FOG.pace) * k, reveal: (1 - D.FOG.reveal) * k }; };
  /* the fitted compound: fit.tyre = 'm' | 'w' | 'a' with the owned tier of that compound; never one that is not owned */
  D.tyreOf = function (up, fit) {
    var T = D.GARAGE.tyre, f = fit && fit.tyre;
    up = up || {};
    if (f === 'm' && up.tyreM) return { m: T.m.rec[up.tyreM - 1], w: 0, road: T.m.road, fit: 'm' };
    if (f === 'w' && up.tyreW) return { m: 0, w: T.w.rec[up.tyreW - 1], road: 1, fit: 'w' };
    if (f === 'a' && up.tyreA) return { m: T.a.m, w: T.a.w, road: 1, fit: 'a' };
    return { m: 0, w: 0, road: 1, fit: '' };
  };
  /* one seeded roll in [0, 1) on a named stream, salted by the route (the planning harness's roll) */
  D.roll = function (seed, stream, salt) { return MR.mulberry32(((seed >>> 0) ^ stream ^ (salt >>> 0)) >>> 0)(); };
  function mins(hhmm) { return parseInt(hhmm.slice(0, 2), 10) * 60 + parseInt(hhmm.slice(3), 10); }
  function hhmm(m) { m = ((Math.round(m) % 1440) + 1440) % 1440; var h = Math.floor(m / 60), x = m % 60; return (h < 10 ? '0' : '') + h + ':' + (x < 10 ? '0' : '') + x; }
  /* The conditions of one trip, from the trip seed and the save state, each on its own stream (5.9, 5.11):
       st = { runs (this route's run counter), firstRain (flag), licensed, h1bRuns (market run run counter) }
     Time of day: the first 3 village-loop trips are day trips; otherwise one roll picks the departure band (the same
     shares on both clocks) and the departure time inside it. Rain: never before the first rain trip, which is scripted
     (fresh save: the first market-run trip after its licence; a save that has already driven the market run: the next
     murram trip); after it, 20% of trips on every route. Fog: 20% on the hill run, marked segments only.
     Phase 6 (revision 8.3): st.dayOnly (the save has no Headlights and the trip is not a preview). The rolls are made
     exactly as before; if the rolled band is not day it is replaced, after the roll, by that clock's day band, with the
     day-first departure formula on the same u and the day fare factor. No extra roll, no skipped seed. Only then does the
     result carry gated (the override fired) and natural (the id of the band the roll gave), for tests; they are never
     shown. With st.dayOnly absent or false the result is exactly the phase 5 one. */
  D.conditions = function (routeId, seed, st) {
    var r = D.ROUTES[routeId];
    st = st || {};
    var salt = D.routeSalt(r.id), clock = D.clockOf(r), u = D.roll(seed, D.TOD.stream, salt), b = clock.bands[2], acc = 0, i;
    var dayFirst = r.id === D.TOD.dayFirst.route && (st.runs || 0) < D.TOD.dayFirst.runs;
    if (!dayFirst) { for (i = 0; i < clock.bands.length; i++) { if (u < acc + clock.bands[i].p) { b = clock.bands[i]; break; } acc += clock.bands[i].p; } }
    var natural = b, gated = !!st.dayOnly && b.light !== 'day';
    if (gated) b = clock.bands[2];
    var a = mins(b.from), z = mins(b.to); if (z <= a) z += 1440;
    var within = dayFirst || gated ? 0.25 + 0.5 * u : Math.min(0.999, Math.max(0, (u - acc) / b.p));
    var depart = hhmm(a + Math.floor((z - a) * within));
    var murram = r.surf.indexOf('m') >= 0, scripted = false, rain = false;
    if (!st.firstRain) scripted = murram && ((r.id === D.RAIN_RULE.firstRoute && !!st.licensed) || (st.h1bRuns || 0) >= 1);
    if (scripted) rain = true;
    else if (st.firstRain) rain = D.roll(seed, D.RAIN_RULE.stream, salt) < D.RAIN_RULE.chance;
    var fog = !!D.FOG.segs[r.id] && D.roll(seed, D.FOG.stream, salt) < D.FOG.chance;
    var out = { light: b.light, band: b.id, bandName: b.name, depart: depart, clock: clock === D.TOD.rural ? 'rural' : 'town', dayFirst: dayFirst,
      rain: rain, scripted: scripted, mud: rain && murram, wet: rain && /[th]/.test(r.surf), fog: fog, fare: D.fareFactor(b.light) };
    if (st.dayOnly) { out.gated = gated; out.natural = natural.id; }
    return out;
  };
})();
