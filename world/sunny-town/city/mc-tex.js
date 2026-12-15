// Sunny Town city: high-detail procedural textures for Medium, High and Ultra (Low keeps the light ones from
// mc-core.js so phones load fast). Every surface gets three maps drawn in code, no image files:
//   colour (albedo), a normal map (bumps: grout, cracks, bricks, window frames, sand ripples) and a
//   roughness/metal map (glass and wet stains shine, plaster and asphalt stay matte).
// Plus a shared ground shader: large-scale colour variation so tiles never look repeated, and puddles that
// fill up and ripple when it rains.
(function () {
  const MC = window.MC, THREE = MC.THREE, Q = MC.Q, T = MC.T;
  const HQ = Q.tex >= 2;
  const S0 = Q.tex >= 4 ? 1024 : 512;   // texture size for one tile

  // ---------- Noise helpers (tileable) ----------
  let seed = 7771;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  function lattice(p) { const a = new Float32Array(p * p); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; }
  // Tileable fbm field of size S x S, base period p cells, `oct` octaves. Values 0..1.
  function fbm(S, p, oct = 5, gain = 0.5) {
    const out = new Float32Array(S * S); let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
      const P = p << o, L = lattice(P), k = P / S;
      for (let y = 0; y < S; y++) {
        const fy = y * k, iy = fy | 0, ty = fy - iy, sy = ty * ty * (3 - 2 * ty), y0 = (iy % P) * P, y1 = ((iy + 1) % P) * P;
        for (let x = 0; x < S; x++) {
          const fx = x * k, ix = fx | 0, tx = fx - ix, sx = tx * tx * (3 - 2 * tx), x0 = ix % P, x1 = (ix + 1) % P;
          const a = L[y0 + x0] + (L[y0 + x1] - L[y0 + x0]) * sx, b = L[y1 + x0] + (L[y1 + x1] - L[y1 + x0]) * sx;
          out[y * S + x] += (a + (b - a) * sy) * amp;
        }
      }
      tot += amp; amp *= gain;
    }
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
  }
  // Tileable cell (Worley) distance: returns F1 and F2-F1 (edges) for crack and stone patterns.
  function cells(S, n) {
    const pts = []; for (let i = 0; i < n; i++) pts.push([rnd() * S, rnd() * S]);
    const f1 = new Float32Array(S * S), edge = new Float32Array(S * S), id = new Uint16Array(S * S);
    const G = Math.ceil(Math.sqrt(n)), cell = S / G, grid = Array.from({ length: G * G }, () => []);
    pts.forEach((p, i) => grid[Math.min(G - 1, p[1] / cell | 0) * G + Math.min(G - 1, p[0] / cell | 0)].push(i));
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let d1 = 1e9, d2 = 1e9, best = 0; const gx = x / cell | 0, gy = y / cell | 0;
      for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) {
        const cx = (gx + ox + G) % G, cy = (gy + oy + G) % G;
        for (const i of grid[cy * G + cx]) {
          let dx = Math.abs(pts[i][0] - x), dy = Math.abs(pts[i][1] - y); if (dx > S / 2) dx = S - dx; if (dy > S / 2) dy = S - dy;
          const d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; best = i; } else if (d < d2) d2 = d;
        }
      }
      const i = y * S + x; f1[i] = Math.sqrt(d1); edge[i] = Math.sqrt(d2) - Math.sqrt(d1); id[i] = best;
    }
    return { f1, edge, id, n };
  }

  // ---------- A texture being made: colour canvas + data canvas (R height, G roughness, B metalness) ----------
  class Tx {
    constructor(S) {
      this.S = S;
      const mk = () => { const c = document.createElement("canvas"); c.width = c.height = S; return [c, c.getContext("2d", { willReadFrequently: true })]; };
      [this.c, this.g] = mk(); [this.dc, this.dg] = mk();
    }
    // Fill colour and data together. col: css colour; h 0..1; r roughness 0..1; m metal 0..1.
    rect(x, y, w, h, col, hh = 0.5, r = 0.8, m = 0) {
      if (col) { this.g.fillStyle = col; this.g.fillRect(x, y, w, h); }
      if (hh !== null) { this.dg.fillStyle = `rgb(${hh * 255 | 0},${r * 255 | 0},${m * 255 | 0})`; this.dg.fillRect(x, y, w, h); }
    }
    // Per-pixel pass over colour and data: f(i, x, y, rgbArray, dataArray) edits in place.
    pass(f) {
      const S = this.S, im = this.g.getImageData(0, 0, S, S), dm = this.dg.getImageData(0, 0, S, S), a = im.data, d = dm.data;
      for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) f(i, x, y, a, d);
      this.g.putImageData(im, 0, 0); this.dg.putImageData(dm, 0, 0);
    }
    colour() { return MC.tex(this.c); }
    // Normal map from the height in the data canvas (wraps at the edges so it tiles).
    normal(strength = 2) {
      const S = this.S, d = this.dg.getImageData(0, 0, S, S).data, [c, g] = MC.canvas(S, S), im = g.createImageData(S, S), o = im.data;
      const H = (x, y) => d[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255;
      const k = strength * S / 256;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const dx = (H(x + 1, y) - H(x - 1, y)) * k, dy = (H(x, y + 1) - H(x, y - 1)) * k;
        const l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
        o[i] = (-dx / l * 0.5 + 0.5) * 255; o[i + 1] = (dy / l * 0.5 + 0.5) * 255; o[i + 2] = (1 / l * 0.5 + 0.5) * 255; o[i + 3] = 255;
      }
      g.putImageData(im, 0, 0);
      return MC.tex(c, true, false);
    }
    orm() { return MC.tex(this.dc, true, false); }
    // Store as T[name], T[name+"N"] (normal) and T[name+"R"] (roughness in G, metal in B).
    save(name, strength = 2, keepColour = false) {
      if (MC.ls.get("metro:debugtex", "")) console.log("tex", name, Math.round(performance.now() - (Tx.t || 0))), Tx.t = performance.now();
      if (!keepColour) T[name] = this.colour();
      T[name + "N"] = this.normal(strength); T[name + "R"] = this.orm();
      T[name + "N"].userData = { strength };
      return this;
    }
  }
  MC.Tx = Tx;
  const clamp255 = v => v < 0 ? 0 : v > 255 ? 255 : v;

  // ---------- Material helper: picks up the normal / roughness maps when they exist ----------
  MC.pbr = function (name, rough = 0.85, metal = 0, extra = {}) {
    const map = T[name], o = Object.assign({ map, roughness: rough, metalness: metal }, extra);
    if (HQ && T[name + "N"]) {
      o.normalMap = T[name + "N"]; o.normalScale = new THREE.Vector2(1, 1).multiplyScalar(extra.bump ?? 1);
      o.roughnessMap = T[name + "R"]; o.metalnessMap = T[name + "R"]; o.roughness = 1; o.metalness = metal > 0 || extra.metalMap ? 1 : 0;
      if (!o.metalness) delete o.metalnessMap;
    }
    delete o.bump; delete o.metalMap;
    return new THREE.MeshStandardMaterial(o);
  };

  // ---------- Ground shader: no visible tiling, rain puddles with ripples ----------
  // A small smooth noise texture sampled in world space at two scales tints every ground surface a little,
  // so the 4 m paving tile or 12 m road tile never repeats exactly. Where that noise is low, puddles form.
  let macroTex = null;
  function macro() {
    if (macroTex) return macroTex;
    const S = 256, f = fbm(S, 4, 5), [c, g] = MC.canvas(S, S), im = g.createImageData(S, S);
    for (let i = 0; i < S * S; i++) { const v = clamp255((f[i] - 0.5) * 2.2 * 128 + 128); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
    macroTex = MC.tex(c, true, false); macroTex.anisotropy = 1;
    return macroTex;
  }
  MC.FX.wet = { value: 0 };
  // opts: amt (brightness variation), tint (css colour mixed in where noise is high, e.g. dry grass),
  // puddles (true for roads/paving), scale (world metres per macro tile).
  MC.ground = function (mat, opts = {}) {
    if (!HQ) return mat;
    const amt = opts.amt ?? 0.14, sc = opts.scale ?? 60, tint = new THREE.Color(opts.tint || 0xffffff), tintAmt = opts.tint ? (opts.tintAmt ?? 0.35) : 0;
    const pud = opts.puddles ? 1 : 0;
    mat.onBeforeCompile = sh => {
      sh.uniforms.uMacro = { value: macro() }; sh.uniforms.uWet = MC.FX.wet; sh.uniforms.uT = MC.FX.time;
      sh.uniforms.uMac = { value: new THREE.Vector4(1 / sc, 1 / (sc * 0.23), amt, tintAmt) }; sh.uniforms.uTint = { value: tint };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vMacW;")
        .replace("#include <fog_vertex>", "#include <fog_vertex>\n{ vec4 mw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n mw = instanceMatrix * mw;\n#endif\n vMacW = (modelMatrix * mw).xz; }");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
        varying vec2 vMacW; uniform sampler2D uMacro; uniform vec4 uMac; uniform vec3 uTint; uniform float uWet; uniform float uT;
        float macN; float pudM;`)
        .replace("#include <map_fragment>", `#include <map_fragment>
        macN = texture2D(uMacro, vMacW * uMac.x).r * 0.65 + texture2D(uMacro, vMacW * uMac.y + 0.37).r * 0.35;
        diffuseColor.rgb *= mix(1.0 - uMac.z, 1.0 + uMac.z, macN);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uTint * 1.15, smoothstep(0.45, 0.8, macN) * uMac.w);
        pudM = ${pud ? "smoothstep(0.5, 0.4, macN) * uWet" : "0.0"};
        diffuseColor.rgb *= 1.0 - pudM * 0.55;`)
        .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.03, pudM);`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        ${pud ? `if (pudM > 0.01) {
          // Rain rings in the puddles: a few expanding ripples per square metre.
          vec2 rp = vMacW * 1.3; vec2 ci = floor(rp); vec2 cf = fract(rp) - 0.5;
          float ph = fract(sin(dot(ci, vec2(12.9898, 78.233))) * 43758.5453);
          float tt = fract(uT * 0.9 + ph); vec2 off = vec2(fract(ph * 7.3), fract(ph * 3.1)) - 0.5;
          float r = length(cf - off * 0.5);
          float ring = sin((r - tt * 0.45) * 60.0) * exp(-abs(r - tt * 0.45) * 30.0) * (1.0 - tt);
          vec3 rn = normalize(vec3((cf - off * 0.5) / max(r, 0.01) * ring * 0.5, 1.0));
          normal = normalize(mix(normal, normalize(vNormal + vec3(rn.x, 0.0, rn.y) * 0.0), pudM));
          normal = normalize(normal + (viewMatrix * vec4(rn.x, 0.0, rn.y, 0.0)).xyz * pudM * 0.6);
        }` : ""}`);
    };
    mat.customProgramCacheKey = () => "ground" + pud + (opts.tint ? 1 : 0);
    return mat;
  };

  // ---------- Fine surface detail for plain-colour materials (no flat spots anywhere) ----------
  // Every MC.mat material on Medium and up gets a faint grain in colour and roughness, projected from three
  // sides in object space (so it needs no UVs, keeps one scale everywhere and moves with moving things).
  let grainTex = null;
  function grain() {
    if (grainTex) return grainTex;
    const S = 256, a = fbm(S, 8, 4), b = fbm(S, 32, 2), [c, g] = MC.canvas(S, S), im = g.createImageData(S, S);
    for (let i = 0; i < S * S; i++) { const v = clamp255((a[i] * 0.6 + b[i] * 0.4 - 0.5) * 2.4 * 128 + 128); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
    grainTex = MC.tex(c, true, false); return grainTex;
  }
  MC.detailize = function (mat, amt = 1) {
    if (!HQ || !(MC.Q.detail >= 2) || mat.userData.det || mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return mat;
    mat.userData.det = true;
    mat.onBeforeCompile = sh => {
      sh.uniforms.uGrain = { value: grain() }; sh.uniforms.uGA = { value: amt };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vDetP; varying vec3 vDetN;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          { vec4 dp = vec4(position, 1.0); vec3 dn = normal;
            #ifdef USE_INSTANCING
              dp = instanceMatrix * dp; dn = mat3(instanceMatrix) * dn;
            #endif
            vDetP = dp.xyz; vDetN = dn; }`);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vDetP; varying vec3 vDetN; uniform sampler2D uGrain; uniform float uGA; float detG;")
        .replace("#include <map_fragment>", `#include <map_fragment>
          { vec3 tw = abs(normalize(vDetN)) + 0.001; tw /= tw.x + tw.y + tw.z;
            vec3 p = vDetP * 0.45;
            detG = texture2D(uGrain, p.yz).r * tw.x + texture2D(uGrain, p.xz).r * tw.y + texture2D(uGrain, p.xy).r * tw.z;
            diffuseColor.rgb *= 1.0 + (detG - 0.5) * 0.16 * uGA; }`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor * (1.0 + (detG - 0.5) * 0.5 * uGA), 0.03, 1.0);");
    };
    return mat;
  };
  if (HQ && MC.Q.detail >= 2) {
    const plainMat = MC.mat;
    MC.mat = function (color, rough, metal, extra) {
      const m = plainMat(color, rough, metal, extra);
      if (!m.userData.det && !m.transparent && !(extra && (extra.emissive || extra.map))) MC.detailize(m);
      return m;
    };
  }

  if (!HQ) return;   // Low keeps the light textures

  const S = S0, k = S / 256;
  const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;

  // ---------- Asphalt family: aggregate, cracks, patches, oil stains ----------
  const AN = { big: fbm(S, 3, 5), fine: fbm(S, 64, 2), cr: cells(S, 40), cm: fbm(S, 2, 3), wear: fbm(S, 16, 3) };   // shared by the 3 asphalt textures
  function asphaltTx(roadKind) {
    const t = new Tx(S), { big, fine, cr, cm } = AN;
    t.rect(0, 0, S, S, "#3a3c40", 0.5, 0.88, 0);
    // Repaired patches (slightly different tone, sharp edges).
    for (let i = 0; i < 3; i++) { const w = (30 + rnd() * 50) * k, h = (20 + rnd() * 70) * k, x = rnd() * (S - w), y = rnd() * (S - h); t.rect(x, y, w, h, rnd() < 0.5 ? "#303236" : "#45474b", 0.47, 0.86); }
    if (roadKind === "road") {
      // Tyre tracks: darker, smoother bands in each lane.
      for (const x of [40, 88, 168, 216]) { const gr = t.g.createLinearGradient((x - 14) * k, 0, (x + 14) * k, 0); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.5, "rgba(10,10,12,.22)"); gr.addColorStop(1, "rgba(0,0,0,0)"); t.g.fillStyle = gr; t.g.fillRect((x - 14) * k, 0, 28 * k, S);
        t.dg.fillStyle = "rgba(128,175,0,.35)"; t.dg.fillRect((x - 9) * k, 0, 18 * k, S); }
      // Lane paint, slightly worn and raised.
      t.rect(8 * k, 0, 5 * k, S, "#e6e2d6", 0.62, 0.7); t.rect(243 * k, 0, 5 * k, S, "#e6e2d6", 0.62, 0.7);
      t.rect(122 * k, 0, 4 * k, S, "#e8b320", 0.62, 0.7); t.rect(130 * k, 0, 4 * k, S, "#e8b320", 0.62, 0.7);
    } else if (roadKind === "cross") {
      for (let i = 0; i < 6; i++) {
        t.rect((14 + i * 40) * k, 4 * k, 22 * k, 46 * k, "#ebe7dc", 0.62, 0.7); t.rect((14 + i * 40) * k, 206 * k, 22 * k, 46 * k, "#ebe7dc", 0.62, 0.7);
        t.rect(4 * k, (14 + i * 40) * k, 46 * k, 22 * k, "#ebe7dc", 0.62, 0.7); t.rect(206 * k, (14 + i * 40) * k, 46 * k, 22 * k, "#ebe7dc", 0.62, 0.7);
      }
    }
    // Oil stains (dark, a little shiny) down the middle of lanes.
    for (let i = 0; i < (roadKind ? 7 : 4); i++) {
      const x = (roadKind === "road" ? [64, 192][i % 2] + (rnd() - 0.5) * 30 : rnd() * 256) * k, y = rnd() * S, r = (4 + rnd() * 10) * k;
      const gr = t.g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, "rgba(8,8,10,.45)"); gr.addColorStop(1, "rgba(8,8,10,0)");
      t.g.fillStyle = gr; t.g.beginPath(); t.g.ellipse(x, y, r, r * 1.6, 0, 0, 7); t.g.fill();
      t.dg.fillStyle = "rgba(128,110,0,.6)"; t.dg.beginPath(); t.dg.ellipse(x, y, r * 0.7, r * 1.1, 0, 0, 7); t.dg.fill();
    }
    const paintWear = AN.wear;
    t.pass((i, x, y, a, d) => {
      const j = i * 4, isPaint = a[j] > 150;
      // Aggregate: random light and dark stones.
      const r = rnd(); let stone = r < 0.05 ? 38 : r < 0.1 ? -22 : 0;
      const n = (big[i] - 0.5) * 28 + (fine[i] - 0.5) * 22 + stone;
      // Cracks along cell edges, only where the big noise says so.
      const crack = cr.edge[i] < 0.45 * k + (fine[i] - 0.5) * k && cm[i] > 0.64 ? 1 : 0;
      if (isPaint) {
        const wear = paintWear[i] < 0.33 + (fine[i] - 0.5) * 0.3 ? 0.55 : 1;   // worn paint shows the asphalt through
        for (let c = 0; c < 3; c++) a[j + c] = clamp255(a[j + c] * wear + 58 * (1 - wear) + n * 0.5);
        if (wear < 1) d[j] = 128;
      } else for (let c = 0; c < 3; c++) a[j + c] = clamp255(a[j + c] + n - crack * 30);
      d[j] = clamp255(d[j] + stone * 1.6 + (fine[i] - 0.5) * 60 - crack * 90);
      d[j + 1] = clamp255(d[j + 1] + (fine[i] - 0.5) * 30);
    });
    return t;
  }
  asphaltTx("").save("asphalt", 2.2);
  asphaltTx("road").save("road", 2.2);
  { const t = asphaltTx("cross"); T.cross = t.colour(); T.cross.wrapS = T.cross.wrapT = THREE.ClampToEdgeWrapping; T.crossN = t.normal(2.2); T.crossR = t.orm(); }

  // ---------- Paving slabs (4 x 4 slabs per 4 m tile) ----------
  {
    const t = new Tx(S), n = fbm(S, 8, 4), fine = fbm(S, 64, 2), P = S / 4, gw = 2.2 * k;
    t.rect(0, 0, S, S, "#7d7a74", 0.25, 0.95);    // grout: low and rough
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const v = 0.9 + rnd() * 0.16, warm = rnd() * 8;
      t.rect(x * P + gw, y * P + gw, P - gw * 2, P - gw * 2, rgb(186 * v + warm, 181 * v + warm * 0.6, 172 * v), 0.62, 0.8);
      // Bevelled edges: a lighter top edge and darker bottom edge in the height.
      t.dg.fillStyle = "rgba(0,0,0,.25)"; t.dg.fillRect(x * P + gw, y * P + P - gw * 2.2, P - gw * 2, gw * 1.2);
    }
    // Chewing gum dots and stains.
    for (let i = 0; i < 26; i++) { const x = rnd() * S, y = rnd() * S; t.g.fillStyle = `rgba(60,58,55,${0.15 + rnd() * 0.25})`; t.g.beginPath(); t.g.arc(x, y, (0.8 + rnd() * 1.4) * k, 0, 7); t.g.fill(); }
    t.pass((i, x, y, a, d) => {
      const j = i * 4, v = (n[i] - 0.5) * 22 + (fine[i] - 0.5) * 18;
      for (let c = 0; c < 3; c++) a[j + c] = clamp255(a[j + c] + v);
      d[j] = clamp255(d[j] + (fine[i] - 0.5) * 30); d[j + 1] = clamp255(d[j + 1] - (n[i] - 0.5) * 40);
    });
    t.save("paving", 3);
  }
  // ---------- Concrete (board joints, pores, water stains) ----------
  {
    const t = new Tx(S), n = fbm(S, 4, 5), fine = fbm(S, 96, 2);
    t.rect(0, 0, S, S, "#9b9891", 0.55, 0.9);
    for (const p of [0, S / 2]) { t.rect(p - 1.2 * k, 0, 2.4 * k, S, "#7f7c76", 0.3, 0.95); t.rect(0, p - 1.2 * k, S, 2.4 * k, "#7f7c76", 0.3, 0.95); }
    t.pass((i, x, y, a, d) => {
      const j = i * 4, pore = rnd() < 0.006 ? -16 : 0, v = (n[i] - 0.5) * 34 + (fine[i] - 0.5) * 14 + pore;
      for (let c = 0; c < 3; c++) a[j + c] = clamp255(a[j + c] + v);
      d[j] = clamp255(d[j] + pore * 2 + (fine[i] - 0.5) * 24); d[j + 1] = clamp255(d[j + 1] - (n[i] - 0.5) * 60);
    });
    t.save("concrete", 2);
  }
  // ---------- Grass: blades of many greens, a few clover and dry patches ----------
  {
    const GS = Math.min(S, 512), gk = GS / 256, t = new Tx(GS), n = fbm(GS, 4, 5), n2 = fbm(GS, 12, 3);
    t.rect(0, 0, GS, GS, "#4f7f31", 0.4, 0.95);
    const g = t.g, dg = t.dg, cols = ["#5f9a3d", "#6aa443", "#7ab34e", "#4a7a2d", "#86b85a", "#3f6c27", "#9cbf60"];
    for (let i = 0; i < 26000 * gk * gk; i++) {
      const x = rnd() * GS, y = rnd() * GS, len = (3 + rnd() * 6) * gk, lean = (rnd() - 0.5) * 3 * gk;
      g.strokeStyle = cols[(rnd() * cols.length) | 0]; g.lineWidth = (0.8 + rnd() * 0.9) * gk;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + lean, y - len); g.stroke();
      dg.strokeStyle = `rgb(${150 + rnd() * 100 | 0},235,0)`; dg.lineWidth = g.lineWidth; dg.beginPath(); dg.moveTo(x, y); dg.lineTo(x + lean, y - len); dg.stroke();
    }
    // Little clover clusters.
    for (let i = 0; i < 40 * gk; i++) { const x = rnd() * GS, y = rnd() * GS; for (let j = 0; j < 3; j++) { g.fillStyle = "#4e8a34"; g.beginPath(); g.arc(x + Math.cos(j * 2.1) * 1.6 * gk, y + Math.sin(j * 2.1) * 1.6 * gk, 1.4 * gk, 0, 7); g.fill(); } }
    t.pass((i, x, y, a, d) => {
      const j = i * 4, v = (n[i] - 0.5) * 40, dry = Math.max(0, n2[i] - 0.62) * 3;
      a[j] = clamp255(a[j] + v + dry * 60); a[j + 1] = clamp255(a[j + 1] + v * 0.8 + dry * 30); a[j + 2] = clamp255(a[j + 2] + v * 0.3);
    });
    t.save("grass", 2.4);
  }
  // ---------- Sand: wind ripples, grains, a few shells and footprints ----------
  {
    const t = new Tx(S), n = fbm(S, 4, 4), warp = fbm(S, 3, 4), fine = fbm(S, 128, 1);
    t.rect(0, 0, S, S, "#e0cb98", 0.5, 0.95);
    t.pass((i, x, y, a, d) => {
      const j = i * 4, rip = (Math.sin((y / S) * Math.PI * 2 * 18 + warp[i] * 34 + (x / S) * Math.PI * 2 * 2) * 0.5 + 0.5) * Math.min(1, Math.max(0, (n[i] - 0.3) * 2.5));
      const grain = (rnd() - 0.5) * 34, v = (n[i] - 0.5) * 30 + grain * 0.6 - rip * 8;
      a[j] = clamp255(a[j] + v); a[j + 1] = clamp255(a[j + 1] + v * 0.95); a[j + 2] = clamp255(a[j + 2] + v * 0.8 + (fine[i] - 0.5) * 10);
      d[j] = clamp255(rip * 110 + 70 + grain * 0.8);
    });
    for (let i = 0; i < 30 * k; i++) { const x = rnd() * S, y = rnd() * S; t.rect(x, y, 2.2 * k, 1.6 * k, ["#f4ece0", "#d9b9a0", "#bfae96"][i % 3], 0.8, 0.6); }
    t.save("sand", 2.4);
  }
  // ---------- Roof: grey membrane sheets with seams, gravel, dirt ----------
  {
    const t = new Tx(S), n = fbm(S, 4, 5);
    t.rect(0, 0, S, S, "#5b5d60", 0.5, 0.92);
    for (let x = 0; x < S; x += 64 * k) t.rect(x, 0, 2 * k, S, "#4a4c4f", 0.62, 0.7);
    t.pass((i, x, y, a, d) => {
      const j = i * 4, gr = rnd(), v = (n[i] - 0.5) * 36 + (gr < 0.2 ? 18 : gr < 0.4 ? -14 : 0);
      for (let c = 0; c < 3; c++) a[j + c] = clamp255(a[j + c] + v);
      d[j] = clamp255(d[j] + (gr - 0.5) * 50); d[j + 1] = clamp255(d[j + 1] - Math.max(0, 0.4 - n[i]) * 200);   // damp patches are smoother
    });
    t.save("roof", 1.6);
  }
  // ---------- Stone border wall: big cut blocks, rain streaks, moss at the foot ----------
  {
    const t = new Tx(S), n = fbm(S, 4, 5), fine = fbm(S, 64, 2), streak = fbm(S, 32, 2);
    t.rect(0, 0, S, S, "#77736c", 0.2, 0.95);
    const rows = 4, rh = S / rows;
    for (let r = 0; r < rows; r++) {
      let x = r % 2 ? -S / 6 : 0;
      while (x < S) {
        const w = S / 3; const v = 0.88 + rnd() * 0.16;
        for (const dx of [0, S]) t.rect(x + 1.5 * k - dx, r * rh + 1.5 * k, w - 3 * k, rh - 3 * k, rgb(186 * v, 181 * v, 170 * v), 0.6, 0.9);
        x += w;
      }
    }
    t.pass((i, x, y, a, d) => {
      const j = i * 4, s = Math.max(0, streak[x] - 0.55) * 40;
      const v = (n[i] - 0.5) * 30 + (fine[i] - 0.5) * 20 - s;
      a[j] = clamp255(a[j] + v); a[j + 1] = clamp255(a[j + 1] + v); a[j + 2] = clamp255(a[j + 2] + v);
      d[j] = clamp255(d[j] + (fine[i] - 0.5) * 50);
    });
    t.save("wall", 2.5);
  }

  // ---------- Building facades (8 m x 8 m per tile: two floors, window bays) ----------
  // Colour, night windows (emissive), normal (frames, sills, mullions stand out) and roughness/metal
  // (glass is mirror-smooth, frames are metal, walls are matte).
  function facade(kind) {
    const t = new Tx(S), g = t.g, rects = [], n = fbm(S, 4, 4), fine = fbm(S, 96, 1);
    const K = k;   // 1 old pixel = K new pixels
    // A glass pane with a sky reflection gradient and sometimes blinds or curtains behind it.
    const pane = (x, y, w, h, tint, opts = {}) => {
      rects.push([x, y, w, h]);
      const gr = g.createLinearGradient(x, y, x + w * 0.5, y + h);
      gr.addColorStop(0, tint[0]); gr.addColorStop(0.55, tint[1]); gr.addColorStop(1, tint[2]);
      g.fillStyle = gr; g.fillRect(x, y, w, h);
      const r = rnd();
      if (opts.inside && r < 0.35) { g.fillStyle = `rgba(230,225,210,${0.25 + rnd() * 0.25})`; const bh = h * (0.2 + rnd() * 0.5); for (let yy = y; yy < y + bh; yy += 2.2 * K) g.fillRect(x, yy, w, 1.2 * K); }
      else if (opts.inside && r < 0.55) { g.fillStyle = ["rgba(170,60,50,.35)", "rgba(60,90,140,.35)", "rgba(200,180,120,.4)", "rgba(90,120,80,.35)"][(rnd() * 4) | 0]; g.fillRect(x, y, w * 0.28, h); g.fillRect(x + w * 0.72, y, w * 0.28, h); }
      g.fillStyle = "rgba(255,255,255,.10)"; g.beginPath(); g.moveTo(x + w * 0.15, y + h); g.lineTo(x + w * 0.55, y); g.lineTo(x + w * 0.72, y); g.lineTo(x + w * 0.32, y + h); g.fill();
      t.dg.fillStyle = `rgb(${opts.h ?? 70},${opts.r ?? 14},${opts.m ?? 200})`; t.dg.fillRect(x, y, w, h);
    };
    const frame = (x, y, w, h, col, th, r = 0.45, m = 0.6, hh = 0.85) => {
      t.rect(x, y, w, th, col, hh, r, m); t.rect(x, y + h - th, w, th, col, hh, r, m); t.rect(x, y, th, h, col, hh, r, m); t.rect(x + w - th, y, th, h, col, hh, r, m);
    };
    const sky = ["#a6c2d8", "#557490", "#203547"], warm = ["#bdb7a4", "#666153", "#2b2924"];
    let wallNoise = 26;
    if (kind === "glass" || kind === "terminal") {
      const tint = kind === "glass" ? ["#a7c5db", "#4d7596", "#1b3145"] : ["#c3dae8", "#6d93ad", "#2a4557"];
      // Floor slabs with dark spandrel glass, then tall panes between silver mullions.
      for (let f = 0; f < 2; f++) {
        const y0 = f * 128 * K;
        t.rect(0, y0, S, 20 * K, kind === "glass" ? "#2a3a48" : "#d9dde1", 0.45, 0.25, 0.7);
        for (let c = 0; c < 4; c++) pane(c * 64 * K + 2 * K, y0 + 20 * K, 60 * K, 108 * K, tint, { inside: true });
      }
      const mull = kind === "glass" ? "#c4ced6" : "#eef0f2";
      for (let i = 0; i <= 256; i += 64) t.rect((i - 2.5) * K, 0, 5 * K, S, mull, 0.95, 0.32, 0.9);
      for (let j = 0; j <= 256; j += 128) t.rect(0, (j - 2.5) * K, S, 5 * K, mull, 0.95, 0.32, 0.9);
      for (let i = 32; i < 256; i += 64) t.rect((i - 0.8) * K, 0, 1.6 * K, S, mull, 0.8, 0.35, 0.9);
      wallNoise = 6;
    } else if (kind === "glassGreen") {
      for (let f = 0; f < 4; f++) for (let c = 0; c < 8; c++) pane(c * 32 * K, f * 64 * K, 32 * K, 64 * K, ["#b0d4ca", "#4c877a", "#1b3a33"], { inside: true });
      for (let i = 0; i <= 256; i += 32) t.rect((i - 1.5) * K, 0, 3 * K, S, "#262b2f", 0.95, 0.4, 0.8);
      for (let j = 0; j <= 256; j += 64) t.rect(0, (j - 2.5) * K, S, 5 * K, "#262b2f", 0.95, 0.4, 0.8);
      wallNoise = 6;
    } else if (kind === "office") {
      t.rect(0, 0, S, S, "#d3cec3", 0.5, 0.82);
      // Stone cladding joints.
      for (let j = 0; j < 256; j += 32) t.rect(0, j * K, S, 1 * K, "#b9b4a9", 0.35, 0.9);
      for (let f = 0; f < 2; f++) {
        const y0 = f * 128 + 26;
        for (let c = 0; c < 8; c++) pane(c * 32 * K, y0 * K, 32 * K, 78 * K, sky, { inside: true });
        for (let i = 0; i <= 256; i += 32) t.rect((i - 1.8) * K, y0 * K, 3.6 * K, 78 * K, "#3a3f44", 0.9, 0.4, 0.8);
        t.rect(0, (y0 - 3) * K, S, 3 * K, "#3a3f44", 0.9, 0.4, 0.8); t.rect(0, (y0 + 78) * K, S, 5 * K, "#e4e0d6", 0.95, 0.6);   // head + sill
      }
    } else if (kind === "apartment") {
      t.rect(0, 0, S, S, "#e1d4bd", 0.5, 0.9);
      for (let f = 0; f < 2; f++) for (let b = 0; b < 2; b++) {
        const x = (b * 128 + 22) * K, y = (f * 128 + 22) * K, w = 84 * K, h = 70 * K;
        t.rect(x - 6 * K, y - 6 * K, w + 12 * K, h + 12 * K, "#f2ede4", 0.75, 0.7);      // surround
        pane(x, y, w, h, warm, { inside: true });
        frame(x, y, w, h, "#f6f4ef", 3 * K, 0.5, 0, 0.88); t.rect(x + w / 2 - 1.5 * K, y, 3 * K, h, "#f6f4ef", 0.88, 0.5, 0);
        t.rect(x - 8 * K, y + h + 4 * K, w + 16 * K, 4 * K, "#cfc8ba", 0.98, 0.7);       // sill
        // Balcony rail.
        t.rect(x - 10 * K, y + h + 14 * K, w + 20 * K, 3.5 * K, "#5d6166", 1, 0.4, 0.8);
        for (let q = 0; q < 14; q++) t.rect(x - 8 * K + q * 7.5 * K, y + h, 1.8 * K, 16 * K, "#5d6166", 0.95, 0.4, 0.8);
        if (rnd() < 0.4) { t.rect(x + w * 0.62, y + h + 18 * K, 18 * K, 12 * K, "#d9dcdf", 0.95, 0.5, 0.3); t.rect(x + w * 0.62 + 2 * K, y + h + 20 * K, 14 * K, 8 * K, "#9aa0a6", 0.8, 0.5, 0.3); }   // AC unit
      }
    } else if (kind === "brick" || kind === "police") {
      if (kind === "brick") {
        t.rect(0, 0, S, S, "#8d857a", 0.3, 0.95);
        for (let y = 0, row = 0; y < 256; y += 8, row++) for (let x = (row % 2) * -10; x < 256; x += 20) {
          const v = 0.78 + rnd() * 0.36, burnt = rnd() < 0.08 ? 0.7 : 1;
          t.rect((x + 1) * K, (y + 1) * K, 18 * K, 6 * K, rgb(152 * v * burnt, 74 * v * burnt, 54 * v * burnt), 0.62 + rnd() * 0.06, 0.88);
        }
      } else {
        t.rect(0, 0, S, S, "#e8ebee", 0.5, 0.7);
        for (let j = 0; j < 256; j += 64) t.rect(0, j * K, S, 1 * K, "#cfd4d9", 0.35, 0.8);
        t.rect(0, 110 * K, S, 18 * K, "#1c3f94", 0.62, 0.4, 0.2);
      }
      const nb = kind === "brick" ? 2 : 4;
      for (let f = 0; f < 2; f++) for (let b = 0; b < nb; b++) {
        const x = kind === "brick" ? (b * 128 + 30) * K : (b * 64 + 10) * K, y = (f * 128 + (kind === "brick" ? 26 : 20)) * K;
        const w = (kind === "brick" ? 68 : 44) * K, h = (kind === "brick" ? 80 : 72) * K;
        t.rect(x - 5 * K, y - 9 * K, w + 10 * K, 7 * K, "#d8d0c2", 0.9, 0.8);   // lintel
        t.rect(x - 6 * K, y + h, w + 12 * K, 5 * K, "#d8d0c2", 0.95, 0.8);      // sill
        pane(x, y, w, h, kind === "brick" ? warm : sky, { inside: true, h: 40 });
        frame(x, y, w, h, kind === "brick" ? "#e9e4da" : "#55606b", 3 * K, 0.5, kind === "brick" ? 0 : 0.7, 0.7);
        t.rect(x + w / 2 - 1.5 * K, y, 3 * K, h, kind === "brick" ? "#e9e4da" : "#55606b", 0.7, 0.5, 0);
        t.rect(x, y + h * 0.35, w, 3 * K, kind === "brick" ? "#e9e4da" : "#55606b", 0.7, 0.5, 0);
      }
    } else if (kind === "warehouse" || kind === "hangar") {
      // Corrugated metal sheets: ridges in the height map, rust and grime streaks.
      const base = kind === "warehouse" ? [118, 122, 126] : [200, 205, 210];
      t.rect(0, 0, S, S, rgb(...base), 0.5, 0.55, 0.65);
      const rust = fbm(S, 8, 4);
      t.pass((i, x, y, a, d) => {
        const j = i * 4, rid = Math.sin(x / S * Math.PI * 2 * 32) * 0.5 + 0.5, sheet = Math.floor(x / (S / 4)), shade = ((sheet * 37) % 7) * 2.5;
        const r = kind === "warehouse" ? Math.max(0, rust[i] - 0.58) * 3 * (0.5 + y / S) : Math.max(0, rust[i] - 0.7) * 1.5;
        a[j] = clamp255(base[0] + shade - rid * 18 + r * 70); a[j + 1] = clamp255(base[1] + shade - rid * 18 + r * 20); a[j + 2] = clamp255(base[2] + shade - rid * 18 - r * 40);
        d[j] = rid * 200 + 25; d[j + 1] = clamp255(110 + r * 300); d[j + 2] = clamp255(170 - r * 300);
      });
      if (kind === "warehouse") {
        t.rect(40 * K, 30 * K, 176 * K, 26 * K, "rgba(20,20,20,.7)", null);
        ["#e8590c", "#7048e8", "#12b886"].forEach((col, i) => { g.strokeStyle = col; g.lineWidth = 7 * K; g.beginPath(); g.moveTo((20 + i * 70) * K, 220 * K); g.bezierCurveTo((40 + i * 70) * K, 160 * K, (70 + i * 70) * K, 250 * K, (90 + i * 70) * K, 180 * K); g.stroke(); });
      }
      wallNoise = 10;
    } else if (kind === "wall") {
      t.rect(0, 0, S, S, "#b8b3a9", 0.55, 0.9);
      t.rect(0, 0, S, 3 * K, "#8e897f", 0.3, 0.95); t.rect(0, 126 * K, S, 3 * K, "#8e897f", 0.3, 0.95); t.rect(127 * K, 0, 3 * K, S, "#8e897f", 0.3, 0.95);
      const dirt = g.createLinearGradient(0, 160 * K, 0, S); dirt.addColorStop(0, "rgba(60,50,40,0)"); dirt.addColorStop(1, "rgba(60,50,40,.35)"); g.fillStyle = dirt; g.fillRect(0, 160 * K, S, 96 * K);
    }
    // Weathering on every facade: grime gathers under sills and towards the bottom.
    t.pass((i, x, y, a, d) => {
      const j = i * 4, isGlass = d[j + 2] > 150 && d[j + 1] < 40;
      const v = (n[i] - 0.5) * wallNoise + (fine[i] - 0.5) * (isGlass ? 4 : wallNoise * 0.6);
      for (let c = 0; c < 3; c++) a[j + c] = clamp255(a[j + c] + v);
      if (!isGlass) d[j] = clamp255(d[j] + (fine[i] - 0.5) * 18);
    });
    // Night: some windows lit warm or cool, a few with a person-shaped shadow or a TV glow.
    if (rects.length) {
      const [lc, lg] = MC.canvas(S, S); lg.fillStyle = "#000"; lg.fillRect(0, 0, S, S);
      const cols = ["#ffd58f", "#ffe7b8", "#fff4dc", "#d8e8ff", "#ffc870", "#ffdca8"];
      for (const [x, y, w, h] of rects) {
        if (rnd() < 0.7) continue;
        const col = cols[(rnd() * cols.length) | 0];
        const gr = lg.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, col); gr.addColorStop(0.6, col); gr.addColorStop(1, "rgba(110,80,45,.8)");
        lg.globalAlpha = 0.35 + rnd() * 0.45;
        lg.fillStyle = gr; lg.fillRect(x + 1.5 * K, y + 1.5 * K, w - 3 * K, h - 3 * K);
        if (rnd() < 0.07) { lg.fillStyle = "rgba(40,30,20,.5)"; const px = x + w * (0.2 + rnd() * 0.5); lg.beginPath(); lg.arc(px, y + h * 0.45, w * 0.06, 0, 7); lg.fill(); lg.fillRect(px - w * 0.08, y + h * 0.52, w * 0.16, h * 0.48); }
        else if (rnd() < 0.08) { lg.fillStyle = "rgba(120,160,255,.55)"; lg.fillRect(x + 1.5 * K, y + 1.5 * K, w - 3 * K, h - 3 * K); }
      }
      lg.globalAlpha = 1;
      T[kind + "Lit"] = MC.tex(lc);
    }
    t.save(kind, kind.startsWith("glass") || kind === "terminal" ? 1.4 : 2.4);
  }
  ["glass", "glassGreen", "office", "apartment", "brick", "police", "warehouse", "terminal", "hangar"].forEach(facade);
  // MC.texMat(T.x, ...) anywhere in the city now gets the normal and roughness maps of T.x too.
  const plain = MC.texMat;
  MC.texMat = function (map, rough = 0.85, metal = 0, extra) {
    const n = Object.keys(T).find(k2 => T[k2] === map);
    if (n && T[n + "N"] && !(extra && extra.emissiveMap)) return MC.pbr(n, rough, metal, Object.assign({ bump: 1 }, extra || {}));
    return plain(map, rough, metal, extra);
  };

  // ---------- Water ripples (normal map) and shore foam ----------
  {
    const t = new Tx(512), a = fbm(512, 6, 5, 0.55), b = fbm(512, 14, 3);
    t.pass((i, x, y, c, d) => { d[i * 4] = clamp255((a[i] * 0.75 + b[i] * 0.25) * 255); });
    T.waterN2 = t.normal(5);
    const [fc, fg] = MC.canvas(256, 64), f = fbm(256, 8, 4);
    const im = fg.createImageData(256, 64);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4, edge = 1 - Math.abs(y / 63 - 0.5) * 2, v = f[(y * 4 % 256) * 256 + x];
      const al = Math.max(0, Math.min(1, (v - 0.42) * 3)) * Math.pow(edge, 0.7);
      im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = al * 255;
    }
    fg.putImageData(im, 0, 0);
    MC.FX.foamTex = MC.tex(fc);
  }
  // ---------- Polished stone floor tiles (1 m) and wooden planks ----------
  {
    const t = new Tx(S), vein = fbm(S, 4, 6), P = S / 4, gw = 1.2 * k;
    t.rect(0, 0, S, S, "#9a9690", 0.3, 0.5);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const v = 0.92 + rnd() * 0.08; t.rect(x * P + gw, y * P + gw, P - gw * 2, P - gw * 2, rgb(232 * v, 230 * v, 226 * v), 0.6, 0.08); }
    t.pass((i, x, y, a, d) => {
      const j = i * 4, vv = Math.abs(Math.sin(vein[i] * 28)), line = vv < 0.08 ? (0.08 - vv) * 260 : 0;
      for (let c = 0; c < 3; c++) a[j + c] = clamp255(a[j + c] - line * (c === 2 ? 0.7 : 1));
    });
    t.save("tiles", 1.5);
    const w = new Tx(256), gr = fbm(256, 4, 4);
    w.rect(0, 0, 256, 256, "#8a5a32", 0.5, 0.7);
    for (let y = 0; y < 256; y += 32) { const v = 0.85 + rnd() * 0.25; w.rect(0, y + 1, 256, 30, rgb(160 * v, 108 * v, 64 * v), 0.6, 0.65); w.rect(0, y + 31, 256, 1, "#3a2414", 0.3, 0.9); }
    w.pass((i, x, y, a, d) => { const j = i * 4, s2 = Math.sin(x * 0.18 + gr[i] * 22) * 10; for (let c = 0; c < 3; c++) a[j + c] = clamp255(a[j + c] + s2); });
    w.save("wood", 1.4);
  }
  // ---------- Bark ----------
  {
    const t = new Tx(256), n = fbm(256, 4, 4), st = fbm(256, 16, 3);
    t.rect(0, 0, 256, 256, "#5a4633", 0.5, 0.95);
    t.pass((i, x, y, a, d) => {
      const j = i * 4, ridge = Math.abs(Math.sin(x / 256 * Math.PI * 2 * 9 + st[i] * 7)), v = (n[i] - 0.5) * 40 - (1 - ridge) * 40;
      a[j] = clamp255(a[j] + v); a[j + 1] = clamp255(a[j + 1] + v * 0.85); a[j + 2] = clamp255(a[j + 2] + v * 0.7);
      d[j] = clamp255(ridge * 200 + (st[i] - 0.5) * 60);
    });
    t.save("bark", 3);
  }
  // ---------- Hill grass seen from afar, rock and snow for the mountains ----------
  {
    const t = new Tx(512), n = fbm(512, 4, 6), n2 = fbm(512, 16, 3);
    t.rect(0, 0, 512, 512, "#4f7a34", 0.5, 0.95);
    t.pass((i, x, y, a, d) => {
      const j = i * 4, v = (n[i] - 0.5) * 70, dry = Math.max(0, n2[i] - 0.55) * 2.5, dark = Math.max(0, 0.42 - n[i]) * 3;
      a[j] = clamp255(79 + v + dry * 70 - dark * 30); a[j + 1] = clamp255(122 + v * 0.9 + dry * 40 - dark * 30); a[j + 2] = clamp255(52 + v * 0.4 - dark * 20);
      d[j] = clamp255(128 + (n2[i] - 0.5) * 200);
    });
    t.save("hillGrass", 2);
    const r = new Tx(512), m = fbm(512, 4, 6), cr = cells(512, 60);
    r.rect(0, 0, 512, 512, "#7b7870", 0.5, 0.95);
    r.pass((i, x, y, a, d) => {
      const j = i * 4, strata = Math.sin(y / 512 * Math.PI * 2 * 14 + m[i] * 9) * 0.5 + 0.5, v = (m[i] - 0.5) * 70 + strata * 18 - (cr.edge[i] < 2 ? 30 : 0);
      a[j] = clamp255(118 + v); a[j + 1] = clamp255(114 + v); a[j + 2] = clamp255(108 + v * 1.05);
      d[j] = clamp255(m[i] * 160 + strata * 70 - (cr.edge[i] < 2 ? 60 : 0));
    });
    r.save("rock", 3);
  }
})();
