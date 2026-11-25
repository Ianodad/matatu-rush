// Matatu Rush progression plan: economy simulation (PLAN ONLY).
// Usage: node sim/econ-sim.cjs            (full run, writes sim/out/*)
//        node sim/econ-sim.cjs --quick    (fewer seeds and tiers, for iteration)
// It plays the REAL js/game.js simulation (in-memory patched copy, see harness.cjs) with the built-in
// autopilot at four skill tiers, on every route and vehicle in design.cjs, measures what each kanjo offence
// earns and costs, and then plays whole careers (a compliant reference player and a risk-taking one)
// to check play time against prices. All KSh values are game balancing numbers.
'use strict';
const fs = require('fs'), path = require('path');
const H = require('./harness.cjs');
const D = require('./design.cjs');
const QUICK = process.argv.includes('--quick');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });

const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const pct = x => Math.round(x * 100) + '%';
const pct1 = x => (Math.round(x * 1000) / 10) + '%';   // one decimal where a design value has one (revision 7.2 rural reveal 78.5%)
const skill = id => D.SKILLS.find(s => s.id === id);
function withSkill(cfg, sk) { return Object.assign({}, cfg, { LAPSE: sk.lam / 120, LAPSE_DUR: sk.dur || 0.45 }); }
const CORE = D.ROUTES.filter(r => !r.optional);
const O = D.KANJO.offences;
function stepItem(step) {
  const [kind, id] = step.split(':');
  if (kind === 'v') { const v = D.vehicle(id); return { kind, id, item: v, cost: v.cost, needs: v.needs, gate: v.needRespect, respect: v.respect, label: 'Buy ' + v.cls }; }
  if (kind === 'r') { const r = D.route(id); return { kind, id, item: r, cost: r.permit, needs: r.needs, gate: r.needRespect, respect: r.respect, label: 'Licence ' + r.id + ': ' + r.name }; }
  const h = D.HUBS.find(x => x.id === id);
  return { kind, id, item: h, cost: h.stagePermit, needs: h.reachedBy ? [[h.reachedBy, 1]] : [], gate: 0, respect: 0, label: 'Stage permit: ' + h.name };
}

// ---------- 0. static checks on the design data ----------
const problems = [];
function check(ok, msg) { if (!ok) problems.push(msg); }
(function staticChecks() {
  let respect = D.vehicle('tuk').respect + D.route('h1a').respect;
  const owned = new Set(['tuk']), open = new Set(['h1a']), permits = new Set();
  for (const step of D.GOLDEN_PATH) {
    const s = stepItem(step);
    check(respect >= s.gate, step + ' needs respect ' + s.gate + ' but only ' + respect + ' is reachable');
    for (const [rid] of s.needs) check(open.has(rid), step + ' needs route ' + rid + ' to be open first');
    if (s.kind === 'v') owned.add(s.id);
    else if (s.kind === 'r') { check(s.item.allow.some(a => owned.has(a)), step + ' has no owned vehicle allowed'); open.add(s.id); }
    else permits.add(s.id);
    respect += s.respect;
  }
  check(owned.size === D.VEHICLES.length && open.size === CORE.length && permits.size === D.HUBS.length, 'golden path does not cover every vehicle, core route and stage permit');
  // every hub must have local routes and (except hub 1) exactly one link into it
  for (const h of D.HUBS) {
    check(CORE.filter(r => r.hub === h.n && r.kind === 'local').length >= 2, h.name + ' has fewer than two local routes');
    if (h.n > 1) check(CORE.filter(r => r.kind === 'link' && r.to === h.n).length === 1, h.name + ' does not have exactly one link into it');
  }
  // geography rules from the research pack: the western fork is at Nakuru, the coast link departs from Nairobi
  check(D.route('x67').hub === 6 && D.route('x68').hub === 6, 'Eldoret and Kisumu must both branch from Nakuru');
  check(D.route('x49').hub === 4, 'Mombasa must link from Nairobi');
  check(!D.ROUTES.some(r => r.kind === 'link' && ((r.hub === 7 && r.to === 8) || (r.hub === 8 && r.to === 9))), 'no Eldoret to Kisumu or Kisumu to Mombasa link');
  // geometry must keep a settled vehicle clear of the next lane (see game.js overlaps())
  for (const v of D.VEHICLES) {
    check(0.28 + v.halfW - 0.08 < 1, v.id + ' too wide for a pothole in the next lane');
    check(0.96 + v.halfW - 0.08 < 1.5, v.id + ' too wide for a kanjo boom in the next lanes');
    // revision 8.1: the 1-lane boom of a 3-lane road (half width 0.46, centred on its lane)
    check(D.LANES.boomHalfW1 + v.halfW - 0.08 < 1, v.id + ' too wide for a 1-lane kanjo boom in the next lane');
  }
  // revision 8.1: lane tags. Exactly the rural routes carry them, one per segment; no route that licenses the minibus or the
  // bus is narrowed (8.1 Q1: h5b, h6b and h8b stay 4 lanes); no pinch on a tarmac segment; the village loop has one pinch.
  for (const r of D.ROUTES) {
    const t = D.LANES.tags[r.id];
    check(!!t === (D.areaOf(r) === 'rural'), r.id + ': lane tags must be on the rural routes and only there');
    if (!t) continue;
    check(t.length === r.segs && /^[3n]+$/.test(t), r.id + ': one lane tag (3 or n) per segment');
    check(!r.allow.some(a => a === 'minibus' || a === 'bus'), r.id + ' is narrowed but licenses the minibus or the bus');
    check(t.split('').every((ch, i) => ch !== 'n' || r.surf[i] === 'm'), r.id + ' has a pinch on a tarmac segment');
    const lm = D.laneMap(r, D.config(r, D.vehicle(r.allow[0]), {}, {}, {}));
    check(lm.narrows.every(([p, q], i) => p - lm.warn >= 0 && q <= D.tripLen(r) && q >= p + lm.taper + lm.runoff && (i === 0 || p - lm.warn >= lm.narrows[i - 1][1])), r.id + ': a pinch is out of range or overlaps another');
    check(lm.warn >= 30, r.id + ': the warning is shorter than 30 units');
  }
  check(D.LANES.tags.h1a === '3n3' && D.LANES.tags.h1b === 'nn3' && D.LANES.tags.x12 === 'nn33' && D.LANES.tags.h2b === '3nnn' && D.LANES.tags.b2k === '3nn', 'the lane tags are not the revision 8.1 pattern');
  check(['h5b', 'h6b', 'h8b'].every(id => !D.LANES.tags[id]), 'a country tarmac run is narrowed (8.1 Q1 keeps them at 4 lanes)');
  for (const r of D.ROUTES) for (const a of r.allow) check(!!D.vehicle(a), r.id + ' allows unknown vehicle ' + a);
  for (const v of D.VEHICLES) check(D.ROUTES.some(r => r.allow.includes(v.id)), v.id + ' has no route');
  check(D.route('h1a').wAsk === 0 && D.route('h1a').tier === 0, 'the village loop must have no kanjo');
  // revision 8.2 (3.1): replaces "the tuk tuk must have no nitro". The tuk tuk has no stock nitro, its nitro comes only from a
  // bought Nitro boost tier, and that card is never on sale before a Taxi is owned (checked on every career below).
  check(!D.vehicle('tuk').nitro && D.TUK_BOOST.needs === 'car' && !D.upgradesFor(D.vehicle('tuk')).some(u => u.id === 'nitro') && !D.config(D.route('h1a'), D.vehicle('tuk'), {}, {}, {}).NITRO_ON,
    'the tuk tuk must have no stock nitro, and its Nitro boost must need a Taxi first');
  check(D.OVERLAP.classes.every(id => D.vehicle(id).rank >= 3) && !D.OVERLAP.classes.includes('tuk') && !D.OVERLAP.classes.includes('car'), 'overlap must be for 7 seats and up only');
  // road surfaces (GAME RULES built on Ian's first-hand murram note; see design.cjs)
  check(D.surfaceOf(D.route('h1a')) === 'murram', 'the village loop must be all murram');
  check(D.ROUTES.filter(r => r.hub <= 2 && r.surf.includes('m')).length >= 3, 'the start area needs murram and mixed routes');
  for (const r of D.ROUTES) {
    check(r.surf.length === r.segs && /^[mth]+$/.test(r.surf), r.id + ' needs one surface tag per segment');
    const ranks = r.allow.map(a => D.vehicle(a).rank);
    if (r.surf.includes('m')) check(Math.max.apply(null, ranks) <= D.MURRAM_MAX_RANK, r.id + ' has murram but licenses a class above the 7-seater');
    if (r.surf.includes('h')) check(Math.min.apply(null, ranks) >= D.HIGHWAY_MIN_RANK, r.id + ' has highway but licenses a class below the 14-seater van');
    if (r.surf.includes('m') && r.kind !== 'link') check(r.allow.includes('tuk') || r.optional, r.id + ' is a murram feeder and should license the tuk tuk');
    if (r.kind === 'link' && r.hub >= 2) check(!r.surf.includes('m'), r.id + ' is a trunk link past the start area and must be tarmac or highway');
  }
  for (const v of D.VEHICLES) { // handling must get worse with size on murram and in rain, and the tuk tuk must be unaffected on dry murram
    const g = D.GRIP[v.id].m, w = D.RAIN[v.id], bigger = D.VEHICLES.find(x => x.rank === v.rank + 1);
    check(w.speed < g.speed && w.lane < g.lane && w.rut > g.rut, v.id + ' must handle worse in rain mud than on dry murram');
    if (bigger) { const gb = D.GRIP[bigger.id].m, wb = D.RAIN[bigger.id];
      check(gb.speed < g.speed && gb.lane < g.lane && gb.rut > g.rut && wb.speed < w.speed && wb.rut > w.rut, bigger.id + ' must be worse on murram than ' + v.id); }
  }
  check(D.GRIP.tuk.m.speed === 1 && D.GRIP.tuk.m.rut === 0, 'the tuk tuk must be at home on dry murram');
  // revision 5: light location factor on fines (Ian, 11 Nov 2026), inside the band he was given
  const lm = D.KANJO.locMult;
  check(lm.rural >= 0.9 && lm.rural <= 1 && lm.town === 1 && lm.nairobi >= 1.15 && lm.nairobi <= 1.2 && lm.cbd >= 1.2 && lm.cbd <= 1.25, 'the fine location factors are outside the light band');
  check(D.locOf(D.route('h4a')) === 'cbd' && D.locOf(D.route('x45')) === 'nairobi' && D.locOf(D.route('x49')) === 'nairobi' && D.locOf(D.route('x34')) === 'town' && D.locOf(D.route('h2b')) === 'rural' && D.locOf(D.route('h2a')) === 'town', 'fine location classes are not as designed');
  // revision 5: rain is light and only exists where there is murram; the scripted first rain is on a route with murram
  check(D.RAIN_RULE.chance > 0 && D.RAIN_RULE.chance <= 0.25 && D.route(D.RAIN_RULE.firstRoute).surf.includes('m'), 'the rain rule is not light or its first route has no murram');
  // revision 5: traffic by area. Rural and country roads: more bicycles than cars. Towns, Nairobi and trunk roads: more cars than bicycles. No cars on an all-murram route.
  for (const r of D.ROUTES) {
    const t = D.traffic(r);
    if (t.area === 'rural' || t.area === 'country') check(t.cycle > t.car, r.id + ' is a rural or country road and should have more bicycles than cars');
    else check(t.car > t.cycle, r.id + ' is a town, city or trunk road and should have more cars than bicycles');
    if (/^m+$/.test(r.surf)) check(t.car === 0, r.id + ' is all murram and should have no private cars');
  }
  const carShare = r => D.traffic(r).car / D.traffic(r).total;
  check(carShare(D.route('h4a')) > carShare(D.route('h3a')) && carShare(D.route('h3a')) > carShare(D.route('h1b')), 'car share must rise from rural to town to Nairobi');
  // revision 5: encounters follow the pack's zoning. Domestic animals only on routes with murram in the start area,
  // wildlife only in the corridors the pack documents, nothing with a reward.
  const allowed = { herd: r => r.surf.includes('m') && r.hub <= 2, small: r => r.surf.includes('m') && r.hub <= 2, wildlife: r => ['h5a', 'h5b'].includes(r.id), baboon: r => ['x45', 'x56'].includes(r.id), elephant: r => r.id === 'x49' };
  for (const rid of Object.keys(D.ENC)) for (const k of Object.keys(D.ENC[rid])) {
    check(!!D.ENCOUNTERS[k] && !!D.route(rid), 'unknown encounter ' + k + ' on ' + rid);
    if (allowed[k]) check(allowed[k](D.route(rid)), 'encounter ' + k + ' is outside its zone on ' + rid);
  }
  check(!Object.keys(D.ENC).some(rid => D.route(rid).hub === 6 && D.ENC[rid].wildlife), 'no wildlife is spawned on Nakuru streets by default');
  // ---- revision 6: time of day, night, wet tarmac, fog, heat, stacking (every value a GUESS; these checks keep them light and coherent) ----
  const mins = t => +t.slice(0, 2) * 60 + +t.slice(3), dayLen = mins(D.TOD.sunset) - mins(D.TOD.sunrise);
  // the game's one fixed sun pair must sit inside the small range published for Nairobi in 2026 (GAME-SYSTEM 5.11)
  check(mins(D.TOD.sunrise) >= mins('06:11') && mins(D.TOD.sunrise) <= mins('06:42') && mins(D.TOD.sunset) >= mins('18:21') && mins(D.TOD.sunset) <= mins('18:51'), 'the game sun times are outside the published Nairobi 2026 range');
  check(dayLen >= 12 * 60 + 3 && dayLen <= 12 * 60 + 12, 'the game day length is outside the published 12 h 03 min to 12 h 12 min');
  check(Math.abs(D.TOD.bands.reduce((a, b) => a + b.p, 0) - 1) < 1e-9, 'the time of day shares do not add up to 1');
  check(D.lightShare('day') >= 0.5 && D.lightShare('night') <= 0.25 && D.TOD.bands.find(b => b.id === 'late').p <= 0.05, 'the trip time distribution is not daytime-biased with few deep-night trips');
  check(D.lightShare('dawn') > 0 && D.lightShare('dusk') > 0, 'dawn and dusk must exist as transitions');
  // revision 7.2 (Q38): the rural and country play lighting clock. Same bands, lights and shares as the default (Q36 is not
  // retuned), a later sunset and an earlier sunrise (the night starts later and ends sooner), dawn and dusk recentred on the
  // pair and still 40 minutes long, the bands contiguous over the day, and only rural and country routes use it.
  (function () {
    const RC = D.TOD.rural, B = D.TOD.bands, RB = RC.bands, span = b => (mins(b.to) - mins(b.from) + 1440) % 1440;
    check(RB.length === B.length && RB.every((b, i) => b.id === B[i].id && b.light === B[i].light && b.p === B[i].p), 'the rural lighting clock changes the departure mix (Q36 is closed)');
    check(RB.every((b, i) => b.to === RB[(i + 1) % RB.length].from) && RB.reduce((a, b) => a + span(b), 0) === 1440, 'the rural lighting clock bands are not contiguous over the day');
    const bd = id => RB.find(b => b.id === id), od = id => B.find(b => b.id === id);
    check(mins(RC.sunset) > mins(D.TOD.sunset) && mins(RC.sunrise) < mins(D.TOD.sunrise) && mins(bd('dusk').to) > mins(od('dusk').to) && mins(bd('dawn').from) < mins(od('dawn').from), 'rural nights must start later and end sooner than town nights');
    check(span(bd('dawn')) === span(od('dawn')) && span(bd('dusk')) === span(od('dusk')) && mins(bd('dawn').from) + span(bd('dawn')) / 2 === mins(RC.sunrise) && mins(bd('dusk').from) + span(bd('dusk')) / 2 === mins(RC.sunset), 'rural dawn and dusk are not recentred on the rural sun pair');
    check(mins(RC.sunset) - mins(D.TOD.sunset) <= 30 && mins(D.TOD.sunrise) - mins(RC.sunrise) <= 30, 'the rural lighting clock moves the sun by more than 30 minutes');
    check(RC.areas.slice().sort().join() === 'country,rural' && D.ROUTES.every(r => (D.clockOf(r) === RC) === ['rural', 'country'].includes(D.areaOf(r))), 'a town, city or trunk route uses the rural lighting clock');
    for (let u = 0; u < 1; u += 0.001) check(D.todOf(u, D.route('h1a')).light === D.todOf(u).light, 'the rural clock draws a different light from the same roll');
  })();
  const NA = D.NIGHT.area;
  check(NA.rural.reveal < NA.town.reveal && NA.town.reveal < NA.city.reveal && NA.city.reveal <= NA.cbd.reveal && NA.rural.pace < NA.town.pace && NA.town.pace < NA.city.pace && NA.city.pace <= NA.cbd.pace && NA.country.reveal === NA.rural.reveal && NA.trunk.reveal < NA.town.reveal,
    'rural nights must be darker than town nights, and town nights darker than Nairobi nights');
  check(D.NIGHT.premium.day === 1 && D.NIGHT.premium.night > 1 && D.NIGHT.premium.night <= 1.15 && D.NIGHT.premium.dusk <= D.NIGHT.premium.night && D.NIGHT.premium.dawn <= D.NIGHT.premium.night, 'the night premium is not light');
  for (const v of D.VEHICLES) {
    const bigger = D.VEHICLES.find(x => x.rank === v.rank + 1);
    check(D.WET.speed[v.id] < 1 && D.WET.speed[v.id] >= 0.88 && D.WET.lane[v.id] < 1 && D.WET.speed[v.id] > D.RAIN[v.id].speed && D.WET.lane[v.id] > D.RAIN[v.id].lane, 'wet tarmac must be a light effect and lighter than rain mud for ' + v.id);
    // revision 7.2 (Q37, no-effect reading): Coast heat is visual only, so no class loses pace or time to it
    check(D.HEAT.pace[v.id] === 1 && D.HEAT.cool.secs[v.id] === 0, 'Coast heat must have no gameplay effect for ' + v.id + ' (Q37, revision 7.2)');
    if (bigger) {
      check(D.WET.speed[bigger.id] < D.WET.speed[v.id] && D.WET.lane[bigger.id] <= D.WET.lane[v.id], bigger.id + ' must lose more than ' + v.id + ' on wet tarmac (3.4)');
      check(D.NIGHT.lamp[bigger.id] <= D.NIGHT.lamp[v.id], bigger.id + ' must not have weaker lamps than ' + v.id);
    }
  }
  check(Object.keys(D.FOG.segs).sort().join() === 'h2b,x67,x68' && Object.keys(D.HEAT.segs).sort().join() === 'b9m,h9b,x49', 'fog or heat is placed outside its routes');
  for (const k of Object.keys(D.FOG.segs)) check(D.FOG.segs[k].length === D.route(k).segs && D.route(k).hub !== 9 && D.route(k).to !== 9, 'fog on ' + k + ' is malformed or on the Coast');
  for (const k of Object.keys(D.HEAT.segs)) check(D.HEAT.segs[k].length === D.route(k).segs && (D.route(k).hub === 9 || D.route(k).to === 9), 'heat on ' + k + ' is malformed or off the Coast');
  check(D.FOG.chance <= 0.25 && D.HEAT.chance <= 0.25 && D.RAIN_RULE.chance <= 0.25, 'a weather frequency is not light');
  // revision 7.2 (Q38): the reveal floor is at least 75% of the day view distance; the pace floor is unchanged at 80%
  check(D.STACK.revealFloor >= 0.75 && D.STACK.revealFloor < 1 && D.STACK.paceFloor === 0.80, 'the stacking floors are too low, or the pace floor moved');
  // rural and country nights stay darker than town nights for every class and every night lights tier, floor included, and
  // never darker than the floor (the floor applies), so a rural night is readable and still not a town night
  for (const v of D.VEHICLES) for (let t = 0; t <= D.part('lamps').tiers; t++) {
    const up = t ? { lamps: t } : {}, un = rid => D.stack(D.nightLoss(D.route(rid), v, up), {}, 1).unlit;
    check(un('h1b') < un('h3a') && un('h5b') < un('h3a') && un('h1b') >= D.STACK.revealFloor && un('h5b') >= D.STACK.revealFloor, 'a rural or country night is not darker than a town night, or under the floor, for ' + v.id + ' at night lights tier ' + t);
  }
  // Coast heat (revision 7.2): on every heat route, for every licensed and endorsed class and with any other condition, the
  // run config of a hot trip is the run config of the same trip without heat. So heat cannot change pace, lane, reveal,
  // fares, hearts or cooling time. The island loop h9a has no heat at all.
  for (const rid of Object.keys(D.HEAT.segs).concat(['h9a'])) { const r = D.route(rid);
    for (const vid of r.allow.concat(D.nextClass(r) ? [D.nextClass(r).id] : [])) for (const o of [{}, { rain: true, wet: true }, { stagePermit: true, overload: true }]) {
      const a = D.config(r, D.vehicle(vid), {}, {}, Object.assign({ heat: true }, o)), b = D.config(r, D.vehicle(vid), {}, {}, o);
      check(JSON.stringify(a) === JSON.stringify(b) && a.COOL === null && a.SURF.every(sg => sg.heat === 1), 'a hot trip differs from the clear trip on ' + rid + ' in the ' + vid + ' (Q37: heat is visual only)');
    } }
  for (const r of D.ROUTES) for (const vid of r.allow.concat(D.nextClass(r) ? [D.nextClass(r).id] : [])) {
    const v = D.vehicle(vid), day = D.config(r, v, {}, {}, {});
    // weather never changes a fare: only the time of day does, and only through the one premium
    const wx = D.config(r, v, {}, {}, { rain: true, wet: true, fog: true, heat: true });
    check(wx.BASE_FARE === day.BASE_FARE && wx.NEAR_PAY === day.NEAR_PAY, 'weather changed a fare on ' + r.id);
    for (const tod of ['dawn', 'dusk', 'night']) {
      const c = D.config(r, v, {}, {}, { tod, rain: true, wet: true, fog: true });
      check(c.BASE_FARE === Math.round(D.stageFare(r, v, {}) * D.fareFactor(tod)), 'the ' + tod + ' stage fare on ' + r.id + ' is not the day fare times the premium');
      // 6.7 coherence: a fine on a night trip is the same multiple of the night stage fare as a day fine is of the day stage fare
      if (r.tier >= 1) for (const off of Object.keys(D.KANJO.offences))
        check(Math.abs(D.fine(off, r, v, tod) - D.KANJO.offences[off].fineS * D.KANJO.sizeMult[v.id] * D.KANJO.locMult[D.locOf(r)] * c.BASE_FARE) <= 2.5, 'the ' + tod + ' fine for ' + off + ' on ' + r.id + ' does not use the ' + tod + ' stage fare');
      // the caps hold on every segment, at full night, with every weather on at once
      for (const sg of c.SURF) { const st = D.stack(c.NIGHT_LOSS, sg, 1);
        check(st.pace >= D.STACK.paceFloor && st.unlit >= D.STACK.revealFloor && st.lit >= D.STACK.revealFloor && st.pace <= 1 && st.unlit <= 1, 'stacking breaks a cap on ' + r.id + ' in the ' + vid); }
    }
    for (const sg of day.SURF) { const st = D.stack(day.NIGHT_LOSS, sg, 0); check(st.pace === 1 && st.unlit === 1 && st.lit === 1, 'a clear day trip is not neutral on ' + r.id); }
  }
  // the two caps must actually be reachable in the designed worst cases, so the worked examples in 5.11 are real
  (function () { const c = D.config(D.route('h2b'), D.vehicle('tuk'), {}, {}, { tod: 'night', fog: true }), sg = c.SURF[2];
    check((1 - c.NIGHT_LOSS.reveal) * sg.fogReveal < D.STACK.revealFloor && D.stack(c.NIGHT_LOSS, sg, 1).unlit === D.STACK.revealFloor && c.FLOORS === D.STACK, 'night plus fog on the hill run should reach the reveal floor in the tuk tuk'); })();
  check(!D.config(D.route('h9a'), D.vehicle('tuk'), {}, {}, { heat: true }).COOL && !D.HEAT.segs.h9a, 'the island tuk tuk loop must have no heat effect');
  // the replay switch reproduces the revision 7.1 values exactly and nothing else (it is never used by the official career)
  (function () { const r = D.route('x49'), v = D.vehicle('bus'), o = D.config(r, v, {}, {}, { heat: true, pre72: true });
    const oldRural = D.nightLoss(D.route('h1b'), D.vehicle('mpv'), {}, true).reveal, oldTown = D.nightLoss(D.route('h3a'), D.vehicle('mpv'), {}, true).reveal;
    check(!!o.COOL && o.COOL.secs === 4 && o.SURF[7].heat === 0.965 && o.FLOORS.revealFloor === 0.60 && Math.abs(oldRural - 0.30) < 1e-12 && oldTown === D.nightLoss(D.route('h3a'), D.vehicle('mpv'), {}).reveal,
      'the pre72 replay switch does not restore the revision 7.1 values'); })();
})();
// Revision 6: the shortest time an unlit object can be in view, as a share of the time it is in view on a clear day
// (reveal share divided by pace share), over every route, licensed or endorsed vehicle, segment and combination of night and weather.
const minReact = (function () {
  let min = { v: 9 };
  for (const r of D.ROUTES) for (const vid of r.allow.concat(D.nextClass(r) ? [D.nextClass(r).id] : [])) for (const o of [{ tod: 'night' }, { fog: true }, { tod: 'night', fog: true }, { tod: 'night', fog: true, rain: true, wet: true }, { heat: true }]) {
    const c = D.config(r, D.vehicle(vid), {}, {}, o);
    for (const sg of c.SURF) { const st = D.stack(c.NIGHT_LOSS, sg, o.tod ? 1 : 0), x = st.unlit / st.pace; if (x < min.v) min = { v: x, route: r.id, vehicle: vid, unlit: st.unlit, pace: st.pace }; }
  }
  return min;
})();
check(minReact.v >= 0.7 - 1e-9, 'an unlit object can be in view for less than 70% of its clear day time (' + minReact.route + ', ' + minReact.vehicle + ')');
// ---- revision 7: Base (every value a GUESS; these checks keep the new parts bounded and the class rules of 4.5 intact) ----
(function garageChecks() {
  const G = D.GARAGE, hubs = D.HUBS.map(h => h.n);
  for (const p of G.parts) {
    check(p.costPct.length === p.tiers && hubs.includes(p.hub) && !!G.catName[p.cat], 'Base part ' + p.id + ' is malformed');
    check(!D.UPGRADES.some(u => u.id === p.id), 'Base part ' + p.id + ' reuses an upgrade id');
    // nothing new is sold in the village before the scripted first rain trip, so the first-car window cannot move
    check(p.hub >= 2 || p.needsRain, 'Base part ' + p.id + ' could be bought before the first car');
    for (const v of D.partsFor(D.vehicle('tuk')).includes(p) ? [D.vehicle('tuk')] : []) check(D.partCost(v, p, 1) > 0, 'Base part ' + p.id + ' has no price for the tuk tuk');
  }
  check(G.engine.pace * D.part('engine').tiers <= 0.05 + 1e-9, 'the engine tune is more than 5% of pace');
  check(G.seats.bonus * D.part('seats').tiers <= 0.06 + 1e-9, 'seats and cabin add more than 6% to the trip bonus');
  check(1 - G.susp.rut * D.part('susp').tiers >= 0.6, 'suspension removes more than 40% of the rut time');
  check(1 - G.brakes.zoneCut * D.part('brakes').tiers > 0, 'brakes would make a wet zone as short as a dry one');
  check(1 - G.lamps.cut * D.part('lamps').tiers >= 0.85, 'night lights cut the lamp factor by more than 15%');
  const T = G.tyre;
  check(Math.max.apply(null, T.m.rec) <= 0.5 && Math.max.apply(null, T.w.rec) <= 0.5 && T.m.road < 1 && T.m.road >= 0.98, 'a tyre compound gives back more than half of a surface loss, or the murram compound has no tarmac cost');
  check(T.a.m < T.m.rec[0] && T.a.w < T.w.rec[0], 'the all-round tyre must be weaker than each specialist on its own surface');
  check(!D.part('tyreM').vehicles.includes('minibus') && !D.part('tyreM').vehicles.includes('bus') && D.part('tyreM').vehicles.every(id => D.vehicle(id).rank <= D.MURRAM_MAX_RANK + 1), 'murram tyres are sold for a class that can never be on murram');
  const lampMax = { lamps: D.part('lamps').tiers };
  check(D.lampFactor(D.vehicle('tuk'), lampMax) > D.lampFactor(D.vehicle('bus'), lampMax) && D.lampFactor(D.vehicle('tuk'), lampMax) > D.NIGHT.lamp.car, 'a fully lit tuk tuk must still have weaker lamps than a fully lit bus and than a stock taxi');
  for (const v of D.VEHICLES) {
    const bigger = D.VEHICLES.find(x => x.rank === v.rank + 1), mx = D.maxParts(v, null);
    check(D.lampFactor(v, {}) === D.NIGHT.lamp[v.id], 'stock lamps changed for ' + v.id);
    for (let t = 1; t <= D.part('lamps').tiers; t++) {
      check(D.lampFactor(v, { lamps: t }) < D.lampFactor(v, { lamps: t - 1 }) && D.lampFactor(v, { lamps: t }) > 0, 'night lights tier ' + t + ' does not improve the lamps of ' + v.id);
      if (bigger) check(D.lampFactor(bigger, { lamps: t }) <= D.lampFactor(v, { lamps: t }), 'at night lights tier ' + t + ' ' + bigger.id + ' has weaker lamps than ' + v.id);
    }
    // tyres: at equal kit a bigger class is still worse on murram, in mud and on wet tarmac; mud with the best tyre is still slower than dry murram at stock
    const mud = x => D.config(D.route('h2b'), x, { tyreM: 2, fit: 'm' }, {}, { rain: true, wet: true }).SURF[2], dry = (x, up) => D.config(D.route('h2b'), x, up, {}, {}).SURF[2];
    const wet = (x, up) => D.config(D.route('h4b'), x, up, {}, { rain: true, wet: true }).SURF[2];
    if (D.MURRAM_CLASSES.includes(v.id)) {
      check(mud(v).speed < dry(v, {}).speed || v.id === 'tuk' && mud(v).speed < 1, 'rain mud with the best tyre is not slower than dry murram at stock for ' + v.id);
      check(dry(v, { tyreM: 2, fit: 'm' }).speed <= 1 && (v.id === 'tuk' || dry(v, { tyreM: 2, fit: 'm' }).speed < 1), 'murram tyres make murram as fast as tarmac for ' + v.id);
      if (bigger && D.MURRAM_CLASSES.includes(bigger.id)) check(mud(bigger).speed < mud(v).speed && mud(bigger).lane < mud(v).lane && dry(bigger, { tyreM: 2, fit: 'm' }).speed < dry(v, { tyreM: 2, fit: 'm' }).speed, 'with murram tyres ' + bigger.id + ' must still be worse on murram than ' + v.id);
    }
    check(wet(v, { tyreW: 2, fit: 'w' }).wet < 1 && wet(v, { tyreW: 2, fit: 'w' }).wet > wet(v, {}).wet, 'wet tyres must help on wet tarmac without removing the loss for ' + v.id);
    if (bigger) check(wet(bigger, { tyreW: 2, fit: 'w' }).wet < wet(v, { tyreW: 2, fit: 'w' }).wet, 'with wet tyres ' + bigger.id + ' must still lose more than ' + v.id + ' on wet tarmac');
    check(wet(v, { brakes: 3 }).wetZone >= 1 && wet(v, { brakes: 3 }).wetZone < D.WET.zone, 'brakes must shorten the wet zone extension without removing it');
    check(D.config(D.route(D.ROUTES.find(r => r.allow.includes(v.id)).id), v, Object.assign({ body: 2 }, mx), {}, {}).GRACE <= G.susp.graceMax, 'grace after a hit is above its cap for ' + v.id);
  }
  // class-only rule (4.5): no part and no stack of parts changes the stage fare, the near-miss pay, the combo cap, the hitbox or the hearts
  for (const r of D.ROUTES) for (const vid of r.allow.concat(D.nextClass(r) ? [D.nextClass(r).id] : [])) {
    const v = D.vehicle(vid), mx = D.maxParts(v, r), a = D.config(r, v, {}, {}, {}), b = D.config(r, v, mx, {}, {});
    check(a.BASE_FARE === b.BASE_FARE && a.NEAR_PAY === b.NEAR_PAY && a.COMBO_CAP === b.COMBO_CAP && a.MAX_HEALTH === b.MAX_HEALTH && a.P_HALF_W === b.P_HALF_W && a.P_LEN === b.P_LEN && a.COMBO_TIME === b.COMBO_TIME && a.LANE_RATE === b.LANE_RATE && a.W_STAGE === b.W_STAGE,
      'a Base part changed a class-only or fare value on ' + r.id + ' in the ' + vid);
    // looks are not read by the run config at all
    check(JSON.stringify(D.config(r, v, { rims: 3, livery: 3, art: 3, glow: 3, deck: 2 }, {}, { tod: 'night', rain: true, wet: true, fog: true })) === JSON.stringify(D.config(r, v, {}, {}, { tod: 'night', rain: true, wet: true, fog: true })), 'a cosmetic look changed the run config on ' + r.id);
    // lamps: the floors still hold, nothing is brighter than day, and a rural, country or trunk night with the best lamps
    // stays darker than a town night with average lamps (so far darker than Nairobi's fully lit centre)
    const c = D.config(r, v, mx, {}, { tod: 'night', rain: true, wet: true, fog: true });
    for (const sg of c.SURF) { const st = D.stack(c.NIGHT_LOSS, sg, 1); check(st.pace >= D.STACK.paceFloor && st.pace <= 1 && st.unlit >= D.STACK.revealFloor && st.unlit <= 1 && st.lit <= 1, 'fully fitted, stacking breaks a cap on ' + r.id + ' in the ' + vid); }
    const area = D.areaOf(r), stock = D.nightLoss(r, v, {}), lit = D.nightLoss(r, v, mx);
    check(lit.reveal <= stock.reveal && lit.pace <= stock.pace && (area === 'cbd' || lit.reveal > 0), 'night lights do not reduce the night loss on ' + r.id);
    if (['rural', 'country', 'trunk'].includes(area)) check(1 - lit.reveal < D.NIGHT.area.town.reveal, 'the best lamps make the ' + area + ' night on ' + r.id + ' as bright as a town night');
  }
  // the darkest case in the game stays on the reveal floor with the best lamps (so night lights do not answer Q38)
  (function () { const tuk = D.vehicle('tuk'), c = D.config(D.route('h2b'), tuk, { lamps: D.part('lamps').tiers }, {}, { tod: 'night', fog: true }), sg = c.SURF[2];
    check((1 - c.NIGHT_LOSS.reveal) * sg.fogReveal < D.STACK.revealFloor && D.stack(c.NIGHT_LOSS, sg, 1).unlit === D.STACK.revealFloor, 'night plus fog on the hill run should still reach the reveal floor in a fully lit tuk tuk'); })();
  for (const l of G.looks) check(l.sets > 0 && l.pct > 0 && (!l.nganyaOnly || (l.needsStage >= 1 && l.hub >= D.NGANYA.hub)), 'look ' + l.id + ' is malformed or skips the workshop');
})();
const TOTAL_RESPECT = D.VEHICLES.reduce((a, v) => a + v.respect, 0) + D.ROUTES.reduce((a, r) => a + r.respect, 0);
const CORE_RESPECT = D.VEHICLES.reduce((a, v) => a + v.respect, 0) + CORE.reduce((a, r) => a + r.respect, 0);

