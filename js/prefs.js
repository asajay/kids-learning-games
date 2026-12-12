// Per-player preferences (music, sounds, voice, effects), saved on this device under the player's nickname.
(function () {
  const DEFAULTS = {
    music: true, track: "happy", musicVol: 40,
    sfx: true, sfxVol: 70,
    speech: "auto", voiceRate: "normal",
    confetti: true,
  };
  const who = () => { try { return localStorage.getItem("nickname") || "guest"; } catch { return "guest"; } };
  const key = () => `prefs:${who().toLowerCase()}`;

  function all() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(key()) || "{}"); } catch {}
    // Carry over the older single switches the first time.
    try {
      if (!localStorage.getItem(key())) {
        ["music", "sfx"].forEach(k => { const v = localStorage.getItem(k); if (v) saved[k] = v === "on"; });
        const sp = localStorage.getItem("speech"); if (sp) saved.speech = sp;
      }
    } catch {}
    return { ...DEFAULTS, ...saved };
  }
  function get(k) { return all()[k]; }
  function set(k, v) {
    const p = all(); p[k] = v;
    try { localStorage.setItem(key(), JSON.stringify(p)); } catch {}
    window.dispatchEvent(new CustomEvent("prefs-change", { detail: { key: k, value: v } }));
  }
  function reset() {
    try { localStorage.removeItem(key()); } catch {}
    window.dispatchEvent(new CustomEvent("prefs-change", { detail: { key: "*" } }));
  }
  window.BrainPrefs = { get, set, all, reset, who, DEFAULTS };
})();
