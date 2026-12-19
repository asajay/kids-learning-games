// Sunny Road: the milestone mode shared by the kid town and the city edition of Sunny Town.
// Players earn Sunny Points (SP) for good play, climb a 50-level road with ranks, get 2 or 3 daily goals,
// pick a profile icon and see a weekly and all-time Top 20 for their age band.
// The board is saved on this device only (localStorage lb:sunny-road_<band>), like the other BrainArcade boards.
//
// A game calls SunnyRoad.init({ world: "town" | "city", isPlaying, onOpen, onClose, hud }) once,
// then SunnyRoad.track(action, { key, learn }) for things the player does and SunnyRoad.once(id, sp) for one-time wins.
(function () {
  "use strict";

  // ---------- Points ----------
  // Everyday actions. learn: true doubles them. The total from these is capped each day (see dayEveryday).
  const ACTIONS = {
    // kid town
    shift: { sp: 10, label: "Finish a job shift" },
    lesson: { sp: 10, learn: true, label: "Finish a lesson at the School" },
    right: { sp: 3, learn: true, label: "Get an answer right" },
    cross: { sp: 5, label: "Cross at a zebra crossing" },
    look: { sp: 5, learn: true, label: "Stop and look before you cross" },
    sign: { sp: 5, learn: true, label: "Read a word sign" },
    litter: { sp: 5, label: "Pick up litter" },
    petfed: { sp: 5, label: "Feed your pet" },
    talk: { sp: 3, label: "Say hello to someone" },
    enter: { sp: 2, label: "Go inside a place" },
    ducks: { sp: 2, label: "Feed the ducks" },
    sit: { sp: 1, label: "Sit on a bench" },
    swim: { sp: 3, label: "Go for a swim" },
    goal: { sp: 25, learn: true, label: "Reach a savings goal" },
    // city
    taxi: { sp: 15, label: "Finish a taxi fare" },
    race: { sp: 20, label: "Finish a race" },
    mission: { sp: 30, label: "Pass a story mission" },
    spar: { sp: 20, label: "Win at the Fight Gym" },
    fuel: { sp: 5, label: "Fill a tank at the petrol station" },
    paint: { sp: 5, label: "Repaint a car" },
    sea: { sp: 3, label: "Swim in the sea" },
    pond: { sp: 3, label: "Swim in the pond" },
    air: { sp: 5, label: "Big air off a ramp" },
    // Never worth points: stealing, wanted level, fights in the street, knocking people over.
    steal: { sp: 0 }, gang: { sp: 0 },
  };
  const EVERYDAY_CAP = 300;       // SP a day from everyday actions
  const PER_MINUTE = 40;          // and never more than this per minute played (+ a small start allowance)
  const START_ALLOWANCE = 60;
  const GOAL_SP = 50, ALL_GOALS_SP = 50, QUEST_SP = 100, WEEK_HELLO_SP = 25;

  // ---------- Road and ranks ----------
  const MAX_LEVEL = 50, GOLD_STAR_SP = 1500;
  const RANKS = [
    { from: 1, title: "Newcomer", color: "#adb5bd" },
    { from: 10, title: "Explorer", color: "#40c057" },
    { from: 20, title: "Helper", color: "#339af0" },
    { from: 30, title: "Town Star", color: "#9775fa" },
    { from: 40, title: "Legend", color: "#ff922b" },
    { from: 50, title: "Sunny Legend", color: "#fcc419" },
  ];
  // SP needed to reach level L (level 1 = 0). Each level costs 100 + 20 x (L - 2) more than the last.
  const levelStart = L => 100 * (L - 1) + 10 * (L - 1) * (L - 2);
  function levelInfo(sp) {
    let L = 1;
    while (L < MAX_LEVEL && sp >= levelStart(L + 1)) L++;
    const start = levelStart(L);
    if (L >= MAX_LEVEL) {
      const over = sp - start;
      return { level: L, into: over % GOLD_STAR_SP, need: GOLD_STAR_SP, goldStars: Math.floor(over / GOLD_STAR_SP), max: true };
    }
    return { level: L, into: sp - start, need: levelStart(L + 1) - start, goldStars: 0, max: false };
  }
  const rankFor = L => RANKS.filter(r => L >= r.from).pop();

  // ---------- Profile icons ----------
  // 12 free from the start; the rest unlock along the road. Saved as a short code, never a picture.
  const ICONS = [
    ["fox", "🦊"], ["cat", "🐱"], ["dog", "🐶"], ["panda", "🐼"], ["frog", "🐸"], ["owl", "🦉"],
    ["ball", "⚽"], ["star", "⭐"], ["rocket", "🚀"], ["bike", "🚲"], ["apple", "🍎"], ["music", "🎵"],
    ["lion", "🦁"], ["tiger", "🐯"], ["koala", "🐨"], ["penguin", "🐧"], ["bunny", "🐰"], ["unicorn", "🦄"],
    ["dino", "🦖"], ["turtle", "🐢"], ["dolphin", "🐬"], ["octopus", "🐙"], ["bee", "🐝"], ["parrot", "🦜"],
    ["basket", "🏀"], ["tennis", "🎾"], ["cricket", "🏏"], ["skate", "🛹"], ["medal", "🏅"], ["trophy", "🏆"],
    ["car", "🚗"], ["race", "🏎️"], ["moto", "🏍️"], ["plane", "✈️"], ["heli", "🚁"], ["ship", "🚢"],
    ["pizza", "🍕"], ["donut", "🍩"], ["icecream", "🍦"], ["cake", "🎂"], ["mango", "🥭"], ["sushi", "🍣"],
    ["guitar", "🎸"], ["art", "🎨"], ["game", "🎮"], ["crown", "👑"], ["gem", "💎"], ["sun", "🌞"],
  ];
  const FREE_ICONS = 12;
  // Locked icon i (0 = first locked) unlocks at this level: 3 at level 2, then more every few levels up to 48.
  const iconLevel = idx => idx < FREE_ICONS ? 1 : Math.min(48, 2 + Math.floor((idx - FREE_ICONS) * 46 / 36));
  const BGS = ["#4dabf7", "#69db7c", "#ffd43b", "#ff8787", "#b197fc", "#ffa94d", "#63e6be", "#f783ac"];

  // ---------- Daily goals ----------
  const GOALS = {
    town: [
      { id: "shift", act: "shift", icon: "💼", n: [1, 2], text: n => `Finish ${n} job shift${n > 1 ? "s" : ""}` },
      { id: "right", act: "right", icon: "✅", n: [4, 8], text: n => `Get ${n} answers right in jobs or lessons` },
      { id: "talk", act: "talk", icon: "👋", n: [2, 4], text: n => `Say hello to ${n} people` },
      { id: "enter", act: "enter", icon: "🚪", n: [2, 4], text: n => `Go inside ${n} different places` },
      { id: "cross", act: "cross", icon: "🚸", n: [1, 3], text: n => `Cross the road at a zebra crossing ${n} time${n > 1 ? "s" : ""}` },
      { id: "look", act: "look", icon: "👀", n: [1, 2], text: n => `Stop and look at the kerb before you cross (${n})` },
      { id: "ducks", act: "ducks", icon: "🦆", n: [1, 1], text: () => "Feed the ducks at the pond" },
      { id: "sit", act: "sit", icon: "🪑", n: [1, 1], text: () => "Sit on a park bench" },
      { id: "swim", act: "swim", icon: "🏊", n: [1, 1], text: () => "Go for a swim" },
      { id: "lesson", act: "lesson", icon: "🎓", n: [1, 1], text: () => "Take a lesson at the School" },
    ],
    city: [
      { id: "taxi", act: "taxi", icon: "🚕", n: [1, 3], text: n => `Finish ${n} taxi fare${n > 1 ? "s" : ""} (J in a car)` },
      { id: "race", act: "race", icon: "🏁", n: [1, 1], text: () => "Finish a checkpoint race (J in a car)" },
      { id: "mission", act: "mission", icon: "📖", n: [1, 1], text: () => "Pass a story mission" },
      { id: "fuel", act: "fuel", icon: "⛽", n: [1, 1], text: () => "Fill a tank at the petrol station" },
      { id: "paint", act: "paint", icon: "🎨", n: [1, 1], text: () => "Repaint a car at the paint shop" },
      { id: "swim", act: "sea", icon: "🌊", n: [1, 1], text: () => "Swim in the sea" },
      { id: "air", act: "air", icon: "🛫", n: [1, 2], text: n => `Get big air off a ramp${n > 1 ? ` ${n} times` : ""}` },
      { id: "spar", act: "spar", icon: "🥊", n: [1, 1], text: () => "Win a sparring match at the Fight Gym" },
    ],
  };

  // ---------- Dates ----------
  const pad = n => String(n).padStart(2, "0");
  const dayId = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  function weekId(d) {   // the Monday of this week
    const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
    return dayId(m);
  }
  let clock = () => new Date();   // tests can move time

  // ---------- Players ----------
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  };
  function bandOf(s) {
    if (!s) return "12-15";
    if (s.older) return "16-18";
    return ["3-5", "5-7", "7-9", "9-11"].includes(s.group) ? "u12" : "12-15";
  }
  const BAND_LABEL = { u12: "Under 12", "12-15": "12 to 15", "16-18": "16 to 18+" };

  function hash(str) {   // FNV-1a, just to spot a hand-edited save
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36);
  }
  const SALT = "sunny-road-v1";

  let st = null, nick = "", key = "", band = "12-15", world = "town", settings = null, host = {};
  function blank() { return { v: 1, days: {}, icon: "fox", bg: 0, board: null, u: 0, wk: "" }; }
  function seal(data) { const { seal: _, ...rest } = data; return hash(SALT + nick.toLowerCase() + JSON.stringify(rest)); }
  function load() {
    const raw = ls.get(key);
    st = blank();
    if (!raw) return;
    try {
      const data = JSON.parse(raw);
      st = Object.assign(blank(), data);
      if (data.seal !== seal(data)) st.u = 1;   // changed by hand: keeps its rewards but leaves the Top 20
    } catch { st = blank(); }
  }
  function store() { st.seal = seal(st); ls.set(key, JSON.stringify(st)); }

  function day(id = dayId(clock())) {
    return st.days[id] || (st.days[id] = { a: {}, e: 0, m: 0, g: [], o: {}, k: [] });
  }
  // Everyday SP that counts for a day: capped at 300 and at 40 a minute of play.
  const dayEveryday = d => Math.min(d.e, EVERYDAY_CAP, START_ALLOWANCE + PER_MINUTE * d.m);
  const dayGoals = d => d.g.length * GOAL_SP + (d.g.includes("*all") ? ALL_GOALS_SP - GOAL_SP : 0);
  const dayOnce = d => Object.values(d.o).reduce((s, v) => s + v, 0);
  const dayTotal = d => dayEveryday(d) + dayGoals(d) + dayOnce(d);
  function totals() {
    const now = clock(), wk = weekId(now), today = dayId(now);
    let total = 0, week = 0, bestWeek = {};
    for (const [id, d] of Object.entries(st.days)) {
      if (id > today) continue;   // a day from the future (clock was moved back): not counted
      const t = dayTotal(d);
      total += t;
      const w = weekId(new Date(id + "T12:00:00"));
      bestWeek[w] = (bestWeek[w] || 0) + t;
      if (w === wk) week += t;
    }
    return { total, week, best: Math.max(0, ...Object.values(bestWeek)) };
  }
  // The device clock went back to before a day already played: no goals or week bonus until it catches up.
  const clockBack = () => Object.keys(st.days).some(id => id > dayId(clock()));

  function goalsToday() {
    const today = dayId(clock());
    const little = settings && settings.group === "3-5";
    const count = band === "u12" ? 2 : 3;
    const pool = GOALS[world].slice();
    let seed = parseInt(hash(today + nick.toLowerCase() + world), 36) || 1;
    const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 4294967296; };
    const out = [];
    while (out.length < count && pool.length) {
      const g = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
      const n = little || band === "u12" ? g.n[0] : g.n[1];
      out.push({ id: g.id, act: g.act, icon: g.icon, n, text: g.text(n) });
    }
    return out;
  }

  // ---------- Board ----------
  const boardKey = () => `lb:sunny-road_${band}`;
  const boardOn = () => st.board == null ? band !== "u12" : !!st.board;
  function readBoard() { try { return JSON.parse(ls.get(boardKey()) || "[]"); } catch { return []; } }
  function writeBoard() {
    if (!nick) return;
    const t = totals(), info = levelInfo(t.total);
    let list = readBoard().filter(e => e && e.nickname && e.nickname.toLowerCase() !== nick.toLowerCase());
    if (boardOn() && !st.u) {
      list.push({ nickname: nick, icon: st.icon, bg: st.bg, level: info.level, total: t.total, wk: weekId(clock()), week: t.week, t: Date.now() });
    }
    list.sort((a, b) => b.total - a.total || a.t - b.t);
    ls.set(boardKey(), JSON.stringify(list.slice(0, 60)));
  }
  function ranked(which) {
    const wk = weekId(clock());
    let list = readBoard();
    if (which === "week") list = list.filter(e => e.wk === wk && e.week > 0).sort((a, b) => b.week - a.week || a.t - b.t);
    else list = list.slice().sort((a, b) => b.total - a.total || a.t - b.t);
    return list;
  }
  function myPlace(which = "week") {
    if (!nick) return 0;
    const i = ranked(which).findIndex(e => e.nickname.toLowerCase() === nick.toLowerCase());
    return i < 0 ? 0 : i + 1;
  }

  // ---------- Awards ----------
  let toastEl = null, chipEl = null, panelEl = null, lastLevel = 1, minuteTimer = 0;
  function award(gainSp, why) {
    const t = totals(), info = levelInfo(t.total);
    if (gainSp > 0) toast(`+${gainSp} points · ${why}`);
    if (info.level > lastLevel) {
      const r = rankFor(info.level), newRank = rankFor(lastLevel) !== r;
      lastLevel = info.level;
      const unlocked = ICONS.filter((_, i) => iconLevel(i) === info.level).map(x => x[1]).join(" ");
      toast(`🎉 Level ${info.level}!${newRank ? ` You are now a ${r.title}!` : ""}${unlocked ? ` New icon: ${unlocked}` : ""}`, "big");
      if (window.BrainConfetti) window.BrainConfetti[newRank ? "big" : "small"]();
      if (window.BrainSound) window.BrainSound.play("levelup");
    }
    store(); writeBoard(); refreshChip();
    if (panelEl && !panelEl.hidden) render();
  }
  function checkGoals() {
    if (clockBack()) return 0;
    const d = day(), goals = goalsToday();
    let gained = 0;
    for (const g of goals) {
      if (d.g.includes(g.id) || (d.a[g.act] || 0) < g.n) continue;
      d.g.push(g.id); gained += GOAL_SP;
      toast(`🎯 Goal done! +${GOAL_SP} points`, "big");
    }
    if (gained && goals.every(g => d.g.includes(g.id)) && !d.g.includes("*all")) {
      d.g.push("*all"); gained += ALL_GOALS_SP;   // the bonus for finishing all of today's goals
      toast(`🌟 All goals done! +${ALL_GOALS_SP} bonus points`, "big");
    }
    return gained;
  }
  function track(action, opt = {}) {
    if (!st) return 0;
    const def = ACTIONS[action];
    if (!def || !def.sp) return 0;
    const d = day();
    if (opt.key) {   // once a day per person or place
      const k = action + ":" + opt.key;
      if (d.k.includes(k)) return 0;
      d.k.push(k);
    }
    d.a[action] = (d.a[action] || 0) + 1;
    const before = dayEveryday(d);
    d.e += def.sp * ((def.learn || opt.learn) ? 2 : 1);
    const gained = dayEveryday(d) - before + checkGoals();
    award(gained, def.label);
    return gained;
  }
  function once(id, sp, why) {
    if (!st) return 0;
    for (const d of Object.values(st.days)) if (id in d.o) return 0;
    day().o[id] = sp;
    award(sp, why || "Well done!");
    return sp;
  }
  const quest = (id, title) => once("quest:" + world + ":" + id, QUEST_SP, `Quest: ${title}`);

  // Minutes of real play (menu closed, tab visible) feed the speed limit, and the first minute of a week gives a hello bonus.
  function minuteTick() {
    if (!st || document.hidden || !(host.isPlaying && host.isPlaying())) return;
    const d = day();
    d.m = Math.round((d.m + 5 / 60) * 1000) / 1000;
    const wk = weekId(clock());
    if (st.wk !== wk && d.m >= 1 && !clockBack()) { st.wk = wk; once("week:" + wk, WEEK_HELLO_SP, "New week bonus"); return; }
    if (Math.round(d.m * 12) % 12 === 0) store();   // save the minutes about once a minute
  }

  // ---------- UI ----------
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const iconOf = code => (ICONS.find(i => i[0] === code) || ICONS[0])[1];
  function avatar(code, bg, size = "") {
    const a = el("span", "sr-avatar " + size, iconOf(code));
    a.style.background = BGS[bg] || BGS[0];
    return a;
  }
  function toast(text, kind) {
    if (!toastEl) return;
    const t = el("div", "sr-toast" + (kind === "big" ? " big" : ""), text);
    toastEl.appendChild(t);
    while (toastEl.children.length > 3) toastEl.firstChild.remove();
    setTimeout(() => t.classList.add("out"), kind === "big" ? 3600 : 1800);
    setTimeout(() => t.remove(), kind === "big" ? 4200 : 2300);
  }
  function refreshChip() {
    if (!chipEl) return;
    const t = totals(), info = levelInfo(t.total), place = boardOn() && !st.u ? myPlace("week") : 0;
    chipEl.textContent = place && place <= 20 ? `🏆 #${place}` : `🛣️ Lv ${info.level}`;
    chipEl.title = `Level ${info.level}, ${t.total} points${place ? `, #${place} this week` : ""}. Tap to see your goals and the Top 20.`;
  }

  let tab = "road", boardTab = "week";
  function open(which) {
    if (!panelEl) return;
    if (which) tab = which;
    panelEl.hidden = false;
    if (host.onOpen) host.onOpen();
    render();
    const b = panelEl.querySelector(".sr-tabs button.on"); if (b) b.focus();
  }
  function close() {
    if (!panelEl || panelEl.hidden) return;
    panelEl.hidden = true;
    if (host.onClose) host.onClose();
  }

  function render() {
    const body = panelEl.querySelector(".sr-body");
    panelEl.querySelectorAll(".sr-tabs button").forEach(b => { b.classList.toggle("on", b.dataset.tab === tab); b.setAttribute("aria-selected", b.dataset.tab === tab); });
    body.innerHTML = "";
    ({ road: renderRoad, today: renderToday, top: renderTop, me: renderMe })[tab](body);
  }
  function header(body) {
    const t = totals(), info = levelInfo(t.total), r = rankFor(info.level);
    const card = el("div", "sr-card");
    card.appendChild(avatar(st.icon, st.bg, "big"));
    const txt = el("div", "sr-card-text");
    txt.appendChild(el("b", "sr-nick", nick || "Guest"));
    const title = el("span", "sr-rank", r.title); title.style.background = r.color;
    txt.appendChild(title);
    txt.appendChild(el("span", "sr-lv", `Level ${info.level}${info.goldStars ? ` · ${"🌟".repeat(Math.min(5, info.goldStars))}${info.goldStars > 5 ? "+" + (info.goldStars - 5) : ""}` : ""} · ${t.total} points`));
    const bar = el("div", "sr-bar"); const fill = el("i"); fill.style.width = Math.round(100 * info.into / info.need) + "%"; bar.appendChild(fill);
    txt.appendChild(bar);
    txt.appendChild(el("small", "", info.max ? `${info.need - info.into} more points for a Gold Star` : `${info.need - info.into} more points to level ${info.level + 1}`));
    card.appendChild(txt);
    body.appendChild(card);
    if (!nick) body.appendChild(el("p", "sr-note", "Pick a nickname on the home page to keep your points and join the Top 20."));
    if (st.u) body.appendChild(el("p", "sr-note", "Your save was changed outside the game, so you can't be on the Top 20. You keep everything you won."));
    return info;
  }
  function renderRoad(body) {
    const info = header(body);
    body.appendChild(el("h3", "", "Next levels"));
    const road = el("ol", "sr-road");
    const from = Math.max(1, info.level - 1), to = Math.min(MAX_LEVEL, info.level + 3);
    for (let L = from; L <= to; L++) {
      const li = el("li", L < info.level ? "done" : L === info.level ? "here" : "");
      li.appendChild(el("span", "sr-stop", String(L)));
      const r = RANKS.find(x => x.from === L);
      const icons = ICONS.filter((_, i) => iconLevel(i) === L && i >= FREE_ICONS).map(x => x[1]).join(" ");
      const what = [r ? `Rank: ${r.title}` : "", icons ? `Icons ${icons}` : ""].filter(Boolean).join(" · ");
      li.appendChild(el("span", "", `${L === info.level ? "You are here" : L < info.level ? "Done" : `${levelStart(L)} points`}${what ? " · " + what : ""}`));
      road.appendChild(li);
    }
    body.appendChild(road);
    body.appendChild(el("h3", "", "Ranks"));
    const ranks = el("div", "sr-ranks");
    RANKS.forEach(r => { const s = el("span", info.level >= r.from ? "got" : "", `${r.title} · Lv ${r.from}`); s.style.borderColor = r.color; ranks.appendChild(s); });
    body.appendChild(ranks);
  }
  function renderToday(body) {
    const d = day(), goals = goalsToday();
    body.appendChild(el("h3", "", "🎯 Today's goals"));
    if (clockBack()) body.appendChild(el("p", "sr-note", "Your clock looks wrong, so goals are stopped for now."));
    const ul = el("ul", "sr-goals");
    goals.forEach(g => {
      const have = Math.min(g.n, d.a[g.act] || 0), done = d.g.includes(g.id);
      const li = el("li", done ? "done" : "");
      li.appendChild(el("span", "sr-gi", done ? "✅" : g.icon));
      const t = el("div");
      t.appendChild(el("span", "", g.text));
      const bar = el("div", "sr-bar"); const f = el("i"); f.style.width = Math.round(100 * have / g.n) + "%"; bar.appendChild(f); t.appendChild(bar);
      li.appendChild(t);
      li.appendChild(el("b", "", done ? `+${GOAL_SP}` : `${have}/${g.n}`));
      ul.appendChild(li);
    });
    body.appendChild(ul);
    body.appendChild(el("p", "sr-small", `Do all ${goals.length} for +${ALL_GOALS_SP} bonus points. New goals tomorrow!`));
    const ev = dayEveryday(d);
    body.appendChild(el("h3", "", `Points today: ${dayTotal(d)}`));
    const bar = el("div", "sr-bar wide"); const f = el("i"); f.style.width = Math.round(100 * Math.min(1, ev / EVERYDAY_CAP)) + "%"; bar.appendChild(f); body.appendChild(bar);
    body.appendChild(el("p", "sr-small", ev >= EVERYDAY_CAP ? "You got all the playing points for today! Goals and quests still give points. Time for a break? 🙂" : `${ev} of ${EVERYDAY_CAP} playing points today. Goals and quests give extra.`));
    body.appendChild(el("h3", "", "How to get points"));
    const tbl = el("ul", "sr-earn");
    const list = Object.entries(ACTIONS).filter(([k, a]) => a.sp && (world === "city" ? ["taxi", "race", "mission", "spar", "fuel", "paint", "sea", "air"] : ["shift", "lesson", "right", "cross", "look", "sign", "litter", "petfed", "talk", "enter", "ducks", "swim", "goal"]).includes(k));
    list.forEach(([, a]) => tbl.appendChild(el("li", "", `${a.label}: ${a.sp * (a.learn ? 2 : 1)}${a.learn ? " (x2 for learning 🧠)" : ""}`)));
    tbl.appendChild(el("li", "", `Goal: ${GOAL_SP} · Quest: ${QUEST_SP} · New week: ${WEEK_HELLO_SP}`));
    body.appendChild(tbl);
    if (world === "city") body.appendChild(el("p", "sr-small", "Stealing and fighting give 0 points."));
  }
  function renderTop(body) {
    if (!boardOn()) {
      const t = totals();
      body.appendChild(el("h3", "", "🏆 Your best"));
      body.appendChild(el("p", "", `This week: ${t.week} points · Best week: ${t.best} · Level ${levelInfo(t.total).level}`));
      body.appendChild(el("p", "sr-small", "The Top 20 is off. Try to beat your own best! A grown-up can turn it on."));
      const b = el("button", "sr-btn", "Show the Top 20");
      b.addEventListener("click", () => { st.board = true; store(); writeBoard(); render(); refreshChip(); });
      body.appendChild(b);
      return;
    }
    const tabs = el("div", "sr-subtabs");
    [["week", "This week"], ["all", "All time"]].forEach(([id, label]) => {
      const b = el("button", boardTab === id ? "on" : "", label); b.type = "button";
      b.addEventListener("click", () => { boardTab = id; render(); });
      tabs.appendChild(b);
    });
    body.appendChild(tabs);
    body.appendChild(el("p", "sr-small", `${BAND_LABEL[band]} · players on this phone or computer${boardTab === "week" ? " · starts again every Monday" : ""}`));
    const list = ranked(boardTab), me = nick.toLowerCase();
    const ol = el("ol", "sr-top");
    if (!list.length) body.appendChild(el("p", "sr-note", "No one here yet. Play to be first!"));
    const row = (e, i) => {
      const li = el("li", e.nickname.toLowerCase() === me ? "me" : "");
      li.appendChild(el("span", "sr-place", i < 3 ? ["🥇", "🥈", "🥉"][i] : String(i + 1)));
      li.appendChild(avatar(e.icon, e.bg));
      const n = el("span", "sr-name"); n.appendChild(el("b", "", e.nickname));
      const r = rankFor(e.level || 1); const rt = el("small", "", `${r.title} · Lv ${e.level || 1}`); rt.style.color = r.color; n.appendChild(rt);
      li.appendChild(n);
      li.appendChild(el("span", "sr-sp", `${boardTab === "week" ? e.week : e.total}`));
      return li;
    };
    list.slice(0, 20).forEach((e, i) => ol.appendChild(row(e, i)));
    body.appendChild(ol);
    const mine = list.findIndex(e => e.nickname.toLowerCase() === me);
    if (mine >= 20) {
      const gap = (boardTab === "week" ? list[19].week - list[mine].week : list[19].total - list[mine].total) + 1;
      const pin = el("ol", "sr-top pinned"); pin.start = mine + 1; pin.appendChild(row(list[mine], mine));
      body.appendChild(pin);
      body.appendChild(el("p", "sr-small", `${gap} more points to get into the Top 20!`));
    } else if (mine < 0 && nick && !st.u) body.appendChild(el("p", "sr-small", boardTab === "week" ? "Play this week to get on the board." : "Play to get on the board."));
  }
  function renderMe(body) {
    const info = header(body);
    body.appendChild(el("h3", "", "Profile icon"));
    const grid = el("div", "sr-icons");
    ICONS.forEach(([code, emo], i) => {
      const need = iconLevel(i), locked = info.level < need;
      const b = el("button", (code === st.icon ? "on " : "") + (locked ? "locked" : ""), emo); b.type = "button";
      b.setAttribute("aria-label", locked ? `${code}, unlocks at level ${need}` : code);
      b.title = locked ? `Unlocks at level ${need}` : code;
      if (locked) b.appendChild(el("small", "", `Lv ${need}`));
      b.disabled = locked;
      b.addEventListener("click", () => { st.icon = code; store(); writeBoard(); render(); });
      grid.appendChild(b);
    });
    body.appendChild(grid);
    body.appendChild(el("h3", "", "Background"));
    const bgs = el("div", "sr-bgs");
    BGS.forEach((c, i) => {
      const b = el("button", i === st.bg ? "on" : ""); b.type = "button"; b.style.background = c; b.setAttribute("aria-label", `Colour ${i + 1}`);
      b.addEventListener("click", () => { st.bg = i; store(); writeBoard(); render(); });
      bgs.appendChild(b);
    });
    body.appendChild(bgs);
    body.appendChild(el("h3", "", "Top 20"));
    const lab = el("label", "sr-switch");
    const cb = el("input"); cb.type = "checkbox"; cb.checked = boardOn();
    cb.addEventListener("change", () => { st.board = cb.checked; store(); writeBoard(); refreshChip(); });
    lab.appendChild(cb); lab.appendChild(el("span", "", "Show me on the Top 20"));
    body.appendChild(lab);
    body.appendChild(el("p", "sr-small", "Only your nickname, icon and points are shown. No chat. No real names."));
  }

  function buildPanel() {
    panelEl = el("div", "sr-panel");
    panelEl.hidden = true;
    panelEl.setAttribute("role", "dialog"); panelEl.setAttribute("aria-modal", "true"); panelEl.setAttribute("aria-label", "Sunny Road");
    const box = el("div", "sr-box");
    const top = el("div", "sr-head");
    top.appendChild(el("h2", "", "🛣️ Sunny Road"));
    const x = el("button", "sr-x", "✕"); x.type = "button"; x.setAttribute("aria-label", "Close"); x.addEventListener("click", close);
    top.appendChild(x);
    box.appendChild(top);
    const tabs = el("div", "sr-tabs"); tabs.setAttribute("role", "tablist");
    [["road", "🛣️ Levels"], ["today", "🎯 Goals"], ["top", "🏆 Top 20"], ["me", "🙂 My icon"]].forEach(([id, label]) => {
      const b = el("button", "", label); b.type = "button"; b.dataset.tab = id; b.setAttribute("role", "tab");
      b.addEventListener("click", () => { tab = id; render(); });
      tabs.appendChild(b);
    });
    box.appendChild(tabs);
    box.appendChild(el("div", "sr-body"));
    panelEl.appendChild(box);
    panelEl.addEventListener("click", e => { if (e.target === panelEl) close(); });
    panelEl.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); close(); } });
    // Keys typed in the panel must not move the player.
    ["keydown", "keyup"].forEach(t => panelEl.addEventListener(t, e => { if (e.key !== "Escape") e.stopPropagation(); }));
    document.body.appendChild(panelEl);
    toastEl = el("div", "sr-toasts"); toastEl.setAttribute("role", "status");
    document.body.appendChild(toastEl);
  }

  function init(opts) {
    if (st) return api;
    host = opts || {};
    world = host.world === "city" ? "city" : "town";
    settings = window.BrainSettings ? window.BrainSettings.get() : null;
    band = bandOf(settings);
    nick = (window.BrainNick && window.BrainNick.get()) || "";
    key = `road:${(nick || "guest").toLowerCase()}`;
    load();
    lastLevel = levelInfo(totals().total).level;
    buildPanel();
    if (host.hud) {
      chipEl = el("button", host.chipClass || "sr-chip"); chipEl.type = "button"; chipEl.id = "road-chip";
      chipEl.addEventListener("click", () => open());
      host.hud(chipEl);
    }
    refreshChip(); writeBoard();
    clearInterval(minuteTimer);
    minuteTimer = setInterval(minuteTick, 5000);
    return api;
  }

  const api = {
    init, track, once, quest, open, close,
    get isOpen() { return !!panelEl && !panelEl.hidden; },
    get state() { return st; },
    totals: () => totals(), level: () => levelInfo(totals().total), goals: () => goalsToday(), place: myPlace, board: ranked,
    get band() { return band; },
    // for the tests in tests/
    _test: { everyday: () => dayEveryday(day()), levelStart, levelInfo, setClock: f => { clock = f || (() => new Date()); }, tick: minuteTick, reload: () => { load(); lastLevel = levelInfo(totals().total).level; }, ACTIONS, ICONS, iconLevel, EVERYDAY_CAP },
  };
  window.SunnyRoad = api;
})();
