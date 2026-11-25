# NOTES: Matatu Rush

## Plan (single phase)
1. Simulation core (seeded, fixed step, read-only snapshot) 2. Audio synth 3. Procedural art and renderer 4. UI, input, accessibility 5. Playwright suite and evidence 6. Docs and self-eval.

## Status
- Phase 1 build complete, 2026-11-10. `node tests/run-tests.cjs`: 64/64 checks, console report clean.
- SELF-EVAL: see `SELF-EVAL.md`. All 8 Must-Pass pass, score 35/40 (threshold 34), Ship: yes as a prototype, rounds: 1 build, 0 fix.
- Codex: not run by the builder (brief says the coordinator reviews). Outcome pending.

## Decisions worth knowing
- Top-down four-lane road, one unit = one lane width, so the simulation is independent of screen size.
- Spawner guarantee: static blockers in a row plus bodas that would draw level with that row never exceed 3 of 4 lanes.
- Autopilot runs never write the best score.
- Recording uses CDP screencast plus system ffmpeg because Playwright's ffmpeg is not installed and nothing was downloaded.
- Playwright is borrowed from `/home/box/claude-kits/vendor/herk-edit-kit/node_modules/playwright`; nothing was installed.

## Fix/polish round 1 (2026-11-10)
- Scope: the two Codex UX nits (Start off screen at 320x568 and 844x390; banners over the road), feel polish, tests. `js/game.js` untouched.
- Skills actually loaded: gamedev-router, game-feel, game-ui-ux, pixelfx. Router result: custom Canvas 2D, no web-engine skill applies. See `SKILLS-USED.md`.
- `node tests/run-tests.cjs`: 81/81, run once after the edits. Console report clean.
- SELF-EVAL: 36/40 self-score, all Must-Pass pass, Ship yes as a prototype. Rounds: 1 build, 1 of 2 fix rounds used.
- Codex: not run by the builder this round, as instructed. Baseline review 35/40 pass; polish is unreviewed.
- Deliverables: `out/gameplay.mp4` (20.0 s, silent, cut from the 20.9 s demo), `out/matatu-rush.zip` (game files + README only).
- The older root `matatu-rush.zip` (05:59, includes logs and recordings) was left in place and is stale.

## Fix round 2 (2026-11-10)
- Scope: favicon only. HTTP serving logged two 404s for `/favicon.ico`; fixed with an inline `data:` PNG icon in `index.html`. No gameplay, art or CSS change.
- `node out/executor-qa/server-smoke.cjs`: exit 0, 0 console errors, no favicon request. `node tests/run-tests.cjs`: 82/82 (one static favicon check added).
- SELF-EVAL: unchanged at 36/40, all Must-Pass pass, Ship yes as a prototype. Rounds: 1 build, 2 of 2 fix rounds used.
- Codex: not run by the builder, as instructed; `out/codex-final*` untouched. Round 2 change is unreviewed.
- `out/matatu-rush.zip` rebuilt (same 9 files); `out/gameplay.mp4` re-cut from the re-recorded demo.

