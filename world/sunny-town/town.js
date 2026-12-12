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
      if (y >= 10 && y <= 13 && x >= 16 && x <= 26) busy = true; // keep the park sign clear
      if (!busy && rnd() < 0.16) put(x, y, rnd() < 0.8 ? TREE : FLOWER);
    }
    // Palm trees along the top of the beach.
    for (let x = 2; x < W; x += 6) put(x, 40, TREE);
  }

  // ---------- Drawing the map once to an offscreen canvas ----------
  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = W * T; mapCanvas.height = H * T;
  const hash = (x, y, k = 0) => { let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  const isRoad = v => v === ROAD || v === CROSS;
  const SIDEWALK = "#cfd4da";

  function speckle(g, px, py, x, y, colors, n, size) {
    for (let i = 0; i < n; i++) {
      g.fillStyle = colors[i % colors.length];
      g.fillRect(px + hash(x, y, i) * (T - size), py + hash(x, y, i + 50) * (T - size), size, size);
    }
  }

  function drawGrass(g, px, py, x, y) {
    g.fillStyle = "#74c44a"; g.fillRect(px, py, T, T);
    speckle(g, px, py, x, y, ["#6ab83f", "#82d257", "#5fae37"], 14, 3);
    // Little grass blades.
    g.strokeStyle = "#4f9a2c"; g.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      const bx = px + 4 + hash(x, y, i + 9) * (T - 8), by = py + 8 + hash(x, y, i + 19) * (T - 12);
      g.beginPath(); g.moveTo(bx, by); g.lineTo(bx - 2, by - 5); g.moveTo(bx, by); g.lineTo(bx + 2, by - 6); g.stroke();
    }
  }

  function drawTile(g, x, y, v) {
    const px = x * T, py = y * T;
    switch (v) {
      case ROAD: case CROSS: {
        g.fillStyle = "#4a4f59"; g.fillRect(px, py, T, T);
        speckle(g, px, py, x, y, ["#545a65", "#40454e", "#5d636e"], 18, 2);
        if (v === CROSS) {
          g.fillStyle = "#f1f3f5";
          const onVertRoad = ROAD_COLS.some(c => x === c || x === c + 1);
          if (!onVertRoad) for (let i = 0; i < 4; i++) g.fillRect(px + 5, py + i * 10 + 2, T - 10, 6);
          else for (let i = 0; i < 4; i++) g.fillRect(px + i * 10 + 2, py + 5, 6, T - 10);
        }
        break;
      }
      case SAND:
        g.fillStyle = "#ffe29a"; g.fillRect(px, py, T, T);
        speckle(g, px, py, x, y, ["#f5d47f", "#fff0c2", "#e9c46a"], 16, 2);
        if (hash(x, y, 3) < 0.08) { g.fillStyle = "#fff"; g.beginPath(); g.arc(px + 20, py + 20, 4, Math.PI, 0); g.fill(); } // shell
        break;
      case WATER: {
        const deep = y > 44 ? 1 : 0;
        const grd = g.createLinearGradient(0, py, 0, py + T);
        grd.addColorStop(0, deep ? "#1c7ed6" : "#3b9cf0"); grd.addColorStop(1, deep ? "#1971c2" : "#2f8fe6");
        g.fillStyle = grd; g.fillRect(px, py, T, T);
        // Foam where the sea meets the sand, and edges of the pond.
        if (at(x, y - 1) === SAND) { g.fillStyle = "rgba(255,255,255,.7)"; g.fillRect(px, py, T, 4); g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(px, py + 4, T, 4); }
        if (y < 40) for (const [dx, dy, rx, ry, rw, rh] of [[0, -1, 0, 0, T, 4], [0, 1, 0, T - 4, T, 4], [-1, 0, 0, 0, 4, T], [1, 0, T - 4, 0, 4, T]]) {
          if (at(x + dx, y + dy) !== WATER) { g.fillStyle = "#c9b38a"; g.fillRect(px + rx, py + ry, rw, rh); }
        }
        break;
      }
      case PATH:
        g.fillStyle = "#e3d2ad"; g.fillRect(px, py, T, T);
        for (let i = 0; i < 4; i++) {
          g.fillStyle = i % 2 ? "#d6c299" : "#efe2c4";
          const sx = px + (i % 2) * 20 + 2, sy = py + Math.floor(i / 2) * 20 + 2;
          roundRect(g, sx, sy, 16, 16, 4); g.fill();
        }
        break;
      case FIELD:
        g.fillStyle = "#7a5638"; g.fillRect(px, py, T, T);
        g.fillStyle = "#6a4a2f"; for (let i = 0; i < 3; i++) g.fillRect(px, py + 6 + i * 13, T, 3);
        for (let i = 0; i < 3; i++) {
          const cx = px + 8 + i * 12, cy = py + 18;
          g.fillStyle = "#2f9e44"; g.beginPath(); g.ellipse(cx - 3, cy, 3, 6, -0.5, 0, Math.PI * 2); g.ellipse(cx + 3, cy, 3, 6, 0.5, 0, Math.PI * 2); g.fill();
          if ((x + y) % 3 === 0) { g.fillStyle = "#f76707"; g.beginPath(); g.arc(cx, cy + 6, 3, 0, Math.PI * 2); g.fill(); }
        }
        break;
      case FLOWER:
        drawGrass(g, px, py, x, y);
        for (let i = 0; i < 4; i++) {
          const fx = px + 6 + hash(x, y, i + 30) * 28, fy = py + 6 + hash(x, y, i + 40) * 28;
          const c = ["#ff6b6b", "#ffd43b", "#f783ac", "#ffffff", "#b197fc"][Math.floor(hash(x, y, i + 60) * 5)];
          g.fillStyle = c;
          for (let k = 0; k < 5; k++) { const a = k * 1.2566; g.beginPath(); g.arc(fx + Math.cos(a) * 3, fy + Math.sin(a) * 3, 2.4, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = "#f59f00"; g.beginPath(); g.arc(fx, fy, 1.8, 0, Math.PI * 2); g.fill();
        }
        break;
      case TREE: // the tree itself is drawn live, so people can walk behind it
        if (y === 40) { g.fillStyle = "#ffe29a"; g.fillRect(px, py, T, T); } else drawGrass(g, px, py, x, y);
        g.fillStyle = "rgba(0,0,0,.2)"; g.beginPath(); g.ellipse(px + 24, py + 34, 16, 7, 0, 0, Math.PI * 2); g.fill();
        break;
      default: drawGrass(g, px, py, x, y);
    }
    // Pavement and kerb beside roads.
    if (!isRoad(v) && v !== WATER) {
      g.fillStyle = SIDEWALK;
      if (isRoad(at(x, y + 1))) g.fillRect(px, py + T - 7, T, 7);
      if (isRoad(at(x, y - 1))) g.fillRect(px, py, T, 7);
      if (isRoad(at(x + 1, y))) g.fillRect(px + T - 7, py, 7, T);
      if (isRoad(at(x - 1, y))) g.fillRect(px, py, 7, T);
    }
  }

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v + amt * 255))));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }

  const SHOPS = new Set(["bakery", "pets", "market", "clothes", "garden", "garage"]);
  function drawBuilding(g, p) {
    const px = p.x * T, py = p.y * T, pw = p.w * T, ph = p.h * T;
    // Soft shadow to the bottom right.
    g.fillStyle = "rgba(0,0,0,.22)"; roundRect(g, px + 8, py + 14, pw + 4, ph - 4, 8); g.fill();
    // Walls with a light-to-dark gradient and bricks.
    const wg = g.createLinearGradient(px, 0, px + pw, 0);
    wg.addColorStop(0, shade(p.wall, 0.04)); wg.addColorStop(1, shade(p.wall, -0.08));
    g.fillStyle = wg; g.fillRect(px, py + T, pw, ph - T);
    g.strokeStyle = shade(p.wall, -0.1); g.lineWidth = 1;
    for (let by = py + T + 8; by < py + ph; by += 10) {
      g.beginPath(); g.moveTo(px, by); g.lineTo(px + pw, by); g.stroke();
    }
    g.fillStyle = shade(p.wall, -0.2); g.fillRect(px, py + ph - 5, pw, 5); // base
    // Roof: pitched look with tiles and a ridge.
    const roofH = T + 10;
    const rg = g.createLinearGradient(0, py - 4, 0, py + roofH);
    rg.addColorStop(0, shade(p.roof, 0.12)); rg.addColorStop(0.5, p.roof); rg.addColorStop(1, shade(p.roof, -0.15));
    g.fillStyle = rg; roundRect(g, px - 6, py - 4, pw + 12, roofH, 6); g.fill();
    g.strokeStyle = shade(p.roof, -0.22); g.lineWidth = 1.5;
    for (let ry = py + 6; ry < py + roofH - 6; ry += 8) {
      g.beginPath(); g.moveTo(px - 6, ry); g.lineTo(px + pw + 6, ry); g.stroke();
      for (let rx = px - 6 + ((ry / 8) % 2) * 9; rx < px + pw + 6; rx += 18) { g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx, ry + 8); g.stroke(); }
    }
    g.fillStyle = shade(p.roof, 0.22); g.fillRect(px - 6, py - 4, pw + 12, 4);
    g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(px - 6, py + roofH - 6, pw + 12, 5);
    // Chimney for homes.
    if (p.chimney) {
      g.fillStyle = "#868e96"; g.fillRect(p.chimney.x - 7, p.chimney.y - 2, 14, 18);
      g.fillStyle = "#495057"; g.fillRect(p.chimney.x - 9, p.chimney.y - 4, 18, 5);
    }
    // Windows with frames, sills and a shine.
    for (let wx = p.x; wx < p.x + p.w; wx++) {
      for (let wy = p.y + 1; wy < p.y + p.h; wy++) {
        if (wy === p.dy && Math.abs(wx - p.dx) < 1) continue;
        if (wy === p.dy && SHOPS.has(p.id)) continue; // shop front instead
        const x0 = wx * T + 9, y0 = wy * T + 9, ww = T - 18, wh = T - 18;
        g.fillStyle = "#fff"; g.fillRect(x0 - 3, y0 - 3, ww + 6, wh + 6);
        const glass = g.createLinearGradient(x0, y0, x0 + ww, y0 + wh);
        glass.addColorStop(0, "#d0ebff"); glass.addColorStop(1, "#74c0fc");
        g.fillStyle = glass; g.fillRect(x0, y0, ww, wh);
        g.fillStyle = "#fff"; g.fillRect(x0 + ww / 2 - 1, y0, 2, wh); g.fillRect(x0, y0 + wh / 2 - 1, ww, 2);
        g.fillStyle = "rgba(255,255,255,.6)"; g.beginPath(); g.moveTo(x0 + 2, y0 + 8); g.lineTo(x0 + 8, y0 + 2); g.lineTo(x0 + 11, y0 + 2); g.lineTo(x0 + 2, y0 + 11); g.fill();
        g.fillStyle = shade(p.wall, -0.25); g.fillRect(x0 - 4, y0 + wh + 3, ww + 8, 3);
        p.lights.push([x0, y0, ww, wh]);
      }
    }
    // Shop front: big window and a striped awning.
    if (SHOPS.has(p.id)) {
      const y0 = p.dy * T;
      g.fillStyle = "#a5d8ff"; g.fillRect(px + 6, y0 + 12, p.dx * T - px - 10, T - 14); g.fillRect((p.dx + 1) * T + 4, y0 + 12, px + pw - (p.dx + 1) * T - 10, T - 14);
      p.lights.push([px + 6, y0 + 12, p.dx * T - px - 10, T - 14], [(p.dx + 1) * T + 4, y0 + 12, px + pw - (p.dx + 1) * T - 10, T - 14]);
      for (let ax = px; ax < px + pw; ax += 12) {
        g.fillStyle = (ax - px) / 12 % 2 ? "#fff" : p.roof;
        g.beginPath(); g.moveTo(ax, y0); g.lineTo(ax + 12, y0); g.lineTo(ax + 12, y0 + 10); g.arc(ax + 6, y0 + 10, 6, 0, Math.PI); g.fill();
      }
    }
    // Door with steps.
    const dx0 = p.dx * T + 8, dy0 = p.dy * T + 4;
    g.fillStyle = shade(p.roof, -0.1); g.fillRect(dx0 - 3, dy0 - 3, T - 10, T - 1);
    const dg = g.createLinearGradient(dx0, 0, dx0 + T - 16, 0); dg.addColorStop(0, "#a0673a"); dg.addColorStop(1, "#7a4a22");
    g.fillStyle = dg; g.fillRect(dx0, dy0, T - 16, T - 4);
    g.strokeStyle = "#5c3510"; g.strokeRect(dx0 + 4, dy0 + 4, T - 24, 12); g.strokeRect(dx0 + 4, dy0 + 20, T - 24, 12);
    g.fillStyle = "#ffd43b"; g.beginPath(); g.arc(dx0 + T - 21, dy0 + 20, 2.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#adb5bd"; g.fillRect(p.dx * T + 4, p.dy * T + T - 3, T - 8, 3);
    // Sign on the roof.
    g.font = "bold 15px 'Trebuchet MS', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    const label = `${p.icon} ${p.name}`;
    const tw = Math.min(g.measureText(label).width + 16, pw + 30);
    g.fillStyle = "rgba(0,0,0,.25)"; roundRect(g, px + pw / 2 - tw / 2 + 2, py + 10, tw, 25, 9); g.fill();
    g.fillStyle = "#fff"; roundRect(g, px + pw / 2 - tw / 2, py + 8, tw, 25, 9); g.fill();
    g.fillStyle = "#1a1f36"; g.fillText(label, px + pw / 2, py + 21, pw + 20);
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  // Tree sprites are drawn once, then stamped live so people can walk behind them.
  function makeTree(kind) {
    const c = document.createElement("canvas"); c.width = 64; c.height = 76;
    const g = c.getContext("2d");
    if (kind === "palm") {
      g.strokeStyle = "#a47148"; g.lineWidth = 6; g.lineCap = "round";
      g.beginPath(); g.moveTo(32, 72); g.quadraticCurveTo(26, 50, 34, 26); g.stroke();
      g.strokeStyle = "#8a5a33"; g.lineWidth = 1.5;
      for (let y = 66; y > 30; y -= 6) { g.beginPath(); g.moveTo(27, y); g.lineTo(35, y - 1); g.stroke(); }
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i - 2.5) * 0.55;
        g.fillStyle = i % 2 ? "#2f9e44" : "#40c057";
        g.save(); g.translate(34, 26); g.rotate(a); g.beginPath(); g.ellipse(14, 0, 16, 5, 0.2, 0, Math.PI * 2); g.fill(); g.restore();
      }
      g.fillStyle = "#8d5524"; g.beginPath(); g.arc(31, 29, 3, 0, Math.PI * 2); g.arc(37, 30, 3, 0, Math.PI * 2); g.fill();
      return c;
    }
    const tones = { oak: ["#2b8a3e", "#37b24d", "#51cf66"], pine: ["#1e6f3a", "#2b8a3e", "#40a35c"], blossom: ["#e64980", "#f783ac", "#fcc2d7"] }[kind];
    g.fillStyle = "#7a4a22"; g.fillRect(28, 46, 9, 26);
    g.fillStyle = "#5c3510"; g.fillRect(28, 46, 3, 26);
    if (kind === "pine") {
      [[32, 6, 22], [32, 22, 26], [32, 36, 28]].forEach(([cx, cy, w], i) => {
        g.fillStyle = tones[i === 0 ? 2 : i === 1 ? 1 : 0];
        g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + w / 2 + 6, cy + 22); g.lineTo(cx - w / 2 - 6, cy + 22); g.closePath(); g.fill();
      });
      return c;
    }
    const blob = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
    blob(32, 34, 20, tones[0]); blob(20, 30, 13, tones[0]); blob(44, 30, 13, tones[0]);
    blob(30, 26, 16, tones[1]); blob(42, 24, 10, tones[1]); blob(22, 22, 10, tones[1]);
    blob(26, 18, 7, tones[2]); blob(36, 16, 5, tones[2]);
    if (kind === "oak") { g.fillStyle = "#e03131"; [[22, 34], [40, 32], [32, 22]].forEach(([x, y]) => blob(x, y, 2.6, "#e03131")); }
    return c;
  }
  const TREES = { oak: makeTree("oak"), pine: makeTree("pine"), blossom: makeTree("blossom"), palm: makeTree("palm") };
  const treeList = [];

  function renderMap() {
    const g = mapCanvas.getContext("2d");
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = at(x, y);
      drawTile(g, x, y, v === BUILD || v === DOOR ? G : v);
      if (v === TREE) {
        const r = hash(x, y, 77);
        const kind = y === 40 ? "palm" : (x >= 12 && x < 30 && y >= 10 && y < 22 && r < 0.4) ? "blossom" : r < 0.3 ? "pine" : "oak";
        treeList.push({ x: x * T + T / 2, y: y * T + T - 4, kind, sway: hash(x, y, 5) * 6 });
      }
    }
    // A smooth round pond over the park's water tiles, with lily pads.
    for (let y = 11; y < 21; y++) for (let x = 13; x < 29; x++) if (at(x, y) === WATER) drawGrass(g, x * T, y * T, x, y);
    let minX = 99, maxX = 0, minY = 99, maxY = 0;
    for (let y = 11; y < 21; y++) for (let x = 13; x < 29; x++) if (at(x, y) === WATER) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    const pcx = (minX + maxX + 1) / 2 * T, pcy = (minY + maxY + 1) / 2 * T, prx = (maxX - minX + 1) / 2 * T, pry = (maxY - minY + 1) / 2 * T;
    g.fillStyle = "#c9b38a"; g.beginPath(); g.ellipse(pcx, pcy, prx + 4, pry + 4, 0, 0, Math.PI * 2); g.fill();
    const pg = g.createRadialGradient(pcx, pcy - 10, 10, pcx, pcy, prx);
    pg.addColorStop(0, "#74c0fc"); pg.addColorStop(1, "#1c7ed6");
    g.fillStyle = pg; g.beginPath(); g.ellipse(pcx, pcy, prx - 2, pry - 2, 0, 0, Math.PI * 2); g.fill();
    for (const [lx, ly] of [[-90, -20], [60, 25], [100, -30], [-40, 40]]) {
      g.fillStyle = "#40c057"; g.beginPath(); g.arc(pcx + lx, pcy + ly, 9, 0.4, Math.PI * 2); g.lineTo(pcx + lx, pcy + ly); g.fill();
    }
    g.fillStyle = "#f783ac"; g.beginPath(); g.arc(pcx + 60, pcy + 25, 3.5, 0, Math.PI * 2); g.fill();
    pond = { x: pcx, y: pcy, rx: prx, ry: pry };

    // Road centre lines.
    g.fillStyle = "#ffd43b";
    for (const r of ROAD_ROWS) for (let x = 0; x < W; x++)
      if (at(x, r) === ROAD && !ROAD_COLS.some(c => x === c || x === c + 1)) g.fillRect(x * T + 6, r * T + T - 2, 18, 4);
    for (const c of ROAD_COLS) for (let y = 0; y < 38; y++)
      if (at(c, y) === ROAD && !ROAD_ROWS.some(r => y === r || y === r + 1)) g.fillRect(c * T + T - 2, y * T + 6, 4, 18);
    // Park and beach signs, benches, a fountain.
    g.font = "bold 16px 'Trebuchet MS', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    const sign = (x, y, w, text, col) => {
      g.fillStyle = "rgba(0,0,0,.25)"; roundRect(g, x + 2, y + 2, w, 26, 9); g.fill();
      g.fillStyle = "#fff"; roundRect(g, x, y, w, 26, 9); g.fill(); g.fillStyle = col; g.fillText(text, x + w / 2, y + 14);
    };
    sign(17 * T, 11 * T + 4, 8 * T, "🌸 Rainbow Park", "#2b8a3e");
    sign(28 * T, 41 * T, 8 * T, "🏖️ Sunny Beach", "#1864ab");
    for (const [bx, by] of [[17, 20], [23, 20], [13.5, 15], [27.5, 15]]) {
      g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(bx * T + 4, by * T + 22, 34, 6);
      g.fillStyle = "#a0673a"; for (let i = 0; i < 3; i++) g.fillRect(bx * T, by * T + 6 + i * 6, 34, 4);
      g.fillStyle = "#495057"; g.fillRect(bx * T + 2, by * T + 22, 3, 6); g.fillRect(bx * T + 29, by * T + 22, 3, 6);
    }
    // Beach towels and umbrellas.
    for (const [ux, uy, c] of [[8, 41, "#ff6b6b"], [20, 41.5, "#4dabf7"], [44, 41, "#fcc419"], [56, 41.4, "#9775fa"]]) {
      const bx = ux * T + 40, by = uy * T + 22;
      g.fillStyle = c; roundRect(g, bx - 30, by - 4, 26, 40, 4); g.fill();
      g.fillStyle = "rgba(255,255,255,.7)"; g.fillRect(bx - 30, by + 6, 26, 4); g.fillRect(bx - 30, by + 22, 26, 4);
      g.fillStyle = "rgba(0,0,0,.18)"; g.beginPath(); g.ellipse(bx + 8, by + 12, 26, 12, 0, 0, Math.PI * 2); g.fill();
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? "#fff" : c;
        g.beginPath(); g.moveTo(bx, by); g.arc(bx, by, 24, i * Math.PI / 4, (i + 1) * Math.PI / 4); g.closePath(); g.fill();
      }
      g.fillStyle = "#495057"; g.beginPath(); g.arc(bx, by, 3, 0, Math.PI * 2); g.fill();
    }
    PLACES.forEach(p => {
      p.lights = [];
      if (["home", "rosa", "kim"].includes(p.id)) p.chimney = { x: (p.x + p.w - 1) * T + 4, y: p.y * T };
      drawBuilding(g, p);
    });
    // Street lamps at each crossroads.
    lamps.length = 0;
    for (const r of ROAD_ROWS) for (const c of ROAD_COLS) for (const [lx, ly] of [[c - 1, r - 1], [c + 2, r + 2]]) {
      if (SOLID.has(at(lx, ly))) continue;
      const gx = lx * T + (lx < c ? T - 8 : 8), gy = ly * T + (ly < r ? T - 8 : 8);
      lamps.push([gx, gy - 26]);
      g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.ellipse(gx + 3, gy + 2, 6, 3, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#343a40"; g.fillRect(gx - 2, gy - 26, 4, 28);
      g.fillStyle = "#495057"; g.beginPath(); g.arc(gx, gy - 28, 6, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#fff3bf"; g.beginPath(); g.arc(gx, gy - 28, 3.5, 0, Math.PI * 2); g.fill();
    }
  }
  const lamps = [];
  let pond = null;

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
    { name: "Crossing Guard Sam", x: 28, y: 11, shirt: "#fab005", hair: "#212529", skin: "#8d5524", hat: "#fab005", pitch: 0.8,
      lines: ["Stop, look and listen before you cross the road!", "Use the zebra crossing. The stripes help drivers see you.", "Hold a grown-up's hand when you cross a busy road."] },
    { name: "Baker Lily", x: 36, y: 8 - 0.6, shirt: "#ffffff", hair: "#e8590c", skin: "#f1c27d", hat: "#ffffff", pants: "#495057", pitch: 1.3,
      lines: ["I need helpers at the bakery soon. Are you good at counting?", "Half a pizza is the same as two quarters!"] },
    { name: "Farmer Joe", x: 57, y: 30, shirt: "#5c940d", hair: "#adb5bd", skin: "#e0ac69", hat: "#e9c46a", pants: "#1864ab", pitch: 0.7,
      lines: ["Plants need sun, water and soil to grow.", "Hens lay eggs, and cows give milk."] },
    { name: "Dr Mia", x: 57, y: 19, shirt: "#e7f5ff", hair: "#212529", skin: "#c68642", pants: "#0b7285", pitch: 1.25,
      lines: ["Wash your hands with soap for 20 seconds.", "Sleep well, eat fruit and veg, and drink water!"] },
    { name: "Banker Raj", x: 58, y: 7.4, shirt: "#1864ab", hair: "#212529", skin: "#a0522d", pants: "#212529", pitch: 0.9,
      lines: ["Saving a little every day adds up to a lot!", "A need is something you must have. A want is something nice to have."] },
    { name: "Coach Tom", x: 18, y: 20, shirt: "#e03131", hair: "#f59f00", skin: "#f1c27d", pants: "#f1f3f5", pitch: 1.05,
      lines: ["Move your body for an hour every day!", "Try running around the park pond. How many laps can you do?"] },
    { name: "Mayor Nia", x: 38, y: 32.5, shirt: "#7048e8", hair: "#343a40", skin: "#8d5524", pants: "#343a40", pitch: 1.15,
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
    if (n.dog) TownAudio.play("bark"); else TownAudio.talk(n.pitch || 1, Math.min(10, text.split(" ").length));
    say(`${n.dog ? "" : n.name + " says: "}${text}`);
    if (!save.met) save.met = {};
    if (!save.met[n.name]) {
      save.met[n.name] = true; save.stars++; updateHud();
      showHint(`⭐ You made a new friend: ${n.name}! +1 Town Star`);
      starBurst(n.x, n.y - 30);
      storeSave();
    }
  }

  function starBurst(x, y) {
    TownAudio.play("star");
    puff(x, y, "spark", 24);
    window.BrainConfetti && settings.age === "3-5" && window.BrainConfetti.small();
  }

  function say(text) { if (window.BrainSpeak && window.BrainSpeak.enabled()) window.BrainSpeak.say(text); }

  const placeEl = document.getElementById("place");
  const panelOpen = () => !placeEl.classList.contains("hidden") || !welcomeEl.classList.contains("hidden");
  let currentPlace = null;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const hourNow = () => Math.floor((save.minutes % 1440) / 60);
  const isOpen = () => hourNow() >= 7 && hourNow() < 20;
  const pay = () => 2 + (settings.level || 2);

  function openPlace(p) {
    currentPlace = p; target = null;
    for (const k in keys) keys[k] = false;
    if (!save.visited) save.visited = {};
    if (!save.visited[p.id]) {
      save.visited[p.id] = true; save.stars++; updateHud();
      showHint(`⭐ New place found: ${p.name}! +1 Town Star`);
      starBurst((p.dx + 0.5) * T, p.dy * T);
    }
    placeEl.classList.remove("hidden");
    TownAudio.play("door");
    showPlaceMenu(p, true);
    storeSave();
  }

  function showPlaceMenu(p, speak) {
    document.getElementById("place-title").textContent = `${p.icon} ${p.name}`;
    const textEl = document.getElementById("place-text");
    textEl.textContent = p.text;
    const box = document.getElementById("place-actions");
    box.innerHTML = "";
    document.getElementById("place-close").classList.remove("hidden");
    const job = window.TownJobs.JOBS[p.id], shop = window.TownJobs.SHOPS[p.id];
    let spoken = `${p.name}. ${p.text}`;

    if (p.id === "home") {
      const b = el("button", "btn-town", "😴 Sleep till morning");
      b.addEventListener("click", () => {
        save.day++; save.minutes = 7 * 60; storeSave(); updateHud(); TownAudio.play("sleep");
        textEl.textContent = `Good morning! It is day ${save.day}. Sleeping well helps your brain learn and your body grow.`;
        say(textEl.textContent);
      });
      box.appendChild(b);
    } else if ((job || shop) && !isOpen()) {
      const s = el("p", "closed-note");
      s.innerHTML = `<b>🌙 Closed for the night.</b> Shops and jobs open from 7 am to 8 pm. Go home and sleep, then come back in the morning!`;
      box.appendChild(s);
      spoken = `${p.name} is closed for the night. Come back in the morning.`;
    } else {
      if (job) {
        const b = el("button", "btn-town job-btn");
        b.innerHTML = `${job.icon} Work as ${job.title}<small>Earn up to ${pay() * window.TownJobs.ROUNDS + 5} coins · ${job.teach}</small>`;
        b.addEventListener("click", () => startJob(p, job));
        box.appendChild(b);
      }
      if (shop) box.appendChild(shopList(p, shop));
      if (!job && !shop) box.appendChild(el("p", "", "🚧 More to do here is coming soon!"));
    }
    if (speak) say(spoken);
    (box.querySelector("button:not([disabled])") || document.getElementById("place-close")).focus();
  }

  // ---------- Shops ----------
  function shopList(p, items) {
    const wrap = el("div", "shop");
    wrap.appendChild(el("p", "wallet", `You have 🪙 ${save.coins} coins`));
    if (!save.owned) save.owned = {};
    for (const it of items) {
      const row = el("div", "shop-item");
      const owned = save.owned[it.id];
      const using = (it.kind === "shirt" && save.shirt === it.value) || (it.kind === "hat" && save.hat === it.value) || (it.kind === "ride" && save.ride === it.id);
      row.appendChild(el("span", "shop-icon", it.icon));
      const info = el("span", "shop-info");
      info.appendChild(el("b", "", it.name));
      if (it.note) info.appendChild(el("small", "", it.note));
      row.appendChild(info);
      let b;
      if (it.soon) { b = el("button", "buy", "Soon"); b.disabled = true; }
      else if (owned && it.kind !== "treat") {
        b = el("button", "buy owned", using ? "✓ Using" : "Use");
        b.disabled = using;
        b.addEventListener("click", () => { equip(it); showPlaceMenu(p); });
      } else {
        b = el("button", "buy", `🪙 ${it.price}`);
        if (save.coins < it.price) { b.disabled = true; b.title = `You need ${it.price - save.coins} more coins`; }
        b.addEventListener("click", () => buy(p, it));
      }
      row.appendChild(b);
      wrap.appendChild(row);
    }
    const cheapest = Math.min(...items.filter(i => !i.soon && !(save.owned[i.id] && i.kind !== "treat")).map(i => i.price));
    if (isFinite(cheapest) && save.coins < cheapest) wrap.appendChild(el("p", "tip", `💡 You need ${cheapest - save.coins} more coins. Do a job to earn some!`));
    return wrap;
  }

  function buy(p, it) {
    if (save.coins < it.price) return;
    save.coins -= it.price;
    TownAudio.play("coin");
    let msg;
    if (it.kind === "treat") {
      msg = `Yum! You bought a ${it.name.toLowerCase()} for ${it.price} coins. You have ${save.coins} left.`;
      puff(player.x, player.y - 30, "spark", 10);
    } else {
      save.owned[it.id] = true; equip(it);
      msg = `You bought the ${it.name.toLowerCase()} for ${it.price} coins. You have ${save.coins} coins left.`;
      if (settings.ageIndex >= 2) msg += saveTip();
      starBurst(player.x, player.y - 30);
    }
    updateHud(); storeSave();
    showPlaceMenu(p);
    document.getElementById("place-text").textContent = msg;
    say(msg);
  }
  function saveTip() { return pick([" Tip: saving some coins each day helps you buy bigger things later.", " Is it a need or a want? A want is fine, as long as you plan for it!", ""]); }
  const pick = a => a[Math.floor(Math.random() * a.length)];

  function equip(it) {
    if (it.kind === "shirt") save.shirt = it.value;
    if (it.kind === "hat") save.hat = it.value;
    if (it.kind === "ride") save.ride = it.id;
    applyLook(); storeSave();
  }
  function applyLook() {
    player.shirt = save.shirt || "#4dabf7";
    player.hat = save.hat || null;
    const ride = save.ride && window.TownJobs.SHOPS.garage.find(r => r.id === save.ride);
    player.ride = ride ? ride.id : null;
    player.speedBoost = ride ? ride.value : 1;
  }

  // ---------- Jobs ----------
  let shift = null;
  function startJob(p, job) {
    shift = { p, job, round: 0, right: 0, earned: 0 };
    window.BrainSound && window.BrainSound.play("start");
    nextQuestion();
  }
  function nextQuestion() {
    const { p, job } = shift;
    const box = document.getElementById("place-actions");
    const textEl = document.getElementById("place-text");
    document.getElementById("place-close").classList.add("hidden");
    if (shift.round >= window.TownJobs.ROUNDS) return endJob();
    const q = job.q(settings.skill || 0);
    shift.round++;
    document.getElementById("place-title").textContent = `${job.icon} ${job.title}`;
    textEl.textContent = `Job ${shift.round} of ${window.TownJobs.ROUNDS} · earned 🪙 ${shift.earned}`;
    box.innerHTML = "";
    if (q.show) box.appendChild(el("div", "job-show", q.show));
    box.appendChild(el("p", "job-q", q.prompt));
    const grid = el("div", "job-choices");
    const fb = el("p", "job-fb");
    q.choices.forEach(c => {
      const b = el("button", "choice", c.label);
      b.addEventListener("click", () => {
        grid.querySelectorAll("button").forEach(x => { x.disabled = true; if (x.textContent === q.answerText) x.classList.add("right"); });
        if (c.ok) {
          shift.right++; shift.earned += pay();
          fb.textContent = pick(["Great job!", "Brilliant!", "You got it!", "Super!"]) + ` +${pay()} coins`;
          fb.className = "job-fb good";
          TownAudio.play("coin"); window.BrainSound && window.BrainSound.play("correct");
        } else {
          b.classList.add("wrong");
          fb.textContent = `Not quite. The answer is ${q.answerText}.`;
          fb.className = "job-fb bad";
          window.BrainSound && window.BrainSound.play("wrong");
        }
        say(fb.textContent);
        setTimeout(nextQuestion, c.ok ? 1100 : 2200);
      });
      grid.appendChild(b);
    });
    box.appendChild(grid); box.appendChild(fb);
    say(q.prompt + (settings.age === "3-5" ? " " + window.BrainSpeak.choices(q.choices.map(c => c.label)) : ""));
    grid.querySelector("button").focus();
  }
  function endJob() {
    const { p, job, right, earned } = shift;
    const perfect = right === window.TownJobs.ROUNDS;
    const total = earned + (perfect ? 5 : 0);
    save.coins += total;
    save.minutes += 60; // work takes an hour of town time
    if (!save.jobs) save.jobs = {};
    const first = !save.jobs[p.id];
    save.jobs[p.id] = (save.jobs[p.id] || 0) + 1;
    if (first) save.stars++;
    updateHud(); storeSave();
    const box = document.getElementById("place-actions");
    box.innerHTML = "";
    document.getElementById("place-close").classList.remove("hidden");
    document.getElementById("place-title").textContent = `${job.icon} Shift done!`;
    const msg = `You got ${right} out of ${window.TownJobs.ROUNDS} right and earned ${total} coins${perfect ? ", with a 5 coin bonus for a perfect shift" : ""}.${first ? " You also earned a Town Star for your first shift here!" : ""}`;
    document.getElementById("place-text").textContent = msg;
    box.appendChild(el("div", "job-pay", `🪙 +${total}`));
    const again = el("button", "btn-town", "Work again");
    again.addEventListener("click", () => isOpen() ? startJob(p, job) : showPlaceMenu(p, true));
    const menu = el("button", "btn-town alt", "Back to " + p.name);
    menu.addEventListener("click", () => showPlaceMenu(p));
    box.appendChild(again); box.appendChild(menu);
    if (perfect || first) { starBurst(player.x, player.y - 30); window.BrainConfetti && window.BrainConfetti.small(); }
    else TownAudio.play("coin");
    say(msg);
    shift = null;
    again.focus();
  }
  function closePlace() {
    if (shift) return;
    placeEl.classList.add("hidden");
    if (currentPlace) { player.x = (currentPlace.dx + 0.5) * T; player.y = (currentPlace.dy + 1) * T + 16; player.dir = 2; }
    if (currentPlace) TownAudio.play("doorOut");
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
  let miniBase = null;
  function drawMini() {
    if (!miniBase) {
      miniBase = document.createElement("canvas"); miniBase.width = mini.width; miniBase.height = mini.height;
      miniBase.getContext("2d").drawImage(mapCanvas, 0, 0, mini.width, mini.height);
    }
    mg.drawImage(miniBase, 0, 0);
    const sx = mini.width / (W * T), sy = mini.height / (H * T);
    mg.fillStyle = "#fff"; mg.strokeStyle = "#e03131"; mg.lineWidth = 2;
    mg.beginPath(); mg.arc(player.x * sx, player.y * sy, 4, 0, Math.PI * 2); mg.fill(); mg.stroke();
  }

  // ---------- People drawing ----------
  function drawPerson(o) {
    const x = o.x, y = o.y, bob = o.moving ? Math.abs(Math.sin(o.step)) * -2.5 : Math.sin(performance.now() / 600 + x) * 0.6;
    ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(x + 2, y + 12, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = "rgba(30,30,40,.55)";
    if (o.dog) {
      const left = o.dir === 3, s = left ? -1 : 1, wag = Math.sin(performance.now() / 90) * 4;
      ctx.strokeStyle = "#7f4f24"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 12 * s, y + bob); ctx.lineTo(x - 18 * s, y - 6 + wag + bob); ctx.stroke();
      const leg = o.moving ? Math.sin(o.step) * 3 : 0;
      ctx.fillStyle = "#7f4f24"; [[-8, leg], [-3, -leg], [4, leg], [9, -leg]].forEach(([lx, l]) => ctx.fillRect(x + lx * s - 1.5, y + 4, 3, 7 + l));
      const bg = ctx.createLinearGradient(0, y - 6, 0, y + 10); bg.addColorStop(0, "#d4a373"); bg.addColorStop(1, "#b07d4f");
      ctx.fillStyle = bg; ctx.beginPath(); ctx.ellipse(x, y + 1 + bob, 13, 8, 0, 0, Math.PI * 2); ctx.fill();
      const hx = x + 11 * s;
      ctx.fillStyle = "#d4a373"; ctx.beginPath(); ctx.arc(hx, y - 5 + bob, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#7f4f24"; ctx.beginPath(); ctx.ellipse(hx - 4 * s, y - 8 + bob, 3, 6, 0.3 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#212529"; ctx.beginPath(); ctx.arc(hx + 3 * s, y - 7 + bob, 1.6, 0, Math.PI * 2); ctx.arc(hx + 7 * s, y - 4 + bob, 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#e03131"; ctx.fillRect(hx - 5 * s - 3, y - 1 + bob, 6, 2.5); // collar
      return;
    }
    if (o.ride) drawRide(o);
    const leg = o.moving && !o.ride ? Math.sin(o.step) * 4 : 0, arm = o.moving && !o.ride ? Math.sin(o.step) * 3 : 0;
    // Legs and shoes.
    ctx.fillStyle = o.pants || "#364fc7";
    ctx.fillRect(x - 6, y + 1, 5, 9 + leg); ctx.fillRect(x + 1, y + 1, 5, 9 - leg);
    ctx.fillStyle = "#212529"; ctx.fillRect(x - 7, y + 9 + leg, 7, 3); ctx.fillRect(x, y + 9 - leg, 7, 3);
    // Arms.
    ctx.fillStyle = o.skin;
    ctx.beginPath(); ctx.arc(x - 11, y - 2 + bob + arm, 3, 0, Math.PI * 2); ctx.arc(x + 11, y - 2 + bob - arm, 3, 0, Math.PI * 2); ctx.fill();
    // Body with shading.
    const sg = ctx.createLinearGradient(x - 10, 0, x + 10, 0); sg.addColorStop(0, shade(o.shirt, 0.08)); sg.addColorStop(1, shade(o.shirt, -0.14));
    ctx.fillStyle = sg; roundRect(ctx, x - 10, y - 12 + bob, 20, 16, 6); ctx.fill(); ctx.stroke();
    // Head.
    ctx.fillStyle = o.skin; ctx.beginPath(); ctx.arc(x, y - 20 + bob, 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = o.hair; ctx.beginPath();
    if (o.dir === 0) ctx.arc(x, y - 20 + bob, 9.8, 0, Math.PI * 2);
    else { ctx.arc(x, y - 22 + bob, 9.6, Math.PI * 1.02, Math.PI * 1.98); ctx.lineTo(x + 9, y - 19 + bob); ctx.lineTo(x - 9, y - 19 + bob); }
    ctx.fill();
    if (o.ride === "ride-bike" && !o.hat) { ctx.fillStyle = "#fa5252"; ctx.beginPath(); ctx.arc(x, y - 23 + bob, 10.5, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    if (o.hat) { ctx.fillStyle = o.hat; ctx.beginPath(); ctx.ellipse(x, y - 27 + bob, 12, 4, 0, 0, Math.PI * 2); ctx.fill(); roundRect(ctx, x - 7, y - 35 + bob, 14, 9, 3); ctx.fill(); }
    if (o.dir !== 0) {
      const ex = o.dir === 1 ? 3 : o.dir === 3 ? -3 : 0;
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x - 3.5 + ex, y - 18 + bob, 2.4, 0, Math.PI * 2); ctx.arc(x + 3.5 + ex, y - 18 + bob, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#212529"; ctx.beginPath(); ctx.arc(x - 3.5 + ex * 1.3, y - 18 + bob, 1.4, 0, Math.PI * 2); ctx.arc(x + 3.5 + ex * 1.3, y - 18 + bob, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,120,120,.45)"; ctx.beginPath(); ctx.arc(x - 6 + ex, y - 14 + bob, 2, 0, Math.PI * 2); ctx.arc(x + 6 + ex, y - 14 + bob, 2, 0, Math.PI * 2); ctx.fill();
      if (o.dir === 2) { ctx.strokeStyle = "#7a2e2e"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(x, y - 15 + bob, 2.5, 0.2, Math.PI - 0.2); ctx.stroke(); }
    }
    if (o === player) { // a little arrow so kids always find themselves
      const ay = y - 44 + Math.sin(performance.now() / 250) * 3;
      ctx.fillStyle = "#ffd43b"; ctx.strokeStyle = "#e67700"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 7, ay); ctx.lineTo(x + 7, ay); ctx.lineTo(x, ay + 8); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }

  function drawRide(o) {
    const x = o.x, y = o.y + 8, side = o.dir === 1 || o.dir === 3, s = o.dir === 3 ? -1 : 1;
    ctx.save();
    if (o.ride === "ride-bike") {
      ctx.strokeStyle = "#212529"; ctx.lineWidth = 3;
      if (side) {
        ctx.beginPath(); ctx.arc(x - 12, y + 4, 7, 0, Math.PI * 2); ctx.arc(x + 12, y + 4, 7, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = "#e03131"; ctx.beginPath(); ctx.moveTo(x - 12, y + 4); ctx.lineTo(x, y - 4); ctx.lineTo(x + 12, y + 4); ctx.moveTo(x, y - 4); ctx.lineTo(x + 9 * s, y - 8); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x, y + 14); ctx.stroke();
        ctx.strokeStyle = "#e03131"; ctx.beginPath(); ctx.moveTo(x - 9, y - 6); ctx.lineTo(x + 9, y - 6); ctx.stroke();
      }
    } else {
      ctx.fillStyle = "#15aabf"; ctx.strokeStyle = "#212529"; ctx.lineWidth = 2;
      if (side) {
        roundRect(ctx, x - 13, y + 2, 26, 4, 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x + 11 * s, y + 3); ctx.lineTo(x + 9 * s, y - 14); ctx.stroke();
        ctx.fillStyle = "#212529"; ctx.beginPath(); ctx.arc(x - 11, y + 8, 3.5, 0, Math.PI * 2); ctx.arc(x + 11, y + 8, 3.5, 0, Math.PI * 2); ctx.fill();
      } else {
        roundRect(ctx, x - 3, y - 4, 6, 18, 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x - 8, y - 6); ctx.lineTo(x + 8, y - 6); ctx.stroke();
      }
    }
    ctx.restore();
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

  let last = performance.now(), saveTimer = 0, bumpT = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!panelOpen()) update(dt);
    draw(now);
    requestAnimationFrame(frame);
  }

  function update(dt) {
    const speed = (little ? 150 : 170) * (player.speedBoost || 1) * dt;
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
      player.moving = moved;
      if (moved) {
        const before = Math.floor(player.step / Math.PI);
        player.step += dt * 14;
        if (Math.floor(player.step / Math.PI) !== before) {
          const v = at(Math.floor(player.x / T), Math.floor((player.y + 8) / T));
          TownAudio.step(isRoad(v) ? "road" : v === SAND ? "sand" : v === PATH ? "path" : v === FIELD ? "field" : "grass");
          if (v === SAND || v === PATH || v === FIELD) puff(player.x, player.y + 11, "dust");
        }
      } else if (!target && len > 0.5) {
        bumpT -= dt; if (bumpT <= 0) { bumpT = 0.6; TownAudio.play("bump"); }
      }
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

    updateEffects(dt, innerWidth / scale, innerHeight / scale);
    // Background sounds depend on where you are and the time of day.
    const ptx = player.x / T, pty = player.y / T;
    const nearR = (cx, cy, r) => Math.max(0, 1 - Math.hypot(ptx - cx, pty - cy) / r);
    TownAudio.ambience(dt, {
      beach: Math.max(0, Math.min(1, (pty - 33) / 9)),
      park: nearR(21, 16, 12), farm: nearR(57, 30, 10),
      road: isRoad(at(Math.floor(ptx), Math.floor(pty))) ? 1 : 0, nightAmt: nightAlpha() / 0.55,
    });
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
    if (h >= 18 && h < 20) return (h - 18) / 2 * 0.55;
    if (h >= 5 && h < 7) return (7 - h) / 2 * 0.55;
    return 0.55;
  }
  function duskTint() { // warm orange at sunrise and sunset
    const h = (save.minutes % 1440) / 60;
    const d = Math.max(0, 1 - Math.abs(h - 18.3) / 1.3) + Math.max(0, 1 - Math.abs(h - 6.3) / 1.0);
    return Math.min(1, d) * 0.22;
  }

  // ---------- Living effects: clouds, birds, butterflies, smoke, ripples, dust ----------
  const clouds = Array.from({ length: 7 }, (_, i) => ({ x: hash(i, 1) * W * T, y: hash(i, 2) * H * T, s: 0.7 + hash(i, 3) * 0.9 }));
  const birds = Array.from({ length: 5 }, (_, i) => ({ x: hash(i, 4) * W * T, y: hash(i, 5) * 40 * T, vx: 40 + hash(i, 6) * 40, vy: (hash(i, 7) - 0.5) * 12, f: hash(i, 8) * 6 }));
  const flies = [];
  function makeFlies() {
  for (let y = 0; y < 40 && flies.length < 26; y++) for (let x = 0; x < W && flies.length < 26; x++)
    if (at(x, y) === FLOWER && hash(x, y, 91) < 0.18) flies.push({ hx: x * T + 20, hy: y * T + 20, t: hash(x, y, 92) * 10, c: ["#ffd43b", "#f783ac", "#74c0fc", "#ff922b"][Math.floor(hash(x, y, 93) * 4)] });
  }
  const parts = []; // smoke, dust, sparkles, ripples
  function puff(x, y, kind, n = 1) {
    for (let i = 0; i < n; i++) parts.push({ x, y, kind, life: 0, max: kind === "smoke" ? 3.5 : kind === "ripple" ? 1.4 : kind === "spark" ? 0.9 : 0.5,
      vx: (Math.random() - 0.5) * (kind === "spark" ? 80 : 14), vy: kind === "smoke" ? -16 - Math.random() * 8 : kind === "spark" ? -60 - Math.random() * 50 : -6 });
    if (parts.length > 260) parts.splice(0, parts.length - 260);
  }
  let smokeT = 0, sparkleT = 0;
  function updateEffects(dt, vw, vh) {
    for (const c of clouds) { c.x += dt * 14; if (c.x > W * T + 300) { c.x = -300; c.y = Math.random() * H * T; } }
    for (const b of birds) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.f += dt * 9;
      if (b.x > W * T + 100) { b.x = -100; b.y = Math.random() * 40 * T; }
    }
    smokeT -= dt;
    if (smokeT <= 0) { smokeT = 0.5; PLACES.forEach(p => p.chimney && puff(p.chimney.x + (Math.random() - 0.5) * 4, p.chimney.y - 6, "smoke")); }
    sparkleT -= dt;
    if (sparkleT <= 0) {
      sparkleT = 0.15;
      const sx = camX + Math.random() * vw, sy = camY + Math.random() * vh;
      if (at(Math.floor(sx / T), Math.floor(sy / T)) === WATER) puff(sx, sy, "glint");
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life += dt; if (p.life > p.max) { parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === "spark") p.vy += 160 * dt;
      if (p.kind === "smoke") p.vx += 6 * dt;
    }
  }
  function drawParts(layer) {
    for (const p of parts) {
      const k = p.life / p.max;
      if (layer === "ground" && (p.kind === "dust" || p.kind === "ripple" || p.kind === "glint")) {
        if (p.kind === "dust") { ctx.fillStyle = `rgba(255,255,255,${0.5 * (1 - k)})`; ctx.beginPath(); ctx.arc(p.x, p.y, 3 + k * 5, 0, Math.PI * 2); ctx.fill(); }
        else if (p.kind === "ripple") { ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - k)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(p.x, p.y, 6 + k * 22, 3 + k * 10, 0, 0, Math.PI * 2); ctx.stroke(); }
        else { const a = Math.sin(k * Math.PI); ctx.fillStyle = `rgba(255,255,255,${0.9 * a})`; ctx.fillRect(p.x - 4 * a, p.y - 1, 8 * a, 2); ctx.fillRect(p.x - 1, p.y - 3 * a, 2, 6 * a); }
      } else if (layer === "air" && (p.kind === "smoke" || p.kind === "spark")) {
        if (p.kind === "smoke") { ctx.fillStyle = `rgba(230,230,235,${0.55 * (1 - k)})`; ctx.beginPath(); ctx.arc(p.x, p.y, 5 + k * 12, 0, Math.PI * 2); ctx.fill(); }
        else { ctx.fillStyle = `hsla(${(p.x * 3) % 360},90%,60%,${1 - k})`; ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5); }
      }
    }
  }

  function drawTree(t, now) {
    const img = TREES[t.kind];
    const sway = Math.sin(now / 900 + t.sway) * (t.kind === "palm" ? 2 : 1);
    ctx.save(); ctx.translate(t.x, t.y); ctx.transform(1, 0, sway * 0.02, 1, 0, 0);
    ctx.drawImage(img, -32, -72);
    ctx.restore();
  }

  function draw(now) {
    const vw = innerWidth / scale, vh = innerHeight / scale;
    camX = Math.max(0, Math.min(W * T - vw, player.x - vw / 2));
    camY = Math.max(0, Math.min(H * T - vh, player.y - vh / 2));
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, -camX * dpr * scale, -camY * dpr * scale);
    ctx.imageSmoothingEnabled = true;
    // Only copy the part of the map that is on screen.
    const sx = Math.floor(camX), sy = Math.floor(camY), sw = Math.min(W * T - sx, Math.ceil(vw) + 2), sh = Math.min(H * T - sy, Math.ceil(vh) + 2);
    ctx.drawImage(mapCanvas, sx, sy, sw, sh, sx, sy, sw, sh);

    // Moving waves and shimmer on the sea.
    if (camY + vh > 43 * T) {
      ctx.strokeStyle = "rgba(255,255,255,.45)"; ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const y = 43 * T + 22 + i * 32 + Math.sin(now / 700 + i) * 3, off = (now / (35 + i * 6) + i * 50) % 120;
        ctx.beginPath();
        for (let x = Math.floor(camX / 120) * 120 - 120; x < camX + vw + 120; x += 120) { ctx.moveTo(x + off, y); ctx.quadraticCurveTo(x + off + 15, y - 6, x + off + 30, y); }
        ctx.stroke();
      }
      // Foam rolling up the sand.
      const foam = 43 * T - 6 + Math.sin(now / 900) * 6;
      ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.fillRect(camX, foam, vw, 4);
    }
    drawParts("ground");

    // Butterflies over flowers.
    for (const f of flies) {
      const t = now / 1000 + f.t, x = f.hx + Math.sin(t * 0.8) * 26, y = f.hy + Math.sin(t * 1.3) * 16 - 10;
      if (x < camX - 20 || x > camX + vw + 20 || y < camY - 20 || y > camY + vh + 20) continue;
      const w = Math.abs(Math.sin(t * 14)) * 5 + 1;
      ctx.fillStyle = f.c;
      ctx.beginPath(); ctx.ellipse(x - w / 2 - 1, y, w / 2 + 1, 4, 0, 0, Math.PI * 2); ctx.ellipse(x + w / 2 + 1, y, w / 2 + 1, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#343a40"; ctx.fillRect(x - 0.8, y - 3, 1.6, 6);
    }

    // Ducks paddling round the pond.
    if (pond) for (let i = 0; i < 3; i++) {
      const a = now / 4000 + i * 2.1, dx = pond.x + Math.cos(a) * pond.rx * 0.6, dy = pond.y + Math.sin(a) * pond.ry * 0.5;
      if (dx < camX - 30 || dx > camX + vw + 30 || dy < camY - 30 || dy > camY + vh + 30) continue;
      if (Math.random() < 0.02) puff(dx, dy + 4, "ripple");
      const s = -Math.sin(a) > 0 ? 1 : -1;
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(dx, dy, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(dx + 7 * s, dy - 6, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fd7e14"; ctx.beginPath(); ctx.moveTo(dx + 11 * s, dy - 7); ctx.lineTo(dx + 16 * s, dy - 5); ctx.lineTo(dx + 11 * s, dy - 4); ctx.fill();
      ctx.fillStyle = "#212529"; ctx.beginPath(); ctx.arc(dx + 8 * s, dy - 7, 1.2, 0, Math.PI * 2); ctx.fill();
    }

    // People, cars and trees, drawn top to bottom so nearer things overlap.
    const things = [...NPCS, player];
    for (const t of treeList) if (t.x > camX - 40 && t.x < camX + vw + 40 && t.y > camY - 10 && t.y < camY + vh + 80) things.push(t);
    things.sort((a, b) => a.y - b.y);
    for (const t of things) { if (t.kind) drawTree(t, now); else drawPerson(t, now); }

    if (target) {
      ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(target.x, target.y, 10 + Math.sin(now / 150) * 2, 5 + Math.sin(now / 150), 0, 0, Math.PI * 2); ctx.stroke();
    }
    drawParts("air");

    // Birds flying over town, with their shadows on the ground.
    for (const b of birds) {
      if (b.x < camX - 60 || b.x > camX + vw + 60 || b.y < camY - 60 || b.y > camY + vh + 60) continue;
      const w = Math.sin(b.f) * 5;
      ctx.fillStyle = "rgba(0,0,0,.12)"; ctx.beginPath(); ctx.ellipse(b.x + 30, b.y + 50, 6, 2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#343a40"; ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(b.x - 8, b.y - w); ctx.quadraticCurveTo(b.x - 4, b.y - 4, b.x, b.y); ctx.quadraticCurveTo(b.x + 4, b.y - 4, b.x + 8, b.y - w); ctx.stroke();
    }
    // Soft cloud shadows drifting across the ground.
    for (const c of clouds) {
      if (c.x < camX - 300 || c.x > camX + vw + 300 || c.y < camY - 200 || c.y > camY + vh + 200) continue;
      ctx.fillStyle = "rgba(20,40,60,.08)";
      ctx.beginPath(); ctx.ellipse(c.x, c.y, 150 * c.s, 60 * c.s, 0, 0, Math.PI * 2); ctx.ellipse(c.x + 80 * c.s, c.y - 20 * c.s, 90 * c.s, 50 * c.s, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Sunset glow, then night with lit windows and street lamps.
    const dusk = duskTint();
    if (dusk > 0) { ctx.fillStyle = `rgba(255,120,40,${dusk})`; ctx.fillRect(camX, camY, vw, vh); }
    const a = nightAlpha();
    if (a > 0) {
      ctx.fillStyle = `rgba(16, 20, 64, ${a})`; ctx.fillRect(camX, camY, vw, vh);
      ctx.globalCompositeOperation = "lighter";
      const glow = (gx, gy, r, alpha) => {
        if (gx < camX - r || gx > camX + vw + r || gy < camY - r || gy > camY + vh + r) return;
        const grd = ctx.createRadialGradient(gx, gy, 2, gx, gy, r);
        grd.addColorStop(0, `rgba(255, 214, 120, ${alpha})`); grd.addColorStop(1, "rgba(255,214,120,0)");
        ctx.fillStyle = grd; ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
      };
      for (const [lx, ly] of lamps) glow(lx, ly + 20, T * 2.4, a * 0.9);
      ctx.fillStyle = `rgba(255, 200, 90, ${a * 0.9})`;
      for (const p of PLACES) for (const [x0, y0, ww, wh] of p.lights) {
        if (x0 > camX + vw || x0 + ww < camX || y0 > camY + vh || y0 + wh < camY) continue;
        ctx.fillRect(x0, y0, ww, wh);
      }
      glow(player.x, player.y - 10, T * 1.6, a * 0.35); // a little glow around you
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
    TownAudio.init(); TownAudio.play("bell");
    window.BrainSound && window.BrainSound.begin();
    say("Welcome to Sunny Town! Walk around, go into buildings and say hello to people.");
    canvas.focus();
  });
  if (window.BrainPanel) window.BrainPanel.mount(document.getElementById("hud-tools"));
  addEventListener("pagehide", storeSave);
  canvas.tabIndex = 0;

  applyLook();
  buildMap();
  renderMap();
  makeFlies();
  resize();
  updateHud();
  requestAnimationFrame(frame);
  window.SunnyTown = { player, save, PLACES, at, T }; // handy for testing
})();
