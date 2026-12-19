// The My progress page: streak, a 7-day strip, stars per subject, every game and the badge wall.
(function () {
  "use strict";
  const BP = window.BrainProgress, $ = id => document.getElementById(id);
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const p = BP.load(), today = BP.dayKey(), st = BP.streak(p, today);
  let nick = ""; try { nick = (localStorage.getItem("nickname") || "").trim(); } catch {}

  $("pg-who").textContent = nick ? `Playing as ${nick}` : "Playing as a guest. Save a nickname on the home page to keep your own progress.";
  $("pg-days").textContent = st.days;
  $("pg-fire").classList.toggle("off", !st.days);
  $("pg-streak-msg").textContent = !st.days ? "Finish a game round today to start a streak!"
    : st.playedToday ? "You played today. Come back tomorrow to keep it going!" : "Play a round today to keep your streak alive!";

  // Last 7 days, oldest first, today last.
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  for (let i = 6; i >= 0; i--) {
    const k = BP.addDays(today, -i), [y, m, d] = k.split("-").map(Number), n = p.days[k] || 0;
    const cell = mk("div", "pg-day" + (n ? " on" : "") + (i === 0 ? " today" : ""));
    cell.append(mk("span", "pg-dot", n ? "✓" : ""), mk("small", "", i === 0 ? "Today" : DAYS[new Date(y, m - 1, d).getDay()]));
    cell.title = n ? `${n} round${n > 1 ? "s" : ""}` : "No rounds";
    $("pg-week").appendChild(cell);
  }
  $("pg-rounds").textContent = BP.rounds(p);
  $("pg-stars").textContent = BP.starsTotal(p);
  $("pg-badges").textContent = `${Object.keys(p.badges).length}/${BP.BADGES.length}`;
  $("pg-best").textContent = BP.bestStreak(p);

  // Subjects: stars, with a bar to the next badge goal (20 stars).
  const ss = BP.subjectStars(p);
  for (const [id, s] of Object.entries(BP.SUBJECTS)) {
    const box = mk("div", `pg-subject ${id}`), n = ss[id], goal = Math.max(20, Math.ceil((n + 1) / 20) * 20);
    box.append(mk("div", "pg-sicon", s.icon), mk("b", "", s.name), mk("p", "pg-snum", `⭐ ${n}`));
    const bar = mk("div", "pg-bar"), fill = mk("i"); fill.style.width = `${Math.min(100, n / goal * 100)}%`; bar.appendChild(fill);
    box.append(bar, mk("small", "", `${goal - n} more for ${goal} ⭐`));
    $("pg-subjects").appendChild(box);
  }

  // Games, played ones first.
  const ids = Object.keys(BP.GAMES).sort((a, b) => ((p.games[b] || {}).plays || 0) - ((p.games[a] || {}).plays || 0));
  for (const id of ids) {
    const g = BP.GAMES[id], r = p.games[id];
    const card = mk("a", `pg-game ${g.subject}`); card.href = `games/${id}/index.html`;
    card.append(mk("span", "pg-gicon", g.icon));
    const body = mk("div", "pg-gbody");
    body.append(mk("b", "", g.title));
    body.append(mk("small", "", r ? `${r.plays} round${r.plays > 1 ? "s" : ""} · best ${r.best} · ⭐ ${r.stars}` : "Not played yet. Tap to try it!"));
    const top = mk("span", "pg-top3", r ? "⭐".repeat(r.top) + "☆".repeat(3 - r.top) : "☆☆☆");
    top.setAttribute("aria-label", `Best round: ${r ? r.top : 0} stars`);
    card.append(body, top);
    $("pg-games").appendChild(card);
  }

  // Badge wall.
  for (const b of BP.BADGES) {
    const got = p.badges[b.id] || (b.id === "town" && b.test(p) ? today : null);
    const box = mk("div", "pg-badge" + (got ? " got" : ""));
    box.append(mk("span", "pg-bicon", got ? b.icon : "🔒"), mk("b", "", b.name), mk("small", "", got ? `Earned ${got}` : b.desc));
    $("pg-badge-grid").appendChild(box);
  }
})();
