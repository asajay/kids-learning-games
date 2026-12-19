// The learning games built on js/game-kit.js (Clock Time, Money Market, Flag & Map Quest, Spelling Bee, Robot Coder)
// and the My progress page (js/progress.js): full rounds, question generators, flags, robot puzzles, streaks and badges.
const SITE = "http://site.test/";
const NEW_GAMES = ["clock-time", "money-market", "flag-quest", "spelling-bee", "robot-coder"];
const API = { "clock-time": "ClockTime", "money-market": "MoneyMarket", "flag-quest": "FlagQuest", "spelling-bee": "SpellingBee", "robot-coder": "RobotCoder" };

// The harness writes page.storage on every load, so age is left out of it and set here instead.
async function open(page, id, age = "7-9") {
  await page.goto(`${SITE}games/${id}/index.html`);
  await page.evaluate(a => localStorage.setItem("age", a), age);
  await page.reload();
  if (await page.evaluate(() => window.BrainSettings.get().age) !== age) throw new Error(`could not switch to age ${age}`);
  await page.waitForFunction(() => window.GameKit && window.GameKit.begin && window.BrainProgress, null, { timeout: 15000 });
}

// Answers the question on screen correctly, the way a player would (clicks, typing, coins, clock hands, robot blocks).
async function answerRight(page) {
  const kind = await page.evaluate(() => {
    const q = window.GameKit.state.q;
    if (!q.render) { const k = q.choices.findIndex(c => c.ok); document.querySelectorAll(".gk-area .gk-choice")[k].click(); return "choice"; }
    if (q.puzzle) return "robot";
    if (document.querySelector(".ct-set")) return "clock";
    if (document.querySelector(".till")) return "till";
    if (document.querySelector(".sb-bank")) return "tiles";
    if (document.querySelector(".sb-type")) return "type";
    return "unknown";
  });
  if (kind === "robot") {
    await page.evaluate(() => {
      window.RobotCoder.speed = 0;
      const p = window.GameKit.state.q.puzzle, key = c => document.querySelector(`.rc-key[data-cmd="${c}"]`);
      for (const b of p.blocks) { key(b.c).click(); for (let i = 1; i < b.n; i++) key("rep").click(); }
      document.querySelector(".rc-run").click();
    });
    await page.waitForFunction(() => window.GameKit.state.answered, null, { timeout: 5000 });
  } else if (kind === "clock") {
    await page.evaluate(() => {
      const box = document.querySelector(".ct-set"), [h, m] = box.dataset.want.split(":").map(Number);
      const [, hf, , mf] = box.querySelectorAll(".ct-b"), now = () => box.querySelector("svg").dataset.time.split(":").map(Number);
      // Press ▶ until the short hand is right, then the long hand.
      for (let i = 0; i < 12 && now()[0] !== h; i++) hf.click();
      for (let i = 0; i < 60 && now()[1] !== m; i++) mf.click();
      box.querySelector(".ct-check").click();
    });
  } else if (kind === "till") {
    await page.evaluate(() => {
      const box = document.querySelector(".till"), coins = [...box.querySelectorAll(".till-coins .coin")].sort((x, y) => y.dataset.v - x.dataset.v);
      let left = +box.dataset.change; // biggest coins first, like a cashier
      for (const c of coins) while (left >= +c.dataset.v) { c.click(); left -= +c.dataset.v; }
      box.querySelector(".till-give").click();
    });
  } else if (kind === "tiles") {
    await page.evaluate(() => {
      const word = window.GameKit.state.q.word.toLowerCase();
      for (const l of word) [...document.querySelectorAll(".sb-tile:not([disabled])")].find(t => t.dataset.l === l).click();
      document.querySelector(".sb-check").click();
    });
  } else if (kind === "type") {
    await page.fill(".sb-type input", await page.evaluate(() => window.GameKit.state.q.word));
    await page.press(".sb-type input", "Enter");
  }
  return kind;
}

