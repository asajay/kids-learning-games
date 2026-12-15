// Metro City map: layout, ground height, water, solid colliders and the static 3D scene.
//
// Layout (metres, north is -z):
//   Airport          z -250 .. -156  (runway, terminal, control tower, hangars, planes)
//   City grid        roads at x = XR, z = ZR; 24 blocks between them
//   Beach            z 171 .. 200 (sand), sea from z 200, swim limit (buoy line) at z = SEA_LIMIT
//   Map border       solid wall at x = +-LIMIT and z = -LIMIT; buoy line + breakwaters at sea.
(function () {
  const MC = window.MC, THREE = MC.THREE, { clamp, rr, pick } = MC;
  const W = MC.W = {};

  const XR = W.XR = [-210, -140, -70, 0, 70, 140, 210];
  const ZR = W.ZR = [-150, -80, -10, 60, 130, 165];
  const ROAD = W.ROAD = 12;                 // road width
  const LIMIT = W.LIMIT = 250;              // land border
  const SEA_LIMIT = W.SEA_LIMIT = 242;      // swim limit in the sea
  const SHORE = W.SHORE = 200;              // where the sea starts
  const BEACH = W.BEACH = 171;              // top of the sand
  const SEA_Y = W.SEA_Y = -0.35;            // sea surface
  const PLAZA = W.PLAZA = 0.15;             // block surface (paving / park grass) height
  const POND = W.POND = { x: -105, z: 25, r: 13, rim: 0.8, y: -0.05, rimH: 0.4, fence: 14.4 };

  // ---------- Block plan ----------
  // Rows by z band, columns by x band. Types decide what is built on each block.
  const PLAN = [
    ["apartments", "hotel", "office", "office", "apartments", "warehouse"],
    ["shops", "apartments", "towers", "towers", "police", "gym"],
    ["mall", "park", "towers", "towers", "apartments", "office"],
    ["services", "shops", "apartments", "showroom", "office", "stunt"],
    ["beachfront", "beachfront", "beachfront", "beachfront", "beachfront", "beachfront"],
  ];
  const blocks = W.blocks = [];
  for (let r = 0; r < ZR.length - 1; r++) for (let c = 0; c < XR.length - 1; c++) {
    const x0 = XR[c] + ROAD / 2, x1 = XR[c + 1] - ROAD / 2, z0 = ZR[r] + ROAD / 2, z1 = ZR[r + 1] - ROAD / 2;
    blocks.push({ r, c, type: PLAN[r][c], x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 });
  }
  // Hard surfaces (roads, runway, taxiway, aprons): grass tufts and bushes must never be scattered on them.
  const paved = W.paved = [];
  W.pave = (cx, cz, w, d) => paved.push({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 });
  W.onPaved = (x, z, m = 0) => paved.some(p => x > p.x0 - m && x < p.x1 + m && z > p.z0 - m && z < p.z1 + m);
  W.blockAt = (x, z) => blocks.find(b => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) || null;
  W.blockOf = type => blocks.find(b => b.type === type);

  // ---------- Colliders ----------
  // Boxes {x0,x1,z0,z1,h} and circles {x,z,r,h}. h is the top height: things lower than the
  // step height can be stepped onto by ground height instead, so every collider here is a wall.
  const boxes = W.boxes = [], circles = W.circles = [];
  const CELL = 16, grid = new Map();
  const cellKey = (i, j) => i * 10007 + j;
  function index(o, x0, x1, z0, z1) {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
      const k = cellKey(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o);
    }
  }
  W.addBox = function (x0, x1, z0, z1, h = 50, tag) {
    const b = { kind: "box", x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), h, tag };
    boxes.push(b); index(b, b.x0, b.x1, b.z0, b.z1); return b;
  };
  W.addCircle = function (x, z, r, h = 50, tag) { const c = { kind: "circle", x, z, r, h, tag }; circles.push(c); index(c, x - r, x + r, z - r, z + r); return c; };
  W.near = function (x, z, rad) {
    const out = new Set();
    for (let i = Math.floor((x - rad) / CELL); i <= Math.floor((x + rad) / CELL); i++) for (let j = Math.floor((z - rad) / CELL); j <= Math.floor((z + rad) / CELL); j++) {
      const l = grid.get(cellKey(i, j)); if (l) for (const o of l) out.add(o);
    }
    return out;
  };
  // Does a circle at (x,z) of radius r, with feet at height y, hit any solid thing?
  // Airport sensor gate: two lanes (in = west, out = east) each closed by a boom arm. A lane whose arm is
  // down is solid; mc-npcs.js lifts the arms when a person or vehicle comes near (W.GATE.open[k], 0..1).
  const GATE = W.GATE = { x: -90, z: -156.5, armZ: -157.3, half: 7, post: 1.1, island: 0.8, open: [0, 0], lanes: [[-97, -90.8], [-89.2, -83]] };
  function gateHit(x, z, r) {
    if (Math.abs(z - GATE.armZ) > r + 0.35 || x < GATE.x - GATE.half - r || x > GATE.x + GATE.half + r) return false;
    for (let k = 0; k < 2; k++) {
      if (GATE.open[k] > 0.55) continue;
      const [x0, x1] = GATE.lanes[k], cx = clamp(x, x0, x1), cz = clamp(z, GATE.armZ - 0.15, GATE.armZ + 0.15);
      if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return true;
    }
    return false;
  }
  W.gateHit = gateHit;
  W.hits = function (x, z, r, y = 0) {
    if (x - r < -LIMIT || x + r > LIMIT || z - r < -LIMIT || z + r > SEA_LIMIT) return true;   // the map border
    if (GATE.built && gateHit(x, z, r)) return true;
    for (const o of W.near(x, z, r + 1)) {
      if (o.kind === "box") {
        const cx = clamp(x, o.x0, o.x1), cz = clamp(z, o.z0, o.z1);
        if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return true;
      } else if ((x - o.x) ** 2 + (z - o.z) ** 2 < (r + o.r) ** 2) return true;
    }
    return false;
  };
  // Shortest clear distance along a ray (for keeping the camera out of walls). Only boxes taller than y count.
  W.rayClear = function (ox, oz, dx, dz, len, y) {
    let best = len;
    for (const o of W.near(ox + dx * len / 2, oz + dz * len / 2, len / 2 + 2)) {
      if (o.kind !== "box" || o.h < y) continue;
      let t0 = 0, t1 = best;
      for (const [p, d, a, b] of [[ox, dx, o.x0 - 0.25, o.x1 + 0.25], [oz, dz, o.z0 - 0.25, o.z1 + 0.25]]) {
        if (Math.abs(d) < 1e-6) { if (p < a || p > b) { t0 = 1; t1 = 0; } continue; }
        let ta = (a - p) / d, tb = (b - p) / d; if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
      }
      if (t0 <= t1 && t0 > 0) best = Math.min(best, t0);
    }
    return best;
  };

  // ---------- Ramps and platforms (walkable / drivable height) ----------
  // Ramp: rises from 0 to h along `dir` over length l; w is the width across.
  const ramps = W.ramps = [];
  W.addRamp = (x, z, w, l, h, dir) => { ramps.push({ x, z, w, l, h, dir, flat: false }); };
  W.addPlatform = (x, z, w, l, h) => { ramps.push({ x, z, w, l, h, dir: "+x", flat: true }); };
  function rampH(rp, x, z) {
    const along = rp.dir[1] === "x", sgn = rp.dir[0] === "+" ? 1 : -1;
    const a = (along ? x - rp.x : z - rp.z) * sgn, b = along ? z - rp.z : x - rp.x;
    const L = rp.flat ? rp.w : rp.l, Wd = rp.flat ? rp.l : rp.w;
    if (Math.abs(b) > Wd / 2 || Math.abs(a) > L / 2) return -Infinity;
    return rp.flat ? rp.h : rp.h * (a + L / 2) / L;
  }

  // ---------- Ground height and water ----------
  W.inPondWater = (x, z) => Math.hypot(x - POND.x, z - POND.z) < POND.r;
  W.ground = function (x, z) {
    let h = 0;
    const b = W.blockAt(x, z);
    if (b) h = PLAZA;
    if (z > BEACH) {
      h = z < SHORE ? MC.lerp(0, SEA_Y, (z - BEACH) / (SHORE - BEACH)) : Math.max(-4, SEA_Y - (z - SHORE) * 0.13);
    }
    const pd = Math.hypot(x - POND.x, z - POND.z);
    if (pd < POND.r) h = pd > POND.r - 1.2 ? -0.12 : MC.lerp(-2.2, -0.12, clamp((pd - 4) / (POND.r - 5.2), 0, 1));
    else if (pd < POND.r + POND.rim) h = POND.rimH;
    for (const rp of ramps) h = Math.max(h, rampH(rp, x, z));
    return h;
  };
  // Water surface height here, or null if dry.
  W.water = function (x, z) {
    if (z > SHORE - 0.5) return SEA_Y;
    if (W.inPondWater(x, z)) return POND.y;
    return null;
  };

  // ---------- Benches, sit spots and points of interest ----------
  W.benches = [];   // {x,z,yaw} yaw = direction the sitter faces
  W.spots = {};     // named places for directions and spawns

  // ---------- Building the scene ----------
  W.build = function (scene) {
    const B = new MC.Batch(), T = MC.T;
    // MC.ground (mc-tex.js) adds large-scale colour variation so tiles never repeat, and rain puddles on hard ground.
    const G = MC.ground || (m => m);
    const M = {
      grass: G(MC.texMat(T.grass, 0.95), { amt: 0.2, tint: 0xd9c47a, tintAmt: 0.4, scale: 45 }),
      road: G(MC.texMat(T.road, 0.9), { amt: 0.1, puddles: true, scale: 70 }), cross: G(MC.texMat(T.cross, 0.9), { amt: 0.1, puddles: true, scale: 70 }),
      asphalt: G(MC.texMat(T.asphalt, 0.9), { amt: 0.12, puddles: true, scale: 70 }),
      paving: G(MC.texMat(T.paving, 0.85), { amt: 0.1, puddles: true, scale: 40 }), concrete: G(MC.texMat(T.concrete, 0.9), { amt: 0.14, puddles: true, scale: 40 }),
      sand: G(MC.texMat(T.sand, 1), { amt: 0.1, tint: 0xfff2d8, tintAmt: 0.3, scale: 90 }), roof: G(MC.texMat(T.roof, 0.95), { amt: 0.12, scale: 30 }),
      curb: MC.T.concreteN ? MC.texMat(T.concrete, 0.8, 0, { color: 0xe4e0d8 }) : MC.mat(0xbdb8ae, 0.8), wall: MC.texMat(T.wall, 0.9),
    };
    const fac = {};
    W.nightMats = W.props ? [W.props.shopMat, W.props.adMat] : [];
    W.wetMats = [M.road, M.cross, M.asphalt, M.paving];   // these turn darker and shinier in the rain
    const facMat = k => fac[k] || (fac[k] = (() => {
      const shiny = k.startsWith("glass") || k === "terminal";
      // With detail maps (Medium and up): glass panes are mirror-smooth and reflect the sky, frames are metal,
      // walls are matte, and the normal map lifts sills, frames and bricks off the wall.
      const m = T[k + "N"] ? new THREE.MeshStandardMaterial({ map: T[k], normalMap: T[k + "N"], normalScale: new THREE.Vector2(1, 1), roughnessMap: T[k + "R"], metalnessMap: T[k + "R"], roughness: 1, metalness: 1, envMapIntensity: shiny ? 1.25 : 1 })
        : MC.texMat(T[k], shiny ? 0.18 : 0.75, shiny ? 0.55 : 0);
      if (T[k + "Lit"]) { m.emissiveMap = T[k + "Lit"]; m.emissive.set(0xffffff); m.emissiveIntensity = 0; W.nightMats.push(m); }
      return m;
    })());
    const mtx = MC.mtx;
    const beacons = W.beacons = [], signs = [];
    W.footprints = []; W.tallest = null; W.solids = [];

    // Ground: one big grass field (city + farmland beyond the wall).
    {
      B.add("ground-grass", M.grass, floorHole(-700, 700, -700, BEACH, 10), null);
    }
    // Roads.
    for (const z of ZR) for (let c = 0; c < XR.length - 1; c++) {
      const len = XR[c + 1] - XR[c] - ROAD, g = new THREE.PlaneGeometry(len, ROAD); g.rotateX(-Math.PI / 2);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i) * len / 12);
      B.add("road", M.road, g, mtx((XR[c] + XR[c + 1]) / 2, 0.02, z)); W.pave((XR[c] + XR[c + 1]) / 2, z, len, ROAD);
    }
    for (const x of XR) for (let r = 0; r < ZR.length - 1; r++) {
      const len = ZR[r + 1] - ZR[r] - ROAD, g = new THREE.PlaneGeometry(ROAD, len); g.rotateX(-Math.PI / 2);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * len / 12);
      B.add("road", M.road, g, mtx(x, 0.02, (ZR[r] + ZR[r + 1]) / 2)); W.pave(x, (ZR[r] + ZR[r + 1]) / 2, ROAD, len);
    }
    for (const x of XR) for (const z of ZR) { const g = new THREE.PlaneGeometry(ROAD, ROAD); g.rotateX(-Math.PI / 2); B.add("road-x", M.cross, g, mtx(x, 0.021, z)); W.pave(x, z, ROAD, ROAD); }
    // Drop-off forecourt in front of the terminal, reached only through the airport gate (x = W.GATE.x).
    { const g = MC.floorGeo(84, 11.2, 12); B.add("road-asphalt", M.asphalt, g, mtx(-90, 0.031, -161.6)); W.pave(-90, -161.6, 84, 11.2); }

    // Blocks: paved slab with curb, then whatever stands on it.
    for (const b of blocks) {
      const top = b.type === "park" ? M.grass : b.type === "stunt" ? M.concrete : M.paving;
      if (b.type === "park") B.add("slab-grass", top, floorHole(b.x0, b.x1, b.z0, b.z1, 6), mtx(0, PLAZA, 0));   // hole for the pond
      else B.add(b.type === "stunt" ? "slab-concrete" : "paving", top, MC.boxGeo(b.w, PLAZA, b.d, 4), mtx(b.cx, PLAZA / 2, b.cz));
      if (b.type === "park") {   // paved path ring around the park
        for (const [w, d, x, z] of [[b.w, 3, b.cx, b.z0 + 1.5], [b.w, 3, b.cx, b.z1 - 1.5], [3, b.d, b.x0 + 1.5, b.cz], [3, b.d, b.x1 - 1.5, b.cz]])
          B.add("paving", M.paving, MC.floorGeo(w, d, 4), mtx(x, PLAZA + 0.01, z));
      }
      // Curb strip.
      for (const [w, d, x, z] of [[b.w, 0.3, b.cx, b.z0], [b.w, 0.3, b.cx, b.z1], [0.3, b.d, b.x0, b.cz], [0.3, b.d, b.x1, b.cz]])
        B.add("curb", M.curb, new THREE.BoxGeometry(w, PLAZA + 0.04, d), mtx(x, (PLAZA + 0.04) / 2, z));
      buildBlock(b);
    }

    // Flat ground rectangle with a round hole where the pond is (if the pond is inside it).
    function floorHole(x0, x1, z0, z1, tile) {
      const sh = new THREE.Shape();
      sh.moveTo(x0, -z0); sh.lineTo(x0, -z1); sh.lineTo(x1, -z1); sh.lineTo(x1, -z0); sh.closePath();
      if (POND.x > x0 && POND.x < x1 && POND.z > z0 && POND.z < z1) { const h = new THREE.Path(); h.absarc(POND.x, -POND.z, POND.r, 0, Math.PI * 2, true); sh.holes.push(h); }
      const g = new THREE.ShapeGeometry(sh, 48); g.rotateX(-Math.PI / 2);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile);
      return g;
    }
    // ----- Generic building: walls, roof, rooftop clutter, collider. -----
    function building(x, z, w, d, h, kind, opts = {}) {
      const y0 = opts.y0 ?? PLAZA, mat = facMat(kind), tile = opts.tile || 8;
      if (y0 <= PLAZA + 0.01 && !opts.noCollide) W.footprints.push({ x, z, w, d, y0 });
      W.solids.push({ x, z, w: w + 0.8, d: d + 0.8, y0, h: h + 1, tag: opts.tag || kind });   // with parapet/cornice margin (used by the plane checks)
      for (const [ww, px, pz, ry] of [[w, x, z + d / 2, 0], [w, x, z - d / 2, Math.PI], [d, x + w / 2, z, Math.PI / 2], [d, x - w / 2, z, -Math.PI / 2]])
        B.add("fac-" + kind, mat, MC.wallGeo(ww, h, tile, tile), mtx(px, y0 + h / 2, pz, ry));
      B.add("roof", M.roof, MC.floorGeo(w, d, 6), mtx(x, y0 + h, z));
      // Parapet around the roof.
      const ph = 0.9, pm = T.concreteN ? MC.texMat(T.concrete, 0.8, 0, { color: 0xe6e1d8 }) : MC.mat(0xcfcac0, 0.8);
      for (const [ww, dd, px, pz] of [[w + 0.4, 0.3, x, z + d / 2], [w + 0.4, 0.3, x, z - d / 2], [0.3, d, x + w / 2, z], [0.3, d, x - w / 2, z]])
        B.add("parapet", pm, new THREE.BoxGeometry(ww, ph, dd), mtx(px, y0 + h + ph / 2, pz));
      // Ground-floor band (darker base) for a finished look.
      const base = MC.mat(opts.base || 0x3d4247, 0.6, 0.2);
      for (const [ww, px, pz, ry] of [[w + 0.1, x, z + d / 2 + 0.05, 0], [w + 0.1, x, z - d / 2 - 0.05, Math.PI], [d + 0.1, x + w / 2 + 0.05, z, Math.PI / 2], [d + 0.1, x - w / 2 - 0.05, z, -Math.PI / 2]])
        B.add("base", base, new THREE.PlaneGeometry(ww, 0.6), mtx(px, y0 + 0.3, pz, ry));
      if (W.props) W.props.buildingExtras(B, x, z, w, d, h, kind, y0, opts);
      if (!opts.noClutter && h > 8) {
        const n = Math.max(1, Math.round(w * d / 300));
        for (let i = 0; i < n; i++) {
          const ux = rr(-w / 2 + 2, w / 2 - 2), uz = rr(-d / 2 + 2, d / 2 - 2);
          B.add("ac", MC.mat(0xa7abaf, 0.5, 0.4), new THREE.BoxGeometry(rr(1.5, 3), rr(1, 2), rr(1.5, 3)), mtx(x + ux, y0 + h + 0.8, z + uz));
        }
      }
      if (!opts.noCollide) W.addBox(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y0 + h + 1, opts.tag || kind);
    }
    W.building = building;

    // Skyscraper: stacked setbacks, crown and antenna with a blinking light.
    function tower(x, z, w, d, h, kind) {
      const tiers = h > 90 ? 3 : h > 55 ? 2 : 1;
      let y = PLAZA, ww = w, dd = d;
      for (let t = 0; t < tiers; t++) {
        const th = t === tiers - 1 ? h - (y - PLAZA) : h * (t === 0 ? 0.55 : 0.28);
        building(x, z, ww, dd, th, kind, { y0: y, noCollide: t > 0, noClutter: t < tiers - 1 });
        y += th; ww *= 0.78; dd *= 0.78;
      }
      if (!W.tallest || h > W.tallest.h) W.tallest = { x, z, y, w: ww / 0.78, d: dd / 0.78, h };
      (W.towers = W.towers || []).push({ x, z, y, w: ww / 0.78, d: dd / 0.78, h });
      if (h > 70) {
        B.add("antenna", MC.mat(0x9aa0a6, 0.4, 0.8), new THREE.CylinderGeometry(0.25, 0.5, h * 0.18, 6), mtx(x, y + h * 0.09, z));
        W.solids.push({ x, z, w: 1.2, d: 1.2, y0: y, h: h * 0.18 + 1, tag: "antenna" });
        beacons.push(new THREE.Vector3(x, y + h * 0.18 + 0.5, z));
      }
    }

    // ----- Blocks -----
    function trees(list) { W._trees = (W._trees || []).concat(list); }
    function benchAt(x, z, yaw) { W.benches.push({ x, z, yaw }); }
    function streetTreesAround(b, step = 14) {
      const out = [];
      for (let x = b.x0 + 4; x <= b.x1 - 4; x += step) { out.push([x, b.z0 + 1.6]); out.push([x, b.z1 - 1.6]); }
      for (let z = b.z0 + 4 + step; z <= b.z1 - 4 - step; z += step) { out.push([b.x0 + 1.6, z]); out.push([b.x1 - 1.6, z]); }
      return out;
    }
    function buildBlock(b) {
      const { cx, cz } = b, half = b.w / 2 - 5;     // 5 m of sidewalk all round
      switch (b.type) {
        case "towers": {
          const kinds = ["glass", "glassGreen", "glass", "office"];
          const n = MC.rand() < 0.5 ? 2 : 4;
          if (n === 2) {
            tower(cx - 11, cz, 18, 36, rr(90, 160), pick(kinds));
            tower(cx + 12, cz, 16, 30, rr(60, 120), pick(kinds));
          } else for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tower(cx + sx * 11, cz + sz * 11, 17, 17, rr(50, 150), pick(kinds));
          trees(streetTreesAround(b, 16).filter(() => MC.rand() < 0.7));
          break;
        }
        case "office": building(cx, cz, half * 2 - 6, half * 2 - 10, rr(28, 48), pick(["office", "glass", "glassGreen"])); trees(streetTreesAround(b)); break;
        case "hotel": tower(cx, cz - 4, 30, 22, 72, "glassGreen"); building(cx, cz + 16, 40, 10, 8, "office", { tag: "hotel-lobby" }); sign(cx, cz + 21.2, "GRAND HOTEL", 14, 3, 9.5, 0, "#2b2d42", "#ffd43b"); break;
        case "apartments":
          building(cx - 12, cz - 10, 20, 24, rr(18, 34), "apartment");
          building(cx + 12, cz + 8, 20, 26, rr(14, 30), MC.rand() < 0.5 ? "apartment" : "brick");
          trees(streetTreesAround(b)); break;
        case "shops":
          [-15, 0, 15].forEach((dx, i) => { building(cx + dx, cz - 6, 13, 30, rr(8, 14), i % 2 ? "brick" : "apartment"); awning(cx + dx, cz - 6 + 15.2, 12); });
          sign(cx, cz - 6 + 15.25, "SHOPS · CAFE · BAKERY", 30, 2, 5.2, 0, "#c92a2a", "#fff");
          benchAt(cx - 8, cz + 18, Math.PI); benchAt(cx + 8, cz + 18, Math.PI);
          trees(streetTreesAround(b)); break;
        case "mall": building(cx, cz - 2, 46, 38, 16, "glass", { tile: 6 }); sign(cx, cz + 17.25, "CITY MALL", 18, 3.5, 12, 0, "#5f3dc4", "#fff"); trees(streetTreesAround(b)); break;
        case "gym": building(cx, cz, 36, 30, 12, "brick"); sign(cx, cz + 15.25, "FIGHT GYM", 16, 3, 9, 0, "#111", "#ff6b6b"); trees(streetTreesAround(b)); break;
        case "police": buildPolice(b); break;
        case "services": buildServices(b); break;
        case "showroom": buildShowroom(b); break;
        case "warehouse": buildWarehouse(b); break;
        case "park": buildPark(b); break;
        case "stunt": buildStunt(b); break;
        case "beachfront": {
          building(cx - 14, cz - 2, 10, 10, 4.5, MC.rand() < 0.5 ? "brick" : "apartment", { tag: "kiosk" });
          awning(cx - 14, cz + 3.2, 9);
          benchAt(cx + 4, b.z1 - 2.5, 0); benchAt(cx + 14, b.z1 - 2.5, 0);
          W._palms = (W._palms || []).concat([[cx + 9, cz - 4], [cx - 2, cz + 4], [cx + 22, cz + 2]]);
          break;
        }
      }
    }
    function awning(x, z, w) {
      const g = new THREE.BoxGeometry(w, 0.12, 2.2); B.add("awning", MC.mat(0xc92a2a, 0.8), g, mtx(x, PLAZA + 3.2, z + 1.0, 0, 1, 1, 1, 0.18));
    }
    // Sign board on a wall. facing = outward angle; signs are real meshes (own texture each).
    function sign(x, z, text, w, h, y, facing, bg, fg) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: MC.signTex(text, bg, fg, 1024, Math.round(1024 * h / w), `bold ${Math.round(1024 * h / w * 0.62)}px Arial`), roughness: 0.5, emissive: 0x222222 }));
      m.position.set(x, y, z); m.rotation.y = facing; scene.add(m); signs.push(m); return m;
    }
    W.sign = sign;

    // Petrol station (drive into a bay and stop to fill up) and a paint shop (drive in and stop to repaint).
    function buildServices(b) {
      const { cx, cz } = b, Y = PLAZA;
      const white = MC.mat(0xf1f3f5, 0.5, 0.1), red = MC.mat(0xc92a2a, 0.5, 0.1), steel = MC.mat(0x868e96, 0.35, 0.8), darkM = MC.mat(0x212529, 0.6);
      // Forecourt slab (concrete) so it reads as a station.
      B.add("concrete-pad", MC.texMat(T.concrete, 0.85), MC.floorGeo(28, 20, 4), mtx(cx + 6, Y + 0.02, cz + 8));
      // Canopy on four pillars with a red fascia.
      const px = cx + 6, pz = cz + 8;
      B.add("canopy", white, new THREE.BoxGeometry(24, 0.5, 14), mtx(px, Y + 5.4, pz));
      B.add("canopy-red", red, new THREE.BoxGeometry(24.2, 0.9, 14.2), mtx(px, Y + 5.0, pz));
      for (const [dx, dz] of [[-9, -5], [9, -5], [-9, 5], [9, 5]]) { B.add("pillar", white, new THREE.CylinderGeometry(0.3, 0.3, 5, 12), mtx(px + dx, Y + 2.5, pz + dz)); W.addCircle(px + dx, pz + dz, 0.35, 5, "canopy"); }
      // Two pump islands with two pumps each. Bays are the lanes on either side.
      W.fuelBays = [];
      for (const dz of [-2.6, 2.6]) {
        B.add("island", MC.mat(0xadb5bd, 0.8), new THREE.BoxGeometry(9, 0.25, 1.3), mtx(px, Y + 0.12, pz + dz));
        W.addBox(px - 4.5, px + 4.5, pz + dz - 0.65, pz + dz + 0.65, 2, "pump");
        for (const dx of [-2.5, 2.5]) {
          B.add("pump", white, new THREE.BoxGeometry(0.9, 1.7, 0.6), mtx(px + dx, Y + 1.1, pz + dz));
          B.add("pump-red", red, new THREE.BoxGeometry(0.92, 0.35, 0.62), mtx(px + dx, Y + 1.8, pz + dz));
          B.add("pump-screen", darkM, new THREE.BoxGeometry(0.5, 0.3, 0.64), mtx(px + dx, Y + 1.35, pz + dz));
          B.add("hose", darkM, new THREE.TorusGeometry(0.3, 0.03, 4, 10, Math.PI), mtx(px + dx + 0.46, Y + 1.1, pz + dz, Math.PI / 2));
        }
      }
      for (const dz of [-5.2, 0, 5.2]) W.fuelBays.push({ x0: px - 6, x1: px + 6, z0: pz + dz - 1.5, z1: pz + dz + 1.5, x: px, z: pz + dz });
      sign(px, pz + 7.12, "⛽ SUNNY FUEL", 12, 0.9, Y + 5.0, 0, "#c92a2a", "#fff");
      building(px, cz - 14, 18, 10, 4.5, "brick", { tag: "fuel-shop" });
      sign(px, cz - 8.95, "SHOP · SNACKS", 10, 1.3, Y + 3.6, 0, "#212529", "#ffd43b");
      // Paint shop: open-fronted garage (back and side walls, roof). Drive in from the south.
      const gx = cx - 15, g0 = cz - 6, g1 = cz + 10, gw = 13;
      const wallM = MC.texMat(T.hangar, 0.7, 0.2);
      B.add("paint-wall", wallM, new THREE.BoxGeometry(gw, 5, 0.4), mtx(gx, Y + 2.5, g0));
      W.addBox(gx - gw / 2, gx + gw / 2, g0 - 0.3, g0 + 0.3, 5, "paint-wall");
      for (const sd of [-1, 1]) { B.add("paint-wall", wallM, new THREE.BoxGeometry(0.4, 5, g1 - g0), mtx(gx + sd * gw / 2, Y + 2.5, (g0 + g1) / 2)); W.addBox(gx + sd * gw / 2 - 0.3, gx + sd * gw / 2 + 0.3, g0, g1, 5, "paint-wall"); }
      B.add("paint-roof", MC.mat(0x495057, 0.6, 0.3), new THREE.BoxGeometry(gw + 0.8, 0.4, g1 - g0 + 0.6), mtx(gx, Y + 5.2, (g0 + g1) / 2));
      B.add("paint-floor", MC.mat(0x3a3f44, 0.4, 0.2), MC.floorGeo(gw - 0.6, g1 - g0 - 0.6, 2), mtx(gx, Y + 0.03, (g0 + g1) / 2));
      // Spray guns hanging on the back wall, colour stripes.
      ["#e03131", "#1971c2", "#2f9e44", "#f59f00", "#ae3ec9"].forEach((c, i) => B.add("paint-stripe" + i, MC.mat(new THREE.Color(c).getHex(), 0.4), new THREE.BoxGeometry(1.6, 0.25, 0.05), mtx(gx - 4 + i * 2, Y + 3.4, g0 + 0.25)));
      sign(gx, g1 + 0.25, "🎨 PAINT SHOP", 10, 1.2, Y + 4.4, 0, "#5f3dc4", "#fff");
      W.paintZone = { x0: gx - gw / 2 + 1.4, x1: gx + gw / 2 - 1.4, z0: g0 + 1.2, z1: g1 - 1.5, x: gx, z: (g0 + g1) / 2 };
      W.spots.petrol = { x: px, z: pz + 9, label: "Petrol Station" };
      W.spots.paint = { x: gx, z: g1 + 3, label: "Paint Shop" };
      trees(streetTreesAround(b).filter(([x, z]) => z < cz - 4 || x > cx + 22));
    }
    function buildPolice(b) {
      const { cx, cz } = b;
      building(cx, cz - 6, 40, 26, 14, "police", { base: 0x1c3f94, tag: "police" });
      // Entrance canopy and steps.
      B.add("police-canopy", MC.mat(0x1c3f94, 0.5, 0.2), new THREE.BoxGeometry(14, 0.4, 4), mtx(cx, PLAZA + 4.2, cz + 9));
      [-6.5, 6.5].forEach(dx => { B.add("pillar", MC.mat(0xe9ecef, 0.6), new THREE.CylinderGeometry(0.3, 0.3, 4, 12), mtx(cx + dx, PLAZA + 2, cz + 10.5)); W.addCircle(cx + dx, cz + 10.5, 0.35, 5); });
      sign(cx, cz + 7.25, "POLICE", 16, 3.2, 11, 0, "#1c3f94", "#fff");
      // Flag pole.
      B.add("pole", MC.mat(0xdee2e6, 0.3, 0.8), new THREE.CylinderGeometry(0.08, 0.1, 12, 8), mtx(cx + 16, PLAZA + 6, cz + 16)); W.addCircle(cx + 16, cz + 16, 0.2, 13);
      W.spots.police = { x: cx, z: cz + 14, label: "Police Station" };
      W.policeLot = [[cx - 14, cz + 18, 0], [cx - 8, cz + 18, 0]];
      trees(streetTreesAround(b).filter(([x, z]) => z < cz + 20 || Math.abs(x - cx) > 12));
    }
    function buildShowroom(b) {
      const { cx, cz } = b, w = 44, d = 32, h = 9, sx = cx, sz = cz - 3;
      const x0 = sx - w / 2, x1 = sx + w / 2, z0 = sz - d / 2, z1 = sz + d / 2;
      // Shiny floor.
      B.add("show-floor", T.tilesN ? MC.texMat(T.tiles, 0.12, 0) : MC.mat(0xe9ecef, 0.15, 0.1), MC.floorGeo(w, d, 4), mtx(sx, PLAZA + 0.02, sz));
      if (T.tilesN) {
        // Ceiling light panels (always on, they glow on Ultra).
        const panel = MC.mat(0xffffff, 0.4, 0, { emissive: 0xfff6e8, emissiveIntensity: 1.3 });
        for (let ix = -1.5; ix <= 1.5; ix++) for (let iz = -1; iz <= 1; iz++) B.add("show-light", panel, new THREE.BoxGeometry(6, 0.06, 1.2), mtx(sx + ix * 10, PLAZA + h - 0.03, sz + iz * 9));
      }
      // Glass walls (see-through) with a door gap in the front (north) wall facing the road.
      const glass = new THREE.MeshStandardMaterial({ color: 0xbfd7ea, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.28, depthWrite: false });
      const frame = MC.mat(0x343a40, 0.4, 0.7);
      const door = 12;
      const walls = [
        [x0, (sx - door / 2), z0, z0], [(sx + door / 2), x1, z0, z0],   // front, split by the door
        [x0, x1, z1, z1], [x0, x0, z0, z1], [x1, x1, z0, z1],
      ];
      for (const [ax, bx, az, bz] of walls) {
        const len = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2, ry = Math.abs(bz - az) > 0.1 ? Math.PI / 2 : 0;
        B.add("show-glass", glass, new THREE.PlaneGeometry(len, h), mtx(mx, PLAZA + h / 2, mz, ry));
        for (let t = 0; t <= len; t += 4) { const px = ry ? ax : ax + t, pz = ry ? az + t : az; B.add("show-frame", frame, new THREE.BoxGeometry(0.2, h, 0.2), mtx(px, PLAZA + h / 2, pz)); }
        W.addBox(Math.min(ax, bx) - 0.2, Math.max(ax, bx) + 0.2, Math.min(az, bz) - 0.2, Math.max(az, bz) + 0.2, h, "showroom-glass");
      }
      B.add("show-roof", MC.mat(0x343a40, 0.5, 0.5), new THREE.BoxGeometry(w + 1, 0.6, d + 1), mtx(sx, PLAZA + h + 0.3, sz));
      sign(sx, z0 - 0.6, "AUTO · BIKE · CYCLE SHOWROOM", 30, 2.6, h + 1.9, Math.PI, "#212529", "#ffd43b");
      // Display platforms (low, walkable).
      W.showSlots = [];
      const kinds = ["sports", "sedan", "suv", "motorbike", "motorbike", "cycle", "cycle"];
      kinds.forEach((k, i) => {
        const row = i < 3 ? 0 : 1, col = row === 0 ? i : i - 3;
        const x = row === 0 ? sx - 13 + col * 13 : sx - 15 + col * 10, z = row === 0 ? sz + 7 : sz - 5;
        B.add("show-plat", MC.mat(0xadb5bd, 0.3, 0.6), new THREE.CylinderGeometry(row === 0 ? 3.4 : 1.8, row === 0 ? 3.4 : 1.8, 0.12, 32), mtx(x, PLAZA + 0.08, z));
        W.showSlots.push({ kind: k, x, z, yaw: -Math.PI / 4 + (i % 2) * 0.5 });
      });
      W.spots.showroom = { x: sx, z: z0 - 3, label: "Vehicle Showroom" };
      trees(streetTreesAround(b).filter(([x, z]) => z > z0 + 1 || Math.abs(x - sx) > door));
    }
    function buildWarehouse(b) {
      const { cx, cz } = b;
      building(cx + 8, cz - 10, 36, 26, 10, "warehouse", { tag: "warehouse" });
      // Shipping containers in the yard.
      const cols = [0x1864ab, 0xc92a2a, 0x2b8a3e, 0xe67700];
      [[cx - 18, cz + 10, 0], [cx - 18, cz + 3, 0], [cx + 2, cz + 16, Math.PI / 2], [cx + 18, cz + 14, 0]].forEach(([x, z, ry], i) => {
        const w = ry ? 2.6 : 12, d = ry ? 12 : 2.6;
        B.add("container", T.hangarN ? MC.texMat(T.hangar, 0.7, 0.3, { color: cols[i % 4] }) : MC.mat(cols[i % 4], 0.7, 0.3), MC.boxGeo(12, 2.6, 2.6, 2.6), mtx(x, PLAZA + 1.3, z, ry));
        W.addBox(x - w / 2, x + w / 2, z - d / 2, z + d / 2, PLAZA + 2.6, "container");
      });
      // Chain-link fence on the road sides with gaps.
      W.spots.warehouse = { x: cx - 6, z: cz + 8, label: "Old Warehouse (gang turf)" };
    }
    function buildPark(b) {
      const { cx, cz } = b;
      // Pond: dark basin, stone rim, water.
      const seg = 64;
      {
        const g = new THREE.CircleGeometry(POND.r, seg, 0, Math.PI * 2); g.rotateX(-Math.PI / 2);
        const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Math.min(-0.14, W.ground(POND.x + p.getX(i) * 0.999, POND.z + p.getZ(i) * 0.999)) - 0.02);   // the edge vertices sit on the rim line: keep them under the water
        g.computeVertexNormals();
        B.add("pond-bed", MC.mat(0x4a4632, 1), g, mtx(POND.x, 0, POND.z));
        // Rings of the basin so its slope shows.
        const ring = new THREE.RingGeometry(1, POND.r, seg, 6); ring.rotateX(-Math.PI / 2);
        const rp = ring.attributes.position; for (let i = 0; i < rp.count; i++) rp.setY(i, Math.min(-0.13, W.ground(POND.x + rp.getX(i) * 0.999, POND.z + rp.getZ(i) * 0.999)) - 0.01);
        ring.computeVertexNormals(); B.add("pond-bed", MC.mat(0x4a4632, 1), ring, mtx(POND.x, 0, POND.z));
      }
      {
        const rim = new THREE.RingGeometry(POND.r - 0.05, POND.r + POND.rim, seg, 1); rim.rotateX(-Math.PI / 2);
        B.add("pond-rim", MC.texMat(T.concrete, 0.8), rim, mtx(POND.x, POND.rimH, POND.z));
        const side = new THREE.CylinderGeometry(POND.r + POND.rim, POND.r + POND.rim, POND.rimH, seg, 1, true);
        B.add("pond-rim", MC.texMat(T.concrete, 0.8), side, mtx(POND.x, POND.rimH / 2, POND.z));
        const inner = new THREE.CylinderGeometry(POND.r, POND.r, POND.rimH + 0.6, seg, 1, true);
        inner.scale(-1, 1, 1);
        B.add("pond-rim", MC.texMat(T.concrete, 0.8), inner, mtx(POND.x, (POND.rimH - 0.6) / 2, POND.z));
      }
      // Low iron fence around the pond with two openings (east and west) so you can walk in for a swim.
      const fenceM = MC.mat(0x2b2f33, 0.5, 0.6);
      const gapHalf = 0.16;   // radians each side of 0 and PI
      const inGap = a => { const n = MC.wrapAngle(a); return Math.abs(n) < gapHalf || Math.abs(Math.abs(n) - Math.PI) < gapHalf; };
      const FR = POND.fence;
      W.pondGaps = [0, Math.PI].map(a => ({ x: POND.x + Math.cos(a) * FR, z: POND.z + Math.sin(a) * FR }));
      for (let a = 0; a < Math.PI * 2; a += 0.035) {
        if (inGap(a) || inGap(a + 0.035)) continue;
        const x = POND.x + Math.cos(a) * FR, z = POND.z + Math.sin(a) * FR;
        W.addCircle(x, z, 0.28, 1.6, "pond-fence");
        if (Math.round(a / 0.035) % 4 === 0) B.add("fence", fenceM, new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6), mtx(x, PLAZA + 0.55, z));
      }
      // Fence rails (arcs).
      for (const yy of [0.5, 1.05]) {
        const arc = (a0, a1) => { const t = new THREE.TorusGeometry(FR, 0.035, 4, 80, a1 - a0); t.rotateX(Math.PI / 2); t.rotateY(-a0); return t; };
        B.add("fence", fenceM, arc(gapHalf, Math.PI - gapHalf), mtx(POND.x, PLAZA + yy, POND.z));
        B.add("fence", fenceM, arc(Math.PI + gapHalf, Math.PI * 2 - gapHalf), mtx(POND.x, PLAZA + yy, POND.z));
      }
      // Benches around the pond facing it, plus some along the paths.
      for (let i = 0; i < 8; i++) {
        const a = (i + 0.5) / 8 * Math.PI * 2; if (inGap(a)) continue;
        const r = FR + 3.2, x = POND.x + Math.cos(a) * r, z = POND.z + Math.sin(a) * r;
        benchAt(x, z, Math.atan2(POND.x - x, POND.z - z));
      }
      [[b.x0 + 4.5, cz - 12, Math.PI / 2], [b.x0 + 4.5, cz + 12, Math.PI / 2], [b.x1 - 4.5, cz - 12, -Math.PI / 2], [b.x1 - 4.5, cz + 12, -Math.PI / 2]].forEach(([x, z, y]) => benchAt(x, z, y));
      // Trees around the edge of the park, flower beds.
      const t = [];
      for (let i = 0; i < 26; i++) {
        const a = MC.rand() * Math.PI * 2, r = rr(20, 26), x = POND.x + Math.cos(a) * r, z = POND.z + Math.sin(a) * r;
        if (x > b.x0 + 5 && x < b.x1 - 5 && z > b.z0 + 5 && z < b.z1 - 5) t.push([x, z]);
      }
      trees(t);
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + 0.5, x = POND.x + Math.cos(a) * 19, z = POND.z + Math.sin(a) * 19;
        B.add("flowerbed", MC.mat(0x5c3d2e, 1), new THREE.CylinderGeometry(1.6, 1.7, 0.3, 16), mtx(x, PLAZA + 0.15, z));
        const fc = [0xff6b6b, 0xffd43b, 0xf783ac, 0xffffff, 0xb197fc][i % 5];
        for (let k = 0; k < 14; k++) { const aa = k / 14 * 6.28, rrr = 0.4 + (k % 3) * 0.35; B.add("flower-" + i % 5, MC.mat(fc, 0.6), new THREE.SphereGeometry(0.14, 6, 4), mtx(x + Math.cos(aa) * rrr, PLAZA + 0.42, z + Math.sin(aa) * rrr)); }
        W.addCircle(x, z, 1.7, 0.45, "flowerbed");
      }
      W.spots.park = { x: POND.x, z: POND.z - FR - 4, label: "Park and Duck Pond" };
    }
    function buildStunt(b) {
      const { cx, cz } = b, y = PLAZA;
      // Kickers, a table-top jump and a big launch ramp. Ramps start on the slab surface.
      const add = (x, z, w, l, h, dir, col = 0xf08c00) => { W.addRamp(x, z, w, l, h + y, dir); rampMesh(x, z, w, l, h, dir, col); };
      add(cx - 18, cz - 18, 6, 8, 1.6, "+x");
      add(cx - 18, cz - 4, 6, 10, 2.6, "+x", 0xe03131);
      // Table-top: up, flat, down.
      add(cx + 2, cz + 14, 7, 8, 2.2, "+x");
      W.addPlatform(cx + 10, cz + 14, 8, 7, 2.2 + y); platformMesh(cx + 10, cz + 14, 8, 7, 2.2);
      add(cx + 18, cz + 14, 7, 8, 2.2, "-x");
      add(cx + 14, cz - 16, 6, 12, 3.4, "-z", 0x7048e8);
      W.spots.stunt = { x: cx, z: cz, label: "Stunt Park" };
    }
    function rampMesh(x, z, w, l, h, dir, col) {
      // Wedge: triangle profile extruded across the width.
      const s = new THREE.Shape(); s.moveTo(-l / 2, 0); s.lineTo(l / 2, h); s.lineTo(l / 2, 0); s.lineTo(-l / 2, 0);
      const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2);
      const ry = { "+x": 0, "-x": Math.PI, "+z": -Math.PI / 2, "-z": Math.PI / 2 }[dir];
      B.add("ramp-" + col, MC.T.concreteN ? MC.texMat(MC.T.concrete, 0.6, 0, { color: col }) : MC.mat(col, 0.55, 0.2), g, mtx(x, PLAZA, z, ry));
      // Stripes on the top edge.
      B.add("ramp-edge", MC.mat(0xf8f9fa, 0.5), new THREE.BoxGeometry(0.3, 0.06, w), mtx(x + Math.cos(-ry) * l / 2 * 0.98, PLAZA + h + 0.02, z + Math.sin(-ry) * l / 2 * 0.98, ry));
      // The tall back and side faces block by height (the step rule in the movement code), not by a collider,
      // so a vehicle can still drive off the top edge.
    }
    function platformMesh(x, z, w, l, h) { B.add("ramp-0xadb5bd", MC.mat(0xadb5bd, 0.6, 0.2), MC.boxGeo(w, h, l, 2), mtx(x, PLAZA + h / 2, z)); }
    W.rampMesh = rampMesh;

    // ----- Airport -----
    {
      const tarmac = MC.texMat(MC.T.asphalt, 0.9);
      tarmac.map = MC.T.asphalt; W.wetMats.push(tarmac);
      // Runway and taxiway sit far enough from the terminal and hangars that a 32 m wingspan always clears them.
      const RW = W.RW = -230, TW = W.TW = -207;
      B.add("road-asphalt", M.asphalt, MC.floorGeo(470, 30, 12), mtx(0, 0.03, RW));        // runway
      B.add("road-asphalt", M.asphalt, MC.floorGeo(380, 14, 12), mtx(0, 0.03, TW));        // taxiway
      B.add("road-asphalt", M.asphalt, MC.floorGeo(80, 42, 12), mtx(-200, 0.032, -177));   // remote stands for the parked planes
      B.add("road-asphalt", M.asphalt, MC.floorGeo(200, 24, 12), mtx(-60, 0.03, -175));      // apron
      W.pave(0, RW, 470, 30); W.pave(0, TW, 380, 14); W.pave(-200, -177, 80, 42); W.pave(-60, -175, 200, 24);
      for (let x = -225; x < 230; x += 18) B.add("runway-mark", MC.mat(0xf1f3f5, 0.7), MC.floorGeo(9, 0.8, 9), mtx(x, 0.045, RW));
      for (let i = -5; i <= 5; i++) { B.add("runway-mark", MC.mat(0xf1f3f5, 0.7), MC.floorGeo(10, 1.3, 9), mtx(-225, 0.045, RW + i * 2.4)); B.add("runway-mark", MC.mat(0xf1f3f5, 0.7), MC.floorGeo(10, 1.3, 9), mtx(225, 0.045, RW + i * 2.4)); }
      [RW - 14.5, RW + 14.5].forEach(z => B.add("runway-mark", MC.mat(0xf1f3f5, 0.7), MC.floorGeo(470, 0.5, 9), mtx(0, 0.045, z)));
      for (let x = -170; x <= 170; x += 12) B.add("taxi-mark", MC.mat(0xf2c200, 0.7), MC.floorGeo(6, 0.4, 6), mtx(x, 0.045, TW));
      // Terminal with a long glass front, roof overhang and sign. It stands 8 m back from the airport wall so
      // there is a drop-off forecourt between the gate and its front doors.
      const TZ = W.TERMINAL_Z = -176;
      building(-90, TZ, 80, 18, 14, "terminal", { y0: 0, tile: 6, base: 0xdee2e6, tag: "terminal" });
      W.solids.push({ x: -90, z: TZ, w: 87, d: 25, y0: 0, h: 16, tag: "terminal-roof" });
      B.add("term-roof", MC.mat(0xe9ecef, 0.4, 0.3), new THREE.BoxGeometry(86, 0.8, 24), mtx(-90, 14.6, TZ));
      sign(-90, TZ + 9.2, "SUNNY TOWN AIRPORT", 34, 3.4, 10, 0, "#0b7285", "#fff");
      // Glass entrance doors and a kerb along the forecourt.
      for (const dx of [-24, 0, 24]) B.add("term-door", MC.mat(0x2b3a46, 0.15, 0.6), new THREE.BoxGeometry(6, 3.2, 0.2), mtx(-90 + dx, 1.6, TZ + 9.08));
      B.add("curb", M.curb, new THREE.BoxGeometry(80, 0.18, 2.2), mtx(-90, 0.09, TZ + 10.1));
      // Control tower.
      if (T.terminalN) {
        // Detailed: concrete shaft and a glazed cab with mullions (the terminal's curtain-wall texture wrapped round).
        const shaft = new THREE.CylinderGeometry(2.4, 3, 30, 24); { const uv = shaft.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 7.5); }
        B.add("tower-shaft", MC.texMat(T.concrete, 0.8, 0, { color: 0xf1efe9 }), shaft, mtx(-30, 15, -170));
        const cab = new THREE.CylinderGeometry(5, 4, 4, 32); { const uv = cab.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 0.5 + 0.25); }
        B.add("tower-cab", facMat("terminal"), cab, mtx(-30, 32, -170));
      } else {
        B.add("tower-shaft", MC.mat(0xdee2e6, 0.5), new THREE.CylinderGeometry(2.4, 3, 30, 16), mtx(-30, 15, -170));
        B.add("tower-cab", new THREE.MeshStandardMaterial({ color: 0x5c7f99, roughness: 0.1, metalness: 0.6 }), new THREE.CylinderGeometry(5, 4, 4, 16), mtx(-30, 32, -170));
      }
      B.add("tower-top", MC.mat(0x495057, 0.5), new THREE.CylinderGeometry(5.4, 5.4, 0.7, 16), mtx(-30, 34.3, -170));
      W.addCircle(-30, -170, 3.2, 50, "tower");
      W.solids.push({ x: -30, z: -170, w: 10.8, d: 10.8, y0: 0, h: 35, tag: "control-tower" });
      beacons.push(new THREE.Vector3(-30, 36, -170));
      // Hangars: curved roofs.
      [60, 110, 160].forEach(x => {
        building(x, -170, 40, 26, 9, "hangar", { y0: 0, noClutter: true, tag: "hangar" });
        W.solids.push({ x, z: -170, w: 41, d: 27, y0: 0, h: 15.6, tag: "hangar-roof" });
        const arch = new THREE.CylinderGeometry(20, 20, 26, 24, 1, false, -Math.PI / 2, Math.PI); arch.rotateX(Math.PI / 2); arch.rotateZ(Math.PI / 2); arch.scale(1, 0.32, 1);
        B.add("hangar-roof", MC.mat(0xadb5bd, 0.4, 0.6), arch, mtx(x, 9, -170));
      });
      W.spots.airport = { x: -90, z: -160, label: "Airport" };
      W.planeStands = [[-210, -172.5, 0], [-163, -172.5, 0]];   // nose-in, facing the airport road
    }

    // ----- Beach -----
    {
      const g = new THREE.PlaneGeometry(1400, 80, 240, 40); g.rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) + BEACH + 40; p.setY(i, W.ground(x, Math.max(z, BEACH))); }
      g.computeVertexNormals();
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 130, uv.getY(i) * 8);
      B.add("ground-sand", M.sand, g, mtx(0, 0.0, BEACH + 40));
      // Promenade wall between road and sand is just the curb; sea floor beyond the sand.
      const f = MC.floorGeo(2000, 2400, 20); B.add("seabed", MC.mat(0xa08c64, 1), f, mtx(0, -4.02, SHORE + 1250));
    }

    // ----- Map border -----
    buildBorder();
    function buildBorder() {
      const wh = 5, wallM = M.wall, cap = MC.mat(0xdedad2, 0.7), pillarM = MC.mat(0xcfcac0, 0.7);
      // Land walls: west, east (to the beach) and north.
      const segs = [
        [-LIMIT, -LIMIT, -LIMIT, BEACH + 2, Math.PI / 2],   // west (faces +x, toward the city)
        [LIMIT, -LIMIT, LIMIT, BEACH + 2, -Math.PI / 2],    // east
        [-LIMIT, -LIMIT, LIMIT, -LIMIT, 0],                 // north
      ];
      for (const [ax, az, bx, bz, face] of segs) {
        const len = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2, vert = ax === bx;
        const thick = 1.2, off = vert ? (ax < 0 ? -thick / 2 : thick / 2) : -thick / 2;
        const g = MC.boxGeo(vert ? thick : len + thick, wh, vert ? len : thick, 4);
        B.add("border-wall", wallM, g, mtx(mx + (vert ? off : 0), wh / 2, mz + (vert ? 0 : off)));
        B.add("border-cap", cap, new THREE.BoxGeometry(vert ? thick + 0.4 : len + 1.6, 0.35, vert ? len : thick + 0.4), mtx(mx + (vert ? off : 0), wh + 0.17, mz + (vert ? 0 : off)));
        for (let t = 0; t <= len; t += 10) {
          const px = vert ? ax + off : ax + t, pz = vert ? az + t : az + off;
          B.add("border-pillar", pillarM, new THREE.BoxGeometry(1.8, wh + 0.8, 1.8), mtx(px, (wh + 0.8) / 2, pz));
        }
      }
      // Airport wall: one long wall along the north edge of the airport road, from the west border wall past the
      // hangars and the gang warehouse to the east border wall, so the whole airport is closed off from the city.
      // The only way in is the automatic sensor gate under the SUNNY TOWN AIRPORT sign (W.GATE).
      {
        const AZ = W.AIRPORT_WALL_Z = -156.5, thick = 0.9, G = W.GATE;
        const runs = [[-LIMIT, G.x - G.half - G.post], [G.x + G.half + G.post, LIMIT]];
        for (const [ax, bx] of runs) {
          const len = bx - ax, mx = (ax + bx) / 2;
          B.add("border-wall", wallM, MC.boxGeo(len, wh, thick, 4), mtx(mx, wh / 2, AZ));
          B.add("border-cap", cap, new THREE.BoxGeometry(len + 0.4, 0.35, thick + 0.4), mtx(mx, wh + 0.17, AZ));
          for (let x = ax + 10; x < bx - 4; x += 10) B.add("border-pillar", pillarM, new THREE.BoxGeometry(1.6, wh + 0.8, 1.6), mtx(x, (wh + 0.8) / 2, AZ));
          W.addBox(ax, bx, AZ - thick / 2 - 0.25, AZ + thick / 2 + 0.25, wh, "airport-wall");
          W.solids.push({ x: mx, z: AZ, w: len, d: thick + 0.6, y0: 0, h: wh + 0.8, tag: "airport-wall" });
        }
        buildGate(AZ);
      }
      // The gate: two posts in the wall line, a guard booth on the middle island, boom arms with red and white
      // stripes, sensor heads facing both ways and a red/green lamp per lane. The arms move in mc-npcs.js.
      function buildGate(AZ) {
        const G = W.GATE, post = MC.mat(0xcfcac0, 0.7), dark = MC.mat(0x343a40, 0.5, 0.5), yellow = MC.mat(0xf2c200, 0.6);
        for (const sx of [-1, 1]) {
          const px = G.x + sx * (G.half + G.post);
          B.add("gate-post", post, new THREE.BoxGeometry(G.post * 2, wh + 1.2, 1.6), mtx(px, (wh + 1.2) / 2, AZ));
          W.addBox(px - G.post, px + G.post, AZ - 0.8, AZ + 0.8, wh, "gate-post");
        }
        // Island with the booth (glass windows, flat roof) and yellow-black bollard caps.
        B.add("gate-island", MC.mat(0xadb5bd, 0.8), new THREE.BoxGeometry(G.island * 2, 0.2, 6.6), mtx(G.x, 0.1, AZ - 2.8));
        B.add("gate-booth", MC.mat(0xe9ecef, 0.5), new THREE.BoxGeometry(1.5, 2.5, 2.2), mtx(G.x, 1.45, AZ - 3.2));
        B.add("gate-glass", MC.mat(0x2b3a46, 0.1, 0.6), new THREE.BoxGeometry(1.56, 0.9, 1.6), mtx(G.x, 1.9, AZ - 3.2));
        B.add("gate-roof", dark, new THREE.BoxGeometry(2.2, 0.18, 3), mtx(G.x, 2.8, AZ - 3.2));
        W.addBox(G.x - G.island, G.x + G.island, AZ - 6.1, AZ + 0.5, 2.9, "gate-island");
        for (const dz of [-5.6]) B.add("gate-bollard", yellow, new THREE.CylinderGeometry(0.22, 0.22, 0.9, 10), mtx(G.x, 0.55, AZ + dz));
        // Pivot housings, sensor heads and lamps per lane. Lane 0 pivots at its west post, lane 1 at its east post.
        G.pivots = [];
        G.lanes.forEach(([x0, x1], k) => {
          const px = k === 0 ? x0 + 0.3 : x1 - 0.3;
          W.addBox(px - 0.3, px + 0.3, G.armZ - 0.3, G.armZ + 0.3, 1.1, "gate-housing");
          B.add("gate-housing", yellow, new THREE.BoxGeometry(0.6, 1.1, 0.6), mtx(px, 0.55, G.armZ));
          // Sensor heads on top of the housing, one looking out at the road and one looking in.
          for (const dz of [0.32, -0.32]) B.add("gate-sensor", dark, new THREE.BoxGeometry(0.34, 0.24, 0.12), mtx(px, 1.25, G.armZ + dz));
          G.pivots.push({ x: px, y: 0.95, z: G.armZ, dir: k === 0 ? 1 : -1, len: (x1 - x0) - 0.45 });
        });
        sign(G.x, AZ + 0.82, "AIRPORT GATE · SENSOR", 5.6, 0.7, wh + 0.75, 0, "#0b7285", "#fff");
        sign(G.x, AZ - 0.82, "EXIT · DRIVE SLOW", 5.6, 0.7, wh + 0.75, Math.PI, "#0b7285", "#fff");
        // Painted lane arrows on the road outside and the forecourt inside.
        B.add("gate-arrow", MC.mat(0xf1f3f5, 0.7), MC.floorGeo(0.4, 6, 6), mtx((G.lanes[0][0] + G.lanes[0][1]) / 2, 0.045, AZ - 4));
        B.add("gate-arrow", MC.mat(0xf1f3f5, 0.7), MC.floorGeo(0.4, 6, 6), mtx((G.lanes[1][0] + G.lanes[1][1]) / 2, 0.045, AZ - 4));
        G.built = true;
      }
      // Hedge strip in front of the wall on the city side.
      const hedge = W.flora ? W.flora.hedgeMat : MC.mat(0x2f6b2f, 0.95);
      B.add("hedge", hedge, MC.boxGeo(2, 1.4, LIMIT + BEACH, 2), mtx(-LIMIT + 1.6, 0.7, (BEACH - LIMIT) / 2));
      B.add("hedge", hedge, MC.boxGeo(2, 1.4, LIMIT + BEACH, 2), mtx(LIMIT - 1.6, 0.7, (BEACH - LIMIT) / 2));
      B.add("hedge", hedge, MC.boxGeo(2 * LIMIT, 1.4, 2, 2), mtx(0, 0.7, -LIMIT + 1.6));
      W.addBox(-LIMIT, -LIMIT + 2.6, -LIMIT, BEACH, 3, "hedge"); W.addBox(LIMIT - 2.6, LIMIT, -LIMIT, BEACH, 3, "hedge"); W.addBox(-LIMIT, LIMIT, -LIMIT, -LIMIT + 2.6, 3, "hedge");
      // Rock breakwaters from the end of each wall out to sea.
      const rock = MC.mat(0x6c6a66, 0.95);
      const rg = new THREE.DodecahedronGeometry(1, 0);
      for (const sx of [-1, 1]) for (let z = BEACH; z < SEA_LIMIT + 30; z += 2.2) for (let k = 0; k < 2; k++) {
        const s = rr(1.4, 2.6);
        B.add("rock", rock, rg, MC.mtx(sx * (LIMIT + 0.5 + k * 2 + rr(-0.4, 0.4)), W.ground(sx * LIMIT, Math.min(z, SEA_LIMIT)) + s * 0.5 + k * 0.4, z + rr(-0.5, 0.5), rr(0, 6), s, s * 0.8, s, rr(0, 1), rr(0, 1)));
      }
      W.addBox(-LIMIT, -LIMIT + 2.5, BEACH, SEA_LIMIT, 9, "breakwater"); W.addBox(LIMIT - 2.5, LIMIT, BEACH, SEA_LIMIT, 9, "breakwater");
      // Buoy line across the sea at the swim limit: orange buoys on a rope with a net below.
      const buoy = MC.mat(0xff6b00, 0.5), rope = MC.mat(0xf1f3f5, 0.8);
      for (let x = -LIMIT; x <= LIMIT; x += 4) B.add("buoy", buoy, new THREE.SphereGeometry(0.42, 10, 8), mtx(x, SEA_Y + 0.15, SEA_LIMIT));
      B.add("rope", rope, new THREE.CylinderGeometry(0.04, 0.04, 2 * LIMIT, 4).rotateZ(Math.PI / 2), mtx(0, SEA_Y + 0.2, SEA_LIMIT));
      const net = new THREE.MeshStandardMaterial({ color: 0x223a4a, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
      B.add("net", net, new THREE.PlaneGeometry(2 * LIMIT, 4.5), mtx(0, SEA_Y - 2.2, SEA_LIMIT));
      // Warning sign boards on posts in the water.
      for (const x of [-150, -50, 50, 150]) {
        B.add("pole", MC.mat(0xdee2e6, 0.3, 0.8), new THREE.CylinderGeometry(0.08, 0.08, 4, 6), mtx(x, SEA_Y + 1, SEA_LIMIT - 0.6));
        sign(x, SEA_LIMIT - 0.75, "SWIM ZONE ENDS", 3.6, 0.9, SEA_Y + 3.2, Math.PI, "#e03131", "#fff");
      }
      // Outside the wall: woods, rolling hills and far mountains (looks only, you can never reach them).
      const hill = MC.mat(0x5b8a3c, 1), far = MC.mat(0x6c8fa8, 1);
      const hg = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      // Every hill must sit fully outside the wall (with a 10 m gap), so none can poke into the town.
      // The hill is an ellipse (sx, sz) on the ground; the nearest point of the town box is found per axis.
      const keepOut = LIMIT + 10, hillClear = (x, z, sx, sz) => {
        const px = Math.max(-keepOut, Math.min(keepOut, x)), pz = Math.max(-keepOut, Math.min(SEA_LIMIT + 30, z));
        return ((px - x) / sx) ** 2 + ((pz - z) / sz) ** 2 > 1;
      };
      W.hills = [];
      for (let i = 0, tries = 0; i < 70 && tries < 2000; tries++) {
        const a = -Math.PI * 0.08 - MC.rand() * Math.PI * 0.84 - Math.PI * 0.08, r = rr(330, 520);
        const x = Math.cos(a) * r * 1.2, z = Math.sin(a) * r;
        const sx = rr(50, 110), sy = rr(18, 45), sz = rr(40, 90);
        if (z > 120 || !hillClear(x, z, sx, sz)) continue;
        // Keep the planes' climb-out (east) and final approach (west) clear: no hills under the runway line there.
        if ((x + sx > 240 || x - sx < -240) && z + sz > -300 && z - sz < -20) continue;
        if (W.flora) W.flora.hill(B, x, z, sx, sy, sz); else B.add("hill", hill, hg, MC.mtx(x, -2, z, 0, sx, sy, sz));
        W.hills.push({ x, z, sx, sy, sz }); i++;
      }
      if (W.flora) { W.flora.finishHills(scene); W.flora.mountains(scene, MC.FX.horizon || new THREE.Color(0xb4d0ea)); }
      else for (let i = 0; i < 26; i++) {
        const a = Math.PI + i / 25 * Math.PI, r = 900;
        const s = rr(120, 220);
        const cone = new THREE.ConeGeometry(1, 1, 6);
        B.add("mountain", far, cone, MC.mtx(Math.cos(a) * r * 1.2, s * 0.35, Math.sin(a) * r, rr(0, 3), s * 1.4, s * 0.7, s));
      }
    }

    // Extra street detail (mc-details.js): traffic lights, furniture, markings, clouds, grass...
    if (W.addDetails) W.addDetails(B, scene, M, { building, sign, benchAt, trees });

    // ----- Trees (instanced), palms, lamps, benches -----
    // Street trees can't stand in a building: drop any that would.
    const treeList = (W._trees || []).filter(([x, z]) => !W.hits(x, z, 1.4, 0) && MC.rand() < MC.Q.trees + 0.2);
    const palms = W._palms || [];
    if (W.flora) { W.flora.trees(scene, treeList); W.flora.palms(scene, palms); }
    else {
      const n = treeList.length;
      const trunkG = new THREE.CylinderGeometry(0.18, 0.28, 3.2, 7); trunkG.translate(0, 1.6, 0);
      const leafG = new THREE.IcosahedronGeometry(1.9, 1);
      const trunks = new THREE.InstancedMesh(trunkG, MC.mat(0x5a4632, 0.9), n);
      const leaves = new THREE.InstancedMesh(leafG, MC.mat(0x3f7a33, 0.85), n * 3);
      const leafCols = [0x3f7a33, 0x4f8a3a, 0x356b2b, 0x5a9440].map(c => new THREE.Color(c));
      treeList.forEach(([x, z], i) => {
        const s = rr(0.85, 1.25), y = W.ground(x, z);
        trunks.setMatrixAt(i, MC.mtx(x, y, z, rr(0, 6), s, s, s));
        for (let k = 0; k < 3; k++) {
          const j = i * 3 + k, ox = [0, 0.9, -0.8][k] * s, oz = [0, 0.5, -0.6][k] * s, oy = [4.3, 3.6, 3.7][k] * s, ls = [1, 0.75, 0.7][k] * s;
          leaves.setMatrixAt(j, MC.mtx(x + ox, y + oy, z + oz, rr(0, 6), ls, ls * 0.9, ls));
          leaves.setColorAt(j, leafCols[(i + k) % 4]);
        }
        W.addCircle(x, z, 0.35, 6, "tree");
      });
      [trunks, leaves].forEach(m => { m.castShadow = true; m.receiveShadow = true; scene.add(m); });
      // Palms.
      const ptg = new THREE.CylinderGeometry(0.16, 0.26, 6, 7); ptg.translate(0, 3, 0);
      const pt = new THREE.InstancedMesh(ptg, MC.mat(0x8a7356, 0.9), palms.length);
      const frondG = new THREE.ConeGeometry(0.5, 3.6, 4); frondG.rotateZ(Math.PI / 2); frondG.translate(1.8, 0, 0); frondG.scale(1, 0.25, 1);
      const pf = new THREE.InstancedMesh(frondG, MC.mat(0x2f7d32, 0.8), palms.length * 7);
      palms.forEach(([x, z], i) => {
        const y = W.ground(x, z); pt.setMatrixAt(i, MC.mtx(x, y, z, 0, 1, 1, 1, rr(-0.08, 0.08), rr(-0.08, 0.08)));
        for (let k = 0; k < 7; k++) pf.setMatrixAt(i * 7 + k, MC.mtx(x, y + 6, z, k / 7 * Math.PI * 2, 1, 1, 1, 0, -0.35));
        W.addCircle(x, z, 0.3, 7, "palm");
      });
      [pt, pf].forEach(m => { m.castShadow = true; scene.add(m); });
    }
    // Street lamps along every road edge.
    const lamps = [];
    for (const b of blocks) {
      for (let x = b.x0 + 8; x < b.x1 - 4; x += 22) { lamps.push([x, b.z0 + 0.8, 0]); lamps.push([x, b.z1 - 0.8, Math.PI]); }
      for (let z = b.z0 + 15; z < b.z1 - 4; z += 22) { lamps.push([b.x0 + 0.8, z, Math.PI / 2]); lamps.push([b.x1 - 0.8, z, -Math.PI / 2]); }
    }
    const lampOK = lamps.filter(([x, z]) => !W.hits(x, z, 0.6, 0));
    let poleG = new THREE.CylinderGeometry(0.07, 0.11, 6, 6); poleG.translate(0, 3, 0);
    let armG = new THREE.BoxGeometry(0.1, 0.1, 1.4); armG.translate(0, 6, -0.6);
    let headG = new THREE.BoxGeometry(0.35, 0.15, 0.7); headG.translate(0, 5.95, -1.2);
    if (W.props) ({ pole: poleG, arm: armG, lens: headG } = W.props.lamp);   // detailed lamp (Medium and up)
    const lp = new THREE.InstancedMesh(poleG, MC.mat(0x495057, 0.4, 0.7), lampOK.length);
    const la = new THREE.InstancedMesh(armG, MC.mat(0x495057, 0.4, 0.7), lampOK.length);
    const lh = new THREE.InstancedMesh(headG, MC.mat(0xf8f9fa, 0.3, 0, { emissive: 0x555544 }), lampOK.length);
    W.lampSpots = lampOK.map(([x, z, ry]) => ({ x: x - 1.2 * Math.sin(ry), y: PLAZA + 5.95, z: z - 1.2 * Math.cos(ry) }));
    lampOK.forEach(([x, z, ry], i) => { const m = MC.mtx(x, PLAZA, z, ry); lp.setMatrixAt(i, m); la.setMatrixAt(i, m); lh.setMatrixAt(i, m); W.addCircle(x, z, 0.15, 7, "lamp"); });
    [lp, la, lh].forEach(m => { m.castShadow = true; scene.add(m); });
    // Night: lamp heads glow and throw a soft pool of light on the ground (a cheap additive decal, no real lights).
    {
      const [c, g] = MC.canvas(128, 128), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
      gr.addColorStop(0, "rgba(255,214,150,.85)"); gr.addColorStop(0.45, "rgba(255,200,130,.35)"); gr.addColorStop(1, "rgba(255,190,120,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      const poolM = new THREE.MeshBasicMaterial({ map: MC.tex(c, false), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, fog: true });
      const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), poolM, lampOK.length);
      lampOK.forEach(([x, z, ry], i) => { const px = x - 1.6 * Math.sin(ry), pz = z - 1.6 * Math.cos(ry); pools.setMatrixAt(i, MC.mtx(px, W.ground(px, pz) + 0.04, pz)); });
      pools.visible = false; pools.renderOrder = 2; scene.add(pools);
      const headMat = lh.material;
      W.setNight = n => {
        // Ultra lights the nearest lamps for real, so its painted pools are softer; detailed windows are dimmer
        // because the glow (bloom) makes them bright enough.
        pools.visible = n > 0.25; poolM.opacity = clamp((n - 0.25) * 1.6, 0, 1) * (MC.Q.lights ? 0.45 : 1);
        headMat.emissive.setHex(n > 0.25 ? 0xffe2a0 : 0x555544); headMat.emissiveIntensity = n > 0.25 ? (MC.Q.post ? 3.2 : 2.2) : 1;
        for (const m of W.nightMats) m.emissiveIntensity = n * (MC.Q.post ? 0.5 : MC.Q.tex > 1 ? 0.75 : 0.9);
      };
    }
    // Benches: wooden slats on metal legs. Collider is the bench footprint (you sit on it with E).
    const slat = T.woodN ? MC.texMat(T.wood, 0.75) : MC.mat(0x9c6b3e, 0.75), legM = MC.mat(0x343a40, 0.4, 0.7);
    for (const bn of W.benches) {
      const y = W.ground(bn.x, bn.z);
      for (let k = 0; k < 3; k++) B.add("bench-wood", slat, new THREE.BoxGeometry(1.8, 0.05, 0.14), mtx(bn.x + Math.sin(bn.yaw) * (0.05 - k * 0.16), y + 0.45, bn.z + Math.cos(bn.yaw) * (0.05 - k * 0.16), bn.yaw));
      for (let k = 0; k < 2; k++) B.add("bench-wood", slat, new THREE.BoxGeometry(1.8, 0.12, 0.04), mtx(bn.x - Math.sin(bn.yaw) * 0.3, y + 0.62 + k * 0.17, bn.z - Math.cos(bn.yaw) * 0.3, bn.yaw, 1, 1, 1, -0.15));
      for (const sx of [-0.8, 0.8]) B.add("bench-leg", legM, new THREE.BoxGeometry(0.06, 0.45, 0.5), mtx(bn.x + Math.cos(bn.yaw) * sx, y + 0.22, bn.z - Math.sin(bn.yaw) * sx, bn.yaw));
      const c = Math.cos(bn.yaw), s = Math.sin(bn.yaw);
      const hx = Math.abs(c) * 0.95 + Math.abs(s) * 0.3, hz = Math.abs(s) * 0.95 + Math.abs(c) * 0.3;
      bn.collider = W.addBox(bn.x - hx, bn.x + hx, bn.z - hz, bn.z + hz, y + 0.9, "bench");
    }

    B.build(scene, MC.Q.shadows > 0);
    W.signs = signs;
  };
})();
