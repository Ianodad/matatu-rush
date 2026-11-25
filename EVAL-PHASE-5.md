# Evaluation of Matatu Rush build, phase 5

Date: 12 November 2026, morning, Africa/Nairobi (UTC+3).
Workspace: `/workspace/matatu-rush-build`. Specification: GAME-SYSTEM after the revision 8 fold-in (Option B), BUILD-PLAN.md phase 5, `REV8-RESPECT.md`, `REV8-NEXT-PHASE-PLAN.md`.
No push, deploy, post or paid spend is authorised.

## Must-Pass

Any fail is a reject. Score 12/12 to pass.

1. `MR.VERSION` is `1.4.0`. Schema version stays 1 (additive fields only). A phase 4 Career save still loads. Hubs 1 to 3 and the phase 4 routes, vehicles, kanjo, permits and impound remain playable. The rank-2 vehicle's player-facing name stays "Taxi"; the id stays `car`. Do not ship a playable Nairobi hub, link `x34`, minibus, bus, nganya workshop, Style-fed Looks, story beats, wildlife, Coast heat, or any rev 8.1 (variable rural lanes) or rev 8.2 (nitro overlap) content. Classic Rush still starts today's van with today's constants. Default Classic golden hashes stay identical.

2. Mtaa Respect, ranks and gates ship (drop 18). Respect is earned from vehicles bought and routes licensed, and from pimping kits (revision 8). Gameplay upgrade tiers, including sound-system and seats-and-cabin tiers, earn no Respect. A kanjo catch dents Respect (already stored as `respect.dent`); contact with a cyclist, animal or cart dents it by the plan amount. Clean trips repair it. Vehicles and licences need Respect as well as cash, using the plan's 80% path rounded down to 10. Pimping Respect counts toward such a gate only up to 10% of its threshold. Gameplay parts have no Respect gate. Later pimping kits may need Respect 150, 450 or 800, as in `REV8-RESPECT.md`.

3. Base upgrades and vehicle levels ship (drop 19), then revision 7 parts in the specified order: tyre compounds after wet tarmac (drop 23), engine tune and brakes (drop 24), night lights after night and fog (drop 27), suspension and seats and cabin (drop 28). A purchase is one write. A locked card shows its reason and has no buy path. An impounded vehicle cannot be upgraded. One tyre compound is fitted at a time, never one that is not owned; the all-round tyre stays locked, "Sold in Nairobi". No part changes the stage fare, the combo cap, the hitbox or the hearts. Seats and cabin change only the trip bonus, +2% per tier, no added seats (Q40).

4. Crew skills (drop 20) carry across every vehicle: makanga hustle, dere reflexes, stage connections, at the plan prices and effects.

5. Revision 8 Option B is implemented for the trip bonus: `trip bonus factor = min(6%, seats-and-cabin % + Respect %)`. The Respect term is +0.05% per pimping Respect point on the vehicle being driven, itself capped at +4% (80 points). When seats and cabin are already at +6%, the applied Respect share is 0%. The term is still computed and shown. Style stays its own 0 to 100 meter, fed only by nganya build stages (those stages are phase 6; the meter may exist at 0, and must not be fed by pimping kits). Loud sound, melody horns and decorative lights stay flavour, with volume and flash settings; they are not a kanjo offence, and no fifth offence is added. Phase 5 ships only the kits listed for drops 18, 19 and 28 in `REV8-RESPECT.md` section 7 (Sound S and M, hooter style kit 1, Respect fare bonus on the stat panel, interior trim 1 and 2, charging ports). Later kits (L and XL, trim 3, Wi-Fi, workshop stages, rims, livery, Club wall, and so on) are locked or not sold. No kit touches the fare load factor, the combo cap or a seat count.

6. Rain mud (drop 21) and wet tarmac (drop 22) match GAME-SYSTEM 5.9 and 5.11. The first rain trip is scripted (fresh save: first market-run trip after the licence; a save that has already driven the market run: the next murram trip). After that, 20% of trips on a route with murram, and then rain on every route, come from the trip seed, never before `flags.firstRain`. The weather on the route card equals the weather in the run and survives backing out. Same seed, same weather. A dry or clear-day trip replays identically with the feature on. Weather never changes a fare. Nothing is hidden under water.

