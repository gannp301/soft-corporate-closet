/* =============================================================================
 * HUDSON HERO — game.js
 * -----------------------------------------------------------------------------
 * UI, presentation and flow. The math is in engine.js; numbers in config.js.
 *
 * Round flow (each beat mapped to Flight 1549):
 *   spin()                      Base game = takeoff and climb-out from LGA.
 *                               The altitude readout climbs spin by spin.
 *   presentWins()               Ways wins; CAPTAIN COLLECT (Sully on reel 5
 *                               walks over and collects every plane value).
 *   birdStrike()                6+ geese, 15:27:11 at ~2,800 ft. Flock, impact,
 *                               ECAM "ENG 1 FAIL / ENG 2 FAIL", reels freeze.
 *   silence()                   THE REHEARSAL BEAT. Cockpit ambience and a
 *                               running clock for 23-28 s (config.timing.silence).
 *   sullyWalkOn()               Sully walks across the reels, stops, faces the
 *                               first officer's seat / the player: "Got any ideas?"
 *                               That line starts the Glide.
 *   runGlide()                  Hold & Spin: powerless glide, altitude falling.
 *                               Planes lock, Hudson Rivers modify, APU resets.
 *   landing() / flyaway()       Water landing, ferries, 155/155 saved;
 *                               or full board: engines restart, fly-away, HERO.
 * ========================================================================== */
