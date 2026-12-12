// Sunny Town in 3D. The game rules live in town.js; this file only draws the town with Three.js.
// One tile of the map is one unit in 3D. Map x is 3D x, map y is 3D z, and y points up.
import * as THREE from "./vendor/three.min.js";

const S = window.SunnyTown;
const T = S.T, W = S.W, H = S.H;
const touch = matchMedia("(pointer: coarse)").matches;
const VIEW_KEY = "town:view";

function webglOK() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}

const api = { active: false, frame() {}, pick() { return null; } };
window.SunnyTown3D = api;

if (webglOK()) setup();
else document.getElementById("view-btn")?.classList.add("hidden");

function setup() {
  // ---------- Renderer, scene, camera ----------
  const canvas = document.createElement("canvas");
  canvas.id = "world3d";
  canvas.setAttribute("aria-hidden", "true");
  document.body.insertBefore(canvas, document.getElementById("world"));
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !touch, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const SKY_DAY = new THREE.Color("#8fd3ff"), SKY_DUSK = new THREE.Color("#ff9f6e"), SKY_NIGHT = new THREE.Color("#0c1233");
  scene.background = SKY_DAY.clone();
  scene.fog = new THREE.Fog(SKY_DAY.clone(), 30, 60);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 120);
  let zoom = 1;

  const hemi = new THREE.HemisphereLight(0xdff3ff, 0x5a8a3a, 1.7);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4dd, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
  const sc = sun.shadow.camera; sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 60;
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03;
  scene.add(sun); scene.add(sun.target);

  const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  const canvasTex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };

  // ---------- Ground (the same painted map as 2D, without buildings) ----------
  const groundTex = canvasTex(S.groundCanvas);
  groundTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, H), lambert(0xffffff, { map: groundTex }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(W / 2, 0, H / 2);
  ground.receiveShadow = true;
  scene.add(ground);
  // A big grass skirt so the edges never show.
  const skirt = new THREE.Mesh(new THREE.PlaneGeometry(W + 80, H + 80), lambert(0x6fbf45));
  skirt.rotation.x = -Math.PI / 2; skirt.position.set(W / 2, -0.02, H / 2);
  scene.add(skirt);
  // The sea: a shiny, moving surface over the water tiles, reaching out to the horizon.
  const [wc, wg] = mk(256, 256);
  wg.fillStyle = "rgba(255,255,255,0)"; wg.fillRect(0, 0, 256, 256);
  wg.strokeStyle = "rgba(255,255,255,.55)"; wg.lineWidth = 3;
  for (let i = 0; i < 14; i++) { const x = (i * 73) % 256, y = (i * 41) % 256; wg.beginPath(); wg.moveTo(x, y); wg.quadraticCurveTo(x + 14, y - 7, x + 28, y); wg.stroke(); }
  const waveTex = canvasTex(wc); waveTex.wrapS = waveTex.wrapT = THREE.RepeatWrapping; waveTex.repeat.set(16, 4);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(W + 80, 45), new THREE.MeshPhongMaterial({ color: 0x2f8fe6, map: waveTex, transparent: true, opacity: 0.85, shininess: 90, specular: 0x99ccff }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(W / 2, 0.03, 43 + 22.5);
  scene.add(sea);

  // ---------- Buildings ----------
  const buildingMeshes = [];   // for tapping and see-through
  const windowMats = [];       // glow at night
  const PX = 64;               // texture pixels per unit
  function wallTexture(p, widthU, hgt, kind) {
    const [c, g] = mk(Math.round(widthU * PX), Math.round(hgt * PX));
    const [e, eg] = mk(c.width, c.height);
    eg.fillStyle = "#000"; eg.fillRect(0, 0, e.width, e.height);
    const shop = ["bakery", "pets", "market", "clothes", "garden", "garage"].includes(p.id);
    const grd = g.createLinearGradient(0, 0, 0, c.height);
    grd.addColorStop(0, S.shade(p.wall, 0.04)); grd.addColorStop(1, S.shade(p.wall, -0.1));
    g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = S.shade(p.wall, -0.09); g.lineWidth = 1;
    for (let y = 8; y < c.height; y += 10) { g.beginPath(); g.moveTo(0, y); g.lineTo(c.width, y); g.stroke(); }
    g.fillStyle = S.shade(p.wall, -0.25); g.fillRect(0, c.height - 8, c.width, 8);
    const floors = Math.max(1, Math.floor(hgt / 1.05));
    const cols = Math.max(1, Math.round(widthU));
    const doorCol = kind === "front" ? p.dx - p.x : -1;
    for (let f = 0; f < floors; f++) for (let col = 0; col < cols; col++) {
      const ground = f === 0;
      if (kind === "front" && ground && col === doorCol) continue;
      if (kind === "front" && ground && shop) continue;
      const x0 = col * PX + 14, y0 = c.height - (f + 1) * PX * (hgt / floors) + 14, ww = PX - 28, wh = PX * (hgt / floors) - 30;
      g.fillStyle = "#fff"; g.fillRect(x0 - 4, y0 - 4, ww + 8, wh + 8);
      const gl = g.createLinearGradient(x0, y0, x0 + ww, y0 + wh); gl.addColorStop(0, "#d0ebff"); gl.addColorStop(1, "#5aa9e6");
      g.fillStyle = gl; g.fillRect(x0, y0, ww, wh);
      g.fillStyle = "#fff"; g.fillRect(x0 + ww / 2 - 1.5, y0, 3, wh); g.fillRect(x0, y0 + wh / 2 - 1.5, ww, 3);
      g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.moveTo(x0 + 3, y0 + 12); g.lineTo(x0 + 12, y0 + 3); g.lineTo(x0 + 17, y0 + 3); g.lineTo(x0 + 3, y0 + 17); g.fill();
      g.fillStyle = S.shade(p.wall, -0.28); g.fillRect(x0 - 6, y0 + wh + 4, ww + 12, 4);
      eg.fillStyle = "#ffcf70"; eg.fillRect(x0, y0, ww, wh);
    }
    if (kind === "front") {
      const fh = PX * (hgt / floors);
      if (shop) { // big shop windows and a striped awning
        const y0 = c.height - fh + 26;
        g.fillStyle = "#a5d8ff"; g.fillRect(8, y0, doorCol * PX - 12, fh - 34); g.fillRect((doorCol + 1) * PX + 4, y0, c.width - (doorCol + 1) * PX - 12, fh - 34);
        eg.fillStyle = "#ffcf70"; eg.fillRect(8, y0, doorCol * PX - 12, fh - 34); eg.fillRect((doorCol + 1) * PX + 4, y0, c.width - (doorCol + 1) * PX - 12, fh - 34);
        for (let x = 0; x < c.width; x += 16) {
          g.fillStyle = (x / 16) % 2 ? "#fff" : p.roof;
          g.beginPath(); g.moveTo(x, y0 - 22); g.lineTo(x + 16, y0 - 22); g.lineTo(x + 16, y0 - 8); g.arc(x + 8, y0 - 8, 8, 0, Math.PI); g.fill();
        }
      }
      // Door with steps.
      const dx0 = doorCol * PX + 14, dw = PX - 28, dh = Math.min(fh - 10, 54);
      g.fillStyle = S.shade(p.roof, -0.1); g.fillRect(dx0 - 4, c.height - dh - 12, dw + 8, dh + 4);
      const dgr = g.createLinearGradient(dx0, 0, dx0 + dw, 0); dgr.addColorStop(0, "#a0673a"); dgr.addColorStop(1, "#73441f");
      g.fillStyle = dgr; g.fillRect(dx0, c.height - dh - 8, dw, dh);
      g.strokeStyle = "#5c3510"; g.lineWidth = 2; g.strokeRect(dx0 + 5, c.height - dh - 3, dw - 10, dh / 2 - 6); g.strokeRect(dx0 + 5, c.height - dh / 2 - 4, dw - 10, dh / 2 - 8);
      g.fillStyle = "#ffd43b"; g.beginPath(); g.arc(dx0 + dw - 7, c.height - dh / 2 - 8, 3, 0, Math.PI * 2); g.fill();
      eg.fillStyle = "#3a2a10"; eg.fillRect(dx0, c.height - dh - 8, dw, dh);
    }
    return [canvasTex(c), canvasTex(e)];
  }
  const signs = [];
  function labelSprite(text, scale = 1, bg = "#fff", fg = "#1a1f36") {
    const [c, g] = mk(512, 96);
    g.font = "bold 52px 'Trebuchet MS', 'Segoe UI', sans-serif";
    const w = Math.min(500, g.measureText(text).width + 50);
    g.fillStyle = "rgba(0,0,0,.25)"; rr(g, (512 - w) / 2 + 4, 14, w, 74, 30); g.fill();
    g.fillStyle = bg; rr(g, (512 - w) / 2, 8, w, 74, 30); g.fill();
    g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 256, 47, 470);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(c), depthWrite: false }));
    sp.scale.set(4 * scale, 0.75 * scale, 1);
    return sp;
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  const chimneys = [];
  // Roof tiles: soft rows that pick up the roof colour.
  const [rtc, rtg] = mk(64, 64);
  rtg.fillStyle = "#fff"; rtg.fillRect(0, 0, 64, 64);
  rtg.fillStyle = "rgba(0,0,0,.16)";
  for (let y = 0; y < 64; y += 16) { rtg.fillRect(0, y + 13, 64, 3); for (let x = (y / 16) % 2 ? 0 : 16; x < 64; x += 32) rtg.fillRect(x, y, 2, 16); }
  const roofTex = canvasTex(rtc); roofTex.wrapS = roofTex.wrapT = THREE.RepeatWrapping; roofTex.repeat.set(1.5, 1.5);
  function makeBuilding(p) {
    const group = new THREE.Group();
    const hgt = 1.5 + Math.min(p.h, 7) * 0.24;
    const [frontMap, frontGlow] = wallTexture(p, p.w, hgt, "front");
    const [sideMap, sideGlow] = wallTexture(p, p.h, hgt, "side");
    const [backMap, backGlow] = wallTexture(p, p.w, hgt, "back");
    const wm = (map, glow) => { const m = new THREE.MeshLambertMaterial({ map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0, transparent: true }); windowMats.push(m); return m; };
    const roofMat = new THREE.MeshLambertMaterial({ color: p.roof, map: roofTex, transparent: true, flatShading: true });
    const mats = [wm(sideMap, sideGlow), wm(sideMap, sideGlow), roofMat, roofMat, wm(frontMap, frontGlow), wm(backMap, backGlow)];
    const box = new THREE.Mesh(new THREE.BoxGeometry(p.w, hgt, p.h), mats);
    box.position.set(p.w / 2, hgt / 2, p.h / 2);
    box.castShadow = true; box.receiveShadow = true;
    group.add(box);
    // Pitched roof running east to west.
    const rh = Math.min(1.2, p.h * 0.26);
    const shape = new THREE.Shape([new THREE.Vector2(-p.h / 2 - 0.25, 0), new THREE.Vector2(p.h / 2 + 0.25, 0), new THREE.Vector2(0, rh)]);
    const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: p.w + 0.4, bevelEnabled: false });
    roofGeo.translate(0, 0, -(p.w + 0.4) / 2);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.rotation.y = Math.PI / 2; roof.position.set(p.w / 2, hgt, p.h / 2);
    roof.castShadow = true;
    group.add(roof);
    // Ridge line in a lighter colour.
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.5, 0.12, 0.16), new THREE.MeshLambertMaterial({ color: S.shade(p.roof, 0.18), transparent: true }));
    ridge.position.set(p.w / 2, hgt + rh, p.h / 2);
    group.add(ridge);
    if (["home", "rosa", "kim"].includes(p.id)) {
      const ch = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 0.4), lambert(0x868e96, { transparent: true }));
      ch.position.set(p.w - 0.7, hgt + rh * 0.6, p.h / 2 - 0.4); ch.castShadow = true;
      group.add(ch);
      chimneys.push(new THREE.Vector3(p.x + p.w - 0.7, hgt + rh * 0.6 + 0.6, p.y + p.h / 2 - 0.4));
    }
    // Door step.
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.3), lambert(0xced4da));
    step.position.set(p.dx - p.x + 0.5, 0.04, p.h + 0.12);
    group.add(step);
    group.position.set(p.x, 0, p.y);
    const sign = labelSprite(`${p.icon} ${p.name}`, Math.min(1, 0.65 + p.w * 0.05));
    sign.position.set(p.x + p.w / 2, hgt + rh + 0.55, p.y + p.h / 2 + 0.4);
    scene.add(sign); signs.push(sign);
    const all = [box, roof, ridge, ...group.children.filter(c => c !== box && c !== roof && c !== ridge)];
    all.forEach(m => { m.userData.place = p; buildingMeshes.push(m); });
    group.userData = { place: p, fade: 1, meshes: all };
    scene.add(group);
    return group;
  }
  let buildings = S.PLACES.map(makeBuilding);
  let paintSeen = S.save.paint || null;
  function repaintHome() {
    const i = S.PLACES.findIndex(p => p.id === "home");
    const old = buildings[i];
    scene.remove(old);
    old.userData.meshes.forEach(m => { const k = buildingMeshes.indexOf(m); if (k >= 0) buildingMeshes.splice(k, 1); });
    const sign = signs.splice(i, 1)[0]; scene.remove(sign);
    buildings[i] = makeBuilding(S.PLACES[i]);
    signs.splice(i, 0, signs.pop());
  }

  // Park and beach signs.

  // ---------- Trees (instanced, so hundreds cost very little) ----------
  const trees = S.treeList;
  const byKind = k => trees.filter(t => t.kind === k);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), sc3 = new THREE.Vector3();
  function instanced(geo, mat, list, place) {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    im.count = list.length;
    list.forEach((t, i) => { const [x, y, z, s, ry, col] = place(t, i); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry || 0); m4.compose(v3.set(x, y, z), q, sc3.set(s, s, s)); im.setMatrixAt(i, m4); if (col) im.setColorAt(i, col); });
    im.castShadow = true; im.receiveShadow = true;
    scene.add(im);
    return im;
  }
  const rnd = (t, k) => { const h = Math.sin(t.x * 12.9898 + t.y * 78.233 + k * 37.719) * 43758.5453; return h - Math.floor(h); };
  const trunkGeo = new THREE.CylinderGeometry(0.07, 0.11, 0.9, 6); trunkGeo.translate(0, 0.45, 0);
  const trunkMat = lambert(0x7a4a22);
  const leafy = [...byKind("oak"), ...byKind("blossom")];
  instanced(trunkGeo, trunkMat, [...leafy, ...byKind("pine")], t => [t.x / T, 0, t.y / T - 0.15, 0.9 + rnd(t, 1) * 0.3]);
  const blobGeo = new THREE.IcosahedronGeometry(0.55, 1);
  const leafMat = lambert(0xffffff, { flatShading: true });
  const greens = ["#2f9e44", "#37b24d", "#2b8a3e", "#40c057"].map(c => new THREE.Color(c)), pinks = ["#f783ac", "#faa2c1", "#e64980"].map(c => new THREE.Color(c));
  // Each leafy tree is three blobs for a fuller, rounder crown.
  [[0, 1.15, 0, 1], [-0.28, 0.95, 0.1, 0.72], [0.3, 1.0, -0.05, 0.75]].forEach(([ox, oy, oz, ss], k) =>
    instanced(blobGeo, leafMat, leafy, t => {
      const s = (0.9 + rnd(t, 1) * 0.35) * ss;
      const col = (t.kind === "blossom" ? pinks : greens)[Math.floor(rnd(t, 2 + k) * (t.kind === "blossom" ? 3 : 4))];
      return [t.x / T + ox, oy * (0.9 + rnd(t, 1) * 0.3), t.y / T - 0.15 + oz, s, rnd(t, 5) * 6, col];
    }));
  // Apples on oaks.
  const appleGeo = new THREE.SphereGeometry(0.06, 6, 4);
  const oaks = byKind("oak");
  instanced(appleGeo, lambert(0xe03131), oaks.flatMap(t => [0, 1, 2].map(i => ({ t, i }))), ({ t, i }) => [t.x / T + Math.cos(i * 2.1 + rnd(t, 7)) * 0.42, 1.0 + i * 0.15, t.y / T - 0.15 + Math.sin(i * 2.1) * 0.42 + 0.2, 1]);
  const coneGeo = new THREE.ConeGeometry(0.55, 1.0, 7); coneGeo.translate(0, 0.5, 0);
  [[0.55, 1], [1.0, 0.8], [1.4, 0.6]].forEach(([y, s], k) =>
    instanced(coneGeo, lambert([0x1e6f3a, 0x2b8a3e, 0x40a35c][k], { flatShading: true }), byKind("pine"), t => [t.x / T, y, t.y / T - 0.15, s * (0.9 + rnd(t, 1) * 0.3)]));
  // Palm trees.
  const palms = byKind("palm");
  const palmTrunk = new THREE.CylinderGeometry(0.06, 0.1, 1.7, 6); palmTrunk.translate(0, 0.85, 0);
  instanced(palmTrunk, lambert(0xa47148), palms, t => [t.x / T, 0, t.y / T - 0.15, 1]);
  const frond = new THREE.ConeGeometry(0.9, 0.25, 7, 1, true); frond.translate(0, 1.75, 0);
  instanced(frond, lambert(0x2f9e44, { side: THREE.DoubleSide, flatShading: true }), palms, t => [t.x / T, 0, t.y / T - 0.15, 1, rnd(t, 3) * 3]);

  // ---------- Street furniture: lamps, traffic lights, benches, umbrellas ----------
  const lampPost = new THREE.CylinderGeometry(0.04, 0.05, 1.6, 6); lampPost.translate(0, 0.8, 0);
  instanced(lampPost, lambert(0x343a40), S.lamps, ([x, y]) => [x / T, 0, (y + 26) / T, 1]);
  const bulbMat = new THREE.MeshLambertMaterial({ color: 0xfff3bf, emissive: 0xffd36b, emissiveIntensity: 0.1 });
  instanced(new THREE.SphereGeometry(0.12, 8, 6), bulbMat, S.lamps, ([x, y]) => [x / T, 1.65, (y + 26) / T, 1]);
  const [gc, gg] = mk(128, 128);
  const rg = gg.createRadialGradient(64, 64, 2, 64, 64, 64); rg.addColorStop(0, "rgba(255,214,120,1)"); rg.addColorStop(1, "rgba(255,214,120,0)");
  gg.fillStyle = rg; gg.fillRect(0, 0, 128, 128);
  const glowTex = canvasTex(gc);
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glowGeo = new THREE.PlaneGeometry(4.5, 4.5); glowGeo.rotateX(-Math.PI / 2);
  S.lamps.forEach(([x, y]) => { const m = new THREE.Mesh(glowGeo, glowMat); m.position.set(x / T, 0.05, (y + 26) / T); scene.add(m); });

  const lightMats = { red: [lambert(0x3b1d1d), new THREE.MeshBasicMaterial({ color: 0xff4040 })], amber: [lambert(0x3b331a), new THREE.MeshBasicMaterial({ color: 0xffc933 })], green: [lambert(0x1d3b22), new THREE.MeshBasicMaterial({ color: 0x40e060 })] };
  const tLights = [];
  const poleGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6); poleGeo.translate(0, 0.75, 0);
  const headGeo = new THREE.BoxGeometry(0.22, 0.62, 0.18);
  const lensGeo = new THREE.SphereGeometry(0.075, 8, 6);
  for (const r of S.ROAD_ROWS) for (const c of S.ROAD_COLS) {
    const spots = [["h", (c - 2) * T - 6, r * T - 6, 1], ["h", (c + 4) * T + 6, (r + 2) * T + 6, -1], ["v", (c + 2) * T + 6, (r - 2) * T - 6, 0], ["v", c * T - 6, (r + 4) * T + 6, 2]];
    for (const [axis, x, y, face] of spots) {
      if (axis === "v" && r === 36 && y > 38 * T) continue;
      const g = new THREE.Group();
      const pole = new THREE.Mesh(poleGeo, lambert(0x495057)); pole.castShadow = true; g.add(pole);
      const head = new THREE.Mesh(headGeo, lambert(0x212529)); head.position.y = 1.7; head.castShadow = true; g.add(head);
      const lenses = ["red", "amber", "green"].map((n, i) => { const l = new THREE.Mesh(lensGeo, lightMats[n][0]); l.position.set(0, 1.9 - i * 0.2, 0.1); g.add(l); return [n, l]; });
      g.position.set(x / T, 0, y / T);
      // Face the traffic that this light controls.
      g.rotation.y = axis === "h" ? (face > 0 ? -Math.PI / 2 : Math.PI / 2) : (face === 0 ? Math.PI : 0);
      scene.add(g);
      tLights.push({ axis, lenses });
    }
  }
  // Benches in the park.
  const benchMat = lambert(0xa0673a);
  for (const [bx, by] of [[17, 20], [23, 20], [13.5, 15], [27.5, 15]]) {
    const b = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, 0.3), benchMat); seat.position.y = 0.32; b.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.25, 0.05), benchMat); back.position.set(0, 0.5, -0.14); b.add(back);
    [-0.35, 0.35].forEach(x => { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.25), lambert(0x495057)); leg.position.set(x, 0.16, 0); b.add(leg); });
    b.children.forEach(m => { m.castShadow = true; });
    b.position.set(bx + 0.45, 0, by + 0.5); scene.add(b);
  }
  // Beach umbrellas.
  for (const [ux, uy, c] of [[8, 41, "#ff6b6b"], [20, 41.5, "#4dabf7"], [44, 41, "#fcc419"], [56, 41.4, "#9775fa"]]) {
    const u = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), lambert(0xf1f3f5)); pole.position.y = 0.75; u.add(pole);
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.35, 8), [lambert(c, { flatShading: true })]); top.position.y = 1.55; top.castShadow = true; u.add(top);
    u.position.set(ux + 1, 0, uy + 0.55); scene.add(u);
  }
  // Ducks on the pond.
  const ducks = [0, 1, 2].map(() => {
    const d = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), lambert(0xffffff)); body.scale.set(1.3, 0.8, 1); d.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), lambert(0xffffff)); head.position.set(0.17, 0.14, 0); d.add(head);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 5), lambert(0xfd7e14)); beak.rotation.z = -Math.PI / 2; beak.position.set(0.28, 0.13, 0); d.add(beak);
    scene.add(d); return d;
  });

  // ---------- Chimney smoke ----------
  const [smc, smg] = mk(64, 64);
  const smr = smg.createRadialGradient(32, 32, 2, 32, 32, 32); smr.addColorStop(0, "rgba(240,240,245,.9)"); smr.addColorStop(1, "rgba(240,240,245,0)");
  smg.fillStyle = smr; smg.fillRect(0, 0, 64, 64);
  const smokeTex = canvasTex(smc);
  const puffs = [];
  chimneys.forEach(ch => { for (let i = 0; i < 6; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false })); sp.userData = { base: ch, t: i / 6 }; scene.add(sp); puffs.push(sp); } });

  // ---------- People, pets and cars ----------
  const skinMat = c => lambert(c);
  function makePerson(o) {
    const g = new THREE.Group();
    const body = new THREE.Group(); g.add(body);
    const pants = lambert(o.pants || "#364fc7"), shoe = lambert(0x212529);
    const legGeo = new THREE.BoxGeometry(0.13, 0.36, 0.14); legGeo.translate(0, -0.18, 0);
    const legs = [-0.08, 0.08].map(x => { const l = new THREE.Mesh(legGeo, pants); l.position.set(x, 0.4, 0); l.castShadow = true; const s = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.07, 0.2), shoe); s.position.set(0, -0.35, 0.03); l.add(s); body.add(l); return l; });
    const shirt = lambert(o.shirt);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.22, 4, 8), shirt); torso.position.y = 0.6; torso.castShadow = true; body.add(torso);
    const armGeo = new THREE.CapsuleGeometry(0.05, 0.22, 3, 6); armGeo.translate(0, -0.13, 0);
    const arms = [-0.22, 0.22].map(x => { const a = new THREE.Mesh(armGeo, skinMat(o.skin)); a.position.set(x, 0.74, 0); a.castShadow = true; body.add(a); return a; });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), skinMat(o.skin)); head.position.y = 1.02; head.castShadow = true; body.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.212, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), lambert(o.hair)); hair.position.y = 1.03; hair.rotation.x = -0.25; body.add(hair);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x212529 });
    [-0.07, 0.07].forEach(x => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), eyeMat); e.position.set(x, 1.04, 0.18); body.add(e); });
    const cheek = new THREE.MeshBasicMaterial({ color: 0xff9aa2 });
    [-0.12, 0.12].forEach(x => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), cheek); e.position.set(x, 0.97, 0.16); body.add(e); });
    if (o.hat) {
      const hm = lambert(o.hat);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 14), hm); brim.position.y = 1.17; body.add(brim);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.16, 14), hm); top.position.y = 1.26; body.add(top);
    }
    g.userData = { legs, arms, body, sig: personSig(o) };
    return g;
  }
  const personSig = o => [o.shirt, o.hat, o.ride].join("|");

  function makeAnimal(type, color) {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const col = color || { dog: "#d4a373", cat: "#868e96", bunny: "#f8f9fa" }[type];
    const m = lambert(col), dark = lambert(type === "dog" ? "#7f4f24" : type === "cat" ? "#495057" : "#ffc9c9");
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.22, 4, 8), m); torso.rotation.x = Math.PI / 2; torso.position.y = 0.2; torso.castShadow = true; body.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), m); head.position.set(0, 0.3, 0.2); body.add(head);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x212529 });
    [-0.05, 0.05].forEach(x => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 4), eyeMat); e.position.set(x, 0.33, 0.31); body.add(e); });
    if (type === "dog") {
      [-0.09, 0.09].forEach(x => { const ear = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.07), dark); ear.position.set(x, 0.3, 0.17); body.add(ear); });
      const snout = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), eyeMat); snout.position.set(0, 0.29, 0.33); body.add(snout);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.02, 4, 10), lambert(0xe03131)); collar.position.set(0, 0.25, 0.14); collar.rotation.x = Math.PI / 2.5; body.add(collar);
    } else if (type === "cat") {
      [-0.06, 0.06].forEach(x => { const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.09, 4), m); ear.position.set(x, 0.43, 0.19); body.add(ear); });
    } else {
      [-0.04, 0.04].forEach(x => { const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.16, 3, 6), m); ear.position.set(x, 0.5, 0.17); body.add(ear); });
    }
    const tail = type === "bunny"
      ? new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), lambert(0xffffff))
      : new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.18, 3, 5), type === "dog" ? dark : m);
    tail.position.set(0, 0.28, -0.2); tail.rotation.x = -0.7; body.add(tail);
    const legGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.14, 5); legGeo.translate(0, -0.07, 0);
    const legs = [[-0.07, 0.1], [0.07, 0.1], [-0.07, -0.1], [0.07, -0.1]].map(([x, z]) => { const l = new THREE.Mesh(legGeo, type === "dog" ? dark : m); l.position.set(x, 0.14, z); body.add(l); return l; });
    g.userData = { legs, tail, body };
    return g;
  }

  function makeCar(color, opts = {}) {
    const g = new THREE.Group();
    const L = (opts.bus ? 1.35 : 1) * S.CAR_L / T, Wd = S.CAR_W / T;
    const paint = lambert(color);
    const body = new THREE.Mesh(new THREE.BoxGeometry(L, 0.36, Wd), paint); body.position.y = 0.32; body.castShadow = true; g.add(body);
    const cabinL = opts.bus ? L * 0.9 : L * 0.52;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(cabinL, 0.32, Wd * 0.86), [lambert(0x1c2a3a), lambert(0x1c2a3a), paint, paint, lambert(0x1c2a3a), lambert(0x1c2a3a)]);
    cabin.position.set(opts.bus ? 0 : -L * 0.06, 0.66, 0); cabin.castShadow = true; g.add(cabin);
    const wheelGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.1, 10); wheelGeo.rotateX(Math.PI / 2);
    const tyre = lambert(0x212529);
    [[L * 0.32, Wd / 2], [L * 0.32, -Wd / 2], [-L * 0.32, Wd / 2], [-L * 0.32, -Wd / 2]].forEach(([x, z]) => { const w = new THREE.Mesh(wheelGeo, tyre); w.position.set(x, 0.14, z); g.add(w); });
    const head = new THREE.MeshBasicMaterial({ color: 0xfff9db });
    const tail = new THREE.MeshBasicMaterial({ color: 0x8a1c1c });
    [Wd / 2 - 0.1, -Wd / 2 + 0.1].forEach(z => {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.12), head); h.position.set(L / 2, 0.36, z); g.add(h);
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.12), tail); t.position.set(-L / 2, 0.36, z); g.add(t);
    });
    if (opts.bus) { const sign = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.5), new THREE.MeshBasicMaterial({ color: 0xffd43b })); sign.position.set(L / 2 + 0.01, 0.62, 0); g.add(sign); }
    // Headlight beams on the road at night.
    const beam = new THREE.Mesh(beamGeo, beamMat); beam.position.set(L / 2 + 1.3, 0.04, 0); g.add(beam);
    if (opts.driver) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), lambert(S.player.skin)); d.position.set(-0.05, 0.86, 0); g.add(d);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), lambert(S.player.hat || S.player.hair)); hair.position.set(-0.05, 0.88, 0); g.add(hair);
    }
    g.userData = { tail };
    return g;
  }
  const [bc, bg] = mk(128, 64);
  const bgr = bg.createLinearGradient(0, 0, 128, 0); bgr.addColorStop(0, "rgba(255,240,180,.9)"); bgr.addColorStop(1, "rgba(255,240,180,0)");
  bg.fillStyle = bgr; bg.beginPath(); bg.moveTo(0, 22); bg.lineTo(128, 0); bg.lineTo(128, 64); bg.lineTo(0, 42); bg.fill();
  const beamMat = new THREE.MeshBasicMaterial({ map: canvasTex(bc), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const beamGeo = new THREE.PlaneGeometry(2.6, 1.3); beamGeo.rotateX(-Math.PI / 2);

  function makeRide(id) {
    const g = new THREE.Group();
    if (id === "ride-bike") {
      const tyre = lambert(0x212529), frame = lambert(0xe03131);
      const wheel = new THREE.TorusGeometry(0.17, 0.025, 6, 16);
      [-0.27, 0.27].forEach(z => { const w = new THREE.Mesh(wheel, tyre); w.rotation.y = Math.PI / 2; w.position.set(0, 0.18, z); g.add(w); });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.56), frame); bar.position.set(0, 0.32, 0); g.add(bar);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.03), frame); handle.position.set(0, 0.62, 0.24); g.add(handle);
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.32, 0.03), frame); stem.position.set(0, 0.46, 0.24); g.add(stem);
    } else {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.55), lambert(0x15aabf)); deck.position.y = 0.08; g.add(deck);
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.62, 0.03), lambert(0x495057)); stem.position.set(0, 0.4, 0.25); g.add(stem);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.03), lambert(0x495057)); handle.position.set(0, 0.7, 0.25); g.add(handle);
      [-0.24, 0.24].forEach(z => { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8), lambert(0x212529)); w.rotation.z = Math.PI / 2; w.position.set(0, 0.05, z); g.add(w); });
    }
    g.children.forEach(m => { m.castShadow = true; });
    return g;
  }

  const npcMeshes = S.NPCS.map(n => { const m = n.dog ? makeAnimal("dog") : makePerson(n); m.userData.npc = n; scene.add(m); return m; });
  let playerMesh = makePerson(S.player); scene.add(playerMesh);
  let rideMesh = null, rideSeen = null;
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.26, 4), new THREE.MeshBasicMaterial({ color: 0xffd43b }));
  arrow.rotation.x = Math.PI; scene.add(arrow);
  let petMesh = null, petType = null;
  const catMesh = makeAnimal("cat", "#ffa94d"); scene.add(catMesh);
  let playerCar = null;
  const carMeshes = S.cars.map(c => { const m = makeCar(c.color, { bus: c.bus }); scene.add(m); return m; });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.3, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; scene.add(ring);

  // Litter and the bread you carry are little picture sprites.
  const emojiSprite = (e, size = 0.5) => {
    const [c, g] = mk(96, 96); g.font = "72px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(e, 48, 54);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(c), depthWrite: false })); sp.scale.set(size, size, 1); return sp;
  };
  const litter = S.LITTER.map(([x, y, icon]) => { const sp = emojiSprite(icon, 0.55); sp.position.set(x + 0.5, 0.3, y + 0.5); scene.add(sp); return sp; });
  const bread = emojiSprite("🥖", 0.45); scene.add(bread);
  const heart = emojiSprite("❤️", 0.4); scene.add(heart);

  // Speech bubble is a page element that follows the person on screen.
  const bubbleEl = document.createElement("div");
  bubbleEl.className = "bubble3d hidden";
  document.body.appendChild(bubbleEl);

  // ---------- Each frame ----------
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  let camReady = false;
  const ray = new THREE.Raycaster();
  const faceAngle = d => [Math.PI, Math.PI / 2, 0, -Math.PI / 2][d];
  const lerpAngle = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
  let lastNow = performance.now();

  function placeWalker(mesh, o, dt, run) {
    mesh.position.set(o.x / T, 0, o.y / T);
    mesh.rotation.y = lerpAngle(mesh.rotation.y, faceAngle(o.dir || 0), Math.min(1, dt * 12));
    const u = mesh.userData, swing = o.moving ? Math.sin(o.step) * 0.6 : 0;
    if (u.legs && u.legs.length === 2) {
      u.legs[0].rotation.x = run ? 0 : swing; u.legs[1].rotation.x = run ? 0 : -swing;
      u.arms[0].rotation.x = run ? -0.8 : -swing * 0.8; u.arms[1].rotation.x = run ? -0.8 : swing * 0.8;
      u.body.position.y = o.moving && !run ? Math.abs(Math.sin(o.step)) * 0.05 : 0;
    } else if (u.legs) {
      u.legs.forEach((l, i) => { l.rotation.x = o.moving ? Math.sin(o.step + (i % 2) * Math.PI) * 0.7 : 0; });
      if (u.tail) u.tail.rotation.y = Math.sin(performance.now() / 90) * 0.5;
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now;
    const p = S.player, save = S.save;

    // Player look changes (new shirt, hat or ride).
    if (personSig(p) !== playerMesh.userData.sig) { scene.remove(playerMesh); playerMesh = makePerson(p); scene.add(playerMesh); }
    if (p.ride !== rideSeen) { if (rideMesh) scene.remove(rideMesh); rideMesh = p.ride ? makeRide(p.ride) : null; if (rideMesh) scene.add(rideMesh); rideSeen = p.ride; }
    if ((save.paint || null) !== paintSeen) { paintSeen = save.paint || null; repaintHome(); }

    // You, on foot or in your car.
    playerMesh.visible = !p.inCar;
    if (!p.inCar) {
      placeWalker(playerMesh, p, dt, !!p.ride);
      if (rideMesh) { rideMesh.visible = true; rideMesh.position.copy(playerMesh.position); rideMesh.rotation.y = playerMesh.rotation.y; playerMesh.position.y = p.ride === "ride-bike" ? 0.2 : 0.08; }
    } else if (rideMesh) rideMesh.visible = false;
    if (p.inCar) {
      if (!playerCar) { playerCar = makeCar("#ff6b6b", { driver: true }); scene.add(playerCar); }
      playerCar.visible = true; playerCar.position.set(p.x / T, 0, p.y / T); playerCar.rotation.y = -p.angle;
      playerCar.userData.tail.color.set((p.carV || 0) < 5 ? 0xff2020 : 0x8a1c1c);
    } else if (playerCar) playerCar.visible = false;
    arrow.visible = !p.inCar;
    arrow.position.set(p.x / T, 1.7 + Math.sin(now / 250) * 0.07 + (p.ride === "ride-bike" ? 0.2 : 0), p.y / T);
    arrow.rotation.y += dt * 2;
    bread.visible = save.bread === 1 && !p.inCar;
    bread.position.set(p.x / T + 0.3, 1.0, p.y / T);

    // Townsfolk.
    S.NPCS.forEach((n, i) => placeWalker(npcMeshes[i], n, dt));
    // Pet and the lost kitten.
    if (save.pet && save.pet.type !== petType) { if (petMesh) scene.remove(petMesh); petMesh = makeAnimal(save.pet.type); scene.add(petMesh); petType = save.pet.type; }
    if (petMesh) {
      petMesh.visible = !!save.pet && !p.inCar;
      placeWalker(petMesh, S.pet, dt);
      if (S.pet.hop > 0) petMesh.position.y = Math.sin(S.pet.hop / 0.6 * Math.PI) * 0.35;
      else if (save.pet && save.pet.type === "bunny" && S.pet.moving) petMesh.position.y = Math.abs(Math.sin(S.pet.step * 0.7)) * 0.18;
      heart.visible = S.pet.hearts > 0 && petMesh.visible;
      heart.position.set(S.pet.x / T, 0.8 + (1.6 - S.pet.hearts) * 0.4, S.pet.y / T);
    } else heart.visible = false;
    catMesh.visible = save.cat !== 2 && !(save.cat === 1 && p.inCar);
    placeWalker(catMesh, S.lostCat, dt);
    litter.forEach((sp, i) => { sp.visible = !(save.litter || []).includes(i); sp.position.y = 0.3 + Math.sin(now / 400 + i) * 0.04; });

    // Traffic.
    const night = S.nightAlpha() / 0.55;
    S.cars.forEach((c, i) => {
      const [x, y] = S.carXY(c), m = carMeshes[i];
      m.position.set(x / T, 0, y / T); m.rotation.y = -S.carAngle(c);
      m.visible = !(c.axis === "v" && c.pos > 36.5 * T);
      m.userData.tail.color.set(c.v < 20 ? 0xff2020 : 0x8a1c1c);
    });
    beamMat.opacity = night * 0.55;
    for (const tl of tLights) { const st = S.lightFor(tl.axis); for (const [n, l] of tl.lenses) l.material = lightMats[n][st === n ? 1 : 0]; }

    // Ducks paddle round the pond.
    ducks.forEach((d, i) => { const a = now / 4000 + i * 2.1; d.position.set(21 + Math.cos(a) * 2.2, 0.06, 16 + Math.sin(a) * 1.1); d.rotation.y = -a - Math.PI / 2; });
    // Smoke rises from chimneys.
    puffs.forEach(sp => { const u = sp.userData; u.t = (u.t + dt * 0.25) % 1; sp.position.set(u.base.x + u.t * 0.8, u.base.y + u.t * 2.2, u.base.z); const s = 0.3 + u.t * 0.9; sp.scale.set(s, s, 1); sp.material.opacity = (1 - u.t) * 0.7; });
    waveTex.offset.x = (now / 30000) % 1; waveTex.offset.y = Math.sin(now / 2000) * 0.02;

    // Target ring for tap-to-walk.
    const tg = S.target;
    ring.visible = !!tg; if (tg) { ring.position.set(tg.x / T, 0.04, tg.y / T); const s = 1 + Math.sin(now / 150) * 0.15; ring.scale.set(s, s, s); }

    // Time of day: sky colour, sunlight and glowing windows.
    const h = (save.minutes % 1440) / 60;
    const dusk = Math.min(1, Math.max(0, 1 - Math.abs(h - 18.3) / 1.3) + Math.max(0, 1 - Math.abs(h - 6.3) / 1.0));
    const sky = SKY_DAY.clone().lerp(SKY_DUSK, dusk * 0.8).lerp(SKY_NIGHT, night);
    scene.background.copy(sky); scene.fog.color.copy(sky);
    hemi.intensity = 1.7 - night * 1.25;
    sun.intensity = 2.4 * (1 - night * 0.92);
    sun.color.setRGB(1, 0.96 - dusk * 0.25, 0.87 - dusk * 0.4);
    windowMats.forEach(m => { m.emissiveIntensity = night * 0.85; });
    bulbMat.emissiveIntensity = 0.1 + night * 1.5;
    glowMat.opacity = night * 0.75;

    // Camera follows you from above and behind, a bit further on tall phone screens.
    const fx = p.x / T, fz = p.y / T;
    const aspect = innerWidth / innerHeight;
    const dist = (aspect < 0.8 ? 15 : aspect < 1.2 ? 13.5 : 12.5) * zoom;
    camLook.set(fx, 0.6, fz);
    const want = new THREE.Vector3(fx, dist * 0.86, fz + dist * 0.55);
    if (!camReady) { camPos.copy(want); camReady = true; } else camPos.lerp(want, Math.min(1, dt * 6));
    camera.position.copy(camPos); camera.lookAt(camLook.x, camLook.y, camLook.z - (camPos.z - want.z) * 0);
    sun.position.set(fx - 10, 22, fz + 6); sun.target.position.set(fx, 0, fz);

    // See-through buildings when they hide you.
    const hits = new Set();
    for (const [ox, oy, oz] of [[0, 0.9, 0], [0, 0.1, 0.4], [-0.6, 0.5, 0], [0.6, 0.5, 0]]) {
      const pt = new THREE.Vector3(fx + ox, oy, fz + oz);
      ray.set(camera.position, pt.clone().sub(camera.position).normalize());
      ray.far = camera.position.distanceTo(pt) - 0.2;
      ray.intersectObjects(buildingMeshes, false).forEach(x => hits.add(x.object.userData.place));
    }
    // Buildings close in front of the camera fill the bottom of the screen, so they go see-through too.
    for (const pl of S.PLACES) if (pl.y > fz + 0.5 && pl.y < camPos.z - 1 && Math.abs(pl.x + pl.w / 2 - fx) < pl.w / 2 + 6) hits.add(pl);
    buildings.forEach(b => {
      const want = hits.has(b.userData.place) ? 0.3 : 1;
      b.userData.fade += (want - b.userData.fade) * Math.min(1, dt * 8);
      b.userData.meshes.forEach(m => { (Array.isArray(m.material) ? m.material : [m.material]).forEach(mm => { mm.opacity = b.userData.fade; }); });
    });

    // Speech bubble.
    const bub = S.bubble;
    if (bub) {
      const v = new THREE.Vector3(bub.npc.x / T, bub.npc.dog ? 0.8 : 1.5, bub.npc.y / T).project(camera);
      bubbleEl.classList.remove("hidden");
      bubbleEl.innerHTML = "";
      const b = document.createElement("b"); b.textContent = bub.npc.dog ? "🐕" : bub.npc.name; bubbleEl.appendChild(b);
      bubbleEl.appendChild(document.createTextNode(bub.text));
      bubbleEl.style.left = `${(v.x + 1) / 2 * innerWidth}px`;
      bubbleEl.style.top = `${(1 - v.y) / 2 * innerHeight}px`;
    } else bubbleEl.classList.add("hidden");

    renderer.render(scene, camera);
  }

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 0.8 ? 50 : 42;
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize);
  resize();

  // Tap on the 3D town: buildings first, then people, then the ground.
  const ndc = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function pick(cx, cy) {
    ndc.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera); ray.far = Infinity;
    const npcHit = ray.intersectObjects(npcMeshes, true)[0];
    if (npcHit) { let o = npcHit.object; while (o && !o.userData.npc) o = o.parent; if (o) return [o.userData.npc.x, o.userData.npc.y]; }
    const b = ray.intersectObjects(buildingMeshes, false)[0];
    if (b) { const pl = b.object.userData.place; return [(pl.x + pl.w / 2) * T, (pl.y + pl.h / 2) * T]; }
    const hit = new THREE.Vector3();
    if (!ray.ray.intersectPlane(groundPlane, hit)) return null;
    return [hit.x * T, hit.z * T];
  }

  // Zoom with the mouse wheel or a pinch.
  addEventListener("wheel", e => { if (!api.active) return; zoom = Math.max(0.6, Math.min(1.7, zoom * (e.deltaY > 0 ? 1.08 : 0.92))); }, { passive: true });
  let pinch = null;
  const pts = new Map();
  const c2d = S.canvas2d;
  c2d.addEventListener("pointerdown", e => { pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: zoom }; } });
  c2d.addEventListener("pointermove", e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; zoom = Math.max(0.6, Math.min(1.7, pinch.z * pinch.d / Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])))); } });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
  c2d.addEventListener("pointerup", up); c2d.addEventListener("pointercancel", up);

  // 2D / 3D switch, remembered on this device.
  const btn = document.getElementById("view-btn");
  function setActive(on) {
    api.active = on;
    document.body.classList.toggle("view3d", on);
    canvas.style.display = on ? "block" : "none";
    bubbleEl.classList.add("hidden");
    if (btn) btn.textContent = on ? "🗺️ 2D" : "🎥 3D";
    try { localStorage.setItem(VIEW_KEY, on ? "3d" : "2d"); } catch {}
  }
  btn?.addEventListener("click", () => setActive(!api.active));
  api.frame = frame; api.pick = pick;
  let pref = "3d"; try { pref = localStorage.getItem(VIEW_KEY) || "3d"; } catch {}
  setActive(pref !== "2d");
}