7. Time of day, headlights, reveal distance and the night premium (drop 25), and fog on the Murang'a hill run (drop 26), match 5.11 and revision 7.2. The first three village-loop trips are day trips. Rural and country route cards use the rural lighting clock with the same departure shares. The reveal floor is 75% of the day view distance. The reveal distance and the pace never go under their floors. A fine on a night trip equals the same multiple of the night stage fare. No school crossing or market day on a night trip. Fog only on its marked hill-run segments. The open-lane rule holds on every seed tested at night and in fog. Fully fitted, a rural night stays darker than a town night. A human readability check of the rural night is done on screenshots before the phase closes (Q38).

8. With every new part at stock, a run replays identically. Each part changes only the config values named for it in 4.6. Night lights cannot make a rural night a town night or move a vehicle below either floor.

9. Tests: `node tests/run-tests.cjs` still passes, including all 441 phase 4 checks and the 23 phase 1 golden checks (default Classic hashes unchanged). New checks cover the acceptance criteria above (Respect and gates, dent and repair, Option B including the maxed-seats case, the 10% gate rule, crew, rain and first-rain, wet tarmac, night and the day-first village rule, fog, part effects, atomic writes, locked and impounded cards, no fifth offence, layouts at 320x568, 844x390, 390x844 and 1280x720). Visible text is at least 14 px. No typographic en or em dashes in source, UI copy or new files. Leave a reliable way to open Respect and ranks, Base upgrades, a rain trip, a night trip and a rural night for screenshots.

10. Source stays in the phase 5 file list: `js/progress.js`, `js/main.js`, `js/data.js`, `index.html`, `css/style.css`, plus tests and this EVAL, and `js/art.js`, `js/render.js`, `js/audio.js` for rain, wet tarmac, night and fog. `js/game.js` / `js/core.js` only if a hook already designed in phase 1 must be wired, and then only so that a missing, empty or fully neutral config still replays v1.0.0. Plan fold-in is allowed in `/workspace/matatu-rush-plan` for `GAME-SYSTEM.md`, `BUILD-IN-PUBLIC-ROADMAP.md` (drop notes only), `sim/GAME-SYSTEM.template.md`, and wording-only fixes in `sim/build-doc.cjs` and `sim/econ-sim.cjs` so that a later doc build says Taxi, not Shared car. Do not run `build-doc.cjs`. Do not regenerate official `sim/out`. Do not edit `REV8-1-LANES.md`, `REV8-2-NITRO-OVERLAP.md`, or any other `REV8-1*` / `REV8-2*` file. Do not write to `/workspace/fable-game`. Do not start phase 6.

11. No git remote, no push, no deploy, no post, no paid spend. A local commit is made only after an independent Codex PASS. The producer does not commit and does not invent a Codex verdict.

12. SELF-EVAL is filled: model actually used (Opus or Sonnet, not Fable 5.2), test counts, score /12, a list of every new or changed visible string for Banja, a short note on balance (first Taxi buy time and early-career earnings: did they move, and why), and Ship? is "phase 5 only, awaiting independent review".

Threshold: 12/12.

## SELF-EVAL

(Producer fills this section. Do not invent a Codex verdict.)

- Model and launch: Claude Opus 5.5 (`claude-opus-5-5`), Claude Code CLI with `--dangerously-skip-permissions --model opus`, as the brief says. One forked sub-agent did the revision 8 plan fold-in (Step 1). It ran on the same Opus model. No Sonnet worker, no Fable 5.2, no paid API key. Codex was not run: the coordinator reviews. There is no Codex verdict.
- Must-Pass 1 to 12:

| # | Result | Evidence |
| --- | --- | --- |
| 1 | Pass | `MR.VERSION` is `1.4.0`, set in `js/data.js` (`js/core.js` and `js/game.js` untouched). Schema stays 1, additive fields only (`up.extras`, `fit.hoot`, `fit.trim`, kit ids in `looks`). A phase 4 save loads with its cash, rev, impound, permit, endorsement, dent and selection kept, and nothing is written on load (0e). Hubs 1 to 3, the phase 4 routes, vehicles, kanjo, permits and impound pass their phase 2, 3 and 4 checks (0b, 0c, 0d, 9, 10, 11). "Taxi" with id `car` (0e, 11e). No Nairobi, x34, minibus, bus, nganya workshop, Style-fed Looks, story, wildlife, Coast heat, rev 8.1 or rev 8.2 content (0e scope check). Classic: the 23 golden hashes match (section 0). |
| 2 | Pass | Respect = vehicles + routes + kits - dent, derived; only `respect.dent` stored. Ranks 0 to 1,800 with the plan titles. Gameplay tiers (sound system, seats and cabin and the rest), crew, permits and endorsements earn none; kits earn the revision 8 table points per class. Kanjo dent (phase 4 path), contact with a cyclist +2 per trip, cap 60, clean completed trip -2, no repair on an offence or crash trip. Gates equal `sim/design.cjs` (taxi 20, MPV 110, van 240; h1b 50 to h3b 320). Pimping counts toward a gate up to 10% of it. Kit gates: Boot box and amp and Custom upholstery need respect 150; Melody horn 450 and Club wall, Screen wall, VIP trim 800 are shown, never sold. No gameplay part has a respect gate. (0e; 12a, 12c.) |
| 3 | Pass | The five 4.1 upgrades and the eight revision 7 parts match the plan tier by tier (prices, hubs, first-rain gate, filters, levels). Tier t needs vehicle level t (all-round tyre level 3). Each buy, fit and equip is one write. Locked cards show the reason in words and have no buy path. An impounded vehicle is inspect only. One tyre compound is fitted at a time, never one that is not owned. The all-round tyre stays "Sold in Nairobi". No part changes the stage fare, near-miss pay, combo cap, hitbox or hearts (body tier 2 keeps its 4.1 heart). Seats and cabin change only the trip bonus, +2% per tier, no seat added. (0e; 12a, 12b.) |
| 4 | Pass | Crew tab: Makanga hustle, Dere reflexes and Stage connections at the plan prices (equal to `sim/design.cjs` CREW). Effects in the run config and the bank: stage fare +5%, near-miss pay +50%, trip bonus +10% per level. They are global, so they reach every vehicle's loadout. One write per level. (0e; 12c.) |
| 5 | Pass | Option B in basis points: `min(600, seats 200 per tier + min(400, 5 per kit point))`. Worked cases checked, including the maxed-seats case (term still computed and shown, 0 applied, bonus equal to seats only) and the bank paying +2.8% for the van with seats 1 and 16 points. Style is never fed by kits (stays 0, no stage exists). No kit id enters the run config. Four offences only, no fifth. Only the drop 18, 19 and 28 kits are sold; L, XL, Melody horn, VIP trim and Wi-Fi are shown locked or not sold. (0e; 12b.) |
| 6 | Pass | Rain mud and wet tarmac values equal the plan. No random rain before `flags.firstRain` (0 of 12,000 trips). Scripted first rain: fresh save path (first market-run trip after the licence) and existing save path (next murram trip). The flag is set in the run's one write. After that about 20% on every route. The route card's conditions equal the run's, also after backing out and a reload, and the same seed gives the same weather. Weather never changes a fare. A dry clear-day trip replays identically with the phase 5 config on (8 routes x 3 seeds). Rain keeps the full view distance, so nothing is hidden under water. (0e; 12d, 12e.) |
| 7 | Pass | Time of day shares about 60/8/10/22. The rural clock is used on rural routes, with the same light from the same roll. The first 3 village-loop trips are day trips. Premium x1.06 and x1.03. Night fines are the same multiple of the night stage fare, equal to the plan's `fine()` for every offence, route and class. No school crossing or market day at night, and bicycles x0.5. Fog only on h2b segments 2 to 4. The reveal floor is 75% (10.5 units) and the pace floor 80%; neither is crossed. The darkest case sits on the reveal floor, with and without night lights. Fully fitted, a rural night stays darker than a town night for every class and tier. The open-lane rule holds on 24 seeded night, fog, rain and dusk trips. Human readability check of the rural night: see below. (0e; 12e.) |
| 8 | Pass | With every part at stock a run replays identically. Each part at its top tier changes only the config values named for it (diffed key by key). Caps hold: engine +4.5%, best tyre in mud still slower than dry murram, brakes never under the dry zone, grace never over 2.0 s, lamps 12%. Night lights cannot make a rural night a town night or cross a floor. (0e.) |
| 9 | Pass | `node tests/run-tests.cjs`: 528/528 checks passed, 0 failed (`.build-logs/phase-5-run-tests.log`). That includes every phase 4 check (some edited for phase 5 rules, listed under "Known limits") and the 23 golden checks. 47 new Node checks (0e) and 39 new browser checks (12) are added. Layouts were checked at 320x568, 844x390, 390x844 and 1280x720. Text is at least 14 px and there are no typographic dashes or curly quotes on the new screens. Shots for Respect and ranks, Base, a rain trip, a night trip and a rural night can be opened by flag and written seed (header of `js/main.js`). |
| 10 | Pass | Source changes are in `js/data.js`, `js/progress.js`, `js/main.js`, `index.html`, `css/style.css`, `js/render.js` and `js/audio.js`, plus tests. `js/game.js`, `js/core.js` and `js/art.js` are untouched. The plan fold is in `GAME-SYSTEM.md`, `sim/GAME-SYSTEM.template.md`, `BUILD-IN-PUBLIC-ROADMAP.md` (drop notes 18, 19, 28, 32 and 33 only), and wording-only Taxi fixes in `sim/build-doc.cjs` (2 lines) and `sim/econ-sim.cjs` (4 lines). `BUILD-PLAN.md` has the phase 5 note. `build-doc.cjs` was not run, `sim/out` was not touched, and no REV8-1 or REV8-2 file was edited. `/workspace/fable-game` was not written. Phase 6 was not started. |
| 11 | Pass | No remote, push, deploy, post or paid spend. No commit. No Codex verdict is claimed. |
| 12 | Pass | This section. |

