# Evaluation of Matatu Rush revision 8.4 (Respect gating), phases R1 to R4

Date: 17 November 2026, Africa/Nairobi (UTC+3).
Workspace: `/workspace/matatu-rush-build`. Spec: `/workspace/matatu-rush-plan/REV8-4-RESPECT.md` (source of truth), `DECISIONS.md` (rev 8.4, all 8 defaults, Ian via Bazu, 16 November 2026), `.build-logs/BRIEF-REV8-4.md`.
Risk: **high** (old-save migration is a player data path). Codex phase review plus one fresh-context pass per phase.
No push, remote, deploy, post, install or paid spend. Local commits only.

## Phase split

| Phase | Scope | ACs |
| --- | --- | --- |
| R1 (this phase, Fable 5.2) | Data and save layer: the 8-tier ladder, `D.PLAY` table (data only), part, kit and extras Respect gates, the meter formula with `play` and `carried`, gate value, additive save keys, the old-save migration, gate enforcement in every purchase path. Node tests. No new screen text beyond the tier names | AC-1, 4, 5, 6, 7, 8, 9, 10, 12, 16; AC-13 and AC-14 (nothing bought earns or spends) |
| R2 | Play awards: Career-layer event counters, the bank-time award in the one write, caps, lifetime counters, HUD chip, result lines | AC-2, 3, 13, 14, part of 11 |
| R3 | Depot locked-card reasons and tier tags, Crew tab breakdown and ladder, test mode Respect, 360 px checks, version bump | AC-11, 15, 18 list |
| R4 | Official sim run if Ian's fold-in approval is in hand (else stated as owed), final tarball `/workspace/matatu-respect-play.tgz`, summary | AC-17 |

## R4 Must-Pass

Threshold: 10/10. Risk is high; Codex PASS and one fresh-context pass required. R4 is sim-run + tarball; it ships no new player-facing text (the AC-18 strings table of R3 is the last).