// ---------- 1. fidelity ----------
const fid = H.fidelity([42, 7, 5], 120);
check(fid.every(f => f.same), 'patched sim does not replay v1.0.0');

// ---------- 2. earn-rate matrix ----------
// offs = list of offence ids committed on this run (for fines when caught). Fines use the stock stage fare.
function measure(r, v, up, crew, sk, N, seed0, opts, offs) {
  opts = opts || {}; offs = offs || [];
  const cfg = withSkill(D.config(r, v, up, crew, Object.assign({}, opts, { catchP: offs.length ? D.catchP(r, offs.length) : 0 })), sk);
  const S = D.stageFare(r, v, {});
  let t = 0, cash = 0, done = 0, hits = 0, caught = 0, kanjo = 0, rut = 0, pot = 0, dist = 0, cyc = 0, car = 0, zone = 0, zones = 0, rev = 0, cond = 0, cool = 0;
  for (let s = 1; s <= N; s++) {
    const o = H.run(cfg, seed0 + s, D.tripLen(r), 900);
    let c = o.score + (o.done ? D.tripBonus(r, v, crew, opts.tod, up) : 0);
    if (o.caught) {
      caught++;
      for (const id of offs) { c -= D.fine(id, r, v, opts.tod); if (O[id].impound && v.id !== 'tuk') c -= v.release; }
    }
    rev += o.reveal; cond += o.cond; cool += o.coolTime;
    t += o.time; cash += c; done += o.done ? 1 : 0; hits += o.hits; kanjo += o.kanjo; rut += o.rutTime; pot += o.potHits; dist += o.dist;
    cyc += o.cycleHits; car += o.carHits; zone += o.zoneTime; zones += o.zones;
  }
  return { reveal: rev / N, cond: cond / N, cool: cool / N, cyc: cyc / N, car: car / N, zone: zone / N, zones: zones / N, pace: dist / t, t: t / N, cash: cash / N, done: done / N, hits: hits / N, caught: caught / N, kanjo: kanjo / N, rut: rut / N, pot: pot / N,
    perMin: 60 * cash / (t + N * D.RUN_OVERHEAD_S) };
}
const N = QUICK ? 10 : 30;
const MAXCREW = { makanga: 5, rada: 3, stage: 5 };
const matrix = [];
for (const r of D.ROUTES) for (const vid of r.allow) {
  const v = D.vehicle(vid);
  const row = { route: r.id, vehicle: vid };
  row.steady = measure(r, v, {}, {}, skill('steady'), N, 5000);
  if (!QUICK) { row.casual = measure(r, v, {}, {}, skill('casual'), N, 5000); row.bot = measure(r, v, {}, {}, skill('bot'), N, 5000); }
  row.steadyMax = measure(r, v, D.maxUp(v), MAXCREW, skill('steady'), N, 5000, { stagePermit: true });
  // revision 7: the same, plus every Base part at its top tier with the compound that suits the route fitted
  row.steadyG = measure(r, v, Object.assign({}, D.maxUp(v), D.maxParts(v, r)), MAXCREW, skill('steady'), N, 5000, { stagePermit: true });
  matrix.push(row);
}
const cell = (rid, vid) => matrix.find(m => m.route === rid && m.vehicle === vid);
function bestCell(rid) { let b = null; for (const m of matrix) if (m.route === rid && (!b || m.steady.perMin > b.steady.perMin)) b = m; return b; }
// classic reference (endless, v1.0.0 constants) per tier
const classic = {};
for (const sk of D.SKILLS) {
  const a = [];
  for (let s = 1; s <= (QUICK ? 10 : 40); s++) a.push(H.run(withSkill({}, sk), 1000 + s, 0, 600));
  a.sort((x, y) => x.time - y.time);
  const sc = a.map(o => o.score).sort((x, y) => x - y);
  classic[sk.id] = { medianTime: a[a.length >> 1].time, medianScore: sc[sc.length >> 1] };
}

// ---------- 2b. kanjo: what each offence earns and costs, and what the lawful alternative is worth ----------
// Same seeds as the matrix, steady tier, stock vehicle, so every row is a paired comparison with the compliant run.
const kanjoRows = [];
for (const r of D.ROUTES) {
  if (r.tier < 1) continue;
  const b = bestCell(r.id), v = D.vehicle(b.vehicle), sk = skill('steady');
  const row = { route: r.id, tier: r.tier, vehicle: v.id, clean: b.steady };
  row.overload = measure(r, v, {}, {}, sk, N, 5000, { overload: true }, ['overload']);
  row.offstage = measure(r, v, {}, {}, sk, N, 5000, { offstage: true }, ['offstage']);
  row.pirate = measure(r, v, {}, {}, sk, N, 5000, {}, ['pirate']);
  row.permit = measure(r, v, {}, {}, sk, N, 5000, { stagePermit: true });
  const big = D.nextClass(r);
  if (big) {
    row.big = big.id;
    row.oversize = measure(r, big, {}, {}, sk, N, 5000, {}, ['oversize']);
    row.bigLegal = measure(r, big, {}, {}, sk, N, 5000, {});
  }
  kanjoRows.push(row);
}
// ---------- 2c. road surfaces: dry against rain mud on every route with murram, licensed classes plus the endorsed one ----------
const surfRows = [];
for (const r of D.ROUTES) {
  if (!r.surf.includes('m')) continue;
  const big = D.nextClass(r), vids = r.allow.concat(big ? [big.id] : []);
  for (const vid of vids) {
    const v = D.vehicle(vid), sk = skill('steady');
    const dry = r.allow.includes(vid) ? cell(r.id, vid).steady : measure(r, v, {}, {}, sk, N, 5000);
    surfRows.push({ route: r.id, vehicle: vid, endorsed: !r.allow.includes(vid), dry, rain: measure(r, v, {}, {}, sk, N, 5000, { rain: true, wet: true }) });   // revision 6: a rain trip also wets the tarmac part of a mixed route
  }
}
(function surfaceChecks() {
  const sr = (rid, vid) => surfRows.find(x => x.route === rid && x.vehicle === vid);
  check(cell('h1a', 'car').steady.perMin > cell('h1a', 'tuk').steady.perMin, 'the taxi must still out-earn the tuk tuk on the dry village loop');
  for (const r of D.ROUTES) if (r.surf.includes('m') && r.allow.includes('tuk')) {
    const top = r.allow.map(a => D.vehicle(a)).sort((a, b) => b.rank - a.rank)[0];
    if (top.id === 'tuk') continue;
    const keep = x => x.rain.pace / x.dry.pace;   // average pace is robust to crashes; income per minute is noisy at this sample size
    check(keep(sr(r.id, 'tuk')) > keep(sr(r.id, top.id)), 'rain on ' + r.id + ' should cost the ' + top.id + ' a bigger share of its pace than the tuk tuk');
  }
  for (const x of surfRows) check(x.rain.pace < x.dry.pace, 'rain should slow ' + x.vehicle + ' on ' + x.route);
  for (const r of D.ROUTES) if (r.surf.includes('m') && D.nextClass(r)) { // the endorsed class must be slower on the road than the top licensed class
    const top = r.allow.map(a => D.vehicle(a)).sort((a, b) => b.rank - a.rank)[0];
    check(sr(r.id, D.nextClass(r).id).dry.pace < sr(r.id, top.id).dry.pace, 'the endorsed ' + D.nextClass(r).id + ' should be slower than the ' + top.id + ' on ' + r.id);
  }
})();
const tierAgg = [];
for (let t = 1; t <= 4; t++) {
  const rows = kanjoRows.filter(k => k.tier === t);
  const avg = key => { const xs = rows.filter(k => k[key]).map(k => k[key].perMin / k.clean.perMin); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; };
  const caught = key => { const xs = rows.filter(k => k[key]).map(k => k[key].caught); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; };
  const a = { tier: t, n: rows.length, overload: avg('overload'), offstage: avg('offstage'), pirate: avg('pirate'), oversize: avg('oversize'), permit: avg('permit'), caught: caught('overload') };
  tierAgg.push(a);
  if (t >= 2) for (const k of ['overload', 'offstage', 'pirate', 'oversize']) if (a[k] !== null) check(a[k] < 1, 'tier ' + t + ' offence ' + k + ' pays ' + pct(a[k]) + ' of a compliant run on average: it should lose');
}
check(kanjoRows.reduce((a, k) => a + k.permit.perMin / k.clean.perMin, 0) / kanjoRows.length > 1.05, 'stage permits do not raise income by at least 5% on average');
const permitRows = D.HUBS.map(h => {
  // averaged over every core route of the hub that has kanjo (best licensed vehicle on each)
  const ks = kanjoRows.filter(k => { const r = D.route(k.route); return !r.optional && r.hub === h.n; });
  const mean = f => ks.reduce((a, k) => a + f(k), 0) / ks.length;
  const clean = mean(k => k.clean.perMin), withPermit = mean(k => k.permit.perMin), gain = withPermit - clean;
  const out = { hub: h, routes: ks.map(k => k.route).join(', '), clean, withPermit, gain, payback: gain > 0 ? h.stagePermit / gain : null, offstage: mean(k => k.offstage.perMin) };
  check(out.payback !== null && out.payback < 60, 'stage permit for ' + h.name + ' does not pay back within 60 minutes');
  return out;
});

// ---------- 2d. revision 6: the same offences on night trips (night stage fare, night fine, night road) ----------
// Paired like 2b: same seeds, same vehicle, steady tier, every run a full night trip in clear weather.
// extra = {} for this run, or { pre72: true } to replay the revision 7.1 night (only for the replay checks below)
function nightRow(k, extra) {
  const r = D.route(k.route), v = D.vehicle(k.vehicle), sk = skill('steady'), NT = Object.assign({ tod: 'night' }, extra);
  const row = { route: r.id, tier: r.tier, vehicle: v.id, clean: measure(r, v, {}, {}, sk, N, 5000, NT) };
  row.overload = measure(r, v, {}, {}, sk, N, 5000, Object.assign({ overload: true }, NT), ['overload']);
  row.offstage = measure(r, v, {}, {}, sk, N, 5000, Object.assign({ offstage: true }, NT), ['offstage']);
  row.pirate = measure(r, v, {}, {}, sk, N, 5000, NT, ['pirate']);
  const big = D.nextClass(r);
  if (big) { row.big = big.id; row.oversize = measure(r, big, {}, {}, sk, N, 5000, NT, ['oversize']); }
  return row;
}
const kanjoNight = kanjoRows.map(k => nightRow(k, {}));
const tierNight = [];
for (let t = 1; t <= 4; t++) {
  const rows = kanjoNight.filter(k => k.tier === t);
  const avg = key => { const xs = rows.filter(k => k[key]).map(k => k[key].perMin / k.clean.perMin); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; };
  const a = { tier: t, n: rows.length, overload: avg('overload'), offstage: avg('offstage'), pirate: avg('pirate'), oversize: avg('oversize') };
  tierNight.push(a);
  if (t >= 2) for (const k of ['overload', 'offstage', 'pirate', 'oversize']) if (a[k] !== null) check(a[k] < 1, 'at night, tier ' + t + ' offence ' + k + ' pays ' + pct(a[k]) + ' of a compliant night run on average: it should lose');
}

// ---------- 2e. revision 6: what each condition does to one trip (steady tier, stock vehicle, same seeds as the matrix) ----------
// kind: night | wet | fog | heat | a named stack. base = the clear day run of the same route, vehicle and seeds.
const condRows = [];
function cond(kind, rid, vid, opts) {
  const r = D.route(rid), v = D.vehicle(vid), sk = skill('steady');
  const base = r.allow.includes(vid) ? cell(rid, vid).steady : measure(r, v, {}, {}, sk, N, 5000);
  const row = { kind, route: rid, vehicle: vid, opts, base, m: measure(r, v, {}, {}, sk, N, 5000, opts) };
  condRows.push(row); return row;
}
for (const r of D.ROUTES) {
  const vid = bestCell(r.id).vehicle;
  cond('night', r.id, vid, { tod: 'night' });
  if (!r.surf.includes('m')) cond('wet', r.id, vid, { rain: true, wet: true });
}
for (const rid of ['h1b', 'h4b']) for (const vid of D.route(rid).allow) { if (vid !== bestCell(rid).vehicle) cond('night', rid, vid, { tod: 'night' }); }
for (const vid of D.route('h4b').allow) if (vid !== bestCell('h4b').vehicle) cond('wet', 'h4b', vid, { rain: true, wet: true });
for (const rid of Object.keys(D.FOG.segs)) for (const vid of D.route(rid).allow) cond('fog', rid, vid, { fog: true });
for (const rid of Object.keys(D.HEAT.segs)) for (const vid of D.route(rid).allow) cond('heat', rid, vid, { heat: true });
const STACKS = [
  { id: 'A', name: 'Night plus wet tarmac in Nairobi', route: 'h4b', vehicle: 'minibus', opts: { tod: 'night', rain: true, wet: true }, seg: 2, frac: 0.5 },
  { id: 'B', name: 'Dawn plus highland fog on the hill run, where the fog begins', route: 'h2b', vehicle: 'mpv', opts: { tod: 'dawn', fog: true }, seg: 1, frac: 0.25 },
  { id: 'C', name: 'The same trip at its last stop (full day light, still in fog)', route: 'h2b', vehicle: 'mpv', opts: { tod: 'dawn', fog: true }, seg: 3, frac: 1 },
  { id: 'D', name: 'Night plus fog on the hill run in the tuk tuk (reveal floor)', route: 'h2b', vehicle: 'tuk', opts: { tod: 'night', fog: true }, seg: 2, frac: 0.6 },
  { id: 'E', name: 'Night plus rain plus fog at Mau Summit in a bus (pace floor)', route: 'x67', vehicle: 'bus', opts: { tod: 'night', rain: true, wet: true, fog: true }, seg: 3, frac: 0.5 },
  { id: 'F', name: 'Night plus rain mud plus fog on the hill run (mud is outside the cap)', route: 'h2b', vehicle: 'mpv', opts: { tod: 'night', rain: true, wet: true, fog: true }, seg: 2, frac: 0.6 },
  { id: 'G', name: 'A hot day on the Coast link in a bus (visual only from revision 7.2)', route: 'x49', vehicle: 'bus', opts: { heat: true }, seg: 6, frac: 0.8 }
];
for (const x of STACKS) if (x.id !== 'C') x.row = cond('stack ' + x.id, x.route, x.vehicle, x.opts);
STACKS.find(x => x.id === 'C').row = STACKS.find(x => x.id === 'B').row;
(function conditionChecks() {
  // pace is distance over time for the whole sample, the same robust measure the rain check uses
  // Checked where the designed loss is clear of the noise of 30 seeds: night on unlit roads (rural, country and trunk classes,
  // 8% of pace or more), wet tarmac everywhere, fog everywhere, and every stack. Night in towns and Nairobi (2% to 5% of pace)
  // and heat (1% to 4%) are too small to gate on a 30-seed sample: they are reported in T33 and T34, and their size and order
  // are guaranteed by the static checks on the design tables. Revision 7.2 (Q37): a hot trip must be the clear day trip, run
  // for run: the same pace, time, hits, completions and income, and no cooling time. That covers stack G too.
  const same = (a, b) => a.pace === b.pace && a.t === b.t && a.hits === b.hits && a.done === b.done && a.perMin === b.perMin && a.reveal === b.reveal;
  for (const x of condRows) {
    const area = D.areaOf(D.route(x.route));
    if (x.kind === 'night' && !['rural', 'country', 'trunk'].includes(area)) continue;
    if (x.kind === 'heat' || x.kind === 'stack G') { check(x.m.cool === 0 && x.base.cool === 0 && same(x.m, x.base), 'a hot trip should match the clear day trip, with no cooling time, for the ' + x.vehicle + ' on ' + x.route + ' (Q37)'); continue; }
    check(x.m.pace < x.base.pace, x.kind + ' should slow the ' + x.vehicle + ' on ' + x.route);
  }
  // revision 7.2 (Q38): every measured night and fog trip keeps the unlit reveal at or above the new floor on average, and the
  // darkest designed case (stack D: tuk tuk, rural night, fog on the hill run) still reaches the floor
  for (const x of condRows) if (x.m.reveal < D.STACK.revealFloor - 1e-9) check(false, 'measured unlit reveal under the floor for the ' + x.vehicle + ' on ' + x.route + ' (' + x.kind + ')');
  (function () { const d = STACKS.find(x => x.id === 'D'); const c = D.config(D.route(d.route), D.vehicle(d.vehicle), {}, {}, d.opts);
    check(D.stack(c.NIGHT_LOSS, c.SURF[d.seg], 1).unlit === D.STACK.revealFloor && d.row.m.reveal >= D.STACK.revealFloor - 1e-9 && d.row.m.reveal < 0.80, 'stack D is no longer the darkest case on the reveal floor'); })();
  const nightRows = condRows.filter(x => x.kind === 'night');
  const avgBy = area => { const xs = nightRows.filter(x => D.areaOf(D.route(x.route)) === area && x.vehicle === bestCell(x.route).vehicle).map(x => x.m.reveal); return xs.reduce((a, b) => a + b, 0) / xs.length; };
  check(avgBy('rural') < avgBy('town') && avgBy('town') < avgBy('city'), 'measured night reveal must be shortest on rural roads and longest in Nairobi');
})();

// ---------- 2f. revision 7: what each Base part does on one trip (steady tier, otherwise stock vehicle, same seeds) ----------
// Each row pairs the part at its top tier with the stock vehicle on the same route, seeds and conditions.
const PART_TESTS = [
  ['engine', 'h1a', 'tuk', {}], ['engine', 'x23', 'mpv', {}], ['engine', 'x34', 'van', {}], ['engine', 'x56', 'minibus', {}], ['engine', 'x68', 'bus', {}],
  ['brakes', 'h2a', 'mpv', { rain: true, wet: true }], ['brakes', 'x23', 'mpv', { rain: true, wet: true }], ['brakes', 'h3a', 'van', { rain: true, wet: true }],
  ['tyreM', 'h1b', 'tuk', { rain: true, wet: true }], ['tyreM', 'h1b', 'car', { rain: true, wet: true }], ['tyreM', 'h1b', 'mpv', { rain: true, wet: true }], ['tyreM', 'h2b', 'mpv', { rain: true, wet: true }], ['tyreM', 'h2b', 'mpv', {}], ['tyreM', 'h1a', 'car', {}],
  ['tyreW', 'h4b', 'van', { rain: true, wet: true }], ['tyreW', 'h4b', 'minibus', { rain: true, wet: true }], ['tyreW', 'h4b', 'bus', { rain: true, wet: true }], ['tyreW', 'x34', 'van', { rain: true, wet: true }],
  ['tyreA', 'h1b', 'mpv', { rain: true, wet: true }], ['tyreA', 'h2b', 'mpv', { rain: true, wet: true }],
  ['susp', 'h2b', 'mpv', {}], ['susp', 'h1a', 'car', {}],
  ['seats', 'x34', 'van', {}], ['seats', 'x56', 'bus', {}],
  ['lamps', 'h1a', 'tuk', { tod: 'night' }], ['lamps', 'h2b', 'mpv', { tod: 'night' }], ['lamps', 'x67', 'bus', { tod: 'night' }], ['lamps', 'h4b', 'minibus', { tod: 'night' }], ['lamps', 'h2b', 'mpv', { fog: true }]
];
const partRows = PART_TESTS.map(([pid, rid, vid, opts]) => {
  const p = D.part(pid), r = D.route(rid), v = D.vehicle(vid), sk = skill('steady'), up = { [pid]: p.tiers };
  if (p.compound) up.fit = p.compound;
  const plain = !Object.keys(opts).length;
  return { part: pid, route: rid, vehicle: vid, opts, base: plain ? cell(rid, vid).steady : measure(r, v, {}, {}, sk, N, 5000, opts), m: measure(r, v, up, {}, sk, N, 5000, opts) };
});
(function partChecks() {
  // Gated only where the designed effect is clear of the noise of the sample: tyres in rain (a tenth of the pace on the
  // affected segments), brakes (a shorter wet zone), suspension (shorter ruts) and seats (the bonus, never less cash).
  // The engine (up to 4.5% of pace) and night lights (about 1% of pace) are reported, and guaranteed by the design checks above.
  for (const x of partRows) {
    const wetRain = !!x.opts.rain;
    if (x.part === 'tyreM' && wetRain) check(x.m.pace > x.base.pace, 'murram tyres should speed up the ' + x.vehicle + ' in rain on ' + x.route);
    if (x.part === 'tyreW') check(x.m.pace > x.base.pace, 'wet tyres should speed up the ' + x.vehicle + ' on wet tarmac on ' + x.route);
    if (x.part === 'susp' && x.base.rut > 0) check(x.m.rut < x.base.rut, 'suspension should shorten the time in ruts for the ' + x.vehicle + ' on ' + x.route);
    if (x.part === 'seats') check(x.m.cash >= x.base.cash && x.m.t === x.base.t, 'seats and cabin must only add to the trip bonus (' + x.route + ')');
    if (x.part === 'lamps' && x.opts.tod) check(x.m.reveal > x.base.reveal || D.areaOf(D.route(x.route)) === 'cbd', 'night lights should lengthen the unlit reveal distance on ' + x.route);
  }
})();
// 4.5 overlap, re-measured with every Base part: on each route that licenses two neighbouring classes, the smaller class
// with everything against the bigger class at stock and with everything.
const overlapRows = [];
for (const r of D.ROUTES) {
  const vs = r.allow.map(a => D.vehicle(a)).sort((a, b) => a.rank - b.rank);
  for (let i = 0; i + 1 < vs.length; i++) if (vs[i + 1].rank === vs[i].rank + 1) {
    const sm = cell(r.id, vs[i].id), bg = cell(r.id, vs[i + 1].id);
    overlapRows.push({ route: r.id, small: vs[i].id, big: vs[i + 1].id, smallStock: sm.steady.perMin, smallMax: sm.steadyMax.perMin, smallG: sm.steadyG.perMin, bigStock: bg.steady.perMin, bigMax: bg.steadyMax.perMin, bigG: bg.steadyG.perMin, ok: sm.steadyG.perMin < bg.steadyG.perMin });
  }
}
(function overlapCheck() {
  const x = overlapRows.find(o => o.route === 'x23' && o.small === 'mpv');
  check(x && x.ok, 'a fully fitted 7-seater MPV out-earns a fully fitted 14-seater van on x23 (the 4.5 overlap rule)');
  const bad = overlapRows.filter(o => !o.ok);
  check(bad.length <= Math.floor(overlapRows.length / 5), 'on ' + bad.length + ' of ' + overlapRows.length + ' routes the smaller class with everything out-earns the next class with everything (' + bad.map(o => o.route + ' ' + o.small).join(', ') + ')');
})();

