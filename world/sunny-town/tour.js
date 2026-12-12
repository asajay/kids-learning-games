// Sunny Town intro tour: the camera flies to each place with a small info card, Next/Back/Skip and its own music.
(function () {
  const S = window.SunnyTown, T = S.T;
  const placeAt = id => { const p = S.PLACES.find(q => q.id === id); return p ? { x: (p.x + p.w / 2) * T, y: (p.y + p.h / 2) * T } : null; };
  const pondAt = () => S.pond ? { x: S.pond.x, y: S.pond.y } : { x: 21 * T, y: 15 * T };
  const STEPS = [
    { icon: "☀️", title: "Welcome to Sunny Town!", text: "Let's take a quick tour of your new town. Tap Next, or press the → key.", at: () => S.player, zoom: 1.15 },
    { icon: "🏠", title: "Your Home", text: "This is where you live. Sleep here to start a new day, buy furniture and paint the walls.", at: () => placeAt("home"), zoom: 1.1 },
    { icon: "🪙", title: "Coins, stars and time", text: "Here are your coins and ⭐ Town Stars. The clock shows the time: shops and jobs are open from 7 am to 8 pm.", at: () => S.player, el: ".hud-stats" },
    { icon: "🥐", title: "Jobs earn coins", text: "Go into the Bakery, Supermarket, Vet, Farm and more to do quick jobs. Each one teaches maths or science and pays you coins.", at: () => placeAt("bakery"), zoom: 1.1 },
    { icon: "🏦", title: "The Bank", text: "Save your coins here. Your savings grow a little every night.", at: () => placeAt("bank"), zoom: 1.1 },
    { icon: "🚗", title: "Bike & Car Shop", text: "Buy a bike or a car here. Press C (or 🚗 Drive) to drive, and stop at red lights!", at: () => placeAt("garage"), zoom: 1.15 },
    { icon: "🐶", title: "Pet Shop", text: "Adopt a puppy who follows you everywhere. Take it to the Vet if it feels poorly.", at: () => placeAt("pets"), zoom: 1.1 },
    { icon: "🦆", title: "The Park and Pond", text: "Sit on a bench, feed the ducks and swim in the pond. Go in through the gaps in the fence.", at: pondAt, zoom: 1.25 },
    { icon: "🏖️", title: "The Beach", text: "Swim in the sea, but stay inside the red and white buoys where Lifeguard Kai can see you.", at: () => ({ x: 40 * T, y: 42.5 * T }), zoom: 1.25 },
    { icon: "🏛️", title: "Town Hall and Quests", text: "Mayor Nia gives you quests. Finish them to earn ⭐ Town Stars and climb the leaderboard.", at: () => placeAt("townhall"), zoom: 1.1, el: "#quests-btn" },
    { icon: "⏸️", title: "Menu, colours and help", text: "Tap ⏸️ (or press Esc) any time to pause, change the colour theme, read How to play or take this tour again.", at: () => S.player, el: "#pause-btn" },
    { icon: "🎉", title: "You're ready!", text: "Walk with the arrow keys or the joystick. Press E or ✋ to go inside and talk to people. Have fun!", at: () => S.player, zoom: 1 },
  ];

  let i = 0, card = null, pin = null, shade = null, glowEl = null, raf = 0, active = false, onDone = null;

  function build() {
    shade = document.createElement("div"); shade.className = "tour-shade";
    pin = document.createElement("div"); pin.className = "tour-pin"; pin.textContent = "📍"; pin.setAttribute("aria-hidden", "true");
    card = document.createElement("div"); card.className = "tour-card"; card.setAttribute("role", "dialog"); card.setAttribute("aria-live", "polite"); card.setAttribute("aria-label", "Sunny Town tour");
    card.innerHTML = `<div class="tour-head"><span class="tour-icon"></span><span class="tour-title"></span><span class="tour-step"></span></div>
      <p class="tour-text"></p><div class="tour-dots"></div>
      <div class="tour-nav"><button type="button" class="back">← Back</button><button type="button" class="next">Next →</button></div>
      <button type="button" class="tour-skip">Skip tour</button>`;
    const dots = card.querySelector(".tour-dots");
    STEPS.forEach((s, n) => { const d = document.createElement("button"); d.type = "button"; d.setAttribute("aria-label", `Step ${n + 1}: ${s.title}`); d.addEventListener("click", () => go(n)); dots.appendChild(d); });
    card.querySelector(".back").addEventListener("click", () => go(i - 1));
    card.querySelector(".next").addEventListener("click", () => (i >= STEPS.length - 1 ? end(true) : go(i + 1)));
    card.querySelector(".tour-skip").addEventListener("click", () => end(false));
    document.body.append(shade, pin, card);
  }

  function go(n) {
    if (n < 0 || n >= STEPS.length) return;
    const moved = n !== i || !card.dataset.shown;
    i = n; card.dataset.shown = "1";
    const s = STEPS[i];
    card.querySelector(".tour-icon").textContent = s.icon;
    card.querySelector(".tour-title").textContent = s.title;
    card.querySelector(".tour-step").textContent = `${i + 1} / ${STEPS.length}`;
    card.querySelector(".tour-text").textContent = s.text;
    card.querySelectorAll(".tour-dots button").forEach((d, k) => d.classList.toggle("on", k === i));
    card.querySelector(".back").disabled = i === 0;
    card.querySelector(".next").textContent = i === STEPS.length - 1 ? "Start playing 🎉" : "Next →";
    card.classList.remove("bump"); void card.offsetWidth; card.classList.add("bump");
    if (glowEl) glowEl.classList.remove("tour-glow");
    glowEl = s.el ? document.querySelector(s.el) : null;
    if (glowEl) glowEl.classList.add("tour-glow");
    // Keep the card away from what it points at (the HUD is at the top, so the card stays at the bottom).
    card.classList.toggle("top", false);
    const p = s.at() || S.player;
    S.setCamFocus({ x: p.x, y: p.y, zoom: s.zoom || 1 });
    pin.dataset.x = p.x; pin.dataset.y = p.y;
    pin.style.display = p === S.player ? "none" : "";
    if (moved && window.TownAudio) window.TownAudio.play(i === STEPS.length - 1 ? "star" : "whoosh");
    if (window.BrainSpeak && window.BrainSpeak.enabled()) window.BrainSpeak.say(`${s.title}. ${s.text}`);
    card.querySelector(".next").focus({ preventScroll: true });
  }

  // Keep the pin over the place as the camera glides there.
  function tick() {
    if (!active) return;
    if (pin.style.display !== "none") {
      const x = +pin.dataset.x, y = +pin.dataset.y;
      const v = window.SunnyTown3D && window.SunnyTown3D.active && window.SunnyTown3D.project ? window.SunnyTown3D.project(x, y) : S.screenOf(x, y);
      pin.style.left = v.x + "px"; pin.style.top = v.y + "px"; pin.style.visibility = v.behind ? "hidden" : "visible";
    }
    raf = requestAnimationFrame(tick);
  }

  function onKey(e) {
    if (!active) return;
    const k = e.key;
    if (k === "ArrowRight" || k === "Enter" && e.target === document.body) { e.preventDefault(); i >= STEPS.length - 1 ? end(true) : go(i + 1); }
    else if (k === "ArrowLeft") { e.preventDefault(); go(i - 1); }
    else if (k === "Escape") { e.preventDefault(); end(false); }
    else if (k !== "Enter" && k !== " " && k !== "Tab") e.preventDefault(); // Enter/Space/Tab still work on the card's buttons
    e.stopImmediatePropagation();
  }

  function start(done) {
    if (active) return;
    onDone = done || null;
    if (!card) build();
    active = true; document.body.classList.add("touring");
    card.classList.remove("hidden"); shade.classList.remove("hidden"); pin.classList.remove("hidden");
    window.TownAudio && window.TownAudio.init();
    window.BrainSound && window.BrainSound.special && window.BrainSound.special("tour");
    i = 0; delete card.dataset.shown; go(0);
    addEventListener("keydown", onKey, true);
    tick();
  }

  function end(finished) {
    if (!active) return;
    active = false; cancelAnimationFrame(raf); document.body.classList.remove("touring");
    removeEventListener("keydown", onKey, true);
    if (glowEl) glowEl.classList.remove("tour-glow"); glowEl = null;
    card.classList.add("hidden"); shade.classList.add("hidden"); pin.classList.add("hidden");
    S.setCamFocus(null);
    window.BrainSpeak && window.BrainSpeak.stop && window.BrainSpeak.stop();
    window.BrainSound && window.BrainSound.normal && window.BrainSound.normal();
    try { localStorage.setItem(`town:toured:${(S.nick || "guest").toLowerCase()}`, "1"); } catch {}
    if (finished && window.TownAudio) window.TownAudio.play("bell");
    S.canvas2d.focus();
    if (onDone) onDone(finished);
  }

  const seen = () => { try { return localStorage.getItem(`town:toured:${(S.nick || "guest").toLowerCase()}`) === "1"; } catch { return false; } };
  window.TownTour = { start, end, seen, get active() { return active; }, STEPS };
})();
