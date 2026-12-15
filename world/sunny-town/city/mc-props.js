// Sunny Town city: finer street and building detail for Medium, High and Ultra (Low keeps the simple shapes).
// Proper street lamps and traffic signals, bins and hydrants, street-name signs at every junction, bollards,
// drain grates, painted lane arrows, shop fronts on the ground floors, cornices and ledges, rooftop water tanks,
// stair houses, satellite dishes, billboards and a helipad. All joined into the shared batches or instanced.
(function () {
  const MC = window.MC, THREE = MC.THREE, Q = MC.Q, W = MC.W;
  // Own seeded random numbers, so adding detail never shifts the shared MC.rand sequence (the world layout stays the same on every tier).
  let lseed = 9137; const lrand = () => { lseed = (lseed * 1664525 + 1013904223) >>> 0; return lseed / 4294967296; };
  const rr = (a, b) => a + lrand() * (b - a), pick = arr => arr[Math.floor(lrand() * arr.length)];
  if (!(Q.detail >= 1)) return;
  const R = W.props = {};
  const M4 = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => MC.mtx(x, y, z, ry, sx, sy, sz, rx, rz);
  const LITE = Q.detail < 2;   // Medium: fewer round segments (phones)
  const cyl = (r0, r1, h, seg = 10) => new THREE.CylinderGeometry(r1, r0, h, LITE ? Math.max(5, Math.round(seg * 0.6)) : seg);

  // ---------- Street lamp: base plinth, tapered pole, curved arm, cobra head with a glowing lens ----------
  R.lamp = (() => {
    const pole = MC.mergeGeos([cyl(0.2, 0.2, 0.5, 12), cyl(0.15, 0.13, 0.12, 12), cyl(0.11, 0.065, 5.6, 10), cyl(0.09, 0.09, 0.08, 10), cyl(0.075, 0.075, 0.1, 10)],
      [M4(0, 0.25, 0), M4(0, 0.56, 0), M4(0, 3.3, 0), M4(0, 1.2, 0), M4(0, 6.05, 0)]);
    // Arm: a quarter circle out from the pole top, then the head housing.
    const parts = [], mats = [];
    for (let i = 0; i < 8; i++) {
      const a0 = i / 8 * Math.PI / 2, a1 = (i + 1) / 8 * Math.PI / 2, r = 0.55;
      const p0 = new THREE.Vector3(0, 5.55 + Math.sin(a0) * r, -(1 - Math.cos(a0)) * r), p1 = new THREE.Vector3(0, 5.55 + Math.sin(a1) * r, -(1 - Math.cos(a1)) * r);
      const d = p1.clone().sub(p0), g = cyl(0.045, 0.045, d.length(), 6);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
      parts.push(g); mats.push(new THREE.Matrix4().compose(p0.clone().add(d.multiplyScalar(0.5)), q, new THREE.Vector3(1, 1, 1)));
    }
    parts.push(cyl(0.045, 0.045, 0.75, 6)); mats.push(M4(0, 6.1, -0.92, 0, 1, 1, 1, Math.PI / 2));
    // Head: a slim rounded housing.
    const head = new THREE.SphereGeometry(0.5, LITE ? 10 : 16, LITE ? 5 : 8, 0, Math.PI * 2, 0, Math.PI / 2); parts.push(head); mats.push(M4(0, 5.97, -1.2, 0, 0.45, 0.22, 0.85));
    parts.push(cyl(0.22, 0.22, 0.05, 16)); mats.push(M4(0, 5.96, -1.2, 0, 1, 1, 1.85));
    const arm = MC.mergeGeos(parts, mats);
    const lens = MC.mergeGeos([new THREE.CircleGeometry(0.19, 16).rotateX(Math.PI / 2)], [M4(0, 5.93, -1.2, 0, 1, 1, 1.9)]);
    return { pole, arm, lens };
  })();

  // ---------- Traffic signal head: housing with sun visors and a back plate ----------
  R.signalHead = (() => {
    const parts = [new THREE.BoxGeometry(0.34, 0.75, 0.34)], mats = [M4(0, 0, 0)];
    // Visors over each lamp on all four faces.
    for (const dy of [0.22, -0.22]) for (let f = 0; f < 4; f++) {
      const ry = f * Math.PI / 2, v = new THREE.CylinderGeometry(0.13, 0.13, 0.16, 10, 1, true, 0, Math.PI);
      parts.push(v); mats.push(new THREE.Matrix4().makeRotationY(ry).multiply(M4(0, dy + 0.02, 0.25, 0, 1, 1, 1, Math.PI / 2)));
    }
    parts.push(new THREE.BoxGeometry(0.42, 0.06, 0.42)); mats.push(M4(0, 0.4, 0));
    return MC.mergeGeos(parts, mats);
  })();
  R.signalPole = MC.mergeGeos([cyl(0.14, 0.14, 0.3, 10), cyl(0.09, 0.07, 3.75, 10), new THREE.BoxGeometry(0.16, 0.22, 0.1)], [M4(0, 0.15, 0), M4(0, 2.0, 0), M4(0, 1.15, 0.1)]);

  // ---------- Bin and hydrant ----------
  R.bin = MC.mergeGeos([cyl(0.25, 0.28, 0.85, 14), cyl(0.3, 0.3, 0.06, 14), new THREE.SphereGeometry(0.3, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), cyl(0.05, 0.05, 0.05, 8)],
    [M4(0, 0.425, 0), M4(0, 0.88, 0), M4(0, 0.9, 0, 0, 1, 0.35, 1), M4(0, 1.0, 0)]);
  R.hydrant = MC.mergeGeos([cyl(0.18, 0.18, 0.08, 12), cyl(0.13, 0.12, 0.55, 12), new THREE.SphereGeometry(0.13, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), cyl(0.06, 0.06, 0.12, 8), cyl(0.055, 0.055, 0.14, 8), cyl(0.055, 0.055, 0.14, 8), cyl(0.03, 0.03, 0.05, 6)],
    [M4(0, 0.04, 0), M4(0, 0.35, 0), M4(0, 0.62, 0), M4(0, 0.77, 0), M4(0.15, 0.42, 0, 0, 1, 1, 1, 0, Math.PI / 2), M4(-0.15, 0.42, 0, 0, 1, 1, 1, 0, Math.PI / 2), M4(0, 0.42, 0.15, 0, 1, 1, 1, Math.PI / 2)]);
  R.bollard = MC.mergeGeos([cyl(0.1, 0.09, 0.9, 10), new THREE.SphereGeometry(0.095, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.TorusGeometry(0.095, 0.015, 4, 12)],
    [M4(0, 0.45, 0), M4(0, 0.9, 0), M4(0, 0.75, 0, 0, 1, 1, 1, Math.PI / 2)]);

  // ---------- Textures: street-name atlas, drain grate, lane arrow, shop fronts, billboard ads ----------
  const NAMES = { x: ["Harbour Rd", "Maple Ave", "Station St", "Central Ave", "Park Lane", "River Rd", "Sunset Blvd"], z: ["Airport Way", "King St", "Market St", "Garden Rd", "Ocean Ave", "Beach Rd"] };
  R.names = NAMES;
  const nameTex = (() => {
    const all = [...NAMES.x, ...NAMES.z], [c, g] = MC.canvas(512, 32 * 16);
    all.forEach((n, i) => {
      const y = i * 32; g.fillStyle = "#0b6b3a"; g.fillRect(0, y, 512, 32); g.strokeStyle = "#f1f3f5"; g.lineWidth = 2; g.strokeRect(3, y + 3, 506, 26);
      g.fillStyle = "#fff"; g.font = "bold 22px Arial"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(n.toUpperCase(), 256, y + 17);
    });
    const t = MC.tex(c, false); t.anisotropy = 8; return { t, rows: 16, index: n => all.indexOf(n) };
  })();
  R.nameMat = new THREE.MeshStandardMaterial({ map: nameTex.t, roughness: 0.45, metalness: 0.2 });
  // A sign blade: a thin box whose two big faces show row `row` of the atlas.
  R.nameBlade = function (row) {
    const g = new THREE.BoxGeometry(1.6, 0.26, 0.03), uv = g.attributes.uv, v0 = 1 - (row + 1) / nameTex.rows, v1 = 1 - row / nameTex.rows;
    for (let i = 0; i < uv.count; i++) { const f = Math.floor(i / 4); if (f === 4 || f === 5) uv.setXY(i, f === 5 ? 1 - uv.getX(i) : uv.getX(i), v0 + uv.getY(i) * (v1 - v0)); else uv.setXY(i, 0.01, v0 + 0.5 / 512); }
    return g;
  };
  R.nameIndex = nameTex.index;
  R.grateMat = (() => {
    const [c, g] = MC.canvas(64, 32); g.fillStyle = "#1c1d1f"; g.fillRect(0, 0, 64, 32); g.fillStyle = "#4a4c50";
    for (let x = 3; x < 64; x += 6) g.fillRect(x, 3, 3, 26); g.strokeStyle = "#5b5e62"; g.lineWidth = 2; g.strokeRect(1, 1, 62, 30);
    return new THREE.MeshStandardMaterial({ map: MC.tex(c, false), roughness: 0.5, metalness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
  })();
  R.arrowMat = (() => {
    const [c, g] = MC.canvas(64, 256); g.fillStyle = "#ebe7dc";
    g.beginPath(); g.moveTo(32, 0); g.lineTo(60, 70); g.lineTo(40, 70); g.lineTo(40, 256); g.lineTo(24, 256); g.lineTo(24, 70); g.lineTo(4, 70); g.closePath(); g.fill();
    return new THREE.MeshStandardMaterial({ map: MC.tex(c, false), transparent: true, alphaTest: 0.5, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
  })();
  // Shop fronts: 4 shops side by side (each 8 m wide, 4.2 m tall). Night version lights the windows.
  R.shopTex = (() => {
    const W2 = 2048, H2 = 256, [c, g] = MC.canvas(W2, H2), [lc, lg] = MC.canvas(W2, H2);
    lg.fillStyle = "#000"; lg.fillRect(0, 0, W2, H2);
    const shops = [["CAFE", "#6b3e26", "#f4e4c1"], ["BOOKS", "#1d3557", "#f1faee"], ["FLOWERS", "#2d6a4f", "#fefae0"], ["BAKERY", "#9c4221", "#fff3e0"], ["PHARMACY", "#1b4965", "#e0fbfc"], ["SHOES", "#3c096c", "#f8f0fb"], ["MARKET", "#bc4749", "#f2e8cf"], ["GALLERY", "#22223b", "#f2e9e4"]];
    const pick4 = [0, 1, 2, 3].map(i => shops[(i * 3 + 1) % shops.length]);
    pick4.forEach(([name, col, txt], s) => {
      const x0 = s * 512;
      // Stone surround and pillars.
      g.fillStyle = "#cfc8bb"; g.fillRect(x0, 0, 512, H2);
      g.fillStyle = col; g.fillRect(x0 + 10, 8, 492, 52);   // sign band
      g.fillStyle = txt; g.font = "bold 34px Georgia"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(name, x0 + 256, 35);
      // Windows and door.
      const win = (x, w) => {
        const gr = g.createLinearGradient(0, 70, 0, 250); gr.addColorStop(0, "#2e3d47"); gr.addColorStop(1, "#141b21"); g.fillStyle = gr; g.fillRect(x, 70, w, 178);
        // Goods on shelves inside.
        // Shelves and goods inside (muted, small), a counter and a hanging lamp.
        for (let r = 0; r < 3; r++) {
          g.fillStyle = "rgba(120,110,95,.5)"; g.fillRect(x + 4, 132 + r * 38, w - 8, 3);
          for (let k = 0; k < w / 11; k++) { if ((k * 7 + r * 3 + s) % 5 === 0) continue; g.fillStyle = `hsla(${(k * 37 + s * 70 + r * 23) % 360},28%,${34 + (k % 3) * 7}%,.85)`; const hh = 8 + ((k * 13 + r) % 4) * 3; g.fillRect(x + 6 + k * 11, 132 + r * 38 - hh, 8, hh); }
        }
        g.fillStyle = "rgba(90,70,55,.7)"; g.fillRect(x + w * 0.55, 214, w * 0.4, 30);
        g.fillStyle = "rgba(255,255,255,.12)"; g.beginPath(); g.moveTo(x + w * 0.1, 248); g.lineTo(x + w * 0.45, 70); g.lineTo(x + w * 0.6, 70); g.lineTo(x + w * 0.25, 248); g.fill();
        g.fillStyle = "#3a3f44"; g.fillRect(x - 3, 68, w + 6, 4); g.fillRect(x - 3, 244, w + 6, 6);
        // Night: the same shop interior, lit warm from above, so shelves and goods stay visible.
        lg.drawImage(c, x, 70, w, 178, x, 70, w, 178);
        lg.globalCompositeOperation = "screen";
        const lgr = lg.createLinearGradient(0, 70, 0, 248); lgr.addColorStop(0, "rgba(255,214,150,.55)"); lgr.addColorStop(1, "rgba(150,105,60,.25)");
        lg.fillStyle = lgr; lg.fillRect(x, 70, w, 178); lg.globalCompositeOperation = "source-over";
        lg.fillStyle = "#000"; lg.fillRect(x - 3, 68, w + 6, 4); lg.fillRect(x - 3, 244, w + 6, 6);
      };
      win(x0 + 24, 180); win(x0 + 320, 168);
      g.fillStyle = "#2b2f33"; g.fillRect(x0 + 216, 70, 92, 186); g.fillStyle = "#3d5466"; g.fillRect(x0 + 224, 80, 76, 170); g.fillStyle = "#d4af37"; g.fillRect(x0 + 288, 160, 5, 26);
      lg.fillStyle = "#8a7454"; lg.fillRect(x0 + 224, 80, 76, 170);
      lg.fillStyle = col; lg.fillRect(x0 + 10, 8, 492, 52); lg.fillStyle = "#fff8e0"; lg.font = "bold 34px Georgia"; lg.textAlign = "center"; lg.textBaseline = "middle"; lg.fillText(name, x0 + 256, 35);
    });
    return { map: MC.tex(c), lit: MC.tex(lc) };
  })();
  R.shopMat = new THREE.MeshStandardMaterial({ map: R.shopTex.map, emissiveMap: R.shopTex.lit, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.35, metalness: 0.15 });
  W.nightMats = W.nightMats || [];
  // Billboard posters: bright abstract adverts (no real brands).
  R.adMat = (() => {
    const [c, g] = MC.canvas(1024, 256);
    const ads = [["#ff006e", "#ffbe0b", "SUNNY COLA"], ["#3a86ff", "#8338ec", "FLY SUNNY AIR"], ["#06d6a0", "#118ab2", "CITY FM 98.5"], ["#ef476f", "#ffd166", "BIG SALE"]];
    ads.forEach(([a, b, t], i) => {
      const gr = g.createLinearGradient(i * 256, 0, i * 256 + 256, 256); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(i * 256, 0, 256, 256);
      g.fillStyle = "rgba(255,255,255,.25)"; g.beginPath(); g.arc(i * 256 + 200, 70, 60, 0, 7); g.fill();
      g.fillStyle = "#fff"; g.font = "bold 34px Arial"; g.textAlign = "center"; g.fillText(t, i * 256 + 128, 150);
    });
    const t = MC.tex(c, false);
    return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.4 });
  })();

  // ---------- Building extras, called by building() in mc-world.js ----------
  const trimM = MC.T.concreteN ? MC.texMat(MC.T.concrete, 0.8, 0, { color: 0xe9e4da }) : MC.mat(0xe3ded4, 0.8);
  const metalM = MC.mat(0x8d949b, 0.45, 0.75), darkM = MC.mat(0x2f3439, 0.6, 0.4), tankM = MC.mat(0x8a6a4a, 0.85), dishM = MC.mat(0xe9ecef, 0.4, 0.3);
  // Shop fronts on the street sides of ground floors, a band above them and a cornice under the roof line.
  R.buildingExtras = function (B, x, z, w, d, h, kind, y0, opts) {
    if (opts.noClutter && h < 8) return;
    const ground = y0 <= W.PLAZA + 0.01;
    const brickish = kind === "apartment" || kind === "brick" || kind === "office" || kind === "police";
    if (ground && h > 8 && !["warehouse", "hangar", "terminal", "police"].includes(kind) && !["gym", "fuel-shop", "kiosk", "police"].includes(opts.tag)) {
      for (const [ww, px, pz, ry] of [[w, x, z + d / 2 + 0.06, 0], [w, x, z - d / 2 - 0.06, Math.PI], [d, x + w / 2 + 0.06, z, Math.PI / 2], [d, x - w / 2 - 0.06, z, -Math.PI / 2]]) {
        if (ww < 6) continue;
        B.add("shopfront", R.shopMat, MC.wallGeo(ww, 4.2, 32, 4.2, Math.floor(rr(0, 4)) * 8), M4(px, y0 + 2.1 + 0.3, pz, ry));
      }
      // Ledge over the shop fronts.
      for (const [ww, dd, px, pz] of [[w + 0.5, 0.35, x, z + d / 2 + 0.12], [w + 0.5, 0.35, x, z - d / 2 - 0.12], [0.35, d + 0.5, x + w / 2 + 0.12, z], [0.35, d + 0.5, x - w / 2 - 0.12, z]])
        B.add("ledge", trimM, MC.boxGeo(ww, 0.28, dd, 2), M4(px, y0 + 4.75, pz));
    }
    if (brickish && h > 6) {
      // Cornice: a deeper moulding just under the parapet.
      for (const [ww, dd, px, pz] of [[w + 0.8, 0.5, x, z + d / 2 + 0.15], [w + 0.8, 0.5, x, z - d / 2 - 0.15], [0.5, d + 0.8, x + w / 2 + 0.15, z], [0.5, d + 0.8, x - w / 2 - 0.15, z]])
        B.add("ledge", trimM, MC.boxGeo(ww, 0.45, dd, 2), M4(px, y0 + h - 0.3, pz));
      // Thin floor bands every two storeys (8 m) on the taller ones.
      if (Q.detail >= 2) for (let yy = 8.6; yy < h - 3; yy += 8)
        for (const [ww, dd, px, pz] of [[w + 0.2, 0.18, x, z + d / 2 + 0.06], [w + 0.2, 0.18, x, z - d / 2 - 0.06], [0.18, d + 0.2, x + w / 2 + 0.06, z], [0.18, d + 0.2, x - w / 2 - 0.06, z]])
          B.add("ledge", trimM, MC.boxGeo(ww, 0.14, dd, 2), M4(px, y0 + yy, pz));
    }
    // Roof: stair house, water tank on legs (older blocks), dishes and vents.
    if (!opts.noClutter && h > 8) {
      const top = y0 + h;
      if (w > 10 && d > 10) {
        const sx = x + rr(-w / 4, w / 4), sz = z + rr(-d / 4, d / 4);
        B.add("roof-house", trimM, MC.boxGeo(3.2, 2.8, 3.6, 2), M4(sx, top + 1.4, sz));
        B.add("roof-door", darkM, new THREE.BoxGeometry(1, 2, 0.06), M4(sx, top + 1.0, sz + 1.82));
        B.add("roof-cap", metalM, new THREE.BoxGeometry(3.4, 0.15, 3.8), M4(sx, top + 2.85, sz));
        W.solids.push({ x: sx, z: sz, w: 3.6, d: 4, y0: top, h: 3, tag: "roof-house" });
      }
      if ((kind === "apartment" || kind === "brick") && lrand() < 0.75) {
        const tx = x + rr(-w / 3, w / 3), tz = z + rr(-d / 3, d / 3);
        for (const [dx, dz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) B.add("tank-leg", metalM, cyl(0.06, 0.06, 2.2, 6), M4(tx + dx, top + 1.1, tz + dz));
        B.add("tank", tankM, cyl(1.35, 1.35, 2.6, 16), M4(tx, top + 3.5, tz));
        B.add("tank", tankM, new THREE.ConeGeometry(1.45, 0.9, 16), M4(tx, top + 5.25, tz));
        W.solids.push({ x: tx, z: tz, w: 3, d: 3, y0: top, h: 5.8, tag: "water-tank" });
        for (let k = 0; k < 4; k++) B.add("tank-band", metalM, new THREE.TorusGeometry(1.37, 0.03, 4, 18), M4(tx, top + 2.4 + k * 0.7, tz, 0, 1, 1, 1, Math.PI / 2));
      }
      for (let i = 0; i < Math.round(w * d / 400); i++) {
        const dx = x + rr(-w / 2 + 1.5, w / 2 - 1.5), dz = z + rr(-d / 2 + 1.5, d / 2 - 1.5), r = rr(0, 6.28);
        if (lrand() < 0.5) {
          B.add("dish", dishM, new THREE.SphereGeometry(0.55, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2.6), M4(dx, top + 0.95, dz, r, 1, 1, 1, -1.0));
          B.add("dish-pole", metalM, cyl(0.04, 0.04, 0.9, 6), M4(dx, top + 0.45, dz));
        } else {
          B.add("vent", metalM, cyl(0.25, 0.25, 0.9, 10), M4(dx, top + 0.45, dz));
          B.add("vent", metalM, new THREE.ConeGeometry(0.4, 0.3, 10), M4(dx, top + 1.05, dz));
        }
      }
    }
  };


  // ---------- Beach: wet sand at the water line, plank walkways, showers, a better lifeguard tower ----------
  R.beach = function (B, scene) {
    const SH = W.SHORE, mtx = MC.mtx;
    {
      // Wet band: darker and shinier sand for the last 7 m before the water, fading out up the beach.
      const g = new THREE.PlaneGeometry(1400, 9, 280, 6); g.rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) + SH - 4; p.setY(i, W.ground(x, Math.max(z, W.BEACH)) + 0.012); }
      g.computeVertexNormals();
      const [c, gg] = MC.canvas(4, 64), gr = gg.createLinearGradient(0, 0, 0, 64);
      // alphaMap reads the green channel, so the fade is drawn in opaque grey levels (not canvas alpha).
      gr.addColorStop(0, "#000"); gr.addColorStop(0.4, "#6e6e6e"); gr.addColorStop(1, "#b4b4b4");
      gg.fillStyle = gr; gg.fillRect(0, 0, 4, 64);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x7d6849, roughness: 0.25, metalness: 0, alphaMap: MC.tex(c, false), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
      m.position.set(0, 0, SH - 4); m.receiveShadow = true; m.renderOrder = 1; scene.add(m);
    }
    // Plank walkways from the promenade down the sand.
    const [pc, pg] = MC.canvas(64, 256);
    for (let y = 0; y < 256; y += 16) { const v = 0.85 + Math.random() * 0.2; pg.fillStyle = `rgb(${158 * v | 0},${118 * v | 0},${78 * v | 0})`; pg.fillRect(0, y, 64, 14); pg.fillStyle = "rgba(60,40,20,.5)"; pg.fillRect(0, y + 14, 64, 2); pg.fillStyle = "#3a2a1a"; pg.fillRect(6, y + 5, 2, 2); pg.fillRect(56, y + 5, 2, 2); }
    const plank = new THREE.MeshStandardMaterial({ map: MC.tex(pc), roughness: 0.85 });
    for (const b of W.blocks.filter(b => b.type === "beachfront")) {
      const x = b.cx + 22, z0 = W.BEACH + 1, z1 = SH - 9, len = z1 - z0;
      if (W.hits(x, (z0 + z1) / 2, 1.2)) continue;
      const g = new THREE.BoxGeometry(2, 0.06, len, 1, 1, 12), pp = g.attributes.position;
      for (let i = 0; i < pp.count; i++) pp.setY(i, pp.getY(i) + W.ground(x, (z0 + z1) / 2 + pp.getZ(i)) + 0.03);
      g.computeVertexNormals(); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len / 4);
      B.add("plank", plank, g, mtx(x, 0, (z0 + z1) / 2));
      // A shower post at the top of each walkway.
      const sx = x + 2.2, sz = W.BEACH + 3, sg = W.ground(sx, sz);
      B.add("shower", metalM, cyl(0.06, 0.06, 2.4, 8), mtx(sx, sg + 1.2, sz));
      B.add("shower", metalM, cyl(0.03, 0.03, 0.5, 6), mtx(sx, sg + 2.35, sz + 0.22, 0, 1, 1, 1, Math.PI / 2));
      B.add("shower", metalM, new THREE.ConeGeometry(0.12, 0.12, 10), mtx(sx, sg + 2.3, sz + 0.45, 0, 1, 1, 1, Math.PI));
      B.add("shower-tray", trimM, new THREE.BoxGeometry(1.2, 0.08, 1.2), mtx(sx, sg + 0.04, sz));
      W.addCircle(sx, sz, 0.12, 2.5, "shower");
    }
    // Lifeguard tower: stairs, railing round the platform, a flag.
    const lx = 30, lz = 188, lg = W.ground(lx, lz), wood = MC.mat(0xb08050, 0.8), white = MC.mat(0xf1f3f5, 0.6);
    for (let k = 0; k < 7; k++) B.add("lifeguard", wood, new THREE.BoxGeometry(0.9, 0.06, 0.3), mtx(lx, lg + 0.4 + k * 0.42, lz - 3.3 + k * 0.3));
    for (const sx of [-0.47, 0.47]) B.add("lifeguard", wood, new THREE.BoxGeometry(0.08, 0.08, 3.6), mtx(lx + sx, lg + 1.6, lz - 2.35, 0, 1, 1, 1, -0.95));
    W.addBox(lx - 0.5, lx + 0.5, lz - 3.6, lz - 1.3, 3, "lifeguard-stairs");
    for (const [dx, dz, w2, d2] of [[0, -1.5, 3, 0.06], [0, 1.5, 3, 0.06], [-1.5, 0, 0.06, 3], [1.5, 0, 0.06, 3]]) B.add("lifeguard", white, new THREE.BoxGeometry(w2, 0.06, d2), mtx(lx + dx, lg + 3.7, lz + dz));
    B.add("flag-pole", metalM, cyl(0.03, 0.03, 3, 6), mtx(lx + 1.4, lg + 6, lz + 1.4));
    const [fc, fg] = MC.canvas(32, 32); fg.fillStyle = "#e03131"; fg.fillRect(0, 0, 32, 16); fg.fillStyle = "#ffd43b"; fg.fillRect(0, 16, 32, 16);
    B.add("flag", new THREE.MeshStandardMaterial({ map: MC.tex(fc, false), side: THREE.DoubleSide, roughness: 0.8 }), new THREE.PlaneGeometry(1, 0.7), mtx(lx + 1.9, lg + 7.1, lz + 1.4));
  };

  // ---------- Airport: runway numbers, touchdown bars, stand lines, windsock, radar ----------
  R.airport = function (B, scene) {
    const RW = W.RW, mtx = MC.mtx, white = MC.mat(0xf1f3f5, 0.7), yellow = MC.mat(0xf2c200, 0.7);
    const num = (txt) => { const [c, g] = MC.canvas(128, 256); g.fillStyle = "#f1f3f5"; g.font = "bold 150px Arial"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(txt, 64, 140); return new THREE.MeshStandardMaterial({ map: MC.tex(c, false), transparent: true, alphaTest: 0.5, roughness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }); };
    B.add("rw-num-09", num("09"), MC.floorGeo(7, 14, 1).scale(1, 1, 1), mtx(-200, 0.05, RW, -Math.PI / 2));
    B.add("rw-num-27", num("27"), MC.floorGeo(7, 14, 1), mtx(200, 0.05, RW, Math.PI / 2));
    for (const sgn of [-1, 1]) for (const dx of [40, 70, 100]) for (const dz of [-6, -3.8, 3.8, 6]) B.add("runway-mark", white, MC.floorGeo(14, 1.2, 9), mtx(sgn * (225 - dx), 0.046, RW + dz));
    // Flush threshold lights: green at the west (landing) end, red at the far end.
    const lightG = new THREE.CylinderGeometry(0.18, 0.18, 0.03, 10);
    for (let dz = -14; dz <= 14; dz += 2) {
      B.add("thr-green", MC.mat(0x2bd96b, 0.3, 0, { emissive: 0x2bd96b, emissiveIntensity: 1.4 }), lightG, mtx(-231, 0.05, RW + dz));
      B.add("thr-red", MC.mat(0xff3b30, 0.3, 0, { emissive: 0xff3b30, emissiveIntensity: 1.4 }), lightG, mtx(231, 0.05, RW + dz));
    }
    // Yellow lead-in lines and stop bars at the two plane stands.
    for (const [x, z] of W.planeStands) {
      B.add("stand-line", yellow, MC.floorGeo(0.35, 34, 6), mtx(x, 0.047, z - 10));
      B.add("stand-line", yellow, MC.floorGeo(4, 0.5, 6), mtx(x, 0.047, z + 6.5));
    }
    // Windsock east of the hangars.
    const wx = 214, wz = -186;
    B.add("windsock-pole", MC.mat(0xdee2e6, 0.4, 0.7), cyl(0.07, 0.05, 6.5, 8), mtx(wx, 3.25, wz));
    const [sc, sg] = MC.canvas(128, 16); for (let i = 0; i < 5; i++) { sg.fillStyle = i % 2 ? "#f8f9fa" : "#ff6b00"; sg.fillRect(i * 25.6, 0, 25.6, 16); }
    const sock = new THREE.CylinderGeometry(0.22, 0.42, 2.6, 12, 1, true); sock.rotateZ(Math.PI / 2 - 0.25);
    const suv = sock.attributes.uv; for (let i = 0; i < suv.count; i++) suv.setXY(i, suv.getY(i), suv.getX(i));
    B.add("windsock", new THREE.MeshStandardMaterial({ map: MC.tex(sc, false), side: THREE.DoubleSide, roughness: 0.8 }), sock, mtx(wx + 1.3, 6.2, wz, 0.6));
    W.addCircle(wx, wz, 0.15, 7, "windsock");
    // Radar on the control tower roof, turning slowly.
    const radar = new THREE.Group();
    radar.add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 0.12), MC.mat(0xe9ecef, 0.5, 0.3)));
    const post = new THREE.Mesh(cyl(0.12, 0.12, 0.6, 8), metalM); post.position.y = -0.4; radar.add(post);
    radar.position.set(-30, 35.4, -170); scene.add(radar);
    W.solids.push({ x: -30, z: -170, w: 2.6, d: 2.6, y0: 35, h: 0.8, tag: "radar" });
    R.radar = radar;
  };
  R.update = function (t) { if (R.radar) R.radar.rotation.y = t * 0.9; };

  // ---------- Farms between the wall and the hills (seen from roofs, towers and planes) ----------
  R.farms = function (B, scene) {
    const types = [["#c9a54a", "#b08a35", 1], ["#5b3d28", "#4a311f", 0], ["#5d8f3a", "#3f6b28", 1], ["#8f9e4f", "#76863c", 1], ["#9b7bb5", "#6e8a4a", 1]];
    const mats = types.map(([a, b, rows]) => {
      const [c, g] = MC.canvas(128, 128); g.fillStyle = a; g.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y += 8) { g.fillStyle = b; g.fillRect(0, y, 128, rows ? 3 : 4); }
      MC.noise(g, 128, 128, ["rgba(0,0,0,.08)", "rgba(255,255,255,.06)"], 900, 2);
      return new THREE.MeshStandardMaterial({ map: MC.tex(c), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 });
    });
    const fields = [];
    // The whole field and its hedge ring (1.4 m thick, 1 m out) must stay at least 10 m outside the wall: fields and
    // hedges have no collision, so a field that pokes into the airport lets cars drive into the hedges and sink.
    const KEEP = W.LIMIT + 10, inTown = (x, z, w, d) => Math.abs(x) - w / 2 - 2 < KEEP && z + d / 2 + 2 > -KEEP;
    const inHill = (x, z) => (W.hills || []).some(h => ((x - h.x) / h.sx) ** 2 + ((z - h.z) / h.sz) ** 2 < 1.1);
    for (let i = 0, tries = 0; fields.length < 46 && tries < 900; tries++) {
      const a = Math.PI * (0.92 + lrand() * 1.16), r = rr(275, 560), x = Math.cos(a) * r * 1.15, z = Math.sin(a) * r;
      const w = rr(40, 90), d = rr(30, 70);
      if (z + d / 2 > 150 || inTown(x, z, w, d) || inHill(x, z) || inHill(x - w / 2, z) || inHill(x + w / 2, z)) continue;
      if (fields.some(f => Math.abs(f.x - x) < (f.w + w) / 2 + 4 && Math.abs(f.z - z) < (f.d + d) / 2 + 4)) continue;
      fields.push({ x, z, w, d, t: i++ % types.length, ry: lrand() < 0.5 ? 0 : Math.PI / 2 });
    }
    const hedge = W.flora ? W.flora.hedgeMat : MC.mat(0x2f6b2f, 0.95);
    for (const f of fields) {
      B.add("field-" + f.t, mats[f.t], MC.floorGeo(f.w, f.d, 16).rotateY(f.ry === 0 ? 0 : 0), MC.mtx(f.x, 0.05, f.z));
      for (const [ww, dd, px, pz] of [[f.w + 2, 1.4, f.x, f.z - f.d / 2 - 1], [f.w + 2, 1.4, f.x, f.z + f.d / 2 + 1], [1.4, f.d, f.x - f.w / 2 - 1, f.z], [1.4, f.d, f.x + f.w / 2 + 1, f.z]])
        B.add("field-hedge", hedge, MC.boxGeo(ww, 1.2, dd, 2), MC.mtx(px, 0.6, pz));
    }
    // A few farmyards: red barn with a gable roof, a silo and hay bales.
    const red = MC.mat(0x9b2c2c, 0.85), roofM = MC.mat(0x4a4e52, 0.6, 0.4), siloM = MC.mat(0xc8ccd0, 0.4, 0.6), hay = MC.mat(0xd9b76a, 0.95);
    fields.filter((_, i) => i % 6 === 0).forEach(f => {
      const bx = f.x + f.w / 2 + 12, bz = f.z;
      if (inHill(bx, bz) || inTown(bx + 5, bz, 30, 14)) return;   // barn + silo footprint
      B.add("barn", red, MC.boxGeo(14, 7, 10, 4), MC.mtx(bx, 3.5, bz));
      const roof = new THREE.CylinderGeometry(7.6, 7.6, 14.6, 3, 1); roof.rotateZ(Math.PI / 2); roof.scale(1, 0.45, 0.72);
      B.add("barn-roof", roofM, roof, MC.mtx(bx, 7 + 1.6, bz));
      B.add("barn-door", MC.mat(0xf1f3f5, 0.7), new THREE.BoxGeometry(4, 4.4, 0.1), MC.mtx(bx, 2.2, bz + 5.02));
      B.add("silo", siloM, cyl(2.4, 2.4, 12, 16), MC.mtx(bx + 10, 6, bz - 2));
      B.add("silo", siloM, new THREE.SphereGeometry(2.4, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), MC.mtx(bx + 10, 12, bz - 2));
      for (let k = 0; k < 6; k++) B.add("hay", hay, cyl(0.8, 0.8, 1.3, 12), MC.mtx(f.x + rr(-f.w / 3, f.w / 3), 0.8, f.z + rr(-f.d / 3, f.d / 3), rr(0, 3), 1, 1, 1, Math.PI / 2));
    });
  };

  // ---------- Street extras (called from mc-details.js) ----------
  R.street = function (B, scene, api) {
    const PLAZA = W.PLAZA, mtx = MC.mtx, inst = api.inst, free = api.free;
    // Street-name signs on the north-east signal pole of each junction (two blades, one for each road).
    const XR = W.XR, ZR = W.ZR;
    for (const [i, x] of XR.entries()) for (const [j, z] of ZR.entries()) {
      const px = x + W.ROAD / 2 + 1.0, pz = z - W.ROAD / 2 - 1.0;
      if (!W.blockAt(px, pz)) continue;
      const nz = R.nameIndex(NAMES.z[j] || NAMES.z[0]), nx = R.nameIndex(NAMES.x[i] || NAMES.x[0]);
      B.add("street-name", R.nameMat, R.nameBlade(nz), mtx(px + 0.85, 3.65, pz, 0));
      B.add("street-name", R.nameMat, R.nameBlade(nx), mtx(px, 3.35, pz - 0.85, Math.PI / 2));
    }
    // Bollards on the corners of every block (keep cars off the pavement corners).
    const bol = [];
    for (const b of W.blocks) for (const [cx, cz] of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]])
      for (const [ox, oz] of [[1.2, 0.6], [0.6, 1.2]]) {
        const x = cx + (cx === b.x0 ? ox : -ox), z = cz + (cz === b.z0 ? oz : -oz);
        if (free(x, z, 0.25)) { bol.push([x, z]); W.addCircle(x, z, 0.12, 1, "bollard"); }
      }
    inst(R.bollard, MC.mat(0x2b2f33, 0.5, 0.6), bol, ([x, z]) => mtx(x, PLAZA, z), { shadow: false });
    // Drain grates along the kerbs just before each junction.
    for (const x of XR) for (const z of ZR) for (const [dx, dz, ry] of [[W.ROAD / 2 - 0.45, -W.ROAD / 2 - 3, 0], [-W.ROAD / 2 + 0.45, W.ROAD / 2 + 3, 0], [-W.ROAD / 2 - 3, -W.ROAD / 2 + 0.45, Math.PI / 2], [W.ROAD / 2 + 3, W.ROAD / 2 - 0.45, Math.PI / 2]]) {
      const gx = x + dx, gz = z + dz;
      if (Math.abs(gx) > 248 || gz < -149 || gz > 168) continue;
      B.add("grate", R.grateMat, MC.floorGeo(0.5, 0.9, 1).rotateY(ry).scale(1, 1, 1), mtx(gx, 0.035, gz));
    }
    // Lane arrows painted before the junctions (left-hand traffic: the near lane is on the left).
    for (const x of XR) for (const z of ZR) {
      const H = W.ROAD / 2 + 6;
      const put = (px, pz, ry) => { if (Math.abs(px) < 249 && pz > -150 && pz < 166) B.add("lane-arrow", R.arrowMat, MC.floorGeo(0.9, 3.2, 1), mtx(px, 0.036, pz, ry)); };
      if (z > ZR[0]) put(x + W.ROAD / 4, z - H, Math.PI);
      if (z < ZR[ZR.length - 1]) put(x - W.ROAD / 4, z + H, 0);
      if (x > XR[0]) put(x - H, z - W.ROAD / 4, -Math.PI / 2);
      if (x < XR[XR.length - 1]) put(x + H, z + W.ROAD / 4, Math.PI / 2);
    }
    // Billboards on a few low roofs, lit at night.
    let n = 0;
    for (const f of W.footprints) {
      if (n >= 9 || f.w < 14 || lrand() < 0.55) continue;
      const top = (W.solids.find(s => Math.abs(s.x - f.x) < 0.01 && Math.abs(s.z - f.z) < 0.01) || {}).h;
      if (!top || top > 40) continue;
      const by = f.z + f.d / 2 - 0.75;
      // Never through a stair house or water tank on the same roof.
      if (W.solids.some(s => (s.tag === "roof-house" || s.tag === "water-tank") && Math.abs(s.x - f.x) < 4.7 + s.w / 2 && Math.abs(s.z - by) < 0.4 + s.d / 2)) continue;
      const y = f.y0 + top - 1 + 0.2, k = n % 4;
      W.solids.push({ x: f.x, z: by, w: 9.4, d: 0.6, y0: y - 0.2, h: 4.4, tag: "billboard" });
      const g = new THREE.PlaneGeometry(9, 3); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (k + uv.getX(i)) / 4);
      B.add("billboard", R.adMat, g, mtx(f.x, y + 2.6, f.z + f.d / 2 - 0.6));
      B.add("billboard-back", darkM, new THREE.BoxGeometry(9.3, 3.3, 0.2), mtx(f.x, y + 2.6, f.z + f.d / 2 - 0.75));
      for (const dx of [-3.5, 3.5]) B.add("billboard-leg", metalM, new THREE.BoxGeometry(0.15, 1.3, 0.15), mtx(f.x + dx, y + 0.6, f.z + f.d / 2 - 0.8));
      n++;
    }
    R.beach(B, scene); R.airport(B, scene); R.farms(B, scene);
    // Helipad on the tallest tower that has no antenna mast.
    const t = (W.towers || []).filter(o => o.h <= 70).sort((a, b) => b.h - a.h)[0];
    if (t) {
      const [c, g] = MC.canvas(256, 256);
      g.fillStyle = "#3b3f44"; g.fillRect(0, 0, 256, 256); g.strokeStyle = "#f8f9fa"; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 100, 0, 7); g.stroke();
      g.fillStyle = "#ffd43b"; g.font = "bold 150px Arial"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("H", 128, 136);
      const pad = new THREE.Mesh(new THREE.CircleGeometry(Math.min(t.w, t.d) * 0.36, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: MC.tex(c, false), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }));
      pad.position.set(t.x, t.y + 0.03, t.z); scene.add(pad);
    }
  };
})();