// ---------- 3. career playthrough with a greedy reference player ----------
// risk = false: compliant player (the tuning target). risk = true: overloads and works off-stage whenever its respect
// dent is small, and drives the next route without a licence while saving for it.
// mode = { rain, oldTraffic, noHazards, night, noPremium, wet, fog, heat, pre72 }. pre72 = the revision 7.1 heat cost, rural night
// and reveal floor (design.cjs REV71), used only by the replays of the saved revision 6 and revision 7 careers. The official careers run with everything on: the revision 5
// traffic, encounters and rain, and the revision 6 time of day, wet tarmac, highland fog and Coast heat.
// The comparison careers switch one thing off at a time (see section 3b).
const RISK_DENT_MAX = 16;
function career(sk, seedBase, risk, mode) {
  mode = mode || {};
  const st = { cash: 0, earned: 0, spent: 0, fines: 0, releases: 0, time: 0, runs: 0, respect: D.vehicle('tuk').respect + D.route('h1a').respect, dent: 0,
    // revision 8.4 (spec 12, AC-17): play is a lifetime sum of per-trip play awards (5 completed, 1 early end).
    // carried is 0 (spec 12: migration not modelled; sim plays fresh careers). pimp is 0 (spec 12: reference
    // buys no kits before core completion). total84 reads total = core + pimp + play + carried - dent, floored
    // at 0. rev84 state only accumulates when mode.rev84 is on; the Phase 8 BASE replay keeps st.play = 0.
    play: 0, carried: 0, pimp: 0, playBy: { completed: 0, earlyEnd: 0 },
    rev84: { stepRespect: [], partWait: {}, firstRank: {}, lastWaitMin: 0 },
    owned: ['tuk'], open: ['h1a'], permits: {}, reached: { 1: true }, impound: {}, style: {}, up: { tuk: {} }, crew: { makanga: 0, rada: 0, stage: 0 },
    trips: {}, vdist: { tuk: 0 }, ema: {}, tries: {}, log: [], seed: seedBase, stuck: null,
    kanjo: { offenceRuns: 0, caught: 0, impounds: 0, dentTotal: 0, gateWaitRuns: 0, lostBonus: 0 },
    firstRain: false, rain: { murramTrips: 0, rainTrips: 0, scripted: 0 }, rc: {}, headlights: false, gatedTrips: 0,
    ovSpend: { tukNitro: 0, overlap: 0, tukNitroMajors: 0, overlapMajors: 0 }, ov: null, tukNitroTrips: 0,
    gar: { spent: { performance: 0, comfort: 0, lights: 0 }, tiers: 0, majorsSpent: 0, majorsTiers: 0, log: [] },
    wx: { night: 0, dusk: 0, dawn: 0, wetTrips: 0, tarmacRain: 0, tarmacTrips: 0, fog: 0, fogRouteTrips: 0, heat: 0, heatRouteTrips: 0, stacked: 0, any: 0, coolTime: 0, nightDone: 0, dayTrips: 0, dayDone: 0, ruralNight: 0, ruralNightReveal: 0, ruralNightDone: 0 }, vru: { trips: 0, contacts: 0, carContacts: 0, dent: 0, zoneTime: 0, zones: 0 } };
  const HARD_LIMIT_S = 60 * 3600;
  const free = vid => st.owned.includes(vid) && !st.impound[vid];
  // revision 8.4 (spec 12): total meter and gate reader. total = max(0, core + pimp + play + carried - dent).
  // Part, kit and overlap cards read the whole meter; route and vehicle cards read core + play + carried +
  // min(pimp, floor(gate * 0.10)) - dent (section 4.1). pimp is 0 in the reference career (spec 12).
  const total84 = () => mode.rev84 ? Math.max(0, st.respect + st.pimp + st.play + st.carried - st.dent) : (st.respect - st.dent);
  const gateFor84 = gate => mode.rev84 ? Math.max(0, st.respect + st.play + st.carried + Math.min(st.pimp, Math.floor(gate * 0.10)) - st.dent) : (st.respect - st.dent);
  function markTier84() {
    if (!mode.rev84) return;
    const r = D.rankOf84(total84());
    if (st.rev84.firstRank[r.name] === undefined) st.rev84.firstRank[r.name] = st.time / 60;
  }
  // revision 7: mode.garage = true (every category of new Base part) or a list of categories. Absent = every new part at stock.
  const gOn = cat => mode.garage === true || (Array.isArray(mode.garage) && mode.garage.includes(cat));
  // the compound the reference player fits for a route: a free swap between owned compounds in Base, by the route's
  // surface only (never by the forecast). Murram route: murram, else all-round, else wet. No murram: wet, else all-round.
  function fitFor(vid, rid) {
    const u = st.up[vid];
    if (D.route(rid).surf.includes('m')) return u.tyreM ? 'm' : u.tyreA ? 'a' : u.tyreW ? 'w' : undefined;
    return u.tyreW ? 'w' : u.tyreA ? 'a' : undefined;
  }

  function play(rid, vid) {
    const r = D.route(rid), v = D.vehicle(vid), licensed = st.open.includes(rid);
    const offs = [];
    if (risk && st.dent <= RISK_DENT_MAX && r.tier >= 1) { offs.push('overload'); if (!st.permits[r.hub]) offs.push('offstage'); }
    if (!licensed) offs.push('pirate');
    const seed = ++st.seed;
    // rain (revision 5): the first licensed trip on the scripted route is a rain trip; after that, every trip on a route with
    // murram is a rain trip with RAIN_RULE.chance, rolled from the trip seed on its own stream. The reference player never
    // changes vehicle or route because of the forecast: it drives into the rain and accepts the slower trip.
    let rain = false;
    if (mode.rain && r.surf.includes('m')) {
      st.rain.murramTrips++;
      if (!st.firstRain) { if (rid === D.RAIN_RULE.firstRoute && licensed) { rain = true; st.firstRain = true; st.rain.scripted++; } }
      else rain = H.roll(seed, D.RAIN_RULE.stream, D.salt(r.id)) < D.RAIN_RULE.chance;
      if (rain) st.rain.rainTrips++;
    }
    // ---- revision 6 conditions. Each is one roll from the trip seed on its own stream, so replays are deterministic and
    // switching one system on never moves another system's rolls. The reference player never reacts to any of them.
    const runIdx = st.rc[rid] || 0; st.rc[rid] = runIdx + 1;
    // time of day: the first trips on the village loop are day trips by rule, everything else is rolled
    let tod = 'day';
    if (mode.night && !(rid === D.TOD.dayFirst.route && runIdx < D.TOD.dayFirst.runs)) tod = D.todOf(H.roll(seed, D.TOD.stream, D.salt(r.id)), r).light;
    // revision 8.3: without Headlights every trip is a day trip. The roll above is made exactly as before (no extra roll,
    // no skipped seed); a night, dawn or dusk result becomes day after it.
    if (mode.headlights && !st.headlights && tod !== 'day') { tod = 'day'; st.gatedTrips++; }
    // rain on a route with no murram (wet tarmac only): the same roll and chance as on murram, and never before the first rain trip
    if (mode.rain && mode.wet && !r.surf.includes('m')) {
      st.wx.tarmacTrips++;
      if (st.firstRain) rain = H.roll(seed, D.RAIN_RULE.stream, D.salt(r.id)) < D.RAIN_RULE.chance;
      if (rain) st.wx.tarmacRain++;
    }
    const wetNow = rain && !!mode.wet && /[th]/.test(r.surf);
    let fog = false, heat = false;
    if (mode.fog && D.FOG.segs[rid]) { st.wx.fogRouteTrips++; fog = H.roll(seed, D.FOG.stream, D.salt(r.id)) < D.FOG.chance; }
    if (mode.heat && D.HEAT.segs[rid]) { st.wx.heatRouteTrips++; heat = tod === 'day' && H.roll(seed, D.HEAT.stream, D.salt(r.id)) < D.HEAT.chance; }
    if (tod !== 'day') st.wx[tod]++;
    if (wetNow) st.wx.wetTrips++;
    if (fog) st.wx.fog++;
    if (heat) st.wx.heat++;
    const nCond = (tod !== 'day' ? 1 : 0) + (rain ? 1 : 0) + (fog ? 1 : 0) + (heat ? 1 : 0);
    if (nCond >= 1) st.wx.any++;
    if (nCond >= 2) st.wx.stacked++;
    const opts = { stagePermit: !!st.permits[r.hub], overload: offs.includes('overload'), offstage: offs.includes('offstage'), catchP: offs.length ? D.catchP(r, offs.length) : 0,
      lanes: !!mode.lanes, rain, oldTraffic: !!mode.oldTraffic, noHazards: !!mode.noHazards, tod, wet: !!mode.wet, fog, heat, noPremium: !!mode.noPremium, pre72: !!mode.pre72 };
    const fareTod = mode.noPremium ? 'day' : tod;   // comparison careers only: the night road without the night fare
    const upNow = mode.garage ? Object.assign({}, st.up[vid], { fit: fitFor(vid, rid) }) : st.up[vid];
    const o = H.run(withSkill(D.config(r, v, upNow, st.crew, opts), sk), seed, D.tripLen(r), 900);
    st.wx.coolTime += o.coolTime;
    // revision 7.2: night trips on rural and country routes, and their average unlit reveal (share of the day distance)
    if (tod === 'night' && ['rural', 'country'].includes(D.areaOf(r))) { st.wx.ruralNight++; st.wx.ruralNightReveal += o.reveal; if (o.done) st.wx.ruralNightDone++; }
    if (tod === 'night') { if (o.done) st.wx.nightDone++; } else if (tod === 'day') { st.wx.dayTrips++; if (o.done) st.wx.dayDone++; }
    st.vru.contacts += o.cycleHits; st.vru.carContacts += o.carHits; st.vru.zoneTime += o.zoneTime; st.vru.zones += o.zones;
    if (o.cycleHits > 0) { // contact with a cyclist: trust is lost (a small respect dent), never a reward, never a kanjo matter
      st.vru.trips++;
      const b4 = st.dent; st.dent = Math.min(D.KANJO.DENT_CAP, st.dent + D.VRU.dent); st.vru.dent += st.dent - b4;
    }
    const bonus = D.tripBonus(r, v, st.crew, fareTod, upNow);   // the night premium is on the bonus as well as on the stage fares
    let cash = o.score + (o.done ? bonus : 0);
    st.cash += cash; st.earned += cash; st.runs++;
    if (offs.length) st.kanjo.offenceRuns++;
    if (offs.length && D.areaOf(r) === 'rural') { st.kanjo.ruralOffenceRuns = (st.kanjo.ruralOffenceRuns || 0) + 1; if (o.caught) st.kanjo.ruralCaught = (st.kanjo.ruralCaught || 0) + 1; }
    // revision 8.2: the overlap counters of every trip with an overlap tier, and the tuk tuk trips with nitro fitted
    if (o.ov) { const A = st.ov || (st.ov = { trips: 0, bursts: 0, settled: 0, ends: { time: 0, kanjo: 0, zone: 0, divided: 0, narrow: 0, terminus: 0 }, retargets: 0, extensions: 0, usableMerges: 0, holds: 0, holdTime: 0,
        hitsAfterGrace: 0, nitroGraces: 0, nitroHitsAfterGrace: 0, unsettledRows: 0, minSpare: null, burstTime: 0, boxed: 0 });
      const X = o.ov; A.trips++; for (const k of ['bursts', 'settled', 'retargets', 'extensions', 'usableMerges', 'holds', 'holdTime', 'hitsAfterGrace', 'nitroGraces', 'nitroHitsAfterGrace', 'unsettledRows', 'burstTime', 'boxed']) A[k] += X[k];
      for (const k in X.ends) A.ends[k] += X.ends[k];
      if (X.minSpare !== null && (A.minSpare === null || X.minSpare < A.minSpare)) A.minSpare = X.minSpare; }
    if (vid === 'tuk' && (st.up.tuk.nitro || 0) > 0) st.tukNitroTrips++;
    if (o.lanes) { const A = st.lanes || (st.lanes = { trips: 0, autoMerge: 0, holds: 0, holdAtWiden: 0, holdMax: 0, holdHits: 0, pulloffs: 0, zoneShift: 0, zoneOverlap: 0, zoneLost: 0, rows: 0, rowBad: 0, safeBad: 0, b1: 0, b2: 0, be: 0, windowHits: 0, closedSteps: 0, steps: 0 });
      const Lx = o.lanes; A.trips++; A.autoMerge += Lx.autoMerge; A.holds += Lx.holds; A.holdAtWiden += Lx.holdAtWiden; A.holdMax = Math.max(A.holdMax, Lx.holdMax); A.holdHits += Lx.holdHits; A.pulloffs += Lx.pulloffs;
      A.zoneShift += Lx.zoneShift; A.zoneOverlap += Lx.zoneOverlap; A.zoneLost += Lx.zoneLost; A.rows += Lx.rows; A.rowBad += Lx.rowBad; A.safeBad += Lx.safeBad; A.b1 += Lx.booms[1]; A.b2 += Lx.booms[2]; A.be += Lx.booms.e;
      A.windowHits += Lx.windowHits; A.closedSteps += Lx.closedSteps; A.steps += Lx.steps; }
    if (o.caught) {
      const S = D.stageFare(r, v, {});
      let fine = 0, dent = 0, imp = false;
      for (const id of offs) { fine += D.fine(id, r, v, fareTod); dent += O[id].dent; imp = imp || O[id].impound; }   // the fine uses this trip's stage fare
      const paid = Math.min(st.cash, fine);           // the wallet never goes below zero
      st.cash -= paid; st.fines += paid; cash -= paid;
      const before = st.dent; st.dent = Math.min(D.KANJO.DENT_CAP, st.dent + dent); st.kanjo.dentTotal += st.dent - before;
      st.kanjo.caught++; st.kanjo.lostBonus += bonus;
      if (imp && vid !== 'tuk') { st.impound[vid] = D.KANJO.IMPOUND_TRIPS + 1; st.kanjo.impounds++; }
    } else if (o.done && !offs.length && !o.cycleHits) st.dent = Math.max(0, st.dent - D.KANJO.DENT_HEAL);
    for (const k of Object.keys(st.impound)) { st.impound[k]--; if (st.impound[k] <= 0) delete st.impound[k]; }
    const dt = o.time + D.RUN_OVERHEAD_S; st.time += dt;
    if (o.done && licensed) {
      st.trips[rid] = (st.trips[rid] || 0) + 1;
      if (r.kind === 'link' && !st.reached[r.to]) { st.reached[r.to] = true; st.log.push({ step: 'hub:' + r.to, label: 'Reach hub ' + r.to + ': ' + D.hubOf(r.to).name, kind: 'hub', cost: 0, min: st.time / 60, runs: st.runs, respect: st.respect }); }
    }
    st.vdist[vid] = (st.vdist[vid] || 0) + o.dist;
    if (licensed) {
      const k = rid + '|' + vid, rate = 60 * cash / dt;
      st.tries[k] = (st.tries[k] || 0) + 1;
      st.ema[k] = st.ema[k] === undefined ? rate : st.ema[k] * 0.7 + rate * 0.3;
    }
    // revision 8.4 (spec 12): play-award at bank time. Spec 3.1 caps are not modelled here (the reference is
    // a modest player, not a cap-chaser); spec 12 picks the aggregate 5 / 1. Classic-only trips never run
    // through this career() builder, so Classic goldens are untouched.
    if (mode.rev84) {
      if (o.done) { st.play += D.PLAY84.completed; st.playBy.completed++; }
      else { st.play += D.PLAY84.earlyEnd; st.playBy.earlyEnd++; }
      markTier84();
    }
  }
  function combos(routeIds) {
    const out = [];
    for (const rid of routeIds) for (const vid of D.route(rid).allow) if (free(vid)) out.push([rid, vid]);
    return out;
  }
  function bestCombo(routeIds) {
    let cs = combos(routeIds);
    if (!cs.length) cs = combos(st.open);                                      // impounded: fall back to anything drivable
    for (const c of cs) if ((st.tries[c.join('|')] || 0) < 2) return c;       // try new things twice
    let best = cs[0], bv = -1;
    for (const c of cs) { const e = st.ema[c.join('|')]; if (e > bv) { bv = e; best = c; } }
    return best;
  }
  function recentRoutes() {
    // the newest three open routes that the player can drive on (a player does not go back to farm the village)
    const usable = st.open.filter(rid => combos([rid]).length);
    return usable.slice(-3);
  }
  function spend(amount, label, kind, step) {
    st.cash -= amount; st.spent += amount;
    st.log.push({ step, label, kind, cost: amount, min: st.time / 60, runs: st.runs, respect: st.respect });
  }
  function payReleases() {
    for (const vid of Object.keys(st.impound)) {
      const fee = D.vehicle(vid).release;
      if (st.cash >= fee) { st.cash -= fee; st.releases += fee; delete st.impound[vid]; }
    }
  }
  // small purchases: per-vehicle upgrades (level gated), crew skills, and nganya build stages once Nairobi is reached
  // rid = the route just driven. While saving for a big goal the reference player buys only the tyre compound that suits
  // that route (murram if it has any, otherwise wet) and never the all-round tyre. At completion (withStyle) it buys every part.
  function smallOffers(vids, withStyle, rid) {
    const out = [];
    for (const vid of vids) {
      const v = D.vehicle(vid), lvl = D.levelOf(st.vdist[vid] || 0);
      for (const u of D.upgradesFor(v)) {
        const cur = (st.up[vid][u.id] || 0);
        if (cur < u.tiers && lvl >= cur + 1) out.push({ cost: D.upgradeCost(v, u, cur + 1), apply() { st.up[vid][u.id] = cur + 1; }, label: vid + ' ' + u.id + ' ' + (cur + 1) });
      }
      if (mode.garage) for (const p of D.partsFor(v)) {
        if (!gOn(p.cat) || !st.reached[p.hub] || (p.needsRain && !st.firstRain)) continue;
        if (mode.headlights && !st.headlights && D.HEADLIGHTS.needsFor.includes(p.id)) continue;   // revision 8.3: Night lights need Headlights first
        const cur = st.up[vid][p.id] || 0;
        if (cur >= p.tiers || lvl < D.partLevel(p, cur + 1)) continue;
        if (!withStyle && p.compound && (p.compound === 'a' || !rid || (p.compound === 'm') !== D.route(rid).surf.includes('m'))) continue;
        // revision 8.4 (spec 5.3): gameplay parts read the whole meter. Skip the offer while under the gate
        // and record the minutes waited per part-and-tier for the T9 report rows (spec 12 "New report rows").
        // Wait = time from the first iteration where the Respect gate alone would have blocked, to the first
        // iteration where it no longer does. Level, hub, needsRain, headlights and compound-fit were all
        // checked first, so a logged wait is a pure Respect wait.
        if (mode.rev84) {
          const gate = D.partGate84(p, cur + 1);
          const key = vid + ' ' + p.id + ' ' + (cur + 1), now = st.time / 60;
          const w = st.rev84.partWait[key] || (st.rev84.partWait[key] = { gate, firstBlockedMin: null, unblockedMin: null, min: 0 });
          if (gate > total84()) { if (w.firstBlockedMin === null) w.firstBlockedMin = now; continue; }
          if (w.firstBlockedMin !== null && w.unblockedMin === null) { w.unblockedMin = now; w.min = Math.max(0, now - w.firstBlockedMin); }
        }
        out.push({ cost: D.partCost(v, p, cur + 1), apply() { st.up[vid][p.id] = cur + 1; }, label: vid + ' ' + p.id + ' ' + (cur + 1), garage: p.cat });
      }
      // revision 8.2: the tuk tuk's Nitro boost (after a Taxi is owned) and the Overlap card (its own track: the respect meter,
      // the vehicle level and cash), bought under the same side-purchase rule as every other upgrade
      if (mode.tukNitro && vid === 'tuk' && st.owned.includes(D.TUK_BOOST.needs)) {
        const cur = st.up.tuk.nitro || 0;
        if (cur < D.TUK_BOOST.tiers && lvl >= cur + 1) out.push({ cost: D.round5(D.UPGRADE_BASE_MIN * D.TUK_BOOST.costPct[cur]), apply() { st.up.tuk.nitro = cur + 1; }, label: 'tuk nitro ' + (cur + 1), ovKind: 'tukNitro' });
      }
      if (mode.overlap && D.OVERLAP.classes.includes(vid) && st.reached[2]) {
        const cur = st.up[vid].ovl || 0;
        // revision 8.4: overlap reads the whole meter (spec 4.1 "kits, parts, Headlights and overlap read total").
        if (cur < D.OVERLAP.tiers && lvl >= cur + 1 && total84() >= D.OVERLAP.respect[cur]) out.push({ cost: D.overlapCost(v, cur + 1), apply() { st.up[vid].ovl = cur + 1; }, label: vid + ' ovl ' + (cur + 1), ovKind: 'overlap' });
      }
      if (withStyle && D.NGANYA.vehicles.includes(vid) && st.reached[D.NGANYA.hub]) {
        const cur = st.style[vid] || 0;
        if (cur < D.NGANYA.stages.length) out.push({ cost: D.nganyaCost(v, cur + 1), apply() { st.style[vid] = cur + 1; }, label: vid + ' nganya ' + (cur + 1) });
      }
    }
    for (const c of D.CREW) {
      const cur = st.crew[c.id];
      if (cur < c.levels) out.push({ cost: c.costs[cur], apply() { st.crew[c.id] = cur + 1; }, label: 'crew ' + c.id + ' ' + (cur + 1) });
    }
    return out.sort((a, b) => a.cost - b.cost);
  }
  function noteOv(o) { if (o.ovKind) { st.ovSpend[o.ovKind] += o.cost; if (st.majorsMin === undefined) st.ovSpend[o.ovKind + 'Majors'] += o.cost; } }
  function noteGarage(o) { noteOv(o); if (o.garage) { st.gar.spent[o.garage] += o.cost; st.gar.tiers++; st.gar.log.push({ label: o.label, cost: o.cost, min: st.time / 60, late: st.majorsMin !== undefined }); } }
  // revision 8.3: the reference player buys Headlights as its first side purchase, as soon as it can pay for them (after
  // run 1). mode.headlights === 'never' is the check career that never buys them.
  function buyHeadlights() {
    if (!mode.headlights || mode.headlights === 'never' || st.headlights || !st.reached[D.HEADLIGHTS.hub] || st.cash < D.HEADLIGHTS.cost) return;
    st.headlights = true; spend(D.HEADLIGHTS.cost, 'headlights', 'small');
  }
  function buySmall(vids, ceiling, rid) {
    if (D.HEADLIGHTS.cost <= ceiling) buyHeadlights();
    for (;;) {
      const o = smallOffers(vids, false, rid).find(x => x.cost <= ceiling && x.cost <= st.cash);
      if (!o) return;
      o.apply(); spend(o.cost, o.label, 'small'); noteGarage(o);
    }
  }

  for (const step of D.GOLDEN_PATH) {
    const s = stepItem(step);
    for (;;) {
      payReleases();
      const need = s.needs.find(([rid, n]) => (st.trips[rid] || 0) < n);
      // revision 8.4 (spec 4.1): route and vehicle gates read core + play + carried + min(pimp, 10% of gate) - dent.
      // s.kind === 'p' (stage permit): gate is 0, no Respect check (DECISIONS item 6: no permit gate).
      const respectOk = (s.gate || 0) === 0 ? true : gateFor84(s.gate) >= s.gate;
      if (!need && st.cash >= s.cost && respectOk) break;
      if (st.time > HARD_LIMIT_S) { st.stuck = step; break; }
      if (!need && st.cash >= s.cost && !respectOk) st.kanjo.gateWaitRuns++;
      let c;
      if (need) c = bestCombo([need[0]]);
      else if (risk && s.kind === 'r' && st.dent <= RISK_DENT_MAX && s.item.allow.some(free)) {
        // drive the route without its licence while saving for it (best owned vehicle the licence would cover)
        const vid = s.item.allow.filter(free).sort((a, b) => D.vehicle(b).rank - D.vehicle(a).rank)[0];
        c = [s.id, vid];
      } else c = bestCombo(recentRoutes());
      play(c[0], c[1]);
      buySmall([c[1]], s.cost * 0.15, c[0]);      // side purchases worth up to 15% of the current big goal (revision 7: Base parts under the same rule)
    }
    if (st.stuck) break;
    if (s.kind === 'v') { st.owned.push(s.id); st.up[s.id] = {}; st.vdist[s.id] = 0; }
    else if (s.kind === 'r') st.open.push(s.id);
    else st.permits[s.item.n] = true;
    st.respect += s.respect;
    spend(s.cost, s.label, s.kind === 'v' ? 'vehicle' : s.kind === 'r' ? 'route' : 'permit', step);
    // revision 8.4 (spec 12 "New report rows"): Respect meter at each big-step moment for the T9-rev84 row,
    // and mark any newly-reached named tier.
    if (mode.rev84) { st.rev84.stepRespect.push({ step, min: st.time / 60, total: total84() }); markTier84(); }
  }
  st.majorsMin = st.time / 60; st.majorsRuns = st.runs;
  st.gar.majorsSpent = st.gar.spent.performance + st.gar.spent.comfort + st.gar.spent.lights; st.gar.majorsTiers = st.gar.tiers;
  st.gar.majorsByCat = Object.assign({}, st.gar.spent);

  // completion: every upgrade tier on every vehicle, every crew level, every nganya build stage
  // (the revision 8.3 check career that never buys Headlights stops at its last core purchase: Night lights stay locked for it)
  if (!st.stuck && mode.headlights !== 'never') {
    for (;;) {
      payReleases();
      const all = smallOffers(st.owned, true);
      const gated = st.owned.filter(vid => D.upgradesFor(D.vehicle(vid)).some(u => (st.up[vid][u.id] || 0) < u.tiers)
        || (mode.tukNitro && vid === 'tuk' && (st.up.tuk.nitro || 0) < D.TUK_BOOST.tiers)
        || (mode.overlap && D.OVERLAP.classes.includes(vid) && (st.up[vid].ovl || 0) < D.OVERLAP.tiers && total84() >= D.OVERLAP.respect[st.up[vid].ovl || 0])
        || (mode.garage && D.partsFor(D.vehicle(vid)).some(p => gOn(p.cat) && st.reached[p.hub] && (!p.needsRain || st.firstRain) && (st.up[vid][p.id] || 0) < p.tiers)));
      if (!all.length && !gated.length) break;
      if (st.time > HARD_LIMIT_S) { st.stuck = 'completion'; break; }
      buyHeadlights();
      const affordable = all.find(x => x.cost <= st.cash);
      if (affordable) { affordable.apply(); spend(affordable.cost, affordable.label, 'small'); noteGarage(affordable); continue; }
      // if some vehicle still needs levels and has nothing buyable, drive it; else earn on the best combo
      const needLevel = gated.find(vid => free(vid) && !all.some(x => (x.label.startsWith(vid + ' ') || (vid === 'tuk' && /^tuk /.test(x.label))) && !/nganya/.test(x.label)));
      let c;
      if (needLevel) c = [bestCombo(st.open.filter(rid => D.route(rid).allow.includes(needLevel)).slice(-2))[0], needLevel];
      else c = bestCombo(recentRoutes());
      if (!D.route(c[0]).allow.includes(c[1])) c = bestCombo(recentRoutes());
      play(c[0], c[1]);
    }
  }
  st.totalMin = st.time / 60;
  return st;
}