module.exports = {
  page: { url: "games/clock-time/index.html", storage: { level: "2", nickname: "tester", speech: "off" }, ready: () => window.GameKit && window.GameKit.begin },
  tests: [
    {
      name: "every new game plays a full round with right answers, gives 3 stars, saves the best score and records progress",
      async run(page) {
        const fail = [], seen = {};
        await page.evaluate(() => localStorage.removeItem("progress:tester"));
        const plan = [["clock-time", "5-7"], ["clock-time", "11-14"], ["money-market", "7-9"], ["money-market", "11-14"], ["flag-quest", "3-5"], ["flag-quest", "11-14"],
          ["spelling-bee", "3-5"], ["spelling-bee", "9-11"], ["robot-coder", "5-7"], ["robot-coder", "11-14"]];
        // Hands-on questions are picked at random: replay a game (at most 3 more times) if one kind never came up.
        const WHERE = { clock: ["clock-time", "7-9"], till: ["money-market", "5-7"], tiles: ["spelling-bee", "3-5"], type: ["spelling-bee", "11-14"], robot: ["robot-coder", "9-11"] };
        async function playRound(id, age) {
          await open(page, id, age);
          await page.evaluate(() => window.GameKit.begin());
          const rounds = await page.evaluate(() => window.GameKit.rounds);
          for (let i = 0; i < rounds; i++) {
            const kind = await answerRight(page);
            seen[kind] = (seen[kind] || 0) + 1;
            const ok = await page.evaluate(() => [window.GameKit.state.answered, document.querySelector(".gk-dots").children[window.GameKit.state.i - 1]?.className, document.querySelector(".gk-fb").textContent]);
            if (!ok[0] || ok[1] !== "ok") { fail.push(`${id} (${age}) question ${i + 1} (${kind}) was not marked right: ${ok[2]}`); }
            await page.evaluate(() => { clearTimeout(window.GameKit.state.timer); document.querySelector(".gk-next").click(); });
          }
          const end = await page.evaluate(id => ({
            shown: !document.getElementById("end").classList.contains("hidden"), stars: document.querySelector(".gk-stars").textContent,
            best: localStorage.getItem(`best:${id}`), note: !!document.querySelector("#end .bp-note"), lb: !!document.querySelector("#end .lb"),
          }), id);
          if (!end.shown) fail.push(`${id} (${age}): the end screen did not show`);
          if (end.stars !== "⭐⭐⭐") fail.push(`${id} (${age}): all right but stars were "${end.stars}"`);
          if (!(+end.best > 0)) fail.push(`${id} (${age}): best score not saved (${end.best})`);
          if (!end.note) fail.push(`${id} (${age}): no streak/badge note on the end screen`);
          if (!end.lb) fail.push(`${id} (${age}): no leaderboard save box (add the game to js/leaderboard.js GAMES)`);
        }
        for (const [id, age] of plan) await playRound(id, age);
        for (let extra = 0; extra < 3; extra++) {
          const miss = Object.keys(WHERE).find(x => !seen[x]);
          if (!miss) break;
          plan.push(WHERE[miss]); await playRound(...WHERE[miss]);
        }
        const p = await page.evaluate(() => JSON.parse(localStorage.getItem("progress:tester") || "{}"));
        for (const id of NEW_GAMES) {
          const want = plan.filter(x => x[0] === id).length, g = p.games && p.games[id];
          if (!g || g.plays !== want || g.stars !== want * 3 || g.top !== 3) fail.push(`progress for ${id} is wrong (${want} rounds played): ${JSON.stringify(g)}`);
        }
        for (const k of ["first", "superstar", "coder", "bee"]) if (!p.badges || !p.badges[k]) fail.push(`badge "${k}" was not earned`);
        for (const k of ["choice", "clock", "till", "tiles", "type", "robot"]) if (!seen[k]) fail.push(`no "${k}" question came up, so it was not tested`);
        if (seen.unknown) fail.push(`${seen.unknown} hands-on question(s) the test did not recognise`);
        return { fail, info: JSON.stringify(seen) };
      },
    },
    {
      name: "a wrong answer is marked wrong, shows the right answer and waits for Next",
      async run(page) {
        const fail = [];
        await open(page, "flag-quest", "9-11");
        const r = await page.evaluate(() => {
          window.GameKit.begin();
          const q = window.GameKit.state.q;
          if (q.render) return null;
          const k = q.choices.findIndex(c => !c.ok);
          document.querySelectorAll(".gk-area .gk-choice")[k].click();
          return { dot: document.querySelector(".gk-dots").children[0].className, fb: document.querySelector(".gk-fb").textContent, next: !document.querySelector(".gk-next").classList.contains("hidden"),
            right: !!document.querySelector(".gk-choice.right"), streak: window.GameKit.state.streak };
        });
        if (!r) return { fail: ["first flag question was hands-on"] };
        await page.waitForTimeout(1300);
        const still = await page.evaluate(() => window.GameKit.state.i === 1 && document.getElementById("gk-q").textContent === "1/10");
        if (r.dot !== "bad") fail.push(`dot is "${r.dot}", want "bad"`);
        if (!r.fb) fail.push("no explanation shown");
        if (!r.next) fail.push("Next button not shown after a wrong answer");
        if (!r.right) fail.push("the right answer was not highlighted");
        if (!still) fail.push("the game moved on by itself after a wrong answer");
        return { fail };
      },
    },
    {
      name: "every generated question at every age and level has exactly one right answer and no repeated choices",
      async run(page) {
        const fail = [];
        for (const id of NEW_GAMES) {
          await open(page, id, "7-9");
          const r = await page.evaluate(api => {
            const out = [], A = window[api];
            for (let s = 0; s < 15; s++) for (let i = 0; i < 40; i++) {
              const q = A.make(s, i % 10);
              if (!q || !q.prompt) { out.push(`skill ${s}: question without a prompt`); continue; }
              if (q.render) { if (!q.answerText) out.push(`skill ${s}: hands-on "${q.prompt}" has no answer text`); continue; }
              const right = q.choices.filter(c => c.ok).length, labels = q.choices.map(c => c.label);
              if (right !== 1) out.push(`skill ${s}: "${q.prompt}" has ${right} right answers`);
              if (new Set(labels).size !== labels.length) out.push(`skill ${s}: "${q.prompt}" repeats a choice: ${labels.join(" | ")}`);
              if (q.choices.length < 2) out.push(`skill ${s}: "${q.prompt}" has only ${q.choices.length} choice`);
              if (labels.some(l => /\b(undefined|NaN|null)\b/.test(l)) || /\b(undefined|NaN)\b/.test(q.prompt)) out.push(`skill ${s}: broken text in "${q.prompt}": ${labels.join(" | ")}`);
            }
            return [...new Set(out)];
          }, API[id]);
          fail.push(...r.slice(0, 6).map(m => `${id}: ${m}`));
        }
        return { fail };
      },
    },
    {
      name: "clock: words and digital times are right, and set-the-clock can always be solved",
      async run(page) {
        await open(page, "clock-time", "7-9");
        const fail = await page.evaluate(() => {
          const C = window.ClockTime, out = [];
          const cases = [[3, 0, "3 o'clock", "3:00"], [3, 30, "half past 3", "3:30"], [3, 15, "quarter past 3", "3:15"], [3, 45, "quarter to 4", "3:45"],
            [12, 50, "10 to 1", "12:50"], [11, 45, "quarter to 12", "11:45"], [7, 5, "5 past 7", "7:05"], [12, 35, "25 to 1", "12:35"]];
          for (const [h, m, w, d] of cases) {
            if (C.words(h, m) !== w) out.push(`words(${h}, ${m}) = "${C.words(h, m)}", want "${w}"`);
            if (C.digital(h, m) !== d) out.push(`digital(${h}, ${m}) = "${C.digital(h, m)}", want "${d}"`);
          }
          // The minute hand of a drawn clock points at the minutes (angle check).
          const svg = C.clock(4, 20, 180), hands = [...svg.querySelectorAll("line[data-hand]")];
          const min = hands.find(l => l.dataset.hand === "m");
          if (!min) out.push("clock() has no minute hand marked data-hand=\"m\"");
          else {
            const a = Math.atan2(+min.getAttribute("x2") - 100, 100 - +min.getAttribute("y2")) * 180 / Math.PI;
            if (Math.abs(((a + 360) % 360) - 120) > 1) out.push(`at 4:20 the minute hand points at ${a.toFixed(1)}°, want 120°`);
          }
          return out;
        });
        // Set-the-clock: for every skill, the wanted time can be reached with the buttons.
        for (const age of ["3-5", "7-9", "11-14"]) {
          await open(page, "clock-time", age);
          const r = await page.evaluate(() => {
            const out = [];
            for (let t = 0; t < 30; t++) {
              const area = document.createElement("div"); let got = null;
              const q = window.ClockTime.setClock(window.BrainSettings.get().skill);
              document.body.appendChild(area); q.render(area, ok => { got = ok; });
              const box = area.querySelector(".ct-set"), [h, m] = box.dataset.want.split(":").map(Number), st = +box.dataset.step;
              if (m % st) out.push(`want ${h}:${m} but minutes move in steps of ${st}`);
              const [, hf, , mf] = box.querySelectorAll(".ct-b");
              let n = 0;
              const now = () => box.querySelector("svg").dataset.time.split(":").map(Number);
              while (n < 12 && now()[0] !== h) { hf.click(); n++; }
              while (n < 80 && now()[1] !== m) { mf.click(); n++; }
              box.querySelector(".ct-check").click();
              if (got !== true) out.push(`could not set ${h}:${m} (clock shows ${now().join(":")})`);
              if (n > 26) out.push(`setting ${h}:${m} took ${n} taps (too many for a child)`);
              area.remove();
            }
            return out;
          });
          fail.push(...r.slice(0, 4).map(m => `${age}: ${m}`));
        }
        return { fail };
      },
    },
    {
      name: "every flag draws, and country facts are complete",
      async run(page) {
        await open(page, "flag-quest", "9-11");
        const fail = await page.evaluate(() => {
          const F = window.FlagQuest.FLAGS, out = [], CONTS = ["Europe", "Asia", "Africa", "North America", "South America", "Oceania", null];
          if (F.length < 40) out.push(`only ${F.length} flags`);
          const ids = new Set(), names = new Set(), host = document.createElement("div");
          document.body.appendChild(host);
          for (const f of F) {
            if (ids.has(f.id) || names.has(f.name)) out.push(`duplicate flag ${f.id}/${f.name}`);
            ids.add(f.id); names.add(f.name);
            if (!f.cap) out.push(`${f.name} has no capital`);
            if (!CONTS.includes(f.cont)) out.push(`${f.name} has continent "${f.cont}"`);
            host.innerHTML = window.FlagQuest.flagSVG(f);
            const svg = host.querySelector("svg"), r = svg.getBoundingClientRect();
            if (svg.querySelectorAll("rect, circle, polygon, path, line, polyline").length < 2) out.push(`${f.name} flag has too few shapes`);
            if (r.width < 40 || r.height < 25) out.push(`${f.name} flag is ${r.width}x${r.height}`);
            if (/NaN|undefined/.test(host.innerHTML)) out.push(`${f.name} flag SVG has NaN/undefined`);
          }
          host.remove();
          // Map directions: up the screen is north.
          const d = window.FlagQuest.dirName;
          if (d(0, -1) !== "North" || d(1, 0) !== "East" || d(-1, 1) !== "South-West" || d(2, -1) !== "North-East") out.push(`dirName is wrong: ${d(0, -1)}, ${d(1, 0)}, ${d(-1, 1)}, ${d(2, -1)}`);
          return out;
        });
        return { fail };
      },
    },
    {
      name: "robot puzzles are always solvable, the shown answer reaches the star, and rocks and edges stop the robot",
      async run(page) {
        await open(page, "robot-coder", "9-11");
        const fail = await page.evaluate(() => {
          const R = window.RobotCoder, out = [];
          for (let s = 0; s < 15; s++) for (let t = 0; t < 25; t++) {
            const p = R.makePuzzle(s), L = R.level(s), sol = R.solve(p);
            if (!sol) { out.push(`skill ${s}: puzzle has no solution`); continue; }
            if (p.walls[p.start.y * p.n + p.start.x] || p.walls[p.goal.y * p.n + p.goal.x]) out.push(`skill ${s}: robot or star on a rock`);
            const res = R.simulate(p, R.expand(p.blocks));
            if (res.end !== "goal") out.push(`skill ${s}: the shown answer ends with "${res.end}"`);
            if (sol.length < L.min || sol.length > L.max) out.push(`skill ${s}: shortest path ${sol.length} outside ${L.min}-${L.max}`);
            if (p.limit && p.blocks.length > p.limit) out.push(`skill ${s}: block limit ${p.limit} below the answer's ${p.blocks.length} blocks`);
            if (!L.rep && p.blocks.some(b => b.n > 1)) out.push(`skill ${s}: answer uses repeat blocks but there is no repeat button`);
          }
          // Hand-made board: robot at (0,1) facing right, a rock at (1,1), star at (2,1).
          const p = { n: 3, rel: true, walls: [0, 0, 0, 0, 1, 0, 0, 0, 0].map(Boolean), start: { x: 0, y: 1, f: 1 }, goal: { x: 2, y: 1 } };
          const hit = R.simulate(p, ["F"]);
          if (hit.end !== "rock" || hit.path.at(-1).x !== 0) out.push(`walking into a rock: ${hit.end} at x ${hit.path.at(-1).x}`);
          const edge = R.simulate(p, ["TL", "TL", "F"]);
          if (edge.end !== "edge" || edge.path.at(-1).x !== 0) out.push(`walking off the edge: ${edge.end} at x ${edge.path.at(-1).x}`);
          const round = R.simulate(p, ["TL", "F", "TR", "F", "F", "TR", "F"]);
          if (round.end !== "goal") out.push(`going round the rock ends with "${round.end}"`);
          const best = R.solve(p);
          if (!best || best.length !== 7) out.push(`shortest way round the rock should be 7 blocks, got ${best && best.join(" ")}`);
          const c = R.compress(["F", "F", "F", "TL", "F"]);
          if (JSON.stringify(c) !== JSON.stringify([{ c: "F", n: 3 }, { c: "TL", n: 1 }, { c: "F", n: 1 }])) out.push(`compress gave ${JSON.stringify(c)}`);
          return out;
        });
        // Three wrong runs: the round goes on and the answer is drawn on the board.
        await page.evaluate(() => { window.RobotCoder.speed = 0; window.GameKit.begin(); });
        for (let t = 0; t < 3; t++) {
          await page.evaluate(() => {
            document.querySelector(".rc-clear").click();
            const p = window.GameKit.state.q.puzzle;
            document.querySelector(`.rc-key[data-cmd="${p.rel ? "TL" : (p.solution[0] === "U" ? "D" : "U")}"]`).click();
            document.querySelector(".rc-run").click();
          });
          await page.waitForTimeout(800);
        }
        const r = await page.evaluate(() => ({ answered: window.GameKit.state.answered, correct: window.GameKit.state.correct, trail: document.querySelectorAll(".rc-cell.trail").length, next: !document.querySelector(".gk-next").classList.contains("hidden") }));
        if (!r.answered || r.correct !== 0) fail.push(`after 3 wrong runs: answered ${r.answered}, correct ${r.correct}`);
        if (!r.trail) fail.push("the answer was not drawn on the board after 3 tries");
        if (!r.next) fail.push("no Next button after 3 tries");
        return { fail };
      },
    },
    {
      name: "spelling: misspellings are never the real word, and tiles reject a wrong spelling",
      async run(page) {
        await open(page, "spelling-bee", "5-7");
        const fail = await page.evaluate(() => {
          const B = window.SpellingBee, out = [];
          for (const band of B.WORDS) {
            if (band.length < 15) out.push(`a word list has only ${band.length} words`);
            for (const [w, pic, sentence] of band) {
              if (!pic || !sentence.includes("___")) out.push(`"${w}" is missing a picture or a ___ gap`);
              const bad = B.misspell(w);
              if (bad.length < 3) out.push(`"${w}" has only ${bad.length} misspellings`);
              if (bad.some(b => b.toLowerCase() === w.toLowerCase())) out.push(`"${w}" misspelling equals the word`);
            }
          }
          // Tiles: spell it backwards -> marked wrong.
          let got = null; const area = document.createElement("div"); document.body.appendChild(area);
          const q = B.kinds.tiles(4); q.render(area, ok => { got = ok; });
          const word = q.word.toLowerCase(), wrong = word.split("").reverse().join("") === word ? null : word.split("").reverse().join("");
          if (wrong) {
            for (const l of wrong) [...area.querySelectorAll(".sb-tile:not([disabled])")].find(t => t.dataset.l === l).click();
            area.querySelector(".sb-check").click();
            if (got !== false) out.push(`spelling "${wrong}" for "${word}" was not marked wrong`);
          }
          area.remove();
          return out;
        });
        return { fail };
      },
    },
    {
      name: "progress: streak counts days in a row, survives until the next day, resets after a gap, and badges unlock once",
      async run(page) {
        await open(page, "clock-time", "7-9");
        const fail = await page.evaluate(() => {
          const P = window.BrainProgress, out = [];
          localStorage.removeItem(P.key());
          const day = n => new Date(2026, 0, 10 + n, 15, 0);
          const rec = (n, d = { game: "clock-time", score: 100, correct: 10, total: 10 }) => P.record(d, day(n));
          let r = rec(0);
          if (r.streak !== 1 || r.stars !== 3) out.push(`day 1: streak ${r.streak}, stars ${r.stars}`);
          if (!r.fresh.some(b => b.id === "first") || !r.fresh.some(b => b.id === "superstar")) out.push(`day 1 badges: ${r.fresh.map(b => b.id)}`);
          r = rec(0, { game: "flag-quest", score: 20, correct: 5, total: 10 });
          if (r.streak !== 1 || r.stars !== 1 || r.fresh.some(b => b.id === "first")) out.push(`second round same day: streak ${r.streak}, stars ${r.stars}, fresh ${r.fresh.map(b => b.id)}`);
          rec(1); r = rec(2);
          if (r.streak !== 3 || !r.fresh.some(b => b.id === "streak3")) out.push(`day 3: streak ${r.streak}, fresh ${r.fresh.map(b => b.id)}`);
          const p = P.load();
          if (P.streak(p, P.dayKey(day(3))).days !== 3) out.push("streak should still show 3 the next day before playing");
          if (P.streak(p, P.dayKey(day(4))).days !== 0) out.push("streak should be 0 after a whole missed day");
          r = rec(5);
          if (r.streak !== 1 || r.fresh.some(b => b.id === "streak3")) out.push(`after a gap: streak ${r.streak}, fresh ${r.fresh.map(b => b.id)}`);
          if (P.bestStreak(P.load()) !== 3) out.push(`best streak ${P.bestStreak(P.load())}, want 3`);
          // Month boundary: 31 Jan -> 1 Feb is one day.
          localStorage.removeItem(P.key());
          P.record({ game: "clock-time", score: 1, stars: 1 }, new Date(2026, 0, 31, 9)); r = P.record({ game: "clock-time", score: 1, stars: 1 }, new Date(2026, 1, 1, 9));
          if (r.streak !== 2) out.push(`31 Jan then 1 Feb gives streak ${r.streak}`);
          // Subject stars and an unknown game.
          const ss = P.subjectStars(P.load());
          if (ss.maths !== 2) out.push(`maths stars ${ss.maths}, want 2`);
          if (P.record({ game: "not-a-game", score: 5 }) !== null) out.push("an unknown game was recorded");
          // Stars from the old games' details.
          localStorage.removeItem(P.key());
          r = P.record({ game: "maths-sprint", score: 50, correct: 4, total: 20, stars: 1 });
          if (r.stars !== 1) out.push(`maths sprint stars ${r.stars}, want the game's own 1`);
          r = P.record({ game: "road-race", score: 300, stars: 3 });
          if (r.stars !== 3) out.push(`road race stars ${r.stars}`);
          localStorage.removeItem(P.key());
          return out;
        });
        return { fail };
      },
    },
    {
      name: "hub lists every game with a World filter, and the progress page shows streak, subjects, games and badges",
      async run(page) {
        const fail = [];
        await page.goto(`${SITE}index.html`);
        await page.waitForSelector("#games .card");
        const hub = await page.evaluate(() => {
          const hrefs = [...document.querySelectorAll("#games .card a.play")].map(a => a.getAttribute("href"));
          document.querySelector('.chip[data-filter="world"]')?.click();
          return { hrefs, world: [...document.querySelectorAll("#games .card h2")].map(h => h.textContent), progress: !!document.querySelector('a[href="progress.html"]') };
        });
        for (const id of NEW_GAMES.concat(["maths-sprint", "word-builder", "logic-grid", "science-dash"])) if (!hub.hrefs.includes(`games/${id}/index.html`)) fail.push(`hub has no card for ${id}`);
        if (hub.world.join() !== "Flag & Map Quest") fail.push(`World filter shows: ${hub.world.join(", ")}`);
        if (!hub.progress) fail.push("hub has no My progress link");
        await page.evaluate(() => {
          const d = new Date(), k = n => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
          localStorage.setItem("progress:tester", JSON.stringify({ games: { "spelling-bee": { plays: 3, best: 120, stars: 7, top: 3 } }, days: { [k(0)]: 1, [k(1)]: 2 }, badges: { first: k(1), bee: k(0) }, total: 3 }));
        });
        await page.goto(`${SITE}progress.html`);
        await page.waitForSelector(".pg-game");
        const pg = await page.evaluate(() => ({
          days: document.getElementById("pg-days").textContent, week: document.querySelectorAll(".pg-day.on").length, words: document.querySelector(".pg-subject.words .pg-snum").textContent,
          games: document.querySelectorAll(".pg-game").length, got: document.querySelectorAll(".pg-badge.got").length, first: document.querySelector(".pg-game b").textContent, who: document.getElementById("pg-who").textContent,
        }));
        if (pg.days !== "2") fail.push(`progress page streak "${pg.days}", want 2`);
        if (pg.week !== 2) fail.push(`7-day strip shows ${pg.week} days, want 2`);
        if (pg.words !== "⭐ 7") fail.push(`words stars "${pg.words}"`);
        if (pg.games !== 10) fail.push(`${pg.games} game cards, want 10`);
        if (pg.got !== 2) fail.push(`${pg.got} badges shown as earned, want 2`);
        if (pg.first !== "Spelling Bee") fail.push(`played game should be listed first, got ${pg.first}`);
        if (!pg.who.includes("tester")) fail.push(`page does not say who is playing: ${pg.who}`);
        await page.evaluate(() => localStorage.removeItem("progress:tester"));
        return { fail };
      },
    },
  ],
};
