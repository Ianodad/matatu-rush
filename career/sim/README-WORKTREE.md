# sim/ in the fixes 1 to 3 worktree (rev 8.4, round 4, AC-17)

Ian, 24 Nov 2026 8:07 PM EAT (relayed by Bazu): "Point the Matatu economy test at the new build for this run".

What is here:
- `design.cjs`, `econ-sim.cjs`: copies of the plan sim on the build box (sha256 2196eb24..., 34d1c0ae... as copied).
  `econ-sim.cjs` is not edited. `design.cjs` differs only in two comment lines, where box paths were redacted for
  publication (4 Dec 2026); no code line changed.
- `harness.cjs`: the plan harness (sha256 82753563...) plus a rev 8 path. The ONLY changed file. Diff:
  `.build-logs/fixes13-sim-r4-harness.diff` (kept local, not in the public tree).
- `out-rev4/ out-rev5/ out-rev6/ out-rev7/ out-rev8-p8/ out-rev8-base/` `result.json`: byte copies of the saved plan runs.
  econ-sim.cjs reads them next to itself (econ-sim.cjs:950, :1029, :1036, :1065, :1093) for its replay checks; without
  them the replay checks would silently be skipped. Read-only data, sha256 in `.build-logs/fixes13-sim-r4-setup.log`.

Run:
- `MR_GAME_DIR=DIR node sim/econ-sim.cjs`, or `node sim/econ-sim.cjs --game-dir=DIR`.
- With neither set, the game dir is this Career build (the parent folder of sim/). On the build box the plan default
  was the v1.0.0 game.
- The first log line names the game dir, where it came from, the js/game.js and js/core.js sha256 and the engine path.
- econ-sim.cjs writes to `out/` next to itself. Run parallel runs from separate copies of this folder.
- `MR_V1_DIR` (else `sim/v1` if present) is the unpatched v1.0.0 used by the T1 fidelity check of a rev 8 build. With
  no v1.0.0 tree, that comparison is skipped (`same: null`) and econ-sim lists it as a problem; nothing crashes.

How the harness drives rev 8 (`REV8_PATCHES`, 10 targets, each asserted to be found exactly once):
1. `g.cfg` (game.js:393) is a live view of the harness's MR.CONST values while `C.HX` is set, so the per-step writes
   (START_SPEED, MAX_SPEED, SPEED_RAMP, LANE_RATE, W_POT, REVEAL_U/L) reach the sim again.
2. `updateConditions` (game.js:983) takes pace, reveal, lane rate and pothole weight from the harness; rev 8 keeps only its
   verge half pace. Surface, ruts, VRU hold, yield zone pace, night, fog and heat stay the harness's own model.
3. `isRevealed` (game.js:837) uses the harness reveal rule; the bot's lane reward (game.js:915) has no reveal test, as on v1.
4. Overlap deadlines, the overlap Zone refusal and the bot's overlap press (game.js:1111, :1233, :949 to :951) read the
   harness's yield zones; the bot's boxed-in count is kept as the makeOv mirror kept it.
5. Lane rule counters: the same C.ROWCHK and C.BOOMS hooks as LANE_PATCHES, at the same places in rev 8's spawner.

Which code runs where the harness and rev 8 both model something:
- Lanes (spawner, merge, verge wait, rider pull-off, bot lane-end threat): rev 8 native, fed the harness lane map. The v1
  LANE_PATCHES have no targets in rev 8, and the plan says the build implements the same rules.
- Overlap: rev 8 native (game.js ovStep), fed the harness overlap table with the makeOv defaults. Every js/game.js change
  of fixes 1 to 3 lives there; the makeOv mirror would make the run blind to them.
- Yield zones, surface, ruts, VRU hold, night, fog, heat, fares, inspection, lapse: the harness's own model, as on v1
  (rev 8's native zone effects such as no pickup and horn off in a zone are not part of the harness model and stay off).
With no rev 8 game.js the original v1 path runs unchanged.
