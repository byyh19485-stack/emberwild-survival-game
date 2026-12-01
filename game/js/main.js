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
    spear: { wood: 4, stone: 2 },
    wall: { wood: 4, stone: 0 },
    cloak: { pelt: 1 } /* paid in alpha pelts, handled specially in craft() */
  };

  /* What F / the Eat button consumes, best first. Raw meat and fish keep
     you alive; cooking them by a campfire is worth far more. */
  var FOODS = [
    { key: "cookedmeat", icon: "🍖", labelKey: "food.cookedmeat", gain: 55 },
    { key: "cookedfish", icon: "🍥", labelKey: "food.cookedfish", gain: 45 },
    { key: "berry", icon: "🫐", labelKey: "food.berry", gain: 28 },
    { key: "cactus", icon: "🌵", labelKey: "food.cactus", gain: 18 },
    { key: "rawmeat", icon: "🥩", labelKey: "food.rawmeat", gain: 12 },
    { key: "rawfish", icon: "🐟", labelKey: "food.rawfish", gain: 10 }
  ];
  function nextFood() {
    for (var i = 0; i < FOODS.length; i++) if (state.inv[FOODS[i].key] > 0) return FOODS[i];
    return null;
  }

  var state = null;

  function newState() {
    var world = EW.createWorld(20261130);
    return {
      ctx: ctx,
      world: world,
      player: {
        x: world.spawn.x, y: world.spawn.y, r: 14,
        hp: 100, food: 82, sanity: 100,
        facingX: 0, facingY: 1, moving: false, walkPhase: 0,
        gatherTarget: null, gatherProgress: 0,
        attackT: 0, attackCd: 0,
        hasAxe: false, hasSpear: false, hasCloak: false,
        coldGrace: 0, heatGrace: 0
      },
      inv: { wood: 0, stone: 0, berry: 2, cactus: 0, rawmeat: 0, cookedmeat: 0, rawfish: 0, cookedfish: 0, alphapelt: 0 },
      /* the death-screen tally: quiet counters at every deed */
      stats: { wood: 0, stone: 0, berry: 0, fish: 0, cooked: 0, built: 0, alphaKills: 0 },
      alphaSpawned: false,
      wolves: [], animals: [], pickups: [], particles: [],
      shadows: [], shadowTimer: 5,
      shadowsBanished: 0, flowersPicked: 0, pickAcc: 0,
      fullMoon: false,
      weather: { kind: "clear", t: 50 },
      lightning: 0, lightningT: 7,
      fishing: null,
      hunted: 0, animalTimer: 0, ecoTimer: 0, cookAcc: 0,
      camera: { x: 0, y: 0 },
      /* first-steps tutorial: flags fill in any order, the checklist
         highlights the first one still open */
      tutorial: {
        flags: { move: false, wood: false, eat: false, fire: false, night: false },
        woodCount: 0, moveDist: 0, celebratedAt: -1, restored: false
      },
      hintsShown: {},
      helpOpen: false,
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
  ["hp-fill", "hp-num", "food-fill", "food-num", "sanity-fill", "sanity-num", "status-line", "day-label",
   "phase-label", "phase-fill", "toast", "inv-wood", "inv-stone", "inv-berry",
   "inv-rawmeat", "inv-cookedmeat", "inv-rawfish", "inv-cookedfish", "inv-pelt", "inv-cactus",
   "chip-axe", "chip-spear", "chip-cloak", "score-line", "death-screen", "death-stats",
   "craft-fire", "craft-axe", "craft-spear", "craft-wall", "craft-cloak", "eat-btn",
   "quest-panel", "quest-done", "cold-chip"].forEach(function (id) {
    el[id] = document.getElementById(id);
  });
  var questLis = document.querySelectorAll("#quest-list li");
  var minimapCtx = document.getElementById("minimap").getContext("2d");

  var toastHandle = null;
  function toast(msg, ms) {
    el.toast.textContent = msg;
    el.toast.style.opacity = "1";
    if (toastHandle) clearTimeout(toastHandle);
    toastHandle = setTimeout(function () { el.toast.style.opacity = "0"; }, ms || 2600);
  }

  /* ---------- contextual hints ----------
     One-shot nudges for systems a new player would otherwise never find.
     Each fires at most once per run, on its own line under the main
     toast so the two never fight for the same pixels. All copy here. */
  var hintEl = document.getElementById("hint-toast");
  var hintHandle = null;
  function showHint(msg, ms) {
    hintEl.textContent = msg;
    hintEl.style.opacity = "1";
    if (hintHandle) clearTimeout(hintHandle);
    hintHandle = setTimeout(function () { hintEl.style.opacity = "0"; }, ms || 5600);
  }
  var HINTS = [
    { id: "duskfire", key: "hint.duskfire",
      when: function (s) {
        if (!(s.cycleT >= 76 && s.cycleT < 110)) return false;
        for (var i = 0; i < s.world.fires.length; i++) if (s.world.fires[i].fuel > 0) return false;
        return true;
      } },
    { id: "sanity", key: "hint.sanity",
      when: function (s) { return s.player.sanity < 50; } },
    { id: "rain", key: "hint.rain",
      when: function (s) { return s.weather.kind === "rain"; } },
    { id: "pond", key: "hint.pond",
      when: function (s) { return pondEdgeInfo().near; } },
    { id: "desert", key: "hint.desert",
      when: function (s) { return EW.desertFactor(s.player.x, s.player.y) > 0.5; } },
    { id: "fog", key: "hint.fog",
      when: function (s) { return s.weather.kind === "fog"; } },
    { id: "moon", key: "hint.moon",
      when: function (s) { return s.day % 3 === 2 && s.phaseName === "Dusk"; } },
    { id: "face", key: "hint.face",
      when: function (s) { return s.time > 25 && !s.tutorial.flags.wood; } }
  ];
  function updateHints() {
    if (!state.started || state.dead || state.helpOpen) return;
    for (var i = 0; i < HINTS.length; i++) {
      var h = HINTS[i];
      if (state.hintsShown[h.id]) continue;
      if (h.when(state)) { state.hintsShown[h.id] = true; showHint(EW.t(h.key)); break; }
    }
  }

  /* ---------- first-steps tutorial ---------- */
  var QUEST_ORDER = ["move", "wood", "eat", "fire", "night"];
  function setQuestFlag(name) {
    var t = state.tutorial;
    if (t.flags[name]) return;
    t.flags[name] = true;
    EW.sfx.quest();
  }
  function syncQuests() {
    var fl = state.tutorial.flags;
    var firstOpen = -1, i;
    for (i = 0; i < QUEST_ORDER.length; i++) if (!fl[QUEST_ORDER[i]]) { firstOpen = i; break; }
    for (i = 0; i < questLis.length; i++) {
      var done = !!fl[QUEST_ORDER[i]];
      questLis[i].classList.toggle("done", done);
      questLis[i].classList.toggle("current", i === firstOpen);
      questLis[i].querySelector(".qbox").textContent = done ? "☑" : "☐";
    }
    var countEl = questLis[1].querySelector(".qcount");
    if (countEl) countEl.textContent = fl.wood ? "" : "(" + Math.min(3, state.tutorial.woodCount) + "/3)";
    var allDone = firstOpen === -1;
    el["quest-done"].classList.toggle("hidden", !allDone);
    var panel = el["quest-panel"];
    if (allDone && (state.tutorial.celebratedAt >= 0 || state.tutorial.restored)) {
      var since = state.tutorial.restored ? 99 : state.time - state.tutorial.celebratedAt;
      panel.classList.toggle("fade", since > 5);
      panel.classList.toggle("gone", since > 6.2);
    } else {
      panel.classList.remove("fade");
      panel.classList.remove("gone");
    }
  }

  function syncHud() {
    var p = state.player;
    el["hp-fill"].style.width = EW.clamp(p.hp, 0, 100) + "%";
    el["food-fill"].style.width = EW.clamp(p.food, 0, 100) + "%";
    el["sanity-fill"].style.width = EW.clamp(p.sanity, 0, 100) + "%";
    el["sanity-fill"].classList.toggle("low", p.sanity < 30);
    el["hp-num"].textContent = Math.ceil(Math.max(0, p.hp));
    el["food-num"].textContent = Math.ceil(Math.max(0, p.food));
    el["sanity-num"].textContent = Math.ceil(Math.max(0, p.sanity));
    el["inv-wood"].textContent = state.inv.wood;
    el["inv-stone"].textContent = state.inv.stone;
    el["inv-berry"].textContent = state.inv.berry;
    el["inv-rawmeat"].textContent = state.inv.rawmeat;
    el["inv-cookedmeat"].textContent = state.inv.cookedmeat;
    el["inv-rawfish"].textContent = state.inv.rawfish;
    el["inv-cookedfish"].textContent = state.inv.cookedfish;
    el["inv-pelt"].textContent = state.inv.alphapelt;
    el["inv-cactus"].textContent = state.inv.cactus || 0;
    el["chip-axe"].classList.toggle("owned", p.hasAxe);
    el["chip-spear"].classList.toggle("owned", p.hasSpear);
    el["chip-cloak"].classList.toggle("owned", p.hasCloak);
    el["score-line"].textContent = EW.t("score.line", { a: state.wolvesRepelled, b: state.hunted, c: state.shadowsBanished });
    el["day-label"].textContent = EW.t("day.label", { d: state.day }) + (state.fullMoon ? " 🌕" : "");
    var ph = phaseAt(state.cycleT);
    el["phase-label"].textContent = ph.icon + " " + EW.t("phase." + ph.name) +
      (state.fullMoon ? EW.t("phase.fullmoon") : (ph.name === "Night" ? EW.t("phase.nighthint") : "")) +
      (state.weather.kind === "rain" ? EW.t("phase.rain") : (state.weather.kind === "fog" ? EW.t("phase.fog") : ""));
    el["phase-fill"].style.width = ((state.cycleT - ph.start) / (ph.end - ph.start) * 100) + "%";
    el["status-line"].textContent = state.statusText || EW.t("status.warm");
    el["status-line"].style.color = state.freezing ? "#a8d4ff" :
      (state.player.food <= 0 ? "#ff9d8a" :
      (state.player.sanity < 25 ? "#c9a2ff" : "#bfe3c0"));

    function afford(btn, cost, owned) {
      if (owned) { btn.disabled = true; btn.classList.remove("cant-afford"); return; }
      var ok = state.inv.wood >= (cost.wood || 0) && state.inv.stone >= (cost.stone || 0);
      /* Unaffordable is not disabled: the button stays clickable so a
         press can explain what is missing (see craftDenied). */
      btn.disabled = false;
      btn.classList.toggle("cant-afford", !ok);
    }
    afford(el["craft-fire"], RECIPES.fire, false);
    afford(el["craft-axe"], RECIPES.axe, p.hasAxe);
    afford(el["craft-spear"], RECIPES.spear, p.hasSpear);
    afford(el["craft-wall"], RECIPES.wall, false);
    el["craft-cloak"].disabled = p.hasCloak;
    el["craft-cloak"].classList.toggle("cant-afford", !p.hasCloak && state.inv.alphapelt < 1);
    /* ❄ while the night cold is actively biting HP away */
    var coldChip = el["cold-chip"];
    if (coldChip) {
      coldChip.classList.toggle("hidden", !state.freezing);
      if (state.freezing) coldChip.textContent = "❄ " + EW.t("bar.cold");
    }
    var nf = nextFood();
    el["eat-btn"].disabled = !(nf && p.food < 99);
    var eatHtml = nf
      ? EW.t("eat.label", { icon: nf.icon, name: EW.t(nf.labelKey), gain: nf.gain })
      : EW.t("eat.none");
    var eatKey = EW.lang + "|" + eatHtml;
    if (eatKey !== syncHud._eatKey) { syncHud._eatKey = eatKey; el["eat-btn"].innerHTML = eatHtml; }
    syncQuests();
  }

  /* ---------- saving ----------
     One localStorage slot. The world layout is deterministic from its
     seed, so a save stores the seed plus everything play has changed:
     the survivor, the day and the weather, built fires and walls, the
     full resource and flower arrays (the ecosystem spreads them, so
     they can no longer be regenerated from the seed), wildlife and
     pickups. It auto-saves at every daybreak and from the help panel's
     Save button; death erases the slot. A version field guards the
     format: a save from another version is noted on the title screen,
     never loaded, and never crashes the boot. */
  var SAVE_KEY = "emberwild-save";
  var SAVE_VERSION = 1;

  function readSaveRaw() {
    try {
      var raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      return data && typeof data === "object" ? data : null;
    } catch (e) { return null; }
  }
  function saveGame() {
    if (!state || state.dead || !state.started) return false;
    try {
      var p = state.player, w = state.world;
      var data = {
        v: SAVE_VERSION, seed: 20261130,
        day: state.day, cycleT: state.cycleT,
        weather: { kind: state.weather.kind, t: state.weather.t },
        alphaSpawned: state.alphaSpawned,
        player: { x: p.x, y: p.y, hp: p.hp, food: p.food, sanity: p.sanity,
                  hasAxe: p.hasAxe, hasSpear: p.hasSpear, hasCloak: p.hasCloak },
        inv: state.inv, stats: state.stats,
        hunted: state.hunted, wolvesRepelled: state.wolvesRepelled,
        shadowsBanished: state.shadowsBanished, flowersPicked: state.flowersPicked,
        tutorial: { flags: state.tutorial.flags, woodCount: state.tutorial.woodCount,
                    moveDist: state.tutorial.moveDist,
                    done: state.tutorial.celebratedAt >= 0 || !!state.tutorial.restored },
        hintsShown: state.hintsShown,
        fires: w.fires, walls: w.walls,
        resources: w.resources, flowerPatches: w.flowerPatches,
        animals: state.animals.map(function (a) {
          return { kind: a.kind, x: a.x, y: a.y, hp: a.hp, scale: a.scale };
        }),
        pickups: state.pickups.map(function (pk) { return { x: pk.x, y: pk.y, kind: pk.kind }; })
      };
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      return true;
    } catch (e) { return false; }
  }
  function clearSave() {
    try { window.localStorage.removeItem(SAVE_KEY); } catch (e) {}
  }
  function loadGame(data) {
    var fresh = newState();
    var w = fresh.world;
    w.fires = data.fires || [];
    w.walls = data.walls || [];
    if (data.resources && data.resources.length) w.resources = data.resources;
    if (data.flowerPatches && data.flowerPatches.length) w.flowerPatches = data.flowerPatches;
    var p = fresh.player, sp = data.player || {};
    p.x = sp.x; p.y = sp.y; p.hp = sp.hp; p.food = sp.food; p.sanity = sp.sanity;
    p.hasAxe = !!sp.hasAxe; p.hasSpear = !!sp.hasSpear; p.hasCloak = !!sp.hasCloak;
    fresh.inv = data.inv || fresh.inv;
    fresh.stats = data.stats || fresh.stats;
    fresh.day = data.day || 1;
    fresh.cycleT = data.cycleT || 12;
    fresh.weather = data.weather || fresh.weather;
    fresh.alphaSpawned = !!data.alphaSpawned;
    fresh.hunted = data.hunted || 0;
    fresh.wolvesRepelled = data.wolvesRepelled || 0;
    fresh.shadowsBanished = data.shadowsBanished || 0;
    fresh.flowersPicked = data.flowersPicked || 0;
    if (data.tutorial) {
      fresh.tutorial.flags = data.tutorial.flags || fresh.tutorial.flags;
      fresh.tutorial.woodCount = data.tutorial.woodCount || 0;
      fresh.tutorial.moveDist = data.tutorial.moveDist || 0;
      if (data.tutorial.done) fresh.tutorial.restored = true;
    }
    fresh.hintsShown = data.hintsShown || {};
    fresh.animals = (data.animals || []).map(function (a) {
      var an = EW.createAnimal(a.kind, a.x, a.y);
      an.hp = a.hp; an.scale = a.scale || 1;
      if (an.scale < 1) an.growT = (1 - an.scale) / 0.45 * 50;
      return an;
    });
    fresh.pickups = (data.pickups || []).map(function (pk) {
      return { x: pk.x, y: pk.y, kind: pk.kind, t: Math.random() * 6 };
    });
    fresh.lastPhase = phaseAt(fresh.cycleT).name;
    fresh.phaseName = fresh.lastPhase;
    state = fresh;
    bindDamage();
    EW.maintainAnimals(state);
    state.started = true;
  }

  /* ---------- actions ---------- */
  function die(causeText) {
    if (state.dead) return;
    state.player.hp = 0;
    state.dead = true;
    state.helpOpen = false;
    document.getElementById("help-screen").classList.add("hidden");
    clearSave(); /* the run is over; the wilds forget it */
    /* The tally of a life: days lasted, and everything the hands did. */
    var st = state.stats;
    var lines = [];
    if (causeText) lines.push(causeText);
    /* The day you fall on is not a day survived: the cause lines name
       it already; without one, name it here — then credit only the
       days that were lived through whole. */
    if (!causeText) lines.push(EW.t("death.fell", { d: state.day }));
    if (state.day > 1) lines.push(EW.t(state.day - 1 === 1 ? "death.survived1" : "death.survivedN", { d: state.day - 1 }));
    lines.push(EW.t("death.gathered", { w: st.wood, s: st.stone, b: st.berry }));
    lines.push(EW.t("death.line2", { f: st.fish, c: st.cooked, n: st.built }));
    lines.push(EW.t("death.line3", { w: state.wolvesRepelled, h: state.hunted, s: state.shadowsBanished }) +
      (st.alphaKills > 0 ? EW.t("death.alpha") : ""));
    el["death-stats"].textContent = lines.join("\n");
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

  function eatBest() {
    var p = state.player;
    if (p.food >= 99.5 || state.dead) return;
    var f = nextFood();
    if (!f) { toast(EW.t("toast.nofood"), 1800); return; }
    state.inv[f.key]--;
    setQuestFlag("eat");
    p.food = Math.min(100, p.food + f.gain);
    /* A hot cooked meal settles the mind; berries help a little. */
    if (f.key === "cookedmeat" || f.key === "cookedfish") p.sanity = Math.min(100, p.sanity + 10);
    else if (f.key === "berry") p.sanity = Math.min(100, p.sanity + 4);
    EW.sfx.eat();
    EW.spawnParticles(state, p.x, p.y - 22, { count: 5, color: "berry", speedMin: 12, speedMax: 34, life: 0.5, rise: 22 });
  }

  /* Place a wall segment in front of the player, across their facing.
     Returns "ok", "wet" (in the pond) or "close" (stacked on a wall). */
  function placeWallSegment() {
    var p = state.player;
    var wx = EW.clamp(Math.round((p.x + p.facingX * 48) / 16) * 16, 40, EW.WORLD_W - 40);
    var wy = EW.clamp(Math.round((p.y + p.facingY * 48) / 16) * 16, 40, EW.WORLD_H - 40);
    if (EW.pondRadius(state.world, wx, wy) < 1.05) return "wet";
    if (EW.waterDepth(state.world, wx, wy) > 0) return "wet";
    for (var i = 0; i < state.world.walls.length; i++) {
      if (EW.dist(wx, wy, state.world.walls[i].x, state.world.walls[i].y) < 30) return "close";
    }
    state.world.walls.push({
      x: wx, y: wy,
      horiz: Math.abs(p.facingY) > Math.abs(p.facingX),
      len: 68, hp: 220, maxHp: 220, dead: false, shake: 0
    });
    return "ok";
  }

  /* A craft that cannot be paid for must say so: shake the button and
     name what is missing, instead of dying in silence. */
  function craftDenied(kind, missing) {
    var btn = el["craft-" + kind];
    if (btn) {
      btn.classList.remove("shake");
      void btn.offsetWidth; /* restart the animation */
      btn.classList.add("shake");
      setTimeout(function () { btn.classList.remove("shake"); }, 450);
    }
    EW.sfx.click();
    toast(EW.t("toast.needMore", { list: missing.join(" · ") }), 2600);
  }
  function missingList(cost) {
    var miss = [];
    if (state.inv.wood < (cost.wood || 0)) miss.push(EW.t("item.wood") + " ×" + ((cost.wood || 0) - state.inv.wood));
    if (state.inv.stone < (cost.stone || 0)) miss.push(EW.t("item.stone") + " ×" + ((cost.stone || 0) - state.inv.stone));
    return miss;
  }

  function craft(kind) {
    var p = state.player, cost = RECIPES[kind];
    /* The Alpha Cloak is paid in pelts, not wood and stone. */
    if (kind === "cloak") {
      if (p.hasCloak) return;
      if (state.inv.alphapelt < 1) { craftDenied("cloak", [EW.t("item.pelt") + " ×1"]); return; }
      state.inv.alphapelt--;
      p.hasCloak = true;
      EW.sfx.craft();
      toast(EW.t("toast.cloakWorn"), 3200);
      EW.spawnParticles(state, p.x, p.y - 8, { count: 12, color: "shade", speedMin: 20, speedMax: 60, life: 0.7, rise: 16 });
      return;
    }
    if (state.inv.wood < cost.wood || state.inv.stone < cost.stone) { craftDenied(kind, missingList(cost)); return; }
    if (kind === "axe" && p.hasAxe) return;
    if (kind === "spear" && p.hasSpear) return;
    if (kind === "wall") {
      var res = placeWallSegment();
      if (res === "wet") { toast(EW.t("toast.wallWet"), 1600); return; }
      if (res === "close") { toast(EW.t("toast.wallClose"), 1600); return; }
      state.inv.wood -= cost.wood;
      state.stats.built++;
      EW.sfx.place();
      toast(EW.t("toast.wallRaised"), 2600);
      var wl = state.world.walls[state.world.walls.length - 1];
      EW.spawnParticles(state, wl.x, wl.y, { count: 10, color: "chip", speedMin: 20, speedMax: 60, life: 0.6 });
      return;
    }
    state.inv.wood -= cost.wood;
    state.inv.stone -= cost.stone;
    if (kind === "fire") {
      var fx = EW.clamp(p.x + p.facingX * 44, 40, EW.WORLD_W - 40);
      var fy = EW.clamp(p.y + p.facingY * 44, 40, EW.WORLD_H - 40);
      state.world.fires.push({ x: fx, y: fy, fuel: 170, flick: Math.random() * 9 });
      state.stats.built++;
      setQuestFlag("fire");
      EW.sfx.place();
      toast(EW.t("toast.fireLit"), 3000);
      EW.spawnParticles(state, fx, fy, { count: 14, color: "spark", speedMin: 20, speedMax: 70, life: 0.7, rise: 40 });
    } else if (kind === "axe") {
      p.hasAxe = true; EW.sfx.craft(); toast(EW.t("toast.axeMade"), 2800);
    } else if (kind === "spear") {
      p.hasSpear = true; EW.sfx.craft(); toast(EW.t("toast.spearMade"), 2800);
    }
  }

  /* ---------- the Alpha ----------
     Once per full-moon night, far from the player: a howl, a banner,
     and a red mark on the minimap. It hunts like any wolf — only more. */
  function spawnAlpha() {
    var p = state.player;
    for (var tries = 0; tries < 8; tries++) {
      var ang = Math.random() * Math.PI * 2;
      var d = 900 + Math.random() * 250;
      var x = EW.clamp(p.x + Math.cos(ang) * d, 60, EW.WORLD_W - 60);
      var y = EW.clamp(p.y + Math.sin(ang) * d, 60, EW.WORLD_H - 60);
      if (EW.inWater(state.world, x, y)) continue;
      state.wolves.push(EW.createAlpha(x, y, state.day));
      break;
    }
    EW.sfx.howl(1);
    toast(EW.t("toast.alphaHowl"), 4000);
  }

  /* ---------- fishing ----------
     Stand on the bank, hold E to cast and wait, and when the bobber
     splashes and a "!" pops, strike with Space or a click to hook it. */
  function pondEdgeInfo() {
    var p = state.player;
    var pr = EW.pondRadius(state.world, p.x, p.y);
    var rd = EW.riverDist(state.world, p.x, p.y);
    /* The castable band is generous on purpose: anywhere a person
       standing at the water's edge would expect a cast to work —
       the outer bank of a bend included, and the shallows themselves. */
    var riverNear = rd.d < rd.halfW + 120 && rd.d > rd.halfW * 0.2;
    var near = (pr > 0.78 && pr < 1.8) || riverNear;
    /* Close enough that a player would try — and be told why not. */
    var nearish = !near && ((pr >= 1.8 && pr < 2.6) || (rd.d >= rd.halfW + 120 && rd.d < rd.halfW + 280));
    var tooDeep = !near && ((pr > 0.3 && pr <= 0.78) || rd.d <= rd.halfW * 0.2);
    return { near: near, pr: pr, river: riverNear, nearish: nearish, tooDeep: tooDeep };
  }

  /* A cast attempt that cannot work, with the reason attached. */
  function fishTryInfo() {
    var info = pondEdgeInfo();
    info.explain = !info.near && (info.nearish || info.tooDeep);
    return info;
  }

  function startFishing() {
    var p = state.player, w = state.world;
    var info = pondEdgeInfo();
    var ax, ay, isRiver = false;
    if (info.pr < 1.8) {
      var pond = EW.nearestPond(w, p.x, p.y).pond;
      ax = pond.x; ay = pond.y;
    } else {
      /* the river: aim at the nearest point of its centreline */
      isRiver = true;
      var pts = w.river.pts, bd = Infinity;
      ax = pts[0].x; ay = pts[0].y;
      for (var pi = 0; pi < pts.length; pi++) {
        var pd2 = EW.dist2(p.x, p.y, pts[pi].x, pts[pi].y);
        if (pd2 < bd) { bd = pd2; ax = pts[pi].x; ay = pts[pi].y; }
      }
    }
    var dx = ax - p.x, dy = ay - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    var bx = p.x + dx / d * 60, by = p.y + dy / d * 60;
    for (var step = 40; step <= 260; step += 8) {
      var cx = p.x + dx / d * step, cy = p.y + dy / d * step;
      var deep = isRiver ? EW.waterDepth(w, cx, cy) === 2 : EW.pondRadius(w, cx, cy) < 0.88;
      if (deep) { bx = cx; by = cy; break; }
    }
    p.facingX = dx / d; p.facingY = dy / d;
    var wait = EW.randRange(Math.random, 2.4, 6.2);
    if (state.weather.kind === "rain") wait *= 0.55; /* fish bite faster in the rain */
    state.fishing = { stage: "cast", t: 0.5, wait: wait, bx: bx, by: by, biteFx: false };
    EW.sfx.splash();
  }

  function hookFish() {
    var f = state.fishing;
    if (!f) return;
    state.fishing = null;
    var roll = Math.random();
    if (roll < 0.68) {
      state.inv.rawfish++;
      state.stats.fish++;
      EW.sfx.catchFish();
      EW.spawnParticles(state, f.bx, f.by, { count: 12, color: "berry", speedMin: 30, speedMax: 95, life: 0.6, rise: 34 });
      toast(EW.t("toast.fishCaught"), 2400);
    } else if (roll < 0.85) {
      EW.sfx.splash();
      toast(EW.t("toast.fishSlip"), 1600);
    } else {
      EW.sfx.splash();
      toast(EW.t("toast.boot"), 1600);
    }
  }

  function updateFishing(dt) {
    var f = state.fishing;
    if (!f) return;
    if (!keys["e"]) { state.fishing = null; return; }
    f.t -= dt;
    if (f.stage === "cast" && f.t <= 0) { f.stage = "wait"; f.t = f.wait; }
    else if (f.stage === "wait" && f.t <= 0) {
      f.stage = "bite"; f.t = 0.95;
      if (!f.biteFx) { f.biteFx = true; EW.sfx.bite(); EW.sfx.splash(); }
    } else if (f.stage === "bite" && f.t <= 0) {
      state.fishing = null;
      toast(EW.t("toast.fishAway"), 1500);
    }
  }

  function attack() {
    var p = state.player;
    if (state.dead) return;
    /* While fishing, an attack input is the strike that hooks the fish. */
    if (state.fishing) {
      if (state.fishing.stage === "bite") hookFish();
      else state.fishing = null;
      return;
    }
    if (p.attackCd > 0) return;
    p.attackCd = 0.42;
    p.attackT = 0.28;
    var dmg = p.hasSpear ? 17 : (p.hasAxe ? 11 : 6);
    var range = (p.hasSpear ? 62 : 52) * 1.1;
    /* Aim assist for real hands: if anything hostile is inside the
       swing's reach and within ±75° of the facing, the swing snaps to
       the nearest of them — a circling Alpha can no longer slip
       between the keyboard's facing and the spear. */
    (function () {
      var best = null, bestD = Infinity, i2;
      function consider(o) {
        if (o.dead) return;
        var d = EW.dist(p.x, p.y, o.x, o.y);
        if (d > range + o.r + 14) return;
        var dot = ((o.x - p.x) * p.facingX + (o.y - p.y) * p.facingY) / (d || 1);
        if (dot < 0.26 || d >= bestD) return;
        bestD = d; best = o;
      }
      for (i2 = 0; i2 < state.wolves.length; i2++) consider(state.wolves[i2]);
      for (i2 = 0; i2 < state.animals.length; i2++) consider(state.animals[i2]);
      for (i2 = 0; i2 < state.shadows.length; i2++) consider(state.shadows[i2]);
      if (best) {
        var bd = EW.dist(p.x, p.y, best.x, best.y) || 1;
        p.facingX = (best.x - p.x) / bd; p.facingY = (best.y - p.y) / bd;
      }
    })();
    var hitAny = false;
    for (var i = 0; i < state.wolves.length; i++) {
      var w = state.wolves[i];
      var d = EW.dist(p.x, p.y, w.x, w.y);
      if (d > range + w.r) continue;
      var dot = ((w.x - p.x) * p.facingX + (w.y - p.y) * p.facingY) / (d || 1);
      if (dot < 0.1) continue;
      w.hp -= dmg; w.hitFlash = 0.16; hitAny = true;
      w.x += p.facingX * 9; w.y += p.facingY * 9;
      EW.spawnParticles(state, w.x, w.y - 6, { count: 8, color: "blood", speedMin: 30, speedMax: 100, life: 0.5 });
      if (w.hp <= 0 && !w.dead) {
        w.dead = true;
        state.wolvesRepelled++;
        if (w.alpha) {
          /* The Alpha falls: its pelt drops where it died. */
          state.stats.alphaKills++;
          EW.dropPickup(state, w.x, w.y, "alphapelt");
          EW.sfx.alphaDie();
          toast(EW.t("toast.alphaFalls"), 4000);
          EW.spawnParticles(state, w.x, w.y, { count: 30, color: "shade", speedMin: 30, speedMax: 110, life: 0.9 });
        } else {
          EW.sfx.wolfDie();
          if (Math.random() < 0.6) { state.inv.berry += 1; toast(EW.t("toast.wolfBerry"), 1800); }
        }
        EW.spawnParticles(state, w.x, w.y, { count: 16, color: "chip", speedMin: 24, speedMax: 80, life: 0.7 });
      }
    }
    /* The same swing hunts deer and rabbits. */
    for (var ai = 0; ai < state.animals.length; ai++) {
      var an = state.animals[ai];
      var ad = EW.dist(p.x, p.y, an.x, an.y);
      if (ad > range + an.r) continue;
      var adot = ((an.x - p.x) * p.facingX + (an.y - p.y) * p.facingY) / (ad || 1);
      if (adot < 0.1) continue;
      an.hp -= dmg; an.hitFlash = 0.16; an.stun = 0.32; hitAny = true;
      an.x += p.facingX * 7; an.y += p.facingY * 7;
      EW.spawnParticles(state, an.x, an.y - 4, { count: 7, color: "blood", speedMin: 30, speedMax: 90, life: 0.5 });
      if (an.hp <= 0 && !an.dead) {
        an.dead = true;
        state.hunted++;
        EW.sfx.wolfDie();
        var meat = EW.ANIMAL_DEFS[an.kind].meat;
        for (var mi = 0; mi < meat; mi++) EW.dropPickup(state, an.x, an.y, "rawmeat");
        toast(EW.t(an.kind === "deer" ? "toast.deerDown" : "toast.rabbitDown"), 2000);
        EW.spawnParticles(state, an.x, an.y, { count: 12, color: "chip", speedMin: 24, speedMax: 70, life: 0.6 });
      }
    }
    /* The same swing unravels shadow creatures. */
    for (var si = 0; si < state.shadows.length; si++) {
      var sh = state.shadows[si];
      var sd = EW.dist(p.x, p.y, sh.x, sh.y);
      if (sd > range + sh.r) continue;
      var sdot = ((sh.x - p.x) * p.facingX + (sh.y - p.y) * p.facingY) / (sd || 1);
      if (sdot < 0.1) continue;
      sh.hp -= dmg; sh.hitFlash = 0.16; hitAny = true;
      sh.x += p.facingX * 8; sh.y += p.facingY * 8;
      EW.spawnParticles(state, sh.x, sh.y - 8, { count: 8, color: "shade", speedMin: 26, speedMax: 80, life: 0.55 });
      if (sh.hp <= 0 && !sh.dead) {
        sh.dead = true;
        state.shadowsBanished++;
        p.sanity = Math.min(100, p.sanity + 6);
        EW.sfx.wolfDie();
        EW.spawnParticles(state, sh.x, sh.y, { count: 14, color: "shade", speedMin: 20, speedMax: 66, life: 0.8 });
        toast(EW.t("toast.shadowGone"), 1800);
      }
    }
    if (hitAny) EW.sfx.hit();
  }

  /* ---------- input ---------- */
  var keys = {};
  var mouse = { x: EW.VIEW_W / 2, y: EW.VIEW_H / 2, down: false, lastMove: -10 };
  window.addEventListener("keydown", function (e) {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].indexOf(e.key) >= 0) e.preventDefault();
    keys[e.key.toLowerCase()] = true;
    if (e.key.toLowerCase() === "m") {
      EW.sfx.unlock();
      var nowMuted = EW.sfx.toggleMute();
      syncMuteBtn();
      if (state) toast(nowMuted ? EW.t("toast.muteOff") : EW.t("toast.muteOn"), 1400);
    }
    if (e.key.toLowerCase() === "h") toggleHelp();
    if (e.key === "Escape" && state && state.helpOpen) toggleHelp(false);
    if (e.key.toLowerCase() === "f") eatBest();
    if (e.key === " " && state && state.started) {
      /* Space swings toward the way you last moved — keyboard players
         chase game on foot, not with the cursor. A mouse that moved in
         the last second and a half may still aim the blow instead. */
      if (performance.now() / 1000 - mouse.lastMove < 1.5) faceMouse();
      attack();
    }
    if (e.key.toLowerCase() === "r" && state && state.dead) restart();
  });
  window.addEventListener("keyup", function (e) { keys[e.key.toLowerCase()] = false; });
  canvas.addEventListener("mousemove", function (e) {
    var rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) * (EW.VIEW_W / rect.width);
    mouse.y = (e.clientY - rect.top) * (EW.VIEW_H / rect.height);
    mouse.lastMove = performance.now() / 1000;
  });
  canvas.addEventListener("mousedown", function (e) {
    if (!state || !state.started || state.dead || state.helpOpen) return;
    var rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) * (EW.VIEW_W / rect.width);
    mouse.y = (e.clientY - rect.top) * (EW.VIEW_H / rect.height);
    mouse.lastMove = performance.now() / 1000;
    faceMouse();
    attack();
  });
  function faceMouse() {
    var p = state.player;
    var wx = state.camera.x + mouse.x, wy = state.camera.y + mouse.y;
    var dx = wx - p.x, dy = wy - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    p.facingX = dx / d; p.facingY = dy / d;
  }

  el["craft-fire"].addEventListener("click", function () { EW.sfx.click(); craft("fire"); });
  el["craft-axe"].addEventListener("click", function () { EW.sfx.click(); craft("axe"); });
  el["craft-spear"].addEventListener("click", function () { EW.sfx.click(); craft("spear"); });
  el["craft-wall"].addEventListener("click", function () { EW.sfx.click(); craft("wall"); });
  el["craft-cloak"].addEventListener("click", function () { EW.sfx.click(); craft("cloak"); });
  el["eat-btn"].addEventListener("click", function () { EW.sfx.click(); eatBest(); });
  document.getElementById("restart-btn").addEventListener("click", function () { EW.sfx.click(); restart(); });

  /* Sound on/off: the speaker button mirrors the M key. */
  var muteBtn = document.getElementById("mute-btn");
  function syncMuteBtn() { muteBtn.textContent = EW.sfx.isMuted() ? "🔇" : "🔊"; }
  muteBtn.addEventListener("click", function () {
    EW.sfx.unlock();
    EW.sfx.toggleMute();
    syncMuteBtn();
  });
  syncMuteBtn();
  /* Title → guide → game: the Begin button opens the how-to-survive
     panel first, so a brand-new player meets the goal, the loop and the
     controls before the wilds do. When a save is resting in the slot,
     the title offers Continue beside it, and Begin becomes New Game
     with a two-tap guard against erasing the old run by accident. */
  var startBtn = document.getElementById("start-btn");
  var continueBtn = document.getElementById("continue-btn");
  var saveNote = document.getElementById("save-note");
  var langBtn = document.getElementById("lang-btn");
  var langOpts = document.querySelectorAll(".lang-opt");
  function syncLangButtons() {
    for (var i = 0; i < langOpts.length; i++) {
      langOpts[i].classList.toggle("active", langOpts[i].getAttribute("data-lang") === EW.lang);
    }
    langBtn.textContent = EW.lang === "zh" ? "EN" : "中文";
  }
  function refreshTitleSave() {
    var data = readSaveRaw();
    var usable = !!(data && data.v === SAVE_VERSION);
    continueBtn.classList.toggle("hidden", !usable);
    saveNote.classList.toggle("hidden", usable || !data);
    startBtn.textContent = EW.t(usable ? "title.newgame" : "title.begin");
    syncLangButtons();
  }
  var newGameArmed = false, newGameArmTimer = null;
  startBtn.addEventListener("click", function () {
    EW.sfx.unlock();
    var data = readSaveRaw();
    if (data && data.v === SAVE_VERSION && !newGameArmed) {
      newGameArmed = true;
      startBtn.textContent = EW.t("title.confirm");
      newGameArmTimer = setTimeout(function () {
        newGameArmed = false;
        startBtn.textContent = EW.t("title.newgame");
      }, 3500);
      return;
    }
    if (newGameArmTimer) clearTimeout(newGameArmTimer);
    newGameArmed = false;
    if (data) clearSave();
    document.getElementById("title-screen").style.display = "none";
    document.getElementById("guide-screen").classList.remove("hidden");
  });
  continueBtn.addEventListener("click", function () {
    EW.sfx.unlock();
    var data = readSaveRaw();
    if (!data || data.v !== SAVE_VERSION) { refreshTitleSave(); return; }
    loadGame(data);
    document.getElementById("title-screen").style.display = "none";
    document.getElementById("guide-screen").classList.add("hidden");
    toast(EW.t("toast.loaded"), 3000);
  });
  document.getElementById("guide-start-btn").addEventListener("click", function () {
    EW.sfx.unlock();
    document.getElementById("guide-screen").classList.add("hidden");
    state.started = true;
    toast(EW.t("toast.daystart"), 3400);
  });
  /* Language: the title row picks explicitly, the HUD button toggles. */
  for (var li = 0; li < langOpts.length; li++) {
    langOpts[li].addEventListener("click", function () {
      EW.sfx.unlock();
      EW.setLang(this.getAttribute("data-lang"));
    });
  }
  langBtn.addEventListener("click", function () {
    EW.sfx.unlock();
    EW.setLang(EW.lang === "zh" ? "en" : "zh");
  });
  EW.onLangChange = function () { refreshTitleSave(); };

  /* Help overlay: H, the ? button, or its own close button. Opening it
     pauses the wilds (update() checks helpOpen). */
  function toggleHelp(force) {
    if (!state || !state.started || state.dead) return;
    var open = force !== undefined ? !!force : !state.helpOpen;
    state.helpOpen = open;
    document.getElementById("help-screen").classList.toggle("hidden", !open);
    EW.sfx.unlock();
  }
  document.getElementById("help-btn").addEventListener("click", function () { toggleHelp(); });
  document.getElementById("help-close-btn").addEventListener("click", function () { toggleHelp(false); });
  /* Manual save, from the help panel that pauses the wilds. */
  document.getElementById("save-btn").addEventListener("click", function () {
    EW.sfx.click();
    if (saveGame()) {
      toggleHelp(false);
      toast(EW.t("toast.saved"), 2400);
    }
  });

  function restart() {
    state = newState();
    bindDamage();
    EW.maintainAnimals(state);
    state.started = true;
    document.getElementById("title-screen").style.display = "none";
    el["death-screen"].classList.add("hidden");
    toast(EW.t("toast.newdawn"), 3000);
  }

  /* ---------- simulation ---------- */
  function update(dt) {
    var p = state.player;
    state.time += dt;
    if (!state.started || state.dead) return;
    if (state.helpOpen) return; /* the wilds wait while you read */

    /* day cycle — day one runs long: its daylight stretches by half,
       so a first-time player can learn the steps and still light a
       fire before dark. Only the cycle clock slows; hunger, weather
       and the wilds keep real time. */
    var cdt = dt;
    if (state.day === 1 && state.cycleT < 110) cdt = dt * (110 / 165);
    state.cycleT += cdt;
    if (state.cycleT >= CYCLE) {
      state.cycleT -= CYCLE; state.day++;
      state.alphaSpawned = false; /* a new night may bring a new Alpha */
      setQuestFlag("night");
      toast(EW.t("toast.dayN", { d: state.day }), 3200);
      saveGame(); /* daybreak: the wilds remember this run */
    }
    /* first-steps graduation */
    var tf = state.tutorial.flags;
    if (state.tutorial.celebratedAt < 0 && !state.tutorial.restored && tf.move && tf.wood && tf.eat && tf.fire && tf.night) {
      state.tutorial.celebratedAt = state.time;
      EW.sfx.catchFish();
      toast(EW.t("toast.questsDone"), 3800);
    }
    var ph = phaseAt(state.cycleT);
    state.phaseName = ph.name;
    state.isNight = ph.name === "Night";
    /* Every third night the moon comes up full and the pack runs wild. */
    state.fullMoon = state.isNight && (state.day % 3 === 0);
    /* …and on those nights, one Alpha stalks out of the dark, far off. */
    if (state.fullMoon && !state.alphaSpawned) {
      state.alphaSpawned = true;
      spawnAlpha();
    }
    state.darkness = darknessAt(state.cycleT);
    if (state.fullMoon) state.darkness *= 0.66; /* moonlight lifts the dark */
    state.duskWarm = duskWarmAt(state.cycleT);
    if (ph.name !== state.lastPhase) {
      if (ph.name === "Dusk") toast(EW.t(state.day % 3 === 0 ? "toast.duskMoon" : "toast.dusk"), 3000);
      if (ph.name === "Night") {
        if (state.day % 3 === 0) toast(EW.t("toast.nightMoon"), 3600);
        else toast(EW.t("toast.night"), 3000);
      }
      if (ph.name === "Dawn") toast(EW.t("toast.dawn"), 2600);
      state.lastPhase = ph.name;
    }

    /* movement */
    var mx = 0, my = 0;
    if (keys["w"] || keys["arrowup"]) my -= 1;
    if (keys["s"] || keys["arrowdown"]) my += 1;
    if (keys["a"] || keys["arrowleft"]) mx -= 1;
    if (keys["d"] || keys["arrowright"]) mx += 1;
    p.moving = (mx !== 0 || my !== 0);
    if (p.moving && state.fishing) state.fishing = null; /* walking off reels in */
    if (p.moving) {
      var len = Math.sqrt(mx * mx + my * my);
      mx /= len; my /= len;
      p.facingX = mx; p.facingY = my;
      var speed = 178;
      /* Wading the river shallows drags at your legs. */
      if (EW.waterDepth(state.world, p.x, p.y) === 1) {
        speed *= 0.55;
        if (Math.random() < dt * 3) EW.sfx.splash();
      }
      var nx = EW.clamp(p.x + mx * speed * dt, 26, EW.WORLD_W - 26);
      var ny = EW.clamp(p.y + my * speed * dt, 26, EW.WORLD_H - 26);
      /* collide with solid resources and the pond */
      function blocked(x, y) {
        if (EW.inWater(state.world, x, y)) return true;
        if (EW.wallBlock(state.world, x, y, p.r + 3)) return true;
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
      state.tutorial.moveDist += speed * dt;
      if (state.tutorial.moveDist > 60) setQuestFlag("move");
    }

    /* timers */
    if (p.attackT > 0) p.attackT -= dt;
    if (p.attackCd > 0) p.attackCd -= dt;

    /* gathering / fire feeding with E */
    var wantGather = !!keys["e"];
    var target = EW.nearestResource(state.world, p.x, p.y, 34);
    var flowerTarget = EW.nearestFlower(state.world, p.x, p.y, 38);
    var nearFire = null, nearFireD = 1e9;
    for (var fi = 0; fi < state.world.fires.length; fi++) {
      var fd = EW.dist(p.x, p.y, state.world.fires[fi].x, state.world.fires[fi].y);
      if (fd < nearFireD) { nearFireD = fd; nearFire = state.world.fires[fi]; }
    }
    var nearLitFire = (nearFire && nearFire.fuel > 0 && nearFireD < 78) ? nearFire : null;
    if (wantGather && target) {
      if (state.fishing) state.fishing = null;
      state.cookAcc = 0; state.pickAcc = 0;
      if (p.gatherTarget !== target) { p.gatherTarget = target; p.gatherProgress = 0; }
      var need = p.hasAxe ? 0.38 : 0.78;
      p.gatherProgress += dt / need;
      if (Math.random() < dt * 8) EW.sfx.chop();
      if (p.gatherProgress >= 1) {
        p.gatherProgress = 0;
        target.hp--;
        var item = EW.RESOURCE_DEFS[target.kind].yieldItem;
        state.inv[item]++;
        /* The cactus keeps some of its fruit behind spines. */
        if (target.kind === "cactus" && Math.random() < 0.3) {
          damagePlayer(2, EW.t("toast.cactusHurt"));
        }
        if (state.stats[item] !== undefined) state.stats[item]++;
        if (item === "wood") {
          state.tutorial.woodCount++;
          if (state.tutorial.woodCount >= 3) setQuestFlag("wood");
        }
        EW.sfx.pickup();
        var col = target.kind === "tree" ? "leaf" : (target.kind === "rock" ? "chip" : "berry");
        EW.spawnParticles(state, target.x, target.y - 14, { count: 7, color: col, speedMin: 24, speedMax: 66, life: 0.55 });
        if (target.hp <= 0) {
          target.regrow = target.kind === "bush" ? 45 : (target.kind === "tree" ? 150 : 240);
          p.gatherTarget = null;
        }
      }
    } else if (wantGather && flowerTarget) {
      /* Picking flowers: a small, quiet ritual that steadies the mind. */
      if (state.fishing) state.fishing = null;
      p.gatherTarget = flowerTarget;
      state.pickAcc += dt;
      p.gatherProgress = EW.clamp(state.pickAcc / 0.45, 0, 1);
      if (state.pickAcc >= 0.45) {
        state.pickAcc = 0;
        flowerTarget.picked = true;
        flowerTarget.regrow = (CYCLE - state.cycleT) + 30; /* blooms again tomorrow */
        state.flowersPicked++;
        p.sanity = Math.min(100, p.sanity + 12);
        EW.sfx.pickup();
        EW.spawnParticles(state, flowerTarget.x, flowerTarget.y - 8, { count: 9, color: "petal", speedMin: 16, speedMax: 44, life: 0.7, rise: 20 });
        toast(EW.t("toast.flower"), 1700);
      }
    } else if (wantGather && nearLitFire && (state.inv.rawmeat > 0 || state.inv.rawfish > 0)) {
      /* Cooking: hold E by a lit fire to turn raw meat / fish into meals. */
      if (state.fishing) state.fishing = null;
      state.pickAcc = 0;
      p.gatherTarget = nearLitFire;
      state.cookAcc += dt;
      p.gatherProgress = EW.clamp(state.cookAcc / 0.7, 0, 1);
      if (Math.random() < dt * 7) EW.sfx.cook();
      if (state.cookAcc >= 0.7) {
        state.cookAcc = 0;
        state.stats.cooked++;
        if (state.inv.rawmeat > 0) { state.inv.rawmeat--; state.inv.cookedmeat++; toast(EW.t("toast.cookMeat"), 1700); }
        else { state.inv.rawfish--; state.inv.cookedfish++; toast(EW.t("toast.cookFish"), 1700); }
        EW.sfx.pickup();
        EW.spawnParticles(state, nearLitFire.x, nearLitFire.y - 10, { count: 6, color: "ember", speedMin: 14, speedMax: 36, life: 0.5, rise: 26 });
      }
    } else if (wantGather && pondEdgeInfo().near) {
      /* Fishing: hold E on the bank to cast; strike on the bite. */
      if (!state.fishing) startFishing();
      p.gatherTarget = null; p.gatherProgress = 0; state.cookAcc = 0; state.feedAcc = 0;
    } else if (wantGather && fishTryInfo().explain) {
      /* Close to water but not at a castable spot: say why, throttled,
         instead of letting the keypress die in silence. */
      if (state.time - (state.fishHintT || -99) > 6) {
        state.fishHintT = state.time;
        toast(EW.t(fishTryInfo().tooDeep ? "toast.fishDeep" : "toast.fishFar"), 2400);
        EW.sfx.click();
      }
      p.gatherTarget = null; p.gatherProgress = 0; state.cookAcc = 0; state.feedAcc = 0;
    } else if (wantGather && nearFire && nearFireD < 78 && state.inv.wood > 0 && nearFire.fuel < 300) {
      p.gatherTarget = null; p.gatherProgress = 0; state.cookAcc = 0;
      state.feedAcc = (state.feedAcc || 0) + dt;
      if (state.feedAcc > 0.55) {
        state.feedAcc = 0;
        state.inv.wood--;
        nearFire.fuel = Math.min(320, nearFire.fuel + 70);
        EW.sfx.place();
        EW.spawnParticles(state, nearFire.x, nearFire.y - 8, { count: 6, color: "ember", speedMin: 14, speedMax: 40, life: 0.6, rise: 30 });
      }
    } else {
      p.gatherTarget = null; p.gatherProgress = 0; state.feedAcc = 0; state.cookAcc = 0; state.pickAcc = 0;
    }
    updateFishing(dt);

    /* resource regrowth */
    for (var ri = 0; ri < state.world.resources.length; ri++) {
      var rr = state.world.resources[ri];
      if (rr.hp <= 0 && rr.regrow > 0) {
        rr.regrow -= dt;
        if (rr.regrow <= 0) rr.hp = rr.maxHp;
      }
    }
    /* picked flower patches bloom again the next day */
    for (var fpi = 0; fpi < state.world.flowerPatches.length; fpi++) {
      var fpp = state.world.flowerPatches[fpi];
      if (fpp.picked && fpp.regrow > 0) {
        fpp.regrow -= dt;
        if (fpp.regrow <= 0) fpp.picked = false;
      }
    }

    /* campfire fuel — rain makes fires burn down faster */
    var raining = state.weather.kind === "rain";
    for (var fj = 0; fj < state.world.fires.length; fj++) {
      var f = state.world.fires[fj];
      if (f.fuel > 0) f.fuel -= dt * (raining ? 1.6 : 1);
    }

    /* weather fronts roll through on their own clock */
    var wth = state.weather;
    wth.t -= dt;
    if (wth.t <= 0) {
      if (wth.kind === "clear") {
        /* Fog loves the dawn; rain takes the rest of the sky's moods. */
        var fogChance = state.phaseName === "Dawn" ? 0.62 : 0.38;
        if (Math.random() < fogChance) { wth.kind = "fog"; wth.t = EW.randRange(Math.random, 35, 70); }
        else { wth.kind = "rain"; wth.t = EW.randRange(Math.random, 30, 55); }
        /* a front's first arrival is announced by the hints system */
      } else {
        var wasKind = wth.kind;
        wth.kind = "clear"; wth.t = EW.randRange(Math.random, 70, 130);
        toast(EW.t(wasKind === "fog" ? "toast.fogLift" : "toast.rainPass"), 2200);
      }
    }
    if (raining) {
      state.lightningT -= dt;
      if (state.lightningT <= 0) {
        state.lightning = 1;
        state.lightningT = EW.randRange(Math.random, 4, 11);
        EW.sfx.thunder(EW.randRange(Math.random, 0.25, 0.9));
      }
    }
    if (state.lightning > 0) state.lightning = Math.max(0, state.lightning - dt * 2.4);

    /* hunger — being soaked in the rain burns energy faster. The first
       day used to be nearly free; it now asks a little rent. */
    var drain = state.isNight ? 0.5 : (state.phaseName === "Day" ? 0.38 : 0.42);
    if (raining) drain *= 1.55;
    p.food = Math.max(0, p.food - drain * dt);

    /* warmth, cold, starvation */
    var warmFire = EW.nearestFire(state.world, p.x, p.y, 195);
    state.freezing = false;
    if (state.isNight && !warmFire) {
      p.coldGrace += dt;
      if (p.coldGrace > 2.5) {
        state.freezing = true;
        /* the Alpha cloak blunts the night cold to half its bite —
           and the desert night bites half again as hard */
        var coldRate = (p.hasCloak ? 0.575 : 1.15) *
          (EW.desertFactor(p.x, p.y) > 0.5 ? 1.5 : 1);
        p.hp -= coldRate * dt;
        state.statusText = EW.t("status.freezing");
        if (p.hp <= 0) die(EW.t("die.cold", { d: state.day }));
      } else {
        state.statusText = EW.t("status.cold");
      }
    } else {
      p.coldGrace = 0;
      if (warmFire && state.isNight) state.statusText = EW.t("status.fire");
      else if (warmFire) state.statusText = EW.t("status.nearfire");
      else state.statusText = state.phaseName === "Day" ? EW.t("status.warm") : EW.t("status.wilds");
    }
    if (raining && !state.freezing && !warmFire && p.food > 0) {
      state.statusText = EW.t("status.soaked");
    }
    /* The desert keeps the other half of the bargain: what the night
       freezes, the day scorches. Open water and the oasis shore are
       the only shade there is. */
    state.scorching = false;
    var inSands = EW.desertFactor(p.x, p.y) > 0.5;
    var byWater = EW.waterDepth(state.world, p.x, p.y) > 0 || EW.pondRadius(state.world, p.x, p.y) < 1.3;
    if (!state.isNight && state.darkness < 0.35 && inSands && !byWater) {
      p.heatGrace += dt;
      if (p.heatGrace > 2.5) {
        state.scorching = true;
        p.hp -= 0.9 * dt;
        state.statusText = EW.t("status.scorch");
        if (p.hp <= 0) die(EW.t("die.heat", { d: state.day }));
      } else if (!state.freezing) {
        state.statusText = EW.t("status.heat");
      }
    } else {
      p.heatGrace = 0;
    }
    if (warmFire && p.food > 35 && p.hp > 0) p.hp = Math.min(100, p.hp + 1.5 * dt);
    if (p.food <= 0) {
      p.hp -= 1.6 * dt;
      state.statusText = EW.t("status.starving");
      if (p.hp <= 0) die(EW.t("die.hunger", { d: state.day }));
    }

    /* sanity — the third hunger. Darkness away from firelight, soaking
       rain, wolves at your heels and a failing body all fray the mind;
       firelight is the great restorer. A full moon frays it fastest. */
    var sanRate = 0;
    if (warmFire) sanRate += 2.6;
    if (state.isNight && !warmFire) sanRate -= state.fullMoon ? 3.4 : 2.1;
    else if ((state.phaseName === "Dusk" || state.phaseName === "Dawn") && !warmFire) sanRate -= 0.6;
    if (raining && !warmFire) sanRate -= 0.9;
    if (state.weather.kind === "fog" && !warmFire) sanRate -= 0.7;
    var wolfNear = false;
    for (var wni = 0; wni < state.wolves.length; wni++) {
      if (!state.wolves[wni].dead && EW.dist(p.x, p.y, state.wolves[wni].x, state.wolves[wni].y) < 130) { wolfNear = true; break; }
    }
    if (wolfNear) sanRate -= 1.5;
    if (p.hp < 35) sanRate -= 1.1;
    p.sanity = EW.clamp(p.sanity + sanRate * dt, 0, 100);
    if (p.sanity < 25 && !state.freezing && p.food > 0) {
      state.statusText = EW.t("status.shadows");
    }

    /* walls: settle splinters, forget the broken ones */
    for (var wi = state.world.walls.length - 1; wi >= 0; wi--) {
      var wl = state.world.walls[wi];
      if (wl.shake > 0) wl.shake -= dt;
      if (wl.dead) state.world.walls.splice(wi, 1);
    }

    /* wildlife + dropped meat */
    state.animalTimer -= dt;
    if (state.animalTimer <= 0) { state.animalTimer = 2.5; EW.maintainAnimals(state); }
    /* the living world breathes once a second: herds breed, thickets spread */
    state.ecoTimer -= dt;
    if (state.ecoTimer <= 0) { state.ecoTimer = 1; EW.ecoTick(state); }
    EW.updateAnimals(state, dt);
    EW.updatePickups(state, dt);

    /* wolves */
    if (state.isNight) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) { state.spawnTimer = state.fullMoon ? 6 : 5.5; EW.spawnWolfPack(state); }
    }
    EW.updateWolves(state, dt);
    EW.updateShadows(state, dt);
    EW.updateParticles(state, dt);

    /* camera */
    state.camera.x = EW.clamp(p.x - EW.VIEW_W / 2, 0, EW.WORLD_W - EW.VIEW_W);
    state.camera.y = EW.clamp(p.y - EW.VIEW_H / 2, 0, EW.WORLD_H - EW.VIEW_H);

    updateHints();
  }

  /* ---------- boot ---------- */
  state = newState();
  bindDamage();
  EW.maintainAnimals(state);
  EW.applyI18n();
  refreshTitleSave();
  if (/[?&]autostart=1/.test(location.search)) {
    document.getElementById("title-screen").style.display = "none";
    state.started = true;
  }

  var lastTs = 0;
  function frame(ts) {
    var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
    lastTs = ts;
    update(dt);
    /* feed the ambient soundscape the world's current mood */
    var nfFire = EW.nearestFire(state.world, state.player.x, state.player.y, 400);
    EW.sfx.setScene({
      started: state.started, dead: state.dead,
      night: state.isNight, raining: state.weather.kind === "rain",
      sanity: state.player.sanity,
      nearFire: nfFire ? EW.dist(state.player.x, state.player.y, nfFire.x, nfFire.y) : 999
    });
    EW.render(state);
    EW.drawMinimap(state, minimapCtx, 148);
    syncHud();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* Staging hook for headless screenshot/smoke-test runs. It is only
     attached when the page is opened with a staging flag in the URL
     (?debug=1, ?test=1 or ?autostart=1); a normal player's page never
     grows this handle. Kept from the earlier __ember hook, renamed
     and gated so the shipped game carries no always-on test surface. */
  if (/[?&](debug|test|autostart)=1/.test(location.search)) {
  window.__emberwild = {
    get state() { return state; },
    start: function () {
      document.getElementById("title-screen").style.display = "none";
      document.getElementById("guide-screen").classList.add("hidden");
      state.started = true;
    },
    toggleHelp: function (force) { toggleHelp(force); },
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
      if (state.fullMoon) w.frenzy = true;
      state.wolves.push(w); return w;
    },
    setVitals: function (hp, food) { state.player.hp = hp; state.player.food = food; },
    setSanity: function (v) { state.player.sanity = v; },
    setDay: function (n) { state.day = n; },
    spawnShadow: function (dx, dy) {
      var s = EW.createShadow(state.player.x + (dx || 120), state.player.y + (dy || 0));
      s.fade = 1;
      state.shadows.push(s); return s;
    },
    nearestFlower: function () {
      var f = EW.nearestFlower(state.world, state.player.x, state.player.y, 100000);
      return f ? { x: f.x, y: f.y, picked: f.picked } : null;
    },
    giveTools: function () { state.player.hasAxe = true; state.player.hasSpear = true; },
    setWeather: function (kind) { state.weather.kind = kind; state.weather.t = 9999; },
    riverInfo: function (x, y) {
      var rd = EW.riverDist(state.world, x, y);
      return { d: Math.round(rd.d), halfW: Math.round(rd.halfW), depth: EW.waterDepth(state.world, x, y) };
    },
    desertAt: function (x, y) { return Math.round(EW.desertFactor(x, y) * 100) / 100; },
    ecoTick: function (n) { for (var i = 0; i < (n || 1); i++) EW.ecoTick(state); },
    setCycleRaw: function (s) { state.cycleT = s; },
    lightning: function () { state.lightning = 1; },
    spawnAnimal: function (kind, dx, dy) {
      var a = EW.createAnimal(kind, state.player.x + (dx || 120), state.player.y + (dy || 0));
      state.animals.push(a); return a;
    },
    giveFood: function () {
      state.inv.rawmeat += 2; state.inv.cookedmeat += 1;
      state.inv.rawfish += 1; state.inv.cookedfish += 1;
    },
    spawnAlphaNow: function () { spawnAlpha(); var a = state.wolves[state.wolves.length - 1]; return a && a.alpha ? { x: a.x, y: a.y, hp: a.hp, r: a.r } : null; },
    dieNow: function () { die(); },
    craftCloak: function () { craft("cloak"); return state.player.hasCloak; },
    sfxState: function () { return { muted: EW.sfx.isMuted() }; },
    placeWallAhead: function () { return placeWallSegment(); },
    forceBite: function () {
      if (state.fishing) { state.fishing.stage = "bite"; state.fishing.t = 0.9; state.fishing.biteFx = true; }
    },
    pondEdge: function () { return pondEdgeInfo(); },
    saveNow: function () { return saveGame(); },
    loadSaved: function () {
      var data = readSaveRaw();
      if (!data || data.v !== SAVE_VERSION) return false;
      loadGame(data);
      return true;
    },
    saveInfo: function () {
      var data = readSaveRaw();
      return data ? { v: data.v, day: data.day, cycleT: Math.round(data.cycleT) } : null;
    },
    clearSave: function () { clearSave(); },
    setLang: function (l) { EW.setLang(l); return EW.lang; },
    attackNow: function () { attack(); },
    placeWallNow: function () { return craft("wall"), state.world.walls.length; }
  };
  }
})();
