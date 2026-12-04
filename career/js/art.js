/* Matatu Rush: procedural art. Every function draws with origin at the object's centre,
   facing up the screen, where s = pixels per lane unit. No image files anywhere. */
(function () {
  'use strict';
  var MR = window.MR;
  var Art = MR.Art = {};
  /* Barlow Condensed Black Italic is bundled in fonts/ (OFL) and declared in css/style.css */
  Art.FONT = '"Barlow Condensed", "Arial Narrow Bold", "Roboto Condensed", "Archivo Narrow", "DejaVu Sans Condensed", "Arial Black", sans-serif';
  Art.PAL = {
    pink: '#ff2d95', cyan: '#21e6ff', yellow: '#ffe14a', lime: '#b6ff3c',
    orange: '#ff8a1f', violet: '#a06bff', red: '#ff3b3b', ink: '#07070f'
  };
  Art.ZONE_ACCENTS = ['#ff2d95', '#21e6ff', '#b6ff3c', '#ff8a1f', '#a06bff', '#ffe14a', '#21e6ff'];

  function mk(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  }
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function poly(c, pts) {
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
  }
  function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); }
  Art.mk = mk; Art.rr = rr; Art.poly = poly; Art.circ = circ;

  /* tinted radial glow sprite, cached per colour */
  var glowCache = {};
  Art.glow = function (color) {
    if (glowCache[color]) return glowCache[color];
    var s = 128, c = mk(s, s), x = c.getContext('2d');
    var g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.6)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.2)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.05)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color; x.fillRect(0, 0, s, s);
    glowCache[color] = c;
    return c;
  };
  Art.drawGlow = function (c, color, x, y, w, h, alpha) {
    var prev = c.globalCompositeOperation, pa = c.globalAlpha;
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = pa * alpha;
    c.drawImage(Art.glow(color), x - w / 2, y - h / 2, w, h);
    c.globalAlpha = pa;
    c.globalCompositeOperation = prev;
  };

  /* ---------- the graffiti matatu ---------- */
  Art.drawMatatu = function (c, s) {
    var w = 0.62 * s, l = 1.5 * s, x = -w / 2, y = -l / 2;
    c.fillStyle = 'rgba(0,0,0,0.5)';
    rr(c, x - 0.03 * s, y + 0.02 * s, w + 0.06 * s, l + 0.05 * s, 0.15 * s); c.fill();
    /* mirrors */
    c.fillStyle = '#ffd21f';
    c.fillRect(x - 0.06 * s, y + 0.3 * s, 0.08 * s, 0.05 * s);
    c.fillRect(x + w - 0.02 * s, y + 0.3 * s, 0.08 * s, 0.05 * s);
    /* body */
    var g = c.createLinearGradient(0, y, 0, y + l);
    g.addColorStop(0, '#ff2d95'); g.addColorStop(0.5, '#c22cff'); g.addColorStop(1, '#4b2cff');
    rr(c, x, y, w, l, 0.13 * s); c.fillStyle = g; c.fill();
    c.save(); c.clip();
    /* graffiti slashes and splats */
    c.fillStyle = '#21e6ff';
    poly(c, [[x, y + 0.6 * l], [x + w, y + 0.42 * l], [x + w, y + 0.5 * l], [x, y + 0.68 * l]]); c.fill();
    c.fillStyle = '#ffe14a';
    poly(c, [[x, y + 0.71 * l], [x + w, y + 0.53 * l], [x + w, y + 0.565 * l], [x, y + 0.745 * l]]); c.fill();
    c.fillStyle = '#b6ff3c';
    poly(c, [[x, y + 0.9 * l], [x + w, y + 0.78 * l], [x + w, y + 0.8 * l], [x, y + 0.92 * l]]); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.85)';
    var dots = [[0.18, 0.5, 0.022], [0.8, 0.62, 0.028], [0.3, 0.83, 0.02], [0.7, 0.87, 0.016], [0.5, 0.76, 0.014]];
    for (var i = 0; i < dots.length; i++) { circ(c, x + dots[i][0] * w, y + dots[i][1] * l, dots[i][2] * s); c.fill(); }
    /* yellow PSV line down both flanks */
    c.fillStyle = '#ffd21f';
    c.fillRect(x, y, 0.055 * s, l); c.fillRect(x + w - 0.055 * s, y, 0.055 * s, l);
    c.restore();
    /* bonnet highlight */
    c.fillStyle = 'rgba(255,255,255,0.18)';
    rr(c, x + 0.09 * s, y + 0.04 * s, w - 0.18 * s, 0.1 * s, 0.04 * s); c.fill();
    /* windscreen */
    c.fillStyle = '#081026';
    poly(c, [[x + 0.07 * s, y + 0.19 * s], [x + w - 0.07 * s, y + 0.19 * s], [x + w - 0.1 * s, y + 0.37 * s], [x + 0.1 * s, y + 0.37 * s]]); c.fill();
    c.fillStyle = 'rgba(120,220,255,0.55)';
    poly(c, [[x + 0.1 * s, y + 0.21 * s], [x + 0.26 * s, y + 0.21 * s], [x + 0.2 * s, y + 0.35 * s], [x + 0.12 * s, y + 0.35 * s]]); c.fill();
    /* roof panel with bolt and name */
    c.fillStyle = 'rgba(8,6,24,0.5)';
    rr(c, x + 0.1 * s, y + 0.42 * s, w - 0.2 * s, l - 0.68 * s, 0.05 * s); c.fill();
    c.fillStyle = '#ffe14a';
    poly(c, [[0.05 * s, y + 0.46 * s], [-0.08 * s, y + 0.68 * s], [0.0 * s, y + 0.68 * s], [-0.06 * s, y + 0.88 * s], [0.1 * s, y + 0.62 * s], [0.02 * s, y + 0.62 * s], [0.1 * s, y + 0.46 * s]]);
    c.fill();
    c.save();
    c.translate(0, y + 1.05 * s); c.rotate(-Math.PI / 2);
    c.font = 'italic 900 ' + (0.17 * s) + 'px ' + Art.FONT;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#fff'; c.fillText('RUSH', 0, 0.01 * s);
    c.restore();
    /* rear window */
    c.fillStyle = '#081026';
    rr(c, x + 0.1 * s, y + l - 0.2 * s, w - 0.2 * s, 0.09 * s, 0.03 * s); c.fill();
    /* lamps */
    c.fillStyle = '#fff8cf';
    rr(c, x + 0.05 * s, y + 0.012 * s, 0.15 * s, 0.06 * s, 0.025 * s); c.fill();
    rr(c, x + w - 0.2 * s, y + 0.012 * s, 0.15 * s, 0.06 * s, 0.025 * s); c.fill();
    c.fillStyle = '#ff2a2a';
    rr(c, x + 0.05 * s, y + l - 0.065 * s, 0.14 * s, 0.05 * s, 0.02 * s); c.fill();
    rr(c, x + w - 0.19 * s, y + l - 0.065 * s, 0.14 * s, 0.05 * s, 0.02 * s); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = Math.max(1, 0.014 * s);
    rr(c, x, y, w, l, 0.13 * s); c.stroke();
  };

  /* ---------- Career vehicles (phase 2): the tuk tuk and the taxi (id car), top down, facing up ----------
     Drawn at their own hitbox scale: the tuk tuk is 0.44 x 1.0 lanes, the taxi 0.52 x 1.25 (GAME-SYSTEM 3.1). */
  /* Top view after Ian's reference panel: a narrow yellow nose with one round headlamp and wing mirrors on stalks,
     a light blue windscreen right behind it, then a wide black canopy with four ribs running front to back,
     framed by thin yellow side panels. Same 0.46 x 1.0 lane footprint as before, facing up. */
  Art.drawTuk = function (c, s) {
    var w = 0.46 * s, l = 1.0 * s, x = -w / 2, y = -l / 2, i;
    var side = 0.045 * s, roofTop = y + 0.3 * l, roofBot = y + l - 0.05 * s;
    /* soft shadow that follows the shape: the narrow nose, then the wide canopy */
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.beginPath(); c.ellipse(0.01 * s, y + 0.2 * l, 0.2 * s, 0.2 * l, 0, 0, Math.PI * 2); c.fill();
    rr(c, x - 0.03 * s, y + 0.28 * l, w + 0.06 * s, 0.76 * l, 0.1 * s); c.fill();
    /* wheels: the front wheel peeks out under the nose tip, the two rear wheels peek out at the back corners */
    c.fillStyle = '#111118';
    rr(c, -0.04 * s, y - 0.025 * s, 0.08 * s, 0.13 * s, 0.035 * s); c.fill();
    rr(c, x - 0.035 * s, y + 0.72 * l, 0.06 * s, 0.17 * s, 0.025 * s); c.fill();
    rr(c, x + w - 0.025 * s, y + 0.72 * l, 0.06 * s, 0.17 * s, 0.025 * s); c.fill();
    /* wing mirrors: thin stalks out of the sides of the nose, small round heads */
    c.strokeStyle = '#9ea4b4'; c.lineWidth = Math.max(1.5, 0.018 * s); c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-0.14 * s, y + 0.2 * l); c.lineTo(-0.28 * s, y + 0.14 * l);
    c.moveTo(0.14 * s, y + 0.2 * l); c.lineTo(0.28 * s, y + 0.14 * l);
    c.stroke();
    c.fillStyle = '#1b1b22';
    circ(c, -0.29 * s, y + 0.135 * l, 0.036 * s); c.fill();
    circ(c, 0.29 * s, y + 0.135 * l, 0.036 * s); c.fill();
    c.strokeStyle = '#9ea4b4'; c.lineWidth = Math.max(1, 0.01 * s);
    circ(c, -0.29 * s, y + 0.135 * l, 0.036 * s); c.stroke();
    circ(c, 0.29 * s, y + 0.135 * l, 0.036 * s); c.stroke();
    c.fillStyle = 'rgba(190,230,255,0.55)';
    circ(c, -0.295 * s, y + 0.13 * l, 0.014 * s); c.fill();
    circ(c, 0.285 * s, y + 0.13 * l, 0.014 * s); c.fill();
    /* yellow body: a narrow rounded nose, then a short flare out to the full width of the canopy */
    var g = c.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#d99a00'); g.addColorStop(0.5, '#ffcc1a'); g.addColorStop(1, '#d99a00');
    c.beginPath();
    c.moveTo(-0.07 * s, y + 0.03 * s);
    c.quadraticCurveTo(0, y - 0.005 * s, 0.07 * s, y + 0.03 * s);
    c.quadraticCurveTo(0.175 * s, y + 0.08 * l, 0.175 * s, y + 0.22 * l);
    c.quadraticCurveTo(0.175 * s, y + 0.28 * l, x + w, y + 0.31 * l);
    c.lineTo(x + w, y + l - 0.05 * s);
    c.quadraticCurveTo(x + w, y + l, x + w - 0.05 * s, y + l);
    c.lineTo(x + 0.05 * s, y + l);
    c.quadraticCurveTo(x, y + l, x, y + l - 0.05 * s);
    c.lineTo(x, y + 0.31 * l);
    c.quadraticCurveTo(-0.175 * s, y + 0.28 * l, -0.175 * s, y + 0.22 * l);
    c.quadraticCurveTo(-0.175 * s, y + 0.08 * l, -0.07 * s, y + 0.03 * s);
    c.closePath();
    c.fillStyle = g; c.fill();
    c.strokeStyle = 'rgba(40,20,0,0.6)'; c.lineWidth = Math.max(1, 0.012 * s); c.stroke();
    /* round headlamp in the centre of the nose */
    c.fillStyle = '#2a2a33'; circ(c, 0, y + 0.065 * s, 0.042 * s); c.fill();
    c.fillStyle = '#fff8cf'; circ(c, 0, y + 0.065 * s, 0.03 * s); c.fill();
    /* light blue windscreen right behind the nose, curved at the front, flat where the canopy starts */
    c.beginPath();
    c.moveTo(-0.15 * s, roofTop);
    c.lineTo(-0.14 * s, y + 0.22 * l);
    c.quadraticCurveTo(-0.13 * s, y + 0.14 * l, 0, y + 0.13 * l);
    c.quadraticCurveTo(0.13 * s, y + 0.14 * l, 0.14 * s, y + 0.22 * l);
    c.lineTo(0.15 * s, roofTop);
    c.closePath();
    c.fillStyle = '#7cc8ec'; c.fill();
    c.strokeStyle = 'rgba(20,50,80,0.55)'; c.lineWidth = Math.max(1, 0.01 * s); c.stroke();
    c.fillStyle = 'rgba(235,250,255,0.6)';
    poly(c, [[-0.09 * s, y + 0.16 * l], [-0.03 * s, y + 0.15 * l], [-0.07 * s, y + 0.27 * l], [-0.12 * s, y + 0.27 * l]]); c.fill();
    /* wide black canopy between the yellow side panels, four ribs running front to back */
    c.fillStyle = '#1d1d24';
    rr(c, x + side, roofTop, w - 2 * side, roofBot - roofTop, 0.035 * s); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.fillRect(x + side, roofTop, w - 2 * side, 0.02 * s);
    var ribW = 0.034 * s, gap = (w - 2 * side - 4 * ribW) / 5;
    c.fillStyle = '#4a4a55';
    for (i = 0; i < 4; i++) {
      rr(c, x + side + gap + i * (ribW + gap), roofTop + 0.045 * s, ribW, roofBot - roofTop - 0.08 * s, ribW / 2); c.fill();
    }
    /* rear: tail lamps on the yellow tail */
    c.fillStyle = '#ff2a2a';
    rr(c, x + 0.025 * s, y + l - 0.04 * s, 0.08 * s, 0.03 * s, 0.012 * s); c.fill();
    rr(c, x + w - 0.105 * s, y + l - 0.04 * s, 0.08 * s, 0.03 * s, 0.012 * s); c.fill();
  };

  Art.drawCar = function (c, s) {
    var w = 0.52 * s, l = 1.25 * s, x = -w / 2, y = -l / 2;
    c.fillStyle = 'rgba(0,0,0,0.5)';
    rr(c, x - 0.03 * s, y + 0.03 * s, w + 0.06 * s, l + 0.04 * s, 0.14 * s); c.fill();
    /* tyres peeking out */
    c.fillStyle = '#111118';
    var ty = [0.17, 0.74];
    for (var i = 0; i < 2; i++) {
      rr(c, x - 0.035 * s, y + ty[i] * l, 0.07 * s, 0.17 * s, 0.025 * s); c.fill();
      rr(c, x + w - 0.035 * s, y + ty[i] * l, 0.07 * s, 0.17 * s, 0.025 * s); c.fill();
    }
    /* mirrors */
    c.fillStyle = '#d8dbe6';
    c.fillRect(x - 0.05 * s, y + 0.33 * l, 0.06 * s, 0.04 * s); c.fillRect(x + w - 0.01 * s, y + 0.33 * l, 0.06 * s, 0.04 * s);
    /* white body, a station wagon */
    var g = c.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#c9ccd8'); g.addColorStop(0.5, '#f4f5fa'); g.addColorStop(1, '#c9ccd8');
    rr(c, x, y, w, l, 0.12 * s); c.fillStyle = g; c.fill();
    c.strokeStyle = 'rgba(30,30,50,0.55)'; c.lineWidth = Math.max(1, 0.012 * s); c.stroke();
    /* yellow PSV band down both flanks */
    c.fillStyle = '#ffd21f';
    c.fillRect(x, y + 0.12 * l, 0.04 * s, 0.8 * l); c.fillRect(x + w - 0.04 * s, y + 0.12 * l, 0.04 * s, 0.8 * l);
    /* bonnet line */
    c.fillStyle = 'rgba(0,0,0,0.12)';
    c.fillRect(-0.005 * s, y + 0.04 * s, 0.01 * s, 0.2 * l);
    /* windscreen, long roof, rear window */
    c.fillStyle = '#0b1830';
    poly(c, [[x + 0.06 * s, y + 0.27 * l], [x + w - 0.06 * s, y + 0.27 * l], [x + w - 0.08 * s, y + 0.38 * l], [x + 0.08 * s, y + 0.38 * l]]); c.fill();
    c.fillStyle = 'rgba(150,220,255,0.45)';
    poly(c, [[x + 0.09 * s, y + 0.28 * l], [x + 0.2 * s, y + 0.28 * l], [x + 0.16 * s, y + 0.37 * l], [x + 0.1 * s, y + 0.37 * l]]); c.fill();
    c.fillStyle = '#e2e4ee';
    rr(c, x + 0.07 * s, y + 0.39 * l, w - 0.14 * s, 0.48 * l, 0.04 * s); c.fill();
    /* roof rails and a luggage strap */
    c.fillStyle = '#5a5e74';
    c.fillRect(x + 0.08 * s, y + 0.42 * l, 0.025 * s, 0.42 * l); c.fillRect(x + w - 0.105 * s, y + 0.42 * l, 0.025 * s, 0.42 * l);
    c.fillStyle = '#2a6bff';
    c.fillRect(x + 0.08 * s, y + 0.6 * l, w - 0.16 * s, 0.03 * l);
    c.fillStyle = '#0b1830';
    rr(c, x + 0.08 * s, y + l - 0.11 * l, w - 0.16 * s, 0.07 * l, 0.02 * s); c.fill();
    /* lamps */
    c.fillStyle = '#fff8cf';
    rr(c, x + 0.04 * s, y + 0.01 * s, 0.12 * s, 0.05 * s, 0.02 * s); c.fill();
    rr(c, x + w - 0.16 * s, y + 0.01 * s, 0.12 * s, 0.05 * s, 0.02 * s); c.fill();
    c.fillStyle = '#ff2a2a';
    rr(c, x + 0.04 * s, y + l - 0.055 * s, 0.11 * s, 0.04 * s, 0.015 * s); c.fill();
    rr(c, x + w - 0.15 * s, y + l - 0.055 * s, 0.11 * s, 0.04 * s, 0.015 * s); c.fill();
  };


  /* ---------- 7-seater MPV (Career): 0.56 x 1.4 lanes, teal with an orange accent, between the car and the van ---------- */
  Art.drawMpv = function (c, s) {
    var w = 0.56 * s, l = 1.4 * s, x = -w / 2, y = -l / 2, i;
    c.fillStyle = 'rgba(0,0,0,0.5)';
    rr(c, x - 0.03 * s, y + 0.03 * s, w + 0.06 * s, l + 0.04 * s, 0.14 * s); c.fill();
    c.fillStyle = '#111118';
    var ty = [0.14, 0.72];
    for (i = 0; i < 2; i++) {
      rr(c, x - 0.035 * s, y + ty[i] * l, 0.07 * s, 0.18 * s, 0.025 * s); c.fill();
      rr(c, x + w - 0.035 * s, y + ty[i] * l, 0.07 * s, 0.18 * s, 0.025 * s); c.fill();
    }
    c.fillStyle = '#12827f';
    c.fillRect(x - 0.05 * s, y + 0.3 * l, 0.06 * s, 0.04 * s); c.fillRect(x + w - 0.01 * s, y + 0.3 * l, 0.06 * s, 0.04 * s);
    var g = c.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#0d6a6c'); g.addColorStop(0.5, '#1fb3ad'); g.addColorStop(1, '#0d6a6c');
    rr(c, x, y, w, l, 0.12 * s); c.fillStyle = g; c.fill();
    c.strokeStyle = 'rgba(0,30,40,0.6)'; c.lineWidth = Math.max(1, 0.012 * s); c.stroke();
    /* orange flank accent and a sliding door seam */
    c.fillStyle = '#ff8a1f';
    c.fillRect(x, y + 0.16 * l, 0.04 * s, 0.76 * l); c.fillRect(x + w - 0.04 * s, y + 0.16 * l, 0.04 * s, 0.76 * l);
    c.fillStyle = 'rgba(0,0,0,0.14)';
    c.fillRect(-0.005 * s, y + 0.03 * s, 0.01 * s, 0.17 * l);
    /* windscreen */
    c.fillStyle = '#0b1830';
    poly(c, [[x + 0.06 * s, y + 0.22 * l], [x + w - 0.06 * s, y + 0.22 * l], [x + w - 0.08 * s, y + 0.34 * l], [x + 0.08 * s, y + 0.34 * l]]); c.fill();
    c.fillStyle = 'rgba(150,220,255,0.45)';
    poly(c, [[x + 0.09 * s, y + 0.23 * l], [x + 0.2 * s, y + 0.23 * l], [x + 0.16 * s, y + 0.33 * l], [x + 0.1 * s, y + 0.33 * l]]); c.fill();
    /* long pale roof, three seat rows of side glass, rails and a roof rack */
    c.fillStyle = '#dff4f1';
    rr(c, x + 0.06 * s, y + 0.35 * l, w - 0.12 * s, 0.53 * l, 0.04 * s); c.fill();
    c.fillStyle = 'rgba(11,24,48,0.55)';
    for (i = 0; i < 3; i++) {
      c.fillRect(x + 0.06 * s, y + (0.4 + i * 0.16) * l, 0.03 * s, 0.1 * l);
      c.fillRect(x + w - 0.09 * s, y + (0.4 + i * 0.16) * l, 0.03 * s, 0.1 * l);
    }
    c.fillStyle = '#4f6f72';
    c.fillRect(x + 0.1 * s, y + 0.38 * l, 0.022 * s, 0.47 * l); c.fillRect(x + w - 0.122 * s, y + 0.38 * l, 0.022 * s, 0.47 * l);
    c.fillStyle = '#2a3b3d';
    for (i = 0; i < 3; i++) c.fillRect(x + 0.1 * s, y + (0.46 + i * 0.14) * l, w - 0.2 * s, 0.022 * s);
    c.fillStyle = '#0b1830';
    rr(c, x + 0.09 * s, y + l - 0.1 * l, w - 0.18 * s, 0.065 * l, 0.02 * s); c.fill();
    c.fillStyle = '#fff8cf';
    rr(c, x + 0.04 * s, y + 0.01 * s, 0.12 * s, 0.05 * s, 0.02 * s); c.fill();
    rr(c, x + w - 0.16 * s, y + 0.01 * s, 0.12 * s, 0.05 * s, 0.02 * s); c.fill();
    c.fillStyle = '#ff2a2a';
    rr(c, x + 0.04 * s, y + l - 0.055 * s, 0.11 * s, 0.04 * s, 0.015 * s); c.fill();
    rr(c, x + w - 0.15 * s, y + l - 0.055 * s, 0.11 * s, 0.04 * s, 0.015 * s); c.fill();
  };

  /* Which vehicle the road draws for the player. Classic Rush is always the matatu ('van'); Career sets 'tuk' or 'car'
     before a trip. js/render.js reads sprites.matatu, which resolves to the current player vehicle. */
  Art.PLAYER_SPRITES = { van: 1, tuk: 1, car: 1, mpv: 1 };
  Art.player = 'van';
  Art.setPlayer = function (id) { Art.player = Art.PLAYER_SPRITES[id] ? id : 'van'; };
  /* a large preview for the Depot (Base): same drawing as the road, centred in the canvas, nothing else drawn */
  Art.preview = function (canvas, id) {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var cw = canvas.clientWidth || 160, ch = canvas.clientHeight || 160;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    var c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, cw, ch);
    var len = id === 'car' ? 1.25 : (id === 'tuk' ? 1.0 : (id === 'mpv' ? 1.4 : 1.5));
    var s = Math.min(ch * 0.82 / len, cw * 0.8 / 0.62);
    c.save();
    c.translate(cw / 2, ch / 2);
    Art.drawGlow(c, id === 'car' ? '#21e6ff' : (id === 'mpv' ? '#1fe0c8' : '#ffe14a'), 0, 0, s * 1.3, s * 1.8, 0.35);
    if (id === 'car') Art.drawCar(c, s); else if (id === 'tuk') Art.drawTuk(c, s); else if (id === 'mpv') Art.drawMpv(c, s); else Art.drawMatatu(c, s);
    c.restore();
  };

  /* ---------- Phase 7 (revision 8): the cabin view, for the kit preview in Base ----------
     A cutaway seen from above with the nose to the right: body shell, floor, seats, and the kits that live in the cabin
     (interior trim on the seats and door cards, the sound install in the doors or the boot, charging ports in the aisle).
     Art.cabinLayout is pure geometry in lane units (x from the rear, 0, to the nose, L; y across the width), so a test can
     prove the rule of REV8-RESPECT section 3: no kit art is ever drawn on a windscreen, a window, a lamp or an indicator.
     Every kit rectangle lies inside the floor, and the floor touches no glass and no lamp. Four built classes only. */
  var CABIN = {
    tuk: { L: 1.0, W: 0.46, rows: [1, 2], body: ['#ffd21f', '#c99a00'], glow: '#ffe14a', nose: 0.2 },
    car: { L: 1.25, W: 0.52, rows: [2, 3], body: ['#f4f4f8', '#9aa0c0'], glow: '#21e6ff', nose: 0.13 },
    mpv: { L: 1.4, W: 0.56, rows: [2, 3, 2], body: ['#1fe0c8', '#0c7f86'], glow: '#1fe0c8', nose: 0.13 },
    van: { L: 1.5, W: 0.62, rows: [3, 3, 3, 3, 3], body: ['#ff2d95', '#4b2cff'], glow: '#ffe14a', nose: 0.12 }
  };
  Art.CABIN_KITS = ['sndS', 'sndM', 'trim1', 'trim2', 'ext1'];
  Art.cabinLayout = function (vid) {
    var k = CABIN[vid]; if (!k) return null;
    var L = k.L, W = k.W, t = 0.045, i, j;
    var floor = { x: 0.085 * L, y: t, w: 0.7 * L, h: W - 2 * t };
    var glass = [
      { x: 0.8 * L, y: t, w: 0.07 * L, h: W - 2 * t },                      /* windscreen */
      { x: 0.03 * L, y: 0.12 * W, w: 0.035 * L, h: 0.76 * W },              /* rear window */
      { x: 0.14 * L, y: 0, w: 0.6 * L, h: t * 0.8 },                        /* side windows */
      { x: 0.14 * L, y: W - t * 0.8, w: 0.6 * L, h: t * 0.8 }
    ];
    var lamps = [
      { x: 0.965 * L, y: 0.06 * W, w: 0.035 * L, h: 0.2 * W, c: 'head' }, { x: 0.965 * L, y: 0.74 * W, w: 0.035 * L, h: 0.2 * W, c: 'head' },
      { x: 0, y: 0.06 * W, w: 0.03 * L, h: 0.18 * W, c: 'tail' }, { x: 0, y: 0.76 * W, w: 0.03 * L, h: 0.18 * W, c: 'tail' },
      { x: 0.9 * L, y: 0, w: 0.03 * L, h: t * 0.8, c: 'ind' }, { x: 0.9 * L, y: W - t * 0.8, w: 0.03 * L, h: t * 0.8, c: 'ind' },
      { x: 0.04 * L, y: 0, w: 0.03 * L, h: t * 0.8, c: 'ind' }, { x: 0.04 * L, y: W - t * 0.8, w: 0.03 * L, h: t * 0.8, c: 'ind' }
    ];
    var boot = 0.11 * L, leg = 0.05 * L, x0 = floor.x + boot, usable = floor.w - boot - leg, n = k.rows.length;
    var pitch = usable / n, depth = pitch * 0.62, gap = 0.035 * W, seats = [], ports = [];
    for (i = 0; i < n; i++) {
      /* row 0 is the front row, nearest the nose */
      var rx = x0 + usable - (i + 1) * pitch + (pitch - depth), cnt = k.rows[i], sh = (floor.h - gap * (cnt + 1)) / cnt;
      if (cnt === 1) sh = floor.h * 0.44;
      for (j = 0; j < cnt; j++) seats.push({ x: rx, y: cnt === 1 ? floor.y + (floor.h - sh) / 2 : floor.y + gap + j * (sh + gap), w: depth, h: sh, row: i });
      /* a charging port in the aisle gap behind each row but the last, on the centre line */
      if (i < n - 1) ports.push({ x: rx - (pitch - depth) / 2 - 0.012 * L, y: floor.y + floor.h / 2 - 0.02 * W, w: 0.024 * L, h: 0.04 * W });
    }
    var fx = x0 + usable;                       /* the front edge of the front row: legroom from here to the dash */
    /* one more in the front legroom: on the centre line, or to one side where a single front seat has the wheel there */
    ports.push({ x: fx + leg / 2 - 0.012 * L, y: floor.y + floor.h * (k.rows[0] === 1 ? 0.2 : 0.5) - 0.02 * W, w: 0.024 * L, h: 0.04 * W });
    var sp = 0.032 * L;
    var speakers = [{ x: fx + (leg - sp) / 2, y: floor.y + 0.01 * W, w: sp, h: sp }, { x: fx + (leg - sp) / 2, y: floor.y + floor.h - 0.01 * W - sp, w: sp, h: sp }];
    var box = [{ x: floor.x + 0.012 * L, y: floor.y + 0.1 * floor.h, w: 0.085 * L, h: 0.5 * floor.h, c: 'box' },
      { x: floor.x + 0.012 * L, y: floor.y + 0.68 * floor.h, w: 0.085 * L, h: 0.22 * floor.h, c: 'amp' }];
    var cards = [{ x: x0, y: floor.y, w: usable, h: 0.02 * W }, { x: x0, y: floor.y + floor.h - 0.02 * W, w: usable, h: 0.02 * W }];
    var last = seats[seats.length - 1], drv = null;
    for (i = 0; i < seats.length; i++) if (seats[i].row === 0) drv = seats[i];   /* right-hand drive: the last seat of the front row */
    return { id: vid, L: L, W: W, wall: t, body: { x: 0, y: 0, w: L, h: W }, floor: floor, glass: glass, lamps: lamps, seats: seats,
      wheel: { x: drv.x + drv.w + 0.012 * L, y: drv.y + drv.h / 2, r: 0.018 * L },
      kits: { sndS: speakers, sndM: box, trim1: seats.map(function (q) { return { x: q.x, y: q.y, w: q.w, h: q.h }; }),
        trim2: seats.map(function (q) { return { x: q.x, y: q.y, w: q.w, h: q.h }; }).concat(cards), ext1: ports }, rearSeat: last };
  };
  /* Draws the cabin view. show = { deck: kit id or '', trim: kit id or '', extras: 0 or 1 } is what the vehicle carries
     (or would carry with the picked kit); hi = the kit being previewed, drawn with a bright outline. Returns what it drew,
     for the read-only test API. No text is drawn. Nothing here is stored or sent to the simulation. */
  Art.cabin = function (canvas, vid, show, hi) {
    var k = CABIN[vid], lay = Art.cabinLayout(vid);
    if (!k || !canvas) return null;
    show = show || {};
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var cw = canvas.clientWidth || 160, ch = canvas.clientHeight || 100;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    var c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, cw, ch);
    var u = Math.min(cw * 0.92 / lay.L, ch * 0.84 / lay.W), L = lay.L, W = lay.W, i, q;
    c.save();
    c.translate(cw / 2, ch / 2);
    Art.drawGlow(c, k.glow, 0, 0, L * u * 1.25, W * u * 1.9, 0.3);
    c.scale(u, u); c.translate(-L / 2, -W / 2);
    var px = 1 / u;
    /* on the smallest preview a one pixel inset can be more than a speaker's radius: never ask for a negative radius */
    function ring(x, y, r) { circ(c, x, y, Math.max(px * 0.25, r)); }
    /* shell */
    c.fillStyle = 'rgba(0,0,0,0.5)'; rr(c, -0.01, 0.015, L + 0.02, W + 0.01, 0.1); c.fill();
    var g = c.createLinearGradient(0, 0, L, 0); g.addColorStop(0, k.body[1]); g.addColorStop(1, k.body[0]);
    c.fillStyle = g; rr(c, 0, 0, L, W, Math.min(k.nose, W / 2)); c.fill();
    /* floor, then the glass and lamps of the shell: kit art never goes on these */
    c.fillStyle = '#14142c'; rr(c, lay.floor.x, lay.floor.y, lay.floor.w, lay.floor.h, 0.03); c.fill();
    c.fillStyle = 'rgba(140,225,255,0.8)';
    for (i = 0; i < lay.glass.length; i++) { q = lay.glass[i]; rr(c, q.x, q.y, q.w, q.h, 0.012); c.fill(); }
    for (i = 0; i < lay.lamps.length; i++) {
      q = lay.lamps[i]; c.fillStyle = q.c === 'head' ? '#fff8cf' : (q.c === 'tail' ? '#ff2a2a' : '#ff8a1f');
      rr(c, q.x, q.y, q.w, q.h, 0.01); c.fill();
    }
    function outline(list, r) {
      c.strokeStyle = '#21e6ff'; c.lineWidth = Math.max(1.5 * px, 0.012);
      for (var m = 0; m < list.length; m++) { rr(c, list[m].x - px, list[m].y - px, list[m].w + 2 * px, list[m].h + 2 * px, r); c.stroke(); }
    }
    /* seats: stock grey, Seat covers (warm stripes) or Custom upholstery (quilted violet, with door cards) */
    var trim = show.trim === 'trim1' || show.trim === 'trim2' ? show.trim : '';
    for (i = 0; i < lay.seats.length; i++) {
      q = lay.seats[i];
      c.fillStyle = trim === 'trim1' ? '#ff8a1f' : (trim === 'trim2' ? '#a06bff' : '#4a4a6e');
      rr(c, q.x, q.y, q.w, q.h, 0.018); c.fill();
      c.save(); rr(c, q.x, q.y, q.w, q.h, 0.018); c.clip();
      if (trim === 'trim1') { c.fillStyle = '#ffe14a'; c.fillRect(q.x, q.y + q.h * 0.42, q.w, q.h * 0.16); }
      if (trim === 'trim2') {
        c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = Math.max(px, 0.006);
        for (var d = -q.h; d < q.w + q.h; d += Math.max(0.03, 4 * px)) {
          c.beginPath(); c.moveTo(q.x + d, q.y); c.lineTo(q.x + d + q.h, q.y + q.h); c.stroke();
          c.beginPath(); c.moveTo(q.x + d + q.h, q.y); c.lineTo(q.x + d, q.y + q.h); c.stroke();
        }
      }
      /* backrest, on the rear side of the seat */
      c.fillStyle = 'rgba(0,0,0,0.38)'; c.fillRect(q.x, q.y, q.w * 0.26, q.h);
      c.restore();
    }
    if (trim === 'trim2') { c.fillStyle = '#c9a6ff'; for (i = lay.seats.length; i < lay.kits.trim2.length; i++) { q = lay.kits.trim2[i]; c.fillRect(q.x, q.y, q.w, q.h); } }
    /* steering wheel */
    c.strokeStyle = '#dfe2ff'; c.lineWidth = Math.max(1.2 * px, 0.008); ring(lay.wheel.x, lay.wheel.y, lay.wheel.r); c.stroke();
    /* sound install: door speakers, or the boot box and amp */
    if (show.deck === 'sndS') {
      for (i = 0; i < lay.kits.sndS.length; i++) {
        q = lay.kits.sndS[i]; c.fillStyle = '#0a0a14'; ring(q.x + q.w / 2, q.y + q.h / 2, q.w / 2); c.fill();
        c.strokeStyle = '#b6ff3c'; c.lineWidth = Math.max(px, 0.007); ring(q.x + q.w / 2, q.y + q.h / 2, q.w / 2 - px); c.stroke();
        c.fillStyle = '#b6ff3c'; ring(q.x + q.w / 2, q.y + q.h / 2, q.w * 0.16); c.fill();
      }
    }
    if (show.deck === 'sndM') {
      q = lay.kits.sndM[0]; c.fillStyle = '#0a0a14'; rr(c, q.x, q.y, q.w, q.h, 0.012); c.fill();
      c.strokeStyle = '#b6ff3c'; c.lineWidth = Math.max(px, 0.007); rr(c, q.x, q.y, q.w, q.h, 0.012); c.stroke();
      var cr = Math.min(q.w, q.h / 2) * 0.36;
      ring(q.x + q.w / 2, q.y + q.h * 0.28, cr); c.stroke(); ring(q.x + q.w / 2, q.y + q.h * 0.72, cr); c.stroke();
      q = lay.kits.sndM[1]; c.fillStyle = '#ffe14a'; rr(c, q.x, q.y, q.w, q.h, 0.01); c.fill();
      c.fillStyle = '#0a0a14'; c.fillRect(q.x + q.w * 0.2, q.y + q.h * 0.3, q.w * 0.6, q.h * 0.14); c.fillRect(q.x + q.w * 0.2, q.y + q.h * 0.58, q.w * 0.6, q.h * 0.14);
    }
    /* charging ports: a small socket with a lime power dot */
    if (show.extras) {
      for (i = 0; i < lay.kits.ext1.length; i++) {
        q = lay.kits.ext1[i]; c.fillStyle = '#e8ecff'; rr(c, q.x, q.y, q.w, q.h, 0.006); c.fill();
        c.fillStyle = '#12b23a'; ring(q.x + q.w / 2, q.y + q.h / 2, Math.min(q.w, q.h) * 0.24); c.fill();
      }
    }
    if (hi && lay.kits[hi]) outline(lay.kits[hi], hi === 'sndS' ? 0.02 : 0.016);
    /* shell outline */
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = Math.max(px, 0.01); rr(c, 0, 0, L, W, Math.min(k.nose, W / 2)); c.stroke();
    c.restore();
    return { view: 'cabin', vehicle: vid, deck: show.deck || '', trim: trim, extras: show.extras ? 1 : 0, highlight: hi && lay.kits[hi] ? hi : '', w: cw, h: ch };
  };

  /* ---------- boda bodas: cruiser (passenger), weaver (solo, indicators), loader (crate) ---------- */
  var BODA = {
    cruiser: { bike: '#e02929', jacket: '#eaff2e', helmet: '#f4f4f4' },
    weaver: { bike: '#2a6bff', jacket: '#ff7a1a', helmet: '#16161e' },
    loader: { bike: '#1f9d55', jacket: '#ff4fa8', helmet: '#ffd21f' }
  };
  Art.drawBoda = function (c, s, kind) {
    var k = BODA[kind] || BODA.cruiser;
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.beginPath(); c.ellipse(0.02 * s, 0.03 * s, 0.2 * s, 0.5 * s, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#05050a';
    rr(c, -0.05 * s, -0.5 * s, 0.1 * s, 0.26 * s, 0.045 * s); c.fill();
    rr(c, -0.055 * s, 0.26 * s, 0.11 * s, 0.24 * s, 0.045 * s); c.fill();
    c.fillStyle = k.bike;
    rr(c, -0.075 * s, -0.32 * s, 0.15 * s, 0.64 * s, 0.07 * s); c.fill();
    c.strokeStyle = '#d5d9ee'; c.lineWidth = 0.035 * s; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-0.19 * s, -0.25 * s); c.lineTo(0.19 * s, -0.25 * s); c.stroke();
    c.fillStyle = '#fff3b0'; circ(c, 0, -0.36 * s, 0.05 * s); c.fill();
    if (kind === 'loader') {
      c.fillStyle = '#9a6a35'; rr(c, -0.25 * s, 0.08 * s, 0.5 * s, 0.38 * s, 0.03 * s); c.fill();
      c.strokeStyle = '#5a3a18'; c.lineWidth = 0.02 * s;
      c.beginPath(); c.moveTo(-0.25 * s, 0.2 * s); c.lineTo(0.25 * s, 0.2 * s); c.moveTo(-0.25 * s, 0.34 * s); c.lineTo(0.25 * s, 0.34 * s);
      c.moveTo(0, 0.08 * s); c.lineTo(0, 0.46 * s); c.stroke();
      c.fillStyle = '#e9dcc0'; rr(c, -0.17 * s, 0.11 * s, 0.34 * s, 0.14 * s, 0.06 * s); c.fill();
    }
    if (kind === 'cruiser') {
      c.fillStyle = '#8f4dff';
      c.beginPath(); c.ellipse(0, 0.2 * s, 0.16 * s, 0.11 * s, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#1b1210'; circ(c, 0, 0.17 * s, 0.085 * s); c.fill();
    }
    c.fillStyle = k.jacket;
    c.beginPath(); c.ellipse(0, -0.02 * s, 0.18 * s, 0.125 * s, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 0.022 * s;
    c.beginPath(); c.moveTo(-0.12 * s, 0.03 * s); c.lineTo(0.12 * s, 0.03 * s); c.stroke();
    /* arms to the bars */
    c.strokeStyle = k.jacket; c.lineWidth = 0.05 * s;
    c.beginPath(); c.moveTo(-0.14 * s, -0.05 * s); c.lineTo(-0.17 * s, -0.24 * s); c.moveTo(0.14 * s, -0.05 * s); c.lineTo(0.17 * s, -0.24 * s); c.stroke();
    c.fillStyle = k.helmet; circ(c, 0, -0.09 * s, 0.1 * s); c.fill();
    c.fillStyle = kind === 'weaver' ? '#ff2d95' : 'rgba(0,0,0,0.3)';
    c.fillRect(-0.02 * s, -0.19 * s, 0.04 * s, 0.2 * s);
    c.fillStyle = 'rgba(255,255,255,0.7)'; circ(c, -0.035 * s, -0.125 * s, 0.025 * s); c.fill();
    c.fillStyle = '#ff2a2a'; rr(c, -0.04 * s, 0.47 * s, 0.08 * s, 0.04 * s, 0.015 * s); c.fill();
  };


  /* ---------- Career road users: an independent cyclist (0.4 x 1.0) and a private car (0.6 x 1.5) ---------- */
  Art.drawBodaCycle = function (c, s) {
    c.fillStyle = 'rgba(0,0,0,0.4)';
    c.beginPath(); c.ellipse(0.02 * s, 0.03 * s, 0.17 * s, 0.5 * s, 0, 0, Math.PI * 2); c.fill();
    /* two thin wheels, tyre and a pale rim line */
    var wy = [-0.33, 0.33], i;
    for (i = 0; i < 2; i++) {
      c.fillStyle = '#16161e'; c.beginPath(); c.ellipse(0, wy[i] * s, 0.036 * s, 0.17 * s, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#b9bfd0'; c.beginPath(); c.ellipse(0, wy[i] * s, 0.012 * s, 0.14 * s, 0, 0, Math.PI * 2); c.fill();
    }
    /* frame and rear carrier with a sack */
    c.strokeStyle = '#e8b81a'; c.lineWidth = 0.034 * s; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, -0.33 * s); c.lineTo(0, 0.33 * s); c.stroke();
    c.fillStyle = '#c9a56a'; rr(c, -0.1 * s, 0.2 * s, 0.2 * s, 0.22 * s, 0.05 * s); c.fill();
    c.strokeStyle = 'rgba(90,60,20,0.6)'; c.lineWidth = 0.014 * s;
    c.beginPath(); c.moveTo(-0.1 * s, 0.31 * s); c.lineTo(0.1 * s, 0.31 * s); c.stroke();
    /* handlebar */
    c.strokeStyle = '#cfd3df'; c.lineWidth = 0.03 * s;
    c.beginPath(); c.moveTo(-0.17 * s, -0.26 * s); c.lineTo(0.17 * s, -0.26 * s); c.stroke();
    /* legs on the pedals */
    c.strokeStyle = '#2a3350'; c.lineWidth = 0.05 * s;
    c.beginPath(); c.moveTo(-0.06 * s, 0.0); c.lineTo(-0.07 * s, 0.14 * s); c.moveTo(0.06 * s, 0.0); c.lineTo(0.07 * s, -0.04 * s); c.stroke();
    /* arms, shoulders, head with a yellow cap */
    c.strokeStyle = '#2fb36d'; c.lineWidth = 0.045 * s;
    c.beginPath(); c.moveTo(-0.1 * s, -0.08 * s); c.lineTo(-0.16 * s, -0.25 * s); c.moveTo(0.1 * s, -0.08 * s); c.lineTo(0.16 * s, -0.25 * s); c.stroke();
    c.fillStyle = '#2fb36d'; c.beginPath(); c.ellipse(0, -0.03 * s, 0.14 * s, 0.1 * s, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillRect(-0.1 * s, -0.01 * s, 0.2 * s, 0.018 * s);
    c.fillStyle = '#7a4a30'; circ(c, 0, -0.12 * s, 0.07 * s); c.fill();
    c.fillStyle = '#ffd21f'; circ(c, 0, -0.125 * s, 0.062 * s); c.fill();
    c.fillStyle = '#e6a800'; c.fillRect(-0.06 * s, -0.17 * s, 0.12 * s, 0.025 * s);
    /* tiny rear reflector */
    c.fillStyle = '#ff2a2a'; rr(c, -0.03 * s, 0.47 * s, 0.06 * s, 0.03 * s, 0.012 * s); c.fill();
  };

  Art.drawBodaCar = function (c, s) {
    var w = 0.6 * s, l = 1.5 * s, x = -w / 2, y = -l / 2, i;
    c.fillStyle = 'rgba(0,0,0,0.5)';
    rr(c, x - 0.03 * s, y + 0.03 * s, w + 0.06 * s, l + 0.04 * s, 0.15 * s); c.fill();
    c.fillStyle = '#111118';
    var ty = [0.15, 0.7];
    for (i = 0; i < 2; i++) {
      rr(c, x - 0.035 * s, y + ty[i] * l, 0.07 * s, 0.19 * s, 0.025 * s); c.fill();
      rr(c, x + w - 0.035 * s, y + ty[i] * l, 0.07 * s, 0.19 * s, 0.025 * s); c.fill();
    }
    c.fillStyle = '#7e2230';
    c.fillRect(x - 0.05 * s, y + 0.3 * l, 0.06 * s, 0.04 * s); c.fillRect(x + w - 0.01 * s, y + 0.3 * l, 0.06 * s, 0.04 * s);
    var g = c.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#6d1c29'); g.addColorStop(0.5, '#a8303f'); g.addColorStop(1, '#6d1c29');
    rr(c, x, y, w, l, 0.14 * s); c.fillStyle = g; c.fill();
    c.strokeStyle = 'rgba(20,0,10,0.55)'; c.lineWidth = Math.max(1, 0.012 * s); c.stroke();
    /* bonnet and boot creases */
    c.fillStyle = 'rgba(255,255,255,0.12)';
    rr(c, x + 0.08 * s, y + 0.04 * s, w - 0.16 * s, 0.14 * l, 0.04 * s); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.15)';
    rr(c, x + 0.08 * s, y + l - 0.2 * l, w - 0.16 * s, 0.14 * l, 0.04 * s); c.fill();
    /* cabin: windscreen, dark roof glass band, rear window */
    c.fillStyle = '#0d1a2e';
    poly(c, [[x + 0.07 * s, y + 0.3 * l], [x + w - 0.07 * s, y + 0.3 * l], [x + w - 0.1 * s, y + 0.4 * l], [x + 0.1 * s, y + 0.4 * l]]); c.fill();
    c.fillStyle = 'rgba(150,220,255,0.4)';
    poly(c, [[x + 0.1 * s, y + 0.31 * l], [x + 0.21 * s, y + 0.31 * l], [x + 0.17 * s, y + 0.39 * l], [x + 0.12 * s, y + 0.39 * l]]); c.fill();
    c.fillStyle = '#8c2634';
    rr(c, x + 0.08 * s, y + 0.41 * l, w - 0.16 * s, 0.27 * l, 0.04 * s); c.fill();
    c.fillStyle = '#0d1a2e';
    poly(c, [[x + 0.1 * s, y + 0.69 * l], [x + w - 0.1 * s, y + 0.69 * l], [x + w - 0.07 * s, y + 0.77 * l], [x + 0.07 * s, y + 0.77 * l]]); c.fill();
    /* lamps */
    c.fillStyle = '#fff4c0';
    rr(c, x + 0.05 * s, y + 0.012 * s, 0.14 * s, 0.05 * s, 0.02 * s); c.fill();
    rr(c, x + w - 0.19 * s, y + 0.012 * s, 0.14 * s, 0.05 * s, 0.02 * s); c.fill();
    c.fillStyle = '#ff2a2a';
    rr(c, x + 0.05 * s, y + l - 0.06 * s, 0.13 * s, 0.045 * s, 0.015 * s); c.fill();
    rr(c, x + w - 0.18 * s, y + l - 0.06 * s, 0.13 * s, 0.045 * s, 0.015 * s); c.fill();
  };

  /* top-down person: shoulders + head */
  Art.drawPerson = function (c, s, x, y, color, arm) {
    c.fillStyle = 'rgba(0,0,0,0.45)';
    rr(c, x - 0.125 * s, y - 0.04 * s, 0.28 * s, 0.13 * s, 0.06 * s); c.fill();
    if (arm) {
      c.strokeStyle = color; c.lineWidth = 0.05 * s; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x + 0.1 * s * arm, y); c.lineTo(x + 0.19 * s * arm, y - 0.11 * s); c.stroke();
      c.fillStyle = '#8a5a3c'; circ(c, x + 0.2 * s * arm, y - 0.125 * s, 0.028 * s); c.fill();
    }
    c.fillStyle = color;
    rr(c, x - 0.14 * s, y - 0.055 * s, 0.28 * s, 0.11 * s, 0.055 * s); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.22)';
    rr(c, x - 0.14 * s, y + 0.01 * s, 0.28 * s, 0.045 * s, 0.02 * s); c.fill();
    c.fillStyle = '#2a1a12'; circ(c, x, y - 0.012 * s, 0.062 * s); c.fill();
    c.fillStyle = '#8a5a3c'; circ(c, x, y - 0.035 * s, 0.034 * s); c.fill();
  };

  Art.drawCoin = function (c, s, x, y, r) {
    Art.drawGlow(c, '#ffd21f', x, y, r * 5, r * 5, 0.55);
    c.fillStyle = '#b8860b'; circ(c, x, y + r * 0.12, r); c.fill();
    c.fillStyle = '#ffd21f'; circ(c, x, y, r); c.fill();
    c.strokeStyle = '#fff3a8'; c.lineWidth = Math.max(1, r * 0.14); circ(c, x, y, r * 0.72); c.stroke();
    c.fillStyle = '#7a5200';
    c.font = '900 ' + (r * 1.15) + 'px ' + Art.FONT;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('K', x, y + r * 0.08);
  };

  /* ---------- passenger stage ---------- */
  var PAX_COLORS = ['#ff2d95', '#21e6ff', '#ffe14a', '#ff8a1f', '#b6ff3c'];
  Art.drawStage = function (c, s, e, t) {
    var w = 0.88 * s, l = 1.9 * s, x = -w / 2, y = -l / 2;
    var pulse = 0.5 + 0.5 * Math.sin(t * 6 + (e.id || 0));
    var col = e.taken ? 'rgba(182,255,60,0.25)' : '#b6ff3c';
    if (!e.taken) Art.drawGlow(c, '#b6ff3c', 0, 0, w * 2.4, l * 1.5, 0.25 + 0.15 * pulse);
    c.fillStyle = e.taken ? 'rgba(182,255,60,0.04)' : 'rgba(182,255,60,' + (0.1 + 0.08 * pulse) + ')';
    rr(c, x, y, w, l, 0.1 * s); c.fill();
    c.strokeStyle = col; c.lineWidth = Math.max(2, 0.045 * s);
    c.setLineDash([0.16 * s, 0.1 * s]); c.lineDashOffset = -t * 0.5 * s;
    rr(c, x, y, w, l, 0.1 * s); c.stroke();
    c.setLineDash([]);
    if (e.taken) return;
    /* chevrons pointing where to drive */
    c.strokeStyle = 'rgba(182,255,60,0.9)'; c.lineWidth = Math.max(2, 0.05 * s); c.lineJoin = 'round'; c.lineCap = 'round';
    for (var i = 0; i < 2; i++) {
      var cy = 0.62 * s - i * 0.22 * s - ((t * 0.5) % 0.22) * s;
      c.globalAlpha = 0.9 - i * 0.3;
      c.beginPath(); c.moveTo(-0.16 * s, cy + 0.1 * s); c.lineTo(0, cy); c.lineTo(0.16 * s, cy + 0.1 * s); c.stroke();
    }
    c.globalAlpha = 1;
    c.font = '900 ' + (0.2 * s) + 'px ' + Art.FONT;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#eaffc4';
    c.fillText('STAGE', 0, 0.12 * s);
    /* waiting passengers along both sides of the bay */
    var n = e.pax || 3;
    for (var p = 0; p < n; p++) {
      var side = p % 2 ? 1 : -1;
      var py = -0.62 * s + Math.floor(p / 2) * 0.26 * s + Math.sin(t * 7 + p * 1.7) * 0.02 * s;
      Art.drawPerson(c, s, side * 0.29 * s, py, PAX_COLORS[(p + (e.id || 0)) % PAX_COLORS.length], Math.sin(t * 9 + p) > 0 ? side : 0);
    }
    Art.drawCoin(c, s, 0, -0.2 * s + Math.sin(t * 5 + (e.id || 0)) * 0.05 * s, 0.13 * s);
  };

  /* ---------- pothole ---------- */
  Art.drawPothole = function (c, s, shape, t, accent) {
    var rng = MR.mulberry32(shape || 7), pts = [], inner = [], n = 11, i, a, r;
    for (i = 0; i < n; i++) {
      a = i / n * Math.PI * 2; r = 0.3 + rng() * 0.11;
      pts.push([Math.cos(a) * r * s * 1.12, Math.sin(a) * r * s * 0.86]);
      inner.push([Math.cos(a) * r * s * 0.72, Math.sin(a) * r * s * 0.55 + 0.02 * s]);
    }
    /* cracks */
    c.strokeStyle = 'rgba(0,0,0,0.75)'; c.lineWidth = Math.max(1, 0.022 * s); c.lineCap = 'round';
    for (i = 0; i < 5; i++) {
      a = rng() * Math.PI * 2;
      c.beginPath(); c.moveTo(Math.cos(a) * 0.3 * s, Math.sin(a) * 0.24 * s);
      c.lineTo(Math.cos(a + 0.2) * 0.47 * s, Math.sin(a + 0.2) * 0.37 * s);
      c.lineTo(Math.cos(a - 0.1) * 0.56 * s, Math.sin(a - 0.1) * 0.43 * s); c.stroke();
    }
    /* broken tarmac rim */
    poly(c, pts); c.fillStyle = '#5b4a3c'; c.fill();
    c.strokeStyle = '#c9a57a'; c.lineWidth = Math.max(1.5, 0.035 * s); c.stroke();
    c.save(); c.translate(0, 0.035 * s);
    poly(c, pts.map(function (p) { return [p[0] * 0.9, p[1] * 0.88]; })); c.fillStyle = '#120c0a'; c.fill();
    c.restore();
    /* muddy water with a neon reflection */
    poly(c, inner);
    var g = c.createLinearGradient(0, -0.2 * s, 0, 0.25 * s);
    g.addColorStop(0, '#0a1230'); g.addColorStop(1, '#27314f');
    c.fillStyle = g; c.fill();
    c.save(); c.clip();
    c.globalAlpha = 0.55 + 0.25 * Math.sin(t * 4 + (shape % 7));
    c.fillStyle = accent || '#21e6ff';
    c.fillRect(-0.16 * s, -0.02 * s, 0.32 * s, 0.035 * s);
    c.fillRect(-0.08 * s, 0.05 * s, 0.2 * s, 0.022 * s);
    c.restore();
    /* hazard pips so it reads at night */
    c.fillStyle = '#ff8a1f';
    for (i = 0; i < 3; i++) { a = -2.4 + i * 0.75; circ(c, Math.cos(a) * 0.5 * s, Math.sin(a) * 0.4 * s, 0.028 * s); c.fill(); }
  };

  /* ---------- askari checkpoint: boom, spikes, beacons, officer ---------- */
  Art.drawAskari = function (c, s, span, t, smashed) {
    var w = span * s - 0.1 * s, x = -w / 2, i;
    var flash = Math.floor(t * 5) % 2;
    /* cones leading in */
    for (i = 0; i < span + 1; i++) {
      var cx = x + (i / span) * w, cy = 0.62 * s;
      c.fillStyle = 'rgba(0,0,0,0.4)'; circ(c, cx + 0.02 * s, cy + 0.02 * s, 0.09 * s); c.fill();
      c.fillStyle = '#ff6a00'; circ(c, cx, cy, 0.085 * s); c.fill();
      c.fillStyle = '#fff'; circ(c, cx, cy, 0.05 * s); c.fill();
      c.fillStyle = '#ff6a00'; circ(c, cx, cy, 0.028 * s); c.fill();
    }
    /* spike strip */
    c.fillStyle = '#0a0a10'; c.fillRect(x, 0.16 * s, w, 0.09 * s);
    c.fillStyle = '#cfd6e6';
    var teeth = Math.round(w / (0.09 * s));
    for (i = 0; i < teeth; i++) {
      var tx = x + (i + 0.5) * (w / teeth);
      poly(c, [[tx - 0.03 * s, 0.25 * s], [tx, 0.13 * s], [tx + 0.03 * s, 0.25 * s]]); c.fill();
    }
    if (!smashed) {
      /* boom barrier, red and white */
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(x, -0.05 * s, w, 0.2 * s);
      rr(c, x, -0.1 * s, w, 0.18 * s, 0.04 * s); c.fillStyle = '#ffffff'; c.fill();
      c.save(); c.clip();
      c.fillStyle = '#e01b2f';
      var sw = 0.2 * s;
      for (var k = -1; k < w / sw + 1; k += 2) {
        poly(c, [[x + k * sw, -0.1 * s], [x + (k + 1) * sw, -0.1 * s], [x + (k + 1) * sw - 0.1 * s, 0.08 * s], [x + k * sw - 0.1 * s, 0.08 * s]]); c.fill();
      }
      c.restore();
      c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = Math.max(1, 0.018 * s); rr(c, x, -0.1 * s, w, 0.18 * s, 0.04 * s); c.stroke();
      c.fillStyle = '#10101a'; rr(c, -0.26 * s, -0.085 * s, 0.52 * s, 0.15 * s, 0.03 * s); c.fill();
      c.font = '900 ' + (0.13 * s) + 'px ' + Art.FONT;
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
      c.fillText('KANJO', 0, -0.005 * s);
    }
    /* end posts with red and blue beacons */
    var ends = [x, x + w];
    for (i = 0; i < 2; i++) {
      c.fillStyle = '#1a1a26'; rr(c, ends[i] - 0.08 * s, -0.14 * s, 0.16 * s, 0.26 * s, 0.04 * s); c.fill();
      var on = (flash === i);
      var col = i === 0 ? '#ff2a3c' : '#2f7bff';
      Art.drawGlow(c, col, ends[i], -0.01 * s, (on ? 1.6 : 0.8) * s, (on ? 1.6 : 0.8) * s, on ? 1 : 0.55);
      c.fillStyle = on ? '#fff' : col; circ(c, ends[i], -0.01 * s, 0.055 * s); c.fill();
    }
    /* the officer, hi-vis vest, waving a lit baton */
    var ax = 0, ay = -0.42 * s;
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.beginPath(); c.ellipse(ax + 0.02 * s, ay + 0.03 * s, 0.16 * s, 0.11 * s, 0, 0, Math.PI * 2); c.fill();
    var ang = -0.9 + Math.sin(t * 6) * 0.6;
    var bx = ax + 0.13 * s + Math.cos(ang) * 0.24 * s, by = ay + Math.sin(ang) * 0.24 * s;
    c.strokeStyle = '#17233f'; c.lineWidth = 0.05 * s; c.lineCap = 'round';
    c.beginPath(); c.moveTo(ax + 0.12 * s, ay); c.lineTo(ax + 0.13 * s + Math.cos(ang) * 0.1 * s, ay + Math.sin(ang) * 0.1 * s); c.stroke();
    Art.drawGlow(c, '#ff2a3c', bx, by, 0.5 * s, 0.5 * s, 0.8);
    c.strokeStyle = '#ff5a66'; c.lineWidth = 0.04 * s;
    c.beginPath(); c.moveTo(ax + 0.13 * s + Math.cos(ang) * 0.1 * s, ay + Math.sin(ang) * 0.1 * s); c.lineTo(bx, by); c.stroke();
    c.fillStyle = '#d7ff2e';
    c.beginPath(); c.ellipse(ax, ay, 0.15 * s, 0.1 * s, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#f4f6ff';
    c.fillRect(ax - 0.1 * s, ay - 0.085 * s, 0.03 * s, 0.17 * s); c.fillRect(ax + 0.07 * s, ay - 0.085 * s, 0.03 * s, 0.17 * s);
    c.fillStyle = '#17233f'; circ(c, ax, ay - 0.01 * s, 0.075 * s); c.fill();
    c.fillStyle = '#f4f4f4'; circ(c, ax, ay - 0.01 * s, 0.045 * s); c.fill();
    c.fillStyle = '#17233f'; c.fillRect(ax - 0.06 * s, ay - 0.1 * s, 0.12 * s, 0.035 * s);
  };

  /* Title icon for the kanjo checkpoint. Drawn for 38 to 56 px: a fat red and white boom, two
     glowing beacons and a hi-vis officer on a lifted backdrop, instead of the dense in-world art. */
  Art.drawAskariIcon = function (c) {
    c.fillStyle = '#2a2f58'; rr(c, -26, -26, 52, 52, 10); c.fill();
    Art.drawGlow(c, '#ff2a3c', -19, 9, 34, 34, 0.9);
    Art.drawGlow(c, '#2f7bff', 19, 9, 34, 34, 0.9);
    /* officer: lime vest, white cap, glowing baton */
    c.strokeStyle = '#ff4a5c'; c.lineWidth = 4; c.lineCap = 'round';
    Art.drawGlow(c, '#ff2a3c', 17, -19, 22, 22, 0.9);
    c.beginPath(); c.moveTo(9, -9); c.lineTo(17, -19); c.stroke();
    c.fillStyle = '#d7ff2e'; c.beginPath(); c.ellipse(0, -8, 13, 8.5, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#0b1026'; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = '#f4f6ff'; c.fillRect(-9, -9.5, 18, 2.6);
    c.fillStyle = '#17233f'; circ(c, 0, -10, 6.4); c.fill();
    c.fillStyle = '#ffffff'; circ(c, 0, -10.5, 4.3); c.fill();
    c.fillStyle = '#17233f'; c.fillRect(-5.5, -17, 11, 3);
    /* boom */
    rr(c, -24, 3, 48, 12, 3); c.fillStyle = '#ffffff'; c.fill();
    c.save(); c.clip();
    c.fillStyle = '#ff1f38';
    for (var k = -1; k < 5; k += 1) { poly(c, [[-24 + k * 12, 3], [-18 + k * 12, 3], [-23 + k * 12, 15], [-29 + k * 12, 15]]); c.fill(); }
    c.restore();
    c.strokeStyle = '#0b1026'; c.lineWidth = 1.5; rr(c, -24, 3, 48, 12, 3); c.stroke();
    /* beacons */
    c.fillStyle = '#ff5a68'; circ(c, -20, 9, 5); c.fill(); c.fillStyle = '#fff'; circ(c, -20, 9, 2.4); c.fill();
    c.fillStyle = '#5aa0ff'; circ(c, 20, 9, 5); c.fill(); c.fillStyle = '#fff'; circ(c, 20, 9, 2.4); c.fill();
    /* spikes */
    c.fillStyle = '#e6ebfa';
    for (var i = 0; i < 6; i++) { poly(c, [[-21 + i * 8, 24], [-18 + i * 8, 18], [-15 + i * 8, 24]]); c.fill(); }
  };

  Art.drawRepair = function (c, s, t) {
    var b = 1 + Math.sin(t * 6) * 0.08, r = 0.3 * s * b;
    Art.drawGlow(c, '#ff5fa2', 0, 0, r * 5, r * 5, 0.7);
    c.strokeStyle = '#ffd0e4'; c.lineWidth = Math.max(2, 0.04 * s);
    circ(c, 0, 0, r * 1.25); c.stroke();
    Art.heartPath(c, 0, 0, r);
    c.fillStyle = '#ff3d8b'; c.fill();
    c.fillStyle = '#fff';
    c.fillRect(-0.03 * s, -0.13 * s, 0.06 * s, 0.22 * s); c.fillRect(-0.11 * s, -0.05 * s, 0.22 * s, 0.06 * s);
  };
  Art.heartPath = function (c, x, y, r) {
    c.beginPath();
    c.moveTo(x, y + r * 0.9);
    c.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.75, y - r * 1.15, x, y - r * 0.38);
    c.bezierCurveTo(x + r * 0.75, y - r * 1.15, x + r * 1.5, y - r * 0.1, x, y + r * 0.9);
    c.closePath();
  };

  /* ---------- sprite cache (rebuilt on resize) ---------- */
  Art.buildSprites = function (s) {
    var out = {}, c, x;
    c = mk(0.9 * s, 1.75 * s); x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); Art.drawMatatu(x, s);
    out.van = { img: c, w: 0.9, h: 1.75 };
    c = mk(0.7 * s, 1.25 * s); x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); Art.drawTuk(x, s);
    out.tuk = { img: c, w: 0.7, h: 1.25 };
    c = mk(0.75 * s, 1.5 * s); x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); Art.drawCar(x, s);
    out.car = { img: c, w: 0.75, h: 1.5 };
    c = mk(0.8 * s, 1.7 * s); x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); Art.drawMpv(x, s);
    out.mpv = { img: c, w: 0.8, h: 1.7 };
    c = mk(0.6 * s, 1.2 * s); x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); Art.drawBodaCycle(x, s);
    out.boda_cycle = { img: c, w: 0.6, h: 1.2 };
    c = mk(0.85 * s, 1.7 * s); x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); Art.drawBodaCar(x, s);
    out.boda_car = { img: c, w: 0.85, h: 1.7 };
    /* the player sprite: the matatu in Classic, the Career vehicle on a Career trip (Art.setPlayer) */
    Object.defineProperty(out, 'matatu', { enumerable: true, get: function () { return out[Art.player] || out.van; } });
    var kinds = ['cruiser', 'weaver', 'loader'];
    for (var i = 0; i < kinds.length; i++) {
      c = mk(0.7 * s, 1.2 * s); x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); Art.drawBoda(x, s, kinds[i]);
      out['boda_' + kinds[i]] = { img: c, w: 0.7, h: 1.2 };
    }
    /* headlights: a soft radial falloff, brightest at the lamps and gone by about 3 lanes ahead.
       Two overlapping lobes (one per lamp), each a radial gradient whose focus sits on the lamp
       and whose outer circle reaches forward, squeezed sideways. No wedge, no hard edge. */
    var CW = 2.6, CH = 3.5, BACK = 0.35;            /* sprite size in lane units; lamp sits BACK above the bottom */
    c = mk(CW * s, CH * s); x = c.getContext('2d');
    x.globalCompositeOperation = 'lighter';
    for (var lamp = -1; lamp <= 1; lamp += 2) {
      x.save();
      x.translate(c.width / 2 + lamp * 0.17 * s, c.height - BACK * s);
      x.rotate(lamp * 0.05);
      x.scale(0.62, 1);
      var hg = x.createRadialGradient(0, 0, 0.02 * s, 0, -1.45 * s, 1.6 * s);
      hg.addColorStop(0, 'rgba(255,246,200,0.42)');
      hg.addColorStop(0.1, 'rgba(255,243,190,0.28)');
      hg.addColorStop(0.28, 'rgba(255,240,180,0.16)');
      hg.addColorStop(0.5, 'rgba(255,238,176,0.08)');
      hg.addColorStop(0.75, 'rgba(255,236,172,0.03)');
      hg.addColorStop(1, 'rgba(255,236,172,0)');
      x.fillStyle = hg;
      x.fillRect(-3 * s, -3.2 * s, 6 * s, 3.6 * s);
      x.restore();
    }
    out.cone = { img: c, w: CW, h: CH, back: BACK, reach: 3.05 };
    return out;
  };

  /* small legend icons for the title screen */
  Art.icon = function (canvas, type) {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var size = 56;
    canvas.width = size * dpr; canvas.height = size * dpr;
    var c = canvas.getContext('2d');
    c.scale(dpr, dpr); c.translate(size / 2, size / 2);
    if (type === 'stage') { Art.drawPerson(c, 90, -13, 8, '#ff2d95', -1); Art.drawPerson(c, 90, 12, 10, '#21e6ff', 0); Art.drawCoin(c, 90, 2, -10, 11); }
    else if (type === 'boda') { Art.drawBoda(c, 46, 'cruiser'); }
    else if (type === 'pothole') { Art.drawPothole(c, 52, 4242, 1, '#21e6ff'); }
    else if (type === 'askari') { Art.drawAskariIcon(c); }
    else if (type === 'horn') {
      Art.drawGlow(c, '#21e6ff', 0, 0, 60, 60, 0.6);
      c.fillStyle = '#21e6ff'; poly(c, [[-16, -6], [-6, -6], [8, -16], [8, 16], [-6, 6], [-16, 6]]); c.fill();
      c.strokeStyle = '#ffe14a'; c.lineWidth = 3; c.lineCap = 'round';
      c.beginPath(); c.arc(8, 0, 9, -0.8, 0.8); c.stroke(); c.beginPath(); c.arc(8, 0, 16, -0.8, 0.8); c.stroke();
    }
  };
})();
