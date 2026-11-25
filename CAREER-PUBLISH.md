# Career publish (local only, 25 Nov 2026)

Ian, 25 November 2026, 11:58 AM EAT, his words via Bazu: "Put Career at its own link and leave the live game untouched".

This file records how the Career build is prepared for its own link. Nothing here was pushed or published.

## Live game (do not touch)

- Repo: Ianodad/matatu-rush, branch master, commit af5012f
- URL: https://ianodad.github.io/matatu-rush/
- Leave it as it is: no push, no branch, no Pages change, no new file on that repo until Ian says otherwise.

## Publish folder

A static copy, ready to upload, lives at `/workspace/matatu-career-publish/`. It has only what the game needs to run: `index.html`, `css/`, `js/`, `fonts/`, plus a sha256 manifest and a short README. No tests, sim, docs, `out/`, `.build-logs`, or `node_modules`.

Asset URLs are relative (`css/style.css`, `js/core.js`, fonts as `../fonts/...` from the stylesheet), so the folder works at a subpath such as `/matatu-career/` or `/career/`. There is no service worker and no IndexedDB.

## Proposed public links

- (a) Recommended. A new public repo `Ianodad/matatu-career`, GitHub Pages from that repo's default branch root, at https://ianodad.github.io/matatu-career/. The live repo is not touched at all.
- (b) A `/career/` folder added to the live repo. Existing live files can stay byte-identical, but this still adds a commit to live master.
- (c) A custom hostname (a later option). That would be a different origin, so storage would be isolated even without the key remap below.

(a) and (b) both use the origin `https://ianodad.github.io`, which is the same origin as the live game. localStorage is per origin, not per path, so the two sites would share storage unless the Career keys are remapped.

## Storage keys (OBSERVED, 25 Nov 2026)

Live game (af5012f) keys: `matatuRush.best`, `matatuRush.muted`, `matatuRush.__probe`, `matatuRush.top5`, `matatuRush.auth`, `matatuRush.pending`, `matatuRush.onlineBest`, `matatuRush.lastSend`. No IndexedDB, no service worker.

Career keys (logical names, unchanged in code): `matatuRush.best`, `matatuRush.muted`, `matatuRush.__probe`, `matatuRush.save`, `matatuRush.save.bak`, and under test mode `matatuRush.testmode.*`.

Collisions if both run on ianodad.github.io with no remap:

- `matatuRush.best`: Career Classic writes this. It would overwrite the live Classic best. Career also reads it as a one-time legacy credit on a first save.
- `matatuRush.muted`: mute in one site would mute the other.
- `matatuRush.__probe`: set and removed at boot, low risk.
- `matatuRush.save` / `.bak` and `matatuRush.testmode.*` are Career-only names, so they would not overwrite a live key, but they would sit on the shared origin.

The publish copy of `index.html` has `<meta name="matatu-store-ns" content="matatuCareer">`. `js/core.js` remaps any key that starts with `matatuRush.` to `matatuCareer.` when that meta is present. With the default (no meta, as in this repo and in the tests) the names stay `matatuRush.*`. An explicit `content="matatuRush"` is rejected like any invalid content (empty, spaces, path-like), so the default stays. Physical keys on the Career site are then `matatuCareer.best`, `matatuCareer.muted`, `matatuCareer.save`, `matatuCareer.save.bak`, `matatuCareer.__probe`, and `matatuCareer.testmode.*`. The live Top 5, online board, Classic best, mute and auth keys are not read or written.
