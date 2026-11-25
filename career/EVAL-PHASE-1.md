# Evaluation of Matatu Rush build, phase 1

Date: 11 November 2026, afternoon, Africa/Nairobi (UTC+3).
Workspace: `/workspace/matatu-rush-build` only. Specification: GAME-SYSTEM revision 7.2.
No push, deploy, post or paid spend is authorised.

## Must-Pass

Any fail is a reject. Score 10/10 to pass.

1. `g.start(seed, autopilot, config)` is implemented in `js/game.js`. The two-argument form still works. Defaults equal today's constants.
2. Every number the plan varies is read from the config. Hooks listed in BUILD-PLAN.md phase 1 exist and are off or neutral by default, including the per-segment surface table (off, frozen before start) and revision 5 and 6 hooks.
3. The autopilot uses the same reveal distance as the renderer.
4. Golden event-log hashes for several seeds were recorded from current behaviour before the change, and they still match after the change, including with traffic mix 0 and no zones, and with revision 6 hooks at neutral values.
5. `node tests/run-tests.cjs` passes, including all 138 existing checks.
6. Source edits stay in `js/game.js` plus tests. No visible Classic change. No writes to `/workspace/fable-game` or `/workspace/matatu-rush-plan`.
7. No typographic en or em dashes in edited files.
8. No remote, push, deploy, post or paid spend. A local commit is made only after an independent Codex PASS.
9. Buni QC items 1 to 7 were already PASS in the inherited first-pass and were not reopened in this phase.
10. SELF-EVAL is filled: model actually used (Opus or Sonnet, not Fable 5.2), test counts, hash method, score /10, ship? is "phase 1 only, awaiting independent review" until Codex has passed, then "phase 1 local commit only".

Threshold: 10/10.

## SELF-EVAL

(Producer fills this section. Do not invent a Codex verdict.)

- Model and launch: Claude Opus 5.5 (`claude-opus-5-5`) in Claude Code, `--dangerously-skip-permissions`. Not Fable 5.2, no paid API key. No Codex run by me: the independent review is the coordinator's. No review verdict is claimed here.
- Must-Pass 1 to 10:

| # | Must-Pass | Result | Evidence |
| --- | --- | --- | --- |
| 1 | `g.start(seed, autopilot, config)`, two-argument form works, defaults = today's constants | PASS | `js/game.js` `g.start`; `MR.RUN_DEFAULTS` is built from `MR.CONST` plus the literals it replaces (1.65, 0.34, 0.025, 9, 1.5, 25, 9). Golden checks for the two-argument call, `undefined`, `null`, `{}` and an explicit copy of the defaults all match; a separate check compares every default with the v1.0.0 value. |
| 2 | Every number the plan varies reads from config; hooks exist and are off or neutral | PASS | Config keys cover everything the planning harness patches or sets (pace curve, lane rate, spawn weights, level bias, hearts, grace, hitbox, fare, near-miss pay, combo cap and window, nitro and horn, horn range, lapse model). Hooks: `tripLen` 0, `endReason` false, `fundiStop` false, `catchAt` 0; revision 5 `mixCycle`/`mixCar` 0 with `npc` kinds, `vruHold` 0, `zones` [], `surface` null + `surfaceRain` null + `rain` false (read by segment index); revision 6 `fareFactor` 1, `night` [0, 0], `nightLoss`, `floors` 0.80/0.75, per-segment `wet`/`fogPace`/`fogReveal`/`heat` 1, `revealDay` 14. The config is validated (unknown keys, wrong types and out-of-range values throw before any state changes), deep-copied and deep-frozen before the run. Each hook has a check that it really works when switched on. |
| 3 | Autopilot uses the renderer's reveal distance | PASS | One rule, `g.isRevealed(e)`: unlit objects (potholes, cyclists) use `g.revealU`, lit ones `g.revealL`. `laneThreat` and `laneReward` skip anything not revealed. At the day distance (14 = spawn distance) nothing is hidden, which is what `render.js` draws today. A 7-unit night changes the autopilot's run (check 13b). Note: `render.js` is out of scope for phase 1; it must call the same `g.isRevealed` when night and fog are drawn (phase 5). |
| 4 | Golden hashes recorded before the change and still match, incl. traffic mix 0 / no zones and revision 6 neutral | PASS | Recorded with `node tests/sim-golden.cjs --record c5e0764` from `git show c5e0764:js/game.js` (sha256 `da6c2a86...` = the untouched working file) before `js/game.js` was edited. The raw record is in `.build-logs/phase-1-golden-record-c5e0764.json`. All 14 scenarios match under 9 neutral configs. |
| 5 | `node tests/run-tests.cjs` passes, incl. all 138 existing checks | PASS | 161/161, exit 0 = 138 existing (untouched) + 23 new golden checks. Final run on frozen file hashes; log and report in `.build-logs/phase-1-run-tests.log` and `.build-logs/phase-1-test-report.json`. |
| 6 | Source edits only in `js/game.js` plus tests; no visible Classic change; no writes to the two other workspaces | PASS | `git status`: `js/game.js`, `tests/run-tests.cjs` (5 added lines that call the new section 0, no existing check touched), new `tests/sim-golden.cjs`, this file. The suite regenerates `out/`; those tracked artifacts were restored to HEAD after the run. The snapshot, event log and `g.stats` are unchanged in Classic (`endReason` only appears with its hook on). `/workspace/fable-game` and `/workspace/matatu-rush-plan` were only read. |
| 7 | No en or em dashes in edited files | PASS | grep for U+2013 and U+2014 over `js/game.js`, `tests/sim-golden.cjs`, `tests/run-tests.cjs` and this file: none. The suite's own static dash scan also passes. |
| 8 | No remote, push, deploy, post or paid spend; commit only after Codex PASS | PASS | Nothing committed, no remote added, nothing pushed or posted, no spend. The tree is left ready for the coordinator's commit after review. |
| 9 | Buni QC 1 to 7 not reopened | PASS | No art, CSS, HTML, render or main changes. The layout, text and popup checks in the suite still pass. |
| 10 | SELF-EVAL filled | PASS | This section. |

