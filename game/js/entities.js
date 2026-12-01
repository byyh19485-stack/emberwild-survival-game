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
    facing: 1, dead: false, frenzy: false,
    fedT: 0 /* seconds of satiety after a kill: a fed wolf lounges */
  };
};

/* The Alpha: one monstrous wolf that stalks every full-moon night.
   Half again as large, well over twice as tough as a pack wolf, a
   touch quicker and harder biting — but a skilled spear-carrier with
   a fire and a wall to kite around can fell it (about seven clean
   hits), and it fears fire nearly as much as its frenzied kin. Its
   pelt is the prize. */
EW.createAlpha = function (x, y, day) {
  var w = EW.createWolf(x, y, day);
  w.alpha = true;
  w.frenzy = true;
  w.r = 27;
  /* Toughness grows with the days but is capped: the tenth full moon
     must be no more of a wall than the first — about seven spear hits. */
  w.hp = w.maxHp = Math.min(120, Math.round((30 + day * 4) * 2.6));
  w.speed = w.speed * 1.03;
  return w;
};

/* Spawn wolves just outside the camera view at night. On a full-moon
   night the pack runs bigger, faster and braver — frenzied, red-eyed,
   and far less afraid of the fire. */
EW.spawnWolfPack = function (state) {
  var want = state.fullMoon ? Math.min(3 + state.day, 6) : Math.min(2 + state.day, 6);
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
    if (w.fedT > 0) w.fedT -= dt;
    /* Wolves shy away from a lit campfire's heart — frenzied ones less
       so, and the Alpha barely at all. */
    var fire = EW.nearestFire(state.world, w.x, w.y, w.alpha ? 70 : (w.frenzy ? 66 : 120));
    var fleeing = !!fire;
    /* The food chain: a hungry pack wolf hunts deer and rabbits when
       the player is not the closer meal. The Alpha only ever hunts you. */
    var prey = null, preyD = 1e9;
    if (!fleeing && !w.alpha && w.fedT <= 0) {
      for (var ai = 0; ai < state.animals.length; ai++) {
        var an = state.animals[ai];
        if (an.dead) continue;
        var ad = EW.dist(w.x, w.y, an.x, an.y);
        if (ad < preyD) { preyD = ad; prey = an; }
      }
      if (prey && !(preyD < 330 && (d > 175 || preyD < d))) prey = null;
    }
    /* A fed wolf wants no trouble: it drifts, and gives you a wide berth. */
    var fedIdle = !fleeing && !prey && w.fedT > 0;
    var tx, ty;
    if (fleeing) { tx = w.x * 2 - fire.x; ty = w.y * 2 - fire.y; }
    else if (prey) { tx = prey.x; ty = prey.y; }
    else if (fedIdle && d < 160) { tx = w.x * 2 - p.x; ty = w.y * 2 - p.y; }
    else if (fedIdle) {
      if (w.wanderT === undefined || w.wanderT <= 0) {
        w.wanderT = EW.randRange(Math.random, 2, 5);
        w.wx = EW.clamp(w.x + EW.randRange(Math.random, -130, 130), 40, EW.WORLD_W - 40);
        w.wy = EW.clamp(w.y + EW.randRange(Math.random, -130, 130), 40, EW.WORLD_H - 40);
      }
      w.wanderT -= dt;
      tx = w.wx; ty = w.wy;
    } else { tx = p.x; ty = p.y; }
    var ang = Math.atan2(ty - w.y, tx - w.x);
    var sp = w.speed * (fleeing ? 1.15 : 1) * (w.frenzy ? 1.18 : 1);
    if (prey) sp *= 1.32; /* the hunting sprint — prey tires, wolves don't */
    if (fedIdle) sp *= 0.35;
    if (fleeing || (prey ? preyD > prey.r + 2 : d > 30)) {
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
        /* Deep water stops a wolf — it slides along the bank instead. */
        if (!EW.inWater(state.world, nx, ny)) { w.x = nx; w.y = ny; }
        else if (!EW.inWater(state.world, nx, w.y)) { w.x = nx; }
        else if (!EW.inWater(state.world, w.x, ny)) { w.y = ny; }
        w.walkPhase += dt * 9;
      }
    }
    w.facing = Math.cos(ang) >= 0 ? 1 : -1;
    if (w.biteCd > 0) w.biteCd -= dt;
    if (w.hitFlash > 0) w.hitFlash -= dt;
    /* Bite the prey it ran down: the meat drops where the animal fell
       (yours to scavenge), and the wolf eats its fill before hunting on. */
    if (prey && preyD < w.r + prey.r + 8 && w.biteCd <= 0) {
      w.biteCd = 0.9;
      prey.hp -= 9;
      prey.hitFlash = 0.16;
      EW.spawnParticles(state, prey.x, prey.y - 4, { count: 7, color: "blood", speedMin: 30, speedMax: 90, life: 0.5 });
      if (prey.hp <= 0 && !prey.dead) {
        prey.dead = true;
        var preyMeat = EW.ANIMAL_DEFS[prey.kind].meat;
        for (var mi = 0; mi < preyMeat; mi++) EW.dropPickup(state, prey.x, prey.y, "rawmeat");
        w.fedT = 30;
        EW.spawnParticles(state, prey.x, prey.y, { count: 12, color: "chip", speedMin: 24, speedMax: 70, life: 0.6 });
      }
    }
    /* Bite the player — a fed wolf, digesting, does not bother. The
       Alpha's jaws are slower to reset: a real window to answer back. */
    if (!fleeing && d < w.r + 19 && w.biteCd <= 0 && !state.dead && w.fedT <= 0) {
      w.biteCd = w.alpha ? 1.3 : 0.95;
      state.damagePlayer(w.alpha ? 10 : (w.frenzy ? 10 : 8),
        w.alpha ? EW.t("dmg.alpha") : (w.frenzy ? EW.t("dmg.frenzy") : EW.t("dmg.wolf")));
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
    hitFlash: 0, stun: 0, panic: 0, dead: false,
    scale: 1, growT: 0, /* youngsters are born small and grow */
    fleeT: 0 /* a long chase tires prey — that is how wolves catch them */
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

/* ---- the living world: breeding herds, spreading thickets ----
   Ticked once a second from the main loop, never per frame. Wolves do
   their hunting in updateWolves; here the prey answer back in numbers,
   and laden bushes and flower drifts creep outward, day by day. */
EW.ANIMAL_CAPS = { deer: 12, rabbit: 16 };
EW.BUSH_CAP = 190;
EW.FLOWER_CAP = 84;

EW.ecoTick = function (state) {
  var world = state.world, p = state.player;
  var counts = { deer: 0, rabbit: 0 }, i;
  for (i = 0; i < state.animals.length; i++) if (!state.animals[i].dead) counts[state.animals[i].kind]++;
  /* Breeding: two adults and a quiet corner make a third, born small. */
  for (var kind in EW.ANIMAL_CAPS) {
    if (counts[kind] < 2 || counts[kind] >= EW.ANIMAL_CAPS[kind]) continue;
    if (Math.random() > 0.16) continue;
    var adults = state.animals.filter(function (an) { return an.kind === kind && !an.dead; });
    var parent = adults[Math.floor(Math.random() * adults.length)];
    var bx = parent.x + EW.randRange(Math.random, -60, 60);
    var by = parent.y + EW.randRange(Math.random, -60, 60);
    if (bx < 50 || by < 50 || bx > EW.WORLD_W - 50 || by > EW.WORLD_H - 50) continue;
    if (EW.waterDepth(world, bx, by) > 0 || EW.pondRadius(world, bx, by) < 1.1) continue;
    if (EW.dist(bx, by, p.x, p.y) < 250) continue;
    var calf = EW.createAnimal(kind, bx, by);
    calf.scale = 0.55; calf.growT = 50;
    state.animals.push(calf);
    counts[kind]++;
  }
  /* Plant spread: a laden bush seeds the ground around it. */
  function clearSpot(x, y, gap) {
    if (x < 70 || y < 70 || x > EW.WORLD_W - 70 || y > EW.WORLD_H - 70) return false;
    if (EW.waterDepth(world, x, y) > 0 || EW.desertFactor(x, y) > 0.4) return false;
    if (EW.dist(x, y, world.spawn.x, world.spawn.y) < 130) return false;
    for (var j = 0; j < world.resources.length; j++) {
      if (EW.dist(x, y, world.resources[j].x, world.resources[j].y) < gap) return false;
    }
    return true;
  }
  var bushes = 0;
  for (i = 0; i < world.resources.length; i++) if (world.resources[i].kind === "bush") bushes++;
  if (bushes < EW.BUSH_CAP) {
    for (i = 0; i < world.resources.length; i++) {
      var r = world.resources[i];
      if (r.kind !== "bush" || r.hp <= 0 || Math.random() > 0.0035) continue;
      var sa = Math.random() * Math.PI * 2, sd = EW.randRange(Math.random, 80, 150);
      var sx = r.x + Math.cos(sa) * sd, sy = r.y + Math.sin(sa) * sd;
      if (!clearSpot(sx, sy, 46)) continue;
      world.resources.push({
        kind: "bush", x: sx, y: sy, r: 20, hp: EW.RESOURCE_DEFS.bush.hp,
        maxHp: EW.RESOURCE_DEFS.bush.hp, regrow: 0,
        sway: Math.random() * Math.PI * 2, scale: EW.randRange(Math.random, 0.85, 1.2)
      });
      if (++bushes >= EW.BUSH_CAP) break;
    }
  }
  if (world.flowerPatches.length < EW.FLOWER_CAP) {
    for (i = 0; i < world.flowerPatches.length; i++) {
      var f = world.flowerPatches[i];
      if (f.picked || Math.random() > 0.005) continue;
      var fa2 = Math.random() * Math.PI * 2, fd2 = EW.randRange(Math.random, 70, 130);
      var fx = f.x + Math.cos(fa2) * fd2, fy = f.y + Math.sin(fa2) * fd2;
      if (!clearSpot(fx, fy, 46)) continue;
      var clash = false;
      for (var fj = 0; fj < world.flowerPatches.length; fj++) {
        if (EW.dist(fx, fy, world.flowerPatches[fj].x, world.flowerPatches[fj].y) < 40) { clash = true; break; }
      }
      if (clash) continue;
      world.flowerPatches.push({ x: fx, y: fy, r: 18, picked: false, regrow: 0, c: Math.random(), sway: Math.random() * Math.PI * 2 });
      if (world.flowerPatches.length >= EW.FLOWER_CAP) break;
    }
  }
};

EW.updateAnimals = function (state, dt) {
  var p = state.player;
  for (var i = state.animals.length - 1; i >= 0; i--) {
    var a = state.animals[i];
    if (a.dead) { state.animals.splice(i, 1); continue; }
    if (a.hitFlash > 0) a.hitFlash -= dt;
    if (a.growT > 0) { a.growT -= dt; a.scale = 0.55 + 0.45 * EW.clamp(1 - a.growT / 50, 0, 1); }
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
    /* A chase that drags on tires the prey out — wolves count on it. */
    if (threat) a.fleeT = Math.min(6, a.fleeT + dt);
    else a.fleeT = Math.max(0, a.fleeT - dt * 1.5);
    var tire = a.fleeT > 3.5 ? 0.8 : 1;
    var vx = 0, vy = 0;
    if (a.stun > 0) {
      a.stun -= dt;
    } else if (threat) {
      var fa = Math.atan2(a.y - threat.y, a.x - threat.x);
      vx = Math.cos(fa) * def.flee * tire; vy = Math.sin(fa) * def.flee * tire;
      a.panic = 0.6;
    } else if (a.panic > 0) {
      a.panic -= dt;
      vx = Math.cos(a.lastFlee || 0) * def.flee * 0.7 * tire;
      vy = Math.sin(a.lastFlee || 0) * def.flee * 0.7 * tire;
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
        state.damagePlayer(5, EW.t("dmg.shadow"));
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
