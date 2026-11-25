# Revision 8.1 (Phase 8): the lane tags in sim/design.cjs and the lane run in sim/econ-sim.cjs.
# Usage: python3 apply-lanes-sim-patch.py <sim dir>. sim/harness.cjs is patched by apply-lanes-harness.py (already applied
# in the plan folder). This script was NOT applied to /workspace/matatu-rush-plan/sim: the Phase 8 launch message forbids
# touching sim/design.cjs, sim/econ-sim.cjs and sim/out. It was applied to a scratch copy only.
import sys
base=sys.argv[1]
def patch(p, reps):
    s=open(p).read()
    for a,b in reps:
        assert s.count(a)==1,(a[:60],s.count(a)); s=s.replace(a,b)
    open(p,'w').write(s)

patch(base+'/design.cjs', [
("""const COUNTRY_ROUTES = ['h5b', 'h6b', 'h8b'];""","""const COUNTRY_ROUTES = ['h5b', 'h6b', 'h8b'];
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
}"""),
("""  };
  return c;
}
function maxUp(v)""","""  };
  // revision 8.1: opts.lanes adds the lane map on a route with lane tags (the official conditions set it; the replays of the
  // older revisions never do, so they run on four lanes exactly as before)
  if (opts.lanes) { const lm = laneMap(r, c); if (lm) c.LANEMAP = lm; }
  return c;
}
function maxUp(v)"""),
("module.exports = { HEADLIGHTS, GARAGE, ","module.exports = { LANES, laneMap, HEADLIGHTS, GARAGE, "),
])

patch(base+'/econ-sim.cjs', [
# static checks: the 1-lane boom and the lane tags
("""    check(0.96 + v.halfW - 0.08 < 1.5, v.id + ' too wide for a kanjo boom in the next lanes');
  }""","""    check(0.96 + v.halfW - 0.08 < 1.5, v.id + ' too wide for a kanjo boom in the next lanes');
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
  check(['h5b', 'h6b', 'h8b'].every(id => !D.LANES.tags[id]), 'a country tarmac run is narrowed (8.1 Q1 keeps them at 4 lanes)');"""),
("""      rain, oldTraffic: !!mode.oldTraffic,""","""      lanes: !!mode.lanes, rain, oldTraffic: !!mode.oldTraffic,"""),
("""    if (offs.length) st.kanjo.offenceRuns++;""","""    if (offs.length) st.kanjo.offenceRuns++;
    if (offs.length && D.areaOf(r) === 'rural') { st.kanjo.ruralOffenceRuns = (st.kanjo.ruralOffenceRuns || 0) + 1; if (o.caught) st.kanjo.ruralCaught = (st.kanjo.ruralCaught || 0) + 1; }
    if (o.lanes) { const A = st.lanes || (st.lanes = { trips: 0, autoMerge: 0, holds: 0, holdAtWiden: 0, holdMax: 0, holdHits: 0, pulloffs: 0, zoneShift: 0, zoneOverlap: 0, zoneLost: 0, rows: 0, rowBad: 0, safeBad: 0, b1: 0, b2: 0, be: 0, windowHits: 0, closedSteps: 0, steps: 0 });
      const Lx = o.lanes; A.trips++; A.autoMerge += Lx.autoMerge; A.holds += Lx.holds; A.holdAtWiden += Lx.holdAtWiden; A.holdMax = Math.max(A.holdMax, Lx.holdMax); A.holdHits += Lx.holdHits; A.pulloffs += Lx.pulloffs;
      A.zoneShift += Lx.zoneShift; A.zoneOverlap += Lx.zoneOverlap; A.zoneLost += Lx.zoneLost; A.rows += Lx.rows; A.rowBad += Lx.rowBad; A.safeBad += Lx.safeBad; A.b1 += Lx.booms[1]; A.b2 += Lx.booms[2]; A.be += Lx.booms.e;
      A.windowHits += Lx.windowHits; A.closedSteps += Lx.closedSteps; A.steps += Lx.steps; }"""),
("""const OFFICIAL = { rain: true, night: true, wet: true, fog: true, heat: true, garage: true, headlights: true };""",
 """// Revision 8.1: the official conditions drive the rural routes on their lane tags (3 lanes with 2-lane pinches).
const OFFICIAL = { rain: true, night: true, wet: true, fog: true, heat: true, garage: true, headlights: true, lanes: true };"""),
("""// ---------- 3b. what each revision 5 change costs""","""// ---- revision 8.1: rural lanes ----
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

// ---------- 3b. what each revision 5 change costs"""),
("""  generated: new Date().toISOString(), headlightCheck, quick: QUICK,""","""  generated: new Date().toISOString(), headlightCheck, laneCheck, quick: QUICK,"""),
])
print('design and econ-sim patched')
