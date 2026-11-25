#!/usr/bin/env node
/* Matatu Rush: TEST MODE checks in Node (no browser). js/testmode.js and the test unlock in js/progress.js.
   Covers: the flag is off by default (the js/core.js store, real keys, nothing seeded, js/core.js still the pinned file);
   with ?testmode=1 every storage access is under the test prefix and the real Career save, backup, Classic best and mute
   key are never read or written, through a whole session (load, buy, bank a trip, a Classic run to its end, a setting,
   mute); everything built is owned in the test save through the normal save model; an older test save gains anything
   missing and keeps its own progress; testreset wipes only test keys and seeds again; Classic plays the same event log.

   Run alone:  node tests/testmode-node.cjs        (also run as section 0j of node tests/run-tests.cjs) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILES = ['js/core.js', 'js/testmode.js', 'js/game.js', 'js/data.js', 'js/progress.js', 'js/audio.js'];
const SRC = FILES.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
const PREFIX = 'matatuRush.testmode.';
const KEY = 'matatuRush.save', BAK = 'matatuRush.save.bak', BEST = 'matatuRush.best', MUTED = 'matatuRush.muted';
const ROUTES = ['h1a', 'h1b', 'x12', 'h2a', 'h2b', 'x23', 'h3a', 'h3b'];
const VEH = ['tuk', 'car', 'mpv', 'van'];
/* js/core.js (pinned, unchanged) sets and removes this probe before js/testmode.js runs; it is not a data key */
const CORE_PROBE = 'matatuRush.__probe', TEST_PROBE = PREFIX + '__probe';
const probe = (k) => k === CORE_PROBE || k === TEST_PROBE;

/* a localStorage double that logs every key read and written */
function mkStorage(data) {
  const st = { data: data || {}, gets: [], sets: [], dels: [] };
  const own = (k) => Object.prototype.hasOwnProperty.call(st.data, k);
  st.api = {
    get length() { return Object.keys(st.data).length; },
    key(i) { return Object.keys(st.data)[i] === undefined ? null : Object.keys(st.data)[i]; },
    getItem(k) { st.gets.push(k); return own(k) ? st.data[k] : null; },
    setItem(k, v) { st.sets.push(k); st.data[k] = String(v); },
    removeItem(k) { st.dels.push(k); delete st.data[k]; }
  };
  st.touched = () => st.gets.concat(st.sets, st.dels);
  return st;
}
function boot(st, search) {
  const loc = { search: search || '', pathname: '/index.html', hash: '' };
  const win = { location: loc, matchMedia: () => ({ matches: false }),
    history: { replaceState: (a, b, url) => { const q = url.indexOf('?'); loc.search = q < 0 ? '' : url.slice(q); } } };
  const doc = { readyState: 'complete', body: { kids: [], appendChild(n) { this.kids.push(n); } }, getElementById: (id) => doc.body.kids.find((n) => n.id === id) || null,
    createElement: () => ({ setAttribute() {}, id: '', className: '', textContent: '' }), addEventListener() {} };
  win.localStorage = st.api;
  win.document = doc;
  win.window = win;
  const ctx = vm.createContext({ window: win, document: doc, console });
  for (const [f, src] of SRC) vm.runInContext(src, ctx, { filename: f });
  win.MR.Progress.load();
  return { MR: win.MR, P: win.MR.Progress, D: win.MR.Data, A: win.MR.Audio, win, doc };
}
/* a mid-game real save, a Classic best and the mute flag, as a player would have them */
function realData() {
  const t = (lic, trips) => ({ lic, trips, runs: trips, best: 0 });
  const save = JSON.stringify({ v: 1, rev: 7, cash: 4321, sel: { route: 'h1b', vehicle: 'car' }, vehicles: { tuk: { dist: 900 }, car: { dist: 300 } },
    routes: { h1a: t(1, 5), h1b: t(1, 2) }, flags: { headlights: 0 } });
  return { [KEY]: save, [BAK]: save, [BEST]: '777', [MUTED]: '1', 'otherSite.key': 'x' };
}
function classicToEnd(MR) {
  const g = MR.createGame(); g.start(42, false);
  let i = 0; while (g.mode === 'running' && i < 120 * 600) { g.step(); i++; }
  return g;
}

