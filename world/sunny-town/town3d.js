// Sunny Town in 3D. The game rules live in town.js; this file only draws the town with Three.js.
// One tile of the map is one unit in 3D. Map x is 3D x, map y is 3D z, and y points up.
import * as THREE from "./vendor/three.min.js";
import { EffectComposer, RenderPass, GTAOPass, UnrealBloomPass, OutputPass, Sky, Water } from "./vendor/three-addons.js";

const S = window.SunnyTown;
const T = S.T, W = S.W, H = S.H;
const touch = matchMedia("(pointer: coarse)").matches;
const VIEW_KEY = "town:view";
// Graphics quality. Ultra: ambient occlusion, bloom, mirror water on the sea and pond, 4K shadows, extra grass.
// High: bloom, mirror sea, 2K shadows. Low: the light version for slower phones.
const GFX_KEY = "town:gfx";
let GFX = touch ? "high" : "ultra";
try { const g = localStorage.getItem(GFX_KEY); if (["ultra", "high", "low"].includes(g)) GFX = g; } catch {}
const ULTRA = GFX === "ultra", HIGH = GFX !== "low";
// Battery saver keeps the chosen look for the town itself but drops the costly extras (glow, reflections,
// ambient occlusion), draws at normal sharpness, refreshes shadows less often and runs at 30 frames a second.
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const SAVER = lsGet("town:saver") === "1";
const FX = HIGH && !SAVER;   // camera effects and mirror water
const FPS_OPTS = ["auto", "30", "45", "60"];
let FPS_PICK = lsGet("town:fps"); if (!FPS_OPTS.includes(FPS_PICK)) FPS_PICK = touch ? "30" : "auto";
let fpsNow = FPS_PICK === "auto" ? 60 : Number(FPS_PICK);   // the cap in use right now (Auto moves it)
window.SunnyTownGfx = {
  get: () => GFX, set(v) { try { localStorage.setItem(GFX_KEY, v); } catch {} location.reload(); },
  saver: () => SAVER, setSaver(on) { try { localStorage.setItem("town:saver", on ? "1" : "0"); } catch {} location.reload(); },
  // Frame-rate cap: Auto (60 when the computer copes easily, 45 or 30 when it is working hard), 30, 45 or 60.
  // Fast 120/144 Hz screens would otherwise draw over twice as often. Battery saver locks 30.
  pick: () => SAVER ? "30" : FPS_PICK,
  fps: () => SAVER ? 30 : fpsNow,
  setFps(v) { v = String(v); if (!FPS_OPTS.includes(v)) return; try { localStorage.setItem("town:fps", v); } catch {} FPS_PICK = v; fpsNow = v === "auto" ? 60 : Number(v); },
};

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
  // With the film effects on, the picture is drawn (and smoothed) in its own buffer first, so the screen
  // itself needs no extra anti-aliasing (it was paid for twice).
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !touch && !SAVER && !FX, powerPreference: SAVER ? "low-power" : "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, SAVER ? 1 : ULTRA ? 1.5 : HIGH ? (touch ? 1 : 1.25) : 1.25));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;   // shadows are redrawn every other frame (every third in battery saver), see frame()
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Film-like colour: highlights roll off softly like a real camera instead of clipping.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  api.renderer = renderer; api.THREE = THREE;

  const scene = new THREE.Scene(); api.scene = scene;
  const SKY_DAY = new THREE.Color("#bcd8ef"), SKY_DUSK = new THREE.Color("#e8a27a"), SKY_NIGHT = new THREE.Color("#0b1022");
  scene.background = SKY_DAY.clone();
  // Haze that thickens with distance, like real air.
  scene.fog = new THREE.FogExp2(SKY_DAY.clone(), 0.018);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.2, 160);
  let zoom = 1, eyesWas = false;
  camera.layers.enable(1); camera.layers.enable(2);   // layer 2: people, pets and cars (left out of water reflections)   // layer 1: small grass and flowers (left out of water reflections to keep them fast)

  const hemi = new THREE.HemisphereLight(0xcfe3f5, 0x4a5a32, 0.55);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 3.2);
  sun.castShadow = true; sun.shadow.camera.layers.enable(2);
  const SHADOW = HIGH && !SAVER ? 2048 : 1024;
  sun.shadow.mapSize.set(SHADOW, SHADOW);
  const sc = sun.shadow.camera; sc.left = -14; sc.right = 14; sc.top = 14; sc.bottom = -14; sc.near = 1; sc.far = 60;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.025; sun.shadow.radius = touch ? 1.5 : 2.5;
  scene.add(sun); scene.add(sun.target);

  // Sky dome: deep blue overhead, pale haze at the horizon and a glowing sun.
  const skyU = { top: { value: new THREE.Color("#3f78b5") }, horizon: { value: SKY_DAY.clone() }, sunDir: { value: new THREE.Vector3(-0.4, 0.8, 0.3).normalize() }, sunGlow: { value: 1 } };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }",
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform float sunGlow; varying vec3 vDir;
      void main(){ float h = clamp(vDir.y, 0.0, 1.0); vec3 c = mix(horizon, top, pow(h, 0.55));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        c += vec3(1.0, 0.85, 0.6) * (pow(s, 600.0) * 3.0 + pow(s, 12.0) * 0.25) * sunGlow;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 16), skyMat);
  skyDome.renderOrder = -10; skyDome.frustumCulled = false;
  scene.add(skyDome);
  // Stars come out at night.
  const starGeo = new THREE.BufferGeometry(), starPos = [];
  for (let i = 0; i < 600; i++) { const a = Math.random() * Math.PI * 2, b = Math.random() * 1.3 + 0.15; starPos.push(Math.cos(a) * Math.cos(b) * 130, Math.sin(b) * 130, Math.sin(a) * Math.cos(b) * 130); }
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
  const stars = new THREE.Points(starGeo, starMat); stars.frustumCulled = false; scene.add(stars);

  // Reflections: shiny things (cars, glass, water) mirror a soft copy of the sky.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `varying vec3 vDir; void main(){ float h = vDir.y; vec3 sky = mix(vec3(0.78,0.85,0.92), vec3(0.32,0.52,0.78), clamp(h,0.0,1.0));
      vec3 groundC = mix(vec3(0.42,0.44,0.36), vec3(0.25,0.27,0.22), clamp(-h*3.0,0.0,1.0));
      vec3 c = h > 0.0 ? sky : groundC; float s = max(dot(normalize(vDir), normalize(vec3(-0.4,0.8,0.3))),0.0); c += vec3(6.0,5.2,4.0) * pow(s, 300.0);
      gl_FragColor = vec4(c,1.0); }`,
  }));
  envScene.add(envSky);
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;
  // High and Ultra: a physically based sky (real light scattering, sunsets, drifting clouds) that also lights reflections.
  let physSky = null, envSkyScene = null, envRT = null;
  const lastEnvSun = new THREE.Vector3(9, 9, 9); let envAt = -1e9;
  if (HIGH) {
    physSky = new Sky(); physSky.scale.setScalar(450); physSky.frustumCulled = false; physSky.renderOrder = -10;
    const u = physSky.material.uniforms;
    u.turbidity.value = 2.6; u.rayleigh.value = 1.1; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.86;
    u.cloudCoverage.value = 0.38; u.cloudDensity.value = 0.55; u.cloudElevation.value = 0.55; u.cloudScale.value = 0.00022; u.cloudSpeed.value = 0.00003;
    // The scattering model is in real-world brightness; scale it to match the rest of the town's lighting.
    u.skyGain = { value: 0.3 };
    physSky.material.fragmentShader = ("uniform float skyGain;\n" + physSky.material.fragmentShader).replace("gl_FragColor = vec4( texColor, 1.0 );", "gl_FragColor = vec4( texColor * skyGain, 1.0 );");
    physSky.material.needsUpdate = true;
    scene.add(physSky); skyDome.visible = false;
    envSkyScene = new THREE.Scene();
    const envSkyMesh = new THREE.Mesh(physSky.geometry, physSky.material); envSkyMesh.scale.setScalar(40); envSkyScene.add(envSkyMesh);
  }
  function refreshSkyEnv(sunPos) {
    if (!physSky || sunPos.distanceTo(lastEnvSun) < 0.06 || performance.now() - envAt < 4000) return;
    envAt = performance.now();
    lastEnvSun.copy(sunPos);
    // Light from the whole sky, without the sun's disc (the sun itself already lights the town directly).
    const u = physSky.material.uniforms, disc = u.showSunDisc.value; u.showSunDisc.value = 0;
    const old = envRT; envRT = pmrem.fromScene(envSkyScene, 0.01, 0.1, 100); scene.environment = envRT.texture; if (old) old.dispose();
    u.showSunDisc.value = disc;
  }
  scene.environmentIntensity = 0.8;

  // Every surface uses physically based shading: rough things scatter light, smooth things reflect it.
  const lambert = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0, ...extra });
  const canvasTex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = HIGH ? renderer.capabilities.getMaxAnisotropy() : 4; return t; };
  const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };
  const hash2 = (x, y, k = 0) => { let h = (x * 374761393 + y * 668265263 + k * 1442695041) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  // Speckle a canvas with tiny random dots: the grain that makes surfaces look real.
  function grain(g, x0, y0, w, h, cols, n, size = 1) {
    for (let i = 0; i < n; i++) { g.fillStyle = cols[(Math.random() * cols.length) | 0]; const s = size * (0.5 + Math.random()); g.fillRect(x0 + Math.random() * w, y0 + Math.random() * h, s, s); }
  }
  // A tileable normal map made from a height field, for ripples, bark and roughness.
  function normalMapFrom(size, heightFn, strength = 2) {
    const [c, g] = mk(size, size), img = g.createImageData(size, size), hgt = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) hgt[y * size + x] = heightFn(x / size, y / size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const hl = hgt[y * size + (x + size - 1) % size], hr = hgt[y * size + (x + 1) % size], hu = hgt[((y + size - 1) % size) * size + x], hd = hgt[((y + 1) % size) * size + x];
      let nx = (hl - hr) * strength, ny = (hu - hd) * strength, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const i = (y * size + x) * 4; img.data[i] = (nx * 0.5 + 0.5) * 255; img.data[i + 1] = (ny * 0.5 + 0.5) * 255; img.data[i + 2] = (nz * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = canvasTex(c, false); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  const TAU = Math.PI * 2;
  // Surface relief from a painted texture: brighter = higher. Mortar lines, paving joints, roof tiles and
  // window openings (from a mask canvas) become real dents that catch the light. High and Ultra only.
  function reliefFrom(src, strength = 3, mask = null, maskDepth = 1.5, wrap = false) {
    const w = src.width, h = src.height;
    const d = src.getContext("2d").getImageData(0, 0, w, h).data;
    const md = mask ? mask.getContext("2d").getImageData(0, 0, w, h).data : null;
    const hgt = new Float32Array(w * h);
    for (let i = 0, j = 0; i < w * h; i++, j += 4) hgt[i] = (d[j] * 0.3 + d[j + 1] * 0.59 + d[j + 2] * 0.11) / 255 - (md ? md[j] / 255 * maskDepth : 0);
    const [c, g] = mk(w, h), img = g.createImageData(w, h), o = img.data;
    const at = (x, y) => { if (wrap) { x = (x + w) % w; y = (y + h) % h; } else { x = Math.max(0, Math.min(w - 1, x)); y = Math.max(0, Math.min(h - 1, y)); } return hgt[y * w + x]; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let nx = (at(x - 1, y) - at(x + 1, y)) * strength, ny = (at(x, y - 1) - at(x, y + 1)) * strength;
      const l = Math.hypot(nx, ny, 1), k = (y * w + x) * 4;
      o[k] = (nx / l * 0.5 + 0.5) * 255; o[k + 1] = (ny / l * 0.5 + 0.5) * 255; o[k + 2] = (1 / l * 0.5 + 0.5) * 255; o[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = canvasTex(c, false); if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  const waveH = (u, v) => Math.sin(TAU * (u * 3 + v * 2)) * 0.5 + Math.sin(TAU * (u * 7 - v * 5)) * 0.3 + Math.sin(TAU * (u * 13 + v * 11)) * 0.15 + Math.sin(TAU * (-u * 5 + v * 9)) * 0.25;
  const waterNormal = normalMapFrom(touch ? 128 : 256, waveH, 3);

  // ---------- Ground: a realistic painted surface made from the town map ----------
  const TL = S.TILES;
  const GP = touch ? 28 : 40; // texture pixels per tile
  // Tileable surface swatches, filled as patterns so they join up with no seams.
  function swatch(size, base, dots, extra) {
    const [c, g] = mk(size, size);
    g.fillStyle = base; g.fillRect(0, 0, size, size);
    for (const [cols, n, sz] of dots) grain(g, 0, 0, size, size, cols, n, sz);
    if (extra) extra(g, size);
    return c;
  }
  const SW = {
    grass: swatch(160, "#5b7a37", [[["#4d6a2c", "#6a8a41", "#557433", "#7b9a4b", "#42602a"], 2600, 2.2]], (g, n) => {
      for (let i = 0; i < 900; i++) { const x = Math.random() * n, y = Math.random() * n; g.strokeStyle = ["#3f5d26", "#7f9f50", "#6c8c42", "#8aa95a"][i % 4]; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 3, y - 2 - Math.random() * 3); g.stroke(); }
      for (let i = 0; i < 10; i++) { g.fillStyle = "rgba(120,110,60,.10)"; g.beginPath(); g.ellipse(Math.random() * n, Math.random() * n, 6 + Math.random() * 10, 4 + Math.random() * 6, Math.random() * 3, 0, TAU); g.fill(); }
    }),
    asphalt: swatch(128, "#45474a", [[["#3b3d40", "#515357", "#4a4c50", "#5c5e61", "#36383a"], 3500, 1.4], [["#6b6c6e", "#2e3032"], 260, 1.2]], (g, n) => {
      for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? "20,20,22" : "90,90,92"},.08)`; g.beginPath(); g.ellipse(Math.random() * n, Math.random() * n, 10 + Math.random() * 20, 6 + Math.random() * 12, Math.random() * 3, 0, TAU); g.fill(); }
    }),
    concrete: swatch(128, "#b4b1a9", [[["#a9a69e", "#bdbab2", "#c4c1b9", "#9e9b93"], 2600, 1.3]]),
    sand: swatch(128, "#d9c49b", [[["#cdb68b", "#e4d2ac", "#c4ab7e", "#efe0c0", "#b89f73"], 3400, 1.3]]),
    wetsand: swatch(128, "#a8936d", [[["#9c875f", "#b39f7a", "#8f7b56"], 2000, 1.3]]),
    soil: swatch(128, "#5a4230", [[["#4c3727", "#664b37", "#3f2e20", "#735641"], 3000, 1.6]]),
    mud: swatch(64, "#3d3a2c", [[["#35321f", "#4a4634"], 600, 1.5]]),
  };
  // Clay paving blocks for footpaths, in a running bond with grout lines.
  SW.paving = (() => {
    const [c, g] = mk(128, 128);
    g.fillStyle = "#8f8578"; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 16) for (let x = -16; x < 128; x += 32) {
      const ox = (y / 16) % 2 ? 16 : 0, tone = 0.85 + Math.random() * 0.25;
      g.fillStyle = `rgb(${172 * tone | 0},${150 * tone | 0},${122 * tone | 0})`; g.fillRect(x + ox + 1, y + 1, 30, 14);
    }
    grain(g, 0, 0, 128, 128, ["rgba(0,0,0,.12)", "rgba(255,255,255,.1)"], 1500, 1.2);
    return c;
  })();
  const pat = {};
  const [gcv, gcg] = mk(W * GP, H * GP);
  for (const k in SW) pat[k] = gcg.createPattern(SW[k], "repeat");
  const isRoadT = v => v === TL.ROAD || v === TL.CROSS;
  const tileAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? TL.G : S.at(x, y);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = tileAt(x, y), px = x * GP, py = y * GP;
    let p = "grass";
    if (isRoadT(v)) p = "asphalt";
    else if (v === TL.SAND || (v === TL.TREE && y >= 40)) p = "sand";
    else if (v === TL.WATER) p = y < 40 ? "grass" : "wetsand";
    else if (v === TL.PATH) p = "paving";
    else if (v === TL.FIELD) p = "soil";
    else if (v === TL.BUILD || v === TL.DOOR) p = "concrete";
    gcg.fillStyle = pat[p]; gcg.fillRect(px, py, GP, GP);
  }
  // Large soft patches of lighter and darker ground so nothing looks tiled.
  { const [nc, ng] = mk(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const n = hash2(x, y, 5); ng.fillStyle = `rgba(${n < 0.5 ? "30,40,10" : "200,200,150"},${Math.abs(n - 0.5) * 0.5})`; ng.fillRect(x, y, 1, 1); }
    gcg.save(); gcg.imageSmoothingEnabled = true; gcg.globalAlpha = 0.35; gcg.globalCompositeOperation = "soft-light"; gcg.drawImage(nc, 0, 0, W * GP, H * GP); gcg.restore(); }
  // Ploughed furrows on the farm field.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (tileAt(x, y) === TL.FIELD) {
    for (let i = 0; i < 4; i++) { gcg.fillStyle = "rgba(30,20,10,.35)"; gcg.fillRect(x * GP, y * GP + (i + 0.5) * GP / 4, GP, GP / 14); gcg.fillStyle = "rgba(140,110,80,.25)"; gcg.fillRect(x * GP, y * GP + (i + 0.5) * GP / 4 - GP / 14, GP, GP / 18); }
  }
  // Concrete pavements with expansion joints on every side of the roads.
  const PW = GP * 0.34;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = tileAt(x, y); if (isRoadT(v) || v === TL.WATER || v === TL.SAND) continue;
    const px = x * GP, py = y * GP;
    const band = (rx, ry, rw, rh, jx) => {
      gcg.fillStyle = pat.concrete; gcg.fillRect(rx, ry, rw, rh);
      gcg.fillStyle = "rgba(60,58,54,.45)";
      if (jx) gcg.fillRect(rx + rw / 2, ry, 1, rh); else gcg.fillRect(rx, ry + rh / 2, rw, 1);
      gcg.fillStyle = "rgba(0,0,0,.18)"; if (jx) gcg.fillRect(rx, ry, 1, rh); else gcg.fillRect(rx, ry, rw, 1);
    };
    if (isRoadT(tileAt(x, y + 1))) band(px, py + GP - PW, GP, PW, true);
    if (isRoadT(tileAt(x, y - 1))) band(px, py, GP, PW, true);
    if (isRoadT(tileAt(x + 1, y))) band(px + GP - PW, py, PW, GP, false);
    if (isRoadT(tileAt(x - 1, y))) band(px, py, PW, GP, false);
  }
  // Road markings: worn white dashes down the middle, zebra crossings and stop lines.
  const paint = (x, y, w, h, a = 0.85) => { gcg.fillStyle = `rgba(236,236,228,${a})`; gcg.fillRect(x, y, w, h); grain(gcg, x, y, w, h, ["rgba(70,70,72,.55)"], Math.max(2, w * h / 30), 1.2); };
  const inCol = x => S.ROAD_COLS.some(c => x === c || x === c + 1), inRow = y => S.ROAD_ROWS.some(r => y === r || y === r + 1);
  const lw = Math.max(2, GP * 0.07);
  for (const r of S.ROAD_ROWS) for (let x = 0; x < W; x++) {
    if (inCol(x) || tileAt(x, r) === TL.CROSS) continue;
    paint(x * GP + GP * 0.15, (r + 1) * GP - lw / 2, GP * 0.45, lw);
  }
  for (const c of S.ROAD_COLS) for (let y = 0; y < 38; y++) {
    if (inRow(y) || tileAt(c, y) === TL.CROSS) continue;
    paint((c + 1) * GP - lw / 2, y * GP + GP * 0.15, lw, GP * 0.45);
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (tileAt(x, y) === TL.CROSS) {
    const px = x * GP, py = y * GP, n = 3, st = GP / n;
    if (!inCol(x)) for (let i = 0; i < n; i++) paint(px + GP * 0.1, py + i * st + st * 0.2, GP * 0.8, st * 0.6, 0.92);
    else for (let i = 0; i < n; i++) paint(px + i * st + st * 0.2, py + GP * 0.1, st * 0.6, GP * 0.8, 0.92);
  }
  // Oil stains and tyre wear in the lanes.
  for (let i = 0; i < 160; i++) {
    const r = S.ROAD_ROWS[i % 3], x = Math.random() * W, lane = r + 0.5 + (i % 2);
    gcg.fillStyle = "rgba(20,20,20,.10)"; gcg.beginPath(); gcg.ellipse(x * GP, lane * GP, GP * (0.2 + Math.random() * 0.3), GP * 0.08, 0, 0, TAU); gcg.fill();
  }
  // Soil and fallen leaves under each tree.
  for (const t of S.treeList) {
    const x = t.x / T * GP, y = t.y / T * GP;
    const rg2 = gcg.createRadialGradient(x, y, 1, x, y, GP * 0.6); rg2.addColorStop(0, "rgba(60,45,25,.55)"); rg2.addColorStop(1, "rgba(60,45,25,0)");
    gcg.fillStyle = rg2; gcg.beginPath(); gcg.arc(x, y, GP * 0.6, 0, TAU); gcg.fill();
  }
  // Damp sand where the waves reach.
  { const gy = 43 * GP; const wg2 = gcg.createLinearGradient(0, gy - GP * 0.8, 0, gy); wg2.addColorStop(0, "rgba(120,100,70,0)"); wg2.addColorStop(1, "rgba(120,100,70,.55)"); gcg.fillStyle = wg2; gcg.fillRect(0, gy - GP * 0.8, W * GP, GP * 0.8); }
  const groundTex = canvasTex(gcv);
  groundTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, H), lambert(0xffffff, { map: groundTex, roughness: 0.95, ...(HIGH ? { normalMap: reliefFrom(gcv, ULTRA ? 4 : 3), normalScale: new THREE.Vector2(0.9, 0.9) } : {}) }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(W / 2, 0, H / 2);
  ground.receiveShadow = true;
  scene.add(ground);
  // A big grass skirt so the edges never show.
  const skirtTex = canvasTex(SW.grass); skirtTex.wrapS = skirtTex.wrapT = THREE.RepeatWrapping; skirtTex.repeat.set((W + 160) / 4, (H + 160) / 4);
  const skirt = new THREE.Mesh(new THREE.PlaneGeometry(W + 160, H + 160), lambert(0xffffff, { map: skirtTex, roughness: 1 }));
  skirt.rotation.x = -Math.PI / 2; skirt.position.set(W / 2, -0.02, H / 2);
  skirt.receiveShadow = true;
  scene.add(skirt);
  // The sea: deep blue-green water with moving ripples that catch the sun and mirror the sky.
  const seaNormal = waterNormal.clone(); seaNormal.repeat.set((W + 160) / 2.5, 60 / 2.5);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(W + 160, 60), new THREE.MeshStandardMaterial({ color: 0x235f73, roughness: 0.08, metalness: 0.1, normalMap: seaNormal, normalScale: new THREE.Vector2(0.22, 0.22), transparent: true, opacity: 0.82 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(W / 2, 0.03, 43 + 30);
  // Sandy sea floor under the whole sea, so the water looks the same past the town's edges.
  const seabedTex = canvasTex(SW.wetsand); seabedTex.wrapS = seabedTex.wrapT = THREE.RepeatWrapping; seabedTex.repeat.set((W + 160) / 3.2, 60 / 3.2);
  const seabed = new THREE.Mesh(new THREE.PlaneGeometry(W + 160, 60), lambert(0xffffff, { map: seabedTex, roughness: 1 }));
  seabed.rotation.x = -Math.PI / 2; seabed.position.set(W / 2, 0.004, 43 + 30); scene.add(seabed);
  sea.receiveShadow = true;
  scene.add(sea);
  // Many small waves in random directions (whole-number frequencies so the pattern tiles with no seams).
  const WAVES = []; { let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 40; i++) { const kx = Math.round((r() - 0.5) * 30), ky = Math.round((r() - 0.5) * 30); if (!kx && !ky) continue; WAVES.push([kx, ky, r() * TAU, 1 / Math.pow(Math.hypot(kx, ky), 1.2)]); } }
  const waterH = (u, v) => { let h = 0; for (const [kx, ky, ph, a] of WAVES) h += Math.sin(TAU * (u * kx + v * ky) + ph) * a; return h; };
  const mirrorNormals = HIGH ? normalMapFrom(512, waterH, 6) : null;
  const waters = [];
  // Water reflections are a second drawing of the whole town, so each mirror is redrawn only every other frame, once.
  let frameNo = 0, mirrorsOn = true;
  const lazyMirror = w => { const draw = w.onBeforeRender; let done = -1; w.onBeforeRender = (...a) => { if (!mirrorsOn || done === frameNo || (frameNo + w.id) % 2) return; done = frameNo; draw(...a); }; };
  if (FX) {
    const seaW = new Water(new THREE.PlaneGeometry(W + 160, 60), {
      textureWidth: 512, textureHeight: 512, waterNormals: mirrorNormals,
      sunDirection: new THREE.Vector3(0.4, 0.8, 0.3).normalize(), sunColor: 0xfff1dc, waterColor: 0x062d38, distortionScale: 0.9, fog: true,
    });
    seaW.material.uniforms.size.value = 2.2;
    seaW.rotation.x = -Math.PI / 2; seaW.position.set(W / 2, 0.03, 43 + 30);
    scene.add(seaW); sea.visible = false; waters.push(seaW); lazyMirror(seaW);
  }
  // Shallow water near the shore is lighter and clearer.
  const [shc, shg] = mk(4, 64); const shgr = shg.createLinearGradient(0, 0, 0, 64); shgr.addColorStop(0, "rgba(160,200,190,.85)"); shgr.addColorStop(0.15, "rgba(255,255,255,.9)"); shgr.addColorStop(0.25, "rgba(90,160,165,.6)"); shgr.addColorStop(1, "rgba(30,90,110,0)");
  shg.fillStyle = shgr; shg.fillRect(0, 0, 4, 64);
  const shore = new THREE.Mesh(new THREE.PlaneGeometry(W + 160, 3), new THREE.MeshBasicMaterial({ map: canvasTex(shc), transparent: true, depthWrite: false }));
  shore.rotation.x = -Math.PI / 2; shore.position.set(W / 2, 0.035, 44.4); scene.add(shore);

  // ---------- Buildings ----------
  const buildingMeshes = [];   // for tapping and see-through
  const windowMats = [];       // glow at night
  const PX = 64;               // texture pixels per unit
  // Real building materials for each place: brick, stone, painted render, timber or metal sheet.
  const LOOK = {
    home: ["render", "terracotta"], school: ["brick", "slate"], bakery: ["render", "terracotta"], pets: ["brick", "slate"],
    bank: ["stone", "slate"], fire: ["brick", "slate"], market: ["render", "metal"], vet: ["render", "slate"],
    hospital: ["render", "metal"], rosa: ["brick", "terracotta"], kim: ["stone", "slate"], garage: ["metal", "metal"],
    clothes: ["render", "slate"], townhall: ["stone", "slate"], garden: ["timber", "metal"], barn: ["barn", "metal"],
  };
  const muted = (hex, k = 0.6) => "#" + new THREE.Color(hex).lerp(new THREE.Color("#d9d3c5"), k).getHexString();
  function facade(g, w, h, type, p) {
    if (type === "brick") {
      g.fillStyle = "#a99e8c"; g.fillRect(0, 0, w, h);
      const bw = 15, bh = 6;
      for (let y = 0, row = 0; y < h; y += bh, row++) for (let x = (row % 2) * -bw / 2; x < w; x += bw) {
        const t = 0.8 + Math.random() * 0.35, r = 142 * t, gg = 74 * t, b = 56 * t;
        g.fillStyle = `rgb(${r | 0},${gg | 0},${b | 0})`; g.fillRect(x + 0.7, y + 0.7, bw - 1.4, bh - 1.4);
      }
      grain(g, 0, 0, w, h, ["rgba(0,0,0,.18)", "rgba(255,240,220,.12)"], w * h / 18, 1);
    } else if (type === "stone") {
      g.fillStyle = "#9c968a"; g.fillRect(0, 0, w, h);
      for (let y = 0, row = 0; y < h; y += 12, row++) for (let x = (row % 2) * -14; x < w; x += 28) {
        const t = 0.88 + Math.random() * 0.18; g.fillStyle = `rgb(${205 * t | 0},${197 * t | 0},${178 * t | 0})`; g.fillRect(x + 1, y + 1, 26, 10);
      }
      grain(g, 0, 0, w, h, ["rgba(0,0,0,.14)", "rgba(255,255,255,.12)", "rgba(90,80,60,.12)"], w * h / 10, 1);
    } else if (type === "timber" || type === "barn") {
      const base = type === "barn" ? [128, 40, 32] : [138, 108, 78];
      for (let x = 0; x < w; x += 10) { const t = 0.85 + Math.random() * 0.25; g.fillStyle = `rgb(${base[0] * t | 0},${base[1] * t | 0},${base[2] * t | 0})`; g.fillRect(x, 0, 10, h); g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(x + 9, 0, 1, h); }
      grain(g, 0, 0, w, h, ["rgba(0,0,0,.15)", "rgba(255,255,255,.06)"], w * h / 14, 1);
      if (type === "barn") { g.strokeStyle = "#eee8dc"; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4); }
    } else if (type === "metal") {
      for (let x = 0; x < w; x += 6) { g.fillStyle = (x / 6) % 2 ? "#8d9297" : "#a5aaaf"; g.fillRect(x, 0, 6, h); }
      grain(g, 0, 0, w, h, ["rgba(0,0,0,.1)", "rgba(120,80,50,.08)"], w * h / 20, 1);
    } else {
      const col = p.id === "home" && S.save.paint ? muted(S.save.paint, 0.35) : muted(p.wall, 0.45);
      g.fillStyle = col; g.fillRect(0, 0, w, h);
      grain(g, 0, 0, w, h, ["rgba(0,0,0,.07)", "rgba(255,255,255,.08)"], w * h / 6, 1.2);
      // Rain streaks and a little grime near the ground.
      for (let i = 0; i < w / 20; i++) { g.fillStyle = "rgba(60,55,45,.05)"; g.fillRect(Math.random() * w, 0, 2 + Math.random() * 4, h * (0.3 + Math.random() * 0.7)); }
    }
    const dirt = g.createLinearGradient(0, h - 50, 0, h); dirt.addColorStop(0, "rgba(40,35,25,0)"); dirt.addColorStop(1, "rgba(40,35,25,.28)");
    g.fillStyle = dirt; g.fillRect(0, h - 50, w, 50);
  }
  function glassPane(g, x0, y0, ww, wh) {
    const gl = g.createLinearGradient(x0, y0, x0 + ww * 0.4, y0 + wh); gl.addColorStop(0, "#9db3c4"); gl.addColorStop(0.45, "#4f6678"); gl.addColorStop(1, "#22303c");
    g.fillStyle = gl; g.fillRect(x0, y0, ww, wh);
    g.fillStyle = "rgba(255,255,255,.16)"; g.beginPath(); g.moveTo(x0 + ww * 0.15, y0 + wh); g.lineTo(x0 + ww * 0.55, y0); g.lineTo(x0 + ww * 0.75, y0); g.lineTo(x0 + ww * 0.35, y0 + wh); g.fill();
  }
  function wallTexture(p, widthU, hgt, kind, floors) {
    const [c, g] = mk(Math.round(widthU * PX), Math.round(hgt * PX));
    const [e, eg] = mk(c.width, c.height);   // where light glows at night
    const [r, rg] = mk(c.width, c.height);   // how rough each part is (glass is smooth and reflects the sky)
    eg.fillStyle = "#000"; eg.fillRect(0, 0, e.width, e.height);
    rg.fillStyle = "#fff"; rg.fillRect(0, 0, r.width, r.height);
    const [wallType] = LOOK[p.id] || ["render"];
    const shop = ["bakery", "pets", "market", "clothes", "garden", "garage"].includes(p.id);
    facade(g, c.width, c.height, wallType, p);
    // Stone plinth along the bottom and a cornice at the top.
    g.fillStyle = "#7d786e"; g.fillRect(0, c.height - 10, c.width, 10); grain(g, 0, c.height - 10, c.width, 10, ["rgba(0,0,0,.2)"], c.width / 2, 1);
    g.fillStyle = "#d8d3c8"; g.fillRect(0, 0, c.width, 6); g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(0, 6, c.width, 3);
    const fh = PX * (hgt / floors);
    // String course between floors.
    for (let f = 1; f < floors; f++) { const y = c.height - f * fh; g.fillStyle = "rgba(225,220,208,.9)"; g.fillRect(0, y - 3, c.width, 4); g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(0, y + 1, c.width, 2); }
    const cols = Math.max(1, Math.round(widthU));
    const doorCol = kind === "front" ? p.dx - p.x : -1;
    const frame = ["brick", "stone"].includes(wallType) ? "#ece8df" : wallType === "barn" ? "#ece6da" : "#f2f0ea";
    for (let f = 0; f < floors; f++) for (let col = 0; col < cols; col++) {
      const ground = f === 0;
      if (kind === "front" && ground && (col === doorCol || shop)) continue;
      if (kind !== "front" && (col + f) % 3 === 2) continue; // fewer windows on the sides and back
      const x0 = col * PX + 17, y0 = c.height - (f + 1) * fh + 16, ww = PX - 34, wh = fh - 34;
      g.fillStyle = "rgba(0,0,0,.28)"; g.fillRect(x0 - 3, y0 - 3, ww + 8, wh + 8);       // reveal shadow
      g.fillStyle = frame; g.fillRect(x0 - 4, y0 - 4, ww + 8, wh + 8);
      glassPane(g, x0, y0, ww, wh);
      g.fillStyle = frame; g.fillRect(x0 + ww / 2 - 1.5, y0, 3, wh); g.fillRect(x0, y0 + wh * 0.38, ww, 2.5);
      // Curtains inside some windows.
      if (hash2(col, f, p.x) < 0.5) { g.fillStyle = "rgba(220,205,180,.55)"; g.fillRect(x0, y0, ww * 0.18, wh); g.fillRect(x0 + ww * 0.82, y0, ww * 0.18, wh); }
      g.fillStyle = "#cfc9bc"; g.fillRect(x0 - 7, y0 + wh + 3, ww + 14, 4);              // stone sill
      g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(x0 - 7, y0 + wh + 7, ww + 14, 2);
      if (wallType === "brick") { g.fillStyle = "#6e3a2a"; g.fillRect(x0 - 6, y0 - 9, ww + 12, 5); }  // brick lintel
      if (hash2(col, f, p.y) < 0.75) { eg.fillStyle = hash2(col, f, 3) < 0.5 ? "#ffcf80" : "#ffe2a8"; eg.fillRect(x0, y0, ww, wh); }
      rg.fillStyle = "#222"; rg.fillRect(x0, y0, ww, wh);
    }
    if (kind === "front") {
      if (shop) { // shop front: big glass windows, a fascia board and a canvas awning
        const y0 = c.height - fh + 30, sh = fh - 40;
        const fascia = muted(p.roof, 0.25);
        g.fillStyle = fascia; g.fillRect(0, y0 - 26, c.width, 18); g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(0, y0 - 8, c.width, 3);
        const panes = [[6, doorCol * PX - 10], [(doorCol + 1) * PX + 4, c.width - (doorCol + 1) * PX - 10]];
        for (const [x, w] of panes) if (w > 4) {
          g.fillStyle = "#2b2f33"; g.fillRect(x - 3, y0 - 3, w + 6, sh + 6);
          glassPane(g, x, y0, w, sh);
          // Goods on display behind the glass.
          for (let i = 0; i < w / 14; i++) { g.fillStyle = `hsla(${(i * 47 + p.x * 13) % 360},35%,55%,.55)`; g.fillRect(x + 4 + i * 14, y0 + sh - 18 - (i % 3) * 5, 10, 14 + (i % 3) * 5); }
          for (let k = 1; k < 3; k++) { g.fillStyle = "#2b2f33"; g.fillRect(x + w * k / 3 - 1, y0, 2, sh); }
          eg.fillStyle = "#ffdca0"; eg.fillRect(x, y0, w, sh);
          rg.fillStyle = "#1a1a1a"; rg.fillRect(x, y0, w, sh);
        }
        const aw = muted(p.roof, 0.15);
        for (let x = 0; x < c.width; x += 14) {
          g.fillStyle = (x / 14) % 2 ? "#e9e4d8" : aw;
          g.beginPath(); g.moveTo(x, y0 - 8); g.lineTo(x + 14, y0 - 8); g.lineTo(x + 14, y0 + 6); g.lineTo(x, y0 + 6); g.fill();
        }
        g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(0, y0 + 6, c.width, 6);
      }
      // Front door in a stone surround, with a fanlight.
      const dx0 = doorCol * PX + 16, dw = PX - 32, dh = Math.min(fh - 8, 74);
      g.fillStyle = "#d8d2c4"; g.fillRect(dx0 - 7, c.height - dh - 20, dw + 14, dh + 12);
      g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(dx0 - 2, c.height - dh - 13, dw + 4, dh + 4);
      glassPane(g, dx0, c.height - dh - 12, dw, 10);
      const doorCol0 = shop ? "#2d3a40" : ["#3b2a20", "#24384a", "#4a2424", "#2d4030"][(p.x + p.y) % 4];
      const dgr = g.createLinearGradient(dx0, 0, dx0 + dw, 0); dgr.addColorStop(0, S.shade(doorCol0, 0.1)); dgr.addColorStop(1, doorCol0);
      g.fillStyle = dgr; g.fillRect(dx0, c.height - dh, dw, dh - 10);
      if (shop) { glassPane(g, dx0 + 4, c.height - dh + 4, dw - 8, dh - 22); rg.fillStyle = "#222"; rg.fillRect(dx0 + 4, c.height - dh + 4, dw - 8, dh - 22); }
      else { g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 1.5; g.strokeRect(dx0 + 5, c.height - dh + 5, dw - 10, (dh - 20) / 2 - 3); g.strokeRect(dx0 + 5, c.height - dh / 2 - 3, dw - 10, (dh - 20) / 2 - 3); }
      g.fillStyle = "#c9a227"; g.beginPath(); g.arc(dx0 + dw - 6, c.height - dh / 2 - 6, 2, 0, TAU); g.fill();
      eg.fillStyle = "#4a3518"; eg.fillRect(dx0, c.height - dh - 12, dw, 10);
    }
    return [canvasTex(c), canvasTex(e), canvasTex(r, false)];
  }
  // Roof coverings: rows of clay tiles, slate or ribbed metal, each piece a slightly different shade.
  const roofTexs = {}, roofNormals = {};
  for (const [kind, base] of [["terracotta", [160, 78, 52]], ["slate", [74, 80, 88]], ["metal", [96, 104, 110]]]) {
    const [c, g] = mk(128, 128);
    if (kind === "metal") {
      for (let x = 0; x < 128; x += 8) { const gr = g.createLinearGradient(x, 0, x + 8, 0); gr.addColorStop(0, `rgb(${base.map(v => v * 1.15 | 0)})`); gr.addColorStop(1, `rgb(${base.map(v => v * 0.75 | 0)})`); g.fillStyle = gr; g.fillRect(x, 0, 8, 128); }
      grain(g, 0, 0, 128, 128, ["rgba(110,70,40,.12)", "rgba(0,0,0,.1)"], 900, 1.5);
    } else {
      g.fillStyle = `rgb(${base.map(v => v * 0.55 | 0)})`; g.fillRect(0, 0, 128, 128);
      const tw = kind === "slate" ? 16 : 13, th = kind === "slate" ? 12 : 11;
      for (let y = 0, row = 0; y < 128; y += th, row++) for (let x = (row % 2) * -tw / 2; x < 128; x += tw) {
        const t = 0.8 + Math.random() * 0.35;
        const gr = g.createLinearGradient(0, y, 0, y + th); gr.addColorStop(0, `rgb(${base.map(v => v * t * 0.8 | 0)})`); gr.addColorStop(1, `rgb(${base.map(v => Math.min(255, v * t * 1.1) | 0)})`);
        g.fillStyle = gr; kind === "slate" ? g.fillRect(x + 0.5, y, tw - 1, th - 1) : (g.beginPath(), g.ellipse(x + tw / 2, y + th - 3, tw / 2 - 0.5, th - 2, 0, Math.PI, TAU), g.fillRect(x + 0.5, y, tw - 1, th - 3), g.fill());
      }
      grain(g, 0, 0, 128, 128, ["rgba(0,0,0,.12)", "rgba(255,255,255,.06)", "rgba(80,90,50,.1)"], 1400, 1.2);
    }
    const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.5, 0.5); roofTexs[kind] = t;
    if (HIGH) { const n = reliefFrom(c, 5, null, 0, true); n.repeat.set(0.5, 0.5); roofNormals[kind] = n; }
  }
  const roofTex = roofTexs.slate;
  const brickTex = (() => { const [c, g] = mk(64, 64); facade(g, 64, 64, "brick", {}); return canvasTex(c); })();
  const signs = [];
  function labelSprite(text, scale = 1, bg = "rgba(30,34,40,.85)", fg = "#f8f9fa") {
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
  function makeBuilding(p) {
    const group = new THREE.Group();
    const floors = p.h >= 6 ? 3 : 2;
    const hgt = floors * 1.3 + 0.25;
    const [frontMap, frontGlow, frontRough] = wallTexture(p, p.w, hgt, "front", floors);
    const [sideMap, sideGlow, sideRough] = wallTexture(p, p.h, hgt, "side", floors);
    const [backMap, backGlow, backRough] = wallTexture(p, p.w, hgt, "back", floors);
    const wm = (map, glow, rough) => { const m = new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0, roughnessMap: rough, roughness: 1, metalness: 0, transparent: true, ...(HIGH ? { normalMap: reliefFrom(map.image, 4, glow.image, 0.6), normalScale: new THREE.Vector2(1, 1) } : {}) }); windowMats.push(m); return m; };
    const roofKind = (LOOK[p.id] || [0, "slate"])[1];
    const roofMat = new THREE.MeshStandardMaterial({ map: roofTexs[roofKind], normalMap: roofNormals[roofKind] || null, roughness: roofKind === "metal" ? 0.5 : 0.85, metalness: roofKind === "metal" ? 0.4 : 0, transparent: true });
    const mats = [wm(sideMap, sideGlow, sideRough), wm(sideMap, sideGlow, sideRough), roofMat, roofMat, wm(frontMap, frontGlow, frontRough), wm(backMap, backGlow, backRough)];
    const box = new THREE.Mesh(new THREE.BoxGeometry(p.w, hgt, p.h), mats);
    box.position.set(p.w / 2, hgt / 2, p.h / 2);
    box.castShadow = true; box.receiveShadow = true;
    group.add(box);
    // Pitched roof running east to west.
    const rh = Math.min(1.7, p.h * 0.3);
    const shape = new THREE.Shape([new THREE.Vector2(-p.h / 2 - 0.25, 0), new THREE.Vector2(p.h / 2 + 0.25, 0), new THREE.Vector2(0, rh)]);
    const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: p.w + 0.4, bevelEnabled: false });
    roofGeo.translate(0, 0, -(p.w + 0.4) / 2);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.rotation.y = Math.PI / 2; roof.position.set(p.w / 2, hgt, p.h / 2);
    roof.castShadow = true;
    group.add(roof);
    // Ridge line in a lighter colour.
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.5, 0.1, 0.2), lambert(roofKind === "terracotta" ? 0x8a3e28 : 0x3d4247, { transparent: true }));
    ridge.position.set(p.w / 2, hgt + rh, p.h / 2);
    group.add(ridge);
    if (["home", "rosa", "kim"].includes(p.id)) {
      const ch = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 0.4), lambert(0xffffff, { transparent: true, map: brickTex }));
      ch.position.set(p.w - 0.7, hgt + rh * 0.6, p.h / 2 - 0.4); ch.castShadow = true;
      group.add(ch);
      chimneys.push(new THREE.Vector3(p.x + p.w - 0.7, hgt + rh * 0.6 + 0.6, p.y + p.h / 2 - 0.4));
    }
    if (HIGH) {
      // A stone plinth round the bottom, a cornice under the roof, gutters with downpipes, and a canopy over the door.
      const stoneM = lambert(0x8f897d, { roughness: 0.95, transparent: true }), trimM = lambert(0xe2ddd2, { roughness: 0.8, transparent: true }), gutterM = lambert(0x3a3f44, { metalness: 0.6, roughness: 0.4, transparent: true });
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.06, 0.14, p.h + 0.06), stoneM); plinth.position.set(p.w / 2, 0.07, p.h / 2); plinth.castShadow = plinth.receiveShadow = true; group.add(plinth);
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.16, 0.14, p.h + 0.16), trimM); cornice.position.set(p.w / 2, hgt - 0.07, p.h / 2); cornice.castShadow = true; group.add(cornice);
      for (let f = 1; f < floors; f++) { const band = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.05, 0.06, p.h + 0.05), trimM); band.position.set(p.w / 2, f * 1.3 + 0.12, p.h / 2); group.add(band); }
      const gGeo = new THREE.CylinderGeometry(0.055, 0.055, p.w + 0.4, 10); gGeo.rotateZ(Math.PI / 2);
      for (const sd of [-1, 1]) { const gt = new THREE.Mesh(gGeo, gutterM); gt.position.set(p.w / 2, hgt + 0.02, p.h / 2 + sd * (p.h / 2 + 0.3)); group.add(gt); }
      const dpGeo = new THREE.CylinderGeometry(0.035, 0.035, hgt, 8);
      for (const [x, z] of [[0.15, p.h + 0.05], [p.w - 0.15, p.h + 0.05], [0.15, -0.05], [p.w - 0.15, -0.05]]) { const dp = new THREE.Mesh(dpGeo, gutterM); dp.position.set(x, hgt / 2, z); dp.castShadow = true; group.add(dp); }
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.5), roofMat); canopy.position.set(p.dx - p.x + 0.5, 1.12, p.h + 0.24); canopy.rotation.x = 0.12; canopy.castShadow = true; group.add(canopy);
      for (const sx of [-0.52, 0.52]) { const br = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.46), gutterM); br.position.set(p.dx - p.x + 0.5 + sx, 1.07, p.h + 0.22); br.rotation.x = 0.5; group.add(br); }
    }
    // Door step.
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.3), lambert(0xb9b4aa));
    step.position.set(p.dx - p.x + 0.5, 0.04, p.h + 0.12);
    group.add(step);
    group.position.set(p.x, 0, p.y);
    const sign = labelSprite(`${p.icon} ${p.name}`, Math.min(0.7, 0.45 + p.w * 0.03));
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
  // ---------- Fewer draw calls: meshes that never move are joined into one mesh per material ----------
  // Each mesh is one "draw call" for the graphics card, so a lamp post made of 8 parts costs 8. Joining all the
  // still parts that share a material (per area of the map, so off-screen areas are still skipped) costs one.
  function joinGeometries(list, toLocal) {
    // list: [{ geo, matrix }] -> one indexed geometry with position, normal and (if any have it) uv.
    const withUv = list.some(e => e.geo.attributes.uv), withCol = list.some(e => e.geo.attributes.color);
    let nv = 0, ni = 0;
    for (const e of list) { const c = e.geo.attributes.position.count; nv += c; ni += e.geo.index ? e.geo.index.count : c; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = withUv ? new Float32Array(nv * 2) : null, col = withCol ? new Float32Array(nv * 3).fill(1) : null;
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const nm = new THREE.Matrix3(), pv = new THREE.Vector3();
    let vo = 0, io = 0;
    for (const { geo, matrix } of list) {
      const m = toLocal ? new THREE.Matrix4().multiplyMatrices(toLocal, matrix) : matrix;
      nm.getNormalMatrix(m);
      const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, C = geo.attributes.color, c = P.count;
      for (let i = 0; i < c; i++) {
        pv.fromBufferAttribute(P, i).applyMatrix4(m); pos.set([pv.x, pv.y, pv.z], (vo + i) * 3);
        if (N) { pv.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.set([pv.x, pv.y, pv.z], (vo + i) * 3); }
        if (uv && U) uv.set([U.getX(i), U.getY(i)], (vo + i) * 2);
        if (col && C) col.set([C.getX(i), C.getY(i), C.getZ(i)], (vo + i) * 3);
      }
      if (geo.index) for (let i = 0; i < geo.index.count; i++) idx[io++] = geo.index.getX(i) + vo; else for (let i = 0; i < c; i++) idx[io++] = vo + i;
      vo += c;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    if (uv) g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); if (col) g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  const canJoin = o => o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && !o.userData.keep && !o.morphTargetInfluences && o.geometry.attributes.position && !!o.geometry.attributes.normal;
  // Join the still parts inside one moving thing (a car): the result moves with it.
  function joinWithin(root, skip) {
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), buckets = new Map();
    root.traverse(o => { if (o === root || !canJoin(o) || skip(o)) return; const k = o.material.uuid + "|" + o.castShadow + o.receiveShadow + "|" + o.renderOrder + "|" + o.layers.mask; if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(o); });
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      const m = new THREE.Mesh(joinGeometries(list.map(o => ({ geo: o.geometry, matrix: o.matrixWorld })), inv), list[0].material);
      Object.assign(m, { castShadow: list[0].castShadow, receiveShadow: list[0].receiveShadow, renderOrder: list[0].renderOrder }); m.layers.mask = list[0].layers.mask;
      list.forEach(o => o.parent.remove(o)); root.add(m);
    }
  }
  // Join the still scenery (lamps, benches, signs, fences, gates...) in world space, in areas of 16 x 16 tiles.
  function joinScenery() {
    const buckets = new Map(); let before = 0;
    scene.updateMatrixWorld(true);
    for (const top of [...scene.children]) {
      if (top.type !== "Group" || Object.keys(top.userData).length) continue;
      top.traverse(o => {
        if (!canJoin(o)) return;
        const c = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld), area = Math.max(-1, Math.min(4, Math.floor(c.x / 16))) + "," + Math.max(-1, Math.min(3, Math.floor(c.z / 16)));
        const k = area + "|" + o.material.uuid + "|" + o.castShadow + o.receiveShadow + "|" + o.renderOrder + "|" + o.layers.mask;
        if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(o); before++;
      });
    }
    let after = 0;
    for (const list of buckets.values()) {
      after++;
      if (list.length < 2) continue;
      const m = new THREE.Mesh(joinGeometries(list.map(o => ({ geo: o.geometry, matrix: o.matrixWorld }))), list[0].material);
      Object.assign(m, { castShadow: list[0].castShadow, receiveShadow: list[0].receiveShadow, renderOrder: list[0].renderOrder }); m.layers.mask = list[0].layers.mask;
      list.forEach(o => o.parent.remove(o)); scene.add(m);
    }
    api.joined = [before, after];
  }
  const rnd = (t, k) => { const h = Math.sin((t.x ?? t[0]) * 12.9898 + (t.y ?? t[1]) * 78.233 + k * 37.719) * 43758.5453; return h - Math.floor(h); };
  // Bark: grey-brown with vertical cracks.
  const barkTex = (() => { const [c, g] = mk(64, 128); g.fillStyle = "#5a4a3c"; g.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 70; i++) { g.fillStyle = ["#3e3229", "#6e5d4d", "#4b3e33", "#7a6a5a"][i % 4]; g.fillRect(Math.random() * 64, Math.random() * 128, 1 + Math.random() * 2.5, 10 + Math.random() * 40); }
    const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  // Foliage: hundreds of little leaves on a see-through card, so crowns have ragged, leafy edges.
  function leafTexture(cols, n, shape = "leaf") {
    const [c, g] = mk(256, 256);
    for (let i = 0; i < n; i++) {
      const x = Math.random() * 256, y = Math.random() * 256, a = Math.random() * TAU, l = shape === "needle" ? 7 + Math.random() * 6 : 4 + Math.random() * 4;
      g.fillStyle = cols[(Math.random() * cols.length) | 0];
      g.save(); g.translate(x, y); g.rotate(a); g.beginPath();
      if (shape === "needle") g.fillRect(-l, -0.9, l * 2, 1.8); else g.ellipse(0, 0, l, l * 0.5, 0, 0, TAU);
      g.fill(); g.restore();
    }
    const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  const leafTex = leafTexture(["#2f4a1f", "#3c5c27", "#4a6e2f", "#56793a", "#2a401b", "#678a45", "#7c9b52", "#8aa65e"], 1300);
  const blossomTex = leafTexture(["#e8a7b8", "#f2c4d0", "#d98aa0", "#fbe1e7", "#4a6e2f", "#c97a92"], 1300);
  const needleTex = leafTexture(["#1f3a22", "#2a4a2a", "#335a33", "#1a3020", "#3f6a3a"], 3200, "needle");
  // Leaves between the camera and you fade into a fine see-through pattern, so trees never hide you.
  const seeU = { uPlayer: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() } };
  function seeThrough(mat) {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = sh => {
      prev && prev(sh);
      Object.assign(sh.uniforms, seeU);
      sh.vertexShader = "varying vec3 vWP;\n" + sh.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
        vec4 wpS = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wpS = instanceMatrix * wpS;
        #endif
        vWP = (modelMatrix * wpS).xyz;`);
      sh.fragmentShader = "uniform vec3 uPlayer; uniform vec3 uCam; varying vec3 vWP;\n" + sh.fragmentShader.replace("void main() {", `void main() {
        vec3 seg = uPlayer - uCam; float tt = clamp(dot(vWP - uCam, seg) / dot(seg, seg), 0.0, 1.0);
        float dd = length(vWP - (uCam + seg * tt));
        if (tt < 0.97 && dd < 1.1) { float k = smoothstep(1.1, 0.5, dd) * 0.85; if (fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) < k) discard; }`);
    };
    return mat;
  }
  const foliage = (map, sway = 0.04, base = 0.4) => seeThrough(windy(lambert(0xffffff, { map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 }), sway, base));
  // A lumpy ball geometry for leaf clumps.
  function clumpGeo(r, detail = 2) {
    const g = new THREE.IcosahedronGeometry(r, detail), pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { v3.fromBufferAttribute(pos, i); const n = 1 + Math.sin(v3.x * 9) * 0.08 + Math.cos(v3.y * 11 + v3.z * 7) * 0.08; pos.setXYZ(i, v3.x * n, v3.y * n * 0.85, v3.z * n); }
    g.computeVertexNormals(); return g;
  }
  const trunkGeo = new THREE.CylinderGeometry(0.06, 0.13, 1.0, 9, 3);
  { const pos = trunkGeo.attributes.position; for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); pos.setX(i, pos.getX(i) + Math.sin(y * 3) * 0.02); } }
  trunkGeo.translate(0, 0.5, 0); trunkGeo.computeVertexNormals();
  const trunkMat = lambert(0xffffff, { map: barkTex, roughness: 0.95 });
  const leafy = [...byKind("oak"), ...byKind("blossom")];
  instanced(trunkGeo, trunkMat, leafy, t => [t.x / T, 0, t.y / T - 0.15, 1.2 + rnd(t, 1) * 0.3, rnd(t, 9) * 6, null, 1.3 + rnd(t, 1) * 0.3]);
  // Big branches reaching up into the crown.
  const branchGeo = new THREE.CylinderGeometry(0.02, 0.04, 0.6, 6); branchGeo.rotateZ(0.7); branchGeo.translate(0.2, 1.35, 0);
  [0, 2.1, 4.2].forEach(k => instanced(branchGeo, trunkMat, leafy, t => [t.x / T, 0, t.y / T - 0.15, 1, rnd(t, 4) * 6 + k], false));
  const leafMat = foliage(leafTex), blossomMat = foliage(blossomTex);
  const greens = ["#4f6e33", "#5b7a3a", "#466530", "#62823f", "#557536"].map(c => new THREE.Color(c));
  const tint = (t, k) => new THREE.Color(1, 1, 1).multiplyScalar(0.8 + rnd(t, k) * 0.35);
  // Each broad-leaf tree is a crown of eight clumps: big ones in the middle, smaller ones round the edge.
  const clumps = [[0, 2.35, 0, 0.62], [-0.5, 2.05, 0.15, 0.48], [0.52, 2.1, -0.08, 0.5], [0.08, 2.0, -0.5, 0.46], [-0.1, 2.0, 0.5, 0.45], [0.1, 2.8, 0.05, 0.45], [-0.35, 2.55, -0.3, 0.38], [0.38, 2.6, 0.3, 0.38]];
  const clumpG = clumpGeo(1, ULTRA ? 2 : 1);
  for (const [kind, mat] of [["oak", leafMat], ["blossom", blossomMat]]) {
    const list = byKind(kind); if (!list.length) continue;
    clumps.forEach(([ox, oy, oz, ss], k) => instanced(clumpG, mat, list, t => {
      const s = (0.95 + rnd(t, 1) * 0.3) * ss * 0.85;
      return [t.x / T + ox * 0.8, oy * 0.82 * (0.95 + rnd(t, 1) * 0.15), t.y / T - 0.15 + oz * 0.8, s, rnd(t, 5 + k) * 6, tint(t, 2 + k), s * 0.9];
    }));
  }
  const appleGeo = new THREE.SphereGeometry(0.035, 6, 4);
  const oaks = byKind("oak");
  instanced(appleGeo, lambert(0x9c1c1c, { roughness: 0.5 }), oaks.flatMap(t => [0, 1, 2, 3].map(i => ({ x: t.x + i, y: t.y, t, i }))), ({ t, i }) => [t.x / T + Math.cos(i * 1.7 + rnd(t, 7)) * 0.55, 1.6 + (i % 2) * 0.3, t.y / T - 0.15 + Math.sin(i * 1.7) * 0.5 + 0.1, 1], false);
  // Conifers: tiers of needle-covered branches getting narrower to a pointed top.
  const coneGeo = new THREE.ConeGeometry(0.55, 1.0, 12, 3, true); coneGeo.translate(0, 0.5, 0);
  { const pos = coneGeo.attributes.position; for (let i = 0; i < pos.count; i++) { v3.fromBufferAttribute(pos, i); const a = Math.atan2(v3.z, v3.x), n = 1 + Math.sin(a * 6) * 0.1; if (v3.y < 0.05) pos.setY(i, v3.y - 0.12 * (1 + Math.sin(a * 5))); pos.setX(i, v3.x * n); pos.setZ(i, v3.z * n); } coneGeo.computeVertexNormals(); }
  const pineMat = foliage(needleTex, 0.02, 0.2);
  const pines = byKind("pine");
  instanced(trunkGeo, trunkMat, pines, t => [t.x / T, 0, t.y / T - 0.15, 1.1, 0, null, 1.4]);
  [[0.5, 1.0], [1.0, 0.84], [1.5, 0.68], [1.95, 0.5], [2.35, 0.32]].forEach(([y, sz], k) =>
    instanced(coneGeo, pineMat, pines, t => [t.x / T, y * (0.95 + rnd(t, 1) * 0.15), t.y / T - 0.15, sz * (0.9 + rnd(t, 1) * 0.25), rnd(t, 3 + k) * 6, tint(t, 8 + k), sz * 1.1]));
  // Palm trees: ringed, curved trunks and long feathery fronds.
  const palms = byKind("palm");
  const palmBark = (() => { const [c, g] = mk(32, 64); g.fillStyle = "#8a7558"; g.fillRect(0, 0, 32, 64); for (let y = 0; y < 64; y += 6) { g.fillStyle = "#5e4d38"; g.fillRect(0, y, 32, 2); g.fillStyle = "#a38d6c"; g.fillRect(0, y + 2, 32, 1); } const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 5); return t; })();
  const palmTrunk = new THREE.CylinderGeometry(0.07, 0.13, 2.6, 9, 8);
  palmTrunk.translate(0, 1.3, 0);
  { const pos = palmTrunk.attributes.position; for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); pos.setX(i, pos.getX(i) + (y / 2.6) ** 2 * 0.5); } palmTrunk.computeVertexNormals(); }
  instanced(palmTrunk, lambert(0xffffff, { map: palmBark }), palms, t => [t.x / T, 0, t.y / T - 0.15, 1, rnd(t, 2) * 6]);
  const frondTex = (() => { const [c, g] = mk(256, 64); g.strokeStyle = "#6b5a2e"; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 32); g.lineTo(256, 32); g.stroke();
    for (let x = 6; x < 250; x += 5) { const l = 28 * Math.sin(Math.PI * (x / 256)) + 4; g.strokeStyle = ["#3d6a2a", "#4a7a30", "#33592a", "#5a8a3a"][(x / 5) % 4 | 0]; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 10, 32 - l); g.moveTo(x, 32); g.lineTo(x + 10, 32 + l); g.stroke(); }
    return canvasTex(c); })();
  const frond = new THREE.PlaneGeometry(1.4, 0.55, 8, 1);
  { const pos = frond.attributes.position; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) + 0.7; pos.setZ(i, -x * x * 0.3); } frond.rotateX(-Math.PI / 2); frond.translate(0.7, 0, 0); frond.computeVertexNormals(); }
  const frondMat = windy(lambert(0xffffff, { map: frondTex, alphaTest: 0.4, side: THREE.DoubleSide }), 0.06, 0.0);
  instanced(frond, frondMat, palms.flatMap(t => [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => ({ x: t.x, y: t.y + i, t, i }))), ({ t, i }) => {
    const ry = i * (TAU / 9) + rnd(t, 2);
    const a = rnd(t, 2) * 6; return [t.x / T + 0.5 * Math.cos(a), 2.58, t.y / T - 0.15 - 0.5 * Math.sin(a), 1, ry];
  }, true);
  instanced(new THREE.SphereGeometry(0.06, 6, 4), lambert(0x5a3d1e), palms.flatMap(t => [0, 1, 2].map(i => ({ x: t.x, y: t.y + i, t, i }))), ({ t, i }) => { const a = rnd(t, 2) * 6; return [t.x / T + 0.5 * Math.cos(a) + Math.cos(i * 2) * 0.07, 2.48, t.y / T - 0.15 - 0.5 * Math.sin(a) + Math.sin(i * 2) * 0.07, 1]; }, false);

  // ---------- 3D grass tufts and flowers on every lawn ----------
  function bladeGeo() {
    const pos = [], col = [];
    const base = new THREE.Color("#2f4419"), tip = new THREE.Color("#8fa65a");
    for (let b = 0; b < 9; b++) {
      const a = b / 9 * Math.PI * 2 + b * 1.3, r = 0.04 + (b % 3) * 0.015, h = 0.09 + (b % 4) * 0.025, lean = 0.04 + (b % 2) * 0.03;
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r, w = 0.012, px = -Math.sin(a) * w, pz = Math.cos(a) * w;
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
      const n = SAVER ? 3 : ULTRA ? 8 : HIGH ? (touch ? 3 : 5) : 3;
      for (let i = 0; i < n; i++) tuftSpots.push([x + 0.1 + rnd([x, y], i) * 0.8, y + 0.1 + rnd([x, y], i + 9) * 0.8]);
    }
    if (v === TL.FLOWER) for (let i = 0; i < 5; i++) flowerSpots.push([x + 0.15 + rnd([x, y], i + 20) * 0.7, y + 0.15 + rnd([x, y], i + 30) * 0.7, i]);
  }
  const tuftMat = windy(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }), 0.12, 0.0);
  instanced(bladeGeo(), tuftMat, tuftSpots, ([x, z]) => [x, 0, z, 0.9 + rnd([x, z], 1) * 0.6, rnd([x, z], 2) * 6], false).layers.set(1);
  const stemGeo = new THREE.CylinderGeometry(0.005, 0.007, 0.22, 4); stemGeo.translate(0, 0.11, 0);
  instanced(stemGeo, windy(lambert(0x3d5a26), 0.12, 0), flowerSpots, ([x, z]) => [x, 0, z, 1], false).layers.set(1);
  const petalGeo = new THREE.IcosahedronGeometry(0.035, 1); petalGeo.scale(1, 0.4, 1); petalGeo.translate(0, 0.23, 0);
  const petalCols = ["#c0392b", "#e8c547", "#d98aa6", "#f2efe6", "#8e7cc3", "#e07b39", "#b8325a"].map(c => new THREE.Color(c));
  instanced(petalGeo, windy(lambert(0xffffff, { roughness: 0.6 }), 0.12, 0), flowerSpots, ([x, z, i]) => [x, 0, z, 1.1, i, petalCols[Math.floor(rnd([x, z], 5) * petalCols.length)]], false);
  const centreGeo = new THREE.SphereGeometry(0.012, 5, 3); centreGeo.translate(0, 0.24, 0);
  instanced(centreGeo, windy(lambert(0x8a6a12), 0.12, 0), flowerSpots, ([x, z]) => [x, 0, z, 1], false).layers.set(1);
  // Little round bushes beside paths.
  const bushSpots = S.BUSHES;
  instanced(clumpGeo(0.32, ULTRA ? 2 : 1), foliage(leafTex, 0.03, 0.3), bushSpots, ([x, z]) => [x, 0.2, z, 0.8 + rnd([x, z], 3) * 0.5, rnd([x, z], 4) * 6, tint([x, z], 6), 0.75]);

  // ---------- Kerbs: raised pavement edges along every road ----------
  const kerbs = [];
  for (let y = 0; y < 40; y++) for (let x = 0; x < W; x++) {
    const v = S.at(x, y);
    if (isRoadT(v) || v === TL.WATER) continue;
    if (isRoadT(S.at(x, y + 1))) kerbs.push([x + 0.5, y + 1 - 0.09, 0]);
    if (isRoadT(S.at(x, y - 1))) kerbs.push([x + 0.5, y + 0.09, 0]);
    if (isRoadT(S.at(x + 1, y))) kerbs.push([x + 1 - 0.09, y + 0.5, Math.PI / 2]);
    if (isRoadT(S.at(x - 1, y))) kerbs.push([x + 0.09, y + 0.5, Math.PI / 2]);
  }
  instanced(new THREE.BoxGeometry(1.0, 0.07, 0.14), lambert(0x9d9a92), kerbs, ([x, z, r]) => [x, 0.035, z, 1, r], false);

  // ---------- Street furniture: lamps, traffic lights, benches, umbrellas ----------
  // Street lamps: tapered steel posts with a curved arm and a lantern.
  const steel = lambert(0x3a3f44, { metalness: 0.6, roughness: 0.45 });
  const lampPost = new THREE.CylinderGeometry(0.03, 0.055, 2.3, 8); lampPost.translate(0, 1.15, 0);
  instanced(lampPost, steel, S.lamps, ([x, y]) => [x / T, 0, (y + 26) / T, 1]);
  const lampArm = new THREE.TorusGeometry(0.18, 0.018, 6, 10, Math.PI / 2); lampArm.translate(-0.18, 2.3, 0);
  instanced(lampArm, steel, S.lamps, ([x, y]) => [x / T, 0, (y + 26) / T, 1, -Math.PI / 2], false);
  const lampHead = new THREE.CylinderGeometry(0.06, 0.13, 0.12, 10); lampHead.translate(0, 2.42, 0.18);
  instanced(lampHead, steel, S.lamps, ([x, y]) => [x / T, 0, (y + 26) / T, 1, -Math.PI / 2], false);
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff3dd, emissive: 0xffcf80, emissiveIntensity: 0.1, roughness: 0.3 });
  const bulbGeo = new THREE.SphereGeometry(0.08, 10, 6, 0, TAU, Math.PI / 2, Math.PI / 2); bulbGeo.translate(0, 2.37, 0.18);
  instanced(bulbGeo, bulbMat, S.lamps, ([x, y]) => [x / T, 0, (y + 26) / T, 1, -Math.PI / 2], false);
  const [gc, gg] = mk(128, 128);
  const rg = gg.createRadialGradient(64, 64, 2, 64, 64, 64); rg.addColorStop(0, "rgba(255,214,120,1)"); rg.addColorStop(1, "rgba(255,214,120,0)");
  gg.fillStyle = rg; gg.fillRect(0, 0, 128, 128);
  const glowTex = canvasTex(gc);
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glowGeo = new THREE.PlaneGeometry(4.5, 4.5); glowGeo.rotateX(-Math.PI / 2);
  S.lamps.forEach(([x, y]) => { const m = new THREE.Mesh(glowGeo, glowMat); m.position.set(x / T, 0.05, (y + 26) / T); scene.add(m); });

  // Word signs (from learn.js): a steel post with the sign board on top, readable from the front.
  const signPost = new THREE.CylinderGeometry(0.03, 0.035, 1.2, 8); signPost.translate(0, 0.6, 0);
  instanced(signPost, steel, S.SIGNS || [], sg => [sg.x / T, 0, sg.y / T, 1]);
  (S.SIGNS || []).forEach(sg => {
    const wide = sg.shape === "arrow" || sg.shape === "square", cw = 256, ch = wide ? 128 : 256;
    const face = (look) => { const [c, g] = mk(cw, ch); window.TownLearn.drawBoard(g, look, cw / 2, ch / 2, wide ? cw - 12 : ch - 12); const t = canvasTex(c); return t; };
    const w = wide ? 0.9 : 0.5, h = wide ? 0.45 : 0.5, geo = new THREE.PlaneGeometry(w, h);
    const front = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: face(sg), transparent: true, alphaTest: 0.5, roughness: 0.55 }));
    const back = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: face({ ...sg, bg: "#9aa1a8", fg: "#9aa1a8", rim: "#7b828a", word: "", arrow: "" }), transparent: true, alphaTest: 0.5, roughness: 0.7 }));
    front.position.set(sg.x / T, 1.2 + h / 2 - 0.06, sg.y / T + 0.04); back.position.set(sg.x / T, front.position.y, sg.y / T + 0.035); back.rotation.y = Math.PI;
    front.castShadow = true; front.userData.sign = sg; back.userData.sign = sg;
    scene.add(front, back);
  });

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
  const poleMat = lambert(0x5a5f64, { metalness: 0.6, roughness: 0.4 }), blackMat = lambert(0x16181a, { roughness: 0.5 }), plateMat = lambert(0x16181a, { roughness: 0.6 }), btnMat = lambert(0xd9b310, { roughness: 0.5 });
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
        const l = new THREE.Mesh(lensGeo, lightMats[n][0]); l.userData.keep = true; l.position.set(0, yy, 0.085); g.add(l);
        const hood = new THREE.Mesh(hoodGeo, blackMat); hood.position.set(0, yy + 0.01, 0.14); g.add(hood);
        const gl = new THREE.Sprite(glowMatsTL[n]); gl.scale.set(0.5, 0.5, 1); gl.position.set(0, yy, 0.16); gl.visible = false; g.add(gl);
        return [n, l, gl];
      });
      const btn = new THREE.Mesh(buttonGeo, btnMat); btn.position.set(0, 0.95, 0.06); g.add(btn);
      g.position.set(x / T, 0, y / T);
      g.rotation.y = axis === "h" ? (face > 0 ? -Math.PI / 2 : Math.PI / 2) : (face === 0 ? Math.PI : 0);
      scene.add(g);
      tLights.push({ axis, lenses });
    }
  }
  // Park benches: wooden slats, iron frames and armrests.
  const woodTex = (() => { const [c, g] = mk(128, 16); g.fillStyle = "#7a5636"; g.fillRect(0, 0, 128, 16); for (let i = 0; i < 40; i++) { g.fillStyle = ["#5e4026", "#8c6844", "#6b4a2e"][i % 3]; g.fillRect(0, Math.random() * 16, 128, 0.8); } return canvasTex(c); })();
  const slatMat = lambert(0xffffff, { map: woodTex, roughness: 0.8 }), ironMat = lambert(0x24272a, { metalness: 0.5, roughness: 0.5 });
  // Two-seat benches wherever the town placed them (park, pavements and beach). Seat top is 0.25 units high.
  for (const bn of S.BENCHES) {
    const b = new THREE.Group();
    for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.035, 0.08), slatMat); s.position.set(0, 0.34, -0.1 + i * 0.1); b.add(s); }
    for (let i = 0; i < 2; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.03), slatMat); s.position.set(0, 0.48 + i * 0.12, -0.17); s.rotation.x = -0.15; b.add(s); }
    [-0.76, 0, 0.76].forEach(x => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.3), ironMat); leg.position.set(x, 0.17, 0); b.add(leg);
      const backLeg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.04), ironMat); backLeg.position.set(x, 0.52, -0.18); b.add(backLeg);
      if (x) { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.3), ironMat); arm.position.set(x * 1.02, 0.46, -0.02); b.add(arm); }
    });
    b.children.forEach(m => { m.castShadow = true; });
    b.scale.setScalar(0.7); b.position.set(bn.x / T, 0, bn.y / T); scene.add(b);
  }
  // Beach umbrellas with stripes, and towels.
  for (const [ux, uy, c] of [[8, 41, "#ff6b6b"], [20, 41.5, "#4dabf7"], [44, 41, "#fcc419"], [56, 41.4, "#9775fa"]]) {
    const u = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 6), lambert(0xf1f3f5)); pole.position.y = 0.75; u.add(pole);
    for (let i = 0; i < 8; i++) {
      const seg = new THREE.Mesh(new THREE.ConeGeometry(0.9, 0.35, 2, 1, true, i * Math.PI / 4, Math.PI / 4), lambert(i % 2 ? "#ece6d8" : muted(c, 0.3), { side: THREE.DoubleSide }));
      seg.position.y = 1.55; seg.castShadow = true; u.add(seg);
    }
    u.scale.setScalar(0.75); u.position.set(ux + 1, 0, uy + 0.55); scene.add(u);
  }

  // ---------- The pond: shiny water, stone rim, lily pads, reeds and a fountain ----------
  const P = S.pond;
  const ducks = [];
  const fountainDrops = [];
  const crumbs = [];
  if (P) {
    const cx = P.x / T, cz = P.y / T, rx = P.rx / T, rz = P.ry / T;
    const pondNormal = waterNormal.clone(); pondNormal.repeat.set(2, 1.5);
    const water = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ color: 0x24402f, roughness: 0.05, metalness: 0.1, normalMap: pondNormal, normalScale: new THREE.Vector2(0.35, 0.35), transparent: true, opacity: 0.9 }));
    water.rotation.x = -Math.PI / 2; water.scale.set(rx - 0.05, rz - 0.05, 1); water.position.set(cx, 0.03, cz);
    water.receiveShadow = true; scene.add(water); api.pondWater = water;
    if (ULTRA && !SAVER) {
      const pw = new Water(new THREE.CircleGeometry(1, 64), { textureWidth: 256, textureHeight: 256, waterNormals: mirrorNormals,
        sunDirection: new THREE.Vector3(0.4, 0.8, 0.3).normalize(), sunColor: 0xfff1dc, waterColor: 0x10281c, distortionScale: 0.7, fog: true });
      pw.material.uniforms.size.value = 3;
      pw.rotation.x = -Math.PI / 2; pw.scale.set(rx - 0.05, rz - 0.05, 1); pw.position.set(cx, 0.032, cz);
      scene.add(pw); water.visible = false; waters.push(pw); lazyMirror(pw); api.pondPlain = water;
    }
    const rocks = [];
    for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; rocks.push([cx + Math.cos(a) * (rx + 0.05), cz + Math.sin(a) * (rz + 0.05), i]); }
    const rockCols = ["#8a877f", "#a19d93", "#6f6c66", "#9a8c74"].map(c => new THREE.Color(c));
    instanced(new THREE.DodecahedronGeometry(0.16, 1), lambert(0xffffff, { roughness: 0.95 }), rocks, ([x, z, i]) => [x, 0.05, z, 0.8 + rnd([x, z], 1) * 0.6, i, rockCols[i % 4], 0.6]);
    const pads = [[-0.6, -0.3], [0.45, 0.4], [0.7, -0.35], [-0.3, 0.55], [-0.75, 0.2]].map(([a, b]) => [cx + a * rx, cz + b * rz]);
    const padGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.02, 16, 1, false, 0.4, Math.PI * 2 - 0.4);
    instanced(padGeo, lambert(0x3f5f2a, { roughness: 0.5 }), pads, ([x, z]) => [x, 0.05, z, 0.8 + rnd([x, z], 2) * 0.5, rnd([x, z], 3) * 6], false);
    const lotus = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08, 0), lambert(0xe9b7c6, { roughness: 0.6 })); lotus.position.set(pads[1][0], 0.1, pads[1][1]); scene.add(lotus);
    const reeds = [];
    for (let i = 0; i < 26; i++) { const a = 2.3 + (i / 26) * 1.6 + (i % 2) * 3.1; reeds.push([cx + Math.cos(a) * (rx - 0.15), cz + Math.sin(a) * (rz - 0.12), i]); }
    const reedGeo = new THREE.CylinderGeometry(0.012, 0.015, 0.7, 4); reedGeo.translate(0, 0.35, 0);
    instanced(reedGeo, windy(lambert(0x5d6e33), 0.1, 0), reeds, ([x, z]) => [x, 0, z, 0.8 + rnd([x, z], 4) * 0.5], false);
    const tipGeo = new THREE.CapsuleGeometry(0.03, 0.12, 2, 5); tipGeo.translate(0, 0.66, 0);
    instanced(tipGeo, windy(lambert(0x4e3420), 0.1, 0), reeds, ([x, z]) => [x, 0, z, 0.8 + rnd([x, z], 4) * 0.5], false);
    // Fountain in the middle.
    const stoneM = lambert(0xb9b4a8, { roughness: 0.9 });
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.22, 20), stoneM); bowl.position.set(cx, 0.11, cz); bowl.castShadow = true; scene.add(bowl);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.6, 10), stoneM); stem.position.set(cx, 0.4, cz); scene.add(stem);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.08, 14), stoneM); top.position.set(cx, 0.72, cz); scene.add(top);
    const dropMat = new THREE.SpriteMaterial({ map: smokeTexPre(), color: 0xbfe6ff, transparent: true, depthWrite: false });
    for (let i = 0; i < 28; i++) { const d = new THREE.Sprite(dropMat); d.scale.set(0.09, 0.09, 1); d.userData = { a: i / 28 * Math.PI * 2, t: (i * 0.37) % 1 }; scene.add(d); fountainDrops.push(d); }
    api.fountain = { cx, cz };
    for (let i = 0; i < 3; i++) {
      const d = new THREE.Group();
      const drake = i === 0, bodyC = drake ? 0x9a948a : 0x7a5f43;
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), lambert(bodyC, { roughness: 0.8 })); body.scale.set(1.35, 0.7, 0.9); d.add(body);
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), lambert(drake ? 0x6b5a48 : 0x5e4632)); wing.scale.set(1.1, 0.55, 0.95); wing.position.set(-0.03, 0.04, 0); d.add(wing);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 5), lambert(drake ? 0x2b2b2b : 0x5e4632)); tail.rotation.z = Math.PI / 2 + 0.6; tail.position.set(-0.22, 0.06, 0); d.add(tail);
      const neck = new THREE.Group(); neck.position.set(0.15, 0.08, 0); d.add(neck);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), lambert(drake ? 0x1f4a2e : 0x6e5338, { roughness: drake ? 0.35 : 0.8 })); head.position.set(0.03, 0.1, 0); neck.add(head);
      if (drake) { const ringN = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 12), lambert(0xf2f0ea)); ringN.rotation.x = Math.PI / 2; ringN.position.set(0.02, 0.03, 0); neck.add(ringN); }
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.09, 6), lambert(drake ? 0xc9a227 : 0xc0702a)); beak.scale.z = 0.5; beak.rotation.z = -Math.PI / 2; beak.position.set(0.13, 0.09, 0); neck.add(beak);
      [-0.04, 0.04].forEach(z => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.01, 5, 3), lambert(0x1a1a1a)); e.position.set(0.08, 0.12, z * 1.2); neck.add(e); });
      d.scale.setScalar(0.5);
      d.userData.neck = neck;
      scene.add(d); ducks.push(d);
    }
    // Bread crumbs you throw float on the water.
    const crumbGeo = new THREE.SphereGeometry(0.018, 5, 3), crumbMat = lambert(0xd9b77a);
    for (let i = 0; i < 12; i++) { const c = new THREE.Mesh(crumbGeo, crumbMat); c.visible = false; scene.add(c); crumbs.push(c); }
    api.pondInfo = { cx, cz, rx, rz };
  }
  function smokeTexPre() {
    const [c, g] = mk(32, 32); const r = g.createRadialGradient(16, 16, 1, 16, 16, 16);
    r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 32, 32);
    return canvasTex(c);
  }

  // ---------- The town boundary: hedges, stone gates, buoys, and countryside beyond ----------
  {
    const hedgeTex = (() => { const [c, g] = mk(256, 256); g.fillStyle = "#26391b"; g.fillRect(0, 0, 256, 256); g.drawImage(leafTex.image, 0, 0); g.drawImage(leafTex.image, 60, 90); const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
    const hedgeMat = windy(lambert(0xffffff, { map: hedgeTex, roughness: 0.9 }), 0.015, 0.2);
    const hedge = [];
    const roadExit = (x, y) => isRoadT(S.at(x, y));
    // North edge (z = 0), west edge (x = 0) and east edge (x = W), on land only.
    for (let x = 0; x < W; x++) if (!roadExit(x, 0)) hedge.push([x + 0.5, -0.25, 0]);
    for (let y = 0; y < 40; y++) { if (!roadExit(0, y)) hedge.push([-0.25, y + 0.5, Math.PI / 2]); if (!roadExit(W - 1, y)) hedge.push([W + 0.25, y + 0.5, Math.PI / 2]); }
    instanced(new THREE.BoxGeometry(1.02, 1.0, 0.5, 2, 2, 1), hedgeMat, hedge, ([x, z, r]) => [x, 0.5, z, 1, r, null, 1], true);
    // Rounded hedge tops.
    instanced(clumpGeo(0.36, ULTRA ? 2 : 1), foliage(leafTex, 0.02, 0.2), hedge, ([x, z, r]) => [x, 1.0, z, 1, r, tint([x, z], 3), 0.6], false);
    // Stone wall in front of the hedge.
    instanced(new THREE.BoxGeometry(1.02, 0.35, 0.18), lambert(0xffffff, { map: (() => { const [c, g] = mk(128, 64); facade(g, 128, 64, "stone", {}); return canvasTex(c); })() }), hedge, ([x, z, r]) => [x + (r ? (x < 1 ? 0.3 : -0.3) : 0), 0.175, z + (r ? 0 : 0.3), 1, r], true);
    // Stone gates where roads leave town, with a welcome sign.
    const gateStone = lambert(0xffffff, { map: (() => { const [c, g] = mk(64, 128); facade(g, 64, 128, "stone", {}); return canvasTex(c); })() }), gateTop = lambert(0x4a4f57);
    const gates = [];
    const ironMat = lambert(0x24282e, { metalness: 0.7, roughness: 0.45 }), gateBarGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.9, 6), gateTipGeo = new THREE.ConeGeometry(0.05, 0.14, 6), gateRailGeo = new THREE.BoxGeometry(2.05, 0.06, 0.06);
    for (const r of S.ROAD_ROWS) { gates.push([0, r + 1, Math.PI / 2]); gates.push([W, r + 1, Math.PI / 2]); }
    for (const c of S.ROAD_COLS) gates.push([c + 1, 0, 0]);
    for (const [gx, gz, rot] of gates) {
      const g = new THREE.Group();
      [-1.25, 1.25].forEach(o => {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.6, 0.45), gateStone); pillar.position.set(o, 1.3, 0); pillar.castShadow = true; g.add(pillar);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.4, 4), gateTop); cap.position.set(o, 2.8, 0); cap.rotation.y = Math.PI / 4; g.add(cap);
      });
      const beam = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.3, 0.3), gateStone); beam.position.y = 2.45; beam.castShadow = true; g.add(beam);
      const sign = labelSprite("🌞 Sunny Town", 0.6, "#4a3a28", "#f3e7cf"); sign.position.y = 3.05; g.add(sign);
      // The gate is closed: iron bars between the pillars. Cars turn round before it.
      for (let bx = -0.98; bx <= 0.981; bx += 0.14) { const bar = new THREE.Mesh(gateBarGeo, ironMat); bar.position.set(bx, 0.95, 0); bar.castShadow = true; g.add(bar); const tip = new THREE.Mesh(gateTipGeo, ironMat); tip.position.set(bx, 1.95, 0); g.add(tip); }
      for (const ry of [0.25, 1.15, 1.7]) { const rail = new THREE.Mesh(gateRailGeo, ironMat); rail.position.y = ry; g.add(rail); }
      const crest = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), lambert(0xfcc419, { metalness: 0.6, roughness: 0.35, side: THREE.DoubleSide })); crest.position.set(0, 1.43, 0); g.add(crest);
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
    lhBeam.position.y = 5.15; lhBeam.userData.keep = true; lamp.userData.keep = true; lh.add(lhBeam);
    lh.position.set(-3.5, 0, 44.5); scene.add(lh);
    api.lighthouse = lhBeam;
    // Roads carry on out of town past each gate, so cars leaving town stay on the road until they are out of sight.
    const outRoad = lambert(0xffffff, { map: (() => { const t = canvasTex(SW.asphalt); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.5, 0.6); return t; })(), roughness: 0.95 });
    for (const r of S.ROAD_ROWS) for (const sd of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(5, 2), outRoad); m.rotation.x = -Math.PI / 2; m.position.set(sd < 0 ? -2.5 : W + 2.5, 0.005, r + 1); m.receiveShadow = true; scene.add(m); }
    for (const c of S.ROAD_COLS) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 5), outRoad); m.rotation.x = -Math.PI / 2; m.position.set(c + 1, 0.005, -2.5); m.receiveShadow = true; scene.add(m); }
    const onOutRoad = (x, z) => (S.ROAD_ROWS.some(r => Math.abs(z - (r + 1)) < 1.8) && (x < 0.5 || x > W - 0.5)) || (S.ROAD_COLS.some(c => Math.abs(x - (c + 1)) < 1.8) && z < 0.5);
    // Countryside: a thick forest, rolling hills and snowy mountains far away.
    const forest = [];
    for (let i = 0; i < (touch ? 260 : 420); i++) {
      const side = i % 3, d = 1.3 + rnd([i, 3], 1) * 9;
      const along = rnd([i, 7], 2);
      const [x, z] = side === 0 ? [along * (W + 16) - 8, -d] : side === 1 ? [-d, along * 42 - 2] : [W + d, along * 42 - 2];
      if (!onOutRoad(x, z)) forest.push([x, z, i]);
    }
    instanced(trunkGeo, trunkMat, forest, ([x, z]) => [x, 0, z, 1.1], false);
    instanced(coneGeo, pineMat, forest, ([x, z, i]) => [x, 0.6, z, 1.3 + rnd([x, z], 2) * 0.6, i, greens[i % 3].clone().multiplyScalar(0.75), 1.8 + rnd([x, z], 3)]);
    if (!HIGH) {
      const hillMat = lambert(0xffffff, { map: skirtTex, roughness: 1 });
      for (let i = 0; i < 14; i++) {
        const side = i % 3, along = rnd([i, 11], 1);
        const [x, z] = side === 0 ? [along * (W + 30) - 15, -14 - rnd([i, 2], 2) * 6] : side === 1 ? [-15 - rnd([i, 3], 2) * 5, along * 44 - 4] : [W + 15 + rnd([i, 4], 2) * 5, along * 44 - 4];
        const hill = new THREE.Mesh(new THREE.SphereGeometry(6 + rnd([i, 5], 1) * 4, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), hillMat);
        hill.scale.y = 0.35 + rnd([i, 6], 1) * 0.2; hill.position.set(x, -0.2, z); scene.add(hill);
      }
    } else {
      // Real countryside all round the town: a patchwork of farm fields with hedgerows,
      // rising into rolling wooded hills, as one shaped landscape.
      const X0 = -70, X1 = W + 70, Z0 = -70, Z1 = 48;
      const outD = (x, z) => Math.max(-x, x - W, -z, 0);
      const fbm = (x, z) => Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.13 - 0.7) * 0.5 + Math.sin(x * 0.047 - z * 0.061 + 2.1) * 0.8 + Math.sin(x * 0.23 + z * 0.19) * 0.18 + Math.cos(x * 0.31 - z * 0.27 + 0.4) * 0.1;
      const landH = (x, z) => {
        const d = outD(x, z);
        if (d < 12) return -0.06;
        const t = Math.min(1, (d - 12) / 14), u = Math.max(0, Math.min(1, (d - 24) / 26));
        const coast = Math.max(0, Math.min(1, (46 - z) / 12));
        return (t * t * (3 - 2 * t) * (1.2 + fbm(x, z) * 0.5) + u * u * (3 - 2 * u) * (7 + fbm(x * 1.3, z * 1.2) * 4)) * coast - 0.06;
      };
      api.landH = landH;
      const TW = 2048, TH = Math.round(2048 * (Z1 - Z0) / (X1 - X0));
      const [tc, tg] = mk(TW, TH), px = TW / (X1 - X0);
      const toPx = (x, z) => [(x - X0) * px, (z - Z0) * px];
      tg.fillStyle = "#5d7a38"; tg.fillRect(0, 0, TW, TH);
      grain(tg, 0, 0, TW, TH, ["rgba(40,60,20,.25)", "rgba(140,170,80,.18)", "rgba(90,110,40,.2)"], 60000, 2);
      // Farm fields in the flat ring between the town forest and the hills.
      const fields = [], CROPS = [["#c9a94a", "#b8933a"], ["#7a5a3a", "#5e4329"], ["#7fa63c", "#5f8a2c"], ["#a8b84a", "#8ea03a"], ["#d7c06a", "#c2a957"], ["#6a8f3a", "#55782e"]];
      for (let gx = X0; gx < X1; gx += 7) for (let gz = Z0; gz < Z1 - 6; gz += 5) {
        const cx = gx + 3.5, cz = gz + 2.5, d = outD(cx, cz);
        if (d < 12.5 || d > 30 || cz > 38) continue;
        const k = Math.floor(rnd([gx, gz], 21) * CROPS.length), [c1, c2] = CROPS[k];
        const [x0, y0] = toPx(gx + 0.3, gz + 0.3), w = 6.4 * px, h = 4.4 * px;
        tg.fillStyle = c1; tg.fillRect(x0, y0, w, h);
        tg.strokeStyle = c2; tg.lineWidth = Math.max(1, px * 0.18);
        const vert = rnd([gx, gz], 22) < 0.5;
        tg.beginPath(); if (vert) for (let r = x0 + 2; r < x0 + w; r += px * 0.55) { tg.moveTo(r, y0); tg.lineTo(r, y0 + h); } else for (let r = y0 + 2; r < y0 + h; r += px * 0.55) { tg.moveTo(x0, r); tg.lineTo(x0 + w, r); } tg.stroke();
        grain(tg, x0, y0, w, h, ["rgba(0,0,0,.08)", "rgba(255,255,255,.07)"], 120, 1.5);
        tg.strokeStyle = "#2f4a1c"; tg.lineWidth = px * 0.45; tg.strokeRect(x0 - px * 0.15, y0 - px * 0.15, w + px * 0.3, h + px * 0.3);
        fields.push([gx, gz, k]);
      }
      // Darker woodland floor up on the hills.
      for (let i = 0; i < 900; i++) {
        const x = X0 + rnd([i, 31], 1) * (X1 - X0), z = Z0 + rnd([i, 32], 1) * (Z1 - Z0);
        if (outD(x, z) < 28) continue;
        const [qx, qz] = toPx(x, z); tg.fillStyle = `rgba(30,48,18,${0.25 + rnd([i, 33], 1) * 0.3})`; tg.beginPath(); tg.arc(qx, qz, px * (1 + rnd([i, 34], 1) * 2.5), 0, TAU); tg.fill();
      }
      const terrTex = canvasTex(tc);
      const segX = touch ? 80 : 140, segZ = Math.round(segX * (Z1 - Z0) / (X1 - X0));
      const tgeo = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, segX, segZ); tgeo.rotateX(-Math.PI / 2); tgeo.translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
      const pos = tgeo.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setY(i, landH(pos.getX(i), pos.getZ(i)));
      tgeo.computeVertexNormals();
      const land = new THREE.Mesh(tgeo, lambert(0xffffff, { map: terrTex, roughness: 0.97 }));
      land.receiveShadow = true; scene.add(land);
      // Hedgerow trees dotted along the field edges, and hay bales in the golden fields.
      const hedgeTrees = [], bales = [];
      fields.forEach(([gx, gz, k], i) => {
        for (let j = 0; j < 3; j++) { const x = gx + rnd([i, j], 41) * 7, z = gz + (j % 2 ? 0 : 5); if (outD(x, z) > 12.5) hedgeTrees.push([x, z, i * 3 + j]); }
        if (k === 0 || k === 4) for (let j = 0; j < 3; j++) bales.push([gx + 1.2 + j * 2, gz + 1.5 + rnd([i, j], 42) * 2, i + j]);
      });
      instanced(trunkGeo, trunkMat, hedgeTrees, ([x, z]) => [x, landH(x, z), z, 1.3]);
      instanced(clumpG, leafMat, hedgeTrees, ([x, z, i]) => [x, landH(x, z) + 1.55, z, 0.6 + rnd([x, z], 43) * 0.3, i, tint([x, z], 44)]);
      const baleGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.5, 14); baleGeo.rotateZ(Math.PI / 2);
      instanced(baleGeo, lambert(0xd2b25a, { roughness: 1 }), bales, ([x, z, i]) => [x, landH(x, z) + 0.3, z, 1, i]);
      // Farmhouses with red barns.
      const barnM = lambert(0x9b2d24, { roughness: 0.8 }), barnRoof = lambert(0x4a4f55, { roughness: 0.7 }), houseM = lambert(0xefe7d6), roofM2 = lambert(0x7a3b2a);
      for (let i = 0; i < 9; i++) {
        const f = fields[Math.floor(rnd([i, 51], 1) * fields.length)]; if (!f) continue;
        const x = f[0] + 3.5, z = f[1] + 2.5, y = landH(x, z), gp = new THREE.Group();
        const barn = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 1.5), barnM); barn.position.y = 0.65; gp.add(barn);
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 2.3, 4, 1, false, Math.PI / 4), barnRoof); br.rotation.z = Math.PI / 2; br.scale.set(1, 1, 0.85); br.position.y = 1.3; gp.add(br);
        const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 2.4, 14), lambert(0xc9ccd0, { metalness: 0.4, roughness: 0.5 })); silo.position.set(1.5, 1.2, 0.2); gp.add(silo);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.35, 14, 6, 0, TAU, 0, Math.PI / 2), silo.material); dome.position.set(1.5, 2.4, 0.2); gp.add(dome);
        const fh = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 1.1), houseM); fh.position.set(-2, 0.45, 0.6); gp.add(fh);
        const fr = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.6, 4), roofM2); fr.rotation.y = Math.PI / 4; fr.position.set(-2, 1.2, 0.6); fr.scale.set(1, 1, 0.85); gp.add(fr);
        gp.children.forEach(m => { m.castShadow = true; m.receiveShadow = true; });
        gp.position.set(x, y, z); gp.rotation.y = Math.floor(rnd([i, 52], 1) * 4) * Math.PI / 2; scene.add(gp);
      }
      // Thick pine woods climbing the hills.
      const hillPines = [];
      for (let i = 0; i < (touch ? 500 : 1100); i++) {
        const x = X0 + rnd([i, 61], 1) * (X1 - X0), z = Z0 + rnd([i, 62], 1) * (Z1 - Z0 - 8);
        const d = outD(x, z); if (d < 29 || (d < 40 && rnd([i, 63], 1) < 0.5)) continue;
        hillPines.push([x, z, i]);
      }
      instanced(coneGeo, pineMat, hillPines, ([x, z, i]) => [x, landH(x, z) - 0.1, z, 1.5 + rnd([x, z], 64) * 0.8, i, greens[i % 3].clone().multiplyScalar(0.62), 2.4 + rnd([x, z], 65) * 1.4], false);
    }
    // Snowy mountains far away, fading into the haze.
    for (let i = 0; i < 11; i++) {
      const m = new THREE.Group(), h = (HIGH ? 18 : 9) + rnd([i, 8], 1) * (HIGH ? 14 : 7);
      const rock = new THREE.Mesh(new THREE.ConeGeometry(h * 0.75, h, HIGH ? 9 : 7, HIGH ? 3 : 1), lambert(0x6d6f6c, { flatShading: true, roughness: 1 })); rock.position.y = h / 2; m.add(rock);
      const snow = new THREE.Mesh(new THREE.ConeGeometry(h * 0.27, h * 0.36, HIGH ? 9 : 7), lambert(0xffffff, { flatShading: true })); snow.position.y = h * 0.83; m.add(snow);
      if (HIGH) { const pa = rock.geometry.attributes.position; for (let j = 0; j < pa.count; j++) { const y = pa.getY(j); if (y > -h / 2 + 0.01 && y < h / 2 - 0.01) { const f = 1 + (rnd([j, i], 66) - 0.5) * 0.25; pa.setX(j, pa.getX(j) * f); pa.setZ(j, pa.getZ(j) * f); } } rock.geometry.computeVertexNormals(); }
      m.position.set(i * (W + 100) / 10 - 50, -0.5, HIGH ? -78 - rnd([i, 9], 1) * 12 : -30 - rnd([i, 9], 1) * 8); m.rotation.y = rnd([i, 10], 1) * TAU; scene.add(m);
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
  // ---------- People: real human proportions (about seven and a half heads tall) with jointed limbs ----------
  // Built 1 unit tall, then scaled to 0.74 units (about 1.7 m) for adults and less for children.
  const ADULT = 0.86;
  const clothTex = (() => { const [c, g] = mk(64, 64); g.fillStyle = "#fff"; g.fillRect(0, 0, 64, 64); for (let y = 0; y < 64; y += 2) { g.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.04})`; g.fillRect(0, y, 64, 1); } grain(g, 0, 0, 64, 64, ["rgba(0,0,0,.06)", "rgba(255,255,255,.08)"], 900, 1); const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); return t; })();
  const realSkin = c => "#" + new THREE.Color(c).lerp(new THREE.Color("#b88a6a"), 0.18).getHexString();
  const cloth = c => lambert(muted(c, 0.22), { map: clothTex, roughness: 0.92 });
  const lathe = (pts, seg = 14) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  // Shared limb shapes.
  const thighGeo = lathe([[0.001, 0], [0.046, -0.01], [0.05, -0.06], [0.044, -0.16], [0.036, -0.22], [0.03, -0.235], [0.001, -0.24]]);
  const shinGeo = lathe([[0.001, 0], [0.032, -0.01], [0.036, -0.07], [0.028, -0.17], [0.022, -0.22], [0.001, -0.23]]);
  const upperArmGeo = lathe([[0.001, 0.01], [0.034, 0], [0.032, -0.07], [0.026, -0.15], [0.001, -0.165]], 10);
  const foreArmGeo = lathe([[0.001, 0], [0.026, -0.005], [0.025, -0.06], [0.019, -0.14], [0.001, -0.15]], 10);
  const handGeo = new THREE.SphereGeometry(0.022, 8, 6); handGeo.scale(0.8, 1.3, 0.55); handGeo.translate(0, -0.02, 0);
  const shoeGeo = new THREE.CapsuleGeometry(0.026, 0.06, 4, 8); shoeGeo.rotateX(Math.PI / 2); shoeGeo.scale(1, 0.7, 1); shoeGeo.translate(0, -0.012, 0.025);
  const torsoGeoM = lathe([[0.001, 0.5], [0.085, 0.505], [0.09, 0.56], [0.087, 0.62], [0.098, 0.7], [0.11, 0.77], [0.105, 0.81], [0.07, 0.835], [0.03, 0.845], [0.001, 0.846]], 18);
  const torsoGeoF = lathe([[0.001, 0.5], [0.095, 0.505], [0.097, 0.55], [0.078, 0.62], [0.088, 0.7], [0.096, 0.76], [0.094, 0.805], [0.06, 0.83], [0.028, 0.84], [0.001, 0.842]], 18);
  const pelvisGeo = new THREE.SphereGeometry(0.095, 14, 10, 0, TAU, 0, Math.PI * 0.62); pelvisGeo.rotateX(Math.PI); pelvisGeo.scale(1, 0.8, 0.72); pelvisGeo.translate(0, 0.53, 0);
  const neckGeo = new THREE.CylinderGeometry(0.026, 0.03, 0.06, 10); neckGeo.translate(0, 0.865, 0);
  const humanHeadGeo = new THREE.SphereGeometry(0.064, 20, 16); humanHeadGeo.scale(0.9, 1.12, 1.0);
  { const pos = humanHeadGeo.attributes.position; for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), z = pos.getZ(i); if (y < -0.01) { const k = Math.min(1, (-0.01 - y) / 0.06); pos.setX(i, pos.getX(i) * (1 - k * 0.35)); if (z < 0) pos.setZ(i, z * (1 - k * 0.5)); } } humanHeadGeo.computeVertexNormals(); }
  const noseGeo = new THREE.ConeGeometry(0.009, 0.022, 6); noseGeo.rotateX(Math.PI / 2 + 0.5);
  const earGeo = new THREE.SphereGeometry(0.013, 8, 6); earGeo.scale(0.5, 1.2, 0.8);
  const eyeGeo = new THREE.SphereGeometry(0.0085, 8, 6);
  const browGeo = new THREE.BoxGeometry(0.02, 0.0035, 0.004);
  const lipGeo = new THREE.CapsuleGeometry(0.003, 0.016, 2, 6); lipGeo.rotateZ(Math.PI / 2);
  const eyeWhite = lambert(0xe9e4dc, { roughness: 0.3 }), irisMat = lambert(0x2a1d14, { roughness: 0.2 }), lipMat = lambert(0x9a5a50, { roughness: 0.5 });
  function makePerson(o) {
    const g = new THREE.Group();
    const body = new THREE.Group(); g.add(body);
    const kid = !!o.small;
    const female = ["long", "bun"].includes(o.style || styleFor(o));
    body.scale.setScalar(kid ? ADULT * 0.68 : ADULT * (0.97 + ((o.name || "").length % 5) * 0.015));
    const skinC = realSkin(o.skin);
    const skin = lambert(skinC, { roughness: 0.55 });
    const shirt = cloth(o.shirt), pants = cloth(o.pants || "#2f3b52"), shoe = lambert(0x1e1f22, { roughness: 0.4 });
    // Legs: thigh -> knee -> shin -> shoe.
    const legs = [-0.06, 0.06].map(x => {
      const hip = new THREE.Group(); hip.position.set(x, 0.5, 0);
      const thigh = new THREE.Mesh(thighGeo, pants); thigh.scale.set(1.2, 1, 1.2); thigh.castShadow = true; hip.add(thigh);
      const knee = new THREE.Group(); knee.position.y = -0.235; hip.add(knee);
      const shin = new THREE.Mesh(shinGeo, pants); shin.scale.set(1.2, 1, 1.2); shin.castShadow = true; knee.add(shin);
      const foot = new THREE.Mesh(shoeGeo, shoe); foot.scale.set(1.15, 1.1, 1.1); foot.position.y = -0.235; knee.add(foot);
      body.add(hip); return { hip, knee };
    });
    const pelvis = new THREE.Mesh(pelvisGeo, pants); pelvis.scale.set(1.18, 1, 1.12); body.add(pelvis);
    const torso = new THREE.Mesh(female ? torsoGeoF : torsoGeoM, shirt); torso.scale.set(1.18, 1, 0.74); torso.castShadow = true; body.add(torso);
    const neck = new THREE.Mesh(neckGeo, skin); neck.scale.set(1.2, 1, 1.2); body.add(neck);
    // Arms: shoulder -> elbow -> forearm -> hand. Long sleeves for some people.
    const longSleeve = !o.swim && (o.name || "you").length % 2 === 0;
    const arms = [-1, 1].map(sd => {
      const sh = new THREE.Group(); sh.position.set(sd * (female ? 0.118 : 0.138), 0.8, 0); sh.rotation.z = sd * 0.08;
      const ua = new THREE.Mesh(upperArmGeo, shirt); ua.scale.set(1.25, 1, 1.25); ua.castShadow = true; sh.add(ua);
      const elbow = new THREE.Group(); elbow.position.y = -0.16; sh.add(elbow);
      const fa = new THREE.Mesh(foreArmGeo, longSleeve ? shirt : skin); fa.scale.set(1.2, 1, 1.2); elbow.add(fa);
      const hand = new THREE.Mesh(handGeo, skin); hand.position.y = -0.15; elbow.add(hand);
      body.add(sh); return { sh, elbow };
    });
    // Head and face.
    const head = new THREE.Group(); head.position.y = 0.93; body.add(head);
    const skull = new THREE.Mesh(humanHeadGeo, skin); skull.castShadow = true; head.add(skull);
    const face = new THREE.Group(); head.add(face);   // small face parts, hidden when the person is far away
    const nose = new THREE.Mesh(noseGeo, skin); nose.position.set(0, -0.008, 0.064); face.add(nose);
    [-1, 1].forEach(sd => {
      const ear = new THREE.Mesh(earGeo, skin); ear.position.set(sd * 0.057, 0, 0.0); face.add(ear);
      const ew = new THREE.Mesh(eyeGeo, eyeWhite); ew.position.set(sd * 0.022, 0.012, 0.052); ew.scale.set(1.2, 0.75, 0.6); face.add(ew);
      const ir = new THREE.Mesh(eyeGeo, irisMat); ir.position.set(sd * 0.022, 0.012, 0.0565); ir.scale.setScalar(0.55); face.add(ir);
      const br = new THREE.Mesh(browGeo, lambert(S.shade(o.hair, -0.1))); br.position.set(sd * 0.022, 0.027, 0.058); br.rotation.z = -sd * 0.12; face.add(br);
    });
    const lips = new THREE.Mesh(lipGeo, lipMat); lips.position.set(0, -0.033, 0.054); face.add(lips);
    // Hair.
    const hairM = lambert(muted(o.hair, 0.12), { roughness: 0.65 });
    const style = o.style || styleFor(o);
    if (style !== "bald") {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 18, 12, 0, TAU, 0, Math.PI * 0.55), hairM); cap.scale.set(0.93, 1.12, 1.04); cap.position.set(0, 0.006, -0.004); cap.rotation.x = -0.35; head.add(cap);
    } else {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 6, 16, Math.PI * 1.3), hairM); ring.rotation.set(Math.PI / 2, 0, -Math.PI * 0.15 + Math.PI); ring.position.set(0, -0.005, -0.004); head.add(ring);
    }
    if (style === "long") { const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.09, 4, 10), hairM); back.position.set(0, -0.04, -0.03); back.scale.set(1.05, 1, 0.5); head.add(back); }
    if (style === "bun") { const bun = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), hairM); bun.position.set(0, 0.06, -0.05); head.add(bun); }
    if (style === "spiky") { const top = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 1), hairM); top.scale.set(0.95, 0.55, 1); top.position.set(0, 0.05, -0.005); head.add(top); }
    if (o.cap) { const sc2 = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 10, 0, TAU, 0, Math.PI * 0.6), lambert(o.cap, { roughness: 0.3 })); sc2.scale.set(0.95, 1.1, 1.05); sc2.position.y = 0.004; head.add(sc2); }
    if (o.hat) {
      const hm = lambert(muted(o.hat, 0.2), { map: clothTex });
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 10, 0, TAU, 0, Math.PI / 2), hm); crown.scale.set(0.95, 0.75, 1.05); crown.position.y = 0.035; head.add(crown);
      const peak = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.006, 16, 1, false, -Math.PI / 2, Math.PI), hm); peak.scale.z = 1.3; peak.position.set(0, 0.038, 0.05); head.add(peak);
    }
    const shadow = contactShadow(0.26); g.add(shadow);
    g.userData = { legs, arms, body, head, face, shadow, sig: personSig(o), human: true };
    return g;
  }
  const styleFor = o => ["short", "long", "bun", "spiky", "short"][Math.abs([...(o.name || "you")].reduce((a, c) => a + c.charCodeAt(0), 0)) % 5];
  const personSig = o => [o.shirt, o.hat, o.ride].join("|");
  // Soft dark spot under everyone and everything that moves, so they sit on the ground.
  const [csc, csg] = mk(64, 64);
  { const r = csg.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, "rgba(0,0,0,.45)"); r.addColorStop(1, "rgba(0,0,0,0)"); csg.fillStyle = r; csg.fillRect(0, 0, 64, 64); }
  const csMat = new THREE.MeshBasicMaterial({ map: canvasTex(csc), transparent: true, depthWrite: false });
  const csGeo = new THREE.PlaneGeometry(1, 1); csGeo.rotateX(-Math.PI / 2);
  function contactShadow(size, sz) { const m = new THREE.Mesh(csGeo, csMat); m.scale.set(size * 2, 1, (sz || size) * 2); m.position.y = 0.02; m.renderOrder = -1; return m; }

  function makeAnimal(type, color) {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    body.scale.setScalar(type === "dog" ? 0.75 : 0.6);
    const col = muted(color || { dog: "#b98b5e", cat: "#7d7f82", bunny: "#ece8e2" }[type], 0.15);
    const fur = (() => { const [c, g2] = mk(64, 64); g2.fillStyle = "#fff"; g2.fillRect(0, 0, 64, 64); for (let i = 0; i < 500; i++) { g2.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; g2.fillRect(Math.random() * 64, Math.random() * 64, 1, 3); } return canvasTex(c); })();
    const m = lambert(col, { map: fur }), dark = lambert(type === "dog" ? "#7f4f24" : type === "cat" ? "#495057" : "#ffc9c9");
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
    g.add(contactShadow(0.15, 0.2));
    g.userData = { legs, tail, body };
    return g;
  }

  // Shared car parts: glowing headlights (bloom at night) and five-spoke alloy rims.
  const carHeadMat = new THREE.MeshStandardMaterial({ color: 0xfffbe6, emissive: 0xfff2cc, emissiveIntensity: 0.4, roughness: 0.1, metalness: 0.1 });
  const [rimC, rimX] = mk(128, 128);
  { const x = rimX, c = 64; x.clearRect(0, 0, 128, 128);
    const gr = x.createRadialGradient(c, c, 4, c, c, 62); gr.addColorStop(0, "#f4f6f8"); gr.addColorStop(0.75, "#b9bec4"); gr.addColorStop(1, "#7d838a");
    x.fillStyle = gr; x.beginPath(); x.arc(c, c, 62, 0, TAU); x.fill();
    x.fillStyle = "#26292c"; for (let k = 0; k < 5; k++) { const a0 = k * TAU / 5 + 0.28, a1 = a0 + TAU / 5 - 0.56; x.beginPath(); x.moveTo(c + Math.cos(a0) * 18, c + Math.sin(a0) * 18); x.arc(c, c, 50, a0, a1); x.lineTo(c + Math.cos(a1) * 18, c + Math.sin(a1) * 18); x.closePath(); x.fill(); }
    x.strokeStyle = "#5c6168"; x.lineWidth = 4; x.beginPath(); x.arc(c, c, 58, 0, TAU); x.stroke();
    x.fillStyle = "#9aa0a6"; x.beginPath(); x.arc(c, c, 12, 0, TAU); x.fill();
    x.fillStyle = "#3a3e42"; for (let k = 0; k < 5; k++) { const a = k * TAU / 5 - 0.03; x.beginPath(); x.arc(c + Math.cos(a) * 7, c + Math.sin(a) * 7, 1.8, 0, TAU); x.fill(); } }
  const rimMat = new THREE.MeshStandardMaterial({ map: canvasTex(rimC), metalness: 0.9, roughness: 0.28, side: THREE.DoubleSide });
  const rimGeo = new THREE.CircleGeometry(0.105, 20);
  function makeCar(color, opts = {}) {
    const g = new THREE.Group();
    const L = (opts.bus ? 1.35 : 1) * S.CAR_L / T, Wd = S.CAR_W / T;
    // Real car paints: metallic silver, black, white, deep blue, dark red, grey and green. Taxis stay yellow.
    const taxi = !opts.bus && color.toLowerCase() === "#fcc419";
    const PAINTS = ["#b9bdc2", "#18191c", "#e8e9ea", "#1d3557", "#6d1a1a", "#5b6066", "#2f4a3a", "#8a8f96"];
    const real = opts.driver ? "#8b1e1e" : opts.bus ? "#c8a21a" : taxi ? "#e0b416" : PAINTS[[...color].reduce((a, c) => a + c.charCodeAt(0), 0) % PAINTS.length];
    const PhysMat = touch ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial;
    const paint = new PhysMat({ color: real, metalness: 0.55, roughness: 0.32, ...(touch ? {} : { clearcoat: 1, clearcoatRoughness: 0.08 }) });
    const glass = new THREE.MeshStandardMaterial({ color: 0x10161c, metalness: 0.2, roughness: 0.05, envMapIntensity: 1.5 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd0d4d8, metalness: 1, roughness: 0.18 });
    const dark = lambert(0x1c1e20, { roughness: 0.6 });
    // Rounded body from a side outline, extruded across the car's width.
    const h0 = 0.12, h1 = 0.4;
    const side = new THREE.Shape();
    side.moveTo(-L / 2, h0); side.lineTo(L / 2 - 0.05, h0); side.quadraticCurveTo(L / 2, h0, L / 2, h0 + 0.08);
    const hood = opts.bus ? 0 : 0.06, boot = opts.bus ? 0 : 0.025;
    side.lineTo(L / 2, h1 - 0.1 - hood); side.quadraticCurveTo(L / 2 - 0.02, h1 - hood, L / 2 - 0.15, h1 - hood + 0.008);
    if (!opts.bus) side.quadraticCurveTo(L * 0.3, h1 - 0.01, L * 0.2, h1);
    side.lineTo(-L * 0.3, h1); if (!opts.bus) side.quadraticCurveTo(-L * 0.4, h1 - boot, -L / 2 + 0.1, h1 - boot);
    side.quadraticCurveTo(-L / 2, h1 - boot, -L / 2, h1 - 0.1 - boot); side.lineTo(-L / 2, h0);
    const bodyGeo = new THREE.ExtrudeGeometry(side, { depth: Wd - 0.08, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3, curveSegments: 6 });
    bodyGeo.translate(0, 0, -(Wd - 0.08) / 2);
    const body = new THREE.Mesh(bodyGeo, paint); body.castShadow = true; g.add(body);
    // Cabin: glass all round with a painted roof.
    const cab = new THREE.Shape();
    const cl = opts.bus ? L * 0.92 : L * 0.55, cx = opts.bus ? 0 : -L * 0.07, ch = opts.bus ? 0.46 : 0.24;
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
    const tyre = lambert(0x161718, { roughness: 0.85 });
    const wheels = [];
    [[L * 0.32, Wd / 2 - 0.02], [L * 0.32, -Wd / 2 + 0.02], [-L * 0.32, Wd / 2 - 0.02], [-L * 0.32, -Wd / 2 + 0.02]].forEach(([x, z]) => {
      const w = new THREE.Group(); w.position.set(x, 0.14, z);
      w.add(new THREE.Mesh(tyreGeo, tyre));
      if (HIGH) { const r = new THREE.Mesh(rimGeo, rimMat); r.position.z = Math.sign(z) * 0.058; if (z < 0) r.rotation.y = Math.PI; w.add(r); }
      else w.add(new THREE.Mesh(hubGeo, chrome));
      g.add(w); wheels.push(w);
    });
    // Bumpers, lights, mirrors, number plates.
    [L / 2 + 0.03, -L / 2 - 0.03].forEach(x => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, Wd - 0.04), dark); b.position.set(x, 0.2, 0); g.add(b); });
    const headM = carHeadMat;
    const tail = new THREE.MeshStandardMaterial({ color: 0x8a1c1c, emissive: 0xff1a10, emissiveIntensity: 0.3, roughness: 0.25 });
    [Wd / 2 - 0.12, -Wd / 2 + 0.12].forEach(z => {
      const hy = opts.bus ? 0.3 : 0.29;
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), headM); h.scale.set(0.45, 0.75, 1.4); h.position.set(L / 2 + 0.03, hy, z * 0.98); g.add(h);
      if (HIGH) { const ring = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.075, 0.17), chrome); ring.position.set(L / 2 + 0.018, hy, z * 0.98); g.add(ring); }
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.07, 0.16), tail); t.position.set(-L / 2 - 0.035, opts.bus ? 0.38 : 0.33, z); g.add(t);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.08), paint); mirror.position.set(cx + cl / 2 - 0.08, h1 + 0.05, Math.sign(z) * (Wd / 2 + 0.05)); g.add(mirror);
    });
    if (HIGH) {
      // Front grille with chrome slats, black sills, door seams and handles, chrome window line.
      const grille = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.07, Wd * 0.38), dark); grille.position.set(L / 2 + 0.03, 0.29, 0); g.add(grille);
      for (let k = -1; k <= 1; k++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.008, Wd * 0.36), chrome); sl.position.set(L / 2 + 0.035, 0.29 + k * 0.022, 0); g.add(sl); }
      [-1, 1].forEach(sd => {
        const sill = new THREE.Mesh(new THREE.BoxGeometry(L * 0.5, 0.05, 0.02), dark); sill.position.set(0, h0 + 0.03, sd * (Wd / 2 + 0.005)); g.add(sill);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(cl * 0.96, 0.012, 0.012), chrome); trim.position.set(cx, h1 + 0.025, sd * (Wd * 0.4 + 0.03)); g.add(trim);
        const doors = opts.bus ? [] : [cx + cl * 0.02, cx - cl * 0.48];
        doors.forEach(dx => { const seam = new THREE.Mesh(new THREE.BoxGeometry(0.008, h1 - h0 - 0.06, 0.01), dark); seam.position.set(dx, (h0 + h1) / 2 + 0.01, sd * (Wd / 2 + 0.003)); g.add(seam);
          const hd = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.012), chrome); hd.position.set(dx + cl * 0.2, h1 - 0.06, sd * (Wd / 2 + 0.008)); g.add(hd); });
      });
    }
    const plateM = lambert(0xf2efe4, { roughness: 0.4 });
    [L / 2 + 0.065, -L / 2 - 0.065].forEach(x => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.06, 0.2), plateM); p.position.set(x, 0.2, 0); g.add(p); });
    if (opts.bus) { const sign = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.1, 0.5), new THREE.MeshBasicMaterial({ color: 0xffb020 })); sign.position.set(L / 2 + 0.01, h1 + 0.36, 0); g.add(sign); }
    if (taxi) { // taxi sign on yellow cars
      const ts = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.12), lambert(0xffffff)); ts.position.set(cx - 0.03, h1 + ch + 0.11, 0); g.add(ts);
    }
    const beam = new THREE.Mesh(beamGeo, beamMat); beam.position.set(L / 2 + 1.3, 0.04, 0); g.add(beam);
    g.add(contactShadow(L * 0.6, Wd * 0.65));
    if (opts.driver) {
      const d = new THREE.Mesh(humanHeadGeo, lambert(realSkin(S.player.skin), { roughness: 0.55 })); d.scale.setScalar(ADULT); d.position.set(cx + 0.02, h1 + 0.12, 0.1); g.add(d);
      const torsoD = new THREE.Mesh(torsoGeoM, cloth(S.player.shirt)); torsoD.scale.set(ADULT, ADULT, ADULT * 0.62); torsoD.position.set(cx + 0.02, h1 + 0.12 - 0.93 * ADULT, 0.1); g.add(torsoD);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.068 * ADULT, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), lambert(muted(S.player.hat || S.player.hair, 0.12))); hair.scale.set(0.93, 1.12, 1.04); hair.position.set(cx + 0.02, h1 + 0.125, 0.1); g.add(hair);
    }
    joinWithin(g, o => wheels.some(w => w === o.parent) || o === beam);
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
    g.scale.setScalar(0.85);
    return g;
  }

  // People, pets and cars live on layer 2: drawn and shadowed as usual, but left out of the water reflections.
  const toL2 = o => { o.traverse(c => c.layers.set(2)); return o; };
  makePerson = (f => o => toL2(f(o)))(makePerson);
  makeCar = (f => (c, o) => toL2(f(c, o)))(makeCar);
  makeAnimal = (f => (t, c) => toL2(f(t, c)))(makeAnimal);
  const npcMeshes = S.NPCS.map(n => { const m = n.dog ? makeAnimal("dog") : makePerson(n); m.userData.npc = n; scene.add(m); return m; });
  // Far-away people: the same person standing still, joined into about five pieces instead of about thirty.
  const npcFar = S.NPCS.map(n => {
    if (n.dog) return null;
    const f = makePerson(n); f.userData = {}; joinWithin(f, () => false); toL2(f);
    f.traverse(o => { if (o.isMesh) o.castShadow = false; });
    f.visible = false; scene.add(f); return f;
  });
  // Swimmers: their bodies sit low in the water, with a ripple ring round them.
  const rippleMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false });
  const rippleGeo = new THREE.RingGeometry(0.18, 0.24, 24); rippleGeo.rotateX(-Math.PI / 2);
  const swimMeshes = (S.SWIMMERS || []).map(sw => {
    const m = makePerson({ ...sw, pants: sw.shirt });
    const rp = new THREE.Mesh(rippleGeo, rippleMat); rp.position.y = 0.045; m.add(rp); m.userData.ripple = rp;
    scene.add(m); return m;
  });
  function placeSwimmer(m, sw, dt, now) {
    m.position.set(sw.x / T, 0, sw.y / T);
    m.rotation.y = lerpAngle(m.rotation.y, faceAngle(sw.dir), Math.min(1, dt * 4));
    const u = m.userData, sc = u.body.scale.y, t = sw.step;
    if (sw.moving) { // front crawl: body flat at the surface, arms windmill, legs kick
      u.body.rotation.x = 1.25; u.body.position.y = -0.22 * sc + Math.sin(t * 2) * 0.01; u.body.position.z = -0.45 * sc;
      for (let i = 0; i < 2; i++) { u.arms[i].sh.rotation.x = -(t * 1.6 + i * Math.PI) % TAU; u.arms[i].elbow.rotation.x = -0.3; u.legs[i].hip.rotation.x = Math.sin(t * 5 + i * Math.PI) * 0.3; u.legs[i].knee.rotation.x = 0.2; }
      u.head.rotation.x = -0.9;
    } else { // treading water: upright, shoulders at the surface
      u.body.rotation.x = 0.1; u.body.position.y = -0.74 * sc + Math.sin(now / 500 + t) * 0.012; u.body.position.z = 0;
      for (let i = 0; i < 2; i++) { u.arms[i].sh.rotation.x = -0.4; u.arms[i].sh.rotation.z = (i ? 1 : -1) * (0.9 + Math.sin(now / 400 + t) * 0.3); u.arms[i].elbow.rotation.x = -0.4; u.legs[i].hip.rotation.x = Math.sin(now / 300 + i * Math.PI) * 0.4; u.legs[i].knee.rotation.x = 0.6; }
      u.head.rotation.x = 0;
    }
    if (sw.moving) for (let i = 0; i < 2; i++) u.arms[i].sh.rotation.z = (i ? 1 : -1) * 0.08;
    if (u.ripple) u.ripple.visible = true;
    if (u.shadow) u.shadow.visible = false;
    const rs = 1 + ((now / 900 + t) % 1) * 0.8; u.ripple.scale.set(rs * (sw.moving ? 1.6 : 1.2), 1, rs * (sw.moving ? 1.6 : 1.2)); u.ripple.material.opacity = 0.35;
    u.ripple.position.y = 0.045 - u.body.position.y * 0; 
    // Hit by a splash wave: lifted up, tipped backwards and spun round as the wave carries them off.
    if (sw.spin > 0) {
      const k = sw.spin / 1.1, arc = Math.sin(k * Math.PI);
      m.rotation.y = faceAngle(sw.dir) + (1 - k) * TAU * 1.5;
      m.position.y = arc * 0.28; u.body.rotation.x = -0.9 * arc; u.head.rotation.x = -0.4 * arc;
      for (let i = 0; i < 2; i++) { u.arms[i].sh.rotation.z = (i ? 1 : -1) * (1.6 + arc * 0.8); u.arms[i].sh.rotation.x = -0.3; }
      u.ripple.scale.setScalar(1 + (1 - k) * 1.2); u.ripple.material.opacity = 0.45 * k;
    } else m.position.y = 0;
  }
  // Water spray for splashes: droplets fly up and fall back, with a white ring spreading on the water.
  const dropGeo = new THREE.SphereGeometry(0.03, 6, 4);
  const dropMat = new THREE.MeshStandardMaterial({ color: 0xe8f6ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85, emissive: 0x335566, emissiveIntensity: 0.4 });
  const drops = new THREE.InstancedMesh(dropGeo, dropMat, 400); drops.count = 0; drops.frustumCulled = false; scene.add(drops);
  const dropList = [], seenSplash = new WeakSet();
  const ringGeoS = new THREE.RingGeometry(0.7, 1, 32); ringGeoS.rotateX(-Math.PI / 2);
  const splashRings = Array.from({ length: 6 }, () => { const r = new THREE.Mesh(ringGeoS, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); r.visible = false; scene.add(r); return r; });
  let ringI = 0;
  function updateSplashes(dt) {
    for (const sp of S.splashes || []) {
      if (seenSplash.has(sp)) continue; seenSplash.add(sp);
      const n = sp.big ? 46 : 18;
      for (let i = 0; i < n && dropList.length < 400; i++) {
        const a = Math.random() * TAU, out = (sp.big ? 1.6 : 1) * (0.4 + Math.random() * 0.9);
        dropList.push({ x: sp.x / T, y: 0.08, z: sp.y / T, vx: Math.cos(a) * out, vy: (sp.big ? 2.6 : 1.8) + Math.random() * 1.6, vz: Math.sin(a) * out, s: (sp.mine ? 0.4 : 0.6) + Math.random() * 0.8 });
      }
      if (sp.mine) continue;   // no ring for your own splash: it would cover your eyes in the Eyes view
      const r = splashRings[ringI++ % splashRings.length]; r.position.set(sp.x / T, 0.06, sp.y / T); r.userData.t = 0; r.userData.big = sp.big; r.visible = true;
    }
    let c = 0;
    for (let i = dropList.length - 1; i >= 0; i--) {
      const d = dropList[i]; d.vy -= 9 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y < 0.02) { dropList.splice(i, 1); continue; }
      m4.compose(v3.set(d.x, d.y, d.z), q.identity(), sc3.setScalar(d.s)); drops.setMatrixAt(c++, m4);
    }
    drops.count = c; drops.instanceMatrix.needsUpdate = true;
    for (const r of splashRings) if (r.visible) {
      r.userData.t += dt; const t = r.userData.t, sz = 0.4 + t * 1.0;
      r.scale.set(sz, 1, sz); r.material.opacity = Math.max(0, 0.45 * (1 - t / 1.2)); if (t > 1.2) r.visible = false;
    }
  }
  // Swimming-area side ropes back to the beach, and a low wooden fence round the pond.
  {
    const ropeM = lambert(0xf1ede4), floatM = lambert(0xd63a2f, { roughness: 0.5 });
    for (const x of [1, W - 1]) {
      const rope = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 3.2), ropeM); rope.position.set(x, 0.07, 44.6); scene.add(rope);
      for (let z = 43.4; z < 46.2; z += 0.6) { const f2 = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), floatM); f2.position.set(x, 0.06, z); scene.add(f2); }
    }
    // Wooden beach fences at both ends of the beach mark the edge of town.
    for (const x of [0.12, W - 0.12]) {
      for (let z = 40; z <= 43.01; z += 0.5) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.55, 6), lambert(0xffffff, { map: woodTex })); post.position.set(x, 0.27, z); post.castShadow = true; scene.add(post); }
      [0.2, 0.42].forEach(h => { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 3), lambert(0xffffff, { map: woodTex })); rail.position.set(x, h, 41.5); rail.castShadow = true; scene.add(rail); });
    }
    const P2 = S.pond;
    if (P2) {
      const cx = P2.x / T, cz = P2.y / T, rx = (P2.rx + 14) / T, rz = (P2.ry + 14) / T, posts = [];
      const gaps = S.FENCE_GAPS || [], gw = S.GAP_W || 0.2, inGap = a => gaps.some(gp => Math.abs(Math.atan2(Math.sin(a - gp), Math.cos(a - gp))) < gw);
      for (let i = 0; i < 40; i++) { const a = i / 40 * TAU - Math.PI; if (!inGap(a)) posts.push([cx + Math.cos(a) * rx, cz + Math.sin(a) * rz, a]); }
      for (const gp of gaps) for (const sd of [-1, 1]) { const a = gp + sd * gw; posts.push([cx + Math.cos(a) * rx, cz + Math.sin(a) * rz, a]); }
      const postGeo = new THREE.CylinderGeometry(0.025, 0.03, 0.32, 6); postGeo.translate(0, 0.16, 0);
      instanced(postGeo, lambert(0xffffff, { map: woodTex }), posts, ([x, z]) => [x, 0, z, 1]);
      // Rails in two arcs, leaving the north and south gaps open.
      const arcs = [[-Math.PI / 2 + gw, Math.PI / 2 - gw], [Math.PI / 2 + gw, Math.PI * 1.5 - gw]];
      [0.12, 0.26].forEach(h => arcs.forEach(([a0, a1]) => {
        const pts3 = []; for (let i = 0; i <= 40; i++) { const a = a0 + (a1 - a0) * i / 40; pts3.push(new THREE.Vector3(cx + Math.cos(a) * rx, h, cz + Math.sin(a) * rz)); }
        const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts3), 60, 0.012, 4, false), lambert(0x7a5636)); tube.castShadow = true; scene.add(tube);
      }));
    }
  }
  const withRipple = m => { const rp = new THREE.Mesh(rippleGeo, rippleMat); rp.position.y = 0.045; rp.visible = false; m.add(rp); m.userData.ripple = rp; return m; };
  let playerMesh = withRipple(makePerson(S.player)); scene.add(playerMesh);
  let rideMesh = null, rideSeen = null;
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 4), new THREE.MeshBasicMaterial({ color: 0xffd43b }));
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
  const lookEyes = emojiSprite("👀", 0.42); lookEyes.visible = false; scene.add(lookEyes);

  // ---------- Weather: rain, grey skies and umbrellas ----------
  const RAIN_N = HIGH ? 3200 : 2000, RAIN_BOX = 34, RAIN_H = 14;
  const rainPos = new Float32Array(RAIN_N * 6), rainLocal = new Float32Array(RAIN_N * 4);
  for (let i = 0; i < RAIN_N; i++) { rainLocal[i * 4] = (Math.random() - 0.5) * RAIN_BOX; rainLocal[i * 4 + 1] = Math.random() * RAIN_H; rainLocal[i * 4 + 2] = (Math.random() - 0.5) * RAIN_BOX; rainLocal[i * 4 + 3] = 9 + Math.random() * 5; }
  const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3).setUsage(THREE.DynamicDrawUsage));
  const rainLines = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xdfe8f5, transparent: true, opacity: 0.7, depthWrite: false }));
  rainLines.frustumCulled = false; rainLines.visible = false; rainLines.raycast = () => {}; rainLines.layers.set(2); scene.add(rainLines);
  api.rain = rainLines;
  // Umbrellas: one instanced canopy and one handle for everybody in town (cheap: 2 draw calls).
  const umbGeo = new THREE.ConeGeometry(0.34, 0.15, 12, 1, true); umbGeo.translate(0, 0.075, 0);
  const umbStick = new THREE.CylinderGeometry(0.012, 0.012, 0.42, 5); umbStick.translate(0, -0.13, 0);
  const umbN = S.NPCS.length + 1;
  const umbrellas = new THREE.InstancedMesh(umbGeo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 }), umbN);
  const umbSticks = new THREE.InstancedMesh(umbStick, steel, umbN);
  const UMB_COL = [0xe03131, 0x1971c2, 0xf08c00, 0x2f9e44, 0xae3ec9, 0xe64980, 0xfab005];
  for (let i = 0; i < umbN; i++) umbrellas.setColorAt(i, new THREE.Color(UMB_COL[i % UMB_COL.length]));
  for (const u of [umbrellas, umbSticks]) { u.count = 0; u.frustumCulled = false; u.castShadow = true; u.raycast = () => {}; u.layers.set(2); scene.add(u); }
  api.umbrellas = umbrellas;
  const CLOUD_DAY = new THREE.Color("#8e99a6"), CLOUD_NIGHT = new THREE.Color("#141922"), cloudC = new THREE.Color(), RAIN_UP = new THREE.Vector3();
  function updateWeather(dt, night, eyes) {
    const wx = S.weather || { rain: 0, cloud: 0 }, cl = wx.cloud, rn = wx.rain, p = S.player;
    if (cl > 0.001) {
      cloudC.copy(CLOUD_DAY).lerp(CLOUD_NIGHT, night);
      scene.background.lerp(cloudC, cl * 0.75); scene.fog.color.copy(scene.background); skyU.horizon.value.copy(scene.background);
      skyU.top.value.lerp(cloudC, cl * 0.8); skyU.sunGlow.value *= 1 - cl * 0.85;
      sun.intensity *= 1 - cl * 0.72; hemi.intensity *= 1 - cl * 0.15; scene.environmentIntensity *= 1 - cl * 0.35;
      starMat.opacity *= 1 - cl;
      if (physSky) { const u = physSky.material.uniforms; u.skyGain.value = 0.3 * (1 - cl * 0.6); u.turbidity.value += cl * 8; u.showSunDisc.value = cl > 0.4 ? 0 : u.showSunDisc.value; }
    } else if (physSky) physSky.material.uniforms.skyGain.value = 0.3;
    // Rain falls in a box that moves with the camera.
    rainLines.visible = rn > 0.01;
    if (rainLines.visible) {
      const n = Math.round(RAIN_N * Math.min(1, rn)), cx = camLook.x, cz = camLook.z, len = 0.5;
      for (let i = 0; i < n; i++) {
        const k = i * 4; let y = rainLocal[k + 1] - rainLocal[k + 3] * dt;
        if (y < 0) y += RAIN_H;
        rainLocal[k + 1] = y;
        // Wrap each drop round the camera so the rain always surrounds you.
        let x = rainLocal[k] - cx; x -= Math.round(x / RAIN_BOX) * RAIN_BOX; let z = rainLocal[k + 2] - cz; z -= Math.round(z / RAIN_BOX) * RAIN_BOX;
        const wx0 = cx + x, wz0 = cz + z, j = i * 6;
        rainPos[j] = wx0; rainPos[j + 1] = y; rainPos[j + 2] = wz0;
        rainPos[j + 3] = wx0 - 0.04; rainPos[j + 4] = y + len; rainPos[j + 5] = wz0;
      }
      rainGeo.setDrawRange(0, n * 2); rainGeo.attributes.position.needsUpdate = true;
      rainLines.material.opacity = 0.45 + rn * 0.4 - night * 0.2;
    }
    // Everyone on foot (not swimming) holds an umbrella when it rains.
    let c = 0;
    if (rn > 0.35) {
      const put = (x, y, z, i) => {
        q.setFromAxisAngle(upV, i * 0.7); m4.compose(v3.set(x, y, z), q, sc3.set(1, 1, 1)); umbrellas.setMatrixAt(c, m4);
        if (umbrellas.instanceColor) umbrellas.setColorAt(c, cloudC.setHex(UMB_COL[i % UMB_COL.length]));
        umbSticks.setMatrixAt(c, m4); c++;
      };
      S.NPCS.forEach((n, i) => { const m = npcMeshes[i]; if (!n.dog && (m.visible || (npcFar[i] && npcFar[i].visible))) put(n.x / T + 0.08, (n.sit != null ? 0.82 : 1.0), n.y / T, i + 1); });
      if (!p.inCar && !p.swimming && !eyes) put(p.x / T + 0.08, 1.0 + (p.jumpZ || 0) * 0.42 - (p.sit != null ? 0.18 : 0) + (p.ride ? 0.2 : 0), p.y / T, 0);
    }
    umbrellas.count = umbSticks.count = c;
    if (c) { umbrellas.instanceMatrix.needsUpdate = umbSticks.instanceMatrix.needsUpdate = true; if (umbrellas.instanceColor) umbrellas.instanceColor.needsUpdate = true; }
    // Looking left and right at the kerb.
    lookEyes.visible = (p.lookT || 0) > 0 && !eyes && !p.inCar;
    if (lookEyes.visible) lookEyes.position.set(p.x / T, rn > 0.35 ? 1.6 : 1.25, p.y / T);
  }

  // Speech bubble is a page element that follows the person on screen.
  const bubbleEl = document.createElement("div");
  bubbleEl.className = "bubble3d hidden";
  document.body.appendChild(bubbleEl);

  // ---------- Each frame ----------
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), sunDir = new THREE.Vector3(-0.4, 0.8, 0.3);
  let camReady = false;
  const ray = new THREE.Raycaster(); ray.layers.enable(2);
  const faceAngle = d => [Math.PI, Math.PI / 2, 0, -Math.PI / 2][d];
  const lerpAngle = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
  let lastNow = performance.now();

  // Walking, running, jumping, sitting and riding poses for the jointed bodies.
  function placeWalker(mesh, o, dt, ride) {
    mesh.position.set(o.x / T, 0, o.y / T);
    mesh.rotation.y = lerpAngle(mesh.rotation.y, faceAngle(o.dir || 0), Math.min(1, dt * 12));
    const u = mesh.userData;
    if (u.human) {
      const L = u.legs, A = u.arms, t = o.step || 0, mv = o.moving && !ride;
      const run = mv && o.running, jumpZ = o.jumpZ || 0, sit = o.sit != null;
      const amp = run ? 0.85 : 0.5;
      let lean = 0;
      for (let i = 0; i < 2; i++) {
        const ph = t + i * Math.PI, sw = Math.sin(ph);
        let hip = 0, knee = 0, sh = 0, el = -0.15;
        if (sit) { hip = -1.45; knee = 1.55; sh = -0.5; el = -0.8; }
        else if (ride === "ride-bike") { hip = -1.1 + Math.sin(t * 0.8 + i * Math.PI) * 0.35; knee = 1.2 + Math.cos(t * 0.8 + i * Math.PI) * 0.35; sh = -0.9; el = -0.3; }
        else if (ride) { hip = i ? -0.15 : 0.05; knee = 0.15; sh = -0.75; el = -0.4; }
        else if (jumpZ > 0) { hip = -0.6 * jumpZ; knee = 1.1 * jumpZ; sh = -2.6 * jumpZ; el = -0.2; }
        else if (mv) {
          hip = -sw * amp;                                      // leg swings forward and back
          knee = Math.max(0, Math.sin(ph + 1.6)) * (run ? 1.6 : 0.95); // knee bends as the foot lifts
          sh = sw * amp * 0.85; el = -(run ? 1.4 : 0.25) - Math.max(0, sw) * 0.35;
          lean = run ? 0.22 : 0.04;
        } else { const br = Math.sin(performance.now() / 900 + o.x) * 0.02; sh = br; el = -0.12; }
        if (o === S.player && o.throwT > 0 && i === 1) { sh = -2.2 * Math.sin(Math.PI * (1 - o.throwT / 0.5)); el = -0.3; }
        L[i].hip.rotation.x = hip; L[i].knee.rotation.x = knee;
        A[i].sh.rotation.x = sh; A[i].elbow.rotation.x = el; A[i].sh.rotation.z = (i ? 1 : -1) * 0.08;
      }
      u.body.rotation.x = sit ? -0.06 : lean;
      const s = u.body.scale.y;
      let y = 0;
      if (sit) y = 0.25 + 0.05 * s - 0.5 * s;            // hips rest on the bench seat top, thighs flat
      else if (mv) y = Math.abs(Math.cos(t)) * (run ? 0.035 : 0.015) - (run ? 0.03 : 0);
      if (jumpZ > 0) y += jumpZ * 0.42;
      u.body.position.y = y;
      u.body.position.z = sit ? -0.06 : 0;
      u.head.rotation.y = sit ? Math.sin(performance.now() / 2500) * 0.4 : 0; u.head.rotation.x = 0;
      if (u.ripple) u.ripple.visible = false;
      if (u.shadow) u.shadow.visible = true;
    } else if (u.legs) {
      u.legs.forEach((l, i) => { l.rotation.x = o.moving ? Math.sin(o.step + (i % 2) * Math.PI) * 0.7 : 0; });
      if (u.tail) u.tail.rotation.y = Math.sin(performance.now() / 90) * 0.5;
    }
  }

  // Keep it smooth: if frames stay slow, step quality down one notch at a time until the game runs smoothly:
  // first resolution, then ambient occlusion, then mirror reflections, then bloom, then resolution again (down to 0.75x).
  // When there is lots of spare time, step back up. Auto frame rate: when the computer is working hard it first
  // lowers the frame rate (60 -> 45 -> 30), then the effects; with room to spare it gives them back.
  let slowT = 0, fastT = 0, skipT = 0, frameAvg = 16, notch = 0, probeT = 0, probeWait = 25, probedAt = -1e9, cpuMs = 2;
  const FIXQ = !!localStorage.getItem("town:fixq");   // testing only: keep the chosen quality fixed
  const maxPR = renderer.getPixelRatio();
  const steps = [
    () => maxPR > 1.01 && setPR(Math.max(1, maxPR - 0.25)),
    () => maxPR > 1.01 && setPR(1),
    () => { if (!gtao || !gtao.enabled) return false; gtao.enabled = false; gtaoOff = true; },
    () => { if (!waters.length || !mirrorsOn) return false; mirrorsOn = false; waters.forEach(w => { w.visible = false; }); sea.visible = true; if (api.pondPlain) api.pondPlain.visible = true; },
    () => { if (!bloom || !bloom.enabled) return false; bloom.enabled = false; },
    () => setPR(0.75),
  ];
  function setPR(v) { if (Math.abs(renderer.getPixelRatio() - v) < 0.01) return false; renderer.setPixelRatio(v); resize(); }
  // GPU timer (where the browser has one): how long the graphics chip really works on a frame, so we know when
  // there is room to step back up (the gap between frames can't show that once a cap is in place).
  const gl = renderer.getContext();
  let tq = null; try { tq = gl.getExtension("EXT_disjoint_timer_query_webgl2"); } catch { tq = null; }
  const queries = []; let gpuMs = -1, gpuSeen = 0;
  const gpuBegin = () => { if (!tq || queries.length > 3) return null; const q = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, q); return q; };
  const gpuEnd = q => { if (q) { gl.endQuery(tq.TIME_ELAPSED_EXT); queries.push(q); } };
  function gpuPoll() {
    while (queries.length && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = queries.shift();
      if (!gl.getParameter(tq.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; if (ms > 0.05) { gpuMs = gpuMs < 0 ? ms : gpuMs * 0.9 + ms * 0.1; gpuSeen++; } }
      gl.deleteQuery(q);
    }
  }
  const AUTO = [30, 45, 60];
  api.perf = () => ({ cap: fpsNow, pick: window.SunnyTownGfx.pick(), gpuMs: gpuSeen > 20 ? +gpuMs.toFixed(1) : -1, cpuMs: +cpuMs.toFixed(1), pr: renderer.getPixelRatio(), notch });
  function keepSmooth(ms) {
    // Menu open or idle (drawn slowly on purpose): don't count those gaps as "slow", and skip the first frames after.
    if (document.hidden || ms > 250 || S.touring || FIXQ || S.idle) { slowT = fastT = 0; skipT = 3; return; }
    if (skipT > 0) { skipT--; return; }
    const G = window.SunnyTownGfx, gap = 1000 / G.fps(), auto = G.pick() === "auto", i = AUTO.indexOf(fpsNow);
    frameAvg += (ms - frameAvg) * 0.05;
    const gpuOk = gpuSeen > 20, work = Math.max(gpuMs, cpuMs);
    const slow = gpuOk ? work > gap * 0.9 : frameAvg > gap * 1.5;
    const fast = gpuOk ? work < gap * 0.5 : frameAvg < 12;
    if (slow) { slowT += ms; fastT = 0; } else if (fast) { fastT += ms; slowT = 0; } else { slowT = 0; fastT = 0; }
    if (slowT > 2000) {
      slowT = 0;
      if (auto && i > 0) { fpsNow = AUTO[i - 1]; frameAvg = 1000 / fpsNow; if (performance.now() - probedAt < 6000) probeWait = Math.min(probeWait * 2, 240); }
      else if (notch < steps.length) { while (notch < steps.length && steps[notch++]() === false); frameAvg = 1000 / fpsNow * 1.1; }
    } else if (fastT > 8000) {
      fastT = 0;
      if (notch > 0 && notch <= 2 && renderer.getPixelRatio() < maxPR) { setPR(Math.min(maxPR, renderer.getPixelRatio() + 0.25)); notch = Math.max(0, notch - 1); }
      else if (auto && i >= 0 && i < 2 && work < 1000 / AUTO[i + 1] * 0.7) fpsNow = AUTO[i + 1];
    }
    // No GPU timer: Auto tries the next frame rate up now and then, and comes back down if it's too much.
    if (auto && !gpuOk && !slow && i >= 0 && i < 2 && (probeT += ms / 1000) > probeWait) { probeT = 0; probedAt = performance.now(); fpsNow = AUTO[i + 1]; frameAvg = 1000 / fpsNow; }
  }
  joinScenery();
  function frame(now) {
    if (tq) gpuPoll();
    keepSmooth(now - lastNow); frameNo++;
    const dt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now;
    const p = S.player, save = S.save;

    // Player look changes (new shirt, hat or ride).
    if (personSig(p) !== playerMesh.userData.sig) { scene.remove(playerMesh); playerMesh = withRipple(makePerson(p)); scene.add(playerMesh); }
    if (p.ride !== rideSeen) { if (rideMesh) scene.remove(rideMesh); rideMesh = p.ride ? makeRide(p.ride) : null; if (rideMesh) scene.add(rideMesh); rideSeen = p.ride; }
    if ((save.paint || null) !== paintSeen) { paintSeen = save.paint || null; repaintHome(); }

    // You, on foot or in your car.
    const eyes = !!S.eyes;
    playerMesh.visible = !p.inCar && !eyes;
    if (!p.inCar) {
      if (p.swimming) placeSwimmer(playerMesh, p, dt, now); else placeWalker(playerMesh, p, dt, p.ride);
      if (rideMesh) { rideMesh.visible = true; rideMesh.position.copy(playerMesh.position); rideMesh.rotation.y = playerMesh.rotation.y; playerMesh.position.y = p.ride === "ride-bike" ? -0.15 : 0.05; }
    } else if (rideMesh) rideMesh.visible = false;
    if (p.inCar) {
      if (!playerCar) { playerCar = makeCar("#ff6b6b", { driver: true }); scene.add(playerCar); }
      playerCar.visible = true; playerCar.position.set(p.x / T, 0, p.y / T); playerCar.rotation.y = -p.angle;
      playerCar.userData.tail.color.set((p.carV || 0) < 5 ? 0xff2020 : 0x8a1c1c); playerCar.userData.tail.emissiveIntensity = (p.carV || 0) < 5 ? 2.4 : 0.25 + S.nightAlpha() / 0.55 * 1.4;
      playerCar.userData.wheels.forEach(w => { w.rotation.z -= (p.carV || 0) / T * dt / 0.14; });
    } else if (playerCar) playerCar.visible = false;
    arrow.visible = !p.inCar && !eyes;
    arrow.position.set(p.x / T, (p.swimming ? 0.55 : 1.25) + Math.sin(now / 250) * 0.05 + (p.jumpZ || 0) * 0.42 - (p.sit != null ? 0.2 : 0), p.y / T);
    arrow.rotation.y += dt * 2;
    bread.visible = save.bread === 1 && !p.inCar && !p.swimming && !eyes;
    bread.position.set(p.x / T + 0.26, 0.62, p.y / T);

    // Townsfolk.
    // People far from the camera are skipped, and faces are only drawn up close.
    const cp = camera.position;
    S.NPCS.forEach((n, i) => {
      const m = npcMeshes[i], f = npcFar[i], dx = n.x / T - cp.x, dz = n.y / T - cp.z, d2 = dx * dx + dz * dz + (cp.y - 0.5) * (cp.y - 0.5);
      const show = d2 < (eyes ? 1225 : 1600), far = f && n.sit == null && d2 > 324;
      m.visible = show && !far; if (f) f.visible = show && far;
      if (!show) return;
      if (far) { f.position.set(n.x / T, 0, n.y / T); m.rotation.y = f.rotation.y = lerpAngle(f.rotation.y, faceAngle(n.dir || 0), Math.min(1, dt * 12)); m.position.copy(f.position); return; }
      if (m.userData.face) m.userData.face.visible = d2 < 150;
      placeWalker(m, n, dt);
    });
    (S.SWIMMERS || []).forEach((sw, i) => placeSwimmer(swimMeshes[i], sw, dt, now));
    updateSplashes(dt);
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
      m.visible = true;
      m.userData.tail.color.set(c.v < 20 ? 0xff2020 : 0x8a1c1c); m.userData.tail.emissiveIntensity = c.v < 20 ? 2.4 : 0.25 + night * 1.4;
      m.userData.wheels.forEach(w => { w.rotation.z -= c.v / T * dt / 0.14; });
    });
    beamMat.opacity = night * 0.55; carHeadMat.emissiveIntensity = 0.4 + night * 3.2;
    for (const tl of tLights) { const st = S.lightFor(tl.axis); for (const [n, l, gl] of tl.lenses) { l.material = lightMats[n][st === n ? 1 : 0]; gl.visible = st === n; } }

    // Ducks paddle round the pond.
    timeU.value = now / 1000;
    const pi = api.pondInfo;
    if (pi) {
      ducks.forEach((d, i) => {
        const sd = S.ducks && S.ducks[i];
        if (sd && sd.x) { d.position.set(sd.x / T, 0.035 + Math.sin(now / 400 + i) * 0.006, sd.y / T); d.rotation.y = lerpAngle(d.rotation.y, -sd.ang, Math.min(1, dt * 5)); d.userData.neck.rotation.z = sd.peck ? -0.9 : 0; }
      });
      const fd = S.feed;
      crumbs.forEach((c, i) => {
        c.visible = !!fd && fd.t > 0 && i < fd.t * 2;
        if (!c.visible) return;
        const age = 6 - fd.t, fall = Math.min(1, age / 0.6), px = S.player.x / T, pz = S.player.y / T;
        const tx = fd.x / T + Math.cos(i * 2.4) * (0.1 + i * 0.03), tz = fd.y / T + Math.sin(i * 2.4) * (0.08 + i * 0.02);
        c.position.set(px + (tx - px) * fall, 0.04 + Math.sin(fall * Math.PI) * 0.5 + (1 - fall) * 0.45, pz + (tz - pz) * fall);
      });
      fountainDrops.forEach(d => { const u = d.userData; u.t = (u.t + dt * 0.9) % 1; const r = u.t * 0.42; d.position.set(pi.cx + Math.cos(u.a) * r, 0.78 + u.t * 0.9 - u.t * u.t * 1.6, pi.cz + Math.sin(u.a) * r); });
      api.pondWater.material.normalMap.offset.set((now / 40000) % 1, (now / 55000) % 1);
    }
    (api.buoys || []).forEach(b => { b.position.y = 0.08 + Math.sin(now / 700 + b.userData.bob) * 0.04; });
    if (api.lighthouse) { api.lighthouse.rotation.y = now / 1500; api.lighthouse.material.opacity = night * 0.35; }
    // Smoke rises from chimneys.
    puffs.forEach(sp => { const u = sp.userData; u.t = (u.t + dt * 0.25) % 1; sp.position.set(u.base.x + u.t * 0.8, u.base.y + u.t * 2.2, u.base.z); const s = 0.3 + u.t * 0.9; sp.scale.set(s, s, 1); sp.material.opacity = (1 - u.t) * 0.7; });
    seaNormal.offset.set((now / 30000) % 1, (now / 22000) % 1); shore.position.z = 44.4 + Math.sin(now / 1800) * 0.12;

    // Target ring for tap-to-walk.
    const tg = S.target;
    ring.visible = !!tg; if (tg) { ring.position.set(tg.x / T, 0.04, tg.y / T); const s = 1 + Math.sin(now / 150) * 0.15; ring.scale.set(s, s, s); }

    // Time of day: sky colour, sunlight and glowing windows.
    const h = (save.minutes % 1440) / 60;
    const dusk = Math.min(1, Math.max(0, 1 - Math.abs(h - 18.3) / 1.3) + Math.max(0, 1 - Math.abs(h - 6.3) / 1.0));
    const sky = SKY_DAY.clone().lerp(SKY_DUSK, dusk * 0.7).lerp(SKY_NIGHT, night);
    scene.background.copy(sky); scene.fog.color.copy(sky);
    skyU.horizon.value.copy(sky);
    skyU.top.value.set("#4a86c5").lerp(new THREE.Color("#4a5a8a"), dusk * 0.5).lerp(new THREE.Color("#03060f"), night);
    // The sun travels across the sky from east (morning) to west (evening); a cool moon lights the night.
    const dayK = Math.min(1, Math.max(0, (h - 6) / 14));
    const elev = Math.max(0.28, Math.sin(Math.PI * dayK)) , az = Math.PI * (0.15 + dayK * 0.7);
    sunDir.set(Math.cos(az), elev * 1.6, 0.45).normalize();
    if (night > 0.6) sunDir.set(-0.3, 1, 0.5).normalize();
    skyU.sunDir.value.copy(sunDir); skyU.sunGlow.value = Math.max(0, 1 - night * 1.4);
    hemi.intensity = 1.0 - night * 0.8;
    hemi.color.set(0xcfe3f5).lerp(new THREE.Color("#ffd2b0"), dusk * 0.5);
    sun.intensity = 4.3 * (1 - night * 0.95);
    sun.color.setRGB(1, 0.95 - dusk * 0.28, 0.86 - dusk * 0.45).lerp(new THREE.Color("#9fb4ff"), night > 0.6 ? 0.8 : 0);
    scene.environmentIntensity = 1.05 - night * 0.9;
    renderer.toneMappingExposure = 1.3 - night * 0.05;
    starMat.opacity = Math.max(0, night - 0.3) * 1.2;
    if (physSky) {
      // The real sun sets below the horizon in the evening, so the sky turns orange, then deep blue.
      const se = Math.sin(Math.PI * (h - 5.5) / 13.5), skySun = new THREE.Vector3(Math.cos(az), Math.max(-0.35, se), 0.45).normalize();
      const u = physSky.material.uniforms;
      u.sunPosition.value.copy(skySun); u.time.value = now / 1000;
      u.turbidity.value = 2.6 + dusk * 3; u.rayleigh.value = 1.1 + dusk * 1.4;
      u.showSunDisc.value = se > -0.05 ? 1 : 0;
      physSky.position.copy(camera.position);
      refreshSkyEnv(skySun);
    }
    for (const w of waters) {
      const wu = w.material.uniforms;
      wu.time.value = now / 1000 * 0.55; wu.sunDirection.value.copy(sunDir);
      wu.sunColor.value.copy(sun.color).multiplyScalar(Math.max(0.08, 1 - night) * 0.6);
    }
    if (bloom) { bloom.strength = 0.1 + night * 0.55; bloom.threshold = 1.8 - night * 1.0; bloom.radius = 0.45 + night * 0.25; }
    if (physSky) scene.environmentIntensity *= 0.55;
    windowMats.forEach(m => { m.emissiveIntensity = night * 1.1; });
    bulbMat.emissiveIntensity = 0.1 + night * 3;
    glowMat.opacity = night * (bloom ? 0.35 : 0.75);
    updateWeather(dt, night, eyes);

    // Camera follows you from above and behind, a bit further on tall phone screens.
    const cv = S.camView && S.camView.ready ? S.camView : { x: p.x, y: p.y, zoom: 1 };
    const fx = cv.x / T, fz = cv.y / T;
    const aspect = innerWidth / innerHeight;
    const dist = (aspect < 0.8 ? 12 : aspect < 1.2 ? 11 : 10) * zoom * cv.zoom;
    camLook.set(fx, 0.4, fz);
    const want = new THREE.Vector3(fx, dist * 0.86, fz + dist * 0.55);
    if (!camReady) { camPos.copy(want); camReady = true; } else camPos.lerp(want, Math.min(1, dt * 6));
    camera.position.copy(camPos); camera.lookAt(camLook.x, camLook.y, camLook.z - (camPos.z - want.z) * 0);
    { const tx = 28 / SHADOW, sx = Math.round(fx / tx) * tx, sz = Math.round(fz / tx) * tx;   // snap to shadow texels so edges don't shimmer
      sun.position.set(sx + sunDir.x * 25, sunDir.y * 25, sz + sunDir.z * 25); sun.target.position.set(sx, 0, sz); }
    skyDome.position.copy(camera.position); stars.position.copy(camera.position);
    seeU.uPlayer.value.set(fx, 0.4 + (p.jumpZ || 0) * 0.4, fz); seeU.uCam.value.copy(camera.position);
    // Eyes view: the camera sits in your character's head (or the driver's seat) and looks where you face.
    if (eyes !== eyesWas) { eyesWas = eyes; camera.fov = eyes ? 70 : (innerWidth / innerHeight < 0.8 ? 50 : 42); camera.near = eyes ? 0.03 : 0.2; camera.updateProjectionMatrix(); scene.fog.density = eyes ? 0.011 : 0.018; }
    scene.fog.density = (eyes ? 0.011 : 0.018) * (1 + ((S.weather && S.weather.cloud) || 0) * 0.8);
    if (eyes) {
      const L = S.look, base = p.inCar ? p.angle : (p.yaw ?? Math.PI / 2), yaw = base + L.yaw;
      let h = p.inCar ? 0.6 : p.swimming ? 0.16 : p.sit != null ? 0.56 : 0.8;
      if (!p.inCar && !p.swimming) h += (p.jumpZ || 0) * 0.35 + (p.ride ? 0.2 : 0) + (p.moving ? Math.abs(Math.sin(p.step || 0)) * 0.025 : 0);
      if (p.swimming) h += Math.sin(now / 500) * 0.02;
      const ahead = p.inCar ? 0.12 : 0.05;
      camera.position.set(p.x / T + Math.cos(base) * ahead, h, p.y / T + Math.sin(base) * ahead);
      const cp = Math.cos(L.pitch);
      camera.lookAt(camera.position.x + Math.cos(yaw) * cp, h + Math.sin(L.pitch), camera.position.z + Math.sin(yaw) * cp);
      skyDome.position.copy(camera.position); stars.position.copy(camera.position);
      seeU.uPlayer.value.set(p.x / T, h, p.y / T); seeU.uCam.value.copy(camera.position);
      camPos.copy(camera.position); camReady = false;   // the sky camera starts fresh when you switch back
    }

    // See-through buildings when they hide you.
    const hits = new Set();
    if (!eyes) for (const [ox, oy, oz] of [[0, 0.9, 0], [0, 0.1, 0.4], [-0.6, 0.5, 0], [0.6, 0.5, 0]]) {
      const pt = new THREE.Vector3(fx + ox, oy, fz + oz);
      ray.set(camera.position, pt.clone().sub(camera.position).normalize());
      ray.far = camera.position.distanceTo(pt) - 0.2;
      ray.intersectObjects(buildingMeshes, false).forEach(x => hits.add(x.object.userData.place));
    }
    // Buildings close in front of the camera fill the bottom of the screen, so they go see-through too.
    if (!eyes) for (const pl of S.PLACES) if (pl.y > fz + 0.5 && pl.y < camPos.z - 1 && Math.abs(pl.x + pl.w / 2 - fx) < pl.w / 2 + 6) hits.add(pl);
    buildings.forEach(b => {
      const want = hits.has(b.userData.place) ? 0.3 : 1;
      b.userData.fade += (want - b.userData.fade) * Math.min(1, dt * 8);
      b.userData.meshes.forEach(m => { (Array.isArray(m.material) ? m.material : [m.material]).forEach(mm => { mm.opacity = b.userData.fade; }); });
    });

    // Speech bubble.
    const bub = S.bubble;
    if (bub) {
      const v = new THREE.Vector3(bub.npc.x / T, bub.npc.dog ? 0.5 : bub.npc.small ? 0.8 : 1.15, bub.npc.y / T).project(camera);
      bubbleEl.classList.remove("hidden");
      bubbleEl.innerHTML = "";
      const b = document.createElement("b"); b.textContent = bub.npc.dog ? "🐕" : bub.npc.name; bubbleEl.appendChild(b);
      bubbleEl.appendChild(document.createTextNode(bub.text));
      bubbleEl.style.left = `${(v.x + 1) / 2 * innerWidth}px`;
      bubbleEl.style.top = `${(1 - v.y) / 2 * innerHeight}px`;
    } else bubbleEl.classList.add("hidden");

    if (physSky) physSky.position.copy(camera.position);
    if (frameNo % (SAVER ? 3 : 2) === 0 || frameNo < 4) renderer.shadowMap.needsUpdate = true;
    const q = gpuBegin();
    if (composer) { const ao = gtao && !gtaoOff; if (ao) aoHide(); composer.render(dt); if (ao) aoShow(); } else renderer.render(scene, camera);
    gpuEnd(q);
    cpuMs = cpuMs * 0.9 + (performance.now() - now) * 0.1;
  }

  // ---------- The camera's "film": ambient occlusion, bloom and anti-aliasing (High and Ultra) ----------
  let composer = null, gtao = null, bloom = null, gtaoOff = false;
  const aoList = [];
  if (FX) {
    const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 2 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    if (ULTRA) {
      // Ambient occlusion: soft contact shadows where walls meet the ground, under cars, benches and trees.
      gtao = new GTAOPass(scene, camera, innerWidth, innerHeight);
      gtao.output = GTAOPass.OUTPUT.Default; gtao.blendIntensity = 1.0;
      gtao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.6, thickness: 1.0, scale: 1.1, samples: 8, distanceFallOff: 1, screenSpaceRadius: false });
      gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 8 });
      const gs = gtao.setSize.bind(gtao); gtao.setSize = (w, h) => gs(Math.ceil(w / 2), Math.ceil(h / 2));
      composer.addPass(gtao);
    }
    bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.16, 0.5, 0.93);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
  // See-through things (leaves, glass, labels, faded buildings) are left out of the occlusion pass so they don't cast grey boxes.
  function aoHide() {
    if (!aoList.length) scene.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; if (o.isSprite || o.isPoints || ms.some(m => m.alphaTest > 0 || m.transparent)) aoList.push(o); });
    for (const o of aoList) { const ms = Array.isArray(o.material) ? o.material : [o.material]; o.userData.aoVis = o.visible; if (o.isSprite || o.isPoints || ms.some(m => m.alphaTest > 0 || m.opacity < 0.99)) o.visible = false; }
    // Hide them only while the occlusion pass draws its depth and normals.
    gtao.enabled = true;
  }
  function aoShow() { for (const o of aoList) o.visible = o.userData.aoVis; }
  if (gtao) {
    // The scene is drawn normally by the first pass; only the occlusion pass sees the hidden list.
    const rp = composer.passes[0], origRender = rp.render.bind(rp);
    rp.render = (...a) => { aoShow(); origRender(...a); if (!gtaoOff) for (const o of aoList) { const ms = Array.isArray(o.material) ? o.material : [o.material]; if (o.isSprite || o.isPoints || ms.some(m => m.alphaTest > 0 || m.opacity < 0.99)) o.visible = false; } };
  }

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); }
    camera.aspect = innerWidth / innerHeight;
    camera.fov = eyesWas ? 70 : camera.aspect < 0.8 ? 50 : 42;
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
  // Screen position of a map point (used by the tour's pin).
  api.project = (x, y) => { const v = new THREE.Vector3(x / T, 0.6, y / T).project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, behind: v.z > 1 }; };
  let pref = "3d"; try { pref = localStorage.getItem(VIEW_KEY) || "3d"; } catch {}
  setActive(pref !== "2d");
}
