// The ⚙️ Settings panel: music, sounds, voice and effects, saved for the current player.
(function () {
  const P = window.BrainPrefs;
  let dialog;

  function el(tag, attrs = {}, kids = []) {
    const e = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => k === "text" ? (e.textContent = v) : e.setAttribute(k, v));
    kids.forEach(k => e.appendChild(k));
    return e;
  }

  function toggleRow(label, key) {
    const input = el("input", { type: "checkbox", id: `pref-${key}` });
    input.checked = !!P.get(key);
    input.addEventListener("change", () => { P.set(key, input.checked); if (key === "sfx" && input.checked) window.BrainSound.play("correct"); });
    return el("label", { class: "sp-row", for: `pref-${key}` }, [el("span", { text: label }), input]);
  }

  function sliderRow(label, key, onChange) {
    const input = el("input", { type: "range", min: "0", max: "100", step: "5", id: `pref-${key}` });
    input.value = P.get(key);
    const out = el("output", { text: `${input.value}%` });
    input.addEventListener("input", () => { out.textContent = `${input.value}%`; P.set(key, Number(input.value)); onChange && onChange(); });
    return el("div", { class: "sp-row sp-slider" }, [el("label", { for: `pref-${key}`, text: label }), input, out]);
  }

  function choiceRow(label, key, options, after) {
    const box = el("div", { class: "sp-choices", role: "radiogroup", "aria-label": label });
    const draw = () => {
      box.innerHTML = "";
      options.forEach(([id, text]) => {
        const b = el("button", { type: "button", class: "chip" + (P.get(key) === id ? " active" : ""), role: "radio", "aria-checked": String(P.get(key) === id), text });
        b.addEventListener("click", () => { P.set(key, id); draw(); after && after(id); });
        box.appendChild(b);
      });
    };
    draw();
    return el("div", { class: "sp-block" }, [el("h3", { text: label }), box]);
  }

  function build() {
    const who = P.who() === "guest" ? "this device" : P.who();
    const close = el("button", { type: "button", class: "sp-close", "aria-label": "Close settings", text: "✕" });
    const tracks = Object.entries(window.BrainSound.TRACKS).map(([id, t]) => [id, t.name]);
    const reset = el("button", { type: "button", class: "btn alt sp-reset", text: "Reset to default" });
    const done = el("button", { type: "button", class: "play sp-done", text: "Done" });

    const panel = el("div", { class: "sp-panel", role: "dialog", "aria-modal": "true", "aria-labelledby": "sp-title" }, [
      el("div", { class: "sp-head" }, [el("h2", { id: "sp-title", text: "⚙️ Settings" }), close]),
      el("p", { class: "sp-who", text: `Saved for ${who}` }),
      el("section", {}, [
        el("h3", { text: "🎵 Music" }),
        toggleRow("Background music", "music"),
        sliderRow("Music volume", "musicVol"),
      ]),
      choiceRow("Pick a tune (tap to hear it)", "track", tracks, id => window.BrainSound.preview(id)),
      el("section", {}, [
        el("h3", { text: "🔔 Sound effects" }),
        toggleRow("Game sounds (right, wrong, level up)", "sfx"),
        sliderRow("Sounds volume", "sfxVol", () => window.BrainSound.play("tap")),
      ]),
      choiceRow("🗣️ Read questions aloud", "speech", [["auto", "Auto (ages 3 to 5)"], ["on", "Always"], ["off", "Never"]]),
      choiceRow("Voice speed", "voiceRate", [["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]],
        () => window.BrainSpeak && (window.BrainSpeak.enabled() ? window.BrainSpeak.say("This is how fast I talk.") : null)),
      el("section", {}, [el("h3", { text: "🎉 Celebrations" }), toggleRow("Confetti", "confetti")]),
      ...extras.map(fn => fn(el)),
      el("div", { class: "sp-foot" }, [reset, done]),
    ]);
    const shade = el("div", { class: "sp-shade" }, [panel]);
    const hide = () => { window.BrainSound.stopPreview(); shade.remove(); dialog = null; document.removeEventListener("keydown", onKey); opener && opener.focus(); };
    const onKey = e => { if (e.key === "Escape") hide(); };
    close.addEventListener("click", hide);
    done.addEventListener("click", hide);
    shade.addEventListener("click", e => { if (e.target === shade) hide(); });
    reset.addEventListener("click", () => { P.reset(); hide(); open(); });
    document.addEventListener("keydown", onKey);
    return shade;
  }

  // A game can add its own sections (Sunny Town adds Graphics and Colours): addSection(el => element).
  const extras = [];
  function addSection(fn) { extras.push(fn); }

  let opener = null;
  function open() {
    if (dialog) return;
    dialog = build();
    document.body.appendChild(dialog);
    dialog.querySelector(".sp-close").focus();
  }

  function mount(parent) {
    if (!parent) return;
    const b = el("button", { type: "button", class: "voice-toggle sp-open", text: "⚙️ Settings" });
    b.addEventListener("click", () => { opener = b; open(); });
    parent.appendChild(b);
  }

  window.BrainPanel = { open, mount, addSection };
})();