const tiers = QUICK ? ['steady'] : ['casual', 'steady', 'sharp', 'bot'];
// Revision 6 reference conditions: the revision 5 traffic, encounters and rain, plus time of day, wet tarmac, fog and heat,
// with the revision 6 to 7.1 heat cost, rural night and reveal floor (pre72), so the saved revision 6 run replays exactly.
const REV6 = { rain: true, night: true, wet: true, fog: true, heat: true, pre72: true };
// Revision 7 reference conditions: the revision 6 ones, plus Base: the reference player buys the new gameplay parts under
// the same 15% side-purchase rule as the old upgrades. Cosmetic looks are never bought by the reference player. Replayed only.
const REV7 = Object.assign({}, REV6, { garage: true });
// Revision 7.2 official conditions: the revision 7 ones with the revision 7.2 values (pre72 off): Coast heat visual only,
// the 75% reveal floor, the lighter rural and country night and the rural play lighting clock.
// Revision 8.3: plus the Headlights gate; the reference player buys Headlights as its first side purchase.
// Revision 8.1: the official conditions drive the rural routes on their lane tags (3 lanes with 2-lane pinches).
// Revision 8.2: the reference player also buys the tuk tuk's Nitro boost (once a Taxi is owned) and the Overlap card on every
// class that has it (the minibus and bus as plan data), under the same 15% side-purchase rule, and the bot uses both.
// Revision 8.4 (spec 12, AC-17, authorised 17 November 2026): the official career models rev 8.4 Respect
// (play awards and the new part-tier gates). The Phase 8 BASE replay in overlapChecks keeps rev84 off, so
// sim/out-rev8-p8 still replays exactly. See the rev84 tracker in career() above.
const OFFICIAL = { rain: true, night: true, wet: true, fog: true, heat: true, garage: true, headlights: true, lanes: true, tukNitro: true, overlap: true, rev84: true };
const careers = {};
for (const id of tiers) careers[id] = career(skill(id), 900000, false, OFFICIAL);
// second steady playthrough on other seeds, to show run-to-run spread
if (!QUICK) careers.steadyB = career(skill('steady'), 1700000, false, OFFICIAL);
// the same steady player on the same seeds, taking kanjo risks
careers.steadyRisk = career(skill('steady'), 900000, true, OFFICIAL);
// ---- revision 8.3 checks: Headlights ----
const headlightCheck = (function headlightChecks() {
  const HL = D.HEADLIGHTS, lamps = D.part('lamps');
  // on sale from a fresh save: hub 1, cash only
  check(HL.hub === 1 && HL.cost === 200 && HL.kind === 'unlock' && !HL.needRespect && !HL.needsRain, 'Headlights must be on sale from a fresh save: hub 1, KSh 200, cash only');
  check(HL.needsFor.includes('lamps') && lamps.hub >= HL.hub, 'Night lights must need Headlights first');
  for (const id of Object.keys(careers)) {
    const c = careers[id], iH = c.log.findIndex(e => e.label === 'headlights'), iL = c.log.findIndex(e => / lamps \d/.test(e.label));
    const firstSmall = c.log.find(e => e.kind === 'small');
    check(iH >= 0 && c.log[iH].runs === 1 && firstSmall && firstSmall.label === 'headlights', 'the ' + id + ' career must buy Headlights as its first side purchase, after run 1');
    check(iL < 0 || iH < iL, 'the ' + id + ' career bought Night lights before Headlights');
    check(c.gatedTrips === 0, 'the ' + id + ' career had ' + c.gatedTrips + ' gated trips: runs 1 to 3 are day-first, so buying Headlights after run 1 must gate nothing');
  }
  // a career that never buys Headlights has no night, dawn or dusk trip, and buys no Night lights (kept out of careers{})
  const never = career(skill('steady'), 900000, false, Object.assign({}, OFFICIAL, { headlights: 'never' }));
  check(never.wx.night === 0 && never.wx.dusk === 0 && never.wx.dawn === 0 && never.gatedTrips > 0, 'a career that never buys Headlights drove a night, dawn or dusk trip (' + never.wx.night + ', ' + never.wx.dusk + ', ' + never.wx.dawn + ')');
  check(!never.log.some(e => e.label === 'headlights' || / lamps \d/.test(e.label)), 'a career without Headlights bought Night lights');
  return { majorsMin: never.majorsMin, totalMin: never.totalMin, runs: never.runs, gatedTrips: never.gatedTrips, stuck: never.stuck, wx: never.wx,
    targets: never.log.filter(e => e.step).map(e => ({ step: e.step, min: e.min })) };
})();

// ---- revision 8.1: rural lanes ----
// (1) the same careers on four lanes everywhere (the Phase 6 Headlights conditions): the baseline the lane run is read against.
// (2) the trip study: every rural route, every licensed class and the one class above by endorsement, steady tier, stock,
//     clear dry day, the matrix seeds, on 4 lanes and on the lane tags.
const laneCheck = (function laneChecks() {
  const FOUR = Object.assign({}, OFFICIAL, { lanes: false });
  const tg = c => c.log.filter(e => e.step).map(e => ({ step: e.step, min: e.min }));
  const sum = c => ({ majorsMin: c.majorsMin, totalMin: c.totalMin, runs: c.runs, stuck: c.stuck, kanjo: c.kanjo, lanes: c.lanes || null, targets: tg(c) });
  const four = { steady: career(skill('steady'), 900000, false, FOUR), steadyRisk: career(skill('steady'), 900000, true, FOUR) };
  if (!QUICK) four.steadyB = career(skill('steady'), 1700000, false, FOUR);
  check(!four.steady.lanes && !!careers.steady.lanes, 'the lane map must be on in the official career and off in the 4-lane baseline');
  const L = careers.steady.lanes || {};
  check(L.rowBad === 0 && L.safeBad === 0, 'a spawn row blocked every lane or the safe lane (' + L.rowBad + ', ' + L.safeBad + ')');
  check(L.be === 0, 'a 1-lane boom stood with the safe lane at an edge (' + L.be + ')');
  check(L.zoneOverlap === 0 && L.zoneLost === 0, 'a yield zone overlaps a narrowing window or was pushed past the trip end (' + L.zoneOverlap + ', ' + L.zoneLost + ')');
  check(L.holdHits === 0, 'a hit while waiting on the verge (' + L.holdHits + ')');
  const N2 = QUICK ? 10 : 30, cells = [];
  for (const r of D.ROUTES.filter(r => D.areaOf(r) === 'rural')) {
    const list = r.allow.map(a => [a, true]); const nx = D.nextClass(r); if (nx) list.push([nx.id, false]);
    for (const [vid, licensed] of list) {
      const v = D.vehicle(vid), row = { route: r.id, vehicle: vid, licensed };
      for (const [key, opts] of [['four', {}], ['lanes', { lanes: true }]]) {
        const cfg = withSkill(D.config(r, v, {}, {}, opts), skill('steady'));
        const S = { t: 0, cash: 0, done: 0, hits: 0, kanjo: 0, cyc: 0, dist: 0, autoMerge: 0, holds: 0, pulloffs: 0, zoneShift: 0, zoneOverlap: 0, zoneLost: 0, rows: 0, rowBad: 0, safeBad: 0, b1: 0, b2: 0, be: 0, windowHits: 0, closed: 0, steps: 0 };
        for (let s = 1; s <= N2; s++) {
          const o = H.run(cfg, 5000 + s, D.tripLen(r), 900);
          S.t += o.time; S.cash += o.score + (o.done ? D.tripBonus(r, v, {}, undefined, {}) : 0); S.done += o.done ? 1 : 0; S.hits += o.hits; S.kanjo += o.kanjo; S.cyc += o.cycleHits; S.dist += o.dist;
          if (o.lanes) { const X = o.lanes; S.autoMerge += X.autoMerge; S.holds += X.holds; S.pulloffs += X.pulloffs; S.zoneShift += X.zoneShift; S.zoneOverlap += X.zoneOverlap; S.zoneLost += X.zoneLost; S.rows += X.rows; S.rowBad += X.rowBad; S.safeBad += X.safeBad; S.b1 += X.booms[1]; S.b2 += X.booms[2]; S.be += X.booms.e; S.windowHits += X.windowHits; S.closed += X.closedSteps; S.steps += X.steps; }
        }
        row[key] = { perMin: 60 * S.cash / (S.t + N2 * D.RUN_OVERHEAD_S), t: S.t / N2, pace: S.dist / S.t, done: S.done / N2, hits: S.hits / N2, kanjo: S.kanjo / N2, cyc: S.cyc / N2,
          autoMerge: S.autoMerge, holds: S.holds, pulloffs: S.pulloffs, zoneShift: S.zoneShift, zoneOverlap: S.zoneOverlap, zoneLost: S.zoneLost, rows: S.rows, rowBad: S.rowBad, safeBad: S.safeBad,
          booms1: S.b1, booms2: S.b2, boomsEdge1: S.be, windowHits: S.windowHits / N2, closedShare: S.steps ? S.closed / S.steps : null };
      }
      check(row.lanes.rowBad === 0 && row.lanes.safeBad === 0 && row.lanes.boomsEdge1 === 0 && row.lanes.zoneOverlap === 0, r.id + ' ' + vid + ': a lane rule was broken in the trip study');
      cells.push(row);
    }
  }
  const mean = f => cells.reduce((a, c) => a + f(c), 0) / cells.length;
  const kc = cells.filter(c => D.route(c.route).wAsk > 0);
  const study = { n: N2, seeds: [5001, 5000 + N2], cells,
    earnRatioMean: mean(c => c.lanes.perMin / c.four.perMin), earnRatioMin: Math.min(...cells.map(c => c.lanes.perMin / c.four.perMin)), earnRatioMax: Math.max(...cells.map(c => c.lanes.perMin / c.four.perMin)),
    hits: [mean(c => c.four.hits), mean(c => c.lanes.hits)], done: [mean(c => c.four.done), mean(c => c.lanes.done)], kanjo: [mean(c => c.four.kanjo), mean(c => c.lanes.kanjo)],
    kanjoRatioRoutes: kc.length ? kc.reduce((a, c) => a + c.lanes.kanjo, 0) / kc.reduce((a, c) => a + c.four.kanjo, 0) : null,
    closedShare: [mean(c => c.four.closedShare || 0), mean(c => c.lanes.closedShare)] };
  check(study.kanjoRatioRoutes === null || Math.abs(study.kanjoRatioRoutes - 1) <= 0.15, 'checkpoints per trip on the rural routes are not within 15% of the 4-lane figure (' + (study.kanjoRatioRoutes * 100).toFixed(1) + '%)');
  check(study.closedShare[1] <= 0.0015, 'moving traffic covers every lane for more than 0.15% of driving time (' + (study.closedShare[1] * 100).toFixed(3) + '%)');
  return { tags: D.LANES.tags, geometry: { warn: D.LANES.warn, taper: D.LANES.taper, runoff: D.LANES.runoff, pinchAt: D.LANES.pinchAt, pinchLen: D.LANES.pinchLen }, dens: D.LANES.dens, askExtra: D.LANES.askExtra,
    four: Object.fromEntries(Object.keys(four).map(k => [k, sum(four[k])])),
    official: { steady: sum(careers.steady), steadyRisk: sum(careers.steadyRisk), steadyB: careers.steadyB ? sum(careers.steadyB) : null }, study };
})();

// ---- revision 8.2: tuk tuk nitro and overlap ----
// (1) the same careers without either feature (the Phase 8 lane conditions: these must replay sim/out-rev8-p8 exactly) and
//     with tuk tuk nitro only, so each feature's delta is read on the same seeds;
// (2) the gate: no tuk tuk Nitro boost tier is ever bought before the Taxi;
// (3) the trip study: every core route and every overlap class it licenses, steady tier, clear dry day, on the lane tags,
//     the matrix seeds, stock against overlap tier 1 and tier 4: earnings, completion, hits, bursts, end reasons, the
//     fallback counters (section 11) and checkpoints passed per unit of distance;
// (4) the fairness counters over every trip of the official careers and the study: no deadline row crossed unsettled, the
//     margin before a row at least 0.1 s, hits in the 1.0 s after an overlap grace no higher than after a nitro grace.
const ovCheck = (function overlapChecks() {
  // BASE must also strip rev84 to replay Phase 8 (sim/out-rev8-p8) exactly: that run was before 8.4.
  // NIT strips overlap only, so Phase 9 nitro-only replays also keep rev84 off.
  const BASE = Object.assign({}, OFFICIAL, { tukNitro: false, overlap: false, rev84: false }), NIT = Object.assign({}, OFFICIAL, { overlap: false, rev84: false });
  const tg = c => c.log.filter(e => e.step).map(e => ({ step: e.step, min: e.min }));
  const sum = c => ({ majorsMin: c.majorsMin, totalMin: c.totalMin, runs: c.runs, stuck: c.stuck, earned: c.earned, kanjo: c.kanjo, ov: c.ov, ovSpend: c.ovSpend, tukNitroTrips: c.tukNitroTrips, targets: tg(c),
    buys: c.log.filter(e => / ovl \d|^tuk nitro \d/.test(e.label)).map(e => ({ label: e.label, cost: e.cost, min: e.min, respect: e.respect })) });
  const base = { steady: career(skill('steady'), 900000, false, BASE), steadyRisk: career(skill('steady'), 900000, true, BASE) };
  if (!QUICK) base.steadyB = career(skill('steady'), 1700000, false, BASE);
  const nitro = { steady: career(skill('steady'), 900000, false, NIT) };
  if (!QUICK) nitro.steadyB = career(skill('steady'), 1700000, false, NIT);
  let p8 = null;
  try { p8 = JSON.parse(fs.readFileSync(path.join(__dirname, 'out-rev8-p8', 'result.json'), 'utf8')); } catch (e) { p8 = null; }
  const eq = (a, b) => Math.abs(a - b) < 1e-6;
  check(!!p8 && !p8.quick, 'the saved Phase 8 run in sim/out-rev8-p8 is missing or quick');
  if (p8) {
    check(eq(p8.careers.steady.majorsMin, base.steady.majorsMin) && eq(p8.careers.steady.totalMin, base.steady.totalMin) && p8.careers.steady.runs === base.steady.runs,
      'without tuk tuk nitro and overlap the model no longer replays the Phase 8 steady career (' + p8.careers.steady.majorsMin.toFixed(2) + ' vs ' + base.steady.majorsMin.toFixed(2) + ' min)');
    check(eq(p8.careers.steadyRisk.majorsMin, base.steadyRisk.majorsMin), 'without tuk tuk nitro and overlap the model no longer replays the Phase 8 risk-taking career');
    if (base.steadyB && p8.careers.steadyB) check(eq(p8.careers.steadyB.majorsMin, base.steadyB.majorsMin), 'without tuk tuk nitro and overlap the model no longer replays the Phase 8 second steady career');
  }
  for (const id of Object.keys(careers).concat(['nitroOnly'])) {
    const c = id === 'nitroOnly' ? nitro.steady : careers[id];
    const iCar = c.log.findIndex(e => e.step === 'v:car'), iTuk = c.log.findIndex(e => /^tuk nitro \d/.test(e.label));
    check(iTuk < 0 || (iCar >= 0 && iCar < iTuk), 'the ' + id + ' career bought tuk tuk Nitro boost before the Taxi');
    check(!c.log.some(e => / ovl \d/.test(e.label) && (/^(tuk|car) /.test(e.label))), 'the ' + id + ' career bought overlap for the tuk tuk or the Taxi');
    if (c.ov) check(c.ov.unsettledRows === 0 && (c.ov.minSpare === null || c.ov.minSpare >= D.OVERLAP.spare), 'the ' + id + ' career: an overlap crossed a deadline row unsettled, or settled under 0.1 s before it (' + c.ov.unsettledRows + ', ' + c.ov.minSpare + ')');
  }
  // the trip study
  const N3 = QUICK ? 10 : 30, cells = [];
  for (const r of CORE) for (const vid of r.allow) {
    if (!D.OVERLAP.classes.includes(vid)) continue;
    const v = D.vehicle(vid), row = { route: r.id, vehicle: vid };
    for (const [key, t] of [['stock', 0], ['t1', 1], ['t4', 4]]) {
      const cfg = withSkill(D.config(r, v, t ? { ovl: t } : {}, {}, { lanes: true }), skill('steady'));
      const S = { t: 0, cash: 0, done: 0, hits: 0, kanjo: 0, dist: 0, bursts: 0, settled: 0, ends: { time: 0, kanjo: 0, zone: 0, divided: 0, narrow: 0, terminus: 0 }, retargets: 0, extensions: 0, usableMerges: 0, holds: 0, holdTime: 0, hitsAfterGrace: 0, nitroGraces: 0, nitroHitsAfterGrace: 0, unsettledRows: 0, minSpare: null, pickups: 0 };
      for (let sd = 1; sd <= N3; sd++) {
        const o = H.run(cfg, 5000 + sd, D.tripLen(r), 900);
        S.t += o.time; S.cash += o.score + (o.done ? D.tripBonus(r, v, {}, undefined, {}) : 0); S.done += o.done ? 1 : 0; S.hits += o.hits; S.kanjo += o.kanjo; S.dist += o.dist; S.pickups += o.pickups;
        if (o.ov) { const X = o.ov; for (const k of ['bursts', 'settled', 'retargets', 'extensions', 'usableMerges', 'holds', 'holdTime', 'hitsAfterGrace', 'nitroGraces', 'nitroHitsAfterGrace', 'unsettledRows']) S[k] += X[k]; for (const k in X.ends) S.ends[k] += X.ends[k]; if (X.minSpare !== null && (S.minSpare === null || X.minSpare < S.minSpare)) S.minSpare = X.minSpare; }
      }
      row[key] = Object.assign({}, S, { perMin: 60 * S.cash / (S.t + N3 * D.RUN_OVERHEAD_S), tAvg: S.t / N3, done: S.done / N3, doneN: S.done, hitsAvg: S.hits / N3, kanjoAvg: S.kanjo / N3, kanjoPerUnit: S.kanjo / S.dist, burstsAvg: S.bursts / N3, pickupsAvg: S.pickups / N3 });
    }
    check(row.t4.unsettledRows === 0 && row.t1.unsettledRows === 0 && (row.t4.minSpare === null || row.t4.minSpare >= D.OVERLAP.spare) && (row.t1.minSpare === null || row.t1.minSpare >= D.OVERLAP.spare), r.id + ' ' + vid + ': an overlap crossed a deadline row unsettled, or settled under 0.1 s before it, in the trip study');
    cells.push(row);
  }
  const mean = f => cells.reduce((a, c) => a + f(c), 0) / cells.length, tot = (k, f) => cells.reduce((a, c) => a + f(c[k]), 0);
  const fb = k => { const b = tot(k, x => x.bursts); return { bursts: b, retargets: tot(k, x => x.retargets), extensions: tot(k, x => x.extensions), usableMerges: tot(k, x => x.usableMerges), holds: tot(k, x => x.holds),
    hitsAfterGrace: tot(k, x => x.hitsAfterGrace), settled: tot(k, x => x.settled), nitroGraces: tot(k, x => x.nitroGraces), nitroHitsAfterGrace: tot(k, x => x.nitroHitsAfterGrace),
    per100: b ? { retargets: 100 * tot(k, x => x.retargets) / b, extensions: 100 * tot(k, x => x.extensions) / b, usableMerges: 100 * tot(k, x => x.usableMerges) / b, holds: 100 * tot(k, x => x.holds) / b, hitsAfterGrace: 100 * tot(k, x => x.hitsAfterGrace) / b } : null,
    hitsAfterGracePerGrace: tot(k, x => x.settled) ? tot(k, x => x.hitsAfterGrace) / tot(k, x => x.settled) : null, hitsAfterNitroPerGrace: tot(k, x => x.nitroGraces) ? tot(k, x => x.nitroHitsAfterGrace) / tot(k, x => x.nitroGraces) : null,
    ends: Object.fromEntries(Object.keys(cells[0][k].ends).map(e => [e, tot(k, x => x.ends[e])])) }; };
  const study = { n: N3, seeds: [5001, 5000 + N3], cells,
    earnT1: mean(c => c.t1.perMin / c.stock.perMin), earnT4: mean(c => c.t4.perMin / c.stock.perMin), earnT4Min: Math.min(...cells.map(c => c.t4.perMin / c.stock.perMin)), earnT4Max: Math.max(...cells.map(c => c.t4.perMin / c.stock.perMin)),
    done: [mean(c => c.stock.done), mean(c => c.t4.done)], hits: [mean(c => c.stock.hitsAvg), mean(c => c.t4.hitsAvg)], bursts: mean(c => c.t4.burstsAvg), pickups: [mean(c => c.stock.pickupsAvg), mean(c => c.t4.pickupsAvg)],
    kanjoPerUnit: [tot('stock', x => x.kanjo) / tot('stock', x => x.dist), tot('t4', x => x.kanjo) / tot('t4', x => x.dist), tot('t1', x => x.kanjo) / tot('t1', x => x.dist)],
    fallback: { t1: fb('t1'), t4: fb('t4') } };
  study.kanjoRatio = study.kanjoPerUnit[1] / study.kanjoPerUnit[0];
  check(Math.abs(study.kanjoRatio - 1) <= 0.05, 'checkpoints passed per unit distance with overlap are not within 5% of the same trips without it (' + (study.kanjoRatio * 100).toFixed(1) + '%)');
  return { base: Object.fromEntries(Object.keys(base).map(k => [k, sum(base[k])])), nitro: Object.fromEntries(Object.keys(nitro).map(k => [k, sum(nitro[k])])),
    official: Object.fromEntries(Object.keys(careers).map(k => [k, sum(careers[k])])), study,
    design: { tukBoost: D.TUK_BOOST, overlap: D.OVERLAP, overlapTotals: Object.fromEntries(D.OVERLAP.classes.map(id => [id, D.overlapTotal(D.vehicle(id))])) } };
})();

// ---------- 3b. what each revision 5 change costs: the same steady compliant player and seeds, one change at a time ----------
const compare = {
  rev4: career(skill('steady'), 900000, false, { oldTraffic: true, noHazards: true }),   // the revision 3/4 model: bodas only, no encounters, dry
  traffic: career(skill('steady'), 900000, false, { noHazards: true }),                   // plus bicycles and private cars
  dry: career(skill('steady'), 900000, false, {}),                                        // plus road encounters, still dry
  rev5: career(skill('steady'), 900000, false, { rain: true }),                           // plus rain: the revision 5 reference career, replayed
  // ---- revision 6, one system at a time on top of the revision 5 reference ----
  // (all with pre72, so this chain is the revision 6 chain and ends on the saved revision 6 career)
  nightRoad: career(skill('steady'), 900000, false, { rain: true, night: true, noPremium: true, pre72: true }),   // plus time of day without its fare factor: the night road alone
  night: career(skill('steady'), 900000, false, { rain: true, night: true, pre72: true }),             // plus the night premium: time of day as designed
  wet: career(skill('steady'), 900000, false, { rain: true, night: true, wet: true, pre72: true }),    // plus wet tarmac (rain on every route)
  fog: career(skill('steady'), 900000, false, { rain: true, night: true, wet: true, fog: true, pre72: true }),   // plus highland fog
  rev6: career(skill('steady'), 900000, false, REV6),                                      // plus Coast heat: the revision 6 reference career, replayed with every Base part at stock
  // ---- revision 7, one category of new Base part at a time on top of the revision 6 reference ----
  perf: career(skill('steady'), 900000, false, Object.assign({}, REV6, { garage: ['performance'] })),              // plus engine, brakes and tyres
  comfort: career(skill('steady'), 900000, false, Object.assign({}, REV6, { garage: ['performance', 'comfort'] })),   // plus suspension, seats and cabin
  rev7: career(skill('steady'), 900000, false, REV7),                                      // plus night lights: the revision 7 reference career, replayed with pre72
  // ---- revision 7.2 on top of the revision 7 reference ----
  official: careers.steady                                                                 // plus revision 7.2: the official reference career
};
// the revision 6 risk-taking career replayed with every Base part at stock
const riskRev6 = career(skill('steady'), 900000, true, REV6);
// the revision 7 risk-taking career replayed with the revision 7.1 values (pre72)
const riskRev7 = career(skill('steady'), 900000, true, REV7);
// the revision 5 risk-taking career replayed, for the like-for-like risk comparison
const riskRev5 = career(skill('steady'), 900000, true, { rain: true });
let saved = null;
try { saved = JSON.parse(fs.readFileSync(path.join(__dirname, 'out-rev4', 'result.json'), 'utf8')); } catch (e) { saved = null; }
if (saved && !QUICK) check(Math.abs(saved.careers.steady.majorsMin - compare.rev4.majorsMin) < 1e-6 && Math.abs(saved.careers.steady.totalMin - compare.rev4.totalMin) < 1e-6,
  'the old model no longer replays the saved revision 3/4 steady career (' + saved.careers.steady.majorsMin.toFixed(2) + ' vs ' + compare.rev4.majorsMin.toFixed(2) + ' min)');
// Revision 6: the saved revision 5 full run (sim/out-rev5) must replay exactly with every revision 6 system switched off:
// the reference career, the risk-taking career, every earn-rate cell and every paired offence cell (all of those are
// clear day trips, which revision 6 must leave untouched).
let saved5 = null, replayCells = 0;
try { saved5 = JSON.parse(fs.readFileSync(path.join(__dirname, 'out-rev5', 'result.json'), 'utf8')); } catch (e) { saved5 = null; }
check(!!saved5, 'the saved revision 5 run in sim/out-rev5 is missing');
if (saved5 && !QUICK) {
  const eq = (a, b) => Math.abs(a - b) < 1e-6;
  check(eq(saved5.careers.steady.majorsMin, compare.rev5.majorsMin) && eq(saved5.careers.steady.totalMin, compare.rev5.totalMin) && saved5.careers.steady.runs === compare.rev5.runs,
    'the revision 5 model no longer replays the saved revision 5 steady career (' + saved5.careers.steady.majorsMin.toFixed(2) + ' vs ' + compare.rev5.majorsMin.toFixed(2) + ' min)');
  check(eq(saved5.careers.steadyRisk.majorsMin, riskRev5.majorsMin) && eq(saved5.careers.steadyRisk.fines, riskRev5.fines), 'the revision 5 model no longer replays the saved revision 5 risk-taking career');
  let bad = 0;
  for (const m of matrix) { const o = saved5.matrix.find(x => x.route === m.route && x.vehicle === m.vehicle); for (const k of ['steady', 'casual', 'bot', 'steadyMax']) { replayCells++; if (!o || !eq(o[k].perMin, m[k].perMin) || !eq(o[k].t, m[k].t)) bad++; } }
  for (const kr of kanjoRows) { const o = saved5.kanjoRows.find(x => x.route === kr.route); for (const k of ['clean', 'overload', 'offstage', 'pirate', 'permit', 'oversize', 'bigLegal']) if (kr[k]) { replayCells++; if (!o || !o[k] || !eq(o[k].perMin, kr[k].perMin)) bad++; } }
  check(bad === 0, bad + ' of ' + replayCells + ' clear day cells differ from the saved revision 5 run: revision 6 must not change a clear day trip');
}

