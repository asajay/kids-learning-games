// Fly on Sunny Air yourself: buy a ticket at the terminal's check-in door (E, $40), go through to the apron,
// wait at the yellow line (Gate 1) and board the plane when it's at the stand. You ride in window seat 8A for a
// whole flight: taxi, take-off, a lap over the city and the sea, the approach and landing. Look around with the
// mouse, arrow keys or a drag; E (✋) skips ahead to the approach. When the stairs are back at the door you walk
// down onto the apron. The plane itself is mc-vehicles.js (flight path) and mc-travel.js (stairs, boarding).
(function () {
  const MC = window.MC; if (!MC.scene || !MC.flight || !MC.travelPlaces) return;
  const THREE = MC.THREE, W = MC.W, player = MC.player, F = MC.flight, TP = MC.travelPlaces, $ = id => document.getElementById(id);
  const { clamp } = MC;
  const PRICE = 40;
  const DESK = { x: TP.DOOR_IN, z: TP.front + 1.2 };                    // just outside the check-in door
  const BOARD_AT = [TP.FOOT_DEP[0], TP.FOOT_DEP[1]];

  // ---------- Window seat overlay ----------
  const win = document.createElement("div");
  win.id = "fly"; win.className = "mc-fly"; win.hidden = true;
  win.innerHTML = `<div class="mc-fly-window"></div>
    <div class="mc-fly-bar"><span id="fly-info"></span><button type="button" id="fly-skip" class="mc-fly-skip"></button></div>`;
  document.body.appendChild(win);
  const fade = document.createElement("div"); fade.className = "mc-fade"; document.body.appendChild(fade);
  // A quick black blink over a jump (check-in, boarding, skipping ahead, getting off): black at once, the jump
  // happens straight away, then it fades back in.
  function blink(then) { fade.classList.add("on"); then(); setTimeout(() => fade.classList.remove("on"), 180); }
  $("fly-skip").addEventListener("click", e => { e.stopPropagation(); MC.flyAct = true; });
  for (const ev of ["pointerdown", "touchstart", "mousedown"]) $("fly-skip").addEventListener(ev, e => e.stopPropagation(), { passive: true });

  // ---------- State ----------
  // ticket: null | { no, city, t }   flight: null | { no, city, phase, landed }
  const S = { ticket: null, flight: null, flights: 0 };
  const near = (x, z, r) => Math.hypot(player.x - x, player.z - z) < r;
  const onFoot = () => MC.onFoot() && player.mode === "walk";

  function buy() {
    if (S.ticket) return MC.toast(`You already have a ticket for ${S.ticket.no}. Board at Gate 1 on the apron.`, 3000);
    if (MC.wantedLevel && MC.wantedLevel() > 0) return MC.toast("🚓 The police are looking for you. No flights until they give up!", 3000);
    if (MC.cash < PRICE) return MC.toast(`A ticket costs 💵 ${PRICE}. You have 💵 ${Math.floor(MC.cash)}. Earn some with jobs (J).`, 3200);
    const d = TP.dep();
    MC.addCash(-PRICE);
    S.ticket = { no: d.no, city: "a lap over Sunny Town", t: MC.clock.t };
    MC.sfx && MC.sfx("click");
    // Through check-in and security: out of the terminal's back door onto the apron.
    blink(() => {
      Object.assign(player, { x: TP.BACK_DEP, z: TP.BACK - 1.2, y: W.ground(TP.BACK_DEP, TP.BACK - 1.2), yaw: Math.PI, vy: 0, onGround: true, mode: "walk", headYaw: 0, headPitch: 0 });
      MC.unstick(player, 0.36);
      MC.toast(`🎫 Ticket for flight ${d.no}, window seat 8A. Wait at the yellow line on the apron: boarding starts when the plane is at the stand.`, 5200);
    });
  }
  function board() {
    const d = TP.dep();
    S.flight = { no: S.ticket ? S.ticket.no : d.no, phase: "", landed: false, started: MC.clock.t };
    S.ticket = null;
    blink(() => {
      player.mode = "fly"; player.headYaw = 0; player.headPitch = -0.12;
      win.hidden = false; document.body.classList.add("flying");
      MC.toast("✈️ Welcome aboard Sunny Air! Seat 8A. Look around with the mouse, arrow keys or a drag.", 4200);
    });
  }
  function getOff() {
    const [x, z] = TP.FOOT_ARR;
    S.flight = null; S.flights++;
    blink(() => {
      Object.assign(player, { x, z, y: W.ground(x, z), yaw: Math.atan2(TP.OUT[0], TP.OUT[1]), vy: 0, onGround: true, mode: "walk", headYaw: 0, headPitch: 0 });
      MC.unstick(player, 0.36);
      win.hidden = true; document.body.classList.remove("flying");
      MC.toast("🛬 Welcome back to Sunny Town! The terminal is straight ahead. Fly again any time.", 4200);
    });
  }

  // Check-in desk and boarding: things you can use with E.
  MC.interactables.push({
    get label() { return S.ticket ? `🎫 Ticket ${S.ticket.no}: board at Gate 1 (the apron behind the terminal)` : `E: Buy a flight ticket ✈️ (💵 ${PRICE}, window seat)`; },
    dist: () => onFoot() && near(DESK.x, DESK.z, 3) ? Math.hypot(player.x - DESK.x, player.z - DESK.z) : Infinity,
    use: buy,
  });
  MC.interactables.push({
    get label() { return TP.phase() === "board" ? `E: Board flight ${S.ticket.no} ✈️` : "✈️ Boarding starts when the plane is at the stand. Wait here."; },
    dist: () => S.ticket && onFoot() && (near(BOARD_AT[0], BOARD_AT[1], 9) || near(TP.WAIT.x, TP.WAIT.z, 8)) ? 0.5 : Infinity,
    use: () => { if (TP.phase() === "board") board(); else MC.toast("The plane isn't ready for boarding yet. Wait at the yellow line.", 2600); },
  });
  // Keep the door open while you walk to the stairs with a ticket (the travel system gives up after 75 s anyway).
  TP.holdDoor = () => !!S.ticket && onFoot() && (near(BOARD_AT[0], BOARD_AT[1], 40) || near(TP.WAIT.x, TP.WAIT.z, 40));

  // ---------- Window seat camera ----------
  // Seat 8A: a left-hand window just ahead of the wing, so the wing and engine are in view behind and below. The eye is just outside the skin (the fuselage
  // would hide everything otherwise); the dark window frame overlay makes it read as sitting inside.
  const SIDE = -1, EYE = new THREE.Vector3(SIDE * 1.97, 3.65, 5.4);
  const eye = new THREE.Vector3(), dir = new THREE.Vector3(), up = new THREE.Vector3(), q = new THREE.Quaternion(), tgt = new THREE.Vector3();
  MC.camOverride = (cam) => {
    if (player.mode !== "fly") return false;
    const g = F.plane; g.updateMatrixWorld(true);
    eye.copy(EYE).applyMatrix4(g.matrixWorld);
    const yaw = clamp(player.headYaw, -1.25, 1.25), pitch = clamp(player.headPitch, -0.75, 0.45);
    player.headYaw = yaw; player.headPitch = pitch;
    // Looking out of the side (local -x), turned by your head; the horizon tilts as the plane banks.
    dir.set(SIDE * Math.cos(yaw), 0, Math.sin(yaw)).multiplyScalar(Math.cos(pitch)); dir.y = Math.sin(pitch);
    g.getWorldQuaternion(q); dir.applyQuaternion(q); up.set(0, 1, 0).applyQuaternion(q);
    cam.position.copy(eye); cam.up.copy(up); cam.lookAt(tgt.copy(eye).add(dir)); cam.up.set(0, 1, 0);
    return true;
  };

  // ---------- Per frame ----------
  const PHASES = { stand: "At the gate", roll: "Taking off", air: "In the air", taxi: "Landed, taxiing to the gate" };
  MC.systems.push({
    update(dt) {
      const act = MC.flyAct; MC.flyAct = false;
      if (S.ticket) MC.mapMarkers.push({ x: TP.WAIT.x, z: TP.WAIT.z, color: "#ffd43b", r: 4 });
      if (!S.flight) return;
      // You ride along: your spot follows the plane (so the city around it is drawn in full detail).
      const g = F.plane; player.x = g.position.x; player.z = g.position.z; player.y = W.ground(player.x, player.z); player.vy = 0;
      const ph = F.phase(), s = F.s(), m = F.marks;
      let what = PHASES[ph] || "";
      if (ph === "air") what = s < m.S_LO + 400 ? "Climbing out over the sea" : s < m.FIN - 250 ? "Cruising over Sunny Town" : "On the approach: landing soon";
      if (ph === "stand" && F.atStand() && S.flight.landed) what = "At the gate: the stairs are coming";
      if (ph === "taxi" || (ph === "air" && s > m.TD)) S.flight.landed = true;
      const canSkip = ph === "air" && s > m.S_LO + 200 && s < m.FIN - 250;
      $("fly-info").textContent = `✈️ Sunny Air ${S.flight.no} · Seat 8A · ${what}`;
      const sk = $("fly-skip"); sk.hidden = !canSkip; sk.textContent = MC.touch ? "⏩ Skip to landing" : "⏩ Skip to landing (E)";
      if (act && canSkip) blink(() => F.skip());
      // Back at the stand with the stairs at the door: off you get.
      if (S.flight.landed && (TP.phase() === "deboard" || TP.phase() === "board")) getOff();
    },
  });

  MC.fly = { S, buy, board, getOff, DESK, PRICE, get ticket() { return S.ticket; }, get flying() { return !!S.flight; } };
  Object.assign(window.MetroCity, { fly: MC.fly });
})();
