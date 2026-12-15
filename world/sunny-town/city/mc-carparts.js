// Sunny Town city: small helpers for the detailed vehicle bodies (used by mc-vehicles.js).
// - A tiny 5x7 pixel font built from flat quads, so number plates, the taxi sign and the police livery are
//   real readable letters that join the car's single vertex-coloured trim mesh (no textures, no extra draw calls).
// - A surface finder: rays against the car's own body shape, so lamps, panel gaps, handles and badges sit
//   exactly on the curved paint instead of floating in front of it or hiding inside it.
// - A collector that joins every exterior part into one geometry per material, built once per car type.
(function () {
  const MC = window.MC; if (!MC || !MC.THREE) return;
  const THREE = MC.THREE;

  // ---------- 5x7 pixel font (column bytes, bit 0 = top row) ----------
  const FONT = {
    "0": [0x3E, 0x51, 0x49, 0x45, 0x3E], "1": [0x00, 0x42, 0x7F, 0x40, 0x00], "2": [0x42, 0x61, 0x51, 0x49, 0x46],
    "3": [0x21, 0x41, 0x45, 0x4B, 0x31], "4": [0x18, 0x14, 0x12, 0x7F, 0x10], "5": [0x27, 0x45, 0x45, 0x45, 0x39],
    "6": [0x3C, 0x4A, 0x49, 0x49, 0x30], "7": [0x01, 0x71, 0x09, 0x05, 0x03], "8": [0x36, 0x49, 0x49, 0x49, 0x36],
    "9": [0x06, 0x49, 0x49, 0x29, 0x1E], A: [0x7E, 0x11, 0x11, 0x11, 0x7E], B: [0x7F, 0x49, 0x49, 0x49, 0x36],
    C: [0x3E, 0x41, 0x41, 0x41, 0x22], D: [0x7F, 0x41, 0x41, 0x22, 0x1C], E: [0x7F, 0x49, 0x49, 0x49, 0x41],
    F: [0x7F, 0x09, 0x09, 0x09, 0x01], G: [0x3E, 0x41, 0x49, 0x49, 0x7A], H: [0x7F, 0x08, 0x08, 0x08, 0x7F],
    I: [0x00, 0x41, 0x7F, 0x41, 0x00], J: [0x20, 0x40, 0x41, 0x3F, 0x01], K: [0x7F, 0x08, 0x14, 0x22, 0x41],
    L: [0x7F, 0x40, 0x40, 0x40, 0x40], M: [0x7F, 0x02, 0x0C, 0x02, 0x7F], N: [0x7F, 0x04, 0x08, 0x10, 0x7F],
    O: [0x3E, 0x41, 0x41, 0x41, 0x3E], P: [0x7F, 0x09, 0x09, 0x09, 0x06], R: [0x7F, 0x09, 0x19, 0x29, 0x46],
    S: [0x46, 0x49, 0x49, 0x49, 0x31], T: [0x01, 0x01, 0x7F, 0x01, 0x01], U: [0x3F, 0x40, 0x40, 0x40, 0x3F],
    V: [0x1F, 0x20, 0x40, 0x20, 0x1F], W: [0x3F, 0x40, 0x38, 0x40, 0x3F], X: [0x63, 0x14, 0x08, 0x14, 0x63],
    Y: [0x07, 0x08, 0x70, 0x08, 0x07], Z: [0x61, 0x51, 0x49, 0x45, 0x43], "-": [0x08, 0x08, 0x08, 0x08, 0x08],
  };
  // Text as flat quads in the XY plane facing +z, centred on the origin, reading along +x.
  // px = size of one font pixel in metres (a letter is 5 x 7 pixels, with 1 pixel between letters).
  const textCache = new Map();
  function textGeo(str, px) {
    const key = str + "|" + px;
    if (textCache.has(key)) return textCache.get(key);
    const pos = [], n = str.length, x0 = -(n * 6 - 1) * px / 2, y0 = 3.5 * px;
    for (let i = 0; i < n; i++) {
      const cols = FONT[str[i]]; if (!cols) continue;
      for (let c = 0; c < 5; c++) {
        // One quad for each vertical run of lit pixels in this column.
        let r = 0;
        while (r < 7) {
          if (!(cols[c] >> r & 1)) { r++; continue; }
          let e = r; while (e + 1 < 7 && (cols[c] >> (e + 1) & 1)) e++;
          const xa = x0 + (i * 6 + c) * px, xb = xa + px, ya = y0 - (e + 1) * px, yb = y0 - r * px;
          pos.push(xa, ya, 0, xb, ya, 0, xb, yb, 0, xa, ya, 0, xb, yb, 0, xa, yb, 0);
          r = e + 1;
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((v, i) => i % 3 === 2 ? 1 : 0), 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2));
    textCache.set(key, g); return g;
  }
  // A random Sunny Town plate, e.g. "ST27 KX48" (no I, O or Q, like real plates).
  const PL = "ABCDEFGHJKLMNPRSTUVWXYZ";
  function plateText() {
    const d = () => Math.floor(Math.random() * 10), l = () => PL[Math.floor(Math.random() * PL.length)];
    return `ST${d()}${d() || 1} ${l()}${l()}${d()}${d()}`;
  }

  // Rounded rectangle shape (w x h) centred on the origin, optionally with a rounded hole (a frame / bezel).
  function rrect(w, h, r, path = new THREE.Shape()) {
    const x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2);
    path.moveTo(x + r, y); path.lineTo(x + w - r, y); path.quadraticCurveTo(x + w, y, x + w, y + r);
    path.lineTo(x + w, y + h - r); path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    path.lineTo(x + r, y + h); path.quadraticCurveTo(x, y + h, x, y + h - r);
    path.lineTo(x, y + r); path.quadraticCurveTo(x, y, x + r, y);
    return path;
  }
  const shapeCache = new Map();
  // Flat-faced rounded block (depth along +z, front face at z = depth), cached by size.
  function plateGeo(w, h, r, depth, hole) {
    const key = [w, h, r, depth, hole && hole.join()].join("|");
    if (shapeCache.has(key)) return shapeCache.get(key);
    const s = rrect(w, h, r);
    if (hole) s.holes.push(rrect(hole[0], hole[1], hole[2], new THREE.Path()));
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 3 });
    shapeCache.set(key, g); return g;
  }

  // ---------- Surface finder ----------
  // Rays are cached by car type, so every car of a type after the first costs no ray casts at all.
  const surfCache = new Map();
  const ray = new THREE.Raycaster(), _o = new THREE.Vector3(), _d = new THREE.Vector3();
  // (The mesh should be double-sided so a triangle wound the wrong way still counts.)
  function surface(type, mesh) {
    let memo = surfCache.get(type); if (!memo) surfCache.set(type, memo = new Map());
    mesh.updateMatrixWorld(true);
    const cast = (ox, oy, oz, dx, dy, dz) => {
      const key = [ox, oy, oz, dx, dy, dz].map(v => v.toFixed(3)).join();
      if (memo.has(key)) return memo.get(key);
      ray.set(_o.set(ox, oy, oz), _d.set(dx, dy, dz).normalize()); ray.far = 20;
      const h = ray.intersectObject(mesh, false)[0];
      // The normal always faces back along the ray (out of the body), whatever the triangle's winding.
      const r = h ? { p: h.point.clone(), n: h.face.normal.clone().transformDirection(mesh.matrixWorld) } : null;
      if (r && r.n.dot(_d) > 0) r.n.negate();
      memo.set(key, r); return r;
    };
    return {
      front: (y, z) => cast(9, y, z, -1, 0, 0),
      back: (y, z) => cast(-9, y, z, 1, 0, 0),
      side: (x, y, sd) => cast(x, y, sd * 4, 0, 0, -sd),
      top: (x, z) => cast(x, 4, z, 0, -1, 0),
    };
  }
  // Matrix that puts a part on a surface point: local +z along the normal, local +y as close to "up" as
  // possible (or towards the front of the car on near-flat tops), lifted `lift` metres off the paint.
  const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _up = new THREE.Vector3();
  function frame(hit, lift = 0, upright = false) {
    _z.copy(hit.n);
    if (upright) _z.y = 0;                     // stand the part straight up (lamps on a sloping nose)
    _z.normalize();
    _up.set(Math.abs(_z.y) > 0.8 ? 1 : 0, Math.abs(_z.y) > 0.8 ? 0 : 1, 0);
    _x.crossVectors(_up, _z).normalize(); _y.crossVectors(_z, _x);
    const m = new THREE.Matrix4().makeBasis(_x, _y, _z);
    m.setPosition(hit.p.x + hit.n.x * lift, hit.p.y + hit.n.y * lift, hit.p.z + hit.n.z * lift);
    return m;
  }

  // ---------- Collector: parts grouped by material slot, joined into one geometry per slot ----------
  function Parts() { this.slots = new Map(); }
  Parts.prototype.add = function (slot, geo, matrix, color) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (matrix) g.applyMatrix4(matrix);
    if (color !== undefined) {
      const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
      g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    }
    if (!this.slots.has(slot)) this.slots.set(slot, []);
    this.slots.get(slot).push(g);
  };
  Parts.prototype.build = function () {
    const out = {};
    for (const [slot, list] of this.slots) {
      let n = 0; for (const g of list) n += g.attributes.position.count;
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
      const col = list.some(g => g.attributes.color) ? new Float32Array(n * 3).fill(1) : null;
      let o = 0;
      for (const g of list) {
        pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2);
        if (col && g.attributes.color) col.set(g.attributes.color.array, o * 3);
        o += g.attributes.position.count; g.dispose();
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      if (col) geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      geo.computeBoundingSphere();
      out[slot] = geo;
    }
    return out;
  };


  // Smooth shading for a non-indexed mesh (ExtrudeGeometry is flat-shaded per face): each corner takes the
  // area-weighted average of the face normals around the same point that bend less than `angle` from its own
  // face, so curved paint reflects the sky smoothly while sharp creases stay sharp.
  function smoothNormals(geo, angle = 50) {
    const p = geo.attributes.position, n = p.count, cosA = Math.cos(angle * Math.PI / 180);
    const fn = new Float32Array(n), map = new Map(), key = i => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), faceN = new Float32Array(n * 3);
    for (let f = 0; f < n; f += 3) {
      a.fromBufferAttribute(p, f); b.fromBufferAttribute(p, f + 1); c.fromBufferAttribute(p, f + 2);
      b.sub(a); c.sub(a); b.cross(c);          // length = 2 x area (area weighting)
      for (let k = 0; k < 3; k++) { faceN[(f + k) * 3] = b.x; faceN[(f + k) * 3 + 1] = b.y; faceN[(f + k) * 3 + 2] = b.z; }
    }
    for (let i = 0; i < n; i++) { const k = key(i); let l = map.get(k); if (!l) map.set(k, l = []); l.push(i); }
    const out = new Float32Array(n * 3), u = new THREE.Vector3(), w = new THREE.Vector3();
    for (const list of map.values()) for (const i of list) {
      u.set(faceN[i * 3], faceN[i * 3 + 1], faceN[i * 3 + 2]); const ul = u.length() || 1;
      let sx = 0, sy = 0, sz = 0;
      for (const j of list) {
        w.set(faceN[j * 3], faceN[j * 3 + 1], faceN[j * 3 + 2]); const wl = w.length() || 1;
        if (u.dot(w) / (ul * wl) >= cosA) { sx += w.x; sy += w.y; sz += w.z; }
      }
      const l = Math.hypot(sx, sy, sz) || 1; out[i * 3] = sx / l; out[i * 3 + 1] = sy / l; out[i * 3 + 2] = sz / l;
    }
    geo.setAttribute("normal", new THREE.BufferAttribute(out, 3));
    return geo;
  }


  // The flat side panels of an extruded car body are triangulated as a few long, thin slivers. Once the body is
  // sculpted (sides leaning in, rounded corners) those slivers bend the paint into visible creases. This splits
  // every panel triangle (normal along +-z) on its longest edge until no edge is longer than maxLen, keeping
  // neighbours matched (Rivara bisection), so the sculpt then curves the panels smoothly.
  function refinePanels(geo, maxLen = 0.18) {
    const p = geo.attributes.position, n = p.count;
    const verts = [], index = new Map(), keep = [], tris = [];
    const vid = i => { const k = `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`; let id = index.get(k); if (id === undefined) { id = verts.length; verts.push([p.getX(i), p.getY(i), p.getZ(i)]); index.set(k, id); } return id; };
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let f = 0; f < n; f += 3) {
      a.fromBufferAttribute(p, f); b.fromBufferAttribute(p, f + 1); c.fromBufferAttribute(p, f + 2);
      const nn = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      if (Math.abs(nn.z) > 0.999) tris.push([vid(f), vid(f + 1), vid(f + 2)]); else keep.push(f);
    }
    const len2 = (i, j) => { const u = verts[i], v = verts[j]; return (u[0] - v[0]) ** 2 + (u[1] - v[1]) ** 2 + (u[2] - v[2]) ** 2; };
    const ek = (i, j) => i < j ? i + "_" + j : j + "_" + i;
    const edges = new Map();   // edge -> set of triangle ids
    const alive = [];
    const link = t => { const [x, y, z] = tris[t]; for (const [i, j] of [[x, y], [y, z], [z, x]]) { const k = ek(i, j); let s = edges.get(k); if (!s) edges.set(k, s = new Set()); s.add(t); } };
    const unlink = t => { const [x, y, z] = tris[t]; for (const [i, j] of [[x, y], [y, z], [z, x]]) edges.get(ek(i, j)).delete(t); };
    tris.forEach((_, t) => { alive[t] = true; link(t); });
    const longest = t => { const [x, y, z] = tris[t]; let best = [x, y], bl = len2(x, y); if (len2(y, z) > bl) { best = [y, z]; bl = len2(y, z); } if (len2(z, x) > bl) best = [z, x]; return best; };
    const mids = new Map();
    const mid = (i, j) => { const k = ek(i, j); if (mids.has(k)) return mids.get(k); const u = verts[i], v = verts[j]; verts.push([(u[0] + v[0]) / 2, (u[1] + v[1]) / 2, (u[2] + v[2]) / 2]); mids.set(k, verts.length - 1); return verts.length - 1; };
    // Split triangle t on its edge (i, j) at midpoint m, keeping the winding.
    const splitOn = (t, i, j, m) => {
      const tri = tris[t], o = tri.find(v => v !== i && v !== j);
      unlink(t); alive[t] = false;
      const at = tri.indexOf(i), nx = tri[(at + 1) % 3];
      const [p1, p2] = nx === j ? [[i, m, o], [m, j, o]] : [[j, m, o], [m, i, o]];
      for (const q of [p1, p2]) { tris.push(q); alive.push(true); link(tris.length - 1); }
    };
    const max2 = maxLen * maxLen;
    function refine(t, depth = 0) {
      if (!alive[t] || depth > 60) return;
      const [i, j] = longest(t);
      const nb = [...(edges.get(ek(i, j)) || [])].find(u => u !== t);
      if (nb !== undefined) {
        const [ni, nj] = longest(nb);
        if (ek(ni, nj) !== ek(i, j)) { refine(nb, depth + 1); return refine(t, depth + 1); }   // neighbour first
      }
      const m = mid(i, j);
      splitOn(t, i, j, m); if (nb !== undefined && alive[nb]) splitOn(nb, i, j, m);
    }
    for (let guard = 0; guard < 20000; guard++) {
      let t = -1;
      for (let q = 0; q < tris.length; q++) if (alive[q]) { const [i, j] = longest(q); if (len2(i, j) > max2) { t = q; break; } }
      if (t < 0) break;
      refine(t);
    }
    const out = [];
    for (const f of keep) for (let k = 0; k < 3; k++) out.push(p.getX(f + k), p.getY(f + k), p.getZ(f + k));
    tris.forEach((tri, t) => { if (alive[t]) for (const v of tri) out.push(...verts[v]); });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(out.length / 3 * 2), 2));
    return g;
  }

  // Soft shadow under a vehicle: a blurred rounded rectangle (instead of a hard dark box).
  const shadowTex = (() => {
    const [c, g] = MC.canvas(128, 64);
    g.filter = "blur(7px)"; g.fillStyle = "#000";
    g.beginPath(); g.roundRect ? g.roundRect(14, 12, 100, 40, 16) : g.rect(14, 12, 100, 40); g.fill();
    g.filter = "none";
    return MC.tex(c, false);
  })();

  MC.CarParts = { refinePanels, smoothNormals, textGeo, plateText, plateGeo, rrect, surface, frame, Parts, shadowTex, FONT };
})();