(function () {
  'use strict';
  var C = window.HH_CONFIG, E = window.HHEngine, ART = window.HH_ART, SND = window.HH_AUDIO;
  var $ = function (id) { return document.getElementById(id); };
  var STORE_KEY = 'hudsonHero.v1';

  /* ================================================================ state */
  var DEFAULT_SETTINGS = {
    volume: 0.8, muted: false, music: true, turbo: false, soundMode: 'auto',
    silenceMode: C.timing.silence.mode, allowSkip: true,
    gamble: C.gamble.enabledByDefault, voice: false,
    realityMin: C.timing.realityCheckMin, sessionLimitMin: 0, lossLimit: 0
  };
  var S = load();
  function load() {
    var d = { credits: C.currency.startingCredits, betIndex: C.defaultBetIndex, meters: E.newMeters(), rehearsal: 1, settings: Object.assign({}, DEFAULT_SETTINGS) };
    try {
      var raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (raw) {
        d.credits = typeof raw.credits === 'number' ? raw.credits : d.credits;
        d.betIndex = Math.min(C.bets.length - 1, Math.max(0, raw.betIndex | 0));
        d.rehearsal = raw.rehearsal || 1;
        Object.keys(d.meters).forEach(function (k) { if (raw.meters && typeof raw.meters[k] === 'number') d.meters[k] = Math.max(C.jackpots[k].seed, raw.meters[k]); });
        d.settings = Object.assign({}, DEFAULT_SETTINGS, raw.settings || {});
      }
    } catch (e) { /* private mode or bad data: start fresh */ }
    return d;
  }
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {} }

  var session = { start: Date.now(), spins: 0, wagered: 0, won: 0, lastReality: Date.now(), realityDue: false, locked: false };
  var ctx = { rng: E.cryptoRng(), meters: S.meters };
  var busy = false, auto = null, roundX = 0, lastGrid = null, altitude = 0, pendingGamble = 0;
  var skipWaiters = [], modalStack = [], sullyToken = 0, lastLine = {}, inFeature = 0, testing = false;

  /* ============================================================== helpers */
  function bet() { return C.bets[S.betIndex]; }
  function cents(x) { return Math.round(x * bet()); }
  function fmt(c) { return C.currency.symbol + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function fmtShort(c) {
    var d = c / 100;
    if (d >= 1e6) return C.currency.symbol + (d / 1e6).toFixed(2) + 'M';
    if (d >= 10000) return C.currency.symbol + (d / 1000).toFixed(1) + 'K';
    if (d >= 1000) return C.currency.symbol + Math.round(d).toLocaleString('en-US');
    return C.currency.symbol + d.toFixed(2);
  }
  function fmtX(x) { return fmtShort(cents(x)); }
  function T(ms) { return S.settings.turbo ? Math.round(ms * C.timing.turboFactor) : ms; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); }

  // wait() resolves early when the player presses Space / taps (skip()).
  // skippable: false = never; 'always' = even inside a feature; default =
  // base game only. Inside a feature (inFeature > 0) a tap no longer rushes
  // the respins and free spins: it only skips cinematics, count-ups and the
  // silence (when allowed), so the bonus always plays at its proper pace.
  function wait(ms, skippable) {
    return new Promise(function (res) {
      var done = false, t;
      function fin() { if (done) return; done = true; clearTimeout(t); skipWaiters = skipWaiters.filter(function (f) { return f !== fin; }); res(); }
      fin.always = skippable === 'always';
      t = setTimeout(fin, ms);
      if (skippable !== false) skipWaiters.push(fin);
    });
  }
  function skip() { skipWaiters.slice().forEach(function (f) { if (!inFeature || f.always) f(); }); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pickLine(cat) {
    var list = C.sullyLines[cat], i;
    do { i = Math.floor(Math.random() * list.length); } while (list.length > 1 && i === lastLine[cat]);
    lastLine[cat] = i;
    return list[i];
  }

  /* ============================================================== layout */
  var stage = $('stage'), reelsEl = $('reels'), board = $('glideBoard');
  function layout() {
    var r = stage.getBoundingClientRect();
    // Room for the phase strip above the machine and the feature HUD below it.
    var hudH = document.querySelector('.hud-top').offsetHeight + (window.innerHeight <= 520 ? 34 : 52);
    var w = Math.min(r.width * 0.94, (r.height - hudH) * 5 / 3);
    stage.style.setProperty('--machine-w', Math.max(240, w) + 'px');
  }
  window.addEventListener('resize', layout);

  /* ============================================================ meters / hud */
  function renderJackpots() {
    $('jackpots').innerHTML = C.jackpotOrder.map(function (k) {
      return '<div class="jp ' + k.toLowerCase() + '" id="jp-' + k + '"><div class="jp-name">' + C.jackpots[k].name + '</div>' +
        '<div class="jp-val" id="jpv-' + k + '"></div><div class="jp-tier">' + C.jackpots[k].label.toUpperCase() + (C.jackpots[k].progressive ? ' · PROGRESSIVE' : '') + '</div></div>';
    }).join('');
  }
  function updateMeters(pulse) {
    C.jackpotOrder.forEach(function (k) {
      $('jpv-' + k).textContent = fmt(cents(E.jackpotValue(S.meters, k)));
      if (pulse === k) { var el = $('jp-' + k); el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); }
    });
  }
  function updateHud() {
    $('creditVal').textContent = fmt(S.credits);
    $('betVal').textContent = fmt(bet());
    $('winVal').textContent = fmt(cents(roundX));
    updateMeters();
    var spinBtn = $('spinBtn');
    spinBtn.classList.toggle('busy', busy && !auto);
    spinBtn.classList.toggle('auto', !!auto);
    spinBtn.innerHTML = auto ? 'STOP<small>' + auto.left + ' left</small>' : (busy ? 'SKIP' : 'SPIN');
    ['betDown', 'betUp', 'maxBet', 'buyBtn', 'autoBtn'].forEach(function (id) { $(id).disabled = busy || !!auto; });
    $('autoBtn').disabled = busy && !auto;
    if (pendingGamble && !busy && !auto) { $('buyBtn').textContent = 'ALTITUDE CHECK'; $('buyBtn').classList.add('gold'); }
    else { $('buyBtn').textContent = 'BUY FEATURE'; $('buyBtn').classList.remove('gold'); }
    $('turboBtn').classList.toggle('on', S.settings.turbo);
    $('muteBtn').textContent = S.settings.muted ? '✕' : '♪';
  }
  function addRoundWin(x) { roundX += x; $('winVal').textContent = fmt(cents(roundX)); }

  function setPhase(p) {
    document.querySelectorAll('#phase span').forEach(function (s) {
      s.classList.toggle('on', s.dataset.p === p);
      s.classList.toggle('alert', s.dataset.p === p && p === 'strike');
    });
  }
  function setAltitude(ft, warn) {
    altitude = ft;
    var el = $('altReadout');
    el.querySelector('span').textContent = Math.round(ft).toLocaleString('en-US');
    el.classList.toggle('warn', !!warn);
  }
  function setRehearsal() { $('rehearsalReadout').querySelector('span').textContent = S.rehearsal; }

  function toast(text, cls, ms) {
    var t = $('toast');
    t.className = 'toast ' + (cls || '');
    t.textContent = text;
    void t.offsetWidth; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, ms || 1800);
  }
  function titleCard(t1, t2, cls) {
    var el = $('titleCard');
    el.className = 'title-card ' + (cls || '');
    el.innerHTML = '<div class="t1">' + esc(t1) + '</div>' + (t2 ? '<div class="t2">' + esc(t2) + '</div>' : '');
    el.hidden = false;
    return function () { el.hidden = true; };
  }
  function banner(main, sub) {
    var b = $('winBanner');
    if (!main) { b.classList.remove('show'); return; }
    b.innerHTML = esc(main) + (sub ? '<small>' + esc(sub) + '</small>' : '');
    b.classList.add('show');
  }
  function sparks(n, feathers) {
    var host = $('celebrate').hidden ? stage : $('celebrate');
    var r = host.getBoundingClientRect();
    for (var i = 0; i < n; i++) {
      var s = document.createElement('div');
      s.className = 'spark' + (feathers ? ' feather' : '');
      s.style.left = (r.width / 2 + rand(-60, 60)) + 'px';
      s.style.top = (r.height * (feathers ? 0.3 : 0.5)) + 'px';
      s.style.setProperty('--dx', rand(-r.width / 2, r.width / 2) + 'px');
      s.style.setProperty('--dy', (feathers ? rand(80, r.height * 0.7) : rand(-r.height / 2, r.height / 2)) + 'px');
      s.style.animationDelay = rand(0, 0.6) + 's';
      host.appendChild(s);
      setTimeout(function (el) { el.remove(); }.bind(null, s), 3200);
    }
  }

  /* ================================================================ reels */
  function cellHTML(cell, h) {
    return '<div class="cell" data-sym="' + cell.sym + '" style="height:' + h + '%">' + ART.symbol(cell.sym, cell, fmtX) + '</div>';
  }
  function setStrip(r, cells) {
    var strip = reelsEl.children[r].querySelector('.strip');
    strip.style.height = (cells.length / 3 * 100) + '%';
    var h = 100 / cells.length;
    strip.innerHTML = cells.map(function (c) { return cellHTML(c, h); }).join('');
    return strip;
  }
  function randomCell(set) {
    var s = E.randomSymbol(Math.random, set);
    var c = { sym: s };
    if (s === 'PLANE') c.value = [1, 2, 3, 5][Math.floor(Math.random() * 4)];
    return c;
  }
  function randomGrid() {
    var g = [];
    for (var r = 0; r < 5; r++) { g.push([]); for (var y = 0; y < 3; y++) g[r].push(randomCell('base')); }
    return g;
  }
  function buildReels() {
    reelsEl.innerHTML = '';
    for (var r = 0; r < 5; r++) {
      var d = document.createElement('div');
      d.className = 'reel';
      d.innerHTML = '<div class="strip"></div>';
      reelsEl.appendChild(d);
    }
    lastGrid = randomGrid().map(function (col) { return col.map(function (c) { return c.sym === 'GOOSE' || c.sym === 'MEDAL' || c.sym === 'SULLY' ? { sym: 'CAP' } : c; }); });
    for (r = 0; r < 5; r++) setStrip(r, lastGrid[r]);
  }
  function cellEl(r, y) { return reelsEl.children[r].querySelector('.strip').children[y]; }
  function clearWins() {
    reelsEl.classList.remove('showing-win');
    reelsEl.querySelectorAll('.cell.win, .cell.goose-hit').forEach(function (c) { c.classList.remove('win', 'goose-hit'); });
    reelsEl.querySelectorAll('.wild-cover').forEach(function (c) { c.remove(); });
    banner(null);
  }

  async function animateReels(res) {
    clearWins();
    SND.spinStart();
    var set = res.free ? 'free' : 'base';
    var prev = lastGrid;
    var dur = T(C.timing.reelSpin), stag = T(C.timing.reelStagger);
    // Anticipation: if 4+ geese are already showing and 6 is still reachable,
    // later reels slow down. Driven by the real result (no fake near misses).
    var geese = res.grid.map(function (col) { return col.filter(function (c) { return c.sym === 'GOOSE'; }).length; });
    var extra = [0, 0, 0, 0, 0], cum = 0, anticipateFrom = -1;
    for (var r = 0; r < 5; r++) {
      cum += geese[r];
      if (anticipateFrom < 0 && r < 4 && cum >= 4 && cum + 3 * (4 - r) >= C.glide.triggerGeese) anticipateFrom = r + 1;
    }
    if (anticipateFrom > 0) for (r = anticipateFrom; r < 5; r++) extra[r] = T(C.timing.anticipationExtra) * (r - anticipateFrom + 1);

    var strips = [], stopAt = [];
    for (r = 0; r < 5; r++) {
      var shown = res.preExpand && res.preExpand[r] ? res.preExpand[r] : res.grid[r];
      var fillers = [];
      var n = 8 + r * 2 + Math.round(extra[r] / 90);
      for (var i = 0; i < n; i++) fillers.push(randomCell(set));
      var cells = shown.concat(fillers, prev[r]);
      var strip = setStrip(r, cells);
      strip.style.transition = 'none';
      strip.style.transform = 'translateY(' + (-(cells.length - 3) / cells.length * 100) + '%)';
      strips.push(strip);
      stopAt.push(dur + r * stag + extra[r]);
    }
    void reelsEl.offsetWidth;
    strips.forEach(function (s, k) {
      s.classList.add('spinning');
      s.style.transition = 'transform ' + stopAt[k] + 'ms cubic-bezier(.25,.1,.3,1.03)';
      s.style.transform = 'translateY(0)';
    });

    var t0 = performance.now(), slammed = false;
    for (r = 0; r < 5; r++) {
      var left = stopAt[r] - (performance.now() - t0);
      if (left > 0 && !slammed) await wait(left);
      if (performance.now() - t0 < stopAt[r] - 30 && !slammed) {
        slammed = true; // player pressed Space: slam-stop all reels
        strips.forEach(function (s) { s.style.transition = 'transform 110ms ease-out'; s.style.transform = 'translateY(0)'; });
        await wait(120, false);
      }
      strips[r].classList.remove('spinning');
      reelsEl.children[r].classList.remove('tension');
      SND.reelStop(r);
      if (geese[r] && !slammed) SND.goose();
      if (anticipateFrom > 0 && r + 1 >= anticipateFrom && r < 4 && !slammed) {
        for (var k = r + 1; k < 5; k++) reelsEl.children[k].classList.add('tension');
        SND.tension();
      }
    }
    for (r = 0; r < 5; r++) { setStrip(r, res.preExpand && res.preExpand[r] ? res.preExpand[r] : res.grid[r]); reelsEl.children[r].classList.remove('tension'); }
    lastGrid = res.grid;
    reelsEl.classList.add('result');

    // Free spins: wilds expand to cover the reel ("My aircraft").
    if (res.expanded && res.expanded.length) {
      for (var e = 0; e < res.expanded.length; e++) {
        var rr = res.expanded[e];
        var cover = document.createElement('div');
        cover.className = 'wild-cover';
        cover.innerHTML = '<span class="w1">MY AIRCRAFT</span><span class="w2">WILD</span><span class="w3">x' + C.freeSpins.wildMultiplierEach + '</span>';
        reelsEl.children[rr].appendChild(cover);
        SND.lock();
        await wait(T(260));
      }
      $('fsMult').textContent = 'x' + res.multiplier;
    }
  }

  /* ============================================================ wins */
  async function presentWins(res) {
    var x = 0;
    if (res.waysX > 0) {
      x += res.waysX;
      var keys = {};
      res.wins.forEach(function (w) { w.positions.forEach(function (p) { keys[p[0] + ',' + p[1]] = 1; }); });
      reelsEl.classList.add('showing-win');
      Object.keys(keys).forEach(function (k) { var p = k.split(','); var el = cellEl(+p[0], +p[1]); if (el) el.classList.add('win'); });
      var best = res.wins.slice().sort(function (a, b) { return b.payX - a.payX; })[0];
      var ways = res.wins.reduce(function (s, w) { return s + w.ways; }, 0);
      banner('WIN ' + fmt(cents(res.waysX)), best.len + ' × ' + C.symbols[best.sym].name.toUpperCase() + ' · ' + ways + (ways === 1 ? ' WAY' : ' WAYS') + (res.multiplier > 1 ? ' · x' + res.multiplier : ''));
      SND.win(res.waysX >= 5);
      addRoundWin(res.waysX);
      await wait(T(C.timing.winShow));
    }
    if (res.collect) x += await captainCollect(res);
    return x;
  }

  // CAPTAIN COLLECT: Sully (Monopoly-Man role) gathers every plane value.
  async function captainCollect(res) {
    clearWins();
    var sullyCells = [];
    res.grid[4].forEach(function (c, y) { if (c.sym === 'SULLY') sullyCells.push(cellEl(4, y)); });
    sullyCells.forEach(function (el) { el.classList.add('win'); });
    reelsEl.classList.add('showing-win');
    var token = await sullyEnter(70, 'collect', true);
    var target = sullyCells[0].getBoundingClientRect(), sr = stage.getBoundingClientRect();
    for (var i = 0; i < res.collect.items.length; i++) {
      var it = res.collect.items[i], el = cellEl(it.pos[0], it.pos[1]);
      el.classList.add('win');
      var rr = el.getBoundingClientRect();
      var chip = document.createElement('div');
      chip.className = 'fly-chip';
      chip.textContent = it.jp ? C.jackpots[it.jp].name : fmtX(it.x);
      chip.style.left = (rr.left - sr.left + rr.width / 2 - 20) + 'px';
      chip.style.top = (rr.top - sr.top + rr.height / 2) + 'px';
      stage.appendChild(chip);
      void chip.offsetWidth;
      chip.style.transform = 'translate(' + (target.left - rr.left) + 'px,' + (target.top - rr.top) + 'px) scale(.7)';
      chip.style.opacity = '.2';
      setTimeout(function (c) { c.remove(); }.bind(null, chip), 800);
      SND.tick();
      if (it.jp) { toast(C.jackpots[it.jp].name + ' JACKPOT ' + fmt(cents(it.x)), '', 2000); updateMeters(it.jp); SND.jackpot(); }
      await wait(T(260));
    }
    banner('CAPTAIN COLLECT ' + fmt(cents(res.collect.totalX)), res.collect.sullys > 1 ? 'x' + res.collect.sullys + ' CAPTAINS' : 'EVERY PLANE ON SCREEN');
    SND.win(true);
    addRoundWin(res.collect.totalX);
    await wait(T(1500));
    sullyExit(token);
    return res.collect.totalX;
  }

  /* ============================================================ SULLY
   * Realistic, dignified, deadpan. Never the butt of the joke. */
  var sullyEl = $('sully');
  function sullyInit() {
    sullyEl.innerHTML = ART.sullyFigure() + '<div class="bubble" id="bubble"></div>';
  }
  function sullyPlace(pct, ms) {
    sullyEl.style.transition = ms ? 'left ' + ms + 'ms linear, transform 0s' : 'none';
    sullyEl.style.left = pct + '%';
    sullyEl.style.transform = 'translateX(-50%)';
  }
  async function sullyWalk(toPct, ms, token) {
    var from = parseFloat(sullyEl.style.left) || -15;
    sullyEl.classList.toggle('flip', toPct < from);
    sullyEl.classList.add('walking');
    void sullyEl.offsetWidth;
    sullyPlace(toPct, ms);
    var steps = setInterval(function () { if (token === sullyToken) SND.step(); }, 450);
    await wait(ms, false);
    clearInterval(steps);
    if (token === sullyToken) sullyEl.classList.remove('walking');
  }
  async function sullySay(line, hold, token) {
    var b = $('bubble');
    b.innerHTML = '<span class="who">CAPT. SULLENBERGER</span><span class="txt"></span>';
    b.classList.add('show');
    var txt = b.querySelector('.txt');
    if (S.settings.voice && window.speechSynthesis && !S.settings.muted) {
      try { var u = new SpeechSynthesisUtterance(line); u.rate = 0.85; u.pitch = 0.8; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
    }
    for (var i = 1; i <= line.length; i++) { if (token !== sullyToken) return; txt.textContent = line.slice(0, i); await wait(34, false); }
    await wait(hold);
    if (token === sullyToken) b.classList.remove('show');
  }
  // Walk on from the left or right edge to `pct`, optional line.
  async function sullyEnter(pct, lineCat, fromRight) {
    var token = ++sullyToken;
    sullyEl.classList.remove('nod', 'facing', 'flip');
    sullyPlace(fromRight ? 115 : -15, 0);
    void sullyEl.offsetWidth;
    await sullyWalk(pct, T(1400), token);
    if (lineCat && token === sullyToken) { sullyEl.classList.add('nod'); await sullySay(pickLine(lineCat), T(1100), token); }
    return token;
  }
  function sullyExit(token, toRight) {
    if (token !== sullyToken) return;
    var to = toRight === false ? -20 : 120;
    sullyWalk(to, 1600, token).then(function () { if (token === sullyToken) sullyEl.classList.remove('flip', 'facing', 'nod'); });
  }
  // Random base-game tease. Non-blocking; any other Sully action cancels it.
  function sullyTease() {
    var token = ++sullyToken;
    sullyEl.classList.remove('nod', 'facing', 'flip');
    sullyPlace(-15, 0);
    void sullyEl.offsetWidth;
    sullyWalk(9, 1200, token).then(function () {
      if (token !== sullyToken) return;
      sullyEl.classList.add('nod');
      return sullySay(pickLine('tease'), 1400, token);
    }).then(function () { if (token === sullyToken) sullyExit(token, false); });
  }

  /* ============================================================ BIRD STRIKE */
  async function birdStrike(res) {
    inFeature++; // released at the end of runGlide()
    clearWins();
    setPhase('strike');
    if (res) res.grid.forEach(function (col, r) { col.forEach(function (c, y) { if (c.sym === 'GOOSE') cellEl(r, y).classList.add('goose-hit'); }); });
    // The flock crosses the windscreen.
    var flock = $('flock');
    for (var i = 0; i < 14; i++) {
      var g = document.createElement('div');
      g.innerHTML = ART.goose(Math.round(rand(40, 90)));
      var el = g.firstChild;
      el.style.top = rand(5, 60) + '%';
      el.style.animationDelay = rand(0, 0.5) + 's';
      flock.appendChild(el);
    }
    setTimeout(function () { flock.innerHTML = ''; }, 2600);
    await wait(900, false);
    // Impact: both engines lose thrust at ~2,800 ft.
    var fl = $('flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
    stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake');
    SND.birdStrike(); SND.masterCaution();
    sparks(26, true);
    stage.classList.add('frozen');
    setAltitude(2800, true);
    var ecam = $('ecam');
    ecam.innerHTML = '<div class="l dim">15:27:11 · ALT 2,800 FT</div><div class="l red">BIRD STRIKE</div><div class="l">ENG 1 FAIL</div><div class="l">ENG 2 FAIL</div><div class="l dim">THRUST: NONE · APU: START</div>';
    ecam.hidden = false;
    await wait(T(C.timing.birdStrike));
    ecam.hidden = true;
    await silence();
    await sullyWalkOn();
  }

  /* THE SILENCE — the Rehearsal beat.
   * Default 'rehearsal' mode holds 23-28 s of real time (config.timing.silence)
   * with only cockpit ambience and the clock. 'compressed' plays ~5 s and
   * runs the same clock faster. Skippable when Settings allow it. */
  var SILENCE_CAPTIONS = ['(cockpit ambience)', '(wind over the airframe)', '…', '(nobody says anything)', '(the silence holds)', '(an instrument ticks)', '(still nothing)', '(a very long beat)', '…'];
  async function silence() {
    var cfg = C.timing.silence;
    var realtime = S.settings.silenceMode === 'rehearsal';
    var total = realtime ? rand(cfg.minMs, cfg.maxMs) : cfg.compressedMs;
    var shownSec = realtime ? total / 1000 : rand(cfg.minMs, cfg.maxMs) / 1000;
    var box = $('silence'), clock = $('silenceClock'), cap = $('silenceCaption');
    $('silenceSkip').hidden = !S.settings.allowSkip;
    stage.classList.add('silent');
    box.hidden = false;
    SND.engine(0.001); SND.ambience(true); if (S.settings.music) SND.silenceTease();
    var t0 = performance.now(), ci = 0;
    cap.textContent = SILENCE_CAPTIONS[0];
    var iv = setInterval(function () {
      var f = Math.min(1, (performance.now() - t0) / total);
      var s = Math.floor(f * shownSec);
      clock.innerHTML = '0:' + (s < 10 ? '0' : '') + s + '<small>SINCE BIRD STRIKE</small>';
      var want = Math.floor((performance.now() - t0) / (realtime ? 3800 : 1400)) % SILENCE_CAPTIONS.length;
      if (want !== ci) { ci = want; cap.textContent = SILENCE_CAPTIONS[ci]; }
    }, 100);
    await wait(total, S.settings.allowSkip ? 'always' : false);
    clearInterval(iv);
    SND.ambience(false);
    box.hidden = true;
    stage.classList.remove('silent');
  }

  // Sully walks across the reels, stops, faces the first officer's seat,
  // and asks. The line starts the Glide.
  async function sullyWalkOn() {
    var token = ++sullyToken;
    sullyEl.classList.remove('nod', 'facing', 'flip');
    sullyPlace(-15, 0);
    void sullyEl.offsetWidth;
    await sullyWalk(40, C.timing.sullyWalk, token); // measured pace: not turbo'd
    sullyEl.classList.add('facing');
    await wait(700, false); // the turn, then a breath
    await sullySay(pickLine('birdStrike'), C.timing.sullyLineHold, token);
    sullyExit(token);
  }

  /* ============================================================ GLIDE */
  function renderGlide(cells, opts) {
    opts = opts || {};
    if (board.children.length !== 15) {
      board.innerHTML = '';
      for (var i = 0; i < 15; i++) { var d = document.createElement('div'); d.className = 'gcell empty'; board.appendChild(d); }
    }
    cells.forEach(function (c, i) {
      var el = board.children[i];
      el.classList.remove('landed', 'bump', 'hudson-src', 'gold-src', 'rolling');
      if (!c) { el.className = 'gcell empty'; el.innerHTML = ''; return; }
      el.className = 'gcell';
      el.innerHTML = ART.symbol(c.type, c, fmtX);
      if (opts.landed && opts.landed.indexOf(i) >= 0) el.classList.add('landed');
      if (opts.bump && !c.jp && c.type !== 'GOLD') { void el.offsetWidth; el.classList.add('bump'); }
    });
  }
  function glideOnBoardX(st) { return E.creditSum(st) + st.winAllX + st.jackpots.reduce(function (s, j) { return s + j.x; }, 0); }
  function updateGlideHud(st) {
    var dots = $('respinDots').children;
    for (var i = 0; i < dots.length; i++) dots[i].classList.toggle('on', i < st.respins);
    $('glideLocked').textContent = E.lockedCount(st);
    var jpLabels = st.cells.filter(function (c) { return c && c.jp; }).length;
    $('glideTotal').textContent = fmt(cents(glideOnBoardX(st))) + (jpLabels ? ' +' + jpLabels + ' JP' : '');
  }

  async function runGlide(st) {
    setPhase('glide');
    stage.classList.remove('frozen');
    stage.classList.add('glide');
    reelsEl.hidden = true; board.hidden = false; $('glideHud').hidden = false;
    var initial = st.cells.map(function (c, i) { return c ? i : -1; }).filter(function (i) { return i >= 0; });
    renderGlide(st.cells, { landed: initial });
    updateGlideHud(st);
    SND.lock();
    var hide = titleCard('GLIDE MODE', 'HOLD & SPIN · FILL THE BOARD FOR THE HERO JACKPOT', 'blue');
    await wait(T(C.timing.featureIntro));
    hide();
    SND.ambience(true, 0.55); // engines out: wind over the airframe under the respins
    var alt = 2800;
    while (!st.done) {
      for (var i = 0; i < 15; i++) if (!st.cells[i]) board.children[i].classList.add('rolling');
      SND.respin();
      await wait(T(C.timing.glideRespin));
      var ev = E.glideStep(st, ctx);
      renderGlide(ev.before, { landed: ev.landed });
      if (ev.landed.length) SND.lock();
      ev.apu.forEach(function (idx) {
        var el = board.children[idx];
        el.insertAdjacentHTML('beforeend', '<div class="apu-ghost">' + ART.symbol('APU') + '</div>');
        el.classList.add('apu-flash');
        setTimeout(function () { el.classList.remove('apu-flash'); var g = el.querySelector('.apu-ghost'); if (g) g.remove(); }, 1100);
      });
      if (ev.apu.length) { SND.apu(); toast('APU ON · RESPINS RESET', 'green', 1400); }
      updateGlideHud(st);
      await wait(T(ev.landed.length || ev.apu.length ? C.timing.glideLandHold : C.timing.glideEmptyHold));
      for (var m = 0; m < ev.mods.length; m++) {
        var mod = ev.mods[m], src = board.children[mod.idx];
        if (mod.kind === 'hudson') {
          src.classList.add('hudson-src');
          SND.hudson();
          toast({ DOUBLE: 'HUDSON RIVER · ALL VALUES x2', UPGRADE: 'HUDSON RIVER · UPGRADE ALL', ADD: 'HUDSON RIVER · ADD & DOUBLE' }[mod.effect], 'blue', 1600);
          await wait(T(1000));
          renderGlide(mod.after, { bump: true });
          board.children[mod.idx].classList.add('hudson-src');
        } else {
          src.classList.add('gold-src');
          SND.gold();
          toast('GOLDEN HUDSON · WIN ALL ' + fmt(cents(mod.x)), '', 2200);
          sparks(30);
          await wait(T(1300));
          toast(C.jackpots[mod.tier].name + ' JACKPOT · ' + fmt(cents(mod.jx)), '', 2200);
          updateMeters(mod.tier); SND.jackpot();
          $('jp-' + mod.tier).classList.add('won');
          setTimeout(function (k) { $('jp-' + k).classList.remove('won'); }.bind(null, mod.tier), 4000);
          renderGlide(mod.after);
        }
        updateGlideHud(st);
        await wait(T(1200));
      }
      alt = Math.max(150, alt * 0.84);
      setAltitude(alt, true);
      updateMeters();
    }
    var fin = E.glideFinish(st, ctx);
    SND.ambience(false);
    updateMeters();
    if (fin.full) await flyaway(fin); else await landing(fin);
    // Back to the reels for the next flight (one more rehearsal).
    board.hidden = true; $('glideHud').hidden = true; reelsEl.hidden = false;
    stage.classList.remove('glide', 'frozen');
    S.rehearsal++; setRehearsal();
    setAltitude(0); setPhase('takeoff');
    SND.engine(0.35);
    addRoundWin(fin.totalX);
    save();
    inFeature = Math.max(0, inFeature - 1);
    return fin.totalX;
  }

  function breakdown(fin) {
    var lines = [['Plane values', fin.creditsX]];
    if (fin.winAllX) lines.push(['Golden Hudson · Win All', fin.winAllX]);
    fin.jackpots.forEach(function (j) { lines.push([C.jackpots[j.tier].name + ' jackpot', j.x]); });
    return lines;
  }

  async function landing(fin) {
    setPhase('hudson');
    SND.chime();
    var hide = titleCard('BRACE FOR IMPACT', '15:30:41 · CABIN ANNOUNCEMENT', 'red');
    await wait(T(1600));
    hide();
    await cinema('landing', T(C.timing.landingCinema));
    await summary('SAFE WATER LANDING', 'ALL 155 ABOARD SAVED · ' + fin.locked + '/15 LOCKED', fin.totalX, breakdown(fin), 'landing');
  }

  async function flyaway(fin) {
    setPhase('hudson');
    var hide = titleCard('FULL BOARD', 'ENGINES SPOOLING UP…');
    SND.engineSpool(1, 3);
    await wait(2000, false);
    hide();
    await cinema('flyaway', C.timing.flyawayCinema);
    $('jp-GRAND').classList.add('won');
    setTimeout(function () { $('jp-GRAND').classList.remove('won'); }, 6000);
    SND.fanfare();
    await summary('HERO JACKPOT', 'ENGINES RESTORED · FLY-AWAY  (this part didn’t happen; everything else did)', fin.totalX, breakdown(fin), 'flyaway');
  }

  /* ============================================================ CINEMA
   * [ART PLACEHOLDER] Canvas stand-ins for the two rendered cinematics:
   *  landing: glide, flare, ditching spray, ferries, passengers on the wings.
   *  flyaway: skim the river, engines relight, climb past the skyline. */
  var cv = $('cinema'), cx = cv.getContext('2d');
  function cinema(kind, ms) {
    var r = stage.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = r.width * dpr; cv.height = r.height * dpr;
    cv.classList.add('on');
    var W = r.width, H = r.height, parts = [], t0 = performance.now(), skipped = false;
    var horizon = H * 0.52, water = H * 0.68;
    var buildings = [], x = W * 0.42;
    while (x < W) { var w = rand(12, 34); buildings.push([x, w, rand(20, H * 0.22) * (x > W * 0.6 && x < W * 0.75 ? 1.5 : 1)]); x += w + 2; }
    var boats = [{ x: W + 60, y: water + 18, s: 1 }, { x: W + 180, y: water + 34, s: 1.2 }, { x: W + 300, y: water + 8, s: 0.9 }];
    return new Promise(function (resolve) {
      var waiter = function () { skipped = true; };
      waiter.always = true;
      skipWaiters.push(waiter);
      function frame(now) {
        var t = Math.min(1, (now - t0) / ms);
        cx.setTransform(dpr, 0, 0, dpr, 0, 0);
        // sky and river (a clear, cold January afternoon)
        var sky = cx.createLinearGradient(0, 0, 0, horizon);
        if (kind === 'flyaway') { sky.addColorStop(0, '#2b4d7d'); sky.addColorStop(1, '#f0b46a'); }
        else { sky.addColorStop(0, '#6d97c2'); sky.addColorStop(1, '#dfe7ee'); }
        cx.fillStyle = sky; cx.fillRect(0, 0, W, horizon);
        cx.fillStyle = '#5d6d63'; cx.beginPath(); cx.moveTo(0, horizon); cx.lineTo(0, horizon - 18); cx.quadraticCurveTo(W * 0.2, horizon - 30, W * 0.38, horizon - 10); cx.lineTo(W * 0.4, horizon); cx.fill();
        buildings.forEach(function (b, i) {
          cx.fillStyle = kind === 'flyaway' ? '#1d2a44' : '#55657a';
          cx.fillRect(b[0], horizon - b[2], b[1], b[2]);
          if (kind === 'flyaway' && t > 0.5) { cx.fillStyle = 'rgba(255,220,140,' + (0.3 + 0.5 * Math.abs(Math.sin(now / 300 + i))) + ')'; for (var wy = horizon - b[2] + 5; wy < horizon - 3; wy += 8) cx.fillRect(b[0] + 3, wy, b[1] - 6, 2); }
        });
        var riv = cx.createLinearGradient(0, horizon, 0, H);
        riv.addColorStop(0, kind === 'flyaway' ? '#c08a4a' : '#7f9db2'); riv.addColorStop(0.3, '#2c5671'); riv.addColorStop(1, '#0c2233');
        cx.fillStyle = riv; cx.fillRect(0, horizon, W, H - horizon);
        cx.strokeStyle = 'rgba(255,255,255,.12)'; cx.lineWidth = 1;
        for (var ly = horizon + 6; ly < H; ly += 10 + (ly - horizon) * 0.08) { cx.beginPath(); var off = (now / 40 + ly * 3) % 60; for (var lx = -60 + off; lx < W; lx += 60) { cx.moveTo(lx, ly); cx.lineTo(lx + 24, ly); } cx.stroke(); }

        var sc = Math.max(1.4, W / 420), px, py, ang, eng = false;
        if (kind === 'landing') {
          if (t < 0.45) { var k = t / 0.45, e = 1 - Math.pow(1 - k, 2); px = W * 0.05 + (W * 0.5 - W * 0.05) * e; py = H * 0.14 + (water - H * 0.14) * k; ang = 0.12 - 0.2 * k; sc *= 0.7 + 0.5 * k; }
          else { var k2 = Math.min(1, (t - 0.45) / 0.15); px = W * 0.5 + W * 0.08 * (1 - Math.pow(1 - k2, 3)); py = water + 4 + Math.sin(now / 500) * 1.5; ang = -0.08 + 0.08 * k2; sc *= 1.2; }
          if (t > 0.45 && t < 0.62) for (var p = 0; p < 6; p++) parts.push({ x: px - rand(10, 50) * sc / 2, y: py + 4, vx: rand(-3, -0.5), vy: rand(-5, -1.5), life: 1, c: '255,255,255' });
          // ferries arrive
          if (t > 0.6) boats.forEach(function (b, i) {
            var target = px + 60 + i * 50 * sc / 2;
            b.x += (target - b.x) * 0.02;
            drawBoat(b.x, b.y, b.s * sc / 2);
          });
          // passengers on the wings
          if (t > 0.62) { var n = Math.min(155, Math.floor((t - 0.62) / 0.3 * 155)); drawPeople(px, py, sc, n); }
        } else {
          if (t < 0.32) { var k3 = t / 0.32; px = W * 0.05 + W * 0.4 * k3; py = H * 0.16 + (water - 12 - H * 0.16) * k3; ang = 0.14 - 0.1 * k3; sc *= 0.8 + 0.4 * k3; }
          else { var k4 = (t - 0.32) / 0.68, e4 = k4 * k4; px = W * 0.45 + W * 0.7 * k4; py = water - 12 - (water + H * 0.2) * e4; ang = -0.08 - 0.32 * Math.min(1, k4 * 2); sc *= 1.2 - 0.5 * k4; eng = true; }
          if (eng) for (var q = 0; q < 3; q++) parts.push({ x: px - 30 * sc * Math.cos(ang) / 2, y: py - 30 * sc * Math.sin(ang) / 2 + 6, vx: rand(-2, -0.5), vy: rand(-0.3, 0.3), life: 1, c: '255,230,200' });
          if (t > 0.55 && Math.random() < 0.12) { var bx = rand(W * 0.2, W * 0.9), by = rand(H * 0.08, H * 0.35); for (var f = 0; f < 24; f++) { var a = f / 24 * Math.PI * 2; parts.push({ x: bx, y: by, vx: Math.cos(a) * rand(1, 3), vy: Math.sin(a) * rand(1, 3), life: 1, c: '255,224,138' }); } }
        }
        // particles
        parts = parts.filter(function (p) { return p.life > 0; });
        parts.forEach(function (p) { p.x += p.vx; p.y += p.vy; p.vy += kind === 'landing' ? 0.15 : 0.02; p.life -= 0.02; cx.fillStyle = 'rgba(' + p.c + ',' + Math.max(0, p.life) + ')'; cx.fillRect(p.x, p.y, 3, 3); });
        ART.drawAirliner(cx, px, py, sc, ang, { engines: eng });
        // captions
        cx.textAlign = 'center';
        cx.font = '900 ' + Math.round(Math.max(18, W / 26)) + 'px ' + getComputedStyle(document.body).fontFamily;
        cx.fillStyle = '#fff'; cx.shadowColor = 'rgba(0,0,0,.7)'; cx.shadowBlur = 8;
        if (kind === 'landing') {
          if (t > 0.45) cx.fillText('15:30:43 · WATER LANDING', W / 2, H * 0.12);
          if (t > 0.62) { cx.fillStyle = t > 0.92 ? '#ffe08a' : '#fff'; cx.fillText(t > 0.92 ? 'ALL 155 SAVED' : 'SAVED ' + Math.min(155, Math.floor((t - 0.62) / 0.3 * 155)) + ' / 155', W / 2, H * 0.22); }
        } else {
          if (t > 0.3) cx.fillText('BOTH ENGINES RESTORED', W / 2, H * 0.12);
          if (t > 0.6) { cx.fillStyle = '#ffe08a'; cx.font = '900 ' + Math.round(W / 12) + 'px ' + getComputedStyle(document.body).fontFamily; cx.fillText('HERO', W / 2, H * 0.3); }
        }
        cx.shadowBlur = 0;
        if (t < 1 && !skipped) requestAnimationFrame(frame);
        else { skipWaiters = skipWaiters.filter(function (f) { return f !== waiter; }); cv.classList.remove('on'); resolve(); }
      }
      requestAnimationFrame(frame);
    });
    function drawBoat(x, y, s) {
      cx.save(); cx.translate(x, y); cx.scale(s, s);
      cx.fillStyle = '#f4f6f8'; cx.beginPath(); cx.moveTo(-26, 0); cx.lineTo(26, 0); cx.lineTo(20, 8); cx.lineTo(-22, 8); cx.fill();
      cx.fillRect(-14, -9, 26, 9); cx.fillStyle = '#2f5d8a'; for (var i = -12; i < 10; i += 6) cx.fillRect(i, -7, 4, 4);
      cx.fillStyle = '#c23b3b'; cx.fillRect(-24, 3, 48, 2);
      cx.restore();
    }
    function drawPeople(px, py, sc, n) {
      cx.fillStyle = '#ffcc1f';
      for (var i = 0; i < Math.min(n, 60); i++) {
        var side = i % 2 ? 1 : -1, j = Math.floor(i / 2);
        cx.fillRect(px - 6 * sc / 2 + side * (j % 15) * 1.6 * sc / 2, py + 6 * sc / 2 + Math.floor(j / 15) * 2, 2, 4);
      }
    }
  }

  /* ============================================================ CELEBRATIONS */
  function tierFor(x) { var t = null; C.winTiers.forEach(function (w) { if (x >= w.min) t = w; }); return t; }
  async function countUp(el, toCents, ms) {
    var t0 = performance.now(), done = false;
    var waiter = function () { done = true; };
    waiter.always = true;
    skipWaiters.push(waiter);
    while (!done) {
      var f = Math.min(1, (performance.now() - t0) / ms);
      el.textContent = fmt(Math.round(toCents * (1 - Math.pow(1 - f, 2))));
      if (f >= 1) break;
      if (Math.random() < 0.3) SND.tick();
      await new Promise(requestAnimationFrame);
    }
    skipWaiters = skipWaiters.filter(function (f) { return f !== waiter; });
    el.textContent = fmt(toCents);
  }
  async function celebrate(x, label, sub, lines, lineCat) {
    var tier = tierFor(x);
    var el = $('celebrate');
    el.innerHTML = '<div class="tier">' + esc(tier && !label ? tier.label : (label || 'WIN')) + '</div>' +
      (tier && label ? '<div class="sub" style="color:var(--gold-2)">' + tier.label + '</div>' : '') +
      '<div class="amt">$0.00</div>' + (sub ? '<div class="sub">' + esc(sub) + '</div>' : '') +
      (lines ? '<table class="kv" style="max-width:420px;margin-top:12px">' + lines.map(function (l) { return '<tr><td>' + esc(l[0]) + '</td><td>' + fmt(cents(l[1])) + '</td></tr>'; }).join('') + '</table>' : '') +
      '<div class="hint">SPACE / TAP TO CONTINUE</div>';
    el.hidden = false;
    var big = tier ? C.winTiers.indexOf(tier) : -1;
    if (big >= 0) { SND.fanfare(); sparks(30 + big * 25); } else SND.win(true);
    var token = null;
    if (lineCat) token = sullyEnter(14, lineCat).then(function (t) { return t; });
    el.onclick = skip;
    await countUp(el.querySelector('.amt'), cents(x), T(1500 + Math.max(0, big) * 1200));
    if (big >= 1) sparks(40);
    await wait(S.settings.turbo || auto ? 900 : 2600, 'always');
    el.hidden = true; el.onclick = null;
    if (token) token.then(function (t) { sullyExit(t, false); });
  }
  function summary(title, sub, x, lines, lineCat) { return celebrate(x, title, sub, lines, lineCat); }

  /* ============================================================ FREE SPINS
   * "Cleared for takeoff": expanding x2 wilds; geese still fly here, so a
   * Bird Strike can interrupt free spins and play the full Glide. */
  async function freeSpins(count, script) {
    inFeature++;
    stage.classList.add('free');
    $('fsHud').hidden = false;
    var left = count, total = 0, played = 0;
    $('fsLeft').textContent = left; $('fsMult').textContent = 'x1'; $('fsWin').textContent = fmt(0);
    SND.fanfare();
    var hide = titleCard('CLEARED FOR TAKEOFF', count + ' FREE SPINS · EXPANDING x2 WILDS');
    await wait(T(C.timing.featureIntro + 400));
    hide();
    while (left > 0 && played < 200) {
      left--; played++;
      $('fsLeft').textContent = left; $('fsMult').textContent = 'x1';
      var r = E.spin(ctx, { free: true, grid: script && script[played - 1] });
      await animateReels(r);
      if (r.expanded.length) await wait(T(300));
      var x = await presentWins(r);
      total += x;
      if (r.freeTrigger) { left += C.freeSpins.retrigger; toast('+' + C.freeSpins.retrigger + ' FREE SPINS', '', 1800); SND.win(true); await wait(T(900)); }
      if (r.glideTrigger) {
        var g = await glideFromSpin(r);
        total += g;
        stage.classList.add('free');
      }
      $('fsWin').textContent = fmt(cents(total));
      $('fsLeft').textContent = left;
      await wait(T(C.timing.freeSpinGap));
    }
    clearWins();
    await summary('FREE SPINS COMPLETE', played + ' SPINS FLOWN', total, null, total >= 15 ? 'bigWin' : null);
    stage.classList.remove('free');
    $('fsHud').hidden = true;
    inFeature = Math.max(0, inFeature - 1);
    return total;
  }

  async function glideFromSpin(res) {
    var st = E.glideFromSpin(res, ctx);
    await birdStrike(res);
    return runGlide(st);
  }

  /* ============================================================ ROUND */
  function canAfford(c) { return S.credits >= c; }
  function blocked() {
    if (session.locked) { limitReached(); return true; }
    if (modalStack.length) return true;
    return false;
  }

  async function spin() {
    if (busy) { skip(); return; }
    if (blocked()) return;
    if (!canAfford(bet())) { stopAuto(); outOfCredits(); return; }
    pendingGamble = 0;
    busy = true; roundX = 0;
    S.credits -= bet();
    session.wagered += bet(); session.spins++;
    E.contribute(S.meters, 1);
    updateHud();
    // Base game: takeoff and climb-out.
    setAltitude(Math.min(2800, altitude + rand(140, 320)));
    setPhase(altitude < 600 ? 'takeoff' : 'climb');
    var res = E.spin(ctx, {});
    var out = await playSpin(res);
    await finishRound(!out.feature && out.baseX > 0 ? cents(out.baseX) : 0, out.feature);
  }

  // Everything that follows a base-game screen. The Test Lab plays its fixed
  // screens through this same path. fsScript: Test Lab free-spin screens.
  async function playSpin(res, fsScript) {
    await animateReels(res);
    var baseX = await presentWins(res);
    var feature = res.glideTrigger || res.freeTrigger;
    if (res.glideTrigger) await glideFromSpin(res);
    if (res.freeTrigger) {
      toast('MIRACLE MEDALLIONS', '', 1400);
      await wait(T(900));
      await freeSpins(C.freeSpins.awarded, fsScript); // adds to roundX as it plays
    }
    // Big base-game wins: Sully nods. Small chance of a tease on a quiet spin.
    if (!feature && tierFor(baseX)) await celebrate(baseX, null, null, null, 'bigWin');
    else if (!feature && baseX === 0 && !auto && !S.settings.turbo && !testing && Math.random() < 1 / 45) sullyTease();
    return { baseX: baseX, feature: feature };
  }

  async function finishRound(gambleable, feature) {
    var win = cents(roundX);
    S.credits += win; session.won += win;
    save();
    busy = false;
    pendingGamble = (S.settings.gamble && gambleable && gambleable === win && win <= C.gamble.maxWinX * bet()) ? win : 0;
    updateHud();
    checkResponsible();
    if (auto) {
      auto.left--;
      var stop = auto.left <= 0 || session.locked || modalStack.length ||
        (S.credits <= auto.startCredits - auto.lossLimit) ||
        (auto.singleWin && win >= auto.singleWin) || (auto.stopOnFeature && feature) || !canAfford(bet());
      if (stop) { stopAuto(); return; }
      updateHud();
      await wait(250, false);
      if (auto) spin();
    }
  }
  function stopAuto() { auto = null; updateHud(); }

  async function buyFeature(b) {
    var price = b.priceX * bet();
    // Close the Buy and Confirm dialogs first: blocked() treats any open
    // dialog as "not now", which used to cancel every purchase.
    closeAllModals();
    if (busy || !canAfford(price)) return;
    if (session.locked) { limitReached(); return; }
    busy = true; roundX = 0; pendingGamble = 0;
    S.credits -= price; session.wagered += price; session.spins++;
    updateHud(); save();
    // Feature wins reach roundX through presentWins() and runGlide().
    if (b.id === 'FREE') await freeSpins(C.freeSpins.awarded);
    else {
      var st = E.glideFromBuy(ctx, b.startPlanes, b.hudsonBoost);
      clearWins();
      await birdStrike(null);
      await runGlide(st);
    }
    await finishRound(0, true);
  }

  /* ============================================================ MODALS */
  function openModal(html, opts) {
    opts = opts || {};
    var wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = '<div class="modal ' + (opts.cls || '') + '" role="dialog" aria-modal="true">' +
      (opts.closable === false ? '' : '<button class="btn round close" data-close aria-label="Close">✕</button>') + html + '</div>';
    $('modalRoot').appendChild(wrap);
    var m = { el: wrap, closable: opts.closable !== false, close: function () { wrap.remove(); modalStack = modalStack.filter(function (x) { return x !== m; }); if (opts.onClose) opts.onClose(); updateHud(); } };
    wrap.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]') || (e.target === wrap && m.closable)) { SND.click(); m.close(); }
    });
    modalStack.push(m);
    return m;
  }
  function closeAllModals() { modalStack.slice().forEach(function (m) { m.close(); }); }

  function paytableHTML() {
    var b = bet();
    var sym = function (k, cell) { return ART.symbol(k, cell || { value: 5 }, fmtX); };
    var pays = E.PAYING.slice().reverse().map(function (k) {
      var p = C.symbols[k].pays;
      return '<div class="pt-item">' + sym(k) + '<div><div class="nm">' + esc(C.symbols[k].name) + '</div><div class="pays"><b>5</b>' + fmt(Math.round(p[2] * b)) + '<br><b>4</b>' + fmt(Math.round(p[1] * b)) + '<br><b>3</b>' + fmt(Math.round(p[0] * b)) + '</div></div></div>';
    }).join('');
    var gl = C.glide, rtp = C.rtp;
    return {
      paytable: '<p>243 ways: matching symbols on adjacent reels from the leftmost reel. Pays shown for your current total bet of <b>' + fmt(b) + '</b>, per way. Ways wins on all combinations are added.</p><div class="pt-grid">' + pays + '</div>' +
        '<div class="feat">' + sym('WILD') + '<div><b>"MY AIRCRAFT" WILD</b><p>Reels 2-5. Substitutes for all paying symbols (not geese, planes, medallions or the Captain). In free spins it expands to cover its reel and adds x' + C.freeSpins.wildMultiplierEach + ' to the spin multiplier.</p></div></div>',
      features: '<div class="feat">' + sym('GOOSE') + '<div><b>BIRD STRIKE</b><p>' + gl.triggerGeese + ' or more geese anywhere trigger the Bird Strike. The engines fail, the cockpit goes quiet, and the Captain walks on to ask for input. Then the Glide begins: every goose becomes a locked plane, and planes already on screen lock too.</p></div></div>' +
        '<div class="feat">' + sym('PLANE', { value: 5 }) + '<div><b>GLIDE (HOLD & SPIN)</b><p>Locked planes keep their values. You get ' + gl.respins + ' respins; anything that lands resets them to ' + gl.respins + '. Fill all 15 positions and the engines restart: <b>HERO jackpot</b> and a fly-away. Otherwise the feature ends with a safe water landing and every value on the board is paid. Planes can carry the CHECKLIST, INPUT RECEIVED, SILENCE BROKEN or MIRACLE jackpots.</p></div></div>' +
        '<div class="feat">' + sym('HUDSON', { value: 0, effect: 'DOUBLE' }) + '<div><b>HUDSON RIVER</b><p>Locks with its own value and applies one effect: <b>x2</b> (doubles every value on the board), <b>UPGRADE</b> (every value climbs a step: ' + C.upgradeLadder.slice(0, 7).join(' → ') + '… x bet), or <b>ADD & DOUBLE</b> (this river takes the sum of every value on the board). Values cap at ' + C.maxCellX + 'x bet per position.</p></div></div>' +
        '<div class="feat">' + sym('GOLD') + '<div><b>GOLDEN HUDSON · WIN ALL</b><p>Pays every credit value on the board immediately (they stay on the board and pay again at the end) and awards a jackpot: SILENCE BROKEN, MIRACLE or, rarely, HERO.</p></div></div>' +
        '<div class="feat">' + sym('APU') + '<div><b>APU START</b><p>Lights up for a moment during the Glide and resets respins to ' + gl.respins + '. Does not lock.</p></div></div>' +
        '<div class="feat">' + sym('SULLY') + '<div><b>CAPTAIN COLLECT</b><p>Reel 5 only. The Captain collects the value of every plane on screen, including plane jackpots.</p></div></div>' +
        '<div class="feat">' + sym('MEDAL') + '<div><b>CLEARED FOR TAKEOFF · FREE SPINS</b><p>A Miracle Medallion on reels 1, 3 and 5 awards ' + C.freeSpins.awarded + ' free spins (retrigger +' + C.freeSpins.retrigger + '). Expanding x' + C.freeSpins.wildMultiplierEach + ' wilds, more geese: a Bird Strike can happen mid-feature.</p></div></div>' +
        '<h3>BUY FEATURE</h3><p>' + C.bonusBuy.map(function (x) { return '<b>' + esc(x.name) + '</b>: ' + x.priceX + 'x bet (' + fmt(x.priceX * b) + '). ' + esc(x.desc); }).join('<br>') + '</p>' +
        '<h3>ALTITUDE CHECK (GAMBLE)</h3><p>Optional after a base-game win: will the next altimeter reading be above or below ' + C.gamble.threshold.toLocaleString() + ' ft? A fair 50/50 to double, up to ' + C.gamble.maxRounds + ' times or ' + C.gamble.maxWinX + 'x bet. Turn it off in Settings.</p>',
      jackpots: '<table class="kv">' + C.jackpotOrder.map(function (k) { var j = C.jackpots[k]; return '<tr><td>' + j.name + ' (' + j.label + ')' + (j.progressive ? ' · progressive, seed ' + j.seed + 'x bet' : ' · fixed') + '</td><td>' + fmt(cents(E.jackpotValue(S.meters, k))) + '</td></tr>'; }).join('') + '</table>' +
        '<p>HERO is won by filling the Glide board (engines restart and the aircraft flies away) or, rarely, by a Golden Hudson. MIRACLE and SILENCE BROKEN come from planes and Golden Hudsons; CHECKLIST and INPUT RECEIVED from planes. Progressive meters grow by a share of every paid spin and each plane that locks adds to HERO. Meters scale with your bet (each bet level has its own meter in effect).</p>',
      story: '<p>The game follows US Airways Flight 1549, 15 January 2009 (times from the NTSB report):</p><ul class="timeline">' +
        '<li><span>15:24:54</span>Cleared for takeoff, LaGuardia runway 4 → <b>base game</b>: takeoff and climb. The altitude readout climbs.</li>' +
        '<li><span>15:27:11</span>Canada geese strike both engines at about 2,800 ft → <b>6+ geese: Bird Strike</b>.</li>' +
        '<li><span>15:27:23</span>"My aircraft." "Your aircraft." → the <b>WILD</b>.</li>' +
        '<li><span>~15:27</span>The Captain starts the APU, keeping power and flight protections → <b>APU</b> resets respins.</li>' +
        '<li><span>~15:28</span>First Officer Jeffrey Skiles runs the dual-engine-failure checklist → <b>CHECKLIST</b> jackpot.</li>' +
        '<li><span>~15:29</span>LaGuardia and Teterboro ruled out; the Hudson chosen → <b>HUDSON RIVER</b> modifiers.</li>' +
        '<li><span>15:30:41</span>"Brace for impact." → the landing cinematic.</li>' +
        '<li><span>15:30:43</span>Water landing, about 208 seconds after the strike → <b>Glide ends</b>.</li>' +
        '<li><span>minutes</span>Ferries and responders reach the aircraft; all 155 aboard survive → <b>155 / 155 SAVED</b>.</li></ul>' +
        '<h3>THE REHEARSAL BEAT</h3><p>A deadpan nod to the cockpit-communication theme in Nathan Fielder’s <i>The Rehearsal</i>: after the bird strike the game holds a long silence, then the Captain walks across the reels and calmly asks for input ("Got any ideas?"). In the real cockpit voice recording that question comes late in the glide (First Officer Skiles answered "Actually not."); the game moves it for timing. The joke is the slot machine and the rehearsal, never the crew. Change the length of the silence in Settings.</p>' +
        '<p>Captain Chesley "Sully" Sullenberger: US Air Force Academy, F-4 Phantom II pilot, glider pilot, safety expert, about 20,000 flight hours. Flight attendants Sheila Dail, Donna Dent and Doreen Welsh led the evacuation. The fly-away is fiction; everything else happened.</p>',
      rules: '<table class="kv">' +
        '<tr><td>Theoretical RTP (simulated, ' + (rtp.spins / 1e6) + 'M spins)</td><td>' + rtp.total + '%</td></tr>' +
        '<tr><td>· base game ways</td><td>' + rtp.base + '%</td></tr><tr><td>· Captain Collect</td><td>' + rtp.collect + '%</td></tr>' +
        '<tr><td>· Glide (incl. jackpots)</td><td>' + rtp.glide + '%</td></tr><tr><td>· Free spins</td><td>' + rtp.free + '%</td></tr>' +
        '<tr><td>· of which jackpots</td><td>' + rtp.jackpots + '%</td></tr>' +
        '<tr><td>Bonus buys RTP</td><td>' + rtp.buys.GLIDE + '% / ' + rtp.buys.ENHANCED + '% / ' + rtp.buys.FREE + '%</td></tr>' +
        '<tr><td>Volatility</td><td>' + C.volatility + '</td></tr><tr><td>Hit frequency</td><td>' + rtp.hitFrequency + '%</td></tr>' +
        '<tr><td>Bird Strike (Glide), average</td><td>1 in ' + rtp.glideEvery + ' spins</td></tr>' +
        '<tr><td>Free spins, average</td><td>1 in ' + rtp.freeEvery + ' spins</td></tr>' +
        '<tr><td>Full board (HERO), average</td><td>1 in ~' + rtp.fullBoardEvery.toLocaleString() + ' spins</td></tr>' +
        '<tr><td>Ways</td><td>243</td></tr></table>' +
        '<p>RTP is a long-run average over millions of spins; any session can be far above or below it. Every result comes from a random number generator; nothing in the game depends on your previous results, and there is no near-miss weighting. Reel tension only appears when the real result already shows 4+ geese. Bets: ' + C.bets.map(fmt).join(', ') + '. <b>Play credits only:</b> they have no cash value and cannot be bought or cashed out.</p>' +
        '<h3>NO SOUND?</h3><p>Tap anywhere in the game once (browsers only allow sound after a tap). Check the ♪ button is not showing ✕ and your device volume is up. On iPhone, turn off Silent mode and open the game in Safari rather than inside another app (the Claude app’s file viewer can block game audio). Settings → SOUND SETUP walks you through a quick test and keeps whichever sound method works.</p>',
      responsible: responsibleHTML()
    };
  }
  function responsibleHTML() {
    var mins = Math.floor((Date.now() - session.start) / 60000);
    return '<p><b>This is a game of chance played with free play credits.</b> Treat it as entertainment. If you play real-money games, decide your budget and time first and stop when you reach either.</p>' +
      '<table class="kv"><tr><td>Session time</td><td>' + mins + ' min</td></tr><tr><td>Spins</td><td>' + session.spins + '</td></tr><tr><td>Wagered</td><td>' + fmt(session.wagered) + '</td></tr><tr><td>Won</td><td>' + fmt(session.won) + '</td></tr><tr><td>Net</td><td>' + fmt(session.won - session.wagered) + '</td></tr>' +
      '<tr><td>Reality check every</td><td>' + S.settings.realityMin + ' min</td></tr><tr><td>Session time limit</td><td>' + (S.settings.sessionLimitMin ? S.settings.sessionLimitMin + ' min' : 'off') + '</td></tr><tr><td>Loss limit</td><td>' + (S.settings.lossLimit ? '$' + S.settings.lossLimit : 'off') + '</td></tr></table>' +
      '<p>Set limits in Settings. Autoplay always needs a loss limit and stops on features by default.</p>' +
      '<p>Never chase losses. Past results do not change the odds of the next spin. If gambling stops being fun, take a break and talk to someone: in the US call or text <b>1-800-GAMBLER</b>; in the UK visit <b>BeGambleAware.org</b>.</p>';
  }
  function openHelp(tab) {
    var h = paytableHTML(), tabs = [['paytable', 'PAYTABLE'], ['features', 'FEATURES'], ['jackpots', 'JACKPOTS'], ['story', 'FLIGHT 1549'], ['rules', 'RULES & RTP'], ['responsible', 'PLAY RESPONSIBLY']];
    var m = openModal('<h2>HUDSON HERO</h2><div class="tabs">' + tabs.map(function (t) { return '<button data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><div id="helpBody"></div>');
    function show(k) { m.el.querySelectorAll('[data-tab]').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === k); }); m.el.querySelector('#helpBody').innerHTML = h[k]; }
    m.el.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { SND.click(); show(b.dataset.tab); }; });
    show(tab || 'paytable');
  }

  function openSettings() {
    var st = S.settings;
    var opt = function (v, cur, label) { return '<option value="' + v + '"' + (String(v) === String(cur) ? ' selected' : '') + '>' + label + '</option>'; };
    var m = openModal('<h2>SETTINGS</h2>' +
      '<div class="row"><label>Volume</label><input type="range" id="sVol" min="0" max="1" step="0.05" value="' + st.volume + '"></div>' +
      '<div class="row"><label>Sound</label><select id="sMute">' + opt(false, st.muted, 'On') + opt(true, st.muted, 'Muted') + '</select><button class="btn gold" id="sTest">SOUND SETUP</button></div>' +
      '<div class="row"><label>Sound mode</label><select id="sMode">' + opt('auto', st.soundMode, 'Auto (recommended)') + opt('media', st.soundMode, 'Phone-compatible') + opt('web', st.soundMode, 'Standard (desktop)') + '</select></div>' +
      '<div class="row"><label>Music & silence tease</label><select id="sMusic">' + opt(true, st.music, 'On') + opt(false, st.music, 'Off') + '</select></div>' +
      '<div class="row"><label>Speak Sully’s lines (browser voice)</label><select id="sVoice">' + opt(false, st.voice, 'Off (subtitles only)') + opt(true, st.voice, 'On') + '</select></div>' +
      '<div class="row"><label>Turbo</label><select id="sTurbo">' + opt(false, st.turbo, 'Off') + opt(true, st.turbo, 'On') + '</select></div>' +
      '<div class="row"><label>The silence (after bird strike)</label><select id="sSilence">' + opt('rehearsal', st.silenceMode, 'Rehearsal: real time, 23-28 s') + opt('compressed', st.silenceMode, 'Compressed: ~5 s') + '</select></div>' +
      '<div class="row"><label>Allow skipping the silence</label><select id="sSkip">' + opt(true, st.allowSkip, 'Yes') + opt(false, st.allowSkip, 'No, hold the beat') + '</select></div>' +
      '<div class="row"><label>Altitude Check gamble</label><select id="sGamble">' + opt(true, st.gamble, 'Offer after wins') + opt(false, st.gamble, 'Off') + '</select></div>' +
      '<h3>PLAY RESPONSIBLY</h3>' +
      '<div class="row"><label>Reality check every</label><select id="sReality">' + [15, 30, 60].map(function (v) { return opt(v, st.realityMin, v + ' min'); }).join('') + '</select></div>' +
      '<div class="row"><label>Session time limit</label><select id="sSession">' + C.responsible.sessionLimitsMin.map(function (v) { return opt(v, st.sessionLimitMin, v ? v + ' min' : 'Off'); }).join('') + '</select></div>' +
      '<div class="row"><label>Session loss limit</label><select id="sLoss">' + C.responsible.lossLimits.map(function (v) { return opt(v, st.lossLimit, v ? '$' + v : 'Off'); }).join('') + '</select></div>' +
      '<h3>TESTING</h3><div class="row"><button class="btn gold" id="sLab">OPEN TEST LAB</button><span class="note" style="margin:0">Play any feature or big win on demand. Free; nothing is paid.</span></div>' +
      '<div class="row"><button class="btn" id="sReset">RESET PLAY CREDITS TO ' + fmt(C.currency.startingCredits) + '</button><button class="btn" id="sResetJp">RESET JACKPOTS</button></div>' +
      '<p class="note">Version ' + C.version + ' · Settings and credits are saved in this browser.</p>',
      { onClose: function () { save(); } });
    var q = function (id) { return m.el.querySelector('#' + id); };
    var bool = function (v) { return v === 'true'; };
    q('sVol').oninput = function () { st.volume = +this.value; SND.setVolume(st.volume); };
    q('sMute').onchange = function () { st.muted = bool(this.value); SND.setMuted(st.muted); updateHud(); };
    q('sTest').onclick = function () { q('sMute').value = 'false'; soundSetup(); };
    q('sMode').onchange = function () { st.soundMode = this.value; SND.setPref(st.soundMode); SND.test(); };
    q('sMusic').onchange = function () { st.music = bool(this.value); SND.setMusic(st.music); };
    q('sVoice').onchange = function () { st.voice = bool(this.value); };
    q('sTurbo').onchange = function () { st.turbo = bool(this.value); updateHud(); };
    q('sSilence').onchange = function () { st.silenceMode = this.value; };
    q('sSkip').onchange = function () { st.allowSkip = bool(this.value); };
    q('sGamble').onchange = function () { st.gamble = bool(this.value); if (!st.gamble) pendingGamble = 0; updateHud(); };
    q('sReality').onchange = function () { st.realityMin = +this.value; session.lastReality = Date.now(); };
    q('sSession').onchange = function () { st.sessionLimitMin = +this.value; };
    q('sLoss').onchange = function () { st.lossLimit = +this.value; };
    q('sReset').onclick = function () { if (busy) return; S.credits = C.currency.startingCredits; pendingGamble = 0; save(); updateHud(); toast('PLAY CREDITS RESET', 'green'); };
    q('sResetJp').onclick = function () { if (busy) return; S.meters = ctx.meters = E.newMeters(); save(); updateMeters(); toast('JACKPOTS RESET', 'green'); };
    q('sLab').onclick = function () { SND.click(); m.close(); openTestLab(); };
  }
  /* ============================================================ TEST LAB
   * TEST ONLY. Plays any feature or big win on demand so each one can be
   * checked separately. Uses fixed screens (base game) or a scripted board
   * (Glide), played through the normal presentation code. Nothing is
   * charged or paid: credits, jackpot meters, the rehearsal counter and the
   * session stats are put back exactly as they were when the test ends. */
  var testIntro = 'short';
  function tgrid(spec) {
    return spec.map(function (col) {
      return col.map(function (s) {
        if (s.charAt(0) === 'P' && s !== 'PLANE') { var v = s.slice(1); return isNaN(+v) ? { sym: 'PLANE', jp: v } : { sym: 'PLANE', value: +v }; }
        return { sym: s };
      });
    });
  }
  var TGRID = {
    big:     [['CAP', 'QRH', 'CAP'], ['CAP', 'ALT', 'FER'], ['WILD', 'QRH', 'VST'], ['CAP', 'WNG', 'ATT'], ['CAP', 'QRH', 'TWR']],
    mega:    [['CAP', 'TWR', 'CAP'], ['CAP', 'QRH', 'CAP'], ['WILD', 'ALT', 'FER'], ['CAP', 'TWR', 'ATT'], ['CAP', 'TWR', 'WNG']],
    miracle: [['CAP', 'CAP', 'TWR'], ['CAP', 'WILD', 'QRH'], ['CAP', 'TWR', 'FER'], ['WILD', 'CAP', 'ATT'], ['CAP', 'TWR', 'CAP']],
    collect: [['P5', 'QRH', 'ATT'], ['WNG', 'P10', 'FER'], ['PMINI', 'ALT', 'QRH'], ['TWR', 'WNG', 'P15'], ['QRH', 'SULLY', 'PMINOR']],
    strike:  [['GOOSE', 'QRH', 'ATT'], ['WNG', 'GOOSE', 'FER'], ['GOOSE', 'ALT', 'P5'], ['TWR', 'GOOSE', 'WNG'], ['GOOSE', 'QRH', 'GOOSE']],
    medals:  [['MEDAL', 'QRH', 'ATT'], ['WNG', 'FER', 'ALT'], ['QRH', 'MEDAL', 'TWR'], ['ATT', 'WNG', 'QRH'], ['VST', 'ALT', 'MEDAL']],
    allWild: [['CAP', 'FER', 'TWR'], ['QRH', 'WILD', 'ALT'], ['WILD', 'ATT', 'WNG'], ['VST', 'QRH', 'WILD'], ['ALT', 'WILD', 'FER']]
  };
  // Glide boards: idx = reel * 3 + row. Six planes to start, like a buy.
  var START = [[0, 2], [4, 5], [6, 1], [8, 3], [10, 8], [14, 4]];
  function tboard(list) {
    var cells = new Array(15).fill(null);
    list.forEach(function (e) { cells[e[0]] = typeof e[1] === 'string' ? { type: 'PLANE', value: 0, jp: e[1] } : { type: 'PLANE', value: e[1], jp: null }; });
    return cells;
  }
  function P(idx, v) { return typeof v === 'string' ? { idx: idx, type: 'PLANE', jp: v } : { idx: idx, type: 'PLANE', value: v }; }
  function HUD(idx, effect, v) { return { idx: idx, type: 'HUDSON', effect: effect, value: v }; }
  function GOLD(idx, tier) { return { idx: idx, type: 'GOLD', tier: tier }; }
  function APU(idx) { return { idx: idx, type: 'APU' }; }

  async function testGlide(cells, script) {
    var st = E.glideFromBuy(ctx, 0, 1);
    st.cells = cells; st.script = script || [];
    clearWins();
    if (testIntro === 'skip') inFeature++; // runGlide() releases it
    else await birdStrike(null);
    await runGlide(st);
  }
  async function testScreen(key, fsScript) { await playSpin(E.spin(ctx, { grid: tgrid(TGRID[key]) }), fsScript); }

  var TESTS = [
    { g: 'BASE GAME', id: 'big', name: 'Big Win', d: '28.8x · five Captains', run: function () { return testScreen('big'); } },
    { g: 'BASE GAME', id: 'mega', name: 'Mega Win', d: '57.6x', run: function () { return testScreen('mega'); } },
    { g: 'BASE GAME', id: 'miracle', name: 'Miracle Win', d: '239x · top celebration', run: function () { return testScreen('miracle'); } },
    { g: 'BASE GAME', id: 'collect', name: 'Captain Collect', d: 'Sully collects 4 planes + Mini + Minor', run: function () { return testScreen('collect'); } },
    { g: 'BASE GAME', id: 'strike', name: 'Bird Strike from a spin', d: '6 geese land, real Glide odds', run: function () { return testScreen('strike'); } },
    { g: 'FREE SPINS', id: 'free', name: 'Free spins trigger', d: '3 medallions, real free-spin odds', run: function () { return testScreen('medals'); } },
    { g: 'FREE SPINS', id: 'allwild', name: 'Full screen of wilds', d: 'First free spin: all 4 wild reels expand, x8', run: function () { return testScreen('medals', [tgrid(TGRID.allWild)]); } },
    { g: 'FREE SPINS', id: 'retrigger', name: 'Retrigger', d: 'First free spin lands 3 medallions: +5 spins', run: function () { return testScreen('medals', [tgrid(TGRID.medals)]); } },
    { g: 'FREE SPINS', id: 'fsstrike', name: 'Bird Strike inside free spins', d: 'First free spin lands 6 geese', run: function () { return testScreen('medals', [tgrid(TGRID.strike)]); } },
    { g: 'GLIDE (HOLD & SPIN)', id: 'glide', name: 'Glide, real odds', d: '6 planes, then normal play', run: function () { var st = E.glideFromBuy(ctx, 6, 1); clearWins(); return (testIntro === 'skip' ? (inFeature++, Promise.resolve()) : birdStrike(null)).then(function () { return runGlide(st); }); } },
    { g: 'GLIDE (HOLD & SPIN)', id: 'land', name: 'Water landing', d: 'Nothing lands: straight to the Hudson, 155 saved', run: function () { return testGlide(tboard(START), []); } },
    { g: 'GLIDE (HOLD & SPIN)', id: 'double', name: 'Hudson River: x2', d: 'Doubles every value on the board', run: function () { return testGlide(tboard(START), [[P(2, 10)], [HUD(7, 'DOUBLE', 5)], [P(12, 3)]]); } },
    { g: 'GLIDE (HOLD & SPIN)', id: 'upgrade', name: 'Hudson River: Upgrade All', d: 'Every value climbs one rung', run: function () { return testGlide(tboard(START), [[P(2, 10)], [HUD(7, 'UPGRADE', 5)], [P(12, 3)]]); } },
    { g: 'GLIDE (HOLD & SPIN)', id: 'add', name: 'Hudson River: Add & Double', d: 'The river holds the whole board again', run: function () { return testGlide(tboard(START), [[P(2, 10)], [HUD(7, 'ADD', 5)], [P(12, 3)]]); } },
    { g: 'GLIDE (HOLD & SPIN)', id: 'apu', name: 'APU: respins reset', d: 'Down to the last respin, then the APU', run: function () { return testGlide(tboard(START), [[], [], [APU(5)], [P(11, 4)]]); } },
    { g: 'GLIDE (HOLD & SPIN)', id: 'jps', name: 'Jackpot planes', d: 'Mini, Minor, Maxi and Major planes pay at landing', run: function () { return testGlide(tboard(START.slice(0, 4).concat([[1, 'MINI'], [7, 'MINOR'], [9, 'MAXI']])), [[P(13, 'MAJOR')]]); } },
    { g: 'JACKPOTS', id: 'goldMaxi', name: 'Golden Hudson: Silence Broken', d: 'Win All + Maxi jackpot', run: function () { return testGlide(tboard(START), [[P(3, 5)], [GOLD(9, 'MAXI')]]); } },
    { g: 'JACKPOTS', id: 'goldMajor', name: 'Golden Hudson: Miracle', d: 'Win All + Major jackpot', run: function () { return testGlide(tboard(START), [[P(3, 5)], [GOLD(9, 'MAJOR')]]); } },
    { g: 'JACKPOTS', id: 'goldGrand', name: 'Golden Hudson: Hero', d: 'Win All + Grand jackpot', run: function () { return testGlide(tboard(START), [[P(3, 5)], [GOLD(9, 'GRAND')]]); } },
    { g: 'JACKPOTS', id: 'full', name: 'Full board: fly-away', d: 'All 15 locked: HERO jackpot cinematic', run: function () { return testGlide(tboard(START), [[P(1, 3), P(2, 5)], [P(3, 2)], [P(5, 10), P(7, 4)], [P(9, 1)], [P(11, 8), P(12, 2)], [P(13, 15)]]); } },
    { g: 'JACKPOTS', id: 'everything', name: 'Everything at once', d: 'Jackpot planes, all 3 Hudson Rivers, APU, Golden Hudson, full board',
      run: function () {
        return testGlide(tboard(START), [
          [P(1, 10), P(2, 'MINI')], [HUD(3, 'DOUBLE', 5)], [], [], [APU(5)],
          [HUD(7, 'UPGRADE', 8)], [GOLD(9, 'MAJOR')], [HUD(11, 'ADD', 10)], [P(12, 25), P(13, 'MAXI'), P(5, 15)]
        ]);
      } }
  ];

  function openTestLab() {
    if (busy) { toast('FINISH THE CURRENT SPIN FIRST', '', 1600); return; }
    var groups = [];
    TESTS.forEach(function (t) { if (groups.indexOf(t.g) < 0) groups.push(t.g); });
    var opt = function (v, label) { return '<option value="' + v + '"' + (v === testIntro ? ' selected' : '') + '>' + label + '</option>'; };
    var m = openModal('<h2>TEST LAB</h2><p class="note"><b>Test only.</b> Each button plays one outcome on demand at your current bet (' + fmt(bet()) + '). ' +
      'Nothing is charged or paid: credits, jackpots and stats are restored when the test ends.</p>' +
      '<div class="row"><label>Bird strike intro</label><select id="tIntro">' + opt('short', 'Short silence (~5 s)') + opt('full', 'Full Rehearsal silence (23-28 s)') + opt('skip', 'Skip: straight to the board') + '</select></div>' +
      groups.map(function (g) {
        return '<h3>' + g + '</h3><div class="lab-grid">' + TESTS.filter(function (t) { return t.g === g; }).map(function (t) {
          return '<button class="lab-btn" data-test="' + t.id + '"><b>' + esc(t.name) + '</b><span>' + esc(t.d) + '</span></button>';
        }).join('') + '</div>';
      }).join(''), { cls: 'lab' });
    m.el.querySelector('#tIntro').onchange = function () { testIntro = this.value; };
    m.el.querySelectorAll('[data-test]').forEach(function (b) { b.onclick = function () { SND.click(); testRun(b.dataset.test); }; });
  }

  async function testRun(id) {
    var t = TESTS.filter(function (x) { return x.id === id; })[0];
    if (!t || busy) return;
    closeAllModals();
    stopAuto();
    var keep = {
      credits: S.credits, meters: JSON.parse(JSON.stringify(S.meters)), rehearsal: S.rehearsal,
      silence: S.settings.silenceMode, session: JSON.parse(JSON.stringify(session))
    };
    busy = true; testing = true; roundX = 0; pendingGamble = 0;
    S.settings.silenceMode = testIntro === 'full' ? 'rehearsal' : 'compressed';
    stage.classList.add('testing'); $('testBadge').hidden = false;
    updateHud();
    var failed = null;
    try { await t.run(); } catch (e) { failed = e; if (window.console) console.error(e); }
    var shown = roundX;
    S.settings.silenceMode = keep.silence;
    S.credits = keep.credits;
    Object.keys(keep.meters).forEach(function (k) { S.meters[k] = keep.meters[k]; });
    S.rehearsal = keep.rehearsal; setRehearsal();
    Object.keys(keep.session).forEach(function (k) { session[k] = keep.session[k]; });
    inFeature = 0; testing = false; busy = false; roundX = 0;
    stage.classList.remove('testing'); $('testBadge').hidden = true;
    updateMeters(); updateHud(); save();
    toast(failed ? 'TEST STOPPED · ' + failed.message : 'TEST COMPLETE · ' + fmt(cents(shown)) + ' SHOWN · NOT PAID', 'green', 2800);
  }

  /* SOUND SETUP: plays the jingle through each playback method in turn and
   * keeps whichever one the player actually hears. Each PLAY is a direct tap,
   * which is what iPhone in-app viewers need before they allow audio. */
  function soundSetup() {
    var st = S.settings;
    if (st.muted) { st.muted = false; SND.setMuted(false); updateHud(); }
    if (st.volume < 0.3) { st.volume = 0.8; SND.setVolume(0.8); }
    var ios = SND.info().ios;
    var steps = ios ? [['media', 'Phone-compatible'], ['web', 'Standard']] : [['web', 'Standard'], ['media', 'Phone-compatible']];
    var k = 0;
    var m = openModal('<h2>SOUND SETUP</h2><div id="ssBody"></div>', { cls: 'sm', onClose: save });
    var body = m.el.querySelector('#ssBody');
    function show() {
      if (k < steps.length) {
        body.innerHTML = '<p><b>Test ' + (k + 1) + ' of ' + steps.length + '</b> (' + steps[k][1] + ' sound). Turn the volume up, then tap PLAY. You should hear a short four-note jingle.</p>' +
          '<div class="actions" style="justify-content:center"><button class="btn gold" id="ssPlay" style="min-width:160px">▶ PLAY</button></div>' +
          '<p style="text-align:center;margin-top:14px">Did you hear it?</p>' +
          '<div class="actions"><button class="btn" id="ssNo">NO, NOTHING</button><button class="btn gold" id="ssYes">YES, I HEARD IT</button></div>';
        body.querySelector('#ssPlay').onclick = function () { SND.tryMode(steps[k][0]); };
        body.querySelector('#ssYes').onclick = function () {
          st.soundMode = steps[k][0]; st.soundSetupDone = true;
          SND.useMode(steps[k][0]); save();
          SND.win(true);
          body.innerHTML = '<p><b>Sound is working.</b> The game will keep using ' + steps[k][1].toLowerCase() + ' sound (you can change it in Settings → Sound mode).</p>' +
            '<div class="actions"><button class="btn gold" data-close>DONE</button></div>';
        };
        body.querySelector('#ssNo').onclick = function () { k++; show(); if (k < steps.length) SND.tryMode(steps[k][0]); };
      } else {
        var i = SND.info();
        body.innerHTML = '<p><b>Your device is blocking sound in this window.</b> The game is making sound, but it is not reaching the speaker. On iPhone, try these in order:</p>' +
          '<ol style="padding-left:20px;margin:6px 0">' +
          '<li><b>Turn off Silent mode.</b> Flip the switch on the side of the phone so no orange shows (iPhone 15 and later: Control Center → tap the bell). Inside other apps, iPhone mutes web sound in Silent mode.</li>' +
          '<li><b>Open the game in Safari, not inside the Claude app.</b> The Claude app’s file viewer can block game audio. Use the Safari link you were given, or copy it and paste it into Safari’s address bar.</li>' +
          '<li>Check Bluetooth: sound may be going to headphones or a speaker.</li></ol>' +
          '<div class="actions"><button class="btn" id="ssAgain">TRY AGAIN</button><button class="btn gold" data-close>OK</button></div>' +
          '<h3>DETAILS</h3><table class="kv"><tr><td>Mode</td><td>' + esc(i.mode) + ' (' + esc(i.pref) + ')</td></tr>' +
          '<tr><td>Web Audio</td><td>' + esc(i.webAudio) + '</td></tr><tr><td>Sounds ready</td><td>' + esc(i.sounds) + '</td></tr>' +
          '<tr><td>Audio players</td><td>' + esc(i.players) + '</td></tr><tr><td>iPhone/iPad</td><td>' + (i.ios ? 'yes' : 'no') + '</td></tr>' +
          '<tr><td>Inside another app/page</td><td>' + (i.embedded ? 'yes' : 'no') + '</td></tr><tr><td>Audio session</td><td>' + esc(i.session) + '</td></tr>' +
          '<tr><td>Errors</td><td>' + (i.errors.length ? esc(i.errors.join('; ')) : 'none') + '</td></tr></table>';
        body.querySelector('#ssAgain').onclick = function () { k = 0; show(); SND.tryMode(steps[0][0]); };
      }
    }
    show();
    SND.tryMode(steps[0][0]); // the tap that opened this dialog plays test 1
  }

  function openAutoplay() {
    if (busy) return;
    var sel = { count: C.responsible.autoplayCounts[1], loss: C.responsible.autoplayLossLimitsX[1], single: 0, feature: true };
    var row = function (key, list, label) { return '<div class="row"><label>' + label + '</label><div class="choice-row" data-k="' + key + '">' + list.map(function (v) { return '<button class="btn" data-v="' + v[0] + '">' + v[1] + '</button>'; }).join('') + '</div></div>'; };
    var m = openModal('<h2>AUTOPLAY</h2><p class="note">Autoplay always stops at your loss limit, on any feature (unless you change it), when a time or loss limit is reached, or when you press STOP / Space.</p>' +
      row('count', C.responsible.autoplayCounts.map(function (v) { return [v, v + ' spins']; }), 'Number of spins') +
      row('loss', C.responsible.autoplayLossLimitsX.map(function (v) { return [v, fmt(v * bet())]; }), 'Stop if credit falls by') +
      row('single', [[0, 'Off'], [25, fmt(25 * bet())], [100, fmt(100 * bet())]], 'Stop on a single win of') +
      row('feature', [['true', 'Yes'], ['false', 'No']], 'Stop when a feature starts') +
      '<div class="actions"><button class="btn" data-close>CANCEL</button><button class="btn gold" id="aGo">START AUTOPLAY</button></div>', { cls: 'sm' });
    function paint() { m.el.querySelectorAll('.choice-row').forEach(function (r) { var k = r.dataset.k; r.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', String(sel[k]) === b.dataset.v); }); }); }
    m.el.querySelectorAll('.choice-row button').forEach(function (b) { b.onclick = function () { var k = b.parentNode.dataset.k; sel[k] = k === 'feature' ? b.dataset.v === 'true' : +b.dataset.v; SND.click(); paint(); }; });
    paint();
    m.el.querySelector('#aGo').onclick = function () {
      m.close();
      auto = { left: sel.count, lossLimit: sel.loss * bet(), startCredits: S.credits, singleWin: sel.single * bet(), stopOnFeature: sel.feature };
      updateHud();
      spin();
    };
  }

  function openBuy() {
    if (busy) return;
    var m = openModal('<h2>BUY FEATURE</h2><p class="note">Costs are multiples of your current total bet (' + fmt(bet()) + '). Bonus buys are optional, with an RTP close to normal play (shown for each). Buying does not change the odds inside the feature.</p><div class="buy-list">' +
      C.bonusBuy.map(function (b, i) {
        var icon = b.id === 'FREE' ? 'MEDAL' : (b.id === 'ENHANCED' ? 'HUDSON' : 'GOOSE');
        var price = b.priceX * bet();
        return '<div class="buy-item">' + ART.symbol(icon, { value: 0 }, fmtX) + '<div class="info"><b>' + esc(b.name).toUpperCase() + '</b><span>' + esc(b.desc) + ' RTP ' + C.rtp.buys[b.id] + '%.</span></div><button class="btn gold" data-buy="' + i + '"' + (canAfford(price) ? '' : ' disabled') + '>' + fmt(price) + '</button></div>';
      }).join('') + '</div>', { cls: '' });
    m.el.querySelectorAll('[data-buy]').forEach(function (btn) {
      btn.onclick = function () {
        var b = C.bonusBuy[+btn.dataset.buy];
        var c = openModal('<h2>CONFIRM</h2><p>Buy <b>' + esc(b.name) + '</b> for <b>' + fmt(b.priceX * bet()) + '</b>?</p><div class="actions"><button class="btn" data-close>CANCEL</button><button class="btn gold" id="bOk">BUY</button></div>', { cls: 'sm' });
        c.el.querySelector('#bOk').onclick = function () { SND.click(); buyFeature(b); };
      };
    });
  }

  /* ALTITUDE CHECK: optional 50/50 double-up after a base-game win. */
  function openGamble() {
    if (!pendingGamble || busy) return;
    var pot = pendingGamble, rounds = 0;
    S.credits -= pot; pendingGamble = 0; updateHud();
    var m = openModal('<h2>ALTITUDE CHECK</h2><p>Will the next altimeter reading be <b>above</b> or <b>below ' + C.gamble.threshold.toLocaleString() + ' ft</b>? Correct doubles your win. 50/50.</p>' +
      '<div class="gamble-alt" id="gAlt">- - - -</div><table class="kv"><tr><td>At stake</td><td id="gPot">' + fmt(pot) + '</td></tr><tr><td>Win if correct</td><td id="gNext">' + fmt(pot * 2) + '</td></tr></table>' +
      '<div class="actions"><button class="btn" id="gCollect">COLLECT</button><button class="btn gold" id="gBelow">BELOW</button><button class="btn gold" id="gAbove">ABOVE</button></div>', { cls: 'sm', closable: false });
    var q = function (id) { return m.el.querySelector('#' + id); };
    function finish() { S.credits += pot; session.won += pot; save(); m.close(); updateHud(); }
    async function guess(above) {
      q('gAbove').disabled = q('gBelow').disabled = q('gCollect').disabled = true;
      var r = E.altitudeCheck(ctx.rng), alt = q('gAlt');
      alt.classList.remove('lose');
      for (var i = 0; i < 12; i++) { alt.textContent = Math.floor(Math.random() * 6000).toLocaleString() + ' FT'; SND.tick(); await wait(60, false); }
      alt.textContent = r.feet.toLocaleString() + ' FT';
      // The stake is held outside credits during the gamble; a loss returns it as "won" 0.
      if (r.above === above) {
        pot *= 2; rounds++; SND.win(false);
        q('gPot').textContent = fmt(pot); q('gNext').textContent = fmt(pot * 2);
        if (rounds >= C.gamble.maxRounds || pot * 2 > C.gamble.maxWinX * bet()) { toast('ALTITUDE CHECK LIMIT · COLLECTED', 'green'); await wait(900, false); finish(); return; }
        q('gAbove').disabled = q('gBelow').disabled = q('gCollect').disabled = false;
      } else {
        alt.classList.add('lose'); SND.lose();
        pot = 0;
        q('gPot').textContent = fmt(0);
        await wait(1300, false); finish();
      }
    }
    // The original win was already counted as won; take it back while at stake.
    session.won -= pot;
    q('gAbove').onclick = function () { guess(true); };
    q('gBelow').onclick = function () { guess(false); };
    q('gCollect').onclick = function () { SND.click(); finish(); };
  }

  function outOfCredits() {
    var m = openModal('<h2>OUT OF PLAY CREDITS</h2><p>You don’t have enough play credits for this bet. Lower your bet, or reset your free play credits. Play credits have no cash value.</p><div class="actions"><button class="btn" data-close>OK</button><button class="btn gold" id="oReset">RESET TO ' + fmt(C.currency.startingCredits) + '</button></div>', { cls: 'sm' });
    m.el.querySelector('#oReset').onclick = function () { S.credits = C.currency.startingCredits; save(); m.close(); updateHud(); };
  }

  /* ============================================================ RESPONSIBLE PLAY */
  function sessionNet() { return session.won - session.wagered; }
  function tickSession() {
    var s = Math.floor((Date.now() - session.start) / 1000);
    $('sessTime').textContent = Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    $('sessNet').textContent = (sessionNet() < 0 ? '−' : '') + fmt(Math.abs(sessionNet()));
    if (Date.now() - session.lastReality >= S.settings.realityMin * 60000) session.realityDue = true;
    if (!busy) checkResponsible();
  }
  function checkResponsible() {
    if (session.locked || busy) return;
    var mins = (Date.now() - session.start) / 60000;
    if ((S.settings.sessionLimitMin && mins >= S.settings.sessionLimitMin) || (S.settings.lossLimit && -sessionNet() >= S.settings.lossLimit * 100)) {
      session.locked = true; stopAuto(); limitReached(); return;
    }
    if (session.realityDue && !modalStack.length) {
      session.realityDue = false; session.lastReality = Date.now(); stopAuto();
      var m = openModal('<h2>REALITY CHECK</h2><p>You have been playing for <b>' + Math.round(mins) + ' minutes</b>.</p><table class="kv"><tr><td>Spins</td><td>' + session.spins + '</td></tr><tr><td>Wagered</td><td>' + fmt(session.wagered) + '</td></tr><tr><td>Won</td><td>' + fmt(session.won) + '</td></tr><tr><td>Net</td><td>' + fmt(sessionNet()) + '</td></tr></table><p class="note">Play credits only. Taking a break is always a good call.</p><div class="actions"><button class="btn" id="rBreak">TAKE A BREAK</button><button class="btn gold" data-close>CONTINUE PLAYING</button></div>', { cls: 'sm', closable: false });
      m.el.querySelector('#rBreak').onclick = function () { m.close(); takeBreak(); };
    }
  }
  function takeBreak() {
    session.locked = true;
    var until = Date.now() + 5 * 60000;
    var m = openModal('<h2>ON A BREAK</h2><p>Play is paused for 5 minutes. Stretch, hydrate, look at an actual river.</p><p class="gamble-alt" id="brk">5:00</p>', { cls: 'sm', closable: false });
    var iv = setInterval(function () {
      var s = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      var el = m.el.querySelector('#brk'); if (el) el.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      if (s <= 0) { clearInterval(iv); session.locked = false; m.close(); }
    }, 500);
  }
  function limitReached() {
    if (modalStack.some(function (m) { return m.el.querySelector('#lNew'); })) return;
    var m = openModal('<h2>LIMIT REACHED</h2><p>You reached the session limit you set. Play is paused.</p>' + responsibleHTML() +
      '<div class="actions"><button class="btn" id="lNew" disabled>START A NEW SESSION (1:00)</button></div>', { closable: false });
    var btn = m.el.querySelector('#lNew'), left = 60;
    var iv = setInterval(function () { left--; btn.textContent = 'START A NEW SESSION (' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') + ')'; if (left <= 0) { clearInterval(iv); btn.disabled = false; btn.textContent = 'START A NEW SESSION'; } }, 1000);
    btn.onclick = function () { session = { start: Date.now(), spins: 0, wagered: 0, won: 0, lastReality: Date.now(), realityDue: false, locked: false }; m.close(); };
  }

  /* ============================================================ INPUT */
  function bind() {
    $('spinBtn').onclick = function () { SND.resume(); if (auto) { stopAuto(); return; } spin(); };
    $('betDown').onclick = function () { if (busy) return; S.betIndex = Math.max(0, S.betIndex - 1); pendingGamble = 0; SND.click(); save(); renderAfterBet(); };
    $('betUp').onclick = function () { if (busy) return; S.betIndex = Math.min(C.bets.length - 1, S.betIndex + 1); pendingGamble = 0; SND.click(); save(); renderAfterBet(); };
    $('maxBet').onclick = function () { if (busy) return; S.betIndex = C.bets.length - 1; pendingGamble = 0; SND.click(); save(); renderAfterBet(); };
    $('autoBtn').onclick = function () { SND.click(); if (auto) stopAuto(); else openAutoplay(); };
    $('buyBtn').onclick = function () { SND.click(); if (pendingGamble) openGamble(); else openBuy(); };
    $('turboBtn').onclick = function () { S.settings.turbo = !S.settings.turbo; SND.click(); save(); updateHud(); };
    $('infoBtn').onclick = function () { SND.click(); openHelp(); };
    $('setBtn').onclick = function () { SND.click(); openSettings(); };
    $('rgBtn').onclick = function () { SND.click(); openHelp('responsible'); };
    $('muteBtn').onclick = function () { S.settings.muted = !S.settings.muted; SND.setMuted(S.settings.muted); save(); updateHud(); };
    $('silenceSkip').onclick = function () { skip(); };
    // Every tap or key press retries the audio unlock (mobile browsers).
    ['pointerdown', 'touchend', 'click', 'keydown'].forEach(function (ev) {
      document.addEventListener(ev, function () { SND.resume(); }, { capture: true, passive: true });
    });
    stage.addEventListener('click', function (e) { if (busy && !e.target.closest('button')) skip(); });
    document.addEventListener('keydown', function (e) {
      if (!$('loading').hidden) return;
      if (e.code === 'Escape') { var top = modalStack[modalStack.length - 1]; if (top && top.closable) top.close(); return; }
      if (modalStack.length) return;
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); SND.resume(); if (auto) { stopAuto(); return; } spin(); }
      else if (e.key === 'm' || e.key === 'M') $('muteBtn').click();
      else if (e.key === 'i' || e.key === 'I') openHelp();
    });
  }
  function renderAfterBet() {
    // Re-render plane values on screen for the new bet.
    if (lastGrid) for (var r = 0; r < 5; r++) setStrip(r, lastGrid[r]);
    updateHud();
  }

  /* ============================================================ BOOT */
  var FACTS = [
    'On 15 January 2009, US Airways Flight 1549 struck a flock of Canada geese about two minutes after takeoff from LaGuardia, losing thrust in both engines.',
    'Captain Chesley “Sully” Sullenberger and First Officer Jeffrey Skiles glided the Airbus A320 onto the Hudson River about 208 seconds after the bird strike.',
    'All 155 people aboard, 150 passengers and 5 crew, survived. Ferries and rescue boats reached the aircraft within minutes.',
    'Sullenberger graduated from the US Air Force Academy, flew F-4 Phantom IIs, was a glider pilot and had about 20,000 flight hours.',
    'Within seconds of the strike the Captain started the APU, keeping electrical power and flight protections available.',
    'Flight attendants Sheila Dail, Donna Dent and Doreen Welsh evacuated the cabin onto the wings and slide-rafts.',
    'This game rehearses that afternoon. Repeatedly. On a slot machine.'
  ];
  function boot() {
    document.body.insertAdjacentHTML('afterbegin', ART.DEFS);
    $('loadPortrait').innerHTML = ART.portrait();
    $('bgSkyline').innerHTML = ART.skylineSvg();
    renderJackpots(); buildReels(); sullyInit(); bind(); layout();
    setRehearsal(); setAltitude(0); setPhase('takeoff');
    $('rtpVal').textContent = C.rtp.total + '%';
    SND.setVolume(S.settings.volume); SND.setMuted(S.settings.muted); SND.setMusic(S.settings.music); SND.setPref(S.settings.soundMode);
    updateHud();
    var fi = 0, fact = $('loadFact');
    fact.textContent = FACTS[0];
    var fiv = setInterval(function () { fi = (fi + 1) % FACTS.length; fact.textContent = FACTS[fi]; }, 4200);
    var p = 0, bar = $('loadBar');
    var piv = setInterval(function () {
      p = Math.min(100, p + rand(8, 22)); bar.style.width = p + '%';
      if (p >= 100) { clearInterval(piv); var b = $('boardBtn'); b.disabled = false; b.textContent = 'BOARD FLIGHT 1549'; }
    }, 180);
    $('boardBtn').onclick = function () {
      clearInterval(fiv);
      SND.resume(); SND.setVolume(S.settings.volume); SND.setMuted(S.settings.muted); SND.setMusic(S.settings.music);
      SND.engine(0.35);
      $('loading').hidden = true;
      layout();
      session.start = Date.now(); session.lastReality = Date.now();
      setInterval(tickSession, 1000);
      // iPhone/iPad: point first-time players at the sound test.
      if (SND.info().ios && !S.settings.soundSetupDone) setTimeout(function () { if (!busy) toast('NO SOUND? ⚙ SETTINGS → SOUND SETUP', 'blue', 5000); }, 900);
    };
    window.HH = { state: S, session: session, testRun: testRun, TESTS: TESTS, setTestIntro: function (v) { testIntro = v; } };
  }
  boot();
})();
