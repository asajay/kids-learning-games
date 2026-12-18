// Autosave: where you are, which way you face, the time of day and your health are saved every 30 seconds, when
// you open the menu, and when the game is closed or hidden (switching tab or app). Next time you play, you carry
// on from there. Cash, your home, pets, the bank, quests and missions already save themselves (metro:cash,
// metro:life, metro:story). "Start again at the plaza" in the menu forgets the spot.
// Saved in localStorage "metro:spot".
(function () {
  const MC = window.MC; if (!MC.scene) return;
  const W = MC.W, player = MC.player, $ = id => document.getElementById(id);
  const KEY = "metro:spot", EVERY = 30;
  const home = { x: player.x, z: player.z, yaw: player.yaw };   // the normal start (plaza by the towers)

  // A safe spot to stand on: inside the map, not in a wall, not deep in water.
  function safeSpot(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > W.LIMIT - 1 || z < -W.LIMIT + 1 || z > W.SEA_LIMIT - 1) return null;
    const e = { x, z, y: W.ground(x, z) };
    MC.unstick(e, 0.36);
    if (W.hits(e.x, e.z, 0.36)) return null;
    const w = W.water(e.x, e.z); if (w !== null && w - W.ground(e.x, e.z) > 1.2) return null;
    return [e.x, e.z];
  }
  function snapshot() {
    let x = player.x, z = player.z;
    const v = player.vehicle;
    if (v) { x = v.x; z = v.z; }                                   // in a vehicle: next to where it is
    if (player.mode === "fly" && MC.flight) { x = MC.flight.stand.x; z = MC.flight.stand.z - 18; }   // flying: back at the airport
    return { v: 1, x: +x.toFixed(2), z: +z.toFixed(2), yaw: +(v ? v.yaw : player.yaw).toFixed(3), tod: +MC.tod.toFixed(2), hp: Math.round(player.hp), at: Date.now() };
  }
  let lastSave = 0, savedT = 0;
  const chip = document.createElement("div");
  chip.id = "saved"; chip.className = "mc-saved"; chip.textContent = "💾 Saved"; chip.setAttribute("aria-hidden", "true");
  document.body.appendChild(chip);
  function save(show = true) {
    if (player.fling || player.hp <= 0) return false;
    try { localStorage.setItem(KEY, JSON.stringify(snapshot())); } catch { return false; }
    lastSave = MC.clock ? MC.clock.t : 0;
    if (show) { chip.classList.add("show"); savedT = 1.6; }
    return true;
  }
  function load() {
    let s = null; try { s = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { s = null; }
    if (!s || s.v !== 1) return false;
    const spot = safeSpot(s.x, s.z); if (!spot) return false;
    Object.assign(player, { x: spot[0], z: spot[1], y: W.ground(spot[0], spot[1]), yaw: Number.isFinite(s.yaw) ? s.yaw : 0, vy: 0, onGround: true, mode: "walk", headYaw: 0, headPitch: 0 });
    if (Number.isFinite(s.tod) && MC.DN && MC.DN.mode === "cycle") { MC.tod = s.tod; MC.applyTime && MC.applyTime(); }
    if (Number.isFinite(s.hp)) player.hp = Math.max(30, Math.min(player.maxHp, s.hp));
    return true;
  }
  function fresh() {
    try { localStorage.removeItem(KEY); } catch {}
    if (player.vehicle) { player.vehicle.speed = 0; window.MetroCity.exit(); if (player.vehicle) player.vehicle = null; }
    Object.assign(player, { x: home.x, z: home.z, y: W.ground(home.x, home.z), yaw: home.yaw, vy: 0, onGround: true, mode: "walk", headYaw: 0, headPitch: 0, hp: player.maxHp });
    MC.toast && MC.toast("Back at the plaza. Your cash, home and missions are kept.", 3000);
  }

  const loaded = load();
  if (loaded) { const m = $("menu-msg"); setTimeout(() => { if (m && !m.textContent) m.textContent = "💾 Welcome back! You carry on where you left off."; }, 0); }
  // Menu: "Start again at the plaza".
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "mc-tut-again"; btn.textContent = "📍 Start again at the plaza";
  btn.addEventListener("click", () => { fresh(); $("play-btn").click(); });
  ($("play-btn").parentNode).insertBefore(btn, $("play-btn").nextSibling);

  // Save when the menu opens, and when the page is hidden or closed.
  $("pause-btn").addEventListener("click", () => save(false));
  addEventListener("keydown", e => { if (e.key === "Escape") save(false); });
  addEventListener("pagehide", () => save(false));
  document.addEventListener("visibilitychange", () => { if (document.hidden) save(false); });

  MC.systems.push({
    update(dt) {
      if (savedT > 0 && (savedT -= dt) <= 0) chip.classList.remove("show");
      if (MC.clock.t - lastSave >= EVERY) save(true);
    },
  });
  MC.save = { save, load, fresh, snapshot, home, KEY, EVERY, get loaded() { return loaded; } };
  Object.assign(window.MetroCity, { save: MC.save });
})();
