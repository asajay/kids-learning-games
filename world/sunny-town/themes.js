// Sunny Town colour themes: bold, high-contrast looks for menus, buttons and the HUD.
(function () {
  const THEMES = [
    { id: "sunny", name: "Sunny", sw: ["#ffd43b", "#d9480f", "#ffffff"] },
    { id: "ocean", name: "Ocean", sw: ["#1971c2", "#0b4f9c", "#d0ebff"] },
    { id: "forest", name: "Forest", sw: ["#2b8a3e", "#1b5e20", "#d3f9d8"] },
    { id: "candy", name: "Candy", sw: ["#d6336c", "#a61e4d", "#ffdeeb"] },
    { id: "sunset", name: "Sunset", sw: ["#e8590c", "#c92a2a", "#ffe8cc"] },
    { id: "night", name: "Night", sw: ["#9775fa", "#161830", "#f8f9fa"] },
    { id: "contrast", name: "High contrast", sw: ["#ffe600", "#000000", "#ffffff"] },
  ];
  const nick = (window.BrainNick && window.BrainNick.get()) || "";
  const KEY = `town:theme:${(nick || "guest").toLowerCase()}`;
  function get() { try { const v = localStorage.getItem(KEY); return THEMES.some(t => t.id === v) ? v : "sunny"; } catch { return "sunny"; } }
  function apply(id) { document.body.dataset.theme = id; }
  function set(id) { try { localStorage.setItem(KEY, id); } catch {} apply(id); }
  apply(get());

  // Fill a container with theme cards; picking one applies it straight away.
  function mountPicker(box) {
    box.innerHTML = "";
    for (const t of THEMES) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "theme-card"; b.dataset.theme = t.id;
      b.setAttribute("aria-pressed", String(get() === t.id));
      const sw = document.createElement("span"); sw.className = "sw";
      for (const c of t.sw) { const i = document.createElement("i"); i.style.background = c; sw.appendChild(i); }
      b.append(sw, document.createTextNode(t.name));
      b.addEventListener("click", () => {
        set(t.id);
        box.querySelectorAll(".theme-card").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.theme === t.id)));
        window.TownAudio && window.TownAudio.play("pop");
      });
      box.appendChild(b);
    }
  }
  window.TownThemes = { THEMES, get, set, mountPicker };
})();
