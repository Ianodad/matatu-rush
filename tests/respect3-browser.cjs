/* Matatu Rush: revision 8.4 Respect gating, phase R3 browser checks (Playwright, file:// only). Called by
   tests/run-tests.cjs as section 18. Covers the Depot locked-card wording of spec 7.3 (part/kit/overlap and
   route/vehicle rows, with the band tag in the reason), the tier tag beside the part/route/vehicle name in the detail
   panel, the Crew tab Play row and ladder (spec 7.4), the test-mode gate bypass with the "Legend ya Mtaa (test)" tag
   (AC-15, spec 11), all at 320x568, 360x640, 844x390 and 390x844 with 14 px minimum text. Screenshots go to out/respect3/. */
'use strict';
const fs = require('fs');
const path = require('path');

const KEY = 'matatuRush.save';
const PREFIX = 'matatuRush.testmode.';
const SIZES = [[320, 568], [360, 640], [844, 390], [390, 844]];

/* text-size, dash and tag audit, kept small so it reads on the slowest sizes */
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
  return { min, bad, dash };
};

async function run(browser, h) {
  const { check, watch, waitFor, fontsReady, sleep, URL, OUT } = h;
  const SH = path.join(OUT, 'respect3');
  fs.mkdirSync(SH, { recursive: true });
  const shot = (page, name) => page.screenshot({ path: path.join(SH, name + '.png') });
  const G = 'respect-R3-ui';
  const t = (lic, trips) => ({ lic, trips, runs: trips, best: 0 });

  /* a mid-Career save at 49 Respect on a Taxi (tuk + car owned, h1a licensed, dent 21): one point under Manamba 50.
     Horn charger tier 1 is owned so tier 2 is what we check against. Cash plenty, Headlights owned. */
  const SAVE_49 = JSON.stringify({ v: 1, rev: 3, cash: 20000, sel: { route: 'h1a', vehicle: 'car' },
    vehicles: { tuk: { dist: 20000, trips: 2 }, car: { dist: 20000, trips: 2, up: { horn: 1 } } },
    routes: { h1a: t(1, 9) },
    respect: { dent: 21, play: 0, carried: 0, by: { trip: 0, loads: 0, hoot: 0, boost: 0, cleared: 0, dodge: 0, chain: 0 } },
    stats: { trips: 4, horns: 2, boosts: 1, cleared: 1, pulloffs: 0 },
    flags: { firstRain: 1, headlights: 1, rev84: 1 } });
  /* a save at Dere (150) so part cards are unlocked for the tier tag check */
  const SAVE_HI = JSON.stringify({ v: 1, rev: 3, cash: 20000, sel: { route: 'h1a', vehicle: 'car' },
    vehicles: { tuk: { dist: 20000, trips: 2 }, car: { dist: 20000, trips: 2, up: { horn: 1 }, looks: ['sndS'] } },
    routes: { h1a: t(1, 9), x12: t(1, 1), x23: t(1, 1) },
    respect: { dent: 0, play: 97, carried: 0, by: { trip: 10, loads: 30, hoot: 20, boost: 10, cleared: 10, dodge: 10, chain: 7 } },
    stats: { trips: 16, horns: 20, boosts: 8, cleared: 12, pulloffs: 3 },
    flags: { firstRain: 1, headlights: 1, rev84: 1 } });

  async function open(ctx, label, query, save) {
    const page = await ctx.newPage(); watch(page, label);
    await page.goto(URL);
    await page.waitForFunction(() => !!window.MatatuRush);
    await page.evaluate(([k, sv]) => { localStorage.clear(); if (sv) localStorage.setItem(k, sv); }, [KEY, save === undefined ? SAVE_49 : save]);
    await page.goto(URL + (query || ''));
    await page.waitForFunction(() => !!window.MatatuRush);
    await fontsReady(page);
    await sleep(200);
    return page;
  }

  /* ===== 18a. Part card locked by Respect at every size: the Depot detail panel shows the R3 spec 7.3 wording. ===== */
  for (const [w, hh] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: hh } });
    const page = await open(ctx, 'r3-part-lock-' + w + 'x' + hh, '?career=parts&part=p%3Ahorn');
    /* set part preview to car's horn (tier 2 needs Manamba 50; meter reads 49) */
    await page.waitForSelector('#partReason', { timeout: 6000 });
    const reason = (await page.textContent('#partReason')).trim();
    const a = await page.evaluate(UI_AUDIT);
    check(G, '18a Part Respect lock reads "Locked: Needs Manamba (Respect 50). You have 49, 1 to go." at ' + w + 'x' + hh + ', 14 px minimum text, no typographic dashes',
      /^Locked: Needs Manamba \(Respect 50\)\. You have 49, 1 to go\.$/.test(reason) && a.bad.length === 0 && !a.dash,
      { reason, bad: a.bad, min: a.min });
    await shot(page, '18a-part-lock-' + w + 'x' + hh);
    await ctx.close();
  }

  /* ===== 18b. Route card locked by Respect reads the route/vehicle wording with the band tag ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    /* save with h1a done x 3 so h1b is unlocked by trips, but Respect still short: 49 < 50 */
    const SAVE = JSON.stringify(Object.assign(JSON.parse(SAVE_49), { routes: { h1a: t(1, 3) } }));
    const page = await open(ctx, 'r3-route-lock', '?career=map', SAVE);
    /* pick h1b on the map */
    await page.waitForSelector('button[data-route="h1b"]', { timeout: 6000 });
    await page.click('button[data-route="h1b"]');
    await page.waitForSelector('#mapReason', { timeout: 6000 });
    const reason = (await page.textContent('#mapReason')).trim();
    check(G, '18b Route Respect lock reads "Locked: Needs Respect 50 (Manamba band). You have 49 toward it, 1 to go." (the badge still says "Needs respect 50", lower case)',
      /^Locked: Needs Respect 50 \(Manamba band\)\. You have 49 toward it, 1 to go\.$/.test(reason), { reason });
    await shot(page, '18b-route-lock');
    await ctx.close();
  }

  /* ===== 18c. Tier tags on unlocked cards: the part detail panel shows a .tiertag span with the band name ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await open(ctx, 'r3-tiertag', '?career=parts&part=p%3Ahorn', SAVE_HI);
    await page.waitForSelector('#partDetail .mdh', { timeout: 6000 });
    const tagText = await page.$eval('#partDetail .mdh .tiertag', (el) => el.textContent.trim()).catch(() => null);
    const headText = await page.textContent('#partDetail .mdh');
    /* revision 8.4 R4 fix: horn is H1 (spec 5.3) so tier 2 sits at Manamba 50 (tier-step rule),
       not Dere 150; the R3 expectation "Dere" was a test bug that only showed up now because the
       R3 browser suite stalled before this check ran. The implementation (progress.js partCard)
       sets rank from D.partGate(pid, next); for horn tier=1 owned, next=2, gate=50, rank=Manamba.
       The tier tag is forward-looking (what you earn toward), matching the locked-card reason wording. */
    check(G, '18c Part detail panel shows a .tiertag span with the next-tier band ("Manamba" for horn with tier 1 owned; horn is H1 so tier 2 sits at Manamba 50); the header text is "Horn charger" plus the tier tag',
      tagText === 'Manamba' && /Horn charger/.test(headText), { tagText, headText });
    /* switch to the Map and check the route detail tier tag too */
    await page.click('#tabMap');
    await page.waitForSelector('#mapDetail .mdh', { timeout: 6000 });
    await page.click('button[data-route="h1b"]');
    await sleep(100);
    const routeTag = await page.$eval('#mapDetail .mdh .tiertag', (el) => el.textContent.trim()).catch(() => null);
    check(G, '18c Map route detail shows a .tiertag span with the band for the route gate (h1b band is Manamba)',
      routeTag === 'Manamba', { routeTag });
    /* and the Base vehicle preview panel */
    await page.click('#tabBase');
    await page.waitForSelector('#pvName', { timeout: 6000 });
    await page.click('button[data-vehicle="van"]');
    await sleep(100);
    const vehTag = await page.$eval('#pvName .tiertag', (el) => el.textContent.trim()).catch(() => null);
    check(G, '18c Base vehicle preview shows a .tiertag span with the band for the vehicle gate (van band is Dere)',
      vehTag === 'Dere', { vehTag });
    await shot(page, '18c-tiertags');
    await ctx.close();
  }

  /* ===== 18d. Crew tab Play row, ladder and caps note at every size ===== */
  for (const [w, hh] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: hh } });
    const page = await open(ctx, 'r3-crew-' + w + 'x' + hh, '?career=crew', SAVE_HI);
    await page.waitForSelector('#rsPlay', { timeout: 6000 });
    const audit = await page.evaluate(() => {
      const q = (id) => document.getElementById(id);
      const v = (el) => el && !el.hidden && el.offsetParent !== null;
      const txt = (el) => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
      const playKids = q('rsPlay') ? Array.from(q('rsPlay').querySelectorAll('div')).map((d) => txt(d)) : [];
      const ladderKids = q('rsLadder') ? Array.from(q('rsLadder').querySelectorAll('li')).map((li) => txt(li)) : [];
      const lifeKids = q('rsLife') ? Array.from(q('rsLife').querySelectorAll('div')).map((d) => txt(d)) : [];
      return { playVis: v(q('rsPlay')), playKids: playKids,
        capsVis: v(q('rsCaps')), capsText: txt(q('rsCaps')),
        ladderVis: v(q('rsLadder')), ladderKids: ladderKids,
        lifeVis: v(q('rsLife')), lifeKids: lifeKids,
        rankText: txt(q('rsRank')) };
    });
    /* the Play row carries each spec 7.4 sub-row and the "since this update" lifetime counters are shown */
    const hasRows = audit.playVis && audit.playKids.some((s) => /^Trips/.test(s)) && audit.playKids.some((s) => /^Loads/.test(s)) &&
      audit.playKids.some((s) => /^Hoots/.test(s)) && audit.playKids.some((s) => /^Boosts/.test(s)) &&
      audit.playKids.some((s) => /^Cleared/.test(s)) && audit.playKids.some((s) => /^Dodges/.test(s)) &&
      audit.playKids.some((s) => /^Full chains/.test(s));
    const hasLadder = audit.ladderVis && audit.ladderKids.length === 8 && /Mgeni/.test(audit.ladderKids[0]) && /Legend ya Mtaa/.test(audit.ladderKids[7]) &&
      audit.ladderKids.some((s) => /Opens:/.test(s));
    const hasCaps = audit.capsVis && /Up to 3 Respect per road section each trip\. Spamming earns nothing\./.test(audit.capsText);
    const hasLife = audit.lifeVis && audit.lifeKids.length === 4;
    const ui = await page.evaluate(UI_AUDIT);
    check(G, '18d Crew tab at ' + w + 'x' + hh + ': the Play row carries Trips, Loads, Hoots, Boosts, Cleared, Dodges, Full chains; the 8-tier ladder shows gloss and "Opens:" rows; the caps note reads "Up to 3 Respect per road section each trip. Spamming earns nothing."; the lifetime counters (since this update) are shown; 14 px minimum text, no typographic dashes',
      hasRows && hasLadder && hasCaps && hasLife && ui.bad.length === 0 && !ui.dash,
      { playKids: audit.playKids.slice(0, 4), ladderKids: audit.ladderKids.slice(0, 2), capsText: audit.capsText, bad: ui.bad.slice(0, 2), min: ui.min });
    await shot(page, '18d-crew-' + w + 'x' + hh);
    await ctx.close();
  }

  /* ===== 18e. TEST MODE: every Respect gate passes, the meter reads "Legend ya Mtaa (test)" with the TEST MODE tag ===== */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage(); watch(page, 'r3-testmode');
    await page.goto(URL + '?testmode=1&career=crew');
    await page.waitForFunction(() => !!window.MatatuRush);
    await fontsReady(page);
    await sleep(400);
    const audit = await page.evaluate(() => {
      const q = (id) => document.getElementById(id);
      const txt = (el) => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
      const total = txt(q('rsTotal'));
      const rank = txt(q('rsRank'));
      const tag = q('testModeTag') ? q('testModeTag').textContent.trim() : '';
      return { total: total, rank: rank, tag: tag, totalNum: parseInt(total, 10) };
    });
    check(G, '18e TEST MODE: the Crew tab reads "Legend ya Mtaa (test)" for the rank, total at least 1800, the TEST MODE tag visible',
      /Legend ya Mtaa \(test\)/.test(audit.rank) && audit.totalNum >= 1800 && audit.tag === 'TEST MODE',
      { rank: audit.rank, total: audit.total, tag: audit.tag });
    /* and no part, kit, vehicle or route card in the Depot is Respect-locked in test mode */
    await page.click('#tabBase');
    await page.waitForSelector('#pvName', { timeout: 6000 });
    await page.click('button[data-vehicle="van"]');
    await sleep(100);
    const vehAct = await page.textContent('#pvAction');
    check(G, '18e TEST MODE: the van card in Base is not Respect-locked ("available" or "Owned", never "Needs Respect ...")',
      !/Needs Respect/.test(vehAct), { vehAct });
    await shot(page, '18e-testmode');
    await ctx.close();
  }

  /* ===== 18f. Short on both Respect and cash: the Depot shows "KSh N short" as a second line (no price-tail dupe) ===== */
  {
    /* same tuk+car save, but drop the cash to 100 so the van-level horn charger tier 2 purchase is also cash-short */
    const SAVE = JSON.stringify(Object.assign(JSON.parse(SAVE_49), { cash: 100 }));
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await open(ctx, 'r3-both-short', '?career=parts&part=p%3Ahorn', SAVE);
    await page.waitForSelector('#partReason', { timeout: 6000 });
    const reason = (await page.textContent('#partReason')).trim();
    check(G, '18f Locked by Respect AND cash: the reason still names the Respect gate and the "KSh N short" second line is appended (no "Price KSh" tail, which R2 used to add)',
      /^Locked: Needs Manamba \(Respect 50\)\. You have 49, 1 to go\. KSh \d+ short$/.test(reason) && !/Price KSh/.test(reason),
      { reason });
    await shot(page, '18f-both-short');
    await ctx.close();
  }
}

module.exports = { run };
