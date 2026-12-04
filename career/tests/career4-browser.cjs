/* Matatu Rush: phase 4 Career checks in the browser (Playwright, file:// only). Called by tests/run-tests.cjs as
   section 11. Driven by real clicks and keys; game state is only READ through window.MatatuRush (and, to pick a test
   seed, the read-only MR.Data tables). Storage is prepared by writing localStorage before a page load (GAME-SYSTEM 12.7).
   Screenshots go to out/career4/ (copy them out before restoring out/).

   Covers: the Trip tab kanjo line and risk toggles, the Permits tab, the Base impound tile and release, the receipt
   screen and the Map's unlicensed-risk offer at 320x568, 844x390, 390x844 and 1280x720 (no scrolling, nothing clipped,
   text at least 14 px); stage permit, endorsement and release purchases as one write each; a compliant inspection with
   "Papers in order" and the Compliant HUD badge; the written overload pair (seed 1 waved through, seed 5 clamped) with
   the receipt; a real-input catch that banks the fare and the fine in one write; the boom in Career (a heart, no fine);
   the village loop with no risk offered; no button that pays an officer; the two phase 3 copy nits.
   11e (phase 4 follow-up, Ian 11 November 2026): "Taxi" on the Trip card, Base tile and preview and in the canvas label,
   no "Shared car" on any Depot tab, and no minibus or bus tile, trip or preview (screenshots p4add-*). */
'use strict';
const fs = require('fs');
const path = require('path');

const KEY = 'matatuRush.save';
const LS_SPY = () => {
  const SP = Storage.prototype, set = SP.setItem;
  const spy = window.__ls = { sets: {} };
  SP.setItem = function (k, v) { if (k !== 'matatuRush.__probe') spy.sets[k] = (spy.sets[k] || 0) + 1; return set.call(this, k, v); };
  spy.raw = (k) => Storage.prototype.getItem.call(window.localStorage, k);
};
/* elements matched by sel inside rootId: on screen and unclipped (rows inside a scroll box are scrolled into view first) */
const CLIP = ([rootId, sel, scrollBox]) => {
  const root = document.getElementById(rootId);
  const items = Array.from(root.querySelectorAll(sel)).filter((el) => el.getClientRects().length && !el.closest('[hidden]'));
  const bad = [];
  for (const el of items) {
    if (scrollBox && el.closest(scrollBox)) el.scrollIntoView({ block: 'nearest' });
    const r = el.getBoundingClientRect();
    const inView = r.top >= -0.5 && r.left >= -0.5 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5 && r.width > 0;
    const box = scrollBox && el.closest(scrollBox);
    const inBox = !box || (() => { const b = box.getBoundingClientRect(); return r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5; })();
    const clipped = el.scrollWidth > el.clientWidth + 1 || (el.tagName === 'BUTTON' && el.scrollHeight > el.clientHeight + 1);
    if (!inView || !inBox || clipped) bad.push({ el: el.id || el.getAttribute('data-permit') || el.getAttribute('data-route') || el.className || el.tagName, top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), clipped, inBox });
  }
  if (scrollBox) { const b = root.querySelector(scrollBox); if (b) b.scrollTop = 0; }
  return { n: items.length, bad, scrolls: root.scrollHeight > root.clientHeight + 1, sideways: document.documentElement.scrollWidth > innerWidth };
};
const BRIBE = /bribe|sort (it|this) out|kitu kidogo|look away|pay the officer|pay officer|tip|chai|argue|break the clamp|drive off/i;