// Revision 7: the saved revision 6 full run (sim/out-rev6) must replay exactly with every new Base part at stock: the
// reference career and the risk-taking career (checked in a quick run too, since a career does not depend on the sample
// size), and in a full run every earn-rate cell, every paired offence cell by day and by night and every condition cell.
let saved6 = null, replayCells6 = 0, replayTouched6 = 0;
const replay72 = { night: [], cond: {} };
// revision 7.2: does a stock trip with these options run differently under the revision 7.2 values than under the revision
// 7.1 ones (pre72)? The two configs are compared field by field (the floors aside), then the floors are compared where they
// can bind: the unlit reveal falls as the night level rises, so if it is above both floors at the darkest point of the trip
// neither floor ever applies and the trip is the same.
function touched72(r, v, opts) {
  const a = D.config(r, v, {}, {}, opts), b = D.config(r, v, {}, {}, Object.assign({}, opts, { pre72: true }));
  const strip = c => JSON.stringify(Object.assign({}, c, { FLOORS: null }));
  if (strip(a) !== strip(b)) return true;
  const n = Math.max(a.LIGHT[0], a.LIGHT[1]);
  return a.SURF.some(sg => { const x = D.stack(a.NIGHT_LOSS, sg, n, a.FLOORS), y = D.stack(b.NIGHT_LOSS, sg, n, b.FLOORS); return x.pace !== y.pace || x.unlit !== y.unlit || x.lit !== y.lit; });
}
try { saved6 = JSON.parse(fs.readFileSync(path.join(__dirname, 'out-rev6', 'result.json'), 'utf8')); } catch (e) { saved6 = null; }
check(!!saved6 && !saved6.quick, 'the saved revision 6 full run in sim/out-rev6 is missing');
if (saved6) {
  const eq = (a, b) => Math.abs(a - b) < 1e-6, s6 = saved6.careers;
  check(eq(s6.steady.majorsMin, compare.rev6.majorsMin) && eq(s6.steady.totalMin, compare.rev6.totalMin) && s6.steady.runs === compare.rev6.runs && eq(s6.steady.earned, compare.rev6.earned),
    'with every Base part at stock the model no longer replays the saved revision 6 steady career (' + s6.steady.majorsMin.toFixed(2) + ' vs ' + compare.rev6.majorsMin.toFixed(2) + ' min)');
  check(eq(s6.steadyRisk.majorsMin, riskRev6.majorsMin) && eq(s6.steadyRisk.fines, riskRev6.fines), 'with every Base part at stock the model no longer replays the saved revision 6 risk-taking career');
  if (!QUICK) {
    let bad = 0;
    for (const m of matrix) { const o = saved6.matrix.find(x => x.route === m.route && x.vehicle === m.vehicle); for (const k of ['steady', 'casual', 'bot', 'steadyMax']) { replayCells6++; if (!o || !eq(o[k].perMin, m[k].perMin) || !eq(o[k].t, m[k].t)) bad++; } }
    for (const kr of kanjoRows) { const o = saved6.kanjoRows.find(x => x.route === kr.route); for (const k of ['clean', 'overload', 'offstage', 'pirate', 'permit', 'oversize', 'bigLegal']) if (kr[k]) { replayCells6++; if (!o || !o[k] || !eq(o[k].perMin, kr[k].perMin)) bad++; } }
    // revision 7.2: a night or condition cell that the 7.2 values touch is re-measured with pre72 (the revision 7.1 values)
    // and that replay must match the saved cell exactly. A cell 7.2 does not touch must match as it is.
    for (const kr of kanjoNight) { const o = saved6.kanjoNight.find(x => x.route === kr.route), r = D.route(kr.route);
      const hit = touched72(r, D.vehicle(kr.vehicle), { tod: 'night' }) || (kr.big && touched72(r, D.vehicle(kr.big), { tod: 'night' }));
      const use = hit ? nightRow(kr, { pre72: true }) : kr; if (hit) replay72.night.push(use);
      for (const k of ['clean', 'overload', 'offstage', 'pirate', 'oversize']) if (kr[k]) { replayCells6++; if (hit) replayTouched6++; if (!o || !o[k] || !eq(o[k].perMin, use[k].perMin)) bad++; } }
    condRows.forEach((x, i) => { const o = saved6.condRows[i], r = D.route(x.route), v = D.vehicle(x.vehicle), hit = touched72(r, v, x.opts);
      const m = hit ? measure(r, v, {}, {}, skill('steady'), N, 5000, Object.assign({}, x.opts, { pre72: true })) : x.m; if (hit) replay72.cond[i] = m;
      replayCells6++; if (hit) replayTouched6++; if (!o || o.kind !== x.kind || o.route !== x.route || o.vehicle !== x.vehicle || !eq(o.m.perMin, m.perMin) || !eq(o.m.t, m.t)) bad++; });
    check(bad === 0, bad + ' of ' + replayCells6 + ' stock cells differ from the saved revision 6 run: Base must not change a trip in a vehicle with no new part');
  }
}

// Revision 7.2: the saved revision 7 full run (sim/out-rev7, restored from the unchanged revision 7.1 model before any 7.2
// edit) must replay exactly with the revision 7.1 values (pre72): the reference career and the risk-taking career, and in a
// full run every night and condition cell that 7.2 touches (re-measured above with pre72) and every night lights cell of T42.
let saved7 = null, replayCells7 = 0;
try { saved7 = JSON.parse(fs.readFileSync(path.join(__dirname, 'out-rev7', 'result.json'), 'utf8')); } catch (e) { saved7 = null; }
check(!!saved7 && !saved7.quick && saved7.problems.length === 0, 'the saved revision 7 full run in sim/out-rev7 is missing, quick or failed');
if (saved7) {
  const eq = (a, b) => Math.abs(a - b) < 1e-6, s7 = saved7.careers;
  check(eq(s7.steady.majorsMin, compare.rev7.majorsMin) && eq(s7.steady.totalMin, compare.rev7.totalMin) && s7.steady.runs === compare.rev7.runs && eq(s7.steady.earned, compare.rev7.earned),
    'with the revision 7.1 values the model no longer replays the saved revision 7 steady career (' + s7.steady.majorsMin.toFixed(2) + ' vs ' + compare.rev7.majorsMin.toFixed(2) + ' min)');
  check(eq(s7.steadyRisk.majorsMin, riskRev7.majorsMin) && eq(s7.steadyRisk.fines, riskRev7.fines), 'with the revision 7.1 values the model no longer replays the saved revision 7 risk-taking career');
  if (!QUICK) {
    let bad = 0;
    for (const kr of kanjoNight) { const o = saved7.kanjoNight.find(x => x.route === kr.route), use = replay72.night.find(x => x.route === kr.route) || kr;
      for (const k of ['clean', 'overload', 'offstage', 'pirate', 'oversize']) if (kr[k]) { replayCells7++; if (!o || !o[k] || !eq(o[k].perMin, use[k].perMin)) bad++; } }
    condRows.forEach((x, i) => { const o = saved7.condRows[i], m = replay72.cond[i] || x.m; replayCells7++; if (!o || o.kind !== x.kind || o.route !== x.route || !eq(o.m.perMin, m.perMin) || !eq(o.m.t, m.t)) bad++; });
    partRows.forEach((x, i) => { const o = saved7.partRows[i], r = D.route(x.route), v = D.vehicle(x.vehicle); if (!x.opts.tod && !x.opts.fog) return;
      const up = { [x.part]: D.part(x.part).tiers }, P = Object.assign({}, x.opts, { pre72: true });
      const b = measure(r, v, {}, {}, skill('steady'), N, 5000, P), m = measure(r, v, up, {}, skill('steady'), N, 5000, P);
      replayCells7 += 2; if (!o || o.part !== x.part || o.route !== x.route || !eq(o.base.perMin, b.perMin) || !eq(o.m.perMin, m.perMin) || !eq(o.m.reveal, m.reveal)) bad++; });
    for (const m of matrix) { const o = saved7.matrix.find(x => x.route === m.route && x.vehicle === m.vehicle); for (const k of ['steady', 'casual', 'bot', 'steadyMax', 'steadyG']) { replayCells7++; if (!o || !o[k] || !eq(o[k].perMin, m[k].perMin) || !eq(o[k].t, m[k].t)) bad++; } }
    check(bad === 0, bad + ' of ' + replayCells7 + ' cells differ from the saved revision 7 run with the revision 7.1 values');
  }
}

// ---------- 4. targets ----------
const TARGETS = [
  ['v:car', 5, 12], ['hub:2', 15, 45], ['v:van', 50, 110], ['hub:4', 90, 170], ['v:minibus', 150, 270],
  ['hub:6', 200, 400], ['v:bus', 240, 460], ['hub:9', 340, 680], ['r:h9b', 360, 720]
];
const steadyLog = careers.steady.log;
const targetRows = TARGETS.map(([step, lo, hi]) => {
  const e = steadyLog.find(x => x.step === step);
  const ok = !!e && e.min >= lo && e.min <= hi;
  check(ok, 'steady tier misses target window for "' + step + '": ' + (e ? e.min.toFixed(1) : 'never') + ' min, window ' + lo + ' to ' + hi);
  return { step, label: e ? e.label : step, lo, hi, min: e ? e.min : null, ok };
});
for (const c of Object.keys(careers)) check(!careers[c].stuck, c + ' career got stuck at ' + careers[c].stuck);
for (const c of Object.keys(compare)) check(!compare[c].stuck, 'comparison career ' + c + ' got stuck at ' + compare[c].stuck);
check(careers.steadyRisk.majorsMin >= careers.steady.majorsMin * 0.97, 'the risk-taking career is faster than the compliant one: ' + careers.steadyRisk.majorsMin.toFixed(0) + ' vs ' + careers.steady.majorsMin.toFixed(0) + ' min');

// ---------- 5. output ----------
const L = [];
const P = s => L.push(s);
const table = (head, rows) => { P('| ' + head.join(' | ') + ' |'); P('| ' + head.map(() => '---').join(' | ') + ' |'); for (const r of rows) P('| ' + r.join(' | ') + ' |'); P(''); };
P('<!-- Generated by sim/econ-sim.cjs on ' + new Date().toISOString().slice(0, 10) + (QUICK ? ' (QUICK MODE, not for the doc)' : '') + '. Do not edit by hand. -->');
P('');
P('### T1. Fidelity of the patched simulation');
P('');
table(['Seed', 'Events compared', 'Identical to unpatched v1.0.0'], fid.map(f => [f.seed, f.events, f.same ? 'yes' : 'NO']));
P('### T2. Bot skill tiers on the current game (Classic, endless, v1.0.0 constants)');
P('');
table(['Tier', 'Lapses per second', 'Lapse length (s)', 'Median survival (s)', 'Median run fare (KSh)', 'Role'],
  D.SKILLS.filter(sk => classic[sk.id]).map(sk => [sk.id, sk.lam, sk.dur, classic[sk.id].medianTime.toFixed(0), fmt(classic[sk.id].medianScore), sk.note]));
P('### T3. Vehicle ladder (from design.cjs)');
P('');
table(['id', 'Class', 'Seats (see caveats)', 'On sale at hub', 'Fare load factor', 'Combo cap', 'Half width', 'Length', 'Lane rate', 'Hearts', 'Top speed (units, HUD km/h)', 'Nitro (s, speed x)', 'Horn scatter range', 'Cost (KSh)', 'Full upgrade cost (KSh)', 'New Base parts, all tiers (KSh, revision 7)', 'Needs respect', 'Respect gained', 'Impound release fee (KSh)'],
  D.VEHICLES.map(v => [v.id, v.cls, v.seats, v.hub + ' ' + D.hubOf(v.hub).name, v.lf, 'x' + v.cap, v.halfW, v.len, v.rate, v.hearts, v.top + ' (' + Math.round(v.top * 8) + ')',
    v.nitro ? v.nitro.time + ', ' + v.nitro.mult + 'x' : 'none (hoot only)', v.hornRange, v.cost ? fmt(v.cost) : 'free starter', fmt(D.upgradeTotal(v)), fmt(D.partTotal(v)), v.needRespect, '+' + v.respect, v.release ? fmt(v.release) : 'never impounded']));
const surfWords = r => { // "2 murram, then 1 tarmac"
  const out = []; let i = 0;
  while (i < r.surf.length) { let j = i; while (j < r.surf.length && r.surf[j] === r.surf[i]) j++; out.push((j - i) + ' ' + D.SURFACES[r.surf[i]].id); i = j; }
  return out.join(', then ');
};
P('### T20. Vehicle handling by road surface (from design.cjs, every number a GUESS for balancing)');
P('');
P('Speed multiplies the vehicle\'s whole pace on that segment (after the vehicle top-speed cap). Lane multiplies the lane change rate. Rut is the time, in seconds, the vehicle is held at ' + pct(D.RUT_SPEED) + ' of its pace after a pothole hit on that surface, on top of the lost heart. Pothole spawn weight is multiplied by ' + Object.keys(D.SURFACES).map(k => D.SURFACES[k].pot + ' on ' + D.SURFACES[k].id).join(', ') + ', and by a further ' + D.RAIN_POT + ' on murram in rain.');
P('');
(function () {
  const g = x => x ? 'speed x' + x.speed.toFixed(2) + ', lane x' + x.lane.toFixed(2) + ', rut ' + (x.rut ? x.rut.toFixed(1) + ' s' : 'none') : 'not offered (GAME RULE)';
  const pace = (rid, v, d, x) => { const p = D.paceAt(D.route(rid), v, d, x); return p === null ? 'n/a' : Math.round(p * 8); };
  table(['Vehicle', 'Murram, dry', 'Murram, rain mud', 'Tarmac', 'Highway', 'Nitro', 'Example: pace 300 units into the market run h1b if that stretch is murram dry / murram in rain / tarmac (HUD km/h)', 'Example: pace 600 units into the link x34 if that stretch is tarmac / highway (HUD km/h)'],
    D.VEHICLES.map(v => [v.cls, g(D.GRIP[v.id].m), g(D.RAIN[v.id]), g(D.GRIP[v.id].t), g(D.GRIP[v.id].h), v.nitro ? 'yes, any surface' : 'none on any surface',
      pace('h1b', v, 300, D.GRIP[v.id].m) + ' / ' + pace('h1b', v, 300, D.RAIN[v.id]) + ' / ' + pace('h1b', v, 300, D.GRIP[v.id].t), pace('x34', v, 600, D.GRIP[v.id].t) + ' / ' + pace('x34', v, 600, D.GRIP[v.id].h)]));
  P('The two example columns apply every vehicle to the same stretch for comparison only. They include classes that are not licensed on those routes.');
  P('');
})();
P('### T21. Road surface per route and segment (from design.cjs)');
P('');
table(['id', 'Hub', 'Kind', 'Route', 'Surface', 'Segments in driving order', 'Murram share', 'Licensed vehicle classes', 'One class above, by endorsement only'],
  D.ROUTES.map(r => [r.id, r.hub + ' ' + D.hubOf(r.hub).name, r.kind, r.name, D.surfaceOf(r), surfWords(r), pct(D.surfShare(r, 'm')), r.allow.join(', '), D.nextClass(r) ? D.nextClass(r).id : 'none']));
P('### T22. Dry against rain mud on every route with murram (steady tier, stock vehicle, ' + N + ' paired seeds)');
P('');
P('From revision 6 a rain trip on a mixed route also makes its tarmac segments wet tarmac (T32), so the rain side of this table is mud on the murram plus wet tarmac on the rest. Both sides are clear day trips otherwise.');
P('');
P('Average pace is distance over time for the whole sample, shown as HUD km/h. It is the steady measure of what a surface costs. Income per minute also moves with how many trips happen to be completed, so at ' + N + ' seeds it is noisy and can go either way by 10% or more.');
P('');
table(['Route', 'Surface', 'Vehicle', 'Licensed', 'Dry: average pace (HUD km/h)', 'Dry: seconds in ruts per trip', 'Dry: trips completed', 'Dry: KSh per min', 'Rain: average pace (HUD km/h)', 'Rain: seconds in ruts per trip', 'Rain: trips completed', 'Rain: KSh per min', 'Rain pace as share of dry', 'Rain income as share of dry (noisy)'],
  surfRows.map(x => { const r = D.route(x.route); return [x.route, D.surfaceOf(r) + ' (' + r.surf + ')', x.vehicle, x.endorsed ? 'endorsement only' : 'yes', (x.dry.pace * 8).toFixed(0), x.dry.rut.toFixed(1), pct(x.dry.done), fmt(x.dry.perMin),
    (x.rain.pace * 8).toFixed(0), x.rain.rut.toFixed(1), pct(x.rain.done), fmt(x.rain.perMin), pct(x.rain.pace / x.dry.pace), pct(x.rain.perMin / x.dry.perMin)]; }));
P('### T23. Kanjo fines by vehicle size (computed from the rules in T14 and the fares in T7)');
P('');
const fineRows = [];
(function () {
  const rows = [];
  for (const v of D.VEHICLES) {
    const rs = D.ROUTES.filter(r => !r.optional && r.tier >= 1 && r.allow.includes(v.id)).sort((a, b) => a.fare - b.fare);
    for (const r of (rs.length > 1 ? [rs[0], rs[rs.length - 1]] : rs)) {
      const S = D.stageFare(r, v, {}), c = cell(r.id, v.id).steady;
      const share = D.fine('overload', r, v) / c.cash;
      fineRows.push({ vehicle: v.id, route: r.id, loc: D.locOf(r), overload: D.fine('overload', r, v), share });
      rows.push([v.cls, 'x' + D.KANJO.sizeMult[v.id], r.id + ' (tier ' + r.tier + ')', 'x' + D.KANJO.locMult[D.locOf(r)].toFixed(2) + ' (' + D.locOf(r) + ')', S, fmt(D.fine('overload', r, v)), fmt(D.fine('offstage', r, v)), fmt(D.fine('pirate', r, v)), fmt(D.fine('oversize', r, v)), v.release ? fmt(v.release) : 'never impounded', fmt(c.cash), pct(share)]);
    }
  }
  table(['Vehicle', 'Size factor on fines', 'Example route (cheapest and dearest licensed core route with kanjo)', 'Location factor on fines (GUESS)', 'Stock stage fare (KSh)', 'Overloading fine (KSh)', 'Wrong stage fine (KSh)', 'No licence fine (KSh)', 'Too big fine (KSh)', 'Impound release fee, if impounded (KSh)', 'One steady compliant run earns on average (KSh)', 'Overloading fine as share of that run'], rows);
})();
P('### T28. Location factor on kanjo fines (from design.cjs, GAME RULE, every value a GUESS for balancing, not a legal claim)');
P('');
table(['Location class', 'Factor on every fine', 'Routes with kanjo in this class', 'Example: overloading fine, best licensed vehicle, without the factor (KSh)', 'With the factor (KSh)'],
  Object.keys(D.KANJO.locMult).map(k => { const rs = D.ROUTES.filter(r => r.tier >= 1 && D.locOf(r) === k);
    const ex = rs[0], v = D.vehicle(bestCell(ex.id).vehicle), base = D.round5(O.overload.fineS * D.KANJO.sizeMult[v.id] * D.stageFare(ex, v, {}));
    return [D.KANJO.locName[k], 'x' + D.KANJO.locMult[k].toFixed(2), rs.map(r => r.id).join(', '), ex.id + ' + ' + v.id + ': ' + fmt(base), fmt(D.fine('overload', ex, v))]; }));
const needsTxt = r => r.needs.length ? r.needs.map(([rid, n]) => n + ' on ' + rid).join(' and ') : 'start';
P('### T4. Routes: licences and unlock rules (from design.cjs)');
P('');
table(['id', 'Hub', 'Kind', 'Route', 'Surface', 'Licensed vehicle classes', 'Kanjo tier', 'Unlock: completed trips', 'Unlock: respect', 'Licence (KSh)', 'Respect gained', 'Class endorsement (KSh)'],
  D.ROUTES.map(r => [r.id, r.hub + ' ' + D.hubOf(r.hub).name, r.kind + (r.to ? ' to hub ' + r.to : ''), r.name, D.surfaceOf(r), r.allow.join(', '), r.tier, needsTxt(r), r.needRespect, r.permit ? fmt(r.permit) : 'free', '+' + r.respect,
    D.nextClass(r) ? fmt(D.endorsePrice(r)) + ' (adds ' + D.nextClass(r).id + ')' : r.tier < 1 ? 'none (no kanjo, licensed classes only)' : 'none (already takes the bus)']));
P('### T4b. Routes: drive parameters (from design.cjs)');
P('');
table(['id', 'Surface by segment', 'Fare base (KSh, game number)', 'Trip length (segments, units)', 'Start to max speed (units)', 'Spawn weights pothole / traffic (total) / kanjo', 'Traffic split: boda / bicycle / private car (GUESS)', 'Level bias', 'Trip bonus per load factor 1.0 (KSh)'],
  D.ROUTES.map(r => { const t = D.traffic(r); return [r.id, surfWords(r), r.fare, r.segs + ', ' + D.tripLen(r), r.start + ' to ' + r.max, r.wPot + ' / ' + t.total + ' / ' + r.wAsk, t.boda + ' / ' + t.cycle + ' / ' + t.car, r.lBias, fmt(r.fare * 10 * r.segs)]; }));
P('### T24. Traffic by area class (from design.cjs, every weight a GUESS, not a traffic count)');
P('');
P('Each class multiplies the route\'s base traffic weight (the boda weight of revisions 2 to 4) into three spawn weights. Rules on top: a route that is all murram has no private cars, and a route with any highway segment has no bicycles. The share columns are the resulting mix on one example route.');
P('');
table(['Area class', 'Routes', 'Boda multiplier', 'Bicycle multiplier', 'Private car multiplier', 'Total traffic against revisions 2 to 4', 'Example route: bodas / bicycles / private cars as share of traffic'],
  Object.keys(D.AREAS).map(k => { const a = D.AREAS[k], rs = D.ROUTES.filter(r => D.areaOf(r) === k), t = D.traffic(rs[0]);
    return [a.name, rs.map(r => r.id).join(', '), 'x' + a.boda.toFixed(2), 'x' + a.cycle.toFixed(2), 'x' + a.car.toFixed(2), 'x' + (t.total / rs[0].wBoda).toFixed(2) + ' on ' + rs[0].id, rs[0].id + ': ' + pct(t.boda / t.total) + ' / ' + pct(t.cycle / t.total) + ' / ' + pct(t.car / t.total)]; }));
P('### T25. Road encounters (from design.cjs, DESIGN SUGGESTION from the pack, every chance, speed and time a GUESS, not a census)');
P('');
table(['Encounter', 'Where it may be placed (zoning)', 'Vehicle is held at this share of its pace', 'For (s)', 'Routes and chance per trip'],
  Object.keys(D.ENCOUNTERS).map(k => { const e = D.ENCOUNTERS[k]; return [e.name, e.zone, e.slow === 0 ? 'full stop' : pct(e.slow), e.secs.toFixed(1),
    Object.keys(D.ENC).filter(rid => D.ENC[rid][k]).map(rid => rid + ' ' + pct(D.ENC[rid][k])).join(', ')]; }));
P('### T26. Measured traffic and encounters per route (steady tier, stock vehicle, best licensed class, ' + N + ' seeds, dry)');
P('');
P('"Before" is the saved revision 3/4 run (bodas only, no encounters). Contacts are per 100 trips. A contact with a cyclist or a private car costs a heart and never pays. No animal, person or cart entity exists in the simulation: an encounter is a yield zone that costs time only, so contacts with animals, herders, children or carts are not measured.');
P('');
(function () {
  const rows = [];
  for (const r of D.ROUTES) {
    const b = bestCell(r.id), old = saved ? saved.matrix.find(m => m.route === r.id && m.vehicle === b.vehicle) : null, s = b.steady;
    rows.push([r.id, D.areaOf(r), b.vehicle, old ? fmt(old.steady.perMin) : 'n/a', fmt(s.perMin), old ? pct(s.perMin / old.steady.perMin) : 'n/a', old ? pct(old.steady.done) : 'n/a', pct(s.done),
      (100 * s.cyc).toFixed(0), (100 * s.car).toFixed(0), s.zones.toFixed(2), s.zone.toFixed(1)]);
  }
  table(['Route', 'Area class', 'Vehicle', 'Before: KSh per min', 'Now: KSh per min', 'Now as share of before', 'Before: trips completed', 'Now: trips completed', 'Cyclist contacts per 100 trips', 'Private car contacts per 100 trips', 'Encounters per trip', 'Seconds in yield zones per trip'], rows);
})();
P('### T5. Upgrade prices per vehicle (KSh, tier 1 to top tier)');
P('');
table(['Vehicle'].concat(D.UPGRADES.map(u => u.name), ['Total']),
  D.VEHICLES.map(v => [v.cls].concat(D.UPGRADES.map(u => (u.needsNitro && !v.nitro) ? 'not available' : u.costPct.map((_, i) => fmt(D.upgradeCost(v, u, i + 1))).join(', ')), [fmt(D.upgradeTotal(v))])));
P('### T6. Crew skill prices (KSh)');
P('');
table(['Skill', 'Effect', 'Level prices', 'Total'], D.CREW.map(c => [c.name, c.effect, c.costs.map(fmt).join(', '), fmt(c.costs.reduce((a, b) => a + b, 0))]));
P('### T7. Earn rate per route and vehicle (' + N + ' seeded trips per cell, ' + D.RUN_OVERHEAD_S + ' s menu overhead charged per run)');
P('');
table(['Route', 'Surface', 'Vehicle', 'Stage fare (KSh, stock)', 'Steady stock: cash per run', 'Steady stock: trip time (s)', 'Steady stock: trips completed', 'Steady stock: KSh per min', 'Steady maxed: KSh per min', 'Steady maxed: trips completed', 'Steady maxed plus every Base part: KSh per min', 'Casual stock: KSh per min', 'Casual stock: trips completed', 'Bot stock: KSh per min'],
  matrix.map(m => { const r = D.route(m.route), v = D.vehicle(m.vehicle), s = m.steady;
    return [m.route, D.surfaceOf(r), m.vehicle, D.stageFare(r, v, {}), fmt(s.cash), s.t.toFixed(0), pct(s.done), fmt(s.perMin), fmt(m.steadyMax.perMin), pct(m.steadyMax.done), fmt(m.steadyG.perMin),
      m.casual ? fmt(m.casual.perMin) : 'n/a', m.casual ? pct(m.casual.done) : 'n/a', m.bot ? fmt(m.bot.perMin) : 'n/a']; }));
