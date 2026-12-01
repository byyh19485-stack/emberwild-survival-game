"use strict";
/* Emberwild — game state, input, survival simulation, crafting, HUD.
   Loop: gather by day, keep a fire lit, fend off the night. */
window.EW = window.EW || {};

(function () {
  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");

  /* ---------- day cycle ----------
     One full cycle is 240 s: Day 0-110, Dusk 110-140,
     Night 140-220, Dawn 220-240. */
  var CYCLE = 240;
  function phaseAt(s) {
    if (s < 110) return { name: "Day", icon: "☀", start: 0, end: 110 };
    if (s < 140) return { name: "Dusk", icon: "🌇", start: 110, end: 140 };
    if (s < 220) return { name: "Night", icon: "🌙", start: 140, end: 220 };
    return { name: "Dawn", icon: "🌅", start: 220, end: 240 };
  }
  function darknessAt(s) {
    if (s < 110) return 0;
    if (s < 140) return 0.62 * EW.smooth((s - 110) / 30);
    if (s < 220) return 0.62 + Math.sin((s - 140) / 80 * Math.PI) * 0.05;
    return 0.62 * (1 - EW.smooth((s - 220) / 20));
  }
  function duskWarmAt(s) {
    if (s >= 105 && s < 145) return Math.sin((s - 105) / 40 * Math.PI);
    if (s >= 215) return Math.sin((s - 215) / 25 * Math.PI) * 0.8;
    return 0;
  }

  var RECIPES = {
    fire: { wood: 5, stone: 3 },
    axe: { wood: 3, stone: 2 },
    spear: { wood: 4, stone: 2 }
  };

  var state = null;

  function newState() {
    var world = EW.createWorld(20261130);
    return {
      ctx: ctx,
      world: world,
      player: {
        x: world.spawn.x, y: world.spawn.y, r: 14,
        hp: 100, food: 82,
        facingX: 0, facingY: 1, moving: false, walkPhase: 0,
        gatherTarget: null, gatherProgress: 0,
        attackT: 0, attackCd: 0,
        hasAxe: false, hasSpear: false,
        coldGrace: 0
      },
      inv: { wood: 0, stone: 0, berry: 2 },
      wolves: [], particles: [],
      camera: { x: 0, y: 0 },
      cycleT: 12,            /* start mid-morning of day 1 */
      day: 1,
      time: 0,
      darkness: 0, duskWarm: 0,
      isNight: false, phaseName: "Day",
      freezing: false,
      dead: false, started: false,
      wolvesRepelled: 0,
      spawnTimer: 4,
      toastTimer: 0,
      lastPhase: "Day"
    };
  }

  /* ---------- HUD ---------- */
  var el = {};
  ["hp-fill", "hp-num", "food-fill", "food-num", "status-line", "day-label",
   "phase-label", "phase-fill", "toast", "inv-wood", "inv-stone", "inv-berry",
   "chip-axe", "chip-spear", "score-line", "death-screen", "death-stats",
   "craft-fire", "craft-axe", "craft-spear", "eat-btn"].forEach(function (id) {
    el[id] = document.getElementById(id);
  });

  var toastHandle = null;
  function toast(msg, ms) {
    el.toast.textContent = msg;
    el.toast.style.opacity = "1";
    if (toastHandle) clearTimeout(toastHandle);
    toastHandle = setTimeout(function () { el.toast.style.opacity = "0"; }, ms || 2600);
  }

  function syncHud() {
    var p = state.player;
    el["hp-fill"].style.width = EW.clamp(p.hp, 0, 100) + "%";
    el["food-fill"].style.width = EW.clamp(p.food, 0, 100) + "%";
    el["hp-num"].textContent = Math.ceil(Math.max(0, p.hp));
    el["food-num"].textContent = Math.ceil(Math.max(0, p.food));
    el["inv-wood"].textContent = state.inv.wood;
    el["inv-stone"].textContent = state.inv.stone;
    el["inv-berry"].textContent = state.inv.berry;
    el["chip-axe"].classList.toggle("owned", p.hasAxe);
    el["chip-spear"].classList.toggle("owned", p.hasSpear);
    el["score-line"].textContent = "Wolves repelled: " + state.wolvesRepelled;
    el["day-label"].textContent = "Day " + state.day;
    var ph = phaseAt(state.cycleT);
    el["phase-label"].textContent = ph.icon + " " + ph.name +
      (ph.name === "Night" ? " — stay by the fire" : "");
    el["phase-fill"].style.width = ((state.cycleT - ph.start) / (ph.end - ph.start) * 100) + "%";
    el["status-line"].textContent = state.statusText || "Warm and safe";
    el["status-line"].style.color = state.freezing ? "#a8d4ff" :
      (state.player.food <= 0 ? "#ff9d8a" : "#bfe3c0");

    function afford(btn, cost, owned) {
      var ok = !owned && state.inv.wood >= (cost.wood || 0) && state.inv.stone >= (cost.stone || 0);
      btn.disabled = !ok;
    }
    afford(el["craft-fire"], RECIPES.fire, false);
    afford(el["craft-axe"], RECIPES.axe, p.hasAxe);
    afford(el["craft-spear"], RECIPES.spear, p.hasSpear);
    el["eat-btn"].disabled = !(state.inv.berry > 0 && p.food < 99);
  }

  /* ---------- actions ---------- */
  function die(statsText) {
    if (state.dead) return;
    state.player.hp = 0;
    state.dead = true;
    el["death-stats"].textContent = statsText ||
      ("You survived " + state.day + (state.day === 1 ? " day" : " days") +
       " and repelled " + state.wolvesRepelled + (state.wolvesRepelled === 1 ? " wolf." : " wolves."));
    el["death-screen"].classList.remove("hidden");
  }

  function damagePlayer(amount, msg) {
    var p = state.player;
    if (state.dead) return;
    p.hp -= amount;
    EW.sfx.hurt();
    EW.spawnParticles(state, p.x, p.y - 6, { count: 7, color: "blood", speedMin: 30, speedMax: 90, life: 0.5 });
    if (msg) toast(msg, 1500);
    if (p.hp <= 0) die();
  }
  /* entities.js calls this through the state object */
  function bindDamage() { state.damagePlayer = damagePlayer; }

  function eatBerry() {
    var p = state.player;
    if (state.inv.berry <= 0 || p.food >= 99.5 || state.dead) return;
    state.inv.berry--;
    p.food = Math.min(100, p.food + 28);
    EW.sfx.eat();
    EW.spawnParticles(state, p.x, p.y - 22, { count: 5, color: "berry", speedMin: 12, speedMax: 34, life: 0.5, rise: 22 });
  }

  function craft(kind) {
    var p = state.player, cost = RECIPES[kind];
    if (state.inv.wood < cost.wood || state.inv.stone < cost.stone) return;
    if (kind === "axe" && p.hasAxe) return;
    if (kind === "spear" && p.hasSpear) return;
    state.inv.wood -= cost.wood;
    state.inv.stone -= cost.stone;
    if (kind === "fire") {
      var fx = EW.clamp(p.x + p.facingX * 44, 40, EW.WORLD_W - 40);
      var fy = EW.clamp(p.y + p.facingY * 44, 40, EW.WORLD_H - 40);
      state.world.fires.push({ x: fx, y: fy, fuel: 170, flick: Math.random() * 9 });
      EW.sfx.place();
      toast("🔥 Campfire lit — its light keeps wolves and cold away.", 3000);
      EW.spawnParticles(state, fx, fy, { count: 14, color: "spark", speedMin: 20, speedMax: 70, life: 0.7, rise: 40 });
    } else if (kind === "axe") {
      p.hasAxe = true; EW.sfx.craft(); toast("🪓 Stone axe crafted — gathering is twice as fast.", 2800);
    } else if (kind === "spear") {
      p.hasSpear = true; EW.sfx.craft(); toast("🔱 Spear crafted — clicks and Space hit much harder.", 2800);
    }
  }

  function attack() {
    var p = state.player;
    if (p.attackCd > 0 || state.dead) return;
    p.attackCd = 0.42;
    p.attackT = 0.28;
    var dmg = p.hasSpear ? 17 : (p.hasAxe ? 11 : 6);
    var range = p.hasSpear ? 62 : 52;
    var hitAny = false;
    for (var i = 0; i < state.wolves.length; i++) {
      var w = state.wolves[i];
      var d = EW.dist(p.x, p.y, w.x, w.y);
      if (d > range + w.r) continue;
      var dot = ((w.x - p.x) * p.facingX + (w.y - p.y) * p.facingY) / (d || 1);
      if (dot < 0.25) continue;
      w.hp -= dmg; w.hitFlash = 0.16; hitAny = true;
      w.x += p.facingX * 9; w.y += p.facingY * 9;
      EW.spawnParticles(state, w.x, w.y - 6, { count: 8, color: "blood", speedMin: 30, speedMax: 100, life: 0.5 });
      if (w.hp <= 0 && !w.dead) {
        w.dead = true;
        state.wolvesRepelled++;
        EW.sfx.wolfDie();
        if (Math.random() < 0.6) { state.inv.berry += 1; toast("The wolf dropped a berry pouch! 🫐 +1", 1800); }
        EW.spawnParticles(state, w.x, w.y, { count: 16, color: "chip", speedMin: 24, speedMax: 80, life: 0.7 });
      }
    }
    if (hitAny) EW.sfx.hit();
  }

  /* ---------- input ---------- */
  var keys = {};
  var mouse = { x: EW.VIEW_W / 2, y: EW.VIEW_H / 2, down: false };
  window.addEventListener("keydown", function (e) {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].indexOf(e.key) >= 0) e.preventDefault();
    keys[e.key.toLowerCase()] = true;
    if (e.key.toLowerCase() === "f") eatBerry();
    if (e.key === " " && state && state.started) {
      /* face the mouse when space-attacking */
      faceMouse();
      attack();
    }
    if (e.key.toLowerCase() === "r" && state && state.dead) restart();
  });
  window.addEventListener("keyup", function (e) { keys[e.key.toLowerCase()] = false; });
  canvas.addEventListener("mousemove", function (e) {
    var rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) * (EW.VIEW_W / rect.width);
    mouse.y = (e.clientY - rect.top) * (EW.VIEW_H / rect.height);
  });
  canvas.addEventListener("mousedown", function (e) {
    if (!state || !state.started || state.dead) return;
    var rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) * (EW.VIEW_W / rect.width);
    mouse.y = (e.clientY - rect.top) * (EW.VIEW_H / rect.height);
    faceMouse();
    attack();
  });
  function faceMouse() {
    var p = state.player;
    var wx = state.camera.x + mouse.x, wy = state.camera.y + mouse.y;
    var dx = wx - p.x, dy = wy - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    p.facingX = dx / d; p.facingY = dy / d;
  }

  el["craft-fire"].addEventListener("click", function () { craft("fire"); });
  el["craft-axe"].addEventListener("click", function () { craft("axe"); });
  el["craft-spear"].addEventListener("click", function () { craft("spear"); });
  el["eat-btn"].addEventListener("click", eatBerry);
  document.getElementById("restart-btn").addEventListener("click", restart);
  document.getElementById("start-btn").addEventListener("click", function () {
    EW.sfx.unlock();
    document.getElementById("title-screen").style.display = "none";
    state.started = true;
    toast("☀ Day 1 — gather wood and stone before dark.", 3400);
  });

  function restart() {
    state = newState();
    bindDamage();
    state.started = true;
    document.getElementById("title-screen").style.display = "none";
    el["death-screen"].classList.add("hidden");
    toast("☀ A new dawn. Day 1 — gather before dark.", 3000);
  }

  /* ---------- simulation ---------- */
  function update(dt) {
    var p = state.player;
    state.time += dt;
    if (!state.started || state.dead) return;

    /* day cycle */
    var prev = state.cycleT;
    state.cycleT += dt;
    if (state.cycleT >= CYCLE) { state.cycleT -= CYCLE; state.day++; toast("☀ Day " + state.day + " — you made it through the night.", 3200); }
    var ph = phaseAt(state.cycleT);
    state.phaseName = ph.name;
    state.isNight = ph.name === "Night";
    state.darkness = darknessAt(state.cycleT);
    state.duskWarm = duskWarmAt(state.cycleT);
    if (ph.name !== state.lastPhase) {
      if (ph.name === "Dusk") toast("🌇 Dusk — night is coming. Build a fire.", 3000);
      if (ph.name === "Night") toast("🌙 Night falls. Wolves are hunting…", 3000);
      if (ph.name === "Dawn") toast("🌅 Dawn breaks — the wolves scatter.", 2600);
      state.lastPhase = ph.name;
    }
    void prev;

    /* movement */
    var mx = 0, my = 0;
    if (keys["w"] || keys["arrowup"]) my -= 1;
    if (keys["s"] || keys["arrowdown"]) my += 1;
    if (keys["a"] || keys["arrowleft"]) mx -= 1;
    if (keys["d"] || keys["arrowright"]) mx += 1;
    p.moving = (mx !== 0 || my !== 0);
    if (p.moving) {
      var len = Math.sqrt(mx * mx + my * my);
      mx /= len; my /= len;
      p.facingX = mx; p.facingY = my;
      var speed = 178;
      var nx = EW.clamp(p.x + mx * speed * dt, 26, EW.WORLD_W - 26);
      var ny = EW.clamp(p.y + my * speed * dt, 26, EW.WORLD_H - 26);
      /* collide with solid resources and the pond */
      function blocked(x, y) {
        if (EW.inWater(state.world, x, y)) return true;
        for (var i = 0; i < state.world.resources.length; i++) {
          var r = state.world.resources[i];
          if (r.hp <= 0 || r.kind === "bush") continue;
          if (EW.dist(x, y, r.x, r.y) < r.r * 0.72 + p.r) return true;
        }
        return false;
      }
      if (!blocked(nx, p.y)) p.x = nx;
      if (!blocked(p.x, ny)) p.y = ny;
      p.walkPhase += dt * 11;
    }

    /* timers */
    if (p.attackT > 0) p.attackT -= dt;
    if (p.attackCd > 0) p.attackCd -= dt;

    /* gathering / fire feeding with E */
    var wantGather = !!keys["e"];
    var target = EW.nearestResource(state.world, p.x, p.y, 34);
    var nearFire = null, nearFireD = 1e9;
    for (var fi = 0; fi < state.world.fires.length; fi++) {
      var fd = EW.dist(p.x, p.y, state.world.fires[fi].x, state.world.fires[fi].y);
      if (fd < nearFireD) { nearFireD = fd; nearFire = state.world.fires[fi]; }
    }
    if (wantGather && target) {
      if (p.gatherTarget !== target) { p.gatherTarget = target; p.gatherProgress = 0; }
      var need = p.hasAxe ? 0.38 : 0.78;
      p.gatherProgress += dt / need;
      if (Math.random() < dt * 8) EW.sfx.chop();
      if (p.gatherProgress >= 1) {
        p.gatherProgress = 0;
        target.hp--;
        var item = EW.RESOURCE_DEFS[target.kind].yieldItem;
        state.inv[item]++;
        EW.sfx.pickup();
        var col = target.kind === "tree" ? "leaf" : (target.kind === "rock" ? "chip" : "berry");
        EW.spawnParticles(state, target.x, target.y - 14, { count: 7, color: col, speedMin: 24, speedMax: 66, life: 0.55 });
        if (target.hp <= 0) {
          target.regrow = target.kind === "bush" ? 45 : (target.kind === "tree" ? 150 : 240);
          p.gatherTarget = null;
        }
      }
    } else if (wantGather && nearFire && nearFireD < 78 && state.inv.wood > 0 && nearFire.fuel < 300) {
      p.gatherTarget = null; p.gatherProgress = 0;
      state.feedAcc = (state.feedAcc || 0) + dt;
      if (state.feedAcc > 0.55) {
        state.feedAcc = 0;
        state.inv.wood--;
        nearFire.fuel = Math.min(320, nearFire.fuel + 70);
        EW.sfx.place();
        EW.spawnParticles(state, nearFire.x, nearFire.y - 8, { count: 6, color: "ember", speedMin: 14, speedMax: 40, life: 0.6, rise: 30 });
      }
    } else {
      p.gatherTarget = null; p.gatherProgress = 0; state.feedAcc = 0;
    }

    /* resource regrowth */
    for (var ri = 0; ri < state.world.resources.length; ri++) {
      var rr = state.world.resources[ri];
      if (rr.hp <= 0 && rr.regrow > 0) {
        rr.regrow -= dt;
        if (rr.regrow <= 0) rr.hp = rr.maxHp;
      }
    }

    /* campfire fuel */
    for (var fj = 0; fj < state.world.fires.length; fj++) {
      var f = state.world.fires[fj];
      if (f.fuel > 0) f.fuel -= dt;
    }

    /* hunger */
    var drain = state.isNight ? 0.5 : (state.phaseName === "Day" ? 0.31 : 0.4);
    p.food = Math.max(0, p.food - drain * dt);

    /* warmth, cold, starvation */
    var warmFire = EW.nearestFire(state.world, p.x, p.y, 195);
    state.freezing = false;
    if (state.isNight && !warmFire) {
      p.coldGrace += dt;
      if (p.coldGrace > 2.5) {
        state.freezing = true;
        p.hp -= 1.15 * dt;
        state.statusText = "🥶 Freezing! Get to a campfire";
        if (p.hp <= 0) die("The cold took you on day " + state.day + ".");
      } else {
        state.statusText = "❄ The cold is creeping in…";
      }
    } else {
      p.coldGrace = 0;
      if (warmFire && state.isNight) state.statusText = "🔥 Warm by the fire";
      else if (warmFire) state.statusText = "Near a campfire";
      else state.statusText = state.phaseName === "Day" ? "Warm and safe" : "Out in the wilds";
    }
    if (warmFire && p.food > 35 && p.hp > 0) p.hp = Math.min(100, p.hp + 1.5 * dt);
    if (p.food <= 0) {
      p.hp -= 1.6 * dt;
      state.statusText = "🍽 Starving! Eat a berry (F)";
      if (p.hp <= 0) die("Hunger took you on day " + state.day + ".");
    }

    /* wolves */
    if (state.isNight) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) { state.spawnTimer = 5.5; EW.spawnWolfPack(state); }
    }
    EW.updateWolves(state, dt);
    EW.updateParticles(state, dt);

    /* camera */
    state.camera.x = EW.clamp(p.x - EW.VIEW_W / 2, 0, EW.WORLD_W - EW.VIEW_W);
    state.camera.y = EW.clamp(p.y - EW.VIEW_H / 2, 0, EW.WORLD_H - EW.VIEW_H);
  }

  /* ---------- boot ---------- */
  state = newState();
  bindDamage();
  if (/[?&]autostart=1/.test(location.search)) {
    document.getElementById("title-screen").style.display = "none";
    state.started = true;
  }

  var lastTs = 0;
  function frame(ts) {
    var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
    lastTs = ts;
    update(dt);
    EW.render(state);
    syncHud();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* Debug/testing hook: lets a headless browser stage scenes for
     screenshots and smoke tests. Harmless in normal play. */
  window.__ember = {
    get state() { return state; },
    start: function () {
      document.getElementById("title-screen").style.display = "none";
      state.started = true;
    },
    setCycle: function (s) { state.cycleT = s; state.lastPhase = phaseAt(s).name; },
    give: function (item, n) { state.inv[item] = (state.inv[item] || 0) + n; },
    setInv: function (inv) { state.inv = inv; },
    craftFire: function () {
      state.world.fires.push({ x: state.player.x + 60, y: state.player.y + 26, fuel: 300, flick: 1 });
    },
    placeFireAt: function (x, y, fuel) { state.world.fires.push({ x: x, y: y, fuel: fuel || 300, flick: 1 }); },
    teleport: function (x, y) { state.player.x = x; state.player.y = y; },
    face: function (x, y) { state.player.facingX = x; state.player.facingY = y; },
    spawnWolf: function (dx, dy) {
      var w = EW.createWolf(state.player.x + (dx || 150), state.player.y + (dy || 40), state.day);
      state.wolves.push(w); return w;
    },
    setVitals: function (hp, food) { state.player.hp = hp; state.player.food = food; },
    giveTools: function () { state.player.hasAxe = true; state.player.hasSpear = true; }
  };
})();
