#!/usr/bin/env node
/* Matatu Rush: revision 8.4 Respect gating, phase R1 checks in Node (no browser). The data and save layer only:
   the 8-tier ladder, the play table (data), the meter with play and carried, the gate value, the gate of every part
   tier, kit, extras tier, Headlights, tuk tuk Nitro boost tier and overlap tier, "cash alone never unlocks", the order
   of locked reasons, the old-save credit on a corpus of old saves, the dent, no gate on permits and crew, nothing bought
   earns or spends, option B untouched, the files R1 must not touch, the test-mode slot.

   The expected tables below are typed from /workspace/matatu-rush-plan/REV8-4-RESPECT.md sections 4.2, 5.2 to 5.6 and
   the worked example of section 6, not read from the build. Nothing outside this repo is read or written.

   Run alone:  node tests/respect1-node.cjs        (also run as section 0k of node tests/run-tests.cjs) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const FILES = ['js/core.js', 'js/game.js', 'js/data.js', 'js/progress.js', 'js/audio.js'];
const TM_FILES = ['js/core.js', 'js/testmode.js', 'js/game.js', 'js/data.js', 'js/progress.js', 'js/audio.js'];
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SRC = FILES.map((f) => [f, read(f)]);
const KEY = 'matatuRush.save', PREFIX = 'matatuRush.testmode.';
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

/* spec 4.2 */
const LADDER = [[0, 'Mgeni', 'newcomer, a stranger at the stage'], [50, 'Manamba', 'stage caller, the one who shouts the route for passengers'],
  [150, 'Dere', 'driver, a proper matatu driver'], [300, 'Pilot', 'ace driver, trusted with a full vehicle'],
  [450, 'Msee wa Route', "the route's own, known end to end of the route"], [800, 'Mnoma', 'the cool one, the crew everyone wants to ride with'],
  [1200, 'Mkubwa wa Stage', 'big boss of the stage'], [1800, 'Legend ya Mtaa', 'legend of the neighbourhood']];
const RANK_AT = Object.fromEntries(LADDER.map((r) => [r[0], r[1]]));
/* spec 5.2 (AC-5): shipped numbers, unchanged, and the band shown */
const NEED = { tuk: 0, car: 20, mpv: 110, van: 240, h1a: 0, h1b: 50, x12: 70, h2a: 90, h2b: 160, x23: 180, h3a: 210, h3b: 320 };
const BAND = { tuk: 'Mgeni', car: 'Mgeni', mpv: 'Manamba', van: 'Dere', h1a: 'Mgeni', h1b: 'Manamba', x12: 'Manamba', h2a: 'Manamba', h2b: 'Dere', x23: 'Dere', h3a: 'Dere', h3b: 'Pilot' };
/* spec 5.3, 5.5 and 5.6: the gate of each tier of each gameplay part */
const PART_GATES = { nitro: [0, 50, 150, 300], ovl: [150, 450, 800, 1200], horn: [0, 50, 150], steer: [0, 50, 150], body: [0, 50],
  engine: [50, 50, 150], brakes: [50, 50, 150], tyreM: [0, 50], tyreW: [50, 50], tyreA: [300], sound: [0, 50, 150, 300],
  susp: [150, 150], seats: [150, 150, 150], lamps: [50, 50, 150] };
/* spec 5.4 and 5.6: kits and extras */
const KIT_GATES = { sndS: 50, sndM: 150, sndL: 300, sndXL: 800, hoot1: 50, hoot2: 450, trim1: 150, trim2: 150, trim3: 800, ext1: 150, ext2: 450 };
/* the Respect an owned vehicle and a licensed route give (GAME-SYSTEM 2.3; unchanged by 8.4) */
const VEH_R = { tuk: 10, car: 40, mpv: 60, van: 100 };
const ROUTE_R = { h1a: 20, h1b: 20, x12: 30, h2a: 25, h2b: 25, x23: 40, h3a: 30, h3b: 30 };
/* sha256 of the files R1 must not touch, as they are in commit b8e3df9 (Phase 9 plus test mode) */
const FROZEN = {
  /* playtest fixes 1 to 3 edit: js/game.js (overlap refund and hold cap) and js/render.js (narrowing banner, KEEP LEFT,
     WAIT label) are changed on purpose after R4, so they are no longer pinned here (their b8e3df9 sha256 were 408917bb...
     and d9acfdd8...). tests/fixes13-node.cjs checks that the fixes leave Classic and the goldens alone. */
  'js/core.js': 'ee20a56ccef8bbdbf551ccda29031c5a90cf7e50f6d83baeab7837434e1ac4c9',  /* was db7bbee99f0e79cc1841461795ef283e219b093396329119a1ebef0d2bd028fd through f4d7d6a; updated in ad3439c (Career store namespace hook, default-neutral) */  /* fix r1: meta content "matatuRush" rejected. Was 0d695a0835a1d797f1c7a3cbea05bf63cae96b1005e64638c5846c94cc018cb6 at ad3439c..61a3561. */
  'js/art.js': '5ceb8c917be3957b45671f9eeeebae065805c3664eaf0a561fc0c99d697323a3',
  'js/audio.js': '7662272a14d3e075c629a62a461da5ad6ad2aa736b56d11e3be1e7297063c815',
  'js/testmode.js': 'd7bf4472904548ac98436f8dc20790a377894e2b82c10d9012c123e14d5237c1',  /* was a34b111c0e3c0dfed3b3abb8313e38c909284a3fa13961b9e2e3bf71927fba8d through f4d7d6a; updated in ad3439c (storeKey at the localStorage boundary) */
  /* the file that holds the 23 recorded golden hashes (the same value tests/career7-node.cjs pins) */
  'tests/sim-golden.cjs': '0cd24cfb45bcd4b0a14459c0fb0217467178c56265e38d7eec2e8a59e8250afc'
};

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
/* load a stored save object (undefined = no save at all) and forget the writes of the load, if any, after counting them */
function fresh(o) {
  const st = mkStorage(o === undefined ? {} : { [KEY]: JSON.stringify(Object.assign({ v: 1, rev: 1 }, o)) });
  const MR = boot(st), P = MR.Progress;
  P.load();
  const loadWrites = st.sets.length;
  st.reset();
  return { st, MR, P, D: MR.Data, loadWrites };
}
function reboot(st) { const MR = boot(st); MR.Progress.load(); return { st, MR, P: MR.Progress, D: MR.Data }; }
const saved = (st) => JSON.parse(st.data[KEY]);
const t = (lic, trips) => ({ lic, trips, runs: trips, best: 0 });
const BY0 = { trip: 0, loads: 0, hoot: 0, boost: 0, cleared: 0, dodge: 0, chain: 0 };
/* the routes that reach a hub the cheapest way: only the links, each with one completed licensed trip */
const HUB_ROUTES = { H1: { h1a: t(1, 9) }, H2: { h1a: t(1, 9), x12: t(1, 1) }, H3: { h1a: t(1, 9), x12: t(1, 1), x23: t(1, 1) } };
/* an 8.4 save (flags.rev84 1, so no old-save credit) with what the caller says, rich in cash, every other gate open */
function s84(o) {
  return { cash: o.cash === undefined ? 900000 : o.cash, vehicles: o.vehicles, routes: o.routes || HUB_ROUTES.H1,
    respect: { dent: o.dent || 0, play: o.play || 0, carried: o.carried || 0, by: BY0 }, stats: o.stats || {},
    flags: { firstRain: 1, headlights: o.headlights === undefined ? 1 : o.headlights, rev84: 1 } };
}
/* the same save with its meter put at exactly target, by play (up) or by a dent (down, at most 60); null if out of reach */
function atTotal(o, target) {
  const base = fresh(s84(Object.assign({}, o, { play: 0, dent: 0 }))).P.respect().total;
  if (target >= base) return fresh(s84(Object.assign({}, o, { play: target - base, dent: 0 })));
  if (base - target > 60) return null;
  return fresh(s84(Object.assign({}, o, { play: 0, dent: base - target })));
}
const DASHES = /[\u2013\u2014\u2018\u2019\u201c\u201d]/g;