P('### T8. Cost per step against earn rate (steady tier, compliant reference player)');
P('');
(function () {
  const owned = ['tuk'], open = ['h1a'], rows = [];
  let i = 0;
  for (const step of D.GOLDEN_PATH) {
    const s = stepItem(step);
    let best = null;
    for (const m of matrix) if (open.includes(m.route) && owned.includes(m.vehicle) && (!best || m.steady.perMin > best.steady.perMin)) best = m;
    const e = steadyLog.find(x => x.step === step);
    rows.push([++i, s.label, fmt(s.cost), best.route + ' + ' + best.vehicle, fmt(best.steady.perMin), (s.cost / best.steady.perMin).toFixed(1), e ? e.min.toFixed(0) : 'not reached', e ? e.runs : '', e ? e.respect : '']);
    if (s.kind === 'v') owned.push(s.id);
    else if (s.kind === 'r') {
      open.push(s.id);
      // a newly opened link must pay at least 85% of the best income already open; a local (town) route at least 45% of it
      let onNew = 0;
      for (const m of matrix) if (m.route === s.id && owned.includes(m.vehicle)) onNew = Math.max(onNew, m.steady.perMin);
      const floor = s.item.kind === 'link' ? 0.85 : 0.45;
      if (s.id !== 'h9a') check(onNew >= floor * best.steady.perMin, 'opening ' + s.id + ' pays too little: ' + Math.round(onNew) + ' vs ' + Math.round(best.steady.perMin) + ' KSh per min');
    }
  }
  table(['Step', 'Big purchase', 'Price (KSh)', 'Best combo before it', 'KSh per min (steady, stock)', 'Minutes to pay', 'Career: bought at (min)', 'Career: runs so far', 'Respect after'], rows);
})();
P('### T9. Career play time by skill tier (cumulative minutes of play when each step happens)');
P('');
const cols = Object.keys(careers);
(function () {
  const steps = [];
  for (const step of D.GOLDEN_PATH) { steps.push(step); const s = stepItem(step); if (s.kind === 'r' && s.item.to) steps.push('hub:' + s.item.to); }
  const rows = steps.map(step => {
    const label = step.startsWith('hub:') ? '**Reach hub ' + step.slice(4) + ': ' + D.hubOf(+step.slice(4)).name + '**' : stepItem(step).label;
    return [label].concat(cols.map(c => { const e = careers[c].log.find(x => x.step === step); return e ? e.min.toFixed(0) : 'not reached'; }));
  });
  rows.push(['All vehicles, core licences and stage permits (hours)'].concat(cols.map(c => careers[c].stuck && careers[c].stuck !== 'completion' ? 'stuck at ' + careers[c].stuck : (careers[c].majorsMin / 60).toFixed(1))));
  rows.push(['Runs to that point'].concat(cols.map(c => careers[c].majorsRuns)));
  rows.push(['Everything maxed, all nganya builds (hours)'].concat(cols.map(c => careers[c].stuck ? 'not reached in 60 h' : (careers[c].totalMin / 60).toFixed(1))));
  rows.push(['Total cash earned (KSh)'].concat(cols.map(c => fmt(careers[c].earned))));
  rows.push(['Total cash spent on purchases (KSh)'].concat(cols.map(c => fmt(careers[c].spent))));
  rows.push(['New Base parts bought before the last core purchase: tiers, KSh'].concat(cols.map(c => careers[c].gar.majorsTiers + ', ' + fmt(careers[c].gar.majorsSpent))));
  rows.push(['New Base parts bought in the whole career: tiers, KSh'].concat(cols.map(c => careers[c].gar.tiers + ', ' + fmt(careers[c].gar.spent.performance + careers[c].gar.spent.comfort + careers[c].gar.spent.lights))));
  rows.push(['Rain trips, of trips on a route with murram'].concat(cols.map(c => careers[c].rain.rainTrips + ' of ' + careers[c].rain.murramTrips)));
  rows.push(['Contacts with a cyclist'].concat(cols.map(c => careers[c].vru.contacts)));
  rows.push(['Night trips / dusk trips / dawn trips, of all trips'].concat(cols.map(c => careers[c].wx.night + ' / ' + careers[c].wx.dusk + ' / ' + careers[c].wx.dawn + ' of ' + careers[c].runs)));
  rows.push(['Rain trips on routes with no murram (wet tarmac only), of trips on those routes'].concat(cols.map(c => careers[c].wx.tarmacRain + ' of ' + careers[c].wx.tarmacTrips)));
  rows.push(['Fog trips, of trips on the three fog routes'].concat(cols.map(c => careers[c].wx.fog + ' of ' + careers[c].wx.fogRouteTrips)));
  rows.push(['Hot trips, of trips on the three Coast heat routes'].concat(cols.map(c => careers[c].wx.heat + ' of ' + careers[c].wx.heatRouteTrips)));
  rows.push(['Trips with two or more conditions at once'].concat(cols.map(c => careers[c].wx.stacked)));
  rows.push(['Fines paid (KSh)'].concat(cols.map(c => fmt(careers[c].fines))));
  rows.push(['Impound release fees paid (KSh)'].concat(cols.map(c => fmt(careers[c].releases))));
  table(['Step'].concat(cols), rows);
})();
// ---------- revision 8.4 report rows (spec 12 "New report rows"), AC-17 ----------
P('### T9b. Revision 8.4 Respect: play, meter per step, first tier reached, part-gate waits (steady tier, compliant, official career)');
P('');
P('The reference player earns +' + D.PLAY84.completed + ' Respect per completed trip and +' + D.PLAY84.earlyEnd + ' per early end (spec 12). No per-action cap-chasing; no kits bought; no migration (fresh career). The whole meter reads total = max(0, core + pimp + play + carried - dent). Pimping is 0 in the official career (spec 12).');
P('');
(function () {
  const stRev = careers.steady.rev84 || { stepRespect: [], partWait: {}, firstRank: {} };
  P('Play awards banked: ' + careers.steady.play + ' points over ' + careers.steady.runs + ' runs (' + careers.steady.playBy.completed + ' completed, ' + careers.steady.playBy.earlyEnd + ' early end).');
  P('');
  table(['Named tier', 'Opens at Respect', 'First reached (min)'], D.RANKS84.map(t => [t.name, t.at, stRev.firstRank[t.name] === undefined ? 'not reached' : stRev.firstRank[t.name].toFixed(1)]));
  table(['Big-purchase step', 'At (min)', 'Respect meter (total)'], stRev.stepRespect.map(e => [e.step, e.min.toFixed(1), e.total]));
  const waitKeys = Object.keys(stRev.partWait).filter(k => stRev.partWait[k].min > 0).sort((a, b) => stRev.partWait[b].min - stRev.partWait[a].min);
  if (!waitKeys.length) P('No gameplay part tier waited on its Respect gate in this run (every part gate was already met when the reference player would have bought it).');
  else table(['Part tier (vehicle id, part id, tier)', 'Respect gate', 'Minutes waited'], waitKeys.map(k => [k, stRev.partWait[k].gate, stRev.partWait[k].min.toFixed(1)]));
  P('');
})();

P('### T10. Target windows (steady tier, compliant)');
P('');
table(['Moment', 'Target window (min)', 'Simulated (min)', 'In window'], targetRows.map(t => [t.label, t.lo + ' to ' + t.hi, t.min === null ? 'not reached' : t.min.toFixed(0), t.ok ? 'yes' : 'NO']));
const sinkVehicles = D.VEHICLES.reduce((a, v) => a + v.cost, 0), sinkRoutes = CORE.reduce((a, r) => a + r.permit, 0);
const sinkPermits = D.HUBS.reduce((a, h) => a + h.stagePermit, 0);
const sinkUp = D.VEHICLES.reduce((a, v) => a + D.upgradeTotal(v), 0), sinkCrew = D.CREW.reduce((a, c) => a + c.costs.reduce((x, y) => x + y, 0), 0);
const sinkStyle = D.NGANYA.vehicles.reduce((a, vid) => a + D.NGANYA.stages.reduce((x, _, i) => x + D.nganyaCost(D.vehicle(vid), i + 1), 0), 0);
const optRoutes = D.ROUTES.filter(r => r.optional).reduce((a, r) => a + r.permit, 0);
const optEndorse = D.ROUTES.filter(r => D.nextClass(r)).reduce((a, r) => a + D.endorsePrice(r), 0);
const sinkParts = D.VEHICLES.reduce((a, v) => a + D.partTotal(v), 0), sinkLooks = D.VEHICLES.reduce((a, v) => a + D.looksTotal(v), 0);
const partsByCat = {}; for (const k of ['performance', 'comfort', 'lights']) partsByCat[k] = D.VEHICLES.reduce((a, v) => a + D.partsFor(v).filter(p => p.cat === k).reduce((x, p) => x + p.costPct.reduce((y, _, i) => y + D.partCost(v, p, i + 1), 0), 0), 0);
const partTiers = D.VEHICLES.reduce((a, v) => a + D.partsFor(v).reduce((x, p) => x + p.tiers, 0), 0);
const simSinksRev6 = sinkVehicles + sinkRoutes + sinkPermits + sinkUp + sinkCrew + sinkStyle;
const simSinks = simSinksRev6 + sinkParts;
P('### T11. Totals');
P('');
table(['Item', 'Value'], [
  ['All vehicles (KSh)', fmt(sinkVehicles)], ['All core route licences (KSh)', fmt(sinkRoutes)], ['All hub stage permits (KSh)', fmt(sinkPermits)],
  ['All vehicle upgrades, the five existing ones (KSh)', fmt(sinkUp)], ['All crew skills (KSh)', fmt(sinkCrew)], ['All nganya build stages (KSh)', fmt(sinkStyle)],
  ['Subtotal: the sinks of revision 6 (KSh)', fmt(simSinksRev6)],
  ['New in revision 7, Base gameplay parts: performance (KSh)', fmt(partsByCat.performance)], ['New in revision 7, Base gameplay parts: comfort (KSh)', fmt(partsByCat.comfort)], ['New in revision 7, Base gameplay parts: night lights (KSh)', fmt(partsByCat.lights)],
  ['New in revision 7, all Base gameplay parts (KSh)', fmt(sinkParts)],
  ['Total sinks in the simulation (KSh)', fmt(simSinks)],
  ['Optional, not in the reference career, new in revision 7: every Base look (KSh)', fmt(sinkLooks)],
  ['Optional, not in the reference career: side branch licences (KSh)', fmt(optRoutes)], ['Optional, not in the reference career: every class endorsement (KSh)', fmt(optEndorse)],
  ['Mtaa respect from the core ladder', CORE_RESPECT], ['Maximum mtaa respect with side branches', TOTAL_RESPECT]]);
P('### T13. Numbered hubs');
P('');
table(['#', 'Hub', 'Region', 'Reached by', 'Core routes (local, links out)', 'Core licences in hub (KSh)', 'Stage permit (KSh)', 'Respect on offer in hub', 'Steady: reached at (min)', 'Casual: reached at (min)', 'Steady: last hub purchase at (min)'],
  D.HUBS.map(h => {
    const rs = CORE.filter(r => r.hub === h.n), at = c => { if (h.n === 1) return '0'; if (!careers[c]) return 'n/a'; const e = careers[c].log.find(x => x.step === 'hub:' + h.n); return e ? e.min.toFixed(0) : 'not reached'; };
    const vs = D.VEHICLES.filter(v => v.hub === h.n);
    let last = 0; for (const e of steadyLog) { if (!e.step) continue; const [k, id] = e.step.split(':'); if ((k === 'r' && D.route(id).hub === h.n) || (k === 'p' && id === h.id) || (k === 'v' && D.vehicle(id).hub === h.n)) last = Math.max(last, e.min); }
    return [h.n, h.name, h.region, h.reachedBy ? h.reachedBy : 'start', rs.filter(r => r.kind === 'local').length + ', ' + rs.filter(r => r.kind === 'link').length, fmt(rs.reduce((a, r) => a + r.permit, 0)), fmt(h.stagePermit),
      '+' + (rs.reduce((a, r) => a + r.respect, 0) + vs.reduce((a, v) => a + v.respect, 0)), at('steady'), at('casual'), last.toFixed(0)];
  }));
P('### T14. Kanjo rules (from design.cjs, game rules)');
P('');
table(['Kanjo tier', 'Where', 'Catch chance per trip with one offence', 'With two offences', 'With three offences'],
  D.KANJO.catchTrip.map((p, t) => [t, D.KANJO.tierName[t], pct(p), pct(1 - Math.pow(1 - p, 2)), pct(1 - Math.pow(1 - p, 3))]));
table(['Offence', 'What the crew gains while not caught', 'Fine when caught (x stock stage fare, then x the vehicle size factor in T23, then x the location factor in T28)', 'Clamp (trip ends, no bonus, no trip credit)', 'Impound', 'Respect lost'],
  Object.keys(O).map(id => { const o = O[id]; return [o.name,
    id === 'overload' ? 'Stage fares x' + o.fareMult + ', lane change rate x' + o.laneMult : id === 'offstage' ? 'Pickup spawn weight x' + o.stageMult : id === 'pirate' ? 'Drives a route before buying its licence' : 'Drives one class above the licence (higher load factor and combo cap)',
    o.fineS, 'yes', o.impound ? D.KANJO.IMPOUND_TRIPS + ' trips or the release fee' : 'no', o.dent]; }));
P('### T15. Kanjo risk against reward per route (steady tier, stock vehicle, ' + N + ' paired seeds)');
P('');
P('Each offence column is net KSh per minute as a share of the compliant run on the same route, vehicle and seeds, after fines, lost bonuses and (for impound offences) the release fee. Below 100% means the offence loses money. "Caught" is the share of trips that ended at a checkpoint.');
P('');
table(['Route', 'Tier', 'Vehicle', 'Compliant KSh per min', 'Checkpoints passed per trip', 'Overloading: net, caught', 'Wrong stage: net, caught', 'No licence: net, caught', 'Too big: vehicle, net, caught', 'With stage permit (lawful)', 'Bigger class with endorsement (lawful)'],
  kanjoRows.map(k => { const f = x => pct(x.perMin / k.clean.perMin) + ', ' + pct(x.caught);
    return [k.route, k.tier, k.vehicle, fmt(k.clean.perMin), k.clean.kanjo.toFixed(1), f(k.overload), f(k.offstage), f(k.pirate), k.oversize ? k.big + ', ' + f(k.oversize) : 'n/a', pct(k.permit.perMin / k.clean.perMin), k.bigLegal ? pct(k.bigLegal.perMin / k.clean.perMin) : 'n/a']; }));
P('### T16. Kanjo risk against reward by tier (average of T15)');
P('');
table(['Kanjo tier', 'Where', 'Routes', 'Share of offence trips caught', 'Overloading net', 'Wrong stage net', 'No licence net', 'Too big net', 'Stage permit (lawful)'],
  tierAgg.map(a => [a.tier, D.KANJO.tierName[a.tier], a.n, a.caught === null ? 'n/a' : pct(a.caught)].concat(['overload', 'offstage', 'pirate', 'oversize', 'permit'].map(k => a[k] === null ? 'n/a' : pct(a[k])))));
P('### T29. Kanjo risk checks: saved revision 3/4 run, saved revision 5 run, this run');
P('');
P('The revision 3/4 run had no location factor on fines, bodas only and no road encounters. The revision 5 run added the location factor (T28), the traffic by area and the encounters. The revision 6 run added time of day, wet tarmac, fog and heat. This run (revision 7) adds Base. The paired tier averages are trips in a stock vehicle in all four runs, so revision 7 leaves them exactly as they were in revision 6, by day and by night (the simulation checks this cell by cell). What revision 7 changes is the two whole careers, in which both players now buy the new Base parts. All runs use the same seeds, vehicles and offence rules.');
P('');
(function () {
  const offs = ['overload', 'offstage', 'pirate', 'oversize'], names = { overload: 'Overloading', offstage: 'Wrong stage', pirate: 'No licence', oversize: 'Too big' };
  const share = (k, o) => Math.round(100 * k[o].perMin / k.clean.perMin);
  const count = rows => { let n = 0, above = 0; for (const k of rows) { if (k.tier < 2) continue; for (const o of offs) if (k[o]) { n++; if (share(k, o) > 100) above++; } } return above + ' of ' + n; };
  const tmax = aggs => pct(Math.max.apply(null, aggs.filter(a => a.tier >= 2).flatMap(a => offs.map(o => a[o]).filter(x => x !== null))));
  const rows = [];
  for (const a of tierAgg) { const old = saved ? saved.tierAgg.find(x => x.tier === a.tier) : null, o5 = saved5 ? saved5.tierAgg.find(x => x.tier === a.tier) : null;
    rows.push([a.tier, D.KANJO.tierName[a.tier]].concat(offs.map(o => (old && old[o] !== null ? pct(old[o]) : 'n/a') + ' / ' + (o5 && o5[o] !== null ? pct(o5[o]) : 'n/a') + ' / ' + (a[o] === null ? 'n/a' : pct(a[o]))))); }
  table(['Kanjo tier', 'Where'].concat(offs.map(o => names[o] + ' net, clear day trips: revision 3/4 / revision 5 / now (revision 6 is the same as now)')), rows);
  const rk = careers.steadyRisk, st = careers.steady;
  const c3 = saved ? saved.careers : null, c5 = saved5 ? saved5.careers : null, c6 = saved6 ? saved6.careers : null;
  const withSix = rows => rows.map((r, i) => [r[0], r[1], r[2], SIX[i], r[3]]);
  const SIX = saved6 ? [count(saved6.kanjoRows), tmax(saved6.tierAgg), count(saved6.kanjoNight), tmax(saved6.tierNight), (c6.steadyRisk.majorsMin / 60).toFixed(1), (c6.steady.majorsMin / 60).toFixed(1), pct(c6.steadyRisk.majorsMin / c6.steady.majorsMin), fmt(c6.steadyRisk.fines), c6.steadyRisk.kanjo.caught + ' of ' + c6.steadyRisk.kanjo.offenceRuns] : new Array(9).fill('n/a');
  table(['Check', 'Saved revision 3/4 run', 'Saved revision 5 run', 'Saved revision 6 run', 'This run (revision 7, both careers buy Base parts)'], withSix([
    ['Offence cells on tier 2 to 4 routes that read above 100% in the per-route table (clear day trips)', saved ? count(saved.kanjoRows) : 'n/a', saved5 ? count(saved5.kanjoRows) : 'n/a', count(kanjoRows)],
    ['Highest tier 2 to 4 average, clear day trips (must be under 100%)', saved ? tmax(saved.tierAgg) : 'n/a', saved5 ? tmax(saved5.tierAgg) : 'n/a', tmax(tierAgg)],
    ['Offence cells on tier 2 to 4 routes above 100% on night trips (T37)', 'no night', 'no night', count(kanjoNight)],
    ['Highest tier 2 to 4 average on night trips (must be under 100%)', 'no night', 'no night', tmax(tierNight)],
    ['Risk-taking career, hours to every vehicle, core licence and stage permit', c3 ? (c3.steadyRisk.majorsMin / 60).toFixed(1) : 'n/a', c5 ? (c5.steadyRisk.majorsMin / 60).toFixed(1) : 'n/a', (rk.majorsMin / 60).toFixed(1)],
    ['Compliant career, same measure', c3 ? (c3.steady.majorsMin / 60).toFixed(1) : 'n/a', c5 ? (c5.steady.majorsMin / 60).toFixed(1) : 'n/a', (st.majorsMin / 60).toFixed(1)],
    ['Risk-taking time as a share of compliant time (check: at least 97%)', c3 ? pct(c3.steadyRisk.majorsMin / c3.steady.majorsMin) : 'n/a', c5 ? pct(c5.steadyRisk.majorsMin / c5.steady.majorsMin) : 'n/a', pct(rk.majorsMin / st.majorsMin)],
    ['Fines paid by the risk-taking career (KSh)', c3 ? fmt(c3.steadyRisk.fines) : 'n/a', c5 ? fmt(c5.steadyRisk.fines) : 'n/a', fmt(rk.fines)],
    ['Times caught, of offence trips, in the risk-taking career', c3 ? c3.steadyRisk.kanjo.caught + ' of ' + c3.steadyRisk.kanjo.offenceRuns : 'n/a', c5 ? c5.steadyRisk.kanjo.caught + ' of ' + c5.steadyRisk.kanjo.offenceRuns : 'n/a', rk.kanjo.caught + ' of ' + rk.kanjo.offenceRuns]]));
})();
P('### T17. Lawful alternatives: what a permit is worth');
P('');
table(['Hub', 'Stage permit (KSh)', 'Averaged over routes', 'Compliant KSh per min', 'With stage permit', 'Gain per min', 'Pays back in (min)', 'Wrong stage without permit, net KSh per min'],
  permitRows.map(p => [p.hub.n + ' ' + p.hub.name, fmt(p.hub.stagePermit), p.routes, fmt(p.clean), fmt(p.withPermit), fmt(p.gain), p.payback === null ? 'never' : p.payback.toFixed(0), fmt(p.offstage)]));
table(['Route', 'Class endorsement (KSh)', 'Adds class', 'Licensed best KSh per min', 'Bigger class, endorsed', 'Gain per min', 'Pays back in (min)', 'Same vehicle without endorsement, net'],
  kanjoRows.filter(k => k.bigLegal).map(k => { const r = D.route(k.route), g = k.bigLegal.perMin - k.clean.perMin;
    return [k.route, fmt(D.endorsePrice(r)), k.big, fmt(k.clean.perMin), fmt(k.bigLegal.perMin), fmt(g), g > 0 ? (D.endorsePrice(r) / g).toFixed(0) : 'no gain', fmt(k.oversize.perMin)]; }));
P('### T18. The same steady player, compliant against risk-taking (same seed base)');
P('');
(function () {
  const a = careers.steady, b = careers.steadyRisk, at = (c, step) => { const e = c.log.find(x => x.step === step); return e ? e.min.toFixed(0) : 'not reached'; };
  const rows = [['Trips with at least one offence', a.kanjo.offenceRuns, b.kanjo.offenceRuns], ['Times caught', a.kanjo.caught, b.kanjo.caught], ['Fines paid (KSh)', fmt(a.fines), fmt(b.fines)],
    ['Vehicles impounded', a.kanjo.impounds, b.kanjo.impounds], ['Impound release fees paid (KSh)', fmt(a.releases), fmt(b.releases)], ['Terminus bonuses lost to clamps (KSh)', fmt(a.kanjo.lostBonus), fmt(b.kanjo.lostBonus)],
    ['Respect lost to kanjo (points, later repaired by clean trips)', a.kanjo.dentTotal, b.kanjo.dentTotal], ['Respect lost to cyclist contacts (points)', a.vru.dent, b.vru.dent], ['Rain trips on routes with murram', a.rain.rainTrips, b.rain.rainTrips], ['Rain trips on routes with no murram (wet tarmac only)', a.wx.tarmacRain, b.wx.tarmacRain], ['Night trips', a.wx.night, b.wx.night], ['Dusk and dawn trips', a.wx.dusk + a.wx.dawn, b.wx.dusk + b.wx.dawn], ['Fog trips', a.wx.fog, b.wx.fog], ['Hot Coast trips', a.wx.heat, b.wx.heat], ['Runs spent waiting at a respect gate with the cash in hand', a.kanjo.gateWaitRuns, b.kanjo.gateWaitRuns]];
  for (const h of D.HUBS) if (h.n > 1) rows.push(['Reach hub ' + h.n + ': ' + h.name + ' (min)', at(a, 'hub:' + h.n), at(b, 'hub:' + h.n)]);
  rows.push(['All vehicles, core licences and stage permits (hours)', (a.majorsMin / 60).toFixed(1), b.stuck ? 'stuck at ' + b.stuck : (b.majorsMin / 60).toFixed(1)]);
  rows.push(['Runs to that point', a.majorsRuns, b.majorsRuns]);
  table(['Measure', 'Compliant (steady)', 'Risk-taking (steadyRisk)'], rows);
})();
P('### T27. What each revision 5 change costs the steady compliant career (same player, same seed base)');
P('');
P('Each column adds one change to the column on its left. "Saved" is read from the revision 3/4 result file kept in sim/out-rev4. "Old model replayed" is the same model run again by this script, to show that nothing else moved. Rain uses a ' + pct(D.RAIN_RULE.chance) + ' chance per trip on routes with murram after one scripted first rain trip. The last column is the revision 5 reference career. It is no longer the official reference: revision 6 adds to it in T36. The fine location factor does not appear here because a compliant player pays no fines.');
P('');
(function () {
  const cs = [['Old model replayed in this run', compare.rev4], ['Plus bicycles and private cars', compare.traffic], ['Plus road encounters (dry reference)', compare.dry], ['Plus rain: the revision 5 reference career', compare.rev5]];
  const at = (c, step) => { const e = c.log.find(x => x.step === step); return e ? e.min.toFixed(0) : 'not reached'; };
  const sat = step => { if (!saved) return 'n/a'; const e = saved.careers.steady.log.find(x => x.step === step); return e ? e.min.toFixed(0) : 'not reached'; };
  const steps = [['Buy Taxi (min)', 'v:car'], ['Reach hub 2: Murang\'a town (min)', 'hub:2'], ['Buy 14-seater van (min)', 'v:van'], ['Reach hub 4: Nairobi (min)', 'hub:4'], ['Buy Minibus (min)', 'v:minibus'], ['Reach hub 6: Nakuru (min)', 'hub:6'], ['Buy Bus (42 seats) (min)', 'v:bus'], ['Reach hub 9: Mombasa (min)', 'hub:9']];
  const rows = steps.map(([label, step]) => [label, sat(step)].concat(cs.map(c => at(c[1], step))));
  rows.push(['All vehicles, core licences and stage permits (hours)', saved ? (saved.careers.steady.majorsMin / 60).toFixed(1) : 'n/a'].concat(cs.map(c => (c[1].majorsMin / 60).toFixed(1))));
  rows.push(['Everything maxed, all nganya builds (hours)', saved ? (saved.careers.steady.totalMin / 60).toFixed(1) : 'n/a'].concat(cs.map(c => (c[1].totalMin / 60).toFixed(1))));
  rows.push(['Runs in the whole career', saved ? saved.careers.steady.runs : 'n/a'].concat(cs.map(c => c[1].runs)));
  rows.push(['Trips on a route with murram', 'n/a'].concat(cs.map(c => c[1].rain.murramTrips || 'not counted')));
  rows.push(['Rain trips (of which scripted)', '0'].concat(cs.map(c => c[1].rain.rainTrips + ' (' + c[1].rain.scripted + ')')));
  rows.push(['Road encounters met', '0'].concat(cs.map(c => c[1].vru.zones)));
  rows.push(['Minutes spent in yield zones', '0'].concat(cs.map(c => (c[1].vru.zoneTime / 60).toFixed(1))));
  rows.push(['Contacts with a cyclist', '0'].concat(cs.map(c => c[1].vru.contacts)));
  rows.push(['Contacts with a private car', '0'].concat(cs.map(c => c[1].vru.carContacts)));
  rows.push(['Respect lost to cyclist contacts (points, later repaired by clean trips)', '0'].concat(cs.map(c => c[1].vru.dent)));
  rows.push(['Runs spent waiting at a respect gate with the cash in hand', '0'].concat(cs.map(c => c[1].kanjo.gateWaitRuns)));
  table(['Measure', 'Saved revision 3/4 run'].concat(cs.map(c => c[0])), rows);
})();
// ---------------- revision 6 tables ----------------
const hud = x => (x * 8).toFixed(0), sh = x => (100 * x).toFixed(0) + '%';
P('### T30. Time of day: departure bands (from design.cjs, every share a GUESS, UNCONFIRMED)');
P('');
P('One roll per trip from the trip seed, on its own stream. Game sun times (GAME DEFAULT) for towns, cities, Nairobi and the trunk links: sunrise ' + D.TOD.sunrise + ', sunset ' + D.TOD.sunset + '. From revision 7.2, rural and country routes (' + D.ROUTES.filter(r => D.clockOf(r) === D.TOD.rural).map(r => r.id).join(', ') + ') use a play lighting clock with sunrise ' + D.TOD.rural.sunrise + ' and sunset ' + D.TOD.rural.sunset + ' (GUESS, a play choice, not a claim about the real sun). Both clocks have the same bands, lights and shares, so the departure mix is the same everywhere. The first ' + D.TOD.dayFirst.runs + ' trips on the village loop (' + D.TOD.dayFirst.route + ') are always day trips.');
P('');
table(['Departure band', 'Clock: towns, cities, Nairobi, trunk links (game time)', 'Clock: rural and country routes (game time, revision 7.2)', 'Share of trips', 'Light on the trip', 'Fare factor for the trip (the night premium)'],
  D.TOD.bands.map((b, i) => { const rb = D.TOD.rural.bands[i]; return [b.name, b.from + ' to ' + b.to, rb.from + ' to ' + rb.to, pct(b.p), b.light === 'day' ? 'Day' : b.light === 'night' ? 'Night' : b.light === 'dawn' ? 'Dawn: night light at departure, day light on arrival' : 'Dusk: day light at departure, night light on arrival', 'x' + D.fareFactor(b.light).toFixed(2)]; }));
