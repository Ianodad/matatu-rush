/* Matatu Rush: opt-in TEST MODE (index.html?testmode=1), for play-testing without grinding Career.
   Without the flag this file does nothing at all: MR.store stays the js/core.js store, so keys, saves, RNG and screens
   are exactly as before. With the flag, MR.store is replaced (before any other game script runs) by a store that puts
   every key under PREFIX, so the real Career save, the Classic best, the mute setting and every other real key are never
   read or written. js/progress.js fills the test save with every built route, vehicle and kit (MR.Progress.load).
   ?testmode=1&testreset=1 removes every test key first (real keys are never touched), then the save is seeded again;
   the testreset flag is then dropped from the address so a reload does not wipe again. */
(function () {
  'use strict';
  var MR = window.MR;
  var PREFIX = 'matatuRush.testmode.';
  /* strict flag: a query pair whose decoded name is exactly NAME and whose raw value (everything after the first '=')
     decodes to exactly '1'. MR.params (js/core.js) turns a bare flag or 'testmode=1=0' into '1', so it is not used here:
     a bare name, 'testmode=1=0', 'testmode=0', 'testmode=' and 'TESTMODE=1' are all off. */
  function strictFlag(name) {
    var pairs = (window.location.search || '').replace(/^\?/, '').split('&');
    for (var i = 0; i < pairs.length; i++) {
      var p = pairs[i], eq = p.indexOf('=');
      if (eq < 0) continue;
      var n = p.slice(0, eq), v = p.slice(eq + 1);
      try { n = decodeURIComponent(n.replace(/\+/g, ' ')); v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { continue; }
      if (n === name && v === '1') return true;
    }
    return false;
  }
  MR.testMode = strictFlag('testmode');
  if (!MR.testMode) return;
  var RESET = strictFlag('testreset');
  MR.TEST_PREFIX = PREFIX;
  MR.TEST_CASH = 1000000;

  /* the same contract as the js/core.js store (memory fallback, state 'ok' | 'none' | 'failed'), on prefixed keys */
  MR.store = (function () {
    var mem = {};
    var ls = null;
    var ok = true;
    var state = 'ok';
    var wiped = 0;
    try {
      ls = window.localStorage;
      var probe = MR.storeKey(PREFIX + '__probe');
      ls.setItem(probe, '1');
      ls.removeItem(probe);
    } catch (e) {
      ls = null;
      ok = false;
      state = 'none';
    }
    function fail() { ls = null; ok = false; if (state === 'ok') state = 'failed'; }
    function key(k) { return PREFIX + k; }
    /* remove every test key from storage and memory; keys without PREFIX are never removed */
    function wipe() {
      mem = {};
      if (!ls) return 0;
      var n = 0;
      try {
        var del = [];
        var pref = MR.storeKey(PREFIX);
        for (var i = 0; i < ls.length; i++) { var k = ls.key(i); if (typeof k === 'string' && k.indexOf(pref) === 0) del.push(k); }
        for (i = 0; i < del.length; i++) { ls.removeItem(del[i]); n++; }
      } catch (e) { fail(); }
      return n;
    }
    if (RESET) wiped = wipe();
    return {
      isOk: function () { return ok; },
      state: function () { return state; },
      key: key,
      wiped: function () { return wiped; },
      get: function (k, def) {
        var v = null;
        try { if (ls) v = ls.getItem(MR.storeKey(key(k))); } catch (e) { fail(); }
        if (v === null || v === undefined) v = Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null;
        return (v === null || v === undefined) ? def : v;
      },
      set: function (k, value) {
        mem[k] = String(value);
        try { if (ls) ls.setItem(MR.storeKey(key(k)), String(value)); } catch (e) { fail(); }
      }
    };
  })();

  /* a reset is done once: take testreset out of the address, so a reload keeps the test progress */
  if (RESET) {
    try {
      var q = (window.location.search || '').replace(/^\?/, '').split('&').filter(function (p) { var n = p.split('=')[0]; try { n = decodeURIComponent(n); } catch (e) { /* keep the raw name */ } return p && n !== 'testreset'; });
      window.history.replaceState(null, '', window.location.pathname + (q.length ? '?' + q.join('&') : '') + (window.location.hash || ''));
    } catch (e) { /* the address keeps the flag; a reload would reset again */ }
  }

  /* the corner tag: presentation only, never takes a click or a touch */
  function badge() {
    if (document.getElementById('testModeTag')) return;
    var t = document.createElement('div');
    t.id = 'testModeTag';
    t.className = 'test-mode-tag';
    t.setAttribute('aria-hidden', 'true');
    t.textContent = 'TEST MODE';
    document.body.appendChild(t);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', badge);
  else badge();
})();
