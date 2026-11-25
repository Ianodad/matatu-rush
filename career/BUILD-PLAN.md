# Matatu Rush build plan

Workspace: `/workspace/matatu-rush-build`
Source of truth: `/workspace/matatu-rush-plan/GAME-SYSTEM.md` (revision 7.2 baseline, Codex PASS 11 November 2026, afternoon, Africa/Nairobi). Revisions 8, 8.1, 8.2 and 8.3 are folded into it by phases 6 to 9, with accepted answers in `/workspace/matatu-rush-plan/DECISIONS.md`.
This copy was cloned from `/workspace/fable-game` at `c5e0764` and has no remotes. The original first-pass build is left as it is. Do not add a remote, do not push, and do not change the live site `ianodad.github.io/matatu-rush`.

## Phase 0 (no code this run)

Calibration waits for Ian's 10 Classic runs and a fare / survival report. Those have not been delivered, so this build uses the plan defaults: prices, windows, premiums and other numbers stay as in revision 7.2. Q15, Q29, Q30, Q31, Q36, Q37, Q38, Q39 and Q40 are already closed and do not block the build. Q38 is closed for the paper defaults only; the human night-readability check is due in phase 5. Q25 stays deferred. Q32 to Q35 stay open with their defaults.

## Buni visual QC (items 1 to 7)

These were requested in the first-pass polish and are already in this tree (commit `c500630` and the Codex PASS in `out/CODEX-ROUND3.md`). They do not belong in phase 1, which may touch `js/game.js` only and must change no visible behaviour.

1. Procedural rooftop variation, ledges, tanks, AC. Already PASS.
2. Soft headlight falloff around three lanes. Already PASS (left fairly faint by design).
3. Reward popup offset and dark outline. Already PASS.
4. Text at least 14 px, short demo line, portrait shops, safe pause/mute. Already PASS.
5. Title cards fit 320x568 and 844x390. Already PASS.
6. Higher-contrast Kanjo title icon. Already PASS.
7. Bundled OFL fonts replace Impact. Already PASS.

Leftover limits from that review, not opened as phase 1 work: on 320 px widths the combo chip can cover most of the left shop strip while a combo is live; reduced-motion paths were not tested; Firefox and Safari were not run. Revisit only if a later polish phase is asked for.

## Phase 1 (this run): Parameterise the sim, zero behaviour change

Goal: `g.start(seed, autopilot, config)`. Every number the plan varies reads from the config, with defaults equal to today's constants. The two-argument call `g.start(seed, autopilot)` must keep working and must match a missing or empty config.

Hooks exist but are off by default:

- `endReason`, trip length, the fundi stop, the inspection hook.
- Revision 5: traffic mix (cyclist and private car kinds, share 0 by default), the yield zone, and the per-trip rain variant of the surface table.
- Revision 6: a fare factor per trip (1), a night level at the start and end of the trip (0 and 0), and per-segment wet, fog and heat values (none), with the reveal distance at today's 14 units.
- A per-segment surface table in the run config, off by default, read by segment index, frozen before `g.start`.

The autopilot obeys the same reveal distance as the renderer, so it never reacts to something a player could not see.

Hubs live after it: none (Classic only).
Files: `js/game.js` only, plus new Node tests under `tests/`. No art, CSS, HTML or README behaviour change.
Drops: none (nothing visible, by design).

Acceptance criteria:

- New Node test: golden event-log hash for several seeds, recorded from the current v1.0.0 behaviour before the change. The same hashes must hold with the traffic mix at 0 and no zones, and with the revision 6 hooks at their neutral values.
- All 138 existing checks must pass untouched.
- Default config is bit-identical in outcome to today's constants: event logs, scores and ticks match the pre-change baseline on the recorded seeds.
- No typographic en or em dashes in new or edited files.
- Tests: `node tests/run-tests.cjs` from this folder.
- Independent Codex review, review only, then a local commit only after PASS. No push.

The planning harness in `/workspace/matatu-rush-plan/sim/harness.cjs` shows the intended in-memory config shape. Use it as a guide, but implement the real API in `js/game.js`. Do not write to `/workspace/fable-game` or `/workspace/matatu-rush-plan`.

## Phase 2 (next, not this run): Career core at the village

Do not start this phase in the same run as phase 1.

Goal: tuk tuk, bounded trips, wallet, Depot, save, and the taxi bought on the Garage tab, which is Base from its first build (GAME-SYSTEM 4.6): the vehicle strip, the preview and the purchase. Hub 1's village loop only. The `MR.store` change for failed writes (12.6). `MR.VERSION` becomes 1.1.0.

Hubs live after it: 1 (village loop).
Files: new `js/data.js`, new `js/progress.js`, `js/core.js` (`MR.store` only), `js/main.js`, `index.html`, `css/style.css`, tuk tuk and car in `js/art.js`.
Drops: 1 to 4.

