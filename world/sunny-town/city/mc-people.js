// Metro City people: realistic jointed humans (about 1.78 m), their poses and animation, and ducks.
(function () {
  const MC = window.MC, THREE = MC.THREE;
  const P = MC.People = {};
  const TAU = Math.PI * 2;

  // Each person is ONE skinned mesh (1 draw call) instead of ~40 separate parts. Shapes are shared per
  // "template" (body type, hair, clothes, accessories); colours come from a small per-person palette
  // read in the shader, so hundreds of people cost little memory and very few draw calls.
  // Palette slots:
  const S = { skin: 0, top: 1, pants: 2, shoes: 3, hair: 4, eyeW: 5, iris: 6, lip: 7, jacket: 8, cap: 9, strap: 10, accent: 11, white: 12, black: 13 };
  const ROUGH = [0.55, 0.85, 0.85, 0.45, 0.7, 0.3, 0.2, 0.5, 0.75, 0.6, 0.5, 0.6, 0.6, 0.15];
  const NSLOT = ROUGH.length;
  function personMat(pal) {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    m.onBeforeCompile = sh => {
      sh.uniforms.uPal = { value: pal }; sh.uniforms.uRough = { value: ROUGH };
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>\nattribute float pid;\nuniform vec3 uPal[${NSLOT}];\nuniform float uRough[${NSLOT}];\nvarying vec3 vPal;\nvarying float vRough;`)
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nint pIx = int(pid + 0.5); vPal = uPal[pIx]; vRough = uRough[pIx];");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vPal;\nvarying float vRough;")
        .replace("vec4 diffuseColor = vec4( diffuse, opacity );", "vec4 diffuseColor = vec4( diffuse * vPal, opacity );")
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vRough;");
    };
    m.customProgramCacheKey = () => "mc-person-v1";
    return m;
  }

  const SKINS = [0xf1c8a5, 0xe0ac86, 0xc68e64, 0xa86f4a, 0x8a5636, 0x6b3f26];
  const HAIRS = [0x1e1a17, 0x3b2a1e, 0x5a3c25, 0x8a6a45, 0xb89a6a, 0x2a2a2a, 0x6e2b1a];
  const SHIRTS = [0x2f4b7c, 0xd9480f, 0xf1f3f5, 0x2b8a3e, 0x862e9c, 0x495057, 0xe8c547, 0x1098ad, 0xc2255c, 0x343a40, 0x7b5e3b, 0x74c0fc, 0xffa8a8];
  const PANTS = [0x283044, 0x1f2a36, 0x4b4f54, 0x6b5b45, 0x2b2b2b, 0x3c4f6b, 0xd6cbb5, 0x3b5b8c];
  const SHOES = [0x1e1f22, 0xf1f3f5, 0x5c3b23, 0x343a40, 0xc92a2a, 0x1864ab];
  const BAGS = [0x212529, 0x1864ab, 0xc92a2a, 0x2b8a3e, 0x845ef7, 0xe67700];
  P.SKINS = SKINS; P.SHIRTS = SHIRTS;
  const TAU2 = Math.PI * 2;
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });
  const shadowGeo = new THREE.CircleGeometry(0.42, 16).rotateX(-Math.PI / 2);

  // The skeleton: same joint positions as before so every pose still works.
  const BONES = ["hips", "hipL", "kneeL", "hipR", "kneeR", "spine", "shL", "elbowL", "shR", "elbowR", "head"];
  function rig(female) {
    const body = new THREE.Group(), b = {};
    const bone = (name, parent, x, y, z) => { const o = new THREE.Bone(); o.name = name; o.position.set(x, y, z); parent.add(o); b[name] = o; return o; };
    bone("hips", body, 0, 0.95, 0);
    bone("hipL", b.hips, -0.09, -0.02, 0); bone("kneeL", b.hipL, 0, -0.44, 0);
    bone("hipR", b.hips, 0.09, -0.02, 0); bone("kneeR", b.hipR, 0, -0.44, 0);
    bone("spine", b.hips, 0, 0.02, 0);
    const shx = female ? 0.19 : 0.215;
    bone("shL", b.spine, -shx, 0.5, 0); bone("elbowL", b.shL, 0, -0.29, 0);
    bone("shR", b.spine, shx, 0.5, 0); bone("elbowR", b.shR, 0, -0.29, 0);
    bone("head", b.spine, 0, 0.64, 0);
    return { body, b };
  }

  // Shape helpers (geometry built once per template).
  const cap = (r, l, cs = 4, rs = 10) => new THREE.CapsuleGeometry(r, l, cs, rs);
  const sph = (r, ws = 14, hs = 10, ...a) => new THREE.SphereGeometry(r, ws, hs, ...a);
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  const cyl = (rt, rb, h, s = 14, open = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open);

  const templates = new Map();
  function buildTemplate(t) {
    const { body, b } = rig(t.female);
    const parts = [];
    // add(bone, geometry, slot, x, y, z, rx, ry, rz, sx, sy, sz)
    const add = (bn, geo, slot, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Mesh(geo); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
      m.userData.slot = slot; b[bn].add(m); parts.push(m); return m;
    };
    const F = t.female, top = t.jacket ? S.jacket : S.top;
    const sleeveUp = t.top === "tee" && !t.jacket ? null : top;            // upper-arm cloth (null = short sleeve)
    const sleeveLo = t.top === "tee" && !t.jacket ? S.skin : top;          // forearm cloth or bare skin
    const legCloth = t.bottom === "trousers" ? S.pants : S.skin;
    // --- Hips and legs ---
    add("hips", cap(0.13, 0.08, 4, 12).rotateZ(Math.PI / 2), S.pants, 0, 0, 0, 0, 0, 0, 1, 1, 0.8);
    if (t.bottom === "skirt") add("hips", cyl(0.15, 0.27, 0.4, 18, true), S.pants, 0, -0.2, 0, 0, 0, 0, 1, 1, 0.82);
    for (const sd of ["L", "R"]) {
      const hip = "hip" + sd, knee = "knee" + sd;
      add(hip, cap(F ? 0.07 : 0.074, 0.3).translate(0, -0.22, 0), t.bottom === "skirt" ? S.skin : legCloth);
      if (t.bottom === "shorts") add(hip, cap(0.085, 0.16).translate(0, -0.12, 0), S.pants);
      add(knee, sph(0.06, 10, 8), legCloth);
      add(knee, cap(0.056, 0.32).translate(0, -0.22, 0), legCloth);
      if (t.bottom === "trousers") add(knee, cyl(0.064, 0.066, 0.05, 12), S.pants, 0, -0.4, 0);
      add(knee, cyl(0.05, 0.048, 0.07, 10), t.socks ? S.white : legCloth, 0, -0.41, 0);
      // Shoe: rounded upper, toe cap and a light sole.
      add(knee, cap(0.052, 0.15, 4, 10).rotateX(Math.PI / 2), S.shoes, 0, -0.455, 0.05, 0, 0, 0, 1.05, 0.8, 1);
      add(knee, box(0.112, 0.028, 0.27), S.white, 0, -0.488, 0.05);
      add(knee, box(0.08, 0.012, 0.06), S.white, 0, -0.43, 0.12, 0.35);   // laces
    }
    // --- Torso ---
    add("spine", cap(F ? 0.145 : 0.16, F ? 0.28 : 0.3, 6, 16).translate(0, 0.27, 0), S.top, 0, 0, 0, 0, 0, 0, 1.18, 1, 0.68);
    if (t.jacket) {
      add("spine", cap(0.16, 0.3, 6, 16).translate(0, 0.27, 0), S.jacket, 0, 0.005, -0.008, 0, 0, 0, 1.25, 1.02, 0.7);
      add("spine", box(0.11, 0.42, 0.03), S.top, 0, 0.28, 0.1);                                  // shirt showing in front
      for (const sd of [-1, 1]) add("spine", box(0.035, 0.14, 0.015), S.jacket, sd * 0.05, 0.43, 0.112, 0, 0, sd * 0.3);   // lapels
      add("spine", box(0.006, 0.4, 0.035), S.strap, 0.062, 0.25, 0.11);                          // zip edge
    }
    for (const sd of [-1, 1]) add("spine", sph(0.06, 12, 10), sleeveUp ?? S.top, sd * (F ? 0.175 : 0.2), 0.475, 0, 0, 0, 0, 1, 0.85, 1);   // shoulders
    add("spine", cyl(0.155, 0.155, 0.05, 16), S.strap, 0, 0.02, 0, 0, 0, 0, 1.05, 1, 0.76);          // belt
    add("spine", box(0.04, 0.03, 0.02), S.accent, 0, 0.02, 0.12);                                     // buckle
    add("spine", cyl(0.05, 0.06, 0.12, 10).translate(0, 0.56, 0), S.skin);                            // neck
    if (t.top === "hoodie" && !t.jacket) {
      add("spine", new THREE.TorusGeometry(0.085, 0.04, 8, 16, Math.PI * 1.2), S.top, 0, 0.53, -0.04, Math.PI / 2 + 0.3, 0, Math.PI * 0.4 + Math.PI);   // hood round the neck
      add("spine", box(0.2, 0.1, 0.03), S.top, 0, 0.15, 0.1);                                           // front pocket
      for (const sd of [-1, 1]) add("spine", cyl(0.005, 0.005, 0.14, 4), S.white, sd * 0.03, 0.4, 0.11);   // drawstrings
    } else if (!t.jacket) add("spine", new THREE.TorusGeometry(0.058, 0.014, 6, 16), S.top, 0, 0.52, 0.005, Math.PI / 2);   // collar
    if (t.police) {
      add("spine", new THREE.CircleGeometry(0.026, 6), S.accent, -0.08, 0.38, 0.113);
      add("spine", box(0.05, 0.08, 0.03), S.black, 0.1, 0.42, 0.1);                                     // radio
      for (const sd of [-1, 1]) add("spine", box(0.06, 0.012, 0.13), S.top, sd * 0.19, 0.53, 0);       // epaulettes
    }
    if (t.bag) {
      add("spine", cap(0.1, 0.14, 4, 10), S.accent, 0, 0.3, -0.17, 0, 0, 0, 1.15, 1, 0.55);
      add("spine", box(0.16, 0.08, 0.04), S.accent, 0, 0.17, -0.22);
      for (const sd of [-1, 1]) {
        add("spine", box(0.03, 0.36, 0.01), S.strap, sd * 0.09, 0.32, 0.118);
        add("spine", new THREE.TorusGeometry(0.1, 0.012, 4, 10, Math.PI), S.strap, sd * 0.09, 0.48, 0, 0, Math.PI / 2, 0);
      }
    }
    // --- Arms ---
    for (const sd of ["L", "R"]) {
      const sh = "sh" + sd, el = "elbow" + sd, s = sd === "L" ? -1 : 1;
      add(sh, cap(0.048, 0.2).translate(0, -0.14, 0), sleeveUp ?? S.skin);
      if (!sleeveUp) add(sh, cap(0.058, 0.1).translate(0, -0.06, 0), S.top);       // short sleeve
      add(el, sph(0.045, 10, 8), sleeveLo);
      add(el, cap(0.042, 0.2).translate(0, -0.13, 0), sleeveLo);
      if (sleeveLo !== S.skin) add(el, cyl(0.045, 0.045, 0.03, 10), sleeveLo, 0, -0.245, 0);
      // Hand: palm, fingers block and thumb.
      add(el, sph(0.042, 10, 8), S.skin, 0, -0.29, 0, 0, 0, 0, 0.75, 1.05, 0.5);
      add(el, cap(0.03, 0.04, 3, 8), S.skin, 0, -0.34, 0.006, 0, 0, 0, 1.05, 1, 0.55);
      add(el, cap(0.012, 0.035, 3, 6), S.skin, -s * 0.02, -0.3, 0.02, 0.5, 0, s * 0.5);
      if (t.watch && sd === "L") add(el, new THREE.TorusGeometry(0.04, 0.008, 4, 12), S.black, 0, -0.24, 0, Math.PI / 2);
    }
    // --- Head ---
    add("head", sph(0.105, 20, 16), S.skin, 0, 0.1, 0, 0, 0, 0, 0.9, 1.08, 1);
    add("head", sph(0.075, 14, 10), S.skin, 0, 0.045, 0.02, 0, 0, 0, 1, 0.8, 1.05);
    for (const s of [-1, 1]) {
      add("head", sph(0.016, 10, 8), S.eyeW, s * 0.034, 0.112, 0.083, 0, 0, 0, 1.1, 0.75, 0.6);
      add("head", sph(0.0085, 8, 6), S.iris, s * 0.034, 0.112, 0.092);
      add("head", sph(0.018, 10, 6, 0, TAU2, 0, Math.PI * 0.45), S.skin, s * 0.034, 0.114, 0.082, -0.25, 0, 0, 1.15, 0.8, 0.7);   // eyelid
      add("head", box(0.036, 0.008, 0.012), S.hair, s * 0.034, 0.138, 0.09, 0, 0, -s * 0.12);   // brow
      add("head", sph(0.022, 8, 6), S.skin, s * 0.095, 0.1, 0, 0, 0, 0, 0.45, 1, 0.8);         // ear
      add("head", sph(0.02, 8, 6), S.skin, s * 0.048, 0.078, 0.064, 0, 0, 0, 1, 0.75, 0.5);      // cheek
    }
    add("head", cap(0.009, 0.03, 3, 6).rotateX(-0.5), S.skin, 0, 0.09, 0.098);            // nose bridge
    add("head", sph(0.012, 8, 6), S.skin, 0, 0.078, 0.103, 0, 0, 0, 1.25, 0.8, 0.9);      // nose tip
    add("head", cap(0.007, 0.03, 2, 6).rotateZ(Math.PI / 2), S.lip, 0, 0.052, 0.09);
    add("head", cap(0.006, 0.026, 2, 6).rotateZ(Math.PI / 2), S.lip, 0, 0.043, 0.088);
    if (t.beard) add("head", sph(0.08, 14, 8, 0, TAU2, Math.PI * 0.5, Math.PI * 0.5), S.hair, 0, 0.06, 0.018, 0, 0, 0, 1.02, 0.95, 1.08);
    if (t.glasses) {
      for (const s of [-1, 1]) add("head", cyl(0.02, 0.02, 0.006, 12).rotateX(Math.PI / 2), S.black, s * 0.035, 0.112, 0.1);
      add("head", box(0.03, 0.005, 0.005), S.black, 0, 0.115, 0.102);
      for (const s of [-1, 1]) add("head", box(0.004, 0.005, 0.09), S.black, s * 0.09, 0.115, 0.055);
    }
    // Hair.
    const st = t.style;
    if (st !== "bald") {
      add("head", sph(0.112, 18, 12, 0, TAU2, 0, Math.PI * 0.55), S.hair, 0, 0.11, -0.006, -0.3, 0, 0, st === "buzz" ? 0.98 : 1.04, st === "buzz" ? 0.95 : 1.08, 1.06);
      if (st === "short" || st === "long" || st === "pony") add("head", sph(0.05, 12, 8), S.hair, 0.012, 0.172, 0.072, -0.5, 0, -0.25, 1.55, 0.42, 0.75);   // fringe
    }
    if (st === "long") {
      add("head", cap(0.09, 0.16, 4, 12), S.hair, 0, 0.03, -0.06, 0, 0, 0, 1.15, 1.1, 0.55);
      for (const s of [-1, 1]) add("head", cap(0.03, 0.14, 3, 8), S.hair, s * 0.09, 0.05, 0.0, 0, 0, s * 0.08);
    }
    if (st === "bun") add("head", sph(0.045, 10, 8), S.hair, 0, 0.2, -0.07);
    if (st === "pony") { add("head", cap(0.035, 0.16, 3, 8), S.hair, 0, 0.06, -0.13, -0.35); add("head", cyl(0.03, 0.03, 0.02, 8), S.accent, 0, 0.15, -0.11, -0.35); }
    if (st === "curly") for (let i = 0; i < 9; i++) { const a = i / 9 * TAU2; add("head", sph(0.045, 8, 6), S.hair, Math.sin(a) * 0.075, 0.17 + Math.cos(a * 2) * 0.01, Math.cos(a) * 0.07 - 0.015); }
    if (t.cap) {
      add("head", sph(0.116, 16, 10, 0, TAU2, 0, Math.PI * 0.5), S.cap, 0, 0.125, 0, 0, 0, 0, 1, 0.85, 1.05);
      add("head", cyl(0.1, 0.1, 0.012, 16, false), S.cap, 0, 0.13, 0.09, 0, 0, 0, 1, 1, 1.2);
    }
    // Merge everything into one skinned geometry.
    body.updateMatrixWorld(true);
    const bones = BONES.map(n => b[n]);
    let nv = 0, ni = 0;
    for (const m of parts) { nv += m.geometry.attributes.position.count; ni += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), pid = new Float32Array(nv), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), idx = new Uint32Array(ni);
    const v = new THREE.Vector3(), nm = new THREE.Matrix3();
    let ov = 0, oi = 0;
    for (const m of parts) {
      const g = m.geometry, P0 = g.attributes.position, N0 = g.attributes.normal;
      nm.getNormalMatrix(m.matrixWorld);
      let bi = 0; for (let p = m.parent; p; p = p.parent) { const k = bones.indexOf(p); if (k >= 0) { bi = k; break; } }
      for (let i = 0; i < P0.count; i++) {
        v.fromBufferAttribute(P0, i).applyMatrix4(m.matrixWorld); pos.set([v.x, v.y, v.z], (ov + i) * 3);
        v.fromBufferAttribute(N0, i).applyMatrix3(nm).normalize(); nor.set([v.x, v.y, v.z], (ov + i) * 3);
        pid[ov + i] = m.userData.slot; si[(ov + i) * 4] = bi; sw[(ov + i) * 4] = 1;
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) idx[oi + i] = g.index.getX(i) + ov;
      else for (let i = 0; i < P0.count; i++) idx[oi + i] = i + ov;
      ov += P0.count; oi += g.index ? g.index.count : P0.count;
      g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("pid", new THREE.BufferAttribute(pid, 1));
    geo.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4));
    geo.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);
    return geo;
  }

  // o: { skin, hair, shirt, pants, shoes, style: short|long|bun|pony|curly|bald|buzz, female, cap, jacket, police,
  //      top: tee|long|hoodie, bottom: trousers|shorts|skirt, bag, glasses, beard, watch, longSleeve }
  P.make = function (o = {}) {
    const R = MC.rand, g = new THREE.Group();
    const female = o.female ?? R() < 0.45;
    const t = {
      female,
      style: o.style || (female ? MC.pick(["long", "bun", "pony", "long", "short", "curly"]) : MC.pick(["short", "buzz", "short", "bald", "curly"])),
      top: o.top || (o.longSleeve ? "long" : MC.pick(["tee", "tee", "long", "hoodie"])),
      bottom: o.bottom || (female ? MC.pick(["trousers", "trousers", "skirt", "shorts"]) : MC.pick(["trousers", "trousers", "trousers", "shorts"])),
      jacket: !!o.jacket, cap: !!o.cap, police: !!o.police,
      bag: o.bag ?? (!o.police && !o.jacket && R() < 0.22),
      glasses: o.glasses ?? R() < 0.12, beard: o.beard ?? (!female && R() < 0.25), watch: o.watch ?? R() < 0.3,
    };
    t.socks = t.bottom !== "trousers" && R() < 0.6;
    const key = JSON.stringify(t);
    let geo = templates.get(key); if (!geo) { geo = buildTemplate(t); templates.set(key, geo); }
    const skinC = o.skin ?? MC.pick(SKINS), shirtC = o.shirt ?? MC.pick(SHIRTS), hairC = o.hair ?? MC.pick(HAIRS);
    const lipC = new THREE.Color(skinC).lerp(new THREE.Color(0x9a3f3f), 0.45).getHex();
    const pal = [skinC, shirtC, o.pants ?? MC.pick(PANTS), o.shoes ?? MC.pick(SHOES), hairC, 0xf6f3ee, MC.pick([0x2b1d12, 0x3d5a80, 0x4b6b3a, 0x2b1d12]), lipC,
      o.jacket ?? 0x333333, o.cap ?? 0x222222, 0x2b2118, o.police ? 0xf2c200 : MC.pick(BAGS), 0xf1f3f5, 0x101214].map(c => new THREE.Color(c));
    const { body, b } = rig(female); g.add(body);
    const mesh = new THREE.SkinnedMesh(geo, personMat(pal));
    mesh.castShadow = true; mesh.boundingSphere = geo.boundingSphere.clone();
    g.add(mesh); g.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(BONES.map(n => b[n])));
    const scale = (o.height || (female ? 0.95 : 1)) * (0.97 + R() * 0.06);
    body.scale.setScalar(scale);
    const sh = new THREE.Mesh(shadowGeo, shadowMat); sh.position.y = 0.03; sh.renderOrder = -1; g.add(sh);
    const face = new THREE.Group();
    P.all.push(g);
    g.userData = {
      body, hips: b.hips, spine: b.spine, head: b.head, face, shadow: sh, parts: [mesh], mesh, pal, phase: R() * TAU2, scale,
      legs: [{ hip: b.hipL, knee: b.kneeL }, { hip: b.hipR, knee: b.kneeR }],
      arms: [{ sh: b.shL, elbow: b.elbowL }, { sh: b.shR, elbow: b.elbowR }],
      top: o.jacket ?? shirtC, skin: skinC, elbowL: b.elbowL, elbowR: b.elbowR, umbC: Math.floor(Math.random() * 64), umbF: -1,
    };
    return g;
  };
  // Every person made (the weather draws their umbrellas). P.rain: 1 while it rains, P.frame: frame stamp.
  P.all = []; P.rain = 0; P.frame = 0;
  P.templateCount = () => templates.size;
  // ----- Poses -----
  // st: { move: 0..1 walk amount, run: bool, phase, mode: stand|sit|swim|ride|pedal|ko|punch|kick, act: 0..1 action time,
  //       headYaw, headPitch, side: -1|1 (punching hand) }
  const lerp = MC.lerp;
  P.pose = function (m, st) {
    const u = m.userData, L = u.legs, A = u.arms;
    const ph = st.phase || 0;
    // Reset.
    u.body.position.set(0, 0, 0); u.body.rotation.set(0, 0, 0);
    u.hips.position.y = 0.95; u.hips.rotation.set(0, 0, 0); u.spine.rotation.set(0, 0, 0);
    for (const l of L) { l.hip.rotation.set(0, 0, 0); l.knee.rotation.set(0, 0, 0); }
    for (let i = 0; i < 2; i++) { const a = A[i], sd = i ? 1 : -1; a.sh.rotation.set(0, 0, sd * 0.08); a.elbow.rotation.set(-0.12, 0, 0); }
    u.head.rotation.set(-(st.headPitch || 0) * 0.75, st.headYaw || 0, 0);
    u.shadow.visible = true;
    const mode = st.mode || "stand";
    if (mode === "stand" || mode === "punch" || mode === "kick" || mode === "block") {
      const mv = st.move || 0, run = st.run ? 1 : 0;
      const sw = Math.sin(ph), sw2 = Math.sin(ph * 2);
      const amp = mv * (0.55 + run * 0.4);
      L[0].hip.rotation.x = sw * amp; L[1].hip.rotation.x = -sw * amp;
      L[0].knee.rotation.x = Math.max(0, -Math.cos(ph)) * amp * 1.5 + 0.03; L[1].knee.rotation.x = Math.max(0, Math.cos(ph)) * amp * 1.5 + 0.03;
      A[0].sh.rotation.x = -sw * amp * 0.9; A[1].sh.rotation.x = sw * amp * 0.9;
      A[0].elbow.rotation.x = -0.15 - mv * (0.3 + run * 0.9); A[1].elbow.rotation.x = -0.15 - mv * (0.3 + run * 0.9);
      u.hips.position.y = 0.95 - Math.abs(sw2) * 0.03 * mv * (1 + run) + (1 - mv) * Math.sin(ph * 0.5) * 0.004;
      u.spine.rotation.x = run * mv * 0.18; u.spine.rotation.y = sw * 0.06 * mv;
      if (st.air) { L[0].hip.rotation.x = -0.6; L[0].knee.rotation.x = 1.0; L[1].hip.rotation.x = 0.25; L[1].knee.rotation.x = 0.5; A[0].sh.rotation.z = -0.6; A[1].sh.rotation.z = 0.6; }
      if (st.guard || mode !== "stand") {
        // Fighting guard: fists up near the chin.
        for (let i = 0; i < 2; i++) { A[i].sh.rotation.x = -1.1; A[i].sh.rotation.z = (i ? 1 : -1) * -0.25; A[i].elbow.rotation.x = -1.9; }
        u.spine.rotation.x = 0.1;
      }
      if (mode === "punch") {
        const i = st.side > 0 ? 1 : 0, t = st.act || 0, k = t < 0.4 ? t / 0.4 : 1 - (t - 0.4) / 0.6;
        A[i].sh.rotation.x = lerp(-1.1, -1.55, k); A[i].sh.rotation.z = (i ? 1 : -1) * lerp(-0.25, -0.05, k); A[i].elbow.rotation.x = lerp(-1.9, -0.05, k);
        u.spine.rotation.y = (i ? 1 : -1) * 0.35 * k;
      } else if (mode === "kick") {
        const t = st.act || 0, k = t < 0.45 ? t / 0.45 : 1 - (t - 0.45) / 0.55;
        L[1].hip.rotation.x = -1.4 * k; L[1].knee.rotation.x = 1.2 * (1 - k) * k * 2 + 0.1;
        u.spine.rotation.x = -0.25 * k;
      } else if (mode === "block") {
        for (let i = 0; i < 2; i++) { A[i].sh.rotation.x = -1.5; A[i].sh.rotation.z = (i ? 1 : -1) * -0.45; A[i].elbow.rotation.x = -2.2; }
      }
    } else if (mode === "sit") {
      u.hips.position.y = 0.5;
      L[0].hip.rotation.x = L[1].hip.rotation.x = -1.5; L[0].knee.rotation.x = L[1].knee.rotation.x = 1.5;
      L[0].hip.rotation.z = -0.06; L[1].hip.rotation.z = 0.06;
      A[0].sh.rotation.x = A[1].sh.rotation.x = -0.35; A[0].elbow.rotation.x = A[1].elbow.rotation.x = -0.9;
      u.spine.rotation.x = -0.08;
      u.shadow.visible = false;
    } else if (mode === "swim") {
      // Front crawl: body flat, arms take turns, legs flutter.
      u.body.rotation.x = 1.25; u.body.position.set(0, 0.2, -0.75);
      const s = ph * 0.8;
      A[0].sh.rotation.x = -((s % TAU) / TAU) * TAU; A[1].sh.rotation.x = -(((s + Math.PI) % TAU) / TAU) * TAU;
      A[0].elbow.rotation.x = A[1].elbow.rotation.x = -0.25;
      L[0].hip.rotation.x = Math.sin(ph * 2.4) * 0.3; L[1].hip.rotation.x = -Math.sin(ph * 2.4) * 0.3;
      u.head.rotation.x = -1.05 - (st.headPitch || 0) * 0.3;
      u.shadow.visible = false;
    } else if (mode === "tread") {
      // Treading water upright, head above the surface.
      L[0].hip.rotation.x = Math.sin(ph) * 0.4 - 0.3; L[1].hip.rotation.x = -Math.sin(ph) * 0.4 - 0.3; L[0].knee.rotation.x = L[1].knee.rotation.x = 0.6;
      A[0].sh.rotation.z = -0.9 + Math.sin(ph) * 0.3; A[1].sh.rotation.z = 0.9 - Math.sin(ph) * 0.3;
      u.shadow.visible = false;
    } else if (mode === "ride" || mode === "pedal") {
      // On a bike or cycle: seated, leaning forward, hands on the bars.
      u.hips.position.y = 0.92; u.spine.rotation.x = mode === "ride" ? 0.5 : 0.35;
      const p = mode === "pedal" ? ph : 0;
      L[0].hip.rotation.x = -1.1 + Math.sin(p) * 0.35; L[1].hip.rotation.x = -1.1 - Math.sin(p) * 0.35;
      L[0].knee.rotation.x = 1.2 + Math.cos(p) * 0.3; L[1].knee.rotation.x = 1.2 - Math.cos(p) * 0.3;
      const knees = mode === "ride" ? 0.26 : 0.12;   // knees hug the motorbike's tank
      L[0].hip.rotation.z = -knees; L[1].hip.rotation.z = knees;
      for (let i = 0; i < 2; i++) { A[i].sh.rotation.x = -1.0; A[i].sh.rotation.z = (i ? 1 : -1) * 0.12; A[i].elbow.rotation.x = -0.35; }
      u.shadow.visible = false;
    } else if (mode === "ko") {
      // Knocked down: lying on the back, dazed (cartoon stars are added by the game).
      u.body.rotation.x = -Math.PI / 2 * Math.min(1, (st.act || 0) * 3); u.body.position.y = 0.15 * Math.min(1, (st.act || 0) * 3);
      A[0].sh.rotation.z = -1.2; A[1].sh.rotation.z = 1.2; L[0].hip.rotation.z = -0.15; L[1].hip.rotation.z = 0.15;
      u.shadow.visible = false;
    } else if (mode === "fling" || mode === "flop") {
      // Knocked flying by a vehicle (mc-knock.js turns the whole body): arms and legs flail in the air like a
      // cartoon, then flop out on the ground, dazed. The body rotation is set afterwards by MC.knock.body.
      const fl = mode === "fling", w = fl ? Math.sin(ph * 3) : 0;
      A[0].sh.rotation.set(fl ? -2.2 + w * 0.6 : -0.3, 0, fl ? -1.0 : -1.25); A[1].sh.rotation.set(fl ? -2.2 - w * 0.6 : -0.3, 0, fl ? 1.0 : 1.25);
      A[0].elbow.rotation.x = A[1].elbow.rotation.x = fl ? -0.6 : -0.2;
      L[0].hip.rotation.set(fl ? -0.5 + w * 0.5 : -0.1, 0, -0.25); L[1].hip.rotation.set(fl ? -0.3 - w * 0.5 : 0.05, 0, 0.25);
      L[0].knee.rotation.x = fl ? 0.9 : 0.25; L[1].knee.rotation.x = fl ? 0.5 : 0.1;
      u.head.rotation.x = fl ? 0.25 : 0; u.shadow.visible = false;
    } else if (mode === "lie") {
      // Sunbathing on a towel: on the back, hands behind the head.
      u.body.rotation.x = -Math.PI / 2; u.body.position.y = 0.12;
      A[0].sh.rotation.set(-2.8, 0, -0.5); A[1].sh.rotation.set(-2.8, 0, 0.5); A[0].elbow.rotation.x = A[1].elbow.rotation.x = -2.2;
      L[1].hip.rotation.x = -0.5; L[1].knee.rotation.x = 1.0;
      u.head.rotation.x = 0.2; u.shadow.visible = false;
    } else if (mode === "phone") {
      A[1].sh.rotation.x = -0.4; A[1].sh.rotation.z = 0.35; A[1].elbow.rotation.x = -2.5; u.head.rotation.z = 0.15;
    } else if (mode === "hit") {
      u.spine.rotation.x = -0.35; u.head.rotation.x = 0.3; A[0].sh.rotation.z = -0.6; A[1].sh.rotation.z = 0.6;
    } else if (mode === "talk") {
      A[1].sh.rotation.x = -0.5 - Math.sin(ph * 1.5) * 0.2; A[1].elbow.rotation.x = -1.1;
    }
    // Suitcase (u.suitcase, set by whoever owns the person): the right hand grips the pull handle. Standing, the
    // case is upright at the right side, arm hanging down to the handle. Walking, the arm reaches back a little and
    // the case rolls behind on its wheels (the travel code tilts it so the handle lands exactly in the hand), with
    // a small sway at the walking rhythm. Talking or on the phone uses the left hand instead.
    u.caseHold = 0;
    if (u.suitcase && ((mode === "stand" && !st.guard && !st.air) || mode === "talk" || mode === "phone")) {
      const mv = Math.min(1, st.move || 0), a = A[1];
      a.sh.rotation.set(lerp(-0.03, 0.4, mv) + Math.sin(ph) * 0.05 * mv, 0, lerp(0.25, 0.2, mv));
      a.elbow.rotation.set(lerp(-0.2, -0.1, mv), 0, 0);
      if (mode === "phone") { A[0].sh.rotation.set(-0.4, 0, -0.35); A[0].elbow.rotation.x = -2.5; u.head.rotation.z = -0.15; }
      else if (mode === "talk") { A[0].sh.rotation.set(-0.5 - Math.sin(ph * 1.5) * 0.2, 0, -0.08); A[0].elbow.rotation.x = -1.1; }
      u.caseHold = 1; u.caseMove = mv;
    }
    // Rain: hold an umbrella up in the left hand (not while fighting, swimming, riding or lying down).
    const calm = (mode === "stand" && !st.guard && !st.air) || mode === "talk" || mode === "phone" || mode === "sit";
    if (P.rain && calm && !u.noUmb) {
      A[0].sh.rotation.set(-0.18, 0, 0.22); A[0].elbow.rotation.set(-2.05, 0, 0);
      u.umbF = P.frame;
    }
  };
  // ----- Reaching (two-bone IK) -----
  // Bends a leg (hip + knee) or an arm (shoulder + elbow) so its end lands on a point, e.g. a foot on a pedal or
  // a hand on the steering wheel. target and pole are in the person's own space (m's local space, metres);
  // pole says which way the knee or elbow should point. end = [y, z] of the foot/hand point in the lower bone's
  // frame. bend +1 for knees (shin swings back), -1 for elbows (forearm swings forward).
  // Call m.updateMatrixWorld(true) once after the base pose, before the first P.ik of that pose.
  const ikRel = new THREE.Matrix4(), ikInv = new THREE.Matrix4(), ikM = new THREE.Matrix4();
  const iH = new THREE.Vector3(), iT = new THREE.Vector3(), iP = new THREE.Vector3(), iU = new THREE.Vector3(), iW = new THREE.Vector3();
  const iK = new THREE.Vector3(), iF = new THREE.Vector3(), iX = new THREE.Vector3(), iY = new THREE.Vector3(), iZ = new THREE.Vector3();
  P.ik = function (m, upper, lower, target, pole, L1, end, bend) {
    ikRel.copy(m.matrixWorld).invert().multiply(upper.parent.matrixWorld);   // parent bone space -> person space
    ikInv.copy(ikRel).invert();
    iT.copy(target).applyMatrix4(ikInv);          // all the work happens in the parent bone's space (bone units)
    iP.copy(pole).transformDirection(ikInv);
    iH.copy(upper.position);
    const L2 = Math.hypot(end[0], end[1]);
    iU.subVectors(iT, iH); let d = iU.length(); iU.divideScalar(d || 1);
    d = Math.min(Math.max(d, Math.abs(L1 - L2) + 1e-3), L1 + L2 - 1e-3);
    const ca = Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))), sa = Math.sqrt(1 - ca * ca);
    iW.copy(iP).addScaledVector(iU, -iP.dot(iU));
    if (iW.lengthSq() < 1e-8) iW.set(0, 0, 1).addScaledVector(iU, -iU.z);
    iW.normalize();
    iK.copy(iH).addScaledVector(iU, L1 * ca).addScaledVector(iW, L1 * sa);   // knee / elbow
    iF.copy(iH).addScaledVector(iU, d);                                       // foot / hand (within reach)
    // Upper bone: its -Y runs down the thigh; the foot sits on its -Z side for knees, +Z for elbows.
    iY.subVectors(iH, iK).normalize();
    iZ.subVectors(iK, iF); iZ.addScaledVector(iY, -iZ.dot(iY)).normalize().multiplyScalar(bend);
    iX.crossVectors(iY, iZ);
    upper.quaternion.setFromRotationMatrix(ikM.makeBasis(iX, iY, iZ));
    // Lower bone: one hinge angle, so the end point (with its small forward offset) lands on the target.
    iF.sub(iK);
    lower.rotation.set(Math.atan2(iF.dot(iZ), iF.dot(iY)) - Math.atan2(end[1], end[0]), 0, 0);
  };
  P.FOOT = [-0.49, 0.08];   // ball of the foot in the knee bone's frame
  P.HEEL = [-0.502, -0.085]; // bottom of the heel (for seated feet: no ankle, so the heel rests and the toes tilt up)
  P.HAND = [-0.31, 0.01];   // palm in the elbow bone's frame
  P.LEG = 0.44; P.ARM = 0.29;

  // Hide small face parts when far away (cheaper).
  P.lod = function (m, dist) {
    // Faces are part of the single body mesh now, so nothing to switch.
  };

  // ----- Crowd: far-away people drawn as instanced meshes, coloured per person -----
  // The torso is one instanced mesh and each leg and arm is its own instanced mesh with its pivot at the hip or
  // shoulder, so the far crowd can swing its legs and arms while walking (6 draw calls for everyone).
  const CROWD_LIMBS = [
    // Legs take the trouser colour, arms the top colour.
    // [name, geometry, vertex shade, pivot x, pivot y, swing sign, swing size]
    ["legL", () => new THREE.CapsuleGeometry(0.075, 0.72, 2, 6).translate(0, -0.42, 0), 0.85, -0.09, 0.92, -1, 0.5],
    ["legR", () => new THREE.CapsuleGeometry(0.075, 0.72, 2, 6).translate(0, -0.42, 0), 0.85, 0.09, 0.92, 1, 0.5],
    ["armL", () => new THREE.CapsuleGeometry(0.05, 0.5, 2, 6).translate(0, -0.27, 0), 1, -0.24, 1.42, 1, 0.42],
    ["armR", () => new THREE.CapsuleGeometry(0.05, 0.5, 2, 6).translate(0, -0.27, 0), 1, 0.24, 1.42, -1, 0.42],
  ];
  const shaded = (g, shade) => { const n = g.toNonIndexed(); n.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 3).fill(shade), 3)); n.deleteAttribute("uv"); return n; };
  P.crowd = function (max) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    const body = new THREE.InstancedMesh(shaded(new THREE.CapsuleGeometry(0.17, 0.42, 3, 8).translate(0, 1.25, 0).scale(1.1, 1, 0.7), 1), mat, max);
    const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 10, 8).scale(0.9, 1.1, 1).translate(0, 1.68, 0), new THREE.MeshStandardMaterial({ roughness: 0.6 }), max);
    const limbs = CROWD_LIMBS.map(([name, geo, shade, px, py, sign, size]) => ({ name, mesh: new THREE.InstancedMesh(shaded(geo(), shade), mat, max), pivot: new THREE.Matrix4().makeTranslation(px, py, 0), sign, size, angle: 0 }));
    const all = [body, head, ...limbs.map(l => l.mesh)];
    const c = new THREE.Color();
    for (const m of all) { m.count = 0; m.frustumCulled = false; for (let i = 0; i < max; i++) m.setColorAt(i, c.set(m === head ? 0xe0ac86 : 0xffffff)); }
    const lm = new THREE.Matrix4(), rot = new THREE.Matrix4();
    return {
      body, head, limbs, all,
      // Place person i: base = their world matrix (position, yaw, scale); swing from their walk phase and amount.
      set(i, base, phase, move, top, skin, pants, umbrella, suitcase) {
        body.setMatrixAt(i, base); head.setMatrixAt(i, base);
        body.setColorAt(i, c.setHex(top)); head.setColorAt(i, c.setHex(skin));
        const sw = Math.sin(phase) * Math.min(1, move);
        for (const l of limbs) {
          l.angle = (umbrella && l.name === "armL") ? -0.4 : (suitcase && l.name === "armR") ? 0.4 * Math.min(1, move) : sw * l.sign * l.size;   // suitcase: arm back to the pull handle
          lm.copy(base).multiply(l.pivot).multiply(rot.makeRotationX(l.angle));
          l.mesh.setMatrixAt(i, lm); l.mesh.setColorAt(i, c.setHex(l.name[0] === "l" ? pants : top));
        }
      },
      finish(count) {
        for (const m of all) { m.count = count; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      },
    };
  };

  // ----- Ducks -----
  P.duck = function () {
    const g = new THREE.Group();
    const bodyM = MC.mat(MC.rand() < 0.5 ? 0x7a5c3e : 0xf1efe8, 0.8);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), bodyM); b.scale.set(0.8, 0.6, 1.25); b.position.y = 0.06; g.add(b);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 6), bodyM); tail.rotation.x = -1.9; tail.position.set(0, 0.12, -0.22); g.add(tail);
    const neckHead = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), MC.mat(MC.rand() < 0.6 ? 0x1f6b3a : 0x7a5c3e, 0.6)); neckHead.position.set(0, 0.25, 0.16); g.add(neckHead);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.1, 6), MC.mat(0xf59f00, 0.5)); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.24, 0.27); g.add(beak);
    [-1, 1].forEach(s => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), MC.mat(0x111111, 0.3)); e.position.set(s * 0.06, 0.27, 0.21); g.add(e); });
    g.userData = { head: neckHead };
    return g;
  };
})();