async function run(browser, h) {
  const { check, watch, snap, waitFor, drive, keySteer, fontAudit, fontsReady, sleep, activeClock, URL, OUT } = h;
  const SH = path.join(OUT, 'career4');
  fs.mkdirSync(SH, { recursive: true });
  const shot = (page, name) => page.screenshot({ path: path.join(SH, name + '.png') });
  const G = 'phase4-ui';
  async function open(ctx, label, query, prep) {
    const page = await ctx.newPage(); watch(page, label);
    await page.addInitScript(LS_SPY);
    if (prep) {
      await page.goto(URL);
      await page.waitForFunction(() => !!window.MatatuRush);
      await page.evaluate((items) => { localStorage.clear(); for (const k in items) localStorage.setItem(k, items[k]); }, prep);
    }
    await page.goto(URL + (query || ''));
    await page.waitForFunction(() => !!window.MatatuRush);
    await fontsReady(page);
    await sleep(250);
    return page;
  }
  const spy = (page) => page.evaluate(() => ({ sets: Object.assign({}, window.__ls.sets), raw: window.__ls.raw('matatuRush.save') }));
  const txt = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; }, sel);
  const visible = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && !e.closest('[hidden]'); }, sel);
  const buttons = (page) => page.evaluate(() => Array.from(document.querySelectorAll('button')).filter((b) => b.getClientRects().length && !b.closest('[hidden]')).map((b) => b.textContent.trim()));
  const t = (lic, trips, extra) => Object.assign({ lic, trips, runs: trips, best: 0 }, extra || {});
  /* well into hub 2: market run and link done, the MPV owned (same as phase 3's MID) */
  const MID = JSON.stringify({ v: 1, rev: 7, cash: 30000, vehicles: { car: {}, mpv: {} }, routes: { h1a: t(1, 5), h1b: t(1, 3), x12: t(1, 1) }, sel: { route: 'h1b', vehicle: 'mpv' } });
  /* hub 3 reached, the van owned and held after an oversize and overload catch on h2a, H1 permit owned, h2a endorsed */
  const HELD = JSON.stringify({ v: 1, rev: 9, cash: 9000, vehicles: { car: {}, mpv: {}, van: { impound: 3 } }, hubs: { H1: { stagePermit: 1 } },
    routes: { h1a: t(1, 5), h1b: t(1, 3), x12: t(1, 1), h2a: t(1, 3, { endorse: 1 }), x23: t(1, 1) }, sel: { route: 'h2a', vehicle: 'mpv' },
    kanjo: { caught: 1, clamps: 1, fines: 2, impounds: 1, last: { n: 1, route: 'h2a', vehicle: 'van', offences: ['overload', 'oversize'], fines: { overload: 9680, oversize: 5280 }, fine: 14960, paid: 14960, fare: 820, impound: 3, release: 6000, cash: 9000 } } });

  /* ===== 11a. Trip, Permits, Base impound, receipt and Map risk offer at the four sizes ===== */
  {
    const sizes = [[320, 568, true], [844, 390, true], [390, 844, true], [1280, 720, false]];
    for (const [w, hh, touch] of sizes) {
      const tag = w + 'x' + hh;
      const ctx = await browser.newContext({ viewport: { width: w, height: hh }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
      /* phase 5 edit: seed 3 on the market run is now a night trip, whose fines use the night stage fare; seed 50 is a day trip */
      const page = await open(ctx, 'p4-layout-' + tag, '?career=1&seed=50', { [KEY]: MID });
      const t1 = await page.evaluate(CLIP, ['depot', '.h2, .wallet, .tab, .route, .rsel, .rfacts div, .risk .papers, .risk .tog, .actions button']);
      const f1 = await fontAudit(page);
      const papers = await txt(page, '#rcPapers');
      check(G, tag + ' Trip tab on the market run: "Kanjo: market town" on the card, "Papers in order" with the Overload and Roadside toggles, five tabs (the Crew tab is new in phase 5), Drive; no scrolling, nothing clipped, text at least 14 px',
        t1.bad.length === 0 && !t1.scrolls && !t1.sideways && f1.bad.length === 0 && /Kanjo: market town\./.test(await txt(page, '#rcLine')) && /Papers in order/.test(papers) &&
        /* phase 5 edit: the Crew tab (4.2, Respect and crew skills) is the fifth tab, so the count is 5 where phase 4 had 4 */
        (await page.$$eval('#tablist .tab', (x) => x.length)) === 5, { t1, font: f1.bad, papers });
      await shot(page, 'p4-' + tag + '-trip-compliant');
      await page.click('#btnOverload'); await sleep(80); await page.click('#btnRoadside'); await sleep(120);
      const t2 = await page.evaluate(CLIP, ['depot', '.tab, .route, .risk .papers, .risk .tog, .riskline, .actions button']);
      const f2 = await fontAudit(page);
      const rl = await txt(page, '#rcRiskLine'), pp = await txt(page, '#rcPapers'), sp = await spy(page);
      check(G, tag + ' Trip tab with both toggles on: the risk is labelled ("Risk: 2 offences, 28% catch", the offences, "If caught: trip over, fine KSh 9,730"), toggles pressed; nothing written; no scrolling, text at least 14 px',
        /Risk: 2 offences, 28% catch/.test(pp) && /overloading, roadside pickups without a permit/.test(rl) && /fine KSh 9,730/.test(rl) &&
        (await page.getAttribute('#btnOverload', 'aria-pressed')) === 'true' && (await page.getAttribute('#btnRoadside', 'aria-pressed')) === 'true' &&
        !sp.sets[KEY] && t2.bad.length === 0 && !t2.scrolls && f2.bad.length === 0, { pp, rl, t2, font: f2.bad, sets: sp.sets });
      await shot(page, 'p4-' + tag + '-trip-risk');
      await page.click('#tabMap'); await sleep(100);
      await page.click('[data-route="h2a"]'); await sleep(120);
      const m1 = await page.evaluate(CLIP, ['depot', '.tab, .mdet, .mdet button, .mdet p', '.hubs']);
      const mf = await fontAudit(page);
      const pr = await txt(page, '#pirateRisk');
      check(G, tag + ' Map: a route with its requirements met but no licence (h2a) offers the licence and, clearly labelled, "Drive unlicensed (risk)" with its catch chance, fine and hold; nothing clipped, no scrolling',
        (await visible(page, '#btnPirate')) && (await visible(page, '#btnLic')) && /Risk: no route licence\. 25% catch chance\. If caught: trip over, fine KSh 2,960, vehicle held 3 trips or KSh 2,500 to release\./.test(pr) &&
        m1.bad.length === 0 && !m1.scrolls && mf.bad.length === 0, { pr, m1, font: mf.bad });
      await shot(page, 'p4-' + tag + '-map-unlicensed');
      await ctx.close();

      const ctx2 = await browser.newContext({ viewport: { width: w, height: hh }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
      const p2 = await open(ctx2, 'p4-held-' + tag, '?career=permits', { [KEY]: HELD });
      const pc = await p2.evaluate(CLIP, ['depot', '.tab, .mr, .mdet, .mdet p, .hh', '.hubs']);
      const pf = await fontAudit(p2);
      const rows = await p2.evaluate(() => Array.from(document.querySelectorAll('#permitList .mr')).map((x) => x.getAttribute('data-permit') + ':' + x.querySelector('.mb').textContent.trim()));
      check(G, tag + ' Permits tab: three hub stage permits (hub 1 owned, hub 2 KSh 8,000, hub 3 KSh 20,000), the four van endorsements (h1b KSh 3,750, x12 KSh 6,000, h2a endorsed, h2b locked until licensed), the last receipt; every row reachable in its scroll box, no scrolling, text at least 14 px',
        rows.join('|') === 'p:H1:Owned|p:H2:Buy KSh 8,000|p:H3:KSh 20,000|e:h1b:Buy KSh 3,750|e:x12:Buy KSh 6,000|e:h2a:Endorsed|e:h2b:Locked|r:last:KSh 14,960' &&
        pc.bad.length === 0 && !pc.scrolls && !pc.sideways && pf.bad.length === 0, { rows, pc, font: pf.bad });
      await shot(p2, 'p4-' + tag + '-permits');
      await p2.click('#tabBase'); await sleep(100); await p2.click('[data-vehicle="van"]'); await sleep(150);
      const bc = await p2.evaluate(CLIP, ['depot', '.tab, .tile, .pvc, .pvn, .pvs div, .pva button, .pva p']);
      const bf = await fontAudit(p2);
      const tile = await txt(p2, '[data-vehicle="van"] .tb'), hold = await txt(p2, '#holdLine');
      check(G, tag + ' Base: the impounded van stays in the strip with a clamp mark and "Impounded, 3 trips", inspectable in the preview, with the hold line, "Nothing can be bought or fitted for it until released", and the Release KSh 6,000 button; no "Use" button; no scrolling, text at least 14 px',
        tile === 'Impounded, 3 trips' && (await p2.$('[data-vehicle="van"] .clp')) !== null && /3 more trips in another vehicle/.test(hold) && /Nothing can be bought or fitted for it until released/.test(hold) &&
        /Release\s*KSh 6,000/.test(await txt(p2, '#btnRel')) && !(await p2.$('#btnUse')) && !(await p2.$('#btnUseRisk')) && bc.bad.length === 0 && !bc.scrolls && bf.bad.length === 0, { tile, hold, bc, font: bf.bad });
      await shot(p2, 'p4-' + tag + '-base-impound');
      await ctx2.close();

      const ctx3 = await browser.newContext({ viewport: { width: w, height: hh }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
      const p3 = await open(ctx3, 'p4-receipt-' + tag, '?career=receipt', { [KEY]: HELD });
      const rc = await p3.evaluate(CLIP, ['receipt', '.h2, .tag, .rlist li, .rsum div, .hold, .actions button', '.rlist']);
      const rf = await fontAudit(p3);
      const lines = await p3.evaluate(() => Array.from(document.querySelectorAll('#rcptList li')).map((x) => [x.querySelector('b'), x.querySelector('.ro span'), x.querySelector('.rl')].map((e) => e.textContent.trim()).join(' ')));
      const s3 = await snap(p3);
      const bt = await buttons(p3);
      check(G, tag + ' receipt (from kanjo.last after a reload): each offence with its fine and what would have made it legal, fine, paid, fare banked, wallet, the 3 trip hold with the KSh 6,000 release fee, and the Permits button; no bribe or argue button; no scrolling, text at least 14 px',
        s3.screen === 'receipt' && lines.length === 2 && /^Overloading KSh 9,680 Legal way: Leave the overload toggle off/.test(lines[0]) && /^Vehicle too big for the route KSh 5,280 Legal way: The class endorsement for this route, KSh 7,500/.test(lines[1]) &&
        /Fine\s*KSh 14,960/.test(await txt(p3, '#rcptSum')) && /held for 3 trips/.test(await txt(p3, '#rcptHold')) && /KSh 6,000/.test(await txt(p3, '#rcptHold')) &&
        bt.some((b) => /^PERMITS/.test(b)) && !bt.some((b) => BRIBE.test(b)) && rc.bad.length === 0 && !rc.scrolls && rf.bad.length === 0, { lines, rc, font: rf.bad, bt });
      await shot(p3, 'p4-' + tag + '-receipt');
      await ctx3.close();
    }
  }

  /* ===== 11b. Purchases with real clicks: stage permit, endorsement, release; one write each ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const rich = JSON.parse(HELD); rich.cash = 40000;
    const page = await open(ctx, 'p4-buy', '?career=permits', { [KEY]: JSON.stringify(rich) });
    await page.click('[data-permit="p:H2"]'); await sleep(80);
    await page.click('#btnPermit'); await sleep(80);
    const ask = await txt(page, '#permitAsk');
    const s0 = await spy(page);
    await page.click('#btnPermitYes'); await sleep(150);
    const s1 = await spy(page), sv1 = JSON.parse(s1.raw);
    check(G, 'stage permit bought with real clicks (Buy, then confirm): one write, cash KSh 40,000 to 32,000 and hubs.H2.stagePermit together; the row now says Owned',
      /Buy the stage permit for KSh 8,000\? Wallet after: KSh 32,000\./.test(ask) && !s0.sets[KEY] && s1.sets[KEY] === 1 && sv1.cash === 32000 && sv1.hubs.H2.stagePermit === 1 &&
      /Owned/.test(await txt(page, '[data-permit="p:H2"] .mb')), { ask, sets: s1.sets, cash: sv1.cash });
    await page.click('[data-permit="e:h1b"]'); await sleep(80);
    await page.click('#btnPermit'); await sleep(80);
    await page.click('#btnPermitYes'); await sleep(150);
    const s2 = await spy(page), sv2 = JSON.parse(s2.raw);
    check(G, 'class endorsement for the market run bought with real clicks: one more write, cash down KSh 3,750, routes.h1b.endorse 1',
      s2.sets[KEY] === 2 && sv2.cash === 28250 && sv2.routes.h1b.endorse === 1, { sets: s2.sets, cash: sv2.cash });
    await page.click('#tabBase'); await sleep(80); await page.click('[data-vehicle="van"]'); await sleep(100);
    await page.click('#btnRel'); await sleep(80);
    const rask = await txt(page, '#relAsk');
    await page.click('#btnRelYes'); await sleep(150);
    const s3 = await spy(page), sv3 = JSON.parse(s3.raw);
    check(G, 'release fee paid with real clicks: one more write, cash down exactly KSh 6,000 (no location factor) and the van free; the tile is no longer held and "Use for next trip" appears',
      /Pay the release fee of KSh 6,000\? Wallet after: KSh 22,250\./.test(rask) && s3.sets[KEY] === 3 && sv3.cash === 22250 && sv3.vehicles.van.impound === 0 &&
      !(await page.$('[data-vehicle="van"].held')) && (await visible(page, '#btnUse')), { rask, sets: s3.sets, cash: sv3.cash });
    await page.click('#btnUse'); await sleep(80);
    await page.click('#tabTrip'); await sleep(80);
    const papers = await txt(page, '#rcPapers'), veh = await txt(page, '#rcVehicle');
    check(G, 'the endorsed van on the endorsed town circuit: lawful, "Papers in order" on the Trip tab, no "too big" label', /Papers in order/.test(papers) && /14-seater van/.test(veh) && !/too big/.test(veh), { papers, veh });
    const bt = await buttons(page);
    check(G, 'no visible button anywhere in the Depot pays an officer, argues a fine or drives off', !bt.some((b) => BRIBE.test(b)), bt);
    await ctx.close();
  }

  /* ===== 11c. In the run: compliant inspection, the written overload pair, the receipt, copy nits ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await open(ctx, 'p4-compliant', '?career=1&trip=h1b&vehicle=tuk&seed=1&autopilot=1');
    let sawPapers = false, badge = null, shotDone = false;
    await waitFor(page, (s) => s.mode === 'running', 5000, 'compliant run');
    const label = await page.getAttribute('#game', 'aria-label');
    /* phase 6 harness fix: 120 s of running time (a machine freeze does not count), see tests/run-tests.cjs */
    const ppClock = activeClock();
    let s = null;
    while (ppClock.tick() < 120000) {
      s = await snap(page);
      if (s.view && s.view.banner && s.view.banner.text === 'PAPERS IN ORDER') {
        sawPapers = true;
        if (!shotDone) { await shot(page, 'p4-papers-in-order'); shotDone = true; }
      }
      if (!badge && s.mode === 'running') badge = await page.evaluate(() => { const b = document.getElementById('kBadge'); return { hidden: b.hidden, text: b.textContent.trim(), cls: b.className }; });
      if (s.mode !== 'running') break;
      await sleep(40);
    }
    const sp = await spy(page);
    check(G, 'compliant inspection (preview, tuk tuk on h1b, seed 1): the Compliant badge with its tick is on the HUD, every checkpoint passed is waved on with "Papers in order", the trip reaches the terminus and nothing is written',
      !!badge && !badge.hidden && badge.text === 'COMPLIANT' && /ok/.test(badge.cls) && sawPapers && s.career.papers >= 1 && s.career.papers === s.career.checkpoints && s.endReason === 'terminus' &&
      !s.career.caught && !sp.sets[KEY], { badge, sawPapers, papers: s.career.papers, cp: s.career.checkpoints, end: s.endReason, sets: sp.sets });
    check(G, 'copy nit: during a Career trip the canvas label describes the tuk tuk on a rural murram and tarmac road by day, not Nairobi at night',
      /tuk tuk/.test(label) && /rural murram and tarmac road by day/.test(label) && !/Nairobi/.test(label) && !/night/.test(label), label);
    check(G, 'copy nit: the speed bump warning on the market run says "EASE OVER IT" (the zone kind decides it), other zones keep "SLOW DOWN. NO HOOTING"',
      s.career.warnings.some((x) => /^bump: SPEED BUMP \/ EASE OVER IT$/.test(x)) && s.career.warnings.filter((x) => !/^bump/.test(x)).every((x) => /SLOW DOWN\. NO HOOTING$/.test(x)), s.career.warnings);
    await page.goto(URL); await page.waitForFunction(() => !!window.MatatuRush);
    check(G, 'copy nit: Classic keeps its own canvas label (a matatu on a four lane Nairobi road at night)', /four lane Nairobi road at night/.test(await page.getAttribute('#game', 'aria-label')));
    await ctx.close();

    /* the written overload pair: seed 1 waved through above with overloading too, seed 5 stopped */
    const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const pa = await open(ctxA, 'p4-overload-1', '?career=1&trip=h1b&vehicle=tuk&overload=1&seed=1&autopilot=1');
    const ra = await waitFor(pa, (x) => x.mode === 'gameover', 120000, 'overload seed 1');
    const badgeA = await pa.evaluate(() => document.getElementById('kBadgeT').textContent);
    check(G, 'overload pair, seed 1 (preview, autopilot): a RISK badge, the overloaded fare (KSh 26 a stage, x1.25), waved through every checkpoint, completes at the terminus',
      ra.endReason === 'terminus' && badgeA === 'RISK' && ra.career.plan.offences.join() === 'overload' && ra.loadout.config.baseFare === 26 && ra.career.waved >= 1, { end: ra.endReason, waved: ra.career.waved, fare: ra.loadout.config.baseFare });
    await ctxA.close();
    const ctxB = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const pb = await open(ctxB, 'p4-overload-5', '?career=1&trip=h1b&vehicle=tuk&overload=1&seed=5&autopilot=1');
    const rb = await waitFor(pb, (x) => x.screen === 'receipt', 120000, 'overload seed 5 receipt');
    const spb = await spy(pb);
    const rl = await pb.evaluate(() => Array.from(document.querySelectorAll('#rcptList li')).map((x) => [x.querySelector('b'), x.querySelector('.ro span'), x.querySelector('.rl')].map((e) => e.textContent.trim()).join(' ')));
    check(G, 'overload pair, seed 5 (preview, autopilot): stopped at a checkpoint (endReason "clamped") and the receipt shows Overloading KSh 1,755 (the plan figure), "preview, nothing charged or saved"; nothing written',
      rb.endReason === 'clamped' && rb.receipt && rb.receipt.preview && rl.length === 1 && /^Overloading KSh 1,755/.test(rl[0]) && /preview, nothing charged or saved/.test(await txt(pb, '#rcptTag')) && !spb.sets[KEY], { rl, end: rb.endReason, sets: spb.sets });
    await shot(pb, 'p4-overload-seed5-receipt');
    await pb.click('#btnRcptPermits'); await sleep(150);
    check(G, 'the receipt\'s Permits button opens the Depot on the Permits tab', (await snap(pb)).screen === 'depot' && (await snap(pb)).depot.tab === 'permits');
    await ctxB.close();
  }

  /* ===== 11d. A real Career catch with real keys: one write, fare and fine together ===== */
  {
    const save = JSON.stringify({ v: 1, rev: 3, cash: 2000, vehicles: { car: {}, mpv: {} }, routes: { h1a: t(1, 5), h1b: t(1, 3), x12: t(1, 1), h2a: t(1, 0) }, sel: { route: 'h2a', vehicle: 'car' } });
    let done = null;
    for (const seed of [3, 286, 131]) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await open(ctx, 'p4-real-catch-' + seed, '?career=1&seed=' + seed, { [KEY]: save });
      await page.click('#btnOverload'); await sleep(60); await page.click('#btnRoadside'); await sleep(60);
      const before = await spy(page);
      await page.click('#btnDrive');
      await waitFor(page, (x) => x.mode === 'running', 5000, 'real catch start');
      const out = await drive(page, { ms: 90000, mode: 'play', steer: keySteer(page) });
      const end = await waitFor(page, (x) => x.mode === 'gameover' && (x.screen === 'receipt' || x.screen === 'over'), 8000, 'real catch end');
      const after = await spy(page);
      const sv = JSON.parse(after.raw);
      if (end.endReason === 'clamped') {
        const fine = sv.kanjo.last.fine, fare = end.score;
        done = { seed, end, sv, fine, fare, before, after, rows: await page.evaluate(() => Array.from(document.querySelectorAll('#rcptList li')).length) };
        await shot(page, 'p4-real-catch-receipt');
        await ctx.close();
        break;
      }
      done = { seed, end: end.endReason, sets: after.sets, dist: out.s && out.s.dist };
      await ctx.close();
    }
    const ok = done && done.sv && done.sv.kanjo.last && !done.before.sets[KEY] && done.after.sets[KEY] === 1 &&
      done.sv.cash === Math.max(0, 2000 + done.fare - done.fine) && done.fine === 4435 + 3625 && done.sv.kanjo.last.offences.join() === 'overload,offstage' &&
      done.sv.routes.h2a.trips === 0 && done.sv.routes.h2a.runs === 1 && done.sv.kanjo.caught === 1 && done.sv.vehicles.car.impound === 0 && done.rows === 2 && done.end.screen === 'receipt';
    check(G, 'a real Career trip with real keys, overloading and roadside pickups on the town circuit in the taxi: clamped at a checkpoint, one write with the fare banked and the listed fine (KSh 8,060) charged, wallet floored at 0 if short, no trip credit, receipt shown',
      !!ok, done && (done.sv ? { seed: done.seed, cash: done.sv.cash, fare: done.fare, fine: done.fine, sets: done.after.sets, last: done.sv.kanjo.last } : done));
  }

  /* ===== 11e. The boom in Career, and the village loop ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await open(ctx, 'p4-boom', '?career=1&trip=h2a&vehicle=car&seed=3');
    await waitFor(page, (s) => s.mode === 'running', 5000, 'boom run');
    const out = await drive(page, { ms: 60000, mode: 'seek', want: new Set(['askari']), steer: keySteer(page), onTick: (s, evs) => evs.some((e) => e.type === 'hit' && e.kind === 'askari') ? 'stop' : undefined });
    const hit = out.evs.find((e) => e.type === 'hit' && e.kind === 'askari');
    check(G, 'Career with real keys: driving into the kanjo boom is a collision that costs a heart and charges no fine (event fine 0)', !!hit && hit.fine === 0 && hit.health < 3, hit);
    await ctx.close();
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const p2 = await open(ctx2, 'p4-village', '?career=1&seed=2');
    const line = await txt(p2, '#rcLine');
    const riskHidden = !(await visible(p2, '#rcRisk'));
    await p2.click('#tabMap'); await sleep(80);
    await p2.click('[data-route="h1b"]'); await sleep(80);
    const pirateOnLocked = await visible(p2, '#btnPirate');
    await p2.click('#tabBase'); await sleep(80);
    await p2.click('[data-vehicle="car"]'); await sleep(80);
    check(G, 'the village loop offers no risk: "No kanjo." on the card, no toggles or risk row, no unlicensed start for a route whose trips are not done, and no Compliant badge in its trips',
      /No kanjo\./.test(line) && riskHidden && !pirateOnLocked && !(await p2.$('#btnUseRisk')), { line, riskHidden, pirateOnLocked });
    await p2.click('#tabTrip'); await sleep(60);
    await p2.click('#btnDrive');
    await waitFor(p2, (s) => s.mode === 'running', 5000, 'village run');
    await sleep(400);
    const vb = await p2.evaluate(() => document.getElementById('kBadge').hidden);
    check(G, 'on a village loop trip the HUD shows no kanjo badge and the run config has no checkpoints', vb && (await snap(p2)).loadout.config.weights.askari === 0);
    await ctx2.close();
  }

  /* ===== 11e. Phase 4 follow-up (Ian, 11 November 2026): "Taxi" on screen, and the minibus and bus never on sale ===== */
  {
    /* hub 3 reached with KSh 2,000,000: if the minibus or bus leaked into the strip they would show here */
    const RICH3 = JSON.stringify({ v: 1, rev: 9, cash: 2000000, vehicles: { car: {}, mpv: {}, van: {} },
      routes: { h1a: t(1, 5), h1b: t(1, 3), x12: t(1, 1), h2a: t(1, 3), h2b: t(1, 3), x23: t(1, 1), h3a: t(1, 3) }, sel: { route: 'h3a', vehicle: 'car' } });
    for (const [w, hh, touch] of [[1280, 720, false], [390, 844, true]]) {
      const tag = w + 'x' + hh;
      const ctx = await browser.newContext({ viewport: { width: w, height: hh }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
      const page = await open(ctx, 'p4add-taxi-' + tag, '?career=1', { [KEY]: RICH3 });
      const veh = await txt(page, '#rcVehicle');
      const tf = await fontAudit(page);
      const tc = await page.evaluate(CLIP, ['depot', '.tab, .route, .rsel, .actions button']);
      check(G, tag + ' Trip tab: the rank-2 vehicle is shown as "Taxi" ("Taxi, horn nitro" on the card); nothing clipped, text at least 14 px',
        /^Taxi, horn nitro/.test(veh || '') && tf.bad.length === 0 && tc.bad.length === 0 && !tc.scrolls, { veh, font: tf.bad, tc });
      await shot(page, 'p4add-' + tag + '-trip-taxi');
      await page.click('#tabBase'); await sleep(100); await page.click('[data-vehicle="car"]'); await sleep(150);
      const base = await page.evaluate(() => ({ tiles: Array.from(document.querySelectorAll('#strip .tile')).map((x) => x.getAttribute('data-vehicle') + ':' + x.textContent.trim()),
        big: document.querySelectorAll('[data-vehicle="minibus"], [data-vehicle="bus"]').length, pv: document.getElementById('pvName').textContent.trim() }));
      const bc = await page.evaluate(CLIP, ['depot', '.tab, .tile, .pvn, .pvs div, .pva button, .pva p']);
      const bf = await fontAudit(page);
      check(G, tag + ' Base: four tiles only (tuk tuk, Taxi, MPV, van), the taxi tile and preview say "Taxi", no minibus or bus tile even with KSh 2,000,000 and hub 3 reached; nothing clipped, text at least 14 px',
        base.tiles.length === 4 && /^car:Taxi/.test(base.tiles[1]) && /^Taxi/.test(base.pv) && base.big === 0 && !base.tiles.some((x) => /minibus|bus\b/i.test(x)) &&
        bc.bad.length === 0 && !bc.scrolls && bf.bad.length === 0, { base, bc, font: bf.bad });
      await shot(page, 'p4add-' + tag + '-base-taxi');
      /* every Depot tab: no "Shared car" anywhere a player can read */
      const seen = [];
      for (const tb of ['#tabTrip', '#tabMap', '#tabBase', '#tabPermits']) { await page.click(tb); await sleep(80); seen.push(await page.evaluate(() => document.body.innerText)); }
      check(G, tag + ' no "Shared car" in the visible text of the Trip, Map, Base and Permits tabs', !seen.some((x) => /shared[ -]?car/i.test(x)) && seen.some((x) => /Taxi/.test(x)));
      await ctx.close();
    }
    /* the preview flag refuses a class that is not in this build, and a taxi trip is described as a taxi */
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const results = [];
    for (const q of ['?career=1&trip=h3a&vehicle=minibus&autopilot=1', '?career=1&trip=h3b&vehicle=bus&autopilot=1', '?career=base&preview=minibus']) {
      const pg = await open(ctx, 'p4add-flag', q);
      await sleep(300);
      const sn = await snap(pg);
      results.push({ q, mode: sn.mode, career: sn.career && sn.career.vehicle, preview: await pg.evaluate(() => { const e = document.getElementById('pvName'); return e ? e.textContent.trim() : ''; }) });
      await pg.close();
    }
    check(G, 'the minibus and bus cannot be started or previewed through the query flags (?trip=h3a&vehicle=minibus, ?trip=h3b&vehicle=bus, ?career=base&preview=minibus): no trip runs and the preview stays on a real class',
      results.every((r) => r.mode !== 'running' && !r.career && !/minibus|bus\b/i.test(r.preview)), results);
    const pt = await open(ctx, 'p4add-taxi-trip', '?career=1&trip=h1a&vehicle=car&seed=2&autopilot=1');
    await waitFor(pt, (s) => s.mode === 'running', 5000, 'taxi preview trip');
    await sleep(600);
    const st = await snap(pt);
    check(G, 'a taxi trip (preview, h1a) is described as a taxi in the canvas label, with the id still "car" in the run state', /a taxi on/.test(st.canvasLabel || '') && st.career.vehicle === 'car', { label: st.canvasLabel, v: st.career && st.career.vehicle });
    await shot(pt, 'p4add-1280x720-taxi-run');
    await ctx.close();
  }
}

module.exports = { run };
