// Matatu Rush progression plan: design data (single source for the generated tables in GAME-SYSTEM.md).
// PLAN ONLY. Revised 2026-11-10 after Rada's progression research pack arrived
// (/workspace/research/matatu-rush/kenya-matatu-progression-research.md, sections 0-5 plus addenda A, B, C).
// Hub order follows the pack's section A.0 (a DESIGN SUGGESTION there, adopted here as the spine).
// Every KSh value, seat-derived stat, catch chance and penalty in this file is a GAME BALANCING NUMBER.
// None is a real fare, tariff, fine, vehicle price or legal rule. All are UNCONFIRMED defaults pending Ian.
// Revised again 2026-11-10 for the pack's road-surfaces addendum (Ian, 9:52 PM EAT): every route segment has a surface tag.
// Only "the Maragua / Murang'a start roads are murram, some routes are mixed" is Ian's first-hand description.
// Which route carries which tag is a DESIGN SUGGESTION, and every handling number in SURFACES and GRIP is a GUESS.
// Revision 5, 2026-11-11 (Ian's answers of 6:52 AM EAT): a light location factor on kanjo fines (KANJO.locMult), rain mud as a
// scheduled mechanic with a frequency (RAIN_RULE), rural and town traffic (AREAS: bicycles, private cars) and road encounters
// (ENCOUNTERS: animals, herders, crossings, wildlife in the pack's corridors only). Every one of those numbers is a GUESS.
// Revision 6, 2026-11-11 (Ian approved the plan revision at 7:57 AM EAT): time of day per trip (TOD), night light by area and
// by vehicle lamps (NIGHT), wet tarmac on rain trips (WET), highland fog (FOG), Coast heat (HEAT) and the stacking caps (STACK).
// Every number in those blocks is a GUESS for balancing and UNCONFIRMED. No price, base fare, fine multiple, size factor or
// location factor changed. The night premium is a new multiplier on the route fare of one trip.
// Revision 7, 2026-11-11 (Ian's asks of 9:29 AM EAT): the garage screen, then under the working name Gereji, later named Base in revision 7.1 (GARAGE below). New gameplay parts
// (engine, brakes, tyre compounds, suspension, seats and cabin, night lights) and cosmetic looks, each priced as a share of the
// vehicle price like the existing upgrades. Every effect, price share and gate in GARAGE is a GUESS and UNCONFIRMED. With every
// new part at stock the run config is bit-for-bit the revision 6 one (checked by replaying sim/out-rev6). No existing price,
// fare, fine, factor, window or premium changed. The night premium (x1.06, x1.03) is settled by Ian's answer to Q36.
// Revision 7.2, 2026-11-11 (Ian's answers of 13:30 EAT to Q37 and Q38, GAME-SYSTEM 14.1 and 15.3). Q37, no-effect reading:
// Coast heat stays as a visual condition (same routes, same day-only chance, "Hot day" on the route card) but HEAT.pace is 1
// and HEAT.cool.secs is 0 for every class, so a hot trip is the clear day trip. Q38: the reveal floor goes from 0.60 to 0.75,
// rural and country night reveal from 0.70 to 0.785 (0.82 was suggested; 0.82 would break the rule that a fully lit bus on a
// country run still sees unlit hazards later than a town night with average lamps, which allows at most 0.786), and rural and
// country routes get a later play lighting clock (TOD.rural). The revision 7.1 values are kept in REV71 so the simulation can replay
// the saved revision 6 and revision 7 runs exactly (opts.pre72). Every new number is a GUESS. No protected number changed.
'use strict';

// ---------- vehicles ----------
// Capacity (this table), route permission (ROUTES.allow) and visual prestige (NGANYA) are three separate systems.
// rank = size class used by the "vehicle too big for the route" rule.
// lf = load factor on the route fare (14-seater van = 1). cap = fare combo cap (today x9).
// halfW/len/rate map to P_HALF_W / P_LEN / LANE_RATE in js/game.js. top = top speed in sim units (HUD km/h = units * 8).
// hub = hub number where the vehicle goes on sale. release = impound release fee (game number).
const VEHICLES = [
  { id: 'tuk', rank: 1, cls: 'Tuk tuk', seats: '3 paying (driver + 3)', lf: 0.55, cap: 3, halfW: 0.22, len: 1.0, rate: 11, hearts: 3, top: 8.0,
    nitro: null, hornRange: 9, cost: 0, respect: 10, hub: 1, release: 0 },
  { id: 'car', rank: 2, cls: 'Taxi', seats: '5 total, 4 paying', lf: 0.7, cap: 4, halfW: 0.26, len: 1.25, rate: 10, hearts: 3, top: 11.5,
    nitro: { time: 2.0, mult: 1.5 }, hornRange: 9, cost: 12000, respect: 40, hub: 1, release: 1000 },
  { id: 'mpv', rank: 3, cls: '7-seater MPV', seats: '7 total, 6 paying', lf: 0.85, cap: 6, halfW: 0.28, len: 1.4, rate: 9.5, hearts: 3, top: 12.0,
    nitro: { time: 2.3, mult: 1.6 }, hornRange: 9, cost: 45000, respect: 60, hub: 2, release: 2500 },
  { id: 'van', rank: 4, cls: '14-seater van', seats: '14 paying (as modelled)', lf: 1.0, cap: 9, halfW: 0.30, len: 1.5, rate: 9, hearts: 3, top: 12.5,
    nitro: { time: 2.6, mult: 1.65 }, hornRange: 9, cost: 140000, respect: 100, hub: 3, release: 6000 },
  { id: 'minibus', rank: 5, cls: 'Minibus (25 to 33 seats)', seats: '33 in stock form', lf: 1.3, cap: 12, halfW: 0.32, len: 1.65, rate: 8.5, hearts: 4, top: 13.0,
    nitro: { time: 2.8, mult: 1.55 }, hornRange: 10.5, cost: 500000, respect: 160, hub: 4, release: 15000 },
  { id: 'bus', rank: 6, cls: 'Bus (42 seats)', seats: '42', lf: 1.6, cap: 15, halfW: 0.34, len: 1.80, rate: 8.0, hearts: 4, top: 13.5,
    nitro: { time: 3.0, mult: 1.45 }, hornRange: 12, cost: 1200000, respect: 250, hub: 6, release: 25000 }
];

// ---------- road surfaces (pack addendum "road surfaces", Ian 9:52 PM EAT; rain mud from the rural hazards addendum) ----------
// A route is a list of 150-unit segments and each segment has one surface tag: m = murram, t = tarmac, h = highway
// (dual carriageway or superhighway). A route with murram and tarmac segments is "mixed".
// SURFACES.pot multiplies the route's pothole spawn weight on that segment.
// GRIP[vehicle][surface] = { speed, lane, rut }: speed multiplies the vehicle's whole pace on that segment (start, ramp and
// cap, after the vehicle's top-speed cap), lane multiplies the lane change rate, rut = seconds the vehicle is held at RUT_SPEED of its pace after
// a pothole hit on that surface (on top of the lost heart). RAIN is the same for murram segments on a rain-mud trip.
// Rain mud itself never changes tarmac or highway segments. From revision 6 a rain trip also makes those segments wet
// tarmac (WET below), which is a separate, much lighter effect. ALL OF THESE NUMBERS ARE GUESSES FOR BALANCING.
const SURFACES = {
  m: { id: 'murram', name: 'Murram (unpaved laterite dirt)', pot: 1.2 },
  t: { id: 'tarmac', name: 'Tarmac', pot: 1.0 },
  h: { id: 'highway', name: 'Highway (dual carriageway or superhighway)', pot: 0.85 }
};
const RUT_SPEED = 0.6;
const GRIP = {
  tuk:     { m: { speed: 1.00, lane: 1.00, rut: 0 },   t: { speed: 1, lane: 1, rut: 0 }, h: null },
  car:     { m: { speed: 0.94, lane: 0.95, rut: 0.6 }, t: { speed: 1, lane: 1, rut: 0 }, h: { speed: 1.00, lane: 1, rut: 0 } },
  mpv:     { m: { speed: 0.90, lane: 0.92, rut: 0.9 }, t: { speed: 1, lane: 1, rut: 0 }, h: { speed: 1.00, lane: 1, rut: 0 } },
  van:     { m: { speed: 0.82, lane: 0.85, rut: 1.4 }, t: { speed: 1, lane: 1, rut: 0 }, h: { speed: 1.03, lane: 1, rut: 0 } },
  minibus: { m: { speed: 0.72, lane: 0.78, rut: 2.0 }, t: { speed: 1, lane: 1, rut: 0 }, h: { speed: 1.05, lane: 1, rut: 0 } },
  bus:     { m: { speed: 0.64, lane: 0.70, rut: 2.6 }, t: { speed: 1, lane: 1, rut: 0 }, h: { speed: 1.06, lane: 1, rut: 0 } }
};
const RAIN = { // murram segments only, replaces GRIP[v].m on a rain-mud trip
  tuk: { speed: 0.92, lane: 0.92, rut: 0.5 }, car: { speed: 0.84, lane: 0.86, rut: 1.0 }, mpv: { speed: 0.78, lane: 0.82, rut: 1.4 },
  van: { speed: 0.68, lane: 0.72, rut: 2.1 }, minibus: { speed: 0.56, lane: 0.62, rut: 3.0 }, bus: { speed: 0.48, lane: 0.54, rut: 3.9 }
};
const RAIN_POT = 1.15; // extra pothole and rut weight on murram in rain (puddles hide them)
// Rain frequency (GUESS, revision 5). The first rain trip is scripted: the first licensed trip on firstRoute. After that,
// every trip on a route with at least one murram segment is a rain trip with this chance, rolled from the trip seed on its
// own stream (RAIN_RULE.stream), so replays stay deterministic. Until revision 6 rain never applied to a route with no murram.
// From revision 6 the same roll, at the same chance, is made on every route once the first rain trip has happened: on a
// route with no murram a rain trip means wet tarmac only (WET below). The murram rule and its numbers are unchanged.
const RAIN_RULE = { chance: 0.20, firstRoute: 'h1b', stream: 0x7a1d3c55 };
// Surface rule for licences (GAME RULE, not law): a route with any murram licenses nothing above the 7-seater MPV,
// a route with any highway licenses nothing below the 14-seater van, and the minibus and bus need a route with no murram.
const MURRAM_MAX_RANK = 3, HIGHWAY_MIN_RANK = 4;

