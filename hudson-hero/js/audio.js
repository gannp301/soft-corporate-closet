/* =============================================================================
 * HUDSON HERO — audio.js
 * -----------------------------------------------------------------------------
 * PLACEHOLDER AUDIO, synthesised with the Web Audio API so the game needs no
 * sound files. Each cue maps to a final recorded asset (see README "Audio"):
 * jet engines, bird-strike impact, cockpit ambience, chimes, water, boats.
 * Volume and mute persist in settings. Nothing plays until the player taps
 * "Board" on the loading screen (browser autoplay rules).
 * ========================================================================== */
(function (root) {
  'use strict';
  var ctx = null, master = null, musicBus = null, sfxBus = null;
  var volume = 0.7, muted = false, musicOn = true;
  var loops = {};

  function init() {
    if (ctx) return;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.connect(master);
    apply();
  }
  /* Mobile unlock. Browsers only allow sound after a tap, and iPhones mute
   * Web Audio when the ring/silent switch is on. Each tap calls unlock():
   *  - resume the AudioContext and play one silent sample (classic unlock)
   *  - ask for a "playback" audio session (Safari 16.4+ / iOS 17+), which
   *    plays even with the silent switch on
   *  - on older iOS, keep a silent <audio> element playing, which moves the
   *    page into the same playback category */
  var silentEl = null;
  var isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function silentWavUrl() {
    var sr = 8000, n = 4000, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    function w(o, str) { for (var i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); }
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, n * 2, true);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }
  function unlock() {
    init();
    if (!ctx) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    if (ctx.state !== 'running') { try { ctx.resume(); } catch (e) {} }
    try {
      var b = ctx.createBuffer(1, 1, 22050), src = ctx.createBufferSource();
      src.buffer = b; src.connect(ctx.destination); src.start(0);
    } catch (e) {}
    if (isIOS && !navigator.audioSession) {
      try {
        if (!silentEl) {
          silentEl = document.createElement('audio');
          silentEl.setAttribute('x-webkit-airplay', 'deny');
          silentEl.preload = 'auto'; silentEl.loop = true; silentEl.src = silentWavUrl();
        }
        if (silentEl.paused) { var pr = silentEl.play(); if (pr && pr.catch) pr.catch(function () {}); }
      } catch (e) {}
    }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && silentEl) silentEl.pause();
  });

  function apply() {
    if (!master) return;
    master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.05);
    musicBus.gain.setTargetAtTime(musicOn ? 0.6 : 0, ctx.currentTime, 0.05);
  }
  function now() { return ctx ? ctx.currentTime : 0; }

  function noiseBuffer(sec) {
    var len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  var NOISE = null;
  function noise() { if (!NOISE) NOISE = noiseBuffer(2); var s = ctx.createBufferSource(); s.buffer = NOISE; s.loop = true; return s; }

  function env(g, t, a, peak, d, sustain, r) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(sustain, 0.0001), t + a + d);
    if (r != null) g.gain.exponentialRampToValueAtTime(0.0001, t + a + d + r);
  }

  function tone(freq, dur, type, peak, when, bus) {
    if (!ctx) return;
    var t = now() + (when || 0), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    o.connect(g); g.connect(bus || sfxBus);
    env(g, t, 0.01, peak || 0.2, dur * 0.3, (peak || 0.2) * 0.4, dur * 0.7);
    o.start(t); o.stop(t + dur + 0.1);
  }
  function burst(dur, filterType, freq, peak, when, q) {
    if (!ctx) return;
    var t = now() + (when || 0), n = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = filterType; f.frequency.setValueAtTime(freq, t); if (q) f.Q.value = q;
    n.connect(f); f.connect(g); g.connect(sfxBus);
    env(g, t, 0.005, peak, dur * 0.2, peak * 0.3, dur * 0.8);
    n.start(t); n.stop(t + dur + 0.1);
    return f;
  }

  // Engine drone: filtered noise + low saw. level 0..1 sets spool.
  function engineLoop(level) {
    if (!ctx) return;
    if (!loops.engine) {
      var n = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain(), o = ctx.createOscillator(), og = ctx.createGain();
      f.type = 'bandpass'; f.frequency.value = 600; f.Q.value = 0.7;
      o.type = 'sawtooth'; o.frequency.value = 90; og.gain.value = 0.03;
      n.connect(f); f.connect(g); o.connect(og); og.connect(g); g.connect(sfxBus); g.gain.value = 0;
      n.start(); o.start();
      loops.engine = { n: n, f: f, g: g, o: o };
    }
    var e = loops.engine, t = now();
    e.g.gain.setTargetAtTime(0.09 * level, t, 0.4);
    e.f.frequency.setTargetAtTime(300 + 1400 * level, t, 0.6);
    e.o.frequency.setTargetAtTime(50 + 120 * level, t, 0.6);
  }
  function engineSpool(to, sec) {
    if (!ctx || !loops.engine) engineLoop(0.01);
    var e = loops.engine, t = now();
    e.g.gain.cancelScheduledValues(t); e.g.gain.setValueAtTime(e.g.gain.value, t);
    e.g.gain.linearRampToValueAtTime(Math.max(0.0001, 0.09 * to), t + sec);
    e.f.frequency.cancelScheduledValues(t); e.f.frequency.setValueAtTime(e.f.frequency.value, t);
    e.f.frequency.linearRampToValueAtTime(300 + 1400 * to, t + sec);
    e.o.frequency.cancelScheduledValues(t); e.o.frequency.setValueAtTime(e.o.frequency.value, t);
    e.o.frequency.linearRampToValueAtTime(50 + 120 * to, t + sec);
  }

  // Cockpit ambience for the silence: wind over the airframe, avionics hum.
  function ambience(on) {
    if (!ctx) return;
    if (on && !loops.amb) {
      var n = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain(), hum = ctx.createOscillator(), hg = ctx.createGain();
      f.type = 'lowpass'; f.frequency.value = 420;
      hum.type = 'sine'; hum.frequency.value = 400; hg.gain.value = 0.006;
      n.connect(f); f.connect(g); hum.connect(hg); hg.connect(g); g.connect(sfxBus);
      g.gain.value = 0.0001; g.gain.setTargetAtTime(0.06, now(), 1.2);
      n.start(); hum.start();
      loops.amb = { n: n, g: g, hum: hum };
    } else if (!on && loops.amb) {
      var a = loops.amb; loops.amb = null;
      a.g.gain.setTargetAtTime(0.0001, now(), 0.4);
      setTimeout(function () { try { a.n.stop(); a.hum.stop(); } catch (e) {} }, 1500);
    }
  }

  var A = {
    init: init,
    resume: unlock,
    // 'running' when sound can play; 'suspended' or 'unsupported' when not.
    state: function () { return ctx ? ctx.state : 'unsupported'; },
    test: function () { unlock(); [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.4, 'triangle', 0.2, i * 0.12); }); },
    setVolume: function (v) { volume = v; apply(); },
    setMuted: function (m) { muted = m; apply(); },
    setMusic: function (m) { musicOn = m; apply(); },
    get muted() { return muted; },

    click: function () { tone(880, 0.06, 'square', 0.04); },
    spinStart: function () { burst(0.25, 'highpass', 2000, 0.05); },
    reelStop: function (i) { tone(140 - i * 6, 0.12, 'triangle', 0.18); burst(0.06, 'lowpass', 900, 0.08); },
    tension: function () { tone(220, 0.5, 'sawtooth', 0.04); tone(233, 0.5, 'sawtooth', 0.04, 0.05); },
    goose: function () { tone(520, 0.12, 'square', 0.05); tone(470, 0.16, 'square', 0.05, 0.12); },
    win: function (big) {
      var notes = big ? [523, 659, 784, 1047, 1319] : [659, 784, 988];
      notes.forEach(function (f, i) { tone(f, 0.35, 'triangle', 0.12, i * 0.09, musicBus); });
    },
    tick: function () { tone(1600, 0.03, 'square', 0.02); },
    chime: function () { tone(1047, 0.8, 'sine', 0.12); tone(1319, 0.9, 'sine', 0.08, 0.22); }, // cabin chime
    // Bird strike: thumps, compressor surge bangs, then engines run down.
    birdStrike: function () {
      if (!ctx) return;
      [0, 0.12, 0.3, 0.42].forEach(function (w, i) { burst(0.25, 'lowpass', 300 + i * 80, 0.6, w); tone(60, 0.3, 'sine', 0.5, w); });
      burst(1.2, 'bandpass', 1800, 0.12, 0.5, 2);
      engineSpool(0.01, 4);
    },
    masterCaution: function () { for (var i = 0; i < 3; i++) { tone(988, 0.18, 'square', 0.06, i * 0.5); tone(740, 0.18, 'square', 0.06, i * 0.5 + 0.2); } },
    engine: engineLoop, engineSpool: engineSpool, ambience: ambience,
    step: function () { burst(0.07, 'lowpass', 500, 0.08); },
    lock: function () { tone(196, 0.25, 'triangle', 0.22); tone(392, 0.25, 'sine', 0.08, 0.02); },
    hudson: function () { burst(0.6, 'bandpass', 1200, 0.12, 0, 1.5); [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, 0.4, 'sine', 0.07, i * 0.07); }); },
    gold: function () { [523, 659, 784, 1047, 1319, 1568, 2093].forEach(function (f, i) { tone(f, 0.6, 'triangle', 0.1, i * 0.07, musicBus); }); },
    apu: function () { tone(300, 0.6, 'sawtooth', 0.05); tone(600, 0.6, 'sine', 0.06, 0.25); },
    respin: function () { burst(0.15, 'highpass', 3000, 0.03); },
    splash: function () { burst(1.6, 'lowpass', 1400, 0.5); burst(2.2, 'bandpass', 600, 0.25, 0.2, 0.8); },
    horn: function () { tone(146, 1.2, 'sawtooth', 0.08); tone(220, 1.2, 'sawtooth', 0.05); },
    fanfare: function () { [392, 523, 659, 784, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.5, 'triangle', 0.13, i * 0.16, musicBus); tone(f / 2, 0.5, 'sine', 0.08, i * 0.16, musicBus); }); },
    jackpot: function () { for (var i = 0; i < 10; i++) tone(1047 + (i % 2) * 262, 0.15, 'square', 0.05, i * 0.08, musicBus); },
    // Very subtle music tease for the silence beat (can be disabled: Music off).
    silenceTease: function () { tone(110, 3, 'sine', 0.03, 0, musicBus); tone(164.8, 3, 'sine', 0.02, 1.5, musicBus); },
    lose: function () { tone(330, 0.2, 'sine', 0.05); tone(247, 0.3, 'sine', 0.05, 0.15); }
  };
  root.HH_AUDIO = A;
})(window);
