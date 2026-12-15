// Metro City street detail, all cheap: everything here is either joined into the shared batches or drawn as
// instanced meshes, so hundreds of objects cost only a handful of draw calls.
// Traffic lights (cars obey them), bins, hydrants, planters, bushes, stop lines, manholes, bus stops, a fountain,
// soft shadows at building bases, beach lifeguard tower and volleyball net, runway lights, grass and clouds.
(function () {
  const MC = window.MC, W = MC.W, THREE = MC.THREE, Q = MC.Q, { rr, pick } = MC;

  W.addDetails = function (B, scene, M, api) {
    const mtx = MC.mtx, PLAZA = W.PLAZA;
    const inst = (geo, mat, list, place, opts = {}) => {
      const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
      m.count = list.length;
      list.forEach((it, i) => { m.setMatrixAt(i, place(it, i)); if (opts.color) m.setColorAt(i, opts.color(it, i)); });
      m.castShadow = opts.shadow !== false && Q.shadows > 0; m.receiveShadow = opts.receive !== false;
      if (opts.noFog) m.material.fog = false;
      scene.add(m); return m;
    };
    const free = (x, z, r) => !W.hits(x, z, r) && !W.ramps.some(rp => Math.abs(rp.x - x) < rp.l / 2 + rp.w / 2 + 1 && Math.abs(rp.z - z) < rp.l / 2 + rp.w / 2 + 1);

    // ---------- Soft shadow (ambient occlusion) where buildings meet the ground ----------
    {
      const [c, g] = MC.canvas(8, 64);
      const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, "rgba(0,0,0,0.5)"); gr.addColorStop(0.35, "rgba(0,0,0,0.2)"); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 8, 64);
      const t = MC.tex(c, false);
      const aoMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const S = 2.6;
      for (const f of W.footprints) {
        for (const [len, px, pz, ry] of [[f.w + S, f.x, f.z + f.d / 2, 0], [f.w + S, f.x, f.z - f.d / 2, Math.PI], [f.d + S, f.x + f.w / 2, f.z, Math.PI / 2], [f.d + S, f.x - f.w / 2, f.z, -Math.PI / 2]]) {
          const pg = new THREE.PlaneGeometry(len, S); pg.rotateX(-Math.PI / 2); pg.translate(0, 0, S / 2);
          // v = 0 at the wall (dark), 1 outside (clear).
          const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i));
          B.add("ao", aoMat, pg, mtx(px, f.y0 + 0.012, pz, ry));
        }
      }
    }

    // ---------- Traffic lights at every junction (two phases: north-south, then east-west) ----------
    {
      const poles = [], heads = [], lamps = { nsR: [], nsG: [], ewR: [], ewG: [] };
      const o = W.ROAD / 2 + 1.0;
      for (const x of W.XR) for (const z of W.ZR) for (const [sx, sz] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const px = x + sx * o, pz = z + sz * o;
        if (!W.blockAt(px, pz) || !free(px, pz, 0.4)) continue;
        poles.push([px, pz]); W.addCircle(px, pz, 0.15, 5, "traffic-light");
        heads.push([px, pz]);
        // North-south lamps face along z, east-west lamps face along x.
        for (const [k, dy] of [["R", 0.22], ["G", -0.22]]) {
          lamps["ns" + k].push([px, 4.4 + dy, pz + 0.2]); lamps["ns" + k].push([px, 4.4 + dy, pz - 0.2]);
          lamps["ew" + k].push([px + 0.2, 4.4 + dy, pz]); lamps["ew" + k].push([px - 0.2, 4.4 + dy, pz]);
        }
      }
      const PR = W.props;
      inst(PR ? PR.signalPole : new THREE.CylinderGeometry(0.07, 0.09, 4.0, 6).translate(0, 2, 0), MC.mat(0x343a40, 0.4, 0.7), poles, ([x, z]) => mtx(x, PLAZA, z));
      inst(PR ? PR.signalHead : new THREE.BoxGeometry(0.34, 0.75, 0.34), MC.mat(0x212529, 0.5, 0.3), heads, ([x, z]) => mtx(x, 4.4, z), { shadow: !!PR });
      const lampG = new THREE.SphereGeometry(0.1, 8, 6);
      const mk = col => new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.1, roughness: 0.3 });
      W.lightMats = { nsR: mk(0xff2a1a), nsG: mk(0x20e060), ewR: mk(0xff2a1a), ewG: mk(0x20e060) };
      for (const k of Object.keys(lamps)) inst(lampG, W.lightMats[k], lamps[k], ([x, y, z]) => mtx(x, y, z), { shadow: false });
      // Phase clock shared with the traffic: 9 s green each way with 2 s all-red between.
      W.lightPhase = t => { const c = t % 22; return c < 9 ? "ns" : c < 11 ? "none" : c < 20 ? "ew" : "none"; };
      W.updateLights = t => {
        const ph = W.lightPhase(t), L = W.lightMats;
        L.nsG.emissiveIntensity = ph === "ns" ? 2.2 : 0.05; L.nsR.emissiveIntensity = ph === "ns" ? 0.05 : 2.2;
        L.ewG.emissiveIntensity = ph === "ew" ? 2.2 : 0.05; L.ewR.emissiveIntensity = ph === "ew" ? 0.05 : 2.2;
      };
    }

    // ---------- Stop lines and manholes on the roads ----------
    {
      const white = MC.mat(0xeeeae0, 0.8), dark = MC.mat(0x2a2b2e, 0.5, 0.6);
      const H = W.ROAD / 2 + 0.6;
      for (const x of W.XR) for (const z of W.ZR) {
        // Each approach lane (left-hand traffic) gets a stop line just before the junction.
        if (z > W.ZR[0]) B.add("stopline", white, MC.floorGeo(W.ROAD / 2 - 0.6, 0.45, 9), mtx(x + W.ROAD / 4, 0.03, z - H));
        if (z < W.ZR[W.ZR.length - 1]) B.add("stopline", white, MC.floorGeo(W.ROAD / 2 - 0.6, 0.45, 9), mtx(x - W.ROAD / 4, 0.03, z + H));
        if (x > W.XR[0]) B.add("stopline", white, MC.floorGeo(0.45, W.ROAD / 2 - 0.6, 9), mtx(x - H, 0.03, z - W.ROAD / 4));
        if (x < W.XR[W.XR.length - 1]) B.add("stopline", white, MC.floorGeo(0.45, W.ROAD / 2 - 0.6, 9), mtx(x + H, 0.03, z + W.ROAD / 4));
      }
      for (let i = 0; i < 70; i++) {
        const vert = MC.rand() < 0.5, x = vert ? pick(W.XR) + rr(-3, 3) : rr(-205, 205), z = vert ? rr(-145, 160) : pick(W.ZR) + rr(-3, 3);
        const g = new THREE.CylinderGeometry(0.42, 0.42, 0.02, 14); B.add("manhole", dark, g, mtx(x, 0.03, z));
      }
    }

    // ---------- Bins, hydrants, planters and bushes on the sidewalks ----------
    {
      const bins = [], hyd = [], plant = [], bush = [];
      for (const b of W.blocks) {
        if (b.type === "stunt" || b.type === "services") continue;
        for (let k = 0; k < 4; k++) {
          const t = rr(0.15, 0.85), side = k;
          const x = side < 2 ? b.x0 + t * b.w : side === 2 ? b.x0 + 1.2 : b.x1 - 1.2, z = side < 2 ? (side === 0 ? b.z0 + 1.2 : b.z1 - 1.2) : b.z0 + t * b.d;
          if (!free(x, z, 0.5)) continue;
          (k % 2 ? bins : hyd).push([x, z]); W.addCircle(x, z, 0.25, 1.2, "street-item");
        }
        for (let k = 0; k < 3; k++) {
          const x = b.cx + rr(-b.w / 2 + 6, b.w / 2 - 6), z = MC.rand() < 0.5 ? b.z0 + 6.2 : b.z1 - 6.2;
          if (!free(x, z, 0.9)) continue;
          plant.push([x, z]); W.addCircle(x, z, 0.7, 1, "planter");
        }
      }
      // Bushes in front of building walls.
      for (const f of W.footprints) {
        for (let k = 0; k < Math.round((f.w + f.d) / 8); k++) {
          const sideZ = MC.rand() < 0.5, sgn = MC.rand() < 0.5 ? 1 : -1;
          const x = sideZ ? f.x + rr(-f.w / 2 + 1, f.w / 2 - 1) : f.x + sgn * (f.w / 2 + 0.9), z = sideZ ? f.z + sgn * (f.d / 2 + 0.9) : f.z + rr(-f.d / 2 + 1, f.d / 2 - 1);
          if (W.blockAt(x, z) && W.hits(x, z, 0.1) === false && !W.hits(x, z, 0.75)) { bush.push([x, z, rr(0.7, 1.1)]); W.addCircle(x, z, 0.6, 1.2, "bush"); }
        }
      }
      const binM = MC.mat(0x2b8a3e, 0.6, 0.2);
      const PRb = W.props;
      inst(PRb ? PRb.bin : new THREE.CylinderGeometry(0.28, 0.24, 0.95, 10).translate(0, 0.475, 0), binM, bins, ([x, z]) => mtx(x, PLAZA, z, Math.abs(x * 12.99 + z * 78.23) % 6.28), { shadow: false });
      inst(PRb ? PRb.hydrant : new THREE.CylinderGeometry(0.13, 0.15, 0.7, 8).translate(0, 0.35, 0), MC.mat(0xc92a2a, 0.4, 0.3), hyd, ([x, z]) => mtx(x, PLAZA, z, Math.abs(x * 7.31 + z * 3.17) % 6.28), { shadow: false });
      inst(new THREE.CylinderGeometry(0.75, 0.65, 0.55, 12).translate(0, 0.275, 0), MC.texMat(MC.T.concrete, 0.8), plant, ([x, z]) => mtx(x, PLAZA, z));
      const FL = W.flora;
      if (FL) {
        // Leafy bushes made of leaf clusters (sway a little in the wind).
        const tints = [0xd5e3c8, 0xc5d8b6, 0xe2ebcf].map(c => new THREE.Color(c));
        const pb = inst(FL.bushGeo, FL.bushMat, plant, ([x, z]) => mtx(x, PLAZA + 0.45, z, rr(0, 6), 0.75, 0.75, 0.75), { color: (_, i) => tints[i % 3] });
        const bb = inst(FL.bushGeo, FL.bushMat, bush, ([x, z, s]) => mtx(x, PLAZA, z, rr(0, 6), s * 1.05, s * 0.95, s * 1.05), { color: (_, i) => tints[(i + 1) % 3] });
        MC.FX.noAO.add(pb); MC.FX.noAO.add(bb);
        // Soil in the planters.
        inst(new THREE.CircleGeometry(0.66, 12).rotateX(-Math.PI / 2), MC.mat(0x3b2a1e, 1), plant, ([x, z]) => mtx(x, PLAZA + 0.53, z), { shadow: false });
      } else {
        inst(new THREE.IcosahedronGeometry(0.6, 1).translate(0, 0.85, 0), MC.mat(0x3d7a35, 0.9), plant, ([x, z]) => mtx(x, PLAZA, z, 0, 1, 0.8, 1));
        const bushCols = [0x2f6b2f, 0x3d7a35, 0x4a8a3c].map(c => new THREE.Color(c));
        inst(new THREE.IcosahedronGeometry(0.75, 1), MC.mat(0xffffff, 0.9), bush, ([x, z, s]) => mtx(x, PLAZA + 0.45 * s, z, rr(0, 6), s, s * 0.75, s), { color: (_, i) => bushCols[i % 3], shadow: false });
      }
    }

    // ---------- Bus stops (with a bench you can sit on) ----------
    {
      const glass = new THREE.MeshStandardMaterial({ color: 0xbfd7ea, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.35, depthWrite: false });
      const frame = MC.mat(0x343a40, 0.4, 0.7), roofM = MC.mat(0x1c3f94, 0.5, 0.3);
      let made = 0;
      for (const b of W.blocks) {
        if (made >= 10 || !["apartments", "office", "towers", "shops", "mall"].includes(b.type) || MC.rand() < 0.4) continue;
        const x = b.cx + rr(-10, 10), z = b.z1 - 1.3;   // facing the road on the south side, clear of the walkers' lanes
        if (!free(x, z, 2.2)) continue;
        B.add("bus-glass", glass, new THREE.PlaneGeometry(3.4, 2.3), mtx(x, PLAZA + 1.25, z - 0.75));
        B.add("bus-roof", roofM, new THREE.BoxGeometry(3.8, 0.12, 1.8), mtx(x, PLAZA + 2.45, z));
        for (const sx of [-1.7, 1.7]) B.add("bus-frame", frame, new THREE.BoxGeometry(0.08, 2.4, 0.08), mtx(x + sx, PLAZA + 1.2, z - 0.75));
        api.sign(x, z - 0.73, "BUS", 1.2, 0.5, PLAZA + 2.0, 0, "#1c3f94", "#fff");
        W.addBox(x - 1.8, x + 1.8, z - 0.85, z - 0.65, 3, "bus-stop");
        api.benchAt(x, z - 0.35, 0);
        made++;
      }
    }

    // ---------- Fountain on the mall plaza ----------
    {
      const mall = W.blockOf("mall");
      if (mall) {
        const x = mall.cx, z = mall.z1 - 7;
        B.add("fountain", MC.texMat(MC.T.concrete, 0.7), new THREE.CylinderGeometry(2.8, 3, 0.6, 28), mtx(x, PLAZA + 0.3, z));
        B.add("fountain", MC.texMat(MC.T.concrete, 0.7), new THREE.CylinderGeometry(0.35, 0.5, 1.8, 12), mtx(x, PLAZA + 0.9, z));
        B.add("fountain", MC.texMat(MC.T.concrete, 0.7), new THREE.CylinderGeometry(1.1, 0.8, 0.25, 20), mtx(x, PLAZA + 1.8, z));
        const water = new THREE.Mesh(new THREE.CircleGeometry(2.6, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3b8fb5, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.8 }));
        water.position.set(x, PLAZA + 0.55, z); scene.add(water);
        const spray = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.6, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xdff3ff, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }));
        spray.position.set(x, PLAZA + 2.4, z); spray.rotation.x = Math.PI; scene.add(spray);
        W.fountainSpray = spray;
        W.addCircle(x, z, 3.0, 1, "fountain");
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; api.benchAt(x + Math.cos(a) * 5.5, z + Math.sin(a) * 5.5, Math.atan2(-Math.cos(a), -Math.sin(a))); }
      }
    }

    // ---------- Beach: lifeguard tower and a volleyball net ----------
    {
      const wood = MC.mat(0xb08050, 0.8), white = MC.mat(0xf1f3f5, 0.6), red = MC.mat(0xe03131, 0.6);
      const lx = 30, lz = 188, lg = W.ground(lx, lz);
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.add("lifeguard", wood, new THREE.BoxGeometry(0.15, 3, 0.15), mtx(lx + dx * 1.1, lg + 1.5, lz + dz * 1.1));
      B.add("lifeguard", white, MC.boxGeo(2.6, 1.6, 2.6, 2), mtx(lx, lg + 3.8, lz));
      B.add("lifeguard-roof", red, new THREE.ConeGeometry(2.2, 1, 4).rotateY(Math.PI / 4), mtx(lx, lg + 5.1, lz));
      W.addBox(lx - 1.3, lx + 1.3, lz - 1.3, lz + 1.3, 6, "lifeguard");
      const vx = -60, vz = 186, vg = W.ground(vx, vz);
      for (const dx of [-4.5, 4.5]) { B.add("pole", MC.mat(0xdee2e6, 0.3, 0.8), new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), mtx(vx + dx, vg + 1.3, vz)); W.addCircle(vx + dx, vz, 0.12, 3, "net-pole"); }
      const net = new THREE.MeshStandardMaterial({ color: 0x111111, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
      B.add("vb-net", net, new THREE.PlaneGeometry(9, 1), mtx(vx, vg + 2.0, vz));
    }

    // ---------- Runway and taxiway edge lights ----------
    {
      const edge = [], blue = [];
      for (let x = -230; x <= 230; x += 15) { edge.push([x, W.RW - 15.2]); edge.push([x, W.RW + 15.2]); }
      for (let x = -185; x <= 185; x += 15) { blue.push([x, W.TW - 7.3]); blue.push([x, W.TW + 7.3]); }
      const lg = new THREE.BoxGeometry(0.25, 0.25, 0.25).translate(0, 0.12, 0);
      inst(lg, MC.mat(0xfff3bf, 0.3, 0, { emissive: 0xfff3bf, emissiveIntensity: 1.2 }), edge, ([x, z]) => mtx(x, 0, z), { shadow: false });
      inst(lg, MC.mat(0x4dabf7, 0.3, 0, { emissive: 0x4dabf7, emissiveIntensity: 1.2 }), blue, ([x, z]) => mtx(x, 0, z), { shadow: false });
    }

    // ---------- Grass tufts (Medium and High only) ----------
    if (Q.grass > 0) {
      const spots = [], park = W.blockOf("park");
      const tryAdd = (x, z) => { const pd = Math.hypot(x - W.POND.x, z - W.POND.z); if (pd < W.POND.fence + 0.6) return; if (W.hits(x, z, 0.2)) return; if (W.onPaved(x, z, 1.2)) return; spots.push([x, z]); };
      for (let i = 0; spots.length < Q.grass * 0.55 && i < Q.grass * 3; i++) { const x = rr(park.x0 + 3.5, park.x1 - 3.5), z = rr(park.z0 + 3.5, park.z1 - 3.5); tryAdd(x, z); }
      for (let i = 0; spots.length < Q.grass && i < Q.grass * 3; i++) { const sx = MC.rand() < 0.5 ? -1 : 1, x = sx * rr(219, 246), z = rr(-245, 168); tryAdd(x, z); }
      const blade = new THREE.ConeGeometry(0.05, 0.38, 3); blade.translate(0, 0.19, 0);
      const tuft = []; for (let k = 0; k < 5; k++) { const b = blade.clone(); b.rotateZ(rr(-0.35, 0.35)); b.rotateX(rr(-0.35, 0.35)); b.translate(rr(-0.12, 0.12), 0, rr(-0.12, 0.12)); tuft.push(b.toNonIndexed()); }
      let n = 0; tuft.forEach(g => n += g.attributes.position.count);
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
      for (const g of tuft) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
      const tg = new THREE.BufferGeometry(); tg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); tg.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
      const gcols = [0x5f9a3d, 0x6fae47, 0x4f8233, 0x7ab84f].map(c => new THREE.Color(c));
      if (W.flora) {
        // Cut-out grass cards: hundreds of real-looking blades per tuft, bending in the wind.
        const tc = [0xffffff, 0xe8f0d8, 0xf4f0d0, 0xdfe9d2].map(c => new THREE.Color(c));
        const m = inst(W.flora.tuftGeo, W.flora.tuftMat, spots, ([x, z]) => mtx(x, W.ground(x, z), z, rr(0, 6), rr(0.9, 1.5), rr(0.7, 1.4), rr(0.9, 1.5)), { shadow: false, color: (_, i) => tc[i % 4] });
        MC.FX.noAO.add(m);
      } else inst(tg, MC.mat(0xffffff, 0.9), spots, ([x, z]) => mtx(x, W.ground(x, z), z, rr(0, 6), rr(0.8, 1.4), rr(0.8, 1.5), rr(0.8, 1.4)), { shadow: false, color: (_, i) => gcols[i % 4] });
    }

    // ---------- Finer street detail (mc-props.js, Medium and up) ----------
    if (W.props) W.props.street(B, scene, { inst, free });

    // ---------- Clouds ----------
    {
      const puffs = [];
      for (let c = 0; c < 34; c++) {
        const cx = rr(-1000, 1000), cz = rr(-1000, 700), cy = rr(170, 260), s = rr(18, 40);
        for (let k = 0; k < 5; k++) puffs.push([cx + rr(-1.4, 1.4) * s, cy + rr(-0.15, 0.25) * s, cz + rr(-0.8, 0.8) * s, s * rr(0.6, 1.1)]);
      }
      const cm = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xc8d4de, emissiveIntensity: 0.55, fog: false });
      const m = inst(new THREE.IcosahedronGeometry(1, 1), cm, puffs, ([x, y, z, s]) => mtx(x, y, z, rr(0, 6), s * 1.5, s * 0.55, s), { shadow: false, receive: false });
      m.frustumCulled = false; W.clouds = m;
    }
  };
})();
