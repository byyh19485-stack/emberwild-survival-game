"use strict";
/* Emberwild — living things and particles: night wolves, campfire sparks,
   gather chips, fireflies. */
window.EW = window.EW || {};

EW.createWolf = function (x, y, day) {
  return {
    x: x, y: y, r: 17,
    hp: 30 + day * 4, maxHp: 30 + day * 4,
    speed: 118 + Math.min(30, day * 3),
    biteCd: 0, hitFlash: 0, walkPhase: Math.random() * 6,
    facing: 1, dead: false
  };
};

/* Spawn wolves just outside the camera view at night. */
EW.spawnWolfPack = function (state) {
  var want = Math.min(2 + state.day, 6);
  var alive = 0, i;
  for (i = 0; i < state.wolves.length; i++) if (!state.wolves[i].dead) alive++;
  if (alive >= want) return;
  var p = state.player;
  var ang = Math.random() * Math.PI * 2;
  var d = 560 + Math.random() * 160;
  var x = EW.clamp(p.x + Math.cos(ang) * d, 40, EW.WORLD_W - 40);
  var y = EW.clamp(p.y + Math.sin(ang) * d, 40, EW.WORLD_H - 40);
  if (EW.inWater(state.world, x, y)) return;
  state.wolves.push(EW.createWolf(x, y, state.day));
};

EW.updateWolves = function (state, dt) {
  var p = state.player;
  var i, w;
  for (i = state.wolves.length - 1; i >= 0; i--) {
    w = state.wolves[i];
    if (w.dead) { state.wolves.splice(i, 1); continue; }
    var d = EW.dist(w.x, w.y, p.x, p.y);
    /* Wolves shy away from a lit campfire's heart. */
    var fire = EW.nearestFire(state.world, w.x, w.y, 120);
    var fleeing = !!fire;
    var tx = fleeing ? w.x * 2 - fire.x : p.x;
    var ty = fleeing ? w.y * 2 - fire.y : p.y;
    var ang = Math.atan2(ty - w.y, tx - w.x);
    var sp = w.speed * (fleeing ? 1.15 : 1);
    if (d > 30 || fleeing) {
      w.x += Math.cos(ang) * sp * dt;
      w.y += Math.sin(ang) * sp * dt;
      w.walkPhase += dt * 9;
    }
    w.facing = Math.cos(ang) >= 0 ? 1 : -1;
    if (w.biteCd > 0) w.biteCd -= dt;
    if (w.hitFlash > 0) w.hitFlash -= dt;
    /* Bite. */
    if (!fleeing && d < 36 && w.biteCd <= 0 && !state.dead) {
      w.biteCd = 0.95;
      state.damagePlayer(8, "A wolf tore into you!");
    }
    /* Dawn drives them off. */
    if (!state.isNight && state.phaseName !== "Dusk") {
      state.wolves.splice(i, 1);
    }
  }
};

/* ---- particles ---- */
EW.spawnParticles = function (state, x, y, opts) {
  var n = opts.count || 8;
  for (var i = 0; i < n; i++) {
    var a = Math.random() * Math.PI * 2;
    var sp = EW.randRange(Math.random, opts.speedMin || 20, opts.speedMax || 70);
    state.particles.push({
      x: x, y: y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.rise || 0),
      life: EW.randRange(Math.random, 0.35, opts.life || 0.8),
      maxLife: opts.life || 0.8,
      size: EW.randRange(Math.random, 1.6, opts.size || 3.6),
      color: opts.color, gravity: opts.gravity || 0,
      shrink: opts.shrink !== false
    });
  }
};

EW.updateParticles = function (state, dt) {
  for (var i = state.particles.length - 1; i >= 0; i--) {
    var pt = state.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) { state.particles.splice(i, 1); continue; }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += (pt.gravity || 0) * dt;
    pt.vx *= 0.98; pt.vy *= 0.99;
  }
  /* Campfire embers. */
  for (var j = 0; j < state.world.fires.length; j++) {
    var f = state.world.fires[j];
    if (f.fuel > 0 && Math.random() < dt * 14) {
      state.particles.push({
        x: f.x + EW.randRange(Math.random, -9, 9), y: f.y - 6,
        vx: EW.randRange(Math.random, -8, 8), vy: EW.randRange(Math.random, -52, -30),
        life: EW.randRange(Math.random, 0.5, 1.1), maxLife: 1.1,
        size: EW.randRange(Math.random, 1.4, 3), color: "ember", gravity: -18, shrink: true
      });
    }
  }
};