function runChecks(check) {
  const G = 'testmode';

  /* ---------- the flag is off by default ---------- */
  {
    const st = mkStorage(realData()), before = JSON.stringify(st.data);
    const { MR, P } = boot(st, '');
    const s = P.get();
    check(G, 'flag off by default: MR.testMode false, the js/core.js store (no key mapping), the real save is loaded as it is (cash 4321, no unlocks), nothing is written on load',
      MR.testMode === false && typeof MR.store.key !== 'function' && s.cash === 4321 && !s.vehicles.van && s.flags.headlights === 0 && st.sets.filter((k) => k !== 'matatuRush.__probe').length === 0 && JSON.stringify(st.data) === before,
      { testMode: MR.testMode, cash: s.cash });
    check(G, 'flag off by default: only real keys are read (the Career save and the mute key on load), never a test key',
      st.gets.indexOf(KEY) >= 0 && st.gets.indexOf(MUTED) >= 0 && st.touched().every((k) => k.indexOf(PREFIX) !== 0), st.gets);
    const off = boot(mkStorage(), '?testmode=0');
    check(G, 'testmode=0 and any other value is off as well', off.MR.testMode === false && typeof off.MR.store.key !== 'function');
    /* MR.params (js/core.js) normalizes a bare flag and 'testmode=1=0' to '1'; js/testmode.js reads the address itself and needs exactly 1 */
    const odd = ['?testmode', '?testmode=1=0', '?testmode=', '?TESTMODE=1', '?testmode=true', '?testmode=01', '?career=trip&testmode'];
    const oddOn = odd.filter((q) => { const st = mkStorage(realData()); const o = boot(st, q); return o.MR.testMode !== false || typeof o.MR.store.key === 'function' || o.P.cash() !== 4321 || st.touched().some((k) => k.indexOf(PREFIX) === 0); });
    check(G, 'strict flag: a bare ?testmode, ?testmode=1=0, an empty value, an upper case name and other odd values are all off (real save, no test key)', oddOn.length === 0, oddOn);
    const encOn = boot(mkStorage(), '?%74estmode=%31');
    check(G, 'strict flag: an encoded name and value that decode to exactly testmode=1 turn it on', encOn.MR.testMode === true && typeof encOn.MR.store.key === 'function');
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    /* revision 8.4 R3 edit: each <script> tag now has a ?v=1.9.0 cache-busting query, so look for src="<file>?v=" */
    check(G, 'js/testmode.js loads straight after js/core.js and before js/game.js (so the store is swapped before any key is read); js/core.js is left alone',
      html.indexOf('src="js/core.js?v=') < html.indexOf('src="js/testmode.js?v=') && html.indexOf('src="js/testmode.js?v=') < html.indexOf('src="js/game.js?v='));
    const off2 = boot(mkStorage(), ''), on2 = boot(mkStorage(), '?testmode=1');
    const a = classicToEnd(off2.MR), b = classicToEnd(on2.MR);
    check(G, 'Classic seed 42 plays the same event log, score and ticks with and without test mode (no RNG change)',
      JSON.stringify(a.log) === JSON.stringify(b.log) && a.score === b.score && a.tick === b.tick && a.tick > 100, { ticks: a.tick, score: a.score });
  }

  /* ---------- save key isolation through a whole session ---------- */
  {
    const st = mkStorage(realData()), real = realData();
    const { MR, P, A } = boot(st, '?testmode=1');
    const buyPart = P.buyPart('van', 'engine');
    const bank = P.bankRun({ route: 'h2b', vehicle: 'van', endReason: 'terminus', score: 900, dist: 1200, pickups: 3, passengers: 9, nearMiss: 1, smashed: 0, hits: 0, bestCombo: 2, seed: P.tripSeed('h2b'), offences: [], contacts: 0 });
    const setRes = P.setSetting('lowVolumeStyle', true);
    A.setMuted(!A.muted);
    const g = classicToEnd(MR);
    const realKeys = Object.keys(real);
    const untouched = realKeys.every((k) => st.data[k] === real[k]);
    const realTouched = st.touched().filter((k) => k.indexOf(PREFIX) !== 0 && !probe(k));
    check(G, 'isolation: a test-mode session (load, buy an engine tier, bank a trip, a setting, mute, a Classic run with a new best) leaves every real key byte for byte as it was',
      untouched && buyPart.ok && bank.ok && setRes.ok && g.newBest === true, { buyPart: buyPart.reason, bank: bank.reason, best: g.best });
    check(G, 'isolation: no real key is ever read, written or removed in test mode; every access is under ' + PREFIX + ' (the only other key is the js/core.js storage probe, set and removed at once, never left behind)',
      realTouched.length === 0 && !(CORE_PROBE in st.data) && !(TEST_PROBE in st.data), realTouched);
    const tk = Object.keys(st.data).filter((k) => k.indexOf(PREFIX) === 0).sort();
    check(G, 'isolation: the test session wrote the save, its backup, the Classic best and the mute key under the test prefix only',
      [KEY, BAK, BEST, MUTED].every((k) => tk.indexOf(PREFIX + k) >= 0) && st.data[PREFIX + BEST] === String(g.best) && JSON.parse(st.data[PREFIX + KEY]).settings.lowVolumeStyle === 1, tk);
    /* a real tab reloading afterwards sees its own save, best and mute */
    const back = boot(st, '');
    check(G, 'isolation: after the test session the game without the flag loads the real save (cash 4321), Classic best 777 and mute on',
      back.P.cash() === 4321 && back.MR.createGame().best === 777 && back.A.muted === true, { cash: back.P.cash() });
    /* the storage event: only a write to the test save marks a test tab stale */
    const t2 = boot(mkStorage(), '?testmode=1');
    t2.P.onStorageEvent({ key: KEY, newValue: 'x' });
    const realOnly = t2.P.canChange();
    t2.P.onStorageEvent({ key: PREFIX + KEY, newValue: 'x' });
    check(G, 'isolation: a write to the real save by another tab does not mark a test tab stale; a write to the test save does', realOnly === true && t2.P.canChange() === false);
  }

  /* ---------- everything unlocked ---------- */
  {
    const st = mkStorage(realData());
    const { MR, P, D } = boot(st, '?testmode=1');
    const s = P.get();
    check(G, 'unlocks: a fresh test save is seeded in one write and starts with KSh 1,000,000',
      s.cash === 1000000 && MR.TEST_CASH === 1000000 && st.sets.filter((k) => k === PREFIX + KEY).length === 1, { cash: s.cash });
    check(G, 'unlocks: every built route is licensed (' + ROUTES.join(', ') + ') and the route list is the whole D.ROUTE_ORDER',
      JSON.stringify(D.ROUTE_ORDER) === JSON.stringify(ROUTES) && ROUTES.every((r) => P.licensed(r)));
    check(G, 'unlocks: hubs 2 and 3 are reached (through a completed link trip, as sanitize requires) and every stage permit is owned',
      D.HUB_ORDER.every((h) => P.reached(h) && P.permit(h)));
    check(G, 'unlocks: every vehicle class is owned (tuk tuk, Taxi, MPV, 14-seater van) and none is impounded',
      JSON.stringify(D.VEHICLE_ORDER) === JSON.stringify(VEH) && VEH.every((v) => P.owns(v) && P.impound(v) === 0) && D.VEHICLES.car.name === 'Taxi');
    const endorsable = ROUTES.filter((r) => { const nc = D.nextClass(D.ROUTES[r]); return nc && D.VEHICLES[nc]; });
    check(G, 'unlocks: every endorsement for a built class is owned, the endorsed van can start on h2b and h3a, and every route has a lawful vehicle',
      endorsable.length > 0 && endorsable.every((r) => P.endorsed(r)) && endorsable.every((r) => P.endorseCard(r).state === 'owned') &&
      P.legal('h2b', 'van') && P.canDrive('h2b', 'van').ok && P.canDrive('h3a', 'van').ok && ROUTES.every((r) => P.vehiclesFor(r).length > 0),
      { endorsable, h2b: P.vehiclesFor('h2b') });
    check(G, 'unlocks: no endorsement is set for a class that is not built (minibus), so the Permits tab renders',
      ROUTES.every((r) => P.endorseCard(r).state !== 'later' || !P.endorsed(r)));
    check(G, 'unlocks: Headlights owned', P.headlights() === true);
    const kitsOk = VEH.every((v) => D.KIT_IDS.filter((k) => D.kitSold(k, v)).every((k) => s.vehicles[v].looks.indexOf(k) >= 0 && P.kitCard(v, k).state === 'owned'));
    check(G, 'unlocks: every kit sold for each class is owned (van: ' + s.vehicles.van.looks.join(', ') + '), the Melody horn (hoot2) included, and each shows as owned in its Depot card',
      kitsOk && s.vehicles.van.looks.indexOf('hoot2') >= 0 && P.kitCard('van', 'hoot2').state === 'owned', s.vehicles.van.looks);
    check(G, 'unlocks: the passenger extras tier sold in this build (Charging ports) is owned on the MPV and the van',
      s.vehicles.mpv.up.extras === 1 && s.vehicles.van.up.extras === 1 && s.vehicles.tuk.up.extras === 0);
    check(G, 'unlocks: the seeded save is a valid save (sanitize leaves it as it is) and equipping the Melody horn works through the normal path',
      JSON.stringify(P.sanitize(JSON.parse(st.data[PREFIX + KEY]))) === st.data[PREFIX + KEY] && P.equipKit('van', 'hoot', 'hoot2').ok && P.get().vehicles.van.fit.hoot === 'hoot2');
    /* reload: nothing more to write, progress kept */
    const n = st.sets.length;
    const again = boot(st, '?testmode=1');
    check(G, 'unlocks: a reload of a complete test save writes nothing and keeps its progress (the fitted horn, the cash)',
      st.sets.filter((k, i) => i >= n && !probe(k)).length === 0 && again.P.get().vehicles.van.fit.hoot === 'hoot2' && again.P.cash() === 1000000);
  }

  /* ---------- an older test save gains what is missing ---------- */
  {
    const t = (lic, trips) => ({ lic, trips, runs: trips, best: 0 });
    const old = JSON.stringify({ v: 1, rev: 3, cash: 250000, vehicles: { tuk: { dist: 4000 }, car: { dist: 50 } }, routes: { h1a: t(1, 9), h1b: t(1, 4) }, flags: { headlights: 0 } });
    const st = mkStorage(Object.assign(realData(), { [PREFIX + KEY]: old }));
    const { P } = boot(st, '?testmode=1');
    const s = P.get();
    check(G, 'older test save: every unlock is added in one write, its own progress is kept (cash 250000 above the top-up line, tuk tuk distance 4000, h1a trips 9)',
      VEH.every((v) => P.owns(v)) && ROUTES.every((r) => P.licensed(r)) && P.headlights() && s.vehicles.van.looks.indexOf('hoot2') >= 0 &&
      s.cash === 250000 && s.vehicles.tuk.dist === 4000 && s.routes.h1a.trips === 9 && st.sets.filter((k) => k === PREFIX + KEY).length === 1, { cash: s.cash });
    const poor = JSON.parse(st.data[PREFIX + KEY]); poor.cash = 50;
    const st2 = mkStorage({ [PREFIX + KEY]: JSON.stringify(poor) });
    check(G, 'older test save: a test wallet below KSh 100,000 is topped back up to KSh 1,000,000 on the next load', boot(st2, '?testmode=1').P.cash() === 1000000);
  }

  /* ---------- reset ---------- */
  {
    const st = mkStorage(realData()), real = realData();
    const a = boot(st, '?testmode=1');
    a.P.buyPart('van', 'engine');
    classicToEnd(a.MR);
    const spent = a.P.cash();
    const b = boot(st, '?testmode=1&testreset=1&career=trip');
    const realOk = Object.keys(real).every((k) => st.data[k] === real[k]);
    const rs = b.P.get();
    check(G, 'reset: testreset=1 removes every test key (save, backup, best, mute), never a real key, and seeds a fresh test save',
      spent < 1000000 && b.MR.store.wiped() >= 3 && realOk && st.dels.every((k) => k.indexOf(PREFIX) === 0 || k === CORE_PROBE) && rs.cash === 1000000 && rs.vehicles.van.up.engine === 0 &&
      !(PREFIX + BEST in st.data) && !(PREFIX + BAK in st.data) && VEH.every((v) => b.P.owns(v)), { wiped: b.MR.store.wiped(), cash: rs.cash });
    check(G, 'reset: testreset is dropped from the address (other flags kept), so a reload keeps the new test progress', b.win.location.search === '?testmode=1&career=trip', b.win.location.search);
    const enc = boot(mkStorage(), '?testmode=1&%74estreset=1');
    check(G, 'reset: an encoded flag name (%74estreset) is dropped from the address as well', enc.win.location.search === '?testmode=1', enc.win.location.search);
    const noFlag = boot(mkStorage(realData()), '?testreset=1');
    check(G, 'reset: testreset without testmode does nothing (no wipe, real save loaded)', noFlag.MR.testMode === false && noFlag.P.cash() === 4321);
    const oddReset = ['?testmode=1&testreset', '?testmode=1&testreset=1=0', '?testmode=1&testreset=', '?testmode=1&TESTRESET=1', '?testmode=1&testreset=0'].filter((q) => {
      const s2 = mkStorage(Object.assign(realData(), { [PREFIX + BEST]: '99', [PREFIX + MUTED]: '1' }));
      const o = boot(s2, q);
      return o.MR.testMode !== true || o.MR.store.wiped() !== 0 || s2.data[PREFIX + BEST] !== '99' || s2.dels.some((k) => k.indexOf(PREFIX) === 0 && !probe(k)) || o.win.location.search !== q;
    });
    check(G, 'reset: a bare ?testreset, testreset=1=0, an empty value, an upper case name and testreset=0 wipe nothing and leave the address alone (test mode still on)', oddReset.length === 0, oddReset);
  }

  /* ---------- copy ---------- */
  {
    const dash = new RegExp('[' + String.fromCharCode(0x2013, 0x2014) + ']');
    const files = ['js/testmode.js', 'js/progress.js', 'css/style.css', 'index.html', 'tests/testmode-node.cjs', 'tests/testmode-browser.cjs'];
    const bad = files.filter((f) => fs.existsSync(path.join(ROOT, f)) && dash.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
    check(G, 'no em or en dashes in the test mode sources and tests', bad.length === 0, bad);
  }
}

module.exports = { runChecks };
if (require.main === module) {
  let pass = 0, fail = 0;
  runChecks((g, name, ok, detail) => { if (ok) pass++; else fail++; console.log((ok ? '  PASS ' : '  FAIL ') + '[' + g + '] ' + name + (detail !== undefined ? '  -> ' + JSON.stringify(detail) : '')); });
  console.log('\n' + pass + '/' + (pass + fail) + ' passed');
  process.exit(fail ? 1 : 0);
}
