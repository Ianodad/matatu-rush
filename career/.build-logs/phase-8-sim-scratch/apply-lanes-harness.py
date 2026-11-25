# Revision 8.1 (Phase 8): port of the lane patches into sim/harness.cjs, the written rules only (the strict path):
# wait on the verge with no forced merge, the strict 1-lane boom rule, whole-window yield zones. No first-harness fallback.
# Usage: python3 apply-lanes-harness.py <sim dir>. Every patch is a no-op without cfg.LANEMAP (fidelity 42, 7, 5 unchanged).
import sys
p=sys.argv[1]+'/harness.cjs'; s=open(p).read()
def rep(a,b):
    global s
    assert s.count(a)==1,(a[:70],s.count(a)); s=s.replace(a,b)
rep("""  patchedSrc = patchedSrc.replace(from, () => to);
}
""","""  patchedSrc = patchedSrc.replace(from, () => to);
}

// ---- Revision 8.1 (REV8-1-LANES.md, the written rules of fix loop 1): a lane count that varies by distance.
// Every patch is a no-op when the lane functions are null (no cfg.LANEMAP): NL = C.LANES = 4 and every factor is 1, so the
// same RNG draws give the same rows as v1.0.0 (the fidelity check below still passes, and a 4-lane map equals no map).
// The strict path only: a 1-lane boom stands on 3 lanes only when the safe lane is the middle one; a vehicle left in the
// ending lane waits on the verge and is never placed into an occupied lane (see run()); yield zones are moved off every
// narrowing window over their whole interval (see run()). The build's js/game.js implements the same rules.
const LANE_PATCHES = [
  ['function shuffledLanes(except) {\\n      var a = [];\\n      for (var l = 0; l < C.LANES; l++)',
    'function shuffledLanes(except, nn) {\\n      var a = [];\\n      for (var l = 0; l < (nn || C.LANES); l++)', 1],
  ['g.safe = clamp(g.safe, 0, C.LANES - 1);',
    'var NL = C.NSP ? C.NSP(g.dist + S) : C.LANES; var KD = NL < 4 && C.DENS ? C.DENS(NL) : 1; var KA = NL < 4 && C.DENSA ? C.DENSA(NL) : 1; var KS = NL < 4 && C.STG ? C.STG(NL) : 1; if (C.PIN) { var pn = C.PIN(g.dist + S); if (pn >= 0) g.safe = pn; } g.safe = clamp(g.safe, 0, NL - 1);', 1],
  // the weight taken off hazards and stages goes to the empty row, so rows keep coming at the same rate
  ['none: 0.5,', 'none: Math.max(0, 0.5 + (1 - KD) * ((2.4 + 0.2 * L) * C.W_POT + (2.1 + 0.35 * L) * C.W_BODA) + (1 - KA) * (g.dist > 55 ? (1.4 + 0.25 * L) * C.W_ASK : 0) + (1 - KS) * (2.6 * C.W_STAGE + 1.3)),', 1],
  ['stage: 2.6 * C.W_STAGE,', 'stage: 2.6 * C.W_STAGE * KS,', 1],
  ['combo: 1.3,', 'combo: 1.3 * KS,', 1],
  ['pothole: (2.4 + 0.2 * L) * C.W_POT,', 'pothole: (2.4 + 0.2 * L) * C.W_POT * KD,', 1],
  ['boda: (2.1 + 0.35 * L) * C.W_BODA,', 'boda: (2.1 + 0.35 * L) * C.W_BODA * KD,', 1],
  ['askari: g.dist > 55 ? (1.4 + 0.25 * L) * C.W_ASK : 0,', 'askari: g.dist > 55 ? (1.4 + 0.25 * L) * C.W_ASK * KA : 0,', 1],
  ['var allowed = Math.max(0, 3 - aligningBodas());', 'var allowed = Math.max(0, NL - 1 - aligningBodas());', 1],
  // no checkpoint on 2 lanes or in a narrowing window (NL is 2 there); on 3 lanes a 2-lane boom needs room for two blockers and
  // a 1-lane boom stands only with the safe lane in the middle. Otherwise the row is a pothole row.
  ["if (type === 'askari' && allowed < 2) type = 'pothole';",
    "if (type === 'askari' && (NL < 3 || allowed < (NL < 4 ? (g.safe !== 1 ? 2 : 1) : 2))) type = 'pothole';", 1],
  ["if (type === 'boda' && liveBodas() >= 2 + Math.min(2, L)) type = 'pothole';",
    "if (type === 'boda' && liveBodas() >= (NL < 4 && C.BCAPK ? Math.max(1, Math.round((2 + Math.min(2, L)) * C.BCAPK(NL))) : 2 + Math.min(2, L))) type = 'pothole';", 1],
  ['cnt = Math.min(cnt, allowed, 3);', 'cnt = Math.min(cnt, allowed, NL - 1);', 1],
  ['lanes = shuffledLanes(g.safe);', 'lanes = shuffledLanes(g.safe, NL);', 2],
  ['lanes = shuffledLanes(-1);', 'lanes = shuffledLanes(-1, NL);', 1],
  ['        var opts = [];\\n        for (i = 0; i < C.LANES - 1; i++) if (i !== g.safe && i + 1 !== g.safe) opts.push(i);\\n        var l0 = opts[Math.floor(r() * opts.length)];\\n        blocked[l0] = blocked[l0 + 1] = true;\\n        add({ type: \\'askari\\', lane: l0, span: 2, d: S });\\n        if (L >= 2 && allowed >= 3 && r() < 0.35) {',
    '        var opts = [], sp = 2;\\n        for (i = 0; i < NL - 1; i++) if (i !== g.safe && i + 1 !== g.safe) opts.push(i);\\n        if (!opts.length) { sp = 1; for (i = 0; i < NL; i += NL - 1) if (i !== g.safe) opts.push(i); }\\n        var l0 = opts[Math.floor(r() * opts.length)];\\n        blocked[l0] = true; if (sp === 2) blocked[l0 + 1] = true;\\n        add({ type: \\'askari\\', lane: l0, span: sp, d: S });\\n        if (C.BOOMS) { C.BOOMS[sp]++; if (sp === 1 && g.safe !== 1) C.BOOMS.e++; }\\n        if (L >= 2 && allowed >= sp + 1 && r() < 0.35) {', 1],
  ['for (i = 0; i < C.LANES; i++) if (!blocked[i]) free.push(i);', 'for (i = 0; i < NL; i++) if (!blocked[i]) free.push(i);', 1],
  // cyclists keep left on 2 and 3 lanes
  ['ln = ln < 1.5 ? 0 : C.LANES - 1;', 'ln = NL < 4 ? 0 : (ln < 1.5 ? 0 : C.LANES - 1);', 1],
  ["if (type === 'stage' || type === 'combo' || ((type === 'pothole' || type === 'askari') && r() < 0.22)) {",
    "if (C.ROWCHK) C.ROWCHK(blocked, NL, g.safe, type);\\n      if (type === 'stage' || type === 'combo' || ((type === 'pothole' || type === 'askari') && r() < 0.22)) {", 1],
  ['if (tl < 0 || tl >= C.LANES) continue;', 'if (tl < 0 || tl >= (C.NSP ? C.NSP(g.dist + e.d) : C.LANES)) continue;', 1],
  ['if (t2 >= 0 && t2 < C.LANES &&', 'if (t2 >= 0 && t2 < (C.NSP ? C.NSP(g.dist + e.d) : C.LANES) &&', 1],
  // traffic in a closing lane merges under the existing fairness rule, or pulls off onto the verge at the lane end
  ['      if (e.signal) {\\n        e.signalT -= dt;',
    '      if (C.NAT && !e.signal && e.x === e.lane && e.lane >= C.NSP(g.dist + e.d)) { var tl2 = e.lane - 1; if (!(tl2 === g.lane && e.d < 3.2 && e.d > -1.5) && !bodaNear(tl2, e, 1.8) && !staticAhead(tl2, e.d, 4.2)) { e.signal = -1; e.signalT = 0.4; } else if (e.lane >= C.NAT(g.dist + e.d + 1)) { e.gone = true; e.x = 9; if (C.PULLOFF) C.PULLOFF(); } }\\n      if (e.signal) {\\n        e.signalT -= dt;', 1],
  // a rider never completes a lane change into a lane that is ending (it may have reached the sign while it signalled)
  ['var unfair = (to === g.lane && e.d < 3.2 && e.d > -1.5);', 'var unfair = (to === g.lane && e.d < 3.2 && e.d > -1.5) || (!!C.NSP && to >= C.NSP(g.dist + e.d));', 1],
  // the autopilot sees a closing lane as a threat that arrives at the start of its taper
  ['for (l = 0; l < C.LANES; l++) {\\n        T[l] = laneThreat(l);',
    'for (l = 0; l < C.LANES; l++) {\\n        T[l] = laneThreat(l); if (C.ENDS) { var ea = C.ENDS(g.dist, l); if (ea >= 0) T[l] = Math.min(T[l], ea / Math.max(0.5, g.speed)); }', 1]
];
for (const [from, to, want] of LANE_PATCHES) {
  const n = patchedSrc.split(from).length - 1;
  if (n !== want) throw new Error('lane patch target found ' + n + ' times (expected ' + want + '): ' + from.slice(0, 80));
  patchedSrc = patchedSrc.split(from).join(to);
}
const LANE_FNS = ['NSP', 'PIN', 'ENDS', 'NAT', 'ROWCHK', 'DENS', 'DENSA', 'STG', 'BCAPK', 'BOOMS', 'PULLOFF'];

// lane map: { B: base lanes (2, 3 or 4), narrows: [[p, q], ...], warn, taper, runoff, dens: { hazard, stage, traffic } (each
// { l2, l3 }), askBoost }. p is the taper start and q the widening. Physical lanes are B - 1 from p + taper to q. The ending
// lane (index B - 1, the right-hand edge) gets nothing new from the warning sign (p - warn) on, and the merge lane (B - 2) is
// pinned as the safe lane from p - warn to p + taper + runoff.
function laneFns(LM) {
  const B = LM.B, N = LM.narrows || [], W = LM.warn, T = LM.taper, RO = LM.runoff;
  const inAny = (pos, f) => N.some(([p, q]) => f(p, q, pos));
  return {
    B,
    phys: pos => B - (inAny(pos, (p, q, x) => x >= p + T && x < q) ? 1 : 0),
    // a row places its potholes up to a quarter unit either side of its own distance and a second rider 1.3 units beyond it,
    // so the spawn and pin stretches reach 1.5 units past each end: nothing new stands in the ending lane anywhere from the
    // sign to the widening
    nsp: pos => B - (inAny(pos, (p, q, x) => x >= p - W - 1.5 && x < q + 1.5) ? 1 : 0),
    pin: pos => inAny(pos, (p, q, x) => x >= p - W - 1.5 && x < p + T + RO + 0.5) ? B - 2 : -1,
    ends: (dist, l) => { if (l < B - 1) return -1; for (const [p] of N) if (dist >= p - W && dist < p + T) return Math.max(0, p - dist); return -1; },
    window: pos => inAny(pos, (p, q, x) => x >= p - W && x < p + T + RO),
    inNarrowing: pos => inAny(pos, (p, q, x) => x >= p - W && x < q)
  };
}
""")
rep("""  for (const k in cfg) C[k] = cfg[k];
  // One inspection roll""","""  for (const k in cfg) C[k] = cfg[k];
  // Revision 8.1: install the lane functions for this run (all null without cfg.LANEMAP, which is v1.0.0)
  for (const k of LANE_FNS) C[k] = null;
  C.LANES = BASE_CONST.LANES;
  const LM = cfg.LANEMAP || null, LF = LM ? laneFns(LM) : null;
  const LS = { rows: 0, rowBad: 0, safeBad: 0, booms: { 1: 0, 2: 0, e: 0 }, pulloffs: 0, autoMerge: 0, holds: 0, holdSteps: 0, holdAtWiden: 0, holdMax: 0, holdHits: 0, comboHeld: 0,
    zoneShift: 0, zoneOverlap: 0, zoneLost: 0, windowHits: 0, closedSteps: 0, steps: 0 };
  if (LF) {
    C.NSP = LF.nsp; C.PIN = LF.pin; C.ENDS = LF.ends; C.NAT = LF.phys; C.BOOMS = LS.booms; C.PULLOFF = () => { LS.pulloffs++; };
    C.ROWCHK = (blocked, nl, safe, type) => { LS.rows++; let n = 0; for (let i = 0; i < nl; i++) if (blocked[i]) n++; if (type !== 'repair' && n >= nl) LS.rowBad++; if (type !== 'repair' && blocked[safe]) LS.safeBad++; };
    const dn = LM.dens, f = t => n => n === 3 ? t.l3 : n === 2 ? t.l2 : 1;
    C.DENS = f(dn.hazard); C.STG = f(dn.stage); C.BCAPK = f(dn.traffic);
    C.DENSA = n => n === 3 ? LM.askBoost : 1;   // 3-lane rows: 1 / (share of the trip where a checkpoint may stand) x 1.15
    C.LANES = LF.phys(0);
  }
  // One inspection roll""")
