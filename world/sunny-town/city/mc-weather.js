// Sunny Town city edition: weather (Settings > Weather: Sunny, Cloudy, Rainy).
// Kept light for laptops: rain is ONE draw call (line drops moved on the GPU, no per-frame CPU work),
// the extra overcast cloud layer is ONE instanced mesh, and the wet roads just change material values.
(function () {
  const MC = window.MC; if (!MC || !MC.sky) return;   // the game did not start (age gate or no WebGL)
  const THREE = MC.THREE, W = MC.W, { sun, hemi, skyMat, HORIZON, stars, scene, camera } = MC.sky;
  const KEY = "metro:weather", KINDS = ["sunny", "cloudy", "rainy"];
  let kind = localStorage.getItem(KEY); if (!KINDS.includes(kind)) kind = "sunny";
  // wx eases towards the target, so switching weather fades instead of jumping. cloud: 0..1, rain: 0..1.
  const wx = { cloud: 0, rain: 0 }, target = () => ({ cloud: kind === "sunny" ? 0 : 1, rain: kind === "rainy" ? 1 : 0 });
  Object.assign(wx, target());
  MC.wx = wx;   // read by the sky and fog (mc-fx.js)

  // ---------- Overcast layer: big grey puffs, hidden on sunny days ----------
  const puffs = [];
  for (let c = 0; c < 46; c++) {
    const cx = MC.rr(-900, 900), cz = MC.rr(-900, 650), cy = MC.rr(130, 190), s = MC.rr(40, 75);
    for (let k = 0; k < 4; k++) puffs.push([cx + MC.rr(-1.3, 1.3) * s, cy + MC.rr(-0.1, 0.2) * s, cz + MC.rr(-0.9, 0.9) * s, s * MC.rr(0.7, 1.1)]);
  }
  const ocMat = new THREE.MeshLambertMaterial({ color: 0x9aa3ad, emissive: 0x6f7780, emissiveIntensity: 0.5, fog: false, transparent: true, opacity: 0 });
  const overcast = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), ocMat, puffs.length);
  puffs.forEach(([x, y, z, s], i) => overcast.setMatrixAt(i, MC.mtx(x, y, z, MC.rr(0, 6), s * 1.6, s * 0.45, s)));
  overcast.frustumCulled = false; overcast.visible = false; overcast.renderOrder = -1;
  scene.add(overcast);

  // ---------- Rain: line drops in a box that follows the camera ----------
  const DROPS = Math.round(({ low: 1200, medium: 2400, high: 3600, ultra: 6000 }[MC.GFX] || 1800) * (MC.saver ? 0.5 : 1)), BOX = 40, H = 26;
  const off = new Float32Array(DROPS * 2 * 3), end = new Float32Array(DROPS * 2);
  for (let i = 0; i < DROPS; i++) {
    const x = Math.random() * BOX, y = Math.random() * H, z = Math.random() * BOX;
    off.set([x, y, z, x, y, z], i * 6); end[i * 2 + 1] = 1;
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute("position", new THREE.BufferAttribute(off, 3));
  rg.setAttribute("end", new THREE.BufferAttribute(end, 1));
  const rainMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uA: { value: 0 }, uC: { value: new THREE.Color(0xbfcad6) } },
    vertexShader: `
      attribute float end; uniform float uT; uniform vec3 uCam; varying float vE;
      void main() {
        vec3 o = position; float B = ${BOX.toFixed(1)}, H = ${H.toFixed(1)};
        vec3 p;
        p.x = uCam.x - B * 0.5 + mod(o.x - uCam.x + uT * 1.6, B);
        p.z = uCam.z - B * 0.5 + mod(o.z - uCam.z + uT * 0.6, B);
        p.y = uCam.y - H * 0.45 + mod(o.y - uCam.y - uT * 17.0, H);
        p += end * vec3(0.12, -1.0, 0.04);   // each drop is a short slanted streak
        vE = end;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform float uA; uniform vec3 uC; varying float vE;
      void main() { gl_FragColor = vec4(uC, uA * (0.25 + 0.75 * vE)); }`,
    transparent: true, depthWrite: false,
  });
  const rain = new THREE.LineSegments(rg, rainMat);
  rain.frustumCulled = false; rain.visible = false; rain.renderOrder = 5;
  scene.add(rain);

  // ---------- Umbrellas: ONE instanced mesh for everyone (full people and the far crowd) ----------
  const umbG = (() => {
    const parts = [
      [new THREE.ConeGeometry(0.62, 0.26, 10, 1, true).translate(0, 0.98, 0), 1],          // canopy
      [new THREE.CylinderGeometry(0.035, 0.035, 0.05, 6).translate(0, 1.13, 0), 0.25],     // tip
      [new THREE.CylinderGeometry(0.012, 0.012, 1.0, 5).translate(0, 0.42, 0), 0.22],      // shaft
      [new THREE.TorusGeometry(0.05, 0.014, 4, 8, Math.PI).rotateZ(Math.PI).translate(0.05, -0.08, 0), 0.18], // J handle
    ];
    // 10 ribs along the canopy edge so it reads as an umbrella, not a cone.
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; parts.push([new THREE.CylinderGeometry(0.008, 0.008, 0.66, 3).rotateZ(Math.PI / 2 - 0.4).rotateY(-a).translate(Math.cos(a) * 0.3, 0.97, Math.sin(a) * 0.3), 0.3]); }
    const gs = parts.map(([g, c]) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute("uv"); n.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 3).fill(c), 3)); return n; });
    let total = 0; gs.forEach(g => total += g.attributes.position.count);
    const out = new THREE.BufferGeometry(), A = ["position", "normal", "color"].map(() => new Float32Array(total * 3)); let o = 0;
    for (const g of gs) { ["position", "normal", "color"].forEach((k, j) => A[j].set(g.attributes[k].array, o * 3)); o += g.attributes.position.count; }
    ["position", "normal", "color"].forEach((k, j) => out.setAttribute(k, new THREE.BufferAttribute(A[j], 3)));
    return out;
  })();
  const UMB_MAX = 600, UMB_COLS = [0xe03131, 0x1c7ed6, 0xf59f00, 0x2f9e44, 0x7048e8, 0x212529, 0xe64980, 0x0ca678, 0xf8f9fa, 0xfd7e14].map(c => new THREE.Color(c));
  const umbM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide });
  const umbrellas = new THREE.InstancedMesh(umbG, umbM, UMB_MAX);
  umbrellas.count = 0; umbrellas.frustumCulled = false; umbrellas.castShadow = false; umbrellas.visible = false;
  for (let i = 0; i < UMB_MAX; i++) umbrellas.setColorAt(i, UMB_COLS[i % UMB_COLS.length]);
  scene.add(umbrellas);
  const P = MC.People, um = new THREE.Matrix4(), hand = new THREE.Vector3(), uq = new THREE.Quaternion(), us = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpP = new THREE.Vector3();
  const crowdOff = new THREE.Matrix4().makeTranslation(-0.27, 1.12, 0.12), yAxis = new THREE.Vector3(0, 1, 0);
  const shown = o => { for (; o; o = o.parent) { if (!o.visible) return false; if (o === scene) return true; } return false; };
  // Runs at the start of every render, after the world matrices are up to date, so umbrellas never lag behind hands.
  const prevBR = scene.onBeforeRender;
  scene.onBeforeRender = function (...args) {
    if (prevBR) prevBR.apply(this, args);
    let n = 0;
    if (P && P.rain) {
      for (const g of P.all) {
        const u = g.userData; if (u.umbF !== P.frame || n >= UMB_MAX || !shown(g)) continue;
        u.elbowL.updateWorldMatrix(false, false);
        hand.set(0, -0.27, 0).applyMatrix4(u.elbowL.matrixWorld);
        // Tilt the shaft from the hand towards a point above the head, so the canopy covers the head.
        u.head.updateWorldMatrix(false, false);
        tmpP.setFromMatrixPosition(u.head.matrixWorld); tmpP.y += 0.6 * (u.scale || 1);
        tmpP.sub(hand).normalize();
        um.compose(hand, uq.setFromUnitVectors(yAxis, tmpP), us.setScalar(u.scale || 1));
        umbrellas.setMatrixAt(n, um); umbrellas.setColorAt(n, UMB_COLS[u.umbC % UMB_COLS.length]); n++;
      }
      const cr = MC.crowd;
      if (cr && cr.body.visible) for (let i = 0; i < cr.body.count && n < UMB_MAX; i++) {
        cr.body.getMatrixAt(i, um); um.multiply(crowdOff); umbrellas.setMatrixAt(n, um); umbrellas.setColorAt(n, UMB_COLS[(i * 7) % UMB_COLS.length]); n++;
      }
      P.frame++;
    }
    umbrellas.count = n; umbrellas.visible = n > 0;
    if (n) { umbrellas.instanceMatrix.needsUpdate = true; umbrellas.instanceColor.needsUpdate = true; }
  };

  // ---------- Lightning bolt: a jagged glowing ribbon, rebuilt for each strike ----------
  const boltMat = new THREE.MeshBasicMaterial({ color: 0xeef3ff, fog: false, toneMapped: false, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false });
  const bolt = new THREE.Mesh(new THREE.BufferGeometry(), boltMat);
  bolt.frustumCulled = false; bolt.visible = false; bolt.renderOrder = 4; scene.add(bolt);
  function buildBolt() {
    // Strike somewhere 250-450 m away, in front of the camera half the time, outside the town.
    const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize();
    const a = Math.atan2(f.z, f.x) + (Math.random() - 0.5) * 1.6, d = 250 + Math.random() * 200;
    const base = new THREE.Vector3(camera.position.x + Math.cos(a) * d, 0, camera.position.z + Math.sin(a) * d);
    const pos = [], side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    const branch = (p, dir, len, w, depth) => {
      let cur = p.clone();
      const steps = Math.max(3, Math.round(len / 14));
      for (let i = 0; i < steps; i++) {
        const nx = cur.clone().addScaledVector(dir, len / steps); nx.addScaledVector(side, (Math.random() - 0.5) * 14); nx.y = Math.max(0, nx.y);
        const ww = w * (1 - i / steps * 0.6);
        const a1 = cur.clone().addScaledVector(side, -ww), a2 = cur.clone().addScaledVector(side, ww), b1 = nx.clone().addScaledVector(side, -ww * 0.85), b2 = nx.clone().addScaledVector(side, ww * 0.85);
        pos.push(...a1.toArray(), ...a2.toArray(), ...b2.toArray(), ...a1.toArray(), ...b2.toArray(), ...b1.toArray());
        if (depth < 2 && Math.random() < 0.3) branch(nx, new THREE.Vector3((Math.random() - 0.5) * 0.9, -1, 0).normalize(), len * 0.35, ww * 0.55, depth + 1);
        cur = nx; if (cur.y <= 0) break;
      }
    };
    branch(base.clone().setY(210), new THREE.Vector3(0, -1, 0), 210, 1.6, 0);
    bolt.geometry.dispose(); bolt.geometry = new THREE.BufferGeometry(); bolt.geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    return d;
  }

  // ---------- Wet roads ----------
  const wet = (W.wetMats || []).map(m => ({ m, r: m.roughness, c: m.color.clone() }));

  // ---------- Look of the sky and light (called from the day/night code) ----------
  const grey = new THREE.Color(0x8a939c), greyN = new THREE.Color(0x10141b), tc = new THREE.Color();
  const draw = MC.Q.draw;
  MC.weatherTint = function (day) {
    const c = wx.cloud, r = wx.rain;
    sun.intensity *= 1 - c * (0.55 + r * 0.2);
    hemi.intensity *= 1 - r * 0.15;
    tc.copy(greyN).lerp(grey, day);
    skyMat.uniforms.top.value.lerp(tc, c * 0.8);
    HORIZON.lerp(tc.multiplyScalar(1.12), c * 0.65);
    scene.fog.color.copy(HORIZON);
    scene.fog.near = draw * (MC.FX.fogNear - r * 0.25); scene.fog.far = draw * MC.FX.fogFar * (1 - r * 0.45);
    skyMat.uniforms.glow.value *= 1 - c * 0.85;
    scene.environmentIntensity *= 1 - c * 0.35;
    stars.material.opacity *= 1 - c; stars.visible = stars.material.opacity > 0.01;
    if (W.clouds) W.clouds.material.color.lerp(tc.copy(greyN).lerp(grey, day), c * 0.7);
    ocMat.opacity = c * 0.92; ocMat.color.copy(greyN).lerp(grey, day); ocMat.emissive.setHex(0x1a1f26).lerp(tc.setHex(0x6f7780), day);
    overcast.visible = c > 0.01 && !(MC.Q.clouds > 0);   // Medium and up draw clouds in the sky shader instead
    rainMat.uniforms.uA.value = r * (0.6 - (1 - day) * 0.12);
    rainMat.uniforms.uC.value.setHex(0x7c8a9c).lerp(tc.setHex(0xe8eef5), day);
    rain.visible = r > 0.01;
    if (flashOn) { ocMat.emissive.setHex(0x8a98b0); hemi.intensity += 1.1; skyMat.uniforms.top.value.offsetHSL(0, 0, 0.22); HORIZON.offsetHSL(0, 0, 0.15); }
    for (const w of wet) { w.m.roughness = w.r * (1 - r * 0.55); w.m.color.copy(w.c).multiplyScalar(1 - r * 0.28); }
  };
  MC.weatherIcon = night => kind === "rainy" ? "🌧️" : kind === "cloudy" ? (night ? "☁️" : "⛅") : night ? "🌙" : "☀️";

  // ---------- Rain sound: soft filtered noise, plus distant thunder now and then ----------
  let rainGain = null, thunderT = 20 + Math.random() * 25;
  function rainSound() {
    if (rainGain || !MC.noiseBuf) return rainGain;
    const a = MC.audio && MC.audio(); if (!a) return null;
    const src = a.ctx.createBufferSource(); src.buffer = MC.noiseBuf; src.loop = true;
    const bp = a.ctx.createBiquadFilter(); bp.type = "highpass"; bp.frequency.value = 1400;
    const lp = a.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 6000;
    rainGain = a.ctx.createGain(); rainGain.gain.value = 0;
    src.connect(bp); bp.connect(lp); lp.connect(rainGain); rainGain.connect(a.out); src.start();
    return rainGain;
  }
  // Thunder: a sharp crack, then a long rolling rumble made of a few low bursts.
  function thunder(near) {
    const a = MC.audio && MC.audio(); if (!a || !MC.noiseBuf) return;
    const t0 = a.ctx.currentTime;
    const burst = (at, freq, vol, dur) => {
      const s = a.ctx.createBufferSource(); s.buffer = MC.noiseBuf;
      const f = a.ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = freq;
      const g = a.ctx.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.08 + dur * 0.1); g.gain.exponentialRampToValueAtTime(0.001, at + dur);
      s.connect(f); f.connect(g); g.connect(a.out); s.start(at, Math.random()); s.stop(at + dur + 0.05);
    };
    if (near) burst(t0, 2400, 0.35, 0.5);
    burst(t0 + 0.05, 220, 0.55 * near + 0.3, 2.2);
    for (let i = 0; i < 4; i++) burst(t0 + 0.6 + i * (0.5 + Math.random() * 0.6), 90 + Math.random() * 90, 0.35 - i * 0.06, 1.6 + Math.random());
  }
  let flash = 0, flashOn = false;

  // One lightning strike: bolt + flashes now, thunder a moment later (sound travels slower than light).
  MC.strike = function () {
    thunderT = 12 + Math.random() * 20; flash = 0.5;
    const d = buildBolt(); bolt.visible = true;
    setTimeout(() => thunder(d < 330 ? 1 : 0.4), 400 + d * 3);
  };
  MC.setWeather = function (k) {
    if (!KINDS.includes(k)) return;
    kind = k; localStorage.setItem(KEY, k); MC.applyTime();
  };
  Object.defineProperty(MC, "weather", { get: () => kind, configurable: true });

  MC.systems.push({
    update(dt, t) {
      const tg = target(), k = Math.min(1, dt * 0.6);
      const moving = Math.abs(wx.cloud - tg.cloud) > 0.002 || Math.abs(wx.rain - tg.rain) > 0.002;
      wx.cloud += (tg.cloud - wx.cloud) * k; wx.rain += (tg.rain - wx.rain) * k;
      if (moving) MC.applyTime();
      if (rain.visible) { rainMat.uniforms.uT.value = t; rainMat.uniforms.uCam.value.copy(camera.position); }
      const g = wx.rain > 0.01 ? rainSound() : rainGain;
      if (g) g.gain.value = wx.rain * 0.09 * (MC.player && MC.player.indoors ? 0.4 : 1);
      // Lightning: a quick brighter flash of the sky, then thunder a moment later.
      if (wx.rain > 0.9 && (thunderT -= dt) <= 0) MC.strike();
      if (flash > 0) {
        flash -= dt; const on = flash > 0 && (flash > 0.42 || (flash > 0.2 && flash < 0.3) || (flash > 0.06 && flash < 0.11));
        if (on !== flashOn) { flashOn = on; bolt.visible = on || flash > 0.06; MC.applyTime(); }
        boltMat.opacity = on ? 1 : 0.45;
        if (flash <= 0) { bolt.visible = false; flashOn = false; MC.applyTime(); }
      }
      P.rain = wx.rain > 0.4 ? 1 : 0;
    },
  });

  MC.applyTime();
  if (MC.syncMenu) MC.syncMenu();
  if (window.MetroCity) window.MetroCity.weather = () => ({ kind, cloud: wx.cloud, rain: wx.rain, drops: DROPS, rainVisible: rain.visible, umbrellas: umbrellas.count, bolt: bolt.visible });
})();
