// Metro City game: renderer, sky and water, the player (walk, run, jump, sit, swim), the camera with head look,
// ducks, minimap, menus and the main loop. Other systems (vehicles, people, fights) plug in through MC.systems.
(function () {
  const MC = window.MC, THREE = MC.THREE, W = MC.W, P = MC.People, Q = MC.Q;
  const { clamp, lerp, damp, wrapAngle } = MC;
  const $ = id => document.getElementById(id);
  MC.systems = MC.systems || [];

  // ---------- Age gate: the city edition of Sunny Town is for the 16 to 18+ group only. ----------
  const settings = window.BrainSettings ? window.BrainSettings.get() : { older: false };
  if (!settings.older) { $("age-lock").hidden = false; $("menu").hidden = true; return; }

  function webglOK() { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; } }
  if (!webglOK()) { $("menu-msg").textContent = "Your browser can't show 3D graphics (WebGL is off), so Sunny Town can't run here."; $("play-btn").disabled = true; return; }

  // ---------- Renderer, scene, camera ----------
  const canvas = $("view");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, powerPreference: MC.saver ? "low-power" : "high-performance" });
  renderer.setPixelRatio(Q.pr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  if (Q.shadows) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; }
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 2200);
  MC.scene = scene; MC.camera = camera; MC.renderer = renderer;

  // Sky dome: gradient, sun and moon discs, stars and moving clouds (mc-fx.js). Also the live reflection map.
  const SUN_DIR = new THREE.Vector3(0.45, 0.62, -0.64).normalize();
  const HORIZON = new THREE.Color(0xcfe3f2);
  MC.FX.horizon = HORIZON;
  const skyMat = MC.FX.makeSky(SUN_DIR, HORIZON);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1800, 48, 24), skyMat);
  sky.renderOrder = -10; sky.frustumCulled = false;
  MC.FX.initEnv(renderer, scene, skyMat);
  scene.environmentIntensity = 0.8;
  scene.add(sky);
  scene.fog = new THREE.Fog(HORIZON, Q.draw * MC.FX.fogNear, Q.draw * MC.FX.fogFar);
  scene.background = HORIZON;

  const hemi = new THREE.HemisphereLight(0xcfe2ff, 0x7a6a4a, 1.0); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  scene.add(sun); scene.add(sun.target);
  if (Q.shadows) {
    sun.castShadow = true; sun.shadow.mapSize.set(Q.shadows, Q.shadows);
    const s = Q.shadowBox; Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 420 });
    sun.shadow.bias = -0.0003; sun.shadow.normalBias = Q.shadows >= 4096 ? 0.03 : 0.04; sun.shadow.radius = Q.post ? 3 : 2;
  }

  // ---------- Day and night ----------
  // One game hour = one real minute. Sun and moon move, the sky, fog and light change colour, stars come out,
  // and the world's lamps, windows and car lights switch on (all emissive tricks, no extra real lights).
  const DN = MC.DN = { mode: localStorage.getItem("metro:time") || "cycle", t: 0 };
  MC.tod = DN.mode === "night" ? 22 : 10; MC.night = 0;
  const SKYC = { dayTop: new THREE.Color(0x1652b5), dayHor: new THREE.Color(0xb4d0ea), setTop: new THREE.Color(0x3b4a7a), setHor: new THREE.Color(0xf2a066), nightTop: new THREE.Color(0x030713), nightHor: new THREE.Color(0x141d33) };
  const MOON_DIR = new THREE.Vector3(-0.35, 0.7, 0.62).normalize();
  const stars = (() => {
    const n = 700, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, y = 0.08 + Math.random() * 0.92, r = Math.sqrt(1 - y * y); p.set([Math.cos(a) * r * 1500, y * 1500, Math.sin(a) * r * 1500], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    const m = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    m.frustumCulled = false; m.renderOrder = -9; m.visible = false; return m;
  })();
  sky.add(stars);
  const tc = new THREE.Color();
  MC.applyTime = function () {
    const h = MC.tod, a = (h - 6) / 12 * Math.PI, el = Math.sin(a);
    const day = clamp(el * 4 + 0.2, 0, 1), dusk = clamp(1 - Math.abs(el) * 4, 0, 1) * (el > -0.25 ? 1 : 0);
    MC.night = 1 - day;
    if (el > -0.04) { SUN_DIR.set(Math.cos(a) * 0.8, Math.max(0.06, el), -0.5).normalize(); sun.intensity = 2.6 * clamp(el * 3 + 0.15, 0.15, 1); sun.color.setHex(0xfff1dc).lerp(tc.setHex(0xff9a55), dusk * 0.75); }
    else { SUN_DIR.copy(MOON_DIR); sun.intensity = 0.5; sun.color.setHex(0x9fb6ff); }
    hemi.intensity = lerp(0.28, 1.0, day); hemi.color.setHex(0x34477a).lerp(tc.setHex(0xcfe2ff), day);
    skyMat.uniforms.top.value.copy(SKYC.nightTop).lerp(SKYC.dayTop, day).lerp(SKYC.setTop, dusk * 0.5);
    HORIZON.copy(SKYC.nightHor).lerp(SKYC.dayHor, day).lerp(SKYC.setHor, dusk * 0.7);
    scene.fog.color.copy(HORIZON);
    skyMat.uniforms.glow.value = el > -0.04 ? 1 : 0.15; skyMat.uniforms.glowC.value.setRGB(el > -0.04 ? 1 : 0.75, el > -0.04 ? 0.9 : 0.8, el > -0.04 ? 0.7 : 0.9);
    scene.environmentIntensity = MC.FX.envEvery < Infinity ? lerp(0.35, 0.85, day) : lerp(0.15, 0.7, day);
    stars.material.opacity = clamp(MC.night * 1.3 - 0.3, 0, 1); stars.visible = stars.material.opacity > 0.01;
    if (W.setNight) W.setNight(MC.night);
    if (MC.carMats) { MC.carMats.headM.emissiveIntensity = 0.6 + MC.night * 2.6; if (MC.carMats.taxiSignM) MC.carMats.taxiSignM.emissiveIntensity = 0.25 + MC.night * 1.4; }
    if (W.clouds) W.clouds.material.color.setHex(0x2a3348).lerp(tc.setHex(0xffffff), day).lerp(tc.setHex(0xffb38a), dusk * 0.5);
    if (MC.weatherTint) MC.weatherTint(day);
    skyMat.uniforms.moon.value.copy(MOON_DIR);
    MC.FX.afterTime(MC.sky || { sun, skyMat, HORIZON }, day, dusk);
    const hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 60);
    $("clock").textContent = `${MC.weatherIcon ? MC.weatherIcon(MC.night > 0.5) : MC.night > 0.5 ? "🌙" : "☀️"} ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  };
  MC.sky = { sun, hemi, skyMat, HORIZON, stars, scene, camera };
  MC.setTimeMode = mode => { DN.mode = mode; localStorage.setItem("metro:time", mode); if (mode === "day") MC.tod = 10; if (mode === "night") MC.tod = 22; MC.applyTime(); };
  function updateTime(dt) {
    if (DN.mode === "cycle") MC.tod = (MC.tod + dt / 60) % 24;
    if ((DN.t -= dt) <= 0) { DN.t = 0.25; MC.applyTime(); }
  }

  // ---------- The world ----------
  W.build(scene);
  MC.chunkInstances(scene);
  // Far mountains stay visible through the fog as a blue haze.
  scene.traverse(o => { if (o.isMesh && /mountain/.test(o.name)) { o.material = o.material.clone(); o.material.fog = false; o.material.color.set(0x8fa9bd); } });

  // Sea and pond water: shiny, moving ripples, see-through near the shore. Medium and up mix two ripple layers
  // moving different ways (mc-fx.js); Ultra swaps in real mirror water near you.
  const HQW = !!MC.T.waterN2, wn = HQW ? MC.T.waterN2 : MC.T.waterN;
  const seaMat = new THREE.MeshStandardMaterial({ color: HQW ? 0x145c76 : 0x1b6a86, roughness: HQW ? 0.04 : 0.08, metalness: 0.1, transparent: true, opacity: 0.86, normalMap: wn, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: HQW ? 1.3 : 1 });
  seaMat.normalMap.repeat.set(HQW ? 260 : 160, HQW ? 156 : 120);
  if (HQW) MC.FX.waterMat(seaMat);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 2400).rotateX(-Math.PI / 2), seaMat);
  sea.position.set(0, W.SEA_Y, W.SHORE - 0.5 + 1200); sea.receiveShadow = true; scene.add(sea);
  const pondTex = wn.clone(); pondTex.repeat.set(HQW ? 6 : 4, HQW ? 6 : 4); pondTex.needsUpdate = true;
  const pondMat = new THREE.MeshStandardMaterial({ color: 0x2f6650, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.88, normalMap: pondTex, normalScale: new THREE.Vector2(0.4, 0.4) });
  if (HQW) MC.FX.waterMat(pondMat);
  const pond = new THREE.Mesh(new THREE.CircleGeometry(W.POND.r + 0.02, 64).rotateX(-Math.PI / 2), pondMat);
  pond.position.set(W.POND.x, W.POND.y, W.POND.z); pond.receiveShadow = true; scene.add(pond);
  // Foam where waves meet the sand.
  const foamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false });
  if (MC.FX.foamTex) { foamMat.map = MC.FX.foamTex; foamMat.map.repeat.set(140, 1); }
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(1400, HQW ? 3 : 1.4).rotateX(-Math.PI / 2), foamMat);
  foam.position.set(0, W.SEA_Y + 0.02, W.SHORE + 0.3); scene.add(foam);
  MC.FX.noAO.add(foam);
  // Ultra: mirror water (reflects the towers, palms, sky and sun) for the sea and the pond while you are near.
  const mirrors = MC.FX.mirrors = []; let skip = null;
  MC.FX.whenReady(mod => {
    const mk = (geo, col, dist, size, fallback, near) => {
      const w = new mod.Water(geo, { textureWidth: 512, textureHeight: 512, waterNormals: MC.T.waterN2 || MC.T.waterN, sunDirection: SUN_DIR.clone(), sunColor: 0xffffff, waterColor: col, distortionScale: dist, fog: true });
      w.material.uniforms.size.value = size;
      // Deeper colour under the reflections (the stock shader looks grey in haze).
      w.material.fragmentShader = w.material.fragmentShader
        .replace("vec3 scatter = max( 0.0, dot( surfaceNormal, eyeDirection ) ) * waterColor;", "vec3 scatter = ( 0.45 + max( 0.0, dot( surfaceNormal, eyeDirection ) ) ) * waterColor * 1.5;")
        .replace("reflectionSample + specularLight, reflectance", "reflectionSample * vec3( 0.78, 0.9, 0.97 ) + specularLight, reflectance * 0.85");
      w.position.copy(fallback.position); w.rotation.x = -Math.PI / 2; w.receiveShadow = true;   // Water wants a flat XY plane turned to lie down
      // Only one mirror pass at a time (no mirror inside a mirror).
      const orig = w.onBeforeRender;
      // The reflection skips small things (grass, bins, signal lenses, rain): they would cost a lot and barely show.
      // At 45 fps and up the reflection is redrawn every second frame (the ripples hide the tiny lag); it was a
      // whole extra city render on every frame.
      let lastRef = -9;
      w.onBeforeRender = function (r, sc, cam) {
        if (MC.FX.inMirror) return;
        if (MC.fps >= 45 && frameNo - lastRef < 2 && frameNo > 3) return;
        lastRef = frameNo;
        if (!skip) { skip = []; scene.traverse(o => { if ((o.isInstancedMesh && o.geometry.boundingSphere && o.geometry.boundingSphere.radius < 1.3) || o.isPoints || o.isLineSegments || o.isSprite) skip.push(o); }); }
        const hid = []; for (const o of skip) if (o.visible) { o.visible = false; hid.push(o); }
        MC.FX.inMirror = true;
        try { orig.call(this, r, sc, cam); } finally { MC.FX.inMirror = false; for (const o of hid) o.visible = true; }
      };
      scene.add(w);
      mirrors.push({ w, fallback, near }); return w;
    };
    mk(new THREE.PlaneGeometry(4000, 2400), 0x0d6c86, 4.5, 2.0, sea, p => p.z > 70 && p.y < 120);
    mk(new THREE.CircleGeometry(W.POND.r + 0.02, 64), 0x1f4a3c, 1.4, 4.0, pond, p => Math.hypot(p.x - W.POND.x, p.z - W.POND.z) < 95 && p.y < 60);
    updateMirrors(0);
  });
  function updateMirrors(t) {
    const cp = camera.position, night = MC.night || 0;
    for (const m of mirrors) {
      const on = m.near(cp); m.w.visible = on; m.fallback.visible = !on;
      const u = m.w.material.uniforms;
      u.time.value = t * 0.55; u.sunDirection.value.copy(SUN_DIR);
      u.sunColor.value.copy(sun.color).multiplyScalar(Math.min(1.2, sun.intensity / 2.2));
    }
    void night;
  }
  // Blinking red lights on top of the towers.
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2020, fog: false });
  const beacons = W.beacons.map(p => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), beaconMat); m.position.copy(p); scene.add(m); return m; });

  // ---------- Ducks on the pond ----------
  const ducks = [];
  for (let i = 0; i < 9; i++) {
    const d = P.duck(); d.userData.a = MC.rand() * 6.28; d.userData.r = MC.rr(3, 10.5); d.userData.sp = MC.rr(0.12, 0.3) * (MC.rand() < 0.5 ? 1 : -1);
    d.userData.flee = 0; d.position.set(W.POND.x, W.POND.y, W.POND.z); scene.add(d); ducks.push(d);
  }
  function updateDucks(dt, t) {
    for (const d of ducks) {
      const u = d.userData;
      const px = player.x - W.POND.x, pz = player.z - W.POND.z, dx = d.position.x - player.x, dz = d.position.z - player.z, dist = Math.hypot(dx, dz);
      if (dist < 2.6 && player.mode === "swim") { u.flee = 1.5; }
      u.flee = Math.max(0, u.flee - dt);
      let x = d.position.x, z = d.position.z, nx, nz;
      if (u.flee > 0) { const k = 1.6 * dt / Math.max(dist, 0.1); nx = x + dx * k; nz = z + dz * k; if (MC.rand() < 0.01) sfx("quack"); }
      else { u.a += u.sp * dt / Math.max(u.r, 2) * 3; nx = W.POND.x + Math.cos(u.a) * u.r; nz = W.POND.z + Math.sin(u.a) * u.r; nx = lerp(x, nx, Math.min(1, dt * 1.5)); nz = lerp(z, nz, Math.min(1, dt * 1.5)); }
      // Ducks stay well inside the pond.
      const rr = Math.hypot(nx - W.POND.x, nz - W.POND.z), maxR = W.POND.r - 1.6;
      if (rr > maxR) { nx = W.POND.x + (nx - W.POND.x) * maxR / rr; nz = W.POND.z + (nz - W.POND.z) * maxR / rr; }
      const mvx = nx - x, mvz = nz - z;
      if (mvx * mvx + mvz * mvz > 1e-6) d.rotation.y = Math.atan2(mvx, mvz);
      d.position.set(nx, W.POND.y + Math.sin(t * 2 + u.a) * 0.015, nz);
      u.head.position.y = 0.25 + Math.sin(t * 3 + u.a * 2) * 0.01;
      void px; void pz;
    }
  }

  // ---------- Sound (Web Audio, no files) ----------
  let actx = null, master = null;
  function audio() {
    if (actx) return actx;
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); master = actx.createGain(); master.connect(actx.destination); } catch { return null; }
    const pref = window.BrainPrefs; master.gain.value = pref ? (pref.get("sfx") ? (pref.get("sfxVol") ?? 70) / 100 : 0) : 0.7;
    // Waves: looping filtered noise, louder near the beach.
    const buf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    const src = actx.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = actx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 500;
    waveGain = actx.createGain(); waveGain.gain.value = 0;
    src.connect(lp); lp.connect(waveGain); waveGain.connect(master); src.start();
    MC.noiseBuf = buf;
    return actx;
  }
  let waveGain = null;
  MC.audio = () => audio() && { ctx: actx, out: master };
  function sfx(name) {
    const a = audio(); if (!a || master.gain.value === 0) return;
    const t = a.currentTime;
    const tone = (f0, f1, dur, type = "sine", vol = 0.3) => { const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur); };
    const noise = (dur, freq, vol = 0.4, type = "lowpass") => { const s = a.createBufferSource(); s.buffer = MC.noiseBuf; const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq; const g = a.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur); };
    if (name === "jump") tone(220, 380, 0.15, "triangle", 0.12);
    else if (name === "land") noise(0.12, 300, 0.25);
    else if (name === "splash") { noise(0.5, 1400, 0.4, "bandpass"); noise(0.3, 400, 0.3); }
    else if (name === "stroke") noise(0.25, 900, 0.08, "bandpass");
    else if (name === "quack") { tone(520, 300, 0.12, "sawtooth", 0.08); setTimeout(() => sfx("quack2"), 140); }
    else if (name === "quack2") tone(480, 280, 0.1, "sawtooth", 0.06);
    else if (name === "sit") noise(0.15, 250, 0.15);
    else if (name === "punch") { noise(0.12, 600, 0.5); tone(140, 60, 0.12, "sine", 0.4); }
    else if (name === "whoosh") noise(0.18, 1800, 0.12, "bandpass");
    else if (name === "hurt") tone(300, 150, 0.2, "square", 0.08);
    else if (name === "click") tone(800, 800, 0.05, "square", 0.05);
    else if (name === "horn") { tone(392, 392, 0.35, "sawtooth", 0.12); tone(330, 330, 0.35, "sawtooth", 0.1); }
  }
  MC.sfx = sfx;
  // On the ground in the world: not in a vehicle and not a passenger on a flight. Traffic, people and the plane
  // only stop for (or bump into) you when this is true.
  MC.onFoot = () => !player.vehicle && player.mode !== "fly";

  // ---------- Player ----------
  const PR = 0.35;           // body radius
  const STEP = 0.55;         // highest step you can walk up
  const player = MC.player = {
    x: 0, z: 30, y: W.PLAZA, vy: 0, yaw: Math.PI, headYaw: 0, headPitch: 0,
    mode: "walk", onGround: true, run: false, phase: 0, move: 0, sitOn: null, vehicle: null,
    hp: 100, maxHp: 100, model: null, airT: 0,
  };
  player.model = P.make({ female: false, skin: 0xd9a47a, hair: 0x1e1a17, shirt: 0x1c2541, pants: 0x2b2b2b, style: "short", jacket: 0x3a506b, shoes: 0xf1f3f5 });
  scene.add(player.model);
  // Start on the plaza by the downtown towers, facing the park road.
  { const b = W.blockOf("towers"); player.x = b.x0 + 2.5; player.z = b.z1 - 2.5; player.yaw = -Math.PI / 2; player.y = W.PLAZA; }

  // Collision move for any round thing. Returns true if it moved the full way.
  MC.tryMove = function (e, dx, dz, r, step, opts = {}) {
    const dist = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(dist / 0.25));
    let ok = true;
    for (let i = 0; i < n; i++) {
      for (const axis of [0, 1]) {
        const nx = e.x + (axis === 0 ? dx / n : 0), nz = e.z + (axis === 1 ? dz / n : 0);
        if (axis === 0 && !dx) continue; if (axis === 1 && !dz) continue;
        if (W.hits(nx, nz, r) || (opts.extra && opts.extra(nx, nz))) { ok = false; continue; }
        const g = W.ground(nx, nz);
        if (g - e.y > step) { ok = false; continue; }
        if (opts.noWater) { const w = W.water(nx, nz); if (w !== null && w - g > opts.noWater) { ok = false; continue; } }
        e.x = nx; e.z = nz;
      }
    }
    // Belt and braces: never outside the map, whatever happens.
    e.x = clamp(e.x, -W.LIMIT + r, W.LIMIT - r); e.z = clamp(e.z, -W.LIMIT + r, W.SEA_LIMIT - r);
    return ok;
  };
  // If something ends up inside a wall (e.g. landing from a jump), move it to the nearest free spot.
  MC.unstick = function (e, r) {
    if (!W.hits(e.x, e.z, r)) return;
    for (let rad = 0.3; rad < 12; rad += 0.3) for (let a = 0; a < 6.28; a += 0.4) {
      const x = e.x + Math.cos(a) * rad, z = e.z + Math.sin(a) * rad;
      if (!W.hits(x, z, r) && Math.abs(W.ground(x, z) - e.y) < 1.5) { e.x = x; e.z = z; return; }
    }
  };

  // ---------- Input ----------
  const keys = new Set();
  const input = MC.input = { fwd: 0, turn: 0, lookX: 0, lookY: 0, run: false, jump: false, act: false, punch: false, kick: false, block: false };
  let runToggle = false;
  addEventListener("keydown", e => {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === "escape") { if (!$("menu").hidden) { if (started) resume(); } else pause(); return; }
    if (paused) return;
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
    if (!keys.has(k)) {
      if (k === " ") input.jump = true;
      if (k === "e") input.act = true;
      if (k === "f") input.punch = true;
      if (k === "g") input.kick = true;
      if (k === "c") { player.headYaw = 0; player.headPitch = 0; }
      if (k === "v") {
        // In a car: close -> far -> inside (driver's seat) -> close. On foot: close <-> far.
        if (player.vehicle && player.vehicle.def.car) { if (camInside) { camInside = false; camDist = 2.7; } else if (camDist > 3.5) camInside = true; else camDist = 5.5; }
        else { camInside = false; camDist = camDist > 3.5 ? 2.7 : 5.5; }
        if (camInside) MC.toast("Inside view: look around with the mouse or arrow keys. V to leave.", 2500);
      }
      if (k === "m") toggleMap();
    }
    keys.add(k);
  });
  addEventListener("keyup", e => keys.delete(e.key.toLowerCase()));
  addEventListener("blur", () => keys.clear());
  // Mouse look: click the game to lock the pointer, then move the mouse to turn your head.
  canvas.addEventListener("click", () => { if (!MC.touch && started && !paused && canvas.requestPointerLock) canvas.requestPointerLock(); });
  let dragging = false, lastX = 0, lastY = 0;
  addEventListener("mousemove", e => {
    if (paused) return;
    if (document.pointerLockElement === canvas) look(e.movementX, e.movementY);
    else if (dragging) { look(e.clientX - lastX, e.clientY - lastY); lastX = e.clientX; lastY = e.clientY; }
  });
  canvas.addEventListener("mousedown", e => { if (e.button === 2 || document.pointerLockElement !== canvas) { dragging = true; lastX = e.clientX; lastY = e.clientY; } });
  addEventListener("mouseup", () => dragging = false);
  canvas.addEventListener("contextmenu", e => e.preventDefault());
  canvas.addEventListener("wheel", e => { camDist = clamp(camDist + Math.sign(e.deltaY) * 0.5, 1.8, 7); e.preventDefault(); }, { passive: false });
  function look(mx, my) {
    const s = 0.0026 * MC.sens;
    player.headYaw -= mx * s; player.headPitch = clamp(player.headPitch - my * s, -0.95, 1.05);
  }
  // Touch: left stick moves and turns, drag on the right side looks around, buttons for actions.
  const stick = $("stick"), knob = stick.querySelector(".knob");
  let stickId = null, stickV = { x: 0, y: 0 }, lookId = null, lookLast = null;
  if (MC.touch) document.body.classList.add("touch");
  stick.addEventListener("touchstart", e => { const t = e.changedTouches[0]; stickId = t.identifier; moveStick(t); e.preventDefault(); }, { passive: false });
  addEventListener("touchmove", e => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) moveStick(t);
      else if (t.identifier === lookId && lookLast) { look((t.clientX - lookLast.x) * 1.4, (t.clientY - lookLast.y) * 1.4); lookLast = { x: t.clientX, y: t.clientY }; }
    }
  }, { passive: false });
  addEventListener("touchend", e => { for (const t of e.changedTouches) { if (t.identifier === stickId) { stickId = null; stickV = { x: 0, y: 0 }; knob.style.transform = ""; } if (t.identifier === lookId) { lookId = null; lookLast = null; } } });
  canvas.addEventListener("touchstart", e => { const t = e.changedTouches[0]; if (t.clientX > innerWidth * 0.35 && lookId === null) { lookId = t.identifier; lookLast = { x: t.clientX, y: t.clientY }; } }, { passive: true });
  function moveStick(t) {
    const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = (t.clientX - cx) / (r.width / 2), dy = (t.clientY - cy) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    stickV = { x: dx, y: dy }; knob.style.transform = `translate(${dx * 36}px, ${dy * 36}px)`;
  }
  const tap = (id, fn) => { const b = $(id); if (!b) return; b.addEventListener("touchstart", e => { e.preventDefault(); fn(true); }, { passive: false }); b.addEventListener("touchend", e => { e.preventDefault(); fn(false); }, { passive: false }); b.addEventListener("click", () => fn(true)); };
  tap("btn-jump", d => { if (d) input.jump = true; });
  tap("btn-act", d => { if (d) input.act = true; });
  tap("btn-run", d => { if (d) { runToggle = !runToggle; $("btn-run").classList.toggle("on", runToggle); } });
  tap("btn-punch", d => { if (d) input.punch = true; });
  tap("btn-kick", d => { if (d) input.kick = true; });
  function readInput() {
    const k = c => keys.has(c);
    input.fwd = (k("w") ? 1 : 0) - (k("s") ? 1 : 0) - stickV.y;
    input.turn = (k("a") ? 1 : 0) - (k("d") ? 1 : 0) - stickV.x;
    input.fwd = clamp(input.fwd, -1, 1); input.turn = clamp(input.turn, -1, 1);
    if (player.vehicle) {
      // On a vehicle the arrow keys drive: up forward, down back, left and right steer. (W/S/A/D still work too.)
      input.fwd = clamp(input.fwd + (k("arrowup") ? 1 : 0) - (k("arrowdown") ? 1 : 0), -1, 1);
      input.turn = clamp(input.turn + (k("arrowleft") ? 1 : 0) - (k("arrowright") ? 1 : 0), -1, 1);
      input.lookX = 0; input.lookY = 0;
    } else {
      input.lookX = (k("arrowleft") ? 1 : 0) - (k("arrowright") ? 1 : 0);
      input.lookY = (k("arrowup") ? 1 : 0) - (k("arrowdown") ? 1 : 0);
    }
    input.run = k("shift") || runToggle || Math.hypot(stickV.x, stickV.y) > 0.92;
    input.block = k("b");
  }

  // ---------- Prompts and messages ----------
  let toastT = 0;
  function toast(msg, ms = 2600) { const t = $("toast"); t.textContent = msg; t.classList.add("show"); toastT = ms / 1000; }
  MC.toast = toast;
  let promptText = "";
  function setPrompt(text) { if (text === promptText) return; promptText = text; const p = $("prompt"); p.textContent = text; p.classList.toggle("show", !!text); $("btn-act").classList.toggle("ready", !!text); }
  // Interactables: systems can register things the player can use with E. Each: { dist(player) -> metres|Infinity, label, use() }
  MC.interactables = [];

  // ---------- Player update ----------
  function nearestBench() {
    let best = null, bd = 1.7;
    for (const b of W.benches) { const d = Math.hypot(b.x - player.x, b.z - player.z); if (d < bd && !b.taken) { bd = d; best = b; } }
    return best;
  }
  function sitDown(b) {
    player.mode = "sit"; player.sitOn = b; b.taken = true;
    player.x = b.x + Math.sin(b.yaw) * 0.1; player.z = b.z + Math.cos(b.yaw) * 0.1; player.yaw = b.yaw; player.headYaw = 0;
    player.y = W.ground(b.x, b.z); sfx("sit");
    toast("Sitting on the bench. Move to stand up.");
  }
  function standUp() {
    const b = player.sitOn; b.taken = false; player.sitOn = null; player.mode = "walk";
    for (const d of [0.95, 1.2, -0.95, -1.2]) {
      const x = b.x + Math.sin(b.yaw) * d, z = b.z + Math.cos(b.yaw) * d;
      if (!W.hits(x, z, PR)) { player.x = x; player.z = z; break; }
    }
    player.y = W.ground(player.x, player.z);
  }

  let landT = 0;
  function updatePlayer(dt, t) {
    if (player.vehicle) return;   // the vehicle system drives
    if (player.mode === "fly") { player.move = 0; return; }   // a passenger on a flight (mc-fly.js)
    const p = player, inp = input;
    // Knocked flying by a vehicle (mc-knock.js): no control until you are back on your feet.
    if (p.fling) {
      if (MC.knock.step(p, dt, PR, { swims: true })) { p.move = 0; p.run = false; inp.jump = false; p.phase += dt * 4; return; }
      p.headYaw = 0;
    }
    // Head look from arrow keys.
    p.headYaw += inp.lookX * 1.9 * dt; p.headPitch = clamp(p.headPitch + inp.lookY * 1.3 * dt, -0.95, 1.05);

    if (p.mode === "sit") {
      if (Math.abs(inp.fwd) > 0.2 || Math.abs(inp.turn) > 0.2 || inp.jump) { standUp(); inp.jump = false; }
      else { p.headYaw = clamp(p.headYaw, -1.4, 1.4); p.move = 0; return; }
    }
    const swim = p.mode === "swim";
    const wade = !swim && (() => { const w = W.water(p.x, p.z); return w !== null && w - W.ground(p.x, p.z) > 0.35; })();
    // Turning: A/D turn the body; while walking, the body also turns toward where the head looks.
    p.yaw += inp.turn * (swim ? 1.6 : 2.4) * dt;
    if (Math.abs(inp.fwd) > 0.1) { const k = Math.min(1, dt * 3.2), d = p.headYaw * k; p.yaw += d; p.headYaw -= d; }
    // Standing still: the head turns up to ~75 degrees, after that the body turns with it.
    const lim = 1.3;
    if (p.headYaw > lim) { p.yaw += p.headYaw - lim; p.headYaw = lim; } else if (p.headYaw < -lim) { p.yaw += p.headYaw + lim; p.headYaw = -lim; }
    p.yaw = wrapAngle(p.yaw);

    const speed = swim ? (inp.run ? 2.6 : 1.5) : wade ? (inp.run ? 2.6 : 1.4) : inp.run ? 6.2 : 2.3;
    const f = inp.fwd * (inp.fwd < 0 ? 0.65 : 1);
    if (MC.fight && MC.fight.busy()) { /* can't walk mid-punch */ }
    else {
      const dx = Math.sin(p.yaw) * f * speed * dt, dz = Math.cos(p.yaw) * f * speed * dt;
      if (dx || dz) MC.tryMove(p, dx, dz, PR, p.onGround || swim ? STEP : STEP + 0.3, { extra: (x, z) => MC.dynamicMoveHit(p, p.x, p.z, x, z, PR) });
    }
    p.move = damp(p.move, Math.min(1, Math.abs(f)), 10, dt);
    p.run = inp.run && Math.abs(f) > 0.1;
    p.phase += dt * (swim ? 3 : (p.run ? 10.5 : 6.2)) * Math.max(0.15, p.move);

    // Vertical: ground, water, jumping.
    const g = W.ground(p.x, p.z), w = W.water(p.x, p.z), depth = w === null ? 0 : w - g;
    if (depth > 1.15) {
      if (!swim) { p.mode = "swim"; sfx("splash"); p.vy = 0; if (MC.track) MC.track(p.z > W.SHORE ? "sea" : "pond"); toast("Swimming. W to swim, Shift to swim faster.", 2000); }
      p.y = damp(p.y, w - 1.25 + Math.sin(t * 2.2) * 0.04, 6, dt); p.onGround = false; p.vy = 0;
      if (p.move > 0.3 && Math.floor(p.phase / Math.PI) !== Math.floor((p.phase - dt * 3) / Math.PI)) sfx("stroke");
      inp.jump = false;
    } else {
      if (swim) { p.mode = "walk"; p.y = Math.max(p.y, g); p.onGround = true; }
      if (p.onGround) {
        if (g < p.y - 0.35) { p.onGround = false; p.vy = 0; }
        else p.y = g;
        if (inp.jump && !wade) { p.vy = 5.4; p.onGround = false; sfx("jump"); }
      }
      if (!p.onGround) {
        p.vy -= 15 * dt; p.y += p.vy * dt;
        if (p.y <= g) { p.y = g; if (p.vy < -4) { sfx("land"); landT = 0.2; } p.vy = 0; p.onGround = true; }
      }
    }
    inp.jump = false;
    MC.unstick(p, PR);
  }

  function placePlayerModel(dt) {
    const p = player, m = p.model;
    if (p.vehicle) return;
    if (p.mode === "fly") { m.visible = false; return; }
    m.visible = true;
    m.position.set(p.x, p.y, p.z); m.rotation.set(0, p.yaw, 0);
    if (p.fling) { m.rotation.y = p.fling.yaw; P.pose(m, { mode: MC.knock.mode(p.fling), phase: p.phase }); MC.knock.body(m, p.fling); return; }
    const fighting = MC.fight && MC.fight.pose && MC.fight.pose();
    const st = { phase: p.phase, move: p.move, run: p.run, headYaw: clamp(p.headYaw, -1.2, 1.2), headPitch: p.headPitch, air: !p.onGround && p.mode === "walk" && p.vy !== 0 };
    if (p.mode === "sit") st.mode = "sit";
    else if (p.mode === "swim") st.mode = p.move > 0.15 ? "swim" : "tread";
    else if (fighting) Object.assign(st, fighting);
    P.pose(m, st);
    if (p.mode === "swim") { const w = W.water(p.x, p.z) ?? p.y + 1.25; m.position.y = st.mode === "tread" ? w - 1.56 : w - 0.66; }
    if (p.mode === "sit") { m.position.y = p.y; }
  }

  // ---------- Camera: behind and a little above the eyes, turning with the head ----------
  let camDist = 2.7, camInside = false;
  MC.camInside = () => camInside && !!(player.vehicle && player.vehicle.def.car);
  MC.setCamInside = on => { camInside = !!on; };
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmpV = new THREE.Vector3();
  let camInit = false, shake = 0;
  MC.shake = v => { shake = Math.max(shake, v); };
  function updateCamera(dt) {
    const p = player, v = p.vehicle;
    // Another system can drive the camera (the window seat on a flight, mc-fly.js).
    if (MC.camOverride && MC.camOverride(camera, dt)) { camPos.copy(camera.position); if (window.MetroCity && window.MetroCity.camHook) window.MetroCity.camHook(camera); $("underwater").classList.remove("show"); return; }
    let ex, ey, ez, yaw, dist, up;
    if (v) { ex = v.x; ez = v.z; ey = v.y + v.def.eye; yaw = v.yaw + p.headYaw; dist = v.def.cam * (camDist / 2.7); up = v.def.camUp; }
    else {
      ex = p.x; ez = p.z;
      ey = p.mode === "sit" ? p.y + 1.15 : p.mode === "swim" ? W.water(p.x, p.z) + 0.25 : p.y + 1.66;
      yaw = p.yaw + p.headYaw; dist = camDist; up = 0.42;
      // Knocked flying: pull back and up and keep your tumbling body in the middle of the picture.
      if (p.fling) { ey = p.y + 0.8; dist = Math.max(camDist, 4.6); up = 1.5; }
    }
    const pitch = p.fling && !v ? -0.25 : p.headPitch * (v ? 0.6 : 1);
    const dx = Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = Math.cos(yaw) * Math.cos(pitch);
    if (MC.camInside() && MC.carEye) {
      // Driver's eye view: sit in the seat and see the dashboard, wheel and mirrors.
      const e = MC.carEye(v), ip = clamp(p.headPitch, -0.5, 0.6), ix = Math.sin(yaw) * Math.cos(ip), iy = Math.sin(ip), iz = Math.cos(yaw) * Math.cos(ip);
      camera.position.set(e.x, e.y, e.z); camPos.copy(camera.position);
      camLook.set(e.x + ix * 30, e.y + iy * 30 - 1.2, e.z + iz * 30);
      camera.lookAt(camLook);
      if (window.MetroCity && window.MetroCity.camHook) window.MetroCity.camHook(camera);
      $("underwater").classList.remove("show");
      return;
    }
    // Keep the camera out of walls: shorten the boom if a building is in the way.
    const hd = dist * Math.cos(pitch);
    const free = W.rayClear(ex, ez, -Math.sin(yaw), -Math.cos(yaw), hd + 0.4, ey - dy * dist);
    const k = clamp((free - 0.4) / Math.max(hd, 0.01), 0.15, 1);
    let cx = ex - dx * dist * k, cy = ey - dy * dist * k + up, cz = ez - dz * dist * k;
    const gy = W.ground(cx, cz) + 0.3; if (cy < gy) cy = gy;
    const wy = W.water(cx, cz); if (wy !== null && cy < wy + 0.25) cy = wy + 0.25;
    tmpV.set(cx, cy, cz);
    if (!camInit) { camPos.copy(tmpV); camInit = true; }
    else camPos.lerp(tmpV, 1 - Math.exp(-(v ? 10 : 18) * dt));
    camera.position.copy(camPos);
    if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 1.5); }
    if (p.fling && !v) camLook.set(p.x, p.y + 0.4, p.z);
    else camLook.set(ex + dx * 30, ey + dy * 30, ez + dz * 30);
    camera.lookAt(camLook);
    if (window.MetroCity && window.MetroCity.camHook) window.MetroCity.camHook(camera);   // test screenshots only
    // Underwater tint.
    const under = wy !== null && camera.position.y < wy;
    $("underwater").classList.toggle("show", under);
  }

  // ---------- Minimap ----------
  const mm = $("minimap"), mg = mm.getContext("2d");
  const BASE = document.createElement("canvas"); BASE.width = BASE.height = 512;
  const S = 512 / 520;   // pixels per metre (map covers -260..260)
  const toMap = (x, z) => [(x + 260) * S, (z + 260) * S];
  {
    const g = BASE.getContext("2d");
    g.fillStyle = "#5c8f3c"; g.fillRect(0, 0, 512, 512);
    g.fillStyle = "#3a8fb7"; const [, sy] = toMap(0, W.SHORE); g.fillRect(0, sy, 512, 512 - sy);
    g.fillStyle = "#e3cf9f"; const [, by] = toMap(0, W.BEACH); g.fillRect(0, by, 512, sy - by);
    g.fillStyle = "#6b6f74"; { const [x0, y0] = toMap(-235, -233); g.fillRect(x0, y0, 470 * S, 30 * S); }
    g.fillStyle = "#555a60";
    for (const z of W.ZR) { const [x0, y] = toMap(-216, z); g.fillRect(x0, y - 6 * S, 432 * S, 12 * S); }
    for (const x of W.XR) { const [xx, y0] = toMap(x, -156); g.fillRect(xx - 6 * S, y0, 12 * S, 327 * S); }
    const COL = { towers: "#8aa4c0", office: "#a7b4c2", apartments: "#c9b79c", shops: "#d9a066", mall: "#9775fa", hotel: "#94d82d", police: "#4263eb", showroom: "#ffd43b", warehouse: "#868e96", park: "#69db7c", stunt: "#ff922b", gym: "#e8590c", beachfront: "#f1e2b8" };
    for (const b of W.blocks) { const [x, y] = toMap(b.x0, b.z0); g.fillStyle = COL[b.type] || "#adb5bd"; g.fillRect(x, y, b.w * S, b.d * S); }
    g.fillStyle = "#3a8fb7"; { const [x, y] = toMap(W.POND.x, W.POND.z); g.beginPath(); g.arc(x, y, W.POND.r * S, 0, 6.3); g.fill(); }
    g.strokeStyle = "#ff6b00"; g.lineWidth = 2; { const [, y] = toMap(0, W.SEA_LIMIT); g.setLineDash([4, 3]); g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); g.setLineDash([]); }
    g.strokeStyle = "#f8f9fa"; g.lineWidth = 3; { const [x0, y0] = toMap(-250, -250); const [x1, y1] = toMap(250, W.BEACH); g.beginPath(); g.moveTo(x0, y1); g.lineTo(x0, y0); g.lineTo(x1, y0); g.lineTo(x1, y1); g.stroke(); }
    // Airport wall with its one gate (green when an arm is up).
    if (W.AIRPORT_WALL_Z) {
      const G = W.GATE, [ax, ay] = toMap(-250, W.AIRPORT_WALL_Z), [g0] = toMap(G.x - G.half, 0), [g1] = toMap(G.x + G.half, 0), [bx] = toMap(250, 0);
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(g0, ay); g.moveTo(g1, ay); g.lineTo(bx, ay); g.stroke();
      g.strokeStyle = G.open[0] > 0.9 || G.open[1] > 0.9 ? "#40c057" : "#fa5252"; g.beginPath(); g.moveTo(g0, ay); g.lineTo(g1, ay); g.stroke();
    }
    g.font = "bold 13px Arial"; g.textAlign = "center"; g.fillStyle = "#fff"; g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = 3;
  }
  // Names of the buildings, written on the map as seen from the sky (drawn crisp each time the map updates):
  // an icon on top and the name below, wrapped to fit inside its block so neighbours never overlap.
  // Built on first use, after the life system has placed your home, the bank and the pet shop.
  let labels = null;
  function mapLabels() {
    if (labels) return labels;
    const life = window.MetroCity && window.MetroCity.life, PL = life ? life.PL : null;
    const near = (b, pt) => pt && pt.x > b.x0 - 1 && pt.x < b.x1 + 1 && pt.z > b.z0 - 14 && pt.z < b.z1 + 14;
    const NAME = { apartments: ["🏢", "Apartments"], office: ["🏬", "Offices"], towers: ["🏙️", "Sky Tower"], hotel: ["🏨", "Grand Hotel"], shops: ["🛍️", "Shops"], mall: ["🛒", "City Mall"],
      park: ["🦆", "Park & Pond"], police: ["🚓", "Police Station"], gym: ["🥊", "Fight Gym"], services: ["⛽", "Petrol & Paint"], showroom: ["🏍️", "Showroom"],
      warehouse: ["⚠️", "Gang Warehouse"], stunt: ["⛰️", "Stunt Park"], beachfront: ["☕", "Beach Café"] };
    labels = [];
    for (const b of W.blocks) {
      let [icon, name] = NAME[b.type] || ["", b.type], home = false;
      if (PL && b.type === "apartments" && near(b, PL.home)) { icon = "🏠"; name = "MY HOME"; home = true; }
      else if (PL && b.type === "office" && near(b, PL.bank)) { icon = "🏦"; name = "Sunny Bank"; }
      else if (PL && b.type === "shops" && near(b, PL.pets)) { icon = "🐶"; name = "Pet Shop"; }
      labels.push({ x: b.cx, z: b.type === "park" ? b.z0 + 9 : b.cz, w: b.w, icon, name, home });
    }
    labels.push({ x: -90, z: -217, w: 200, icon: "✈️", name: "Sunny Town Airport", wide: true }, { x: 0, z: (W.BEACH + W.SHORE) / 2, w: 200, icon: "🏖️", name: "Beach", wide: true }, { x: 0, z: W.SHORE + 30, w: 200, icon: "🌊", name: "Sea", wide: true });
    return labels;
  }
  function wrap(text, maxW) {
    const words = text.split(" "), lines = []; let cur = "";
    for (const wd of words) { const t = cur ? cur + " " + wd : wd; if (cur && mg.measureText(t).width > maxW) { lines.push(cur); cur = wd; } else cur = t; }
    if (cur) lines.push(cur); return lines;
  }
  function drawLabels(toScreen, w, h) {
    const k = mapBig ? w / 512 : (w / 150) * (512 / 520) / (512 / 520);   // screen pixels per base-map pixel
    const pxPerM = k * (512 / 520);
    mg.textAlign = "center"; mg.textBaseline = "middle";
    for (const L of mapLabels()) {
      const [x, y] = toScreen(L.x, L.z);
      if (x < -80 || x > w + 80 || y < -40 || y > h + 40) continue;
      const maxW = Math.max(30, L.w * pxPerM - 6);
      const fs = Math.max(8, Math.min(L.home ? 13 : 11, Math.round(maxW / 6.5)));
      mg.font = `bold ${fs}px system-ui, Arial`;
      const lines = L.wide ? [L.icon + " " + L.name] : wrap(L.name, maxW);
      const iconH = L.wide ? 0 : fs + 3, lh = fs + 2;
      let tw = 0; for (const ln of lines) tw = Math.max(tw, mg.measureText(ln).width);
      tw = Math.min(Math.max(tw, fs * 1.4) + 8, L.wide ? 999 : maxW + 6);
      const th = iconH + lines.length * lh + 4, top = y - th / 2;
      mg.fillStyle = L.home ? "rgba(47,158,68,.95)" : "rgba(20,24,30,.66)";
      mg.beginPath(); if (mg.roundRect) mg.roundRect(x - tw / 2, top, tw, th, 5); else mg.rect(x - tw / 2, top, tw, th); mg.fill();
      if (L.home) { mg.strokeStyle = "#fff"; mg.lineWidth = 1.5; mg.stroke(); }
      mg.fillStyle = "#fff";
      if (!L.wide) { mg.font = `${fs + 2}px system-ui, Arial`; mg.fillText(L.icon, x, top + 2 + iconH / 2); mg.font = `bold ${fs}px system-ui, Arial`; }
      lines.forEach((ln, i) => mg.fillText(ln, x, top + 2 + iconH + lh * (i + 0.5)));
    }
  }
  let mapBig = false, mapT = 0;
  function toggleMap() { mapBig = !mapBig; mm.classList.toggle("big", mapBig); }
  mm.addEventListener("click", toggleMap);
  MC.mapMarkers = [];   // systems push {x,z,color} each frame
  function drawMap() {
    const w = mm.width, h = mm.height;
    const p = player.vehicle || player;
    mg.save(); mg.clearRect(0, 0, w, h);
    if (mapBig) mg.drawImage(BASE, 0, 0, w, h);
    else { const [px, py] = toMap(p.x, p.z), span = 150; mg.drawImage(BASE, px - span / 2, py - span / 2, span, span, 0, 0, w, h); }
    const toScreen = (x, z) => { const [mx, my] = toMap(x, z); if (mapBig) return [mx * w / 512, my * h / 512]; const [px, py] = toMap(p.x, p.z); return [(mx - px) * w / 150 + w / 2, (my - py) * h / 150 + h / 2]; };
    drawLabels(toScreen, w, h);
    for (const mk of MC.mapMarkers) { const [x, y] = toScreen(mk.x, mk.z); mg.fillStyle = mk.color; mg.beginPath(); mg.arc(x, y, mk.r || 3, 0, 6.3); mg.fill(); }
    const [x, y] = toScreen(p.x, p.z), yaw = (player.vehicle ? player.vehicle.yaw : player.yaw);
    mg.translate(x, y); mg.rotate(-yaw + Math.PI);
    mg.fillStyle = "#fff"; mg.strokeStyle = "#e03131"; mg.lineWidth = 2;
    mg.beginPath(); mg.moveTo(0, -8); mg.lineTo(6, 6); mg.lineTo(0, 3); mg.lineTo(-6, 6); mg.closePath(); mg.fill(); mg.stroke();
    mg.restore();
  }

  // ---------- Menus ----------
  let started = false, paused = true, chunkT = 0;
  function syncMenu() {
    document.querySelectorAll("[data-gfx]").forEach(b => b.classList.toggle("active", b.dataset.gfx === MC.GFX));
    document.querySelectorAll("[data-fps]").forEach(b => { b.classList.toggle("active", b.dataset.fps === MC.fpsPick); b.disabled = MC.saver && b.dataset.fps !== "30"; });
    const pf = MC.perf, pl = $("perf-now");
    if (pl) pl.textContent = pf && pf.fps ? `Now: ${pf.fps} fps${MC.fpsPick === "auto" ? ` (Auto cap ${MC.fps})` : ""} · sharpness ${pf.pr}x${pf.gpuMs > 0 ? ` · graphics chip ${pf.gpuMs} ms a frame` : ""}${MC.saver ? " · 🔋 saver on" : ""}` : "";
    if (MC.redraw) MC.redraw();
    document.querySelectorAll("[data-saver]").forEach(b => b.classList.toggle("active", (b.dataset.saver === "1") === MC.saver));
    document.querySelectorAll("[data-time]").forEach(b => b.classList.toggle("active", b.dataset.time === DN.mode));
    document.querySelectorAll("[data-weather]").forEach(b => b.classList.toggle("active", b.dataset.weather === MC.weather));
    $("sens").value = MC.sens;
    $("play-btn").textContent = started ? "Resume" : "Play";
  }
  document.querySelectorAll("[data-gfx]").forEach(b => b.addEventListener("click", () => { if (b.dataset.gfx !== MC.GFX) MC.setGfx(b.dataset.gfx); }));
  document.querySelectorAll("[data-fps]").forEach(b => b.addEventListener("click", () => { MC.setFps(b.dataset.fps); syncMenu(); }));
  document.querySelectorAll("[data-saver]").forEach(b => b.addEventListener("click", () => { if ((b.dataset.saver === "1") !== MC.saver) MC.setSaver(b.dataset.saver === "1"); }));
  document.querySelectorAll("[data-time]").forEach(b => b.addEventListener("click", () => { MC.setTimeMode(b.dataset.time); syncMenu(); }));
  document.querySelectorAll("[data-weather]").forEach(b => b.addEventListener("click", () => { if (MC.setWeather) MC.setWeather(b.dataset.weather); syncMenu(); }));
  MC.syncMenu = syncMenu;
  $("sens").addEventListener("input", e => { MC.sens = Number(e.target.value); MC.ls.set("metro:sens", String(MC.sens)); });
  $("play-btn").addEventListener("click", resume);
  // Phones and short screens: start with the long Controls list folded so Play and Graphics are in view.
  if (matchMedia("(max-width: 700px), (max-height: 520px)").matches) document.querySelectorAll("#menu details.mc-sec").forEach(d => d.open = false);
  $("pause-btn").addEventListener("click", pause);
  function resume() { started = true; paused = false; $("menu").hidden = true; audio(); if (actx && actx.state === "suspended") actx.resume(); last = performance.now(); }
  function pause() { paused = true; $("menu").hidden = false; syncMenu(); MC.redraw && MC.redraw(); if (document.pointerLockElement) document.exitPointerLock(); }
  MC.pause = () => { if ($("menu").hidden) pause(); };
  syncMenu();
  $("menu-msg").textContent = "";
  if (MC.saverAuto && $("saver-auto")) $("saver-auto").hidden = false;

  // ---------- Resize ----------
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); MC.FX.resize(w, h);
    const s = mapBig ? Math.min(w, h) * 0.8 : (MC.touch ? 120 : 170);
    mm.width = mm.height = Math.round(s);
  }
  addEventListener("resize", resize); resize();
  new MutationObserver(resize).observe(mm, { attributes: true, attributeFilter: ["class"] });

  // ---------- Main loop ----------
  let last = performance.now(), frameNo = 0, avgMs = 16, prNow = Q.pr;
  const clock = { t: 0 };
  MC.clock = clock;
  function update(dt) {
    clock.t += dt;
    const t = clock.t;
    readInput();
    // E: use the nearest thing (bench, vehicle, person...).
    let best = null, bd = Infinity;
    if (!player.vehicle && player.mode === "walk") { const b = nearestBench(); if (b) { best = { label: "E: Sit on the bench", use: () => sitDown(b) }; bd = Math.hypot(b.x - player.x, b.z - player.z); } }
    for (const it of MC.interactables) { const d = it.dist(player); if (d < bd) { bd = d; best = it; } }
    setPrompt(best && player.mode !== "sit" && player.mode !== "fly" ? best.label : "");
    if (player.fling) input.act = false;
    if (player.mode === "fly") { MC.flyAct = MC.flyAct || input.act; input.act = false; best = null; }
    if (input.act && !player.vehicle) { input.act = false; if (best && player.mode !== "sit") best.use(); }
    updatePlayer(dt, t);
    for (const s of MC.systems) s.update && s.update(dt, t);
    input.punch = input.kick = false;
    placePlayerModel(dt);
    updateDucks(dt, t);
    updateCamera(dt);
    // Water ripples drift, foam breathes, beacons blink.
    seaMat.normalMap.offset.set(t * 0.004, t * 0.009); pondTex.offset.set(t * 0.01, -t * 0.006);
    if (mirrors.length) updateMirrors(t);
    foamMat.opacity = 0.25 + Math.sin(t * 0.9) * 0.18; foam.position.z = W.SHORE + 0.2 + Math.sin(t * 0.9) * 0.5;
    const on = (t % 1.6) < 0.25; for (const b of beacons) b.visible = on;
    if (W.updateLights) W.updateLights(t);
    if (W.props) W.props.update(t);
    if ((chunkT -= dt) <= 0) { chunkT = 0.25; MC.updateChunks(camera.position.x, camera.position.z); }
    updateTime(dt);
    MC.FX.time.value = t;
    MC.FX.updateLights(dt, camera, player);
    MC.FX.tickEnv(dt, renderer, scene);
    if (W.fountainSpray) { W.fountainSpray.scale.set(1 + Math.sin(t * 6) * 0.05, 1 + Math.sin(t * 4) * 0.08, 1 + Math.cos(t * 6) * 0.05); }
    if (W.clouds) W.clouds.position.x = Math.sin(t * 0.004) * 350;
    // Sun and shadow box follow the player (snapped to whole texels so shadows don't shimmer).
    const fx = player.vehicle ? player.vehicle.x : player.x, fz = player.vehicle ? player.vehicle.z : player.z;
    const snap = Q.shadows ? (2 * sun.shadow.camera.right) / Q.shadows : 1;
    const sx = Math.round(fx / snap) * snap, sz = Math.round(fz / snap) * snap;
    sun.target.position.set(sx, 0, sz); sun.position.set(sx + SUN_DIR.x * 150, SUN_DIR.y * 150, sz + SUN_DIR.z * 150);
    sky.position.copy(camera.position);
    if (waveGain) { const d = Math.abs(fz - W.SHORE); waveGain.gain.value = clamp(1 - d / 70, 0, 1) * 0.12; }
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $("toast").classList.remove("show"); }
    if ((mapT -= dt) <= 0) { mapT = 0.1; drawMap(); MC.mapMarkers.length = 0; }
    $("hp-fill").style.width = `${clamp(player.hp / player.maxHp, 0, 1) * 100}%`;
  }
  // ---------- Frame cap, idle cool-down and automatic smoothness ----------
  // Idle cool-down: no keys, mouse or touch for 10 s (or the game window isn't focused) -> draw at 20 fps
  // (Battery saver: 15, or 10 when the window isn't focused).
  let lastInput = performance.now();
  for (const ev of ["keydown", "pointerdown", "pointermove", "wheel", "touchstart"]) addEventListener(ev, () => { lastInput = performance.now(); }, { passive: true });
  MC.idle = () => !player.vehicle?.speed && (performance.now() - lastInput > 10000 || !document.hasFocus());
  const idleCap = () => MC.saver ? (document.hasFocus() ? 15 : 10) : 20;
  // GPU timer (where the browser offers one): tells how long the graphics chip really works on each frame,
  // so Auto can raise the frame rate or sharpness again when there is room, not only lower them.
  const gl = renderer.getContext();
  let tq = null; try { tq = gl.getExtension("EXT_disjoint_timer_query_webgl2"); } catch { tq = null; }
  const queries = []; let gpuMs = -1, gpuSeen = 0;
  function gpuBegin() { if (!tq || queries.length > 3) return null; const q = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, q); return q; }
  function gpuEnd(q) { if (!q) return; gl.endQuery(tq.TIME_ELAPSED_EXT); queries.push(q); }
  function gpuPoll() {
    while (queries.length) {
      const q = queries[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      queries.shift();
      if (!gl.getParameter(tq.GPU_DISJOINT_EXT)) {
        const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
        if (ms > 0.05) { gpuMs = gpuMs < 0 ? ms : gpuMs * 0.9 + ms * 0.1; gpuSeen++; }
      }
      gl.deleteQuery(q);
    }
  }
  const AUTO_STEPS = [30, 45, 60];
  let cpuMs = 2, hotT = 0, coolT = 0, probeT = 0, prTop = Q.pr, fpsCount = 0, fpsT = 0;
  MC.perf = { fps: 0, gpuMs: -1, cpuMs: 0, pr: Q.pr };
  // Called after every drawn frame. dt = real seconds since the last drawn frame, cap = the fps cap in use.
  function govern(dt, cap) {
    const budget = 1000 / cap;
    const gpuOk = gpuSeen > 20;
    const work = gpuOk ? Math.max(gpuMs, cpuMs) : avgMs;                 // ms of real work per frame (or the frame gap)
    const heavy = gpuOk ? work > budget * 0.9 : avgMs > budget * 1.35;  // can't keep this cap
    const light = gpuOk && work < budget * 0.55;                         // lots of room left
    hotT = heavy ? hotT + dt : 0; coolT = light ? coolT + dt : 0;
    const auto = MC.fpsPick === "auto";
    const i = AUTO_STEPS.indexOf(MC.fps);
    if (hotT > 2.5) {
      hotT = 0; avgMs = budget;
      if (auto && i > 0) { MC.fps = AUTO_STEPS[i - 1]; if (performance.now() - probedAt < 6000) probeWait = Math.min(probeWait * 2, 240); }                       // Auto: lower the frame rate first
      // Then Ultra switches off its heaviest effects, then (like every level) the sharpness drops a little.
      else if (!MC.FX.stepDown() && prNow > (MC.saver ? 0.6 : 0.75)) { prNow = Math.max(MC.saver ? 0.6 : 0.75, prNow - 0.1); prTop = Math.min(prTop, prNow + 0.1); setPr(prNow); }
    }
    if (coolT > 6) {
      coolT = 0;
      // Room to spare: give the sharpness back first, then a higher frame rate (each only if it fits).
      if (prNow < prTop - 0.01) setPr(Math.min(prTop, prNow + 0.1));
      else if (auto && i >= 0 && i < AUTO_STEPS.length - 1 && work < (1000 / AUTO_STEPS[i + 1]) * 0.7) MC.fps = AUTO_STEPS[i + 1];
    }
    // Without a GPU timer, Auto tries the next frame rate up now and then; if it is too slow it comes back down.
    if (auto && !gpuOk && i >= 0 && i < AUTO_STEPS.length - 1 && !heavy && (probeT += dt) > probeWait) { probeT = 0; probedAt = performance.now(); MC.fps = AUTO_STEPS[i + 1]; avgMs = 1000 / MC.fps; }
    fpsCount++; fpsT += dt;
    if (fpsT >= 1) { Object.assign(MC.perf, { fps: Math.round(fpsCount / fpsT), gpuMs: gpuOk ? +gpuMs.toFixed(1) : -1, cpuMs: +cpuMs.toFixed(1), pr: +prNow.toFixed(2) }); fpsCount = 0; fpsT = 0; }
  }
  function setPr(v) { prNow = v; renderer.setPixelRatio(v); resize(); }
  MC.setPr = setPr;
  // Frame pacing: a small time account, so 45 fps on a 60 Hz screen really draws 3 frames out of every 4
  // (a plain "skip if too early" check could only give 30 or 60), and 120/144 Hz screens still keep the cap.
  let acc = 0, prevRaf = performance.now(), menuDirty = true, probeWait = 25, probedAt = -1e9;
  MC.redraw = () => { menuDirty = true; };
  function frame(now) {
    requestAnimationFrame(frame);
    if (tq) gpuPoll();
    const gap = Math.min(now - prevRaf, 250); prevRaf = now;
    if (paused) {
      // Menu open: the game is frozen, so draw only when something on screen changed (a setting), not every frame.
      if (menuDirty) { menuDirty = false; render(); }
      last = now; acc = 0; return;
    }
    const cap = MC.idle() ? Math.min(idleCap(), MC.fps) : MC.fps, interval = 1000 / cap;
    acc += gap;
    if (acc < interval - 2) return;
    acc = Math.min(acc - interval, interval);
    const realDt = Math.min((now - last) / 1000, 0.25); last = now;
    const dt = Math.min(realDt, 0.05);   // the game world never jumps more than 1/20 s in one step
    const t0 = performance.now();
    update(dt);
    render();
    cpuMs = cpuMs * 0.9 + (performance.now() - t0) * 0.1;
    avgMs = avgMs * 0.95 + realDt * 1000 * 0.05;
    if (!MC.idle()) govern(realDt, cap); else { hotT = coolT = 0; avgMs = interval; }
  }
  function render() {
    frameNo++;
    // Shadows are redrawn every few frames, but every frame while a moving vehicle is in view (else its shadow lags and jumps).
    if (Q.shadows) renderer.shadowMap.needsUpdate = frameNo < 3 || frameNo % Q.shadowEvery === 0 || !!(MC.movingCaster && MC.movingCaster(camera));
    const q = gpuBegin();
    MC.FX.render(renderer, scene, camera, 1 / 60);
    gpuEnd(q);
  }
  // Tab hidden or the window minimised: pause the game (the browser stops drawing it anyway) and silence it.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { if (started && !paused) pause(); if (actx && actx.state === "running") actx.suspend(); }
  });
  // On a laptop running on battery with heavy graphics, suggest Battery saver once.
  if (!MC.saver && (MC.GFX === "ultra" || MC.GFX === "high") && navigator.getBattery) {
    navigator.getBattery().then(b => {
      const tip = () => { if (!b.charging && !MC.ls.get("metro:saverTip", "")) { MC.ls.set("metro:saverTip", "1"); setTimeout(() => MC.toast && MC.toast("🔋 On battery? Battery saver in the menu (Esc) keeps your laptop cooler."), 4000); } };
      tip(); b.addEventListener("chargingchange", tip);
    }).catch(() => {});
  }
  MC.FX.initLights(scene);
  MC.FX.initPost(renderer, scene, camera);
  requestAnimationFrame(frame);

  // Test hooks (used by the automated border tests).
  window.MetroCity = { MC, W, player, step: (n, dt = 1 / 30) => { for (let i = 0; i < n; i++) update(dt); }, render, renderer, scene, camera, start: resume, keys, input };
})();
