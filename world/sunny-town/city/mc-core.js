// Metro City core: graphics settings, maths helpers, canvas textures, shared materials and the mesh batcher.
// Every Metro City script shares the window.MC namespace. One unit is one metre; y points up.
(function () {
  const THREE = window.THREE;
  const MC = window.MC = window.MC || {};
  MC.THREE = THREE;

  // ---------- Settings ----------
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  };
  MC.ls = ls;
  const touch = MC.touch = matchMedia("(pointer: coarse)").matches;
  // Graphics levels. Low, Medium and High stay light so phones and laptops keep cool. Ultra is the peak look for
  // strong computers: film-style post effects (bloom, ambient occlusion, colour grading), big soft shadows, real
  // street-lamp light at night and mirror water. If Ultra struggles it switches its heaviest effects off by itself.
  // clouds: octaves of the moving cloud layer in the sky shader (0 = the old puff clouds). tex: texture detail scale.
  // lights: real lights that follow the nearest street lamps at night. post: bloom / AO / grading pipeline.
  const PROFILES = {
    // npcs: walkers. near/maxFull: only the nearest people (within `near` metres, at most `maxFull`) get the full
    // jointed model; everyone else is drawn as one instanced crowd (2 draw calls), which keeps big crowds cheap.
    // smallFar / midFar: small props (grass, bins, signal lenses) and mid-size ones (trees, lamps) are hidden past
    // these distances, in 90 m chunks, so the GPU only draws what you can actually see.
    low:    { pr: 1,    shadows: 0,    shadowEvery: 0, shadowBox: 55,  npcs: 45,  near: 22, maxFull: 10, traffic: 12, draw: 240, trees: 0.5, grass: 0,     aa: false, fancy: false, smallFar: 60,  midFar: 150, clouds: 0, tex: 1, lights: 0, post: false, detail: 0 },
    medium: { pr: 1.25, shadows: 1024, shadowEvery: 3, shadowBox: 55,  npcs: 85,  near: 30, maxFull: 16, traffic: 18, draw: 380, trees: 0.8, grass: 2500,  aa: true,  fancy: false, smallFar: 85,  midFar: 220, clouds: 3, tex: 2, lights: 0, post: false, detail: 1 },
    high:   { pr: 1.5,  shadows: 2048, shadowEvery: 3, shadowBox: 70,  npcs: 125, near: 40, maxFull: 24, traffic: 26, draw: 560, trees: 1,   grass: 6000,  aa: true,  fancy: true,  smallFar: 110, midFar: 300, clouds: 4, tex: 2, lights: 0, post: false, detail: 2 },
    // Ultra sharpness is 1.5x (not 2x): its post effects already smooth every edge with 4x MSAA, and 2x on a
    // high-DPI laptop meant 4x the pixels for every pass, which is what made laptops hot.
    ultra:  { pr: 1.5,  shadows: 4096, shadowEvery: 3, shadowBox: 95,  npcs: 140, near: 48, maxFull: 28, traffic: 30, draw: 760, trees: 1,   grass: 14000, aa: false, fancy: true,  smallFar: 150, midFar: 400, clouds: 5, tex: 4, lights: 8, post: true,  detail: 3 },
  };
  let gfx = ls.get("metro:gfx", touch ? "low" : "medium");
  if (!PROFILES[gfx]) gfx = "medium";
  MC.GFX = gfx;
  MC.Q = Object.assign({}, PROFILES[gfx]);
  MC.Q.pr = Math.min(window.devicePixelRatio || 1, MC.Q.pr);
  // Phones and tablets on Low: a few less people and cars, and a shorter view (small screens show little of the
  // far city anyway). Less work per frame = cooler phone and longer battery.
  if (touch && gfx === "low") Object.assign(MC.Q, { npcs: 36, maxFull: 8, traffic: 10, draw: 200, smallFar: 50, midFar: 125 });
  // Small phones (4 or fewer CPU cores, or 3 GB of memory or less) start with Battery saver on, unless the player
  // has chosen in the menu. The menu says so, and it can be switched off there.
  const weak = touch && ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 3);
  MC.weakDevice = weak;
  // Battery saver: on top of any graphics level, the coolest settings. 30 fps, sharpness 1x or less,
  // smaller and rarer shadows, no anti-aliasing, fewer people and cars, shorter view and less grass.
  MC.saver = ls.get("metro:saver", weak ? "1" : "0") === "1";
  MC.saverAuto = weak && ls.get("metro:saver", "") === "";
  if (MC.saver) {
    const Q = MC.Q;
    Object.assign(Q, {
      pr: Math.min(Q.pr, 1) * 0.85, shadows: Math.min(Q.shadows, 1024), shadowEvery: Q.shadows ? 6 : 0, shadowBox: 55, aa: false, fancy: false, post: false, lights: 0,
      clouds: Math.min(Q.clouds, 3), tex: Math.min(Q.tex, 2), detail: Math.min(Q.detail, 1),
      npcs: Math.round(Q.npcs * 0.6), maxFull: Math.round(Q.maxFull * 0.6), near: Q.near * 0.8, traffic: Math.round(Q.traffic * 0.7),
      draw: Math.round(Q.draw * 0.75), trees: Q.trees * 0.8, grass: Math.round(Q.grass * 0.4), smallFar: Math.round(Q.smallFar * 0.65), midFar: Math.round(Q.midFar * 0.75),
    });
  }
  // Frame-rate cap: "auto" (60 when the computer copes easily, 45 or 30 when it is working hard), 30, 45 or 60.
  // The cap really skips whole frames (no update, no drawing), so a lower cap means less heat. Battery saver locks 30.
  const FPS_OPTS = ["auto", "30", "45", "60"];
  let fpsPick = ls.get("metro:fps", touch ? "30" : "auto");
  if (!FPS_OPTS.includes(fpsPick)) fpsPick = touch ? "30" : "auto";
  MC.fpsPick = MC.saver ? "30" : fpsPick;
  MC.fps = MC.fpsPick === "auto" ? 60 : Number(MC.fpsPick);   // the cap in use right now (Auto moves it)
  MC.setGfx = v => { ls.set("metro:gfx", v); location.reload(); };
  MC.setFps = v => {
    v = String(v); if (!FPS_OPTS.includes(v)) return;
    ls.set("metro:fps", v); if (MC.saver) return;
    MC.fpsPick = v; MC.fps = v === "auto" ? 60 : Number(v);
  };
  MC.setSaver = on => { ls.set("metro:saver", on ? "1" : "0"); location.reload(); };

  // ---------- Chunked instancing ----------
  // A big InstancedMesh (6000 grass tufts, 650 trees...) is one object covering the whole city, so the GPU drew
  // every copy everywhere. Split the heavy ones into 90 m chunks: chunks off screen are skipped (frustum culling) and
  // chunks of small things far away are hidden. Draw calls go up a little, triangles drop a lot.
  const chunks = [];
  MC.chunkInstances = function (scene) {
    const THREE = MC.THREE, CELL = 90, m4 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), c = new THREE.Color();
    for (const o of [...scene.children]) {
      if (!o.isInstancedMesh || o.count < 40 || o.frustumCulled === false || !o.visible || o.userData.noChunk) continue;
      const geo = o.geometry; if (!geo.boundingSphere) geo.computeBoundingSphere();
      // Only the heavy ones are worth splitting (each chunk is an extra draw call).
      if ((geo.index ? geo.index.count : geo.attributes.position.count) / 3 * o.count < 8000) continue;
      const cells = new Map(); let scaleSum = 0;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m4); m4.decompose(p, q, sc); scaleSum += Math.max(sc.x, sc.y, sc.z);
        const key = Math.floor(p.x / CELL) + "," + Math.floor(p.z / CELL);
        let cell = cells.get(key); if (!cell) cells.set(key, cell = []); cell.push(i);
      }
      if (cells.size < 2) continue;
      const size = geo.boundingSphere.radius * scaleSum / o.count;
      const far = size < 0.9 ? MC.Q.smallFar : size < 4 ? MC.Q.midFar : Infinity;
      for (const idx of cells.values()) {
        const part = new THREE.InstancedMesh(geo, o.material, idx.length);
        idx.forEach((src, k) => { o.getMatrixAt(src, m4); part.setMatrixAt(k, m4); if (o.instanceColor) { o.getColorAt(src, c); part.setColorAt(k, c); } });
        Object.assign(part, { castShadow: o.castShadow, receiveShadow: o.receiveShadow, renderOrder: o.renderOrder, name: o.name });
        if (MC.FX && MC.FX.noAO.has(o)) MC.FX.noAO.add(part);
        part.layers.mask = o.layers.mask;
        part.computeBoundingSphere();
        scene.add(part);
        if (far < Infinity) chunks.push({ m: part, x: part.boundingSphere.center.x, z: part.boundingSphere.center.z, r: part.boundingSphere.radius, far });
      }
      scene.remove(o); if (MC.FX) MC.FX.noAO.delete(o);
    }
    return chunks.length;
  };
  // Hide far chunks of small props (called a few times a second).
  MC.updateChunks = function (cx, cz) {
    for (const k of chunks) { const d = Math.hypot(k.x - cx, k.z - cz) - k.r; k.m.visible = d < k.far; }
  };
  MC.sens = Number(ls.get("metro:sens", "1")) || 1;

  // ---------- Maths ----------
  MC.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  MC.lerp = (a, b, t) => a + (b - a) * t;
  MC.wrapAngle = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  MC.damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
  // Seeded random so the city looks the same on every visit.
  let seed = 20261213;
  MC.rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  MC.rr = (a, b) => a + MC.rand() * (b - a);
  MC.pick = arr => arr[Math.floor(MC.rand() * arr.length)];

  // ---------- Canvas textures ----------
  function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
  MC.canvas = canvas;
  function tex(c, repeat = true, color = true) {
    const t = new THREE.CanvasTexture(c);
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = MC.Q.fancy ? 8 : 4;
    return t;
  }
  MC.tex = tex;
  function noise(g, w, h, cols, n, size = 1) {
    for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(Math.random() * w, Math.random() * h, size, size); }
  }
  MC.noise = noise;

  const T = MC.T = {};
  // Grass: layered greens with little blades.
  {
    const [c, g] = canvas(512, 512);
    g.fillStyle = "#5a8f3a"; g.fillRect(0, 0, 512, 512);
    noise(g, 512, 512, ["#4f8233", "#679e43", "#76ad4c", "#466f2c", "#5f9a3d"], 26000, 3);
    for (let i = 0; i < 5000; i++) {
      const x = Math.random() * 512, y = Math.random() * 512;
      g.strokeStyle = ["rgba(120,170,80,.55)", "rgba(60,100,40,.5)", "rgba(150,190,90,.4)"][i % 3];
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 3, y - 3 - Math.random() * 4); g.stroke();
    }
    T.grass = tex(c);
  }
  // Asphalt, and roads with lane markings (texture across = 12 m road width, along = 12 m).
  function asphalt(g, w, h) {
    g.fillStyle = "#3b3d40"; g.fillRect(0, 0, w, h);
    noise(g, w, h, ["#33353a", "#45474b", "#2e3033", "#505257"], w * h / 6, 2);
    noise(g, w, h, ["rgba(200,200,200,.12)"], w * h / 40, 1);
  }
  {
    const [c, g] = canvas(256, 256); asphalt(g, 256, 256); T.asphalt = tex(c);
  }
  {
    const [c, g] = canvas(256, 256); asphalt(g, 256, 256);
    // Tyre-worn darker lanes.
    g.fillStyle = "rgba(0,0,0,.12)"; [40, 88, 168, 216].forEach(x => g.fillRect(x - 10, 0, 20, 256));
    g.fillStyle = "#e8e4d8"; g.fillRect(8, 0, 5, 256); g.fillRect(243, 0, 5, 256);       // edge lines
    g.fillStyle = "#e9b824"; g.fillRect(122, 0, 4, 256); g.fillRect(130, 0, 4, 256);    // double centre line
    T.road = tex(c);
  }
  {
    const [c, g] = canvas(256, 256); asphalt(g, 256, 256);
    g.fillStyle = "#ece8de";
    for (let i = 0; i < 6; i++) { g.fillRect(14 + i * 40, 4, 22, 46); g.fillRect(14 + i * 40, 206, 22, 46); g.fillRect(4, 14 + i * 40, 46, 22); g.fillRect(206, 14 + i * 40, 46, 22); }
    T.cross = tex(c, false);
  }
  // Paving slabs for sidewalks and plazas (one tile = 4 m).
  {
    const [c, g] = canvas(256, 256);
    g.fillStyle = "#a9a49a"; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const t = 0.92 + Math.random() * 0.12;
      g.fillStyle = `rgb(${190 * t | 0},${185 * t | 0},${176 * t | 0})`; g.fillRect(x * 64 + 1.5, y * 64 + 1.5, 61, 61);
    }
    noise(g, 256, 256, ["rgba(0,0,0,.08)", "rgba(255,255,255,.1)"], 9000, 1.5);
    T.paving = tex(c);
  }
  {
    const [c, g] = canvas(256, 256);
    g.fillStyle = "#9a9790"; g.fillRect(0, 0, 256, 256);
    noise(g, 256, 256, ["#8e8b84", "#a7a49d", "#85827c"], 16000, 2);
    g.strokeStyle = "rgba(0,0,0,.18)"; g.lineWidth = 2; for (let i = 0; i <= 256; i += 128) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
    T.concrete = tex(c);
  }
  {
    const [c, g] = canvas(512, 512);
    g.fillStyle = "#e3cf9f"; g.fillRect(0, 0, 512, 512);
    noise(g, 512, 512, ["#d8c290", "#ecdcb2", "#cdb682", "#f1e4c0", "#bfa774"], 40000, 2);
    for (let i = 0; i < 60; i++) { g.strokeStyle = "rgba(170,140,90,.18)"; g.lineWidth = 2; g.beginPath(); const y = Math.random() * 512; g.moveTo(0, y); g.bezierCurveTo(170, y + 10, 340, y - 10, 512, y); g.stroke(); }
    T.sand = tex(c);
  }
  // Roof gravel.
  {
    const [c, g] = canvas(256, 256);
    g.fillStyle = "#5d5f62"; g.fillRect(0, 0, 256, 256);
    noise(g, 256, 256, ["#525456", "#6b6d70", "#47494b"], 12000, 2);
    T.roof = tex(c);
  }
  // Water normal map from smooth noise.
  {
    const N = 256, hgt = new Float32Array(N * N);
    const waves = Array.from({ length: 14 }, () => [Math.random() * 6.28, 1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6), Math.random() * 6.28]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let v = 0; for (const [, fx, fy, ph] of waves) v += Math.sin((x / N) * fx * 6.2832 + (y / N) * fy * 6.2832 + ph) / (fx + fy);
      hgt[y * N + x] = v;
    }
    const [c, g] = canvas(N, N); const img = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = hgt[y * N + (x + 1) % N] - hgt[y * N + (x + N - 1) % N], dy = hgt[((y + 1) % N) * N + x] - hgt[((y + N - 1) % N) * N + x];
      const nx = -dx * 2.5, ny = -dy * 2.5, nz = 1, l = Math.hypot(nx, ny, nz), i = (y * N + x) * 4;
      img.data[i] = (nx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[i + 2] = (nz / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    T.waterN = tex(c, true, false);
  }
  // Building facades. One texture tile = 8 m wide and 8 m high (two floors, two window bays).
  function facade(kind) {
    const [c, g] = canvas(256, 256), rects = [];
    const win = (x, y, w, h, tint) => {
      rects.push([x, y, w, h]);
      const gr = g.createLinearGradient(x, y, x + w * 0.6, y + h);
      gr.addColorStop(0, tint[0]); gr.addColorStop(0.5, tint[1]); gr.addColorStop(1, tint[2]);
      g.fillStyle = gr; g.fillRect(x, y, w, h);
      g.fillStyle = "rgba(255,255,255,.14)"; g.beginPath(); g.moveTo(x + w * 0.2, y + h); g.lineTo(x + w * 0.6, y); g.lineTo(x + w * 0.75, y); g.lineTo(x + w * 0.35, y + h); g.fill();
    };
    const sky = ["#a9c3d6", "#5a7890", "#26394a"], warm = ["#c9c0a8", "#6f6a5c", "#2f2d29"];
    if (kind === "glass") {
      win(0, 0, 256, 256, ["#9fc0d8", "#4c7393", "#1d3346"]);
      g.fillStyle = "#c9d3da"; for (let i = 0; i <= 256; i += 64) { g.fillRect(i - 2, 0, 4, 256); } for (let j = 0; j <= 256; j += 128) g.fillRect(0, j - 3, 256, 6);
      g.fillStyle = "rgba(255,255,255,.08)"; for (let i = 0; i < 4; i++) g.fillRect(i * 64 + 10, 0, 18, 256);
    } else if (kind === "glassGreen") {
      win(0, 0, 256, 256, ["#b2d6cc", "#4f8a7d", "#1d3b35"]);
      g.fillStyle = "#2a2f33"; for (let i = 0; i <= 256; i += 32) g.fillRect(i - 1, 0, 2, 256); for (let j = 0; j <= 256; j += 64) g.fillRect(0, j - 2, 256, 4);
    } else if (kind === "office") {
      g.fillStyle = "#d7d2c7"; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, ["rgba(0,0,0,.06)", "rgba(255,255,255,.08)"], 6000, 1.5);
      for (let f = 0; f < 2; f++) { win(0, f * 128 + 28, 256, 78, sky); g.fillStyle = "#3a3f44"; for (let i = 0; i <= 256; i += 32) g.fillRect(i - 1.5, f * 128 + 28, 3, 78); }
    } else if (kind === "apartment") {
      g.fillStyle = "#e3d6c0"; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, ["rgba(0,0,0,.06)", "rgba(255,255,255,.08)"], 6000, 1.5);
      for (let f = 0; f < 2; f++) for (let b = 0; b < 2; b++) {
        const x = b * 128 + 22, y = f * 128 + 22;
        win(x, y, 84, 70, warm);
        g.fillStyle = "#f4efe6"; g.fillRect(x - 4, y - 4, 92, 4); g.fillRect(x - 4, y + 70, 92, 4); g.fillRect(x + 40, y, 4, 70);
        // Balcony rail.
        g.fillStyle = "#6c6f73"; g.fillRect(x - 10, y + 88, 104, 4); for (let k = 0; k < 14; k++) g.fillRect(x - 8 + k * 7.5, y + 74, 2, 16);
      }
    } else if (kind === "brick") {
      g.fillStyle = "#8b8378"; g.fillRect(0, 0, 256, 256);
      for (let y = 0, row = 0; y < 256; y += 8, row++) for (let x = (row % 2) * -10; x < 256; x += 20) {
        const t = 0.8 + Math.random() * 0.35; g.fillStyle = `rgb(${150 * t | 0},${72 * t | 0},${52 * t | 0})`; g.fillRect(x + 1, y + 1, 18, 6);
      }
      for (let f = 0; f < 2; f++) for (let b = 0; b < 2; b++) { const x = b * 128 + 30, y = f * 128 + 26; g.fillStyle = "#ddd6c8"; g.fillRect(x - 5, y - 5, 78, 90); win(x, y, 68, 80, warm); g.fillStyle = "#ddd6c8"; g.fillRect(x + 32, y, 4, 80); }
    } else if (kind === "police") {
      g.fillStyle = "#e9ecef"; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, ["rgba(0,0,0,.05)"], 4000, 1.5);
      g.fillStyle = "#1c3f94"; g.fillRect(0, 110, 256, 18);
      for (let f = 0; f < 2; f++) for (let b = 0; b < 4; b++) win(b * 64 + 10, f * 128 + 20, 44, 72, sky);
    } else if (kind === "warehouse") {
      for (let x = 0; x < 256; x += 16) { const t = 0.85 + Math.random() * 0.2; g.fillStyle = `rgb(${120 * t | 0},${124 * t | 0},${128 * t | 0})`; g.fillRect(x, 0, 16, 256); g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(x + 14, 0, 2, 256); }
      noise(g, 256, 256, ["rgba(110,70,40,.12)", "rgba(0,0,0,.1)"], 5000, 2);
      g.fillStyle = "rgba(20,20,20,.7)"; g.fillRect(40, 30, 176, 26);
      // Graffiti-style shapes (abstract, no words).
      ["#e8590c", "#7048e8", "#12b886"].forEach((col, i) => { g.strokeStyle = col; g.lineWidth = 7; g.beginPath(); g.moveTo(20 + i * 70, 220); g.bezierCurveTo(40 + i * 70, 160, 70 + i * 70, 250, 90 + i * 70, 180); g.stroke(); });
    } else if (kind === "terminal") {
      win(0, 0, 256, 256, ["#c1d8e6", "#6d93ad", "#2c465a"]);
      g.fillStyle = "#e9ecef"; for (let i = 0; i <= 256; i += 32) g.fillRect(i - 2, 0, 4, 256); g.fillRect(0, 0, 256, 10); g.fillRect(0, 124, 256, 8);
    } else if (kind === "hangar") {
      for (let x = 0; x < 256; x += 8) { g.fillStyle = (x / 8) % 2 ? "#c3c7cb" : "#d4d8dc"; g.fillRect(x, 0, 8, 256); }
      noise(g, 256, 256, ["rgba(0,0,0,.06)"], 3000, 2);
    } else if (kind === "wall") {
      g.fillStyle = "#b9b4aa"; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, ["#aea99f", "#c4bfb5", "#a39e94", "rgba(80,70,60,.15)"], 14000, 2);
      g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(0, 0, 256, 3); g.fillRect(0, 126, 256, 3); g.fillRect(127, 0, 3, 256);
      const dirt = g.createLinearGradient(0, 160, 0, 256); dirt.addColorStop(0, "rgba(60,50,40,0)"); dirt.addColorStop(1, "rgba(60,50,40,.35)"); g.fillStyle = dirt; g.fillRect(0, 160, 256, 96);
    }
    // Night version: the same windows, some lit warm or cool white, the rest dark (used as an emissive map).
    if (rects.length) {
      const [lc, lg] = canvas(256, 256); lg.fillStyle = "#000"; lg.fillRect(0, 0, 256, 256);
      const cols = ["#ffd58f", "#ffe7b8", "#fff4dc", "#d8e8ff", "#ffc870"];
      for (const [x, y, w, h] of rects) {
        const nx = Math.max(1, Math.round(w / (w > 120 ? 32 : 42))), ny = Math.max(1, Math.round(h / (h > 120 ? 64 : 80))), cw = w / nx, chh = h / ny;
        for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
          if (Math.random() < 0.42) continue;
          const gr = lg.createLinearGradient(0, y + j * chh, 0, y + (j + 1) * chh);
          const col = cols[Math.floor(Math.random() * cols.length)];
          gr.addColorStop(0, col); gr.addColorStop(1, "rgba(120,90,50,.9)");
          lg.fillStyle = gr; lg.fillRect(x + i * cw + 2, y + j * chh + 2, cw - 4, chh - 4);
        }
      }
      T[kind + "Lit"] = tex(lc);
    }
    return tex(c);
  }
  ["glass", "glassGreen", "office", "apartment", "brick", "police", "warehouse", "terminal", "hangar", "wall"].forEach(k => T[k] = facade(k));
  // Signs drawn as text on a board.
  MC.signTex = function (text, bg = "#1c2541", fg = "#ffffff", w = 512, h = 128, font = "bold 70px Arial") {
    const [c, g] = canvas(w, h);
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.font = font; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, w / 2, h / 2 + 4);
    return tex(c, false);
  };

  // ---------- Materials ----------
  const Std = THREE.MeshStandardMaterial;
  const matCache = new Map();
  // Solid colour material, shared by colour + roughness + metalness.
  MC.mat = function (color, rough = 0.7, metal = 0, extra) {
    const key = [color, rough, metal, extra ? JSON.stringify(Object.keys(extra)) + JSON.stringify(Object.values(extra).map(v => typeof v === "object" ? v.uuid || "" : v)) : ""].join("|");
    if (!matCache.has(key)) matCache.set(key, new Std(Object.assign({ color, roughness: rough, metalness: metal }, extra || {})));
    return matCache.get(key);
  };
  MC.texMat = function (map, rough = 0.85, metal = 0, extra) { return new Std(Object.assign({ map, roughness: rough, metalness: metal }, extra || {})); };

  // ---------- Batcher: joins many static pieces into one mesh per material (far fewer draw calls). ----------
  class Batch {
    constructor() { this.groups = new Map(); }
    add(key, material, geometry, matrix, color) {
      if (!this.groups.has(key)) this.groups.set(key, { material, list: [] });
      const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
      if (matrix) g.applyMatrix4(matrix);
      if (color !== undefined) { const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute("color", new THREE.BufferAttribute(a, 3)); }
      this.groups.get(key).list.push(g);
    }
    build(parent, shadows = true) {
      for (const [key, { material, list }] of this.groups) {
        let n = 0; for (const g of list) n += g.attributes.position.count;
        const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
        const col = list.some(g => g.attributes.color) ? new Float32Array(n * 3).fill(1) : null;
        let o = 0;
        for (const g of list) {
          pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
          if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
          if (col && g.attributes.color) col.set(g.attributes.color.array, o * 3);
          o += g.attributes.position.count; g.dispose();
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
        geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
        if (col) geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, material);
        mesh.name = "batch:" + key;
        mesh.castShadow = shadows && !material.transparent && !/^(ground|road|water|paving)/.test(key);
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        parent.add(mesh);
      }
      this.groups.clear();
    }
  }
  MC.Batch = Batch;
  // Merge geometries (position, normal, uv) into one non-indexed geometry. Optional per-part matrices.
  MC.mergeGeos = function (list, mats) {
    let n = 0; const parts = list.map((g, i) => { let q = g.index ? g.toNonIndexed() : g.clone(); if (mats && mats[i]) q.applyMatrix4(mats[i]); n += q.attributes.position.count; return q; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
    for (const q of parts) { pos.set(q.attributes.position.array, o * 3); nor.set(q.attributes.normal.array, o * 3); if (q.attributes.uv) uv.set(q.attributes.uv.array, o * 2); o += q.attributes.position.count; }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.computeBoundingSphere(); return g;
  };
  // Join a group's direct child meshes into one mesh per material (far fewer draw calls for cars and props).
  MC.joinChildren = function (group) {
    const B = new Batch(), kids = group.children.filter(o => o.isMesh && !o.userData.keep);
    if (kids.length < 2) return;
    for (const m of kids) { m.updateMatrix(); B.add(m.material.uuid, m.material, m.geometry, m.matrix, m.userData.vc); group.remove(m); }
    const before = group.children.length;
    B.build(group, true);
    for (let i = before; i < group.children.length; i++) { const m = group.children[i]; m.matrixAutoUpdate = true; m.castShadow = true; }
  };
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
  MC.mtx = function (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
    _e.set(rx, ry, rz, "YXZ"); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
    return _m.clone().compose(_p, _q, _s);
  };
  // A wall plane whose texture repeats every tileW x tileH metres. Facing: outward normal angle (0 = +z).
  MC.wallGeo = function (w, h, tileW = 8, tileH = 8, u0 = 0) {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * w / tileW, uv.getY(i) * h / tileH);
    return g;
  };
  MC.floorGeo = function (w, d, tile = 4) {
    const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * d / tile);
    return g;
  };
  // Box with world-scaled UVs on every face (so textures don't stretch).
  MC.boxGeo = function (w, h, d, tile = 4) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv, spans = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * spans[f][0] / tile, uv.getY(i) * spans[f][1] / tile); }
    return g;
  };
})();
