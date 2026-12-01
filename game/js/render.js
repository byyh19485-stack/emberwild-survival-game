"use strict";
/* Emberwild — all canvas drawing: terrain, resources, creatures, the
   player, campfires, and the day/night lighting pass. */
window.EW = window.EW || {};

EW.VIEW_W = 1280;
EW.VIEW_H = 800;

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
  ctx.save(); ctx.translate(r.x, r.y);
  /* shadow */
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.beginPath(); ctx.ellipse(6, 10, 30 * s, 10 * s, 0, 0, Math.PI * 2); ctx.fill();
  if (r.hp <= 0) { /* stump */
    ctx.fillStyle = "#7a5a38";
    ctx.beginPath(); ctx.ellipse(0, 4, 13 * s, 7 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#a8834f";
    ctx.beginPath(); ctx.ellipse(0, 2, 10 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore(); return;
  }
  var sway = Math.sin(t * 0.9 + r.sway) * 2.2;
  /* trunk */
  ctx.fillStyle = "#6d4c2f";
  ctx.fillRect(-4.5 * s, -16 * s, 9 * s, 22 * s);
  /* canopy layers */
  var greens = ["#2e5d33", "#35703c", "#418549"];
  for (var i = 0; i < 3; i++) {
    ctx.fillStyle = greens[i];
    ctx.beginPath();
    ctx.arc(sway * (i + 1) * 0.4, (-30 - i * 13) * s, (26 - i * 4.5) * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(255,255,220,0.10)";
  ctx.beginPath(); ctx.arc(sway - 8 * s, -52 * s, 11 * s, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawRock(ctx, r) {
  var s = r.scale;
  ctx.save(); ctx.translate(r.x, r.y);
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.beginPath(); ctx.ellipse(5, 9, 27 * s, 9 * s, 0, 0, Math.PI * 2); ctx.fill();
  if (r.hp <= 0) { /* rubble */
    ctx.fillStyle = "#6f6f74";
    ctx.beginPath(); ctx.arc(-8, 4, 7 * s, 0, Math.PI * 2); ctx.arc(7, 6, 5.5 * s, 0, Math.PI * 2); ctx.arc(0, 0, 5 * s, 0, Math.PI * 2); ctx.fill();
    ctx.restore(); return;
  }
  ctx.fillStyle = "#83838c";
  ctx.beginPath();
  ctx.moveTo(-24 * s, 8 * s); ctx.lineTo(-14 * s, -14 * s); ctx.lineTo(2 * s, -22 * s);
  ctx.lineTo(18 * s, -10 * s); ctx.lineTo(24 * s, 8 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#9a9aa3";
  ctx.beginPath();
  ctx.moveTo(-14 * s, -14 * s); ctx.lineTo(2 * s, -22 * s); ctx.lineTo(8 * s, -2 * s); ctx.lineTo(-6 * s, 4 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.beginPath(); ctx.moveTo(-14 * s, -14 * s); ctx.lineTo(2 * s, -22 * s); ctx.lineTo(4 * s, -12 * s); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawBush(ctx, r, t) {
  var s = r.scale;
  ctx.save(); ctx.translate(r.x, r.y);
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.beginPath(); ctx.ellipse(4, 8, 22 * s, 8 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#3c7040";
  ctx.beginPath();
  ctx.arc(-11 * s, -4 * s, 13 * s, 0, Math.PI * 2);
  ctx.arc(10 * s, -5 * s, 14 * s, 0, Math.PI * 2);
  ctx.arc(0, -13 * s, 13 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#4c8a50";
  ctx.beginPath(); ctx.arc(-4 * s, -12 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
  if (r.hp > 0) {
    ctx.fillStyle = "#d8455e";
    var berries = [[-12, -8], [6, -16], [13, -3], [-2, -5], [-8, -18]];
    for (var i = 0; i < berries.length; i++) {
      ctx.beginPath(); ctx.arc(berries[i][0] * s, berries[i][1] * s, 3.1 * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.beginPath(); ctx.arc(-13 * s, -9 * s, 1.1 * s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawFire(ctx, f, t) {
  ctx.save(); ctx.translate(f.x, f.y);
  /* stone ring */
  ctx.fillStyle = "#75757d";
  var ring = [[-20, 6], [-12, 13], [0, 15], [13, 12], [20, 5], [15, -6], [-15, -6]];
  for (var i = 0; i < ring.length; i++) { ctx.beginPath(); ctx.arc(ring[i][0], ring[i][1], 5.4, 0, Math.PI * 2); ctx.fill(); }
  /* logs */
  ctx.strokeStyle = "#5d4023"; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-13, 8); ctx.lineTo(11, -2); ctx.moveTo(-11, -3); ctx.lineTo(13, 8); ctx.stroke();
  if (f.fuel > 0) {
    var fl = 1 + Math.sin(t * 11 + f.x) * 0.13 + Math.sin(t * 23 + f.y) * 0.07;
    /* flames */
    var grad = ctx.createRadialGradient(0, 0, 1, 0, 0, 26 * fl);
    grad.addColorStop(0, "rgba(255,236,170,0.95)");
    grad.addColorStop(0.45, "rgba(255,166,48,0.85)");
    grad.addColorStop(1, "rgba(233,84,20,0)");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.ellipse(0, -4, 21 * fl, 27 * fl, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffedb5";
    ctx.beginPath(); ctx.ellipse(0, -2, 7.5 * fl, 12 * fl, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = "rgba(40,40,44,0.9)";
    ctx.beginPath(); ctx.ellipse(0, 2, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawPlayer(ctx, p, t) {
  ctx.save(); ctx.translate(p.x, p.y);
  var bob = p.moving ? Math.sin(p.walkPhase) * 2 : Math.sin(t * 2) * 0.7;
  /* shadow */
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath(); ctx.ellipse(1, 15, 15, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(0, bob * 0.4);
  /* legs */
  ctx.fillStyle = "#3a3f52";
  var lp = p.moving ? Math.sin(p.walkPhase) * 6 : 0;
  ctx.fillRect(-9 + lp * 0.5, 6, 6.5, 10);
  ctx.fillRect(3 - lp * 0.5, 6, 6.5, 10);
  /* coat */
  ctx.fillStyle = "#2f7f86";
  ctx.beginPath();
  ctx.moveTo(-11, 8); ctx.lineTo(-9, -8); ctx.quadraticCurveTo(0, -13, 9, -8);
  ctx.lineTo(11, 8); ctx.closePath(); ctx.fill();
  /* backpack */
  ctx.fillStyle = "#a8642f";
  ctx.fillRect(-6, -4 - (p.facingY < -0.3 ? 0 : 3), 12, 10);
  /* head + hood */
  ctx.fillStyle = "#eec39a";
  ctx.beginPath(); ctx.arc(0, -17, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#256a70";
  ctx.beginPath(); ctx.arc(0, -18.5, 9.4, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  /* face direction tick */
  ctx.fillStyle = "#20303a";
  ctx.beginPath(); ctx.arc(p.facingX * 3.4, -16.6 + p.facingY * 1.6, 1.6, 0, Math.PI * 2); ctx.fill();
  /* held tool */
  if (p.attackT > 0) {
    var sw = (0.28 - p.attackT) / 0.28; /* 0..1 swing */
    var ang = Math.atan2(p.facingY, p.facingX) + EW.lerp(-1.5, 0.9, sw);
    ctx.strokeStyle = p.hasSpear ? "#c9a35f" : "#8d9099";
    ctx.lineWidth = 3.4; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(p.facingX * 8, -4);
    ctx.lineTo(p.facingX * 8 + Math.cos(ang) * (p.hasSpear ? 34 : 24), -4 + Math.sin(ang) * (p.hasSpear ? 34 : 24));
    ctx.stroke();
  } else if (p.hasSpear || p.hasAxe) {
    ctx.strokeStyle = p.hasSpear ? "#c9a35f" : "#8d9099";
    ctx.lineWidth = 3; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(9, -2); ctx.lineTo(17, -14); ctx.stroke();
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
  var bob = Math.sin(w.walkPhase) * 1.6;
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath(); ctx.ellipse(1, 13, 19, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.scale(w.facing, 1);
  ctx.translate(0, bob * 0.35);
  /* tail */
  ctx.strokeStyle = "#565b66"; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-16, -4); ctx.quadraticCurveTo(-26, -8 + Math.sin(t * 6 + w.walkPhase) * 2, -29, -2); ctx.stroke();
  /* body */
  ctx.fillStyle = w.hitFlash > 0 ? "#c8ccd6" : "#6d727e";
  ctx.beginPath(); ctx.ellipse(0, -3, 19, 10.5, 0, 0, Math.PI * 2); ctx.fill();
  /* legs */
  ctx.fillStyle = "#565b66";
  var lp = Math.sin(w.walkPhase) * 4;
  ctx.fillRect(-13 + lp * 0.4, 4, 5, 10); ctx.fillRect(8 - lp * 0.4, 4, 5, 10);
  /* head */
  ctx.fillStyle = w.hitFlash > 0 ? "#d6dae3" : "#7a7f8b";
  ctx.beginPath(); ctx.arc(17, -9, 9, 0, Math.PI * 2); ctx.fill();
  /* snout */
  ctx.beginPath(); ctx.moveTo(22, -12); ctx.lineTo(31, -7); ctx.lineTo(22, -4); ctx.closePath(); ctx.fill();
  /* ears */
  ctx.beginPath(); ctx.moveTo(11, -15); ctx.lineTo(13, -22); ctx.lineTo(17, -16); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(18, -16); ctx.lineTo(22, -21); ctx.lineTo(24, -14); ctx.closePath(); ctx.fill();
  /* eye — glows at night; under a full moon it burns bigger and redder */
  if (w.frenzy) {
    ctx.fillStyle = "rgba(255,60,40,0.35)";
    ctx.beginPath(); ctx.arc(19.5, -10, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ff2d1e";
    ctx.beginPath(); ctx.arc(19.5, -10, 2.6, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = "#ff5347";
    ctx.beginPath(); ctx.arc(19.5, -10, 1.9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  /* hp sliver when hurt */
  if (w.hp < w.maxHp) {
    ctx.save(); ctx.translate(w.x, w.y - 30);
    ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fillRect(-16, 0, 32, 4.5);
    ctx.fillStyle = "#e04c3c"; ctx.fillRect(-15, 1, 30 * EW.clamp(w.hp / w.maxHp, 0, 1), 2.5);
    ctx.restore();
  }
}

function drawAnimal(ctx, a, t) {
  ctx.save(); ctx.translate(a.x, a.y);
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.beginPath(); ctx.ellipse(1, 10, a.kind === "deer" ? 17 : 10, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.scale(a.facing, 1);
  var flash = a.hitFlash > 0;
  if (a.kind === "deer") {
    var bob = Math.sin(a.walkPhase) * 1.4;
    ctx.translate(0, bob * 0.3);
    /* legs */
    ctx.fillStyle = flash ? "#e8d9c0" : "#8a6a42";
    var lp = Math.sin(a.walkPhase) * 4;
    ctx.fillRect(-11 + lp * 0.4, 2, 4.4, 11); ctx.fillRect(7 - lp * 0.4, 2, 4.4, 11);
    /* body */
    ctx.fillStyle = flash ? "#f2e3c8" : "#b08954";
    ctx.beginPath(); ctx.ellipse(0, -4, 18, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,246,225,0.55)";
    ctx.beginPath(); ctx.ellipse(2, -1, 11, 5.4, 0, 0, Math.PI * 2); ctx.fill();
    /* neck + head */
    ctx.fillStyle = flash ? "#f2e3c8" : "#bb955e";
    ctx.beginPath(); ctx.ellipse(15, -11, 7.5, 5.4, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(21, -14, 5.2, 0, Math.PI * 2); ctx.fill();
    /* antlers on about half the deer */
    if ((Math.floor(a.x * 7 + a.y * 13) % 2) === 0) {
      ctx.strokeStyle = "#7d6242"; ctx.lineWidth = 1.8; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(19, -18); ctx.lineTo(16, -26); ctx.moveTo(17.4, -22); ctx.lineTo(13.5, -24);
      ctx.moveTo(23, -18); ctx.lineTo(22, -27); ctx.moveTo(22.6, -22.5); ctx.lineTo(19, -25.5);
      ctx.stroke();
    }
    /* white tail */
    ctx.fillStyle = "#f4ead2";
    ctx.beginPath(); ctx.arc(-17, -7, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#20303a";
    ctx.beginPath(); ctx.arc(23.4, -14.6, 1.3, 0, Math.PI * 2); ctx.fill();
  } else { /* rabbit */
    var hop = Math.abs(Math.sin(a.walkPhase)) * 3.2;
    ctx.translate(0, -hop * 0.4);
    ctx.fillStyle = flash ? "#e6e6ee" : "#9aa0ad";
    ctx.beginPath(); ctx.ellipse(0, -2, 10.5, 6.8, 0, 0, Math.PI * 2); ctx.fill();
    /* ears */
    ctx.strokeStyle = flash ? "#e6e6ee" : "#8b919e"; ctx.lineWidth = 2.6; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(7, -8); ctx.lineTo(5, -16); ctx.moveTo(10, -8); ctx.lineTo(10.5, -16.5); ctx.stroke();
    /* head */
    ctx.fillStyle = flash ? "#efeff5" : "#a7adb9";
    ctx.beginPath(); ctx.arc(9, -5, 5, 0, Math.PI * 2); ctx.fill();
    /* tail puff */
    ctx.fillStyle = "#eef0f4";
    ctx.beginPath(); ctx.arc(-10, -4, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#20303a";
    ctx.beginPath(); ctx.arc(11, -5.8, 1.1, 0, Math.PI * 2); ctx.fill();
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
  ctx.fillStyle = "rgba(0,0,0,0.16)";
  ctx.beginPath(); ctx.ellipse(1, 6, 17, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  var heads = [[-11, -3], [-4, -8], [4, -6], [11, -2], [0, -1], [-7, 3], [8, 3]];
  var cols = f.c > 0.66 ? ["#e8e6f7", "#cfc6f2"] : (f.c > 0.33 ? ["#f2d06b", "#e8b93e"] : ["#e58bb1", "#d16a96"]);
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
      ctx.fillStyle = "#fff3c4";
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
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath(); ctx.ellipse(1, 12, 15, 4.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.scale(s.facing, 1);
  var drift = Math.sin(t * 3.1 + s.wob) * 1.6;
  ctx.translate(0, drift * 0.4);
  /* body: a ragged column of dark, hem dissolving into wisps */
  ctx.fillStyle = s.hitFlash > 0 ? "rgba(96,74,140,0.92)" : "rgba(16,12,30,0.92)";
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
  ctx.strokeStyle = "rgba(0,0,0,0.25)"; ctx.lineWidth = 13; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(e.ax + 3, e.ay + 5); ctx.lineTo(e.bx + 3, e.by + 5); ctx.stroke();
  /* planks */
  ctx.strokeStyle = "#6d4c2f"; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(e.ax, e.ay); ctx.lineTo(e.bx, e.by); ctx.stroke();
  ctx.strokeStyle = "#86643d"; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(e.ax, e.ay - 1.5); ctx.lineTo(e.bx, e.by - 1.5); ctx.stroke();
  /* plank seams + posts */
  ctx.strokeStyle = "rgba(40,26,12,0.55)"; ctx.lineWidth = 1.6;
  var steps = 5;
  ctx.beginPath();
  for (var i = 1; i < steps; i++) {
    var px = e.ax + (e.bx - e.ax) * i / steps, py = e.ay + (e.by - e.ay) * i / steps;
    if (w.horiz) { ctx.moveTo(px, py - 5); ctx.lineTo(px, py + 5); }
    else { ctx.moveTo(px - 5, py); ctx.lineTo(px + 5, py); }
  }
  ctx.stroke();
  ctx.fillStyle = "#54391f";
  ctx.beginPath(); ctx.arc(e.ax, e.ay, 4.6, 0, Math.PI * 2); ctx.arc(e.bx, e.by, 4.6, 0, Math.PI * 2); ctx.fill();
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
  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.beginPath(); ctx.ellipse(0, 5, 10, 3.4, 0, 0, Math.PI * 2); ctx.fill();
  if (pk.kind === "rawfish") {
    ctx.fillStyle = "#b9c8d4";
    ctx.beginPath(); ctx.ellipse(0, 0, 10, 4.6, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(8, -1); ctx.lineTo(14, -5); ctx.lineTo(14, 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#20303a";
    ctx.beginPath(); ctx.arc(-5, -1, 1.3, 0, Math.PI * 2); ctx.fill();
  } else { /* raw meat on the bone */
    ctx.strokeStyle = "#efe6d0"; ctx.lineWidth = 3.4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(2, 2); ctx.lineTo(10, 8); ctx.stroke();
    ctx.fillStyle = "#efe6d0";
    ctx.beginPath(); ctx.arc(11, 9, 2.8, 0, Math.PI * 2); ctx.arc(8.5, 10.5, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#a8402f";
    ctx.beginPath(); ctx.ellipse(-2, -1, 9.5, 7, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,170,150,0.5)";
    ctx.beginPath(); ctx.ellipse(-4.5, -3.5, 4, 2.4, -0.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

EW.render = function (state) {
  var ctx = state.ctx, cam = state.camera, t = state.time;
  var world = state.world;
  ctx.clearRect(0, 0, EW.VIEW_W, EW.VIEW_H);
  ctx.save();
  ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

  /* ground */
  ctx.fillStyle = "#49713f";
  ctx.fillRect(cam.x - 20, cam.y - 20, EW.VIEW_W + 40, EW.VIEW_H + 40);
  var i, pt;
  for (i = 0; i < world.patches.length; i++) {
    pt = world.patches[i];
    if (pt.x < cam.x - 170 || pt.x > cam.x + EW.VIEW_W + 170 || pt.y < cam.y - 170 || pt.y > cam.y + EW.VIEW_H + 170) continue;
    ctx.fillStyle = pt.tone > 0.5 ? "rgba(255,255,190,0.05)" : "rgba(0,40,0,0.07)";
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
  }
  /* world edge */
  ctx.strokeStyle = "rgba(20,30,16,0.8)"; ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, EW.WORLD_W - 10, EW.WORLD_H - 10);

  /* pond */
  var pond = world.pond;
  ctx.fillStyle = "#3d6f8e";
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#4d84a8";
  ctx.beginPath(); ctx.ellipse(pond.x - 18, pond.y - 12, pond.rx * 0.78, pond.ry * 0.74, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 2;
  for (i = 0; i < 4; i++) {
    var wy = pond.y - 60 + i * 38 + Math.sin(t * 0.8 + i * 2.1) * 4;
    ctx.beginPath(); ctx.ellipse(pond.x + Math.sin(t * 0.5 + i * 3) * 22, wy, 52 - i * 6, 6, 0, 0.3, Math.PI - 0.3); ctx.stroke();
  }
  /* sandy rim */
  ctx.strokeStyle = "rgba(214,192,138,0.5)"; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.rx + 4, pond.ry + 4, 0, 0, Math.PI * 2); ctx.stroke();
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

  /* grass + flowers */
  ctx.strokeStyle = "#3c6636"; ctx.lineWidth = 2; ctx.lineCap = "round";
  ctx.beginPath();
  for (i = 0; i < world.grass.length; i++) {
    var g = world.grass[i];
    if (g.x < cam.x - 20 || g.x > cam.x + EW.VIEW_W + 20 || g.y < cam.y - 20 || g.y > cam.y + EW.VIEW_H + 20) continue;
    ctx.moveTo(g.x, g.y);
    ctx.lineTo(g.x + g.lean * 6, g.y - 7 * g.s);
    ctx.moveTo(g.x + 3, g.y);
    ctx.lineTo(g.x + 3 + g.lean * 4, g.y - 5 * g.s);
  }
  ctx.stroke();
  for (i = 0; i < world.flowers.length; i++) {
    var fl2 = world.flowers[i];
    if (fl2.x < cam.x - 10 || fl2.x > cam.x + EW.VIEW_W + 10 || fl2.y < cam.y - 10 || fl2.y > cam.y + EW.VIEW_H + 10) continue;
    ctx.fillStyle = fl2.c > 0.66 ? "#e8e6f7" : (fl2.c > 0.33 ? "#f2d06b" : "#e58bb1");
    ctx.beginPath(); ctx.arc(fl2.x, fl2.y, 2.2, 0, Math.PI * 2); ctx.fill();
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
      else drawBush(ctx, d.o, t);
    } else if (d.kind === "flower") drawFlowerPatch(ctx, d.o, t);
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
    ctx.fillStyle = "#e8e8e8";
    ctx.beginPath(); ctx.arc(ff.bx, ff.by + dip, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#d8455e";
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
    else if (pt.color === "leaf") ctx.fillStyle = "rgba(90,160,80," + a + ")";
    else if (pt.color === "chip") ctx.fillStyle = "rgba(150,150,158," + a + ")";
    else if (pt.color === "berry") ctx.fillStyle = "rgba(216,69,94," + a + ")";
    else if (pt.color === "blood") ctx.fillStyle = "rgba(190,50,40," + a + ")";
    else if (pt.color === "petal") ctx.fillStyle = "rgba(232,160,196," + a + ")";
    else if (pt.color === "shade") ctx.fillStyle = "rgba(88,62,150," + a + ")";
    else ctx.fillStyle = "rgba(255,220,150," + a + ")";
    ctx.beginPath(); ctx.arc(pt.x, pt.y, Math.max(0.4, sz), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  /* ---- day/night tint + lighting (screen space) ---- */
  var dark = state.darkness; /* 0 day .. 0.66 deep night */
  if (dark > 0.01 || state.duskWarm > 0.01) {
    var lc = getLightCanvas(), lctx = lc.getContext("2d");
    lctx.clearRect(0, 0, EW.VIEW_W, EW.VIEW_H);
    lctx.fillStyle = "rgba(9,12,38," + dark.toFixed(3) + ")";
    lctx.fillRect(0, 0, EW.VIEW_W, EW.VIEW_H);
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
      hole(state.player.x - cam.x, state.player.y - cam.y, 120, Math.min(0.85, dark + 0.25));
      for (i = 0; i < world.fires.length; i++) {
        var f = world.fires[i];
        if (f.fuel <= 0) continue;
        var flick = 1 + Math.sin(t * 9 + f.x * 0.7) * 0.05;
        hole(f.x - cam.x, f.y - cam.y, 185 * flick, 0.97);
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

  /* lightning flash washes the scene for a frame or two */
  if (state.lightning > 0.01) {
    ctx.fillStyle = "rgba(238,242,255," + (state.lightning * 0.32).toFixed(3) + ")";
    ctx.fillRect(0, 0, EW.VIEW_W, EW.VIEW_H);
  }
};
