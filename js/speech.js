// Read-aloud helper. On by default for ages 3 to 5; any player can switch it on or off.
(function () {
  const NAMES = {
    "🍎": "apple", "🍌": "banana", "⭐": "star", "🐟": "fish", "🚗": "car", "🎈": "balloon",
    "🔴": "red circle", "🔵": "blue circle", "🐶": "dog", "🐱": "cat", "🌙": "moon", "☀️": "sun",
    "🔺": "red triangle", "🟦": "blue square", "🟢": "green circle",
  };
  let last = "";

  function enabled() {
    let v = null;
    try { v = localStorage.getItem("speech"); } catch {}
    if (v === "on") return true;
    if (v === "off") return false;
    return window.BrainSettings ? window.BrainSettings.get().age === "3-5" : false;
  }

  // Turn "🍎🍎 + 🍎" into "2 apples plus 1 apple", and maths symbols into words.
  function clean(text) {
    let t = String(text);
    t = t.replace(/((?:\p{Extended_Pictographic}️?|[🟦🟢🔴🔵]))(\1)*/gu, (run, e) => {
      const n = [...run.matchAll(/\p{Extended_Pictographic}️?|[🟦🟢🔴🔵]/gu)].length;
      const base = e.replace(/️/g, "");
      const name = NAMES[e] || NAMES[base];
      if (!name) return " ";
      return n > 1 ? ` ${n} ${name === "fish" ? "fish" : name + "s"}, ` : ` ${name}, `;
    });
    t = t.replace(/√(\d+)/g, "the square root of $1")
      .replace(/(\d+)²/g, "$1 squared").replace(/(\d+)³/g, "$1 cubed")
      .replace(/×/g, " times ").replace(/÷/g, " divided by ").replace(/[−]/g, " minus ")
      .replace(/(^|[\s(])-(\d)/g, "$1minus $2").replace(/\+/g, " plus ").replace(/=/g, " equals ")
      .replace(/%/g, " percent").replace(/[()→]/g, " ").replace(/\s+/g, " ").replace(/\s*,\s*(?=[,?.!]|$)/g, "").replace(/ ,/g, ",").trim();
    return t;
  }

  function say(text) {
    last = text;
    if (!enabled() || !("speechSynthesis" in window)) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(clean(text));
      u.rate = 0.85; u.pitch = 1.1;
      const voice = speechSynthesis.getVoices().find(v => /^en(-|_)/i.test(v.lang));
      if (voice) u.voice = voice;
      speechSynthesis.speak(u);
    } catch {}
  }

  // List choices: "Is it Cow, Cat, Duck, or Dog?"
  function choices(list) {
    const items = list.map(String);
    if (items.length < 2) return items.join("");
    return "Is it " + items.slice(0, -1).join(", ") + ", or " + items.at(-1) + "?";
  }

  function stop() { try { speechSynthesis.cancel(); } catch {} }

  // Adds a voice on/off switch and a "hear again" button.
  function mount(toggleParent, againParent) {
    if (!("speechSynthesis" in window)) return;
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "voice-toggle";
    const again = document.createElement("button");
    again.type = "button";
    again.className = "voice-again";
    again.textContent = "🔊 Hear again";
    const refresh = () => {
      const on = enabled();
      toggle.textContent = on ? "🔊 Voice on" : "🔇 Voice off";
      toggle.setAttribute("aria-pressed", on);
      again.style.display = on ? "" : "none";
    };
    toggle.addEventListener("click", () => {
      const on = !enabled();
      try { localStorage.setItem("speech", on ? "on" : "off"); } catch {}
      refresh();
      if (on && last) say(last); else stop();
    });
    again.addEventListener("click", () => say(last));
    toggleParent && toggleParent.appendChild(toggle);
    againParent && againParent.appendChild(again);
    refresh();
  }

  window.BrainSpeak = { say, choices, stop, mount, enabled, clean };
})();
