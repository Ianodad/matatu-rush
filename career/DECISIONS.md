# Decisions (Career build repo)

This file records decisions that apply to the Career build itself. The plan's decision log is /workspace/matatu-rush-plan/DECISIONS.md; its entry "Phase 6, Must-Pass 11: stale replay problems accepted as a known baseline" (lines 44 to 46, Ian, 13 November 2026, 7:25 PM EAT) is the accepted 10 referred to below. The plan folder is read only for builds, so this entry is kept here, next to the code it applies to.

### Rev 8 engine econ sim baseline: 12 problems accepted (fixes 1 to 3, AC-17)

decided_by: Ian (his own words, relayed by Bazu, 24 November 2026, 9:45 PM EAT: "Accept the 12 Matatu problems as the new baseline and commit locally").

Context: on Ian's order of 24 November 2026, 8:07 PM EAT ("Point the Matatu economy test at the new build for this run") the official economy sim runs on the revision 8 game.js through the harness copy at `sim/harness.cjs` (design.cjs and econ-sim.cjs are byte copies of the plan files). On the revision 8 engine it lists 12 problems. These 12 are the new-engine baseline. Any problem beyond these 12 on a revision 8 build still blocks.

The 12 problems (exact text):

1. FAIL: the old model no longer replays the saved revision 3/4 steady career (387.76 vs 386.56 min)
2. FAIL: the revision 5 model no longer replays the saved revision 5 steady career (441.96 vs 439.34 min)
3. FAIL: the revision 5 model no longer replays the saved revision 5 risk-taking career
4. FAIL: 296 of 541 clear day cells differ from the saved revision 5 run: revision 6 must not change a clear day trip
5. FAIL: with every Base part at stock the model no longer replays the saved revision 6 steady career (434.92 vs 423.42 min)
6. FAIL: with every Base part at stock the model no longer replays the saved revision 6 risk-taking career
7. FAIL: 469 of 786 stock cells differ from the saved revision 6 run: Base must not change a trip in a vehicle with no new part
8. FAIL: with the revision 7.1 values the model no longer replays the saved revision 7 steady career (449.25 vs 473.94 min)
9. FAIL: with the revision 7.1 values the model no longer replays the saved revision 7 risk-taking career
10. FAIL: 360 of 675 cells differ from the saved revision 7 run with the revision 7.1 values
11. FAIL: without tuk tuk nitro and overlap the model no longer replays the Phase 8 risk-taking career
12. FAIL: without tuk tuk nitro and overlap the model no longer replays the Phase 8 second steady career

Problems 1 to 10 are the 10 Ian accepted on 13 November 2026, word for word. Problems 11 and 12 are new on the revision 8 engine.

Why 11 and 12 appear: a one-step difference in when the lane count is read at lane ends. The plan's v1 lane mirror reads a lane count set before the step (plan sim/harness.cjs:432 and :338); revision 8 reads it at the current distance (js/game.js:933 and :376). Only the step that crosses a lane end or widening differs: 6 of 360 lane trips. Both problems are present on ab498db, before fixes 1 to 3; the fixes add none (ab498db and this branch give the identical 12).

Reference: `.build-logs/fixes13-sim-r4-compare.txt` (with fixes13-sim-r4-worktree.log, fixes13-sim-r4-ab498db.log and fixes13-sim-r4-fable.log).

The old baseline stays as it was: the econ sim on /workspace/fable-game (v1.0.0 engine, MR_GAME_DIR unset) lists the accepted 10 (fixes13-sim-r4-fable.log), and any problem beyond those 10 on that engine still blocks.