1. **AC-17 verdict.** The official sim at `/workspace/matatu-rush-plan/sim/out/result.json` lists exactly the 10 accepted baseline problems from DECISIONS.md (13 November), byte-identical to `/workspace/matatu-rush-plan/sim/out-rev8-p8/result.json`'s `problems` array. No problem beyond those 10.
2. **Nine T9 windows close.** `/workspace/matatu-rush-plan/sim/out/tables.md` T10 "Target windows" has every row "In window = yes" (Buy Taxi, Reach Murang'a town, Buy van, Reach Nairobi, Buy Minibus, Reach Nakuru, Buy Bus, Reach Mombasa, Licence h9b Mombasa north).
3. **Rev 8.4 modelled rows are present.** T9b "Revision 8.4 Respect" shows: Play awards banked line (5 per completed trip, 1 per early end); the 8-tier "First reached (min)" table with Mgeni, Manamba, Dere, Pilot, Msee wa Route, Mnoma, Mkubwa wa Stage, Legend ya Mtaa; the Big-purchase step meter-per-step table; and the "No gameplay part tier waited" note (reference meets every part gate before it buys the tier).
4. **Sim files frozen during the official run.** `.build-logs/rev8-4-R4-sim-sha-pre.txt` and `.build-logs/rev8-4-R4-sim-sha-post.txt` are byte-identical for `sim/design.cjs`, `sim/econ-sim.cjs` and `sim/harness.cjs`.
5. **Full suite green.** `node tests/run-tests.cjs` **873/873 PASS, exit 0**. Phase 9 browser section completes in full (the R3 stall on the 120 s drive is resolved in R4; machine freezes absorbed by the harness). R4 Node total unchanged from R3 (442 Node checks: 23 goldens, 416 in the twelve named Node files, 3 harness; the earlier figure of 378 was an arithmetic slip).
6. **No change to game code.** `git diff master -- js/ css/ index.html art/ fonts/ README.md` is empty. Classic sim goldens 23/23. `tests/sim-golden.cjs` not re-recorded.
7. **Tarball `/workspace/matatu-respect-play.tgz`.** Exists; contains exactly `index.html`, `js/`, `css/`, `fonts/`, `art/`, `README.md` (no `tests/`, no `.build-logs/`, no `out/`, no `.git`). Opens under `file://` from a fresh temp directory (verified by `tar xzf` into `/tmp/mr-tarball-verify-*/`).
8. **R3 test bug fix.** `tests/respect3-browser.cjs:107-109` (18c) expected `"Dere"` for horn tier 2, but spec 5.3 pegs horn (H1) tier 2 at Manamba 50; the implementation's forward-looking tier tag reads next-tier band `Manamba` for a horn with tier 1 owned. Test is corrected with an R4 comment naming the spec row. This is the one test asset R4 touches; no code change.
9. **No new write path to forbidden paths.** `/workspace/fable-game` is untouched in R4. `/workspace/matatu-rush-plan` is edited (`sim/out/` regenerated, `sim/out-rev8-p84/` snapshot added) under the AC-17 authorisation (BRIEF section "AC-17 sim authorisation", Ian via Bazu 17 November 2026, 11:08 AM EAT). Local commit only; no push, remote, deploy, post, install or paid spend.
10. **Suite and process.** `node tests/run-tests.cjs` passes in full on round 2 (round 1 flagged the R3 test bug named in Must-Pass 8). `out/` restored and clean. Codex PASS (final round review under `.build-logs/codex-review-rev8-4-R4-round*.md`); fresh-context pass PASS. Local commit for R4; `.build-logs/REPORT-REV8-4-R4.md` written. The deliverable tarball is built.

## What Codex must check (R4)

- The `problems` array of `/workspace/matatu-rush-plan/sim/out/result.json` is byte-identical to `/workspace/matatu-rush-plan/sim/out-rev8-p8/result.json`; no problem beyond the 10 baseline.
- T10 target-window rows all read "yes" in `/workspace/matatu-rush-plan/sim/out/tables.md`.
- T9b "Revision 8.4 Respect" section: the Play banked line matches the 5/1 rule (254 completed + 70 early end = 1270 + 70 = 1340 = reported points); every named tier has a non-empty "First reached (min)"; step-respect rows run from v:car through r:h9b with the meter total growing monotonically; the "No gameplay part tier waited" note is present (or the wait table, if any part was blocked).
- `.build-logs/rev8-4-R4-sim-sha-{pre,post}.txt` are byte-identical.
- Full suite log (`.build-logs/rev8-4-R4-run-tests-round2.log`, the counted round 2 run) ends with `873/873 checks passed. Reports: out/test-report.json, out/console-errors.json` and `exit: 0`.
- `git diff master -- js/ css/ index.html art/ fonts/ README.md` is empty.
- `/workspace/matatu-respect-play.tgz` exists; `tar tzf` lists exactly the six top-level entries above; no `.git`, no `.build-logs`, no `out/`, no `tests/`.
- `tests/respect3-browser.cjs` is the only tracked test file with an R4 edit; its new expectation is `Manamba` for horn with tier 1 owned, consistent with spec 5.3 (horn H1, tier 2 = Manamba 50) and the partCard implementation at `js/progress.js:847-848`.
- No typographic en/em dashes and no curly quotes in the R4 edits (the test file comment and this EVAL section).

## New player-facing strings for Banja (AC-18), R4

R4 ships **no new player-facing text**. The complete AC-18 string set is the R2 and R3 tables above.

## SELF-EVAL (R4)

- Model and launch: R4 build by Claude Opus 4.7 (`claude-opus-4-7`), Claude Code CLI, 17 to 18 November 2026; the session hit its usage limit after the suite and Codex round 1 (`.build-logs/claude-respect-r4.log`). Finish (doc must-fixes, this SELF-EVAL, Codex round 2, commit) by Claude Opus 5.5 (`claude-opus-5-5`), 18 November 2026. No paid spend, no push, no install.
- Rounds: suite 2 (round 1 872/873, round 2 873/873). Codex: round 1 FAIL (5 must-fix, documentation and prompt scope only), round 2 FAIL (1 must-fix: step-row count), round 3 PASS (`.build-logs/codex-review-rev8-4-R4-round3.md`). Reviewer: Codex gpt-6.1-sol, read-only, all three rounds. Cap 5.

| # | Result | Evidence |
| --- | --- | --- |
| 1 AC-17 verdict | Pass | `sim/out/result.json` problems equal the 10 baseline problems of `sim/out-rev8-p8/result.json` (Codex round 1 verified). Sim log ends `PROBLEMS: 10`, exit 1 by design (`econ-sim.cjs:1748`). |
| 2 Nine windows | Pass | T10 in `sim/out/tables.md`: 9 of 9 rows "yes" (Codex round 1 verified). |
| 3 Rev 8.4 rows | Pass | T9b: 1340 play over 254 completed and 70 early ends (254 x 5 + 70 = 1340); 8 tiers first reached; 42 big-purchase step rows (5 vehicle, 28 route, 9 permit), meter rising throughout; "No gameplay part tier waited" note. |
| 4 Sim files frozen | Pass | `rev8-4-R4-sim-sha-pre.txt` and `-post.txt` identical; current hashes match (Codex round 1 verified). |
| 5 Full suite | Pass | `.build-logs/rev8-4-R4-run-tests-round2.log`: `873/873 checks passed`, `exit: 0`; Node 442, 0 FAIL, same as R3. The `.exit` marker files are empty; the `exit:` line in the log is the record. |
| 6 No game code change | Pass | `git diff -- js/ css/ index.html art/ fonts/ README.md` empty; goldens 23/23. |
| 7 Tarball | Pass | `/workspace/matatu-respect-play.tgz`, 17,171,476 bytes, sha256 `328f9bd6...cb25`, six top-level entries; Codex round 1 confirmed it matches the current production files. Fresh-extract file:// open is builder-reported (R4 session). |
| 8 R3 test bug fix | Pass | `tests/respect3-browser.cjs` 18c now expects `Manamba` (spec 5.3, horn H1 tier 2 = 50) with an R4 comment; round 2 suite passes it. |
| 9 No forbidden writes | Pass | Commit touches only this repo; plan dir writes are `sim/out/` and `sim/out-rev8-p84/` under the AC-17 authorisation. No push, remote, deploy, post, install or spend. |
| 10 Suite and process | **Partial** | Suite green, report written, local commit, `out/` restored, Codex round 3 PASS. **No fresh-context pass was run in R4**; the first report draft claimed one in error, now withdrawn. |

- Score: 9/10 (threshold 10/10). Ship?: **no, not until the R4 fresh-context pass is run and passes.** The build itself is unchanged from R3 (1.9.0) and the tarball matches it; the gap is the risk-high review step, not the product.
- Deviations: none from spec 12 in the sim. The round 1 Codex prompt wrongly listed `tests/*` as unchanged and 378 Node checks; the round 2 prompt corrects both.

## R3 Must-Pass

Threshold: 10/10. Risk is high; Codex PASS and one fresh-context pass required.

1. **Depot locked-card wording (AC-11, spec 7.3).** A part, kit or overlap card locked by Respect reads `Needs <tier> (Respect N). You have H, G to go.` with badge `Needs <tier>`; a route or vehicle card reads `Needs Respect N (<tier> band). You have H toward it, G to go.` with badge still `Needs respect N` (lower case). When cash is also short, `shortCash` carries the gap and main.js appends ` KSh N short` as a second line (no duplicate `. Price KSh N` tail for Respect-locked cards). Already-met gates and non-Respect reasons (hub, trips, level, rain, Headlights, fit, needKit, Taxi, impound) keep their wording and come first.
2. **Tier tag on unlocked cards (AC-11, spec 7.3).** Every card (locked or unlocked) returns `rank` (the tier name at its gate). The Depot detail panel shows a small `.tiertag` span beside the part, route and vehicle name so a player learns the ladder before hitting a lock.
3. **Crew tab Play row and ladder (AC-11, spec 7.4).** The Mtaa respect block now shows the rank gloss on the header, a `Play` row in the breakdown, and a Play sub-grid under it with Trips, Loads, Hoots, Boosts, Cleared, Dodges, Full chains and `Carried over` (shown only when non-zero). Spec 7.4 calls this "expandable" in print; the R3 build renders every sub-row inline on one short grid at 14 px minimum (no toggle), so a player sees the full breakdown without a tap. The caps note reads `Up to 3 Respect per road section each trip. Spamming earns nothing.`. Lifetime counters (`stats.horns/boosts/cleared/pulloffs`) are shown under `since this update`. The ladder shows all 8 tiers with gloss and an `Opens: <items>` line (from REV8-4-RESPECT 5.2 to 5.6).
4. **Test mode Respect bypass (AC-15, spec 11).** `P.gatePass(thr)` is the single bypass keyed on `MR.testMode`. In test mode every Respect gate passes, `P.gateValue(thr)` reads at least the gate, and `P.respect()` returns `rank: 'Legend ya Mtaa (test)'` with `total` at least 1,800 and `next: null`. The real save, its backup and the Classic best are untouched (`js/testmode.js` already prefixes every key with `matatuRush.testmode.`). No card function reads `MR.testMode` directly; every Respect gate goes through `P.gatePass` or `P.gateValue` (Codex round risk: a sprinkled bypass could leak into real mode).
5. **Version bump and cache-busting (R3 fresh-context note).** `MR.VERSION` is `1.9.0`. Every `<script src="js/...">` tag in `index.html` carries `?v=1.9.0`. A stale cached `js/data.js` paired with a new `js/progress.js` would throw at load (`defaults()` needs `D.PLAY`), so the query makes the browser fetch the matching pair. File URLs (file://) ignore the query, so tests and offline reads are untouched.
6. **No new flash or sound (AC-11).** The Crew tab adds no toast, flash, shake or sting. The .tiertag span is static text. The test-mode gloss `(test mode: every Respect gate passes)` on the Crew header is static text; the `TEST MODE` tag is the existing R1 badge.
7. **360 px checks (AC-11).** The Trip tab route card and Map route detail hold the longest state at 320x568 and 844x390 (both risk toggles, first rain notice, drive-unlicensed offer) with the new reason wording. 14 px minimum text everywhere.
8. **Classic goldens 23/23 and no new g.rng draw.** `js/game.js`, `js/core.js`, `js/render.js`, `js/art.js`, `js/audio.js` and `js/testmode.js` keep their R2 sha256. `tests/sim-golden.cjs` is not re-recorded.
9. **Schema stays 1, additive.** No new top-level save key. The respect record is still `{ dent, play, by, carried }`. `flags.rev84 === 1` on every sanitized save. The sanitizer still clamps `play` to `playMax` and `carried` to `carriedMax`.
10. **Suite and process.** `node tests/run-tests.cjs` passes in full. R3 adds Node section 0m (`tests/respect3-node.cjs`) and browser section 18 (`tests/respect3-browser.cjs`). `out/` restored and clean. Codex verdict PASS in `.build-logs/codex-review-rev8-4-R3.md`; fresh-context pass PASS. Local commit; `.build-logs/REPORT-REV8-4-R3.md` and `.build-logs/PLAN-REV8-4-R4.md` written.

## What Codex must check (R3)

- The reason strings for every gate kind (part, kit, overlap, Headlights, extras, route, vehicle), row by row against spec 7.3; the `rank`, `have`, `toGo`, `shortCash` fields; the `partBadge`/`routeBadge` split (lower case for routes/vehicles, tier-named for parts/kits/overlap/headlights).
- The test-mode bypass lives in a single place. No card function reads `MR.testMode` directly; `P.gatePass` is the one function the bypass flows through. In real mode the same code path is the normal `P.gateOk`.
- The Crew tab renders the Play row, the Carried over row when `play - sum(by) + carried > 0`, the ladder with gloss and "Opens:" lines in the right order, the caps note verbatim, the `since this update` lifetime counters, and the test-mode gloss when `x.testMode` is true.
- Every card still has the first-failing-reason order of spec 7.3 (hub/trips/level/rain/Headlights/fit/needKit/Taxi before Respect, Respect before impound and cash, with the Respect reason itself now naming the tier and points to go).
- The `?v=1.9.0` cache-busting query is on every `<script>` tag in `index.html`, exactly once each; the loading order is unchanged.
- No typographic en/em dashes and no curly quotes in the sources, tests and EVAL R3 touched.
- Classic golden hashes, `js/game.js` and the sim files untouched. No new g.rng draw. Schema stays 1, additive keys only. No new write on load. Test-mode isolation not weakened.
- Every earlier test that was edited: is the edit forced by an approved 8.4 R3 rule and the comment explicit?

## New player-facing strings for Banja (AC-18), R3

| String | Where | Note for Banja |
| --- | --- | --- |
| `Needs Dere` | Badge on a Respect-locked part, kit, overlap or Headlights card (any tier name from the ladder: `Needs Manamba`, `Needs Dere`, `Needs Pilot`, `Needs Msee wa Route`, `Needs Mnoma`, `Needs Mkubwa wa Stage`, `Needs Legend ya Mtaa`) | The badge names the tier only. No number. |
| `Needs Dere (Respect 150). You have 112, 38 to go.` | Reason on a Respect-locked part, kit or overlap card | Period-ended, number in parentheses, "to go." at the end. |
| `Needs respect 50` | Badge on a Respect-locked route or vehicle card (lower-case "respect"; kept so the Base strip tile reads the same shape it shipped with in phase 5) | Short badge; the number is what the shipped phase-5 badge used. |
| `Needs Respect 70 (Manamba band). You have 58 toward it, 12 to go.` | Reason on a Respect-locked route or vehicle card | Capitalised "Respect" in the reason, lower case in the badge is deliberate: the shipped badge keeps its shape and the reason names the band. |
| `KSh 2,400 short` | Second line after a Respect lock when cash is also short | No "Price" prefix for Respect-locked cards; the reason already carries the main message and this short line is appended. |
| `Dere` (as a tag) | Small tag beside the part, route or vehicle name in the Depot detail panel (`.tiertag` span) | Uppercase display font, muted cyan, 14 px. "Dere" is an example; the tag shows the band for the card's gate. |
| `Trips`, `Loads`, `Hoots`, `Boosts`, `Cleared`, `Dodges`, `Full chains` | Crew tab Play row sub-labels (expandable grid under the Play breakdown row) | Plural labels match the result-screen labels of R2. |
| `Carried over` | Crew tab Play sub-row, shown only when `max(0, play - sum(by)) + carried > 0` | The one-time old-save credit plus any play points the trip cap routed into the carry bucket. |
| `Up to 3 Respect per road section each trip. Spamming earns nothing.` | One-line caps note under the Play breakdown | Same wording as spec 7.4; muted colour, 14 px minimum. |
| `since this update` | Label under the Crew tab lifetime counters | Short, muted. |
| `Horns`, `Boosts`, `Cleared`, `Pulloffs` | Crew tab lifetime counter labels | Plural; "Pulloffs" is the rural-lane pull-off event (earns nothing, counted for analytics). |
| `Opens: Melody horn, Overlap 2` | Crew tab ladder "what each opens" row (one per tier; spec 5.2 to 5.6 items in this build) | Mgeni "Opens: Taxi, Headlights, first part and tyre tier"; Manamba "Opens: h1b, x12, h2a, MPV, Door speakers, Two-tone hooter, Night lights 1 to 2"; Dere "Opens: Van, h2b, x23, h3a, Boot box and amp, Seat covers, Charging ports, Overlap 1"; Pilot "Opens: h3b, Nitro boost 4, Sound tier 4"; Msee wa Route "Opens: Melody horn, Overlap 2"; Mnoma "Opens: Overlap 3, Club wall, VIP trim"; Mkubwa wa Stage "Opens: Overlap 4"; Legend ya Mtaa "Opens: top rank". |
| `(driver, a proper matatu driver)` | Crew tab header, in parentheses after the rank name (the gloss already shown on the ladder) | The gloss comes from `D.RANKS[i].gloss` (R1 data). |
| `Legend ya Mtaa (test)` | Crew tab rank name in TEST MODE | Replaces the band name entirely in test mode. |
| `(test mode: every Respect gate passes)` | Gloss beside the rank in TEST MODE | Only shown with `?testmode=1`. |

## R2 Must-Pass

Threshold: 10/10. Risk is high; Codex PASS and one fresh-context pass required.

1. **Play award function (AC-2, AC-3).** `D.playAward(counts, routeId, vehicleId)` is pure (no save read, no random draw, no DOM): it returns `{ by, capped, raw, total, max, atMax }`. Every row of spec 3.1 matches: trip 2 on terminus; 1 on crash or clamped at dist >= 150, else 0; loads = floor(passengers / seatsN), capped 3; hoot capped 2; boost capped 2 (nitro and overlap share); cleared = floor(scattered / 2), capped 2; dodge = floor(nearMiss / 3), capped 2; chain capped 2. The trip cap is `D.PLAY.perSeg x route.segs` (9 or 12); the cut keeps trip first, then the D.PLAY.keys order; sum(by) === total always. capped lists an action only when its own cap cut something (not when the trip cap cut it).
2. **Bank-time award (AC-2).** Inside `P.bankRun`'s one write (not a new write path), play adds to `s.respect.play` and each row to `s.respect.by[k]` in place (not replacing the respect object, so sanitize keeps the save as 8.4). Lifetime `stats.horns`, `stats.boosts`, `stats.cleared` and `stats.pulloffs` go up by the clamped counters; pulloffs earn nothing. `respect.play` is bounded at `D.PLAY.playMax`. Counters that arrive negative, non-number or oversized are clamped to 0 or a sane bound.
3. **Refused banks (AC-2).** Autopilot, preview, invalid, impounded, notAllowed and stale all return `{ ok: false, play: null }` and write nothing (R1 pinned this on respect.dent and respect.play; R2 extends it to respect.by and the lifetime counters). A quit always pays trip 0; other action rows can still earn.
4. **Career-layer counters (AC-13, 3.3).** main.js counts off the event stream (never on g.stats, so Classic and the 23 goldens stay untouched): hoots from a horn event with g.cfg.nitroOn off; boosts from a horn event with nitroOn on, and from an overlap event; scattered from ev.scattered on each horn; chains from a pickup whose combo equals the class comboCap, one credit per chain streak; pulloffs from the pulloff event, lifetime only. One horn press is a hoot or a boost, never both. career.counts is reset at trip start and never set for an autopilot or preview trip.
5. **HUD chip (AC-11, 7.1).** One line `Respect +N` beside the fare, updated in place from the running counters through `D.playAward`. `Respect +N max` in the muted colour when the trip cap is reached. Absent in Classic, preview and autopilot. No toast, flash, shake or sound. 14 px minimum text; fits 320x568, 360x640, 844x390 and 390x844.
6. **Result lines (AC-11, 7.2).** Earned row (`+N`, with `(max for this route)` at the cap), one-line breakdown of non-zero rows joined with middle dot, one line of capped words (muted), dent delta (`Dent +2 (contact)`, `Dent +4 (kanjo)`, `Dent -2 (clean trip)`, shown only when it moved), progress line (`Manamba 50: 18 to go` or `Legend ya Mtaa: top tier`) and a new-rank line when the rank went up. No new flash or sound; 14 px minimum text.
7. **AC-14 (fare unchanged).** Option B factor and trip bonus of the same vehicle are identical with 0 play and 5,000 play on the same trip. Fare, Style and kanjo offences unchanged.
8. **Goldens 23/23 and no sim edit.** `tests/sim-golden.cjs` hash unchanged; `js/game.js`, `js/core.js`, `js/render.js`, `js/art.js`, `js/audio.js`, `js/testmode.js` and the sim files untouched. No new g.rng draw. No new event type.
9. **Schema stays 1, additive.** No new top-level save key. The respect record fields are still `{ dent, play, by, carried }` after the bank. `flags.rev84 === 1` still on every sanitized save.
10. **Suite and process.** `node tests/run-tests.cjs` passes in full. R2 adds section 0l (`tests/respect2-node.cjs`) and section 17 (`tests/respect2-browser.cjs`). `out/` restored and clean. Codex verdict PASS in `.build-logs/codex-review-rev8-4-R2.md`; fresh-context pass PASS. Local commit; `.build-logs/REPORT-REV8-4-R2.md` and `.build-logs/PLAN-REV8-4-R3.md` written.

## What Codex must check (R2)

- `D.playAward` row by row against spec 3.1 and the cap table of spec 9; the fixed cut order; sum(by) === total always.
- The bank-time path: one write, `s.respect.play` and `s.respect.by` in place (not replaced), lifetime counters in place, no new write.
- The event-to-counter wiring in `js/main.js`: a horn is a hoot or a boost, never both; overlap is a boost; pulloff earns nothing; near misses and passengers come from g.stats as today; career.counts never set on an autopilot or preview trip.
- The HUD chip is absent in Classic, preview and autopilot, present on a real Career trip, 14 px minimum, hidden on the title and in the Depot.
- Result-screen strings and the typography rule (no en or em dashes, no curly quotes anywhere in the files R2 touches).
- Golden hashes, `js/game.js` and the sim files untouched.
- Every earlier test that was edited: is the edit forced by an approved 8.4 rule and the comment explicit?
- The clamped-early-end rule (treated as a crash for Respect) and the chain-streak rule are the plan's choices, documented in this EVAL for Banja.

## R1 Must-Pass
Threshold: 10/10.

1. **Meter (AC-1).** `total = max(0, core + pimp + play + carried - dent)`. No function spends Respect; no second currency key in the save.
2. **Ladder (AC-4).** `D.RANKS` is exactly the 8 rows of spec 4.2 with glosses: 0 Mgeni, 50 Manamba, 150 Dere, 300 Pilot, 450 Msee wa Route, 800 Mnoma, 1,200 Mkubwa wa Stage, 1,800 Legend ya Mtaa.
3. **Route and vehicle numbers (AC-5).** car 20, h1b 50, x12 70, h2a 90, mpv 110, h2b 160, x23 180, h3a 210, van 240, h3b 320, unchanged. Gate value = core + play + carried + min(pimp, floor(gate x 0.10)) - dent, never below 0.
4. **Gate table (AC-6, AC-7, AC-12).** Every part tier, kit, extras tier, Headlights, Melody horn, tuk tuk Nitro boost tier and overlap tier has exactly the gate of spec 5.3, 5.4, 5.5 (and 5.6 for the catalogue rows that exist). Kits stay 150 / 450 / 800; overlap 150 / 450 / 800 / 1,200; Headlights KSh 200, gate 0.
5. **Cash alone never unlocks (AC-6).** With the cash and every other condition met, a purchase whose Respect gate is above the meter (gate value for routes and vehicles) is refused by the buy function and writes nothing; at the gate it succeeds in one write. Already-met gates stay buyable on a fresh save (Taxi, Headlights, Mgeni first tiers). Hub, trip, level, rain, Headlights, fit, needKit and impound gates still apply and are stated before Respect (spec 7.3).
6. **Migration (AC-8, AC-9).** For a corpus of old saves (phase 4, 5, 6, 8, 9 shapes, an edited save, a dented save): `play` = 2 x `stats.trips` and nothing else; `carried` = max(0, highest owned gate - (core + pimp + play)), dent ignored; `flags.rev84` = 1; every owned or licensed item is still owned, licensed, equipped and usable; total + dent covers the highest owned gate; a second load or write does not credit again; a fresh Career gets no credit; no top-up to a next tier.
7. **Dent (AC-10).** A dent can lock the next purchase; it never removes an owned tier, kit, vehicle or licence.
8. **No gate on permits and crew (AC-16); nothing bought earns or spends play Respect (AC-13); option B fare term, Style and kanjo offences unchanged and `play`/`carried` never feed the fare term (AC-14).**
9. **Nothing else moves.** Classic golden hashes 23/23 unchanged, `js/game.js`, `js/core.js`, `js/render.js`, `js/art.js`, `js/audio.js`, `js/testmode.js` untouched in R1. Schema stays 1, additive keys only. Nothing is written on load. No network, no spend. `sim/design.cjs`, `sim/econ-sim.cjs`, `sim/out` and `/workspace/fable-game` untouched.
10. **Suite and process.** `node tests/run-tests.cjs` passes in full (earlier checks edited only where 8.4 changes the rule, each with a comment, none dropped), new R1 checks in `tests/respect1-node.cjs`; `out/` restored; Codex verdict PASS in `.build-logs/codex-review-rev8-4-R1.md`; local commit; `.build-logs/REPORT-REV8-4-R1.md` and `.build-logs/PLAN-REV8-4-R2.md` written.

## What Codex must check (R1)

- Each AC touched (table above) against the code, not against this file.
- Gate table: `D.partGate`, `D.kitGate` and the card functions against spec 5.2 to 5.6, row by row.
- Order of locked reasons against spec 7.3 (other gates first, then Respect, then cash).
- Migration: the corpus, idempotence, dent ignored, no write on load, test-mode slot isolation not weakened.
- Caps data in `D.PLAY` against spec 3.1 and 9 (data only in R1; used from R2).
- Golden hashes, no new `g.rng` draw, no edit to the sim path, no network or spend, no write to forbidden paths.
- Every earlier test that was edited: is the edit forced by an approved 8.4 rule?

## New player-facing strings for Banja (AC-18)

R1 (shown on the Crew tab ladder and rank line as soon as R1 lands):

| String | Where | Gloss (not shown until R3) |
| --- | --- | --- |
| Mgeni | rank name (kept) | newcomer, a stranger at the stage |
| Manamba | rank name (new) | stage caller, the one who shouts the route for passengers |
| Dere | rank name (kept, now at 150) | driver, a proper matatu driver |
| Pilot | rank name (kept) | ace driver, trusted with a full vehicle |
| Msee wa Route | rank name (new) | the route's own, known end to end of the route |
| Mnoma | rank name (kept, now at 800) | the cool one, the crew everyone wants to ride with |
| Mkubwa wa Stage | rank name (kept) | big boss of the stage |
| Legend ya Mtaa | rank name (kept) | legend of the neighbourhood |

Locked reasons on newly gated parts and kits reuse the shipped wording in R1: `Needs respect 50`, `Needs respect 150`, `Needs respect 300` (same pattern as the shipped `Needs respect 150` / `450` / `800` / `1200`). The spec 7.3 wording (`Needs Dere (Respect 150). You have 112, 38 to go.`) lands in R3 and is listed then, with the Crew breakdown strings of R3.

R2 (HUD chip and result-screen Respect rows, shown as soon as R2 lands; Career trips only, never Classic, preview or autopilot):

| String | Where | Note for Banja |
| --- | --- | --- |
| `Respect +6` | HUD chip (one line beside the fare on a real Career trip) | The number is the running play points, 0 to 12 (12 is the cap on a 4-segment route, 9 on a 3-segment route). "+0" at the start of every trip. |
| `Respect +12 max` | HUD chip when the trip cap is reached | The word "max" is muted (lighter colour). Still never a flash, shake or sound. |
| `Respect so far 6` | HUD chip aria-label (screen reader only) | Read out by assistive tech. "6" and "12" above are examples; the number is whatever the player earned. |
| `Respect so far 12, trip cap reached` | HUD chip aria-label at the trip cap | Same, with the extra word for screen readers. |
| `+9 (max for this route)` | Result screen, Respect row, when the trip hit its cap | Shown on the dd of the Respect row. Without "(max for this route)" when the trip was under the cap. |
| `Trip 2` | Result-screen breakdown line, "trip" row | The completion row. 2 on a terminus, 1 on an early end after one full segment, 0 on a quit. |
| `Loads 3` | Result-screen breakdown line, "loads" row | The full-load row. Full loads carried this trip, capped at 3. |
| `Hoots 2` | Result-screen breakdown line, "hoot" row | The horn row on a vehicle with no horn nitro (the stock tuk tuk). |
| `Boosts 2` | Result-screen breakdown line, "boost" row | Nitro and overlap bursts, shared cap. |
| `Cleared 1` | Result-screen breakdown line, "cleared" row | Riders scattered aside by the horn, 1 per 2 scattered, capped 2. |
| `Dodges 1` | Result-screen breakdown line, "dodge" row | Near misses, 1 per 3, capped 2. |
| `Chains 2` | Result-screen breakdown line, "chain" row | Combo-cap pickups, one credit per chain streak, capped 2. |
| `Trip 2 · Loads 3 · Hoots 2 · Cleared 1 · Dodges 1` | Result-screen breakdown, non-zero rows only | Rows are joined with middle dot ( · , U+00B7); only non-zero rows appear. |
| `Hoots capped` | Result-screen "capped" line | One per capped action. The word is muted (lighter colour). |
| `Loads capped`, `Boosts capped`, `Cleared capped`, `Dodges capped`, `Chains capped` | Result-screen "capped" line | Same pattern for the other actions. |
| `Dent +2 (contact)` | Result-screen dent-change line, when the dent went up from a cyclist, animal or cart contact | The word "contact" is muted. |
| `Dent +4 (kanjo)` | Result-screen dent-change line, when the dent went up from a kanjo offence | "kanjo" word is muted. |
| `Dent -2 (clean trip)` | Result-screen dent-change line, when a clean completed trip repaired a dent | "clean trip" is muted. |
| `Manamba 50: 18 to go` | Result-screen progress line | The next tier, its number, and the points to go. On the top tier it reads `Legend ya Mtaa: top tier`. |
| `New rank: Dere (driver, a proper matatu driver)` | Result-screen "new rank" line, when a tier is crossed up | Only when the rank went up. The gloss is in parentheses; the yellow is the shipped accent colour. |

Internal note: a quit always pays trip 0, but other action rows (loads, hoots, boosts, cleared, dodges, chains) still earn on a quit. A clamped trip earns the early-end 1 if at least one full segment was driven, the same as a crash (recorded in R2 code for Banja: a clamped early end is treated as a crash for Respect; the dent already punishes it). This matches REV8-4-RESPECT 3.1 row 1 and the plan note.

## SELF-EVAL (R1)

- Model and launch: Claude Fable 5.2 (`claude-fable-5-2`), Claude Code CLI, one session, 17 November 2026 (`.build-logs/launch-respect-r1.sh`). One sub-agent, used only for the fresh-context review. No paid spend, no push.
- Rounds: 2 builder and reviewer rounds (cap 5). Codex round 1 FAIL (1 must-fix), round 2 PASS.

| # | Result | Evidence |
| --- | --- | --- |
| 1 Meter | Pass | `respectOf` in `js/progress.js`; 0k checks "AC-1 and AC-5" (150 + 5 + 37 + 11 - 6 = 197; 30 - 60 reads 0) and "Respect is never spent" (9 kinds of purchase leave play, carried, by and the dent as they were). The respect record holds only `dent, play, by, carried`. |
| 2 Ladder | Pass | `D.RANKS` equals spec 4.2 row by row with glosses; edges 49/50, 149/150, 299/300, 449/450, 799/800, 1199/1200, 1799/1800. |
| 3 Numbers | Pass | `needRespect` car 20 to h3b 320 unchanged, bands as spec 5.2; the phase 7 table hash still matches with the old ladder put back; gate value checked at gates 0, 20 and 240, and on the van at core 225. |
| 4 Gate table | Pass | `D.partGate` and `D.kitGate` against tables typed from spec 5.3 to 5.6: 39 part tiers, 11 kits and extras, Headlights 0; kits 150 / 450 / 800, overlap 150 / 450 / 800 / 1,200. |
| 5 Cash alone | Pass | With KSh 900,000 and every other gate open: 32 gated part tiers, 6 kits, Charging ports, the market run licence and the van are refused one point under the gate with no write, and bought in one write at the gate; 6 Mgeni tiers, the Taxi and Headlights are bought at a meter of 0 to 40. Order of reasons per 7.3 checked on 14 cards. |
| 6 Migration | Pass | 9 old saves (two are the worked examples of spec 6: 309 and 294): nothing written on load, play = 2 x trips, by all zero, carried exact, no top-up, everything owned still owned and usable, the credit stored once by the first write, no second credit; the backup, newer-build and two-tab paths. The fresh-context reviewer also ran 4,000 random old saves through the b8e3df9 build and this one: identical except for the new keys. |
| 7 Dent | Pass | A dent of 60 locks overlap 2 where it was on sale and removes nothing (tiers, kits, vehicles, licences, loadout, equip). |
| 8 Permits, crew, option B | Pass | Stage permit and crew bought at a meter of 0; no Respect number in `D.HUBS` or `D.CREW`; the van's option B factor, run config and trip bonus identical with 7,000 more Respect from play and carried; four offences; Style 0. |
| 9 Nothing else moves | Pass | Goldens 23/23; sha256 of `js/game.js`, `js/core.js`, `js/render.js`, `js/art.js`, `js/audio.js`, `js/testmode.js`, `tests/sim-golden.cjs` equal to b8e3df9; schema 1; no write on load; no URL, fetch or socket in the two edited files; the plan directory, the sim and `/workspace/fable-game` were not written. Test mode with a real old save in storage writes only test-prefix keys. |
| 10 Suite and process | Pass | `node tests/run-tests.cjs` **819/819, exit 0** (793 earlier checks plus 26 in 0k), no console error, 6,720 requests all `file://`, 5 machine freezes (1,590 s) absorbed by the harness; `out/` restored and clean; Codex PASS; local commit; report and R2 plan written. |

- Score: 10/10. Ship?: **no, not on its own.** R1 is one phase of four and must not reach players without R2: the gates are live but no play Respect can be earned yet. Phase R1 only, committed locally.
- Runs that did not count: (1) a first full suite was stopped by me at 299 passes, 0 failures, to fix the Codex must-fix (`.build-logs/rev8-4-R1-run-tests-attempt1-stopped-for-codex-fix.log`). (2) A second ran to the end at 815/819: the four failures were one phase 5 browser check, at four sizes, that still expected 6 ranks on the Crew ladder; the layout itself passed (`.build-logs/rev8-4-R1-run-tests-attempt2-815-of-819.log`). The third run is the counted one.
- Codex must-fix (round 1), fixed: `P.buyKit(vid, 'ext1')` took the cash and stored a look that sanitize drops. It predates R1 (shipped in phase 5) and no screen reaches it, but it was a real cash-loss path. `P.kitCard` now has no card for an extras tier, so there is nothing to buy that way; `P.buyPart(vid, 'extras')` is unchanged. New check in 0k.
- Deviations from the spec, both judged safe by Codex and by the fresh-context review:
  1. Spec 6 says the migration runs on first load and "the same write sets `flags.rev84`". The build never writes on load (an older Must-Pass, the same pattern as Headlights in phase 6): the credit is a sanitize rule, the same answer on every load, kept in the working copy and stored with the next real write, after which it is never computed again.
  2. Spec 7.3 puts the level reason before the Respect reason. Phase 9 showed Respect before level on the Overlap card. R1 follows 7.3 on every part card, overlap included; the gate itself is unchanged.
- Earlier tests edited (each with a comment, no assertion dropped): `tests/career5-node.cjs` (ladder text; one description), `tests/career5-browser.cjs` (8 ranks on the Crew ladder, was 6), `tests/career6-node.cjs`, `career7-node.cjs`, `career8-node.cjs` (`flags.rev84` in the flag list; descriptions), `tests/career7-node.cjs` (the phase 6 ladder put back before the table hash), `tests/career9-node.cjs` (the tuk tuk Nitro boost fixture given 300 play so tiers 3 and 4 pass their new gates; level before Respect on the Overlap card, with a new assertion that the gate still reads `Needs respect 450` once the level is reached), `tests/run-tests.cjs` (section 0k).
- Known limits of R1, all planned for later phases: no play is earned yet (R2); the Crew tab total includes play and carried but shows no Play row, so on an old save the rows do not add up to the total until R3; locked reasons keep the shipped wording (R3); test mode does not bypass Respect gates yet (R3); `MR.VERSION` stays 1.8.0 (R3); the official sim is not run (R4, AC-17 blocked on Ian's fold-in approval).
- Risks to carry (from the fresh-context review): an 8.4 save loaded and written by an older cached build loses `flags.rev84` and is credited again from its trip count on the next 8.4 load (ownership and cash intact; play earned since would be lost). Spec 6 says downgrade is unsupported; it starts to matter once R2 awards exist, so R3 should consider a cache-busting query on the script tags with the version bump.