rep("""  if (cfg.COOL && tripLen) zones.push""","""  // Revision 8.1 (4.2 rule 5): a zone's whole interval [at, at + ext] must not overlap any narrowing window [sign, widening].
  // ext is a safe upper bound: secs x the wet-weather zone multiplier x slow x top pace x the strongest nitro (1.65). A zone
  // that overlaps moves to 2 units past that widening, and the check repeats against the next narrowing. No random draw.
  if (LF) {
    const SG = cfg.SURF || [], wz = Math.max(1, ...SG.map(s => s.wetZone || 1)), spk = Math.max(1, ...SG.map(s => s.speed || 1));
    const NW = LM.narrows, W0 = LM.warn;
    for (const z of zones) {
      const ext = z.secs * wz * z.slow * cfg.MAX_SPEED * spk * 1.65;
      for (let it = 0, moved = true; moved && it < 40; it++) { moved = false; for (const [p, q] of NW) if (z.at < q && z.at + ext > p - W0) { z.at = q + 2; moved = true; LS.zoneShift++; } }
      for (const [p, q] of NW) if (z.at < q && z.at + ext > p - W0) LS.zoneOverlap++;
      if (z.at >= tripLen) LS.zoneLost++;
    }
  }
  if (cfg.COOL && tripLen) zones.push""")