// ---------- hubs (pack section A.0 order; a branching unlock order, not a travel itinerary) ----------
// reachedBy = link route whose first completed trip unlocks the hub. stagePermit = one-off county stage permit price.
const HUBS = [
  { n: 1, id: 'H1', name: 'Maragua area', region: "Murang'a County, rural", reachedBy: null, stagePermit: 3000 },
  { n: 2, id: 'H2', name: "Murang'a town", region: "Murang'a County", reachedBy: 'x12', stagePermit: 8000 },
  { n: 3, id: 'H3', name: 'Thika', region: 'Kiambu County', reachedBy: 'x23', stagePermit: 20000 },
  { n: 4, id: 'H4', name: 'Nairobi', region: 'Nairobi City County', reachedBy: 'x34', stagePermit: 120000 },
  { n: 5, id: 'H5', name: 'Naivasha', region: 'Rift Valley', reachedBy: 'x45', stagePermit: 90000 },
  { n: 6, id: 'H6', name: 'Nakuru', region: 'Rift Valley', reachedBy: 'x56', stagePermit: 110000 },
  { n: 7, id: 'H7', name: 'Eldoret', region: 'Western highlands', reachedBy: 'x67', stagePermit: 130000 },
  { n: 8, id: 'H8', name: 'Kisumu', region: 'Lake region', reachedBy: 'x68', stagePermit: 150000 },
  { n: 9, id: 'H9', name: 'Mombasa', region: 'Coast', reachedBy: 'x49', stagePermit: 90000 }
];

// ---------- routes ----------
// hub = hub the route belongs to (for a link: the hub it departs from). kind: local | link | branch (optional side route).
// tier = kanjo enforcement tier 0..4 (game rule). fare = BASE_FARE. start/max/ramp = START_SPEED / MAX_SPEED / SPEED_RAMP.
// wPot/wBoda/wAsk scale spawn weights. lBias is added to the spawn difficulty level. segs = 150-unit segments per trip.
// allow = vehicle classes the route licence covers (GAME RULE, not law). needs = [routeId, completed trips] pairs.
// permit = route licence price. respect = mtaa respect gained when the licence is bought.
// surf = one letter per segment (m murram, t tarmac, h highway), in driving order from the route's home stage.
function R(id, hub, kind, name, surf, tier, fare, segs, start, max, w, lBias, allow, needs, permit, respect, to) {
  if (surf.length !== segs) throw new Error(id + ': surface string must have one letter per segment');
  return { id, hub, kind, name, surf, tier, fare, segs, start, max, ramp: segs >= 6 ? 0.005 : 0.006, wPot: w[0], wBoda: w[1], wAsk: w[2], lBias, allow, needs, permit, respect, to: to || null, optional: kind === 'branch' };
}
// wBoda is the route's base traffic weight (before revision 5 it was the boda weight). traffic(r) below splits it into
// bodas, bicycles and private cars by the route's area class.
const ROUTES = [
  // Hub 1: Maragua area
  R('h1a', 1, 'local', 'Brown Village loop (fictional village near Maragua)', 'mmm', 0, 36, 3, 4.5, 8.5, [1.0, 0.5, 0], 0, ['tuk', 'car'], [], 0, 20),
  R('h1b', 1, 'local', 'Maragua market run', 'mmt', 1, 38, 3, 5.0, 9.0, [1.0, 0.7, 0.2], 0, ['tuk', 'car', 'mpv'], [['h1a', 3]], 4000, 20),
  R('x12', 1, 'link', "Maragua to Murang'a town (B25 corridor)", 'mmtt', 1, 42, 4, 5.0, 9.5, [1.0, 0.8, 0.3], 0, ['car', 'mpv'], [['h1b', 3]], 8000, 30, 2),
  // Hub 2: Murang'a town
  R('h2a', 2, 'local', "Murang'a town circuit", 'tttt', 2, 44, 4, 5.0, 9.5, [1.1, 0.9, 0.5], 0, ['tuk', 'car', 'mpv'], [['x12', 1]], 10000, 25),
  R('h2b', 2, 'local', "Murang'a hill run (Kangema side)", 'tmmm', 1, 47, 4, 5.0, 10.0, [1.1, 0.6, 0.3], 0, ['tuk', 'car', 'mpv'], [['h2a', 3]], 14000, 25),
  R('x23', 2, 'link', "Murang'a to Thika via Kenol (B25, A2)", 'tttt', 2, 50, 4, 5.5, 11.0, [1.0, 1.0, 0.6], 0, ['mpv', 'van'], [['h2a', 3]], 25000, 40, 3),
  // Hub 3: Thika
  R('h3a', 3, 'local', 'Thika town: Main Bus Park to Makongeni', 'tttt', 2, 54, 4, 5.5, 10.5, [1.0, 1.1, 0.8], 0, ['car', 'mpv', 'van'], [['x23', 1]], 25000, 30),
  R('h3b', 3, 'local', 'Thika: Garissa Road side', 'tttt', 2, 57, 4, 6.0, 11.5, [1.1, 0.9, 0.6], 0, ['mpv', 'van'], [['h3a', 3]], 30000, 30),
  R('x34', 3, 'link', 'Thika to Nairobi (Thika Superhighway, A2S)', 'hhhhh', 3, 62, 5, 6.0, 12.5, [0.95, 1.0, 0.8], 0, ['van', 'minibus'], [['h3a', 4]], 70000, 50, 4),
  // Hub 4: Nairobi
  R('h4a', 4, 'local', 'Nairobi CBD circuit (Tom Mboya St, Moi Avenue)', 'tttt', 4, 68, 4, 5.5, 12.5, [1.0, 1.0, 1.2], 0, ['van', 'minibus'], [['x34', 1]], 60000, 40),
  R('h4b', 4, 'local', 'Nairobi east: CBD to Umoja', 'ttttt', 3, 74, 5, 6.0, 12.5, [1.0, 1.2, 1.0], 0, ['van', 'minibus', 'bus'], [['h4a', 3]], 80000, 35),
  R('h4c', 4, 'local', 'Nairobi west: Kencom to Kawangware (Ngong Road zone)', 'ttttt', 3, 80, 5, 6.0, 12.5, [1.0, 1.2, 1.0], 1, ['van', 'minibus'], [['h4a', 3]], 90000, 35),
  R('h4d', 4, 'local', 'Nairobi south: Railways to Rongai', 'ttttt', 3, 86, 5, 6.5, 13.0, [0.9, 1.2, 1.1], 1, ['van', 'minibus', 'bus'], [['h4b', 3]], 110000, 40),
  R('h4e', 4, 'local', 'Nairobi south-east: Embakasi side (Mombasa Road, Expressway zones)', 'ttthhh', 3, 92, 6, 7.0, 13.5, [0.9, 1.0, 1.2], 1, ['minibus', 'bus'], [['h4c', 3]], 130000, 40),
  R('x45', 4, 'link', 'Nairobi to Naivasha (A8, Waiyaki Way zone)', 'tttttt', 3, 96, 6, 7.0, 13.5, [1.0, 0.8, 0.9], 1, ['van', 'minibus', 'bus'], [['h4c', 4]], 300000, 60, 5),
  // Hub 5: Naivasha
  R('h5a', 5, 'local', 'Naivasha town to Karagita', 'tttt', 2, 100, 4, 5.5, 11.0, [1.1, 1.1, 0.6], 1, ['mpv', 'van', 'minibus'], [['x45', 1]], 150000, 35),
  R('h5b', 5, 'local', 'Naivasha South Lake long run', 'ttttt', 1, 104, 5, 6.0, 12.0, [1.3, 0.8, 0.4], 1, ['van', 'minibus'], [['h5a', 3]], 170000, 35),
  R('x56', 5, 'link', 'Naivasha to Nakuru via Gilgil (A8)', 'tttttt', 2, 114, 6, 7.0, 13.5, [1.1, 0.7, 0.9], 1, ['van', 'minibus', 'bus'], [['h5a', 4]], 400000, 60, 6),
  // Hub 6: Nakuru (the western fork)
  R('h6a', 6, 'local', 'Nakuru CBD to Free Area and Lanet', 'tttt', 3, 118, 4, 6.0, 12.0, [1.0, 1.1, 1.0], 1, ['van', 'minibus'], [['x56', 1]], 200000, 40),
  R('h6b', 6, 'local', 'Nakuru to Bahati', 'ttttt', 2, 120, 5, 6.5, 12.5, [1.2, 0.8, 0.6], 1, ['van', 'minibus', 'bus'], [['h6a', 3]], 220000, 40),
  R('x67', 6, 'link', 'Nakuru to Eldoret (A8 via Mau Summit)', 'ttttttt', 2, 126, 7, 7.0, 13.5, [1.1, 0.7, 0.9], 1, ['van', 'minibus', 'bus'], [['h6a', 4]], 550000, 70, 7),
  // Hub 7: Eldoret (branch 1 of the fork)
  R('h7a', 7, 'local', 'Eldoret CBD to Langas', 'tttt', 3, 136, 4, 6.0, 12.0, [1.0, 1.2, 1.0], 1, ['van', 'minibus'], [['x67', 1]], 260000, 45),
  R('h7b', 7, 'local', 'Eldoret to Huruma and Kimumu', 'ttttt', 2, 132, 5, 6.5, 12.5, [1.0, 1.0, 0.8], 2, ['van', 'minibus', 'bus'], [['h7a', 3]], 280000, 45),
  // Branch 2 of the fork: departs from Nakuru (hub 6), opens after the Eldoret chapter
  R('x68', 6, 'link', 'Nakuru to Kisumu (A8, then A12 via Kericho)', 'ttttttt', 2, 144, 7, 7.0, 13.5, [1.1, 0.8, 0.9], 1, ['van', 'minibus', 'bus'], [['h7a', 4], ['x67', 2]], 650000, 80, 8),
  // Hub 8: Kisumu
  R('h8a', 8, 'local', 'Kisumu: Bus Park to Kondele and Manyatta', 'tttt', 3, 150, 4, 6.0, 12.0, [0.9, 1.3, 1.0], 1, ['van', 'minibus'], [['x68', 1]], 300000, 45),
  R('h8b', 8, 'local', 'Kisumu to Kibos', 'ttttt', 2, 146, 5, 6.5, 12.5, [1.1, 1.0, 0.7], 2, ['van', 'minibus', 'bus'], [['h8a', 3]], 320000, 45),
  // Coast link: departs from Nairobi (hub 4), opens after the Kisumu chapter
  R('x49', 4, 'link', 'Nairobi to Mombasa (A8, formerly A109)', 'hhtttttt', 3, 156, 8, 7.0, 14.0, [1.0, 0.6, 1.0], 2, ['van', 'minibus', 'bus'], [['h8a', 4], ['h4e', 3]], 900000, 100, 9),
  // Hub 9: Mombasa
  R('h9a', 9, 'local', 'Mombasa island tuk tuk loop', 'tttt', 3, 400, 4, 5.0, 9.0, [0.8, 1.5, 0.8], 1, ['tuk'], [['x49', 1]], 350000, 50),
  R('h9b', 9, 'local', 'Mombasa north: Nyali Bridge to Bamburi and Mtwapa', 'tttttt', 3, 164, 6, 6.5, 13.0, [0.9, 1.2, 1.1], 2, ['van', 'minibus', 'bus'], [['h9a', 2]], 450000, 60),
  // Optional side branches (not core hubs, not on the reference purchase path)
  R('b2k', 2, 'branch', 'Kenol to Makuyu market branch', 'tmm', 1, 48, 3, 5.0, 10.0, [1.1, 0.7, 0.3], 0, ['car', 'mpv'], [['x23', 2]], 12000, 10),
  R('b4k', 4, 'branch', 'Nairobi to Kiambu town (Kiambu Road, B32 corridor)', 'tttt', 3, 78, 4, 6.0, 12.5, [1.0, 1.0, 1.0], 0, ['van', 'minibus'], [['h4a', 2]], 90000, 15),
  R('b4m', 4, 'branch', "Nairobi to Murang'a direct (A2S, A2, B25)", 'hhhttt', 2, 84, 6, 6.5, 13.0, [1.0, 0.9, 0.7], 0, ['van', 'minibus'], [['h4a', 2]], 110000, 15),
  R('b8k', 8, 'branch', 'Kisumu to Kakamega', 'ttttt', 2, 148, 5, 6.5, 13.0, [1.2, 0.8, 0.7], 2, ['van', 'minibus'], [['h8a', 2]], 300000, 20),
  R('b9m', 9, 'branch', 'Mombasa to Malindi', 'tttttt', 2, 166, 6, 7.0, 13.5, [1.0, 0.7, 0.8], 2, ['van', 'minibus', 'bus'], [['h9b', 2]], 420000, 20)
];