Acceptance criteria: bank on crash and on terminus, purchase, persistence across reload, corrupt save, backup restore, newer-version save, storage throwing with Career, a write that fails mid-session after storage worked (later progress is kept in memory and never replaced by the older stored save), a second tab that has fallen behind stops writing and asks for a reload, autopilot writes nothing, Depot layout at the four sizes, Classic best and mute untouched with working storage.

The village loop ships as all murram with the tuk tuk and then the car (drops 1 and 4).

## Phase 3: Towns, routes and licences

Hubs 1 to 3 complete. MPV and van. Rural and town themes. Revision 5 traffic by area, rural animals and herders, and settlement slow zones (GAME-SYSTEM 5.10). Files: `js/data.js`, `js/progress.js`, `js/main.js`, `js/art.js`, `js/render.js`, `js/audio.js`, `index.html`, `css/style.css`. Drops 5 to 12.

ACs: unlock rules, trip credit, hub reached only by link, vehicle class filter, balance probe per vehicle and route, hitbox checks per vehicle. No score, fare, combo, horn charge or near-miss event on contact with a cyclist, animal or cart. Hoot and nitro do nothing inside a yield zone. No pickup inside a zone. Combo timer paused in a zone. People on foot have no hitbox. Herd and small-animal encounters only on murram routes in hubs 1 and 2. Same seed, same encounters.

## Phase 4: Kanjo, permits and impound

Inspection, four offences, catch, clamp, fines, impound and release, stage permit, class endorsement, receipt screen. Files include `js/game.js` (inspection via config). Drops 13 to 17.

ACs: compliant runs replay identically with the feature on. Every penalty path, location factor applied once to each fine and never to a release fee. Atomic write. Tuk tuk never impounded. Village loop offers no offence. No path that pays an officer. No fine or receipt from an animal or any road encounter.

## Phase 5: Respect, upgrades, crew, weather, night and parts

Mtaa respect, ranks, gates, Base upgrades, vehicle levels, crew skills. Then rain mud; wet tarmac and rain on every route; time of day, headlights, reveal distance, night premium; fog on the hill run; then the revision 7 parts in the specified order. Revision 7.2: reveal floor 75%, rural or country route cards use the rural lighting clock with the same departure shares, first three village-loop trips are day trips, and a human readability check of the rural night is done before the phase closes (Q38). Revision 8 Respect (option B) is in this phase, as Ian approved on 12 November 2026 at 7:25 AM Africa/Nairobi: pimping kits earn Respect (zero until a kit exists), pimping counts toward a route or vehicle gate only up to 10% of its threshold, gameplay tiers earn no Respect, and `trip bonus factor = min(6%, seats-and-cabin % + Respect %)` with the Respect term +0.05% per pimping point capped at +4% (0% applied once seats and cabin are at +6%). Phase 5 ships Sound install kits S and M and Hooter style kit 1 with the Respect fare bonus on the stat panel (drop 19), and Interior trim 1 and 2 and Charging ports (drop 28); later kits are shown locked or not sold. Style stays a separate meter and there is no fifth kanjo offence. Drops 18 to 28.

Full ACs are in GAME-SYSTEM 13.2, including: dry or clear-day trips replay identically with each new feature on; floors hold; weather never changes a fare; fully fitted, a rural night stays darker than a town night; one write per purchase.

Status: closed. Committed locally as `94dc92e`, `MR.VERSION` 1.4.0, schema 1, tests 529/529, Classic goldens 23/23. Phase 5 shipped revision 8 option B, Sound install S and M, Hooter style 1, Interior trim 1 and 2, Charging ports, and the visual headlights (soft amber beam, street lamp fade). Later kits are shown locked. Do not amend that commit.

## The revision 8 drop: phases 6 to 9 (folded 12 November 2026)

Ian, via Bazu, 12 November 2026, 1:31 PM Africa/Nairobi: "continue with recommendation as Fable and continue". The accepted answers are in `/workspace/matatu-rush-plan/DECISIONS.md`. The handover plan, with the full acceptance criteria, tests, sim rule and string list per phase, is `/workspace/matatu-rush-plan/REV8-NEXT-PHASE-PLAN.md`. The specs are `REV8-RESPECT.md`, `REV8-1-LANES.md`, `REV8-2-NITRO-OVERLAP.md` and `REV8-3-HEADLIGHTS.md` in the plan folder. This section is the short list. Where it and a spec disagree, the spec plus DECISIONS.md wins, and the builder says so in NOTES. One packaging exception is already recorded under Phase 7: the Melody horn (Hooter style 2) ships in Phase 7 with drop 19, not with drop 33 Looks as listed in REV8-RESPECT.md section 13.2. That is a packaging choice only, not a change to kit rules, and the next worker must not move it back to Looks.

