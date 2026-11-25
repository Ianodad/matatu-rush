/* Matatu Rush: DOM wiring, input, main loop, event to effects mapping, read-only test API.

   Career: the title's Career button opens the Depot. The Depot has a Trip tab (the route card for the next trip, the
   kanjo line, the two pre-trip risk toggles and Drive), a Map tab (phase 3: hubs 1 to 3, their routes and links,
   licence states with locked reasons, licence purchase; phase 4: drive a route without its licence as a labelled
   risk), a Base tab (the Garage: vehicle strip, preview with locked class lines, purchase; phase 4: an impounded
   vehicle with its trip counter and release fee, and the one class above a licence as a labelled risk) and a Permits
   tab (phase 4: hub stage permits, class endorsements and the last kanjo receipt). While the Depot is open the sim
   idles in its title mode. A caught crew gets the receipt screen. There is no path that pays an officer.
   Query flags for tests and screenshots (all optional):
     ?career=1        open the Depot on load (Trip tab)       ?career=base   open the Depot on its Base tab
     ?career=map      open the Depot on its Map tab           ?career=permits  open the Depot on its Permits tab
     ?career=receipt  open the receipt of the last catch saved in kanjo.last (the Permits tab if there is none)
     ?career=base&preview=mpv       Base with that vehicle in the preview (tuk, car, mpv or van; owned or not)
     ?career=1&autostart=1          start a Career trip at once (real player input)
     ?career=1&autostart=1&autopilot=1   the same trip on autopilot, which banks and writes nothing
     ?career=1&trip=ROUTE&vehicle=ID     a preview trip on any phase 3 route with any vehicle that route licenses,
                      without the unlock path (for example trip=h1a&vehicle=car for a rural murram trip, trip=h2a&vehicle=mpv
                      or trip=h3a&vehicle=van for a town tarmac trip, trip=x12&vehicle=mpv for a mixed trip). A preview
                      trip banks nothing and writes nothing, with or without &autopilot=1.
                      Phase 4 adds, for preview trips only: &overload=1 (the overload toggle), &roadside=1 (roadside
                      pickups without a permit), &permit=1 (the hub's stage permit owned: roadside stops legal),
                      &unlicensed=1 (no route licence), and the one class above the licence as the vehicle (for example
                      trip=h2a&vehicle=van), with &endorsed=1 for the endorsed, lawful version. The inspection comes from
                      the seed as in a real trip; a caught preview shows the receipt with nothing charged. Written seeds
                      for the overload pair (?career=1&trip=h1b&vehicle=tuk&overload=1&autopilot=1): seed=1 is waved
                      through and completes, seed=5 is stopped at a checkpoint (clamped) and shows the receipt.
     ?seed=N          fixed seed for Classic and Career trips (otherwise a Career trip seed comes from the route runs)
   Phase 5 adds:
     ?career=crew     open the Depot on its Crew tab (mtaa respect, rank, the rank ladder, dent and trust, crew skills)
     ?career=parts&preview=ID[&part=KEY]   Base on that owned vehicle's parts view (Performance, Comfort and capacity,
                      Night lights), optionally with one card picked (KEY is p:PART or k:KIT, for example p:steer, k:sndM)
     Conditions come from the trip seed and the save, never from a flag (5.11: no debug override). A preview trip rolls
     what a real trip on the same save would with Headlights owned (phase 6). Written seeds on a save past the first rain
     (flags.firstRain 1):
       trip=h1b&vehicle=car&seed=3   rural night        trip=h2a&vehicle=car&seed=7    town night
       trip=h2a&vehicle=car&seed=6   day, wet road      trip=h1b&vehicle=car&seed=1    day, rain and mud
       trip=h2b&vehicle=car&seed=1   day, hill fog      trip=h2b&vehicle=tuk&seed=11   night and fog (reveal floor)
       trip=x12&vehicle=car&seed=50  night and rain     trip=h2a&vehicle=car&seed=12   dusk
   Phase 6 (revision 8.3): Headlights are a Career-wide unlock bought in Base (Night lights section). Until they are owned
   every real Career trip, by hand or on autostart autopilot, is a day trip, and the Trip tab route card and the Map route
   detail show the padlock row "Night trips locked: buy headlights in Base". Preview trips (?trip=) roll as if owned.
     ?career=parts&preview=tuk&part=p:headlights   the Headlights card
   Phase 7 (revision 8): the Melody horn is sold for the 14-seater van. Picking a kit card shows it in the cabin view of
   the parts header (a hooter style has no art: its sound plays once), on an owned, a not owned and an impounded vehicle,
   and writes nothing. The Settings sheet (low volume kits, reduced flash) opens from the Crew tab and from the pause
   sheet of a real Career trip; each change is one write of that one setting.
     ?career=parts&preview=van&part=k:hoot2        the Melody horn card (any vehicle id opens its parts view, owned or not)
     ?career=crew&settings=1                       the Crew tab with the Settings sheet open */