function runChecks(check) {
  const G = 'respect-R1';
  const MR0 = boot(), D = MR0.Data;
  const VEH = D.VEHICLE_ORDER, ROUTES = D.ROUTE_ORDER;

  /* ---------- Must-Pass 2 (AC-4): the ladder ---------- */
  {
    const got = D.RANKS.map((k) => [k.at, k.name, k.gloss]);
    const edges = [[0, 'Mgeni'], [49, 'Mgeni'], [50, 'Manamba'], [100, 'Manamba'], [149, 'Manamba'], [150, 'Dere'], [299, 'Dere'], [300, 'Pilot'], [449, 'Pilot'],
      [450, 'Msee wa Route'], [700, 'Msee wa Route'], [799, 'Msee wa Route'], [800, 'Mnoma'], [1199, 'Mnoma'], [1200, 'Mkubwa wa Stage'], [1799, 'Mkubwa wa Stage'], [1800, 'Legend ya Mtaa'], [99999, 'Legend ya Mtaa']];
    const bad = edges.filter((e) => D.rankOf(e[0]).name !== e[1]);
    check(G, 'AC-4: D.RANKS is the 8 tiers of spec 4.2 with their glosses (0 Mgeni, 50 Manamba, 150 Dere, 300 Pilot, 450 Msee wa Route, 800 Mnoma, 1,200 Mkubwa wa Stage, 1,800 Legend ya Mtaa); a meter of 100 to 149 reads Manamba and 700 to 799 Msee wa Route; the next tier of 1,800 is none',
      JSON.stringify(got) === JSON.stringify(LADDER) && bad.length === 0 && D.nextRank(0).at === 50 && D.nextRank(449).at === 450 && D.nextRank(1799).at === 1800 && D.nextRank(1800) === null, { got, bad });
  }

  /* ---------- the play table (data only in R1; spec 3.1 and 9) ---------- */
  {
    const p = D.PLAY;
    check(G, 'the play table holds the spec 3.1 and 9 numbers: 3 per segment; trip 2 completed, 1 early after 150 units; loads 1 each, cap 3; hoots cap 2; boosts cap 2; cleared 1 per 2 riders, cap 2; dodges 1 per 3 near misses, cap 2; full chains cap 2 (action caps sum to 15); stored play at most 1,000,000 and carried at most 2,000',
      p.perSeg === 3 && p.trip.done === 2 && p.trip.early === 1 && p.trip.minDist === 150 && D.SEG_LEN === 150 && p.loads.pts === 1 && p.loads.cap === 3 && p.hoot.pts === 1 && p.hoot.cap === 2 &&
      p.boost.pts === 1 && p.boost.cap === 2 && p.cleared.pts === 1 && p.cleared.per === 2 && p.cleared.cap === 2 && p.dodge.pts === 1 && p.dodge.per === 3 && p.dodge.cap === 2 &&
      p.chain.pts === 1 && p.chain.cap === 2 && p.trip.done + p.loads.cap + p.hoot.cap + p.boost.cap + p.cleared.cap + p.dodge.cap + p.chain.cap === 15 &&
      p.keys.join() === 'trip,loads,hoot,boost,cleared,dodge,chain' && p.playMax === 1000000 && p.carriedMax === 2000, p);
  }

  /* ---------- Must-Pass 3 (AC-5): route and vehicle numbers, the band, the gate value ---------- */
  {
    const bad = [];
    for (const id of VEH) if (D.VEHICLES[id].needRespect !== NEED[id] || D.rankOf(D.VEHICLES[id].needRespect).name !== BAND[id] || D.VEHICLES[id].respect !== VEH_R[id]) bad.push(id);
    for (const id of ROUTES) if (D.ROUTES[id].needRespect !== NEED[id] || D.rankOf(D.ROUTES[id].needRespect).name !== BAND[id] || D.ROUTES[id].respect !== ROUTE_R[id]) bad.push(id);
    check(G, 'AC-5: needRespect is unchanged (car 20, h1b 50, x12 70, h2a 90, mpv 110, h2b 160, x23 180, h3a 210, van 240, h3b 320) and each falls in the band of spec 5.2; what a vehicle or a licence gives is unchanged',
      bad.length === 0 && VEH.length === 4 && ROUTES.length === 8, bad);
    /* core 150 (tuk, Taxi, MPV, h1a, h1b), kits worth 5 on the MPV, play 37, carried 11, dent 6 */
    const o = { vehicles: { tuk: {}, car: {}, mpv: { looks: ['sndS', 'sndM'] } }, routes: { h1a: t(1, 9), h1b: t(1, 3) }, play: 37, carried: 11, dent: 6 };
    const a = fresh(s84(o)), x = a.P.respect();
    const zero = fresh(s84({ vehicles: { tuk: {} }, dent: 60 }));
    check(G, 'AC-1 and AC-5: total = core + pimp + play + carried - dent (150 + 5 + 37 + 11 - 6 = 197), never below 0 (30 - 60 reads 0); the gate value counts play and carried in full and pimping up to 10% of the gate (gate 20: 194, gate 240: 197, gate 0: 192)',
      x.core === 150 && x.pimp === 5 && x.play === 37 && x.carried === 11 && x.dent === 6 && x.total === 197 && x.rank === 'Dere' && x.next.at === 300 &&
      a.P.gateValue(20) === 150 + 37 + 11 + 2 - 6 && a.P.gateValue(240) === 197 && a.P.gateValue(0) === 192 && zero.P.respect().total === 0 && zero.P.gateValue(50) === 0, { x, g20: a.P.gateValue(20) });
  }

  /* ---------- Must-Pass 4 (AC-6, AC-7, AC-12): the gate table as data ---------- */
  {
    const bad = [];
    const gated = Object.keys(D.PARTS).filter((k) => D.PARTS[k].kind === 'tier' || D.PARTS[k].kind === 'tyre');
    for (const pid of gated) {
      const want = PART_GATES[pid];
      if (!want || want.length !== D.PARTS[pid].tiers) { bad.push(pid + ' not in the table'); continue; }
      for (let i = 1; i <= want.length; i++) if (D.partGate(pid, i) !== want[i - 1] || !RANK_AT[D.partGate(pid, i)]) bad.push(pid + ' ' + i + ': ' + D.partGate(pid, i));
    }
    for (const pid of Object.keys(PART_GATES)) if (gated.indexOf(pid) < 0) bad.push(pid + ' not in the build');
    for (const kid of Object.keys(D.KITS)) if (D.kitGate(kid) !== KIT_GATES[kid] || !RANK_AT[D.kitGate(kid)]) bad.push(kid + ': ' + D.kitGate(kid));
    for (const kid of Object.keys(KIT_GATES)) if (!D.KITS[kid]) bad.push(kid + ' not in the build');
    const h = D.PARTS.headlights;
    check(G, 'AC-6: every tier of every gameplay part has the gate of spec 5.3 and 5.5 (hub floor or tier step, whichever is higher; the tuk tuk Nitro boost by the same rule), every kit and extras tier the gate of 5.4 and 5.6, and every gate number is a named tier',
      bad.length === 0, bad);
    check(G, 'AC-7 and AC-12: kit gates stay 150 / 450 / 800 and overlap 150 / 450 / 800 / 1,200; Headlights is KSh 200, gate 0 (Mgeni), one Career-wide unlock that gives no Respect; passenger extras read the gate of their kit (150, then 450)',
      D.KITS.sndM.needRespect === 150 && D.KITS.trim2.needRespect === 150 && D.KITS.hoot2.needRespect === 450 && D.KITS.ext2.needRespect === 450 && D.KITS.sndXL.needRespect === 800 && D.KITS.trim3.needRespect === 800 &&
      D.OVERLAP.respect.join() === '150,450,800,1200' && h.price === 200 && h.kind === 'unlock' && D.partGate('headlights', 1) === 0 && h.pts === undefined && h.respect === undefined &&
      D.partGate('extras', 1) === 150 && D.partGate('extras', 2) === 450 && D.partGate('nope', 1) === 0 && D.kitGate('nope') === 0, { h });
  }

  /* ---------- Must-Pass 5 (AC-6): cash alone never unlocks, part tiers ---------- */
  {
    const bad = [], done = [], skipped = [];
    let checked = 0, met = 0;
    for (const pid of Object.keys(PART_GATES)) {
      const p = D.PARTS[pid];
      for (let tier = 1; tier <= p.tiers; tier++) {
        const gate = PART_GATES[pid][tier - 1];
        if (!HUB_ROUTES[p.hub]) {
          /* All-round tyres are sold in Nairobi, which this build does not ship: the hub reason comes first */
          const c0 = fresh(s84({ vehicles: { tuk: { dist: 20000 } }, routes: HUB_ROUTES.H3, play: 5000 })).P.partCard('tuk', pid);
          if (!(c0.state === 'locked' && c0.need === 'hub' && c0.needRespect === gate)) bad.push(pid + ' hub: ' + JSON.stringify(c0));
          skipped.push(pid + tier);
          continue;
        }
        let ok = false;
        for (const vid of VEH) {
          const v = D.VEHICLES[vid];
          if ((pid === 'nitro' && !v.nitro && !v.boost) || (pid === 'ovl' && !D.hasOverlap(vid)) || (p.vehicles && p.vehicles.indexOf(vid) < 0)) continue;
          const vehicles = { tuk: { dist: 20000 } };
          if (vid === 'tuk' && pid === 'nitro') vehicles.car = { dist: 20000 };      /* the tuk tuk's Nitro boost needs a Taxi owned */
          vehicles[vid] = { dist: 20000, up: { [pid]: tier - 1 } };
          const o = { vehicles, routes: HUB_ROUTES[p.hub] };
          if (gate === 0) {
            /* an already-met gate: buyable on cash at the lowest meter this save can show (a dent of 60) */
            const lowS = s84(Object.assign({}, o, { dent: 60 })), a = fresh(lowS), c = a.P.partCard(vid, pid), b = a.P.buyPart(vid, pid);
            if (!(c.buyable && c.needRespect === 0 && c.rank === 'Mgeni' && b.ok && a.st.count(KEY) === 1 && a.P.get().vehicles[vid].up[pid] === tier)) bad.push(pid + tier + ' ' + vid + ' met: ' + JSON.stringify(c));
            met++; ok = true; break;
          }
          const lo = atTotal(o, gate - 1), hi = atTotal(o, gate);
          if (!lo || !hi) continue;
          const cl = lo.P.partCard(vid, pid), bl = lo.P.buyPart(vid, pid), ch = hi.P.partCard(vid, pid), r0 = JSON.stringify(hi.P.get().respect), t0 = hi.P.respect().total, bh = hi.P.buyPart(vid, pid);
          /* revision 8.4 R3 edit (spec 7.3): the part/kit/overlap locked-reason is now "Needs <tier> (Respect N). You have H, G to go." and the badge is "Needs <tier>" (the number is in the reason). Checks the R3 wording row-by-row. */
          const good = lo.P.respect().total === gate - 1 && lo.P.cash() === 900000 && cl.state === 'locked' && cl.need === 'respect' && !cl.buyable && cl.reason === 'Needs ' + RANK_AT[gate] + ' (Respect ' + gate + '). You have ' + (gate - 1) + ', 1 to go.' && cl.badge === 'Needs ' + RANK_AT[gate] &&
            cl.needRespect === gate && cl.rank === RANK_AT[gate] && cl.have === gate - 1 && cl.toGo === 1 && !bl.ok && bl.reason === 'locked' && lo.st.sets.length === 0 && lo.P.get().vehicles[vid].up[pid] === tier - 1 &&
            hi.P.respect().total === t0 && t0 === gate && ch.buyable === true && ch.needRespect === gate && ch.rank === RANK_AT[gate] && bh.ok && hi.st.count(KEY) === 1 && hi.P.get().vehicles[vid].up[pid] === tier &&
            JSON.stringify(hi.P.get().respect) === r0 && hi.P.cash() === 900000 - ch.price;
          if (!good) bad.push(pid + tier + ' ' + vid + ': ' + JSON.stringify({ cl, ch, bl, bh }));
          checked++; done.push(pid + tier + ':' + vid); ok = true; break;
        }
        if (!ok) bad.push(pid + tier + ': no class could be put one point under the gate');
      }
    }
    check(G, 'AC-6 (revision 8.4 R3 wording, spec 7.3): with KSh 900,000, the level, the hub, the rain trip and Headlights all in hand, every gated part tier (the tuk tuk Nitro boost and overlap included) is locked "Needs <tier> (Respect N). You have H, 1 to go." one point under its gate (badge "Needs <tier>", the buy refused, no write) and bought in one write at the gate with the meter untouched; every Mgeni tier is buyable on cash at a meter of 0 to 40',
      bad.length === 0 && checked === 32 && met === 6 && skipped.join() === 'tyreA1', { bad: bad.slice(0, 4), checked, met, skipped, done });
  }

  /* ---------- Must-Pass 5 (AC-6): kits, extras, Headlights ---------- */
  {
    const bad = [];
    const cases = [
      { kid: 'sndS', vid: 'tuk', hub: 'H2', v: {} },
      { kid: 'hoot1', vid: 'car', hub: 'H2', v: {} },
      { kid: 'trim1', vid: 'tuk', hub: 'H3', v: {} },
      { kid: 'sndM', vid: 'car', hub: 'H1', v: { looks: ['sndS'] } },
      { kid: 'trim2', vid: 'mpv', hub: 'H1', v: { looks: ['trim1'] } },
      { kid: 'hoot2', vid: 'van', hub: 'H1', v: { looks: ['hoot1'] } }
    ];
    for (const c of cases) {
      const gate = KIT_GATES[c.kid], vehicles = { tuk: { dist: 20000 } };
      vehicles[c.vid] = Object.assign({ dist: 20000 }, c.v);
      const o = { vehicles, routes: HUB_ROUTES[c.hub] }, lo = atTotal(o, gate - 1), hi = atTotal(o, gate);
      if (!lo || !hi) { bad.push(c.kid + ': out of reach'); continue; }
      const cl = lo.P.kitCard(c.vid, c.kid), bl = lo.P.buyKit(c.vid, c.kid), ch = hi.P.kitCard(c.vid, c.kid), p0 = hi.P.get().respect.play, bh = hi.P.buyKit(c.vid, c.kid);
      /* revision 8.4 R3 edit (spec 7.3): kit lock now reads "Needs <tier> (Respect N). You have N-1, 1 to go." with badge "Needs <tier>" */
      const good = cl.state === 'locked' && cl.need === 'respect' && cl.reason === 'Needs ' + RANK_AT[gate] + ' (Respect ' + gate + '). You have ' + (gate - 1) + ', 1 to go.' && cl.badge === 'Needs ' + RANK_AT[gate] && cl.rank === RANK_AT[gate] && cl.toGo === 1 && !bl.ok && lo.st.sets.length === 0 &&
        ch.buyable === true && ch.needRespect === gate && bh.ok && hi.st.count(KEY) === 1 && hi.P.get().vehicles[c.vid].looks.indexOf(c.kid) >= 0 && hi.P.get().respect.play === p0 &&
        hi.P.respect().total === gate + D.KITS[c.kid].pts[c.vid];
      if (!good) bad.push(c.kid + ': ' + JSON.stringify({ cl, ch, bl, bh }));
    }
    /* Charging ports (extras tier 1) on the MPV at hub 3 */
    const eo = { vehicles: { tuk: {}, mpv: { dist: 20000 } }, routes: HUB_ROUTES.H3 }, elo = atTotal(eo, 149), ehi = atTotal(eo, 150);
    const ecl = elo.P.partCard('mpv', 'extras'), ebl = elo.P.buyPart('mpv', 'extras'), ech = ehi.P.partCard('mpv', 'extras'), ebh = ehi.P.buyPart('mpv', 'extras');
    /* revision 8.4 R3 edit (spec 7.3): extras (passenger extras tier 1) card reads "Needs Dere (Respect 150). You have 149, 1 to go." */
    if (!(ecl.state === 'locked' && ecl.reason === 'Needs Dere (Respect 150). You have 149, 1 to go.' && ecl.badge === 'Needs Dere' && ecl.rank === 'Dere' && !ebl.ok && elo.st.sets.length === 0 && ech.buyable && ebh.ok && ehi.P.get().vehicles.mpv.up.extras === 1)) bad.push('ext1: ' + JSON.stringify({ ecl, ech }));
    /* Headlights: a fresh Career with KSh 200 buys them; so does a save whose meter reads 0 */
    const f = fresh(s84({ vehicles: { tuk: {} }, cash: 200, headlights: 0, dent: 60 })), hc = f.P.headlightsCard('tuk'), hb = f.P.buyPart('tuk', 'headlights');
    if (!(f.P.respect().total === 0 && hc.buyable && hc.needRespect === 0 && hc.rank === 'Mgeni' && hc.price === 200 && hb.ok && f.P.headlights() && f.P.cash() === 0 && f.P.respect().total === 0)) bad.push('headlights: ' + JSON.stringify(hc));
    /* kits still marked later keep their other reasons and have no buy path at any meter */
    const top = fresh(s84({ vehicles: { tuk: {}, van: { dist: 20000, looks: ['sndS', 'sndM', 'trim1', 'trim2'], up: { extras: 1 } } }, routes: HUB_ROUTES.H3, play: 5000 }));
    const later = ['sndL', 'sndXL', 'trim3'].map((k) => top.P.kitCard('van', k)).concat([top.P.partCard('van', 'extras')]);
    if (!later.every((c) => !c.buyable && c.state !== 'available') || top.P.buyKit('van', 'sndL').ok || top.P.buyPart('van', 'extras').ok) bad.push('later: ' + JSON.stringify(later));
    /* Codex R1 must-fix: a passenger extras tier has no kit purchase path (it took the cash and stored nothing) */
    const xe = fresh(s84({ vehicles: { tuk: {}, mpv: { dist: 20000 }, van: { dist: 20000, up: { extras: 1 } } }, routes: HUB_ROUTES.H3, play: 5000 }));
    const xb = ['mpv', 'van'].map((v) => ['ext1', 'ext2'].map((k) => [xe.P.kitCard(v, k).state, !!xe.P.kitCard(v, k).buyable, xe.P.buyKit(v, k).ok].join()).join()).join();
    check(G, 'a passenger extras tier is bought only as Passenger extras: P.kitCard has no card for ext1 or ext2 and P.buyKit refuses them on the MPV and the van with the hub, the Respect and the cash in hand (no write, no cash taken, no look stored), while P.buyPart extras still sells Charging ports',
      xb === 'notsold,false,false,notsold,false,false,notsold,false,false,notsold,false,false' && xe.st.sets.length === 0 && xe.P.cash() === 900000 && xe.P.get().vehicles.mpv.looks.length === 0 &&
      xe.P.partCard('mpv', 'extras').buyable === true && xe.P.buyPart('mpv', 'extras').ok && xe.P.get().vehicles.mpv.up.extras === 1, { xb });
    check(G, 'AC-6 (revision 8.4 R3 wording, spec 7.3): Door speakers and the Two-tone hooter (50), Seat covers and Charging ports (150), Boot box and amp and Custom upholstery (150) and the Melody horn (450) are each locked "Needs <tier> (Respect N). You have N-1, 1 to go." one point under, refused with no write, and bought in one write at the gate (the kit then adds its own points; play is untouched); Headlights are bought for KSh 200 at a meter of 0; kits not on sale yet have no buy path at 5,000',
      bad.length === 0, bad.slice(0, 4));
  }

  /* ---------- Must-Pass 5 (AC-6): routes and vehicles ---------- */
  {
    const day1 = fresh(s84({ vehicles: { tuk: {} }, cash: 12000 })), car = day1.P.vehicleCard('car'), carBuy = day1.P.buyVehicle('car');
    const o = { vehicles: { tuk: {} }, routes: { h1a: t(1, 3) } };
    const lo = fresh(s84(Object.assign({ play: 19 }, o))), hi = fresh(s84(Object.assign({ play: 20 }, o))), ca = fresh(s84(Object.assign({ carried: 20 }, o)));
    const cl = lo.P.routeCard('h1b'), bl = lo.P.buyLicence('h1b'), ch = hi.P.routeCard('h1b'), bh = hi.P.buyLicence('h1b'), cc = ca.P.routeCard('h1b');
    /* the van at hub 3 with core 225: kits count only up to 24 (10% of 240), play counts in full */
    const near = { vehicles: { tuk: {}, car: {}, mpv: { looks: ['sndS', 'sndM', 'hoot1', 'trim1', 'trim2'], up: { extras: 1 } } }, routes: { h1a: t(1, 9), x12: t(1, 1), h2a: t(1, 3), x23: t(1, 1) } };
    const v0 = fresh(s84(Object.assign({}, near, { dent: 0 }))), x0 = v0.P.respect(), g0 = v0.P.gateValue(240);
    const vd = fresh(s84(Object.assign({}, near, { dent: 4 }))), vdC = vd.P.vehicleCard('van'), vdB = vd.P.buyVehicle('van');
    const vp = fresh(s84(Object.assign({}, near, { dent: 4, play: 4 }))), vpC = vp.P.vehicleCard('van'), vpB = vp.P.buyVehicle('van');
    check(G, 'AC-6 (revision 8.4 R3 wording, spec 7.3): a fresh Career (30) buys the Taxi (gate 20) on cash alone; the market run licence (gate 50) with its trips done and KSh 900,000 is locked one point under ("Needs Respect 50 (Manamba band). You have 49 toward it, 1 to go.", band Manamba, 1 to go, the buy refused, no write) and bought in one write once play or carried makes it 50',
      /* revision 8.4 R3 edit (spec 7.3): route/vehicle reason is "Needs Respect N (<tier> band). You have H toward it, G to go." with badge still "Needs respect N" (lower case) */
      car.state === 'available' && carBuy.ok && day1.P.owns('car') && cl.state === 'locked' && cl.need === 'respect' && cl.reason === 'Needs Respect 50 (Manamba band). You have 49 toward it, 1 to go.' && cl.badge === 'Needs respect 50' &&
      cl.needRespect === 50 && cl.rank === 'Manamba' && cl.have === 49 && cl.toGo === 1 && !bl.ok && lo.st.sets.length === 0 && ch.state === 'available' && bh.ok && hi.st.count(KEY) === 1 && hi.P.licensed('h1b') &&
      cc.state === 'available' && lo.P.pirateOk('h1b') === true, { car, cl, ch, cc });
    check(G, 'AC-5 and AC-6: the van (gate 240) with core 225, kits worth 11 and a dent of 4 counts 232 and stays locked with KSh 900,000 in hand; 4 points of play make it 236, still locked; without the dent the kits alone do not carry it either (236), since play counts in full and pimping only up to 24',
      x0.core === 225 && x0.pimp === 11 && g0 === 236 && v0.P.vehicleCard('van').state === 'locked' && vdC.state === 'locked' && vdC.have === 232 && vdC.toGo === 8 && vdC.rank === 'Dere' && !vdB.ok && vd.st.sets.length === 0 &&
      vpC.state === 'locked' && vpC.have === 236 && !vpB.ok && fresh(s84(Object.assign({}, near, { play: 4 }))).P.vehicleCard('van').state === 'available', { x0, g0, vdC, vpC });
  }

  /* ---------- Must-Pass 5 (spec 7.3): the order of locked reasons ---------- */
  {
    const one = (vehicles, routes, more) => fresh(s84(Object.assign({ vehicles, routes }, more || {})));
    /* tuk tuk with Horn charger 1, level 1, meter 30: level first, then Respect, then cash */
    const lvl = one({ tuk: { dist: 0, up: { horn: 1 } } }).P.partCard('tuk', 'horn');
    const rsp = one({ tuk: { dist: 20000, up: { horn: 1 } } }, undefined, { cash: 0 }).P.partCard('tuk', 'horn');
    const csh = one({ tuk: { dist: 20000, up: { horn: 1 } } }, undefined, { cash: 0, play: 20 }).P.partCard('tuk', 'horn');
    const hub = one({ tuk: { dist: 20000 } }).P.partCard('tuk', 'engine');
    const rain = fresh({ cash: 900000, vehicles: { tuk: { dist: 20000, up: { tyreM: 1 } } }, routes: HUB_ROUTES.H1, respect: { dent: 0, play: 0, carried: 0, by: BY0 }, flags: { firstRain: 0, headlights: 1, rev84: 1 } }).P.partCard('tuk', 'tyreM');
    const lamp = one({ tuk: { dist: 20000 } }, HUB_ROUTES.H2, { headlights: 0, dent: 60 }).P.partCard('tuk', 'lamps');
    const taxi = one({ tuk: { dist: 20000, up: { nitro: 1 } } }).P.partCard('tuk', 'nitro');
    const imp = one({ tuk: {}, car: { dist: 20000, up: { horn: 1 }, impound: 2 } }, undefined, { dent: 21 }), impLow = imp.P.partCard('car', 'horn');
    const impOk = one({ tuk: {}, car: { dist: 20000, up: { horn: 1 }, impound: 2 } }).P.partCard('car', 'horn');
    const ovlLvl = one({ tuk: {}, mpv: { dist: 0, up: { ovl: 1 } } }, HUB_ROUTES.H2).P.partCard('mpv', 'ovl');
    const kit = one({ tuk: {}, car: { dist: 20000 } }).P.kitCard('car', 'sndM');
    const kitHub = one({ tuk: { dist: 20000 } }, undefined, { dent: 60 }).P.kitCard('tuk', 'sndS');
    const trips = one({ tuk: {} }, { h1a: t(1, 1) }).P.routeCard('h1b');
    const vhub = one({ tuk: {} }).P.vehicleCard('mpv');
    check(G, 'spec 7.3: a card states the first thing to do. Level before Respect ("Needs vehicle level 2"), Respect before cash ("Needs Manamba (Respect 50)..." with no cash, then the KSh short reason once the meter is there); the hub ("Sold in Murang\'a town"), the first rain trip, Headlights ("Needs headlights") and "Buy a Taxi first" all come before Respect; Respect comes before the impound reason; a kit says "Needs Door speakers first" or its hub before Respect; a route its trips and a vehicle its hub',
      /* revision 8.4 R3 edit (spec 7.3): the Respect reason starts with "Needs <tier> (Respect N)", not the old "Needs respect N" */
      /^Needs vehicle level 2/.test(lvl.reason) && lvl.need === 'level' && rsp.need === 'respect' && /^Needs Manamba \(Respect 50\)/.test(rsp.reason) && csh.need === 'cash' && hub.need === 'hub' && rain.need === 'rain' &&
      lamp.need === 'headlights' && taxi.need === 'taxi' && impLow.need === 'respect' && impOk.need === 'impound' && ovlLvl.need === 'level' && ovlLvl.needRespect === 450 &&
      kit.reason === 'Needs Door speakers first' && kitHub.need === 'hub' && trips.need === 'trips' && vhub.need === undefined && /^Reach /.test(vhub.reason),
      { lvl, rsp, csh, hub, rain, lamp, taxi, impLow, impOk, ovlLvl, kit, kitHub, trips, vhub });
  }

  /* ---------- Must-Pass 6 (AC-8, AC-9): the old-save credit on a corpus of old saves ---------- */
  {
    const allRoutes = (n) => Object.fromEntries(ROUTES.map((r) => [r, t(1, n)]));
    const CORPUS = {
      'phase 4 (no respect key, Taxi with Nitro boost 1)': { cash: 4321, sel: { route: 'h1b', vehicle: 'car' }, vehicles: { tuk: { dist: 900 }, car: { dist: 300, up: { nitro: 1, horn: 1 } } },
        routes: { h1a: t(1, 5), h1b: t(1, 2) }, stats: { runs: 9, trips: 7 } },
      'spec example, 40 trips': { cash: 100, vehicles: { tuk: { dist: 5000 }, car: { dist: 20000, up: { nitro: 4, sound: 3 } }, mpv: { dist: 2000, looks: ['sndS', 'sndM'], fit: { deck: 'sndM' } } },
        routes: { h1a: t(1, 12), h1b: t(1, 8), x12: t(1, 4), h2a: t(1, 10), h2b: t(1, 6) }, respect: { dent: 6 }, stats: { runs: 50, trips: 40 }, flags: { firstRain: 1, headlights: 1 } },
      'spec example, 20 trips': { cash: 900000, vehicles: { tuk: { dist: 5000 }, car: { dist: 20000, up: { nitro: 4, sound: 3 } }, mpv: { dist: 2000, looks: ['sndS', 'sndM'], fit: { deck: 'sndM' } } },
        routes: { h1a: t(1, 6), h1b: t(1, 4), x12: t(1, 2), h2a: t(1, 5), h2b: t(1, 3) }, respect: { dent: 6 }, stats: { runs: 25, trips: 20 }, flags: { firstRain: 1, headlights: 1 } },
      'phase 9 (overlap 2 on the MPV, tuk tuk Nitro boost 4, 3 trips on record)': { cash: 50, vehicles: { tuk: { dist: 20000, up: { nitro: 4 } }, car: { dist: 100 }, mpv: { dist: 9000, up: { ovl: 2, engine: 3 } } },
        routes: { h1a: t(1, 3), h1b: t(1, 3), x12: t(1, 1), h2a: t(1, 2) }, stats: { runs: 4, trips: 3 }, flags: { headlights: 1 } },
      'edited save (van with overlap 4 and nothing else)': { cash: 0, vehicles: { tuk: {}, van: { dist: 20000, up: { ovl: 4 } } }, routes: { h1a: t(1, 0) }, stats: { trips: 0 } },
      'dented to the cap, Sound system 2 on the tuk tuk': { cash: 10, vehicles: { tuk: { dist: 2000, up: { sound: 2 } } }, routes: { h1a: t(1, 2) }, respect: { dent: 60 }, stats: { trips: 2 }, flags: { rev84: 0 } },
      'phase 8, everything built owned, Melody horn, 300 trips': { cash: 77000, vehicles: { tuk: { dist: 20000, looks: ['sndS', 'trim1'] }, car: { dist: 20000, looks: ['sndS', 'sndM', 'hoot1', 'trim1'], up: { nitro: 4 } },
        mpv: { dist: 20000, looks: ['sndS', 'sndM', 'hoot1', 'trim1', 'trim2'], up: { extras: 1, lamps: 3 } }, van: { dist: 20000, looks: ['sndS', 'sndM', 'hoot1', 'hoot2', 'trim1', 'trim2'], fit: { hoot: 'hoot2' }, up: { extras: 1, seats: 3, susp: 2 } } },
        routes: allRoutes(40), respect: { dent: 2 }, stats: { runs: 350, trips: 300 }, flags: { firstRain: 1, headlights: 1 } },
      'day one (tuk tuk only, no trip)': { cash: 0, vehicles: { tuk: {} }, routes: { h1a: t(1, 0) } },
      'a huge trip counter': { cash: 0, vehicles: { tuk: {} }, routes: { h1a: t(1, 9) }, stats: { trips: 999999999 } }
    };
    const WANT = {     /* [play, carried, total], by hand from section 6 */
      'phase 4 (no respect key, Taxi with Nitro boost 1)': [14, 0, 104],                 /* core 90, need 50 (h1b) */
      'spec example, 40 trips': [80, 0, 309],                                              /* the worked example of section 6 */
      'spec example, 20 trips': [40, 25, 294],
      'phase 9 (overlap 2 on the MPV, tuk tuk Nitro boost 4, 3 trips on record)': [6, 239, 450],   /* core 205, need 450 */
      'edited save (van with overlap 4 and nothing else)': [0, 1070, 1200],               /* core 130, need 1,200 */
      'dented to the cap, Sound system 2 on the tuk tuk': [4, 16, 0],                    /* core 30, need 50; 50 - 60 reads 0 */
      'phase 8, everything built owned, Melody horn, 300 trips': [600, 0, 1068],          /* core 430, kits 40, dent 2 */
      'day one (tuk tuk only, no trip)': [0, 0, 30],
      'a huge trip counter': [1000000, 0, 1000030]
    };
    const bad = [], rows = [];
    for (const name of Object.keys(CORPUS)) {
      const src = CORPUS[name], a = fresh(src), x = a.P.respect(), s = a.P.get(), w = WANT[name];
      /* the highest gate of what the old save owns, from the spec tables above */
      let need = 0, core = 0;
      for (const vid of Object.keys(src.vehicles)) {
        const ve = src.vehicles[vid];
        need = Math.max(need, NEED[vid]); core += VEH_R[vid];
        for (const pid of Object.keys(ve.up || {})) {
          const g = pid === 'extras' ? [150, 450] : PART_GATES[pid];
          for (let i = 0; i < ve.up[pid]; i++) need = Math.max(need, g[i]);
        }
        for (const kid of ve.looks || []) need = Math.max(need, KIT_GATES[kid]);
      }
      for (const rid of Object.keys(src.routes)) if (src.routes[rid].lic === 1) { need = Math.max(need, NEED[rid]); core += ROUTE_R[rid]; }
      const trips = Math.min(500000, (src.stats || {}).trips || 0), dent = (src.respect || {}).dent || 0;
      const play = 2 * trips, carried = Math.max(0, need - (core + x.pimp + play));
      /* everything owned is still owned, fitted and usable */
      const kept = Object.keys(src.vehicles).every((vid) => {
        const ve = src.vehicles[vid], g = s.vehicles[vid];
        return !!g && Object.keys(ve.up || {}).every((k) => g.up[k] === ve.up[k] && a.P.loadout(vid).up[k] === ve.up[k]) && (ve.looks || []).every((k) => g.looks.indexOf(k) >= 0 && a.P.kitCard(vid, k).state === 'owned') &&
          Object.keys(ve.fit || {}).every((k) => g.fit[k] === ve.fit[k]) && a.P.vehicleCard(vid).state === 'owned';
      }) && Object.keys(src.routes).every((rid) => a.P.licensed(rid) === (src.routes[rid].lic === 1) && a.P.routeCard(rid).state === 'licensed') &&
        a.P.headlights() === ((src.flags || {}).headlights === 1) && a.P.canDrive('h1a', 'tuk').ok && s.cash === src.cash;
      const good = a.loadWrites === 0 && a.st.sets.length === 0 && x.core === core && x.play === play && x.carried === carried && x.dent === dent && s.flags.rev84 === 1 &&
        JSON.stringify(s.respect.by) === JSON.stringify(BY0) && x.total === Math.max(0, core + x.pimp + play + carried - dent) && core + x.pimp + play + carried >= need &&
        (carried === 0 || core + x.pimp + play + carried === need) && kept && s.stats.horns === 0 && s.stats.boosts === 0 && s.stats.cleared === 0 && s.stats.pulloffs === 0 &&
        w[0] === play && w[1] === carried && w[2] === x.total;
      /* once: the first real write stores the credit and the flag; a reload, and a later change to the trip counter, credit nothing more */
      const wr = a.P.setSetting('reducedFlash', true), st1 = saved(a.st);
      const again = reboot(a.st), y = again.P.respect();
      const edit = JSON.parse(a.st.data[KEY]); edit.stats.trips += 10;
      const later = reboot(mkStorage({ [KEY]: JSON.stringify(edit) })).P.respect();
      const once = wr.ok && a.st.count(KEY) === 1 && st1.flags.rev84 === 1 && st1.respect.play === play && st1.respect.carried === carried && st1.respect.dent === dent &&
        y.play === play && y.carried === carried && y.total === x.total && later.play === play && later.carried === carried;
      rows.push([name, play, carried, x.total]);
      if (!good || !once) bad.push({ name, good, once, kept, need, core, x, w });
    }
    check(G, 'AC-8 and AC-9: 9 old saves (phase 4, 5, 8 and 9 shapes, the two worked examples of section 6, an edited save, a save dented to the cap, a day-one save, a huge trip counter). On load nothing is written; play is 2 for each completed trip on record and nothing else (by action all zero, the four lifetime counters 0); carried is exactly what is missing to the highest owned gate, the dent ignored, and 0 when nothing is missing (no top-up); every vehicle, licence, part tier, kit, fitted kit and Headlights is still owned and usable; earned Respect covers the highest owned gate',
      bad.length === 0 && rows.length === 9, { bad: bad.slice(0, 2), rows });
    check(G, 'AC-8: the credit is given once. The first real write stores play, carried and flags.rev84 = 1 in that one write; a reload reads them back and a later change to the trip counter credits nothing more',
      bad.every((b) => b.once), bad.filter((b) => !b.once).map((b) => b.name));

    /* the other load paths: the backup, a save from a newer build (read-only), and a second tab */
    const OLD = CORPUS['spec example, 20 trips'], oldText = JSON.stringify(Object.assign({ v: 1, rev: 5 }, OLD));
    const bk = mkStorage({ [KEY]: '{not json', [KEY + '.bak']: oldText }), B = reboot(bk), bx = B.P.respect();
    const backupOk = B.P.status().loadedFrom === 'backup' && bk.sets.length === 0 && bx.play === 40 && bx.carried === 25 && bx.total === 294 && B.P.get().vehicles.car.up.nitro === 4;
    const nwText = JSON.stringify(Object.assign({}, OLD, { v: 2, rev: 5 })), nw = mkStorage({ [KEY]: nwText }), N = reboot(nw), nx = N.P.respect();
    const nb = N.P.setSetting('reducedFlash', true), nx2 = N.P.respect();
    const newerOk = N.P.status().readOnly === 'newer' && nx.play === 40 && nx.carried === 25 && nb.ok && nb.written === false && nw.sets.length === 0 && nw.data[KEY] === nwText && nx2.play === 40 && nx2.carried === 25 &&
      N.P.get().vehicles.car.up.nitro === 4;
    /* two tabs on the same old save: tab 1 writes the credit; tab 2, still on the old string, is refused as stale and
       writes nothing; reloaded, it reads the credit tab 1 stored and adds none */
    const shared = mkStorage({ [KEY]: oldText }), T1 = reboot(shared), T2 = reboot(shared);
    const w1 = T1.P.setSetting('reducedFlash', true), after1 = shared.data[KEY];
    const w2 = T2.P.setSetting('lowVolumeStyle', true), t2stale = T2.P.status().readOnly;
    const T3 = reboot(shared), tx = T3.P.respect();
    const tabsOk = w1.ok && !w2.ok && w2.reason === 'stale' && t2stale === 'stale' && shared.data[KEY] === after1 && shared.count(KEY) === 1 && tx.play === 40 && tx.carried === 25 && tx.total === 294 && saved(shared).flags.rev84 === 1;
    check(G, 'AC-8: the same credit on every load path and never twice. A corrupt save falls back to the old backup and is credited in memory (nothing written); a save from a newer build is credited in the read-only working copy and never written, also after a change; of two tabs on one old save the first write stores the credit, the second tab is refused as stale and writes nothing, and a reload reads the stored credit and adds none',
      backupOk && newerOk && tabsOk, { backupOk, newerOk, tabsOk, bx: bx.total, nx: nx.total, w2 });

    /* the next purchase is gated, an owned one is not touched */
    const ex = fresh(CORPUS['spec example, 20 trips']), sc = ex.P.partCard('car', 'sound'), sb = ex.P.buyPart('car', 'sound');
    const fixed = Object.assign({}, ex.P.get()); fixed.respect = Object.assign({}, fixed.respect, { dent: 0 });
    const ex2 = fresh(fixed), sc2 = ex2.P.partCard('car', 'sound');
    const p9 = fresh(CORPUS['phase 9 (overlap 2 on the MPV, tuk tuk Nitro boost 4, 3 trips on record)']), o3 = p9.P.partCard('mpv', 'ovl'), nt = p9.P.partCard('tuk', 'nitro');
    check(G, 'AC-8 and AC-10 (revision 8.4 R3 wording, spec 7.3): after the credit a gate applies to the next purchase only. The 20-trip example (294 with its dent of 6) keeps Nitro boost 4 and Sound system 3 on the Taxi and sees Sound system 4 locked "Needs Pilot (Respect 300). You have 294, 6 to go." (the buy refused, no write); with the dent repaired it is on sale. The phase 9 save reads exactly 450: overlap 2 and the tuk tuk Nitro boost 4 stay, overlap 3 reads "Needs Mnoma (Respect 800). You have 450, 350 to go."',
      /* revision 8.4 R3 edit (spec 7.3): the Respect reason now names the tier and the points to go */
      ex.P.respect().total === 294 && ex.P.get().vehicles.car.up.nitro === 4 && sc.state === 'locked' && sc.reason === 'Needs Pilot (Respect 300). You have 294, 6 to go.' && sc.toGo === 6 && sc.rank === 'Pilot' && !sb.ok && ex.st.sets.length === 0 &&
      ex2.P.respect().total === 300 && sc2.buyable === true && p9.P.respect().total === 450 && p9.P.get().vehicles.mpv.up.ovl === 2 && o3.reason === 'Needs Mnoma (Respect 800). You have 450, 350 to go.' && o3.rank === 'Mnoma' && nt.state === 'top',
      { sc, sc2, o3, nt });
  }

  /* ---------- a new Career, the stored fields, and what a bad value becomes ---------- */
  {
    const n = fresh(undefined), d = n.P.get(), x = n.P.respect();
    const b = n.P.bankRun({ route: 'h1a', vehicle: 'tuk', endReason: 'terminus', score: 100, dist: 450, seed: n.P.tripSeed('h1a'), offences: [] }), st1 = saved(n.st);
    const junk = fresh({ vehicles: { tuk: {} }, routes: { h1a: t(1, 4) }, stats: { trips: 4, horns: -5, boosts: 'x', cleared: 7.9, pulloffs: 3 },
      respect: { dent: 999, play: 5e9, carried: 99999, by: { trip: -1, loads: 2.7, hoot: 'a', boost: null, cleared: 4, dodge: 1e12, extra: 9 }, spent: 50, coins: 3 }, flags: { rev84: 1 } }).P.get();
    const neg = fresh({ vehicles: { tuk: {} }, routes: { h1a: t(1, 4) }, stats: { trips: 4 }, respect: { play: -3, carried: 'x' }, flags: { rev84: true } }).P.get();
    check(G, 'a new Career has no credit (30 Respect, Mgeni, play 0, carried 0, flags.rev84 1) and loading writes nothing; its first banked trip is one write that stores the 8.4 fields; schema stays 1 and the respect record holds only dent, play, by and carried (no spend, no second currency)',
      n.loadWrites === 0 && d.v === 1 && n.P.SCHEMA_V === 1 && x.total === 30 && x.rank === 'Mgeni' && x.play === 0 && x.carried === 0 && d.flags.rev84 === 1 && Object.keys(d.respect).join() === 'dent,play,by,carried' &&
      JSON.stringify(d.respect.by) === JSON.stringify(BY0) && b.ok && n.st.count(KEY) === 1 && st1.flags.rev84 === 1 && Object.keys(st1.respect).join() === 'dent,play,by,carried' &&
      ['horns', 'boosts', 'cleared', 'pulloffs'].every((k) => st1.stats[k] === 0), { d: d.respect, x });
    check(G, 'a stored 8.4 save is clamped field by field: play to 1,000,000, carried to 2,000, the dent to 60, each by-action count to a whole number from 0, unknown keys dropped, a negative or non-number value to 0, and it is never credited again (4 trips on record, play stays as stored)',
      junk.respect.play === 1000000 && junk.respect.carried === 2000 && junk.respect.dent === 60 && JSON.stringify(junk.respect.by) === JSON.stringify({ trip: 0, loads: 2, hoot: 0, boost: 0, cleared: 4, dodge: 1000000, chain: 0 }) &&
      Object.keys(junk.respect).join() === 'dent,play,by,carried' && junk.stats.horns === 0 && junk.stats.boosts === 0 && junk.stats.cleared === 7 && junk.stats.pulloffs === 3 &&
      neg.respect.play === 0 && neg.respect.carried === 0 && neg.flags.rev84 === 1, { junk: junk.respect, neg: neg.respect });
  }

  /* ---------- Must-Pass 7 (AC-10): a dent delays, never removes ---------- */
  {
    const o = { vehicles: { tuk: { dist: 20000, up: { sound: 4, horn: 3 } }, car: { dist: 20000, up: { nitro: 4 } }, mpv: { dist: 20000, up: { ovl: 1 }, looks: ['sndS', 'sndM'], fit: { deck: 'sndM' } } },
      routes: { h1a: t(1, 9), h1b: t(1, 3), x12: t(1, 1), h2a: t(1, 3) }, play: 250 };
    const clean = fresh(s84(o)), dented = fresh(s84(Object.assign({}, o, { dent: 60 }))), s = dented.P.get();
    const eng = (a) => a.P.partCard('mpv', 'ovl');
    const kb = dented.P.equipKit('mpv', 'deck', 'sndS');
    check(G, 'AC-10 (revision 8.4 R3 wording, spec 7.3): a dent of 60 takes the meter from 460 to 400, so overlap 2 (450) is locked "Needs Msee wa Route (Respect 450). You have 400, 50 to go." where it was on sale, and removes nothing: Sound system 4, Horn charger 3, Nitro boost 4, overlap 1, both sound kits, the three vehicles and the four licences are all still owned, in the loadout, and the owned kit can still be equipped',
      /* revision 8.4 R3 edit (spec 7.3): the Respect reason now names the tier and the points to go */
      clean.P.respect().total === 460 && eng(clean).buyable === true && dented.P.respect().total === 400 && eng(dented).state === 'locked' && eng(dented).reason === 'Needs Msee wa Route (Respect 450). You have 400, 50 to go.' && dented.loadWrites === 0 &&
      s.vehicles.tuk.up.sound === 4 && s.vehicles.tuk.up.horn === 3 && s.vehicles.car.up.nitro === 4 && s.vehicles.mpv.up.ovl === 1 && s.vehicles.mpv.looks.join() === 'sndS,sndM' && dented.P.loadout('mpv').up.ovl === 1 &&
      ['tuk', 'car', 'mpv'].every((v) => dented.P.owns(v)) && ['h1a', 'h1b', 'x12', 'h2a'].every((r) => dented.P.licensed(r)) && dented.P.partCard('tuk', 'sound').state === 'top' && kb.ok, { c: clean.P.respect().total, d: dented.P.respect().total });
  }

  /* ---------- Must-Pass 8 (AC-13, AC-14, AC-16): nothing bought earns play or spends; permits and crew; option B ---------- */
  {
    const a = fresh(s84({ vehicles: { tuk: { dist: 20000 }, mpv: { dist: 20000 } }, routes: { h1a: t(1, 9), h1b: t(0, 0), x12: t(1, 1) }, play: 400, carried: 30, headlights: 0 }));
    const snap = () => JSON.stringify([a.P.get().respect.play, a.P.get().respect.carried, a.P.get().respect.by, a.P.get().respect.dent]);
    const r0 = snap(), totals = [a.P.respect().total], steps = [];
    const act = (name, res) => { steps.push([name, !!res.ok, snap() === r0]); totals.push(a.P.respect().total); };
    const t0 = a.P.respect().total;
    act('nitro', a.P.buyPart('mpv', 'nitro')); const tN = a.P.respect().total;
    act('ovl', a.P.buyPart('mpv', 'ovl')); const tO = a.P.respect().total;
    act('horn', a.P.buyPart('tuk', 'horn'));
    act('headlights', a.P.buyPart('tuk', 'headlights'));
    act('crew', a.P.buyCrew('makanga'));
    act('permit', a.P.buyPermit('H1'));
    act('kit', a.P.buyKit('tuk', 'sndS'));
    act('vehicle', a.P.buyVehicle('car'));
    act('licence', a.P.buyLicence('h1b'));
    const down = totals.some((v, i) => i > 0 && v < totals[i - 1]);
    check(G, 'AC-1 and AC-13: Respect is never spent. Buying a Nitro boost tier, an overlap tier, a part, Headlights, a crew skill, a stage permit, a kit, a vehicle and a licence each leaves play, carried, the by-action counts and the dent exactly as they were and never lowers the meter; a Nitro boost tier and an overlap tier add nothing to it',
      steps.length === 9 && steps.every((s) => s[1] && s[2]) && !down && tN === t0 && tO === t0, { steps, totals });

    const low = fresh(s84({ vehicles: { tuk: {} }, dent: 60, cash: 50000 })), pc = low.P.permitCard('H1'), pb = low.P.buyPermit('H1'), cb = low.P.buyCrew('rada');
    const gateKeys = Object.keys(D.HUBS).some((h) => 'needRespect' in D.HUBS[h]) || Object.keys(D.CREW).some((c) => 'needRespect' in D.CREW[c]);
    check(G, 'AC-16: stage permits and crew skills have no Respect gate: at a meter of 0 the Maragua stage permit and a crew skill are bought on cash, and neither table carries a Respect number',
      low.P.respect().total === 0 && pc.state === 'available' && pb.ok && cb.ok && !gateKeys, { pc });

    const base = { vehicles: { tuk: {}, van: { dist: 20000, looks: ['sndS', 'hoot1'], up: { seats: 1 } } }, routes: HUB_ROUTES.H3 };
    const p0 = fresh(s84(base)), p1 = fresh(s84(Object.assign({}, base, { play: 5000, carried: 2000 })));
    const bp = (x) => JSON.stringify(x.P.loadout('van').bp), cfg = (x) => JSON.stringify(D.runConfig('h3a', 'van', 7, null, x.P.loadout('van')));
    check(G, 'AC-14: play and carried never feed the fare term. With 7,000 more Respect from play and carried the option B factor of the van (seats 2% + kits 5 points x 0.05%), its run config and the trip bonus are identical; still four kanjo offences; Style stays 0',
      p1.P.respect().total - p0.P.respect().total === 7000 && bp(p0) === bp(p1) && JSON.parse(bp(p0)).term === 25 && JSON.parse(bp(p0)).total === 225 && cfg(p0) === cfg(p1) &&
      D.KANJO.ORDER.length === 4 && p1.P.get().vehicles.van.style === 0 && D.RESPECT.bpPerPoint === 5 && D.RESPECT.termCapBp === 400 && D.RESPECT.capBp === 600, { bp0: bp(p0), bp1: bp(p1) });
  }

  /* ---------- Must-Pass 9: nothing else moves; the test-mode slot ---------- */
  {
    const drift = Object.keys(FROZEN).filter((f) => sha(read(f)) !== FROZEN[f]);
    check(G, 'R1 goldens and untouched files: js/art.js, js/audio.js and tests/sim-golden.cjs keep their sha256 of commit b8e3df9; js/core.js and js/testmode.js are the Career store-namespace files (ad3439c, default-neutral). js/game.js and js/render.js were changed later on purpose by playtest fixes 1 to 3',
      drift.length === 0, drift);
    const net = ['js/data.js', 'js/progress.js'].filter((f) => /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|https?:\/\//.test(read(f)));
    check(G, 'no network and no spend path in the data and save layer: js/data.js and js/progress.js name no URL, fetch, XMLHttpRequest, beacon or socket', net.length === 0, net);

    /* test mode with a real old save in storage: the real keys are never written, and the real save gets no credit */
    const real = JSON.stringify({ v: 1, rev: 7, cash: 4321, vehicles: { tuk: { dist: 900 }, car: { dist: 300 } }, routes: { h1a: t(1, 5), h1b: t(1, 2) }, stats: { trips: 7 } });
    const oldTest = JSON.stringify({ v: 1, rev: 3, cash: 500000, vehicles: { tuk: {}, mpv: { dist: 20000, up: { ovl: 2 } } }, routes: { h1a: t(1, 2) }, stats: { trips: 2 } });
    const st = mkStorage({ [KEY]: real, [KEY + '.bak']: real, 'matatuRush.best': '777', [PREFIX + KEY]: oldTest });
    const loc = { search: '?testmode=1', pathname: '/index.html', hash: '' };
    const doc = { readyState: 'complete', body: { kids: [], appendChild(n) { this.kids.push(n); } }, getElementById: () => null, createElement: () => ({ setAttribute() {}, id: '', className: '', textContent: '' }), addEventListener() {} };
    const win = { location: loc, matchMedia: () => ({ matches: false }), history: { replaceState() {} }, localStorage: st.api, document: doc };
    win.window = win;
    const ctx = vm.createContext({ window: win, document: doc, console });
    for (const f of TM_FILES) vm.runInContext(read(f), ctx, { filename: f });
    win.MR.Progress.load();
    const ts = JSON.parse(st.data[PREFIX + KEY]), x = win.MR.Progress.respect();
    const realSets = st.sets.filter((k) => k.indexOf(PREFIX) !== 0);
    check(G, 'test mode (spec 11): a test-mode load with a real old save in storage writes only keys under the test prefix; the real save, its backup and the Classic best are byte for byte as they were (no credit, no flag); the older test-slot save keeps overlap 2 and gets its own credit in the test slot only',
      win.MR.testMode === true && realSets.length === 0 && st.data[KEY] === real && st.data[KEY + '.bak'] === real && st.data['matatuRush.best'] === '777' &&
      ts.flags.rev84 === 1 && ts.respect.play === 4 && ts.vehicles.mpv.up.ovl === 2 && x.play === 4 && x.core + x.pimp + x.play + x.carried >= 450, { realSets, respect: ts.respect, x: x.total });

    const hits = [];
    for (const f of ['js/data.js', 'js/progress.js', 'tests/respect1-node.cjs', 'EVAL-REV8-4.md']) {
      const p = path.join(ROOT, f);
      if (!fs.existsSync(p)) continue;
      const m = fs.readFileSync(p, 'utf8').match(DASHES);
      if (m) hits.push(f + ' x' + m.length);
    }
    check(G, 'no typographic en or em dashes and no curly quotes in the source, tests and notes R1 wrote or edited', hits.length === 0, hits);
  }
}

module.exports = { runChecks };
if (require.main === module) {
  const res = [];
  runChecks((g, n, ok, d) => { res.push({ g, n, ok, d }); console.log((ok ? '  PASS ' : '  FAIL ') + '[' + g + '] ' + n + (ok ? '' : '  -> ' + String(JSON.stringify(d)).slice(0, 3000))); });
  const bad = res.filter((r) => !r.ok);
  console.log('\n' + (res.length - bad.length) + '/' + res.length + ' revision 8.4 R1 Node checks passed');
  process.exit(bad.length ? 1 : 0);
}
