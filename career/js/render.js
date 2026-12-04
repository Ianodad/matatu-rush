/* Matatu Rush: canvas renderer, particles and screen effects. Visual only: uses Math.random
   freely, never touches the gameplay rng. */
(function () {
  'use strict';
  var MR = window.MR, Art = MR.Art, hash = MR.hash;
  var R = MR.Render = {};

  var cv, ctx, W = 0, H = 0, dpr = 1, u = 80, roadX = 0, roadW = 0, py = 0;
  var sprites = null, vignette = null, asphalt = null, asphaltPat = null;
  var t = 0, idle = 0;
  var parts = [], texts = [], rain = [], banner = null, slot = null, lastPx = 1.5;
  /* playtest fixes 1 to 3 (fix 1): a priority banner (the narrowing warning) holds its spot; other banners wait in bq and
     show, in order, when it ends. keepLeft is the small KEEP LEFT reminder (main.js sets it every frame from the sim
     state). bClock is the renderer's own clock for the queue. */
  var bq = [], bqStats = { queued: 0, shown: 0, dropped: 0, merged: 0 }, bClock = 0, keepLeft = false, keepBox = null;
  /* the combo chip (a DOM element over the canvas): main.js hands in a function that returns its rect while it shows; the
     last rect seen is kept for the trip, so a banner never sits under the chip and does not jump when it reappears */
  var avoidFn = null, avoid = null;
  R.setAvoid = function (fn) { avoidFn = fn; };
  var trauma = 0, flashHit = 0, flashPick = 0, punch = null, hudBottom = 96;
  var motion = MR.reducedMotion ? 0.2 : 1;
  /* Career trip state. Null in Classic, the title and the Depot: every new path below is gated on it. */
  var trip = null, day = false, dust = [], fdt = 0, cd = 0;
  /* phase 8 (revision 8.1): the lane count of the road being drawn. 4 in Classic, on the title and on every town and
     trunk trip; 3 on a rural Career trip (the lane table of the trip). The lane width u never changes with it. */
  var NLN = 4;
  var murram = null, murramPat = null, grass = null, grassPat = null, tarmacD = null, tarmacDPat = null, vignetteDay = null;
  /* phase 5: the night layer (darkness with the headlight pool cut out), drawn under the road objects */
  var nightCv = null, nightCtx = null, poolCv = null, poolCtx = null, beam = null;

  /* easing: overshoot for "pop", quartic out for "settle" */
  function outBack(k) { var m = k - 1; return 1 + 2.70158 * m * m * m + 1.70158 * m * m; }
  function outQuart(k) { var m = 1 - k; return 1 - m * m * m * m; }

  var SIGNS = ['KINYOZI', 'HOTELI', 'CHIPS MWITU', 'NYAMA CHOMA', 'DUKA', 'SIMU', 'CHAI MOTO', 'SALON', 'MALI MALI',
    'MUTURA', 'SMOKIE PASUA', 'CYBER', 'FUNDI', 'MITUMBA', 'MANDAZI', 'MAZIWA'];
  var NEON = ['#ff2d95', '#21e6ff', '#ffe14a', '#b6ff3c', '#ff8a1f', '#a06bff'];
  var ROOFS = ['#241b3c', '#1b2542', '#2b1e31', '#15293b', '#2a2336', '#1d2030'];
  var DROOFS = ['#c8b79c', '#b7c3c9', '#d9c5a8', '#a8553f', '#5b86a8', '#c9cdc9'];
  var DPAINT = ['#d9362b', '#1f6fb5', '#e8b81a', '#2e8b4a', '#e07a1a', '#7a3fa0'];

  R.init = function (canvas) { cv = canvas; ctx = cv.getContext('2d'); };

  R.resize = function (bottomInset) {
    W = Math.max(200, window.innerWidth); H = Math.max(200, window.innerHeight);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    /* W / 7.6 keeps a strip of shops on both sides of the road in portrait (the road never eats
       the whole width); H / 8.6 is the limit on wide screens. */
    u = Math.min(W / 7.6, H / 8.6);
    roadW = NLN * u; roadX = (W - roadW) / 2;
    /* on tall screens the matatu rides a little higher, so nothing spawns inside the view */
    py = Math.min(H - (bottomInset || 0) - u * 1.0, 12.7 * u);
    sprites = Art.buildSprites(u * dpr);
    beam = buildBeam(u * dpr);

    vignette = Art.mk(Math.ceil(W / 4), Math.ceil(H / 4));
    var vc = vignette.getContext('2d');
    var g = vc.createRadialGradient(vignette.width / 2, vignette.height * 0.55, Math.min(vignette.width, vignette.height) * 0.3,
      vignette.width / 2, vignette.height / 2, Math.max(vignette.width, vignette.height) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(2,2,10,0.78)');
    vc.fillStyle = g; vc.fillRect(0, 0, vignette.width, vignette.height);
    vignetteDay = Art.mk(vignette.width, vignette.height);
    var dc = vignetteDay.getContext('2d');
    g = dc.createRadialGradient(vignette.width / 2, vignette.height * 0.55, Math.min(vignette.width, vignette.height) * 0.35,
      vignette.width / 2, vignette.height / 2, Math.max(vignette.width, vignette.height) * 0.75);
    g.addColorStop(0, 'rgba(40,24,8,0)'); g.addColorStop(1, 'rgba(40,24,8,0.3)');
    dc.fillStyle = g; dc.fillRect(0, 0, vignette.width, vignette.height);

    if (!asphalt) {
      asphalt = Art.mk(256, 256);
      var ac = asphalt.getContext('2d'), rng = MR.mulberry32(99);
      for (var i = 0; i < 1500; i++) {
        var b = rng();
        ac.fillStyle = b < 0.5 ? 'rgba(0,0,0,' + (0.1 + rng() * 0.25) + ')' : 'rgba(170,190,255,' + (0.02 + rng() * 0.07) + ')';
        ac.fillRect(rng() * 256, rng() * 256, 1 + rng() * 2, 1 + rng() * 3);
      }
      for (i = 0; i < 26; i++) {
        ac.fillStyle = 'rgba(150,180,255,' + (0.02 + rng() * 0.035) + ')';
        ac.fillRect(rng() * 256, rng() * 256, 2 + rng() * 3, 30 + rng() * 80);
      }
    }
    asphaltPat = ctx.createPattern(asphalt, 'repeat');
    buildTripAssets();

    rain = [];
    var n = Math.min(170, Math.round(W * H / 8000));
    for (var k = 0; k < n; k++) rain.push({ x: Math.random() * W, y: Math.random() * H, l: 8 + Math.random() * 14, v: 700 + Math.random() * 500 });
  };

  R.setHudBottom = function (px) { if (px > 0) hudBottom = px; };

  /* Where the announcement banner goes. Wide screens: the left kerb-side gutter, clear of the
     road. Narrow screens: a compact strip tucked directly under the HUD. Never mid-road. */
  function bannerSpot(demo) {
    var gutter = roadX >= 3 * u;
    if (gutter) {
      var gs = MR.clamp(0.5 * u, 18, 40);
      return { zone: 'gutter', cx: (roadX - 0.25 * u) / 2, cy: H * 0.42, size: gs, sub: Math.max(14, gs * 0.56), maxW: roadX - 0.25 * u - 24 };
    }
    /* narrow: one compact line, no wider than the road, so it clears the combo chip and buttons */
    var s = MR.clamp(0.34 * u, 15, 26);
    return { zone: 'hud', cx: W / 2, cy: hudBottom + s / 2, size: s, sub: 14, maxW: roadW - 8 };
  }

  R.layout = function () {
    var b = null;
    if (banner && banner.box) b = { text: banner.s, zone: banner.box.zone, x: Math.round(banner.box.x), y: Math.round(banner.box.y), w: Math.round(banner.box.w), h: Math.round(banner.box.h),
      /* fixes 1 to 3, additive: the sub line, priority, the plate (phones), its colours and text sizes, the time shown */
      sub: banner.sub, prio: banner.prio, plate: !!banner.box.plate, lines: banner.box.lines || 1, titlePx: banner.box.titlePx || 0, subPx: banner.box.subPx || 0,
      bg: banner.box.bg || null, fg: banner.color, life: Math.round(banner.life * 1000) / 1000, max: banner.max };
    var fl = [], i, q;
    for (i = 0; i < texts.length; i++) { q = texts[i]; if (q.box) fl.push({ text: q.s, x: r1(q.box.x), y: r1(q.box.y), w: r1(q.box.w), h: r1(q.box.h) }); }
    var sl = (slot && slot.box) ? { text: slot.s, x: r1(slot.box.x), y: r1(slot.box.y), w: r1(slot.box.w), h: r1(slot.box.h) } : null;
    var strip = Math.max(0, roadX - 1.1 * u);
    return { w: W, h: H, unit: Math.round(u * 100) / 100, roadX: Math.round(roadX), roadW: Math.round(roadW), playerY: Math.round(py), dpr: dpr,
      hudBottom: Math.round(hudBottom), banner: b,
      bannerQueue: { waiting: bq.map(function (q) { return q.s; }), queued: bqStats.queued, shown: bqStats.shown, dropped: bqStats.dropped, merged: bqStats.merged },
      keepLeft: keepLeft && keepBox ? JSON.parse(JSON.stringify(keepBox)) : null, shake: Math.round(trauma * 1000) / 1000, particles: parts.length,
      /* live floating popups (drawn rect: float offset, pop scale, outline and stagger included) */
      floats: fl,
      /* dedicated horn status slot in the right road-side gutter, never on the road */
      slot: sl,
      road: { x: r1(roadX), y: 0, w: r1(roadW), h: H },
      rightLane: { x: r1(roadX + (NLN - 1) * u), y: 0, w: r1(u), h: H },
      /* phase 8, additive: the lane count of the drawn road and what the last frame drew of each pinch in view */
      lanes: NLN, pinches: JSON.parse(JSON.stringify(pinchSeen)),
      /* phase 9, additive: what the last frame drew of the overlap strip (lane O, centre line, oncoming traffic, the arrow,
         the pocket), the camera pan in px, the strip's x, and the duration bar under the vehicle */
      overlap: ovSeen ? JSON.parse(JSON.stringify(ovSeen)) : null, bar: barSeen ? JSON.parse(JSON.stringify(barSeen)) : null,
      laneO: ovSeen ? { x: r1(roadX + roadW - ovPan * 0.5 * u), w: r1((0.3 + 1.7 * ovOpen) * u), centre: r1(roadX + roadW - ovPan * 0.5 * u) } : null,
      player: { x: r1(laneX(lastPx) - 0.45 * u), y: r1(py - 0.875 * u), w: r1(0.9 * u), h: r1(1.75 * u) },
      /* visible shop strips beyond the pavement, left and right */
      shopStrip: r1(strip), shopsDrawn: roadX / u > 0.8,
      shops: [{ x: 0, y: 0, w: r1(strip), h: H }, { x: r1(W - strip), y: 0, w: r1(strip), h: H }] };
  };

  function r1(v) { return Math.round(v * 10) / 10; }
  function laneX(lx) { return roadX + (lx + 0.5) * u; }
  function sy(d) { return py - d * u; }
  R.laneX = laneX; R.sy = sy;

  /* ---------- fx api ---------- */
  /* Trauma model: events ADD trauma (0..1), it decays linearly, the offset uses trauma squared. */
  R.shake = function (m) { trauma = Math.min(1, trauma + m); };
  /* Squash and stretch on the matatu sprite only (visual, hitbox untouched). amt > 0 squashes wide. */
  R.punch = function (amt) { if (!MR.reducedMotion) punch = { a: amt, life: 0, max: 0.22 }; };
  /* One or two frame white "hero" flash at a contact point. Skipped for reduced motion. */
  R.impact = function (lx, d) {
    if (MR.reducedMotion) return;
    parts.push({ x: laneX(lx), y: sy(d), vx: 0, vy: 0, life: 0, max: 0.05, size: u * 0.42, color: '#ffffff', type: 'hero', grav: 0 });
  };
  R.flash = function (kind) { if (kind === 'hit') flashHit = 1; else flashPick = 1; };
  R.burst = function (lx, d, color, n, speed, type) {
    var x = laneX(lx), y = sy(d);
    for (var i = 0; i < n && parts.length < 420; i++) {
      var a = Math.random() * Math.PI * 2, v = speed * u * (0.3 + Math.random() * 0.9);
      parts.push({
        x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (type === 'coin' ? u * 2.2 : 0),
        life: 0, max: 0.35 + Math.random() * 0.5, size: (type === 'coin' ? 0.07 : 0.035 + Math.random() * 0.04) * u,
        color: color, type: type || 'spark', grav: type === 'coin' ? u * 9 : (type === 'smoke' ? -u * 0.6 : u * 2)
      });
    }
  };
  R.ring = function (lx, d, color) {
    parts.push({ x: laneX(lx), y: sy(d), vx: 0, vy: 0, life: 0, max: 0.45, size: u * 0.3, color: color, type: 'ring', grav: 0 });
  };
  R.text = function (str, lx, d, color, sizeU) {
    /* never below 14 px, whatever the lane unit */
    texts.push({ s: str, x: laneX(lx), y: sy(d), color: color || '#fff', size: Math.max(14, (sizeU || 0.34) * u), life: 0, max: 1.1, lift: 0, box: null });
    if (texts.length > 14) texts.shift();
  };
  /* opt (fixes 1 to 3): prio holds the spot for hold seconds and nothing replaces it while it is up, not even force: every
     other banner waits in the queue and is shown in turn after it. A repeat of a waiting banner is merged into it. News
     banners (anything not deco) are never dropped, however many wait. deco marks a cheer whose news is already on the HUD
     (a combo cheer, TWENDE or HOOT): if it has waited 2.5 s it is dropped (counted), and past BQ_SOFT waiting banners the
     oldest deco cheer makes room (counted). force (the trip end) replaces any other banner at once, and while a prio
     banner holds it goes to the front of the queue. plate draws a two-line dark plate on narrow screens. */
  var BQ_SOFT = 8;
  R.banner = function (str, color, sub, opt) {
    opt = opt || {};
    var b = { s: str, sub: sub || '', color: color || '#ffe14a', life: 0, max: opt.hold || 1.25, box: null, prio: !!opt.prio, plate: !!opt.plate, deco: !!opt.deco, at: bClock };
    if (banner && banner.prio && !b.prio) {
      for (var i = 0; i < bq.length; i++) if (bq[i].s === b.s && bq[i].sub === b.sub) {
        bq[i].at = b.at; bqStats.merged++;
        if (opt.force && i > 0) bq.unshift(bq.splice(i, 1)[0]);
        return;
      }
      if (opt.force) bq.unshift(b); else bq.push(b);
      bqStats.queued++;
      if (bq.length > BQ_SOFT) for (var k = 0; k < bq.length; k++) if (bq[k].deco) { bq.splice(k, 1); bqStats.dropped++; break; }
      return;
    }
    /* a priority banner that replaces one still on screen puts it back in line for the rest of its time */
    if (b.prio && banner && !banner.prio && banner.max - banner.life > 0.4) { bq.unshift({ s: banner.s, sub: banner.sub, color: banner.color, life: 0, max: Math.max(0.8, banner.max - banner.life), box: null, prio: false, plate: false, deco: banner.deco, at: bClock }); bqStats.queued++; }
    banner = b;
  };
  function nextBanner() {
    banner = null;
    while (bq.length) {
      var q = bq.shift();
      if (q.deco && bClock - q.at > 2.5) { bqStats.dropped++; continue; }
      q.life = 0; banner = q; bqStats.shown++; return;
    }
  }
  R.keepLeft = function (on) { keepLeft = !!on; if (!keepLeft) keepBox = null; };
  /* the horn status slot loses a line that is no longer true (HORN READY! once the horn has fired) */
  R.clearStatus = function (str) { if (slot && (!str || slot.s === str)) slot = null; };
  /* Horn status ("HORN READY!", "HORN CHARGING") has its own slot in the right gutter, away from
     the matatu and out of the floating pickup stack. */
  R.status = function (str, color) { slot = { s: str, color: color || '#ffe14a', life: 0, max: 1.5, box: null }; };
  R.clearFx = function () { parts.length = 0; texts.length = 0; banner = null; slot = null; trauma = 0; flashHit = 0; flashPick = 0; punch = null; bq.length = 0; keepLeft = false; keepBox = null; avoid = null; };

  /* ---------- scenery ---------- */
  function sideX(side, o) { return side < 0 ? roadX - o * u : roadX + roadW + o * u; }
  function sideRect(side, o1, o2, y, h) {
    var x1 = sideX(side, o1), x2 = sideX(side, o2);
    ctx.fillRect(Math.min(x1, x2), y, Math.abs(x2 - x1), h);
  }
  function mod2(j) { return ((j % 2) + 2) % 2; }

  /* ---- rooftops: tiers with cast shadows, parapet ledges or mabati sheets, tanks, AC units ---- */
  var TANKS = [
    { body: '#0d0f18', top: '#181b2a', lid: '#2a2f48', rim: '#5a6392' },   /* black plastic */
    { body: '#12382a', top: '#195040', lid: '#27705a', rim: '#3fae8c' },   /* green plastic */
    { body: '#39415f', top: '#4a5478', lid: '#6a769f', rim: '#aab4e0' }    /* galvanised steel */
  ];
  function roofBlock(xa, xb, y, h, col, tier, style) {
    var x = Math.min(xa, xb), w = Math.abs(xb - xa), sh = (0.04 + 0.055 * tier) * u, lw = Math.max(1, 0.05 * u);
    ctx.fillStyle = day ? 'rgba(40,24,8,0.3)' : 'rgba(0,0,0,0.45)'; ctx.fillRect(x + sh, y + sh, w, h);
    ctx.fillStyle = col; ctx.fillRect(x, y, w, h);
    if (tier > 1) { ctx.fillStyle = (day ? 'rgba(255,244,214,' : 'rgba(140,160,255,') + (0.045 * (tier - 1)) + ')'; ctx.fillRect(x, y, w, h); }
    if (style === 1) {
      /* mabati: corrugated iron sheets falling away from a ridge, far slope in shade */
      ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1; ctx.beginPath();
      for (var c = x + 0.1 * u; c < x + w - 1; c += 0.11 * u) { ctx.moveTo(Math.round(c) + 0.5, y + 1); ctx.lineTo(Math.round(c) + 0.5, y + h - 1); }
      ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.26)'; ctx.fillRect(x, y + h / 2, w, h / 2);
      ctx.fillStyle = 'rgba(205,218,255,0.2)'; ctx.fillRect(x, y + h / 2 - lw * 0.5, w, lw);
      ctx.fillStyle = 'rgba(205,218,255,0.1)'; ctx.fillRect(x, y, w, lw * 0.5);
    } else {
      /* flat concrete roof: raised parapet ledge around a sunken deck */
      ctx.fillStyle = 'rgba(0,0,0,0.34)'; ctx.fillRect(x + lw * 1.7, y + lw * 1.7, w - lw * 3.4, h - lw * 3.4);
      ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(x + lw * 2.5, y + lw * 2.5, w - lw * 4.2, h - lw * 4.2);
      ctx.fillStyle = 'rgba(200,214,255,0.24)'; ctx.fillRect(x, y, w, lw * 0.6); ctx.fillRect(x, y, lw * 0.6, h);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x, y + h - lw * 0.6, w, lw * 0.6); ctx.fillRect(x + w - lw * 0.6, y, lw * 0.6, h);
    }
  }
  function waterTank(x, y, r, k) {
    var c = TANKS[Math.abs(Math.floor(k)) % TANKS.length];
    /* tall object: long soft shadow, then the steel stand, the ribbed body and a domed lid */
    ctx.fillStyle = day ? 'rgba(40,24,8,0.3)' : 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.ellipse(x + r * 0.6, y + r * 0.6, r * 1.25, r * 0.95, Math.PI / 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a4266'; ctx.fillRect(x - r * 1.05, y - r * 1.05, r * 2.1, r * 2.1);
    ctx.fillStyle = '#0a0b14'; ctx.fillRect(x - r * 0.88, y - r * 0.88, r * 1.76, r * 1.76);
    ctx.fillStyle = c.body; Art.circ(ctx, x, y, r); ctx.fill();
    ctx.strokeStyle = c.rim; ctx.lineWidth = Math.max(1, 0.03 * u); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.13)'; ctx.lineWidth = Math.max(1, 0.02 * u); Art.circ(ctx, x, y, r * 0.76); ctx.stroke();
    ctx.fillStyle = c.top; Art.circ(ctx, x, y, r * 0.54); ctx.fill();
    ctx.fillStyle = c.lid; Art.circ(ctx, x - r * 0.05, y - r * 0.05, r * 0.24); ctx.fill();
    ctx.strokeStyle = 'rgba(200,225,255,0.6)'; ctx.lineWidth = Math.max(1, 0.03 * u); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y, r * 0.86, Math.PI * 1.08, Math.PI * 1.45); ctx.stroke();
  }
  function acUnit(x, y, w, h, ph) {
    var o = 0.05 * u;
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x - w / 2 + o, y - h / 2 + o, w, h);
    ctx.fillStyle = '#414a6e'; ctx.fillRect(x - w / 2, y - h / 2, w, h);
    ctx.fillStyle = 'rgba(210,222,255,0.3)'; ctx.fillRect(x - w / 2, y - h / 2, w, Math.max(1, h * 0.12));
    var fx = x - w * 0.18, fr = h * 0.36;
    ctx.fillStyle = '#090a12'; Art.circ(ctx, fx, y, fr); ctx.fill();
    ctx.strokeStyle = '#96a1d2'; ctx.lineWidth = 1; ctx.stroke();
    var a = t * 9 + ph;
    ctx.beginPath(); ctx.moveTo(fx - Math.cos(a) * fr, y - Math.sin(a) * fr); ctx.lineTo(fx + Math.cos(a) * fr, y + Math.sin(a) * fr);
    ctx.moveTo(fx + Math.sin(a) * fr, y - Math.cos(a) * fr); ctx.lineTo(fx - Math.sin(a) * fr, y + Math.cos(a) * fr); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    for (var i = 0; i < 3; i++) ctx.fillRect(x + w * 0.2, y - h * 0.28 + i * h * 0.22, w * 0.22, Math.max(1, h * 0.09));
    ctx.fillStyle = '#b6ff3c'; ctx.fillRect(x + w * 0.36, y + h * 0.26, Math.max(1.5, w * 0.07), Math.max(1.5, w * 0.07));
  }

  function drawShop(side, si, b, dist, accent, BL) {
    var h1 = hash(b * 7 + si * 131 + 11), h2 = hash(b * 31 + si * 57 + 23), h3 = hash(b * 53 + si * 17 + 5), h4 = hash(b * 89 + si * 29 + 41);
    var depth = 1.2 + h1 * 0.7;
    var wp1 = b * BL + 0.08, wp2 = (b + 1) * BL - 0.08;
    var y = sy(wp2 - dist), h = (wp2 - wp1) * u;
    var RF = day ? DROOFS : ROOFS;
    var col = RF[Math.floor(h2 * RF.length)], style = h4 < 0.42 ? 1 : 0, tier = 1 + Math.floor(h3 * 2);
    var split = h1 > 0.5 ? h * (0.38 + h2 * 0.24) : 0;
    if (split) {
      /* two buildings on the plot, different depth, height and roof */
      var d2 = depth * (0.6 + h4 * 0.3);
      roofBlock(sideX(side, 1.1), sideX(side, 1.1 + d2), y, split - 0.05 * u, RF[Math.floor(h4 * RF.length)], 3 - tier, 1 - style);
      if (1 - style === 0) acUnit(sideX(side, 1.1 + d2 * 0.72), y + split * 0.3, 0.3 * u, 0.2 * u, b);
      roofBlock(sideX(side, 1.1), sideX(side, 1.1 + depth), y + split, h - split, col, tier, style);
    } else {
      roofBlock(sideX(side, 1.1), sideX(side, 1.1 + depth), y, h, col, tier, style);
    }
    var by = y + split, bh = h - split;
    if (style === 0) {
      /* stair bulkhead: a small upper tier with its own ledge and shadow */
      var bx = 1.1 + depth - 0.62;
      roofBlock(sideX(side, bx), sideX(side, bx + 0.46), by + bh * 0.08, 0.5 * u, col, tier + 2, 0);
      acUnit(sideX(side, 1.1 + depth * 0.45), by + bh - 0.3 * u, 0.32 * u, 0.2 * u, b * 3);
      if (h3 > 0.5) acUnit(sideX(side, 1.1 + depth * 0.45 + 0.4), by + bh - 0.3 * u, 0.32 * u, 0.2 * u, b * 5);
    }
    /* water tank on a stand, with a feed pipe to the ledge */
    var to = 1.1 + depth * (0.42 + h2 * 0.2), tx = sideX(side, to), ty = by + bh * (0.36 + h3 * 0.22);
    ctx.strokeStyle = '#5a6392'; ctx.lineWidth = Math.max(1, 0.03 * u);
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx, by + bh - 0.06 * u); ctx.stroke();
    waterTank(tx, ty, (0.17 + h4 * 0.06) * u, Math.floor(h1 * 9));
    /* lit skylight */
    if (h3 > 0.45 && !day) {
      var kx = sideX(side, 1.1 + depth * 0.22), ky = by + bh * (h4 > 0.5 ? 0.8 : 0.16);
      Art.drawGlow(ctx, '#ffd98a', kx, ky, 0.9 * u, 0.9 * u, 0.35);
      ctx.fillStyle = '#ffd98a'; ctx.fillRect(kx - 0.09 * u, ky - 0.07 * u, 0.18 * u, 0.14 * u);
    }
    /* striped awning over the pavement */
    col = day ? DPAINT[Math.floor(h3 * DPAINT.length)] : (h1 < 0.35 ? accent : NEON[Math.floor(h3 * NEON.length)]);
    var stripes = Math.floor((wp2 - wp1 - 0.3) / 0.22);
    for (var s = 0; s < stripes; s++) {
      ctx.fillStyle = day ? (s % 2 ? '#f3efe4' : col) : (s % 2 ? 'rgba(10,10,20,0.9)' : col);
      ctx.globalAlpha = day ? 1 : (s % 2 ? 1 : 0.5);
      sideRect(side, 0.86, 1.14, y + 0.15 * u + s * 0.22 * u, 0.22 * u);
    }
    ctx.globalAlpha = 1;
    if (day) { daySign(side, y, h, SIGNS[Math.floor(h2 * 997) % SIGNS.length], col); return; }
    /* neon sign */
    var name = SIGNS[Math.floor(h2 * 997) % SIGNS.length];
    var flick = (h3 > 0.8 && Math.sin(t * 23 + b) > 0.6) ? 0.35 : 1;
    var cx = sideX(side, 1.48), cy = y + h / 2;
    Art.drawGlow(ctx, col, sideX(side, 0.9), cy, 2.6 * u, h * 1.25, 0.3 * flick);
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(side < 0 ? -Math.PI / 2 : Math.PI / 2);
    ctx.font = 'italic 900 ' + (0.27 * u) + 'px ' + Art.FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var tw = Math.min(h - 0.5 * u, ctx.measureText(name).width + 0.3 * u);
    ctx.globalAlpha = flick;
    ctx.fillStyle = 'rgba(5,5,14,0.85)'; Art.rr(ctx, -tw / 2, -0.21 * u, tw, 0.42 * u, 0.07 * u); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, 0.03 * u); ctx.stroke();
    ctx.fillStyle = col; ctx.fillText(name, 0, 0.015 * u, tw - 0.16 * u);
    ctx.globalAlpha = flick * 0.6; ctx.fillStyle = '#fff'; ctx.fillText(name, 0, 0.015 * u, tw - 0.16 * u);
    ctx.restore(); ctx.globalAlpha = 1;
  }

  function drawSides(dist, accent, lo, hi) {
    var maxO = roadX / u;
    if (maxO < 0.04) return;
    var wpMin = dist - (H - py) / u - 1, wpMax = dist + py / u + 1, j, y;
    if (lo !== undefined) { wpMin = Math.max(wpMin, lo - 5); wpMax = Math.min(wpMax, hi + 5); }
    var RF = day ? DROOFS : ROOFS;
    for (var si = 0; si < 2; si++) {
      var side = si ? 1 : -1;
      ctx.fillStyle = day ? '#a8a597' : '#0a0c17';
      ctx.fillRect(side < 0 ? -20 : roadX + roadW, -20, roadX + 20, H + 40);
      /* far ground: trees and back roofs */
      if (maxO > 2.9) {
        for (j = Math.floor(wpMin / 3.7); j * 3.7 < wpMax; j++) {
          var a1 = hash(j * 13 + si * 71 + 3), a2 = hash(j * 19 + si * 37 + 9);
          y = sy(j * 3.7 + 3.5 - dist);
          if (a1 < 0.62) {
            /* back-row blocks: taller, varied footprint, penthouse tier, tank and plant */
            var fl = (2.1 + a1 * 1.9) * u, fo = 3.2 + a2 * 0.25, fd = 1.3 + a2 * 1.1, fc = RF[Math.floor(a2 * RF.length)], fs = a2 > 0.6 ? 1 : 0;
            roofBlock(sideX(side, fo), sideX(side, fo + fd), y, fl, fc, 3, fs);
            if (!fs) {
              roofBlock(sideX(side, fo + fd * 0.45), sideX(side, fo + fd * 0.92), y + fl * 0.12, fl * 0.34, fc, 5, 0);
              acUnit(sideX(side, fo + fd * 0.25), y + fl * 0.22, 0.34 * u, 0.22 * u, j);
              acUnit(sideX(side, fo + fd * 0.25), y + fl * 0.4, 0.34 * u, 0.22 * u, j * 2);
            }
            waterTank(sideX(side, fo + fd * (0.3 + a1 * 0.5)), y + fl * 0.74, 0.22 * u, j + si);
            if (!day) { ctx.fillStyle = 'rgba(7,7,15,0.3)'; sideRect(side, fo, fo + fd, y, fl); }
            ctx.fillStyle = 'rgba(255,217,138,' + (0.5 + 0.3 * Math.sin(t * 2 + j)) + ')';
            for (var wi = 0; !day && wi < 3; wi++) {
              if (hash(j * 5 + wi * 3 + si) < 0.55) ctx.fillRect(sideX(side, fo + 0.3 + wi * 0.3) - 0.06 * u, y + (0.35 + wi * 0.5) * u, 0.12 * u, 0.2 * u);
            }
          } else {
            for (var tr = 0; tr < 3; tr++) {
              var tx = sideX(side, 3.6 + hash(j * 7 + tr) * 1.6), ty = y + (0.5 + tr * 1.1) * u, trr = (0.45 + hash(j + tr * 9) * 0.3) * u;
              ctx.fillStyle = day ? '#3a7a38' : '#0d2a22'; Art.circ(ctx, tx, ty, trr); ctx.fill();
              ctx.fillStyle = day ? '#58a04a' : '#14402f'; Art.circ(ctx, tx - trr * 0.2, ty - trr * 0.2, trr * 0.6); ctx.fill();
            }
          }
          /* distant window lights further out */
          for (var q = 0; !day && q < 4; q++) {
            var qx = sideX(side, 5.4 + hash(j * 3 + q * 11 + si) * Math.max(0, maxO - 5.4));
            ctx.fillStyle = q % 2 ? 'rgba(255,217,138,0.5)' : 'rgba(120,200,255,0.4)';
            ctx.fillRect(qx, y + hash(j + q * 5) * 3.5 * u, 0.06 * u, 0.06 * u);
          }
        }
      }
      /* pavement */
      ctx.fillStyle = day ? '#bdb9ac' : '#1a1c2e';
      sideRect(side, 0.14, 1.1, -20, H + 40);
      ctx.strokeStyle = day ? 'rgba(60,50,30,0.16)' : 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (j = Math.floor(wpMin / 0.5); j * 0.5 < wpMax; j++) {
        y = Math.round(sy(j * 0.5 - dist)) + 0.5;
        ctx.moveTo(sideX(side, 0.14), y); ctx.lineTo(sideX(side, 1.1), y);
      }
      ctx.stroke();
      /* shops */
      if (maxO > 0.8) {
        var BL = 3.3;
        for (j = Math.floor(wpMin / BL); j * BL < wpMax; j++) drawShop(side, si, j, dist, accent, BL);
      }
      /* pavement life: hawker umbrellas and pedestrians */
      for (j = Math.floor(wpMin / 1.9); j * 1.9 < wpMax; j++) {
        var p1 = hash(j * 11 + si * 97 + 1), p2 = hash(j * 23 + si * 41 + 7);
        y = sy(j * 1.9 + p2 * 1.2 - dist);
        var px = sideX(side, 0.42 + p2 * 0.3);
        if (p1 < 0.34) {
          var ur = 0.25 * u, uc = NEON[Math.floor(p2 * NEON.length)];
          ctx.fillStyle = 'rgba(0,0,0,0.4)'; Art.circ(ctx, px + 0.04 * u, y + 0.04 * u, ur); ctx.fill();
          for (var sg = 0; sg < 8; sg++) {
            ctx.beginPath(); ctx.moveTo(px, y); ctx.arc(px, y, ur, sg * Math.PI / 4, (sg + 1) * Math.PI / 4); ctx.closePath();
            ctx.fillStyle = sg % 2 ? '#d8d8e6' : uc; ctx.globalAlpha = 0.7; ctx.fill();
          }
          ctx.globalAlpha = 1;
        } else if (p1 < 0.7) {
          Art.drawPerson(ctx, u * 0.85, px, y, NEON[Math.floor(p1 * 17) % NEON.length], 0);
          if (p2 > 0.5) Art.drawPerson(ctx, u * 0.85, px + 0.2 * u, y + 0.12 * u, NEON[Math.floor(p2 * 13) % NEON.length], 0);
        }
      }
      /* painted kerb */
      for (j = Math.floor(wpMin / 0.6); j * 0.6 < wpMax; j++) {
        ctx.fillStyle = day ? (mod2(j) ? '#ece8dc' : '#8e8f94') : (mod2(j) ? '#cda814' : '#14141c');
        sideRect(side, 0, 0.14, sy((j + 1) * 0.6 - dist), 0.6 * u + 1);
      }
    }
  }

  function drawRoad(dist, accent, speedF) {
    var g = ctx.createLinearGradient(roadX, 0, roadX + roadW, 0);
    g.addColorStop(0, '#0d0f1f'); g.addColorStop(0.5, '#181c34'); g.addColorStop(1, '#0d0f1f');
    ctx.fillStyle = g; ctx.fillRect(roadX, -20, roadW, H + 40);
    ctx.save();
    ctx.beginPath(); ctx.rect(roadX, -20, roadW, H + 40); ctx.clip();
    ctx.translate(roadX, (dist * u) % 256);
    ctx.fillStyle = asphaltPat; ctx.fillRect(0, -300, roadW, H + 600);
    ctx.restore();
    var j, y;
    /* wet sheen down each lane */
    for (j = 0; j < 4; j++) {
      ctx.fillStyle = 'rgba(110,150,255,0.035)';
      ctx.fillRect(roadX + (j + 0.28) * u, -20, 0.44 * u, H + 40);
    }
    var wpMin = dist - (H - py) / u - 1, wpMax = dist + py / u + 1;
    /* puddles with neon reflections */
    for (j = Math.floor(wpMin / 4.5) - 1; j * 4.5 < wpMax; j++) {
      var h1 = hash(j * 17 + 3);
      if (h1 > 0.62) continue;
      var x = roadX + (0.4 + hash(j * 29 + 1) * 3.2) * u;
      y = sy(j * 4.5 + hash(j * 5 + 2) * 3 - dist);
      var rx = (0.3 + hash(j * 3 + 8) * 0.3) * u, ry = rx * 0.4;
      ctx.fillStyle = 'rgba(60,90,190,0.1)';
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = accent; ctx.globalAlpha = 0.22; ctx.lineWidth = Math.max(1, 0.02 * u);
      ctx.beginPath(); ctx.ellipse(x, y, rx * 0.8, ry * 0.7, 0, Math.PI * 1.05, Math.PI * 1.7); ctx.stroke();
      ctx.globalAlpha = 0.3; ctx.fillStyle = '#fff';
      ctx.fillRect(x - rx * 0.3, y - ry * 0.15 + Math.sin(t * 3 + j) * 1.5, rx * 0.45, Math.max(1, 0.015 * u));
      ctx.globalAlpha = 1;
    }
    /* lane dashes, stretched a touch with speed */
    var period = 2.2, len = 0.85 + speedF * 0.5;
    ctx.fillStyle = 'rgba(236,240,255,0.82)';
    for (var l = 1; l < 4; l++) {
      for (j = Math.floor(wpMin / period); j * period < wpMax; j++) {
        ctx.fillRect(roadX + l * u - 0.028 * u, sy(j * period + len - dist), 0.056 * u, len * u);
      }
    }
    /* yellow edge lines */
    ctx.fillStyle = '#e2b91c';
    ctx.fillRect(roadX + 0.06 * u, -20, 0.05 * u, H + 40);
    ctx.fillRect(roadX + roadW - 0.11 * u, -20, 0.05 * u, H + 40);
  }

  function drawStreetlights(dist) {
    var wpMin = dist - (H - py) / u - 4, wpMax = dist + py / u + 4;
    for (var k = Math.floor(wpMin / 6); k * 6 < wpMax; k++) {
      var side = mod2(k) ? 1 : -1;
      var y = sy(k * 6 + 3 - dist);
      var hx = sideX(side, -0.35), bx = sideX(side, 0.3);
      Art.drawGlow(ctx, '#ffb24a', sideX(side, -0.7), y, 5.2 * u, 5.2 * u, 0.42);
      Art.drawGlow(ctx, '#ffb24a', sideX(side, -0.8), y + 0.4 * u, 1.3 * u, 7 * u, 0.2);
      ctx.strokeStyle = '#2b2f45'; ctx.lineWidth = Math.max(2, 0.05 * u); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx, y); ctx.lineTo(hx, y); ctx.stroke();
      ctx.fillStyle = '#3a3f5c'; Art.circ(ctx, bx, y, 0.07 * u); ctx.fill();
      ctx.fillStyle = '#fff1cf'; Art.rr(ctx, hx - 0.1 * u, y - 0.055 * u, 0.2 * u, 0.11 * u, 0.04 * u); ctx.fill();
    }
  }

  /* =====================================================================================================
     Career trip scenery (clear day). Everything in this block runs only while R.setTrip() has given a
     trip; Classic, the title and the Depot never reach it. Visual only: reads the trip and `g`, never
     touches game state or the gameplay rng.
     ===================================================================================================== */
  R.setTrip = function (tr) {
    trip = tr || null; dust.length = 0; day = false;
    /* phase 8: the road is n lanes wide and centred for the trip's base lane count; the freed width is verge and scenery */
    NLN = trip && trip.lanes ? trip.lanes.base : 4;
    roadW = NLN * u; roadX = (W - roadW) / 2;
    pinchSeen = [];
  };
  R.trip = function () { return trip; };

  function surfAt(d) {
    var s = trip.surf || 't', L = trip.segLen || 150;
    return s.charAt(Math.max(0, Math.min(s.length - 1, Math.floor(d / L))));
  }
  /* merged spans of equal surface: [{a, b, ch}], a = -Infinity for the first, b = Infinity for the last */
  function surfSpans() {
    var s = trip.surf || 't', L = trip.segLen || 150, out = [], start = -Infinity, cur = s.charAt(0), i;
    for (i = 1; i < s.length; i++) if (s.charAt(i) !== cur) { out.push({ a: start, b: i * L, ch: cur }); start = i * L; cur = s.charAt(i); }
    out.push({ a: start, b: Infinity, ch: cur });
    return out;
  }
  function inZone(w, pad) {
    var zs = trip.zones || [];
    for (var i = 0; i < zs.length; i++) if (w > zs[i].at - 15 - pad && w < zs[i].at + (zs[i].span || 6) + 2 + pad) return true;
    return false;
  }
  function wy(w) { return sy(w - cd); }

  /* pre-rendered day textures, built once */
  function speckle(cv2, base, dark, light, n, seed, stoneCol) {
    var c = cv2.getContext('2d'), rng = MR.mulberry32(seed), i;
    c.fillStyle = base; c.fillRect(0, 0, 256, 256);
    for (i = 0; i < n; i++) {
      c.fillStyle = rng() < 0.5 ? dark.replace('A', (0.05 + rng() * 0.18).toFixed(2)) : light.replace('A', (0.04 + rng() * 0.12).toFixed(2));
      c.fillRect(rng() * 256, rng() * 256, 1 + rng() * 3, 1 + rng() * 3);
    }
    if (stoneCol) {
      for (i = 0; i < 70; i++) {
        c.fillStyle = stoneCol[Math.floor(rng() * stoneCol.length)];
        c.beginPath(); c.ellipse(rng() * 256, rng() * 256, 1 + rng() * 2.2, 1 + rng() * 1.6, rng() * 3, 0, Math.PI * 2); c.fill();
      }
    }
  }
  function buildTripAssets() {
    var i, c;
    if (!murram) {
      murram = Art.mk(256, 256); speckle(murram, '#a65836', 'rgba(60,24,10,A)', 'rgba(240,190,140,A)', 1800, 311, ['#7c4430', '#c99a72', '#8f5a40', '#d9b690']);
      c = murram.getContext('2d'); var rng = MR.mulberry32(77);
      for (i = 0; i < 18; i++) { c.fillStyle = 'rgba(70,28,12,' + (0.05 + rng() * 0.07) + ')'; c.fillRect(rng() * 256, rng() * 256, 2 + rng() * 4, 20 + rng() * 60); }
      grass = Art.mk(256, 256); speckle(grass, '#5e8d3a', 'rgba(20,60,15,A)', 'rgba(190,230,110,A)', 1500, 523, null);
      c = grass.getContext('2d'); rng = MR.mulberry32(91);
      for (i = 0; i < 160; i++) {
        c.strokeStyle = rng() < 0.5 ? 'rgba(40,90,25,0.5)' : 'rgba(150,200,80,0.45)'; c.lineWidth = 1;
        var gx = rng() * 256, gy = rng() * 256; c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx + (rng() - 0.5) * 3, gy - 2 - rng() * 3); c.stroke();
      }
      for (i = 0; i < 12; i++) { c.fillStyle = 'rgba(120,170,60,0.12)'; c.beginPath(); c.ellipse(rng() * 256, rng() * 256, 14 + rng() * 22, 8 + rng() * 14, rng() * 3, 0, Math.PI * 2); c.fill(); }
      tarmacD = Art.mk(256, 256); speckle(tarmacD, '#686c73', 'rgba(20,20,26,A)', 'rgba(220,225,235,A)', 1700, 619, null);
      c = tarmacD.getContext('2d'); rng = MR.mulberry32(33);
      for (i = 0; i < 8; i++) { c.strokeStyle = 'rgba(20,20,26,0.3)'; c.lineWidth = 1; c.beginPath(); var tx = rng() * 256, ty = rng() * 256; c.moveTo(tx, ty); c.lineTo(tx + (rng() - 0.5) * 30, ty + 10 + rng() * 30); c.stroke(); }
    }
    murramPat = ctx.createPattern(murram, 'repeat');
    grassPat = ctx.createPattern(grass, 'repeat');
    tarmacDPat = ctx.createPattern(tarmacD, 'repeat');
  }
  function scrollFill(pat, x, w, dist) {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, -20, w, H + 40); ctx.clip();
    ctx.translate(x, (dist * u) % 256);
    ctx.fillStyle = pat; ctx.fillRect(0, -300, w, H + 600);
    ctx.restore();
  }

  /* ---- small props ---- */
  function treeAt(x, y, r, k) {
    var G = [['#2f6b30', '#4a8a3c', '#78b350'], ['#3c7a2c', '#5a9a3a', '#8ec35a'], ['#295e3a', '#3f8450', '#6cb072']][Math.abs(Math.floor(k)) % 3];
    ctx.fillStyle = 'rgba(30,20,6,0.28)'; Art.circ(ctx, x + r * 0.22, y + r * 0.26, r * 1.02); ctx.fill();
    ctx.fillStyle = G[0]; Art.circ(ctx, x, y, r); ctx.fill();
    ctx.fillStyle = G[1]; Art.circ(ctx, x - r * 0.18, y - r * 0.2, r * 0.7); ctx.fill();
    ctx.fillStyle = G[2]; Art.circ(ctx, x - r * 0.3, y - r * 0.32, r * 0.32); ctx.fill();
  }
  function bushAt(x, y, r, k) {
    ctx.fillStyle = 'rgba(30,20,6,0.25)'; Art.circ(ctx, x + r * 0.2, y + r * 0.25, r); ctx.fill();
    ctx.fillStyle = k > 0.5 ? '#3f7a2e' : '#4b8a34'; Art.circ(ctx, x, y, r); ctx.fill();
    ctx.fillStyle = '#6aa848'; Art.circ(ctx, x - r * 0.3, y - r * 0.3, r * 0.5); ctx.fill();
    if (k > 0.8) { ctx.fillStyle = '#ffd24a'; Art.circ(ctx, x + r * 0.2, y + r * 0.1, r * 0.14); ctx.fill(); }
  }
  function cowAt(x, y, rot, k) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    var C = [['#3b2a22', '#6a4a38'], ['#f2eee6', '#1d1a18'], ['#8f5e3a', '#c08a5a'], ['#d9cfc0', '#8f5e3a']][Math.abs(k) % 4];
    ctx.fillStyle = 'rgba(30,20,6,0.3)'; ctx.beginPath(); ctx.ellipse(0.03 * u, 0.03 * u, 0.115 * u, 0.235 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C[0]; ctx.beginPath(); ctx.ellipse(0, 0, 0.105 * u, 0.22 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C[1]; ctx.beginPath(); ctx.ellipse(-0.03 * u, 0.04 * u, 0.05 * u, 0.07 * u, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0.04 * u, -0.07 * u, 0.04 * u, 0.05 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C[0]; ctx.beginPath(); ctx.ellipse(0, -0.25 * u, 0.06 * u, 0.075 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e9d8c8'; ctx.beginPath(); ctx.ellipse(0, -0.285 * u, 0.04 * u, 0.03 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#efe8d8'; ctx.lineWidth = Math.max(1, 0.025 * u); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-0.05 * u, -0.25 * u); ctx.lineTo(-0.1 * u, -0.28 * u); ctx.moveTo(0.05 * u, -0.25 * u); ctx.lineTo(0.1 * u, -0.28 * u); ctx.stroke();
    ctx.strokeStyle = C[0]; ctx.lineWidth = Math.max(1, 0.02 * u);
    ctx.beginPath(); ctx.moveTo(0, 0.21 * u); ctx.lineTo(0.02 * u, 0.32 * u); ctx.stroke();
    ctx.restore();
  }
  function goatAt(x, y, rot, k) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = 'rgba(30,20,6,0.3)'; ctx.beginPath(); ctx.ellipse(0.025 * u, 0.025 * u, 0.07 * u, 0.14 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = k % 3 === 0 ? '#efe9dc' : (k % 3 === 1 ? '#8a6a4a' : '#4a3a30');
    ctx.beginPath(); ctx.ellipse(0, 0, 0.065 * u, 0.13 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -0.15 * u, 0.04 * u, 0.05 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d8d0c0'; ctx.lineWidth = Math.max(1, 0.018 * u); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-0.02 * u, -0.18 * u); ctx.lineTo(-0.045 * u, -0.23 * u); ctx.moveTo(0.02 * u, -0.18 * u); ctx.lineTo(0.045 * u, -0.23 * u); ctx.stroke();
    ctx.restore();
  }
  function sheepAt(x, y, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = 'rgba(30,20,6,0.3)'; ctx.beginPath(); ctx.ellipse(0.025 * u, 0.025 * u, 0.09 * u, 0.12 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f1ece0'; Art.circ(ctx, 0, 0.02 * u, 0.085 * u); ctx.fill(); Art.circ(ctx, -0.04 * u, -0.03 * u, 0.06 * u); ctx.fill(); Art.circ(ctx, 0.04 * u, -0.03 * u, 0.06 * u); ctx.fill();
    ctx.fillStyle = '#3a2f2a'; ctx.beginPath(); ctx.ellipse(0, -0.14 * u, 0.04 * u, 0.045 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function chickenAt(x, y, rot, k) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = 'rgba(30,20,6,0.25)'; ctx.beginPath(); ctx.ellipse(0.015 * u, 0.015 * u, 0.05 * u, 0.07 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ['#b5452a', '#f4efe2', '#2e2622', '#c98a3a'][k % 4];
    ctx.beginPath(); ctx.ellipse(0, 0, 0.045 * u, 0.065 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ['#8c2f1c', '#d8d0bc', '#4a3f38', '#9c6a28'][k % 4]; ctx.beginPath(); ctx.ellipse(0, 0.015 * u, 0.03 * u, 0.04 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ['#b5452a', '#f4efe2', '#2e2622', '#c98a3a'][k % 4]; Art.circ(ctx, 0, -0.07 * u, 0.026 * u); ctx.fill();
    ctx.fillStyle = '#e02a2a'; Art.circ(ctx, 0, -0.085 * u, 0.012 * u); ctx.fill();
    ctx.fillStyle = '#f0b020'; Art.poly(ctx, [[-0.009 * u, -0.092 * u], [0.009 * u, -0.092 * u], [0, -0.11 * u]]); ctx.fill();
    ctx.restore();
  }
  function dogAt(x, y, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = 'rgba(30,20,6,0.3)'; ctx.beginPath(); ctx.ellipse(0.025 * u, 0.025 * u, 0.065 * u, 0.13 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b07a42'; ctx.beginPath(); ctx.ellipse(0, 0, 0.06 * u, 0.12 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4e28'; ctx.beginPath(); ctx.ellipse(0, 0.0, 0.035 * u, 0.06 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b07a42'; Art.circ(ctx, 0, -0.14 * u, 0.05 * u); ctx.fill();
    ctx.fillStyle = '#4a2c14'; Art.circ(ctx, -0.04 * u, -0.145 * u, 0.02 * u); ctx.fill(); Art.circ(ctx, 0.04 * u, -0.145 * u, 0.02 * u); ctx.fill();
    ctx.strokeStyle = '#b07a42'; ctx.lineWidth = Math.max(1, 0.025 * u); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0.11 * u); ctx.quadraticCurveTo(0.05 * u, 0.17 * u, 0.04 * u, 0.22 * u); ctx.stroke();
    ctx.restore();
  }
  function donkeyAt(x, y) {
    ctx.fillStyle = 'rgba(30,20,6,0.3)'; ctx.beginPath(); ctx.ellipse(x + 0.03 * u, y + 0.03 * u, 0.1 * u, 0.2 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a8c92'; ctx.beginPath(); ctx.ellipse(x, y, 0.09 * u, 0.19 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6e7076'; ctx.fillRect(x - 0.012 * u, y - 0.18 * u, 0.024 * u, 0.34 * u);
    ctx.fillStyle = '#8a8c92'; ctx.beginPath(); ctx.ellipse(x, y - 0.24 * u, 0.045 * u, 0.07 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e4dfd2'; ctx.beginPath(); ctx.ellipse(x, y - 0.285 * u, 0.032 * u, 0.025 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6e7076'; ctx.lineWidth = Math.max(1.5, 0.03 * u); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 0.03 * u, y - 0.26 * u); ctx.lineTo(x - 0.06 * u, y - 0.34 * u); ctx.moveTo(x + 0.03 * u, y - 0.26 * u); ctx.lineTo(x + 0.06 * u, y - 0.34 * u); ctx.stroke();
  }
  function personAt(x, y, color, sc, arm) { Art.drawPerson(ctx, u * (sc || 0.85), x, y, color, arm || 0); }
  function personStick(x, y, color, dirx) {
    ctx.strokeStyle = '#7a5530'; ctx.lineWidth = Math.max(1.5, 0.03 * u); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + dirx * 0.12 * u, y - 0.02 * u); ctx.lineTo(x + dirx * 0.26 * u, y - 0.32 * u); ctx.stroke();
    personAt(x, y, color, 0.85, dirx);
  }

  /* ---- roadside plots and homesteads (stable by world position) ---- */
  function bananaPlot(side, o1, o2, y, h, seed) {
    ctx.fillStyle = '#7b5232'; sideRect(side, o1, o2, y, h);
    var k = 0, ox, yy, a, fx, fy;
    ctx.lineCap = 'round';
    for (ox = o1 + 0.34; ox < o2 - 0.1; ox += 0.62) {
      for (yy = y + 0.34 * u; yy < y + h - 0.1 * u; yy += 0.62 * u) {
        fx = sideX(side, ox); fy = yy; k++;
        var rot = hash(seed + k * 3.1) * 6.28;
        ctx.strokeStyle = '#2c7430'; ctx.lineWidth = Math.max(2, 0.085 * u); ctx.beginPath();
        for (a = 0; a < 6; a++) { ctx.moveTo(fx, fy); ctx.lineTo(fx + Math.cos(rot + a * 1.047) * 0.27 * u, fy + Math.sin(rot + a * 1.047) * 0.27 * u); }
        ctx.stroke();
        ctx.strokeStyle = '#69b04a'; ctx.lineWidth = Math.max(1, 0.03 * u); ctx.beginPath();
        for (a = 0; a < 6; a++) { ctx.moveTo(fx, fy); ctx.lineTo(fx + Math.cos(rot + a * 1.047) * 0.22 * u, fy + Math.sin(rot + a * 1.047) * 0.22 * u); }
        ctx.stroke();
      }
    }
  }
  function maizePlot(side, o1, o2, y, h) {
    ctx.fillStyle = '#8a6a3a'; sideRect(side, o1, o2, y, h);
    ctx.save(); ctx.beginPath(); var xa = Math.min(sideX(side, o1), sideX(side, o2)), xb = Math.max(sideX(side, o1), sideX(side, o2));
    ctx.rect(xa, y, xb - xa, h); ctx.clip();
    ctx.lineCap = 'butt';
    for (var ox = o1 + 0.12; ox < o2; ox += 0.22) {
      var x = sideX(side, ox);
      ctx.strokeStyle = '#3f7a26'; ctx.lineWidth = Math.max(2, 0.1 * u); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + h); ctx.stroke();
      ctx.strokeStyle = '#9ccb4a'; ctx.lineWidth = Math.max(1, 0.035 * u); ctx.setLineDash([0.07 * u, 0.1 * u]);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + h); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.restore();
  }
  var MABATI = ['#9a4a36', '#3f6b8c', '#4d7a55', '#a4a6a8', '#7a3a3a'];
  function fenceRect(side, o1, o2, y, h) {
    var xa = sideX(side, o1), xb = sideX(side, o2), x = Math.min(xa, xb), w = Math.abs(xb - xa);
    ctx.strokeStyle = '#8a6a3c'; ctx.lineWidth = Math.max(1, 0.03 * u); ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = '#5a4020'; ctx.lineWidth = Math.max(2, 0.07 * u); ctx.setLineDash([Math.max(2, 0.07 * u), 0.3 * u]);
    ctx.strokeRect(x, y, w, h); ctx.setLineDash([]);
  }
  function homestead(side, o1, y, h, seed) {
    var h1 = hash(seed + 1), h2 = hash(seed + 2);
    ctx.fillStyle = 'rgba(190,140,90,0.55)'; sideRect(side, o1, o1 + 2.3, y, h);
    fenceRect(side, o1, o1 + 2.3, y, h);
    roofBlock(sideX(side, o1 + 0.2), sideX(side, o1 + 1.25), y + h * 0.18, Math.min(1.5 * u, h * 0.6), MABATI[Math.floor(h1 * MABATI.length)], 1, 1);
    /* round thatched hut and a washing line */
    var hx = sideX(side, o1 + 1.85), hy = y + h * (0.3 + h2 * 0.3);
    ctx.fillStyle = 'rgba(30,20,6,0.3)'; Art.circ(ctx, hx + 0.04 * u, hy + 0.05 * u, 0.3 * u); ctx.fill();
    ctx.fillStyle = '#b79a58'; Art.circ(ctx, hx, hy, 0.3 * u); ctx.fill();
    ctx.strokeStyle = '#8a7238'; ctx.lineWidth = Math.max(1, 0.02 * u); ctx.beginPath();
    for (var a = 0; a < 8; a++) { ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(a * 0.785) * 0.3 * u, hy + Math.sin(a * 0.785) * 0.3 * u); }
    ctx.stroke();
    ctx.fillStyle = '#d9c98a'; Art.circ(ctx, hx, hy, 0.07 * u); ctx.fill();
    var lc = ['#e0552e', '#3a7ad9', '#f0d030', '#fff'];
    for (var c = 0; c < 4; c++) { ctx.fillStyle = lc[c]; ctx.fillRect(sideX(side, o1 + 0.3 + c * 0.14) - 0.04 * u, y + h * 0.82, 0.08 * u, 0.12 * u); }
  }
  function paddock(side, o1, o2, y, h, seed) {
    ctx.fillStyle = '#78a650'; sideRect(side, o1, o2, y, h);
    fenceRect(side, o1, o2, y, h);
    var n = 2 + Math.floor(hash(seed + 5) * 2.4);
    for (var i = 0; i < n; i++) {
      cowAt(sideX(side, o1 + 0.4 + hash(seed + i * 7) * (o2 - o1 - 0.8)), y + 0.45 * u + (i / Math.max(1, n - 1)) * (h - 0.9 * u) * (0.8 + hash(seed + i) * 0.2), (hash(seed + i * 3) - 0.5) * 2.4, Math.floor(hash(seed + i * 11) * 4));
    }
  }
  function kiosk(side, o, y, seed) {
    var col = DPAINT[Math.floor(hash(seed) * DPAINT.length)];
    ctx.fillStyle = 'rgba(30,20,6,0.3)'; sideRect(side, o + 0.04, o + 0.64, y + 0.05 * u, 0.82 * u);
    ctx.fillStyle = '#e8e2d2'; sideRect(side, o, o + 0.6, y, 0.8 * u);
    ctx.fillStyle = col; sideRect(side, o + 0.02, o + 0.58, y + 0.02 * u, 0.5 * u);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; sideRect(side, o + 0.02, o + 0.58, y + 0.02 * u, 0.04 * u);
    for (var s2 = 0; s2 < 4; s2++) { ctx.fillStyle = s2 % 2 ? '#f6f2e8' : col; sideRect(side, o - 0.18, o, y + 0.1 * u + s2 * 0.15 * u, 0.15 * u); }
    ctx.fillStyle = '#c98a3a'; sideRect(side, o - 0.14, o - 0.02, y + 0.68 * u, 0.1 * u);
  }

  /* sides for a murram or rural/trunk tarmac span. ch 'm' | 't' */
  function countrySides(dist, lo, hi, ch) {
    var maxO = roadX / u;
    if (maxO < 0.04) return;
    var wpMin = Math.max(dist - (H - py) / u - 1, lo - 6), wpMax = Math.min(dist + py / u + 1, hi + 6), j, y, si, side;
    for (si = 0; si < 2; si++) {
      side = si ? 1 : -1;
      var gx = side < 0 ? -20 : roadX + roadW;
      scrollFill(grassPat, gx, side < 0 ? roadX + 20 : W - gx + 20, dist);
      /* verge: ragged red earth beside murram, a gravel shoulder beside tarmac */
      for (j = Math.floor(wpMin / 0.8); j * 0.8 < wpMax; j++) {
        y = wy(j * 0.8 + 0.8);
        if (ch === 'm') {
          ctx.fillStyle = '#b4653f'; sideRect(side, 0, 0.32 + hash(j * 5 + si * 19) * 0.34, y, 0.8 * u + 1);
          ctx.fillStyle = 'rgba(230,170,120,0.35)'; sideRect(side, 0, 0.1, y, 0.8 * u + 1);
        } else {
          ctx.fillStyle = '#a39d8c'; sideRect(side, 0, 0.3, y, 0.8 * u + 1);
          ctx.fillStyle = 'rgba(255,255,255,0.14)'; sideRect(side, 0.26, 0.3, y, 0.8 * u + 1);
        }
      }
      if (maxO < 0.5) continue;
      /* plots, homesteads, paddocks, tree groups every 6.2 units */
      var BP = 6.2;
      for (j = Math.floor(wpMin / BP) - 1; j * BP < wpMax; j++) {
        var sd = j * 13 + si * 71 + (ch === 'm' ? 5 : 9), t1 = hash(sd), len = 3.4 + hash(sd + 3) * 1.6;
        var w0 = j * BP + 0.5, yb = wy(w0 + len), hh = len * u, o1 = 1.05 + hash(sd + 7) * 0.3, o2 = o1 + 2.4;
        if (ch === 'm') {
          if (t1 < 0.2) bananaPlot(side, o1, o2, yb, hh, sd);
          else if (t1 < 0.38) maizePlot(side, o1, o2, yb, hh);
          else if (t1 < 0.6) homestead(side, o1, yb, hh, sd);
          else if (t1 < 0.74) paddock(side, o1, o2, yb, hh, sd);
          else if (t1 < 0.92) for (var q = 0; q < 3; q++) treeAt(sideX(side, o1 + 0.2 + hash(sd + q * 5) * 1.8), yb + (0.3 + q * 1.1) * u, (0.4 + hash(sd + q) * 0.3) * u, sd + q);
        } else {
          if (t1 < 0.1) maizePlot(side, o1, o2, yb, hh);
          else if (t1 < 0.2) homestead(side, o1, yb, hh, sd);
          else if (t1 < 0.3) paddock(side, o1, o2, yb, hh, sd);
          else if (t1 < 0.66) for (var q2 = 0; q2 < 3; q2++) treeAt(sideX(side, o1 + 0.2 + hash(sd + q2 * 5) * 1.8), yb + (0.3 + q2 * 1.1) * u, (0.4 + hash(sd + q2) * 0.3) * u, sd + q2);
        }
      }
      /* near-road bushes and trees, and kiosks on tarmac */
      var NP = 1.7;
      for (j = Math.floor(wpMin / NP) - 1; j * NP < wpMax; j++) {
        var nd = j * 7 + si * 131 + (ch === 'm' ? 3 : 8), n1 = hash(nd), wn = j * NP + hash(nd + 2) * NP;
        if (inZone(wn, 0.5)) continue;
        if (ch === 't' && n1 > 0.9 && trip.area !== 'town') { kiosk(side, 0.55, wy(wn + 0.8), nd); continue; }
        if (n1 < 0.4) bushAt(sideX(side, 0.55 + hash(nd + 4) * 0.5), wy(wn), (0.1 + hash(nd + 5) * 0.1) * u, hash(nd + 6));
        else if (n1 < 0.52) treeAt(sideX(side, 0.8 + hash(nd + 4) * 0.5), wy(wn), (0.28 + hash(nd + 5) * 0.2) * u, nd);
      }
    }
  }

  function daySign(side, y, h, name, col) {
    var cx = sideX(side, 1.48), cy = y + h / 2;
    var size = Math.max(14, 0.27 * u);
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(side < 0 ? -Math.PI / 2 : Math.PI / 2);
    ctx.font = 'italic 900 ' + size + 'px ' + Art.FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var tw = Math.min(h - 0.5 * u, ctx.measureText(name).width + 0.3 * u);
    ctx.fillStyle = 'rgba(40,24,8,0.3)'; Art.rr(ctx, -tw / 2 + 0.03 * u, -0.2 * u + 0.04 * u, tw, 0.44 * u, 0.06 * u); ctx.fill();
    ctx.fillStyle = col; Art.rr(ctx, -tw / 2, -0.22 * u, tw, 0.44 * u, 0.06 * u); ctx.fill();
    ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = Math.max(1.5, 0.03 * u); Art.rr(ctx, -tw / 2 + 0.03 * u, -0.19 * u, tw - 0.06 * u, 0.38 * u, 0.04 * u); ctx.stroke();
    ctx.fillStyle = col === '#e8b81a' ? '#2a1a04' : '#ffffff'; ctx.fillText(name, 0, 0.015 * u, tw - 0.2 * u);
    ctx.restore();
  }

  /* ---- roads ---- */
  function roadMurram(dist, lo, hi) {
    var g = ctx.createLinearGradient(roadX, 0, roadX + roadW, 0);
    g.addColorStop(0, '#8c4a2c'); g.addColorStop(0.5, '#a65836'); g.addColorStop(1, '#8c4a2c');
    ctx.fillStyle = g; ctx.fillRect(roadX, -20, roadW, H + 40);
    ctx.globalAlpha = 0.9; scrollFill(murramPat, roadX, roadW, dist); ctx.globalAlpha = 1;
    var wpMin = Math.max(dist - (H - py) / u - 1, lo - 2), wpMax = Math.min(dist + py / u + 1, hi + 2), j, y, l;
    /* worn wheel tracks, two per lane, with a gentle wander */
    for (l = 0; l < NLN; l++) {
      for (j = Math.floor(wpMin / 1.5) - 1; j * 1.5 < wpMax; j++) {
        var wob = (hash(j * 3 + l * 17) - 0.5) * 0.06;
        y = wy(j * 1.5 + 1.5);
        ctx.fillStyle = 'rgba(70,26,10,0.2)';
        ctx.fillRect(roadX + (l + 0.28 + wob) * u, y, 0.11 * u, 1.5 * u + 1);
        ctx.fillRect(roadX + (l + 0.64 + wob) * u, y, 0.11 * u, 1.5 * u + 1);
        ctx.fillStyle = 'rgba(235,190,150,0.1)';
        ctx.fillRect(roadX + (l + 0.28 + wob) * u, y, 0.02 * u, 1.5 * u + 1);
      }
    }
    /* faint pale scuffs between the lanes, never bright paint */
    ctx.fillStyle = 'rgba(236,196,156,0.3)';
    for (l = 1; l < NLN; l++) {
      for (j = Math.floor(wpMin / 2); j * 2 < wpMax; j++) ctx.fillRect(roadX + l * u - 0.02 * u, wy(j * 2 + 0.8), 0.04 * u, 0.8 * u);
    }
    /* loose stones and darker patches */
    for (j = Math.floor(wpMin / 2.3) - 1; j * 2.3 < wpMax; j++) {
      var sx = roadX + (0.1 + hash(j * 11 + 2) * (NLN - 0.2)) * u, sy2 = wy(j * 2.3 + hash(j * 5 + 3) * 2), sr = (0.03 + hash(j * 7 + 4) * 0.05) * u;
      ctx.fillStyle = 'rgba(40,18,8,0.25)'; Art.circ(ctx, sx + sr * 0.3, sy2 + sr * 0.3, sr); ctx.fill();
      ctx.fillStyle = hash(j + 9) > 0.5 ? '#c9a27c' : '#7c4430'; Art.circ(ctx, sx, sy2, sr); ctx.fill();
    }
    /* road edge: a low berm with a lit crest */
    ctx.fillStyle = '#7a3e24'; ctx.fillRect(roadX, -20, 0.1 * u, H + 40); ctx.fillRect(roadX + roadW - 0.1 * u, -20, 0.1 * u, H + 40);
    ctx.fillStyle = 'rgba(240,190,140,0.5)'; ctx.fillRect(roadX + 0.1 * u, -20, 0.03 * u, H + 40); ctx.fillRect(roadX + roadW - 0.13 * u, -20, 0.03 * u, H + 40);
  }
  function roadTarmac(dist, speedF, town, lo, hi) {
    var g = ctx.createLinearGradient(roadX, 0, roadX + roadW, 0);
    g.addColorStop(0, '#5d6168'); g.addColorStop(0.5, '#6c7078'); g.addColorStop(1, '#5d6168');
    ctx.fillStyle = g; ctx.fillRect(roadX, -20, roadW, H + 40);
    ctx.globalAlpha = 0.55; scrollFill(tarmacDPat, roadX, roadW, dist); ctx.globalAlpha = 1;
    var wpMin = Math.max(dist - (H - py) / u - 1, lo - 2), wpMax = Math.min(dist + py / u + 1, hi + 2), j, l;
    /* old patches */
    for (j = Math.floor(wpMin / 7) - 1; j * 7 < wpMax; j++) {
      if (hash(j * 19 + 4) > 0.45) continue;
      ctx.fillStyle = 'rgba(25,25,30,0.2)';
      ctx.fillRect(roadX + (0.1 + hash(j * 3 + 1) * (NLN - 1)) * u, wy(j * 7 + hash(j + 2) * 5), (0.6 + hash(j * 5) * 0.6) * u, (0.8 + hash(j * 11) * 0.8) * u);
    }
    var period = 2.2, len = 0.85 + speedF * 0.5;
    ctx.fillStyle = 'rgba(250,250,245,0.92)';
    for (l = 1; l < NLN; l++) {
      for (j = Math.floor(wpMin / period); j * period < wpMax; j++) ctx.fillRect(roadX + l * u - 0.028 * u, wy(j * period + len), 0.056 * u, len * u);
    }
    ctx.fillStyle = town ? '#f2f2ec' : '#e2b91c';
    ctx.fillRect(roadX + 0.06 * u, -20, 0.05 * u, H + 40);
    ctx.fillRect(roadX + roadW - 0.11 * u, -20, 0.05 * u, H + 40);
  }

  function tripLayer(ch, dist, speedF, lo, hi) {
    if (ch === 'm') { countrySides(dist, lo, hi, 'm'); roadMurram(dist, lo, hi); }
    else if (trip.area === 'town') { drawSides(dist, '#ffffff', lo, hi); roadTarmac(dist, speedF, true, lo, hi); }
    else { countrySides(dist, lo, hi, 't'); roadTarmac(dist, speedF, false, lo, hi); }
  }

  /* where the surface changes: crumbled tarmac lip, dirt tracked onto the tarmac, washboard on the murram side */
  function drawTransition(dist, sp) {
    var B = sp.a, ys = sy(B - dist);
    if (ys < -3 * u || ys > H + 3 * u) return;
    var sgn = sp.ch === 't' ? 1 : -1;   /* +1: tarmac lies ahead (higher world distance) */
    function band(a, b, col) {
      ctx.fillStyle = col;
      ctx.fillRect(roadX, sgn > 0 ? ys - b * u : ys + a * u, roadW, (b - a) * u);
    }
    var i, k, x;
    /* washboard ridges on the dirt side */
    for (i = 0; i < 5; i++) {
      var d0 = 0.15 + i * 0.26;
      ctx.fillStyle = 'rgba(60,24,10,0.32)';
      ctx.fillRect(roadX, sgn > 0 ? ys + (d0) * u : ys - (d0 + 0.07) * u, roadW, 0.07 * u);
      ctx.fillStyle = 'rgba(240,200,160,0.2)';
      ctx.fillRect(roadX, sgn > 0 ? ys + (d0 + 0.07) * u : ys - (d0 + 0.09) * u, roadW, 0.02 * u);
    }
    /* dirt tracked onto the tarmac */
    for (i = 0; i < 26; i++) {
      var f = hash(Math.floor(B) * 3 + i * 7 + 1), dd = hash(i * 13 + Math.floor(B) + 2) * 0.9;
      ctx.fillStyle = 'rgba(170,96,56,' + (0.34 * (1 - dd / 0.9)).toFixed(2) + ')';
      ctx.beginPath(); ctx.ellipse(roadX + f * roadW, ys - sgn * (0.2 + dd) * u, (0.08 + f * 0.16) * u, 0.05 * u, 0, 0, Math.PI * 2); ctx.fill();
    }
    /* the tarmac lip: dark edge, pale crumbled face, ragged teeth into the dirt */
    band(0, 0.14, '#3c3f45');
    band(0.14, 0.18, 'rgba(210,214,224,0.55)');
    for (x = 0; x < roadW; x += 0.17 * u) {
      k = hash(Math.floor(x / u * 6) + Math.floor(B) * 5);
      ctx.fillStyle = '#464a50';
      ctx.fillRect(roadX + x, sgn > 0 ? ys + 0.0 * u : ys - (0.06 + k * 0.06) * u, 0.15 * u, (0.04 + k * 0.06) * u);
    }
    /* side verge marker posts: a pair of white stones at the boundary */
    for (i = 0; i < 2; i++) {
      var px = i ? roadX + roadW + 0.28 * u : roadX - 0.28 * u;
      ctx.fillStyle = 'rgba(30,20,6,0.3)'; Art.circ(ctx, px + 0.03 * u, ys + 0.03 * u, 0.1 * u); ctx.fill();
      ctx.fillStyle = '#f2efe6'; Art.circ(ctx, px, ys, 0.09 * u); ctx.fill();
      ctx.fillStyle = '#d9362b'; Art.circ(ctx, px, ys, 0.045 * u); ctx.fill();
    }
  }

  function drawTripWorld(dist, speedF) {
    var spans = surfSpans(), wpMin = dist - (H - py) / u - 1, wpMax = dist + py / u + 1, i, sp;
    for (i = 0; i < spans.length; i++) {
      sp = spans[i];
      if (sp.b < wpMin - 1 || sp.a > wpMax + 1) continue;
      var yTop = sp.b === Infinity ? -40 : Math.floor(sy(sp.b - dist)), yBot = sp.a === -Infinity ? H + 40 : Math.ceil(sy(sp.a - dist));
      ctx.save();
      ctx.beginPath(); ctx.rect(-10, yTop, W + 20, yBot - yTop); ctx.clip();
      tripLayer(sp.ch, dist, speedF, sp.a, sp.b);
      ctx.restore();
    }
    for (i = 1; i < spans.length; i++) { if (spans[i].a > wpMin - 2 && spans[i].a < wpMax + 2) drawTransition(dist, spans[i]); }
  }

  /* ---- yield zones: scenery only. People stay on the verge, animals and carts outside the lanes ---- */
  function signPicto(kind, x, y, r) {
    ctx.fillStyle = '#16120a'; ctx.strokeStyle = '#16120a'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1, r * 0.09);
    var i;
    if (kind === 'herd') {
      ctx.beginPath(); ctx.ellipse(x + r * 0.05, y, r * 0.62, r * 0.32, 0, 0, Math.PI * 2); ctx.fill();
      Art.circ(ctx, x - r * 0.62, y - r * 0.12, r * 0.2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - r * 0.45, y + r * 0.2); ctx.lineTo(x - r * 0.45, y + r * 0.6); ctx.moveTo(x - r * 0.2, y + r * 0.25); ctx.lineTo(x - r * 0.2, y + r * 0.6);
      ctx.moveTo(x + r * 0.35, y + r * 0.25); ctx.lineTo(x + r * 0.35, y + r * 0.6); ctx.moveTo(x + r * 0.6, y + r * 0.2); ctx.lineTo(x + r * 0.6, y + r * 0.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + r * 0.65, y - r * 0.1); ctx.lineTo(x + r * 0.85, y + r * 0.2); ctx.stroke();
    } else if (kind === 'small') {
      ctx.beginPath(); ctx.ellipse(x, y + r * 0.1, r * 0.42, r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
      Art.circ(ctx, x - r * 0.3, y - r * 0.34, r * 0.18); ctx.fill();
      Art.poly(ctx, [[x + r * 0.35, y - r * 0.1], [x + r * 0.75, y - r * 0.5], [x + r * 0.5, y + r * 0.15]]); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - r * 0.1, y + r * 0.4); ctx.lineTo(x - r * 0.1, y + r * 0.7); ctx.moveTo(x + r * 0.15, y + r * 0.4); ctx.lineTo(x + r * 0.15, y + r * 0.7); ctx.stroke();
    } else if (kind === 'cart') {
      ctx.fillRect(x - r * 0.2, y - r * 0.2, r * 0.8, r * 0.36);
      Art.circ(ctx, x + r * 0.05, y + r * 0.32, r * 0.22); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - r * 0.2, y); ctx.lineTo(x - r * 0.8, y + r * 0.2); ctx.stroke();
      Art.circ(ctx, x - r * 0.75, y - r * 0.2, r * 0.13); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - r * 0.75, y - r * 0.07); ctx.lineTo(x - r * 0.75, y + r * 0.25); ctx.stroke();
    } else if (kind === 'school') {
      for (i = -1; i <= 1; i += 2) {
        var s = i < 0 ? 1 : 0.8, px = x + i * r * 0.28, py2 = y + (i < 0 ? 0 : r * 0.1);
        Art.circ(ctx, px, py2 - r * 0.38 * s, r * 0.14 * s); ctx.fill();
        Art.poly(ctx, [[px - r * 0.15 * s, py2 + r * 0.25 * s], [px + r * 0.15 * s, py2 + r * 0.25 * s], [px + r * 0.1 * s, py2 - r * 0.2 * s], [px - r * 0.1 * s, py2 - r * 0.2 * s]]); ctx.fill();
      }
    } else if (kind === 'bump') {
      ctx.beginPath(); ctx.moveTo(x - r * 0.8, y + r * 0.35); ctx.lineTo(x - r * 0.45, y + r * 0.35); ctx.quadraticCurveTo(x, y - r * 0.5, x + r * 0.45, y + r * 0.35); ctx.lineTo(x + r * 0.8, y + r * 0.35);
      ctx.lineWidth = Math.max(2, r * 0.2); ctx.stroke();
    } else if (kind === 'market') {
      Art.poly(ctx, [[x - r * 0.7, y - r * 0.05], [x + r * 0.7, y - r * 0.05], [x + r * 0.5, y - r * 0.5], [x - r * 0.5, y - r * 0.5]]); ctx.fill();
      ctx.fillRect(x - r * 0.6, y + r * 0.2, r * 1.2, r * 0.14);
      ctx.beginPath(); ctx.moveTo(x - r * 0.55, y - r * 0.05); ctx.lineTo(x - r * 0.55, y + r * 0.6); ctx.moveTo(x + r * 0.55, y - r * 0.05); ctx.lineTo(x + r * 0.55, y + r * 0.6); ctx.stroke();
      for (i = 0; i < 3; i++) { Art.circ(ctx, x - r * 0.3 + i * r * 0.3, y + r * 0.1, r * 0.1); ctx.fill(); }
    }
  }
  function roadSign(x, y, kind) {
    var r = 0.24 * u;
    ctx.fillStyle = 'rgba(30,20,6,0.32)'; Art.circ(ctx, x + 0.08 * u, y + 0.1 * u, r * 1.05); ctx.fill();
    if (kind === 'school' || kind === 'bump') {
      var tri = [[x, y - r * 1.5], [x + r * 1.45, y + r * 1.05], [x - r * 1.45, y + r * 1.05]];
      ctx.fillStyle = '#d92b2b'; Art.poly(ctx, tri); ctx.fill();
      var ti = [[x, y - r * 1.05], [x + r * 1.05, y + r * 0.8], [x - r * 1.05, y + r * 0.8]];
      ctx.fillStyle = '#fffbe8'; Art.poly(ctx, ti); ctx.fill();
      signPicto(kind, x, y + r * 0.1, r * 0.8);
    } else {
      ctx.fillStyle = '#16120a'; Art.poly(ctx, [[x, y - r * 1.55], [x + r * 1.55, y], [x, y + r * 1.55], [x - r * 1.55, y]]); ctx.fill();
      ctx.fillStyle = '#ffd21f'; Art.poly(ctx, [[x, y - r * 1.4], [x + r * 1.4, y], [x, y + r * 1.4], [x - r * 1.4, y]]); ctx.fill();
      signPicto(kind, x, y, r * 0.8);
    }
  }
  function zebra(at) {
    var y = wy(at + 1.0), h = 1.0 * u;
    ctx.fillStyle = 'rgba(250,250,245,0.92)';
    for (var x = roadX + 0.14 * u; x < roadX + roadW - 0.2 * u; x += 0.4 * u) ctx.fillRect(x, y, 0.24 * u, h);
  }
  function speedBump(at) {
    var y = wy(at + 0.55), h = 0.55 * u;
    ctx.save(); ctx.beginPath(); ctx.rect(roadX, y, roadW, h); ctx.clip();
    ctx.fillStyle = '#ffcf1a'; ctx.fillRect(roadX, y, roadW, h);
    ctx.fillStyle = '#17140c';
    var sw = 0.3 * u;
    for (var x = roadX - h; x < roadX + roadW + h; x += sw * 2) { Art.poly(ctx, [[x, y + h], [x + sw, y + h], [x + sw + h * 0.6, y], [x + h * 0.6, y]]); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(roadX, y, roadW, Math.max(1.5, 0.04 * u));
    ctx.fillStyle = 'rgba(30,20,6,0.4)'; ctx.fillRect(roadX, y + h, roadW, Math.max(2, 0.07 * u));
  }
  function stall(side, o, y, seed) {
    var cols = ['#e0552e', '#f0b020', '#4aa84a', '#d02a5a', '#8a3fa0'], k;
    ctx.fillStyle = 'rgba(30,20,6,0.3)'; sideRect(side, o + 0.04, o + 0.52, y + 0.05 * u, 0.86 * u);
    ctx.fillStyle = '#9a6a38'; sideRect(side, o, o + 0.48, y, 0.82 * u);
    for (k = 0; k < 6; k++) {
      ctx.fillStyle = cols[Math.floor(hash(seed + k) * cols.length)];
      Art.circ(ctx, sideX(side, o + 0.1 + (k % 2) * 0.26), y + (0.12 + Math.floor(k / 2) * 0.25) * u, 0.075 * u); ctx.fill();
    }
    var tc = DPAINT[Math.floor(hash(seed + 9) * DPAINT.length)];
    for (k = 0; k < 4; k++) { ctx.fillStyle = k % 2 ? '#f6f2e8' : tc; ctx.globalAlpha = 0.92; sideRect(side, o + 0.48, o + 0.76, y - 0.02 * u + k * 0.21 * u, 0.21 * u); }
    ctx.globalAlpha = 1;
  }
  function pickup(side, o, y) {
    var x = sideX(side, o), w = 0.52 * u, l = 1.1 * u;
    ctx.fillStyle = 'rgba(30,20,6,0.35)'; Art.rr(ctx, x - w / 2 + 0.04 * u, y - l / 2 + 0.05 * u, w, l, 0.08 * u); ctx.fill();
    ctx.fillStyle = '#e9ebf0'; Art.rr(ctx, x - w / 2, y - l / 2, w, 0.4 * l, 0.08 * u); ctx.fill();
    ctx.fillStyle = '#0b1830'; Art.poly(ctx, [[x - w * 0.4, y - l * 0.27], [x + w * 0.4, y - l * 0.27], [x + w * 0.36, y - l * 0.12], [x - w * 0.36, y - l * 0.12]]); ctx.fill();
    ctx.fillStyle = '#3a6fb0'; Art.rr(ctx, x - w / 2, y - l * 0.1, w, 0.6 * l, 0.04 * u); ctx.fill();
    ctx.fillStyle = '#1c3a66'; ctx.fillRect(x - w * 0.42, y - l * 0.06, w * 0.84, l * 0.52);
    var cc = ['#e0a02e', '#4aa84a', '#d9362b'];
    for (var i = 0; i < 4; i++) { ctx.fillStyle = cc[i % 3]; Art.rr(ctx, x - w * 0.38 + (i % 2) * w * 0.4, y - l * 0.03 + Math.floor(i / 2) * l * 0.22, w * 0.34, l * 0.18, 0.02 * u); ctx.fill(); }
    ctx.fillStyle = '#ff2a2a'; ctx.fillRect(x - w * 0.45, y + l * 0.48, w * 0.2, 0.03 * u); ctx.fillRect(x + w * 0.25, y + l * 0.48, w * 0.2, 0.03 * u);
  }

  function drawZone(z, dist) {
    var at = z.at, span = z.span || 6, seed = Math.floor(at * 10), i, side, sd, so, kind = z.kind;
    var maxO = roadX / u;
    /* warning signs, one on each verge, about 14 units before the zone */
    for (side = -1; side <= 1; side += 2) roadSign(sideX(side, 0.7), wy(at - 14), kind);
    if (maxO < 0.3) return;
    var cols = ['#3a7ad9', '#e0552e', '#f0d030', '#2e8b4a', '#d02a5a', '#8a3fa0'];
    if (kind === 'bump') { speedBump(at); return; }
    if (kind === 'herd') {
      for (side = -1; side <= 1; side += 2) {
        var n = 3 + (side < 0 ? 0 : 1);
        for (i = 0; i < n; i++) {
          var w = at + span * (0.1 + 0.8 * (i + hash(seed + i * 3 + side)) / n), o = 0.4 + hash(seed + i * 7 + side * 5) * 0.55, kk = Math.floor(hash(seed + i * 11) * 4), rot = (hash(seed + i * 13 + side) - 0.5) * 2.6;
          if (i % 3 === 2) sheepAt(sideX(side, o), wy(w), rot); else if (i % 3 === 1) goatAt(sideX(side, o), wy(w), rot, kk); else cowAt(sideX(side, o), wy(w), rot, kk);
        }
      }
      personStick(sideX(-1, 0.95), wy(at + span * 0.45), '#c8f02a', -1);
      return;
    }
    if (kind === 'small') {
      side = hash(seed) < 0.5 ? -1 : 1;
      ctx.fillStyle = 'rgba(190,140,90,0.55)'; sideRect(side, 1.0, 2.2, wy(at + span), span * u);
      roofBlock(sideX(side, 1.3), sideX(side, 2.3), wy(at + span * 0.8), 1.3 * u, MABATI[Math.floor(hash(seed + 2) * MABATI.length)], 1, 1);
      for (i = 0; i < 6; i++) chickenAt(sideX(side, 0.4 + hash(seed + i * 3) * 0.55), wy(at + span * (0.1 + hash(seed + i * 5) * 0.8)), (hash(seed + i * 7) - 0.5) * 6, i);
      dogAt(sideX(side, 0.85), wy(at + span * 0.3), 0.6 * (side < 0 ? 1 : -1));
      personAt(sideX(side, 1.0), wy(at + span * 0.55), '#e0552e', 0.85, 0);
      return;
    }
    if (kind === 'cart') {
      side = hash(seed) < 0.5 ? -1 : 1;
      var murr = surfAt(at) === 'm', cy = wy(at + span * 0.5);
      if (murr) {
        donkeyAt(sideX(side, 0.52), cy - 0.55 * u);
        ctx.strokeStyle = '#6a4a28'; ctx.lineWidth = Math.max(1.5, 0.03 * u);
        ctx.beginPath(); ctx.moveTo(sideX(side, 0.46), cy - 0.4 * u); ctx.lineTo(sideX(side, 0.46), cy - 0.1 * u); ctx.moveTo(sideX(side, 0.58), cy - 0.4 * u); ctx.lineTo(sideX(side, 0.58), cy - 0.1 * u); ctx.stroke();
        ctx.fillStyle = 'rgba(30,20,6,0.3)'; sideRect(side, 0.34, 0.76, cy - 0.1 * u + 0.04 * u, 0.7 * u);
        ctx.fillStyle = '#8a5a2b'; sideRect(side, 0.32, 0.72, cy - 0.1 * u, 0.7 * u);
        ctx.fillStyle = '#6a4220'; for (i = 0; i < 3; i++) sideRect(side, 0.32, 0.72, cy + (0.04 + i * 0.2) * u, 0.025 * u);
        ctx.fillStyle = '#e8dcc0'; Art.rr(ctx, Math.min(sideX(side, 0.4), sideX(side, 0.64)), cy + 0.08 * u, 0.24 * u, 0.4 * u, 0.05 * u); ctx.fill();
        ctx.fillStyle = '#16161e'; sideRect(side, 0.26, 0.32, cy + 0.15 * u, 0.28 * u); sideRect(side, 0.72, 0.78, cy + 0.15 * u, 0.28 * u);
        personAt(sideX(side, 1.0), cy - 0.2 * u, '#3a7ad9', 0.85, 0);
      } else {
        ctx.fillStyle = 'rgba(30,20,6,0.3)'; sideRect(side, 0.4, 0.78, cy + 0.04 * u, 0.55 * u);
        ctx.fillStyle = '#2f6a9a'; sideRect(side, 0.38, 0.74, cy, 0.55 * u);
        ctx.fillStyle = '#e0a02e'; sideRect(side, 0.42, 0.7, cy + 0.04 * u, 0.2 * u);
        ctx.fillStyle = '#4aa84a'; sideRect(side, 0.42, 0.7, cy + 0.28 * u, 0.2 * u);
        ctx.fillStyle = '#16161e'; sideRect(side, 0.32, 0.38, cy + 0.12 * u, 0.28 * u); sideRect(side, 0.74, 0.8, cy + 0.12 * u, 0.28 * u);
        ctx.strokeStyle = '#2a2a30'; ctx.lineWidth = Math.max(1.5, 0.035 * u);
        ctx.beginPath(); ctx.moveTo(sideX(side, 0.46), cy + 0.55 * u); ctx.lineTo(sideX(side, 0.46), cy + 0.78 * u); ctx.moveTo(sideX(side, 0.66), cy + 0.55 * u); ctx.lineTo(sideX(side, 0.66), cy + 0.78 * u); ctx.stroke();
        personAt(sideX(side, 0.56), cy + 0.9 * u, '#e0552e', 0.85, 0);
      }
      return;
    }
    if (kind === 'school') {
      zebra(at);
      var uni = ['#2a4fa0', '#a02a3a', '#2a8a4a'];
      for (side = -1; side <= 1; side += 2) {
        /* the marked waiting line lies along the verge; the children stand behind it, farther from the road */
        ctx.fillStyle = '#fff2a0'; sideRect(side, 0.58, 0.64, wy(at + 4.2), 4.4 * u);
        for (i = 0; i < 4; i++) personAt(sideX(side, 0.82 + hash(seed + i * 5 + side) * 0.3), wy(at + 0.3 + i * 0.95 + hash(seed + i) * 0.3), uni[(i + (side < 0 ? 0 : 1)) % 3], 0.68, 0);
      }
      /* the crossing warden stands on the verge holding a round slow sign toward the road */
      var wx = sideX(1, 0.9), wyy = wy(at + 0.3);
      ctx.strokeStyle = '#d8d8d8'; ctx.lineWidth = Math.max(1.5, 0.03 * u);
      ctx.beginPath(); ctx.moveTo(wx - 0.1 * u, wyy); ctx.lineTo(sideX(1, 0.56), wyy - 0.04 * u); ctx.stroke();
      personAt(wx, wyy, '#c8f02a', 0.85, 0);
      var rx = sideX(1, 0.54), ry = wyy - 0.06 * u;
      ctx.fillStyle = 'rgba(30,20,6,0.32)'; Art.circ(ctx, rx + 0.03 * u, ry + 0.04 * u, 0.17 * u); ctx.fill();
      ctx.fillStyle = '#d92b2b'; Art.circ(ctx, rx, ry, 0.17 * u); ctx.fill();
      ctx.fillStyle = '#fffbe8'; Art.circ(ctx, rx, ry, 0.12 * u); ctx.fill();
      ctx.fillStyle = '#16120a'; Art.circ(ctx, rx - 0.035 * u, ry, 0.03 * u); ctx.fill(); Art.circ(ctx, rx + 0.035 * u, ry + 0.01 * u, 0.025 * u); ctx.fill();
      return;
    }
    if (kind === 'market') {
      for (side = -1; side <= 1; side += 2) {
        var ns = Math.max(2, Math.floor(span / 2.2));
        for (i = 0; i < ns; i++) {
          sd = seed + i * 17 + side * 3;
          var sw = at + 0.4 + i * (span - 1.4) / Math.max(1, ns - 1);
          if (side > 0 && i === 1 && ns > 2) continue;   /* the right verge keeps a gap for the parked pickup */
          stall(side, 0.5 + (side < 0 ? 0 : 0.0), wy(sw + 0.9), sd);
          for (var k = 0; k < 2; k++) personAt(sideX(side, 1.5 + hash(sd + k) * 0.35), wy(sw + 0.2 + k * 0.5), cols[Math.floor(hash(sd + k * 5) * cols.length)], 0.8, 0);
        }
        for (i = 0; i < 4; i++) personAt(sideX(side, 0.36 + hash(seed + i * 3 + side) * 0.18), wy(at + 0.6 + i * (span - 1.2) / 3 + (side > 0 ? 0.35 : 0)), cols[(i + (side > 0 ? 3 : 0)) % cols.length], 0.8, 0);
      }
      var pw = at + span * 0.5;
      pickup(1, 0.82, wy(pw));
      personAt(sideX(1, 0.42), wy(pw - 0.7), '#f0d030', 0.8, 0);
      personAt(sideX(1, 1.28), wy(pw - 0.9), '#2e8b4a', 0.8, 0);
      return;
    }
  }
  /* =====================================================================================================
     Phase 8 (revision 8.1): rural narrowings. Scenery only: the lane count that matters is in the sim.
     One pinch, in trip units: sign at p - warn, taper p to p + taper (the right-hand lane is hatched but still
     drivable), then the lane is hatched verge to the widening (the run-off first, where the hatching is bold), and a
     small "lane opens" sign at the widening. Beside it one of three fictional pieces of scenery: a narrow bridge, a
     road cutting or a market street. lit = the second pass over the night darkness (signs, hatching, chevrons only).
     ===================================================================================================== */
  var pinchSeen = [];
  function hatch(x0, x1, yTop, yBot, gap, lw, col) {
    /* diagonal bars leaning toward the road, clipped to the strip */
    ctx.save(); ctx.beginPath(); ctx.rect(x0, yTop, x1 - x0, yBot - yTop); ctx.clip();
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'butt';
    var w = x1 - x0, k0 = Math.floor((yTop - w) / gap) - 1, k1 = Math.ceil(yBot / gap) + 1, off = ((cd * u) % gap + gap) % gap;
    ctx.beginPath();
    for (var k = k0; k <= k1; k++) { var y = k * gap + off; ctx.moveTo(x0 - 2, y + w + 2); ctx.lineTo(x1 + 2, y - 2); }
    ctx.stroke(); ctx.restore();
  }
  function chevronBoard(x, y, s, glow) {
    /* a yellow board with a black chevron pointing left (toward the lanes that remain) */
    if (glow) Art.drawGlow(ctx, '#ffd21f', x, y, 1.1 * s, 1.1 * s, 0.35);
    ctx.fillStyle = 'rgba(30,20,6,0.35)'; Art.rr(ctx, x - 0.5 * s + 0.05 * s, y - 0.32 * s + 0.06 * s, s, 0.64 * s, 0.08 * s); ctx.fill();
    ctx.fillStyle = '#ffd21f'; Art.rr(ctx, x - 0.5 * s, y - 0.32 * s, s, 0.64 * s, 0.08 * s); ctx.fill();
    ctx.fillStyle = '#16120a';
    for (var i = 0; i < 2; i++) {
      var cx = x + (i ? 0.2 : -0.14) * s;
      Art.poly(ctx, [[cx - 0.2 * s, y], [cx + 0.02 * s, y - 0.24 * s], [cx + 0.14 * s, y - 0.24 * s], [cx - 0.08 * s, y], [cx + 0.14 * s, y + 0.24 * s], [cx + 0.02 * s, y + 0.24 * s]]); ctx.fill();
    }
  }
  function narrowSign(x, y, widen, glow) {
    var r = 0.27 * u;
    if (glow) Art.drawGlow(ctx, widen ? '#bfe8ff' : '#ffd21f', x, y, 2.2 * r, 2.2 * r, 0.4);
    ctx.fillStyle = 'rgba(30,20,6,0.32)'; Art.circ(ctx, x + 0.08 * u, y + 0.1 * u, r * 1.05); ctx.fill();
    if (widen) {
      /* a small blue plate: two lane arrows become three */
      ctx.fillStyle = '#fffdf4'; Art.rr(ctx, x - r * 1.05, y - r * 1.05, r * 2.1, r * 2.1, r * 0.25); ctx.fill();
      ctx.fillStyle = '#1f6fb5'; Art.rr(ctx, x - r * 0.92, y - r * 0.92, r * 1.84, r * 1.84, r * 0.18); ctx.fill();
      ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = Math.max(2, r * 0.2); ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - r * 0.5, y + r * 0.6); ctx.lineTo(x - r * 0.5, y - r * 0.6);
      ctx.moveTo(x, y + r * 0.6); ctx.lineTo(x, y - r * 0.6);
      ctx.moveTo(x, y + r * 0.1); ctx.lineTo(x + r * 0.5, y - r * 0.3); ctx.lineTo(x + r * 0.5, y - r * 0.6);
      ctx.stroke();
      return;
    }
    /* a yellow diamond: the right-hand edge line bends in toward the left one */
    ctx.fillStyle = '#16120a'; Art.poly(ctx, [[x, y - r * 1.55], [x + r * 1.55, y], [x, y + r * 1.55], [x - r * 1.55, y]]); ctx.fill();
    ctx.fillStyle = '#ffd21f'; Art.poly(ctx, [[x, y - r * 1.4], [x + r * 1.4, y], [x, y + r * 1.4], [x - r * 1.4, y]]); ctx.fill();
    ctx.strokeStyle = '#16120a'; ctx.lineWidth = Math.max(2, r * 0.22); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x - r * 0.38, y + r * 0.75); ctx.lineTo(x - r * 0.38, y - r * 0.75);
    ctx.moveTo(x + r * 0.5, y + r * 0.75); ctx.lineTo(x + r * 0.5, y + r * 0.25); ctx.lineTo(x + r * 0.08, y - r * 0.2); ctx.lineTo(x + r * 0.08, y - r * 0.75);
    ctx.stroke();
  }
  function pinchScenery(pn, a, b, wpMin, wpMax) {
    var maxO = roadX / u, si, side, j, y, lo = Math.max(a, wpMin), hi = Math.min(b, wpMax);
    if (maxO < 0.3 || hi <= lo) return;
    var yTop = wy(hi), hgt = (hi - lo) * u;
    if (pn.art === 'bridge') {
      /* a narrow bridge: a river crosses under the road, with a rail and posts on both edges */
      var ra = Math.max(lo, a + 4), rb = Math.min(hi, b - 4);
      for (si = 0; si < 2; si++) {
        side = si ? 1 : -1;
        if (rb > ra) {
          ctx.fillStyle = '#6b4a2a'; sideRect(side, 0, maxO + 0.5, wy(rb) - 0.18 * u, (rb - ra) * u + 0.36 * u);
          ctx.fillStyle = '#3f7fa6'; sideRect(side, 0, maxO + 0.5, wy(rb), (rb - ra) * u);
          ctx.fillStyle = 'rgba(200,235,255,0.35)';
          for (j = Math.floor(ra / 1.7); j * 1.7 < rb; j++) { if (j * 1.7 > ra && j * 1.7 + 0.2 < rb) sideRect(side, 0.3 + hash(j * 7 + si) * (maxO - 0.2), 0.9 + hash(j * 7 + si) * (maxO - 0.2), wy(j * 1.7 + 0.1), 0.05 * u); }
        }
        ctx.fillStyle = 'rgba(30,20,6,0.3)'; sideRect(side, 0.08, 0.2, yTop + 0.05 * u, hgt);
        ctx.fillStyle = '#d9d4c6'; sideRect(side, 0.02, 0.14, yTop, hgt);
        ctx.fillStyle = '#8f8a7c';
        for (j = Math.floor(lo / 2); j * 2 < hi; j++) { if (j * 2 >= lo) sideRect(side, 0, 0.18, wy(j * 2 + 0.3), 0.3 * u); }
      }
    } else if (pn.art === 'cutting') {
      /* a road cutting: earth banks rise on both sides, with rock steps and scrub on top */
      for (si = 0; si < 2; si++) {
        side = si ? 1 : -1;
        ctx.fillStyle = '#7a4326'; sideRect(side, 0, Math.min(maxO + 0.5, 1.5), yTop, hgt);
        ctx.fillStyle = '#93532f'; sideRect(side, 0.1, Math.min(maxO + 0.5, 1.05), yTop, hgt);
        ctx.fillStyle = '#a9643c'; sideRect(side, 0.1, Math.min(maxO + 0.5, 0.55), yTop, hgt);
        for (j = Math.floor(lo / 1.9); j * 1.9 < hi; j++) {
          y = wy(j * 1.9 + hash(j * 13 + si) * 1.2);
          if (j * 1.9 < lo) continue;
          ctx.fillStyle = 'rgba(40,18,8,0.28)'; Art.circ(ctx, sideX(side, 0.42 + hash(j * 5 + si * 3) * 0.5) + 0.03 * u, y + 0.03 * u, (0.07 + hash(j * 3) * 0.07) * u); ctx.fill();
          ctx.fillStyle = hash(j + si) > 0.5 ? '#c7b9a2' : '#8c7f6c'; Art.circ(ctx, sideX(side, 0.42 + hash(j * 5 + si * 3) * 0.5), y, (0.07 + hash(j * 3) * 0.07) * u); ctx.fill();
          if (maxO > 1.3 && hash(j * 17 + si) > 0.4) bushAt(sideX(side, 1.3 + hash(j * 23 + si) * 0.3), y, (0.16 + hash(j * 9) * 0.1) * u, j + si * 7);
        }
      }
    } else {
      /* a market street: stalls crowd both edges; people stay behind them, off the road and off the verge */
      for (si = 0; si < 2; si++) {
        side = si ? 1 : -1;
        ctx.fillStyle = '#b08a62'; sideRect(side, 0, Math.min(maxO + 0.5, 1.3), yTop, hgt);
        for (j = Math.floor(lo / 2.4); j * 2.4 < hi - 1.2; j++) {
          if (j * 2.4 < lo) continue;
          if (maxO > 0.95) stall(side, 0.32, wy(j * 2.4 + 1.6 + si * 0.9), j * 31 + si * 5 + 7);
          if (maxO > 1.5 && hash(j * 41 + si) > 0.35) personAt(sideX(side, 1.2 + hash(j * 3 + si) * 0.15), wy(j * 2.4 + 0.6 + si * 0.9), ['#e0552e', '#f0b020', '#3f6b8c', '#d02a5a'][j & 3], 0.72, 0);
        }
      }
    }
  }
  function drawPinches(dist, lit) {
    var LT = trip.lanes;
    if (!LT || !LT.pinches.length) return;
    var wpMin = dist - (H - py) / u - 1, wpMax = dist + py / u + 1, i, k;
    var xL = roadX + (NLN - 1) * u, xR = roadX + roadW, lw = Math.max(2, 0.06 * u);
    if (!lit) pinchSeen = [];
    for (i = 0; i < LT.pinches.length; i++) {
      var pn = LT.pinches[i], p = pn.at, q = pn.widens, sgn = p - LT.warn, te = p + LT.taper, re = te + LT.runoff;
      if (q + 3 < wpMin || sgn - 2 > wpMax) continue;
      var seen = { index: i, art: pn.art, sign: false, taper: false, verge: false, widen: false, chevrons: 0, lit: lit };
      var ch = surfAt((p + q) / 2);
      if (!lit) {
        /* the scenery of the pinch, beside the 2-lane stretch */
        pinchScenery(pn, te - 2, q + 1, wpMin, wpMax);
        /* from the end of the taper to the widening the ending lane is verge: ground first, then the hatching */
        var va = Math.max(te, wpMin), vb = Math.min(q, wpMax);
        if (vb > va) {
          ctx.fillStyle = ch === 'm' ? '#9c6238' : '#8f8a7a'; ctx.fillRect(xL, wy(vb), u, (vb - va) * u);
          ctx.fillStyle = 'rgba(30,20,6,0.3)'; ctx.fillRect(xL, wy(vb), u, (vb - va) * u);
          /* the new road edge beside the merge lane */
          ctx.fillStyle = ch === 'm' ? '#7a3e24' : '#e2b91c'; ctx.fillRect(xL - 0.03 * u, wy(vb), 0.06 * u, (vb - va) * u);
        }
      }
      /* hatching: light on the taper (the lane is still open), bold on the run-off, lighter on to the widening */
      var ta = Math.max(p, wpMin), tb = Math.min(te, wpMax);
      if (tb > ta) { hatch(xL + 0.05 * u, xR - 0.08 * u, wy(tb), wy(ta), 0.62 * u, lw, 'rgba(255,214,60,0.78)'); seen.taper = true; }
      var ha = Math.max(te, wpMin), hb = Math.min(re, wpMax);
      if (hb > ha) { hatch(xL + 0.05 * u, xR - 0.08 * u, wy(hb), wy(ha), 0.36 * u, lw * 1.25, 'rgba(255,224,90,0.95)'); seen.verge = true; }
      var ga = Math.max(re, wpMin), gb = Math.min(q, wpMax);
      if (gb > ga) { hatch(xL + 0.05 * u, xR - 0.08 * u, wy(gb), wy(ga), 0.52 * u, lw, 'rgba(255,224,90,0.72)'); seen.verge = true; }
      /* chevron boards down the outer edge of the taper, closing in, and a row of three across the lane end */
      for (k = 0; k < 4; k++) {
        var cw = p + (k + 0.5) * LT.taper / 4;
        if (cw < wpMin || cw > wpMax) continue;
        chevronBoard(xR - (0.3 + 0.13 * k) * u, wy(cw), 0.5 * u, lit); seen.chevrons++;
      }
      if (te > wpMin && te < wpMax) for (k = 0; k < 3; k++) { chevronBoard(xL + (0.2 + 0.3 * k) * u, wy(te + 0.25), 0.3 * u, lit); seen.chevrons++; }
      /* the warning sign on both verges, and the small lane-opens sign on the right at the widening */
      if (sgn > wpMin && sgn < wpMax) { narrowSign(sideX(1, 0.42), wy(sgn), false, lit); if (roadX / u > 0.6) narrowSign(sideX(-1, 0.42), wy(sgn), false, lit); seen.sign = true; }
      if (q > wpMin && q < wpMax) { narrowSign(sideX(1, 0.42), wy(q), true, lit); seen.widen = true; }
      if (!lit) pinchSeen.push(seen); else for (k = 0; k < pinchSeen.length; k++) if (pinchSeen[k].index === i) pinchSeen[k].lit = true;
    }
  }

  /* ---------- revision 8.2: overlap, lane O and the oncoming side (REV8-2-NITRO-OVERLAP 4.4, 6.3, 10.1) ----------
     Presentation only. Lane O is the strip one lane right of the legal lanes, past the centre line (Kenya drives on the
     left). On a vehicle that owns overlap a sliver of it shows at all times; while a burst runs it opens to the full lane
     and a second oncoming lane beyond it, where render-only oncoming traffic passes. That traffic comes from its own
     stream keyed on distance (MR.hash of an index), never from g.rng, and has no hitbox, fare or score. Lane O itself is
     always drawn clear. The centre line, lane O's edge, the pocket and the merge arrow are lit objects: drawn again over
     the night darkness at full strength. A divided stretch (h) has a median barrier and no lane O. */
  var ovOpen = 0, ovPan = 0, ovSeen = null;
  R.reducedFlash = false;
  function ovBlink(hz) { return R.reducedFlash || MR.reducedMotion ? true : Math.floor(t * hz * 2) % 2 === 0; }
  function ovDivided(g, w) {
    var dv = g.cfg.overlap ? g.cfg.overlap.blocked : [];
    for (var i = 0; i < dv.length; i++) if (dv[i][2] === 'divided' && w >= dv[i][0] && w < dv[i][1]) return true;
    return false;
  }
  function ovUpdate(g, dt) {
    var on = !!(g.ov && g.ov.phase !== 'off'), k = MR.reducedMotion ? 1 : Math.min(1, dt / 0.25);
    ovOpen += ((on ? 1 : 0) - ovOpen) * (MR.reducedMotion ? 1 : Math.min(1, k * 2.5));
    if (Math.abs(ovOpen - (on ? 1 : 0)) < 0.01) ovOpen = on ? 1 : 0;
    /* the camera eases right by half a lane over 0.25 s on a 4-lane road; a 3-lane road has room already */
    var want = on && NLN === 4 ? 1 : 0;
    ovPan = MR.reducedMotion ? want : (ovPan < want ? Math.min(want, ovPan + dt / 0.25) : Math.max(want, ovPan - dt / 0.25));
  }
  function drawStrip(g, dist, lit) {
    if (!g.cfg || !g.cfg.overlap || !trip) return;
    var xO = roadX + roadW, sw = (0.3 + 1.7 * ovOpen) * u, wpMin = dist - (H - py) / u - 1, wpMax = dist + py / u + 1, j, w;
    var ov = g.ov, on = !!(ov && ov.phase !== 'off'), night = (g.nightLevel || 0) > 0.02;
    if (!lit) ovSeen = { sliver: true, open: r1(ovOpen), centre: false, laneO: false, oncoming: 0, arrow: -1, pocket: false, divided: false, lit: false, pan: r1(ovPan * 0.5 * u) };
    else if (ovSeen) ovSeen.lit = true;
    ctx.save();
    ctx.beginPath(); ctx.rect(xO, -20, sw, H + 40); ctx.clip();
    if (!lit) {
      /* the other half of the road: tarmac, or murram with the far wheel track */
      for (j = Math.floor(wpMin / 5); j * 5 < wpMax; j++) {
        var ch = surfAt(j * 5 + 2.5);
        ctx.fillStyle = ch === 'm' ? '#a96f42' : (trip.area === 'town' ? '#55555c' : '#4c4d52');
        ctx.fillRect(xO, wy(j * 5 + 5), sw, 5 * u + 1);
        if (ch === 'm') { ctx.fillStyle = 'rgba(70,38,18,0.35)'; ctx.fillRect(xO + 1.25 * u, wy(j * 5 + 5), 0.22 * u, 5 * u + 1); ctx.fillRect(xO + 1.62 * u, wy(j * 5 + 5), 0.22 * u, 5 * u + 1); }
      }
      ovSeen.laneO = true;
      /* painted arrows in lane O pointing at the player (oncoming direction) */
      ctx.fillStyle = 'rgba(240,240,250,0.55)';
      for (j = Math.floor(wpMin / 9); j * 9 < wpMax; j++) {
        if (ovDivided(g, j * 9)) continue;
        var ax = xO + 0.5 * u, ay = wy(j * 9 + 3);
        Art.poly(ctx, [[ax - 0.06 * u, ay - 0.5 * u], [ax + 0.06 * u, ay - 0.5 * u], [ax + 0.06 * u, ay], [ax + 0.16 * u, ay], [ax, ay + 0.3 * u], [ax - 0.16 * u, ay], [ax - 0.06 * u, ay]]); ctx.fill();
      }
    }
    /* render-only oncoming traffic in the far oncoming lane, from its own stream: car k sits at world position k x 11 plus
       a hashed offset, minus its own travel (t x its speed), so it comes toward the player. The bodies are drawn under the
       night layer; their headlights are lit, so at night they are drawn again over it (lit pass, glow only). */
    if (ovOpen > 0.05) {
      var vOn = 6, shift = t * vOn, k0 = Math.floor((wpMin + shift) / 11) - 1, k1 = Math.ceil((wpMax + shift) / 11) + 1, SPR = ['boda_car', 'car', 'mpv', 'van'];
      for (var k = k0; k <= k1; k++) {
        var hk = hash(k * 7919 + 13);
        if (hk < 0.3) continue;
        var wk = k * 11 + hash(k * 31 + 7) * 6 - shift;
        if (wk < wpMin - 2 || wk > wpMax + 2 || ovDivided(g, wk)) continue;
        var ox = xO + 1.5 * u, oy = wy(wk);
        if (!lit) { drawSprite(sprites[SPR[Math.floor(hash(k * 13 + 1) * SPR.length)]] || sprites.van, ox, oy, Math.PI, 1); ovSeen.oncoming++; }
        /* headlight flash by day (steady with reduced flash), steady lamps at night; the clip keeps them off the legal lanes */
        if (lit ? night : (!night && hk > 0.85)) {
          var fl = night ? 0.6 : (ovBlink(2) ? 0.5 : 0);
          if (fl) { Art.drawGlow(ctx, '#fff6cc', ox - 0.15 * u, oy + 0.8 * u, 0.5 * u, 0.7 * u, fl); Art.drawGlow(ctx, '#fff6cc', ox + 0.15 * u, oy + 0.8 * u, 0.5 * u, 0.7 * u, fl); }
        }
      }
    }
    /* lit objects (drawn in both passes, at full strength): the centre line, lane O's edge glow, the pocket */
    for (j = Math.floor(wpMin / 2.2); j * 2.2 < wpMax; j++) {
      w = j * 2.2;
      if (ovDivided(g, w)) continue;
      ctx.fillStyle = surfAt(w) === 'm' ? 'rgba(255,240,200,0.75)' : '#f2f2f6';
      ctx.fillRect(xO - 0.03 * u, wy(w + 1.1), 0.06 * u, 1.1 * u);
    }
    ovSeen.centre = true;
    /* a divided stretch: the median barrier, no lane O */
    for (j = Math.floor(wpMin / 2); j * 2 < wpMax; j++) {
      if (!ovDivided(g, j * 2)) continue;
      ctx.fillStyle = '#b8b8bc'; ctx.fillRect(xO - 0.02 * u, wy(j * 2 + 2), sw, 2 * u + 1);
      ctx.fillStyle = '#e2b91c'; ctx.fillRect(xO + 0.04 * u, wy(j * 2 + 2), 0.06 * u, 2 * u + 1);
      ovSeen.divided = true;
    }
    if (on) {
      var eg = ctx.createLinearGradient(xO, 0, xO + 0.5 * u, 0);
      eg.addColorStop(0, 'rgba(255,170,40,0.45)'); eg.addColorStop(1, 'rgba(255,170,40,0)');
      ctx.fillStyle = eg; ctx.fillRect(xO, -20, 0.5 * u, H + 40);
      ctx.fillStyle = 'rgba(255,170,40,0.85)'; ctx.fillRect(xO + u - 0.04 * u, -20, 0.04 * u, H + 40);
      if (ov.phase === 'hold') {
        /* the pocket: a short hatched pull-off on lane O's inner edge beside the vehicle */
        hatch(xO + 0.02 * u, xO + 0.9 * u, py - 1.1 * u, py + 1.1 * u, 0.3 * u, Math.max(2, 0.05 * u), 'rgba(255,200,60,0.9)');
        ovSeen.pocket = true;
      }
    }
    ctx.restore();
    /* the merge arrow on the target lane, ahead of the vehicle */
    if (on && ov.target >= 0 && (ov.phase === 'warn' || ov.phase === 'glide' || ov.phase === 'emwait' || ov.path === 'em')) {
      var tx = laneX(ov.target), ty = py - 1.9 * u, s = 0.32 * u;
      ctx.save();
      ctx.globalAlpha = ovBlink(3) ? 1 : 0.55;
      Art.drawGlow(ctx, '#ffb020', tx, ty, 1.2 * u, 1.2 * u, 0.5);
      ctx.fillStyle = '#ffb020'; ctx.strokeStyle = '#1a1000'; ctx.lineWidth = Math.max(2, 0.04 * u);
      Art.poly(ctx, [[tx, ty - s * 1.4], [tx + s, ty - s * 0.2], [tx + s * 0.35, ty - s * 0.2], [tx + s * 0.35, ty + s], [tx - s * 0.35, ty + s], [tx - s * 0.35, ty - s * 0.2], [tx - s, ty - s * 0.2]]);
      ctx.fill(); ctx.stroke();
      ctx.restore();
      ovSeen.arrow = ov.target;
    }
  }
  /* the duration bar under the vehicle, for either power-up: cyan for nitro, amber for overlap. It drains during the
     burst, blinks through the scheduled warning and the glide of an emergency end (steady with reduced flash), and shows
     WAIT during an extension or a pocket hold. Text at least 14 px. Returns what it drew, for the layout. */
  var barSeen = null;
  function drawPowerBar(g, x) {
    barSeen = null;
    if (!trip || g.mode !== 'running') return;
    var ov = g.ov, on = !!(ov && ov.phase !== 'off'), nit = g.nitro > 0;
    if (!on && !nit) return;
    var bw = 0.95 * u, bh = Math.max(5, 0.1 * u), bx = x - bw / 2, by = py + 1.0 * u, f = 0, col = '#21e6ff', txt = '', blink = false;
    if (nit) f = MR.clamp(g.nitro / g.cfg.nitroTime, 0, 1);
    if (on) {
      col = '#ffb020';
      f = MR.clamp(ov.t / g.cfg.overlap.dur, 0, 1);
      if (ov.phase === 'ext' || ov.phase === 'hold' || ov.phase === 'emwait' || (ov.phase === 'glide' && ov.held)) txt = 'WAIT';
      blink = ov.phase === 'warn' || ov.path === 'em';
    }
    var vis = !blink || ovBlink(3);
    ctx.save();
    ctx.fillStyle = 'rgba(5,5,14,0.8)'; Art.rr(ctx, bx - 2, by - 2, bw + 4, bh + 4, bh * 0.5); ctx.fill();
    if (vis) { ctx.fillStyle = col; Art.rr(ctx, bx, by, Math.max(bh, bw * f), bh, bh * 0.4); ctx.fill(); }
    var size = 0, lab = null;
    if (txt) {
      /* fixes 1 to 3 (AC-8): the status text sits on a dark tag just above the vehicle, never under the bar where the
         control buttons cover it */
      size = Math.max(14, Math.round(0.3 * u));
      ctx.font = 'italic 900 ' + size + 'px ' + Art.FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var lw = ctx.measureText(txt).width + size * 0.8, lh = size * 1.35, ly = py - 0.875 * u - 6 - lh;
      lab = { x: r1(x - lw / 2), y: r1(ly), w: r1(lw), h: r1(lh) };
      ctx.fillStyle = 'rgba(20,13,34,0.92)'; Art.rr(ctx, x - lw / 2, ly, lw, lh, size * 0.3); ctx.fill();
      ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#ffb020'; ctx.fillText(txt, x, ly + lh / 2 + size * 0.04);
    }
    ctx.restore();
    barSeen = { kind: on ? 'overlap' : 'nitro', fill: Math.round(f * 1000) / 1000, text: txt, size: size, label: lab, blink: blink, steady: blink && (R.reducedFlash || MR.reducedMotion),
      x: r1(bx), y: r1(by), w: r1(bw), h: r1(bh) };
  }
  /* hazard lights on the vehicle while a burst runs: amber at the four corners, blinking (steady with reduced flash) */
  function drawHazards(g, x, y, rot) {
    if (!g.ov || g.ov.phase === 'off' || !ovBlink(2)) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    for (var a = -1; a <= 1; a += 2) for (var b = -1; b <= 1; b += 2) {
      Art.drawGlow(ctx, '#ffb020', a * 0.3 * u, b * 0.72 * u, 0.45 * u, 0.45 * u, 0.8);
      ctx.fillStyle = '#ffd060'; Art.circ(ctx, a * 0.3 * u, b * 0.72 * u, 0.045 * u); ctx.fill();
    }
    ctx.restore();
  }

  function drawZones(dist) {
    var zs = trip.zones;
    if (!zs || !zs.length) return;
    var wpMin = dist - (H - py) / u - 1, wpMax = dist + py / u + 1;
    for (var i = 0; i < zs.length; i++) {
      var z = zs[i];
      if (z.at + (z.span || 6) + 3 < wpMin || z.at - 17 > wpMax) continue;
      drawZone(z, dist);
    }
  }

  /* ---- dust on murram: soft warm puffs on the ground layer, under the vehicles, drifting backwards ---- */
  function spawnDust(x, y, size, vy) {
    if (dust.length > 130) return;
    dust.push({ x: x + (Math.random() - 0.5) * 0.18 * u * size, y: y, vx: (Math.random() - 0.5) * 0.35 * u, vy: vy * u * (0.55 + Math.random() * 0.4),
      life: 0, max: 0.6 + Math.random() * 0.5, r: (0.07 + Math.random() * 0.07) * u * size });
  }
  function drawDust(dt) {
    ctx.fillStyle = '#b98a62';
    for (var i = dust.length - 1; i >= 0; i--) {
      var p = dust[i];
      p.life += dt;
      if (p.life >= p.max) { dust.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      var k = 1 - p.life / p.max;
      ctx.globalAlpha = 0.2 * k;
      Art.circ(ctx, p.x, p.y, p.r * (1 + (1 - k) * 1.8)); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- entities ---------- */
  function drawSprite(sp, x, y, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    if (alpha !== undefined) ctx.globalAlpha = alpha;
    ctx.drawImage(sp.img, -sp.w * u / 2, -sp.h * u / 2, sp.w * u, sp.h * u);
    ctx.restore();
  }

  /* ---------- headlight beam (phase 5, Q38) ----------
     A short, soft, amber-orange pool (warm at the bumper, not pale on grey tarmac): it starts under the front bumper, reaches about a lane ahead and stops almost
     straight across its far edge. No cone, no point. Built once per resize at device resolution, one row at a time:
     each row is a horizontal linear gradient (soft sides that widen a little with distance) whose strength follows a
     gentle vertical falloff. Peak alpha is low, so the glare stays subtle. Canvas linear gradients render cleanly here
     at every size we test (320x568, 390x844, 844x390, 1280x720, dpr 1 and 2), so no stepped-band fallback is used.
     Sizes are in lane units: BEAM_W wide, BEAM_L long, of which BEAM_BACK sits under the vehicle. */
  var BEAM_W = 1.35, BEAM_L = 1.3, BEAM_BACK = 0.16;
  function buildBeam(s) {
    var cw = Math.max(2, Math.ceil(BEAM_W * s)), ch = Math.max(2, Math.ceil(BEAM_L * s)), c = Art.mk(cw, ch), x = c.getContext('2d');
    var vBack = BEAM_BACK / BEAM_L;
    /* strength along the beam, v = 0 at the bottom (under the vehicle) to 1 at the far edge */
    function vAlpha(v) {
      if (v < vBack) return 0.24 * (v / vBack);
      var k = (v - vBack) / (1 - vBack);
      if (k < 0.72) return 0.24 - 0.11 * (k / 0.72);           /* a very gentle drop from the lamps */
      var e = (k - 0.72) / 0.28;                               /* then a short, smooth fade: a soft but straight far edge */
      return 0.13 * (1 - e * e * (3 - 2 * e));
    }
    for (var r = 0; r < ch; r++) {
      var v = 1 - (r + 0.5) / ch, a = vAlpha(v);
      if (a <= 0.002) continue;
      var hw = (0.34 + 0.16 * v) * s, f = (0.16 + 0.1 * v) * s, x0 = cw / 2 - hw - f, x1 = cw / 2 + hw + f, fr = f / (x1 - x0);
      var hg = x.createLinearGradient(x0, 0, x1, 0);
      hg.addColorStop(0, 'rgba(255,168,56,0)');
      hg.addColorStop(fr, 'rgba(255,178,70,' + a.toFixed(4) + ')');
      hg.addColorStop(0.5, 'rgba(255,186,80,' + Math.min(1, a * 1.08).toFixed(4) + ')');
      hg.addColorStop(1 - fr, 'rgba(255,178,70,' + a.toFixed(4) + ')');
      hg.addColorStop(1, 'rgba(255,168,56,0)');
      x.fillStyle = hg; x.fillRect(0, r, cw, 1);
    }
    return { img: c };
  }
  /* front: lamp line above the vehicle centre, in lanes; size: scale of the beam; alpha: overall strength. A faint glare
     sits on the two lamps. Drawn before the vehicle, so the part under the bumper is hidden. */
  function drawBeam(x, y, rot, front, size, alpha) {
    if (!beam || alpha <= 0.01) return;
    var bw = BEAM_W * size * u, bl = BEAM_L * size * u;
    ctx.save();
    ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.translate(0, -front * u);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha;
    ctx.drawImage(beam.img, -bw / 2, -(bl - BEAM_BACK * size * u), bw, bl);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    for (var lp = -1; lp <= 1; lp += 2) Art.drawGlow(ctx, '#ffc56a', lp * 0.19 * size * u, -0.02 * u, 0.34 * size * u, 0.26 * size * u, 0.22 * alpha);
    ctx.restore();
  }

  /* Q38 addendum: town street lamps and the ambient light they give (visual only, never read by the sim). A town night
     has lamp slots every LAMP_SP units on alternating kerbs; in each cycle of LAMP_CYC slots the first LAMP_RUN are lit
     and the rest are dark, so a town has lit stretches of 5 lamps (about 36 units) and unlit gaps of 4 missing lamps
     (about 26 units of full dark between the pools). Rural and trunk roads have no lamps at all. */
  var LAMP_SP = 9, LAMP_RUN = 5, LAMP_CYC = 9, AMB_IN = 4.6, AMB_OUT = 9.5;
  function lampOn(k) { return ((k % LAMP_CYC) + LAMP_CYC) % LAMP_CYC < LAMP_RUN; }
  /* street lamp light at world distance w, 0 (dark) to 1 (lit): flat 1 within AMB_IN of a lit lamp (so a whole lit
     stretch is a plateau), then a smoothstep down to 0 at AMB_OUT. A function of position only, so a vehicle driving
     between a lit stretch and a dark gap fades smoothly over about 5 units, with no pop. */
  function lampLight(w) {
    if (!trip || trip.area !== 'town') return 0;
    var k0 = Math.round(w / LAMP_SP), best = 0;
    for (var k = k0 - 1; k <= k0 + 1; k++) {
      if (!lampOn(k)) continue;
      var d = Math.abs(w - k * LAMP_SP), f = d <= AMB_IN ? 1 : (d >= AMB_OUT ? 0 : 1 - (d - AMB_IN) / (AMB_OUT - AMB_IN));
      f = f * f * (3 - 2 * f);
      if (f > best) best = f;
    }
    return best;
  }
  /* headlight strength factor at a vehicle (world distance w) on a Career night: nearly invisible (0.08) under the street
     lamps of a lit town stretch, full (1) on a dark road (rural, trunk, fog, the unlit gaps between town lamps). The lamps
     switch on with the dusk, so at a low night level the lamps count for less. Classic keeps 1 (no Career lamp table). */
  function beamAmbient(g, w) {
    if (!trip) return 1;
    var n = g.nightLevel || 0, lit = lampLight(w);
    if (lit > 0 && trip.fog) lit *= 1 - fogAt(w);   /* fog counts as dark: the beam stays on in a fogged stretch */
    return 1 - 0.92 * lit * MR.clamp(n * 4, 0, 1);
  }
  /* the player's front bumper, in lanes ahead of its centre (half the drawn length), so the beam starts at the nose */
  function playerFront() { var id = Art.player; return id === 'tuk' ? 0.5 : (id === 'mpv' ? 0.7 : (id === 'car' ? 0.62 : 0.72)); }

  function drawEntities(g, accent) {
    var ents = g.ents.slice().sort(function (a, b) {
      var oa = a.type === 'stage' ? 0 : (a.type === 'boda' ? 2 : 1), ob = b.type === 'stage' ? 0 : (b.type === 'boda' ? 2 : 1);
      return oa !== ob ? oa - ob : b.d - a.d;
    });
    var nl = trip ? (g.nightLevel || 0) : 0;
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i], y = sy(e.d);
      if (y < -3 * u || y > H + 3 * u) continue;
      /* phase 5 (5.11): an object outside the reveal distance is not drawn at all; once inside it is drawn in full, with
         the same shape and contrast as by day (the sim's own rule, g.isRevealed, which the autopilot also obeys) */
      if (trip && g.isRevealed && !g.isRevealed(e)) continue;
      if (e.type === 'stage') {
        ctx.save(); ctx.translate(laneX(e.lane), y); Art.drawStage(ctx, u, e, t); ctx.restore();
      } else if (e.type === 'pothole') {
        ctx.save(); ctx.translate(laneX(e.lane), y);
        if (e.gone) ctx.globalAlpha = 0.35;
        Art.drawPothole(ctx, u, e.shape, t, accent); ctx.restore();
      } else if (e.type === 'repair') {
        if (e.taken) continue;
        ctx.save(); ctx.translate(laneX(e.lane), y); Art.drawRepair(ctx, u, t); ctx.restore();
      } else if (e.type === 'askari') {
        ctx.save(); ctx.translate(laneX(e.lane + (e.span - 1) / 2), y); Art.drawAskari(ctx, u, e.span, t, !!e.gone); ctx.restore();
      } else if (e.type === 'boda') {
        var x = laneX(e.x), still = e.kind === 'cycle' || e.kind === 'car', rot = (e.lane - e.x) * 0.4 + (still ? 0 : (e.spin || 0));
        if (trip && !e.crashed && !e.scatter && fdt > 0 && surfAt(cd + e.d) === 'm' && Math.random() < 0.55 * motion) {
          /* dust behind the vehicle, on the ground layer */
          spawnDust(x, y + (e.kind === 'car' ? 0.7 : 0.5) * u, e.kind === 'cycle' ? 0.6 : (e.kind === 'car' ? 1.1 : 0.8), (g.speed || 8) * 0.8);
        }
        if (!e.crashed && !e.scatter && e.kind !== 'cycle') {
          /* a lit headlamp barely shows in daylight, so a Career trip dims the glows (Classic keeps 1) */
          var dl = trip ? 0.3 + 0.7 * nl : 1, ws = e.kind === 'car' ? 1.5 : 1;
          /* the same short soft beam as the player's, smaller (Q38: no tall glow ahead of the lamps) */
          drawBeam(x, y, rot, e.kind === 'car' ? 0.8 : 0.55, e.kind === 'car' ? 0.95 : 0.6, 0.8 * dl * beamAmbient(g, cd + e.d));
          Art.drawGlow(ctx, '#ff2a2a', x, y + 0.55 * u * ws, 0.7 * u, 0.9 * u, 0.55 * dl);
          if (e.kind === 'weaver') Art.drawGlow(ctx, '#ff7a1a', x, y, 1.3 * u, 1.5 * u, 0.22 * dl);
        }
        /* cyclists and private cars never tumble when hit: upright, drifting aside, slightly faded */
        drawSprite(sprites['boda_' + e.kind], x, y, rot, still && (e.crashed || e.scatter) ? 0.8 : undefined);
        if (e.signal && Math.floor(t * 9) % 2 === 0) {
          var ix = x + e.signal * 0.3 * u;
          Art.drawGlow(ctx, '#ffae00', ix, y - 0.1 * u, 0.9 * u, 0.9 * u, 0.95);
          ctx.fillStyle = '#ffd24a';
          Art.poly(ctx, [[ix + e.signal * 0.14 * u, y - 0.1 * u], [ix - e.signal * 0.02 * u, y - 0.22 * u], [ix - e.signal * 0.02 * u, y + 0.02 * u]]);
          ctx.fill();
        }
      }
    }
  }

  function drawPlayer(g) {
    /* phase 9: during an overlap burst the vehicle leans toward where the game steers it (lane O, the target, or holds) */
    var x = laneX(g.px), y = py, rot = ((g.ov && g.ov.phase !== 'off' ? g.ov.tx : g.lane) - g.px) * 0.24;
    if (g.mode === 'gameover') rot = 0.3;
    var nit = g.nitro > 0;
    if (!trip) {
      /* neon underglow reflecting on the wet road */
      Art.drawGlow(ctx, nit ? '#21e6ff' : '#ff2d95', x, y + 0.1 * u, 1.9 * u, 2.7 * u, 0.5 + 0.1 * Math.sin(t * 8));
      Art.drawGlow(ctx, '#ff2a2a', x, y + 0.95 * u, 1.1 * u, 1.3 * u, 0.5);
      /* headlights. Classic night headlights are now the same soft short gradient as Career (Q38), visual only: the old
         3.5 lane sprites.cone is no longer drawn anywhere */
      drawBeam(x, y, rot, 0.72, 1, 1);
    } else if ((g.nightLevel || 0) > 0.05) {
      /* Career at night, dawn or dusk: the vehicle's own headlamps and tail lamps, scaled by the night level */
      var nl0 = g.nightLevel;
      Art.drawGlow(ctx, '#ff2a2a', x, y + 0.85 * u, 0.9 * u, 1.0 * u, 0.45 * nl0);
      /* Q38 addendum: the beam fades away under a lit town stretch and comes on (still subtle) in the dark */
      drawBeam(x, y, rot, playerFront(), 1, 0.85 * nl0 * beamAmbient(g, cd));
    }
    if (trip && g.mode === 'running' && fdt > 0 && surfAt(cd) === 'm') {
      /* Career day trip: no neon and no headlight cone; murram throws a light dust trail behind the wheels */
      for (var ds = -1; ds <= 1; ds += 2) if (Math.random() < 0.8 * motion) spawnDust(x + ds * 0.2 * u, y + 0.62 * u, 1.1, (g.speed || 8) * 0.8);
    }
    if (nit) {
      /* nitro flames */
      for (var f = -1; f <= 1; f += 2) {
        var fl = (0.5 + Math.random() * 0.5) * u, fx = x + f * 0.17 * u, fy = y + 0.74 * u;
        var gr = ctx.createLinearGradient(0, fy, 0, fy + fl);
        gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.3, '#21e6ff'); gr.addColorStop(1, 'rgba(160,107,255,0)');
        ctx.fillStyle = gr;
        Art.poly(ctx, [[fx - 0.09 * u, fy], [fx + 0.09 * u, fy], [fx, fy + fl]]); ctx.fill();
      }
      Art.drawGlow(ctx, '#21e6ff', x, y + 1.0 * u, 1.6 * u, 1.8 * u, 0.7);
    }
    var blink = g.invuln > 0 && g.nitro <= 0 && g.mode === 'running' && Math.floor(t * 14) % 2 === 0;
    if (punch) {
      var pf = punch.a * (1 - outBack(Math.min(1, punch.life / punch.max)));
      ctx.save(); ctx.translate(x, y); ctx.scale(1 + pf, 1 - pf); ctx.translate(-x, -y);
      drawSprite(sprites.matatu, x, y, rot, blink ? 0.35 : 1);
      ctx.restore();
    } else drawSprite(sprites.matatu, x, y, rot, blink ? 0.35 : 1);
    /* roof LED chase */
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    for (var i = 0; i < 5 && (!trip || Art.player === 'van'); i++) {
      var on = (Math.floor(t * 10) + i) % 5 === 0;
      ctx.fillStyle = on ? '#ffffff' : NEON[i % NEON.length];
      ctx.globalAlpha = on ? 1 : 0.75;
      Art.circ(ctx, (-0.18 + i * 0.09) * u, -0.345 * u, 0.022 * u); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (nit) {
      ctx.strokeStyle = 'rgba(33,230,255,' + (0.5 + 0.3 * Math.sin(t * 20)) + ')'; ctx.lineWidth = Math.max(2, 0.04 * u);
      ctx.beginPath(); ctx.ellipse(0, 0, 0.5 * u, 0.98 * u, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    /* phase 9: hazard lights during an overlap burst, and the duration bar for nitro or overlap */
    drawHazards(g, x, y, rot);
    drawPowerBar(g, x);
    /* tyre spray */
    if (g.mode === 'running' && parts.length < 380 && !trip) {
      for (var s = -1; s <= 1; s += 2) {
        parts.push({
          x: x + s * 0.27 * u, y: y + 0.7 * u, vx: s * (0.3 + Math.random() * 0.8) * u, vy: (1.5 + Math.random() * 2.5) * u,
          life: 0, max: 0.3 + Math.random() * 0.25, size: (0.02 + Math.random() * 0.03) * u,
          color: nit ? 'rgba(160,240,255,0.6)' : 'rgba(170,190,255,0.35)', type: 'dot', grav: 0
        });
      }
    }
    if (g.mode === 'gameover' && Math.random() < 0.3 && parts.length < 380) {
      parts.push({ x: x + (Math.random() - 0.5) * 0.3 * u, y: y - 0.6 * u, vx: (Math.random() - 0.5) * u, vy: -u * (0.5 + Math.random()),
        life: 0, max: 1.2, size: 0.12 * u, color: 'rgba(160,160,180,0.35)', type: 'smoke', grav: -u * 0.4 });
    }
  }

  function drawParticles(dt) {
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.life += dt;
      if (p.life >= p.max) { parts.splice(i, 1); continue; }
      p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      var k = 1 - p.life / p.max;
      ctx.globalAlpha = k;
      if (p.type === 'ring') {
        /* fast in, slow out; the line thins instead of lingering */
        ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(1.5, 0.07 * u * k);
        Art.circ(ctx, p.x, p.y, p.size + outQuart(1 - k) * u * 1.15); ctx.stroke();
      } else if (p.type === 'hero') {
        ctx.globalAlpha = 0.9; ctx.fillStyle = p.color; Art.circ(ctx, p.x, p.y, p.size); ctx.fill();
      } else if (p.type === 'spark') {
        /* hard three step ramp (white core, colour, dim tail) and a shrinking streak: no soft fade */
        ctx.globalAlpha = k > 0.35 ? 1 : 0.55;
        ctx.strokeStyle = k > 0.78 ? '#ffffff' : p.color;
        ctx.lineWidth = Math.max(1.5, p.size * (k > 0.35 ? 0.7 : 0.45)); ctx.lineCap = 'round';
        var tl = 0.02 + 0.035 * k;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * tl, p.y - p.vy * tl); ctx.stroke();
      } else if (p.type === 'coin') {
        var cs = p.size * (k > 0.3 ? 1 : k / 0.3); /* coins shrink away at the end instead of popping off */
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffd21f'; Art.circ(ctx, p.x, p.y, cs); ctx.fill();
        ctx.fillStyle = '#fff6b8'; Art.circ(ctx, p.x - cs * 0.25, p.y - cs * 0.25, cs * 0.4); ctx.fill();
      } else {
        ctx.fillStyle = p.color; Art.circ(ctx, p.x, p.y, p.size * (p.type === 'smoke' ? 1 + (1 - k) * 2 : 1)); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function outlineW(size) { return Math.max(4, size * 0.26); }
  function outlined(str, x, y, size, fill, alpha, maxW) {
    ctx.font = 'italic 900 ' + size + 'px ' + Art.FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.globalAlpha = alpha;
    /* heavy dark outline so the label holds up on neon signs, headlights and wet road */
    ctx.lineJoin = 'round'; ctx.lineWidth = outlineW(size);
    ctx.strokeStyle = 'rgba(5,3,14,0.96)';
    ctx.strokeText(str, x, y, maxW);
    ctx.fillStyle = fill; ctx.fillText(str, x, y, maxW);
    ctx.globalAlpha = 1;
  }
  /* pixel box of a label drawn by outlined(), outline included */
  function textBox(str, cx, cy, size, maxW) {
    ctx.font = 'italic 900 ' + size + 'px ' + Art.FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var m = ctx.measureText(str), lw = outlineW(size), full = m.width || 1;
    var k = (maxW && full > maxW) ? maxW / full : 1;
    var l = (m.actualBoundingBoxLeft === undefined ? full / 2 : m.actualBoundingBoxLeft) * k;
    var r = (m.actualBoundingBoxRight === undefined ? full / 2 : m.actualBoundingBoxRight) * k;
    var a = m.actualBoundingBoxAscent === undefined ? size * 0.4 : m.actualBoundingBoxAscent;
    var d = m.actualBoundingBoxDescent === undefined ? size * 0.4 : m.actualBoundingBoxDescent;
    return { x: cx - l - lw / 2, y: cy - a - lw / 2, w: l + r + lw, h: a + d + lw };
  }
  function hits(a, b, gap) { return a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y; }

  /* Floating popups. Each frame the newest label takes its natural spot beside the event and
     every older one that would touch an already placed label is lifted clear above it (the lift
     only ever grows, so labels never drop back or jitter). Labels stay inside the road's width,
     which also keeps them out of the gutter banner and the horn status slot. */
  function drawTexts(dt) {
    var i, j, q, k, placed = [], gap = Math.max(3, 0.05 * u), maxW = roadW - 8;
    for (i = texts.length - 1; i >= 0; i--) {
      q = texts[i];
      q.life += dt;
      if (q.life >= q.max) texts.splice(i, 1);
    }
    for (i = texts.length - 1; i >= 0; i--) {
      q = texts[i];
      k = q.life / q.max;
      var pop = MR.reducedMotion ? 1 : 0.55 + 0.45 * outBack(Math.min(1, k / 0.16));
      var cy = q.y - k * u * 1.3 - q.lift;
      /* reserve room for the settled size plus the pop overshoot */
      var lay = textBox(q.s, 0, cy, q.size * Math.max(1.06, pop), maxW);
      var cx = MR.clamp(q.x, roadX + 2 - lay.x, roadX + roadW - 2 - (lay.x + lay.w));
      lay.x += cx;
      for (var guard = 0; guard < 24; guard++) {
        var hit = null;
        for (j = 0; j < placed.length; j++) { if (hits(lay, placed[j], gap)) { hit = placed[j]; break; } }
        if (!hit) break;
        var dy = lay.y + lay.h - hit.y + gap + 0.5;
        q.lift += dy; lay.y -= dy; cy -= dy;
      }
      placed.push(lay);
      q.box = textBox(q.s, cx, cy, q.size * pop, maxW);
      outlined(q.s, cx, cy, q.size * pop, q.color, k > 0.78 ? (1 - k) / 0.22 : 1, maxW);
    }
  }

  /* Horn status slot: a small tag in the right gutter beside the road. Wraps to two lines when
     the gutter is narrow (portrait phones). Never over the tarmac, never near the matatu. */
  function drawSlot(dt) {
    if (!slot) return;
    slot.life += dt;
    if (slot.life >= slot.max) { slot = null; return; }
    var k = slot.life / slot.max;
    var gx = roadX + roadW + 0.2 * u, gw = W - gx - 6;
    var size = MR.clamp(0.3 * u, 15, 30), pad = size * 0.42, maxW = gw - pad * 2;
    if (maxW < 20) { slot.box = null; return; }
    ctx.font = 'italic 900 ' + size + 'px ' + Art.FONT;
    var lines = [slot.s], sp = slot.s.indexOf(' ');
    if (ctx.measureText(slot.s).width > maxW && sp > 0) lines = [slot.s.slice(0, sp), slot.s.slice(sp + 1)];
    var tw = 0, i;
    for (i = 0; i < lines.length; i++) tw = Math.max(tw, Math.min(maxW, ctx.measureText(lines[i]).width));
    var lh = size * 1.02, bw = tw + pad * 2, bh = lines.length * lh + pad * 1.1;
    var cx = gx + gw / 2, cy = H * 0.42;
    slot.box = { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
    var sc = MR.reducedMotion ? 1 : 0.8 + 0.2 * outBack(Math.min(1, k / 0.12));
    var al = k > 0.8 ? (1 - k) / 0.2 : Math.min(1, k / 0.05);
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(Math.min(1, sc), Math.min(1, sc));
    ctx.globalAlpha = al;
    Art.drawGlow(ctx, slot.color, 0, 0, bw * 1.6, bh * 2.4, 0.3);
    ctx.fillStyle = 'rgba(5,5,14,0.9)'; Art.rr(ctx, -bw / 2, -bh / 2, bw, bh, size * 0.3); ctx.fill();
    ctx.strokeStyle = slot.color; ctx.lineWidth = Math.max(1.5, size * 0.09); ctx.stroke();
    ctx.font = 'italic 900 ' + size + 'px ' + Art.FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = slot.color;
    for (i = 0; i < lines.length; i++) ctx.fillText(lines[i], 0, (i - (lines.length - 1) / 2) * lh + size * 0.04, maxW);
    ctx.restore(); ctx.globalAlpha = 1;
  }

  function drawOverlay(g, dt) {
    var i;
    /* rain: Classic's night rain, and from phase 5 a Career rain trip (see-through streaks, fewer with reduced motion) */
    var rainy = !trip || (trip.rain && g.mode !== 'title');
    ctx.strokeStyle = trip ? 'rgba(210,228,255,0.38)' : 'rgba(170,200,255,0.2)'; ctx.lineWidth = trip ? 1.4 : 1;
    ctx.beginPath();
    var boost = 1 + (g.mode === 'running' ? g.speed / 12 : 0.2), rn = trip ? Math.round(rain.length * (MR.reducedMotion ? 0.3 : 0.8)) : rain.length;
    for (i = 0; rainy && i < rn; i++) {
      var r = rain[i];
      r.y += r.v * dt * boost; r.x -= r.v * dt * 0.12;
      if (r.y > H + 20) { r.y = -20; r.x = Math.random() * (W + 60); }
      ctx.moveTo(r.x, r.y); ctx.lineTo(r.x + r.l * 0.12, r.y - r.l * boost);
    }
    ctx.stroke();
    /* nitro speed lines */
    if (g.nitro > 0 && g.mode === 'running') {
      ctx.strokeStyle = 'rgba(200,245,255,0.35)'; ctx.lineWidth = Math.max(1.5, 0.03 * u);
      ctx.beginPath();
      for (i = 0; i < 16; i++) {
        var lx = roadX - u + Math.random() * (roadW + 2 * u), ly = Math.random() * H, ll = (0.8 + Math.random() * 2) * u;
        ctx.moveTo(lx, ly); ctx.lineTo(lx, ly + ll);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(33,230,255,0.05)'; ctx.fillRect(0, 0, W, H);
    }
    ctx.drawImage(trip && vignetteDay ? vignetteDay : vignette, 0, 0, W, H);
    drawSlot(dt);
    if (flashHit > 0) {
      ctx.fillStyle = 'rgba(255,30,60,' + (flashHit * 0.38 * (MR.reducedMotion ? 0.5 : 1)) + ')'; ctx.fillRect(0, 0, W, H);
      flashHit = Math.max(0, flashHit - dt * 3.2);
    }
    if (flashPick > 0) {
      ctx.fillStyle = 'rgba(182,255,60,' + (flashPick * 0.1) + ')'; ctx.fillRect(0, 0, W, H);
      flashPick = Math.max(0, flashPick - dt * 4);
    }
    bClock += dt;
    if (avoidFn) { var ar = avoidFn(); if (ar && ar.w > 0) avoid = !avoid ? ar : { x: Math.min(avoid.x, ar.x), y: Math.min(avoid.y, ar.y), w: Math.max(avoid.x + avoid.w, ar.x + ar.w) - Math.min(avoid.x, ar.x), h: Math.max(avoid.y + avoid.h, ar.y + ar.h) - Math.min(avoid.y, ar.y) }; }
    if (banner) {
      banner.life += dt;
      if (banner.life >= banner.max) nextBanner();
    }
    drawKeepLeft();
    if (banner) {
      var k = banner.life / banner.max;
      var sp = bannerSpot(g.autopilot);
      var sc = MR.reducedMotion ? 1 : 0.7 + 0.3 * outBack(Math.min(1, k / 0.14));
      /* a held banner fades in and out over the same time as a short one, not over a quarter of its life */
      var fin = banner.prio ? Math.min(0.06, 0.08 / banner.max) : 0.06, fout = banner.prio ? Math.min(0.25, 0.3 / banner.max) : 0.25;
      var al = k > 1 - fout ? (1 - k) / fout : Math.min(1, k / fin);
      var size = sp.size, subSize = sp.sub, hudLine = sp.zone === 'hud' && !!banner.sub;
      if (sp.zone === 'hud' && banner.plate) { drawPlate(sp, sc, al); return; }
      if (hudLine) {
        /* narrow screens: headline and detail share one line under the HUD */
        var line = banner.s + '  ' + banner.sub;
        var hb = textBox(line, sp.cx, sp.cy, size, sp.maxW);
        banner.box = { zone: sp.zone, x: hb.x, y: hb.y, w: hb.w, h: hb.h };
        outlined(line, sp.cx, sp.cy, size * sc, banner.color, al, sp.maxW);
        return;
      }
      ctx.font = 'italic 900 ' + size + 'px ' + Art.FONT;
      var bw = Math.min(sp.maxW, ctx.measureText(banner.s).width);
      if (banner.sub) { ctx.font = 'italic 900 ' + subSize + 'px ' + Art.FONT; bw = Math.max(bw, Math.min(sp.maxW, ctx.measureText(banner.sub).width)); }
      var bh = size * 1.1 + (banner.sub ? subSize * 1.25 : 0);
      /* fixes 1 to 3: a gutter banner that would sit under the combo chip moves down below it */
      if (sp.zone === 'gutter' && avoid && sp.cx - bw / 2 < avoid.x + avoid.w && sp.cx + bw / 2 > avoid.x && sp.cy - size * 0.55 < avoid.y + avoid.h + 4 && sp.cy - size * 0.55 + bh > avoid.y) {
        sp.cy = Math.min(H - bh - 8 + size * 0.55, avoid.y + avoid.h + 6 + size * 0.55);
      }
      /* settled footprint, reported to tests; the pop-in only ever scales up to about 1.03x */
      banner.box = { zone: sp.zone, x: sp.cx - bw / 2, y: sp.cy - size * 0.55, w: bw, h: bh, lines: banner.sub ? 2 : 1, titlePx: size, subPx: banner.sub ? subSize : 0 };
      if (sp.zone === 'gutter') Art.drawGlow(ctx, banner.color, sp.cx, sp.cy + bh * 0.25, bw * 1.5, bh * 2.2, 0.22 * al);
      outlined(banner.s, sp.cx, sp.cy, size * sc, banner.color, al, sp.maxW);
      if (banner.sub) outlined(banner.sub, sp.cx, sp.cy + size * 0.55 + subSize * 0.7, subSize * sc, '#ffffff', al, sp.maxW);
    }
  }
  /* fixes 1 to 3 (AC-4): on narrow screens a priority banner is a two-line plate under the HUD, inside the road's width (clear
     of the combo chip and the buttons): a solid dark plate (PLATE_BG) with a border in the banner colour, the title at
     least 18 px and the detail at least 14 px. Title #ffb24a on #140d22 is about 9.6:1, the white detail about 18:1. */
  var PLATE_BG = '#140d22';
  function drawPlate(sp, sc, al) {
    var t = Math.max(18, Math.round(MR.clamp(0.42 * u, 18, 28))), su = Math.max(14, Math.round(t * 0.72)), pad = Math.max(7, Math.round(t * 0.4));
    var maxW = roadW - 8, inner = maxW - pad * 2;
    ctx.font = 'italic 900 ' + t + 'px ' + Art.FONT;
    var tw = Math.min(inner, ctx.measureText(banner.s).width);
    ctx.font = 'italic 900 ' + su + 'px ' + Art.FONT;
    var sw = banner.sub ? Math.min(inner, ctx.measureText(banner.sub).width) : 0;
    var bw = Math.max(tw, sw) + pad * 2, bh = pad * 1.6 + t * 1.05 + (banner.sub ? su * 1.25 : 0);
    var x0 = roadX + roadW / 2 - bw / 2, y0 = hudBottom + 2;
    /* clear of the combo chip on the left: move right, never past the right edge of the screen */
    if (avoid && y0 < avoid.y + avoid.h && y0 + bh > avoid.y && x0 < avoid.x + avoid.w + 4) x0 = Math.min(W - 6 - bw, avoid.x + avoid.w + 4);
    banner.box = { zone: 'hud', x: x0, y: y0, w: bw, h: bh, plate: true, lines: banner.sub ? 2 : 1, titlePx: t, subPx: banner.sub ? su : 0, bg: PLATE_BG };
    ctx.save();
    ctx.globalAlpha = al;
    ctx.translate(x0 + bw / 2, y0 + bh / 2); ctx.scale(Math.min(1, sc), Math.min(1, sc)); ctx.translate(-bw / 2, -bh / 2);
    ctx.fillStyle = PLATE_BG; Art.rr(ctx, 0, 0, bw, bh, Math.max(6, t * 0.3)); ctx.fill();
    ctx.strokeStyle = banner.color; ctx.lineWidth = Math.max(2, t * 0.1); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'italic 900 ' + t + 'px ' + Art.FONT; ctx.fillStyle = banner.color;
    ctx.fillText(banner.s, bw / 2, pad * 0.8 + t * 0.55, inner);
    if (banner.sub) { ctx.font = 'italic 900 ' + su + 'px ' + Art.FONT; ctx.fillStyle = '#ffffff'; ctx.fillText(banner.sub, bw / 2, pad * 0.8 + t * 1.05 + su * 0.62, inner); }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  /* fixes 1 to 3 (AC-3): the KEEP LEFT reminder. A small dark tag with a left arrow, shown while main.js says a narrowing is
     signed and its lane has not ended yet, and the narrowing banner itself is not on screen. Wide screens: the left gutter,
     below the banner spot. Narrow screens: the top of the ending lane, below the plate. Steady (no blink). */
  function drawKeepLeft() {
    keepBox = null;
    if (!keepLeft || (banner && banner.prio)) return;
    var wide = roadX >= 3 * u, size = wide ? MR.clamp(0.36 * u, 16, 26) : MR.clamp(0.3 * u, 15, 20), txt = 'KEEP LEFT';
    ctx.font = 'italic 900 ' + size + 'px ' + Art.FONT;
    var tw = ctx.measureText(txt).width, aw = size * 0.8, pad = size * 0.45, bw = pad * 2 + aw + size * 0.35 + tw, bh = size * 1.0 + pad * 1.4;
    var cx, cy;
    if (wide) { cx = (roadX - 0.25 * u) / 2; cy = H * 0.42 + Math.max(70, 2.6 * MR.clamp(0.5 * u, 18, 40)); bw = Math.min(bw, roadX - 0.25 * u - 16); }
    else { bw = Math.min(bw, roadW - 8); cx = MR.clamp(laneX(NLN - 1), roadX + 4 + bw / 2, roadX + roadW - 4 - bw / 2); cy = hudBottom + 2 + Math.max(52, 1.1 * u) + 8 + bh / 2; }
    var x0 = cx - bw / 2, y0 = cy - bh / 2;
    keepBox = { text: txt, x: r1(x0), y: r1(y0), w: r1(bw), h: r1(bh), size: size, zone: wide ? 'gutter' : 'road', fg: '#ffb24a', bg: PLATE_BG };
    ctx.save();
    ctx.fillStyle = PLATE_BG; ctx.globalAlpha = 0.94; Art.rr(ctx, x0, y0, bw, bh, size * 0.3); ctx.fill();
    ctx.globalAlpha = 1; ctx.strokeStyle = '#ffb24a'; ctx.lineWidth = Math.max(2, size * 0.1); ctx.stroke();
    var ax = x0 + pad, ay = cy;
    ctx.fillStyle = '#ffb24a';
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + aw, ay - size * 0.42); ctx.lineTo(ax + aw, ay + size * 0.42); ctx.closePath(); ctx.fill();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(txt, ax + aw + size * 0.35, cy + size * 0.04, bw - (aw + size * 0.35 + pad * 2));
    ctx.restore();
  }

  /* ---------- phase 5: rain, wet road, mud, night and fog (presentation only; the sim decides what is seen) ---------- */
  /* rain: tarmac turns dark and glossy, murram turns to mud, shallow puddles sit at the lane edges. Nothing covers a lane
     and every road object is drawn on top, so nothing is hidden under water. */
  function drawWetGround(dist) {
    var spans = surfSpans(), wpMin = dist - (H - py) / u - 1, wpMax = dist + py / u + 1, i;
    for (i = 0; i < spans.length; i++) {
      var sp = spans[i];
      if (sp.b < wpMin - 1 || sp.a > wpMax + 1) continue;
      var yTop = sp.b === Infinity ? -40 : Math.floor(sy(sp.b - dist)), yBot = sp.a === -Infinity ? H + 40 : Math.ceil(sy(sp.a - dist));
      ctx.save(); ctx.beginPath(); ctx.rect(-10, yTop, W + 20, yBot - yTop); ctx.clip();
      ctx.fillStyle = sp.ch === 'm' ? 'rgba(60,30,8,0.30)' : 'rgba(18,34,60,0.30)';
      ctx.fillRect(roadX - 0.25 * u, yTop, roadW + 0.5 * u, yBot - yTop);
      ctx.fillStyle = 'rgba(30,40,60,0.12)'; ctx.fillRect(-10, yTop, W + 20, yBot - yTop);
      var k0 = Math.floor(Math.max(wpMin, sp.a === -Infinity ? wpMin : sp.a) / 5), k1 = Math.ceil(Math.min(wpMax, sp.b === Infinity ? wpMax : sp.b) / 5);
      for (var k = k0; k <= k1; k++) {
        var hsh = hash(k * 7919 + 13);
        if (hsh > 0.55) continue;
        var lane = Math.floor(hash(k * 31 + 5) * (NLN - 1)), px = roadX + (lane + 1) * u + (hash(k * 17 + 3) - 0.5) * 0.3 * u, pyw = wy(k * 5 + hash(k * 11) * 4);
        ctx.fillStyle = sp.ch === 'm' ? 'rgba(120,80,40,0.35)' : 'rgba(150,185,225,0.22)';
        ctx.beginPath(); ctx.ellipse(px, pyw, 0.32 * u, 0.13 * u, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = sp.ch === 'm' ? 'rgba(200,160,110,0.35)' : 'rgba(220,235,255,0.35)'; ctx.lineWidth = Math.max(1, 0.025 * u); ctx.stroke();
      }
      ctx.restore();
    }
  }
  /* night darkness by area, at full night: rural and trunk roads have no street lights, towns have some */
  var DARK = { rural: 0.74, trunk: 0.70, town: 0.55 };
  /* extra darkness in the unlit gaps of a town night (Q38 addendum), on top of DARK.town: 0.55 + 0.15 = 0.70 there, the trunk road dark */
  var TOWN_GAP = 0.15;
  function drawNight(g) {
    var n = g.nightLevel || 0;
    if (n <= 0.01) return;
    if (!nightCv || nightCv.width !== Math.ceil(W) || nightCv.height !== Math.ceil(H)) { nightCv = Art.mk(Math.ceil(W), Math.ceil(H)); nightCtx = nightCv.getContext('2d'); }
    var c = nightCtx, a = (DARK[trip.area] || 0.7) * n, x = laneX(g.px), y0 = py - 0.55 * u, yR = sy(g.revealU), yE = yR - 1.4 * u;
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, nightCv.width, nightCv.height);
    c.fillStyle = 'rgba(4,7,20,' + a.toFixed(3) + ')'; c.fillRect(0, 0, nightCv.width, nightCv.height);
    if (trip.area === 'town') {
      /* Q38 addendum: the unlit gaps between town lamp stretches go a little darker (toward the trunk road's dark), so a
         town night has clearly lit stretches and dark gaps. A vertical gradient sampled from the lamp light once a unit. */
      var wTop = cd + py / u + 1, wBot = cd - (H - py) / u - 1, xg = c.createLinearGradient(0, wy(wBot), 0, wy(wTop)), gs = Math.max(2, Math.ceil(wTop - wBot));
      for (var gi = 0; gi <= gs; gi++) xg.addColorStop(gi / gs, 'rgba(4,7,20,' + (TOWN_GAP * n * (1 - lampLight(wBot + (wTop - wBot) * gi / gs))).toFixed(4) + ')');
      c.fillStyle = xg; c.fillRect(0, 0, nightCv.width, nightCv.height);
    }
    c.globalCompositeOperation = 'destination-out';
    /* the headlight pool (Q38): no hard triangular sides any more. A soft band across the whole road from just behind
       the vehicle to the reveal distance, held clear (0.80 or more) over everything the sim reveals, then a smooth fade
       to a nearly straight far edge. The sides feather off across the verges. Made on its own small canvas as a
       vertical gradient masked (destination-in) by a horizontal one, then punched out of the darkness. */
    var px0 = Math.floor(roadX - 1.0 * u), pw = Math.ceil(roadW + 2.0 * u), ph = Math.ceil(H);
    if (!poolCv || poolCv.width !== pw || poolCv.height !== ph) { poolCv = Art.mk(pw, ph); poolCtx = poolCv.getContext('2d'); }
    var pc = poolCtx, yB = py + 1.1 * u, span = Math.max(1, yB - yE);
    var f0 = MR.clamp((yB - y0) / span, 0.02, 0.6), fR = MR.clamp((yB - yR) / span, f0 + 0.01, 0.97), fM = fR + (1 - fR) * 0.45;
    pc.globalCompositeOperation = 'source-over'; pc.clearRect(0, 0, pw, ph);
    var vg = pc.createLinearGradient(0, yB, 0, yE);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(f0, 'rgba(0,0,0,0.95)'); vg.addColorStop(fR, 'rgba(0,0,0,0.80)');
    vg.addColorStop(fM, 'rgba(0,0,0,0.36)'); vg.addColorStop(1, 'rgba(0,0,0,0)');
    pc.fillStyle = vg; pc.fillRect(0, Math.max(0, Math.floor(yE)), pw, Math.ceil(yB - Math.max(0, yE)) + 1);
    pc.globalCompositeOperation = 'destination-in';
    var hgp = pc.createLinearGradient(0, 0, pw, 0), fe = 1.15 * u / pw;
    hgp.addColorStop(0, 'rgba(0,0,0,0)'); hgp.addColorStop(fe, 'rgba(0,0,0,1)'); hgp.addColorStop(1 - fe, 'rgba(0,0,0,1)'); hgp.addColorStop(1, 'rgba(0,0,0,0)');
    pc.fillStyle = hgp; pc.fillRect(0, 0, pw, ph);
    c.drawImage(poolCv, px0, 0);
    var rg = c.createRadialGradient(x, py, 0.2 * u, x, py, 1.9 * u);
    rg.addColorStop(0, 'rgba(0,0,0,0.75)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rg; c.fillRect(x - 2 * u, py - 2 * u, 4 * u, 4 * u);
    /* towns: street lamps at the kerb light pools of their own */
    /* towns: street lamps at the kerb light pools of their own. Only the lit slots of the lamp table (lampOn) have a lamp,
       so the gaps stay dark. The pools are a little wider than before (3.2 lanes, was 2.6) so a lit stretch reads as lit. */
    var k0w = Math.floor((cd - (H - py) / u - 4) / LAMP_SP), k1w = Math.ceil((cd + py / u + 4) / LAMP_SP);
    if (trip.area === 'town') {
      for (var k = k0w; k <= k1w; k++) {
        if (!lampOn(k)) continue;
        var lx = k % 2 ? roadX - 0.3 * u : roadX + roadW + 0.3 * u, ly = wy(k * LAMP_SP);
        var lg = c.createRadialGradient(lx, ly, 0.1 * u, lx, ly, 3.2 * u);
        lg.addColorStop(0, 'rgba(0,0,0,0.75)'); lg.addColorStop(0.5, 'rgba(0,0,0,0.45)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = lg; c.fillRect(lx - 3.3 * u, ly - 3.3 * u, 6.6 * u, 6.6 * u);
      }
    }
    ctx.drawImage(nightCv, 0, 0, W, H);
    if (trip.area === 'town') {
      for (var k2 = k0w; k2 <= k1w; k2++) {
        if (!lampOn(k2)) continue;
        var gx = k2 % 2 ? roadX - 0.3 * u : roadX + roadW + 0.3 * u;
        Art.drawGlow(ctx, '#ffcf7a', gx, wy(k2 * LAMP_SP), 1.2 * u, 1.2 * u, 0.5 * n);
      }
    }
  }
  /* fog on its marked segments: a soft band beyond the reveal distance, never a sheet over the road in front; it thins in
     and out over 20 units at the edges of the fogged stretch */
  function fogAt(w) {
    var s = trip.fog || '', L = trip.segLen || 150, best = 0;
    for (var i = 0; i < s.length; i++) {
      if (s.charAt(i) !== '1') continue;
      var a = i * L, b = (i + 1) * L;
      var f = w >= a && w <= b ? 1 : Math.max(0, 1 - Math.min(Math.abs(w - a), Math.abs(w - b)) / 20);
      if (f > best) best = f;
    }
    return best;
  }
  /* ground: a light haze over the scene, drawn before the road objects so nothing in view loses contrast */
  function drawFogGround(g) {
    var f = fogAt(cd + Math.min(g.revealL, 14));
    if (f <= 0.01) return;
    var n = g.nightLevel || 0, col = n > 0.5 ? '70,78,96' : '205,210,218';
    ctx.fillStyle = 'rgba(' + col + ',' + (0.30 * f).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
  }
  /* band: dense fog from just beyond the reveal distance; nothing is drawn there anyway (the sim's reveal rule) */
  function drawFog(g) {
    var f = fogAt(cd + Math.min(g.revealL, 14));
    if (f <= 0.01) return;
    var n = g.nightLevel || 0, yR = sy(Math.min(g.revealL, 14)), col = n > 0.5 ? '70,78,96' : '205,210,218', a = (0.9 * f).toFixed(3);
    var gr = ctx.createLinearGradient(0, yR, 0, yR - 0.8 * u);
    gr.addColorStop(0, 'rgba(' + col + ',0)'); gr.addColorStop(1, 'rgba(' + col + ',' + a + ')');
    ctx.fillStyle = gr; ctx.fillRect(0, yR - 0.8 * u, W, 0.8 * u);
    ctx.fillStyle = 'rgba(' + col + ',' + a + ')'; ctx.fillRect(0, -10, W, yR - 0.8 * u + 10);
  }

  /* ---------- frame ---------- */
  R.draw = function (g, dt) {
    t += dt; lastPx = g.px; fdt = dt; day = !!trip;
    if (g.mode === 'title') idle += dt * 2.6;
    var dist = g.dist + idle;
    var accent = Art.ZONE_ACCENTS[g.level % Art.ZONE_ACCENTS.length];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#07070f'; ctx.fillRect(0, 0, W, H);
    ctx.save();
    if (punch) { punch.life += dt; if (punch.life >= punch.max) punch = null; }
    if (trauma > 0 && dt > 0) {
      /* smooth layered sines, not per frame random jitter; amplitude = trauma squared; always decays to rest */
      var amp = trauma * trauma * motion, st = t * 30;
      ctx.translate(0.16 * u * amp * (0.6 * Math.sin(st * 1.7) + 0.4 * Math.sin(st * 3.1 + 1.3)),
        0.11 * u * amp * (0.6 * Math.sin(st * 2.3 + 0.7) + 0.4 * Math.sin(st * 3.7)));
      trauma = Math.max(0, trauma - 1.7 * dt);
    }
    cd = dist;
    if (!trip || !g.cfg || !g.cfg.overlap) { ovSeen = null; ovPan = 0; ovOpen = 0; }
    else ovUpdate(g, dt);
    if (ovPan > 0) ctx.translate(-ovPan * 0.5 * u, 0);
    if (trip) {
      drawTripWorld(dist, g.mode === 'running' ? MR.clamp((g.speed - 5) / 10, 0, 1) : 0);
      drawPinches(dist, false);
      drawStrip(g, dist, false);
      if (trip.rain) drawWetGround(dist);
      drawZones(dist);
      drawDust(dt);
      drawNight(g);
      /* phase 8: the signs, the hatching and the chevrons of a narrowing are lit objects. They are drawn again over the
         darkness, at full strength over the whole view, so the warning is never shorter or dimmer at night or in fog. */
      if ((g.nightLevel || 0) > 0.02) drawPinches(dist, true);
      /* phase 9: the centre line, lane O's edge, the pocket and the merge arrow are lit objects too */
      if ((g.nightLevel || 0) > 0.02) drawStrip(g, dist, true);
      if (trip.fog) drawFogGround(g);
    } else {
      drawSides(dist, accent);
      drawRoad(dist, accent, g.mode === 'running' ? MR.clamp((g.speed - 5) / 10, 0, 1) : 0);
      drawStreetlights(dist);
    }
    if (g.mode !== 'title') drawEntities(g, accent);
    drawPlayer(g);
    if (trip && trip.fog) drawFog(g);
    drawParticles(dt);
    drawTexts(dt);
    ctx.restore();
    drawOverlay(g, dt);
  };
})();
