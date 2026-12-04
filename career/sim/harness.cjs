// Matatu Rush progression plan: simulation harness (PLAN ONLY, read-only against the game).
// Loads the game's js/core.js and js/game.js into a Node vm. It never writes to the game folder.
// To model vehicles and routes that do not exist yet, it applies IN-MEMORY text patches to a copy of
// game.js so that a handful of hardcoded numbers become config values. Every patch asserts that its
// target text exists exactly once, so this fails loudly if game.js changes.
// WORKTREE COPY (rev 8.4 fixes 1 to 3, round 4, AC-17). Only this file differs from the plan sim (see README-WORKTREE.md).
// The game dir is MR_GAME_DIR, else a --game-dir=PATH argument, else this Career build (the parent folder of sim/). The plan default was the v1.0.0 game.
// A v1.0.0 game.js takes the original path below unchanged. A revision 8 game.js (it has MR.buildRunConfig) takes the
// REV8 path: the v1 text patches have no targets there (rev 8 has those rules natively, driven by a frozen run config
// g.cfg), so REV8_PATCHES below point the run config at a live view of this harness's MR.CONST values instead, and the
// harness keeps its own per-step control (pace, reveal, surface, ruts, VRU hold, yield zones). Lanes and overlap run on
// rev 8's native code, fed the harness's lane map and overlap table. Every target is asserted to exist exactly as often
// as expected. Nothing is ever written to the game folder.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const argDir = (process.argv.find(a => a.startsWith('--game-dir=')) || '').slice('--game-dir='.length);
const GAME = process.env.MR_GAME_DIR || argDir || path.join(__dirname, '..');
const GAME_FROM = process.env.MR_GAME_DIR ? 'MR_GAME_DIR' : argDir ? '--game-dir' : 'default';
// unpatched v1.0.0 for the fidelity check of a rev 8 build (T1: patched rev 8 with DEFAULTS vs unpatched v1.0.0)
// optional: MR_V1_DIR, else sim/v1 if present. When no v1.0.0 tree is found, the v1 comparison in fidelity8 is skipped (same: null).
const V1_DIR = process.env.MR_V1_DIR || path.join(__dirname, 'v1');

const DSN = require('./design.cjs'), NPC = DSN.NPC;
const PATCHES = [
  ['Math.min(g.combo, 9)', 'Math.min(g.combo, C.COMBO_CAP)'],
  ['g.nitro = C.NITRO_TIME;', 'g.nitro = C.NITRO_ON ? C.NITRO_TIME : 0;'],
  ['(g.nitro > 0 ? 1.65 : 1)', '(g.nitro > 0 ? C.NITRO_MULT : 1)'],
  ['g.horn + 0.34', 'g.horn + C.HORN_FILL'],
  ['dt * 0.025', 'dt * C.HORN_PASSIVE'],
  ['g.invuln = 1.5;', 'g.invuln = C.GRACE;'],
  ['stage: 2.6,', 'stage: 2.6 * C.W_STAGE,'],
  ['pothole: 2.4 + 0.2 * L,', 'pothole: (2.4 + 0.2 * L) * C.W_POT,'],
  ['boda: 2.1 + 0.35 * L,', 'boda: (2.1 + 0.35 * L) * C.W_BODA,'],
  ['askari: g.dist > 55 ? 1.4 + 0.25 * L : 0,', 'askari: g.dist > 55 ? (1.4 + 0.25 * L) * C.W_ASK : 0,'],
  ['var r = g.rng, L = g.level, S = C.SPAWN_D;', 'var r = g.rng, L = g.level + C.L_BIAS, S = C.SPAWN_D;'],
  ['g.score += 25;\n              if (g.nitro <= 0) g.horn = Math.min(1, g.horn + 0.06);',
    'g.score += C.NEAR_PAY;\n              if (g.nitro <= 0) g.horn = Math.min(1, g.horn + 0.06);'],
  ['e.d > -1 && e.d < 9)', 'e.d > -1 && e.d < C.HORN_RANGE)'],
  ['g.rng = MR.mulberry32(g.seed);', 'g.rng = MR.mulberry32(g.seed); g.rng2 = MR.mulberry32((g.seed ^ 0x9e3779b9) >>> 0); g.kanjoSeen = 0; g.caught = false; g.cycleHits = 0; g.carHits = 0;'],
  // kanjo inspection: every checkpoint that passes behind the player is counted. If an inspection is set for this
  // trip (C.CATCH_AT > 0, decided once per trip in run() below), the first checkpoint after that distance catches the crew.
  ['if (q.d < -5 || q.d > 30 || q.x < -4 || q.x > 8) g.ents.splice(k, 1);',
    'if (q.d < -5 || q.d > 30 || q.x < -4 || q.x > 8) { if (q.type === \'askari\' && q.d < -5) { g.kanjoSeen++; if (C.CATCH_AT > 0 && !g.caught && g.dist >= C.CATCH_AT) g.caught = true; } g.ents.splice(k, 1); }'],
  // optional fundi stop: at each segment boundary the next row is a repair pickup if the player is damaged
  ['if (lvl !== g.level) { g.level = lvl;', 'if (lvl !== g.level) { g.level = lvl; g.forceRepair = true;'],
  ['else {\n        type = pick({', 'else if (C.SEG_REPAIR && g.forceRepair && g.health < C.MAX_HEALTH) { g.forceRepair = false; type = \'repair\'; }\n      else {\n        type = pick({'],
  // revision 5 traffic: bicycles and private cars as two more kinds of the existing boda entity. With MIX_CYCLE and MIX_CAR
  // at 0 the same random draws give the same kinds and speeds as v1.0.0 (checked by the fidelity test).
  ["if (n < 9 || kr < 0.42) { kind = 'cruiser'; v = 2.4 + r() * 0.8; }",
    "if (C.MIX_CYCLE > 0 && kr >= 1 - C.MIX_CYCLE) { kind = 'cycle'; v = " + NPC.cycle.vMin + " + r() * " + NPC.cycle.vRange + "; ln = ln < 1.5 ? 0 : C.LANES - 1; }\n          else if (C.MIX_CAR > 0 && kr < C.MIX_CAR) { kind = 'car'; v = " + NPC.car.vMin + " + r() * " + NPC.car.vRange + "; }\n          else if ((kr = (kr - C.MIX_CAR) / (1 - C.MIX_CAR - C.MIX_CYCLE)), (n < 9 || kr < 0.42)) { kind = 'cruiser'; v = 2.4 + r() * 0.8; }"],
  ["return e.kind === 'loader' ? 0.25 : 0.2;", "return e.kind === 'car' ? " + NPC.car.halfW + " : e.kind === 'loader' ? 0.25 : " + NPC.cycle.halfW + ";"],
  ["if (e.type === 'boda') return 1.0;", "if (e.type === 'boda') return e.kind === 'car' ? " + NPC.car.len + " : 1.0;"],
  // the horn scatters bodas only: a cyclist or a car holds its line
  ["if (e.type === 'boda' && !e.crashed && !e.scatter && e.d > -1", "if (e.type === 'boda' && e.kind !== 'cycle' && e.kind !== 'car' && !e.crashed && !e.scatter && e.d > -1"],
  // nitro never smashes a cyclist or a car for pay: contact is an ordinary hit (a lost heart), never score
  ["if (g.nitro > 0) {\n              e.gone = true; e.hit = true;", "if (g.nitro > 0 && e.kind !== 'cycle' && e.kind !== 'car') {\n              e.gone = true; e.hit = true;"],
  // no near-miss pay for a close pass on a cyclist
  ["if (wasIn && g.sinceLane < 0.6 && g.nitro <= 0 &&", "if (wasIn && e.kind !== 'cycle' && g.sinceLane < 0.6 && g.nitro <= 0 &&"],
  ["if (e.type === 'boda') { e.crashed = true; e.vx = (e.x >= g.px ? 1 : -1) * 2.2; }",
    "if (e.kind === 'cycle') g.cycleHits++; if (e.kind === 'car') g.carHits++; if (e.type === 'boda') { e.crashed = true; e.vx = (e.x >= g.px ? 1 : -1) * 2.2; }"],
  // the autopilot was written for a game in which nitro clears everything. On a route with cyclists or private cars it is
  // told that nitro no longer does, so it keeps checking the next lane during nitro. Unchanged when both mixes are 0.
  ["if (g.nitro > 0 || T[nx] > 0.3 || T[nx] >= T[cur]) {", "if ((g.nitro > 0 && !(C.MIX_CAR > 0 || C.MIX_CYCLE > 0)) || T[nx] > 0.3 || T[nx] >= T[cur]) {"],
  // revision 6 visibility: at night and in fog the autopilot is not shown an object until it is inside the reveal distance.
  // REVEAL_U is for unlit objects (potholes, cyclists), REVEAL_L for lit ones (bodas, cars, checkpoints). The spawner is
  // untouched, so the open-lane guarantee is exactly the game's own. With both at SPAWN_D (the default) nothing changes.
  ["var cov = false;\n        if (e.type === 'pothole' || e.type === 'askari') cov = coversLane(e, l);",
    "var cov = false;\n        if ((C.REVEAL_U < C.SPAWN_D || C.REVEAL_L < C.SPAWN_D) && e.d > ((e.type === 'pothole' || e.kind === 'cycle') ? C.REVEAL_U : C.REVEAL_L)) continue;\n        if (e.type === 'pothole' || e.type === 'askari') cov = coversLane(e, l);"],
  // attention lapses: a weaker bot as a stand-in for less skilled players (uses its own RNG stream)
  ['g.apCool -= dt;\n      if (g.apCool > 0) return;',
    'g.apCool -= dt;\n      if (g.apCool > 0) return;\n      if (C.LAPSE > 0 && g.rng2() < C.LAPSE) { g.apCool = C.LAPSE_DUR; return; }']
];

