// Road Race engine: the road, your car, traffic, fuel cans, maths signs, and drawing it all on the canvas.
// World units are metres. z is distance along the road, x is sideways (negative = left).
(function () {
  const RR = window.RoadRace;
  const LANE = 3.5, PW = 1.9, PL = 4.3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  const cv = document.getElementById("road");
  let g = cv.getContext("2d");
  let W = 0, H = 0, DPR = 1, touchUI = false;

  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = cv.clientWidth || innerWidth; H = cv.clientHeight || innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  }
  addEventListener("resize", resize);
  resize();

  // ---------- Input: keyboard, touch buttons, tilt ----------
  const input = { left: false, right: false, gas: false, brake: false, tilt: null };
  const KEYS = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right",
    ArrowUp: "gas", w: "gas", W: "gas", ArrowDown: "brake", s: "brake", S: "brake", " ": "brake" };
  addEventListener("keydown", e => { const k = KEYS[e.key]; if (k && S && !S.bot) { input[k] = true; e.preventDefault(); } });
  addEventListener("keyup", e => { const k = KEYS[e.key]; if (k) input[k] = false; });
  addEventListener("blur", () => { input.left = input.right = input.gas = input.brake = false; });

  function bindHold(el, key) {
    const ids = new Set();
    const set = () => { input[key] = ids.size > 0; el.classList.toggle("down", ids.size > 0); };
    el.addEventListener("pointerdown", e => { e.preventDefault(); ids.add(e.pointerId); try { el.setPointerCapture(e.pointerId); } catch {} set(); window.RaceAudio.unlock(); });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(t => el.addEventListener(t, e => { ids.delete(e.pointerId); set(); }));
    el.addEventListener("contextmenu", e => e.preventDefault());
  }

  let tiltOn = false;
  function onTilt(e) {
    if (!tiltOn) return;
    const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    let v = ang === 90 ? e.beta : ang === -90 || ang === 270 ? -e.beta : e.gamma;
    input.tilt = v == null ? null : clamp(v / 18, -1, 1);
  }
  async function setTilt(want) {
    if (want && window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === "function") {
      try { if (await DeviceOrientationEvent.requestPermission() !== "granted") want = false; } catch { want = false; }
    }
    tiltOn = !!want && "DeviceOrientationEvent" in window;
    if (!tiltOn) input.tilt = null;
    return tiltOn;
  }
  addEventListener("deviceorientation", onTilt);

  // ---------- Race state ----------
  let S = null;
  let st = window.BrainSettings.get(), TN = RR.tune(st);
  const ev = {}; // callbacks set by the screens: onEnd, onHud, onToast, onBanner
  const fire = (n, ...a) => ev[n] && ev[n](...a);

  function laneX(i) { return -S.lanes * LANE / 2 + LANE * (i + 0.5); }
  function curveAt(z) {
    if (!S || !S.cfg.curve) return 0;
    const ramp = clamp((z - 40) / 160, 0, 1);
    return S.cfg.curve * ramp * (0.7 * Math.sin(z / 90 + S.phase0) + 0.3 * Math.sin(z / 37 + 1.3 + S.phase0));
  }

  function start(cfg, opts = {}) {
    st = window.BrainSettings.get(); TN = RR.tune(st);
    const mode = RR.MODES[cfg.mode];
    const own = mode.traffic === "two" ? [0, 1] : [...Array(mode.lanes).keys()];
    S = {
      cfg, mode, lanes: mode.lanes, own, opp: mode.traffic === "two" ? [2, 3] : [],
      bot: !!opts.bot, test: !!opts.test, car: opts.car || RR.CARS[0], autoGas: opts.autoGas ?? TN.autoGas, laneAssist: TN.laneAssist,
      maths: cfg.maths && opts.maths !== false, phase0: Math.random() * 6,
      z: 0, x: 0, v: 0, vx: 0, fuel: 100, t: 0, timeLeft: cfg.time, bumps: 0, cans: 0, mathsRight: 0, mathsAsked: 0,
      cars: [], items: [], gates: [], parts: [], boost: 0, invuln: 0, shake: 0, edge: false, wrong: false, wrongT: 0,
      state: opts.bot ? "run" : "count", count: 3.6, lastBeep: 4, done: null, lowWarned: false, nextCan: 0, nextGate: 0,
      spawnCd: 0, lastTick: 99, blinkT: 0,
    };
    S.x = laneX(mode.traffic === "two" ? 0 : Math.floor((mode.lanes - 1) / 2));
    S.canGap = Math.max(70, cfg.range * 0.25);
    S.nextCan = Math.min(140, S.canGap);
    S.gateGap = Math.max(220, TN.maxV * 14);
    S.nextGate = Math.max(260, TN.maxV * 9);
    // A few cars already on the road at the start.
    if (mode.traffic !== "none") for (let i = 0; i < 6; i++) spawnCar(true);
    window.RaceAudio.engineStop();
    if (!S.bot) window.RaceAudio.engineStart();
    return S;
  }

  // ---------- Traffic ----------
  const COLORS = ["#4dabf7", "#ffd43b", "#69db7c", "#f783ac", "#ff922b", "#adb5bd", "#e599f7", "#63e6be", "#ffffff", "#495057"];
  function aheadVisible() { return playerY() / ppm(); }
  function spawnCar(initial) {
    const two = S.mode.traffic === "two";
    const oncoming = two && Math.random() < 0.62;
    const lanes = oncoming ? S.opp : S.own;
    const lane = lanes[Math.floor(Math.random() * lanes.length)];
    const r = Math.random();
    const kind = r < 0.1 ? "truck" : r < 0.25 ? "van" : "car";
    const dims = { car: [1.9, 4.3], van: [2.0, 5.2], truck: [2.3, 8.5] }[kind];
    const dir = oncoming ? -1 : 1;
    const base = TN.maxV * (oncoming ? rnd(0.5, 0.72) : rnd(0.42, 0.68)) * (kind === "truck" ? 0.82 : 1);
    const vis = aheadVisible();
    const z = initial ? S.z + rnd(25, vis + 120) : S.z + vis + rnd(15, 90);
    const c = { lane, x: laneX(lane), tx: laneX(lane), z, v: base, cruise: base, dir, w: dims[0], l: dims[1], kind,
      color: kind === "truck" ? ["#f8f9fa", "#ffe066", "#a5d8ff"][Math.floor(Math.random() * 3)] : COLORS[Math.floor(Math.random() * COLORS.length)],
      brake: false, blink: 0, honk: 0 };
    // Keep a safe gap from every car already in that lane, and from you.
    if (Math.abs(c.z - S.z) < 20 && Math.abs(c.x - (S.x - curveAt(S.z))) < 3) return false;
    for (const o of S.cars) if (Math.abs(o.x - c.x) < 2.6 && Math.abs(o.z - c.z) < (o.l + c.l) / 2 + 14) return false;
    // Never block every lane at once: always leave a way through.
    if (c.dir > 0 && S.cars.filter(o => o.dir > 0 && Math.abs(o.z - c.z) < 14).length >= S.own.length - 1) return false;
    S.cars.push(c);
    return true;
  }

  function overlapX(a, ax, bw, bx) { return Math.abs(ax - bx) < (a + bw) / 2 + 0.35; }

  function updateTraffic(dt) {
    if (S.mode.traffic === "none") return;
    const prel = S.x - curveAt(S.z);
    // Spawn to keep the road about as busy as the level asks.
    const want = Math.round(S.cfg.density * 8 * TN.traffic * (S.mode.traffic === "two" ? 1.6 : 1));
    S.spawnCd -= dt;
    if (S.spawnCd <= 0 && S.cars.length < want) { if (spawnCar(false)) S.spawnCd = rnd(0.4, 1.2); else S.spawnCd = 0.2; }

    for (const c of S.cars) {
      // Find whoever is just ahead of this car in its lane (another car, or you).
      let gap = Infinity, lv = c.cruise;
      for (const o of S.cars) {
        if (o === c || !overlapX(c.w, c.x, o.w, o.x) && !overlapX(c.w, c.tx, o.w, o.x) && !overlapX(c.w, c.x, o.w, o.tx)) continue;
        const d = (o.z - c.z) * c.dir;
        if (d <= 0) continue;
        const gp = d - (o.l + c.l) / 2;
        if (gp < gap) { gap = gp; lv = o.v * o.dir * c.dir; }
      }
      if (overlapX(c.w, c.x, PW, prel) || overlapX(c.w, c.tx, PW, prel)) {
        const d = (S.z - c.z) * c.dir;
        if (d > 0) { const gp = d - (PL + c.l) / 2; if (gp < gap) { gap = gp; lv = S.v * c.dir; } }
        if (c.dir < 0 && d > 0 && d < 45 && c.honk <= 0) { c.honk = 2.5; if (!S.bot) window.RaceAudio.play("horn"); }
      }
      c.honk -= dt;
      const safe = 5 + c.v * 0.9;
      let desired = c.cruise;
      if (gap < safe) desired = Math.max(0, Math.min(c.cruise, lv - (safe - gap) * 0.6));
      if (gap < 2.5) desired = 0;
      const dv = desired - c.v;
      c.v += clamp(dv, -(gap < 6 ? 16 : 9) * dt, 3 * dt);
      c.v = Math.max(0, c.v);
      c.brake = dv < -0.5;
      c.z += c.v * c.dir * dt;

      // One-way street: slow cars sometimes change lanes, after checking both lanes are clear.
      if (S.mode.laneChange && c.x === c.tx && gap < safe + 12 && c.v < c.cruise * 0.85 && Math.random() < 0.5 * dt) {
        const opts = [c.lane - 1, c.lane + 1].filter(l => S.own.includes(l));
        const nl = opts[Math.floor(Math.random() * opts.length)];
        if (nl !== undefined) {
          const nx = laneX(nl);
          let free = !(Math.abs(nx - prel) < 3 && Math.abs(S.z - c.z) < (PL + c.l) / 2 + 14);
          for (const o of S.cars) if (o !== c && (Math.abs(o.x - nx) < 2.6 || Math.abs(o.tx - nx) < 2.6) && Math.abs(o.z - c.z) < (o.l + c.l) / 2 + 12) free = false;
          if (free) { c.tx = nx; c.lane = nl; c.blink = 0.8; }
        }
      }
      if (c.x !== c.tx) {
        const step = 1.4 * dt;
        c.x = Math.abs(c.tx - c.x) <= step ? c.tx : c.x + Math.sign(c.tx - c.x) * step;
      } else if (c.blink > 0) c.blink -= dt;
    }
    // Safety net: never let two cars overlap.
    for (let pass = 0; pass < 2; pass++) for (const a of S.cars) for (const b of S.cars) {
      if (a === b || a.dir !== b.dir || !overlapX(a.w, a.x, b.w, b.x)) continue;
      const need = (a.l + b.l) / 2 + 0.3;
      const d = (b.z - a.z) * a.dir;
      if (d >= 0 && d < need) { a.z = b.z - need * a.dir; a.v = Math.min(a.v, b.v); }
    }
    const vis = aheadVisible();
    S.cars = S.cars.filter(c => c.z > S.z - 50 && c.z < S.z + vis + 260);
  }

  // ---------- Fuel cans and maths signs ----------
  function updateItems() {
    const vis = aheadVisible();
    const end = S.cfg.dist ? S.cfg.dist - 30 : Infinity;
    while (S.nextCan < S.z + vis + 120 && S.nextCan < end) {
      let z = S.nextCan;
      if (S.gates.some(gt => Math.abs(gt.z - z) < 35)) z += 40;
      const lane = S.own[Math.floor(Math.random() * S.own.length)];
      S.items.push({ type: "can", z, x: laneX(lane), got: false, bob: Math.random() * 6 });
      S.nextCan += S.canGap * rnd(0.75, 1.15);
    }
    if (S.maths) {
      while (S.nextGate < S.z + vis + 400 && S.nextGate < (S.cfg.dist ? S.cfg.dist - 120 : Infinity)) {
        const q = RR.question(st), a = RR.answers(q, S.own.length);
        S.gates.push({ z: S.nextGate, q, list: a.list, right: a.right, shown: false, done: false, result: null });
        S.nextGate += S.gateGap * rnd(0.85, 1.15);
      }
    }
    S.items = S.items.filter(it => it.z > S.z - 30 && !it.got);
    S.gates = S.gates.filter(gt => gt.z > S.z - 60);
  }

  function nearestOwnLane(rel) {
    let best = S.own[0], bd = Infinity;
    for (const l of S.own) { const d = Math.abs(laneX(l) - rel); if (d < bd) { bd = d; best = l; } }
    return best;
  }

  // ---------- A simple autopilot, used for the menu background and for testing ----------
  function botInput() {
    const prel = S.x - curveAt(S.z);
    const lane = nearestOwnLane(prel);
    const blocked = l => {
      const lx = laneX(l);
      return S.cars.some(c => Math.abs(c.x - lx) < 2.7 && c.z > S.z - 9 && c.z < S.z + 32 + S.v * 0.6) ||
        S.cars.some(c => Math.abs(c.tx - lx) < 2.7 && c.z > S.z - 9 && c.z < S.z + 20);
    };
    let target = S.botLane ?? lane;
    const gt = S.gates.find(x => !x.done && x.z > S.z && x.z - S.z < 120);
    const can = S.items.find(it => it.z > S.z + 5 && it.z - S.z < 70);
    if (gt && !blocked(S.own[gt.right])) target = S.own[gt.right];
    else if (S.fuel < 85 && can) { const cl = S.own.find(l => Math.abs(laneX(l) - can.x) < 0.1); if (cl !== undefined && !blocked(cl)) target = cl; }
    if (blocked(target)) {
      const alt = S.own.filter(l => !blocked(l)).sort((a, b) => Math.abs(a - lane) - Math.abs(b - lane))[0];
      if (alt !== undefined) target = alt;
    }
    S.botLane = target;
    const dx = laneX(target) - prel;
    const ahead = S.cars.filter(c => Math.abs(c.x - prel) < 2.4 && c.z > S.z && c.z - S.z < 6 + PL + S.v * 0.5);
    return { steer: clamp(dx * 0.9, -1, 1), gas: !ahead.length, brake: ahead.length > 0 && ahead.some(c => c.z - S.z < PL + 3 + S.v * 0.25) };
  }

  // ---------- Your car ----------
  function updatePlayer(dt) {
    let steer, gas, brake;
    if (S.bot) ({ steer, gas, brake } = botInput());
    else {
      steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (!steer && input.tilt != null && Math.abs(input.tilt) > 0.08) steer = input.tilt;
      brake = input.brake;
      gas = S.autoGas ? !brake : input.gas;
    }
    if (S.state !== "run") { gas = false; brake = true; steer = 0; }
    if (S.fuel <= 0) gas = false;

    let vmax = TN.maxV * (S.boost > 0 ? 1.3 : 1);
    if (S.edge) vmax *= 0.65;
    if (S.wrong) vmax *= 0.55;
    const acc = TN.maxV / 3.2;
    if (brake) S.v -= 14 * dt;
    else if (gas && S.v < vmax) S.v += acc * dt * (1.15 - 0.55 * S.v / vmax);
    else S.v -= (S.v > vmax ? 7 : 1.4) * dt;
    S.v = Math.max(0, S.v);

    let rel = S.x - curveAt(S.z);
    const maxLat = Math.min(5.5, 0.9 + S.v * 0.35);
    let target = steer * maxLat;
    if (S.laneAssist && !steer) target = clamp((laneX(nearestOwnLane(rel)) - rel) * 1.6, -2.2, 2.2);
    S.vx += clamp(target - S.vx, -30 * dt, 30 * dt);
    S.z += S.v * dt;
    rel += S.vx * dt;
    // Road edges: you can't leave the road. Scraping the edge slows you down.
    const lim = S.lanes * LANE / 2 - PW / 2 - 0.15;
    S.edge = Math.abs(rel) >= lim - 0.01 && S.v > 1;
    if (Math.abs(rel) > lim) { rel = Math.sign(rel) * lim; if (Math.sign(S.vx) === Math.sign(rel)) S.vx = 0; }
    // Two-way road: your side is the left. The centre line is at 0.
    const wasWrong = S.wrong;
    S.wrong = S.mode.traffic === "two" && rel > -PW * 0.25;
    if (S.wrong) { S.wrongT += dt; if (!wasWrong && !S.bot) { window.RaceAudio.play("warn"); fire("onToast", "↩️ Keep left! Stay on your side of the road.", "warn"); window.BrainSpeak.say("Keep left. Stay on your side."); } }
    S.x = curveAt(S.z) + rel;

    // Bumping into cars: you bounce and slow down. No crashes.
    S.invuln -= dt;
    for (const c of S.cars) {
      const dx = c.x - rel, dz = c.z - S.z;
      const ox = (c.w + PW) / 2 - Math.abs(dx), oz = (c.l + PL) / 2 - Math.abs(dz);
      if (ox <= 0 || oz <= 0) continue;
      if (ox < oz * 0.55) {
        const s = Math.sign(rel - c.x) || 1;
        rel += s * (ox + 0.02); S.vx = s * 3; S.v *= 0.85;
      } else if (dz > 0) {
        S.z = c.z - (c.l + PL) / 2 - 0.05; S.v = Math.min(S.v, c.dir > 0 ? c.v * 0.6 : 0);
      } else {
        c.z = S.z - (c.l + PL) / 2 - 0.05; c.v = Math.min(c.v, S.v * 0.8);
      }
      S.x = curveAt(S.z) + rel;
      if (S.invuln <= 0) {
        S.invuln = 0.9; S.bumps++; S.shake = 0.35;
        for (let i = 0; i < 10; i++) S.parts.push({ x: (S.x + c.x + curveAt(c.z)) / 2, z: S.z + dz / 2, vx: rnd(-6, 6), vz: rnd(-6, 6), life: 0.5, c: "#ffd43b", r: 3 });
        if (!S.bot) { window.RaceAudio.play("bump"); fire("onToast", "💥 Bump! Careful, keep a safe gap.", "bad"); }
      }
    }
  }

  function collect() {
    const rel = S.x - curveAt(S.z);
    for (const it of S.items) {
      if (it.got || Math.abs(it.z - S.z) > PL / 2 + 0.6 || Math.abs(it.x - rel) > PW / 2 + 0.7) continue;
      it.got = true; S.cans++;
      S.fuel = Math.min(100, S.fuel + 30);
      S.lowWarned = S.fuel < 25 && S.lowWarned;
      for (let i = 0; i < 14; i++) S.parts.push({ x: S.x, z: S.z + 1, vx: rnd(-5, 5), vz: rnd(-3, 8), life: 0.6, c: i % 2 ? "#ffd43b" : "#69db7c", r: 3 });
      if (!S.bot) { window.RaceAudio.play("pickup"); fire("onToast", "⛽ +30% fuel!", "good"); }
    }
    for (const gt of S.gates) {
      if (gt.done) continue;
      const announce = Math.max(140, TN.maxV * 7.5);
      if (!gt.shown && gt.z - S.z < announce) { gt.shown = true; if (!S.bot) fire("onBanner", gt); }
      if (S.z >= gt.z) {
        gt.done = true; S.mathsAsked++;
        const lane = nearestOwnLane(rel);
        const idx = S.own.indexOf(lane);
        const onOwn = !(S.mode.traffic === "two" && rel > 0);
        gt.result = onOwn && idx === gt.right;
        if (gt.result) {
          S.mathsRight++; S.boost = 3;
          if (S.timeLeft != null && S.cfg.goal !== "time") S.timeLeft += 3;
          if (!S.bot) { window.RaceAudio.play("right"); window.RaceAudio.play("boost"); window.BrainSound.play("correct"); }
        } else if (!S.bot) window.RaceAudio.play("wrong");
        if (!S.bot) fire("onBanner", null, gt);
      }
    }
  }

  function finish(kind) {
    if (S.done) return;
    S.done = kind; S.state = "done";
    window.RaceAudio.engineStop();
    if (!S.bot) fire("onEnd", result());
  }
  function result() {
    const c = S.cfg, finished = S.done === "finish" || S.done === "timeup-trial";
    const dist = c.dist ? Math.min(S.z, c.dist) : S.z;
    let stars = 0;
    if (S.done === "finish" && c.level != null) {
      stars = 1;
      if (c.time) { if (S.timeLeft >= c.time * 0.15) stars = 2; if (stars === 2 && S.bumps <= 1) stars = 3; }
      else { if (S.bumps <= 3) stars = 2; if (S.bumps <= 1) stars = 3; }
    }
    const points = Math.round(dist / 10) + S.cans * 20 + S.mathsRight * 30 + stars * 100 +
      (S.done === "finish" && c.time ? Math.round(S.timeLeft) * 5 : 0);
    return { kind: S.done, finished, cfg: c, dist, time: S.t, timeLeft: S.timeLeft, cans: S.cans, bumps: S.bumps,
      mathsRight: S.mathsRight, mathsAsked: S.mathsAsked, fuel: S.fuel, stars, points, wrongT: S.wrongT };
  }

  // ---------- Main update ----------
  function update(dt) {
    if (!S || S.state === "paused") return;
    if (S.state === "count") {
      S.count -= dt;
      const n = Math.ceil(S.count - 0.6);
      if (n !== S.lastBeep && n >= 0) { S.lastBeep = n; if (n > 0) { window.RaceAudio.play("beep"); window.BrainSpeak.say(String(n)); } }
      if (S.count <= 0.6) { S.state = "run"; window.RaceAudio.play("go"); fire("onToast", "GO! 🏁", "go"); }
    }
    updatePlayer(dt);
    updateTraffic(dt);
    updateItems();
    if (S.state === "run") collect();
    S.boost = Math.max(0, S.boost - dt);
    S.shake = Math.max(0, S.shake - dt);
    S.blinkT += dt;
    for (const p of S.parts) { p.x += p.vx * dt; p.z += p.vz * dt; p.life -= dt; }
    S.parts = S.parts.filter(p => p.life > 0);
    if (S.boost > 0 && Math.random() < 0.6) S.parts.push({ x: S.x + rnd(-0.4, 0.4), z: S.z - PL / 2, vx: rnd(-1, 1), vz: -rnd(4, 9), life: 0.35, c: Math.random() < 0.5 ? "#ff922b" : "#ffd43b", r: 4 });

    if (S.state === "run") {
      S.t += dt;
      const burn = (S.v * dt / S.cfg.range) * 100 * (0.85 + 0.25 * S.v / TN.maxV) + (S.v > 0.5 ? 0 : 0.03 * dt);
      if (!S.bot || S.test) S.fuel = Math.max(0, S.fuel - burn);
      if (S.fuel < 25 && !S.lowWarned && S.fuel > 0 && !S.bot) { S.lowWarned = true; window.RaceAudio.play("low"); fire("onToast", "⛽ Fuel is low! Grab a fuel can.", "warn"); window.BrainSpeak.say("Fuel is low. Grab a fuel can."); }
      if (S.timeLeft != null) {
        S.timeLeft = Math.max(0, S.timeLeft - dt);
        const sec = Math.ceil(S.timeLeft);
        if (sec <= 10 && sec !== S.lastTick && sec > 0 && !S.bot) { S.lastTick = sec; window.RaceAudio.play("tick"); }
        if (S.timeLeft <= 0) finish(S.cfg.goal === "time" ? "timeup-trial" : "timeup");
      }
      if (S.cfg.dist && S.z >= S.cfg.dist) finish("finish");
      if (S.fuel <= 0 && S.v < 0.3) { if (!S.bot) window.RaceAudio.play("sputter"); finish("fuel"); }
    } else if (S.state === "done") {
      S.v = Math.max(0, S.v - 8 * dt);
    }
    if (!S.bot) window.RaceAudio.engine(clamp(S.v / (TN.maxV * 1.3), 0, 1), S.edge);
    if (!S.bot) fire("onHud", S);
  }

  // ---------- Drawing ----------
  function ppm() {
    const lanes = S ? S.lanes : 4;
    const byW = (W * 0.86) / (lanes * LANE + 2);
    const byH = playerY() / 40;
    return Math.max(8, Math.min(byW, byH, 30));
  }
  function playerY() { return H * (touchUI ? 0.72 : 0.78); }

  const BIOMES = ["town", "country", "beach", "forest"];
  function biomeAt(z) { return BIOMES[Math.floor(Math.max(0, z) / 900) % 4]; }
  const GROUND = {
    town: ["#7cc95f", "#78c55b"], country: ["#93d36b", "#8fcf67"], beach: ["#8fd16a", "#8bcd66"], forest: ["#4f9a45", "#4c9642"],
  };

  function draw() {
    if (!S) return;
    const P = ppm(), py = playerY(), hw = S.lanes * LANE / 2;
    const camX = curveAt(S.z);
    const sh = S.shake > 0 ? (Math.random() - 0.5) * 6 : 0;
    g.setTransform(DPR, 0, 0, DPR, sh * DPR, 0);
    const sy = z => py - (z - S.z) * P;
    const sx = (x) => W / 2 + (x - camX) * P;
    const zAt = y => S.z + (py - y) / P;
    const night = S.cfg.night;

    // Ground and road, one thin strip at a time so the road can bend.
    const STEP = 4;
    for (let y = -STEP; y < H + STEP; y += STEP) {
      const z = zAt(y), c = curveAt(z), cx = sx(c);
      const b = biomeAt(z);
      const alt = Math.floor(z / 6) % 2 === 0;
      g.fillStyle = GROUND[b][alt ? 0 : 1];
      g.fillRect(0, y, W, STEP + 1);
      const rw = hw * P;
      if (b === "town") { g.fillStyle = alt ? "#ced4da" : "#c4cad0"; g.fillRect(cx - rw - 2.6 * P, y, rw * 2 + 5.2 * P, STEP + 1); }
      if (b === "country") {
        const fx = rw + 9 * P;
        g.fillStyle = Math.floor(z / 40) % 2 ? "#e9c46a" : "#b5d96b";
        g.fillRect(0, y, cx - fx, STEP + 1); g.fillRect(cx + fx, y, W, STEP + 1);
      }
      if (b === "beach") {
        g.fillStyle = "#f5deb3"; g.fillRect(cx + rw, y, W, STEP + 1);
        const seaX = cx + rw + 9 * P + Math.sin(z / 14 + S.t) * 0.6 * P;
        g.fillStyle = "#4dabf7"; g.fillRect(seaX, y, W, STEP + 1);
        if (Math.floor(z * 1.3 + S.t * 3) % 9 === 0) { g.fillStyle = "rgba(255,255,255,.7)"; g.fillRect(seaX, y, 6, 2); }
      }
      if (b === "forest") { g.fillStyle = "#3d7f35"; g.fillRect(0, y, cx - rw - 6 * P, STEP + 1); g.fillRect(cx + rw + 6 * P, y, W, STEP + 1); }
      // Kerbs
      const kerb = Math.floor(z / 3) % 2 ? "#e03131" : "#f8f9fa";
      g.fillStyle = kerb;
      g.fillRect(cx - rw - 0.45 * P, y, 0.45 * P, STEP + 1); g.fillRect(cx + rw, y, 0.45 * P, STEP + 1);
      // Asphalt
      g.fillStyle = alt ? "#495057" : "#474d54";
      g.fillRect(cx - rw, y, rw * 2, STEP + 1);
      // Lane lines
      const dash = (z % 12 + 12) % 12 < 6;
      for (let i = 1; i < S.lanes; i++) {
        const lx = cx - rw + i * LANE * P;
        if (S.mode.traffic === "two" && i === S.lanes / 2) {
          g.fillStyle = "#fcc419"; g.fillRect(lx - 0.28 * P, y, 0.16 * P, STEP + 1); g.fillRect(lx + 0.12 * P, y, 0.16 * P, STEP + 1);
        } else if (dash) { g.fillStyle = "#f1f3f5"; g.fillRect(lx - 0.08 * P, y, 0.16 * P, STEP + 1); }
      }
      // Edge lines
      g.fillStyle = "#f1f3f5"; g.fillRect(cx - rw + 0.2 * P, y, 0.12 * P, STEP + 1); g.fillRect(cx + rw - 0.32 * P, y, 0.12 * P, STEP + 1);
    }

    // Direction arrows painted on the two-way road, so you can see which side is yours.
    if (S.mode.traffic === "two" || S.mode.traffic === "same") {
      const z0 = Math.floor((zAt(H)) / 60) * 60;
      for (let z = z0; z < zAt(0) + 60; z += 60) {
        if (z < 20) continue;
        for (let l = 0; l < S.lanes; l++) {
          const up = !S.opp.includes(l);
          arrow(sx(curveAt(z) + laneX(l)), sy(z), P, up);
        }
      }
    }

    // Start and finish lines
    const lines = [5];
    if (S.cfg.dist) lines.push(S.cfg.dist);
    for (const lz of lines) {
      const y = sy(lz);
      if (y < -20 || y > H + 20) continue;
      const cx = sx(curveAt(lz)), rw = hw * P, sq = rw * 2 / 12;
      for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? "#212529" : "#fff"; g.fillRect(cx - rw + i * sq, y - j * sq, sq + 0.5, sq + 0.5); }
      if (lz > 5) { g.font = `bold ${Math.round(P * 1.6)}px system-ui`; g.textAlign = "center"; g.fillStyle = "#fff"; g.fillText("🏁 FINISH", cx, y - sq * 2.6); }
    }

    // Maths gates (painted answer boxes on the road)
    for (const gt of S.gates) {
      const y = sy(gt.z);
      if (y < -80 || y > H + 40) continue;
      const cx = sx(curveAt(gt.z));
      gt.list.forEach((a, i) => {
        const lx = cx + laneX(S.own[i]) * P, bw = LANE * P * 0.86, bh = Math.max(26, P * 2.4);
        const col = gt.done ? (i === gt.right ? "#2f9e44" : "#868e96") : ["#ff6b6b", "#4dabf7", "#9775fa", "#20c997"][i % 4];
        g.fillStyle = "rgba(0,0,0,.25)"; rr(lx - bw / 2 + 3, y - bh + 3, bw, bh, 8); g.fill();
        g.fillStyle = col; rr(lx - bw / 2, y - bh, bw, bh, 8); g.fill();
        g.fillStyle = "#fff"; g.font = `bold ${Math.round(Math.min(bh * 0.62, bw * 0.38))}px system-ui`; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(String(a), lx, y - bh / 2 + 1);
        g.textBaseline = "alphabetic";
      });
      // Gantry posts and beam
      const rw = hw * P;
      g.fillStyle = "#adb5bd"; g.fillRect(cx - rw - 1.2 * P, y - 0.5 * P, 0.6 * P, 1 * P); g.fillRect(cx + rw + 0.6 * P, y - 0.5 * P, 0.6 * P, 1 * P);
      g.fillStyle = "rgba(73,80,87,.8)"; g.fillRect(cx - rw - 1.2 * P, y + 0.2 * P, rw * 2 + 2.4 * P, 0.35 * P);
    }

    // Fuel cans
    for (const it of S.items) {
      const y = sy(it.z); if (y < -30 || y > H + 30) continue;
      const x = sx(curveAt(it.z) + it.x), s = P * 1.25, bob = Math.sin(S.t * 5 + it.bob) * 2;
      g.fillStyle = "rgba(255,212,59,.35)"; g.beginPath(); g.arc(x, y + bob, s * 1.05, 0, 7); g.fill();
      g.fillStyle = "#c92a2a"; rr(x - s * 0.55, y - s * 0.7 + bob, s * 1.1, s * 1.4, 4); g.fill();
      g.fillStyle = "#fa5252"; rr(x - s * 0.45, y - s * 0.6 + bob, s * 0.5, s * 1.2, 3); g.fill();
      g.fillStyle = "#495057"; g.fillRect(x + s * 0.15, y - s * 0.95 + bob, s * 0.3, s * 0.28);
      g.fillStyle = "#fff"; g.font = `bold ${Math.round(s * 0.7)}px system-ui`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("⛽", x, y + bob + 1); g.textBaseline = "alphabetic";
    }

    // Traffic
    for (const c of S.cars) {
      const y = sy(c.z); if (y < -c.l * P || y > H + c.l * P) continue;
      drawCar(sx(curveAt(c.z) + c.x), y, c.w * P, c.l * P, c.color, { dir: c.dir, brake: c.brake, blink: c.x !== c.tx || c.blink > 0 ? Math.sign(c.tx - c.x) || 1 : 0, kind: c.kind, night });
    }

    // Your car (flickers just after a bump)
    if (!(S.invuln > 0 && Math.floor(S.invuln * 12) % 2)) {
      const tilt = clamp(S.vx / 6, -1, 1) * 0.12;
      drawCar(sx(S.x), py, PW * P, PL * P, S.car.body, { dir: 1, brake: input.brake && !S.bot, stripe: S.car.stripe, tilt, me: true, night });
    }

    // Sparkles, exhaust, flames
    for (const p of S.parts) { g.globalAlpha = clamp(p.life * 2, 0, 1); g.fillStyle = p.c; g.beginPath(); g.arc(sx(p.x), sy(p.z), p.r, 0, 7); g.fill(); }
    g.globalAlpha = 1;

    // Roadside scenery (trees, houses, lamps, palms)
    const seg = 9, zs = Math.floor(zAt(H + 60) / seg), ze = Math.ceil(zAt(-80) / seg);
    for (let k = zs; k <= ze; k++) for (const side of [-1, 1]) {
      const z = k * seg, r1 = hash(k, side + 5), r2 = hash(k, side + 11);
      const b = biomeAt(z);
      if (b === "beach" && side === 1) { if (r1 < 0.25) umbrella(sx(curveAt(z) + hw + 3.5 + r2 * 3), sy(z), P, r2); continue; }
      const off = hw + (b === "town" ? 4.2 : 2.6) + r2 * (b === "forest" ? 10 : 7);
      const x = sx(curveAt(z) + side * off), y = sy(z);
      if (x < -60 || x > W + 60) continue;
      if (b === "town") { if (r1 < 0.45) house(x + side * P * 2.5, y, P, r2); else if (r1 < 0.6) lamp(sx(curveAt(z) + side * (hw + 1.6)), y, P, night); else if (r1 < 0.85) tree(x, y, P, r2, "#2b8a3e"); }
      else if (b === "country") { if (r1 < 0.35) tree(x, y, P, r2, "#37b24d"); else if (r1 < 0.45) bush(x, y, P); else if (r1 < 0.5) barn(x + side * P * 3, y, P); }
      else if (b === "beach") { if (r1 < 0.5) palm(x, y, P, r2); }
      else { if (r1 < 0.85) pine(x, y, P, r2); }
      if (night && b !== "town" && k % 5 === 0) lamp(sx(curveAt(z) + side * (hw + 1.6)), y, P, true);
    }

    // Evening levels: darker sky with headlights.
    if (night) {
      g.fillStyle = "rgba(15,20,60,.42)"; g.fillRect(0, 0, W, H);
      const hx = sx(S.x), grd = g.createRadialGradient(hx, py - PL * P * 2.2, 5, hx, py - PL * P * 2.2, P * 9);
      grd.addColorStop(0, "rgba(255,244,200,.35)"); grd.addColorStop(1, "rgba(255,244,200,0)");
      g.fillStyle = grd; g.beginPath(); g.moveTo(hx - PW * P * 0.4, py - PL * P * 0.5); g.lineTo(hx - P * 4, py - P * 14); g.lineTo(hx + P * 4, py - P * 14); g.lineTo(hx + PW * P * 0.4, py - PL * P * 0.5); g.fill();
    }
    // Speed lines while boosting
    if (S.boost > 0) {
      g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 2;
      for (let i = 0; i < 10; i++) { const x = Math.random() * W, y = Math.random() * H; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 40); g.stroke(); }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  function rr(x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16), r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
    const m = v => Math.round(clamp(f < 0 ? v * (1 + f) : v + (255 - v) * f, 0, 255));
    return `rgb(${m(r)},${m(gg)},${m(b)})`;
  }
  function arrow(x, y, P, up) {
    g.save(); g.translate(x, y); if (!up) g.rotate(Math.PI);
    g.fillStyle = "rgba(255,255,255,.28)";
    g.beginPath(); g.moveTo(0, -1.4 * P); g.lineTo(0.7 * P, -0.4 * P); g.lineTo(0.25 * P, -0.4 * P); g.lineTo(0.25 * P, 1.2 * P);
    g.lineTo(-0.25 * P, 1.2 * P); g.lineTo(-0.25 * P, -0.4 * P); g.lineTo(-0.7 * P, -0.4 * P); g.closePath(); g.fill();
    g.restore();
  }

  // A car seen from above. dir 1 = facing up the screen, -1 = coming towards you.
  function drawCar(x, y, w, l, color, o) {
    g.save(); g.translate(x, y); if (o.dir < 0) g.rotate(Math.PI); if (o.tilt) g.rotate(o.tilt);
    g.fillStyle = "rgba(0,0,0,.28)"; rr(-w / 2 + 3, -l / 2 + 4, w, l, w * 0.3); g.fill();
    // Wheels
    g.fillStyle = "#1a1a1a";
    const ww = w * 0.16, wl = l * 0.18;
    [[-1, -0.3], [1, -0.3], [-1, 0.3], [1, 0.3]].forEach(([sx, sz]) => g.fillRect(sx * (w / 2) - ww / 2 + (sx > 0 ? -ww * 0.3 : ww * 0.3), sz * l - wl / 2, ww, wl));
    if (o.kind === "truck") {
      g.fillStyle = color; rr(-w / 2, -l / 2 + l * 0.25, w, l * 0.75, 3); g.fill();
      g.strokeStyle = "rgba(0,0,0,.15)"; g.lineWidth = 1; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(-w / 2, -l / 4 + i * l * 0.18); g.lineTo(w / 2, -l / 4 + i * l * 0.18); g.stroke(); }
      g.fillStyle = "#e03131"; rr(-w / 2, -l / 2, w, l * 0.24, w * 0.25); g.fill();
      g.fillStyle = "#a5d8ff"; rr(-w * 0.4, -l / 2 + l * 0.04, w * 0.8, l * 0.08, 3); g.fill();
    } else {
      const grd = g.createLinearGradient(-w / 2, 0, w / 2, 0);
      grd.addColorStop(0, shade(color, -0.25)); grd.addColorStop(0.5, shade(color, 0.15)); grd.addColorStop(1, shade(color, -0.25));
      g.fillStyle = grd; rr(-w / 2, -l / 2, w, l, w * 0.32); g.fill();
      if (o.stripe) { g.fillStyle = o.stripe; g.fillRect(-w * 0.09, -l / 2 + 2, w * 0.18, l - 4); }
      // Windows and roof
      g.fillStyle = "#1e3a5f"; rr(-w * 0.38, -l * 0.28, w * 0.76, l * 0.17, w * 0.12); g.fill();
      g.fillStyle = "#274b75"; rr(-w * 0.36, l * 0.16, w * 0.72, l * 0.12, w * 0.1); g.fill();
      g.fillStyle = shade(color, o.kind === "van" ? 0.05 : -0.08); rr(-w * 0.36, -l * 0.1, w * 0.72, l * 0.25, w * 0.14); g.fill();
      if (o.stripe) { g.fillStyle = o.stripe; g.fillRect(-w * 0.09, -l * 0.1, w * 0.18, l * 0.25); }
      g.fillStyle = "rgba(255,255,255,.35)"; rr(-w * 0.3, -l * 0.26, w * 0.2, l * 0.05, 2); g.fill();
    }
    // Lights
    g.fillStyle = o.night ? "#fff9db" : "#fff3bf";
    g.fillRect(-w * 0.42, -l / 2 + 1, w * 0.22, l * 0.04); g.fillRect(w * 0.2, -l / 2 + 1, w * 0.22, l * 0.04);
    g.fillStyle = o.brake ? "#ff2d2d" : "#a61e1e";
    g.fillRect(-w * 0.42, l / 2 - l * 0.045, w * 0.22, l * 0.04); g.fillRect(w * 0.2, l / 2 - l * 0.045, w * 0.22, l * 0.04);
    if (o.brake) { g.fillStyle = "rgba(255,45,45,.35)"; g.fillRect(-w * 0.5, l / 2, w, l * 0.08); }
    if (o.blink && Math.floor(performance.now() / 250) % 2) {
      g.fillStyle = "#ff922b"; const bx = o.blink * w * 0.5;
      g.beginPath(); g.arc(bx, -l * 0.44, w * 0.11, 0, 7); g.arc(bx, l * 0.44, w * 0.11, 0, 7); g.fill();
    }
    if (o.me) { g.fillStyle = "rgba(255,255,255,.9)"; g.font = `bold ${Math.round(w * 0.42)}px system-ui`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("★", 0, l * 0.36); g.textBaseline = "alphabetic"; }
    g.restore();
  }
  function tree(x, y, P, r, col) {
    const s = P * (1.6 + r * 1.1);
    g.fillStyle = "rgba(0,0,0,.2)"; g.beginPath(); g.arc(x + s * 0.3, y + s * 0.3, s, 0, 7); g.fill();
    g.fillStyle = shade(col, -0.2); g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
    g.fillStyle = col; g.beginPath(); g.arc(x - s * 0.2, y - s * 0.2, s * 0.75, 0, 7); g.fill();
    g.fillStyle = shade(col, 0.25); g.beginPath(); g.arc(x - s * 0.35, y - s * 0.35, s * 0.35, 0, 7); g.fill();
  }
  function pine(x, y, P, r) {
    const s = P * (1.3 + r);
    g.fillStyle = "rgba(0,0,0,.22)"; g.beginPath(); g.arc(x + s * 0.3, y + s * 0.3, s, 0, 7); g.fill();
    for (let i = 0; i < 3; i++) { g.fillStyle = ["#1b5e20", "#237a2b", "#2e9a37"][i]; star(x, y, s * (1 - i * 0.28), 8); }
  }
  function star(x, y, s, n) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, rr2 = i % 2 ? s * 0.55 : s; g.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); } g.closePath(); g.fill(); }
  function bush(x, y, P) { g.fillStyle = "#2f9e44"; [[0, 0], [0.7, 0.2], [-0.6, 0.3]].forEach(([a, b]) => { g.beginPath(); g.arc(x + a * P, y + b * P, P * 0.8, 0, 7); g.fill(); }); g.fillStyle = "#f783ac"; g.beginPath(); g.arc(x, y - P * 0.2, P * 0.18, 0, 7); g.fill(); }
  function palm(x, y, P, r) {
    const s = P * (1.8 + r * 0.8);
    g.fillStyle = "rgba(0,0,0,.2)"; g.beginPath(); g.arc(x + s * 0.3, y + s * 0.3, s * 0.8, 0, 7); g.fill();
    g.strokeStyle = "#2b8a3e"; g.lineWidth = Math.max(2, P * 0.45); g.lineCap = "round";
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + r; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * s * 0.6, y + Math.sin(a) * s * 0.6 - s * 0.15, x + Math.cos(a) * s, y + Math.sin(a) * s); g.stroke(); }
    g.fillStyle = "#8d6e63"; g.beginPath(); g.arc(x, y, P * 0.35, 0, 7); g.fill();
  }
  function house(x, y, P, r) {
    const w = P * (5 + r * 2), h = P * (4.5 + r * 1.5);
    const roof = ["#c92a2a", "#e8590c", "#5c7cfa", "#495057", "#a61e4d"][Math.floor(r * 5)];
    g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(x - w / 2 + 4, y - h / 2 + 4, w, h);
    g.fillStyle = shade(roof, -0.15); g.fillRect(x - w / 2, y - h / 2, w, h / 2);
    g.fillStyle = roof; g.fillRect(x - w / 2, y, w, h / 2);
    g.fillStyle = shade(roof, -0.35); g.fillRect(x - w / 2, y - 1, w, 2);
    g.fillStyle = "#adb5bd"; g.fillRect(x + w * 0.2, y - h * 0.4, w * 0.12, h * 0.15);
  }
  function barn(x, y, P) { const w = P * 5, h = P * 7; g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(x - w / 2 + 4, y - h / 2 + 4, w, h); g.fillStyle = "#a61e1e"; g.fillRect(x - w / 2, y - h / 2, w / 2, h); g.fillStyle = "#c92a2a"; g.fillRect(x, y - h / 2, w / 2, h); }
  function lamp(x, y, P, lit) {
    g.fillStyle = "#868e96"; g.beginPath(); g.arc(x, y, P * 0.3, 0, 7); g.fill();
    if (lit) { const grd = g.createRadialGradient(x, y, 1, x, y, P * 4); grd.addColorStop(0, "rgba(255,236,153,.55)"); grd.addColorStop(1, "rgba(255,236,153,0)"); g.fillStyle = grd; g.beginPath(); g.arc(x, y, P * 4, 0, 7); g.fill(); }
  }
  function umbrella(x, y, P, r) {
    const s = P * 1.6, cols = ["#ff6b6b", "#fff", "#4dabf7", "#fff"];
    for (let i = 0; i < 8; i++) { g.fillStyle = cols[(i + Math.floor(r * 4)) % 4]; g.beginPath(); g.moveTo(x, y); g.arc(x, y, s, i * Math.PI / 4, (i + 1) * Math.PI / 4); g.fill(); }
  }

  // ---------- Loop ----------
  let last = 0, running = true;
  function frame(t) {
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    if (running) { update(dt); draw(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.RaceEngine = {
    start, update, draw, input, bindHold, setTilt, ev, result,
    get S() { return S; },
    set touch(v) { touchUI = v; },
    pause(p) { if (!S || S.bot || S.state === "done") return; if (p && S.state !== "paused") { S.prev = S.state; S.state = "paused"; window.RaceAudio.engineStop(); } else if (!p && S.state === "paused") { S.state = S.prev || "run"; window.RaceAudio.engineStart(); } },
    stop() { window.RaceAudio.engineStop(); },
    // For tests: run the simulation without drawing.
    sim(seconds, step = 1 / 60) { running = false; for (let t = 0; t < seconds; t += step) update(step); },
    resume() { running = true; },
    // Draw a car into a small canvas, for the garage.
    preview(canvas, car) {
      const old = g, d = Math.min(2, devicePixelRatio || 1);
      canvas.width = canvas.clientWidth * d; canvas.height = canvas.clientHeight * d;
      g = canvas.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0);
      const h = canvas.clientHeight * 0.8;
      drawCar(canvas.clientWidth / 2, canvas.clientHeight / 2, h * 0.44, h, car.body, { dir: 1, stripe: car.stripe, me: true });
      g = old;
    },
    curveAt: z => curveAt(z), laneX: i => laneX(i), PW, PL,
  };
})();
