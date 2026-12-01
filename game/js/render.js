"use strict";
/* Emberwild — all canvas drawing: terrain, resources, creatures, the
   player, campfires, and the day/night lighting pass.
   v4 art pass: a muted, hand-painted palette (low-saturation, warm/cool
   contrast), irregular organic shapes instead of flat geometric ones,
   soft contact shadows, a pre-baked ground-grain texture, phase colour
   grading, drifting fog and pollen, and a film-grain + vignette finish.
   Every visual variation is hashed from world position, so the picture
   is stable frame to frame and no gameplay value is ever touched. */
window.EW = window.EW || {};

EW.VIEW_W = 1280;
EW.VIEW_H = 800;

/* ---- the v4 palette: desaturated, painterly, warm against cool ---- */
var PAL = {
  ground: "#5e6c3e",
  blotchDark: "rgba(43,54,28,0.20)",
  blotchLight: "rgba(148,154,98,0.16)",
  blotchDirt: "rgba(112,90,56,0.15)",
  edge: "rgba(24,30,18,0.85)",
  canopyEdge: "#22331c",
  canopyDark: "#2f4a28",
  canopyMid: "#3e5c31",
  canopyLight: "#5d7a3c",
  canopyHi: "#82954f",
  trunk: "#5a4230",
  trunkDark: "#41301f",
  trunkLight: "#7a5a3a",
  rock: "#6e7278",
  rockDark: "#4c5054",
  rockLight: "#969ca4",
  rockCrack: "#36393d",
  bush: "#42592f",
  bushLight: "#5a7340",
  berry: "#b04a41",
  berryDark: "#8c382f",
  waterDeep: "#3c5f66",
  waterLight: "#527d84",
  shore: "#8f8262",
  sand: "#c2a468",
  sandDark: "rgba(146,116,66,0.20)",
  sandLight: "rgba(232,210,156,0.18)",
  coat: "#37514f",
  coatLight: "#4a6a64",
  coatEdge: "#22312e",
  skin: "#dbb98f",
  skinShade: "#c2a075",
  pants: "#3c3a38",
  pack: "#8a5a30",
  packDark: "#6e4624",
  wolf: "#5b5e63",
  wolfDark: "#42454a",
  wolfLight: "#7a7f86",
  deer: "#977950",
  deerDark: "#775c39",
  deerLight: "#bb975f",
  deerBelly: "#cdb289",
  rabbit: "#8f9296",
  rabbitLight: "#aaadb2",
  fireStone: "#66686a",
  fireStoneDark: "#4a4c4e"
};

/* Deterministic 0..1 hash from a position — stable per-object variety. */
function hash2(x, y) {
  var h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

/* An irregular, hand-drawn-feeling closed blob: a circle whose radius is
   modulated per-vertex by the seed, smoothed through quadratic curves. */
function blobPath(ctx, cx, cy, r, seed, irr, squash) {
  var n = 9, pts = [], i;
  for (i = 0; i < n; i++) {
    var a = (i / n) * Math.PI * 2;
    var rr = r * (1 - irr + 2 * irr * hash2(seed * 13.7 + i * 7.31, seed * 3.17 + i * 5.93));
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * (squash || 1)]);
  }
  var mx = (pts[0][0] + pts[n - 1][0]) / 2, my = (pts[0][1] + pts[n - 1][1]) / 2;
  ctx.beginPath(); ctx.moveTo(mx, my);
  for (i = 0; i < n; i++) {
    var p = pts[i], q = pts[(i + 1) % n];
    ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  ctx.closePath();
}

/* Soft contact shadow; strength is set once per frame from the light. */
var shadowAlpha = 0.3;
function softShadow(ctx, x, y, rx, ry) {
  ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx);
  var g = ctx.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
  g.addColorStop(0, "rgba(22,26,13," + shadowAlpha.toFixed(3) + ")");
  g.addColorStop(1, "rgba(22,26,13,0)");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/* Pre-baked ground grain: thousands of tiny flecks in varied earth tones,
   tiled over the world so the grass never reads as one flat fill. */
var groundTile = null;
function getGroundTile() {
  if (groundTile) return groundTile;
  var c = document.createElement("canvas"); c.width = 256; c.height = 256;
  var g = c.getContext("2d");
  var rng = EW.makeRng(20261201);
  var i, x, y, r;
  for (i = 0; i < 5200; i++) {
    x = rng() * 256; y = rng() * 256; r = rng();
    g.fillStyle = r < 0.42 ? "rgba(30,38,20,0.15)" : (r < 0.78 ? "rgba(196,200,152,0.09)" : "rgba(122,100,62,0.11)");
    g.fillRect(x, y, 1 + rng() * 2, 1 + rng() * 2);
  }
  g.strokeStyle = "rgba(50,60,32,0.16)"; g.lineWidth = 1; g.lineCap = "round";
  for (i = 0; i < 340; i++) {
    x = rng() * 256; y = rng() * 256;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rng() - 0.5) * 5, y - 2 - rng() * 3); g.stroke();
  }
  g.fillStyle = "rgba(24,30,16,0.10)";
  for (i = 0; i < 260; i++) { g.beginPath(); g.arc(rng() * 256, rng() * 256, 1.6 + rng() * 2.6, 0, Math.PI * 2); g.fill(); }
  groundTile = c;
  return c;
}

/* Pre-baked sand grain: the desert's twin of the ground tile. */
var sandTile = null;
function getSandTile() {
  if (sandTile) return sandTile;
  var c = document.createElement("canvas"); c.width = 256; c.height = 256;
  var g = c.getContext("2d");
  var rng = EW.makeRng(20261207);
  var i, x, y, r;
  for (i = 0; i < 5200; i++) {
    x = rng() * 256; y = rng() * 256; r = rng();
    g.fillStyle = r < 0.45 ? "rgba(146,116,66,0.13)" : (r < 0.8 ? "rgba(240,222,170,0.10)" : "rgba(120,90,44,0.10)");
    g.fillRect(x, y, 1 + rng() * 2, 1 + rng() * 2);
  }
  g.strokeStyle = "rgba(150,120,70,0.12)"; g.lineWidth = 1; g.lineCap = "round";
  for (i = 0; i < 200; i++) {
    x = rng() * 256; y = rng() * 256;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 6, y - 2, x + 13, y); g.stroke();
  }
  sandTile = c;
  return c;
}

/* The desert's outline: a rounded rect, grown by `expand` on request —
   the feathered strokes ride the bigger outlines. */
/* The desert's outline: a rounded rect walked point by point, every
   point pushed in or out on the shared edge noise — the sand border
   fingers and bites like a real biome seam, never a survey line. */
