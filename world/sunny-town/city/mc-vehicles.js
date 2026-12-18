// Metro City vehicles: car, motorbike and cycle models, driving physics with ramps and air time,
// the showroom and parked vehicles, city traffic, and the airport plane.
// No vehicle can ever leave the map: every move goes through the same border check as the player.
(function () {
  const MC = window.MC; if (!MC.scene) return;   // game not running (age lock / no WebGL)
  const THREE = MC.THREE, W = MC.W, P = MC.People, scene = MC.scene, player = MC.player;
  const { clamp, lerp, damp, wrapAngle, rr } = MC;
  const $ = id => document.getElementById(id);

  // ---------- Vehicle types ----------
  // circles: collision circles along the length [offset, radius]. eye/cam: camera height and distance.
  const DEFS = {
    sedan:     { name: "Saloon car",  car: true, len: 4.6, wid: 1.9, max: 32, acc: 9,  brake: 20, steer: 0.62, grip: 1, eye: 1.4, cam: 6.4, camUp: 1.1, circles: [[1.45, 0.98], [0, 0.98], [-1.45, 0.98]], step: 0.45 },
    sports:    { name: "Sports car",  car: true, len: 4.5, wid: 1.95, max: 46, acc: 15, brake: 26, steer: 0.68, grip: 1.1, eye: 1.25, cam: 6.2, camUp: 1.0, circles: [[1.45, 0.98], [0, 0.98], [-1.45, 0.98]], step: 0.4 },
    suv:       { name: "SUV",         car: true, len: 4.8, wid: 2.0, max: 34, acc: 10, brake: 20, steer: 0.58, grip: 0.95, eye: 1.7, cam: 6.8, camUp: 1.2, circles: [[1.55, 1.02], [0, 1.02], [-1.55, 1.02]], step: 0.55 },
    taxi:      { name: "Taxi",        car: true, len: 4.6, wid: 1.9, max: 30, acc: 9,  brake: 20, steer: 0.62, grip: 1, eye: 1.4, cam: 6.4, camUp: 1.1, circles: [[1.45, 0.98], [0, 0.98], [-1.45, 0.98]], step: 0.45 },
    police:    { name: "Police car",  car: true, len: 4.7, wid: 1.95, max: 40, acc: 13, brake: 24, steer: 0.64, grip: 1.05, eye: 1.4, cam: 6.4, camUp: 1.1, circles: [[1.5, 1.0], [0, 1.0], [-1.5, 1.0]], step: 0.45, locked: true },
    motorbike: { name: "Motorbike",   bike: true, len: 2.1, wid: 0.8, max: 40, acc: 14, brake: 24, steer: 0.95, grip: 1.2, eye: 1.55, cam: 4.3, camUp: 0.8, circles: [[0.6, 0.45], [-0.6, 0.45]], step: 0.4, rider: "ride", seat: [-0.27, 0.87] },
    cycle:     { name: "Bicycle",     bike: true, len: 1.75, wid: 0.6, max: 12, acc: 4.5, brake: 12, steer: 1.25, grip: 1.3, eye: 1.6, cam: 3.9, camUp: 0.7, circles: [[0.45, 0.38], [-0.45, 0.38]], step: 0.35, rider: "pedal", seat: [-0.24, 0.995] },
  };
  MC.VDEFS = DEFS;
  const PAINTS = [0xc0c4c8, 0x18191c, 0xe8e9ea, 0x1d3557, 0x7a1414, 0x5b6066, 0x2f4a3a, 0x9c6b1e, 0x0b5ea8];

  // ---------- Models ----------
  // Shared materials keep draw calls low: every car's small parts (plastic, chrome, plates, interior, calipers)
  // are ONE vertex-coloured "trim" mesh. Only the paint and the tail lights are per car.
  const chrome = MC.mat(0xd0d4d8, 0.15, 1), dark = MC.mat(0x1c1e20, 0.6), tyreM = MC.mat(0x151617, 0.9), rimM = MC.mat(0xb8bcc0, 0.25, 0.9);
  const trimM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35 });
  const rubberM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.05 });
  const alloyM = new THREE.MeshStandardMaterial({ color: 0xc9cdd2, roughness: 0.22, metalness: 0.92, envMapIntensity: 1.3 });
  const alloyDarkM = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.3, metalness: 0.85 });
  // Car glass is fully blacked-out (opaque, glossy so it still shows sky reflections): nobody outside can see the
  // cabin or the driver. Faces point outward and are single-sided, so from the inside camera the glass is culled
  // and the player still sees out clearly.
  const glassM = new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.06, metalness: 0.55, envMapIntensity: 1.6 });
  const visorM = new THREE.MeshStandardMaterial({ color: 0x1a2530, roughness: 0.03, metalness: 0.4, envMapIntensity: 1.8, transparent: true, opacity: 0.55 });
  const headM = MC.mat(0xfffbe8, 0.1, 0, { emissive: 0xfff2c0, emissiveIntensity: 0.6 });
  const tailM = MC.mat(0x8a1010, 0.3, 0, { emissive: 0xff1a10, emissiveIntensity: 0.35 });
  const amberM = MC.mat(0xffa21a, 0.3, 0, { emissive: 0xff9a00, emissiveIntensity: 2.2 });
  // Soft contact shadow under every vehicle (blurred edges, no hard dark box).
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0, map: MC.CarParts.shadowTex, transparent: true, opacity: 0.62, depthWrite: false });
  const BIKE = { motorbike: { grip: [0.55, 1.1, 0.3], peg: [-0.1, 0.36, 0.22] }, cycle: { grip: [0.34, 1.04, 0.24] } };
  const T = { plastic: 0x1b1d20, chrome: 0xd9dde2, plate: 0xf2efe4, plateTxt: 0x1a1a1a, seat: 0x2e2f33, dash: 0x1e1f22, caliperR: 0xc92a2a, caliper: 0x7d8288, disc: 0x8a8f96, rubber: 0x141516, hub: 0x3a3d42, liner: 0x0e0f10 };
  function paintMat(c, fancy) {
    return new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.55, roughness: 0.28, clearcoat: fancy ? 1 : 0.5, clearcoatRoughness: 0.06 });
  }
  // Put a mesh in a group, with an optional vertex colour (for the shared trim / rubber materials).
  function put(parent, geo, mat, x = 0, y = 0, z = 0, vc, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); if (vc !== undefined) m.userData.vc = vc; parent.add(m); return m;
  }
  // A thin bar from point a to point b (pillars, rails, struts).
  function strut(parent, a, b, r, mat, vc) {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    const m = put(parent, new THREE.CylinderGeometry(r, r, len, 6), mat, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, vc);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m;
  }
  // Alloy wheel: rounded tyre with sidewall, multi-spoke alloy face, barrel, brake disc and lug nuts.
  const wheelCache = new Map();
  function wheelGeos(r, w, spokes, style) {
    const key = [r, w, spokes, style].join();
    if (wheelCache.has(key)) return wheelCache.get(key);
    // Tyre (lathe profile, axis along z).
    // Profile across the tyre: sidewall bulge, shoulders and two grooves cut round the tread.
    const ri = r * 0.64, gd = Math.min(0.012, r * 0.03), prof = [[ri, -w / 2], [r * 0.9, -w / 2], [r * 0.975, -w / 2 + 0.02], [r, -w / 2 + 0.05]];
    for (const gz of [-w * 0.17, w * 0.17]) prof.push([r, gz - 0.013], [r - gd, gz - 0.008], [r - gd, gz + 0.008], [r, gz + 0.013]);
    prof.push([r, w / 2 - 0.05], [r * 0.975, w / 2 - 0.02], [r * 0.9, w / 2], [ri, w / 2]);
    const SEG = 28, tyre = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), SEG);
    // Tread blocks: every other segment of the tread face is pushed in a little, so the tread reads as blocks.
    { const tp = tyre.attributes.position, np = prof.length;
      for (let i = 0; i < tp.count; i++) {
        const seg = Math.floor(i / np), k = i % np, x = tp.getX(i), zz = tp.getZ(i), rad = Math.hypot(x, zz);
        if (seg % 2 && prof[k][0] >= r - 1e-6) { const f = (rad - gd * 0.55) / rad; tp.setX(i, x * f); tp.setZ(i, zz * f); }
      } tyre.computeVertexNormals(); }
    tyre.rotateX(Math.PI / 2);
    // Spoke face: a disc with windows cut between the spokes.
    const face = new THREE.Shape(); face.absarc(0, 0, ri * 0.98, 0, Math.PI * 2, false);
    const n = spokes, gap = (Math.PI * 2 / n) * (style === "mesh" ? 0.5 : 0.62);
    for (let k = 0; k < n; k++) {
      const a0 = k / n * Math.PI * 2 + (Math.PI * 2 / n - gap) / 2, a1 = a0 + gap, r0 = ri * 0.3, r1 = ri * 0.86;
      const h = new THREE.Path(); h.absarc(0, 0, r1, a0, a1, false); h.absarc(0, 0, r0, a1, a0, true); face.holes.push(h);
    }
    const faceG = new THREE.ExtrudeGeometry(face, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 1, curveSegments: 4 });
    faceG.translate(0, 0, w * 0.18);
    const barrel = new THREE.CylinderGeometry(ri * 0.99, ri * 0.99, w * 0.85, 22, 1, true).rotateX(Math.PI / 2);
    const capG = new THREE.CylinderGeometry(ri * 0.2, ri * 0.22, 0.05, 14).rotateX(Math.PI / 2).translate(0, 0, w * 0.23);
    const G = { tyre, face: faceG, barrel, cap: capG, disc: new THREE.CylinderGeometry(ri * 0.82, ri * 0.82, 0.025, 20).rotateX(Math.PI / 2).translate(0, 0, -w * 0.05), lug: new THREE.CylinderGeometry(0.012, 0.012, 0.03, 6).rotateX(Math.PI / 2), band: new THREE.RingGeometry(r * 0.8, r * 0.84, 32), lip: new THREE.TorusGeometry(ri * 0.975, Math.max(0.012, r * 0.035), 4, 30).translate(0, 0, w * 0.18 + 0.03) };
    wheelCache.set(key, G); return G;
  }
  const wheelTpl = new Map();
  function wheel(r, w, spokes = 10, style = "split", alloy = alloyM) {
    // Built once per design; every car shares the same merged geometry (low memory).
    const key = [r, w, spokes, style, alloy.uuid].join();
    let tpl = wheelTpl.get(key);
    if (!tpl) { tpl = buildWheel(r, w, spokes, style, alloy); wheelTpl.set(key, tpl); }
    const g = new THREE.Group();
    for (const m of tpl.children) { const k = new THREE.Mesh(m.geometry, m.material); k.castShadow = true; g.add(k); }
    return g;
  }
  function buildWheel(r, w, spokes, style, alloy) {
    const G = wheelGeos(r, w, spokes, style), g = new THREE.Group();
    put(g, G.tyre, rubberM, 0, 0, 0, T.rubber);
    for (const sd of [-1, 1]) put(g, G.band, rubberM, 0, 0, sd * (w / 2 + 0.002), 0x34363a, 0, sd < 0 ? Math.PI : 0, 0);   // sidewall lettering band
    put(g, G.disc, rubberM, 0, 0, 0, T.disc);
    put(g, G.face, alloy); put(g, G.barrel, alloy); put(g, G.cap, alloy); put(g, G.lip, alloy);   // round rim lip
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; put(g, G.lug, alloy, Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2, w * 0.27); }
    MC.joinChildren(g);
    return g;
  }
  // Greenhouse: tapered glass cabin (bottom rectangle -> narrower, shorter top).
  function cabinGeo(xb0, xb1, xt0, xt1, y0, y1, zb, zt) {
    const P = (x, y, z) => [x, y, z];
    const BF = s => P(xb1, y0, s * zb), BR = s => P(xb0, y0, s * zb), TF = s => P(xt1, y1, s * zt), TR = s => P(xt0, y1, s * zt);
    const quads = [[BF(-1), BF(1), TF(1), TF(-1)], [BR(1), BR(-1), TR(-1), TR(1)], [BR(1), TR(1), TF(1), BF(1)], [BF(-1), TF(-1), TR(-1), BR(-1)], [TF(-1), TF(1), TR(1), TR(-1)]];
    const pos = [];
    for (const [a, b, c, d] of quads) pos.push(...a, ...c, ...b, ...a, ...d, ...c);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    return g;
  }
  // ---------- Exterior details (lamps, grille, plates, panel gaps, handles, mirrors, wipers, badges) ----------
  // Built ONCE per car type from rays against that type's body shape (so every part sits exactly on the curved
  // paint), then shared by every car of that type. Everything joins the car's existing meshes: trim (vertex
  // colours), head lamps, tail lamps and paint, so all of this detail adds no draw calls.
  const CP = MC.CarParts;
  const exteriorCache = new Map();
  const probeM = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const taxiSignM = MC.mat(0xfff3c4, 0.35, 0, { emissive: 0xffe08a, emissiveIntensity: 0.25 });
  const policeRed = new THREE.MeshStandardMaterial({ color: 0xff2a2a, roughness: 0.25, emissive: 0xff0000, emissiveIntensity: 1 });
  const policeBlue = new THREE.MeshStandardMaterial({ color: 0x2a5cff, roughness: 0.25, emissive: 0x0038ff, emissiveIntensity: 1 });
  MC.carMats = { headM, tailM, taxiSignM };
  const BADGE = { sedan: "LX", taxi: "LX", sports: "GT", suv: "4X4", police: "LX" };
  const C = { housing: 0x141619, bezel: 0xc4c9cf, seam: 0x09090a, black: 0x0e0f11, grey: 0x2a2d31, amber: 0xe08a1c, refl: 0x8c0d0d,
              white: 0xeef1f4, mirror: 0x9aa6b2, plate: 0xf4f2ea, plateTxt: 0x111111, blueBadge: 0x1d4fa8, livery: 0x1c3f94, stripe: 0xf2c200 };
  function carExterior(kind, d) {
    if (exteriorCache.has(kind)) return exteriorCache.get(kind);
    const { L, Wd, h0, h1, wr, R, xf, xr, xb0, xb1, xt0, xt1, zb, zt, y1, bx } = d;
    const sports = kind === "sports", suv = kind === "suv", police = kind === "police", taxi = kind === "taxi";
    const S = CP.surface(kind, new THREE.Mesh(d.bodyGeo, probeM)), P = new CP.Parts();
    const M4 = () => new THREE.Matrix4(), E = new THREE.Euler(), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
    // A matrix `base` moved by (x, y, z) in its own frame and turned by (rx, ry, rz).
    const loc = (base, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => base.clone().multiply(M4().makeRotationFromEuler(E.set(rx, ry, rz)).setPosition(x, y, z));
    const at = (x, y, z, rx = 0, ry = 0, rz = 0) => M4().makeRotationFromEuler(E.set(rx, ry, rz)).setPosition(x, y, z);
    const box = (w, h, dd) => new THREE.BoxGeometry(w, h, dd);
    // Which way local +x points on a surface frame, relative to the car side sd (+1 outward, -1 inward).
    const outward = (F, sd) => Math.sign(F.elements[2] * sd) || 1;
    // Sample a surface along a line; join neighbours with thin strips (panel gaps, trims, stripes).
    const line = (fn, a, b, step = 0.06) => { const n = Math.max(1, Math.ceil(Math.abs(b - a) / step)), out = []; for (let i = 0; i <= n; i++) out.push(fn(a + (b - a) * i / n)); return out; };
    const _t = new THREE.Vector3(), _n = new THREE.Vector3(), _b = new THREE.Vector3();
    function strip(hits, w = 0.009, col = C.seam, lift = 0.004, slot = "trim") {
      for (let i = 0; i + 1 < hits.length; i++) {
        const a = hits[i], b = hits[i + 1]; if (!a || !b) continue;
        _t.subVectors(b.p, a.p); const len = _t.length(); if (len < 1e-4) continue; _t.divideScalar(len);
        _n.addVectors(a.n, b.n).normalize(); _n.addScaledVector(_t, -_n.dot(_t)).normalize(); _b.crossVectors(_n, _t);
        const m = M4().makeBasis(_t, _b, _n).setPosition((a.p.x + b.p.x) / 2 + _n.x * lift, (a.p.y + b.p.y) / 2 + _n.y * lift, (a.p.z + b.p.z) / 2 + _n.z * lift);
        P.add(slot, new THREE.PlaneGeometry(len + w * 0.6, w), m, slot === "trim" ? col : undefined);
      }
    }
    // A round bar from a to b.
    function rod(a, b, r, col, slot = "trim", seg = 6) {
      const dv = new THREE.Vector3().subVectors(b, a), len = dv.length();
      const m = M4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dv.normalize()), V3(1, 1, 1));
      P.add(slot, new THREE.CylinderGeometry(r, r, len, seg), m, slot === "trim" ? col : undefined);
    }
    // Side hits that went through a wheel arch (and found the far side) don't count.
    const side = (x, y, sd) => { const h = S.side(x, y, sd); return h && Math.abs(h.p.z) > Wd / 2 - 0.14 ? h : null; };
    // Same, but nothing over the wheel arches (for stripes that run past them).
    const sideOffArch = (x, y, sd) => (Math.abs(x - xf) < R + 0.03 || Math.abs(x - xr) < R + 0.03) && y < wr + R + 0.04 ? null : side(x, y, sd);
    const heads = [], tails = [];   // lamp centres for the night glow

    // ----- Front: headlamp clusters (housing, chrome bezel, reflector bowls, projector lenses, LED strip, indicator) -----
    const ly = h1 - (suv ? 0.33 : sports ? 0.3 : 0.31), lh = sports ? 0.1 : 0.125, lw = sports ? 0.4 : 0.42, lz = Wd / 2 - (sports ? 0.32 : 0.34);
    for (const sd of [-1, 1]) {
      const h = S.front(ly, sd * lz); if (!h) continue;
      const F = CP.frame(h, 0.004, true), o = outward(F, sd);
      P.add("trim", CP.plateGeo(lw, lh, 0.04, 0.02), loc(F, 0, 0, -0.012), C.housing);
      P.add("trim", CP.plateGeo(lw + 0.024, lh + 0.024, 0.05, 0.022, [lw - 0.004, lh - 0.004, 0.04]), loc(F, 0, 0, -0.012), C.bezel);
      for (const [px, r] of [[o * lw * 0.24, lh * 0.38], [-o * lw * 0.09, lh * 0.31]]) {
        P.add("trim", new THREE.CircleGeometry(r, 18), loc(F, px, 0.008, 0.0095), C.bezel);                 // chrome reflector bowl
        P.add("trim", new THREE.TorusGeometry(r, 0.0065, 4, 18), loc(F, px, 0.008, 0.01), C.grey);          // bowl rim
        P.add("head", new THREE.SphereGeometry(r * 0.56, 12, 6).scale(1, 1, 0.55), loc(F, px, 0.008, 0.011)); // projector lens
        heads.push(new THREE.Vector3(px, 0.008, 0.02).applyMatrix4(F));
      }
      P.add("head", box(lw * 0.86, 0.017, 0.008), loc(F, 0, -lh / 2 + 0.018, 0.012));                  // LED daytime strip
      P.add("head", box(0.017, lh * 0.66, 0.008), loc(F, o * (lw / 2 - 0.024), -lh * 0.06, 0.012));
      P.add("trim", box(0.055, lh * 0.4, 0.006), loc(F, -o * (lw / 2 - 0.045), lh * 0.2, 0.011), C.amber);  // indicator lens
      P.add(sd > 0 ? "indR" : "indL", box(0.058, lh * 0.42, 0.006), loc(F, -o * (lw / 2 - 0.045), lh * 0.2, 0.0145));
      // Amber side marker on the front corner and a fender repeater behind the front wheel.
      const sm = S.side(L / 2 - 0.17, ly, sd);
      if (sm) { const G = CP.frame(sm, 0.003); P.add("trim", CP.plateGeo(0.07, 0.03, 0.012, 0.005), G, C.amber); }
      const rp = S.side(xf - R * 0.55, Math.min(wr + R + 0.06, h1 - 0.07), sd);
      if (rp) { const G = CP.frame(rp, 0.003); P.add("trim", CP.plateGeo(0.075, 0.026, 0.012, 0.005), G, C.amber); P.add(sd > 0 ? "indR" : "indL", CP.plateGeo(0.077, 0.028, 0.013, 0.004), loc(G, 0, 0, 0.004)); }
    }
    // ----- Grille with chrome surround and badge -----
    const gw = 2 * (lz - lw / 2) - 0.08, gh = suv ? 0.2 : sports ? 0.075 : 0.12, gy = ly - (suv ? 0.03 : 0.005);
    const hg = S.front(gy, 0);
    if (hg) {
      const G = CP.frame(hg, 0.003, true);
      P.add("trim", CP.plateGeo(gw, gh, gh * 0.35, 0.016), loc(G, 0, 0, -0.01), C.black);
      P.add("trim", CP.plateGeo(gw + 0.03, gh + 0.03, gh * 0.4, 0.018, [gw - 0.004, gh - 0.004, gh * 0.33]), loc(G, 0, 0, -0.01), C.bezel);
      if (suv) for (let k = 0; k < 9; k++) P.add("trim", box(0.014, gh * 0.84, 0.008), loc(G, -gw / 2 + (k + 0.5) * gw / 9, 0, 0.008), C.bezel);
      else if (sports) for (let r = 0; r < 2; r++) for (let k = 0; k < 14; k++) P.add("trim", box(0.02, 0.016, 0.004), loc(G, -gw / 2 + (k + 0.5 + r * 0.5) * gw / 14.5, (r - 0.5) * 0.026, 0.008), C.grey);
      else for (let k = -1; k <= 1; k++) P.add("trim", box(gw * 0.94, 0.011, 0.008), loc(G, 0, k * gh * 0.28, 0.008), C.bezel);
      P.add("trim", new THREE.CircleGeometry(sports ? 0.032 : 0.042, 18), loc(G, 0, 0, 0.013), C.bezel);
      P.add("trim", new THREE.CircleGeometry(sports ? 0.024 : 0.032, 18), loc(G, 0, 0, 0.0135), C.blueBadge);
      P.add("trim", CP.textGeo("S", 0.0045), loc(G, 0, 0, 0.014), C.bezel);
    }
    // ----- Lower bumper: side intakes with fog lamps, chin lip, front plate -----
    for (const sd of [-1, 1]) {
      const hi = S.front(h0 + 0.11, sd * (Wd / 2 - 0.42)); if (!hi) continue;
      const F = CP.frame(hi, 0.002, true), o = outward(F, sd);
      P.add("trim", CP.plateGeo(0.32, 0.08, 0.03, 0.012), loc(F, 0, 0, -0.008), C.black);
      for (const y of [-0.016, 0.016]) P.add("trim", box(0.2, 0.008, 0.006), loc(F, -o * 0.05, y, 0.006), C.grey);
      P.add("trim", new THREE.CircleGeometry(0.03, 14), loc(F, o * 0.11, 0, 0.0055), C.bezel);
      P.add("head", new THREE.SphereGeometry(0.022, 10, 6).scale(1, 1, 0.5), loc(F, o * 0.11, 0, 0.006));
    }
    strip(line(z => S.front(h0 + 0.035, z), -(Wd / 2 - 0.3), Wd / 2 - 0.3), 0.045, C.black, 0.003);
    const plateFrame = (hit, upright = true) => {
      const F = CP.frame(hit, 0.002, upright);
      P.add("trim", CP.plateGeo(0.54, 0.145, 0.02, 0.01), loc(F, 0, 0, -0.004), C.black);
      P.add("trim", CP.plateGeo(0.5, 0.12, 0.014, 0.008), loc(F, 0, 0, -0.0005), C.plate);
      P.add("trim", CP.plateGeo(0.494, 0.114, 0.012, 0.0012, [0.482, 0.102, 0.01]), loc(F, 0, 0, 0.0075), C.plateTxt);
      return loc(F, 0, -0.002, 0.008);
    };
    const hpf = S.front(h0 + (sports ? 0.13 : suv ? 0.18 : 0.15), 0), plateF = hpf ? plateFrame(hpf) : null;
    // ----- Bonnet and boot shut lines, scuttle panel under the windscreen -----
    strip(line(z => S.front(h1 - 0.13, z), -(Wd / 2 - 0.24), Wd / 2 - 0.24));
    for (const sd of [-1, 1]) strip(line(x => S.top(x, sd * (Wd / 2 - 0.22)), xb1 + 0.08, L / 2 - 0.16));
    strip(line(z => S.top(xb1 + 0.05, z), -(zb - 0.04), zb - 0.04), 0.06, C.black, 0.004);
    if (!suv) {
      for (const sd of [-1, 1]) strip(line(x => S.top(x, sd * (Wd / 2 - 0.22)), -L / 2 + 0.16, xb0 - 0.06));
      strip(line(z => S.back(h1 - 0.12, z), -(Wd / 2 - 0.22), Wd / 2 - 0.22));
    } else {
      for (const sd of [-1, 1]) strip(line(y => S.back(y, sd * (Wd / 2 - 0.2)), h0 + 0.3, h1 - 0.04));
      strip(line(z => S.back(h0 + 0.3, z), -(Wd / 2 - 0.2), Wd / 2 - 0.2));
    }
    // ----- Sides: door gaps, handles, fuel flap, mirrors, wheel-arch lips -----
    const doors = sports ? [xf - R - 0.04, bx + 0.32] : [xf - R - 0.04, bx, xr + R + 0.06];
    for (const sd of [-1, 1]) {
      for (const x of doors) strip(line(y => S.side(x, y, sd), h0 + 0.1, h1 - 0.015));
      strip(line(x => side(x, h0 + 0.1, sd), doors[doors.length - 1], doors[0]));
      for (let k = 1; k < doors.length; k++) {
        const hh = S.side(doors[k] + 0.15, h1 - 0.1, sd); if (!hh) continue;
        const F = CP.frame(hh, 0.001);
        P.add("trim", CP.plateGeo(0.18, 0.05, 0.022, 0.002), F, C.black);                     // handle recess
        P.add("trim", CP.plateGeo(0.15, 0.028, 0.014, 0.014), loc(F, 0, 0.002, 0.001), d.chrome); // chrome pull
      }
      if (sd < 0) {
        const ff = S.side(xr + 0.02, Math.min(wr + R + 0.13, h1 - 0.09), sd);
        if (ff) P.add("trim", CP.plateGeo(0.13, 0.13, 0.03, 0.0015, [0.114, 0.114, 0.024]), CP.frame(ff, 0.003), C.seam);   // fuel flap
      }
      // Wheel-arch lips (chunky black cladding on the SUV).
      for (const x of [xf, xr]) {
        const ah = S.side(x, wr + R * 0.96, sd); if (!ah) continue;
        P.add("trim", new THREE.TorusGeometry(R + (suv ? 0.03 : 0.008), suv ? 0.04 : 0.014, 4, 16, Math.PI), at(x, wr, ah.p.z - sd * (suv ? 0.0 : 0.02)), suv ? C.black : 0x16171a);
      }
      // Wing mirror: arm, painted shell, glass and an indicator strip.
      const mx = xb1 - 0.14, my = h1 + 0.09, mz = sd * (Wd / 2 + 0.11);
      rod(V3(xb1 - 0.06, h1 + 0.03, sd * (zb - 0.01)), V3(mx + 0.02, my - 0.02, mz - sd * 0.05), 0.016, C.black);
      P.add("paint", new THREE.SphereGeometry(0.09, 12, 8, 0, Math.PI * 2, 0, Math.PI).scale(0.75, 0.68, 1.15), at(mx, my, mz));
      P.add("trim", CP.plateGeo(0.19, 0.105, 0.04, 0.006), at(mx - 0.012, my, mz, 0, -Math.PI / 2, 0), C.black);
      P.add("trim", CP.plateGeo(0.175, 0.09, 0.035, 0.004), at(mx - 0.016, my, mz, 0, -Math.PI / 2, 0), C.mirror);
      P.add(sd > 0 ? "indR" : "indL", box(0.03, 0.014, 0.13), at(mx + 0.035, my - 0.045, mz));
      P.add("trim", box(0.028, 0.012, 0.125), at(mx + 0.034, my - 0.044, mz), C.amber);
      // Rubber seal along the roof edge.
      rod(V3(xt0 + 0.02, y1 + 0.002, sd * (zt + 0.012)), V3(xt1 - 0.02, y1 + 0.002, sd * (zt + 0.012)), 0.012, C.black);
    }
    // ----- Rear: tail-lamp clusters (lens, LED bar, reverse lamp, indicator), third brake light, plate, badge -----
    const ty = h1 - (suv ? 0.33 : sports ? 0.28 : 0.3), th = sports ? 0.1 : 0.13, tw = sports ? 0.44 : 0.4, tz = Wd / 2 - 0.3;
    for (const sd of [-1, 1]) {
      const h = S.back(ty, sd * tz); if (!h) continue;
      const F = CP.frame(h, 0.004, true), o = outward(F, sd);
      P.add("trim", CP.plateGeo(tw, th, 0.035, 0.02), loc(F, 0, 0, -0.012), C.housing);
      P.add("trim", CP.plateGeo(tw + 0.02, th + 0.02, 0.04, 0.021, [tw - 0.004, th - 0.004, 0.032]), loc(F, 0, 0, -0.012), C.grey);
      P.add("tail", CP.plateGeo(tw - 0.03, th * 0.5, 0.03, 0.006), loc(F, 0, th * 0.16, 0.006));
      P.add("tail", box(tw * 0.9, 0.012, 0.006), loc(F, 0, th * 0.44 - 0.01, 0.011));
      P.add("trim", box(tw - 0.03, 0.006, 0.004), loc(F, 0, -th * 0.12, 0.009), C.bezel);
      P.add("trim", CP.plateGeo(tw * 0.4, th * 0.24, 0.012, 0.006), loc(F, -o * tw * 0.24, -th * 0.3, 0.006), C.white);   // reverse lamp
      P.add("trim", CP.plateGeo(tw * 0.4, th * 0.24, 0.012, 0.006), loc(F, o * tw * 0.24, -th * 0.3, 0.006), C.amber);   // indicator
      P.add(sd > 0 ? "indR" : "indL", CP.plateGeo(tw * 0.41, th * 0.25, 0.012, 0.004), loc(F, o * tw * 0.24, -th * 0.3, 0.01));
      tails.push(new THREE.Vector3(0, th * 0.16, 0.02).applyMatrix4(F));
      const rm = S.side(-L / 2 + 0.17, ty, sd);
      if (rm) P.add("tail", CP.plateGeo(0.08, 0.03, 0.012, 0.005), CP.frame(rm, 0.003));                         // red side marker
      const rf = S.back(h0 + 0.12, sd * (Wd / 2 - 0.26));
      if (rf) P.add("trim", CP.plateGeo(0.11, 0.026, 0.012, 0.004), CP.frame(rf, 0.002, true), C.refl);         // bumper reflector
    }
    if (sports) strip(line(z => S.back(ty + th * 0.44 - 0.01, z), -(tz - tw / 2 - 0.01), tz - tw / 2 - 0.01), 0.016, 0, 0.007, "tail");   // full-width light bar
    {
      // Third brake light at the top of the rear window.
      const ux = xt0 - xb0, uy = y1 - h1, ul = Math.hypot(ux, uy), f = 0.9;
      const hit = { p: V3(xb0 + ux * f, h1 - 0.02 + uy * f, 0), n: V3(-uy / ul, ux / ul, 0) };
      const F = CP.frame(hit, 0.006);
      P.add("trim", CP.plateGeo(0.34, 0.035, 0.012, 0.008), F, C.black);
      P.add("tail", box(0.3, 0.016, 0.004), loc(F, 0, 0, 0.009));
      if (suv) {   // rear wiper
        const a = V3(xb0 + ux * 0.12, h1 + uy * 0.12, 0.05).addScaledVector(hit.n, 0.012), b = a.clone().add(V3(ux * 0.45 / ul, uy * 0.45 / ul, -0.35));
        rod(a, b, 0.008, C.black); P.add("trim", new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10), loc(F, 0.05, -ul * 0.78, -0.002, Math.PI / 2, 0, 0), C.black);
      }
    }
    const hpb = S.back(h1 - (suv ? 0.5 : sports ? 0.45 : 0.45), 0), plateB = hpb ? plateFrame(hpb) : null;
    if (hpb) {
      const F = CP.frame(hpb, 0.002, true);
      P.add("head", box(0.07, 0.008, 0.008), loc(F, 0, 0.082, 0.004));                                // plate lamp
      const hb = S.back(ty - 0.02, 0);
      if (hb) { const G = CP.frame(hb, 0.003, true);
        P.add("trim", CP.textGeo(BADGE[kind], 0.0065), loc(G, 0.12, 0, 0.002), d.chrome);
        P.add("trim", new THREE.CircleGeometry(0.035, 16), loc(G, -0.06, 0, 0.002), d.chrome);
        P.add("trim", new THREE.CircleGeometry(0.026, 16), loc(G, -0.06, 0, 0.0025), C.blueBadge); }
    }
    strip(line(z => S.back(h0 + 0.045, z), -(Wd / 2 - 0.26), Wd / 2 - 0.26), 0.06, C.black, 0.003);       // diffuser
    // Exhaust tips: chrome pipe with a dark inside.
    for (const z of sports ? [-0.52, -0.38, 0.38, 0.52] : suv ? [-0.5, -0.36] : [-0.45]) {
      const he = S.back(h0 + 0.075, z); if (!he) continue;
      const x = he.p.x - 0.03, r = sports ? 0.032 : 0.036;
      P.add("trim", new THREE.CylinderGeometry(r, r, 0.12, 14, 1, true).rotateZ(Math.PI / 2), at(x, h0 + 0.065, z), d.chrome);
      P.add("trim", new THREE.CircleGeometry(r * 0.92, 14), at(x - 0.035, h0 + 0.065, z, 0, -Math.PI / 2, 0), 0x050505);
    }
    // ----- Windscreen wipers and a shark-fin aerial -----
    {
      const ux = xt1 - xb1, uy = y1 - h1 + 0.02, ul = Math.hypot(ux, uy), u = V3(ux / ul, uy / ul, 0), n = V3(uy / ul, -ux / ul, 0);
      for (const z0 of [-zb + 0.3, 0.06]) {
        const a = V3(xb1 + u.x * 0.04, h1 - 0.02 + u.y * 0.04, z0).addScaledVector(n, 0.014), dir = V3(u.x * 0.14, u.y * 0.14, 1).normalize();
        const b = a.clone().addScaledVector(dir, 0.6);
        rod(a, b, 0.007, C.black);
        rod(a.clone().addScaledVector(dir, 0.08).addScaledVector(n, 0.007), b.clone().addScaledVector(n, 0.007), 0.0075, 0x1a1b1d);
        P.add("trim", new THREE.CylinderGeometry(0.02, 0.022, 0.02, 10), M4().compose(a, new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), n), V3(1, 1, 1)), C.black);   // pivot cap
      }
      if (!taxi && !police) {
        const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(0.2, 0); fin.quadraticCurveTo(0.08, 0.02, 0.03, 0.065); fin.quadraticCurveTo(0, 0.06, 0, 0);
        const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.045, bevelEnabled: false, curveSegments: 4 }); fg.translate(0, 0, -0.0225);
        P.add("trim", fg, at(xt0 + 0.04, y1 + 0.035, 0), C.black);
      }
    }
    // ----- Roof: SUV cross bars, taxi sign, police light bar and livery -----
    if (suv) for (const x of [xt0 + 0.35, xt1 - 0.3]) rod(V3(x, y1 + 0.1, -(zt - 0.05)), V3(x, y1 + 0.1, zt - 0.05), 0.016, C.black);
    if (taxi) {
      const sx = (xt0 + xt1) / 2, sy = y1 + 0.07;
      P.add("trim", box(0.26, 0.035, 0.62), at(sx, y1 + 0.05, 0), C.black);
      const tr = new THREE.Shape(); tr.moveTo(-0.12, 0); tr.lineTo(0.12, 0); tr.lineTo(0.08, 0.16); tr.lineTo(-0.08, 0.16); tr.lineTo(-0.12, 0);
      const tg = new THREE.ExtrudeGeometry(tr, { depth: 0.56, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 }); tg.translate(0, 0, -0.28);
      P.add("taxi", tg, at(sx, sy, 0));
      for (const s of [1, -1]) {
        const len = Math.hypot(0.04, 0.16), hit = { p: V3(sx + s * 0.1 + s * 0.012, sy + 0.08, 0), n: V3(s * 0.16 / len, 0.04 / len, 0) };
        P.add("trim", CP.textGeo("TAXI", 0.0145), CP.frame(hit, 0.004), C.plateTxt);
      }
    }
    if (police) {
      const px = (xt0 + xt1) / 2, py = y1 + 0.085;
      P.add("trim", box(0.27, 0.045, 1.24), at(px, py - 0.045, 0), C.black);
      for (const z of [-0.45, 0.45]) P.add("trim", box(0.08, 0.05, 0.06), at(px, y1 + 0.02, z), C.black);
      for (const [z, slot] of [[-0.46, "red"], [-0.23, "red"], [0.23, "blue"], [0.46, "blue"]]) {
        P.add(slot, box(0.23, 0.09, 0.215), at(px, py + 0.02, z));
        P.add("trim", box(0.235, 0.094, 0.012), at(px, py + 0.02, z + (z < 0 ? -1 : 1) * 0.113), C.black);
      }
      P.add("trim", box(0.22, 0.085, 0.24), at(px, py + 0.02, 0), C.white);
      for (const z of [-0.05, 0.05]) P.add("head", box(0.01, 0.035, 0.07), at(px + 0.116, py + 0.02, z));   // take-down lamps
      // A-pillar spotlight on the driver's side.
      P.add("trim", new THREE.CylinderGeometry(0.04, 0.045, 0.1, 12).rotateZ(Math.PI / 2), at(xb1 - 0.03, h1 + 0.1, zb + 0.07), d.chrome);
      P.add("head", new THREE.CircleGeometry(0.036, 12), at(xb1 + 0.021, h1 + 0.1, zb + 0.07, 0, Math.PI / 2, 0));
      // Livery: blue band with yellow pin stripes and POLICE on the front doors.
      const yb = (h0 + h1) / 2 + 0.04;
      for (const sd of [-1, 1]) {
        // The band is several thin rows, each following the body, so it hugs the curved door skin.
        for (let r = 0; r < 4; r++) strip(line(x => sideOffArch(x, yb - 0.06 + r * 0.04, sd), -L / 2 + 0.22, L / 2 - 0.24, 0.04), 0.044, C.livery, 0.011);
        for (const dy of [-0.088, 0.088]) strip(line(x => sideOffArch(x, yb + dy, sd), -L / 2 + 0.22, L / 2 - 0.24, 0.04), 0.016, C.stripe, 0.012);
        // POLICE on the front doors, one letter at a time so each sits on the skin.
        const word = "POLICE", px = 0.014, xc = (doors[0] + doors[1]) / 2;
        for (let i = 0; i < word.length; i++) {
          const ht = side(xc + sd * (i - (word.length - 1) / 2) * 6 * px, yb, sd);
          if (ht) P.add("trim", CP.textGeo(word[i], px), CP.frame(ht, 0.016), C.white);
        }
      }
      const hbn = S.back(h1 - 0.2, 0); if (hbn) P.add("trim", CP.textGeo("POLICE", 0.009), CP.frame(hbn, 0.004, true), C.livery);
    }
    const out = { geos: P.build(), plateF, plateB, heads, tails };
    exteriorCache.set(kind, out); return out;
  }
  // Extruded body shell per car type, with its flat side panels finely split so the sculpt below curves them
  // smoothly. Built once per type and copied for each car (the sculpt is the same for every car of a type).
  const shellCache = new Map();
  function bodyShape(kind, s, Wd) {
    if (!shellCache.has(kind)) {
      const g = new THREE.ExtrudeGeometry(s, { depth: Wd - 0.16, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 3, curveSegments: 10 });
      g.translate(0, 0, -(Wd - 0.16) / 2);
      shellCache.set(kind, CP.refinePanels(g, 0.4)); g.dispose();
    }
    return shellCache.get(kind).clone();
  }
  function makeCar(kind, color) {
    const d = DEFS[kind], g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const L = d.len, Wd = d.wid, sports = kind === "sports", suv = kind === "suv", police = kind === "police";
    let seat = null;                                  // driver seat geometry (set with the interior below)
    const paint = paintMat(color, MC.Q.fancy || sports);
    const tail = tailM.clone();                       // own tail-light material so brake lights can glow
    const h0 = suv ? 0.42 : sports ? 0.25 : 0.32, h1 = suv ? 1.15 : sports ? 0.82 : 0.95;
    const wr = suv ? 0.42 : sports ? 0.35 : 0.36, R = wr + 0.07;
    const xf = L * 0.32, xr = -L * 0.31;
    // Side profile with wheel arches cut out, extruded across the width with rounded edges.
    const s = new THREE.Shape();
    s.moveTo(-L / 2, h0);
    s.lineTo(xr - R, h0); s.lineTo(xr - R, wr); s.absarc(xr, wr, R, Math.PI, 0, true); s.lineTo(xr + R, h0);
    s.lineTo(xf - R, h0); s.lineTo(xf - R, wr); s.absarc(xf, wr, R, Math.PI, 0, true); s.lineTo(xf + R, h0);
    s.lineTo(L / 2 - 0.15, h0); s.quadraticCurveTo(L / 2, h0, L / 2, h0 + 0.18);
    s.lineTo(L / 2, h1 - 0.25); s.quadraticCurveTo(L / 2 - 0.05, h1 - (sports ? 0.15 : 0.1), L / 2 - 0.4, h1 - 0.05);
    s.quadraticCurveTo(L * 0.25, h1 + 0.02, L * 0.15, h1); s.lineTo(-L * 0.32, h1);
    s.quadraticCurveTo(-L / 2 + 0.1, h1 - 0.02, -L / 2, h1 - 0.2); s.lineTo(-L / 2, h0);
    const bodyGeo = bodyShape(kind, s, Wd);
    // Sculpt: rounder corners at the nose and tail, and sides that lean in towards the top.
    const bp = bodyGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const xn = bp.getX(i) / (L / 2), yn = clamp((bp.getY(i) - h0) / (h1 - h0), 0, 1);
      const low = Math.max(0, 0.3 - yn) / 0.3;   // tuck the sills in under the doors so the body isn't a slab
      bp.setZ(i, bp.getZ(i) * (1 - 0.11 * xn ** 4 * Math.abs(xn)) * (1 - 0.07 * yn * yn) * (1 - 0.05 * low * low));
    }
    CP.smoothNormals(bodyGeo, 55);
    put(body, bodyGeo, paint);
    // Glass cabin + roof + pillars.
    const cl = suv ? L * 0.62 : sports ? L * 0.45 : L * 0.54, cx = suv ? -L * 0.05 : -L * 0.06, ch = suv ? 0.62 : sports ? 0.45 : 0.52;
    const xb0 = cx - cl / 2, xb1 = cx + cl / 2, xt1 = xb1 - (sports ? 0.6 : 0.45), xt0 = xb0 + (suv ? 0.1 : sports ? 0.5 : 0.32);
    const zb = Wd / 2 - 0.12, zt = Wd / 2 - 0.24, y1 = h1 + ch;
    put(body, cabinGeo(xb0, xb1, xt0, xt1, h1 - 0.02, y1, zb, zt), glassM);
    const roof = put(body, new THREE.BoxGeometry(xt1 - xt0 + 0.08, 0.06, zt * 2 + 0.07), paint, (xt0 + xt1) / 2, y1 + 0.01, 0);
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    for (const sd of [-1, 1]) {
      strut(body, V(xb1, h1, sd * zb), V(xt1, y1, sd * zt), 0.035, paint);                  // A pillar
      strut(body, V(xb0, h1, sd * zb), V(xt0, y1, sd * zt), suv ? 0.05 : 0.06, paint);     // C pillar
      const bx = (xb0 + xb1) / 2 + 0.05;
      strut(body, V(bx, h1, sd * zb), V(bx + (xt0 + xt1 - xb0 - xb1) / 4, y1, sd * zt), 0.03, trimM, T.plastic);   // B pillar
      strut(body, V(xb0 + 0.05, h1 + 0.005, sd * zb), V(xb1 - 0.05, h1 + 0.005, sd * zb), 0.018, trimM, T.chrome); // window chrome line
      // Side skirt.
      put(body, new THREE.BoxGeometry(xf - xr - 2 * R - 0.1, 0.09, 0.05), trimM, (xf + xr) / 2, h0 + 0.03, sd * (Wd / 2 - 0.04), T.plastic);
      // Calipers behind the spokes (red on the sports car).
      for (const x of [xf, xr]) put(body, new THREE.BoxGeometry(0.14, 0.1, 0.06), trimM, x - 0.1, wr + 0.09, sd * (Wd / 2 - 0.2), sports ? T.caliperR : T.caliper);
    }
    // Exterior details for this car type (lamps, grille, plates, gaps, handles, mirrors, wipers, badges...).
    const X = carExterior(kind, { L, Wd, h0, h1, wr, R, xf, xr, xb0, xb1, xt0, xt1, zb, zt, y1, bx: (xb0 + xb1) / 2 + 0.05, chrome: T.chrome, bodyGeo });
    put(body, X.geos.trim, trimM); put(body, X.geos.head, headM); put(body, X.geos.tail, tail); put(body, X.geos.paint, paint);
    if (X.geos.taxi) put(body, X.geos.taxi, taxiSignM);
    if (X.geos.red) { put(body, X.geos.red, policeRed); put(body, X.geos.blue, policeBlue); }
    // Number plates: random readable registration, the same on the front and the back.
    const reg = CP.plateText();
    for (const F of [X.plateF, X.plateB]) if (F) { const m = put(body, CP.textGeo(reg, 0.0082), trimM, 0, 0, 0, T.plateTxt); m.matrix.copy(F); m.matrix.decompose(m.position, m.quaternion, m.scale); }
    // Indicators (blink when traffic turns): amber overlays on the lamp clusters, mirrors and repeaters, one group per side.
    const ind = ["indL", "indR"].map(k => {
      const grp = new THREE.Group(); body.add(grp); grp.visible = false; grp.userData.keep = true;
      if (X.geos[k]) put(grp, X.geos[k].clone(), amberM);
      return grp;
    });
    if (sports) {
      put(body, new THREE.BoxGeometry(0.32, 0.035, Wd * 0.92), trimM, -L / 2 + 0.2, h1 + 0.2, 0, T.plastic);
      for (const z of [-0.5, 0.5]) put(body, new THREE.BoxGeometry(0.08, 0.2, 0.04), trimM, -L / 2 + 0.24, h1 + 0.09, z, T.plastic);
      for (let k = 0; k < 4; k++) put(body, new THREE.BoxGeometry(0.2, 0.08, 0.02), trimM, -L / 2 - 0.03, h0 + 0.05, -0.3 + k * 0.2, T.plastic, 0, Math.PI / 2, 0);   // diffuser fins
      for (const sd of [-1, 1]) put(body, new THREE.BoxGeometry(0.4, 0.12, 0.02), trimM, xr + R + 0.35, h0 + 0.22, sd * (Wd / 2 - 0.03), T.plastic);    // side intakes
    }
    if (suv) for (const sd of [-1, 1]) {
      strut(body, V(xt0 + 0.05, y1 + 0.08, sd * (zt - 0.05)), V(xt1 - 0.05, y1 + 0.08, sd * (zt - 0.05)), 0.02, trimM, T.chrome);   // roof rails
      for (const x of [xt0 + 0.1, xt1 - 0.1]) put(body, new THREE.BoxGeometry(0.05, 0.08, 0.04), trimM, x, y1 + 0.05, sd * (zt - 0.05), T.plastic);
    }
    // Interior seen through the glass (right-hand drive, we drive on the left). Everything here joins the
    // car's single vertex-coloured trim mesh, so a richer cabin costs no extra draw calls.
    {
      const seatC = sports ? 0x7a1f1f : suv ? 0x8a6a4a : T.seat, seatC2 = sports ? 0x1a1a1a : suv ? 0x5e4630 : 0x1f2023, stitch = sports ? 0xd9d9d9 : 0x55575c;
      const box = (w, h, d, x, y, z, c, rx = 0, ry = 0, rz = 0) => put(body, new THREE.BoxGeometry(w, h, d), trimM, x, y, z, c, rx, ry, rz);
      // Seats are built around the driver: the cushion sits low inside the body (well under the window line) and
      // the backrest leans back far enough that the tallest driver's head stays under the roof.
      // (Hips rest 0.09 m above the cushion; the top of the head is 0.93 m up the spine; tallest driver is 1.03x.)
      const floorY = h0 + 0.05, recline = sports ? 0.62 : 0.28, cr = Math.cos(recline), sr = Math.sin(recline);
      const seatTop = clamp(y1 - 0.035 - 1.03 * (0.09 + 0.93 * cr), floorY + 0.06, floorY + 0.3);
      const hipX = cx + (sports ? 0.12 : 0.04), hipY = seatTop + 0.09, sx = hipX + 0.16, sy = seatTop - 0.05;
      // Points along the backrest: t metres up the spine line, o metres behind it.
      const back = (t, o) => [hipX - sr * t - cr * o, hipY + cr * t - sr * o];
      const tB = 0.33 + (seatTop - 0.02 - hipY + 0.16 * sr) / cr;   // backrest centre (0.66 long, bottom at the cushion)
      // Front seats: cushion with side bolsters, backrest with bolsters and a centre stitch stripe, headrest on posts.
      for (const sd of [-1, 1]) {
        const z = sd * 0.4;
        box(0.46, 0.1, 0.46, sx, sy, z, seatC);
        for (const b of [-1, 1]) box(0.44, 0.07, 0.07, sx, sy + 0.06, z + b * 0.21, seatC2);
        const [bx, by] = back(tB, 0.16), [ex, ey] = back(tB, 0.13);
        box(0.09, 0.66, 0.46, bx, by, z, seatC, 0, 0, recline);
        box(0.095, 0.6, 0.08, bx + 0.003, by, z, stitch, 0, 0, recline);                       // stripe down the middle
        for (const b of [-1, 1]) box(0.12, 0.6, 0.07, ex, ey, z + b * 0.21, seatC2, 0, 0, recline);
        const [px, py] = back(tB + 0.38, 0.17), [hx, hy] = back(0.7, 0.18);
        for (const b of [-1, 1]) box(0.015, 0.08, 0.015, px, py, z + b * 0.07, 0xb0b4b8, 0, 0, recline);
        box(0.09, 0.13, 0.26, hx, hy, z, seatC2, 0, 0, recline);                                 // head rest
      }
      // Centre console between the seats with a gear lever and cup holders.
      box(0.62, 0.2, 0.2, sx + 0.12, sy + 0.04, 0, 0x16171a);
      box(0.03, 0.12, 0.03, sx + 0.3, sy + 0.2, 0, 0x2a2b2e); box(0.06, 0.05, 0.06, sx + 0.3, sy + 0.28, 0, 0x0e0e10);
      for (const o of [-0.05, 0.05]) box(0.06, 0.012, 0.06, sx - 0.05, sy + 0.145, o, 0x050506);
      // Rear bench with three head rests (not in the two-seater sports car).
      if (!sports) {
        box(0.5, 0.12, Wd - 0.38, cx - 0.62, sy, 0, seatC);
        box(0.12, 0.56, Wd - 0.4, cx - 0.88 - 0.28 * sr, seatTop + 0.26 * cr, 0, seatC, 0, 0, recline);
        for (const z of [-0.45, 0, 0.45]) box(0.09, 0.12, 0.24, cx - 0.92 - 0.62 * sr, seatTop + 0.62 * cr, z, seatC2, 0, 0, recline);
      }
      // Dashboard: soft top, darker lower part, instrument hood with two gauges, centre screen and air vents.
      const dx = xb1 - 0.22;
      box(0.36, 0.08, Wd - 0.28, dx, h1 + 0.12, 0, 0x2b2c30);
      box(0.3, 0.24, Wd - 0.3, dx + 0.02, h1 - 0.03, 0, T.dash);
      box(0.12, 0.11, 0.4, dx - 0.14, h1 + 0.19, 0.4, 0x141517, 0, 0, -0.35);                // hood over the gauges
      for (const o of [-0.08, 0.08]) {
        put(body, new THREE.CylinderGeometry(0.055, 0.055, 0.01, 14).rotateZ(Math.PI / 2 - 0.35), trimM, dx - 0.19, h1 + 0.16, 0.4 + o, 0xe8ecef);   // gauge faces
        put(body, new THREE.TorusGeometry(0.058, 0.007, 4, 14).rotateY(Math.PI / 2).rotateZ(-0.35), trimM, dx - 0.195, h1 + 0.16, 0.4 + o, 0xc0c4c8);
        box(0.004, 0.045, 0.006, dx - 0.198, h1 + 0.165, 0.4 + o, 0xe03131, 0, 0, -0.35 + (o > 0 ? 0.9 : -0.6));   // needles
      }
      box(0.02, 0.16, 0.26, dx - 0.17, h1 + 0.13, 0, 0x6fb6ff, 0, 0, -0.25);                 // centre touch screen
      box(0.025, 0.17, 0.28, dx - 0.16, h1 + 0.13, 0, 0x0b0c0e, 0, 0, -0.25);
      for (const z of [-0.62, -0.12, 0.12, 0.62]) for (let k = 0; k < 3; k++) box(0.012, 0.012, 0.11, dx - 0.16, h1 + 0.03 + k * 0.025, z, 0x3a3c40);
      // Steering wheel: rim, three spokes and a hub, tilted towards the driver, within easy reach of the seat.
      const shX = hipX - 0.52 * sr, shY = hipY + 0.52 * cr;
      const wx = Math.min(xb1 - 0.46, shX + 0.46), wy = Math.max(h1 + 0.06, shY - 0.14), tilt = 0.45;
      const wheelG = new THREE.Group(); wheelG.position.set(wx, wy, 0.4); wheelG.rotation.set(0, Math.PI / 2, tilt); body.add(wheelG);
      put(wheelG, new THREE.TorusGeometry(0.17, 0.024, 6, 20), trimM, 0, 0, 0, 0x121315);
      put(wheelG, new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12).rotateX(Math.PI / 2), trimM, 0, 0, 0, 0x1c1d20);
      for (const a of [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6]) put(wheelG, new THREE.BoxGeometry(0.15, 0.025, 0.02), trimM, Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0, 0x2a2b2e, 0, 0, a);
      // Move the wheel's parts straight into the body so they join the single trim mesh too.
      wheelG.updateMatrix();
      for (const m of [...wheelG.children]) { m.updateMatrix(); m.matrix.premultiply(wheelG.matrix); m.matrix.decompose(m.position, m.quaternion, m.scale); body.add(m); }
      body.remove(wheelG);
      strut(body, V(wx + 0.02, wy - 0.01, 0.4), V(xb1 - 0.3, h1 + 0.02, 0.4), 0.024, trimM, 0x1c1d20);   // steering column into the dash
      seat = { x: hipX, top: seatTop, floor: floorY, recline, footMax: xb1 - 0.22, wheel: [wx - 0.03, wy + 0.03, 0.4],
               eye: [hipX - 0.76 * sr + 0.09, Math.min(y1 - 0.12, hipY + 0.79 * cr)] };
      // Door cards with armrests and handles, carpet, pedals and a rear-view mirror.
      for (const sd of [-1, 1]) {
        box(cl * 0.85, 0.32, 0.03, cx, h1 - 0.05, sd * (zb - 0.03), seatC2);
        box(cl * 0.5, 0.04, 0.08, cx + 0.05, h1 + 0.05, sd * (zb - 0.07), seatC);
        box(0.08, 0.025, 0.02, cx + 0.32, h1 + 0.13, sd * (zb - 0.05), 0xb0b4b8);
      }
      box(cl * 0.95, 0.02, Wd - 0.3, cx, floorY - 0.01, 0, 0x1a1b1d);
      for (const o of [0.32, 0.44, 0.52]) box(0.02, 0.07, 0.05, xb1 - 0.32, floorY + 0.06, o, 0x8a8f96, 0, 0, 0.4);
      box(0.03, 0.05, 0.16, xt1 - 0.06, y1 - 0.08, 0, 0x101113); box(0.01, 0.04, 0.14, xt1 - 0.08, y1 - 0.08, 0, 0xa9b4bf);
    }
    if (kind === "taxi") for (const sd of [-1, 1]) for (let k = 0; k < 8; k++) put(body, new THREE.BoxGeometry(0.1, 0.05, 0.01), trimM, xr + R + 0.2 + k * 0.2, (h0 + h1) / 2 + 0.06 + (k % 2) * 0.05, sd * (Wd / 2 - 0.005), 0x111111);   // checker strip
    let lights = null;
    if (police) {
      lights = { red: policeRed, blue: policeBlue };
      // Push bar on the nose.
      for (const sd of [-1, 1]) strut(body, V(L / 2 + 0.15, h0 + 0.05, sd * 0.35), V(L / 2 + 0.15, h0 + 0.42, sd * 0.35), 0.025, trimM, T.plastic);
      strut(body, V(L / 2 + 0.15, h0 + 0.3, -0.4), V(L / 2 + 0.15, h0 + 0.3, 0.4), 0.025, trimM, T.plastic);
    }
    // Wheels with dark arch liners.
    const wheels = [];
    for (const [x, z] of [[xf, Wd / 2 - 0.2], [xf, -Wd / 2 + 0.2], [xr, Wd / 2 - 0.2], [xr, -Wd / 2 + 0.2]]) {
      const w = wheel(wr, sports ? 0.28 : 0.25, sports ? 5 : suv ? 6 : 10, sports ? "mesh" : "split", sports || police ? alloyDarkM : alloyM);
      w.position.set(x, wr, z); if (z < 0) w.rotation.y = Math.PI; body.add(w); wheels.push(w);
    }
    for (const x of [xf, xr]) put(body, new THREE.CylinderGeometry(R - 0.01, R - 0.01, Wd - 0.12, 16, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), trimM, x, wr, 0, T.liner).material.side = THREE.DoubleSide;
    trimM.side = THREE.DoubleSide;
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(L * 1.3, Wd * 1.6).rotateX(-Math.PI / 2), shadowMat); sh.position.y = 0.03; g.add(sh);
    for (const w of wheels) w.userData.keep = true;
    MC.joinChildren(body);
    // The trim mesh (cabin, small exterior details) is hidden on far-away vehicles: only a few pixels there.
    const trimMesh = body.children.find(m => m.isMesh && m.material === trimM);
    // Models are built facing +x; turn the body so +z is forward like everything else.
    body.rotation.y = -Math.PI / 2;
    // Lamp centres in the vehicle's frame (the body is turned -90 degrees: body x -> +z, body z -> -x), for the night glow.
    const toMesh = p => new THREE.Vector3(-p.z, p.y - 0.05, p.x);
    g.userData = { body, wheels, wr, lights, shadow: sh, tail, ind, paint, trimMesh, lamps: { heads: X.heads.map(toMesh), tails: X.tails.map(toMesh) }, door: { h0, h1, xf: xf - R - 0.04, xb: -L * 0.06, z: Wd / 2 - 0.01, cab: suv ? 0.5 : sports ? 0.36 : 0.44, seatX: seat.x, seat, roof: y1 } };
    return g;
  }
  function makeBike(kind, color) {
    const d = DEFS[kind], g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const moto = kind === "motorbike", wr = moto ? 0.33 : 0.34, wb = moto ? 1.4 : 1.05;
    const paint = paintMat(color, MC.Q.fancy), frameM = moto ? dark : paint;
    const wheels = [];
    for (const x of [wb / 2, -wb / 2]) {
      if (moto) { const w = wheel(wr, 0.16, 6, "mesh", alloyDarkM); w.position.set(x, wr, 0); w.userData.keep = true; body.add(w); wheels.push(w); continue; }
      const w = new THREE.Group(); w.position.set(x, wr, 0);
      const t = new THREE.Mesh(new THREE.TorusGeometry(wr * 0.86, 0.025, 8, 28), tyreM); w.add(t);
      for (let i = 0; i < 12; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(moto ? 0.04 : 0.006, wr * 1.65, moto ? 0.06 : 0.006), chrome); s.rotation.z = i / (moto ? 5 : 12) * Math.PI; w.add(s); }
      body.add(w); wheels.push(w);
    }
    const tube = (x0, y0, x1, y1, r, m) => { const len = Math.hypot(x1 - x0, y1 - y0), t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), m); t.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0); t.rotation.z = Math.atan2(x0 - x1, y1 - y0); body.add(t); return t; };
    // Bar from (x0, y0) to (x1, y1) in the bike's side plane, in the shared trim mesh.
    const bar = (x0, y0, x1, y1, r, c, z = 0) => { const len = Math.hypot(x1 - x0, y1 - y0); return put(body, new THREE.CylinderGeometry(r, r, len, 8), trimM, (x0 + x1) / 2, (y0 + y1) / 2, z, c, 0, 0, Math.atan2(x0 - x1, y1 - y0)); };
    const tm = (geo, x, y, z, c, rx = 0, ry = 0, rz = 0) => put(body, geo, trimM, x, y, z, c, rx, ry, rz);
    const box = (w, h, dd) => new THREE.BoxGeometry(w, h, dd);
    const heads = [], tails = [];
    if (moto) {
      const tail = tailM.clone(); g.userData.tail = tail;     // own tail lamp so the brake light can glow
      const tank = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 12), paint); tank.scale.set(1.5, 0.75, 0.9); tank.position.set(0.2, 0.86, 0); tank.castShadow = true; body.add(tank);
      tm(new THREE.CylinderGeometry(0.04, 0.04, 0.018, 14), 0.24, 1.05, 0, T.chrome);                                  // fuel cap
      for (const sd of [-1, 1]) tm(box(0.22, 0.1, 0.01), 0.12, 0.82, sd * 0.225, 0x1a1a1a, 0, 0, 0);                  // knee pads
      // Seat with a stitched seam, pillion step and grab rail, painted tail cowl.
      tm(box(0.62, 0.1, 0.3), -0.32, 0.82, 0, 0x161616); tm(box(0.6, 0.012, 0.305), -0.32, 0.845, 0, 0x2e2e2e);
      const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 8), paint); cowl.scale.set(1.6, 0.6, 1.05); cowl.position.set(-0.6, 0.8, 0); body.add(cowl);
      for (const sd of [-1, 1]) bar(-0.48, 0.9, -0.7, 0.9, 0.012, T.chrome, sd * 0.15);
      // Engine: block, finned cylinder, chrome side covers, radiator.
      tm(box(0.5, 0.36, 0.34), 0.05, 0.5, 0, 0x5a5f64);
      for (let k = 0; k < 5; k++) tm(box(0.34, 0.012, 0.38), 0.12, 0.6 + k * 0.032, 0, 0x8a9096);
      for (const sd of [-1, 1]) tm(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 18).rotateX(Math.PI / 2), -0.02, 0.44, sd * 0.18, T.chrome);
      tm(box(0.04, 0.22, 0.3), 0.36, 0.58, 0, 0x24272b);
      for (let k = 0; k < 6; k++) tm(box(0.042, 0.008, 0.29), 0.362, 0.49 + k * 0.035, 0, 0x55595e);
      // Fairing with a proper headlamp: chrome bezel, reflector, lens and an LED ring.
      const fair = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), paint); fair.scale.set(0.9, 1, 0.9); fair.position.set(0.66, 0.92, 0); body.add(fair);
      tm(new THREE.CylinderGeometry(0.095, 0.1, 0.06, 20).rotateZ(Math.PI / 2), 0.83, 0.9, 0, 0x141619);
      tm(new THREE.TorusGeometry(0.093, 0.012, 6, 20).rotateY(Math.PI / 2), 0.862, 0.9, 0, T.chrome);
      tm(new THREE.CircleGeometry(0.085, 20).rotateY(Math.PI / 2), 0.861, 0.9, 0, 0xc4c9cf);
      put(body, new THREE.SphereGeometry(0.055, 14, 8).scale(0.5, 1, 1), headM, 0.866, 0.9, 0);
      put(body, new THREE.TorusGeometry(0.075, 0.007, 4, 20).rotateY(Math.PI / 2), headM, 0.866, 0.9, 0);
      heads.push(new THREE.Vector3(0.9, 0.9, 0));
      const scr = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.35), visorM); scr.scale.set(0.5, 1, 0.75); scr.rotation.z = -0.9; scr.position.set(0.66, 1.0, 0); body.add(scr);
      // Clocks, mirrors, front indicators on stalks.
      tm(box(0.07, 0.08, 0.16), 0.6, 1.12, 0, 0x111214, 0, 0, -0.5); tm(new THREE.CircleGeometry(0.03, 14).rotateY(-Math.PI / 2).rotateZ(-0.5), 0.56, 1.13, 0, 0xe8ecef);
      for (const sd of [-1, 1]) {
        tm(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 5), 0.6, 1.18, sd * 0.3, T.plastic);
        tm(new THREE.SphereGeometry(0.045, 10, 6).scale(0.5, 0.75, 1), 0.6, 1.27, sd * 0.32, T.plastic);
        tm(new THREE.CircleGeometry(0.036, 12).rotateY(-Math.PI / 2), 0.576, 1.27, sd * 0.32, 0x9aa6b2);
        tm(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 5).rotateX(Math.PI / 2), 0.74, 0.86, sd * 0.15, T.plastic);
        tm(box(0.055, 0.03, 0.035), 0.74, 0.86, sd * 0.2, 0xe08a1c);
        tm(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 8).rotateX(Math.PI / 2), 0.55, 1.1, sd * 0.3, 0x0f0f10);   // grips
      }
      // Tail lamp, rear indicators, plate with a readable registration and a plate lamp.
      tm(box(0.05, 0.07, 0.18), -0.71, 0.84, 0, 0x141619);
      put(body, box(0.02, 0.05, 0.16), tail, -0.737, 0.845, 0);
      tails.push(new THREE.Vector3(-0.76, 0.845, 0));
      for (const sd of [-1, 1]) { tm(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 5).rotateX(Math.PI / 2), -0.7, 0.78, sd * 0.13, T.plastic); tm(box(0.05, 0.03, 0.035), -0.7, 0.78, sd * 0.18, 0xe08a1c); }
      bar(-0.72, 0.8, -0.8, 0.72, 0.012, T.plastic);
      tm(box(0.02, 0.13, 0.21), -0.815, 0.715, 0, T.plastic);
      tm(box(0.02, 0.12, 0.2), -0.82, 0.715, 0, T.plate);
      const reg = CP.plateText().split(" ");
      reg.forEach((t, i) => tm(CP.textGeo(t, 0.0062), -0.831, 0.74 - i * 0.05, 0, T.plateTxt, 0, -Math.PI / 2, 0));
      put(body, box(0.01, 0.008, 0.06), headM, -0.815, 0.785, 0);
      // Forks, swing arm, chain, front brake caliper, exhaust with a dark tip, fenders, bars, foot pegs.
      bar(0.66, 0.95, wb / 2, wr, 0.035, T.chrome, 0.07); bar(0.66, 0.95, wb / 2, wr, 0.035, T.chrome, -0.07);
      bar(0.66 - (0.66 - wb / 2) * 0.55, 0.95 - (0.95 - wr) * 0.55, wb / 2, wr, 0.045, 0x1c1e20, 0.07); bar(0.66 - (0.66 - wb / 2) * 0.55, 0.95 - (0.95 - wr) * 0.55, wb / 2, wr, 0.045, 0x1c1e20, -0.07);
      tm(box(0.09, 0.1, 0.04), wb / 2 - 0.12, wr + 0.1, 0.1, T.caliperR);
      bar(-0.2, 0.6, -wb / 2, wr, 0.04, 0x1c1e20, 0.08); bar(-0.2, 0.6, -wb / 2, wr, 0.04, 0x1c1e20, -0.08);
      bar(0.02, 0.48, -wb / 2, wr + 0.07, 0.01, 0x2b2b2b, 0.11); bar(0.02, 0.38, -wb / 2, wr - 0.07, 0.01, 0x2b2b2b, 0.11);
      tm(new THREE.TorusGeometry(0.085, 0.012, 4, 18), -wb / 2, wr, 0.11, 0x3a3d42);
      tm(new THREE.CylinderGeometry(0.05, 0.06, 0.7, 12), -0.35, 0.38, 0.2, T.chrome, 0, 0, Math.PI / 2 - 0.15);
      tm(new THREE.CircleGeometry(0.045, 12).rotateY(-Math.PI / 2), -0.698, 0.43, 0.2, 0x060606, 0, 0, 0.15);
      const fender = new THREE.Mesh(new THREE.TorusGeometry(wr + 0.04, 0.04, 6, 12, Math.PI * 0.6), paint); fender.rotation.z = Math.PI * 0.2; fender.position.set(wb / 2, wr, 0); body.add(fender);
      const hug = new THREE.Mesh(new THREE.TorusGeometry(wr + 0.035, 0.035, 6, 10, Math.PI * 0.4), paint); hug.rotation.z = Math.PI * 0.35; hug.position.set(-wb / 2, wr, 0); body.add(hug);
      tm(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 8).rotateX(Math.PI / 2), 0.55, 1.1, 0, 0x1c1e20);
      for (const sd of [-1, 1]) {
        put(body, new THREE.CylinderGeometry(0.018, 0.018, 0.1, 6).rotateX(Math.PI / 2), trimM, BIKE.motorbike.peg[0], BIKE.motorbike.peg[1], sd * (BIKE.motorbike.peg[2] - 0.01), T.rubber);
        put(body, new THREE.BoxGeometry(0.05, 0.12, 0.02), trimM, BIKE.motorbike.peg[0] + 0.02, BIKE.motorbike.peg[1] + 0.05, sd * 0.17, T.plastic);
      }
    } else {
      // Diamond frame, saddle, bars, pedals.
      const bb = [0, 0.35], seatTop = [-0.22, 0.95], head = [0.38, 0.92];
      tube(bb[0], bb[1], seatTop[0], seatTop[1] - 0.12, 0.022, frameM);     // seat tube
      tube(bb[0], bb[1], head[0], head[1] - 0.08, 0.025, frameM);           // down tube
      tube(seatTop[0], seatTop[1] - 0.14, head[0], head[1] - 0.02, 0.022, frameM); // top tube
      tube(bb[0], bb[1], -wb / 2, wr, 0.016, frameM);                        // chain stay
      tube(seatTop[0], seatTop[1] - 0.14, -wb / 2, wr, 0.016, frameM);       // seat stay
      tube(head[0], head[1], wb / 2, wr, 0.018, chrome);                     // fork
      const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.12), MC.mat(0x111111, 0.6)); saddle.position.set(seatTop[0] - 0.02, seatTop[1] + 0.02, 0); body.add(saddle);
      const bars = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.56, 8).rotateX(Math.PI / 2), dark); bars.position.set(head[0] - 0.04, head[1] + 0.12, 0); body.add(bars);
      tube(head[0], head[1], head[0] - 0.04, head[1] + 0.12, 0.018, chrome);
      const crank = new THREE.Group(); crank.position.set(bb[0], bb[1], 0); body.add(crank);
      [-1, 1].forEach(sd => { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.17, 0.02), chrome); arm.position.set(0, sd * 0.08, sd * 0.08); arm.rotation.x = 0; crank.add(arm); const ped = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.08), dark); ped.position.set(0, sd * 0.16, sd * 0.12); crank.add(ped); });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 6, 20), chrome); ring.position.set(bb[0], bb[1], 0.05); body.add(ring);
      g.userData.crank = crank;
      // Front lamp on a bracket, red rear reflector under the saddle, amber pedal reflectors, a bell.
      tm(new THREE.CylinderGeometry(0.028, 0.024, 0.06, 12).rotateZ(Math.PI / 2), head[0] + 0.05, head[1] + 0.04, 0, 0x16181b);
      put(body, new THREE.CircleGeometry(0.022, 12).rotateY(Math.PI / 2), headM, head[0] + 0.081, head[1] + 0.04, 0);
      heads.push(new THREE.Vector3(head[0] + 0.1, head[1] + 0.04, 0));
      tm(box(0.04, 0.01, 0.02), head[0] + 0.02, head[1] + 0.02, 0, 0x2b2b2b);
      put(body, box(0.012, 0.05, 0.07), tailM, seatTop[0] - 0.13, seatTop[1] - 0.12, 0);
      tails.push(new THREE.Vector3(seatTop[0] - 0.14, seatTop[1] - 0.12, 0));
      tm(new THREE.SphereGeometry(0.022, 10, 6), head[0] - 0.06, head[1] + 0.15, 0.12, T.chrome);
    }
    for (const w of wheels) if (!w.userData.keep) MC.joinChildren(w);
    MC.joinChildren(body);
    body.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.userData.trimMesh = body.children.find(m => m.isMesh && m.material === trimM);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(d.len * 1.3, 0.95).rotateX(-Math.PI / 2), shadowMat); sh.position.y = 0.03; g.add(sh);
    body.rotation.y = -Math.PI / 2;
    const toMesh = p => new THREE.Vector3(-p.z, p.y - 0.05, p.x);
    Object.assign(g.userData, { body, wheels, wr, shadow: sh, paint, lamps: { heads: heads.map(toMesh), tails: tails.map(toMesh) } });
    return g;
  }
  // Far-away version of the wheels: all tyres joined into one simple mesh (1 draw call instead of 12).
  function addFarWheels(g) {
    const u = g.userData, B = new MC.Batch();
    for (const w of u.wheels) {
      const cyl = new THREE.CylinderGeometry(u.wr, u.wr, 0.22, 10).rotateX(Math.PI / 2);
      w.updateMatrix(); B.add("t", tyreM, cyl, w.matrix);
    }
    const holder = new THREE.Group(); u.body.add(holder); B.build(holder, false);
    holder.visible = false; u.farWheels = holder;
  }
  MC.makeVehicleMesh = (kind, color) => { const g = DEFS[kind].bike ? makeBike(kind, color) : makeCar(kind, color); addFarWheels(g); return g; };

  // ---------- Vehicle objects ----------
  const vehicles = MC.vehicles = [];
  let vehId = 0;
  function spawn(kind, x, z, yaw, opts = {}) {
    const color = opts.color ?? (kind === "taxi" ? 0xf2c200 : kind === "police" ? 0xf1f3f5 : MC.pick(PAINTS));
    const mesh = MC.makeVehicleMesh(kind, color);
    const v = { id: ++vehId, kind, def: DEFS[kind], x, z, y: W.ground(x, z), yaw, speed: 0, vy: 0, onGround: true, pitch: 0, roll: 0, steer: 0, airT: 0, mesh, color, slot: opts.slot || null, parked: !!opts.parked, traffic: !!opts.traffic, spin: 0 };
    scene.add(mesh); vehicles.push(v); placeMesh(v, 0);
    return v;
  }
  MC.spawnVehicle = spawn;
  function removeVehicle(v) { scene.remove(v.mesh); v.mesh.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); }); vehicles.splice(vehicles.indexOf(v), 1); }
  // World positions of a vehicle's collision circles.
  function circlesOf(v, x = v.x, z = v.z, yaw = v.yaw) {
    const s = Math.sin(yaw), c = Math.cos(yaw);
    return v.def.circles.map(([o, r]) => [x + s * o, z + c * o, r]);
  }
  MC.circlesOf = circlesOf;
  // Dynamic things (other vehicles and people) that block movement. self = the one asking.
  MC.blockers = [];   // people systems push {x,z,r} lists here via MC.peopleBlockers()
  MC.dynamicHit = function (x, z, r = 0.35, self) {
    for (const v of vehicles) {
      if (v === self || v === player.vehicle && self === player) continue;
      if (Math.abs(v.x - x) > 6 || Math.abs(v.z - z) > 6) continue;
      for (const [cx, cz, cr] of circlesOf(v)) if ((cx - x) ** 2 + (cz - z) ** 2 < (cr + r) ** 2) return true;
    }
    if (MC.peopleHit && MC.peopleHit(x, z, r, self)) return true;
    if (MC.planeHit && MC.planeHit(x, z, r)) return true;
    return false;
  };
  // Same, but ignoring people (lets a walker squeeze past someone who is blocking the path).
  MC.dynamicHitNoPeople = function (x, z, r = 0.35, self) {
    for (const v of vehicles) {
      if (v === self) continue;
      if (Math.abs(v.x - x) > 6 || Math.abs(v.z - z) > 6) continue;
      for (const [cx, cz, cr] of circlesOf(v)) if ((cx - x) ** 2 + (cz - z) ** 2 < (cr + r) ** 2) return true;
    }
    if (self && self.type && MC.onFoot() && (player.x - x) ** 2 + (player.z - z) ** 2 < (r + 0.35) ** 2) return true;
    if (MC.planeHit && MC.planeHit(x, z, r)) return true;
    return false;
  };
  // How deep a round thing (x, z, r) sits inside one vehicle: the sum of its circle overlaps (0 = free).
  function circleDepth(o, x, z, r) {
    let d = 0;
    for (const [cx, cz, cr] of circlesOf(o)) { const p = cr + r - Math.hypot(cx - x, cz - z); if (p > 0) d += p; }
    return d;
  }
  // The move rule that can never trap anyone. Old rule: "is the new spot touching a vehicle?" Once a car had been
  // pushed into you (traffic swinging round a corner, a crash), EVERY step touched it, so you froze on the spot.
  // New rule, per vehicle: a step is only refused if it goes DEEPER into that vehicle while also getting closer to
  // its middle (or it was not touching it before). Stepping out, backing off or sliding along it is always fine.
  // Scraping past: a step that moves AWAY from the other's middle may touch it a little (up to SCRAPE deep), and
  // separate() eases the two apart again. Without this, two cars left touching corner to corner (pushed apart
  // along the line between their middles, so still side by side and a bit overlapped between their circles)
  // could not drive forward, reverse or steer: every way out touched the other car a few centimetres.
  const SCRAPE = 0.15;
  const deeper = (d0, dn, c0, cn) => dn > 1e-4 && dn > d0 + 1e-4 && (cn <= c0 + 1e-4 || (d0 <= 1e-4 && dn > SCRAPE));
  MC.dynamicMoveHit = function (self, ox, oz, nx, nz, r = 0.35) {
    for (const o of vehicles) {
      if (o === self || (self === player && o === player.vehicle)) continue;
      if (Math.abs(o.x - nx) > 6 || Math.abs(o.z - nz) > 6) continue;
      if (deeper(circleDepth(o, ox, oz, r), circleDepth(o, nx, nz, r), Math.hypot(ox - o.x, oz - o.z), Math.hypot(nx - o.x, nz - o.z))) return true;
    }
    // People and the plane block a step into them, but never a step away from them.
    const ps = self === player ? undefined : self;
    const other = (x, z) => (MC.peopleHit && MC.peopleHit(x, z, r, ps)) || (MC.planeHit && MC.planeHit(x, z, r));
    return other(nx, nz) && !other(ox, oz);
  };
  // Can this vehicle stand here, ignoring other vehicles and people? (walls, border, too-high ground, water)
  function staticBlocked(v, x, z, yaw) {
    const lim = W.LIMIT, seaLim = W.SEA_LIMIT;
    const offs = v.def.circles;
    let k = 0;
    for (const [cx, cz, r] of circlesOf(v, x, z, yaw)) {
      const slopeAllow = Math.abs(offs[k++][0]) * 0.45;   // front/back circles may sit higher/lower on a ramp
      if (cx - r < -lim || cx + r > lim || cz - r < -lim || cz + r > seaLim) return "border";
      if (W.hits(cx, cz, r)) return "wall";
      const g = W.ground(cx, cz);
      if (g - v.y > v.def.step + slopeAllow) return "step";
      const w = W.water(cx, cz); if (w !== null && w - g > 0.3) return "water";
    }
    return null;
  }
  // How much this vehicle (at a pose) overlaps one other vehicle.
  function pairDepth(v, x, z, yaw, o) {
    let d = 0;
    for (const [cx, cz, r] of circlesOf(v, x, z, yaw)) d += circleDepth(o, cx, cz, r);
    return d;
  }
  // Can this vehicle move to this pose? (walls, border, other things, too-high ground, water)
  // Other vehicles (and you on foot) only block a move that makes the overlap worse, so two vehicles that ended
  // up touching (a crash, traffic swinging round a corner) can always back off, turn away or slide apart.
  function blocked(v, x, z, yaw) {
    const st = staticBlocked(v, x, z, yaw);
    if (st) return st;
    for (const o of vehicles) {
      if (o === v || Math.abs(o.x - x) > 9 || Math.abs(o.z - z) > 9) continue;
      if (deeper(pairDepth(v, v.x, v.z, v.yaw, o), pairDepth(v, x, z, yaw, o), Math.hypot(v.x - o.x, v.z - o.z), Math.hypot(x - o.x, z - o.z))) return "thing";
    }
    if (v !== player.vehicle && MC.onFoot() && !MC.knock.flying(player)) {
      const pd = (px, pz, pyaw) => { let d = 0; for (const [cx, cz, r] of circlesOf(v, px, pz, pyaw)) d += Math.max(0, r + 0.4 - Math.hypot(player.x - cx, player.z - cz)); return d; };
      if (deeper(pd(v.x, v.z, v.yaw), pd(x, z, yaw), Math.hypot(v.x - player.x, v.z - player.z), Math.hypot(x - player.x, z - player.z))) return "thing";
    }
    const other = (px, pz, pyaw) => circlesOf(v, px, pz, pyaw).some(([cx, cz, r]) => (MC.peopleHit && MC.peopleHit(cx, cz, r, v)) || (MC.planeHit && MC.planeHit(cx, cz, r)));
    if (other(x, z, yaw) && !other(v.x, v.z, v.yaw)) return "thing";
    return null;
  }
  MC.vehicleBlocked = blocked;

  // ---------- Push apart: nothing stays inside anything else ----------
  // Every frame, two vehicles that overlap are eased apart along the line between their touching circles
  // (about 4 m/s at most, so it looks like a bump, not a teleport), and so are you and a vehicle you are
  // standing inside. Each side takes half the push; if one side is against a wall it takes none and the
  // other takes it all. A traffic car steering round a stuck car (passing) and the car it passes are left alone.
  const PUSH = 4;
  function pairPush(a, b) {
    let depth = 0;
    for (const [ax, az, ar] of circlesOf(a)) for (const [bx, bz, br] of circlesOf(b)) depth = Math.max(depth, ar + br - Math.hypot(ax - bx, az - bz));
    if (depth <= 0) return null;
    // Push along the line between the two middles (the way out that is never "through" the other one).
    let nx = a.x - b.x, nz = a.z - b.z, len = Math.hypot(nx, nz);
    if (len < 1e-3) { nx = Math.sin(a.yaw + Math.PI / 2); nz = Math.cos(a.yaw + Math.PI / 2); len = 1; }   // dead centre: sideways
    return { nx: nx / len, nz: nz / len, depth };
  }
  function nudge(v, dx, dz) {
    const x = v.x + dx, z = v.z + dz;
    if (staticBlocked(v, x, z, v.yaw)) return false;
    v.x = x; v.z = z;
    if (!v.traffic && v !== player.vehicle) { v.y = Math.max(v.y, W.ground(x, z)); v.onGround = true; placeMesh(v, 0); }
    return true;
  }
  function separate(dt) {
    const max = PUSH * dt;
    for (let i = 0; i < vehicles.length; i++) {
      const a = vehicles[i];
      for (let j = i + 1; j < vehicles.length; j++) {
        const b = vehicles[j];
        if (Math.abs(a.x - b.x) > 7 || Math.abs(a.z - b.z) > 7) continue;
        if (!a.onGround || !b.onGround || Math.abs(a.y - b.y) > 1.2) continue;   // one flying over the other off a ramp
        const hit = pairPush(a, b);
        if (!hit) continue;
        const amt = Math.min(max, hit.depth + 0.02);
        if (a.passing === b || b.passing === a) continue;
        let wa = 0.5, wb = 0.5;
        const movedA = wa && nudge(a, hit.nx * amt * wa, hit.nz * amt * wa);
        const movedB = wb && nudge(b, -hit.nx * amt * wb, -hit.nz * amt * wb);
        // One side is stuck against a wall: the other one takes the whole push.
        if (!movedA && movedB && wa) nudge(b, -hit.nx * amt * wa, -hit.nz * amt * wa);
        if (!movedB && movedA && wb) nudge(a, hit.nx * amt * wb, hit.nz * amt * wb);
      }
    }
    // You on foot, inside a vehicle's outline (it swung into you, or you were standing there when it stopped).
    if (MC.onFoot() && player.mode !== "sit" && !MC.knock.flying(player)) {
      for (const v of vehicles) {
        if (Math.abs(v.x - player.x) > 6 || Math.abs(v.z - player.z) > 6) continue;
        if (Math.abs(player.y - v.y) > 1.6) continue;
        let nx = 0, nz = 0, depth = 0;
        for (const [cx, cz, r] of circlesOf(v)) {
          let dx = player.x - cx, dz = player.z - cz, d = Math.hypot(dx, dz);
          const p = r + 0.36 - d;
          if (p <= 0) continue;
          if (d < 1e-3) { dx = Math.sin(v.yaw + Math.PI / 2); dz = Math.cos(v.yaw + Math.PI / 2); d = 1; }
          nx += dx / d * p; nz += dz / d * p; depth = Math.max(depth, p);
        }
        const len = Math.hypot(nx, nz);
        if (!depth || len < 1e-6) continue;
        const amt = Math.min(PUSH * 1.5 * dt, depth + 0.01), x = player.x + nx / len * amt, z = player.z + nz / len * amt;
        if (!W.hits(x, z, 0.35) && Math.abs(W.ground(x, z) - player.y) < 0.8) { player.x = x; player.z = z; }
        else {
          // You are pinned against a wall: the vehicle gives way instead.
          nudge(v, -nx / len * amt, -nz / len * amt);
        }
      }
    }
  }
  MC.separateVehicles = separate;

  // ---------- Hitting people: they get knocked flying (mc-knock.js) ----------
  // Any vehicle moving faster than MC.knock.HIT_MIN (yours, a parked one rolling, traffic, the airport shuttles)
  // that touches someone on foot with the part of it that is moving towards them throws them away. Slower than
  // that, the normal rules apply (you just bump and stop). Someone already lying on the road after a hit is not
  // thrown again: the vehicle stops at them instead (and backing away is always allowed, see blocked()).
  // ahead: how far along its way to look (a driven vehicle checks the step it is about to take, because the
  // person would otherwise block that step).
  const touches = (v, x, z, px, pz, r) => circlesOf(v, x, z, v.yaw).some(([cx, cz, cr]) => (cx - px) ** 2 + (cz - pz) ** 2 < (cr + r) ** 2);
  function hitPeople(v, ahead) {
    const sp = Math.abs(v.speed);
    if (sp < MC.knock.HIT_MIN || !v.onGround) return;
    const dir = Math.sign(v.speed), s = Math.sin(v.yaw) * dir, c = Math.cos(v.yaw) * dir, x = v.x + s * ahead, z = v.z + c * ahead;
    const towards = (px, pz) => (px - v.x) * s + (pz - v.z) * c > -v.def.len * 0.2;   // not the back end driving away
    const test = (o, r) => Math.abs(o.x - x) < 6 && Math.abs(o.z - z) < 6 && Math.abs(o.y - v.y) < 1.6 && towards(o.x, o.z) && touches(v, x, z, o.x, o.z, r);
    if (v !== player.vehicle && MC.onFoot() && player.mode !== "swim" && player.mode !== "sit" && test(player, 0.35)) {
      if (!player.fling) knock(v, player); else if (MC.knock.lying(player) && v.traffic) v.speed = 0;
    }
    for (const n of MC.npcs || []) {
      if (n.state === "swim" || n.state === "sit" || !test(n, 0.3)) continue;
      if (!n.fling) knock(v, n); else if (MC.knock.lying(n) && v.traffic) v.speed = 0;
    }
  }
  function knock(v, o) {
    const sp = Math.abs(v.speed);
    MC.knock.launch(o, v);
    v.speed *= v.kind === "cycle" ? 0.45 : v.def.bike ? 0.65 : 0.85;   // the hit takes some speed off
    MC.sfx("punch");
    if (v === player.vehicle) MC.shake(Math.min(0.3, 0.06 + sp / 60));
    if (o === player) { MC.shake(Math.min(0.5, 0.15 + sp / 40)); MC.sfx("hurt"); MC.toast(MC.pick(["Whoa! Knocked flying by a " + kindName(v) + "!", "Ouch! Look both ways next time!", "Boing! That " + kindName(v) + " sent you flying!"]), 2200); }
    if (MC.onKnock) MC.onKnock(o, v);
  }
  const kindName = v => v.kind === "cycle" ? "cycle" : v.kind === "motorbike" ? "motorbike" : v.kind === "bus" ? "bus" : "car";
  MC.hitPeople = hitPeople;

  // ---------- Driving physics ----------
  function drive(v, dt, ctl) {
    const d = v.def;
    // Engine, brakes, reverse, handbrake.
    if (v.onGround) {
      if (ctl.fwd > 0.05) v.speed += (v.speed < -0.5 ? d.brake : d.acc * (1 - Math.max(0, v.speed) / d.max)) * ctl.fwd * dt;
      else if (ctl.fwd < -0.05) v.speed -= (v.speed > 0.5 ? d.brake : d.acc * 0.6) * -ctl.fwd * dt;
      else v.speed = damp(v.speed, 0, 0.6, dt);
      if (ctl.hand) v.speed = damp(v.speed, 0, 2.5, dt);
      v.speed = clamp(v.speed, -d.max * 0.3, d.max);
      // Rolling down / up ramps a little.
      v.speed -= v.pitch * 6 * dt;
    }
    // Steering gets gentler at speed.
    v.steer = damp(v.steer, ctl.turn, 8, dt);
    const sf = Math.min(1, Math.abs(v.speed) / 4) * (1 / (1 + Math.abs(v.speed) / 30));
    const dyaw = v.onGround ? v.steer * d.steer * 2.2 * sf * Math.sign(v.speed) * dt : 0;
    // Try the turn and the move separately so you can slide along walls.
    if (dyaw && !blocked(v, v.x, v.z, v.yaw + dyaw)) v.yaw = wrapAngle(v.yaw + dyaw);
    hitPeople(v, Math.abs(v.speed) * dt + 0.12);   // people in the way get knocked flying (and stop blocking)
    const dist = v.speed * dt, n = Math.max(1, Math.ceil(Math.abs(dist) / 0.2));
    let hit = null;
    for (let i = 0; i < n && !hit; i++) {
      const nx = v.x + Math.sin(v.yaw) * dist / n, nz = v.z + Math.cos(v.yaw) * dist / n;
      hit = blocked(v, nx, nz, v.yaw);
      if (!hit) { v.x = nx; v.z = nz; }
    }
    if (hit) {
      const impact = Math.abs(v.speed);
      v.speed *= hit === "thing" ? -0.1 : -0.25;
      if (impact > 6 && v === player.vehicle) { MC.shake(Math.min(0.5, impact / 40)); MC.sfx("land"); }
    }
    // Belt and braces: whatever happened, the vehicle stays inside the map.
    const R = d.len / 2 + 0.5;
    v.x = clamp(v.x, -W.LIMIT + R, W.LIMIT - R); v.z = clamp(v.z, -W.LIMIT + R, W.SEA_LIMIT - R);
    // Height: follow the ground, fly off ramps, land again.
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw), half = d.len * 0.4;
    const gF = W.ground(v.x + s * half, v.z + c * half), gB = W.ground(v.x - s * half, v.z - c * half), g = Math.max(W.ground(v.x, v.z), (gF + gB) / 2);
    if (v.onGround) {
      if (g < v.y - 0.3 && Math.abs(v.speed) > 3) {
        // Ground dropped away: take off with the speed we had going up the ramp.
        v.onGround = false; v.vy = Math.max(0, v.climb || 0); v.airT = 0;
      } else {
        const prevY = v.y; v.y = g;
        v.climb = dt > 0 ? (v.y - prevY) / dt : 0;
        v.pitch = damp(v.pitch, Math.atan2(gF - gB, half * 2), 12, dt);
      }
    }
    if (!v.onGround) {
      v.vy -= 16 * dt; v.y += v.vy * dt; v.airT += dt;
      v.pitch = damp(v.pitch, clamp(-v.vy / Math.max(8, Math.abs(v.speed)) * -1, -0.5, 0.5) * 0.6, 2, dt);
      if (v.y <= g) {
        v.y = g; v.onGround = true;
        if (v === player.vehicle) {
          if (v.vy < -8) { MC.shake(0.25); MC.sfx("land"); }
          if (v.airT > 0.7) stunt(v.airT);
        }
        v.vy = 0;
      }
    }
    v.roll = d.bike ? damp(v.roll, v.steer * Math.min(1, Math.abs(v.speed) / 12) * 0.45, 6, dt) : damp(v.roll, -v.steer * Math.min(1, Math.abs(v.speed) / 25) * 0.05, 6, dt);   // bikes lean into the turn, car bodies roll gently outwards
  }
  let bestAir = Number(MC.ls.get("metro:bestAir", "0")) || 0;
  function stunt(t) {
    const pop = $("popup");
    let msg = `STUNT! ${t.toFixed(1)} s in the air`;
    if (t > bestAir) { bestAir = t; MC.ls.set("metro:bestAir", t.toFixed(2)); msg += " · NEW BEST"; }
    if (MC.track) MC.track("air", t);
    pop.textContent = msg; pop.classList.add("show"); clearTimeout(stunt.t); stunt.t = setTimeout(() => pop.classList.remove("show"), 1800);
  }
  // Night lights for a moving vehicle, all in ONE additive mesh per vehicle (the same one draw call the road beam
  // always used): the beam pool on the road, a soft white glow round each headlamp and a red glow round each
  // tail lamp. One texture atlas: beam on the left half, white glow top right, red glow bottom right.
  const beamMat = (() => {
    const [bc, b] = MC.canvas(64, 128);
    for (const x of [18, 46]) { const gr = b.createRadialGradient(x, 120, 2, x, 70, 70); gr.addColorStop(0, "rgba(255,245,215,.8)"); gr.addColorStop(0.5, "rgba(255,240,200,.25)"); gr.addColorStop(1, "rgba(255,240,200,0)"); b.fillStyle = gr; b.fillRect(0, 0, 64, 128); }
    // Fade every edge of the decal so the beam never shows a hard rectangle on the road.
    b.globalCompositeOperation = "destination-in";
    const hx = b.createLinearGradient(0, 0, 64, 0); hx.addColorStop(0, "rgba(0,0,0,0)"); hx.addColorStop(0.22, "#000"); hx.addColorStop(0.78, "#000"); hx.addColorStop(1, "rgba(0,0,0,0)");
    b.fillStyle = hx; b.fillRect(0, 0, 64, 128);
    const hy = b.createLinearGradient(0, 0, 0, 128); hy.addColorStop(0, "rgba(0,0,0,0)"); hy.addColorStop(0.42, "#000"); hy.addColorStop(0.7, "#000"); hy.addColorStop(1, "rgba(0,0,0,0)");
    b.fillStyle = hy; b.fillRect(0, 0, 64, 128);
    const [c, g] = MC.canvas(128, 128); g.drawImage(bc, 0, 0);
    const glow = (cy, rgb) => {
      const gr = g.createRadialGradient(96, cy, 0, 96, cy, 31);
      gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.12, `rgba(${rgb},.85)`); gr.addColorStop(0.35, `rgba(${rgb},.28)`); gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr; g.fillRect(64, cy - 32, 64, 64);
    };
    glow(32, "255,248,228"); glow(96, "255,40,24");
    return new THREE.MeshBasicMaterial({ map: MC.tex(c, false), transparent: true, opacity: MC.Q.post ? 0.5 : 0.7, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, fog: false });
  })();
  const beamGeos = new Map();
  // heads / tails: lamp centres in the vehicle's own frame (x right... z forward), from the model.
  function beamGeoFor(kind, heads, tails) {
    if (beamGeos.has(kind)) return beamGeos.get(kind);
    const pos = [], uv = [];
    const quad = (cx, cy, cz, w, h, facing, u0, v0, u1, v1, flat) => {
      // flat: lying on the road; otherwise standing, facing +z (facing 1) or -z (facing -1).
      const p = flat ? [[cx - w / 2, cy, cz - h / 2], [cx + w / 2, cy, cz - h / 2], [cx + w / 2, cy, cz + h / 2], [cx - w / 2, cy, cz + h / 2]]
                     : [[cx - w / 2 * facing, cy - h / 2, cz], [cx + w / 2 * facing, cy - h / 2, cz], [cx + w / 2 * facing, cy + h / 2, cz], [cx - w / 2 * facing, cy + h / 2, cz]];
      const t = flat ? [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] : [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      for (const k of flat ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { pos.push(...p[k]); uv.push(...t[k]); }
    };
    if (DEFS[kind].car) quad(0, 0, 8.2, 4.4, 12, 1, 0, 1, 0.5, 0, true); else quad(0, 0, 5.5, 2.4, 7, 1, 0.1, 1, 0.4, 0, true);
    const big = DEFS[kind].car ? 0.9 : 0.6;
    for (const p of heads) quad(p.x, p.y, p.z + 0.03, big, big * 0.7, 1, 0.5, 0.5, 1, 1);
    for (const p of tails) quad(p.x, p.y, p.z - 0.03, big * 0.55, big * 0.38, -1, 0.5, 0, 1, 0.5);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.computeBoundingSphere(); beamGeos.set(kind, g); return g;
  }
  function placeMesh(v, dt) {
    const m = v.mesh, u = m.userData;
    m.position.set(v.x, v.y, v.z); m.rotation.set(0, v.yaw, 0);
    // Pitch and roll on the body so the shadow stays flat on the ground. Order ZXY = roll about the
    // direction of travel, then pitch about the sideways axis, then the model's own -90 degree turn,
    // exactly like the rider (YXZ: yaw, -pitch, -roll), so a leaning bike and its rider stay together.
    u.body.rotation.order = "ZXY";
    u.body.rotation.set(-v.pitch, -Math.PI / 2, -v.roll);
    u.shadow.position.y = (W.ground(v.x, v.z) - v.y) + 0.03; u.shadow.visible = v.y - W.ground(v.x, v.z) < 6;
    v.spin += v.speed * dt / u.wr;
    for (let i = 0; i < u.wheels.length; i++) {
      const w = u.wheels[i];
      w.rotation.z = -v.spin;
      if (v.def.car && i < 2) w.rotation.y = (i === 1 ? Math.PI : 0) + v.steer * 0.45;
    }
    if (u.crank) u.crank.rotation.z = -v.spin * 0.5;
    // Night: headlight beams on the road for moving cars (an additive decal, no real light).
    if (u.lamps) {
      const want = MC.night > 0.3 && (v.traffic || player.vehicle === v || (v.kind === "police" && !v.parked));
      if (want && !u.beam) { u.beam = new THREE.Mesh(beamGeoFor(v.kind, u.lamps.heads, u.lamps.tails), beamMat); u.beam.renderOrder = 2; m.add(u.beam); }
      if (u.beam) {
        u.beam.visible = want;
        // The pool sits on the road; the lamp glows ride with the body (which can be up a ramp).
        if (want) u.beam.position.y = W.ground(v.x, v.z) - v.y + 0.05;
      }
    }
    // Brake lights: glow when slowing down hard or waiting in traffic. Tail lights are always on at night.
    if (u.tail && dt > 0) {
      const acc = (v.speed - (v.lastSpeed ?? v.speed)) / dt; v.lastSpeed = v.speed;
      const brake = !v.parked && (v.traffic ? v.speed < 0.6 || acc < -1.5 : (acc < -3 && Math.abs(v.speed) > 0.5) || (player.vehicle === v && Math.abs(v.speed) < 0.3));
      const night = MC.night || 0, want = brake ? 2.2 : 0.35 + night * 0.9;
      if (u.tail.emissiveIntensity !== want) u.tail.emissiveIntensity = want;
      // Indicators: traffic blinks on the way into a turn and round it.
      if (u.ind) {
        const near = v.traffic && v.turn && (v.pi > v.junctionAt || Math.hypot(v.x - v.path[v.junctionAt][0], v.z - v.path[v.junctionAt][1]) < 22);
        const on = near && (MC.clock.t * 1.6) % 1 < 0.5;
        // car.turn +1 = right; the body's local +z side is the car's right.
        u.ind[1].visible = on && v.turn > 0; u.ind[0].visible = on && v.turn < 0;
      }
    }
    if (u.lights) { const on = (MC.clock.t * 3) % 1 < 0.5; u.lights.red.emissiveIntensity = on ? 1.5 : 0.1; u.lights.blue.emissiveIntensity = on ? 0.1 : 1.5; }
  }

  // ---------- Getting on and off ----------
  function enter(v) {
    if (v.def.locked) { MC.toast("Police cars are locked. Try the showroom!"); return; }
    if (player.mode === "sit" || player.mode === "swim") return;
    if (v.traffic) return;
    player.vehicle = v; v.parked = false; v.speed = 0; player.headYaw = 0; player.headPitch = 0;
    if (!(v.doorT > 0)) swingDoor(v);
    MC.toast(`${v.def.name}: ↑ drive · ↓ brake/reverse · ← → steer · Space handbrake · H horn · E get off`, 4200);
    $("speedo").hidden = false;
    MC.sfx("click");
  }
  function exit() {
    const v = player.vehicle; if (!v) return;
    if (Math.abs(v.speed) > 4 || !v.onGround) { MC.toast("Slow down to get off."); return; }
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw), side = v.def.wid / 2 + 0.7;
    // Try the left side, then the right, then behind, then in front.
    for (const [ox, oz] of [[c * side, -s * side], [-c * side, s * side], [-s * (v.def.len / 2 + 0.7), -c * (v.def.len / 2 + 0.7)], [s * (v.def.len / 2 + 0.7), c * (v.def.len / 2 + 0.7)]]) {
      const x = v.x + ox, z = v.z + oz, g = W.ground(x, z), w = W.water(x, z);
      if (!W.hits(x, z, 0.36) && !MC.dynamicHit(x, z, 0.36, player) && Math.abs(g - v.y) < 0.6 && !(w !== null && w - g > 1)) {
        player.vehicle = null; v.speed = 0; swingDoor(v);
        Object.assign(player, { x, z, y: g, yaw: v.yaw, vy: 0, onGround: true, mode: "walk" });
        $("speedo").hidden = true; MC.sfx("click");
        return;
      }
    }
    MC.toast("No room to get off here.");
  }
  MC.interactables.push({
    get label() {
      const v = this._v; if (!v) return "";
      if (v.traffic) return Math.abs(v.speed) < 3 ? `E: Steal the ${v.def.name.toLowerCase()} ⭐` : `${v.def.name}: step in front to stop it, then steal it`;
      return v.def.locked ? `${v.def.name} (locked)` : `E: Ride the ${v.def.name.toLowerCase()}`;
    },
    dist(p) {
      this._v = null; if (p.vehicle || p.mode !== "walk") return Infinity;
      let best = Infinity;
      for (const v of vehicles) {
        let d = Infinity; for (const [cx, cz, r] of circlesOf(v)) d = Math.min(d, Math.hypot(cx - p.x, cz - p.z) - r);
        if (d < (v.traffic ? 2.2 : 1.8) && d < best) { best = d; this._v = v; }
      }
      return best;
    },
    use() { const v = this._v; if (!v) return; if (v.traffic) { if (Math.abs(v.speed) < 3) steal(v); } else enter(v); },
  });

  // ---------- Car door: swings open on the driver's side when you get in, get out or steal ----------
  // The closed door is part of the body; an opening copy (painted panel + window) appears only while it moves.
  function doorOf(v) {
    const u = v.mesh.userData; if (!u.door) return null;
    if (u.doorG) return u.doorG;
    const d = u.door, len = d.xf - d.xb, g = new THREE.Group();
    g.position.set(d.xf, 0, d.z);                      // hinge at the front edge, driver's (right, +z) side
    const panel = new THREE.Mesh(new THREE.BoxGeometry(len, d.h1 - d.h0 + 0.05, 0.07), u.paint); panel.position.set(-len / 2, (d.h0 + d.h1) / 2, 0.035); g.add(panel);
    const win = new THREE.Mesh(new THREE.BoxGeometry(len * 0.92, d.cab, 0.03), glassM); win.position.set(-len * 0.5, d.h1 + d.cab / 2 + 0.02, 0.0); g.add(win);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(len, 0.035, 0.05), dark); frame.position.set(-len / 2, d.h1 + d.cab + 0.03, 0); g.add(frame);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.03), chrome); handle.position.set(-len + 0.22, d.h1 - 0.12, 0.08); g.add(handle);
    g.visible = false; u.body.add(g); u.doorG = g;
    return g;
  }
  function swingDoor(v, secs = 1.0) { if (v.def.car && doorOf(v)) { v.doorT = secs; v.doorDur = secs; MC.sfx("click"); } }
  function updateDoor(v, dt) {
    if (!(v.doorT > 0)) return;
    v.doorT -= dt;
    const g = v.mesh.userData.doorG, k = 1 - Math.max(0, v.doorT) / v.doorDur;   // 0 -> 1 over the swing
    const open = k < 0.3 ? k / 0.3 : k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35;      // open, hold, close
    g.visible = v.doorT > 0; g.rotation.y = 1.15 * Math.sin(open * Math.PI / 2);
    if (v.doorT <= 0) { g.visible = false; g.rotation.y = 0; MC.sfx("land"); }
  }
  MC.swingDoor = swingDoor;
  // Where the driver's eyes are (for the inside camera): from the body's world matrix, so it leans with the car.
  const eyeP = new THREE.Vector3();
  MC.carEye = v => {
    const u = v.mesh.userData, d = u.door;
    u.body.updateWorldMatrix(true, false);
    return eyeP.set(d ? d.seat.eye[0] : 0, d ? d.seat.eye[1] : 1.4, 0.4).applyMatrix4(u.body.matrixWorld);
  };

  // ---------- Stealing a vehicle from the road (city edition, 16-18+) ----------
  // The driver is pulled out, shouts and runs off, the vehicle becomes yours, and you get a wanted star.
  function steal(v) {
    if (player.mode === "sit" || player.mode === "swim") return;
    const i = trafficCars.indexOf(v); if (i >= 0) trafficCars.splice(i, 1);
    for (const [k, holder] of reserved) if (holder === v) reserved.delete(k);
    v.traffic = false; v.speed = 0; v.stolen = true;
    // Driver out: on the vehicle's left side (the pavement side), then they run away from you.
    if (v.driver) {
      v.mesh.userData.body.remove(v.driver);
      const k = P.all.indexOf(v.driver); if (k >= 0) P.all.splice(k, 1);
      v.driver = null;
      const s = Math.sin(v.yaw), c = Math.cos(v.yaw), side = v.def.wid / 2 + 0.8;
      let spot = null;
      for (const sd of [-1, 1]) { const x = v.x - c * side * sd, z = v.z + s * side * sd; if (!W.hits(x, z, 0.4)) { spot = [x, z]; break; } }
      if (spot && MC.spawnVictim) MC.spawnVictim(spot[0], spot[1], v.driverLook, v.yaw);
    }
    MC.sfx("hit");
    swingDoor(v, 1.4);
    enter(v);
    MC.toast(`You stole a ${v.def.name.toLowerCase()}! ⭐ The police are after you.`, 3500);
    if (MC.addWanted) MC.addWanted(1);
    if (MC.track) MC.track("steal");
    // Keep the roads busy: a new vehicle joins the traffic somewhere out of sight.
    spawnTraffic(MC.Q.traffic, player);
  }
  MC.steal = steal;

  // ---------- Showroom, parked cars and police cars ----------
  for (const s of W.showSlots || []) s.v = spawn(s.kind, s.x, s.z, s.yaw, { slot: s, parked: true });
  for (const [x, z, yaw] of W.policeLot || []) spawn("police", x, z, yaw, { parked: true });
  // Parking lots on the grass strips along the walls and next to the airport.
  const lots = [];
  for (const sx of [-1, 1]) for (const z of [-120, -50, 20, 90]) for (let k = 0; k < 3; k++) lots.push([sx * 232, z + k * 4, sx > 0 ? -Math.PI / 2 : Math.PI / 2]);
  for (let k = 0; k < 5; k++) lots.push([5 + k * 5, -180, 0]);
  lots.forEach(([x, z, yaw], i) => { if (MC.rand() < 0.55 && !W.hits(x, z, 1.2)) spawn(MC.pick(["sedan", "sedan", "suv", "sports", "taxi", "motorbike", "cycle"]), x, z, yaw, { parked: true }); });
  // A few ramps on the beach sand, pointing along the beach.
  for (const [x, z, dir, col] of [[-150, 186, "+x", 0xf08c00], [110, 186, "-x", 0x1c7ed6]]) {
    const base = W.ground(x, z);
    W.addRamp(x, z, 6, 10, 2.2 + base, dir); W.rampMesh && rampOnSand(x, z, 6, 10, 2.2, dir, col, base);
  }
  function rampOnSand(x, z, w, l, h, dir, col, base) {
    const s = new THREE.Shape(); s.moveTo(-l / 2, -0.5); s.lineTo(-l / 2, 0); s.lineTo(l / 2, h); s.lineTo(l / 2, -0.5); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2);
    const m = new THREE.Mesh(g, MC.mat(col, 0.55, 0.2)); m.position.set(x, base, z); m.rotation.y = dir === "+x" ? 0 : Math.PI; m.castShadow = m.receiveShadow = true; scene.add(m);
  }
  let showT = 0;
  function upkeepShowroom(dt) {
    if ((showT -= dt) > 0) return; showT = 2;
    for (const s of W.showSlots || []) {
      const v = s.v;
      if (v && vehicles.includes(v) && Math.hypot(v.x - s.x, v.z - s.z) < 25) continue;
      // The display vehicle was ridden away: put a new one on the stand when it's free.
      const free = !vehicles.some(o => Math.hypot(o.x - s.x, o.z - s.z) < 3.5) && Math.hypot(player.x - s.x, player.z - s.z) > 3;
      if (free) s.v = spawn(s.kind, s.x, s.z, s.yaw, { slot: s, parked: true });
    }
    // Tidy up vehicles left far away so the city doesn't fill up.
    const loose = vehicles.filter(v => !v.traffic && !v.parked && v !== player.vehicle && !(v.slot && v.slot.v === v));
    if (loose.length > 10) for (const v of loose) if (Math.hypot(v.x - player.x, v.z - player.z) > 160) { removeVehicle(v); break; }
  }

  // ---------- Traffic ----------
  // Cars drive on the LEFT along the road grid, turn at junctions on smooth curves, and only one car
  // uses a junction at a time, so they never drive through each other. They never leave the grid.
  const XR = W.XR, ZR = W.ZR, LANE = 3;
  const node = (i, j) => ({ x: XR[i], z: ZR[j], i, j });
  const reserved = new Map();   // junction key -> car
  MC._res = reserved;   // test hook
  const jkey = (i, j) => i * 100 + j;
  function neighbours(i, j) {
    const out = [];
    if (i > 0) out.push([i - 1, j]); if (i < XR.length - 1) out.push([i + 1, j]);
    if (j > 0) out.push([i, j - 1]); if (j < ZR.length - 1) out.push([i, j + 1]);
    return out;
  }
  // Left-hand traffic: the lane is to the left of the direction of travel.
  const laneOff = (dx, dz) => [dz * LANE, -dx * LANE];
  function planNext(car) {
    const [ci, cj] = car.to, [pi, pj] = car.from;
    let opts = neighbours(ci, cj).filter(([i, j]) => !(i === pi && j === pj));
    if (!opts.length) opts = [[pi, pj]];
    const [ni, nj] = MC.pick(opts);
    return [ni, nj];
  }
  function buildPath(car) {
    // Path from just after the junction `from` to just after junction `to`, including the curve at `to`.
    const A = node(...car.from), B = node(...car.to), [ni, nj] = car.next, C = node(ni, nj);
    const d1 = [Math.sign(B.x - A.x), Math.sign(B.z - A.z)], d2 = [Math.sign(C.x - B.x), Math.sign(C.z - B.z)];
    const o1 = laneOff(...d1), o2 = laneOff(...d2), H = W.ROAD / 2 + 1;
    const pts = [];
    const start = [A.x + d1[0] * H + o1[0], A.z + d1[1] * H + o1[1]];
    const end1 = [B.x - d1[0] * H + o1[0], B.z - d1[1] * H + o1[1]];
    const exit = [B.x + d2[0] * H + o2[0], B.z + d2[1] * H + o2[1]];
    pts.push(start, end1);
    // Curve through the junction (quadratic Bezier with its corner at the lanes' crossing point).
    const turning = d1[0] !== d2[0] || d1[1] !== d2[1];
    let ctrl = [(end1[0] + exit[0]) / 2, (end1[1] + exit[1]) / 2];
    if (turning && !(d1[0] === -d2[0] && d1[1] === -d2[1])) ctrl = d1[0] ? [exit[0], end1[1]] : [end1[0], exit[1]];
    for (let k = 1; k <= 8; k++) { const t = k / 8, a = (1 - t) ** 2, b = 2 * (1 - t) * t, c = t * t; pts.push([a * end1[0] + b * ctrl[0] + c * exit[0], a * end1[1] + b * ctrl[1] + c * exit[1]]); }
    car.path = pts; car.pi = 1; car.junction = jkey(B.i, B.j); car.junctionAt = pts.length - 9;
    car.turn = turning ? Math.sign(d1[0] * d2[1] - d1[1] * d2[0]) : 0;   // +1 right, -1 left (for the indicators)
  }
  const trafficCars = [];
  // Every traffic vehicle has a driver you can see: seated in cars, riding bikes and cycles.
  // The driver is a child of the vehicle body, so it follows the vehicle with no extra work per frame.
  // ---------- Drivers and riders: seated properly, feet on pedals, footpegs or the car floor ----------
  // Grip and footpeg points in bike body space (+x front, +y up, +z right side).
  const ikT = new THREE.Vector3(), ikPole = new THREE.Vector3();
  const riderY = (v, s) => v.def.seat[1] + 0.09 * s - 0.92 * s;   // model height so the hips rest on the saddle
  // Person space is the model's own space: +z forward (= bike +x), +x = bike -z, +y up.
  function poseRider(m, v, st = {}) {
    const u = m.userData, s = u.scale, hx = v.def.seat[0], y0 = riderY(v, s), b = BIKE[v.kind], L = u.legs, A = u.arms;
    const toP = (bx, by, bz) => ikT.set(-bz, by - y0, bx - hx);
    // Lean forward just enough that the hands reach the grips with the elbows a little bent (cached per person).
    if (u.leanFor !== v.kind) {
      let best = 0.3, err = 1e9;
      for (let k = 0; k <= 40; k++) {
        const lean = 0.1 + k * 0.025, shz = 0.52 * Math.sin(lean) * s, shy = (0.94 + 0.52 * Math.cos(lean)) * s;
        const dx = b.grip[0] - hx - shz, dy = b.grip[1] - y0 - shy, dz = b.grip[2] - 0.2 * s;
        const e = Math.abs(Math.hypot(dx, dy, dz) - 0.86 * 0.6 * s);
        if (e < err) { err = e; best = lean; }
      }
      u.lean = best; u.leanFor = v.kind;
    }
    P.pose(m, { mode: v.def.rider, phase: st.phase || 0, headYaw: st.headYaw || 0, headPitch: st.headPitch || 0 });
    u.spine.rotation.x = u.lean; u.head.rotation.x -= u.lean * 0.8;   // keep the eyes on the road
    m.updateMatrixWorld(true);
    const crank = v.mesh.userData.crank, a = crank ? crank.rotation.z : 0;
    for (let i = 0; i < 2; i++) {
      const sd = i ? -1 : 1, out = i ? 1 : -1;    // leg/arm 0 is on the bike's +z side
      if (crank) toP(-sd * 0.16 * Math.sin(a), 0.35 + sd * 0.16 * Math.cos(a) + 0.022, sd * 0.13);   // on the pedal
      else toP(b.peg[0], b.peg[1] + 0.03, sd * b.peg[2]);                                           // on the footpeg
      P.ik(m, L[i].hip, L[i].knee, ikT, ikPole.set(out * (crank ? 0.15 : 0.9), 0.1, 1), P.LEG, P.FOOT, 1);
      P.ik(m, A[i].sh, A[i].elbow, toP(b.grip[0], b.grip[1] + 0.02, sd * b.grip[2]), ikPole.set(out, -0.6, -0.4), P.ARM, P.HAND, -1);
    }
  }
  MC.poseRider = poseRider;
  // Car driver: on the right-hand seat cushion (we drive on the left), leaning back with the seat, feet on the
  // floor by the pedals and hands on the wheel. Everything stays inside the cabin and under the roof.
  function poseDriver(m, v) {
    const u = m.userData, s = u.scale, st = v.mesh.userData.door.seat, L = u.legs, A = u.arms;
    P.pose(m, { mode: "sit" });
    m.position.set(st.x, st.top + 0.09 * s - 0.5 * s, 0.4);
    u.spine.rotation.x = -st.recline; u.head.rotation.x = st.recline * 0.7;
    m.updateMatrixWorld(true);
    const toP = (bx, by, bz) => ikT.set(-(bz - 0.4), by - m.position.y, bx - st.x);
    const fy = st.floor + 0.005, dn = st.top + 0.07 * s - fy, reach = 0.84 * (P.LEG + Math.hypot(...P.HEEL)) * s;
    const fx = Math.min(st.x + Math.sqrt(Math.max(0.01, reach * reach - dn * dn)), st.footMax);
    const [wx, wy, wz] = st.wheel;
    for (let i = 0; i < 2; i++) {
      const out = i ? 1 : -1;
      P.ik(m, L[i].hip, L[i].knee, toP(fx, fy, 0.4 - out * 0.12), ikPole.set(out * 0.1, 1, 0.2), P.LEG, P.HEEL, 1);   // heel on the floor
      P.ik(m, A[i].sh, A[i].elbow, toP(wx, wy, wz - out * 0.16), ikPole.set(out, -0.8, -0.3), P.ARM, P.HAND, -1);
    }
  }
  MC.poseDriver = poseDriver;
  function addDriver(v) {
    // Drivers and riders wear trousers or shorts: a skirt hangs straight down from the hips and would poke
    // through the seat, the saddle or the car floor.
    const look = { female: MC.rand() < 0.45 }; look.bottom = MC.pick(["trousers", "trousers", "shorts"]);
    const m = P.make(look); m.userData.noUmb = true; m.userData.shadow.visible = false;
    m.rotation.y = Math.PI / 2;            // body +x is the front of the vehicle
    if (v.def.bike) { m.position.set(v.def.seat[0], riderY(v, m.userData.scale), 0); poseRider(m, v); }
    else poseDriver(m, v);
    m.traverse(o => { if (o.isMesh) o.castShadow = false; });
    v.mesh.userData.body.add(m); v.driver = m; v.driverLook = look;
  }
  function spawnTraffic(n, awayFrom, onlyKind) {
    const used = new Set();
    for (let k = 0; k < n * 6 && trafficCars.length < n; k++) {
      const i = Math.floor(MC.rand() * XR.length), j = Math.floor(MC.rand() * ZR.length);
      const nb = MC.pick(neighbours(i, j)); const key = [i, j, ...nb].join(",");
      if (used.has(key)) continue; used.add(key);
      const kind = onlyKind || MC.pick(["sedan", "sedan", "suv", "taxi", "sports", "sedan", "motorbike", "cycle"]);
      const probe = { from: [i, j], to: nb }; probe.next = planNext(probe); buildPath(probe);
      const [px, pz] = probe.path[0];
      // A new vehicle never appears on top of another one, or right next to you.
      if (vehicles.some(o => Math.hypot(o.x - px, o.z - pz) < 9)) continue;
      if (awayFrom && Math.hypot(px - awayFrom.x, pz - awayFrom.z) < 70) continue;
      const v = spawn(kind, 0, 0, 0, { traffic: true });
      Object.assign(v, probe);
      v.x = v.path[0][0]; v.z = v.path[0][1]; v.y = 0; v.yaw = v.head = v.headS = Math.atan2(v.path[1][0] - v.x, v.path[1][1] - v.z);
      v.cruise = kind === "cycle" ? rr(4.5, 6) : kind === "motorbike" ? rr(10, 13) : rr(9, 13); v.wait = 0;
      addDriver(v);
      trafficCars.push(v);
    }
  }
  spawnTraffic(MC.Q.traffic);
  MC.enterVehicle = v => enter(v);   // used by tests
  MC.addTraffic = kind => spawnTraffic(trafficCars.length + 1, null, kind);   // used by tests

  // ---------- Airport drop-off: a taxi, a motorbike and a cycle that use the sensor gate ----------
  // Loop (left-hand traffic): east along the airport road, left in through the gate's west lane, along the terminal
  // kerb (stop to drop someone off), round the turning circle by the control tower, back along the wall, out through
  // the east lane, right across to the westbound lane, U-turn and round again. They give way before pulling out.
  const G = W.GATE, inX = (G.lanes[0][0] + G.lanes[0][1]) / 2, outX = (G.lanes[1][0] + G.lanes[1][1]) / 2;
  const KERB = W.TERMINAL_Z + 12.8, BACK = -159.6, EB = ZR[0] - LANE, WB = ZR[0] + LANE;
  const shuttlePath = (() => {
    const pts = [];
    const line = (x, z) => pts.push([x, z]);
    const bez = (c, e, n = 8) => { const [sx, sz] = pts[pts.length - 1]; for (let k = 1; k <= n; k++) { const t = k / n, a = (1 - t) ** 2, b = 2 * (1 - t) * t, d = t * t; pts.push([a * sx + b * c[0] + d * e[0], a * sz + b * c[1] + d * e[1]]); } };
    line(-112, EB); line(-100, EB);
    bez([inX, EB], [inX, -158.5]); line(inX, -161);
    bez([inX, KERB], [inX + 5.5, KERB]); line(-75, KERB); pts.stopAt = pts.length - 1; line(-58, KERB);
    for (const p of [[-50, KERB - 1.4], [-43.5, KERB - 4], [-38.5, KERB - 1.6], [-38.6, BACK - 1.2], [-43, BACK + 0.6], [-52, BACK]]) line(...p);
    line(-80, BACK); pts.yieldAt = pts.length - 1;
    bez([outX, BACK], [outX, -154]);
    bez([outX, WB], [outX - 6.5, WB]); line(-115, WB); pts.uturnAt = pts.length - 1;
    for (let k = 1; k <= 8; k++) { const a = k / 8 * Math.PI; pts.push([-115 - Math.sin(a) * LANE, ZR[0] + Math.cos(a) * LANE]); }
    return pts;
  })();
  const shuttleLen = [0]; for (let i = 1; i <= shuttlePath.length; i++) { const [ax, az] = shuttlePath[i - 1], [bx, bz] = shuttlePath[i % shuttlePath.length]; shuttleLen.push(shuttleLen[i - 1] + Math.hypot(bx - ax, bz - az)); }
  const shuttles = [];
  ["taxi", "motorbike", "cycle"].forEach((kind, k) => {
    // Spread them round the loop.
    const want = shuttleLen[shuttleLen.length - 1] * (0.08 + k * 0.33);
    let i = 1; while (shuttleLen[i] < want) i++;
    const [ax, az] = shuttlePath[i - 1], [bx, bz] = shuttlePath[i % shuttlePath.length];
    const v = spawn(kind, ax, az, Math.atan2(bx - ax, bz - az), { traffic: true });
    Object.assign(v, { head: v.yaw, headS: v.yaw, path: shuttlePath, pi: i % shuttlePath.length, turn: 0, shuttle: true, stopT: 0, wait: 0, cruise: kind === "cycle" ? 5 : kind === "motorbike" ? 8 : 7.5 });
    addDriver(v); shuttles.push(v);
  });
  MC.shuttles = shuttles;
  const onRoad = (v, x0, x1, z0, z1) => v.x > x0 && v.x < x1 && v.z > z0 && v.z < z1;
  function updateShuttles(dt) {
    for (const car of shuttles) {
      if (!car.traffic || !vehicles.includes(car)) continue;   // stolen
      const P = car.path, others = vehicles.filter(o => o !== car && Math.abs(o.speed) > 0.3);
      // Hold points: the drop-off stop, giving way before pulling out of the gate, and before the U-turn.
      const hold = i => {
        if (i === P.stopAt) { if (car.dropped) return false; if (car.stopT <= 0) car.stopT = 6; car.stopT -= dt; if (car.stopT <= 0) { car.dropped = true; return false; } return true; }
        if (i === P.yieldAt) return others.some(o => onRoad(o, -118, -62, ZR[0] - 6.5, ZR[0] + 6.5));
        if (i === P.uturnAt) return others.some(o => onRoad(o, -140, -108, ZR[0] - 6.5, ZR[0] + 0.5));
        return false;
      };
      if (car.pi === P.uturnAt) car.dropped = false;
      let want = car.cruise;
      if (car.z < ZR[0] - W.ROAD / 2 + 0.5) want = Math.min(want, 4.5);                       // airport side: slow
      if (car.pi > P.uturnAt || car.pi === 0) want = Math.min(want, 3.5);                     // U-turn
      // Slow down for the next hold point (a smooth stop, not a jolt).
      for (const h of [P.stopAt, P.yieldAt, P.uturnAt]) if (car.pi === h) { const d = Math.hypot(P[h][0] - car.x, P[h][1] - car.z); want = Math.min(want, Math.max(1.2, d * 0.9)); }
      // The arm must be up before we roll under it.
      const lane = Math.abs(car.x - inX) < 3 ? 0 : Math.abs(car.x - outX) < 3 ? 1 : -1;
      if (lane >= 0 && Math.abs(car.z - G.armZ) < 4.5 && G.open[lane] < 0.9) want = 0;
      const ab = aheadBlocked(car);
      unjam(car, ab, dt);
      const sway = car.passing ? steerRound(car, dt) : 0;
      if (car.passing) want = Math.min(want, 3);
      if (ab) { want = 0; car.wait += dt; } else car.wait = 0;
      car.speed = brakeTo(car, want, ab, dt);
      let move = car.speed * dt;
      while (move > 0) {
        const [tx, tz] = P[car.pi], dx = tx - car.x, dz = tz - car.z, d = Math.hypot(dx, dz);
        if (d > 0.01) car.head = Math.atan2(dx, dz);
        if (d > move) { car.x += dx / d * move; car.z += dz / d * move; break; }
        car.x = tx; car.z = tz; move -= d;
        if (hold(car.pi)) { car.speed = 0; break; }
        car.pi = (car.pi + 1) % P.length;
      }
      if (car.speed === 0 && Math.hypot(P[car.pi][0] - car.x, P[car.pi][1] - car.z) < 0.01) hold(car.pi);   // keep counting the stop
      car.y = 0;
      { const h = car.head; if (sway) car.head = wrapAngle(h + sway * 0.3); faceAlong(car, dt); car.head = h; }   // nose turns a little while pulling out
      hitPeople(car, 0.05);
      placeMesh(car, dt);
      if (car.driver && car.kind === "cycle" && !car.far) poseRider(car.driver, car, { phase: car.spin * 0.5 });
    }
  }
  // Speed control for path followers. Braking for a light, a junction or a car ahead is smooth as before; braking
  // for a PERSON is real emergency braking (about 8 m/s2, like real brakes), so someone who steps out right in
  // front of a fast car can't always be missed, and gets knocked flying.
  function brakeTo(car, want, ab, dt) {
    const sp = damp(car.speed, want, want < car.speed ? 5 : 1.5, dt);
    return ab === "person" && want < car.speed ? Math.max(sp, car.speed - 8 * dt) : sp;
  }
  // Path followers (traffic and the airport shuttles) walk a polyline whose corners are 11-22 degrees apart.
  // Snapping the body to each new segment made every turn a series of little jerks (very visible on a thin
  // bike with its rider). Instead the body turns smoothly towards the path heading, the front wheels steer to
  // match the turn, and bikes lean into it the way a real rider does (tan lean = speed x turn rate / g).
  function faceAlong(car, dt) {
    if (car.head === undefined) car.head = car.yaw;
    if (car.headS === undefined) car.headS = car.yaw;
    // Two gentle smoothing stages (about 0.1 s in all), so a turn also starts and ends softly, not with a kick.
    const prev = car.yaw, k = 1 - Math.exp(-18 * dt);
    car.headS = wrapAngle(car.headS + wrapAngle(car.head - car.headS) * k);
    car.yaw = wrapAngle(prev + wrapAngle(car.headS - prev) * k);
    const rate = dt > 0 ? wrapAngle(car.yaw - prev) / dt : 0, sp = Math.abs(car.speed);
    const wantSteer = sp > 0.3 ? clamp(Math.atan(car.def.len * 0.6 * rate / sp) / 0.45, -1, 1) : 0;
    car.steer = damp(car.steer, wantSteer, 10, dt);
    if (car.def.bike) car.roll = damp(car.roll, clamp(Math.atan(car.speed * rate / 9.8), -0.45, 0.45), 8, dt);
  }
  // What is in the way just ahead? Returns the vehicle, "person", or false.
  // While steering round a stuck car (car.passing) that one car is ignored; everything else still counts.
  function aheadBlocked(car) {
    const s = Math.sin(car.yaw), c = Math.cos(car.yaw), look = 4.5 + Math.abs(car.speed) * 0.7;
    const check = (x, z, r) => { const dx = x - car.x, dz = z - car.z, fwd = dx * s + dz * c, side = Math.abs(dx * c - dz * s); return fwd > 1.5 && fwd < look + r && side < 1.3 + r; };
    for (const v of vehicles) {
      if (v === car) continue; if (Math.abs(v.x - car.x) > 25 || Math.abs(v.z - car.z) > 25) continue;
      if (v === car.passing) continue;
      for (const [x, z, r] of circlesOf(v)) if (check(x, z, r)) return v;
    }
    if (MC.onFoot() && check(player.x, player.z, 0.4)) return "person";
    if (MC.peopleAhead && MC.peopleAhead(check)) return "person";
    return false;
  }
  // ---------- Traffic jams that would never clear ----------
  // Traffic waits for whatever is ahead. That is right behind a car at a red light, but two cars that each wait
  // for the other (after a crash, or nose to nose) would wait for ever, and so would a car stuck behind an empty
  // car someone left in the lane. Follow the chain of "who waits for whom": if it loops back, or ends at an empty
  // vehicle, the jam is real. After 3 s the car steers round it: it pulls out sideways (away from the stuck car)
  // until it is clear of it, drives past slowly, then goes back to its lane. Far from you (out of sight) the car
  // is simply replaced by a new one somewhere else. Waiting for you, your vehicle, a person or a traffic light
  // is normal and is never "fixed".
  // Follow who-waits-for-whom (the vehicle ahead, the car that booked the junction, the car on the exit).
  function jamRoot(car) {
    const chain = [car];
    let b = car.blockedBy;
    for (let k = 0; k < 30 && b; k++) {
      if (b === "person" || b === "light" || b === player.vehicle) return null;   // waiting for someone who can move
      if (chain.includes(b)) return { root: "loop", chain: chain.slice(chain.indexOf(b)) };   // A waits for B ... waits for A
      if (!b.traffic) return Math.abs(b.speed) < 0.3 ? { root: "empty" } : null;   // a parked or left car in the way
      if (Math.abs(b.speed) > 0.5 || b.passing) return null;                          // the queue is moving
      chain.push(b); b = b.blockedBy;
    }
    return null;   // the front of the queue is waiting for a light or a free junction
  }
  MC.jamStats = { passes: 0, respawns: 0, unbook: 0 };
  MC.jamFar = 70;   // out of sight: beyond this a stuck car is quietly replaced (tests set it huge to see every jam)
  const respawnQ = [];
  function unjam(car, ab, dt) {
    car.aheadV = ab && ab !== "person" ? ab : null;
    car.blockedBy = ab || car.waitFor || null;
    // Out of sight and not moving for a long time (whatever the reason): replace it with a new car.
    if (!car.stallAt || Math.hypot(car.x - car.stallAt[0], car.z - car.stallAt[1]) > 3) { car.stallAt = [car.x, car.z]; car.stallT = 0; }
    car.stallT += dt;
    const far = Math.hypot(car.x - player.x, car.z - player.z) > MC.jamFar;
    if (far && car.stallT > 45 && !car.shuttle) { if (!respawnQ.includes(car)) respawnQ.push(car); return; }
    if (car.passing) return;
    // Slow gridlock (queues round a block that wait on each other through the lights): nothing has moved for
    // longer than a whole light cycle (22 s). Pull round a stuck car in front, or stop waiting for the junction.
    if (car.stallT > 25 && !car.shuttle) {
      const a = car.aheadV;
      if (a && a !== player.vehicle && (!a.traffic || a.stallT > 20)) { car.passing = a; car.passT = 0; car.passSide = 0; car.stallAt = null; MC.jamStats.passes++; return; }
      if (!a && car.waitFor && car.waitFor !== "light") { car.forceGoT = 8; car.stallAt = null; MC.jamStats.unbook++; return; }
    }
    const jam = car.blockedBy ? jamRoot(car) : null;
    car.jamT = jam ? (car.jamT || 0) + dt : 0;
    if (car.jamT < 3) return;
    if (far && !car.shuttle) { if (!respawnQ.includes(car)) respawnQ.push(car); return; }
    if (jam.root === "empty") { if (car.aheadV) { car.passing = car.aheadV; car.passT = 0; car.passSide = 0; car.jamT = 0; MC.jamStats.passes++; } return; }
    // A loop: only one car acts, the lowest id among those stuck behind a vehicle right in front of them.
    const movers = jam.chain.filter(m => m.aheadV && m.aheadV === m.blockedBy);
    if (!movers.length) {
      // Only junction bookings in the loop: the booking is given back.
      if (reserved.get(car.junction) && reserved.get(car.junction) !== car) { reserved.delete(car.junction); MC.jamStats.unbook++; }
      car.jamT = 0; return;
    }
    const first = movers.reduce((m, o) => o.id < m.id ? o : m);
    if (first !== car && car.jamT < 8) return;   // the other one pulls out (or, if it can't, after 8 s we do)
    if (!car.aheadV) return;
    car.passing = car.aheadV; car.passT = 0; car.passSide = 0; car.jamT = 0; MC.jamStats.passes++;
  }
  // Pull out to the side of the stuck car, drive past it, then let the path bring us back into the lane.
  function steerRound(car, dt) {
    const o = car.passing;
    const s = Math.sin(car.yaw), c = Math.cos(car.yaw), dx = o.x - car.x, dz = o.z - car.z;
    const fwd = dx * s + dz * c, side = dx * c - dz * s;   // side > 0: it is on our right
    const passed = fwd < -(car.def.len + o.def.len) / 2 - 0.5;
    if (passed || !vehicles.includes(o) || Math.hypot(dx, dz) > 18 || car.passT > 30) { car.passing = null; return 0; }
    if (Math.abs(car.speed) > 0.3) car.passT += dt;        // (waiting at a red light does not count)
    // Still in the way if any of its circles is ahead of us and inside our look-ahead lane (plus a little room).
    let inWay = false;
    for (const [x, z, r] of circlesOf(o)) {
      const f = (x - car.x) * s + (z - car.z) * c, sd = (x - car.x) * c - (z - car.z) * s;
      if (f > -car.def.len / 2 && Math.abs(sd) < 1.3 + r + 0.25) inWay = true;
    }
    let sway = 0;
    if (inWay) {
      // Which way: the side away from it, unless a wall is there.
      if (!car.passSide) car.passSide = side > 0 ? -1 : 1;
      const step = 2.4 * dt, mx = c * step * car.passSide, mz = -s * step * car.passSide;
      if (!staticBlocked(car, car.x + mx, car.z + mz, car.yaw)) { car.x += mx; car.z += mz; sway = car.passSide; }
      else if (car.passT < 0.5) car.passSide = -car.passSide;   // wall that side: try the other side
    }
    return sway;
  }
  function respawnJammed() {
    while (respawnQ.length) {
      const car = respawnQ.pop(), i = trafficCars.indexOf(car);
      if (i < 0 || !vehicles.includes(car)) continue;
      const n = trafficCars.length;
      trafficCars.splice(i, 1);
      for (const [k, holder] of reserved) if (holder === car) reserved.delete(k);
      if (car.driver) { const k = P.all.indexOf(car.driver); if (k >= 0) P.all.splice(k, 1); }
      removeVehicle(car);
      spawnTraffic(n, player);
      MC.jamStats.respawns++;
    }
  }
  let hornT = 0;
  function updateTraffic(dt) {
    for (const car of trafficCars) {
      // At the junction entry: wait until the junction is free and the exit lane is clear.
      let want = car.cruise;
      const ab = aheadBlocked(car);
      car.waitFor = null;
      // A car that booked the junction but is stuck behind someone before reaching it gives the booking back
      // (otherwise the car in front waits for it, and it waits for the car in front, for ever).
      const booked = car.pi === car.junctionAt && reserved.get(car.junction) === car;
      car.bookStuckT = booked && ab ? (car.bookStuckT || 0) + dt : 0;
      if (car.bookStuckT > 2) { reserved.delete(car.junction); car.bookStuckT = 0; }
      if (car.pi === car.junctionAt) {
        let holder = reserved.get(car.junction);
        // Traffic lights: north-south cars go on the NS green, east-west cars on the EW green.
        const ns = car.from[0] === car.to[0], phase = W.lightPhase ? W.lightPhase(MC.clock.t) : (ns ? "ns" : "ew");
        // Must wait: brake smoothly to the stop line (not anywhere along the block).
        const [ex0, ez0] = car.path[car.junctionAt], toLine = Math.hypot(car.x - ex0, car.z - ez0), stop = Math.max(0, toLine - 0.3) * 1.1;
        car.forceGoT = Math.max(0, (car.forceGoT || 0) - dt);
        if (holder && holder !== car && car.forceGoT > 0) { reserved.set(car.junction, car); holder = car; }   // gridlock breaker (see unjam)
        if (holder !== car && phase !== (ns ? "ns" : "ew")) { want = Math.min(want, stop); car.waitFor = "light"; }
        else if (holder && holder !== car) { want = Math.min(want, stop); car.waitFor = holder; }
        else {
          const ex = car.path[car.path.length - 1];
          // Don't block the junction: wait until the exit is clear (an empty parked car there never moves, so it doesn't count).
          const exitBusy = car.forceGoT > 0 ? null : vehicles.find(v => v !== car && Math.hypot(v.x - ex[0], v.z - ex[1]) < 6 && (v.traffic || v === player.vehicle || Math.abs(v.speed) > 0.3));
          if (exitBusy) { want = Math.min(want, stop); car.waitFor = exitBusy; }
          else if (toLine < 6 && !ab) reserved.set(car.junction, car);   // only the car at the front books it
        }
      }
      if (car.pi > car.junctionAt) want = Math.min(want, 7);   // slow round corners
      unjam(car, ab, dt);
      const sway = car.passing ? steerRound(car, dt) : 0;
      if (car.passing) want = Math.min(want, 3);   // steering round a stuck car: slowly
      if (ab) { want = 0; car.wait += dt; if (ab === "person" && car.wait > 2.5 && hornT <= 0 && Math.hypot(car.x - player.x, car.z - player.z) < 25) { MC.sfx("horn"); hornT = 4; } } else car.wait = 0;
      car.speed = brakeTo(car, want, ab, dt);
      // Follow the path.
      let move = car.speed * dt;
      while (move > 0 && car.pi < car.path.length) {
        const [tx, tz] = car.path[car.pi], dx = tx - car.x, dz = tz - car.z, d = Math.hypot(dx, dz);
        if (d <= move) {
          car.x = tx; car.z = tz; move -= d;
          if (car.pi === car.junctionAt && reserved.get(car.junction) !== car) { move = 0; car.speed = 0; break; }
          car.pi++;
        } else { car.x += dx / d * move; car.z += dz / d * move; move = 0; }
        if (d > 0.01) car.head = Math.atan2(dx, dz);
      }
      if (car.pi >= car.path.length) {
        // Left the junction: free it and plan the next block.
        if (reserved.get(car.junction) === car) reserved.delete(car.junction);
        car.from = car.to; car.to = car.next; car.next = planNext(car); buildPath(car); car.pi = 1;
      }
      car.y = 0;
      { const h = car.head; if (sway) car.head = wrapAngle(h + sway * 0.3); faceAlong(car, dt); car.head = h; }   // nose turns a little while pulling out
      hitPeople(car, 0.05);
      placeMesh(car, dt);
      if (car.driver && car.kind === "cycle" && !car.far) poseRider(car.driver, car, { phase: car.spin * 0.5 });
    }
    hornT -= dt;
  }

  // ---------- The plane: takes off, flies a lap round the city, lands and taxis back ----------
  // Airliner: lathe fuselage with a painted livery texture (windows, doors, cheatline, airline name),
  // swept wings with winglets, two engines with fans, swept tail, twin-wheel gear and flashing lights.
  const FL = 30, FR = 1.9;                           // fuselage length and radius
  const fusR = y => {                                // radius along the body, y from -15 (tail) to +15 (nose)
    if (y > 9.5) { const t = (y - 9.5) / 5.5; return FR * Math.sqrt(Math.max(0, 1 - t ** 2.2)); }
    if (y < -8) { const t = (-8 - y) / 7; return lerp(FR, 0.35, Math.pow(t, 1.4)); }
    return FR;
  };
  function liveryTex() {
    const [c, g] = MC.canvas(512, 1024), H = 1024, W2 = 512;
    const vY = y => (1 - (y + FL / 2) / FL) * H;     // body position -> canvas row (nose at the top)
    g.fillStyle = "#f4f6f8"; g.fillRect(0, 0, W2, H);
    g.fillStyle = "#c9cfd6"; g.fillRect(0, 0, W2 * 0.13, H); g.fillRect(W2 * 0.87, 0, W2 * 0.13, H);   // grey belly
    for (const u of [0.25, 0.75]) {
      const dir = u < 0.5 ? 1 : -1;                  // which way "up" runs on this side
      // Cheatline: blue and gold stripes under the windows.
      g.fillStyle = "#1864ab"; g.fillRect(W2 * (u - dir * 0.012) - (dir < 0 ? W2 * 0.035 : 0), vY(13.2), W2 * 0.035, vY(-12) - vY(13.2));
      g.fillStyle = "#f2c200"; g.fillRect(W2 * (u - dir * 0.03) - (dir < 0 ? W2 * 0.01 : 0), vY(12.5), W2 * 0.01, vY(-11) - vY(12.5));
      // Passenger windows.
      g.fillStyle = "#1d2a35";
      for (let y = -9; y <= 10; y += 0.52) { if (Math.abs(y - 9.6) < 0.4 || Math.abs(y + 7.8) < 0.4) continue; const x = W2 * (u + dir * 0.04); g.beginPath(); g.ellipse(x, vY(y), 4.5, 6.5, 0, 0, Math.PI * 2); g.fill(); }
      // Doors.
      g.strokeStyle = "#8a96a3"; g.lineWidth = 2;
      for (const y of [10.2, -8.4]) g.strokeRect(W2 * (u + dir * 0.005) - (dir < 0 ? W2 * 0.06 : 0), vY(y + 0.45), W2 * 0.06, vY(y - 0.45) - vY(y + 0.45));
      // Airline name, reading front to back from either side.
      g.save(); g.translate(W2 * (u + dir * 0.085), vY(6)); g.rotate(dir * Math.PI / 2);
      g.fillStyle = "#1864ab"; g.font = "bold 30px Arial"; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText("SUNNY AIR", 0, 0); g.restore();
    }
    // Cockpit windows round the nose.
    g.fillStyle = "#11181f";
    for (const [u0, u1] of [[0.33, 0.41], [0.425, 0.49], [0.51, 0.575], [0.59, 0.67]]) {
      g.beginPath(); g.moveTo(W2 * u0, vY(13.1)); g.lineTo(W2 * u1, vY(13.1)); g.lineTo(W2 * (u1 - 0.01), vY(13.7)); g.lineTo(W2 * (u0 + 0.01), vY(13.7)); g.closePath(); g.fill();
    }
    const t = MC.tex(c, false); t.anisotropy = 4; return t;
  }
  const planeMats = (() => {
    const fus = new THREE.MeshStandardMaterial({ map: liveryTex(), roughness: 0.35, metalness: 0.15 });
    const wing = MC.mat(0xe3e7eb, 0.4, 0.35), livery = MC.mat(0x1864ab, 0.4, 0.2), metal = MC.mat(0x9aa0a6, 0.3, 0.85), intake = MC.mat(0x1c1e22, 0.5, 0.6);
    const lamp = c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.5 });
    wing.side = THREE.DoubleSide; livery.side = THREE.DoubleSide;
    return { fus, wing, livery, metal, intake, red: lamp(0xff2020), green: lamp(0x20ff40), white: lamp(0xffffff) };
  })();
  // Flat swept surface from a planform outline [x, z] (wing, stabiliser), thickness th.
  function planform(pts, th, dihedral = 0) {
    const s = new THREE.Shape(); pts.forEach(([x, z], i) => i ? s.lineTo(x, z) : s.moveTo(x, z));
    const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelThickness: th * 0.3, bevelSize: th * 0.3, bevelSegments: 2 });
    g.rotateX(Math.PI / 2);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.abs(p.getX(i)) * dihedral);
    g.computeVertexNormals(); return g;
  }
  function makePlane() {
    const g = new THREE.Group(), M = planeMats, at = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
    const prof = []; for (let i = 0; i <= 48; i++) { const y = -FL / 2 + i / 48 * FL; prof.push(new THREE.Vector2(Math.max(0.001, fusR(y)), y)); }
    at(new THREE.LatheGeometry(prof, 28).rotateX(Math.PI / 2), M.fus, 0, 3.2, 0);
    // Wings (swept, with dihedral) and winglets.
    at(planform([[-16, -4.6], [-1.5, 3.2], [1.5, 3.2], [16, -4.6], [16, -6.1], [1.5, -3.4], [-1.5, -3.4], [-16, -6.1]], 0.32, 0.07), M.wing, 0, 2.5, 0);
    for (const sd of [-1, 1]) {
      const wl = at(planform([[0, 0], [0, -1.4], [-0.15, -1.6], [-0.15, -0.6]].map(([a, b]) => [b, a]), 0.12), M.livery, sd * 16, 3.6, -5);
      wl.rotation.set(0, 0, sd * Math.PI / 2);
    }
    // Horizontal tail and the fin with the airline colour.
    at(planform([[-6, -13.8], [-1, -11.2], [1, -11.2], [6, -13.8], [6, -14.9], [1, -13.7], [-1, -13.7], [-6, -14.9]], 0.22, 0.05), M.wing, 0, 3.6, 0);
    const fs = new THREE.Shape(); fs.moveTo(-9.8, 0); fs.lineTo(-13.3, 6.4); fs.lineTo(-14.9, 6.4); fs.lineTo(-14.6, -1.05); fs.closePath();   // root follows the tapering body down so it sits in it
    const fin = new THREE.ExtrudeGeometry(fs, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2 });
    fin.translate(0, 0, -0.15).rotateY(-Math.PI / 2); at(fin, M.livery, 0, 4.5, 0);
    // Engines: nacelle with intake lip, dark fan, pylon and exhaust cone.
    for (const sd of [-1, 1]) {
      const x = sd * 6.6, np = []; for (let i = 0; i <= 12; i++) { const t = i / 12; np.push(new THREE.Vector2(1.05 - 0.12 * t * t + (t < 0.1 ? -0.1 * (1 - t / 0.1) : 0), -2 + t * 4.2)); }
      at(new THREE.LatheGeometry(np, 20).rotateX(Math.PI / 2), M.wing, x, 1.55, 1.2).material.side = THREE.DoubleSide;
      at(new THREE.CylinderGeometry(0.95, 0.95, 0.05, 20).rotateX(Math.PI / 2), M.intake, x, 1.55, 3.0);
      at(new THREE.ConeGeometry(0.28, 0.5, 12).rotateX(Math.PI / 2), M.metal, x, 1.55, 3.1);
      at(new THREE.ConeGeometry(0.55, 1.2, 14).rotateX(-Math.PI / 2), M.metal, x, 1.55, -1.3);
      at(new THREE.TorusGeometry(1.0, 0.07, 6, 20), M.livery, x, 1.55, 2.6);
      at(new THREE.BoxGeometry(0.25, 0.9, 3.2), M.wing, x, 2.25, 0.4);
    }
    // Lights: red left, green right, white strobes on tips and tail, red beacons top and bottom.
    const red = at(new THREE.SphereGeometry(0.15, 8, 6), M.red, -16.05, 3.6, -4.9), green = at(new THREE.SphereGeometry(0.15, 8, 6), M.green, 16.05, 3.6, -4.9);
    const strobes = [at(new THREE.SphereGeometry(0.12, 8, 6), M.white, -16.05, 3.6, -5.6), at(new THREE.SphereGeometry(0.12, 8, 6), M.white, 16.05, 3.6, -5.6), at(new THREE.SphereGeometry(0.12, 8, 6), M.white, 0, 3.4, -15.1)];
    const beacons = [at(new THREE.SphereGeometry(0.16, 8, 6), M.red, 0, 5.15, 1), at(new THREE.SphereGeometry(0.16, 8, 6), M.red, 0, 1.25, -2)];
    for (const m of [red, green, ...strobes, ...beacons]) m.userData.keep = true;
    // Landing gear: nose leg and two main legs with twin wheels.
    const gear = new THREE.Group(); g.add(gear);
    for (const [x, z, twin] of [[0, 11.2, 1], [-2.6, -1, 1], [2.6, -1, 1]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.2, 8), M.metal); leg.position.set(x, 1.65, z); gear.add(leg);
      for (const o of [-0.32, 0.32]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.36, 16).rotateZ(Math.PI / 2), tyreM); w.position.set(x + o, 0.55, z); gear.add(w);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.38, 12).rotateZ(Math.PI / 2), M.metal); hub.position.set(x + o, 0.55, z); gear.add(hub);
      }
      const ax = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 6).rotateZ(Math.PI / 2), M.metal); ax.position.set(x, 0.55, z); gear.add(ax);
    }
    MC.joinChildren(gear); MC.joinChildren(g);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    for (const m of [red, green, ...strobes, ...beacons]) m.castShadow = false;
    scene.add(g);
    return { g, gear, strobes, beacons };
  }
  // Flashing: strobes double-flash every second, beacons pulse.
  function flashPlane(p, t) {
    const s = t % 1.2, on = s < 0.06 || (s > 0.14 && s < 0.2);
    for (const m of p.strobes) m.visible = on;
    const b = (t * 1.1) % 1 < 0.15; for (const m of p.beacons) m.visible = b;
  }
  const plane = makePlane(), parkedPlanes = [];
  // Two more planes parked at the terminal (solid).
  for (const [x, z, yaw] of W.planeStands) {
    const pl = makePlane(); pl.g.position.set(x, 0, z); pl.g.rotation.y = yaw; parkedPlanes.push(pl);
    for (let o = -12; o <= 13; o += 5) W.addCircle(x + Math.sin(yaw) * o, z + Math.cos(yaw) * o, 2.1, 6, "plane");
    for (const w of [-7, 7]) W.addCircle(x + Math.cos(yaw) * w, z - Math.sin(yaw) * w, 1.5, 3, "plane-engine");
  }
  // ---------- Flight path ----------
  // The ground track is built like a pilot flies it, from straight legs and constant-radius turns (so the bank
  // angle can come from the real turn rate), with a separate height profile and speed profile along the track:
  //   take-off roll east from the hold point, rotate at Vr, lift off, climb straight out past the east wall,
  //   right-hand circuit (east side, downwind over the sea, west side), long straight final lined up with the
  //   runway on a 5 degree glide slope, flare, touchdown on the main wheels, nose wheel down, rollout with brakes,
  //   U-turn off the end onto the taxiway, taxi back and U-turn onto the runway hold point.
  // Everything is sampled every metre into tables, so a frame only looks values up.
  const RW = W.RW, TW = W.TW, DEG = Math.PI / 180;
  const FP = (() => {
    const X = [], Z = [], PSI = [], K = [];
    let x = -200, z = RW, psi = Math.PI / 2;   // hold point, nose east
    const mark = {};
    const push = k => { X.push(x); Z.push(z); PSI.push(psi); K.push(k); };
    function line(len) { for (let i = 0; i < Math.round(len); i++) { push(0); x += Math.sin(psi); z += Math.cos(psi); } }
    // Right turns have a falling heading (psi = atan2(dx, dz)).
    function arc(R, deg, dir) {
      const k = (dir === "R" ? -1 : 1) / R, n = Math.round(R * deg * DEG), ds = R * deg * DEG / n;   // steps of about a metre, exact angle
      for (let i = 0; i < n; i++) {
        push(k);
        const p1 = psi + k * ds;
        x += (Math.cos(psi) - Math.cos(p1)) / k; z += (Math.sin(p1) - Math.sin(psi)) / k; psi = p1;
      }
    }
    line(620); mark.turn1 = X.length;
    arc(170, 90, "R"); line(200); arc(170, 90, "R"); mark.down = X.length;
    line(990); mark.base = X.length;
    arc(170, 90, "R"); line(200); arc(170, 90, "R"); mark.final = X.length;   // lined up with the runway at x = -570
    mark.td = mark.final + 450;                                              // touchdown at x = -120 (the west wall is crossed 11 m up)
    line(670); mark.exit = X.length;                                         // rollout ends at x = 100
    arc(11.5, 180, "R"); mark.taxi = X.length;
    line(305); arc(11.5, 180, "R"); line(5);
    mark.end = X.length;
    return { X, Z, PSI, K, mark, L: X.length, end: [x, z] };
  })();
  const M8 = FP.mark;
  // Monotone cubic (PCHIP) through [s, value] points: smooth, and never overshoots (no dips under the runway).
  function pchip(pts) {
    const n = pts.length, h = [], d = [], m = [];
    for (let i = 0; i < n - 1; i++) { h[i] = pts[i + 1][0] - pts[i][0]; d[i] = (pts[i + 1][1] - pts[i][1]) / h[i]; }
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]);
    return s => {
      if (s <= pts[0][0]) return pts[0][1]; if (s >= pts[n - 1][0]) return pts[n - 1][1];
      let i = 0; while (s > pts[i + 1][0]) i++;
      const t = (s - pts[i][0]) / h[i], t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * pts[i + 1][1] + (t3 - t2) * h[i] * m[i + 1];
    };
  }
  const S_LO = 294;                                     // lift-off, 294 m down the runway (x = 94); 14 m up over the east wall
  const GLIDE = Math.tan(5 * DEG), TD = M8.td, FIN = M8.final;
  const heightAt = (() => {
    const f = pchip([
      [S_LO, 0], [S_LO + 40, 1.2], [S_LO + 100, 6.5], [S_LO + 170, 16], [M8.turn1, 30], [M8.turn1 + 267, 64], [M8.turn1 + 467, 88], [M8.down, 100],
      [M8.base, 100], [M8.base + 267, 76], [M8.base + 467, 57], [FIN, 450 * GLIDE],
      [FIN + 150, 300 * GLIDE], [FIN + 300, 150 * GLIDE],   // straight 5 degree glide slope
      [TD - 60, 4.4], [TD - 32, 1.6], [TD - 14, 0.4], [TD, 0],   // flare: the sink rate dies away to a gentle touchdown
    ]);
    return s => (s <= S_LO || s >= TD ? 0 : Math.max(0, f(s)));
  })();
  // Speed profile (m/s). Between points the speed changes at a constant rate (v squared is linear in distance).
  const SPD = [[0, 0], [S_LO, 42], [M8.turn1, 58], [M8.turn1 + 267, 65], [M8.base, 65], [M8.base + 267, 60], [M8.base + 467, 54], [FIN, 48], [TD, 40],
    [M8.exit, 8], [M8.taxi, 6], [M8.taxi + 140, 9], [M8.taxi + 305, 6], [M8.end - 5, 4], [M8.end, 0]];
  const speedAt = s => { let i = 0; while (i < SPD.length - 2 && s > SPD[i + 1][0]) i++; const [s0, v0] = SPD[i], [s1, v1] = SPD[i + 1], t = clamp((s - s0) / (s1 - s0), 0, 1); return Math.sqrt(v0 * v0 + (v1 * v1 - v0 * v0) * t); };
  const V_R = 36, S_ROT = V_R * V_R / (2 * 42 * 42 / (2 * S_LO));   // where the take-off roll reaches Vr
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  // Angle of attack along the flight (how far the nose sits above the flight path).
  const alphaAt = s => s < M8.turn1 ? lerp(8.5, 3, smooth((s - S_LO) / 160)) : s < FIN ? lerp(3, 2.2, smooth((s - M8.turn1) / 200)) : s < TD - 60 ? lerp(2.2, 5, smooth((s - FIN) / 100)) : lerp(5, 7.5, smooth((s - (TD - 60)) / 60));
  const gammaAt = s => Math.atan((heightAt(s + 1.5) - heightAt(s - 1.5)) / 3);
  const TD_PITCH = 7.5 * DEG + Math.atan((heightAt(TD - 0.5) - heightAt(TD - 3.5)) / 3);
  // Target nose-up pitch (radians) at a point of the flight.
  function pitchAt(s) {
    if (s < S_ROT) return 0;                                                       // nose wheel on the runway
    if (s < S_LO) return 8.5 * DEG * smooth((s - S_ROT) / (S_LO - S_ROT));          // rotation about the main wheels
    if (s < TD) return gammaAt(s) + alphaAt(s) * DEG;
    if (s < TD + 70) return TD_PITCH * (1 - smooth((s - TD) / 70));                // nose wheel lowered after touchdown
    return 0;
  }
  const sample = (A, s) => { const i = clamp(Math.floor(s), 0, FP.L - 1), j = (i + 1) % FP.L, t = s - Math.floor(s); return A[i] + (A[j] - A[i]) * t; };
  // Heading along the path. The table keeps adding up the turns (it ends two full circles below where it starts),
  // so between the last sample and the first one the step is taken the short way round. Before, the last metre
  // of the taxi back blended -7pi/2 into pi/2 and the plane spun round twice on the spot at the hold point.
  const wrapPi = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
  const sampleYaw = s => { const i = clamp(Math.floor(s), 0, FP.L - 1), j = (i + 1) % FP.L, t = s - Math.floor(s); return FP.PSI[i] + wrapPi(FP.PSI[j] - FP.PSI[i]) * t; };
  let planeS = 0, planeHold = 8, planeSpeed = 0, planePitch = 0, planeBank = 0;
  const planePos = new THREE.Vector3(), MAIN = new THREE.Vector3(), tmpE = new THREE.Euler(0, 0, 0, "YXZ");
  // ---------- The plane is solid, and never drives into anything ----------
  // Footprint of the plane seen from above, in its own frame (x = right wing, z = nose), around the group origin
  // (1 m ahead of the main wheels): fuselage, wings, engines and the tail plane, with a safety margin. The whole
  // plane fits in a circle of 17.5 m round the main wheels.
  const WING = [[-16, -4.6], [-1.5, 3.2], [1.5, 3.2], [16, -4.6], [16, -6.1], [1.5, -3.4], [-1.5, -3.4], [-16, -6.1]];
  const HTAIL = [[-6, -13.8], [-1, -11.2], [1, -11.2], [6, -13.8], [6, -14.9], [1, -13.7], [-1, -13.7], [-6, -14.9]];
  const PLANE_PAD = 0.3;
  function polyHit(P, x, z, r) {
    let inside = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [ax, az] = P[j], [bx, bz] = P[i];
      if ((az > z) !== (bz > z) && x < ax + (z - az) / (bz - az) * (bx - ax)) inside = !inside;
      const ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1);
      if ((ax + ex * t - x) ** 2 + (az + ez * t - z) ** 2 < r * r) return true;
    }
    return inside;
  }
  // Does a circle (x, z, r) touch a plane whose group origin is at (gx, gz) facing yaw?
  function planeFoot(gx, gz, yaw, x, z, r) {
    const dx = x - gx, dz = z - gz;
    if (dx * dx + dz * dz > (17.5 + r) ** 2) return false;
    const s = Math.sin(yaw), c = Math.cos(yaw), lx = dx * c - dz * s, lz = dx * s + dz * c;
    r += PLANE_PAD;
    if (lz > -15 - r && lz < 15 + r && Math.abs(lx) < fusR(clamp(lz, -15, 15)) + r) return true;                 // fuselage
    for (const ex of [-6.6, 6.6]) if ((lx - ex) ** 2 + (lz - clamp(lz, -2.5, 2.3)) ** 2 < (1.1 + r) ** 2) return true;   // engines
    if (lz < 3.2 + r && lz > -6.1 - r && polyHit(WING, lx, lz, r)) return true;
    if (lz < -11.2 + r && Math.abs(lx) < 6 + r && polyHit(HTAIL, lx, lz, r)) return true;
    return false;
  }
  MC.planeFoot = planeFoot;
  MC.planeHit = (x, z, r) => {
    for (const p of parkedPlanes) if (planeFoot(p.g.position.x, p.g.position.z, p.g.rotation.y, x, z, r)) return true;
    if (planePos.y > 3) return false;
    return planeFoot(plane.g.position.x, plane.g.position.z, plane.g.rotation.y, x, z, r);
  };
  // Everything the plane must not run into: you (on foot or in any vehicle), all vehicles, and people.
  const obs = [];
  function gatherObstacles(range) {
    obs.length = 0;
    const near = (x, z) => (x - planePos.x) ** 2 + (z - planePos.z) ** 2 < (range + 20) ** 2;
    if (MC.onFoot() && near(player.x, player.z)) obs.push([player.x, player.z, 0.4, "you"]);
    for (const v of vehicles) {
      if (!near(v.x, v.z)) continue;
      for (const [cx, cz, cr] of circlesOf(v)) obs.push([cx, cz, cr, v === player.vehicle ? "you" : "car"]);
    }
    for (const n of MC.npcs || []) if (n.state !== "swim" && near(n.x, n.z)) obs.push([n.x, n.z, n.state === "lie" || n.state === "ko" ? 1 : 0.35, "person"]);
    return obs;
  }
  // How far the plane can move along its path before it would touch something (Infinity = clear). Only the parts
  // of the path where the plane is lower than 5 m count (higher up it passes safely over cars and people).
  const LOW = 5;
  function clearRun(maxAdv) {
    if (!gatherObstacles(maxAdv).length) return { d: Infinity };
    for (let a = 0; a <= maxAdv; a += 1) {
      const s = planeS + a; if (s > FP.L - 0.01) break;
      if (heightAt(s) > LOW) continue;
      const psi = sampleYaw(s), gx = sample(FP.X, s) + Math.sin(psi), gz = sample(FP.Z, s) + Math.cos(psi);
      for (const o of obs) if (planeFoot(gx, gz, psi, o[0], o[1], o[2])) return { d: a, who: o[3] };
    }
    return { d: Infinity };
  }
  // Go-around: if the runway is not clear on final approach, the plane climbs away straight ahead along the
  // runway and joins the normal climb-out, then flies the circuit again and tries another landing.
  const GA_S = M8.turn1 - 60, GA_X = FP.X[GA_S], GA_H = heightAt(GA_S), GA_V = speedAt(GA_S);
  let ga = null, planeHornT = 0, waitT = 0, rto = false;   // rto: a rejected take-off
  const easeOut = t => 1 - (1 - t) * (1 - t);
  function goAround(why) {
    ga = { x0: MAIN.x, h0: MAIN.y, v0: planeSpeed, z0: MAIN.z, x: MAIN.x, h: MAIN.y };
    gaStats.count++;
    if (why === "you" && Math.hypot(player.x - MAIN.x, player.z - MAIN.z) < 700) MC.toast("✈️ Sunny Air is going around: the runway is not clear!", 3200);
  }
  const gaStats = { count: 0 };
  // Air travel hooks (mc-travel.js): the plane waits at the stand while people get off and on (flight.busy), and
  // tells the travel system when it has landed, is back at the stand and has taken off.
  const flight = MC.flight = { busy: null, onLand: null, onStand: null, onTakeoff: null, plane: plane.g, stand: { x: FP.X[0], z: FP.Z[0], psi: FP.PSI[0] },
    atStand: () => planeS === 0 && planeHold > 0 && !ga,
    // For a passenger (mc-fly.js): jump ahead in the circuit to 250 m before the final approach (only while flying
    // the circuit, never on the ground or on final), and where along the flight the plane is.
    skip: () => { if (ga || planeS <= S_LO + 200 || planeS >= FIN - 250) return false; planeS = FIN - 250; planeSpeed = speedAt(planeS); return true; },
    s: () => planeS, marks: { S_LO, FIN: M8.final, TD: M8.td, L: FP.L }, phase: () => ga ? "air" : rto ? "roll" : planeS === 0 ? "stand" : planeS < S_LO ? "roll" : planeS < TD ? "air" : "taxi" };
  const BRAKE = 3.5;   // m/s^2 the plane can always brake with on the ground
  function updatePlane(dt) {
    planeHornT -= dt;
    if (ga) {
      // Straight climb along the runway line into the normal climb-out.
      const t = clamp((ga.x - ga.x0) / (GA_X - ga.x0), 0, 1), v = Math.max(45, lerp(ga.v0, GA_V, t));
      planeSpeed = v; ga.x += v * dt;
      const t2 = clamp((ga.x - ga.x0) / (GA_X - ga.x0), 0, 1);
      ga.h = ga.h0 + (GA_H - ga.h0) * easeOut(t2);
      const gamma = Math.atan((GA_H - ga.h0) * 2 * (1 - t2) / (GA_X - ga.x0));
      MAIN.set(ga.x, ga.h, lerp(ga.z0, FP.Z[GA_S], t2));
      planeBank += (0 - planeBank) * Math.min(1, dt * 0.9);
      planePitch += (gamma + 4 * DEG - planePitch) * Math.min(1, dt * 3);
      tmpE.set(-planePitch, Math.PI / 2, planeBank);
      plane.g.rotation.copy(tmpE);
      const off = new THREE.Vector3(0, 0, -1).applyEuler(tmpE);
      planePos.copy(MAIN); plane.g.position.copy(MAIN).sub(off);
      plane.gear.visible = ga.h < 25;
      if (ga.x >= GA_X) { planeS = GA_S; ga = null; }
      MC.mapMarkers.push({ x: planePos.x, z: planePos.z, color: "#e9ecef", r: 4 });
      return;
    }
    const s0 = planeS;
    if (planeHold > 0) { planeHold -= dt; planeSpeed = 0; if (planeHold <= 0 && flight.busy && flight.busy()) planeHold = 0.1; }
    else {
      let want = Math.max(speedAt(planeS), planeS < 20 ? 3 : 0.8), room = Infinity;
      if (planeS >= FIN && planeS < TD) {
        // On final: the whole runway (down to the end of the landing roll) must be clear, or go around.
        const c = clearRun(M8.exit + 25 - planeS);
        if (c.d < Infinity) { goAround(c.who); return updatePlane(0); }
        planeSpeed = want;
      } else if (planeS < S_LO || planeS >= TD) {
        // On the ground (taxi, take-off roll, landing roll): look ahead as far as it takes to stop, and brake so the
        // plane always stops at least 6 m short of anything in its way. A take-off is rejected the same way.
        const c = clearRun(Math.min(FP.L, Math.max(planeSpeed, want) ** 2 / (2 * BRAKE) + 40));
        room = c.d - 6;
        // Something on the runway or under the climb-out: the take-off is rejected and the plane stays on the ground.
        if (planeS < S_LO && c.d < Infinity) { room = Math.min(room, S_LO - 1 - planeS); if (planeS > 20) rto = true; }
        // Stopped too far down the runway to take off again: taxi to the end, turn and taxi back to the hold point.
        if (rto && planeS < S_LO && planeSpeed < 0.3 && c.d === Infinity && planeS > 170) { planeS = TD + (FP.X[Math.floor(planeS)] - FP.X[TD]); want = 0; }
        if (rto && planeS >= TD) want = Math.min(want, 9);
        const cap = room > 0 ? Math.sqrt(2 * BRAKE * room) : 0;
        if (cap < want) {
          want = cap; waitT += dt;
          if (c.who === "you" && planeSpeed < 2 && planeHornT <= 0 && Math.hypot(player.x - planePos.x, player.z - planePos.z) < 90) {
            MC.sfx("horn"); planeHornT = 5;
            if (waitT > 1.5) MC.toast("✈️ The plane is waiting for you to clear the way.", 2600);
          }
        } else waitT = 0;
        const up = planeS < S_LO && planeS > 20 ? 6 : 1.5;   // speeding up: take-off power, or gently when taxiing
        planeSpeed = want > planeSpeed ? Math.min(want, planeSpeed + up * dt) : want;
      } else planeSpeed = want > planeSpeed ? Math.min(want, planeSpeed + 6 * dt) : want;   // climbing away
      planeS += Math.min(planeSpeed * dt, Math.max(0, room));
      if (planeS >= FP.L - 0.01) { planeS = 0; if (rto) { rto = false; planeHold = 6; } else { planeHold = 25; if (flight.onStand) flight.onStand(); } }
      else if (rto && s0 < S_LO && planeS >= S_LO) rto = false;   // took off normally after all   // back at the hold point: wait before the next flight
      else if (s0 < S_LO && planeS >= S_LO && flight.onTakeoff) flight.onTakeoff();
      else if (s0 < TD && planeS >= TD && flight.onLand) flight.onLand();
    }
    const s = planeS, y = heightAt(s), psi = sampleYaw(s);
    MAIN.set(sample(FP.X, s), y, sample(FP.Z, s));   // where the main wheels touch (or would touch)
    // Bank from the turn rate (coordinated turn: tan(bank) = v^2 / (g R)), rolled in and out smoothly, kept small near the ground.
    const k = FP.K[clamp(Math.floor(s), 0, FP.L - 1)], v = Math.max(planeSpeed, speedAt(s));
    const bankWant = y > 1 ? clamp(Math.atan(v * v * -k / 9.81), -0.45, 0.45) * clamp(y / 15, 0, 1) : 0;
    planeBank += (bankWant - planeBank) * Math.min(1, dt * 0.9);
    const pw = pitchAt(s);
    planePitch += (pw - planePitch) * Math.min(1, dt * 6);
    // Turn the plane about its main wheels (so rotating for take-off lifts the nose, not the whole plane).
    tmpE.set(-planePitch, psi, planeBank);
    plane.g.rotation.copy(tmpE);
    const off = new THREE.Vector3(0, 0, -1).applyEuler(tmpE);
    planePos.copy(MAIN);
    plane.g.position.copy(MAIN).sub(off);
    plane.gear.visible = y < 25;
    MC.mapMarkers.push({ x: planePos.x, z: planePos.z, color: "#e9ecef", r: 4 });
  }
  W.flightPath = { FP, heightAt, pitchAt, speedAt, S_LO, S_ROT, TD };   // for the tests
  MC.planes = { flying: plane.g, parked: parkedPlanes.map(p => p.g) };   // for the tests

  // ---------- Engine sound ----------
  let eng = null;
  function engineSound(v) {
    const a = MC.audio && MC.audio(); if (!a) return;
    if (!eng) {
      const o = a.ctx.createOscillator(), o2 = a.ctx.createOscillator(), f = a.ctx.createBiquadFilter(), g = a.ctx.createGain();
      o.type = "sawtooth"; o2.type = "square"; f.type = "lowpass"; f.frequency.value = 600; g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(a.out); o.start(); o2.start();
      eng = { o, o2, g, f };
    }
    const on = v && !v.def.bike ? 1 : v && v.kind === "motorbike" ? 1.2 : 0;
    const sp = v ? Math.abs(v.speed) / v.def.max : 0;
    const t = a.ctx.currentTime;
    eng.o.frequency.setTargetAtTime(38 + sp * 120 * (v && v.kind === "motorbike" ? 1.6 : 1), t, 0.08);
    eng.o2.frequency.setTargetAtTime(19 + sp * 60, t, 0.08);
    eng.g.gain.setTargetAtTime(on * (0.04 + sp * 0.05), t, 0.1);
  }

  // ---------- Player driving ----------
  const keys = window.MetroCity.keys;
  addEventListener("keydown", e => { if (e.key.toLowerCase() === "h" && player.vehicle && !e.repeat) MC.sfx("horn"); });
  function updatePlayerVehicle(dt) {
    const v = player.vehicle;
    if (!v) return;
    const inp = MC.input;
    if (inp.act) { inp.act = false; exit(); if (!player.vehicle) return; }
    drive(v, dt, { fwd: inp.fwd, turn: inp.turn, hand: keys.has(" ") || inp.jump });
    inp.jump = false;
    // Head look still works; it slowly returns to straight ahead while driving fast.
    player.headYaw += inp.lookX * 1.9 * dt; player.headPitch = clamp(player.headPitch + inp.lookY * 1.3 * dt, -0.6, 0.8);
    if (Math.abs(v.speed) > 8 && !inp.lookX) player.headYaw = damp(player.headYaw, 0, 0.8, dt);
    player.headYaw = clamp(player.headYaw, -2.6, 2.6);
    player.x = v.x; player.z = v.z; player.y = v.y;
    $("speedo").textContent = `${Math.round(Math.abs(v.speed) * 3.6)} km/h`;
    // Rider on bikes and cycles; inside cars you're hidden.
    const m = player.model;
    m.visible = !!v.def.bike;   // the rider is posed after placeMesh (below), so the feet follow this frame's pedals
  }
  // The rider is glued to the bike: the seat point and the rotation both come from the bike body's own
  // world matrix (after placeMesh), so leaning, wheelies and ramps can never pull the rider off the seat.
  const seatP = new THREE.Vector3(), riderQ = new THREE.Quaternion(), faceFwd = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();
  function placeRider(v) {
    const m = player.model, body = v.mesh.userData.body;
    body.updateWorldMatrix(true, false);
    seatP.set(v.def.seat[0], riderY(v, m.userData.scale), 0).applyMatrix4(body.matrixWorld);   // body space: +x is the front of the bike
    body.matrixWorld.decompose(tmpP, riderQ, tmpS);
    m.position.copy(seatP); m.quaternion.copy(riderQ).multiply(faceFwd);
  }

  MC.systems.push({
    update(dt) {
      updatePlayerVehicle(dt);
      for (const v of vehicles) if (!v.traffic && v !== player.vehicle && (!v.onGround || Math.abs(v.speed) > 0.05)) { drive(v, dt, { fwd: 0, turn: 0, hand: true }); placeMesh(v, dt); }
      for (const v of vehicles) if (v.doorT > 0) updateDoor(v, dt);
      if (player.vehicle) {
        const v = player.vehicle;
        placeMesh(v, dt);
        if (v.def.bike) { poseRider(player.model, v, { phase: v.spin * 0.5, headYaw: clamp(player.headYaw, -1.2, 1.2), headPitch: player.headPitch }); placeRider(v); }
      }
      updateTraffic(dt);
      updateShuttles(dt);
      respawnJammed();
      separate(dt);
      updatePlane(dt);
      flashPlane(plane, MC.clock.t); for (const p of parkedPlanes) flashPlane(p, MC.clock.t + 0.4);
      upkeepShowroom(dt);
      engineSound(player.vehicle);
      // Hide far vehicles (cheaper); traffic dots on the map.
      for (const v of vehicles) {
        const d = Math.hypot(v.x - player.x, v.z - player.z);
        v.mesh.visible = d < MC.Q.draw * 0.55;
        const far = d > 55, u = v.mesh.userData;
        if (v.far !== far) { v.far = far; for (const w of u.wheels) w.visible = !far; u.farWheels.visible = far; if (v.driver) v.driver.visible = !far; if (u.trimMesh) u.trimMesh.visible = !far; }
        // Only nearby vehicles cast shadows (the shadow pass is a big part of the GPU's work).
        const cast = d < 45;
        if (v.cast !== cast) { v.cast = cast; v.mesh.traverse(o => { if (o.isMesh && o !== v.mesh.userData.shadow) o.castShadow = cast; }); }
        if (v.slot && d < 60) continue;
      }
      if (player.vehicle) MC.mapMarkers.push({ x: player.vehicle.x, z: player.vehicle.z, color: "#ffd43b", r: 2 });
    },
  });
  // Is a moving vehicle that casts a real shadow on screen? The shadow map is normally redrawn only every few
  // frames (it is a big part of the GPU's work); that is fine for buildings and trees, but a moving vehicle's
  // shadow then lags behind it and jumps forward every few frames, which made bikes and their riders look
  // jerky. While one is in view the game redraws the shadow map every frame.
  const camFr = new THREE.Frustum(), camPV = new THREE.Matrix4(), castSph = new THREE.Sphere();
  MC.movingCaster = cam => {
    let ready = false;
    for (const v of vehicles) {
      if (!v.cast || !v.mesh.visible || (Math.abs(v.speed) < 0.05 && v.onGround && !v.doorT)) continue;
      if (!ready) { ready = true; cam.updateMatrixWorld(); camPV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); camFr.setFromProjectionMatrix(camPV); }
      castSph.center.set(v.x, v.y + 1, v.z); castSph.radius = v.def.len * 0.6 + 2.5;   // + room for its shadow on the road
      if (camFr.intersectsSphere(castSph)) return true;
    }
    return false;
  };
  // Test hooks.
  Object.assign(window.MetroCity, { vehicles, enter, exit, steal, drive, blocked, trafficCars, plane: () => ({ pos: planePos.clone(), s: planeS, L: FP.L, speed: planeSpeed, pitch: planePitch, bank: planeBank, yaw: plane.g.rotation.y, hold: planeHold, g: plane.g, ga: !!ga, rto, goArounds: gaStats.count }),
    planeSet: (s, hold = 0, speed = speedAt(s)) => { planeS = s; planeHold = hold; planeSpeed = speed; ga = null; rto = false; }, planeMarks: { ...M8, FIN, TD, S_LO } });
})();