// ---------- traffic by area (revision 5; Ian, 11 Nov 2026: rural roads have fewer cars and more bicycles) ----------
// Each area class multiplies the route's base traffic weight (wBoda) into three spawn weights: bodas, bicycles (independent
// cyclists, not boda riders) and private cars. Bicycles are vulnerable road users. ALL WEIGHTS ARE GUESSES, not traffic counts.
// Rules on top: a route that is all murram has no private cars, and a route with any highway segment has no bicycles.
const AREAS = {
  rural:   { name: 'Rural murram or mixed road', boda: 0.80, cycle: 0.50, car: 0.05 },
  country: { name: 'Country tarmac run out of a town', boda: 0.80, cycle: 0.25, car: 0.15 },
  town:    { name: 'Town or city street outside Nairobi', boda: 0.85, cycle: 0.08, car: 0.15 },
  city:    { name: 'Nairobi estate route', boda: 0.75, cycle: 0.03, car: 0.30 },
  cbd:     { name: 'Nairobi city centre', boda: 0.70, cycle: 0.00, car: 0.40 },
  trunk:   { name: 'Trunk road between hubs', boda: 0.80, cycle: 0.02, car: 0.20 }
};
const COUNTRY_ROUTES = ['h5b', 'h6b', 'h8b'];
// Revision 8.1 (Ian, 11 November 2026; 8.1 Q1 closed 12 November 2026): rural lane counts. One lane tag per 150-unit segment
// beside the surface tag: '3' three lanes, 'n' three lanes with one 2-lane pinch, '2' two lanes, '4' (or no tag) four lanes.
// Only the five rural routes carry tags. The country tarmac runs (h5b, h6b, h8b) and every town, city, trunk and highway
// route stay at 4 lanes, so the minibus and bus never drive a narrowed road. One pinch, in units into its segment: sign at
// pinchAt - warn, taper pinchAt to pinchAt + taper, run-off for `runoff` more units, widening at pinchAt + pinchLen.
// dens = the per-lane spawn rule on 3-lane (l3) and 2-lane (l2) rows; askExtra = the extra checkpoint weight for the rows
// that become pothole rows under the strict 1-lane boom rule. Every number is a GUESS for balancing.
const LANES = {
  warn: 30, warnSecs: 3.0, taper: 14, runoff: 14, pinchAt: 60, pinchLen: 45,
  tags: { h1a: '3n3', h1b: 'nn3', x12: 'nn33', h2b: '3nnn', b2k: '3nn' },
  dens: { hazard: { l2: 0.5, l3: 0.75 }, stage: { l2: 0.75, l3: 0.875 }, traffic: { l2: 0.5, l3: 0.75 } },
  askExtra: 1.15, askShareMin: 0.3, boomHalfW1: 0.46
};
// the lane map of a route for the harness (cfg.LANEMAP), or null for a 4-lane route. c is the finished config: the warning
// is at least 30 units and at least 3.0 s at the top pace of this vehicle on this route.
function laneMap(r, c) {
  const t = LANES.tags[r.id];
  if (!t) return null;
  if (t.length !== r.segs || !/^[3n]+$/.test(t)) throw new Error(r.id + ': lane tags must be one of 3 or n per segment');
  const narrows = [];
  t.split('').forEach((ch, i) => { if (ch === 'n') { const p = i * 150 + LANES.pinchAt; narrows.push([p, p + LANES.pinchLen]); } });
  // the warning: 30 units, or more where 3.0 s at the top pace on the warning stretch [p - warn, p] needs it (the build's
  // MR.laneWarnMin). A pinch is on murram, where no class holds more than its route pace, so this is 30 unless tuning lifts it.
  let warn = LANES.warn;
  for (let it = 0; it < 6; it++) {
    let w2 = warn;
    for (const [p] of narrows) {
      let k = 0;
      for (let i = Math.max(0, Math.floor((p - warn) / 150)); i <= Math.floor(p / 150); i++) k = Math.max(k, c.SURF[Math.min(c.SURF.length - 1, i)].speed);
      w2 = Math.max(w2, LANES.warnSecs * c.MAX_SPEED * k);
    }
    if (w2 <= warn) break;
    warn = w2;
  }
  warn = Math.max(LANES.warn, Math.ceil(warn * 100) / 100);
  const out = narrows.length * (LANES.pinchLen + warn);
  return { B: 3, narrows, warn, taper: LANES.taper, runoff: LANES.runoff, dens: LANES.dens,
    askBoost: LANES.askExtra / Math.max(LANES.askShareMin, 1 - out / tripLen(r)) };
}
const TRUNK_BRANCHES = ['b4m', 'b8k', 'b9m'];
function areaOf(r) {
  if (r.surf.includes('m')) return 'rural';
  if (r.id === 'h4a') return 'cbd';
  if (r.kind === 'link' || TRUNK_BRANCHES.includes(r.id)) return 'trunk';
  if (r.hub === 4) return 'city';
  if (COUNTRY_ROUTES.includes(r.id)) return 'country';
  return 'town';
}
function traffic(r, night) { // spawn weights for the three kinds of moving traffic on route r (night = a full night trip, revision 6)
  const a = AREAS[areaOf(r)], r2 = x => Math.round(x * 100) / 100;
  const t = { area: areaOf(r), boda: r2(r.wBoda * a.boda), cycle: r.surf.includes('h') ? 0 : r2(r.wBoda * a.cycle * (night ? NIGHT.cycleMult : 1)), car: /^m+$/.test(r.surf) ? 0 : r2(r.wBoda * a.car) };
  t.total = r2(t.boda + t.cycle + t.car);
  return t;
}
// NPC kinds on the existing boda entity (see harness.cjs). Speeds are sim units (HUD km/h = units * 8). GUESS.
const NPC = {
  cycle: { vMin: 1.1, vRange: 0.5, halfW: 0.2, len: 1.0 },   // slow, rides in one of the two outer lanes, never weaves
  car:   { vMin: 3.4, vRange: 1.0, halfW: 0.3, len: 1.5 }    // van-sized hitbox, holds its line
};
// Contact with a vulnerable road user (in the simulation: a cyclist). Never a reward. GAME RULE, numbers GUESS.
// hold = seconds the vehicle is kept at holdSpeed of its pace (the non-graphic delay; a slow-down, not a stop). dent = trust lost (respect dent, 2.3).
const VRU = { hold: 2.5, holdSpeed: 0.3, dent: 2 };