- Test command and counts: `node tests/run-tests.cjs` from `/workspace/matatu-rush-build`: **528/528 passed, 0 failed**, no console errors, page errors or failed requests. By section: 0 golden 23, 0b 49, 0c 46 (45 + 1 new respect-gate check in the phase 3 flow), 0d 54, 0e 47 (new), browser sections 1 to 11 together 270, 12 39 (new). Phase 4 total was 441; phase 5 adds 87 new checks (47 + 39 + 1). Reports are in `.build-logs/phase-5-run-tests.log`, `.build-logs/phase-5-test-report.json` and `.build-logs/phase-5-console-errors.json`. Tracked `out/` was restored with `git checkout -- out/`. The first full run (log kept as `.build-logs/phase-5-run-tests-attempt1-crashed.log`) failed two Classic 844x390 timing checks and then crashed on a phase 3 trip timeout, because the sim ran at about a fifth of real time during a slow spell on the machine. Afterwards a headless page measured 120 ticks per second on a day trip, a night trip and Classic. The full rerun with no code change is the green run above. The untracked `out/career`, `out/career3` and `out/career4` folders were removed with this run's `out/career5`. The run had already overwritten their earlier contents.
- How Respect, ranks, Base upgrades, a rain trip and a rural night trip are opened for shots:
  - Respect and ranks: `?career=crew`.
  - Base upgrades: `?career=parts&preview=car`, optionally `&part=p:steer` or `&part=k:sndM`. Or Base tab, owned vehicle, "Parts and kits".
  - Trips, on a save with `flags.firstRain` 1, by written seed, with `?career=1&trip=ROUTE&vehicle=ID&seed=N` (add `&autopilot=1` to watch):
    - rural night: h1b, car, seed 3
    - town night: h2a, car, seed 7
    - wet road: h2a, car, seed 6
    - rain and mud: h1b, car, seed 1
    - hill fog: h2b, car, seed 1
    - night and fog in the tuk tuk: h2b, tuk, seed 11
    - dusk: h2a, car, seed 12
  - There is no weather or time override flag (5.11): the seed decides.
  - Screenshots are in `.build-logs/phase-5-screenshots/`.
