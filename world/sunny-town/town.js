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

    // A hedge all round the town's edge (not across roads or the beach).
    for (let x = 0; x < W; x++) if (!isRoad(at(x, 0))) { g.fillStyle = "#2f7d32"; g.fillRect(x * T, 0, T, 9); g.fillStyle = "#37a03c"; g.beginPath(); g.arc(x * T + 10, 6, 6, 0, Math.PI * 2); g.arc(x * T + 30, 6, 6, 0, Math.PI * 2); g.fill(); }
    for (let y = 0; y < 40; y++) for (const x of [0, W - 1]) if (!isRoad(at(x, y))) {
      const ex = x === 0 ? 0 : W * T - 9;
      g.fillStyle = "#2f7d32"; g.fillRect(ex, y * T, 9, T); g.fillStyle = "#37a03c"; g.beginPath(); g.arc(ex + 4.5, y * T + 10, 6, 0, Math.PI * 2); g.arc(ex + 4.5, y * T + 30, 6, 0, Math.PI * 2); g.fill();
    }

    // Closed iron gates between stone pillars where each road meets the town's edge (cars turn round before them).
    const gate2d = (x0, y0, x1, y1) => {   // a gate across the road from (x0,y0) to (x1,y1), along one edge
      const horiz = y0 === y1, len = horiz ? x1 - x0 : y1 - y0;
      g.save(); g.translate(x0, y0); if (!horiz) g.transform(0, 1, 1, 0, 0, 0);
      g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(0, 2, len, 8);
      g.strokeStyle = "#2b2f36"; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 3); g.lineTo(len, 3); g.moveTo(0, 8); g.lineTo(len, 8); g.stroke();
      g.lineWidth = 2; g.beginPath(); for (let k = 6; k < len; k += 7) { g.moveTo(k, 0); g.lineTo(k, 11); } g.stroke();
      g.fillStyle = "#fcc419"; g.beginPath(); g.arc(len / 2, 5.5, 4, 0, Math.PI * 2); g.fill();
      for (const px of [-6, len - 6]) { g.fillStyle = "#adb5bd"; g.fillRect(px, -3, 12, 17); g.fillStyle = "#6c757d"; g.fillRect(px, -3, 12, 4); g.strokeStyle = "#495057"; g.lineWidth = 1; g.strokeRect(px + .5, -2.5, 11, 16); }
      g.restore();
    };
    for (const r of ROAD_ROWS) { gate2d(1, r * T, 1, (r + 2) * T); gate2d(W * T - 12, r * T, W * T - 12, (r + 2) * T); }
    for (const c of ROAD_COLS) gate2d(c * T, 1, (c + 2) * T, 1);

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
    for (const b of BENCHES) {
      const bx = b.x - 23, by = b.y - 14;
      g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(bx + 4, by + 22, 46, 6);
      g.fillStyle = "#a0673a"; for (let i = 0; i < 3; i++) g.fillRect(bx, by + 6 + i * 6, 46, 4);
      g.fillStyle = "#495057"; g.fillRect(bx + 2, by + 22, 3, 6); g.fillRect(bx + 41, by + 22, 3, 6);
    }
    // Bushes.
    for (const [bx, by] of BUSHES) {
      const x = bx * T, y = by * T;
      g.fillStyle = "rgba(0,0,0,.22)"; g.beginPath(); g.ellipse(x + 3, y + 9, 16, 7, 0, 0, Math.PI * 2); g.fill();
      for (const [ox, oy, r, c] of [[-7, 2, 10, "#2f6b2a"], [7, 2, 10, "#2f6b2a"], [0, -4, 12, "#3d8a34"], [-3, -7, 6, "#5aa84a"]]) { g.fillStyle = c; g.beginPath(); g.arc(x + ox, y + oy, r, 0, Math.PI * 2); g.fill(); }
    }
    // Swimming area: a rope of red and white buoys, with side ropes back to the beach.
    g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(1 * T, 43 * T); g.lineTo(1 * T, 46.2 * T); g.lineTo((W - 1) * T, 46.2 * T); g.lineTo((W - 1) * T, 43 * T); g.stroke();
    for (let x = 1; x < W; x += 2) { g.fillStyle = (x / 2 | 0) % 2 ? "#fff" : "#e03131"; g.beginPath(); g.arc(x * T, 46.2 * T, 6, 0, Math.PI * 2); g.fill(); }
    for (const x of [1, W - 1]) for (let y = 43.5; y < 46.2; y += 0.9) { g.fillStyle = "#e03131"; g.beginPath(); g.arc(x * T, y * T, 5, 0, Math.PI * 2); g.fill(); }
    // Wooden fences at both ends of the beach.
    for (const x of [4, W * T - 4]) { g.strokeStyle = "#8a5a2b"; g.lineWidth = 4; g.beginPath(); g.moveTo(x, 40 * T); g.lineTo(x, 43 * T); g.stroke(); for (let y = 40 * T; y <= 43 * T; y += 20) { g.fillStyle = "#5e3b1c"; g.fillRect(x - 4, y - 3, 8, 6); } }
    // A low wooden fence round the pond.
    if (pond) {
      g.strokeStyle = "#8a5a2b"; g.lineWidth = 3;
      for (const [a0, a1] of [[-Math.PI / 2 + GAP_W, Math.PI / 2 - GAP_W], [Math.PI / 2 + GAP_W, Math.PI * 1.5 - GAP_W]]) { g.beginPath(); g.ellipse(pond.x, pond.y, pond.rx + 14, pond.ry + 14, 0, a0, a1); g.stroke(); }
      for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2 - Math.PI; if (FENCE_GAPS.some(gp => Math.abs(Math.atan2(Math.sin(a - gp), Math.cos(a - gp))) < GAP_W)) continue; g.fillStyle = "#6b4423"; g.fillRect(pond.x + Math.cos(a) * (pond.rx + 14) - 2.5, pond.y + Math.sin(a) * (pond.ry + 14) - 2.5, 5, 5); }
      for (const gp of FENCE_GAPS) for (const sd of [-1, 1]) { const a = gp + sd * GAP_W; g.fillStyle = "#4a2f17"; g.fillRect(pond.x + Math.cos(a) * (pond.rx + 14) - 4, pond.y + Math.sin(a) * (pond.ry + 14) - 4, 8, 8); }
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
    // Keep a copy of the ground without buildings, for the 3D view.
    groundCanvas.width = mapCanvas.width; groundCanvas.height = mapCanvas.height;
    groundCanvas.getContext("2d").drawImage(mapCanvas, 0, 0);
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
    // Word signs on posts.
    for (const sg of SIGNS) {
      g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.ellipse(sg.x + 3, sg.y + 2, 6, 3, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#868e96"; g.fillRect(sg.x - 2, sg.y - 30, 4, 32);
      const wide = sg.shape === "arrow" || sg.shape === "square";
      window.TownLearn.drawBoard(g, sg, sg.x, sg.y - (wide ? 38 : 44), wide ? 64 : 34);
    }
  }
  const lamps = [];
  const groundCanvas = document.createElement("canvas");
  let pond = null;

  // ---------- Player, townsfolk, save data ----------
  const nick = (window.BrainNick && window.BrainNick.get()) || "";
  const SAVE_KEY = `town:${(nick || "guest").toLowerCase()}`;
  const settings = window.BrainSettings ? window.BrainSettings.get() : { age: "11-14", level: 2 };
  const little = settings.age === "3-5";

  const fresh = { x: 4.5 * T, y: 8 * T - 12, coins: 0, stars: 0, minutes: 8 * 60, day: 1 };
  let save = { ...fresh };
  try { save = { ...fresh, ...JSON.parse(localStorage.getItem(SAVE_KEY) || "{}") }; } catch {}
  const player = { x: save.x, y: save.y, dir: 2, yaw: Math.PI / 2, step: 0, moving: false, shirt: "#4dabf7", hair: "#5c3b1e", skin: "#f1c27d" };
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
    { name: "Jogger Leo", x: 20, y: 19.5, shirt: "#12b886", hair: "#212529", skin: "#c68642", pants: "#212529", pitch: 1.0, range: 2.2, style: "short",
      lines: ["Running makes your heart strong!", "Warm up before you exercise, and cool down after."] },
    { name: "Grandpa Ben", x: 7, y: 31, shirt: "#a9784e", hair: "#f1f3f5", skin: "#f1c27d", pants: "#495057", pitch: 0.65, style: "bald",
      lines: ["When I was young, we wrote letters with a pen and paper!", "Be kind to everyone. Kindness is free."] },
    { name: "Maya", x: 16, y: 7.5, shirt: "#fcc419", hair: "#212529", skin: "#8d5524", pants: "#d6336c", pitch: 1.5, style: "bun", small: true,
      lines: ["I'm learning my times tables. 7 times 8 is 56!", "Reading a book every day makes you smarter."] },
    { name: "Postie Priya", x: 44, y: 21, shirt: "#e8590c", hair: "#212529", skin: "#a0522d", pants: "#1c3d6e", pitch: 1.2, hat: "#e8590c", range: 2,
      lines: ["I deliver letters and parcels all over town.", "Every house has an address so the post finds it."] },
    { name: "Ice-cream Ivy", x: 35, y: 41.5, shirt: "#f783ac", hair: "#fab005", skin: "#f1c27d", pants: "#ffffff", pitch: 1.35, style: "long",
      lines: ["Ice cream is a treat. Fruit is great every day!", "Wear sun cream and a hat at the beach."] },
    { name: "Lifeguard Kai", x: 48, y: 42, shirt: "#e03131", hair: "#ffd43b", skin: "#c68642", pants: "#ffd43b", pitch: 0.9, style: "spiky",
      lines: ["Only swim where a lifeguard can see you.", "If you see red flags, stay out of the water."] },
    { name: "Artist Zara", x: 24, y: 13, shirt: "#845ef7", hair: "#c92a2a", skin: "#e0ac69", pants: "#343a40", pitch: 1.1, style: "long",
      lines: ["Mix blue and yellow to make green!", "Red, yellow and blue are primary colours."] },
    { name: "Librarian Omar", x: 21, y: 7.6, shirt: "#2b8a3e", hair: "#212529", skin: "#8d5524", pants: "#495057", pitch: 0.85, style: "short",
      lines: ["The library is full of adventures. Each book is a new world.", "Facts tell us what is true. Stories help us imagine."] },
    { name: "Mr Kim", x: 8, y: 30.6, shirt: "#5f3dc4", hair: "#212529", skin: "#f1c27d", pants: "#868e96", pitch: 0.8, hat: "#e9c46a", style: "short",
      lines: ["Worms help the soil stay healthy for plants.", "Tomatoes are really a fruit!"] },
    { name: "Firefighter Fay", x: 5, y: 18.6, shirt: "#c92a2a", hair: "#e8590c", skin: "#f1c27d", pants: "#343a40", pitch: 1.1, hat: "#ffd43b", style: "bun",
      lines: ["Test your smoke alarm every month!", "In an emergency, call for help and tell them where you are."] },
  ].map(n => ({ ...n, x: n.x * T, y: n.y * T, hx: n.x * T, hy: n.y * T, tx: n.x * T, ty: n.y * T, dir: 2, step: 0, wait: 1 + Math.random() * 3, li: 0 }));

  // ---------- Movement and collision ----------
  const R = 11; // body radius
  function blocked(x, y) {
    for (const [ox, oy] of [[-R, -4], [R, -4], [-R, R], [R, R]]) {
      if (SOLID.has(at(Math.floor((x + ox) / T), Math.floor((y + oy) / T))) || fenceBlocks(x + ox, y + oy)) return true;
    }
    return false;
  }
  // You can swim: in the sea inside the buoy rope and side ropes, and in the pond (but not into the fountain).
  const inMap = (px, py) => px >= 0 && py >= 0 && px < W * T && py < H * T;
  function swimOK(px, py) {
    if (!inMap(px, py)) return false;
    if (py >= 43 * T - 2) return py < 46 * T - 4 && px > 1.25 * T && px < (W - 1.25) * T;
    if (!pond || py >= 40 * T) return false;
    // Only the pond's own water tiles in the park, never the fountain.
    return Math.abs(px - pond.x) < pond.rx + T && Math.abs(py - pond.y) < pond.ry + T && Math.hypot(px - pond.x, py - pond.y) > 26;
  }
  const inPond = (px, py) => pond && Math.hypot((px - pond.x) / pond.rx, (py - pond.y) / pond.ry) < 0.98;
  // The low fence round the pond has two gaps (north and south) where you can get in.
  const FENCE_GAPS = [Math.PI / 2, -Math.PI / 2], GAP_W = 0.2;
  function fenceBlocks(px, py) {
    if (!pond || py > 30 * T) return false;
    const fx = (px - pond.x) / (pond.rx + 14), fy = (py - pond.y) / (pond.ry + 14), e = Math.hypot(fx, fy);
    if (Math.abs(e - 1) * Math.min(pond.rx, pond.ry) > 6) return false;
    const a = Math.atan2(fy, fx);
    return !FENCE_GAPS.some(g => { let d = Math.abs(a - g); if (d > Math.PI) d = Math.PI * 2 - d; return d < GAP_W; });
  }
  function playerBlocked(x, y) {
    for (const [ox, oy] of [[-R, -4], [R, -4], [-R, R], [R, R], [0, R], [0, -4]]) {
      const px = x + ox, py = y + oy;
      if (!inMap(px, py) || fenceBlocks(px, py)) return true;   // the edge of town is solid all round
      const v = at(Math.floor(px / T), Math.floor(py / T));
      if (!SOLID.has(v)) continue;
      if (v === WATER && !player.ride && swimOK(px, py)) continue;
      return true;
    }
    return false;
  }
  function moveBy(o, dx, dy) {
    let moved = false;
    const hit = (x, y) => (o === player ? playerBlocked(x, y) : blocked(x, y)) || (signHit(x, y) && !signHit(o.x, o.y)) || (o === player ? carHit(x, y, 6) && !carHit(o.x, o.y, 6) : isRoad(at(Math.floor(x / T), Math.floor((y + 8) / T))) || (!o.dog && o.hx != null && bushAt(x, y)));
    if (dx && !hit(o.x + dx, o.y)) { o.x += dx; moved = true; }
    if (dy && !hit(o.x, o.y + dy)) { o.y += dy; moved = true; }
    if (Math.abs(dx) > Math.abs(dy)) o.dir = dx > 0 ? 1 : 3; else if (dy) o.dir = dy > 0 ? 2 : 0;
    return moved;
  }

  // ---------- First-person ("Eyes") camera, 3D only ----------
  const CAM_KEY = "town:cam";
  let eyesPref = false; try { eyesPref = localStorage.getItem(CAM_KEY) === "eyes"; } catch {}
  const look = { yaw: 0, pitch: 0, btn: null, drag: null };   // where you are looking, relative to where you face
  const DIR_YAW = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];   // player.dir (up, right, down, left) as a map angle
  const eyesOn = () => eyesPref && !!(window.SunnyTown3D && window.SunnyTown3D.active) && !camFocus.on;
  function setEyes(on) {
    eyesPref = on; look.yaw = 0; look.pitch = 0;
    try { localStorage.setItem(CAM_KEY, on ? "eyes" : "sky"); } catch {}
    if (on) { player.yaw = player.inCar ? player.angle : DIR_YAW[player.dir || 0]; showHint("👁️ Eyes view: ↑ walks forward, ← → turn. Drag to look around, or hold ⬅️ 🔄 ➡️ (Q, B, R keys).", 4500); }
    TownAudio.play("pop");
  }

  // ---------- Input ----------
  const keys = {};
  let stick = { x: 0, y: 0 };
  let target = null;        // tap-to-walk destination {x, y, then}
  const touchMode = matchMedia("(pointer: coarse)").matches;
  if (touchMode) document.body.classList.add("touch");

  addEventListener("keydown", e => {
    if (!welcomeEl.classList.contains("hidden")) {
      if (e.key === "Escape") { const back = welcomeEl.querySelector(".menu-view:not(.hidden) [data-back]"); if (back) back.click(); else closeMenu(); }
      return;
    }
    if (panelOpen()) {
      if (e.key === "Escape") closePlace();
      return;
    }
    if (e.key === "Escape") { openMenu(); return; }
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "w", "a", "s", "d"].includes(k)) e.preventDefault();
    keys[k] = true;
    if ((k === "e" || k === "enter") && !e.repeat) act();
    if (k === " " && !e.repeat) jump();
    if (k === "c" && !e.repeat) toggleCar();
    if (k === "v" && !e.repeat && window.SunnyTown3D && window.SunnyTown3D.active) setEyes(!eyesPref);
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
  // Run (a toggle on phones, hold Shift on a keyboard) and jump.
  let runToggle = false;
  const runBtn = document.getElementById("run-btn");
  runBtn.addEventListener("click", () => { runToggle = !runToggle; runBtn.setAttribute("aria-pressed", runToggle); });
  document.getElementById("jump-btn").addEventListener("click", () => jump());
  function jump() {
    if (player.inCar || player.ride || player.jump > 0 || panelOpen()) return;
    if (player.swimming) { splashFight(); return; }
    if (player.sit != null) { standUp(); return; }
    player.jump = JUMP_T; TownAudio.play("jump");
    if (!save.jumped) { save.jumped = true; showHint("⤴️ Boing! Press Space or tap ⤴️ to jump."); }
  }
  const JUMP_T = 0.6;
  // ---------- More townsfolk, spread over every block ----------
  const FOLK_NAMES = ["Asha", "Ben", "Chen", "Dina", "Eli", "Fatima", "Gus", "Hana", "Ivan", "Jade", "Kofi", "Lena", "Malik", "Nora", "Oscar", "Pia", "Quinn", "Ravi", "Sofia", "Theo",
    "Uma", "Victor", "Wren", "Yusuf", "Zoe", "Arjun", "Bea", "Carlos", "Daisy", "Emre", "Freya", "Hugo"];
  const FOLK_LINES = [
    ["Lovely day for a walk!", "I walk 10,000 steps a day. That's a lot of counting!"],
    ["Did you know? Bees visit flowers to make honey.", "The park pond has three ducks. Have you fed them?"],
    ["I'm going to the Supermarket. Apples are on my list.", "Always make a shopping list. It helps you save money!"],
    ["Hello! I just moved to Sunny Town.", "The Town Hall is the big building with columns."],
    ["Drink water when you play outside. It keeps you strong!", "Sunscreen helps protect your skin at the beach."],
    ["Wave at the bus driver! They always wave back.", "Green means go, red means stop, amber means get ready to stop."],
    ["I love sitting on the benches and watching the clouds.", "That cloud looks like a rabbit!"],
    ["Recycling helps the planet. Paper, glass and plastic go in different bins.", "Pick up litter and the town stays beautiful."],
    ["The sea is salty, but the pond water is fresh.", "Swim between the buoys. That's where the lifeguard can see you."],
    ["Reading is like travelling without leaving your chair!", "The library has books about dinosaurs, space and the sea."],
  ];
  const SHIRTS = ["#4c6ef5", "#e8590c", "#2b8a3e", "#c2255c", "#f59f00", "#1098ad", "#7048e8", "#495057", "#d6336c", "#5c940d", "#e64980", "#228be6", "#fab005", "#868e96"];
  const SKINS = ["#f1c27d", "#e0ac69", "#c68642", "#8d5524", "#ffdbac", "#a0522d"], HAIRS = ["#212529", "#5c3b1e", "#e8590c", "#adb5bd", "#f2d16b", "#7f4f24"];
  const PANTS = ["#2f3b52", "#364fc7", "#495057", "#5f3dc4", "#343a40", "#7f4f24", "#0b7285"];
  function addTownsfolk() {
    const want = touchMode ? 16 : 30;
    const spots = [];
    for (let y = 1; y < 42; y++) for (let x = 1; x < W - 1; x++) {
      const v = at(x, y);
      if ((v === G || v === PATH || v === SAND) && !npcBad(x * T + 20, y * T + 20) && hash(x, y, 123) < 0.5) spots.push([x, y]);
    }
    for (let i = 0; i < want && spots.length; i++) {
      const pick = spots.splice(Math.floor(hash(i, 7, 321) * spots.length), 1)[0];
      // keep people apart a little
      for (let k = spots.length - 1; k >= 0; k--) if (Math.abs(spots[k][0] - pick[0]) + Math.abs(spots[k][1] - pick[1]) < 4) spots.splice(k, 1);
      const nm = FOLK_NAMES[i % FOLK_NAMES.length], h = k => hash(i, k, 55);
      const x = pick[0] * T + 20, y = pick[1] * T + 20;
      NPCS.push({ name: nm, x, y, hx: x, hy: y, tx: x, ty: y, dir: 2, step: 0, wait: 1 + h(1) * 3, li: 0,
        shirt: SHIRTS[Math.floor(h(2) * SHIRTS.length)], skin: SKINS[Math.floor(h(3) * SKINS.length)], hair: HAIRS[Math.floor(h(4) * HAIRS.length)],
        pants: PANTS[Math.floor(h(5) * PANTS.length)], hat: h(6) < 0.15 ? SHIRTS[Math.floor(h(7) * SHIRTS.length)] : undefined,
        small: h(8) < 0.22, range: 1.3 + h(9) * 0.8, pitch: 0.8 + h(10) * 0.6, lines: FOLK_LINES[i % FOLK_LINES.length], folk: true });
    }
  }
  // ---------- Swimmers in the sea (inside the buoys) and in the park pond ----------
  const SWIMMERS = [];
  const SEA_ZONE = { x0: 1.5 * T, x1: (W - 1.5) * T, y0: 43.5 * T, y1: 45.8 * T };
  function swimTarget(sw) {
    if (sw.zone === "sea") { sw.tx = Math.max(SEA_ZONE.x0, Math.min(SEA_ZONE.x1, sw.x + (Math.random() - 0.5) * T * 8)); sw.ty = SEA_ZONE.y0 + Math.random() * (SEA_ZONE.y1 - SEA_ZONE.y0); }
    else { const a = Math.random() * Math.PI * 2, r = 0.38 + Math.random() * 0.3; sw.tx = pond.x + Math.cos(a) * pond.rx * r; sw.ty = pond.y + Math.sin(a) * pond.ry * r; }
  }
  function setupSwimmers() {
    const n = touchMode ? 6 : 10;
    for (let i = 0; i < n; i++) {
      const zone = i < 2 && pond ? "pond" : "sea", h = k => hash(i, k, 77);
      const sw = { name: "Swimmer", zone, x: 0, y: 0, tx: 0, ty: 0, dir: 2, step: h(1) * 6, wait: h(2) * 3, moving: false, swim: true,
        shirt: ["#e03131", "#1c7ed6", "#f08c00", "#2f9e44", "#ae3ec9", "#0ca678"][Math.floor(h(3) * 6)], skin: SKINS[Math.floor(h(4) * SKINS.length)], hair: HAIRS[Math.floor(h(5) * HAIRS.length)],
        cap: h(6) < 0.4 ? ["#fab005", "#ffffff", "#e64980"][Math.floor(h(7) * 3)] : null, small: h(8) < 0.3 };
      if (zone === "sea") { sw.x = SEA_ZONE.x0 + h(9) * (SEA_ZONE.x1 - SEA_ZONE.x0); sw.y = SEA_ZONE.y0 + h(10) * (SEA_ZONE.y1 - SEA_ZONE.y0); }
      else { const a = i * 3; sw.x = pond.x + Math.cos(a) * pond.rx * 0.55; sw.y = pond.y + Math.sin(a) * pond.ry * 0.55; }
      sw.tx = sw.x; sw.ty = sw.y;
      SWIMMERS.push(sw);
    }
  }
  // ---------- Splash fight: splash a swimmer near you and the wave pushes them away, spinning, then they laugh ----------
  const SPLASH_LINES = ["Woah! 😆 Splash fight!", "Hey! You got me! 😂", "Brrr, that's cold! 💦", "Haha! My turn next!", "Whoooa! What a wave! 🌊", "You're a splash champion! 🏆"];
  const splashes = [];   // {x, y, t, big}: shared with the 3D view for its water spray
  function splashFight() {
    const fx = [0, 1, 0, -1][player.dir || 0], fy = [-1, 0, 1, 0][player.dir || 0];
    let best = null, bd = T * 1.9;
    for (const sw of SWIMMERS) {
      const dx = sw.x - player.x, dy = sw.y - player.y, d = Math.hypot(dx, dy);
      // In front of you counts most; right beside you counts too.
      const score = d - Math.max(0, (dx * fx + dy * fy) / (d || 1)) * T * 0.6;
      if (d < T * 1.9 && score < bd) { bd = score; best = sw; }
    }
    TownAudio.play("splash");
    splashes.push({ x: player.x + fx * T * 0.9, y: player.y + fy * T * 0.9, t: 0, big: false, mine: true });
    puff(player.x + fx * 14, player.y + fy * 14 + 4, "ripple", 3);
    if (!best) { if (!save.splashTip) { save.splashTip = true; showHint("💦 Splash! Swim up to another swimmer and splash them for a splash fight."); } return; }
    const dx = best.x - player.x, dy = best.y - player.y, d = Math.hypot(dx, dy) || 1;
    best.kx = dx / d * 260; best.ky = dy / d * 260; best.spin = 1.1; best.wait = 2.5;
    setTimeout(() => TownAudio.play("splash"), 120);
    splashes.push({ x: best.x, y: best.y, t: 0, big: true });
    puff(best.x, best.y + 4, "ripple", 6);
    bubble = { npc: best, text: SPLASH_LINES[Math.floor(Math.random() * SPLASH_LINES.length)], until: performance.now() + 3000 };
    save.splashes = (save.splashes || 0) + 1;
    if (save.splashes === 5) { save.stars++; updateHud(); starBurst(player.x, player.y - 30); showHint("🏆 Splash champion! You splashed 5 swimmers. +1 ⭐"); storeSave(); }
    // Sometimes they splash you back.
    if (Math.random() < 0.45) setTimeout(() => {
      if (!player.swimming) return;
      TownAudio.play("splash"); splashes.push({ x: (player.x + best.x) / 2, y: (player.y + best.y) / 2, t: 0, big: false, mine: true }); puff(player.x, player.y + 4, "ripple", 4);
      player.kx = (player.x - best.x) / (Math.hypot(player.x - best.x, player.y - best.y) || 1) * 120; player.ky = (player.y - best.y) / (Math.hypot(player.x - best.x, player.y - best.y) || 1) * 120;
      showHint("💦 They splashed you back!");
    }, 1300);
  }
  function inSwimZone(sw, x, y) {
    if (sw.zone === "sea") return x > SEA_ZONE.x0 && x < SEA_ZONE.x1 && y > SEA_ZONE.y0 - T * 0.3 && y < SEA_ZONE.y1;
    return Math.hypot((x - pond.x) / pond.rx, (y - pond.y) / pond.ry) < 0.72;
  }
  function updateSwimmers(dt) {
    for (const s of splashes) s.t += dt;
    while (splashes.length && splashes[0].t > 1.6) splashes.shift();
    for (const sw of SWIMMERS) {
      if (sw.spin > 0) sw.spin = Math.max(0, sw.spin - dt);
      if (sw.kx || sw.ky) {
        // Pushed by the wave: glide away, slowing down, and never past the buoys or the pond's edge.
        const nx = sw.x + sw.kx * dt, ny = sw.y + sw.ky * dt;
        if (inSwimZone(sw, nx, sw.y)) sw.x = nx; else sw.kx = -sw.kx * 0.3;
        if (inSwimZone(sw, sw.x, ny)) sw.y = ny; else sw.ky = -sw.ky * 0.3;
        const f = Math.exp(-dt * 3.2); sw.kx *= f; sw.ky *= f;
        if (Math.abs(sw.kx) + Math.abs(sw.ky) < 6) { sw.kx = 0; sw.ky = 0; }
        sw.tx = sw.x; sw.ty = sw.y; sw.moving = false; sw.step += dt * 6;
        if (Math.random() < dt * 10) puff(sw.x, sw.y + 6, "ripple");
        continue;
      }
      sw.step += dt * (sw.moving ? 4 : 2);
      const dx = sw.tx - sw.x, dy = sw.ty - sw.y, d = Math.hypot(dx, dy);
      if (d > 3) { const sp = 26 * dt; sw.x += dx / d * Math.min(d, sp); sw.y += dy / d * Math.min(d, sp); sw.moving = true; sw.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0); if (Math.random() < dt * 3) puff(sw.x, sw.y + 6, "ripple"); }
      else { sw.moving = false; sw.wait -= dt; if (sw.wait <= 0) { swimTarget(sw); sw.wait = 1 + Math.random() * 4; } }
    }
  }
  function drawSwimmer(sw, now) {
    let x = sw.x, y = sw.y; const bob = Math.sin(now / 400 + sw.step) * 1.2, s = sw.small ? 0.8 : 1;
    if (sw.spin > 0) { ctx.save(); ctx.translate(x, y); ctx.rotate((1.1 - sw.spin) * Math.PI * 3); x = 0; y = 0; }
    ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.ellipse(x, y + 4, 15 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill();
    // Shoulders and arms doing front crawl (or treading water).
    ctx.fillStyle = sw.shirt; ctx.beginPath(); ctx.ellipse(x, y + 1 + bob, 9 * s, 4 * s, 0, 0, Math.PI * 2); ctx.fill();
    const a = Math.sin(sw.step * 1.6) * (sw.moving ? 9 : 4);
    ctx.fillStyle = sw.skin; ctx.beginPath(); ctx.arc(x - 10 * s, y + bob - a * 0.5, 3 * s, 0, Math.PI * 2); ctx.arc(x + 10 * s, y + bob + a * 0.5, 3 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 5 * s + bob, 7 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = sw.cap || sw.hair; ctx.beginPath(); ctx.arc(x, y - 7 * s + bob, 7.2 * s, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    if (sw.spin > 0) ctx.restore();
  }
  // Park benches (tile positions), shared with the 3D view.
  // Two-seat benches in the park, on pavements and along the beach (tile positions, kept only where they fit).
  const BENCH_SPOTS = [[17, 20], [23, 20], [13.5, 15], [27.5, 15], [19, 11], [23.5, 11], [13.3, 18], [27.6, 18],
    [2, 7], [25, 7], [41, 7], [48.5, 7], [13, 24], [31.5, 24], [44.5, 24], [52.5, 24], [3, 38], [15, 38], [24.5, 38], [33, 38], [45, 38], [57, 38],
    [6, 40.2], [17, 40.2], [30, 40.2], [42, 40.2], [53, 40.2]];
  const BENCHES = [];
  function setupBenches() {
    const ok = v => v === G || v === SAND;
    for (const [bx, by] of BENCH_SPOTS) {
      const cx = (bx + 0.45) * T, cy = (by + 0.5) * T, row = Math.floor(by + 0.5);
      const cols = [Math.floor(cx / T - 0.6), Math.floor(cx / T), Math.floor(cx / T + 0.6)];
      if (!cols.every(c => ok(at(c, row)))) continue;
      if (!ok(at(Math.floor(cx / T), row + 1)) && at(Math.floor(cx / T), row + 1) !== PATH) continue;
      BENCHES.push({ x: cx, y: cy, seats: [-1, 1].map(sd => ({ x: cx + sd * 0.28 * T, y: cy, by: null })) });
    }
  }
  const freeSeat = b => b.seats.findIndex(st => !st.by);
  // Word signs around town (from learn.js): a post on a free lawn tile near each sign's wished-for spot.
  const SIGNS = [];
  function setupSigns() {
    const defs = (window.TownLearn && window.TownLearn.SIGNS) || [];
    const benchTile = new Set(BENCHES.flatMap(b => [-1, 0, 1].map(k => `${Math.floor(b.x / T + k * 0.6)},${Math.floor(b.y / T)}`)));
    const lampTile = new Set();
    for (const r of ROAD_ROWS) for (const c of ROAD_COLS) for (const [lx, ly] of [[c - 1, r - 1], [c + 2, r + 2]]) lampTile.add(`${lx},${ly}`);
    const free = (x, y) => {
      const v = at(x, y);
      if (!(v === G || v === FLOWER || v === SAND) || y >= 43 || benchTile.has(`${x},${y}`) || lampTile.has(`${x},${y}`)) return false;
      if (SIGNS.some(s => Math.abs(s.tx - x) + Math.abs(s.ty - y) < 3)) return false;
      // Keep the pavement next to roads clear: someone stopped by a post right at the kerb makes the cars wait.
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (isRoad(at(x + i, y + j)) || at(x + i, y + j) === PATH || at(x + i, y + j) === DOOR) return false;
      if (PLACES.some(p => Math.abs(p.dx - x) <= 1 && y - p.dy >= 0 && y - p.dy <= 1)) return false;   // keep doors clear
      return true;
    };
    for (const d of defs) {
      let spot = null;
      search: for (let r = 0; r < 4; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        if (free(d.x + i, d.y + j)) { spot = [d.x + i, d.y + j]; break search; }
      }
      if (!spot) continue;
      if (at(spot[0], spot[1]) === FLOWER) put(spot[0], spot[1], G);
      SIGNS.push({ ...d, tx: spot[0], ty: spot[1], x: (spot[0] + 0.5) * T, y: (spot[1] + 0.62) * T });
    }
  }
  const SIGN_R = 4;   // the post is solid: you and the townsfolk walk round it
  const signHit = (x, y) => SIGNS.some(s => Math.hypot(x - s.x, y + 3 - s.y) < R + SIGN_R);
  const nearSign = (d = T * 1.25) => SIGNS.find(s => Math.hypot(player.x - s.x, player.y - s.y) < d) || null;
  function readSign(s, again) {
    if (!save.signs) save.signs = {};
    const first = !save.signs[s.id];
    save.signs[s.id] = true;
    const n = Object.keys(save.signs).length;
    const text = settings.ageIndex <= 1 ? `The sign says ${s.word.toLowerCase()}. ${s.meaning}` : `"${s.word}": ${s.meaning}`;
    showHint(`📖 ${s.icon} ${text}${first ? ` (${n}/${SIGNS.length} signs read)` : ""}`, 4500);
    say(`The sign says: ${s.word.toLowerCase()}. ${s.meaning}`);
    if (first) { TownAudio.play("pop"); puff(s.x, s.y - 36, "spark", 8); storeSave(); }
    else if (again) TownAudio.play("pop");
    window.SunnyRoad && window.SunnyRoad.track("sign", { key: s.id });
  }
  // Round bushes on lawns (shared with the 3D view). Townsfolk walk around them.
  const BUSHES = [], bushSet = new Set();
  function setupBushes() {
    const benchTile = new Set(BENCHES.flatMap(b => [-1, 0, 1].map(k => `${Math.floor(b.x / T + k * 0.6)},${Math.floor(b.y / T)}`)));
    for (let y = 1; y < 39; y++) for (let x = 1; x < W - 1; x++) {
      if (at(x, y) !== G || hash(x, y, 40) > 0.07 || benchTile.has(`${x},${y}`) || benchTile.has(`${x},${y - 1}`)) continue;
      let near = false; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const v = at(x + i, y + j); if (v === PATH || v === DOOR || isRoad(v)) near = true; }
      if (near) continue;
      BUSHES.push([x + 0.5, y + 0.5]); bushSet.add(`${x},${y}`);
    }
  }
  const bushAt = (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T); return bushSet.has(`${tx},${ty}`) && Math.hypot(x - (tx + 0.5) * T, y - (ty + 0.5) * T) < T * 0.48; };
  // Where townsfolk can stand: not in trees, water, buildings, bushes or on the road.
  const npcBad = (x, y) => blocked(x, y) || isRoad(at(Math.floor(x / T), Math.floor((y + 8) / T))) || bushAt(x, y);
  // A straight walk with nothing in the way?
  function clearWalk(x0, y0, x1, y1) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8);
    for (let i = 1; i <= n; i++) if (npcBad(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
    return true;
  }
  // Pick somewhere near home that this person can actually walk to.
  function npcWanderTarget(n) {
    for (let k = 0; k < 12; k++) {
      const tx = n.hx + (Math.random() - 0.5) * T * 5 * (n.range || 1), ty = n.hy + (Math.random() - 0.5) * T * 3 * (n.range || 1);
      if (clearWalk(n.x, n.y, tx, ty)) { n.tx = tx; n.ty = ty; return true; }
    }
    // Nowhere straight from here: head back towards home a little.
    const hx = n.x + (n.hx - n.x) * 0.3, hy = n.y + (n.hy - n.y) * 0.3;
    if (clearWalk(n.x, n.y, hx, hy)) { n.tx = hx; n.ty = hy; return true; }
    n.tx = n.x; n.ty = n.y; return false;
  }
  function sitDown(i) {
    const b = BENCHES[i], k = freeSeat(b);
    if (k < 0) { showHint("🪑 This bench is full. Try another one!"); return; }
    const st = b.seats[k]; st.by = player;
    player.sit = i; player.seat = k; player.x = st.x; player.y = st.y; player.dir = 2; player.yaw = DIR_YAW[2]; player.moving = false; target = null;
    TownAudio.play("sit");
    showHint("🪑 Ahh, a nice rest on the bench. Walk to get up.");
    window.SunnyRoad && window.SunnyRoad.track("sit");
    if (!save.sat) { save.sat = true; save.stars++; updateHud(); starBurst(player.x, player.y - 30); storeSave(); }
  }
  function standUp() { if (player.sit == null) return; const st = BENCHES[player.sit].seats[player.seat]; if (st) st.by = null; player.sit = null; player.y += T * 0.55; }
  // Townsfolk sit down on a free seat for a while, then carry on.
  function npcSit(n) {
    const g = n.benchGoal; n.benchGoal = null;
    const st = BENCHES[g.b].seats[g.k];
    if (st.by && st.by !== n) return;
    st.by = n; n.sit = g.b; n.seat = g.k; n.x = st.x; n.y = st.y; n.dir = 2; n.sitT = 10 + Math.random() * 14; n.moving = false;
  }
  function npcStand(n) { const st = BENCHES[n.sit].seats[n.seat]; if (st && st.by === n) st.by = null; n.sit = null; n.y += T * 0.55; n.tx = n.x; n.ty = n.y; n.wait = 1; }
  function npcPickBench(n) {
    let best = null, bd = T * 9;
    BENCHES.forEach((b, i) => { const k = freeSeat(b), d = Math.hypot(b.x - n.hx, b.y - n.hy); if (k >= 0 && d < bd && !NPCS.some(m => m.benchGoal && m.benchGoal.b === i && m.benchGoal.k === k) && clearWalk(n.x, n.y, b.seats[k].x, b.y + T * 0.55)) { bd = d; best = { b: i, k }; } });
    if (!best) return false;
    const st = BENCHES[best.b].seats[best.k];
    n.benchGoal = best; n.goalT = 25; n.tx = st.x; n.ty = st.y + T * 0.55;
    return true;
  }
  // Ducks on the pond: they paddle around, and swim over when you throw them crumbs.
  const ducks = [0, 1, 2].map(i => ({ i, a: i * 2.1, x: 0, y: 0, ang: 0, quackT: 0 }));
  const feed = { t: 0, x: 0, y: 0 };
  function nearPond() {
    if (!pond) return false;
    const d = Math.hypot((player.x - pond.x) / pond.rx, (player.y - pond.y) / pond.ry);
    return d < 1.0 + T * 1.2 / Math.min(pond.rx, pond.ry);
  }
  function feedDucks() {
    const a = Math.atan2((player.y - pond.y) / pond.ry, (player.x - pond.x) / pond.rx);
    window.SunnyRoad && window.SunnyRoad.track("ducks");
    feed.t = 6; feed.x = pond.x + Math.cos(a) * pond.rx * 0.75; feed.y = pond.y + Math.sin(a) * pond.ry * 0.75;
    player.dir = Math.abs(feed.x - player.x) > Math.abs(feed.y - player.y) ? (feed.x > player.x ? 1 : 3) : (feed.y > player.y ? 2 : 0);
    player.throwT = 0.5;
    TownAudio.play("splash"); setTimeout(() => TownAudio.play("quack"), 700);
    puff(feed.x, feed.y, "ripple", 3);
    showHint("🦆 Quack quack! The ducks love your crumbs.");
    say("Quack quack! The ducks love your crumbs.");
    if (!save.fedDucks) { save.fedDucks = true; save.stars++; updateHud(); starBurst(player.x, player.y - 30); storeSave(); }
  }
  function updateDucks(dt, now) {
    if (!pond) return;
    feed.t = Math.max(0, feed.t - dt);
    for (const d of ducks) {
      let tx, ty;
      if (feed.t > 0) { tx = feed.x + Math.cos(d.i * 2.1) * T * 0.35; ty = feed.y + Math.sin(d.i * 2.1) * T * 0.25; }
      else { d.a += dt * 0.2 * (d.i % 2 ? 1 : -1); tx = pond.x + Math.cos(d.a) * pond.rx * 0.6; ty = pond.y + Math.sin(d.a) * pond.ry * 0.6; }
      if (!d.x) { d.x = tx; d.y = ty; }
      const dx = tx - d.x, dy = ty - d.y, dd = Math.hypot(dx, dy);
      if (dd > 2) { const sp = Math.min(dd, (feed.t > 0 ? 55 : 20) * dt); d.x += dx / dd * sp; d.y += dy / dd * sp; d.ang = Math.atan2(dy, dx); d.moving = true; } else d.moving = false;
      if (feed.t > 0 && dd < 4) { d.peck = Math.sin(now / 120 + d.i) > 0.6; d.quackT -= dt; if (d.quackT <= 0) { d.quackT = 1.5 + Math.random() * 2; if (Math.random() < 0.4) TownAudio.play("quack"); } } else d.peck = false;
    }
  }

  const canvas = document.getElementById("world"), ctx = canvas.getContext("2d");
  let scale = 1, camX = 0, camY = 0, dpr = 1;
  canvas.addEventListener("pointerdown", e => {
    if (panelOpen()) return;
    if (eyesOn() && e.isPrimary) { look.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }; return; }
    tapAt(e);
  });
  canvas.addEventListener("pointermove", e => {
    const d = look.drag; if (!d || d.id !== e.pointerId) return;
    const mx = e.clientX - d.x, my = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(mx) + Math.abs(my);
    if (d.moved > 8) { look.yaw += mx * 0.006; look.pitch = Math.max(-0.6, Math.min(0.5, look.pitch - my * 0.004)); }
  });
  const dragEnd = e => {
    const d = look.drag; if (!d || d.id !== e.pointerId) return;
    look.drag = null;
    if (d.moved <= 8) { if (e.type === "pointerup") tapAt(e); return; }
    // Turn to face where you looked (on foot), so walking forward goes that way.
    if (!player.inCar) { player.yaw += look.yaw; look.yaw = 0; }
  };
  canvas.addEventListener("pointerup", dragEnd); canvas.addEventListener("pointercancel", dragEnd);
  function tapAt(e) {
    let wx = e.clientX / scale + camX, wy = e.clientY / scale + camY;
    if (window.SunnyTown3D && window.SunnyTown3D.active) {
      const hit = window.SunnyTown3D.pick(e.clientX, e.clientY);
      if (!hit) return;
      [wx, wy] = hit;
    }
    // Tapped a person or a building? Walk there and then use it.
    const npc = NPCS.find(n => Math.hypot(n.x - wx, n.y - wy) < T * 0.9);
    if (npc) { target = { x: npc.x, y: npc.y + T * 0.6, then: { npc } }; return; }
    const tx = Math.floor(wx / T), ty = Math.floor(wy / T);
    const place = PLACES.find(p => tx >= p.x && tx < p.x + p.w && ty >= p.y && ty < p.y + p.h);
    if (place) { target = { x: (place.dx + 0.5) * T, y: (place.dy + 1) * T + 14, then: { place } }; return; }
    target = { x: wx, y: wy };
  }

  // ---------- Interaction ----------
  function nearest() {
    const ptx = Math.floor(player.x / T), pty = Math.floor((player.y) / T);
    for (const p of PLACES) {
      if (Math.abs(ptx - p.dx) <= 1 && pty - p.dy >= 0 && pty - p.dy <= 1) return { place: p };
    }
    let best = null, bd = T * 1.6;
    for (const n of NPCS) { const d = Math.hypot(n.x - player.x, n.y - player.y); if (d < bd) { bd = d; best = n; } }
    // A bench right beside you wins over someone further away.
    if (player.sit == null) {
      const bi = BENCHES.findIndex(b => Math.hypot(b.x - player.x, b.y - player.y) < T * 1.1 && freeSeat(b) >= 0);
      if (bi >= 0 && (!best || Math.hypot(BENCHES[bi].x - player.x, BENCHES[bi].y - player.y) < bd)) return { bench: bi };
    }
    if (best && !(nearPond() && bd > T * 0.9)) return { npc: best };
    if (nearPond()) return { pond: true };
    const sg = nearSign();
    if (sg) return { sign: sg };
    return null;
  }

  function act(thing) {
    if (player.swimming && !thing) { splashFight(); return; }
    if (player.inCar && !thing) { showHint("🚗 Get out of the car first (press C or tap Get out)."); return; }
    thing = thing || nearest();
    if (!thing) { if (save.pet && Math.hypot(pet.x - player.x, pet.y - player.y) < T * 2) petTalk(); return; }
    if (player.sit != null && !thing.npc) { standUp(); return; }
    if (thing.place) openPlace(thing.place);
    else if (thing.npc) talk(thing.npc);
    else if (thing.bench != null) sitDown(thing.bench);
    else if (thing.pond) feedDucks();
    else if (thing.sign) readSign(thing.sign, true);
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
    if (!n.dog) window.SunnyRoad && window.SunnyRoad.track("talk", { key: n.name });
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
    window.SunnyRoad && window.SunnyRoad.track("enter", { key: p.id });
    if (!save.visited) save.visited = {};
    if (!save.visited[p.id]) {
      save.visited[p.id] = true; save.stars++; updateHud();
      showHint(`⭐ New place found: ${p.name}! +1 Town Star`);
      starBurst((p.dx + 0.5) * T, p.dy * T);
    }
    placeEl.classList.remove("hidden");
    TownAudio.play("door");
    questEnterPlace(p);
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
    const jobs = [job, ...((window.TownLearn && window.TownLearn.EXTRA[p.id]) || [])].filter(Boolean);
    let spoken = `${p.name}. ${p.text}`;

    if (p.id === "home") homeUI(box, textEl);
    else if (p.id === "bank") bankUI(box);
    else if (p.id === "townhall") questsUI(box);
    else if ((jobs.length || shop) && !isOpen()) {
      const s = el("p", "closed-note");
      s.innerHTML = `<b>🌙 Closed for the night.</b> Shops and jobs open from 7 am to 8 pm. Go home and sleep, then come back in the morning!`;
      box.appendChild(s);
      spoken = `${p.name} is closed for the night. Come back in the morning.`;
    } else {
      for (const j of jobs) {
        const b = el("button", "btn-town job-btn");
        b.innerHTML = `${j.icon} ${j.verb || "Work as"} ${j.title}<small>Earn up to ${pay() * window.TownJobs.ROUNDS + 5} coins · ${j.teach}</small>`;
        if (j.key) b.dataset.job = j.key;
        b.addEventListener("click", () => startJob(p, j));
        box.appendChild(b);
      }
      if (shop) box.appendChild(shopList(p, shop));
      if (!jobs.length && !shop) box.appendChild(el("p", "", "🚧 More to do here is coming soon!"));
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
      const owned = save.owned[it.id] || it.price === 0;
      const using = (it.kind === "shirt" && save.shirt === it.value) || (it.kind === "hat" && save.hat === it.value) || (it.kind === "ride" && save.ride === it.id) || it.kind === "car" || it.kind === "furniture"
        || (it.kind === "pet" && save.pet && save.pet.type === it.value) || (it.kind === "paint" && (save.paint || "#ffd6e0") === it.value);
      row.appendChild(el("span", "shop-icon", it.icon));
      const info = el("span", "shop-info");
      info.appendChild(el("b", "", it.name));
      if (it.note) info.appendChild(el("small", "", it.note));
      row.appendChild(info);
      let b;
      if (it.soon) { b = el("button", "buy", "Soon"); b.disabled = true; }
      else if (owned && it.kind !== "treat") {
        b = el("button", "buy owned", it.kind === "car" || it.kind === "furniture" ? "✓ Yours" : it.kind === "pet" ? (using ? "✓ With you" : "Walk") : using ? "✓ Using" : "Use");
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
    if (it.kind === "petfood") {
      if (!save.pet) { save.coins += it.price; msg = "You don't have a pet yet. Adopt one first!"; }
      else { save.pet.food = Math.min(100, (save.pet.food ?? 100) + 50); pet.hearts = 1.6; TownAudio.play(PET_SOUND[save.pet.type]); msg = `${save.pet.name} munches the food happily! Pets need food and water every day.`; save.fedPet = true; window.SunnyRoad && window.SunnyRoad.track("petfed"); }
    } else if (it.kind === "treat") {
      msg = `Yum! You bought a ${it.name.toLowerCase()} for ${it.price} coins. You have ${save.coins} left.`;
      puff(player.x, player.y - 30, "spark", 10);
    } else {
      save.owned[it.id] = true; equip(it);
      if (it.kind === "car") refreshDriveBtn();
      msg = `You bought the ${it.name.toLowerCase()} for ${it.price} coins. You have ${save.coins} coins left.`;
      if (it.kind === "pet") msg += ` Say hello to ${save.pet.name}! Pets need food, play and love every day.`;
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
    if (it.kind === "pet" && (!save.pet || save.pet.type !== it.value)) { save.pet = { type: it.value, name: { dog: "Biscuit", cat: "Whiskers", bunny: "Hoppy" }[it.value], food: 100 }; petPlace(); }
    if (it.kind === "paint") { save.paint = it.value; repaintHome(it.value); }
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
    if (job.start) job.start();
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
    const fb = el("p", "job-fb");
    // Right or wrong: pay, say why, then the next question.
    const grade = (ok, text, bonus = 0) => {
      if (ok) {
        shift.right++; shift.earned += pay() + bonus;
        window.SunnyRoad && window.SunnyRoad.track("right");
        fb.textContent = (text || pick(["Great job!", "Brilliant!", "You got it!", "Super!"])) + ` +${pay() + bonus} coins`;
        fb.className = "job-fb good";
        TownAudio.play("coin"); window.BrainSound && window.BrainSound.play("correct");
      } else {
        fb.textContent = text || `Not quite. The answer is ${q.answerText}.`;
        fb.className = "job-fb bad";
        window.BrainSound && window.BrainSound.play("wrong");
      }
      say(fb.textContent);
      setTimeout(nextQuestion, ok ? 1300 : (q.render ? 4200 : 2200));
    };
    if (q.render) {   // a hands-on task, like giving change with coins
      const first = q.render(box, grade);
      box.appendChild(fb);
      say(q.prompt);
      (first || box.querySelector("button:not([disabled])") || box).focus();
      return;
    }
    const grid = el("div", "job-choices");
    q.choices.forEach(c => {
      const b = el("button", "choice", c.label);
      b.addEventListener("click", () => {
        grid.querySelectorAll("button").forEach(x => { x.disabled = true; if (x.textContent === q.answerText) x.classList.add("right"); });
        if (!c.ok) b.classList.add("wrong");
        grade(c.ok);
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
    const jk = job.key || p.id, first = !save.jobs[jk];
    save.jobs[jk] = (save.jobs[jk] || 0) + 1;
    if (first) save.stars++;
    updateHud(); storeSave();
    window.SunnyRoad && window.SunnyRoad.track(job.verb === "Take the" ? "lesson" : "shift");
    const box = document.getElementById("place-actions");
    box.innerHTML = "";
    document.getElementById("place-close").classList.remove("hidden");
    document.getElementById("place-title").textContent = `${job.icon} ${job.verb === "Take the" ? "Lesson" : "Shift"} done!`;
    const msg = `You got ${right} out of ${window.TownJobs.ROUNDS} right and earned ${total} coins${perfect ? ", with a 5 coin bonus for a perfect shift" : ""}.${first ? ` You also earned a Town Star for your first ${job.verb === "Take the" ? "lesson" : "shift"} here!` : ""}`;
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
  function updateHud() { coinsEl.textContent = save.coins; starsEl.textContent = save.stars; clockEl.textContent = clockText(); writeBoard(); }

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
    const x = o.x, lift = (o.jumpZ || 0) * 24, sitting = o.sit != null;
    const y = o.y - lift + (sitting ? 3 : 0), bob = o.moving ? Math.abs(Math.sin(o.step)) * (o.running ? -4 : -2.5) : Math.sin(performance.now() / 600 + x) * 0.6;
    ctx.fillStyle = `rgba(0,0,0,${0.25 - lift / 200})`; ctx.beginPath(); ctx.ellipse(x + 2, o.y + 12, 12 - lift / 5, 5 - lift / 12, 0, 0, Math.PI * 2); ctx.fill();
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
    if (o.swimming) {
      drawSwimmer({ ...o, cap: o.hat }, performance.now());
      const ay = o.y - 30 + Math.sin(performance.now() / 250) * 3;
      ctx.fillStyle = "#ffd43b"; ctx.strokeStyle = "#e67700"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 7, ay); ctx.lineTo(x + 7, ay); ctx.lineTo(x, ay + 8); ctx.closePath(); ctx.fill(); ctx.stroke();
      return;
    }
    ctx.save(); ctx.translate(x, o.y + 12); ctx.scale(o.small ? 0.92 : 1.12, o.small ? 0.9 : 1.1); ctx.translate(-x, -(o.y + 12));
    if (o.ride) drawRide(o);
    const sw = o.running ? 6 : 4;
    const leg = o.moving && !o.ride ? Math.sin(o.step) * sw : 0, arm = o.moving && !o.ride ? Math.sin(o.step) * (o.running ? 5 : 3) : (o.throwT > 0 ? -6 : 0);
    // Legs and shoes (tucked up mid-jump, bent when sitting).
    ctx.fillStyle = o.pants || "#364fc7";
    if (sitting) { ctx.fillRect(x - 6, y + 1, 5, 5); ctx.fillRect(x + 1, y + 1, 5, 5); ctx.fillStyle = "#212529"; ctx.fillRect(x - 7, y + 5, 7, 3); ctx.fillRect(x, y + 5, 7, 3); }
    else {
      const tuck = lift > 4 ? 3 : 0;
      ctx.fillRect(x - 6, y + 1, 5, 9 + leg - tuck); ctx.fillRect(x + 1, y + 1, 5, 9 - leg - tuck);
      ctx.fillStyle = "#212529"; ctx.fillRect(x - 7, y + 9 + leg - tuck, 7, 3); ctx.fillRect(x, y + 9 - leg - tuck, 7, 3);
    }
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
    if (o === player && save.bread === 1) { ctx.font = "16px sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "#000"; ctx.fillText("🥖", x + 14, y - 4 + bob); }
    if (o === player) { // a little arrow so kids always find themselves
      const ay = y - 44 + Math.sin(performance.now() / 250) * 3;
      ctx.fillStyle = "#ffd43b"; ctx.strokeStyle = "#e67700"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 7, ay); ctx.lineTo(x + 7, ay); ctx.lineTo(x, ay + 8); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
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

  // ---------- New day: bank interest, bills and hungry pets ----------
  function interestRate() { return settings.ageIndex >= 3 ? 0.05 : 0.1; }
  function newDay() {
    save.day++;
    const lines = [];
    const bank = save.bank || 0;
    if (bank > 0) {
      const gain = Math.max(1, Math.floor(bank * interestRate()));
      save.bank = bank + gain;
      lines.push(`🏦 Your savings grew by ${gain} coin${gain === 1 ? "" : "s"} overnight. That is interest!`);
    }
    if (settings.ageIndex >= 3) { // older players pay a small daily bill
      const bill = 1 + (settings.level || 2);
      if (save.coins >= bill) { save.coins -= bill; lines.push(`💡 You paid ${bill} coins for electricity and water. Grown-ups budget for bills like this.`); }
      else if ((save.bank || 0) >= bill) { save.bank -= bill; lines.push(`💡 Your ${bill} coin bill was paid from your savings. Good thing you saved!`); }
      else lines.push("💡 You couldn't pay today's bill. Try to keep a few coins for bills.");
    }
    if (save.pet) save.pet.food = Math.max(0, (save.pet.food ?? 100) - 25);
    return lines;
  }

  // ---------- Bank ----------
  function bankUI(box) {
    const wrap = el("div", "bank");
    const bal = el("div", "bank-bal");
    bal.innerHTML = `<div><span>👛 Wallet</span><b>${save.coins}</b></div><div><span>🏦 Savings</span><b>${save.bank || 0}</b></div>`;
    wrap.appendChild(bal);
    const move = (amt, toBank) => {
      if (toBank) { amt = Math.min(amt, save.coins); save.coins -= amt; save.bank = (save.bank || 0) + amt; }
      else { amt = Math.min(amt, save.bank || 0); save.bank -= amt; save.coins += amt; }
      if (amt > 0) TownAudio.play("coin");
      if (toBank && amt > 0 && !save.firstSave) { save.firstSave = true; save.stars++; showHint("⭐ Your first savings! +1 Town Star"); starBurst(player.x, player.y - 30); }
      updateHud(); checkGoal(); storeSave(); showPlaceMenu(currentPlace);
    };
    const row1 = el("div", "bank-row"), row2 = el("div", "bank-row");
    [[5, "Save 5"], [10, "Save 10"], [Infinity, "Save all"]].forEach(([a, l]) => { const b = el("button", "btn-town", l); b.disabled = !save.coins; b.onclick = () => move(a, true); row1.appendChild(b); });
    [[5, "Take 5"], [Infinity, "Take all"]].forEach(([a, l]) => { const b = el("button", "btn-town alt", l); b.disabled = !save.bank; b.onclick = () => move(a, false); row2.appendChild(b); });
    wrap.appendChild(row1); wrap.appendChild(row2);
    const rate = interestRate(), next = save.bank ? Math.max(1, Math.floor(save.bank * rate)) : 0;
    const lesson = settings.ageIndex <= 1
      ? "Coins in the bank grow a little bit every night. Wait and watch them grow!"
      : settings.ageIndex <= 2
        ? `The bank adds ${rate * 100}% to your savings every night. That's called interest.`
        : `You earn ${rate * 100}% interest each night. Next morning's interest also earns interest. That's compound interest, and it is why saving early helps!`;
    wrap.appendChild(el("p", "tip", `💡 ${lesson}${next ? ` Tomorrow you'll get +${next}.` : ""}`));
    // Savings goal: pick something, then watch your bank savings fill the jar.
    const goals = goalItems();
    if (goals.length) {
      const g = goals.find(i => i.id === save.goal) || null;
      const gw = el("div", "goal");
      if (g) {
        const have = save.bank || 0, pct = Math.min(100, Math.round(have / g.price * 100)), left = Math.max(0, g.price - have);
        gw.innerHTML = `<b>🎯 Saving for: ${g.icon} ${g.name}</b><div class="goal-bar"><div style="width:${pct}%"></div></div><small>🏦 ${have} of ${g.price} coins saved${left ? ` · ${left} to go` : " · You did it! Take your coins out and buy it."}</small>`;
        const per = pay() * window.TownJobs.ROUNDS;   // about what one job shift earns
        const plan = left === 0 ? "" : settings.ageIndex <= 1
          ? `Only coins in the bank count. ${Math.ceil(left / per)} more job shift${Math.ceil(left / per) > 1 ? "s" : ""} and you're there!`
          : `Only bank savings count, because wallet coins are easy to spend. One job shift earns about ${per} coins, so you need about ${Math.ceil(left / per)} more shift${Math.ceil(left / per) > 1 ? "s" : ""}. Interest helps too!`;
        if (plan) gw.appendChild(el("p", "goal-plan", `🧮 ${plan}`));
      } else gw.innerHTML = "<b>🎯 Pick something to save for:</b>";
      const sel = el("div", "goal-pick");
      goals.forEach(i => { const b = el("button", "chip-town" + (i.id === save.goal ? " on" : ""), `${i.icon} ${i.price}`); b.title = i.name; b.dataset.goal = i.id; b.onclick = () => { save.goal = i.id; storeSave(); showPlaceMenu(currentPlace); }; sel.appendChild(b); });
      gw.appendChild(sel);
      wrap.appendChild(gw);
    }
    box.appendChild(wrap);
  }

  function goalItems() {
    return [...window.TownJobs.SHOPS.garage, ...window.TownJobs.SHOPS.clothes, ...window.TownJobs.SHOPS.home, ...window.TownJobs.SHOPS.pets]
      .filter(i => i.price >= 30 && !(save.owned && save.owned[i.id]));
  }
  // When your bank savings reach the goal: a Town Star and a cheer (once per goal).
  function checkGoal() {
    if (!save.goal || save.goalHit === save.goal) return;
    const g = goalItems().find(i => i.id === save.goal);
    if (!g || (save.bank || 0) < g.price) return;
    save.goalHit = save.goal; save.goalsDone = (save.goalsDone || 0) + 1; save.stars++;
    window.SunnyRoad && window.SunnyRoad.track("goal");
    showHint(`🎯 Goal reached! You saved ${g.price} coins for the ${g.icon} ${g.name}. +1 Town Star. Take the coins out at the bank and buy it!`, 5500);
    say(`Goal reached! You saved enough for the ${g.name}.`);
    starBurst(player.x, player.y - 30); window.BrainConfetti && window.BrainConfetti.small();
    updateHud(); storeSave();
  }

  // ---------- Home ----------
  function homeUI(box, textEl) {
    const sleep = el("button", "btn-town", "😴 Sleep till morning");
    sleep.addEventListener("click", () => {
      const lines = newDay();
      save.minutes = 7 * 60; storeSave(); updateHud(); TownAudio.play("sleep");
      showPlaceMenu(currentPlace);
      const msg = `☀️ Good morning! It is day ${save.day}. Sleeping well helps your brain learn.` + (lines.length ? "\n" + lines.join("\n") : "");
      document.getElementById("place-text").textContent = msg;
      say(msg);
    });
    box.appendChild(sleep);
    const room = el("div", "room");
    const owned = window.TownJobs.SHOPS.home.filter(i => i.kind === "furniture" && save.owned && save.owned[i.id]);
    room.appendChild(el("div", "room-wall", owned.filter(i => ["home-art", "home-books"].includes(i.id)).map(i => i.icon).join(" ") || "🪟"));
    room.appendChild(el("div", "room-floor", owned.filter(i => !["home-art", "home-books"].includes(i.id)).map(i => i.icon).join(" ") + (save.pet ? " " + PET_ICON[save.pet.type] : "")));
    if (!owned.length) room.appendChild(el("small", "", "Your room is empty. Buy furniture below!"));
    box.appendChild(room);
    box.appendChild(shopList(currentPlace, window.TownJobs.SHOPS.home));
  }

  // ---------- Pets ----------
  const PET_ICON = { dog: "🐶", cat: "🐱", bunny: "🐰" };
  const PET_SOUND = { dog: "bark", cat: "meow", bunny: "pop" };
  const pet = { x: 0, y: 0, dir: 2, step: 0, moving: false, hop: 0, hearts: 0 };
  function petPlace() { pet.x = player.x - 26; pet.y = player.y + 6; }
  function updatePet(dt) {
    if (!save.pet) return;
    if (player.inCar) { petPlace(); return; }
    const tx = player.x + (player.dir === 1 ? -30 : player.dir === 3 ? 30 : 0), ty = player.y + (player.dir === 0 ? 28 : player.dir === 2 ? -22 : 4);
    const dx = tx - pet.x, dy = ty - pet.y, d = Math.hypot(dx, dy);
    if (d > T * 8) petPlace();
    else if (d > 14) {
      const sp = Math.min(d * 4, 320) * dt;
      pet.x += dx / d * sp; pet.y += dy / d * sp; pet.moving = true; pet.step += dt * 14;
      pet.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
    } else pet.moving = false;
    pet.hop = Math.max(0, pet.hop - dt);
    pet.hearts = Math.max(0, pet.hearts - dt);
    save.pet.food = Math.max(0, (save.pet.food ?? 100) - dt * 0.12);
  }
  function petTalk() {
    pet.hop = 0.6; pet.hearts = 1.6;
    TownAudio.play(PET_SOUND[save.pet.type]);
    const hungry = save.pet.food < 30;
    showHint(hungry ? `${PET_ICON[save.pet.type]} Your pet is hungry! Buy pet food at the Pet Shop.` : `${PET_ICON[save.pet.type]} ${save.pet.name} loves you! ❤️`);
  }
  function drawPet(now) { if (save.pet && !player.inCar) drawAnimal(pet, save.pet.type, save.pet.food < 30, now); }
  function drawAnimal(pet, t, hungry, now, col0) {
    const x = pet.x, hopY = pet.hop > 0 ? -Math.sin(pet.hop / 0.6 * Math.PI) * 14 : (t === "bunny" && pet.moving ? -Math.abs(Math.sin(pet.step * 0.7)) * 8 : 0), y = pet.y + hopY;
    if (t === "dog") { drawPerson({ ...pet, y, dog: true }); }
    else {
      const s = pet.dir === 3 ? -1 : 1, col = col0 || (t === "cat" ? "#868e96" : "#f8f9fa"), dark = t === "cat" ? "#495057" : "#ffc9c9";
      ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.beginPath(); ctx.ellipse(x, pet.y + 10, 10, 4, 0, 0, Math.PI * 2); ctx.fill();
      if (t === "cat") { ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 9 * s, y + 2); ctx.quadraticCurveTo(x - 18 * s, y - 2, x - 15 * s, y - 12 + Math.sin(now / 300) * 2); ctx.stroke(); }
      else { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x - 10 * s, y + 1, 4, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y + 2, 11, 7, 0, 0, Math.PI * 2); ctx.fill();
      const hx = x + 9 * s;
      ctx.beginPath(); ctx.arc(hx, y - 5, 7, 0, Math.PI * 2); ctx.fill();
      if (t === "cat") { ctx.beginPath(); ctx.moveTo(hx - 6, y - 8); ctx.lineTo(hx - 4, y - 16); ctx.lineTo(hx - 1, y - 10); ctx.moveTo(hx + 6, y - 8); ctx.lineTo(hx + 4, y - 16); ctx.lineTo(hx + 1, y - 10); ctx.fill(); }
      else { ctx.beginPath(); ctx.ellipse(hx - 3, y - 17, 2.6, 8, -0.2, 0, Math.PI * 2); ctx.ellipse(hx + 3, y - 17, 2.6, 8, 0.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(hx - 3, y - 17, 1.2, 5, -0.2, 0, Math.PI * 2); ctx.ellipse(hx + 3, y - 17, 1.2, 5, 0.2, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = "#212529"; ctx.beginPath(); ctx.arc(hx + 2.5 * s, y - 6, 1.4, 0, Math.PI * 2); ctx.arc(hx - 1.5 * s, y - 6, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f783ac"; ctx.beginPath(); ctx.arc(hx + 4 * s, y - 3, 1.3, 0, Math.PI * 2); ctx.fill();
    }
    if (pet.hearts > 0) { ctx.font = "16px sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "#000"; ctx.globalAlpha = Math.min(1, pet.hearts); ctx.fillText("❤️", x, y - 28 - (1.6 - pet.hearts) * 16); ctx.globalAlpha = 1; }
    else if (hungry) {
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x + 12, y - 30, 11, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(x + 4, y - 17, 3, 0, Math.PI * 2); ctx.fill();
      ctx.font = "13px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#000"; ctx.fillText("🦴", x + 12, y - 30); ctx.textBaseline = "alphabetic";
    }
  }
  function repaintHome(color) {
    const home = PLACES.find(p => p.id === "home");
    home.wall = color; home.lights = [];
    const g = mapCanvas.getContext("2d");
    for (let y = home.y - 1; y <= home.y + home.h; y++) for (let x = home.x - 1; x <= home.x + home.w; x++) { const v = at(x, y); drawTile(g, x, y, v === BUILD || v === DOOR ? G : v); }
    drawBuilding(g, home);
    miniBase = null;
  }


  // ---------- Quests ----------
  const LITTER = [[14, 13, "🥤", "Plastic bottle goes in the recycling bin ♻️"], [25, 18, "🍌", "Banana peel goes in the compost 🍂. It turns into soil!"],
    [19, 20.4, "🥫", "Tin can goes in the recycling bin ♻️"], [5, 41, "📰", "Old newspaper can be recycled into new paper ♻️"],
    [13, 42, "🥤", "Plastic in the sea can hurt turtles and fish 🐢"], [27, 40.6, "🍎", "Apple core goes in the compost 🍂"],
    [38, 41.6, "🥫", "Recycling one can saves enough energy to run a TV for 3 hours!"], [50, 42, "📦", "Cardboard boxes can be recycled ♻️"],
    [61, 41, "🧃", "Juice cartons can often be recycled ♻️"]].slice(0, little ? 5 : 9);
  const catPos = little ? [24, 41] : [60, 41.5];
  function fixQuestSpots() { // move litter off trees or water so it can always be reached
    for (const l of LITTER) {
      if (!SOLID.has(at(Math.floor(l[0]), Math.floor(l[1])))) continue;
      outer: for (let r = 1; r < 4; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        const v = at(Math.floor(l[0]) + i, Math.floor(l[1]) + j);
        if (!SOLID.has(v) && !isRoad(v) && v !== DOOR) { l[0] = Math.floor(l[0]) + i; l[1] = Math.floor(l[1]) + j; break outer; }
      }
    }
  }
  const lostCat = { x: catPos[0] * T + 20, y: catPos[1] * T + 20, dir: 3, step: 0, moving: false, hop: 0, hearts: 0 };
  const QUESTS = [
    { id: "friends", icon: "👋", title: "Make friends", desc: "Say hello to people around town.", goal: little ? 3 : 5, progress: () => Object.keys(save.met || {}).length, reward: 8 },
    { id: "explore", icon: "🗺️", title: "Explorer", desc: "Go inside different places.", goal: little ? 5 : 10, progress: () => Object.keys(save.visited || {}).length, reward: 10 },
    { id: "litter", icon: "🧹", title: "Clean-up crew", desc: "Pick up litter in Rainbow Park and on Sunny Beach.", goal: LITTER.length, progress: () => (save.litter || []).length, reward: 12 },
    { id: "cat", icon: "🐈", title: "Lost kitten", desc: "Grandma Rosa's kitten Mittens is lost! Find her and walk her back to Grandma Rosa's house.", goal: 2, progress: () => save.cat || 0, reward: 15, steps: ["Find Mittens", "Take her home"] },
    { id: "bread", icon: "🥖", title: "Bread delivery", desc: "Pick up a loaf at the Bakery and take it to Mr Kim's house.", goal: 2, progress: () => save.bread || 0, reward: 10, steps: ["Go to the Bakery", "Deliver to Mr Kim"] },
    { id: "worker", icon: "💼", title: "Hard worker", desc: "Finish job shifts anywhere in town.", goal: 3, progress: () => Object.values(save.jobs || {}).reduce((a, b) => a + b, 0), reward: 10 },
    { id: "cross", icon: "🚸", title: "Road safety star", desc: "Cross roads using the zebra crossings.", goal: 3, progress: () => save.safeCross || 0, reward: 8 },
    { id: "saver", icon: "🏦", title: "Super saver", desc: "Put coins in your bank savings.", goal: little ? 15 : 50, progress: () => save.bank || 0, reward: 10 },
    { id: "pet", icon: "🐾", title: "Pet carer", desc: "Adopt a pet and feed it at the Pet Shop.", goal: 1, progress: () => save.fedPet ? 1 : 0, reward: 8 },
    { id: "signs", icon: "📖", title: "Sign reader", desc: "Read every word sign around town. Walk up to a sign to read it.", get goal() { return SIGNS.length || 1; }, progress: () => Object.keys(save.signs || {}).length, reward: 10 },
    { id: "lookcross", icon: "👀", title: "Stop, look, listen", desc: "Stop at the kerb next to a zebra crossing, wait and look, then cross.", goal: little ? 3 : 6, progress: () => save.lookCross || 0, reward: 10 },
    { id: "till", icon: "🧾", title: "Cashier", desc: "Work a Cashier shift at the Supermarket and give the right change.", goal: 1, progress: () => (save.jobs || {}).till ? 1 : 0, reward: 8 },
    { id: "lessons", icon: "🎓", title: "Top of the class", desc: "Take all three lessons at the School: road safety, reading signs and weather.", goal: 3, progress: () => Object.keys(save.jobs || {}).filter(k => k.startsWith("lesson-")).length, reward: 12 },
    { id: "goal", icon: "🎯", title: "Saving goal", desc: "Pick a goal at the Bank and save enough coins in your savings to reach it.", goal: 1, progress: () => save.goalsDone || 0, reward: 10 },
    { id: "weather", icon: "🌦️", title: "Weather watcher", desc: "See a sunny, a cloudy and a rainy day in Sunny Town.", goal: 3, progress: () => Object.keys(save.weatherSeen || {}).length, reward: 8 },
    { id: "home", icon: "🛋️", title: "Home sweet home", desc: "Buy furniture for your room.", goal: 3, progress: () => window.TownJobs.SHOPS.home.filter(i => i.kind === "furniture" && (save.owned || {})[i.id]).length, reward: 10 },
  ];
  let questT = 0;
  function updateQuests(dt) {
    // Litter: walk over it to pick it up.
    if (!player.inCar) LITTER.forEach(([lx, ly, icon, fact], i) => {
      if ((save.litter || []).includes(i)) return;
      if (Math.hypot(player.x - (lx * T + 20), player.y - (ly * T + 20)) < 26) {
        (save.litter = save.litter || []).push(i);
        TownAudio.play("pop"); puff(lx * T + 20, ly * T + 10, "spark", 8);
        showHint(`${icon} ${fact} (${save.litter.length}/${LITTER.length})`, 3800);
        storeSave();
        window.SunnyRoad && window.SunnyRoad.track("litter");
      }
    });
    // Lost kitten.
    if (!save.cat && !player.inCar && Math.hypot(player.x - lostCat.x, player.y - lostCat.y) < T * 1.2) {
      save.cat = 1; lostCat.hearts = 1.6; TownAudio.play("meow");
      showHint("🐈 You found Mittens! She will follow you. Take her to Grandma Rosa's house.", 4500);
      say("You found Mittens! Take her home to Grandma Rosa's house.");
      storeSave();
    }
    if (save.cat === 1) { // follow behind you (and your pet)
      const tx = player.x - 40, ty = player.y + 10, dx = tx - lostCat.x, dy = ty - lostCat.y, d = Math.hypot(dx, dy);
      if (d > T * 8 || player.inCar) { lostCat.x = tx; lostCat.y = ty; }
      else if (d > 16) { const sp = Math.min(d * 3.5, 300) * dt; lostCat.x += dx / d * sp; lostCat.y += dy / d * sp; lostCat.moving = true; lostCat.step += dt * 14; lostCat.dir = dx > 0 ? 1 : 3; }
      else lostCat.moving = false;
    }
    lostCat.hearts = Math.max(0, lostCat.hearts - dt);
    // Walk up to a sign you haven't read yet and it reads itself to you.
    if (!player.inCar && !player.swimming) { const sg = nearSign(T * 1.1); if (sg && !(save.signs || {})[sg.id]) readSign(sg); }
    questT -= dt;
    if (questT > 0) return;
    questT = 0.5;
    checkGoal();
    if (!save.questsDone) save.questsDone = {};
    for (const q of QUESTS) {
      if (save.questsDone[q.id] || q.progress() < q.goal) continue;
      save.questsDone[q.id] = true;
      save.coins += q.reward; save.stars += 2;
      updateHud(); storeSave();
      showHint(`🏆 Quest complete: ${q.title}! +${q.reward} coins, +2 Town Stars`, 4500);
      window.SunnyRoad && window.SunnyRoad.quest(q.id, q.title);
      TownAudio.play("star"); window.BrainSound && window.BrainSound.play("levelup");
      window.BrainConfetti && window.BrainConfetti.big();
      say(`Quest complete! ${q.title}.`);
      break;
    }
  }
  function questEnterPlace(p) {
    if (p.id === "bakery" && !save.bread) { save.bread = 1; showHint("🥖 Baker Lily gives you a fresh loaf for Mr Kim. Take it to his house!", 4500); }
    else if (p.id === "kim" && save.bread === 1) { save.bread = 2; showHint("🥖 Mr Kim says thank you for the bread!", 4000); }
    if (p.id === "rosa" && save.cat === 1) { save.cat = 2; showHint("🐈 Grandma Rosa hugs Mittens. Thank you for bringing her home!", 4500); TownAudio.play("meow"); }
  }
  function questsUI(box) {
    const list = el("div", "quests");
    for (const q of QUESTS) {
      const done = (save.questsDone || {})[q.id], prog = Math.min(q.goal, q.progress());
      const row = el("div", "quest" + (done ? " done" : ""));
      row.appendChild(el("span", "q-icon", done ? "✅" : q.icon));
      const info = el("div", "q-info");
      info.appendChild(el("b", "", q.title));
      info.appendChild(el("small", "", q.steps ? (done ? "Done!" : `${q.desc} Next: ${q.steps[prog] || "Done"}`) : q.desc));
      if (!done) { const bar = el("div", "goal-bar"); const fill = el("div"); fill.style.width = `${prog / q.goal * 100}%`; bar.appendChild(fill); info.appendChild(bar); info.appendChild(el("small", "", `${prog} / ${q.goal} · reward 🪙 ${q.reward} + ⭐⭐`)); }
      row.appendChild(info);
      list.appendChild(row);
    }
    box.appendChild(list);
  }
  function openQuests() {
    currentPlace = null; target = null;
    for (const k in keys) keys[k] = false;
    document.getElementById("place-title").textContent = "📜 Quests";
    const done = Object.keys(save.questsDone || {}).length;
    document.getElementById("place-text").textContent = `You have finished ${done} of ${QUESTS.length} quests. Each one gives coins and 2 Town Stars.`;
    const box = document.getElementById("place-actions"); box.innerHTML = "";
    questsUI(box);
    document.getElementById("place-close").classList.remove("hidden");
    placeEl.classList.remove("hidden");
    TownAudio.play("pop");
    document.getElementById("place-close").focus();
  }
  document.getElementById("quests-btn").addEventListener("click", openQuests);
  function drawQuestThings(now) {
    LITTER.forEach(([lx, ly, icon], i) => {
      if ((save.litter || []).includes(i)) return;
      const x = lx * T + 20, y = ly * T + 20;
      ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.ellipse(x, y + 8, 9, 3.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.font = "20px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#000"; ctx.fillText(icon, x, y + Math.sin(now / 400 + i) * 1.5);
      ctx.textBaseline = "alphabetic";
    });
  }

  // ---------- Leaderboard: your Town Stars, saved on this device ----------
  let boardStars = -1;
  function writeBoard() {
    if (!nick || save.stars === boardStars) return;
    boardStars = save.stars;
    const key = `lb:sunny-town_${settings.age}_${settings.level}`;
    try {
      const list = JSON.parse(localStorage.getItem(key) || "[]").filter(e => e.nickname.toLowerCase() !== nick.toLowerCase());
      list.push({ nickname: nick, score: save.stars, t: Date.now() });
      list.sort((a, b) => b.score - a.score || a.t - b.t);
      localStorage.setItem(key, JSON.stringify(list.slice(0, 10)));
      const best = Number(localStorage.getItem("best:sunny-town") || 0);
      if (save.stars > best) localStorage.setItem("best:sunny-town", save.stars);
    } catch {}
  }

  // ---------- Traffic: cars, traffic lights and road safety ----------
  // Sunny Town drives on the left. Eastbound cars use the top lane, westbound the bottom lane,
  // southbound the right-hand lane and northbound the left-hand lane.
  const CAR_L = T * 1.5, CAR_W = T * 0.78;
  const CAR_COLORS = ["#fa5252", "#4dabf7", "#fcc419", "#51cf66", "#cc5de8", "#ff922b", "#f8f9fa", "#20c997"];
  const LIGHT_CYCLE = 18;
  let lightClock = 0;
  function lightFor(axis) {
    const t = lightClock % LIGHT_CYCLE;
    const h = t < 7 ? "green" : t < 9 ? "amber" : "red";
    const v = t >= 9 && t < 16 ? "green" : t >= 16 ? "amber" : "red";
    return axis === "h" ? h : v;
  }
  const cars = [];
  function spawnCars() {
    const perLane = little ? 1 : settings.ageIndex >= 3 ? 3 : 2;
    let ci = 0;
    for (const r of ROAD_ROWS) for (const [lane, dir] of [[r, 1], [r + 1, -1]]) for (let i = 0; i < perLane; i++)
      cars.push({ axis: "h", dir, lane: lane * T + T / 2, pos: (3 + ((i + hash(r, lane, 3)) / perLane) * (W - 6)) * T, v: 0, color: CAR_COLORS[ci++ % CAR_COLORS.length], honk: 0, bus: ci % 7 === 0 });
    for (const c of ROAD_COLS) for (const [lane, dir] of [[c, -1], [c + 1, 1]]) for (let i = 0; i < Math.max(1, perLane - 1); i++)
      cars.push({ axis: "v", dir, lane: lane * T + T / 2, pos: (3 + ((i + hash(c, lane, 4)) / Math.max(1, perLane - 1)) * 31) * T, v: 0, color: CAR_COLORS[ci++ % CAR_COLORS.length], honk: 0 });
    // Nobody starts on top of anybody else, or inside a junction.
    const boxOf = c => { const [x, y] = carXY(c), [hw, hh] = carHalf(c); return [x - hw - 8, y - hh - 8, x + hw + 8, y + hh + 8]; };
    const hits = (a, b2) => a[0] < b2[2] && a[2] > b2[0] && a[1] < b2[3] && a[3] > b2[1];
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      for (let tries = 0; tries < 80; tries++) {
        const bx = boxOf(c), [x, y] = carXY(c);
        if (!inBox(x, y) && !cars.slice(0, i).some(o => hits(bx, boxOf(o)))) break;
        c.pos += c.dir * T * 0.5;
        if (c.axis === "h" ? c.pos > (W - 3) * T || c.pos < 3 * T : c.pos > 34 * T || c.pos < 3 * T) c.pos = c.axis === "h" ? (c.dir > 0 ? 3 * T : (W - 3) * T) : (c.dir > 0 ? 3 * T : 34 * T);
      }
    }
  }
  // A turning car follows a half circle from its lane into the other lane.
  const TURN_R = T / 2;
  function turnXY(tr) { const a = Math.PI * tr.s, k = -Math.cos(a), f = Math.sin(a); return [tr.cx + TURN_R * (tr.nx * k + tr.hx * f), tr.cy + TURN_R * (tr.ny * k + tr.hy * f)]; }
  const carXY = c => c.turn ? turnXY(c.turn) : c.axis === "h" ? [c.pos, c.lane] : [c.lane, c.pos];
  // Where a car must stop for a red light: the near edge of the zebra crossing before each crossroads.
  function stopLines(c) {
    const out = [];
    if (c.axis === "h") for (const col of ROAD_COLS) out.push(c.dir > 0 ? (col - 2) * T - 4 : (col + 4) * T + 4);
    else for (const row of ROAD_ROWS) { if (c.dir > 0 && row - 2 >= 0) out.push((row - 2) * T - 4); if (c.dir < 0 && row + 3 < 38) out.push((row + 4) * T + 4); }
    return out;
  }
  function inBox(px, py) { // inside a crossroads?
    for (const r of ROAD_ROWS) for (const c of ROAD_COLS)
      if (px >= c * T && px < (c + 2) * T && py >= r * T && py < (r + 2) * T) return `${r}:${c}`;
    return null;
  }

  function updateCars(dt) {
    lightClock += dt;
    const maxV = (little ? 70 : 110) * (settings.level === 3 ? 1.15 : 1);
    for (const c of cars) {
      // Cars never leave town: at each gate (and at the beach road) they make a U-turn into the other lane.
      if (c.turn) { driveTurn(c, dt); continue; }
      { const sp = turnSpot(c);
        if (sp && (c.pos - sp.at) * c.dir >= 0) { if (canTurn(c, sp)) { startTurn(c, sp); driveTurn(c, dt); } else { c.v = 0; } continue; } }
      const front = c.pos + c.dir * CAR_L / 2;
      let limit = Infinity; // distance we may still drive
      // Red or amber light ahead?
      const light = lightFor(c.axis);
      if (light !== "green") for (const s of stopLines(c)) {
        const d = (s - front) * c.dir;
        if (d > -2 && d < T * 3 && (light === "red" || d > T * 0.8)) limit = Math.min(limit, d);
      }
      // Any car whose body is in our path: the one ahead in our lane, or one crossing the junction.
      // Lengths count buses, and the town wraps round, so cars never drive through each other.
      const cL = carLen(c);
      // The next junction box ahead of our front bumper, and how far away its edge is.
      let nextBox = null, boxFront = false;
      { const fr = c.pos + c.dir * cL / 2;
        for (const r of ROAD_ROWS) for (const k of ROAD_COLS) {
          const rect = [k * T, r * T, (k + 2) * T, (r + 2) * T];
          const onRoad = c.axis === "h" ? (c.lane > rect[1] && c.lane < rect[3]) : (c.lane > rect[0] && c.lane < rect[2]);
          if (!onRoad) continue;
          const lo = c.axis === "h" ? rect[0] : rect[1], hi = c.axis === "h" ? rect[2] : rect[3];
          if (fr > lo && fr < hi && (c.dir > 0 ? c.pos < lo : c.pos > hi)) boxFront = true;   // nose already in
          const d = c.dir > 0 ? lo - fr : fr - hi;
          if (d > -2 && d < T * 2 && (!nextBox || d < nextBox.d)) nextBox = { d, rect };
        } }
      for (const o of cars) {
        if (o === c) continue;
        if (o.axis === c.axis && !o.turn) {
          if (o.lane !== c.lane) continue;
          const d = (o.pos - c.pos) * c.dir;
          if (d > 0 && d < T * 5) limit = Math.min(limit, d - cL / 2 - carLen(o) / 2 - 10);
          continue;
        }
        const [ox, oy] = carXY(o), [mx, my] = carXY(c);
        // Don't drive into a junction that a crossing car is already in (or is about to take on its green light).
        if (nextBox && !inBox(mx, my) && !boxFront) {
          const [bx0, by0, bx1, by1] = nextBox.rect, [hw, hh] = carHalf(o);
          const oInBox = ox + hw > bx0 && ox - hw < bx1 && oy + hh > by0 && oy - hh < by1;
          const oFront = (o.axis === "h" ? ox : oy) + o.dir * carLen(o) / 2;
          const oEdge = o.axis === "h" ? (o.dir > 0 ? bx0 : bx1) : (o.dir > 0 ? by0 : by1);
          const oDist = (oEdge - oFront) * o.dir;
          const oComing = oDist > -2 && oDist < T * 0.9 && o.v > 20 && lightFor(o.axis) === "green" && lightFor(c.axis) !== "green" && o.lane >= (c.axis === "h" ? bx0 : by0) && o.lane <= (c.axis === "h" ? bx1 : by1);
          if (oInBox || oComing) limit = Math.min(limit, nextBox.d - 14);   // wait a little back, so a car turning round in the junction has room
        }
        // A car making a U-turn ahead of us: wait for it.
        // The whole space its turn sweeps is kept clear (a car only passing close by used to clip its swinging nose).
        if (o.turn) {
          const bb = o.turn.bb, h = c.axis === "h";
          if (c.lane + CAR_W / 2 + 4 > (h ? bb[1] : bb[0]) && c.lane - CAR_W / 2 - 4 < (h ? bb[3] : bb[2])) {
            const near = (c.dir > 0 ? (h ? bb[0] : bb[1]) : (h ? bb[2] : bb[3])) - 4 * c.dir, far = c.dir > 0 ? (h ? bb[2] : bb[3]) : (h ? bb[0] : bb[1]);
            const dNear = (near - c.pos) * c.dir, dFar = (far - c.pos) * c.dir;
            if (dFar > -cL / 2 && dNear < cL / 2 + T * 2.5) limit = Math.min(limit, dNear - cL / 2 - 4);
          }
          continue;
        }
        // Crossing traffic: is the other car's body across our lane, just ahead of us?
        const along = (c.axis === "h" ? ox - mx : oy - my) * c.dir, across = Math.abs(c.axis === "h" ? oy - my : ox - mx);
        if (along <= 0 || along > cL / 2 + T * 2.5 || across > CAR_W / 2 + carLen(o) / 2 + 4) continue;
        if ((inBox(mx, my) || boxFront) && !inBox(ox, oy) && !boxNose(o)) continue;   // we're in the junction first: they wait for us
        // If we block each other, whoever has the green light goes first.
        const back = (o.axis === "h" ? mx - ox : my - oy) * o.dir, backAcross = Math.abs(o.axis === "h" ? my - oy : mx - ox);
        const mutual = back > 0 && back < carLen(o) / 2 + T * 2.5 && backAcross < CAR_W / 2 + cL / 2 + 4;
        if (mutual) {
          // Give way to a car already in the junction; otherwise the green light goes first.
          const meIn = !!inBox(mx, my), oIn = !!inBox(ox, oy);
          if (meIn && !oIn) continue;
          if (meIn === oIn && lightFor(c.axis) === "green" && lightFor(o.axis) !== "green") continue;
        }
        limit = Math.min(limit, along - CAR_W / 2 - cL / 2 - 8);
      }
      // Your car counts too.
      if (player.inCar) {
        const [mx, my] = carXY(c);
        const along = (c.axis === "h" ? player.x - mx : player.y - my) * c.dir, across = Math.abs(c.axis === "h" ? player.y - my : player.x - mx);
        if (along > 0 && along < cL / 2 + T * 2.5 && across < CAR_W + 4) limit = Math.min(limit, along - cL / 2 - CAR_L / 2 - 8);
      }
      // People (and your car) in front: always stop. Cars never bump into anyone.
      const [cx, cy] = carXY(c);
      for (const who of save.pet && !player.inCar ? [player, pet, ...NPCS] : [player, ...NPCS]) {
        const along = (c.axis === "h" ? who.x - cx : who.y - cy) * c.dir, across = Math.abs(c.axis === "h" ? who.y - cy : who.x - cx);
        const width = who === player && player.inCar ? CAR_W : T * 0.75;
        if (along > 0 && along < CAR_L / 2 + T * 2.2 && across < width) {
          limit = Math.min(limit, along - CAR_L / 2 - (who === player && player.inCar ? CAR_L / 2 : 14));
          if (who === player && !player.inCar && c.honk <= 0 && along < CAR_L / 2 + T * 1.6) { c.honk = 4; roadWarning(); }
        }
      }
      c.honk -= dt;
      const want = limit < T * 0.2 ? 0 : Math.min(maxV, limit * 2.2);
      c.v += Math.max(-260 * dt, Math.min(120 * dt, want - c.v));
      if (c.v < 0) c.v = 0;
      c.pos += c.dir * c.v * dt;
    }
  }

  // Where a car turns round: just inside each gate (east, west and north ends), and at the bottom of each side
  // road, just before the beach-road junction. Cars never drive through a gate.
  // The bottom turn used to be made inside the junction (at 36.8 tiles), but a car turning there swings its nose
  // out into the beach road, right where cross traffic stops for the light: the turning car waited for them and
  // they waited for it, for ever, and the whole beach road jammed. Turning before the junction keeps the swing
  // inside the side road (like the turns at the gates).
  const TURN_IN = 2.2 * T;
  const BOTTOM_TURN = (ROAD_ROWS[ROAD_ROWS.length - 1] - 0.85) * T;   // the whole turn stays above the junction
  function turnSpot(c) {
    let lane2, at, cx, cy;
    if (c.axis === "h") {
      lane2 = c.lane + (c.dir > 0 ? T : -T);
      at = c.dir > 0 ? W * T - TURN_IN : TURN_IN;
      cx = at; cy = (c.lane + lane2) / 2;
      return { at, cx, cy, hx: c.dir, hy: 0, nx: 0, ny: Math.sign(lane2 - c.lane), lane2 };
    }
    lane2 = c.lane + (c.dir < 0 ? T : -T);
    at = c.dir < 0 ? TURN_IN : BOTTOM_TURN;
    cx = (c.lane + lane2) / 2; cy = at;
    return { at, cx, cy, hx: 0, hy: c.dir, nx: Math.sign(lane2 - c.lane), ny: 0, lane2 };
  }
  // Only turn when the space is free: nobody else turning here, the other lane clear near the turn,
  // and (in the beach junction) no beach-road car in the way.
  // The box a car sweeps while it turns (worked out from its corners along the half circle).
  function turnBounds(c, sp) {
    const L = carLen(c) / 2, Wd = CAR_W / 2, tr = { s: 0, ...sp };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k <= 20; k++) {
      tr.s = k / 20;
      const [x, y] = turnXY(tr), a = Math.PI * tr.s;
      const fx = tr.nx * Math.sin(a) + tr.hx * Math.cos(a), fy = tr.ny * Math.sin(a) + tr.hy * Math.cos(a);
      for (const [u, v] of [[L, Wd], [L, -Wd], [-L, Wd], [-L, -Wd]]) {
        const px = x + fx * u - fy * v, py = y + fy * u + fx * v;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
    }
    return [x0, y0, x1, y1];
  }
  function canTurn(c, sp) {
    const [bx0, by0, bx1, by1] = turnBounds(c, sp), M = 4;
    const R = T * 1.15;
    for (const o of cars) {
      if (o === c) continue;
      if (o.turn && Math.hypot(o.turn.cx - sp.cx, o.turn.cy - sp.cy) < T) return false;
      if (o.axis === c.axis && o.lane === c.lane && !o.turn && (o.pos - c.pos) * c.dir < 0) continue;   // queued behind us
      const [ox, oy] = carXY(o), [hw, hh] = carHalf(o);
      if (ox + hw > bx0 - M && ox - hw < bx1 + M && oy + hh > by0 - M && oy - hh < by1 + M) return false;
      // A car in the other lane coming up to the turn spot from behind.
      if (o.axis === c.axis && o.lane === sp.lane2 && !o.turn) { const d = (sp.at - o.pos) * -c.dir; if (d > 0 && d < T * 3) return false; }
    }
    if (player.inCar && Math.abs(player.x - sp.cx) < R + CAR_L / 2 && Math.abs(player.y - sp.cy) < R + CAR_L / 2) return false;
    for (const who of [player, ...NPCS]) if (!(who === player && player.inCar) && Math.abs(who.x - sp.cx) < R && Math.abs(who.y - sp.cy) < R) return false;
    return true;
  }
  function startTurn(c, sp) { c.turn = { s: 0, cx: sp.cx, cy: sp.cy, hx: sp.hx, hy: sp.hy, nx: sp.nx, ny: sp.ny, lane2: sp.lane2, bb: turnBounds(c, sp) }; c.v = Math.min(c.v, 40); }
  function driveTurn(c, dt) {
    const tr = c.turn, arc = Math.PI * TURN_R;
    // Stop for anyone stepping into the turning space.
    const [x, y] = carXY(c);
    let blocked = false;
    for (const who of [player, ...NPCS]) { if (who === player && player.inCar) continue; if (Math.hypot(who.x - x, who.y - y) < carLen(c) / 2 + 10) { blocked = true; if (who === player && c.honk <= 0) { c.honk = 4; roadWarning(); } } }
    if (player.inCar && Math.hypot(player.x - x, player.y - y) < carLen(c) / 2 + CAR_L / 2 + 6) blocked = true;
    c.honk -= dt;
    const want = blocked ? 0 : 42;
    c.v += Math.max(-260 * dt, Math.min(90 * dt, want - c.v)); if (c.v < 0) c.v = 0;
    tr.s = Math.min(1, tr.s + c.v * dt / arc);
    if (tr.s >= 1) {
      c.lane = tr.lane2; c.dir = -c.dir; c.pos = c.axis === "h" ? tr.cx : tr.cy; c.turn = null;
    }
  }

  function carHit(x, y, r, rw = 0, rh = 0) { // is a point (with radius), or a box of half-size rw x rh, touching any traffic car?
    for (const c of cars) {
      const [cx, cy] = carXY(c), [hw0, hh0] = carHalf(c);
      const hw = hw0 + r + rw, hh = hh0 + r + rh;
      if (Math.abs(x - cx) < hw && Math.abs(y - cy) < hh) return true;
    }
    return false;
  }
  // Your car's footprint as a box, turned with the car.
  const myCarBox = () => { const c = Math.abs(Math.cos(player.angle)), s2 = Math.abs(Math.sin(player.angle)); return [(CAR_L * c + CAR_W * s2) / 2, (CAR_L * s2 + CAR_W * c) / 2]; };

  // Road safety: friendly warnings, praise for using crossings.
  let warnT = 0, praiseT = 0, lastCross = null;
  function roadWarning() {
    if (warnT > 0) return;
    warnT = 5; TownAudio.play("horn");
    const onCross = at(Math.floor(player.x / T), Math.floor(player.y / T)) === CROSS;
    showHint(onCross ? "🚗 Beep! The cars are stopping for you. Cross quickly and safely." : "🚸 Beep! Roads are for cars. Cross at the zebra stripes and look both ways!", 3500);
    if (!onCross) say("Beep! Cross at the zebra crossing, and look both ways.");
  }
  // Stop, look, listen: wait at the kerb next to a zebra crossing for a second before you step on.
  // Every 3 crossings done that way earn a Town Star (up to 5 stars).
  const kerb = { t: 0, near: false, looked: false, tipT: 0 };
  const LOOK_WAIT = 1.0, CROSS_STARS = 5;
  function atKerb(tx, ty) { return [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([i, j]) => at(tx + i, ty + j) === CROSS); }
  function roadSafety(dt) {
    warnT -= dt; praiseT -= dt; kerb.tipT -= dt;
    player.lookT = Math.max(0, (player.lookT || 0) - dt);
    if (player.inCar) { kerb.t = 0; kerb.near = false; kerb.looked = false; lastCross = null; return; }
    const tx = Math.floor(player.x / T), ty = Math.floor(player.y / T), v = at(tx, ty);
    const onKerb = !isRoad(v) && atKerb(tx, ty);
    if (onKerb) {
      if (!kerb.near && kerb.tipT <= 0 && (save.kerbTips || 0) < 6 && !kerb.looked) {
        kerb.tipT = 25; save.kerbTips = (save.kerbTips || 0) + 1;
        showHint("🛑 Stop at the kerb. Then look left, look right and listen before you cross.", 3800);
      }
      kerb.near = true;
      if (player.moving) kerb.t = 0;
      else if ((kerb.t += dt) >= LOOK_WAIT && !kerb.looked) {
        kerb.looked = true; player.lookT = 1.8; kerb.face = player.dir;
        showHint("👀 Look left… look right… listen… All clear? Now cross on the zebra!", 3200);
        TownAudio.play("pop");
      }
      // Turn to look one way, then the other, then back.
      if (player.lookT > 0 && !player.moving && !eyesOn()) {
        const ax = kerb.face === 0 || kerb.face === 2, side = player.lookT > 1.2 ? 0 : player.lookT > 0.6 ? 1 : player.lookT > 0.15 ? 0 : -1;
        player.dir = side < 0 ? kerb.face : ax ? (side ? 1 : 3) : (side ? 2 : 0);
        player.yaw = DIR_YAW[player.dir];
      }
    } else if (v !== CROSS && !isRoad(v)) { kerb.near = false; kerb.t = 0; kerb.looked = false; }
    if (v === CROSS && !lastCross) lastCross = { x: player.x, y: player.y, looked: kerb.looked };
    if (v !== CROSS && v !== ROAD && lastCross) {
      if (Math.hypot(player.x - lastCross.x, player.y - lastCross.y) > T * 1.5) crossedSafely(lastCross.looked);
      lastCross = null;
      kerb.looked = false; kerb.t = 0;
    }
    if (v !== CROSS && v !== ROAD) lastCross = null;
  }
  function crossedSafely(looked) {
    save.safeCross = (save.safeCross || 0) + 1;
    window.SunnyRoad && window.SunnyRoad.track("cross");
    if (looked) window.SunnyRoad && window.SunnyRoad.track("look");
    let star = false;
    if (looked) {
      save.lookCross = (save.lookCross || 0) + 1;
      if (save.lookCross % 3 === 0 && (save.crossStars || 0) < CROSS_STARS) { save.crossStars = (save.crossStars || 0) + 1; save.stars++; star = true; }
    }
    if (star) { showHint(`⭐ Stop, look, listen, cross! Super safe. +1 Town Star (${save.crossStars}/${CROSS_STARS})`, 4000); starBurst(player.x, player.y - 30); say("Super safe crossing! You stopped and looked first."); }
    else if (save.safeCross === 1) { save.stars++; showHint("⭐ Safe crossing! You used the zebra crossing. +1 Town Star"); starBurst(player.x, player.y - 30); }
    else if (looked) { showHint(`👍 You stopped and looked first. ${3 - save.lookCross % 3} more like that for a star!`, 3000); TownAudio.play("pop"); }
    else if (praiseT <= 0) { praiseT = 20; showHint("👍 Safe crossing! Next time stop at the kerb and look both ways first.", 3200); TownAudio.play("pop"); }
    updateHud(); storeSave();
  }

  // ---------- Your own car ----------
  const isDrivable = v => v === ROAD || v === CROSS;
  function canDrive(x, y) {
    const [bw, bh] = myCarBox();
    for (const [ox, oy] of [[0, 0], [-bw, -bh], [bw, -bh], [-bw, bh], [bw, bh], [-bw, 0], [bw, 0], [0, -bh], [0, bh]]) {
      const px = x + ox * 0.9, py = y + oy * 0.9;
      if (!inMap(px, py) || !isDrivable(at(Math.floor(px / T), Math.floor(py / T)))) return false;
    }
    return !carHit(x, y, 3, bw, bh);
  }
  const driveBtn = document.getElementById("drive");
  function refreshDriveBtn() {
    const has = save.owned && save.owned["ride-car"];
    driveBtn.classList.toggle("hidden", !has);
    driveBtn.textContent = player.inCar ? "🚶 Get out" : "🚗 Drive";
  }
  function toggleCar() {
    if (player.swimming) { showHint("🏊 Swim back to the beach first, then you can drive."); return; }
    if (!(save.owned && save.owned["ride-car"])) return;
    if (player.inCar) {
      // Step out onto the nearest pavement or grass.
      let best = null, bd = Infinity;
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
        const tx = Math.floor(player.x / T) + i, ty = Math.floor(player.y / T) + j, v = at(tx, ty);
        if (isDrivable(v) || SOLID.has(v) || v === DOOR) continue;
        const px = tx * T + T / 2, py = ty * T + T / 2, d = Math.hypot(px - player.x, py - player.y);
        if (d < bd) { bd = d; best = [px, py]; }
      }
      if (!best) { showHint("Drive to the side of the road first, then get out."); return; }
      player.inCar = false; [player.x, player.y] = best; TownAudio.play("doorOut");
      showHint("🅿️ You parked your car. Tap 🚗 Drive any time next to a road.");
    } else {
      let best = null, bd = T * 3;
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
        const tx = Math.floor(player.x / T) + i, ty = Math.floor(player.y / T) + j;
        if (!isDrivable(at(tx, ty)) || inBox(tx * T + T / 2, ty * T + T / 2)) continue;
        const px = tx * T + T / 2, py = ty * T + T / 2, d = Math.hypot(px - player.x, py - player.y);
        const ax = ROAD_ROWS.some(r => ty === r || ty === r + 1) ? "h" : "v";
        if (!player.inCar) player.angle = ax === "h" ? 0 : Math.PI / 2;
        if (d < bd && canDrive(px, py)) { bd = d; best = [px, py, ax]; }
      }
      if (!best) { showHint("🚗 Walk next to a road to get in your car."); return; }
      player.inCar = true; player.x = best[0]; player.y = best[1];
      player.angle = best[2] === "h" ? 0 : Math.PI / 2; player.carV = 0;
      TownAudio.play("door"); TownAudio.play("horn");
      showHint(settings.ageIndex <= 1 ? "🚦 Stop at red lights. Go on green!" : "🚦 Drive on the left, stop at red lights and give way at zebra crossings.", 4000);
    }
    target = null;
    refreshDriveBtn(); storeSave();
  }
  driveBtn.addEventListener("click", toggleCar);

  let boxKey = null, waitedAt = null, stillT = 0, redPenaltyT = 0;
  function drive(dt, dx, dy) {
    const len = Math.hypot(dx, dy);
    const maxV = (little ? 190 : 240) * (settings.level === 1 ? 0.9 : 1);
    player.carV = player.carV || 0;
    if (len > 0.1) {
      const want = Math.atan2(dy, dx);
      let da = want - player.angle; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
      player.angle += Math.max(-7 * dt, Math.min(7 * dt, da));
      player.carV = Math.min(maxV * Math.min(1, len), player.carV + 300 * dt);
    } else player.carV = Math.max(0, player.carV - 420 * dt);
    const vx = Math.cos(player.angle) * player.carV * dt, vy = Math.sin(player.angle) * player.carV * dt;
    let moved = false;
    if (vx && canDrive(player.x + vx, player.y)) { player.x += vx; moved = true; }
    if (vy && canDrive(player.x, player.y + vy)) { player.y += vy; moved = true; }
    if (!moved && player.carV > 60) { TownAudio.play("bump"); player.carV = 0; }
    player.moving = moved && player.carV > 5;
    engineHum(player.carV / maxV);
    redPenaltyT -= dt;

    // Traffic light lessons.
    const key = inBox(player.x, player.y);
    const axis = Math.abs(Math.cos(player.angle)) > Math.abs(Math.sin(player.angle)) ? "h" : "v";
    if (!player.moving) {
      stillT += dt;
      if (stillT > 0.8) for (const r of ROAD_ROWS) for (const c of ROAD_COLS) {
        const cx = (c + 1) * T, cy = (r + 1) * T;
        if (Math.hypot(player.x - cx, player.y - cy) < T * 6 && lightFor(axis) === "red") waitedAt = `${r}:${c}`;
      }
    } else stillT = 0;
    if (key && key !== boxKey) {
      const light = lightFor(axis);
      if (light === "red" && redPenaltyT <= 0) {
        redPenaltyT = 6; TownAudio.play("wrong");
        showHint("🔴 Oops, that was a red light! Red means STOP. Wait for green next time.", 4000);
        say("Red means stop. Wait for the green light.");
      } else if (light === "green" && waitedAt === key) {
        save.coins += 2; save.safeDrive = (save.safeDrive || 0) + 1;
        TownAudio.play("coin"); puff(player.x, player.y - 20, "spark", 12);
        if (save.safeDrive === 1) { save.stars++; showHint("⭐ Super safe driving! You waited for green. +1 Town Star, +2 coins"); }
        else showHint("🟢 You waited for green. Safe driving! +2 coins");
        updateHud(); storeSave();
      }
      waitedAt = null;
    }
    boxKey = key;
  }
  function engineHum(k) { if (window.TownAudio.engine) window.TownAudio.engine(player.inCar ? k : -1); }

  function drawCarShape(x, y, angle, color, opts = {}) {
    const L = opts.bus ? CAR_L * 1.35 : CAR_L, Wd = CAR_W;
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.fillStyle = "rgba(0,0,0,.25)"; roundRect(ctx, -L / 2 + 4, -Wd / 2 + 5, L, Wd, 9); ctx.fill();
    const g = ctx.createLinearGradient(0, -Wd / 2, 0, Wd / 2); g.addColorStop(0, shade(color, 0.12)); g.addColorStop(1, shade(color, -0.15));
    ctx.fillStyle = g; roundRect(ctx, -L / 2, -Wd / 2, L, Wd, 9); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 1.5; ctx.stroke();
    // Windows: front screen, roof, back screen.
    ctx.fillStyle = "#1c2a3a";
    roundRect(ctx, L / 2 - 20, -Wd / 2 + 5, 10, Wd - 10, 3); ctx.fill();
    roundRect(ctx, -L / 2 + 8, -Wd / 2 + 6, 8, Wd - 12, 3); ctx.fill();
    ctx.fillStyle = shade(color, 0.2); roundRect(ctx, -L / 2 + 18, -Wd / 2 + 5, L - 40, Wd - 10, 4); ctx.fill();
    if (opts.bus) { ctx.fillStyle = "#a5d8ff"; for (let i = 0; i < 4; i++) ctx.fillRect(-L / 2 + 20 + i * 11, -Wd / 2 + 1, 8, 3), ctx.fillRect(-L / 2 + 20 + i * 11, Wd / 2 - 4, 8, 3); }
    ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(L / 2 - 18, -Wd / 2 + 7, 3, Wd - 14);
    // Lights.
    ctx.fillStyle = "#fff9db"; ctx.fillRect(L / 2 - 3, -Wd / 2 + 3, 3, 6); ctx.fillRect(L / 2 - 3, Wd / 2 - 9, 3, 6);
    ctx.fillStyle = opts.braking ? "#ff0000" : "#c92a2a"; ctx.fillRect(-L / 2, -Wd / 2 + 3, 3, 6); ctx.fillRect(-L / 2, Wd / 2 - 9, 3, 6);
    if (opts.driver) { ctx.fillStyle = player.skin; ctx.beginPath(); ctx.arc(-2, 0, 7, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = player.hat || player.hair; ctx.beginPath(); ctx.arc(-4, 0, 6, Math.PI / 2, Math.PI * 1.5); ctx.fill(); }
    ctx.restore();
    if (opts.night > 0) { // headlight beams
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.translate(x, y); ctx.rotate(angle);
      const gr = ctx.createLinearGradient(L / 2, 0, L / 2 + 90, 0); gr.addColorStop(0, `rgba(255,240,180,${opts.night * 0.7})`); gr.addColorStop(1, "rgba(255,240,180,0)");
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(L / 2, -Wd / 2 + 4); ctx.lineTo(L / 2 + 90, -Wd); ctx.lineTo(L / 2 + 90, Wd); ctx.lineTo(L / 2, Wd / 2 - 4); ctx.fill();
      ctx.restore();
    }
  }
  function carLen(c) { return c.bus ? CAR_L * 1.35 : CAR_L; }
  const carHalf = c => c.turn ? [carLen(c) / 2, carLen(c) / 2] : c.axis === "h" ? [carLen(c) / 2, CAR_W / 2] : [CAR_W / 2, carLen(c) / 2];
  function boxNose(c) { if (c.turn) return true; const [x, y] = carXY(c), f = c.dir * carLen(c) / 2; return !!(c.axis === "h" ? inBox(x + f, y) : inBox(x, y + f)); }
  function carAngle(c) { if (c.turn) { const a = Math.PI * c.turn.s, t = c.turn; return Math.atan2(t.ny * Math.sin(a) + t.hy * Math.cos(a), t.nx * Math.sin(a) + t.hx * Math.cos(a)); } return c.axis === "h" ? (c.dir > 0 ? 0 : Math.PI) : (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2); }

  function drawTrafficLights() {
    for (const r of ROAD_ROWS) for (const c of ROAD_COLS) {
      // One light beside each way into the crossroads, on the kerb.
      const spots = [
        ["h", (c - 2) * T - 6, r * T - 6], ["h", (c + 4) * T + 6, (r + 2) * T + 6],
        ["v", (c + 2) * T + 6, (r - 2) * T - 6], ["v", c * T - 6, (r + 4) * T + 6],
      ];
      for (const [axis, x, y] of spots) {
        if (x < camX - 40 || x > camX + innerWidth / scale + 40 || y < camY - 60 || y > camY + innerHeight / scale + 40) continue;
        if (axis === "v" && r === 36 && y > 38 * T) continue;
        const s = lightFor(axis);
        ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(x + 3, y + 3, 5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#495057"; ctx.fillRect(x - 1.5, y - 22, 3, 24);
        ctx.fillStyle = "#212529"; roundRect(ctx, x - 6, y - 48, 12, 30, 4); ctx.fill();
        [["red", "#fa5252"], ["amber", "#fcc419"], ["green", "#51cf66"]].forEach(([n, col], i) => {
          ctx.fillStyle = s === n ? col : "#343a40";
          ctx.beginPath(); ctx.arc(x, y - 43 + i * 10, 3.6, 0, Math.PI * 2); ctx.fill();
          if (s === n) { ctx.fillStyle = col + "55"; ctx.beginPath(); ctx.arc(x, y - 43 + i * 10, 7, 0, Math.PI * 2); ctx.fill(); }
        });
      }
    }
  }

  // ---------- Main loop ----------
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
    scale = Math.max(0.65, Math.min(1.3, Math.min(innerWidth, innerHeight) / (11 * T)));
  }
  addEventListener("resize", resize);

  let last = performance.now(), saveTimer = 0, bumpT = 0, eyesUI = null;
  const eyesBtn = document.getElementById("eyes-btn");
  function syncEyesUI() {
    const on3d = !!(window.SunnyTown3D && window.SunnyTown3D.active), st = `${on3d}:${eyesPref}:${eyesOn()}`;
    if (st === eyesUI) return; eyesUI = st;
    document.body.classList.toggle("eyes-mode", eyesOn());
    if (eyesBtn) { eyesBtn.classList.toggle("hidden", !on3d); eyesBtn.textContent = eyesPref ? "🛰️ Sky" : "👁️ Eyes"; eyesBtn.setAttribute("aria-pressed", String(eyesPref)); }
  }
  eyesBtn?.addEventListener("click", () => { setEyes(!eyesPref); canvas.focus(); });
  for (const [id, dir] of [["look-left", "left"], ["look-back", "back"], ["look-right", "right"]]) {
    const b = document.getElementById(id); if (!b) continue;
    const on = e => { e.preventDefault(); look.btn = dir; b.classList.add("on"); }, off = () => { if (look.btn === dir) look.btn = null; b.classList.remove("on"); };
    b.addEventListener("pointerdown", on); b.addEventListener("pointerup", off); b.addEventListener("pointerleave", off); b.addEventListener("pointercancel", off);
  }
  // Frame-rate cap: draw at most the chosen frames a second (Auto, 30, 45 or 60), even on 120/144 Hz screens.
  // Only 5 a second while the menu covers the town, and 20 (battery saver 15) when nobody has touched the keys,
  // mouse or screen for 10 seconds. Fewer frames = a cooler, quieter laptop and longer battery.
  let nextDraw = 0, lastInput = performance.now(), idleNow = false;
  for (const ev of ["keydown", "pointerdown", "pointermove", "wheel", "touchstart"]) addEventListener(ev, () => { lastInput = performance.now(); }, { passive: true });
  function frame(now) {
    const G = window.SunnyTownGfx;
    const menuUp = !welcomeEl.classList.contains("hidden") || document.hidden;
    const idle = !menuUp && !camFocus.on && !target && now - lastInput > 10000;
    idleNow = menuUp || idle;
    const gap = 1000 / (menuUp ? 5 : idle ? (G && G.saver() ? 15 : 20) : (G ? G.fps() : 60));
    if (now < nextDraw - 2) { requestAnimationFrame(frame); return; }
    nextDraw = now - nextDraw > gap ? now + gap : nextDraw + gap;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (camFocus.on) { for (const k in keys) keys[k] = false; target = null; stick.x = 0; stick.y = 0; }
    syncEyesUI();
    if (!panelOpen()) update(dt);
    draw(now);
    requestAnimationFrame(frame);
  }

  function update(dt) {
    const wantRun = (keys.shift || runToggle) && !player.ride && !player.inCar;
    const speed = (little ? 150 : 170) * (player.speedBoost || 1) * (wantRun ? 1.75 : 1) * (player.swimming ? 0.55 : 1) * dt;
    // Jumping: a short hop up and back down.
    if (player.jump > 0) { player.jump = Math.max(0, player.jump - dt); player.jumpZ = Math.sin(Math.PI * (1 - player.jump / JUMP_T)); if (player.jump === 0) { player.jumpZ = 0; TownAudio.play("land"); puff(player.x, player.y + 11, "dust", 3); } }
    player.throwT = Math.max(0, (player.throwT || 0) - dt);
    // Swimming when you are in the water.
    const inWater = !player.inCar && at(Math.floor(player.x / T), Math.floor(player.y / T)) === WATER && (player.y > 40 * T || inPond(player.x, player.y));
    if (inWater !== !!player.swimming) {
      player.swimming = inWater;
      TownAudio.play("splash"); puff(player.x, player.y + 4, "ripple", 4);
      if (inWater) {
        player.jump = 0; player.jumpZ = 0;
        showHint(player.y > 40 * T ? "🏊 You're swimming! Stay inside the buoys where the lifeguard can see you." : "🏊 Splash! You're swimming in the pond. Say hello to the ducks!");
        window.SunnyRoad && window.SunnyRoad.track("swim");
        if (!save.swam) { save.swam = true; save.stars++; updateHud(); starBurst(player.x, player.y - 30); storeSave(); }
      }
    }
    updateDucks(dt, performance.now());
    updateSwimmers(dt);
    // A splash back pushes you a little (through the normal movement, so walls, buoys and the pond edge still stop you).
    if (player.kx || player.ky) {
      if (player.swimming && !player.inCar) { const d = player.dir; moveBy(player, player.kx * dt, player.ky * dt); player.dir = d; }
      const f = Math.exp(-dt * 4); player.kx *= f; player.ky *= f;
      if (!player.swimming || Math.abs(player.kx) + Math.abs(player.ky) < 5) { player.kx = 0; player.ky = 0; }
    }
    let dx = (keys.arrowright || keys.d ? 1 : 0) - (keys.arrowleft || keys.a ? 1 : 0) + stick.x;
    let dy = (keys.arrowdown || keys.s ? 1 : 0) - (keys.arrowup || keys.w ? 1 : 0) + stick.y;
    // Eyes view: up/down walk forward and back, left/right turn (like looking through your own eyes).
    const fp = eyesOn();
    if (fp && (dx || dy)) {
      const fwd = Math.max(-1, Math.min(1, -dy)), turn = Math.max(-1, Math.min(1, dx));
      if (player.inCar) {
        if (player.carV > 8) player.angle += turn * dt * 1.9;
        player.yaw = player.angle;
        dx = fwd > 0.1 ? Math.cos(player.angle) * fwd : 0; dy = fwd > 0.1 ? Math.sin(player.angle) * fwd : 0;
      } else {
        player.yaw += turn * dt * 2.4;
        dx = Math.cos(player.yaw) * fwd; dy = Math.sin(player.yaw) * fwd;
        if (!fwd) { player.dir = [1, 2, 3, 0][((Math.round(player.yaw / (Math.PI / 2)) % 4) + 4) % 4]; }
      }
      target = null;
    }
    // Glance left, right or behind (hold Q / R / B or the buttons); otherwise ease back to straight ahead while moving.
    { const hold = keys.q || look.btn === "left" ? -Math.PI / 2 : keys.r || look.btn === "right" ? Math.PI / 2 : keys.b || look.btn === "back" ? Math.PI : null;
      const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));   // turn the short way round
      look.yaw = wrap(look.yaw);
      if (hold !== null) look.yaw += wrap(hold - look.yaw) * Math.min(1, dt * 9);
      else if (!look.drag && (player.moving || look.btnWas)) { look.yaw += (0 - look.yaw) * Math.min(1, dt * (look.btnWas ? 9 : 2.5)); look.pitch += (0 - look.pitch) * Math.min(1, dt * 2); if (Math.abs(look.yaw) < 0.01) look.btnWas = false; }
      if (hold !== null) look.btnWas = true; }
    if (!dx && !dy && target) {
      const tx = target.x - player.x, ty = target.y - player.y, d = Math.hypot(tx, ty);
      if (d < 6) { const then = target.then; target = null; if (then) act(then); }
      else { dx = tx / d; dy = ty / d; }
    }
    const len = Math.hypot(dx, dy);
    updateCars(dt);
    roadSafety(dt);
    if (player.inCar) { drive(dt, dx, dy); if (target && Math.hypot(target.x - player.x, target.y - player.y) < 20) target = null; }
    else if (len > 0.1) {
      engineHum(-1);
      if (player.sit != null) standUp();
      const k = Math.min(1, len) / len;
      const moved = moveBy(player, dx * k * speed, dy * k * speed);
      player.moving = moved;
      if (!fp || target) player.yaw = Math.atan2(dy, dx);
      player.running = moved && wantRun;
      if (moved) {
        const before = Math.floor(player.step / Math.PI);
        player.step += dt * (wantRun ? 20 : 14);
        if (Math.floor(player.step / Math.PI) !== before) {
          const v = at(Math.floor(player.x / T), Math.floor((player.y + 8) / T));
          if (player.swimming) { if (Math.random() < 0.35) TownAudio.play("splash"); puff(player.x, player.y + 4, "ripple"); }
          else {
            TownAudio.step(isRoad(v) ? "road" : v === SAND ? "sand" : v === PATH ? "path" : v === FIELD ? "field" : "grass");
            if (v === SAND || v === PATH || v === FIELD || wantRun) puff(player.x, player.y + 11, "dust");
          }
        }
      } else if (!target && len > 0.5) {
        bumpT -= dt; if (bumpT <= 0) { bumpT = 0.6; TownAudio.play("bump"); }
      }
      if (!moved && target) target = null;
      // Walk into a door to go inside.
      const tx = Math.floor(player.x / T), ty = Math.floor((player.y - 6) / T);
      if (at(tx, ty) === DOOR && dy < 0) { const p = PLACES.find(q => q.dx === tx && q.dy === ty); if (p) openPlace(p); }
    } else { player.moving = false; player.running = false; }

    // Townsfolk wander gently near home.
    for (const n of NPCS) {
      if (bubble && bubble.npc === n) { n.moving = false; continue; }
      if (n.sit != null) { n.moving = false; n.sitT -= dt; if (n.sitT <= 0) npcStand(n); continue; }
      if (n.benchGoal) { n.goalT -= dt; if (n.goalT <= 0) n.benchGoal = null; else if (Math.hypot(n.tx - n.x, n.ty - n.y) <= 3) { npcSit(n); continue; } }
      n.wait -= dt;
      const ddx = n.tx - n.x, ddy = n.ty - n.y, d = Math.hypot(ddx, ddy);
      if (d > 3 && n.wait <= 0) {
        const s = (n.dog ? 70 : 45) * dt;
        const moved = moveBy(n, ddx / d * s, ddy / d * s);
        n.moving = moved; n.step += dt * 10;
        if (!moved) { n.benchGoal = null; npcWanderTarget(n); n.wait = 0.4 + Math.random(); }
      } else {
        n.moving = false;
        if (n.wait <= 0 && !n.dog && !n.benchGoal && Math.random() < 0.3 && npcPickBench(n)) n.wait = 0;
        else if (n.wait <= 0) {
          npcWanderTarget(n);
          n.wait = 1.5 + Math.random() * 3;
        }
      }
    }

    updateEffects(dt, innerWidth / scale, innerHeight / scale);
    updateWeather(dt);
    // Background sounds depend on where you are and the time of day.
    const ptx = player.x / T, pty = player.y / T;
    const nearR = (cx, cy, r) => Math.max(0, 1 - Math.hypot(ptx - cx, pty - cy) / r);
    TownAudio.ambience(dt, {
      beach: Math.max(0, Math.min(1, (pty - 33) / 9)),
      park: nearR(21, 16, 12), farm: nearR(57, 30, 10),
      road: isRoad(at(Math.floor(ptx), Math.floor(pty))) ? 1 : 0, nightAmt: nightAlpha() / 0.55, rain: weather.rain,
    });
    save.minutes += dt * 2; // one game minute every half second
    if (save.minutes >= 1440) { save.minutes -= 1440; const lines = newDay(); if (lines.length) showHint(lines[0], 5000); }
    updatePet(dt);
    updateQuests(dt);

    if (bubble && performance.now() > bubble.until) bubble = null;
    const near = player.inCar ? null : nearest();
    const actBtn = document.getElementById("act");
    actBtn.classList.toggle("ready", !!near);
    const press = touchMode ? "Tap ✋" : "Press E";
    const text = near ? (near.place ? `${press} to go into ${near.place.name}` : near.npc ? `${press} to talk to ${near.npc.dog ? "the puppy" : near.npc.name}`
      : near.bench != null ? `${press} to sit on the bench 🪑` : near.sign ? `${press} to read the sign 📖` : `${press} to feed the ducks 🦆`) : player.sit != null ? "Walk or jump to get up" : "";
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

  // ---------- Weather: sunny, cloudy or rainy ----------
  // Auto (the default) picks the weather for every 4 hours of town time; the menu can fix it to one kind.
  const WEATHER_KEY = "town:weather", WEATHERS = ["sunny", "cloudy", "rainy"];
  let weatherPref = (() => { try { const v = localStorage.getItem(WEATHER_KEY); return v === "auto" || WEATHERS.includes(v) ? v : "auto"; } catch (e) { return "auto"; } })();
  const weather = { kind: null, rain: 0, cloud: 0, rainbow: 0, news: {} };
  function autoWeather() {
    const h = hash(save.day || 1, Math.floor((save.minutes % 1440) / 240), 77);
    return h < 0.5 ? "sunny" : h < 0.78 ? "cloudy" : "rainy";
  }
  const WEATHER_FACTS = {
    rainy: ["🌧️ It's raining! Rain is water falling from the clouds. Everyone puts up an umbrella.",
      "🌧️ Rain fills the rivers and the pond, and helps plants and farm crops grow.",
      "🌧️ Wet roads are slippery, so cars need longer to stop. Take extra care when you cross!",
      "🦆 The ducks love the rain. Water rolls off their oily feathers!"],
    cloudy: ["☁️ Clouds are made of billions of tiny water drops floating in the air.",
      "☁️ Grey clouds are thick and full of water. Rain might be coming!",
      "☁️ Warm air carries water vapour up high, where it cools and turns into clouds. That's condensation."],
    sunny: ["☀️ The sun is out! Wear a hat and sun cream, and drink lots of water.",
      "☀️ The sun warms the sea. Water rises into the air and makes new clouds. That's the water cycle!",
      "☀️ Sunshine helps plants make their food from light, water and air."],
  };
  function weatherNews(kind, was) {
    const list = WEATHER_FACTS[kind], i = weather.news[kind] = ((weather.news[kind] ?? -1) + 1) % list.length;
    const text = was === "rainy" && kind === "sunny" ? "🌈 The rain stopped and the sun came out. Look, a rainbow! Sunlight splits into colours in the raindrops." : list[i];
    showHint(text, 5500); say(text);
  }
  let rippleT = 0;
  function updateWeather(dt) {
    const want = weatherPref === "auto" ? autoWeather() : weatherPref;
    const tr = want === "rainy" ? 1 : 0, tc = want === "sunny" ? 0 : want === "cloudy" ? 0.6 : 1;
    if (weather.kind === null) { weather.kind = want; weather.rain = tr; weather.cloud = tc; }
    else if (want !== weather.kind) {
      const was = weather.kind; weather.kind = want;
      if (was === "rainy" && want === "sunny") weather.rainbow = 45;
      if (started) weatherNews(want, was);
    }
    const k = Math.min(1, dt * 0.35);
    weather.rain += (tr - weather.rain) * k; weather.cloud += (tc - weather.cloud) * k;
    if (Math.abs(tr - weather.rain) < 0.002) weather.rain = tr;
    if (Math.abs(tc - weather.cloud) < 0.002) weather.cloud = tc;
    weather.rainbow = Math.max(0, weather.rainbow - dt);
    if (started && !(save.weatherSeen || {})[want]) (save.weatherSeen = save.weatherSeen || {})[want] = true;
    // Raindrops make little rings on the ground and the water.
    if (weather.rain > 0.3 && (rippleT -= dt) <= 0) {
      rippleT = 0.05 / weather.rain;
      const vw = innerWidth / scale, vh = innerHeight / scale, rx = camX + Math.random() * vw, ry = camY + Math.random() * vh, v = at(Math.floor(rx / T), Math.floor(ry / T));
      if (v !== BUILD && v !== TREE) puff(rx, ry, "ripple");
    }
  }
  function setWeather(v) {
    weatherPref = v === "auto" || WEATHERS.includes(v) ? v : "auto";
    try { localStorage.setItem(WEATHER_KEY, weatherPref); } catch (e) { /* private mode */ }
    syncWeatherChips();
  }
  function syncWeatherChips() {
    document.querySelectorAll(".weather-opt").forEach(b => { const on = b.dataset.weather === weatherPref; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
  }
  function drawWeather(now, vw, vh) {
    if (weather.cloud > 0.01) { ctx.fillStyle = `rgba(52,62,84,${0.2 * weather.cloud})`; ctx.fillRect(camX, camY, vw, vh); }
    if (weather.rain < 0.01) return;
    const n = Math.min(700, Math.round(weather.rain * vw * vh / 2000)), t = now / 1000, mw = vw + 40, mh = vh + 40;
    ctx.strokeStyle = `rgba(215,228,255,${0.55 * Math.min(1, weather.rain * 1.4)})`; ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const sp = 560 + hash(i, 3) * 280;
      const y = ((hash(i, 2) * mh + t * sp) % mh) - 20, x = (((hash(i, 1) * mw - t * sp * 0.2) % mw) + mw) % mw - 20;
      ctx.moveTo(camX + x, camY + y); ctx.lineTo(camX + x - 3, camY + y + 14);
    }
    ctx.stroke();
  }
  const UMB = ["#e03131", "#1971c2", "#f08c00", "#2f9e44", "#ae3ec9", "#e64980", "#fab005"];
  function drawUmbrella(o) {
    const x = o.x + 4, y = o.y - (o.jumpZ || 0) * 24 - 44, c = UMB[Math.floor(hash(Math.round(o.hx || 7), Math.round(o.hy || 3), 5) * UMB.length)];
    ctx.strokeStyle = "#343a40"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 30); ctx.arc(x - 3, y + 30, 3, 0, Math.PI); ctx.stroke();
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y + 2, 18, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.moveTo(x, y - 16); ctx.lineTo(x - 7, y + 2); ctx.lineTo(x + 7, y + 2); ctx.closePath(); ctx.fill();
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

  // Camera focus: normally the player; the intro tour points it at places around town.
  const camFocus = { on: false, x: 0, y: 0, zoom: 1 };
  const camView = { x: 0, y: 0, zoom: 1, ready: false };
  let camBack = false, camT = 0;
  function updateCamView(now) {
    const dt = Math.min(0.1, camT ? (now - camT) / 1000 : 0); camT = now;
    const tg = camFocus.on ? camFocus : player, tz = camFocus.on ? camFocus.zoom : 1;
    if (!camView.ready) { camView.x = tg.x; camView.y = tg.y; camView.ready = true; }
    if (camFocus.on || camBack) {
      const k = Math.min(1, dt * 2.6);
      camView.x += (tg.x - camView.x) * k; camView.y += (tg.y - camView.y) * k; camView.zoom += (tz - camView.zoom) * k;
      if (!camFocus.on && Math.hypot(tg.x - camView.x, tg.y - camView.y) < 6 && Math.abs(camView.zoom - 1) < 0.02) camBack = false;
    } else { camView.x = tg.x; camView.y = tg.y; camView.zoom = 1; }
  }
  function setCamFocus(f) {
    if (f) { camFocus.on = true; camFocus.x = f.x; camFocus.y = f.y; camFocus.zoom = f.zoom || 1; }
    else if (camFocus.on) { camFocus.on = false; camBack = true; }
  }

  let cleared2D = false;
  const rainbowEl = document.getElementById("rainbow");
  let rainbowOp = -1;
  function draw(now) {
    updateCamView(now);
    // After rain, a rainbow fades in over the town for a while (in 2D and 3D).
    const rb = weather.rainbow > 0 ? Math.round(Math.min(1, weather.rainbow / 6, (45 - weather.rainbow) / 3) * 100) / 100 : 0;
    if (rainbowEl && rb !== rainbowOp) { rainbowOp = rb; rainbowEl.style.opacity = rb * 0.55; rainbowEl.classList.toggle("hidden", rb <= 0); }
    if (window.SunnyTown3D && window.SunnyTown3D.active) {
      if (!cleared2D) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); cleared2D = true; }
      window.SunnyTown3D.frame(now);
      drawMini();
      return;
    }
    cleared2D = false;
    const vw = innerWidth / scale, vh = innerHeight / scale;
    camX = Math.max(0, Math.min(W * T - vw, camView.x - vw / 2));
    camY = Math.max(0, Math.min(H * T - vh, camView.y - vh / 2));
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
    drawQuestThings(now);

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
    for (const sw of SWIMMERS) if (sw.x > camX - 30 && sw.x < camX + vw + 30 && sw.y > camY - 30 && sw.y < camY + vh + 30) drawSwimmer(sw, now);
    if (pond && feed.t > 0) { // crumbs floating where you threw them
      ctx.fillStyle = "#e9c46a";
      for (let i = 0; i < 9; i++) { const cx = feed.x + Math.cos(i * 2.4) * (6 + i * 1.5), cy = feed.y + Math.sin(i * 2.4) * (4 + i); if (i < feed.t * 1.6) ctx.fillRect(cx - 1.5, cy - 1.5, 3, 3); }
    }
    if (pond) for (const d of ducks) {
      const dx = d.x, dy = d.y - (d.peck ? -2 : 0);
      if (dx < camX - 30 || dx > camX + vw + 30 || dy < camY - 30 || dy > camY + vh + 30) continue;
      if (Math.random() < (d.moving ? 0.05 : 0.02)) puff(dx, dy + 4, "ripple");
      const s = Math.cos(d.ang) >= 0 ? 1 : -1;
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(dx, dy, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = d.i === 0 ? "#2b8a3e" : "#fff";
      ctx.beginPath(); ctx.arc(dx + 7 * s, dy - 6 + (d.peck ? 5 : 0), 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fd7e14"; ctx.beginPath(); ctx.moveTo(dx + 11 * s, dy - 7); ctx.lineTo(dx + 16 * s, dy - 5); ctx.lineTo(dx + 11 * s, dy - 4); ctx.fill();
      ctx.fillStyle = "#212529"; ctx.beginPath(); ctx.arc(dx + 8 * s, dy - 7, 1.2, 0, Math.PI * 2); ctx.fill();
    }

    // People, cars and trees, drawn top to bottom so nearer things overlap.
    const things = [...NPCS, ...cars];
    if (!player.inCar) things.push(player);
    else things.push({ isPlayerCar: true, y: player.y });
    if (save.pet && !player.inCar) things.push({ isPet: true, y: pet.y });
    if (save.cat !== 2 && !(save.cat === 1 && player.inCar)) things.push({ isCat: true, y: lostCat.y });
    for (const t of treeList) if (t.x > camX - 40 && t.x < camX + vw + 40 && t.y > camY - 10 && t.y < camY + vh + 80) things.push(t);
    things.sort((a, b) => (a.axis ? carXY(a)[1] : a.y) - (b.axis ? carXY(b)[1] : b.y));
    const nightK = nightAlpha() / 0.55;
    for (const t of things) {
      if (t.kind) drawTree(t, now);
      else if (t.axis) { const [x, y] = carXY(t); if (x > camX - 80 && x < camX + vw + 80 && y > camY - 80 && y < camY + vh + 80) {
        ctx.globalAlpha = 1;
        drawCarShape(x, y, carAngle(t), t.color, { braking: t.v < 20, night: nightK, bus: t.bus }); ctx.globalAlpha = 1; } }
      else if (t.isPet) drawPet(now);
      else if (t.isCat) drawAnimal(lostCat, "cat", false, now, "#ffa94d");
      else if (t.isPlayerCar) drawCarShape(player.x, player.y, player.angle, "#ff6b6b", { driver: true, night: nightK, braking: player.carV < 5 });
      else {
        drawPerson(t, now);
        if (weather.rain > 0.35 && !t.dog && !t.swimming) drawUmbrella(t === player ? { ...t, hx: 1, hy: 1 } : t);
        if (t === player && player.lookT > 0) { ctx.font = "18px sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "#000"; ctx.fillText("👀", player.x, player.y - (player.jumpZ || 0) * 24 - (weather.rain > 0.35 ? 66 : 52)); }
      }
    }
    drawTrafficLights();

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
    // Soft cloud shadows drifting across the ground (darker when it's cloudy).
    for (const c of clouds) {
      if (c.x < camX - 300 || c.x > camX + vw + 300 || c.y < camY - 200 || c.y > camY + vh + 200) continue;
      ctx.fillStyle = `rgba(20,40,60,${0.08 + weather.cloud * 0.08})`;
      ctx.beginPath(); ctx.ellipse(c.x, c.y, 150 * c.s, 60 * c.s, 0, 0, Math.PI * 2); ctx.ellipse(c.x + 80 * c.s, c.y - 20 * c.s, 90 * c.s, 50 * c.s, 0, 0, Math.PI * 2); ctx.fill();
    }

    drawWeather(now, vw, vh);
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
  // ---------- Main menu ----------
  const welcomeEl = document.getElementById("welcome");
  let started = false;
  // Sunny Road: Sunny Points, the 50-level road, daily goals and the Top 20 (js/sunny-road.js).
  if (window.SunnyRoad) {
    window.SunnyRoad.init({
      world: "town",
      isPlaying: () => started && welcomeEl.classList.contains("hidden"),
      hud: chip => { chip.className = "voice-toggle sr-chip"; document.getElementById("hud-tools").appendChild(chip); },
      onOpen: () => { for (const k in keys) keys[k] = false; target = null; },
    });
    const rb = document.getElementById("menu-road");
    if (rb) rb.addEventListener("click", () => window.SunnyRoad.open());
  }
  function menuView(name) { welcomeEl.querySelectorAll(".menu-view").forEach(v => v.classList.toggle("hidden", v.dataset.view !== name)); }
  function refreshMenu() {
    const played = save.stars > 0 || save.coins > 0 || Object.keys(save.visited || {}).length > 0;
    document.getElementById("welcome-who").textContent = nick
      ? (played ? `Welcome back, ${nick}!` : `Hi ${nick}! Your town is waiting.`)
      : "Tip: save a nickname on the BrainArcade home page to keep your progress.";
    document.getElementById("start-label").textContent = started ? "Continue" : played ? "Continue" : "Play";
    document.getElementById("menu-new").classList.toggle("hidden", !played);
    const st = document.getElementById("menu-stats");
    st.innerHTML = "";
    if (played) for (const t of [`⭐ ${save.stars} Town Stars`, `🪙 ${save.coins} coins`, `📅 Day ${save.day || 1}`]) { const sp = document.createElement("span"); sp.textContent = t; st.appendChild(sp); }
    const vb = document.getElementById("view-btn");
    document.getElementById("menu-view").textContent = vb && !vb.classList.contains("hidden") ? (vb.textContent.includes("2D") ? "🗺️ Switch to 2D" : "🎥 Switch to 3D") : "🗺️ 2D only";
  }
  function openMenu() {
    if (window.TownTour && window.TownTour.active) window.TownTour.end(false);
    if (!placeEl.classList.contains("hidden")) closePlace();
    for (const k in keys) keys[k] = false;
    target = null; storeSave();
    refreshMenu(); menuView("main");
    welcomeEl.classList.remove("hidden");
    document.getElementById("start").focus();
  }
  function closeMenu() {
    welcomeEl.classList.add("hidden");
    TownAudio.init();
    if (!started) {
      started = true;
      TownAudio.play("bell");
      window.BrainSound && window.BrainSound.begin();
      if (window.TownTour && !window.TownTour.seen()) { setTimeout(() => window.TownTour.start(), 300); return; }
      say("Welcome to Sunny Town! Walk around, go into buildings and say hello to people.");
    }
    canvas.focus();
  }
  document.getElementById("start").addEventListener("click", closeMenu);
  document.getElementById("pause-btn").addEventListener("click", openMenu);
  document.getElementById("menu-how").addEventListener("click", () => menuView("how"));
  document.getElementById("menu-new").addEventListener("click", () => menuView("new"));
  document.getElementById("menu-tour").addEventListener("click", () => { const first = !started; closeMenu(); if (window.TownTour && !(first && !window.TownTour.seen())) window.TownTour.start(); });
  document.getElementById("menu-gfx").addEventListener("click", () => {
    const cur = window.SunnyTownGfx ? window.SunnyTownGfx.get() : "low";
    welcomeEl.querySelectorAll(".gfx-opt").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.gfx === cur)));
    syncFpsChips();
    menuView("gfx");
  });
  function syncFpsChips() {
    const G = window.SunnyTownGfx; if (!G) return;
    welcomeEl.querySelectorAll(".weather-opt").forEach(b => b.addEventListener("click", () => setWeather(b.dataset.weather)));
  syncWeatherChips();
  welcomeEl.querySelectorAll(".fps-opt").forEach(b => { const on = b.dataset.fps === G.pick(); b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); b.disabled = G.saver() && b.dataset.fps !== "30"; });
    welcomeEl.querySelectorAll(".saver-opt").forEach(b => { const on = (b.dataset.saver === "1") === G.saver(); b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); });
  }
  welcomeEl.querySelectorAll(".weather-opt").forEach(b => b.addEventListener("click", () => setWeather(b.dataset.weather)));
  syncWeatherChips();
  welcomeEl.querySelectorAll(".fps-opt").forEach(b => b.addEventListener("click", () => { const G = window.SunnyTownGfx; if (G) { G.setFps(b.dataset.fps); syncFpsChips(); } }));
  welcomeEl.querySelectorAll(".saver-opt").forEach(b => b.addEventListener("click", () => {
    const G = window.SunnyTownGfx, on = b.dataset.saver === "1";
    if (G && on !== G.saver()) { storeSave(); G.setSaver(on); }
  }));
  welcomeEl.querySelectorAll(".gfx-opt").forEach(b => b.addEventListener("click", () => {
    if (!window.SunnyTownGfx || b.dataset.gfx === window.SunnyTownGfx.get()) { menuView("main"); return; }
    storeSave(); window.SunnyTownGfx.set(b.dataset.gfx);   // reloads the town with the new graphics
  }));
  document.getElementById("menu-theme").addEventListener("click", () => { if (window.TownThemes) window.TownThemes.mountPicker(document.getElementById("theme-grid")); menuView("theme"); });
  welcomeEl.querySelectorAll("[data-back]").forEach(b => b.addEventListener("click", () => menuView("main")));
  document.getElementById("menu-new-yes").addEventListener("click", () => {
    try { localStorage.removeItem(SAVE_KEY); } catch {}
    removeEventListener("pagehide", storeSave);
    location.reload();
  });
  document.getElementById("menu-quests").addEventListener("click", () => { closeMenu(); openQuests(); });
  document.getElementById("menu-settings").addEventListener("click", () => { if (window.BrainPanel) window.BrainPanel.open(); });
  { const vb0 = document.getElementById("view-btn"); if (vb0) new MutationObserver(() => refreshMenu()).observe(vb0, { childList: true, characterData: true, subtree: true, attributes: true }); }
  document.getElementById("menu-view").addEventListener("click", () => { const vb = document.getElementById("view-btn"); if (vb && !vb.classList.contains("hidden")) vb.click(); refreshMenu(); });
  refreshMenu();
  window.SunnyTownMenu = { open: openMenu, close: closeMenu };
  // Graphics and Colours inside the ⚙️ Settings panel too (not only in the main menu).
  if (window.BrainPanel && window.BrainPanel.addSection) {
    window.BrainPanel.addSection(el => {
      const G = window.SunnyTownGfx;   // set by the 3D view, which loads after this file
      const sec = el("section", { class: "sp-town" }, [el("h3", { text: "🖼️ Graphics" })]);
      const chips = (label, opts, cur, pick) => {
        const box = el("div", { class: "sp-choices", role: "radiogroup", "aria-label": label });
        opts.forEach(([id, text]) => { const b = el("button", { type: "button", class: "chip" + (id === cur ? " active" : ""), role: "radio", "aria-checked": String(id === cur), text }); b.addEventListener("click", () => pick(id, box, b)); box.appendChild(b); });
        return el("div", { class: "sp-block" }, [el("p", { class: "sp-sub", text: label }), box]);
      };
      const mark = (box, b) => box.querySelectorAll(".chip").forEach(x => { x.classList.toggle("active", x === b); x.setAttribute("aria-checked", String(x === b)); });
      if (G) {
        sec.appendChild(chips("Quality (the town reloads)", [["ultra", "💎 Ultra"], ["high", "✨ High"], ["low", "⚡ Low"]], G.get(), id => { if (id !== G.get()) { storeSave(); G.set(id); } }));
        sec.appendChild(chips("Battery saver: cooler laptop, longer battery (the town reloads)", [["off", "Off"], ["on", "🔋 On"]], G.saver() ? "on" : "off", id => { if ((id === "on") !== G.saver()) { storeSave(); G.setSaver(id === "on"); } }));
        if (!G.saver()) sec.appendChild(chips("Frame rate cap (lower = cooler laptop). 🤖 Auto plays at 60 and drops to 45 or 30 when your computer is working hard", [["auto", "🤖 Auto"], ["30", "30"], ["45", "45"], ["60", "60"]], G.pick(), (id, box, b) => { G.setFps(id); mark(box, b); }));
        else sec.appendChild(el("p", { class: "sp-sub", text: "🔋 Battery saver is on: 30 frames a second, no glow or mirror water, and 15 a second when you stop playing." }));
      } else sec.appendChild(el("p", { class: "sp-sub", text: "Graphics options are for the 3D view." }));
      return sec;
    });
    if (window.TownThemes) window.BrainPanel.addSection(el => {
      const grid = el("div", { class: "theme-grid sp-themes" });
      window.TownThemes.mountPicker(grid);
      return el("section", { class: "sp-town" }, [el("h3", { text: "🎨 Colours" }), grid]);
    });
  }
  if (window.BrainPanel) window.BrainPanel.mount(document.getElementById("hud-tools"));
  addEventListener("pagehide", storeSave);
  canvas.tabIndex = 0;

  applyLook();
  buildMap();
  setupBenches();
  setupBushes();
  setupSigns();
  renderMap();
  addTownsfolk();
  setupSwimmers();
  spawnCars();
  fixQuestSpots();
  // Make sure nobody starts inside a tree or on a road.
  for (const n of NPCS) {
    const bad = npcBad;
    if (!bad(n.x, n.y)) continue;
    search: for (let r = 1; r < 5; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const x = n.x + i * T / 2, y = n.y + j * T / 2;
      if (!bad(x, y)) { n.x = n.hx = n.tx = x; n.y = n.hy = n.ty = y; break search; }
    }
  }
  refreshDriveBtn();
  if (save.paint) repaintHome(save.paint);
  petPlace();
  makeFlies();
  resize();
  updateHud();
  requestAnimationFrame(frame);
  // Shared with the 3D view (town3d.js) and handy for testing.
  window.SunnyTown = {
    player, save, BENCHES, ducks, feed, BUSHES, SWIMMERS, FENCE_GAPS, GAP_W, PLACES, at, T, W, H, cars, toggleCar, lightFor, NPCS, pet, lostCat, LITTER, treeList, lamps,
    get pond() { return pond; }, ROAD_ROWS, ROAD_COLS, carXY, carAngle, nightAlpha, groundCanvas, CAR_L, CAR_W, TILES: { G, ROAD, SAND, WATER, BUILD, DOOR, TREE, FLOWER, PATH, FIELD, CROSS },
    SIGNS, weather, setWeather, openPlace, closePlace, get weatherPref() { return weatherPref; }, readSign, kerb, LOOK_WAIT,
    get bubble() { return bubble; }, splashes, get target() { return target; }, settings,
    keys, step: (n, dt = 1 / 30) => { for (let i = 0; i < n; i++) update(dt); },   // for the tests in tests/town
    canvas2d: canvas, shade, screenOf: (x, y) => ({ x: (x - camX) * scale, y: (y - camY) * scale }), camView, setCamFocus, get touring() { return camFocus.on; }, get idle() { return idleNow; }, refreshMenu: () => refreshMenu(), get eyes() { return eyesOn(); }, look, setEyes, get eyesPref() { return eyesPref; }, get started() { return started; }, nick, SAVE_KEY,
  };
})();