(function () {
  'use strict';
  var MR = window.MR, A = MR.Audio, R = MR.Render, Art = MR.Art, C = MR.CONST, D = MR.Data, P = MR.Progress;
  function $(id) { return document.getElementById(id); }

  var g = MR.createGame();
  var params = MR.params;
  var fixedSeed = (params.seed !== undefined && isFinite(parseInt(params.seed, 10))) ? (parseInt(params.seed, 10) >>> 0) : null;
  var screen = 'title';       /* 'title' | 'game' | 'pause' | 'over' | 'depot' */
  /* the Career trip in progress or just ended: { route, vehicle, seed, result }; null in Classic Rush */
  var career = null;
  var depot = { tab: 'trip', preview: null, confirm: false, mapRoute: null, licConfirm: false, permit: null, permitConfirm: false, relConfirm: false,
    baseView: 'vehicles', part: null, partConfirm: false, crew: null, crewConfirm: false, kitPrev: null, kitTaps: 0 };
  var setFrom = '';           /* where the Settings sheet was opened from: '' (closed) | 'depot' | 'pause' */
  var TABS = ['trip', 'map', 'base', 'permits', 'crew'], TAB_ID = { trip: 'tabTrip', map: 'tabMap', base: 'tabBase', permits: 'tabPermits', crew: 'tabCrew' };
  var PANE_ID = { trip: 'paneTrip', map: 'paneMap', base: 'paneBase', permits: 'panePermits', crew: 'paneCrew' };
  var receiptShown = null;    /* the receipt on screen: { receipt, preview, written } */
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  var acc = 0, last = 0, overAt = 0, overTimer = null, hitStop = 0;
  var hud = {};

  var el = {
    canvas: $('game'), hud: $('hud'), controls: $('controls'),
    title: $('title'), pause: $('pause'), over: $('over'), depot: $('depot'), receipt: $('receipt'), kBadge: $('kBadge'),
    score: $('score'), best: $('best'), zone: $('zone'), speed: $('speed'), hearts: $('hearts'),
    combo: $('combo'), comboX: $('comboX'), comboBar: $('comboBar'), demoTag: $('demoTag'),
    horn: $('btnHorn'), hornFill: $('hornFill'), hornLbl: $('hornLbl'), live: $('live'),
    /* phase 9: the overlap button (Career, a vehicle that owns overlap) */
    ovl: $('btnOvl'), ovlFill: $('ovlFill'), ovlLbl: $('ovlLbl'), ovlPips: $('ovlPips'), ovlWhy: $('ovlWhy'),
    /* revision 8.4: the trip-HUD Respect chip (spec 7.1), shown on a real Career trip only */
    rChip: $('rChip')
  };

  function announce(msg) { el.live.textContent = msg; }

  /* Revision 8.4 (REV8-4-RESPECT 7.1). The trip HUD Respect chip. One line beside the fare: `Respect +6`, or
     `Respect +12 max` in the muted colour when the trip cap is hit. Updates in place on every counted event; its
     total always matches what P.bankRun will write (both go through D.playAward). Career trips only (absent in
     Classic, preview and autopilot): hidden when there is no career, when it is a preview or autopilot run, or
     when counts has never been touched. No toast, flash, shake or sound; it is a plain DOM text update. */
  function updateRChip() {
    if (!el.rChip) return;
    /* a real Career trip (not preview, not autopilot) is the only one with career.counts; autopilot and preview start
       with career set but counts absent, so the chip stays hidden. Called after g.start (so g.stats is reset), on
       every earning event, and once per HUD frame so dist crossings and the quit-to-crash row flip are picked up. */
    var show = !!(career && career.counts);
    if (!show) { if (!el.rChip.hidden) el.rChip.hidden = true; return; }
    var st = g.stats || { nearMiss: 0, passengers: 0 };
    /* Running total on the chip: action points earned so far, plus the completion row the trip would pay now (0 before
       one full segment, 1 after, 2 at the terminus). The bank runs the same function, so a completed trip ends at the
       same number the chip shows at the terminus. "max" fires when the trip cap is reached (3 x segs). */
    var endNow = g.endReason === 'terminus' ? 'terminus' : (g.dist >= D.PLAY.trip.minDist ? 'crash' : 'quit');
    var award = D.playAward({ endReason: endNow, dist: Math.round(g.dist), passengers: st.passengers,
      hoots: career.counts.hoots, boosts: career.counts.boosts, scattered: career.counts.scattered,
      nearMiss: st.nearMiss, chains: career.counts.chains }, career.route, career.vehicle);
    var txt = 'Respect +' + award.total + (award.atMax ? ' max' : '');
    if (el.rChip.hidden) el.rChip.hidden = false;
    if (el.rChip.textContent !== txt) el.rChip.textContent = txt;
    el.rChip.classList.toggle('max', !!award.atMax);
    el.rChip.setAttribute('aria-label', 'Respect so far ' + award.total + (award.atMax ? ', trip cap reached' : ''));
  }

  /* ---------- screens ---------- */
  function show(name) {
    screen = name;
    el.title.hidden = name !== 'title';
    el.pause.hidden = name !== 'pause';
    el.over.hidden = name !== 'over';
    el.depot.hidden = name !== 'depot';
    el.receipt.hidden = name !== 'receipt';
    if (name !== 'title') $('howto').hidden = true;
    if (setFrom && name !== setFrom) { setFrom = ''; $('settings').hidden = true; }
    el.hud.hidden = name === 'title' || name === 'depot' || name === 'receipt';
    el.controls.hidden = !(name === 'game' || name === 'pause');
    measureHud();
    var focusEl = name === 'title' ? $('btnStart') : name === 'pause' ? $('btnResume') : name === 'over' ? $('btnAgain') : name === 'receipt' ? $('btnRcptPermits') :
      name === 'depot' ? (depot.tab !== 'trip' ? $(TAB_ID[depot.tab]) : ($('btnDrive').hidden ? ($('btnReload').hidden ? $('tabMap') : $('btnReload')) : $('btnDrive'))) : null;
    if (focusEl) { try { focusEl.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    else if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }

  /* tells the renderer where the HUD ends so canvas announcements can sit just under it */
  function measureHud() {
    if (el.hud.hidden) return;
    /* narrow road-side gutter: stack pause and mute so they stay off the right lane */
    var v = R.layout();
    el.hud.classList.toggle('narrow', v.w - (v.roadX + v.roadW) < 118);
    var b = Math.max(el.hud.querySelector('.hud-score').getBoundingClientRect().bottom, el.hud.querySelector('.hud-mid').getBoundingClientRect().bottom);
    el.hud.style.setProperty('--hud-b', Math.round(b) + 'px');
    var hb = b + 10;
    if (!el.demoTag.hidden) hb = Math.max(hb, el.demoTag.getBoundingClientRect().bottom + 8);
    R.setHudBottom(hb);
  }

  function refreshMuteUi() {
    var txt = A.muted ? 'Sound: Off' : 'Sound: On';
    $('btnMute').textContent = txt; $('btnMutePause').textContent = txt;
    var ids = ['btnMute', 'btnMutePause', 'btnMuteHud'];
    for (var i = 0; i < ids.length; i++) $(ids[i]).setAttribute('aria-pressed', A.muted ? 'true' : 'false');
    $('btnMuteHud').setAttribute('aria-label', A.muted ? 'Unmute sound' : 'Mute sound');
  }
  function toggleMute() {
    A.setMuted(!A.muted);
    refreshMuteUi();
    if (!A.muted) A.sfx.click();
    announce(A.muted ? 'Sound off' : 'Sound on');
  }

  function openHow() { $('howto').hidden = false; try { $('btnHowClose').focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  function closeHow() { $('howto').hidden = true; try { $('btnHow').focus({ preventScroll: true }); } catch (e) { /* ignore */ } }

  /* ---------- Settings (phase 7, revision 8): low volume kits and reduced flash ----------
     One sheet, opened from the Crew tab of the Depot and from the pause sheet of a real Career trip. Each toggle is one
     write of that one setting (P.setSetting), refused when another tab has written. The values are applied at once: the
     audio level of every hooter style, and a body class that turns every kit blink steady. */
  function applySettings() {
    var se = P.settings();
    A.lowVolumeStyle = !!se.lowVolumeStyle;
    document.body.classList.toggle('rflash', !!se.reducedFlash);
    /* phase 9: the overlap strip, arrow, bar and hazards blink steady too */
    R.reducedFlash = !!se.reducedFlash;
  }
  function settingsLine() {
    var se = P.settings();
    return 'Low volume ' + (se.lowVolumeStyle ? 'on' : 'off') + ', reduced flash ' + (se.reducedFlash ? 'on' : 'off');
  }
  function renderSettings() {
    var se = P.settings(), stale = P.status().readOnly === 'stale', html = '';
    for (var i = 0; i < D.SETTINGS.length; i++) {
      var d = D.SETTINGS[i], on = se[d.key] === 1;
      html += '<li><button type="button" class="tog set" data-set="' + d.key + '" aria-pressed="' + on + '"' + (stale ? ' disabled' : '') + '>' + esc(d.name) + ': ' + (on ? 'On' : 'Off') + '</button>' +
        '<p class="sethelp">' + esc(d.help) + '.</p></li>';
    }
    $('setList').innerHTML = html;
    $('setNote').hidden = !stale;
    $('setNote').textContent = stale ? 'Career was changed in another tab. Reload to change settings.' : '';
  }
  function openSettings(from) {
    setFrom = from; P.checkStale(); renderSettings();
    $('settings').hidden = false;
    try { ($('setList').querySelector('button:not([disabled])') || $('btnSetClose')).focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  function closeSettings() {
    var from = setFrom; setFrom = ''; $('settings').hidden = true;
    if (from === 'depot') renderDepot();
    try { (from === 'pause' ? $('btnPauseSettings') : $('btnOpenSettings')).focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  function onSettingsClick(e) {
    var t = e.target.closest ? e.target.closest('button[data-set]') : null;
    if (!t) return;
    var key = t.getAttribute('data-set'), on = P.settings()[key] !== 1, res = P.setSetting(key, on), d = null;
    for (var i = 0; i < D.SETTINGS.length; i++) if (D.SETTINGS[i].key === key) d = D.SETTINGS[i];
    applySettings(); renderSettings();
    if (res.ok) announce(d.name + (on ? ' on. ' + d.help + '.' : ' off.'));
    else announce(res.reason === 'stale' ? 'Career was changed in another tab. Reload to continue.' : 'Not possible.');
    try { $('setList').querySelector('[data-set="' + key + '"]').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
  }

  function newSeed() {
    if (fixedSeed !== null) return fixedSeed;
    return ((Date.now() & 0xffffffff) ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  }

  /* Classic Rush: g.start(seed, autopilot) with no config, exactly as v1.0.0, and the matatu on the road.
     Career: the trip config is built from the route and vehicle (js/data.js) and passed as the third argument. */
  function startGame(autopilot, fromGesture, careerTrip) {
    if (overTimer) { clearTimeout(overTimer); overTimer = null; }
    if (fromGesture) { A.init(); }
    A.intensity = 0; A.nitro = false;
    if (A.created) { A.resume(); A.startMusic(); }
    R.clearFx();
    acc = 0; hitStop = 0;
    hud = {};
    career = careerTrip || null;
    if (career) {
      Art.setPlayer(career.vehicle);
      /* phase 5: the trip's conditions (time of day, rain, fog) from the seed and the save, and the vehicle's Base tiers,
         fitted tyre and the crew go into the run config; the route card showed the same conditions before departure */
      if (!career.cond) career.cond = P.conditions(career.route, career.seed, !!career.preview);
      var lo = P.loadout(career.vehicle);
      career.load = { up: lo.up, fit: lo.fit, crew: lo.crew, cond: { light: career.cond.light, rain: career.cond.rain, fog: career.cond.fog }, bp: lo.bp, pimp: lo.pimp };
      var cfg = D.runConfig(career.route, career.vehicle, career.seed, career.plan, career.load);
      career.warned = {}; career.surf = ''; career.seen = 0; career.papers = 0; career.waved = 0;
      /* Revision 8.4 (REV8-4-RESPECT 3.1, 3.3): the Career-layer event counters for play Respect. Not on g.stats (so
         the Classic snapshot and the 23 golden hashes stay untouched). Allocated only for a real Career trip (not
         autopilot, not preview), so updateRChip's guards and the bank's refuse() paths stay in agreement. hoots =
         full-meter horn press with g.cfg.nitroOn off (a stock tuk tuk, or an overlap burst was not the one running);
         boosts = full-meter horn with nitroOn on (a nitro start) or an overlap charge started; scattered = sum of
         ev.scattered over every horn press; chains = pickup events whose combo equals the class comboCap (a full
         chain, one credit per chain streak; see EVAL); pulloffs = lifetime only, earns nothing. */
      if (!autopilot && !career.preview) career.counts = { hoots: 0, boosts: 0, scattered: 0, chains: 0, pulloffs: 0, chainAt: 0 };
      setTrip(D.tripView(career.route, career.vehicle, cfg.zones, career.cond, cfg.lanes || null)); /* phase 8: the lane table too */
      if (A.setHooter) { A.setHooter(lo.fit.hoot || ''); A.lowVolumeStyle = !!P.get().settings.lowVolumeStyle; }
      /* the pause sheet offers Settings on a real trip only: an autopilot or a preview trip writes nothing at all */
      $('btnPauseSettings').hidden = !!autopilot || !!career.preview;
      if (A.setRain) A.setRain(!!career.cond.rain);
      g.start(career.seed, !!autopilot, cfg);
      updateRChip();                            /* Revision 8.4 (Codex R2 round 1): read fresh g.stats and g.endReason after g.start reset them */
      setSurface();
    } else {
      Art.setPlayer('van');
      setTrip(null); if (A.setSurface) A.setSurface('');
      if (A.setHooter) A.setHooter(''); if (A.setRain) A.setRain(false);
      $('btnPauseSettings').hidden = true;      /* Classic Rush: its pause sheet is as it was */
      g.start(newSeed(), !!autopilot);
      updateRChip();                            /* Classic has no career: the chip stays hidden */
    }
    setCanvasLabel();
    setBadge();
    el.demoTag.hidden = !g.autopilot;
    $('btnQuit').textContent = career ? 'Quit to Depot' : 'Quit to menu';
    show('game');
    var first = stopName(0);
    R.banner('TWENDE!', Art.PAL.yellow, career ? D.ROUTES[career.route].name.toUpperCase() : first);
    var cw = career ? condWords(career.cond, D.ROUTES[career.route]) : '';
    if (career && career.cond && (career.cond.light !== 'day' || career.cond.rain || career.cond.fog)) R.status(condChip(career.cond), career.cond.light === 'day' ? '#9fd8ff' : '#ffd28a');
    announce((career ? 'Trip started on the ' + D.ROUTES[career.route].name + '. ' + (cw ? cw + ' ' : '') : 'Game started. ') + first);
  }
  function startCareer(autopilot, fromGesture) {
    if (P.checkStale()) { openDepot(); return; }
    var cur = P.current();
    /* the vehicle class filter: a trip starts on a licensed route with a free vehicle that is lawful there, or as a risk
       the player picked and saw labelled (no licence, one class too big), never anything else */
    if (!cur.vehicle || !P.canStart(cur.route, cur.vehicle).ok) { openDepot('trip'); return; }
    var seed = fixedSeed !== null ? fixedSeed : P.tripSeed(cur.route);
    startGame(autopilot, fromGesture, { route: cur.route, vehicle: cur.vehicle, seed: seed, plan: P.plan(seed), overload: cur.overload, offstage: cur.offstage, result: null, cond: P.conditions(cur.route, seed) });
  }
  /* ?trip=ROUTE&vehicle=ID: a preview trip for screenshots, without the unlock path. Only a pair the route licence
     allows, or the one class above it. Phase 4 risk flags build the same trip plan a real trip would have. It banks
     nothing and writes nothing. */
  function flag(k) { return params[k] !== undefined && params[k] !== '0'; }
  function startPreviewTrip(routeId, vehicleId, autopilot) {
    if (!D.drivable(routeId, vehicleId)) return false;
    var seed = fixedSeed !== null ? fixedSeed : P.tripSeed(routeId);
    var ctx = { licensed: !flag('unlicensed') || D.ROUTES[routeId].tier < 1, endorsed: flag('endorsed'), permit: flag('permit'), overload: flag('overload'), offstage: flag('roadside') };
    /* a preview trip rolls its conditions from the seed and the save's flags and counters, as if Headlights is owned
       (phase 6), so the written screenshot seeds keep their night, rain and fog on any save */
    var cond = P.conditions(routeId, seed, true);
    ctx.tod = cond.light;
    startGame(autopilot, false, { route: routeId, vehicle: vehicleId, seed: seed, plan: D.tripPlan(routeId, vehicleId, seed, ctx), overload: ctx.overload, offstage: ctx.offstage, result: null, preview: true, cond: cond });
    return true;
  }
  /* the canvas description (copy nit from phase 3): Classic keeps its Nairobi night label; a Career trip says what is
     really on the road (the vehicle, the area and the surface, by day) */
  var CLASSIC_LABEL = el.canvas.getAttribute('aria-label');
  var AREA_WORD = { rural: 'a rural', town: 'a town', trunk: 'a trunk' };
  var LIGHT_WORD = { day: 'by day', night: 'at night', dusk: 'at dusk', dawn: 'at dawn' };
  function setCanvasLabel() {
    if (!career) { el.canvas.setAttribute('aria-label', CLASSIC_LABEL); return; }
    var r = D.ROUTES[career.route], v = D.VEHICLES[career.vehicle], sf = D.surfaceOf(r), c = career.cond || { light: 'day' };
    el.canvas.setAttribute('aria-label', 'Matatu Rush game view: a ' + v.name.toLowerCase() + ' on ' + AREA_WORD[D.areaOf(r)] + ' ' +
      (sf === 'mixed' ? 'murram and tarmac' : sf) + ' road ' + LIGHT_WORD[c.light] + (c.rain ? ' in the rain' : '') + (c.fog ? ', fog on the hill' : '') + ', the ' + r.name + ', ' + D.HUBS[r.hub].name);
  }
  /* 5.9 and 5.11: the trip's conditions in words, the same on the route card, the start of the run and the canvas label.
     Weather never changes a fare; only the time of day does (the night premium). */
  var LIGHT_LINE = { day: 'Day', night: 'Night: slower, fare +6%', dusk: 'Dusk: light fades, fare +3%', dawn: 'Dawn: light comes up, fare +3%' };
  function condWords(c, r) {
    if (!c) return '';
    var t = 'Departs ' + c.depart + '. ' + LIGHT_LINE[c.light] + '.';
    if (c.rain) t += c.mud && c.wet ? ' Rain: the murram is mud, the tarmac is wet.' : (c.mud ? ' Rain: the murram is mud.' : ' Rain: wet road.');
    if (c.fog) t += ' Fog on the hill.';
    return t;
  }
  function condChip(c) {
    var w = [];
    if (c.light !== 'day') w.push(c.light.toUpperCase());
    if (c.rain) w.push(c.mud ? 'RAIN AND MUD' : 'WET ROAD');
    if (c.fog) w.push('FOG');
    return w.join(', ');
  }
  /* the HUD kanjo badge: Compliant on a route with kanjo when the crew commits no offence, Risk when it does, nothing
     on the village loop or in Classic */
  function setBadge() {
    var b = el.kBadge, r = career ? D.ROUTES[career.route] : null;
    if (!career || !career.plan || r.tier < 1) { b.hidden = true; return; }
    b.hidden = false;
    b.className = 'kbadge ' + (career.plan.compliant ? 'ok' : 'risk');
    $('kBadgeT').textContent = career.plan.compliant ? 'COMPLIANT' : 'RISK';
    b.setAttribute('aria-label', career.plan.compliant ? 'Compliant: papers in order' : 'Risk trip: ' + career.plan.offences.length + (career.plan.offences.length === 1 ? ' offence' : ' offences'));
  }
  /* Kanjo checkpoints are inspections (6.3). UI only: the sim counts every checkpoint that passes behind the vehicle
     (g.kanjoSeen) and stops it at the first one after the inspection point. A compliant crew is waved on with "Papers in
     order"; a crew committing an offence that is not stopped this time is only waved on. */
  function kanjoWatch() {
    if (!career || !career.plan || g.kanjoSeen <= career.seen) return;
    var n = g.kanjoSeen - career.seen;
    career.seen = g.kanjoSeen;
    if (g.caught) return;  /* the clamp has its own banner and the receipt */
    if (career.plan.compliant) {
      career.papers += n;
      R.banner('PAPERS IN ORDER', Art.PAL.lime, 'KANJO WAVES YOU ON');
      el.kBadge.classList.remove('pulse'); void el.kBadge.offsetWidth; el.kBadge.classList.add('pulse');
      if (A.sfx.ready) A.sfx.ready();
      announce('Kanjo inspection. Papers in order. Waved on.');
    } else {
      career.waved += n;
      R.status('KANJO WAVED YOU ON', '#ffb24a');
      announce('Kanjo checkpoint passed.');
    }
  }
  /* renderer and audio hooks for the trip's surfaces and zones (null in Classic, the title and the Depot) */
  function setTrip(t) { if (R.setTrip) R.setTrip(t); }
  function surfAt(level) { var r = D.ROUTES[career.route]; return r.surf.charAt(Math.min(r.segs - 1, Math.max(0, level))); }
  function setSurface() {
    if (!career) return;
    var ch = surfAt(Math.floor(g.dist / D.SEG_LEN));
    if (ch !== career.surf) { career.surf = ch; if (A.setSurface) A.setSurface(ch); }
  }
  /* phase 8 (revision 8.1) copy for a narrowing: the banner, the status chips and the screen-reader lines. Proposed. */
  /* fixes 1 to 3: how long the narrowing warning holds its spot (AC-1: at least 3.0 s) */
  var NARROW_HOLD = 3.5;
  /* the combo chip's rect while it shows (CSS px), for the renderer to keep banners clear of it */
  var avoidSet = false;
  function comboRect() {
    if (el.combo.hidden || el.hud.hidden) return null;
    var r = el.combo.getBoundingClientRect();
    return r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
  }
  /* AC-3: the KEEP LEFT reminder is on from a narrowing's sign event to its lane end (the end of the taper, the laneEnd
     event, where a vehicle still in the ending lane is moved left), in any lane, running or paused. Read from the sim's
     own per-pinch event counter, so it can never outlive the trip or carry into the next one. */
  function keepLeftOn() {
    if (!career || !g.cfg.lanes || !g.laneEv || (g.mode !== 'running' && g.mode !== 'paused')) return false;
    for (var i = 0; i < g.laneEv.length; i++) if (g.laneEv[i] === 1) return true;
    return false;
  }
  var LANE_COPY = {
    narrow: 'ROAD NARROWS', narrowSub: 'RIGHT LANE ENDS. KEEP LEFT',
    narrowSay: 'Road narrows ahead. The right lane ends. Keep left.',
    merge: 'MOVED LEFT', mergeSay: 'The right lane ended. You were moved into the left lane. Nothing lost.',
    verge: 'WAIT ON THE VERGE', vergeSay: 'Waiting on the verge at half pace until the lane beside you is clear. Nothing lost.',
    widen: 'LANE OPENS', widenSay: 'Lane opens. Three lanes again.',
    widenWaitSay: 'Lane opens. The verge is a lane again. Three lanes.'
  };
  /* Yield zones: a warning comes first, a full screen of road before the zone (the roadside sign comes into view at
     the same moment), then the zone itself. UI only: the sim already holds the pace, the horn and the combo timer. */
  var WARN_AHEAD = 26;
  function zoneWatch() {
    if (!career || g.mode !== 'running') return;
    var zs = g.cfg.zones;
    for (var i = 0; i < zs.length; i++) {
      if (career.warned[i] || g.dist < zs[i].at - WARN_AHEAD) continue;
      career.warned[i] = 1;
      var e = D.ENCOUNTERS[zs[i].kind];
      /* copy nit from phase 3: e is the encounter table entry, which has no kind field; the zone carries the kind */
      var sub = zs[i].kind === 'bump' ? 'EASE OVER IT' : 'SLOW DOWN. NO HOOTING';
      R.banner(e.sign, '#ffb24a', sub);
      (career.warnings = career.warnings || []).push(zs[i].kind + ': ' + e.sign + ' / ' + sub);
      if (A.sfx.yieldWarn) A.sfx.yieldWarn();
      announce(e.name + ' ahead. The matatu slows down for it. No hooting, the combo waits.');
    }
    var y = !!g.yielding;
    if (y !== career.inZone) { career.inZone = y; if (y) R.status('GIVE WAY', '#ffb24a'); }
  }
  /* the HUD stop label: a Classic zone name, or the Career stop of the trip */
  function stopName(level) {
    if (!career) return g.zoneName(level);
    var r = D.ROUTES[career.route];
    return r.stops[Math.min(level, r.segs - 1)];
  }
  function stopLabel() {
    if (!career) return g.zoneName();
    var r = D.ROUTES[career.route];
    return 'STOP ' + (Math.min(g.level, r.segs - 1) + 1) + ' OF ' + r.segs;
  }
  /* a route's best fare from the save (0 for a route the save does not hold, as on a preview trip) */
  function routeBest(id) { var rs = P.get().routes; return Object.prototype.hasOwnProperty.call(rs, id) ? rs[id].best : 0; }
  function vehicleOf() { return career ? D.VEHICLES[career.vehicle] : null; }
  /* revision 8.2: a stock tuk tuk hoots only; with a bought Nitro boost tier its horn is horn nitro (the run config says) */
  function hootOnly() { return !!vehicleOf() && !g.cfg.nitroOn; }
  function ovlOn() { return !!career && !!g.cfg.overlap; }
  /* phase 9 (revision 8.2) copy for overlap: banners, chips, the greyed reasons and the screen-reader lines. Proposed
     (Banja). No line about the real law (Rada first) and none that presents overlapping as a way to earn Respect. */
  var OVL_COPY = {
    start: 'OVERLAP!', startSay: "Overlap. You're on the other side. No fares while you're out there.",
    merge: 'MERGE BACK', mergeSay: 'Merge back. The arrow shows your lane.',
    kanjo: 'KANJO AHEAD: PULL IN', kanjoSay: 'Kanjo ahead. Pulling in to your lane.',
    divided: 'DIVIDED ROAD: NO OVERLAP', dividedSay: 'Divided road ahead. Pulling in. No overlap here.',
    narrow: 'NARROW ROAD: NO OVERLAP', narrowSay: 'Narrow road ahead. Pulling in. No overlap here.',
    zoneSay: 'Slow zone ahead. Pulling in.', stageSay: 'The stage is close. Pulling in.',
    wait: 'WAIT', extSay: 'No lane is clear yet. Waiting on the other side.', holdSay: 'Holding until a lane is clear. Nothing lost.',
    endSay: 'Back in your lane.', on: 'OVERLAP ON', onSay: 'Overlap on. The horn waits and its meter is kept.',
    why: { Kanjo: 'Kanjo', Zone: 'Zone', Divided: 'Divided', Narrow: 'Narrow', Cooling: 'Cooling', Empty: 'None left', Wait: 'Wait', Stage: 'Stage' },
    whySay: { Kanjo: 'No overlap: kanjo ahead.', Zone: 'No overlap in a slow zone.', Divided: 'No overlap: divided road.', Narrow: 'No overlap: narrow road.',
      Cooling: 'Overlap is cooling down.', Empty: 'No overlap left this trip.', Wait: 'Overlap: wait a moment.', Stage: 'No overlap this close to the stage.' }
  };

  function pauseGame() {
    if (g.mode !== 'running') return;
    g.mode = 'paused';
    A.suspend();
    show('pause');
    announce('Paused');
  }
  function resumeGame() {
    if (g.mode !== 'paused') return;
    g.mode = 'running';
    acc = 0;
    A.resume();
    show('game');
    announce('Resumed');
  }
  function toTitle() {
    if (overTimer) { clearTimeout(overTimer); overTimer = null; }
    A.stopMusic(); A.resume();
    g.reset(1, false);
    g.mode = 'title';
    R.clearFx();
    career = null; Art.setPlayer('van'); setTrip(null); if (A.setSurface) A.setSurface('');
    setCanvasLabel();
    $('titleBest').textContent = 'Best fare: ' + MR.formatKsh(g.best);
    show('title');
  }

  /* ---------- Career: bank the run, the Depot and Base ---------- */
  /* One write per run end, applied before any result screen is shown. Guard one of two: an autopilot run is never
     sent to the progress store (progress.js refuses one as well). */
  function bankCareer(reason) {
    if (!career || career.result) return;
    /* revision 8.4 (Codex R2 round 1 must-fix 5): match the refuse() contract in P.bankRun, so a refused result carries
       play: null the same way bankRun would. Autopilot and preview both earn nothing and write nothing. */
    if (g.autopilot) { career.result = { ok: false, written: false, reason: 'autopilot', banked: 0, bonus: 0, fare: g.score, play: null }; return; }
    if (career.preview) { career.result = { ok: false, written: false, reason: 'preview', banked: 0, bonus: 0, fare: g.score, play: null }; return; }
    var st = g.stats;
    var ct = career.counts || { hoots: 0, boosts: 0, scattered: 0, chains: 0, pulloffs: 0 };
    career.result = P.bankRun({
      route: career.route, vehicle: career.vehicle, endReason: reason, score: g.score,
      dist: Math.round(g.dist), pickups: st.pickups, passengers: st.passengers, nearMiss: st.nearMiss, smashed: st.smashed,
      hits: st.hits.pothole + st.hits.boda + st.hits.askari, bestCombo: st.bestCombo,
      seed: career.seed, overload: !!career.overload, offstage: !!career.offstage, offences: career.plan ? career.plan.offences : [],
      checkpoints: g.kanjoSeen, contacts: g.cycleHits,
      /* revision 8.4: the Career-layer event counters go into D.playAward inside the bankRun write; progress.js clamps them */
      hoots: ct.hoots, boosts: ct.boosts, scattered: ct.scattered, chains: ct.chains, pulloffs: ct.pulloffs
    });
  }
  function quitCareer() {
    if (career && (g.mode === 'paused' || g.mode === 'running')) bankCareer('quit');
    openDepot();
  }
  function openDepot(tab) {
    if (overTimer) { clearTimeout(overTimer); overTimer = null; }
    A.stopMusic(); A.resume();
    g.reset(1, false);
    g.mode = 'title';
    R.clearFx();
    career = null; Art.setPlayer('van'); setTrip(null); if (A.setSurface) A.setSurface('');
    setCanvasLabel();
    if (tab) depot.tab = tab;
    depot.confirm = false; depot.licConfirm = false; depot.permitConfirm = false; depot.relConfirm = false; depot.partConfirm = false; depot.crewConfirm = false;
    P.checkStale();
    renderDepot();
    show('depot');
  }
  function setTab(tab) {
    depot.tab = tab; depot.confirm = false; depot.licConfirm = false; depot.permitConfirm = false; depot.relConfirm = false; depot.partConfirm = false; depot.crewConfirm = false;
    if (tab !== 'base') depot.baseView = 'vehicles';
    renderDepot();
    try { $(TAB_ID[tab]).focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  function statRow(dt, dd) { return '<div><dt>' + dt + '</dt><dd>' + dd + '</dd></div>'; }
  var LOCK = '<svg class="lk" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2" fill="none" stroke-width="2"/><rect x="3" y="7" width="10" height="7.5" rx="1.6"/></svg>';
  /* revision 8.3: the padlock row of the Trip tab route card and the Map route detail while Headlights are not owned.
     The glyph is aria-hidden; the text is read out. */
  var NIGHT_LOCK = LOCK + '<span class="nlt">Night trips locked: buy headlights in Base</span>';
  var TICK = '<svg class="tk" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8.5l3.5 3.5 7.5-8" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var WARN = '<svg class="wn" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5l7 13H1z"/><path d="M8 6v4M8 12v.5" stroke="#1a1000" stroke-width="1.8" stroke-linecap="round"/></svg>';
  /* the wheel clamp mark of an impounded vehicle */
  var CLAMP = '<svg class="clp" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke-width="2.2"/><circle cx="8" cy="8" r="2"/><rect x="1" y="6.6" width="14" height="2.8" rx="1"/></svg>';
  /* 4.6 / drop 10: seats and combo cap are class facts that no part changes, shown locked: "bigger class only" */
  function classRow(label) { return '<div class="cls"><dt>' + LOCK + label + '</dt><dd>bigger class only</dd></div>'; }
  var SURF_WORD = { murram: 'Murram all the way', tarmac: 'Tarmac all the way', mixed: '' };
  function surfLine(r) {
    if (r.surf.indexOf('m') >= 0 && r.surf.indexOf('t') >= 0) {
      var parts = [], i = 0;
      while (i < r.surf.length) {
        var ch = r.surf.charAt(i), n = 0;
        while (i < r.surf.length && r.surf.charAt(i) === ch) { i++; n++; }
        parts.push((parts.length ? (ch === 'm' ? 'then murram' : 'then tarmac') + ' for ' + n : (ch === 'm' ? 'Murram' : 'Tarmac') + ' for ' + n + (n > 1 ? ' stops' : ' stop')));
      }
      return parts.join(', ');
    }
    return SURF_WORD[D.surfaceOf(r)];
  }
  function cap(w) { return w.charAt(0).toUpperCase() + w.slice(1); }
  function classesText(r) {
    var out = [];
    for (var i = 0; i < D.VEHICLE_ORDER.length; i++) if (D.allows(r.id, D.VEHICLE_ORDER[i])) out.push(D.VEHICLES[D.VEHICLE_ORDER[i]].name);
    return out.join(', ');
  }
  /* the route's kanjo in one phrase (6.3): none on the village loop, else the tier */
  function kanjoWord(r) { return r.tier < 1 ? 'No kanjo.' : 'Kanjo: ' + D.KANJO.tierName[r.tier].toLowerCase() + '.'; }
  /* the route card line: surface, stops, kanjo, and this trip's conditions from its seed */
  function routeLine(r, seed, tod) {
    var c = D.tripConditions(r.id, seed, tod), extra = '';
    if (c.market) extra = ' Market day today.';
    else if (r.enc.herd) extra = ' Herds may cross.';
    else if (r.enc.school) extra = tod === 'night' ? ' Speed bump.' : ' School crossing and speed bump.';
    var mixed = D.surfaceOf(r) === 'mixed';
    return surfLine(r) + '. ' + (mixed ? '' : r.segs + ' stops. ') + kanjoWord(r) + extra;
  }
  function pct(p) { return Math.round(p * 100) + '%'; }
  var OFF_SHORT = { overload: 'overloading', offstage: 'roadside pickups without a permit', pirate: 'no route licence', oversize: 'vehicle too big for the route' };
  /* what would have made each offence legal, with today's price where one applies (receipt and risk lines) */
  function legalText(off, routeId, vehicleId) {
    var r = D.ROUTES[routeId], h = D.HUBS[r.hub];
    if (off === 'overload') return 'Leave the overload toggle off. More seats come with a bigger licensed class.';
    if (off === 'offstage') return 'The ' + h.name + ' stage permit, ' + MR.formatKsh(h.stagePermit) + ', makes roadside pickups legal stops (Permits tab).';
    if (off === 'pirate') return 'The route licence, ' + MR.formatKsh(r.price) + ' (Map tab).';
    return 'The class endorsement for this route, ' + MR.formatKsh(D.endorsePrice(r)) + ' (Permits tab), or a class the licence covers.';
  }
  /* one plain line for a risk trip: the offences, the catch chance and what a catch costs (6.5) */
  function riskLine(plan, vehicleId) {
    var names = plan.offences.map(function (o) { return OFF_SHORT[o]; });
    var t = 'Risk: ' + names.join(', ') + '. ' + pct(plan.p) + ' catch chance. If caught: trip over, fine ' + MR.formatKsh(plan.fineTotal);
    if (plan.impound) t += ', vehicle held 3 trips or ' + MR.formatKsh(plan.release) + ' to release';
    return t + '.';
  }
  function renderDepot() {
    var save = P.get(), cur = P.current(), r = D.ROUTES[cur.route], v = cur.vehicle ? D.VEHICLES[cur.vehicle] : null, stale = !P.canChange();
    $('dWallet').textContent = MR.formatKsh(save.cash);
    var notes = P.notices(), nb = $('dNotices');
    nb.innerHTML = notes.map(function (n) { return '<p class="note ' + n.id + '">' + n.text + '</p>'; }).join('');
    nb.hidden = notes.length === 0;
    if (TABS.indexOf(depot.tab) < 0) depot.tab = 'trip';
    for (var ti = 0; ti < TABS.length; ti++) {
      var on = depot.tab === TABS[ti], tb = $(TAB_ID[TABS[ti]]);
      tb.setAttribute('aria-selected', on ? 'true' : 'false'); tb.tabIndex = on ? 0 : -1;
    }
    for (var pi = 0; pi < TABS.length; pi++) $(PANE_ID[TABS[pi]]).hidden = depot.tab !== TABS[pi];
    /* Trip tab: the route for the next trip (any licensed route, and the one picked as a no-licence risk), the vehicle
       for it, the kanjo line with the two risk toggles, and Drive */
    var lic = [], i;
    for (i = 0; i < D.ROUTE_ORDER.length; i++) if (P.licensed(D.ROUTE_ORDER[i]) || D.ROUTE_ORDER[i] === r.id) lic.push(D.ROUTE_ORDER[i]);
    var sel = $('rcSelect');
    sel.innerHTML = lic.map(function (id) { return '<option value="' + id + '"' + (id === r.id ? ' selected' : '') + '>' + esc(D.ROUTES[id].name) + (P.licensed(id) ? '' : ' (no licence)') + '</option>'; }).join('');
    sel.hidden = lic.length < 2;
    $('paneTrip').querySelector('.route').classList.toggle('picker', lic.length >= 2);
    $('rcName').textContent = r.name;
    $('rcHub').textContent = 'Hub ' + D.HUBS[r.hub].n + ': ' + D.HUBS[r.hub].name;
    var seed = fixedSeed !== null ? fixedSeed : P.tripSeed(r.id);
    var nc = P.conditions(r.id, seed);
    $('rcLineT').textContent = routeLine(r, seed, nc ? nc.light : 'day');
    /* the scripted first rain trip: the notice below says it all, so the condition line keeps only the departure */
    $('rcCond').textContent = nc && nc.scripted ? condWords({ depart: nc.depart, light: nc.light, fog: nc.fog }, r) : condWords(nc, r);
    $('rcCond').className = 'rcond ' + (nc ? nc.light : 'day') + (nc && nc.rain ? ' rain' : '') + (nc && nc.fog ? ' fog' : '');
    /* revision 8.3: while Headlights are not owned the card says so in one padlock row, from the first trip. The
       conditions line above reads as any day trip and never says what the seed would have rolled. */
    $('rcNight').hidden = P.headlights();
    var fr = $('rcFirstRain');
    fr.hidden = !(nc && nc.scripted);
    if (nc && nc.scripted) fr.textContent = 'First rain: the murram is mud' + (nc.wet ? ', the tarmac wet' : '') + '. Take a smaller vehicle, a tarmac route, or go slower.';
    $('rcVehicle').textContent = v ? v.name + (cur.oversize ? ', too big for this licence' : (D.nitroOf(v, P.loadout(v.id).up.nitro).on ? ', horn nitro' : ', hoot only')) : 'None for this route';
    $('rcBonus').textContent = v ? MR.formatKsh(D.tripBonus(r, v, { stage: save.crew.stage, tod: nc ? nc.light : 'day', bp: P.loadout(v.id).bp.total })) : 'KSh 0';
    $('rcBest').textContent = MR.formatKsh(Object.prototype.hasOwnProperty.call(save.routes, r.id) ? save.routes[r.id].best : 0);
    renderRisk(r, v, cur, seed);
    var can = !!v && P.canStart(r.id, v.id).ok;
    $('btnDrive').hidden = stale || !can; $('btnReload').hidden = !stale;
    var nd = $('rcNoDrive');
    nd.hidden = stale || can;
    if (!can) nd.textContent = 'No vehicle you own is free and licensed here. It takes: ' + classesText(r) + '.';
    renderMap(save, cur, stale);
    renderPermits(save, cur, stale);
    /* Base tab: strip, preview, purchase */
    if (!depot.preview || !D.VEHICLES[depot.preview]) depot.preview = cur.vehicle || 'tuk';
    var html = '';
    for (i = 0; i < D.VEHICLE_ORDER.length; i++) {
      var id = D.VEHICLE_ORDER[i], card = P.vehicleCard(id), dv = D.VEHICLES[id], held = card.state === 'owned' && card.impound > 0;
      html += '<li><button type="button" class="tile ' + card.state + (held ? ' held' : '') + (id === depot.preview ? ' on' : '') + (id === cur.vehicle && card.state === 'owned' ? ' next' : '') + '" data-vehicle="' + id + '" aria-pressed="' + (id === depot.preview) + '">' +
        '<span class="tn">' + dv.name + '</span>' +
        '<span class="tb">' + (held ? CLAMP + 'Impounded, ' + card.impound + (card.impound === 1 ? ' trip' : ' trips') : (card.state === 'owned' ? 'Owned, level ' + card.level : card.badge)) + '</span>' +
        (id === cur.vehicle && card.state === 'owned' ? '<span class="tx">Next trip</span>' : '') + '</button></li>';
    }
    $('strip').innerHTML = html;
    var pid = depot.preview, pv = D.VEHICLES[pid], pc = P.vehicleCard(pid), gr = D.GRIP[pid].m;
    /* revision 8.4 R3 (spec 7.3): the small tier tag beside the vehicle name ("Dere band") so a player learns the ladder */
    $('pvName').innerHTML = esc(pv.name) + (pc.state === 'owned' ? '<span class="pvplate">: ' + esc(save.vehicles[pid].name) + '</span>' : '') +
      (pc.rank ? '<span class="tiertag" aria-label="Respect band ' + esc(pc.rank) + '">' + esc(pc.rank) + '</span>' : '');
    $('pvStats').innerHTML = statRow('Top speed', D.kmh(pv.top) + ' km/h') + statRow('Horn', D.nitroOf(pv, pc.state === 'owned' ? (save.vehicles[pid].up.nitro || 0) : 0).on ? 'Nitro ' + D.nitroOf(pv, pc.state === 'owned' ? (save.vehicles[pid].up.nitro || 0) : 0).time + ' s' : 'Hoot only') +
      statRow('On murram', Math.round(gr.speed * 100) + (pv.rank > D.MURRAM_MAX_RANK ? '%, endorsed' : '% pace')) +
      statRow('Trip bonus', D.drivable(r.id, pid) ? MR.formatKsh(D.tripBonus(r, pv)) : 'Not here') +
      classRow('Seats: ' + pv.seats + ' (class)') + classRow('Combo cap: x' + pv.comboCap + ' (class)');
    Art.preview($('pvCanvas'), pid);
    var act = '';
    if (depot.confirm && pc.state === 'available' && !stale) {
      act = '<p class="ask" id="buyAsk">Buy the ' + pv.name + ' for ' + MR.formatKsh(pv.price) + '? Wallet after: ' + MR.formatKsh(save.cash - pv.price) + '.</p>' +
        '<div class="row"><button id="btnBuyYes" type="button" class="cta buy">Buy <small>' + MR.formatKsh(pv.price) + '</small></button>' +
        '<button id="btnBuyNo" type="button" class="ghost">Cancel</button></div>';
    } else if (pc.state === 'owned' && pc.impound > 0) {
      /* 6.5 impound (drop 16): held at the county pound, visible and inspectable; nothing can be bought or fitted for it
         until it is released. Release is one write: the fixed release fee (never a location factor) and the impound. */
      var fee = pv.release, short = Math.max(0, fee - save.cash);
      act = '<p class="state hold" id="holdLine">' + CLAMP + 'Impounded: ' + pc.impound + (pc.impound === 1 ? ' more trip' : ' more trips') + ' in another vehicle, or pay the release fee. Nothing can be bought or fitted for it until released.</p>';
      if (depot.relConfirm && !stale && !short) {
        act += '<p class="ask" id="relAsk">Pay the release fee of ' + MR.formatKsh(fee) + '? Wallet after: ' + MR.formatKsh(save.cash - fee) + '.</p>' +
          '<div class="row"><button id="btnRelYes" type="button" class="cta buy">Release <small>' + MR.formatKsh(fee) + '</small></button>' +
          '<button id="btnRelNo" type="button" class="ghost">Cancel</button></div>';
      } else if (stale) act += '<p class="state">Reload to pay</p>';
      else if (short) act += '<p class="state lock">Release fee ' + MR.formatKsh(fee) + ': ' + MR.formatKsh(short) + ' short</p>';
      else act += '<button id="btnRel" type="button" class="cta buy">Release <small>' + MR.formatKsh(fee) + '</small></button>';
    } else if (pc.state === 'owned') {
      if (pid === cur.vehicle) act = '<p class="state ' + (cur.oversize ? 'risk' : 'ok') + '">' + (cur.oversize ? 'Set for your next trip, as a risk: too big for this licence' : 'Set for your next trip') + '</p>';
      else if (P.legal(r.id, pid)) act = '<button id="btnUse" type="button" class="ghost use">Use for next trip</button>';
      else if (D.isOversize(r.id, pid)) {
        /* 6.4 "Vehicle too big for the route": the one class above the licence, offered as a labelled risk */
        var op = D.tripPlan(r.id, pid, 0, { licensed: P.licensed(r.id), permit: cur.permit, overload: cur.overload, offstage: cur.offstage });
        act = '<p class="state risk">Too big for the ' + esc(r.name) + ' licence. ' + esc(riskLine(op, pid)) + '</p>' +
          '<button id="btnUseRisk" type="button" class="ghost use risk">Use anyway, as a risk</button>';
      } else act = '<p class="state">Not licensed on the ' + esc(r.name) + '. Pick a route for it on the Map.</p>';
    } else if (pc.state === 'available') {
      act = stale ? '<p class="state">Reload to buy</p>' : '<button id="btnBuy" type="button" class="cta buy">Buy <small>' + MR.formatKsh(pv.price) + '</small></button>';
    } else {
      /* revision 8.4 R3 (spec 7.3): on a Respect-locked vehicle (need === 'respect') the reason itself names the band
         and the points to go; if cash is also short, pc.shortCash carries the gap and we append it as a second line */
      act = '<p class="state lock">Locked: ' + esc(pc.reason) + (pc.need === 'respect' && pc.shortCash ? ' ' + MR.formatKsh(pc.shortCash) + ' short' : '') + '</p>';
    }
    /* phase 5: an owned vehicle opens its Base sections (upgrades, parts and kits). An impounded one is inspected here, in
       the preview, and has no path to buy, fit or equip until it is released (its parts view, if opened, is inspect only). */
    /* phase 7 (REV8-RESPECT 7): a vehicle that is not owned, and an impounded one, can open the same view to preview
       kits. Nothing can be bought, fitted or equipped there (every card is locked with its reason). */
    if (!depot.confirm && !depot.relConfirm) act += pc.state === 'owned' && !(pc.impound > 0) ? '<button id="btnParts" type="button" class="ghost parts">Parts<span class="lng"> and kits</span></button>' :
      '<button id="btnParts" type="button" class="ghost parts prev">Preview kits</button>';
    $('pvAction').innerHTML = act;
    var partsOn = depot.baseView === 'parts';
    if (!partsOn) depot.baseView = 'vehicles';
    $('baseVehicles').hidden = partsOn; $('baseParts').hidden = !partsOn;
    if (partsOn) { renderParts(save, stale); fitParts(); }
    else { $('partList').innerHTML = ''; $('partDetail').innerHTML = ''; $('ppStats').innerHTML = ''; $('ppName').textContent = ''; depot.kitPrev = null; }
    renderCrew(save, stale);
  }

  /* ---------- Base sections (phase 5, 4.6): Performance, Comfort and capacity, Night lights ----------
     Each row is a card: a tiered part, a tyre compound (one fitted), a revision 8 kit (equipped one per slot) or passenger
     extras. Picking a row previews it in the stat panel and shows its detail; buying asks once and is one write. A locked
     card shows its reason and has no buy button. An impounded vehicle can be inspected, never bought for or fitted. */
  function pctBp(bp) { var x = Math.round(bp) / 100; return (x % 1 ? x.toFixed(2).replace(/0$/, '') : String(x)) + '%'; }
  function rowKeys(vid) {
    var out = [];
    for (var i = 0; i < D.SECTIONS.length; i++) {
      var sec = D.SECTIONS[i], rows = [];
      for (var j = 0; j < sec.items.length; j++) {
        var p = D.PARTS[sec.items[j]];
        if (p.kind === 'kit') { for (var k = 0; k < p.kits.length; k++) rows.push('k:' + p.kits[k]); continue; }
        rows.push('p:' + p.id);
        if (p.install) for (var m = 0; m < p.install.length; m++) rows.push('k:' + p.install[m]);
      }
      out.push({ sec: sec, rows: rows });
    }
    return out;
  }
  function cardOf(vid, key) { return key.charAt(0) === 'k' ? P.kitCard(vid, key.slice(2)) : P.partCard(vid, key.slice(2)); }
  var KIT_FAMILY = { deck: 'Sound install', hoot: 'Hooter style', trim: 'Interior trim' };
  function rowName(key) {
    var id = key.slice(2);
    if (key.charAt(0) === 'k') { var k = D.KITS[id]; return KIT_FAMILY[k.slot] + ' ' + k.size + ': ' + k.name; }
    return D.PARTS[id].name;
  }
  function rowSub(c) {
    if (c.kind === 'unlock') return c.owned ? 'Owned, every vehicle' : 'Not owned';
    if (c.kind === 'kit') return c.state === 'owned' ? (c.equipped ? 'Owned, equipped' : 'Owned') : (c.pts ? '+' + c.pts + ' respect' : 'Kit');
    if (c.kind === 'tyre') return (c.tier ? 'Tier ' + c.tier + ' of ' + c.max : 'Not owned') + (c.fitted ? ', fitted' : '');
    return 'Tier ' + c.tier + ' of ' + c.max;
  }
  function rowBadge(c) {
    if (c.state === 'notsold') return 'Not sold';
    if (c.state === 'top') return 'Fully fitted';
    if (c.state === 'owned' && (c.kind === 'kit' || c.kind === 'unlock')) return 'Owned';
    if (c.buyable) return MR.formatKsh(c.price);
    return c.need === 'cash' ? MR.formatKsh(c.price) : 'Locked';
  }
  /* the stat panel of a vehicle with these tiers, fit and kits (derived; 4.6 "pace, lane change, ride, night lamps") */
  function statSet(vid, up, fit, pimp) {
    var v = D.VEHICLES[vid], ty = D.tyreOf(up, fit), bp = D.tripBonusBp(up.seats || 0, pimp);
    var tyName = { m: 'Murram ' + (up.tyreM || 0), w: 'Wet road ' + (up.tyreW || 0), a: 'All-round' }[ty.fit] || 'Stock';
    return [
      ['Pace', ((up.engine || 0) ? '+' + ((up.engine || 0) * 1.5) + '%' : 'Stock')],
      ['Lane change', String(v.laneRate + 0.5 * (up.steer || 0))],
      ['Ride', 'Grace ' + Math.min(2, ((up.body || 0) >= 1 ? 1.8 : 1.5) + 0.1 * (up.susp || 0)).toFixed(1) + ' s'],
      ['Night lamps', 'x' + D.lampFactor(v, up).toFixed(3)],
      ['Combo time', (5.5 + 0.4 * (up.sound || 0)).toFixed(1) + ' s'],
      ['Tyre', tyName],
      ['Kit respect', String(pimp)],
      ['Trip bonus', '+' + pctBp(bp.total) + ' / 6%'],
      ['Respect fare', '+' + pctBp(bp.term) + ' nominal, ' + pctBp(bp.applied) + ' applied'],
      /* revision 8.2 (10.2): nitro time and multiplier, overlap time and charges */
      ['Horn', D.nitroOf(v, up.nitro).on ? 'Nitro ' + D.nitroOf(v, up.nitro).time + ' s x' + D.nitroOf(v, up.nitro).mult : 'Hoot only']
    ].concat(D.hasOverlap(vid) ? [['Overlap', (up.ovl || 0) ? D.OVERLAP.dur[up.ovl - 1].toFixed(1) + ' s, ' + D.OVERLAP.charges[up.ovl - 1] + (D.OVERLAP.charges[up.ovl - 1] === 1 ? ' charge' : ' charges') : 'None']] : []);
  }
  function renderParts(save, stale) {
    var vid = depot.preview, v = D.VEHICLES[vid], ve = save.vehicles[vid], lo = P.loadout(vid), groups = rowKeys(vid), html = '', i, j, keys = [];
    for (i = 0; i < groups.length; i++) {
      html += '<li class="hub reached"><p class="hh"><span class="hn">' + esc(groups[i].sec.name) + '</span></p><ul class="mroutes">';
      for (j = 0; j < groups[i].rows.length; j++) {
        var key = groups[i].rows[j], c = cardOf(vid, key);
        keys.push(key);
        var cls = c.state === 'owned' || c.state === 'top' ? 'licensed' : (c.buyable ? 'available' : 'locked');
        html += '<li><button type="button" class="mr part ' + cls + (c.state === 'notsold' ? ' notsold' : '') + (depot.part === key ? ' on' : '') + '" data-part="' + key + '" aria-pressed="' + (depot.part === key) + '">' +
          '<span class="mn">' + esc(rowName(key)) + '</span><span class="ms">' + esc(rowSub(c)) + '</span>' +
          '<span class="mb">' + esc(rowBadge(c)) + (cls === 'locked' && c.state !== 'notsold' ? LOCK : '') + '</span></button></li>';
      }
      html += '</ul></li>';
    }
    $('partList').innerHTML = html;
    if (keys.indexOf(depot.part) < 0) { depot.part = keys[0]; depot.partConfirm = false; }
    var key0 = depot.part, c0 = cardOf(vid, key0), isKit = key0.charAt(0) === 'k', id0 = key0.slice(2);
    /* preview before any purchase: the stat panel with the picked tier or kit added */
    var up2 = JSON.parse(JSON.stringify(lo.up)), fit2 = JSON.parse(JSON.stringify(lo.fit)), pimp2 = lo.pimp;
    if (c0.next && !isKit) { up2[id0 === 'extras' ? 'extras' : id0] = c0.next; if (c0.kind === 'tyre') fit2.tyre = D.PARTS[id0].compound; }
    if (c0.next && id0 === 'extras') pimp2 += c0.pts || 0;
    if (isKit && c0.state !== 'owned' && c0.state !== 'notsold') pimp2 += c0.pts || 0;
    var now = statSet(vid, lo.up, lo.fit, lo.pimp), then = statSet(vid, up2, fit2, pimp2), st = '';
    for (i = 0; i < now.length; i++) st += statRow(now[i][0], esc(now[i][1]) + (then[i][1] !== now[i][1] ? ' <b class="to">to ' + esc(then[i][1]) + '</b>' : ''));
    st += classRow('Seats ' + v.seatsN + ', combo x' + v.comboCap + ' (class)');
    $('ppName').innerHTML = esc(v.name) + (ve ? '<span class="pvplate">: ' + esc(ve.name) + ', level ' + lo.level + '</span>' : '');
    $('ppStats').innerHTML = st;
    $('ppHold').hidden = !(!ve || ve.impound > 0);
    $('ppHold').textContent = ve ? 'Impounded: inspect only. Nothing can be bought, fitted or equipped until it is released.' : 'Not owned: preview only. Buy the ' + v.name + ' first.';
    drawKitPreview(vid, lo, key0, c0);
    /* revision 8.4 R3 (spec 7.3): the small tier tag beside the part name. Every card has `rank` (the tier name at its
       Respect gate, or Mgeni when the gate is 0); the tag reads "Tier: Dere" so a player learns the ladder before
       hitting a lock. Hidden on a notsold card (nothing to earn toward there). */
    var det = '<p class="mdh">' + esc(rowName(key0)) + (c0.rank && c0.state !== 'notsold' ? '<span class="tiertag" aria-label="Tier ' + esc(c0.rank) + '">' + esc(c0.rank) + '</span>' : '') + '</p>';
    var eff = isKit ? ({ deck: 'A sound install on the Sound system card. A look, with no combo effect of its own', hoot: D.PARTS.hoot.effect, trim: D.PARTS.trim.effect })[D.KITS[id0].slot] : (id0 === 'nitro' && v.boost ? D.PARTS.nitro.effectBoost : D.PARTS[id0].effect);
    det += '<p class="mdl">' + esc(eff) + '.' + (isKit && D.KIT_VIEW[id0] === 'sound' ? ' Tap the card to hear it.' : '') + '</p>';
    var chg = [];
    for (i = 0; i < now.length; i++) if (then[i][1] !== now[i][1]) chg.push(now[i][0] + ' ' + now[i][1] + ' to ' + then[i][1]);
    /* phase 7: at the confirm step of a kit the "now to next" line gives way to the question (the kit line under it
       still says what the kit adds), so the step fits the smallest screens */
    if (chg.length && !(depot.partConfirm && (isKit || id0 === 'extras'))) det += '<p class="mdl chg">' + esc(chg.join('. ')) + '</p>';
    if (isKit || id0 === 'extras') det += kitLine(c0, lo);
    det += partAction(c0, key0, vid, stale);
    $('partDetail').innerHTML = det;
  }
  /* Phase 7: the kit preview. The cabin view shows what this vehicle carries, with the picked kit added and outlined,
     before any purchase and for locked and not sold kits too. A hooter style has no art (its sound plays when the card
     is tapped). Drawing reads the working copy and writes nothing. */
  function previewKitOf(key, c) {
    if (key.charAt(0) === 'k') return key.slice(2);
    if (key === 'p:extras') return c.kit || D.EXTRAS[0];
    return '';
  }
  function drawKitPreview(vid, lo, key, c) {
    var kid = previewKitOf(key, c), view = D.KIT_VIEW[kid] || '', v = D.VEHICLES[vid];
    var show = { deck: lo.fit.deck || '', trim: lo.fit.trim || '', extras: (lo.up.extras || 0) > 0 ? 1 : 0 }, hi = '';
    if (view === 'cabin') {
      hi = kid;
      if (D.KITS[kid].slot) show[D.KITS[kid].slot] = kid; else show.extras = 1;
    }
    var drawn = null;
    try { drawn = Art.cabin($('kpCanvas'), vid, show, hi); } catch (e) { /* the preview is decoration: it never stops the card from showing */ }
    var cap = view === 'cabin' ? 'Cabin view: ' + D.KITS[kid].name : (view === 'sound' ? 'Sound preview: ' + D.KITS[kid].name : 'Cabin view');
    $('kpCap').textContent = cap;
    $('kpCanvas').setAttribute('aria-label', 'Cabin view of the ' + v.name + (hi ? ', previewing ' + D.KITS[kid].name : '') + '. Nothing on the glass or the lamps.');
    depot.kitPrev = { key: key, kit: kid, view: view, vehicle: vid, drawn: drawn, caption: cap, taps: depot.kitTaps };
  }
  /* a card was tapped: pulse the preview (steady under reduced flash), play a hooter style once, say what is shown */
  function kitPreviewTap() {
    var pv = depot.kitPrev; if (!pv || !pv.view) return;
    depot.kitTaps++; pv.taps = depot.kitTaps;
    var fig = $('kitPrev'), name = D.KITS[pv.kit].name;
    fig.classList.remove('pulse'); void fig.offsetWidth; fig.classList.add('pulse');
    if (pv.view === 'sound') {
      if (!A.created) A.init();
      A.sfx.kitPreview(pv.kit);
      announce('Preview: ' + name + '. The horn plays once' + (A.lowVolumeStyle ? ', at low volume' : '') + (A.muted ? '. Sound is off' : '') + '. Nothing is bought.');
    } else announce('Preview: ' + name + ' in the cabin view of the ' + D.VEHICLES[pv.vehicle].name + '. Nothing is bought.');
  }
  /* the parts view fills the screen height left under the Depot header, so its list (and on narrow screens the stat
     panel with it) scrolls inside its own box and the buy confirm step never pushes the screen into a scroll */
  function fitParts() {
    var bp = $('baseParts');
    if (!bp || bp.hidden || screen !== 'depot') { if (bp) bp.style.height = ''; return; }
    var panel = el.depot.querySelector('.panel.depot'), cs = getComputedStyle(el.depot), ps = getComputedStyle(panel);
    var off = bp.getBoundingClientRect().top - panel.getBoundingClientRect().top;
    var hh = window.innerHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - off - parseFloat(ps.paddingBottom) - parseFloat(ps.borderBottomWidth) - parseFloat(ps.borderTopWidth) - 2;
    bp.style.height = Math.max(260, Math.floor(hh)) + 'px';
  }
  /* revision 8 card line: the Respect a kit adds, its nominal step (+0.05% per point) and what is applied under the shared
     +6% cap after seats and cabin. When the cap is full the card still shows the Respect and says so. */
  function kitLine(c, lo) {
    if (c.state === 'notsold' || !c.pts) return '';
    var owned = c.state === 'owned' || (c.kind === 'extras' && c.state === 'top');
    var now = lo.bp, after = D.tripBonusBp(lo.up.seats || 0, lo.pimp + (owned ? 0 : c.pts));
    var step = Math.min(D.RESPECT.termCapBp, D.RESPECT.bpPerPoint * c.pts);
    var t = '+' + c.pts + ' respect, +' + pctBp(step) + ' trip bonus (nominal). ';
    if (owned) t = 'Earns ' + c.pts + ' respect on this vehicle. Respect term +' + pctBp(now.term) + ' nominal, ' + pctBp(now.applied) + ' applied. ';
    else if (now.total >= D.RESPECT.capBp) t += 'Trip bonus already at its +6% cap.';
    else t += 'Room under the +6% cap: ' + pctBp(D.RESPECT.capBp - now.total) + '. Applied now: +' + pctBp(after.total - now.total) + '.';
    return '<p class="mdl kitline">' + esc(t) + '</p>';
  }
  function partAction(c, key, vid, stale) {
    var isKit = key.charAt(0) === 'k', id = key.slice(2), out = '', ve = P.get().vehicles[vid] || { impound: 0 };
    if (c.state === 'notsold') return '<p class="state lock" id="partReason">Not sold for the ' + esc(D.VEHICLES[vid].name) + ': ' + esc(c.reason) + '</p>';
    /* revision 8.3: Headlights, one Career-wide purchase. Owned reads the same on every vehicle; an impounded vehicle's
       view and a stale tab have no buy path. */
    if (c.kind === 'unlock') {
      if (c.owned) return '<p class="state ok" id="hlOwned">' + TICK + 'Owned, every vehicle</p>';
      if (!c.buyable) return '<p class="state lock" id="partReason">' + LOCK + 'Locked: ' + esc(c.reason) + (c.need !== 'cash' ? '. Price ' + MR.formatKsh(c.price) : '') + '</p>';
      if (stale) return '<p class="state">Reload to buy</p>';
      if (depot.partConfirm) return '<p class="ask" id="partAsk">Buy headlights for ' + MR.formatKsh(c.price) + '? Night, dawn and dusk trips open for every vehicle. Wallet after: ' + MR.formatKsh(P.cash() - c.price) + '.</p>' +
        '<div class="row"><button id="btnPartYes" type="button" class="cta buy">Buy <small>' + MR.formatKsh(c.price) + '</small></button><button id="btnPartNo" type="button" class="ghost">Cancel</button></div>';
      return '<button id="btnPartBuy" type="button" class="cta buy">Buy <small>' + MR.formatKsh(c.price) + '</small></button>';
    }
    if (c.kind === 'tyre' && c.tier > 0) {
      if (ve.impound > 0) out += '<p class="state hold">' + CLAMP + 'Impounded: nothing can be fitted until it is released.</p>';
      else if (c.fitted) out += '<p class="state ok">' + TICK + 'Fitted for the next trip</p>' + (stale ? '' : '<button id="btnFitStock" type="button" class="ghost use">Fit the stock tyre</button>');
      else if (!stale) out += '<button id="btnFit" type="button" class="ghost use" data-compound="' + D.PARTS[id].compound + '">Fit for the next trip</button>';
    }
    if (isKit && c.state === 'owned') {
      if (ve.impound > 0) return out + '<p class="state hold">' + CLAMP + 'Impounded: nothing can be equipped until it is released.</p>';
      if (stale) return out + '<p class="state">Reload to change</p>';
      return out + (c.equipped ? '<p class="state ok">' + TICK + 'Equipped</p><button id="btnUnequip" type="button" class="ghost use">Unequip</button>' :
        '<button id="btnEquip" type="button" class="ghost use">Equip</button>');
    }
    if (c.state === 'top') return out + '<p class="state ok">' + TICK + 'Fully fitted</p>';
    /* revision 8.4 R3 (spec 7.3): for a Respect-locked part or kit (need === 'respect') the new reason already names the
       tier and the points to go; drop the "Price KSh X" tail and show shortCash as a second-line "KSh N short" instead.
       Non-respect gates keep the price-tail reminder exactly as before. */
    if (!c.buyable) return out + '<p class="state lock" id="partReason">' + LOCK + 'Locked: ' + esc(c.reason) +
      (c.need === 'respect' ? (c.shortCash ? ' ' + MR.formatKsh(c.shortCash) + ' short' : '') : (c.need !== 'cash' && c.price ? '. Price ' + MR.formatKsh(c.price) : '')) + '</p>';
    if (stale) return out + '<p class="state">Reload to buy</p>';
    var what = isKit ? D.KITS[id].name : (c.kind === 'extras' ? D.KITS[c.kit].name : D.PARTS[id].name + ' tier ' + c.next);
    if (depot.partConfirm) return out + '<p class="ask" id="partAsk">Buy ' + esc(what) + ' for ' + MR.formatKsh(c.price) + '?' + (isKit && id === 'hoot2' ? ' It changes the sound of the horn only.' : '') + ' Wallet after: ' + MR.formatKsh(P.cash() - c.price) + '.</p>' +
      '<div class="row"><button id="btnPartYes" type="button" class="cta buy">Buy <small>' + MR.formatKsh(c.price) + '</small></button><button id="btnPartNo" type="button" class="ghost">Cancel</button></div>';
    return out + '<button id="btnPartBuy" type="button" class="cta buy">' + (isKit || c.kind === 'extras' ? 'Buy' : 'Tier ' + c.next) + ' <small>' + MR.formatKsh(c.price) + '</small></button>';
  }

  /* ---------- Crew tab (phase 5): mtaa respect and ranks (drop 18), then the crew skills (drop 20) ----------
     Revision 8.4 R3 (spec 7.4, AC-11, AC-15, AC-18): the Mtaa respect block now shows the current rank with its gloss,
     the breakdown with a Play row (expandable sub-rows: Trips, Loads, Hoots, Boosts, Cleared, Dodges, Full chains,
     Carried over), the full 8-tier ladder with gloss and "what each opens" in this build, a one-line caps note, and the
     "since this update" lifetime counters. In TEST MODE the rank line reads "Legend ya Mtaa (test)" with the meter at
     max(1800, real total); P.respect() already returns x.testMode and x.rank set that way (the single bypass). */
  var RANK_OPENS = {                                                                  /* spec 4.2 to 5.6: what each tier opens in this build */
    'Mgeni': 'Taxi, Headlights, first part and tyre tier',
    'Manamba': 'h1b, x12, h2a, MPV, Door speakers, Two-tone hooter, Night lights 1 to 2',
    'Dere': 'Van, h2b, x23, h3a, Boot box and amp, Seat covers, Charging ports, Overlap 1',
    'Pilot': 'h3b, Nitro boost 4, Sound tier 4',
    'Msee wa Route': 'Melody horn, Overlap 2',
    'Mnoma': 'Overlap 3, Club wall, VIP trim',
    'Mkubwa wa Stage': 'Overlap 4',
    'Legend ya Mtaa': 'top rank'
  };
  var PLAY_ROW_LBL = { trip: 'Trips', loads: 'Loads', hoot: 'Hoots', boost: 'Boosts', cleared: 'Cleared', dodge: 'Dodges', chain: 'Full chains' };
  function renderCrew(save, stale) {
    var x = P.respect(), nr = x.next, i, html = '';
    var lo = 0, hi = nr ? nr.at : x.total;
    for (i = 0; i < D.RANKS.length; i++) if (x.total >= D.RANKS[i].at) lo = D.RANKS[i].at;
    var fill = nr ? Math.max(0, Math.min(1, (x.total - lo) / (hi - lo))) : 1;
    /* revision 8.4 R3 (spec 7.4): the rank header now includes the gloss. In test mode the gloss is "test mode: every
       Respect gate passes" so the bypass is visible on the Crew tab, and nr is null (top tier). */
    var gloss = x.testMode ? 'test mode: every Respect gate passes' : (D.rankOf(x.total).gloss || '');
    /* sum of the banked play rows (D.PLAY.keys order) plus any carried-over credit (the one-time old-save cover plus any
       play that the trip cap or the playMax clamp did not route into a per-action row). Non-zero only when it exists. */
    var bySum = 0; for (i = 0; i < D.PLAY.keys.length; i++) bySum += x.by[D.PLAY.keys[i]] || 0;
    var carriedOver = Math.max(0, (x.play || 0) - bySum) + (x.carried || 0);
    html += '<li class="hub reached rbox"><p class="hh"><span class="hn">Mtaa respect</span><span class="hs" id="rsRank">' + esc(x.rank) + (gloss ? ' <span class="rgloss">(' + esc(gloss) + ')</span>' : '') + '</span></p>' +
      '<p class="rsn"><b id="rsTotal">' + x.total + '</b><span class="rsl">' + (nr ? esc(nr.name) + ' at ' + nr.at.toLocaleString('en-US') + ' (' + (nr.at - x.total) + ' to go)' : 'Top rank') + '</span></p>' +
      '<div class="rbar" role="img" aria-label="' + Math.round(fill * 100) + '% of the way to the next rank"><span style="width:' + Math.round(fill * 100) + '%"></span></div>' +
      '<dl class="rparts">' + statRow('Vehicles', String(x.vehicles)) + statRow('Routes', String(x.routes)) + statRow('Kits', String(x.pimp)) + statRow('Play', String(x.play || 0)) + statRow('Dent', x.dent ? '-' + x.dent : '0') + '</dl>' +
      /* revision 8.4 R3 (spec 7.4): the Play breakdown rows, shown inline under the Play count in the breakdown grid.
         One sub-row per D.PLAY.keys entry, plus Carried over when non-zero. The zeros are kept so the labels read
         consistently (never a surprise blank); spec 7.4 calls this "expandable" in print, but in practice every
         row ships on screen (one short grid, 14 px minimum) so a player sees the full breakdown without a tap. */
      '<dl class="playrow" id="rsPlay" aria-label="Play respect sub-rows">' +
        D.PLAY.keys.map(function (k) { return statRow(PLAY_ROW_LBL[k] || k, String(x.by[k] || 0)); }).join('') +
        (carriedOver > 0 ? statRow('Carried over', String(carriedOver)) : '') +
      '</dl>' +
      /* revision 8.4 R3 (spec 7.4): the one-line caps note so a player sees why spamming stops paying. 14 px minimum. */
      '<p class="capsnote" id="rsCaps">Up to 3 Respect per road section each trip. Spamming earns nothing.</p>' +
      /* revision 8.4 R3 (spec 6 step 6): lifetime counters labelled "since this update" (the 8.4 old-save credit does
         not back-fill horns, boosts, cleared or pulloffs; they start at 0 on an older save). */
      '<dl class="lifetime" id="rsLife" aria-label="Lifetime counters since this update">' +
        statRow('Horns', String(save.stats.horns || 0)) + statRow('Boosts', String(save.stats.boosts || 0)) +
        statRow('Cleared', String(save.stats.cleared || 0)) + statRow('Pulloffs', String(save.stats.pulloffs || 0)) +
      '</dl>' +
      '<p class="lifelbl">since this update</p>' +
      '<p class="trust' + (x.dent ? ' dented' : '') + '" id="rsTrust">' + esc(x.trust) + '</p>' +
      /* revision 8.4 R3 (spec 4.2, 7.4): the full ladder, 8 tiers with gloss and "what each opens" in this build */
      '<ol class="ranks ladder" id="rsLadder">' + D.RANKS.map(function (k) {
        var cls = k.name === x.rank ? 'on' : (x.total >= k.at ? 'past' : '');
        var opens = RANK_OPENS[k.name] || '';
        return '<li class="' + cls + '">' +
          '<b class="rnm">' + esc(k.name) + '</b> <span class="rat">' + k.at.toLocaleString('en-US') + '</span>' +
          (k.gloss ? '<span class="rgl">' + esc(k.gloss) + '</span>' : '') +
          (opens ? '<span class="rop">Opens: ' + esc(opens) + '</span>' : '') +
          '</li>';
      }).join('') + '</ol></li>';
    html += '<li class="hub reached"><p class="hh"><span class="hn">Crew skills</span><span class="hs">carry to every vehicle</span></p><ul class="mroutes">';
    for (i = 0; i < D.CREW_ORDER.length; i++) {
      var id = D.CREW_ORDER[i], c = P.crewCard(id), cr = D.CREW[id];
      html += '<li><button type="button" class="mr ' + (c.state === 'top' ? 'licensed' : c.state) + (depot.crew === id ? ' on' : '') + '" data-crew="' + id + '" aria-pressed="' + (depot.crew === id) + '">' +
        '<span class="mn">' + esc(cr.name) + '</span><span class="ms">Level ' + c.level + ' of ' + c.max + '</span>' +
        '<span class="mb">' + (c.state === 'top' ? 'Top level' : MR.formatKsh(c.price)) + '</span></button></li>';
    }
    html += '</ul></li>';
    /* phase 7: the way into the Settings sheet from Career */
    html += '<li class="hub reached"><p class="hh"><span class="hn">Settings</span><span class="hs">sound and flash</span></p><ul class="mroutes">' +
      '<li><button type="button" id="btnOpenSettings" class="mr available" aria-haspopup="dialog"><span class="mn">Kit sound and flash</span><span class="ms" id="setSummary">' + esc(settingsLine()) + '</span><span class="mb">Open</span></button></li></ul></li>';
    $('crewList').innerHTML = html;
    if (!D.CREW[depot.crew]) depot.crew = D.CREW_ORDER[0];
    var cid = depot.crew, cc = P.crewCard(cid), cd = D.CREW[cid], det = '<p class="mdh">' + esc(cd.name) + '</p><p class="mdl">' + esc(cd.effect) + '. Level ' + cc.level + ' of ' + cc.max + '.</p>';
    if (cc.state === 'top') det += '<p class="state ok">' + TICK + 'Top level</p>';
    else if (stale) det += '<p class="state">Reload to buy</p>';
    else if (!cc.buyable) det += '<p class="state lock" id="crewReason">' + LOCK + 'Level ' + (cc.level + 1) + ' ' + MR.formatKsh(cc.price) + ': ' + esc(cc.reason) + '</p>';
    else if (depot.crewConfirm) det += '<p class="ask" id="crewAsk">Buy ' + esc(cd.name) + ' level ' + (cc.level + 1) + ' for ' + MR.formatKsh(cc.price) + '? Wallet after: ' + MR.formatKsh(save.cash - cc.price) + '.</p>' +
      '<div class="row"><button id="btnCrewYes" type="button" class="cta buy">Buy <small>' + MR.formatKsh(cc.price) + '</small></button><button id="btnCrewNo" type="button" class="ghost">Cancel</button></div>';
    else det += '<button id="btnCrewBuy" type="button" class="cta buy">Level ' + (cc.level + 1) + ' <small>' + MR.formatKsh(cc.price) + '</small></button>';
    $('crewDetail').innerHTML = det;
  }
  /* Map tab (phase 3): hubs 1 to 3 in unlock order, each with its routes; a link is drawn as the edge to the next hub.
     Every route shows its licence state, and a locked one its reason. Picking a row shows its detail: buy the
     licence (one write) or set it for the next trip (no write). */
  function renderMap(save, cur, stale) {
    if (!depot.mapRoute || !D.ROUTES[depot.mapRoute]) depot.mapRoute = cur.route;
    var html = '', i, j;
    for (i = 0; i < D.HUB_ORDER.length; i++) {
      var hb = D.HUBS[D.HUB_ORDER[i]], here = P.reached(hb.id);
      html += '<li class="hub' + (here ? ' reached' : ' locked') + '"><p class="hh"><span class="hn">Hub ' + hb.n + '</span> ' + esc(hb.name) +
        '<span class="hs">' + (here ? (hb.n === 1 ? 'Start' : 'Reached') : 'Reach it by the ' + esc(D.ROUTES[hb.reachedBy].name)) + '</span></p><ul class="mroutes">';
      for (j = 0; j < D.ROUTE_ORDER.length; j++) {
        var rid = D.ROUTE_ORDER[j], rr = D.ROUTES[rid];
        if (rr.hub !== hb.id) continue;
        var rc = P.routeCard(rid), link = rr.kind === 'link';
        var badge = rc.state === 'licensed' ? (rid === cur.route ? 'Next trip' : 'Licensed') : (rc.state === 'available' ? 'Buy ' + rc.badge : 'Locked');
        html += '<li><button type="button" class="mr ' + rc.state + (link ? ' link' : '') + (rid === depot.mapRoute ? ' on' : '') + '" data-route="' + rid + '" aria-pressed="' + (rid === depot.mapRoute) + '">' +
          '<span class="mn">' + (link ? 'Link: ' : '') + esc(rr.name) + '</span>' +
          '<span class="ms">' + cap(D.surfaceOf(rr)) + (link ? ', to ' + esc(D.HUBS[rr.to].name) : '') + '</span>' +
          '<span class="mb">' + (rc.state === 'locked' && rc.need === 'cash' ? rc.badge : badge) + (rc.state === 'locked' ? LOCK : '') + '</span></button></li>';
      }
      html += '</ul></li>';
    }
    $('mapHubs').innerHTML = html;
    var mr = D.ROUTES[depot.mapRoute], mc = P.routeCard(mr.id), det = '';
    var po = pirateOffer(mr, cur, stale), offer = po.indexOf('btnPirate') >= 0;
    /* revision 8.4 R3 (spec 7.3): the small tier tag beside the route name ("Dere band") so a player learns the ladder */
    det += '<p class="mdh">' + esc(mr.name) + (mc.rank ? '<span class="tiertag" aria-label="Respect band ' + esc(mc.rank) + '">' + esc(mc.rank) + '</span>' : '') + '</p>';
    det += '<p class="mdl">' + esc(surfLine(mr)) + '. ' + mr.segs + ' stops. ' + kanjoWord(mr) + ' Takes: ' + esc(classesText(mr)) + '.' + (mr.to ? ' Arriving reaches ' + esc(D.HUBS[mr.to].name) + '.' : '') +
      /* revision 8.3: the padlock row. Where the "drive unlicensed" offer also shows, the detail box has no spare line on a
         short screen, so the same text sits at the end of the line above instead of on its own row. */
      (!P.headlights() && offer ? ' <span class="nightlock" id="mapNight">' + NIGHT_LOCK + '</span>' : '') + '</p>';
    if (!P.headlights() && !offer) det += '<p class="mdl nightlock" id="mapNight">' + NIGHT_LOCK + '</p>';
    if (mc.state === 'licensed') {
      det += mr.id === cur.route ? '<p class="state ok">Set for your next trip</p>' :
        (P.vehiclesFor(mr.id).length ? '<button id="btnSetRoute" type="button" class="ghost use">Drive this route next</button>' :
          '<p class="state">Licensed. You need a vehicle it takes: ' + esc(classesText(mr)) + '.</p>');
    } else if (mc.state === 'available') {
      if (depot.licConfirm && !stale) {
        det += '<p class="ask" id="licAsk">Buy the licence for ' + MR.formatKsh(mc.price) + '? Wallet after: ' + MR.formatKsh(save.cash - mc.price) + '.</p>' +
          '<div class="row"><button id="btnLicYes" type="button" class="cta buy">Buy <small>' + MR.formatKsh(mc.price) + '</small></button>' +
          '<button id="btnLicNo" type="button" class="ghost">Cancel</button></div>';
      } else det += stale ? '<p class="state">Reload to buy</p>' : '<button id="btnLic" type="button" class="cta buy">Licence <small>' + MR.formatKsh(mc.price) + '</small></button>';
    } else {
      /* revision 8.4 R3 (spec 7.3): on a Respect-locked route the reason already names the band and the points to go;
         drop the "Licence KSh" tail and show shortCash as "KSh N short" when cash is also short */
      det += '<p class="state lock" id="mapReason">' + LOCK + 'Locked: ' + esc(mc.reason) +
        (mc.need === 'respect' ? (mc.shortCash ? ' ' + MR.formatKsh(mc.shortCash) + ' short' : '') : (mc.need !== 'cash' && mc.price ? '. Licence ' + MR.formatKsh(mc.price) : '')) + '</p>';
    }
    det += po;
    $('paneMap').classList.toggle('offer', offer);
    $('mapDetail').innerHTML = det;
  }
  /* 6.4 "No route licence": a route whose requirements are met but whose licence is not bought can be driven as a
     clearly labelled risk (earns the fare, no trip credit; a catch ends the trip and holds any vehicle but the tuk tuk) */
  function pirateOffer(mr, cur, stale) {
    if (stale || !P.pirateOk(mr.id) || (cur.route === mr.id)) return cur.route === mr.id && !P.licensed(mr.id) ? '<p class="state risk">Set for your next trip without a licence</p>' : '';
    var vs = P.vehiclesFor(mr.id);
    if (!vs.length) return '';
    /* the no-licence risk on its own; the Trip tab shows the whole trip's risk, toggles included, before Drive */
    var vid = vs[vs.length - 1], pl = D.tripPlan(mr.id, vid, 0, { licensed: false });
    return '<p class="state risk" id="pirateRisk">' + esc(riskLine(pl, vid)) + ' Earns the fare, no trip credit.</p>' +
      '<button id="btnPirate" type="button" class="ghost use risk">Drive unlicensed (risk)</button>';
  }
  /* Trip tab, phase 4: the kanjo state of the next trip and the two pre-trip toggles. Nothing here writes. The village
     loop has no kanjo and offers no risk, so the whole row is hidden there. */
  function renderRisk(r, v, cur, seed) {
    var box = $('rcRisk'), card = $('paneTrip').querySelector('.route');
    box.hidden = r.tier < 1 || !v;
    card.classList.remove('risky');
    if (box.hidden) return;
    var plan = P.plan(seed);
    /* a risk line takes the spare row of the card on a small screen: the padlock row then runs on in the route line (CSS) */
    card.classList.toggle('risky', !plan.compliant);
    var pp = $('rcPapers');
    pp.className = 'papers ' + (plan.compliant ? 'ok' : 'bad');
    pp.innerHTML = plan.compliant ? TICK + 'Papers in order' : WARN + 'Risk: ' + plan.offences.length + (plan.offences.length === 1 ? ' offence' : ' offences') + ', ' + pct(plan.p) + ' catch';
    var ov = $('btnOverload');
    ov.setAttribute('aria-pressed', cur.overload ? 'true' : 'false');
    var rs = $('btnRoadside'), legalStops = $('rcStops');
    rs.hidden = cur.permit; legalStops.hidden = !cur.permit;
    rs.setAttribute('aria-pressed', cur.offstage ? 'true' : 'false');
    var rl = $('rcRiskLine');
    rl.hidden = plan.compliant;
    if (!plan.compliant) rl.textContent = riskLine(plan, v.id);
  }
  /* Permits tab (4.3, drops 15 and 17): hub stage permits and class endorsements, each one write when bought; and the
     last kanjo receipt from the save. No permit gives respect (phase 5), and none of them pays an officer. */
  function permitRoutes(hubId) {
    var out = [];
    for (var i = 0; i < D.ROUTE_ORDER.length; i++) { var x = D.ROUTES[D.ROUTE_ORDER[i]]; if (x.hub === hubId && x.tier >= 1) out.push(x.name); }
    return out;
  }
  function renderPermits(save, cur, stale) {
    var html = '', i, items = [];
    html += '<li class="hub reached"><p class="hh"><span class="hn">Stage permits</span><span class="hs">legal roadside stops</span></p><ul class="mroutes">';
    for (i = 0; i < D.HUB_ORDER.length; i++) {
      var h = D.HUBS[D.HUB_ORDER[i]], pc = P.permitCard(h.id), key = 'p:' + h.id;
      items.push(key);
      html += '<li><button type="button" class="mr ' + (pc.state === 'owned' ? 'licensed' : pc.state) + (depot.permit === key ? ' on' : '') + '" data-permit="' + key + '" aria-pressed="' + (depot.permit === key) + '">' +
        '<span class="mn">Hub ' + h.n + ': ' + esc(h.name) + '</span><span class="ms">Stage permit</span>' +
        '<span class="mb">' + (pc.state === 'owned' ? 'Owned' : (pc.state === 'available' ? 'Buy ' + MR.formatKsh(pc.price) : (pc.need === 'cash' ? MR.formatKsh(pc.price) : 'Locked'))) + (pc.state === 'locked' ? LOCK : '') + '</span></button></li>';
    }
    html += '</ul></li><li class="hub reached"><p class="hh"><span class="hn">Class endorsements</span><span class="hs">one class above the licence</span></p><ul class="mroutes">';
    for (i = 0; i < D.ROUTE_ORDER.length; i++) {
      var rid = D.ROUTE_ORDER[i], ec = P.endorseCard(rid);
      if (ec.state === 'none' || ec.state === 'later') continue;
      var ek = 'e:' + rid;
      items.push(ek);
      html += '<li><button type="button" class="mr ' + (ec.state === 'owned' ? 'licensed' : ec.state) + (depot.permit === ek ? ' on' : '') + '" data-permit="' + ek + '" aria-pressed="' + (depot.permit === ek) + '">' +
        '<span class="mn">' + esc(D.ROUTES[rid].name) + '</span><span class="ms">' + esc(D.VEHICLES[ec.cls].name) + '</span>' +
        '<span class="mb">' + (ec.state === 'owned' ? 'Endorsed' : (ec.state === 'available' ? 'Buy ' + MR.formatKsh(ec.price) : (ec.need === 'cash' ? MR.formatKsh(ec.price) : 'Locked'))) + (ec.state === 'locked' ? LOCK : '') + '</span></button></li>';
    }
    html += '</ul></li>';
    var last = P.lastReceipt();
    if (last) {
      items.push('r:last');
      html += '<li class="hub reached"><p class="hh"><span class="hn">Receipts</span><span class="hs">the last kanjo notice</span></p><ul class="mroutes"><li><button type="button" class="mr locked' + (depot.permit === 'r:last' ? ' on' : '') + '" data-permit="r:last" aria-pressed="' + (depot.permit === 'r:last') + '">' +
        '<span class="mn">' + esc(D.ROUTES[last.route].name) + '</span><span class="ms">' + last.offences.length + (last.offences.length === 1 ? ' offence' : ' offences') + '</span><span class="mb">' + MR.formatKsh(last.fine) + '</span></button></li></ul></li>';
    }
    $('permitList').innerHTML = html;
    if (items.indexOf(depot.permit) < 0) depot.permit = items[0];
    var key0 = depot.permit, det = '', kind = key0.charAt(0), id0 = key0.slice(2);
    if (kind === 'p') {
      var hb = D.HUBS[id0], c = P.permitCard(id0), rs = permitRoutes(id0);
      det += '<p class="mdh">' + esc(hb.name) + ' stage permit</p>';
      det += '<p class="mdl">One payment. Roadside pickup points become legal stops on every ' + esc(hb.name) + ' route with kanjo: ' + esc(rs.join(', ')) + '. Other offences are unchanged.</p>';
      det += buyBlock(c, 'Permit', 'stage permit', stale);
    } else if (kind === 'e') {
      var er = D.ROUTES[id0], ec2 = P.endorseCard(id0), cv = D.VEHICLES[ec2.cls];
      det += '<p class="mdh">' + esc(er.name) + ': ' + esc(cv.name) + '</p>';
      det += '<p class="mdl">Makes the ' + esc(cv.name) + ' legal here, one class above the licence (' + esc(classesText(er)) + ').' +
        (er.surf.indexOf('m') >= 0 ? ' On murram it runs at ' + Math.round(D.GRIP[cv.id].m.speed * 100) + '% pace.' : '') + '</p>';
      det += buyBlock(ec2, 'Endorse', 'endorsement', stale);
    } else if (last) {
      det += '<p class="mdh">Last receipt</p><p class="mdl">' + esc(last.offences.map(function (o) { return D.KANJO.offences[o].name; }).join(', ')) + '. Fine ' + MR.formatKsh(last.fine) + ' on the ' + esc(D.ROUTES[last.route].name) + '.</p>' +
        '<button id="btnShowReceipt" type="button" class="ghost use">Show receipt</button>';
    }
    $('permitDetail').innerHTML = det;
  }
  function buyBlock(c, verb, what, stale) {
    if (c.state === 'owned') return '<p class="state ok">' + TICK + 'Owned. ' + (what === 'stage permit' ? 'Roadside stops are legal.' : 'This class is legal here.') + '</p>';
    if (c.state === 'locked') return '<p class="state lock" id="permitReason">' + LOCK + 'Locked: ' + esc(c.reason) + (c.need !== 'cash' ? '. Price ' + MR.formatKsh(c.price) : '') + '</p>';
    if (stale) return '<p class="state">Reload to buy</p>';
    if (depot.permitConfirm) return '<p class="ask" id="permitAsk">Buy the ' + what + ' for ' + MR.formatKsh(c.price) + '? Wallet after: ' + MR.formatKsh(P.cash() - c.price) + '.</p>' +
      '<div class="row"><button id="btnPermitYes" type="button" class="cta buy">Buy <small>' + MR.formatKsh(c.price) + '</small></button>' +
      '<button id="btnPermitNo" type="button" class="ghost">Cancel</button></div>';
    return '<button id="btnPermit" type="button" class="cta buy">' + verb + ' <small>' + MR.formatKsh(c.price) + '</small></button>';
  }
  function onDepotClick(e) {
    var t = e.target.closest ? e.target.closest('button') : null;
    if (!t) return;
    if (t.getAttribute('data-part')) {
      /* preview only: nothing is written */
      depot.part = t.getAttribute('data-part'); depot.partConfirm = false; renderDepot();
      kitPreviewTap();
      try { document.querySelector('[data-part="' + depot.part + '"]').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.id === 'btnOpenSettings') {
      openSettings('depot');
    } else if (t.getAttribute('data-crew')) {
      depot.crew = t.getAttribute('data-crew'); depot.crewConfirm = false; renderDepot();
      try { document.querySelector('[data-crew="' + depot.crew + '"]').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.id === 'btnParts') {
      depot.baseView = 'parts'; depot.partConfirm = false; renderDepot();
      try { $('btnPartsBack').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.id === 'btnPartsBack') {
      depot.baseView = 'vehicles'; depot.partConfirm = false; renderDepot();
      try { $('btnParts').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.id === 'btnPartBuy') {
      depot.partConfirm = true; renderDepot();
      try { $('btnPartYes').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.id === 'btnPartNo') {
      depot.partConfirm = false; renderDepot();
    } else if (t.id === 'btnPartYes') {
      /* one write: the cash and the tier, compound or kit change together */
      var pk2 = depot.part, pv2 = depot.preview, pr2 = pk2.charAt(0) === 'k' ? P.buyKit(pv2, pk2.slice(2)) : P.buyPart(pv2, pk2.slice(2));
      depot.partConfirm = false;
      renderDepot();
      if (pr2.ok && pk2 === 'p:headlights') { A.sfx.repair(); announce('Headlights fitted. Night trips are open. Wallet ' + MR.formatKsh(P.cash()) + '.'); }
      else if (pr2.ok) { A.sfx.repair(); announce('Bought ' + rowName(pk2) + (pr2.tier ? ' tier ' + pr2.tier : '') + ' for the ' + D.VEHICLES[pv2].name + '. Wallet ' + MR.formatKsh(P.cash()) + '.'); }
      else announce(pr2.reason === 'stale' ? 'Career was changed in another tab. Reload to continue.' : 'Purchase not possible.');
      try { document.querySelector('[data-part="' + pk2 + '"]').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.id === 'btnFit' || t.id === 'btnFitStock') {
      var cmp = t.id === 'btnFit' ? t.getAttribute('data-compound') : '', fr0 = P.fitTyre(depot.preview, cmp);
      renderDepot();
      announce(fr0.ok ? (cmp ? rowName(depot.part) + ' fitted for the next trip.' : 'Stock tyre fitted.') : 'Not possible.');
    } else if (t.id === 'btnEquip' || t.id === 'btnUnequip') {
      var kk = depot.part.slice(2), er0 = P.equipKit(depot.preview, D.KITS[kk].slot, t.id === 'btnEquip' ? kk : '');
      renderDepot();
      announce(er0.ok ? (t.id === 'btnEquip' ? D.KITS[kk].name + ' equipped.' : D.KITS[kk].name + ' unequipped. It keeps its respect.') : 'Not possible.');
    } else if (t.id === 'btnCrewBuy') {
      depot.crewConfirm = true; renderDepot();
      try { $('btnCrewYes').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.id === 'btnCrewNo') {
      depot.crewConfirm = false; renderDepot();
    } else if (t.id === 'btnCrewYes') {
      var ci = depot.crew, crr = P.buyCrew(ci);
      depot.crewConfirm = false;
      renderDepot();
      if (crr.ok) { A.sfx.repair(); announce(D.CREW[ci].name + ' is now level ' + P.get().crew[ci] + '. Wallet ' + MR.formatKsh(P.cash()) + '.'); }
      else announce(crr.reason === 'stale' ? 'Career was changed in another tab. Reload to continue.' : 'Purchase not possible.');
      try { document.querySelector('[data-crew="' + ci + '"]').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.getAttribute('data-vehicle')) {
      /* preview only: nothing is written */
      depot.preview = t.getAttribute('data-vehicle'); depot.confirm = false; depot.relConfirm = false; renderDepot();
      try { document.querySelector('[data-vehicle="' + depot.preview + '"]').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.getAttribute('data-route')) {
      depot.mapRoute = t.getAttribute('data-route'); depot.licConfirm = false; renderDepot();
      try { document.querySelector('[data-route="' + depot.mapRoute + '"]').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.getAttribute('data-permit')) {
      depot.permit = t.getAttribute('data-permit'); depot.permitConfirm = false; renderDepot();
      try { document.querySelector('[data-permit="' + depot.permit + '"]').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.id === 'btnPermit') {
      depot.permitConfirm = true; renderDepot();
      try { $('btnPermitYes').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.id === 'btnPermitNo') {
      depot.permitConfirm = false; renderDepot();
    } else if (t.id === 'btnPermitYes') {
      /* one write: the cash and the permit or endorsement change together */
      var pk = depot.permit, pid0 = pk.slice(2), pr = pk.charAt(0) === 'p' ? P.buyPermit(pid0) : P.buyEndorse(pid0);
      depot.permitConfirm = false;
      renderDepot();
      if (pr.ok) {
        A.sfx.repair();
        announce((pk.charAt(0) === 'p' ? 'Stage permit bought for ' + D.HUBS[pid0].name : 'Endorsement bought for the ' + D.ROUTES[pid0].name) + '. Wallet ' + MR.formatKsh(P.cash()) + '.');
      } else announce(pr.reason === 'stale' ? 'Career was changed in another tab. Reload to continue.' : 'Purchase not possible.');
      try { $(TAB_ID.permits).focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.id === 'btnShowReceipt') {
      var lr0 = P.lastReceipt();
      if (lr0) showReceipt(lr0, { fromSave: true });
    } else if (t.id === 'btnRel') {
      depot.relConfirm = true; renderDepot();
      try { $('btnRelYes').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.id === 'btnRelNo') {
      depot.relConfirm = false; renderDepot();
    } else if (t.id === 'btnRelYes') {
      var rv = depot.preview, rr0 = P.payRelease(rv);
      depot.relConfirm = false;
      renderDepot();
      if (rr0.ok) { A.sfx.repair(); announce('Release fee paid. The ' + D.VEHICLES[rv].name + ' is free. Wallet ' + MR.formatKsh(P.cash()) + '.'); }
      else announce(rr0.reason === 'stale' ? 'Career was changed in another tab. Reload to continue.' : 'Release not possible.');
      try { document.querySelector('[data-vehicle="' + rv + '"]').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.id === 'btnUseRisk') {
      P.choose(depot.preview, true); renderDepot();
      announce(D.VEHICLES[depot.preview].name + ' set for the next trip, as a risk: too big for this route licence');
    } else if (t.id === 'btnPirate') {
      P.chooseRoute(depot.mapRoute, true);
      depot.tab = 'trip'; renderDepot();
      announce(D.ROUTES[depot.mapRoute].name + ' set for the next trip without a licence, as a risk');
      try { $('btnDrive').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.id === 'btnBuy') {
      depot.confirm = true; renderDepot();
      try { $('btnBuyYes').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.id === 'btnBuyNo') {
      depot.confirm = false; renderDepot();
    } else if (t.id === 'btnBuyYes') {
      var id = depot.preview, res = P.buyVehicle(id);
      depot.confirm = false;
      renderDepot();
      if (res.ok) { A.sfx.repair(); announce('Bought the ' + D.VEHICLES[id].name + '. Wallet ' + MR.formatKsh(P.cash()) + '.'); }
      else announce(res.reason === 'stale' ? 'Career was changed in another tab. Reload to continue.' : 'Purchase not possible.');
    } else if (t.id === 'btnUse') {
      P.choose(depot.preview); renderDepot();
      announce(D.VEHICLES[depot.preview].name + ' set for the next trip');
    } else if (t.id === 'btnLic') {
      depot.licConfirm = true; renderDepot();
      try { $('btnLicYes').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.id === 'btnLicNo') {
      depot.licConfirm = false; renderDepot();
    } else if (t.id === 'btnLicYes') {
      var rid = depot.mapRoute, lr = P.buyLicence(rid);
      depot.licConfirm = false;
      renderDepot();
      if (lr.ok) { A.sfx.repair(); announce('Licence bought for the ' + D.ROUTES[rid].name + '. Wallet ' + MR.formatKsh(P.cash()) + '.'); }
      else announce(lr.reason === 'stale' ? 'Career was changed in another tab. Reload to continue.' : 'Licence not possible.');
      try { ($('btnSetRoute') || $(TAB_ID.map)).focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    } else if (t.id === 'btnSetRoute') {
      P.chooseRoute(depot.mapRoute);
      depot.tab = 'trip'; renderDepot();
      announce(D.ROUTES[depot.mapRoute].name + ' set for the next trip');
      try { $('btnDrive').focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    }
  }

  /* Revision 8.4 (REV8-4-RESPECT 7.2). Result-screen Respect rows, Career only. One line for the earned total (muted
     "max for this route" when the trip cap was hit), one line of non-zero items, one muted line of capped action
     words, one dent change line (new in 8.4, since 8.4 earns Respect for the first time at bank), one progress block
     with a visual fill bar and the next-tier "N to go" text, and a "New rank" line when a tier is crossed up. A
     refused bank, Classic, an autopilot or preview trip and a null cr all end with every row hidden (Codex round 1
     must-fix 2: the paragraphs sit outside .crow, so the .crow row-hider in showOver never touched them). The same
     rows are duplicated on the kanjo receipt screen (#rcpt* ids) so a clamped trip, which banks play too, also shows
     them (Codex round 1 must-fix 4: clamped trips went to the receipt and never saw the result screen). mount =
     'over' or 'rcpt'. */
  var ROW_LABEL = { trip: 'Trip', loads: 'Loads', hoot: 'Hoots', boost: 'Boosts', cleared: 'Cleared', dodge: 'Dodges', chain: 'Chains' };
  var CAP_WORD = { loads: 'Loads capped', hoot: 'Hoots capped', boost: 'Boosts capped', cleared: 'Cleared capped', dodge: 'Dodges capped', chain: 'Chains capped' };
  function renderRespectBlock(cr, mount) {
    var prefix = mount === 'rcpt' ? 'rcpt' : 'o';
    /* the .crow.rsp row on #over holds the headline "+N" dd; the receipt has its own one-line summary <p id="rcptResp"> */
    var row = mount === 'rcpt' ? $('rcptResp') : document.querySelector('#over .crow.rsp');
    var headlineNode = mount === 'rcpt' ? $('rcptResp') : $('oResp');
    var brk = $(prefix + 'RespBrk'), cap = $(prefix + 'RespCap'), dn = $(prefix + 'RespDent');
    var bar = $(prefix + 'RespBar'), barLbl = $(prefix + 'RespBarLbl'), barTxt = $(prefix + 'RespBarTxt'), barFill = $(prefix + 'RespBarFill');
    var rk = $(prefix + 'RespRank');
    var hideAll = function () {
      if (row) row.hidden = true;
      if (headlineNode && mount === 'over') row.hidden = true;
      if (brk) brk.hidden = true;
      if (cap) cap.hidden = true;
      if (dn) dn.hidden = true;
      if (bar) bar.hidden = true;
      if (rk) rk.hidden = true;
    };
    if (!cr || !cr.ok || !cr.play) { hideAll(); return; }
    var p = cr.play, total = p.total || 0;
    if (mount === 'over') {
      /* the .crow.rsp wraps <dt>Respect</dt><dd id="oResp">...</dd>; show it and set the headline */
      if (row) row.hidden = false;
      $('oResp').textContent = '+' + total + (p.atMax ? ' (max for this route)' : '');
    } else {
      /* on the receipt the headline is a single <p> above the breakdown; hidden if 0 earned */
      row.hidden = total === 0;
      row.textContent = 'Respect +' + total + (p.atMax ? ' (max for this route)' : '');
    }
    /* breakdown: non-zero rows only, in D.PLAY.keys order */
    var parts = [];
    for (var i = 0; i < D.PLAY.keys.length; i++) {
      var k = D.PLAY.keys[i], n = p.by[k] || 0;
      if (n > 0) parts.push(ROW_LABEL[k] + ' ' + n);
    }
    brk.textContent = parts.join(' · ');
    brk.hidden = parts.length === 0;
    /* capped words, one per capped action */
    var caps = [];
    for (i = 0; i < (p.capped || []).length; i++) if (CAP_WORD[p.capped[i]]) caps.push(CAP_WORD[p.capped[i]]);
    cap.textContent = caps.join(' · ');
    cap.hidden = caps.length === 0;
    /* dent change: the delta on this trip (dent now less dent before). Shows only when it moved. */
    var dentDelta = (typeof cr.dent === 'number' && typeof cr.dentWas === 'number') ? cr.dent - cr.dentWas : 0;
    if (dentDelta !== 0) {
      var w = dentDelta > 0 ? (cr.contact ? 'contact' : 'kanjo') : 'clean trip';
      dn.textContent = 'Dent ' + (dentDelta > 0 ? '+' : '') + dentDelta + ' (' + w + ')';
      dn.hidden = false;
    } else dn.hidden = true;
    /* progress block: next-tier label and points-to-go text, plus a visual fill from the previous tier to the next.
       On the top tier we show "Legend ya Mtaa: top tier" with a full fill. */
    if (cr.respectNext) {
      var totalNow = cr.respectTotal || 0;
      var prevAt = 0, j;
      for (j = 0; j < D.RANKS.length; j++) if (D.RANKS[j].at < cr.respectNext.at && D.RANKS[j].at <= totalNow) prevAt = D.RANKS[j].at;
      var span = Math.max(1, cr.respectNext.at - prevAt);
      var fill = Math.max(0, Math.min(1, (totalNow - prevAt) / span));
      barLbl.textContent = cr.respectNext.name + ' ' + cr.respectNext.at;
      barTxt.textContent = cr.respectNext.toGo + ' to go';
      barFill.style.transform = 'scaleX(' + fill.toFixed(3) + ')';
    } else {
      var rankNow = D.rankOf(cr.respectTotal || 0);
      barLbl.textContent = rankNow.name;
      barTxt.textContent = 'top tier';
      barFill.style.transform = 'scaleX(1)';
    }
    bar.hidden = false;
    /* new rank only when it rose (crossed up). A dropped rank from a dent is not announced here. */
    var rankWasAt = 0, rankNowAt = 0, jj;
    for (jj = 0; jj < D.RANKS.length; jj++) { if (D.RANKS[jj].name === cr.rankWas) rankWasAt = D.RANKS[jj].at; if (D.RANKS[jj].name === cr.rank) rankNowAt = D.RANKS[jj].at; }
    if (cr.rank && cr.rank !== cr.rankWas && rankNowAt > rankWasAt) {
      var gl = D.rankOf(cr.respectTotal).gloss || '';
      rk.textContent = 'New rank: ' + cr.rank + (gl ? ' (' + gl + ')' : '');
      rk.hidden = false;
    } else rk.hidden = true;
  }
  function renderRespectResult(cr) {
    /* a refused or absent Career bank: pass null so every row on both screens hides */
    var shown = !!(career && !career.preview && !g.autopilot && cr && cr.ok && cr.play);
    renderRespectBlock(shown ? cr : null, 'over');
    renderRespectBlock(shown ? cr : null, 'rcpt');
  }

  function showOver(ev) {
    $('oScore').textContent = MR.formatKsh(ev.score);
    $('oBest').textContent = MR.formatKsh(ev.best);
    var cr = career && career.result, done = g.endReason === 'terminus';
    el.over.classList.toggle('career', !!career);
    $('oBestLbl').textContent = career ? 'Route best' : 'Best';
    $('overH').textContent = career && done ? 'UMEFIKA!' : 'MWISHO WA SAFARI';
    $('btnMenu').textContent = career ? 'Depot' : 'Menu';
    var rows = document.querySelectorAll('#over .crow');
    for (var ri = 0; ri < rows.length; ri++) rows[ri].hidden = !career;
    if (career) {
      $('oBonus').textContent = MR.formatKsh(cr ? cr.bonus : 0);
      $('oBanked').textContent = MR.formatKsh(cr ? cr.banked : 0);
      $('oWallet').textContent = MR.formatKsh(P.cash());
      $('oBest').textContent = MR.formatKsh(cr && cr.routeBest !== undefined ? cr.routeBest : routeBest(career.route));
    }
    /* revision 8.4 (Codex R2 round 1 must-fix 2): always run renderRespectResult, not only when career; the five muted
       <p> lines are outside .crow, so the row loop above never hides them, and they would keep the stale text of the
       previous Career result when a Classic game ends. Calling it with a null cr hides every row. */
    renderRespectResult(cr);
    $('oDist').textContent = (ev.dist * 8 / 1000).toFixed(2) + ' km';
    $('oPax').textContent = String(g.stats.passengers);
    /* Career shows the best combo at the class cap, the same figure the HUD showed (min(combo, comboCap)); Classic is
       unchanged and still shows its raw chain length */
    $('oCombo').textContent = 'x' + (career ? Math.min(ev.bestCombo, g.cfg.comboCap) : ev.bestCombo);
    var arr = career && cr && cr.arrived ? D.HUBS[cr.arrived] : null;
    $('oArrive').hidden = !arr;
    if (arr) $('oArrive').textContent = 'New hub reached: ' + arr.name + ' (hub ' + arr.n + '). Its routes can now be licensed on the Map.';
    $('newBest').hidden = !ev.newBest;
    $('overTag').textContent = g.autopilot ? (career ? 'Autopilot trip. Nothing was banked.' : 'Demo over. Your turn, dere!') :
      (career && career.preview) ? 'Preview trip. Nothing was banked.' :
      career ? careerTag(cr, done) :
      (ev.newBest ? 'Umeweza! That is a new record.' : 'Game over. The matatu needs a fundi.');
    show('over');
    if (career) announce((done ? 'Arrived at ' + D.ROUTES[career.route].terminus + '. ' : 'Trip over. ') + (arr ? 'New hub reached: ' + arr.name + '. ' : '') + 'Banked ' + MR.formatKsh(cr ? cr.banked : 0) + '. Wallet ' + MR.formatKsh(P.cash()) + '.');
    else announce('Game over. Fare ' + MR.formatKsh(ev.score) + '. Best ' + MR.formatKsh(ev.best) + '.');
  }

  /* The receipt screen (6.5): offence or offences, each fine, what would have made it legal, the hold and release fee
     if there is an impound, what was banked and taken, and a way to the Permits tab. No button pays an officer, argues
     the fine down or drives off. rc is kanjo.last (saved, so it survives a reload) or, for a preview or autopilot trip,
     the trip plan's listed fines with nothing charged. */
  function showReceipt(rc, o) {
    o = o || {};
    var written = o.written !== false;
    receiptShown = { receipt: JSON.parse(JSON.stringify(rc)), preview: !!o.preview, fromSave: !!o.fromSave, written: written };
    var r = D.ROUTES[rc.route], v = D.VEHICLES[rc.vehicle], i, rows = '';
    $('rcptTag').textContent = 'Clamped on the ' + r.name + ' (' + v.name + '). Trip over: ' + (o.preview ? (o.label || 'preview') + ', nothing charged or saved.' : 'no trip bonus, no trip credit.');
    for (i = 0; i < rc.offences.length; i++) {
      var off = rc.offences[i];
      rows += '<li data-off="' + off + '"><p class="ro"><b>' + esc(D.KANJO.offences[off].name) + '</b><span>' + MR.formatKsh(rc.fines[off]) + '</span></p>' +
        '<p class="rl">Legal way: ' + esc(legalText(off, rc.route, rc.vehicle)) + '</p></li>';
    }
    $('rcptList').innerHTML = rows;
    var sum = statRow('Fine', MR.formatKsh(rc.fine));
    if (o.preview) sum += statRow('Charged', 'Nothing');
    else {
      sum += statRow('Paid', MR.formatKsh(rc.paid)) + statRow('Fare banked', MR.formatKsh(rc.fare)) + statRow('Wallet', MR.formatKsh(o.fromSave ? P.cash() : rc.cash));
    }
    $('rcptSum').innerHTML = sum;
    var note = '';
    if (!o.preview && rc.paid < rc.fine) note = 'The wallet could not cover the whole fine: it is at KSh 0 and no debt is carried. ';
    if (!o.preview && !written) note += 'Not saved: ' + (o.reason === 'stale' ? 'Career was changed in another tab. Reload to continue.' : 'this result is for this session only.') + ' ';
    $('rcptNote').textContent = note;
    $('rcptNote').hidden = !note;
    var hold = $('rcptHold');
    hold.hidden = !rc.impound;
    if (rc.impound) hold.innerHTML = CLAMP + '<span>Impounded: the ' + esc(v.name) + ' is held for ' + rc.impound + ' trips in another vehicle, or released at once for ' + MR.formatKsh(rc.release) + ' in Base.</span>';
    /* revision 8.4 (Codex R2 round 1 must-fix 4): a clamped Career trip still banks play (the early-end 1 and action
       rows), and the receipt is the one and only screen a clamp reaches. Render the Respect block here too, from the
       same career.result that P.bankRun returned; a preview-label receipt (no bank) stays hidden. */
    renderRespectResult(career ? career.result : null);
    show('receipt');
    announce('Clamped by kanjo. ' + rc.offences.map(function (x) { return D.KANJO.offences[x].name; }).join(', ') + '. Fine ' + MR.formatKsh(rc.fine) + '.' + (rc.impound ? ' The ' + v.name + ' is impounded.' : '') + (o.preview ? ' Preview trip, nothing charged.' : ''));
  }
  function receiptForCareer() {
    var cr = career.result;
    if (cr && cr.ok && cr.receipt) return showReceipt(cr.receipt, { written: cr.written, reason: cr.reason });
    /* a preview or autopilot trip (or a bank refused, for example by a stale tab): the listed fines, nothing charged */
    var pl = career.plan, why = career.preview ? 'preview' : (g.autopilot ? 'autopilot' : (cr && cr.reason === 'stale' ? 'Career was changed in another tab, reload to continue' : 'not banked'));
    showReceipt({ route: career.route, vehicle: career.vehicle, offences: pl.offences, fines: pl.fines, fine: pl.fineTotal, paid: 0, fare: 0,
      impound: pl.impound ? D.KANJO.IMPOUND_TRIPS : 0, release: pl.release, cash: P.cash() }, { preview: true, label: why });
  }

  function careerTag(cr, done) {
    var r = D.ROUTES[career.route];
    if (!cr || !cr.ok) return cr && cr.reason === 'stale' ? 'Not banked. Career was changed in another tab. Reload to continue.' : 'Not banked.';
    var where = done ? 'You reached ' + r.terminus.toLowerCase().replace(/(^|\s)\w/g, function (m) { return m.toUpperCase(); }) + '. Trip bonus paid.' : 'The trip ended early. No trip bonus.';
    if (cr.licensed === false) where += ' No trip credit without a licence.';
    if (cr.reason === 'newer') return where + ' Not saved: this save is from a newer version.';
    if (!cr.written) return where + ' Banked for this session only.';
    return where + ' Fare banked to your wallet.';
  }

  /* ---------- game events to juice ---------- */
  /* importance tiers (trauma added per event) keep the juice proportional across the game */
  var FEEL = { small: 0.3, medium: 0.5, large: 0.8 };
  var HIT_TEXT = { pothole: 'WUEH! POTHOLE', boda: 'POLE! BODA', askari: 'KANJO!', cycle: 'POLE! GIVE ROOM', car: 'POLE! CAR' };
  function hitKind(id) { for (var i = 0; i < g.ents.length; i++) if (g.ents[i].id === id) return g.ents[i].kind === 'cycle' || g.ents[i].kind === 'car' ? g.ents[i].kind : 'boda'; return 'boda'; }
  g.onEvent = function (ev) {
    switch (ev.type) {
      case 'start': A.sfx.start(); break;
      case 'lane': A.sfx.lane(); break;
      case 'bump': A.sfx.bump(); R.shake(FEEL.small); break;
      case 'pickup':
        /* Revision 8.4 (3.1): a chain credit fires on a pickup whose combo equals the class comboCap, but only when
           that chain first reaches the cap (so one combo streak gives one credit, however long it runs; a hit resets
           combo and lets the next chain credit again). chainAt is the combo of the last pickup. */
        if (career && career.counts) {
          var cap = g.cfg.comboCap || 0;
          if (cap > 0 && ev.combo === cap && career.counts.chainAt < cap) career.counts.chains++;
          career.counts.chainAt = ev.combo;
          updateRChip();
        }
        A.sfx.pickup(ev.combo);
        R.burst(ev.lane, 0.3, '#ffd21f', 12 + Math.min(ev.combo, 6) * 2, 3.4, 'coin');
        R.ring(ev.lane, 0.2, Art.PAL.lime);
        R.flash('pick'); R.punch(0.12);
        R.text('+' + MR.formatKsh(ev.fare), ev.lane, 1.0, Art.PAL.yellow, 0.4);
        if (ev.combo === 3 || ev.combo === 5 || ev.combo === 8 || (ev.combo > 8 && ev.combo % 4 === 0)) {
          R.banner(ev.combo >= 8 ? 'NOMA SANA!' : (ev.combo >= 5 ? 'IMEWEZA!' : 'BEBA BEBA!'), Art.PAL.lime, 'x' + ev.mult + ' COMBO', { deco: true });
        } else {
          R.text(ev.combo > 1 ? 'BEBA! x' + ev.mult : 'BEBA!', ev.lane, 1.6, Art.PAL.lime, 0.32);
        }
        el.combo.classList.remove('pulse'); void el.combo.offsetWidth; el.combo.classList.add('pulse');
        break;
      case 'hit':
        A.sfx.hit(ev.kind);
        R.shake(FEEL.large); R.flash('hit'); R.impact(ev.px, 0.6); R.punch(-0.16);
        if (!MR.reducedMotion) hitStop = 0.08; /* brief impact freeze, real time only, once per hit */
        R.burst(ev.px, 0.6, ev.kind === 'askari' ? '#ff5a66' : '#ffb24a', 24, 4.2, 'spark');
        R.burst(ev.px, 0.4, 'rgba(200,200,220,0.5)', 8, 1.6, 'smoke');
        /* a cyclist or a private car is the boda entity with another kind: name it right, and never as a reward */
        var who = ev.kind === 'boda' ? hitKind(ev.id) : ev.kind;
        /* Career: the boom is a barrier like any other, a heart and no fine (askariFine is 0) */
        R.text(ev.kind === 'askari' && ev.fine ? 'KANJO! -' + MR.formatKsh(ev.fine) : (career && ev.kind === 'askari' ? 'POLE! BOOM' : (HIT_TEXT[who] || HIT_TEXT[ev.kind])), ev.px, 1.5, '#ff5a7a', 0.4);
        announce((who === 'cycle' ? 'Contact with a cyclist. Slow down.' : (career && ev.kind === 'askari' ? 'Hit the checkpoint boom. No fine.' : 'Hit ' + (who === 'car' ? 'a car' : ev.kind) + '.')) + ' Health ' + ev.health + ' of ' + g.cfg.maxHealth);
        break;
      case 'smash':
        A.sfx.smash(); R.shake(FEEL.small); R.impact(ev.lane, 0.6);
        R.burst(ev.lane, 0.6, Art.PAL.cyan, 14, 4, 'spark');
        R.text('+10', ev.lane, 1.2, Art.PAL.cyan, 0.3);
        break;
      case 'nearMiss':
        /* near misses come off g.stats.nearMiss already; the dodge award in D.playAward pays 1 per 3, capped 2. */
        if (career && career.counts) updateRChip();
        A.sfx.nearMiss();
        R.burst(g.px, 0.1, Art.PAL.cyan, 6, 2.4, 'spark');
        R.text('RADA! +' + g.nearPay, g.px, 1.4, Art.PAL.cyan, 0.34);
        break;
      case 'pulloff':
        /* Revision 8.4 (3.1, 3.2): earns nothing (rewarding this would reward blocking the merge lane). Counted as a
           lifetime stat only, and banked at trip end. */
        if (career && career.counts) career.counts.pulloffs++;
        break;
      case 'horn':
        /* Revision 8.4 (3.1, 8.2): one press is a hoot or a boost, never both. The run config says which: g.cfg.nitroOn
           is true on the Taxi and up and for a tuk tuk with a Nitro boost tier, false for a stock tuk tuk. Every horn
           press carries ev.scattered too (the riders the horn moved aside). */
        if (career && career.counts) {
          if (g.cfg.nitroOn) career.counts.boosts++; else career.counts.hoots++;
          career.counts.scattered += Math.max(0, ev.scattered || 0);
          updateRChip();
        }
        if (hootOnly()) {
          /* the tuk tuk: a plain hoot that scatters bodas ahead, no speed boost (GAME-SYSTEM 3.1) */
          A.sfx.horn(); R.shake(FEEL.small); R.ring(g.px, 0, Art.PAL.yellow);
          if (R.clearStatus) R.clearStatus('HORN READY!');
          R.banner('HOOT!', Art.PAL.yellow, 'BODAS MAKE WAY', { deco: true });
          announce('Hoot');
          break;
        }
        A.sfx.horn(); A.nitro = true;
        R.shake(FEEL.medium); R.punch(-0.1);
        R.ring(g.px, 0, Art.PAL.cyan);
        /* fixes 1 to 3 (AC-14): the horn has fired, so HORN READY! goes at once */
        if (R.clearStatus) R.clearStatus('HORN READY!');
        R.banner('TWENDE!', Art.PAL.cyan, 'HORN NITRO', { deco: true });
        announce('Horn nitro');
        break;
      case 'hornEmpty':
        A.sfx.hornShort();
        R.status('HORN CHARGING', '#aab4e0');
        break;
      case 'hornOff':
        if (ev.overlap) {
          /* phase 9: during an overlap burst the horn does nothing and its meter is kept */
          if (A.sfx.hornOff) A.sfx.hornOff();
          R.status(OVL_COPY.on, '#ffb020'); announce(OVL_COPY.onSay);
          break;
        }
        /* inside a yield zone the hoot and nitro do nothing and the meter is kept */
        if (A.sfx.hornOff) A.sfx.hornOff(); else A.sfx.hornShort();
        R.status('NO HOOTING HERE', '#ffb24a');
        announce('No hooting in a yield zone. The horn meter is kept.');
        break;
      case 'nitroEnd':
        A.nitro = false;
        if (ev.zone) R.status('NITRO OFF: GIVE WAY', '#ffb24a');
        break;
      /* phase 8 (revision 8.1): rural narrowings. The sign and its banner come at least 30 units and 3.0 s before the
         taper; the sim has already pinned the safe lane to the merge lane. The move off the verge and the wait are the
         game's, never an input, and cost nothing. Copy is proposed (Banja). */
      case 'narrow':
        /* fixes 1 to 3 (fix 1): the warning holds its spot for 3.5 s (other banners wait), a two-line plate on phones; then
           the KEEP LEFT reminder stays until the lane ends (keepLeftOn) */
        R.banner(LANE_COPY.narrow, '#ffb24a', LANE_COPY.narrowSub, { prio: true, plate: true, hold: NARROW_HOLD });
        if (career) (career.laneNotes = career.laneNotes || []).push('narrow: ' + LANE_COPY.narrow + ' / ' + LANE_COPY.narrowSub);
        if (A.sfx.yieldWarn) A.sfx.yieldWarn();
        announce(LANE_COPY.narrowSay);
        break;
      case 'merge':
        R.status(LANE_COPY.merge, '#ffb24a');
        if (career) (career.laneNotes = career.laneNotes || []).push('merge: ' + LANE_COPY.merge);
        announce(LANE_COPY.mergeSay);
        break;
      case 'verge':
        R.status(LANE_COPY.verge, '#ffb24a');
        if (career) (career.laneNotes = career.laneNotes || []).push('verge: ' + LANE_COPY.verge);
        announce(LANE_COPY.vergeSay);
        break;
      case 'widen':
        R.status(LANE_COPY.widen, Art.PAL.lime);
        if (career) (career.laneNotes = career.laneNotes || []).push('widen: ' + LANE_COPY.widen);
        announce(ev.waiting ? LANE_COPY.widenWaitSay : LANE_COPY.widenSay);
        break;
      /* phase 9 (revision 8.2): overlap. The banners, chips and lines are proposed copy (Banja). */
      case 'overlap':
        /* Revision 8.4 (3.1, 8.2): an overlap charge started is a boost, sharing the same cap as a horn-nitro burst */
        if (career && career.counts) { career.counts.boosts++; updateRChip(); }
        if (A.sfx.overlap) A.sfx.overlap();
        R.shake(FEEL.small);
        R.banner(OVL_COPY.start, '#ffb020', '');
        ovlNote('overlap: ' + OVL_COPY.start);
        announce(OVL_COPY.startSay);
        break;
      case 'overlapNo':
        A.sfx.hornShort();
        if (ev.reason === 'Divided' || ev.reason === 'Narrow') R.status(ev.reason === 'Divided' ? OVL_COPY.divided : OVL_COPY.narrow, '#ffb24a');
        ovlNote('no: ' + ev.reason);
        announce(OVL_COPY.whySay[ev.reason] || OVL_COPY.whySay.Wait);
        break;
      case 'overlapWarn':
        if (A.sfx.mergeChime) A.sfx.mergeChime();
        var wb = ev.path === 'em' && OVL_COPY[ev.reason] && ev.reason !== 'zone' && ev.reason !== 'terminus' ? OVL_COPY[ev.reason] : OVL_COPY.merge;
        R.banner(wb, '#ffb020', '');
        ovlNote('warn ' + ev.path + ' ' + ev.reason + ': ' + wb);
        announce(ev.path !== 'em' ? OVL_COPY.mergeSay : (ev.reason === 'kanjo' ? OVL_COPY.kanjoSay : ev.reason === 'divided' ? OVL_COPY.dividedSay : ev.reason === 'narrow' ? OVL_COPY.narrowSay : ev.reason === 'zone' ? OVL_COPY.zoneSay : OVL_COPY.stageSay));
        break;
      case 'overlapRefund':
        /* fixes 1 to 3 (AC-7): a pull-in right after the start gave the charge back; the button shows it from the snapshot */
        ovlNote('refund ' + ev.reason + ' after ' + ev.after + ' s');
        break;
      case 'overlapTarget':
        if (A.sfx.mergeTick) A.sfx.mergeTick();
        break;
      case 'overlapWait':
        R.status(OVL_COPY.wait, '#ffb020');
        ovlNote('wait ' + ev.kind + ': ' + OVL_COPY.wait);
        announce(ev.kind === 'hold' ? OVL_COPY.holdSay : OVL_COPY.extSay);
        break;
      case 'overlapEnd':
        ovlNote('end ' + ev.reason);
        announce(OVL_COPY.endSay);
        break;
      case 'hornReady':
        A.sfx.ready();
        R.status('HORN READY!', Art.PAL.yellow);
        break;
      case 'zone':
        A.intensity = ev.level;
        if (career) {
          var rt = D.ROUTES[career.route];
          if (ev.level >= rt.segs) break; /* the terminus: the trip ends on this step */
          A.sfx.zone();
          /* a mixed route changes surface at a stop: the banner says the stop and the surface in one line (5.9) */
          var sNow = rt.surf.charAt(ev.level), sWas = rt.surf.charAt(ev.level - 1), turn = sNow !== sWas ? (sNow === 'm' ? 'MURRAM FROM HERE' : 'TARMAC FROM HERE') : '';
          R.banner(rt.stops[ev.level], Art.ZONE_ACCENTS[ev.level % Art.ZONE_ACCENTS.length], 'STOP ' + (ev.level + 1) + ' OF ' + rt.segs + (turn ? '. ' + turn : ''));
          announce('Stop ' + (ev.level + 1) + ' of ' + rt.segs + ', ' + rt.stops[ev.level] + '.' + (turn ? ' ' + (sNow === 'm' ? 'Murram' : 'Tarmac') + ' from here.' : ''));
          setSurface();
          break;
        }
        A.sfx.zone();
        R.banner(ev.name, Art.ZONE_ACCENTS[ev.level % Art.ZONE_ACCENTS.length], 'SPEED UP. KAA RADA!');
        announce('Now entering ' + ev.name + '. Speed up.');
        break;
      case 'repair':
        A.sfx.repair();
        R.ring(ev.lane, 0.2, '#ff5fa2'); R.punch(0.1);
        R.burst(ev.lane, 0.3, '#ff8fc0', 8, 2.6, 'spark');
        R.text('FUNDI! +1', ev.lane, 1.3, '#ff8fc0', 0.36);
        break;
      case 'gameover':
        A.nitro = false;
        /* Career: the run result is written now, in one write, before the result screen appears */
        if (career) bankCareer(ev.endReason || g.endReason);
        if (career && g.endReason === 'clamped') {
          /* the inspection waiting on this trip: the vehicle is stopped at the checkpoint and the receipt follows */
          A.sfx.gameOver(); A.stopMusic(); R.shake(0.6);
          R.banner('CLAMPED', '#ff5a66', 'KANJO INSPECTION', { force: true });
          overAt = performance.now();
          overTimer = setTimeout(function () { overTimer = null; receiptForCareer(); }, 900);
          break;
        }
        if (career && g.endReason === 'terminus') {
          A.sfx.zone(); A.sfx.ready(); A.stopMusic();
          var hubIn = career.result && career.result.arrived ? D.HUBS[career.result.arrived] : null;
          if (hubIn) R.banner('UMEFIKA! HUB ' + hubIn.n, Art.PAL.lime, hubIn.name.toUpperCase() + ' REACHED', { force: true });
          else R.banner('UMEFIKA!', Art.PAL.lime, D.ROUTES[career.route].terminus, { force: true });
        }
        else { A.sfx.gameOver(); A.stopMusic(); R.shake(1); }
        overAt = performance.now();
        overTimer = setTimeout(function () { overTimer = null; showOver(ev); }, 700);
        break;
      default: break;
    }
  };

  function ovlNote(s) { if (career) (career.ovlNotes = career.ovlNotes || []).push(s); }

  /* ---------- HUD (DOM, updated only on change) ---------- */
  var HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C5 15.5 2 12.2 2 8.4 2 5.4 4.3 3.2 7.1 3.2c1.9 0 3.7 1 4.9 2.7 1.2-1.7 3-2.7 4.9-2.7C19.7 3.2 22 5.4 22 8.4c0 3.8-3 7.1-10 12.6z"/></svg>';
  function setTxt(key, node, val) { if (hud[key] !== val) { hud[key] = val; node.textContent = val; return true; } return false; }

  function updateHud() {
    if (screen === 'title') return;
    if (setTxt('score', el.score, MR.formatKsh(g.score)) && hud.scoreBig !== g.stats.pickups) {
      hud.scoreBig = g.stats.pickups;
      el.score.classList.remove('bump'); void el.score.offsetWidth; el.score.classList.add('bump');
    }
    /* Revision 8.4 (Codex R2 round 1 must-fix 1): refresh the chip every frame too, so the trip-row flip at dist >= 150
       and the terminus bump land on the chip even when no counted event fires at that instant. The chip's text hash
       stops a wasted DOM write when nothing changed. */
    updateRChip();
    var bestShown = career ? routeBest(career.route) : g.best;
    setTxt('best', el.best, 'BEST ' + MR.formatKsh(Math.max(bestShown, g.autopilot ? 0 : g.score)));
    setTxt('speed', el.speed, Math.round(g.speed * 8) + ' km/h');
    if (setTxt('zone', el.zone, stopLabel())) {
      document.documentElement.style.setProperty('--accent', Art.ZONE_ACCENTS[g.level % Art.ZONE_ACCENTS.length]);
    }
    if (hud.health !== g.health) {
      var html = '', maxH = g.cfg.maxHealth;
      for (var i = 0; i < maxH; i++) html += HEART.replace('<svg', '<svg class="' + (i < g.health ? 'on' : 'off pop') + '"');
      el.hearts.innerHTML = html;
      el.hearts.setAttribute('aria-label', 'Health ' + g.health + ' of ' + maxH);
      hud.health = g.health;
    }
    var showCombo = g.combo >= 2;
    if (hud.showCombo !== showCombo) { hud.showCombo = showCombo; el.combo.hidden = !showCombo; }
    if (showCombo) {
      setTxt('comboX', el.comboX, 'x' + Math.min(g.combo, g.cfg.comboCap));
      el.comboBar.style.transform = 'scaleX(' + MR.clamp(g.comboTimer / g.cfg.comboTime, 0, 1).toFixed(3) + ')';
    }
    var nit = g.nitro > 0, ready = g.horn >= 1 && !nit;
    var fill = nit ? g.nitro / g.cfg.nitroTime : g.horn;
    el.hornFill.style.transform = 'scaleX(' + MR.clamp(fill, 0, 1).toFixed(3) + ')';
    var st = nit ? 'nitro' : (ready ? 'ready' : 'charge');
    if (hud.hornState !== st) {
      hud.hornState = st;
      el.horn.classList.toggle('ready', ready);
      el.horn.classList.toggle('nitro', nit);
      if (hootOnly()) {
        el.hornLbl.textContent = ready ? 'HOOT!' : 'HOOT';
        el.horn.setAttribute('aria-label', ready ? 'Hoot ready' : 'Hoot charging');
      } else {
        el.hornLbl.textContent = nit ? 'NITRO!' : (ready ? 'HOOT!' : 'HORN');
        el.horn.setAttribute('aria-label', nit ? 'Horn nitro active' : (ready ? 'Horn nitro ready' : 'Horn nitro charging'));
      }
    }
    /* phase 9: the overlap button, shown only on a Career trip in a vehicle that owns overlap. Greyed with a one-word
       reason when a burst cannot start; charge pips (a cooling pip fills as a ring); the fill drains during a burst. */
    var showO = ovlOn() && g.mode !== 'title';
    if (hud.ovlShown !== showO) { hud.ovlShown = showO; el.ovl.hidden = !showO; el.controls.classList.toggle('ovlon', showO); }
    if (showO) {
      var OVc = g.cfg.overlap, act = g.ov.phase !== 'off', why = act ? '' : g.overlapWhy();
      var os = { t: g.ov.t, dur: OVc.dur, charges: g.ov.charges, max: OVc.charges, cool: Math.max(0, g.ov.coolUntil - g.time), coolMax: OVc.cool };
      var ost = act ? 'on' : (why ? 'grey' : 'ready');
      if (hud.ovlState !== ost) { hud.ovlState = ost; el.ovl.classList.toggle('on', ost === 'on'); el.ovl.classList.toggle('grey', ost === 'grey'); el.ovl.classList.toggle('ready', ost === 'ready'); }
      setTxt('ovlLbl', el.ovlLbl, act ? 'OVERLAP!' : 'OVERLAP');
      setTxt('ovlWhy', el.ovlWhy, act ? '' : (OVL_COPY.why[why] || ''));
      el.ovlFill.style.transform = 'scaleX(' + (act ? MR.clamp(os.t / os.dur, 0, 1) : 0).toFixed(3) + ')';
      var pk = os.charges + '/' + os.max + '/' + Math.round(os.coolMax ? (1 - os.cool / os.coolMax) * 20 : 0);
      if (hud.ovlPips !== pk) {
        hud.ovlPips = pk;
        var ph = '';
        for (var pi = 0; pi < os.max; pi++) {
          var full = pi < os.charges, cooling = full && pi === os.charges - 1 && os.cool > 0;
          ph += '<b class="' + (cooling ? 'cool' : (full ? 'full' : '')) + '"' + (cooling ? ' style="--p:' + Math.round((1 - os.cool / os.coolMax) * 100) + '%"' : '') + '></b>';
        }
        el.ovlPips.innerHTML = ph;
      }
      var lab = act ? 'Overlap active' : (why ? 'Overlap not available: ' + (OVL_COPY.why[why] || why) : 'Overlap ready') + ', ' + os.charges + ' of ' + os.max + (os.max === 1 ? ' charge' : ' charges');
      if (hud.ovlAria !== lab) { hud.ovlAria = lab; el.ovl.setAttribute('aria-label', lab); }
    }
  }

  /* ---------- input ---------- */
  function lateAudio() {
    /* autostart runs begin silent; the first real gesture turns sound on */
    if (!A.created && g.mode === 'running') { if (A.init()) A.startMusic(); }
  }

  function onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key, onBtn = e.target && e.target.tagName === 'BUTTON';
    var isGo = (k === 'Enter' || k === ' ' || e.code === 'Space');
    if (k === 'm' || k === 'M') { if (!e.repeat) toggleMute(); return; }
    if (!$('howto').hidden) { if (k === 'Escape') { closeHow(); e.preventDefault(); } return; }
    if (setFrom) { if (k === 'Escape') { closeSettings(); e.preventDefault(); } return; }
    if (screen === 'depot') {
      if (k === 'Escape') {
        if (depot.confirm || depot.licConfirm || depot.permitConfirm || depot.relConfirm || depot.partConfirm || depot.crewConfirm) { depot.confirm = depot.licConfirm = depot.permitConfirm = depot.relConfirm = depot.partConfirm = depot.crewConfirm = false; renderDepot(); }
        else if (depot.tab === 'base' && depot.baseView === 'parts') { depot.baseView = 'vehicles'; renderDepot(); }
        else toTitle();
        e.preventDefault();
      }
      return;
    }
    if (screen === 'receipt') {
      if (k === 'Escape' && performance.now() - overAt >= 600) { openDepot('trip'); e.preventDefault(); }
      return;
    }
    if (g.mode === 'running') {
      lateAudio();
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { if (!e.repeat) g.input('left', 'keyboard'); e.preventDefault(); return; }
      if (k === 'ArrowRight' || k === 'd' || k === 'D') { if (!e.repeat) g.input('right', 'keyboard'); e.preventDefault(); return; }
      if (k === ' ' || e.code === 'Space' || k === 'h' || k === 'H' || k === 'ArrowUp' || k === 'w' || k === 'W') {
        if (!e.repeat) g.input('horn', 'keyboard'); e.preventDefault(); return;
      }
      /* phase 9: overlap on O, S or Down, only on a Career trip whose vehicle owns overlap (Classic keys unchanged) */
      if (ovlOn() && (k === 'o' || k === 'O' || k === 's' || k === 'S' || k === 'ArrowDown')) {
        if (!e.repeat) g.input('overlap', 'keyboard'); e.preventDefault(); return;
      }
      if (k === 'Escape' && g.autopilot) { if (career) openDepot(); else toTitle(); e.preventDefault(); return; }
      if (k === 'p' || k === 'P' || k === 'Escape') { pauseGame(); e.preventDefault(); }
      return;
    }
    if (g.mode === 'paused') {
      if (k === 'p' || k === 'P' || k === 'Escape' || (!onBtn && isGo)) { resumeGame(); e.preventDefault(); }
      return;
    }
    if (screen === 'title') {
      if (!onBtn && isGo && !e.repeat) { startGame(false, true); e.preventDefault(); }
      return;
    }
    if (screen === 'over') {
      if (performance.now() - overAt < 600) return;
      if (k === 'Escape') { if (career) openDepot(); else toTitle(); e.preventDefault(); return; }
      if (!e.repeat && ((!onBtn && isGo) || k === 'r' || k === 'R')) { again(); e.preventDefault(); }
    }
  }
  /* play again: the same mode as the run that just ended */
  function again() { if (career) startCareer(false, true); else startGame(false, true); }
  function onKeyUp(e) {
    if (g.mode === 'running' && (e.key === ' ' || e.code === 'Space')) e.preventDefault();
  }

  function srcOf(e) { return (e.pointerType === 'touch' || e.pointerType === 'pen') ? 'touch' : 'mouse'; }

  function bindControl(btn, action) {
    btn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      lateAudio();
      g.input(action, srcOf(e));
      btn.classList.add('down');
      setTimeout(function () { btn.classList.remove('down'); }, 110);
    });
    btn.addEventListener('click', function (e) {
      /* keyboard activation of a focused button (Enter) has detail 0 */
      if (e.detail === 0) g.input(action, 'keyboard');
    });
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  function bindClick(id, fn) {
    $(id).addEventListener('click', function (e) {
      fn(e);
      if (e.detail > 0 && e.currentTarget.blur && screen === 'game') e.currentTarget.blur();
    });
  }

  /* ---------- loop ---------- */
  function resize() {
    var ctl = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ctl-h')) || 64;
    R.resize(ctl + 24);
    measureHud();
    fitParts();
  }

  function frame(ts) {
    var dt = Math.min(0.1, Math.max(0, (ts - last) / 1000));
    last = ts;
    if (hitStop > 0) { hitStop -= dt; }
    else if (g.mode === 'running') {
      acc += dt;
      var n = 0;
      while (acc >= C.STEP && n < 30) { g.step(); acc -= C.STEP; n++; if (g.mode !== 'running') break; }
      if (n >= 30) acc = 0;
      zoneWatch();
      kanjoWatch();
    }
    if (R.keepLeft) R.keepLeft(keepLeftOn());
    if (R.setAvoid && !avoidSet) { avoidSet = true; R.setAvoid(comboRect); }
    R.draw(g, g.mode === 'paused' ? 0 : dt);
    updateHud();
    requestAnimationFrame(frame);
  }

  /* ---------- boot ---------- */
  function boot() {
    R.init(el.canvas);
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    document.addEventListener('visibilitychange', function () { if (document.hidden) pauseGame(); });

    el.canvas.addEventListener('pointerdown', function (e) {
      if (g.mode !== 'running') return;
      e.preventDefault();
      lateAudio();
      var rect = el.canvas.getBoundingClientRect();
      g.input((e.clientX - rect.left) < rect.width / 2 ? 'left' : 'right', srcOf(e));
    });
    el.canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    bindControl($('btnLeft'), 'left');
    bindControl($('btnRight'), 'right');
    bindControl($('btnHorn'), 'horn');
    bindControl($('btnOvl'), 'overlap');

    bindClick('btnStart', function () { startGame(false, true); });
    bindClick('btnDemo', function () { startGame(true, true); });
    bindClick('btnAgain', function () { if (performance.now() - overAt >= 600) again(); });
    bindClick('btnMenu', function () { if (career) openDepot(); else toTitle(); });
    bindClick('btnPause', pauseGame);
    bindClick('btnResume', resumeGame);
    bindClick('btnQuit', function () { if (career) quitCareer(); else toTitle(); });
    bindClick('btnCareer', function () { A.init(); openDepot('trip'); });
    bindClick('btnDrive', function () { startCareer(false, true); });
    bindClick('btnReload', function () { window.location.reload(); });
    bindClick('btnDepotMenu', toTitle);
    bindClick('tabTrip', function () { setTab('trip'); });
    bindClick('tabMap', function () { setTab('map'); });
    bindClick('tabBase', function () { setTab('base'); });
    bindClick('tabPermits', function () { setTab('permits'); });
    bindClick('tabCrew', function () { setTab('crew'); });
    $('paneBase').addEventListener('click', onDepotClick);
    $('paneMap').addEventListener('click', onDepotClick);
    $('panePermits').addEventListener('click', onDepotClick);
    $('paneCrew').addEventListener('click', onDepotClick);
    $('rcSelect').addEventListener('change', function () {
      /* picking a route writes nothing; it is saved with the next run result. The only unlicensed route in the list is
         the one already picked as a risk on the Map. */
      P.chooseRoute($('rcSelect').value, true); renderDepot();
      announce(D.ROUTES[P.current().route].name + ' set for the next trip');
    });
    /* the two pre-trip risk toggles (6.4): memory only, labelled with their catch chance and fines on the card */
    bindClick('btnOverload', function () {
      var on = !P.current().overload; P.setRisk('overload', on); renderDepot();
      announce(on ? 'Overloading on. A risk: fares up, handling heavier, kanjo may stop you.' : 'Overloading off.');
    });
    bindClick('btnRoadside', function () {
      var on = !P.current().offstage; P.setRisk('roadside', on); renderDepot();
      announce(on ? 'Roadside pickups on, without a stage permit. A risk.' : 'Roadside pickups off.');
    });
    bindClick('btnRcptPermits', function () { if (performance.now() - overAt >= 600) openDepot('permits'); });
    bindClick('btnRcptDepot', function () { if (performance.now() - overAt >= 600) openDepot('trip'); });
    $('tablist').addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        var k = TABS.indexOf(depot.tab) + (e.key === 'ArrowRight' ? 1 : -1);
        setTab(TABS[(k + TABS.length) % TABS.length]); e.preventDefault();
      }
    });
    /* Career progress: load once (reads only, never writes), and hear about writes from other tabs */
    P.load();
    P.onChange = function () { applySettings(); if (screen === 'depot') renderDepot(); if (setFrom) renderSettings(); };
    applySettings();
    bindClick('btnPauseSettings', function () { if (g.mode === 'paused') openSettings('pause'); });
    bindClick('btnSetClose', closeSettings);
    $('setList').addEventListener('click', onSettingsClick);
    window.addEventListener('storage', function (e) { P.onStorageEvent(e); });
    bindClick('btnMute', toggleMute);
    bindClick('btnMutePause', toggleMute);
    bindClick('btnMuteHud', toggleMute);
    bindClick('btnHow', openHow);
    bindClick('btnHowClose', closeHow);

    var icons = document.querySelectorAll('canvas[data-icon]');
    function drawIcons() { for (var i = 0; i < icons.length; i++) Art.icon(icons[i], icons[i].getAttribute('data-icon')); }
    drawIcons();
    /* bundled fonts: once they are in, rebuild the sprites and icons that bake text and re-measure the HUD */
    try {
      if (document.fonts && document.fonts.load) {
        document.fonts.load('italic 900 20px "Barlow Condensed"').then(function () { return document.fonts.ready; })
          .then(function () { resize(); drawIcons(); }, function () { /* fallback fonts are fine */ });
      }
    } catch (e) { /* ignore */ }

    refreshMuteUi();
    $('titleBest').textContent = 'Best fare: ' + MR.formatKsh(g.best);
    show('title');
    var careerFlag = params.career !== undefined && params.career !== '0';
    var apFlag = !!params.autopilot && params.autopilot !== '0';
    if (params.preview && D.VEHICLES[params.preview] && Object.prototype.hasOwnProperty.call(D.VEHICLES, params.preview)) depot.preview = params.preview;
    if (careerFlag && params.trip && startPreviewTrip(params.trip, params.vehicle, apFlag)) { /* preview trip started */ }
    else if (careerFlag && params.autostart) startCareer(apFlag, false);
    else if (careerFlag && params.career === 'receipt') { openDepot('permits'); var lr = P.lastReceipt(); if (lr) showReceipt(lr, { fromSave: true }); }
    else if (careerFlag && params.career === 'parts') { depot.baseView = 'parts'; if (params.part) depot.part = params.part; openDepot('base'); }
    else if (careerFlag) { openDepot(TABS.indexOf(params.career) >= 0 ? params.career : 'trip'); if (params.career === 'crew' && params.settings === '1') openSettings('depot'); }
    else if (params.autostart) startGame(!!params.autopilot && params.autopilot !== '0', false);
    last = performance.now();
    requestAnimationFrame(frame);
  }

  /* ---------- read-only API for tests and the curious ---------- */
  window.MatatuRush = Object.freeze({
    version: MR.VERSION,
    snapshot: function () {
      var s = g.snapshot();
      s.screen = screen;
      s.fixedSeed = fixedSeed !== null;
      s.audio = {
        created: A.created, state: A.state(), muted: A.muted, musicOn: A.musicOn,
        level: Math.round(A.level() * 10000) / 10000, bpm: A.bpm(),
        steps: A.steps, fired: JSON.parse(JSON.stringify(A.fired)),
        /* phase 7, additive: the fitted hooter style, the low volume flag and the last styled sound with its level */
        hooter: A.hooter, lowVolumeStyle: !!A.lowVolumeStyle, style: A.lastStyle ? JSON.parse(JSON.stringify(A.lastStyle)) : null
      };
      s.storageOk = MR.store.isOk();
      s.view = R.layout();
      /* additive Career fields (GAME-SYSTEM 12.7): read only, deep copies */
      s.storageState = MR.store.state();
      s.progress = P.snapshot();
      s.career = career ? JSON.parse(JSON.stringify({ route: career.route, vehicle: career.vehicle, seed: career.seed, result: career.result, preview: !!career.preview,
        plan: career.plan || null, warnings: career.warnings || [], laneNotes: career.laneNotes || [], ovlNotes: career.ovlNotes || [], checkpoints: g.kanjoSeen, papers: career.papers || 0, waved: career.waved || 0, caught: !!g.caught })) : null;
      s.receipt = screen === 'receipt' && receiptShown ? JSON.parse(JSON.stringify(receiptShown)) : null;
      s.canvasLabel = el.canvas.getAttribute('aria-label');
      /* phase 3, additive: the trip the renderer draws (surfaces, area, zones) and the yield state of the sim */
      s.trip = R.trip ? JSON.parse(JSON.stringify(R.trip())) : null;
      s.yielding = !!g.yielding;
      /* phase 5, additive: the Base tiers, fitted slots, crew, conditions and trip bonus factor the trip was built with */
      s.loadout = career ? JSON.parse(JSON.stringify({ hub: D.ROUTES[career.route].hub, route: career.route, vehicle: career.vehicle, config: g.cfg,
        compliant: career.plan ? career.plan.compliant : true, offences: career.plan ? career.plan.offences : [],
        up: career.load ? career.load.up : null, fit: career.load ? career.load.fit : null, crew: career.load ? career.load.crew : null,
        cond: career.cond || null, tripBonusBp: career.load ? career.load.bp : null, pimp: career.load ? career.load.pimp : 0,
        reveal: { unlit: Math.round(g.revealU * 1000) / 1000, lit: Math.round(g.revealL * 1000) / 1000, day: g.cfg.revealDay }, nightLevel: Math.round(g.nightLevel * 1000) / 1000, pace: Math.round(g.pace * 10000) / 10000 })) : null;
      s.depot = { tab: depot.tab, preview: depot.preview, confirm: depot.confirm, mapRoute: depot.mapRoute, licConfirm: depot.licConfirm,
        permit: depot.permit, permitConfirm: depot.permitConfirm, relConfirm: depot.relConfirm, baseView: depot.baseView, part: depot.part,
        partConfirm: depot.partConfirm, crew: depot.crew, crewConfirm: depot.crewConfirm };
      s.playerSprite = Art.player;
      /* phase 7, additive: the settings as applied, the Settings sheet and the kit preview on screen */
      s.settings = s.progress ? P.settings() : null;
      s.settingsOpen = setFrom;
      s.reducedFlash = document.body.classList.contains('rflash');
      s.kitPreview = depot.kitPrev ? JSON.parse(JSON.stringify(depot.kitPrev)) : null;
      /* phase 9, additive: the overlap button as shown, and the horn label */
      s.overlapUi = { shown: !el.ovl.hidden, label: el.ovlLbl.textContent, why: el.ovlWhy.textContent, pips: el.ovlPips.children.length,
        full: el.ovlPips.querySelectorAll('b.full, b.cool').length, state: hud.ovlState || '', aria: el.ovl.getAttribute('aria-label'), hornLabel: el.hornLbl.textContent };

      /* test mode, additive (js/testmode.js, ?testmode=1 only) */
      if (MR.testMode) s.testMode = true;
      return s;
    },
    events: function (sinceSeq) { return g.events(sinceSeq); }
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
