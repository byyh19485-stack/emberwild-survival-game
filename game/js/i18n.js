"use strict";
/* Emberwild — bilingual strings (English / 简体中文).
   Every player-visible line lives in this dictionary: static page text
   is swapped through data-i18n / data-i18n-html / data-i18n-title
   attributes, and dynamic copy (toasts, hints, status lines, the death
   tally) is fetched with EW.t(key, {vars}) at the moment it is shown.
   The chosen language persists in localStorage; the default follows
   the browser (zh → Chinese, anything else → English). */
window.EW = window.EW || {};

EW.STR = {
en: {
  "bar.hp": "HP",
  "bar.food": "FOOD",
  "bar.mind": "MIND",
  "bar.cold": "Freezing",
  "item.wood": "wood",
  "item.stone": "stone",
  "item.pelt": "an Alpha pelt",
  "toast.needMore": "Not enough: {list}",
  "toast.fishFar": "🎣 Too far from open water — step closer to the bank.",
  "toast.fishDeep": "🎣 You're standing in the water — cast from the bank instead.",
  "hint.face": "🌲 Face a tree, rock or bush and hold E to gather it.",
  "quest.title": "🌱 First steps",
  "quest.move": "Move with <b>W A S D</b>",
  "quest.wood": "Face a tree, hold <b>E</b> — gather 3 wood",
  "quest.eat": "Eat something (<b>F</b>)",
  "quest.fire": "Craft & light a campfire",
  "quest.night": "Survive your first night",
  "quest.done": "🎉 You know the wilds now — survive!",
  "inv.t.wood": "Wood",
  "inv.t.stone": "Stone",
  "inv.t.berry": "Berries",
  "inv.t.cactus": "Cactus fruit — desert food (+18 food), mind the spines",
  "inv.t.rawmeat": "Raw meat — cook it by a fire",
  "inv.t.cookedmeat": "Cooked meat (+55 food)",
  "inv.t.rawfish": "Raw fish — cook it by a fire",
  "inv.t.cookedfish": "Cooked fish (+45 food)",
  "inv.t.pelt": "Alpha pelt — craft the Alpha Cloak",
  "inv.t.axe": "Stone Axe",
  "inv.t.spear": "Spear",
  "inv.t.cloak": "Alpha Cloak — night cold bites half as hard",
  "chip.axe": "🪓 Axe",
  "chip.spear": "🔱 Spear",
  "chip.cloak": "🧥 Cloak",
  "craft.title": "CRAFT",
  "craft.fire": "🔥 Campfire<br><small>5 wood · 3 stone</small>",
  "craft.axe": "🪓 Stone Axe<br><small>3 wood · 2 stone</small>",
  "craft.spear": "🔱 Spear<br><small>4 wood · 2 stone</small>",
  "craft.wall": "🧱 Wooden Wall<br><small>4 wood · blocks wolves</small>",
  "craft.cloak": "🧥 Alpha Cloak<br><small>1 alpha pelt · halves night cold</small>",
  "hint.line": "WASD move · Hold E — gather · cook · fish · feed fire · Space / click — attack · F eat · H help · M sound",
  "minimap.title": "Map of the wilds",
  "helpbtn.title": "Help (H)",
  "mutebtn.title": "Sound on/off (M)",
  "langbtn.title": "Language / 语言",
  "death.h1": "The wilds claim another.",
  "death.restart": "Try again (R)",
  "title.tag": "Gather by day. Build a fire. Survive the night.",
  "title.small": "Guard your mind as well as your body — when sanity frays, the shadows come in.<br>Every third night the full moon brings the Alpha. Fell it. Wear it.<br>A river, a scorching desert and a living food chain wait beyond the meadow.",
  "title.begin": "Begin",
  "title.newgame": "New game",
  "title.confirm": "Old run will be erased — tap again to start fresh",
  "title.continue": "▶ Continue",
  "title.savebad": "An old save from another version is resting here — it can't be loaded, but a new game is always open.",
  "guide.h1": "🌲 How to survive",
  "guide.body": "<p><b>Goal:</b> live as many days as you can. There is no winning — only lasting one more night than yesterday.</p>" +
    "<p class=\"loop-line\">🌲 <b>Gather</b> by day → 🔨 <b>Craft</b> a campfire → 🔥 <b>Light the fire</b> before dark → 🌙 <b>Survive the night</b> → repeat</p>" +
    "<table class=\"guide-table\">" +
    "<tr><td><b>W A S D</b> / arrows</td><td>Move</td><td><b>Hold E</b></td><td>Gather · pick flowers · cook · fish · feed the fire</td></tr>" +
    "<tr><td><b>Click / Space</b></td><td>Attack (also strikes a biting fish)</td><td><b>F</b></td><td>Eat your best food</td></tr>" +
    "<tr><td><b>H</b> or <b>?</b></td><td>Help &amp; feature guide</td><td><b>M</b></td><td>Sound on / off</td></tr>" +
    "</table>" +
    "<p class=\"small\">Watch three bars: <b>HP</b>, <b>FOOD</b> and <b>MIND</b>. Night cold and hunger drain HP; darkness, rain, fog and wolves fray your MIND — firelight, cooked food and flowers restore it. The map (top right) shows the pinewood, the berry belt, the rocky highland, both ponds, the river and the Ember Sands. A short list of first steps will guide you in game. The wilds remember you at every dawn — and when they finally take you, they will tally your days and deeds before you begin again.</p>",
  "guide.start": "Start surviving",
  "help.h1": "📖 Surviving the Emberwild",
  "help.scroll": "▼ scroll for more ▼",
  "help.save": "💾 Save game",
  "help.close": "Back to the wilds (H)",
  "help.body": "<table class=\"guide-table\">" +
    "<tr><td>☀ <b>Day / night</b></td><td>A day lasts 4 minutes. At night you freeze away from firelight, and wolves hunt. Campfires heal you and hold wolves back.</td></tr>" +
    "<tr><td>🌧 <b>Weather</b></td><td>Rain fronts roll in: hunger drains faster and fires burn quicker — but fish bite sooner. Lightning included. <b>Fog</b> rolls in too, thickest at dawn: every light holds a smaller circle and the quiet frays your MIND.</td></tr>" +
    "<tr><td>🌊 <b>The river</b></td><td>A river cuts the wilds north to south. Its deep channel blocks everything that walks; the shallows are wadeable but slow. Fish from its banks exactly as from a pond's.</td></tr>" +
    "<tr><td>🏜 <b>The Ember Sands</b></td><td>The south-west desert: scorching sun by day (HP drains — stay near the oasis water), bitter cold by night. Cacti bear fruit (hold <b>E</b>, +18 food) but their spines bite back; the pond there is an oasis, ringed with green.</td></tr>" +
    "<tr><td>🦌 <b>A living world</b></td><td>Wolves hunt deer and rabbits, not just you — a wolf that has eaten leaves you alone, and its kill drops meat you can scavenge. Herds breed back, and berry thickets and flower drifts spread a little every day.</td></tr>" +
    "<tr><td>🧠 <b>Sanity (MIND)</b></td><td>Darkness, rain, wolves and low HP fray it. Firelight (+), cooked food (+10), berries (+4) and picked flowers (+12) restore it. Under 30, shadow creatures drift in; banish them or recover past 50.</td></tr>" +
    "<tr><td>🌕 <b>Full moon</b></td><td>Every 3rd night: brighter dark, faster sanity drain, and a bigger, faster, red-eyed wolf pack that fears fire less.</td></tr>" +
    "<tr><td>👑 <b>The Alpha &amp; the Cloak</b></td><td>On full-moon nights one huge Alpha wolf stalks you — marked in red on the minimap. It is tougher than any pack wolf, but a spear, a fire and a wall to kite it around make it a fair fight. Fell it and take its pelt: the <b>Alpha Cloak</b> (craft it from 1 pelt) halves the health the night cold takes from you.</td></tr>" +
    "<tr><td>🔊 <b>Sound</b></td><td>Everything you hear is synthesized live — wind, birdsong, crickets, rain, campfire crackle, howls. <b>M</b> or the speaker button mutes it.</td></tr>" +
    "<tr><td>💾 <b>Saving</b></td><td>The wilds remember you at every dawn (auto-save), and the Save button in this panel saves on the spot. <b>Continue</b> on the title screen picks the run back up. Death erases the save — the wilds are not kind.</td></tr>" +
    "<tr><td>💀 <b>Death</b></td><td>Death is a tally, not an ending: the screen counts your days and everything your hands did — gathered, fished, cooked, felled, built. Press <b>R</b> to begin again.</td></tr>" +
    "<tr><td>🎣 <b>Fishing</b></td><td>Stand on a pond or river bank and hold <b>E</b> to cast. When the bobber splashes and a <b>!</b> pops, strike with <b>Space</b>/click. Cook fish by a fire.</td></tr>" +
    "<tr><td>🦌 <b>Hunting</b></td><td>Deer and rabbits graze and bolt when you near — though a long chase tires them out. Your swing follows the way you last moved (a freshly moved mouse can aim it instead); walk over the meat, cook it by a fire (hold <b>E</b>).</td></tr>" +
    "<tr><td>🧱 <b>Walls</b></td><td>Craft a wooden wall (4 wood) to block wolves — they will chew through it (220 HP), buying you real time to reach the fire.</td></tr>" +
    "<tr><td>🗺 <b>The wilds</b></td><td>Pinewood (NW, trees), Berry Belt (centre band), Home Meadow (spawn), the Highland (SE, stone), the Ember Sands (SW, cacti and an oasis), two ponds and the river down the east. The minimap shows terrain, water, your fires and you.</td></tr>" +
    "</table>",
  "day.label": "Day {d}",
  "phase.Day": "Day",
  "phase.Dusk": "Dusk",
  "phase.Night": "Night",
  "phase.Dawn": "Dawn",
  "phase.fullmoon": " — full moon!",
  "phase.nighthint": " — stay by the fire",
  "phase.rain": " · 🌧 Rain",
  "phase.fog": " · 🌫 Fog",
  "score.line": "Wolves repelled: {a} · 🦌 Hunted: {b} · 👁 Shadows: {c}",
  "status.warm": "Warm and safe",
  "status.fire": "🔥 Warm by the fire",
  "status.nearfire": "Near a campfire",
  "status.wilds": "Out in the wilds",
  "status.freezing": "🥶 Freezing! Get to a campfire",
  "status.cold": "❄ The cold is creeping in…",
  "status.soaked": "🌧 Soaked — hunger bites harder in the rain",
  "status.scorch": "🥵 Scorching! Get to the oasis or out of the sands",
  "status.heat": "🌡 The sand heat is rising…",
  "status.starving": "🍽 Starving! Eat something (F)",
  "status.shadows": "👁 Shadows whisper at the edge of sight…",
  "food.cookedmeat": "Cooked meat",
  "food.cookedfish": "Cooked fish",
  "food.berry": "Berry",
  "food.cactus": "Cactus fruit",
  "food.rawmeat": "Raw meat",
  "food.rawfish": "Raw fish",
  "eat.label": "{icon} Eat {name}<br><small>key F · +{gain} food</small>",
  "eat.none": "🍽 Eat<br><small>key F · no food</small>",
  "toast.daystart": "☀ Day 1 — follow your first steps, and gather before dark.",
  "toast.newdawn": "☀ A new dawn. Day 1 — gather before dark.",
  "toast.dayN": "☀ Day {d} — you made it through the night.",
  "toast.questsDone": "🎉 First steps complete — you know the wilds now. Survive!",
  "toast.dusk": "🌇 Dusk — night is coming. Build a fire.",
  "toast.duskMoon": "🌇 Dusk — tonight the moon rises full…",
  "toast.night": "🌙 Night falls. Wolves are hunting…",
  "toast.nightMoon": "🌕 Full Moon — the pack is restless",
  "toast.dawn": "🌅 Dawn breaks — the wolves scatter.",
  "toast.fogLift": "🌦 The fog lifts.",
  "toast.rainPass": "🌦 The rain passes.",
  "toast.alphaHowl": "🐺 A monstrous howl rolls over the wilds — THE ALPHA stalks this full-moon night!",
  "toast.alphaFalls": "👑 THE ALPHA FALLS! Walk over its pelt — it crafts a cloak against the cold.",
  "toast.wolfBerry": "The wolf dropped a berry pouch! 🫐 +1",
  "toast.deerDown": "🦌 Deer down — walk over the meat to take it!",
  "toast.rabbitDown": "🐇 Rabbit down — walk over the meat to take it!",
  "toast.shadowGone": "The shadow unravels… your mind clears a little.",
  "toast.fishCaught": "🐟 Caught a fish! Cook it by a fire (hold E nearby).",
  "toast.fishSlip": "💨 It slipped the hook…",
  "toast.boot": "🥾 Just a soggy old boot.",
  "toast.fishAway": "💨 The fish got away…",
  "toast.cookMeat": "🍖 Cooked meat ready — F to eat (+55 food).",
  "toast.cookFish": "🍥 Cooked fish ready — F to eat (+45 food).",
  "toast.flower": "🌸 The flowers steady your mind (+12 sanity).",
  "toast.nofood": "No food — hunt, fish or pick berries.",
  "toast.cloakWorn": "🧥 Alpha cloak worn — the night cold now bites half as hard.",
  "toast.wallWet": "💧 Too wet to build in the water.",
  "toast.wallClose": "Too close to another wall.",
  "toast.wallRaised": "🧱 Wooden wall raised — wolves will have to chew through it.",
  "toast.fireLit": "🔥 Campfire lit — its light keeps wolves and cold away.",
  "toast.axeMade": "🪓 Stone axe crafted — gathering is twice as fast.",
  "toast.spearMade": "🔱 Spear crafted — clicks and Space hit much harder.",
  "toast.cactusHurt": "🌵 The cactus spines bite back!",
  "toast.muteOff": "🔇 Sound off — M to bring the wilds back.",
  "toast.muteOn": "🔊 Sound on.",
  "toast.saved": "💾 Saved — the wilds will remember this run.",
  "toast.loaded": "📂 Welcome back — the wilds kept your place.",
  "die.cold": "The cold took you on day {d}.",
  "die.heat": "The desert sun took you on day {d}.",
  "die.hunger": "Hunger took you on day {d}.",
  "death.fell": "You fell on day {d}.",
  "death.survived1": "You survived {d} full day first.",
  "death.survivedN": "You survived {d} full days first.",
  "death.gathered": "🪵 Gathered: {w} wood · {s} stone · {b} berries",
  "death.line2": "🎣 Fish caught: {f} · 🍖 Meals cooked: {c} · 🔨 Fires & walls built: {n}",
  "death.line3": "🐺 Wolves felled: {w} · 🦌 Hunted: {h} · 👁 Shadows banished: {s}",
  "death.alpha": " · 👑 Alpha slain!",
  "hint.duskfire": "🌇 Night falls in ~30s — craft a campfire (5 wood · 3 stone) and stay in its light!",
  "hint.sanity": "🧠 Your mind is fraying — firelight, cooked food and picked flowers (hold E) restore sanity.",
  "hint.rain": "🌧 Rain: hunger drains faster and fires burn quicker — but the fish bite sooner.",
  "hint.pond": "🎣 Open water — hold E to cast a line; strike with Space when the bobber splashes!",
  "hint.desert": "🏜 The Ember Sands: scorching by day, bitter cold by night. Cactus fruit (hold E) keeps you going — mind the spines, and stay near the oasis.",
  "hint.fog": "🌫 Fog: the world shrinks to what your light can hold, and the quiet frays the mind. Stay near the fire.",
  "hint.moon": "🌕 Tomorrow night the full moon rises — stock up tonight. And beware: an Alpha wolf stalks full-moon nights. Fell it, and its pelt makes a cloak against the cold.",
  "dmg.wolf": "A wolf tore into you!",
  "dmg.frenzy": "A frenzied wolf tore into you!",
  "dmg.alpha": "👑 The Alpha tore into you!",
  "dmg.shadow": "👁 A shadow clawed at you!"
},
zh: {
  "bar.hp": "生命",
  "bar.food": "食物",
  "bar.mind": "理智",
  "bar.cold": "严寒",
  "item.wood": "木头",
  "item.stone": "石头",
  "item.pelt": "狼王皮",
  "toast.needMore": "材料不足：{list}",
  "toast.fishFar": "🎣 离开阔水面太远 — 再往岸边走近一点。",
  "toast.fishDeep": "🎣 你站在水里了 — 回到岸边再抛竿。",
  "hint.face": "🌲 面向树木、岩石或灌木，按住 E 采集。",
  "quest.title": "🌱 新手第一步",
  "quest.move": "用 <b>W A S D</b> 移动",
  "quest.wood": "面向树木按住 <b>E</b> — 采集 3 块木头",
  "quest.eat": "吃点东西（<b>F</b>）",
  "quest.fire": "制作并点燃一堆篝火",
  "quest.night": "活过第一个夜晚",
  "quest.done": "🎉 你已经熟悉荒野了 — 活下去！",
  "inv.t.wood": "木头",
  "inv.t.stone": "石头",
  "inv.t.berry": "浆果",
  "inv.t.cactus": "仙人掌果 — 沙漠食物（+18 食物），小心尖刺",
  "inv.t.rawmeat": "生肉 — 在篝火边烤熟",
  "inv.t.cookedmeat": "烤肉（+55 食物）",
  "inv.t.rawfish": "生鱼 — 在篝火边烤熟",
  "inv.t.cookedfish": "烤鱼（+45 食物）",
  "inv.t.pelt": "狼王皮 — 制作狼王斗篷",
  "inv.t.axe": "石斧",
  "inv.t.spear": "长矛",
  "inv.t.cloak": "狼王斗篷 — 夜寒伤害减半",
  "chip.axe": "🪓 石斧",
  "chip.spear": "🔱 长矛",
  "chip.cloak": "🧥 斗篷",
  "craft.title": "制作",
  "craft.fire": "🔥 篝火<br><small>5 木 · 3 石</small>",
  "craft.axe": "🪓 石斧<br><small>3 木 · 2 石</small>",
  "craft.spear": "🔱 长矛<br><small>4 木 · 2 石</small>",
  "craft.wall": "🧱 木墙<br><small>4 木 · 阻挡狼群</small>",
  "craft.cloak": "🧥 狼王斗篷<br><small>1 狼王皮 · 夜寒减半</small>",
  "hint.line": "WASD 移动 · 按住 E — 采集 · 烹饪 · 钓鱼 · 添柴 · 空格/点击 — 攻击 · F 进食 · H 帮助 · M 声音",
  "minimap.title": "荒野地图",
  "helpbtn.title": "帮助 (H)",
  "mutebtn.title": "声音开关 (M)",
  "langbtn.title": "Language / 语言",
  "death.h1": "荒野又收走了一个旅人。",
  "death.restart": "再来一局 (R)",
  "title.tag": "白天采集，入夜生火，活过长夜。",
  "title.small": "守住你的身体，也守住你的心智 — 理智崩坏时，影子就会找上门。<br>每逢第三夜，满月会带来狼王。杀了它，穿上它的皮。<br>草甸之外，还有河流、焦热的沙漠和一条活生生的食物链。",
  "title.begin": "开始",
  "title.newgame": "新游戏",
  "title.confirm": "旧存档将被删除 — 再点一次重新开始",
  "title.continue": "▶ 继续游戏",
  "title.savebad": "这里躺着一份旧版本的存档 — 它无法读取，但新游戏随时欢迎。",
  "guide.h1": "🌲 生存指南",
  "guide.body": "<p><b>目标：</b>尽可能多活几天。这里没有通关 — 只有比昨天多活一夜。</p>" +
    "<p class=\"loop-line\">🌲 白天<b>采集</b> → 🔨 <b>制作</b>篝火 → 🔥 天黑前<b>生火</b> → 🌙 <b>活过夜晚</b> → 循环</p>" +
    "<table class=\"guide-table\">" +
    "<tr><td><b>W A S D</b> / 方向键</td><td>移动</td><td><b>按住 E</b></td><td>采集 · 采花 · 烹饪 · 钓鱼 · 添柴</td></tr>" +
    "<tr><td><b>点击 / 空格</b></td><td>攻击（鱼咬钩时也能提竿）</td><td><b>F</b></td><td>吃最好的食物</td></tr>" +
    "<tr><td><b>H</b> 或 <b>?</b></td><td>帮助与玩法总览</td><td><b>M</b></td><td>声音开 / 关</td></tr>" +
    "</table>" +
    "<p class=\"small\">盯紧三条状态：<b>生命</b>、<b>食物</b>和<b>理智</b>。夜寒与饥饿会扣生命；黑暗、雨、雾和狼群会磨损理智 — 火光、熟食和鲜花能恢复它。右上角的地图标着松林、浆果带、岩石高地、两座池塘、河流和余烬沙漠。进入游戏后会有一份新手清单带你起步。每个黎明，荒野都会记住你的进度 — 而当它最终收走你时，会先清点你活过的日子和做过的一切。</p>",
  "guide.start": "开始求生",
  "help.h1": "📖 荒野生存手册",
  "help.scroll": "▼ 向下滚动查看更多 ▼",
  "help.save": "💾 保存游戏",
  "help.close": "回到荒野 (H)",
  "help.body": "<table class=\"guide-table\">" +
    "<tr><td>☀ <b>昼与夜</b></td><td>一天 4 分钟。夜里远离火光会被冻伤，狼群也会出来狩猎。篝火能回血，也能让狼群不敢靠近。</td></tr>" +
    "<tr><td>🌧 <b>天气</b></td><td>雨幕会不时压境：饥饿消耗更快、篝火烧得更快、更费柴 — 但鱼咬钩也更快。附带闪电。<b>雾</b>也会漫起，黎明最浓：所有光圈都会缩小，寂静还会磨损<b>理智</b>。</td></tr>" +
    "<tr><td>🌊 <b>河流</b></td><td>一条大河自北向南切开荒野。深水河道能挡住一切行走的生物；浅滩可以蹚过，但会拖慢脚步。在河岸钓鱼和在池塘边完全一样。</td></tr>" +
    "<tr><td>🏜 <b>余烬沙漠</b></td><td>西南的沙漠：白天烈日灼人（持续扣血 — 靠近绿洲的水边能躲），夜里严寒刺骨。仙人掌结着果子（按住 <b>E</b>，+18 食物），但尖刺也会扎人；那里的池塘就是绿洲，四周环绕着绿意。</td></tr>" +
    "<tr><td>🦌 <b>活生生的世界</b></td><td>狼不只猎你，也猎鹿和兔子 — 吃饱的狼不会招惹你，它猎杀的猎物还会掉肉供你捡漏。兽群会繁殖恢复，浆果灌木和花丛每天都会向外蔓延一点。</td></tr>" +
    "<tr><td>🧠 <b>理智</b></td><td>黑暗、雨、狼群和低血量都会磨损它。火光（+）、熟食（+10）、浆果（+4）和采花（+12）能恢复。低于 30 时，影子怪会飘然而至；驱散它们，或把理智恢复到 50 以上。</td></tr>" +
    "<tr><td>🌕 <b>满月</b></td><td>每逢第三夜：夜色更亮，理智掉得更快，狼群更大、更快、红着眼睛，也更不怕火。</td></tr>" +
    "<tr><td>👑 <b>狼王与斗篷</b></td><td>满月之夜会有一只巨大的狼王潜行而至 — 在小地图上标为红点。它比任何狼都更强韧，但长矛、篝火加一段木墙的风筝打法能让这场战斗变得公平。杀了它，剥下它的皮：<b>狼王斗篷</b>（用 1 张皮制作）能让夜寒夺走的生命减半。</td></tr>" +
    "<tr><td>🔊 <b>声音</b></td><td>你听到的一切都是实时合成的 — 风声、鸟鸣、虫鸣、雨声、篝火噼啪和狼嚎。按 <b>M</b> 或喇叭按钮静音。</td></tr>" +
    "<tr><td>💾 <b>存档</b></td><td>每个黎明荒野都会自动记住你的进度（自动存档），也可以在本面板点「保存游戏」随时存档。在标题画面点<b>继续游戏</b>即可回到这局。死亡会抹去存档 — 荒野从不仁慈。</td></tr>" +
    "<tr><td>💀 <b>死亡</b></td><td>死亡是一份清单，而不是终点：结算画面会清点你活过的天数和双手做过的一切 — 采集、钓鱼、烹饪、击杀、建造。按 <b>R</b> 重新开始。</td></tr>" +
    "<tr><td>🎣 <b>钓鱼</b></td><td>站在池塘或河岸边，按住 <b>E</b> 抛竿。当浮标溅起水花、<b>!</b> 弹出时，用<b>空格</b>/点击提竿。鱼要在篝火边烤熟。</td></tr>" +
    "<tr><td>🦌 <b>狩猎</b></td><td>鹿和兔子在草地上吃草，你一靠近就会逃窜 — 但追久了它们会疲惫。你的挥击会朝向你最后移动的方向（刚移动过的鼠标也可以瞄准）；走过猎物的肉即可拾取，在篝火边按住 <b>E</b> 烹饪。</td></tr>" +
    "<tr><td>🧱 <b>木墙</b></td><td>制作一段木墙（4 木）阻挡狼群 — 它们会啃穿它（220 点耐久），为你争取真正跑回火边的时间。</td></tr>" +
    "<tr><td>🗺 <b>荒野</b></td><td>松林（西北，树木）、浆果带（中部横带）、家园草甸（出生点）、高地（东南，石头）、余烬沙漠（西南，仙人掌与绿洲）、两座池塘和东边的大河。小地图会显示地形、水域、你的篝火和你自己。</td></tr>" +
    "</table>",
  "day.label": "第 {d} 天",
  "phase.Day": "白天",
  "phase.Dusk": "黄昏",
  "phase.Night": "夜晚",
  "phase.Dawn": "黎明",
  "phase.fullmoon": " — 满月！",
  "phase.nighthint": " — 待在火边",
  "phase.rain": " · 🌧 下雨",
  "phase.fog": " · 🌫 大雾",
  "score.line": "击退狼群：{a} · 🦌 猎杀：{b} · 👁 驱散影子：{c}",
  "status.warm": "温暖又安全",
  "status.fire": "🔥 篝火边暖洋洋",
  "status.nearfire": "在篝火附近",
  "status.wilds": "身处荒野",
  "status.freezing": "🥶 冻僵了！快回到篝火边",
  "status.cold": "❄ 寒意正在逼近…",
  "status.soaked": "🌧 淋湿了 — 雨中饥饿来得更快",
  "status.scorch": "🥵 热浪灼人！去绿洲或离开沙漠",
  "status.heat": "🌡 沙地热气正在升腾…",
  "status.starving": "🍽 饿坏了！吃点东西（F）",
  "status.shadows": "👁 影子在视野边缘低语…",
  "food.cookedmeat": "烤肉",
  "food.cookedfish": "烤鱼",
  "food.berry": "浆果",
  "food.cactus": "仙人掌果",
  "food.rawmeat": "生肉",
  "food.rawfish": "生鱼",
  "eat.label": "{icon} 吃{name}<br><small>F 键 · +{gain} 食物</small>",
  "eat.none": "🍽 进食<br><small>F 键 · 没有食物</small>",
  "toast.daystart": "☀ 第 1 天 — 跟着新手清单走，天黑前多采集。",
  "toast.newdawn": "☀ 新的黎明。第 1 天 — 天黑前多采集。",
  "toast.dayN": "☀ 第 {d} 天 — 你熬过了这一夜。",
  "toast.questsDone": "🎉 新手第一步全部完成 — 你已经熟悉荒野了。活下去！",
  "toast.dusk": "🌇 黄昏 — 夜晚将至。生一堆火吧。",
  "toast.duskMoon": "🌇 黄昏 — 今晚满月升起…",
  "toast.night": "🌙 夜幕降临。狼群正在狩猎…",
  "toast.nightMoon": "🌕 满月 — 狼群躁动不安",
  "toast.dawn": "🌅 黎明破晓 — 狼群散去了。",
  "toast.fogLift": "🌦 雾散了。",
  "toast.rainPass": "🌦 雨停了。",
  "toast.alphaHowl": "🐺 一声巨嚎滚过荒野 — 狼王在这个满月之夜潜行而至！",
  "toast.alphaFalls": "👑 狼王倒下了！走过它的皮 — 可以做成御寒斗篷。",
  "toast.wolfBerry": "狼掉了一个浆果袋！🫐 +1",
  "toast.deerDown": "🦌 鹿倒下了 — 走过它的肉即可拾取！",
  "toast.rabbitDown": "🐇 兔子倒下了 — 走过它的肉即可拾取！",
  "toast.shadowGone": "影子消散了…你的心神清明了一些。",
  "toast.fishCaught": "🐟 钓到鱼了！在篝火边烤熟它（在火边按住 E）。",
  "toast.fishSlip": "💨 它脱钩了…",
  "toast.boot": "🥾 只是一只湿透的旧靴子。",
  "toast.fishAway": "💨 鱼跑掉了…",
  "toast.cookMeat": "🍖 烤肉好了 — 按 F 吃（+55 食物）。",
  "toast.cookFish": "🍥 烤鱼好了 — 按 F 吃（+45 食物）。",
  "toast.flower": "🌸 鲜花安抚了你的心神（+12 理智）。",
  "toast.nofood": "没有食物 — 去狩猎、钓鱼或采浆果吧。",
  "toast.cloakWorn": "🧥 穿上狼王斗篷 — 夜寒的啃咬减半了。",
  "toast.wallWet": "💧 水里太湿，没法筑墙。",
  "toast.wallClose": "离另一段墙太近了。",
  "toast.wallRaised": "🧱 木墙立起来了 — 狼群得先啃穿它。",
  "toast.fireLit": "🔥 篝火点燃 — 火光能驱退狼群和寒意。",
  "toast.axeMade": "🪓 石斧做好了 — 采集速度翻倍。",
  "toast.spearMade": "🔱 长矛做好了 — 点击和空格的伤害大增。",
  "toast.cactusHurt": "🌵 仙人掌的刺扎回来了！",
  "toast.muteOff": "🔇 已静音 — 按 M 把荒野的声音带回来。",
  "toast.muteOn": "🔊 声音已开启。",
  "toast.saved": "💾 已保存 — 荒野会记住这一局。",
  "toast.loaded": "📂 欢迎回来 — 荒野为你留着位置。",
  "die.cold": "寒冷在第 {d} 天带走了你。",
  "die.heat": "沙漠的烈日在第 {d} 天带走了你。",
  "die.hunger": "饥饿在第 {d} 天带走了你。",
  "death.fell": "你倒在了第 {d} 天。",
  "death.survived1": "此前你完整活过了 {d} 天。",
  "death.survivedN": "此前你完整活过了 {d} 天。",
  "death.gathered": "🪵 采集：{w} 木 · {s} 石 · {b} 浆果",
  "death.line2": "🎣 钓获：{f} · 🍖 烹饪：{c} · 🔨 建造篝火与木墙：{n}",
  "death.line3": "🐺 击杀狼：{w} · 🦌 猎杀：{h} · 👁 驱散影子：{s}",
  "death.alpha": " · 👑 斩杀狼王！",
  "hint.duskfire": "🌇 约 30 秒后天黑 — 做一堆篝火（5 木 · 3 石），待在火光里！",
  "hint.sanity": "🧠 你的心智正在崩坏 — 火光、熟食和采花（按住 E）能恢复理智。",
  "hint.rain": "🌧 下雨：饥饿消耗更快、篝火烧得更快 — 但鱼咬钩也更快。",
  "hint.pond": "🎣 开阔水面 — 按住 E 抛竿；浮标溅起水花时按空格提竿！",
  "hint.desert": "🏜 余烬沙漠：白天焦热，夜里严寒。仙人掌果（按住 E）能续命 — 小心尖刺，靠近绿洲。",
  "hint.fog": "🌫 大雾：世界缩到你的光圈之内，寂静磨损心智。待在火边。",
  "hint.moon": "🌕 明晚满月升起 — 今晚多囤物资。小心：满月之夜有狼王潜行。杀了它，它的皮能做成御寒斗篷。",
  "dmg.wolf": "狼撕咬了你！",
  "dmg.frenzy": "狂暴的狼撕咬了你！",
  "dmg.alpha": "👑 狼王撕咬了你！",
  "dmg.shadow": "👁 影子抓伤了你！"
}
};