Rules for all four phases:

- They ship on content that already exists: hubs 1 to 3, the tuk tuk, Taxi, 7-seater MPV and 14-seater van. No Nairobi, minibus, bus, workshop, Looks section, story, rift, west or coast work. No minibus or bus concept art.
- Each phase folds its own slice of its spec into `GAME-SYSTEM.md` and writes its own `EVAL-PHASE-<N>.md` before any code. The full spec text was not folded into GAME-SYSTEM by the fold job.
- Classic Rush is untouched. The 23 phase 1 golden hashes stay identical and no hash is re-recorded. A missing, empty or fully neutral run config still replays v1.0.0.
- Schema stays 1, additive fields only. Every earlier save still loads.
- Every new or changed visible string is listed for Banja in that phase's EVAL.
- Where an official econ sim re-run is required, the rule is in REV8-NEXT-PHASE-PLAN.md ("Official sim rule"). No existing price, fare, fine or window bound is retuned to make a run pass. If a window fails, stop and report.
- One phase per run. Stop after it, leave the next BRIEF in `.build-logs/`, and do not start the next phase.

### Phase 6: Headlights unlock (revision 8.3)

Goal: Headlights becomes a purchasable Career-wide unlock (KSh 200, GUESS, hub 1, cash only). Until it is owned every Career trip is a day trip. Night, dawn and dusk trips need it. Night lights (`lamps`) gains the lock reason "Needs headlights". Old saves that already drove a night, dawn or dusk trip get it free; Phase 4, day-only and new saves must buy. Preview trips roll as if it is owned. `MR.VERSION` becomes 1.5.0.

Files: `js/data.js`, `js/progress.js`, `js/main.js`, `css/style.css`, `index.html`, tests. No `js/game.js`, `js/core.js` or `js/render.js` change.
ACs: AC-1 to AC-18 of REV8-3-HEADLIGHTS.md section 9.
Official econ sim re-run: required (the reference player buys Headlights at run 1; the shopping list changes).
Drops: none new. It rides with drop 25 ("Night"). Flagged against Q35.
Brief: `.build-logs/BRIEF-PHASE-6.md`.

### Phase 7: Respect and pimping remainder (revision 8)

Goal: what Phase 5 left locked or deferred that needs no Nairobi workshop, no Looks section and no minibus or bus. That is: the Melody horn (Hooter style 2) on sale for the 14-seater van at Respect 450; a settings control for low volume and reduced flash, which every sound and hooter kit obeys; and the kit preview on the vehicle (with a cabin view) for the kits already sold, including locked kits. `MR.VERSION` becomes 1.6.0.

Files: `js/data.js`, `js/progress.js`, `js/main.js`, `js/art.js`, `js/audio.js`, `index.html`, `css/style.css`, tests. No `js/game.js` or `js/core.js` change.
ACs: in REV8-NEXT-PHASE-PLAN.md, Phase 7.
Official econ sim re-run: not required. The reference player buys no pimping, gameplay tiers earn no Respect, and no price, fare, gate or window changes. If any of those becomes untrue, the re-run is required.
Drops: none new. The Melody horn moves from the drop 33 note to drop 19.

Deferred to the Nairobi phases (10 and later), not built here: Sound install L and XL, the Screens slot, light strips and the Full light show, art sets and the Full mural, rims and livery patterns (they ship with the Looks section), Onboard Wi-Fi, VIP trim, nganya build stages and their Respect, the Style meter feed, and every minibus and bus row of the kit, fit and points tables.

### Phase 8: Rural lanes (revision 8.1)

Goal: the five rural routes (h1a, h1b, x12, h2b, b2k where built) are 3 lanes with short, signposted 2-lane pinches, from a per-segment lane table in the frozen run config. DECISIONS.md, Q1: the country tarmac runs h5b, h6b and h8b are not rural and stay 4 lanes, so the minibus and bus never drive a narrowed road. Town, trunk and highway roads stay 4 lanes. Classic stays 4 lanes and `MR.LANES` stays 4. `MR.VERSION` becomes 1.7.0.

Files: `js/game.js` (lanes via config, neutral at 4), `js/core.js` (a comment only), `js/render.js`, `js/art.js`, `js/data.js`, `js/main.js`, `index.html` if a label is added, tests.
ACs: REV8-1-LANES.md sections 4 (the written rules: wait on the verge, no forced merge), 6 and 8.
Official econ sim re-run: required (spawn density and rural earnings change; the plan sim gains the lane tags and the strict rules).
Drops: one new drop, "Narrow road". Its number is set in this phase's fold. No other drop is renumbered without Bazu's say.
Risk: medium at least. It touches the determinism path.

### Phase 9: Tuk tuk nitro and overlap (revision 8.2)