// ---------- road encounters (pack addendum "Rural road hazards and animals"; avoid, observe, never collect) ----------
// An encounter is a signed yield zone: the game slows the vehicle to `slow` of its pace for `secs` seconds while the road
// clears. Two kinds, not interchangeable (GAME-SYSTEM 5.10): slow > 0 is a SLOW-DOWN ZONE, the vehicle keeps rolling and
// there is no hold line (school and wildlife crossings included); slow === 0 is a FULL STOP at a hold line (elephants only).
// Comment-only clarification in review loop 1: no value or name below changed, so sim/out is still this file's output. where: 'm' = on a murram segment, 'any' = anywhere from 10% to 90% of the trip.
// zone = where the kind may be placed at all. Chances per route are in ENC below. ALL NUMBERS ARE GUESSES, NOT A CENSUS.
const ENCOUNTERS = {
  herd:     { name: 'Herd crossing with a herder (cows or goats, sheep as variety)', zone: 'Rural start area only (Maragua and Murang\'a feeders)', slow: 0.35, secs: 4.0, where: 'm' },
  small:    { name: 'Small animals at a homestead (chickens, a dog)', zone: 'Rural start area only', slow: 0.60, secs: 2.0, where: 'm' },
  cart:     { name: 'Donkey cart (rural) or handcart (market streets), slow traffic with a handler', zone: 'Rural start area, market streets', slow: 0.50, secs: 3.0, where: 'any' },
  school:   { name: 'School crossing', zone: 'Settlements in the first three hubs', slow: 0.30, secs: 4.0, where: 'any' },
  market:   { name: 'Market-day crowd and roadside loading', zone: 'Market routes in the start area', slow: 0.45, secs: 5.0, where: 'any' },
  bump:     { name: 'Speed bump before a settlement or school', zone: 'Settlements in the first three hubs', slow: 0.50, secs: 1.2, where: 'any' },
  wildlife: { name: 'Wildlife crossing (zebra or giraffe; a hippo as a rare lake-side variant)', zone: 'Naivasha and South Lake only', slow: 0.25, secs: 5.0, where: 'any' },
  baboon:   { name: 'Baboons at the roadside (slow zone, no feeding)', zone: 'Nairobi to Nakuru corridor only (Maai Mahiu, Gilgil)', slow: 0.50, secs: 3.0, where: 'any' },
  elephant: { name: 'Elephants on the highway (full stop at a hold line, long warning)', zone: 'Tsavo and Voi stretch of the Nairobi to Mombasa link only', slow: 0.00, secs: 6.0, where: 'any' }
};
// Chance per trip that each kind appears on a route (independent rolls from the trip seed, own stream). GUESS.
const ENC = {
  h1a: { herd: 0.30, small: 0.30, cart: 0.15 },
  h1b: { herd: 0.25, small: 0.20, cart: 0.20, market: 0.15, school: 0.25, bump: 1.0 },
  x12: { herd: 0.20, small: 0.10, cart: 0.15 },
  h2a: { school: 0.25, bump: 1.0, cart: 0.15 },
  h2b: { herd: 0.30, small: 0.25, cart: 0.15 },
  b2k: { herd: 0.25, small: 0.20, market: 0.15 },
  x23: { school: 0.20, bump: 1.0 },
  h3a: { school: 0.20, bump: 1.0 },
  h4b: { cart: 0.20 },
  h4d: { cart: 0.15 },
  x45: { baboon: 0.10 },
  h5a: { wildlife: 0.10 },
  h5b: { wildlife: 0.15 },
  x56: { baboon: 0.15 },
  x49: { elephant: 0.10 }
};
const ENC_STREAM = 0x2f6e2b1;
function encounters(r) { return ENC[r.id] || {}; }

// ---------- revision 6: time of day, night, wet tarmac, highland fog, Coast heat, stacking (ALL GUESS, UNCONFIRMED) ----------
// Time of day is a condition of one trip, rolled from the trip seed on its own stream and shown on the route card as a
// departure time. The game has no calendar and no season. The sun times are a GAME DEFAULT: one fixed pair for every hub,
// chosen inside the small range published for Nairobi in 2026 (GAME-SYSTEM 5.11). bands = departure bands in clock order
// with their share of trips. light: day | dawn | dusk | night. A dawn trip runs from night light to day light across the
// trip, a dusk trip the other way, so there is never an instant switch. The first `dayFirst.runs` trips on `dayFirst.route`
// are always day trips (GAME RULE), so nobody's first minutes are in the dark.
const TOD = {
  stream: 0x3c6ef372, sunrise: '06:30', sunset: '18:40',
  bands: [
    { id: 'predawn', name: 'Before dawn', from: '05:00', to: '06:10', light: 'night', p: 0.04 },
    { id: 'dawn', name: 'Dawn', from: '06:10', to: '06:50', light: 'dawn', p: 0.08 },
    { id: 'day', name: 'Day', from: '06:50', to: '18:20', light: 'day', p: 0.60 },
    { id: 'dusk', name: 'Dusk', from: '18:20', to: '19:00', light: 'dusk', p: 0.10 },
    { id: 'evening', name: 'Evening', from: '19:00', to: '23:00', light: 'night', p: 0.16 },
    { id: 'late', name: 'Late night', from: '23:00', to: '05:00', light: 'night', p: 0.02 }
  ],
  dayFirst: { route: 'h1a', runs: 3 },
  // Revision 7.2 (Q38, GUESS): a play lighting clock for rural and country routes. Sunset is later and sunrise earlier, so the
  // night starts later and ends sooner. The dawn and dusk bands are recentred on this pair and stay 40 minutes long. The share
  // of each band is exactly the Q36 share above (the departure mix is not retuned). This is a PLAY CHOICE for readability: it
  // is not a claim that the real sun sets later in the countryside. Kenya is near the equator and rural against town does not
  // change the sun. Towns, cities, Nairobi and the trunk links keep the default pair above, which sits in the published
  // Nairobi 2026 range (GAME-SYSTEM 5.11).
  rural: {
    areas: ['rural', 'country'], sunrise: '06:15', sunset: '18:55',
    bands: [
      { id: 'predawn', name: 'Before dawn', from: '05:00', to: '05:55', light: 'night', p: 0.04 },
      { id: 'dawn', name: 'Dawn', from: '05:55', to: '06:35', light: 'dawn', p: 0.08 },
      { id: 'day', name: 'Day', from: '06:35', to: '18:35', light: 'day', p: 0.60 },
      { id: 'dusk', name: 'Dusk', from: '18:35', to: '19:15', light: 'dusk', p: 0.10 },
      { id: 'evening', name: 'Evening', from: '19:15', to: '23:00', light: 'night', p: 0.16 },
      { id: 'late', name: 'Late night', from: '23:00', to: '05:00', light: 'night', p: 0.02 }
    ]
  }
};
// the lighting clock of a route: the rural one on rural and country routes (revision 7.2), else the default pair
function clockOf(r) { return r && TOD.rural.areas.includes(areaOf(r)) ? TOD.rural : TOD; }
// r is optional. The band shares and their order are the same on both clocks, so the light drawn from u never depends on r.
function todOf(u, r) { const bands = clockOf(r).bands; let a = 0; for (const b of bands) { a += b.p; if (u < a) return b; } return bands[2]; }
function lightShare(light) { return TOD.bands.filter(b => b.light === light).reduce((a, b) => a + b.p, 0); }
// night level at the start and end of a trip (0 = full day light, 1 = full night). It moves in a straight line with distance.
const LIGHT_RAMP = { day: [0, 0], night: [1, 1], dusk: [0, 1], dawn: [1, 0] };
// NIGHT.area[class] = what full night costs a vehicle with average lamps on a route of that area class (AREAS above):
// reveal = share of the day reveal distance at which an UNLIT object (pothole, unlit cyclist, animal) becomes visible,
// pace = share of the day pace. Rural and country roads have no street lights, so they are darkest. Towns and Nairobi keep
// more ambient light. lamp[vehicle] scales both losses (weak lamps lose more, strong lamps less). premium = multiplier on
// the route fare of that one trip (stage fares, trip bonus, near-miss pay, and the base of any kanjo fine on that trip).
// cycleMult = bicycles on the road at full night against day. noEnc = encounter kinds that never occur on a night trip.
// Revision 7.2 (Q38, GUESS): rural and country reveal 0.70 to 0.785. Still below the town 0.85, and with the best lamps on the
// best-lit class still below a town night with average lamps. Pace is unchanged. Trunk links are unchanged at 0.75.
// With the 0.75 reveal floor a stock tuk tuk sits on the floor on a rural night, and fully lit it is just above it.
const NIGHT = {
  area: { rural: { reveal: 0.785, pace: 0.90 }, country: { reveal: 0.785, pace: 0.90 }, trunk: { reveal: 0.75, pace: 0.92 },
    town: { reveal: 0.85, pace: 0.95 }, city: { reveal: 0.90, pace: 0.97 }, cbd: { reveal: 1.00, pace: 0.98 } },
  lamp: { tuk: 1.3, car: 1.1, mpv: 1.0, van: 1.0, minibus: 0.9, bus: 0.8 },
  premium: { day: 1.00, dawn: 1.03, dusk: 1.03, night: 1.06 },
  cycleMult: 0.5, noEnc: ['school', 'market'], litCycleShare: 0.5
};
function fareFactor(tod) { return NIGHT.premium[tod || 'day']; }
// up (revision 7) = the vehicle's Base tiers. Night lights scale the stock lamp factor down (lampFactor below). No up = stock.
// pre = true (revision 7.2) reads the revision 7.1 area table instead, for the replays only.
function nightLoss(r, v, up, pre) { const ar = areaOf(r), a = (pre && REV71.nightArea[ar]) || NIGHT.area[ar], k = lampFactor(v, up); return { pace: (1 - a.pace) * k, reveal: (1 - a.reveal) * k }; }
// Wet tarmac: on a rain trip every tarmac and highway segment is wet. speed and lane multiply the vehicle's dry handling on
// that segment (so the highway bonus is kept and then reduced). zone = a yield zone that starts on a wet segment lasts this
// much longer (the game's stand-in for a longer braking distance: it has no brake). Bigger vehicles lose more, as in 3.4.
const WET = {
  speed: { tuk: 0.97, car: 0.96, mpv: 0.95, van: 0.94, minibus: 0.92, bus: 0.90 },
  lane: { tuk: 0.96, car: 0.95, mpv: 0.94, van: 0.93, minibus: 0.91, bus: 0.89 },
  zone: 1.25
};
// Highland fog: a trip condition on three routes only, on the marked segments ('1'). reveal = share of the day reveal
// distance for EVERY road object inside the fog with average lamps, pace = share of pace. Both losses are scaled by the lamp
// factor above. Placement is a DESIGN SUGGESTION; no source read for this plan documents fog on any of these roads.
const FOG = { stream: 0x1b873593, chance: 0.20, reveal: 0.75, pace: 0.90,
  segs: { h2b: '0111', x67: '0011100', x68: '0110000' } };