table(['Light', 'Share of trips', 'Fare factor'], ['day', 'dawn', 'dusk', 'night'].map(l => [l[0].toUpperCase() + l.slice(1), pct(D.lightShare(l)), 'x' + D.fareFactor(l).toFixed(2)]));
P('### T31. Night by area and by vehicle lamps (from design.cjs, every value a GUESS, UNCONFIRMED)');
P('');
P('Day reveal distance is the game\'s own spawn distance, ' + H.BASE_CONST.SPAWN_D + ' units ahead of the vehicle. "Reveal" is the share of that distance at which an unlit object (a pothole, an unlit cyclist, an animal) is drawn at full night, for a vehicle with average lamps. Lit objects (bodas, private cars, kanjo checkpoints, stages, repair stops, lit cyclists) keep the day distance at night. "Pace" is the share of the day pace at full night. A vehicle\'s loss is the area loss times its lamp factor. Bicycles on the road at full night: x' + D.NIGHT.cycleMult + ' of the day weight. No school crossing and no market day on a night trip.');
P('');
table(['Area class', 'Routes', 'Unlit reveal at night (share of day, average lamps)', 'In game units', 'Pace at night (share of day, average lamps)'],
  Object.keys(D.NIGHT.area).map(k => { const a = D.NIGHT.area[k]; return [D.AREAS[k].name, D.ROUTES.filter(r => D.areaOf(r) === k).map(r => r.id).join(', '), pct1(a.reveal), (H.BASE_CONST.SPAWN_D * a.reveal).toFixed(1), pct(a.pace)]; }));
table(['Vehicle', 'Lamp factor on the night and fog losses', 'Rural night: unlit reveal / pace', 'Town night: unlit reveal / pace', 'Nairobi estate night: unlit reveal / pace'],
  D.VEHICLES.map(v => { const f = k => { const a = D.NIGHT.area[k], l = D.NIGHT.lamp[v.id]; return sh(Math.max(D.STACK.revealFloor, 1 - (1 - a.reveal) * l)) + ' / ' + sh(1 - (1 - a.pace) * l); };
    return [v.cls, 'x' + D.NIGHT.lamp[v.id].toFixed(1), f('rural'), f('town'), f('city')]; }));
P('The three example columns apply every vehicle to every area for comparison only. They include classes that are not licensed there.');
P('');
P('### T32. Weather beyond rain mud (from design.cjs, every chance and handling value a GUESS, UNCONFIRMED)');
P('');
table(['Weather', 'Routes', 'Segments', 'Chance per trip', 'What it changes'], [
  ['Rain mud (unchanged from revision 5)', D.ROUTES.filter(r => r.surf.includes('m')).map(r => r.id).join(', '), 'murram segments', pct(D.RAIN_RULE.chance) + ' after the scripted first rain trip', 'The rain mud handling table (T20). Sits outside the pace cap.'],
  ['Wet tarmac', 'every route with tarmac or highway (all 34 except the all-murram village loop h1a)', 'tarmac and highway segments', pct(D.RAIN_RULE.chance) + ': the same rain roll, on every route, never before the first rain trip', 'Pace and lane change by class (below). A yield zone entered on a wet segment lasts x' + D.WET.zone + ' as long. No fare change.'],
  ['Highland fog', Object.keys(D.FOG.segs).join(', '), Object.keys(D.FOG.segs).map(k => k + ': segments ' + D.FOG.segs[k].split('').map((c, i) => c === '1' ? i + 1 : null).filter(x => x).join(', ') + ' of ' + D.route(k).segs).join('; '), pct(D.FOG.chance), 'Reveal of every road object x' + D.FOG.reveal + ' and pace x' + D.FOG.pace + ' with average lamps, both losses times the lamp factor (T31). No fare change.'],
  ['Coast heat', Object.keys(D.HEAT.segs).join(', '), Object.keys(D.HEAT.segs).map(k => k + ': segments ' + D.HEAT.segs[k].split('').map((c, i) => c === '1' ? i + 1 : null).filter(x => x).join(', ') + ' of ' + D.route(k).segs).join('; '), pct(D.HEAT.chance) + ' of day trips (never at dawn, dusk or night)', 'Visual only from revision 7.2 (Q37): haze, a warm grade and "Hot day" on the route card. No change to pace, lane, reveal, fare or hearts, and no cooling slow-down (below). Until revision 7.1 it was a small pace loss by class and one cooling slow-down.'],
  ['Dust on dry murram', 'routes with murram', 'murram segments', 'always, when dry', 'Visual only (5.9). No handling, reveal or fare effect.']]);
table(['Vehicle', 'Wet tarmac: pace', 'Wet tarmac: lane change', 'Rain mud on murram, for comparison: pace', 'Fog: reveal / pace (with this vehicle\'s lamps)', 'Coast heat: pace on hot segments', 'Coast heat: cooling slow-down (s)'],
  D.VEHICLES.map(v => ['' + v.cls, 'x' + D.WET.speed[v.id].toFixed(2), 'x' + D.WET.lane[v.id].toFixed(2), 'x' + D.RAIN[v.id].speed.toFixed(2), sh(Math.max(D.STACK.revealFloor, 1 - D.fogLoss(v).reveal)) + ' / ' + sh(1 - D.fogLoss(v).pace), D.HEAT.pace[v.id] === 1 ? 'no effect' : 'x' + D.HEAT.pace[v.id].toFixed(3), D.HEAT.cool.secs[v.id] ? D.HEAT.cool.secs[v.id].toFixed(1) : 'none']));
P('Shortest time in view: over every route, licensed or endorsed vehicle, segment and combination of night and weather, an unlit object is in view for at least ' + pct(minReact.v) + ' of the time it is in view on a clear day (reveal share divided by pace share). The lowest case is the ' + D.vehicle(minReact.vehicle).cls.toLowerCase() + ' on ' + minReact.route + ' at full night.');
P('');
P('Stacking caps: the pace factors of night, wet tarmac, fog and heat multiply (heat is x1 from revision 7.2), and the product is never below ' + pct(D.STACK.paceFloor) + '. The reveal shares of night and fog multiply and are never below ' + pct(D.STACK.revealFloor) + ' of the day distance (' + (H.BASE_CONST.SPAWN_D * D.STACK.revealFloor).toFixed(1) + ' units; ' + pct(D.REV71.stack.revealFloor) + ', ' + (H.BASE_CONST.SPAWN_D * D.REV71.stack.revealFloor).toFixed(1) + ' units, until revision 7.1).');
P('');
P('### T33. Night and wet tarmac, one trip at a time (steady tier, stock vehicle, best licensed class, ' + N + ' seeds, paired with the clear day run)');
P('');
P('Each condition is measured alone against the clear day run of the same route, vehicle and seeds. "Reveal" is the average unlit reveal distance over the trip as a share of day. Pace is distance over time for the whole sample. Income per minute moves with how many trips happen to be completed, so at ' + N + ' seeds it can move 10 points either way on noise. Wet tarmac is not measured here on routes with murram: their rain trip is in T22.');
P('');
(function () {
  const rows = [];
  for (const r of D.ROUTES) {
    const vid = bestCell(r.id).vehicle, b = cell(r.id, vid).steady;
    const n = condRows.find(x => x.kind === 'night' && x.route === r.id && x.vehicle === vid), w = condRows.find(x => x.kind === 'wet' && x.route === r.id && x.vehicle === vid);
    rows.push([r.id, D.areaOf(r), vid, hud(b.pace), pct(b.done), fmt(b.perMin), b.hits.toFixed(1), sh(n.m.reveal), pct(n.m.pace / b.pace), pct(n.m.done), n.m.hits.toFixed(1), pct(n.m.perMin / b.perMin),
      w ? pct(w.m.pace / b.pace) : 'n/a (T22)', w ? pct(w.m.done) : 'n/a', w ? w.m.hits.toFixed(1) : 'n/a', w ? pct(w.m.perMin / b.perMin) : 'n/a']);
  }
  table(['Route', 'Area class', 'Vehicle', 'Day: pace (HUD km/h)', 'Day: trips completed', 'Day: KSh per min', 'Day: hits per trip', 'Night: unlit reveal', 'Night: pace as share of day', 'Night: trips completed', 'Night: hits per trip', 'Night: income as share of day (premium included, noisy)',
    'Wet: pace as share of dry', 'Wet: trips completed', 'Wet: hits per trip', 'Wet: income as share of dry (noisy)'], rows);
  const mean = (kind, f) => { const xs = condRows.filter(x => x.kind === kind && x.vehicle === bestCell(x.route).vehicle).map(f); return xs.reduce((a, b) => a + b, 0) / xs.length; };
  table(['Average over the rows above', 'Night', 'Wet tarmac'], [
    ['Pace as share of the clear day run', pct(mean('night', x => x.m.pace / x.base.pace)), pct(mean('wet', x => x.m.pace / x.base.pace))],
    ['Income per minute as share of the clear day run', pct(mean('night', x => x.m.perMin / x.base.perMin)), pct(mean('wet', x => x.m.perMin / x.base.perMin))],
    ['Trips completed, clear day to condition', pct(mean('night', x => x.base.done)) + ' to ' + pct(mean('night', x => x.m.done)), pct(mean('wet', x => x.base.done)) + ' to ' + pct(mean('wet', x => x.m.done))],
    ['Hits per trip, clear day to condition', mean('night', x => x.base.hits).toFixed(2) + ' to ' + mean('night', x => x.m.hits).toFixed(2), mean('wet', x => x.base.hits).toFixed(2) + ' to ' + mean('wet', x => x.m.hits).toFixed(2)]]);
})();
P('### T34. Per-vehicle differences, fog and heat, measured (steady tier, stock vehicle, ' + N + ' seeds, paired with the clear day run)');
P('');
P('"Designed" is the pace factor from design.cjs on the affected segments. "Measured" is the whole-trip pace as a share of the clear day run, which is diluted by unaffected segments and moved by crashes. Differences of two or three points between classes are inside the noise of ' + N + ' seeds: the class order is guaranteed by the design tables (checked statically), not by this sample.');
P('');
(function () {
  const label = { night: 'Night', wet: 'Wet tarmac', fog: 'Highland fog', heat: 'Coast heat' };
  const designed = x => { const r = D.route(x.route), v = D.vehicle(x.vehicle);
    return x.kind === 'night' ? 1 - D.nightLoss(r, v).pace : x.kind === 'wet' ? D.WET.speed[v.id] : x.kind === 'fog' ? 1 - D.fogLoss(v).pace : D.HEAT.pace[v.id]; };
  const pick = x => (x.kind === 'night' && ['h1b', 'h4b'].includes(x.route)) || (x.kind === 'wet' && x.route === 'h4b') || x.kind === 'fog' || x.kind === 'heat';
  const order = ['night', 'wet', 'fog', 'heat'];
  const rows = condRows.filter(pick).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || (a.route < b.route ? -1 : a.route > b.route ? 1 : D.vehicle(a.vehicle).rank - D.vehicle(b.vehicle).rank));
  table(['Condition', 'Route', 'Vehicle', 'Designed pace factor on the affected segments', 'Measured: whole-trip pace as share of the clear day run', 'Average unlit reveal over the trip', 'Trips completed: clear day to condition', 'Hits per trip: clear day to condition', 'Cooling slow-down per trip (s)', 'Income as share of the clear day run (noisy)'],
    rows.map(x => [label[x.kind], x.route, x.vehicle, 'x' + designed(x).toFixed(3), pct(x.m.pace / x.base.pace), sh(x.m.reveal), pct(x.base.done) + ' to ' + pct(x.m.done), x.base.hits.toFixed(1) + ' to ' + x.m.hits.toFixed(1), x.kind === 'heat' ? x.m.cool.toFixed(1) : 'n/a', pct(x.m.perMin / x.base.perMin)]));
})();
P('### T35. Stacking, worked examples (rule values from design.cjs; the last three columns are measured, ' + N + ' seeds)');
P('');
P('"Before the caps" is the plain product of the factors that apply at that point of the trip. "After the caps" is what the game uses. The fare factor comes from the time of day only. The fine shown is the overloading fine for that route, vehicle and time of day, next to the clear day fine.');
P('');
(function () {
  const rows = STACKS.map(x => {
    const r = D.route(x.route), v = D.vehicle(x.vehicle), c = D.config(r, v, {}, {}, x.opts), sg = c.SURF[x.seg], tod = x.opts.tod || 'day', n = D.nightAt(tod, x.frac);
    const rawPace = (1 - n * c.NIGHT_LOSS.pace) * sg.wet * sg.fogPace * sg.heat, rawRev = (1 - n * c.NIGHT_LOSS.reveal) * sg.fogReveal, st = D.stack(c.NIGHT_LOSS, sg, n);
    const mud = !!x.opts.rain && r.surf[x.seg] === 'm';
    const parts = [];
    if (n > 0) parts.push('night level ' + n.toFixed(2) + ': x' + (1 - n * c.NIGHT_LOSS.pace).toFixed(3));
    if (sg.wet < 1) parts.push('wet x' + sg.wet.toFixed(2));
    if (sg.fogPace < 1) parts.push('fog x' + sg.fogPace.toFixed(3));
    if (sg.heat < 1) parts.push('heat x' + sg.heat.toFixed(3));
    return [x.id, x.name, x.route + ', ' + x.vehicle + ', segment ' + (x.seg + 1) + ' (' + D.SURFACES[r.surf[x.seg]].id + (mud ? ', rain mud' : '') + ')', parts.join(', ') || 'none',
      sh(rawPace) + ' to ' + sh(st.pace) + (st.pace > rawPace + 1e-9 ? ' (floor)' : ''), sh(rawRev) + ' to ' + sh(st.unlit) + (st.unlit > rawRev + 1e-9 ? ' (floor)' : '') + ', ' + (H.BASE_CONST.SPAWN_D * st.unlit).toFixed(1) + ' units', sh(st.lit),
      mud ? 'x' + D.RAIN[v.id].speed.toFixed(2) + ' (rain mud table), so x' + (D.RAIN[v.id].speed * st.pace).toFixed(2) + ' of the clear day tarmac pace in all' : sg.wet < 1 ? 'lane change x' + D.WET.lane[v.id].toFixed(2) : 'none',
      'x' + D.fareFactor(tod).toFixed(2) + ': stage fare ' + D.stageFare(r, v, {}) + ' to ' + c.BASE_FARE, r.tier >= 1 ? fmt(D.fine('overload', r, v)) + ' to ' + fmt(D.fine('overload', r, v, tod)) : 'no kanjo',
      pct(x.row.m.pace / x.row.base.pace), pct(x.row.base.done) + ' to ' + pct(x.row.m.done), pct(x.row.m.perMin / x.row.base.perMin)];
  });
  table(['#', 'Case', 'Where', 'Pace factors that apply', 'Condition pace: before to after the caps', 'Unlit reveal: before to after the caps', 'Lit reveal', 'Surface effect outside the cap', 'Fare factor and stock stage fare (KSh)', 'Overloading fine, clear day to this trip (KSh)', 'Measured: whole-trip pace as share of the clear day run', 'Measured: trips completed, clear day to this trip', 'Measured: income as share of the clear day run (noisy)'], rows);
})();
P('### T36. What each revision 6 system costs the steady compliant career (same player, same seed base)');
P('');
P('Each column adds one system to the column on its left. Time of day is shown in two steps so that what the night road costs and what the night premium gives back can be read apart: first with the fare factor held at x1.00, then as designed. The game never runs a night without its premium. That column exists for measurement only. "Saved" is read from the revision 5 result file kept in sim/out-rev5. "Revision 5 model replayed" is the same model run again by this script with every revision 6 system off. The simulation fails its own check if those two differ. The last column is the official reference career of revision 6, replayed by this script with every new Base part at stock and checked against the saved revision 6 run in sim/out-rev6. Every time of day and weather column here runs with the revision 6 to 7.1 values for Coast heat, the rural and country night and the reveal floor (the replay switch pre72), so this table is the revision 6 chain as it was measured. The official reference career is the last column of T44, which starts from this one, and T45 shows what revision 7.2 changed.');
P('');
(function () {
  const cs = [['Revision 5 model replayed in this run', compare.rev5], ['Plus time of day, without the night premium (the night road alone)', compare.nightRoad], ['Plus the night premium: time of day as designed', compare.night], ['Plus wet tarmac (rain on every route)', compare.wet], ['Plus highland fog', compare.fog], ['Plus Coast heat: the revision 6 reference career', compare.rev6]];
  const at = (c, step) => { const e = c.log.find(x => x.step === step); return e ? e.min.toFixed(0) : 'not reached'; };
  const sat = step => { if (!saved5) return 'n/a'; const e = saved5.careers.steady.log.find(x => x.step === step); return e ? e.min.toFixed(0) : 'not reached'; };
  const steps = [['Buy Taxi (min)', 'v:car'], ['Reach hub 2: Murang\'a town (min)', 'hub:2'], ['Buy 14-seater van (min)', 'v:van'], ['Reach hub 4: Nairobi (min)', 'hub:4'], ['Buy Minibus (min)', 'v:minibus'], ['Reach hub 6: Nakuru (min)', 'hub:6'], ['Buy Bus (42 seats) (min)', 'v:bus'], ['Reach hub 9: Mombasa (min)', 'hub:9'], ['Licence h9b, the last core purchase (min)', 'r:h9b']];
  const rows = steps.map(([label, step]) => [label, sat(step)].concat(cs.map(c => at(c[1], step))));
  const s5 = saved5 ? saved5.careers.steady : null;
  rows.push(['All vehicles, core licences and stage permits (hours)', s5 ? (s5.majorsMin / 60).toFixed(1) : 'n/a'].concat(cs.map(c => (c[1].majorsMin / 60).toFixed(1))));
  rows.push(['The same, in minutes', s5 ? s5.majorsMin.toFixed(0) : 'n/a'].concat(cs.map(c => c[1].majorsMin.toFixed(0))));
  rows.push(['Change against the column on the left (min)', ''].concat(cs.map((c, i) => i === 0 ? (s5 ? (c[1].majorsMin - s5.majorsMin).toFixed(1) : 'n/a') : (c[1].majorsMin - cs[i - 1][1].majorsMin >= 0 ? '+' : '') + (c[1].majorsMin - cs[i - 1][1].majorsMin).toFixed(0))));
  rows.push(['Everything maxed, all nganya builds (hours)', s5 ? (s5.totalMin / 60).toFixed(1) : 'n/a'].concat(cs.map(c => (c[1].totalMin / 60).toFixed(1))));
  rows.push(['The same, in minutes', s5 ? s5.totalMin.toFixed(0) : 'n/a'].concat(cs.map(c => c[1].totalMin.toFixed(0))));
  rows.push(['Runs in the whole career', s5 ? s5.runs : 'n/a'].concat(cs.map(c => c[1].runs)));
  rows.push(['Total cash earned (KSh)', s5 ? fmt(s5.earned) : 'n/a'].concat(cs.map(c => fmt(c[1].earned))));
  rows.push(['Night trips', '0'].concat(cs.map(c => c[1].wx.night)));
  rows.push(['Dusk trips / dawn trips', '0 / 0'].concat(cs.map(c => c[1].wx.dusk + ' / ' + c[1].wx.dawn)));
  rows.push(['Share of night trips completed, against day trips', 'n/a'].concat(cs.map(c => c[1].wx.night ? pct(c[1].wx.nightDone / c[1].wx.night) + ' against ' + pct(c[1].wx.dayDone / c[1].wx.dayTrips) : 'n/a')));
  rows.push(['Rain trips on routes with murram (of which scripted)', s5 ? s5.rain.rainTrips + ' (' + s5.rain.scripted + ')' : 'n/a'].concat(cs.map(c => c[1].rain.rainTrips + ' (' + c[1].rain.scripted + ')')));
  rows.push(['Rain trips on routes with no murram: wet tarmac only', '0'].concat(cs.map(c => c[1].wx.tarmacRain + (c[1].wx.tarmacTrips ? ' of ' + c[1].wx.tarmacTrips : ''))));
  rows.push(['Fog trips, of trips on the fog routes', '0'].concat(cs.map(c => c[1].wx.fog + (c[1].wx.fogRouteTrips ? ' of ' + c[1].wx.fogRouteTrips : ''))));
  rows.push(['Hot trips, of trips on the Coast heat routes', '0'].concat(cs.map(c => c[1].wx.heat + (c[1].wx.heatRouteTrips ? ' of ' + c[1].wx.heatRouteTrips : ''))));
  rows.push(['Seconds spent in cooling slow-downs, whole career', '0'].concat(cs.map(c => c[1].wx.coolTime.toFixed(0))));
  rows.push(['Trips with any condition / with two or more at once', s5 ? s5.rain.rainTrips + ' / 0' : 'n/a'].concat(cs.map(c => c[1].wx.any + ' / ' + c[1].wx.stacked)));
  rows.push(['Contacts with a cyclist', s5 ? s5.vru.contacts : 'n/a'].concat(cs.map(c => c[1].vru.contacts)));
  rows.push(['Runs spent waiting at a respect gate with the cash in hand', s5 ? s5.kanjo.gateWaitRuns : 'n/a'].concat(cs.map(c => c[1].kanjo.gateWaitRuns)));
  table(['Measure', 'Saved revision 5 run'].concat(cs.map(c => c[0])), rows);
})();
P('### T37. Kanjo risk against reward on night trips, by tier (steady tier, stock vehicle, ' + N + ' paired seeds)');
P('');
P('The same pairs as T15 and T16, with every run a full night trip in clear weather: night stage fare (x' + D.NIGHT.premium.night.toFixed(2) + '), night trip bonus, night road, and fines charged on the night stage fare. Each cell is the offence run as a share of the compliant night run on the same route, vehicle and seeds. The release fee for an impound is a fixed price and does not rise at night.');
P('');
table(['Kanjo tier', 'Where', 'Routes', 'Overloading net: day / night', 'Wrong stage net: day / night', 'No licence net: day / night', 'Too big net: day / night'],
  tierNight.map(a => { const d = tierAgg.find(x => x.tier === a.tier); return [a.tier, D.KANJO.tierName[a.tier], a.n].concat(['overload', 'offstage', 'pirate', 'oversize'].map(k => a[k] === null ? 'n/a' : pct(d[k]) + ' / ' + pct(a[k]))); }));
// ---------------- revision 7 tables: Base ----------------
const hubName = n => n + ' ' + D.hubOf(n).name;
P('### T38. Base gameplay parts: effect, tiers and gates (from design.cjs, every value a GUESS, UNCONFIRMED)');
P('');
P('These are new in revision 7 and sit in Base beside the five existing upgrades (T5), which are unchanged. A tier is bought once and stays on that vehicle. Tyre compounds are the one exception to "always on": a vehicle can own several and has one fitted at a time. No part changes the fare load factor, the combo cap, a seat count, a licence, respect or Style.');
P('');
table(['Section in Base', 'Part', 'Kind', 'Tiers', 'Effect', 'Vehicles', 'Sold once this hub is reached', 'Also needs', 'Vehicle level needed for tier 1 to top', 'Price per tier (share of the vehicle price, tuk tuk at a notional ' + fmt(D.UPGRADE_BASE_MIN) + ')', 'Maps to in the run config'],
  D.GARAGE.parts.map(p => [D.GARAGE.catName[p.cat], p.name, 'gameplay', p.tiers, p.effect, p.vehicles ? p.vehicles.map(id => D.vehicle(id).cls).join(', ') : 'all six', hubName(p.hub), p.needsRain ? 'the first rain trip (flags.firstRain)' : 'nothing else',
    p.costPct.map((_, i) => D.partLevel(p, i + 1)).join(', '), p.costPct.map(x => (x * 100).toFixed(1) + '%').join(', '),
    p.id === 'engine' ? 'the per-segment speed factor' : p.id === 'brakes' ? 'the wet-road zone extension (5.11)' : p.compound ? 'the per-segment speed and lane factors on murram, and the wet tarmac factors' : p.id === 'susp' ? 'the per-segment rut time, and the grace literal in hit()' : p.id === 'seats' ? 'the trip bonus' : 'the lamp factor on the night and fog losses (5.11)']));
P('### T39. Base gameplay part prices per vehicle (KSh, tier 1 to top tier, from design.cjs)');
P('');
(function () {
  const rows = D.VEHICLES.map(v => [v.cls].concat(D.GARAGE.parts.map(p => D.partsFor(v).includes(p) ? p.costPct.map((_, i) => fmt(D.partCost(v, p, i + 1))).join(', ') : 'not sold'), [fmt(D.partTotal(v)), fmt(D.upgradeTotal(v))]));
  rows.push(['**All six vehicles**'].concat(D.GARAGE.parts.map(p => fmt(D.VEHICLES.reduce((a, v) => a + (D.partsFor(v).includes(p) ? p.costPct.reduce((y, _, i) => y + D.partCost(v, p, i + 1), 0) : 0), 0))), ['**' + fmt(sinkParts) + '**', fmt(sinkUp)]));
  table(['Vehicle'].concat(D.GARAGE.parts.map(p => p.name), ['Total, new parts', 'For comparison: the five existing upgrades (T5)']), rows);
  table(['Section in Base', 'New parts', 'Tiers on sale across the six vehicles', 'Total (KSh)'], ['performance', 'comfort', 'lights'].map(k => [D.GARAGE.catName[k], D.GARAGE.parts.filter(p => p.cat === k).map(p => p.name).join(', '), D.VEHICLES.reduce((a, v) => a + D.partsFor(v).filter(p => p.cat === k).reduce((x, p) => x + p.tiers, 0), 0), fmt(partsByCat[k])])
    .concat([['**All new gameplay parts**', '', partTiers, '**' + fmt(sinkParts) + '**']]));
})();
P('### T40. Base looks: cosmetic only (from design.cjs, every value a GUESS, UNCONFIRMED)');
P('');
P('A look is one equipped variant per slot. It is never read by the run config (the simulation checks this on every route), so it cannot change handling, a fare, a heart, a licence, respect, Style or lamp strength. No look is bought by the reference player.');
P('');
table(['Slot', 'Kind', 'Variants sold', 'Price of each (share of the vehicle price)', 'Vehicles', 'Sold once this hub is reached', 'Needs this nganya build stage on the vehicle'],
  D.GARAGE.looks.map(l => [l.name, 'cosmetic', l.sets, (l.pct * 100).toFixed(1) + '%', l.nganyaOnly ? D.NGANYA.vehicles.map(id => D.vehicle(id).cls).join(', ') : 'all six', hubName(l.hub), l.needsStage ? l.needsStage + ' (' + D.NGANYA.stages[l.needsStage - 1].name + ')' : 'none']));
(function () {
  const rows = D.VEHICLES.map(v => [v.cls].concat(D.GARAGE.looks.map(l => D.looksFor(v).includes(l) ? l.sets + ' x ' + fmt(D.lookCost(v, l)) : 'not sold'), [fmt(D.looksTotal(v))]));
  rows.push(['**All six vehicles**'].concat(D.GARAGE.looks.map(l => fmt(D.VEHICLES.reduce((a, v) => a + (D.looksFor(v).includes(l) ? l.sets * D.lookCost(v, l) : 0), 0))), ['**' + fmt(sinkLooks) + '**']));
  table(['Vehicle'].concat(D.GARAGE.looks.map(l => l.name + ' (KSh)'), ['Total, every variant (KSh)']), rows);
})();
P('### T41. Night lights by vehicle and tier (from design.cjs, every value a GUESS, UNCONFIRMED)');
P('');
P('The stock column is the class lamp factor of T31, unchanged. Tiers 1, 2 and 3 multiply it by x' + [1, 2, 3].map(t => (1 - D.GARAGE.lamps.cut * t).toFixed(2)).join(', x') + ' (' + Math.round(D.GARAGE.lamps.cut * 100) + '% of the class value per tier). The example columns use a rural night (the darkest area class) for every vehicle for comparison only, and the last column is the town night with average lamps that no rural night may reach.');
P('');
table(['Vehicle', 'Lamp factor: stock, tier 1, tier 2, tier 3', 'Rural night, stock: unlit reveal / pace', 'Rural night, tier 3: unlit reveal / pace', 'Fog, stock: reveal / pace', 'Fog, tier 3: reveal / pace', 'For comparison: town night with average lamps, and Nairobi centre'],
  D.VEHICLES.map(v => { const A = D.NIGHT.area, f = (a, t) => { const k = D.lampFactor(v, { lamps: t }); return sh(Math.max(D.STACK.revealFloor, 1 - (1 - a.reveal) * k)) + ' / ' + sh(1 - (1 - a.pace) * k); };
    const fg = t => { const L = D.fogLoss(v, { lamps: t }); return sh(Math.max(D.STACK.revealFloor, 1 - L.reveal)) + ' / ' + sh(1 - L.pace); };
    return [v.cls, [0, 1, 2, 3].map(t => 'x' + D.lampFactor(v, { lamps: t }).toFixed(3)).join(', '), f(A.rural, 0), f(A.rural, 3), fg(0), fg(3), sh(A.town.reveal) + ' / ' + sh(A.town.pace) + ', and ' + sh(A.cbd.reveal) + ' / ' + sh(A.cbd.pace)]; }));
