// Game list: add a new game by adding one entry here.
const GAMES = [
  { id: "maths-sprint", title: "Maths Sprint", subject: "maths", icon: "⚡",
    desc: "Race the clock to answer as many maths questions as you can.", ready: true },
  { id: "clock-time", title: "Clock Time", subject: "maths", icon: "🕒",
    desc: "Read clocks, set the hands, work out how long things take and time around the world.", ready: true },
  { id: "money-market", title: "Money Market", subject: "maths", icon: "🪙",
    desc: "Count coins, give change at the till, budget, save up and find the best buy.", ready: true },
  { id: "word-builder", title: "Word Builder", subject: "words", icon: "🔤",
    desc: "Make words from scrambled letters. Longer words score bonus points.", ready: true },
  { id: "spelling-bee", title: "Spelling Bee", subject: "words", icon: "🐝",
    desc: "Hear a word, see its picture, then spell it with letter tiles or by typing.", ready: true },
  { id: "logic-grid", title: "Logic Grid", subject: "logic", icon: "🧩",
    desc: "Crack pattern and sequence puzzles that get harder every level.", ready: true },
  { id: "robot-coder", title: "Robot Coder", subject: "logic", icon: "🤖",
    desc: "Build a program of arrow blocks to guide the robot to the star. Real coding thinking!", ready: true },
  { id: "science-dash", title: "Science Quiz Dash", subject: "science", icon: "🔬",
    desc: "Quick questions on animals, space, the human body and more.", ready: true },
  { id: "flag-quest", title: "Flag & Map Quest", subject: "world", icon: "🌍",
    desc: "Spot flags, name countries and capitals, use a compass and read grid maps.", ready: true },
];

const cleanNickname = window.BrainNick.clean;

function bestScore(id) {
  return localStorage.getItem(`best:${id}`);
}

function renderGames(filter = "all") {
  const grid = document.getElementById("games");
  grid.innerHTML = "";
  GAMES.filter(g => filter === "all" || g.subject === filter).forEach(g => {
    const best = bestScore(g.id);
    const card = document.createElement("article");
    card.className = `card ${g.subject}`;
    card.innerHTML = `
      <div class="card-top" aria-hidden="true">${g.icon}</div>
      <div class="card-body">
        <span class="tag">${g.subject}</span>
        <h2>${g.title}</h2>
        <p>${g.desc}</p>
        ${best ? `<span class="best">🏆 Your best: ${best}</span>` : ""}
        ${g.ready
          ? `<a class="play" href="games/${g.id}/index.html">Play</a>`
          : `<a class="play soon" href="games/${g.id}/index.html">Coming soon</a>`}
      </div>`;
    grid.appendChild(card);
  });
}

document.querySelectorAll(".chip").forEach(chip => {
  chip.addEventListener("click", () => {
    document.querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
    chip.classList.add("active");
    renderGames(chip.dataset.filter);
  });
});

const input = document.getElementById("nickname");
const msg = document.getElementById("nickname-msg");
input.value = localStorage.getItem("nickname") || "";
if (input.value) msg.textContent = `Welcome back, ${input.value}!`;

document.getElementById("nickname-form").addEventListener("submit", e => {
  e.preventDefault();
  const result = cleanNickname(input.value);
  if (!result.ok) { msg.textContent = result.msg; return; }
  input.value = result.name;
  localStorage.setItem("nickname", result.name);
  msg.textContent = `Nice one, ${result.name}! Pick a game below.`;
});

// Age group and level pickers.
function renderSettings() {
  const s = window.BrainSettings.get();
  const make = (boxId, items, current, onPick) => {
    const box = document.getElementById(boxId);
    box.innerHTML = "";
    items.forEach(it => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip" + (it.id === current ? " active" : "");
      b.textContent = it.label;
      b.setAttribute("aria-pressed", it.id === current);
      b.addEventListener("click", () => { onPick(it.id); renderSettings(); });
      box.appendChild(b);
    });
  };
  make("age-pick", window.BrainSettings.AGES, s.group, id => window.BrainSettings.set(id, null));
  make("level-pick", window.BrainSettings.LEVELS, s.level, id => window.BrainSettings.set(null, id));
  document.getElementById("settings-msg").textContent = `Games are set for ${s.ageLabel}, ${s.levelLabel} level.`;
  // 16 to 18+ players get the city edition of Sunny Town (skyscrapers, airport, fights); younger players the kid-safe town.
  const tag = document.getElementById("town-city-tag"), desc = document.getElementById("town-desc");
  if (tag) tag.hidden = !s.older;
  if (desc) desc.textContent = s.older
    ? "Sunny Town has grown into a big 3D city: skyscrapers, an airport, police, a vehicle showroom, ramps, taxi jobs, races and street fights."
    : "Explore a friendly town. Take jobs, earn coins, drive safely, care for pets and learn how money works.";
}

renderSettings();
renderGames();

const townBest = localStorage.getItem("best:sunny-town");
if (townBest) { const b = document.getElementById("town-best"); b.hidden = false; b.textContent = `⭐ Your Town Stars: ${townBest}`; }

const raceBest = localStorage.getItem("best:road-race");
if (raceBest) { const b = document.getElementById("race-best"); b.hidden = false; b.textContent = `🏆 Your best: ${raceBest} points`; }
