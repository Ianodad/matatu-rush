# Revision 8 drop: done (phases 6 to 9)

Written by the Phase 9 producer (Claude Code, Opus 5.5, `claude-opus-5-5`), 16 November 2026, Africa/Nairobi. Phase 9 is the last build phase of the revision 8 drop. No Phase 10 brief is written, and Phase 10 (Nairobi) is not started.

## What the four phases shipped

| Phase | Revision | Version | What | Commit |
| --- | --- | --- | --- | --- |
| 6 | 8.3 Headlights | 1.5.0 | Headlights as a Career-wide unlock (KSh 200): night, dawn and dusk trips need it; old saves that drove at night get it free. | `e59b19a` |
| 7 | 8 Respect remainder | 1.6.0 | The Melody horn for the 14-seater van, the Settings sheet (low volume kits, reduced flash), the kit preview. | `9b0fda5` |
| 8 | 8.1 Rural lanes | 1.7.0 | Rural Career roads are 3 lanes with signposted 2-lane pinches; the wait on the verge; the official lane sim. | `b0bc203` |
| 9 | 8.2 Tuk tuk nitro and overlap | 1.8.0 | The tuk tuk's Nitro boost (after a Taxi), and overlap for the 7-seater MPV and the 14-seater van: the oncoming strip, the two end paths, the safe merge, the kanjo pull-in, the Overlap card. | not committed (working tree) |

Status of each phase is in its `EVAL-PHASE-<n>.md` SELF-EVAL and in `NOTES.md`. Phase 9 awaits independent review.

## What is still open

- **Independent review of Phase 9** (Codex, by the coordinator) and the commit of Phase 9. No Codex verdict is claimed.
- **Ian's eyes on feel**: the Phase 8 pinch shots (`.build-logs/phase-8-screenshots/`) and the Phase 9 overlap and tuk tuk nitro shots (`.build-logs/phase-9-screenshots/`, the 16f files). Buni has not seen the art.
- **Banja**: every proposed string of phases 8 and 9 (listed in `EVAL-PHASE-8.md` and `EVAL-PHASE-9.md`). Rada first for any line about the real law; none is written.
- **Bazu**: the "Narrow road" drop number (proposed 49, GAME-SYSTEM 13.2); whether overlap stays in the reference career (the lever of 8.2 section 9.4); see the Phase 9 measured slowdown in GAME-SYSTEM 11.14.
- **Known limits carried forward**: h2b reads high in the sim (Phase 8); the first Taxi can need a fifth village trip when Headlights are bought first (Phase 8); the 10 accepted stale replay problems of the plan sim (Ian, 13 November 2026); the Phase 9 known limits in `EVAL-PHASE-9.md`.
- **Deferred by plan** (REV8-NEXT-PHASE-PLAN section 9): Nairobi and the later hubs, the minibus and the bus as playable vehicles (their overlap tiers are plan data), the workshop, Looks, story.