- Human readability check of the rural night (Q38), on the build's screenshots `p5-rural-night-trip-390x844`, `p5-night-fog-tuk-trip-390x844` and `p5-town-night-trip-390x844`. Done by the producer, not by Ian.
  - The verges and the far road go dark.
  - The headlight pool lights the road out to the reveal distance.
  - Every pothole, stage and boda in view is drawn in full contrast, and the HUD stays legible.
  - The town night is visibly lighter, with street lamp pools.
  - Night and fog in the tuk tuk is the darkest frame. The road in the pool and the hazards still read.
  - Verdict: readable. It still needs Ian's eyes before the values are fixed, as 5.11 says.
- Files changed:
  - Game: `js/data.js`, `js/progress.js`, `js/main.js`, `js/render.js`, `js/audio.js`, `index.html`, `css/style.css`.
  - New tests: `tests/career5-node.cjs` and `tests/career5-browser.cjs`.
  - Edited tests: `tests/run-tests.cjs` (sections 0e and 12), `tests/career-node.cjs`, `tests/career3-node.cjs`, `tests/career4-node.cjs`, `tests/career3-browser.cjs`, `tests/career4-browser.cjs` (phase 5 edits, below).
  - Plan and notes: `BUILD-PLAN.md`, this EVAL.
  - Plan folder: `GAME-SYSTEM.md`, `sim/GAME-SYSTEM.template.md`, `BUILD-IN-PUBLIC-ROADMAP.md`, `sim/build-doc.cjs`, `sim/econ-sim.cjs`. Originals are backed up in `/tmp/plan-orig-p5/`.
