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
 *  4. MUSIC: four looping beds (base game, free spins, Glide, big win)
 *     and a landing theme, composed here note by note. A music loop is
 *     rendered as one cycle plus a tail, and the tail (notes still ringing
 *     past the loop point) is added back onto the start: the mix is a plain
 *     sum of voices, so the loop is exactly seamless with no crossfade. music(name) crossfades between beds; the Music setting
 *     mutes them. They play through Web Audio, or <audio loop> as fallback.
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

  /* ---- flight-flavoured sound design (no square-wave "laser" tones) */
  // Bell / cabin chime: sine partials with a natural decay.
  function bell(freq, dur, peak, when) {
    var t = when || 0;
    [[1, 1], [2, 0.32], [3.01, 0.14], [4.2, 0.06]].forEach(function (p) {
      var o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(freq * p[0], t); o.connect(g); g.connect(out);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak * p[1], t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur / (0.5 + p[0] * 0.5));
      o.start(t); o.stop(t + dur + 0.05);
    });
  }
  function bells(notes, step, peak, dur) { notes.forEach(function (f, i) { bell(f, dur || 0.7, peak, i * step); }); }
  // Canada goose honk: a reedy voice through two formants, pitch scoop.
  function honk(f, dur, peak, when) {
    // A goose honk is nasal and reedy: a buzzy source, a quick upward
    // "h-onk" break and strong nasal formants, with a little low body.
    var t = when || 0, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), m1 = c.createGain(), mx = c.createGain();
    var f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter(), m2 = c.createGain(), lp = c.createBiquadFilter(), hp = c.createBiquadFilter();
    f = f * 1.04;
    o.type = 'sawtooth'; o2.type = 'square';
    [o, o2].forEach(function (os) {
      os.frequency.setValueAtTime(f * 0.86, t); os.frequency.linearRampToValueAtTime(f * 1.1, t + dur * 0.18);
      os.frequency.linearRampToValueAtTime(f * 1.02, t + dur * 0.55); os.frequency.linearRampToValueAtTime(f * 0.9, t + dur);
    });
    o2.detune.value = 8; mx.gain.value = 0.35;
    hp.type = 'highpass'; hp.frequency.value = 260; hp.Q.value = 0.7;
    f1.type = 'bandpass'; f1.frequency.value = 920; f1.Q.value = 4;
    f2.type = 'bandpass'; f2.frequency.value = 2500; f2.Q.value = 6;
    lp.type = 'lowpass'; lp.frequency.value = 3800;
    o.connect(m1); o2.connect(mx); mx.connect(m1); m1.connect(hp);
    hp.connect(f1); hp.connect(f2); f2.connect(m2); m2.gain.value = 0.7; f1.connect(lp); m2.connect(lp); lp.connect(g); g.connect(out);
    env(g, t, 0.02, peak, dur * 0.3, peak * 0.75, dur * 0.6);
    o.start(t); o.stop(t + dur + 0.08); o2.start(t); o2.stop(t + dur + 0.08);
  }
  // Air rushing past: low-passed noise whose brightness follows the swell.
  function whoosh(dur, f0, f1, peak, when) {
    var t = when || 0, n = noise(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.Q.value = 0.7; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.55); f.frequency.exponentialRampToValueAtTime(f0, t + dur);
    n.connect(f); f.connect(g); g.connect(out);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.start(t); n.stop(t + dur + 0.05);
  }
  // Mechanical clunk: a dropping low sine and a dull knock.
  function thump(freq, peak, when) {
    var t = when || 0, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.55, t + 0.14);
    o.connect(g); g.connect(out);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.start(t); o.stop(t + 0.22);
    burst(0.05, 'lowpass', 700, peak * 0.5, t);
  }
  // Wing beats: soft, papery noise puffs.
  function flaps(n, gap, peak, when) { for (var i = 0; i < n; i++) burst(0.07, 'bandpass', 1100 + (i % 3) * 180, peak, (when || 0) + i * gap, 1.4); }
  // Ship / ferry horn: two reedy low notes through a low-pass.
  function shipHorn(dur, peak, when) {
    var t = when || 0, lp = c.createBiquadFilter(), g = c.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 650; lp.Q.value = 0.8; lp.connect(g); g.connect(out);
    [110, 164.8].forEach(function (f) { var o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(t); o.stop(t + dur + 0.1); });
    env(g, t, 0.08, peak, dur * 0.2, peak * 0.85, dur * 0.7);
  }

  /* ---- instruments for the music (all take absolute start times) */
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function adsr(g, t, a, peak, hold, rel) {
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + a + Math.max(0, hold)); g.gain.linearRampToValueAtTime(0, t + a + Math.max(0, hold) + rel);
  }
  function osc(type, f, t, end, detune) {
    var o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (detune) o.detune.value = detune;
    o.start(t); o.stop(end + 0.03); return o;
  }
  function lowpass(f, q) { var l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = f; l.Q.value = q || 0.7; return l; }
  // Warm pad: two detuned saws per note, low-passed, slow swell.
  function pad(notes, t, dur, peak, cut) {
    var g = c.createGain(), lp = lowpass(cut || 1400); lp.connect(g); g.connect(out);
    adsr(g, t, Math.min(0.8, dur * 0.3), peak, dur - Math.min(0.8, dur * 0.3) - 0.6, 0.6);
    notes.forEach(function (m) { [-7, 7].forEach(function (d) { osc('sawtooth', mtof(m), t, t + dur, d).connect(lp); }); });
  }
  // Plucked / mallet note: fast attack, exponential decay.
  function pluck(m, t, peak, dec, type) {
    var g = c.createGain(); g.connect(out);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    osc(type || 'triangle', mtof(m), t, t + dec).connect(g);
    var g2 = c.createGain(); g2.gain.value = 0.3; g2.connect(g); osc('sine', mtof(m + 12), t, t + dec).connect(g2);
  }
  function bassNote(m, t, dur, peak) {
    var g = c.createGain(), lp = lowpass(500); lp.connect(g); g.connect(out);
    adsr(g, t, 0.01, peak, dur * 0.6, dur * 0.4);
    osc('triangle', mtof(m), t, t + dur).connect(lp); osc('sine', mtof(m), t, t + dur).connect(lp);
  }
  function lead(m, t, dur, peak, cut) {
    var g = c.createGain(), lp = lowpass(cut || 2600); lp.connect(g); g.connect(out);
    adsr(g, t, 0.02, peak, dur - 0.1, 0.12);
    osc('square', mtof(m), t, t + dur + 0.1, 4).connect(lp); osc('sawtooth', mtof(m), t, t + dur + 0.1, -4).connect(lp);
  }
  // Brass-like stab: saws through a filter that opens then settles.
  function brass(notes, t, dur, peak) {
    var g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(3200, t + 0.06); lp.frequency.exponentialRampToValueAtTime(1300, t + Math.max(0.1, dur));
    lp.connect(g); g.connect(out); adsr(g, t, 0.03, peak, dur - 0.1, 0.15);
    notes.forEach(function (m) { osc('sawtooth', mtof(m), t, t + dur + 0.2, 5).connect(lp); osc('sawtooth', mtof(m), t, t + dur + 0.2, -5).connect(lp); });
  }
  function kick(t, peak) {
    var o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(out);
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.start(t); o.stop(t + 0.32);
  }
  function hit(t, peak, type, freq, dec, q) { // filtered noise hit (hats, snares, cymbals)
    var n = noise(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
    n.connect(f); f.connect(g); g.connect(out);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    n.start(t, Math.random() * 1.5); n.stop(t + dec + 0.02);
  }
  function hat(t, peak) { hit(t, peak, 'highpass', 7500, 0.05); }
  function snare(t, peak) { hit(t, peak, 'bandpass', 1900, 0.16, 0.8); pluck(43, t, peak * 0.5, 0.08, 'triangle'); }
  function crash(t, peak) { hit(t, peak, 'highpass', 5000, 1.6); }
  // Plays a melody list [[beat, midi, beats], ...] with an instrument.
  function melody(list, o, beat, fn) { list.forEach(function (n) { fn(n[1], o + n[0] * beat, n[2] * beat); }); }

  /* ---- the compositions (o = start time of this cycle) */
  var BASE_BEAT = 0.5;      // 120 BPM, 8 bars = 16 s
  function musicBase(o) {
    var b = BASE_BEAT, chords = [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 67]], roots = [36, 33, 29, 31];
    var arp = [0, 1, 2, 3, 2, 1, 2, 3];
    chords.forEach(function (ch, k) {
      var t = o + k * 8 * b;
      pad(ch, t, 8 * b + 0.3, 0.035, 1100);
      for (var i = 0; i < 16; i++) pluck(ch[arp[i % 8]] + 12, t + i * b / 2, i % 4 === 0 ? 0.1 : 0.065, 0.45);
      for (var bar = 0; bar < 2; bar++) {
        var tb = t + bar * 4 * b;
        bassNote(roots[k], tb, 1.4 * b, 0.32); bassNote(roots[k] + 7, tb + 1.5 * b, 0.9 * b, 0.2); bassNote(roots[k], tb + 2.5 * b, 1.4 * b, 0.26);
        kick(tb, 0.22); kick(tb + 2.5 * b, 0.12);
        for (var h = 0; h < 4; h++) hat(tb + (h + 0.5) * b, 0.035);
      }
    });
    // a gentle answering phrase over the last two chords
    melody([[16, 76, 1.5], [17.5, 77, 0.5], [18, 79, 2], [20, 81, 1], [21, 79, 1], [22, 77, 2], [24, 74, 1.5], [25.5, 76, 0.5], [26, 77, 1], [27, 79, 1], [28, 74, 4]], o, b,
      function (m, t, d) { pluck(m, t, 0.09, Math.max(0.5, d + 0.3), 'sine'); });
  }
  var FREE_BEAT = 60 / 128; // 8 bars = 15 s
  function musicFree(o) {
    var b = FREE_BEAT, chords = [[62, 66, 69], [61, 64, 69], [62, 66, 71], [62, 67, 71]], roots = [38, 33, 35, 31];
    chords.forEach(function (ch, k) {
      var t = o + k * 8 * b;
      for (var i = 0; i < 8; i++) {
        var tb = t + i * b;
        kick(tb, 0.5);
        if (i % 2 === 1) snare(tb, 0.3);
        hat(tb + b / 2, 0.09); hat(tb, 0.04);
        bassNote(roots[k] + (i % 2 ? 12 : 0), tb, b * 0.45, 0.3); bassNote(roots[k] + 12, tb + b / 2, b * 0.4, 0.2);
        if (i % 2 === 1) brass(ch, tb + b / 2, b * 0.35, 0.05);
      }
      pad(ch, t, 8 * b + 0.2, 0.02, 1800);
    });
    crash(o, 0.12);
    melody([[0, 74, 1], [1, 76, 0.5], [1.5, 78, 0.5], [2, 81, 1], [3, 78, 1], [4, 76, 1.5], [5.5, 74, 0.5], [6, 76, 2],
      [8, 73, 1], [9, 76, 0.5], [9.5, 78, 0.5], [10, 81, 1], [11, 76, 1], [12, 78, 1.5], [13.5, 76, 0.5], [14, 73, 2],
      [16, 74, 1], [17, 78, 0.5], [17.5, 81, 0.5], [18, 83, 1], [19, 81, 1], [20, 78, 1.5], [21.5, 76, 0.5], [22, 74, 2],
      [24, 79, 1], [25, 78, 0.5], [25.5, 76, 0.5], [26, 74, 1], [27, 76, 1], [28, 78, 1], [29, 76, 1], [30, 73, 1], [31, 76, 1]], o, b,
      function (m, t, d) { lead(m, t, d * 0.9, 0.07, 2400); });
  }
  var GLIDE_BEAT = 0.6;     // 100 BPM, 8 bars = 19.2 s
  function musicGlide(o) {
    var b = GLIDE_BEAT, chords = [[62, 65, 69], [58, 62, 65], [55, 58, 62], [57, 61, 64]], roots = [38, 34, 31, 33];
    chords.forEach(function (ch, k) {
      var t = o + k * 8 * b;
      pad(ch, t, 8 * b + 0.4, 0.03, 1300);
      for (var i = 0; i < 32; i++) { // pulsing low strings, sixteenths
        var tt = t + i * b / 4, g = c.createGain(), lp = lowpass(700 + (k === 3 ? i * 25 : 0));
        lp.connect(g); g.connect(out); adsr(g, tt, 0.01, i % 4 === 0 ? 0.11 : 0.06, b / 8, b / 10);
        osc('sawtooth', mtof(roots[k] + 12), tt, tt + b / 4).connect(lp);
      }
      for (var j = 0; j < 8; j++) {
        hat(t + j * b, 0.03); hat(t + (j + 0.5) * b, 0.05);  // the clock keeps ticking
        if (j % 4 === 0) { kick(t + j * b, 0.35); bassNote(roots[k] - 12, t + j * b, 2 * b, 0.22); }
      }
    });
    // a rising line over the last chord: the river comes into view
    melody([[24, 69, 2], [26, 72, 2], [28, 73, 2], [30, 76, 2]], o, b, function (m, t, d) { pad([m + 12], t, d + 0.2, 0.05, 2600); });
  }
  var BIG_BEAT = 60 / 140;  // 4 bars = 6.857 s
  function musicBig(o) {
    var b = BIG_BEAT, chords = [[60, 64, 67, 72], [60, 65, 69, 72], [62, 67, 71, 74], [60, 64, 67, 72]], roots = [36, 41, 43, 36];
    chords.forEach(function (ch, k) {
      var t = o + k * 4 * b;
      brass(ch, t, b * 0.9, 0.06); brass(ch, t + 1.5 * b, b * 0.5, 0.05); brass(ch, t + 3 * b, b * 0.9, 0.055);
      for (var i = 0; i < 4; i++) {
        kick(t + i * b, i % 2 ? 0.3 : 0.55); if (i % 2) snare(t + i * b, 0.32);
        hat(t + (i + 0.5) * b, 0.08);
        bassNote(roots[k], t + i * b, b * 0.45, 0.3); bassNote(roots[k] + 12, t + (i + 0.5) * b, b * 0.4, 0.22);
      }
    });
    crash(o, 0.22);
    melody([[0, 72, 1], [1, 76, 0.5], [1.5, 79, 1.5], [3, 84, 1], [4, 81, 1], [5, 77, 0.5], [5.5, 81, 0.5], [6, 84, 2],
      [8, 83, 1], [9, 79, 0.5], [9.5, 83, 0.5], [10, 86, 2], [12, 84, 3], [15, 79, 1]], o, b,
      function (m, t, d) { lead(m, t, d * 0.92, 0.08, 3200); });
  }
  // One-shot: the landing theme (ferries arrive, 155 saved).
  function musicLanding() {
    pad([53, 57, 60, 65], 0, 1.7, 0.04, 1300); pad([55, 59, 62, 67], 1.6, 1.7, 0.04, 1300); pad([48, 55, 60, 64, 67], 3.2, 3.2, 0.045, 1500);
    bassNote(29, 0, 1.6, 0.3); bassNote(31, 1.6, 1.6, 0.3); bassNote(24, 3.2, 3, 0.32);
    melody([[0, 69, 0.75], [0.75, 72, 0.75], [1.6, 71, 0.75], [2.35, 74, 0.75], [3.2, 76, 3]], 0, 1, function (m, t, d) { pluck(m + 12, t, 0.12, d + 0.8, 'sine'); pluck(m, t, 0.08, d + 0.6); });
  }

  var LOOP_XF = 0.5; // loops: extra tail rendered, then crossfaded into the head
  /* Cue table: [seconds, target peak 0..1, render fn, isMusic]. */
  var CUES = {
    click:     [0.12, 0.30, function () { burst(0.025, 'bandpass', 1600, 0.6, 0, 1.2); tone(620, 0.04, 'sine', 0.35); }],
    spinStart: [0.50, 0.30, function () { whoosh(0.45, 300, 1800, 0.8); }],
    reelStop:  [0.26, 0.55, function () { thump(120, 0.9); burst(0.03, 'bandpass', 1400, 0.25, 0, 1); }],
    tension:   [0.80, 0.40, function () { whoosh(0.75, 300, 2600, 0.6); sweep(150, 230, 0.7, 'triangle', 0.35); }],
    goose:     [0.55, 0.55, function () { honk(340, 0.2, 0.8); honk(305, 0.26, 0.8, 0.24); }],
    win:       [1.10, 0.60, function () { bell(988, 1.0, 0.6); bell(784, 1.1, 0.6, 0.22); }],
    winBig:    [1.40, 0.70, function () { bells([659, 784, 988, 1319], 0.11, 0.55, 1.0); }],
    tick:      [0.06, 0.18, function () { burst(0.015, 'bandpass', 2400, 0.6, 0, 2); }],
    coin:      [0.30, 0.26, function () { bell(2093, 0.28, 0.5); bell(3136, 0.2, 0.3, 0.035); }],
    clock:     [0.12, 0.22, function () { burst(0.02, 'bandpass', 3200, 0.7, 0, 4); tone(1800, 0.03, 'sine', 0.3); }],
    bell:      [1.60, 0.62, function () { bell(1319, 1.5, 0.7); bell(1976, 1.2, 0.3, 0.12); }],
    chime:     [1.50, 0.55, function () { bell(1047, 1.3, 0.7); bell(1319, 1.3, 0.5, 0.22); }],
    birdStrike:[5.00, 0.95, function () {
      [0, 0.12, 0.3, 0.42].forEach(function (w) { burst(0.25, 'lowpass', 700, 1, w); burst(0.12, 'bandpass', 1500, 0.7, w, 1); tone(110, 0.3, 'sine', 0.7, w); });
      burst(1.2, 'bandpass', 1800, 0.3, 0.5, 2);
      noiseSweep(1500, 300, 4, 0.35, 0.5); whoosh(3.8, 120, 900, 0.4, 0.5); // engines run down
    }],
    masterCaution: [1.70, 0.50, function () { for (var i = 0; i < 3; i++) { bell(1175, 0.4, 0.55, i * 0.5); bell(880, 0.4, 0.5, i * 0.5 + 0.18); } }],
    step:      [0.15, 0.30, function () { burst(0.06, 'bandpass', 1500, 0.8, 0, 1.5); burst(0.08, 'lowpass', 600, 0.6); }],
    lock:      [0.50, 0.55, function () { thump(150, 0.8); bell(784, 0.4, 0.35, 0.02); }],
    hudson:    [1.20, 0.60, function () { whoosh(0.6, 300, 1100, 0.3); bells([784, 988, 1175, 1568], 0.07, 0.5, 0.6); }],
    gold:      [1.40, 0.75, function () { bells([523, 659, 784, 1047, 1319, 1568, 2093], 0.07, 0.5, 0.9); }, true],
    mayday:    [1.30, 0.55, function () { burst(0.08, 'bandpass', 1800, 0.7, 0, 1.5); burst(0.55, 'bandpass', 1500, 0.18, 0.06, 0.7); for (var i = 0; i < 3; i++) tone(1000, 0.12, 'sine', 0.45, 0.25 + i * 0.22); burst(0.06, 'bandpass', 1800, 0.6, 0.95, 1.5); }],
    respin:    [0.35, 0.25, function () { whoosh(0.3, 500, 2200, 0.6); }],
    splash:    [2.60, 0.50, function () { burst(1.4, 'lowpass', 1100, 0.9); burst(1.9, 'bandpass', 600, 0.4, 0.2, 0.8); }],
    horn:      [1.60, 0.55, function () { shipHorn(1.2, 0.8); }],
    fanfare:   [2.00, 0.75, function () { arp([392, 523, 659, 784, 659, 784, 1047], 0.16, 'triangle', 0.5, 0.5); bells([1047, 1568], 0.6, 0.25, 1.0); }, true],
    jackpot:   [1.40, 0.65, function () { for (var i = 0; i < 10; i++) bell([1047, 1319, 1568][i % 3], 0.5, 0.45, i * 0.08); }, true],
    silenceTease: [4.70, 0.34, function () { tone(220, 3, 'sine', 0.5); tone(330, 3, 'sine', 0.35, 1.5); }, true],
    lose:      [0.65, 0.50, function () { tone(330, 0.2, 'sine', 0.8); tone(247, 0.3, 'sine', 0.8, 0.15); }],
    spoolUp:   [3.30, 0.70, function () { noiseSweep(300, 1600, 3, 0.5); whoosh(3, 200, 1400, 0.35); sweep(400, 1300, 3, 'sine', 0.12); }],
    test:      [1.00, 0.85, function () { arp([523, 659, 784, 1047], 0.12, 'triangle', 0.5, 0.4); }],
    landingTheme: [6.80, 0.75, musicLanding, true],
    // the flocks and mini games
    chirp:     [0.40, 0.32, function () { honk(430, 0.12, 0.7); flaps(3, 0.07, 0.4, 0.08); }],
    flockFull: [1.40, 0.60, function () { flaps(8, 0.06, 0.55); honk(360, 0.2, 0.5, 0.05); honk(320, 0.22, 0.5, 0.3); bells([659, 880, 1109, 1319], 0.09, 0.45, 0.7); }],
    flyby:     [2.60, 0.60, function () { whoosh(2.4, 180, 2400, 0.9); whoosh(2.4, 80, 400, 0.6); }],
    scatter:   [1.00, 0.50, function () { for (var i = 0; i < 6; i++) honk(300 + (i % 3) * 45, 0.16, 0.45, i * 0.11); flaps(10, 0.05, 0.4); }],
    wheelTick: [0.05, 0.26, function () { burst(0.02, 'bandpass', 3200, 0.9, 0, 5); }],
    cardFlip:  [0.30, 0.45, function () { noiseSweep(1200, 4200, 0.12, 0.7, 0, 1.5); tone(1047, 0.12, 'triangle', 0.4, 0.08); }],
    ferryStep: [0.80, 0.50, function () { shipHorn(0.35, 0.6); bells([784, 988, 1175], 0.06, 0.4, 0.5); }],
    // Suspense: a snare roll that speeds up and swells over a timpani rumble.
    drumroll:  [3.00, 0.70, function () {
      var t = 0, gap = 0.13;
      while (t < 2.85) { var k = t / 2.85; snare(t, 0.12 + 0.5 * k * k); t += gap; gap = Math.max(0.035, gap * 0.93); }
      var o = c.createOscillator(), g = c.createGain(), lp = lowpass(160);
      o.type = 'sine'; o.frequency.setValueAtTime(58, 0); o.frequency.linearRampToValueAtTime(74, 2.9);
      o.connect(lp); lp.connect(g); g.connect(out);
      g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(0.7, 2.8); g.gain.exponentialRampToValueAtTime(0.0001, 3);
      o.start(0); o.stop(3);
      whoosh(2.9, 200, 1600, 0.15);
    }],
    // The payoff hit: kick + timpani + crash + a brass stab.
    boom:      [2.20, 0.85, function () {
      kick(0, 1); kick(0.02, 0.7); crash(0.01, 0.55);
      thump(90, 0.9); brass([60, 64, 67, 72], 0.02, 0.5, 0.12); brass([48, 55], 0.02, 0.7, 0.1);
      bells([1047, 1319, 1568, 2093], 0.06, 0.28, 1.2);
    }],
    // A feature-symbol landing, rising with each one: 1st, 2nd, 3rd.
    land1:     [0.90, 0.55, function () { thump(130, 0.8); bell(784, 0.8, 0.55); }],
    land2:     [1.00, 0.62, function () { thump(140, 0.8); bell(988, 0.9, 0.55); bell(1319, 0.8, 0.3, 0.06); }],
    land3:     [1.30, 0.72, function () { thump(150, 0.9); crash(0, 0.25); bells([1175, 1568, 2093], 0.05, 0.5, 1.0); }],
    // So close: the roll gives way.
    deflate:   [0.80, 0.40, function () { sweep(392, 196, 0.6, 'triangle', 0.45); thump(80, 0.5, 0.05); }],
    // Captain Collect: a short brass fanfare.
    jetpass:   [0.75, 0.42, function () { whoosh(0.7, 260, 2200, 0.8); noiseSweep(500, 1400, 0.6, 0.25, 0.05); }],
    catch:     [0.70, 0.50, function () { thump(120, 0.6); bells([1319, 1760, 2637], 0.035, 0.35, 0.8); }],
    cutin:     [1.40, 0.80, function () { whoosh(0.45, 400, 3000, 0.9); kick(0.32, 0.8); crash(0.32, 0.35); brass([62, 66, 69, 74], 0.32, 0.8, 0.12); }],
    // Cabin PA chime ("bing-bong") for the Captain's visits.
    pa:        [1.90, 0.55, function () { bell(1175, 1.1, 0.7); tone(587, 0.9, 'sine', 0.25); bell(932, 1.4, 0.65, 0.42); tone(466, 1.2, 'sine', 0.22, 0.42); }],
    // Mini games: ferry engine rev, heartbeat, riser, near-miss sputter.
    rev:       [0.80, 0.50, function () { for (var i = 0; i < 6; i++) thump(60 + i * 9, 0.55 - i * 0.05, i * 0.085); sweep(55, 120, 0.6, 'sawtooth', 0.18); burst(0.5, 'lowpass', 420, 0.35, 0.05); }],
    heart:     [0.60, 0.60, function () { kick(0, 0.9); kick(0.2, 0.6); }],
    riser:     [0.90, 0.45, function () { sweep(220, 880, 0.85, 'triangle', 0.4); whoosh(0.85, 300, 3000, 0.45); }],
    sputter:   [1.10, 0.55, function () { [0, 0.16, 0.38, 0.66].forEach(function (w, i) { thump(80 - i * 8, 0.6 - i * 0.1, w); }); sweep(140, 60, 0.9, 'sawtooth', 0.2); }],
    // Hudson Rivers: a bright shot (blue x2), a silver spin-up, a gold rush.
    zap:       [0.40, 0.50, function () { sweep(600, 2400, 0.12, 'triangle', 0.35); whoosh(0.25, 2000, 6000, 0.35); bell(1568, 0.3, 0.3, 0.06); }],
    upgrade:   [0.90, 0.60, function () { bells([659, 880, 1047, 1319, 1760], 0.06, 0.45, 0.6); whoosh(0.4, 500, 3000, 0.3); }],
    reveal:    [1.20, 0.70, function () { whoosh(0.5, 400, 3500, 0.7); crash(0.3, 0.3); bells([784, 988, 1175, 1568], 0.07, 0.45, 0.9); }],
    captain:   [1.60, 0.75, function () { kick(0, 0.7); crash(0, 0.3); brass([55, 59, 62, 67], 0, 0.25, 0.1); brass([60, 64, 67, 72], 0.28, 0.9, 0.12); bells([1568, 2093], 0.1, 0.25, 0.9); }],
    miniWin:   [1.70, 0.70, function () { bells([523, 659, 784, 1047, 784, 1047, 1319], 0.1, 0.5, 0.9); }, true],
    // seamless loops
    engineLoop:[6.00, 0.17, function () { steady(function (g, d) {
      var n = noise(), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1000; f.Q.value = 0.7;
      var ng = c.createGain(); ng.gain.value = 0.5; n.connect(f); f.connect(ng); ng.connect(g); n.start(0); n.stop(d);
      var o = c.createOscillator(), og = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 110; og.gain.value = 0.15; o.connect(og); og.connect(g); o.start(0); o.stop(d);
      var w = c.createOscillator(), wg = c.createGain(); w.frequency.value = 1180; wg.gain.value = 0.04; w.connect(wg); wg.connect(g); w.start(0); w.stop(d);
    }, 6 + LOOP_XF); }],
    ambLoop:   [8.00, 0.12, function () { steady(function (g, d) {
      var n = noise(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
      n.connect(f); f.connect(g); n.start(0); n.stop(d);
      var h = c.createOscillator(), hg = c.createGain(); h.frequency.value = 400; hg.gain.value = 0.05; h.connect(hg); hg.connect(g); h.start(0); h.stop(d);
    }, 8 + LOOP_XF); }],
    // music beds (rendered last; looped seamlessly, see renderCue)
    mBase:  [32 * BASE_BEAT, 0.55, musicBase, true],
    mFree:  [32 * FREE_BEAT, 0.66, musicFree, true],
    mGlide: [32 * GLIDE_BEAT, 0.62, musicGlide, true],
    mBig:   [16 * BIG_BEAT, 0.72, musicBig, true]
  };
  var LOOP_NAMES = { engineLoop: 1, ambLoop: 1 };
  var MUSIC_LOOPS = { mBase: 1, mFree: 1, mGlide: 1, mBig: 1 };
  var MUSIC_KEYS = { base: 'mBase', free: 'mFree', glide: 'mGlide', big: 'mBig' };
  var buffers = {}, wavUrls = {}, renderedCount = 0, renderFailed = false, renderDone = false;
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
      var isLoop = !!LOOP_NAMES[name], isMusic = !!MUSIC_LOOPS[name], L = Math.round(def[0] * SR), X = isLoop ? Math.ceil(LOOP_XF * SR) : 0;
      if (isMusic) X = Math.ceil(MUSIC_TAIL * SR); // ringing tail, folded onto the start
      try { oc = new OAC(1, L + X, SR); } catch (e) { renderFailed = true; res(null); return; }
      c = oc; NOISE = null;
      out = oc.createGain(); out.gain.value = 1; out.connect(oc.destination);
      try { def[2](0); } catch (e) { /* keep going: one bad cue should not silence the rest */ }
      c = null; out = null; NOISE = null;
      var done = false;
      function finish(buf) {
        if (done) return; done = true;
        if (buf && isLoop) buf = seamless(buf, L, X);
        if (buf && isMusic) buf = foldTail(buf, L, X);
        if (buf) { // normalise to the cue's target loudness
          var d = buf.getChannelData(0), peak = 0, i;
          for (i = 0; i < d.length; i++) { var v = Math.abs(d[i]); if (v > peak) peak = v; }
          if (peak > 0) { var k = def[1] / peak; for (i = 0; i < d.length; i++) d[i] *= k; }
          buffers[name] = buf; renderedCount++;
        }
        res(buf);
        if (buf && MUSIC_LOOPS[name] && name === musicWant) applyMusic(0.1);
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
  // Music: what rings past the loop point is added onto the start, exactly
  // as it would sound when the loop comes round again.
  var MUSIC_TAIL = 2;
  function foldTail(buf, L, X) {
    var src = buf.getChannelData(0), o2 = new Float32Array(L), i;
    o2.set(src.subarray(0, L));
    for (i = 0; i < X && i < L; i++) o2[i] += src[L + i];
    return { sampleRate: buf.sampleRate, length: L, getChannelData: function () { return o2; } };
  }
  function renderAll() {
    if (!OAC) { renderFailed = true; return; }
    var names = Object.keys(CUES), i = 0;
    (function next() { if (i < names.length) renderCue(names[i++]).then(next); else renderDone = true; })();
  }

  // 16-bit mono WAV as a data: URI. Media copies run at 22.05 kHz to keep
  // them small; built ahead of time in idle slices (prepMedia).
  function wavData(samples, rate) {
    var n = samples.length, ab = new ArrayBuffer(44 + n * 2), v = new DataView(ab);
    function w(o, str) { for (var i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); }
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, n * 2, true);
    for (var i = 0; i < n; i++) { var x = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
    // data: URI, not blob: (sandboxed viewers refuse blob media). The cost
    // of building it is paid ahead of time by prepMedia().
    var bytes = new Uint8Array(ab), bin = '', CH = 0x8000;
    for (var k = 0; k < bytes.length; k += CH) bin += String.fromCharCode.apply(null, bytes.subarray(k, k + CH));
    return 'data:audio/wav;base64,' + btoa(bin);
  }
  // Media mode: build every cue's WAV while the game is idle, one cue per
  // idle slice, so no sound has to be encoded at the moment it plays.
  var prepping = false;
  function prepMedia() {
    if (prepping) return; prepping = true;
    var idle = root.requestIdleCallback || function (f) { return setTimeout(function () { f({ timeRemaining: function () { return 8; } }); }, 60); };
    var names = Object.keys(CUES).sort(function (a, b) { return CUES[a][0] - CUES[b][0]; }); // short cues first
    (function next() {
      idle(function () {
        while (names.length && (buffers[names[0]] || renderFailed || renderDone)) { var n = names.shift(); if (buffers[n]) { wavUrl(n); break; } }
        if (names.length) next(); else prepping = false;
      }, { timeout: 400 });
    })();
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
    wctx.onstatechange = function () { applyLoops(0.3); applyMusic(0.3); };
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
  function wplay(name, rate) {
    if (away) return;
    if (!wctx) return;
    if (wctx.state !== 'running') logErr('web audio', { name: 'context ' + wctx.state });
    var b = webBuffer(name); if (!b) return;
    var s = wctx.createBufferSource(); s.buffer = b;
    if (rate) s.playbackRate.value = rate;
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

  var musicWant = null, musicCur = null, mus = {};
  function webMusic(name, fade) {
    if (!wctx) return;
    var t = wctx.currentTime;
    if (musicCur === name && (!name || mus[name])) return;
    if (musicCur && mus[musicCur]) {
      var old = mus[musicCur];
      old.g.gain.cancelScheduledValues(t); old.g.gain.setValueAtTime(old.g.gain.value, t); old.g.gain.linearRampToValueAtTime(0, t + fade);
      try { old.s.stop(t + fade + 0.05); } catch (e) {}
      delete mus[musicCur];
    }
    musicCur = null;
    if (!name) return;
    var b = webBuffer(name); if (!b) return; // still rendering: applied when it is ready
    var s = wctx.createBufferSource(), g = wctx.createGain();
    s.buffer = b; s.loop = true; s.connect(g); g.connect(wmusic);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + Math.min(0.25, Math.max(0.03, fade)));
    s.start(t + 0.01);
    mus[name] = { s: s, g: g }; musicCur = name;
  }

  /* ------------------------------------------------ 'media' playback */
  var pool = [], POOL = 14, loopEl = {}, rr = 0;
  function makeEl() {
    var a = document.createElement('audio');
    a.preload = 'auto'; a.setAttribute('playsinline', ''); a.setAttribute('x-webkit-airplay', 'deny');
    a.src = SILENT_URL; a._cue = null; a._unlocked = false;
    return a;
  }
  function ensureMedia() {
    if (pool.length) return;
    for (var i = 0; i < POOL; i++) pool.push(makeEl());
    loopEl.engineLoop = makeEl(); loopEl.ambLoop = makeEl(); loopEl.music = makeEl();
    if (isIOS) { keepEl = makeEl(); keepEl.src = KEEP_URL; keepEl.loop = true; keepEl._cue = 'keepalive'; }
  }
  // iPhone/iPad: a silent looping <audio> keeps the page in the media
  // ("playback") audio session, so Web Audio ignores the silent switch.
  var keepEl = null, KEEP_URL = wavData(new Float32Array(4000), 8000);
  function keepAlive() {
    if (!keepEl || document.hidden || away || !keepEl.paused) return;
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
  function allEls() { return pool.concat([loopEl.engineLoop, loopEl.ambLoop, loopEl.music, keepEl]).filter(Boolean); }
  function mplay(name, rate) {
    if (away) return;
    var url = wavUrl(name); if (!url) return;
    var a = null, i, cand;
    // An idle element that already holds this cue just rewinds: no reload,
    // so fast repeats (coin ticks under a count-up) cost almost nothing.
    for (i = 0; i < pool.length; i++) { cand = pool[i]; if (cand._unlocked && cand._cue === name && (cand.paused || cand.ended)) { a = cand; break; } }
    if (a) {
      a.volume = volume; a.muted = muted; a.playbackRate = rate || 1;
      try { a.currentTime = 0; } catch (e) {}
      try { var p0 = a.play(); if (p0 && p0.catch) p0.catch(function (e) { logErr('audio element', e); }); } catch (e) { logErr('audio element', e); }
      return;
    }
    for (i = 0; i < pool.length; i++) { cand = pool[(rr + i) % pool.length]; if (cand._unlocked && (cand.paused || cand.ended)) { a = cand; break; } }
    if (!a) { // all busy: cut off the shortest cue, never a long one if avoidable
      a = pool.reduce(function (best, el) { return (CUES[el._cue] ? CUES[el._cue][0] : 0) < (CUES[best._cue] ? CUES[best._cue][0] : 0) ? el : best; }, pool[0]);
    }
    rr = (rr + 1) % pool.length;
    a.loop = false;
    if (a._cue !== name || a.src !== url) { a._cue = name; a.src = url; } else { try { a.currentTime = 0; } catch (e) {} }
    a.volume = volume; a.muted = muted;
    a.preservesPitch = a.mozPreservesPitch = a.webkitPreservesPitch = false;
    a.playbackRate = rate || 1;
    try { var p = a.play(); if (p && p.then) p.then(function () { a._unlocked = true; }, function (e) { logErr('audio element', e); }); } catch (e) { logErr('audio element', e); }
  }
  function mloop(name, on) {
    var a = loopEl[name]; if (!a) return;
    if (on && !muted && !away) {
      var url = wavUrl(name); if (!url) return;
      if (a._cue !== name) { a._cue = name; a.src = url; a.loop = true; }
      a.volume = volume; a.muted = false;
      if (a.paused) { try { var p = a.play(); if (p && p.then) p.then(function () { a._unlocked = true; }, function () {}); } catch (e) {} }
    } else if (!a.paused) a.pause();
  }

  function mMusic(name) {
    var a = loopEl.music; if (!a) return;
    if (name && buffers[name] && !away) {
      var url = wavUrl(name); if (!url) return;
      if (a._cue !== name) { a._cue = name; a.src = url; a.loop = true; }
      a.volume = volume; a.muted = muted;
      if (a.paused) { try { var p = a.play(); if (p && p.then) p.then(function () { a._unlocked = true; }, function () {}); } catch (e) {} }
    } else if (!a.paused) a.pause();
  }
  // Music goes the same way as the loops: Web Audio when running, else <audio>.
  function applyMusic(fade) {
    if (!mode) return;
    if (loopsViaWeb()) { mMusic(null); webMusic(musicWant, fade); }
    else if (mode === 'media') { webMusic(null, 0.05); mMusic(musicOn && !muted ? musicWant : null); }
  }

  /* ------------------------------------------------ mode + unlock */
  function setMode(m) {
    if (m === mode) return;
    // silence the old mode's loops, then replay the wanted loops in the new one
    if (mode === 'web') { webEngine(0, 0.05); webAmb(false); }
    if (mode === 'media') { mloop('engineLoop', false); mloop('ambLoop', false); }
    if (mode === 'media') mMusic(null);
    mode = m;
    if (m === 'media') prepMedia();
    applyLoops(0.3); applyMusic(0.3);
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
  // Page hidden (screen locked, app switched, tab changed) or closed: stop
  // every sound. Web Audio is suspended, not just the <audio> elements, and
  // the iPhone keep-alive loop is paused so the page leaves the audio session.
  var away = false;
  function goAway() {
    if (away) return; away = true;
    allEls().forEach(function (a) { if (!a.paused) { try { a.pause(); } catch (e) {} } });
    if (wctx && wctx.state === 'running') { try { wctx.suspend(); } catch (e) {} }
  }
  function comeBack() {
    if (!away || document.hidden) return; away = false;
    if (wctx && wctx.state !== 'running') { try { var p = wctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
    keepAlive(); applyLoops(0.3); applyMusic(0.3);
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) goAway(); else comeBack(); });
  root.addEventListener('pagehide', goAway);
  document.addEventListener('freeze', goAway);
  root.addEventListener('pageshow', comeBack);
  document.addEventListener('resume', comeBack);
  // A lock-screen play button must not restart the game's sound.
  try {
    if (navigator.mediaSession) {
      ['play', 'pause', 'stop'].forEach(function (k) { try { navigator.mediaSession.setActionHandler(k, function () { goAway(); }); } catch (e) {} });
    }
  } catch (e) {}

  function play(name, rate) {
    if (muted || !CUES[name]) return;
    if (name === 'tick') { var now = Date.now(); if (now - lastTick < 70) return; lastTick = now; } // count-ups call this every frame
    if (CUES[name][3] && !musicOn) return;
    if (mode === 'media') mplay(name, rate); else if (mode === 'web') wplay(name, rate);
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
    setMuted: function (m) { muted = m; applyWeb(); allEls().forEach(function (a) { a.muted = m; }); applyLoops(0.2); applyMusic(0.2); },
    setMusic: function (m) { musicOn = m; applyWeb(); applyMusic(0.3); },
    // Music bed: 'base', 'free', 'glide', 'big' or null (silence). fade in s.
    music: function (key, fade) { musicWant = key ? MUSIC_KEYS[key] || null : null; applyMusic(fade == null ? 1.2 : fade); },
    musicNow: function () { for (var k in MUSIC_KEYS) if (MUSIC_KEYS[k] === musicWant) return k; return null; },
    landing: cue('landingTheme'),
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
    chirp: cue('chirp'), flockFull: cue('flockFull'), flyby: cue('flyby'), scatter: cue('scatter'),
    wheelTick: cue('wheelTick'), cardFlip: cue('cardFlip'), ferryStep: cue('ferryStep'), miniWin: cue('miniWin'),
    drumroll: cue('drumroll'), boom: cue('boom'), deflate: cue('deflate'), captain: cue('captain'), jetpass: cue('jetpass'), catchCoins: cue('catch'), cutin: cue('cutin'), pa: cue('pa'), rev: cue('rev'), heart: cue('heart'), riser: cue('riser'), sputter: cue('sputter'), reveal: cue('reveal'), zap: cue('zap'), upgrade: cue('upgrade'),
    // A coin chime that climbs a semitone each step (Glide collect).
    coinStep: function (n) { play('coin', Math.pow(2, Math.min(n, 18) / 12)); },
    land: function (n) { play(n >= 3 ? 'land3' : n === 2 ? 'land2' : 'land1'); },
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
        musicWant: musicWant, musicCur: musicCur, mediaMusic: loopEl.music ? (loopEl.music.paused ? null : loopEl.music._cue) : null,
        keepalive: keepEl ? !keepEl.paused : null, away: away, ctx: wctx ? wctx.state : null,
        playingEls: allEls().filter(function (a) { return !a.paused; }).length };
    }
  };
  root.HH_AUDIO = A;
})(window);
