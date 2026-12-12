// Game list: add a new game by adding one entry here.
const GAMES = [
  { id: "maths-sprint", title: "Maths Sprint", subject: "maths", icon: "⚡",
    desc: "Answer as many mental maths questions as you can in 60 seconds.", ready: false },
  { id: "word-builder", title: "Word Builder", subject: "words", icon: "🔤",
    desc: "Make words from scrambled letters. Longer words score bonus points.", ready: false },
  { id: "logic-grid", title: "Logic Grid", subject: "logic", icon: "🧩",
    desc: "Crack pattern and sequence puzzles that get harder every level.", ready: false },
  { id: "science-dash", title: "Science Quiz Dash", subject: "science", icon: "🔬",
    desc: "Race through questions on space, the human body and nature.", ready: false },
];

const BLOCKED = ["fuck","shit","bitch","ass","dick","sex","porn","bastard","damn","crap","idiot","stupid"];

function cleanNickname(raw) {
  const name = raw.trim().replace(/[^a-zA-Z0-9_ ]/g, "").slice(0, 16);
  const lower = name.toLowerCase().replace(/[^a-z]/g, "");
  if (name.length < 2) return { ok: false, msg: "Pick at least 2 letters or numbers." };
  if (BLOCKED.some(w => lower.includes(w))) return { ok: false, msg: "Please choose a friendlier nickname." };
  return { ok: true, name };
}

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

renderGames();
