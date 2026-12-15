// Sunny Town city: plants and land for Medium, High and Ultra (Low keeps the simple shapes).
//   * Trees made of real leaf clusters (cut-out leaf cards around branches), three kinds, swaying in the wind.
//   * Palms with ringed, curved trunks and drooping feathered fronds.
//   * Grass tufts and bushes made of blades and leaves instead of cones and balls.
//   * Hills outside the wall with bumpy grass slopes and whole forests on them, and far mountains with rock,
//     snow caps and blue haze.
// Everything is instanced (one draw call per kind of thing), so hundreds of trees cost a handful of calls.
(function () {
  const MC = window.MC, THREE = MC.THREE, Q = MC.Q, W = MC.W;
  // Own seeded random numbers, so adding detail never shifts the shared MC.rand sequence (the world layout stays the same on every tier).
  let lseed = 7741; const lrand = () => { lseed = (lseed * 1664525 + 1013904223) >>> 0; return lseed / 4294967296; };
  const rr = (a, b) => a + lrand() * (b - a), pick = arr => arr[Math.floor(lrand() * arr.length)];
  if (!(Q.detail >= 1)) return;
  const F = W.flora = {};
  const FULL = Q.detail >= 2;   // High and Ultra get denser crowns

  // ---------- Textures ----------
  function leafTex() {
    const S = 256, [c, g] = MC.canvas(S, S);
    // Twigs first, then about 90 leaves of slightly different greens, each with a lighter middle vein.
    g.strokeStyle = "#4a3826"; g.lineWidth = 2.5;
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100); g.stroke(); }
    const cols = ["#3e7a2e", "#4b8a35", "#5a9a3e", "#356a28", "#62a045", "#2f5f24", "#6fae4b"];
    for (let i = 0; i < 95; i++) {
      const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 105, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
      const L = 14 + Math.random() * 10, ang = a + (Math.random() - 0.5) * 1.2;
      g.save(); g.translate(x, y); g.rotate(ang);
      g.fillStyle = cols[(Math.random() * cols.length) | 0];
      g.beginPath(); g.moveTo(-L / 2, 0); g.quadraticCurveTo(0, -L * 0.36, L / 2, 0); g.quadraticCurveTo(0, L * 0.36, -L / 2, 0); g.fill();
      g.strokeStyle = "rgba(190,220,150,.35)"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(L / 2, 0); g.stroke();
      g.restore();
    }
    return bled(c, [70, 120, 50]);
  }
  // Cut-out textures: transparent pixels get the average leaf colour (alpha 0) so far-away mip levels don't
  // turn the leaf edges black, then the texture is uploaded as raw data (canvas uploads would lose that colour).
  function bled(c, rgb) {
    const g = c.getContext("2d"), im = g.getImageData(0, 0, c.width, c.height), d = im.data;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = 0; }
    const t = new THREE.DataTexture(d, c.width, c.height, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace; t.flipY = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  }
  function frondTex() {
    const [c, g] = MC.canvas(256, 64);
    g.strokeStyle = "#6b5a32"; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 32); g.lineTo(256, 32); g.stroke();
    for (let x = 6; x < 250; x += 5) {
      const len = 28 * Math.sin(Math.PI * (x / 256) * 0.95 + 0.1);
      for (const sgn of [-1, 1]) {
        g.strokeStyle = ["#2f7a2c", "#3b8a34", "#2a6a26", "#46963c"][(x / 5 + (sgn > 0 ? 1 : 0)) % 4]; g.lineWidth = 2.6;
        g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 9, 32 + sgn * len); g.stroke();
      }
    }
    return bled(c, [50, 110, 45]);
  }
  function grassTex() {
    const [c, g] = MC.canvas(128, 128);
    for (let i = 0; i < 70; i++) {
      const x = 6 + Math.random() * 116, h = 50 + Math.random() * 74, lean = (Math.random() - 0.5) * 26, w = 2 + Math.random() * 2.5;
      const gr = g.createLinearGradient(0, 128, 0, 128 - h); gr.addColorStop(0, "#3f6a26"); gr.addColorStop(0.6, ["#6aa443", "#5f9a3d", "#7ab34e", "#88bb55"][i % 4]); gr.addColorStop(1, "#b5d27a");
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - w, 128); g.quadraticCurveTo(x + lean * 0.4, 128 - h * 0.6, x + lean, 128 - h); g.quadraticCurveTo(x + lean * 0.4 + w * 0.3, 128 - h * 0.6, x + w, 128); g.fill();
    }
    return bled(c, [95, 150, 65]);
  }
  const LEAF = leafTex(), FROND = frondTex(), GRASS = grassTex();
  const A2C = !!Q.post;   // Ultra renders with 4x MSAA: smooth leaf edges

  // ---------- Shared shader bits: wind sway, leaf cards keep their round "crown" normals ----------
  function windy(mat, opts = {}) {
    const amp = opts.amp ?? 0.035, base = opts.base ?? 2.0, flutter = opts.flutter ?? 0.03;
    mat.onBeforeCompile = sh => {
      sh.uniforms.uT = MC.FX.time; sh.uniforms.uWind = MC.FX.wind;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT; uniform float uWind;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vec3 ip = vec3(0.0);
          #ifdef USE_INSTANCING
            ip = instanceMatrix[3].xyz;
          #endif
          float sway = (sin(uT * 1.25 + ip.x * 0.21 + ip.z * 0.17) * 0.65 + sin(uT * 2.7 + ip.x * 0.5 + ip.z * 0.3) * 0.25) * uWind;
          float hk = max(position.y - ${base.toFixed(2)}, 0.0) * ${amp.toFixed(3)};
          transformed.x += sway * hk; transformed.z += sway * hk * 0.6;
          transformed += objectNormal * sin(uT * 5.5 + position.x * 3.1 + position.z * 2.3 + ip.x) * ${flutter.toFixed(3)} * uWind;`);
      // Keep leaves solid far away: lower mip levels average the alpha down, so boost it with distance.
      if (mat.alphaTest > 0) sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
        { vec2 mdx = dFdx(vMapUv * 256.0), mdy = dFdy(vMapUv * 256.0); float mipL = max(0.0, 0.5 * log2(max(dot(mdx, mdx), dot(mdy, mdy))));
          diffuseColor.a *= 1.0 + mipL * 0.32; }`);
      if (opts.keepNormal) sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n normal = normalize(vNormal); nonPerturbedNormal = normal;");
    };
    mat.customProgramCacheKey = () => "windy" + amp + base + flutter + (opts.keepNormal ? 1 : 0);
    mat.userData.wind = { amp, base, flutter };   // the Ultra AO normal pass sways the same way
    return mat;
  }
  F.windy = windy;

  // ---------- Geometry helpers ----------
  const merge = list => MC.mergeGeos(list);
  F.merge = merge;
  // A crown of leaf cards inside an ellipsoid (centre cy, radii rx ry rz). Normals point out from the centre
  // so the whole crown is lit like one soft rounded mass.
  function crown(n, rx, ry, rz, cy, size, rng = Math.random) {
    const pos = [], nor = [], uv = [], v = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), nn = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      let x, y, z; do { x = rng() * 2 - 1; y = rng() * 2 - 1; z = rng() * 2 - 1; } while (x * x + y * y + z * z > 1);
      const sh = 0.55 + 0.45 * Math.sqrt(rng()); const l = Math.hypot(x, y, z) || 1; x = x / l * sh; y = y / l * sh; z = z / l * sh;
      const c = new THREE.Vector3(x * rx, cy + y * ry, z * rz);
      nn.set(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1).normalize();
      t.crossVectors(nn, Math.abs(nn.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : up).normalize(); b.crossVectors(nn, t);
      const s = size * (0.75 + rng() * 0.5);
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, d]) => c.clone().addScaledVector(t, a * s).addScaledVector(b, d * s));
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const p = corners[k]; pos.push(p.x, p.y, p.z);
        v.set(p.x / rx, (p.y - cy) / ry, p.z / rz).normalize().lerp(up, 0.25).normalize(); nor.push(v.x, v.y, v.z);
        uv.push([0, 1, 1, 0][k], [0, 0, 1, 1][k]);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return g;
  }
  F.crown = crown;
  function branch(a, b, r0, r1, seg = 6) {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, true); g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * len / 1.5);
    return g;
  }

  // ---------- Street and park trees ----------
  // Three kinds: a round leafy tree, a tall narrow one and a wide spreading one. Each kind is two instanced
  // meshes (wood + leaves); per-tree size, turn and leaf colour vary.
  const KINDS = [
    { h: 3.4, crowns: [[0, 4.6, 0, 2.3, 1.9, 2.3], [0.9, 4.0, 0.5, 1.5, 1.3, 1.5], [-0.8, 4.1, -0.6, 1.5, 1.3, 1.5]], cards: FULL ? 34 : 20, size: 0.95 },
    { h: 4.2, crowns: [[0, 5.6, 0, 1.4, 3.0, 1.4], [0, 4.0, 0, 1.2, 1.6, 1.2]], cards: FULL ? 30 : 18, size: 0.85 },
    { h: 3.0, crowns: [[0, 4.6, 0, 3.2, 1.5, 3.2], [1.4, 4.2, 1.0, 1.8, 1.1, 1.8], [-1.5, 4.3, -0.8, 1.8, 1.1, 1.8]], cards: FULL ? 38 : 22, size: 1.05 },
  ];
  const leafMat = windy(new THREE.MeshStandardMaterial({ map: LEAF, alphaTest: 0.42, alphaToCoverage: A2C, side: THREE.DoubleSide, roughness: 0.78, metalness: 0, color: 0xe6f0dc, envMapIntensity: 0.6 }), { keepNormal: true, amp: 0.03, base: 2.5 });
  leafMat.userData.aoCut = true;   // tree crowns go into the Ultra AO pass as cut-outs
  const barkMat = MC.T.barkN ? MC.pbr("bark", 0.95, 0, { bump: 1.2 }) : MC.mat(0x5a4632, 0.9);
  F.leafMat = leafMat;
  const kindGeo = KINDS.map((K, ki) => {
    const wood = [branch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, K.h + 0.6, 0), ki === 1 ? 0.2 : 0.27, 0.12, 8)];
    // Root flare.
    wood.push(branch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.5, 0), 0.42, 0.26, 8));
    for (const [cx, cy, cz, rx] of K.crowns) {
      const a = new THREE.Vector3(0, K.h * 0.72, 0), b = new THREE.Vector3(cx * 0.8 + (cx === 0 ? 0.3 : 0), cy - 0.2, cz * 0.8);
      wood.push(branch(a, b, 0.11, 0.05, 5));
      for (let j = 0; j < 3; j++) { const ang = j * 2.1 + ki; wood.push(branch(b, b.clone().add(new THREE.Vector3(Math.cos(ang) * rx * 0.6, 0.5, Math.sin(ang) * rx * 0.6)), 0.05, 0.02, 4)); }
    }
    const leaves = merge(K.crowns.map(([cx, cy, cz, rx, ry, rz]) => crown(Math.round(K.cards * rx / 2.2) + 6, rx, ry, rz, cy, K.size).translate(cx, 0, cz)));
    return { wood: merge(wood), leaves };
  });
  F.trees = function (scene, list) {
    const groups = KINDS.map(() => []);
    list.forEach((p, i) => groups[(Math.floor(p[0] * 7.3 + p[1] * 3.1) % 3 + 3) % 3].push(p));
    const tints = [0xe6f0dc, 0xf2f5d6, 0xd8e8d0, 0xf0ead0, 0xdde9c8].map(c => new THREE.Color(c));
    groups.forEach((pts, ki) => {
      if (!pts.length) return;
      const wood = new THREE.InstancedMesh(kindGeo[ki].wood, barkMat, pts.length), lv = new THREE.InstancedMesh(kindGeo[ki].leaves, leafMat, pts.length);
      pts.forEach(([x, z], i) => {
        const s = rr(0.85, 1.25), y = W.ground(x, z), m = MC.mtx(x, y, z, rr(0, 6.28), s, s * rr(0.9, 1.1), s);
        wood.setMatrixAt(i, m); lv.setMatrixAt(i, m); lv.setColorAt(i, tints[(i * 7 + ki) % tints.length]);
        W.addCircle(x, z, 0.35, 6, "tree");
      });
      for (const m of [wood, lv]) { m.castShadow = true; m.receiveShadow = true; scene.add(m); }
      MC.FX.noAO.add(lv);
    });
  };

  // ---------- Palms ----------
  {
    const segs = 9, H = 6.6;
    const trunk = [], pts = [];
    for (let i = 0; i <= segs; i++) { const t = i / segs; pts.push(new THREE.Vector3(Math.sin(t * 1.4) * 0.55 * t, t * H, 0)); }
    for (let i = 0; i < segs; i++) trunk.push(branch(pts[i], pts[i + 1], 0.27 - i * 0.012, 0.27 - (i + 1) * 0.012, FULL ? 8 : 6));
    // Ring bumps every half metre.
    for (let i = 1; FULL && i < segs * 2; i++) { const t = i / (segs * 2); const p = new THREE.Vector3(Math.sin(t * 1.4) * 0.55 * t, t * H, 0); trunk.push(new THREE.TorusGeometry(0.25 - t * 0.1, 0.03, 4, 10).rotateX(Math.PI / 2).translate(p.x, p.y, p.z)); }
    const top = pts[segs];
    // Coconuts.
    for (let i = 0; i < 4; i++) trunk.push(new THREE.SphereGeometry(0.13, 7, 5).translate(top.x + Math.cos(i * 1.6) * 0.22, top.y - 0.25, Math.sin(i * 1.6) * 0.22));
    // Fronds: drooping strips with the leaflet texture.
    const fr = [];
    const NF = FULL ? 11 : 8;
    for (let f = 0; f < NF; f++) {
      const ang = f / NF * Math.PI * 2 + (f % 2) * 0.2, lift = f % 3 === 0 ? 0.55 : 0.25, L = 3.4 + (f % 3) * 0.4, n = 8, pos = [], nor = [], uv = [];
      const P = i => { const t = i / n; return new THREE.Vector3(Math.cos(ang) * L * t, top.y + lift * Math.sin(t * Math.PI * 0.9) * 1.6 - t * t * 2.2, Math.sin(ang) * L * t).add(new THREE.Vector3(top.x, 0, 0)); };
      const side = new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang));
      for (let i = 0; i < n; i++) {
        const a = P(i), b = P(i + 1), wa = 0.5 * Math.sin(Math.PI * (i / n) * 0.95 + 0.1) + 0.05, wb = 0.5 * Math.sin(Math.PI * ((i + 1) / n) * 0.95 + 0.1) + 0.05;
        // Slight V fold: leaflets droop to the sides.
        const q = [a.clone().addScaledVector(side, -wa).add(new THREE.Vector3(0, -wa * 0.35, 0)), a.clone().addScaledVector(side, wa).add(new THREE.Vector3(0, -wa * 0.35, 0)), b.clone().addScaledVector(side, wb).add(new THREE.Vector3(0, -wb * 0.35, 0)), b.clone().addScaledVector(side, -wb).add(new THREE.Vector3(0, -wb * 0.35, 0))];
        const u0 = i / n, u1 = (i + 1) / n;
        for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(q[k].x, q[k].y, q[k].z); nor.push(0, 1, 0); uv.push(k === 0 || k === 1 ? u0 : u1, k === 0 || k === 3 ? 1 : 0); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals(); fr.push(g);
    }
    const palmTrunk = merge(trunk), fronds = merge(fr);
    const ringBark = MC.T.barkN ? MC.pbr("bark", 0.95, 0, { color: 0xc8b69a }) : MC.mat(0x8a7356, 0.9);
    const frondMat = windy(new THREE.MeshStandardMaterial({ map: FROND, alphaTest: 0.4, alphaToCoverage: A2C, side: THREE.DoubleSide, roughness: 0.7, color: 0xe8f2d8 }), { amp: 0.05, base: 5.5, flutter: 0.05 });
    frondMat.userData.aoCut = true;
    F.palms = function (scene, palms) {
      const t = new THREE.InstancedMesh(palmTrunk, ringBark, palms.length), f = new THREE.InstancedMesh(fronds, frondMat, palms.length);
      palms.forEach(([x, z], i) => { const m = MC.mtx(x, W.ground(x, z), z, rr(0, 6.28), 1, rr(0.9, 1.15), 1); t.setMatrixAt(i, m); f.setMatrixAt(i, m); W.addCircle(x, z, 0.3, 7, "palm"); });
      for (const m of [t, f]) { m.castShadow = true; m.receiveShadow = true; scene.add(m); }
      MC.FX.noAO.add(f);
    };
  }

  // ---------- Grass tufts and bushes ----------
  F.tuftGeo = (() => {
    const parts = [];
    for (let k = 0; k < 3; k++) { const p = new THREE.PlaneGeometry(0.62, 0.5); p.translate(0, 0.25, 0); p.rotateY(k / 3 * Math.PI); parts.push(p); }
    const g = merge(parts); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    return g;
  })();
  F.tuftMat = windy(new THREE.MeshStandardMaterial({ map: GRASS, alphaTest: 0.4, alphaToCoverage: A2C, side: THREE.DoubleSide, roughness: 0.85, color: 0xffffff }), { amp: 0.25, base: 0.05, flutter: 0.0 });
  F.bushGeo = (() => { const g = crown(FULL ? 22 : 14, 0.85, 0.65, 0.85, 0.65, 0.42); return merge([g]); })();
  F.bushMat = windy(new THREE.MeshStandardMaterial({ map: LEAF, alphaTest: 0.42, alphaToCoverage: A2C, side: THREE.DoubleSide, roughness: 0.8, color: 0xd5e3c8 }), { keepNormal: true, amp: 0.02, base: 0.3, flutter: 0.015 });
  // A dense leafy texture for clipped hedges (no holes).
  F.hedgeMat = (() => {
    const S = 256, [c, g] = MC.canvas(S, S);
    g.fillStyle = "#24501f"; g.fillRect(0, 0, S, S);
    const cols = ["#2f6b2f", "#3d7a35", "#4a8a3c", "#2a5a26", "#5a9a45"];
    for (let i = 0; i < 1600; i++) { const x = Math.random() * S, y = Math.random() * S, L = 7 + Math.random() * 6; g.save(); g.translate(x, y); g.rotate(Math.random() * 6.28); g.fillStyle = cols[i % 5]; g.beginPath(); g.ellipse(0, 0, L / 2, L / 5, 0, 0, 7); g.fill(); g.restore(); }
    const t = MC.tex(c); const tx = new MC.Tx(S); tx.g.drawImage(c, 0, 0); tx.pass((i, x, y, a, d) => { d[i * 4] = a[i * 4 + 1]; d[i * 4 + 1] = 215; });
    return new THREE.MeshStandardMaterial({ map: t, normalMap: tx.normal(3), roughness: 0.85 });
  })();

  // ---------- Hills outside the wall ----------
  // A bumpy dome inside the same ellipse the old hill used (so it never reaches the wall), grass with darker
  // folds and lighter dry tops, plus a forest of small far trees on its slopes.
  const hillMat = MC.T.hillGrassN ? MC.pbr("hillGrass", 1, 0, { vertexColors: true, bump: 1.5 }) : MC.mat(0x5b8a3c, 1);
  const forest = [];
  function hnoise(x, z) { return Math.sin(x * 0.045 + Math.cos(z * 0.03) * 2) * 0.5 + Math.sin(z * 0.05 + x * 0.02) * 0.35 + Math.sin(x * 0.13 - z * 0.11) * 0.15; }
  F.hill = function (B, x, z, sx, sy, sz) {
    const g = Q.detail >= 3 ? new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2) : FULL ? new THREE.SphereGeometry(1, 30, 12, 0, Math.PI * 2, 0, Math.PI / 2) : new THREE.SphereGeometry(1, 22, 9, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = g.attributes.position, col = new Float32Array(p.count * 3), uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i), ly = p.getY(i), lz = p.getZ(i), wx = x + lx * sx, wz = z + lz * sz;
      const bump = 1 + hnoise(wx, wz) * 0.22 * ly;
      p.setY(i, ly * bump);
      const fold = hnoise(wx * 1.7, wz * 1.7);
      const c = 0.78 + fold * 0.18 + ly * 0.12; col[i * 3] = c * (1 + ly * 0.08); col[i * 3 + 1] = c; col[i * 3 + 2] = c * 0.9;
      uv.setXY(i, wx / 22, wz / 22);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    // Carry the colours through the batcher by baking them into a matrix-ready geometry.
    B.add("hill", hillMat, g, MC.mtx(x, -2, z, 0, sx, sy, sz));
    // Trees on the slopes (only on the lower 70 % so the tops stay open meadows).
    const n = Math.round(sx * sz / (FULL ? 55 : 120));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 0.92, lx = Math.cos(a) * r, lz = Math.sin(a) * r, ly = Math.sqrt(Math.max(0, 1 - r * r));
      if (ly > 0.75 && Math.random() < 0.7) continue;
      const wx = x + lx * sx, wz = z + lz * sz, wy = -2 + ly * sy * (1 + hnoise(wx, wz) * 0.22 * ly);
      forest.push([wx, wy, wz, rr(0.8, 1.5)]);
    }
  };
  F.finishHills = function (scene) {
    if (!forest.length) return;
    // Far trees: a cone of leaf cards on a short trunk (cheap, they are 300+ m away).
    const g = merge([crown(10, 1.6, 3.2, 1.6, 4.0, 1.25), branch(new THREE.Vector3(), new THREE.Vector3(0, 1.6, 0), 0.25, 0.18, 5)]);
    const m = new THREE.InstancedMesh(g, windy(new THREE.MeshStandardMaterial({ map: LEAF, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9, color: 0xc7d7bd }), { keepNormal: true, amp: 0.01, base: 2, flutter: 0 }), forest.length);
    const tints = [0xc7d7bd, 0xb5c9a5, 0xd6dcc0, 0xa9bfa0].map(c => new THREE.Color(c));
    forest.forEach(([x, y, z, s], i) => { m.setMatrixAt(i, MC.mtx(x, y, z, Math.random() * 6.28, s * 1.6, s * 1.8, s * 1.6)); m.setColorAt(i, tints[i % 4]); });
    m.castShadow = false; m.receiveShadow = false; m.userData.noChunk = false; scene.add(m);
    MC.FX.noAO.add(m);
  };

  // ---------- Far mountains: one ring of ridged peaks with rock, snow and blue haze ----------
  F.mountains = function (scene, horizon) {
    const R = 980, segA = FULL ? 260 : 160, segR = FULL ? 22 : 14, depth = 260;
    const pos = [], col = [], uv = [], idx = [];
    const ridge = (a, r) => {
      // Big smooth massifs plus sharper ridged detail.
      let h = 0.55 + Math.sin(a * 5 + 1.3) * 0.25 + Math.sin(a * 11 + 0.4) * 0.15 + Math.sin(a * 2.3) * 0.12, amp = 0.5, f = 1;
      for (let o = 0; o < 5; o++) { const v = 1 - Math.abs(Math.sin(a * 17 * f + Math.sin(a * 5 * f + o) * 1.4 + r * 0.006 * f + o * 1.3)); h += v * v * amp * 0.5; amp *= 0.5; f *= 2.05; }
      return h;
    };
    const a0 = Math.PI * 0.95, a1 = Math.PI * 2.05;   // north half of the horizon (the sea is to the south)
    for (let j = 0; j <= segR; j++) for (let i = 0; i <= segA; i++) {
      const a = a0 + (a1 - a0) * i / segA, rt = j / segR, r = R - depth / 2 + rt * depth;
      const prof = Math.pow(Math.sin(rt * Math.PI), 0.8);   // peaks in the middle of the band
      const h = ridge(a, r) * 150 * prof + prof * 25 - 25;
      const x = Math.cos(a) * r * 1.2, z = Math.sin(a) * r;
      pos.push(x, h, z); uv.push(a * 40, rt * 8);
      // Forest at the foot, bare rock above, snow on the highest tops.
      const snow = h > 150 ? Math.min(1, (h - 150) / 35) : 0, forestK = h < 70 ? 1 - h / 70 : 0;
      const c = 0.62 + Math.min(0.2, h / 900);
      col.push(c * (1 - snow) * (1 - forestK * 0.55) + snow * 1.3, c * (1 - snow) * (1 - forestK * 0.3) + snow * 1.32, c * 1.04 * (1 - snow) * (1 - forestK * 0.6) + snow * 1.38);
    }
    for (let j = 0; j < segR; j++) for (let i = 0; i < segA; i++) { const a = j * (segA + 1) + i, b = a + segA + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setIndex(idx);
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const mat = MC.T.rockN ? MC.pbr("rock", 0.95, 0, { vertexColors: true, fog: false, bump: 1.4 }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, fog: false });
    // Aerial perspective: blend towards the horizon colour (they are almost a kilometre away).
    mat.onBeforeCompile = sh => {
      sh.uniforms.uHaze = { value: horizon };
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uHaze;")
        .replace("#include <tonemapping_fragment>", "gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze * vec3(0.94, 0.97, 1.03), 0.56);\n#include <tonemapping_fragment>");
    };
    const m = new THREE.Mesh(g, mat); m.name = "far-range"; m.frustumCulled = false; m.renderOrder = -8;
    scene.add(m);
    return m;
  };
})();