## Fix round 3 (2026-11-10)
- Scope: popup overlap bug, Buni visual QC items 1 to 7, audio-on proof. One combined round. `js/game.js` untouched (determinism check against the Node replay still passes). No new gameplay.
- Popups: `R.text` labels are laid out every frame, newest at its natural spot, older ones lifted clear (lift only grows). Labels are clamped to the road width. Fare and combo are still two labels, 0.6 lanes apart. Heavier dark outline on all of them.
- HORN READY! and HORN CHARGING no longer use the float path. `R.status` draws a tag in the right road-side gutter at 42 percent of screen height (two lines when the gutter is narrow).
- Portrait: lane unit is now min(W / 7.6, H / 8.6), so the road is about 53 percent of the width and shops show on both sides. On tall screens the matatu is capped at 12.7 lanes from the top so nothing spawns inside the view (spawn distance is 14).
- Pause and mute stack vertically when the right gutter is under 118 px. The combo chip moves into the left gutter. Banner on narrow screens is one line, no wider than the road.
- Title: five-tile icon row plus a How to play sheet (button, Esc or "Got it" closes). The long key list only shows on tall screens; the sheet always has it.
- Fonts: Barlow Condensed Black Italic (display, canvas) and Rajdhani (body) through @font-face with relative urls. Sprites and icons that bake text are rebuilt once fonts are ready.
- Audio: `A.steps` and `A.fired` counters (read-only via snapshot) show the sequencer and sfx really scheduled. Recording now carries the game's own audio.
- `node tests/run-tests.cjs`: 138/138, console report clean (0 errors, 0 warnings, 231 requests, all file://). Suite was run twice: the first run crashed in section 7 (seed 42 autostart demo did not reach 2340 ticks in 40 s) and had 8 false failures from an over-strict clip detector in the new layout checks. I could not reproduce the demo stall in isolation (three standalone runs were real time). I added Chrome anti-throttling launch flags and `bringToFront`; the second run passed. Root cause not proven.
- Codex: not run, as instructed. This round is unreviewed.
- Git: I made no commits. A commit `c500630 WIP round 3: Claude edits` by author "Fundi" appeared in the repo mid-session; it was not made by this session.
- Not done, by instruction: zip rebuild, `out/CODEX-*.md`, `out/HANDOFF.md`. The root `matatu-rush.zip` is stale.
- SELF-EVAL: Must-Pass all pass, score left at 36/40. See the round 3 note there.

## Phase 6: Headlights unlock, revision 8.3 (2026-11-12 and 13)
- Model: Claude Fable 5.2 (`claude-fable-5-2`), no paid key. Three sessions (two were cut off and resumed). Rounds: 1 build, 2 fix (layout), 1 harness fix. Codex: not run, the coordinator reviews.
- Built: `D.PARTS.headlights` (kind unlock, KSh 200, hub 1, Career-wide), `flags.headlights` with the inference for older saves, the `dayOnly` gate in `D.conditions`, Night lights "Needs headlights", the padlock row on the Trip tab and the Map. `MR.VERSION` 1.5.0, schema 1. `js/game.js`, `js/core.js`, `js/render.js` untouched. Spec and brief did not disagree.
- Tests: `node tests/run-tests.cjs` 598/598, exit 0 (529 earlier + 29 Node + 40 browser). Goldens 23/23. Reports in `.build-logs/phase-6-*`; `out/` restored.
- Test harness root cause and fix: the machine freezes for minutes; the game's frame time is capped at 0.1 s, so the sim loses that time while wall-clock waits expire. The harness now counts running time only and retries a Playwright call only when a freeze was seen. No timeout raised, no test skipped, no game change. Detail in `EVAL-PHASE-6.md` and `.build-logs/PHASE-6-DONE.md`.
- **Blocked: Must-Pass 11, the official econ sim.** The baseline run (no 8.x change) passes all nine windows but lists 10 replay problems from the earlier minibus and bus edit in `sim/design.cjs`. Per the brief this is not the builder's to tune, so no official feature run was made and `sim/out` is still 7.2. Scratch measurement: Headlights moves no window (Taxi 9.41 min in all three columns). Patch and output in `.build-logs/phase-6-sim-scratch/`. Returned to Bazu.
- Plan fold done in GAME-SYSTEM.md and the template (revision 8.3 block, 4.6, 5.11, 12.2, 12.3, 13.2, 14.1 Q44 to Q46, 11.12) and the roadmap drop 25 note. Originals in `.build-logs/phase-6-plan-orig/`.
- Deviation: code was built before the plan fold. `sim/out` was found missing after a session restart and recreated from the identical `sim/out-rev7.2` archive.
- SELF-EVAL: 11/12. Ship: not yet, awaiting Bazu on the sim and independent review of the code. Phase 7 not started; `.build-logs/BRIEF-PHASE-7.md` written.

## Phase 6 wrap-up (2026-11-14)
- Model: Claude Fable 5.2 (`claude-fable-5-2`), no paid key. Codex: the coordinator ran it (`.build-logs/codex-review-phase-6.md`, BLOCK on the harness); the producer did not run Codex and claims no verdict.
- Must-Pass 11: Ian decided on 13 November 2026, 7:25 PM EAT, to accept the 10 stale replay problems as a known baseline (`DECISIONS.md`, "Phase 6, Must-Pass 11"). The official Headlights run is in the plan's `sim/out` and `sim/out-rev8-p6/`: the same 10 problems, all nine windows equal to the baseline. GAME-SYSTEM 11.12 and the template now carry the official numbers and the baseline note. EVAL item 11 is marked as passing on that accepted baseline; item 12's Ship line is now the brief's wording.
- Codex blocking issue 1 fixed: the running-time clock takes off only freezes seen by an independent 100 ms heartbeat (a gap of more than 1 s between beats). A slow but healthy operation keeps its full cost.
- Codex blocking issue 2 fixed: no retries at all. Each Playwright page call is made once with Playwright's timer off and its own budget enforced in running time, so no budget is renewed and nothing has to be safe to repeat.
- Three harness self-checks added (section 0g). No assertion dropped, no budget raised. Goldens 23/23.
- One game fix found by the wrap-up runs: `P.snapshot()` returns null instead of throwing when the test API is read before `boot()` has loaded Career (`js/progress.js`; one new Node check in 0f).
- Tests (the producer's recorded run): `node tests/run-tests.cjs` 602/602, exit 0, through 6 machine freezes. Node files alone: 23, 49, 46, 54, 47, 30. `git status -- out/` is empty.
- Runs that did not count (logs kept in `.build-logs/phase-6-wrap-run-tests-attempt*`): a too-strict new self-check (600/601), Chrome aborting itself, and the snapshot race above.
- SELF-EVAL: 12/12 (item 11 by Ian's decision). Ship: phase 6 only, awaiting independent review. No commit. Phase 7 not started; `.build-logs/BRIEF-PHASE-7.md` reviewed and updated.

## Phase 7: Respect and pimping remainder, revision 8 (2026-11-14 and 15)
- Model: Claude Fable 5.2 (`claude-fable-5-2`), no paid key, one session. Rounds: 1 build, 2 small fix rounds (layout at 320x568 and 844x390; a negative arc radius in the new cabin art on the smallest canvas). Codex: not run, the coordinator reviews.
- Built: the Melody horn (`hoot2`) on sale for the 14-seater van (2.0% of the van price = KSh 2,800, +2 Respect, needs the Two-tone hooter on that vehicle and Respect 450; never sold for the tuk tuk, Taxi or MPV); the Settings sheet for low volume kits and reduced flash (`P.setSetting`, one write per change, refused when stale; opened from the Crew tab and from the pause sheet of a real Career trip); the kit preview (`Art.cabin`, a cabin view in the parts header for interior trim, the sound install and charging ports; a hooter style plays once), also for a vehicle that is not owned or is impounded ("Preview kits", preview only). `MR.VERSION` 1.6.0, schema 1, no new save field. `js/game.js`, `js/core.js` and `js/render.js` untouched.
- Spec against brief, the one recorded exception: the Melody horn ships here with drop 19, not with drop 33 Looks as REV8-RESPECT.md section 7 lists it. That is the packaging choice written in BUILD-PLAN.md, not a change to the kit rules. Nothing else disagreed.
- Recount from `js/data.js`: 430 Respect from vehicles and routes, 38 from the other kits on sale (tuk tuk 3, Taxi 8, MPV 11, van 16), 470 with the Melody horn. So Respect 450 needs at least 20 kit points and little dent, as the plan says.
- Tests: `node tests/run-tests.cjs` 678/678, exit 0 (602 earlier + 33 Node in 0h + 43 browser in 14). Goldens 23/23, none re-recorded. Reports in `.build-logs/phase-7-*`, screenshots in `.build-logs/phase-7-screenshots/`; `out/` restored.
- Earlier tests edited, each with a comment: five version strings, the two "Melody horn never sold" checks (phase 5 and 6 Node), and the phase 5 browser check that the impounded van had no parts button (it now has "Preview kits").
- Econ sim: not run, as the brief says. `sim/out`, `sim/design.cjs` and `sim/econ-sim.cjs` are byte for byte what they were (sha256 before and after in `.build-logs/phase-7-sim-out-before.sha`). The static check "with the Melody horn owned, no gate in the reference path moves" is in 0h.
- Plan fold done in GAME-SYSTEM.md and the template (13.2: the Melody horn moves to drop 19, the settings control and the kit preview are noted; 4.6: two new paragraphs) and the roadmap (drop 4 "Taxi", drops 19 and 33). Originals in `.build-logs/phase-7-plan-orig/`.
- Deviation: the code was built before the plan fold. A settings change from the pause sheet is the first write that can happen while a trip is paused (settings only; the brief asked for the pause sheet).
- Lesson: `pkill -f <text>` also kills the shell that runs it; one edit was lost and applied again. Kill runners by PID.
- SELF-EVAL: 12/12 in `EVAL-PHASE-7.md`. Ship: phase 7 only, awaiting independent review. No commit. Phase 8 not started; `.build-logs/BRIEF-PHASE-8.md` written.

## Phase 8: Rural lanes, revision 8.1 (2026-11-15)
- Model: Claude Fable 5.2 (`claude-fable-5-2`), no paid key, one session. Rounds: 1 build, 3 small fix rounds found by the new Node tests (entities a fraction inside a narrowing window; a rider finishing a change into a closing lane and the sign event 0.15 units late; the move off the verge too close behind a rider). Codex: not run, the coordinator reviews.
- Built: rural Career roads (h1a `3n3`, h1b `nn3`, x12 `nn33`, h2b `3nnn`) are 3 lanes with signposted 2-lane pinches. The lane table and density are validated and deep-frozen in `MR.buildRunConfig` (`lanes`, `laneDensity`), neutral when null and exactly neutral at 4 lanes. Sim: lane count by distance, the n - 1 cap, the density of section 6, the pinned safe lane, booms on 3 lanes (a 1-lane boom only with the safe lane in the middle), no checkpoint on 2 lanes or in a narrowing window, cyclists keep left, the wait on the verge with no forced merge, the whole-window yield zone shift, the narrow, laneEnd, widen, merge, verge and pulloff events, additive snapshot fields, an autopilot that sees a closing lane. Art: the road n lanes wide, taper hatching and chevron boards, hatched verge, a narrow bridge, a road cutting or a market street, the signs, all drawn again over the night darkness. `MR.VERSION` 1.7.0, schema 1, no new save field. `js/core.js` untouched.
- Launch limit against the brief: the launch message said "Do not touch sim/design.cjs, sim/econ-sim.cjs or sim/out". The brief's Step 2 (the official econ sim) needs all three, so the launch message won and the official run was not made.
- Spec against brief: no disagreement found. Three additions beyond the spec's wording, all on the safe side and mirrored in the plan harness: 1.5 unit pads on the stretches where the ending lane gets nothing new and the safe lane is pinned; no rider finishes a lane change into a closing lane; the clear-alongside test of the wait on the verge counts a rider moving into the merge lane and keeps one second of closing distance ahead.
- **Blocked: Must-Pass 11, the official econ sim** (by the launch limit, not by a failed window). Scratch measurement on a copy of the plan sim, full run, strict path: all nine windows inside their bounds (Taxi 9.66, Murang'a town 20.14, van 90.63, Nairobi 116.44, minibus 175.19, Nakuru 271.34, bus 315.27, Mombasa 430.57, h9b 442.98 minutes), exactly the 10 accepted problems, the in-run 4-lane career equal to the Headlights run. Rural earnings 102.0% of four lanes on the mean (h2b +10.3%), checkpoints 98.6%. Patch and output in `.build-logs/phase-8-sim-scratch/`. The lane patches are in the plan's `sim/harness.cjs` (a no-op without a lane map). Returned to Bazu.
- Plan fold done in GAME-SYSTEM.md and the template (revision 8.1 notes, 5.8, 5.9, 5.10, 6.3, 13.1, 13.2, 14.1 Q47, 14.2, 11.13 as a scratch measure). The "Narrow road" drop is proposed as drop 49, for Bazu to confirm; the roadmap file is not edited. Originals in `.build-logs/phase-8-plan-orig/`.
- Tests: `node tests/run-tests.cjs` 722/722, exit 0 (678 earlier + 32 Node in 0i + 12 browser in 15), through 15 machine freezes. Reports in `.build-logs/phase-8-*`, screenshots in `.build-logs/phase-8-screenshots/`; `out/` restored. Goldens 23/23, none re-recorded. `node tests/career8-node.cjs` 32/32, browser section 15 12/12.
- Earlier tests edited, each with a comment: six version strings; AC-9 in `tests/career6-node.cjs` re-recorded (the four-trip village path now earns KSh 12,073, and with Headlights bought first the wallet is KSh 49 short of the Taxi after trip 4); the two zone equality checks (phase 3 and phase 6) now compare after the lane shift; the two "untouched files" checks pin `js/core.js` only; the two "nothing from 8.1" scope lines; the phase 7 table hash leaves the lane tag out. The h1a trip cash and the h1b inspection counts the brief expected to move did not.
- Deviation: the code was built before the plan fold. No route card line about narrow roads was added (the card has no spare line).
- Lesson: `pgrep -a node` missed a live sim and a second one was started on top of it; the older was killed and only the last run is used. Find jobs with `ps -eo pid,etimes,args`.
- SELF-EVAL: 11/12 in `EVAL-PHASE-8.md`. Ship: not claimed; phase 8 only, awaiting the official sim (or Bazu's decision on the scratch run) and independent review. No commit. Phase 9 not started; `.build-logs/BRIEF-PHASE-9.md` written.

## Phase 8 fix loop 1 (2026-11-15 and 16)
- Model: Claude Fable 5.2 (`claude-fable-5-2`), no paid key. Codex: the coordinator ran it (`.build-logs/codex-review-phase-8.md`, HOLD at 11/12: the official econ run owed, no blocking code defect); the producer did not run Codex and claims no verdict.
- Must-Pass 11: the coordinator lifted the launch limit for this step. The lane patch was applied to the plan's `sim/design.cjs` and `sim/econ-sim.cjs`, and the official run was made once, in full: `quick` false, all nine windows inside their unchanged bounds (Taxi 9.66, Murang'a town 20.14, van 90.63, Nairobi 116.44, minibus 175.19, Nakuru 271.34, bus 315.27, Mombasa 430.57, h9b 442.98 minutes), exactly the 10 accepted stale replay problems and no other. It equals the scratch run in every field except the timestamp. Output in `sim/out` and `sim/out-rev8-p8/`. GAME-SYSTEM 11.13 and the revision 8.1 notes (and the template) now say official.
- Codex nit fixed: the stress-test name in `tests/career8-node.cjs` no longer says "loses no combo". It asserts no heart lost, no fare lost and no combo broken, and reports the combos that timed out on their own timer during a wait (12 in 400 scripted trips). The combo timer is not paused on the verge; that is now a known limit in the EVAL, for a decision.
- Codex nit fixed: the SELF-EVAL no longer says "the same 122 lines"; the added text is the same in both plan files and only blank-line placement differs.
- Not taken up (minimal scope): a browser fixture for the "WAIT ON THE VERGE" chip.
- Tests: `node tests/run-tests.cjs` 722/722, exit 0, once more, through 17 machine freezes (`.build-logs/phase-8-run-tests-fix1.log`). `out/` restored. No game file changed in the fix loop.
- SELF-EVAL: 12/12. Ship: phase 8 only, awaiting independent review. No commit. Phase 9 not started.

## Phase 8 fix loop 2 (2026-11-16)
- Model: Claude Fable 5.2 (`claude-fable-5-2`), no paid key. Codex: the coordinator ran loop 2 (`.build-logs/codex-review-phase-8-loop2.md`, BLOCK on item 5 only); the producer did not run Codex and claims no verdict.
- The blocker: the combo timer kept running during the wait on the verge, so 12 combos ran out in the scripted stress trips, against the spec (rule 4.2.2 and the occupied-merge test row: no heart, fare or combo lost). My 12/12 after fix loop 1 was wrong; I had filed this as a known limit.
- Fixed in the game: the combo timer is paused while `g.verge` is true (one condition in `g.step`, beside the yield zone pause). Classic and every run without a lane table are untouched: goldens 23/23, none re-recorded.
- Fixed in the plan harness: `sim/harness.cjs` holds the combo timer on every step the vehicle is on the verge. Fidelity seeds still replay. The apply script and the patch in `.build-logs/phase-8-sim-scratch/` reproduce it.
- Test strengthened: the stress check in `tests/career8-node.cjs` fails on any combo ending during a wait, timer expiry included, and on any movement of the timer. Result: 0 combos ended, 0 timer movement over 2,123 waited steps with a combo running (400 trips, 255 waits past the run-off).
- Official econ sim run again, in full: `quick` false, all nine windows unchanged and inside their bounds, exactly the 10 accepted stale replay problems and no other. It equals the fix loop 1 run in every field except the timestamp. `sim/out` and `sim/out-rev8-p8/` hold it; GAME-SYSTEM 5.8 and 11.13 (and the template) are updated.
- Tests: the first full-suite attempt was lost to a Chrome abort at 493 passes, 0 failures (log kept). The first retry: `node tests/run-tests.cjs` 722/722, exit 0, through 16 machine freezes (`.build-logs/phase-8-run-tests-fix2.log`). `out/` restored.
- The combo-timer known limit is removed from the EVAL and from the Phase 9 brief. Still not taken up: a browser fixture for the "WAIT ON THE VERGE" chip.
- SELF-EVAL: 12/12. Ship: phase 8 only, awaiting independent review. No commit. Phase 9 not started.


## Phase 9: Tuk tuk nitro and overlap, revision 8.2 (2026-11-16)
- Model: Claude Opus 5.5 (`claude-opus-5-5`), `--model opus`, no paid key, taking over from Fable. Codex: not run, the coordinator reviews; no verdict claimed.
- Built: the tuk tuk Nitro boost (locked "Buy a Taxi first"; 1.5 to 2.25 s at x1.3) and overlap for the MPV and the van (its own track, automatic pull-in, no stay-out, no fifth offence): the frozen `overlap` config, the state machine with both end paths, target choice and per-tick revalidation, extension, emergency wait, pocket hold, every deadline row; the Overlap card and `up.ovl`; the button, keys O, S and Down, the strip, oncoming render-only traffic, arrow, bar, hazards, chime, pan. `MR.VERSION` 1.8.0.
- Spec against brief: no disagreement found. Readings beyond the spec's wording (all safe side, in the build and the plan harness alike): `merge` read as the 14 unit detection distance; a checkpoint is a deadline from its spawn row (6.2: raise the detection distance before losing the margin); the ending lane is barred before a sign only when the narrowing is the deadline; only the nearest boom bars lanes; two steps of margin in the deadline pick; a new greyed reason "Stage" for the terminus rule.
- Bugs found by the tests and the sim, fixed: (1) a boom just before a narrowing sign left only the ending lane open and the pull-in barred it, so the vehicle held for ever (found by the 200-trip Node sweep); (2) two booms in view (a chicane) barred every lane together, holds of minutes in the official career (found by the official sim's hold counter). Both fixed in `js/game.js` and `sim/harness.cjs`, with tests.
- Official econ sim: the fourth launch counts (one failed to load, one killed after a harness fix, one valid but with the chicane holds; logs kept). `quick` false, all nine windows inside unchanged bounds, exactly the 10 accepted problems (same text as Phase 8), the Phase 8 career replayed exactly without the features. h9b 442.98 to 454.00 minutes (+2.5%; +7.9% on the second seed base). Output in `sim/out` and `sim/out-rev8-p9/`. Plan folded (revision notes, 3.1, 3.4, 4.1, 4.6, 5.8, 5.10, 6.3, 7.6, 11.14, 12.2, 13.1, 14.1 Q48 and Q49, 14.2); `build-doc.cjs` not run.
- Tests: `node tests/run-tests.cjs` 756/756, exit 0 (722 earlier + 26 Node in 0j + 8 browser in 16). Reports in `.build-logs/phase-9-*`, shots in `.build-logs/phase-9-screenshots/`; `out/` restored. Earlier tests edited with comments: version strings, the "nothing from 8.2" scope checks, the `g.lane` code check (plus the two named overlap paths), the tuk tuk sanitize key, the phase 5 tuk tuk card checks, the phase 7 table hash.
- Not asked before the run (non-interactive): whether Bazu keeps overlap out of the reference career; the spec's default (buy it) was used.
- Lesson: the plan sim loads its files at launch; finish the build checks that mirror the harness and run `--quick` on a /tmp copy before the official launch.
- SELF-EVAL: 12/12 in `EVAL-PHASE-9.md`. Ship: phase 9 only, awaiting independent review. No commit. Phase 10 not started; `.build-logs/REV8-DROP-DONE.md` written.


## Revision 8.4 Respect gating, phase R1: data, meter, gates, old-save credit (2026-11-17)
- Model: Claude Fable 5.2 (`claude-fable-5-2`). Phases: R1 data and save layer (this), R2 play awards with HUD chip and result lines, R3 Depot and Crew wording, test mode, version, R4 sim and tarball. Plan for R2 to R4: `.build-logs/PLAN-REV8-4-R2.md`. EVAL: `EVAL-REV8-4.md` (risk high).
- Built (`js/data.js`, `js/progress.js` only): the 8-tier ladder with glosses, `D.PLAY` (data only), `D.partGate` and `D.kitGate` (spec 5.3 to 5.6), the meter with play and carried, the gate value, additive save keys, the old-save credit as a sanitize rule (nothing written on load), the Respect gate on every part tier, kit and extras tier, card fields `needRespect`, `rank`, `have`, `toGo`.
- Codex: round 1 fix-list (1 must-fix: `P.buyKit` on an extras tier took cash and stored nothing, a phase 5 defect), round 2 pass (`.build-logs/codex-review-rev8-4-R1.md`, round 1 in `-round1.md`). Fresh-context pass: no must-fix.
- Tests: `node tests/run-tests.cjs` 819/819, exit 0 (793 earlier + 26 in 0k, `tests/respect1-node.cjs`). `out/` restored. Two runs did not count (one stopped for the Codex fix, one 815/819 on a stale 6-rank assertion).
- Deviations: credit applied in the working copy and stored with the next write (no write on load); level reason before Respect on the Overlap card (spec 7.3).
- SELF-EVAL: 10/10. Ship: no, R1 must not ship without R2 (gates live, nothing earns play yet). R2 not started.
