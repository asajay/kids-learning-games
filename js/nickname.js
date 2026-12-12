// Shared nickname helpers, used by the hub and the leaderboard.
(function () {
  const BLOCKED = ["fuck","shit","bitch","ass","dick","sex","porn","bastard","damn","crap","idiot","stupid",
    "cunt","piss","slut","whore","nazi","hitler","kill","die","penis","vagina","boob","butt","fart","poop"];

  function clean(raw) {
    const name = String(raw || "").trim().replace(/[^a-zA-Z0-9_ ]/g, "").replace(/\s+/g, " ").slice(0, 16);
    const letters = name.toLowerCase().replace(/[^a-z]/g, "");
    if (name.length < 2) return { ok: false, msg: "Pick at least 2 letters or numbers." };
    if (BLOCKED.some(w => letters.includes(w))) return { ok: false, msg: "Please choose a friendlier nickname." };
    return { ok: true, name };
  }

  function get() { try { return localStorage.getItem("nickname") || ""; } catch { return ""; } }
  function set(name) { try { localStorage.setItem("nickname", name); } catch {} }

  window.BrainNick = { clean, get, set };
})();
