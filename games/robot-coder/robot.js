// Robot Coder: build a little program of arrow blocks to move the robot to the star, then press Run.
// Younger players use map arrows (up/down/left/right). Older players use Forward / Turn left / Turn right,
// and the oldest use 🔁 repeat blocks with a block limit. Every puzzle is checked solvable with a path search.
(function () {
  "use strict";
  const { ri, el } = window.GameKit;
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0]; // facing 0 = up (north), 1 = right, 2 = down, 3 = left
  const FACE = ["▲", "▶", "▼", "◀"];
  const ABS = { U: ["⬆️", "Up", 0], R: ["➡️", "Right", 1], D: ["⬇️", "Down", 2], L: ["⬅️", "Left", 3] };
  const REL = { F: ["⬆️", "Forward"], TL: ["↰", "Turn left"], TR: ["↱", "Turn right"] };
  const ROCKS = ["🪨", "🌵", "🧱", "🌲"];

  function level(s) {
    if (s < 3) return { n: 4, rel: false, rep: false, min: 2, max: 3, walls: 0.12, limit: 0 };
    if (s < 6) return { n: 5, rel: false, rep: false, min: 3, max: 6, walls: 0.2, limit: 0 };
    if (s < 9) return { n: 5, rel: true, rep: false, min: 4, max: 8, walls: 0.2, limit: 0 };
    if (s < 12) return { n: 6, rel: true, rep: true, min: 6, max: 11, walls: 0.22, limit: 0 };
    return { n: 7, rel: true, rep: true, min: 8, max: 15, walls: 0.25, limit: 1 };
  }

  // Shortest program by breadth-first search. Absolute: states are cells. Relative: cell + facing.
  function solve(p) {
    const { n, rel, walls, start, goal } = p, key = (x, y, f) => (y * n + x) * 4 + f;
    const free = (x, y) => x >= 0 && y >= 0 && x < n && y < n && !walls[y * n + x];
    const s0 = { x: start.x, y: start.y, f: rel ? start.f : 0, cmds: [] }, seen = new Set([key(s0.x, s0.y, s0.f)]), queue = [s0];
    while (queue.length) {
      const c = queue.shift();
      if (c.x === goal.x && c.y === goal.y) return c.cmds;
      const moves = rel ? [["F", c.x + DX[c.f], c.y + DY[c.f], c.f], ["TL", c.x, c.y, (c.f + 3) % 4], ["TR", c.x, c.y, (c.f + 1) % 4]]
        : Object.entries(ABS).map(([k, v]) => [k, c.x + DX[v[2]], c.y + DY[v[2]], 0]);
      for (const [cmd, x, y, f] of moves) {
        if (!free(x, y) || seen.has(key(x, y, f))) continue;
        seen.add(key(x, y, f)); queue.push({ x, y, f, cmds: c.cmds.concat(cmd) });
      }
    }
    return null;
  }
  // Squash runs of the same command into repeat blocks: F F F -> F×3.
  function compress(cmds) {
    const out = [];
    cmds.forEach(c => { const last = out[out.length - 1]; if (last && last.c === c && last.n < 9) last.n++; else out.push({ c, n: 1 }); });
    return out;
  }
  const expand = blocks => blocks.flatMap(b => Array(b.n).fill(b.c));

  function makePuzzle(s) {
    const L = level(s), n = L.n;
    for (let tries = 0; tries < 400; tries++) {
      const walls = Array.from({ length: n * n }, () => Math.random() < L.walls);
      const start = { x: ri(0, n - 1), y: ri(0, n - 1), f: ri(0, 3) }, goal = { x: ri(0, n - 1), y: ri(0, n - 1) };
      if (start.x === goal.x && start.y === goal.y) continue;
      walls[start.y * n + start.x] = walls[goal.y * n + goal.x] = false;
      const p = { n, rel: L.rel, rep: L.rep, walls, start, goal };
      const sol = solve(p);
      if (!sol) continue;
      const len = sol.length;
      if (len < L.min || len > L.max) continue;
      p.solution = sol; p.blocks = L.rep ? compress(sol) : sol.map(c => ({ c, n: 1 }));
      p.limit = L.limit ? p.blocks.length + 1 : 0;
      p.rocks = walls.map(() => ROCKS[ri(0, ROCKS.length - 1)]);
      return p;
    }
    // Fallback (never seen in practice): an open board, straight line.
    const p = { n, rel: L.rel, rep: L.rep, walls: Array(n * n).fill(false), start: { x: 0, y: n - 1, f: 1 }, goal: { x: n - 1, y: n - 1 }, rocks: [] };
    p.solution = solve(p); p.blocks = L.rep ? compress(p.solution) : p.solution.map(c => ({ c, n: 1 })); p.limit = 0;
    return p;
  }

  // Run a program on a puzzle: returns the path of states and how it ended (goal / bump / short).
  function simulate(p, cmds) {
    let x = p.start.x, y = p.start.y, f = p.rel ? p.start.f : 0;
    const path = [{ x, y, f }];
    for (const c of cmds) {
      let nx = x, ny = y;
      if (p.rel) { if (c === "TL") f = (f + 3) % 4; else if (c === "TR") f = (f + 1) % 4; else { nx += DX[f]; ny += DY[f]; } }
      else { const d = ABS[c][2]; f = d; nx += DX[d]; ny += DY[d]; }
      if (nx < 0 || ny < 0 || nx >= p.n || ny >= p.n) { path.push({ x, y, f, bump: "edge" }); return { path, end: "edge" }; }
      if (p.walls[ny * p.n + nx]) { path.push({ x, y, f, bump: "rock" }); return { path, end: "rock" }; }
      x = nx; y = ny; path.push({ x, y, f });
      if (x === p.goal.x && y === p.goal.y) return { path, end: "goal" };
    }
    return { path, end: "short" };
  }

  const label = (p, b) => (p.rel ? REL[b.c][0] : ABS[b.c][0]) + (b.n > 1 ? `×${b.n}` : "");
  const name = (p, b) => (p.rel ? REL[b.c][1] : ABS[b.c][1]) + (b.n > 1 ? ` ${b.n} times` : "");

  function robotQuestion(s) {
    const p = makePuzzle(s), MAX_TRIES = 3, MAX_BLOCKS = 24;
    const prompt = p.rel ? "Program the robot to reach the star! The robot moves the way it's facing." : "Program the robot to reach the star!";
    return {
      prompt, say: p.rel ? "Help the robot reach the star. Forward moves the way it is facing. Turns spin it round." : "Help the robot reach the star using the arrows.",
      answerText: p.blocks.map(b => label(p, b)).join(" "), puzzle: p,
      explain: `One way: ${p.blocks.map(b => name(p, b)).join(", ")}.`,
      render(area, done) {
        let prog = [], tries = 0, running = false, finished = false;
        const board = el("div", "rc-board"); board.style.gridTemplateColumns = `repeat(${p.n}, 1fr)`;
        const cells = [];
        for (let i = 0; i < p.n * p.n; i++) { const c = el("span", "rc-cell" + (p.walls[i] ? " rock" : ""), p.walls[i] ? p.rocks[i] : ""); cells.push(c); board.appendChild(c); }
        cells[p.goal.y * p.n + p.goal.x].classList.add("goal");
        const bot = el("span", "rc-bot"); bot.innerHTML = '🤖<i class="rc-face"></i>';
        const info = el("p", "rc-info");
        const progEl = el("div", "rc-prog"); progEl.setAttribute("aria-label", "Your program");
        const pad = el("div", "rc-pad"), tools = el("div", "rc-tools");
        const runB = el("button", "gk-btn rc-run", "▶ Run"), clearB = el("button", "gk-btn alt rc-clear", "🗑 Clear");
        runB.type = clearB.type = "button";
        const place = st => {
          const cell = cells[st.y * p.n + st.x]; cell.appendChild(bot);
          bot.querySelector(".rc-face").textContent = p.rel ? FACE[st.f] : "";
          bot.classList.toggle("bump", !!st.bump);
        };
        const count = () => prog.length;
        const drawProg = () => {
          progEl.innerHTML = "";
          if (!prog.length) progEl.appendChild(el("small", "", "Tap the blocks below to build your program"));
          prog.forEach((b, k) => {
            const x = el("button", "rc-block", label(p, b)); x.type = "button"; x.setAttribute("aria-label", `${name(p, b)} (tap to remove)`);
            x.addEventListener("click", () => { if (running || finished) return; prog.splice(k, 1); drawProg(); });
            progEl.appendChild(x);
          });
          const lim = p.limit ? ` · use at most ${p.limit} blocks` : "";
          info.textContent = `Tries left: ${MAX_TRIES - tries}${lim}`;
          runB.disabled = running || finished || !prog.length || (p.limit && count() > p.limit);
          if (p.limit && count() > p.limit) info.textContent += " · too many blocks! Use 🔁 repeat";
        };
        const add = c => { if (running || finished || prog.length >= MAX_BLOCKS) return; prog.push({ c, n: 1 }); drawProg(); window.BrainSound && window.BrainSound.play("tap"); };
        const rep = () => { const last = prog[prog.length - 1]; if (running || finished || !last || last.n >= 9) return; last.n++; drawProg(); window.BrainSound && window.BrainSound.play("tap"); };
        const keys = p.rel ? Object.keys(REL) : ["U", "L", "R", "D"];
        keys.forEach(k => { const d = p.rel ? REL[k] : ABS[k]; const b = el("button", "rc-key", d[0]); b.type = "button"; b.dataset.cmd = k; b.setAttribute("aria-label", d[1]); b.title = d[1]; b.addEventListener("click", () => add(k)); pad.appendChild(b); });
        if (p.rep) { const b = el("button", "rc-key rep", "🔁+1"); b.type = "button"; b.dataset.cmd = "rep"; b.title = "Repeat the last block one more time"; b.setAttribute("aria-label", "Repeat last block"); b.addEventListener("click", rep); pad.appendChild(b); }
        if (!p.rel) pad.classList.add("abs");
        clearB.addEventListener("click", () => { if (running || finished) return; prog = []; drawProg(); });
        const showSolution = () => {
          let x = p.start.x, y = p.start.y, f = p.start.f;
          p.solution.forEach(c => {
            if (p.rel) { if (c === "TL") f = (f + 3) % 4; else if (c === "TR") f = (f + 1) % 4; else { x += DX[f]; y += DY[f]; } }
            else { x += DX[ABS[c][2]]; y += DY[ABS[c][2]]; }
            cells[y * p.n + x].classList.add("trail");
          });
        };
        runB.addEventListener("click", () => {
          if (running || finished || !prog.length) return;
          running = true; tries++; drawProg();
          const res = simulate(p, expand(prog)), steps = res.path;
          cells.forEach(c => c.classList.remove("trail", "walked"));
          let k = 0;
          const tick = () => {
            const st = steps[k]; place(st); if (k) cells[st.y * p.n + st.x].classList.add("walked");
            if (k > 0) window.BrainSound && window.BrainSound.play(st.bump ? "wrong" : "tick");
            if (++k < steps.length) { api.timer = setTimeout(tick, api.speed); return; }
            running = false;
            if (res.end === "goal") {
              finished = true; drawProg();
              const used = count(), best = p.rep ? p.blocks.length : p.solution.length;
              const bonus = (tries === 1 ? 3 : 0) + (used <= best ? 2 : 0);
              done(true, `The robot reached the star${tries === 1 ? " first try" : ""}!${used <= best ? " Shortest program, too!" : ""}`, bonus);
              return;
            }
            const why = res.end === "rock" ? "Bump! The robot hit a rock." : res.end === "edge" ? "Bump! The robot hit the edge." : "The program ended before the star.";
            if (tries >= MAX_TRIES) {
              finished = true; drawProg(); showSolution();
              done(false, `${why} One way: ${p.blocks.map(b => label(p, b)).join(" ")} (shown on the board).`);
              return;
            }
            info.textContent = `${why} Fix your program and try again. Tries left: ${MAX_TRIES - tries}`;
            api.timer = setTimeout(() => { if (!finished) place(steps[0]); drawProg(); info.textContent = `${why} Fix your program and try again. Tries left: ${MAX_TRIES - tries}`; }, 700);
          };
          tick();
        });
        // Arrow keys on a laptop: map arrows, or Forward / turns. Space runs.
        const onKey = e => {
          if (!area.isConnected) { removeEventListener("keydown", onKey); return; }
          const m = p.rel ? { ArrowUp: "F", ArrowLeft: "TL", ArrowRight: "TR" } : { ArrowUp: "U", ArrowDown: "D", ArrowLeft: "L", ArrowRight: "R" };
          if (m[e.key]) { e.preventDefault(); add(m[e.key]); }
          else if (e.key === "Backspace" && prog.length && !running && !finished) { e.preventDefault(); prog.pop(); drawProg(); }
          else if (e.key === " " && !finished) { e.preventDefault(); runB.click(); }
        };
        addEventListener("keydown", onKey);
        tools.append(runB, clearB);
        area.append(board, info, progEl, pad, tools);
        place({ ...p.start, f: p.rel ? p.start.f : 0 });
        drawProg();
      },
    };
  }

  const api = { level, solve, compress, expand, simulate, makePuzzle, make: s => robotQuestion(s), speed: 320, timer: null };
  window.RobotCoder = api;

  window.GameKit.run({
    id: "robot-coder", title: "Robot Coder", icon: "🤖", subject: "logic", rounds: 6, make: s => robotQuestion(s),
    how: ["Build a program from arrow blocks to get the 🤖 robot to the ⭐ star, then press ▶ Run.", "Rocks and the edge of the board block the way. Tap a block in your program to remove it.",
      "Younger players use map arrows. Older players use <b>Forward</b>, <b>Turn left ↰</b> and <b>Turn right ↱</b>, so watch which way the robot faces (the little arrow).",
      "<b>🔁+1</b> repeats your last block one more time. The oldest players have a block limit, so repeats are a must!",
      "3 tries per puzzle. First-try and shortest programs score bonus points. On a laptop: arrow keys add blocks, Backspace removes, Space runs."],
  });
})();
