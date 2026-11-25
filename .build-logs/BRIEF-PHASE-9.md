# Brief: Phase 9, Tuk tuk nitro and overlap (revision 8.2)

You are the producer for Phase 9 of Matatu Rush, the fourth and last build phase of the revision 8 drop. Working directory: `/workspace/matatu-rush-build`. You may also edit the plan files under `/workspace/matatu-rush-plan` that this brief names.

Written by the Phase 8 producer (Claude Code, Fable 5.2, `claude-fable-5-2`) on 15 November 2026, Africa/Nairobi, from section 8 of `/workspace/matatu-rush-plan/REV8-NEXT-PHASE-PLAN.md`. Phase 9 was not started. The coordinator has said Opus takes over from here; the rules below apply to whichever model runs the phase.

## Read this before anything else: where Phase 8 ended (handoff, 15 November 2026)

Phase 8 (rural lanes, revision 8.1) is built and tested in the working tree, on top of the Phase 7 commit `9b0fda5`. Check `git log -1` and `git status` to see whether the coordinator has committed it yet. Short status: `EVAL-PHASE-8.md` (SELF-EVAL) and the Phase 8 entry in `NOTES.md`.

- `MR.VERSION` is `1.7.0`. Phase 9 makes it `1.8.0`. Schema is still 1.
- Tests: `node tests/run-tests.cjs` 722/722, exit 0 on the final code (the producer's recorded run of 16 November 2026, fix loop 2; `.build-logs/phase-8-run-tests-fix2.log`). Goldens 23/23. `node tests/career8-node.cjs` 32/32 (about 5 minutes; it drives about 3,000 trips).
- **The official econ sim for Phase 8 is done** (fix loop 1, 15 November 2026; run again in fix loop 2 on 16 November after the combo timer fix, with the same figures). `sim/out` and its fixed copy `sim/out-rev8-p8/` are the official lane run: all nine windows inside their bounds (Taxi 9.66, Murang'a town 20.14, van 90.63, Nairobi 116.44, minibus 175.19, Nakuru 271.34, bus 315.27, Mombasa 430.57, h9b 442.98 minutes), exactly the 10 accepted problems. **`sim/out-rev8-p8/` is the baseline Phase 9 measures against.** The plan's `sim/design.cjs` carries the lane tags (`LANES`, `laneMap`), `sim/econ-sim.cjs` the lane run (`mode.lanes`, `laneCheck`) and `sim/harness.cjs` the lane patches. The scratch run that came first is kept in `.build-logs/phase-8-sim-scratch/` and equals the official one.
- Ian's decision of 13 November 2026, 7:25 PM EAT, still stands (`DECISIONS.md`, "Phase 6, Must-Pass 11"): every sim run lists 10 stale replay problems, accepted as a known baseline. **An eleventh problem blocks.**

If you are started, check first:

- `git status` and `git log -1`. If Phase 8 is not committed, its edits are in the working tree (`js/game.js`, `js/render.js`, `js/data.js`, `js/main.js`, tests). Build on them; do not revert them.
- `node tests/sim-golden.cjs` gives 23/23, `node tests/career6-node.cjs` 30/30, `node tests/career7-node.cjs` 33/33 and `node tests/career8-node.cjs` 32/32.
- `tests/career6-node.cjs`, `tests/career7-node.cjs` and `tests/career8-node.cjs` pin the sha256 of `js/core.js` (untouched since Phase 6) and of `tests/sim-golden.cjs` (no golden re-recorded). Keep both true if you can. If Phase 9 must touch `js/core.js`, reword those checks with a comment and drop no other assertion.
- `tests/career8-node.cjs` has a code check that `js/game.js` assigns `g.lane` in exactly three places (the reset, the player's input, the move off the verge). Overlap will add lane moves. That check then becomes wrong by a Phase 9 rule: reword it to count the Phase 8 paths plus the new, named overlap paths, with a comment. Do not weaken the rule it protects: the only move off the verge is guarded by `mergeBusy`.
- Several earlier scope checks say "nothing from revision 8.2 (tuk tuk nitro, overlap)" (`D.VEHICLES.tuk.nitro === null`, no `overlap` in the config, no `ovl` part). Those become wrong by a Phase 9 rule: reword each with a comment.

Model: Ian authorised Fable 5.2 for this drop (12 November 2026, 1:31 PM Africa/Nairobi, via Bazu), and the coordinator may launch Opus instead. Use the model you are launched with, never a paid API key (`env -u ANTHROPIC_API_KEY claude --dangerously-skip-permissions --model <model>`), and record the model you actually ran in SELF-EVAL.

One phase per run: stop when this phase is done. Phase 9 is the last phase of the revision 8 drop; do not start Phase 10 (Nairobi). Before stopping, write a short `.build-logs/REV8-DROP-DONE.md` that says what the four phases shipped and what is still open, instead of a next brief.

Do not commit, push, add a remote, deploy or post. Do not run Codex (the coordinator reviews) and do not invent a Codex verdict. Do not amend earlier commits.

### What Phase 8 built that Phase 9 stands on

- **The lane table.** `g.cfg.lanes` is null (four lanes) or `{ count: [3, 3, ...], pinches: [[taperStart, widenAt], ...], warn, taper, runoff }`, validated and deep-frozen in `MR.buildRunConfig`. `g.cfg.laneDensity` is `{ hazard: { l2, l3 }, stage: { l2, l3 }, traffic: { l2, l3 }, askBoost }`. Built by `D.laneConfig(route, cfg)` from the route's `lanes` string (`D.ROUTES[id].lanes`: h1a `3n3`, h1b `nn3`, x12 `nn33`, h2b `3nnn`; the other four routes have none). `D.LANE` holds the numbers.
- **Lane helpers in the sim** (closures in `MR.createGame`, `js/game.js`): `laneBase(pos)`, `lanesPhys(pos)` (exposed as `g.lanesAt`), `lanesSpawn(pos)`, `lanePin(pos)`, `pinchIndex(pos, from, to)`, `mergeBusy(lane)` (exposed as `g.mergeBusy`), `laneStep()` (runs first in `g.step` when there is a lane table). `g.laneTable()` returns the frozen table. `g.verge` and `g.easing` are the verge state. While `g.verge` is true the combo timer is paused (fix loop 2: the wait costs no heart, fare or combo), exactly as inside a yield zone; if overlap adds another state in which the game holds the vehicle, decide there too whether the combo timer runs. `g.laneStats` counts moves, waits and pull-offs.
- **The Phase 8 hook the 8.2 spec asks for** (overlap is blocked between a narrowing sign and its widening): the window of pinch i is `[pinches[i][0] - warn, pinches[i][1])`. `pinchIndex(g.dist, 0, 4) >= 0` is true inside it. The snapshot has `narrowing` (`sign`, `at`, `ends`, `runoff`, `widens`, `dist`, `signed`, `narrow`) and `road` (`base`, `lanes`, `safe`, `verge`, `easing`).
- **Events added:** `narrow`, `laneEnd`, `widen`, `merge` (the game moved the player off the verge), `verge` (a wait past the run-off began), `pulloff` (a rider left the road at a lane end). They exist only with a lane table.
- **Renderer:** the road is `NLN * u` wide (`NLN` is 3 on a rural trip, 4 otherwise), set in `R.setTrip` from `trip.lanes`. `R.layout()` has `lanes` and `pinches`. `drawPinches(dist, lit)` draws the pinch; it runs a second time over the night darkness. Overlap's lane O and centre line must use `NLN`, not 4.
- **Zones:** `MR.shiftZones(zones, cfg)` moves yield zones off the narrowing windows; `MR.zoneReach(cfg, zone)` is the length bound. `D.runConfig` calls it. A config whose zone still overlaps a window is refused.
- **Spawn pads:** the stretch where the ending lane gets nothing new, and where the safe lane is pinned, reaches 1.5 units past each end (`LANE_PAD`). If overlap adds spawn rules near a pinch, keep that.

### Things Phases 6 to 8 learned that will bite Phase 9

1. **This machine freezes for minutes at a time, and Chrome sometimes aborts after a long freeze.** The test harness survives the freezes. In new browser tests use the `sleep`, `waitFor` and `activeClock` helpers passed in `h`; never write a `Date.now()` deadline loop; call `watch(page, label)` on every page you open. If a run dies with "Target page, context or browser has been closed", check `dmesg` for a Chrome fatal signal, save the log and run again (Phase 8 lost one section run that way).
2. **Never run two suites or two sims at once, and never read an old log.** Delete the log file before you start a run, then poll for its `exit` line.
3. **Find a running job with `ps -eo pid,etimes,args | grep "node sim/econ-sim" | grep -v grep`, not `pgrep -a node`.** In Phase 8 `pgrep -a node` printed nothing while a sim was alive, and a second sim was started on top of it. `pgrep -f <text>` also matches the shell that runs it. Kill by PID, in a call that does nothing else.
4. **Run long jobs detached:** `(setsid nohup bash -c 'cd DIR && node JOB > LOG 2>&1; echo "exit $?" >> LOG' > /dev/null 2>&1 &)`. A foreground command that passes ten minutes can end the session. The official sim takes about 27 minutes of CPU and hours of wall time through freezes.
5. **An event's `tick` is the tick before the step counts up.** A test that looks for an event "on this step" by `ev.tick === g.tick` after `g.step()` finds nothing. Compare sequence numbers (`ev.i > seqBefore`), as `tests/career8-node.cjs` does.
6. **A row does not place everything at its own distance.** Potholes land up to a quarter unit either side, a second rider 1.3 units on. Any rule of the form "nothing in lane X between A and B" needs a pad or a check by entity position.
7. **New long Node-only test sections go before the harness self-check.** Section 0g must stay just before the browser launch. Phase 8 is 0i; put a Phase 9 Node section (0j) after it.
8. **The `/tmp` runner for one browser section** is described in `BRIEF-PHASE-8.md` item 6 and in the producer's memory. Phase 8's section 15 runs in about 4 minutes that way.
9. **Tight layouts.** The Trip tab route card and the Map route detail have no spare line at 320x568 and 844x390. Phase 8 added no route card line for that reason. The Base parts view is as tight. The Overlap card and the tuk tuk Nitro boost row must be checked there, in the fullest states.
10. A save without `flags.headlights: 1` is day-only. Preview trips (`?trip=`) roll as if Headlights is owned. On the Phase 8 test save, h1b preview seed 2 is a clear dry day and seed 3 a dry night.
11. From Phase 7 a settings change is the one write that can happen while a trip is paused.
12. `/tmp` is wiped between sessions. Keep backups of plan files under `.build-logs/` as well as `/tmp`.
13. `out/` holds tracked files and old review files. After a full run: copy the reports to `.build-logs/`, move the untracked `out/career*/` folders there, then `git checkout -- out/`. Never delete `out/CODEX-ROUND3.md`, `out/HANDOFF.md`, `out/claude-fix-3*.log` or `out/codex-round3-qa/`.
14. **Career tests that pin rural outcomes moved in Phase 8** and will move again if Phase 9 changes any spawn draw on a rural route. The one that moved is AC-9 in `tests/career6-node.cjs` (the four-trip village path). Overlap must add no `g.rng` draw, so they should not move; if one does, find out why before re-recording.

## Read first

1. `/workspace/matatu-rush-plan/DECISIONS.md` (8.2 Q1: Reading 2, overlap is its own track; 8.2 Q2: automatic pull-in, no stay-out, no fifth offence)
2. `/workspace/matatu-rush-plan/REV8-2-NITRO-OVERLAP.md` (the spec: sections 3, 4, 6, 7.1, 8, 10 and 11; the steps in 12) and `REV8-2-REVIEW.md`
3. `/workspace/matatu-rush-plan/REV8-NEXT-PHASE-PLAN.md` (section 8 is this phase; section 3 is the official sim rule)
4. `/workspace/matatu-rush-build/BUILD-PLAN.md` (the revision 8 drop, the standing limits)
5. `/workspace/matatu-rush-build/EVAL-PHASE-8.md` (what shipped, known limits) and `EVAL-PHASE-7.md`
6. `/workspace/matatu-rush-plan/REV8-1-LANES.md` section 4 and GAME-SYSTEM 5.8 (the pinch that overlap must respect)

Where this brief and the spec disagree, the spec plus DECISIONS.md wins. Say so in NOTES.md.

## Where the build stands (after Phase 8)

`MR.VERSION` 1.7.0, schema 1. Hubs 1 to 3; tuk tuk, Taxi (id `car`), 7-seater MPV, 14-seater van. Rural routes h1a, h1b, x12 and h2b are 3 lanes with 2-lane pinches; h2a, x23, h3a, h3b and Classic are 4 lanes. The tuk tuk has no nitro (`D.VEHICLES.tuk.nitro === null`); its horn hoots only.

## Hard limits

- Scope is revision 8.2 only: `REV8-2-NITRO-OVERLAP.md` sections 3, 4, 6, 7.1, 8, 10 and 11, with Reading 2 and the automatic pull-in. Not built: the stay-out option and any fifth offence (7.3), Nitro boost coupling, overlap for the tuk tuk or the Taxi, minibus or bus overlap (plan data only), any change to nitro for the Taxi and up. Nothing from Nairobi, the workshop, Looks or story. No new kit. No lane change: the Phase 8 lane tags, geometry and density stay as they are.
- Classic Rush untouched. The 23 golden hashes stay identical and none is re-recorded. A missing, empty or neutral run config still replays v1.0.0 bit for bit. `overlap` with 0 charges equals `overlap: null`. A tuk tuk config with no Nitro boost equals today's.
- No `g.rng` draw is added by overlap or by tuk tuk nitro.
- Schema stays 1. Additive fields only (`vehicles[id].up.ovl`). Nothing is written on load.
- The rank-2 vehicle is "Taxi" to the player; its id stays `car`.
- No typographic en or em dashes and no curly quotes in anything you write. No secrets in files or logs. No installs.
- Do not write to `/workspace/fable-game`.
- `/workspace/matatu-rush-plan` is not a git repo. Copy every plan file to `/tmp/plan-orig-p9/` and to `.build-logs/phase-9-plan-orig/` before you edit it.
- Do not edit `REV8-*.md` or `DECISIONS.md`.
- Any line of copy about the real law needs Rada first. Copy never presents overlapping or speed as the way to earn Respect.

## Step 0: write the EVAL

Create `EVAL-PHASE-9.md` before any code: the Must-Pass list below word for word, `Risk: medium` at least (the determinism path, and a fairness rule with many cases; ask the coordinator if it should be high), threshold 12/12, and an empty SELF-EVAL in the Phase 8 form.

## Step 1: build it (steps 8.2-A to 8.2-D of the spec, section 12)

1. **8.2-A, sim hooks** (`js/game.js`, `js/data.js`). Tuk tuk nitro from data. Frozen config: `overlap` (null by default) with the ranges of spec section 11. The overlap state: untouchable burst, no pickups, horn off, the two end paths, target choice with per-tick revalidation, extension and pocket hold, the pull-in before every checkpoint; blocked on `h` segments, in a yield zone, with a checkpoint in view, within 40 units of the terminus, and between a narrowing sign and its widening. Overlap counters in their own object, so that no new key appears in `g.stats`, the input counts or the event log when overlap is off. Additive snapshot fields. An autopilot policy. Run `node tests/sim-golden.cjs` after every edit here.
2. **8.2-B, Base and save** (`js/data.js`, `js/progress.js`, `js/main.js`, `index.html`, `css/style.css`). Tuk tuk Nitro boost: 4 tiers at 3%, 5%, 8% and 12% of KSh 8,000, locked "Buy a Taxi first" until a Taxi is owned; 1.5 to 2.25 s at x1.3. A stock tuk tuk still hoots only. The Overlap card for the MPV and the van: tiers at Respect 150, 450, 800 and 1,200, vehicle level t, 4% to 12% of the vehicle price; 2.0 to 3.5 s; 1, 1, 2, 2 charges; cooldown 25 s and 20 s; `vehicles[id].up.ovl`. With hubs 1 to 3 only the lower tiers are reachable; higher tiers show their reason.
3. **8.2-C, HUD, art, audio** (`js/render.js`, `js/art.js`, `js/audio.js`, `js/main.js`, `css/style.css`, `index.html`). The button and keys, pips, the duration bar, the warning, the merge arrow, lane O, the centre line, oncoming render-only traffic, the camera ease, the night and reduced-flash look, the chime.
4. **8.2-D, tests.** New `tests/career9-node.cjs` and `tests/career9-browser.cjs`, wired into `tests/run-tests.cjs` as sections 0j and 16. Every row of the test table in section 11 of the spec. A human feel check of overlap in the MPV and the van, by day and at night, and of tuk tuk nitro on murram, done on shots and noted as still needing Ian's eyes.

## Step 2: the econ sim (official re-run: required by the spec)

Follow section 3 of `REV8-NEXT-PHASE-PLAN.md` in full, with `sim/out-rev8-p8/` as the baseline. The reference player's shopping list changes (the tuk tuk card) and the static check "the tuk tuk must have no nitro" is replaced. The plan sim plays the whole career, so the run includes the minibus and bus overlap tiers as plan data. If Bazu prefers to keep overlap out of the reference career (the lever in 8.2 section 9.4), ask before the run. Report the fallback rates of section 11 (retargets, extensions, usable-not-open merges, pocket holds, hits after grace). The run counts when `quick` is false, all nine windows pass with unchanged bounds, and `problems` holds exactly the 10 accepted problems. If a window fails or an eleventh problem appears: stop, write Blocked in NOTES.md, return to Bazu. Change no price, fare, fine, window bound, licence list or vehicle stat to make a run pass. If your launch message forbids touching the sim files, as Phase 8's did, make a full scratch run on a copy, keep the patch and the output under `.build-logs/phase-9-sim-scratch/`, and say plainly that the official run is still owed.

## Step 3: fold the slice into the plan

In `GAME-SYSTEM.md` and `sim/GAME-SYSTEM.template.md`: the sections listed in 8.2 section 15, with Q1 and Q2 recorded as closed, and a new 11.x with the measured numbers. Do not run `sim/build-doc.cjs` unless you have made it safe as section 3 rule 8 describes. Phase 8 proposed drop 49 for "Narrow road" (GAME-SYSTEM 13.2); Bazu has not confirmed it, so do not build on that number.

## Step 4: tests

- All earlier checks pass. Earlier tests are edited only where a Phase 9 rule makes one wrong (the "nothing from 8.2" scope checks, the `g.lane` code check, version strings 1.7.0 to 1.8.0); comment each edit; drop no assertion.
- `node tests/sim-golden.cjs` early and often: 23/23.
- One full `node tests/run-tests.cjs` at the end, detached. Copy the log, `out/test-report.json` and `out/console-errors.json` to `.build-logs/phase-9-*`, move `out/career*/` shots to `.build-logs/phase-9-screenshots/`, then `git checkout -- out/`.

## Must-Pass (copy into EVAL-PHASE-9.md; 12/12 to pass)

1. `MR.VERSION` is `1.8.0`. Schema stays 1, additive fields only (`vehicles[id].up.ovl`). Phase 4 to Phase 8 saves still load, and nothing is written on load. Everything Phases 5 to 8 shipped still works (the rural lanes and the wait on the verge included). Nothing from Nairobi, the minibus, the bus, the workshop, Looks or story is shipped. No stay-out option, no fifth offence, no Nitro boost coupling, no overlap for the tuk tuk or the Taxi.
2. Classic and goldens. The 23 golden hashes are identical and none is re-recorded. A missing, empty or neutral config replays v1.0.0 bit for bit. A tuk tuk config with no Nitro boost equals today's. `overlap` with 0 charges equals `overlap: null`, event for event. No `g.rng` draw is added.
3. Frozen config. `overlap` is validated and deep-frozen in `MR.buildRunConfig`, null by default; a mutation throws; with overlap off no new key appears in `g.stats`, the input counts or the event log; the snapshot fields are additive.
4. Tuk tuk Nitro boost: 4 tiers at 3%, 5%, 8% and 12% of KSh 8,000, locked "Buy a Taxi first" until a Taxi is owned, 1.5 to 2.25 s at x1.3; one write per purchase; a stock tuk tuk still hoots only.
5. The Overlap card for the MPV and the van: the Respect, level and price gates, the locked reasons in order, charges and cooldowns as specified, `up.ovl` stored, one write per purchase. Its own track (Reading 2).
6. Fairness during a burst. Nothing hits and nothing pays during a burst over 200 trips. Never a merge into a cyclist, person, animal or cart. The two end paths, per-tick revalidation, the extension and the pocket hold. Settled in a legal lane at least 0.1 s before a boom row at the 10.5-unit night floor, for each built class.
7. Where overlap is blocked: `h` segments, a yield zone, a checkpoint in view, within 40 units of the terminus, and between a narrowing sign and its widening (the Phase 8 hook), each with its greyed reason.
8. Kanjo. The automatic pull-in before every checkpoint. Checkpoints passed per unit distance within 5% of the same trips without overlap. The catch point unchanged. Still four offences.
9. Replay identical in Node and in the browser, with rendering on and off.
10. Screens and copy. The HUD, lane O, the centre line, the oncoming traffic and the Base cards at 320x568, 844x390, 390x844 and 1280x720, by day and at night; any new text at least 14 px; no typographic dashes; the Base parts view, the Trip tab and the Map still fit in their fullest states; reduced flash respected. Every string listed for Banja.
11. Tests and the sim. `node tests/run-tests.cjs` passes in full, including every earlier check (edited only as Step 4 allows) and the new Phase 9 checks; reports in `.build-logs/phase-9-*`; `out/` restored. The official econ sim: one full run, all nine windows inside their unchanged bounds, exactly the 10 accepted problems, the fallback rates reported, output in `sim/out` and `sim/out-rev8-p9/` (or, if the launch message forbids it, the scratch run and a plain statement that the official run is owed). The plan slice is folded. `/workspace/fable-game` was not written, and `REV8-*.md` and `DECISIONS.md` were not edited.
12. SELF-EVAL is filled: the model actually run, test counts, the nine window minutes for the baseline and for overlap, every edited earlier test, every new or changed visible string for Banja, known limits, score out of 12, and "Ship?: phase 9 only, awaiting independent review". No commit, no push, no Codex verdict claimed. `.build-logs/REV8-DROP-DONE.md` is written and Phase 10 is not started.

## Banja string list (starting point; list every string you actually ship in the EVAL)

"NITRO" on the tuk tuk, "HOOT", "OVERLAP", "OVERLAP!", "MERGE BACK", "KANJO AHEAD: PULL IN", "WAIT", "DIVIDED ROAD: NO OVERLAP", "NARROW ROAD: NO OVERLAP", the greyed reasons ("Kanjo", "Zone", "Divided", "Narrow", "Cooling", "Empty", "Wait"), the card lines and locked reasons ("Buy a Taxi first", "7 seats and up only", "Needs respect [n]", "No fares while you are out there"), "horn nitro" on the tuk tuk route card, and the screen-reader lines. All are proposed. Banja checks them before any public caption. The Phase 8 strings (in `EVAL-PHASE-8.md`) are also still waiting for Banja.

## Open items Phase 8 leaves for the coordinator (not Phase 9 work unless you are told so)

- The official Phase 8 econ sim is done (fix loop 1); nothing is owed there.
- Bazu's confirmation of the "Narrow road" drop number (proposed: 49).
- Ian's eyes on the pinch (the feel-check shots in `.build-logs/phase-8-screenshots/`), on h2b reading about 10% high in the sim, and on the first Taxi needing a fifth village trip when Headlights are bought first.

## Done when

Must-Pass 1 to 12 hold, SELF-EVAL is filled in `EVAL-PHASE-9.md`, a short entry is added to `NOTES.md` (rounds, test counts, "Codex: not run, the coordinator reviews"), the reports and screenshots are in `.build-logs/`, `REV8-DROP-DONE.md` is written, and you have stopped. If you are stuck for two rounds with no Must-Pass progress, write Blocked in NOTES.md and stop without claiming done.
