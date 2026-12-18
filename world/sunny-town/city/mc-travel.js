// Air travel: people from the city fly away on the Sunny Air plane, and visitors fly in from other cities.
//
// One turnaround at the stand (the runway hold point), every time the plane comes back:
//   the stair truck drives up and the front door opens, the arrivals walk down the stairs and across the apron to
//   the terminal's back door, collect their bags inside, come out of the front doors, leave through the sensor gate
//   and walk into the city. Then the departures, who checked in and wait behind the yellow line on the apron, walk
//   to the stairs and board. The stairs drive away, the door shuts and the plane takes off with them.
// While the plane flies its lap, the next group of departures turns up on the airport road (only where you can't
// see them appear), walks in through the gate with their suitcases, checks in and waits for the plane.
// People who live here come back on a later flight; visitors stay a few minutes, then fly home.
// Cheap on purpose: one stair truck, one door patch, two suitcase InstancedMeshes, two flight boards whose
// canvas is only redrawn when a line changes. No lights.
(function () {
  const MC = window.MC; if (!MC.scene || !MC.flight || !MC.npcKit) return;
  const THREE = MC.THREE, W = MC.W, scene = MC.scene, player = MC.player, K = MC.npcKit, F = MC.flight, npcs = MC.npcs;
  const { clamp, wrapAngle } = MC;
  const rnd = (a, b) => a + Math.random() * (b - a);   // not MC.rand: the city layout's seeded numbers stay as they were
  const any = a => a[Math.floor(Math.random() * a.length)];

  const CITIES = ["Coral Bay", "Maple Falls", "Silver Lake", "Pine Harbour", "Lotus Bay", "Cloud Peak", "Riverstone", "Amber Hills", "Bluewater", "Goldport"];
  const FIRST = ["Hana", "Luca", "Amara", "Felix", "Yara", "Diego", "Ines", "Kenji", "Freya", "Malik", "Elif", "Oscar", "Zuri", "Ivan", "Noor", "Mateo"];
  const MAX_AWAY = 8, MAX_VISITORS = 8;

  // ---------- Places ----------
  const G = W.GATE, TZ = W.TERMINAL_Z, SIDE = -141.6;
  const inX = G.lanes[0][0] + 1.1, outX = G.lanes[1][1] - 1.0, kerb = TZ + 10.6, front = TZ + 9.75;
  const DOOR_IN = -114, DOOR_OUT = -66;                   // terminal front doors (check-in on the west, arrivals hall on the east)
  const BACK = TZ - 9 - 0.75, BACK_DEP = -124, BACK_ARR = -104;   // airside doors at the back of the terminal
  const WAIT = { x: -184, z: -189.6 };                    // waiting line on the apron, between the two parked planes' tails

  // The stand: where the plane stops (main wheels on the runway hold point, nose east).
  const st = F.stand, sp = Math.sin(st.psi), cp = Math.cos(st.psi), gx = st.x + sp, gz = st.z + cp;   // plane group origin
  const toWorld = (lx, lz) => [gx + lx * cp + lz * sp, gz - lx * sp + lz * cp];
  const SIDE_SGN = toWorld(-1, 0)[1] > toWorld(1, 0)[1] ? -1 : 1;   // the plane's side that faces the terminal
  const DOOR_LZ = 9.3, SILL = 2.3;
  const [dX, dZ] = toWorld(SIDE_SGN * 1.75, DOOR_LZ);    // bottom of the open door, at ground level
  const ux = dX - toWorld(0, DOOR_LZ)[0], uz = dZ - toWorld(0, DOOR_LZ)[1], ul = Math.hypot(ux, uz);
  const OUT = [ux / ul, uz / ul];                         // out from the door, square to the plane
  const at = d => [dX + OUT[0] * d, dZ + OUT[1] * d];
  const STAIR_LEN = 5.5, FOOT = at(6.1), FOOT_ARR = [FOOT[0] + 1.2, FOOT[1] + 0.6], FOOT_DEP = [FOOT[0] - 1.2, FOOT[1] + 0.6];

  // ---------- Stair truck ----------
  const stairs = (() => {
    const g = new THREE.Group(), yellow = MC.mat(0xf2c200, 0.55, 0.2), steel = MC.mat(0x9aa0a6, 0.45, 0.7), dark = MC.mat(0x2b2f33, 0.8), tyre = MC.mat(0x1b1b1b, 0.9);
    const box = (w, h, d, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; g.add(o); return o; };
    const N = 12, rise = SILL / N, run = (STAIR_LEN - 1.0) / (N - 1);
    box(1.4, 0.1, 1.0, steel, 0, SILL - 0.05, 0.5);                                         // top platform
    for (let i = 1; i < N; i++) box(1.3, 0.06, run + 0.04, steel, 0, SILL - i * rise - 0.03, 1.0 + (i - 0.5) * run);
    const slope = Math.atan2(SILL, STAIR_LEN - 1.0), len = Math.hypot(SILL, STAIR_LEN - 1.0);
    for (const x of [-0.72, 0.72]) {
      box(0.08, 0.28, len, yellow, x, SILL / 2 - 0.1, 1.0 + (STAIR_LEN - 1.0) / 2, slope);   // stringers
      box(0.05, 0.05, len, yellow, x, SILL / 2 + 0.85, 1.0 + (STAIR_LEN - 1.0) / 2, slope); // handrails
      box(0.05, 0.05, 1.0, yellow, x, SILL + 0.95, 0.5);                                    // platform rails
      for (const z of [0.05, 1.0]) box(0.05, 0.95, 0.05, yellow, x, SILL + 0.47, z);
      for (const z of [2.6, 4.2]) box(0.05, 0.95, 0.05, yellow, x, SILL - (z - 1.0) * SILL / (STAIR_LEN - 1.0) + 0.47, z);
      for (const z of [0.25, 0.9]) box(0.12, SILL - 0.4, 0.12, steel, x * 0.85, (SILL - 0.4) / 2 + 0.3, z);   // legs under the platform
    }
    box(1.5, 0.18, 5.2, dark, 0, 0.38, 2.7);                                                  // chassis
    for (const x of [-0.7, 0.7]) for (const z of [0.6, 4.9]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12).rotateZ(Math.PI / 2), tyre); w.position.set(x, 0.3, z); g.add(w); }
    MC.joinChildren(g);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.rotation.y = Math.atan2(OUT[0], OUT[1]); g.visible = false; scene.add(g);
    return { g, off: 14, want: 14 };
  })();
  const placeStairs = () => { const [x, z] = at(stairs.off); stairs.g.position.set(x, 0, z); stairs.g.visible = stairs.off < 13.9; };
  placeStairs();
  // You can't walk through the stair truck (the people using the stairs are moved along them directly).
  {
    const base = MC.planeHit;
    MC.planeHit = (x, z, r) => {
      if (base && base(x, z, r)) return true;
      if (!stairs.g.visible) return false;
      const [sx, sz] = at(stairs.off), rx = x - sx, rz = z - sz, a = rx * OUT[0] + rz * OUT[1], b = rx * OUT[1] - rz * OUT[0];
      return a > -r && a < STAIR_LEN + r && Math.abs(b) < 0.8 + r;
    };
  }
  // The open front door: a dark curved patch on the fuselage, shown while the stairs are up against it.
  const door = (() => {
    const th = SIDE_SGN < 0 ? Math.PI * 1.5 : Math.PI * 0.5, half = 0.47;
    const geo = new THREE.CylinderGeometry(1.925, 1.925, 0.95, 8, 1, true, th - half, half * 2).rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x15191d, roughness: 0.9, side: THREE.DoubleSide }));
    m.position.set(0, 3.2, DOOR_LZ); m.visible = false; F.plane.add(m); return m;
  })();

  // ---------- Airside doors at the back of the terminal (and a GATE 1 sign) ----------
  {
    const glass = MC.mat(0x2b3a46, 0.15, 0.6), frame = MC.mat(0xadb5bd, 0.5, 0.5);
    for (const x of [BACK_DEP, BACK_ARR]) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 0.2), glass); d.position.set(x, 1.4, TZ - 9.08); scene.add(d);
      const f = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.2, 0.3), frame); f.position.set(x, 2.9, TZ - 9.1); scene.add(f);
    }
    const [c, g] = MC.canvas(256, 64); g.fillStyle = "#0b7285"; g.fillRect(0, 0, 256, 64); g.fillStyle = "#fff"; g.font = "bold 34px Arial"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("✈ GATE 1", 128, 33);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), new THREE.MeshBasicMaterial({ map: MC.tex(c, false), toneMapped: false })); s.position.set((BACK_DEP + BACK_ARR) / 2, 3.6, TZ - 9.12); s.rotation.y = Math.PI; scene.add(s);
    // Yellow walkway and waiting line on the apron.
    const paint = MC.mat(0xf2c200, 0.7);
    const line = new THREE.Mesh(MC.floorGeo(9, 0.25, 9), paint); line.position.set(WAIT.x, 0.05, WAIT.z - 1.3); scene.add(line);
  }

  // ---------- Flight boards on the terminal front ----------
  const boards = ["DEPARTURES", "ARRIVALS"].map((title, k) => {
    const [c, g] = MC.canvas(512, 192), t = MC.tex(c, false);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.6), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
    m.position.set(k ? -78 : -102, 5.2, TZ + 9.2); scene.add(m);
    return { c, g, t, title, rows: [], key: "" };
  });
  function drawBoard(b) {
    const key = JSON.stringify(b.rows); if (key === b.key) return; b.key = key;
    const g = b.g;
    g.fillStyle = "#101418"; g.fillRect(0, 0, 512, 192);
    g.fillStyle = "#0b7285"; g.fillRect(0, 0, 512, 46);
    g.fillStyle = "#fff"; g.font = "bold 30px Arial"; g.textBaseline = "middle"; g.textAlign = "left"; g.fillText((b.title === "DEPARTURES" ? "🛫 " : "🛬 ") + b.title, 14, 24);
    g.font = "bold 26px monospace";
    b.rows.slice(0, 3).forEach(([flt, city, status, col], i) => {
      const y = 72 + i * 44;
      g.textAlign = "left"; g.fillStyle = "#ffd43b"; g.fillText(flt, 14, y); g.fillStyle = "#f1f3f5"; g.fillText(city.toUpperCase().slice(0, 12), 120, y);
      g.textAlign = "right"; g.fillStyle = col || "#69db7c"; g.fillText(status, 498, y);
    });
    b.t.needsUpdate = true;
  }

  // ---------- Suitcases (four InstancedMeshes for everyone carrying one: 4 draw calls in all) ----------
  // A hard-shell spinner case: rounded shell with raised ribs (in the owner's colour), a dark zip seam all round,
  // corner guards, four spinner wheels, a top carry handle, a luggage tag, and a telescopic pull handle whose
  // rods slide out to reach the owner's hand. Its own space: the origin is on the ground under the handle-side
  // wheels, +Y up, the handle face looks along +Z (towards the owner), the shell runs back along -Z.
  const CW = 0.4, CH = 0.56, CD = 0.24, CB = 0.055, TOP = CB + CH, Z0 = -0.015;   // width, shell height, depth, wheel gap
  const vcol = (g, hex) => { const q = g.index ? g.toNonIndexed() : g; const c = new THREE.Color(hex), n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); q.setAttribute("color", new THREE.BufferAttribute(a, 3)); return q; };
  const joinC = list => { const g = MC.mergeGeos(list); let o = 0; const a = new Float32Array(g.attributes.position.count * 3); for (const q of list) { a.set(q.attributes.color.array, o * 3); o += q.attributes.position.count; } g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g; };
  // Rounded box: rows of the grid bunch up near the edges, then every point is pushed out to radius r round the
  // inner box, so edges and corners are smooth and normals come out exact.
  function roundBox(w, h, d, r, m = 3) {
    const n = 2 * m + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n), P0 = g.attributes.position, N0 = g.attributes.normal;
    const half = [w / 2, h / 2, d / 2], v = [0, 0, 0], q = [0, 0, 0];
    const remap = (t, hf) => { const k = Math.round((t + 0.5) * n); return k <= m ? -hf + r * k / m : k >= n - m ? hf - r * (n - k) / m : -hf + r + (hf * 2 - r * 2) * (k - m) / (n - 2 * m); };
    for (let i = 0; i < P0.count; i++) {
      v[0] = remap(P0.getX(i), half[0]); v[1] = remap(P0.getY(i), half[1]); v[2] = remap(P0.getZ(i), half[2]);
      for (let a = 0; a < 3; a++) q[a] = Math.max(-half[a] + r, Math.min(half[a] - r, v[a]));
      let dx = v[0] - q[0], dy = v[1] - q[1], dz = v[2] - q[2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      P0.setXYZ(i, q[0] + dx * r, q[1] + dy * r, q[2] + dz * r); N0.setXYZ(i, dx, dy, dz);
    }
    g.deleteAttribute("uv"); return g;
  }
  const lite = MC.Q.detail < 1, seg = lite ? 2 : 3;
  const midZ = Z0 - CD / 2, midY = CB + CH / 2;
  const shellParts = [vcol(roundBox(CW, CH, CD, 0.045, seg).translate(0, midY, midZ), 0xffffff)];
  for (const x of [-0.13, -0.045, 0.045, 0.13]) for (const sz of [1, -1])   // raised ribs on both big faces
    shellParts.push(vcol(roundBox(0.034, CH - 0.11, 0.016, 0.007, 1).translate(x, midY, midZ + sz * (CD / 2 + 0.002)), 0xe6e6e6));
  const caseShell = joinC(shellParts);
  const DARK = 0x26282b, BLACK = 0x121314;
  const trim = [
    vcol(roundBox(CW + 0.008, CH + 0.008, 0.016, 0.047, seg).translate(0, midY, midZ), DARK),                 // zip seam all round
    vcol(new THREE.BoxGeometry(0.018, 0.04, 0.006).translate(0.08, TOP + 0.001, midZ + 0.012), 0xadb5bd),   // zip pull
    vcol(roundBox(0.29, 0.04, 0.04, 0.012, 1).translate(0, TOP - 0.012, Z0 - 0.014), DARK),                  // handle housing on top
    vcol(roundBox(0.03, 0.035, 0.03, 0.01, 1).translate(-0.065, TOP + 0.01, midZ), DARK),                   // top carry handle: posts
    vcol(roundBox(0.03, 0.035, 0.03, 0.01, 1).translate(0.065, TOP + 0.01, midZ), DARK),
    vcol(roundBox(0.16, 0.022, 0.034, 0.01, 1).translate(0, TOP + 0.032, midZ), DARK),                      //   and grip
    vcol(new THREE.BoxGeometry(0.006, 0.05, 0.004).translate(0.045, TOP + 0.005, midZ + 0.018), DARK),     // tag strap
    vcol(new THREE.BoxGeometry(0.05, 0.075, 0.005).rotateZ(0.12).translate(0.05, TOP - 0.045, midZ + CD / 2 + 0.006), 0xffd43b),   // luggage tag
    vcol(new THREE.BoxGeometry(0.036, 0.022, 0.002).rotateZ(0.12).translate(0.05, TOP - 0.04, midZ + CD / 2 + 0.0092), 0xf8f9fa),  //   its label
    vcol(new THREE.BoxGeometry(0.07, 0.016, 0.003).translate(0, TOP - 0.1, midZ - CD / 2 - 0.011), 0xced4da),                     // badge on the front
  ];
  for (const sx of [-1, 1]) for (const zz of [Z0 - 0.03, Z0 - CD + 0.03]) {
    const x = sx * (CW / 2 - 0.035);
    trim.push(vcol(roundBox(0.075, 0.06, 0.075, 0.02, 1).translate(sx * (CW / 2 - 0.03), CB + 0.025, zz + (zz > midZ ? 0.003 : -0.003)), DARK));   // bottom corner guard
    trim.push(vcol(roundBox(0.06, 0.04, 0.06, 0.016, 1).translate(sx * (CW / 2 - 0.03), TOP - 0.018, zz + (zz > midZ ? 0.003 : -0.003)), DARK)); // top corner guard
    trim.push(vcol(new THREE.CylinderGeometry(0.018, 0.022, 0.02, lite ? 6 : 10).translate(x, CB - 0.006, zz), DARK));                        // swivel
    trim.push(vcol(new THREE.BoxGeometry(0.012, 0.05, 0.05).translate(x - 0.018, CB - 0.025, zz), DARK));                                      // fork
    trim.push(vcol(new THREE.CylinderGeometry(0.026, 0.026, 0.022, lite ? 8 : 14).rotateZ(Math.PI / 2).translate(x + 0.002, 0.026, zz), BLACK)); // wheel
    trim.push(vcol(new THREE.CylinderGeometry(0.012, 0.012, 0.024, 6).rotateZ(Math.PI / 2).translate(x + 0.002, 0.026, zz), 0x868e96));        // hub
  }
  const caseTrim = joinC(trim);
  const rodG = joinC([-1, 1].map(s => vcol(new THREE.CylinderGeometry(0.009, 0.009, 1, 8).translate(s * 0.115, 0.5, Z0 - 0.014), 0xffffff)));   // 1 m tall: scaled to the pull-out
  const gripG = joinC([
    vcol(roundBox(0.27, 0.03, 0.038, 0.013, 1).translate(0, 0.022, Z0 - 0.014), DARK),
    ...[-1, 1].map(s => vcol(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 8).translate(s * 0.115, 0, Z0 - 0.014), DARK)),
  ]);
  const GRIP_UP = 0.022, GH = TOP - 0.03 + GRIP_UP;      // grip centre above the rod tops; its height with the rods in
  const BAGS = 32;
  const vMat = (r, m) => MC.mat(0xffffff, r, m, { vertexColors: true });
  const bagBody = new THREE.InstancedMesh(caseShell, vMat(0.32, 0.08), BAGS);
  const bagTrim = new THREE.InstancedMesh(caseTrim, vMat(0.6, 0.1), BAGS);
  const bagRods = new THREE.InstancedMesh(rodG, MC.mat(0xc8ccd0, 0.25, 0.9, { vertexColors: true }), BAGS);
  const bagGrip = new THREE.InstancedMesh(gripG, vMat(0.55, 0.05), BAGS);
  const BAG_COLS = [0x1c7ed6, 0xc92a2a, 0x2f9e44, 0x2b2d31, 0xf08c00, 0x9c36b5, 0xadb5bd, 0x1b2a4a, 0x0c8599, 0xf3a6b8, 0x7a1f2b, 0xe9ecef].map(c => new THREE.Color(c));
  const bagMeshes = [bagBody, bagTrim, bagRods, bagGrip];
  for (const m of bagMeshes) { m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.name = "suitcases"; scene.add(m); }
  const bm = new THREE.Matrix4(), bm2 = new THREE.Matrix4(), bq = new THREE.Quaternion(), bp = new THREE.Vector3(), bs = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  const bHand = new THREE.Vector3(), bE = new THREE.Euler(0, 0, 0, "YXZ"), bOff = new THREE.Matrix4(), bArm = new THREE.Matrix4();

  // ---------- State ----------
  const trips = new Set();          // everyone on a trip who is out in the world
  const hidden = [];                // { n, until, then } people inside the terminal
  const aboard = [];                // departures on board
  const away = [];                  // locals away in another city { n, back, city }
  const pool = [];                  // visitor models that flew home, reused for the next visitors
  const stats = { skips: 0, joined: 0, boarded: 0, arrived: 0, flights: 0 };
  let visitors = 0, clock = 0, flightNo = 200 + Math.floor(Math.random() * 600);
  const nextNo = () => "SA " + (flightNo = flightNo >= 899 ? 201 : flightNo + 1 + Math.floor(Math.random() * 7));
  let dep = { no: nextNo(), city: any(CITIES), status: "CHECK-IN" }, arr = { no: nextNo(), city: any(CITIES.filter(c => c !== dep.city)), status: "LANDED" };
  const past = { dep: [], arr: [] };
  const stand = { phase: "idle", t: 0, queue: [], boarding: [] };

  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4();
  function unseen(x, z, near = 45) {
    const d = Math.hypot(x - player.x, z - player.z); if (d < near) return false; if (d > 140) return true;
    const cam = MC.camera; pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
    return !frustum.containsPoint(bp.set(x, 1, z)) && !frustum.containsPoint(bp.set(x, 2.5, z));
  }
  function hide(n) {
    const i = npcs.indexOf(n); if (i >= 0) npcs.splice(i, 1);
    if (K.isTalking(n)) K.closeTalk();
    scene.remove(n.model); n.model.visible = false; if (n.bubble) { scene.remove(n.bubble); n.bubble = null; }
    trips.delete(n);
  }
  function show(n, x, z, yaw) {
    Object.assign(n, { x, z, y: W.ground(x, z), yaw, goalX: null, path: null, noProg: 0, stuck: 0, acc: 0, move: 0, hostile: false, flee: 0, chase: false, state: "trip", lod: 0 });
    if (!npcs.includes(n)) npcs.push(n);
    if (!n.model.parent) scene.add(n.model);
    trips.add(n);
  }
  const route = (n, kind, stage, pts) => { n.trip = Object.assign(n.trip || {}, { kind, stage, pts, i: 0, t: 0 }); n.state = "trip"; };

  // ---------- Walking a trip ----------
  // Follow the waypoints; if someone gets boxed in where nobody can see, they quietly skip to the next waypoint.
  function follow(n, dt) {
    const tr = n.trip, [tx, tz] = tr.pts[tr.i];
    if (K.walkTo(n, tx, tz, n.speed, dt) || Math.hypot(tx - n.x, tz - n.z) < 0.5) { tr.i++; n.goalX = null; n.path = null; }
    else if (n.noProg > 8 && unseen(n.x, n.z, 30) && !W.hits(tx, tz, 0.35)) { n.x = tx; n.z = tz; n.y = W.ground(tx, tz); tr.i++; n.noProg = 0; n.goalX = null; stats.skips++; }
    return tr.i >= tr.pts.length;
  }
  // Up or down the stairs: moved straight along them, feet on the steps.
  function onStairs(n, d) {
    const [x, z] = at(d);
    n.x = x; n.z = z;
    n.y = d <= 1.0 ? SILL : d >= STAIR_LEN ? 0 : SILL * (STAIR_LEN - d) / (STAIR_LEN - 1.0);
  }
  MC.travelStep = function (n, dt) {
    const tr = n.trip; if (!tr) { n.state = "walk"; return; }
    tr.t += dt;
    switch (tr.stage) {
      case "toTerm":   // from the airport road, in through the gate, to the check-in doors
        if (follow(n, dt)) { n.wantHide = { until: clock + rnd(6, 10), then: "checked" }; n.move = 0; }
        break;
      case "toWait":   // from the airside door to the waiting line
        if (follow(n, dt)) { tr.stage = "wait"; n.phone = Math.random() < 0.5; }
        break;
      case "wait": {
        const [tx, tz] = tr.slot;
        if (Math.hypot(tx - n.x, tz - n.z) > 0.4) K.walkTo(n, tx, tz, 1.2, dt);
        else { n.move = Math.max(0, n.move - dt * 6); n.yaw += wrapAngle(Math.atan2(dX - n.x, dZ - n.z) - n.yaw) * Math.min(1, dt * 3); }
        break;
      }
      case "board":    // to the foot of the stairs, then up and in
        n.phone = false;
        if (follow(n, dt)) { tr.stage = "climb"; tr.d = STAIR_LEN + 0.6; }
        break;
      case "climb":
        tr.d -= dt * 1.0; onStairs(n, Math.max(0, tr.d)); n.move = 0.8; n.yaw = Math.atan2(-OUT[0], -OUT[1]);
        if (tr.d <= 0.1) { n.wantHide = { until: Infinity, then: "aboard" }; }
        break;
      case "down":
        tr.d += dt * 1.0; onStairs(n, tr.d); n.move = 0.8; n.yaw = Math.atan2(OUT[0], OUT[1]);
        if (tr.d >= STAIR_LEN + 0.6) { route(n, "arr", "toBack", [FOOT_ARR, [-170, -205], [-140, -197], [BACK_ARR, BACK - 0.6]]); }
        break;
      case "toBack":   // across the apron to the arrivals door
        if (follow(n, dt)) n.wantHide = { until: clock + rnd(5, 9), then: "bags" };
        break;
      case "out":      // out of the arrivals hall, through the gate, to the airport road
        if (follow(n, dt)) {
          // Join the nearest walking loop in the city.
          let best = null, bd = 1e9;
          for (const r of K.rings) for (let k = 0; k < 4; k++) {
            const [ax, az] = r[k], [bx, bz] = r[(k + 1) % 4], vx = bx - ax, vz = bz - az, t = clamp(((n.x - ax) * vx + (n.z - az) * vz) / (vx * vx + vz * vz), 0, 1);
            const px = ax + vx * t, pz = az + vz * t, d = Math.hypot(px - n.x, pz - n.z);
            if (d < bd) { bd = d; best = { r, k, px, pz }; }
          }
          route(n, n.trip.kind, "join", [[best.px, best.pz]]); n.trip.join = best;
        }
        break;
      case "join":
        if (follow(n, dt)) {
          const j = tr.join; n.ring = j.r; n.dir = 1; n.wp = (j.k + 1) % 4; n.state = "walk"; n.bag = false;
          n.trip = null; trips.delete(n); stats.joined++;
        }
        break;
      default: n.move = 0;
    }
  };

  // ---------- Departures: picking who flies, and getting them to the airport ----------
  // Spots on the airport road's city sidewalk where a departing person can turn up (out of sight).
  const SPAWNS = []; for (let x = -236; x <= 40; x += 4) if (!W.hits(x, SIDE, 0.5)) SPAWNS.push(x);
  const pending = [];   // { n, at } waiting to appear on the airport road
  function chooseDepartures(count) {
    const busy = new Set([...trips, ...pending.map(p => p.n), ...hidden.map(h => h.n), ...aboard]);
    // Visitors whose holiday is over go first, then locals (not too many away at once).
    const pool2 = npcs.filter(n => n.type === "civ" && n.state === "walk" && n.ring && !n.traveller && !n.chat && !n.vendor && !n.extra && !busy.has(n) && !n.hostile && !n.flee);
    const going = pool2.filter(n => n.visitor && clock > n.leaveAt);
    const locals = pool2.filter(n => !n.visitor && !n.jogger).sort(() => Math.random() - 0.5);
    while (going.length < count && locals.length && away.length + aboard.filter(n => !n.visitor).length + going.filter(n => !n.visitor).length < MAX_AWAY) going.push(locals.pop());
    going.slice(0, count).forEach((n, i) => pending.push({ n, at: clock + 4 + i * rnd(6, 12) }));
  }
  function sendToAirport(p) {
    const n = p.n;
    if (n.trip || n.state !== "walk" || n.hostile || n.flee > 0 || K.isTalking(n)) return true;   // busy: skip them this time
    if (!unseen(n.x, n.z)) return false;                              // never vanish in front of you
    const ok = SPAWNS.filter(x => unseen(x, SIDE, 40) && Math.abs(x - inX) > 8 && !MC.dynamicHit(x, SIDE, 0.5, n));
    if (!ok.length) return false;
    const x = ok.sort((a, b) => Math.abs(a - inX) - Math.abs(b - inX))[0];   // the nearest hidden spot to the gate
    hide(n);
    show(n, x, SIDE, x < inX ? Math.PI / 2 : -Math.PI / 2);
    n.bag = true; n.bagCol = BAG_COLS[Math.floor(Math.random() * BAG_COLS.length)]; n.phone = false;
    route(n, "dep", "toTerm", [[inX, SIDE], [inX, kerb], [DOOR_IN, front + 0.3]]);
    n.trip.city = dep.city;
    return true;
  }

  // ---------- Arrivals ----------
  function makeVisitor() {
    let n = pool.pop();
    if (!n) {
      n = K.add("civ", WAIT.x, WAIT.z, { look: { shirt: any([0xe8590c, 0x1971c2, 0x2f9e44, 0xae3ec9, 0xf08c00, 0x0ca678, 0xd6336c]), pants: any([0x212529, 0x1c3f94, 0x495057, 0x6b4f2a]) } });
      hide(n);
    }
    n.name = any(FIRST); n.visitor = true; n.from = arr.city; n.speed = rnd(1.25, 1.6);
    n.leaveAt = clock + rnd(240, 420);
    visitors++;
    return n;
  }
  function planArrivals() {
    const list = [];
    for (let i = away.length - 1; i >= 0 && list.length < 3; i--) if (clock > away[i].back) { const a = away.splice(i, 1)[0]; a.n.backFrom = arr.city; a.n.backT = clock + 240; list.push(a.n); }
    const want = Math.min(4, 2 + Math.floor(Math.random() * 3));
    while (list.length < want && visitors < MAX_VISITORS) list.push(makeVisitor());
    return list;
  }

  // ---------- The stand ----------
  F.busy = () => stand.phase !== "idle";
  function standStart() {
    stand.phase = "stairsIn"; stand.t = 0; stairs.want = 0;
    stand.queue = planArrivals();
    stand.boarding = [];
    arr.status = "LANDED"; dep.status = "BOARDING SOON";
  }
  F.onStand = standStart;
  F.onLand = () => { arr.status = "LANDED"; near(`🛬 Flight ${arr.no} from ${arr.city} has landed.`); };
  F.onTakeoff = () => {
    // Everyone on board has left the city.
    stats.flights++;
    for (const n of aboard.splice(0)) {
      n.trip = null; n.bag = false;
      if (n.visitor) { n.visitor = false; visitors--; pool.push(n); }
      else away.push({ n, back: clock + rnd(150, 300), city: dep.city });
    }
    past.dep.unshift([dep.no, dep.city, "DEPARTED", "#adb5bd"]); past.dep.length = Math.min(past.dep.length, 2);
    past.arr.unshift([arr.no, arr.city, "LANDED", "#69db7c"]); past.arr.length = Math.min(past.arr.length, 2);
    near(`🛫 Flight ${dep.no} to ${dep.city} took off.`);
    // Next flights: the plane flies to one city and comes back from another.
    dep = { no: nextNo(), city: any(CITIES.filter(c => c !== dep.city)), status: "CHECK-IN" };
    arr = { no: nextNo(), city: any(CITIES.filter(c => c !== dep.city)), status: "IN THE AIR" };
    chooseDepartures(2 + Math.floor(Math.random() * 3));
  };
  // A message when you're near the airport.
  const near = msg => { if (player.z < -110 && MC.toast) MC.toast(msg); };

  function updateStand(dt) {
    stand.t += dt;
    const S = stand;
    if (S.phase === "stairsIn") {
      if (stairs.off <= 0.01 && S.t > 2) { door.visible = true; S.phase = "deboard"; S.t = 0; S.next = 0.5; dep.status = "BOARDING SOON"; }
    } else if (S.phase === "deboard") {
      // One by one out of the door and down the stairs.
      if (S.queue.length && S.t > S.next) {
        const n = S.queue.shift(); show(n, ...at(0.3), Math.atan2(OUT[0], OUT[1]));
        n.bag = false; n.y = SILL; route(n, "arr", "down", []); n.trip.d = 0.3; n.trip.city = arr.city;
        S.next = S.t + rnd(1.6, 2.4); stats.arrived++;
      }
      // Off the stairs and clear of the plane: start boarding.
      const still = [...trips].some(n => n.trip.kind === "arr" && (n.trip.stage === "down" || (n.trip.stage === "toBack" && n.trip.i < 2)));
      if (!S.queue.length && !still && S.t > 1) { S.phase = "board"; S.t = 0; dep.status = "BOARDING"; near(`✈️ Flight ${dep.no} to ${dep.city} is boarding at Gate 1.`); }
    } else if (S.phase === "board") {
      // Everyone at the waiting line walks to the stairs; latecomers who reach the line while boarding go too.
      for (const n of trips) if (n.trip.kind === "dep" && n.trip.stage === "wait" && !S.boarding.includes(n)) {
        S.boarding.push(n); route(n, "dep", "board", [[FOOT_DEP[0] - 1, FOOT_DEP[1] + 3], FOOT_DEP]);
      }
      const left = S.boarding.filter(n => !aboard.includes(n));
      // Give stragglers a while, then close the door (anyone left catches the next flight).
      const timeUp = S.t > 75;
      const you = MC.travelPlaces.holdDoor && MC.travelPlaces.holdDoor();   // you have a ticket and are on your way to the stairs
      if ((!left.length && S.t > 6 && !you) || timeUp) {
        for (const n of left) { if (n.trip && n.trip.stage === "climb") { hide(n); aboard.push(n); } else if (n.trip) { route(n, "dep", "wait", []); n.trip.slot = slotFor(n); } }
        door.visible = false; stairs.want = 14; S.phase = "stairsOut"; S.t = 0; dep.status = "CLOSED";
      }
    } else if (S.phase === "stairsOut") {
      if (stairs.off >= 13.99) S.phase = "idle";
    }
    // Stair truck drives in and out.
    if (stairs.off !== stairs.want) { stairs.off = stairs.want > stairs.off ? Math.min(stairs.want, stairs.off + dt * 4.5) : Math.max(stairs.want, stairs.off - dt * 4.5); placeStairs(); }
  }
  // Waiting line spots, 1.1 m apart in two rows.
  function slotFor(n) {
    const used = new Set([...trips].filter(o => o !== n && o.trip && o.trip.slot).map(o => o.trip.slotK));
    let k = 0; while (used.has(k)) k++;
    n.trip.slotK = k;
    return [WAIT.x - 3.85 + (k % 8) * 1.1, WAIT.z + Math.floor(k / 8) * 1.1];
  }

  // ---------- Per frame ----------
  MC.systems.push({
    update(dt) {
      clock += dt;
      // People who walked into a door disappear inside (outside the npc loop, so the list isn't changed mid-loop).
      for (const n of [...trips]) if (n.wantHide) {
        const h = n.wantHide; n.wantHide = null; hide(n);
        if (h.then === "aboard") { aboard.push(n); n.bag = false; stats.boarded++; } else hidden.push({ n, until: h.until, then: h.then });
      }
      for (let i = hidden.length - 1; i >= 0; i--) {
        const h = hidden[i]; if (clock < h.until) continue;
        const n = h.n;
        if (h.then === "checked") {   // checked in (bag dropped off): out of the back door to the waiting line
          if (MC.dynamicHit(BACK_DEP, BACK - 0.6, 0.4, n)) continue;
          hidden.splice(i, 1); show(n, BACK_DEP, BACK - 0.6, Math.PI); n.bag = false;
          route(n, "dep", "toWait", [[-150, -190.5]]); n.trip.slot = slotFor(n); n.trip.pts.push(n.trip.slot);
        } else if (h.then === "bags") {   // bags collected: out of the front doors, through the gate, into the city
          if (MC.dynamicHit(DOOR_OUT, front + 0.3, 0.4, n)) continue;
          hidden.splice(i, 1); show(n, DOOR_OUT, front + 0.3, 0); n.bag = true; n.bagCol = n.bagCol || BAG_COLS[Math.floor(Math.random() * BAG_COLS.length)];
          route(n, "arr", "out", [[outX, kerb], [outX, SIDE]]);
        }
      }
      for (let i = pending.length - 1; i >= 0; i--) if (clock > pending[i].at) { if (sendToAirport(pending[i])) pending.splice(i, 1); else pending[i].at = clock + 2; }
      // Visitors who stayed long enough head home on a coming flight.
      if ((this.chk = (this.chk || 0) - dt) <= 0) {
        this.chk = 10;
        if (F.phase() === "air" || F.phase() === "taxi") {
          const due = npcs.filter(n => n.visitor && clock > n.leaveAt && n.state === "walk" && !n.trip && !pending.some(p => p.n === n)).length;
          if (due && pending.length < 4) chooseDepartures(Math.min(2, due));
        }
      }
      updateStand(dt);
      // Flight boards (redrawn only when a line changes).
      const depRows = [[dep.no, dep.city, dep.status, dep.status === "BOARDING" ? "#ffd43b" : dep.status === "CLOSED" ? "#ff8787" : "#69db7c"], ...past.dep];
      const arrStatus = F.phase() === "air" ? "IN THE AIR" : F.phase() === "taxi" || F.phase() === "stand" ? "LANDED" : arr.status;
      const arrRows = [[arr.no, arr.city, arrStatus, arrStatus === "IN THE AIR" ? "#74c0fc" : "#69db7c"], ...past.arr];
      boards[0].rows = depRows; boards[1].rows = arrRows;
      if ((this.bt = (this.bt || 0) - dt) <= 0) { this.bt = 0.5; boards.forEach(drawBoard); }
    },
  });

  // Suitcases go in their owners' hands. Placed at the start of every render (after the hands have moved), so
  // they never lag a frame behind. The case leans back on its wheels just far enough for the pull handle to end
  // exactly in the hand: wheels on the ground, rods slid out further while walking, case upright while standing.
  const caseAt = (k, n, hx, hy, hz, yaw, mv, s) => {
    const h = hy - n.y;
    const ext = clamp(lerp(h / s - GH, 0.42, mv), 0.02, 0.5);   // rods pulled out (metres, in case units)
    const L = (GH + ext) * s;
    const tilt = Math.acos(clamp(h / L, -1, 1));
    const fx = Math.sin(yaw), fz = Math.cos(yaw), back = L * Math.sin(tilt);
    bp.set(hx - fx * back, n.y, hz - fz * back);
    bE.set(tilt, yaw, 0); bq.setFromEuler(bE); bs.setScalar(s);
    bm.compose(bp, bq, bs);
    put(k, n, ext);
  };
  const put = (k, n, ext) => {
    bagBody.setMatrixAt(k, bm); bagTrim.setMatrixAt(k, bm);
    bagRods.setMatrixAt(k, bm2.copy(bm).multiply(bOff.makeScale(1, ext, 1).setPosition(0, TOP - 0.03, 0)));
    bagGrip.setMatrixAt(k, bm2.copy(bm).multiply(bOff.makeTranslation(0, TOP - 0.03 + ext, 0)));
    bagBody.setColorAt(k, n.bagCol || (n.bagCol = BAG_COLS[Math.floor(Math.random() * BAG_COLS.length)]));
  };
  const lerp = MC.lerp, cr0 = new THREE.Vector3();
  const prevBR = scene.onBeforeRender;
  scene.onBeforeRender = function (...args) {
    if (prevBR) prevBR.apply(this, args);
    let k = 0;
    for (const n of npcs) {
      if (!n.bag || k >= BAGS || n.dist > 120 || (n.lod !== 1 && n.lod !== 2)) continue;
      const u = n.model.userData, s = u.scale || 1;
      if (n.lod === 2 && n.model.visible) {
        if (u.caseHold) {
          u.elbowR.updateWorldMatrix(false, false);
          bHand.set(0, P_HAND[0], P_HAND[1]).applyMatrix4(u.elbowR.matrixWorld);
          caseAt(k, n, bHand.x, bHand.y, bHand.z, n.yaw, u.caseMove || 0, s);
        } else {
          // Hands busy (a fight, a fall, sitting): the case stands on its own at their right side.
          const c = Math.cos(n.yaw), sn = Math.sin(n.yaw);
          bm.compose(bp.set(n.x + c * 0.42 * s, n.y, n.z - sn * 0.42 * s), bq.setFromAxisAngle(up, n.yaw), bs.setScalar(s));
          put(k, n, 0.02);
        }
      } else if (n.lod === 1 && MC.crowd) {
        // Far crowd figure: its right arm reaches back to the handle (see People.crowd).
        const arm = MC.crowd.limbs.find(l => l.name === "armR");
        if (!arm || n.ci === undefined) continue;
        arm.mesh.getMatrixAt(n.ci, bArm);
        cr0.set(0, -0.55, 0).applyMatrix4(bArm);
        caseAt(k, n, cr0.x, cr0.y, cr0.z, n.yaw, Math.min(1, n.move), s);
      } else continue;
      k++;
    }
    for (const m of bagMeshes) { m.count = k; m.instanceMatrix.needsUpdate = true; }
    if (bagBody.instanceColor) bagBody.instanceColor.needsUpdate = true;
  };
  const P_HAND = MC.People.HAND;

  // What travellers say when you talk to them.
  MC.travelTalk = n => {
    const tr = n.trip;
    if (tr && tr.kind === "dep") return tr.stage === "wait" || tr.stage === "board" ? `I'm on flight ${dep.no} to ${tr.city || dep.city}. Boarding any minute now!` : `I'm off to ${tr.city || dep.city} today. Can't miss my flight!`;
    if (tr && tr.kind === "arr") return n.visitor ? `I just flew in from ${n.from}! Your city looks huge. Where should I go first?` : `Back from ${n.backFrom}! It's good to be home.`;
    if (n.visitor) return any([`Hi! I'm visiting from ${n.from}. Lovely city!`, `I flew in from ${n.from} for a few days. The beach here is great.`]);
    if (n.backFrom && clock < n.backT) return `I just got back from ${n.backFrom}. I missed this place!`;
    return null;
  };

  // Start: the plane is at the stand, so the first visitors are just getting off, and a few people are already
  // waiting to fly out (put straight on the waiting line, before you've seen anything).
  {
    const seed = npcs.filter(n => n.type === "civ" && n.state === "walk" && n.ring && !n.traveller && !n.chat && !n.jogger && Math.hypot(n.x - player.x, n.z - player.z) > 60).sort(() => Math.random() - 0.5).slice(0, 3);
    for (const n of seed) { hide(n); show(n, 0, 0, 0); route(n, "dep", "wait", []); n.trip.slot = slotFor(n); n.trip.city = dep.city; [n.x, n.z] = n.trip.slot; n.y = W.ground(n.x, n.z); n.yaw = Math.PI; }
    standStart();
  }

  // For flying yourself (mc-fly.js): the check-in door, the airside back door, the waiting line, the stairs and
  // the stand's phase. canClose() can hold the door open while you walk to the stairs with a ticket.
  MC.travelPlaces = { DOOR_IN, front, kerb, BACK_DEP, BACK, WAIT, FOOT_DEP, FOOT_ARR, OUT, SIDE_SGN, phase: () => stand.phase, dep: () => dep, t: () => stand.t, holdDoor: null };
  // Test hooks.
  Object.assign(window.MetroCity, { travel: { trips, hidden, aboard, away, pending, stand, stairs, door, boards, chooseDepartures, stats, info: () => ({ phase: stand.phase, dep, arr, trips: trips.size, hidden: hidden.length, aboard: aboard.length, away: away.length, pending: pending.length, visitors, clock }) } });
})();
