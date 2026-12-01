"use strict";
/* Emberwild — world generation: terrain dressing, gatherable resources,
   the pond, and placed campfires. The layout uses a fixed seed so every
   player meets the same wilds. */
window.EW = window.EW || {};

EW.WORLD_W = 5600;
EW.WORLD_H = 5600;

/* Named regions of the wilds — placement, the minimap and the player's
   sense of "where am I" all read from these. The spawn meadow sits in
   the middle; the forest crowds the north-west, the rocky highland the
   south-east, and a berry belt runs across the waist of the world. */
EW.ZONES = {
  forest:   { x: 150,  y: 150,  w: 2300, h: 2100, label: "Pinewood" },
  highland: { x: 3350, y: 3350, w: 2100, h: 2100, label: "The Highland" },
  berry:    { x: 150,  y: 2450, w: 5300, h: 800,  label: "Berry Belt" },
  meadow:   { x: 2100, y: 2100, w: 1400, h: 1400, label: "Home Meadow" }
};

/* Resource kinds: yields and work needed per yield. */
EW.RESOURCE_DEFS = {
  tree: { hp: 3, yieldItem: "wood", label: "Pine tree" },
  rock: { hp: 3, yieldItem: "stone", label: "Boulder" },
  bush: { hp: 2, yieldItem: "berry", label: "Berry bush" }
};

EW.createWorld = function (seed) {
  var rng = EW.makeRng(seed);
  var world = {
    resources: [],     // {kind,x,y,r,hp,maxHp,regrow}
    fires: [],         // {x,y,fuel, flick}
    walls: [],         // {x,y,horiz,len,hp,maxHp,dead,shake} player-built
    ponds: [
      { x: 1450, y: 4350, rx: 330, ry: 185 },
      { x: 4350, y: 1250, rx: 310, ry: 175 }
    ],
    pond: null, /* alias of ponds[0], filled in below */
    patches: [],       // ground colour patches
    grass: [],         // decorative tufts
    flowers: [],       // decorative flower dots
    flowerPatches: [], // pickable flower clusters {x,y,r,picked,regrow,c,sway}
    stars: [],         // night sky sparkles (screen space, fixed)
    spawn: { x: 2800, y: 2800 }
  };
  world.pond = world.ponds[0];

  var i, x, y;

  /* Soft ground patches for texture. */
  for (i = 0; i < 700; i++) {
    world.patches.push({
      x: rng() * EW.WORLD_W, y: rng() * EW.WORLD_H,
      r: EW.randRange(rng, 40, 150),
      tone: rng()
    });
  }
  /* The highland wears its dirt on the surface: extra bare-earth patches. */
  for (i = 0; i < 150; i++) {
    world.patches.push({
      x: EW.randRange(rng, EW.ZONES.highland.x, EW.ZONES.highland.x + EW.ZONES.highland.w),
      y: EW.randRange(rng, EW.ZONES.highland.y, EW.ZONES.highland.y + EW.ZONES.highland.h),
      r: EW.randRange(rng, 50, 170),
      tone: EW.randRange(rng, 0.74, 1)
    });
  }
  /* Grass tufts and tiny flowers — thicker in the home meadow. */
  for (i = 0; i < 2400; i++) {
    world.grass.push({ x: rng() * EW.WORLD_W, y: rng() * EW.WORLD_H, s: EW.randRange(rng, 0.7, 1.4), lean: EW.randRange(rng, -0.3, 0.3) });
  }
  for (i = 0; i < 700; i++) {
    world.grass.push({
      x: EW.randRange(rng, EW.ZONES.meadow.x, EW.ZONES.meadow.x + EW.ZONES.meadow.w),
      y: EW.randRange(rng, EW.ZONES.meadow.y, EW.ZONES.meadow.y + EW.ZONES.meadow.h),
      s: EW.randRange(rng, 0.8, 1.5), lean: EW.randRange(rng, -0.3, 0.3)
    });
  }
  for (i = 0; i < 380; i++) {
    world.flowers.push({ x: rng() * EW.WORLD_W, y: rng() * EW.WORLD_H, c: rng() });
  }
  /* Stars are screen-space; precomputed once. */
  for (i = 0; i < 130; i++) {
    world.stars.push({ x: rng(), y: rng() * 0.85, r: EW.randRange(rng, 0.6, 1.9), tw: rng() * Math.PI * 2 });
  }

  function farFromSpawn(x, y, d) { return EW.dist(x, y, world.spawn.x, world.spawn.y) > d; }
  function inPond(x, y, pad) {
    for (var pi = 0; pi < world.ponds.length; pi++) {
      var pd = world.ponds[pi];
      var dx = (x - pd.x) / (pd.rx + pad), dy = (y - pd.y) / (pd.ry + pad);
      if (dx * dx + dy * dy < 1) return true;
    }
    return false;
  }
  function inRect(x, y, r) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
  function sampleRect(r) {
    return {
      x: EW.randRange(rng, r.x + 60, r.x + r.w - 60),
      y: EW.randRange(rng, r.y + 60, r.y + r.h - 60)
    };
  }
  function sampleUniform() {
    return { x: EW.randRange(rng, 70, EW.WORLD_W - 70), y: EW.randRange(rng, 70, EW.WORLD_H - 70) };
  }
  /* Zone-biased samplers: each resource kind has a homeland it prefers,
     but strays wander the whole map so no corner feels empty. */
  function treeSpot() {
    if (rng() < 0.55) return sampleRect(EW.ZONES.forest);
    var p = sampleUniform();
    if (inRect(p.x, p.y, EW.ZONES.highland) && rng() < 0.6) p = sampleUniform();
    return p;
  }
  function rockSpot() {
    if (rng() < 0.55) return sampleRect(EW.ZONES.highland);
    var p = sampleUniform();
    if (inRect(p.x, p.y, EW.ZONES.forest) && rng() < 0.4) p = sampleUniform();
    return p;
  }
  function bushSpot() {
    if (rng() < 0.5) return sampleRect(EW.ZONES.berry);
    return sampleUniform();
  }
  function place(kind, count, radius, sampler) {
    var placed = 0, guard = 0;
    while (placed < count && guard < count * 60) {
      guard++;
      var cand = sampler ? sampler() : sampleUniform();
      x = cand.x; y = cand.y;
      if (!farFromSpawn(x, y, 130)) continue;
      if (inPond(x, y, 26)) continue;
      var ok = true;
      for (var j = 0; j < world.resources.length; j++) {
        if (EW.dist(x, y, world.resources[j].x, world.resources[j].y) < 64) { ok = false; break; }
      }
      if (!ok) continue;
      world.resources.push({
        kind: kind, x: x, y: y, r: radius,
        hp: EW.RESOURCE_DEFS[kind].hp, maxHp: EW.RESOURCE_DEFS[kind].hp,
        regrow: 0, sway: rng() * Math.PI * 2, scale: EW.randRange(rng, 0.85, 1.2)
      });
      placed++;
    }
  }

  place("tree", 300, 26, treeSpot);
  place("rock", 170, 24, rockSpot);
  place("bush", 130, 20, bushSpot);

  /* Pickable flower patches: a held breath of colour in the wilds.
     Picking one steadies the mind; the patch blooms again the next day. */
  var fpPlaced = 0, fpGuard = 0;
  while (fpPlaced < 56 && fpGuard < 56 * 60) {
    fpGuard++;
    var fpCand = rng() < 0.5 ? sampleRect(EW.ZONES.meadow) : sampleUniform();
    x = fpCand.x; y = fpCand.y;
    if (!farFromSpawn(x, y, 110)) continue;
    if (inPond(x, y, 34)) continue;
    var fpOk = true;
    for (var fj = 0; fj < world.resources.length; fj++) {
      if (EW.dist(x, y, world.resources[fj].x, world.resources[fj].y) < 46) { fpOk = false; break; }
    }
    if (!fpOk) continue;
    world.flowerPatches.push({
      x: x, y: y, r: 18, picked: false, regrow: 0,
      c: rng(), sway: rng() * Math.PI * 2
    });
    fpPlaced++;
  }

  return world;
};

