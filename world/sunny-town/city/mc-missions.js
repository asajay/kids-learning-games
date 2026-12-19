// Metro City jobs and services: cash, fuel, the petrol station, the paint shop, taxi jobs and checkpoint races.
// Press J (or the 📋 button) in a vehicle for the jobs menu.
(function () {
  const MC = window.MC; if (!MC.scene) return;
  const THREE = MC.THREE, W = MC.W, P = MC.People, scene = MC.scene, player = MC.player;
  const { clamp, pick, rr } = MC;
  const $ = id => document.getElementById(id);

  // ---------- Cash ----------
  MC.cash = Number(MC.ls.get("metro:cash", "150"));
  if (!isFinite(MC.cash)) MC.cash = 150;
  function showCash() { $("cash").textContent = `💵 ${Math.floor(MC.cash)}`; }
  MC.addCash = function (n) { MC.cash = Math.max(0, MC.cash + n); MC.ls.set("metro:cash", String(Math.floor(MC.cash))); showCash(); };
  showCash();
  function popup(msg, ms = 2200) { const p = $("popup"); p.textContent = msg; p.classList.add("show"); clearTimeout(popup.t); popup.t = setTimeout(() => p.classList.remove("show"), ms); }
  function chaChing() {
    const a = MC.audio && MC.audio(); if (!a) return;
    const t = a.ctx.currentTime;
    [880, 1320].forEach((f, i) => { const o = a.ctx.createOscillator(), g = a.ctx.createGain(); o.type = "triangle"; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t + i * 0.09); g.gain.exponentialRampToValueAtTime(0.15, t + i * 0.09 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.3); o.connect(g); g.connect(a.out); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.32); });
  }

  // ---------- Panel (jobs menu, paint colours) ----------
  const panel = document.createElement("div"); panel.className = "mc-talk"; panel.id = "shop"; panel.hidden = true; panel.setAttribute("role", "dialog");
  panel.innerHTML = '<h3 id="shop-title"></h3><p id="shop-text"></p><div id="shop-opts" class="mc-talk-opts"></div>';
  document.body.appendChild(panel);
  let panelKind = null;
  function openPanel(kind, title, text, opts) {
    panelKind = kind; panel.hidden = false; $("shop-title").textContent = title; $("shop-text").textContent = text;
    const box = $("shop-opts"); box.innerHTML = "";
    opts.forEach(([label, fn, style], i) => { const b = document.createElement("button"); b.type = "button"; b.textContent = `${i + 1}. ${label}`; if (style) b.style.cssText = style; b.addEventListener("click", () => { MC.sfx("click"); fn(); }); box.appendChild(b); });
  }
  function closePanel() { panel.hidden = true; panelKind = null; }
  MC.panel = { open: openPanel, close: closePanel, get kind() { return panelKind; }, get el() { return panel; } };
  MC.track = MC.track || (() => {});
  addEventListener("keydown", e => {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (!panel.hidden) { const n = Number(e.key); if (n >= 1 && n <= 9) { const b = $("shop-opts").children[n - 1]; if (b) { b.click(); e.preventDefault(); } } if (k === "escape") closePanel(); }
    if (k === "j" && !e.repeat) jobsMenu();
  });
  // Touch / mouse button for the jobs menu.
  const jobBtn = document.createElement("button"); jobBtn.className = "mc-icon"; jobBtn.type = "button"; jobBtn.textContent = "📋"; jobBtn.title = "Jobs (J)"; jobBtn.setAttribute("aria-label", "Jobs (J)");
  jobBtn.addEventListener("click", jobsMenu); $("mc-tools").prepend(jobBtn);
  // Mission line under the stats.
  const line = document.createElement("div"); line.className = "mc-mission"; line.hidden = true; document.body.appendChild(line);

  // ---------- Fuel ----------
  const usesFuel = v => v && v.def.rider !== "pedal";
  let lowWarned = false;
  function updateFuel(dt) {
    const v = player.vehicle;
    $("fuel").hidden = !usesFuel(v);
    if (!usesFuel(v)) return;
    if (v.fuel === undefined) v.fuel = 100;
    v.fuel = Math.max(0, v.fuel - Math.abs(v.speed) * dt * (v.def.bike ? 0.005 : 0.008));
    if (v.fuel <= 0) { v.speed = clamp(v.speed, -3, 3); }
    if (v.fuel < 15 && !lowWarned) { lowWarned = true; MC.toast(v.fuel <= 0 ? "Out of fuel! Crawl to the petrol station (west, by the beach road) or press J for roadside help." : "Low fuel! The petrol station is in the west, by the beach road.", 4200); }
    if (v.fuel > 20) lowWarned = false;
    const f = $("fuel"); f.textContent = `⛽ ${Math.ceil(v.fuel)}%`; f.style.color = v.fuel < 15 ? "#ff8787" : "";
    // At a pump: stop in a bay to fill up ($0.5 per percent).
    const bay = (W.fuelBays || []).find(b => v.x > b.x0 && v.x < b.x1 && v.z > b.z0 && v.z < b.z1);
    if (bay && Math.abs(v.speed) < 0.8 && v.fuel < 99.5) {
      if (MC.cash < 0.5) { if (!updateFuel.broke) { updateFuel.broke = true; MC.toast("Not enough cash for fuel. Do a taxi job (J)!"); } return; }
      const add = Math.min(100 - v.fuel, 14 * dt, MC.cash / 0.5);
      v.fuel += add; MC.addCash(-add * 0.5);
      MC.toast(`Filling up... ${Math.floor(v.fuel)}%  (💵 ${Math.floor(MC.cash)})`, 600);
      if (v.fuel >= 99.5) { v.fuel = 100; MC.toast("Tank full! Drive safe.", 2000); chaChing(); MC.track("fuel"); }
    } else updateFuel.broke = false;
  }

  // ---------- Paint shop ----------
  const COLOURS = [["Midnight black", 0x111214], ["Pearl white", 0xf1f3f5], ["Racing red", 0xc92a2a], ["Ocean blue", 0x1864ab], ["Lime green", 0x5c940d], ["Sunset orange", 0xe8590c], ["Royal purple", 0x6741d9], ["Silver", 0xc0c4c8], ["Gold", 0xc9a227]];
  let paintDone = null;
  function updatePaint() {
    const v = player.vehicle, z = W.paintZone;
    const inside = v && z && v.x > z.x0 && v.x < z.x1 && v.z > z.z0 && v.z < z.z1;
    if (!inside) { paintDone = null; if (panelKind === "paint") closePanel(); return; }
    if (Math.abs(v.speed) > 0.5 || paintDone === v || panelKind) return;
    paintDone = v;
    openPanel("paint", "🎨 Paint Shop", `New colour for your ${v.def.name.toLowerCase()}? $60 each. You have 💵 ${Math.floor(MC.cash)}.`, [
      ...COLOURS.map(([name, c]) => [name, () => {
        if (MC.cash < 60) { $("shop-text").textContent = "Sorry, that's $60. Earn some cash with a taxi job (J)."; return; }
        MC.addCash(-60); v.color = c; const pm = v.mesh.userData.paint; if (pm) pm.color.setHex(c);
        closePanel(); popup(`FRESH PAINT: ${name.toUpperCase()}`); chaChing(); MC.track("paint");
      }, `background:#${new THREE.Color(c).getHexString()};color:${c === 0xf1f3f5 || c === 0xc0c4c8 || c === 0xc9a227 ? "#111" : "#fff"}`]),
      ["No thanks", closePanel],
    ]);
  }

  // ---------- Markers (tall glowing columns, visible from far away) ----------
  const colTex = (() => { const [c, g] = MC.canvas(4, 128), gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.7, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(255,255,255,.9)"); g.fillStyle = gr; g.fillRect(0, 0, 4, 128); return MC.tex(c, false); })();
  function marker(color) {
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color, map: colTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const col = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 36, 20, 1, true).translate(0, 18, 0), m); g.add(col);
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.9, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false })); ring.position.y = 0.08; g.add(ring);
    g.visible = false; g.renderOrder = 3; scene.add(g); return g;
  }
  const mk1 = marker(0xffd43b), mk2 = marker(0x4dabf7);
  function place(mk, x, z) { mk.visible = true; mk.position.set(x, W.ground(x, z), z); }

  // ---------- Jobs ----------
  let job = null;
  function jobsMenu() {
    if (!panel.hidden && panelKind === "jobs") return closePanel();
    const v = player.vehicle, opts = [];
    if (job) opts.push([`Cancel the ${job.kind === "taxi" ? "taxi job" : "race"}`, () => { endJob("Job cancelled."); closePanel(); }]);
    else {
      opts.push(["🚕 Taxi job", () => { closePanel(); if (!v || !v.def.car) return MC.toast("You need a car for taxi jobs. Try the showroom or a parked car."); startTaxi(); }]);
      opts.push(["🏁 Checkpoint race", () => { closePanel(); if (!v) return MC.toast("Get on a vehicle first: car, motorbike or cycle."); startRace(); }]);
    }
    if (usesFuel(v) && v.fuel < 40) opts.push(["🔧 Roadside help: +40% fuel ($40)", () => { closePanel(); if (MC.cash < 40) return MC.toast("You need $40 for roadside help."); MC.addCash(-40); v.fuel = Math.min(100, v.fuel + 40); MC.toast("A mechanic tops you up. +40% fuel."); chaChing(); }]);
    if (MC.storyMenu) opts.unshift(["📖 Story missions", () => MC.storyMenu()]);
    if (window.SunnyRoad) opts.push(["🏆 Goals and Top 20", () => { if (MC.panel.close) MC.panel.close(); window.SunnyRoad.open(); }]);
    if (MC.questsMenu) opts.push([`⭐ Quests (${MC.questsDone()}/${MC.questCount()})`, () => MC.questsMenu()]);
    opts.push(["Where's the petrol station?", () => { $("shop-text").textContent = "West side of the city, on the corner by the beach road. The paint shop is right next to it. Drive into a pump bay and stop to fill up."; }]);
    opts.push(["Close", closePanel]);
    const best = Number(MC.ls.get("metro:raceBest", "0"));
    openPanel("jobs", "📋 Jobs", `Cash: 💵 ${Math.floor(MC.cash)}. Taxi jobs pay for quick, safe driving. Races pay more the faster you finish.${best ? ` Your best race: ${best.toFixed(1)} s.` : ""}`, opts);
  }
  function endJob(msg) {
    if (!job) return;
    if (job.pax) { const p = job.pax; if (!job.dropT) scene.remove(p); }
    job = null; mk1.visible = mk2.visible = false; line.hidden = true;
    if (msg) MC.toast(msg);
  }
  const FIRST = ["Maya", "Leo", "Zara", "Kabir", "Nina", "Omar", "Isla", "Ravi", "Sofia", "Dev", "Priya", "Tom", "Asha", "Noah", "Kiara"];
  // A spot on the road next to a sidewalk, plus where the passenger waits on the curb.
  function kerbSpot(minFrom, far) {
    for (let k = 0; k < 80; k++) {
      const b = pick(W.blocks), side = Math.floor(MC.rand() * 4);
      const t = rr(0.2, 0.8);
      let x, z, px, pz;
      if (side === 0) { x = b.x0 + t * b.w; z = b.z0 - 3.2; px = x; pz = b.z0 + 1.0; }
      else if (side === 1) { x = b.x0 + t * b.w; z = b.z1 + 3.2; px = x; pz = b.z1 - 1.0; }
      else if (side === 2) { x = b.x0 - 3.2; z = b.z0 + t * b.d; px = b.x0 + 1.0; pz = z; }
      else { x = b.x1 + 3.2; z = b.z0 + t * b.d; px = b.x1 - 1.0; pz = z; }
      if (Math.abs(x) > 235 || z < -235 || z > 168) continue;
      const d = minFrom ? Math.hypot(x - minFrom.x, z - minFrom.z) : 0;
      if (minFrom && (d < far[0] || d > far[1])) continue;
      if (W.hits(x, z, 1.4) || W.hits(px, pz, 0.45)) continue;
      return { x, z, px, pz, face: Math.atan2(x - px, z - pz) };
    }
    return null;
  }
  function startTaxi() {
    const v = player.vehicle, s = kerbSpot({ x: v.x, z: v.z }, [40, 160]);
    if (!s) return MC.toast("No fares right now. Try again in a moment.");
    const pax = P.make({}); pax.position.set(s.px, W.ground(s.px, s.pz), s.pz); pax.rotation.y = s.face; scene.add(pax);
    job = { kind: "taxi", stage: "pickup", spot: s, pax, name: pick(FIRST), t: 0 };
    place(mk1, s.x, s.z);
    MC.toast(`🚕 ${job.name} needs a ride. Drive to the yellow light and stop.`, 3500);
  }
  function startRace() {
    const v = player.vehicle, XR = W.XR || [-210, -140, -70, 0, 70, 140, 210], ZR = W.ZR || [-150, -80, -10, 60, 130, 165];
    // Start from the nearest junction, then pick 8 junctions in a row without going back.
    let bi = 0, bj = 0, bd = Infinity;
    XR.forEach((x, i) => ZR.forEach((z, j) => { const d = Math.hypot(x - v.x, z - v.z); if (d < bd) { bd = d; bi = i; bj = j; } }));
    const pts = []; let ci = bi, cj = bj, pi = -1, pj = -1;
    for (let k = 0; k < 9; k++) {
      const nb = [[ci + 1, cj], [ci - 1, cj], [ci, cj + 1], [ci, cj - 1]].filter(([i, j]) => i >= 0 && j >= 0 && i < XR.length && j < ZR.length && !(i === pi && j === pj));
      const [ni, nj] = pick(nb); pi = ci; pj = cj; ci = ni; cj = nj; pts.push([XR[ci], ZR[cj]]);
    }
    job = { kind: "race", pts, k: 0, t: 0, countdown: 3 };
    place(mk1, ...pts[0]); place(mk2, ...pts[1]);
    MC.toast("🏁 Checkpoint race! Drive through the yellow lights. Blue shows the one after.", 3500);
  }
  const arrowTo = (x, z) => {
    const cam = MC.camera, fx = -Math.sin(Math.atan2(cam.matrixWorld.elements[8], cam.matrixWorld.elements[10])), fz = -Math.cos(Math.atan2(cam.matrixWorld.elements[8], cam.matrixWorld.elements[10]));
    const dx = x - cam.position.x, dz = z - cam.position.z, a = Math.atan2(dx * fz - dz * fx, dx * fx + dz * fz);
    return ["⬆️", "↗️", "➡️", "↘️", "⬇️", "↙️", "⬅️", "↖️"][((Math.round(-a / (Math.PI / 4)) % 8) + 8) % 8];
  };
  function updateJob(dt) {
    if (!job) return;
    const v = player.vehicle;
    if (!v && !(job.kind === "taxi" && job.dropT)) return endJob(job.kind === "taxi" ? `${job.name} got out. Taxi job cancelled.` : "You left your vehicle. Race cancelled.");
    job.t += dt;
    if (job.kind === "taxi") {
      const s = job.spot, d = Math.hypot(v.x - s.x, v.z - s.z);
      MC.mapMarkers.push({ x: s.x, z: s.z, color: "#ffd43b", r: 5 });
      if (job.stage === "pickup") {
        P.pose(job.pax, { mode: "talk", phase: job.t * 4 });
        line.hidden = false; line.textContent = `🚕 Pick up ${job.name} · ${Math.round(d)} m ${arrowTo(s.x, s.z)}`;
        if (d < 7 && Math.abs(v.speed) < 1.5) {
          scene.remove(job.pax);
          const dest = kerbSpot({ x: s.x, z: s.z }, [110, 330]) || kerbSpot({ x: s.x, z: s.z }, [60, 400]);
          if (!dest) return endJob("Passenger changed their mind.");
          const dist = Math.hypot(dest.x - s.x, dest.z - s.z);
          Object.assign(job, { stage: "drop", spot: dest, fare: Math.round(30 + dist * 0.3), limit: Math.round(dist / 7 + 25), t: 0 });
          place(mk1, dest.x, dest.z);
          MC.toast(`${job.name}: "${pick(["Thanks! Can you hurry?", "Hi! Take me there please.", "Great, let's go!", "Careful driving, please!"])}"`, 3000);
        }
      } else if (job.stage === "drop") {
        const left = job.limit - job.t;
        line.hidden = false; line.textContent = `🚕 Drop off ${job.name} · ${Math.round(d)} m ${arrowTo(s.x, s.z)} · ⏱ ${left > 0 ? Math.ceil(left) + " s" : "late"}`;
        if (d < 7 && Math.abs(v.speed) < 1.5) {
          const pay = left > 0 ? job.fare + Math.round(left) : Math.round(job.fare * 0.6);
          MC.addCash(pay); chaChing(); popup(`FARE +$${pay}${left > 0 ? " · ON TIME!" : ""}`); MC.track("taxi");
          const pax = job.pax; pax.position.set(s.px, W.ground(s.px, s.pz), s.pz); pax.rotation.y = s.face + Math.PI; scene.add(pax);
          job.stage = "done"; job.dropT = 3; mk1.visible = false; line.hidden = true;
        }
      } else if (job.stage === "done") {
        job.dropT -= dt; const pax = job.pax;
        P.pose(pax, { mode: "stand", move: 0.6, phase: job.t * 7 });
        pax.position.x += Math.sin(pax.rotation.y) * 1.3 * dt; pax.position.z += Math.cos(pax.rotation.y) * 1.3 * dt;
        if (job.dropT <= 0) { scene.remove(pax); job = null; MC.toast("Press J for another job.", 2200); }
      }
    } else if (job.kind === "race") {
      const [x, z] = job.pts[job.k], d = Math.hypot(v.x - x, v.z - z);
      MC.mapMarkers.push({ x, z, color: "#ffd43b", r: 5 });
      line.hidden = false; line.textContent = `🏁 Checkpoint ${job.k + 1}/${job.pts.length} · ${Math.round(d)} m ${arrowTo(x, z)} · ⏱ ${job.t.toFixed(1)} s`;
      if (d < 8) {
        job.k++; MC.sfx("click");
        if (job.k >= job.pts.length) {
          const best = Number(MC.ls.get("metro:raceBest", "0")), tm = job.t, prize = Math.max(25, Math.round(220 - tm * 1.6));
          const nb = !best || tm < best; if (nb) MC.ls.set("metro:raceBest", tm.toFixed(2));
          MC.addCash(prize); chaChing(); popup(`FINISH! ${tm.toFixed(1)} s · +$${prize}${nb ? " · NEW BEST" : ""}`, 3000); MC.track("race");
          endJob(null);
        } else { place(mk1, ...job.pts[job.k]); if (job.pts[job.k + 1]) place(mk2, ...job.pts[job.k + 1]); else mk2.visible = false; }
      }
    }
  }

  MC.systems.push({
    update(dt, t) {
      updateFuel(dt); updatePaint(); updateJob(dt);
      // Markers slowly pulse.
      const s = 1 + Math.sin(t * 3) * 0.06; mk1.scale.set(s, 1, s); mk2.scale.set(s, 1, s);
      // Show the services on the minimap.
      if (W.spots.petrol) MC.mapMarkers.push({ x: W.spots.petrol.x, z: W.spots.petrol.z - 9, color: "#ff6b6b", r: 3 });
    },
  });
  // Shared kit for the story missions (mc-story.js).
  MC.jobKit = { marker, place, arrowTo, line, popup, chaChing, kerbSpot, busy: () => !!job };
  Object.assign(window.MetroCity || (window.MetroCity = {}), { jobs: { get job() { return job; }, startTaxi, startRace, jobsMenu, endJob } });
})();