rep("""  let potHits = 0, rutUntil = 0,""","""  let holdFrom = null, ease = false;
  let potHits = 0, rutUntil = 0,""")
rep("""      const k = s.speed * slow * zk * st.pace;   // scales the whole pace curve: start, ramp and cap""",
    """      const k = s.speed * slow * zk * st.pace * (ease ? 0.5 : 1);   // scales the whole pace curve: start, ramp and cap (half pace while held on the verge)""")
rep("""  while (g.mode === 'running' && g.time < maxT) {
    if (SURF) {""","""  while (g.mode === 'running' && g.time < maxT) {
    if (LF) {
      const np = LF.phys(g.dist); C.LANES = np; LS.steps++; ease = false;
      if (g.lane >= np) {
        // Still in the ending lane after the taper: the vehicle is on the hatched verge. It is moved into the merge lane at the
        // first step the merge lane is clear alongside and just ahead (anything static or moving, not yet hit, with 1 unit to
        // spare ahead plus one second of closing distance, and room behind for traffic that is closing; a rider moving into the
        // merge lane or signalling for it counts as in it). It is NEVER placed
        // into an occupied lane: past the run-off
        // it stays on the verge at half pace, however long that takes. There is no forced-merge fallback.
        const ml = np - 1, geo = g.geom;
        const busy = g.ents.some(e => (e.type === 'boda' || e.type === 'pothole' || e.type === 'askari') && !e.hit && !e.crashed && !e.scatter && !e.gone &&
          ((e.type === 'boda' && (e.lane === ml || (e.signal && e.lane + e.signal === ml))) || Math.abs(geo.entX(e) - ml) < geo.halfW(e) + C.P_HALF_W) &&
          e.d > -((geo.lenOf(e) + C.P_LEN) / 2 + 0.3 + Math.max(0, (e.type === 'boda' ? e.v : 0) - g.speed) * 0.8) &&
          e.d < (geo.lenOf(e) + C.P_LEN) / 2 + 1.3 + Math.max(0, g.speed - (e.type === 'boda' ? e.v : 0)) * 1.0);
        if (!busy) { LS.autoMerge++; g.lane = ml; if (holdFrom != null) { LS.holdMax = Math.max(LS.holdMax, g.dist - holdFrom); holdFrom = null; } }
        else if (!LF.window(g.dist)) { if (holdFrom == null) { holdFrom = g.dist; LS.holds++; } LS.holdSteps++; ease = true; }
        // still on the verge after that decision: the wait costs no combo, so the combo timer does not run on this step
        // (the step below takes one step off it; put it back first)
        if (g.lane >= np && g.combo > 0) { g.comboTimer += C.STEP; LS.comboHeld++; }
      } else if (holdFrom != null) {   // the widening came while still held (the verge is the reopened lane), or the driver merged on its own
        if (np === LF.B) LS.holdAtWiden++; LS.holdMax = Math.max(LS.holdMax, g.dist - holdFrom); holdFrom = null;
      }
      // open-lane measure: is every physical lane covered just ahead of the player (static or moving, not yet hit)?
      const geo2 = g.geom; let covered = 0;
      for (let l = 0; l < np; l++) {
        if (g.ents.some(e => (e.type === 'pothole' || e.type === 'askari' || e.type === 'boda') && !e.hit && !e.gone && !e.scatter && !e.crashed &&
          e.d > 0 && e.d < 3 && Math.abs(geo2.entX(e) - l) < geo2.halfW(e) + C.P_HALF_W - 0.08)) covered++;
      }
      if (covered >= np) LS.closedSteps++;
    }
    if (SURF) {""")
rep("""    g.step();
    if (g.caught) break;""","""    const hitsBefore = LF ? g.stats.hits.pothole + g.stats.hits.boda + g.stats.hits.askari : 0;
    g.step();
    if (LF && g.stats.hits.pothole + g.stats.hits.boda + g.stats.hits.askari > hitsBefore) { if (LF.inNarrowing(g.dist)) LS.windowHits++; if (ease) LS.holdHits++; }
    if (g.caught) break;""")
rep("""pickups: g.stats.pickups, bestCombo: g.stats.bestCombo, hits: h.pothole + h.boda + h.askari, horns: g.stats.horns };""",
    """pickups: g.stats.pickups, bestCombo: g.stats.bestCombo, hits: h.pothole + h.boda + h.askari, horns: g.stats.horns, lanes: LF ? LS : null, hitAsk: h.askari };""")
rep("module.exports = { roll,","module.exports = { laneFns, LANE_PATCH_COUNT: LANE_PATCHES.length, roll,")
open(p,'w').write(s)
print('harness patched')
