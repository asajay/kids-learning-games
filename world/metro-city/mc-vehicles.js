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
    motorbike: { name: "Motorbike",   bike: true, len: 2.1, wid: 0.8, max: 40, acc: 14, brake: 24, steer: 0.95, grip: 1.2, eye: 1.55, cam: 4.3, camUp: 0.8, circles: [[0.6, 0.45], [-0.6, 0.45]], step: 0.4, rider: "ride", seat: [-0.15, 0.25] },
    cycle:     { name: "Bicycle",     bike: true, len: 1.75, wid: 0.6, max: 12, acc: 4.5, brake: 12, steer: 1.25, grip: 1.3, eye: 1.6, cam: 3.9, camUp: 0.7, circles: [[0.45, 0.38], [-0.45, 0.38]], step: 0.35, rider: "pedal", seat: [-0.22, 0.12] },
  };
  MC.VDEFS = DEFS;
  const PAINTS = [0xc0c4c8, 0x18191c, 0xe8e9ea, 0x1d3557, 0x7a1414, 0x5b6066, 0x2f4a3a, 0x9c6b1e, 0x0b5ea8];

  // ---------- Models ----------
  const chrome = MC.mat(0xd0d4d8, 0.15, 1), dark = MC.mat(0x1c1e20, 0.6), tyreM = MC.mat(0x151617, 0.9), rimM = MC.mat(0xb8bcc0, 0.25, 0.9);
  const glassM = new THREE.MeshStandardMaterial({ color: 0x141c24, roughness: 0.04, metalness: 0.3, envMapIntensity: 1.6 });
  const headM = MC.mat(0xfffbe8, 0.1, 0, { emissive: 0xfff2c0, emissiveIntensity: 0.6 });
  const tailM = MC.mat(0x8a1010, 0.3, 0, { emissive: 0xff1a10, emissiveIntensity: 0.35 });
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false });
  function paintMat(c, fancy) {
    return new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.55, roughness: 0.3, clearcoat: fancy ? 1 : 0.4, clearcoatRoughness: 0.08 });
  }
  function wheel(r, w, spokes) {
    const g = new THREE.Group();
    const t = new THREE.Mesh(new THREE.TorusGeometry(r * 0.78, r * 0.24, 6, 16), tyreM); t.scale.z = w / (r * 0.48) * 0.5; g.add(t);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.56, r * 0.56, w * 0.6, 12).rotateX(Math.PI / 2), rimM); g.add(hub);
    for (let i = 0; i < (spokes || 5); i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(r * 0.1, r * 1.0, w * 0.65), chrome); s.rotation.z = i / (spokes || 5) * Math.PI; g.add(s); }
    MC.joinChildren(g);
    return g;
  }
  function makeCar(kind, color) {
    const d = DEFS[kind], g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const L = d.len, Wd = d.wid, sports = kind === "sports", suv = kind === "suv";
    const paint = paintMat(color, MC.Q.fancy || sports);
    const h0 = suv ? 0.42 : sports ? 0.25 : 0.32, h1 = suv ? 1.15 : sports ? 0.82 : 0.95;
    // Side profile, extruded across the width with rounded bevels.
    const s = new THREE.Shape();
    s.moveTo(-L / 2, h0); s.lineTo(L / 2 - 0.15, h0); s.quadraticCurveTo(L / 2, h0, L / 2, h0 + 0.18);
    s.lineTo(L / 2, h1 - 0.25); s.quadraticCurveTo(L / 2 - 0.05, h1 - (sports ? 0.15 : 0.1), L / 2 - 0.4, h1 - 0.05);
    s.quadraticCurveTo(L * 0.25, h1 + 0.02, L * 0.15, h1); s.lineTo(-L * 0.32, h1);
    s.quadraticCurveTo(-L / 2 + 0.1, h1 - 0.02, -L / 2, h1 - 0.2); s.lineTo(-L / 2, h0);
    const bodyGeo = new THREE.ExtrudeGeometry(s, { depth: Wd - 0.16, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 3, curveSegments: 8 });
    bodyGeo.translate(0, 0, -(Wd - 0.16) / 2);
    const bm = new THREE.Mesh(bodyGeo, paint); bm.castShadow = true; body.add(bm);
    // Glass cabin with a painted roof.
    const cl = suv ? L * 0.62 : sports ? L * 0.45 : L * 0.54, cx = suv ? -L * 0.05 : -L * 0.06, ch = suv ? 0.62 : sports ? 0.4 : 0.52;
    const c = new THREE.Shape(); c.moveTo(cx - cl / 2, 0); c.lineTo(cx + cl / 2, 0); c.lineTo(cx + cl / 2 - (sports ? 0.55 : 0.4), ch); c.lineTo(cx - cl / 2 + (suv ? 0.08 : 0.3), ch); c.closePath();
    const cg = new THREE.ExtrudeGeometry(c, { depth: Wd * 0.8, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 }); cg.translate(0, h1, -Wd * 0.4);
    const cab = new THREE.Mesh(cg, glassM); cab.castShadow = true; body.add(cab);
    const roofL = cl - (sports ? 0.95 : 0.75);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(roofL, 0.07, Wd * 0.84), paint); roof.position.set(cx - (sports ? 0.05 : 0.04) + (suv ? 0.15 : 0), h1 + ch + 0.03, 0); body.add(roof);
    [-1, 1].forEach(sd => {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.08, ch, 0.03), paint); pil.position.set(cx + 0.05, h1 + ch / 2, sd * (Wd * 0.4 + 0.04)); body.add(pil);
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.16), paint); mir.position.set(cx + cl / 2 - 0.15, h1 + 0.08, sd * (Wd / 2 + 0.08)); body.add(mir);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(L * 0.55, 0.08, 0.03), dark); sill.position.set(0, h0 + 0.06, sd * (Wd / 2 + 0.02)); body.add(sill);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.03), chrome); handle.position.set(cx + 0.35, h1 - 0.12, sd * (Wd / 2 + 0.03)); body.add(handle);
      const z = sd * (Wd / 2 - 0.28);
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), headM); hl.scale.set(0.35, 0.55, 1.3); hl.position.set(L / 2 + 0.04, h1 - 0.32, z); body.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.36), tailM); tl.position.set(-L / 2 - 0.05, h1 - 0.3, z); body.add(tl);
    });
    // Bumpers, grille, number plates.
    [L / 2 + 0.06, -L / 2 - 0.06].forEach(x => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, Wd - 0.1), dark); b.position.set(x, h0 + 0.12, 0); body.add(b); });
    const gr = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, Wd * 0.4), dark); gr.position.set(L / 2 + 0.07, h1 - 0.38, 0); body.add(gr);
    for (let k = -1; k <= 1; k++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.012, Wd * 0.38), chrome); sl.position.set(L / 2 + 0.08, h1 - 0.38 + k * 0.04, 0); body.add(sl); }
    const plate = MC.mat(0xf2efe4, 0.4);
    [L / 2 + 0.13, -L / 2 - 0.13].forEach(x => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.5), plate); p.position.set(x, h0 + 0.14, 0); body.add(p); });
    if (sports) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, Wd * 0.9), dark); sp.position.set(-L / 2 + 0.2, h1 + 0.2, 0); body.add(sp); [-0.5, 0.5].forEach(z => { const st = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.05), dark); st.position.set(-L / 2 + 0.22, h1 + 0.09, z); body.add(st); }); }
    if (kind === "taxi") { const ts = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.25), MC.mat(0xffffff, 0.4, 0, { emissive: 0x666655 })); ts.position.set(cx, h1 + ch + 0.14, 0); body.add(ts); }
    let lights = null;
    if (kind === "police") {
      const bar = new THREE.Group(); bar.position.set(cx, h1 + ch + 0.1, 0); body.add(bar);
      const red = MC.mat(0xff2222, 0.3, 0, { emissive: 0xff0000, emissiveIntensity: 1 }), blue = MC.mat(0x2255ff, 0.3, 0, { emissive: 0x0033ff, emissiveIntensity: 1 });
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.5), red); r.position.z = -0.3; bar.add(r);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.5), blue); b.position.z = 0.3; bar.add(b);
      lights = { red, blue };
      // White doors with a blue stripe.
      [-1, 1].forEach(sd => { const st = new THREE.Mesh(new THREE.BoxGeometry(L * 0.7, 0.12, 0.02), MC.mat(0x1c3f94, 0.4)); st.position.set(0, (h0 + h1) / 2 + 0.05, sd * (Wd / 2 + 0.06)); body.add(st); });
    }
    // Wheels.
    const wr = suv ? 0.42 : 0.36, wheels = [];
    for (const [x, z] of [[L * 0.32, Wd / 2 - 0.12], [L * 0.32, -Wd / 2 + 0.12], [-L * 0.31, Wd / 2 - 0.12], [-L * 0.31, -Wd / 2 + 0.12]]) {
      const w = wheel(wr, 0.26, 5); w.position.set(x, wr, z); if (z < 0) w.rotation.y = Math.PI; body.add(w); wheels.push(w);
      // Dark wheel arch.
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(wr + 0.06, wr + 0.06, 0.05, 16, 1, false, 0, Math.PI).rotateX(Math.PI / 2), dark); arch.position.set(x, wr, z + Math.sign(z) * 0.14); body.add(arch);
    }
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(L * 1.05, Wd * 1.1).rotateX(-Math.PI / 2), shadowMat); sh.position.y = 0.03; g.add(sh);
    MC.joinChildren(body);
    // Models are built facing +x; turn the body so +z is forward like everything else.
    body.rotation.y = -Math.PI / 2;
    g.userData = { body, wheels, wr, lights, shadow: sh };
    return g;
  }
  function makeBike(kind, color) {
    const d = DEFS[kind], g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const moto = kind === "motorbike", wr = moto ? 0.33 : 0.34, wb = moto ? 1.4 : 1.05;
    const paint = paintMat(color, MC.Q.fancy), frameM = moto ? dark : paint;
    const wheels = [];
    for (const x of [wb / 2, -wb / 2]) {
      const w = new THREE.Group(); w.position.set(x, wr, 0);
      const t = new THREE.Mesh(new THREE.TorusGeometry(wr * 0.86, moto ? 0.07 : 0.025, 8, 28), tyreM); w.add(t);
      if (moto) { const hub = new THREE.Mesh(new THREE.CylinderGeometry(wr * 0.6, wr * 0.6, 0.08, 16).rotateX(Math.PI / 2), rimM); w.add(hub); }
      for (let i = 0; i < (moto ? 5 : 12); i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(moto ? 0.04 : 0.006, wr * 1.65, moto ? 0.06 : 0.006), chrome); s.rotation.z = i / (moto ? 5 : 12) * Math.PI; w.add(s); }
      body.add(w); wheels.push(w);
    }
    const tube = (x0, y0, x1, y1, r, m) => { const len = Math.hypot(x1 - x0, y1 - y0), t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), m); t.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0); t.rotation.z = Math.atan2(x0 - x1, y1 - y0); body.add(t); return t; };
    if (moto) {
      const tank = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 10), paint); tank.scale.set(1.5, 0.75, 0.9); tank.position.set(0.2, 0.86, 0); tank.castShadow = true; body.add(tank);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.3), MC.mat(0x111111, 0.6)); seat.position.set(-0.32, 0.82, 0); body.add(seat);
      const engine = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.36, 0.34), MC.mat(0x5a5f64, 0.35, 0.8)); engine.position.set(0.05, 0.5, 0); body.add(engine);
      const fair = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), paint); fair.scale.set(0.9, 1, 0.9); fair.position.set(0.66, 0.92, 0); body.add(fair);
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), headM); hl.position.set(0.84, 0.9, 0); body.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.14), tailM); tl.position.set(-0.68, 0.84, 0); body.add(tl);
      tube(0.66, 0.95, wb / 2, wr, 0.035, chrome);            // front fork
      tube(-0.2, 0.6, -wb / 2, wr, 0.04, dark);               // swing arm
      const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.7, 10), chrome); ex.rotation.z = Math.PI / 2 - 0.15; ex.position.set(-0.35, 0.38, 0.2); body.add(ex);
      const fender = new THREE.Mesh(new THREE.TorusGeometry(wr + 0.04, 0.04, 6, 12, Math.PI * 0.6), paint); fender.rotation.z = Math.PI * 0.2; fender.position.set(wb / 2, wr, 0); body.add(fender);
      const bars = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 8).rotateX(Math.PI / 2), dark); bars.position.set(0.55, 1.1, 0); body.add(bars);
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
    }
    for (const w of wheels) MC.joinChildren(w);
    MC.joinChildren(body);
    body.traverse(o => { if (o.isMesh) o.castShadow = true; });
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(d.len * 1.1, 0.7).rotateX(-Math.PI / 2), shadowMat); sh.position.y = 0.03; g.add(sh);
    body.rotation.y = -Math.PI / 2;
    Object.assign(g.userData, { body, wheels, wr, shadow: sh });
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
  function spawn(kind, x, z, yaw, opts = {}) {
    const color = opts.color ?? (kind === "taxi" ? 0xf2c200 : kind === "police" ? 0xf1f3f5 : MC.pick(PAINTS));
    const mesh = MC.makeVehicleMesh(kind, color);
    const v = { kind, def: DEFS[kind], x, z, y: W.ground(x, z), yaw, speed: 0, vy: 0, onGround: true, pitch: 0, roll: 0, steer: 0, airT: 0, mesh, color, slot: opts.slot || null, parked: !!opts.parked, traffic: !!opts.traffic, spin: 0 };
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
  // Can this vehicle stand here? (walls, border, other things, too-high ground, water)
  function blocked(v, x, z, yaw) {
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
      if (MC.dynamicHit(cx, cz, r, v)) return "thing";
      if (v !== player.vehicle && !player.vehicle && (player.x - cx) ** 2 + (player.z - cz) ** 2 < (r + 0.4) ** 2) return "thing";
    }
    return null;
  }
  MC.vehicleBlocked = blocked;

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
    v.roll = d.bike ? damp(v.roll, -v.steer * Math.min(1, Math.abs(v.speed) / 12) * 0.45, 6, dt) : damp(v.roll, v.steer * Math.min(1, Math.abs(v.speed) / 25) * 0.05, 6, dt);
  }
  let bestAir = Number(MC.ls.get("metro:bestAir", "0")) || 0;
  function stunt(t) {
    const pop = $("popup");
    let msg = `STUNT! ${t.toFixed(1)} s in the air`;
    if (t > bestAir) { bestAir = t; MC.ls.set("metro:bestAir", t.toFixed(2)); msg += " · NEW BEST"; }
    pop.textContent = msg; pop.classList.add("show"); clearTimeout(stunt.t); stunt.t = setTimeout(() => pop.classList.remove("show"), 1800);
  }
  function placeMesh(v, dt) {
    const m = v.mesh, u = m.userData;
    m.position.set(v.x, v.y, v.z); m.rotation.set(0, v.yaw, 0);
    u.body.rotation.set(0, -Math.PI / 2, 0);
    // Pitch and roll on the body so the shadow stays flat on the ground.
    u.body.rotation.z = v.pitch; u.body.rotation.x = v.roll;
    u.shadow.position.y = (W.ground(v.x, v.z) - v.y) + 0.03; u.shadow.visible = v.y - W.ground(v.x, v.z) < 6;
    v.spin += v.speed * dt / u.wr;
    for (let i = 0; i < u.wheels.length; i++) {
      const w = u.wheels[i];
      w.rotation.z = -v.spin;
      if (v.def.car && i < 2) w.rotation.y = (i === 1 ? Math.PI : 0) + v.steer * 0.45;
    }
    if (u.crank) u.crank.rotation.z = -v.spin * 0.5;
    if (u.lights) { const on = (MC.clock.t * 3) % 1 < 0.5; u.lights.red.emissiveIntensity = on ? 1.5 : 0.1; u.lights.blue.emissiveIntensity = on ? 0.1 : 1.5; }
  }

  // ---------- Getting on and off ----------
  function enter(v) {
    if (v.def.locked) { MC.toast("Police cars are locked. Try the showroom!"); return; }
    if (player.mode === "sit" || player.mode === "swim") return;
    if (v.traffic) return;
    player.vehicle = v; v.parked = false; v.speed = 0; player.headYaw = 0; player.headPitch = 0;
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
        player.vehicle = null; v.speed = 0;
        Object.assign(player, { x, z, y: g, yaw: v.yaw, vy: 0, onGround: true, mode: "walk" });
        $("speedo").hidden = true; MC.sfx("click");
        return;
      }
    }
    MC.toast("No room to get off here.");
  }
  MC.interactables.push({
    get label() { const v = this._v; return v ? (v.def.locked ? `${v.def.name} (locked)` : `E: Ride the ${v.def.name.toLowerCase()}`) : ""; },
    dist(p) {
      this._v = null; if (p.vehicle || p.mode !== "walk") return Infinity;
      let best = Infinity;
      for (const v of vehicles) {
        if (v.traffic) continue;
        let d = Infinity; for (const [cx, cz, r] of circlesOf(v)) d = Math.min(d, Math.hypot(cx - p.x, cz - p.z) - r);
        if (d < 1.8 && d < best) { best = d; this._v = v; }
      }
      return best;
    },
    use() { if (this._v) enter(this._v); },
  });

  // ---------- Showroom, parked cars and police cars ----------
  for (const s of W.showSlots || []) s.v = spawn(s.kind, s.x, s.z, s.yaw, { slot: s, parked: true });
  for (const [x, z, yaw] of W.policeLot || []) spawn("police", x, z, yaw, { parked: true });
  // Parking lots on the grass strips along the walls and next to the airport.
  const lots = [];
  for (const sx of [-1, 1]) for (const z of [-120, -50, 20, 90]) for (let k = 0; k < 3; k++) lots.push([sx * 232, z + k * 4, sx > 0 ? -Math.PI / 2 : Math.PI / 2]);
  for (let k = 0; k < 5; k++) lots.push([-60 + k * 5, -180, 0]);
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
  }
  const trafficCars = [];
  function spawnTraffic(n) {
    const used = new Set();
    for (let k = 0; k < n * 4 && trafficCars.length < n; k++) {
      const i = Math.floor(MC.rand() * XR.length), j = Math.floor(MC.rand() * ZR.length);
      const nb = MC.pick(neighbours(i, j)); const key = [i, j, ...nb].join(",");
      if (used.has(key)) continue; used.add(key);
      const kind = MC.pick(["sedan", "sedan", "suv", "taxi", "sports", "sedan"]);
      const v = spawn(kind, 0, 0, 0, { traffic: true });
      v.from = [i, j]; v.to = nb; v.next = planNext(v); buildPath(v);
      v.x = v.path[0][0]; v.z = v.path[0][1]; v.y = 0; v.yaw = Math.atan2(v.path[1][0] - v.x, v.path[1][1] - v.z);
      v.cruise = rr(9, 13); v.wait = 0;
      trafficCars.push(v);
    }
  }
  spawnTraffic(MC.Q.traffic);
  function aheadBlocked(car) {
    const s = Math.sin(car.yaw), c = Math.cos(car.yaw), look = 4.5 + Math.abs(car.speed) * 0.7;
    const check = (x, z, r) => { const dx = x - car.x, dz = z - car.z, fwd = dx * s + dz * c, side = Math.abs(dx * c - dz * s); return fwd > 1.5 && fwd < look + r && side < 1.3 + r; };
    for (const v of vehicles) { if (v === car) continue; if (Math.abs(v.x - car.x) > 25 || Math.abs(v.z - car.z) > 25) continue; for (const [x, z, r] of circlesOf(v)) if (check(x, z, r)) return true; }
    if (!player.vehicle && check(player.x, player.z, 0.4)) return "person";
    if (MC.peopleAhead && MC.peopleAhead(check)) return "person";
    return false;
  }
  let hornT = 0;
  function updateTraffic(dt) {
    for (const car of trafficCars) {
      // At the junction entry: wait until the junction is free and the exit lane is clear.
      let want = car.cruise;
      if (car.pi === car.junctionAt) {
        const holder = reserved.get(car.junction);
        // Traffic lights: north-south cars go on the NS green, east-west cars on the EW green.
        const ns = car.from[0] === car.to[0], phase = W.lightPhase ? W.lightPhase(MC.clock.t) : (ns ? "ns" : "ew");
        if (holder !== car && phase !== (ns ? "ns" : "ew")) want = 0;
        else if (holder && holder !== car) want = 0;
        else {
          const ex = car.path[car.path.length - 1];
          const exitBusy = vehicles.some(v => v !== car && Math.hypot(v.x - ex[0], v.z - ex[1]) < 6);
          const [ex0, ez0] = car.path[car.junctionAt];
          if (exitBusy) want = 0;
          else if (Math.hypot(car.x - ex0, car.z - ez0) < 6) reserved.set(car.junction, car);
        }
      }
      if (car.pi > car.junctionAt) want = Math.min(want, 7);   // slow round corners
      const ab = aheadBlocked(car);
      if (ab) { want = 0; car.wait += dt; if (ab === "person" && car.wait > 2.5 && hornT <= 0 && Math.hypot(car.x - player.x, car.z - player.z) < 25) { MC.sfx("horn"); hornT = 4; } } else car.wait = 0;
      car.speed = damp(car.speed, want, want < car.speed ? 5 : 1.5, dt);
      // Follow the path.
      let move = car.speed * dt;
      while (move > 0 && car.pi < car.path.length) {
        const [tx, tz] = car.path[car.pi], dx = tx - car.x, dz = tz - car.z, d = Math.hypot(dx, dz);
        if (d <= move) {
          car.x = tx; car.z = tz; move -= d;
          if (car.pi === car.junctionAt && reserved.get(car.junction) !== car) { move = 0; car.speed = 0; break; }
          car.pi++;
        } else { car.x += dx / d * move; car.z += dz / d * move; move = 0; }
        if (d > 0.01) car.yaw = Math.atan2(dx, dz);
      }
      if (car.pi >= car.path.length) {
        // Left the junction: free it and plan the next block.
        if (reserved.get(car.junction) === car) reserved.delete(car.junction);
        car.from = car.to; car.to = car.next; car.next = planNext(car); buildPath(car); car.pi = 1;
      }
      car.y = 0; car.steer = 0;
      placeMesh(car, dt);
    }
    hornT -= dt;
  }

  // ---------- The plane: takes off, flies a lap round the city, lands and taxis back ----------
  function makePlane() {
    const g = new THREE.Group(), white = MC.mat(0xf1f3f5, 0.35, 0.2), blue = MC.mat(0x1864ab, 0.4, 0.2), grey = MC.mat(0xadb5bd, 0.3, 0.7);
    const fus = new THREE.Mesh(new THREE.CapsuleGeometry(1.9, 26, 6, 16).rotateX(Math.PI / 2), white); fus.position.y = 3.2; g.add(fus);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.93, 1.93, 22, 16, 1, true, -0.4, 0.8).rotateX(Math.PI / 2), blue); stripe.position.y = 3.2; stripe.rotation.z = Math.PI / 2; g.add(stripe);
    const win = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.35, 20), MC.mat(0x1d2a35, 0.2)); win.position.set(0, 3.9, 0.5); g.add(win);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(32, 0.4, 5), white); wing.position.set(0, 2.6, -1); wing.scale.set(1, 1, 1); g.add(wing);
    const tailV = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6, 4), blue); tailV.position.set(0, 7, -13); tailV.rotation.x = -0.35; g.add(tailV);
    const tailH = new THREE.Mesh(new THREE.BoxGeometry(11, 0.3, 2.8), white); tailH.position.set(0, 4, -13.5); g.add(tailH);
    [-7, 7].forEach(x => { const e = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.1, 3.6, 14).rotateX(Math.PI / 2), grey); e.position.set(x, 1.6, 1); g.add(e); });
    const gear = new THREE.Group(); g.add(gear);
    [[0, 11], [-2.5, -1], [2.5, -1]].forEach(([x, z]) => { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.5, 12).rotateZ(Math.PI / 2), tyreM); w.position.set(x, 0.55, z); gear.add(w); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.2), grey); st.position.set(x, 1.3, z); gear.add(st); });
    MC.joinChildren(gear); MC.joinChildren(g);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    scene.add(g);
    return { g, gear };
  }
  const plane = makePlane();
  // Two more planes parked at the terminal (solid).
  for (const [x, z, yaw] of [[-125, -184, Math.PI], [-75, -184, Math.PI]]) {
    const pl = makePlane(); pl.g.position.set(x, 0, z); pl.g.rotation.y = yaw;
    for (let o = -12; o <= 13; o += 5) W.addCircle(x + Math.sin(yaw) * o, z + Math.cos(yaw) * o, 2.1, 6, "plane");
    for (const w of [-7, 7]) W.addCircle(x + Math.cos(yaw) * w, z - Math.sin(yaw) * w, 1.5, 3, "plane-engine");
  }
  // Path waypoints [x, y, z, speed]. Runway is at z = -218, taxiway at z = -193.
  const RW = -218, TW = -193;
  const route = [
    [-205, 0, RW, 4], [-170, 0, RW, 30], [-60, 0, RW, 55], [40, 6, RW, 65], [180, 40, RW, 70], [360, 110, -120, 75], [380, 150, 160, 75],
    [0, 170, 360, 75], [-380, 150, 160, 75], [-420, 90, -120, 70], [-380, 35, RW, 60], [-300, 12, RW, 55], [-230, 1, RW, 45], [-170, 0, RW, 30],
    [-40, 0, RW, 12], [20, 0, RW, 7], [40, 0, TW - 6, 6], [30, 0, TW, 6], [-150, 0, TW, 7], [-200, 0, TW, 5], [-212, 0, RW + 8, 3], [-205, 0, RW, 2],
  ];
  const curve = new THREE.CatmullRomCurve3(route.map(([x, y, z]) => new THREE.Vector3(x, y, z)), true, "catmullrom", 0.2);
  const curveLen = curve.getLength();
  // Speed at each route point by arc length.
  const lens = curve.getLengths(route.length * 40);
  const speedAt = u => { const f = u * route.length, i = Math.floor(f) % route.length, k = f - Math.floor(f); return lerp(route[i][3], route[(i + 1) % route.length][3], k); };
  let planeU = 0, planeHold = 8, planeSpeed = 0;
  const planePos = new THREE.Vector3(), planeAhead = new THREE.Vector3();
  MC.planeHit = (x, z, r) => {
    if (planePos.y > 3) return false;
    const s = Math.sin(plane.g.rotation.y), c = Math.cos(plane.g.rotation.y);
    for (let o = -12; o <= 13; o += 5) if ((planePos.x + s * o - x) ** 2 + (planePos.z + c * o - z) ** 2 < (2.2 + r) ** 2) return true;
    // Wings and engines when on the ground.
    for (const w of [-7, 7]) if ((planePos.x + c * w - x) ** 2 + (planePos.z - s * w - z) ** 2 < (1.6 + r) ** 2) return true;
    return false;
  };
  void lens;
  function updatePlane(dt) {
    if (planeHold > 0) { planeHold -= dt; planeSpeed = 0; }
    else {
      let want = speedAt(planeU);
      // On the ground the plane waits for anything in its way.
      if (planePos.y < 3) {
        const s = Math.sin(plane.g.rotation.y), c = Math.cos(plane.g.rotation.y);
        const ahead = (x, z, r) => { const dx = x - planePos.x, dz = z - planePos.z, f = dx * s + dz * c, sd = Math.abs(dx * c - dz * s); return f > 0 && f < 40 && sd < 18 + r; };
        if (!player.vehicle ? ahead(player.x, player.z, 0.4) : ahead(player.vehicle.x, player.vehicle.z, 2)) want = 0;
        if (vehicles.some(v => ahead(v.x, v.z, 2))) want = 0;
      }
      planeSpeed = damp(planeSpeed, want, want < planeSpeed ? 2 : 0.5, dt);
      const before = planeU;
      planeU = (planeU + planeSpeed * dt / curveLen) % 1;
      if (planeU < before) planeHold = 25;   // back at the gate: wait before the next flight
    }
    curve.getPointAt(planeU, planePos); curve.getPointAt((planeU + 0.002) % 1, planeAhead);
    const dx = planeAhead.x - planePos.x, dy = planeAhead.y - planePos.y, dz = planeAhead.z - planePos.z;
    plane.g.position.copy(planePos);
    if (Math.hypot(dx, dz) > 0.01) {
      const yaw = Math.atan2(dx, dz), prev = plane.g.rotation.y;
      plane.g.rotation.order = "YXZ";
      plane.g.rotation.y = yaw; plane.g.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz));
      plane.g.rotation.z = planePos.y > 10 ? clamp(-wrapAngle(yaw - prev) * 40, -0.5, 0.5) : 0;
    }
    plane.gear.visible = planePos.y < 25;
    MC.mapMarkers.push({ x: planePos.x, z: planePos.z, color: "#e9ecef", r: 4 });
  }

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
    if (v.def.bike) {
      m.visible = true;
      const s = Math.sin(v.yaw), c = Math.cos(v.yaw), [so, sh] = v.def.seat;
      m.position.set(v.x + s * so, v.y + sh - 0.12 + Math.sin(v.pitch) * so * -1, v.z + c * so);
      m.rotation.set(0, 0, 0); m.rotation.order = "YXZ"; m.rotation.y = v.yaw; m.rotation.z = -v.roll; m.rotation.x = -v.pitch;
      P.pose(m, { mode: v.def.rider, phase: v.spin * 0.5, headYaw: clamp(player.headYaw, -1.2, 1.2), headPitch: player.headPitch });
    } else m.visible = false;
  }

  MC.systems.push({
    update(dt) {
      updatePlayerVehicle(dt);
      for (const v of vehicles) if (!v.traffic && v !== player.vehicle && (!v.onGround || Math.abs(v.speed) > 0.05)) { drive(v, dt, { fwd: 0, turn: 0, hand: true }); placeMesh(v, dt); }
      if (player.vehicle) placeMesh(player.vehicle, dt);
      updateTraffic(dt);
      updatePlane(dt);
      upkeepShowroom(dt);
      engineSound(player.vehicle);
      // Hide far vehicles (cheaper); traffic dots on the map.
      for (const v of vehicles) {
        const d = Math.hypot(v.x - player.x, v.z - player.z);
        v.mesh.visible = d < MC.Q.draw * 0.55;
        const far = d > 55, u = v.mesh.userData;
        if (v.far !== far) { v.far = far; for (const w of u.wheels) w.visible = !far; u.farWheels.visible = far; }
        // Only nearby vehicles cast shadows (the shadow pass is a big part of the GPU's work).
        const cast = d < 45;
        if (v.cast !== cast) { v.cast = cast; v.mesh.traverse(o => { if (o.isMesh && o !== v.mesh.userData.shadow) o.castShadow = cast; }); }
        if (v.slot && d < 60) continue;
      }
      if (player.vehicle) MC.mapMarkers.push({ x: player.vehicle.x, z: player.vehicle.z, color: "#ffd43b", r: 2 });
    },
  });
  // Test hooks.
  Object.assign(window.MetroCity, { vehicles, enter, exit, drive, blocked, trafficCars, plane: () => ({ pos: planePos.clone(), u: planeU }) });
})();
