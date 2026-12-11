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
 *                               23-second clock; every second is a roll for a
 *                               (rare) silence pay (config.silencePays).
 *   sullyWalkOn()               Sully walks across the reels, stops, faces the
 *                               first officer's seat / the player: "Got any ideas?"
 *                               That line starts the Glide.
 *   runGlide()                  Hold & Spin: powerless glide, altitude falling.
 *                               Planes lock, Hudson Rivers modify, MAYDAY resets.
 *   landing() / flyaway()       Water landing, ferries, 155/155 saved;
 *                               or full board: engines restart, fly-away, HERO.
 *   silence meter               Progressive "seconds of silence" meter per
 *                               denomination and bet: paid spins fill it, at
 *                               0:23 it awards free games (meterFreeGames()).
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
    var d = { credits: C.currency.startingCredits, denomIndex: C.defaultDenomIndex, betIndex: C.defaultBetIndex, meters: E.newMeters(), silence: {}, flocks: {}, rehearsal: 1, settings: Object.assign({}, DEFAULT_SETTINGS) };
    try {
      var raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (raw) {
        d.credits = typeof raw.credits === 'number' ? raw.credits : d.credits;
        d.betIndex = Math.min(C.creditBets.length - 1, Math.max(0, raw.betIndex | 0));
        d.denomIndex = Math.min(C.denoms.length - 1, Math.max(0, raw.denomIndex == null ? C.defaultDenomIndex : raw.denomIndex | 0));
        if (raw.silence && typeof raw.silence === 'object') Object.keys(raw.silence).forEach(function (k) { var v = +raw.silence[k]; if (v > 0 && v < C.silenceMeter.target) d.silence[k] = v; });
        if (raw.flocks && typeof raw.flocks === 'object') Object.keys(raw.flocks).forEach(function (k) {
          var j = E.newFlocks(), src = raw.flocks[k] || {};
          C.flock.order.forEach(function (c) { var v = src[c] | 0; if (v > 0 && v < C.flock.colors[c].size) j[c] = v; });
          // A set still at zero was never played: leave it out so it gets a
          // starting fill like any other new bet level.
          if (C.flock.order.some(function (c) { return j[c] > 0; })) d.flocks[k] = j;
        });
        d.rehearsal = raw.rehearsal || 1;
        Object.keys(d.meters).forEach(function (k) { if (raw.meters && typeof raw.meters[k] === 'number') d.meters[k] = Math.max(C.jackpots[k].seed, raw.meters[k]); });
        d.settings = Object.assign({}, DEFAULT_SETTINGS, raw.settings || {});
      }
    } catch (e) { /* private mode or bad data: start fresh */ }
    return d;
  }
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {} }

  var session = { start: Date.now(), spins: 0, wagered: 0, won: 0, lastReality: Date.now(), realityDue: false, locked: false };
  var ctx = { rng: E.cryptoRng(), meters: S.meters, payScale: 1 };
  var busy = false, auto = null, roundX = 0, lastGrid = null, altitude = 0, pendingGamble = 0;
  var skipWaiters = [], modalStack = [], sullyToken = 0, lastLine = {}, inFeature = 0, testing = false, testSilence = null, testTipRng = null;
  var musicBed = 'base'; // the bed to return to after a Glide: base game or free spins

  /* ============================================================== helpers */
  // Money, cabinet style: a DENOMINATION (what one credit is worth) and a
  // bet in credits. Each denomination has its own paytable (ctx.payScale).
  function denom() { return C.denoms[S.denomIndex] || C.denoms[0]; }
  // A bought feature plays at a chosen stake (1x, 2x, 3x... the bet); every
  // value shown and paid in it scales with that stake. 1 the rest of the time.
  var stakeMult = 1;
  function betCredits() { return C.creditBets[S.betIndex] * stakeMult; }
  function bet() { return betCredits() * denom().cents; }            // total bet, cents
  function cents(x) { return Math.round(x * betCredits()) * denom().cents; } // pays are whole credits
  function applyDenom() { ctx.payScale = denom().payScale; }
  applyDenom();
  function fmt(c) { return C.currency.symbol + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  // A bet multiple as money, without the cents when they are zero ($25, $2.50).
  function fmtWhole(x) { var c = cents(x); return c % 100 ? fmt(c) : C.currency.symbol + (c / 100).toLocaleString('en-US'); }
  function fmtShort(c) {
    var d = c / 100;
    if (d >= 1e6) return C.currency.symbol + (d / 1e6).toFixed(2) + 'M';
    if (d >= 10000) return C.currency.symbol + (d / 1000).toFixed(1) + 'K';
    if (d >= 1000) return C.currency.symbol + Math.round(d).toLocaleString('en-US');
    return C.currency.symbol + d.toFixed(2);
  }
  function fmtX(x) { return fmtShort(cents(x)); }
  function fmtCr(c) { return Math.floor(c / denom().cents).toLocaleString('en-US'); }
  function nextFrame() { return new Promise(function (r) { requestAnimationFrame(function () { r(); }); }); }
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
    var r = stage.getBoundingClientRect(), ht = $('howto'), short = window.innerHeight <= 520;
    // A short, wide screen (a phone on its side): the flocks, the flight strip
    // and How to win move beside the machine so the reels can be as big as possible.
    var wide = short && r.width > r.height * 1.6;
    stage.classList.toggle('wide', wide);
    // Room for everything stacked around the machine: flocks, phase strip and
    // meter bar (kept reserved even while a feature hides it), plus margins.
    var sm = $('silenceMeter'), smH = sm.offsetHeight || (short ? 30 : 38);
    var hudH = wide ? smH + 12 : document.querySelector('.hud-top').offsetHeight + $('flocks').offsetHeight + smH + (short ? 14 : 24);
    // The machine is 5:3 inside 1.4% padding and a 3px frame.
    var raw = function (extra) { return Math.min(r.width * (wide ? 0.6 : 0.94), (r.height - hudH - extra - 6) / 0.628); };
    var floor = 160, w0 = raw(0), w = Math.max(floor, w0), side = (r.width - w) / 2;
    stage.style.setProperty('--side-w', Math.max(120, Math.min(250, side - 16)) + 'px');
    // How to win: a card beside the machine when there is room, else a
    // one-line ticker under the meter (if the reels can spare the height).
    ht.style.width = '';
    if (side >= (wide ? 130 : 170)) {
      ht.className = 'howto side';
      ht.style.width = Math.min(250, side - 24) + 'px';
    } else {
      ht.className = 'howto ticker';
      var wt = raw(ht.offsetHeight + 6);
      if (wt >= 260 && wt >= w0 * 0.8) w = wt; else ht.className = 'howto off';
    }
    stage.style.setProperty('--machine-w', w + 'px');
    fitPhase();
    if ($('autoTally') && !$('autoTally').hidden) requestAnimationFrame(placeTally);
  }
  // Show every phase name when the strip fits beside the readouts; if not,
  // stack the readouts, drop the "FLT 1549" tag, then show icons + the current one.
  function fitPhase() {
    var ph = $('phase'), top = ph.parentNode, over = function () { return top.scrollWidth > top.clientWidth + 1; };
    var steps = [[0, ''], [0, 'stack'], [0, 'stack short'], [1, ''], [1, 'stack'], [1, 'stack short'], [2, 'stack short']];
    for (var i = 0; i < steps.length; i++) {
      ph.classList.toggle('compact', !!steps[i][0]);
      ph.classList.toggle('tiny', steps[i][0] === 2);  // icons only
      top.classList.remove('short', 'stack');
      if (steps[i][1]) steps[i][1].split(' ').forEach(function (c) { top.classList.add(c); });
      if (!over()) return;
    }
  }
  window.addEventListener('resize', layout);
  window.addEventListener('resize', function () { if (sullyEl && sullyEl._pct != null) sullyPlace(sullyEl._pct, 0); });

  /* ============================================================ how to win */
  var howIdx = 0, howTimer = null, howHold = 0;
  function howCards() {
    var sym = function (k, cell) { return ART.symbol(k, cell || { value: 5 }, fmtX); }, gl = C.glide, FS = C.freeSpins;
    return [
      { i: sym('GOOSE'), t: 'BIRD STRIKE', d: '<b>' + gl.triggerGeese + '+ geese</b> anywhere start the Glide.' },
      { i: sym('PLANE', { value: 5 }), t: 'GLIDE', d: 'Planes lock with their values. <b>' + gl.respins + ' respins</b>, reset by every new plane. Fill all 15 for <b>HERO</b>.' },
      { i: '<span class="htri">' + sym('HUDSON', { value: 0, effect: 'DOUBLE' }) + sym('HUDSON', { value: 0, effect: 'UPGRADE' }) + sym('HUDSON', { value: 0, effect: 'COLLECT' }) + '</span>', t: 'HUDSON RIVERS', d: 'In the Glide: <b>blue</b> doubles every value, <b>silver</b> spins a wheel and adds its amount to every value, and <b>gold</b> collects every value.' },
      { i: sym('GOOSE', { color: 'GOLD' }), t: 'BANDED GEESE', d: '<b>3 of one color</b> play its mini game: blue Ferry Run, silver Rescue Wheel, gold Checklist Pick.' },
      { i: '<span class="hflock">' + ART.flockBird('BLUE', 30) + ART.flockBird('SILVER', 30) + ART.flockBird('GOLD', 30) + '</span>', t: 'THE FLOCKS', d: 'Other banded geese join their flock up top. A <b>full flock takes off</b>: 1 to 3 mini games.' },
      { i: sym('MEDAL'), t: 'FREE SPINS', d: 'Medallions on <b>reels 1, 3 & 5</b>: ' + FS.awarded + ' free spins with x' + FS.wildMultiplierEach + ' expanding wilds.' },
      { i: sym('WILD'), t: 'WILD', d: 'Reels 2 to 5. Stands in for every paying symbol.' },
      { i: sym('SULLY'), t: 'CAPTAIN COLLECT', d: 'Reel 5. Collects the value of <b>every plane</b> on screen.' },
      { i: sym('CAP'), t: '243 WAYS', d: '<b>3+ matching</b> symbols on adjacent reels from the left. The Captain\'s Cap pays most.' },
      { i: '<span class="hclock">0:23</span>', t: 'THE 23 SECONDS', d: 'After a Bird Strike, <b>every second</b> of silence can pay up to ' + fmtX(100) + '.' },
      { i: '<span class="hclock m">' + C.silenceMeter.freeSpins + '</span>', t: 'SILENCE METER', d: 'Every paid spin adds seconds. At <b>0:' + C.silenceMeter.target + '</b> it pays ' + C.silenceMeter.freeSpins + ' free games.' }
    ];
  }
  function buildHowto() {
    var cards = howCards(), el = $('howto');
    el.innerHTML = '<div class="hhead"><b>HOW TO WIN</b><button class="hnav" data-d="-1" aria-label="Previous">‹</button><button class="hnav" data-d="1" aria-label="Next">›</button></div>' +
      '<div class="hcards">' + cards.map(function (c, i) {
        return '<div class="hcard' + (i === howIdx ? ' on' : '') + '"><div class="hicon">' + c.i + '</div><div class="htxt"><b>' + c.t + '</b><p>' + c.d + '</p></div></div>';
      }).join('') + '</div>' +
      '<div class="hfoot"><span class="hdots">' + cards.map(function (c, i) { return '<i' + (i === howIdx ? ' class="on"' : '') + '></i>'; }).join('') + '</span><button class="hmore">PAYTABLE ›</button></div>';
    el.querySelectorAll('.hnav').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); howHold = Date.now() + 12000; showHow(howIdx + (+b.dataset.d)); }; });
    el.querySelector('.hmore').onclick = function (e) { e.stopPropagation(); SND.click(); openHelp('features'); };
    el.onclick = function () { if (el.classList.contains('ticker')) { howHold = Date.now() + 12000; showHow(howIdx + 1); } };
    el.onmouseenter = function () { howHold = Date.now() + 60000; };
    el.onmouseleave = function () { howHold = 0; };
    if (!howTimer) howTimer = setInterval(function () { if (!document.hidden && Date.now() > howHold) showHow(howIdx + 1); }, 5200);
  }
  function showHow(i) {
    var cards = $('howto').querySelectorAll('.hcard'), dots = $('howto').querySelectorAll('.hdots i'), n = cards.length;
    if (!n) return;
    howIdx = ((i % n) + n) % n;
    cards.forEach(function (c, k) { c.classList.toggle('on', k === howIdx); });
    dots.forEach(function (d, k) { d.classList.toggle('on', k === howIdx); });
  }

  /* ============================================================ meters / hud */
  function renderJackpots() {
    $('jackpots').innerHTML = C.jackpotOrder.map(function (k) {
      return '<div class="jp jp-t-' + k.toLowerCase() + '" id="jp-' + k + '"><div class="jp-name">' + C.jackpots[k].name + '</div>' +
        '<div class="jp-val" id="jpv-' + k + '"></div><div class="jp-tier">' + C.jackpots[k].label.toUpperCase() + '</div></div>';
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
    $('denomBtn').innerHTML = denom().label + '<small>DENOM</small>';
    updateSilenceMeter();
    $('winVal').textContent = fmt(cents(roundX));
    updateMeters();
    var spinBtn = $('spinBtn');
    spinBtn.classList.toggle('busy', busy && !auto);
    spinBtn.classList.toggle('auto', !!auto);
    spinBtn.innerHTML = auto ? 'STOP<small>' + auto.left + ' left</small>' : (busy ? 'SKIP' : 'SPIN');
    ['betDown', 'betUp', 'maxBet', 'buyBtn', 'autoBtn', 'denomBtn'].forEach(function (id) { $(id).disabled = busy || !!auto; });
    $('autoBtn').disabled = busy && !auto;
    if (pendingGamble && !busy && !auto) { $('buyBtn').textContent = 'ALTITUDE CHECK'; $('buyBtn').classList.add('gold'); }
    else { $('buyBtn').textContent = 'BUY FEATURE'; $('buyBtn').classList.remove('gold'); }
    $('turboBtn').classList.toggle('on', S.settings.turbo);
    $('muteBtn').textContent = S.settings.muted ? '✕' : '♪';
  }
  function addRoundWin(x) { roundX += x; $('winVal').textContent = fmt(cents(roundX)); }
  // Adds x to the round win and rolls the WIN meter up to it, with coin ticks.
  async function rollWin(x, ms) {
    var from = cents(roundX);
    roundX += x;
    await countUp($('winVal'), cents(roundX), ms, from, 'meter');
  }

  /* SILENCE METER: progressive free games. One meter per denomination and
   * bet; every paid spin adds seconds of silence; at 0:23 it pays. */
  function meterKey() { return S.denomIndex + ':' + S.betIndex; }
  function meterVal() { return S.silence[meterKey()] || 0; }
  function fmtSec(v) { var s = Math.floor(v); return '0:' + (s < 10 ? '0' : '') + s + '.' + String(Math.floor((v - s) * 100)).padStart(2, '0'); }
  var meterFull = false, meterAnim = false; // full: held at 0:23 while its free games play
  function updateSilenceMeter(v) {
    if (v == null && meterAnim) return; // a spin's fill animation owns it
    v = v == null ? (meterFull ? C.silenceMeter.target : meterVal()) : v;
    var el = $('silenceMeter'), tgt = C.silenceMeter.target, pct = Math.min(100, v / tgt * 100);
    el.querySelector('.val').textContent = fmtSec(v);
    el.querySelector('u').style.width = pct + '%';
    el.querySelector('.jet').style.left = pct + '%';
    el.classList.toggle('warm', v >= tgt - 6);
    el.classList.toggle('hot', v >= tgt - 2.5);
    el.querySelector('em').textContent = v >= tgt - 2.5 ? 'SO CLOSE · 0:23 FREE GAMES' : '/ 0:23 FREE GAMES';
  }
  // A paid spin fills the meter: the time counts up, "+0.02s" pops, and
  // every whole second crossed lights a segment with a chime and coins.
  async function animateMeter(from, to) {
    var el = $('silenceMeter'), tgt = C.silenceMeter.target;
    meterAnim = true;
    var plus = el.querySelector('.plus');
    plus.textContent = '+' + (to - from).toFixed(2) + 's';
    plus.classList.remove('go'); void plus.offsetWidth; plus.classList.add('go');
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    var t0 = performance.now(), ms = 650;
    while (true) {
      var f = Math.min(1, (performance.now() - t0) / ms);
      meterAnim = false; updateSilenceMeter(from + (to - from) * f); meterAnim = true;
      if (f >= 1) break;
      await nextFrame();
    }
    meterAnim = false;
    if (Math.floor(to) > Math.floor(from)) {
      el.classList.remove('second'); void el.offsetWidth; el.classList.add('second');
      SND.clock(); setTimeout(function () { SND.coin(); }, 90);
      if (to >= tgt - 6) SND.bell();
      var jet = el.querySelector('.jet').getBoundingClientRect(), sr = stage.getBoundingClientRect();
      var p = [jet.left - sr.left + jet.width / 2, jet.top - sr.top + jet.height / 2];
      for (var k = 0; k < 6; k++) flyCoins(p, [p[0] + rand(-80, 80), p[1] - rand(40, 110)], 1, '', 600, k * 40, true);
    } else if (to >= tgt - 2.5) SND.tick();
  }

  function setPhase(p) {
    var spans = document.querySelectorAll('#phase span'), idx = 0;
    spans.forEach(function (s, i) { if (s.dataset.p === p) idx = i; });
    spans.forEach(function (s, i) {
      s.classList.toggle('on', i === idx);
      s.classList.toggle('done', i < idx);
      s.classList.toggle('alert', i === idx && p === 'strike');
    });
    // The route line fills up to the current phase (badge centres sit at (i + .5) / n).
    $('phase').style.setProperty('--pp', ((idx + 0.5) / spans.length * 100).toFixed(1) + '%');
    fitPhase();
  }
  function setAltitude(ft, warn) {
    altitude = ft;
    var el = $('altReadout');
    el.querySelector('span').textContent = Math.round(ft).toLocaleString('en-US');
    el.classList.toggle('warn', !!warn);
  }
  function setRehearsal() { $('rehearsalReadout').querySelector('span').textContent = S.rehearsal; }

  function flashShake() {
    var fl = $('flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
    stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake');
  }
  function pulse(el) { if (!el) return; el.classList.remove('pulse-hit'); void el.offsetWidth; el.classList.add('pulse-hit'); }
  // A big word slammed onto the screen (FREE SPINS!, x4, WIN ALL...).
  function stamp(main, sub, cls, ms) {
    var el = document.createElement('div');
    el.className = 'stamp ' + (cls || '');
    el.innerHTML = '<b>' + esc(main) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '');
    stage.appendChild(el);
    // Shrink the big word to fit small screens.
    var bw = el.querySelector('b'), max = stage.clientWidth * 0.94;
    if (bw.offsetWidth > max) bw.style.fontSize = Math.floor(parseFloat(getComputedStyle(bw).fontSize) * max / bw.offsetWidth) + 'px';
    return wait(ms || 1500, false).then(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 450); });
  }
  // A feature has been won: the symbols that won it light up and jump,
  // the cabinet shakes, the drums hit and the name of the feature lands.
  async function featureWon(positions, main, sub, cls) {
    clearWins();
    reelsEl.classList.add('trigger-show');
    positions.forEach(function (p) { var e = cellEl(p[0], p[1]); if (e) { void e.offsetWidth; e.classList.add('trigger'); } });
    SND.boom(); flashShake(); sparks(36);
    await stamp(main, sub, cls, T(2000));
    reelsEl.classList.remove('trigger-show');
    reelsEl.querySelectorAll('.cell.trigger').forEach(function (e) { e.classList.remove('trigger'); });
  }
  function symPositions(grid, test) {
    var out = [];
    grid.forEach(function (col, r) { col.forEach(function (c, y) { if (test(c)) out.push([r, y]); }); });
    return out;
  }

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
    el.innerHTML = '<div class="t1">' + esc(t1) + '</div>' + (t2 ? '<div class="t2">' + esc(t2) + '</div>' : '') +
      (/takeoff/.test(cls || '') ? '<i class="tc-runway"></i><div class="tc-jet"><i class="trail"></i>' + ART.miniJet() + '</div>' : '');
    el.hidden = false;
    // Shrink the title to fit narrow screens on one line.
    var a = el.querySelector('.t1'), max = el.clientWidth * 0.92;
    if (max && a.scrollWidth > max) a.style.fontSize = Math.floor(parseFloat(getComputedStyle(a).fontSize) * max / a.scrollWidth) + 'px';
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

  /* ============================================================ coins & pops */
  function centerOf(el) { var r = el.getBoundingClientRect(), s = stage.getBoundingClientRect(); return [r.left - s.left + r.width / 2, r.top - s.top + r.height / 2]; }
  // Coins arc from point a to point b (stage coordinates). fade: burst that
  // fades out instead of landing.
  function flyCoins(a, b, n, cls, dur, delay, fade) {
    return new Promise(function (res) {
      var done = 0;
      for (var k = 0; k < n; k++) {
        var c = document.createElement('div');
        c.className = 'coin' + (cls ? ' ' + cls : '');
        stage.appendChild(c);
        var dx = b[0] - a[0], dy = b[1] - a[1], lift = -40 - Math.random() * 70, j = (Math.random() - 0.5) * 36;
        var frames = [
          { transform: 'translate(' + a[0] + 'px,' + a[1] + 'px) scale(.5) rotateY(0deg)', opacity: 0 },
          { transform: 'translate(' + (a[0] + dx * 0.5 + j) + 'px,' + (a[1] + dy * 0.5 + lift) + 'px) scale(1.15) rotateY(360deg)', opacity: 1, offset: 0.5 },
          { transform: 'translate(' + b[0] + 'px,' + b[1] + 'px) scale(' + (fade ? 0.6 : 0.85) + ') rotateY(720deg)', opacity: fade ? 0 : 1 }
        ];
        var fin = function (el) { el.remove(); if (++done === n) res(); }.bind(null, c);
        if (c.animate) { var an = c.animate(frames, { duration: dur, delay: (delay || 0) + k * 38, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'both' }); an.onfinish = fin; }
        else setTimeout(fin, dur);
      }
    });
  }
  function popText(el, text, cls) {
    var p = document.createElement('div');
    p.className = 'pop-x' + (cls ? ' ' + cls : ''); p.textContent = text;
    el.appendChild(p);
    setTimeout(function () { p.remove(); }, 1100);
  }
  function callout(main, sub, cls) {
    var c = $('callout');
    c.className = 'callout ' + (cls || '');
    c.innerHTML = '<b>' + esc(main) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '');
    void c.offsetWidth; c.classList.add('show');
    return function () { c.classList.remove('show'); };
  }

  /* ================================================================ reels
   * Symbols are pre-rendered bitmaps (ART.cell), so a strip paints at once
   * and the art always moves with its reel. A spin builds one strip per
   * reel, waits two frames so every image is on screen, then drives the
   * reels frame by frame: a small wind-up kick, a steady spin, and a landing
   * with a bounce and a thud. Nothing is re-rendered when a reel stops. */
  // Cells are cloned from parsed templates (one per symbol and value) rather
  // than re-parsed from HTML, and the spinning filler cells for the next
  // spin are built while the game is idle, so pressing Spin only has to
  // make the handful of cells that show the result.
  var TPL = {}, tplCount = 0, tplHost = document.createElement('div');
  function cellNode(cell) {
    var inner = ART.cell(cell.sym, cell, fmtX);
    var key = cell.sym + '|' + inner, t = TPL[key];
    if (!t) {
      tplHost.innerHTML = '<div class="cell" data-sym="' + cell.sym + '">' + inner + '</div>';
      t = tplHost.firstChild; tplHost.removeChild(t);
      // Only bitmap cells are worth keeping (an SVG fallback is replaced
      // once its bitmap is ready).
      if (inner.indexOf('sym-img') >= 0) {
        if (++tplCount > 400) { TPL = {}; tplCount = 1; }
        TPL[key] = t;
      } else return t;
    }
    return t.cloneNode(true);
  }
  function setStrip(r, cells, nodes) {
    var strip = reelsEl.children[r].querySelector('.strip');
    strip.style.height = (cells.length / 3 * 100) + '%';
    strip.style.transform = '';
    var h = (100 / cells.length) + '%', frag = document.createDocumentFragment();
    for (var i = 0; i < cells.length; i++) {
      var el = (nodes && nodes[i]) || cellNode(cells[i]);
      el.style.height = h;
      frag.appendChild(el);
    }
    strip.textContent = '';
    strip.appendChild(frag);
    return strip;
  }
  // Filler cells for the next spin, made in idle time.
  var spare = null, spareJob = 0;
  function fillerCount(r, set) {
    var speed = C.timing.reelSpeed * (S.settings.turbo ? 1.6 : 1);
    return Math.ceil(speed * (T(C.timing.reelSpin) + r * T(C.timing.reelStagger)) / 1000) + 6;
  }
  function prepSpare(set) {
    set = set || 'base';
    if (spare && spare.set === set && spare.scale === fmtX(1)) return;
    var job = ++spareJob, out = { set: set, scale: fmtX(1), reels: [] }, r = 0;
    var idle = window.requestIdleCallback || function (f) { return setTimeout(function () { f({ timeRemaining: function () { return 8; } }); }, 30); };
    function step(dl) {
      if (job !== spareJob) return;
      // one reel per idle slice keeps every slice short
      do {
        var n = fillerCount(r, set), cells = [], nodes = [];
        for (var i = 0; i < n; i++) { var c = randomCell(set); cells.push(c); nodes.push(cellNode(c)); }
        out.reels.push({ cells: cells, nodes: nodes }); r++;
      } while (r < 5 && dl.timeRemaining() > 6);
      if (r < 5) idle(step, { timeout: 400 }); else spare = out;
    }
    idle(step, { timeout: 400 });
  }
  function takeSpare(set) {
    var s = spare; spare = null; spareJob++;
    return s && s.set === set && s.scale === fmtX(1) ? s.reels : null;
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
    reelsEl.querySelectorAll('.cell.win, .cell.goose-hit, .cell.trigger').forEach(function (c) { c.classList.remove('win', 'goose-hit', 'trigger'); });
    reelsEl.querySelectorAll('.wild-cover').forEach(function (c) { c.remove(); });
    banner(null);
  }

  var REEL = { kick: 0.28, kickMs: 170, accelMs: 220, landMs: 430, over: 0.3, settleMs: 230, slamMs: 170 };
  async function animateReels(res) {
    clearWins();
    reelsEl.classList.remove('result');
    var set = res.free ? 'free' : 'base';
    var prev = lastGrid;
    var dur = T(C.timing.reelSpin), stag = T(C.timing.reelStagger);
    var speed = C.timing.reelSpeed * (S.settings.turbo ? 1.6 : 1); // symbols per second
    // Anticipation, driven only by the real result (no fake near misses):
    // 4+ geese with 6 still reachable, or medallions on reels 1 and 3.
    var geese = res.grid.map(function (col) { return col.filter(function (c) { return c.sym === 'GOOSE'; }).length; });
    var medal = res.grid.map(function (col) { return col.some(function (c) { return c.sym === 'MEDAL'; }); });
    var extra = [0, 0, 0, 0, 0], cum = 0, anticipateFrom = -1;
    for (var r = 0; r < 5; r++) {
      cum += geese[r];
      if (anticipateFrom < 0 && r < 4 && cum >= 4 && cum + 3 * (4 - r) >= C.glide.triggerGeese) anticipateFrom = r + 1;
    }
    var antWhy = anticipateFrom > 0 ? 'geese' : null;
    if (medal[0] && medal[2] && (anticipateFrom < 0 || anticipateFrom > 4)) { anticipateFrom = 4; antWhy = 'medal'; }
    var medalsLanded = 0, geeseLanded = 0, suspenseOn = false;
    if (anticipateFrom > 0) for (r = anticipateFrom; r < 5; r++) extra[r] = T(C.timing.anticipationExtra) * (r - anticipateFrom + 1);

    // Strip, top to bottom: one pad cell, the result, fillers, the old screen.
    // Each reel's whole motion is planned here and handed to the browser as
    // one Web Animation (transform only), so it runs on the compositor: the
    // reels stay smooth even when the main thread is busy. Positions are in
    // cells from the top of the strip; the result sits at 1.
    var vNom = speed / 1000;                          // cells per ms at full speed
    var accelDist = vNom * REEL.accelMs / 2;          // linear speed-up from 0
    var endPos = 1 - REEL.over;                       // landing overshoot, then settle to 1
    var reels = [], pre = takeSpare(set);
    for (r = 0; r < 5; r++) {
      var shown = res.preExpand && res.preExpand[r] ? res.preExpand[r] : res.grid[r];
      var stopAt = dur + r * stag + extra[r];
      var t0r = r * 45, tA = t0r + REEL.kickMs + REEL.accelMs, landAt = stopAt - REEL.landMs;
      var Tc = Math.max(60, landAt - tA);
      var from = endPos + vNom * REEL.landMs / 2;      // ease-out from full speed covers v*D/2
      // Enough fillers that the steady run is (about) full speed.
      var n = Math.max(3, Math.round(vNom * Tc + accelDist + from - 4));
      var fillers = pre ? pre[r].cells.slice(0, n) : [], fNodes = pre ? pre[r].nodes.slice(0, n) : [];
      while (fillers.length < n) fillers.push(randomCell(set));
      var cells = [randomCell(set)].concat(shown, fillers, prev[r]);
      var nodes = [null, null, null, null].concat(fNodes);
      var strip = setStrip(r, cells, nodes);
      var L = cells.length, o0 = L - 3;
      var R = { strip: strip, L: L, o0: o0, t0r: t0r, tA: tA, vc: (o0 - accelDist - from) / Tc, from: from,
        landStart: landAt, stopT: stopAt, doneT: stopAt + REEL.settleMs, stopped: false, done: false, slamAt: -1, anim: null };
      R.frames = [
        [0, o0, EASE.sineOut], [REEL.kickMs / 2, o0 + REEL.kick, EASE.sineIn], [REEL.kickMs, o0, EASE.quadIn],
        [REEL.kickMs + REEL.accelMs, o0 - accelDist, 'linear'], [landAt - t0r, from, EASE.quadOut],
        [stopAt - t0r, endPos, EASE.sineIn], [stopAt - t0r + REEL.settleMs, 1, 'linear']];
      strip.style.transform = stripTf(o0, L);
      reels.push(R);
    }
    // Paint every symbol before anything moves.
    await nextFrame(); await nextFrame();
    SND.spinStart();
    reelsEl.classList.add('spinning');
    document.body.classList.add('reels-moving');

    var slam = false, slamT = -1;
    var waiter = function () { slam = true; };
    skipWaiters.push(waiter);
    for (r = 0; r < 5; r++) reels[r].anim = animStrip(reels[r].strip, reels[r].L, reels[r].frames, reels[r].t0r);
    var base = null, stopped = 0;
    // Where a reel is at time t (ms since the reels started), for a skip.
    function posAt(R, t) {
      var e = t - R.t0r;
      if (e <= 0) return R.o0;
      if (e < REEL.kickMs) return R.o0 + REEL.kick * Math.sin(Math.PI * e / REEL.kickMs);
      e -= REEL.kickMs;
      if (e < REEL.accelMs) return R.o0 - vNom * e * e / (2 * REEL.accelMs);
      return Math.max(R.from, R.o0 - accelDist - R.vc * (t - R.tA));
    }
    // The loop below only reads the clock: it fires the stop sounds and the
    // skip, and never writes a style on an ordinary frame.
    await new Promise(function (resolve) {
      function frame(now) {
        if (base === null) {
          var st0 = reels[0].anim && reels[0].anim.startTime;
          base = st0 != null ? st0 : now;
        }
        var t = now - base;
        if (slam && slamT < 0) {
          slamT = t;
          for (var q = 0; q < 5; q++) if (!reels[q].stopped && t < reels[q].landStart) reels[q].slamAt = Math.max(t, Math.min(reels[q].landStart, t + q * 55));
        }
        for (var r = 0; r < 5; r++) {
          var R = reels[r];
          if (R.done) continue;
          if (R.slamAt >= 0 && t >= R.slamAt) {
            // Skip: land now, from the same sub-cell phase (the hand-over
            // during the fast spin is invisible).
            var pNow = posAt(R, t), start = endPos + vNom * REEL.slamMs / 2;
            start += ((pNow - start) % 1 + 1) % 1;
            var D = 2 * (start - endPos) / vNom;
            R.strip.style.transform = stripTf(start, R.L);
            if (R.anim) R.anim.cancel();
            R.anim = animStrip(R.strip, R.L, [[0, start, EASE.quadOut], [D, endPos, EASE.sineIn], [D + REEL.settleMs, 1, 'linear']], 0);
            R.landStart = t; R.stopT = t + D; R.doneT = R.stopT + REEL.settleMs; R.slamAt = -1;
          }
          if (!R.tense && t >= R.landStart) {
            R.tense = true;
            if (r > 0 && anticipateFrom > 0 && r >= anticipateFrom && !slam) reelsEl.children[r].classList.add('tension');
          }
          if (!R.stopped && t >= R.stopT) { R.stopped = true; onStop(r); }
          if (R.stopped && t >= R.doneT) { R.done = true; stopped++; }
        }
        if (stopped < 5) requestAnimationFrame(frame); else resolve();
      }
      requestAnimationFrame(frame);
    });
    for (r = 0; r < 5; r++) { reels[r].strip.style.transform = stripTf(1, reels[r].L); if (reels[r].anim) reels[r].anim.cancel(); }
    skipWaiters = skipWaiters.filter(function (f) { return f !== waiter; });
    reelsEl.classList.remove('spinning');
    document.body.classList.remove('reels-moving');
    if (suspenseOn) suspense(false);

    function onStop(r) {
      reelsEl.children[r].classList.remove('tension');
      SND.reelStop(r);
      geeseLanded += geese[r];
      // Feature symbols land with their own hit, so they stand out from
      // the paying symbols.
      var kids = reels[r].strip.children, loud = null;
      for (var y = 0; y < 3; y++) {
        var cd = res.grid[r][y], ce = kids[1 + y];
        if (!cd || !ce) continue;
        var sp = { MEDAL: 'medal', SULLY: 'sully', PLANE: 'plane', WILD: 'wild' }[cd.sym] || (cd.sym === 'GOOSE' && cd.color ? 'band' : null);
        if (!sp) continue;
        ce.classList.add('land-pop', 'lp-' + sp);
        if (sp === 'medal') { medalsLanded++; loud = 'medal'; }
        else if (sp === 'sully') loud = loud === 'medal' ? loud : 'sully';
        else if (!loud) loud = sp;
      }
      if (!slam) {
        if (loud === 'medal') SND.land(medalsLanded);
        else if (loud === 'sully') SND.captain();
        else if (loud === 'plane') SND.coin();
        else if (loud === 'wild') SND.lock();
        if (geese[r]) SND.goose();
      }
      if (anticipateFrom > 0 && r + 1 >= anticipateFrom && r < 4 && !slam) {
        for (var k = r + 1; k < 5; k++) reelsEl.children[k].classList.add('tension');
        suspense(true, antWhy === 'medal'
          ? [medalsLanded + ' MEDALLIONS', 'ONE MORE FOR FREE SPINS!']
          : [geeseLanded + ' GEESE', (C.glide.triggerGeese - geeseLanded > 0 ? C.glide.triggerGeese - geeseLanded + ' MORE FOR' : '') + ' BIRD STRIKE!']);
        SND.drumroll();
      }
      if (r === 4 && suspenseOn) {
        // The payoff (or not) of the drum roll.
        var won = antWhy === 'medal' ? res.freeTrigger : res.glideTrigger;
        suspense(false);
        if (won) { SND.boom(); flashShake(); } else SND.deflate();
      }
    }
    function suspense(on, txt) {
      suspenseOn = on;
      stage.classList.toggle('rumble', on);
      reelsEl.classList.toggle('anticipate', on);
      var el = $('suspense');
      if (on) { el.innerHTML = '<b>' + esc(txt[0]) + '</b><small>' + esc(txt[1]) + '</small>'; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
      else el.classList.remove('show');
    }
    // Keep only the three result cells (same nodes: nothing repaints).
    for (r = 0; r < 5; r++) {
      var st = reels[r].strip, kids = st.children;
      for (var j = kids.length - 1; j >= 0; j--) if (j < 1 || j > 3) st.removeChild(kids[j]);
      for (j = 0; j < 3; j++) st.children[j].style.height = (100 / 3) + '%';
      st.style.height = '100%'; st.style.transform = '';
      reelsEl.children[r].classList.remove('tension');
    }
    lastGrid = res.grid;
    reelsEl.classList.add('result');
    prepSpare(set); // next spin's fillers, built while the win plays out

    // Free spins: wilds expand to cover the reel ("My aircraft").
    if (res.expanded && res.expanded.length) {
      for (var e2 = 0; e2 < res.expanded.length; e2++) {
        var rr = res.expanded[e2];
        var cover = document.createElement('div');
        cover.className = 'wild-cover';
        cover.innerHTML = '<span class="w1">MY AIRCRAFT</span><span class="w2">WILD</span><span class="w3">x' + C.freeSpins.wildMultiplierEach + '</span>';
        reelsEl.children[rr].appendChild(cover);
        SND.lock();
        await wait(T(520), false);
      }
      $('fsMult').textContent = 'x' + res.multiplier;
      pulse($('fsMult').parentNode);
      SND.land(Math.min(3, res.expanded.length));
      await stamp('x' + res.multiplier, 'MULTIPLIES EVERY WIN THIS SPIN', 'blue', T(1300));
    }
  }
  function stripTf(cur, L) { return 'translate3d(0,' + (-cur / L * 100).toFixed(4) + '%,0)'; }
  // Easings matching the old frame-by-frame curves.
  var EASE = { sineOut: 'cubic-bezier(.61,1,.88,1)', sineIn: 'cubic-bezier(.12,0,.39,0)', quadIn: 'cubic-bezier(.3333,0,.6667,.3333)', quadOut: 'cubic-bezier(.3333,.6667,.6667,1)' };
  // frames: [time ms, position, easing to the next frame]
  function animStrip(strip, L, frames, delay) {
    var total = frames[frames.length - 1][0];
    if (!strip.animate || total <= 0) { strip.style.transform = stripTf(frames[frames.length - 1][1], L); return null; }
    var kf = frames.map(function (f) { return { offset: Math.min(1, Math.max(0, f[0] / total)), transform: stripTf(f[1], L), easing: f[2] }; });
    for (var i = 1; i < kf.length; i++) if (kf[i].offset < kf[i - 1].offset) kf[i].offset = kf[i - 1].offset;
    return strip.animate(kf, { duration: total, delay: delay || 0, fill: 'both' });
  }

  /* ============================================================ wins */
  function markWin(positions) {
    reelsEl.querySelectorAll('.cell.win').forEach(function (c) { c.classList.remove('win'); });
    positions.forEach(function (p) { var el = cellEl(p[0], p[1]); if (el) { void el.offsetWidth; el.classList.add('win'); } });
  }
  // Ways wins: every winning symbol lights up while the WIN meter rolls up,
  // then (when several pay) each winning way is shown on its own.
  async function presentWins(res, big) {
    var x = 0;
    if (res.waysX > 0) {
      x += res.waysX;
      var all = [];
      res.wins.forEach(function (w) { w.positions.forEach(function (p) { all.push(p); }); });
      reelsEl.classList.add('showing-win');
      markWin(all);
      var sorted = res.wins.slice().sort(function (a, b) { return b.payX - a.payX; }), best = sorted[0];
      var ways = res.wins.reduce(function (s, w) { return s + w.ways; }, 0);
      banner('WIN ' + fmt(cents(res.waysX)), best.len + ' × ' + C.symbols[best.sym].name.toUpperCase() + ' · ' + ways + (ways === 1 ? ' WAY' : ' WAYS') + (res.multiplier > 1 ? ' · x' + res.multiplier : ''));
      SND.win(res.waysX >= 5);
      if (big) addRoundWin(res.waysX); // the celebration rolls it up
      else await rollWin(res.waysX, T(Math.min(2600, 700 + res.waysX * 260)));
      await wait(T(C.timing.winShow * 0.6));
      if (sorted.length > 1 && !big) {
        for (var i = 0; i < Math.min(sorted.length, 5); i++) {
          var w = sorted[i];
          markWin(w.positions);
          banner(fmt(cents(w.payX)), w.len + ' × ' + C.symbols[w.sym].name.toUpperCase() + ' · ' + w.ways + (w.ways === 1 ? ' WAY' : ' WAYS') + (res.multiplier > 1 ? ' · x' + res.multiplier : ''));
          SND.tick();
          await wait(T(C.timing.wayShow));
        }
        markWin(all);
        banner('WIN ' + fmt(cents(res.waysX)), ways + (ways === 1 ? ' WAY' : ' WAYS'));
        await wait(T(500));
      }
    }
    if (res.collect) x += await captainCollect(res);
    return x;
  }

  // CAPTAIN COLLECT: a big moment. A full-screen cut-in of the Captain,
  // then the board darkens except the Captain and the planes. He walks on
  // in a spotlight with a gold halo; each plane takes off from its cell and
  // flies its value to him, and he raises an arm as he catches it. A
  // running total counts up at the top, then the total lands as one hit and
  // the coins pour from the Captain into the WIN meter.
  async function captainCollect(res) {
    clearWins();
    var sullyCells = [];
    res.grid[4].forEach(function (c, y) { if (c.sym === 'SULLY') sullyCells.push(cellEl(4, y)); });
    var items = res.collect.items, many = res.collect.sullys > 1;
    reelsEl.classList.add('collecting');
    sullyCells.forEach(function (el) { el.classList.add('win', 'captain'); el.insertAdjacentHTML('afterbegin', '<i class="cap-halo"></i>'); });
    items.forEach(function (it) { cellEl(it.pos[0], it.pos[1]).classList.add('plane-glow'); });
    SND.captain(); flashShake();
    await wait(T(500), false);
    await captainCutIn('CAPTAIN COLLECT!', items.length + (items.length === 1 ? ' PLANE' : ' PLANES') + ' ON SCREEN' + (many ? ' · x' + res.collect.sullys + ' CAPTAINS' : '') + ' · HE COLLECTS THEM ALL', T(1900));
    var token = await sullyEnter(sullyCollectSpot(items), 'collect', true, true);
    var bn = $('winBanner'), sub = '', run = 0;
    var show = function (v) { bn.innerHTML = 'CAPTAIN COLLECT ' + fmt(v) + '<small>' + esc(sub) + '</small>'; bn.classList.add('show'); };
    bn.classList.add('collect-meter', 'top'); stage.classList.add('banner-top');
    for (var i = 0; i < items.length; i++) {
      var it = items[i], el = cellEl(it.pos[0], it.pos[1]), target = sullyCatchPoint(sullyCells[0]);
      el.classList.remove('plane-glow'); void el.offsetWidth; el.classList.add('zap');
      var label = it.jp ? C.jackpots[it.jp].name : '+' + fmtX(it.x);
      sub = 'PLANE ' + (i + 1) + ' OF ' + items.length + ' · ' + (it.jp ? C.jackpots[it.jp].name + ' JACKPOT' : '+' + fmtX(it.x));
      show(cents(run));
      SND.jetpass();
      var from = centerOf(el);
      el.classList.remove('zap'); el.classList.add('collected');
      await Promise.all([flyPlane(from, target, label, T(it.jp ? 1000 : 720), !!it.jp), flyCoins(from, target, it.jp ? 10 : 5, '', T(it.jp ? 1000 : 720), T(120))]);
      sullyCatch();
      flyCoins(target, [target[0] + rand(-50, 50), target[1] - rand(60, 110)], 6, '', T(500), 0, true);
      var before = run; run += it.x;
      pulse(bn);
      if (it.jp) { updateMeters(it.jp); SND.jackpot(); sub = C.jackpots[it.jp].name + ' JACKPOT +' + fmt(cents(it.x)); }
      else SND.catchCoins();
      await countUp({ set textContent(v) {} }, cents(run), T(it.jp ? 900 : 380), cents(before), 'meter', show);
      await wait(T(it.jp ? 600 : 120), false);
    }
    if (many) {
      sub = 'x' + res.collect.sullys + ' CAPTAINS · EACH ONE COLLECTS';
      SND.land(3); sullyCatch();
      var b2 = run; run = res.collect.totalX;
      await countUp({ set textContent(v) {} }, cents(run), T(900), cents(b2), 'meter', show);
    }
    bn.classList.remove('collect-meter');
    sullyEl.classList.add('raise');
    SND.boom(); sparks(40); flashShake();
    banner('CAPTAIN COLLECT ' + fmt(cents(res.collect.totalX)), items.length + (items.length === 1 ? ' PLANE' : ' PLANES') + ' COLLECTED');
    var meter = $('winVal');
    if (meter && meter.offsetWidth) flyCoins(sullyCatchPoint(sullyCells[0]), centerOf(meter), 16, '', T(900));
    await rollWin(res.collect.totalX, T(1400));
    await wait(T(1200));
    sullyEl.classList.remove('raise', 'catch');
    sullyExit(token);
    setTimeout(function () { if (token === sullyToken) sullyEl.classList.remove('hero'); }, 1600);
    banner(null); bn.classList.remove('top'); stage.classList.remove('banner-top');
    reelsEl.classList.remove('collecting');
    reelsEl.querySelectorAll('.cap-halo').forEach(function (e) { e.remove(); });
    reelsEl.querySelectorAll('.plane-glow, .zap, .collected, .captain').forEach(function (e) { e.classList.remove('plane-glow', 'zap', 'collected', 'captain'); });
    return res.collect.totalX;
  }

  // Full-screen cut-in: a gold-edged band slams across the screen with the
  // Captain's portrait bursting out of it, light rays and speed lines.
  function captainCutIn(title, sub, ms) {
    var el = document.createElement('div');
    el.className = 'cap-cut';
    el.innerHTML = '<div class="cc-rays"></div><div class="cc-wrap"><div class="cc-band"><i class="cc-lines"></i></div>' +
      '<div class="cc-bust">' + ART.sullyBust() + '</div>' +
      '<div class="cc-text"><small>CAPT. SULLENBERGER</small><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></div></div>';
    stage.appendChild(el);
    var b = el.querySelector('.cc-text b'), max = el.querySelector('.cc-text').clientWidth;
    if (max && b.scrollWidth > max) b.style.fontSize = Math.floor(parseFloat(getComputedStyle(b).fontSize) * max / b.scrollWidth) + 'px';
    SND.cutin();
    return wait(ms || 1800, false).then(function () {
      el.classList.add('out');
      setTimeout(function () { el.remove(); }, 450);
      return wait(T(250), false);
    });
  }
  // Where the Captain stands for the collect: beside the reels when there
  // is room, otherwise in front of the reel with the fewest planes (so the
  // take-offs stay visible), never in front of his own symbol on reel 5.
  function sullyCollectSpot(items) {
    var st = stage.getBoundingClientRect(), rr = reelsEl.getBoundingClientRect();
    var w = sullyEl.querySelector('.sully-svg') ? sullyEl.querySelector('.sully-svg').getBoundingClientRect().width || sullyEl.offsetWidth : sullyEl.offsetWidth;
    if (!st.width) return 70;
    var beside = rr.right - st.left + w * 0.62;
    if (beside + w * 0.5 <= st.width) return beside / st.width * 100;
    var count = [0, 0, 0, 0, 0];
    items.forEach(function (it) { count[it.pos[0]] += it.jp ? 2 : 1; });
    var best = 3;
    [3, 1, 2, 0].forEach(function (r) { if (count[r] < count[best]) best = r; });
    var col = cellEl(best, 1).getBoundingClientRect();
    return (col.left - st.left + col.width / 2) / st.width * 100;
  }
  // Where the planes deliver: the Captain's chest, or his symbol if the
  // figure is hidden (very small screens).
  function sullyCatchPoint(fallback) {
    var svg = sullyEl.querySelector('.sully-svg');
    if (!svg || !svg.offsetWidth) return centerOf(fallback);
    var r = svg.getBoundingClientRect(), st = stage.getBoundingClientRect();
    return [r.left - st.left + r.width / 2, r.top - st.top + r.height * 0.36];
  }
  function sullyCatch() {
    sullyEl.classList.remove('catch'); void sullyEl.offsetWidth; sullyEl.classList.add('catch');
  }
  // A small airliner takes off from a cell and flies its value (label) to
  // point b on an arc, nose following the path, with a contrail.
  function flyPlane(a, b, label, dur, big) {
    return new Promise(function (done) {
      var p = document.createElement('div');
      p.className = 'fly-plane' + (big ? ' big' : '');
      p.innerHTML = '<div class="jw"><i class="trail"></i>' + ART.miniJet() + '</div><span>' + esc(label) + '</span>';
      stage.appendChild(p);
      var jw = p.querySelector('.jw');
      if (!p.animate) { p.remove(); done(); return; }
      var dx = b[0] - a[0], dy = b[1] - a[1], lift = -Math.max(70, Math.abs(dx) * 0.4), N = 14, pos = [], rot = [];
      var flipY = dx < 0 ? ' scaleY(-1)' : '';
      for (var k = 0; k <= N; k++) {
        var t = k / N, x = a[0] + dx * t, y = a[1] + dy * t + lift * 4 * t * (1 - t);
        var ang = Math.atan2(dy + lift * 4 * (1 - 2 * t), dx) * 180 / Math.PI;
        var sc = k === 0 ? 0.4 : 0.75 + 0.55 * Math.sin(Math.PI * t);
        pos.push({ transform: 'translate(' + x + 'px,' + y + 'px) scale(' + sc.toFixed(3) + ')', opacity: k === 0 ? 0 : k === N ? 0.2 : 1 });
        rot.push({ transform: 'rotate(' + ang.toFixed(1) + 'deg)' + flipY });
      }
      var opts = { duration: dur, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'both' };
      jw.animate(rot, opts);
      p.animate(pos, opts).onfinish = function () { p.remove(); done(); };
    });
  }

  /* ============================================================ SULLY
   * Realistic, dignified, deadpan. Never the butt of the joke. */
  var sullyEl = $('sully');
  function sullyInit() {
    sullyEl.innerHTML = '<div class="spot"></div><div class="halo"></div>' + ART.sullyWalker() + ART.sullyFigure() + '<div class="bubble" id="bubble"></div>';
  }
  // He moves by transform (not `left`), so the browser can slide him on
  // the compositor: the walk stays smooth even while the page is busy.
  function sullyPlace(pct, ms) {
    sullyEl._pct = pct;
    sullyEl.style.left = '0';
    sullyEl.style.transition = ms ? 'transform ' + ms + 'ms linear' : 'none';
    sullyEl.style.transform = 'translate3d(' + (pct / 100 * stage.clientWidth).toFixed(1) + 'px,0,0) translateX(-50%)';
  }
  async function sullyWalk(toPct, ms, token) {
    var from = sullyEl._pct == null ? -15 : sullyEl._pct;
    sullyEl.classList.toggle('flip', toPct < from);
    sullyEl.classList.remove('wave', 'lookup', 'shrug');
    // Match the stride to the pace so the feet don't skate: one stride
    // (two steps) covers about half his height.
    var px = Math.abs(toPct - from) / 100 * stage.clientWidth, speed = px / Math.max(1, ms) * 1000;
    var stride = Math.max(0.42, Math.min(1.1, sullyEl.offsetHeight * 0.55 / Math.max(1, speed)));
    sullyEl.style.setProperty('--wk', stride.toFixed(3) + 's');
    sullyEl.classList.add('walking');
    void sullyEl.offsetWidth;
    sullyPlace(toPct, ms);
    var steps = setInterval(function () { if (token === sullyToken) SND.step(); }, stride * 500);
    await wait(ms, false);
    clearInterval(steps);
    if (token === sullyToken) sullyEl.classList.remove('walking');
  }
  async function sullySay(line, hold, token) {
    var b = $('bubble');
    b.innerHTML = '<span class="who">CAPT. SULLENBERGER</span><span class="txt"></span>';
    // The bubble opens toward the middle of the screen, or straight up when
    // he stands in a narrow space beside a celebration.
    var mx = sullyEl._bubbleMax;
    b.classList.toggle('mid', !!mx);
    b.classList.toggle('left', !mx && (sullyEl._pct || 0) > 55);
    b.style.maxWidth = mx ? Math.round(mx) + 'px' : '';
    b.style.minWidth = mx ? Math.round(Math.min(150, mx)) + 'px' : '';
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
  // Clears poses and any size or layer set for a celebration.
  function sullyReset() {
    sullyEl.classList.remove('nod', 'facing', 'flip', 'raise', 'wave', 'lookup', 'shrug', 'behind');
    sullyEl.style.width = ''; sullyEl._bubbleMax = 0;
  }
  // Where he can stand beside a centred block of text (a celebration)
  // without covering any of it: the wider clear side, shrunk a little if
  // need be. With no room at all he stands behind the panel instead.
  // measure() puts the text at its widest before it is measured.
  function sullyBeside(host, measure, restore) {
    sullyEl.style.width = '';
    var w = sullyEl.offsetWidth, W = stage.clientWidth, L = W, R = W;
    if (measure) measure();
    for (var i = 0; i < host.children.length; i++) {
      var k = host.children[i];
      if (k.classList.contains('hint') || !k.offsetWidth) continue;
      var l = k.offsetLeft, r = W - (k.offsetLeft + k.offsetWidth);
      // Inline content in a wide block: measure the text itself.
      if (k.scrollWidth <= k.offsetWidth && getComputedStyle(k).textAlign === 'center' && k.firstChild && k.childElementCount === 0) {
        var rg = document.createRange(); rg.selectNodeContents(k);
        var rr = rg.getBoundingClientRect(), hr = host.getBoundingClientRect(), sc = host.offsetWidth / (hr.width || host.offsetWidth);
        if (rr.width) { l = (rr.left - hr.left) * sc; r = W - (rr.right - hr.left) * sc; }
      }
      L = Math.min(L, l); R = Math.min(R, r);
    }
    if (restore) restore();
    var left = L >= R, free = (left ? L : R) - 16;
    if (free < w * 0.68) return { pct: 10, fromRight: false, behind: true };
    var width = Math.min(w, free), cx = left ? free - width / 2 + 4 : W - free + width / 2 - 4;
    return { pct: cx / W * 100, fromRight: !left, width: width < w ? width : 0, bubbleMax: Math.min(260, free + 8) };
  }
  async function sullyEnter(pct, lineCat, fromRight, hero, spot) {
    var token = ++sullyToken;
    sullyReset();
    if (spot) {
      sullyEl.classList.toggle('behind', !!spot.behind);
      if (spot.width) sullyEl.style.width = Math.round(spot.width) + 'px';
      sullyEl._bubbleMax = spot.bubbleMax || 0;
    }
    sullyEl.classList.toggle('hero', !!hero);
    sullyPlace(fromRight ? 115 : -15, 0);
    void sullyEl.offsetWidth;
    await sullyWalk(pct, T(1400), token);
    if (lineCat && token === sullyToken) { sullyEl.classList.add('nod'); await sullySay(pickLine(lineCat), T(1100), token); }
    return token;
  }
  function sullyExit(token, toRight) {
    if (token !== sullyToken) return Promise.resolve();
    var to = toRight === false ? -20 : 120;
    return sullyWalk(to, 1600, token).then(function () { if (token === sullyToken) sullyEl.classList.remove('flip', 'facing', 'nod'); });
  }
  // Random base-game visit, like a cabinet mascot: the cabin chime, he
  // strolls in, waves (or tips in from the edge), says a line and goes.
  // Non-blocking; any other Sully action cancels it.
  function sullyTease() {
    var token = ++sullyToken;
    sullyReset(); sullyEl.classList.remove('hero');
    SND.pa();
    var fromRight = Math.random() < 0.5, spot = fromRight ? 91 : 9;
    sullyPlace(fromRight ? 115 : -15, 0);
    void sullyEl.offsetWidth;
    wait(500, false).then(function () { if (token === sullyToken) return sullyWalk(spot, 1300, token); }).then(function () {
      if (token !== sullyToken) return;
      sullyEl.classList.remove('flip');
      sullyEl.classList.add('wave');
      return sullySay(pickLine('tease'), 1500, token);
    }).then(function () { if (token === sullyToken) sullyExit(token, fromRight); });
  }

  /* ============================================================ BIRD STRIKE */
  async function birdStrike(res) {
    inFeature++; // released at the end of runGlide()
    SND.music(null, 0.35); // the music stops dead with the engines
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
    // Flight 1549 climbs straight into them.
    var sw = stage.clientWidth, pw = Math.min(300, sw * 0.34), pl = document.createElement('div');
    pl.className = 'fb-plane'; pl.innerHTML = ART.airliner(pw); pl.style.top = '36%';
    flock.appendChild(pl);
    if (pl.animate) {
      pl.animate([{ transform: 'translate(' + (-pw) + 'px,60px) rotate(-8deg)' }, { transform: 'translate(' + (sw * 0.4) + 'px,0px) rotate(-8deg)' }], { duration: 900, easing: 'ease-in', fill: 'forwards' });
      setTimeout(function () { pl.animate([{ transform: 'translate(' + (sw * 0.4) + 'px,0px) rotate(-8deg)' }, { transform: 'translate(' + (sw * 0.62) + 'px,90px) rotate(9deg)', opacity: 0 }], { duration: 1600, easing: 'ease-out', fill: 'forwards' }); }, 900);
    }
    SND.flyby();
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
    ecam.innerHTML = '<div class="l dim">15:27:11 · ALT 2,800 FT</div><div class="l red">BIRD STRIKE</div><div class="l">ENG 1 FAIL</div><div class="l">ENG 2 FAIL</div><div class="l dim">THRUST: NONE · MAYDAY CALLED</div>';
    ecam.hidden = false;
    await wait(T(C.timing.birdStrike));
    ecam.hidden = true;
    var sx = await silence();
    await sullyWalkOn();
    return sx;
  }

  /* THE SILENCE — the Rehearsal beat.
   * Always 23 seconds on the clock (config.timing.silence): 'rehearsal'
   * holds them in real time, 'compressed' runs the same clock faster.
   * Every second is an independent roll: rarely, the machine pays during
   * the silence (config.silencePays). Skipping races the clock to 0:23 and
   * still shows and pays every second. Returns the silence pays (x bet). */
  var SILENCE_CAPTIONS = ['(cockpit ambience)', '(wind over the airframe)', '…', '(nobody says anything)', '(the silence holds)', '(an instrument ticks)', '(still nothing)', '(a very long beat)', '…'];
  async function silence() {
    var cfg = C.timing.silence, secs = C.silencePays.seconds;
    var realtime = S.settings.silenceMode === 'rehearsal';
    var per = (realtime ? cfg.realMs : cfg.compressedMs) / secs;
    var rolls = testSilence || E.silenceRolls(ctx); testSilence = null;
    var box = $('silence'), clock = $('silenceClock'), cap = $('silenceCaption'), pips = $('silencePips'), paidEl = $('silencePaid');
    $('silenceSkip').hidden = !S.settings.allowSkip;
    pips.innerHTML = new Array(secs + 1).join('<i></i>');
    // Every second spins a little prize reel: SILENCE, or a prize.
    var slot = $('silenceSlot'), sstrip = slot.querySelector('.sstrip'), prizes = C.silencePays.prizes.map(function (p) { return p.x; });
    $('silencePrizes').innerHTML = prizes.slice().reverse().map(function (x) { return '<i>' + fmtX(x) + '</i>'; }).join('');
    var slotItem = function (x) { return x ? '<div class="si win">' + fmtX(x) + '</div>' : '<div class="si">SILENCE</div>'; };
    var slotSpin = function (x, ms) {
      var html = '';
      for (var q = 0; q < 7; q++) html += slotItem(q % 2 ? prizes[Math.floor(Math.random() * prizes.length)] : 0);
      if (sstrip.getAnimations) sstrip.getAnimations().forEach(function (an) { an.cancel(); });
      sstrip.innerHTML = html + slotItem(x);
      slot.classList.remove('hit', 'landed');
      if (sstrip.animate && ms > 120) sstrip.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-87.5%)' }], { duration: ms, easing: 'cubic-bezier(.2,.6,.3,1)', fill: 'forwards' });
      else sstrip.style.transform = 'translateY(-87.5%)';
    };
    if (sstrip.getAnimations) sstrip.getAnimations().forEach(function (an) { an.cancel(); });
    sstrip.innerHTML = '<div class="si">SILENCE</div>'; sstrip.style.transform = ''; slot.classList.remove('hit', 'landed');
    paidEl.className = 'paid'; paidEl.textContent = '';
    stage.classList.add('silent');
    box.hidden = false;
    SND.engine(0.001); SND.ambience(true); if (S.settings.music) SND.silenceTease();
    var rushing = false, tick = null, sum = 0;
    var rush = function () { rushing = true; if (tick) tick(); };
    rush.always = true;
    if (S.settings.allowSkip) skipWaiters.push(rush);
    clock.innerHTML = '0:00<small>SINCE BIRD STRIKE</small>';
    cap.textContent = SILENCE_CAPTIONS[0];
    for (var s = 1; s <= secs; s++) {
      pips.children[s - 1].classList.add('rolling');
      slotSpin(rolls[s - 1] || 0, rushing ? 0 : Math.round(per * 0.85));
      await new Promise(function (res) { var h = setTimeout(res, rushing ? 70 : per); tick = function () { clearTimeout(h); res(); }; });
      tick = null;
      clock.innerHTML = '0:' + (s < 10 ? '0' : '') + s + '<small>SINCE BIRD STRIKE</small>';
      var pip = pips.children[s - 1];
      pip.classList.remove('rolling'); pip.classList.add('on');
      if (!rushing && s % Math.max(1, Math.round(3800 / per)) === 0) cap.textContent = SILENCE_CAPTIONS[(s / Math.round(3800 / per)) % SILENCE_CAPTIONS.length | 0];
      var x = rolls[s - 1] || 0;
      slot.classList.add('landed'); if (x > 0) slot.classList.add('hit');
      if (x > 0) {
        sum += x;
        pip.classList.add('hit'); pip.textContent = '$';
        addRoundWin(x);
        paidEl.innerHTML = 'SILENCE PAYS <b>' + fmt(cents(x)) + '</b><small>AT 0:' + (s < 10 ? '0' : '') + s + (sum > x ? ' · TOTAL ' + fmt(cents(sum)) : '') + '</small>';
        paidEl.className = 'paid'; void paidEl.offsetWidth; paidEl.className = 'paid show' + (x >= 25 ? ' big' : '');
        SND.bell(); SND.win(x >= 10); sparks(x >= 25 ? 40 : 16);
        if (!rushing) { /* the clock keeps running: the pay stays on screen */ }
        else await new Promise(function (r) { setTimeout(r, 650); });
      } else if (!rushing) SND.clock();
    }
    skipWaiters = skipWaiters.filter(function (f) { return f !== rush; });
    if (sum > 0) await wait(1400, false);
    SND.ambience(false);
    box.hidden = true;
    stage.classList.remove('silent');
    return sum;
  }

  // Sully walks across the reels, stops, faces the first officer's seat,
  // and asks. The line starts the Glide.
  // Bird Strike: no spotlight (that is saved for Captain Collect). He
  // hurries in, stops, looks up at the birds, turns to you and shrugs.
  async function sullyWalkOn() {
    var token = ++sullyToken;
    sullyReset(); sullyEl.classList.remove('hero');
    sullyPlace(-15, 0);
    void sullyEl.offsetWidth;
    await sullyWalk(40, C.timing.sullyWalk, token); // measured pace: not turbo'd
    if (token !== sullyToken) return;
    sullyEl.classList.add('lookup');
    SND.goose();
    await wait(800, false);
    sullyEl.classList.remove('lookup');
    sullyEl.classList.add('shrug');
    await sullySay(pickLine('birdStrike'), C.timing.sullyLineHold, token);
    if (token !== sullyToken) return;
    sullyEl.classList.remove('shrug');
    // He walks off before the Glide builds its board, so nothing else is
    // competing with his exit.
    await sullyExit(token);
  }

  /* ============================================================ GLIDE */
  // Glide board cells are diff-rendered: a cell is only redrawn when what
  // it shows changes, so locked planes never flicker or reload.
  function gkey(c) { return c ? c.type + '|' + (c.jp || '') + '|' + (c.effect || '') + '|' + (c.jp ? '' : fmtX(c.value || 0)) : ''; }
  function setGCell(i, c, cls) {
    var el = board.children[i], key = gkey(c);
    el.classList.remove('landed', 'bump', 'rolling');
    if (el._key !== key) {
      el._key = key; el._cell = c;
      if (!c) { el.className = 'gcell empty'; el.innerHTML = ''; el.setAttribute('data-fx', ''); if (cls) { void el.offsetWidth; el.classList.add(cls); } return el; }
      el.className = 'gcell';
      el.innerHTML = ART.cell(c.type, c, fmtX);
    }
    el.setAttribute('data-fx', c && c.type === 'HUDSON' ? (c.effect || '') : c && c.type === 'GOLD' ? 'JACKPOT' : '');
    if (cls) { void el.offsetWidth; el.classList.add(cls); }
    return el;
  }
  // An empty Glide position spins like a little reel of its own: planes,
  // rivers and blanks scroll past until it stops.
  var GSPIN_N = 5;
  function spinItem() {
    var r = Math.random();
    if (r < 0.42) return '<div class="gitem"></div>';
    if (r < 0.88) return '<div class="gitem">' + ART.cell('PLANE', { value: [1, 2, 3, 5, 10][Math.floor(Math.random() * 5)] }, fmtX) + '</div>';
    if (r < 0.96) return '<div class="gitem">' + ART.cell('HUDSON', { effect: ['DOUBLE', 'UPGRADE', 'COLLECT'][Math.floor(Math.random() * 3)] }, fmtX) + '</div>';
    return '<div class="gitem">' + ART.cell('PLANE', { jp: 'MINI' }, fmtX) + '</div>';
  }
  function startGSpin(i) {
    var el = board.children[i], items = [];
    for (var k = 0; k < GSPIN_N; k++) items.push(spinItem());
    items.push(items[0]);
    el._key = 'spin';
    el.className = 'gcell spinning';
    el.innerHTML = '<div class="gspin"><div class="gstrip" style="animation-duration:' + (S.settings.turbo ? 0.26 : 0.38).toFixed(2) + 's;animation-delay:-' + Math.random().toFixed(2) + 's">' + items.join('') + '</div></div>';
  }
  function renderGlide(cells, opts) {
    opts = opts || {};
    if (board.children.length !== 15) {
      board.innerHTML = '';
      for (var i = 0; i < 15; i++) { var d = document.createElement('div'); d.className = 'gcell empty'; board.appendChild(d); }
    }
    cells.forEach(function (c, i) {
      board.children[i].classList.remove('hudson-src', 'gold-src', 'collect');
      setGCell(i, c, opts.landed && opts.landed.indexOf(i) >= 0 ? 'landed' : null);
    });
  }
  var shownWinAll = 0; // Win All amounts already shown to the player
  function glideOnBoardX(st) { return E.creditSum(st) + st.winAllX + st.jackpots.reduce(function (s, j) { return s + j.x; }, 0); }
  function updateGlideHud(st, shown) {
    if (st.respins == null) { shown = st.cells; st = hudSt; if (!st) return; } // from E_shown
    hudSt = st;
    var dots = $('respinDots').children;
    for (var i = 0; i < dots.length; i++) dots[i].classList.toggle('on', i < st.respins);
    var cells = shown || st.cells;
    $('glideLocked').textContent = cells.filter(function (c) { return c; }).length;
    var jpLabels = cells.filter(function (c) { return c && c.jp; }).length;
    var x = shown ? cells.reduce(function (a, c) { return a + (c && !c.jp ? c.value || 0 : 0); }, 0) + shownWinAll : glideOnBoardX(st);
    $('glideTotal').textContent = fmt(cents(x)) + (jpLabels ? ' +' + jpLabels + ' JP' : '');
  }

  async function runGlide(st) {
    setPhase('glide');
    stage.classList.remove('frozen');
    stage.classList.add('glide', 'banner-top'); $('winBanner').classList.add('top');
    reelsEl.hidden = true; board.hidden = false; $('glideHud').hidden = false;
    shownWinAll = st.winAllX;
    glideCollected = 0;
    var initial = st.cells.map(function (c, i) { return c ? i : -1; }).filter(function (i) { return i >= 0; });
    renderGlide(st.cells, { landed: initial });
    updateGlideHud(st);
    SND.lock();
    var hide = titleCard('GLIDE MODE', 'HOLD & SPIN · FILL THE BOARD FOR THE HERO JACKPOT', 'blue');
    await wait(T(C.timing.featureIntro));
    hide();
    SND.ambience(true, 0.35); // engines out: wind over the airframe under the respins
    SND.music('glide', 0.4);
    var alt = 2800;
    while (!st.done) {
      var empty = [];
      for (var i = 0; i < 15; i++) if (!st.cells[i]) { empty.push(i); startGSpin(i); }
      SND.respin();
      board.classList.toggle('last-respin', st.respins === 1);
      board.classList.add('scan');
      respinCall(st.respins);
      // Suspense: the last respin, or a board one or two spots from full.
      var near = empty.length <= 2, tense = st.respins === 1 || near;
      if (tense) {
        stage.classList.add('rumble'); SND.drumroll();
        if (near) banner(empty.length === 1 ? 'ONE SPOT FROM THE HERO JACKPOT' : 'TWO SPOTS FROM THE HERO JACKPOT', 'FILL THE BOARD AND THE ENGINES RESTART');
        else banner('LAST RESPIN', 'ANYTHING THAT LANDS RESETS THE RESPINS TO ' + C.glide.respins);
      }
      await wait(T(C.timing.glideRespin) + (tense ? T(1300) : 0));
      var ev = E.glideStep(st, ctx);
      board.classList.remove('scan');
      // The empty positions stop one by one, reel by reel; whatever lands
      // appears as its position stops. One or two positions, picked at
      // random (landing or not), are held back to stop last and slowly.
      var order = empty.slice(), teases = [], nTease = Math.min(order.length, tense ? 2 : (Math.random() < 0.7 ? 1 : 0));
      for (var tq = 0; tq < nTease; tq++) teases.push(order.splice(Math.floor(Math.random() * order.length), 1)[0]);
      order = order.concat(teases);
      for (var q = 0; q < order.length; q++) {
        var idx = order[q], c = ev.before[idx];
        if (teases.indexOf(idx) >= 0) await teaseCell(idx, !!c);
        if (c) {
          setGCell(idx, c, 'landed'); updateGlideHud(st, ev.before);
          if (teases.indexOf(idx) >= 0) { SND.boom(); sparks(14); }
          if (!c.jp && c.type === 'PLANE') popText(board.children[idx], '+' + fmtX(c.value || 0), 'gold');
          if (c.type === 'HUDSON' || c.type === 'GOLD' || c.jp) await specialLanding(idx, c);
          else { SND.lock(); await wait(T(C.timing.glideLandHold * 0.55), false); }
        } else {
          setGCell(idx, null, 'thud'); SND.tick();
          if (teases.indexOf(idx) >= 0) goAround(idx);
          if (ev.mayday.indexOf(idx) >= 0) {
            var el = board.children[idx];
            el.insertAdjacentHTML('beforeend', '<div class="mayday-ghost">' + ART.cell('MAYDAY') + '</div>');
            el.classList.add('mayday-flash');
            setTimeout(function (e) { e.classList.remove('mayday-flash'); var g = e.querySelector('.mayday-ghost'); if (g) g.remove(); }.bind(null, el), 2400);
            SND.mayday(); pulse($('respinDots').parentNode);
            banner('MAYDAY CALL', 'THE RADIO CALL FOR HELP KEEPS THE GLIDE ALIVE');
            await stamp('MAYDAY!', 'RESPINS RESET TO ' + C.glide.respins, 'red', T(1400));
            banner(null);
          } else await wait(T(tense ? 420 : 110), false);
        }
      }
      board.classList.remove('last-respin');
      if (tense) {
        stage.classList.remove('rumble'); banner(null);
        if (ev.landed.length || ev.mayday.length) { SND.boom(); flashShake(); } else SND.deflate();
      }
      updateGlideHud(st, ev.before); // rivers have not acted yet
      await wait(T(ev.landed.length || ev.mayday.length ? C.timing.glideLandHold : C.timing.glideEmptyHold));
      for (var m = 0; m < ev.mods.length; m++) {
        var mod = ev.mods[m], src = board.children[mod.idx];
        if (mod.kind === 'hudson') {
          await hudsonEffect(mod, src);
        } else {
          await goldEffect(mod);
          renderGlide(mod.after);
        }
        updateGlideHud(st, mod.after);
        await wait(T(1200));
      }
      alt = Math.max(150, alt * 0.84);
      setAltitude(alt, true);
      updateMeters();
    }
    var fin = E.glideFinish(st, ctx);
    banner(null); stage.classList.remove('banner-top'); $('winBanner').classList.remove('top');
    SND.ambience(false);
    updateMeters();
    await glideCollect(st, fin);
    SND.music(null, 1.5);
    if (fin.full) await flyaway(fin); else await landing(fin);
    // Back to the reels for the next flight (one more rehearsal).
    board.hidden = true; $('glideHud').hidden = true; reelsEl.hidden = false;
    stage.classList.remove('glide', 'frozen');
    S.rehearsal++; setRehearsal();
    setAltitude(0); setPhase('takeoff');
    SND.engine(0.35);
    SND.music(musicBed, 1.5);
    if (fin.totalX - glideCollected > 1e-9) addRoundWin(fin.totalX - glideCollected);
    save();
    inFeature = Math.max(0, inFeature - 1);
    return fin.totalX;
  }

  // Respin countdown: a big numeral over the board as each respin starts.
  function respinCall(left) {
    var host = board.parentNode, el = document.createElement('div');
    el.className = 'respin-call' + (left === 1 ? ' last' : '');
    el.innerHTML = '<b>' + left + '</b><small>' + (left === 1 ? 'LAST RESPIN' : 'RESPINS LEFT') + '</small>';
    host.appendChild(el);
    if (left <= 2) SND.heart();
    setTimeout(function () { el.remove(); }, 1100);
  }
  // A held-back position: it glows, its spin slows, a riser builds...
  async function teaseCell(idx) {
    var el = board.children[idx], strip = el.querySelector('.gstrip');
    el.classList.add('tease');
    if (strip) strip.style.animationDuration = (S.settings.turbo ? 0.5 : 0.8) + 's';
    SND.riser();
    await wait(T(auto ? 450 : 700), false);
    el.classList.remove('tease');
  }
  // ...and when nothing lands there, a plane goes around: it sweeps across
  // the position and climbs away.
  function goAround(idx) {
    var el = board.children[idx], g = document.createElement('div');
    g.className = 'ga-jet'; g.innerHTML = ART.miniJet();
    el.appendChild(g); el.classList.add('miss');
    SND.jetpass();
    setTimeout(function () { g.remove(); el.classList.remove('miss'); }, 950);
  }

  // A feature symbol lands on the Glide board: it gets its own hit, and a
  // line underneath says what it is and what it is about to do.
  async function specialLanding(idx, c) {
    var el = board.children[idx];
    el.classList.add('special-land');
    setTimeout(function () { el.classList.remove('special-land'); }, 1800);
    if (c.type === 'GOLD') { SND.land(3); flashShake(); banner('JACKPOT HUDSON!', 'WIN ALL: EVERY VALUE ON THE BOARD PAYS, PLUS A JACKPOT'); }
    else if (c.type === 'HUDSON') { SND.land(2); banner(HUD_KIND[c.effect].name + '!', HUD_KIND[c.effect].land); }
    else { SND.land(1); SND.jackpot(); banner(C.jackpots[c.jp].name + ' JACKPOT PLANE', 'LOCKED IN. THE JACKPOT PAYS WHEN THE GLIDE ENDS'); }
    await wait(T(1500), false);
    banner(null);
  }
  function boardX(cells) { return cells.reduce(function (a, c) { return a + (c && !c.jp ? c.value || 0 : 0); }, 0); }
  function shownCells() { var out = []; for (var i = 0; i < 15; i++) out.push(board.children[i]._cell || null); return out; }
  function addBadge(el, label, cls) {
    var old = el.querySelector('.collect-badge'); if (old) old.remove();
    var b = document.createElement('div');
    b.className = 'collect-badge ' + (cls || '');
    b.innerHTML = '<small>' + esc(label) + '</small><b>' + fmt(0) + '</b>';
    el.appendChild(b);
    return b;
  }

  /* JACKPOT HUDSON · WIN ALL: the river says what it does, then every value
   * on the board sends its coins into it, one at a time, while a counter on
   * the river adds them up. The total lands as one hit (it is paid at the
   * end with everything else, and the values stay on the board), then the
   * jackpot it carries flies in from the meter. */
  async function goldEffect(mod) {
    var src = board.children[mod.idx], sp = centerOf(src);
    src.classList.add('gold-src');
    board.classList.add('dim-mod');
    SND.gold(); sparks(24);
    var hide = callout('WIN ALL', 'JACKPOT HUDSON: EVERY VALUE ON THE BOARD PAYS', 'ruby');
    await wait(T(1800), false);
    hide();
    var badge = addBadge(src, 'WIN ALL', 'gold'), amt = badge.querySelector('b'), run = 0, feeders = [];
    for (var f = 0; f < 15; f++) { var fc = mod.after[f]; if (f !== mod.idx && fc && !fc.jp && fc.value) feeders.push(f); }
    banner('JACKPOT HUDSON · WIN ALL', 'EVERY VALUE PAYS, AND STAYS ON THE BOARD TO PAY AGAIN');
    for (var q = 0; q < feeders.length; q++) {
      var tel = board.children[feeders[q]], v = mod.after[feeders[q]].value;
      tel.classList.add('target');
      popText(tel, '+' + fmtX(v), 'gold');
      SND.coin();
      await flyCoins(centerOf(tel), sp, 7, '', T(460));
      var b0 = run; run += v;
      pulse(badge);
      await countUp(amt, cents(run), T(240), cents(b0), 'meter');
      tel.classList.remove('target');
    }
    amt.textContent = fmt(cents(mod.x));
    shownWinAll += mod.x;
    badge.classList.add('done');
    SND.boom(); sparks(34);
    await stamp('WIN ALL ' + fmt(cents(mod.x)), feeders.length + (feeders.length === 1 ? ' VALUE' : ' VALUES') + ' COLLECTED AND ADDED TO YOUR FEATURE WIN', 'gold', T(1900));
    // ...and the jackpot it carries.
    var jpEl = $('jp-' + mod.tier);
    updateMeters(mod.tier); SND.jackpot();
    jpEl.classList.add('won');
    setTimeout(function () { jpEl.classList.remove('won'); }, 4000);
    await flyCoins(centerOf(jpEl), sp, 14, '', T(800));
    badge.querySelector('small').textContent = 'WIN ALL + ' + jpName(mod.tier);
    await stamp(jpName(mod.tier) + ' JACKPOT', '+' + fmt(cents(mod.jx)) + ' FROM THE JACKPOT HUDSON', 'gold', T(1800));
    board.classList.remove('dim-mod');
    banner(null);
  }

  /* HUDSON RIVERS. Each kind has its own colour and its own moment:
   *   BLUE x2       the river shoots a beam at every value; each one doubles.
   *   SILVER UPGRADE  a wheel spins up over the board; the amount it lands on
   *                 flies to every value and is added to it.
   *   GOLD COLLECT  every value on the board takes off and flies straight
   *                 into your WIN meter (they stay on the board, too). */
  var HUD_KIND = {
    DOUBLE:  { name: 'BLUE HUDSON',   word: 'x2',      cls: 'blue',   land: 'x2: EVERY VALUE DOUBLES WHEN THIS RESPIN ENDS' },
    UPGRADE: { name: 'SILVER HUDSON', word: 'UPGRADE', cls: 'silver', land: 'SPINS THE UPGRADE WHEEL WHEN THIS RESPIN ENDS' },
    COLLECT: { name: 'GOLD HUDSON',   word: 'COLLECT', cls: 'gold',   land: 'COLLECTS EVERY VALUE WHEN THIS RESPIN ENDS' }
  };
  async function hudsonEffect(mod, src) {
    var K = HUD_KIND[mod.effect], boardBefore = boardX(shownCells());
    setGCell(mod.idx, mod.after[mod.idx], 'bump');
    src = board.children[mod.idx];
    src.classList.add('hudson-src');
    board.classList.add('dim-mod');
    SND.hudson(); sparks(16);
    // Credit values the river acts on (Gold collects its own value too).
    var targets = [];
    for (var b = 0; b < 15; b++) { var c = mod.after[b]; if (c && !c.jp && c.value && (b !== mod.idx || mod.effect === 'COLLECT')) targets.push(b); }
    if (mod.effect === 'DOUBLE') await blueDouble(mod, src, targets);
    else if (mod.effect === 'UPGRADE') await silverUpgrade(mod, src, targets);
    else await goldCollect(mod, src, targets);
    board.classList.remove('dim-mod');
    board.children[mod.idx].classList.add('hudson-src');
    var boardAfter = boardX(mod.after);
    if (mod.effect !== 'COLLECT' && boardAfter > boardBefore) {
      pulse($('glideTotal').parentNode);
      SND.win(true);
      await stamp('BOARD ' + fmt(cents(boardAfter)), 'WAS ' + fmt(cents(boardBefore)) + ', ' + K.word + ' ADDED ' + fmt(cents(boardAfter - boardBefore)), K.cls, T(1700));
    }
  }
  // A beam from point a to point b (stage coordinates).
  function beam(a, b, cls) {
    var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.sqrt(dx * dx + dy * dy), el = document.createElement('div');
    el.className = 'beam ' + (cls || '');
    el.style.width = len.toFixed(1) + 'px';
    el.style.transform = 'translate(' + a[0].toFixed(1) + 'px,' + a[1].toFixed(1) + 'px) rotate(' + (Math.atan2(dy, dx) * 180 / Math.PI).toFixed(2) + 'deg)';
    stage.appendChild(el);
    setTimeout(function () { el.remove(); }, 600);
  }
  // Blue: one shot per value, nearest first, each a little higher in pitch.
  async function blueDouble(mod, src, targets) {
    var hide = callout('x2', 'BLUE HUDSON: EVERY VALUE ON THE BOARD DOUBLES', 'blue');
    await wait(T(1300), false);
    hide();
    var sp = centerOf(src);
    targets.sort(function (p, q) { var a = centerOf(board.children[p]), b = centerOf(board.children[q]); return Math.hypot(a[0] - sp[0], a[1] - sp[1]) - Math.hypot(b[0] - sp[0], b[1] - sp[1]); });
    for (var t = 0; t < targets.length; t++) {
      var tel = board.children[targets[t]];
      pulse(src); SND.zap();
      beam(sp, centerOf(tel), 'blue');
      await wait(T(150), false);
      setGCell(targets[t], mod.after[targets[t]], 'bump');
      tel = board.children[targets[t]];
      tel.classList.remove('zapped'); void tel.offsetWidth; tel.classList.add('zapped');
      popText(tel, 'x2', 'blue big');
      SND.coinStep(t);
      updateGlideHud(E_shown(mod.after, targets.slice(0, t + 1)));
      await wait(T(Math.max(140, 300 - t * 14)), false);
    }
    board.querySelectorAll('.zapped').forEach(function (e) { e.classList.remove('zapped'); });
  }
  // Silver: the upgrade wheel. Mostly small amounts, a few big ones.
  var UPG_FACES = [1, 2, 3, 1, 5, 2, 10, 1, 3, 2, 25, 5];
  async function silverUpgrade(mod, src, targets) {
    var host = board.parentNode, n = UPG_FACES.length, seg = 360 / n, R = 100, faces = '';
    var hits = []; UPG_FACES.forEach(function (x, i) { if (x === mod.add) hits.push(i); });
    var land = hits.length ? hits[Math.floor(Math.random() * hits.length)] : 0;
    UPG_FACES.forEach(function (x, i) {
      var a0 = (i * seg - 90 - seg / 2) * Math.PI / 180, a1 = ((i + 1) * seg - 90 - seg / 2) * Math.PI / 180;
      var big = x >= 10;
      var lbl = '+' + fmtWhole(x);
      faces += '<path d="M0 0 L' + (R * Math.cos(a0)).toFixed(2) + ' ' + (R * Math.sin(a0)).toFixed(2) + ' A' + R + ' ' + R + ' 0 0 1 ' + (R * Math.cos(a1)).toFixed(2) + ' ' + (R * Math.sin(a1)).toFixed(2) + 'Z" fill="' + (big ? 'url(#uw-g)' : i % 2 ? 'url(#uw-a)' : 'url(#uw-b)') + '" stroke="#2b3446" stroke-width="1.2"/>' +
        // Labels run along the wedge, from the rim toward the hub.
        '<text transform="rotate(' + (i * seg) + ') translate(0 -' + (R * 0.62) + ') rotate(90)" text-anchor="middle" dominant-baseline="middle" font-size="' + fitText(lbl, 17, 52).toFixed(1) + '" font-weight="900" fill="' + (big ? '#3a2205' : '#1b2233') + '">' + esc(lbl) + '</text>';
    });
    var el = document.createElement('div');
    el.className = 'uwheel';
    el.innerHTML = '<div class="uw-panel"><div class="uw-title">SILVER HUDSON · UPGRADE</div>' +
      '<div class="uw-wheel"><div class="uw-rot"><svg viewBox="-110 -110 220 220"><defs>' +
      '<radialGradient id="uw-a"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#b9c5d6"/></radialGradient>' +
      '<radialGradient id="uw-b"><stop offset="0" stop-color="#e3e9f2"/><stop offset="1" stop-color="#8d9ab0"/></radialGradient>' +
      '<radialGradient id="uw-g"><stop offset="0" stop-color="#fff4c2"/><stop offset="1" stop-color="#e2a83a"/></radialGradient></defs>' +
      '<circle r="108" fill="#2b3446" stroke="#eef3fa" stroke-width="3"/>' + faces + '</svg></div>' +
      '<div class="uw-hub"></div><div class="uw-ptr"></div></div>' +
      '<div class="uw-msg">WHATEVER IT LANDS ON IS ADDED TO EVERY VALUE</div></div>';
    host.appendChild(el);
    var rot = el.querySelector('.uw-rot'), msg = el.querySelector('.uw-msg');
    SND.upgrade();
    await wait(T(700), false);
    var target = 360 * 4 - land * seg + rand(-seg * 0.3, seg * 0.3), last = 0, dur = T(auto ? 2400 : 3200), slowed = false;
    await tween(dur, function (f) {
      var e = 1 - Math.pow(1 - f, 3.2), ang = target * e;
      rot.style.transform = 'rotate(' + ang.toFixed(2) + 'deg)';
      var k = Math.floor((ang + seg / 2) / seg);
      if (k !== last) { last = k; SND.wheelTick(); }
      if (!slowed && f > 0.6) { slowed = true; SND.riser(); }
    });
    rot.style.transform = 'rotate(' + (360 * 4 - land * seg) + 'deg)';
    el.classList.add('landed');
    SND.boom(); sparks(20);
    msg.innerHTML = '<b>+' + esc(fmtX(mod.add)) + '</b> TO EVERY VALUE';
    await wait(T(1100), false);
    // The amount flies from the wheel to each value in turn.
    var from = centerOf(el.querySelector('.uw-hub')), jobs = [];
    el.classList.add('out');
    targets.forEach(function (ti, t) {
      jobs.push(wait(T(130) * t, false).then(function () {
        return flyChip(from, centerOf(board.children[ti]), '+' + fmtX(mod.add), T(520));
      }).then(function () {
        setGCell(ti, mod.after[ti], 'bump');
        popText(board.children[ti], '+' + fmtX(mod.add), 'silver');
        SND.lock(); SND.coinStep(t);
        updateGlideHud(E_shown(mod.after, targets.slice(0, t + 1)));
      }));
    });
    await Promise.all(jobs);
    el.remove();
    await wait(T(300), false);
  }
  // A value chip flies from a to b (stage coordinates).
  function flyChip(a, b, label, dur) {
    return new Promise(function (done) {
      var c = document.createElement('div');
      c.className = 'value-chip'; c.textContent = label;
      stage.appendChild(c);
      if (!c.animate) { c.remove(); done(); return; }
      var lift = -50 - Math.random() * 40;
      c.animate([
        { transform: 'translate(' + a[0] + 'px,' + a[1] + 'px) translate(-50%,-50%) scale(.6)', opacity: 0 },
        { transform: 'translate(' + ((a[0] + b[0]) / 2) + 'px,' + ((a[1] + b[1]) / 2 + lift) + 'px) translate(-50%,-50%) scale(1.15)', opacity: 1, offset: 0.5 },
        { transform: 'translate(' + b[0] + 'px,' + b[1] + 'px) translate(-50%,-50%) scale(.9)', opacity: 1 }
      ], { duration: dur, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'both' }).onfinish = function () { c.remove(); done(); };
    });
  }
  // Gold: every value takes off and flies into the WIN meter, paid now.
  async function goldCollect(mod, src, targets) {
    var hide = callout('COLLECT', 'GOLD HUDSON: EVERY VALUE ON THE BOARD PAYS NOW', 'gold');
    SND.gold();
    await wait(T(1300), false);
    hide();
    banner('GOLD HUDSON · COLLECT', 'EVERY VALUE PAYS NOW, AND STAYS ON THE BOARD TO PAY AGAIN');
    var win = $('winVal'), wp = centerOf(win), run = 0, jobs = [];
    targets.forEach(function (ti, t) {
      var v = mod.after[ti].value, tel = board.children[ti];
      jobs.push(wait(T(170) * t, false).then(function () {
        tel.classList.add('target');
        popText(tel, fmtX(v), 'gold');
        SND.jetpass();
        return flyPlane(centerOf(tel), wp, fmtX(v), T(820));
      }).then(function () {
        tel.classList.remove('target');
        run += v; glideCollected += v;
        addRoundWin(v); pulse(win.parentNode); SND.coinStep(t);
      }));
    });
    await Promise.all(jobs);
    SND.boom(); sparks(30);
    await stamp('COLLECTED ' + fmt(cents(mod.x)), (targets.length === 1 ? 'ONE VALUE' : targets.length + ' VALUES') + ' PAID TO YOUR WIN, AND THEY STAY ON THE BOARD', 'gold', T(1800));
    banner(null);
  }
  // HUD helper while a river sweeps: values already updated count as after.
  var hudSt = null;
  function E_shown(after, doneIdx) {
    var cells = [];
    for (var i = 0; i < 15; i++) cells.push(doneIdx.indexOf(i) >= 0 ? after[i] : (board.children[i]._cell || after[i]));
    return { cells: cells };
  }

  // End of the Glide: every position is collected one at a time, left to
  // right, into the WIN meter; jackpot planes stop for their jackpot.
  var glideCollected = 0;
  async function glideCollect(st, fin) {
    var hide = callout('COLLECT', fin.locked + ' OF 15 POSITIONS LOCKED', 'blue');
    await wait(T(1300), false);
    hide();
    var ft = $('featureTotal'), amt = ft.querySelector('b'), lbl = ft.querySelector('small');
    lbl.textContent = 'FEATURE WIN'; amt.textContent = fmt(0);
    ft.className = 'feature-total'; ft.hidden = false; void ft.offsetWidth; ft.classList.add('show');
    var jpQueue = fin.jackpots.filter(function (j) { return j.source === 'plane'; });
    var run = 0, n = 0;
    // What Gold Hudsons already paid starts the total (it is in WIN already).
    if (fin.collectX) {
      lbl.textContent = 'GOLD HUDSON · COLLECTED';
      await countUp(amt, cents(fin.collectX), T(700), 0, 'meter');
      run = fin.collectX;
      await wait(T(500), false);
      lbl.textContent = 'FEATURE WIN';
    }
    var bump = function () { ft.classList.remove('tick'); void ft.offsetWidth; ft.classList.add('tick'); };
    for (var i = 0; i < 15; i++) {
      var c = st.cells[i];
      if (!c || c.type === 'GOLD') continue; // Jackpot Hudsons pay their Win All below
      var el = board.children[i];
      el.classList.remove('hudson-src', 'gold-src');
      void el.offsetWidth; el.classList.add('collect');
      var x = 0;
      if (c.jp) {
        var j = jpQueue.shift(); x = j ? j.x : 0;
        toast(C.jackpots[c.jp].name + ' JACKPOT · ' + fmt(cents(x)), '', 1800);
        SND.jackpot(); updateMeters(c.jp);
      } else { x = c.value || 0; SND.coinStep(n); }
      popText(el, '+' + (c.jp ? fmt(cents(x)) : fmtX(x)), 'gold');
      flyCoins(centerOf(el), centerOf(amt), c.jp ? 10 : 5, '', T(480));
      var before = run;
      run += x; n++;
      glideCollected += x;
      addRoundWin(x);
      $('glideTotal').textContent = fmt(cents(run));
      await wait(T(400), false);
      bump();
      await countUp(amt, cents(run), T(c.jp ? 900 : 260), cents(before), 'meter');
      await wait(T(c.jp ? 900 : Math.max(60, 220 - n * 12)), false);
    }
    // Jackpot Hudson Win All and its jackpots join the total too.
    var extras = [];
    if (fin.winAllX) extras.push(['JACKPOT HUDSON · WIN ALL', fin.winAllX]);
    fin.jackpots.forEach(function (j) { if (j.source === 'gold') extras.push([C.jackpots[j.tier].name + ' JACKPOT', j.x]); });
    var golds = []; for (var gi = 0; gi < 15; gi++) if (st.cells[gi] && st.cells[gi].type === 'GOLD') golds.push(board.children[gi]);
    for (var e = 0; e < extras.length; e++) {
      lbl.textContent = extras[e][0]; SND.gold(); sparks(20);
      if (golds.length) { golds.forEach(function (g) { g.classList.add('collect'); }); flyCoins(centerOf(golds[0]), centerOf(amt), 12, '', T(600)); }
      var b0 = run; run += extras[e][1]; glideCollected += extras[e][1]; addRoundWin(extras[e][1]);
      bump(); await countUp(amt, cents(run), T(1200), cents(b0), 'meter');
      await wait(T(700), false);
    }
    // The total, held big in the centre.
    lbl.textContent = fin.full ? 'FULL BOARD · FEATURE WIN' : 'FEATURE WIN';
    ft.classList.add('final'); SND.boom(); SND.win(true); sparks(40); flashShake();
    board.querySelectorAll('.gcell').forEach(function (g, k) { if (g._cell) setTimeout(function () { g.classList.remove('collect'); void g.offsetWidth; g.classList.add('collect'); }, k * 30); });
    board.querySelectorAll('.collect-badge').forEach(function (b) { b.remove(); });
    await wait(T(2600), 'always');
    ft.classList.remove('show', 'final');
    await wait(300, false);
    ft.hidden = true;
  }

  function breakdown(fin) {
    var lines = [['Plane values', fin.creditsX]];
    if (fin.collectX) lines.push(['Gold Hudson collects', fin.collectX]);
    if (fin.winAllX) lines.push(['Jackpot Hudson Win All', fin.winAllX]);
    fin.jackpots.forEach(function (j) { lines.push([C.jackpots[j.tier].name + ' jackpot', j.x]); });
    return lines;
  }

  async function landing(fin) {
    setPhase('hudson');
    SND.chime();
    var hide = titleCard('BRACE FOR IMPACT', '15:30:41 · CABIN ANNOUNCEMENT', 'red');
    await wait(T(1600));
    hide();
    setTimeout(function () { SND.landing(); }, T(C.timing.landingCinema) * 0.55); // ferries arrive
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
    await summary('HERO JACKPOT', 'ENGINES RESTORED · THE FLY-AWAY IS FICTION; EVERYTHING ELSE HAPPENED', fin.totalX, breakdown(fin), 'flyaway');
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
  // Rolls a money display up to toCents with coin ticks. onStep(cents)
  // lets a celebration react as the amount climbs. A tap finishes it.
  async function countUp(el, toCents, ms, fromCents, kind, onStep) {
    var t0 = performance.now(), done = false, from = fromCents || 0, lastTick = 0;
    var waiter = function () { done = true; };
    waiter.always = true;
    skipWaiters.push(waiter);
    while (!done) {
      var now = performance.now(), f = Math.min(1, (now - t0) / Math.max(1, ms));
      var v = Math.round(from + (toCents - from) * (kind === 'meter' ? f : 1 - Math.pow(1 - f, 1.6)));
      el.textContent = fmt(v);
      if (onStep) onStep(v);
      if (f >= 1) break;
      if (now - lastTick > 85) { lastTick = now; SND.coin(); }
      await nextFrame();
    }
    skipWaiters = skipWaiters.filter(function (f) { return f !== waiter; });
    el.textContent = fmt(toCents);
    if (onStep) onStep(toCents);
  }
  async function celebrate(x, label, sub, lines, lineCat) {
    var tier = tierFor(x);
    var el = $('celebrate');
    el.innerHTML = '<div class="tier">' + esc(tier && !label ? 'WIN' : (label || 'WIN')) + '</div>' +
      (tier && label ? '<div class="sub tierlbl" style="color:var(--gold-2)"></div>' : '') +
      '<div class="amt">$0.00</div>' + (sub ? '<div class="sub">' + esc(sub) + '</div>' : '') +
      (lines ? '<table class="kv" style="max-width:420px;margin-top:12px">' + lines.map(function (l) { return '<tr><td>' + esc(l[0]) + '</td><td>' + fmt(cents(l[1])) + '</td></tr>'; }).join('') + '</table>' : '') +
      '<div class="hint">SPACE / TAP TO CONTINUE</div>';
    el.hidden = false;
    var big = tier ? C.winTiers.indexOf(tier) : -1;
    var prevMusic = SND.musicNow();
    if (big >= 0) SND.music('big', 0.3);
    SND.win(true);
    var token = null;
    if (lineCat) {
      // Measure the panel at its widest (final amount and label) so he can
      // stand clear of every word of it.
      var amtEl = el.querySelector('.amt'), headEl = el.querySelector('.tier'), subLbl = el.querySelector('.tierlbl'), h0 = headEl.textContent;
      var spot = sullyBeside(el, function () {
        amtEl.textContent = fmt(cents(x));
        if (tier && !label) headEl.textContent = C.winTiers[C.winTiers.length - 1].label;
        if (subLbl) subLbl.textContent = C.winTiers[C.winTiers.length - 1].label;
      }, function () { amtEl.textContent = fmt(0); headEl.textContent = h0; if (subLbl) subLbl.textContent = ''; });
      token = sullyEnter(spot.pct, lineCat, spot.fromRight, false, spot);
    }
    el.onclick = skip;
    // Escalating celebration: the label climbs BIG -> MEGA -> MIRACLE as the
    // amount passes each threshold, with a coin shower each time.
    var shown = -1, head = el.querySelector('.tier'), bet0 = bet();
    var shower = setInterval(function () { if (shown >= 0) sparks(6 + shown * 6); }, 420);
    el.classList.remove('lvl0', 'lvl1', 'lvl2');
    await countUp(el.querySelector('.amt'), cents(x), T(big >= 0 ? 3200 + big * 2600 : 1800), 0, null, function (v) {
      for (var k = C.winTiers.length - 1; k > shown; k--) {
        if (v >= C.winTiers[k].min * bet0) {
          shown = k;
          if (!label) head.textContent = C.winTiers[k].label;
          else { var sub = el.querySelector('.tierlbl'); if (sub) sub.textContent = C.winTiers[k].label; }
          el.classList.add('lvl' + k);
          SND.fanfare(); sparks(30 + k * 25);
          if (k >= 1) { stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake'); }
          break;
        }
      }
    });
    clearInterval(shower);
    if (big >= 1) sparks(40);
    await wait(S.settings.turbo || auto ? 900 : 2600, 'always');
    el.hidden = true; el.onclick = null;
    if (big >= 0) SND.music(prevMusic, 1);
    if (token) token.then(function (t) { sullyExit(t, spot && spot.fromRight ? true : false); });
  }
  function summary(title, sub, x, lines, lineCat) { return celebrate(x, title, sub, lines, lineCat); }

  /* ============================================================ FREE SPINS
   * "Cleared for takeoff": expanding x2 wilds; geese still fly here, so a
   * Bird Strike can interrupt free spins and play the full Glide. */
  // reelSet: 'freeBuy' for a bought round (see config.reels.freeBuy).
  async function freeSpins(count, script, title, reelSet) {
    inFeature++;
    stage.classList.add('free');
    $('fsHud').hidden = false;
    var left = count, total = 0, played = 0;
    $('fsLeft').textContent = left; $('fsMult').textContent = 'x1'; $('fsWin').textContent = fmt(0);
    SND.fanfare(); sparks(40);
    musicBed = 'free'; SND.music('free', 0.8);
    var hide = titleCard(title || 'CLEARED FOR TAKEOFF', count + ' FREE SPINS · EXPANDING x2 WILDS', 'takeoff');
    SND.jetpass();
    await wait(T(C.timing.featureIntro + 400));
    hide();
    while (left > 0 && played < 200) {
      left--; played++;
      $('fsLeft').textContent = left; $('fsMult').textContent = 'x1';
      var r = E.spin(ctx, { free: true, set: reelSet, grid: script && script[played - 1] });
      await animateReels(r);
      if (r.expanded.length) await wait(T(300));
      var before = total;
      var x = await presentWins(r);
      total += x;
      if (x > 0) await countUp($('fsWin'), cents(total), T(900), cents(before));
      if (r.freeTrigger) {
        left += C.freeSpins.retrigger; $('fsLeft').textContent = left; pulse($('fsLeft').parentNode);
        await featureWon(symPositions(r.grid, function (c) { return c.sym === 'MEDAL'; }), '+' + C.freeSpins.retrigger + ' FREE SPINS!', 'RETRIGGER · 3 MIRACLE MEDALLIONS', '');
        SND.fanfare();
      }
      if (r.glideTrigger) {
        var gp2 = symPositions(r.grid, function (c) { return c.sym === 'GOOSE'; });
        await featureWon(gp2, 'BIRD STRIKE!', gp2.length + ' GEESE · GLIDE FEATURE WON', 'red');
        var g = await glideFromSpin(r);
        total += g;
        stage.classList.add('free');
      }
      $('fsWin').textContent = fmt(cents(total));
      $('fsLeft').textContent = left;
      await wait(T(C.timing.freeSpinGap));
    }
    clearWins();
    var ft = $('featureTotal');
    ft.querySelector('small').textContent = 'FREE SPINS WIN'; ft.querySelector('b').textContent = fmt(0);
    ft.className = 'feature-total'; ft.hidden = false; void ft.offsetWidth; ft.classList.add('show');
    await countUp(ft.querySelector('b'), cents(total), T(Math.min(3000, 900 + total * 40)));
    ft.classList.add('final'); SND.win(true); sparks(30);
    await wait(T(1500), 'always');
    ft.classList.remove('show', 'final'); ft.hidden = true;
    await summary('FREE SPINS COMPLETE', played + ' SPINS FLOWN', total, null, total >= 15 ? 'bigWin' : null);
    stage.classList.remove('free');
    $('fsHud').hidden = true;
    musicBed = 'base'; SND.music('base', 1.5);
    inFeature = Math.max(0, inFeature - 1);
    return total;
  }

  async function glideFromSpin(res) {
    var st = E.glideFromSpin(res, ctx);
    var sx = await birdStrike(res);
    return sx + await runGlide(st);
  }

  // The silence meter reached 0:23: free games.
  async function meterFreeGames() {
    var el = $('silenceMeter');
    meterFull = true; updateSilenceMeter();
    el.classList.add('award');
    SND.bell(); SND.jackpot();
    var mp = centerOf(el.querySelector('.jet')), sc = centerOf(stage);
    for (var k = 0; k < 24; k++) flyCoins(mp, [sc[0] + rand(-sc[0] * 0.8, sc[0] * 0.8), sc[1] + rand(-sc[1] * 0.7, sc[1] * 0.3)], 1, '', 900, k * 30, true);
    await wait(700, false);
    var hide = titleCard('0:23 OF SILENCE', 'THE SILENCE METER PAYS ' + C.silenceMeter.freeSpins + ' FREE GAMES', 'blue');
    sparks(50);
    await wait(T(2600), 'always');
    hide();
    var x = await freeSpins(C.silenceMeter.freeSpins, null, 'FREE GAMES');
    el.classList.remove('award');
    meterFull = false; updateSilenceMeter();
    return x;
  }

  /* ============================================================ THE FLOCKS
   * Banded geese (blue, silver, gold) collect in three flocks, high centre.
   * 3+ of one colour on screen plays that colour's mini game at once; the
   * others fly up to their flock. A full flock takes off: 1-3 mini games
   * of its colour, stacked. One set of flocks per denomination and bet. */
  var FL = C.flock, MG = C.miniGames, FLOCK_GLYPHS = 17;
  // Like a persistent-state cabinet, a bet level's flocks are never found
  // empty: the first time one is played it starts part-way, drawn evenly
  // over 0..size-1, which is where a flock sits on average in long play, so
  // the odds are unchanged. It is then kept and saved like any other.
  function flocksNow() {
    var k = meterKey();
    if (!S.flocks[k]) {
      var j = E.newFlocks();
      FL.order.forEach(function (c) { j[c] = Math.floor(Math.random() * FL.colors[c].size); });
      S.flocks[k] = j;
    }
    return S.flocks[k];
  }
  function gameOf(color) { return MG[FL.colors[color].game]; }
  var flockView = null; // what the panels show while birds are in the air
  function buildFlocks() {
    $('flocks').innerHTML = FL.order.map(function (k) {
      return '<div class="flk ' + k.toLowerCase() + '" id="flk-' + k + '" title="' + esc(FL.colors[k].name) + ': a full flock plays ' + esc(gameOf(k).name) + '">' +
        '<div class="sky"><i class="cloud"></i><i class="cloud c2"></i><div class="birds">' + flockSlots(k) + '</div>' +
        '<span class="badge">' + ART.gem(k, 22) + '</span></div>' +
        '<div class="lbl"><b>' + esc(gameOf(k).name) + '</b></div></div>';
    }).join('');
  }
  // Every place in the V is drawn: faint until a bird fills it.
  function flockSlots(k) {
    var html = '';
    for (var i = 0; i < FLOCK_GLYPHS; i++) { var p = vPos(i); html += '<i style="left:' + p[0] + '%;top:' + p[1] + '%;animation-delay:-' + ((i * 0.13) % 0.5).toFixed(2) + 's">' + ART.flockBird(k, 18) + '</i>'; }
    return html;
  }
  // V formation, nose right: leader in front, the rest trail on both sides.
  function vPos(i) {
    if (!i) return [88, 50];
    var k = Math.ceil(i / 2), side = i % 2 ? -1 : 1;
    return [90 - k * 8.4, 52 + side * k * 4.5];
  }
  function renderFlocks(view) {
    var jars = view || flockView || flocksNow();
    FL.order.forEach(function (k) {
      var el = $('flk-' + k); if (!el) return;
      // No count is shown: the V fills in steps of about five birds, and
      // the leader only joins as the flock takes off, so a nearly full
      // flock never says how close it is.
      var n = Math.min(jars[k] || 0, FL.colors[k].size), size = FL.colors[k].size, f = n / size;
      var g = n >= size ? FLOCK_GLYPHS : n ? 1 + Math.floor(f * (FLOCK_GLYPHS - 2)) : 0, slots = el.querySelector('.birds').children;
      var prev = el._g == null ? g : el._g;
      for (var i = 0; i < slots.length; i++) {
        var on = i < g, nw = on && i >= prev;
        slots[slots.length - 1 - i].className = on ? (nw ? 'on new' : 'on') : '';
      }
      el._g = g;
      el.classList.toggle('warm', f >= 0.6);
      el.classList.toggle('hot', f >= 0.85);
    });
  }
  function pulseFlock(k) { var el = $('flk-' + k); el.classList.remove('gain'); void el.offsetWidth; el.classList.add('gain'); }

  // Each banded goose lifts off its reel and flies up to its flock.
  async function flyToFlocks(res, before) {
    flockView = before;
    renderFlocks();
    var sr = stage.getBoundingClientRect(), jobs = [];
    res.flockAdds.forEach(function (a, i) {
      jobs.push(new Promise(function (done) {
        setTimeout(function () {
          var cell = cellEl(a.pos[0], a.pos[1]), from = centerOf(cell), box = $('flk-' + a.color).querySelector('.sky'), to = centerOf(box);
          var w = cell.getBoundingClientRect().width * 0.9;
          cell.classList.add('flown');
          var b = document.createElement('div');
          b.className = 'fly-bird'; b.innerHTML = ART.bandedGoose(a.color, Math.round(w));
          stage.appendChild(b);
          SND.goose();
          var mx = (from[0] + to[0]) / 2 + (Math.random() - 0.5) * sr.width * 0.15, my = Math.min(from[1], to[1]) - 40;
          var frames = [
            { transform: 'translate(' + (from[0] - w / 2) + 'px,' + (from[1] - w / 2) + 'px) scale(1)', opacity: 1 },
            { transform: 'translate(' + (mx - w / 2) + 'px,' + (my - w / 2) + 'px) scale(.75)', opacity: 1, offset: 0.55 },
            { transform: 'translate(' + (to[0] - w / 2) + 'px,' + (to[1] - w / 2) + 'px) scale(.22)', opacity: 0.4 }
          ];
          var land = function () {
            b.remove();
            flockView[a.color] = Math.min(FL.colors[a.color].size, (flockView[a.color] || 0) + 1);
            renderFlocks(); pulseFlock(a.color);
            popText($('flk-' + a.color), '+1', a.color.toLowerCase());
            SND.chirp();
            done();
          };
          if (b.animate) b.animate(frames, { duration: T(1050), easing: 'cubic-bezier(.4,0,.6,1)', fill: 'both' }).onfinish = land;
          else setTimeout(land, T(1050));
        }, i * T(170));
      }));
    });
    await Promise.all(jobs);
  }

  // A full flock takes off: the birds pour out of the panel.
  async function flockTakeoff(tip) {
    var el = $('flk-' + tip.color), from = centerOf(el.querySelector('.sky')), sc = centerOf(stage);
    flockView = flockView || Object.assign({}, flocksNow()); flockView[tip.color] = FL.colors[tip.color].size;
    renderFlocks();
    el.classList.add('full');
    SND.flockFull();
    for (var k = 0; k < 14; k++) {
      var b = document.createElement('div');
      b.className = 'fly-bird'; b.innerHTML = ART.bandedGoose(tip.color, Math.round(rand(36, 70)));
      stage.appendChild(b);
      var tx = sc[0] + rand(-sc[0] * 0.9, sc[0] * 0.9), ty = sc[1] + rand(-sc[1] * 0.4, sc[1] * 0.6);
      (function (b) {
        var an = b.animate ? b.animate([
          { transform: 'translate(' + (from[0] - 30) + 'px,' + (from[1] - 30) + 'px) scale(.3)', opacity: 0 },
          { transform: 'translate(' + (tx - 30) + 'px,' + (ty - 30) + 'px) scale(1.1)', opacity: 1, offset: 0.7 },
          { transform: 'translate(' + (tx - 30 + rand(-60, 60)) + 'px,' + (ty - 70) + 'px) scale(1.2)', opacity: 0 }
        ], { duration: 1500, delay: k * 50, easing: 'ease-out', fill: 'both' }) : null;
        if (an) an.onfinish = function () { b.remove(); }; else setTimeout(function () { b.remove(); }, 1600);
      })(b);
    }
    sparks(30, true);
    var g = gameOf(tip.color);
    var hide = titleCard(FL.colors[tip.color].name.toUpperCase() + ' TAKES OFF', tip.games + ' × ' + g.name, 'flock ' + tip.color.toLowerCase());
    await wait(T(2400), 'always');
    hide();
    el.classList.remove('full');
    flockView[tip.color] = 0;
    renderFlocks();
  }

  /* Unlock: the flock fills the sky, Sully's airliner threads straight
   * through it (the birds scatter), then the Captain walks on and asks. */
  async function flyThrough(colors) {
    var host = $('flythru'), r = stage.getBoundingClientRect();
    host.innerHTML = '';
    var birds = [];
    for (var i = 0; i < 24; i++) {
      var c = colors[i % colors.length], size = Math.round(rand(44, 92) * Math.min(1.2, r.width / 900 + 0.4));
      var d = document.createElement('div');
      d.className = 'fb-bird';
      d.innerHTML = ART.bandedGoose(c, size);
      var x = rand(8, 92), y = rand(18, 72);
      d.style.left = x + '%'; d.style.top = y + '%';
      d.style.animationDelay = (-rand(0, 2)).toFixed(2) + 's';
      host.appendChild(d); birds.push({ el: d, x: x / 100 * r.width, y: y });
    }
    host.classList.add('on');
    SND.goose();
    await wait(T(900), false);
    var pw = Math.min(380, r.width * 0.42), plane = document.createElement('div');
    plane.className = 'fb-plane'; plane.innerHTML = ART.airliner(pw);
    plane.style.top = '40%';
    host.appendChild(plane);
    var x0 = -pw * 1.1, x1 = r.width + pw * 0.2, dur = 2300;
    SND.flyby();
    if (plane.animate) plane.animate([{ transform: 'translate(' + x0 + 'px,30px) rotate(-4deg)' }, { transform: 'translate(' + x1 + 'px,-30px) rotate(-7deg)' }], { duration: dur, easing: 'linear', fill: 'both' });
    var first = true;
    birds.forEach(function (b) {
      var t = Math.max(0, (b.x - pw * 0.7 - x0) / (x1 - x0) * dur);
      setTimeout(function () {
        b.el.style.setProperty('--sx', rand(-120, 120) + 'px');
        b.el.style.setProperty('--sy', (b.y < 46 ? -1 : 1) * rand(90, 220) + 'px');
        b.el.classList.add('scatter');
        if (first) { first = false; SND.scatter(); }
      }, t);
    });
    await wait(dur + 200, false);
    host.classList.remove('on');
    host.innerHTML = '';
    // "Got any ideas?"
    var token = ++sullyToken;
    sullyEl.classList.remove('nod', 'facing', 'flip', 'hero', 'raise', 'wave', 'lookup', 'shrug');
    sullyPlace(-15, 0);
    void sullyEl.offsetWidth;
    await sullyWalk(24, 1200, token);
    sullyEl.classList.add('shrug');
    await sullySay(pickLine('birdStrike'), 1300, token);
    // back off the way he came, clear of the mini game panel
    if (token === sullyToken) await sullyWalk(-20, T(900), token);
  }

  /* --------------------------------------------------------- MINI GAMES */
  var miniEl = $('mini');
  // The panel sits over the reels; on small screens (a phone held sideways)
  // it gets a minimum size so the games stay playable, kept on the stage.
  function placeMini() {
    var sr = stage.getBoundingClientRect(), mr = $('machine').getBoundingClientRect();
    var w = Math.min(sr.width * 0.98, Math.max(mr.width, 560)), h = Math.min(sr.height * 0.98, Math.max(mr.height, 320));
    var cx = mr.left - sr.left + mr.width / 2, cy = mr.top - sr.top + mr.height / 2;
    var l = Math.max(sr.width * 0.01, Math.min(sr.width * 0.99 - w, cx - w / 2)), t = Math.max(sr.height * 0.01, Math.min(sr.height * 0.99 - h, cy - h / 2));
    miniEl.style.left = l + 'px'; miniEl.style.top = t + 'px'; miniEl.style.width = w + 'px'; miniEl.style.height = h + 'px';
  }
  window.addEventListener('resize', function () { if (!miniEl.hidden) placeMini(); });
  // Frame-driven tween: fn(k) for k from 0 to 1 over ms.
  function tween(ms, fn) {
    return new Promise(function (done) {
      var t0 = performance.now();
      (function f(now) { var k = Math.min(1, (now - t0) / Math.max(1, ms)); fn(k); if (k < 1) requestAnimationFrame(f); else done(); })(t0);
    });
  }
  function easeIO(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }
  function easeOut(k) { return 1 - Math.pow(1 - k, 3); }
  var LIFE_RING = function () { return '<svg viewBox="-60 -60 120 120">' + ART.lifeRing(30, 56, 8) + '</svg>'; };
  var MINI_INFO = {
    FERRY: { icon: function () { return ART.cell('FER', {}, fmtX); }, tag: 'Ten stops out to the wings. Every stop saves more people and pays more.', top: function () { return 'TOP PRIZE ' + fmtX(MG.FERRY.ladder[MG.FERRY.ladder.length - 1]); } },
    WHEEL: { icon: LIFE_RING, tag: 'One spin of the life ring. Three jackpots are on it.', top: function () { return 'UP TO ' + jpName('MAXI') + ' JACKPOT'; } },
    CHECKLIST: { icon: function () { return ART.cell('QRH', {}, fmtX); }, tag: 'Turn the cards. Three of a kind wins that jackpot.', top: function () { return 'UP TO ' + jpName('MAJOR') + ' JACKPOT'; } }
  };
  function miniShell(color, key, title, idx, total) {
    miniEl.className = 'mini c-' + color.toLowerCase() + ' g-' + key.toLowerCase();
    miniEl.innerHTML = '<div class="mhead">' + ART.gem(color, 22) + '<b>' + esc(title) + '</b>' + (total > 1 ? '<span>GAME ' + idx + ' OF ' + total + '</span>' : '') + '</div>' +
      '<div class="mbody"></div><div class="mfoot"><span class="msg"></span><b class="mwin">' + fmt(0) + '</b></div>';
    miniEl.hidden = false;
    placeMini();
    void miniEl.offsetWidth; miniEl.classList.add('show');
    return miniEl.querySelector('.mbody');
  }
  // Each game opens with its emblem bursting in over turning rays, the
  // name, one line on how it plays and the top prize.
  async function miniIntro(key, title) {
    var info = MINI_INFO[key], el = document.createElement('div');
    el.className = 'mintro';
    el.innerHTML = '<div class="mi-rays"></div><div class="mi-em">' + info.icon() + '</div><b class="mi-t">' + esc(title) + '</b>' +
      '<span class="mi-s">' + esc(info.tag) + '</span><em class="mi-top">' + esc(info.top()) + '</em>';
    miniEl.appendChild(el);
    SND.reveal();
    void el.offsetWidth; el.classList.add('show');
    await wait(T(auto ? 1300 : 1900), false);
    el.classList.add('out');
    await wait(360, false);
    el.remove();
  }
  function miniMsg(t) { miniEl.querySelector('.msg').textContent = t; }
  function miniWinTo(x, ms) {
    var el = miniEl.querySelector('.mwin');
    countUp(el, cents(x), ms || T(450), el._v || 0); el._v = cents(x);
    pulse(el);
  }
  function jpName(tier) { return C.jackpots[tier].name; }
  function fitText(str, max, room) { return Math.min(max, room / Math.max(1, String(str).length) * 1.7); }

  // FERRY RUN: a river map. The ferry leaves the pier and runs buoy to buoy
  // out to the aircraft on the water; every buoy it reaches saves more
  // people and pays more. When it is full it stalls short of the next buoy,
  // sounds its horn and heads back.
  async function ferryRun(m, body) {
    var L = m.ladder, n = L.length;
    // Wide panels get one long run to the right; narrow ones (a phone held
    // upright) a two-row route that doubles back to the aircraft.
    var box = body.getBoundingClientRect(), tall = box.width / Math.max(1, box.height) < 1.75;
    var W = tall ? 600 : 1000, H = tall ? 484 : 420;
    var pts = L.map(function (x, i) {
      if (!tall) return [140 + i * 74, Math.round(326 - 56 * Math.sin(Math.PI * i / (n - 1)))];
      var r2 = i >= 5, k = r2 ? i - 5 : i;
      return [r2 ? 500 - k * 95 : 120 + k * 95, (r2 ? 384 : 256) + (k % 2 ? 8 : -8)];
    });
    var pier = tall ? [44, 256] : [56, 326], sky = '', waves = '', route = 'M' + pier.join(' ');
    var bx = [0, 38, 70, 118, 150, 200, 236, 290, 330, 382, 420, 470, 512, 560, 600, 650, 690, 742, 790, 840, 880, 930, 970], bh = [42, 70, 52, 96, 60, 120, 74, 58, 104, 66, 132, 80, 54, 92, 70, 116, 62, 88, 50, 76, 98, 58, 72];
    bx.forEach(function (x, i) {
      sky += '<rect x="' + x + '" y="' + (176 - bh[i]) + '" width="' + (i % 3 ? 34 : 28) + '" height="' + bh[i] + '" fill="' + (i % 2 ? '#16233f' : '#1c2c4d') + '"/>';
      for (var wy = 182 - bh[i]; wy < 168; wy += 12) if ((i + wy) % 3) sky += '<rect x="' + (x + 7) + '" y="' + wy + '" width="4" height="4" fill="#ffd98a" fill-opacity=".5"/><rect x="' + (x + 18) + '" y="' + wy + '" width="4" height="4" fill="#ffd98a" fill-opacity=".35"/>';
    });
    for (var w = 0; w < (tall ? 12 : 9); w++) waves += '<path d="M' + (-60 + (w * 137) % 300) + ' ' + (200 + w * 24) + ' q30 -7 60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0" fill="none" stroke="#9fd6ff" stroke-opacity="' + (0.1 + (w % 3) * 0.05) + '" stroke-width="2"/>';
    var segs = '', buoys = '', tags = '';
    pts.forEach(function (p, i) {
      route += ' L' + p.join(' ');
      var a = i ? pts[i - 1] : pier;
      segs += '<path class="fr-seg" d="M' + a.join(' ') + ' L' + p.join(' ') + '" pathLength="1"/>';
      buoys += '<g class="fr-buoy" transform="translate(' + p.join(' ') + ') scale(1.35)"><g class="fb-b"><path d="M-7 4 L-4 -14 L4 -14 L7 4Z" fill="#e2402f" stroke="#141a30" stroke-width="1.4"/><path d="M-5.6 -4 L5.6 -4 L6.3 0 L-6.3 0Z" fill="#f4efe6"/><circle cy="-17" r="3.4" class="fb-l"/><ellipse cy="5" rx="11" ry="3.4" fill="#0b2448" fill-opacity=".6"/></g></g>';
      var up = tall ? i < 5 : i % 2 === 0, ty = up ? p[1] - 88 : p[1] + 30, txt = fmtX(L[i]), fs = fitText(txt, 23, 76).toFixed(1);
      tags += '<g class="fr-tag" transform="translate(' + p[0] + ' ' + ty + ')"><path d="M0 ' + (up ? 34 : -4) + ' L0 ' + (up ? 66 : -12) + '" stroke="#9fd6ff" stroke-opacity=".5" stroke-width="1.5"/>' +
        '<rect x="-44" y="0" width="88" height="34" rx="9"/><text y="24" text-anchor="middle" font-size="' + fs + '">' + esc(txt) + '</text>' +
        '</g>';
    });
    var people = '';
    for (var q = 0; q < 9; q++) people += '<circle cx="' + (q * 7 - 30) + '" cy="-12" r="2.6" fill="#ffe2cb" stroke="#141a30" stroke-width=".6"/>';
    body.innerHTML = '<div class="fr-wrap"><svg class="fr" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet">' +
      '<defs><linearGradient id="fr-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1a36"/><stop offset="1" stop-color="#3a5f8f"/></linearGradient>' +
      '<linearGradient id="fr-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d4f86"/><stop offset="1" stop-color="#06203f"/></linearGradient></defs>' +
      '<rect width="' + W + '" height="180" fill="url(#fr-sky)"/>' + sky +
      '<rect y="174" width="' + W + '" height="' + (H - 174) + '" fill="url(#fr-water)"/><g class="fr-waves">' + waves + '</g>' +
      '<g class="fr-pier" transform="translate(0 ' + (pier[1] - 8) + ')"><rect x="0" y="0" width="' + (pier[0] + 18) + '" height="12" fill="#7a5532" stroke="#141a30" stroke-width="1.4"/><path d="M10 12 L10 42 M34 12 L34 42 M58 12 L58 42" stroke="#4a321c" stroke-width="5"/></g>' +
      '<g class="fr-plane"><g transform="' + (tall ? 'translate(58 392) scale(1.05)' : 'translate(905 246) scale(2.1)') + '">' + ART.miniJet().replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '') + '<g class="fr-ppl">' + people + '</g></g>' +
      '<path d="' + (tall ? 'M0 399 Q58 393 116 399 L116 414 L0 414Z' : 'M800 260 Q905 248 1000 260 L1000 292 L800 292Z') + '" fill="#1d4f86" fill-opacity=".85"/></g>' +
      '<path class="fr-route" d="' + route + '"/>' + segs + buoys + tags +
      '<g class="fr-boat" transform="translate(' + pier.join(' ') + ')"><g class="fr-flip"><g class="fr-bob">' +
      '<g class="fr-wake"><path d="M-70 26 Q-110 22 -150 30" /><path d="M-66 20 Q-96 12 -128 16"/><path d="M-72 30 Q-100 36 -134 40"/></g>' +
      '<g transform="translate(4 -10) scale(.86)">' + ART.ferryBoat() + '</g></g></g>' +
      '<g class="fr-full" transform="translate(0 52)"><rect x="-58" y="-18" width="116" height="34" rx="9"/><text y="7" text-anchor="middle" font-size="18">FERRY FULL</text></g></g>' +
      '</svg><div class="fr-hud"><small>PASSENGERS SAVED</small><b class="fr-n">0</b><span>OF 155</span></div></div>';
    var boat = body.querySelector('.fr-boat'), flipG = body.querySelector('.fr-flip');
    var segEls = body.querySelectorAll('.fr-seg'), buoyEls = body.querySelectorAll('.fr-buoy'), tagEls = body.querySelectorAll('.fr-tag');
    var savedEl = body.querySelector('.fr-n'), saved = 0, pos = pier.slice();
    function put(p) { pos = p; boat.setAttribute('transform', 'translate(' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ')'); }
    async function sail(i, frac, ms, ez) {
      var a = pos.slice(), b = pts[i], seg = segEls[i];
      boat.classList.add('moving');
      await tween(ms, function (k) {
        var e = ez(k) * frac;
        put([a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e]);
        seg.style.strokeDashoffset = String(1 - e);
      });
      boat.classList.remove('moving');
    }
    async function rev(hot) {
      if (hot) { SND.heart(); boat.classList.add('rev'); await wait(T(auto ? 380 : 620), false); }
      SND.rev(); boat.classList.add('rev');
      await wait(T(380), false);
      boat.classList.remove('rev');
    }
    function arrive(i) {
      var to = Math.round(155 * (i + 1) / n), from = saved; saved = to;
      buoyEls[i].classList.add('on'); tagEls[i].classList.remove('next'); tagEls[i].classList.add('on');
      SND.ferryStep();
      tween(T(420), function (k) { savedEl.textContent = Math.round(from + (to - from) * k); });
      pulse(savedEl.parentNode);
      miniWinTo(L[i]);
      if (tagEls[i + 1]) tagEls[i + 1].classList.add('next');
    }
    tagEls[0].classList.add('next');
    miniMsg('ALL ABOARD…');
    await wait(T(500), false);
    for (var i = 0; i <= m.step; i++) {
      var hot = i >= n - 4;
      if (i > 0) miniMsg('NEXT STOP · ' + fmtX(L[i]));
      await rev(hot);
      await sail(i, 1, T(hot ? 820 : 640), easeIO);
      arrive(i);
      miniMsg(i === n - 1 ? 'ALL 155 SAVED!' : 'STOP ' + (i + 1) + ' · ' + saved + ' SAVED');
      await wait(T(hot ? 520 : 360), false);
    }
    if (m.step < n - 1) {
      var j = m.step + 1;
      miniMsg('ONE MORE STOP? ' + fmtX(L[j]));
      await rev(true);
      // Pushes off, slows... and stalls short of the buoy.
      await sail(j, 0.38 + Math.random() * 0.22, T(1100), easeOut);
      boat.classList.add('stall'); SND.sputter();
      await wait(T(650), false);
      tagEls[j].classList.remove('next'); tagEls[j].classList.add('miss');
      boat.classList.add('full'); SND.horn();
      miniMsg('FERRY FULL · ' + saved + ' SAVED');
      await wait(T(700), false);
      boat.classList.remove('stall');
      flipG.classList.add('back');
      var a = pos.slice(), b = pts[m.step];
      boat.classList.add('moving');
      await tween(T(700), function (k) { var e = easeIO(k); put([a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e]); });
      boat.classList.remove('moving');
      await wait(T(400), false);
    } else {
      body.querySelector('.fr-plane').classList.add('saved');
      sparks(50); SND.fanfare();
      await wait(T(900), false);
    }
  }

  // RESCUE WHEEL: one spin of a life-ring wheel. Chasing lights, a pointer
  // that flicks on every peg, a wind-up, and a long, slow finish.
  async function rescueWheel(m, body) {
    var segs = MG.WHEEL.segments, n = segs.length, a = 360 / n, R = 100, svg = '', pegs = '', bulbs = '';
    var JP = { MINI: '#2f7de0', MINOR: '#7b4fd0', MAXI: '#d23f6a' };
    function wedge(i, r) {
      var a0 = (i * a - 90) * Math.PI / 180, a1 = ((i + 1) * a - 90) * Math.PI / 180;
      return 'M0 0 L' + (r * Math.cos(a0)).toFixed(2) + ' ' + (r * Math.sin(a0)).toFixed(2) + ' A' + r + ' ' + r + ' 0 0 1 ' + (r * Math.cos(a1)).toFixed(2) + ' ' + (r * Math.sin(a1)).toFixed(2) + 'Z';
    }
    segs.forEach(function (s, i) {
      var mid = (i + 0.5) * a, label = s.jp ? s.jp : fmtX(s.x);
      svg += '<path d="' + wedge(i, R) + '" fill="' + (s.jp ? JP[s.jp] : (i % 2 ? 'url(#wh-a)' : 'url(#wh-b)')) + '" stroke="#0b1426" stroke-width="1.2"/>' +
        '<text transform="rotate(' + mid + ') translate(0 -' + (R * 0.64) + ') rotate(90)" text-anchor="middle" dominant-baseline="middle" font-size="' + fitText(label, s.jp ? 11 : 12.5, 34).toFixed(1) + '" font-weight="900" fill="' + (s.jp ? '#fff' : '#ffe08a') + '" stroke="#0b1426" stroke-width=".6" paint-order="stroke">' + esc(label) + '</text>';
      if (s.jp) svg += '<g transform="rotate(' + mid + ') translate(0 -' + (R * 0.34) + ')"><circle r="6" fill="#fff" fill-opacity=".9"/><circle r="3.4" fill="' + JP[s.jp] + '"/></g>';
      var pa = (i * a - 90) * Math.PI / 180;
      pegs += '<circle cx="' + (R * Math.cos(pa)).toFixed(2) + '" cy="' + (R * Math.sin(pa)).toFixed(2) + '" r="2.6" fill="#e8eef8" stroke="#0b1426" stroke-width=".8"/>';
    });
    for (var k = 0; k < 28; k++) { var ba = k / 28 * 2 * Math.PI; bulbs += '<circle class="bulb b' + (k % 2) + '" cx="' + (128 * Math.cos(ba)).toFixed(2) + '" cy="' + (128 * Math.sin(ba)).toFixed(2) + '" r="3.6"/>'; }
    var side = ['MINI', 'MINOR', 'MAXI'].map(function (t) {
      return '<div class="wj" style="--jc:' + JP[t] + '"><small>' + C.jackpots[t].label.toUpperCase() + '</small><b>' + esc(jpName(t)) + '</b><em>' + fmt(cents(E.jackpotValue(S.meters, t))) + '</em></div>';
    }).join('');
    // Three layers: the rim and its bulbs, the wheel face (its own element,
    // turned with a CSS transform so it spins on the GPU without being
    // redrawn), and the hub on top.
    var VB = 'viewBox="-136 -136 272 272"';
    body.innerHTML = '<div class="wheel-wrap"><div class="wheel-rays"></div><div class="wheel">' +
      '<svg class="wh-base" ' + VB + '><circle r="134" fill="#0b1426" stroke="#c9d3e4" stroke-width="2"/><g class="bulbs">' + bulbs + '</g></svg>' +
      '<div class="wh-rot"><svg ' + VB + '><defs><radialGradient id="wh-a"><stop offset="0" stop-color="#2b4a7e"/><stop offset="1" stop-color="#15264a"/></radialGradient>' +
      '<radialGradient id="wh-b"><stop offset="0" stop-color="#3f7aa6"/><stop offset="1" stop-color="#1d4166"/></radialGradient></defs>' +
      svg + '<path class="wh-hit" d="' + wedge(m.seg, R) + '"/>' + pegs + ART.lifeRing(R, 120, 12) + '</svg></div>' +
      '<svg class="wh-hub" ' + VB + '><defs><radialGradient id="wh-hub"><stop offset="0" stop-color="#fff4c2"/><stop offset=".6" stop-color="#e2b04a"/><stop offset="1" stop-color="#7c4e0c"/></radialGradient></defs>' +
      '<circle r="22" fill="url(#wh-hub)" stroke="#5a3a08" stroke-width="2"/><text y="4.5" text-anchor="middle" font-size="12" font-weight="900" fill="#3a2306">1549</text></svg></div>' +
      '<div class="wheel-ptr"><svg viewBox="0 0 40 52"><path d="M20 50 L5 14 Q5 3 20 3 Q35 3 35 14Z" fill="#f2c75c" stroke="#5a3a08" stroke-width="2.4" stroke-linejoin="round"/><circle cx="20" cy="15" r="6" fill="#e2402f" stroke="#5a3a08" stroke-width="1.6"/></svg></div></div>' +
      '<div class="wheel-side">' + side + '<button class="btn gold wheel-go" id="wheelGo">SPIN</button></div>';
    var rot = body.querySelector('.wh-rot'), btn = body.querySelector('#wheelGo'), wheel = body.querySelector('.wheel'), ptr = body.querySelector('.wheel-ptr');
    miniMsg('TAP SPIN');
    await new Promise(function (go) {
      var t = setTimeout(fire, auto || S.settings.turbo ? 700 : 4000);
      function fire() { clearTimeout(t); btn.disabled = true; go(); }
      btn.onclick = function () { SND.click(); fire(); };
    });
    wheel.classList.add('fast');
    miniMsg('ROUND AND ROUND…');
    await tween(T(320), function (k) { rot.style.transform = 'rotate(' + (-12 * easeOut(k)).toFixed(2) + 'deg)'; });
    var target = 360 * 6 - (m.seg * a + a / 2) + rand(-a * 0.32, a * 0.32), dur = T(5600), lastSeg = 0, rolled = false, slow = false;
    await tween(dur, function (f) {
      var e = 1 - Math.pow(1 - f, 3.4), ang = -12 + (target + 12) * e;
      rot.style.transform = 'rotate(' + ang.toFixed(2) + 'deg)';
      var segIdx = Math.floor(ang / a);
      if (segIdx !== lastSeg) { lastSeg = segIdx; SND.wheelTick(); ptr.classList.remove('flick'); void ptr.offsetWidth; ptr.classList.add('flick'); }
      if (!rolled && f > 0.5) { rolled = true; SND.drumroll(); }
      if (!slow && f > 0.72) { slow = true; wheel.classList.remove('fast'); miniMsg('SLOWING…'); }
    });
    wheel.classList.add('stopped');
    miniWinTo(m.x);
    if (m.jackpot) SND.jackpot(); else SND.chime();
    sparks(m.jackpot ? 50 : 24);
    miniMsg(m.jackpot ? jpName(m.jackpot) + ' JACKPOT!' : 'THE WHEEL PAYS ' + fmtX(m.x));
    await wait(T(1100), false);
  }

  // CHECKLIST PICK: twelve cards are dealt; turn them until three jackpots
  // match. Once any jackpot has two, every card lifts and trembles before
  // it turns.
  async function checklistPick(m, body) {
    var tiers = MG.CHECKLIST.tiers.map(function (t) { return t.jp; });
    var clip = '<svg class="pc-ico" viewBox="0 0 40 50"><rect x="4" y="7" width="32" height="41" rx="4" fill="#f3e7c4" stroke="#5a3a08" stroke-width="2"/><rect x="13" y="2.5" width="14" height="9" rx="2.5" fill="#e2b04a" stroke="#5a3a08" stroke-width="1.6"/>' +
      '<path d="M10 22 l3 3 l5 -6 M10 32 l3 3 l5 -6 M10 42 l3 3 l5 -6" stroke="#2a8a3a" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M22 23 L31 23 M22 33 L31 33 M22 43 L31 43" stroke="#7a6a4a" stroke-width="2" stroke-linecap="round"/></svg>';
    var cardsHtml = '';
    for (var i = 0; i < 12; i++) cardsHtml += '<button class="pcard deal" style="--d:' + (i * 55) + 'ms"><span class="pc-in"><span class="pc-back">' + clip + '<small>QRH</small></span><span class="pc-face"></span></span></button>';
    body.innerHTML = '<div class="pick-grid">' + cardsHtml + '</div>' +
      '<div class="pick-tally">' + tiers.map(function (t) {
        return '<div class="tl t-' + t.toLowerCase() + '" data-t="' + t + '"><b>' + jpName(t) + '</b><span><i></i><i></i><i></i></span><em>' + fmt(cents(E.jackpotValue(S.meters, t))) + '</em></div>';
      }).join('') + '</div>';
    var cards = Array.prototype.slice.call(body.querySelectorAll('.pcard')), tally = {}, step = 0, busyFlip = false;
    for (i = 0; i < 4; i++) { SND.cardFlip(); await wait(T(120), false); }
    await wait(T(300), false);
    cards.forEach(function (c) { c.classList.remove('deal'); });
    miniMsg('PICK A CARD · MATCH 3 TO WIN');
    function face(c, t) {
      var f = c.querySelector('.pc-face');
      f.innerHTML = '<i class="pc-gem"></i><b>' + jpName(t) + '</b><small>' + C.jackpots[t].label.toUpperCase() + '</small>';
      c.classList.add('t-' + t.toLowerCase());
      fitFace(f);
    }
    // Names wrap at spaces (INPUT / RECEIVED); a long single word, or a
    // name that would run off the card, is shrunk until it fits.
    function fitFace(f) {
      var b = f.querySelector('b'); if (!b || !f.clientWidth) return;
      b.style.fontSize = '';
      var fs = parseFloat(getComputedStyle(b).fontSize);
      for (var k = 0; k < 14 && (b.scrollWidth > b.clientWidth + 1 || f.scrollHeight > f.clientHeight + 1) && fs > 6; k++) { fs *= 0.9; b.style.fontSize = fs.toFixed(1) + 'px'; }
    }
    await new Promise(function (finish) {
      var timer = null;
      function arm() { clearTimeout(timer); timer = setTimeout(function () { var left = cards.filter(function (c) { return !c.classList.contains('open'); }); flip(left[Math.floor(Math.random() * left.length)]); }, auto || S.settings.turbo ? 650 : 6000); }
      async function flip(card) {
        if (busyFlip || !card || card.classList.contains('open') || step >= m.picks.length) return;
        busyFlip = true; clearTimeout(timer);
        var hot = tiers.some(function (k) { return tally[k] === 2; });
        var t = m.picks[step++];
        if (hot) { card.classList.add('peek'); SND.heart(); await wait(T(auto ? 420 : 700), false); card.classList.remove('peek'); }
        tally[t] = (tally[t] || 0) + 1;
        face(card, t);
        card.classList.add('open');
        SND.cardFlip();
        var row = body.querySelector('.tl[data-t="' + t + '"]');
        row.querySelectorAll('i')[tally[t] - 1].classList.add('on');
        row.classList.remove('bump'); void row.offsetWidth; row.classList.add('bump');
        if (tally[t] === 2) {
          row.classList.add('two'); SND.tension();
          cards.forEach(function (c) { if (c.classList.contains('t-' + t.toLowerCase())) c.classList.add('hot'); });
          miniMsg('ONE MORE ' + jpName(t) + '!');
        }
        busyFlip = false;
        if (step >= m.picks.length) setTimeout(finish, 650);
        else arm();
      }
      cards.forEach(function (c) { c.onclick = function () { flip(c); }; });
      arm();
    });
    var row = body.querySelector('.tl[data-t="' + m.jackpot + '"]');
    row.classList.add('won');
    cards.forEach(function (c) { c.classList.remove('hot'); if (c.classList.contains('t-' + m.jackpot.toLowerCase())) c.classList.add('win'); else if (c.classList.contains('open')) c.classList.add('dim'); });
    SND.jackpot(); sparks(40);
    miniWinTo(m.x, T(700));
    miniMsg(jpName(m.jackpot) + ' JACKPOT!');
    await wait(T(1000), false);
    // Show the cards that were never picked.
    var rest = m.rest.slice();
    cards.forEach(function (c) {
      if (c.classList.contains('open')) return;
      var t = rest.shift(); if (!t) return;
      face(c, t); c.classList.add('open', 'dim');
    });
    await wait(T(1100), false);
  }

  // Plays one mini game; returns its win (x bet).
  async function playMiniGame(color, idx, total) {
    var m = E.playMini(color, ctx), g = gameOf(color);
    var body = miniShell(color, m.game, g.name, idx, total);
    await miniIntro(m.game, g.name);
    if (m.game === 'FERRY') await ferryRun(m, body);
    else if (m.game === 'WHEEL') await rescueWheel(m, body);
    else await checklistPick(m, body);
    if (m.jackpot) {
      updateMeters(m.jackpot);
      $('jp-' + m.jackpot).classList.add('won');
      setTimeout(function (k) { $('jp-' + k).classList.remove('won'); }.bind(null, m.jackpot), 4000);
    }
    // The win flies down to the WIN meter.
    SND.miniWin();
    var from = centerOf(miniEl.querySelector('.mwin')), to = centerOf($('winVal'));
    flyCoins(from, to, 14, '', 900, 0);
    await rollWin(m.x, T(Math.min(2400, 700 + m.x * 30)));
    await wait(T(700), false);
    miniEl.classList.remove('show');
    await wait(250, false);
    miniEl.hidden = true;
    return m.x;
  }

  /* A round of mini games: events are [{color, games, why}] in order
   * ('trigger' = 3+ on screen, 'tip' = a full flock). One fly-through,
   * then every game plays in turn, each with its own intro. Returns the
   * total (x bet). */
  async function miniRound(events) {
    var queue = [];
    events.forEach(function (ev) { for (var i = 0; i < ev.games; i++) queue.push(ev.color); });
    if (!queue.length) return 0;
    inFeature++;
    clearWins();
    var colors = []; queue.forEach(function (c) { if (colors.indexOf(c) < 0) colors.push(c); });
    var prevMusic = SND.musicNow();
    await flyThrough(colors);
    SND.music('free', 0.6);
    if (queue.length > 1) {
      var hide = titleCard(queue.length + ' MINI GAMES', events.map(function (e) { return (e.why === 'trigger' ? '3 × ' : 'FLOCK · ') + FL.colors[e.color].name.toUpperCase(); }).join(' + '), 'flock ' + queue[0].toLowerCase());
      SND.fanfare();
      await wait(T(1700), 'always');
      hide();
    }
    stage.classList.add('minigame');
    var total = 0;
    for (var i = 0; i < queue.length; i++) total += await playMiniGame(queue[i], i + 1, queue.length);
    stage.classList.remove('minigame');
    if (queue.length > 1 || tierFor(total)) await summary('MINI GAMES COMPLETE', queue.length + (queue.length > 1 ? ' GAMES' : ' GAME'), total, null, tierFor(total) ? 'bigWin' : null);
    SND.music(prevMusic || musicBed, 1.2);
    inFeature = Math.max(0, inFeature - 1);
    return total;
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
    if (autoSumClose) { autoSumClose(); autoSumClose = null; }
    if (blocked()) return;
    if (!canAfford(bet())) { stopAuto('NOT ENOUGH CREDIT'); outOfCredits(); return; }
    pendingGamble = 0;
    busy = true; roundX = 0;
    S.credits -= bet();
    session.wagered += bet(); session.spins++;
    E.contribute(S.meters, 1);
    // Coin-in fills this bet level's silence meter.
    var mBefore = meterVal(), ms = E.meterStep(ctx, mBefore);
    S.silence[meterKey()] = ms.value;
    updateHud();
    if (ms.award) meterFull = true;
    animateMeter(mBefore, ms.award ? C.silenceMeter.target : ms.value);
    // Base game: takeoff and climb-out.
    setAltitude(Math.min(2800, altitude + rand(140, 320)));
    setPhase(altitude < 600 ? 'takeoff' : 'climb');
    var res = E.spin(ctx, {});
    var out = await playSpin(res);
    if (ms.award) { await meterFreeGames(); out.feature = true; }
    await finishRound(!out.feature && out.baseX > 0 ? cents(out.baseX) : 0, out.feature);
  }

  // Everything that follows a base-game screen. The Test Lab plays its fixed
  // screens through this same path. fsScript: Test Lab free-spin screens.
  async function playSpin(res, fsScript) {
    await animateReels(res);
    // Banded geese lift off and fly up to their flocks while the wins show.
    var tips = [], flight = null;
    if (res.flockAdds && res.flockAdds.length) {
      var jars = flocksNow(), before = Object.assign({}, jars);
      tips = E.flockStep(jars, res.flockAdds, testTipRng || ctx.rng);
      flight = flyToFlocks(res, before);
    }
    var minis = (res.miniTrigger || []).map(function (k) { return { color: k, games: 1, why: 'trigger' }; });
    var bigPre = !(res.glideTrigger || res.freeTrigger || minis.length || tips.length) && res.waysX >= C.winTiers[0].min;
    var baseX = await presentWins(res, bigPre);
    if (flight) await flight;
    var feature = !!(res.glideTrigger || res.freeTrigger || minis.length || tips.length);
    // 3+ of one colour: those geese light up and play their game now.
    for (var q = 0; q < minis.length; q++) {
      var k = minis[q].color;
      SND.flockFull(); sparks(24, true);
      await featureWon(res.colored[k], res.colored[k].length + ' ' + k + ' GEESE!', 'MINI GAME WON · ' + gameOf(k).name, k.toLowerCase());
    }
    for (q = 0; q < tips.length; q++) { await flockTakeoff(tips[q]); minis.push({ color: tips[q].color, games: tips[q].games, why: 'tip' }); }
    flockView = null; renderFlocks();
    if (minis.length) await miniRound(minis);
    if (res.glideTrigger) {
      var gp = symPositions(res.grid, function (c) { return c.sym === 'GOOSE'; });
      await featureWon(gp, 'BIRD STRIKE!', gp.length + ' GEESE · GLIDE FEATURE WON', 'red');
      await glideFromSpin(res);
    }
    if (res.freeTrigger) {
      await featureWon(symPositions(res.grid, function (c) { return c.sym === 'MEDAL'; }), 'FREE SPINS!', '3 MIRACLE MEDALLIONS · ' + C.freeSpins.awarded + ' FREE SPINS WON', '');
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
    if (tally) tallyAdd(win, feature); // before checkResponsible, which can end autoplay
    checkResponsible();
    if (auto) {
      auto.left--;
      var why = auto.left <= 0 ? 'ALL ' + tally.total + ' SPINS PLAYED' : session.locked ? 'PLAY LIMIT REACHED' : modalStack.length ? 'PAUSED' :
        (S.credits <= auto.startCredits - auto.lossLimit) ? 'LOSS LIMIT REACHED' : (auto.singleWin && win >= auto.singleWin) ? 'SINGLE WIN LIMIT HIT' :
        (auto.stopOnFeature && feature) ? 'STOPPED ON A FEATURE' : !canAfford(bet()) ? 'NOT ENOUGH CREDIT' : '';
      if (why) { stopAuto(why); return; }
      updateHud();
      await wait(250, false);
      if (auto) spin();
    } else if (tally) tallyEnd(tally.why || 'STOPPED');
  }
  // reason: why autoplay ended. If a spin is still playing, the tally ends
  // (and the results show) when that spin finishes.
  function stopAuto(reason) {
    auto = null; updateHud();
    if (tally) { tally.why = tally.why || reason || 'STOPPED'; if (!busy) tallyEnd(tally.why); }
  }

  /* ============================================================ AUTOPLAY TALLY
   * Autoplay is played like its own little game: a scoreboard counts the
   * spins and adds up every win as it lands (coins fly in from the WIN
   * meter), and at the end a results card shows the total. */
  var tally = null;
  function tallyStart(total) {
    tally = { total: total, spins: 0, bet: 0, won: 0, best: 0, features: 0, why: '' };
    var el = $('autoTally');
    if (!el) { el = document.createElement('div'); el.id = 'autoTally'; stage.appendChild(el); }
    el.innerHTML = '<div class="at-head"><b>AUTOPLAY</b><span class="at-n"></span></div><div class="at-prog"><i></i></div>' +
      '<div class="at-won"><small>TOTAL WON</small><b class="at-sum">' + fmt(0) + '</b></div>' +
      '<div class="at-row"><span>BEST <b class="at-best">' + fmt(0) + '</b></span><span>FEATURES <b class="at-feat">0</b></span></div>';
    el.hidden = false;
    tallyPaint();
    placeTally();
  }
  function tallyPaint() {
    var el = $('autoTally'); if (!el || !tally) return;
    el.querySelector('.at-n').textContent = tally.spins + ' / ' + tally.total;
    el.querySelector('.at-prog i').style.width = Math.min(100, tally.spins / tally.total * 100) + '%';
    el.querySelector('.at-best').textContent = fmt(tally.best);
    el.querySelector('.at-feat').textContent = tally.features;
  }
  function tallyAdd(win, feature) {
    var t = tally, el = $('autoTally');
    t.spins++; t.bet += bet(); if (feature) t.features++;
    if (win > t.best) t.best = win;
    var from = t.won; t.won += win;
    tallyPaint();
    if (win > 0 && el && !el.hidden) {
      var meter = $('winVal'), sum = el.querySelector('.at-sum');
      if (meter && meter.offsetWidth) flyCoins(centerOf(meter), centerOf(sum), Math.min(10, 3 + Math.round(win / bet())), '', 520);
      popText(el, '+' + fmt(win), 'tally');
      pulse(el);
      countUp(sum, t.won, Math.min(900, 300 + win / bet() * 40), from, 'meter');
    }
  }
  function placeTally() {
    var el = $('autoTally'); if (!el) return;
    var on = !el.hidden, ht = $('howto'), st = stage.getBoundingClientRect();
    el.className = 'auto-tally';
    el.style.left = el.style.top = el.style.width = el.style.height = '';
    if (ht.classList.contains('side') && !stage.classList.contains('wide')) { el.classList.add('corner'); el.style.width = ht.style.width; }
    else if (ht.classList.contains('side')) {
      // Phone on its side: the right column holds the flocks, so the tally
      // takes How to win's place on the left while autoplay runs.
      var q = ht.getBoundingClientRect();
      el.classList.add('corner', 'over');
      el.style.left = (q.left - st.left) + 'px'; el.style.top = (q.top - st.top) + 'px'; el.style.width = q.width + 'px'; el.style.height = q.height + 'px';
    } else if (ht.classList.contains('ticker')) {
      var r = ht.getBoundingClientRect();
      el.classList.add('bar');
      el.style.left = (r.left - st.left) + 'px'; el.style.top = (r.top - st.top) + 'px'; el.style.width = r.width + 'px'; el.style.height = r.height + 'px';
    } else el.classList.add('pill');
    stage.classList.toggle('tally-bar', on && (el.classList.contains('bar') || el.classList.contains('over')));
  }
  async function tallyEnd(why) {
    var t = tally; tally = null;
    var el = $('autoTally'); if (el) el.hidden = true;
    stage.classList.remove('tally-bar');
    if (!t || !t.spins) return;
    var net = t.won - t.bet, good = t.won > 0;
    var card = document.createElement('div');
    card.className = 'auto-sum' + (net > 0 ? ' up' : '');
    card.innerHTML = '<div class="as-box"><small class="as-why">' + esc(why) + '</small><h3>AUTOPLAY RESULTS</h3>' +
      '<div class="as-total"><small>TOTAL WON</small><b>' + fmt(0) + '</b></div>' +
      '<table class="kv"><tr><td>Spins played</td><td>' + t.spins + '</td></tr><tr><td>Total bet</td><td>' + fmt(t.bet) + '</td></tr>' +
      '<tr><td>Best win</td><td>' + fmt(t.best) + '</td></tr><tr><td>Features</td><td>' + t.features + '</td></tr>' +
      '<tr class="as-net"><td>Net</td><td>' + (net >= 0 ? '+' : '−') + fmt(Math.abs(net)) + '</td></tr></table>' +
      '<div class="hint">TAP TO CONTINUE</div></div>';
    stage.appendChild(card);
    var close = function () { if (!card.parentNode) return; card.classList.add('out'); setTimeout(function () { card.remove(); }, 350); };
    card.onclick = close;
    autoSumClose = close;
    if (good) { SND.fanfare(); sparks(net > 0 ? 40 : 16); } else SND.click();
    await countUp(card.querySelector('.as-total b'), t.won, good ? Math.min(2200, 700 + t.won / Math.max(1, t.bet) * 900) : 10, 0, 'meter');
    if (net > 0 && card.parentNode) pulse(card.querySelector('.as-total'));
    setTimeout(close, 6000);
  }
  var autoSumClose = null;

  async function buyFeature(b, stake) {
    stake = stake || 1;
    var price = b.priceX * bet() * stake;
    // Close the Buy and Confirm dialogs first: blocked() treats any open
    // dialog as "not now", which used to cancel every purchase.
    closeAllModals();
    if (busy || !canAfford(price)) return;
    if (session.locked) { limitReached(); return; }
    busy = true; roundX = 0; pendingGamble = 0;
    S.credits -= price; session.wagered += price; session.spins++;
    save();
    // The feature plays at the chosen stake: every value shown and paid
    // inside it (and the WIN meter) is in that stake's money.
    stakeMult = stake;
    // Bought features always pay on the $1 pay table, so the buy RTP shown in
    // the menu is the same at every denomination.
    ctx.payScale = C.denoms[C.denoms.length - 1].payScale;
    updateHud();
    var won = 0;
    try {
      if (stake > 1) { toast(stake + 'x STAKE · ' + fmt(bet()) + ' BET', '', 1600); }
      // Feature wins reach roundX through presentWins() and runGlide().
      if (b.id === 'FREE') await freeSpins(C.freeSpins.awarded, null, null, b.reelSet);
      else {
        var st = E.glideFromBuy(ctx, b.startPlanes, b.hudsonBoost);
        clearWins();
        await birdStrike(null); // silence pays reach roundX inside
        await runGlide(st);
      }
      won = cents(roundX);
    } finally {
      stakeMult = 1;
      applyDenom();
    }
    // roundX is in bets of the stake: pay it out at the stake, then go on at 1x.
    roundX = won / bet();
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
    var b = bet(), d = denom();
    var sym = function (k, cell) { return ART.symbol(k, cell || { value: 5 }, fmtX); };
    var cr = function (x) { return Math.round(x * d.payScale * betCredits()); };
    var pays = E.PAYING.slice().reverse().map(function (k) {
      var p = C.symbols[k].pays;
      return '<div class="pt-item">' + sym(k) + '<div><div class="nm">' + esc(C.symbols[k].name) + '</div><div class="pays"><b>5</b>' + cr(p[2]) + '<br><b>4</b>' + cr(p[1]) + '<br><b>3</b>' + cr(p[0]) + '</div></div></div>';
    }).join('');
    var gl = C.glide, rtp = C.rtp, sp = C.silencePays;
    var denomRows = C.denoms.map(function (x, i) { return '<tr' + (i === S.denomIndex ? ' class="on"' : '') + '><td>' + x.label + ' denomination' + (i === S.denomIndex ? ' (playing)' : '') + '</td><td>' + x.rtp.toFixed(1) + '%</td></tr>'; }).join('');
    return {
      paytable: '<p>243 ways: matching symbols on adjacent reels from the leftmost reel. Pays are in <b>credits</b> for your bet of <b>' + betCredits() + ' credits</b> at the <b>' + d.label + '</b> denomination (' + fmt(b) + '), per way. Each denomination has its own paytable: higher denominations pay more.</p><div class="pt-grid">' + pays + '</div>' +
        '<div class="feat">' + sym('WILD') + '<div><b>"MY AIRCRAFT" WILD</b><p>Reels 2-5. Substitutes for all paying symbols (not geese, planes, medallions or the Captain). In free spins it expands to cover its reel and adds x' + C.freeSpins.wildMultiplierEach + ' to the spin multiplier.</p></div></div>',
      features: '<div class="feat">' + sym('GOOSE') + '<div><b>BIRD STRIKE</b><p>' + gl.triggerGeese + ' or more geese anywhere trigger the Bird Strike. The engines fail, the cockpit goes quiet, and the Captain walks on to ask for input. Then the Glide begins: every goose becomes a locked plane, and planes already on screen lock too.</p></div></div>' +
        '<div class="feat">' + sym('PLANE', { value: 5 }) + '<div><b>GLIDE (HOLD & SPIN)</b><p>Locked planes keep their values. You get ' + gl.respins + ' respins; anything that lands resets them to ' + gl.respins + '. Fill all 15 positions and the engines restart: <b>HERO jackpot</b> and a fly-away. Otherwise the feature ends with a safe water landing and every value on the board is paid. Planes can carry the CHECKLIST, INPUT RECEIVED, SILENCE BROKEN or MIRACLE jackpots.</p></div></div>' +
        '<div class="feat">' + sym('HUDSON', { value: 0, effect: 'DOUBLE' }) + '<div><b>BLUE HUDSON · x2</b><p>Locks with its own value, then shoots every other value on the board and doubles it.</p></div></div>' +
        '<div class="feat">' + sym('HUDSON', { value: 0, effect: 'UPGRADE' }) + '<div><b>SILVER HUDSON · UPGRADE</b><p>Locks with its own value and spins the upgrade wheel (' + gl.upgradeWheel.map(function (u) { return '+' + fmtX(u.x); }).join(', ') + '). The amount it lands on is added to every other value on the board.</p></div></div>' +
        '<div class="feat">' + sym('HUDSON', { value: 0, effect: 'COLLECT' }) + '<div><b>GOLD HUDSON · COLLECT</b><p>Locks with its own value, then every value on the board, its own included, flies straight into your win. The values stay on the board and pay again when the Glide ends.</p></div></div>' +
        '<p class="note">Values cap at ' + fmtX(C.maxCellX) + ' per position. Jackpot planes are not changed by Hudson Rivers.</p>' +
        '<div class="feat">' + sym('GOLD') + '<div><b>JACKPOT HUDSON · WIN ALL</b><p>Rare. Pays every credit value on the board (they stay on the board and pay again at the end) and awards a jackpot: SILENCE BROKEN, MIRACLE or, rarely, HERO.</p></div></div>' +
        '<div class="feat">' + sym('GOOSE') + '<div><b>THE 23 SECONDS · SILENCE PAYS</b><p>After every Bird Strike the cockpit goes quiet for 23 seconds. Every second is a chance to win: a prize reel spins each second and lands on SILENCE or on a prize (' + sp.prizes.map(function (p) { return fmtX(p.x); }).join(', ') + '), paid at once. About 1 Bird Strike in 3 pays something during the silence.</p></div></div>' +
        '<div class="feat">' + sym('GOOSE', { color: 'GOLD' }) + '<div><b>THE FLOCKS · MINI GAMES</b><p>Some geese land banded in <b>blue</b>, <b>silver</b> or <b>gold</b>. Every goose still counts toward the Bird Strike. <b>' + C.flock.sameColorTrigger + ' or more of one color</b> on screen plays that color\'s mini game at once. Otherwise each banded goose flies up to its flock at the top of the screen, and the V formation grows. When a flock is full it takes off and pays <b>1 to 3 mini games</b>, which stack and play one after another. Flocks are kept per denomination and bet; free spins, Bird Strike screens and bonus buys do not add to them.</p>' +
        '<p><b>BLUE · ' + C.miniGames.FERRY.name + '</b>: the ferry heads out to the wings, stop by stop; each stop rescues more passengers and pays more (' + C.miniGames.FERRY.ladder.map(function (x) { return fmtX(x); }).join(' → ') + ').<br>' +
        '<b>SILVER · ' + C.miniGames.WHEEL.name + '</b>: one spin of a 16-segment wheel with credit prizes up to ' + fmtX(100) + ' and the CHECKLIST, INPUT RECEIVED and SILENCE BROKEN jackpots.<br>' +
        '<b>GOLD · ' + C.miniGames.CHECKLIST.name + '</b>: pick checklist cards until three jackpots match: CHECKLIST, INPUT RECEIVED, SILENCE BROKEN or MIRACLE.</p></div></div>' +
        '<div class="feat">' + sym('MEDAL') + '<div><b>SILENCE METER · FREE GAMES</b><p>A progressive meter of seconds of silence, kept separately for every denomination and bet. Every paid spin adds to it. When it reaches <b>0:' + C.silenceMeter.target + '</b> it awards ' + C.silenceMeter.freeSpins + ' free games and starts again. It only hits once enough has been played: on average about every ' + rtp.meterEvery + ' spins. Bonus buys do not add to it.</p></div></div>' +
        '<div class="feat">' + sym('MAYDAY') + '<div><b>MAYDAY CALL</b><p>The radio call for help. Flashes up during the Glide and resets respins to ' + gl.respins + '. Does not lock.</p></div></div>' +
        '<div class="feat">' + sym('SULLY') + '<div><b>CAPTAIN COLLECT</b><p>Reel 5 only. The Captain collects the value of every plane on screen, including plane jackpots.</p></div></div>' +
        '<div class="feat">' + sym('MEDAL') + '<div><b>CLEARED FOR TAKEOFF · FREE SPINS</b><p>A Miracle Medallion on reels 1, 3 and 5 awards ' + C.freeSpins.awarded + ' free spins (retrigger +' + C.freeSpins.retrigger + '). Expanding x' + C.freeSpins.wildMultiplierEach + ' wilds, more geese: a Bird Strike can happen mid-feature.</p></div></div>' +
        '<h3>BUY FEATURE</h3><p>Pick a stake (' + C.buyStakes.join('x, ') + 'x your bet); the feature plays at that stake and the price scales with it. At 1x: ' + C.bonusBuy.map(function (x) { return '<b>' + esc(x.name) + '</b>: ' + x.priceX + 'x bet (' + fmt(x.priceX * b) + '). ' + esc(x.desc); }).join('<br>') + '</p>' +
        '<h3>ALTITUDE CHECK (GAMBLE)</h3><p>Optional after a base-game win: will the next altimeter reading be above or below ' + C.gamble.threshold.toLocaleString() + ' ft? A fair 50/50 to double, up to ' + C.gamble.maxRounds + ' times or ' + C.gamble.maxWinX + 'x bet. Turn it off in Settings.</p>',
      jackpots: '<table class="kv">' + C.jackpotOrder.map(function (k) { var j = C.jackpots[k]; return '<tr><td>' + j.name + ' (' + j.label + ')' + (j.progressive ? ' · progressive, seed ' + j.seed + 'x bet' : ' · fixed') + '</td><td>' + fmt(cents(E.jackpotValue(S.meters, k))) + '</td></tr>'; }).join('') + '</table>' +
        '<p>HERO is won by filling the Glide board (the engines restart and the aircraft flies away) or, rarely, by a Jackpot Hudson. MIRACLE and SILENCE BROKEN come from planes, Jackpot Hudsons and the mini games; CHECKLIST and INPUT RECEIVED come from planes and the mini games. Progressive meters grow by a share of every paid spin and each plane that locks adds to HERO. Meters scale with your bet (each bet level has its own meter in effect).</p>',
      story: '<p>The game follows US Airways Flight 1549, 15 January 2009 (times from the NTSB report):</p><ul class="timeline">' +
        '<li><span>15:24:54</span><div>Cleared for takeoff, LaGuardia runway 4 → <b>base game</b>: takeoff and climb. The altitude readout climbs.</div></li>' +
        '<li><span>15:27:11</span><div>Canada geese strike both engines at about 2,800 ft → <b>6+ geese: Bird Strike</b>.</div></li>' +
        '<li><span>15:27:23</span><div>"My aircraft." "Your aircraft." → the <b>WILD</b>.</div></li>' +
        '<li><span>15:27:32</span><div>The Captain radios “Mayday, mayday, mayday… we’ve lost thrust in both engines” → <b>MAYDAY</b> resets respins.</div></li>' +
        '<li><span>~15:28</span><div>First Officer Jeffrey Skiles runs the dual-engine-failure checklist → <b>CHECKLIST</b> jackpot.</div></li>' +
        '<li><span>~15:29</span><div>LaGuardia and Teterboro ruled out; the Hudson chosen → <b>HUDSON RIVER</b> modifiers.</div></li>' +
        '<li><span>15:30:41</span><div>"Brace for impact." → the landing cinematic.</div></li>' +
        '<li><span>15:30:43</span><div>Water landing, about 208 seconds after the strike → <b>Glide ends</b>.</div></li>' +
        '<li><span>minutes</span><div>Ferries and responders reach the aircraft; all 155 aboard survive → <b>155 / 155 SAVED</b>.</div></li></ul>' +
        '<h3>THE REHEARSAL BEAT</h3><p>A deadpan nod to the cockpit-communication theme in Nathan Fielder’s <i>The Rehearsal</i>: after the bird strike the game holds a long silence, then the Captain walks across the reels and calmly asks for input ("Got any ideas?"). In the real cockpit voice recording that question comes late in the glide (First Officer Skiles answered "Actually not."); the game moves it for timing. The joke is the slot machine and the rehearsal, never the crew. The silence always runs 23 seconds on the clock; Settings can compress it.</p>' +
        '<p>Captain Chesley "Sully" Sullenberger: US Air Force Academy, F-4 Phantom II pilot, glider pilot, safety expert, about 20,000 flight hours. Flight attendants Sheila Dail, Donna Dent and Doreen Welsh led the evacuation. The fly-away is fiction; everything else happened.</p>',
      rules: '<h3>RTP BY DENOMINATION</h3><table class="kv">' + denomRows + '</table>' +
        '<p class="note">Like casino cabinets, higher denominations return more. The line pays change with the denomination; feature values, silence pays and jackpots are the same multiples of the bet at every denomination.</p>' +
        '<table class="kv">' +
        '<tr><td>Theoretical RTP at $1 (simulated, ' + (rtp.spins / 1e6) + 'M spins)</td><td>' + rtp.total + '%</td></tr>' +
        '<tr><td>· base game ways</td><td>' + rtp.base + '%</td></tr><tr><td>· Captain Collect</td><td>' + rtp.collect + '%</td></tr>' +
        '<tr><td>· Glide (incl. jackpots)</td><td>' + rtp.glide + '%</td></tr><tr><td>· Free spins</td><td>' + rtp.free + '%</td></tr>' +
        '<tr><td>· Silence pays</td><td>' + rtp.silence + '%</td></tr><tr><td>· Flock mini games</td><td>' + rtp.mini + '%</td></tr><tr><td>· Silence meter free games</td><td>' + rtp.meter + '%</td></tr>' +
        '<tr><td>· of which jackpots</td><td>' + rtp.jackpots + '%</td></tr>' +
        '<tr><td>Bonus buys RTP (at $1)</td><td>' + rtp.buys.GLIDE + '% / ' + rtp.buys.ENHANCED + '% / ' + rtp.buys.FREE + '%</td></tr>' +
        '<tr><td>Volatility</td><td>' + C.volatility + '</td></tr><tr><td>Hit frequency</td><td>' + rtp.hitFrequency + '%</td></tr>' +
        '<tr><td>Bird Strike (Glide), average</td><td>1 in ' + rtp.glideEvery + ' spins</td></tr>' +
        '<tr><td>Free spins, average</td><td>1 in ' + rtp.freeEvery + ' spins</td></tr>' +
        '<tr><td>Flock mini games, average</td><td>1 in ' + rtp.miniEvery + ' spins</td></tr>' +
        '<tr><td>Full board (HERO), average</td><td>1 in ~' + rtp.fullBoardEvery.toLocaleString() + ' spins</td></tr>' +
        '<tr><td>Silence meter free games, average</td><td>1 in ' + rtp.meterEvery + ' spins</td></tr>' +
        '<tr><td>Ways</td><td>243</td></tr></table>' +
        '<p>RTP is a long-run average over millions of spins; any session can be far above or below it. Every result comes from a random number generator; nothing in the game depends on your previous results, and there is no near-miss weighting. Reel tension only appears when the real result already shows 4+ geese or medallions on reels 1 and 3. Denominations: ' + C.denoms.map(function (x) { return x.label; }).join(', ') + '. Bets: ' + C.creditBets.join(', ') + ' credits. <b>Play credits only:</b> they have no cash value and cannot be bought or cashed out.</p>' +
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
      '<div class="row"><label>Music</label><select id="sMusic">' + opt(true, st.music, 'On') + opt(false, st.music, 'Off') + '</select></div>' +
      '<div class="row"><label>Speak Sully’s lines (browser voice)</label><select id="sVoice">' + opt(false, st.voice, 'Off (subtitles only)') + opt(true, st.voice, 'On') + '</select></div>' +
      '<div class="row"><label>Turbo</label><select id="sTurbo">' + opt(false, st.turbo, 'Off') + opt(true, st.turbo, 'On') + '</select></div>' +
      '<div class="row"><label>The silence (after bird strike)</label><select id="sSilence">' + opt('rehearsal', st.silenceMode, 'Rehearsal: real time, 23 s') + opt('compressed', st.silenceMode, 'Compressed: 23 s clock in ~7 s') + '</select></div>' +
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
        if (/^G[BSG]$/.test(s)) return { sym: 'GOOSE', color: { B: 'BLUE', S: 'SILVER', G: 'GOLD' }[s.charAt(1)] };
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
    flock:   [['GB', 'QRH', 'ATT'], ['WNG', 'GS', 'FER'], ['QRH', 'ALT', 'GOOSE'], ['TWR', 'GG', 'WNG'], ['GB', 'QRH', 'VST']],
    triB:    [['GB', 'QRH', 'ATT'], ['WNG', 'FER', 'GB'], ['QRH', 'ALT', 'TWR'], ['GB', 'CAP', 'WNG'], ['ATT', 'QRH', 'VST']],
    triS:    [['QRH', 'GS', 'ATT'], ['WNG', 'FER', 'ALT'], ['GS', 'ALT', 'TWR'], ['TWR', 'CAP', 'WNG'], ['ATT', 'GS', 'VST']],
    triG:    [['QRH', 'ATT', 'GG'], ['GG', 'FER', 'ALT'], ['QRH', 'ALT', 'TWR'], ['TWR', 'GG', 'WNG'], ['ATT', 'QRH', 'VST']],
    oneB:    [['QRH', 'CAP', 'ATT'], ['WNG', 'FER', 'ALT'], ['QRH', 'GB', 'TWR'], ['TWR', 'CAP', 'WNG'], ['ATT', 'QRH', 'VST']],
    oneG:    [['QRH', 'CAP', 'ATT'], ['WNG', 'FER', 'ALT'], ['QRH', 'GG', 'TWR'], ['TWR', 'CAP', 'WNG'], ['ATT', 'QRH', 'VST']],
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
  function HUD(idx, effect, v, add) { return { idx: idx, type: 'HUDSON', effect: effect, value: v, add: add }; }
  function GOLD(idx, tier) { return { idx: idx, type: 'GOLD', tier: tier }; }
  function MAYDAY(idx) { return { idx: idx, type: 'MAYDAY' }; }

  async function testGlide(cells, script) {
    var st = E.glideFromBuy(ctx, 0, 1);
    st.cells = cells; st.script = script || [];
    clearWins();
    if (testIntro === 'skip' && !testSilence) inFeature++; // runGlide() releases it
    else await birdStrike(null);
    await runGlide(st);
  }
  async function testScreen(key, fsScript) { await playSpin(E.spin(ctx, { grid: tgrid(TGRID[key]) }), fsScript); }

  var TESTS = [
    { g: 'BASE GAME', id: 'big', name: 'Big Win', d: 'Five Captains across', run: function () { return testScreen('big'); } },
    { g: 'BASE GAME', id: 'mega', name: 'Mega Win', d: 'Towers and Captains', run: function () { return testScreen('mega'); } },
    { g: 'BASE GAME', id: 'miracle', name: 'Miracle Win', d: 'Top celebration: BIG, MEGA, MIRACLE', run: function () { return testScreen('miracle'); } },
    { g: 'BASE GAME', id: 'collect', name: 'Captain Collect', d: 'Sully collects 4 planes + Mini + Minor', run: function () { return testScreen('collect'); } },
    { g: 'BASE GAME', id: 'strike', name: 'Bird Strike from a spin', d: '6 geese land, real Glide odds', run: function () { return testScreen('strike'); } },
    { g: 'FREE SPINS', id: 'free', name: 'Free spins trigger', d: '3 medallions, real free-spin odds', run: function () { return testScreen('medals'); } },
    { g: 'FREE SPINS', id: 'allwild', name: 'Full screen of wilds', d: 'First free spin: all 4 wild reels expand, x8', run: function () { return testScreen('medals', [tgrid(TGRID.allWild)]); } },
    { g: 'FREE SPINS', id: 'retrigger', name: 'Retrigger', d: 'First free spin lands 3 medallions: +5 spins', run: function () { return testScreen('medals', [tgrid(TGRID.medals)]); } },
    { g: 'FREE SPINS', id: 'fsstrike', name: 'Bird Strike inside free spins', d: 'First free spin lands 6 geese', run: function () { return testScreen('medals', [tgrid(TGRID.strike)]); } },
    { g: 'FLOCKS & MINI GAMES', id: 'flock', name: 'Geese fly to the flocks', d: 'Two blue, one silver and one gold goose fly up', run: function () { var j = flocksNow(); FL.order.forEach(function (c) { j[c] = Math.min(j[c], FL.colors[c].size - 4); }); renderFlocks(); return testScreen('flock'); } },
    { g: 'FLOCKS & MINI GAMES', id: 'ferry', name: '3 blue: Ferry Run', d: 'Three blue geese, real odds', run: function () { return testScreen('triB'); } },
    { g: 'FLOCKS & MINI GAMES', id: 'wheel', name: '3 silver: Rescue Wheel', d: 'Three silver geese, real odds', run: function () { return testScreen('triS'); } },
    { g: 'FLOCKS & MINI GAMES', id: 'pick', name: '3 gold: Checklist Pick', d: 'Three gold geese: match 3 jackpots', run: function () { return testScreen('triG'); } },
    { g: 'FLOCKS & MINI GAMES', id: 'tip', name: 'Blue flock takes off: 3 games', d: 'The last bird fills the flock; 3 stacked Ferry Runs',
      run: function () { flocksNow().BLUE = C.flock.colors.BLUE.size - 1; renderFlocks(); testTipRng = function () { return 0.999; }; return testScreen('oneB'); } },
    { g: 'FLOCKS & MINI GAMES', id: 'tipgold', name: 'Gold flock takes off', d: 'The gold flock fills: Checklist Pick',
      run: function () { flocksNow().GOLD = C.flock.colors.GOLD.size - 1; renderFlocks(); testTipRng = function () { return 0; }; return testScreen('oneG'); } },
    { g: 'THE 23 SECONDS', id: 'silencepay', name: 'Silence pays', d: 'Two seconds of the silence pay (5x at 0:04, 25x at 0:15)',
      run: function () { var r = []; for (var i = 0; i < C.silencePays.seconds; i++) r.push(0); r[3] = 5; r[14] = 25; testSilence = r; return testGlide(tboard(START), []); } },
    { g: 'THE 23 SECONDS', id: 'meter', name: 'Silence meter: free games', d: 'The meter reaches 0:23 and pays ' + C.silenceMeter.freeSpins + ' free games', run: function () { return meterFreeGames(); } },
    { g: 'GLIDE (HOLD & SPIN)', id: 'glide', name: 'Glide, real odds', d: '6 planes, then normal play', run: function () { var st = E.glideFromBuy(ctx, 6, 1); clearWins(); return (testIntro === 'skip' ? (inFeature++, Promise.resolve()) : birdStrike(null)).then(function () { return runGlide(st); }); } },
    { g: 'GLIDE (HOLD & SPIN)', id: 'land', name: 'Water landing', d: 'Nothing lands: straight to the Hudson, 155 saved', run: function () { return testGlide(tboard(START), []); } },
    { g: 'GLIDE (HOLD & SPIN)', id: 'double', name: 'Blue Hudson: x2', d: 'Shoots every value on the board and doubles it', run: function () { return testGlide(tboard(START), [[P(2, 10)], [HUD(7, 'DOUBLE', 5)], [P(12, 3)]]); } },
    { g: 'GLIDE (HOLD & SPIN)', id: 'upgrade', name: 'Silver Hudson: Upgrade', d: 'The upgrade wheel lands on +3x; every value gets it', run: function () { return testGlide(tboard(START), [[P(2, 10)], [HUD(7, 'UPGRADE', 5, 3)], [P(12, 3)]]); } },
    { g: 'GLIDE (HOLD & SPIN)', id: 'gcollect', name: 'Gold Hudson: Collect', d: 'Every value flies into the WIN meter, then play goes on', run: function () { return testGlide(tboard(START), [[P(2, 10)], [HUD(7, 'COLLECT', 5)], [P(12, 3)]]); } },
    { g: 'GLIDE (HOLD & SPIN)', id: 'mayday', name: 'Mayday: respins reset', d: 'Down to the last respin, then a Mayday call', run: function () { return testGlide(tboard(START), [[], [], [MAYDAY(5)], [P(11, 4)]]); } },
    { g: 'GLIDE (HOLD & SPIN)', id: 'jps', name: 'Jackpot planes', d: 'Mini, Minor, Maxi and Major planes pay at landing', run: function () { return testGlide(tboard(START.slice(0, 4).concat([[1, 'MINI'], [7, 'MINOR'], [9, 'MAXI']])), [[P(13, 'MAJOR')]]); } },
    { g: 'JACKPOTS', id: 'goldMaxi', name: 'Jackpot Hudson: Silence Broken', d: 'Win All + Maxi jackpot', run: function () { return testGlide(tboard(START), [[P(3, 5)], [GOLD(9, 'MAXI')]]); } },
    { g: 'JACKPOTS', id: 'goldMajor', name: 'Jackpot Hudson: Miracle', d: 'Win All + Major jackpot', run: function () { return testGlide(tboard(START), [[P(3, 5)], [GOLD(9, 'MAJOR')]]); } },
    { g: 'JACKPOTS', id: 'goldGrand', name: 'Jackpot Hudson: Hero', d: 'Win All + Grand jackpot', run: function () { return testGlide(tboard(START), [[P(3, 5)], [GOLD(9, 'GRAND')]]); } },
    { g: 'JACKPOTS', id: 'full', name: 'Full board: fly-away', d: 'All 15 locked: HERO jackpot cinematic', run: function () { return testGlide(tboard(START), [[P(1, 3), P(2, 5)], [P(3, 2)], [P(5, 10), P(7, 4)], [P(9, 1)], [P(11, 8), P(12, 2)], [P(13, 15)]]); } },
    { g: 'JACKPOTS', id: 'everything', name: 'Everything at once', d: 'Jackpot planes, all 3 Hudson Rivers, Mayday, a Jackpot Hudson, full board',
      run: function () {
        return testGlide(tboard(START), [
          [P(1, 10), P(2, 'MINI')], [HUD(3, 'DOUBLE', 5)], [], [], [MAYDAY(5)],
          [HUD(7, 'UPGRADE', 8, 2)], [GOLD(9, 'MAJOR')], [HUD(11, 'COLLECT', 10)], [P(12, 25), P(13, 'MAXI'), P(5, 15)]
        ]);
      } }
  ];

  function openTestLab() {
    if (busy) { toast('FINISH THE CURRENT SPIN FIRST', '', 1600); return; }
    var groups = [];
    TESTS.forEach(function (t) { if (groups.indexOf(t.g) < 0) groups.push(t.g); });
    var opt = function (v, label) { return '<option value="' + v + '"' + (v === testIntro ? ' selected' : '') + '>' + label + '</option>'; };
    var m = openModal('<h2>TEST LAB</h2><p class="note"><b>Test only.</b> Each button plays one outcome on demand at your current bet (' + fmt(bet()) + ', ' + denom().label + '). ' +
      'Nothing is charged or paid: credits, jackpots and stats are restored when the test ends.</p>' +
      '<div class="row"><label>Bird strike intro</label><select id="tIntro">' + opt('short', 'Compressed silence (~7 s)') + opt('full', 'Full Rehearsal silence (23 s)') + opt('skip', 'Skip: straight to the board') + '</select></div>' +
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
      credits: S.credits, meters: JSON.parse(JSON.stringify(S.meters)), rehearsal: S.rehearsal, silence: JSON.parse(JSON.stringify(S.silence)), flocks: JSON.parse(JSON.stringify(S.flocks)),
      silenceMode: S.settings.silenceMode, session: JSON.parse(JSON.stringify(session))
    };
    busy = true; testing = true; roundX = 0; pendingGamble = 0;
    S.settings.silenceMode = testIntro === 'full' ? 'rehearsal' : 'compressed';
    stage.classList.add('testing'); $('testBadge').hidden = false;
    updateHud();
    var failed = null;
    try { await t.run(); } catch (e) { failed = e; if (window.console) console.error(e); }
    var shown = roundX;
    S.settings.silenceMode = keep.silenceMode;
    S.credits = keep.credits;
    Object.keys(keep.meters).forEach(function (k) { S.meters[k] = keep.meters[k]; });
    S.rehearsal = keep.rehearsal; setRehearsal();
    S.silence = keep.silence; testSilence = null;
    S.flocks = keep.flocks; testTipRng = null; flockView = null; renderFlocks();
    miniEl.hidden = true; stage.classList.remove('minigame');
    Object.keys(keep.session).forEach(function (k) { session[k] = keep.session[k]; });
    inFeature = 0; testing = false; busy = false; roundX = 0;
    stage.classList.remove('testing'); $('testBadge').hidden = true;
    musicBed = 'base'; SND.music('base', 1);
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
    var sel = { count: C.responsible.autoplayCounts[1], loss: C.responsible.autoplayLossLimitsX[1], single: 0, feature: false };
    var row = function (key, list, label) { return '<div class="row"><label>' + label + '</label><div class="choice-row" data-k="' + key + '">' + list.map(function (v) { return '<button class="btn" data-v="' + v[0] + '">' + v[1] + '</button>'; }).join('') + '</div></div>'; };
    var m = openModal('<h2>AUTOPLAY</h2><p class="note">Features and mini games play out and autoplay carries on. It stops at your loss limit, when a time limit is reached, or when you press STOP / Space.</p>' +
      row('count', C.responsible.autoplayCounts.map(function (v) { return [v, v + ' spins']; }), 'Number of spins') +
      row('loss', C.responsible.autoplayLossLimitsX.map(function (v) { return [v, fmt(v * bet())]; }), 'Stop if credit falls by') +
      row('single', [[0, 'Off'], [25, fmt(25 * bet())], [100, fmt(100 * bet())]], 'Stop on a single win of') +
      row('feature', [['false', 'No'], ['true', 'Yes']], 'Stop after a feature') +
      '<div class="actions"><button class="btn" data-close>CANCEL</button><button class="btn gold" id="aGo">START AUTOPLAY</button></div>', { cls: 'sm' });
    function paint() { m.el.querySelectorAll('.choice-row').forEach(function (r) { var k = r.dataset.k; r.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', String(sel[k]) === b.dataset.v); }); }); }
    m.el.querySelectorAll('.choice-row button').forEach(function (b) { b.onclick = function () { var k = b.parentNode.dataset.k; sel[k] = k === 'feature' ? b.dataset.v === 'true' : +b.dataset.v; SND.click(); paint(); }; });
    paint();
    m.el.querySelector('#aGo').onclick = function () {
      m.close();
      auto = { left: sel.count, lossLimit: sel.loss * bet(), startCredits: S.credits, singleWin: sel.single * bet(), stopOnFeature: sel.feature };
      tallyStart(sel.count);
      updateHud();
      spin();
    };
  }

  var buyStake = 1;
  function openBuy() {
    if (busy) return;
    var unit = bet();
    if (C.buyStakes.indexOf(buyStake) < 0) buyStake = 1;
    var m = openModal('<h2>BUY FEATURE</h2><p class="note">Pick a stake, then a feature. The feature plays at your bet (' + fmt(unit) + ') times the stake, and every prize in it scales the same way. RTP is shown for each.</p>' +
      '<div class="stake-row"><span>STAKE</span>' + C.buyStakes.map(function (k) { return '<button class="stake' + (k === buyStake ? ' on' : '') + '" data-stake="' + k + '">' + k + 'x<small>' + fmt(unit * k) + ' BET</small></button>'; }).join('') + '</div>' +
      '<div class="buy-list"></div>', { cls: '' });
    var list = m.el.querySelector('.buy-list');
    function draw() {
      m.el.querySelectorAll('.stake').forEach(function (b) { b.classList.toggle('on', +b.dataset.stake === buyStake); });
      list.innerHTML = C.bonusBuy.map(function (b, i) {
        var icon = b.id === 'FREE' ? 'MEDAL' : (b.id === 'ENHANCED' ? 'HUDSON' : 'GOOSE');
        var price = b.priceX * unit * buyStake;
        return '<div class="buy-item">' + ART.symbol(icon, { value: 0 }, fmtX) + '<div class="info"><b>' + esc(b.name).toUpperCase() + '</b><span>' + esc(b.desc) + ' ' + b.priceX + 'x bet · RTP ' + C.rtp.buys[b.id] + '%.</span></div><button class="btn gold price" data-buy="' + i + '"' + (canAfford(price) ? '' : ' disabled') + '>' + fmt(price) + (buyStake > 1 ? '<small>' + buyStake + 'x STAKE</small>' : '') + '</button></div>';
      }).join('');
      list.querySelectorAll('[data-buy]').forEach(function (btn) {
        btn.onclick = function () {
          var b = C.bonusBuy[+btn.dataset.buy], k = buyStake, price = b.priceX * unit * k;
          var c = openModal('<h2>CONFIRM</h2><p>Buy <b>' + esc(b.name) + '</b> at <b>' + k + 'x stake</b> (plays at a ' + fmt(unit * k) + ' bet) for <b>' + fmt(price) + '</b>?</p><div class="actions"><button class="btn" data-close>CANCEL</button><button class="btn gold" id="bOk">BUY ' + fmt(price) + '</button></div>', { cls: 'sm' });
          c.el.querySelector('#bOk').onclick = function () { SND.click(); buyFeature(b, k); };
        };
      });
    }
    m.el.querySelectorAll('.stake').forEach(function (b) { b.onclick = function () { buyStake = +b.dataset.stake; SND.click(); draw(); }; });
    draw();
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
        if (rounds >= C.gamble.maxRounds || pot * 2 > C.gamble.maxWinX * bet()) { toast('ALTITUDE CHECK LIMIT REACHED · WIN COLLECTED', 'green'); await wait(900, false); finish(); return; }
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
      session.locked = true; stopAuto('PLAY LIMIT REACHED'); limitReached(); return;
    }
    if (session.realityDue && !modalStack.length) {
      session.realityDue = false; session.lastReality = Date.now(); stopAuto('REALITY CHECK');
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
    $('spinBtn').onclick = function () { SND.resume(); if (auto) { stopAuto('STOPPED BY YOU'); return; } spin(); };
    $('betDown').onclick = function () { if (busy) return; S.betIndex = Math.max(0, S.betIndex - 1); pendingGamble = 0; SND.click(); save(); renderAfterBet(); };
    $('betUp').onclick = function () { if (busy) return; S.betIndex = Math.min(C.creditBets.length - 1, S.betIndex + 1); pendingGamble = 0; SND.click(); save(); renderAfterBet(); };
    $('maxBet').onclick = function () { if (busy) return; S.betIndex = C.creditBets.length - 1; pendingGamble = 0; SND.click(); save(); renderAfterBet(); };
    $('denomBtn').onclick = function () { if (busy || auto) return; SND.click(); openDenom(); };
    $('autoBtn').onclick = function () { SND.click(); if (auto) stopAuto('STOPPED BY YOU'); else openAutoplay(); };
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
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); SND.resume(); if (auto) { stopAuto('STOPPED BY YOU'); return; } spin(); }
      else if (e.key === 'm' || e.key === 'M') $('muteBtn').click();
      else if (e.key === 'i' || e.key === 'I') openHelp();
    });
  }
  // Denomination select, like a cabinet's denom screen.
  function openDenom() {
    var m = openModal('<h2>SELECT DENOMINATION</h2><p class="note">What one credit is worth. Higher denominations have richer paytables: the return to player rises with the denomination. Each denomination and bet keeps its own silence meter.</p><div class="denom-grid">' +
      C.denoms.map(function (d, i) {
        return '<button class="denom-btn' + (i === S.denomIndex ? ' on' : '') + '" data-d="' + i + '"><b>' + d.label + '</b><span>RTP ' + d.rtp.toFixed(1) + '%</span><span>' + C.creditBets[0] + '–' + C.creditBets[C.creditBets.length - 1] + ' credits: ' + fmt(C.creditBets[0] * d.cents) + '–' + fmt(C.creditBets[C.creditBets.length - 1] * d.cents) + '</span></button>';
      }).join('') + '</div>', { cls: 'sm' });
    m.el.querySelectorAll('[data-d]').forEach(function (b) {
      b.onclick = function () { S.denomIndex = +b.dataset.d; applyDenom(); pendingGamble = 0; SND.click(); save(); m.close(); renderAfterBet(); toast(denom().label + ' · RTP ' + denom().rtp.toFixed(1) + '%', 'green', 1500); };
    });
  }
  function renderAfterBet() {
    // Re-render plane values on screen for the new bet.
    if (lastGrid) for (var r = 0; r < 5; r++) setStrip(r, lastGrid[r]);
    renderFlocks();
    updateHud();
  }

  /* ============================================================ BOOT */
  var FACTS = [
    'On 15 January 2009, US Airways Flight 1549 struck a flock of Canada geese about two minutes after takeoff from LaGuardia, losing thrust in both engines.',
    'Captain Chesley “Sully” Sullenberger and First Officer Jeffrey Skiles glided the Airbus A320 onto the Hudson River about 208 seconds after the bird strike.',
    'All 155 people aboard, 150 passengers and 5 crew, survived. Ferries and rescue boats reached the aircraft within minutes.',
    'Sullenberger graduated from the US Air Force Academy, flew F-4 Phantom IIs, was a glider pilot and had about 20,000 flight hours.',
    'Seconds after the strike the Captain radioed: “Mayday, mayday, mayday… hit birds, we’ve lost thrust in both engines.”',
    'Flight attendants Sheila Dail, Donna Dent and Doreen Welsh evacuated the cabin onto the wings and slide-rafts.',
    'This game rehearses that afternoon. Repeatedly. On a slot machine.'
  ];
  function boot() {
    document.body.insertAdjacentHTML('afterbegin', ART.DEFS);
    $('loadPortrait').innerHTML = ART.portrait();
    $('bgSkyline').innerHTML = ART.skylineSvg();
    renderJackpots(); buildFlocks(); renderFlocks(); buildReels(); sullyInit(); buildHowto(); bind(); layout();
    // Pre-render every symbol to a bitmap during the loading screen.
    var artReady = ART.prepare().then(function () { if (!busy && lastGrid) for (var r = 0; r < 5; r++) setStrip(r, lastGrid[r]); prepSpare('base'); });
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
      if (p >= 100) { clearInterval(piv); artReady.then(function () { var b = $('boardBtn'); b.disabled = false; b.textContent = 'BOARD FLIGHT 1549'; }); }
    }, 180);
    $('boardBtn').onclick = function () {
      clearInterval(fiv);
      SND.resume(); SND.setVolume(S.settings.volume); SND.setMuted(S.settings.muted); SND.setMusic(S.settings.music);
      SND.engine(0.35);
      SND.music('base', 2);
      $('loading').hidden = true;
      layout();
      session.start = Date.now(); session.lastReality = Date.now();
      setInterval(tickSession, 1000);
    };
    window.HH = { state: S, session: session, testRun: testRun, TESTS: TESTS, setTestIntro: function (v) { testIntro = v; }, artReady: function () { return ART.ready(); }, payScale: function () { return ctx.payScale; }, tease: function () { sullyTease(); } };
  }
  boot();
})();