- Test command and counts: `node tests/run-tests.cjs` gives 161/161 passed (138 existing + 23 golden), exit 0, Playwright with system Chrome. `node tests/sim-golden.cjs` on its own gives 23/23.
- Golden hash seeds and result: 14 scenarios over 12 seeds. Autopilot runs on seeds 1, 2, 7, 11, 21, 42, 99, 1234, 20261111 and 4294967295. Scripted key and touch inputs on seeds 11, 42 and 305 (inputs come from their own test-side mulberry32 stream). One idle run on seed 3. Each run goes to game over or 300 simulated seconds (seed 7 reaches the cap). Hash method: sha256 over `JSON.stringify` of the full event log, the event counter, tick, score, the exact float distance, speed and base speed, health, mode, best, stats and inputs, run in a fresh Node vm with `js/core.js` and `js/game.js`. Result: all 14 hashes, plus scores, ticks and event counts, equal v1.0.0 under 9 configs. Those are: the two-argument call, `undefined`, `null`, `{}`, an explicit copy of the defaults, trip hooks off, revision 5 neutral (mix 0, no zones), revision 6 neutral (fare factor 1, night [0, 0] with non-zero losses, a 12-segment neutral weather table, reveal 14), and all hooks neutral at once (including a neutral rain table and a slow-1 zone). A game object that first ran with every hook on still replays seed 42 exactly with the two-argument call.
- Files changed: `js/game.js` (run config, hooks, reveal rule), `tests/sim-golden.cjs` (new: golden table, recorder, 23 checks), `tests/run-tests.cjs` (+5 lines: section 0 calls the golden checks), `EVAL-PHASE-1.md` (this section). Logs added under `.build-logs/`.
- Notes for the reviewer and for later phases: the hooks follow the planning harness's semantics. Two deliberate differences: an endless run (`tripLen` 0) holds `night[0]` instead of ramping over 1 unit, and `fareFactor` is applied in the sim once at start (rounded), so the config builder must pass clear-day `baseFare` and `nearPay`. Yield zones are a pace hold plus `g.inZone`. The phase 3 zone rules (no hoot or nitro, combo timer paused, no pickup spawned inside a zone) are not implemented yet. As in the harness, a cyclist is moved to an outer lane after the spawner's boda-gap check, so phase 3 should re-check that gap. `main.js` still reads `MR.CONST` for the HUD; phase 2 should read `g.cfg` once Career passes a config.
- Score: 10/10
- Ship?: phase 1 local commit only (Codex PASS, 11 November 2026, 15:27 EAT)

## Independent reviewer

Codex CLI 0.167.0, model `gpt-6.1-sol`, session `01a1ca92-b14f-7850-8f8e-d61faaacb9ed` (62,436 tokens). The reviewer wrote only `.build-logs/codex-review-phase-1.md` and made no code or plan fixes. Sonnet fallback was not required. Fresh golden execution by the reviewer passed 23/23. The Playwright suite was not re-run; the saved 161/161 report was inspected.

Final verdict: PASS, 10/10. This authorises a local phase 1 commit only. It does not authorise a push, a deploy, a post, or phase 2.