function desertPath(ctx, expand) {
  var z = EW.ZONES.desert;
  var x = z.x - expand, y = z.y - expand, w = z.w + expand * 2, h = z.h + expand * 2;
  var r = Math.min(300 + expand, w / 2, h / 2);
  var cx = x + w / 2, cy = y + h / 2;
  var pts = [];
  function push(px, py) {
    var dx = px - cx, dy = py - cy, dl = Math.sqrt(dx * dx + dy * dy) || 1;
    var off = (EW.edgeNoise(px + expand * 3.1, py - expand * 1.7, 300) - 0.5) * 95;
    pts.push([px + dx / dl * off, py + dy / dl * off]);
  }
  var i, t;
  for (i = 0; i <= 10; i++) { t = i / 10; push(x + r + (w - 2 * r) * t, y); }
  for (i = 1; i <= 6; i++) { t = i / 6 * Math.PI / 2; push(x + w - r + Math.sin(t) * r, y + r - Math.cos(t) * r); }
  for (i = 1; i <= 10; i++) { t = i / 10; push(x + w, y + r + (h - 2 * r) * t); }
  for (i = 1; i <= 6; i++) { t = i / 6 * Math.PI / 2; push(x + w - r + Math.cos(t) * r, y + h - r + Math.sin(t) * r); }
  for (i = 1; i <= 10; i++) { t = i / 10; push(x + w - r - (w - 2 * r) * t, y + h); }
  for (i = 1; i <= 6; i++) { t = i / 6 * Math.PI / 2; push(x + r - Math.sin(t) * r, y + h - r + Math.cos(t) * r); }
  for (i = 1; i <= 10; i++) { t = i / 10; push(x, y + h - r - (h - 2 * r) * t); }
  for (i = 1; i <= 5; i++) { t = i / 6 * Math.PI / 2; push(x + r - Math.cos(t) * r, y + r - Math.sin(t) * r); }
  var n = pts.length;
  ctx.beginPath();
  ctx.moveTo((pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2);
  for (i = 0; i < n; i++) {
    var p = pts[i], q = pts[(i + 1) % n];
    ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  ctx.closePath();
}

/* Pre-baked film grain for the finishing pass. */
var grainTile = null;
function getGrainTile() {
  if (grainTile) return grainTile;
  var c = document.createElement("canvas"); c.width = 256; c.height = 256;
  var g = c.getContext("2d");
  var rng = EW.makeRng(777);
  for (var i = 0; i < 9000; i++) {
    var v = rng();
    g.fillStyle = v < 0.5 ? "rgba(0,0,0,0.5)" : "rgba(255,250,235,0.42)";
    g.fillRect(rng() * 256, rng() * 256, 1.3, 1.3);
  }
  grainTile = c;
  return c;
}

/* A reusable offscreen canvas for the darkness/light pass. */
var lightCanvas = null;
function getLightCanvas() {
  if (!lightCanvas) {
    lightCanvas = document.createElement("canvas");
    lightCanvas.width = EW.VIEW_W; lightCanvas.height = EW.VIEW_H;
  }
  return lightCanvas;
}

function drawTree(ctx, r, t) {
  var s = r.scale;
  var seed = r.x * 0.37 + r.y * 0.91;
  ctx.save(); ctx.translate(r.x, r.y);
  softShadow(ctx, 5, 9, 34 * s, 11 * s);
  if (r.hp <= 0) { /* stump: sawn top with rings, a root flare, moss side */
    ctx.fillStyle = PAL.trunkDark;
    blobPath(ctx, 0, 4, 13.5 * s, seed, 0.16, 0.55); ctx.fill();
    ctx.fillStyle = PAL.trunk;
    blobPath(ctx, 0, 2.5, 11.5 * s, seed + 2, 0.14, 0.5); ctx.fill();
    ctx.fillStyle = "#a8895c";
    ctx.beginPath(); ctx.ellipse(0, 0.5, 9.5 * s, 4.6 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(90,66,40,0.65)"; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.ellipse(0, 0.5, 6 * s, 2.8 * s, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 0.5, 3 * s, 1.4 * s, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "rgba(93,122,60,0.5)";
    ctx.beginPath(); ctx.ellipse(-7 * s, 3.5 * s, 4 * s, 2 * s, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore(); return;
  }
  var bend = (hash2(seed, 4.2) - 0.5) * 5 * s;
  var sway = Math.sin(t * 0.9 + r.sway) * 2.2;
  /* trunk: a slightly bent tapered column, dark on the left, lit right */
  ctx.fillStyle = PAL.trunkDark;
  ctx.beginPath();
  ctx.moveTo(-5.2 * s, 8 * s);
  ctx.quadraticCurveTo(-4.4 * s, -6 * s, bend - 2.6 * s, -18 * s);
  ctx.lineTo(bend + 2.6 * s, -18 * s);
  ctx.quadraticCurveTo(4.4 * s, -6 * s, 5.2 * s, 8 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PAL.trunkLight;
  ctx.beginPath();
  ctx.moveTo(0.5 * s, 7 * s);
  ctx.quadraticCurveTo(2.6 * s, -6 * s, bend + 2.4 * s, -17 * s);
  ctx.lineTo(bend + 0.4 * s, -17 * s);
  ctx.quadraticCurveTo(0.8 * s, -6 * s, -1.2 * s, 7 * s);
  ctx.closePath(); ctx.fill();
  /* root flares */
  ctx.fillStyle = PAL.trunkDark;
  ctx.beginPath();
  ctx.moveTo(-5 * s, 6 * s); ctx.lineTo(-10 * s, 10 * s); ctx.lineTo(-3 * s, 9.5 * s); ctx.closePath();
  ctx.moveTo(5 * s, 6 * s); ctx.lineTo(10 * s, 10 * s); ctx.lineTo(3 * s, 9.5 * s); ctx.closePath();
  ctx.fill();
  /* canopy: five irregular masses — edge pass, dark, mid, light, glints.
     Each tree's arrangement is hashed from its position: no two alike. */
  var blobs = [];
  var i, bx, by, br;
  for (i = 0; i < 5; i++) {
    bx = (hash2(seed + i * 3.1, 8.8) - 0.5) * 30 * s;
    by = (-34 - hash2(seed + i * 5.7, 2.3) * 22) * s;
    br = (17 + hash2(seed + i * 7.9, 5.1) * 13) * s;
    blobs.push([bx, by, br]);
  }
  var layers = [
    { col: PAL.canopyEdge, grow: 2.6, dx: 0, dy: 0.6 },
    { col: PAL.canopyDark, grow: 0, dx: 0, dy: 0 },
    { col: PAL.canopyMid, grow: -2.2, dx: -2.5, dy: -3.5 },
    { col: PAL.canopyLight, grow: -6.5, dx: -5, dy: -6.5 }
  ];
  for (var L = 0; L < layers.length; L++) {
    ctx.fillStyle = layers[L].col;
    for (i = 0; i < blobs.length; i++) {
      if (L === 3 && i > 2) continue; /* light only kisses the top masses */
      var wob = 1 + L * 0.45;
      blobPath(ctx,
        bend + sway * wob + blobs[i][0] + layers[L].dx * s,
        blobs[i][1] + layers[L].dy * s,
        Math.max(4, blobs[i][2] + layers[L].grow * s),
        seed + i * 11 + L * 101, 0.3, 0.92);
      ctx.fill();
    }
  }
  /* sunlit glints on the upper-left fringes */
  ctx.fillStyle = "rgba(150,168,96,0.5)";
  for (i = 0; i < 4; i++) {
    var gx = bend + sway * 1.9 + blobs[i % blobs.length][0] - blobs[i % blobs.length][2] * 0.42;
    var gy = blobs[i % blobs.length][1] - blobs[i % blobs.length][2] * 0.4;
    ctx.beginPath(); ctx.ellipse(gx, gy, 4.6 * s, 2.6 * s, -0.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawRock(ctx, r) {
  var s = r.scale;
  var seed = r.x * 0.53 + r.y * 0.29;
  ctx.save(); ctx.translate(r.x, r.y);
  softShadow(ctx, 5, 8, 30 * s, 10 * s);
  if (r.hp <= 0) { /* rubble: three chipped shards */
    var shards = [[-9, 4, 7], [7, 6, 5.5], [0, 0, 5]];
    for (var i = 0; i < 3; i++) {
      ctx.fillStyle = i === 1 ? PAL.rockLight : PAL.rock;
      blobPath(ctx, shards[i][0] * s, shards[i][1] * s, shards[i][2] * s, seed + i * 7, 0.34, 0.8); ctx.fill();
      ctx.strokeStyle = "rgba(40,42,46,0.5)"; ctx.lineWidth = 1.1; ctx.stroke();
    }
    ctx.restore(); return;
  }
  /* main mass: a low, faceted polygon, never the same silhouette twice */
  var n = 7, pts = [], i2, a, rr;
  for (i2 = 0; i2 < n; i2++) {
    a = (i2 / n) * Math.PI * 2;
    rr = (0.78 + hash2(seed + i2 * 3.3, 6.1) * 0.4);
    pts.push([Math.cos(a) * 24 * s * rr, Math.sin(a) * 15 * s * rr - 5 * s]);
  }
  ctx.fillStyle = PAL.rock;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (i2 = 1; i2 < n; i2++) ctx.lineTo(pts[i2][0], pts[i2][1]);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(38,40,44,0.65)"; ctx.lineWidth = 1.6; ctx.lineJoin = "round"; ctx.stroke();
  /* lit top facet */
  ctx.fillStyle = PAL.rockLight;
  ctx.beginPath();
  ctx.moveTo(-13 * s, -9 * s); ctx.lineTo(1 * s, -17 * s); ctx.lineTo(10 * s, -8 * s); ctx.lineTo(-3 * s, -2 * s); ctx.lineTo(-11 * s, -4 * s);
  ctx.closePath(); ctx.fill();
  /* shadowed lower-right facet */
  ctx.fillStyle = PAL.rockDark;
  ctx.beginPath();
  ctx.moveTo(10 * s, -8 * s); ctx.lineTo(19 * s, 2 * s); ctx.lineTo(6 * s, 7 * s); ctx.lineTo(-3 * s, -2 * s);
  ctx.closePath(); ctx.fill();
  /* cracks */
  ctx.strokeStyle = PAL.rockCrack; ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-3 * s, -2 * s); ctx.lineTo(-6 * s, 4 * s); ctx.lineTo(-4 * s, 8 * s);
  ctx.moveTo(1 * s, -16 * s); ctx.lineTo(-1 * s, -9 * s); ctx.lineTo(3 * s, -5 * s);
  ctx.stroke();
  /* a whisper of moss at the base */
  ctx.fillStyle = "rgba(93,122,60,0.45)";
  ctx.beginPath(); ctx.ellipse(-12 * s, 7 * s, 6 * s, 2.2 * s, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawBush(ctx, r, t) {
  var s = r.scale;
  var seed = r.x * 0.71 + r.y * 0.43;
  ctx.save(); ctx.translate(r.x, r.y);
  softShadow(ctx, 4, 7, 24 * s, 8 * s);
  var sway = Math.sin(t * 1.1 + r.sway) * 0.8;
  /* three overlapping masses: edge, body, lit crown */
  ctx.fillStyle = PAL.canopyEdge;
  blobPath(ctx, sway * 0.4, -6 * s, 19 * s, seed, 0.3, 0.78); ctx.fill();
  ctx.fillStyle = PAL.bush;
  blobPath(ctx, -8 * s + sway * 0.5, -5 * s, 13.5 * s, seed + 3, 0.3, 0.85); ctx.fill();
  blobPath(ctx, 9 * s + sway * 0.5, -6 * s, 14 * s, seed + 9, 0.3, 0.85); ctx.fill();
  blobPath(ctx, sway * 0.6, -13 * s, 13 * s, seed + 5, 0.3, 0.85); ctx.fill();
  ctx.fillStyle = PAL.bushLight;
  blobPath(ctx, -4 * s + sway * 0.7, -13 * s, 9 * s, seed + 14, 0.32, 0.85); ctx.fill();
  blobPath(ctx, 7 * s + sway * 0.7, -11 * s, 7 * s, seed + 21, 0.32, 0.85); ctx.fill();
  /* twiggy branch tips poking out of the crown, each bush its own */
  ctx.strokeStyle = "rgba(52,40,24,0.75)"; ctx.lineWidth = 1.5; ctx.lineCap = "round";
  ctx.beginPath();
  for (var tw = 0; tw < 4; tw++) {
    var txa = -12 + tw * 8 + (hash2(seed + tw * 3.1, 6.6) - 0.5) * 5;
    ctx.moveTo(txa * s + sway * 0.6, -12 * s);
    ctx.lineTo((txa + (hash2(seed + tw, 9.2) - 0.5) * 6) * s + sway * 0.8, -19 * s - hash2(seed + tw, 4.4) * 3 * s);
  }
  ctx.stroke();
  /* leaf sprigs riding the twig tips */
  ctx.fillStyle = PAL.bushLight;
  for (var tw2 = 0; tw2 < 4; tw2++) {
    var sxa = -12 + tw2 * 8 + (hash2(seed + tw2 * 3.1, 6.6) - 0.5) * 5 + (hash2(seed + tw2, 9.2) - 0.5) * 6;
    ctx.beginPath(); ctx.ellipse(sxa * s + sway * 0.8, -19.5 * s, 3.2 * s, 1.7 * s, hash2(seed + tw2, 2.2) * 1.6 - 0.8, 0, Math.PI * 2); ctx.fill();
  }
  if (r.hp > 0) {
    /* berries nestle in the leaves in loose clusters, jittered by the
       bush's own hash — never the same dotted plate twice */
    var berries = [[-12, -8], [6, -16], [13, -3], [-2, -5], [-8, -18], [2, -13], [10, -11], [-14, -13]];
    for (var i = 0; i < berries.length; i++) {
      var jx = (hash2(seed + i * 3.7, 5.5) - 0.5) * 5, jy = (hash2(seed + i * 6.3, 8.8) - 0.5) * 4;
      var bx2 = (berries[i][0] + jx) * s + sway * 0.7, by2 = (berries[i][1] + jy) * s;
      ctx.fillStyle = "rgba(56,84,40,0.9)";
      ctx.beginPath(); ctx.ellipse(bx2 + 1.5, by2 + 2.2, 3.4 * s, 1.7 * s, 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PAL.berryDark;
      ctx.beginPath(); ctx.arc(bx2, by2 + 1, 3.2 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PAL.berry;
      ctx.beginPath(); ctx.arc(bx2, by2, 3 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,230,210,0.55)";
      ctx.beginPath(); ctx.arc(bx2 - 1, by2 - 1, 1 * s, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawCactus(ctx, r, t) {
  var s = r.scale;
  var seed = r.x * 0.61 + r.y * 0.83;
  ctx.save(); ctx.translate(r.x, r.y);
  softShadow(ctx, 3, 6, 16 * s, 5 * s);
  if (r.hp <= 0) { /* harvested: a pale cut stump */
    ctx.fillStyle = "#4d7a44";
    blobPath(ctx, 0, 2, 8 * s, seed, 0.2, 0.6); ctx.fill();
    ctx.fillStyle = "#cfe0b8";
    ctx.beginPath(); ctx.ellipse(0, -1, 5.5 * s, 2.6 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore(); return;
  }
  /* the column, ribbed and spined, with two arms held up in surrender */
  ctx.beginPath(); ctx.ellipse(0, -13 * s, 8.5 * s, 20 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#55824a"; ctx.fill();
  ctx.strokeStyle = "rgba(30,52,26,0.6)"; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.strokeStyle = "#55824a"; ctx.lineWidth = 6.5 * s; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-6 * s, -10 * s); ctx.quadraticCurveTo(-14 * s, -10 * s, -13 * s, -20 * s);
  ctx.moveTo(6 * s, -16 * s); ctx.quadraticCurveTo(14 * s, -16 * s, 13.5 * s, -26 * s);
  ctx.stroke();
  ctx.strokeStyle = "rgba(34,58,30,0.45)"; ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-3 * s, -30 * s); ctx.lineTo(-3 * s, 2 * s);
  ctx.moveTo(3 * s, -31 * s); ctx.lineTo(3 * s, 2 * s);
  ctx.stroke();
  ctx.strokeStyle = "rgba(238,232,200,0.75)"; ctx.lineWidth = 1;
  ctx.beginPath();
  for (var i = 0; i < 6; i++) {
    var sy2 = -28 * s + i * 5.4 * s;
    ctx.moveTo(-8 * s, sy2); ctx.lineTo(-10.5 * s, sy2 - 1.5);
    ctx.moveTo(8 * s, sy2 + 2); ctx.lineTo(10.5 * s, sy2 + 0.5);
  }
  ctx.stroke();
  /* red fruit at the crown — the part worth the spines */
  ctx.fillStyle = "#c65b4a";
  ctx.beginPath(); ctx.arc(-3 * s, -33 * s, 2.6 * s, 0, Math.PI * 2); ctx.arc(3.4 * s, -32 * s, 2.3 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#e9c766";
  ctx.beginPath(); ctx.arc(0, -34.5 * s, 2 * s, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/* A rim silhouette at the world's edge: a dark pine or a boulder,
   drawn deep-toned so the treeline reads as distance, not scenery. */
function drawRimDeco(ctx, d2) {
  ctx.save(); ctx.translate(d2.x, d2.y);
  softShadow(ctx, 3, 5, 24 * d2.s, 6);
  if (d2.kind === "rock") {
    ctx.fillStyle = "#4a4a42";
    ctx.beginPath();
    ctx.moveTo(-20 * d2.s, 4); ctx.lineTo(-13 * d2.s, -12 * d2.s);
    ctx.lineTo(2 * d2.s, -19 * d2.s); ctx.lineTo(16 * d2.s, -9 * d2.s);
    ctx.lineTo(21 * d2.s, 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    ctx.beginPath();
    ctx.moveTo(-13 * d2.s, -12 * d2.s); ctx.lineTo(2 * d2.s, -19 * d2.s);
    ctx.lineTo(6 * d2.s, -6 * d2.s); ctx.lineTo(-6 * d2.s, -5 * d2.s);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = "#3a2c1c";
    ctx.fillRect(-2.4 * d2.s, -12 * d2.s, 4.8 * d2.s, 14 * d2.s);
    var tiers = [[30, -14], [24, -30], [17, -45]];
    for (var ti = 0; ti < 3; ti++) {
      var tw = tiers[ti][0] * d2.s, ty2 = tiers[ti][1] * d2.s;
      ctx.fillStyle = ti === 1 ? "#2e4222" : "#26371c";
      ctx.beginPath();
      ctx.moveTo(-tw, ty2 + 12 * d2.s); ctx.lineTo(0, ty2 - 6 * d2.s); ctx.lineTo(tw, ty2 + 12 * d2.s);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

function drawDesertDeco(ctx, d2) {
  ctx.save(); ctx.translate(d2.x, d2.y);
  softShadow(ctx, 2, 4, 20, 5);
  if (d2.kind === "bones") {
    /* a spine and three ribs, bleached and half-buried */
    ctx.strokeStyle = "#ddd3b8"; ctx.lineWidth = 2.6; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-16, 2); ctx.quadraticCurveTo(0, -2, 17, 1); ctx.stroke();
    for (var i = 0; i < 3; i++) {
      var bx3 = -9 + i * 8;
      ctx.beginPath();
      ctx.moveTo(bx3, 0);
      ctx.quadraticCurveTo(bx3 + 2, -9 - (i === 1 ? 3 : 0), bx3 + 6, -10 - (i === 1 ? 4 : 0));
      ctx.stroke();
    }
    ctx.fillStyle = "#e6dcc0";
    ctx.beginPath(); ctx.ellipse(20, 0, 5.5, 4.2, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(90,74,44,0.8)";
    ctx.beginPath(); ctx.arc(21.5, -0.6, 1.5, 0, Math.PI * 2); ctx.fill();
  } else {
    /* a dead tree: bare limbs clawing at a sky that never answers */
    var bend = (hash2(d2.seed, 3.3) - 0.5) * 6;
    ctx.strokeStyle = "#4c3b28"; ctx.lineCap = "round";
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.quadraticCurveTo(bend * 0.4, -8, bend, -20); ctx.stroke();
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(bend * 0.7, -14); ctx.lineTo(bend - 9, -24);
    ctx.moveTo(bend * 0.9, -17); ctx.lineTo(bend + 8, -27);
    ctx.moveTo(bend, -20); ctx.lineTo(bend + 2, -29);
    ctx.stroke();
  }
  ctx.restore();
}

function flameTeardrop(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.quadraticCurveTo(x - w * 0.92, y - h * 0.52, x, y - h);
  ctx.quadraticCurveTo(x + w * 0.92, y - h * 0.52, x + w, y);
  ctx.quadraticCurveTo(x, y + h * 0.16, x - w, y);
  ctx.fill();
}

function drawFire(ctx, f, t) {
  ctx.save(); ctx.translate(f.x, f.y);
  softShadow(ctx, 2, 8, 26, 8);
  /* stone ring: chunky two-tone pebbles */
  var ring = [[-20, 6], [-12, 13], [0, 15], [13, 12], [20, 5], [15, -6], [-15, -6], [-4, -11], [7, -10]];
  for (var i = 0; i < ring.length; i++) {
    ctx.fillStyle = PAL.fireStoneDark;
    blobPath(ctx, ring[i][0], ring[i][1] + 1, 5.8, f.x + i * 3.3, 0.3, 0.8); ctx.fill();
    ctx.fillStyle = PAL.fireStone;
    blobPath(ctx, ring[i][0], ring[i][1], 5, f.x + i * 3.3, 0.3, 0.8); ctx.fill();
  }
  /* charred ground under the logs */
  ctx.fillStyle = "rgba(26,20,14,0.55)";
  ctx.beginPath(); ctx.ellipse(0, 4, 15, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  /* logs: two crossed cylinders with end grain */
  ctx.strokeStyle = PAL.trunkDark; ctx.lineWidth = 6.4; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-13, 8); ctx.lineTo(11, -2); ctx.moveTo(-11, -3); ctx.lineTo(13, 8); ctx.stroke();
  ctx.strokeStyle = PAL.trunk; ctx.lineWidth = 3.6;
  ctx.beginPath(); ctx.moveTo(-13, 6.8); ctx.lineTo(11, -3.2); ctx.moveTo(-11, -4.2); ctx.lineTo(13, 6.8); ctx.stroke();
  ctx.fillStyle = "#a8895c";
  ctx.beginPath(); ctx.arc(-13, 8, 3, 0, Math.PI * 2); ctx.arc(13, 8, 3, 0, Math.PI * 2); ctx.fill();
  if (f.fuel > 0) {
    var fl = 1 + Math.sin(t * 11 + f.x) * 0.12 + Math.sin(t * 23 + f.y) * 0.06;
    var lean = Math.sin(t * 7.3 + f.x * 1.7) * 2.4;
    /* layered teardrop flames: ember-orange, gold, pale heart */
    ctx.fillStyle = "rgba(216,92,26,0.92)";
    flameTeardrop(ctx, lean * 0.5, 2, 13.5 * fl, 34 * fl);
    ctx.fillStyle = "rgba(240,154,60,0.95)";
    flameTeardrop(ctx, lean * 0.75, 2, 9 * fl, 25 * fl);
    ctx.fillStyle = "#ffd98a";
    flameTeardrop(ctx, lean, 2, 5 * fl, 16 * fl);
    /* a licking side-tongue, phase-shifted */
    ctx.fillStyle = "rgba(240,154,60,0.75)";
    flameTeardrop(ctx, lean - 8 * fl, 3, 4 * fl, (12 + Math.sin(t * 13 + f.y) * 3) * fl);
  } else {
    ctx.fillStyle = "rgba(38,36,34,0.9)";
    ctx.beginPath(); ctx.ellipse(0, 2, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(120,116,110,0.5)";
    ctx.beginPath(); ctx.ellipse(-3, 1, 5, 2.2, 0.3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawPlayer(ctx, p, t) {
  ctx.save(); ctx.translate(p.x, p.y);
  softShadow(ctx, 1, 14, 17, 6);
  var bob = p.moving ? Math.sin(p.walkPhase) * 2 : Math.sin(t * 2) * 0.7;
  var breathe = p.moving ? 1 : 1 + Math.sin(t * 2) * 0.012;
  ctx.translate(0, bob * 0.4);
  ctx.scale(1, breathe);
  var lp = p.moving ? Math.sin(p.walkPhase) * 6 : 0;
  /* the Alpha cloak: a dark wolf-pelt cape trailing behind the facing,
     swaying a step behind the stride */
  if (p.hasCloak) {
    ctx.save();
    var swayC = p.moving ? Math.sin(p.walkPhase - 0.7) * 3 : Math.sin(t * 2) * 0.8;
    ctx.translate(-p.facingX * 8, -p.facingY * 8 + 5);
    ctx.rotate(Math.atan2(p.facingY, p.facingX) + Math.PI / 2);
    ctx.fillStyle = "#2e2a33";
    ctx.beginPath();
    ctx.moveTo(-8.5, -8);
    ctx.quadraticCurveTo(-10.5, 6, -5.5 + swayC * 0.4, 15 + Math.abs(swayC) * 0.4);
    ctx.quadraticCurveTo(0, 18.5, 5.5 + swayC * 0.4, 15 + Math.abs(swayC) * 0.4);
    ctx.quadraticCurveTo(10.5, 6, 8.5, -8);
    ctx.quadraticCurveTo(0, -11.5, -8.5, -8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(16,14,20,0.8)"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "rgba(122,127,134,0.5)";
    ctx.beginPath(); ctx.ellipse(0, -7.5, 7.5, 3.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  /* legs + boots */
  ctx.fillStyle = PAL.pants;
  ctx.fillRect(-9 + lp * 0.5, 5, 6.5, 9);
  ctx.fillRect(3 - lp * 0.5, 5, 6.5, 9);
  ctx.fillStyle = "#2b2723";
  ctx.fillRect(-10 + lp * 0.5, 12.5, 8, 3.6);
  ctx.fillRect(2 - lp * 0.5, 12.5, 8, 3.6);
  /* coat: outlined silhouette, lit panel on the right, belt line */
  ctx.beginPath();
  ctx.moveTo(-11, 9); ctx.lineTo(-9.5, -8);
  ctx.quadraticCurveTo(0, -13.5, 9.5, -8);
  ctx.lineTo(11, 9); ctx.quadraticCurveTo(0, 11.5, -11, 9);
  ctx.closePath();
  ctx.fillStyle = PAL.coat; ctx.fill();
  ctx.strokeStyle = PAL.coatEdge; ctx.lineWidth = 1.7; ctx.lineJoin = "round"; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(1.5, -11.5); ctx.lineTo(9.5, -8); ctx.lineTo(11, 9); ctx.quadraticCurveTo(5, 10.6, 1.5, 10.4);
  ctx.closePath();
  ctx.fillStyle = PAL.coatLight; ctx.fill();
  ctx.strokeStyle = "rgba(20,26,22,0.5)"; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(-10.4, 4.5); ctx.quadraticCurveTo(0, 6.6, 10.4, 4.5); ctx.stroke();
  /* backpack: two-tone with a flap seam, rides lower when seen from front */
  var bpY = -4 - (p.facingY < -0.3 ? 0 : 3);
  ctx.fillStyle = PAL.packDark;
  ctx.beginPath(); ctx.rect(-6.5, bpY - 0.5, 13, 11); ctx.fill();
  ctx.fillStyle = PAL.pack;
  ctx.beginPath(); ctx.rect(-6, bpY, 12, 10); ctx.fill();
  ctx.strokeStyle = "rgba(52,34,14,0.7)"; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(-6, bpY + 3.6); ctx.lineTo(6, bpY + 3.6); ctx.stroke();
  /* head: shaded skin, hood with an outlined rim, a tuft of hair */
  ctx.fillStyle = PAL.skinShade;
  ctx.beginPath(); ctx.arc(0.8, -15.8, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PAL.skin;
  ctx.beginPath(); ctx.arc(-0.6, -17.2, 7.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PAL.coatEdge;
  ctx.beginPath(); ctx.arc(0, -18.6, 9.6, Math.PI * 0.92, Math.PI * 2.08); ctx.fill();
  ctx.fillStyle = "#2f4541";
  ctx.beginPath(); ctx.arc(0, -18.2, 9.2, Math.PI * 0.97, Math.PI * 2.03); ctx.fill();
  ctx.fillStyle = "#4a3826";
  ctx.beginPath(); ctx.ellipse(-1, -21.5, 3.6, 2, -0.3, 0, Math.PI * 2); ctx.fill();
  /* face direction tick */
  ctx.fillStyle = "#26313a";
  ctx.beginPath(); ctx.arc(p.facingX * 3.4, -16.4 + p.facingY * 1.6, 1.6, 0, Math.PI * 2); ctx.fill();
  /* held tool */
  if (p.attackT > 0) {
    var sw = (0.28 - p.attackT) / 0.28; /* 0..1 swing */
    var ang = Math.atan2(p.facingY, p.facingX) + EW.lerp(-1.5, 0.9, sw);
    ctx.strokeStyle = p.hasSpear ? "#a8845c" : "#6e4f30";
    ctx.lineWidth = 3.4; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(p.facingX * 8, -4);
    ctx.lineTo(p.facingX * 8 + Math.cos(ang) * (p.hasSpear ? 34 : 24), -4 + Math.sin(ang) * (p.hasSpear ? 34 : 24));
    ctx.stroke();
    if (p.hasSpear) {
      ctx.fillStyle = "#9aa0a8";
      var tx = p.facingX * 8 + Math.cos(ang) * 36, ty = -4 + Math.sin(ang) * 36;
      ctx.beginPath(); ctx.arc(tx, ty, 3.2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (p.hasSpear || p.hasAxe) {
    ctx.strokeStyle = p.hasSpear ? "#a8845c" : "#6e4f30";
    ctx.lineWidth = 3; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(9, -2); ctx.lineTo(17, -14); ctx.stroke();
    ctx.fillStyle = "#9aa0a8";
    ctx.beginPath(); ctx.arc(17.5, -14.5, 2.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  /* gather progress ring */
  if (p.gatherTarget && p.gatherProgress > 0.02) {
    ctx.save(); ctx.translate(p.x, p.y - 34);
    ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#ffd76e";
    ctx.beginPath(); ctx.arc(0, 0, 10, -Math.PI / 2, -Math.PI / 2 + p.gatherProgress * Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

function drawWolf(ctx, w, t) {
  ctx.save(); ctx.translate(w.x, w.y);
  softShadow(ctx, 1, 12, 21, 6.5);
  var bob = Math.sin(w.walkPhase) * 1.6;
  ctx.scale(w.facing * (w.alpha ? 1.7 : 1), w.alpha ? 1.7 : 1);
  ctx.translate(0, bob * 0.35);
  var flash = w.hitFlash > 0;
  /* the Alpha wears a darker, heavier pelt than any pack wolf */
  var body = flash ? "#c3c7cf" : (w.alpha ? "#3b3e44" : PAL.wolf);
  var dark = flash ? "#a9adb6" : (w.alpha ? "#232529" : PAL.wolfDark);
  var light = flash ? "#d6dae3" : (w.alpha ? "#585c63" : PAL.wolfLight);
  /* tail, wagging slow and low */
  ctx.strokeStyle = dark; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-16, -4); ctx.quadraticCurveTo(-26, -8 + Math.sin(t * 6 + w.walkPhase) * 2, -29, -2); ctx.stroke();
  /* legs with darker paws */
  var lp = Math.sin(w.walkPhase) * 4;
  ctx.fillStyle = dark;
  ctx.fillRect(-13 + lp * 0.4, 3, 5, 11); ctx.fillRect(8 - lp * 0.4, 3, 5, 11);
  /* body: dark ridge along the back, pale belly beneath */
  ctx.beginPath(); ctx.ellipse(0, -3, 19, 10.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = "rgba(26,28,32,0.6)"; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-1, -7.5, 16.5, 6, 0, Math.PI, Math.PI * 2); ctx.closePath();
  ctx.fillStyle = dark; ctx.fill();
  if (w.alpha) {
    /* the Alpha's silhouette: a hunched shoulder and a heavy black
       mane bristling round the neck — nothing red, nothing tame */
    ctx.beginPath(); ctx.ellipse(-3, -11.5, 12.5, 6.4, -0.12, 0, Math.PI * 2);
    ctx.fillStyle = dark; ctx.fill();
    ctx.fillStyle = "#17181c";
    ctx.beginPath();
    ctx.moveTo(2, -4);
    ctx.lineTo(4, -13); ctx.lineTo(7, -7); ctx.lineTo(9.5, -16); ctx.lineTo(12, -8.5);
    ctx.lineTo(15, -17); ctx.lineTo(16.5, -8); ctx.lineTo(20, -13); ctx.lineTo(19.5, -3);
    ctx.quadraticCurveTo(11, 1.5, 2, -4);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(10,10,14,0.7)"; ctx.lineWidth = 1.2; ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(1, 1.5, 14, 5, 0, 0, Math.PI); ctx.closePath();
  ctx.fillStyle = "rgba(200,204,210,0.35)"; ctx.fill();
  /* hackle strokes along the ridge */
  ctx.strokeStyle = "rgba(30,32,36,0.5)"; ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-12, -11.5); ctx.lineTo(-9, -8.5); ctx.moveTo(-4, -12.6); ctx.lineTo(-2, -9.4); ctx.moveTo(4, -12.4); ctx.lineTo(5.5, -9.2);
  ctx.stroke();
  /* head: two-tone, pricked ears with dark hearts, dark nose */
  ctx.fillStyle = light;
  ctx.beginPath(); ctx.arc(17, -9, 9, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(26,28,32,0.55)"; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(22, -12); ctx.lineTo(31.5, -7); ctx.lineTo(22, -3.6); ctx.closePath();
  ctx.fillStyle = body; ctx.fill();
  ctx.fillStyle = "#26262a";
  ctx.beginPath(); ctx.arc(30, -7.2, 2.1, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath(); ctx.moveTo(11, -15); ctx.lineTo(12.6, -22.5); ctx.lineTo(17, -16); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(18, -16); ctx.lineTo(22.4, -21.5); ctx.lineTo(24, -14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(20,20,24,0.65)";
  ctx.beginPath(); ctx.moveTo(12.6, -16.4); ctx.lineTo(13.4, -20); ctx.lineTo(15.6, -16.8); ctx.closePath(); ctx.fill();
  /* eye — glows at night; under a full moon it burns bigger and redder,
     and the Alpha's burns biggest of all */
  if (w.alpha) {
    ctx.fillStyle = "rgba(255,60,40,0.35)";
    ctx.beginPath(); ctx.arc(19.5, -10, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ff2413";
    ctx.beginPath(); ctx.arc(19.5, -10, 2.7, 0, Math.PI * 2); ctx.fill();
  } else if (w.frenzy) {
    ctx.fillStyle = "rgba(255,60,40,0.35)";
    ctx.beginPath(); ctx.arc(19.5, -10, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ff2d1e";
    ctx.beginPath(); ctx.arc(19.5, -10, 2.6, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = "#ff5347";
    ctx.beginPath(); ctx.arc(19.5, -10, 1.9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  /* hp sliver when hurt — the Alpha's rides higher and wider */
  if (w.hp < w.maxHp) {
    var bw = w.alpha ? 52 : 32;
    ctx.save(); ctx.translate(w.x, w.y - (w.alpha ? 50 : 30));
    ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fillRect(-bw / 2, 0, bw, 4.5);
    ctx.fillStyle = "#e04c3c"; ctx.fillRect(-bw / 2 + 1, 1, (bw - 2) * EW.clamp(w.hp / w.maxHp, 0, 1), 2.5);
    ctx.restore();
  }
}

function drawAnimal(ctx, a, t) {
  ctx.save(); ctx.translate(a.x, a.y);
  softShadow(ctx, 1, 9, a.kind === "deer" ? 19 : 11, 5);
  var asc = a.scale || 1;
  ctx.scale(a.facing * asc, asc);
  var flash = a.hitFlash > 0;
  if (a.kind === "deer") {
    var bob = Math.sin(a.walkPhase) * 1.4;
    ctx.translate(0, bob * 0.3);
    /* legs with dark hooves */
    var lp = Math.sin(a.walkPhase) * 4;
    ctx.fillStyle = flash ? "#e0cda6" : PAL.deerDark;
    ctx.fillRect(-11 + lp * 0.4, 1, 4.2, 10); ctx.fillRect(7 - lp * 0.4, 1, 4.2, 10);
    ctx.fillRect(-13 + lp * 0.4, 4, 4.2, 10); ctx.fillRect(11 - lp * 0.4, 4, 4.2, 10);
    ctx.fillStyle = "#3a3128";
    ctx.fillRect(-11.6 + lp * 0.4, 10.4, 5.4, 2.6); ctx.fillRect(6.4 - lp * 0.4, 10.4, 5.4, 2.6);
    /* body: dark back, warm flank, pale belly */
    ctx.beginPath(); ctx.ellipse(0, -4, 18, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = flash ? "#f2e3c8" : PAL.deer; ctx.fill();
    ctx.strokeStyle = "rgba(58,44,24,0.55)"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-1, -8.6, 15, 5.4, 0, Math.PI, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = flash ? "#e8d3ac" : PAL.deerDark; ctx.fill();
    ctx.beginPath(); ctx.ellipse(2, -0.5, 11.5, 5.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = flash ? "#f7ecd4" : PAL.deerBelly; ctx.fill();
    /* faint flank spots */
    ctx.fillStyle = "rgba(240,228,196,0.4)";
    ctx.beginPath();
    ctx.arc(-6, -6, 1.5, 0, Math.PI * 2); ctx.arc(1, -8.4, 1.2, 0, Math.PI * 2); ctx.arc(6.5, -5.6, 1.4, 0, Math.PI * 2);
    ctx.fill();
    /* neck + head with an ear that flicks now and then */
    ctx.fillStyle = flash ? "#f2e3c8" : PAL.deerLight;
    ctx.beginPath(); ctx.ellipse(15, -11, 7.5, 5.4, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(21, -14, 5.2, 0, Math.PI * 2); ctx.fill();
    var flick = Math.sin(t * 0.9 + a.x) > 0.96 ? 1.6 : 0;
    ctx.beginPath(); ctx.ellipse(17.5, -18.5 + flick * 0.3, 3.4, 1.7, -0.7 - flick * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = flash ? "#e0cda6" : PAL.deerDark; ctx.fill();
    /* antlers on about half the deer */
    if ((Math.floor(a.x * 7 + a.y * 13) % 2) === 0) {
      ctx.strokeStyle = "#6e5638"; ctx.lineWidth = 1.8; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(19, -18); ctx.lineTo(16, -26); ctx.moveTo(17.4, -22); ctx.lineTo(13.5, -24);
      ctx.moveTo(23, -18); ctx.lineTo(22, -27); ctx.moveTo(22.6, -22.5); ctx.lineTo(19, -25.5);
      ctx.stroke();
    }
    /* white tail */
    ctx.fillStyle = "#f0e6cf";
    ctx.beginPath(); ctx.arc(-17, -7, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#26313a";
    ctx.beginPath(); ctx.arc(23.4, -14.6, 1.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(25.6, -12.2, 1.1, 0, Math.PI * 2); ctx.fill();
  } else { /* rabbit */
    var hop = Math.abs(Math.sin(a.walkPhase)) * 3.2;
    ctx.translate(0, -hop * 0.4);
    /* haunch + body, two-tone */
    ctx.beginPath(); ctx.ellipse(0, -2, 10.5, 6.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = flash ? "#e6e6ee" : PAL.rabbit; ctx.fill();
    ctx.strokeStyle = "rgba(40,42,48,0.5)"; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-2, -5.4, 7.6, 3.4, 0, Math.PI, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = flash ? "#d4d4de" : "#7e8288"; ctx.fill();
    /* ears with muted pink inners */
    ctx.strokeStyle = flash ? "#e6e6ee" : "#83878d"; ctx.lineWidth = 3; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(7, -8); ctx.lineTo(5, -16.5); ctx.moveTo(10.4, -8); ctx.lineTo(11, -17); ctx.stroke();
    ctx.strokeStyle = "rgba(178,130,130,0.8)"; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(6.7, -10); ctx.lineTo(5.6, -15.4); ctx.moveTo(10.6, -10); ctx.lineTo(10.9, -15.8); ctx.stroke();
    /* head */
    ctx.fillStyle = flash ? "#efeff5" : PAL.rabbitLight;
    ctx.beginPath(); ctx.arc(9, -5, 5, 0, Math.PI * 2); ctx.fill();
    /* tail puff */
    ctx.fillStyle = "#eceade";
    ctx.beginPath(); ctx.arc(-10, -4, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#26313a";
    ctx.beginPath(); ctx.arc(11, -5.8, 1.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(150,80,80,0.8)";
    ctx.beginPath(); ctx.arc(13.4, -3.8, 0.9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  /* hp sliver when hurt */
  if (a.hp < a.maxHp) {
    ctx.save(); ctx.translate(a.x, a.y - 30);
    ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fillRect(-14, 0, 28, 4.5);
    ctx.fillStyle = "#e0a03c"; ctx.fillRect(-13, 1, 26 * EW.clamp(a.hp / a.maxHp, 0, 1), 2.5);
    ctx.restore();
  }
}

function drawFlowerPatch(ctx, f, t) {
  ctx.save(); ctx.translate(f.x, f.y);
  softShadow(ctx, 1, 5, 18, 6);
  /* a low leafy mound under the heads, so the patch sits in the grass */
  ctx.fillStyle = "rgba(56,84,40,0.85)";
  blobPath(ctx, 0, 2, 15, f.x * 0.31 + f.y, 0.3, 0.5); ctx.fill();
  ctx.fillStyle = "rgba(74,102,52,0.8)";
  blobPath(ctx, -3, 0, 10, f.x * 0.31 + f.y + 4, 0.3, 0.55); ctx.fill();
  var heads = [[-11, -3], [-4, -8], [4, -6], [11, -2], [0, -1], [-7, 3], [8, 3]];
  var cols = f.c > 0.66 ? ["#dedaf2", "#bdb2e2"] : (f.c > 0.33 ? ["#e9c766", "#cfa53a"] : ["#dd90b2", "#c06a90"]);
  for (var i = 0; i < heads.length; i++) {
    var hx = heads[i][0], hy = heads[i][1];
    var sway = Math.sin(t * 1.4 + f.sway + i * 1.3) * 1.1;
    /* stem */
    ctx.strokeStyle = "#3c6636"; ctx.lineWidth = 1.6; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(hx * 0.7, 5); ctx.lineTo(hx + sway, hy); ctx.stroke();
    if (!f.picked) {
      /* petals + heart */
      ctx.fillStyle = cols[0];
      ctx.beginPath();
      ctx.arc(hx + sway - 2.4, hy, 2.3, 0, Math.PI * 2);
      ctx.arc(hx + sway + 2.4, hy, 2.3, 0, Math.PI * 2);
      ctx.arc(hx + sway, hy - 2.4, 2.3, 0, Math.PI * 2);
      ctx.arc(hx + sway, hy + 2.2, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f5e3ae";
      ctx.beginPath(); ctx.arc(hx + sway, hy, 1.5, 0, Math.PI * 2); ctx.fill();
    } else {
      /* picked bare: a cropped bud, waiting for tomorrow */
      ctx.fillStyle = cols[1];
      ctx.beginPath(); ctx.arc(hx + sway, hy + 1, 1.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawShadow(ctx, s, t) {
  ctx.save(); ctx.translate(s.x, s.y);
  var a = 0.62 * s.fade * (0.85 + 0.15 * Math.sin(t * 5 + s.wob));
  ctx.globalAlpha = Math.max(0, Math.min(1, a));
  softShadow(ctx, 1, 11, 16, 5);
  ctx.scale(s.facing, 1);
  var drift = Math.sin(t * 3.1 + s.wob) * 1.6;
  ctx.translate(0, drift * 0.4);
  /* body: a ragged column of dark, hem dissolving into wisps */
  ctx.fillStyle = s.hitFlash > 0 ? "rgba(96,74,140,0.92)" : "rgba(15,11,28,0.94)";
  ctx.beginPath();
  ctx.moveTo(-11, 10);
  ctx.quadraticCurveTo(-13, -6, -7, -12);
  ctx.quadraticCurveTo(-6, -21, 0, -21.5);
  ctx.quadraticCurveTo(7, -21, 8, -12);
  ctx.quadraticCurveTo(13, -5, 11, 10);
  for (var i = 0; i < 4; i++) {
    var wx = 8 - i * 5.4;
    ctx.quadraticCurveTo(wx - 1.4, 10 + Math.sin(t * 6 + s.wob + i * 1.7) * 2.6, wx - 4.6, 9.4);
  }
  ctx.closePath(); ctx.fill();
  /* a cold violet rim crawling down one side */
  ctx.strokeStyle = "rgba(140,110,220,0.5)"; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(8, -12);
  ctx.quadraticCurveTo(12.6, -5, 10.6, 8);
  ctx.stroke();
  /* drifting shade-motes peeling off the hem */
  ctx.fillStyle = "rgba(90,66,150,0.55)";
  for (i = 0; i < 3; i++) {
    var mx = Math.sin(t * 1.9 + s.wob + i * 2.2) * 9;
    var my = 8 - ((t * 9 + i * 13 + s.wob * 7) % 16);
    ctx.beginPath(); ctx.arc(mx, my, 1.4, 0, Math.PI * 2); ctx.fill();
  }
  /* two red eyes, nothing else of a face */
  ctx.fillStyle = "rgba(255,45,30,0.4)";
  ctx.beginPath(); ctx.arc(-3.6, -13.5, 3.4, 0, Math.PI * 2); ctx.arc(3.8, -13.5, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ff3524";
  ctx.beginPath(); ctx.arc(-3.6, -13.5, 1.7, 0, Math.PI * 2); ctx.arc(3.8, -13.5, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  /* hp sliver when hurt */
  if (s.hp < s.maxHp) {
    ctx.save(); ctx.translate(s.x, s.y - 34);
    ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fillRect(-14, 0, 28, 4.5);
    ctx.fillStyle = "#9a6bff"; ctx.fillRect(-13, 1, 26 * EW.clamp(s.hp / s.maxHp, 0, 1), 2.5);
    ctx.restore();
  }
}

function drawWall(ctx, w) {
  var e = EW.wallEnds(w);
  ctx.save();
  if (w.shake > 0) ctx.translate(EW.randRange(Math.random, -1.4, 1.4), EW.randRange(Math.random, -1, 1));
  /* ground shadow */
  ctx.strokeStyle = "rgba(22,26,13,0.28)"; ctx.lineWidth = 13; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(e.ax + 3, e.ay + 5); ctx.lineTo(e.bx + 3, e.by + 5); ctx.stroke();
  /* three stacked planks, each with its own tone and grain */
  var tones = ["#6d4c2f", "#77562f", "#634628"];
  for (var row = 0; row < 3; row++) {
    var off = (row - 1) * 4.4;
    var nx = w.horiz ? 0 : 1, ny = w.horiz ? 1 : 0;
    ctx.strokeStyle = tones[row]; ctx.lineWidth = 3.9;
    ctx.beginPath();
    ctx.moveTo(e.ax + nx * off, e.ay + ny * off);
    ctx.lineTo(e.bx + nx * off, e.by + ny * off);
    ctx.stroke();
  }
  /* grain streaks along the segment */
  ctx.strokeStyle = "rgba(46,30,14,0.4)"; ctx.lineWidth = 1;
  ctx.beginPath();
  for (var gi = 0; gi < 3; gi++) {
    var go = -3.5 + gi * 3.5;
    var gx2 = w.horiz ? 0 : 1, gy2 = w.horiz ? 1 : 0;
    ctx.moveTo(e.ax + gx2 * go + (w.horiz ? 6 : 0), e.ay + gy2 * go + (w.horiz ? 0 : 6));
    ctx.lineTo(e.bx + gx2 * go - (w.horiz ? 6 : 0), e.by + gy2 * go - (w.horiz ? 0 : 6));
  }
  ctx.stroke();
  /* plank seams + posts with nail heads */
  ctx.strokeStyle = "rgba(36,24,10,0.6)"; ctx.lineWidth = 1.6;
  var steps = 5;
  ctx.beginPath();
  for (var i = 1; i < steps; i++) {
    var px = e.ax + (e.bx - e.ax) * i / steps, py = e.ay + (e.by - e.ay) * i / steps;
    if (w.horiz) { ctx.moveTo(px, py - 6.5); ctx.lineTo(px, py + 6.5); }
    else { ctx.moveTo(px - 6.5, py); ctx.lineTo(px + 6.5, py); }
  }
  ctx.stroke();
  ctx.fillStyle = PAL.trunkDark;
  ctx.beginPath(); ctx.arc(e.ax, e.ay, 4.8, 0, Math.PI * 2); ctx.arc(e.bx, e.by, 4.8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#2c1e0e";
  ctx.beginPath(); ctx.arc(e.ax, e.ay, 1.5, 0, Math.PI * 2); ctx.arc(e.bx, e.by, 1.5, 0, Math.PI * 2); ctx.fill();
  /* damage cracks */
  if (w.hp < w.maxHp) {
    ctx.strokeStyle = "rgba(20,12,4," + (0.35 + 0.45 * (1 - w.hp / w.maxHp)) + ")"; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(w.x - 12, w.y - 4); ctx.lineTo(w.x - 3, w.y + 1); ctx.lineTo(w.x - 8, w.y + 5);
    ctx.moveTo(w.x + 6, w.y - 5); ctx.lineTo(w.x + 12, w.y + 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPickup(ctx, pk, t) {
  ctx.save(); ctx.translate(pk.x, pk.y + Math.sin(pk.t * 3) * 1.6);
  softShadow(ctx, 0, 4, 11, 3.6);
  if (pk.kind === "alphapelt") {
    /* the Alpha's pelt: a broad dark hide with a pale ruff at one end */
    ctx.fillStyle = "#2c2e33";
    ctx.beginPath(); ctx.ellipse(0, 0, 14, 9, -0.25, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(12,12,16,0.8)"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = "rgba(122,127,134,0.55)";
    ctx.beginPath(); ctx.ellipse(-3, -2.5, 8.5, 4.6, -0.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#585c63";
    ctx.beginPath(); ctx.ellipse(-9, -3, 4.6, 3.4, -0.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,36,19,0.85)";
    ctx.beginPath(); ctx.arc(-10.5, -3.6, 1.1, 0, Math.PI * 2); ctx.fill();
  } else if (pk.kind === "rawfish") {
    ctx.fillStyle = "#93a9b2";
    ctx.beginPath(); ctx.ellipse(0, 0, 10, 4.6, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(8, -1); ctx.lineTo(14, -5); ctx.lineTo(14, 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(230,238,240,0.55)";
    ctx.beginPath(); ctx.ellipse(-2, -1.8, 6.4, 2, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(70,90,100,0.6)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(3, -3.4); ctx.quadraticCurveTo(4.6, 0, 3, 3.4); ctx.stroke();
    ctx.fillStyle = "#26313a";
    ctx.beginPath(); ctx.arc(-5, -1, 1.3, 0, Math.PI * 2); ctx.fill();
  } else { /* raw meat on the bone */
    ctx.strokeStyle = "#e6dcc4"; ctx.lineWidth = 3.4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(2, 2); ctx.lineTo(10, 8); ctx.stroke();
    ctx.fillStyle = "#e6dcc4";
    ctx.beginPath(); ctx.arc(11, 9, 2.8, 0, Math.PI * 2); ctx.arc(8.5, 10.5, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#9c4234";
    ctx.beginPath(); ctx.ellipse(-2, -1, 9.5, 7, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(226,150,128,0.5)";
    ctx.beginPath(); ctx.ellipse(-4.5, -3.5, 4, 2.4, -0.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

EW.render = function (state) {
  var ctx = state.ctx, cam = state.camera, t = state.time;
  var world = state.world;
  var dark = state.darkness; /* 0 day .. 0.66 deep night */
  /* contact shadows soften as the light fails */
  shadowAlpha = 0.32 - dark * 0.26;
  ctx.clearRect(0, 0, EW.VIEW_W, EW.VIEW_H);
  ctx.save();
  ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

  /* ---- ground: flat base, painterly blotches, baked grain ---- */
  ctx.fillStyle = PAL.ground;
  ctx.fillRect(cam.x - 20, cam.y - 20, EW.VIEW_W + 40, EW.VIEW_H + 40);
  var i, pt;
  for (i = 0; i < world.patches.length; i++) {
    pt = world.patches[i];
    if (pt.x < cam.x - 190 || pt.x > cam.x + EW.VIEW_W + 190 || pt.y < cam.y - 190 || pt.y > cam.y + EW.VIEW_H + 190) continue;
    ctx.fillStyle = pt.tone < 0.34 ? PAL.blotchDark : (pt.tone < 0.72 ? PAL.blotchLight : PAL.blotchDirt);
    blobPath(ctx, pt.x, pt.y, pt.r, pt.x * 0.11 + pt.y * 0.07, 0.38, 0.8);
    ctx.fill();
  }
  /* grain tile, anchored to the world grid so it never swims */
  var tile = getGroundTile();
  var tx0 = Math.floor((cam.x - 20) / 256) * 256, ty0 = Math.floor((cam.y - 20) / 256) * 256;
  ctx.globalAlpha = 0.6;
  for (var tx = tx0; tx < cam.x + EW.VIEW_W + 20; tx += 256)
    for (var ty = ty0; ty < cam.y + EW.VIEW_H + 20; ty += 256)
      ctx.drawImage(tile, tx, ty);
  ctx.globalAlpha = 1;
  /* world edge: the ground darkens toward a ragged treeline rim —
     a soft shadow band inside each border, deepest at the line where
     the wilds end, so the boundary reads as a place, not a frame */
  var edgeBand = 150, eg;
  if (cam.x < edgeBand) {
    eg = ctx.createLinearGradient(0, 0, edgeBand, 0);
    eg.addColorStop(0, "rgba(18,24,12,0.62)"); eg.addColorStop(1, "rgba(18,24,12,0)");
    ctx.fillStyle = eg; ctx.fillRect(0, cam.y - 20, edgeBand, EW.VIEW_H + 40);
  }
  if (cam.x + EW.VIEW_W > EW.WORLD_W - edgeBand) {
    eg = ctx.createLinearGradient(EW.WORLD_W, 0, EW.WORLD_W - edgeBand, 0);
    eg.addColorStop(0, "rgba(18,24,12,0.62)"); eg.addColorStop(1, "rgba(18,24,12,0)");
    ctx.fillStyle = eg; ctx.fillRect(EW.WORLD_W - edgeBand, cam.y - 20, edgeBand, EW.VIEW_H + 40);
  }
  if (cam.y < edgeBand) {
    eg = ctx.createLinearGradient(0, 0, 0, edgeBand);
    eg.addColorStop(0, "rgba(18,24,12,0.62)"); eg.addColorStop(1, "rgba(18,24,12,0)");
    ctx.fillStyle = eg; ctx.fillRect(cam.x - 20, 0, EW.VIEW_W + 40, edgeBand);
  }
  if (cam.y + EW.VIEW_H > EW.WORLD_H - edgeBand) {
    eg = ctx.createLinearGradient(0, EW.WORLD_H, 0, EW.WORLD_H - edgeBand);
    eg.addColorStop(0, "rgba(18,24,12,0.62)"); eg.addColorStop(1, "rgba(18,24,12,0)");
    ctx.fillStyle = eg; ctx.fillRect(cam.x - 20, EW.WORLD_H - edgeBand, EW.VIEW_W + 40, edgeBand);
  }

  /* ---- the Ember Sands: sand over grass, feathered at the edge,
     with its own grain and dune blotches under a clip ---- */
  if (cam.x < 2760 && cam.x + EW.VIEW_W > 60 && cam.y < 5660 && cam.y + EW.VIEW_H > 3290) {
    ctx.fillStyle = PAL.sand;
    desertPath(ctx, 0); ctx.fill();
    ctx.strokeStyle = "rgba(194,164,104,0.16)"; ctx.lineWidth = 90;
    desertPath(ctx, 40); ctx.stroke();
    ctx.strokeStyle = "rgba(194,164,104,0.08)"; ctx.lineWidth = 170;
    desertPath(ctx, 120); ctx.stroke();
    ctx.save();
    desertPath(ctx, 0); ctx.clip();
    var sTile = getSandTile();
    var sx0 = Math.floor(cam.x / 256) * 256, sy0 = Math.floor(cam.y / 256) * 256;
    ctx.globalAlpha = 0.55;
    for (var stx = sx0; stx < cam.x + EW.VIEW_W; stx += 256)
      for (var sty = sy0; sty < cam.y + EW.VIEW_H; sty += 256)
        ctx.drawImage(sTile, stx, sty);
    ctx.globalAlpha = 1;
    for (i = 0; i < world.sandPatches.length; i++) {
      pt = world.sandPatches[i];
      if (pt.x < cam.x - 190 || pt.x > cam.x + EW.VIEW_W + 190 || pt.y < cam.y - 190 || pt.y > cam.y + EW.VIEW_H + 190) continue;
      ctx.fillStyle = pt.tone < 0.5 ? PAL.sandDark : PAL.sandLight;
      blobPath(ctx, pt.x, pt.y, pt.r, pt.x * 0.13 + pt.y * 0.09, 0.38, 0.55);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ---- the river: sand banks, two-tone water, a slow current ----
     Bank polygons are built by offsetting the centreline along its
     normals; the deep channel rides inside at 0.7 of the half-width,
     exactly where waterDepth() puts it. */
  if (cam.x < 5150 && cam.x + EW.VIEW_W > 3400) {
    var rpts = world.river.pts;
    function bankPolygon(off, scale, jit) {
      ctx.beginPath();
      var i2, px2, py2, nx2, ny2, dxs, dys, dl, pa, pb, half;
      for (i2 = 0; i2 < rpts.length; i2++) {
        pa = rpts[Math.max(0, i2 - 1)]; pb = rpts[Math.min(rpts.length - 1, i2 + 1)];
        dxs = pb.x - pa.x; dys = pb.y - pa.y; dl = Math.sqrt(dxs * dxs + dys * dys) || 1;
        nx2 = -dys / dl; ny2 = dxs / dl;
        half = rpts[i2].hw * scale + off + (jit ? (hash2(i2 * 7.3, 2.2) - 0.5) * jit : 0);
        px2 = rpts[i2].x + nx2 * half; py2 = rpts[i2].y + ny2 * half;
        if (i2 === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2);
      }
      for (i2 = rpts.length - 1; i2 >= 0; i2--) {
        pa = rpts[Math.max(0, i2 - 1)]; pb = rpts[Math.min(rpts.length - 1, i2 + 1)];
        dxs = pb.x - pa.x; dys = pb.y - pa.y; dl = Math.sqrt(dxs * dxs + dys * dys) || 1;
        nx2 = -dys / dl; ny2 = dxs / dl;
        half = rpts[i2].hw * scale + off + (jit ? (hash2(i2 * 7.3, 2.2) - 0.5) * jit : 0);
        px2 = rpts[i2].x - nx2 * half; py2 = rpts[i2].y - ny2 * half;
        ctx.lineTo(px2, py2);
      }
      ctx.closePath();
    }
    /* the shoreline wobbles bank to bank — no ruler ever touched it */
    ctx.fillStyle = PAL.shore;
    bankPolygon(18, 1, 16); ctx.fill();
    /* patchy ground-toned speckles scattered over the shore band, so
       the bank reads as trampled earth and grass, not a road shoulder */
    ctx.fillStyle = "rgba(88, 94, 50, 0.22)";
    for (var spi = 0; spi < rpts.length; spi++) {
      var spp = rpts[spi];
      if (spp.x < cam.x - 200 || spp.x > cam.x + EW.VIEW_W + 200 || spp.y < cam.y - 120 || spp.y > cam.y + EW.VIEW_H + 120) continue;
      var spa = rpts[Math.max(0, spi - 1)], spb = rpts[Math.min(rpts.length - 1, spi + 1)];
      var sdx = spb.x - spa.x, sdy = spb.y - spa.y, sdl = Math.sqrt(sdx * sdx + sdy * sdy) || 1;
      var snx = -sdy / sdl, sny = sdx / sdl;
      for (var spk = 0; spk < 3; spk++) {
        var sph = hash2(spi * 7.31 + spk * 131.7, 17.3);
        var spside = sph < 0.5 ? -1 : 1;
        var spoff = spp.hw + 2 + sph * 15;
        ctx.beginPath();
        ctx.ellipse(spp.x + snx * spside * spoff, spp.y + sny * spside * spoff + (sph - 0.5) * 22, 5 + sph * 9, 3 + sph * 4, sph * 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = PAL.waterDeep;
    bankPolygon(0, 1, 9); ctx.fill();
    ctx.fillStyle = "rgba(26,44,50,0.45)";
    bankPolygon(0, 0.7); ctx.fill();
    /* depth patches: darker pools and pale drifts along the channel,
       so the water reads as moving depths, not a painted stripe */
    for (var dpi = 0; dpi < rpts.length; dpi += 2) {
      var dpp = rpts[dpi];
      if (dpp.x < cam.x - 160 || dpp.x > cam.x + EW.VIEW_W + 160 || dpp.y < cam.y - 160 || dpp.y > cam.y + EW.VIEW_H + 160) continue;
      var dOff = (hash2(dpi * 3.9, 8.4) - 0.5) * dpp.hw * 0.55;
      ctx.fillStyle = dpi % 4 === 0 ? "rgba(18,34,40,0.20)" : "rgba(130,168,176,0.10)";
      ctx.beginPath();
      ctx.ellipse(dpp.x + dOff, dpp.y + (hash2(dpi * 6.1, 4.2) - 0.5) * 60, dpp.hw * (0.42 + hash2(dpi, 1.1) * 0.2), 26 + hash2(dpi, 9.9) * 22, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    /* the current: short pale streaks drifting downstream, staggered
       off-centre so the eye reads water, never a road */
    ctx.strokeStyle = "rgba(235,246,248,0.10)"; ctx.lineWidth = 2.2; ctx.lineCap = "round";
    ctx.setLineDash([7, 53]);
    ctx.lineDashOffset = -t * 46;
    var threadOffs = [-0.45, 0.32];
    for (var thi = 0; thi < threadOffs.length; thi++) {
      ctx.beginPath();
      for (i = 0; i < rpts.length; i++) {
        var pa3 = rpts[Math.max(0, i - 1)], pb3 = rpts[Math.min(rpts.length - 1, i + 1)];
        var dx3 = pb3.x - pa3.x, dy3 = pb3.y - pa3.y, dl3 = Math.sqrt(dx3 * dx3 + dy3 * dy3) || 1;
        var px3 = rpts[i].x + (-dy3 / dl3) * rpts[i].hw * threadOffs[thi];
        var py3 = rpts[i].y + (dx3 / dl3) * rpts[i].hw * threadOffs[thi];
        if (i === 0) ctx.moveTo(px3, py3); else ctx.lineTo(px3, py3);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    /* sparkles blinking on the moving water */
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    for (i = 0; i < rpts.length; i++) {
      var rp2 = rpts[i];
      if (rp2.x < cam.x - 100 || rp2.x > cam.x + EW.VIEW_W + 100 || rp2.y < cam.y - 160 || rp2.y > cam.y + EW.VIEW_H + 160) continue;
      var sa2 = 0.5 + 0.5 * Math.sin(t * 2 + i * 1.7);
      if (sa2 < 0.6) continue;
      ctx.globalAlpha = (sa2 - 0.6) * 1.2;
      ctx.beginPath();
      ctx.ellipse(rp2.x + (hash2(i * 3.1, 7.7) - 0.5) * rp2.hw, rp2.y + (hash2(i * 5.9, 1.3) - 0.5) * 90, 4, 1.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* ---- ponds: wobbly sand shore, two-tone water, living shimmer ---- */
  for (var pondIdx = 0; pondIdx < world.ponds.length; pondIdx++) {
  var pond = world.ponds[pondIdx];
  function pondPath(scale, wobble, seed) {
    ctx.beginPath();
    var n = 26;
    for (var k = 0; k <= n; k++) {
      var a = (k / n) * Math.PI * 2;
      var w = 1 + (hash2(seed + k * 2.9, 4.4) - 0.5) * wobble + Math.sin(a * 3 + t * 0.7 + seed) * 0.006;
      var px = pond.x + Math.cos(a) * pond.rx * scale * w;
      var py = pond.y + Math.sin(a) * pond.ry * scale * w;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  ctx.fillStyle = PAL.shore;
  pondPath(1.045, 0.05, 3.1); ctx.fill();
  ctx.fillStyle = "rgba(84,74,50,0.35)";
  pondPath(1.06, 0.05, 3.1); ctx.stroke();
  ctx.fillStyle = PAL.waterDeep;
  pondPath(1.0, 0.035, 7.7); ctx.fill();
  ctx.save();
  pondPath(0.99, 0.03, 7.7); ctx.clip();
  ctx.fillStyle = PAL.waterLight;
  ctx.beginPath(); ctx.ellipse(pond.x - 26, pond.y - 18, pond.rx * 0.8, pond.ry * 0.72, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(30,48,54,0.35)";
  ctx.beginPath(); ctx.ellipse(pond.x + pond.rx * 0.42, pond.y + pond.ry * 0.4, pond.rx * 0.42, pond.ry * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  /* drifting shimmer bands */
  ctx.strokeStyle = "rgba(235,246,248,0.20)"; ctx.lineWidth = 2;
  for (i = 0; i < 4; i++) {
    var wy = pond.y - 60 + i * 38 + Math.sin(t * 0.8 + i * 2.1) * 4;
    var wxOff = Math.sin(t * 0.45 + i * 3) * 26;
    ctx.beginPath(); ctx.ellipse(pond.x + wxOff, wy, 52 - i * 6, 6, 0, 0.3, Math.PI - 0.3); ctx.stroke();
  }
  /* sparkles that blink on the surface */
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (i = 0; i < 9; i++) {
    var sa = 0.5 + 0.5 * Math.sin(t * 2.1 + i * 1.93);
    if (sa < 0.55) continue;
    var spx = pond.x + (hash2(i * 3.7, 9.2) - 0.5) * pond.rx * 1.5;
    var spy = pond.y + (hash2(i * 5.3, 2.8) - 0.5) * pond.ry * 1.4;
    ctx.globalAlpha = (sa - 0.55) * 1.1;
    ctx.beginPath(); ctx.ellipse(spx, spy, 3.4, 1.1, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  /* rain ripples spreading on the pond */
  if (state.weather && state.weather.kind === "rain") {
    ctx.strokeStyle = "rgba(230,242,255,0.5)"; ctx.lineWidth = 1.4;
    for (i = 0; i < 7; i++) {
      var rp = (t * 0.75 + i * 0.31) % 1;
      var rx2 = pond.x + Math.sin(i * 12.9 + 2) * pond.rx * 0.62;
      var ry2 = pond.y + Math.cos(i * 9.7 + 1) * pond.ry * 0.58;
      ctx.globalAlpha = (1 - rp) * 0.5;
      ctx.beginPath(); ctx.ellipse(rx2, ry2, 4 + rp * 24, (4 + rp * 24) * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  } /* end pond loop */

  /* ---- grass: three blades a tuft, breathing with the wind ---- */
  var gust = Math.sin(t * 0.6) * 0.5 + Math.sin(t * 1.7) * 0.2;
  ctx.lineWidth = 1.8; ctx.lineCap = "round";
  for (var tonePass = 0; tonePass < 2; tonePass++) {
    ctx.strokeStyle = tonePass === 0 ? "#475e30" : "#6d7f45";
    ctx.beginPath();
    for (i = 0; i < world.grass.length; i++) {
      var g = world.grass[i];
      if (g.hide) continue;
      if (g.x < cam.x - 20 || g.x > cam.x + EW.VIEW_W + 20 || g.y < cam.y - 20 || g.y > cam.y + EW.VIEW_H + 20) continue;
      var ph = hash2(g.x, g.y) * Math.PI * 2;
      if ((tonePass === 0) !== (ph < Math.PI)) continue;
      var lean = g.lean + (Math.sin(t * 1.6 + ph) * 0.16 + gust * 0.1) * (0.6 + g.s * 0.4);
      for (var b = 0; b < 3; b++) {
        var bx2 = g.x + (b - 1) * 3.2;
        var bh = (5.5 + b * 1.3) * g.s;
        ctx.moveTo(bx2, g.y);
        ctx.quadraticCurveTo(bx2 + lean * bh * 0.4, g.y - bh * 0.6, bx2 + lean * bh, g.y - bh);
      }
    }
    ctx.stroke();
  }
  /* tiny ground flowers: a pale heart on a darker cup */
  for (i = 0; i < world.flowers.length; i++) {
    var fl2 = world.flowers[i];
    if (fl2.hide) continue;
    if (fl2.x < cam.x - 10 || fl2.x > cam.x + EW.VIEW_W + 10 || fl2.y < cam.y - 10 || fl2.y > cam.y + EW.VIEW_H + 10) continue;
    var fsway = Math.sin(t * 1.5 + fl2.x * 0.4) * 0.7;
    ctx.fillStyle = "rgba(52,74,36,0.9)";
    ctx.beginPath(); ctx.arc(fl2.x, fl2.y + 1, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = fl2.c > 0.66 ? "#dedaf2" : (fl2.c > 0.33 ? "#e9c766" : "#dd90b2");
    ctx.beginPath(); ctx.arc(fl2.x + fsway, fl2.y - 1.4, 1.9, 0, Math.PI * 2); ctx.fill();
  }

  /* biome seam scatter: tufts, dry tufts and pebbles straddling the
     desert and highland borders, so no border is a clean colour cut */
  for (i = 0; i < world.mixDeco.length; i++) {
    var md = world.mixDeco[i];
    if (md.x < cam.x - 20 || md.x > cam.x + EW.VIEW_W + 20 || md.y < cam.y - 20 || md.y > cam.y + EW.VIEW_H + 20) continue;
    if (md.kind === "pebble") {
      ctx.fillStyle = "rgba(122,116,100,0.8)";
      ctx.beginPath(); ctx.ellipse(md.x, md.y, 4.6 * md.s, 3 * md.s, md.seed, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(210,204,186,0.35)";
      ctx.beginPath(); ctx.ellipse(md.x - 1.2 * md.s, md.y - 1 * md.s, 1.8 * md.s, 1.1 * md.s, md.seed, 0, Math.PI * 2); ctx.fill();
    } else {
      var mlean = Math.sin(t * 1.6 + md.seed * 7) * 0.14 + md.seed * 0.06;
      ctx.strokeStyle = md.kind === "drytuft" ? "#a68d54" : "#5c7038";
      ctx.lineWidth = 1.7; ctx.lineCap = "round";
      ctx.beginPath();
      for (var mb = 0; mb < 3; mb++) {
        var mbx = md.x + (mb - 1) * 3;
        var mbh = (5 + mb * 1.2) * md.s;
        ctx.moveTo(mbx, md.y);
        ctx.quadraticCurveTo(mbx + mlean * mbh * 0.4, md.y - mbh * 0.6, mbx + mlean * mbh, md.y - mbh);
      }
      ctx.stroke();
    }
  }

  /* ground pickups lie flat, under everything that walks */
  for (i = 0; i < state.pickups.length; i++) {
    var pk = state.pickups[i];
    if (pk.x < cam.x - 30 || pk.x > cam.x + EW.VIEW_W + 30 || pk.y < cam.y - 30 || pk.y > cam.y + EW.VIEW_H + 30) continue;
    drawPickup(ctx, pk, t);
  }

  /* y-sorted drawables: resources, fires, walls, wildlife, wolves, player */
  var drawables = [];
  for (i = 0; i < world.resources.length; i++) drawables.push({ y: world.resources[i].y + 8, kind: "res", o: world.resources[i] });
  for (i = 0; i < world.flowerPatches.length; i++) drawables.push({ y: world.flowerPatches[i].y + 4, kind: "flower", o: world.flowerPatches[i] });
  for (i = 0; i < world.desertDeco.length; i++) drawables.push({ y: world.desertDeco[i].y + 4, kind: "deco", o: world.desertDeco[i] });
  for (i = 0; i < world.edgeDeco.length; i++) drawables.push({ y: world.edgeDeco[i].y + 6, kind: "rim", o: world.edgeDeco[i] });
  for (i = 0; i < world.fires.length; i++) drawables.push({ y: world.fires[i].y + 10, kind: "fire", o: world.fires[i] });
  for (i = 0; i < world.walls.length; i++) { if (!world.walls[i].dead) drawables.push({ y: world.walls[i].y + 6, kind: "wall", o: world.walls[i] }); }
  for (i = 0; i < state.animals.length; i++) drawables.push({ y: state.animals[i].y + 10, kind: "animal", o: state.animals[i] });
  for (i = 0; i < state.wolves.length; i++) drawables.push({ y: state.wolves[i].y + 10, kind: "wolf", o: state.wolves[i] });
  for (i = 0; i < state.shadows.length; i++) drawables.push({ y: state.shadows[i].y + 10, kind: "shadow", o: state.shadows[i] });
  drawables.push({ y: state.player.y + 12, kind: "player", o: state.player });
  drawables.sort(function (a, b) { return a.y - b.y; });
  for (i = 0; i < drawables.length; i++) {
    var d = drawables[i];
    if (d.o.x < cam.x - 90 || d.o.x > cam.x + EW.VIEW_W + 90 || d.o.y < cam.y - 110 || d.o.y > cam.y + EW.VIEW_H + 90) continue;
    if (d.kind === "res") {
      if (d.o.kind === "tree") drawTree(ctx, d.o, t);
      else if (d.o.kind === "rock") drawRock(ctx, d.o);
      else if (d.o.kind === "cactus") drawCactus(ctx, d.o, t);
      else drawBush(ctx, d.o, t);
    } else if (d.kind === "flower") drawFlowerPatch(ctx, d.o, t);
    else if (d.kind === "deco") drawDesertDeco(ctx, d.o);
    else if (d.kind === "rim") drawRimDeco(ctx, d.o);
    else if (d.kind === "fire") drawFire(ctx, d.o, t);
    else if (d.kind === "wall") drawWall(ctx, d.o);
    else if (d.kind === "animal") drawAnimal(ctx, d.o, t);
    else if (d.kind === "wolf") drawWolf(ctx, d.o, t);
    else if (d.kind === "shadow") drawShadow(ctx, d.o, t);
    else drawPlayer(ctx, d.o, t);
  }

  /* fishing line + bobber, over the water */
  if (state.fishing) {
    var fp = state.player, ff = state.fishing;
    ctx.strokeStyle = "rgba(240,240,230,0.8)"; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(fp.x + fp.facingX * 12, fp.y - 8);
    ctx.quadraticCurveTo((fp.x + ff.bx) / 2, Math.min(fp.y, ff.by) - 26, ff.bx, ff.by);
    ctx.stroke();
    var dip = ff.stage === "bite" ? Math.sin(t * 26) * 2.4 : Math.sin(t * 3.2) * 1.1;
    ctx.fillStyle = "#e8e4da";
    ctx.beginPath(); ctx.arc(ff.bx, ff.by + dip, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#b04a41";
    ctx.beginPath(); ctx.arc(ff.bx, ff.by + dip, 4.4, Math.PI, Math.PI * 2); ctx.fill();
    if (ff.stage === "wait") {
      ctx.strokeStyle = "rgba(230,242,255,0.4)"; ctx.lineWidth = 1.2;
      var wr = 5 + (t * 9 % 12);
      ctx.beginPath(); ctx.ellipse(ff.bx, ff.by, wr, wr * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (ff.stage === "bite") {
      ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 1.6;
      var br = 6 + (t * 30 % 16);
      ctx.beginPath(); ctx.ellipse(ff.bx, ff.by, br, br * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.font = "800 22px sans-serif"; ctx.textAlign = "center";
      ctx.lineWidth = 4; ctx.strokeStyle = "rgba(10,10,20,0.8)";
      ctx.strokeText("!", ff.bx, ff.by - 16 + Math.sin(t * 10) * 2);
      ctx.fillStyle = "#ffd76e";
      ctx.fillText("!", ff.bx, ff.by - 16 + Math.sin(t * 10) * 2);
    }
  }

  /* particles */
  for (i = 0; i < state.particles.length; i++) {
    pt = state.particles[i];
    var a = EW.clamp(pt.life / pt.maxLife, 0, 1);
    var sz = pt.shrink ? pt.size * a : pt.size;
    if (pt.color === "ember") ctx.fillStyle = "rgba(255," + Math.floor(140 + 90 * a) + ",40," + (0.85 * a) + ")";
    else if (pt.color === "leaf") ctx.fillStyle = "rgba(96,138,74," + a + ")";
    else if (pt.color === "chip") ctx.fillStyle = "rgba(148,146,150," + a + ")";
    else if (pt.color === "berry") ctx.fillStyle = "rgba(176,74,65," + a + ")";
    else if (pt.color === "blood") ctx.fillStyle = "rgba(172,52,40," + a + ")";
    else if (pt.color === "petal") ctx.fillStyle = "rgba(221,144,178," + a + ")";
    else if (pt.color === "shade") ctx.fillStyle = "rgba(88,62,150," + a + ")";
    else ctx.fillStyle = "rgba(255,220,150," + a + ")";
    ctx.beginPath(); ctx.arc(pt.x, pt.y, Math.max(0.4, sz), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  /* ---- colour grade + day/night lighting (screen space) ---- */
  if (dark > 0.01 || state.duskWarm > 0.01 || state.phaseName === "Dawn" || state.phaseName === "Day") {
    var lc = getLightCanvas(), lctx = lc.getContext("2d");
    lctx.clearRect(0, 0, EW.VIEW_W, EW.VIEW_H);
    lctx.fillStyle = "rgba(10,13,40," + dark.toFixed(3) + ")";
    lctx.fillRect(0, 0, EW.VIEW_W, EW.VIEW_H);
    /* phase grading: dawn blush, dusk ember, a breath of noon warmth */
    if (state.phaseName === "Dawn") {
      lctx.fillStyle = "rgba(255,166,130,0.10)";
      lctx.fillRect(0, 0, EW.VIEW_W, EW.VIEW_H);
    } else if (state.phaseName === "Day" && dark < 0.05) {
      lctx.fillStyle = "rgba(255,240,200,0.045)";
      lctx.fillRect(0, 0, EW.VIEW_W, EW.VIEW_H);
    }
    if (state.duskWarm > 0.01) {
      lctx.fillStyle = "rgba(255,120,40," + (state.duskWarm * 0.13).toFixed(3) + ")";
      lctx.fillRect(0, 0, EW.VIEW_W, EW.VIEW_H);
    }
    /* cut light holes */
    lctx.globalCompositeOperation = "destination-out";
    function hole(x, y, r, strength) {
      var gr = lctx.createRadialGradient(x, y, r * 0.12, x, y, r);
      gr.addColorStop(0, "rgba(255,255,255," + strength + ")");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      lctx.fillStyle = gr;
      lctx.beginPath(); lctx.arc(x, y, r, 0, Math.PI * 2); lctx.fill();
    }
    if (dark > 0.03) {
      /* fog closes the world in: every light holds a smaller circle */
      var fogShrink = state.weather && state.weather.kind === "fog" ? 0.62 : 1;
      hole(state.player.x - cam.x, state.player.y - cam.y, 120 * fogShrink, Math.min(0.85, dark + 0.25));
      for (i = 0; i < world.fires.length; i++) {
        var f = world.fires[i];
        if (f.fuel <= 0) continue;
        var flick = 1 + Math.sin(t * 9 + f.x * 0.7) * 0.05;
        hole(f.x - cam.x, f.y - cam.y, 185 * flick * fogShrink, 0.97);
      }
    }
    lctx.globalCompositeOperation = "source-over";
    ctx.drawImage(lc, 0, 0);

    /* stars, visible through the dark */
    if (dark > 0.25) {
      ctx.fillStyle = "#ffffff";
      for (i = 0; i < world.stars.length; i++) {
        var st = world.stars[i];
        var tw = 0.5 + 0.5 * Math.sin(t * 1.7 + st.tw);
        ctx.globalAlpha = (dark - 0.2) * 1.4 * (0.35 + 0.65 * tw);
        ctx.beginPath(); ctx.arc(st.x * EW.VIEW_W, st.y * EW.VIEW_H, st.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      /* moon — on a full-moon night it hangs huge and bright */
      if (state.fullMoon) {
        var halo = ctx.createRadialGradient(EW.VIEW_W - 96, 84, 10, EW.VIEW_W - 96, 84, 110);
        halo.addColorStop(0, "rgba(230,236,255,0.4)");
        halo.addColorStop(1, "rgba(230,236,255,0)");
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(EW.VIEW_W - 96, 84, 110, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(242,244,255,0.98)";
        ctx.beginPath(); ctx.arc(EW.VIEW_W - 96, 84, 36, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(186,194,220,0.55)";
        ctx.beginPath(); ctx.arc(EW.VIEW_W - 108, 74, 8, 0, Math.PI * 2); ctx.arc(EW.VIEW_W - 82, 96, 6, 0, Math.PI * 2); ctx.arc(EW.VIEW_W - 92, 102, 4, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = "rgba(238,240,255,0.92)";
        ctx.beginPath(); ctx.arc(EW.VIEW_W - 90, 74, 21, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(190,198,220,0.5)";
        ctx.beginPath(); ctx.arc(EW.VIEW_W - 97, 68, 5, 0, Math.PI * 2); ctx.arc(EW.VIEW_W - 82, 82, 3.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    /* warm fire glow, additive */
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (i = 0; i < world.fires.length; i++) {
      var f2 = world.fires[i];
      if (f2.fuel <= 0) continue;
      var sx = f2.x - cam.x, sy = f2.y - cam.y;
      if (sx < -220 || sx > EW.VIEW_W + 220 || sy < -220 || sy > EW.VIEW_H + 220) continue;
      var gg = ctx.createRadialGradient(sx, sy - 6, 4, sx, sy - 6, 150);
      gg.addColorStop(0, "rgba(255,150,50," + (0.16 + dark * 0.22) + ")");
      gg.addColorStop(1, "rgba(255,120,30,0)");
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(sx, sy - 6, 150, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    /* fireflies at dusk/night */
    if (dark > 0.18) {
      ctx.fillStyle = "rgba(220,255,150,0.8)";
      for (i = 0; i < 14; i++) {
        var fx = ((i * 173.3 + Math.sin(t * 0.4 + i * 2.4) * 34 + cam.x * 0.92) % EW.VIEW_W + EW.VIEW_W) % EW.VIEW_W;
        var fy = ((i * 97.7 + Math.cos(t * 0.33 + i * 1.7) * 26 + cam.y * 0.92) % EW.VIEW_H + EW.VIEW_H) % EW.VIEW_H;
        var fa = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.3));
        ctx.globalAlpha = fa * Math.min(1, dark);
        ctx.beginPath(); ctx.arc(fx, fy, 1.7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  /* drifting pollen and dust, catching the light by day */
  if (dark < 0.4) {
    ctx.fillStyle = "rgba(255,244,200,1)";
    for (i = 0; i < 22; i++) {
      var mx2 = ((i * 211.3 + t * (6 + (i % 5)) + Math.sin(t * 0.5 + i * 2.1) * 22 + cam.x * 0.96) % EW.VIEW_W + EW.VIEW_W) % EW.VIEW_W;
      var my2 = ((i * 149.7 + Math.sin(t * 0.35 + i * 1.4) * 30 + cam.y * 0.96) % EW.VIEW_H + EW.VIEW_H) % EW.VIEW_H;
      ctx.globalAlpha = (0.05 + 0.1 * (0.5 + 0.5 * Math.sin(t * 1.3 + i * 2.7))) * (1 - dark * 1.8);
      ctx.beginPath(); ctx.arc(mx2, my2, 1.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* low fog bands that crawl at dawn and dusk */
  var fogAmt = state.phaseName === "Dawn" ? 0.10 : (state.phaseName === "Dusk" ? 0.07 : 0);
  if (state.weather && state.weather.kind === "rain") fogAmt += 0.04;
  if (fogAmt > 0) {
    for (i = 0; i < 3; i++) {
      var fyy = EW.VIEW_H * (0.3 + i * 0.24) + Math.sin(t * 0.11 + i * 2.2) * 14;
      var fxx = ((t * (9 + i * 4) + i * 430) % (EW.VIEW_W + 700)) - 350;
      var fg = ctx.createRadialGradient(fxx, fyy, 10, fxx, fyy, 330);
      fg.addColorStop(0, "rgba(226,232,238," + fogAmt.toFixed(3) + ")");
      fg.addColorStop(1, "rgba(226,232,238,0)");
      ctx.fillStyle = fg;
      ctx.save(); ctx.translate(fxx, fyy); ctx.scale(1, 0.16); ctx.translate(-fxx, -fyy);
      ctx.beginPath(); ctx.arc(fxx, fyy, 330, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  /* cold vignette when freezing */
  if (state.freezing) {
    var vg = ctx.createRadialGradient(EW.VIEW_W / 2, EW.VIEW_H / 2, EW.VIEW_H * 0.36, EW.VIEW_W / 2, EW.VIEW_H / 2, EW.VIEW_H * 0.78);
    vg.addColorStop(0, "rgba(160,210,255,0)");
    vg.addColorStop(1, "rgba(160,210,255,0.34)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, EW.VIEW_W, EW.VIEW_H);
  }

  /* purple dread closes in as sanity frays */
  if (state.player.sanity !== undefined && state.player.sanity < 35) {
    var dread = (1 - state.player.sanity / 35) * (0.2 + 0.07 * Math.sin(t * 2.3));
    var pg = ctx.createRadialGradient(EW.VIEW_W / 2, EW.VIEW_H / 2, EW.VIEW_H * 0.3, EW.VIEW_W / 2, EW.VIEW_H / 2, EW.VIEW_H * 0.75);
    pg.addColorStop(0, "rgba(64,32,110,0)");
    pg.addColorStop(1, "rgba(64,32,110," + dread.toFixed(3) + ")");
    ctx.fillStyle = pg;
    ctx.fillRect(0, 0, EW.VIEW_W, EW.VIEW_H);
  }

  /* rain streaks (screen space, slanted by the wind) */
  if (state.weather && state.weather.kind === "rain") {
    ctx.strokeStyle = "rgba(174,196,228,0.42)"; ctx.lineWidth = 1.4; ctx.lineCap = "round";
    ctx.beginPath();
    for (i = 0; i < 120; i++) {
      var sx = ((i * 131.7 + t * 150) % (EW.VIEW_W + 80)) - 40;
      var sy = ((i * 89.31 + t * 660) % (EW.VIEW_H + 80)) - 40;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 3.5, sy + 14);
    }
    ctx.stroke();
    /* a wet sheen over the whole scene */
    ctx.fillStyle = "rgba(70,90,130,0.07)";
    ctx.fillRect(0, 0, EW.VIEW_W, EW.VIEW_H);
  }

  /* fog weather: a low white tide that swallows the world's edges */
  if (state.weather && state.weather.kind === "fog") {
    ctx.fillStyle = "rgba(226,232,238,0.14)";
    ctx.fillRect(0, 0, EW.VIEW_W, EW.VIEW_H);
    for (i = 0; i < 5; i++) {
      var fx2 = ((t * (12 + i * 5) + i * 510) % (EW.VIEW_W + 800)) - 400;
      var fy2 = EW.VIEW_H * (0.16 + i * 0.19) + Math.sin(t * 0.13 + i * 2.6) * 18;
      var fg2 = ctx.createRadialGradient(fx2, fy2, 10, fx2, fy2, 380);
      fg2.addColorStop(0, "rgba(232,238,244,0.20)");
      fg2.addColorStop(1, "rgba(232,238,244,0)");
      ctx.fillStyle = fg2;
      ctx.save(); ctx.translate(fx2, fy2); ctx.scale(1, 0.22); ctx.translate(-fx2, -fy2);
      ctx.beginPath(); ctx.arc(fx2, fy2, 380, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  /* lightning flash washes the scene for a frame or two */
  if (state.lightning > 0.01) {
    ctx.fillStyle = "rgba(238,242,255," + (state.lightning * 0.32).toFixed(3) + ")";
    ctx.fillRect(0, 0, EW.VIEW_W, EW.VIEW_H);
  }

  /* ---- finish: a permanent soft vignette and a breath of film grain ---- */
  var ev2 = ctx.createRadialGradient(EW.VIEW_W / 2, EW.VIEW_H / 2, EW.VIEW_H * 0.42, EW.VIEW_W / 2, EW.VIEW_H / 2, EW.VIEW_H * 0.92);
  ev2.addColorStop(0, "rgba(12,12,8,0)");
  ev2.addColorStop(1, "rgba(12,12,8,0.20)");
  ctx.fillStyle = ev2;
  ctx.fillRect(0, 0, EW.VIEW_W, EW.VIEW_H);
  var gt = getGrainTile();
  var gox = (Math.floor(t * 9) * 61) % 256, goy = (Math.floor(t * 9) * 97) % 256;
  ctx.globalAlpha = 0.05;
  for (var gx3 = -gox; gx3 < EW.VIEW_W; gx3 += 256)
    for (var gy3 = -goy; gy3 < EW.VIEW_H; gy3 += 256)
      ctx.drawImage(gt, gx3, gy3);
  ctx.globalAlpha = 1;
};

/* ---- minimap: the whole wilds on a postcard ----
   Terrain blocks from EW.ZONES, blue for the ponds, a warm dot for every
   lit campfire, and a white arrow for the player. Drawn on its own small
   canvas so it stays crisp over the painted scene. */
EW.drawMinimap = function (state, mctx, size) {
  var world = state.world;
  var s = size / EW.WORLD_W;
  mctx.clearRect(0, 0, size, size);
  mctx.fillStyle = "#3d4a2a";
  mctx.fillRect(0, 0, size, size);
  function rect(z, col) {
    mctx.fillStyle = col;
    mctx.fillRect(z.x * s, z.y * s, z.w * s, z.h * s);
  }
  rect(EW.ZONES.forest, "rgba(30,50,24,0.9)");
  rect(EW.ZONES.berry, "rgba(104,116,60,0.5)");
  rect(EW.ZONES.meadow, "rgba(140,150,92,0.35)");
  rect(EW.ZONES.highland, "rgba(116,102,78,0.85)");
  /* the desert with its true ragged outline, not a rectangle */
  mctx.save();
  mctx.scale(s, s);
  mctx.fillStyle = "rgba(194,164,104,0.9)";
  desertPath(mctx, 0); mctx.fill();
  mctx.restore();
  /* the rim: a broken dark frame of treeline ticks */
  mctx.fillStyle = "rgba(22,30,16,0.85)";
  for (i = 0; i < world.edgeDeco.length; i += 2) {
    var ed = world.edgeDeco[i];
    mctx.fillRect(ed.x * s - 1.1, ed.y * s - 1.1, 2.2, 2.2);
  }
  /* the river: a blue thread down the eastern wilds */
  mctx.strokeStyle = "#527d84"; mctx.lineWidth = 3; mctx.lineJoin = "round";
  mctx.beginPath();
  for (var i = 0; i < world.river.pts.length; i++) {
    var rp3 = world.river.pts[i];
    if (i === 0) mctx.moveTo(rp3.x * s, rp3.y * s); else mctx.lineTo(rp3.x * s, rp3.y * s);
  }
  mctx.stroke();
  /* ponds */
  mctx.fillStyle = "#527d84";
  for (var i = 0; i < world.ponds.length; i++) {
    var pd = world.ponds[i];
    mctx.beginPath();
    mctx.ellipse(pd.x * s, pd.y * s, pd.rx * s, pd.ry * s, 0, 0, Math.PI * 2);
    mctx.fill();
  }
  /* lit campfires */
  for (i = 0; i < world.fires.length; i++) {
    var f = world.fires[i];
    if (f.fuel <= 0) continue;
    mctx.fillStyle = "#ffb347";
    mctx.strokeStyle = "rgba(30,16,0,0.8)"; mctx.lineWidth = 1;
    mctx.beginPath(); mctx.arc(f.x * s, f.y * s, 3, 0, Math.PI * 2); mctx.fill(); mctx.stroke();
  }
  /* the Alpha, while it lives: a red mark no one should walk toward */
  if (state.wolves) {
    for (i = 0; i < state.wolves.length; i++) {
      var aw = state.wolves[i];
      if (!aw.alpha || aw.dead) continue;
      mctx.fillStyle = "#ff3524";
      mctx.strokeStyle = "rgba(20,0,0,0.85)"; mctx.lineWidth = 1;
      mctx.beginPath(); mctx.arc(aw.x * s, aw.y * s, 3.6, 0, Math.PI * 2); mctx.fill(); mctx.stroke();
    }
  }
  /* the player: a white arrow on the facing */
  var p = state.player;
  var px = p.x * s, py = p.y * s;
  var ang = Math.atan2(p.facingY, p.facingX);
  mctx.save();
  mctx.translate(px, py); mctx.rotate(ang);
  mctx.fillStyle = "#fff6da";
  mctx.strokeStyle = "rgba(16,18,10,0.9)"; mctx.lineWidth = 1.2;
  mctx.beginPath();
  mctx.moveTo(6.5, 0); mctx.lineTo(-4.5, -4); mctx.lineTo(-2.2, 0); mctx.lineTo(-4.5, 4);
  mctx.closePath(); mctx.fill(); mctx.stroke();
  mctx.restore();
};
