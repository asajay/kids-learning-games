// Sunny Town life in the city (16-18+): your own apartment to furnish, a pet that follows you, the bank with
// daily interest, and quests that earn Town Stars. Same ideas as the kid town, grown up for the big city.
(function () {
  const MC = window.MC; if (!MC.scene || !MC.panel) return;
  const THREE = MC.THREE, W = MC.W, scene = MC.scene, player = MC.player, B = MC.Batch;
  const { clamp, pick } = MC;
  const $ = id => document.getElementById(id);
  const panel = MC.panel;

  // ---------- Save ----------
  const KEY = "metro:life";
  let L; try { L = JSON.parse(MC.ls.get(KEY, "{}")) || {}; } catch { L = {}; }
  L = Object.assign({ bank: 0, pet: null, furn: {}, wall: "#e9ecef", stats: {}, quests: {}, stars: 0, playMin: 0, day: 0 }, L);
  const save = () => MC.ls.set(KEY, JSON.stringify(L));
  function popup(msg, ms = 2400) { const p = $("popup"); p.textContent = msg; p.classList.add("show"); clearTimeout(popup.t); popup.t = setTimeout(() => p.classList.remove("show"), ms); }
  const money = n => `$${Math.floor(n)}`;

  // ---------- Places: home door, bank, pet shop ----------
  const fac = (type, pick) => W.blocks.find(b => b.type === type && pick(b));
  const homeB = fac("apartments", b => b.r === 3 && b.c === 2) || W.blockOf("apartments");
  const bankB = fac("office", b => b.r === 3 && b.c === 4) || W.blockOf("office");
  const shopB = W.blockOf("shops");
  // Front doors on the south side of the right building in each block.
  const PL = {
    home: { x: homeB.cx + 12, z: homeB.cz + 8 + 13, label: "Your apartment", icon: "🏠", color: "#51cf66" },
    bank: { x: bankB.cx, z: bankB.cz + 19, label: "Sunny Bank", icon: "🏦", color: "#4dabf7" },
    pets: { x: shopB.cx + 15, z: shopB.cz - 6 + 15, label: "Pet Shop", icon: "🐶", color: "#ffa94d" },
  };
  const Bt = new B();
  const doorM = { home: MC.mat(0x2f9e44, 0.5), bank: MC.mat(0x1864ab, 0.4, 0.3), pets: MC.mat(0xe8590c, 0.5) };
  for (const [k, p] of Object.entries(PL)) {
    // Door frame + double door + step, on the building's south wall.
    Bt.add("door-frame", MC.mat(0xdee2e6, 0.6), new THREE.BoxGeometry(2.6, 3.0, 0.2), MC.mtx(p.x, W.PLAZA + 1.5, p.z + 0.08));
    Bt.add("door-" + k, doorM[k], new THREE.BoxGeometry(2.1, 2.6, 0.22), MC.mtx(p.x, W.PLAZA + 1.3, p.z + 0.12));
    Bt.add("door-knob", MC.mat(0xffd43b, 0.2, 0.9), new THREE.SphereGeometry(0.06, 8, 6), MC.mtx(p.x + 0.7, W.PLAZA + 1.2, p.z + 0.26));
    W.sign(p.x, p.z + 0.26, `${p.icon} ${p.label.toUpperCase()}`, 3.6, 0.6, W.PLAZA + 2.95, 0, k === "bank" ? "#1864ab" : k === "pets" ? "#e8590c" : "#2f9e44", "#fff");
    W.spots[k === "home" ? "home" : k] = { x: p.x, z: p.z + 2.5, label: p.label };
  }
  Bt.build(scene, false);

  // ---------- Days: interest and pet hunger. One day = 24 minutes of play (one game day). ----------
  function newDay(sleep) {
    L.day++;
    const lines = [];
    if (L.bank > 0) { const gain = Math.max(1, Math.floor(L.bank * 0.05)); L.bank += gain; lines.push(`🏦 +${money(gain)} interest`); }
    if (L.pet) { L.pet.food = Math.max(0, (L.pet.food ?? 100) - 25); if (L.pet.food < 30) lines.push(`🐾 ${L.pet.name} is hungry!`); }
    save(); refreshBadge();
    MC.toast(`${sleep ? "Good morning!" : "A new day."} ${lines.join(" · ") || "Have a great day."}`, 4200);
  }

  // ---------- Apartment ----------
  const FURN = [
    ["sofa", "🛋️ Sofa", 120], ["tv", "📺 Big TV", 220], ["bed", "🛏️ Double bed", 180], ["plant", "🪴 Plants", 40],
    ["shelf", "📚 Bookshelf", 70], ["pc", "🖥️ Gaming PC", 350], ["fish", "🐠 Aquarium", 150], ["art", "🖼️ Wall art", 60],
  ];
  const WALLS = [["Soft white", "#e9ecef"], ["Sky blue", "#a5d8ff"], ["Mint", "#b2f2bb"], ["Peach", "#ffd8a8"], ["Lavender", "#d0bfff"], ["Charcoal", "#495057"]];
  function homeMenu(msg) {
    const owned = FURN.filter(([id]) => L.furn[id]);
    const room = owned.length ? owned.map(f => f[1].split(" ")[0]).join(" ") : "Empty for now.";
    const night = MC.night > 0.6 || MC.tod >= 20 || MC.tod < 5;
    const opts = [
      ["Buy furniture", () => furnMenu()],
      ["Paint the walls ($20)", () => wallMenu()],
      [night ? "😴 Sleep till morning" : "😴 Sleep (only at night)", () => {
        if (!night) return homeMenu("You're not tired yet. Come back after 8 pm.");
        player.hp = player.maxHp; MC.tod = 7; MC.applyTime && MC.applyTime(); L.playMin = Math.ceil(L.playMin / 24 + 0.001) * 24; panel.close(); newDay(true);
      }],
    ];
    if (L.pet) opts.push([`🍖 Feed ${L.pet.name} ($5)`, () => feedPet(() => homeMenu(`${L.pet.name} loved that!`))]);
    opts.push(["Leave", panel.close]);
    panel.open("home", "🏠 Your apartment", `${msg ? msg + "\n\n" : ""}Room: ${room}\nWalls: ${(WALLS.find(w => w[1] === L.wall) || WALLS[0])[0]}\nCash ${money(MC.cash)} · Day ${L.day + 1}`, opts);
    panel.el.style.borderColor = L.wall;
  }
  function furnMenu() {
    panel.open("home", "🛋️ Furniture", `Cash ${money(MC.cash)}. Things you own are ticked.`, [
      ...FURN.map(([id, name, price]) => [L.furn[id] ? `✓ ${name}` : `${name} ${money(price)}`, () => {
        if (L.furn[id]) return;
        if (MC.cash < price) return homeMenu(`You need ${money(price)} for that. Taxi jobs and races pay well (J).`);
        MC.addCash(-price); L.furn[id] = 1; save(); MC.sfx("click"); track("furn"); homeMenu(`${name} delivered!`);
      }]),
      ["Back", () => homeMenu()],
    ]);
  }
  function wallMenu() {
    panel.open("home", "🎨 Wall colour", "Pick a colour ($20).", [
      ...WALLS.map(([n, c]) => [n, () => { if (MC.cash < 20) return homeMenu("You need $20."); MC.addCash(-20); L.wall = c; save(); homeMenu(`Walls painted ${n.toLowerCase()}.`); }, `background:${c};color:${c === "#495057" ? "#fff" : "#111"}`]),
      ["Back", () => homeMenu()],
    ]);
  }

  // ---------- Bank ----------
  function bankMenu(msg) {
    const move = (amt, toBank) => {
      if (toBank) { amt = Math.min(amt, Math.floor(MC.cash)); if (!amt) return bankMenu("No cash to save."); MC.addCash(-amt); L.bank += amt; }
      else { amt = Math.min(amt, L.bank); if (!amt) return bankMenu("Your savings are empty."); L.bank -= amt; MC.addCash(amt); }
      save(); MC.sfx("click"); track("bank"); bankMenu(toBank ? `Saved ${money(amt)}.` : `Took out ${money(amt)}.`);
    };
    const next = L.bank ? Math.max(1, Math.floor(L.bank * 0.05)) : 0;
    panel.open("bank", "🏦 Sunny Bank", `${msg ? msg + "\n\n" : ""}Wallet ${money(MC.cash)} · Savings ${money(L.bank)}\nSavings grow 5% every day (one day = 24 minutes of play). Next interest: ${money(next)}.\nTip: money in the bank is safe, and it grows while you play.`, [
      ["Save $50", () => move(50, true)], ["Save all", () => move(Infinity, true)],
      ["Take $50", () => move(50, false)], ["Take all", () => move(Infinity, false)],
      ["Leave", panel.close],
    ]);
  }

  // ---------- Pets ----------
  const PETS = { dog: ["🐶 Dog", "Biscuit", 150], cat: ["🐱 Cat", "Whiskers", 120], bunny: ["🐰 Bunny", "Hoppy", 90] };
  function petShopMenu(msg) {
    const opts = Object.entries(PETS).map(([type, [label, name, price]]) => [L.pet && L.pet.type === type ? `✓ ${label}` : `${label} ${money(price)}`, () => {
      if (L.pet && L.pet.type === type) return petShopMenu(`${L.pet.name} is already with you.`);
      if (MC.cash < price) return petShopMenu(`You need ${money(price)} to adopt a ${type}.`);
      MC.addCash(-price); L.pet = { type, name, food: 100 }; save(); makePet(); track("pet"); petShopMenu(`Say hello to ${name}! Feed them every day (here or at home).`);
    }]);
    if (L.pet) opts.push([`🍖 Feed ${L.pet.name} ($5)`, () => feedPet(() => petShopMenu(`${L.pet.name} is happy and full.`))]);
    opts.push(["Leave", panel.close]);
    panel.open("pets", "🐶 Pet Shop", `${msg ? msg + "\n\n" : ""}Adopt a friend who follows you around the city. Cash ${money(MC.cash)}.${L.pet ? `\n${L.pet.name}'s food: ${Math.round(L.pet.food)}%` : ""}`, opts);
  }
  function feedPet(after) {
    if (!L.pet) return;
    if (MC.cash < 5) { MC.toast("You need $5 for pet food."); return; }
    MC.addCash(-5); L.pet.food = Math.min(100, (L.pet.food ?? 100) + 50); save(); hearts(); after && after();
  }
  // Simple 3D pets built from rounded shapes.
  let pet = null;
  function makePet() {
    if (pet) { scene.remove(pet.g); pet = null; }
    if (!L.pet) return;
    const t = L.pet.type, g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const furC = { dog: 0xb07a45, cat: 0x6c6f73, bunny: 0xf1ede6 }[t], fur = MC.mat(furC, 0.9), dark = MC.mat(0x1a1a1a, 0.3), pink = MC.mat(0xf3a5b5, 0.6);
    const add = (geo, m, x, y, z, sx = 1, sy = 1, sz = 1, par = body) => { const k = new THREE.Mesh(geo, m); k.position.set(x, y, z); k.scale.set(sx, sy, sz); k.castShadow = true; par.add(k); return k; };
    const s = t === "dog" ? 1 : t === "cat" ? 0.8 : 0.6;
    add(new THREE.SphereGeometry(0.2 * s, 14, 10), fur, 0, 0.32 * s, 0, 1, 0.85, t === "bunny" ? 1.1 : 1.7);
    const head = add(new THREE.SphereGeometry(0.15 * s, 14, 10), fur, 0, 0.5 * s, 0.32 * s);
    for (const sd of [-1, 1]) {
      add(new THREE.SphereGeometry(0.025 * s, 8, 6), dark, sd * 0.06 * s, 0.54 * s, 0.45 * s);
      if (t === "dog") add(new THREE.SphereGeometry(0.06 * s, 8, 6), MC.mat(0x7a4a22, 0.9), sd * 0.12 * s, 0.56 * s, 0.28 * s, 0.5, 1.3, 0.8);
      if (t === "cat") add(new THREE.ConeGeometry(0.05 * s, 0.1 * s, 6), fur, sd * 0.08 * s, 0.66 * s, 0.3 * s);
      if (t === "bunny") add(new THREE.CapsuleGeometry(0.035, 0.22, 3, 8), fur, sd * 0.05, 0.78 * s + 0.12, 0.28 * s).rotation.z = sd * 0.15;
    }
    add(new THREE.SphereGeometry(0.03 * s, 8, 6), t === "dog" ? dark : pink, 0, 0.5 * s, 0.47 * s);
    const legs = [];
    for (const [x, z] of [[-0.1, 0.18], [0.1, 0.18], [-0.1, -0.18], [0.1, -0.18]]) { const lg = new THREE.Group(); lg.position.set(x * s, 0.22 * s, z * s * (t === "bunny" ? 0.6 : 1)); body.add(lg); add(new THREE.CylinderGeometry(0.035 * s, 0.03 * s, 0.22 * s, 6).translate(0, -0.11 * s, 0), fur, 0, 0, 0, 1, 1, 1, lg); legs.push(lg); }
    const tail = add(t === "bunny" ? new THREE.SphereGeometry(0.06, 8, 6) : new THREE.CylinderGeometry(0.02 * s, 0.03 * s, 0.28 * s, 6), t === "bunny" ? MC.mat(0xffffff, 0.9) : fur, 0, 0.42 * s, -0.36 * s);
    if (t !== "bunny") tail.rotation.x = -0.8;
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.3 * s, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.25, depthWrite: false })); sh.position.y = 0.02; g.add(sh);
    scene.add(g);
    pet = { g, body, legs, tail, head, x: player.x + 1.2, z: player.z - 1.2, yaw: 0, phase: 0, hop: 0, heartT: 0 };
    g.position.set(pet.x, W.ground(pet.x, pet.z), pet.z);
  }
  const heartTex = (() => { const [c, g] = MC.canvas(64, 64); g.font = "48px serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("❤️", 32, 34); return MC.tex(c, false); })();
  const heart = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false })); heart.scale.set(0.5, 0.5, 1); heart.visible = false; scene.add(heart);
  function hearts() { if (pet) { pet.heartT = 1.5; pet.hop = 1; } chirp(); }
  function chirp() {
    const a = MC.audio && MC.audio(); if (!a || !L.pet) return;
    const t = a.ctx.currentTime, f = { dog: [420, 300], cat: [700, 520], bunny: [900, 1100] }[L.pet.type];
    const o = a.ctx.createOscillator(), g = a.ctx.createGain(); o.type = L.pet.type === "dog" ? "sawtooth" : "sine";
    o.frequency.setValueAtTime(f[0], t); o.frequency.exponentialRampToValueAtTime(f[1], t + 0.18); g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g); g.connect(a.out); o.start(t); o.stop(t + 0.25);
  }
  function updatePet(dt, t) {
    if (!pet) return;
    const g = pet.g;
    // Rides along (hidden) in vehicles; waits on land while you swim.
    g.visible = !player.vehicle;
    if (player.vehicle) { pet.x = player.vehicle.x; pet.z = player.vehicle.z; return; }
    const s = Math.sin(player.yaw), c = Math.cos(player.yaw);
    const tx = player.x - s * 1.3 + c * 0.7, tz = player.z - c * 1.3 - s * 0.7;
    let dx = tx - pet.x, dz = tz - pet.z, d = Math.hypot(dx, dz);
    const far = Math.hypot(player.x - pet.x, player.z - pet.z);
    if (far > 18) {   // got left behind: pop back next to you
      if (!W.hits(tx, tz, 0.3) && W.water(tx, tz) === null) { pet.x = tx; pet.z = tz; d = 0; }
    }
    let moving = false;
    if (d > 0.4) {
      const sp = Math.min(d * 2.2, 6.5) * dt, nx = pet.x + dx / d * sp, nz = pet.z + dz / d * sp;
      const okAt = (x, z) => !W.hits(x, z, 0.25) && Math.abs(x) < W.LIMIT - 1 && z > -W.LIMIT + 1 && z < W.SHORE - 1 && !(W.water(x, z) !== null && W.water(x, z) - W.ground(x, z) > 0.25);
      if (okAt(nx, nz)) { pet.x = nx; pet.z = nz; moving = true; }
      else if (okAt(nx, pet.z)) { pet.x = nx; moving = true; }
      else if (okAt(pet.x, nz)) { pet.z = nz; moving = true; }
      if (moving) pet.yaw = Math.atan2(dx, dz);
    } else pet.yaw = MC.damp ? MC.damp(pet.yaw, Math.atan2(player.x - pet.x, player.z - pet.z), 3, dt) : pet.yaw;
    pet.phase += dt * (moving ? 14 : 2);
    pet.hop = Math.max(0, pet.hop - dt * 2);
    const y = W.ground(pet.x, pet.z) + Math.abs(Math.sin(pet.hop * Math.PI * 2)) * 0.25 * (pet.hop > 0 ? 1 : 0) + (L.pet.type === "bunny" && moving ? Math.abs(Math.sin(pet.phase * 0.5)) * 0.12 : 0);
    g.position.set(pet.x, y, pet.z); g.rotation.y = pet.yaw;
    pet.legs.forEach((lg, i) => lg.rotation.x = moving ? Math.sin(pet.phase + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * 0.6 : 0);
    pet.tail.rotation.z = Math.sin(t * (L.pet.food > 30 ? 10 : 3)) * 0.5;
    if (pet.heartT > 0) { pet.heartT -= dt; heart.visible = true; heart.position.set(pet.x, y + 0.9 + (1.5 - pet.heartT) * 0.4, pet.z); heart.material.opacity = Math.min(1, pet.heartT); } else heart.visible = false;
    MC.mapMarkers.push({ x: pet.x, z: pet.z, color: "#ffa94d", r: 2 });
  }
  makePet();
  // Traffic stops for your pet too.
  const prevAhead = MC.peopleAhead;
  MC.peopleAhead = check => (prevAhead && prevAhead(check)) || (pet && pet.g.visible && check(pet.x, pet.z, 0.3) ? "person" : false);

  // ---------- Quests: Town Stars ----------
  const Q = [
    ["taxi1", "🚕 First fare", "Finish a taxi job (press J in a car).", s => s.taxi >= 1, 40],
    ["taxi5", "🚖 Taxi pro", "Finish 5 taxi jobs.", s => s.taxi >= 5, 120],
    ["race", "🏁 Racer", "Finish a checkpoint race.", s => s.race >= 1, 60],
    ["fuel", "⛽ Fill her up", "Fill a tank at the petrol station.", s => s.fuel >= 1, 20],
    ["paint", "🎨 Fresh paint", "Repaint a car at the paint shop.", s => s.paint >= 1, 30],
    ["saver", "🏦 Saver", "Have $500 in Sunny Bank.", () => L.bank >= 500, 80],
    ["pet", "🐾 Best friend", "Adopt a pet from the pet shop.", s => s.pet >= 1, 40],
    ["home", "🛋️ Home sweet home", "Buy 3 pieces of furniture.", () => Object.keys(L.furn).length >= 3, 60],
    ["air", "🛫 High flyer", "Stay in the air for 2 seconds off a ramp.", s => (s.air || 0) >= 2, 50],
    ["spar", "🥊 Sparring champ", "Beat Coach Bianca at the Fight Gym.", s => s.spar >= 1, 60],
    ["sea", "🌊 Sea swimmer", "Go for a swim in the sea.", s => s.sea >= 1, 20],
    ["night", "🌙 Night owl", "See the city at night.", s => s.night >= 1, 20],
  ];
  function track(name, v = 1) {
    const s = L.stats;
    if (name === "air") s.air = Math.max(s.air || 0, v); else s[name] = (s[name] || 0) + v;
    // Sunny Road points (js/sunny-road.js). Stealing and gang fights are tracked for quests but earn no SP there.
    if (window.SunnyRoad && (name !== "air" || v >= 1)) window.SunnyRoad.track(name);
    checkQuests(); save();
  }
  MC.track = track;
  function checkQuests() {
    for (const [id, title, , done, reward] of Q) {
      if (L.quests[id] || !done(L.stats)) continue;
      L.quests[id] = 1; L.stars += 2; MC.addCash(reward);
      popup(`QUEST DONE: ${title.toUpperCase()} · +$${reward} · ⭐⭐`, 3200);
      if (window.SunnyRoad) window.SunnyRoad.quest(id, title);
      MC.ls.set("best:sunny-city", String(L.stars));
    }
    refreshBadge();
  }
  MC.questCount = () => Q.length;
  MC.questsDone = () => Q.filter(q => L.quests[q[0]]).length;
  MC.questsMenu = () => {
    const txt = Q.map(([id, title, desc, , reward]) => `${L.quests[id] ? "✅" : "⬜"} ${title}: ${desc} (+$${reward})`).join("\n");
    panel.open("quests", `⭐ Quests · ${L.stars} Town Stars`, txt, [["Close", panel.close]]);
  };

  // HUD: Town Stars next to the cash.
  const badge = document.createElement("div"); badge.className = "mc-speed"; badge.id = "stars"; badge.title = "Town Stars (quests)";
  $("cash").after(badge);
  function refreshBadge() { badge.textContent = `⭐ ${L.stars}`; }
  refreshBadge();

  // Sunny Road: Sunny Points, the 50-level road, daily goals and the Top 20 (js/sunny-road.js).
  if (window.SunnyRoad) {
    window.SunnyRoad.init({
      world: "city",
      isPlaying: () => $("menu").hidden,
      hud: chip => { chip.className = "mc-speed sr-chip"; badge.after(chip); },
      onOpen: () => MC.pause && MC.pause(),
    });
    const rb = $("menu-road");
    if (rb) rb.addEventListener("click", () => window.SunnyRoad.open());
  }

  // ---------- Interactables (E) ----------
  const near = (p, k, r = 2.6) => Math.hypot(p.x - PL[k].x, p.z - (PL[k].z + 1.2)) < r;
  MC.interactables.push(
    { label: "E: Go into your apartment", dist(p) { return !p.vehicle && p.mode === "walk" && near(p, "home") ? 0.5 : Infinity; }, use: () => homeMenu() },
    { label: "E: Enter Sunny Bank", dist(p) { return !p.vehicle && p.mode === "walk" && near(p, "bank") ? 0.5 : Infinity; }, use: () => bankMenu() },
    { label: "E: Visit the pet shop", dist(p) { return !p.vehicle && p.mode === "walk" && near(p, "pets") ? 0.5 : Infinity; }, use: () => petShopMenu() },
    { get label() { return pet ? `E: Pet ${L.pet.name}` : ""; }, dist(p) { if (!pet || p.vehicle || p.mode !== "walk") return Infinity; const d = Math.hypot(pet.x - p.x, pet.z - p.z); return d < 1.6 ? d + 0.3 : Infinity; }, use: () => { hearts(); MC.toast(`${L.pet.name} ${L.pet.food < 30 ? "looks hungry. Feed them at home or the pet shop." : pick(["wags happily!", "loves you!", "wants to play!"])}`); } },
  );

  MC.systems.push({
    update(dt, t) {
      L.playMin += dt / 60;
      if (Math.floor(L.playMin / 24) > L.day) newDay(false);
      if (MC.night > 0.8 && !L.stats.night) track("night");
      updatePet(dt, t);
      // Close a place's panel when you walk away from it.
      const k = panel.kind; if ((k === "home" || k === "bank" || k === "pets") && !near(player, k, 5)) panel.close();
      for (const p of Object.values(PL)) MC.mapMarkers.push({ x: p.x, z: p.z + 1, color: p.color, r: 3 });
      if ((updateTick -= dt) <= 0) { updateTick = 5; save(); }
    },
  });
  let updateTick = 5;
  checkQuests();
  Object.assign(window.MetroCity, { life: { L, PL, homeMenu, bankMenu, petShopMenu, track, get pet() { return pet; }, newDay } });
})();
