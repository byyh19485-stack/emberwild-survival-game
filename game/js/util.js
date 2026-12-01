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

/* Tiny procedural sound blips through WebAudio. Created lazily on first
   user gesture; completely optional and failure-proof. */
EW.sfx = (function () {
  var ctx = null;
  function ensure() {
    if (ctx) return ctx;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    } catch (e) { ctx = null; }
    return ctx;
  }
  function blip(freq, dur, type, vol, slideTo) {
    var c = ensure(); if (!c) return;
    try {
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      g.gain.setValueAtTime(vol || 0.08, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
      o.connect(g); g.connect(c.destination);
      o.start(); o.stop(c.currentTime + dur);
    } catch (e) { /* sound is decoration only */ }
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
      src.connect(f); f.connect(g); g.connect(c.destination);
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
      src.connect(f); f.connect(g); g.connect(c.destination);
      src.start(start);
    } catch (e) { /* decoration only */ }
  }
  return {
    unlock: function () { var c = ensure(); if (c && c.resume) c.resume(); },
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
