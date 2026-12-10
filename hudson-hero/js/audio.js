/* =============================================================================
 * HUDSON HERO — audio.js
 * -----------------------------------------------------------------------------
 * PLACEHOLDER AUDIO, synthesised in the browser so the game needs no sound
 * files. Each cue maps to a final recorded asset (see README "Audio").
 *
 * How it works:
 *  1. At load, every cue is rendered once with an OfflineAudioContext and
 *     normalised to a set loudness, with enough high-frequency content to
 *     come through phone speakers.
 *  2. Playback has two modes:
 *     - 'web'   Web Audio buffers (desktop browsers). Volume slider and
 *               engine pitch ramps work.
 *     - 'media' Plain <audio> elements playing WAV copies of the cues
 *               (iPhone/iPad). Media elements play with the silent switch on
 *               (in Safari) and work in more in-app browsers. The WAVs are
 *               data: URIs, not blob: URLs, because sandboxed in-app viewers
 *               (e.g. a chat app's file preview) often refuse blob media.
 *               A pool of elements is unlocked on the first tap, as mobile
 *               browsers require.
 *     'auto' picks media on iPhone/iPad, web elsewhere, and falls back to
 *     media if Web Audio stays blocked after a tap.
 *  3. The two background loops (engine hum, cockpit ambience) always play
 *     through Web Audio when it is running, in either mode: buffer loops
 *     there are sample-accurate, while <audio loop> leaves a small gap at
 *     every restart. Each loop is rendered with its tail crossfaded into
 *     its head, so the seam is inaudible. On iPhone/iPad a silent looping
 *     <audio> element keeps the page in the "playback" audio session, so
 *     Web Audio is not muted by the silent switch. If Web Audio is not
 *     running, loops fall back to <audio loop>.
 * Nothing plays until the player taps (browser autoplay rules).
 * ========================================================================== */
