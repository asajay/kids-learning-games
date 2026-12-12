// Road Race: modes, levels, cars in the garage, maths signs and each player's saved progress.
(function () {
  const MODES = {
    open:   { id: "open",   name: "Open Road",      icon: "🌳", lanes: 3, traffic: "none",
              desc: "No traffic. Just you, the curves and the fuel cans." },
    busy:   { id: "busy",   name: "Busy Road",      icon: "🚗", lanes: 3, traffic: "same",
              desc: "Cars going your way. Overtake them without bumping." },
    oneway: { id: "oneway", name: "One-Way Street", icon: "⬆️", lanes: 4, traffic: "same", laneChange: true,
              desc: "Four lanes, all going your way. Watch out for cars changing lanes." },
    twoway: { id: "twoway", name: "Two-Way Road",   icon: "↕️", lanes: 4, traffic: "two",
              desc: "Keep to your side on the left. Cars come towards you on the right." },
  };
  const MODE_ORDER = ["open", "busy", "oneway", "twoway"];

  // t0: seconds the level takes at top speed. slack: how much extra time you get.
  // density: how busy the traffic is. curve: how much the road bends (metres). night: evening drive.
  const L = (mode, t0, slack, density, curve, maths, night = false) => ({ mode, t0, slack, density, curve, maths, night });
  const LEVELS = [
    L("open", 22, 1.75, 0, 0.6, false), L("open", 30, 1.65, 0, 1.3, true),
    L("open", 38, 1.55, 0, 2.0, true),  L("open", 46, 1.5, 0, 2.8, true),
    L("busy", 32, 1.75, 0.4, 0.6, false), L("busy", 40, 1.7, 0.55, 1.0, true),
    L("busy", 48, 1.65, 0.65, 1.6, true), L("busy", 56, 1.6, 0.75, 2.2, true, true),
    L("oneway", 38, 1.75, 0.5, 0.6, false), L("oneway", 46, 1.7, 0.65, 1.0, true),
    L("oneway", 54, 1.65, 0.75, 1.5, true), L("oneway", 62, 1.6, 0.85, 2.0, true, true),
    L("twoway", 40, 1.9, 0.45, 0.6, false), L("twoway", 50, 1.9, 0.5, 1.0, true),
    L("twoway", 60, 1.85, 0.6, 1.5, true),  L("twoway", 70, 1.8, 0.7, 2.0, true, true),
  ];

  const CARS = [
    { id: "red",    name: "Red Rocket",    body: "#e03131", stars: 0 },
    { id: "blue",   name: "Blue Breeze",   body: "#1c7ed6", stars: 0 },
    { id: "green",  name: "Green Gecko",   body: "#2f9e44", stars: 4 },
    { id: "yellow", name: "Sunny Bug",     body: "#fcc419", stars: 8 },
    { id: "purple", name: "Purple Comet",  body: "#7048e8", stars: 14 },
    { id: "orange", name: "Orange Zoom",   body: "#f76707", stars: 20 },
    { id: "white",  name: "Snow Racer",    body: "#f1f3f5", stripe: "#1c7ed6", stars: 26 },
    { id: "pink",   name: "Bubblegum",     body: "#f06595", stripe: "#fff0f6", stars: 32 },
    { id: "black",  name: "Night Panther", body: "#25262b", stripe: "#ffd43b", stars: 40 },
    { id: "gold",   name: "Golden Champ",  body: "#f2b705", stripe: "#fff3bf", stars: 48 },
  ];

  // How the game changes with the player's age group and level (skill 0 = youngest beginner, 14 = oldest advanced).
  function tune(st) {
    const s = st.skill;
    return {
      maxV: 11 + s * 1.2,                       // top speed in metres per second (40 to 100 km/h)
      timed: st.ageIndex > 0,                   // no clock for ages 3 to 5
      autoGas: st.ageIndex <= 1,                // car drives itself forward for the youngest
      laneAssist: st.ageIndex === 0 || (st.ageIndex === 1 && st.level === 1),
      rangeFrac: 0.95 - s * 0.02,               // share of a level one full tank covers
      traffic: 0.6 + s * 0.04,
    };
  }

  function levelConfig(i, st) {
    const lv = LEVELS[i], tn = tune(st);
    const dist = Math.max(200, Math.round(lv.t0 * tn.maxV / 50) * 50);
    const time = tn.timed ? Math.ceil(dist / tn.maxV * lv.slack) : null;
    return { ...lv, level: i, goal: "distance", dist, time, range: dist * tn.rangeFrac };
  }

  // Free Drive: any mode you have unlocked, with three kinds of goal.
  const GOALS = {
    distance: { id: "distance", name: "Distance target", icon: "🏁", desc: "Reach the finish before the clock runs out." },
    time:     { id: "time",     name: "Time trial",      icon: "⏱️", desc: "Go as far as you can in 60 seconds." },
    fuel:     { id: "fuel",     name: "Fuel challenge",  icon: "⛽", desc: "No clock. How far can you go before the fuel runs out?" },
  };
  function freeConfig(mode, goal, st, km) {
    const tn = tune(st);
    const base = { mode, curve: 1.4, maths: true, night: false, density: mode === "open" ? 0 : 0.6, level: null, goal };
    if (goal === "distance") {
      const dist = km * 1000;
      return { ...base, dist, time: tn.timed ? Math.ceil(dist / tn.maxV * 1.6) : null, range: dist * tn.rangeFrac };
    }
    if (goal === "time") return { ...base, dist: null, time: 60, range: tn.maxV * 40 };
    return { ...base, dist: null, time: null, range: tn.maxV * 30 };
  }
  function freeDistances(st) {
    const v = tune(st).maxV;
    return v < 16 ? [0.5, 1, 2] : v < 22 ? [1, 2, 3] : [1, 2, 5];
  }

  // ---------- Maths road signs ----------
  const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
  const pick = a => a[rand(0, a.length - 1)];
  function question(st) {
    const lv = st.level;
    let q, a;
    switch (st.age) {
      case "3-5": {
        const n = rand(1, 2 + lv);
        q = pick(["⭐", "🍎", "🎈", "🐟"]).repeat(n); a = n;
        return { q, a, say: `How many? ${q}`, show: `How many? ${q}`, neg: false };
      }
      case "5-7": { const x = rand(0, 2 + lv * 2), y = rand(0, 2 + lv * 2); q = `${x} + ${y}`; a = x + y; break; }
      case "7-9":
        if (lv === 1) { const x = rand(2, 12), y = rand(1, 8); q = `${x} + ${y}`; a = x + y; }
        else if (lv === 2) { const x = rand(8, 20), y = rand(1, x); q = `${x} − ${y}`; a = x - y; }
        else { const t = pick([2, 5, 10]), y = rand(1, 10); q = `${t} × ${y}`; a = t * y; }
        break;
      case "9-11": {
        const t = lv === 1 ? rand(2, 5) : lv === 2 ? rand(2, 9) : rand(3, 12), y = rand(2, 12);
        if (lv === 3 && Math.random() < 0.4) { q = `${t * y} ÷ ${t}`; a = y; } else { q = `${t} × ${y}`; a = t * y; }
        break;
      }
      default: {
        if (lv === 1) { const t = rand(3, 12), y = rand(3, 12); q = `${t} × ${y}`; a = t * y; }
        else if (lv === 2) {
          if (Math.random() < 0.5) { const n = rand(2, 15); q = `${n}²`; a = n * n; }
          else { const p = pick([10, 20, 25, 50]), n = pick([40, 60, 80, 120, 200, 240]); q = `${p}% of ${n}`; a = p * n / 100; }
        } else {
          const r = Math.random();
          if (r < 0.33) { const x = rand(-12, 12), y = rand(2, 15); q = `${x} − ${y}`; a = x - y; }
          else if (r < 0.66) { const n = rand(2, 13); q = `√${n * n}`; a = n; }
          else { const x = rand(2, 9), y = rand(2, 9), z = rand(2, 9); q = `${x} + ${y} × ${z}`; a = x + y * z; }
        }
      }
    }
    return { q, a, say: `What is ${q}?`, show: `${q} = ?`, neg: st.age === "11-14" && lv === 3 };
  }
  // n answers, one right, laid out one per lane.
  function answers(qq, n) {
    const set = new Set([qq.a]);
    const offs = [1, -1, 2, -2, 10, -10, 3, -3, 5, -5];
    let k = 0;
    while (set.size < n && k < 60) {
      const w = qq.a + (k < offs.length ? offs[k] : rand(-9, 9));
      if ((w >= 0 || qq.neg) && w !== qq.a) set.add(w);
      k++;
    }
    const list = [...set].slice(0, n).sort(() => Math.random() - 0.5);
    return { list, right: list.indexOf(qq.a) };
  }

  // ---------- Saved progress, one record per nickname on this device ----------
  const KEY = n => `roadrace:${(n || "guest").toLowerCase()}`;
  const nick = () => (window.BrainNick && window.BrainNick.get()) || "";
  const blank = name => ({
    v: 1, name: name || "Guest", unlocked: 1, levels: {}, free: {}, car: "red",
    km: 0, cans: 0, races: 0, finished: 0, mathsRight: 0, mathsAsked: 0, bumps: 0, bestPoints: 0,
    opts: { maths: true, tilt: false, autoGas: null }, last: 0,
  });
  function load(name = nick()) {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY(name)) || "null"); } catch {}
    const b = blank(name);
    if (!d || typeof d !== "object") return b;
    return { ...b, ...d, opts: { ...b.opts, ...(d.opts || {}) }, levels: d.levels || {}, free: d.free || {} };
  }
  function save(d, name = nick()) {
    d.last = Date.now();
    if (name) d.name = name;
    try { localStorage.setItem(KEY(name), JSON.stringify(d)); } catch {}
  }
  function totalStars(d) { return Object.values(d.levels).reduce((s, l) => s + (l.stars || 0), 0); }
  function drivers() {
    const out = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith("roadrace:") || k === "roadrace:guest") continue;
        try { const d = JSON.parse(localStorage.getItem(k)); if (d && d.name) out.push({ name: d.name, stars: totalStars(d), last: d.last || 0 }); } catch {}
      }
    } catch {}
    return out.sort((a, b) => b.last - a.last);
  }
  function carUnlocked(car, d) { return totalStars(d) >= car.stars; }
  function modeUnlocked(mode, d) {
    const first = LEVELS.findIndex(l => l.mode === mode);
    return d.unlocked > first;
  }

  window.RoadRace = {
    MODES, MODE_ORDER, LEVELS, CARS, GOALS, tune, levelConfig, freeConfig, freeDistances,
    question, answers, load, save, totalStars, drivers, carUnlocked, modeUnlocked, nick,
  };
})();
