// Metro City people: realistic jointed humans (about 1.78 m), their poses and animation, and ducks.
(function () {
  const MC = window.MC, THREE = MC.THREE;
  const P = MC.People = {};
  const TAU = Math.PI * 2;

  // Shared shapes (built once).
  const G = {
    thigh: new THREE.CapsuleGeometry(0.075, 0.3, 4, 10).translate(0, -0.22, 0),
    shin: new THREE.CapsuleGeometry(0.058, 0.32, 4, 10).translate(0, -0.22, 0),
    foot: new THREE.BoxGeometry(0.11, 0.08, 0.26).translate(0, -0.46, 0.05),
    pelvis: new THREE.CapsuleGeometry(0.13, 0.08, 4, 12).rotateZ(Math.PI / 2),
    torsoM: new THREE.CapsuleGeometry(0.16, 0.3, 6, 14).translate(0, 0.27, 0),
    torsoF: new THREE.CapsuleGeometry(0.145, 0.28, 6, 14).translate(0, 0.27, 0),
    neck: new THREE.CylinderGeometry(0.05, 0.06, 0.12, 10).translate(0, 0.56, 0),
    upper: new THREE.CapsuleGeometry(0.05, 0.2, 4, 8).translate(0, -0.14, 0),
    fore: new THREE.CapsuleGeometry(0.043, 0.2, 4, 8).translate(0, -0.13, 0),
    hand: new THREE.SphereGeometry(0.048, 10, 8).scale(0.8, 1.2, 0.55).translate(0, -0.29, 0),
    skull: new THREE.SphereGeometry(0.105, 20, 16).scale(0.9, 1.08, 1),
    jaw: new THREE.SphereGeometry(0.075, 14, 10).scale(1, 0.8, 1.05),
    eye: new THREE.SphereGeometry(0.016, 10, 8),
    iris: new THREE.SphereGeometry(0.0085, 8, 6),
    brow: new THREE.BoxGeometry(0.034, 0.007, 0.01),
    nose: new THREE.ConeGeometry(0.016, 0.04, 6).rotateX(Math.PI / 2),
    ear: new THREE.SphereGeometry(0.022, 8, 6).scale(0.45, 1, 0.8),
    lip: new THREE.CapsuleGeometry(0.006, 0.03, 2, 6).rotateZ(Math.PI / 2),
    hairShort: new THREE.SphereGeometry(0.112, 18, 12, 0, TAU, 0, Math.PI * 0.55),
    hairLong: new THREE.CapsuleGeometry(0.09, 0.16, 4, 12),
    bun: new THREE.SphereGeometry(0.045, 10, 8),
    cap: new THREE.SphereGeometry(0.116, 16, 10, 0, TAU, 0, Math.PI * 0.5),
    peak: new THREE.CylinderGeometry(0.1, 0.1, 0.012, 16, 1, false, -Math.PI / 2, Math.PI),
    shadow: new THREE.CircleGeometry(0.42, 16).rotateX(-Math.PI / 2),
    belt: new THREE.CylinderGeometry(0.155, 0.155, 0.05, 14),
    badge: new THREE.CircleGeometry(0.025, 6),
  };
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });
  const eyeWhite = MC.mat(0xf6f3ee, 0.3), irisM = MC.mat(0x2b1d12, 0.2), lipM = MC.mat(0x9a4f4f, 0.5);
  const SKINS = [0xf1c8a5, 0xe0ac86, 0xc68e64, 0xa86f4a, 0x8a5636, 0x6b3f26];
  const HAIRS = [0x1e1a17, 0x3b2a1e, 0x5a3c25, 0x8a6a45, 0xb89a6a, 0x2a2a2a, 0x6e2b1a];
  const SHIRTS = [0x2f4b7c, 0xd9480f, 0xf1f3f5, 0x2b8a3e, 0x862e9c, 0x495057, 0xe8c547, 0x1098ad, 0xc2255c, 0x343a40, 0x7b5e3b];
  const PANTS = [0x283044, 0x1f2a36, 0x4b4f54, 0x6b5b45, 0x2b2b2b, 0x3c4f6b, 0xd6cbb5];
  P.SKINS = SKINS; P.SHIRTS = SHIRTS;

  const cloth = c => MC.mat(c, 0.85);
  const skinM = c => MC.mat(c, 0.55);

  // o: { skin, hair, shirt, pants, shoes, style: short|long|bun|bald|buzz, female, cap, jacket, police, gang, name }
  P.make = function (o = {}) {
    const g = new THREE.Group();
    const body = new THREE.Group(); g.add(body);
    const female = o.female ?? MC.rand() < 0.45;
    const skin = skinM(o.skin ?? MC.pick(SKINS));
    const shirtC = o.shirt ?? MC.pick(SHIRTS);
    const shirt = cloth(shirtC), pants = cloth(o.pants ?? MC.pick(PANTS)), shoes = MC.mat(o.shoes ?? 0x1e1f22, 0.45);
    const scale = (o.height || (female ? 0.95 : 1)) * (0.97 + MC.rand() * 0.06);
    body.scale.setScalar(scale);
    const parts = [];
    const add = (parent, geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; parent.add(m); parts.push(m); return m; };

    // Hips (pivot for the whole upper body when sitting / swimming).
    const hips = new THREE.Group(); hips.position.y = 0.95; body.add(hips);
    add(hips, G.pelvis, pants).scale.set(1, 1, 0.8);
    const legs = [-1, 1].map(sd => {
      const hip = new THREE.Group(); hip.position.set(sd * 0.09, -0.02, 0); hips.add(hip);
      add(hip, G.thigh, pants);
      const knee = new THREE.Group(); knee.position.y = -0.44; hip.add(knee);
      add(knee, G.shin, pants);
      add(knee, G.foot, shoes);
      return { hip, knee };
    });
    const spine = new THREE.Group(); spine.position.y = 0.02; hips.add(spine);
    const torso = add(spine, female ? G.torsoF : G.torsoM, shirt); torso.scale.set(1.18, 1, 0.68);
    if (o.jacket) { const j = add(spine, G.torsoM, cloth(o.jacket)); j.scale.set(1.25, 1.02, 0.74); j.position.y = 0.005; }
    add(spine, G.belt, MC.mat(0x2b2118, 0.5)).position.y = 0.02;
    if (o.police) { const b = add(spine, G.badge, MC.mat(0xf2c200, 0.3, 0.8), false); b.position.set(-0.08, 0.38, 0.115); }
    add(spine, G.neck, skin);
    const arms = [-1, 1].map(sd => {
      const sh = new THREE.Group(); sh.position.set(sd * (female ? 0.19 : 0.215), 0.5, 0); spine.add(sh);
      add(sh, G.upper, o.jacket ? cloth(o.jacket) : shirt);
      const elbow = new THREE.Group(); elbow.position.y = -0.29; sh.add(elbow);
      add(elbow, G.fore, o.jacket || o.longSleeve ? cloth(o.jacket || shirtC) : skin);
      add(elbow, G.hand, skin);
      return { sh, elbow };
    });
    // Head: neck pivot so the head can look around.
    const head = new THREE.Group(); head.position.y = 0.64; spine.add(head);
    const skull = add(head, G.skull, skin); skull.position.y = 0.1;
    const jaw = add(head, G.jaw, skin); jaw.position.set(0, 0.045, 0.02);
    const face = new THREE.Group(); face.position.y = 0.1; head.add(face);
    [-1, 1].forEach(sd => {
      const e = add(face, G.eye, eyeWhite, false); e.position.set(sd * 0.034, 0.012, 0.083); e.scale.set(1.1, 0.75, 0.6);
      const ir = add(face, G.iris, irisM, false); ir.position.set(sd * 0.034, 0.012, 0.092);
      const br = add(face, G.brow, MC.mat(o.hair ?? 0x2a2018, 0.8), false); br.position.set(sd * 0.034, 0.036, 0.09); br.rotation.z = -sd * 0.12;
      const ear = add(face, G.ear, skin, false); ear.position.set(sd * 0.095, 0, 0);
    });
    add(face, G.nose, skin, false).position.set(0, -0.012, 0.1);
    add(face, G.lip, lipM, false).position.set(0, -0.05, 0.088);
    // Hair styles.
    const hairC = o.hair ?? MC.pick(HAIRS), hairM = MC.mat(hairC, 0.7);
    const style = o.style || (female ? MC.pick(["long", "bun", "long", "short"]) : MC.pick(["short", "buzz", "short", "bald"]));
    if (style !== "bald") {
      const cap = add(head, G.hairShort, hairM); cap.position.set(0, 0.11, -0.006); cap.rotation.x = -0.3;
      cap.scale.set(style === "buzz" ? 0.98 : 1.04, style === "buzz" ? 0.95 : 1.08, 1.06);
    }
    if (style === "long") { const l = add(head, G.hairLong, hairM); l.position.set(0, 0.03, -0.06); l.scale.set(1.15, 1.1, 0.55); }
    if (style === "bun") { const b = add(head, G.bun, hairM); b.position.set(0, 0.2, -0.07); }
    if (o.cap) {
      const cm = MC.mat(o.cap, 0.6);
      const c = add(head, G.cap, cm); c.position.y = 0.125; c.scale.set(1, 0.85, 1.05);
      const pk = add(head, G.peak, cm); pk.position.set(0, 0.13, 0.09); pk.scale.z = 1.2;
    }
    const sh = new THREE.Mesh(G.shadow, shadowMat); sh.position.y = 0.03; sh.renderOrder = -1; g.add(sh);
    g.userData = { body, hips, spine, legs, arms, head, face, shadow: sh, parts, phase: MC.rand() * TAU, scale, top: o.jacket ?? shirtC, skin: skin.color.getHex() };
    return g;
  };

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
      L[0].hip.rotation.z = -0.12; L[1].hip.rotation.z = 0.12;
      for (let i = 0; i < 2; i++) { A[i].sh.rotation.x = -1.0; A[i].sh.rotation.z = (i ? 1 : -1) * 0.12; A[i].elbow.rotation.x = -0.35; }
      u.shadow.visible = false;
    } else if (mode === "ko") {
      // Knocked down: lying on the back, dazed (cartoon stars are added by the game).
      u.body.rotation.x = -Math.PI / 2 * Math.min(1, (st.act || 0) * 3); u.body.position.y = 0.15 * Math.min(1, (st.act || 0) * 3);
      A[0].sh.rotation.z = -1.2; A[1].sh.rotation.z = 1.2; L[0].hip.rotation.z = -0.15; L[1].hip.rotation.z = 0.15;
      u.shadow.visible = false;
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
  };
  // Hide small face parts when far away (cheaper).
  P.lod = function (m, dist) {
    const u = m.userData; const near = dist < 22;
    if (u.near !== near) { u.near = near; u.face.visible = near; }
  };

  // ----- Crowd: far-away people drawn as one instanced mesh (body + head), coloured per person -----
  P.crowd = function (max) {
    // Body: torso (full colour) and legs (darker) merged; vertex colours darken the legs.
    const parts = [
      [new THREE.CapsuleGeometry(0.17, 0.42, 3, 8).translate(0, 1.25, 0).scale(1.1, 1, 0.7), 1],
      [new THREE.CapsuleGeometry(0.075, 0.72, 2, 6).translate(-0.09, 0.5, 0), 0.32],
      [new THREE.CapsuleGeometry(0.075, 0.72, 2, 6).translate(0.09, 0.5, 0), 0.32],
      [new THREE.CapsuleGeometry(0.05, 0.5, 2, 6).translate(-0.24, 1.15, 0), 1],
      [new THREE.CapsuleGeometry(0.05, 0.5, 2, 6).translate(0.24, 1.15, 0), 1],
    ];
    const geos = parts.map(([g, shade]) => { const n = g.toNonIndexed(); const c = new Float32Array(n.attributes.position.count * 3).fill(shade); n.setAttribute("color", new THREE.BufferAttribute(c, 3)); n.deleteAttribute("uv"); return n; });
    let total = 0; geos.forEach(g => total += g.attributes.position.count);
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3); let o = 0;
    for (const g of geos) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
    const bodyG = new THREE.BufferGeometry(); bodyG.setAttribute("position", new THREE.BufferAttribute(pos, 3)); bodyG.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); bodyG.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const body = new THREE.InstancedMesh(bodyG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), max);
    const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 10, 8).scale(0.9, 1.1, 1).translate(0, 1.68, 0), new THREE.MeshStandardMaterial({ roughness: 0.6 }), max);
    body.count = head.count = 0; body.frustumCulled = head.frustumCulled = false;
    const c = new THREE.Color();
    for (let i = 0; i < max; i++) { body.setColorAt(i, c.set(0xffffff)); head.setColorAt(i, c.set(0xe0ac86)); }
    return { body, head };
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
