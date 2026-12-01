"use strict";
/* Emberwild — small shared helpers: seeded RNG, math, geometry. */
window.EW = window.EW || {};

EW.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
EW.lerp = function (a, b, t) { return a + (b - a) * t; };
EW.dist2 = function (ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
EW.dist = function (ax, ay, bx, by) { return Math.sqrt(EW.dist2(ax, ay, bx, by)); };

/* Deterministic RNG (mulberry32) so the world layout is the same every run. */
EW.makeRng = function (seed) {
  var a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/* Distance from point to segment — used by wooden-wall collision. */
EW.segDist = function (px, py, ax, ay, bx, by) {
  var dx = bx - ax, dy = by - ay;
  var len2 = dx * dx + dy * dy || 1;
  var t = EW.clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  return EW.dist(px, py, ax + dx * t, ay + dy * t);
};

EW.randRange = function (rng, a, b) { return a + rng() * (b - a); };
EW.randInt = function (rng, a, b) { return Math.floor(EW.randRange(rng, a, b + 1)); };

/* Smooth in/out used for day-night transitions. */
EW.smooth = function (t) { t = EW.clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/* Procedural sound through WebAudio: every effect and every ambient
   layer is synthesized live — no audio files, no network. The context
   is created lazily on the first user gesture (browser autoplay rules),
   everything routes through one master gain so M can mute the wilds,
   and every entry point is failure-proof: sound is decoration only.
   The ambient engine (wind, birds, crickets, rain, fire crackle, the
   low-sanity drone) is driven by EW.sfx.setScene(), which the main
   loop calls each frame with the world's current mood. */
EW.sfx = (function () {
  var ctx = null, master = null, muted = false;
  var scene = { started: false, dead: false, night: false, raining: false, sanity: 100, nearFire: 999 };
  var amb = null; /* ambient nodes, built once on first unlock */
  var tickN = 0;

  function ensure() {
    if (ctx) return ctx;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(ctx.destination); }
    } catch (e) { ctx = null; }
    return ctx;
  }
  function noiseBuffer(c, seconds) {
    var buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }
  function blip(freq, dur, type, vol, slideTo) {
    var c = ensure(); if (!c) return;
    try {
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), c.currentTime + dur);
      g.gain.setValueAtTime(vol || 0.08, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
      o.connect(g); g.connect(master);
      o.start(); o.stop(c.currentTime + dur);
    } catch (e) { /* sound is decoration only */ }
  }
  /* A short filtered noise burst — chops, pops, crackle, splashes. */
  function burst(dur, freq, q, vol, type) {
    var c = ensure(); if (!c) return;
    try {
      var src = c.createBufferSource(); src.buffer = noiseBuffer(c, dur);
      var f = c.createBiquadFilter(); f.type = type || "bandpass"; f.frequency.value = freq; f.Q.value = q;
      var g = c.createGain();
      g.gain.setValueAtTime(vol, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start();
    } catch (e) { /* decoration only */ }
  }
  /* Rolling thunder: a filtered noise burst, optionally delayed so the
     sound trails the lightning flash like real weather. */
  function thunder(delay) {
    var c = ensure(); if (!c) return;
    try {
      var dur = 1.4, start = c.currentTime + (delay || 0);
      var buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
      var data = buf.getChannelData(0);
      var last = 0;
      for (var i = 0; i < data.length; i++) {
        var white = Math.random() * 2 - 1;
        last = (last + 0.04 * white) / 1.04; /* brownish rumble */
        var env = Math.min(1, i / (c.sampleRate * 0.08)) * Math.pow(1 - i / data.length, 1.6);
        data[i] = last * 3.2 * env;
      }
      var src = c.createBufferSource(); src.buffer = buf;
      var f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 320;
      var g = c.createGain(); g.gain.value = 0.5;
      src.connect(f); f.connect(g); g.connect(master);
      src.start(start);
    } catch (e) { /* decoration only */ }
  }
  function splash() {
    var c = ensure(); if (!c) return;
    try {
      var dur = 0.22, start = c.currentTime;
      var buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2);
      var src = c.createBufferSource(); src.buffer = buf;
      var f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 0.8;
      var g = c.createGain(); g.gain.value = 0.16;
      src.connect(f); f.connect(g); g.connect(master);
      src.start(start);
    } catch (e) { /* decoration only */ }
  }
  /* A wolf's howl: two detuned saws through a lowpass, pitch swelling
     up, holding, and falling away. scale trims volume for far packs. */
  function howl(scale, death) {
    var c = ensure(); if (!c) return;
    try {
      var t0 = c.currentTime, dur = death ? 1.1 : 2.3;
      var f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 950;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.11 * (scale || 1), t0 + dur * 0.3);
      g.gain.setValueAtTime(0.11 * (scale || 1), t0 + dur * 0.62);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      f.connect(g); g.connect(master);
      [0, 4].forEach(function (det) {
        var o = c.createOscillator(); o.type = "sawtooth"; o.detune.value = det;
        if (death) {
          o.frequency.setValueAtTime(520, t0);
          o.frequency.exponentialRampToValueAtTime(82, t0 + dur);
        } else {
          o.frequency.setValueAtTime(360, t0);
          o.frequency.exponentialRampToValueAtTime(715, t0 + dur * 0.38);
          o.frequency.setValueAtTime(715, t0 + dur * 0.6);
          o.frequency.exponentialRampToValueAtTime(430, t0 + dur);
        }
        o.connect(f); o.start(t0); o.stop(t0 + dur + 0.05);
      });
    } catch (e) { /* decoration only */ }
  }

  /* ---- the ambient engine ----
     Looping beds (wind, rain, the sanity drone) are built once and
     steered by gain; the living details (birds, crickets, fire
     crackle) are little scheduled one-shots from a slow ticker. */
  function buildAmbient(c) {
    var a = {};
    function bed(freq, type, q) {
      var src = c.createBufferSource(); src.buffer = noiseBuffer(c, 2.7); src.loop = true;
      var f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.6;
      var g = c.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(master); src.start();
      return { src: src, f: f, g: g };
    }
    a.wind = bed(480, "bandpass", 0.45);
    a.rain = bed(1500, "lowpass", 0.4);
    /* wind swell: a slow LFO breathing on the bandpass frequency */
    var lfo = c.createOscillator(); lfo.frequency.value = 0.07;
    var lfoG = c.createGain(); lfoG.gain.value = 130;
    lfo.connect(lfoG); lfoG.connect(a.wind.f.frequency); lfo.start();
    /* the drone: two low detuned triangles, only a fraying mind hears it */
    a.droneG = c.createGain(); a.droneG.gain.value = 0; a.droneG.connect(master);
    [55, 82.8].forEach(function (fr) {
      var o = c.createOscillator(); o.type = "triangle"; o.frequency.value = fr;
      o.connect(a.droneG); o.start();
    });
    var trem = c.createOscillator(); trem.frequency.value = 0.6;
    var tremG = c.createGain(); tremG.gain.value = 0.012;
    trem.connect(tremG); tremG.connect(a.droneG.gain); trem.start();
    return a;
  }
  function ramp(param, v, t) { try { param.setTargetAtTime(v, ctx.currentTime, t || 0.4); } catch (e) {} }
  function chirp(base, vol) { /* one bird phrase: 2-4 falling glides */
    var n = 2 + Math.floor(Math.random() * 3);
    for (var i = 0; i < n; i++) {
      (function (i) {
        setTimeout(function () { blip(base + Math.random() * 500, 0.09, "sine", vol, base * 0.72); }, i * 130);
      })(i);
    }
  }
  function cricket() { /* three quick pulses, high and thin */
    for (var i = 0; i < 3; i++) {
      (function (i) { setTimeout(function () { blip(4300, 0.035, "sine", 0.012); }, i * 62); })(i);
    }
  }
  function tickAmbient() {
    if (!ctx || !amb || muted) return;
    tickN++;
    var live = scene.started && !scene.dead;
    ramp(amb.wind.g.gain, live ? (scene.night ? 0.075 : 0.045) : 0.012, 0.8);
    ramp(amb.rain.g.gain, live && scene.raining ? 0.13 : 0, 0.6);
    var fray = live && scene.sanity < 30 ? (30 - scene.sanity) / 30 : 0;
    ramp(amb.droneG.gain, fray * 0.055, 0.9);
    if (!live) return;
    /* campfire crackle: pops arrive faster and louder as you near it */
    if (scene.nearFire < 280 && Math.random() < (1 - scene.nearFire / 280) * 0.85) {
      burst(0.05 + Math.random() * 0.05, 1300 + Math.random() * 900, 1.2, 0.05 + (1 - scene.nearFire / 280) * 0.075);
    }
    if (!scene.night && !scene.raining && Math.random() < 0.16) chirp(2300 + Math.random() * 700, 0.02);
    if (scene.night && Math.random() < 0.3) cricket();
  }

  return {
    unlock: function () {
      var c = ensure(); if (!c) return;
      if (c.resume) c.resume();
      if (!amb) {
        try { amb = buildAmbient(c); setInterval(tickAmbient, 300); } catch (e) { amb = null; }
      }
    },
    toggleMute: function () {
      muted = !muted;
      if (master && ctx) ramp(master.gain, muted ? 0 : 0.9, 0.05);
      return muted;
    },
    isMuted: function () { return muted; },
    setScene: function (s) { scene = s; },
    click: function () { blip(1150, 0.035, "square", 0.028, 800); },
    quest: function () { blip(784, 0.09, "sine", 0.07); setTimeout(function () { blip(1046, 0.14, "sine", 0.07); }, 85); },
    howl: function (scale) { howl(scale, false); },
    alphaDie: function () { howl(1, true); burst(0.3, 300, 0.7, 0.14, "lowpass"); },
    chop: function () { blip(160, 0.08, "square", 0.05, 90); },
    pickup: function () { blip(660, 0.09, "sine", 0.07, 990); },
    craft: function () { blip(420, 0.12, "triangle", 0.09, 760); },
    eat: function () { blip(300, 0.1, "sine", 0.07, 210); },
    hit: function () { blip(120, 0.1, "sawtooth", 0.08, 60); },
    hurt: function () { blip(220, 0.16, "sawtooth", 0.09, 110); },
    wolfDie: function () { blip(500, 0.25, "square", 0.06, 80); },
    place: function () { blip(190, 0.12, "triangle", 0.09, 130); },
    thunder: thunder,
    splash: splash,
    bite: function () { blip(880, 0.07, "sine", 0.09, 1180); setTimeout(function () { blip(880, 0.07, "sine", 0.09, 1180); }, 110); },
    catchFish: function () { blip(523, 0.1, "triangle", 0.09); setTimeout(function () { blip(659, 0.1, "triangle", 0.09); }, 90); setTimeout(function () { blip(784, 0.16, "triangle", 0.09); }, 180); },
    cook: function () { blip(1400, 0.05, "square", 0.03, 900); }
  };
})();
