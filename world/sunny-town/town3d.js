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
  scene.fog = new THREE.Fog(SKY_DAY.clone(), 24, 58);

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

  // ---------- Wind: leaves and grass sway gently (done on the graphics card, so it is cheap) ----------
  const timeU = { value: 0 };
  function windy(mat, strength = 0.06, base = 0.6) {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = timeU;
      sh.vertexShader = "uniform float uTime;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float k = max(0.0, position.y + ${base.toFixed(2)});
          transformed.x += sin(uTime * 1.4 + wp.x * 0.7 + wp.z * 0.4) * ${strength.toFixed(3)} * k;
          transformed.z += cos(uTime * 1.1 + wp.z * 0.6) * ${(strength * 0.6).toFixed(3)} * k;
        #endif`);
    };
    return mat;
  }

  // ---------- Trees (instanced, so hundreds cost very little) ----------
  const trees = S.treeList;
  const byKind = k => trees.filter(t => t.kind === k);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), sc3 = new THREE.Vector3(), upV = new THREE.Vector3(0, 1, 0);
  function instanced(geo, mat, list, place, shadow = true) {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    im.count = list.length;
    list.forEach((t, i) => {
      const r = place(t, i);
      const [x, y, z, s, ry, col, sy] = r;
      q.setFromAxisAngle(upV, ry || 0); m4.compose(v3.set(x, y, z), q, sc3.set(s, sy || s, s));
      im.setMatrixAt(i, m4); if (col) im.setColorAt(i, col);
    });
    im.castShadow = shadow; im.receiveShadow = true;
    scene.add(im);
    return im;
  }
  const rnd = (t, k) => { const h = Math.sin((t.x ?? t[0]) * 12.9898 + (t.y ?? t[1]) * 78.233 + k * 37.719) * 43758.5453; return h - Math.floor(h); };
  const trunkGeo = new THREE.CylinderGeometry(0.06, 0.12, 1.0, 7); trunkGeo.translate(0, 0.5, 0);
  const trunkMat = lambert(0x7a4a22);
  const leafy = [...byKind("oak"), ...byKind("blossom")];
  instanced(trunkGeo, trunkMat, [...leafy, ...byKind("pine")], t => [t.x / T, 0, t.y / T - 0.15, 0.9 + rnd(t, 1) * 0.3]);
  // Branches poking out of the crown.
  const branchGeo = new THREE.CylinderGeometry(0.025, 0.04, 0.5, 5); branchGeo.rotateZ(0.9); branchGeo.translate(0.18, 0.85, 0);
  instanced(branchGeo, trunkMat, leafy, t => [t.x / T, 0, t.y / T - 0.15, 1, rnd(t, 4) * 6], false);
  const blobGeo = new THREE.IcosahedronGeometry(0.5, 2);
  const leafMat = windy(lambert(0xffffff, { flatShading: true }), 0.05, 0.4);
  const greens = ["#2f9e44", "#37b24d", "#2b8a3e", "#40c057", "#51cf66"].map(c => new THREE.Color(c)), pinks = ["#f783ac", "#faa2c1", "#e64980", "#fcc2d7"].map(c => new THREE.Color(c));
  // Each leafy tree is five blobs: darker underneath, lighter on top, for a full round crown.
  [[0, 1.2, 0, 1, 0], [-0.33, 1.0, 0.12, 0.72, 0], [0.34, 1.02, -0.06, 0.75, 1], [0.05, 1.0, -0.33, 0.7, 1], [0.08, 1.55, 0.05, 0.62, 2]].forEach(([ox, oy, oz, ss, tone], k) =>
    instanced(blobGeo, leafMat, leafy, t => {
      const s = (0.9 + rnd(t, 1) * 0.35) * ss;
      const pal = t.kind === "blossom" ? pinks : greens;
      const col = pal[Math.min(pal.length - 1, Math.floor(rnd(t, 2 + k) * 2) + tone)].clone().multiplyScalar(0.85 + tone * 0.1);
      return [t.x / T + ox, oy * (0.9 + rnd(t, 1) * 0.3), t.y / T - 0.15 + oz, s, rnd(t, 5) * 6, col];
    }));
  const appleGeo = new THREE.SphereGeometry(0.06, 6, 4);
  const oaks = byKind("oak");
  instanced(appleGeo, lambert(0xe03131), oaks.flatMap(t => [0, 1, 2, 3].map(i => ({ x: t.x + i, y: t.y, t, i }))), ({ t, i }) => [t.x / T + Math.cos(i * 1.7 + rnd(t, 7)) * 0.5, 0.95 + (i % 2) * 0.35, t.y / T - 0.15 + Math.sin(i * 1.7) * 0.45 + 0.15, 1], false);
  const coneGeo = new THREE.ConeGeometry(0.55, 1.0, 8); coneGeo.translate(0, 0.5, 0);
  const pineMat = windy(lambert(0xffffff, { flatShading: true }), 0.03, 0.2);
  [[0.5, 1.05, "#1e6f3a"], [0.95, 0.85, "#2b8a3e"], [1.35, 0.65, "#37a05a"], [1.7, 0.42, "#51cf66"]].forEach(([y, s, c]) =>
    instanced(coneGeo, pineMat, byKind("pine"), t => [t.x / T, y, t.y / T - 0.15, s * (0.9 + rnd(t, 1) * 0.3), rnd(t, 3), new THREE.Color(c)]));
  // Palm trees with curved trunks and drooping fronds.
  const palms = byKind("palm");
  const palmTrunk = new THREE.CylinderGeometry(0.06, 0.11, 1.8, 7, 6);
  palmTrunk.translate(0, 0.9, 0);
  { const pos = palmTrunk.attributes.position; for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); pos.setX(i, pos.getX(i) + (y / 1.8) ** 2 * 0.35); } palmTrunk.computeVertexNormals(); }
  instanced(palmTrunk, lambert(0xa47148, { flatShading: true }), palms, t => [t.x / T, 0, t.y / T - 0.15, 1, rnd(t, 2) * 6]);
  const frond = new THREE.PlaneGeometry(1.0, 0.26, 4, 1);
  { const pos = frond.attributes.position; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) + 0.5; pos.setY(i, pos.getY(i)); pos.setZ(i, -x * x * 0.35); } frond.rotateX(-Math.PI / 2); frond.translate(0.5, 0, 0); frond.computeVertexNormals(); }
  const frondMat = windy(lambert(0x2f9e44, { side: THREE.DoubleSide }), 0.08, 0.0);
  instanced(frond, frondMat, palms.flatMap(t => [0, 1, 2, 3, 4, 5, 6].map(i => ({ x: t.x, y: t.y + i, t, i }))), ({ t, i }) => {
    const ry = i * (Math.PI * 2 / 7) + rnd(t, 2);
    return [t.x / T + 0.35 * Math.cos(rnd(t, 2) * 6), 1.78, t.y / T - 0.15 + 0.35 * Math.sin(rnd(t, 2) * 6) * 0, 1, ry];
  }, true);
  instanced(new THREE.SphereGeometry(0.07, 6, 4), lambert(0x8d5524), palms.flatMap(t => [0, 1, 2].map(i => ({ x: t.x, y: t.y + i, t, i }))), ({ t, i }) => [t.x / T + 0.35 + Math.cos(i * 2) * 0.08, 1.7, t.y / T - 0.15 + Math.sin(i * 2) * 0.08, 1], false);

  // ---------- 3D grass tufts and flowers on every lawn ----------
  const TL = S.TILES;
  function bladeGeo() {
    const pos = [], col = [];
    const base = new THREE.Color("#3f8f2a"), tip = new THREE.Color("#9be15d");
    for (let b = 0; b < 5; b++) {
      const a = b / 5 * Math.PI * 2 + b, r = 0.06, h = 0.16 + (b % 3) * 0.05, lean = 0.05;
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r, w = 0.025, px = -Math.sin(a) * w, pz = Math.cos(a) * w;
      pos.push(cx - px, 0, cz - pz, cx + px, 0, cz + pz, cx + Math.cos(a) * lean, h, cz + Math.sin(a) * lean);
      col.push(base.r, base.g, base.b, base.r, base.g, base.b, tip.r, tip.g, tip.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }
  const tuftSpots = [], flowerSpots = [];
  for (let y = 0; y < 40; y++) for (let x = 0; x < W; x++) {
    const v = S.at(x, y);
    if (v === TL.G || v === TL.TREE || v === TL.FLOWER) {
      const n = touch ? 2 : 4;
      for (let i = 0; i < n; i++) tuftSpots.push([x + 0.1 + rnd([x, y], i) * 0.8, y + 0.1 + rnd([x, y], i + 9) * 0.8]);
    }
    if (v === TL.FLOWER) for (let i = 0; i < 5; i++) flowerSpots.push([x + 0.15 + rnd([x, y], i + 20) * 0.7, y + 0.15 + rnd([x, y], i + 30) * 0.7, i]);
  }
  const tuftMat = windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.12, 0.0);
  instanced(bladeGeo(), tuftMat, tuftSpots, ([x, z]) => [x, 0, z, 0.9 + rnd([x, z], 1) * 0.6, rnd([x, z], 2) * 6], false);
  const stemGeo = new THREE.CylinderGeometry(0.008, 0.01, 0.22, 4); stemGeo.translate(0, 0.11, 0);
  instanced(stemGeo, windy(lambert(0x2f9e44), 0.12, 0), flowerSpots, ([x, z]) => [x, 0, z, 1], false);
  const petalGeo = new THREE.IcosahedronGeometry(0.05, 0); petalGeo.scale(1, 0.45, 1); petalGeo.translate(0, 0.23, 0);
  const petalCols = ["#ff6b6b", "#ffd43b", "#f783ac", "#ffffff", "#b197fc", "#ff922b"].map(c => new THREE.Color(c));
  instanced(petalGeo, windy(lambert(0xffffff, { flatShading: true }), 0.12, 0), flowerSpots, ([x, z, i]) => [x, 0, z, 1.1, i, petalCols[Math.floor(rnd([x, z], 5) * petalCols.length)]], false);
  const centreGeo = new THREE.SphereGeometry(0.02, 5, 3); centreGeo.translate(0, 0.25, 0);
  instanced(centreGeo, windy(lambert(0xf59f00), 0.12, 0), flowerSpots, ([x, z]) => [x, 0, z, 1], false);
  // Little round bushes beside paths.
  const bushSpots = [];
  for (let y = 1; y < 39; y++) for (let x = 1; x < W - 1; x++) if (S.at(x, y) === TL.G && rnd([x, y], 40) < 0.07) bushSpots.push([x + 0.5, y + 0.5]);
  instanced(new THREE.IcosahedronGeometry(0.3, 1), windy(lambert(0xffffff, { flatShading: true }), 0.03, 0.3), bushSpots, ([x, z]) => [x, 0.18, z, 0.8 + rnd([x, z], 3) * 0.5, rnd([x, z], 4) * 6, greens[Math.floor(rnd([x, z], 6) * 5)].clone().multiplyScalar(0.8), 0.7]);

  // ---------- Kerbs: raised pavement edges along every road ----------
  const kerbs = [];
  const isRoadT = v => v === TL.ROAD || v === TL.CROSS;
  for (let y = 0; y < 40; y++) for (let x = 0; x < W; x++) {
    const v = S.at(x, y);
    if (isRoadT(v) || v === TL.WATER) continue;
    if (isRoadT(S.at(x, y + 1))) kerbs.push([x + 0.5, y + 1 - 0.09, 0]);
    if (isRoadT(S.at(x, y - 1))) kerbs.push([x + 0.5, y + 0.09, 0]);
    if (isRoadT(S.at(x + 1, y))) kerbs.push([x + 1 - 0.09, y + 0.5, Math.PI / 2]);
    if (isRoadT(S.at(x - 1, y))) kerbs.push([x + 0.09, y + 0.5, Math.PI / 2]);
  }
  instanced(new THREE.BoxGeometry(1.0, 0.07, 0.18), lambert(0xdee2e6), kerbs, ([x, z, r]) => [x, 0.035, z, 1, r], false);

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

  // Traffic lights: pole, back plate, hoods over each lamp and a glow when lit.
  const lightMats = {
    red: [lambert(0x3b1d1d), new THREE.MeshBasicMaterial({ color: 0xff3b3b })],
    amber: [lambert(0x3b331a), new THREE.MeshBasicMaterial({ color: 0xffc933 })],
    green: [lambert(0x1d3b22), new THREE.MeshBasicMaterial({ color: 0x3ee070 })],
  };
  const lensGlow = { red: "#ff3b3b", amber: "#ffc933", green: "#3ee070" };
  const glowSprite = c => {
    const [cc, cg] = mk(64, 64); const r = cg.createRadialGradient(32, 32, 1, 32, 32, 32);
    r.addColorStop(0, c); r.addColorStop(1, "rgba(0,0,0,0)"); cg.fillStyle = r; cg.fillRect(0, 0, 64, 64);
    return new THREE.SpriteMaterial({ map: canvasTex(cc), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  };
  const glowMatsTL = Object.fromEntries(Object.entries(lensGlow).map(([k, c]) => [k, glowSprite(c)]));
  const tLights = [];
  const poleGeo = new THREE.CylinderGeometry(0.04, 0.05, 1.55, 8); poleGeo.translate(0, 0.775, 0);
  const headGeo = new THREE.BoxGeometry(0.22, 0.64, 0.16);
  const plateGeo = new THREE.BoxGeometry(0.34, 0.78, 0.03);
  const lensGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.03, 12); lensGeo.rotateX(Math.PI / 2);
  const hoodGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.12, 12, 1, true, -Math.PI / 2, Math.PI); hoodGeo.rotateX(Math.PI / 2); hoodGeo.rotateZ(Math.PI);
  const poleMat = new THREE.MeshPhongMaterial({ color: 0x4a5058, shininess: 60 }), blackMat = lambert(0x1b1e22), plateMat = lambert(0xfcc419);
  const buttonGeo = new THREE.BoxGeometry(0.12, 0.18, 0.08);
  for (const r of S.ROAD_ROWS) for (const c of S.ROAD_COLS) {
    const spots = [["h", (c - 2) * T - 6, r * T - 6, 1], ["h", (c + 4) * T + 6, (r + 2) * T + 6, -1], ["v", (c + 2) * T + 6, (r - 2) * T - 6, 0], ["v", c * T - 6, (r + 4) * T + 6, 2]];
    for (const [axis, x, y, face] of spots) {
      if (axis === "v" && r === 36 && y > 38 * T) continue;
      const g = new THREE.Group();
      const pole = new THREE.Mesh(poleGeo, poleMat); pole.castShadow = true; g.add(pole);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.08, 8), poleMat); base.position.y = 0.04; g.add(base);
      const plate = new THREE.Mesh(plateGeo, plateMat); plate.position.set(0, 1.8, -0.07); g.add(plate);
      const head = new THREE.Mesh(headGeo, blackMat); head.position.y = 1.8; head.castShadow = true; g.add(head);
      const lenses = ["red", "amber", "green"].map((n, i) => {
        const yy = 2.0 - i * 0.2;
        const l = new THREE.Mesh(lensGeo, lightMats[n][0]); l.position.set(0, yy, 0.085); g.add(l);
        const hood = new THREE.Mesh(hoodGeo, blackMat); hood.position.set(0, yy + 0.01, 0.14); g.add(hood);
        const gl = new THREE.Sprite(glowMatsTL[n]); gl.scale.set(0.5, 0.5, 1); gl.position.set(0, yy, 0.16); gl.visible = false; g.add(gl);
        return [n, l, gl];
      });
      const btn = new THREE.Mesh(buttonGeo, plateMat); btn.position.set(0, 0.95, 0.06); g.add(btn);
      g.position.set(x / T, 0, y / T);
      g.rotation.y = axis === "h" ? (face > 0 ? -Math.PI / 2 : Math.PI / 2) : (face === 0 ? Math.PI : 0);
      scene.add(g);
      tLights.push({ axis, lenses });
    }
  }
  // Park benches: wooden slats, iron frames and armrests.
  const slatMat = lambert(0xb5793f), ironMat = new THREE.MeshPhongMaterial({ color: 0x2b2f33, shininess: 50 });
  for (const [bx, by] of [[17, 20], [23, 20], [13.5, 15], [27.5, 15]]) {
    const b = new THREE.Group();
    for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.035, 0.08), slatMat); s.position.set(0, 0.34, -0.1 + i * 0.1); b.add(s); }
    for (let i = 0; i < 2; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.03), slatMat); s.position.set(0, 0.48 + i * 0.12, -0.17); s.rotation.x = -0.15; b.add(s); }
    [-0.4, 0.4].forEach(x => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.3), ironMat); leg.position.set(x, 0.17, 0); b.add(leg);
      const backLeg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.04), ironMat); backLeg.position.set(x, 0.52, -0.18); b.add(backLeg);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.3), ironMat); arm.position.set(x, 0.46, -0.02); b.add(arm);
    });
    b.children.forEach(m => { m.castShadow = true; });
    b.position.set(bx + 0.45, 0, by + 0.5); scene.add(b);
  }
  // Beach umbrellas with stripes, and towels.
  for (const [ux, uy, c] of [[8, 41, "#ff6b6b"], [20, 41.5, "#4dabf7"], [44, 41, "#fcc419"], [56, 41.4, "#9775fa"]]) {
    const u = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 6), lambert(0xf1f3f5)); pole.position.y = 0.75; u.add(pole);
    for (let i = 0; i < 8; i++) {
      const seg = new THREE.Mesh(new THREE.ConeGeometry(0.9, 0.35, 2, 1, true, i * Math.PI / 4, Math.PI / 4), lambert(i % 2 ? "#ffffff" : c, { side: THREE.DoubleSide }));
      seg.position.y = 1.55; seg.castShadow = true; u.add(seg);
    }
    u.position.set(ux + 1, 0, uy + 0.55); scene.add(u);
  }

  // ---------- The pond: shiny water, stone rim, lily pads, reeds and a fountain ----------
  const P = S.pond;
  const ducks = [];
  const fountainDrops = [];
  if (P) {
    const cx = P.x / T, cz = P.y / T, rx = P.rx / T, rz = P.ry / T;
    const water = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshPhongMaterial({ color: 0x3aa0f0, map: waveTex.clone(), transparent: true, opacity: 0.85, shininess: 120, specular: 0xbfe4ff }));
    water.material.map.repeat.set(3, 2);
    water.rotation.x = -Math.PI / 2; water.scale.set(rx - 0.05, rz - 0.05, 1); water.position.set(cx, 0.03, cz);
    water.receiveShadow = true; scene.add(water); api.pondWater = water;
    const rocks = [];
    for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; rocks.push([cx + Math.cos(a) * (rx + 0.05), cz + Math.sin(a) * (rz + 0.05), i]); }
    const rockCols = ["#adb5bd", "#ced4da", "#868e96", "#c9b38a"].map(c => new THREE.Color(c));
    instanced(new THREE.DodecahedronGeometry(0.16, 0), lambert(0xffffff, { flatShading: true }), rocks, ([x, z, i]) => [x, 0.05, z, 0.8 + rnd([x, z], 1) * 0.6, i, rockCols[i % 4], 0.6]);
    const pads = [[-0.6, -0.3], [0.45, 0.4], [0.7, -0.35], [-0.3, 0.55], [-0.75, 0.2]].map(([a, b]) => [cx + a * rx, cz + b * rz]);
    const padGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.02, 16, 1, false, 0.4, Math.PI * 2 - 0.4);
    instanced(padGeo, lambert(0x40c057), pads, ([x, z]) => [x, 0.05, z, 0.8 + rnd([x, z], 2) * 0.5, rnd([x, z], 3) * 6], false);
    const lotus = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08, 0), lambert(0xf783ac, { flatShading: true })); lotus.position.set(pads[1][0], 0.1, pads[1][1]); scene.add(lotus);
    const reeds = [];
    for (let i = 0; i < 26; i++) { const a = 2.3 + (i / 26) * 1.6 + (i % 2) * 3.1; reeds.push([cx + Math.cos(a) * (rx - 0.15), cz + Math.sin(a) * (rz - 0.12), i]); }
    const reedGeo = new THREE.CylinderGeometry(0.012, 0.015, 0.7, 4); reedGeo.translate(0, 0.35, 0);
    instanced(reedGeo, windy(lambert(0x5c940d), 0.1, 0), reeds, ([x, z]) => [x, 0, z, 0.8 + rnd([x, z], 4) * 0.5], false);
    const tipGeo = new THREE.CapsuleGeometry(0.03, 0.12, 2, 5); tipGeo.translate(0, 0.66, 0);
    instanced(tipGeo, windy(lambert(0x7a4a22), 0.1, 0), reeds, ([x, z]) => [x, 0, z, 0.8 + rnd([x, z], 4) * 0.5], false);
    // Fountain in the middle.
    const stoneM = lambert(0xdee2e6);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.22, 20), stoneM); bowl.position.set(cx, 0.11, cz); bowl.castShadow = true; scene.add(bowl);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.6, 10), stoneM); stem.position.set(cx, 0.4, cz); scene.add(stem);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.08, 14), stoneM); top.position.set(cx, 0.72, cz); scene.add(top);
    const dropMat = new THREE.SpriteMaterial({ map: smokeTexPre(), color: 0xbfe6ff, transparent: true, depthWrite: false });
    for (let i = 0; i < 28; i++) { const d = new THREE.Sprite(dropMat); d.scale.set(0.09, 0.09, 1); d.userData = { a: i / 28 * Math.PI * 2, t: (i * 0.37) % 1 }; scene.add(d); fountainDrops.push(d); }
    api.fountain = { cx, cz };
    for (let i = 0; i < 3; i++) {
      const d = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lambert(0xffffff)); body.scale.set(1.35, 0.8, 1); d.add(body);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 5), lambert(0xffffff)); tail.rotation.z = Math.PI / 2 + 0.6; tail.position.set(-0.22, 0.08, 0); d.add(tail);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), lambert(i === 0 ? 0x2b8a3e : 0xffffff)); head.position.set(0.17, 0.15, 0); d.add(head);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 5), lambert(0xfd7e14)); beak.rotation.z = -Math.PI / 2; beak.position.set(0.28, 0.14, 0); d.add(beak);
      [-0.04, 0.04].forEach(z => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.015, 5, 3), new THREE.MeshBasicMaterial({ color: 0 })); e.position.set(0.23, 0.18, z); d.add(e); });
      scene.add(d); ducks.push(d);
    }
    api.pondInfo = { cx, cz, rx, rz };
  }
  function smokeTexPre() {
    const [c, g] = mk(32, 32); const r = g.createRadialGradient(16, 16, 1, 16, 16, 16);
    r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 32, 32);
    return canvasTex(c);
  }

  // ---------- The town boundary: hedges, stone gates, buoys, and countryside beyond ----------
  {
    const hedgeMat = windy(lambert(0x2f7d32, { flatShading: true }), 0.015, 0.2);
    const hedge = [];
    const roadExit = (x, y) => isRoadT(S.at(x, y));
    // North edge (z = 0), west edge (x = 0) and east edge (x = W), on land only.
    for (let x = 0; x < W; x++) if (!roadExit(x, 0)) hedge.push([x + 0.5, -0.25, 0]);
    for (let y = 0; y < 40; y++) { if (!roadExit(0, y)) hedge.push([-0.25, y + 0.5, Math.PI / 2]); if (!roadExit(W - 1, y)) hedge.push([W + 0.25, y + 0.5, Math.PI / 2]); }
    instanced(new THREE.BoxGeometry(1.02, 1.0, 0.5, 2, 2, 1), hedgeMat, hedge, ([x, z, r]) => [x, 0.5, z, 1, r, null, 1], true);
    // Rounded hedge tops.
    instanced(new THREE.IcosahedronGeometry(0.34, 1), hedgeMat, hedge, ([x, z, r]) => [x, 1.0, z, 1, r, new THREE.Color("#37a03c"), 0.6], false);
    // Stone wall in front of the hedge.
    instanced(new THREE.BoxGeometry(1.02, 0.35, 0.18), lambert(0xb8a88a, { flatShading: true }), hedge, ([x, z, r]) => [x + (r ? (x < 1 ? 0.3 : -0.3) : 0), 0.175, z + (r ? 0 : 0.3), 1, r], true);
    // Stone gates where roads leave town, with a welcome sign.
    const gateStone = lambert(0xc9b38a, { flatShading: true }), gateTop = lambert(0xe8590c);
    const gates = [];
    for (const r of S.ROAD_ROWS) { gates.push([0, r + 1, Math.PI / 2]); gates.push([W, r + 1, Math.PI / 2]); }
    for (const c of S.ROAD_COLS) gates.push([c + 1, 0, 0]);
    for (const [gx, gz, rot] of gates) {
      const g = new THREE.Group();
      [-1.25, 1.25].forEach(o => {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.6, 0.45), gateStone); pillar.position.set(o, 1.3, 0); pillar.castShadow = true; g.add(pillar);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.4, 4), gateTop); cap.position.set(o, 2.8, 0); cap.rotation.y = Math.PI / 4; g.add(cap);
      });
      const beam = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.3, 0.3), gateStone); beam.position.y = 2.45; beam.castShadow = true; g.add(beam);
      const sign = labelSprite("🌞 Sunny Town", 0.75, "#fff3bf", "#d9480f"); sign.position.y = 3.05; g.add(sign);
      g.position.set(gx, 0, gz); g.rotation.y = rot; scene.add(g);
    }
    // Buoys in the sea mark where you can swim.
    const buoys = [];
    for (let x = 1; x < W; x += 2) buoys.push([x, 46.2, x]);
    const buoyMats = [lambert(0xff3b3b), lambert(0xffffff)];
    buoys.forEach(([x, z, i]) => { const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), buoyMats[(i / 2) % 2 | 0]); b.position.set(x, 0.08, z); b.userData.bob = i; scene.add(b); api.buoys = api.buoys || []; api.buoys.push(b); });
    const rope = new THREE.Mesh(new THREE.BoxGeometry(W, 0.02, 0.02), lambert(0xffffff)); rope.position.set(W / 2, 0.08, 46.2); scene.add(rope);
    // A lighthouse on the rocks past the west end of the beach.
    const lh = new THREE.Group();
    const rocksM = lambert(0x868e96, { flatShading: true });
    for (let i = 0; i < 6; i++) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9 + (i % 3) * 0.3, 0), rocksM); r.position.set(Math.cos(i) * 1.1, 0.1, Math.sin(i) * 1.1); lh.add(r); }
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 4.5, 16), lambert(0xffffff)); tower.position.y = 2.6; tower.castShadow = true; lh.add(tower);
    [1.5, 3.1].forEach(y => { const band = new THREE.Mesh(new THREE.CylinderGeometry(0.78 - y * 0.05, 0.82 - y * 0.05, 0.5, 16), lambert(0xe03131)); band.position.y = y; lh.add(band); });
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.6, 12), new THREE.MeshBasicMaterial({ color: 0xfff3bf })); lamp.position.y = 5.15; lh.add(lamp);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.6, 12), lambert(0xe03131)); cap.position.y = 5.75; lh.add(cap);
    const beamGeoL = new THREE.ConeGeometry(1.4, 9, 16, 1, true); beamGeoL.rotateZ(Math.PI / 2); beamGeoL.translate(4.5, 0, 0);
    const lhBeam = new THREE.Mesh(beamGeoL, new THREE.MeshBasicMaterial({ color: 0xfff3bf, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    lhBeam.position.y = 5.15; lh.add(lhBeam);
    lh.position.set(-3.5, 0, 44.5); scene.add(lh);
    api.lighthouse = lhBeam;
    // Countryside: a thick forest, rolling hills and snowy mountains far away.
    const forest = [];
    for (let i = 0; i < (touch ? 260 : 420); i++) {
      const side = i % 3, d = 1.3 + rnd([i, 3], 1) * 9;
      const along = rnd([i, 7], 2);
      const [x, z] = side === 0 ? [along * (W + 16) - 8, -d] : side === 1 ? [-d, along * 42 - 2] : [W + d, along * 42 - 2];
      forest.push([x, z, i]);
    }
    instanced(trunkGeo, trunkMat, forest, ([x, z]) => [x, 0, z, 1.1], false);
    instanced(coneGeo, pineMat, forest, ([x, z, i]) => [x, 0.6, z, 1.3 + rnd([x, z], 2) * 0.6, i, greens[i % 3].clone().multiplyScalar(0.75), 1.8 + rnd([x, z], 3)]);
    const hillMat = lambert(0x5fae3a, { flatShading: true });
    for (let i = 0; i < 14; i++) {
      const side = i % 3, along = rnd([i, 11], 1);
      const [x, z] = side === 0 ? [along * (W + 30) - 15, -14 - rnd([i, 2], 2) * 6] : side === 1 ? [-15 - rnd([i, 3], 2) * 5, along * 44 - 4] : [W + 15 + rnd([i, 4], 2) * 5, along * 44 - 4];
      const hill = new THREE.Mesh(new THREE.SphereGeometry(6 + rnd([i, 5], 1) * 4, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), hillMat);
      hill.scale.y = 0.35 + rnd([i, 6], 1) * 0.2; hill.position.set(x, -0.2, z); scene.add(hill);
    }
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Group(), h = 9 + rnd([i, 8], 1) * 7;
      const rock = new THREE.Mesh(new THREE.ConeGeometry(h * 0.7, h, 7), lambert(0x7d8a96, { flatShading: true })); rock.position.y = h / 2; m.add(rock);
      const snow = new THREE.Mesh(new THREE.ConeGeometry(h * 0.25, h * 0.36, 7), lambert(0xffffff, { flatShading: true })); snow.position.y = h * 0.83; m.add(snow);
      m.position.set(i * (W + 40) / 8 - 20, -0.5, -30 - rnd([i, 9], 1) * 8); scene.add(m);
    }
  }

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
    const kid = o.small ? 0.82 : 1;
    body.scale.setScalar(kid);
    const pants = lambert(o.pants || "#364fc7"), shoe = new THREE.MeshPhongMaterial({ color: 0x212529, shininess: 40 });
    const skin = lambert(o.skin);
    const legGeo = new THREE.CapsuleGeometry(0.065, 0.24, 3, 8); legGeo.translate(0, -0.17, 0);
    const legs = [-0.08, 0.08].map(x => {
      const l = new THREE.Mesh(legGeo, pants); l.position.set(x, 0.42, 0); l.castShadow = true;
      const s = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.08, 3, 8), shoe); s.rotation.x = Math.PI / 2; s.position.set(0, -0.37, 0.04); l.add(s);
      body.add(l); return l;
    });
    const shirt = lambert(o.shirt);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.2, 6, 12), shirt); torso.position.y = 0.62; torso.scale.set(1, 1, 0.8); torso.castShadow = true; body.add(torso);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.168, 0.05, 14), lambert(0x343a40)); belt.position.y = 0.46; belt.scale.z = 0.8; body.add(belt);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 6, 14), lambert(S.shade(o.shirt, 0.15))); collar.rotation.x = Math.PI / 2; collar.position.y = 0.82; body.add(collar);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 8), skin); neck.position.y = 0.86; body.add(neck);
    const armGeo = new THREE.CapsuleGeometry(0.05, 0.2, 3, 8); armGeo.translate(0, -0.12, 0);
    const handGeo = new THREE.SphereGeometry(0.05, 8, 6);
    const arms = [-0.22, 0.22].map(x => {
      const a = new THREE.Mesh(armGeo, shirt); a.position.set(x, 0.76, 0); a.castShadow = true;
      const hand = new THREE.Mesh(handGeo, skin); hand.position.y = -0.27; a.add(hand);
      body.add(a); return a;
    });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14), skin); head.position.y = 1.06; head.scale.set(1, 1.02, 0.95); head.castShadow = true; body.add(head);
    [-0.2, 0.2].forEach(x => { const ear = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), skin); ear.position.set(x, 1.05, 0); body.add(ear); });
    // Face: eyes with a sparkle, eyebrows, nose, smile and rosy cheeks.
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff }), pupil = new THREE.MeshBasicMaterial({ color: 0x1f2a36 });
    [-0.072, 0.072].forEach(x => {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), white); e.position.set(x, 1.08, 0.165); e.scale.z = 0.6; body.add(e);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), pupil); p.position.set(x, 1.077, 0.19); body.add(p);
      const sp = new THREE.Mesh(new THREE.SphereGeometry(0.008, 4, 3), white); sp.position.set(x + 0.01, 1.088, 0.212); body.add(sp);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.01), lambert(o.hair)); brow.position.set(x, 1.135, 0.185); brow.rotation.z = x > 0 ? -0.15 : 0.15; body.add(brow);
    });
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), lambert(S.shade(o.skin, -0.06))); nose.position.set(0, 1.04, 0.2); body.add(nose);
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.011, 4, 10, Math.PI), new THREE.MeshBasicMaterial({ color: 0x8a2c2c })); smile.rotation.z = Math.PI; smile.position.set(0, 1.0, 0.185); body.add(smile);
    const cheek = new THREE.MeshBasicMaterial({ color: 0xff9aa2, transparent: true, opacity: 0.7 });
    [-0.12, 0.12].forEach(x => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), cheek); e.position.set(x, 1.01, 0.155); e.scale.z = 0.4; body.add(e); });
    // Hair styles.
    const hairM = lambert(o.hair);
    const style = o.style || ["short", "long", "bun", "spiky", "short"][Math.abs([...(o.name || "you")].reduce((a, c) => a + c.charCodeAt(0), 0)) % 5];
    if (style !== "bald") {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.212, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), hairM); cap.position.y = 1.08; cap.rotation.x = -0.3; body.add(cap);
      const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.205, 14, 6, -0.9, 1.8, Math.PI * 0.3, Math.PI * 0.18), hairM); fringe.position.y = 1.07; body.add(fringe);
    } else {
      [-0.17, 0.17].forEach(x => { const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), hairM); tuft.position.set(x, 1.1, -0.05); body.add(tuft); });
    }
    if (style === "long") { const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.25, 4, 10), hairM); back.position.set(0, 0.95, -0.08); back.scale.z = 0.6; body.add(back); }
    if (style === "bun") { const bun = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), hairM); bun.position.set(0, 1.3, -0.06); body.add(bun); }
    if (style === "spiky") for (let i = 0; i < 6; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 5), hairM); const a = i / 6 * Math.PI * 2; sp.position.set(Math.cos(a) * 0.09, 1.27, Math.sin(a) * 0.09 - 0.02); sp.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); body.add(sp); }
    if (o.hat) {
      const hm = lambert(o.hat);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 18), hm); brim.position.y = 1.22; body.add(brim);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.17, 18), hm); top.position.y = 1.31; body.add(top);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.202, 0.202, 0.04, 18), lambert(S.shade(o.hat, -0.25))); band.position.y = 1.25; body.add(band);
    }
    g.add(contactShadow(0.32));
    g.userData = { legs, arms, body, sig: personSig(o) };
    return g;
  }
  const personSig = o => [o.shirt, o.hat, o.ride].join("|");
  // Soft dark spot under everyone and everything that moves, so they sit on the ground.
  const [csc, csg] = mk(64, 64);
  { const r = csg.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, "rgba(0,0,0,.45)"); r.addColorStop(1, "rgba(0,0,0,0)"); csg.fillStyle = r; csg.fillRect(0, 0, 64, 64); }
  const csMat = new THREE.MeshBasicMaterial({ map: canvasTex(csc), transparent: true, depthWrite: false });
  const csGeo = new THREE.PlaneGeometry(1, 1); csGeo.rotateX(-Math.PI / 2);
  function contactShadow(size, sz) { const m = new THREE.Mesh(csGeo, csMat); m.scale.set(size * 2, 1, (sz || size) * 2); m.position.y = 0.02; m.renderOrder = -1; return m; }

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
    g.add(contactShadow(0.22, 0.3));
    g.userData = { legs, tail, body };
    return g;
  }

  function makeCar(color, opts = {}) {
    const g = new THREE.Group();
    const L = (opts.bus ? 1.35 : 1) * S.CAR_L / T, Wd = S.CAR_W / T;
    const paint = new THREE.MeshPhongMaterial({ color, shininess: 90, specular: 0x666666 });
    const glass = new THREE.MeshPhongMaterial({ color: 0x1e3a55, shininess: 120, specular: 0xaaccee });
    const chrome = new THREE.MeshPhongMaterial({ color: 0xdee2e6, shininess: 120, specular: 0xffffff });
    const dark = lambert(0x2b2f33);
    // Rounded body from a side outline, extruded across the car's width.
    const h0 = 0.14, h1 = 0.46;
    const side = new THREE.Shape();
    side.moveTo(-L / 2, h0); side.lineTo(L / 2 - 0.05, h0); side.quadraticCurveTo(L / 2, h0, L / 2, h0 + 0.08);
    side.lineTo(L / 2, h1 - 0.1); side.quadraticCurveTo(L / 2 - 0.02, h1, L / 2 - 0.15, h1);
    side.lineTo(-L / 2 + 0.1, h1); side.quadraticCurveTo(-L / 2, h1, -L / 2, h1 - 0.1); side.lineTo(-L / 2, h0);
    const bodyGeo = new THREE.ExtrudeGeometry(side, { depth: Wd - 0.08, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3, curveSegments: 6 });
    bodyGeo.translate(0, 0, -(Wd - 0.08) / 2);
    const body = new THREE.Mesh(bodyGeo, paint); body.castShadow = true; g.add(body);
    // Cabin: glass all round with a painted roof.
    const cab = new THREE.Shape();
    const cl = opts.bus ? L * 0.92 : L * 0.55, cx = opts.bus ? 0 : -L * 0.07, ch = opts.bus ? 0.42 : 0.3;
    cab.moveTo(cx - cl / 2, 0); cab.lineTo(cx + cl / 2, 0); cab.lineTo(cx + cl / 2 - (opts.bus ? 0.02 : 0.16), ch); cab.lineTo(cx - cl / 2 + (opts.bus ? 0.02 : 0.1), ch); cab.lineTo(cx - cl / 2, 0);
    const cabGeo = new THREE.ExtrudeGeometry(cab, { depth: Wd * 0.8, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
    cabGeo.translate(0, h1 + 0.02, -Wd * 0.4);
    const cabin = new THREE.Mesh(cabGeo, glass); cabin.castShadow = true; g.add(cabin);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(cl - (opts.bus ? 0.06 : 0.26), 0.05, Wd * 0.84), paint);
    roof.position.set(cx - (opts.bus ? 0 : 0.03), h1 + ch + 0.04, 0); roof.castShadow = true; g.add(roof);
    // Pillars between the windows.
    [-1, 1].forEach(sd => { const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.05, ch, 0.02), paint); pillar.position.set(cx, h1 + 0.02 + ch / 2, sd * (Wd * 0.4 + 0.025)); g.add(pillar); });
    if (opts.bus) for (let i = -2; i <= 2; i++) [-1, 1].forEach(sd => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.02), paint); p.position.set(i * L * 0.18, h1 + 0.23, sd * (Wd * 0.4 + 0.025)); g.add(p); });
    // Wheels with tyres and shiny hubcaps.
    const tyreGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.11, 16); tyreGeo.rotateX(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.115, 10); hubGeo.rotateX(Math.PI / 2);
    const tyre = lambert(0x1b1e22);
    const wheels = [];
    [[L * 0.32, Wd / 2 - 0.02], [L * 0.32, -Wd / 2 + 0.02], [-L * 0.32, Wd / 2 - 0.02], [-L * 0.32, -Wd / 2 + 0.02]].forEach(([x, z]) => {
      const w = new THREE.Group(); w.position.set(x, 0.14, z);
      w.add(new THREE.Mesh(tyreGeo, tyre)); w.add(new THREE.Mesh(hubGeo, chrome));
      g.add(w); wheels.push(w);
    });
    // Bumpers, lights, mirrors, number plates.
    [L / 2 + 0.03, -L / 2 - 0.03].forEach(x => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, Wd - 0.04), dark); b.position.set(x, 0.2, 0); g.add(b); });
    const headM = new THREE.MeshBasicMaterial({ color: 0xfffbe6 });
    const tail = new THREE.MeshBasicMaterial({ color: 0x8a1c1c });
    [Wd / 2 - 0.12, -Wd / 2 + 0.12].forEach(z => {
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), headM); h.scale.x = 0.5; h.position.set(L / 2 + 0.035, 0.36, z); g.add(h);
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.07, 0.14), tail); t.position.set(-L / 2 - 0.035, 0.38, z); g.add(t);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.08), paint); mirror.position.set(cx + cl / 2 - 0.08, h1 + 0.05, Math.sign(z) * (Wd / 2 + 0.05)); g.add(mirror);
    });
    const plateM = lambert(0xfff3bf);
    [L / 2 + 0.065, -L / 2 - 0.065].forEach(x => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.06, 0.2), plateM); p.position.set(x, 0.2, 0); g.add(p); });
    if (opts.bus) { const sign = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.1, 0.5), new THREE.MeshBasicMaterial({ color: 0xffd43b })); sign.position.set(L / 2 + 0.01, h1 + 0.36, 0); g.add(sign); }
    if (!opts.bus && color.toLowerCase() === "#fcc419") { // taxi sign on yellow cars
      const ts = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.12), lambert(0xffffff)); ts.position.set(cx - 0.03, h1 + ch + 0.11, 0); g.add(ts);
    }
    const beam = new THREE.Mesh(beamGeo, beamMat); beam.position.set(L / 2 + 1.3, 0.04, 0); g.add(beam);
    g.add(contactShadow(L * 0.6, Wd * 0.65));
    if (opts.driver) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), lambert(S.player.skin)); d.position.set(cx + 0.02, h1 + 0.17, 0.1); g.add(d);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), lambert(S.player.hat || S.player.hair)); hair.position.set(cx + 0.02, h1 + 0.19, 0.1); g.add(hair);
    }
    g.userData = { tail, wheels };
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
      playerCar.userData.wheels.forEach(w => { w.rotation.z -= (p.carV || 0) / T * dt / 0.14; });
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
      m.userData.wheels.forEach(w => { w.rotation.z -= c.v / T * dt / 0.14; });
    });
    beamMat.opacity = night * 0.55;
    for (const tl of tLights) { const st = S.lightFor(tl.axis); for (const [n, l, gl] of tl.lenses) { l.material = lightMats[n][st === n ? 1 : 0]; gl.visible = st === n; } }

    // Ducks paddle round the pond.
    timeU.value = now / 1000;
    const pi = api.pondInfo;
    if (pi) {
      ducks.forEach((d, i) => { const a = now / 5000 * (i % 2 ? 1 : -1) + i * 2.1; d.position.set(pi.cx + Math.cos(a) * pi.rx * 0.62, 0.06 + Math.sin(now / 400 + i) * 0.01, pi.cz + Math.sin(a) * pi.rz * 0.62); d.rotation.y = -a + (i % 2 ? -Math.PI / 2 : Math.PI / 2); });
      fountainDrops.forEach(d => { const u = d.userData; u.t = (u.t + dt * 0.9) % 1; const r = u.t * 0.42; d.position.set(pi.cx + Math.cos(u.a) * r, 0.78 + u.t * 0.9 - u.t * u.t * 1.6, pi.cz + Math.sin(u.a) * r); });
      api.pondWater.material.map.offset.x = (now / 20000) % 1;
    }
    (api.buoys || []).forEach(b => { b.position.y = 0.08 + Math.sin(now / 700 + b.userData.bob) * 0.04; });
    if (api.lighthouse) { api.lighthouse.rotation.y = now / 1500; api.lighthouse.material.opacity = night * 0.35; }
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
