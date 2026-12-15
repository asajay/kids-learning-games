// Sunny Town city: the look of the air and light.
//   * Atmospheric fog for every material: thicker near the ground (height fog), sun-coloured towards the sun.
//   * A real sky shader: soft sun disc, moon with craters, twinkling stars and moving clouds that follow the
//     weather (more and darker clouds when it is cloudy or raining).
//   * A live reflection map made from that sky, so glass, cars and water reflect the sky of the moment.
//   * Ultra only: film-style post effects (anti-aliasing, ambient occlusion, bloom glow, colour grading,
//     vignette), real lights that hop between the street lamps nearest to you at night, car headlight beams,
//     and an automatic step-down of the heaviest effects if the computer struggles.
(function () {
  const MC = window.MC, THREE = MC.THREE, Q = MC.Q;
  const FX = MC.FX = {};

  // ---------- Shared uniforms (one object shared by every material, so one write updates them all) ----------
  // Plain {x,y,z} objects (not THREE vectors) are copied by reference when Three clones a material's uniforms.
  const U = FX.U = {
    fogSunDir: { value: { x: 0.4, y: 0.6, z: -0.6 } },
    fogSunCol: { value: { x: 1, y: 0.85, z: 0.6 } },
    // x: height falloff (1/m), y: density at ground (1/m), z: sun scatter strength, w: wetness 0..1 (rain).
    fogParams: { value: { x: 0.01, y: 0.0008, z: 0.55, w: 0 } },
  };
  for (const k of Object.keys(THREE.ShaderLib)) { const s = THREE.ShaderLib[k]; if (s.uniforms && s.uniforms.fogColor) Object.assign(s.uniforms, U); }
  Object.assign(THREE.UniformsLib.fog, U);
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = "#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogWorld;\n#endif\n";
  C.fog_vertex = "#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogWorld = transpose( mat3( viewMatrix ) ) * ( mvPosition.xyz - viewMatrix[ 3 ].xyz );\n#endif\n";
  C.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogWorld;
  uniform vec3 fogSunDir; uniform vec3 fogSunCol; uniform vec4 fogParams;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
#endif
`;
  C.fog_fragment = `#ifdef USE_FOG
  vec3 fogRay = vFogWorld - cameraPosition;
  float fogDist = length( fogRay );
  vec3 fogDir = fogRay / max( fogDist, 0.001 );
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, fogDist );
  #endif
  // Height fog: the air is thicker low down, so far streets fade into haze but tower tops stay crisp.
  float fogB = max( fogParams.x, 1e-4 );
  float fogK = fogDir.y * fogB * fogDist;
  float fogT = abs( fogK ) > 1e-3 ? ( 1.0 - exp( - fogK ) ) / fogK : 1.0 - 0.5 * fogK;
  float fogH = 1.0 - exp( - fogParams.y * exp( - fogB * max( cameraPosition.y, 0.0 ) ) * fogDist * fogT );
  fogFactor = 1.0 - ( 1.0 - fogFactor ) * ( 1.0 - fogH );
  // Looking towards the sun the haze glows with its colour.
  float fogS = pow( max( dot( fogDir, fogSunDir ), 0.0 ), 8.0 ) * fogParams.z;
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor + fogSunCol * fogS, fogFactor );
#endif
`;

  // Time for wind and water, shared with every shader that sways or ripples.
  // Where the plain distance fog starts (fraction of the view distance). The height fog adds haze before that.
  FX.fogNear = Q.tex > 1 ? 0.55 : 0.35;
  FX.fogFar = Q.tex > 1 ? 1.3 : 1;   // and where everything has faded out
  FX.time = { value: 0 };
  FX.wind = { value: 0.6 };

  // ---------- Sky ----------
  FX.makeSky = function (SUN_DIR, HORIZON) {
    const oct = Q.clouds | 0;
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      defines: { CLOUD_OCT: oct },
      uniforms: {
        top: { value: new THREE.Color(0x3d7cc9) }, hor: { value: HORIZON }, sun: { value: SUN_DIR }, glow: { value: 1 }, glowC: { value: new THREE.Color(1, 0.9, 0.7) },
        moon: { value: new THREE.Vector3(-0.35, 0.7, 0.62).normalize() }, uNight: { value: 0 }, uTime: FX.time,
        uCover: { value: 0.35 }, uCloudLit: { value: new THREE.Color(1, 1, 1) }, uCloudDark: { value: new THREE.Color(0.6, 0.66, 0.74) }, uDark: { value: 0 },
      },
      vertexShader: "varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }",
      fragmentShader: `
        uniform vec3 top; uniform vec3 hor; uniform vec3 sun; uniform float glow; uniform vec3 glowC; uniform vec3 moon;
        uniform float uNight; uniform float uTime; uniform float uCover; uniform vec3 uCloudLit; uniform vec3 uCloudDark; uniform float uDark;
        varying vec3 vD;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p) { float v = 0.0, a = 0.5; mat2 r = mat2(1.6, 1.2, -1.2, 1.6);
          for (int i = 0; i < CLOUD_OCT; i++) { v += a * vnoise(p); p = r * p; a *= 0.5; } return v; }
        void main() {
          vec3 d = normalize(vD);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 c = mix(hor, top, pow(h, 0.5));
          if (d.y < 0.0) c = mix(hor, hor * 0.72, clamp(-d.y * 5.0, 0.0, 1.0));
          float s = max(dot(d, sun), 0.0);
          // Bright air around the sun (matches the fog's sun glow), then the sun disc itself.
          c += glowC * (pow(s, 8.0) * 0.32 * (1.0 - h * 0.5) + pow(s, 64.0) * 0.35) * glow;
          float disc = smoothstep(0.99950, 0.99972, s);
          c += glowC * (disc * 24.0 + pow(s, 1200.0) * 3.0) * glow * (1.0 - uDark * 0.9);
          // Moon: a pale disc with soft grey craters and a faint halo.
          float m = dot(d, moon);
          if (uNight > 0.01) {
            float md = smoothstep(0.99930, 0.99948, m);
            vec3 mt = normalize(cross(moon, vec3(0.0, 1.0, 0.0))); vec3 mb = cross(mt, moon);
            vec2 mp = vec2(dot(d, mt), dot(d, mb)) * 300.0;
            float cr = vnoise(mp * 0.9) * 0.6 + vnoise(mp * 2.3) * 0.4;
            c = mix(c, vec3(0.92, 0.94, 1.0) * (0.72 + 0.28 * cr) * 1.6, md * uNight * (1.0 - uDark * 0.8));
            c += vec3(0.35, 0.45, 0.7) * pow(max(m, 0.0), 400.0) * 0.5 * uNight * (1.0 - uDark);
          }
          #if CLOUD_OCT > 0
          if (d.y > 0.0) {
            vec2 uv = d.xz / (d.y + 0.1) * 0.55 + vec2(uTime * 0.0035, uTime * 0.0012);
            float n = fbm(uv);
            float th = mix(0.62, 0.22, uCover);
            float dens = smoothstep(th, th + 0.28, n);
            // Light: thinner towards the sun means brighter edges (a cheap two-sample self-shadow).
            float n2 = fbm(uv + sun.xz * 0.08);
            float lit = clamp(0.55 + (n - n2) * 4.0, 0.0, 1.0);
            vec3 cc = mix(uCloudDark, uCloudLit, lit);
            cc += glowC * pow(s, 5.0) * 0.55 * glow * (1.0 - dens * 0.6);
            float fade = smoothstep(0.0, 0.16, d.y);
            c = mix(c, cc, dens * fade * 0.96);
          }
          #endif
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    return mat;
  };

  // ---------- Live reflection map from the sky ----------
  let pmrem = null, envRT = null, envScene = null, envMesh = null, envDirty = true, envT = 0;
  FX.initEnv = function (renderer, scene, skyMat) {
    pmrem = new THREE.PMREMGenerator(renderer);
    envScene = new THREE.Scene();
    envMesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat); envScene.add(envMesh);
    // A soft ground below the horizon, like grey-green city in the distance.
    FX.envGround = new THREE.Mesh(new THREE.CircleGeometry(100, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5f6a60 }));
    FX.envGround.position.y = -5; envScene.add(FX.envGround);
    FX.updateEnv(renderer, scene, true);
  };
  FX.markEnv = () => { envDirty = true; };
  FX.updateEnv = function (renderer, scene, force) {
    if (!pmrem || (!envDirty && !force)) return;
    envDirty = false;
    const old = envRT;
    envRT = pmrem.fromScene(envScene, 0.03, 1, 1000);
    scene.environment = envRT.texture;
    if (old) old.dispose();
  };
  // How often the reflections may refresh (seconds): never on Low, slowly on Medium.
  FX.envEvery = Q.tex <= 1 ? Infinity : Q.post ? 2 : Q.fancy ? 3 : 8;
  FX.tickEnv = function (dt, renderer, scene) {
    if ((envT -= dt) > 0 || !envDirty || FX.envEvery === Infinity) return;
    envT = FX.envEvery; FX.updateEnv(renderer, scene);
  };

  // ---------- Day/night hook (called at the end of MC.applyTime) ----------
  const tc = new THREE.Color(), lastSky = { top: new THREE.Color(), hor: new THREE.Color() };
  FX.afterTime = function (S, day, dusk) {
    const { sun, skyMat, HORIZON } = S, wx = MC.wx || { cloud: 0, rain: 0 };
    const sd = sun.position.clone().sub(sun.target.position).normalize();
    U.fogSunDir.value.x = skyMat.uniforms.sun.value.x; U.fogSunDir.value.y = skyMat.uniforms.sun.value.y; U.fogSunDir.value.z = skyMat.uniforms.sun.value.z;
    void sd;
    // Haze colour towards the sun: warm in the day, orange at sunset, cool blue moonlight at night.
    tc.setRGB(1, 0.78, 0.52).lerp(new THREE.Color(1, 0.5, 0.25), dusk).multiplyScalar(day * (1 - wx.cloud * 0.8));
    tc.lerp(new THREE.Color(0.12, 0.16, 0.28), (1 - day) * 0.6);
    U.fogSunCol.value.x = tc.r; U.fogSunCol.value.y = tc.g; U.fogSunCol.value.z = tc.b;
    const P = U.fogParams.value;
    P.y = (Q.tex <= 1 ? 0.0005 : 0.0008) * (1 + wx.cloud * 0.6 + wx.rain * 1.6) * (1 + dusk * 0.4);
    P.z = 0.55 * day + 0.15;
    P.w = wx.rain;
    if (FX.wet) FX.wet.value = wx.rain;
    // Clouds: cover follows the weather; colours follow the time of day.
    const u = skyMat.uniforms;
    u.uCover.value = 0.1 + wx.cloud * 0.75 + wx.rain * 0.12;
    u.uDark.value = wx.cloud * 0.85;
    u.uNight.value = MC.night;
    u.uCloudLit.value.setRGB(1, 1, 1).lerp(tc.setRGB(1, 0.62, 0.38), dusk * 0.8).lerp(tc.setRGB(0.12, 0.14, 0.2), 1 - day).lerp(tc.setRGB(0.55, 0.58, 0.62).multiplyScalar(0.3 + day * 0.7), wx.cloud * 0.75);
    u.uCloudDark.value.setRGB(0.58, 0.64, 0.72).lerp(tc.setRGB(0.45, 0.32, 0.4), dusk * 0.6).lerp(tc.setRGB(0.03, 0.04, 0.06), 1 - day).lerp(tc.setRGB(0.3, 0.32, 0.36).multiplyScalar(0.25 + day * 0.75), wx.cloud * 0.85);
    // Old puff clouds stay only when the sky has no cloud layer (Low).
    if (Q.clouds > 0 && MC.W.clouds) MC.W.clouds.visible = false;
    // Refresh reflections when the sky colour has really changed.
    if (Math.abs(lastSky.top.r - u.top.value.r) + Math.abs(lastSky.top.b - u.top.value.b) + Math.abs(lastSky.hor.g - HORIZON.g) > 0.01) {
      lastSky.top.copy(u.top.value); lastSky.hor.copy(HORIZON); envDirty = true;
    }
    if (FX.envGround) FX.envGround.material.color.setRGB(0.2, 0.23, 0.21).multiplyScalar(0.15 + day * 0.85);
    FX.onTimePost(day, dusk, wx);
  };

  // ---------- Water: a second ripple layer moving the other way, so the surface never looks like a tile ----------
  FX.waterMat = function (mat) {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uT = FX.time;
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uT;")
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        #ifdef USE_NORMALMAP_TANGENTSPACE
        { vec3 n2 = texture2D(normalMap, vNormalMapUv * 0.29 + vec2(uT * 0.006, -uT * 0.004)).xyz * 2.0 - 1.0;
          vec3 n3 = texture2D(normalMap, vNormalMapUv * 2.3 + vec2(-uT * 0.02, uT * 0.013)).xyz * 2.0 - 1.0;
          normal = normalize(normal + tbn * vec3((n2.xy * 0.9 + n3.xy * 0.35) * normalScale, 0.0)); }
        #endif`);
    };
    mat.customProgramCacheKey = () => "water2";
    return mat;
  };

  // ---------- Ultra: post effects ----------
  const post = FX.post = { on: false, ready: false, ao: null, bloom: null, grade: null, composer: null, level: 0 };
  FX.noAO = new Set();    // see-through or swaying things the ambient occlusion pass must not see (leaf cards, rain)
  FX.initPost = function (renderer, scene, camera) {
    if (!Q.post) return;
    const v = window.APP_VERSION ? "?v=" + window.APP_VERSION : "";
    import("../vendor/three-city-fx.js" + v).then(mod => {
      const { EffectComposer, RenderPass, ShaderPass, OutputPass, UnrealBloomPass, GTAOPass } = mod;
      FX.mod = mod;
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
      const composer = new EffectComposer(renderer, rt);
      composer.addPass(new RenderPass(scene, camera));
      // Ambient occlusion: soft contact darkening in corners, under cars, round kerbs and people's feet.
      let ao = null;
      try {
        ao = new GTAOPass(scene, camera, size.x, size.y);
        ao.output = GTAOPass.OUTPUT.Default;
        ao.blendIntensity = 0.85;
        ao.updateGtaoMaterial({ radius: 1.1, distanceExponent: 1.5, thickness: 2.0, scale: 1.1, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
        ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
        // Cut-out leaves and grass go into the AO normal pass as real cut-out shapes (with the same sway), not
        // as solid cards and not missing: missing leaves let walls and fences behind them darken the leaves in front.
        const aoMats = new Map();
        const aoMat = src => {
          let m = aoMats.get(src);
          if (m) return m;
          const wd = src.userData.wind;
          m = new THREE.MeshNormalMaterial({ side: src.side });
          m.onBeforeCompile = sh => {
            sh.uniforms.uT = FX.time; sh.uniforms.uWind = FX.wind; sh.uniforms.uMap = { value: src.map }; sh.uniforms.uCut = { value: src.alphaTest };
            sh.uniforms.uMapM = { value: src.map.matrix };
            sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT; uniform float uWind; uniform mat3 uMapM; varying vec2 vLUv;")
              .replace("#include <begin_vertex>", `#include <begin_vertex>
                vLUv = (uMapM * vec3(uv, 1.0)).xy;
                ${wd ? `vec3 ip = vec3(0.0);
                #ifdef USE_INSTANCING
                  ip = instanceMatrix[3].xyz;
                #endif
                float sway = (sin(uT * 1.25 + ip.x * 0.21 + ip.z * 0.17) * 0.65 + sin(uT * 2.7 + ip.x * 0.5 + ip.z * 0.3) * 0.25) * uWind;
                float hk = max(position.y - ${wd.base.toFixed(2)}, 0.0) * ${wd.amp.toFixed(3)};
                transformed.x += sway * hk; transformed.z += sway * hk * 0.6;
                transformed += objectNormal * sin(uT * 5.5 + position.x * 3.1 + position.z * 2.3 + ip.x) * ${wd.flutter.toFixed(3)} * uWind;` : ""}`);
            sh.fragmentShader = sh.fragmentShader.replace("void main() {", "uniform sampler2D uMap; uniform float uCut; varying vec2 vLUv;\nvoid main() {")
              .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n if (texture2D(uMap, vLUv).a < uCut) discard;");
          };
          m.customProgramCacheKey = () => "aoLeaf" + (wd ? wd.amp + "_" + wd.base + "_" + wd.flutter : "");
          aoMats.set(src, m); return m;
        };
        const origRO = ao._renderOverride.bind(ao);
        // Reused every frame (no garbage). AO only matters close up: its radius is about a metre, so things more
        // than AO_FAR metres away are left out of this pass (they were nearly half its triangles).
        const swapped = [], hidden = [], AO_FAR = 140, sph = new THREE.Sphere();
        ao._renderOverride = function (r, mat, rt, cc, ca) {
          if (mat !== ao.normalMaterial) return origRO(r, mat, rt, cc, ca);
          // Per-object materials instead of scene.overrideMaterial.
          swapped.length = 0; hidden.length = 0;
          const cp = camera.position;
          scene.traverseVisible(o => {
            if (!o.isMesh) return;
            const g = o.geometry;
            if (g && !o.isSkinnedMesh && o.frustumCulled !== false) {
              if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); sph.copy(o.boundingSphere); }
              else { if (!g.boundingSphere) g.computeBoundingSphere(); sph.copy(g.boundingSphere); }
              sph.applyMatrix4(o.matrixWorld);
              if (sph.center.distanceTo(cp) - sph.radius > AO_FAR) { o.visible = false; hidden.push(o); return; }
            }
            if (FX.noAO.has(o)) {
              const src = o.material;
              if (src && !Array.isArray(src) && src.userData.aoCut && src.map) { swapped.push(o, src); o.material = aoMat(src); }
              else { o.visible = false; hidden.push(o); }
            } else { swapped.push(o, o.material); o.material = mat; }
          });
          const sv = scene.overrideMaterial;
          ao.scene.overrideMaterial = null;
          const ovr = Object.getOwnPropertyDescriptor(ao.scene, "overrideMaterial");
          // origRO sets scene.overrideMaterial = mat; block that for this call only.
          Object.defineProperty(ao.scene, "overrideMaterial", { configurable: true, get: () => null, set: () => {} });
          // inMirror: the mirror water must not draw its reflection again inside this pass (it did, a whole extra
          // scene render every frame).
          const wasMirror = FX.inMirror; FX.inMirror = true;
          try { origRO(r, mat, rt, cc, ca); }
          finally {
            FX.inMirror = wasMirror;
            if (ovr) Object.defineProperty(ao.scene, "overrideMaterial", ovr); else delete ao.scene.overrideMaterial;
            ao.scene.overrideMaterial = sv;
            for (let i = 0; i < swapped.length; i += 2) swapped[i].material = swapped[i + 1];
            for (const o of hidden) o.visible = true;
          }
        };
        // Half-size AO buffers: four times cheaper, and the blur hides the difference.
        const setSize = ao.setSize.bind(ao); ao.setSize = (w, h) => setSize(Math.ceil(w / 2), Math.ceil(h / 2));
        composer.addPass(ao);
      } catch (e) { console.warn("AO off:", e.message); ao = null; }
      // Bloom: bright things (sun, lamps, lit windows, headlights, neon) glow softly.
      const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.32, 0.55, 0.92);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      // Grading + vignette in display space.
      const grade = new ShaderPass({
        uniforms: { tDiffuse: { value: null }, uSat: { value: 1.08 }, uCon: { value: 1.06 }, uVig: { value: 0.28 }, uTint: { value: new THREE.Color(1, 1, 1) }, uRain: { value: 0 }, uTime: FX.time },
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: `
          uniform sampler2D tDiffuse; uniform float uSat; uniform float uCon; uniform float uVig; uniform vec3 uTint; uniform float uRain; uniform float uTime;
          varying vec2 vUv;
          void main() {
            vec4 t = texture2D(tDiffuse, vUv);
            vec3 c = t.rgb;
            float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
            c = mix(vec3(l), c, uSat);
            c = (c - 0.5) * uCon + 0.5;
            c *= uTint;
            vec2 q = vUv - 0.5; float v = 1.0 - dot(q, q) * uVig * 2.2;
            c *= clamp(v, 0.0, 1.0);
            // Fine film grain (very light) so big flat areas don't band.
            float g = fract(sin(dot(vUv * 1000.0 + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
            c += (g - 0.5) * 0.012;
            gl_FragColor = vec4(clamp(c, 0.0, 1.0), t.a);
          }`,
      });
      composer.addPass(grade);
      Object.assign(post, { on: true, ready: true, ao, bloom, grade, composer, rt });
      for (const fn of waiting.splice(0)) { try { fn(mod); } catch (e) { console.warn("Ultra extra failed:", e); } }
      FX.resize(innerWidth, innerHeight);
      FX.applyPostLevel();
    }).catch(e => { console.warn("Ultra effects could not load:", e); post.on = false; });
  };
  // Run fn(module) once the Ultra effects module is loaded (never on other levels).
  const waiting = [];
  FX.whenReady = fn => { if (FX.mod) fn(FX.mod); else if (Q.post) waiting.push(fn); };
  FX.render = function (renderer, scene, camera, dt) {
    if (post.on && post.ready) post.composer.render(dt);
    else renderer.render(scene, camera);
  };
  FX.resize = function (w, h) {
    if (post.ready) { post.composer.setPixelRatio(MC.renderer.getPixelRatio()); post.composer.setSize(w, h); }
  };
  // Auto step-down when Ultra is too slow: 1 = no AO, 2 = smaller bloom, 3 = no post at all (plain High look).
  FX.applyPostLevel = function () {
    if (!post.ready) return;
    if (post.ao) post.ao.enabled = post.level < 1;
    post.bloom.enabled = post.level < 3;
    post.on = post.level < 3;
  };
  FX.stepDown = function () {
    if (!Q.post || !post.ready || post.level >= 3) return false;
    post.level++; FX.applyPostLevel();
    if (MC.toast) MC.toast(post.level === 1 ? "🌟 Ultra: soft shadows in corners off to keep it smooth" : post.level === 2 ? "🌟 Ultra: lighter glow to keep it smooth" : "🌟 Ultra: film effects off to keep it smooth");
    return true;
  };
  FX.onTimePost = function (day, dusk, wx) {
    if (!post.ready) return;
    post.bloom.strength = 0.22 + (1 - day) * 0.55 + dusk * 0.1;
    post.bloom.threshold = 0.95 - (1 - day) * 0.35;
    const g = post.grade.uniforms;
    g.uSat.value = 1.1 - wx.cloud * 0.12 - (1 - day) * 0.08;
    g.uCon.value = 1.06 + dusk * 0.04;
    g.uTint.value.setRGB(1, 1, 1).lerp(tc.setRGB(1.04, 0.98, 0.92), dusk).lerp(tc.setRGB(0.92, 0.97, 1.06), (1 - day) * 0.8).lerp(tc.setRGB(0.97, 0.99, 1.02), wx.rain * 0.6);
    if (post.ao) post.ao.blendIntensity = 0.85 * (0.45 + day * 0.55);
  };

  // ---------- Ultra: real lamp light at night ----------
  // A fixed pool of point lights (the count never changes, so shaders never rebuild) jumps to the street lamps
  // closest to the camera a few times a second. Far lamps keep their cheap glowing pool decal.
  const pool = FX.lampPool = [];
  let poolT = 0, night = 0, headL = null;
  FX.initLights = function (scene) {
    if (!Q.lights) return;
    for (let i = 0; i < Q.lights; i++) {
      const l = new THREE.PointLight(0xffd29a, 0, 24, 1.6);
      l.position.set(0, -50, 0); scene.add(l); pool.push(l);
    }
    // Headlights for the vehicle you drive (two spot lights; zero when off).
    headL = [0, 1].map(() => { const s = new THREE.SpotLight(0xfff4e0, 0, 60, 0.42, 0.55, 1.3); scene.add(s); scene.add(s.target); return s; });
    FX.headLights = headL;
    setLightsVisible(false);
  };
  // In daylight the lamp and headlight lights are switched off completely (not just dimmed to zero): every light
  // in the scene costs shading work on every pixel of every surface, even at zero brightness. The night shader
  // variants are compiled ahead of time at dusk so switching them on later doesn't stutter.
  let lightsVis = true, precompiled = false;
  const setLightsVisible = v => { lightsVis = v; for (const l of pool) l.visible = v; if (headL) for (const s of headL) s.visible = v; };
  FX.updateLights = function (dt, cam, player) {
    if (!pool.length) return;
    night = MC.night || 0;
    if (!precompiled && night > 0.08 && MC.renderer && MC.renderer.compileAsync) {
      precompiled = true;
      const was = lightsVis; setLightsVisible(true);
      try { MC.renderer.compileAsync(MC.scene, cam).catch(() => {}); } catch (e) { /* older browsers: compile on first use */ }
      setLightsVisible(was);
    }
    const want = lightsVis ? night > 0.2 : night > 0.25;
    if (want !== lightsVis) setLightsVisible(want);
    if (!want) return;
    const on = night > 0.3, k = Math.min(1, (night - 0.3) * 2.5);
    if ((poolT -= dt) <= 0) {
      poolT = 0.3;
      const spots = MC.W.lampSpots || [], cx = cam.position.x, cz = cam.position.z;
      // Prefer lamps in front of the camera.
      const me = cam.matrixWorld.elements, fl = Math.hypot(me[8], me[10]) || 1, fx = -me[8] / fl, fz = -me[10] / fl;
      const best = [];
      for (const s of spots) {
        const dx = s.x - cx, dz = s.z - cz, d2 = dx * dx + dz * dz;
        if (d2 > 90 * 90) continue;
        const ahead = dx * fx + dz * fz;
        best.push([d2 * (ahead < -10 ? 3 : 1), s]);
      }
      best.sort((a, b) => a[0] - b[0]);
      pool.forEach((l, i) => { const s = best[i] && best[i][1]; if (s) { l.position.set(s.x, s.y - 0.4, s.z); l.userData.on = 1; } else { l.userData.on = 0; } });
    }
    for (const l of pool) l.intensity = on && l.userData.on ? 26 * k : 0;
    // Headlights follow the player's vehicle.
    const v = player && player.vehicle;
    if (headL) {
      if (v && v.mesh && on) {
        const yaw = v.yaw ?? v.mesh.rotation.y, sx = Math.sin(yaw), cz = Math.cos(yaw), y = (v.y ?? 0) + 0.8;
        headL.forEach((s, i) => {
          const side = (i ? 0.7 : -0.7);
          s.position.set(v.x + sx * 2 + cz * side, y, v.z + cz * 2 - sx * side);
          s.target.position.set(v.x + sx * 30 + cz * side, y - 2.2, v.z + cz * 30 - sx * side);
          s.intensity = 60 * k;
        });
      } else headL.forEach(s => { s.intensity = 0; });
    }
  };
})();