P('### T42. What each Base part does on one trip (steady tier, the part at its top tier on an otherwise stock vehicle, ' + N + ' seeds, paired with the stock run)');
P('');
P('Each row is the same route, vehicle, seeds and conditions with and without the one part. Pace is distance over time for the whole sample. Income per minute moves with how many trips happen to be completed, so at ' + N + ' seeds it can move 10 points either way on noise. The designed size of each effect is in T38 and is checked directly on the design tables.');
P('');
(function () {
  const condName = o => (o.tod === 'night' ? 'night' : o.fog ? 'fog' : o.rain ? 'rain' : 'clear day');
  table(['Part (top tier)', 'Route', 'Vehicle', 'Conditions', 'Pace as share of stock', 'Seconds in ruts per trip: stock to fitted', 'Seconds in yield zones per trip: stock to fitted', 'Average unlit reveal: stock to fitted', 'Trips completed: stock to fitted', 'Hits per trip: stock to fitted', 'Cash per run as share of stock', 'Income per minute as share of stock (noisy)'],
    partRows.map(x => [D.part(x.part).name, x.route, x.vehicle, condName(x.opts), (100 * x.m.pace / x.base.pace).toFixed(1) + '%', x.base.rut.toFixed(1) + ' to ' + x.m.rut.toFixed(1), x.base.zone.toFixed(1) + ' to ' + x.m.zone.toFixed(1), sh(x.base.reveal) + ' to ' + sh(x.m.reveal),
      pct(x.base.done) + ' to ' + pct(x.m.done), x.base.hits.toFixed(1) + ' to ' + x.m.hits.toFixed(1), pct(x.m.cash / x.base.cash), pct(x.m.perMin / x.base.perMin)]));
})();
P('### T43. The 4.5 overlap rule re-measured with every Base part (steady tier, ' + N + ' seeds)');
P('');
P('Every route that licenses two neighbouring classes. "Maxed" is every existing upgrade tier, every crew level and the stage permit, as in T7. "With every part" adds every new Base part at its top tier, with the tyre compound that suits the route fitted. The rule of 4.5 is the last column: the smaller class with everything must stay under the next class with everything.');
P('');
table(['Route', 'Smaller class', 'Stock (KSh per min)', 'Maxed, revision 6 meaning', 'With every part', 'Next class', 'Stock', 'Maxed, revision 6 meaning', 'With every part', 'Smaller with everything as share of bigger with everything', 'Rule holds'],
  overlapRows.map(o => [o.route, o.small, fmt(o.smallStock), fmt(o.smallMax), fmt(o.smallG), o.big, fmt(o.bigStock), fmt(o.bigMax), fmt(o.bigG), pct(o.smallG / o.bigG), o.ok ? 'yes' : 'NO']));
P('The rule holds on ' + overlapRows.filter(o => o.ok).length + ' of ' + overlapRows.length + ' rows. The simulation fails its run if it does not hold on x23 (the worked example of 4.5), or if it fails on more than one row in five.');
P('');
P('### T44. What Base costs the steady compliant career (same player, same seed base)');
P('');
P('"Saved" is read from the revision 6 result file kept in sim/out-rev6. "Revision 6 model replayed" is the same model run again by this script with every new Base part at stock. The simulation fails its own check if those two differ. Each later column lets the reference player buy one more section of new parts, under the same side-purchase rule as the existing upgrades (up to 15% of its current big goal). The fourth column is the revision 7 reference career, replayed with the revision 7.1 values for Coast heat, rural light and the reveal floor and checked against the saved revision 7 run in sim/out-rev7. The last column adds revision 7.2 and is the official reference career. "Everything maxed" in each column means everything that column can buy, so the four right-hand columns have more to buy than the one on the left.');
P('');
(function () {
  const cs = [['Revision 6 model replayed in this run (every new part at stock)', compare.rev6], ['Plus performance parts (engine, brakes, tyres)', compare.perf], ['Plus comfort parts (suspension, seats and cabin)', compare.comfort], ['Plus night lights: the revision 7 reference career, replayed', compare.rev7], ['Plus revision 7.2 (heat visual only, lighter and shorter rural nights): the official reference career', compare.official]];
  const at = (c, step) => { const e = c.log.find(x => x.step === step); return e ? e.min.toFixed(0) : 'not reached'; };
  const s6 = saved6 ? saved6.careers.steady : null;
  const sat = step => { if (!s6) return 'n/a'; const e = s6.log.find(x => x.step === step); return e ? e.min.toFixed(0) : 'not reached'; };
  const rows = TARGETS.map(([step, lo, hi]) => { const e = compare.official.log.find(x => x.step === step); return [(step === 'r:h9b' ? 'Licence h9b, the last core purchase' : e ? e.label : step) + ' (min, window ' + lo + ' to ' + hi + ')', sat(step)].concat(cs.map(c => at(c[1], step))); });
  const gsum = c => c.gar.spent.performance + c.gar.spent.comfort + c.gar.spent.lights;
  rows.push(['All nine inside their windows', s6 ? 'yes' : 'n/a'].concat(cs.map(c => TARGETS.every(([step, lo, hi]) => { const e = c[1].log.find(x => x.step === step); return e && e.min >= lo && e.min <= hi; }) ? 'yes' : 'NO')));
  rows.push(['All vehicles, core licences and stage permits (hours)', s6 ? (s6.majorsMin / 60).toFixed(1) : 'n/a'].concat(cs.map(c => (c[1].majorsMin / 60).toFixed(1))));
  rows.push(['The same, in minutes', s6 ? s6.majorsMin.toFixed(0) : 'n/a'].concat(cs.map(c => c[1].majorsMin.toFixed(0))));
  rows.push(['Change against the column on the left (min)', ''].concat(cs.map((c, i) => i === 0 ? (s6 ? (c[1].majorsMin - s6.majorsMin).toFixed(1) : 'n/a') : (c[1].majorsMin - cs[i - 1][1].majorsMin >= 0 ? '+' : '') + (c[1].majorsMin - cs[i - 1][1].majorsMin).toFixed(0))));
  rows.push(['Everything that column can buy, maxed, all nganya builds (hours)', s6 ? (s6.totalMin / 60).toFixed(1) : 'n/a'].concat(cs.map(c => (c[1].totalMin / 60).toFixed(1))));
  rows.push(['The same, in minutes', s6 ? s6.totalMin.toFixed(0) : 'n/a'].concat(cs.map(c => c[1].totalMin.toFixed(0))));
  rows.push(['Runs to the last core purchase / in the whole career', s6 ? '268 / ' + s6.runs : 'n/a'].concat(cs.map(c => c[1].majorsRuns + ' / ' + c[1].runs)));
  rows[rows.length - 1][1] = s6 ? (s6.log.find(x => x.step === 'r:h9b').runs + ' / ' + s6.runs) : 'n/a';
  rows.push(['Total cash earned (KSh)', s6 ? fmt(s6.earned) : 'n/a'].concat(cs.map(c => fmt(c[1].earned))));
  rows.push(['Total cash spent on purchases (KSh)', s6 ? fmt(s6.spent) : 'n/a'].concat(cs.map(c => fmt(c[1].spent))));
  rows.push(['New parts bought before the last core purchase: tiers', '0'].concat(cs.map(c => c[1].gar.majorsTiers + ' of ' + partTiers)));
  rows.push(['New parts bought before the last core purchase (KSh): performance / comfort / night lights', '0'].concat(cs.map(c => c[1].gar.majorsByCat ? fmt(c[1].gar.majorsByCat.performance) + ' / ' + fmt(c[1].gar.majorsByCat.comfort) + ' / ' + fmt(c[1].gar.majorsByCat.lights) : '0')));
  rows.push(['New parts bought before the last core purchase (KSh): total', '0'].concat(cs.map(c => fmt(c[1].gar.majorsSpent))));
  rows.push(['New parts bought in the whole career (KSh), of ' + fmt(sinkParts) + ' on sale', '0'].concat(cs.map(c => fmt(gsum(c[1])))));
  rows.push(['Contacts with a cyclist', s6 ? s6.vru.contacts : 'n/a'].concat(cs.map(c => c[1].vru.contacts)));
  rows.push(['Runs spent waiting at a respect gate with the cash in hand', s6 ? s6.kanjo.gateWaitRuns : 'n/a'].concat(cs.map(c => c[1].kanjo.gateWaitRuns)));
  table(['Measure', 'Saved revision 6 run'].concat(cs.map(c => c[0])), rows);
  // when the official reference player first bought each new part, and for which vehicle
  const first = {}; for (const e of compare.official.gar.log) { const [vid, pid] = e.label.split(' '); if (!first[pid]) first[pid] = { vid, min: e.min, cost: e.cost }; }
  table(['New part', 'First bought by the official reference player at (min)', 'For', 'Price of that tier (KSh)', 'Tiers of this part bought before the last core purchase', 'Tiers of this part bought in the whole career, of those on sale'],
    D.GARAGE.parts.map(p => { const f = first[p.id], all = compare.official.gar.log.filter(e => e.label.split(' ')[1] === p.id), onSale = D.VEHICLES.reduce((a, v) => a + (D.partsFor(v).includes(p) ? p.tiers : 0), 0);
      return [p.name, f ? f.min.toFixed(0) : 'never', f ? D.vehicle(f.vid).cls : 'n/a', f ? fmt(f.cost) : 'n/a', all.filter(e => !e.late).length, all.length + ' of ' + onSale]; }));
})();
P('### T45. What revision 7.2 changed (same player, same seed base)');
P('');
P('"Saved revision 6" and "Saved revision 7" are read from the result files kept in sim/out-rev6 and sim/out-rev7 (the revision 7 run was restored from the unchanged revision 7.1 model before any revision 7.2 edit). "Revision 7 replayed" is the same career run again by this script with the revision 7.1 values (Coast heat as a pace and cooling cost, rural and country night reveal ' + pct(D.REV71.nightArea.rural.reveal) + ', reveal floor ' + pct(D.REV71.stack.revealFloor) + '). The simulation fails its own check if it differs from the saved revision 7 career. The last column is the official revision 7.2 reference career: Coast heat visual only, rural and country night reveal ' + pct1(D.NIGHT.area.rural.reveal) + ', reveal floor ' + pct(D.STACK.revealFloor) + ', and the rural play lighting clock (which moves no departure share, so it moves no trip in the simulation). Nothing else changed between the last two columns.');
P('');
(function () {
  const s7 = saved7 ? saved7.careers.steady : null, s6 = saved6 ? saved6.careers.steady : null;
  const cs = [['Revision 7 replayed in this run (revision 7.1 values)', compare.rev7], ['Revision 7.2: the official reference career', compare.official]];
  const at = (c, step) => { const e = c.log.find(x => x.step === step); return e ? e.min.toFixed(0) : 'not reached'; };
  const sat = (sv, step) => { if (!sv) return 'n/a'; const e = sv.log.find(x => x.step === step); return e ? e.min.toFixed(0) : 'not reached'; };
  const inW = c => TARGETS.every(([step, lo, hi]) => { const e = c.log.find(x => x.step === step); return e && e.min >= lo && e.min <= hi; }) ? 'yes' : 'NO';
  const rows = TARGETS.map(([step, lo, hi]) => { const e = compare.official.log.find(x => x.step === step); return [(step === 'r:h9b' ? 'Licence h9b, the last core purchase' : e ? e.label : step) + ' (min, window ' + lo + ' to ' + hi + ')', sat(s6, step), sat(s7, step)].concat(cs.map(c => at(c[1], step))); });
  rows.push(['All nine inside their windows', s6 ? inW(s6) : 'n/a', s7 ? inW(s7) : 'n/a'].concat(cs.map(c => inW(c[1]))));
  rows.push(['All vehicles, core licences and stage permits (hours)', s6 ? (s6.majorsMin / 60).toFixed(1) : 'n/a', s7 ? (s7.majorsMin / 60).toFixed(1) : 'n/a'].concat(cs.map(c => (c[1].majorsMin / 60).toFixed(1))));
  rows.push(['The same, in minutes', s6 ? s6.majorsMin.toFixed(0) : 'n/a', s7 ? s7.majorsMin.toFixed(0) : 'n/a'].concat(cs.map(c => c[1].majorsMin.toFixed(0))));
  rows.push(['Change against the saved revision 7 run (min)', '', ''].concat(cs.map(c => s7 ? (c[1].majorsMin - s7.majorsMin >= 0 ? '+' : '') + (c[1].majorsMin - s7.majorsMin).toFixed(1) : 'n/a')));
  rows.push(['Everything maxed, all nganya builds (hours)', s6 ? (s6.totalMin / 60).toFixed(1) : 'n/a', s7 ? (s7.totalMin / 60).toFixed(1) : 'n/a'].concat(cs.map(c => (c[1].totalMin / 60).toFixed(1))));
  rows.push(['The same, in minutes', s6 ? s6.totalMin.toFixed(0) : 'n/a', s7 ? s7.totalMin.toFixed(0) : 'n/a'].concat(cs.map(c => c[1].totalMin.toFixed(0))));
  rows.push(['Runs in the whole career', s6 ? s6.runs : 'n/a', s7 ? s7.runs : 'n/a'].concat(cs.map(c => c[1].runs)));
  rows.push(['Total cash earned (KSh)', s6 ? fmt(s6.earned) : 'n/a', s7 ? fmt(s7.earned) : 'n/a'].concat(cs.map(c => fmt(c[1].earned))));
  rows.push(['Night trips / dusk trips / dawn trips', s6 ? s6.wx.night + ' / ' + s6.wx.dusk + ' / ' + s6.wx.dawn : 'n/a', s7 ? s7.wx.night + ' / ' + s7.wx.dusk + ' / ' + s7.wx.dawn : 'n/a'].concat(cs.map(c => c[1].wx.night + ' / ' + c[1].wx.dusk + ' / ' + c[1].wx.dawn)));
  rows.push(['Share of night trips completed, against day trips', s6 ? pct(s6.wx.nightDone / s6.wx.night) + ' against ' + pct(s6.wx.dayDone / s6.wx.dayTrips) : 'n/a', s7 ? pct(s7.wx.nightDone / s7.wx.night) + ' against ' + pct(s7.wx.dayDone / s7.wx.dayTrips) : 'n/a'].concat(cs.map(c => pct(c[1].wx.nightDone / c[1].wx.night) + ' against ' + pct(c[1].wx.dayDone / c[1].wx.dayTrips))));
  rows.push(['Night trips on rural and country routes: count, share completed, average unlit reveal', 'not recorded', 'not recorded'].concat(cs.map(c => c[1].wx.ruralNight + ', ' + pct(c[1].wx.ruralNightDone / c[1].wx.ruralNight) + ', ' + sh(c[1].wx.ruralNightReveal / c[1].wx.ruralNight))));
  rows.push(['Hot Coast trips, of trips on the three heat routes', s6 ? s6.wx.heat + ' of ' + s6.wx.heatRouteTrips : 'n/a', s7 ? s7.wx.heat + ' of ' + s7.wx.heatRouteTrips : 'n/a'].concat(cs.map(c => c[1].wx.heat + ' of ' + c[1].wx.heatRouteTrips)));
  rows.push(['Seconds spent in cooling slow-downs, whole career', s6 ? Math.round(s6.wx.coolTime) : 'n/a', s7 ? Math.round(s7.wx.coolTime) : 'n/a'].concat(cs.map(c => Math.round(c[1].wx.coolTime))));
  rows.push(['Risk-taking career: all majors (min) / fines paid (KSh)', saved6 ? saved6.careers.steadyRisk.majorsMin.toFixed(0) + ' / ' + fmt(saved6.careers.steadyRisk.fines) : 'n/a', saved7 ? saved7.careers.steadyRisk.majorsMin.toFixed(0) + ' / ' + fmt(saved7.careers.steadyRisk.fines) : 'n/a',
    riskRev7.majorsMin.toFixed(0) + ' / ' + fmt(riskRev7.fines), careers.steadyRisk.majorsMin.toFixed(0) + ' / ' + fmt(careers.steadyRisk.fines)]);
  table(['Measure', 'Saved revision 6 run', 'Saved revision 7 run'].concat(cs.map(c => c[0])), rows);
  // one trip at a time: the night rows of T33 on rural and country routes, the heat rows of T34 and stack D, against saved revision 7
  if (saved7) {
    const pick = condRows.map((x, i) => ({ x, i })).filter(({ x }) => (x.kind === 'night' && ['rural', 'country'].includes(D.areaOf(D.route(x.route)))) || x.kind === 'heat' || x.kind === 'stack D' || x.kind === 'stack G');
    table(['Condition', 'Route', 'Vehicle', 'Revision 7: average unlit reveal', 'Revision 7.2: average unlit reveal', 'Revision 7: pace as share of the clear day run', 'Revision 7.2: pace as share of the clear day run', 'Revision 7: cooling slow-down per trip (s)', 'Revision 7.2: cooling slow-down per trip (s)', 'Revision 7: trips completed', 'Revision 7.2: trips completed'],
      pick.map(({ x, i }) => { const o = saved7.condRows[i]; return [x.kind === 'night' ? 'Night (' + D.areaOf(D.route(x.route)) + ')' : x.kind === 'heat' ? 'Coast heat' : x.kind === 'stack D' ? 'Stack D: tuk tuk, rural night, fog' : 'Stack G: hot day, bus', x.route, x.vehicle,
        sh(o.m.reveal), sh(x.m.reveal), pct(o.m.pace / o.base.pace), pct(x.m.pace / x.base.pace), o.m.cool.toFixed(1), x.m.cool.toFixed(1), pct(o.m.done), pct(x.m.done)]; }));
  }
})();
P('### T46. Revision 8.2: tuk tuk nitro and overlap (steady compliant career, seed base 900000; trip study ' + ovCheck.study.n + ' seeds)');
P('');
P('"Phase 8" is the same model with neither feature (it must replay sim/out-rev8-p8 exactly). "Tuk tuk nitro" adds the tuk tuk Nitro boost card only (on sale once a Taxi is owned). "Both" is the official reference career: the reference player also buys the Overlap card on every class that has it, and the bot uses both. Every value a GUESS, UNCONFIRMED.');
P('');
(function () {
  const at = (c, step) => { const e = c.targets.find(x => x.step === step); return e ? e.min.toFixed(2) : 'not reached'; };
  table(['Moment (window, min)', 'Phase 8 (no 8.2 feature)', 'Tuk tuk nitro', 'Both (official)'], TARGETS.map(([step, lo, hi]) => [step + ' (' + lo + ' to ' + hi + ')', at(ovCheck.base.steady, step), at(ovCheck.nitro.steady, step), at(ovCheck.official.steady, step)])
    .concat([['Everything maxed (min)', ovCheck.base.steady.totalMin.toFixed(2), ovCheck.nitro.steady.totalMin.toFixed(2), ovCheck.official.steady.totalMin.toFixed(2)]]));
  const S = ovCheck.study, f4 = S.fallback.t4.per100 || {}, o = ovCheck.official.steady.ov || {};
  table(['Measure', 'Value'], [
    ['Overlap tier 1 / tier 4 earnings, mean of ' + S.cells.length + ' cells (share of stock)', pct1(S.earnT1) + ' / ' + pct1(S.earnT4) + ' (' + pct1(S.earnT4Min) + ' to ' + pct1(S.earnT4Max) + ')'],
    ['Trips completed, stock / tier 4', pct(S.done[0]) + ' / ' + pct(S.done[1])], ['Hits per trip, stock / tier 4', S.hits[0].toFixed(2) + ' / ' + S.hits[1].toFixed(2)],
    ['Bursts per trip (tier 4)', S.bursts.toFixed(2)], ['Checkpoints per unit distance, stock / tier 4 (ratio)', S.kanjoPerUnit[0].toFixed(4) + ' / ' + S.kanjoPerUnit[1].toFixed(4) + ' (' + pct1(S.kanjoRatio) + ')'],
    ['Per 100 bursts (tier 4): retargets, extensions, usable-not-open merges, pocket holds', [f4.retargets, f4.extensions, f4.usableMerges, f4.holds].map(x => x === undefined ? 'n/a' : x.toFixed(1)).join(', ')],
    ['Hits in the 1.0 s after a grace: overlap / nitro (per grace)', (S.fallback.t4.hitsAfterGracePerGrace === null ? 'n/a' : S.fallback.t4.hitsAfterGracePerGrace.toFixed(3)) + ' / ' + (S.fallback.t4.hitsAfterNitroPerGrace === null ? 'n/a' : S.fallback.t4.hitsAfterNitroPerGrace.toFixed(3))],
    ['Official career: bursts, ended by a checkpoint pull-in', (o.bursts || 0) + ', ' + ((o.ends && o.ends.kanjo) || 0)],
    ['Official career: spent on tuk tuk Nitro boost / overlap before the last core licence (KSh)', fmt(ovCheck.official.steady.ovSpend.tukNitroMajors) + ' / ' + fmt(ovCheck.official.steady.ovSpend.overlapMajors)]]);
})();
P('### T19. Nganya build prices (KSh, style only)');
P('');
table(['Vehicle'].concat(D.NGANYA.stages.map(s => s.name + ' (+' + s.style + ' style)'), ['Total']),
  D.NGANYA.vehicles.map(vid => { const v = D.vehicle(vid), cs = D.NGANYA.stages.map((_, i) => D.nganyaCost(v, i + 1)); return [v.cls].concat(cs.map(fmt), [fmt(cs.reduce((a, b) => a + b, 0))]); }));
P('### T12. Checks');
P('');
P(problems.length ? problems.map(p => '- FAIL: ' + p).join('\n') : '- All static checks (including the fine location band, the rain rule, traffic by area, encounter zoning, the revision 6 checks on the sun times, the time of day shares, night by area, wet tarmac, fog, heat, the night fine base and the stacking caps, and the revision 7 checks on the Base parts: their caps, the class-only rule, the lamp order and the rule that looks never reach the run config), the fidelity check, the replay of the saved revision 3/4 career, the replay of the saved revision 5 run (reference career, risk-taking career and ' + replayCells + ' clear day cells), the replay of the saved revision 6 run with every new part at stock (reference career, risk-taking career and ' + replayCells6 + ' stock cells, of which ' + replayTouched6 + ' are touched by revision 7.2 and were replayed with the revision 7.1 values), the replay of the saved revision 7 run with the revision 7.1 values (reference career, risk-taking career and ' + replayCells7 + ' cells), the revision 7.2 checks (Coast heat visual only, the 75% reveal floor, rural nights darker than town nights, the rural lighting clock), the measured condition checks, the measured part checks, the 4.5 overlap check, the kanjo risk checks by day and by night, the permit payback checks and every steady-tier target window passed.');
P('');

const outName = QUICK ? 'tables-quick.md' : 'tables.md';
fs.writeFileSync(path.join(OUT, outName), L.join('\n'));
fs.writeFileSync(path.join(OUT, QUICK ? 'result-quick.json' : 'result.json'), JSON.stringify({
  generated: new Date().toISOString(), headlightCheck, laneCheck, ovCheck, quick: QUICK, gameDir: H.GAME, patches: H.PATCH_COUNT, fidelity: fid, classic, matrix, kanjoRows, tierAgg, surfRows, fineRows,
  permitRows: permitRows.map(p => Object.assign({}, p, { hub: p.hub.id })),
  careers: Object.fromEntries(cols.map(c => [c, { majorsMin: careers[c].majorsMin, totalMin: careers[c].totalMin, runs: careers[c].runs, earned: careers[c].earned, spent: careers[c].spent, fines: careers[c].fines, releases: careers[c].releases, kanjo: careers[c].kanjo, rain: careers[c].rain, vru: careers[c].vru, wx: careers[c].wx, gar: careers[c].gar, majorsRuns: careers[c].majorsRuns, stuck: careers[c].stuck, log: careers[c].log,
    // revision 8.4 (spec 12): per-career play award bank, meter per step, first time each tier reached, and
    // minutes waited per gated part tier. Empty on BASE / earlier-config replay runs.
    play: careers[c].play, playBy: careers[c].playBy, rev84: careers[c].rev84 }])),
  compare: Object.fromEntries(Object.keys(compare).map(c => [c, { majorsMin: compare[c].majorsMin, totalMin: compare[c].totalMin, runs: compare[c].runs, earned: compare[c].earned, rain: compare[c].rain, vru: compare[c].vru, wx: compare[c].wx, gar: compare[c].gar, majorsRuns: compare[c].majorsRuns, spent: compare[c].spent, gateWaitRuns: compare[c].kanjo.gateWaitRuns, log: compare[c].log }])),
  savedRev4: saved ? { generated: saved.generated, majorsMin: saved.careers.steady.majorsMin, totalMin: saved.careers.steady.totalMin, log: saved.careers.steady.log, tierAgg: saved.tierAgg, riskMajorsMin: saved.careers.steadyRisk.majorsMin } : null,
  savedRev5: saved5 ? { generated: saved5.generated, majorsMin: saved5.careers.steady.majorsMin, totalMin: saved5.careers.steady.totalMin, riskMajorsMin: saved5.careers.steadyRisk.majorsMin } : null,
  riskRev5: { majorsMin: riskRev5.majorsMin, fines: riskRev5.fines }, replayCells, minReact,
  savedRev6: saved6 ? { generated: saved6.generated, majorsMin: saved6.careers.steady.majorsMin, totalMin: saved6.careers.steady.totalMin, riskMajorsMin: saved6.careers.steadyRisk.majorsMin } : null,
  riskRev6: { majorsMin: riskRev6.majorsMin, fines: riskRev6.fines }, replayCells6, replayTouched6,
  savedRev7: saved7 ? { generated: saved7.generated, majorsMin: saved7.careers.steady.majorsMin, totalMin: saved7.careers.steady.totalMin, runs: saved7.careers.steady.runs, earned: saved7.careers.steady.earned, riskMajorsMin: saved7.careers.steadyRisk.majorsMin, riskFines: saved7.careers.steadyRisk.fines, log: saved7.careers.steady.log, wx: saved7.careers.steady.wx } : null,
  riskRev7: { majorsMin: riskRev7.majorsMin, fines: riskRev7.fines }, replayCells7,
  partRows, overlapRows, garageTotals: { sinkParts, sinkLooks, partsByCat, partTiers, simSinksRev6, perVehicle: D.VEHICLES.map(v => ({ id: v.id, parts: D.partTotal(v), looks: D.looksTotal(v), upgrades: D.upgradeTotal(v) })) },
  kanjoNight, tierNight, condRows: condRows.map(x => ({ kind: x.kind, route: x.route, vehicle: x.vehicle, opts: x.opts, base: x.base, m: x.m })),
  design: { garage: D.GARAGE, locMult: D.KANJO.locMult, rain: D.RAIN_RULE, vru: D.VRU, tod: D.TOD, night: D.NIGHT, wet: D.WET, fog: D.FOG, heat: D.HEAT, stack: D.STACK, rev71: D.REV71, spawnD: H.BASE_CONST.SPAWN_D,
    // revision 8.4 (spec 4.2, 5.3, 12): ladder, play award and hub/tier floors used to derive part gates.
    rev84: { ranks: D.RANKS84, play: D.PLAY84, hubFloor: D.HUB_FLOOR84, tierStep: D.TIER_STEP84 } },
  targets: targetRows, totals: { sinkVehicles, sinkRoutes, sinkPermits, sinkUp, sinkCrew, sinkStyle, sinkParts, sinkLooks, simSinksRev6, simSinks, optRoutes, optEndorse, coreRespect: CORE_RESPECT, respect: TOTAL_RESPECT }, problems
}, null, 1));
console.log(L.join('\n'));
console.log(problems.length ? 'PROBLEMS: ' + problems.length : 'OK');
process.exitCode = problems.length ? 1 : 0;