function fogLoss(v, up) { const k = lampFactor(v, up); return { pace: (1 - FOG.pace) * k, reveal: (1 - FOG.reveal) * k }; }
// Coast heat: a trip condition on the long Coast runs, day trips only, rolled and shown ("Hot day" on the route card, haze and
// a warm grade) on the marked segments. Revision 7.2 (Q37, no-effect reading of Ian's 13:30 EAT answer): heat is VISUAL ONLY.
// pace = 1 and cool.secs = 0 for every class, so a hot trip changes no pace, lane, reveal, fare or heart and has no cooling
// slow-down. cool.slow is kept only so the shape of the table is unchanged; with no seconds it never applies. The island tuk
// tuk loop has no heat at all. No health claim is made or implied. The revision 6 to 7.1 cost is kept in REV71 for replays.
const HEAT = { stream: 0x68e31da4, chance: 0.20, segs: { x49: '00000111', h9b: '111111', b9m: '111111' },
  pace: { tuk: 1, car: 1, mpv: 1, van: 1, minibus: 1, bus: 1 },
  cool: { slow: 0.5, secs: { tuk: 0, car: 0, mpv: 0, van: 0, minibus: 0, bus: 0 } } };
// Stacking caps. The pace multipliers of night, wet tarmac, fog and heat multiply, and their product is never allowed
// below paceFloor. The reveal shares of night and fog multiply and are never allowed below revealFloor of the day reveal
// distance. Rain mud is a surface state with its own handling table (RAIN), so it sits outside the pace cap.
// Revision 7.2 (Q38, GUESS): revealFloor 0.60 to 0.75. The pace floor is unchanged.
const STACK = { paceFloor: 0.80, revealFloor: 0.75 };
// The revision 6 to 7.1 values that revision 7.2 changed, kept only so the simulation can replay the saved revision 6 and 7
// runs exactly (config opts.pre72). The game never uses them.
const REV71 = {
  heat: { pace: { tuk: 1, car: 1, mpv: 0.99, van: 0.985, minibus: 0.975, bus: 0.965 }, cool: { slow: 0.5, secs: { tuk: 0, car: 0, mpv: 1.5, van: 2, minibus: 3, bus: 4 } } },
  nightArea: { rural: { reveal: 0.70, pace: 0.90 }, country: { reveal: 0.70, pace: 0.90 } },
  stack: { paceFloor: 0.80, revealFloor: 0.60 },
  sunrise: '06:30', sunset: '18:40'
};
// L = { pace, reveal } night losses for this route and vehicle, s = one segment entry of config().SURF, n = night level 0..1.
// F = the floors to use (config().FLOORS); absent = STACK.
function stack(L, s, n, F) {
  F = F || STACK;
  const fr = s.fogReveal === undefined ? 1 : s.fogReveal;
  return { pace: Math.max(F.paceFloor, (1 - n * L.pace) * (s.wet || 1) * (s.fogPace || 1) * (s.heat || 1)),
    unlit: Math.max(F.revealFloor, (1 - n * L.reveal) * fr), lit: Math.max(F.revealFloor, fr) };
}
function nightAt(tod, frac) { const a = LIGHT_RAMP[tod || 'day']; return a[0] + (a[1] - a[0]) * Math.min(1, Math.max(0, frac)); }