/* Find the closest gatherable resource to a point within `range`. */
EW.nearestResource = function (world, x, y, range) {
  var best = null, bestD = range;
  for (var i = 0; i < world.resources.length; i++) {
    var r = world.resources[i];
    if (r.hp <= 0) continue;
    var d = EW.dist(x, y, r.x, r.y) - r.r;
    if (d < bestD) { bestD = d; best = r; }
  }
  return best;
};

/* Find the closest unpicked flower patch to a point within `range`. */
EW.nearestFlower = function (world, x, y, range) {
  var best = null, bestD = range;
  for (var i = 0; i < world.flowerPatches.length; i++) {
    var f = world.flowerPatches[i];
    if (f.picked) continue;
    var d = EW.dist(x, y, f.x, f.y) - f.r;
    if (d < bestD) { bestD = d; best = f; }
  }
  return best;
};

/* Find a campfire close enough to warm / feed. */
EW.nearestFire = function (world, x, y, range) {
  var best = null, bestD = range;
  for (var i = 0; i < world.fires.length; i++) {
    var f = world.fires[i];
    if (f.fuel <= 0) continue;
    var d = EW.dist(x, y, f.x, f.y);
    if (d < bestD) { bestD = d; best = f; }
  }
  return best;
};

/* Is the point standing in any pond? (blocks movement, looks nice) */
EW.inWater = function (world, x, y) {
  for (var i = 0; i < world.ponds.length; i++) {
    var pd = world.ponds[i];
    var dx = (x - pd.x) / pd.rx, dy = (y - pd.y) / pd.ry;
    if (dx * dx + dy * dy < 0.92) return true;
  }
  return false;
};

/* The pond whose shoreline is closest to the point, with its normalised
   radius there: <1 inside the ellipse, ~1 at the shoreline. Fishing
   happens from the bank, where this is a little over 1. */
EW.nearestPond = function (world, x, y) {
  var best = null, bestR = Infinity;
  for (var i = 0; i < world.ponds.length; i++) {
    var pd = world.ponds[i];
    var dx = (x - pd.x) / pd.rx, dy = (y - pd.y) / pd.ry;
    var r = Math.sqrt(dx * dx + dy * dy);
    if (r < bestR) { bestR = r; best = pd; }
  }
  return { pond: best, radius: bestR };
};

/* Normalised radius of the nearest pond (see nearestPond). */
EW.pondRadius = function (world, x, y) {
  return EW.nearestPond(world, x, y).radius;
};

/* The two endpoints of a wall segment. */
EW.wallEnds = function (w) {
  var h = w.len / 2;
  return w.horiz
    ? { ax: w.x - h, ay: w.y, bx: w.x + h, by: w.y }
    : { ax: w.x, ay: w.y - h, bx: w.x, by: w.y + h };
};

/* Return the wall whose segment comes within `pad` of the point, if any.
   Used to block the player and to stop (and be chewed by) wolves. */
EW.wallBlock = function (world, x, y, pad) {
  for (var i = 0; i < world.walls.length; i++) {
    var w = world.walls[i];
    if (w.dead) continue;
    var e = EW.wallEnds(w);
    if (EW.segDist(x, y, e.ax, e.ay, e.bx, e.by) < pad) return w;
  }
  return null;
};