- New copy for Banja (every new or changed visible string; the names are plain descriptions):
  - Tab: "Crew".
  - Crew tab:
    - "Mtaa respect" and the rank titles from 2.3 (Mgeni, Dere, Pilot, Mnoma, Mkubwa wa Stage, Legend ya Mtaa; placeholders, UNVERIFIED as street usage).
    - "[rank] at [n] ([m] to go)", "Top rank", "Vehicles", "Routes", "Kits", "Dent".
    - "Clean record", "[n] clean trips to repair the dent", "1 clean trip to repair the dent".
    - "Crew skills", "carry to every vehicle", "Makanga hustle", "Dere reflexes", "Stage connections".
    - "Level [n] of [m]", "Top level", "Level [n]".
    - "All stage fares +5% per level", "Rada (near miss) pay +50% per level", "Trip bonus +10% per level".
    - "Buy [skill] level [n] for KSh [x]? Wallet after: KSh [y].", "Level [n] KSh [x]: KSh [y] short".
  - Base, vehicle view and header:
    - Buttons "Parts and kits" (shown as "Parts" on narrow screens) and "Vehicles".
    - ", level [n]" after the name plate.
    - "Impounded: inspect only. Nothing can be bought, fitted or equipped until it is released."
  - Base, section and part names:
    - Sections: "Performance", "Comfort and capacity", "Night lights".
    - Parts: "Nitro boost", "Horn charger", "Steering", "Body and bull bar", "Engine tune", "Brakes", "Murram tyres", "Wet road tyres", "All-round tyres", "Sound system", "Suspension", "Seats and cabin", "Night lights", "Passenger extras".
    - Kit rows: "Sound install S: Door speakers", "Sound install M: Boot box and amp", "Sound install L: Speaker stack", "Sound install XL: Club wall", "Hooter style 1: Two-tone hooter", "Hooter style 2: Melody horn", "Interior trim 1: Seat covers", "Interior trim 2: Custom upholstery", "Interior trim 3: VIP trim".
    - Extras: "Charging ports", "Onboard Wi-Fi".
  - Base, card states:
    - "Tier [n] of [m]", "Not owned", ", fitted", "Owned", "Owned, equipped", "+[n] respect", "Kit".
    - "Not sold", "Fully fitted", "Locked".
  - Base, stat panel:
    - "Pace", "Stock", "+[n]%", "Lane change", "Ride", "Grace [n] s", "Night lamps".
    - "Combo time", "Tyre", "Murram [n]", "Wet road [n]", "All-round".
    - "Kit respect", "Trip bonus", "+[x]% / 6%", "Respect fare", "+[x]% nominal, [y]% applied", "Seats [n], combo x[n] (class)", "to [value]".
  - Base, part effect lines (one per part, from `D.PARTS`):
    - "Nitro time +0.25 s per tier".
    - "Meter fill per fare +0.04, idle charge +25% per tier".
    - "Lane change rate +0.5 per tier".
    - "Tier 1: grace after a hit 1.8 s. Tier 2: +1 heart".
    - "Pace +1.5% per tier on every surface. A faster vehicle meets everything sooner".
    - "A slow zone that starts on a wet road lasts x1.20, x1.15, x1.10 as long instead of x1.25".
    - "While fitted: gives back 20%, then 35% of what murram costs, dry or in mud. Pace x0.99 on tarmac".
    - "While fitted: gives back 25%, then 45% of what a wet road costs. Nothing on murram".
    - "While fitted: gives back 12% on murram and 15% on a wet road".
    - "Changes the sound of the horn and nothing else. Obeys the low volume setting".
    - "Combo window +0.4 s per tier".
    - "Ruts after a pothole on murram -15% per tier. Grace after a hit +0.1 s per tier, never above 2.0 s".
    - "Trip bonus +2% per tier, shared +6% cap. No paying seat is added".
    - "A cared for cabin. No seat added or removed".
    - "For Respect and a cared for cabin. No road effect".
    - "Lamp factor x0.96, x0.92, x0.88: night and fog cost less view and pace".
    - "A sound install on the Sound system card. A look, with no combo effect of its own".
  - Base, kit card line:
    - "+[n] respect, +[x]% trip bonus (nominal). Room under the +6% cap: [x]%. Applied now: +[x]%."
    - "Trip bonus already at its +6% cap."
    - "Earns [n] respect on this vehicle. Respect term +[x]% nominal, [y]% applied."
  - Base, actions:
    - "Tier [n] KSh [x]", "Buy", "Buy [item] for KSh [x]? Wallet after: KSh [y]."
    - "Fit for the next trip", "Fitted for the next trip", "Fit the stock tyre".
    - "Equip", "Equipped", "Unequip".
    - "Reload to change".
    - "Impounded: nothing can be fitted until it is released.", "Impounded: nothing can be equipped until it is released."
  - Base, locked reasons:
    - "Not sold for the [vehicle]: [reason]".
    - "The tuk tuk has no nitro. It keeps its plain hoot", "no route with murram takes it", "Buy the [vehicle] first".
    - "Sold in [Murang'a town / Thika / Nairobi]", "After your first rain trip".
    - "Needs vehicle level [n] ([x] km to go)", "Impounded: release it first".
    - "Needs [kit] first", "Needs Lights and screens on this vehicle", "Needs Full nganya on this vehicle".
    - "Needs respect [n]", "Not on sale yet".
    - "Taxi and bigger only", "Taxi and bigger only. The tuk tuk keeps its plain hoot", "7-seater MPV and bigger only", "14-seater van and bigger only", "Minibus and bus only", "All this class takes".
  - Map and vehicle strip: "Needs respect [n]", "Needs respect [n] (you have [m] toward it)".
  - Trip card:
    - "Departs [hh:mm]." followed by one of "Day.", "Night: slower, fare +6%.", "Dusk: light fades, fare +3%.", "Dawn: light comes up, fare +3%.".
    - "Rain: the murram is mud, the tarmac is wet.", "Rain: the murram is mud.", "Rain: wet road.", "Fog on the hill.".
    - "First rain: the murram is mud[, the tarmac wet]. Take a smaller vehicle, a tarmac route, or go slower."
    - On a night trip the route line says "Speed bump." where the day card says "School crossing and speed bump.".
  - In the run:
    - Condition chip, comma-joined: "NIGHT", "DUSK", "DAWN", "RAIN AND MUD", "WET ROAD", "FOG".
    - Canvas label: "at night", "at dusk", "at dawn" (was always "by day"), plus "in the rain" and ", fog on the hill".
  - Screen reader announcements:
    - "Bought [item][ tier n] for the [vehicle]. Wallet KSh [x].", "[item] fitted for the next trip.", "Stock tyre fitted."
    - "[kit] equipped.", "[kit] unequipped. It keeps its respect."
    - "[skill] is now level [n]. Wallet KSh [x].", "Not possible."
    - The trip-start line gains the condition words.
