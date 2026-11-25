/* Matatu Rush: core namespace, seeded RNG, safe storage, URL params. */
(function () {
  'use strict';
  var MR = window.MR = {};
  MR.VERSION = '1.1.0';
  MR.LANES = 4;

  /* Seeded PRNG (mulberry32). All gameplay randomness goes through one of these. */
  MR.mulberry32 = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /* Stateless integer hash to [0,1). Used for scenery only (never gameplay). */
  MR.hash = function (n) {
    n = n | 0;
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    n ^= n >>> 16;
    return (n >>> 0) / 4294967296;
  };

  MR.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  MR.lerp = function (a, b, t) { return a + (b - a) * t; };

  /* URL params: ?seed=123&autopilot=1&autostart=1 */
  MR.params = (function () {
    var out = {};
    try {
      var q = (window.location.search || '').replace(/^\?/, '').split('&');
      for (var i = 0; i < q.length; i++) {
        if (!q[i]) continue;
        var kv = q[i].split('=');
        out[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] === undefined ? '1' : kv[1]);
      }
    } catch (e) { /* ignore malformed query */ }
    return out;
  })();

  /* Storage key namespace. Default 'matatuRush' keeps every existing key name, so tests and a same-folder
     file:// open are unchanged. A <meta name="matatu-store-ns" content="matatuCareer"> in the page (the
     publish copy uses this) remaps keys that start with "matatuRush." so this build does not read or write
     the live game's keys when both are served from the same origin (ianodad.github.io). storeKey is
     identity when the namespace is matatuRush. The meta applies only when its content matches
     /^[A-Za-z][A-Za-z0-9]+$/ and is not "matatuRush". Missing, empty, spaces, path-like or "matatuRush"
     content leaves the default, so an explicit "matatuRush" cannot pass as a separate namespace. */
  MR.STORE_NS = 'matatuRush';
  try {
    var nsEl = window.document && window.document.querySelector && window.document.querySelector('meta[name="matatu-store-ns"]');
    var nsVal = nsEl && nsEl.getAttribute('content');
    if (nsVal && nsVal !== 'matatuRush' && /^[A-Za-z][A-Za-z0-9]+$/.test(nsVal)) MR.STORE_NS = nsVal;
  } catch (eNs) { /* no document, as in some Node boots: stay on the default */ }
  MR.storeKey = function (k) {
    if (typeof k === 'string' && k.indexOf('matatuRush.') === 0) return MR.STORE_NS + k.slice('matatuRush'.length);
    return k;
  };

  /* localStorage wrapper that never throws; falls back to memory.
     state(): 'ok' while localStorage works, 'none' when it was unavailable from the start (private mode, blocked on
     file://), 'failed' after a read or write failed part way through a session (GAME-SYSTEM 12.6). After a failure the
     rest of the session is memory only: no further localStorage reads or writes, so a later read can never return an
     older stored value in place of newer progress. With working storage get and set behave exactly as in v1.0.0. */
  MR.store = (function () {
    var mem = {};
    var ls = null;
    var ok = true;
    var state = 'ok';
    try {
      ls = window.localStorage;
      var probe = MR.storeKey('matatuRush.__probe');
      ls.setItem(probe, '1');
      ls.removeItem(probe);
    } catch (e) {
      ls = null;
      ok = false;
      state = 'none';
    }
    function fail() { ls = null; ok = false; if (state === 'ok') state = 'failed'; }
    return {
      isOk: function () { return ok; },
      state: function () { return state; },
      get: function (key, def) {
        var v = null;
        try { if (ls) v = ls.getItem(MR.storeKey(key)); } catch (e) { fail(); }
        if (v === null || v === undefined) v = Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : null;
        return (v === null || v === undefined) ? def : v;
      },
      set: function (key, value) {
        mem[key] = String(value);
        try { if (ls) ls.setItem(MR.storeKey(key), String(value)); } catch (e) { fail(); }
      }
    };
  })();

  MR.formatKsh = function (n) {
    n = Math.max(0, Math.floor(n));
    return 'KSh ' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  };

  MR.reducedMotion = (function () {
    try { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
    catch (e) { return false; }
  })();
})();
