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
    facing: 1, dead: false, frenzy: false
  };
};

/* The Alpha: one monstrous wolf that stalks every full-moon night.
   Half again as large, four times as tough, a touch quicker, harder
   biting, and barely afraid of fire at all. Its pelt is the prize. */
EW.createAlpha = function (x, y, day) {
  var w = EW.createWolf(x, y, day);
  w.alpha = true;
  w.frenzy = true;
  w.r = 27;
  w.hp = w.maxHp = (30 + day * 4) * 4;
  w.speed = w.speed * 1.08;
  return w;
};

/* Spawn wolves just outside the camera view at night. On a full-moon
   night the pack runs bigger, faster and braver — frenzied, red-eyed,
   and far less afraid of the fire. */
EW.spawnWolfPack = function (state) {
  var want = state.fullMoon ? Math.min(3 + state.day, 8) : Math.min(2 + state.day, 6);
  var alive = 0, i;
  for (i = 0; i < state.wolves.length; i++) if (!state.wolves[i].dead) alive++;
  if (alive >= want) return;
  var p = state.player;
  var ang = Math.random() * Math.PI * 2;
  var d = 560 + Math.random() * 160;
  var x = EW.clamp(p.x + Math.cos(ang) * d, 40, EW.WORLD_W - 40);
  var y = EW.clamp(p.y + Math.sin(ang) * d, 40, EW.WORLD_H - 40);
  if (EW.inWater(state.world, x, y)) return;
  var w = EW.createWolf(x, y, state.day);
  if (state.fullMoon) w.frenzy = true;
  state.wolves.push(w);
  /* now and then the new arrival announces the pack */
  if (Math.random() < 0.3) EW.sfx.howl(0.45);
};

EW.updateWolves = function (state, dt) {
  var p = state.player;
  var i, w;
  for (i = state.wolves.length - 1; i >= 0; i--) {
    w = state.wolves[i];
    if (w.dead) { state.wolves.splice(i, 1); continue; }
    var d = EW.dist(w.x, w.y, p.x, p.y);
    /* Wolves shy away from a lit campfire's heart — frenzied ones less
       so, and the Alpha barely at all. */
    var fire = EW.nearestFire(state.world, w.x, w.y, w.alpha ? 44 : (w.frenzy ? 66 : 120));
    var fleeing = !!fire;
    var tx = fleeing ? w.x * 2 - fire.x : p.x;
    var ty = fleeing ? w.y * 2 - fire.y : p.y;
    var ang = Math.atan2(ty - w.y, tx - w.x);
    var sp = w.speed * (fleeing ? 1.15 : 1) * (w.frenzy ? 1.18 : 1);
    if (d > 30 || fleeing) {
      var nx = w.x + Math.cos(ang) * sp * dt;
      var ny = w.y + Math.sin(ang) * sp * dt;
      /* A wooden wall stops a wolf — so it chews through instead. */
      var wall = EW.wallBlock(state.world, nx, ny, w.r + 5);
      if (wall && !fleeing) {
        wall.hp -= 15 * dt;
        wall.shake = 0.12;
        if (Math.random() < dt * 5) {
          EW.spawnParticles(state, w.x + Math.cos(ang) * 16, w.y + Math.sin(ang) * 16,
            { count: 3, color: "chip", speedMin: 20, speedMax: 60, life: 0.4 });
        }
        if (wall.hp <= 0 && !wall.dead) {
          wall.dead = true;
          EW.sfx.hit();
          EW.spawnParticles(state, wall.x, wall.y, { count: 18, color: "chip", speedMin: 30, speedMax: 90, life: 0.8 });
        }
      } else if (!wall) {
        w.x = nx; w.y = ny;
        w.walkPhase += dt * 9;
      }
    }
    w.facing = Math.cos(ang) >= 0 ? 1 : -1;
    if (w.biteCd > 0) w.biteCd -= dt;
    if (w.hitFlash > 0) w.hitFlash -= dt;
    /* Bite. */
    if (!fleeing && d < w.r + 19 && w.biteCd <= 0 && !state.dead) {
      w.biteCd = 0.95;
      state.damagePlayer(w.alpha ? 14 : (w.frenzy ? 10 : 8),
        w.alpha ? "👑 The Alpha tore into you!" : (w.frenzy ? "A frenzied wolf tore into you!" : "A wolf tore into you!"));
    }
    /* Dawn drives them off. */
    if (!state.isNight && state.phaseName !== "Dusk") {
      state.wolves.splice(i, 1);
    }
  }
};

/* ---- huntable wildlife: deer and rabbits ----
   They graze and wander by day and night alike, bolt when the player (or a
   wolf) gets close, and drop raw meat where they fall. */