// Values that reproduce v1.0.0 exactly when patched in.
const DEFAULTS = {
  COMBO_CAP: 9, NITRO_ON: true, NITRO_MULT: 1.65, HORN_FILL: 0.34, HORN_PASSIVE: 0.025, GRACE: 1.5,
  W_STAGE: 1, W_POT: 1, W_BODA: 1, W_ASK: 1, L_BIAS: 0, MIX_CYCLE: 0, MIX_CAR: 0, NEAR_PAY: 25, HORN_RANGE: 9, SEG_REPAIR: false, LAPSE: 0, LAPSE_DUR: 0.45, CATCH_AT: 0, REVEAL_U: 14, REVEAL_L: 14, OV: null
};

const coreSrc = fs.readFileSync(path.join(GAME, 'js/core.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(GAME, 'js/game.js'), 'utf8');
const sha256 = t => crypto.createHash('sha256').update(t).digest('hex');
const GAME_SHA = sha256(gameSrc), CORE_SHA = sha256(coreSrc);
const REV8 = gameSrc.includes('MR.buildRunConfig = function');
let patchedSrc = gameSrc;
if (!REV8) for (const [from, to] of PATCHES) {
  const n = patchedSrc.split(from).length - 1;
  if (n !== 1) throw new Error('patch target found ' + n + ' times (expected 1): ' + from);
  patchedSrc = patchedSrc.replace(from, () => to);
}

// ---- Revision 8.1 (REV8-1-LANES.md, the written rules of fix loop 1): a lane count that varies by distance.
// Every patch is a no-op when the lane functions are null (no cfg.LANEMAP): NL = C.LANES = 4 and every factor is 1, so the
// same RNG draws give the same rows as v1.0.0 (the fidelity check below still passes, and a 4-lane map equals no map).
// The strict path only: a 1-lane boom stands on 3 lanes only when the safe lane is the middle one; a vehicle left in the
// ending lane waits on the verge and is never placed into an occupied lane (see run()); yield zones are moved off every
// narrowing window over their whole interval (see run()). The build's js/game.js implements the same rules.
const LANE_PATCHES = [
  ['function shuffledLanes(except) {\n      var a = [];\n      for (var l = 0; l < C.LANES; l++)',
    'function shuffledLanes(except, nn) {\n      var a = [];\n      for (var l = 0; l < (nn || C.LANES); l++)', 1],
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
  ['        var opts = [];\n        for (i = 0; i < C.LANES - 1; i++) if (i !== g.safe && i + 1 !== g.safe) opts.push(i);\n        var l0 = opts[Math.floor(r() * opts.length)];\n        blocked[l0] = blocked[l0 + 1] = true;\n        add({ type: \'askari\', lane: l0, span: 2, d: S });\n        if (L >= 2 && allowed >= 3 && r() < 0.35) {',
    '        var opts = [], sp = 2;\n        for (i = 0; i < NL - 1; i++) if (i !== g.safe && i + 1 !== g.safe) opts.push(i);\n        if (!opts.length) { sp = 1; for (i = 0; i < NL; i += NL - 1) if (i !== g.safe) opts.push(i); }\n        var l0 = opts[Math.floor(r() * opts.length)];\n        blocked[l0] = true; if (sp === 2) blocked[l0 + 1] = true;\n        add({ type: \'askari\', lane: l0, span: sp, d: S });\n        if (C.BOOMS) { C.BOOMS[sp]++; if (sp === 1 && g.safe !== 1) C.BOOMS.e++; }\n        if (L >= 2 && allowed >= sp + 1 && r() < 0.35) {', 1],
  ['for (i = 0; i < C.LANES; i++) if (!blocked[i]) free.push(i);', 'for (i = 0; i < NL; i++) if (!blocked[i]) free.push(i);', 1],
  // cyclists keep left on 2 and 3 lanes
  ['ln = ln < 1.5 ? 0 : C.LANES - 1;', 'ln = NL < 4 ? 0 : (ln < 1.5 ? 0 : C.LANES - 1);', 1],
  ["if (type === 'stage' || type === 'combo' || ((type === 'pothole' || type === 'askari') && r() < 0.22)) {",
    "if (C.ROWCHK) C.ROWCHK(blocked, NL, g.safe, type);\n      if (type === 'stage' || type === 'combo' || ((type === 'pothole' || type === 'askari') && r() < 0.22)) {", 1],
  ['if (tl < 0 || tl >= C.LANES) continue;', 'if (tl < 0 || tl >= (C.NSP ? C.NSP(g.dist + e.d) : C.LANES)) continue;', 1],
  ['if (t2 >= 0 && t2 < C.LANES &&', 'if (t2 >= 0 && t2 < (C.NSP ? C.NSP(g.dist + e.d) : C.LANES) &&', 1],
  // traffic in a closing lane merges under the existing fairness rule, or pulls off onto the verge at the lane end
  ['      if (e.signal) {\n        e.signalT -= dt;',
    '      if (C.NAT && !e.signal && e.x === e.lane && e.lane >= C.NSP(g.dist + e.d)) { var tl2 = e.lane - 1; if (!(tl2 === g.lane && e.d < 3.2 && e.d > -1.5) && !bodaNear(tl2, e, 1.8) && !staticAhead(tl2, e.d, 4.2)) { e.signal = -1; e.signalT = 0.4; } else if (e.lane >= C.NAT(g.dist + e.d + 1)) { e.gone = true; e.x = 9; if (C.PULLOFF) C.PULLOFF(); } }\n      if (e.signal) {\n        e.signalT -= dt;', 1],
  // a rider never completes a lane change into a lane that is ending (it may have reached the sign while it signalled)
  ['var unfair = (to === g.lane && e.d < 3.2 && e.d > -1.5);', 'var unfair = (to === g.lane && e.d < 3.2 && e.d > -1.5) || (!!C.NSP && to >= C.NSP(g.dist + e.d));', 1],
  // the autopilot sees a closing lane as a threat that arrives at the start of its taper
  ['for (l = 0; l < C.LANES; l++) {\n        T[l] = laneThreat(l);',
    'for (l = 0; l < C.LANES; l++) {\n        T[l] = laneThreat(l); if (C.ENDS) { var ea = C.ENDS(g.dist, l); if (ea >= 0) T[l] = Math.min(T[l], ea / Math.max(0.5, g.speed)); }', 1]
];
if (!REV8) for (const [from, to, want] of LANE_PATCHES) {
  const n = patchedSrc.split(from).length - 1;
  if (n !== want) throw new Error('lane patch target found ' + n + ' times (expected ' + want + '): ' + from.slice(0, 80));
  patchedSrc = patchedSrc.split(from).join(to);
}
// ---- Revision 8.2 (REV8-2-NITRO-OVERLAP.md 4 to 8, the rules of fix loop 1): overlap, as the build's js/game.js does it.
// Lane O is a player state: the strip one lane right of the legal lanes. The controller below is the build's overlap state
// machine ported to the harness (the two end paths, target choice with per-tick revalidation, the extension, the emergency
// wait, the pocket hold, the deadline rows: a checkpoint in view, a yield zone's warning, a narrowing sign, a divided (h)
// segment, the terminus at 40 units). Every patch is a no-op while C.OV is null (the default and every replay), so the
// fidelity check and the saved runs are untouched. No g.rng draw is added.
const OV_PATCHES = [
  ['g.speed += (target - g.speed) * Math.min(1, dt * 5);', 'g.speed += (target - g.speed) * Math.min(1, dt * 5);\n      if (C.OV) C.OV.speed(g);', 1],
  ['g.px += clamp(g.lane - g.px, -mxm, mxm);', 'g.px += clamp((C.OV && C.OV.on() ? C.OV.tx() : g.lane) - g.px, -mxm, mxm);\n      if (C.OV) C.OV.afterMove(g);', 1],
  ['if (g.combo > 0) {\n        g.comboTimer -= dt;', 'if (g.combo > 0 && !(C.OV && C.OV.paused())) {\n        g.comboTimer -= dt;', 1],
  ['if (C.LAPSE > 0 && g.rng2() < C.LAPSE) { g.apCool = C.LAPSE_DUR; return; }', 'if (C.LAPSE > 0 && g.rng2() < C.LAPSE) { g.apCool = C.LAPSE_DUR; return; }\n      if (C.OV && C.OV.on()) return;', 1],
  ['var cur = g.lane;\n      if (g.nitro <= 0 && g.invuln <= 0 && T[cur] < 0.4) {', 'var cur = g.lane;\n      if (C.OV && C.OV.bot(g, T, cur)) { g.apCool = 0.2; return; }\n      if (g.nitro <= 0 && g.invuln <= 0 && T[cur] < 0.4) {', 1],
  ["        if (e.type === 'stage' || e.type === 'repair') {\n          if (!e.taken && Math.abs(g.px - e.lane) < 0.62",
    "        if (C.OV && C.OV.on()) { if (e.type !== 'stage' && e.type !== 'repair') { if (!e.hit && !e.gone && !e.scatter && !e.crashed && overlaps(e)) e.hit = true; if (e.d < -((lenOf(e) + C.P_LEN) / 2)) e.nm = true; } continue; }\n        if (e.type === 'stage' || e.type === 'repair') {\n          if (!e.taken && Math.abs(g.px - e.lane) < 0.62", 1]
];
if (!REV8) for (const [from, to, want] of OV_PATCHES) {
  const n = patchedSrc.split(from).length - 1;
  if (n !== want) throw new Error('overlap patch target found ' + n + ' times (expected ' + want + '): ' + from.slice(0, 80));
  patchedSrc = patchedSrc.split(from).join(to);
}

// ---- REV8 path (worktree round 4). Targets are rev 8 js/game.js text; each must be found exactly `want` times.
// C is MR.CONST (game.js:9), the same object the harness writes. C.HX is null outside a harness run, so with C.HX unset
// the patched game.js is the unpatched one.
const REV8_PATCHES = [
  // 1. the run config: during a harness run g.cfg is the live view of the harness constants (game.js:393). It is read
  //    at every use (K.startSpeed, K.weights.pothole, ...), so the per-step MR.CONST writes below reach the sim again.
  ['var K = g.cfg = (cfg && cfg !== DEFAULT_CFG) ? MR.buildRunConfig(cfg) : DEFAULT_CFG;',
    'var K = g.cfg = C.HX ? C.HX.live : ((cfg && cfg !== DEFAULT_CFG) ? MR.buildRunConfig(cfg) : DEFAULT_CFG);', 1],
  // 2. run conditions (game.js:983): the harness computes pace, reveal, lane rate and pothole weight itself each step
  //    (surface, rut, VRU hold, zones, night, fog: DSN.stack), as on v1. Rev 8 keeps only its verge half pace (g.easing).
  ['function updateConditions() {\n      var K = g.cfg, tbl = surfaceTable();',
    'function updateConditions() {\n      if (C.HX) { C.HX.cond(g); return; }\n      var K = g.cfg, tbl = surfaceTable();', 1],
  // 3. reveal (game.js:837): the harness rule of the v1 REVEAL patch (PATCHES REVEAL_U / REVEAL_L)
  ['function isRevealed(e) {\n      var lim', 'function isRevealed(e) {\n      if (C.HX) return C.HX.rev(e);\n      var lim', 1],
  // 4. the bot's lane reward (game.js:915): v1 has no reveal test there; the harness model keeps it that way
  ['if (e.d < 0.2 || e.d > 9 || e.lane !== l) continue;\n        if (!isRevealed(e)) continue;',
    'if (e.d < 0.2 || e.d > 9 || e.lane !== l) continue;\n        if (!C.HX && !isRevealed(e)) continue;', 1],
  // 5. overlap deadlines (game.js:1111): the yield zones are the harness's own (run() below), as in the makeOv mirror
  ['for (i = 0; i < g.zoneState.length; i++) {\n        var z = g.zoneState[i];\n        if (z.slow >= 1 || (z.t0 >= 0 && g.time >= z.t0 + z.secs)) continue;\n        if (g.dist >= z.at - OV_ZONE_WARN)',
    'for (var ZS = C.HX ? C.HX.zones : g.zoneState, i = 0; i < ZS.length; i++) {\n        var z = ZS[i];\n        if (z.slow >= 1 || (z.t0 >= 0 && g.time >= z.t0 + z.secs)) continue;\n        if (g.dist >= z.at - OV_ZONE_WARN)', 1],
  // 6. overlap refusal in a zone (game.js:1233), from the harness zones
  ["if (g.yielding || g.inZone || (dl && dl.reason === 'zone')) return 'Zone';",
    "if ((C.HX ? C.HX.inZone(g) : (g.yielding || g.inZone)) || (dl && dl.reason === 'zone')) return 'Zone';", 1],
  // 7. the bot's overlap press (game.js:949 to :951): zone test from the harness zones, and the boxed-in count the mirror kept
  ['T[cur] < 0.45 && !g.yielding) {', 'T[cur] < 0.45 && !(C.HX ? C.HX.inZone(g) : g.yielding)) {', 1],
  ["if (!obL && !obR && ovWhy() === '')", "if (!obL && !obR && (!C.HX || C.HX.boxed()) && ovWhy() === '')", 1],
  // 8. lane rule counters (the same C.ROWCHK and C.BOOMS hooks as LANE_PATCHES, at the same places in rev 8's spawner)
  ["if (type === 'stage' || type === 'combo' || ((type === 'pothole' || type === 'askari') && r() < 0.22)) {",
    "if (C.ROWCHK) C.ROWCHK(blocked, NL, g.safe, type);\n      if (type === 'stage' || type === 'combo' || ((type === 'pothole' || type === 'askari') && r() < 0.22)) {", 1],
  ["add({ type: 'askari', lane: l0, span: sp, d: S });",
    "add({ type: 'askari', lane: l0, span: sp, d: S });\n        if (C.BOOMS) { C.BOOMS[sp]++; if (sp === 1 && g.safe !== 1) C.BOOMS.e++; }", 1]
];
if (REV8) for (const [from, to, want] of REV8_PATCHES) {
  const n = patchedSrc.split(from).length - 1;
  if (n !== want) throw new Error('rev 8 patch target found ' + n + ' times (expected ' + want + '): ' + from.slice(0, 80));
  patchedSrc = patchedSrc.split(from).join(to);
}
// The live run config for one harness run on rev 8. Every value the v1 patches read from MR.CONST is a getter on C, so a
// per-step write (START_SPEED, MAX_SPEED, SPEED_RAMP, LANE_RATE, W_POT, REVEAL_U/L) applies on the next read, as on v1.
// Per-trip values: tripLen (rev 8 ends the trip and the overlap reads its terminus from it), the lane table, the lane
// densities and the overlap table, all taken from the harness cfg (LANEMAP, OVERLAP). Native rev 8 features the harness
// models itself are off here: zones [] (harness zones), surface null (harness surface), vruHold 0 (harness VRU hold).
function makeLive(C, o) {
  const L = {}, W = {};
  const get = (obj, k, f) => Object.defineProperty(obj, k, { get: f, enumerable: true });
  const map = { startSpeed: 'START_SPEED', maxSpeed: 'MAX_SPEED', speedRamp: 'SPEED_RAMP', laneRate: 'LANE_RATE', spawnD: 'SPAWN_D', zoneLen: 'ZONE_LEN',
    levelBias: 'L_BIAS', maxHealth: 'MAX_HEALTH', grace: 'GRACE', pHalfW: 'P_HALF_W', pLen: 'P_LEN', baseFare: 'BASE_FARE', nearPay: 'NEAR_PAY',
    askariFine: 'ASKARI_FINE', comboCap: 'COMBO_CAP', comboTime: 'COMBO_TIME', nitroOn: 'NITRO_ON', nitroTime: 'NITRO_TIME', nitroMult: 'NITRO_MULT',
    hornFill: 'HORN_FILL', hornPassive: 'HORN_PASSIVE', hornRange: 'HORN_RANGE', fundiStop: 'SEG_REPAIR', catchAt: 'CATCH_AT', mixCycle: 'MIX_CYCLE',
    mixCar: 'MIX_CAR', apLapse: 'LAPSE', apLapseDur: 'LAPSE_DUR', revealDay: 'SPAWN_D' };
  for (const k in map) get(L, k, () => C[map[k]]);
  get(W, 'stage', () => C.W_STAGE); get(W, 'pothole', () => C.W_POT); get(W, 'boda', () => C.W_BODA); get(W, 'askari', () => C.W_ASK);
  L.weights = W;
  Object.assign(L, { fareFactor: 1, tripLen: o.tripLen || 0, endReason: false, recordBest: false,
    npc: { cycle: Object.assign({}, NPC.cycle, { len: 1.0 }), car: Object.assign({}, NPC.car) },   // the v1 patch lengths: car NPC.car.len, every other boda 1.0
    vruHold: 0, vruHoldSpeed: 1, zones: [], surface: null, surfaceRain: null, rain: false, rutSpeed: 1,
    night: [0, 0], nightLoss: { pace: 0, reveal: 0 }, floors: { pace: 0.01, reveal: 0.01 },
    lanes: o.lanes || null, laneDensity: o.laneDensity || { hazard: { l2: 1, l3: 1 }, stage: { l2: 1, l3: 1 }, traffic: { l2: 1, l3: 1 }, askBoost: 1 },
    overlap: o.overlap || null });
  return L;
}
// the rev 8 overlap table from the harness cfg.OVERLAP, with the same defaults as makeOv (DSN.OVERLAP) and the blocked
// stretches derived as rev 8's ovTable does (game.js:285 to :292) and as makeOv does (harness makeOv, divided and narrow)
function ovTable8(ov, LM) {
  const OVD = DSN.OVERLAP, ZL = BASE_CONST.ZONE_LEN;
  const o = Object.assign({ warn: OVD.warn, grace: OVD.grace, merge: OVD.merge, look: OVD.look, ext: OVD.ext, spare: OVD.spare, ease: OVD.ease, hold: OVD.hold }, ov);
  o.divided = (ov.divided || []).slice();
  const bl = [];
  for (const s of o.divided) { const a = s * ZL; if (bl.length && bl[bl.length - 1][2] === 'divided' && bl[bl.length - 1][1] === a) bl[bl.length - 1][1] = a + ZL; else bl.push([a, a + ZL, 'divided']); }
  if (LM) for (const [p, q] of LM.narrows) bl.push([p - LM.warn, q, 'narrow']);
  bl.sort((a, b) => a[0] - b[0]);
  o.blocked = bl;
  return o;
}
// install the harness hooks for one rev 8 run (o: tripLen, LM, overlap, zones); returns the counters the hooks fill
function installHX(MR, o) {
  const C = MR.CONST, zones = o.zones || [], cnt = { boxed: 0 };
  const LM = o.LM || null;
  const lanes = LM ? { count: [LM.B], pinches: LM.narrows.map(x => x.slice()), warn: LM.warn, taper: LM.taper, runoff: LM.runoff } : null;
  const laneDensity = LM ? { hazard: Object.assign({}, LM.dens.hazard), stage: Object.assign({}, LM.dens.stage), traffic: Object.assign({}, LM.dens.traffic), askBoost: LM.askBoost } : null;
  const overlap = o.overlap ? ovTable8(o.overlap, LM) : null;
  const inZone = g => zones.some(z => z.slow < 1 && z.t0 >= 0 && g.time < z.t0 + z.secs);
  C.HX = {
    live: makeLive(C, { tripLen: o.tripLen, lanes, laneDensity, overlap }),
    zones, inZone,
    cond(g) { g.inZone = false; g.yielding = false; g.nightLevel = 0; g.revealU = C.REVEAL_U; g.revealL = C.REVEAL_L;
      g.pace = g.easing ? 0.5 : 1; g.laneRate = C.LANE_RATE; g.potK = 1; },
    rev(e) { return !((C.REVEAL_U < C.SPAWN_D || C.REVEAL_L < C.SPAWN_D) && e.d > ((e.type === 'pothole' || e.kind === 'cycle') ? C.REVEAL_U : C.REVEAL_L)); },
    boxed() { cnt.boxed++; return true; }
  };
  return cnt;
}
const OVD = DSN.OVERLAP;
// ov = { dur, charges, cool, divided: [segment indexes] }; x = { zones, tripLen, LF, LM }
function makeOv(ov, C, x) {
  const P = Object.assign({ warn: OVD.warn, grace: OVD.grace, merge: OVD.merge, look: OVD.look, ext: OVD.ext, spare: OVD.spare, ease: OVD.ease, hold: OVD.hold }, ov);
  const ZL = 150, SPAWN = BASE_CONST.SPAWN_D, STEP = BASE_CONST.STEP, LF = x.LF, LM = x.LM;
  const blocked = [];
  for (const s of (ov.divided || [])) { const a = s * ZL; if (blocked.length && blocked[blocked.length - 1][2] === 'divided' && blocked[blocked.length - 1][1] === a) blocked[blocked.length - 1][1] = a + ZL; else blocked.push([a, a + ZL, 'divided']); }
  if (LM) for (const [p, q] of LM.narrows) blocked.push([p - LM.warn, q, 'narrow']);
  blocked.sort((a, b) => a[0] - b[0]);
  const S = { phase: 'off', path: '', reason: '', charges: P.charges, coolUntil: 0, t: 0, O: 0, target: -1, tx: 0, extT: 0, holdT: 0, holdKind: '', holdV0: 0, easeT: P.ease, held: false, open: true, startAt: 0, graceEnd: -1, nitroGraceEnd: -1, nitroWas: 0 };
  const st = { bursts: 0, ends: { time: 0, kanjo: 0, zone: 0, divided: 0, narrow: 0, terminus: 0 }, retargets: 0, extensions: 0, usableMerges: 0, holds: 0, holdTime: 0, settled: 0,
    hitsAfterGrace: 0, nitroGraces: 0, nitroHitsAfterGrace: 0, unsettledRows: 0, minSpare: null, burstTime: 0, boxed: 0, holdMax: 0 };
  let g = null;
  const geo = () => g.geom;
  const legalN = () => LF ? LF.phys(g.dist) : BASE_CONST.LANES;
  const inWin = pos => { if (!LM) return false; for (const [p, q] of LM.narrows) if (pos >= p - LM.warn && pos < q) return true; return false; };
  const isVru = e => e.type === 'boda' && e.kind === 'cycle';
  const liveEnt = e => !(e.gone || e.crashed || e.scatter) && e.type !== 'stage' && e.type !== 'repair';
  const coversLane = (e, l) => e.type === 'askari' ? l >= e.lane && l < e.lane + e.span : e.lane === l;
  const ovCovers = (e, l) => e.type === 'boda' ? (Math.abs(e.x - l) < 0.75 || e.lane === l || (!!e.signal && e.lane + e.signal === l)) : coversLane(e, l);
  const pace = () => Math.max(g.speed, g.baseSpeed, 0.5);
  const on = () => S.phase !== 'off';
  function zoneLive(z) { return z.slow < 1 && !(z.t0 >= 0 && g.time >= z.t0 + z.secs); }
  function inZone() { return x.zones.some(z => z.slow < 1 && z.t0 >= 0 && g.time < z.t0 + z.secs); }
  function deadline() {
    let best = null; const take = (reason, row) => { if (!best || row < best.row) best = { reason, row }; };
    for (const e of g.ents) { if (e.type !== 'askari') continue; /* from the spawn row on (6.2), as the build */ const half = (geo().lenOf(e) + C.P_LEN) / 2; if (e.d > -half) take('kanjo', e.d - half); }
    for (const z of x.zones) if (zoneLive(z) && g.dist >= z.at - OVD.zoneWarn) take('zone', z.at - g.dist);
    for (const b of blocked) if (g.dist >= b[0] - P.merge && g.dist < b[1]) take(b[2], b[0] - g.dist);
    if (x.tripLen > 0 && g.dist >= x.tripLen - OVD.terminus) take('terminus', x.tripLen - g.dist);
    return best;
  }
  function barred(l) {
    if (l < 0 || l >= legalN()) return true;
    /* as the build: only the nearest checkpoint's boom bars lanes; a boom further on is a static blocker (a chicane never bars every lane) */
    let nb = null; for (const e of g.ents) if (e.type === 'askari' && e.d > -((geo().lenOf(e) + C.P_LEN) / 2) && (!nb || e.d < nb.d)) nb = e;
    if (nb && coversLane(nb, l)) return true;
    if (LM && l === LM.B - 1 && (inWin(g.dist) || (inWin(g.dist + P.merge) && (deadline() || {}).reason === 'narrow'))) return true;   /* as the build: never past the sign, never the pull-in target before it */
    return false;
  }
  function laneState(l) {
    if (barred(l)) return 0;
    const ahead = P.look * pace(), lo = Math.min(g.px, l), hi = Math.max(g.px, l); let open = true;
    for (const e of g.ents) {
      if (!liveEnt(e)) continue;
      const half = (geo().lenOf(e) + C.P_LEN) / 2, ev = e.type === 'boda' ? e.v : 0, back = half + 0.3 + Math.max(0, ev - g.speed) * 0.8;
      if (isVru(e)) {
        if (ovCovers(e, l) && e.d > -back && e.d < half + ahead) return 0;
        if (Math.abs(e.d) < half + 0.3 && e.x > lo - 0.75 && e.x < hi + 0.75) return 0;
        continue;
      }
      if (open && ovCovers(e, l) && e.d > -back && e.d < half + ahead) open = false;
    }
    return open ? 2 : 1;
  }
  function pick(need, dl) {
    const n = legalN(), T = dl ? dl.row / Math.max(g.speed, 1e-6) : Infinity; let best = -1, bestD = 1e9;
    for (let l = n - 1; l >= 0; l--) {
      const d = Math.abs(g.px - l);
      if (dl && !S.held && d / C.LANE_RATE > T - P.spare - 2 * STEP) continue;   // two steps of margin for the pace ramp
      if (laneState(l) < need) continue;
      if (d < bestD - 1e-9) { bestD = d; best = l; }
    }
    return best;
  }
  function why() {
    if (S.phase !== 'off') return 'On';
    if (S.charges <= 0) return 'Empty';
    if (g.time < S.coolUntil) return 'Cooling';
    const dl = deadline();
    if (dl && dl.reason === 'kanjo') return 'Kanjo';
    if (inZone() || (dl && dl.reason === 'zone')) return 'Zone';
    const reach = P.merge + pace() * (P.dur + 1);
    for (const b of blocked) {
      if (b[2] === 'divided' && g.dist < b[1] && g.dist + reach >= b[0]) return 'Divided';
      if (b[2] === 'narrow' && g.dist < b[1] && g.dist + P.merge >= b[0]) return 'Narrow';
    }
    if (x.tripLen > 0 && g.dist >= x.tripLen - OVD.terminus) return 'Stage';
    if (legalN() < 2) return 'Narrow';
    if (g.nitro > 0 || g.lane >= legalN()) return 'Wait';
    for (const e of g.ents) if (liveEnt(e) && isVru(e) && Math.abs(e.d) < (geo().lenOf(e) + C.P_LEN) / 2 + 0.3 && e.x > g.px - 0.75) return 'Wait';
    return '';
  }
  function start() {
    S.phase = 'out'; S.path = 'time'; S.reason = ''; S.t = P.dur; S.charges--;
    S.O = legalN(); S.target = -1; S.tx = S.O; S.extT = 0; S.holdT = 0; S.held = false; S.open = true; S.startAt = g.time;
    g.lane = S.O; st.bursts++;
  }
  function setTarget(l) { if (l !== S.target) { if (S.target >= 0 && l >= 0) st.retargets++; S.target = l; } }
  function glide(l, open) { setTarget(l); S.phase = 'glide'; S.tx = l; S.open = !!open; if (!open) st.usableMerges++; }
  function hold(kind, dl) {
    S.phase = 'hold'; S.holdKind = kind; S.holdT = 0; S.holdV0 = g.speed; S.tx = g.px;
    const T = dl ? dl.row / Math.max(g.speed, 1e-6) : Infinity; S.easeT = Math.max(STEP, Math.min(P.ease, 2 * (T - P.spare))); st.holds++;
  }
  function emWait(dl) {
    const o = pick(2, dl); if (o >= 0) { glide(o, true); return; }
    const u = pick(1, dl); if (u < 0) { hold('vru', dl); return; }
    const T = dl.row / Math.max(g.speed, 1e-6), slack = T - P.spare - Math.abs(g.px - u) / C.LANE_RATE;
    if (slack < 2 * STEP || T < 0.3 + P.ease) glide(u, false);
  }
  function emergency(dl) {
    const o = pick(2, dl); if (o >= 0) { glide(o, true); return; }
    if (pick(1, dl) >= 0) { S.phase = 'emwait'; S.tx = g.px; emWait(dl); return; }
    hold('vru', dl);
  }
  function step() {
    const dl = deadline(), ph = S.phase;
    if (ph === 'out' || ph === 'warn') S.t -= STEP;
    st.burstTime += STEP;
    if (dl && S.path !== 'em' && ph !== 'hold') {
      S.path = 'em'; S.reason = dl.reason;
      if (ph === 'glide' && laneState(S.target) === 2 && pick(2, dl) >= 0 && Math.abs(g.px - S.target) / C.LANE_RATE <= dl.row / Math.max(g.speed, 1e-6) - P.spare) return;
      emergency(dl); return;
    }
    if (ph === 'out') { if (S.t <= P.warn) { S.phase = 'warn'; S.reason = 'time'; S.target = pick(2, null); } return; }
    if (ph === 'warn') {
      if (S.target < 0 || laneState(S.target) !== 2) setTarget(pick(2, null));
      if (S.t <= 0) { if (S.target >= 0) glide(S.target, true); else { S.phase = 'ext'; S.tx = S.O; st.extensions++; } }
      return;
    }
    if (ph === 'ext') { S.extT += STEP; const oe = pick(2, null); if (oe >= 0) { glide(oe, true); return; } if (S.extT >= P.ext) hold(pick(1, null) >= 0 ? 'blocked' : 'vru', null); return; }
    if (ph === 'emwait') { emWait(dl); return; }
    if (ph === 'hold') {
      S.holdT += STEP; st.holdTime += STEP; if (S.holdT > st.holdMax) st.holdMax = S.holdT;
      const oh = pick(2, null); if (oh >= 0) { S.held = true; glide(oh, true); return; }
      const uh = pick(1, null); if (uh >= 0 && (S.holdKind === 'vru' || S.holdT >= P.hold)) { S.held = true; glide(uh, false); }
      return;
    }
    if (ph === 'glide') {
      const s0 = laneState(S.target);
      if (s0 === 2 || (!S.open && s0 === 1)) { if (S.path !== 'em' || S.held || !dl || Math.abs(g.px - S.target) / C.LANE_RATE <= dl.row / Math.max(g.speed, 1e-6) - P.spare + 1e-9) return; }
      const dg = S.held ? null : (S.path === 'em' ? dl : null), o2 = pick(2, dg);
      if (o2 >= 0) { setTarget(o2); S.tx = o2; S.open = true; return; }
      if (S.path === 'em' && !S.held) { const u2 = s0 === 1 ? S.target : pick(1, dg); if (u2 >= 0) { if (S.open) st.usableMerges++; setTarget(u2); S.tx = u2; S.open = false; return; } hold('vru', dl); return; }
      if (S.held) { const u3 = pick(1, null); if (u3 >= 0) { setTarget(u3); S.tx = u3; S.open = false; return; } hold('vru', null); return; }
      S.phase = 'ext'; S.tx = S.O; S.target = -1; st.extensions++;
    }
  }
  return {
    stats: st,
    bind(game) { g = game; },
    on, tx: () => S.tx,
    paused: () => S.phase === 'hold' || S.held,
    // before each g.step: the overlap state moves first (as in the build); nitro graces are noted for the comparison
    pre() { if (S.nitroWas > 0 && g.nitro <= 0) { S.nitroGraceEnd = g.time + 0.7; st.nitroGraces++; } S.nitroWas = g.nitro; if (S.phase !== 'off') step(); },
    speed(game) { if (S.phase === 'hold') game.speed = S.holdV0 * Math.max(0, 1 - S.holdT / S.easeT); else if (S.phase === 'glide' && S.held) game.speed = 0; },
    afterMove(game) {
      if (S.phase === 'glide' && game.px === S.target) {
        const dl = deadline(); let spare = null;
        if (dl && dl.row > 0 && game.speed > 1e-6) spare = Math.round(dl.row / game.speed * 1000) / 1000;
        if (spare !== null && (st.minSpare === null || spare < st.minSpare)) st.minSpare = spare;
        st.ends[S.path === 'em' ? S.reason : 'time']++; st.settled++;
        game.lane = S.target; game.invuln = Math.max(game.invuln, P.grace); S.graceEnd = game.time + P.grace;
        S.phase = 'off'; S.path = ''; S.reason = ''; S.target = -1; S.held = false; S.coolUntil = S.charges > 0 ? game.time + P.cool : 0;
      }
      if (S.phase !== 'off') { const d2 = deadline(); if (d2 && d2.row <= 0) st.unsettledRows++; }
    },
    bot(game, T, cur) {
      const NP = legalN();
      if (game.horn < 1 && game.nitro <= 0 && game.invuln <= 0 && T[cur] < 0.45 && !inZone()) {
        const bl = cur > 0 && T[cur - 1] > 0.35, br = cur < NP - 1 && T[cur + 1] > 0.35;
        if (!bl && !br) { st.boxed++; if (why() === '') { start(); return true; } }
      }
      return false;
    },
    // after each g.step: hits in the 1.0 s after an overlap grace and after a nitro grace
    hits(n) {
      if (!n) return;
      if (S.graceEnd >= 0 && g.time >= S.graceEnd && g.time < S.graceEnd + 1.0) st.hitsAfterGrace += n;
      if (S.nitroGraceEnd >= 0 && g.time >= S.nitroGraceEnd && g.time < S.nitroGraceEnd + 1.0) st.nitroHitsAfterGrace += n;
    }
  };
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

function makeMR(patched, srcs) {
  const win = { location: { search: '' }, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} } };
  if (REV8) win.matchMedia = () => ({ matches: false });   // rev 8 core.js:88 asks for it (guarded; stub for a clean load)
  win.window = win;
  const ctx = vm.createContext(win);
  vm.runInContext(srcs ? srcs[0] : coreSrc, ctx);
  vm.runInContext(srcs ? srcs[1] : patched ? patchedSrc : gameSrc, ctx);
  if (patched) Object.assign(win.MR.CONST, DEFAULTS);
  return win.MR;
}

const MRp = makeMR(true);
const BASE_CONST = JSON.parse(JSON.stringify(MRp.CONST));

// Run one seeded autopilot trip. cfg overrides MR.CONST values. tripLen 0 means endless (classic).
function run(cfg, seed, tripLen, maxT) {
  const C = MRp.CONST;
  for (const k in BASE_CONST) C[k] = BASE_CONST[k];
  for (const k in cfg) C[k] = cfg[k];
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
  // One inspection roll per trip, on its own seeded stream (never touches the game RNG):
  // cfg.CATCH_P is the chance that an inspection is waiting somewhere between 15% and 90% of the trip.
  C.CATCH_AT = 0;
  if (cfg.CATCH_P > 0 && tripLen) {
    const r3 = MRp.mulberry32((seed ^ 0x51ed270b ^ (cfg.CATCH_SALT || 0)) >>> 0);
    if (r3() < cfg.CATCH_P) C.CATCH_AT = tripLen * (0.15 + 0.75 * r3());
  }
  // Road encounters (revision 5): each kind in cfg.ENC is rolled once per trip on its own seeded stream. An encounter is a
  // yield zone that starts at a distance and holds the vehicle at `slow` of its pace for `secs` seconds. This is a pacing
  // model only: no animal, person or cart entity exists in the simulation, so contacts with them are not simulated.
  const zones = [];
  if (cfg.ENC && cfg.ENC.length && tripLen) {
    const r4 = MRp.mulberry32((seed ^ cfg.ENC_SALT) >>> 0), ZL = BASE_CONST.ZONE_LEN;
    const mSegs = []; for (let i = 0; i < (cfg.SURF_TAGS || '').length; i++) if (cfg.SURF_TAGS[i] === 'm') mSegs.push(i);
    for (const e of cfg.ENC) {
      const a = r4(), b = r4(), c = r4();   // always three draws per kind, so one kind never shifts another
      if (a >= e.p) continue;
      const at = e.where === 'm' && mSegs.length ? (mSegs[Math.floor(b * mSegs.length)] + 0.1 + 0.8 * c) * ZL : tripLen * (0.1 + 0.8 * b);
      zones.push({ at, slow: e.slow, secs: e.secs, t0: -1 });
    }
  }
  // revision 6: the cooling slow-down of a hot Coast trip is one more zone, at a fixed place (no random draw).
  // Revision 7.2: heat is visual only, so cfg.COOL is always null except in a pre72 replay.
  // Revision 8.1 (4.2 rule 5): a zone's whole interval [at, at + ext] must not overlap any narrowing window [sign, widening].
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
  if (cfg.COOL && tripLen) zones.push({ at: cfg.COOL.at, slow: cfg.COOL.slow, secs: cfg.COOL.secs, t0: -1, cool: true });
  // revision 8.2: cfg.OVERLAP = { dur, charges, cool, divided } installs the overlap controller for this run (null otherwise)
  // REV8: the overlap is rev 8's native controller (game.js ovStep and the fixes 1 to 3 in it), fed the same table
  const OVC = cfg.OVERLAP && !REV8 ? makeOv(cfg.OVERLAP, C, { zones, tripLen, LF, LM }) : null;
  const HXC = REV8 ? installHX(MRp, { tripLen, LM, overlap: cfg.OVERLAP || null, zones }) : null;
  let distBefore = 0, ovHoldMax = 0;
  const g = MRp.createGame();
  g.start(seed, true);
  if (OVC) { OVC.bind(g); C.OV = OVC; }
  maxT = maxT || 600;
  let done = false;
  // Road surfaces: cfg.SURF has one { speed, lane, pot, rut } entry per 150-unit segment. The values for the segment the
  // vehicle is in are applied before each step. A pothole hit on a surface with rut > 0 holds the vehicle at
  // cfg.RUT_SPEED of its pace for rut seconds. Without cfg.SURF (Classic, fidelity) nothing here runs.
  const SURF = cfg.SURF || null;
  // Revision 6: cfg.LIGHT = night level at the start and end of the trip, cfg.NIGHT_LOSS = what full night costs this vehicle
  // on this route. Each step the night level, the segment's wet, fog and heat fields and the caps are combined by
  // design.cjs stack() into one pace factor and two reveal distances. On a clear day trip all of them are exactly 1.
  const LIGHT = cfg.LIGHT || [0, 0], NL = cfg.NIGHT_LOSS || { pace: 0, reveal: 0 }, SPAWN = BASE_CONST.SPAWN_D;
  let holdFrom = null, ease = false;
  let potHits = 0, rutUntil = 0, rutTime = 0, cycSeen = 0, holdUntil = 0, zoneTime = 0, revealSum = 0, condSum = 0, steps = 0, coolTime = 0;
  while (g.mode === 'running' && g.time < maxT) {
    if (LF) {
      const np = LF.phys(g.dist); C.LANES = np; LS.steps++; ease = false;
      // REV8: the verge wait, the merge and the half pace are rev 8's own (game.js laneStep, :1035); counted after the step
      if (!REV8 && g.lane >= np && !(OVC && OVC.on())) {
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
      } else if (!REV8 && holdFrom != null) {   // the widening came while still held (the verge is the reopened lane), or the driver merged on its own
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
    if (SURF) {
      const s = SURF[Math.min(SURF.length - 1, Math.floor(g.dist / C.ZONE_LEN))];
      const ph = g.stats.hits.pothole;
      if (ph !== potHits) { potHits = ph; if (s.rut > 0) rutUntil = g.time + s.rut; }
      const slow = g.time < rutUntil ? cfg.RUT_SPEED : 1;
      if (slow < 1) rutTime += C.STEP;
      if (g.cycleHits !== cycSeen) { cycSeen = g.cycleHits; holdUntil = g.time + (cfg.VRU_HOLD || 0); }   // delay after contact with a cyclist
      let zk = g.time < holdUntil ? cfg.VRU_HOLD_SPEED : 1, inZone = false;
      for (const z of zones) {
        if (z.t0 < 0 && g.dist >= z.at) { z.t0 = g.time; if (!z.cool) z.secs *= s.wetZone || 1; }   // a zone entered on wet tarmac lasts longer
        if (z.t0 >= 0 && g.time < z.t0 + z.secs) { zk = Math.min(zk, z.slow); inZone = true; if (z.cool) coolTime += C.STEP; }
      }
      if (inZone) zoneTime += C.STEP;
      const n = LIGHT[0] + (LIGHT[1] - LIGHT[0]) * Math.min(1, g.dist / (cfg.TRIP_LEN || tripLen || 1));
      const st = DSN.stack(NL, s, n, cfg.FLOORS);   // revision 7.2: the floors travel in the config (the replays use the old ones)
      C.REVEAL_U = SPAWN * st.unlit; C.REVEAL_L = SPAWN * st.lit;
      revealSum += st.unlit; condSum += st.pace; steps++;
      const k = s.speed * slow * zk * st.pace * (ease ? 0.5 : 1);   // scales the whole pace curve: start, ramp and cap (half pace while held on the verge)
      C.START_SPEED = cfg.START_SPEED * k; C.MAX_SPEED = cfg.MAX_SPEED * k; C.SPEED_RAMP = cfg.SPEED_RAMP * k;
      C.LANE_RATE = cfg.LANE_RATE * s.lane; C.W_POT = cfg.W_POT * s.pot;
    }
    if (OVC) OVC.pre();
    const hitsBefore = LF || OVC || REV8 ? g.stats.hits.pothole + g.stats.hits.boda + g.stats.hits.askari : 0;
    distBefore = g.dist;
    g.step();
    if (REV8 && LF) {
      // the harness lane counters from rev 8's verge state: a hold runs while g.easing (past the run-off, merge lane busy)
      ease = !!g.easing;
      if (ease) { LS.holdSteps++; if (holdFrom == null) holdFrom = distBefore; }
      else if (holdFrom != null) { LS.holdMax = Math.max(LS.holdMax, distBefore - holdFrom); holdFrom = null; }
      if (g.verge && g.combo > 0) LS.comboHeld++;
    }
    if (REV8 && g.ov && g.ov.phase === 'hold' && g.ov.holdT > ovHoldMax) ovHoldMax = g.ov.holdT;
    if (OVC) OVC.hits(g.stats.hits.pothole + g.stats.hits.boda + g.stats.hits.askari - hitsBefore);
    if (LF && g.stats.hits.pothole + g.stats.hits.boda + g.stats.hits.askari > hitsBefore) { if (LF.inNarrowing(g.dist)) LS.windowHits++; if (ease) LS.holdHits++; }
    if (g.caught) break;                       // clamped at a kanjo checkpoint: the trip ends there
    if (tripLen && g.dist >= tripLen) { done = true; break; }
  }
  const h = g.stats.hits;
  if (REV8 && LF) { if (holdFrom != null) LS.holdMax = Math.max(LS.holdMax, g.dist - holdFrom);
    LS.autoMerge = g.laneStats.autoMerge; LS.holds = g.laneStats.waits; LS.holdAtWiden = g.laneStats.waitAtWiden; LS.pulloffs = g.laneStats.pulloffs; }
  const ovOut = REV8 ? (g.ovStats ? Object.assign(JSON.parse(JSON.stringify(g.ovStats)), { boxed: HXC.boxed, holdMax: ovHoldMax }) : null) : (OVC ? OVC.stats : null);
  return { reveal: steps ? revealSum / steps : 1, cond: steps ? condSum / steps : 1, coolTime, cycleHits: g.cycleHits, carHits: g.carHits, zoneTime, zones: zones.filter(z => z.t0 >= 0 && !z.cool).length, time: g.time, dist: g.dist, score: g.score, done, rutTime, potHits: h.pothole, caught: !!g.caught, kanjo: g.kanjoSeen, timedOut: !done && !g.caught && g.mode === 'running',
    pickups: g.stats.pickups, bestCombo: g.stats.bestCombo, hits: h.pothole + h.boda + h.askari, horns: g.stats.horns, lanes: LF ? LS : null, hitAsk: h.askari, ov: ovOut };
}

// Fidelity check: patched sim with DEFAULTS must replay v1.0.0 event for event.
function fidelity(seeds, maxT) {
  if (REV8) return fidelity8(seeds, maxT);
  const out = [];
  for (const seed of seeds) {
    const a = makeMR(false), b = makeMR(true);
    const ga = a.createGame(), gb = b.createGame();
    ga.start(seed, true); gb.start(seed, true);
    while (ga.mode === 'running' && ga.time < maxT) ga.step();
    while (gb.mode === 'running' && gb.time < maxT) gb.step();
    out.push({ seed, same: JSON.stringify(ga.log) === JSON.stringify(gb.log) && ga.score === gb.score && ga.tick === gb.tick, events: ga.log.length, score: ga.score });
  }
  return out;
}

// REV8 (T1 on a rev 8 build): the patched rev 8 with DEFAULTS and the harness hooks installed (as in run()) must replay
// unpatched v1.0.0 (V1_DIR) event for event (same), and unpatched rev 8 from the same dir (sameRev8). Both are reported.
function fidelity8(seeds, maxT) {
  const hasV1 = fs.existsSync(path.join(V1_DIR, 'js/core.js')) && fs.existsSync(path.join(V1_DIR, 'js/game.js'));
  const v1 = hasV1 ? [fs.readFileSync(path.join(V1_DIR, 'js/core.js'), 'utf8'), fs.readFileSync(path.join(V1_DIR, 'js/game.js'), 'utf8')] : null;
  if (!hasV1) console.log('harness T1 (rev 8): no v1.0.0 tree at ' + V1_DIR + ' (set MR_V1_DIR); the v1.0.0 comparison is skipped (same: null)');
  const go = (MR, seed) => { const g = MR.createGame(); g.start(seed, true); while (g.mode === 'running' && g.time < maxT) g.step(); return g; };
  const key = g => JSON.stringify(g.log) + '|' + g.score + '|' + g.tick;
  const out = [];
  for (const seed of seeds) {
    const b = makeMR(true); installHX(b, { tripLen: 0, LM: null, overlap: null, zones: [] });
    const gb = go(b, seed), gv = v1 ? go(makeMR(false, v1), seed) : null, ga = go(makeMR(false), seed);
    out.push({ seed, same: gv ? key(gv) === key(gb) : null, sameRev8: key(ga) === key(gb), events: gv ? gv.log.length : null, eventsRev8: gb.log.length, score: gv ? gv.score : null, scoreRev8: gb.score });
  }
  console.log('harness T1 (rev 8): ' + out.map(f => 'seed ' + f.seed + ' vs unpatched v1.0.0 ' + (f.same === null ? 'SKIPPED' : f.same ? 'same' : 'DIFFERENT') + ' (' + f.events + ' events), vs unpatched rev 8 ' + (f.sameRev8 ? 'same' : 'DIFFERENT') + ' (' + f.eventsRev8 + ' events)').join('; '));
  return out;
}

// one seeded roll in [0, 1) on a named stream, independent of the game RNG (used for the rain roll)
function roll(seed, stream, saltN) { return MRp.mulberry32((seed ^ stream ^ (saltN || 0)) >>> 0)(); }
console.log('harness: game dir ' + GAME + ' (from ' + GAME_FROM + '), js/game.js sha256 ' + GAME_SHA + ', js/core.js sha256 ' + CORE_SHA + ', engine ' + (REV8 ? 'rev 8 (REV8_PATCHES ' + REV8_PATCHES.length + '/' + REV8_PATCHES.length + ' targets found as expected; lanes and overlap native)' : 'v1.0.0 (PATCHES ' + PATCHES.length + ', LANE_PATCHES ' + LANE_PATCHES.length + ', OV_PATCHES ' + OV_PATCHES.length + ' targets found as expected)'));
module.exports = { laneFns, LANE_PATCH_COUNT: REV8 ? 0 : LANE_PATCHES.length, OV_PATCH_COUNT: REV8 ? 0 : OV_PATCHES.length, roll, run, fidelity, DEFAULTS, BASE_CONST, GAME, GAME_SHA, REV8, V1_DIR,
  PATCH_COUNT: REV8 ? REV8_PATCHES.length : PATCHES.length };
