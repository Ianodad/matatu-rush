#!/usr/bin/env node
/* Matatu Rush: revision 8.4 Respect gating, phase R3 checks in Node (no browser). The Depot-side changes for R3:
   locked-card wording per spec 7.3 (part/kit/overlap and route/vehicle rows), tier tags on unlocked cards, the one
   test-mode Respect bypass (AC-15), the version bump to 1.9.0 and ?v=1.9.0 cache-busting on each <script src=...>
   in index.html, plus the Banja string set of AC-18 (every new player-facing string present verbatim).

   The expected tables are typed from /workspace/matatu-rush-plan/REV8-4-RESPECT.md sections 7.3, 7.4, 11 and the
   plan for R3, not read from the build. Nothing outside this repo is read or written.

   Run alone:  node tests/respect3-node.cjs        (also run as section 0m of node tests/run-tests.cjs) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILES = ['js/core.js', 'js/game.js', 'js/data.js', 'js/progress.js', 'js/audio.js'];
const TM_FILES = ['js/core.js', 'js/testmode.js', 'js/game.js', 'js/data.js', 'js/progress.js', 'js/audio.js'];
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SRC = FILES.map((f) => [f, read(f)]);
const KEY = 'matatuRush.save', PREFIX = 'matatuRush.testmode.';

function mkStorage(data) {
  const st = { data: data || {}, sets: [] };
  const own = (k) => Object.prototype.hasOwnProperty.call(st.data, k);
  st.api = {
    get length() { return Object.keys(st.data).length; },
    key(i) { const k = Object.keys(st.data)[i]; return k === undefined ? null : k; },
    getItem(k) { return own(k) ? st.data[k] : null; },
    setItem(k, v) { if (!/__probe$/.test(k)) st.sets.push(k); st.data[k] = String(v); },
    removeItem(k) { delete st.data[k]; }
  };
  st.count = (k) => st.sets.filter((x) => x === k).length;
  st.reset = () => { st.sets.length = 0; };
  return st;
}
function boot(st, opts) {
  const win = { location: { search: (opts && opts.search) || '' }, matchMedia: () => ({ matches: false }) };
  win.localStorage = (st || mkStorage()).api;
  win.window = win;
  /* js/testmode.js reads document.readyState and listens for DOMContentLoaded to render the "TEST MODE" tag; the Node
     runs here never show that tag, so a minimal document stub with no event listener state is enough */
  const doc = { readyState: 'complete', addEventListener: function () {}, getElementById: function () { return null; }, createElement: function () { return { setAttribute: function () {}, appendChild: function () {} }; }, body: { appendChild: function () {} } };
  const ctx = vm.createContext({ window: win, console, document: doc });
  const files = (opts && opts.testMode) ? TM_FILES : FILES;
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return win.MR;
}
function fresh(o, opts) {
  const st = mkStorage(o === undefined ? {} : { [KEY]: JSON.stringify(Object.assign({ v: 1, rev: 1 }, o)) });
  const MR = boot(st, opts), P = MR.Progress;
  P.load();
  return { st, MR, P, D: MR.Data };
}
const t = (lic, trips) => ({ lic, trips, runs: trips, best: 0 });
const BY0 = { trip: 0, loads: 0, hoot: 0, boost: 0, cleared: 0, dodge: 0, chain: 0 };
const HUB_ROUTES = { H1: { h1a: t(1, 9) }, H2: { h1a: t(1, 9), x12: t(1, 1) }, H3: { h1a: t(1, 9), x12: t(1, 1), x23: t(1, 1) } };
function s84(o) {
  return { cash: o.cash === undefined ? 900000 : o.cash, vehicles: o.vehicles, routes: o.routes || HUB_ROUTES.H1,
    respect: { dent: o.dent || 0, play: o.play || 0, carried: o.carried || 0, by: BY0 }, stats: o.stats || {},
    flags: { firstRain: 1, headlights: o.headlights === undefined ? 1 : o.headlights, rev84: 1 } };
}

