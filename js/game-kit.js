// Shared engine for the quiz-style learning games (Clock Time, Money Market, Flag & Map Quest, Spelling Bee, Robot Coder).
// A game calls GameKit.run({ id, title, icon, subject, how, rounds, make }) and the kit draws the start, play and end screens,
// keeps score, plays sounds, reads questions aloud, saves the best score and tells the leaderboard and progress page.
//
// make(skill, i) returns a question:
//   { prompt, say?, visual?: Node | html string, choices?: [{ label, html?, ok }], answerText, explain? }
// or a hands-on one:
//   { prompt, say?, visual?, render(area, done) }   where done(ok, explainText, bonus) ends the question.
(function () {
  "use strict";
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  };
  const starsFor = (correct, total) => { const a = total ? correct / total : 0; return a >= 0.9 ? 3 : a >= 0.7 ? 2 : a >= 0.4 ? 1 : 0; };
  const sound = n => window.BrainSound && window.BrainSound.play(n);
  const speak = t => window.BrainSpeak && window.BrainSpeak.say(t);

  function run(cfg) {
    const settings = window.BrainSettings.get();
    const skill = settings.skill;
    const ROUNDS = typeof cfg.rounds === "function" ? cfg.rounds(settings) : (cfg.rounds || 10);
    const root = document.getElementById("app");
    root.className = `gk gk-${cfg.subject}`;
    root.style.setProperty("--gk", `var(--${cfg.subject})`);

    // ---------- Screens ----------
    const top = el("div", "gk-top");
    const back = el("a", "gk-back", "← All games"); back.href = "../../index.html";
    const voice = el("span"), who = el("span", "gk-who");
    const nick = store.get("nickname"); if (nick) who.textContent = `👤 ${nick}`;
    top.append(back, voice, who);
    const h1 = el("h1", "", `${cfg.icon} ${cfg.title}`);

    const start = el("div", "gk-panel");
    const how = el("div", "gk-how");
    how.innerHTML = `<b>How to play</b><ul>${cfg.how.map(l => `<li>${l}</li>`).join("")}</ul>`;
    const age = el("p", "gk-age"); window.BrainSettings.badge(age);
    const bestStart = el("p", "gk-best");
    const go = el("button", "gk-btn gk-go", "▶ Start"); go.type = "button";
    start.append(how, age, bestStart, go);

    const game = el("div", "gk-panel hidden");
    const stats = el("div", "gk-stats");
    stats.innerHTML = `<div><b id="gk-q">1/${ROUNDS}</b><span>question</span></div><div><b id="gk-score">0</b><span>score</span></div><div><b id="gk-streak">0</b><span>streak</span></div>`;
    const dots = el("div", "gk-dots");
    for (let i = 0; i < ROUNDS; i++) dots.appendChild(el("i"));
    const again = el("div", "gk-again");
    const prompt = el("p", "gk-prompt");
    const visual = el("div", "gk-visual");
    const area = el("div", "gk-area");
    const fb = el("p", "gk-fb"); fb.setAttribute("role", "status");
    const next = el("button", "gk-btn gk-next hidden", "Next ▶"); next.type = "button";
    game.append(stats, dots, again, prompt, visual, area, fb, next);

    const end = el("div", "gk-panel hidden"); end.id = "end";
    const endTitle = el("p", "gk-end-title", "Round complete!");
    const starsEl = el("div", "gk-stars");
    const final = el("div", "gk-final");
    const summary = el("p", "gk-summary");
    const bestEnd = el("p", "gk-best");
    const review = el("ul", "gk-review");
    const row = el("div", "row gk-row");
    const playAgain = el("button", "gk-btn", "Play again"); playAgain.type = "button";
    const prog = el("a", "gk-btn alt", "📈 My progress"); prog.href = "../../progress.html";
    const home = el("a", "gk-btn alt", "All games"); home.href = "../../index.html";
    row.append(playAgain, prog, home);
    end.append(endTitle, starsEl, final, summary, bestEnd, review, row);
    root.append(top, h1, start, game, end);

    if (window.BrainSpeak) window.BrainSpeak.mount(voice, again);
    if (window.BrainPanel) window.BrainPanel.mount(voice);
    const bestKey = `best:${cfg.id}`;
    const showBest = () => { const b = store.get(bestKey); bestStart.textContent = b ? `🏆 Your best: ${b}` : ""; };
    showBest();

    // ---------- Play ----------
    const S = { i: 0, score: 0, streak: 0, correct: 0, missed: [], q: null, answered: false, timer: null };
    api.state = S;
    function begin() {
      Object.assign(S, { i: 0, score: 0, streak: 0, correct: 0, missed: [], q: null });
      start.classList.add("hidden"); end.classList.add("hidden"); game.classList.remove("hidden");
      dots.querySelectorAll("i").forEach(d => { d.className = ""; });
      if (cfg.start) cfg.start(settings);
      window.BrainSound && window.BrainSound.begin();
      ask();
    }
    function ask() {
      clearTimeout(S.timer);
      if (S.i >= ROUNDS) return finish();
      const q = S.q = cfg.make(skill, S.i, settings);
      S.answered = false;
      document.getElementById("gk-q").textContent = `${S.i + 1}/${ROUNDS}`;
      dots.children[S.i].className = "now";
      prompt.textContent = q.prompt;
      visual.innerHTML = "";
      if (q.visual instanceof Node) visual.appendChild(q.visual); else if (q.visual) visual.innerHTML = q.visual;
      visual.classList.toggle("hidden", !q.visual);
      area.innerHTML = ""; fb.textContent = ""; fb.className = "gk-fb"; next.classList.add("hidden");
      if (q.render) {
        q.render(area, grade);
      } else {
        const grid = el("div", "gk-choices" + (q.choices.some(c => c.html) ? " pics" : "") + (q.choices.length === 4 ? " four" : ""));
        q.choices.forEach((c, k) => {
          const b = el("button", "gk-choice"); b.type = "button";
          if (c.html) b.innerHTML = c.html; else b.textContent = c.label;
          if (c.html) b.setAttribute("aria-label", c.label);
          b.dataset.k = k + 1;
          b.addEventListener("click", () => {
            if (S.answered) return;
            grid.querySelectorAll("button").forEach((x, j) => { x.disabled = true; if (q.choices[j].ok) x.classList.add("right"); });
            if (!c.ok) b.classList.add("wrong");
            grade(c.ok);
          });
          grid.appendChild(b);
        });
        area.appendChild(grid);
      }
      const readChoices = !q.render && settings.age === "3-5" && window.BrainSpeak ? " " + window.BrainSpeak.choices(q.choices.map(c => c.label)) : "";
      speak((q.say || q.prompt) + readChoices);
      const first = area.querySelector("button:not([disabled]), input");
      if (first && matchMedia("(hover: hover)").matches) first.focus();
    }
    function grade(ok, explain, bonus = 0) {
      if (S.answered) return;
      S.answered = true;
      const q = S.q;
      dots.children[S.i].className = ok ? "ok" : "bad";
      if (ok) {
        S.correct++; S.streak++;
        const add = 10 + Math.min(S.streak - 1, 5) * 2 + bonus;
        S.score += add;
        fb.className = "gk-fb good";
        fb.textContent = (explain || ["Correct!", "Brilliant!", "Great job!", "You got it!"][S.i % 4]) + ` +${add}`;
        sound(S.streak % 5 === 0 ? "levelup" : "correct");
      } else {
        S.streak = 0;
        fb.className = "gk-fb bad";
        fb.textContent = explain || q.explain || `The answer is ${q.answerText}.`;
        S.missed.push([q.prompt, q.answerText || "", q.explain || explain || ""]);
        sound("wrong");
      }
      document.getElementById("gk-score").textContent = S.score;
      document.getElementById("gk-streak").textContent = S.streak;
      speak(fb.textContent.replace(/\s\+\d+$/, ""));
      S.i++;
      // Right answers move on by themselves; after a wrong one, take your time and press Next.
      if (ok) S.timer = setTimeout(ask, 1100);
      else { next.classList.remove("hidden"); next.focus(); }
    }
    function finish() {
      game.classList.add("hidden"); end.classList.remove("hidden");
      const stars = starsFor(S.correct, ROUNDS);
      starsEl.textContent = "⭐".repeat(stars) + "☆".repeat(3 - stars);
      starsEl.setAttribute("aria-label", `${stars} stars out of 3`);
      final.textContent = S.score;
      summary.textContent = `${S.correct} out of ${ROUNDS} right`;
      const best = Number(store.get(bestKey) || 0), newBest = S.score > best;
      if (newBest) { store.set(bestKey, S.score); bestEnd.innerHTML = '<span class="gk-new">🏆 New personal best!</span>'; }
      else bestEnd.textContent = `Your best: ${best}`;
      window.BrainSound && window.BrainSound.end(newBest);
      review.innerHTML = "";
      if (S.missed.length) {
        review.appendChild(Object.assign(el("li"), { innerHTML: "<b>Learn from these:</b>" }));
        S.missed.forEach(([p, a, ex]) => review.appendChild(el("li", "", ex && ex !== `The answer is ${a}.` ? `${p} → ${a}. ${ex}` : `${p} → ${a}`)));
      }
      speak(`Round complete! You got ${S.correct} out of ${ROUNDS} and scored ${S.score} points.`);
      showBest();
      window.dispatchEvent(new CustomEvent("game-over", { detail: { game: cfg.id, score: S.score, correct: S.correct, total: ROUNDS, stars } }));
    }
    next.addEventListener("click", ask);
    go.addEventListener("click", begin);
    playAgain.addEventListener("click", begin);
    // Number keys 1 to 4 pick an answer on a laptop.
    addEventListener("keydown", e => {
      if (game.classList.contains("hidden") || e.target.tagName === "INPUT") return;
      const b = area.querySelector(`.gk-choice[data-k="${e.key}"]`);
      if (b && !b.disabled) b.click();
      else if (e.key === "Enter" && !next.classList.contains("hidden")) { e.preventDefault(); next.click(); }
    });
    api.begin = begin; api.grade = grade; api.rounds = ROUNDS;
  }

  // Small helpers the games share.
  const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // A choice question with one right answer and up to n - 1 wrong ones (duplicates dropped).
  function choose(prompt, right, wrongs, extra = {}, n = 3) {
    const seen = new Set([right.label ?? right]), ws = [];
    for (const w of shuffle(wrongs.slice())) { const l = w.label ?? w; if (!seen.has(l) && ws.length < n - 1) { seen.add(l); ws.push(w); } }
    const wrap = (c, ok) => typeof c === "string" || typeof c === "number" ? { label: String(c), ok } : { ...c, ok };
    const r = wrap(right, true);
    return { prompt, answerText: r.label, choices: shuffle([r, ...ws.map(w => wrap(w, false))]), ...extra };
  }
  const api = { run, ri, pick, shuffle, choose, starsFor, el, state: null };
  window.GameKit = api;
})();
