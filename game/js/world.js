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
  meadow:   { x: 2100, y: 2100, w: 1400, h: 1400, label: "Home Meadow" },
  desert:   { x: 250,  y: 3500, w: 2300, h: 1950, label: "The Ember Sands" }
};

/* Resource kinds: yields and work needed per yield. */
EW.RESOURCE_DEFS = {
  tree: { hp: 3, yieldItem: "wood", label: "Pine tree" },
  rock: { hp: 3, yieldItem: "stone", label: "Boulder" },
  bush: { hp: 2, yieldItem: "berry", label: "Berry bush" },
  cactus: { hp: 2, yieldItem: "cactus", label: "Cactus" }
};

/* Deterministic value noise (pure function of position, so world gen,
   gameplay and rendering all agree): a jittered lattice, bilinearly
   smoothed. Used to roughen every border that used to be a ruler line. */
function latticeHash(ix, iy) {
  var h = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
EW.edgeNoise = function (x, y, scale) {
  var gx = x / scale, gy = y / scale;
  var ix = Math.floor(gx), iy = Math.floor(gy);
  var fx = gx - ix, fy = gy - iy;
  var sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  var a = latticeHash(ix, iy), b = latticeHash(ix + 1, iy);
  var c = latticeHash(ix, iy + 1), d = latticeHash(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
};

/* How deep the sand's grip is at a point: 1 inside the Ember Sands,
   feathering to 0 over ~170px beyond the zone's edge. The edge itself
   wanders ±110px on noise, so sand fingers into the grass and grass
   bites back — no smooth survey line anywhere. */
EW.desertFactor = function (x, y) {
  var z = EW.ZONES.desert;
  var dx = Math.max(z.x - x, 0, x - (z.x + z.w));
  var dy = Math.max(z.y - y, 0, y - (z.y + z.h));
  var d = Math.sqrt(dx * dx + dy * dy);
  if (d === 0) { /* inside: signed depth to the nearest edge */
    d = -Math.min(x - z.x, z.x + z.w - x, y - z.y, z.y + z.h - y);
  }
  d += (EW.edgeNoise(x, y, 340) - 0.5) * 220;
  return d <= 0 ? 1 : EW.clamp(1 - d / 170, 0, 1);
};

/* Distance from a point to the river's centreline, with the river's
   half-width where the point comes closest. The river is a polyline,
   so this is exact enough for collision, fishing and the minimap. */
EW.riverDist = function (world, x, y) {
  var pts = world.river.pts, best = Infinity, bestHw = 60;
  for (var i = 0; i < pts.length - 1; i++) {
    var a = pts[i], b = pts[i + 1];
    var dx = b.x - a.x, dy = b.y - a.y;
    var len2 = dx * dx + dy * dy || 1;
    var t = EW.clamp(((x - a.x) * dx + (y - a.y) * dy) / len2, 0, 1);
    var d = EW.dist(x, y, a.x + dx * t, a.y + dy * t);
    if (d < best) { best = d; bestHw = a.hw + (b.hw - a.hw) * t; }
  }
  return { d: best, halfW: bestHw };
};

/* Water depth at a point: 0 dry land, 1 wadeable shallows (the river
   inside its banks but off the deep channel), 2 deep water that blocks
   everything that walks. Ponds are all deep, as they have always been. */
EW.waterDepth = function (world, x, y) {
  for (var i = 0; i < world.ponds.length; i++) {
    var pd = world.ponds[i];
    var dx = (x - pd.x) / pd.rx, dy = (y - pd.y) / pd.ry;
    if (dx * dx + dy * dy < 0.92) return 2;
  }
  var rd = EW.riverDist(world, x, y);
  if (rd.d < rd.halfW * 0.7) return 2;
  if (rd.d < rd.halfW) return 1;
  return 0;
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
    river: { pts: [] }, // the river: centreline points {x,y,hw} north→south
    patches: [],       // ground colour patches
    sandPatches: [],   // dune blotches inside the desert
    desertDeco: [],    // bones and dead trees in the sands {x,y,kind,seed}
    grass: [],         // decorative tufts
    flowers: [],       // decorative flower dots
    flowerPatches: [], // pickable flower clusters {x,y,r,picked,regrow,c,sway}
    stars: [],         // night sky sparkles (screen space, fixed)
    spawn: { x: 2800, y: 2800 }
  };
  world.pond = world.ponds[0];

  /* The river: a meandering centreline down the eastern wilds, born by
     the north-east pond and wandering south through the highland. Its
     width breathes on a long wavelength — broad, deep reaches that no
     one wades, pinching now and then to a narrower (still deep) gut. */
  for (var ry = -140; ry <= EW.WORLD_H + 140; ry += 140) {
    world.river.pts.push({
      x: 4300 + Math.sin(ry * 0.0011 + 0.7) * 420 + Math.sin(ry * 0.0027) * 130 + Math.sin(ry * 0.006) * 36 + Math.sin(ry * 0.011 + 2.1) * 16,
      y: ry,
      hw: 62 + 26 * Math.sin(ry * 0.00045 + 1.3) + 10 * Math.sin(ry * 0.0021 + 0.5)
    });
  }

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
  /* A green fringe around the desert pond — the oasis. */
  for (i = 0; i < 150; i++) {
    var oa = rng() * Math.PI * 2, orad = EW.randRange(rng, 1.08, 1.5);
    world.grass.push({
      x: world.ponds[0].x + Math.cos(oa) * world.ponds[0].rx * orad,
      y: world.ponds[0].y + Math.sin(oa) * world.ponds[0].ry * orad,
      s: EW.randRange(rng, 0.8, 1.5), lean: EW.randRange(rng, -0.3, 0.3)
    });
  }
  /* Tufts and dots that would land in water or deep sand are flagged
     once here so the renderer can skip them without thinking. */
  function decorHide(x, y) {
    if (EW.waterDepth(world, x, y) > 0) return true;
    return EW.desertFactor(x, y) > 0.5 && EW.pondRadius(world, x, y) > 1.45;
  }
  for (i = 0; i < world.grass.length; i++) world.grass[i].hide = decorHide(world.grass[i].x, world.grass[i].y);
  for (i = 0; i < world.flowers.length; i++) world.flowers[i].hide = decorHide(world.flowers[i].x, world.flowers[i].y);
  /* Dune blotches: the desert's own ground texture. */
  for (i = 0; i < 240; i++) {
    world.sandPatches.push({
      x: EW.randRange(rng, EW.ZONES.desert.x + 30, EW.ZONES.desert.x + EW.ZONES.desert.w - 30),
      y: EW.randRange(rng, EW.ZONES.desert.y + 30, EW.ZONES.desert.y + EW.ZONES.desert.h - 30),
      r: EW.randRange(rng, 40, 160),
      tone: rng()
    });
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
      if (EW.waterDepth(world, x, y) > 0) continue;
      var dfac = EW.desertFactor(x, y);
      if ((kind === "tree" || kind === "bush") && dfac > 0.4) continue;
      if (kind === "cactus" && dfac < 0.6) continue;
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

  function cactusSpot() {
    return {
      x: EW.randRange(rng, EW.ZONES.desert.x + 90, EW.ZONES.desert.x + EW.ZONES.desert.w - 90),
      y: EW.randRange(rng, EW.ZONES.desert.y + 90, EW.ZONES.desert.y + EW.ZONES.desert.h - 90)
    };
  }

  place("tree", 300, 26, treeSpot);
  place("rock", 170, 24, rockSpot);
  place("bush", 130, 20, bushSpot);
  place("cactus", 46, 14, cactusSpot);

  /* A few pines crowd the oasis shore — green reads as life out there. */
  var otPlaced = 0, otGuard = 0;
  while (otPlaced < 6 && otGuard < 400) {
    otGuard++;
    var oAng = rng() * Math.PI * 2, oRad = EW.randRange(rng, 1.3, 1.75);
    var ox = world.ponds[0].x + Math.cos(oAng) * world.ponds[0].rx * oRad;
    var oy = world.ponds[0].y + Math.sin(oAng) * world.ponds[0].ry * oRad;
    if (EW.waterDepth(world, ox, oy) > 0) continue;
    var oOk = true;
    for (var oj = 0; oj < world.resources.length; oj++) {
      if (EW.dist(ox, oy, world.resources[oj].x, world.resources[oj].y) < 64) { oOk = false; break; }
    }
    if (!oOk) continue;
    world.resources.push({
      kind: "tree", x: ox, y: oy, r: 26, hp: 3, maxHp: 3, regrow: 0,
      sway: rng() * Math.PI * 2, scale: EW.randRange(rng, 0.9, 1.25)
    });
    otPlaced++;
  }

  /* What the sands keep: bleached bones and trees that lost. */
  var decoKinds = ["bones", "deadtree"];
  var dcPlaced = 0, dcGuard = 0;
  while (dcPlaced < 26 && dcGuard < 26 * 60) {
    dcGuard++;
    var dcx = EW.randRange(rng, EW.ZONES.desert.x + 70, EW.ZONES.desert.x + EW.ZONES.desert.w - 70);
    var dcy = EW.randRange(rng, EW.ZONES.desert.y + 70, EW.ZONES.desert.y + EW.ZONES.desert.h - 70);
    if (EW.waterDepth(world, dcx, dcy) > 0) continue;
    if (EW.pondRadius(world, dcx, dcy) < 1.25) continue;
    var dcOk = true;
    for (var dj = 0; dj < world.resources.length; dj++) {
      if (EW.dist(dcx, dcy, world.resources[dj].x, world.resources[dj].y) < 52) { dcOk = false; break; }
    }
    if (!dcOk) continue;
    world.desertDeco.push({ x: dcx, y: dcy, kind: decoKinds[dcPlaced % 2], seed: rng() * 10 });
    dcPlaced++;
  }

  /* Pickable flower patches: a held breath of colour in the wilds.
     Picking one steadies the mind; the patch blooms again the next day. */
  var fpPlaced = 0, fpGuard = 0;
  while (fpPlaced < 56 && fpGuard < 56 * 60) {
    fpGuard++;
    var fpCand = rng() < 0.5 ? sampleRect(EW.ZONES.meadow) : sampleUniform();
    x = fpCand.x; y = fpCand.y;
    if (!farFromSpawn(x, y, 110)) continue;
    if (inPond(x, y, 34)) continue;
    if (EW.waterDepth(world, x, y) > 0) continue;
    if (EW.desertFactor(x, y) > 0.4) continue;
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

  /* ---- the world's rim: a ragged treeline, not a ruler edge ----
     A jittered double ring of pine silhouettes and boulders stands
     just inside the boundary, and the ground beyond falls to dark
     forest — the wilds end like a place, not like a canvas. Positions
     jitter on the same edge noise that roughens the desert, and the
     ring leaves the river's crossings open. */
  world.edgeDeco = [];
  (function buildRim() {
    var per = 2 * (EW.WORLD_W + EW.WORLD_H);
    for (var sPos = 20; sPos < per - 20; sPos += EW.randRange(rng, 55, 105)) {
      var along, ex, ey;
      if (sPos < EW.WORLD_W) { along = sPos; ex = along; ey = 0; }
      else if (sPos < EW.WORLD_W + EW.WORLD_H) { along = sPos - EW.WORLD_W; ex = EW.WORLD_W; ey = along; }
      else if (sPos < 2 * EW.WORLD_W + EW.WORLD_H) { along = sPos - EW.WORLD_W - EW.WORLD_H; ex = EW.WORLD_W - along; ey = EW.WORLD_H; }
      else { along = sPos - 2 * EW.WORLD_W - EW.WORLD_H; ex = 0; ey = EW.WORLD_H - along; }
      var inw = 26 + EW.edgeNoise(ex * 1.7 + 40, ey * 1.7 + 9, 300) * 120 + rng() * 30;
      if (ey === 0) ey = inw; else if (ey === EW.WORLD_H) ey = EW.WORLD_H - inw;
      if (ex === 0) ex = inw; else if (ex === EW.WORLD_W) ex = EW.WORLD_W - inw;
      ex = EW.clamp(ex, 14, EW.WORLD_W - 14); ey = EW.clamp(ey, 14, EW.WORLD_H - 14);
      if (EW.waterDepth(world, ex, ey) > 0) continue;
      world.edgeDeco.push({
        x: ex, y: ey, kind: rng() < 0.72 ? "pine" : "rock",
        s: EW.randRange(rng, 0.8, 1.5), seed: rng() * 10
      });
    }
  })();

  /* ---- biome seams: scatter that straddles the borders ----
     Dry tufts and pebbles spill out of the sands onto the grass, grass
     tufts nose into the sand, and loose stones trail off the highland
     onto the meadow — every two-colour border gets a mixed band. */
  world.mixDeco = [];
  (function buildSeams() {
    var placed = 0, guard = 0;
    while (placed < 340 && guard < 9000) {
      guard++;
      var mx = rng() * EW.WORLD_W, my = rng() * EW.WORLD_H;
      var df = EW.desertFactor(mx, my);
      var nearSand = df > 0.03 && df < 0.97;
      var hz = EW.ZONES.highland;
      var hdx = Math.max(hz.x - mx, 0, mx - (hz.x + hz.w));
      var hdy = Math.max(hz.y - my, 0, my - (hz.y + hz.h));
      var nearHigh = Math.sqrt(hdx * hdx + hdy * hdy) < 130 && EW.edgeNoise(mx, my, 260) > 0.35;
      if (!nearSand && !nearHigh) continue;
      if (EW.waterDepth(world, mx, my) > 0) continue;
      var kind = nearSand
        ? (df > 0.5 ? (rng() < 0.6 ? "drytuft" : "pebble") : (rng() < 0.55 ? "tuft" : "pebble"))
        : (rng() < 0.7 ? "pebble" : "tuft");
      world.mixDeco.push({ x: mx, y: my, kind: kind, s: EW.randRange(rng, 0.7, 1.3), seed: rng() * 10 });
      placed++;
    }
  })();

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

/* Is the point in deep water — a pond, or the river's channel?
   (blocks movement, looks nice) */
EW.inWater = function (world, x, y) {
  return EW.waterDepth(world, x, y) === 2;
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
