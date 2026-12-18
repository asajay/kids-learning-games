// Quick tutorial: every time the city opens (on a laptop or a phone), pressing Play starts a short guided tour of
// the controls. Each step waits for you to try it (walk, look, run, jump, open the map) and moves on by itself;
// "Next" goes on without trying, "Skip" ends it. The words and keys match the device: keyboard and mouse on a
// laptop, stick and buttons on a phone or tablet. "📘 Tutorial" in the menu plays it again.
(function () {
  const MC = window.MC; if (!MC.scene) return;
  const player = MC.player, input = MC.input, $ = id => document.getElementById(id);
  const touch = !!MC.touch;

  // Each step: title, text for laptop / phone, and an optional check that you did it (from the moment it showed).
  const STEPS = [
    { t: "👋 Welcome to Sunny Town City", k: "A one-minute tour of the controls. Try each thing and the tour moves on by itself. Press Skip any time.", p: "A one-minute tour of the controls. Try each thing and the tour moves on by itself. Tap Skip any time." },
    { t: "🚶 Walk", k: "Press <b>W</b> to walk forward and <b>S</b> to step back. <b>A</b> and <b>D</b> turn you.", p: "Push the <b>stick</b> at the bottom left. Up walks forward, left and right turn you.",
      start: () => ({ x: player.x, z: player.z, d: 0 }), done: s => { s.d += Math.hypot(player.x - s.x, player.z - s.z); s.x = player.x; s.z = player.z; return s.d > 4; } },
    { t: "👀 Look around", k: "Move the <b>mouse</b> (click the game first) or use the <b>arrow keys</b> to turn your head. <b>C</b> looks straight ahead again.", p: "<b>Drag</b> on the right side of the screen to look around.",
      start: () => ({ y: player.headYaw, p: player.headPitch, a: 0 }), done: s => { s.a += Math.abs(player.headYaw - s.y) + Math.abs(player.headPitch - s.p); s.y = player.headYaw; s.p = player.headPitch; return s.a > 1.2; } },
    { t: "🏃 Run and jump", k: "Hold <b>Shift</b> while walking to run. Press <b>Space</b> to jump.", p: "Tap <b>🏃</b> to run (tap again to walk). Tap <b>⤴️</b> to jump.",
      start: () => ({ ran: 0, jumped: false }), done: (s, dt) => { if (input.run && Math.abs(input.fwd) > 0.2) s.ran += dt; if (!player.onGround && player.mode === "walk" && player.vy > 0) s.jumped = true; return s.jumped && s.ran > 0.6; } },
    { t: "🗺️ Map", k: "Press <b>M</b> to open the big map, and <b>M</b> again to close it.", p: "Tap the <b>map</b> at the top right to make it big, and tap it again to close it.",
      start: () => ({ seen: false }), done: s => { const big = $("minimap").classList.contains("big"); if (big) s.seen = true; return s.seen && !big; } },
    { t: "✋ Use things", k: "Walk up to a bench, a person, a door or a vehicle and press <b>E</b> when the yellow hint shows. On a vehicle: <b>↑</b> drive, <b>↓</b> brake, <b>← →</b> steer, <b>E</b> get off.", p: "Walk up to a bench, a person, a door or a vehicle and tap <b>✋</b> when the yellow hint shows. On a vehicle the stick drives and steers." },
    { t: "👊 Fights", k: "<b>F</b> punch, <b>G</b> kick, hold <b>B</b> to block. Taking a car from the road makes the police look for you (⭐).", p: "<b>👊</b> punches, <b>🦵</b> kicks. Taking a car from the road makes the police look for you (⭐)." },
    { t: "📋 Jobs and missions", k: "Press <b>J</b> for story missions, taxi jobs and races that earn 💵 cash.", p: "Tap <b>📋</b> at the top for story missions, taxi jobs and races that earn 💵 cash." },
    { t: "✈️ Fly", k: "At the airport (north-west), buy a ticket at the terminal's check-in door with <b>E</b>, then board the plane on the apron and enjoy the view from your window seat.", p: "At the airport (north-west), buy a ticket at the terminal's check-in door with <b>✋</b>, then board the plane on the apron and enjoy the view from your window seat." },
    { t: "💾 Saving", k: "The game saves by itself every 30 seconds and when you close it, so you carry on where you left off. <b>Esc</b> opens the menu. Have fun!", p: "The game saves by itself every 30 seconds and when you close it, so you carry on where you left off. <b>⏸️</b> opens the menu. Have fun!" },
  ];

  const box = document.createElement("div");
  box.id = "tutorial"; box.className = "mc-tut"; box.hidden = true; box.setAttribute("role", "dialog"); box.setAttribute("aria-live", "polite");
  box.innerHTML = `<div class="mc-tut-top"><span id="tut-n"></span><button type="button" id="tut-skip" class="mc-tut-skip">Skip</button></div>
    <h3 id="tut-title"></h3><p id="tut-text"></p><div class="mc-tut-bar"><div id="tut-fill"></div></div>
    <div class="mc-tut-row"><span id="tut-hint" class="mc-tut-hint"></span><button type="button" id="tut-next" class="mc-tut-next">Next ›</button></div>`;
  document.body.appendChild(box);

  const T = { on: false, i: 0, state: null, doneT: 0, opened: 0 };
  function show(i) {
    T.i = i; const s = STEPS[i]; T.state = s.start ? s.start() : null; T.doneT = 0;
    $("tut-n").textContent = `${i + 1} / ${STEPS.length}`;
    $("tut-title").textContent = s.t;
    $("tut-text").innerHTML = touch ? s.p : s.k;
    $("tut-hint").textContent = s.done ? "Try it!" : "";
    $("tut-hint").classList.remove("ok");
    $("tut-next").textContent = i === STEPS.length - 1 ? "Let's play!" : "Next ›";
    $("tut-fill").style.width = `${((i + 1) / STEPS.length) * 100}%`;
    box.classList.remove("pop"); void box.offsetWidth; box.classList.add("pop");
  }
  function start() { T.on = true; T.opened++; box.hidden = false; document.body.classList.add("tut-on"); show(0); }
  function stop() { T.on = false; box.hidden = true; document.body.classList.remove("tut-on"); }
  function next() { if (T.i >= STEPS.length - 1) stop(); else { if (MC.sfx) MC.sfx("click"); show(T.i + 1); } }
  $("tut-next").addEventListener("click", e => { e.stopPropagation(); next(); });
  $("tut-skip").addEventListener("click", e => { e.stopPropagation(); stop(); MC.toast && MC.toast("Tutorial skipped. 📘 Tutorial in the menu plays it again.", 3000); });
  // Taps and clicks on the card don't reach the game (no pointer lock, no look-drag).
  for (const ev of ["pointerdown", "touchstart", "mousedown"]) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });

  // Every time the game opens: the tour starts with the first Play (Resume after pausing doesn't restart it).
  let played = false;
  $("play-btn").addEventListener("click", () => { if (!played) { played = true; start(); } });
  // "📘 Tutorial" in the menu: play it again.
  const again = document.createElement("button");
  again.type = "button"; again.className = "mc-tut-again"; again.textContent = "📘 Tutorial";
  again.addEventListener("click", () => { played = true; $("play-btn").click(); start(); });
  $("play-btn").insertAdjacentElement("afterend", again);

  MC.systems.push({
    update(dt) {
      if (!T.on) return;
      const s = STEPS[T.i];
      if (!s.done || T.doneT > 0) { if (T.doneT > 0 && (T.doneT -= dt) <= 0) next(); return; }
      if (s.done(T.state, dt)) { T.doneT = 0.9; $("tut-hint").textContent = "✓ Nice!"; $("tut-hint").classList.add("ok"); if (MC.sfx) MC.sfx("click"); }
    },
  });
  MC.tutorial = { start, stop, next, get on() { return T.on; }, get step() { return T.i; }, get opened() { return T.opened; }, STEPS };
  Object.assign(window.MetroCity, { tutorial: MC.tutorial });
})();
