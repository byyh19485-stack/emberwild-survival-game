"use strict";
/* Emberwild — world generation: terrain dressing, gatherable resources,
   the pond, and placed campfires. The layout uses a fixed seed so every
   player meets the same wilds. */
window.EW = window.EW || {};

EW.WORLD_W = 2600;
EW.WORLD_H = 2600;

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
    pond: { x: 1980, y: 560, rx: 300, ry: 170 },
    patches: [],       // ground colour patches
    grass: [],         // decorative tufts
    flowers: [],       // decorative flower dots
    flowerPatches: [], // pickable flower clusters {x,y,r,picked,regrow,c,sway}
    stars: [],         // night sky sparkles (screen space, fixed)
    spawn: { x: 1300, y: 1300 }
  };

  var i, x, y;

  /* Soft ground patches for texture. */
  for (i = 0; i < 260; i++) {
    world.patches.push({
      x: rng() * EW.WORLD_W, y: rng() * EW.WORLD_H,
      r: EW.randRange(rng, 40, 150),
      tone: rng()
    });
  }
  /* Grass tufts and tiny flowers. */
  for (i = 0; i < 900; i++) {
    world.grass.push({ x: rng() * EW.WORLD_W, y: rng() * EW.WORLD_H, s: EW.randRange(rng, 0.7, 1.4), lean: EW.randRange(rng, -0.3, 0.3) });
  }
  for (i = 0; i < 130; i++) {
    world.flowers.push({ x: rng() * EW.WORLD_W, y: rng() * EW.WORLD_H, c: rng() });
  }
  /* Stars are screen-space; precomputed once. */
  for (i = 0; i < 130; i++) {
    world.stars.push({ x: rng(), y: rng() * 0.85, r: EW.randRange(rng, 0.6, 1.9), tw: rng() * Math.PI * 2 });
  }

  function farFromSpawn(x, y, d) { return EW.dist(x, y, world.spawn.x, world.spawn.y) > d; }
  function inPond(x, y, pad) {
    var dx = (x - world.pond.x) / (world.pond.rx + pad), dy = (y - world.pond.y) / (world.pond.ry + pad);
    return dx * dx + dy * dy < 1;
  }
  function place(kind, count, radius) {
    var placed = 0, guard = 0;
    while (placed < count && guard < count * 60) {
      guard++;
      x = EW.randRange(rng, 70, EW.WORLD_W - 70);
      y = EW.randRange(rng, 70, EW.WORLD_H - 70);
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

  place("tree", 110, 26);
  place("rock", 64, 24);
  place("bush", 46, 20);

  /* Pickable flower patches: a held breath of colour in the wilds.
     Picking one steadies the mind; the patch blooms again the next day. */
  var fpPlaced = 0, fpGuard = 0;
  while (fpPlaced < 24 && fpGuard < 24 * 60) {
    fpGuard++;
    x = EW.randRange(rng, 80, EW.WORLD_W - 80);
    y = EW.randRange(rng, 80, EW.WORLD_H - 80);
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

/* Is the point standing in the pond? (blocks movement, looks nice) */
EW.inWater = function (world, x, y) {
  var dx = (x - world.pond.x) / world.pond.rx, dy = (y - world.pond.y) / world.pond.ry;
  return dx * dx + dy * dy < 0.92;
};

/* Normalised pond radius: <1 inside the ellipse, ~1 at the shoreline.
   Fishing happens from the bank, where this is a little over 1. */
EW.pondRadius = function (world, x, y) {
  var dx = (x - world.pond.x) / world.pond.rx, dy = (y - world.pond.y) / world.pond.ry;
  return Math.sqrt(dx * dx + dy * dy);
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
