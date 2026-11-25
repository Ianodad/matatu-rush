# Brief: Phase 8, Rural lanes (revision 8.1)

You are the producer for Phase 8 of Matatu Rush, the third build phase of the revision 8 drop. Working directory: `/workspace/matatu-rush-build`. You may also edit the plan files under `/workspace/matatu-rush-plan` that this brief names.

Written by the Phase 7 producer (Claude Code, Fable 5.2, `claude-fable-5-2`) on 14 November 2026, Africa/Nairobi, from section 7 of `/workspace/matatu-rush-plan/REV8-NEXT-PHASE-PLAN.md`. Phase 8 was not started. The coordinator has said Opus may take over from here; the rules below apply to whichever model runs the phase.

## Read this before anything else: where Phase 7 ended (handoff, 14 November 2026)

Phase 7 (Respect and pimping remainder, revision 8) is built and tested in the working tree, on top of the Phase 6 commit `e59b19a`. Check `git log -1` and `git status` to see whether the coordinator has committed it yet. Short status: `EVAL-PHASE-7.md` (SELF-EVAL) and the Phase 7 entry in `NOTES.md`.

- Tests: `node tests/run-tests.cjs` 678/678, exit 0 (the producer's recorded run of 15 November 2026, through 14 machine freezes; log and reports in `.build-logs/phase-7-*`). Goldens 23/23. `node tests/career7-node.cjs` 33/33.
- `MR.VERSION` is `1.6.0`. Phase 8 makes it `1.7.0`. Schema is still 1.
- The econ sim was not run in Phase 7 and `sim/out` is untouched: it is still the official Headlights run, with a fixed copy in `sim/out-rev8-p6/`. That copy is the baseline Phase 8 measures against.
- Ian's decision of 13 November 2026, 7:25 PM EAT, still stands (`DECISIONS.md`, "Phase 6, Must-Pass 11"): every sim run lists 10 stale replay problems, accepted as a known baseline. **An eleventh problem blocks.**

If you are started, check first:

- `git status` and `git log -1`. If Phase 7 is not committed, its edits are in the working tree (`js/data.js`, `js/progress.js`, `js/audio.js`, `js/art.js`, `js/main.js`, `css/style.css`, `index.html`, tests). Build on them; do not revert them.
- `node tests/sim-golden.cjs` gives 23/23, `node tests/career6-node.cjs` 30/30 and `node tests/career7-node.cjs` 33/33.
- `tests/career6-node.cjs` and `tests/career7-node.cjs` pin the sha256 of `js/game.js`, `js/core.js` and `js/render.js` as "untouched". Phase 8 changes `js/game.js` and `js/render.js` on purpose. Those two checks become wrong by a Phase 8 rule: reword them to pin only what Phase 8 still leaves alone (for example `js/core.js`, if you do not touch it), with a comment, and drop no other assertion. `tests/career7-node.cjs` also pins the sha256 of `tests/sim-golden.cjs` (no golden re-recorded): keep that one true.

Model: Ian authorised Fable 5.2 for this drop (12 November 2026, 1:31 PM Africa/Nairobi, via Bazu), and the coordinator may launch Opus instead. Use the model you are launched with, never a paid API key (`env -u ANTHROPIC_API_KEY claude --dangerously-skip-permissions --model <model>`), and record the model you actually ran in SELF-EVAL.

One phase per run: stop when this phase is done. Before stopping, write `.build-logs/BRIEF-PHASE-9.md` from section 8 of `REV8-NEXT-PHASE-PLAN.md`. Do not start Phase 9.

Do not commit, push, add a remote, deploy or post. Do not run Codex (the coordinator reviews) and do not invent a Codex verdict. Do not amend earlier commits.

### Things Phases 6 and 7 learned that will bite Phase 8

1. **This machine freezes for minutes at a time, and Chrome sometimes aborts after a long freeze.** The test harness survives the freezes (`tests/run-tests.cjs`: a 100 ms heartbeat, `activeNow`, `activeClock`; every Playwright page call is made once with its timeout counted in running time). In new browser tests use the `sleep`, `waitFor` and `activeClock` helpers passed in `h`; never write a `Date.now()` deadline loop, never hold the event loop with synchronous work for more than a second once the heartbeat runs, and call `watch(page, label)` on every page you open. If a run dies with "Target page, context or browser has been closed", check `dmesg` for a Chrome fatal signal, save the log and run again.
2. **Never run two suites at once, and never read an old log.** Delete the log file before you start a run, then poll for its `exit` line. Check `pgrep -a node` first.
3. **Do not stop a runner with `pkill -f <text>`.** The pattern also matches the shell that runs the command, which then kills itself before the rest of the line runs (Phase 7 lost an edit that way). Kill by PID, or use an anchored pattern such as `pgrep -f '^/usr/local/lib/nodejs/node /tmp/p8run'`.
4. **Run long jobs in the background.** A foreground command that passes ten minutes can end the session. The official sim takes about 27 minutes of CPU.
5. **New long Node-only test sections go before the harness self-check.** Section 0g (the harness self-check) must stay just before the browser launch, and the heartbeat starts just before it. Phase 7 put its Node section (named 0h) between 0f and 0g for that reason. Put a Phase 8 Node section (0i) in the same place.
6. **The `/tmp` runner for one browser section.** Copy `tests/run-tests.cjs` up to `if (require.main !== module)`, point `ROOT` at the repo and `OUT` at a `/tmp` folder, make the `require('./` paths absolute, call `startHeartbeat()`, launch Chrome with `channel: 'chrome'` and the anti-throttling flags, and call one section with `{ check, watch, snap, waitFor, drive, keySteer, fontAudit, fontsReady, sleep, activeClock, URL, OUT }`. The Phase 7 section runs in about 100 seconds this way. Run the earlier browser sections the same way after any CSS or layout change, before the one full run.
7. **Tight layouts, measured in Phase 7.** The Trip tab route card and the Map route detail have no spare line at 320x568 and 844x390 (fullest states: both risk toggles on, the first rain notice, the "drive unlicensed" offer). A route card line about narrow roads, or a longer banner, must be checked there. The Base parts view is as tight: a tiered part's buy confirm step already scrolls by 30 px at 320x568 and 13 px at 844x390 in one state (the Taxi, Boot box and amp, as measured on the Phase 6 commit); Phase 7 did not make that worse and removed the "now to next" line from kit confirm steps to keep its own card inside the screen.
8. A save without `flags.headlights: 1` is day-only. Any fixture that needs a night, dawn or dusk trip from a save sets `flags.headlights: 1`. Seed-search loops get a limit. Preview trips (`?trip=`) roll as if Headlights is owned. Lit chevrons at night need such a fixture.
9. `P.partCard(vid, 'headlights')` returns a card of kind `unlock`; code that walks `D.PARTS` must not assume `tiers` or `pct`. From Phase 7 the parts view also opens for a vehicle that is not owned (`save.vehicles[vid]` is undefined there) and for an impounded one, as preview only.
10. From Phase 7 a settings change is the one write that can happen while a trip is paused (`P.setSetting`, the pause sheet of a real trip). The run result still goes out as its own single write. Tests that count writes during a trip should not open the Settings sheet.
11. `/tmp` and even parts of the plan folder were wiped between sessions. Keep backups of plan files under `.build-logs/` as well as `/tmp`.
12. `out/` holds tracked files and old review files. After a full run: copy the reports to `.build-logs/`, move the untracked `out/career*/` folders there, then `git checkout -- out/`. Never delete `out/CODEX-ROUND3.md`, `out/HANDOFF.md`, `out/claude-fix-3*.log` or `out/codex-round3-qa/`.

## Read first

1. `/workspace/matatu-rush-plan/DECISIONS.md` (8.1 Q1 is closed: h5b, h6b and h8b stay 4 lanes)
2. `/workspace/matatu-rush-plan/REV8-1-LANES.md` (the spec: sections 3 to 6, the test plan in 8, the steps in 9) and `REV8-1-REVIEW.md` (the written rules of fix loop 1 and the three non-blocking nits)
3. `/workspace/matatu-rush-plan/REV8-NEXT-PHASE-PLAN.md` (section 7 is this phase; section 3 is the official sim rule, which applies in full)
4. `/workspace/matatu-rush-build/BUILD-PLAN.md` (the revision 8 drop, the standing limits)
5. `/workspace/matatu-rush-build/EVAL-PHASE-6.md` and `EVAL-PHASE-7.md` (what shipped, known limits)

Where this brief and the spec disagree, the spec plus DECISIONS.md wins. Say so in NOTES.md.

## Where the build stands (after Phase 7)

`MR.VERSION` 1.6.0, schema 1. Hubs 1 to 3; tuk tuk, Taxi (id `car`), 7-seater MPV, 14-seater van. Every road is 4 lanes (`MR.LANES === 4`). The rural routes in the build are h1a, h1b, x12 and h2b; b2k is plan data only and gets its lane tags when it is built.

Phase 7 added: the Melody horn (`hoot2`) on sale for the van (Hooter 1 on that vehicle, Respect 450), `P.setSetting` and the Settings sheet (low volume kits, reduced flash; Crew tab and the pause sheet of a real trip), the kit preview (`Art.cabin`, a cabin view in the parts header; a hooter style plays once), `D.KIT_VIEW`, `D.SETTINGS`, and the parts view for vehicles that are not owned or are impounded (preview only). It touched no sim file.

## Hard limits

- Scope is revision 8.1 only: `REV8-1-LANES.md` sections 3 to 6 under the written rules of fix loop 1. No h5b, h6b or h8b change (4 lanes, DECISIONS.md). No whole 2-lane segment. No town, trunk or highway change. No fare, price, fine, licence or vehicle size change. No minibus or bus work. Nothing from revision 8.2 (tuk tuk nitro, overlap), Nairobi, the workshop, Looks or story. No new kit.
- Classic Rush untouched. The 23 golden hashes stay identical and none is re-recorded. A missing, empty or neutral run config (with `lanes: null`) still replays v1.0.0 bit for bit. A 4-lane lane table equals `lanes: null` event for event.
- The strict path only: wait on the verge with no forced merge, the strict 1-lane boom rule, whole-window yield zones, the checkpoint weight x1.15. Never the first harness's fallbacks.
- Schema stays 1. Additive fields only. Nothing is written on load.
- The rank-2 vehicle is "Taxi" to the player; its id stays `car`.
- No typographic en or em dashes and no curly quotes in anything you write. No secrets in files or logs. No installs.
- Do not write to `/workspace/fable-game` (the sim reads it; it is read only).
- `/workspace/matatu-rush-plan` is not a git repo. Copy every plan file to `/tmp/plan-orig-p8/` and to `.build-logs/phase-8-plan-orig/` before you edit it.
- Do not edit `REV8-*.md` or `DECISIONS.md`.

## Step 0: write the EVAL

Create `EVAL-PHASE-8.md` before any code: the Must-Pass list below word for word, `Risk: medium` at least (the determinism path in `js/game.js`; ask the coordinator if it should be high), threshold 12/12, and an empty SELF-EVAL in the Phase 7 form.

## Step 1: build it (steps 8.1-A to 8.1-D of the spec, section 9)

1. **8.1-A, sim and config** (`js/game.js`, `js/core.js` only if needed). Frozen config: `lanes` (null, or `count`, `pinches`, `warn`, `taper`, `runoff`) and `laneDensity`, validated and deep-frozen in `MR.buildRunConfig`. Neutral when null. Exactly neutral at 4 lanes. Lane count by distance, the n - 1 cap, the weights and caps of section 6, the safe-lane pin, booms on 3 lanes (a 1-lane boom only with the safe lane in the middle), no checkpoint on 2 lanes or in a narrowing window, cyclists keep left, the wait on the verge with no forced merge, the whole-window yield-zone shift, narrowing events, additive snapshot fields, an autopilot that sees a closing lane. Run `node tests/sim-golden.cjs` after every edit here.
2. **8.1-B, road art** (`js/render.js`, `js/art.js`). Road `n * u` wide, verge, taper hatching, run-off, pinch art (fictional bridge, cutting, market street), signs, lit chevrons at night. Layout checks at the four test sizes.
3. **8.1-C, data and copy** (`js/data.js`, `js/main.js`, `index.html` if a label is added). Lane tags from section 3.3: h1a `3 n 3`, h1b `n n 3`, x12 `n n 3 3`, h2b `3 n n n`. The run config built from them. The sign and banner lines, any route card line about narrow roads, the screen-reader lines. `MR.VERSION` 1.7.0.
4. **8.1-D, tests.** New `tests/career8-node.cjs` and `tests/career8-browser.cjs`, wired into `tests/run-tests.cjs` as sections 0i and 15. Every row of the test table in section 8 of the spec. Career tests that pin rural trip outcomes (for example the h1a trip cash in `tests/career-node.cjs` and the h1b inspection counts in `tests/career4-node.cjs`) are re-recorded with a note per test in the build log. Classic four-lane tests stay as Classic tests. No golden hash is re-recorded. A human feel check of a pinch in the tuk tuk, the Taxi and the endorsed van, by day and at night, is done on shots and noted as still needing Ian's eyes.

## Step 2: the econ sim (official re-run: required)

Follow section 3 of `REV8-NEXT-PHASE-PLAN.md` in full. In short: port the scratch patches into `sim/harness.cjs` with the strict path only, add the lane tags to `sim/design.cjs`, add the 1-lane boom to the static checks, then one full `node sim/econ-sim.cjs` from the plan folder, in the background, never `--quick` for evidence, never two at once. The baseline is `sim/out-rev8-p6/`. The run counts when `quick` is false, all nine windows pass with unchanged bounds, and `problems` holds exactly the 10 accepted stale replay problems and nothing else. Copy `sim/out` to `sim/out-rev8-p8/` afterwards. The build's tests `require` `sim/design.cjs` live, so run them again after that edit.

Scratch expectation, not a promise: all nine windows pass, rural earnings near 99.4% of 4 lanes, first Taxi about 0.3 minutes later on the six-seed mean. Check h2b (it read high in the scratch run) and the rural catch rate per offence run. If a window fails or an eleventh problem appears: stop, write Blocked in NOTES.md, return to Bazu. Change no price, fare, fine, window bound, licence list or vehicle stat to make a run pass.

## Step 3: fold the slice into the plan

In `GAME-SYSTEM.md` and `sim/GAME-SYSTEM.template.md`: 5.8, 5.9, 5.10, 6.3, 13.1, 13.2 (the "Narrow road" drop; its number is proposed by you and confirmed by Bazu), 14.1 (Q1 closed), 14.2 (the generalised open-lane guarantee, Classic's four lanes kept), and a new 11.x with the measured numbers from `result.json`. Do not run `sim/build-doc.cjs` unless you have made it safe as section 3 rule 8 describes.

## Step 4: tests

- All earlier checks pass (Phase 7 full run: 678/678). Earlier tests are edited only where a Phase 8 rule makes one wrong (the rural outcome pins, the "untouched file" hashes, version strings 1.6.0 to 1.7.0); comment each edit; drop no assertion.
- `node tests/sim-golden.cjs` early and often: 23/23.
- One full `node tests/run-tests.cjs` at the end, in the background. Copy the log, `out/test-report.json` and `out/console-errors.json` to `.build-logs/phase-8-*`, move `out/career*/` shots to `.build-logs/phase-8-screenshots/`, then `git checkout -- out/`.

## Must-Pass (copy into EVAL-PHASE-8.md; 12/12 to pass)

1. `MR.VERSION` is `1.7.0`. Schema stays 1, additive fields only. Phase 4 to Phase 7 saves still load, and nothing is written on load. Everything Phases 5 to 7 shipped still works. Nothing from revision 8.2, Nairobi, the minibus, the bus, the workshop, Looks or story is shipped. h5b, h6b and h8b are not narrowed.
2. Classic and goldens. The 23 golden hashes are identical and none is re-recorded. A missing, empty or neutral config replays v1.0.0 bit for bit. A 4-lane lane table equals `lanes: null` event for event. Classic's four-lane copy and tests are kept.
3. Frozen config. `lanes` and `laneDensity` are validated and deep-frozen in `MR.buildRunConfig`, neutral when null; a mutation throws; a run never reads a lane count from outside the config; the snapshot fields are additive.
4. The open-lane guarantee at n - 1: on 3 lanes no static blocker in the safe lane, at most 2 static blockers, no entity in a lane that does not exist, cyclists keep left; on a 2-lane pinch at most 1 blocker and no checkpoint.
5. Narrowings. Warning at least 30 units and 3.0 s before the taper, by day and at night. Zero hits caused by a merge over 200 trips. The merge-lane-occupied case, held through run-off expiry, with no forced merge, on every licensed class and the endorsed van. The widening event, and an empty new lane.
6. Checkpoints and zones. No boom on 2 lanes or in a narrowing window; a 1-lane boom only with the safe lane in the middle; checkpoints per trip within 15% of the 4-lane figure. No yield zone overlapping a narrowing window, whole interval, rain on and off.
7. Traffic and replay. Every lane covered by moving traffic at most 0.15% of driving time. Replay identical twice in Node and once in the browser. Hitbox checks for the four built classes.
8. Screens. The road art, signs and chevrons at 320x568, 844x390, 390x844 and 1280x720, by day and at night; any new text at least 14 px; no typographic dashes; the Trip tab and Map layouts still fit in their fullest states.
9. Lane tags and copy: h1a `3 n 3`, h1b `n n 3`, x12 `n n 3 3`, h2b `3 n n n`; the sign, banner and screen-reader lines; "Taxi" wherever a rural route card names the rank-2 vehicle.
10. Tests: `node tests/run-tests.cjs` passes in full, including every earlier check (edited only as Step 4 allows, each re-record noted) and the new Phase 8 checks. Reports are in `.build-logs/phase-8-*`, and `out/` is restored.
11. The official econ sim: one full run with the strict path, all nine windows inside their unchanged bounds, exactly the 10 accepted problems, output in `sim/out` and `sim/out-rev8-p8/`. The plan slice is folded (5.8, 5.9, 5.10, 6.3, 13.1, 13.2, 14.1, 14.2, a new 11.x). `/workspace/fable-game` was not written, and `REV8-*.md` and `DECISIONS.md` were not edited.
12. SELF-EVAL is filled: the model actually run, test counts, the nine window minutes for the baseline and for lanes, every re-recorded test, every new or changed visible string for Banja, known limits, score out of 12, and "Ship?: phase 8 only, awaiting independent review". No commit, no push, no Codex verdict claimed. `.build-logs/BRIEF-PHASE-9.md` is written and Phase 9 is not started.

## Banja string list (starting point; list every string you actually ship in the EVAL)

- The "road narrows" and "lane opens" sign text and banner lines.
- Any route card line about narrow roads.
- The screen-reader lines for a narrowing, a merge, a wait on the verge and a widening.
- "Taxi" wherever a rural route card still says "Shared car".

All are proposed. Banja checks them before any public caption.

## Done when

Must-Pass 1 to 12 hold, SELF-EVAL is filled in `EVAL-PHASE-8.md`, a short entry is added to `NOTES.md` (rounds, test counts, "Codex: not run, the coordinator reviews"), the reports and screenshots are in `.build-logs/`, `BRIEF-PHASE-9.md` is written, and you have stopped. If you are stuck for two rounds with no Must-Pass progress, write Blocked in NOTES.md and stop without claiming done.