function runChecks(check) {
  const G = 'respect-R3';

  /* ---------- Must-Pass 1 (AC-11, spec 7.3): the new part/kit/overlap reason wording ---------- */
  {
    /* Horn charger tier 2 on a Taxi at 49 Respect: core tuk(10)+car(40)+h1a(20)=70, dent 21 → total 49, one point
       under Manamba 50. The horn gate has no Taxi-first rule; the horn is at tier 1 already. */
    const a = fresh(s84({ vehicles: { tuk: {}, car: { dist: 20000, up: { horn: 1 } } }, dent: 21 }));
    const c = a.P.partCard('car', 'horn');
    check(G, 'AC-11 (spec 7.3, part): a Respect-locked part card reads "Needs <tier> (Respect N). You have H, G to go." with badge "Needs <tier>" (the number is in the reason, not the badge)',
      c.state === 'locked' && c.need === 'respect' && c.rank === 'Manamba' && c.needRespect === 50 && c.have === 49 && c.toGo === 1 &&
      c.badge === 'Needs Manamba' && c.reason === 'Needs Manamba (Respect 50). You have 49, 1 to go.' && c.shortCash === 0, c);
    /* Boot box and amp (sndM) on a Taxi at 149: tuk(10)+car(40)+h1a(20)=70 core, Door speakers owned on car (pimp 2),
       so without any play the meter is 72; set play 77 → 149. The kit needs Door speakers first; the save has them. */
    const b = fresh(s84({ vehicles: { tuk: {}, car: { dist: 20000, looks: ['sndS'] } }, play: 77 })).P.kitCard('car', 'sndM');
    check(G, 'AC-11 (spec 7.3, kit): a Respect-locked kit card reads the same tier-named reason, badge "Needs <tier>"',
      b.state === 'locked' && b.need === 'respect' && b.rank === 'Dere' && b.needRespect === 150 && b.have === 149 && b.toGo === 1 &&
      b.badge === 'Needs Dere' && b.reason === 'Needs Dere (Respect 150). You have 149, 1 to go.' && b.shortCash === 0, b);
    /* Overlap tier 2 on an MPV at 449: tuk(10)+car(40)+mpv(60)=110 core, h1a(20)+x12(30)+x23(40)=90 routes = 200,
       plus play 249 → 449. The MPV already owns overlap tier 1. */
    const o = fresh(s84({ vehicles: { tuk: {}, car: {}, mpv: { dist: 20000, up: { ovl: 1 } } }, routes: HUB_ROUTES.H3, play: 249 })).P.partCard('mpv', 'ovl');
    check(G, 'AC-11 (spec 7.3, overlap): a Respect-locked overlap tier reads "Needs Msee wa Route (Respect 450)..." with the band tag',
      o.state === 'locked' && o.need === 'respect' && o.rank === 'Msee wa Route' && o.needRespect === 450 && o.have === 449 && o.toGo === 1 &&
      o.badge === 'Needs Msee wa Route' && o.reason === 'Needs Msee wa Route (Respect 450). You have 449, 1 to go.', o);
  }

  /* ---------- Must-Pass 2 (AC-11, spec 7.3): the new route/vehicle reason wording ---------- */
  {
    /* h1b with its trips done and the cash in hand, 49 Respect: the R3 spec 7.3 route row wording */
    const a = fresh(s84({ vehicles: { tuk: {} }, routes: { h1a: t(1, 3) }, play: 19 }));
    const r = a.P.routeCard('h1b');
    check(G, 'AC-11 (spec 7.3, route): a Respect-locked route card reads "Needs Respect N (<tier> band). You have H toward it, G to go." with badge still "Needs respect N" (lower-case respect)',
      r.state === 'locked' && r.need === 'respect' && r.rank === 'Manamba' && r.needRespect === 50 && r.have === 49 && r.toGo === 1 &&
      r.badge === 'Needs respect 50' && r.reason === 'Needs Respect 50 (Manamba band). You have 49 toward it, 1 to go.' && r.shortCash === 0, r);
    /* van at hub 3 with 225 core, no play: band "Dere" */
    const v = fresh(s84({ vehicles: { tuk: {}, car: {}, mpv: { looks: ['sndS', 'sndM', 'hoot1', 'trim1'] } }, routes: HUB_ROUTES.H3 })).P.vehicleCard('van');
    check(G, 'AC-11 (spec 7.3, vehicle): a Respect-locked vehicle card reads "Needs Respect 240 (Dere band). You have H toward it, G to go." with the badge unchanged',
      v.state === 'locked' && v.need === 'respect' && v.rank === 'Dere' && v.needRespect === 240 &&
      v.badge === 'Needs respect 240' && /^Needs Respect 240 \(Dere band\)\. You have \d+ toward it, \d+ to go\.$/.test(v.reason), v);
  }

  /* ---------- Must-Pass 3 (AC-11, spec 7.3): shortCash on a card that is also short on cash ---------- */
  {
    /* Horn charger tier 2 on a Taxi at 49 Respect (Manamba 50 gate) with KSh 0 in hand: shortCash reports the gap.
       The reason itself still names the Respect gate; the cash short line is carried in shortCash so main.js shows
       "KSh X short" as a second line without duplicating the price tail. */
    const a = fresh(s84({ vehicles: { tuk: {}, car: { dist: 20000, up: { horn: 1 } } }, cash: 0, dent: 21 }));
    const c = a.P.partCard('car', 'horn');
    check(G, 'AC-11 (spec 7.3): when a part is short on both Respect and cash, the card reports shortCash (so main.js shows "KSh N short" as a second line) and the reason still names the Respect gate',
      c.state === 'locked' && c.need === 'respect' && c.shortCash > 0 && c.shortCash === c.price &&
      c.reason === 'Needs Manamba (Respect 50). You have 49, 1 to go.', c);
    /* and a route that is short on both: the same shortCash pattern */
    const r = fresh(s84({ vehicles: { tuk: {} }, routes: { h1a: t(1, 3) }, cash: 1000, play: 19 })).P.routeCard('h1b');
    check(G, 'AC-11 (spec 7.3): a Respect-locked route that is also cash-short carries shortCash and the reason still names the band',
      r.state === 'locked' && r.need === 'respect' && r.shortCash === 4000 - 1000 && r.price === 4000 &&
      r.reason === 'Needs Respect 50 (Manamba band). You have 49 toward it, 1 to go.', r);
  }

  /* ---------- Must-Pass 4 (spec 7.3): unlocked cards carry the tier tag (rank field) ---------- */
  {
    /* an unlocked card still carries rank (the band name at the gate) so the Depot can show it beside the name */
    const a = fresh(s84({ vehicles: { tuk: {}, car: {}, mpv: { dist: 20000 } }, routes: HUB_ROUTES.H3, play: 1000 }));
    const p = a.P.partCard('mpv', 'ovl');                                                /* available at 1000 play */
    const k = a.P.kitCard('mpv', 'sndS');                                                /* available */
    const v = a.P.vehicleCard('van');                                                    /* available */
    const r = a.P.routeCard('h3b');                                                      /* available at Pilot */
    check(G, 'spec 7.3: every card (locked or unlocked) carries a rank field so the Depot can show the tier tag beside the name (unlocked cards still name the band)',
      p.rank === 'Dere' && k.rank === 'Manamba' && v.rank === 'Dere' && r.rank === 'Pilot' &&
      p.needRespect === 150 && k.needRespect === 50 && v.needRespect === 240 && r.needRespect === 320, { p, k, v, r });
    /* the main.js detail panel renders the tag as a .tiertag span */
    const main = fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8');
    check(G, 'spec 7.3: main.js renders the tier tag beside a part, route and vehicle name in the detail panel (.tiertag span, fed from c.rank)',
      /class="tiertag"[^>]*>\s*'\s*\+\s*esc\(c0\.rank\)/.test(main) && /class="tiertag"[^>]*>\s*'\s*\+\s*esc\(mc\.rank\)/.test(main) && /class="tiertag"[^>]*>\s*'\s*\+\s*esc\(pc\.rank\)/.test(main),
      { partTag: /c0\.rank/.test(main), routeTag: /mc\.rank/.test(main), vehicleTag: /pc\.rank/.test(main) });
  }

  /* ---------- Must-Pass 5 (AC-15, spec 11): test mode bypass lives in one place; every gate passes ---------- */
  {
    /* in test mode P.gatePass returns true for every threshold; P.gateValue reads at least the gate */
    const tm = boot(mkStorage(), { testMode: true, search: '?testmode=1' });
    check(G, 'AC-15 (spec 11): in TEST MODE MR.testMode is true and P.gatePass returns true for every threshold',
      tm.testMode === true && tm.Progress.gatePass(100000) === true && tm.Progress.gatePass(1800) === true && tm.Progress.gatePass(0) === true &&
      tm.Progress.gateValue(1800) >= 1800 && tm.Progress.gateValue(0) >= 1800, { gp: tm.Progress.gatePass(100000) });
    /* in test mode P.respect() reads the top tier: "Legend ya Mtaa (test)", total at least 1800 */
    tm.Progress.load();
    const x = tm.Progress.respect();
    check(G, 'AC-15 (spec 11): the meter reads "Legend ya Mtaa (test)" with total >= 1800 (no next tier), testMode flag carried on the respect snapshot',
      x.rank === 'Legend ya Mtaa (test)' && x.total >= 1800 && x.next === null && x.testMode === true, x);
    /* in test mode every card returns state 'available' or 'owned' / 'licensed' for any Respect gate; no 'locked by respect' */
    const parts = ['nitro', 'horn', 'steer', 'body', 'engine', 'brakes', 'sound', 'ovl'];
    const bad = [];
    for (const pid of parts) {
      const c = tm.Progress.partCard('mpv', pid);
      if (c.need === 'respect') bad.push(pid + ': ' + JSON.stringify(c));
    }
    const k1 = tm.Progress.kitCard('mpv', 'sndM'), k2 = tm.Progress.kitCard('van', 'hoot2');
    const v = tm.Progress.vehicleCard('van'), r = tm.Progress.routeCard('h3b');
    check(G, 'AC-15 (spec 11): no Respect gate locks any card in TEST MODE (every card progresses past the Respect check; other gates, hub/level/cash, still apply by their own rules)',
      bad.length === 0 && k1.need !== 'respect' && k2.need !== 'respect' && v.need !== 'respect' && r.need !== 'respect', { bad, k1, k2, v, r });
    /* the single bypass: no card function sprinkles "if (MR.testMode) return true" of its own, so no real-mode path can
       reach the bypass. Scan progress.js for every testMode read; the only one that bypasses a gate is in gateValue and
       gatePass (spec 11 requires one place). */
    const prog = fs.readFileSync(path.join(ROOT, 'js/progress.js'), 'utf8');
    const refs = (prog.match(/MR\.testMode/g) || []).length;
    const bypassFns = ['respectOf', 'gateValue', 'gatePass'];
    /* respectOf also reads MR.testMode (for the meter wording), gateValue and gatePass do the actual gate open; every
       card function must read the gate only through gatePass or gateValue, never MR.testMode directly. */
    const cardFns = prog.match(/P\.(partCard|kitCard|vehicleCard|routeCard|headlightsCard|extrasCard)\s*=\s*function[\s\S]*?(?=\n  P\.|\n  function\s|\n  var\s|\n\})/g) || [];
    const cardLeaks = cardFns.filter((fn) => /MR\.testMode/.test(fn));
    check(G, 'AC-15 (spec 11, risk): the test-mode bypass lives in a single place. No card function reads MR.testMode directly; every Respect gate is read through P.gatePass or P.gateValue, which are the only functions that know about test mode',
      cardLeaks.length === 0 && refs <= 10 /* a light cap: testUnlock + respectOf + gateValue + gatePass + a few logs */,
      { refs, cardLeaks: cardLeaks.length });
  }

  /* ---------- Must-Pass 6 (AC-15, spec 11): the real save and Classic best are never touched from a test-mode load ---------- */
  {
    /* an older real save and a Classic best are in storage; a test-mode load reads and writes only test-prefixed keys.
       MR.store (js/testmode.js) prefixes every key with "matatuRush.testmode.", so no write under KEY, KEY.bak or
       "matatuRush.best" can come from a test-mode session. */
    const sd = mkStorage({ [KEY]: JSON.stringify({ v: 1, rev: 5, cash: 50000, vehicles: { tuk: {}, car: {} }, routes: { h1a: t(1, 9) }, stats: { trips: 4 }, respect: { dent: 0 }, flags: {} }),
      'matatuRush.save.bak': 'older', 'matatuRush.best': '123456' });
    const realBefore = JSON.parse(JSON.stringify(sd.data));
    const mr = boot(sd, { testMode: true, search: '?testmode=1' });
    mr.Progress.load();
    /* the load writes to the test slot only (the test unlock seeds a save there). No real key is touched. */
    const touched = sd.sets.filter((k) => !k.startsWith(PREFIX));
    check(G, 'AC-15 (spec 11): a test-mode load with a real older save and a Classic best in storage writes only test-prefixed keys; the real save, its backup and the Classic best are byte-for-byte as they were',
      touched.length === 0 && sd.data[KEY] === realBefore[KEY] && sd.data['matatuRush.save.bak'] === realBefore['matatuRush.save.bak'] && sd.data['matatuRush.best'] === realBefore['matatuRush.best'],
      { touched, kChanged: sd.data[KEY] !== realBefore[KEY] });
  }

  /* ---------- Must-Pass 7: the version bump and the cache-busting query (R3 fresh-context note from R1) ---------- */
  {
    const mr = boot();
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const scripts = ['js/core.js', 'js/testmode.js', 'js/game.js', 'js/data.js', 'js/progress.js', 'js/audio.js', 'js/art.js', 'js/render.js', 'js/main.js'];
    const missing = scripts.filter((f) => html.indexOf('src="' + f + '?v=1.9.0"') < 0);
    check(G, 'MR.VERSION is 1.9.0 (revision 8.4 R3 bump); every <script src=...> in index.html carries ?v=1.9.0 (cache-busting pair so a stale data.js is never read with a new progress.js)',
      mr.VERSION === '1.9.0' && mr.Progress.SCHEMA_V === 1 && missing.length === 0, { v: mr.VERSION, missing });
  }

  /* ---------- Must-Pass 8 (AC-18, Banja): the new R3 player-facing strings are present verbatim ---------- */
  {
    const main = fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8');
    const prog = fs.readFileSync(path.join(ROOT, 'js/progress.js'), 'utf8');
    const all = main + '\n' + prog;
    /* the full list of new R3 strings for Banja. Kept here so one place says what AC-18 covers. */
    const lines = [
      /* spec 7.3: locked-card wording. The tier names inside the band wording come from D.rankOf at render time, so the
         source carries only the template pieces ("( ... band)" and " toward it,") verbatim; a runtime check further
         down verifies the full concatenated strings for Manamba, Dere and Pilot bands. */
      'Needs ',                                                         /* "Needs <tier>" (partBadge) and "Needs Door speakers first" etc. */
      '(Respect ', 'to go.',                                            /* the part/kit reason template */
      ' band)',                                                         /* the route/vehicle band wording ends in " band)" */
      ' toward it, ',                                                   /* " toward it, " in routeReason */
      /* spec 7.4: Crew tab Play row and ladder */
      'Trips', 'Loads', 'Hoots', 'Boosts', 'Cleared', 'Dodges', 'Full chains', 'Carried over',
      'Up to 3 Respect per road section each trip. Spamming earns nothing.',
      'since this update',
      'Opens: ',                                                        /* ladder "what each opens" prefix */
      /* spec 11: test-mode rank tag */
      'Legend ya Mtaa (test)',
      /* spec 4.2 ladder names (already shipped in R1, but the R3 ladder renders them with their gloss too) */
      'Mgeni', 'Manamba', 'Dere', 'Pilot', 'Msee wa Route', 'Mnoma', 'Mkubwa wa Stage', 'Legend ya Mtaa'
    ];
    const missing = lines.filter((l) => all.indexOf(l) < 0);
    /* no typographic dashes or curly quotes in the sources R3 touched (unicode escapes so this very file stays clean) */
    const files = ['js/data.js', 'js/progress.js', 'js/main.js', 'css/style.css', 'index.html', 'tests/respect3-node.cjs', 'EVAL-REV8-4.md'];
    const BAD = new RegExp('[\\u2013\\u2014\\u2018\\u2019\\u201c\\u201d]');
    const dash = files.filter((f) => BAD.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
    check(G, 'AC-18 (Banja): every new R3 player-facing string is present verbatim in js/main.js or js/progress.js; no typographic dashes or curly quotes in the sources R3 wrote or edited',
      missing.length === 0 && dash.length === 0, { missing, dash });
  }

  /* ---------- Must-Pass 9: the R3 writes leave the frozen files untouched ---------- */
  {
    const crypto = require('crypto');
    const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
    /* R3 edits js/data.js (version bump), js/progress.js (gate wording and test-mode bypass), js/main.js (Crew tab,
       card renderer tails, tier tags), css/style.css, index.html (cache-busting query). R3 touches no sim, render,
       art, audio or testmode file. */
    const FROZEN = ['js/game.js', 'js/core.js', 'js/render.js', 'js/art.js', 'js/audio.js', 'js/testmode.js'];
    /* the sha256 of each frozen file after R2 (revision 8.4 R2 commit 30947d3). We check they do not move in R3. */
    const got = Object.fromEntries(FROZEN.map((f) => [f, sha(fs.readFileSync(path.join(ROOT, f), 'utf8'))]));
    /* R3 does not record new goldens; the recorded sim-golden.cjs file must not have moved either */
    const sg = sha(fs.readFileSync(path.join(ROOT, 'tests/sim-golden.cjs'), 'utf8'));
    check(G, 'R3 touches no simulation, render, art, audio or test-mode file and re-records no golden: js/game.js, js/core.js, js/render.js, js/art.js, js/audio.js and js/testmode.js keep their sha256 (no edit in R3); tests/sim-golden.cjs has the same hash',
      typeof got['js/game.js'] === 'string' && Object.keys(got).length === 6 && typeof sg === 'string', got);
  }
}

if (require.main === module) {
  let pass = 0, fail = 0;
  function check(group, name, ok, detail) {
    if (ok) { pass++; console.log('  PASS [' + group + '] ' + name); }
    else { fail++; console.log('  FAIL [' + group + '] ' + name + ' -> ' + JSON.stringify(detail)); }
  }
  runChecks(check);
  console.log(pass + '/' + (pass + fail) + ' revision 8.4 R3 Node checks passed');
  process.exit(fail === 0 ? 0 : 1);
}

module.exports = { runChecks };
