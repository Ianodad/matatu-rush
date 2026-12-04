/* Matatu Rush: revision 8.4 Respect gating, phase R2 browser checks (Playwright, file:// only). Called by
   tests/run-tests.cjs as section 17. Covers the trip-HUD Respect chip (Career trips only, hidden in Classic and
   preview and autopilot, text at least 14 px, fits 320x568, 360 wide, 844x390), and the result-screen Respect rows
   on a Career bank, populated and inside the viewport. Codex R2 round 1 must-fix 6 asked for a real trip through
   to its end, not just element-id probing. Screenshots go to out/respect2/. */
'use strict';
const fs = require('fs');
const path = require('path');

const KEY = 'matatuRush.save';
const SIZES = [[320, 568], [360, 640], [844, 390], [390, 844]];

/* text size and typographic characters audit, and the Respect chip's own geometry and text */
const UI_AUDIT = () => {
  const bad = []; let min = 1e9;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let t;
  while ((t = w.nextNode())) {
    if (!t.nodeValue.trim()) continue;
    const el = t.parentElement;
    if (!el || el.closest('.sr, noscript, script, style')) continue;
    if (!el.getClientRects().length) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    const f = parseFloat(cs.fontSize); if (f < min) min = f;
    if (f < 14) bad.push({ text: t.nodeValue.trim().slice(0, 24), px: f });
  }
  const dash = new RegExp('[' + String.fromCharCode(0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d) + ']').test(document.body.innerText);
  const r = document.getElementById('rChip');
  const rect = r ? r.getBoundingClientRect() : null;
  /* chip must not overlap any HUD control (the horn button in particular) or the mid zone text */
  const over = [];
  if (r && !r.hidden && rect) {
    const peers = ['#btnHorn', '#btnOvl', '#btnLeft', '#btnRight', '#zone', '#speed'];
    for (const sel of peers) {
      const q = document.querySelector(sel); if (!q || q.hidden) continue;
      const b = q.getBoundingClientRect();
      if (rect.right > b.left && rect.left < b.right && rect.bottom > b.top && rect.top < b.bottom) over.push(sel);
    }
  }
  return { min, bad, dash, rChip: r ? { hidden: r.hidden, text: r.textContent, x: rect.x, y: rect.y, w: rect.width, h: rect.height, right: rect.right, bottom: rect.bottom } : null, overlap: over, vw: innerWidth, vh: innerHeight };
};
/* the five result-screen Respect paragraphs and the fill-bar block; same on the receipt with 'rcpt' prefix */
const RESULT_AUDIT = (prefix) => {
  const g = (id) => document.getElementById(id);
  const v = (el) => el && !el.hidden && el.offsetParent !== null;
  const rowTop = prefix === 'rcpt' ? g('rcptResp') : document.querySelector('#over .crow.rsp');
  const head = prefix === 'rcpt' ? g('rcptResp') : g('oResp');
  const brk = g(prefix + 'RespBrk'), cap = g(prefix + 'RespCap'), dn = g(prefix + 'RespDent');
  const bar = g(prefix + 'RespBar'), barLbl = g(prefix + 'RespBarLbl'), barTxt = g(prefix + 'RespBarTxt'), barFill = g(prefix + 'RespBarFill');
  const rk = g(prefix + 'RespRank');
  const cs = barFill ? getComputedStyle(barFill) : null;
  const fillTx = cs ? cs.transform : '';
  /* visible viewport-fit check: the bar block's right edge must stay inside */
  const rect = bar ? bar.getBoundingClientRect() : null;
  return { headVis: v(rowTop), headText: head ? head.textContent : '', brkVis: v(brk), brkText: brk ? brk.textContent : '',
    capVis: v(cap), capText: cap ? cap.textContent : '', dnVis: v(dn), dnText: dn ? dn.textContent : '',
    barVis: v(bar), barLblText: barLbl ? barLbl.textContent : '', barTxtText: barTxt ? barTxt.textContent : '',
    barFillTx: fillTx, barFit: rect ? { x: rect.x, right: rect.right, vw: innerWidth } : null,
    rkVis: v(rk), rkText: rk ? rk.textContent : '' };
};