// ---------- kanjo (county askari) enforcement: GAME RULES, not law ----------
// catchTrip[tier] = chance that an inspection is waiting on a trip while the crew is committing ONE offence.
// With n offences at once the chance is 1 - (1 - p)^n. A compliant crew is never penalised.
// fineS = fine as a multiple of the stock stage fare of that route and vehicle. dent = respect lost.
// clamp = the trip ends at the checkpoint (no terminus bonus, no trip credit). impound = vehicle held for IMPOUND_TRIPS
// trips unless the release fee (VEHICLES.release) is paid. The starter tuk tuk is never impounded.
const KANJO = {
  catchTrip: [0, 0.15, 0.25, 0.36, 0.48],
  tierName: ['Village (no kanjo)', 'Market town', 'County town', 'City', 'City centre'],
  offences: {
    overload: { name: 'Overloading', fineS: 220, dent: 8, impound: false, fareMult: 1.25, laneMult: 0.88 },
    offstage: { name: 'Wrong stage (roadside pickups)', fineS: 180, dent: 4, impound: false, stageMult: 1.3 },
    pirate: { name: 'No route licence', fineS: 100, dent: 12, impound: true },
    oversize: { name: 'Vehicle too big for the route', fineS: 120, dent: 8, impound: true }
  },
  // sizeMult = fine multiplier by vehicle class (Ian's rule in the pack addendum "Kanjo fines scaled by vehicle size":
  // small vehicles earn less, so they pay less). The stage fare already carries the load factor; this extra factor
  // corrects for the lower combo cap of the small classes, so a fine is a similar share of a trip for every class. GUESS.
  sizeMult: { tuk: 0.4, car: 0.65, mpv: 0.8, van: 1, minibus: 1, bus: 1 },
  // locMult = light location factor on every fine (revision 5; Ian, 11 Nov 2026: "go light, Nairobi charges extra").
  // A GAME RULE with GUESS values for balancing, not a legal claim and not the pack addendum's heavier x0.5 to x1.5.
  locMult: { rural: 0.95, town: 1.00, nairobi: 1.15, cbd: 1.20 },
  locName: { rural: 'Rural (hub 1 routes and the mixed rural routes h2b, b2k)', town: 'Towns and other cities (hubs 2, 3, 5, 6, 7, 8, 9)', nairobi: 'Nairobi (hub 4 routes, links and branches that depart from Nairobi)', cbd: 'Nairobi city centre (h4a)' },
  IMPOUND_TRIPS: 3, DENT_CAP: 60, DENT_HEAL: 2,
  STAGE_PERMIT_MULT: 1.3,      // a stage permit makes the extra pickup points legal
  ENDORSE_PCT: 0.75            // class endorsement price as a share of the route licence price
};
function salt(id) { let h = 2166136261; for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function locOf(r) { // location class of a route for the fine factor
  if (r.id === 'h4a') return 'cbd';
  if (r.hub === 4) return 'nairobi';
  if (r.hub === 1 || (r.surf.includes('m') && r.kind !== 'link')) return 'rural';
  return 'town';
}
// tod (revision 6): the fine base is the stock stage fare of THAT trip, so a night trip's fine uses the night stage fare.
function fine(offId, r, v, tod) { return round5(KANJO.offences[offId].fineS * KANJO.sizeMult[v.id] * KANJO.locMult[locOf(r)] * Math.round(stageFare(r, v, {}) * fareFactor(tod))); }
function catchP(r, nOff) { return 1 - Math.pow(1 - KANJO.catchTrip[r.tier], nOff); }
function endorsePrice(r) { return round5(Math.max(r.permit, 5000) * KANJO.ENDORSE_PCT); }
function nextClass(r) { // the one class above the licence, if any (the only oversize the game offers)
  if (r.tier < 1) return null; // the village loop has no kanjo, so no oversize option and no endorsement
  const top = Math.max.apply(null, r.allow.map(a => vehicle(a).rank));
  return VEHICLES.find(v => v.rank === top + 1) || null;
}
function hubOf(n) { return HUBS.find(h => h.n === n); }

// ---------- nganya build (style and prestige; never changes capacity or permission) ----------
// Stages are bought per vehicle at the Nairobi workshop (hub 4). Price = share of that vehicle's price.
const NGANYA = { vehicles: ['van', 'minibus', 'bus'], hub: 4,
  stages: [ { name: 'Fresh paint (riko)', pct: 0.04, style: 10 }, { name: 'Airbrush art', pct: 0.06, style: 20 },
    { name: 'Lights and screens', pct: 0.10, style: 30 }, { name: 'Full nganya', pct: 0.15, style: 40 } ] };
function nganyaCost(v, stage) { return round5(v.cost * NGANYA.stages[stage - 1].pct); }

// ---------- per-vehicle upgrades ----------
// Tier cost = round5(vehicleBase(v) * costPct[tier-1]). vehicleBase = max(vehicle cost, 8000) so the free tuk tuk has prices.
// Tier t needs vehicle level >= t.
const UPGRADES = [
  { id: 'nitro', name: 'Nitro boost', tiers: 4, costPct: [0.03, 0.05, 0.08, 0.12], needsNitro: true,
    effect: 'Nitro time +0.25 s per tier' },
  { id: 'horn', name: 'Horn charger', tiers: 3, costPct: [0.025, 0.045, 0.075], needsNitro: false,
    effect: 'Meter fill per fare +0.04 per tier, idle charge +25% per tier' },
  { id: 'sound', name: 'Sound system', tiers: 4, costPct: [0.025, 0.04, 0.065, 0.10], needsNitro: false,
    effect: 'Combo window +0.4 s per tier' },
  { id: 'steer', name: 'Steering', tiers: 3, costPct: [0.025, 0.045, 0.075], needsNitro: false,
    effect: 'Lane change rate +0.5 per tier' },
  { id: 'body', name: 'Body and bull bar', tiers: 2, costPct: [0.05, 0.15], needsNitro: false,
    effect: 'Tier 1: grace after a hit 1.5 s to 1.8 s. Tier 2: +1 heart' }
];
const UPGRADE_BASE_MIN = 8000;

// ---------- revision 7: the garage screen (ALL GUESS, UNCONFIRMED; named Base in revision 7.1, working name in revision 7 was Gereji) ----------
// Base is the Garage tab of the Depot. It holds the five upgrades above (unchanged), the new gameplay parts below, the
// cosmetic looks, and the nganya workshop. cat: performance | comfort | lights. Tier cost = round5(max(vehicle cost, 8000) *
// costPct[tier-1]), the same rule as UPGRADES. Tier t needs vehicle level >= t (minLevel raises that for one part).
// hub = the hub that must be reached before the part is sold for any vehicle. needsRain = also needs the scripted first rain
// trip (flags.firstRain). vehicles = classes the part exists for (absent = all six).
// No part touches the fare load factor, the combo cap, the seat count, a licence, respect or Style (GAME-SYSTEM 4.5).
const MURRAM_CLASSES = ['tuk', 'car', 'mpv', 'van'];   // the classes that can be on a route with murram, by licence or endorsement
// Revision 8.3 (Ian, 12 November 2026): Headlights, a Career-wide unlock. One purchase, cash only, sold in hub 1 from a
// fresh save, no Respect, no level or rain gate, no fare effect (0% under option B). Until it is owned every Career trip
// is a day trip: the time of day roll is made as before and a non-day result becomes day (no extra roll). Night lights
// (lamps) need it first. KSh 200 is a GUESS.
const HEADLIGHTS = { id: 'headlights', name: 'Headlights', kind: 'unlock', cost: 200, hub: 1, cat: 'lights', needsFor: ['lamps'],
  effect: 'Opens night, dawn and dusk trips for every vehicle. No fare bonus' };
const GARAGE = {
  parts: [
    { id: 'engine', cat: 'performance', name: 'Engine tune', tiers: 3, costPct: [0.03, 0.05, 0.08], hub: 2,
      effect: 'Pace +1.5% per tier on every surface (cap +4.5%)' },
    { id: 'brakes', cat: 'performance', name: 'Brakes', tiers: 3, costPct: [0.015, 0.025, 0.04], hub: 2,
      effect: 'A yield zone entered on wet tarmac lasts x1.20, x1.15, x1.10 as long instead of x1.25 (never under the dry x1.00)' },
    { id: 'tyreM', cat: 'performance', name: 'Murram tyres (deep tread)', tiers: 2, costPct: [0.02, 0.035], hub: 1, needsRain: true, vehicles: MURRAM_CLASSES, compound: 'm',
      effect: 'While fitted: gives back 20%, then 35% of the pace and lane change lost on murram, dry or in rain mud. Pace x0.99 on tarmac and highway' },
    { id: 'tyreW', cat: 'performance', name: 'Wet tarmac tyres (rain tread)', tiers: 2, costPct: [0.02, 0.035], hub: 2, needsRain: true, compound: 'w',
      effect: 'While fitted: gives back 25%, then 45% of the pace and lane change lost on wet tarmac and wet highway. Nothing on murram' },
    { id: 'tyreA', cat: 'performance', name: 'All-round tyres', tiers: 1, costPct: [0.05], hub: 4, minLevel: 3, vehicles: MURRAM_CLASSES, compound: 'a',
      effect: 'While fitted: gives back 12% on murram and 15% on wet tarmac. Weaker than either specialist on its own surface' },
    { id: 'susp', cat: 'comfort', name: 'Suspension (ride)', tiers: 2, costPct: [0.025, 0.045], hub: 3,
      effect: 'Rut time after a pothole hit on murram -15% per tier. Grace after a hit +0.1 s per tier (never above 2.0 s)' },
    { id: 'seats', cat: 'comfort', name: 'Seats and cabin', tiers: 3, costPct: [0.02, 0.035, 0.06], hub: 3,
      effect: 'Trip bonus +2% per tier (cap +6%). No paying seat is added' },
    { id: 'lamps', cat: 'lights', name: 'Night lights', tiers: 3, costPct: [0.02, 0.035, 0.06], hub: 2,
      effect: 'Lamp factor x0.96, x0.92, x0.88 of the class value: night and fog cost less reveal distance and less pace' }
  ],
  catName: { performance: 'Performance', comfort: 'Comfort and capacity', lights: 'Night lights', looks: 'Looks' },
  engine: { pace: 0.015 },
  brakes: { zoneCut: 0.2 },                       // share of the wet-road zone extension removed per tier
  tyre: { m: { rec: [0.20, 0.35], road: 0.99 }, w: { rec: [0.25, 0.45] }, a: { m: 0.12, w: 0.15 } },
  susp: { rut: 0.15, grace: 0.1, graceMax: 2.0 },
  seats: { bonus: 0.02 },
  lamps: { cut: 0.04 },
  // Cosmetic looks: no effect on any run config. sets = variants sold, each at pct of the vehicle base price.
  // needsStage = nganya build stage that must be on that vehicle first (0 = none). Never in the reference career.
  looks: [
    { id: 'rims', name: 'Rims', sets: 3, pct: 0.015, hub: 2, needsStage: 0 },
    { id: 'livery', name: 'Livery pattern (stripes, two-tone, panels)', sets: 3, pct: 0.02, hub: 3, needsStage: 0 },
    { id: 'art', name: 'Graffiti art set', sets: 3, pct: 0.03, hub: 4, needsStage: 2, nganyaOnly: true },
    { id: 'glow', name: 'Decorative lights', sets: 3, pct: 0.03, hub: 4, needsStage: 3, nganyaOnly: true },
    { id: 'deck', name: 'Sound install look (speaker stack, screen surround)', sets: 2, pct: 0.04, hub: 4, needsStage: 3, nganyaOnly: true }
  ]
};
function part(id) { return GARAGE.parts.find(p => p.id === id); }
function partsFor(v) { return GARAGE.parts.filter(p => !p.vehicles || p.vehicles.includes(v.id)); }
function partCost(v, p, tier) { return round5(Math.max(v.cost, UPGRADE_BASE_MIN) * p.costPct[tier - 1]); }
function partTotal(v) { let t = 0; for (const p of partsFor(v)) for (let i = 1; i <= p.tiers; i++) t += partCost(v, p, i); return t; }
function partLevel(p, tier) { return Math.max(tier, p.minLevel || 0); }   // vehicle level needed for that tier
function looksFor(v) { return GARAGE.looks.filter(l => !l.nganyaOnly || NGANYA.vehicles.includes(v.id)); }
function lookCost(v, l) { return round5(Math.max(v.cost, UPGRADE_BASE_MIN) * l.pct); }
function looksTotal(v) { return looksFor(v).reduce((a, l) => a + l.sets * lookCost(v, l), 0); }
// Lamp factor of a vehicle with its night lights tier. Stock (no tier) is exactly NIGHT.lamp.
function lampFactor(v, up) { const t = (up && up.lamps) || 0; return t ? NIGHT.lamp[v.id] * (1 - GARAGE.lamps.cut * t) : NIGHT.lamp[v.id]; }
// The fitted tyre compound: up.fit = 'm' | 'w' | 'a' (one at a time), with the owned tier of that compound.
// Returns m = share of the murram loss given back, w = share of the wet tarmac loss given back, road = pace factor on tarmac and highway.
function tyreOf(up) {
  const T = GARAGE.tyre, fit = up && up.fit;
  if (fit === 'm' && up.tyreM) return { m: T.m.rec[up.tyreM - 1], w: 0, road: T.m.road };
  if (fit === 'w' && up.tyreW) return { m: 0, w: T.w.rec[up.tyreW - 1], road: 1 };
  if (fit === 'a' && up.tyreA) return { m: T.a.m, w: T.a.w, road: 1 };
  return { m: 0, w: 0, road: 1 };
}
const giveBack = (x, share) => share ? 1 - (1 - x) * (1 - share) : x;   // share 0 returns x itself, bit for bit
// Every part at its top tier, with the compound that suits route r fitted (murram if the route has any, else wet).
function maxParts(v, r) {
  const o = {}; for (const p of partsFor(v)) o[p.id] = p.tiers;
  o.fit = r && r.surf.includes('m') && o.tyreM ? 'm' : 'w';
  return o;
}

// Vehicle level from distance driven in that vehicle (sim units; 125 units = 1 km on the game-over screen).
const VEHICLE_LEVELS = [0, 1500, 4000, 8000, 14000]; // level 1..5 thresholds

// ---------- crew skills (global, carry across vehicles) ----------
const CREW = [
  { id: 'makanga', name: 'Makanga hustle', levels: 5, costs: [3000, 12000, 50000, 180000, 500000],
    effect: 'All stage fares +5% per level' },
  { id: 'rada', name: 'Dere reflexes', levels: 3, costs: [2000, 15000, 80000],
    effect: 'Rada (near miss) pay +50% per level' },
  { id: 'stage', name: 'Stage connections', levels: 5, costs: [4000, 15000, 60000, 200000, 500000],
    effect: 'Trip bonus +10% per level' }
];

// ---------- revision 8.2: tuk tuk nitro and overlap (REV8-2-NITRO-OVERLAP.md 3 and 4, DECISIONS.md 8.2 Q1 Reading 2 and Q2
// automatic pull-in; ALL GUESS, UNCONFIRMED) ----------
// Tuk tuk Nitro boost: the existing Nitro boost card (UPGRADES nitro, same shares on the notional KSh 8,000), sold for the
// tuk tuk only once a Taxi (car) is owned; tier t gives horn nitro of base + step x t seconds at mult. The tuk tuk keeps
// nitro: null (no stock nitro); upgradesFor() is unchanged, so the matrix and every replay see no tuk tuk nitro.
const TUK_BOOST = { base: 1.25, step: 0.25, mult: 1.3, needs: 'car', costPct: [0.03, 0.05, 0.08, 0.12], tiers: 4 };
function tukBoost(v, up) { return !v.nitro && v.id === 'tuk' && ((up && up.nitro) || 0) > 0; }
// Overlap: its own track per vehicle (Reading 2), 7 seats and up. Tier t needs the respect meter at respect[t - 1] (checked,
// never spent), vehicle level t and cash: round5(vehicle cost x pct[t - 1]). Burst dur seconds, charges per trip, cool
// seconds between charges. The fairness numbers (warn, grace, look, ext, spare, ease, hold) and the detection distances
// (merge: a narrowing sign or a divided start, 14 units; terminus 40; zoneWarn: a yield zone's warning, 26) are section 11's.
const OVERLAP = { classes: ['mpv', 'van', 'minibus', 'bus'], tiers: 4, respect: [150, 450, 800, 1200], dur: [2.0, 2.5, 3.0, 3.5], charges: [1, 1, 2, 2],
  cool: [0, 0, 25, 20], pct: [0.04, 0.06, 0.09, 0.12], warn: 1.2, grace: 0.7, merge: 14, look: 1.5, ext: 2.0, spare: 0.1, ease: 0.2, hold: 1.0,
  terminus: 40, zoneWarn: 26 };
function overlapCost(v, t) { return round5(v.cost * OVERLAP.pct[t - 1]); }
function overlapTotal(v) { let s = 0; if (OVERLAP.classes.includes(v.id)) for (let t = 1; t <= OVERLAP.tiers; t++) s += overlapCost(v, t); return s; }

// ---------- shared formulas ----------
function round5(n) { return Math.round(n / 5) * 5; }
function vehicle(id) { return VEHICLES.find(v => v.id === id); }
function route(id) { return ROUTES.find(r => r.id === id); }
function upgradeCost(v, up, tier) { return round5(Math.max(v.cost, UPGRADE_BASE_MIN) * up.costPct[tier - 1]); }
function upgradesFor(v) { return UPGRADES.filter(u => !(u.needsNitro && !v.nitro)); }
function upgradeTotal(v) {
  let t = 0;
  for (const u of upgradesFor(v)) for (let i = 1; i <= u.tiers; i++) t += upgradeCost(v, u, i);
  return t;
}
function stageFare(r, v, crew) { return Math.round(r.fare * v.lf * (1 + 0.05 * ((crew && crew.makanga) || 0))); }
function tripLen(r) { return r.segs * 150; }
function tripBonusBase(r, v) { return Math.round(r.fare * v.lf * 10 * r.segs); }
// up (revision 7): seats and cabin tiers add to the trip bonus. With no tier the factor is exactly 1.
function tripBonus(r, v, crew, tod, up) { return Math.round(tripBonusBase(r, v) * (1 + 0.10 * ((crew && crew.stage) || 0)) * fareFactor(tod) * (1 + GARAGE.seats.bonus * ((up && up.seats) || 0))); }
function nearPay(r, crew, tod) { return Math.round(r.fare / 2 * (1 + 0.5 * ((crew && crew.rada) || 0)) * fareFactor(tod)); }
function surfaceOf(r) { // route-level label derived from the segment tags
  const m = r.surf.includes('m'), t = r.surf.includes('t'), h = r.surf.includes('h');
  if (m && (t || h)) return 'mixed'; if (m) return 'murram'; if (h && t) return 'tarmac and highway'; return h ? 'highway' : 'tarmac';
}
// Pace (sim units) of vehicle v at distance d into route r, on a segment with handling g (null = not offered).
function paceAt(r, v, d, g) { return g ? Math.min(Math.min(r.max, v.top), Math.min(r.start, v.top) + d * r.ramp) * g.speed : null; }
function surfShare(r, ch) { return r.surf.split('').filter(c => c === ch).length / r.segs; }
function levelOf(dist) { let l = 1; for (let i = 1; i < VEHICLE_LEVELS.length; i++) if (dist >= VEHICLE_LEVELS[i]) l = i + 1; return l; }

// Sim config (MR.CONST overrides) for a route + vehicle + upgrade tiers + crew levels.
// up = { nitro, horn, sound, steer, body }, crew = { makanga, rada, stage }.
// Revision 7 adds the Base parts to up: { engine, brakes, susp, seats, lamps, tyreM, tyreW, tyreA, fit }. All absent = stock.
// opts = { stagePermit, overload, offstage, catchP, rain, oldTraffic, noHazards, tod, wet, fog, heat }. rain = a rain trip:
// murram segments are mud, and with wet = true (revision 6) tarmac and highway segments are wet tarmac.
// tod = day | dawn | dusk | night (default day). fog and heat = that trip condition is on (only on routes that have it).
// pre72 = use the revision 7.1 heat cost, rural night and reveal floor (REV71). It exists only so the simulation can replay the
// saved revision 6 and revision 7 runs exactly. The game never sets it.
// noPremium = drive the time of day without its fare factor. It exists only so the simulation can measure the night road and
// the night premium separately (GAME-SYSTEM 11.9). The game always applies the premium.
// oldTraffic = the revision 3/4 traffic (bodas only, base weight). noHazards = no road encounters. Both exist only so the
// simulation can replay the old model and measure each revision 5 change on its own.
function config(r, v, up, crew, opts) {
  up = up || {}; crew = crew || {}; opts = opts || {};
  const O = KANJO.offences;
  const tod = opts.tod || 'day', night = tod === 'night', fareTod = opts.noPremium ? 'day' : tod, F = fareFactor(fareTod), tr = traffic(r, night);
  const fogOn = !!opts.fog && !!FOG.segs[r.id], heatOn = !!opts.heat && !!HEAT.segs[r.id] && tod === 'day';
  const pre = !!opts.pre72, HT = pre ? REV71.heat : HEAT;
  const ty = tyreOf(up), eng = 1 + GARAGE.engine.pace * (up.engine || 0), fl = fogLoss(v, up);
  const rutK = 1 - GARAGE.susp.rut * (up.susp || 0), wetZone = 1 + (WET.zone - 1) * (1 - GARAGE.brakes.zoneCut * (up.brakes || 0));
  let stageW = 1;
  if (opts.stagePermit) stageW = KANJO.STAGE_PERMIT_MULT; else if (opts.offstage) stageW = O.offstage.stageMult;
  const c = {
    BASE_FARE: Math.round(stageFare(r, v, crew) * F * (opts.overload ? O.overload.fareMult : 1)),
    ASKARI_FINE: 0,   // Career: hitting the boom costs a heart only; fines belong to the offence system
    NEAR_PAY: nearPay(r, crew, fareTod),
    START_SPEED: Math.min(r.start, v.top), MAX_SPEED: Math.min(r.max, v.top), SPEED_RAMP: r.ramp,
    W_STAGE: stageW, W_POT: r.wPot, W_BODA: opts.oldTraffic ? r.wBoda : tr.total, W_ASK: r.wAsk, L_BIAS: r.lBias,
    MIX_CYCLE: opts.oldTraffic || !tr.total ? 0 : tr.cycle / tr.total,
    MIX_CAR: opts.oldTraffic || !tr.total ? 0 : tr.car / tr.total,
    VRU_HOLD: VRU.hold, VRU_HOLD_SPEED: VRU.holdSpeed,
    ENC: opts.noHazards ? [] : Object.keys(encounters(r)).map(k => ({ kind: k, p: night && NIGHT.noEnc.includes(k) ? 0 : encounters(r)[k], slow: ENCOUNTERS[k].slow, secs: ENCOUNTERS[k].secs, where: ENCOUNTERS[k].where })),
    ENC_SALT: (salt(r.id) ^ ENC_STREAM) >>> 0, SURF_TAGS: r.surf,
    COMBO_CAP: v.cap, P_HALF_W: v.halfW, P_LEN: v.len,
    LANE_RATE: (v.rate + 0.5 * (up.steer || 0)) * (opts.overload ? O.overload.laneMult : 1),
    MAX_HEALTH: v.hearts + ((up.body || 0) >= 2 ? 1 : 0),
    GRACE: Math.min(GARAGE.susp.graceMax, ((up.body || 0) >= 1 ? 1.8 : 1.5) + GARAGE.susp.grace * (up.susp || 0)),
    COMBO_TIME: 5.5 + 0.4 * (up.sound || 0),
    HORN_FILL: 0.34 + 0.04 * (up.horn || 0),
    HORN_PASSIVE: 0.025 * (1 + 0.25 * (up.horn || 0)),
    HORN_RANGE: v.hornRange,
    // revision 8.2 (3.1, 3.2): the tuk tuk has no stock nitro; a bought Nitro boost tier gives it horn nitro, 1.25 + 0.25 t s
    // at x1.3. With no tier (and in every replay and matrix cell, where the tuk tuk carries no nitro key) this is unchanged.
    NITRO_ON: !!v.nitro || tukBoost(v, up),
    NITRO_TIME: v.nitro ? v.nitro.time + 0.25 * (up.nitro || 0) : tukBoost(v, up) ? TUK_BOOST.base + TUK_BOOST.step * up.nitro : 2.6,
    NITRO_MULT: v.nitro ? v.nitro.mult : tukBoost(v, up) ? TUK_BOOST.mult : 1,
    SEG_REPAIR: true,
    CATCH_P: opts.catchP || 0,
    CATCH_SALT: salt(r.id),  // decorrelates the inspection roll between routes
    // one entry per segment: the harness applies it while the vehicle is inside that segment (see harness.cjs run())
    // Revision 6 adds the condition fields: wet (pace share on wet tarmac, 1 if dry), fogPace and fogReveal (1 outside fog),
    // heat (pace share on a hot Coast segment, 1 otherwise). With none of them set every field is 1 and nothing changes.
    SURF: r.surf.split('').map((ch, i) => {
      const mud = opts.rain && ch === 'm', g = mud ? RAIN[v.id] : GRIP[v.id][ch];
      if (!g) throw new Error(v.id + ' has no handling on surface ' + ch + ' (route ' + r.id + ')');
      const wetT = !!opts.rain && !!opts.wet && ch !== 'm', fogS = fogOn && FOG.segs[r.id][i] === '1', hotS = heatOn && HEAT.segs[r.id][i] === '1';
      // revision 7: the fitted tyre gives back a share of the murram or wet loss, the engine scales the pace, suspension shortens
      // ruts, brakes shorten the wet-road zone extension, night lights reduce the fog loss. At stock every factor is exactly neutral.
      const onM = ch === 'm';
      return { speed: (onM ? giveBack(g.speed, ty.m) : g.speed * ty.road) * eng, lane: (onM ? giveBack(g.lane, ty.m) : g.lane) * (wetT ? giveBack(WET.lane[v.id], ty.w) : 1), rut: g.rut * rutK, pot: SURFACES[ch].pot * (mud ? RAIN_POT : 1),
        wet: wetT ? giveBack(WET.speed[v.id], ty.w) : 1, wetZone: wetT ? wetZone : 1, fogPace: fogS ? 1 - fl.pace : 1, fogReveal: fogS ? 1 - fl.reveal : 1,
        heat: hotS ? HT.pace[v.id] : 1 };
    }),
    RUT_SPEED,
    LIGHT: LIGHT_RAMP[tod], NIGHT_LOSS: nightLoss(r, v, up, pre), TRIP_LEN: tripLen(r),
    // the stacking floors the harness applies (revision 7.2 moved them into the config so a replay can use the old ones)
    FLOORS: pre ? REV71.stack : STACK,
    // a cooling slow-down on a hot Coast trip: none from revision 7.2 (every HEAT.cool.secs is 0). Under pre72 it is the
    // revision 6 one, in the middle of the first hot segment (a fixed place, no random draw).
    COOL: heatOn && HT.cool.secs[v.id] > 0 ? { at: (HEAT.segs[r.id].indexOf('1') + 0.5) * 150, slow: HT.cool.slow, secs: HT.cool.secs[v.id] } : null
  };
  // revision 8.1: opts.lanes adds the lane map on a route with lane tags (the official conditions set it; the replays of the
  // older revisions never do, so they run on four lanes exactly as before)
  if (opts.lanes) { const lm = laneMap(r, c); if (lm) c.LANEMAP = lm; }
  // revision 8.2: an owned overlap tier (up.ovl) on a class that has overlap adds the overlap table (the harness controller).
  // divided: the route's h segments. Absent in every replay and matrix cell.
  if ((up.ovl || 0) > 0 && OVERLAP.classes.includes(v.id)) {
    const t = Math.min(OVERLAP.tiers, up.ovl) - 1;
    c.OVERLAP = { dur: OVERLAP.dur[t], charges: OVERLAP.charges[t], cool: OVERLAP.cool[t], divided: r.surf.split('').map((ch, i) => ch === 'h' ? i : -1).filter(i => i >= 0) };
  }
  return c;
}
function maxUp(v) { const o = {}; for (const u of upgradesFor(v)) o[u.id] = u.tiers; return o; }
function upAtTier(v, t) { const o = {}; for (const u of upgradesFor(v)) o[u.id] = Math.min(u.tiers, t); return o; }

// Bot skill tiers: attention lapses per second and lapse length (see harness.cjs).
const SKILLS = [
  { id: 'casual', lam: 0.6, dur: 3.0, note: 'new player proxy' },
  { id: 'steady', lam: 0.5, dur: 2.0, note: 'tuning target' },
  { id: 'sharp', lam: 0.4, dur: 1.2, note: 'practised player proxy' },
  { id: 'bot', lam: 0, dur: 0, note: 'stock autopilot, upper bound' }
];

// Order in which the reference player buys the big items: v = vehicle, r = route licence, p = hub stage permit.
const GOLDEN_PATH = ['v:car', 'r:h1b', 'p:H1', 'r:x12', 'r:h2a', 'v:mpv', 'p:H2', 'r:h2b', 'r:x23', 'r:h3a', 'v:van', 'p:H3', 'r:h3b', 'r:x34',
  'r:h4a', 'p:H4', 'r:h4b', 'v:minibus', 'r:h4c', 'r:h4d', 'r:h4e', 'r:x45', 'r:h5a', 'p:H5', 'r:h5b', 'r:x56', 'r:h6a', 'p:H6', 'v:bus', 'r:h6b', 'r:x67',
  'r:h7a', 'p:H7', 'r:h7b', 'r:x68', 'r:h8a', 'p:H8', 'r:h8b', 'r:x49', 'r:h9a', 'p:H9', 'r:h9b'];
const RUN_OVERHEAD_S = 15; // menu and garage time charged per run

// Respect gates are derived, not typed: each vehicle and route licence needs 80% (rounded down to 10) of the respect
// the reference path holds just before it. Stage permits have no respect gate and give no respect (Ian's rule:
// respect grows with routes added and vehicles bought).
const GATE_SHARE = 0.8;
(function deriveGates() {
  let respect = vehicle('tuk').respect + route('h1a').respect;
  vehicle('tuk').needRespect = 0; route('h1a').needRespect = 0;
  for (const step of GOLDEN_PATH) {
    const [kind, id] = step.split(':');
    if (kind === 'p') continue;
    const item = kind === 'v' ? vehicle(id) : route(id);
    item.needRespect = Math.floor(respect * GATE_SHARE / 10) * 10;
    respect += item.respect;
  }
  for (const r of ROUTES) if (r.optional) { // side branches: gate from the route they hang off
    r.needRespect = route(r.needs[0][0]).needRespect;
  }
  for (const v of VEHICLES) v.needs = v.hub > 1 ? [[hubOf(v.hub).reachedBy, 1]] : [];
})();

// ---------- revision 8.4: Respect play award, ladder and part gates (spec 12, sim only) ----------
// AC-17 authorised by Ian 17 November 2026, 11:08 AM EAT (via Bazu).
// Section 4.2 ladder: eight named tiers. Only the sim-facing tiers {at,name} are kept here; the game-facing
// tier glosses live in /workspace/matatu-rush-build/js/data.js.
const RANKS84 = [
  { at: 0, name: 'Mgeni' }, { at: 50, name: 'Manamba' }, { at: 150, name: 'Dere' }, { at: 300, name: 'Pilot' },
  { at: 450, name: 'Msee wa Route' }, { at: 800, name: 'Mnoma' }, { at: 1200, name: 'Mkubwa wa Stage' }, { at: 1800, name: 'Legend ya Mtaa' }
];
function rankOf84(total) { let r = RANKS84[0]; for (const t of RANKS84) if (total >= t.at) r = t; return r; }
// Spec 12 "How to grant play to the reference player": a scripted modest player, not a cap-chaser.
// 5 per completed trip, 1 per early end. Same for every class. The sim never models the per-action rows of
// section 3.1 (no horn/boost/scatter/near-miss counting); it never fills the per-trip cap.
const PLAY84 = { completed: 5, earlyEnd: 1 };
// Gameplay part tier gates (spec 5.3) and kit/extras gates (spec 5.4). Gate = max(hub floor, tier step).
// Hub floor: H1 Mgeni 0, H2 Manamba 50, H3 Dere 150, H4 Pilot 300.
// Tier step: tier 1 Mgeni 0, tier 2 Manamba 50, tier 3 Dere 150, tier 4 Pilot 300.
const HUB_FLOOR84 = { 1: 0, 2: 50, 3: 150, 4: 300 };
const TIER_STEP84 = [0, 0, 50, 150, 300];       // index by 1-based tier (1..4). Index 0 unused.
function partGate84(part, tier) {
  // UPGRADES have no hub field; spec 5.3 pegs all five (nitro/horn/steer/body/sound) at H1.
  const hubN = (part && typeof part.hub === 'number') ? part.hub : 1;
  const hub = HUB_FLOOR84[hubN] || 0;
  const step = TIER_STEP84[tier] || 0;
  return Math.max(hub, step);
}
// Kit gate (shipped number if set, else hub floor). Sim does not model kits in the reference career, so this
// is exported for static checks only.
function kitGate84(hub, shippedGate) {
  const floor = HUB_FLOOR84[hub] || 0;
  return Math.max(floor, shippedGate || 0);
}

module.exports = { LANES, laneMap, HEADLIGHTS, GARAGE, MURRAM_CLASSES, part, partsFor, partCost, partTotal, partLevel, looksFor, lookCost, looksTotal, lampFactor, tyreOf, maxParts, TOD, todOf, clockOf, REV71, lightShare, LIGHT_RAMP, NIGHT, fareFactor, nightLoss, WET, FOG, fogLoss, HEAT, STACK, stack, nightAt, fine, locOf, areaOf, traffic, encounters, salt, AREAS, NPC, VRU, ENCOUNTERS, ENC, RAIN_RULE, paceAt, SURFACES, GRIP, RAIN, RAIN_POT, RUT_SPEED, MURRAM_MAX_RANK, HIGHWAY_MIN_RANK, surfaceOf, surfShare, GOLDEN_PATH, RUN_OVERHEAD_S, GATE_SHARE, VEHICLES, HUBS, ROUTES, KANJO, NGANYA, UPGRADES, CREW, VEHICLE_LEVELS, SKILLS, UPGRADE_BASE_MIN,
  TUK_BOOST, tukBoost, OVERLAP, overlapCost, overlapTotal,
  RANKS84, rankOf84, PLAY84, HUB_FLOOR84, TIER_STEP84, partGate84, kitGate84,
  round5, vehicle, route, hubOf, upgradeCost, upgradesFor, upgradeTotal, stageFare, tripLen, tripBonusBase, tripBonus, nearPay,
  levelOf, config, maxUp, upAtTier, catchP, endorsePrice, nextClass, nganyaCost };