/* The live language: stored choice first, then the browser's tongue. */
EW.lang = (function () {
  try {
    var saved = window.localStorage.getItem("emberwild-lang");
    if (saved === "en" || saved === "zh") return saved;
  } catch (e) { /* storage can be refused; the game plays on */ }
  var nav = (window.navigator && (navigator.language || navigator.userLanguage)) || "en";
  return /^zh/i.test(nav) ? "zh" : "en";
})();

EW.t = function (key, vars) {
  var s = (EW.STR[EW.lang] && EW.STR[EW.lang][key]) || EW.STR.en[key] || key;
  if (vars) {
    for (var k in vars) s = s.split("{" + k + "}").join(String(vars[k]));
  }
  return s;
};

/* Swap every tagged static element to the live language. */
EW.applyI18n = function () {
  var i, els;
  els = document.querySelectorAll("[data-i18n]");
  for (i = 0; i < els.length; i++) els[i].textContent = EW.t(els[i].getAttribute("data-i18n"));
  els = document.querySelectorAll("[data-i18n-html]");
  for (i = 0; i < els.length; i++) els[i].innerHTML = EW.t(els[i].getAttribute("data-i18n-html"));
  els = document.querySelectorAll("[data-i18n-title]");
  for (i = 0; i < els.length; i++) els[i].title = EW.t(els[i].getAttribute("data-i18n-title"));
  document.documentElement.lang = EW.lang === "zh" ? "zh-CN" : "en";
};

/* Switch language, remember it, repaint the static page, and let the
   game loop know (main.js hooks in to refresh its cached labels). */
EW.setLang = function (lang) {
  if (lang !== "en" && lang !== "zh") return;
  EW.lang = lang;
  try { window.localStorage.setItem("emberwild-lang", lang); } catch (e) {}
  EW.applyI18n();
  if (EW.onLangChange) EW.onLangChange(lang);
};
