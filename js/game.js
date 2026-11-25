/* Matatu Rush: deterministic fixed-step simulation.
   Units: 1 unit = one lane width. d = distance ahead of the player (negative = behind).
   All gameplay randomness uses the seeded rng. No rendering or DOM in this file. */
(function () {
  'use strict';
  var MR = window.MR;
  var clamp = MR.clamp;

  var C = MR.CONST = {
    STEP: 1 / 120,
    LANES: MR.LANES,
    SPAWN_D: 14,
    ZONE_LEN: 150,
    NITRO_TIME: 2.6,
    COMBO_TIME: 5.5,
    MAX_HEALTH: 3,
    START_SPEED: 5.5,
    MAX_SPEED: 12.5,
    SPEED_RAMP: 0.006,
    LANE_RATE: 9,
    P_HALF_W: 0.3,
    P_LEN: 1.5,
    BASE_FARE: 50,
    ASKARI_FINE: 100,
    ZONES: ['TOM MBOYA ST', 'MOI AVENUE', 'NGONG ROAD', 'THIKA ROAD', 'WAIYAKI WAY', 'MOMBASA ROAD', 'EXPRESSWAY']
  };
  var BEST_KEY = 'matatuRush.best';

  /* ---------- run config (phase 1: every number the plan varies, defaults = v1.0.0) ----------
     g.start(seed, autopilot, config). The config is plain data, merged over these defaults, validated, deep-copied
     and frozen BEFORE the run starts, and it is the only new input to the sim. A missing or empty config gives
     exactly v1.0.0 (tests/sim-golden.cjs). Every hook below is off or neutral by default:
       trip:        tripLen 0 (endless), endReason off (not in the log), fundiStop off, catchAt 0 (no inspection)
       revision 5:  mixCycle and mixCar 0 (cyclist and private car kinds of the boda entity), zones [] (yield zones),
                    surface null with surfaceRain null and rain false (per-segment table, read by segment index)
       revision 6:  fareFactor 1, night [0, 0] (night level at trip start and end), per-segment wet, fogPace,
                    fogReveal and heat 1 (none), revealDay 14 (today's spawn distance)
       revision 8.1: lanes null (four lanes everywhere, the Classic road) and laneDensity all 1. A lane table gives the
                    lane count by distance (rural Career roads: 3 lanes with signposted 2-lane pinches). A table of 4s
                    with no pinch is exactly the same run as null.
     Callers build the per-trip rolls (inspection, encounters, rain, time of day) from the seed on their own streams
     and pass the results in; the sim never reads a clock, the save or Math.random. */
  var SEGMENT_DEFAULTS = { speed: 1, lane: 1, pot: 1, rut: 0, wet: 1, wetZone: 1, fogPace: 1, fogReveal: 1, heat: 1 };
  /* allowed range of each segment field: a share below 1 is a loss; fogReveal can never lengthen the day distance */
  var SEGMENT_RANGE = { speed: [0.05, 3], lane: [0.05, 3], pot: [0, 5], rut: [0, 60], wet: [0.05, 1.5], wetZone: [1, 10],
    fogPace: [0.05, 1], fogReveal: [0.05, 1], heat: [0.05, 1.5] };
  var ZONE_DEFAULTS = { at: 0, slow: 1, secs: 0, kind: '' };
  /* allowed range of every number in the config (dotted path), checked after the merge */
  var RANGES = {
    startSpeed: [0.1, 100], maxSpeed: [0.1, 100], speedRamp: [0, 1], laneRate: [0.1, 100],
    spawnD: [4, 40], zoneLen: [1, 1e6], levelBias: [-10, 20],
    'weights.stage': [0, 20], 'weights.pothole': [0, 20], 'weights.boda': [0, 20], 'weights.askari': [0, 20],
    maxHealth: [1, 9], grace: [0, 10], pHalfW: [0.05, 1.5], pLen: [0.2, 6],
    baseFare: [0, 1e6], fareFactor: [0, 10], nearPay: [0, 1e6], askariFine: [0, 1e7], comboCap: [1, 99], comboTime: [0.1, 60],
    nitroTime: [0, 30], nitroMult: [1, 5], hornFill: [0, 1], hornPassive: [0, 1], hornRange: [0, 40],
    tripLen: [0, 1e7], catchAt: [0, 1e7],
    mixCycle: [0, 1], mixCar: [0, 1],
    'npc.cycle.vMin': [0, 20], 'npc.cycle.vRange': [0, 20], 'npc.cycle.halfW': [0.05, 1.5], 'npc.cycle.len': [0.2, 6],
    'npc.car.vMin': [0, 20], 'npc.car.vRange': [0, 20], 'npc.car.halfW': [0.05, 1.5], 'npc.car.len': [0.2, 6],
    vruHold: [0, 60], vruHoldSpeed: [0, 1], rutSpeed: [0.05, 1],
    'nightLoss.pace': [0, 1], 'nightLoss.reveal': [0, 1], 'floors.pace': [0.01, 1], 'floors.reveal': [0.01, 1],
    revealDay: [0.1, 100], apLapse: [0, 1], apLapseDur: [0, 10],
    'laneDensity.hazard.l2': [0, 1], 'laneDensity.hazard.l3': [0, 1], 'laneDensity.stage.l2': [0, 1], 'laneDensity.stage.l3': [0, 1],
    'laneDensity.traffic.l2': [0, 1], 'laneDensity.traffic.l3': [0, 1], 'laneDensity.askBoost': [0, 5]
  };
  /* revision 8.1 lane table (REV8-1-LANES 3 and 4.1). count: lanes per zoneLen segment (2, 3 or 4; one count for the
     whole trip, the last entry holds beyond the table). pinches: [taperStart, widenAt] pairs in trip units; the
     right-hand edge lane ends at taperStart + taper and comes back at widenAt. warn: the sign stands this far before
     the taper. runoff: the hatched verge after the taper where the safe lane stays pinned to the merge lane. */
  var LANE_KEYS = { count: 1, pinches: 1, warn: 1, taper: 1, runoff: 1 };
  var LANE_WARN_MIN = 30, LANE_WARN_SECS = 3.0, ZONE_NITRO_BOUND = 1.65, LANE_PAD = 1.5;
  var RUN_DEFAULTS = {
    /* pace and handling */
    startSpeed: C.START_SPEED, maxSpeed: C.MAX_SPEED, speedRamp: C.SPEED_RAMP, laneRate: C.LANE_RATE,
    /* road and spawner */
    spawnD: C.SPAWN_D, zoneLen: C.ZONE_LEN, levelBias: 0,
    weights: { stage: 1, pothole: 1, boda: 1, askari: 1 },
    /* the player's vehicle */
    maxHealth: C.MAX_HEALTH, grace: 1.5, pHalfW: C.P_HALF_W, pLen: C.P_LEN,
    /* money: baseFare and nearPay are clear-day values, fareFactor is applied once at start and rounded */
    baseFare: C.BASE_FARE, fareFactor: 1, nearPay: 25, askariFine: C.ASKARI_FINE, comboCap: 9, comboTime: C.COMBO_TIME,
    /* horn and nitro */
    nitroOn: true, nitroTime: C.NITRO_TIME, nitroMult: 1.65, hornFill: 0.34, hornPassive: 0.025, hornRange: 9,
    /* trip hooks */
    tripLen: 0, endReason: false, fundiStop: false, catchAt: 0, recordBest: true,
    /* revision 5: traffic mix on the boda entity, contact hold, yield zones */
    mixCycle: 0, mixCar: 0,
    npc: { cycle: { vMin: 1.1, vRange: 0.5, halfW: 0.2, len: 1.0 }, car: { vMin: 3.4, vRange: 1.0, halfW: 0.3, len: 1.5 } },
    vruHold: 0, vruHoldSpeed: 0.3,
    zones: [],
    /* road surfaces: one entry per zoneLen segment, the last entry holds beyond the table */
    surface: null, surfaceRain: null, rain: false, rutSpeed: 0.6,
    /* revision 6: night level, losses at full night, stacking floors, day reveal distance */
    night: [0, 0], nightLoss: { pace: 0, reveal: 0 }, floors: { pace: 0.8, reveal: 0.75 }, revealDay: C.SPAWN_D,
    /* autopilot as a model of a less sharp player (simulation only, own random stream) */
    apLapse: 0, apLapseDur: 0.45,
    /* revision 8.1: the lane table (null = four lanes) and the per-lane spawn density of REV8-1-LANES 6. l3 and l2 are
       the factors on rows that are 3 and 2 lanes wide; a 4-lane row never reads them. askBoost is the checkpoint
       weight factor on 3-lane rows (the share of the trip where a checkpoint may stand, and the x1.15). */
    lanes: null,
    laneDensity: { hazard: { l2: 1, l3: 1 }, stage: { l2: 1, l3: 1 }, traffic: { l2: 1, l3: 1 }, askBoost: 1 },
    /* revision 8.2: overlap (REV8-2-NITRO-OVERLAP 4 to 8 and 11). null = no overlap, the default; see OV_DEFAULTS. */
    overlap: null
  };
  /* Revision 8.2 overlap table. dur: burst seconds on the strip; charges per trip; cool: seconds between charges;
     warn: the scheduled warning before the glide; grace after settling; look: the lookahead in seconds at the current pace;
     ext: the cap on the extension in lane O; spare: the margin before a deadline row; ease: the pocket stop; hold: the
     static-blocker wait in the pocket (all from section 11). merge: the detection distance in units for the static
     deadline rows (a narrowing sign, the start of a divided road), 14 units (6.2); the spec names the key and gives no
     range, so this is its reading here. divided: the indexes of the zoneLen segments tagged h (median barrier, no lane O).
     blocked: derived here from divided and the lane table, never taken from the caller. */
  var OV_DEFAULTS = { dur: 2.0, charges: 1, cool: 0, warn: 1.2, grace: 0.7, merge: 14, look: 1.5, ext: 2.0, spare: 0.1, ease: 0.2, hold: 1.0,
    divided: [], blocked: [] };
  var OV_RANGES = { dur: [0.5, 10], charges: [0, 5], cool: [0, 120], warn: [0.5, 3], grace: [0, 2], merge: [4, 40], look: [0.5, 3], ext: [0, 5],
    spare: [0, 0.5], ease: [0.1, 1], hold: [0, 5] };
  /* a burst cannot start, and a running one ends, within 40 units of the terminus (4.5); a yield zone's warning shows
     26 units before it (js/main.js WARN_AHEAD, the same number) */
  var OV_TERMINUS = 40, OV_ZONE_WARN = 26;
  /* playtest fixes 1 to 3 (fix 2, AC-7 and AC-9): a burst that a safety pull-in ends within OV_REFUND s of its start gives
     its charge back with no cooldown; a pocket hold never lasts more than OV_HOLD_CAP s. After the cap the vehicle glides,
     still untouchable and with the world pace held, into the nearest legal lane the boom leaves free whose only blocker
     is a cyclist ahead (none alongside, none closer than OV_CAP_GAP units bumper to bumper, any one behind at least
     OV_BEHIND_GAP back and no faster than the one followed), then follows that cyclist at its pace until the player steers
     out or the cyclist leaves the lane. While no lane passes that test (a cyclist alongside), the vehicle is not left
     standing: it creeps on in lane O at OV_CREEP units/s (never closer to the deadline row than the spare seconds plus one
     unit) so the cyclist drops behind. Fixed numbers, no g.rng draw. */
  var OV_REFUND = 0.5, OV_HOLD_CAP = 2.2, OV_CAP_GAP = 0.6, OV_FOLLOW_GAP = 0.6, OV_BEHIND_GAP = 1.5, OV_CREEP = 4.0;
  MR.OVERLAP = { TERMINUS: OV_TERMINUS, ZONE_WARN: OV_ZONE_WARN, REFUND: OV_REFUND, HOLD_CAP: OV_HOLD_CAP };

  function deepFreeze(o) {
    if (o && typeof o === 'object' && !Object.isFrozen(o)) {
      Object.freeze(o);
      for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) deepFreeze(o[k]);
    }
    return o;
  }
  function cfgError(path, why) { throw new Error('Matatu Rush run config: ' + path + ' ' + why); }
  function isPlain(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function num(v, path, lo, hi) {
    if (typeof v !== 'number' || !isFinite(v)) cfgError(path, 'must be a finite number');
    if ((lo !== undefined && v < lo) || (hi !== undefined && v > hi)) cfgError(path, 'must be between ' + lo + ' and ' + hi);
    return v;
  }
  /* merge `src` over the default `def`, by the shape of the default: unknown keys and wrong types are errors */
  function mergeShape(def, src, path) {
    if (src === undefined) return JSON.parse(JSON.stringify(def));
    if (!isPlain(src)) cfgError(path, 'must be an object');
    var out = {}, k;
    for (k in src) if (Object.prototype.hasOwnProperty.call(src, k) && !Object.prototype.hasOwnProperty.call(def, k)) cfgError(path + '.' + k, 'is not a known setting');
    for (k in def) {
      var d = def[k], v = src[k];
      if (v === undefined) { out[k] = JSON.parse(JSON.stringify(d)); continue; }
      if (typeof d === 'number') out[k] = num(v, path + '.' + k);
      else if (typeof d === 'boolean') { if (typeof v !== 'boolean') cfgError(path + '.' + k, 'must be true or false'); out[k] = v; }
      else if (typeof d === 'string') { if (typeof v !== 'string') cfgError(path + '.' + k, 'must be a string'); out[k] = v; }
      else if (isPlain(d)) out[k] = mergeShape(d, v, path + '.' + k);
      else out[k] = v; /* arrays and nullable tables are checked by buildRunConfig */
    }
    return out;
  }
  function segTable(t, path) {
    if (t === null) return null;
    if (!Array.isArray(t) || t.length === 0) cfgError(path, 'must be null or a non-empty array of segments');
    var out = [];
    for (var i = 0; i < t.length; i++) {
      var s = mergeShape(SEGMENT_DEFAULTS, t[i], path + '[' + i + ']');
      for (var k in s) num(s[k], path + '[' + i + '].' + k, SEGMENT_RANGE[k][0], SEGMENT_RANGE[k][1]);
      out.push(s);
    }
    return out;
  }

  /* the active surface table of a config (built or still partial), and the largest value of one of its fields */
  function tableOf(c) { return (c.rain && c.surfaceRain) ? c.surfaceRain : c.surface; }
  function tableMax(c, field) {
    var t = tableOf(c), m = 1;
    if (t) for (var i = 0; i < t.length; i++) if (typeof t[i][field] === 'number' && t[i][field] > m) m = t[i][field];
    return m;
  }
  /* the top pace a vehicle can hold on this config without nitro, in units per second */
  function topPace(c) { return (typeof c.maxSpeed === 'number' ? c.maxSpeed : RUN_DEFAULTS.maxSpeed) * tableMax(c, 'speed'); }
  /* REV8-1-LANES 4.2 rule 5: a safe upper bound on the length of a yield zone, in units: its seconds, times the
     wet-weather zone multiplier, times its slow factor, times the top pace, times the strongest nitro (1.65). */
  MR.zoneReach = function (c, z) {
    return (z.secs || 0) * tableMax(c, 'wetZone') * (z.slow === undefined ? 1 : z.slow) * topPace(c) * ZONE_NITRO_BOUND;
  };
  /* The shortest warning distance this config allows for a pinch whose taper starts at p: 30 units, and 3.0 s at the top
     pace the vehicle can hold (without nitro) on the segments the warning stretch [p - warn, p] lies on. */
  function warnNeed(c, p, warn) {
    var t = tableOf(c), zl = typeof c.zoneLen === 'number' ? c.zoneLen : RUN_DEFAULTS.zoneLen, k = 0;
    var ms = typeof c.maxSpeed === 'number' ? c.maxSpeed : RUN_DEFAULTS.maxSpeed;
    if (!t) k = 1;
    else {
      var i0 = Math.max(0, Math.floor((p - warn) / zl)), i1 = Math.max(0, Math.floor(p / zl));
      for (var i = i0; i <= i1; i++) {
        var sg = t[Math.min(t.length - 1, i)], sp = typeof sg.speed === 'number' ? sg.speed : 1;
        if (sp > k) k = sp;
      }
    }
    return Math.max(LANE_WARN_MIN, LANE_WARN_SECS * ms * k);
  }
  /* the shortest warning distance that is legal for every pinch of a list ([[taperStart, widenAt], ...]) */
  MR.laneWarnMin = function (c, pinches) {
    var w = LANE_WARN_MIN;
    for (var it = 0; it < 6; it++) {
      var w2 = w;
      for (var i = 0; i < pinches.length; i++) w2 = Math.max(w2, warnNeed(c, pinches[i][0], w));
      if (w2 <= w) break;
      w = w2;
    }
    return w;
  };
  /* Move every yield zone whose whole interval [at, at + reach] overlaps a narrowing window (warning sign to widening)
     to 2 units past that widening, and repeat against the next narrowing. Pure and deterministic: no random draw, the
     same zones in give the same zones out. c is the config being built (lanes, surface tables, maxSpeed); the zones
     are returned as new objects in the same order. With no lane table or no pinch nothing moves. */
  MR.shiftZones = function (zones, c) {
    var LN = c && c.lanes, out = [], i, k;
    for (i = 0; i < zones.length; i++) { var o = {}; for (k in zones[i]) o[k] = zones[i][k]; out.push(o); }
    if (!LN || !LN.pinches || !LN.pinches.length) return out;
    for (i = 0; i < out.length; i++) {
      var z = out[i], ext = MR.zoneReach(c, z);
      for (var it = 0, moved = true; moved && it < 40; it++) {
        moved = false;
        for (k = 0; k < LN.pinches.length; k++) {
          var p = LN.pinches[k][0], q = LN.pinches[k][1];
          if (z.at < q && z.at + ext > p - LN.warn) { z.at = q + 2; moved = true; }
        }
      }
    }
    return out;
  };
  function laneTable(c, p) {
    var t = c.lanes, k, i;
    if (t === null) return null;
    if (!isPlain(t)) cfgError(p + 'lanes', 'must be null or a lane table');
    for (k in t) if (Object.prototype.hasOwnProperty.call(t, k) && !LANE_KEYS[k]) cfgError(p + 'lanes.' + k, 'is not a known setting');
    if (!Array.isArray(t.count) || t.count.length === 0) cfgError(p + 'lanes.count', 'must be a non-empty array of lane counts');
    var count = [];
    for (i = 0; i < t.count.length; i++) {
      var n = t.count[i];
      if (n !== 2 && n !== 3 && n !== 4) cfgError(p + 'lanes.count[' + i + ']', 'must be 2, 3 or 4');
      if (n !== t.count[0]) cfgError(p + 'lanes.count[' + i + ']', 'must equal the first count: the lane count changes only at a signposted pinch');
      count.push(n);
    }
    var warn = num(t.warn === undefined ? LANE_WARN_MIN : t.warn, p + 'lanes.warn', LANE_WARN_MIN, 1000);
    var taper = num(t.taper === undefined ? 14 : t.taper, p + 'lanes.taper', 1, 200);
    var runoff = num(t.runoff === undefined ? 14 : t.runoff, p + 'lanes.runoff', 0, 200);
    var src = t.pinches === undefined ? [] : t.pinches, pinches = [];
    if (!Array.isArray(src)) cfgError(p + 'lanes.pinches', 'must be an array of [taperStart, widenAt]');
    if (src.length) {
      if (count[0] < 3) cfgError(p + 'lanes.pinches', 'need a road of at least 3 lanes');
    }
    for (i = 0; i < src.length; i++) {
      var pp = p + 'lanes.pinches[' + i + ']';
      if (!Array.isArray(src[i]) || src[i].length !== 2) cfgError(pp, 'must be [taperStart, widenAt]');
      var a = num(src[i][0], pp + '[0]', 0, 1e7), b = num(src[i][1], pp + '[1]', 0, 1e7);
      if (a < warn) cfgError(pp, 'starts within the warning distance of the trip start');
      if (warn < warnNeed(c, a, warn) - 1e-9) cfgError(p + 'lanes.warn', 'must be at least ' + LANE_WARN_SECS + ' s at the top pace before pinch ' + i + ' (' + warnNeed(c, a, warn) + ' units)');
      if (b < a + taper + runoff) cfgError(pp, 'must stay narrow for at least the taper and the run-off');
      if (i > 0 && a - warn < pinches[i - 1][1]) cfgError(pp, 'overlaps the pinch before it, or is out of order');
      if (c.tripLen > 0 && b > c.tripLen) cfgError(pp, 'must widen before the terminus');
      pinches.push([a, b]);
    }
    return { count: count, pinches: pinches, warn: warn, taper: taper, runoff: runoff };
  }

  /* revision 8.2: validate the overlap table and derive its blocked stretches (divided segments and every narrowing
     window from its sign to its widening) from the config itself */
  function ovTable(c, p) {
    var t = c.overlap, k, i;
    if (t === null) return null;
    if (!isPlain(t)) cfgError(p + 'overlap', 'must be null or an overlap table');
    var o = mergeShape(OV_DEFAULTS, t, p + 'overlap');
    for (k in OV_RANGES) num(o[k], p + 'overlap.' + k, OV_RANGES[k][0], OV_RANGES[k][1]);
    if (o.charges % 1) cfgError(p + 'overlap.charges', 'must be a whole number');
    if (!Array.isArray(o.divided)) cfgError(p + 'overlap.divided', 'must be an array of segment indexes');
    var dv = [];
    for (i = 0; i < o.divided.length; i++) {
      var s = num(o.divided[i], p + 'overlap.divided[' + i + ']', 0, 1e5);
      if (s % 1) cfgError(p + 'overlap.divided[' + i + ']', 'must be a whole segment index');
      if (i > 0 && s <= dv[i - 1]) cfgError(p + 'overlap.divided', 'must be in increasing order');
      dv.push(s);
    }
    var bl = [];
    for (i = 0; i < dv.length; i++) {
      var a = dv[i] * c.zoneLen, b = a + c.zoneLen;
      if (bl.length && bl[bl.length - 1][2] === 'divided' && bl[bl.length - 1][1] === a) bl[bl.length - 1][1] = b;
      else bl.push([a, b, 'divided']);
    }
    if (c.lanes) for (i = 0; i < c.lanes.pinches.length; i++) bl.push([c.lanes.pinches[i][0] - c.lanes.warn, c.lanes.pinches[i][1], 'narrow']);
    bl.sort(function (x, y) { return x[0] - y[0]; });
    o.divided = dv; o.blocked = bl;
    return o;
  }

  /* Build a validated, deep-frozen run config. Undefined, null or {} gives the v1.0.0 defaults. */
  MR.buildRunConfig = function (partial) {
    if (partial === null) partial = undefined;
    var c = mergeShape(RUN_DEFAULTS, partial, 'config');
    var p = 'config.', key;
    for (key in RANGES) {
      var parts = key.split('.'), v = c;
      for (var pi = 0; pi < parts.length; pi++) v = v[parts[pi]];
      num(v, p + key, RANGES[key][0], RANGES[key][1]);
    }
    if (c.maxHealth % 1) cfgError(p + 'maxHealth', 'must be a whole number');
    if (c.mixCycle + c.mixCar >= 1) cfgError(p + 'mixCycle + mixCar', 'must be below 1');
    if (!Array.isArray(c.night) || c.night.length !== 2) cfgError(p + 'night', 'must be [startLevel, endLevel]');
    c.night = [num(c.night[0], p + 'night[0]', 0, 1), num(c.night[1], p + 'night[1]', 0, 1)];
    if (!Array.isArray(c.zones)) cfgError(p + 'zones', 'must be an array');
    var zs = [];
    for (var i = 0; i < c.zones.length; i++) {
      var z = mergeShape(ZONE_DEFAULTS, c.zones[i], p + 'zones[' + i + ']');
      num(z.at, p + 'zones[' + i + '].at', 0, 1e7); num(z.slow, p + 'zones[' + i + '].slow', 0, 1); num(z.secs, p + 'zones[' + i + '].secs', 0, 600);
      zs.push(z);
    }
    c.zones = zs;
    c.surface = segTable(c.surface, p + 'surface');
    c.surfaceRain = segTable(c.surfaceRain, p + 'surfaceRain');
    if (c.rain && !c.surfaceRain) cfgError(p + 'rain', 'needs a surfaceRain table');
    c.lanes = laneTable(c, p);
    /* a yield zone never overlaps a narrowing window, over the zone's whole interval (REV8-1-LANES 4.2 rule 5).
       The caller moves the zones with MR.shiftZones before the config is built; a config that still overlaps is refused. */
    if (c.lanes) for (i = 0; i < c.zones.length; i++) for (var li = 0; li < c.lanes.pinches.length; li++) {
      var lp = c.lanes.pinches[li];
      if (c.zones[i].at < lp[1] && c.zones[i].at + MR.zoneReach(c, c.zones[i]) > lp[0] - c.lanes.warn) cfgError(p + 'zones[' + i + ']', 'overlaps a narrowing window (use MR.shiftZones)');
    }
    c.overlap = ovTable(c, p);
    return deepFreeze(c);
  };
  MR.RUN_DEFAULTS = deepFreeze(JSON.parse(JSON.stringify(RUN_DEFAULTS)));
  var DEFAULT_CFG = MR.buildRunConfig();
  var NEUTRAL_SEG = deepFreeze(JSON.parse(JSON.stringify(SEGMENT_DEFAULTS)));

  function readBest() {
    var v = parseInt(MR.store.get(BEST_KEY, '0'), 10);
    return (isFinite(v) && v > 0) ? v : 0;
  }

  MR.createGame = function () {
    var g = {
      mode: 'title',
      best: readBest(),
      onEvent: null,
      log: [],
      seq: 0
    };
    var nextId = 1;
    var LN = null;
    var OV = null;    /* revision 8.2: the frozen overlap table of this run, or null */

    /* ---------- revision 8.1: lane count by distance (REV8-1-LANES 3 and 4.1) ----------
       Read from the frozen config only. Lanes are numbered 0 (left) to n - 1; a pinch removes the right-hand edge lane.
       laneBase: the count of the segment. lanesPhys: the lanes that exist at a distance (one fewer from the end of
       the taper to the widening). lanesSpawn: the lanes a new row or a rider may use (one fewer from the warning sign
       to the widening, so the ending lane gets nothing new). lanePin: the merge lane from the sign to the end of the
       run-off, else -1. With no lane table every one of these is the Classic constant and nothing below changes.
       A row places its potholes up to a quarter unit either side of its own distance and a second rider 1.3 units
       beyond it, so the spawn and pin stretches reach 1.5 units past each end (LANE_PAD): nothing new can stand in
       the ending lane anywhere from the sign to the widening, and no pothole can land in the merge lane just inside
       the sign (the pin also holds for half a unit past the end of the run-off, for the same reason). */
    function laneBase(pos) {
      return LN.count[Math.min(LN.count.length - 1, Math.max(0, Math.floor(pos / g.cfg.zoneLen)))];
    }
    function pinchIndex(pos, from, to) {
      /* from and to: 0 sign, 1 taper start, 2 taper end, 3 run-off end, 4 widening. True inside [from, to). */
      for (var i = 0; i < LN.pinches.length; i++) {
        var p = LN.pinches[i][0], q = LN.pinches[i][1];
        var a = from === 0 ? p - LN.warn : from === 1 ? p : p + LN.taper;
        var b = to === 2 ? p + LN.taper : to === 3 ? p + LN.taper + LN.runoff : q;
        if (pos >= a && pos < b) return i;
      }
      return -1;
    }
    function lanesPhys(pos) { return LN ? laneBase(pos) - (pinchIndex(pos, 2, 4) >= 0 ? 1 : 0) : C.LANES; }
    function lanesSpawn(pos) { return LN ? laneBase(pos) - ((pinchIndex(pos + LANE_PAD, 0, 4) >= 0 || pinchIndex(pos - LANE_PAD, 0, 4) >= 0) ? 1 : 0) : C.LANES; }
    function lanePin(pos) { return (LN && (pinchIndex(pos + LANE_PAD, 0, 3) >= 0 || pinchIndex(pos - 0.5, 0, 3) >= 0)) ? laneBase(pos) - 2 : -1; }
    g.lanesAt = lanesPhys;
    g.laneTable = function () { return LN; };

    function emit(type, data) {
      var ev = { i: ++g.seq, tick: g.tick, t: Math.round(g.time * 1000) / 1000, type: type };
      if (data) { for (var k in data) ev[k] = data[k]; }
      g.log.push(ev);
      if (g.log.length > 4000) g.log.shift();
      if (g.onEvent) g.onEvent(ev);
      return ev;
    }

    /* cfg: a run config (built, validated and frozen here if it is not the default), or nothing for v1.0.0 */
    g.reset = function (seed, autopilot, cfg) {
      var K = g.cfg = (cfg && cfg !== DEFAULT_CFG) ? MR.buildRunConfig(cfg) : DEFAULT_CFG;
      g.seed = seed >>> 0;
      g.rng = MR.mulberry32(g.seed);
      /* second stream for the autopilot lapse model only: creating it draws nothing from g.rng */
      g.rng2 = MR.mulberry32((g.seed ^ 0x9e3779b9) >>> 0);
      g.autopilot = !!autopilot;
      g.tick = 0; g.time = 0;
      g.dist = 0; g.speed = 3; g.baseSpeed = K.startSpeed;
      g.level = 0;
      g.score = 0; g.fareAcc = 0;
      g.stageFare = Math.round(K.baseFare * K.fareFactor);
      g.nearPay = Math.round(K.nearPay * K.fareFactor);
      g.endReason = null;
      g.seg = NEUTRAL_SEG; g.pace = 1; g.laneRate = K.laneRate; g.potK = 1;
      g.nightLevel = 0; g.revealU = K.revealDay; g.revealL = K.revealDay;
      g.rutUntil = 0; g.holdUntil = 0; g.inZone = false; g.yielding = false;
      g.zoneState = [];
      for (var zi = 0; zi < K.zones.length; zi++) g.zoneState.push({ at: K.zones[zi].at, slow: K.zones[zi].slow, secs: K.zones[zi].secs, kind: K.zones[zi].kind, t0: -1 });
      g.forceRepair = false; g.kanjoSeen = 0; g.caught = false; g.cycleHits = 0; g.carHits = 0;
      /* revision 8.1: LN is the frozen lane table of this run, or null (four lanes). Nothing else in a run holds a
         lane count. g.verge: the vehicle is on the hatched verge waiting for the merge lane; g.easing: it waits past
         the run-off and holds half pace. laneEv[i] counts the events sent for pinch i (sign, lane end, widening). */
      LN = K.lanes;
      g.verge = false; g.easing = false; g.vergeFrom = 0; g.laneEv = [];
      g.laneStats = { autoMerge: 0, waits: 0, waitMax: 0, waitAtWiden: 0, pulloffs: 0 };
      if (LN) for (var pi = 0; pi < LN.pinches.length; pi++) g.laneEv.push(0);
      /* revision 8.2: the overlap state and its counters exist only when the config has an overlap table, so with
         overlap off no new key appears in g.stats, the input counts or the event log */
      OV = K.overlap;
      g.ov = null; g.ovStats = null;
      if (OV) {
        g.ov = { phase: 'off', path: '', reason: '', charges: OV.charges, coolUntil: 0, t: 0, O: 0, from: 0, target: -1, tx: 0,
          extT: 0, holdT: 0, holdKind: '', holdV0: 0, easeT: OV.ease, held: false, open: true, startAt: 0, graceEnd: -1, nitroGraceEnd: -1,
          refunded: false, capped: false, creep: false, follow: -1 };
        g.ovStats = { bursts: 0, refused: 0, ends: { time: 0, kanjo: 0, zone: 0, divided: 0, narrow: 0, terminus: 0 },
          retargets: 0, playerTargets: 0, extensions: 0, usableMerges: 0, holds: 0, holdTime: 0, settled: 0,
          hitsAfterGrace: 0, nitroGraces: 0, nitroHitsAfterGrace: 0, unsettledRows: 0, vruTargets: 0, minSpare: null, burstTime: 0,
          refunds: 0, holdCaps: 0, creeps: 0, followTime: 0 };
      }
      g.health = K.maxHealth;
      g.lane = 1; g.px = 1; g.lastLaneFrom = 1; g.sinceLane = 99;
      g.combo = 0; g.comboTimer = 0;
      g.horn = 1; g.hornReadyFlag = true; g.nitro = 0;
      g.invuln = 0;
      g.ents = [];
      g.rowIndex = 0; g.nextRowAt = 2; g.safe = 1;
      g.newBest = false;
      g.apCool = 0; g.apHornHold = 0;
      g.stats = {
        pickups: 0, passengers: 0, bestCombo: 0, nearMiss: 0, smashed: 0, laneChanges: 0,
        horns: 0, repairs: 0, hits: { pothole: 0, boda: 0, askari: 0 }
      };
      g.inputs = { keyboard: 0, touch: 0, mouse: 0, autopilot: 0 };
      g.log = []; g.seq = 0;
      nextId = 1;
      updateConditions(); /* so g.isRevealed and g.pace are right before the first step */
    };

    /* g.start(seed, autopilot) is Classic Rush exactly as v1.0.0. The optional third argument is a run config
       (see RUN_DEFAULTS); it is validated and frozen here, before any state changes, so a bad config throws and
       leaves the previous run untouched. */
    g.start = function (seed, autopilot, config) {
      var cfg = (config === undefined || config === null) ? DEFAULT_CFG : MR.buildRunConfig(config);
      g.reset(seed, autopilot, cfg);
      g.mode = 'running';
      emit('start', { seed: g.seed, autopilot: g.autopilot });
    };

    g.zoneName = function (level) {
      var z = C.ZONES;
      return z[Math.min(level === undefined ? g.level : level, z.length - 1)];
    };

    /* ---------- input (the only way anything steers the matatu) ---------- */
    g.input = function (action, source) {
      if (g.mode !== 'running') return false;
      source = source || 'keyboard';
      /* revision 8.2: with no overlap table the overlap action does not exist and is not counted */
      if (action === 'overlap' && !OV) return false;
      if (g.inputs[source] === undefined) g.inputs[source] = 0;
      g.inputs[source]++;
      if (action === 'overlap') return ovStart(source);
      if (OV && g.ov.phase !== 'off') {
        /* during a burst the horn does nothing and the meter is kept; left and right move the merge target only during a
           scheduled warning (6.1 rule 3), and do nothing else */
        if (action === 'horn') { emit('hornOff', { source: source, meter: Math.round(g.horn * 100) / 100, overlap: true }); return false; }
        if ((action === 'left' || action === 'right') && g.ov.phase === 'warn') return ovPlayerTarget(action === 'left' ? -1 : 1);
        return false;
      }
      if (action === 'left' || action === 'right') {
        var dir = action === 'left' ? -1 : 1;
        var to = g.lane + dir;
        /* the kerb is the edge of the lanes that exist here; from the verge only a move back onto the road is possible */
        if (to < 0 || to >= (LN ? lanesPhys(g.dist) : C.LANES)) { emit('bump', { lane: g.lane, source: source }); return false; }
        g.lastLaneFrom = g.lane;
        g.lane = to;
        g.sinceLane = 0;
        g.stats.laneChanges++;
        emit('lane', { from: g.lastLaneFrom, to: to, source: source });
        return true;
      }
      if (action === 'horn') {
        /* yield zone (phase 3): the hoot and the horn nitro do nothing inside a zone and the meter is kept.
           g.yielding is only ever true inside a zone that slows the vehicle (slow below 1), so Classic and a neutral
           zone (slow 1) never reach this. */
        if (g.yielding) { emit('hornOff', { source: source, meter: Math.round(g.horn * 100) / 100 }); return false; }
        if (g.horn >= 1 && g.nitro <= 0) {
          g.horn = 0; g.hornReadyFlag = false;
          g.nitro = g.cfg.nitroOn ? g.cfg.nitroTime : 0;
          g.stats.horns++;
          var scattered = 0;
          for (var i = 0; i < g.ents.length; i++) {
            var e = g.ents[i];
            /* the horn scatters bodas only: a cyclist or a private car holds its line */
            if (e.type === 'boda' && e.kind !== 'cycle' && e.kind !== 'car' && !e.crashed && !e.scatter && e.d > -1 && e.d < g.cfg.hornRange) {
              e.scatter = e.x < 1.5 ? -1 : 1;
              scattered++;
            }
          }
          emit('horn', { source: source, scattered: scattered, lane: g.lane });
          return true;
        }
        emit('hornEmpty', { source: source, meter: Math.round(g.horn * 100) / 100 });
        return false;
      }
      return false;
    };

    /* ---------- spawning ---------- */
    function add(e) { e.id = nextId++; g.ents.push(e); return e; }

    function pick(weights) {
      var tot = 0, k;
      for (k in weights) tot += weights[k];
      var x = g.rng() * tot;
      for (k in weights) { x -= weights[k]; if (x < 0) return k; }
      return k;
    }

    function liveBodas() {
      var n = 0;
      for (var i = 0; i < g.ents.length; i++) {
        var e = g.ents[i];
        if (e.type === 'boda' && !e.crashed && !e.scatter) n++;
      }
      return n;
    }

    /* Bodas that a static row spawned now would draw level with before passing the player.
       Used to guarantee at least one open lane (static blockers + aligning bodas <= 3). */
    function aligningBodas() {
      var n = 0;
      for (var i = 0; i < g.ents.length; i++) {
        var e = g.ents[i];
        if (e.type !== 'boda' || e.crashed || e.scatter) continue;
        var t = (g.cfg.spawnD - e.d) / e.v;
        var dAt = e.d - (g.baseSpeed - e.v) * t;
        if (dAt > -1.5) n++;
      }
      return n;
    }

    function shuffledLanes(except, nn) {
      var a = [];
      for (var l = 0; l < nn; l++) if (l !== except) a.push(l);
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(g.rng() * (i + 1));
        var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
      }
      return a;
    }

    function rowGap() {
      return (2.9 + 0.27 * g.baseSpeed) * (0.92 + g.rng() * 0.16);
    }

    /* yield zone (phase 3): true when a pickup spawned at world distance w could be taken inside a zone that has not
       finished yet (w within the pickup reach of the zone start, or beyond it). The next stage pickup is placed beyond
       the zone instead. A neutral zone (slow 1) never blocks. Always false with no zones, so Classic spawning and its
       random draws are unchanged. */
    function zoneBlocksPickup(w) {
      for (var i = 0; i < g.zoneState.length; i++) {
        var z = g.zoneState[i];
        if (z.slow >= 1 || (z.t0 >= 0 && g.time >= z.t0 + z.secs)) continue;
        if (w >= z.at - 1.3) return true;
      }
      return false;
    }

    function spawnRow() {
      var K = g.cfg, W = K.weights;
      var r = g.rng, L = g.level + K.levelBias, S = K.spawnD;
      var noPick = g.zoneState.length > 0 && zoneBlocksPickup(g.dist + S + 0.1);
      g.rowIndex++;
      var mv = r();
      if (mv < 0.33) g.safe--; else if (mv < 0.66) g.safe++;
      /* revision 8.1: NL is the lane count of this row (the count after the narrowing from the warning sign on). Inside
         a narrowing the safe lane is pinned to the merge lane. KD, KS, KT and KA are the per-lane density factors of
         REV8-1-LANES 6; on a 4-lane row they are exactly 1 and the row is drawn as in v1.0.0. */
      var NL = C.LANES, KD = 1, KS = 1, KT = 1, KA = 1, noneW = 0.5;
      if (LN) {
        NL = lanesSpawn(g.dist + S);
        var pn = lanePin(g.dist + S);
        if (pn >= 0) g.safe = pn;
      }
      g.safe = clamp(g.safe, 0, NL - 1);
      if (NL < 4) {
        var LD = K.laneDensity, lk = NL === 3 ? 'l3' : 'l2';
        KD = LD.hazard[lk]; KS = LD.stage[lk]; KT = LD.traffic[lk]; KA = NL === 3 ? LD.askBoost : 1;
        /* the weight taken off hazards and stages goes to the empty row, so rows keep coming at the same rate */
        noneW = Math.max(0, 0.5 + (1 - KD) * ((2.4 + 0.2 * L) * W.pothole * g.potK + (2.1 + 0.35 * L) * W.boda) +
          (1 - KA) * (g.dist > 55 ? (1.4 + 0.25 * L) * W.askari : 0) + (1 - KS) * (2.6 * W.stage + 1.3));
      }

      var n = g.rowIndex, type;
      if (n === 1 || n === 2 || n === 4) type = 'stage';
      else if (n === 3) type = 'pothole';
      else if (n === 5) type = 'boda';
      /* fundi stop hook: after a segment boundary the next free row is a repair stop if the vehicle is damaged */
      else if (K.fundiStop && g.forceRepair && g.health < K.maxHealth && !noPick) { g.forceRepair = false; type = 'repair'; }
      else {
        type = pick({
          none: noneW,
          stage: 2.6 * W.stage * KS,
          pothole: (2.4 + 0.2 * L) * W.pothole * g.potK * KD,
          combo: 1.3 * KS,
          boda: (2.1 + 0.35 * L) * W.boda * KD,
          askari: g.dist > 55 ? (1.4 + 0.25 * L) * W.askari * KA : 0,
          repair: g.health < K.maxHealth ? 0.4 : 0
        });
        if (noPick && type === 'repair') type = 'none';
      }

      /* the open-lane guarantee: static blockers and riders drawing level never take more than NL - 1 lanes */
      var allowed = Math.max(0, NL - 1 - aligningBodas());
      if (NL < 4) {
        /* fewer than four lanes: no checkpoint on 2 lanes or inside a narrowing window (NL is 2 there). On 3 lanes a
           2-lane boom needs room for two blockers; a 1-lane boom stands only when the safe lane is the middle one.
           Otherwise the row is a pothole row. There is no 1-lane boom with the safe lane at an edge. */
        if (type === 'askari' && (NL < 3 || allowed < (g.safe !== 1 ? 2 : 1))) type = 'pothole';
        if (type === 'boda' && liveBodas() >= Math.max(1, Math.round((2 + Math.min(2, L)) * KT))) type = 'pothole';
      } else {
        if (type === 'askari' && allowed < 2) type = 'pothole';
        if (type === 'boda' && liveBodas() >= 2 + Math.min(2, L)) type = 'pothole';
      }
      if ((type === 'pothole' || type === 'combo') && allowed < 1) type = 'stage';

      var blocked = [false, false, false, false];
      var i, lanes;

      if (type === 'pothole' || type === 'combo') {
        var cnt = 1;
        if (L >= 1 && r() < 0.4) cnt++;
        if (L >= 3 && r() < 0.35) cnt++;
        cnt = Math.min(cnt, allowed, NL - 1);
        lanes = shuffledLanes(g.safe, NL);
        for (i = 0; i < cnt; i++) {
          blocked[lanes[i]] = true;
          add({ type: 'pothole', lane: lanes[i], d: S + (r() - 0.5) * 0.5, shape: Math.floor(r() * 1e6) });
        }
      } else if (type === 'askari') {
        /* a 2-lane boom on two lanes away from the safe lane; on 3 lanes with the safe lane in the middle, a 1-lane
           boom on one edge lane (the conversion above has already ruled out every other case) */
        var opts = [], sp = 2;
        for (i = 0; i < NL - 1; i++) if (i !== g.safe && i + 1 !== g.safe) opts.push(i);
        if (!opts.length) { sp = 1; for (i = 0; i < NL; i += NL - 1) if (i !== g.safe) opts.push(i); }
        var l0 = opts[Math.floor(r() * opts.length)];
        blocked[l0] = true; if (sp === 2) blocked[l0 + 1] = true;
        add({ type: 'askari', lane: l0, span: sp, d: S });
        if (L >= 2 && allowed >= sp + 1 && r() < 0.35) {
          lanes = shuffledLanes(g.safe, NL);
          for (i = 0; i < lanes.length; i++) {
            if (!blocked[lanes[i]]) {
              blocked[lanes[i]] = true;
              add({ type: 'pothole', lane: lanes[i], d: S + 0.2, shape: Math.floor(r() * 1e6) });
              break;
            }
          }
        }
      } else if (type === 'boda') {
        var count = (L >= 2 && r() < 0.35) ? 2 : 1;
        lanes = shuffledLanes(-1, NL);
        var placed = 0;
        for (i = 0; i < lanes.length && placed < count; i++) {
          var ln = lanes[i], clear = true;
          for (var j = 0; j < g.ents.length; j++) {
            var o = g.ents[j];
            if (o.type === 'boda' && Math.abs(o.x - ln) < 0.9 && Math.abs(o.d - S) < 3.5) { clear = false; break; }
          }
          if (!clear) continue;
          var kr = r(), kind, v;
          /* revision 5 traffic mix: the top mixCycle of the draw is a cyclist (outer lane), the bottom mixCar a private
             car, and the rest is rescaled onto the v1.0.0 split. With both shares 0 nothing here runs, so the same
             draws give the same kinds and speeds as v1.0.0. */
          var mixing = K.mixCycle > 0 || K.mixCar > 0, npcK = null;
          if (mixing && K.mixCycle > 0 && kr >= 1 - K.mixCycle) { kind = 'cycle'; npcK = K.npc.cycle; ln = NL < 4 ? 0 : (ln < 1.5 ? 0 : C.LANES - 1); } /* 2 and 3 lanes: cyclists keep left */
          else if (mixing && K.mixCar > 0 && kr < K.mixCar) { kind = 'car'; npcK = K.npc.car; }
          if (npcK) v = npcK.vMin + r() * npcK.vRange;
          else {
            if (mixing) kr = (kr - K.mixCar) / (1 - K.mixCar - K.mixCycle);
            if (n < 9 || kr < 0.42) { kind = 'cruiser'; v = 2.4 + r() * 0.8; }
            else if (kr < 0.8) { kind = 'weaver'; v = 2.6 + r() * 0.8; }
            else { kind = 'loader'; v = 1.6 + r() * 0.5; }
          }
          add({
            type: 'boda', kind: kind, lane: ln, x: ln, d: S + placed * 1.3, v: v,
            signal: 0, signalT: 0, weaveT: 0.6 + r() * 1.2, spin: 0, vx: 0
          });
          placed++;
        }
      } else if (type === 'repair') {
        add({ type: 'repair', lane: g.safe, d: S });
        blocked[g.safe] = true;
      }

      if (type === 'stage' || type === 'combo' || ((type === 'pothole' || type === 'askari') && r() < 0.22)) {
        var free = [];
        for (i = 0; i < NL; i++) if (!blocked[i]) free.push(i);
        if (free.length) {
          var sl = (!blocked[g.safe] && r() < 0.5) ? g.safe : free[Math.floor(r() * free.length)];
          var pax = 2 + Math.floor(r() * 3);
          if (!noPick) add({ type: 'stage', lane: sl, d: S + 0.1, pax: pax, taken: false });
        }
      }
    }

    /* ---------- bodas ---------- */
    function coversLane(e, lane) {
      if (e.type === 'askari') return lane >= e.lane && lane < e.lane + e.span;
      return e.lane === lane;
    }

    function staticAhead(lane, d, range) {
      for (var i = 0; i < g.ents.length; i++) {
        var s = g.ents[i];
        if ((s.type === 'pothole' || s.type === 'askari') && coversLane(s, lane)) {
          var gap = s.d - d;
          if (gap > -0.6 && gap < range) return true;
        }
      }
      return false;
    }

    function bodaNear(lane, me, range) {
      for (var i = 0; i < g.ents.length; i++) {
        var o = g.ents[i];
        if (o === me || o.type !== 'boda' || o.crashed || o.scatter) continue;
        if ((Math.abs(o.x - lane) < 0.9 || o.lane === lane) && Math.abs(o.d - me.d) < range) return true;
      }
      return false;
    }

    function updateBoda(e, dt) {
      if (e.pulled) { e.x += dt * 2.6; return; } /* revision 8.1: pulled off onto the verge at a lane end, leaving the road */
      if (e.scatter) { e.x += e.scatter * dt * 5; e.spin += dt * 3 * e.scatter; return; }
      if (e.crashed) { e.spin += dt * 10; e.x += e.vx * dt; e.v *= (1 - dt * 2.5); return; }
      if (e.x !== e.lane) {
        var mx = 2.6 * dt;
        e.x += clamp(e.lane - e.x, -mx, mx);
      }
      /* revision 8.1: a rider in a lane that is ending signals and merges left under the fairness rule below. One that
         cannot merge by the lane end pulls off onto the verge and leaves the road; it can no longer touch anything. */
      if (LN && !e.signal && e.x === e.lane && e.lane >= lanesSpawn(g.dist + e.d)) {
        var ml = e.lane - 1;
        if (!(ml === g.lane && e.d < 3.2 && e.d > -1.5) && !bodaNear(ml, e, 1.8) && !staticAhead(ml, e.d, 4.2)) { e.signal = -1; e.signalT = 0.4; }
        else if (e.lane >= lanesPhys(g.dist + e.d + 1)) {
          e.pulled = true; e.scatter = 1; g.laneStats.pulloffs++;
          emit('pulloff', { id: e.id, kind: e.kind, lane: e.lane, d: Math.round(e.d * 100) / 100 });
          return;
        }
      }
      if (e.signal) {
        e.signalT -= dt;
        if (e.signalT <= 0) {
          var to = e.lane + e.signal;
          /* fairness: never cut into the player's lane at close range */
          var unfair = (to === g.lane && e.d < 3.2 && e.d > -1.5);
          /* revision 8.1: and never into a lane that is ending (the rider may have reached the sign while it signalled) */
          if (LN && to >= lanesSpawn(g.dist + e.d)) unfair = true;
          if (!unfair) e.lane = to;
          e.signal = 0;
        }
        return;
      }
      if (e.x !== e.lane) return;
      if (staticAhead(e.lane, e.d, 3.2)) {
        var dirs = e.lane < 1.5 ? [1, -1] : [-1, 1];
        for (var k = 0; k < 2; k++) {
          var tl = e.lane + dirs[k];
          if (tl < 0 || tl >= (LN ? lanesSpawn(g.dist + e.d) : C.LANES)) continue;
          if (staticAhead(tl, e.d, 4.2) || bodaNear(tl, e, 1.8)) continue;
          e.signal = dirs[k]; e.signalT = 0.4;
          return;
        }
        return;
      }
      if (e.kind === 'weaver' && e.d > 4.6) {
        e.weaveT -= dt;
        if (e.weaveT <= 0) {
          e.weaveT = 1.2 + g.rng() * 1.6;
          var dir = g.rng() < 0.5 ? -1 : 1;
          var t2 = e.lane + dir;
          if (t2 >= 0 && t2 < (LN ? lanesSpawn(g.dist + e.d) : C.LANES) && !bodaNear(t2, e, 1.8) && !staticAhead(t2, e.d, 4.2)) {
            e.signal = dir; e.signalT = 0.7;
          }
        }
      }
    }

    /* ---------- collisions ---------- */
    function entX(e) {
      if (e.type === 'boda') return e.x;
      if (e.type === 'askari') return e.lane + (e.span - 1) / 2;
      return e.lane;
    }
    function halfW(e) {
      if (e.type === 'boda') {
        if (e.kind === 'car') return g.cfg.npc.car.halfW;
        if (e.kind === 'cycle') return g.cfg.npc.cycle.halfW;
        return e.kind === 'loader' ? 0.25 : 0.2;
      }
      if (e.type === 'askari') return e.span / 2 - 0.04;
      return 0.28;
    }
    function lenOf(e) {
      if (e.type === 'boda') {
        if (e.kind === 'car') return g.cfg.npc.car.len;
        if (e.kind === 'cycle') return g.cfg.npc.cycle.len;
        return 1.0;
      }
      if (e.type === 'askari') return 0.36;
      return 0.6;
    }
    function overlaps(e) {
      return Math.abs(g.px - entX(e)) < halfW(e) + g.cfg.pHalfW - 0.08 &&
        Math.abs(e.d) < (lenOf(e) + g.cfg.pLen) / 2 - 0.12;
    }
    g.geom = { entX: entX, halfW: halfW, lenOf: lenOf };

    /* ---------- reveal distance (revision 6) ----------
       The one rule for what can be seen: unlit objects (potholes, cyclists) at g.revealU, lit ones at g.revealL.
       At the full day distance (revealDay >= spawnD, the default) the window is the whole spawn window and nothing
       is hidden, which is exactly what the renderer draws today. The autopilot calls this before it reacts to
       anything; the renderer is to call the same g.isRevealed when night and fog are drawn (phase 5). */
    function isRevealed(e) {
      var lim = (e.type === 'pothole' || e.kind === 'cycle') ? g.revealU : g.revealL;
      return lim >= g.cfg.spawnD || e.d <= lim;
    }
    g.isRevealed = isRevealed;

    /* reason: 'crash' (hearts gone), 'terminus' (tripLen reached) or 'clamped' (inspection hook). The reason is
       always kept on g.endReason; it is added to the log and the snapshot only when config.endReason is on. */
    function gameOver(reason) {
      var K = g.cfg;
      g.mode = 'gameover';
      g.endReason = reason || 'crash';
      if (K.recordBest && !g.autopilot && g.score > g.best) {
        g.best = g.score;
        g.newBest = true;
        MR.store.set(BEST_KEY, String(g.best));
      }
      var data = {
        score: g.score, best: g.best, newBest: g.newBest, dist: Math.round(g.dist),
        pickups: g.stats.pickups, bestCombo: g.stats.bestCombo
      };
      if (K.endReason) data.endReason = g.endReason;
      emit('gameover', data);
    }

    function hit(e) {
      var K = g.cfg;
      e.hit = true;
      g.health--;
      g.invuln = K.grace;
      var lostCombo = g.combo;
      g.combo = 0; g.comboTimer = 0;
      g.stats.hits[e.type]++;
      var fine = 0;
      if (e.type === 'askari') { fine = Math.min(g.score, K.askariFine); g.score -= fine; }
      /* surface hook: a pothole on a rutted segment holds the vehicle at rutSpeed for seg.rut seconds */
      if (e.type === 'pothole' && g.seg.rut > 0) g.rutUntil = g.time + g.seg.rut;
      /* traffic hook: contact with a cyclist holds the vehicle at vruHoldSpeed for vruHold seconds (never a reward) */
      if (e.kind === 'cycle') { g.cycleHits++; if (K.vruHold > 0) g.holdUntil = g.time + K.vruHold; }
      if (e.kind === 'car') g.carHits++;
      /* revision 8.2: the fold-in counts hits in the 1.0 s after an overlap grace, and after a nitro grace to compare */
      if (OV) {
        if (g.ov.graceEnd >= 0 && g.time >= g.ov.graceEnd && g.time < g.ov.graceEnd + 1.0) g.ovStats.hitsAfterGrace++;
        if (g.ov.nitroGraceEnd >= 0 && g.time >= g.ov.nitroGraceEnd && g.time < g.ov.nitroGraceEnd + 1.0) g.ovStats.nitroHitsAfterGrace++;
      }
      if (e.type === 'boda') { e.crashed = true; e.vx = (e.x >= g.px ? 1 : -1) * 2.2; }
      emit('hit', {
        kind: e.type, id: e.id, lane: e.lane, entX: Math.round(entX(e) * 100) / 100,
        d: Math.round(e.d * 100) / 100, px: Math.round(g.px * 100) / 100,
        playerLane: g.lane, health: g.health, fine: fine, lostCombo: lostCombo
      });
      if (g.health <= 0) gameOver('crash');
    }

    /* ---------- autopilot: reads the same state a player sees, uses g.input ---------- */
    function laneThreat(l) {
      var best = Infinity;
      for (var i = 0; i < g.ents.length; i++) {
        var e = g.ents[i];
        if (e.hit || e.gone || e.scatter || e.crashed) continue;
        if (!isRevealed(e)) continue;
        var cov = false;
        if (e.type === 'pothole' || e.type === 'askari') cov = coversLane(e, l);
        else if (e.type === 'boda') cov = Math.abs(e.x - l) < 0.75 || e.lane === l || (e.signal && e.lane + e.signal === l);
        if (!cov) continue;
        var half = (lenOf(e) + g.cfg.pLen) / 2;
        if (e.d < -half) continue;
        var rel = Math.max(0.5, g.speed - (e.v || 0));
        var t = Math.max(0, (e.d - half - 0.15) / rel);
        if (t < best) best = t;
      }
      return best;
    }
    function laneReward(l) {
      var v = 0;
      for (var i = 0; i < g.ents.length; i++) {
        var e = g.ents[i];
        if (e.d < 0.2 || e.d > 9 || e.lane !== l) continue;
        if (!isRevealed(e)) continue;
        if (e.type === 'stage' && !e.taken) v += 30 - e.d * 2;
        if (e.type === 'repair' && !e.taken) v += 40 - e.d * 2;
      }
      return v;
    }
    function autopilotStep(dt) {
      var K = g.cfg;
      if (g.horn >= 1) g.apHornHold += dt; else g.apHornHold = 0;
      g.apCool -= dt;
      if (g.apCool > 0) return;
      /* lapse model (simulation only): its own random stream, never drawn when apLapse is 0 */
      if (K.apLapse > 0 && g.rng2() < K.apLapse) { g.apCool = K.apLapseDur; return; }
      /* revision 8.2: during a burst the game steers; the bot leaves the merge target to the game */
      if (OV && g.ov.phase !== 'off') return;
      /* revision 8.1: the bot looks at the lanes that exist here. A lane that is ending is a threat that arrives at
         the start of its taper. On the verge it has nothing to fear where it is, and steers back only into a lane it
         can see is clear; otherwise the game moves it across when the merge lane is clear. */
      var NP = LN ? lanesPhys(g.dist) : C.LANES;
      var T = [], val = [], l, bestL = g.lane, bestV = -1e9;
      if (g.lane >= NP) { T[g.lane] = Infinity; bestL = NP - 1; }
      for (l = 0; l < NP; l++) {
        T[l] = laneThreat(l);
        if (LN && l === laneBase(g.dist) - 1) {
          var ei = pinchIndex(g.dist, 0, 2);
          if (ei >= 0) T[l] = Math.min(T[l], Math.max(0, LN.pinches[ei][0] - g.dist) / Math.max(0.5, g.speed));
        }
        val[l] = (T[l] > 1.7 ? 100 : T[l] * 55) + laneReward(l) - Math.abs(l - g.lane) * 4;
        if (val[l] > bestV) { bestV = val[l]; bestL = l; }
      }
      var cur = g.lane;
      /* revision 8.2 autopilot policy (the scratch model's, 9.1): boxed in (its lane threat under 0.45 s, both neighbours
         under 0.35 s or absent) with the horn not full, it overlaps, when a burst can start. With no table, no charge or a
         refusal it does exactly what it did before, and it never presses the button just to be refused. */
      if (OV && g.horn < 1 && g.nitro <= 0 && g.invuln <= 0 && T[cur] < 0.45 && !g.yielding) {
        var obL = cur > 0 && T[cur - 1] > 0.35, obR = cur < NP - 1 && T[cur + 1] > 0.35;
        if (!obL && !obR && ovWhy() === '') { g.input('overlap', 'autopilot'); g.apCool = 0.2; return; }
      }
      if (g.nitro <= 0 && g.invuln <= 0 && T[cur] < 0.4) {
        var escL = cur > 0 && T[cur - 1] > 0.35, escR = cur < NP - 1 && T[cur + 1] > 0.35;
        if (!escL && !escR && g.horn >= 1 && !g.yielding) { g.input('horn', 'autopilot'); g.apCool = 0.2; return; }
      }
      if (g.horn >= 1 && g.apHornHold > 5 && g.nitro <= 0 && T[cur] < 1.2 && !g.yielding) {
        g.input('horn', 'autopilot'); g.apCool = 0.2; return;
      }
      if (bestL !== cur) {
        var dir = bestL > cur ? 1 : -1;
        var nx = cur + dir;
        /* nitro clears bodas but not cyclists or cars, so with either in the mix the bot keeps checking the lane */
        var nitroClears = g.nitro > 0 && !(K.mixCar > 0 || K.mixCycle > 0);
        if (nitroClears || T[nx] > 0.3 || T[nx] >= T[cur]) {
          g.input(dir < 0 ? 'left' : 'right', 'autopilot');
          g.apCool = 0.13;
        }
      }
    }

    /* ---------- run conditions: surface, holds, yield zones, night and weather ----------
       Read from the frozen config by distance and sim time only, once per step before anything moves.
       pace scales the whole pace curve (start, ramp and cap). The stacking rule is GAME-SYSTEM 5.11: night, wet,
       fog and heat pace multiply and are floored at floors.pace; night and fog reveal multiply and are floored at
       floors.reveal; lit objects take the fog share only. With every hook neutral all factors are exactly 1. */
    function surfaceTable() {
      var K = g.cfg;
      return (K.rain && K.surfaceRain) ? K.surfaceRain : K.surface;
    }
    /* The night level runs from night[0] at the start to night[1] at tripLen; an endless run (tripLen 0) holds
       night[0]. Called at reset and at the top of every step, before the tick advances. */
    function updateConditions() {
      var K = g.cfg, tbl = surfaceTable();
      var s = tbl ? tbl[Math.min(tbl.length - 1, Math.floor(g.dist / K.zoneLen))] : NEUTRAL_SEG;
      g.seg = s;
      var slow = g.time < g.rutUntil ? K.rutSpeed : 1;
      var zk = g.time < g.holdUntil ? K.vruHoldSpeed : 1, inZone = false, yielding = false;
      for (var i = 0; i < g.zoneState.length; i++) {
        var z = g.zoneState[i];
        if (z.t0 < 0 && g.dist >= z.at) { z.t0 = g.time; z.secs *= s.wetZone; }  /* a zone entered on wet tarmac lasts longer */
        if (z.t0 >= 0 && g.time < z.t0 + z.secs) { zk = Math.min(zk, z.slow); inZone = true; if (z.slow < 1) yielding = true; }
      }
      g.inZone = inZone;
      g.yielding = yielding; /* inside a zone that slows the vehicle: hoot and nitro off, no pickup, combo timer paused */
      var n0 = K.night[0], n1 = K.night[1];
      var n = (n0 === n1 || !(K.tripLen > 0)) ? n0 : n0 + (n1 - n0) * Math.min(1, g.dist / K.tripLen);
      g.nightLevel = n;
      var stPace = Math.max(K.floors.pace, (1 - n * K.nightLoss.pace) * s.wet * s.fogPace * s.heat);
      var unlit = Math.max(K.floors.reveal, (1 - n * K.nightLoss.reveal) * s.fogReveal);
      var lit = Math.max(K.floors.reveal, s.fogReveal);
      g.revealU = K.revealDay * unlit;
      g.revealL = K.revealDay * lit;
      g.pace = s.speed * slow * zk * stPace * (g.easing ? 0.5 : 1); /* waiting on the verge past the run-off: half pace */
      g.laneRate = K.laneRate * s.lane;
      g.potK = s.pot;
    }

    /* ---------- revision 8.1: narrowings (REV8-1-LANES 4) ----------
       Runs once per step before anything moves, only with a lane table. It sends the sign and widening events, and it
       is the only code that moves the vehicle without an input: a vehicle still in the ending lane after the taper is
       on the hatched verge, and is moved into the merge lane at the first step the merge lane is clear alongside and
       just ahead. There is no other path: it is never placed into an occupied lane, however long the wait. Past the
       run-off it holds half pace while it waits. If the wait reaches the widening, the verge is the reopened lane and
       the wait ends there. The move is not an input: no lane change is counted and no near miss can come from it. */
    function mergeBusy(ml) {
      var K = g.cfg;
      for (var i = 0; i < g.ents.length; i++) {
        var e = g.ents[i];
        if (e.type !== 'boda' && e.type !== 'pothole' && e.type !== 'askari') continue;
        if (e.hit || e.gone || e.crashed || e.scatter) continue;
        /* in the merge lane, or a rider that is moving into it or signalling for it */
        var into = e.type === 'boda' && (e.lane === ml || (e.signal && e.lane + e.signal === ml));
        if (!into && Math.abs(entX(e) - ml) >= halfW(e) + K.pHalfW) continue;
        var half = (lenOf(e) + K.pLen) / 2;
        /* alongside, 1 unit to spare ahead plus one second of closing distance (so the driver has time to react once
           moved across), and room behind for anything that is closing on a slow vehicle */
        var ev = e.type === 'boda' ? e.v : 0;
        var back = half + 0.3 + Math.max(0, ev - g.speed) * 0.8;
        if (e.d > -back && e.d < half + 1.3 + Math.max(0, g.speed - ev) * 1.0) return true;
      }
      return false;
    }
    g.mergeBusy = mergeBusy;
    function laneStep() {
      var i, P = LN.pinches;
      for (i = 0; i < P.length; i++) {
        var p = P[i][0], q = P[i][1], base = laneBase(p);
        /* the sign event is sent a quarter unit early (more than one step of travel at any pace), so the warning is
           never a fraction short of the full distance */
        if (g.laneEv[i] === 0 && g.dist >= p - LN.warn - 0.25) {
          g.laneEv[i] = 1;
          emit('narrow', { at: p, ends: p + LN.taper, widens: q, from: base, to: base - 1, side: 'right', merge: base - 2, lane: g.lane });
        }
        if (g.laneEv[i] === 1 && g.dist >= p + LN.taper) { g.laneEv[i] = 2; emit('laneEnd', { at: p + LN.taper, lanes: base - 1, lane: g.lane }); }
        if (g.laneEv[i] === 2 && g.dist >= q) { g.laneEv[i] = 3; emit('widen', { at: q, lanes: base, lane: g.lane, waiting: g.verge }); }
      }
      var np = lanesPhys(g.dist);
      /* revision 8.2: lane O is not the verge. A burst never runs inside a narrowing window, so this waits until it ends */
      if (OV && g.ov.phase !== 'off') return;
      if (g.lane >= np) {
        var ml = np - 1;
        if (!g.verge) { g.verge = true; g.vergeFrom = g.dist; }
        if (!mergeBusy(ml)) {
          var waited = g.dist - g.vergeFrom;
          g.lane = ml; g.verge = false; g.easing = false;
          g.laneStats.autoMerge++;
          if (waited > g.laneStats.waitMax) g.laneStats.waitMax = waited;
          emit('merge', { from: ml + 1, to: ml, auto: true, waited: Math.round(waited * 100) / 100 });
        } else {
          var past = pinchIndex(g.dist, 0, 3) < 0; /* beyond the run-off */
          if (past && !g.easing) { g.easing = true; g.laneStats.waits++; emit('verge', { lane: g.lane, merge: ml, at: Math.round(g.dist * 100) / 100 }); }
        }
      } else if (g.verge) {
        /* the driver steered back onto the road, or the widening came and the verge is the reopened lane */
        var w2 = g.dist - g.vergeFrom;
        if (w2 > g.laneStats.waitMax) g.laneStats.waitMax = w2;
        if (g.easing && g.lane === np - 1 && np === laneBase(g.dist)) g.laneStats.waitAtWiden++;
        g.verge = false; g.easing = false;
      }
    }

    /* ---------- revision 8.2: overlap (REV8-2-NITRO-OVERLAP 4.3 to 4.5, 6.1, 6.2, 7.1 and 8) ----------
       Lane O is a player state, not a lane of the spawner: the strip one lane right of the legal lanes (x = n). While a
       burst runs (phase other than 'off') nothing in the legal lanes can hit the vehicle and it hits, smashes, picks up
       and pays nothing; the horn is off and its meter kept. Every choice reads the game state and the player's input only:
       no g.rng draw and no new stream. Phases:
         out    on the strip (the move out is part of it); the burst time runs
         warn   the scheduled warning, the last ov.warn seconds of the burst: arrow on the target, the player may move it
         ext    the burst time is over and no lane is open: the vehicle stays in lane O, re-testing every tick, up to ext s
         emwait an emergency end with no open lane that can be reached in time yet: the vehicle holds its line and waits
                while a usable lane is still reachable, then takes the usable lane with the shortest glide
         glide  the untouchable move to the target, re-tested every tick; settled = centred in the target lane
         hold   the pocket hold: the vehicle eases to a stop and the world pace is held at zero until a lane is usable
       A deadline row (a checkpoint's boom, a yield zone's start, a narrowing sign, the start of a divided road, the
       terminus) is never crossed unless the vehicle is settled in a legal lane. */
    function ovOn() { return !!OV && g.ov.phase !== 'off'; }
    function ovNitroGrace() { g.ov.nitroGraceEnd = g.time + 0.7; g.ovStats.nitroGraces++; }
    g.overlapActive = ovOn;
    function isVru(e) { return e.type === 'boda' && e.kind === 'cycle'; }
    function liveEnt(e) { return !(e.gone || e.crashed || e.scatter || e.pulled) && e.type !== 'stage' && e.type !== 'repair'; }
    function ovCovers(e, l) {
      if (e.type === 'boda') return Math.abs(e.x - l) < 0.75 || e.lane === l || (!!e.signal && e.lane + e.signal === l);
      return coversLane(e, l);
    }
    /* the pace the vehicle drives at once it is back (a held vehicle is about to move off again) */
    function ovPace() { return Math.max(g.speed, g.baseSpeed, 0.5); }
    /* the nearest deadline that is active now (an emergency trigger), or null: { reason, row } with row the distance in
       units from the vehicle to the row (0 or less = at or past it) */
    function ovDeadline() {
      var K = g.cfg, best = null, i, e;
      function take(reason, row) { if (!best || row < best.row) best = { reason: reason, row: row }; }
      for (i = 0; i < g.ents.length; i++) {
        e = g.ents[i];
        /* a checkpoint is a deadline from the moment its spawn row exists (6.2: the detection distance is raised before
           a margin is lost; counting the vehicle's length, a 4-lane glide at the night floor would leave too little) */
        if (e.type !== 'askari') continue;
        var half = (lenOf(e) + K.pLen) / 2;
        if (e.d > -half) take('kanjo', e.d - half);   /* in view, or alongside */
      }
      for (i = 0; i < g.zoneState.length; i++) {
        var z = g.zoneState[i];
        if (z.slow >= 1 || (z.t0 >= 0 && g.time >= z.t0 + z.secs)) continue;
        if (g.dist >= z.at - OV_ZONE_WARN) take('zone', z.at - g.dist);
      }
      for (i = 0; i < OV.blocked.length; i++) {
        var b = OV.blocked[i];
        if (g.dist >= b[0] - OV.merge && g.dist < b[1]) take(b[2], b[0] - g.dist);
      }
      if (K.tripLen > 0 && g.dist >= K.tripLen - OV_TERMINUS) take('terminus', K.tripLen - g.dist);
      return best;
    }
    /* the legal lanes here, and the lanes no merge may target now: the lanes any checkpoint in view covers (a usable lane
       is one the boom leaves open) and, from 14 units before a narrowing sign to the widening, the ending lane */
    function ovLegal() { return LN ? lanesPhys(g.dist) : C.LANES; }
    function ovNearest() { var d = ovDeadline(); return d ? d.reason : ''; }
    function ovBarred(l) {
      if (l < 0 || l >= ovLegal()) return true;
      /* the lanes the boom of the nearest checkpoint covers (the one the pull-in is for). A checkpoint further on is a static
         blocker like any other (usable, not open): two booms in a chicane each leave lanes open, and barring both could
         leave no lane at all and hold the vehicle for ever. */
      var nb = null;
      for (var i = 0; i < g.ents.length; i++) {
        var e = g.ents[i];
        if (e.type === 'askari' && e.d > -((lenOf(e) + g.cfg.pLen) / 2) && (!nb || e.d < nb.d)) nb = e;
      }
      if (nb && coversLane(nb, l)) return true;
      /* the ending lane: never after a narrowing sign, and never as the target of the pull-in before a sign (6.1, 8). Before
         the sign it is a legal lane for any other deadline (a boom just before the sign may leave only that lane open; the
         driver then has the whole warning distance to move left). */
      if (LN && l === laneBase(g.dist) - 1 && (pinchIndex(g.dist, 0, 4) >= 0 || (pinchIndex(g.dist + OV.merge, 0, 4) >= 0 && ovNearest() === 'narrow'))) return true;
      return false;
    }
    /* 6.1 words: usable = legal, not barred, no vulnerable road user in it anywhere in the lookahead and none alongside in
       any lane the glide crosses (never relaxed); open = usable, and no static blocker and no motor traffic in it anywhere
       in the lookahead (alongside, and behind for anything closing on the vehicle) */
    function ovLaneState(l) {
      if (ovBarred(l)) return 0;
      var K = g.cfg, ahead = OV.look * ovPace(), lo = Math.min(g.px, l), hi = Math.max(g.px, l), open = true;
      for (var i = 0; i < g.ents.length; i++) {
        var e = g.ents[i];
        if (!liveEnt(e)) continue;
        var half = (lenOf(e) + K.pLen) / 2, ev = e.type === 'boda' ? e.v : 0;
        var back = half + 0.3 + Math.max(0, ev - g.speed) * 0.8;
        if (isVru(e)) {
          if (ovCovers(e, l) && e.d > -back && e.d < half + ahead) return 0;
          /* alongside in a lane the glide crosses */
          if (Math.abs(e.d) < half + 0.3 && e.x > lo - 0.75 && e.x < hi + 0.75) return 0;
          continue;
        }
        if (open && ovCovers(e, l) && e.d > -back && e.d < half + ahead) open = false;
      }
      return open ? 2 : 1;
    }
    /* rule 3: the lane with the shortest glide from where the vehicle is, ties to the lane nearer the centre line (the higher
       index). need 2 = open, 1 = usable. With a deadline, only lanes whose glide ends spare seconds before the row. */
    function ovPick(need, dl) {
      var n = ovLegal(), best = -1, bestD = 1e9, T = dl ? dl.row / Math.max(g.speed, 1e-6) : Infinity, l;
      for (l = n - 1; l >= 0; l--) {
        var d = Math.abs(g.px - l);
        if (dl && !g.ov.held && d / g.laneRate > T - OV.spare - 2 * C.STEP) continue;   /* two steps of margin for the pace ramp */
        if (ovLaneState(l) < need) continue;
        if (d < bestD - 1e-9) { bestD = d; best = l; }
      }
      return best;
    }
    function ovStats(k, n) { g.ovStats[k] += n === undefined ? 1 : n; }
    /* fixes 1 to 3 (AC-9): the lane test after the hold cap. Legal and not barred, no cyclist alongside in any lane the glide
       crosses, and in the lane itself no cyclist closer than OV_CAP_GAP units bumper to bumper. Returns the id of the
       nearest cyclist ahead in the lane (the one to follow), 0 for none, or -1 when the lane is not free. */
    function ovCapLane(l) {
      if (ovBarred(l)) return -1;
      var K = g.cfg, lo = Math.min(g.px, l), hi = Math.max(g.px, l), near = null, behindV = 0;
      for (var i = 0; i < g.ents.length; i++) {
        var e = g.ents[i];
        if (!liveEnt(e) || !isVru(e)) continue;
        var half = (lenOf(e) + K.pLen) / 2;
        if (Math.abs(e.d) < half + 0.3 && e.x > lo - 0.75 && e.x < hi + 0.75) return -1;
        if (!ovCovers(e, l)) continue;
        if (e.d < 0) { if (e.d > -(half + OV_BEHIND_GAP)) return -1; behindV = Math.max(behindV, e.v); continue; }
        if (e.d < half + OV_CAP_GAP) return -1;
        if (!near || e.d < near.d) near = e;
      }
      if (near && behindV > near.v + 1e-9) return -1;
      return near ? near.id : 0;
    }
    function ovCapOk(l) { return ovCapLane(l) >= 0; }
    function ovCapPick() {
      var n = ovLegal(), best = -1, bestD = 1e9, id = -1;
      for (var l = n - 1; l >= 0; l--) {
        var c = ovCapLane(l), d = Math.abs(g.px - l);
        if (c < 0) continue;
        if (d < bestD - 1e-9) { bestD = d; best = l; id = c; }
      }
      return { lane: best, id: id };
    }
    /* after a capped merge: the pace never closes on a cyclist ahead in the lane (it keeps OV_FOLLOW_GAP units bumper to
       bumper behind the nearest, at its pace); the follow ends when the player steers, no cyclist is left ahead in the lane
       within the overlap lookahead, or the trip ends */
    function ovFollowStep(dt) {
      var ov = g.ov, K = g.cfg, lim = Infinity, ahead = OV.look * ovPace(), i;
      if (g.px === g.lane) {
        for (i = 0; i < g.ents.length; i++) {
          var e = g.ents[i];
          if (!liveEnt(e) || !isVru(e) || !ovCovers(e, g.lane) || e.d < 0) continue;
          var half = (lenOf(e) + K.pLen) / 2;
          if (e.d > half + ahead) continue;
          lim = Math.min(lim, Math.max(0, Math.min(e.v, e.v + (e.d - half - OV_FOLLOW_GAP) * 2)));
        }
      }
      if (lim === Infinity) { ov.follow = -1; emit('overlapFollowEnd', {}); return; }
      if (g.speed > lim) g.speed = lim;
      ovStats('followTime', dt);
    }
    /* the one-word reason a burst cannot start now, or '' (10.1: Kanjo, Zone, Divided, Narrow, Cooling, Empty, Wait) */
    function ovWhy() {
      var ov = g.ov, K = g.cfg, i;
      if (ov.phase !== 'off') return 'On';
      if (ov.charges <= 0) return 'Empty';
      if (g.time < ov.coolUntil) return 'Cooling';
      var dl = ovDeadline();
      if (dl && dl.reason === 'kanjo') return 'Kanjo';
      if (g.yielding || g.inZone || (dl && dl.reason === 'zone')) return 'Zone';
      var reach = OV.merge + ovPace() * (OV.dur + 1);
      for (i = 0; i < OV.blocked.length; i++) {
        var b = OV.blocked[i];
        if (b[2] === 'divided' && g.dist < b[1] && g.dist + reach >= b[0]) return 'Divided';
        if (b[2] === 'narrow' && g.dist < b[1] && g.dist + OV.merge >= b[0]) return 'Narrow';
      }
      if (K.tripLen > 0 && g.dist >= K.tripLen - OV_TERMINUS) return 'Stage';
      if (ovLegal() < 2) return 'Narrow';
      if (g.nitro > 0 || g.verge) return 'Wait';
      /* the move out never passes a vulnerable road user alongside */
      for (i = 0; i < g.ents.length; i++) {
        var e = g.ents[i];
        if (liveEnt(e) && isVru(e) && Math.abs(e.d) < (lenOf(e) + K.pLen) / 2 + 0.3 && e.x > g.px - 0.75) return 'Wait';
      }
      return '';
    }
    g.overlapWhy = function () { return OV ? ovWhy() : 'None'; };
    function ovStart(source) {
      var ov = g.ov, why = ovWhy();
      if (why) { ovStats('refused'); emit('overlapNo', { source: source, reason: why }); return false; }
      ov.phase = 'out'; ov.path = 'time'; ov.reason = ''; ov.t = OV.dur; ov.charges--;
      ov.O = ovLegal(); ov.from = g.lane; ov.target = -1; ov.tx = ov.O; ov.extT = 0; ov.holdT = 0; ov.held = false; ov.open = true;
      ov.startAt = g.time; ov.refunded = false; ov.capped = false; ov.creep = false; ov.follow = -1;
      g.lane = ov.O;
      ovStats('bursts');
      emit('overlap', { source: source, from: ov.from, to: ov.O, dur: OV.dur, charges: ov.charges });
      return true;
    }
    function ovSetTarget(l, why) {
      var ov = g.ov;
      if (l === ov.target) return;
      var was = ov.target;
      ov.target = l;
      if (was >= 0 && l >= 0) { ovStats(why === 'player' ? 'playerTargets' : 'retargets'); emit('overlapTarget', { from: was, to: l, by: why }); }
    }
    function ovPlayerTarget(dir) {
      var ov = g.ov, n = ovLegal(), l = (ov.target >= 0 ? ov.target : ov.O) + dir;
      for (; l >= 0 && l < n; l += dir) if (ovLaneState(l) === 2) { ovSetTarget(l, 'player'); return true; }
      return false;
    }
    function ovGlide(l, open) {
      var ov = g.ov;
      ovSetTarget(l, 'game');
      ov.phase = 'glide'; ov.tx = l; ov.open = !!open;
      if (!open) ovStats('usableMerges');
    }
    function ovHold(kind, dl) {
      var ov = g.ov;
      /* fixes 1 to 3 (AC-9): a hold re-entered from the held glide out of a hold keeps its clock, so the cap counts the whole wait */
      var again = ov.held && ov.phase === 'glide';
      ov.phase = 'hold'; ov.holdKind = kind; ov.holdT = again ? ov.holdT : 0; ov.holdV0 = g.speed; ov.tx = g.px; ov.creep = false;
      /* the stop is over within ease seconds, and always at least spare seconds short of the row */
      var T = dl ? dl.row / Math.max(g.speed, 1e-6) : Infinity;
      ov.easeT = Math.max(C.STEP, Math.min(OV.ease, 2 * (T - OV.spare)));
      ovStats('holds');
      emit('overlapWait', { kind: 'hold', why: kind, lane: g.lane, x: Math.round(g.px * 100) / 100 });
    }
    /* an emergency end: the glide starts on this tick (or the vehicle waits for an open lane while a usable one is still in
       reach, or holds) */
    function ovEmergency(dl) {
      var ov = g.ov, o = ovPick(2, dl);
      if (o >= 0) { ovGlide(o, true); return; }
      if (ovPick(1, dl) >= 0) { ov.phase = 'emwait'; ov.tx = g.px; ovEmWait(dl); return; }
      ovHold('vru', dl);
    }
    function ovEmWait(dl) {
      var ov = g.ov, o = ovPick(2, dl);
      if (o >= 0) { ovGlide(o, true); return; }
      var u = ovPick(1, dl);
      if (u < 0) { ovHold('vru', dl); return; }
      /* the last moment: the usable lane's glide would no longer fit two steps from now, or a hold would no longer fit */
      var T = dl.row / Math.max(g.speed, 1e-6), slack = T - OV.spare - Math.abs(g.px - u) / g.laneRate;
      if (slack < 2 * C.STEP || T < 0.3 + OV.ease) ovGlide(u, false);
    }
    function ovStep(dt) {
      var ov = g.ov, dl = ovDeadline(), ph = ov.phase;
      if (ph === 'out' || ph === 'warn') ov.t -= dt;
      ovStats('burstTime', dt);
      /* an emergency trigger switches every path to the emergency end on this tick (a hold has already stopped) */
      if (dl && ov.path !== 'em' && ph !== 'hold') {
        ov.path = 'em'; ov.reason = dl.reason;
        /* fixes 1 to 3 (AC-7): a pull-in within OV_REFUND s of the start gives the charge back (no cooldown at the end) */
        if (!ov.refunded && g.time - ov.startAt <= OV_REFUND + 1e-9) {
          ov.refunded = true; ov.charges++; ovStats('refunds');
          emit('overlapRefund', { reason: dl.reason, after: Math.round((g.time - ov.startAt) * 1000) / 1000, charges: ov.charges });
        }
        emit('overlapWarn', { path: 'em', reason: dl.reason, row: Math.round(dl.row * 100) / 100, x: Math.round(g.px * 100) / 100 });
        if (ph === 'glide' && ovLaneState(ov.target) === 2 && ovPick(2, dl) >= 0 && Math.abs(g.px - ov.target) / g.laneRate <= dl.row / Math.max(g.speed, 1e-6) - OV.spare) return;
        ovEmergency(dl);
        if (ov.target >= 0 && ov.phase === 'glide') emit('overlapMerge', { to: ov.target, open: ov.open });
        return;
      }
      if (ph === 'out') {
        if (ov.t <= OV.warn) {
          ov.phase = 'warn'; ov.reason = 'time';
          var t0 = ovPick(2, null);
          ov.target = t0;
          emit('overlapWarn', { path: 'time', reason: 'time', to: t0 });
        }
        return;
      }
      if (ph === 'warn') {
        if (ov.target < 0 || ovLaneState(ov.target) !== 2) ovSetTarget(ovPick(2, null), 'game');
        if (ov.t <= 0) {
          if (ov.target >= 0) { ovGlide(ov.target, true); emit('overlapMerge', { to: ov.target, open: true }); }
          else { ov.phase = 'ext'; ov.tx = ov.O; ovStats('extensions'); emit('overlapWait', { kind: 'ext' }); }
        }
        return;
      }
      if (ph === 'ext') {
        ov.extT += dt;
        var oe = ovPick(2, null);
        if (oe >= 0) { ovGlide(oe, true); emit('overlapMerge', { to: oe, open: true }); return; }
        if (ov.extT >= OV.ext) ovHold(ovPick(1, null) >= 0 ? 'blocked' : 'vru', null);
        return;
      }
      if (ph === 'emwait') { ovEmWait(dl); if (ov.phase === 'glide') emit('overlapMerge', { to: ov.target, open: ov.open }); return; }
      if (ph === 'hold') {
        ov.holdT += dt; ovStats('holdTime', dt);
        var oh = ovPick(2, null);
        if (oh >= 0) { ov.held = true; ovGlide(oh, true); emit('overlapMerge', { to: oh, open: true, held: true }); return; }
        var uh = ovPick(1, null);
        if (uh >= 0 && (ov.holdKind === 'vru' || ov.holdT >= OV.hold)) { ov.held = true; ovGlide(uh, false); emit('overlapMerge', { to: uh, open: false, held: true }); return; }
        /* fixes 1 to 3 (AC-9): the cap. Only a cyclist ahead keeps every free lane closed: glide in behind it and follow */
        if (ov.holdT >= OV_HOLD_CAP - 1e-9) {
          var ch = ovCapPick();
          if (ch.lane >= 0) {
            ov.held = true; ov.capped = true; ov.creep = false; ov.follow = ch.id > 0 ? ch.id : -1; ovStats('holdCaps'); ovGlide(ch.lane, false);
            emit('overlapMerge', { to: ch.lane, open: false, held: true, capped: true, follow: ch.id });
          } else if (!ov.creep) { ov.creep = true; ovStats('creeps'); }
        }
        return;
      }
      if (ph === 'glide') {
        /* revalidation, every tick: the target must stay open (or, for a fallback merge, usable) */
        var st = ovLaneState(ov.target);
        /* a capped merge keeps its lane while the lane is still free of the boom and of any cyclist alongside or too close */
        if (ov.capped && ovCapOk(ov.target)) return;
        if (st === 2 || (!ov.open && st === 1)) {
          if (ov.path !== 'em' || ov.held || !dl || Math.abs(g.px - ov.target) / g.laneRate <= dl.row / Math.max(g.speed, 1e-6) - OV.spare + 1e-9) return;
        }
        var dg = ov.held ? null : (ov.path === 'em' ? dl : null);
        var o2 = ovPick(2, dg);
        if (o2 >= 0) { ovSetTarget(o2, 'game'); ov.tx = o2; ov.open = true; return; }
        if (ov.path === 'em' && !ov.held) {
          var u2 = st === 1 ? ov.target : ovPick(1, dg);
          if (u2 >= 0) { if (ov.open) ovStats('usableMerges'); ovSetTarget(u2, 'game'); ov.tx = u2; ov.open = false; return; }
          ovHold('vru', dl); return;
        }
        if (ov.held) {
          var u3 = ovPick(1, null);
          if (u3 >= 0) { ovSetTarget(u3, 'game'); ov.tx = u3; ov.open = false; return; }
          ovHold('vru', null); return;
        }
        /* scheduled path, nothing open: back to lane O and the extension */
        ov.phase = 'ext'; ov.tx = ov.O; ov.target = -1; ovStats('extensions'); emit('overlapWait', { kind: 'ext', back: true });
      }
    }
    /* after the lateral move of a step: settled in the target lane ends the burst, with the grace */
    function ovSettle() {
      var ov = g.ov;
      if (ov.phase !== 'glide' || g.px !== ov.target) return;
      var dl = ovDeadline(), spare = null;
      if (dl && dl.row > 0 && g.speed > 1e-6) spare = Math.round(dl.row / g.speed * 1000) / 1000;
      if (spare !== null && (g.ovStats.minSpare === null || spare < g.ovStats.minSpare)) g.ovStats.minSpare = spare;
      var reason = ov.path === 'em' ? ov.reason : 'time';
      g.ovStats.ends[reason]++; ovStats('settled');
      g.lane = ov.target;
      g.invuln = Math.max(g.invuln, OV.grace);
      ov.graceEnd = g.time + OV.grace;
      emit('overlapEnd', { reason: reason, lane: ov.target, x: Math.round(g.px * 100) / 100, open: ov.open, held: Math.round(ov.holdT * 100) / 100, spare: spare,
        secs: Math.round((g.time - ov.startAt) * 100) / 100, refunded: ov.refunded, capped: ov.capped });
      ov.phase = 'off'; ov.path = ''; ov.reason = ''; ov.target = -1; ov.held = false; ov.capped = false; ov.creep = false;
      /* fixes 1 to 3 (AC-7): a refunded burst costs no cooldown */
      ov.coolUntil = ov.charges > 0 && !ov.refunded ? g.time + OV.cool : 0;
    }

    function endOfTrip() {
      if (g.caught) { gameOver('clamped'); return true; }
      if (g.cfg.tripLen > 0 && g.dist >= g.cfg.tripLen) { gameOver('terminus'); return true; }
      return false;
    }

    /* ---------- one fixed step ---------- */
    g.step = function () {
      if (g.mode !== 'running') return;
      var K = g.cfg;
      var dt = C.STEP;
      if (LN) laneStep();
      updateConditions();
      g.tick++; g.time += dt;
      /* yield zone (phase 3): a nitro running when a zone begins ends there, without smashing anything */
      if (g.yielding && g.nitro > 0) { g.nitro = 0; g.invuln = Math.max(g.invuln, 0.7); emit('nitroEnd', { zone: true }); if (OV) ovNitroGrace(); }
      /* revision 8.2: the overlap state moves before anything else does on this step */
      if (OV && g.ov.phase !== 'off') ovStep(dt);

      var k = g.pace;
      g.baseSpeed = Math.min(K.maxSpeed * k, K.startSpeed * k + g.dist * (K.speedRamp * k));
      var target = g.baseSpeed * (g.nitro > 0 ? K.nitroMult : 1);
      g.speed += (target - g.speed) * Math.min(1, dt * 5);
      /* revision 8.2: the pocket hold eases the vehicle to a stop and holds the world pace at zero, through the glide out
         of the pocket as well (the deadline row comes no closer until the vehicle is settled) */
      if (OV && (g.ov.phase === 'hold' || (g.ov.phase === 'glide' && g.ov.held))) {
        g.speed = g.ov.phase === 'hold' ? g.ov.holdV0 * Math.max(0, 1 - g.ov.holdT / g.ov.easeT) : 0;
        if (g.ov.creep) {
          /* fixes 1 to 3 (AC-9): past the cap, creep on in lane O (and through a held glide that starts from the creep, so the
             lane tests see one pace), short of any deadline row by the spare plus one unit */
          var dlc = ovDeadline(), room = dlc ? dlc.row - OV.spare * ovPace() - 1 : Infinity;
          g.speed = Math.max(0, Math.min(OV_CREEP, room * 2));
        }
      }
      if (OV && g.ov.phase === 'off' && g.ov.follow >= 0) ovFollowStep(dt);
      var dd = g.speed * dt;
      g.dist += dd;
      g.fareAcc += dd;
      if (g.fareAcc >= 1) { var whole = Math.floor(g.fareAcc); g.score += whole; g.fareAcc -= whole; }

      var lvl = Math.floor(g.dist / K.zoneLen);
      if (lvl !== g.level) {
        g.level = lvl;
        if (K.fundiStop) g.forceRepair = true;
        emit('zone', { level: lvl, name: g.zoneName(lvl), speed: Math.round(g.baseSpeed * 100) / 100 });
      }

      if (g.nitro > 0) {
        g.nitro -= dt;
        if (g.nitro <= 0) { g.nitro = 0; g.invuln = Math.max(g.invuln, 0.7); emit('nitroEnd', {}); if (OV) ovNitroGrace(); }
      } else if (g.horn < 1) {
        g.horn = Math.min(1, g.horn + dt * K.hornPassive);
      }
      if (g.horn >= 1 && !g.hornReadyFlag) { g.hornReadyFlag = true; emit('hornReady', {}); }
      if (g.invuln > 0) g.invuln = Math.max(0, g.invuln - dt);
      /* the combo timer is paused inside a yield zone, and (revision 8.1) while the vehicle waits on the verge for the
         merge lane: the wait costs no heart, fare or combo. With no zones and no lane table it always counts.
         Revision 8.2: it keeps running through an overlap burst (the trade, 4.3) and pauses during a pocket hold (6.1). */
      if (g.combo > 0 && !g.yielding && !g.verge && !(OV && (g.ov.phase === 'hold' || g.ov.held))) {
        g.comboTimer -= dt;
        if (g.comboTimer <= 0) { emit('comboEnd', { combo: g.combo }); g.combo = 0; g.comboTimer = 0; }
      }

      var mxm = g.laneRate * dt;
      if (OV && g.ov.phase !== 'off') {
        /* revision 8.2: the move out, the glide and the hold steer to ov.tx at the lane rate */
        g.px += clamp(g.ov.tx - g.px, -mxm, mxm);
        if (g.ov.phase === 'glide') ovSettle();
        if (g.ov.phase !== 'off') { var dlx = ovDeadline(); if (dlx && dlx.row <= 0) g.ovStats.unsettledRows++; }
      } else g.px += clamp(g.lane - g.px, -mxm, mxm);
      g.sinceLane += dt;

      if (g.autopilot) autopilotStep(dt);

      while (g.dist >= g.nextRowAt) { spawnRow(); g.nextRowAt += rowGap(); }

      for (var i = 0; i < g.ents.length; i++) {
        var e = g.ents[i];
        if (e.type === 'boda') {
          updateBoda(e, dt);
          e.d -= (g.speed - e.v) * dt;
        } else {
          e.d -= dd;
        }

        if (OV && g.ov.phase !== 'off') {
          /* revision 8.2: during a burst nothing hits, nothing is smashed, picked up or paid. Anything the vehicle overlaps
             is harmless from then on (as under grace), and nothing passed during the burst pays a near miss later. */
          if (e.type !== 'stage' && e.type !== 'repair') {
            if (!e.hit && !e.gone && !e.scatter && !e.crashed && overlaps(e)) e.hit = true;
            if (e.d < -((lenOf(e) + K.pLen) / 2)) e.nm = true;
          }
          continue;
        }
        if (e.type === 'stage' || e.type === 'repair') {
          if (!e.taken && Math.abs(g.px - e.lane) < 0.62 && Math.abs(e.d) < 1.25) {
            e.taken = true;
            if (e.type === 'repair') {
              if (g.health < K.maxHealth) g.health++;
              g.stats.repairs++;
              g.score += 25;
              emit('repair', { lane: e.lane, health: g.health });
            } else {
              g.combo++;
              g.comboTimer = K.comboTime;
              if (g.combo > g.stats.bestCombo) g.stats.bestCombo = g.combo;
              var mult = Math.min(g.combo, K.comboCap);
              var fare = g.stageFare * mult * (g.nitro > 0 ? 2 : 1);
              g.score += fare;
              g.stats.pickups++;
              g.stats.passengers += e.pax;
              if (g.nitro <= 0) g.horn = Math.min(1, g.horn + K.hornFill);
              emit('pickup', {
                id: e.id, lane: e.lane, d: Math.round(e.d * 100) / 100, px: Math.round(g.px * 100) / 100,
                playerLane: g.lane, fare: fare, combo: g.combo, mult: mult, pax: e.pax, score: g.score
              });
            }
          }
        } else if (!e.hit && !e.gone && !e.scatter && !e.crashed) {
          if (overlaps(e)) {
            /* nitro never smashes a cyclist or a car for pay: contact is an ordinary hit */
            if (g.nitro > 0 && e.kind !== 'cycle' && e.kind !== 'car') {
              e.gone = true; e.hit = true;
              g.stats.smashed++;
              g.score += 10;
              if (e.type === 'boda') { e.gone = false; e.scatter = e.x >= g.px ? 1 : -1; }
              emit('smash', { kind: e.type, id: e.id, lane: e.lane });
            } else if (g.invuln > 0) {
              e.hit = true; /* grace: this obstacle can never hurt later */
            } else {
              hit(e);
              if (g.mode !== 'running') return;
            }
          } else if (!e.nm && e.d < -((lenOf(e) + K.pLen) / 2) && e.d > -3) {
            e.nm = true;
            var wasIn = e.type === 'boda' ? Math.round(e.x) === g.lastLaneFrom : coversLane(e, g.lastLaneFrom);
            /* no near-miss pay for a close pass on a cyclist */
            if (wasIn && e.kind !== 'cycle' && g.sinceLane < 0.6 && g.nitro <= 0 && Math.abs(g.px - entX(e)) < halfW(e) + 1.3) {
              g.stats.nearMiss++;
              g.score += g.nearPay;
              if (g.nitro <= 0) g.horn = Math.min(1, g.horn + 0.06);
              emit('nearMiss', { kind: e.type, id: e.id, lane: e.lane, playerLane: g.lane });
            }
          }
        }
      }

      for (var q, j = g.ents.length - 1; j >= 0; j--) {
        q = g.ents[j];
        if (q.d < -5 || q.d > 30 || q.x < -4 || q.x > 8 || (q.pulled && q.x > q.lane + 1.6)) {
          /* inspection hook: the first checkpoint passed after catchAt stops the vehicle (catchAt 0 = off) */
          if (q.type === 'askari' && q.d < -5) {
            g.kanjoSeen++;
            if (K.catchAt > 0 && !g.caught && g.dist >= K.catchAt) g.caught = true;
          }
          g.ents.splice(j, 1);
        }
      }
      endOfTrip();
    };

    /* ---------- read-only snapshot (deep copy) ---------- */
    function r2(v) { return Math.round(v * 100) / 100; }
    g.snapshot = function () {
      var ents = [];
      for (var i = 0; i < g.ents.length; i++) {
        var e = g.ents[i];
        var o = { id: e.id, type: e.type, lane: e.lane, d: r2(e.d) };
        if (e.type === 'boda') { o.kind = e.kind; o.x = r2(e.x); o.v = r2(e.v); o.signal = e.signal; o.crashed = !!e.crashed; o.scatter = e.scatter || 0; if (e.pulled) o.pulled = true; }
        if (e.type === 'askari') o.span = e.span;
        if (e.type === 'stage' || e.type === 'repair') o.taken = !!e.taken;
        if (e.type === 'stage') o.pax = e.pax;
        if (e.hit) o.hit = true;
        if (e.gone) o.gone = true;
        ents.push(o);
      }
      var snap = {
        version: MR.VERSION, mode: g.mode, seed: g.seed, autopilot: g.autopilot,
        tick: g.tick, time: r2(g.time), dist: r2(g.dist), speed: r2(g.speed), baseSpeed: r2(g.baseSpeed),
        level: g.level, zone: g.zoneName(), score: g.score, best: g.best, newBest: g.newBest,
        health: g.health, maxHealth: g.cfg.maxHealth,
        combo: g.combo, comboTimer: r2(g.comboTimer),
        horn: { meter: r2(g.horn), ready: g.horn >= 1 && g.nitro <= 0, nitro: g.nitro > 0, nitroTime: r2(g.nitro) },
        player: { lane: g.lane, x: r2(g.px), invuln: r2(g.invuln) },
        lanes: LN ? lanesPhys(g.dist) : C.LANES,
        stats: JSON.parse(JSON.stringify(g.stats)),
        inputs: JSON.parse(JSON.stringify(g.inputs)),
        entities: ents,
        eventCount: g.seq
      };
      /* additive and only with the hook on, so a Classic snapshot is unchanged */
      if (g.cfg.endReason) snap.endReason = g.endReason;
      /* revision 8.1, additive and only with a lane table: the next narrowing ahead (or the one the vehicle is in), the
         verge state and the lane counters. snap.lanes above is the lane count at the vehicle. */
      if (LN) {
        var nx = null;
        for (var pi = 0; pi < LN.pinches.length; pi++) {
          var pp = LN.pinches[pi];
          if (g.dist < pp[1]) {
            nx = { index: pi, sign: pp[0] - LN.warn, at: pp[0], ends: pp[0] + LN.taper, runoff: pp[0] + LN.taper + LN.runoff, widens: pp[1],
              dist: r2(Math.max(0, pp[0] - g.dist)), side: 'right', from: laneBase(pp[0]), to: laneBase(pp[0]) - 1,
              signed: g.dist >= pp[0] - LN.warn, narrow: g.dist >= pp[0] + LN.taper };
            break;
          }
        }
        snap.narrowing = nx;
        snap.road = { base: laneBase(g.dist), lanes: lanesPhys(g.dist), spawnLanes: lanesSpawn(g.dist + g.cfg.spawnD), safe: g.safe,
          verge: g.verge, easing: g.easing, stats: JSON.parse(JSON.stringify(g.laneStats)) };
      }
      /* revision 8.2, additive and only with an overlap table: the burst state, the reason a burst cannot start now
         ('' = it can), the time left, the target and the counters */
      if (OV) {
        var ov = g.ov, dlv = ovDeadline();
        snap.overlap = { phase: ov.phase, path: ov.path, reason: ov.reason, why: ovWhy(), charges: ov.charges, max: OV.charges,
          cool: r2(Math.max(0, ov.coolUntil - g.time)), coolMax: OV.cool, t: r2(Math.max(0, ov.t)), dur: OV.dur, warn: OV.warn,
          ext: r2(ov.extT), extMax: OV.ext, hold: r2(ov.holdT), held: ov.held, target: ov.target, laneO: ov.phase !== 'off' ? ov.O : ovLegal(),
          x: r2(g.px), open: ov.open, deadline: dlv ? { reason: dlv.reason, row: r2(dlv.row) } : null,
          divided: OV.blocked.filter(function (b) { return b[2] === 'divided'; }).map(function (b) { return [b[0], b[1]]; }),
          refunded: ov.refunded, capped: ov.capped, creep: ov.creep, follow: ov.follow,
          stats: JSON.parse(JSON.stringify(g.ovStats)) };
      }
      return snap;
    };
    g.events = function (sinceSeq) {
      var out = [];
      sinceSeq = sinceSeq || 0;
      for (var i = 0; i < g.log.length; i++) if (g.log[i].i > sinceSeq) out.push(JSON.parse(JSON.stringify(g.log[i])));
      return out;
    };

    g.reset(1, false);
    return g;
  };
})();
