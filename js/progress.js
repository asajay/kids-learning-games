// Player progress: stars per subject, a daily streak and badges. Saved on this device per nickname.
// Every game page loads this file; it listens for the "game-over" event that games send when a round ends.
(function () {
  "use strict";
  // Every game the progress page knows about. Subjects match the hub's filter chips.
  const GAMES = {
    "maths-sprint": { title: "Maths Sprint", icon: "⚡", subject: "maths" },
    "clock-time": { title: "Clock Time", icon: "🕒", subject: "maths" },
    "money-market": { title: "Money Market", icon: "🪙", subject: "maths" },
    "word-builder": { title: "Word Builder", icon: "🔤", subject: "words" },
    "spelling-bee": { title: "Spelling Bee", icon: "🐝", subject: "words" },
    "logic-grid": { title: "Logic Grid", icon: "🧩", subject: "logic" },
    "robot-coder": { title: "Robot Coder", icon: "🤖", subject: "logic" },
    "science-dash": { title: "Science Quiz Dash", icon: "🔬", subject: "science" },
    "flag-quest": { title: "Flag & Map Quest", icon: "🌍", subject: "world" },
    "road-race": { title: "Road Race", icon: "🏎️", subject: "logic", extra: true },
  };
  const SUBJECTS = {
    maths: { name: "Maths", icon: "🧮" }, words: { name: "Words", icon: "📚" }, logic: { name: "Logic", icon: "🧩" },
    science: { name: "Science", icon: "🔬" }, world: { name: "World", icon: "🌍" },
  };
  const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const nick = () => (read("nickname") || "").trim();
  const key = () => `progress:${(nick() || "guest").toLowerCase()}`;
  const blank = () => ({ games: {}, days: {}, badges: {}, total: 0 });
  function load() {
    try { const p = JSON.parse(read(key()) || "null"); if (p && p.games && p.days) return Object.assign(blank(), p); } catch {}
    return blank();
  }
  function save(p) { try { localStorage.setItem(key(), JSON.stringify(p)); } catch {} }
  // Local calendar day, so a streak follows the player's own midnight.
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const addDays = (k, n) => { const [y, m, d] = k.split("-").map(Number); return dayKey(new Date(y, m - 1, d + n)); };
  // Streak: days in a row with at least one finished round, ending today (or yesterday, if today isn't played yet).
  function streak(p, today = dayKey()) {
    let d = p.days[today] ? today : addDays(today, -1), n = 0;
    while (p.days[d]) { n++; d = addDays(d, -1); }
    return { days: n, playedToday: !!p.days[today] };
  }
  function bestStreak(p) {
    let best = 0;
    for (const d of Object.keys(p.days)) { if (p.days[addDays(d, -1)]) continue; let n = 0, k = d; while (p.days[k]) { n++; k = addDays(k, 1); } best = Math.max(best, n); }
    return best;
  }
  const subjectStars = p => {
    const out = Object.fromEntries(Object.keys(SUBJECTS).map(s => [s, 0]));
    for (const [id, g] of Object.entries(p.games)) { const info = GAMES[id]; if (info && out[info.subject] != null) out[info.subject] += g.stars || 0; }
    return out;
  };
  const rounds = p => Object.values(p.games).reduce((a, g) => a + (g.plays || 0), 0);
  const starsTotal = p => Object.values(p.games).reduce((a, g) => a + (g.stars || 0), 0);
  const townStars = () => Number(read("best:sunny-town") || 0);

  const BADGES = [
    { id: "first", icon: "🎉", name: "First round", desc: "Finish any game round.", test: p => rounds(p) >= 1 },
    { id: "ten", icon: "🔟", name: "Ten rounds", desc: "Finish 10 rounds.", test: p => rounds(p) >= 10 },
    { id: "fifty", icon: "🏅", name: "Fifty rounds", desc: "Finish 50 rounds.", test: p => rounds(p) >= 50 },
    { id: "superstar", icon: "🌟", name: "Superstar", desc: "Get 3 stars in a round.", test: p => Object.values(p.games).some(g => g.top >= 3) },
    { id: "stars25", icon: "⭐", name: "Star collector", desc: "Earn 25 stars.", test: p => starsTotal(p) >= 25 },
    { id: "stars100", icon: "💫", name: "Star hoarder", desc: "Earn 100 stars.", test: p => starsTotal(p) >= 100 },
    { id: "streak3", icon: "🔥", name: "On fire", desc: "Play 3 days in a row.", test: p => bestStreak(p) >= 3 },
    { id: "streak7", icon: "🚀", name: "Week of learning", desc: "Play 7 days in a row.", test: p => bestStreak(p) >= 7 },
    { id: "explorer", icon: "🧭", name: "Explorer", desc: "Play a game in all 5 subjects.", test: p => Object.values(subjectStars(p)).length === 5 && Object.keys(SUBJECTS).every(s => Object.entries(p.games).some(([id, g]) => GAMES[id] && GAMES[id].subject === s && g.plays)) },
    { id: "allgames", icon: "🎮", name: "Game master", desc: "Play every learning game.", test: p => Object.entries(GAMES).filter(([, g]) => !g.extra).every(([id]) => p.games[id] && p.games[id].plays) },
    { id: "maths", icon: "🧮", name: "Maths whiz", desc: "Earn 20 maths stars.", test: p => subjectStars(p).maths >= 20 },
    { id: "words", icon: "📚", name: "Word wizard", desc: "Earn 20 words stars.", test: p => subjectStars(p).words >= 20 },
    { id: "logic", icon: "🧠", name: "Logic legend", desc: "Earn 20 logic stars.", test: p => subjectStars(p).logic >= 20 },
    { id: "science", icon: "🔬", name: "Science star", desc: "Earn 20 science stars.", test: p => subjectStars(p).science >= 20 },
    { id: "world", icon: "🌍", name: "World traveller", desc: "Earn 20 world stars.", test: p => subjectStars(p).world >= 20 },
    { id: "coder", icon: "🤖", name: "Little coder", desc: "Get 3 stars in Robot Coder.", test: p => (p.games["robot-coder"] || {}).top >= 3 },
    { id: "bee", icon: "🐝", name: "Spelling champ", desc: "Get 3 stars in Spelling Bee.", test: p => (p.games["spelling-bee"] || {}).top >= 3 },
    { id: "town", icon: "🏘️", name: "Town helper", desc: "Collect 10 Town Stars in Sunny Town.", test: () => townStars() >= 10 },
  ];

  // Stars for a round: the game says how many, or they come from how many answers were right.
  function starsOf(d) {
    if (Number.isFinite(d.stars)) return Math.max(0, Math.min(3, d.stars | 0));
    if (Number.isFinite(d.correct) && d.total > 0) { const a = d.correct / d.total; return a >= 0.9 ? 3 : a >= 0.7 ? 2 : a >= 0.4 ? 1 : 0; }
    return d.score > 0 ? 1 : 0;
  }
  function record(d, when = new Date()) {
    if (!d || !GAMES[d.game]) return null;
    const p = load(), g = p.games[d.game] || (p.games[d.game] = { plays: 0, best: 0, stars: 0, top: 0 });
    const st = starsOf(d);
    g.plays++; g.best = Math.max(g.best, d.score || 0); g.stars += st; g.top = Math.max(g.top, st); g.last = dayKey(when);
    const day = dayKey(when); p.days[day] = (p.days[day] || 0) + 1; p.total = (p.total || 0) + 1;
    const fresh = [];
    for (const b of BADGES) if (!p.badges[b.id] && b.test(p)) { p.badges[b.id] = day; fresh.push(b); }
    save(p);
    return { stars: st, streak: streak(p, day).days, fresh, p };
  }
  // A short note on the game's end screen: stars, streak and any new badge.
  function note(res) {
    const end = document.getElementById("end");
    if (!end || !res) return;
    end.querySelector(".bp-note")?.remove();
    const box = document.createElement("div");
    box.className = "bp-note";
    const s = res.streak;
    box.innerHTML = `<p>🔥 ${s}-day streak${s > 1 ? "! Come back tomorrow to keep it going." : ". Play again tomorrow to start a streak!"}</p>` +
      res.fresh.map(b => `<p class="bp-badge">🏅 New badge: ${b.icon} <b>${b.name}</b></p>`).join("") +
      `<p><a href="${end.dataset.progress || "../../progress.html"}">📈 See my progress</a></p>`;
    const row = end.querySelector(".row");
    if (row) row.before(box); else end.appendChild(box);
    if (res.fresh.length && window.BrainSound) setTimeout(() => window.BrainSound.play("levelup"), 900);
  }
  addEventListener("game-over", e => note(record(e.detail)));

  window.BrainProgress = { GAMES, SUBJECTS, BADGES, load, save, record, streak, bestStreak, subjectStars, rounds, starsTotal, dayKey, addDays, key, townStars };
})();