Goal: Nitro boost is sold for the tuk tuk once a Taxi is owned (1.5 s at x1.3, up to 2.25 s). Overlap is a new power-up for the 7-seater MPV and the 14-seater van: the vehicle crosses to the oncoming strip, is untouched, earns nothing, and merges back safely. DECISIONS.md, Q1: overlap is its own upgrade track, gated by Respect, cash and vehicle level, not by Nitro boost tier. Q2: automatic pull-in before every checkpoint, no stay-out, no fifth offence. Blocked on divided roads and inside a Phase 8 narrowing window. `MR.VERSION` becomes 1.8.0.

Files: `js/game.js` (overlap via config, neutral when null), `js/data.js`, `js/progress.js`, `js/main.js`, `js/render.js`, `js/art.js`, `js/audio.js`, `index.html`, `css/style.css`, tests.
ACs: REV8-2-NITRO-OVERLAP.md sections 3, 4, 6, 7.1, 8 and 11.
Official econ sim re-run: required by the spec (the reference player buys the gated tuk tuk Nitro boost and overlap tiers, and the static check "the tuk tuk must have no nitro" is replaced). The plan sim models the whole career, so the run carries the overlap ladder for the minibus and bus as plan data. The build ships overlap for the MPV and van only; the minibus and bus get it with their own phases.
Drops: none new by default (both cards ride with drop 19). Overlap is the natural candidate for its own drop. Flagged against Q35, not decided here.
Risk: medium at least. It touches the determinism path. It comes after Phase 8 because overlap reads the lane table.

## Later phases, shifted by four (not started)

Old phases 6 to 9 keep their content and their drop numbers. Only the phase numbers move. Do not start them until the revision 8 drop is closed and Ian says go.

## Phase 10 (was Phase 6): Nairobi

Link from Thika, five city routes, city-centre kanjo, minibus, nganya workshop and Looks in Base, all-round tyre on arrival. Drops 29 to 33. ACs in GAME-SYSTEM 13.2 (looks change no sim, preview before purchase, decorative lights obey reduced flash).

Revision 8 work that waits for this phase: build stages earn Respect (drop 32); rims, livery, art sets and light strips earn Respect, and Sound install L and XL, the Screens slot, the Full light show, the Full mural, Onboard Wi-Fi and VIP trim go on sale (drop 33); the minibus rows of every kit table, and overlap and Nitro boost values for the minibus. The minibus needs concept art first, which is not part of the revision 8 drop. If a later decision ever narrows a road that licenses the minibus or bus, a trip study, a career run on those classes and an official econ sim re-run come first (REV8-1-LANES.md 5.4).

## Phase 11 (was Phase 7): Story layer

`scene` screen, beats, chapters 0 to 4, Skip, Story switch, replay list. Drops 34 to 35. ACs: beats fire once, never during a run, survive reload, can be skipped and switched off. Text size and dash scan on every line. Career identical with story off.

## Phase 12 (was Phase 8): Rift and west

Naivasha, Nakuru and the bus, the fork, Eldoret, Kisumu, chapters 5 to 8, highway / highland / lake themes, wildlife beats, Mau Summit fog as a named beat. Drops 36 to 40. ACs in GAME-SYSTEM 13.2. The country tarmac runs h5b, h6b and h8b ship at 4 lanes (DECISIONS.md, 8.1 Q1). The bus rows of the kit tables and its overlap tiers ship here, after bus concept art.

## Phase 13 (was Phase 9): Coast, finale and polish

Coast link with the rare elephant full stop, island loop, Coast heat as visual only (revision 7.2: a hot trip replays identically to the same trip without heat, no cooling slow-down), north route after two island trips, chapter 9, finale, milestones, skins, name plates, side branches, reset, README, How to play, new zip. Drops 41 to 48. ACs in GAME-SYSTEM 13.2.

## Standing limits

No typographic en or em dashes. No paid APIs or Higgsfield credits. No installs. No posts, no deploys, no pushes. Files under `/workspace` only, and nothing is written to `/workspace/fable-game`. Schema stays 1. Never a paid API key.

Models: for phases 1 to 5 Claude Code used Opus or Sonnet. For the revision 8 drop (the fold and phases 6 to 9) Ian has authorised Fable 5.2 (`claude-fable-5-2`), 12 November 2026, 1:31 PM Africa/Nairobi, via Bazu. Launch without a paid key (`env -u ANTHROPIC_API_KEY`). Each worker records the model it actually ran in its SELF-EVAL. The old phases 10 to 13 keep the earlier rule until Ian says otherwise.

Codex reviews only and does not fix. The builder does not run Codex unless its brief says so, and never invents a Codex verdict. After each phase, stop. The coordinator commits locally after a Codex PASS; the builder does not commit. Leave the next phase unstarted.
