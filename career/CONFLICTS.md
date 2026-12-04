# Career merge: conflicts and how they were resolved

Branch `career-merge`, based on Ian's Mac master 754f978 ("Merge feat/overlap-shift: Shift fires overlap"). Second parent: `box/career-import` c4b8d3d, an import commit whose tree is the box Career build dcb590b (v1.9.0) minus the `.build-logs/` folder (six small files that tests read are kept). Merge base of the two histories: c5e0764.

## Deploy shape chosen

Live game stays at the repo root, byte for byte as on 754f978. Career lives in `career/` and would be served at `/career/` next to it (for example https://ianodad.github.io/matatu-rush/career/ after a push). This follows Ian's earlier rule "leave the live game untouched". `git diff 754f978 career-merge -- . ':(exclude)career'` is empty.

## Trial merge (recorded, not used)

A plain `git merge` of c4b8d3d into 754f978 stopped on 30 conflict hunks in 7 files. Four more files auto-merged at the root (NOTES.md, README.md, js/art.js, js/core.js), which would also have changed the live game. Both sides built their own "Overlap" feature with different rules, ids (`btnOverlap` vs `btnOvl`), keys and render paths, so a line by line merge is a design choice for Ian, not a mechanical fix.

1. css/style.css: lines 134-170 (ours 9 lines, theirs 25 lines) first ours: .horn:active, .ovl:active { transform: scale(0.97); } | first theirs: .horn:active { transform: scale(0.97); }
2. css/style.css: lines 287-292 (ours 2 lines, theirs 1 lines) first ours:   .pad { flex-basis: 84px; min-width: 52px; } | first theirs:   .pad { flex-basis: 104px; }
3. css/style.css: lines 372-974 (ours 13 lines, theirs 587 lines) first ours: /* ---------- shared board notes (online only; hidden from file://) -- | first theirs: /* ---------- Career (phase 2): title button, Depot, Base, Career rows
4. index.html: lines 56-67 (ours 4 lines, theirs 5 lines) first ours:   <button id="btnOverlap" class="ovl" type="button" aria-label="Overla | first theirs:   <button id="btnOvl" class="ovl" type="button" aria-label="Overlap" h
5. index.html: lines 161-175 (ours 11 lines, theirs 1 lines) first ours:     <form id="nameForm" class="nameform" hidden autocomplete="off"> | first theirs:     <p id="oArrive" class="arrive" role="status" hidden></p>
6. index.html: lines 187-204 (ours 7 lines, theirs 8 lines) first ours:     <div id="overBoardBox" class="boardbox" hidden> | first theirs:     <p id="oRespBrk" class="respbrk" hidden></p>
7. index.html: lines 339-362 (ours 8 lines, theirs 13 lines) first ours: <script src="js/core.js"></script> | first theirs: <!-- revision 8.4 R3: ?v=1.9.0 on every script tag so a stale cached f
8. js/audio.js: lines 354-377 (ours 10 lines, theirs 11 lines) first ours:     ready: function () { sfx(function (t) { tone('square', 523, 523, t | first theirs:     yieldWarn: function () { sfx(function (t) { tone('triangle', 740, 
9. js/game.js: lines 572-583 (ours 5 lines, theirs 4 lines) first ours:         if (g.overlapTime > 0) { | first theirs:         /* yield zone (phase 3): the hoot and the horn nitro do nothin
10. js/game.js: lines 859-865 (ours 1 lines, theirs 3 lines) first ours:           var unfair = (to === playerLane() && e.d < 3.2 && e.d > -1.5 | first theirs:           var unfair = (to === g.lane && e.d < 3.2 && e.d > -1.5);
11. js/game.js: lines 948-966 (ours 15 lines, theirs 1 lines) first ours:       g.boardRank = 0; g.boardId = null; | first theirs:       var data = {
12. js/game.js: lines 1578-1585 (ours 1 lines, theirs 4 lines) first ours:       if (g.combo > 0 && g.overlapTime <= 0) { /* the combo clock hold | first theirs:       /* the combo timer is paused inside a yield zone, and (revision 
13. js/game.js: lines 1590-1603 (ours 4 lines, theirs 7 lines) first ours:       var mxm = C.LANE_RATE * dt; | first theirs:       var mxm = g.laneRate * dt;
14. js/game.js: lines 1656-1663 (ours 4 lines, theirs 1 lines) first ours:               if (g.nitro <= 0) g.horn = Math.min(1, g.horn + 0.34); | first theirs:               if (g.nitro <= 0) g.horn = Math.min(1, g.horn + K.hornFi
15. js/game.js: lines 1735-1740 (ours 2 lines, theirs 1 lines) first ours:         board: readBoard(), boardRank: g.boardRank, | first theirs:         health: g.health, maxHealth: g.cfg.maxHealth,
16. js/main.js: lines 60-75 (ours 2 lines, theirs 11 lines) first ours:   var screen = 'title';       /* 'title' | 'game' | 'pause' | 'over' * | first theirs:   var screen = 'title';       /* 'title' | 'game' | 'pause' | 'over' |
17. js/main.js: lines 83-92 (ours 2 lines, theirs 5 lines) first ours:     horn: $('btnHorn'), hornFill: $('hornFill'), hornLbl: $('hornLbl') | first theirs:     horn: $('btnHorn'), hornFill: $('hornFill'), hornLbl: $('hornLbl')
18. js/main.js: lines 130-139 (ours 2 lines, theirs 5 lines) first ours:     if (name !== 'title') { $('howto').hidden = true; $('board').hidde | first theirs:     el.depot.hidden = name !== 'depot';
19. js/main.js: lines 178-363 (ours 138 lines, theirs 45 lines) first ours:   /* ---------- Top 5 board ---------- */ | first theirs:   /* ---------- Settings (phase 7, revision 8): low volume kits and re
20. js/main.js: lines 381-421 (ours 2 lines, theirs 36 lines) first ours:     MR.online.flush(); /* before the run starts; fire and forget. Noth | first theirs:     career = careerTrip || null;
21. js/main.js: lines 1528-1618 (ours 25 lines, theirs 63 lines) first ours:     var rank = (!g.autopilot && ev.rank > 0) ? ev.rank : 0; | first theirs:     $('overTag').textContent = g.autopilot ? (career ? 'Autopilot trip
22. js/main.js: lines 1980-1997 (ours 1 lines, theirs 14 lines) first ours:     if (!$('board').hidden) { if (k === 'Escape') { closeBoard(); e.pr | first theirs:     if (setFrom) { if (k === 'Escape') { closeSettings(); e.preventDef
23. js/main.js: lines 2005-2016 (ours 4 lines, theirs 5 lines) first ours:       if (k === 'Shift' || k === 'o' || k === 'O' || k === 's' || k == | first theirs:       /* phase 9: overlap on O, S or Down, only on a Career trip whose
24. js/main.js: lines 2030-2044 (ours 6 lines, theirs 6 lines) first ours:       if (k === 'Escape') { if (!e.repeat) toTitle(); e.preventDefault | first theirs:       if (k === 'Escape') { if (career) openDepot(); else toTitle(); e
25. js/main.js: lines 2123-2137 (ours 6 lines, theirs 6 lines) first ours:     bindControl($('btnOverlap'), 'overlap'); | first theirs:     bindControl($('btnOvl'), 'overlap');
26. js/main.js: lines 2209-2222 (ours 2 lines, theirs 9 lines) first ours:     MR.online.flush(); /* a score left pending by an earlier visit goe | first theirs:     var careerFlag = params.career !== undefined && params.career !== 
27. js/render.js: lines 125-137 (ours 2 lines, theirs 8 lines) first ours:       rightLane: { x: r1(roadX + 3 * u), y: 0, w: r1(u), h: H }, | first theirs:       rightLane: { x: r1(roadX + (NLN - 1) * u), y: 0, w: r1(u), h: H 
28. js/render.js: lines 1569-1612 (ours 19 lines, theirs 22 lines) first ours:     var x = playerDrawX(g.px), y = py; | first theirs:     /* phase 9: during an overlap burst the vehicle leans toward where
29. js/render.js: lines 1646-1652 (ours 1 lines, theirs 3 lines) first ours:     if (ovl) drawOverlapBar(g, x, y, warn); | first theirs:     /* phase 9: hazard lights during an overlap burst, and the duratio
30. tests/run-tests.cjs: lines 2798-2854 (ours 5 lines, theirs 49 lines) first ours:   /* ===== 7c. Online: the shared Top 5 board (mocked network, local h | first theirs:   /* ===== 9. Phase 2 Career in the browser: Depot, Base, bank, purcha

## Resolution used for every hunk above

All 30 hunks, and the 4 auto-merged root files: the root keeps Ian's side (754f978) unchanged. Career's side of each file is kept whole under `career/` (`career/css/style.css`, `career/index.html`, `career/js/*.js`, `career/tests/run-tests.cjs` and the rest). Mechanism: `git merge -s ours --no-commit box/career-import` then `git read-tree --prefix=career/ -u box/career-import` (a subtree merge). No conflict needed hand editing, so no game code was changed by the merge.

One added line: `career/index.html` gets `<meta name="matatu-store-ns" content="matatuCareer">` so Career stores under `matatuCareer.*` on the shared origin and never reads or writes the live keys (`matatuRush.best`, `.muted`, `.__probe`, `.top5`, `.auth`, `.pending`, `.onlineBest`, `.lastSend`). This is the hook from box commit ad3439c, reviewed PASS in dcb590b.

## What this does not do (open)

Career's own Classic mode inside `/career/` is the v1.0.0 Classic plus Career. It does not have Ian's Top 5 board, Firebase online board, Overlap/Shift power or the faster ramp. Folding those into Career (one build, one Classic) is the real code merge of the 30 hunks above, estimated 1.5 to 2.5 days in the 23 Nov audit, and needs Ian's call on the two Overlap designs.

## Publication check (Codex review r1)

Codex r1 flagged absolute box paths (`/home/box/...`) in imported Career files. All of them except one already exist in the public live repo at af5012f (root NOTES.md, README.md, SKILL-POLISH.md, SKILLS-USED.md, tests/run-tests.cjs, out/codex-round3.log, out/codex-round3-qa/test-run.log and the README inside out/matatu-rush.zip; the two out/ logs are byte identical). The one new instance, `career/EVAL-FIXES-1-3.md` line 39, now says `codex exec` without the path. No `/Users/` path, key, token or private key is in `career/`.

That r1 note covered `/home/box/...` only. A later Codex check found absolute build box workspace paths in 45 imported Career files that are NOT in the public repo. Branch `career-clean` (4 Dec 2026, local only) cleans them up:

- `career/out/` (437 build and test artifacts) and `career/.build-logs/` (6 build briefs and scratch files) are no longer tracked. They were moved, not deleted, to `career/_local/out/` and `career/_local/build-logs/` on Ian's Mac. `career/.gitignore` now ignores `/_local/`, `/out/` and `/sim/out/`, so a later test or sim run does not add them back.
- Tests and the sim harness no longer fall back to a box workspace path. Each reads its env var first (`MR_PLAN_DESIGN`, `MR_PLAN_HARNESS`, `MR_PLAN_SIM`, `MR_GAME_DIR`, `MR_V1_DIR`), then a path inside this tree (`sim/design.cjs`, `sim/harness.cjs`, `sim/`, the Career build). With no v1.0.0 tree the harness skips its v1.0.0 comparison instead of crashing.
- In docs, comments and the six `sim/out-rev*/result.json` `gameDir` fields (metadata only; econ-sim never reads it back), the box workspace prefix is now `[box]/`, meaning "on the build box, not in this repo".
- Left as is: the root files of the live game (`BRIEF.md`, `README.md`, `SELF-EVAL.md`, `out/`) still hold the box workspace path of the v1.0.0 game, and those were already public on `origin/master`. The `/home/box/...` lines listed above are unchanged.