(function (root) {
  'use strict';
  var AC = root.AudioContext || root.webkitAudioContext;
  var OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
  var isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var SR = 44100;

  var volume = 0.8, muted = false, musicOn = true, pref = 'auto', mode = null;
  var engineLevel = 0, ambOn = false, ambLevel = 1, unlockedOnce = false;

  /* ------------------------------------------------ offline synthesis
   * These helpers only run while a cue is being rendered: `c` is the
   * OfflineAudioContext and `out` its input. */
  var c = null, out = null, NOISE = null;
  function noise() {
    if (!NOISE) {
      var len = Math.max(c.sampleRate * 2, c.length || 0), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      NOISE = b;
    }
    var s = c.createBufferSource(); s.buffer = NOISE; s.loop = true; return s;
  }
  function env(g, t, a, peak, d, sustain, r) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(sustain, 0.0001), t + a + d);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d + r);
  }
  function tone(freq, dur, type, peak, when) {
    var t = when || 0, o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    o.connect(g); g.connect(out);
    env(g, t, 0.01, peak, dur * 0.3, peak * 0.4, dur * 0.7);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function sweep(f0, f1, dur, type, peak, when) {
    var t = when || 0, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(g); g.connect(out);
    env(g, t, 0.02, peak, dur * 0.3, peak * 0.6, dur * 0.7);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function burst(dur, type, freq, peak, when, q) {
    var t = when || 0, n = noise(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = type; f.frequency.setValueAtTime(freq, t); if (q) f.Q.value = q;
    n.connect(f); f.connect(g); g.connect(out);
    env(g, t, 0.005, peak, dur * 0.2, peak * 0.3, dur * 0.8);
    n.start(t); n.stop(t + dur + 0.05);
  }
  function noiseSweep(f0, f1, dur, peak, when, q) {
    var t = when || 0, n = noise(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.Q.value = q || 0.8;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    n.connect(f); f.connect(g); g.connect(out);
    env(g, t, 0.05, peak, dur * 0.4, peak * 0.7, dur * 0.6);
    n.start(t); n.stop(t + dur + 0.05);
  }
  function steady(build, dur) { // constant-level layer for seamless loops
    var g = c.createGain(); g.gain.value = 1; g.connect(out); build(g, dur);
  }
  function arp(notes, step, type, peak, len) { notes.forEach(function (f, i) { tone(f, len || 0.35, type, peak, i * step); tone(f * 2, (len || 0.35) * 0.6, 'sine', peak * 0.25, i * step); }); }

  var LOOP_XF = 0.5; // loops: extra tail rendered, then crossfaded into the head
  /* Cue table: [seconds, target peak 0..1, render fn, isMusic]. */
  var CUES = {
    click:     [0.15, 0.35, function () { tone(1200, 0.05, 'square', 0.5); }],
    spinStart: [0.40, 0.35, function () { noiseSweep(900, 3200, 0.3, 0.7); }],
    reelStop:  [0.30, 0.60, function () { burst(0.05, 'bandpass', 2600, 0.8, 0, 1.2); tone(220, 0.14, 'triangle', 0.9); tone(440, 0.08, 'square', 0.25); }],
    tension:   [0.75, 0.45, function () { tone(330, 0.6, 'sawtooth', 0.4); tone(349, 0.6, 'sawtooth', 0.4, 0.05); }],
    goose:     [0.45, 0.55, function () { sweep(640, 470, 0.14, 'square', 0.6); sweep(610, 450, 0.18, 'square', 0.6, 0.16); }],
    win:       [0.90, 0.70, function () { arp([659, 784, 988], 0.09, 'triangle', 0.5); }],
    winBig:    [1.10, 0.80, function () { arp([523, 659, 784, 1047, 1319], 0.09, 'triangle', 0.5); }],
    tick:      [0.08, 0.25, function () { tone(2200, 0.03, 'square', 0.5); }],
    coin:      [0.16, 0.30, function () { tone(1568, 0.05, 'square', 0.35); tone(2349, 0.09, 'triangle', 0.5, 0.03); }],
    clock:     [0.12, 0.22, function () { burst(0.02, 'bandpass', 3200, 0.7, 0, 4); tone(1800, 0.03, 'sine', 0.3); }],
    bell:      [1.60, 0.70, function () { tone(1319, 1.3, 'sine', 0.7); tone(2637, 0.9, 'sine', 0.25); tone(1976, 1.1, 'sine', 0.3, 0.12); }],
    chime:     [1.40, 0.60, function () { tone(1047, 0.8, 'sine', 0.7); tone(1319, 0.9, 'sine', 0.5, 0.22); }],
    birdStrike:[5.00, 0.95, function () {
      [0, 0.12, 0.3, 0.42].forEach(function (w) { burst(0.25, 'lowpass', 700, 1, w); burst(0.12, 'bandpass', 1500, 0.7, w, 1); tone(110, 0.3, 'sine', 0.7, w); });
      burst(1.2, 'bandpass', 1800, 0.3, 0.5, 2);
      noiseSweep(1500, 300, 4, 0.35, 0.5); sweep(220, 60, 4, 'sawtooth', 0.12, 0.5); // engines run down
    }],
    masterCaution: [1.70, 0.55, function () { for (var i = 0; i < 3; i++) { tone(988, 0.18, 'square', 0.5, i * 0.5); tone(740, 0.18, 'square', 0.5, i * 0.5 + 0.2); } }],
    step:      [0.15, 0.30, function () { burst(0.06, 'bandpass', 1500, 0.8, 0, 1.5); burst(0.08, 'lowpass', 600, 0.6); }],
    lock:      [0.45, 0.60, function () { tone(392, 0.25, 'triangle', 0.9); tone(784, 0.2, 'sine', 0.4, 0.02); }],
    hudson:    [1.10, 0.70, function () { burst(0.6, 'bandpass', 1200, 0.5, 0, 1.5); arp([784, 988, 1175, 1568], 0.07, 'sine', 0.5, 0.4); }],
    gold:      [1.30, 0.80, function () { arp([523, 659, 784, 1047, 1319, 1568, 2093], 0.07, 'triangle', 0.5, 0.6); }, true],
    mayday:    [1.30, 0.60, function () { burst(0.08, 'bandpass', 2500, 0.9, 0, 2); burst(0.5, 'bandpass', 1800, 0.25, 0.06, 0.7); for (var i = 0; i < 3; i++) { tone(1400, 0.12, 'square', 0.45, 0.25 + i * 0.22); tone(700, 0.12, 'sine', 0.3, 0.25 + i * 0.22); } burst(0.06, 'bandpass', 2500, 0.8, 0.95, 2); }],
    respin:    [0.30, 0.30, function () { burst(0.15, 'highpass', 3000, 0.6); }],
    splash:    [2.80, 0.85, function () { burst(1.6, 'lowpass', 1800, 1); burst(2.2, 'bandpass', 700, 0.6, 0.2, 0.8); }],
    horn:      [1.50, 0.60, function () { tone(196, 1.2, 'sawtooth', 0.6); tone(294, 1.2, 'sawtooth', 0.4); }],
    fanfare:   [1.90, 0.80, function () { arp([392, 523, 659, 784, 659, 784, 1047], 0.16, 'triangle', 0.5, 0.5); }, true],
    jackpot:   [1.10, 0.70, function () { for (var i = 0; i < 10; i++) tone(1047 + (i % 2) * 262, 0.15, 'square', 0.5, i * 0.08); }, true],
    silenceTease: [4.70, 0.30, function () { tone(220, 3, 'sine', 0.5); tone(330, 3, 'sine', 0.35, 1.5); }, true],
    lose:      [0.65, 0.50, function () { tone(330, 0.2, 'sine', 0.8); tone(247, 0.3, 'sine', 0.8, 0.15); }],
    spoolUp:   [3.30, 0.80, function () { noiseSweep(300, 1600, 3, 0.5); sweep(60, 180, 3, 'sawtooth', 0.25); sweep(400, 1300, 3, 'sine', 0.15); }],
    test:      [1.00, 0.85, function () { arp([523, 659, 784, 1047], 0.12, 'triangle', 0.5, 0.4); }],
    // seamless loops
    engineLoop:[6.00, 0.22, function () { steady(function (g, d) {
      var n = noise(), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1000; f.Q.value = 0.7;
      var ng = c.createGain(); ng.gain.value = 0.5; n.connect(f); f.connect(ng); ng.connect(g); n.start(0); n.stop(d);
      var o = c.createOscillator(), og = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 110; og.gain.value = 0.15; o.connect(og); og.connect(g); o.start(0); o.stop(d);
      var w = c.createOscillator(), wg = c.createGain(); w.frequency.value = 1180; wg.gain.value = 0.04; w.connect(wg); wg.connect(g); w.start(0); w.stop(d);
    }, 6 + LOOP_XF); }],
    ambLoop:   [8.00, 0.30, function () { steady(function (g, d) {
      var n = noise(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
      n.connect(f); f.connect(g); n.start(0); n.stop(d);
      var h = c.createOscillator(), hg = c.createGain(); h.frequency.value = 400; hg.gain.value = 0.05; h.connect(hg); hg.connect(g); h.start(0); h.stop(d);
    }, 8 + LOOP_XF); }]
  };
  var LOOP_NAMES = { engineLoop: 1, ambLoop: 1 };
  var buffers = {}, wavUrls = {}, renderedCount = 0, renderFailed = false;
  var errors = [];   // last few playback errors, shown in Sound Check
  function logErr(where, e) {
    var m = where + ': ' + (e && (e.name || e.message) ? (e.name || '') + (e.message ? ' ' + e.message : '') : String(e));
    if (errors[errors.length - 1] !== m) errors.push(m);
    if (errors.length > 4) errors.shift();
  }

  function renderCue(name) {
    var def = CUES[name];
    return new Promise(function (res) {
      var oc;
      var isLoop = !!LOOP_NAMES[name], L = Math.ceil(def[0] * SR), X = isLoop ? Math.ceil(LOOP_XF * SR) : 0;
      try { oc = new OAC(1, L + X, SR); } catch (e) { renderFailed = true; res(null); return; }
      c = oc; NOISE = null;
      out = oc.createGain(); out.gain.value = 1; out.connect(oc.destination);
      try { def[2](); } catch (e) { /* keep going: one bad cue should not silence the rest */ }
      c = null; out = null; NOISE = null;
      var done = false;
      function finish(buf) {
        if (done) return; done = true;
        if (buf && isLoop) buf = seamless(buf, L, X);
        if (buf) { // normalise to the cue's target loudness
          var d = buf.getChannelData(0), peak = 0, i;
          for (i = 0; i < d.length; i++) { var v = Math.abs(d[i]); if (v > peak) peak = v; }
          if (peak > 0) { var k = def[1] / peak; for (i = 0; i < d.length; i++) d[i] *= k; }
          buffers[name] = buf; renderedCount++;
        }
        res(buf);
      }
      oc.oncomplete = function (e) { finish(e.renderedBuffer); };
      try { var p = oc.startRendering(); if (p && p.then) p.then(finish, function () { finish(null); }); } catch (e) { finish(null); }
    });
  }
  // Equal-power crossfade of the extra tail (samples L..L+X) into the head,
  // then cut to L samples: the last sample now runs straight into the first.
  function seamless(buf, L, X) {
    var src = buf.getChannelData(0), out = new Float32Array(L), i;
    out.set(src.subarray(0, L));
    for (i = 0; i < X; i++) {
      var t = i / X;
      out[i] = src[i] * Math.sin(t * Math.PI / 2) + src[L + i] * Math.cos(t * Math.PI / 2);
    }
    // Plain object with the AudioBuffer bits the rest of this file uses.
    return { sampleRate: buf.sampleRate, length: L, getChannelData: function () { return out; } };
  }
  function renderAll() {
    if (!OAC) { renderFailed = true; return; }
    var names = Object.keys(CUES), i = 0;
    (function next() { if (i < names.length) renderCue(names[i++]).then(next); })();
  }

  // 16-bit mono WAV as a data: URI. Media copies run at 22.05 kHz to keep
  // them small; built lazily the first time each cue plays.
  function wavData(samples, rate) {
    var n = samples.length, ab = new ArrayBuffer(44 + n * 2), v = new DataView(ab);
    function w(o, str) { for (var i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); }
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, n * 2, true);
    for (var i = 0; i < n; i++) { var x = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
    var bytes = new Uint8Array(ab), bin = '', CH = 0x8000;
    for (var k = 0; k < bytes.length; k += CH) bin += String.fromCharCode.apply(null, bytes.subarray(k, k + CH));
    return 'data:audio/wav;base64,' + btoa(bin);
  }
  function wavUrl(name) {
    if (wavUrls[name]) return wavUrls[name];
    var buf = buffers[name]; if (!buf) return null;
    var d = buf.getChannelData(0), half = new Float32Array(Math.floor(d.length / 2));
    for (var i = 0; i < half.length; i++) half[i] = (d[2 * i] + d[2 * i + 1]) * 0.5;
    try { wavUrls[name] = wavData(half, buf.sampleRate / 2); } catch (e) { logErr('wav', e); return null; }
    return wavUrls[name];
  }
  var SILENT_URL = wavData(new Float32Array(2205), 22050);

  /* ------------------------------------------------ 'web' playback */
  var wctx = null, wmaster = null, wsfx = null, wmusic = null, wbuf = {}, wloops = {};
  function ensureWeb() {
    if (wctx || !AC) return;
    try { wctx = new AC(); } catch (e) { return; }
    wmaster = wctx.createGain(); wmaster.connect(wctx.destination);
    wsfx = wctx.createGain(); wsfx.connect(wmaster);
    wmusic = wctx.createGain(); wmusic.connect(wmaster);
    wctx.onstatechange = function () { applyLoops(0.3); };
    applyWeb();
  }
  function applyWeb() {
    if (!wctx) return;
    wmaster.gain.value = muted ? 0 : volume;
    wmusic.gain.value = musicOn ? 1 : 0;
  }
  function webBuffer(name) { // copy into this context (older Safari won't share buffers)
    if (wbuf[name]) return wbuf[name];
    var src = buffers[name]; if (!src) return null;
    var b = wctx.createBuffer(1, src.length, src.sampleRate);
    b.getChannelData(0).set(src.getChannelData(0));
    return (wbuf[name] = b);
  }
  function wplay(name) {
    if (!wctx) return;
    if (wctx.state !== 'running') logErr('web audio', { name: 'context ' + wctx.state });
    var b = webBuffer(name); if (!b) return;
    var s = wctx.createBufferSource(); s.buffer = b;
    s.connect(CUES[name][3] ? wmusic : wsfx); s.start(0);
  }
  function wloop(name) {
    if (wloops[name]) return wloops[name];
    var b = webBuffer(name); if (!b) return null;
    var s = wctx.createBufferSource(), g = wctx.createGain();
    s.buffer = b; s.loop = true; g.gain.value = 0;
    s.connect(g); g.connect(wsfx); s.start(0);
    return (wloops[name] = { s: s, g: g });
  }
  function webEngine(level, sec) {
    if (!wctx) return;
    var L = wloop('engineLoop'); if (!L) return;
    var t = wctx.currentTime, gain = level > 0.02 ? 0.4 + 0.6 * level : 0, rate = 0.7 + 0.6 * level;
    L.g.gain.cancelScheduledValues(t); L.g.gain.setValueAtTime(L.g.gain.value, t); L.g.gain.linearRampToValueAtTime(gain, t + Math.max(0.05, sec));
    L.s.playbackRate.cancelScheduledValues(t); L.s.playbackRate.setValueAtTime(L.s.playbackRate.value, t); L.s.playbackRate.linearRampToValueAtTime(rate, t + Math.max(0.05, sec));
  }
  function webAmb(on) {
    if (!wctx) return;
    var L = wloop('ambLoop'); if (!L) return;
    var t = wctx.currentTime;
    L.g.gain.cancelScheduledValues(t); L.g.gain.setValueAtTime(L.g.gain.value, t); L.g.gain.linearRampToValueAtTime(on ? ambLevel : 0, t + (on ? 1.5 : 0.8));
  }

  /* ------------------------------------------------ 'media' playback */
  var pool = [], POOL = 10, loopEl = {}, rr = 0;
  function makeEl() {
    var a = document.createElement('audio');
    a.preload = 'auto'; a.setAttribute('playsinline', ''); a.setAttribute('x-webkit-airplay', 'deny');
    a.src = SILENT_URL; a._cue = null; a._unlocked = false;
    return a;
  }
  function ensureMedia() {
    if (pool.length) return;
    for (var i = 0; i < POOL; i++) pool.push(makeEl());
    loopEl.engineLoop = makeEl(); loopEl.ambLoop = makeEl();
    if (isIOS) { keepEl = makeEl(); keepEl.src = KEEP_URL; keepEl.loop = true; keepEl._cue = 'keepalive'; }
  }
  // iPhone/iPad: a silent looping <audio> keeps the page in the media
  // ("playback") audio session, so Web Audio ignores the silent switch.
  var keepEl = null, KEEP_URL = wavData(new Float32Array(4000), 8000);
  function keepAlive() {
    if (!keepEl || document.hidden || !keepEl.paused) return;
    try { var p = keepEl.play(); if (p && p.catch) p.catch(function (e) { if (e && e.name !== 'AbortError') logErr('keepalive', e); }); } catch (e) {}
  }
  function unlockEl(a) {
    if (a._unlocked) return;
    try {
      var p = a.play();
      if (p && p.then) p.then(function () { a._unlocked = true; if (!a._cue) a.pause(); }, function (e) {
        // AbortError = a later pause()/src change cut it short; the tap still unlocked it.
        if (e && e.name === 'AbortError') a._unlocked = true; else logErr('unlock', e);
      });
      else { a._unlocked = true; if (!a._cue) a.pause(); }
    } catch (e) {}
  }
  function allEls() { return pool.concat([loopEl.engineLoop, loopEl.ambLoop, keepEl]).filter(Boolean); }
  function mplay(name) {
    var url = wavUrl(name); if (!url) return;
    var a = null, i;
    for (i = 0; i < pool.length; i++) { var cand = pool[(rr + i) % pool.length]; if (cand._unlocked && (cand.paused || cand.ended)) { a = cand; break; } }
    if (!a) { // all busy: cut off the shortest cue, never a long one if avoidable
      a = pool.reduce(function (best, el) { return (CUES[el._cue] ? CUES[el._cue][0] : 0) < (CUES[best._cue] ? CUES[best._cue][0] : 0) ? el : best; }, pool[0]);
    }
    rr = (rr + 1) % pool.length;
    a._cue = name; a.loop = false; a.src = url;
    a.volume = volume; a.muted = muted;
    try { var p = a.play(); if (p && p.then) p.then(function () { a._unlocked = true; }, function (e) { logErr('audio element', e); }); } catch (e) { logErr('audio element', e); }
  }
  function mloop(name, on) {
    var a = loopEl[name]; if (!a) return;
    if (on && !muted) {
      var url = wavUrl(name); if (!url) return;
      if (a._cue !== name) { a._cue = name; a.src = url; a.loop = true; }
      a.volume = volume; a.muted = false;
      if (a.paused) { try { var p = a.play(); if (p && p.then) p.then(function () { a._unlocked = true; }, function () {}); } catch (e) {} }
    } else if (!a.paused) a.pause();
  }

  /* ------------------------------------------------ mode + unlock */
  function setMode(m) {
    if (m === mode) return;
    // silence the old mode's loops, then replay the wanted loops in the new one
    if (mode === 'web') { webEngine(0, 0.05); webAmb(false); }
    if (mode === 'media') { mloop('engineLoop', false); mloop('ambLoop', false); }
    mode = m;
    applyLoops(0.3);
  }
  function decideMode() {
    if (pref === 'web' && AC) return setMode('web');
    if (pref === 'media' && OAC) return setMode('media');
    setMode((isIOS || !AC) && OAC ? 'media' : 'web');
  }
  // Loops go through Web Audio whenever it is running (seamless), else <audio>.
  function loopsViaWeb() { return !!(wctx && wctx.state === 'running' && buffers.engineLoop); }
  function applyLoops(sec) {
    if (!mode) return;
    if (loopsViaWeb()) {
      mloop('engineLoop', false); mloop('ambLoop', false);
      webEngine(engineLevel, sec); webAmb(ambOn);
    } else if (mode === 'media') {
      webEngine(0, 0.05); webAmb(false);
      mloop('engineLoop', engineLevel > 0.05); mloop('ambLoop', ambOn);
    }
  }
  // Called on every tap / key press (see game.js).
  function unlock() {
    ensureWeb(); ensureMedia();
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    if (wctx) {
      if (wctx.state !== 'running') { try { var rp = wctx.resume(); if (rp && rp.catch) rp.catch(function (e) { logErr('resume', e); }); } catch (e) { logErr('resume', e); } }
      try { var s = wctx.createBufferSource(); s.buffer = wctx.createBuffer(1, 1, 22050); s.connect(wctx.destination); s.start(0); } catch (e) {}
    }
    allEls().forEach(unlockEl);
    keepAlive();
    if (!unlockedOnce) {
      unlockedOnce = true;
      decideMode();
      // Auto: if Web Audio is still blocked after a tap, switch to media.
      if (pref === 'auto' && mode === 'web') setTimeout(function () { if (mode === 'web' && (!wctx || wctx.state !== 'running') && OAC) setMode('media'); }, 900);
    }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { allEls().forEach(function (a) { if (!a.paused) a.pause(); }); }
    else {
      if (wctx && wctx.state !== 'running') { try { wctx.resume(); } catch (e) {} }
      keepAlive(); applyLoops(0.3);
    }
  });

  function play(name) {
    if (muted || !CUES[name]) return;
    if (name === 'tick') { var now = Date.now(); if (now - lastTick < 70) return; lastTick = now; } // count-ups call this every frame
    if (CUES[name][3] && !musicOn) return;
    if (mode === 'media') mplay(name); else if (mode === 'web') wplay(name);
  }
  function setEngine(level, sec) {
    engineLevel = level;
    if (loopsViaWeb()) webEngine(level, sec); else if (mode === 'media') mloop('engineLoop', level > 0.05);
  }
  var lastTick = 0;
  function cue(name) { return function () { play(name); }; }

  renderAll();

  var A = {
    resume: unlock,
    setVolume: function (v) { volume = v; applyWeb(); allEls().forEach(function (a) { a.volume = v; }); },
    setMuted: function (m) { muted = m; applyWeb(); allEls().forEach(function (a) { a.muted = m; }); applyLoops(0.2); },
    setMusic: function (m) { musicOn = m; applyWeb(); },
    setPref: function (p) { pref = p || 'auto'; if (unlockedOnce) decideMode(); },
    get muted() { return muted; },
    // Diagnostics for the Test Sound panel.
    info: function () {
      return {
        mode: mode || 'not started (tap first)', pref: pref, ios: isIOS,
        webAudio: wctx ? wctx.state : (AC ? 'not created' : 'unsupported'),
        sounds: renderedCount + '/' + Object.keys(CUES).length + (renderFailed ? ' (render failed)' : ''),
        players: pool.filter(function (a) { return a._unlocked; }).length + '/' + pool.length + ' unlocked',
        session: navigator.audioSession ? navigator.audioSession.type : 'n/a',
        embedded: (function () { try { return window.top !== window.self; } catch (e) { return true; } })(),
        errors: errors.slice(),
        sounding: allEls().filter(function (a) { return !a.paused && a._cue; }).map(function (a) { return a._cue + '@' + a.currentTime.toFixed(2) + 's'; }).join(', ') || 'none'
      };
    },
    test: function () { unlock(); play('test'); },
    // Sound Setup: play the test jingle through one specific method,
    // straight from the tap (no mode switch), so the player can say which
    // one they heard. useMode() then keeps that method.
    tryMode: function (m) {
      unlock();
      if (m === 'web') { if (wctx) { try { wctx.resume(); } catch (e) {} } wplay('test'); }
      else mplay('test');
    },
    useMode: function (m) { pref = m; setMode(m); },

    click: cue('click'), spinStart: cue('spinStart'), tension: cue('tension'), goose: cue('goose'),
    reelStop: cue('reelStop'), tick: cue('tick'), chime: cue('chime'), masterCaution: cue('masterCaution'),
    step: cue('step'), lock: cue('lock'), hudson: cue('hudson'), gold: cue('gold'), mayday: cue('mayday'),
    respin: cue('respin'), splash: cue('splash'), horn: cue('horn'), fanfare: cue('fanfare'),
    jackpot: cue('jackpot'), silenceTease: cue('silenceTease'), lose: cue('lose'),
    coin: cue('coin'), clock: cue('clock'), bell: cue('bell'),
    win: function (big) { play(big ? 'winBig' : 'win'); },
    // Bird strike: impact, compressor bangs, engines run down (baked into the cue).
    birdStrike: function () { play('birdStrike'); setEngine(0, 3.5); },
    engine: function (level) { setEngine(level, 0.8); },
    engineSpool: function (to, sec) {
      if (to > 0.5) {
        play('spoolUp');
        if (loopsViaWeb()) setEngine(to, sec);
        else setTimeout(function () { setEngine(to, 0); }, sec * 800);
      } else setEngine(to, sec);
    },
    // ambience(on, level): level 0..1 (Web Audio only; <audio> volume is fixed on iPhone)
    ambience: function (on, level) { ambOn = on; ambLevel = level == null ? 1 : level; if (loopsViaWeb()) webAmb(on); else if (mode === 'media') mloop('ambLoop', on); },
    // Test hooks (read-only): a copy of a rendered cue, and loop routing.
    debugBuffer: function (name) { var b = buffers[name]; return b ? { rate: b.sampleRate, data: Array.prototype.slice.call(b.getChannelData(0)) } : null; },
    debugLoops: function () {
      return { via: loopsViaWeb() ? 'web' : (mode === 'media' ? 'media' : 'web'), engineLevel: engineLevel, ambOn: ambOn,
        webEngineGain: wloops.engineLoop ? +wloops.engineLoop.g.gain.value.toFixed(3) : null, webAmbGain: wloops.ambLoop ? +wloops.ambLoop.g.gain.value.toFixed(3) : null,
        mediaEngine: loopEl.engineLoop ? !loopEl.engineLoop.paused : null, mediaAmb: loopEl.ambLoop ? !loopEl.ambLoop.paused : null,
        keepalive: keepEl ? !keepEl.paused : null };
    }
  };
  root.HH_AUDIO = A;
})(window);
