// Sunny Town: a friendly open-world town for BrainArcade. Stage 1: map, walking, controls, buildings, townsfolk.
(function () {
  "use strict";

  // ---------- Map ----------
  const T = 40;               // tile size in world pixels
  const W = 64, H = 48;       // map size in tiles
  const G = 0, ROAD = 1, SAND = 2, WATER = 3, BUILD = 4, DOOR = 5, TREE = 6, FLOWER = 7, PATH = 8, FIELD = 9, CROSS = 10;
  const SOLID = new Set([WATER, BUILD, TREE]);
  const map = new Uint8Array(W * H);
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? WATER : map[y * W + x];
  const put = (x, y, v) => { if (x >= 0 && y >= 0 && x < W && y < H) map[y * W + x] = v; };

  const ROAD_ROWS = [8, 22, 36];   // each road is 2 tiles thick
  const ROAD_COLS = [10, 30, 50];

  const PLACES = [
    { id: "home", name: "Your Home", icon: "🏠", x: 2, y: 2, w: 6, h: 5, wall: "#ffd6e0", roof: "#e8590c",
      text: "This is your cosy home. Soon you can buy furniture, pick wallpaper and keep a pet here." },
    { id: "school", name: "School", icon: "🏫", x: 14, y: 1, w: 10, h: 6, wall: "#fff3bf", roof: "#c92a2a",
      text: "The school will run quick lessons that help you get better at your jobs." },
    { id: "bakery", name: "Bakery", icon: "🥐", x: 34, y: 2, w: 6, h: 5, wall: "#ffe8cc", roof: "#d9480f",
      text: "Mmm, fresh bread! Soon you can work here: follow recipes, count ingredients and share pizzas into fractions." },
    { id: "pets", name: "Pet Shop", icon: "🐶", x: 42, y: 2, w: 6, h: 5, wall: "#d3f9d8", roof: "#2b8a3e",
      text: "Puppies, kittens and bunnies are waiting for a home. Pets need food, water, exercise and love." },
    { id: "bank", name: "Bank", icon: "🏦", x: 54, y: 1, w: 8, h: 6, wall: "#e7f5ff", roof: "#1864ab",
      text: "Keep your coins safe here. Money you save in the bank grows a little bit every day. That is called interest." },
    { id: "fire", name: "Fire Station", icon: "🚒", x: 1, y: 12, w: 8, h: 6, wall: "#ffe3e3", roof: "#a61e4d",
      text: "Firefighters keep the town safe. Remember: if there is a fire, get out, stay out and call for help." },
    { id: "market", name: "Supermarket", icon: "🛒", x: 33, y: 12, w: 9, h: 6, wall: "#fff9db", roof: "#5c940d",
      text: "Soon you can work at the till and give customers the right change, or shop for food for your home." },
    { id: "vet", name: "Vet", icon: "🩺", x: 43, y: 12, w: 6, h: 6, wall: "#e6fcf5", roof: "#0ca678",
      text: "The vet helps sick animals get better. Soon you can help care for them." },
    { id: "hospital", name: "Hospital", icon: "🏥", x: 53, y: 11, w: 9, h: 7, wall: "#f8f9fa", roof: "#e03131",
      text: "Doctors and nurses help people feel better. Washing your hands keeps germs away!" },
    { id: "rosa", name: "Grandma Rosa's House", icon: "👵", x: 1, y: 26, w: 4, h: 4, wall: "#f3d9fa", roof: "#862e9c",
      text: "Grandma Rosa says hello! She sometimes needs help with little jobs around town." },
    { id: "kim", name: "Mr Kim's House", icon: "👨", x: 6, y: 26, w: 4, h: 4, wall: "#e5dbff", roof: "#5f3dc4",
      text: "Mr Kim loves gardening. Ask him about plants later!" },
    { id: "garage", name: "Bike & Car Shop", icon: "🚗", x: 14, y: 25, w: 8, h: 5, wall: "#dee2e6", roof: "#343a40",
      text: "Save up for a scooter, a bike and one day a little car to drive around town." },
    { id: "clothes", name: "Clothes Shop", icon: "👕", x: 23, y: 25, w: 6, h: 5, wall: "#ffdeeb", roof: "#c2255c",
      text: "Hats, shirts and shoes in every colour. Dress up your player!" },
    { id: "townhall", name: "Town Hall", icon: "🏛️", x: 34, y: 25, w: 8, h: 6, wall: "#f1f3f5", roof: "#5c7cfa",
      text: "The Mayor posts quests on the town board here. Finish them to earn Town Stars." },
    { id: "garden", name: "Garden Centre", icon: "🌻", x: 43, y: 25, w: 6, h: 5, wall: "#ebfbee", roof: "#37b24d",
      text: "Seeds, pots and watering cans. Plants need sun, water and good soil to grow." },
    { id: "barn", name: "Sunny Farm", icon: "🐄", x: 54, y: 25, w: 6, h: 4, wall: "#ffc9c9", roof: "#a61e1e",
      text: "Cows, hens and fresh vegetables. Soon you can help Farmer Joe pick crops." },
  ];
  PLACES.forEach(p => { p.dx = p.x + Math.floor(p.w / 2); p.dy = p.y + p.h - 1; });

  // Small seeded random so the town looks the same every visit.
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function buildMap() {
    map.fill(G);
    for (const r of ROAD_ROWS) for (let x = 0; x < W; x++) { put(x, r, ROAD); put(x, r + 1, ROAD); }
    for (const c of ROAD_COLS) for (let y = 0; y < 38; y++) { put(c, y, ROAD); put(c + 1, y, ROAD); }
    // Zebra crossings beside each crossroads.
    for (const r of ROAD_ROWS) for (const c of ROAD_COLS) {
      for (const cx of [c - 2, c + 3]) { put(cx, r, CROSS); put(cx, r + 1, CROSS); }
      if (r - 2 >= 0) { put(c, r - 2, CROSS); put(c + 1, r - 2, CROSS); }
      if (r + 3 < 38) { put(c, r + 3, CROSS); put(c + 1, r + 3, CROSS); }
    }
    // Beach and sea.
    for (let x = 0; x < W; x++) {
      for (let y = 40; y < 43; y++) put(x, y, SAND);
      for (let y = 43; y < H; y++) put(x, y, WATER);
    }
    // Park with a pond.
    for (let y = 10; y < 22; y++) for (let x = 12; x < 30; x++) {
      const dx = (x - 20.5) / 3.6, dy = (y - 15.5) / 2.4;
      if (dx * dx + dy * dy < 1) put(x, y, WATER);
      else if (x === 12 || x === 29 || y === 10 || y === 21) put(x, y, rnd() < 0.55 ? TREE : FLOWER);
      else if (rnd() < 0.12) put(x, y, FLOWER);
    }
    for (let x = 13; x < 29; x++) if (at(x, 19) !== WATER) put(x, 19, PATH);
    for (let y = 11; y < 22; y++) { put(15, y, PATH); put(26, y, PATH); }
    put(15, 21, PATH); put(26, 21, PATH); put(15, 10, PATH); put(26, 10, PATH);
    // Farm fields.
    for (let y = 31; y < 35; y++) for (let x = 53; x < 63; x++) if (x !== 57) put(x, y, FIELD);
    // Buildings, doors and a path from each door down to the road.
    for (const p of PLACES) {
      for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) put(x, y, BUILD);
      put(p.dx, p.dy, DOOR);
      for (let y = p.dy + 1; at(p.dx, y) !== ROAD && at(p.dx, y) !== CROSS && y < 40; y++) put(p.dx, y, PATH);
    }
    // Trees on empty grass, keeping space next to paths and roads.
    for (let y = 0; y < 40; y++) for (let x = 0; x < W; x++) {
      if (at(x, y) !== G) continue;
      let busy = false;
      for (let j = -1; j <= 1 && !busy; j++) for (let i = -1; i <= 1; i++) {
        const v = at(x + i, y + j);
        if (v === ROAD || v === CROSS || v === PATH || v === DOOR) { busy = true; break; }
      }
      if (!busy && rnd() < 0.16) put(x, y, rnd() < 0.8 ? TREE : FLOWER);
    }
    // Palm trees along the top of the beach.
    for (let x = 2; x < W; x += 6) put(x, 40, TREE);
  }

  // ---------- Drawing the map once to an offscreen canvas ----------
  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = W * T; mapCanvas.height = H * T;

  function drawTile(g, x, y, v) {
    const px = x * T, py = y * T;
    const grass = (x + y) % 2 ? "#7ec850" : "#79c24c";
    switch (v) {
      case ROAD: case CROSS: {
        g.fillStyle = "#555b66"; g.fillRect(px, py, T, T);
        if (v === CROSS) {
          g.fillStyle = "#f8f9fa";
          const horizRoad = ROAD_ROWS.some(r => y === r || y === r + 1);
          const vertRoad = ROAD_COLS.some(c => x === c || x === c + 1);
          const stripesVertical = horizRoad && !vertRoad ? true : !vertRoad;
          if (stripesVertical || (horizRoad && !ROAD_COLS.some(c => x === c || x === c + 1))) {
            for (let i = 0; i < 4; i++) g.fillRect(px + 4, py + i * 10 + 2, T - 8, 6);
          } else {
            for (let i = 0; i < 4; i++) g.fillRect(px + i * 10 + 2, py + 4, 6, T - 8);
          }
        }
        break;
      }
      case SAND: g.fillStyle = (x + y) % 2 ? "#ffe8a3" : "#ffe08a"; g.fillRect(px, py, T, T); break;
      case WATER: g.fillStyle = "#4dabf7"; g.fillRect(px, py, T, T);
        g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(px + ((x * 13 + y * 7) % 24), py + ((x * 5 + y * 11) % 30), 10, 3); break;
      case PATH: g.fillStyle = "#e9d8b4"; g.fillRect(px, py, T, T);
        g.fillStyle = "#d8c49b"; g.fillRect(px + 6, py + 8, 10, 8); g.fillRect(px + 22, py + 24, 12, 8); break;
      case FIELD: g.fillStyle = "#8d6e4f"; g.fillRect(px, py, T, T);
        g.fillStyle = "#5c940d";
        for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(px + 8 + i * 12, py + 20, 5, 0, Math.PI * 2); g.fill(); }
        break;
      case FLOWER: g.fillStyle = grass; g.fillRect(px, py, T, T);
        ["#ff6b6b", "#ffd43b", "#f783ac", "#ffffff"].forEach((c, i) => {
          g.fillStyle = c; g.beginPath(); g.arc(px + 8 + (i * 9 + x * 3) % 26, py + 8 + (i * 11 + y * 5) % 26, 3.5, 0, Math.PI * 2); g.fill();
        });
        break;
      case TREE: {
        g.fillStyle = v === TREE && at(x, y + 1) === SAND || y === 40 ? "#ffe8a3" : grass; g.fillRect(px, py, T, T);
        g.fillStyle = "#8b5a2b"; g.fillRect(px + 16, py + 22, 8, 14);
        const palm = y === 40;
        g.fillStyle = palm ? "#2f9e44" : ((x * 7 + y) % 3 ? "#2b8a3e" : "#37b24d");
        g.beginPath(); g.arc(px + 20, py + 17, palm ? 13 : 15, 0, Math.PI * 2); g.fill();
        g.fillStyle = "rgba(255,255,255,.15)"; g.beginPath(); g.arc(px + 15, py + 12, 5, 0, Math.PI * 2); g.fill();
        break;
      }
      default: g.fillStyle = grass; g.fillRect(px, py, T, T);
    }
  }

  function drawBuilding(g, p) {
    const px = p.x * T, py = p.y * T, pw = p.w * T, ph = p.h * T;
    g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(px + 6, py + 8, pw, ph);
    g.fillStyle = p.wall; g.fillRect(px, py + T, pw, ph - T);
    g.fillStyle = p.roof; g.fillRect(px - 4, py, pw + 8, T + 6);
    g.fillStyle = "rgba(0,0,0,.15)"; g.fillRect(px - 4, py + T, pw + 8, 6);
    // Windows.
    g.fillStyle = "#a5d8ff";
    for (let wx = p.x; wx < p.x + p.w; wx++) {
      if (wx === p.dx) continue;
      for (let wy = p.y + 1; wy < p.y + p.h; wy++) {
        if (wy === p.dy && Math.abs(wx - p.dx) < 1) continue;
        g.fillRect(wx * T + 10, wy * T + 10, T - 20, T - 18);
      }
    }
    // Door.
    g.fillStyle = "#8b5a2b"; g.fillRect(p.dx * T + 8, p.dy * T + 4, T - 16, T - 4);
    g.fillStyle = "#ffd43b"; g.beginPath(); g.arc(p.dx * T + T - 13, p.dy * T + 22, 2.5, 0, Math.PI * 2); g.fill();
    // Sign on the roof.
    g.font = "bold 15px 'Trebuchet MS', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    const label = `${p.icon} ${p.name}`;
    const tw = Math.min(g.measureText(label).width + 14, pw + 30);
    g.fillStyle = "rgba(255,255,255,.92)"; roundRect(g, px + pw / 2 - tw / 2, py + 8, tw, 24, 8); g.fill();
    g.fillStyle = "#1a1f36"; g.fillText(label, px + pw / 2, py + 21, pw + 20);
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  function renderMap() {
    const g = mapCanvas.getContext("2d");
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = at(x, y);
      drawTile(g, x, y, v === BUILD || v === DOOR ? G : v);
    }
    // Road centre lines.
    g.fillStyle = "#ffd43b";
    for (const r of ROAD_ROWS) for (let x = 0; x < W; x++)
      if (at(x, r) === ROAD && !ROAD_COLS.some(c => x === c || x === c + 1)) g.fillRect(x * T + 6, r * T + T - 2, 16, 4);
    for (const c of ROAD_COLS) for (let y = 0; y < 38; y++)
      if (at(c, y) === ROAD && !ROAD_ROWS.some(r => y === r || y === r + 1)) g.fillRect(c * T + T - 2, y * T + 6, 4, 16);
    // Park sign and benches.
    g.font = "bold 16px 'Trebuchet MS', sans-serif"; g.textAlign = "center";
    g.fillStyle = "rgba(255,255,255,.9)"; roundRect(g, 17 * T, 11 * T + 4, 8 * T, 26, 8); g.fill();
    g.fillStyle = "#2b8a3e"; g.fillText("🌳 Rainbow Park", 21 * T, 11 * T + 18);
    g.fillStyle = "rgba(255,255,255,.9)"; roundRect(g, 28 * T, 41 * T, 8 * T, 26, 8); g.fill();
    g.fillStyle = "#1864ab"; g.fillText("🏖️ Sunny Beach", 32 * T, 41 * T + 14);
    PLACES.forEach(p => drawBuilding(g, p));
  }

  // ---------- Player, townsfolk, save data ----------
  const nick = (window.BrainNick && window.BrainNick.get()) || "";
  const SAVE_KEY = `town:${(nick || "guest").toLowerCase()}`;
  const settings = window.BrainSettings ? window.BrainSettings.get() : { age: "11-14", level: 2 };
  const little = settings.age === "3-5";

  const fresh = { x: 4.5 * T, y: 8 * T - 12, coins: 0, stars: 0, minutes: 8 * 60, day: 1 };
  let save = { ...fresh };
  try { save = { ...fresh, ...JSON.parse(localStorage.getItem(SAVE_KEY) || "{}") }; } catch {}
  const player = { x: save.x, y: save.y, dir: 2, step: 0, moving: false, shirt: "#4dabf7", hair: "#5c3b1e", skin: "#f1c27d" };
  if (SOLID.has(at(Math.floor(player.x / T), Math.floor(player.y / T)))) { player.x = fresh.x; player.y = fresh.y; }

  function storeSave() {
    save.x = player.x; save.y = player.y;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {}
  }

  const NPCS = [
    { name: "Crossing Guard Sam", x: 28, y: 11, shirt: "#fab005", hair: "#212529", skin: "#8d5524",
      lines: ["Stop, look and listen before you cross the road!", "Use the zebra crossing. The stripes help drivers see you.", "Hold a grown-up's hand when you cross a busy road."] },
    { name: "Baker Lily", x: 36, y: 8 - 0.6, shirt: "#ffffff", hair: "#e8590c", skin: "#f1c27d",
      lines: ["I need helpers at the bakery soon. Are you good at counting?", "Half a pizza is the same as two quarters!"] },
    { name: "Farmer Joe", x: 57, y: 30, shirt: "#5c940d", hair: "#adb5bd", skin: "#e0ac69",
      lines: ["Plants need sun, water and soil to grow.", "Hens lay eggs, and cows give milk."] },
    { name: "Dr Mia", x: 57, y: 19, shirt: "#e7f5ff", hair: "#212529", skin: "#c68642",
      lines: ["Wash your hands with soap for 20 seconds.", "Sleep well, eat fruit and veg, and drink water!"] },
    { name: "Banker Raj", x: 58, y: 7.4, shirt: "#1864ab", hair: "#212529", skin: "#a0522d",
      lines: ["Saving a little every day adds up to a lot!", "A need is something you must have. A want is something nice to have."] },
    { name: "Coach Tom", x: 18, y: 20, shirt: "#e03131", hair: "#f59f00", skin: "#f1c27d",
      lines: ["Move your body for an hour every day!", "Try running around the park pond. How many laps can you do?"] },
    { name: "Mayor Nia", x: 38, y: 32.5, shirt: "#7048e8", hair: "#343a40", skin: "#8d5524",
      lines: ["Welcome to Sunny Town! Quests are coming to the Town Hall board soon.", "Put litter in the bin to keep our town clean."] },
    { name: "Puppy", dog: true, x: 22, y: 41, lines: ["Woof woof! This puppy wants a friend. Maybe the Pet Shop can help."] },
  ].map(n => ({ ...n, x: n.x * T, y: n.y * T, hx: n.x * T, hy: n.y * T, tx: n.x * T, ty: n.y * T, dir: 2, step: 0, wait: 1 + Math.random() * 3, li: 0 }));

  // ---------- Movement and collision ----------
  const R = 11; // body radius
  function blocked(x, y) {
    for (const [ox, oy] of [[-R, -4], [R, -4], [-R, R], [R, R]]) {
      if (SOLID.has(at(Math.floor((x + ox) / T), Math.floor((y + oy) / T)))) return true;
    }
    return false;
  }
  function moveBy(o, dx, dy) {
    let moved = false;
    if (dx && !blocked(o.x + dx, o.y)) { o.x += dx; moved = true; }
    if (dy && !blocked(o.x, o.y + dy)) { o.y += dy; moved = true; }
    if (Math.abs(dx) > Math.abs(dy)) o.dir = dx > 0 ? 1 : 3; else if (dy) o.dir = dy > 0 ? 2 : 0;
    return moved;
  }

  // ---------- Input ----------
  const keys = {};
  let stick = { x: 0, y: 0 };
  let target = null;        // tap-to-walk destination {x, y, then}
  const touchMode = matchMedia("(pointer: coarse)").matches;
  if (touchMode) document.body.classList.add("touch");

  addEventListener("keydown", e => {
    if (panelOpen()) {
      if (e.key === "Escape") closePlace();
      return;
    }
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "w", "a", "s", "d"].includes(k)) e.preventDefault();
    keys[k] = true;
    if ((k === "e" || k === " " || k === "enter") && !e.repeat) act();
    target = null;
  });
  addEventListener("keyup", e => { keys[e.key.toLowerCase()] = false; });
  addEventListener("blur", () => { for (const k in keys) keys[k] = false; });

  const stickEl = document.getElementById("stick"), knob = stickEl.querySelector(".knob");
  let stickId = null;
  function stickMove(e) {
    const r = stickEl.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const max = r.width / 2 - 10, len = Math.hypot(dx, dy);
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    stick = { x: dx / max, y: dy / max };
  }
  stickEl.addEventListener("pointerdown", e => { stickId = e.pointerId; stickEl.setPointerCapture(e.pointerId); target = null; stickMove(e); });
  stickEl.addEventListener("pointermove", e => { if (e.pointerId === stickId) stickMove(e); });
  const stickEnd = e => { if (e.pointerId !== stickId) return; stickId = null; stick = { x: 0, y: 0 }; knob.style.transform = ""; };
  stickEl.addEventListener("pointerup", stickEnd);
  stickEl.addEventListener("pointercancel", stickEnd);

  document.getElementById("act").addEventListener("click", () => act());

  const canvas = document.getElementById("world"), ctx = canvas.getContext("2d");
  let scale = 1, camX = 0, camY = 0, dpr = 1;
  canvas.addEventListener("pointerdown", e => {
    if (panelOpen()) return;
    const wx = e.clientX / scale + camX, wy = e.clientY / scale + camY;
    // Tapped a person or a building? Walk there and then use it.
    const npc = NPCS.find(n => Math.hypot(n.x - wx, n.y - wy) < T * 0.9);
    if (npc) { target = { x: npc.x, y: npc.y + T * 0.6, then: { npc } }; return; }
    const tx = Math.floor(wx / T), ty = Math.floor(wy / T);
    const place = PLACES.find(p => tx >= p.x && tx < p.x + p.w && ty >= p.y && ty < p.y + p.h);
    if (place) { target = { x: (place.dx + 0.5) * T, y: (place.dy + 1) * T + 14, then: { place } }; return; }
    target = { x: wx, y: wy };
  });

  // ---------- Interaction ----------
  function nearest() {
    const ptx = Math.floor(player.x / T), pty = Math.floor((player.y) / T);
    for (const p of PLACES) {
      if (Math.abs(ptx - p.dx) <= 1 && pty - p.dy >= 0 && pty - p.dy <= 1) return { place: p };
    }
    let best = null, bd = T * 1.6;
    for (const n of NPCS) { const d = Math.hypot(n.x - player.x, n.y - player.y); if (d < bd) { bd = d; best = n; } }
    return best ? { npc: best } : null;
  }

  function act(thing) {
    thing = thing || nearest();
    if (!thing) return;
    if (thing.place) openPlace(thing.place);
    else if (thing.npc) talk(thing.npc);
  }

  let bubble = null; // {npc, text, until}
  function talk(n) {
    const text = n.lines[n.li % n.lines.length];
    n.li++;
    bubble = { npc: n, text, until: performance.now() + 4500 };
    n.wait = 4; n.tx = n.x; n.ty = n.y;
    n.dir = Math.abs(player.x - n.x) > Math.abs(player.y - n.y) ? (player.x > n.x ? 1 : 3) : (player.y > n.y ? 2 : 0);
    window.BrainSound && window.BrainSound.play("tap");
    say(`${n.dog ? "" : n.name + " says: "}${text}`);
    if (!save.met) save.met = {};
    if (!save.met[n.name]) {
      save.met[n.name] = true; save.stars++; updateHud();
      showHint(`⭐ You made a new friend: ${n.name}! +1 Town Star`);
      window.BrainSound && window.BrainSound.play("correct");
      storeSave();
    }
  }

  function say(text) { if (window.BrainSpeak && window.BrainSpeak.enabled()) window.BrainSpeak.say(text); }

  const placeEl = document.getElementById("place");
  const panelOpen = () => !placeEl.classList.contains("hidden") || !welcomeEl.classList.contains("hidden");
  let currentPlace = null;
  function openPlace(p) {
    currentPlace = p; target = null;
    for (const k in keys) keys[k] = false;
    document.getElementById("place-title").textContent = `${p.icon} ${p.name}`;
    document.getElementById("place-text").textContent = p.text;
    const box = document.getElementById("place-actions");
    box.innerHTML = "";
    if (p.id === "home") {
      const b = document.createElement("button");
      b.className = "btn-town"; b.textContent = "😴 Sleep till morning";
      b.addEventListener("click", () => {
        save.day++; save.minutes = 7 * 60; storeSave(); updateHud();
        document.getElementById("place-text").textContent = `Good morning! It is day ${save.day}. Sleeping well helps your brain learn and your body grow.`;
        say(document.getElementById("place-text").textContent);
      });
      box.appendChild(b);
    } else {
      const s = document.createElement("p");
      s.innerHTML = "<b>🚧 Opening soon!</b> Jobs and shopping arrive in the next update.";
      box.appendChild(s);
    }
    if (!save.visited) save.visited = {};
    if (!save.visited[p.id]) {
      save.visited[p.id] = true; save.stars++; updateHud();
      showHint(`⭐ New place found: ${p.name}! +1 Town Star`);
      window.BrainSound && window.BrainSound.play("correct");
    }
    placeEl.classList.remove("hidden");
    window.BrainSound && window.BrainSound.play("tap");
    say(`${p.name}. ${p.text}`);
    document.getElementById("place-close").focus();
    storeSave();
  }
  function closePlace() {
    placeEl.classList.add("hidden");
    if (currentPlace) { player.x = (currentPlace.dx + 0.5) * T; player.y = (currentPlace.dy + 1) * T + 16; player.dir = 2; }
    currentPlace = null;
    window.BrainSpeak && window.BrainSpeak.stop();
    canvas.focus();
  }
  document.getElementById("place-close").addEventListener("click", closePlace);

  const hintEl = document.getElementById("hint");
  let hintTimer = null, hintSticky = "";
  function showHint(text, ms = 2800) {
    hintEl.textContent = text; hintEl.classList.add("show");
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { hintTimer = null; hintEl.classList.remove("show"); }, ms);
  }

  // ---------- HUD ----------
  const coinsEl = document.getElementById("coins"), starsEl = document.getElementById("stars"), clockEl = document.getElementById("clock");
  function clockText() {
    const m = Math.floor(save.minutes) % 1440, h = Math.floor(m / 60), mm = String(m % 60).padStart(2, "0");
    const icon = h >= 6 && h < 19 ? "☀️" : "🌙";
    return `${icon} ${h % 12 || 12}:${mm} ${h < 12 ? "am" : "pm"}`;
  }
  function updateHud() { coinsEl.textContent = save.coins; starsEl.textContent = save.stars; clockEl.textContent = clockText(); }

  // ---------- Minimap ----------
  const mini = document.getElementById("minimap"), mg = mini.getContext("2d");
  function drawMini() {
    mg.drawImage(mapCanvas, 0, 0, mini.width, mini.height);
    const sx = mini.width / (W * T), sy = mini.height / (H * T);
    mg.fillStyle = "#fff"; mg.strokeStyle = "#e03131"; mg.lineWidth = 2;
    mg.beginPath(); mg.arc(player.x * sx, player.y * sy, 4, 0, Math.PI * 2); mg.fill(); mg.stroke();
  }

  // ---------- People drawing ----------
  function drawPerson(o) {
    const x = o.x, y = o.y, bob = o.moving ? Math.sin(o.step) * 2 : 0;
    ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.beginPath(); ctx.ellipse(x, y + 12, 11, 5, 0, 0, Math.PI * 2); ctx.fill();
    if (o.dog) {
      ctx.fillStyle = "#c08552"; ctx.beginPath(); ctx.ellipse(x, y + 2 + bob, 13, 8, 0, 0, Math.PI * 2); ctx.fill();
      const hx = o.dir === 3 ? x - 11 : x + 11;
      ctx.beginPath(); ctx.arc(hx, y - 4 + bob, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#7f4f24"; ctx.beginPath(); ctx.ellipse(hx + (o.dir === 3 ? 4 : -4), y - 9 + bob, 3, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#000"; ctx.beginPath(); ctx.arc(hx + (o.dir === 3 ? -3 : 3), y - 5 + bob, 1.5, 0, Math.PI * 2); ctx.fill();
      return;
    }
    const leg = o.moving ? Math.sin(o.step) * 4 : 0;
    ctx.fillStyle = "#343a40";
    ctx.fillRect(x - 6, y + 2, 5, 10 + leg); ctx.fillRect(x + 1, y + 2, 5, 10 - leg);
    ctx.fillStyle = o.shirt; roundRect(ctx, x - 10, y - 12 + bob, 20, 18, 6); ctx.fill();
    ctx.fillStyle = o.skin; ctx.beginPath(); ctx.arc(x, y - 19 + bob, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = o.hair; ctx.beginPath();
    if (o.dir === 0) ctx.arc(x, y - 19 + bob, 9.5, 0, Math.PI * 2);
    else ctx.arc(x, y - 22 + bob, 9, Math.PI, Math.PI * 2);
    ctx.fill();
    if (o.dir !== 0) {
      ctx.fillStyle = "#212529";
      const ex = o.dir === 1 ? 3 : o.dir === 3 ? -3 : 0;
      ctx.beginPath(); ctx.arc(x - 3 + ex, y - 18 + bob, 1.6, 0, Math.PI * 2); ctx.arc(x + 3 + ex, y - 18 + bob, 1.6, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawBubble(n, text) {
    ctx.font = "bold 14px 'Trebuchet MS', sans-serif";
    const words = text.split(" "), lines = [];
    let line = "";
    for (const w of words) { const t = line ? line + " " + w : w; if (ctx.measureText(t).width > 200) { lines.push(line); line = w; } else line = t; }
    lines.push(line);
    const bw = Math.max(...lines.map(l => ctx.measureText(l).width)) + 20, bh = lines.length * 18 + 30;
    const bx = n.x - bw / 2, by = n.y - 40 - bh;
    ctx.fillStyle = "#fff"; roundRect(ctx, bx, by, bw, bh, 10); ctx.fill();
    ctx.beginPath(); ctx.moveTo(n.x - 6, by + bh); ctx.lineTo(n.x + 6, by + bh); ctx.lineTo(n.x, by + bh + 8); ctx.fill();
    ctx.fillStyle = "#1864ab"; ctx.textAlign = "center"; ctx.textBaseline = "top";
    ctx.fillText(n.dog ? "🐕" : n.name, n.x, by + 6);
    ctx.fillStyle = "#1a1f36";
    lines.forEach((l, i) => ctx.fillText(l, n.x, by + 24 + i * 18));
  }

  // ---------- Main loop ----------
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
    scale = Math.max(0.65, Math.min(1.3, Math.min(innerWidth, innerHeight) / (11 * T)));
  }
  addEventListener("resize", resize);

  let last = performance.now(), saveTimer = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!panelOpen()) update(dt);
    draw(now);
    requestAnimationFrame(frame);
  }

  function update(dt) {
    const speed = (little ? 150 : 170) * dt;
    let dx = (keys.arrowright || keys.d ? 1 : 0) - (keys.arrowleft || keys.a ? 1 : 0) + stick.x;
    let dy = (keys.arrowdown || keys.s ? 1 : 0) - (keys.arrowup || keys.w ? 1 : 0) + stick.y;
    if (!dx && !dy && target) {
      const tx = target.x - player.x, ty = target.y - player.y, d = Math.hypot(tx, ty);
      if (d < 6) { const then = target.then; target = null; if (then) act(then); }
      else { dx = tx / d; dy = ty / d; }
    }
    const len = Math.hypot(dx, dy);
    if (len > 0.1) {
      const k = Math.min(1, len) / len;
      const moved = moveBy(player, dx * k * speed, dy * k * speed);
      player.moving = moved; if (moved) player.step += dt * 14;
      if (!moved && target) target = null;
      // Walk into a door to go inside.
      const tx = Math.floor(player.x / T), ty = Math.floor((player.y - 6) / T);
      if (at(tx, ty) === DOOR && dy < 0) { const p = PLACES.find(q => q.dx === tx && q.dy === ty); if (p) openPlace(p); }
    } else player.moving = false;

    // Townsfolk wander gently near home.
    for (const n of NPCS) {
      if (bubble && bubble.npc === n) { n.moving = false; continue; }
      n.wait -= dt;
      const ddx = n.tx - n.x, ddy = n.ty - n.y, d = Math.hypot(ddx, ddy);
      if (d > 3 && n.wait <= 0) {
        const s = (n.dog ? 70 : 45) * dt;
        const moved = moveBy(n, ddx / d * s, ddy / d * s);
        n.moving = moved; n.step += dt * 10;
        if (!moved) { n.tx = n.x; n.ty = n.y; }
      } else {
        n.moving = false;
        if (n.wait <= 0) {
          n.tx = n.hx + (Math.random() - 0.5) * T * 5; n.ty = n.hy + (Math.random() - 0.5) * T * 3;
          n.wait = 1.5 + Math.random() * 3;
        }
      }
    }

    save.minutes += dt * 2; // one game minute every half second
    if (save.minutes >= 1440) { save.minutes -= 1440; save.day++; }

    const near = nearest();
    const actBtn = document.getElementById("act");
    actBtn.classList.toggle("ready", !!near);
    const press = touchMode ? "Tap ✋" : "Press E";
    const text = near ? (near.place ? `${press} to go into ${near.place.name}` : `${press} to talk to ${near.npc.dog ? "the puppy" : near.npc.name}`) : "";
    if (text !== hintSticky) {
      hintSticky = text;
      if (text && !hintTimer) { hintEl.textContent = text; hintEl.classList.add("show"); }
      else if (!text && !hintTimer) hintEl.classList.remove("show");
    }

    saveTimer += dt;
    if (saveTimer > 5) { saveTimer = 0; storeSave(); }
    updateHud();
  }

  function nightAlpha() {
    const h = (save.minutes % 1440) / 60;
    if (h >= 7 && h < 18) return 0;
    if (h >= 18 && h < 20) return (h - 18) / 2 * 0.45;
    if (h >= 5 && h < 7) return (7 - h) / 2 * 0.45;
    return 0.45;
  }

  function draw(now) {
    const vw = innerWidth / scale, vh = innerHeight / scale;
    camX = Math.max(0, Math.min(W * T - vw, player.x - vw / 2));
    camY = Math.max(0, Math.min(H * T - vh, player.y - vh / 2));
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, -camX * dpr * scale, -camY * dpr * scale);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#4dabf7"; ctx.fillRect(camX, camY, vw, vh);
    ctx.drawImage(mapCanvas, 0, 0);

    // Gentle waves on the sea.
    ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const y = 43 * T + 20 + i * 34, off = (now / 40 + i * 50) % 120;
      ctx.beginPath();
      for (let x = Math.floor(camX / 120) * 120 - 120; x < camX + vw + 120; x += 120) { ctx.moveTo(x + off, y); ctx.quadraticCurveTo(x + off + 15, y - 6, x + off + 30, y); }
      ctx.stroke();
    }

    // Draw people from top to bottom so nearer ones overlap.
    const people = [...NPCS, player].sort((a, b) => a.y - b.y);
    people.forEach(drawPerson);
    if (target) {
      ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(target.x, target.y, 8 + Math.sin(now / 150) * 2, 0, Math.PI * 2); ctx.stroke();
    }

    // Night time: darken and switch on street lamps.
    const a = nightAlpha();
    if (a > 0) {
      ctx.fillStyle = `rgba(20, 24, 70, ${a})`; ctx.fillRect(camX, camY, vw, vh);
      ctx.globalCompositeOperation = "lighter";
      for (const r of ROAD_ROWS) for (const c of ROAD_COLS) {
        for (const [lx, ly] of [[c - 1, r - 1], [c + 2, r + 2]]) {
          const gx = lx * T + T / 2, gy = ly * T + T / 2;
          const grd = ctx.createRadialGradient(gx, gy, 4, gx, gy, T * 2.2);
          grd.addColorStop(0, `rgba(255, 220, 120, ${a * 0.9})`); grd.addColorStop(1, "rgba(255,220,120,0)");
          ctx.fillStyle = grd; ctx.fillRect(gx - T * 2.2, gy - T * 2.2, T * 4.4, T * 4.4);
        }
      }
      ctx.globalCompositeOperation = "source-over";
    }

    if (bubble) {
      if (now > bubble.until) bubble = null; else drawBubble(bubble.npc, bubble.text);
    }
    drawMini();
  }

  // ---------- Start ----------
  const welcomeEl = document.getElementById("welcome");
  document.getElementById("welcome-who").textContent = nick
    ? `Hi ${nick}! ${save.stars ? `Welcome back. You have ${save.stars} Town Stars.` : "Explore the town, find every building and make friends."}`
    : "Explore the town, find every building and make friends. Tip: save a nickname on the home page to keep your progress.";
  document.getElementById("start").addEventListener("click", () => {
    welcomeEl.classList.add("hidden");
    window.BrainSound && window.BrainSound.begin();
    say("Welcome to Sunny Town! Walk around, go into buildings and say hello to people.");
    canvas.focus();
  });
  if (window.BrainPanel) window.BrainPanel.mount(document.getElementById("hud-tools"));
  addEventListener("pagehide", storeSave);
  canvas.tabIndex = 0;

  buildMap();
  renderMap();
  resize();
  updateHud();
  requestAnimationFrame(frame);
  window.SunnyTown = { player, save, PLACES, at, T }; // handy for testing
})();
