// BrainArcade leaderboard.
// Uses Firebase Firestore when js/firebase-config.js has a config, otherwise a local top 10 per device.
import { firebaseConfig } from "./firebase-config.js";

const SDK = "https://www.gstatic.com/firebasejs/13.4.0";
const TOP = 10;
export const GAMES = {
  "maths-sprint": "Maths Sprint",
  "word-builder": "Word Builder",
  "logic-grid": "Logic Grid",
  "science-dash": "Science Quiz Dash",
};

let backendPromise;

function localBackend() {
  const key = g => `lb:${g}`;
  const read = g => { try { return JSON.parse(localStorage.getItem(key(g)) || "[]"); } catch { return []; } };
  return {
    online: false,
    async top(game) { return read(game).slice(0, TOP); },
    async add(game, nickname, score) {
      const list = read(game);
      const entry = { nickname, score, t: Date.now() };
      list.push(entry);
      list.sort((a, b) => b.score - a.score || a.t - b.t);
      try { localStorage.setItem(key(game), JSON.stringify(list.slice(0, TOP))); } catch {}
      return entry;
    },
  };
}

async function firebaseBackend() {
  const { initializeApp } = await import(`${SDK}/firebase-app.js`);
  const fs = await import(`${SDK}/firebase-firestore.js`);
  const db = fs.getFirestore(initializeApp(firebaseConfig));
  const col = game => fs.collection(db, "leaderboards", game, "scores");
  return {
    online: true,
    async top(game) {
      const snap = await fs.getDocs(fs.query(col(game), fs.orderBy("score", "desc"), fs.limit(TOP)));
      return snap.docs.map(d => ({ id: d.id, ...d.data() }));
    },
    async add(game, nickname, score) {
      const ref = await fs.addDoc(col(game), { nickname, score, createdAt: fs.serverTimestamp() });
      return { id: ref.id, nickname, score };
    },
  };
}

export function backend() {
  if (!backendPromise) {
    backendPromise = firebaseConfig
      ? firebaseBackend().catch(err => { console.warn("Leaderboard offline, using this device only.", err); return localBackend(); })
      : Promise.resolve(localBackend());
  }
  return backendPromise;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export async function renderList(container, game, mine) {
  const be = await backend();
  container.innerHTML = "";
  let rows = [];
  try { rows = await be.top(game); }
  catch (err) { console.warn(err); container.appendChild(el("p", "empty", "Couldn't load scores right now.")); return; }
  if (!rows.length) { container.appendChild(el("p", "empty", "No scores yet. Be the first!")); return; }
  const ol = el("ol");
  rows.forEach(r => {
    const li = el("li");
    if (mine && (r.id ? r.id === mine.id : r.t === mine.t)) li.classList.add("me");
    li.appendChild(el("span", "n", r.nickname));
    li.appendChild(el("b", "", r.score));
    ol.appendChild(li);
  });
  container.appendChild(ol);
}

// On a game page: show the save box and top 10 when a round ends.
function attachToGame() {
  window.addEventListener("game-over", async e => {
    const { game, score } = e.detail;
    const end = document.getElementById("end");
    if (!end || !GAMES[game]) return;
    end.querySelector(".lb")?.remove();

    const box = el("div", "lb");
    box.appendChild(el("h3", "", `🏆 ${GAMES[game]} top ${TOP}`));
    const note = el("p", "note");
    const list = el("div");
    const be = await backend();

    if (score > 0) {
      const form = el("form", "save");
      const input = el("input");
      input.maxLength = 16;
      input.placeholder = "Your nickname";
      input.value = window.BrainNick.get();
      input.setAttribute("aria-label", "Nickname");
      const btn = el("button", "", "Save my score");
      btn.type = "submit";
      form.append(input, btn);
      form.addEventListener("submit", async ev => {
        ev.preventDefault();
        const res = window.BrainNick.clean(input.value);
        if (!res.ok) { note.textContent = res.msg; return; }
        btn.disabled = true;
        window.BrainNick.set(res.name);
        try {
          const mine = await be.add(game, res.name, score);
          form.remove();
          note.textContent = `Saved! Nice work, ${res.name}.`;
          await renderList(list, game, mine);
        } catch (err) {
          console.warn(err);
          btn.disabled = false;
          note.textContent = "Couldn't save your score. Try again in a moment.";
        }
      });
      box.appendChild(form);
    }
    note.textContent = be.online ? "Use a nickname, never your real name." : "Scores are saved on this device only for now.";
    box.append(note, list);
    const row = end.querySelector(".row");
    if (row) row.before(box); else end.appendChild(box);
    renderList(list, game);
  });
}

attachToGame();