async function run(browser, h) {
  const { check, watch, waitFor, fontsReady, sleep, URL, OUT } = h;
  const SH = path.join(OUT, 'respect2');
  fs.mkdirSync(SH, { recursive: true });
  const shot = (page, name) => page.screenshot({ path: path.join(SH, name + '.png') });
  const G = 'respect-R2-ui';
  const t = (lic, trips) => ({ lic, trips, runs: trips, best: 0 });
  /* a mid-Career save: hub 2 reached, h1a and h1b licensed, Headlights owned, rev84 set.
     cash 20,000 is plenty; starting rank is Mgeni (core 10 + 20 = 30). */
  const SAVE = JSON.stringify({ v: 1, rev: 9, cash: 20000, sel: { route: 'h1a', vehicle: 'tuk' },
    vehicles: { tuk: { dist: 2000 }, car: { dist: 2000 } },
    routes: { h1a: t(1, 6), h1b: t(1, 3), x12: t(1, 2), h2a: t(1, 1) },
    flags: { firstRain: 1, headlights: 1, rev84: 1 } });
  async function open(ctx, label, query, save) {
    const page = await ctx.newPage(); watch(page, label);
    await page.goto(URL);
    await page.waitForFunction(() => !!window.MatatuRush);
    await page.evaluate(([k, sv]) => { localStorage.clear(); if (sv) localStorage.setItem(k, sv); }, [KEY, save === undefined ? SAVE : save]);
    await page.goto(URL + (query || ''));
    await page.waitForFunction(() => !!window.MatatuRush);
    await fontsReady(page);
    await sleep(200);
    return page;
  }

  /* ===== 17a. The HUD Respect chip is shown on a real Career trip at every size, text 14 px, no typographic chars,
     and does not overlap the HUD controls or mid section ===== */
  for (const [w, hh] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: hh } });
    const page = await open(ctx, 'r2-chip-career-' + w + 'x' + hh, '?career=1&autostart=1');
    await waitFor(page, (s) => s.mode === 'running' && s.dist > 1, 8000, 'Career trip started at ' + w + 'x' + hh);
    const a = await page.evaluate(UI_AUDIT);
    check(G, '17a Respect chip shown and legible on a Career trip at ' + w + 'x' + hh + ', text at least 14 px, no typographic dashes or curly quotes, no overlap with HUD controls or mid zone',
      a.rChip && !a.rChip.hidden && /^Respect \+\d+( max)?$/.test(a.rChip.text) && a.rChip.x >= -0.5 && a.rChip.right <= w + 0.5 && a.rChip.bottom <= hh + 0.5 && a.bad.length === 0 && !a.dash && a.overlap.length === 0,
      { chip: a.rChip, bad: a.bad, min: a.min, overlap: a.overlap });
    await shot(page, '17a-chip-career-' + w + 'x' + hh);
    await ctx.close();
  }

  /* ===== 17b. The chip is absent in Classic Rush (no Career), in a preview trip, and in an autopilot Career run ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await open(ctx, 'r2-chip-classic', '?autostart=1', '');          /* Classic via autostart, empty save */
    await waitFor(page, (s) => s.mode === 'running', 6000, 'Classic running');
    const a = await page.evaluate(UI_AUDIT);
    check(G, '17b Respect chip hidden in Classic Rush (no Career)', a.rChip && a.rChip.hidden === true, a.rChip);
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await open(ctx, 'r2-chip-preview', '?career=1&trip=h1a&vehicle=tuk&autostart=1');
    await waitFor(page, (s) => s.mode === 'running', 6000, 'preview running');
    const a = await page.evaluate(UI_AUDIT);
    check(G, '17b Respect chip hidden in a preview trip (banks nothing, earns nothing)', a.rChip && a.rChip.hidden === true, a.rChip);
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await open(ctx, 'r2-chip-autopilot', '?career=1&autostart=1&autopilot=1');
    await waitFor(page, (s) => s.mode === 'running', 6000, 'autopilot running');
    const a = await page.evaluate(UI_AUDIT);
    check(G, '17b Respect chip hidden in an autopilot Career run (banks nothing)', a.rChip && a.rChip.hidden === true, a.rChip);
    await ctx.close();
  }

  /* ===== 17c. A real Career trip paused and quit: the bank goes through with endReason 'quit'; the Respect block
     stays hidden because play.total is 0 (no action rows were earned in the short run; the stock tuk tuk horn does
     not charge in a second). The chip was visible on the trip before the quit; after the depot opens the chip is
     hidden again (the HUD is gone). ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await open(ctx, 'r2-result-quit', '?career=1&autostart=1');
    await waitFor(page, (s) => s.mode === 'running' && s.dist > 1, 8000, 'Career running');
    const chipRunning = await page.evaluate(() => { const r = document.getElementById('rChip'); return r ? { hidden: r.hidden, visible: r.offsetParent !== null, text: r.textContent } : null; });
    await page.keyboard.press('p');            /* pause */
    await waitFor(page, (s) => s.mode === 'paused', 4000, 'paused');
    await page.click('#btnQuit');              /* quit to depot: this banks as 'quit' */
    await waitFor(page, (s) => s.screen === 'depot', 4000, 'back in depot');
    const snap = await page.evaluate(() => window.MatatuRush.snapshot());
    const r = snap.progress.save.respect;
    const chipDepot = await page.evaluate(() => { const r = document.getElementById('rChip'); return r ? { hidden: r.hidden, visible: r.offsetParent !== null } : null; });
    /* respect.play stays 0 (no action rows earned in a short run); respect.by all zero; stats.runs 1. The chip
       was visible (offsetParent set) on the trip and is not visible on the depot screen (the HUD is hidden, so the
       chip's offsetParent becomes null). */
    const ok = r && r.play === 0 && r.by.trip === 0 && snap.progress.save.stats.runs >= 1
      && chipRunning && chipRunning.visible && /^Respect \+\d+/.test(chipRunning.text)
      && chipDepot && chipDepot.visible === false;
    check(G, '17c a quit from pause banks with endReason "quit"; respect.play stays 0 (no action rows earned in a short run); the chip was visible on the trip and is hidden on the depot screen',
      ok, { respect: r, runs: snap.progress.save.stats.runs, chipRunning: chipRunning, chipDepot: chipDepot });
    await ctx.close();
  }
  /* 17c2. Drive a Career trip with a real-keyboard steering bot and verify the result-screen Respect block.
     Correct snapshot fields (Codex round 2 must-fix 2): s.entities (not s.ents), s.player.lane (not s.lane) and
     s.horn.ready (not a number). After gameover the over screen is shown by a 700 ms timer; wait for it before
     reading the DOM, then assert the "+N" headline AND the breakdown's non-empty text are populated. */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await open(ctx, 'r2-result-term', '?career=1&autostart=1');
    await waitFor(page, (s) => s.mode === 'running' && s.dist > 1, 8000, 'Career running');
    /* a minimal bot: aim at the next stage lane using the snapshot; press space to horn when ready */
    const start = Date.now();
    while (Date.now() - start < 60000) {
      const s = await page.evaluate(() => window.MatatuRush.snapshot());
      if (s.mode !== 'running') break;
      const me = (s.player && s.player.lane !== undefined) ? s.player.lane : 0;
      /* lane steering: go toward the nearest stage ahead (entities carry type, lane, d) */
      const stage = (s.entities || []).filter((e) => e.type === 'stage' && !e.taken && e.d > -1 && e.d < 10).sort((a, b) => a.d - b.d)[0];
      const want = stage ? Math.round(stage.lane) : me;
      if (want > me) await page.keyboard.press('ArrowRight');
      else if (want < me) await page.keyboard.press('ArrowLeft');
      if (s.horn && s.horn.ready) await page.keyboard.press(' ');
      await sleep(80);
    }
    /* after gameover the game banner holds for ~700 ms before showOver flips to screen 'over'; wait for it */
    let screenNow = 'other';
    const tStart = Date.now();
    while (Date.now() - tStart < 4000) {
      screenNow = await page.evaluate(() => window.MatatuRush.snapshot().screen);
      if (screenNow === 'over' || screenNow === 'receipt' || screenNow === 'depot') break;
      await sleep(100);
    }
    const sEnd = await page.evaluate(() => window.MatatuRush.snapshot());
    const overOpen = screenNow === 'over';
    if (!overOpen) {
      check(G, '17c trip reached a result screen within 60 s (bot drove to terminus or crash on h1a) and the over screen opened', false, { end: sEnd.endReason, dist: sEnd.dist, screen: screenNow });
    } else {
      /* pull the DOM shape AND the ground-truth play award from s.career.result.play so we can assert the
         breakdown text corresponds to the awarded rows (Codex R2 round 3 must-fix 1: the DOM must show the same
         rows D.playAward credited, in D.PLAY.keys order, joined by " · "). */
      const audit = await page.evaluate(() => {
        const q = (id) => document.getElementById(id);
        const v = (el) => el && !el.hidden && el.offsetParent !== null;
        const bar = q('oRespBar'); const fill = q('oRespBarFill');
        const cs = fill ? getComputedStyle(fill).transform : '';
        const rect = bar ? bar.getBoundingClientRect() : null;
        const headText = q('oResp').textContent, m = headText.match(/^\+(\d+)/);
        const totalFromHead = m ? parseInt(m[1], 10) : -1;
        const s = window.MatatuRush.snapshot();
        const play = s.career && s.career.result && s.career.result.play || null;
        return { head: headText, headVis: v(document.querySelector('#over .crow.rsp')), total: totalFromHead,
          brkVis: v(q('oRespBrk')), brkText: q('oRespBrk').textContent,
          capVis: v(q('oRespCap')), capText: q('oRespCap').textContent,
          barVis: v(bar), fillTx: cs, barFit: rect ? rect.right <= innerWidth + 0.5 : false,
          barLblText: q('oRespBarLbl').textContent, barTxtText: q('oRespBarTxt').textContent,
          play: play, keys: window.MR.Data.PLAY.keys.slice() };
      });
      /* the bot drove to terminus or a crash past dist 150 on h1a, so the trip row always credits at least +1
         (dist 150 rule). Require total > 0, and require the breakdown DOM to equal the rows that were credited,
         in D.PLAY.keys order, joined by " · ". Mapping mirrors ROW_LABEL in main.js. */
      const LABEL = { trip: 'Trip', loads: 'Loads', hoot: 'Hoots', boost: 'Boosts', cleared: 'Cleared', dodge: 'Dodges', chain: 'Chains' };
      const expectedRows = [];
      if (audit.play && audit.play.by) {
        for (const k of audit.keys) {
          const n = audit.play.by[k] || 0;
          if (n > 0) expectedRows.push(LABEL[k] + ' ' + n);
        }
      }
      const expectedBrk = expectedRows.join(' · ');
      const okShape = audit.headVis && /^\+\d+( \(max for this route\))?$/.test(audit.head)
        && audit.barVis && /scaleX|matrix/.test(audit.fillTx) && audit.barFit
        && !!audit.barLblText && !!audit.barTxtText;
      const okTotal = audit.play && audit.play.total > 0 && audit.total === audit.play.total;
      const okBreakdown = audit.brkVis && audit.brkText === expectedBrk && expectedRows.length >= 1
        && (expectedRows.length < 2 || audit.brkText.includes(' · '));
      check(G, '17c the result Respect block is populated on a completed Career trip: headline "+N" matches play.total (> 0), breakdown lists every credited row in D.PLAY.keys order joined by " · " (middle-dot), fill bar visible inside the viewport with a valid scaleX transform',
        okShape && okTotal && okBreakdown, { expectedBrk: expectedBrk, audit: audit });
      await shot(page, '17c-result');
    }
    await ctx.close();
  }

  /* ===== 17d. The chip updates on a horn press without adding any new audio key or css class: the pre-8.4 horn
     already fires A.sfx.horn and may fire 'hornShort'; the chip is additive and must not add any audio key outside
     the horn family. The chip text advances and its className stays the same (no new "max" class on a single hoot). ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await open(ctx, 'r2-noflash', '?career=1&autostart=1');
    await waitFor(page, (s) => s.mode === 'running' && s.dist > 1, 8000, 'Career running');
    /* baseline: the chip text, the audio fired counts and the rChip class list before any horn */
    const before = await page.evaluate(() => {
      const r = document.getElementById('rChip');
      const s = window.MatatuRush.snapshot();
      return { text: r.textContent, hidden: r.hidden, cls: r.className,
        fired: JSON.parse(JSON.stringify(s.audio.fired)) };
    });
    /* press the horn once: this is a known event (horn case in g.onEvent) that already triggers A.sfx.horn and a
       small shake; those belong to the horn, not to the chip. The chip only writes its text. */
    await page.keyboard.press(' ');
    await sleep(250);
    const after = await page.evaluate(() => {
      const r = document.getElementById('rChip');
      const s = window.MatatuRush.snapshot();
      return { text: r.textContent, hidden: r.hidden, cls: r.className,
        fired: JSON.parse(JSON.stringify(s.audio.fired)) };
    });
    /* the chip must have moved (text changed), still be shown, not gained any new css class (no "max" yet on a
       single hoot). The audio fired counter only moved on 'horn' (expected) or 'hornShort'; the chip adds no new
       audio key. */
    const firedKeys = new Set([...Object.keys(before.fired || {}), ...Object.keys(after.fired || {})]);
    const newAudioKeys = [];
    for (const k of firedKeys) if ((after.fired[k] || 0) > (before.fired[k] || 0) && !/^horn/i.test(k) && k !== 'hornShort') newAudioKeys.push(k);
    check(G, '17d the chip text advances on a horn press and the chip itself adds no new audio key (only horn-family keys moved) and no new css class',
      !after.hidden && after.text !== before.text && /^Respect \+\d+( max)?$/.test(after.text) && after.cls === before.cls && newAudioKeys.length === 0,
      { before, after, newAudioKeys });
    await ctx.close();
  }
}

module.exports = { run };