EW.ANIMAL_DEFS = {
  deer:   { hp: 26, r: 15, wander: 42, flee: 158, sense: 118, meat: 2, label: "deer" },
  rabbit: { hp: 8,  r: 9,  wander: 58, flee: 149, sense: 96,  meat: 1, label: "rabbit" }
};
EW.ANIMAL_TARGETS = { deer: 6, rabbit: 9 };

EW.createAnimal = function (kind, x, y) {
  var def = EW.ANIMAL_DEFS[kind];
  return {
    kind: kind, x: x, y: y, r: def.r,
    hp: def.hp, maxHp: def.hp,
    tx: x, ty: y, idleT: EW.randRange(Math.random, 0, 2),
    facing: 1, walkPhase: Math.random() * 6,
    hitFlash: 0, stun: 0, panic: 0, dead: false
  };
};

/* Keep the meadows stocked: top up toward the target counts from off-screen. */
EW.maintainAnimals = function (state) {
  var counts = { deer: 0, rabbit: 0 }, i;
  for (i = 0; i < state.animals.length; i++) if (!state.animals[i].dead) counts[state.animals[i].kind]++;
  for (var kind in EW.ANIMAL_TARGETS) {
    if (counts[kind] >= EW.ANIMAL_TARGETS[kind]) continue;
    var p = state.player;
    var ang = Math.random() * Math.PI * 2;
    var d = 430 + Math.random() * 320;
    var x = EW.clamp(p.x + Math.cos(ang) * d, 50, EW.WORLD_W - 50);
    var y = EW.clamp(p.y + Math.sin(ang) * d, 50, EW.WORLD_H - 50);
    if (EW.inWater(state.world, x, y)) continue;
    if (EW.pondRadius(state.world, x, y) < 1.15) continue;
    state.animals.push(EW.createAnimal(kind, x, y));
  }
};

EW.updateAnimals = function (state, dt) {
  var p = state.player;
  for (var i = state.animals.length - 1; i >= 0; i--) {
    var a = state.animals[i];
    if (a.dead) { state.animals.splice(i, 1); continue; }
    if (a.hitFlash > 0) a.hitFlash -= dt;
    /* Threats: the player, and any wolf that wanders near. */
    var threat = null, threatD = 1e9;
    var dp = EW.dist(a.x, a.y, p.x, p.y);
    if (dp < EW.ANIMAL_DEFS[a.kind].sense) { threat = p; threatD = dp; }
    for (var j = 0; j < state.wolves.length; j++) {
      var w = state.wolves[j];
      if (w.dead) continue;
      var dw = EW.dist(a.x, a.y, w.x, w.y);
      if (dw < 90 && dw < threatD) { threat = w; threatD = dw; }
    }
    var def = EW.ANIMAL_DEFS[a.kind];
    var vx = 0, vy = 0;
    if (a.stun > 0) {
      a.stun -= dt;
    } else if (threat) {
      var fa = Math.atan2(a.y - threat.y, a.x - threat.x);
      vx = Math.cos(fa) * def.flee; vy = Math.sin(fa) * def.flee;
      a.panic = 0.6;
    } else if (a.panic > 0) {
      a.panic -= dt;
      vx = Math.cos(a.lastFlee || 0) * def.flee * 0.7;
      vy = Math.sin(a.lastFlee || 0) * def.flee * 0.7;
    } else {
      /* Graze: idle a while, then amble to a nearby point. */
      var td = EW.dist(a.x, a.y, a.tx, a.ty);
      if (td < 8) {
        a.idleT -= dt;
        if (a.idleT <= 0) {
          a.idleT = EW.randRange(Math.random, 1.2, 3.6);
          a.tx = EW.clamp(a.x + EW.randRange(Math.random, -170, 170), 40, EW.WORLD_W - 40);
          a.ty = EW.clamp(a.y + EW.randRange(Math.random, -170, 170), 40, EW.WORLD_H - 40);
        }
      } else {
        var wa = Math.atan2(a.ty - a.y, a.tx - a.x);
        vx = Math.cos(wa) * def.wander; vy = Math.sin(wa) * def.wander;
      }
    }
    if (threat) a.lastFlee = Math.atan2(vy, vx);
    if (vx !== 0 || vy !== 0) {
      var nx = a.x + vx * dt, ny = a.y + vy * dt;
      /* Wildlife won't wade into the pond or through walls. */
      if (!EW.inWater(state.world, nx, ny) && EW.pondRadius(state.world, nx, ny) > 1.02 && !EW.wallBlock(state.world, nx, ny, a.r + 3)) {
        a.x = EW.clamp(nx, 30, EW.WORLD_W - 30);
        a.y = EW.clamp(ny, 30, EW.WORLD_H - 30);
        a.walkPhase += dt * (threat || a.panic > 0 ? 13 : 6);
      } else {
        a.tx = a.x + EW.randRange(Math.random, -120, 120);
        a.ty = a.y + EW.randRange(Math.random, -120, 120);
      }
      a.facing = vx >= 0 ? 1 : -1;
    }
  }
};

