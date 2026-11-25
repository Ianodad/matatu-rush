# Brief: Phase 7, Respect and pimping remainder (revision 8)

You are the producer for Phase 7 of Matatu Rush, the second build phase of the revision 8 drop. Working directory: `/workspace/matatu-rush-build`. You may also edit the plan files under `/workspace/matatu-rush-plan` that this brief names.

Written by the Phase 6 producer (Claude Code, Fable 5.2, `claude-fable-5-2`) on 12 November 2026 and updated as the end-of-phase handoff on 13 and 14 November 2026, Africa/Nairobi, from section 6 of `/workspace/matatu-rush-plan/REV8-NEXT-PHASE-PLAN.md`. Phase 7 was not started.

## Read this before anything else: where Phase 6 ended (handoff, 14 November 2026)

Phase 6 (Headlights, revision 8.3) is built and tested in the working tree. Check `git log -1` to see whether the coordinator has committed it yet. All 12 Must-Pass items are met, item 11 on a baseline Ian accepted. Short status: `.build-logs/PHASE-6-WRAP-DONE.md` (and the earlier `.build-logs/PHASE-6-DONE.md`). Full detail: `EVAL-PHASE-6.md` (SELF-EVAL) and the Phase 6 entries in `NOTES.md`.

- Tests: `node tests/run-tests.cjs` 602/602, exit 0 (the producer's recorded run). Goldens 23/23. `node tests/career6-node.cjs` 30/30.
- The econ sim: Ian decided on 13 November 2026, 7:25 PM EAT, to accept the 10 stale replay problems as a known baseline (`DECISIONS.md`, "Phase 6, Must-Pass 11"). The official Headlights run is in `sim/out` and `sim/out-rev8-p6/`: exactly those 10 problems, all nine windows equal to the baseline. **Any problem beyond those 10 still blocks.** The plan's `sim/design.cjs` and `sim/econ-sim.cjs` now carry the Headlights rule. Do not touch them or `sim/out` in Phase 7.
- Phase 7 needs no official sim re-run. Do not start it before the coordinator says so.

If you are started, check first:

- `git status` and `git log -1`: is Phase 6 committed? If not, the Phase 6 edits are in the working tree (`js/data.js`, `js/progress.js`, `js/main.js`, `css/style.css`, `index.html`, tests). Build on them; do not revert them.
- `MR.VERSION` should read `1.5.0` before you start. Phase 7 makes it `1.6.0`.
- `node tests/sim-golden.cjs` gives 23/23, and `node tests/career6-node.cjs` gives 30/30.

Model: Ian authorised Fable 5.2 for this drop (12 November 2026, 1:31 PM Africa/Nairobi, via Bazu). The coordinator has said Opus may take over Phase 7; use the model the coordinator launches you with, never a paid API key (`env -u ANTHROPIC_API_KEY claude --dangerously-skip-permissions --model <model>`), and record the model you actually ran in SELF-EVAL.

Fable rule (it applies to whichever model runs the phase): stop when this phase is done. Before stopping, write `.build-logs/BRIEF-PHASE-8.md` from section 7 of `REV8-NEXT-PHASE-PLAN.md`. Do not start Phase 8.

Do not commit, push, add a remote, deploy or post. Do not run Codex (the coordinator reviews) and do not invent a Codex verdict. Do not amend `94dc92e` or `c4c63eb`.

### Things Phase 6 learned that will bite Phase 7

1. **This machine freezes for minutes at a time, and Chrome sometimes aborts after a long freeze.** The test harness survives the freezes: `tests/run-tests.cjs` runs a 100 ms heartbeat and takes only the heartbeat's gaps (the freezes) off a running-time clock (`activeNow`, `activeClock`); `sleep`, `waitFor` and `drive` use it, and every Playwright page call is made once with its timeout counted in running time (there are no retries). A slow but healthy operation keeps its full cost. In new browser tests use the `sleep`, `waitFor` and `activeClock` helpers passed in `h`; never write a `Date.now()` deadline loop, never hold the event loop with synchronous work for more than a second, and call `watch(page, label)` on every page you open (that is what puts its Playwright calls on the running-time clock). A full run takes about 7 minutes of running time and can take hours of wall time. If a run dies with "Target page, context or browser has been closed", check `dmesg` for a Chrome fatal signal: that is the browser dying, so save the log and run again.
2. **Never run two full suites at once, and never read an old log.** Delete the log file before you start a run, then poll for its `exit` line. Phase 6 lost time to a stale log and to two overlapping runs.
3. **Run long jobs in the background.** A foreground command that passes ten minutes can end the session.
4. **The Trip tab route card and the Map route detail have no spare line** at 320x568 and 844x390. Any new row or longer text there must be checked in the fullest states: both risk toggles on, the first rain notice, and the "drive unlicensed" offer on the Map. The Phase 4 and Phase 6 browser sections check them. A save without Headlights shows one extra padlock row, so use such a save for layout checks.
5. A save without `flags.headlights: 1` is day-only. Any fixture that needs a night, dawn or dusk trip from a save sets `flags.headlights: 1`. Seed-search loops get a limit. Preview trips (`?trip=`) roll as if Headlights is owned.
6. `P.partCard(vid, 'headlights')` returns a card of kind `unlock`; code that walks `D.PARTS` must not assume `tiers` or `pct`.
7. `/tmp` and even parts of the plan folder were wiped between sessions. Keep backups of plan files under `.build-logs/` as well as `/tmp`.
8. `out/` holds tracked files and old review files. After a full run: copy the reports to `.build-logs/`, move the untracked `out/career*/` folders there, then `git checkout -- out/`. Never delete `out/CODEX-ROUND3.md`, `out/HANDOFF.md`, `out/claude-fix-3*.log` or `out/codex-round3-qa/`.

## Read first

1. `/workspace/matatu-rush-plan/DECISIONS.md`
2. `/workspace/matatu-rush-plan/REV8-RESPECT.md` (the spec: kits, fit table, points, gates, sections 7 to 9 and 13.2)
3. `/workspace/matatu-rush-plan/REV8-NEXT-PHASE-PLAN.md` (section 6 is this phase; section 3 only if a sim re-run becomes required)
4. `/workspace/matatu-rush-build/BUILD-PLAN.md` (the revision 8 drop, the packaging exception for the Melody horn, the standing limits)
5. `/workspace/matatu-rush-build/EVAL-PHASE-5.md` and `EVAL-PHASE-6.md` (what shipped, known limits)

Where this brief and the spec disagree, the spec plus DECISIONS.md wins, with one recorded exception: the Melody horn ships here with drop 19, not with drop 33 Looks (BUILD-PLAN.md). Say so in NOTES.md.

## Where the build stands (after Phase 6, uncommitted)

`MR.VERSION` 1.5.0, schema 1. Hubs 1 to 3; tuk tuk, Taxi (id `car`), 7-seater MPV, 14-seater van. Phase 5 kits on sale: Sound install S and M, Hooter style 1, Interior trim 1 and 2, Charging ports. `hoot2` (Melody horn) is in `D.KITS` with `later: true`. `settings.lowVolumeStyle` and `settings.reducedFlash` are stored and sanitized; no UI sets them. Kits are not drawn on the vehicle preview.

Phase 6 added: `D.PARTS.headlights` (kind `unlock`), `flags.headlights`, the `dayOnly` gate in `D.conditions`, the padlock row. Things Phase 7 must know about it:

- A save without `flags.headlights: 1` is day-only. Any fixture that needs a night, dawn or dusk trip from a save sets `flags.headlights: 1`. Seed-search loops get a limit.
- Preview trips (`?trip=`) roll as if Headlights is owned.
- `P.partCard(vid, 'headlights')` returns a card of kind `unlock`; code that walks `D.PARTS` must not assume `tiers` or `pct`.

## Hard limits

- Scope is the three items below only. No kit beyond `hoot2`. No Sound install L or XL, Screens, light strips, art sets, rims, livery, Wi-Fi, VIP trim, build stages or Style feed (all Phase 10 or later). No revision 8.1 (lanes) or 8.2 (nitro, overlap). No Nairobi, minibus, bus, workshop, Looks section or story. No concept art for the minibus or bus.
- No change to `js/game.js` or `js/core.js`. `js/render.js` only if the kit preview truly needs it; prefer `js/art.js`.
- No fare, gate, price or points change. No kit id enters the run config. Option B is unchanged. Still four kanjo offences. Style stays 0 and is fed by nothing.
- Schema stays 1. Additive fields only. Nothing is written on load.
- Classic Rush untouched. The 23 golden hashes stay identical; none is re-recorded. The Classic horn sound is unchanged.
- The rank-2 vehicle is "Taxi" to the player; its id stays `car`.
- No typographic en or em dashes and no curly quotes in anything you write. No secrets in files or logs. No installs.
- Do not write to `/workspace/fable-game`.
- `/workspace/matatu-rush-plan` is not a git repo. Copy every plan file to `/tmp/plan-orig-p7/` before you edit it. `/tmp` can be wiped between sessions, so check the backup still exists before relying on it.
- The full test suite rewrites tracked files in `out/`. Save its reports to `.build-logs/` and then `git checkout -- out/`. Do not delete `out/CODEX-ROUND3.md`, `out/HANDOFF.md`, `out/claude-fix-3*.log` or `out/codex-round3-qa/`.
- Do not edit `REV8-*.md` or `DECISIONS.md`.

## Step 0: write the EVAL

Create `EVAL-PHASE-7.md` before any code: the Must-Pass list below word for word, `Risk: medium` (one purchase path and one settings write on save data), threshold 12/12, and an empty SELF-EVAL in the Phase 6 form.

## Step 1: fold the slice into the plan (text only)

In `GAME-SYSTEM.md` and `sim/GAME-SYSTEM.template.md`:

- 13.2, the revision 8 table: the Melody horn moves from the drop 33 row to drop 19; note the settings control and the kit preview.
- 4.6: the preview and settings wording.
- `BUILD-IN-PUBLIC-ROADMAP.md`: the drop notes for 19 and 33, and "Taxi" in drop 4 (it still says "The shared car").

## Step 2: build it

Numbers are from `REV8-RESPECT.md` and are GUESS.

1. **Melody horn.** `hoot2` loses its `later` mark for the van: 2.0% of the van price, +2 Respect, needs the Two-tone hooter on that vehicle and Respect 450 on the whole meter. It changes the horn sound only. It is not sold for the tuk tuk, Taxi or MPV ("14-seater van and bigger only"). With hubs 1 to 3 the meter reaches 450 only with most kits owned and little dent (430 from vehicles and routes plus up to 38 from the kits on sale, by the fold's count; re-check it from `js/data.js`). That is intended: a late reward before Nairobi. The card shows "Needs respect 450" until then.
2. **Settings.** A control for low volume style and reduced flash, reachable from Career and from the pause sheet, stored in `settings`, one write per change, refused when stale. Low volume applies to every hooter style and sound kit sound from its first tier. Reduced flash makes any blink steady. Nothing loud or flashing is ever required to progress.
3. **Kit preview.** Tapping a kit, locked ones included, shows it on the vehicle preview before any purchase. Interior trim, the sound install and charging ports show in a cabin view. Hooter style has no art; its preview plays the sound once, at the low volume setting if set. No screen, art or light is drawn on a windscreen, window, lamp or indicator. Art for the four built classes only.

## Step 3: tests

- New `tests/career7-node.cjs` and `tests/career7-browser.cjs`, wired into `tests/run-tests.cjs` as sections 0h and 14 (0g is the harness self-check, which must stay just before the browser launch). They cover AC-1 to AC-9 below.
- All earlier checks pass (Phase 6 full run: 602/602, which includes three harness self-checks in section 0g). Earlier tests are edited only where a Phase 7 rule makes one wrong (for example a check that `hoot2` is never sold, and version strings 1.5.0 to 1.6.0); comment each edit; drop no assertion.
- `node tests/sim-golden.cjs` early and often: 23/23.
- One full `node tests/run-tests.cjs` at the end. Iterate on the new browser section with a small `/tmp` runner. Copy the log, `out/test-report.json` and `out/console-errors.json` to `.build-logs/phase-7-*`, move `out/career*/` shots to `.build-logs/phase-7-screenshots/`, then `git checkout -- out/`.
- Use the `/tmp` runner pattern for one browser section: copy `tests/run-tests.cjs` up to `if (require.main !== module)`, point `ROOT` at the repo and `OUT` at a `/tmp` folder, call `startHeartbeat()`, launch Chrome with `channel: 'chrome'` and the anti-throttling flags, and call only your section with `{ check, watch, snap, waitFor, drive, keySteer, fontAudit, fontsReady, sleep, activeClock, URL, OUT }`.

## Step 4: the econ sim

**Official re-run: not required**, for the reasons in `REV8-RESPECT.md` section 9: the reference player buys no pimping before core completion, gameplay tiers earn no Respect, gate thresholds come from vehicles and routes only, and no price changes. It becomes required if Ian wants the reference player to buy pimping, wants gameplay tiers to earn Respect, or any gate or price is recomputed. Add one static check in the build's tests instead: with the Melody horn owned, no gate in the reference path moves.

Do not run `node sim/econ-sim.cjs` for this phase. If you ever must: a full run takes about 27 minutes of CPU, `--quick` takes more than 10, and every run lists the 10 accepted replay problems (`DECISIONS.md`); an eleventh blocks. `sim/out` is now the official Headlights run, with a fixed copy in `sim/out-rev8-p6/`.

## Must-Pass (copy into EVAL-PHASE-7.md; 12/12 to pass)

1. `MR.VERSION` is `1.6.0`. Schema stays 1, additive fields only. Phase 4, Phase 5 and Phase 6 saves still load, and nothing is written on load. Everything Phases 5 and 6 shipped still works (the Headlights unlock and the day gate included). Nothing from revision 8.1, 8.2, Nairobi, the minibus, the bus, the workshop, Looks or story is shipped. `js/game.js` and `js/core.js` are unchanged.
2. AC-1. `hoot2` is buyable on the van when Hooter 1 is owned there and Respect is at least 450; otherwise the card shows the first failing reason in the existing order. It is never sold for the other three classes. One write: cash and the kit together.
3. AC-2. Owning it adds 2 Respect on the van and 0.10% to the nominal Respect term. Option B is unchanged: the worked cases of Phase 5 still hold, including the maxed-seats case.
4. AC-3. Unequipping keeps the Respect. A dent can delay the purchase and never removes an owned kit.
5. AC-4. Same seed, with and without the Melody horn equipped: identical event log. No kit id in the run config. Classic horn sound unchanged. The 23 golden hashes are identical and none is re-recorded.
6. AC-5. The settings control writes `settings.lowVolumeStyle` and `settings.reducedFlash`, one write each, refused when stale. With low volume on, every hooter style plays at the reduced level. With reduced flash on, no new element blinks.
7. AC-6. Previewing a kit writes nothing and buys nothing, on an owned, a locked and an impounded vehicle.
8. AC-7. Layouts fit at 320x568, 844x390, 390x844 and 1280x720, text at least 14 px, no typographic dashes.
9. AC-8 and AC-9. Style stays 0 and is fed by nothing. Still four kanjo offences. Every kit still marked `later` has no buy path.
10. Tests: `node tests/run-tests.cjs` passes in full, including every earlier check (edited only as Step 3 allows) and the new Phase 7 checks. Reports are in `.build-logs/phase-7-*`, and `out/` is restored.
11. The plan slice is folded into GAME-SYSTEM.md and the template (13.2, 4.6) and the roadmap drop notes 19, 33 and "Taxi" in drop 4. The static check "with the Melody horn owned, no gate in the reference path moves" passes. No official sim run was made, `sim/out` is untouched, `/workspace/fable-game` was not written, and `REV8-*.md` and `DECISIONS.md` were not edited.
12. SELF-EVAL is filled: the model actually run, test counts, every new or changed visible string for Banja, known limits, score out of 12, and "Ship?: phase 7 only, awaiting independent review". No commit, no push, no Codex verdict claimed. `.build-logs/BRIEF-PHASE-8.md` is written and Phase 8 is not started.

## Banja string list (starting point; list every string you actually ship in the EVAL)

- The settings labels and their help lines.
- The preview labels ("Preview", "Cabin view", or what the build uses).
- The announce lines for a preview and for a settings change.
- The Melody horn confirm line.
- Already shipped in Phase 5, unchanged: "Hooter style 2: Melody horn", "Needs respect 450".

All are proposed. Banja checks them before any public caption.

## Done when

Must-Pass 1 to 12 hold, SELF-EVAL is filled in `EVAL-PHASE-7.md`, a short entry is added to `NOTES.md` (rounds, test counts, "Codex: not run, the coordinator reviews"), the reports and screenshots are in `.build-logs/`, `BRIEF-PHASE-8.md` is written, and you have stopped. If you are stuck for two rounds with no Must-Pass progress, write Blocked in NOTES.md and stop without claiming done.
