// Road Race screens: menu, drivers, levels, free drive, garage, progress, HUD and results.
(function () {
  const RR = window.RoadRace, E = window.RaceEngine;
  const $ = id => document.getElementById(id);
  const GAME_ID = "road-race";
  const SCREENS = ["menu", "driver", "levels", "intro", "free", "garage", "progress", "how", "pause", "end"];
  let data = RR.load();
  let current = null;       // config of the race being played
  let pickedLevel = 0;
  let freePick = { mode: "open", goal: "distance", km: null };

  const touchy = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
  E.touch = touchy;

  const fmtKm = m => `${(m / 1000).toFixed(2)} km`;
  const fmtT = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const stars = n => "⭐".repeat(n) + "☆".repeat(3 - n);
  const st = () => window.BrainSettings.get();
  const myCar = () => RR.CARS.find(c => c.id === data.car && RR.carUnlocked(c, data)) || RR.CARS[0];
  const autoGas = () => data.opts.autoGas ?? RR.tune(st()).autoGas;

  function show(id) {
    SCREENS.forEach(s => { $(s).hidden = s !== id; });
    if (id) { const p = $(id).querySelector(".panel"); $(id).scrollTop = 0; p && p.focus && p.setAttribute("tabindex", "-1"); }
    const racing = !id || id === "pause";
    $("hud").hidden = !racing && id !== "end";
    $("touch").hidden = !(touchy && !id);
    if (id && id !== "pause" && id !== "end") { $("banner").hidden = true; $("count").hidden = true; }
  }
  document.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => { tap(); openScreen(b.dataset.go); }));
  const tap = () => window.BrainSound.play("tap");

  function openScreen(id) {
    data = RR.load();
    if (id === "menu") renderMenu();
    if (id === "levels") renderLevels();
    if (id === "free") renderFree();
    if (id === "garage") renderGarage();
    if (id === "progress") renderProgress();
    if (id === "driver") renderDrivers();
    show(id);
    if (["menu", "levels", "free", "garage", "progress", "driver", "how"].includes(id)) attract();
  }

  // A demo race drives behind the menus.
  function attract() {
    const S = E.S;
    if (S && S.bot) return;
    E.start({ mode: "busy", density: 0.5, curve: 1.2, maths: false, night: false, dist: null, time: null, range: 1e9, goal: "fuel" }, { bot: true, car: myCar() });
  }

  // ---------- Menu ----------
  function renderMenu() {
    data = RR.load();
    const name = RR.nick();
    $("driver-name").textContent = name || "Guest (pick a nickname to save)";
    const total = RR.totalStars(data);
    const done = Object.values(data.levels).filter(l => l.stars > 0).length;
    $("menu-sub").textContent = `⭐ ${total} / 48 stars · ${done} of 16 levels finished`;
    $("o-maths").checked = data.opts.maths;
    $("o-gas").checked = autoGas();
    $("o-tilt").checked = !!data.opts.tilt;
    $("o-tilt-row").hidden = !touchy;
    window.BrainSettings.badge($("age-line"), "../../index.html#settings");
  }
  $("o-maths").addEventListener("change", e => { data.opts.maths = e.target.checked; RR.save(data); });
  $("o-gas").addEventListener("change", e => { data.opts.autoGas = e.target.checked; RR.save(data); });
  $("o-tilt").addEventListener("change", async e => {
    const ok = await E.setTilt(e.target.checked);
    e.target.checked = ok; data.opts.tilt = ok; RR.save(data);
    if (e.target.checked !== ok || (!ok && e.target.checked)) toast("This device can't tilt-steer.", "warn");
  });
  $("change-driver").addEventListener("click", () => { tap(); openScreen("driver"); });
  $("m-levels").addEventListener("click", () => { tap(); window.RaceAudio.unlock(); openScreen("levels"); });
  $("m-free").addEventListener("click", () => { tap(); window.RaceAudio.unlock(); openScreen("free"); });
  $("m-garage").addEventListener("click", () => { tap(); openScreen("garage"); });
  $("m-progress").addEventListener("click", () => { tap(); openScreen("progress"); });
  $("m-how").addEventListener("click", () => { tap(); openScreen("how"); });

  // ---------- Drivers ----------
  function renderDrivers() {
    const box = $("driver-list"); box.innerHTML = "";
    const me = RR.nick().toLowerCase();
    RR.drivers().forEach(d => {
      const b = document.createElement("button");
      b.type = "button"; b.className = d.name.toLowerCase() === me ? "me" : "";
      b.innerHTML = `<span>👤 </span><span style="flex:1;text-align:left;padding-left:6px"></span><span>⭐ ${d.stars}</span>`;
      b.children[1].textContent = d.name;
      b.addEventListener("click", () => pickDriver(d.name));
      box.appendChild(b);
    });
    if (!box.children.length) box.innerHTML = '<p class="hint">No drivers yet on this device.</p>';
    $("driver-input").value = "";
    $("driver-msg").textContent = "Use a fun nickname, never your real name.";
  }
  function pickDriver(name) {
    window.BrainNick.set(name);
    // Keep the guest's progress if this is a brand new driver.
    const fresh = RR.load(name);
    if (!fresh.last && data.last && !RR.drivers().some(d => d.name.toLowerCase() === name.toLowerCase()) && data.name === "Guest") { RR.save({ ...data, name }, name); }
    else if (!fresh.last) RR.save(fresh, name);
    data = RR.load(name);
    E.setTilt(data.opts.tilt);
    tap(); openScreen("menu");
    toast(`👋 Hi ${name}!`, "good");
  }
  $("driver-form").addEventListener("submit", e => {
    e.preventDefault();
    const r = window.BrainNick.clean($("driver-input").value);
    if (!r.ok) { $("driver-msg").textContent = r.msg; return; }
    pickDriver(r.name);
  });

  // ---------- Level map ----------
  function renderLevels() {
    const map = $("level-map"); map.innerHTML = "";
    $("levels-stars").textContent = `⭐ ${RR.totalStars(data)} / 48`;
    RR.MODE_ORDER.forEach(mid => {
      const m = RR.MODES[mid];
      const row = document.createElement("div"); row.className = "mode-row";
      row.innerHTML = `<h3>${m.icon} ${m.name} <small></small></h3><div class="tiles"></div>`;
      row.querySelector("small").textContent = m.desc;
      RR.LEVELS.forEach((lv, i) => {
        if (lv.mode !== mid) return;
        const rec = data.levels[i] || {};
        const locked = i >= data.unlocked;
        const b = document.createElement("button");
        b.type = "button";
        b.className = "tile" + (locked ? " locked" : rec.stars ? " done" : i === data.unlocked - 1 ? " next" : "");
        b.innerHTML = `${locked ? "🔒" : i + 1}<span class="st">${locked ? "" : stars(rec.stars || 0)}</span>${lv.night ? '<span class="night">🌙 evening</span>' : ""}`;
        b.setAttribute("aria-label", locked ? `Level ${i + 1}, locked` : `Level ${i + 1}, ${rec.stars || 0} stars`);
        b.disabled = locked;
        b.addEventListener("click", () => { tap(); openIntro(i); });
        row.querySelector(".tiles").appendChild(b);
      });
      map.appendChild(row);
    });
  }

  function openIntro(i) {
    pickedLevel = i;
    const cfg = RR.levelConfig(i, st()), m = RR.MODES[cfg.mode], rec = data.levels[i] || {};
    $("intro-title").textContent = `Level ${i + 1} · ${m.icon} ${m.name}${cfg.night ? " 🌙" : ""}`;
    $("intro-desc").textContent = m.desc;
    const goals = [`🏁 Drive <b>${fmtKm(cfg.dist)}</b> to the finish line`];
    if (cfg.time) goals.push(`⏱️ You have <b>${cfg.time} seconds</b>`); else goals.push("⏱️ No clock. Take your time!");
    goals.push("⛽ Pick up fuel cans so your tank doesn't run dry");
    if (cfg.maths && data.opts.maths) goals.push("🔢 Drive through the right answer on maths signs for a boost");
    goals.push(cfg.time ? "⭐⭐⭐ Finish with time to spare and no more than 1 bump" : "⭐⭐⭐ Finish with no more than 1 bump");
    $("intro-goals").innerHTML = goals.map(x => `<li>${x}</li>`).join("");
    $("intro-best").textContent = rec.stars ? `Your best: ${stars(rec.stars)}${rec.bestTime ? ` in ${rec.bestTime.toFixed(1)} s` : ""} · ${rec.bestPoints || 0} points` : "";
    current = cfg;
    show("intro");
    window.BrainSpeak.say(`Level ${i + 1}. ${m.name}. Drive ${(cfg.dist / 1000).toFixed(1)} kilometres${cfg.time ? ` in ${cfg.time} seconds` : ""}.`);
  }
  $("intro-back").addEventListener("click", () => { tap(); openScreen("levels"); });
  $("intro-go").addEventListener("click", () => race(current));

  // ---------- Free drive ----------
  function renderFree() {
    const s = st(), dists = RR.freeDistances(s);
    if (!freePick.km || !dists.includes(freePick.km)) freePick.km = dists[1];
    if (!RR.modeUnlocked(freePick.mode, data)) freePick.mode = "open";
    const chips = (box, items, key) => {
      $(box).innerHTML = "";
      items.forEach(([id, label, ok = true]) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "chip" + (freePick[key] === id ? " active" : "");
        b.textContent = ok ? label : `🔒 ${label}`; b.disabled = !ok;
        b.addEventListener("click", () => { tap(); freePick[key] = id; renderFree(); });
        $(box).appendChild(b);
      });
    };
    chips("free-modes", RR.MODE_ORDER.map(id => [id, `${RR.MODES[id].icon} ${RR.MODES[id].name}`, RR.modeUnlocked(id, data)]), "mode");
    chips("free-goals", Object.values(RR.GOALS).map(gl => [gl.id, `${gl.icon} ${gl.name}`]), "goal");
    chips("free-dists", dists.map(k => [k, `${k} km`]), "km");
    $("free-dist-wrap").hidden = freePick.goal !== "distance";
    $("free-desc").textContent = `${RR.MODES[freePick.mode].desc} ${RR.GOALS[freePick.goal].desc}` +
      (freePick.goal === "distance" && !RR.tune(s).timed ? " (No clock for your age group.)" : "");
    const best = data.free[freeKey()];
    $("free-best").textContent = best ? (freePick.goal === "distance" && best.time ? `Your best: ${best.time.toFixed(1)} s` : `Your best: ${fmtKm(best.dist)}`) : "";
  }
  const freeKey = () => `${freePick.mode}_${freePick.goal}${freePick.goal === "distance" ? "_" + freePick.km : ""}`;
  $("free-go").addEventListener("click", () => race(RR.freeConfig(freePick.mode, freePick.goal, st(), freePick.km)));

  // ---------- Garage ----------
  function renderGarage() {
    const box = $("cars"); box.innerHTML = "";
    const total = RR.totalStars(data);
    $("garage-stars").textContent = `⭐ ${total}`;
    RR.CARS.forEach(c => {
      const ok = RR.carUnlocked(c, data);
      const b = document.createElement("button");
      b.type = "button"; b.className = "car-card" + (myCar().id === c.id ? " on" : "") + (ok ? "" : " locked");
      b.innerHTML = `<canvas></canvas><b></b><small>${ok ? (myCar().id === c.id ? "✅ Driving" : "Tap to drive") : `🔒 ${c.stars} ⭐ needed`}</small>`;
      b.querySelector("b").textContent = c.name;
      b.addEventListener("click", () => {
        if (!ok) { toast(`Win ${c.stars - total} more ⭐ to unlock ${c.name}`, "warn"); return; }
        data.car = c.id; RR.save(data); tap(); renderGarage();
        const S = E.S; if (S && S.bot) S.car = c;
      });
      box.appendChild(b);
      requestAnimationFrame(() => E.preview(b.querySelector("canvas"), c));
    });
  }

  // ---------- Progress ----------
  function renderProgress() {
    data = RR.load();
    $("prog-title").textContent = `${data.name === "Guest" && !RR.nick() ? "Guest" : (RR.nick() || data.name)}'s progress`;
    const box = (v, l) => `<div class="stat-box"><b>${v}</b><span>${l}</span></div>`;
    $("stats").innerHTML = [
      box(`${RR.totalStars(data)} / 48`, "⭐ stars"),
      box(`${Object.values(data.levels).filter(l => l.stars).length} / 16`, "🏁 levels finished"),
      box(data.km.toFixed(1), "📏 km driven"),
      box(data.cans, "⛽ fuel cans"),
      box(data.races, "🚗 races"),
      box(data.mathsAsked ? `${data.mathsRight} / ${data.mathsAsked}` : "0", "🔢 maths signs right"),
      box(data.bestPoints, "🏆 best points"),
      box(RR.CARS.filter(c => RR.carUnlocked(c, data)).length + " / " + RR.CARS.length, "🎨 cars"),
    ].join("");
    const rows = RR.LEVELS.map((lv, i) => {
      const r = data.levels[i];
      const m = RR.MODES[lv.mode];
      if (i >= data.unlocked) return `<tr><td>${i + 1}</td><td>${m.icon} ${m.name}</td><td colspan="3">🔒 locked</td></tr>`;
      return `<tr><td>${i + 1}</td><td>${m.icon} ${m.name}</td><td>${stars(r ? r.stars || 0 : 0)}</td><td>${r && r.bestTime ? r.bestTime.toFixed(1) + " s" : "–"}</td><td>${r ? r.bestPoints || 0 : 0}</td></tr>`;
    });
    $("level-table").innerHTML = `<tr><th>#</th><th>Road</th><th>Stars</th><th>Best time</th><th>Points</th></tr>${rows.join("")}`;
    const fr = Object.entries(data.free);
    $("free-table").innerHTML = fr.length ? `<div class="table-wrap"><table><tr><th>Road</th><th>Goal</th><th>Best</th></tr>${fr.map(([k, v]) => {
      const [mode, goal, km] = k.split("_");
      return `<tr><td>${RR.MODES[mode].icon} ${RR.MODES[mode].name}</td><td>${RR.GOALS[goal].name}${km ? ` ${km} km` : ""}</td><td>${goal === "distance" && v.time ? v.time.toFixed(1) + " s" : fmtKm(v.dist)}</td></tr>`;
    }).join("")}</table></div>` : '<p class="hint">No free drives yet.</p>';
    resetArmed = false; $("reset-progress").textContent = "Reset my Road Race progress";
  }
  let resetArmed = false;
  $("reset-progress").addEventListener("click", () => {
    if (!resetArmed) { resetArmed = true; $("reset-progress").textContent = "Tap again to really reset (this can't be undone)"; return; }
    const name = RR.nick();
    try { localStorage.removeItem(`roadrace:${(name || "guest").toLowerCase()}`); } catch {}
    data = RR.load(); RR.save(data); renderProgress(); toast("Progress reset.", "warn");
  });

  // ---------- Racing ----------
  let startBest = 0;
  function race(cfg) {
    tap();
    window.RaceAudio.unlock();
    current = cfg;
    data = RR.load();
    E.start(cfg, { car: myCar(), autoGas: autoGas(), maths: data.opts.maths });
    $("touch").classList.toggle("auto", autoGas());
    $("hud-time-label").textContent = cfg.time ? "⏱️ Time left" : "⏱️ Time";
    $("prog").style.visibility = cfg.dist ? "visible" : "hidden";
    $("end").querySelector(".lb")?.remove();
    show(null);
    window.BrainSound.begin();
    startBest = Number(localStorage.getItem(`best:${GAME_ID}`) || 0);
  }

  let hudTick = 0;
  E.ev.onHud = S => {
    // Countdown numbers
    if (S.state === "count") { const n = Math.ceil(S.count - 0.6); $("count").hidden = n <= 0; $("count").textContent = n > 0 ? n : ""; }
    else if (!$("count").hidden) $("count").hidden = true;
    if (++hudTick % 3) return;
    const c = S.cfg;
    const shown = c.time != null ? S.timeLeft : S.t;
    $("hud-time").textContent = fmtT(shown);
    $("hud-time-box").classList.toggle("red", c.time != null && S.timeLeft <= 10);
    $("hud-dist").textContent = c.dist ? `${(Math.min(S.z, c.dist) / 1000).toFixed(2)} / ${(c.dist / 1000).toFixed(2)} km` : fmtKm(S.z);
    if (c.dist) { const p = Math.min(100, S.z / c.dist * 100); $("prog-fill").style.width = p + "%"; $("prog-car").style.left = p + "%"; }
    $("fuel-fill").style.width = S.fuel + "%";
    $("fuel-fill").parentElement.classList.toggle("low", S.fuel < 25);
    $("hud-speed").textContent = Math.round(S.v * 3.6);
  };

  let toastT = 0;
  function toast(msg, kind = "") {
    const t = $("toast");
    t.textContent = msg; t.className = `toast show ${kind}`;
    clearTimeout(toastT); toastT = setTimeout(() => { t.className = "toast"; }, kind === "go" ? 800 : 1800);
  }
  E.ev.onToast = toast;

  const LANE_COLS = ["#ff6b6b", "#4dabf7", "#9775fa", "#20c997"];
  let bannerT = 0;
  E.ev.onBanner = (gt, doneGate) => {
    const b = $("banner");
    clearTimeout(bannerT);
    if (gt) {
      b.className = "banner";
      b.innerHTML = `<div class="q"></div><div class="ans"></div><small>Drive through the right answer!</small>`;
      b.querySelector(".q").textContent = `🔢 ${gt.q.show}`;
      gt.list.forEach((a, i) => { const s = document.createElement("span"); s.style.background = LANE_COLS[i % 4]; s.textContent = a; b.querySelector(".ans").appendChild(s); });
      b.hidden = false;
      window.BrainSpeak.say(gt.q.say);
    } else if (doneGate) {
      const ans = `${doneGate.q.q} ${/^\p{Extended_Pictographic}/u.test(doneGate.q.q) ? "→" : "="} ${doneGate.q.a}`;
      b.className = `banner ${doneGate.result ? "good" : "bad"}`;
      b.innerHTML = `<div class="q"></div><small></small>`;
      b.querySelector(".q").textContent = doneGate.result ? `✅ Right! ${ans}` : `🤔 Nice try! ${ans}`;
      b.querySelector("small").textContent = doneGate.result ? (current.time && current.goal !== "time" ? "Speed boost and +3 seconds!" : "Speed boost!") : "Keep going, you'll get the next one.";
      b.hidden = false;
      window.BrainSpeak.say(doneGate.result ? `Right! ${doneGate.q.a}. Speed boost!` : `Nice try. The answer is ${doneGate.q.a}.`);
      bannerT = setTimeout(() => { b.hidden = true; }, 2200);
    }
  };

  // Race over: save the result for this driver and show the results screen.
  E.ev.onEnd = res => {
    $("banner").hidden = true; $("count").hidden = true;
    data = RR.load();
    const starsBefore = RR.totalStars(data);
    const c = res.cfg;
    data.races++; data.km += res.dist / 1000; data.cans += res.cans; data.bumps += res.bumps;
    data.mathsRight += res.mathsRight; data.mathsAsked += res.mathsAsked;
    let newRecord = false, unlockedNext = false;
    if (c.level != null) {
      const rec = data.levels[c.level] || { stars: 0, bestPoints: 0 };
      if (res.stars > (rec.stars || 0)) rec.stars = res.stars;
      if (res.kind === "finish") {
        data.finished++;
        if (!rec.bestTime || res.time < rec.bestTime) { if (rec.bestTime) newRecord = true; rec.bestTime = res.time; }
        if (c.level + 1 >= data.unlocked && c.level + 1 < RR.LEVELS.length) { data.unlocked = c.level + 2; unlockedNext = true; }
      }
      rec.bestPoints = Math.max(rec.bestPoints || 0, res.points);
      data.levels[c.level] = rec;
    } else {
      const k = `${c.mode}_${c.goal}${c.goal === "distance" ? "_" + c.dist / 1000 : ""}`;
      const old = data.free[k];
      if (c.goal === "distance") {
        if (res.kind === "finish" && (!old || !old.time || res.time < old.time)) { newRecord = !!old; data.free[k] = { time: res.time, dist: res.dist }; }
        else if (!old) data.free[k] = { dist: res.dist };
      } else if (!old || res.dist > old.dist) { newRecord = !!old; data.free[k] = { dist: res.dist }; }
    }
    data.bestPoints = Math.max(data.bestPoints, res.points);
    RR.save(data);
    const newBest = res.points > startBest;
    if (newBest) try { localStorage.setItem(`best:${GAME_ID}`, res.points); } catch {}

    const titles = { finish: "🏁 You made it!", "timeup-trial": "⏱️ Time's up!", timeup: "⏱️ Out of time", fuel: "⛽ Out of fuel" };
    $("end-title").textContent = titles[res.kind] || "Race over";
    $("end-stars").innerHTML = c.level != null ? [0, 1, 2].map(i => `<span class="${i < res.stars ? "" : "off"}" style="animation-delay:${0.2 + i * 0.25}s">⭐</span>`).join("") : "";
    const msgs = {
      finish: c.level != null ? (res.stars === 3 ? "Perfect driving! Three stars!" : res.stars === 2 ? "Great job! Fewer bumps for 3 stars." : "You finished! Be quicker for more stars.") : `You drove ${fmtKm(res.dist)} in ${res.time.toFixed(1)} seconds.`,
      "timeup-trial": `You drove ${fmtKm(res.dist)} in 60 seconds!`,
      timeup: `So close! You drove ${fmtKm(res.dist)}. Grab the boosts and avoid bumps.`,
      fuel: c.goal === "fuel" ? `One tank took you ${fmtKm(res.dist)}!` : `You ran out of fuel after ${fmtKm(res.dist)}. Pick up more cans!`,
    };
    $("end-msg").textContent = msgs[res.kind];
    const box = (v, l) => `<div class="stat-box"><b>${v}</b><span>${l}</span></div>`;
    $("end-stats").innerHTML = [box(fmtKm(res.dist), "📏 distance"), box(`${res.time.toFixed(1)} s`, "⏱️ time"), box(res.cans, "⛽ fuel cans"),
      box(res.bumps, "💥 bumps"), res.mathsAsked ? box(`${res.mathsRight} / ${res.mathsAsked}`, "🔢 maths right") : ""].join("");
    $("end-points").textContent = res.points;
    $("end-best").textContent = newBest ? "🏆 New best score!" : newRecord ? "🏆 New personal record!" : `Best score: ${Math.max(startBest, res.points)}`;
    const starsAfter = RR.totalStars(data);
    const newCars = RR.CARS.filter(car => car.stars > starsBefore && car.stars <= starsAfter);
    $("end-unlock").hidden = !newCars.length && !unlockedNext;
    $("end-unlock").textContent = [unlockedNext ? `🔓 Level ${c.level + 2} unlocked!` : "", newCars.length ? `🎨 New car: ${newCars.map(x => x.name).join(", ")}! Find it in the Garage.` : ""].filter(Boolean).join(" ");
    const hasNext = c.level != null && c.level + 1 < RR.LEVELS.length && c.level + 1 < data.unlocked;
    $("e-next").hidden = !hasNext;
    $("e-levels").textContent = c.level != null ? "🗺️ Levels" : "🚗 Free drive";
    window.RaceAudio.play(res.kind === "finish" ? "finish" : "wrong");
    setTimeout(() => {
      window.BrainSound.end(newBest || res.stars === 3);
      if (res.kind === "finish" && !(newBest || res.stars === 3) && window.BrainConfetti) window.BrainConfetti.small();
      show("end");
      window.BrainSpeak.say(`${$("end-title").textContent.replace(/^\S+\s/, "")} ${$("end-msg").textContent} You scored ${res.points} points.`);
      if (res.points > 0) window.dispatchEvent(new CustomEvent("game-over", { detail: { game: GAME_ID, score: res.points, stars: res.stars || 0 } }));
    }, 900);
  };

  $("e-next").addEventListener("click", () => { tap(); openIntro(current.level + 1); });
  $("e-retry").addEventListener("click", () => race(current.level != null ? RR.levelConfig(current.level, st()) : current));
  $("e-levels").addEventListener("click", () => { tap(); openScreen(current.level != null ? "levels" : "free"); });
  $("e-menu").addEventListener("click", () => { tap(); openScreen("menu"); });

  // ---------- Pause ----------
  function pause() { const S = E.S; if (!S || S.bot || S.state === "done") return; E.pause(true); show("pause"); }
  $("pause-btn").addEventListener("click", pause);
  $("p-resume").addEventListener("click", () => { E.pause(false); show(null); });
  $("p-restart").addEventListener("click", () => { window.BrainSound.stop(); race(current.level != null ? RR.levelConfig(current.level, st()) : current); });
  $("p-quit").addEventListener("click", () => { window.BrainSound.stop(); E.stop(); openScreen(current.level != null ? "levels" : "menu"); });
  addEventListener("keydown", e => {
    if (e.key !== "Escape" && e.key !== "p" && e.key !== "P") return;
    if (document.querySelector(".sp-shade")) return;
    const S = E.S;
    if (S && !S.bot && S.state === "paused") { E.pause(false); show(null); }
    else pause();
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

  // ---------- Touch buttons ----------
  E.bindHold($("t-left"), "left");
  E.bindHold($("t-right"), "right");
  E.bindHold($("t-gas"), "gas");
  E.bindHold($("t-brake"), "brake");

  // ---------- Start ----------
  window.BrainPanel.mount($("tools"));
  if (data.opts.tilt) E.setTilt(true);
  openScreen("menu");
  window.RoadRaceUI = { race, openScreen, data: () => data };
})();