/* ---- ground pickups (meat where an animal fell) ---- */
EW.dropPickup = function (state, x, y, kind) {
  state.pickups.push({
    x: x + EW.randRange(Math.random, -12, 12), y: y + EW.randRange(Math.random, -8, 10),
    kind: kind, t: Math.random() * 6
  });
};

EW.updatePickups = function (state, dt) {
  var p = state.player;
  for (var i = state.pickups.length - 1; i >= 0; i--) {
    var pk = state.pickups[i];
    pk.t += dt;
    if (!state.dead && EW.dist(p.x, p.y, pk.x, pk.y) < 30) {
      state.inv[pk.kind] = (state.inv[pk.kind] || 0) + 1;
      EW.sfx.pickup();
      EW.spawnParticles(state, pk.x, pk.y - 6, { count: 5, color: "berry", speedMin: 14, speedMax: 36, life: 0.45, rise: 18 });
      state.pickups.splice(i, 1);
    }
  }
};

/* ---- shadow creatures: what a fraying mind lets in ----
   When sanity falls under 30 they gather at the edge of sight and drift
   in, all whisper and red eyes. Their claws hurt less than a wolf's bite,
   and unravelling one clears the head a little. If sanity recovers past
   50 they lose their grip and fade away. Walls mean nothing to them. */
EW.createShadow = function (x, y) {
  return {
    x: x, y: y, r: 13,
    hp: 20, maxHp: 20,
    speed: 94,
    biteCd: 0, hitFlash: 0, walkPhase: Math.random() * 6,
    facing: 1, dead: false, fade: 0, wob: Math.random() * 9
  };
};

EW.updateShadows = function (state, dt) {
  var p = state.player;
  /* Spawn while the mind is frayed, a couple at a time, off-screen. */
  state.shadowTimer -= dt;
  var alive = 0, i;
  for (i = 0; i < state.shadows.length; i++) if (!state.shadows[i].dead) alive++;
  if (p.sanity < 30 && alive < 2 && state.shadowTimer <= 0 && !state.dead) {
    state.shadowTimer = 6;
    var ang = Math.random() * Math.PI * 2;
    var d = 500 + Math.random() * 140;
    var sx = EW.clamp(p.x + Math.cos(ang) * d, 36, EW.WORLD_W - 36);
    var sy = EW.clamp(p.y + Math.sin(ang) * d, 36, EW.WORLD_H - 36);
    if (!EW.inWater(state.world, sx, sy)) state.shadows.push(EW.createShadow(sx, sy));
  }
  for (i = state.shadows.length - 1; i >= 0; i--) {
    var s = state.shadows[i];
    if (s.dead) { state.shadows.splice(i, 1); continue; }
    if (s.hitFlash > 0) s.hitFlash -= dt;
    if (s.biteCd > 0) s.biteCd -= dt;
    var distP = EW.dist(s.x, s.y, p.x, p.y);
    if (p.sanity >= 50) {
      /* The mind steadies — the shadows thin and slip away. */
      s.fade -= dt * 0.7;
      var away = Math.atan2(s.y - p.y, s.x - p.x);
      s.x += Math.cos(away) * 46 * dt;
      s.y += Math.sin(away) * 46 * dt;
      if (s.fade <= 0) { state.shadows.splice(i, 1); continue; }
    } else {
      s.fade = Math.min(1, s.fade + dt * 0.9);
      if (distP > 30) {
        var ang2 = Math.atan2(p.y - s.y, p.x - s.x);
        var wob = Math.sin(state.time * 2.6 + s.wob) * 0.55;
        s.x += Math.cos(ang2 + wob * 0.4) * s.speed * dt;
        s.y += Math.sin(ang2 + wob * 0.4) * s.speed * dt;
        s.walkPhase += dt * 7;
        s.facing = Math.cos(ang2) >= 0 ? 1 : -1;
      }
      /* Claw. */
      if (distP < 34 && s.biteCd <= 0 && !state.dead) {
        s.biteCd = 1.15;
        state.damagePlayer(5, "👁 A shadow clawed at you!");
      }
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