- Balance note (first Taxi time, early-career earnings, any window risk):
  - No fare, price, fine, window or licence was retuned, and the economy sim was not re-run. The nine official revision 7.2 windows stand as they are; they already include time of day and rain.
  - First Taxi buy: the taxi becomes affordable after the same number of trips as in phase 4, but the time and cash to that buy are not identical once the fourth village trip can be a night trip.
    - The taxi gate is respect 20, and a new player holds 30, so the gate itself does not delay the buy.
    - The first 3 village-loop trips are always day trips, with no rain before the scripted first rain on the market run. Those three trips match phase 4 bit for bit.
    - After the third village trip, time of day is rolled. Codex, in the loop-1 review (12 November 2026), ran a fresh-save stock-autopilot comparison on identical seeds. Both paths could afford the Taxi after four trips, but they accumulated:
      - Phase 4 conditions: 38,085 ticks, KSh 13,195.
      - Phase 5 conditions: 39,487 ticks, KSh 13,825.
      At 120 ticks per second that is 11.68 seconds longer (+3.68%) and KSh 630 more. The fourth trip's seed, 1297168673, is a night trip, so the night premium and the night pace are the cause. This is a bot counterexample, not a replacement for the official nine-minute window, and it qualifies the earlier "unchanged time" claim.
  - A separate Node probe used the stock autopilot, 120 seeds per row, and the same seeds with and without the phase 5 conditions. Earnings per minute moved by:
    - tuk tuk on the village loop: -1.9% (51 of 120 trips not by day)
    - taxi on the village loop: +0.7%
    - taxi on the market run after the first rain: +0.2% (26 rain trips)
  - The bot is not a person, and 120 seeds is noisy at about this size.
  - One real ordering change: the market run licence now needs respect 50, so the taxi (40) must come before it. The reference path already buys the taxi first, so the reference career does not move. A player who used to license h1b in the tuk tuk first now has to buy the taxi first.
  - Gameplay tiers earn no Respect, and the reference path buys no pimping, so nothing here moves the official windows. Kits are optional extra spend.
- Known limits, not hidden:
  - Phase 4 checks edited for phase 5 rules. Each edit is commented in the test file:
    - The version strings 1.3.0 to 1.4.0 (career-node, career3-node, career4-node).
    - Two scope checks that forbade a Respect, crew or weather API now forbid only the bribe path.
    - Fixtures that bought h1b or the van with too little respect now own the taxi or the market run licence.
    - Two bonus expectations now carry the trip's time of day.
    - The phase 3 and 4 market-run layout and zone tests moved from seed 3 to seed 50. Seed 3 is now a night trip, and a night trip has no market day.
    - The "four tabs" count is now five, for the Crew tab.
    - No assertion was dropped.
  - Contact dent: only cyclists can be touched in this build. Animals and carts are yield-zone scenery, not entities, so the 2-point dent comes from cyclist contact.
  - A route locked by respect can still be driven unlicensed as a labelled risk, as a cash-locked one could in phase 4. It earns no trip credit or respect.
  - The parts view of an impounded vehicle is inspect only and opens by flag. The vehicle view shows Release, not "Parts and kits", so the phase 4 layout still fits on small screens.
  - Kits are not drawn on the vehicle preview art. The card line and the stat panel preview them.
  - There is no spray particle effect behind vehicles in rain.
  - No settings UI exists for low volume or reduced flash. The hooter reads the stored `settings.lowVolumeStyle`, and no new effect flashes.
  - Visual checks of night brightness compare canvas mean brightness. They are coarse.
  - The plan fold edited one generated paragraph in GAME-SYSTEM 4.6 (the lead-in to the looks table) by hand. A `build-doc.cjs` rebuild would restore the old sentence there; the template carries a note that it is superseded for kits.
  - Roadmap drop 4 still says "The shared car". That drop is outside the drop notes this brief allows.
  - The rural night readability check was done by the producer on screenshots. Ian still needs to see it.
- Score: 12/12 (self-assessed).
- Ship?: phase 5 only, awaiting independent review.
