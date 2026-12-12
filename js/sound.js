// Sound effects and background music, made live with the Web Audio API (no audio files to download).
(function () {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, master = null, musicGain = null, musicTimer = null, musicStep = 0, nextTime = 0;

  const pref = (k, def) => { try { const v = localStorage.getItem(k); return v === null ? def : v === "on"; } catch { return def; } };
  const setPref = (k, on) => { try { localStorage.setItem(k, on ? "on" : "off"); } catch {} };
  const soundsOn = () => pref("sfx", true);
  const musicOn = () => pref("music", true);

  function init() {
    if (!AC) return false;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
      musicGain = ctx.createGain(); musicGain.gain.value = 0.12; musicGain.connect(master);
    }
    if (ctx.state === "suspended") ctx.resume();
    return true;
  }

  function tone(freq, start, dur, type = "sine", vol = 0.3, dest) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(vol, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, start + dur);
    o.connect(g); g.connect(dest || master);
    o.start(start); o.stop(start + dur + 0.05);
  }

  // Notes in Hz.
  const N = { C4: 262, D4: 294, E4: 330, F4: 349, G4: 392, A4: 440, B4: 494, C5: 523, D5: 587, E5: 659, F5: 698, G5: 784, A5: 880, C6: 1047, G3: 196, A3: 220, F3: 175, C3: 131 };

  const EFFECTS = {
    tap: t => tone(N.A5, t, 0.06, "triangle", 0.15),
    correct: t => { tone(N.E5, t, 0.12, "triangle"); tone(N.A5, t + 0.09, 0.2, "triangle"); },
    wrong: t => { tone(N.C4, t, 0.15, "square", 0.12); tone(N.A3, t + 0.13, 0.25, "square", 0.12); },
    skip: t => tone(N.G4, t, 0.12, "triangle", 0.15),
    tick: t => tone(N.C6, t, 0.05, "square", 0.08),
    start: t => [N.C5, N.E5, N.G5].forEach((f, i) => tone(f, t + i * 0.09, 0.15, "triangle")),
    levelup: t => [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone(f, t + i * 0.08, 0.18, "square", 0.12)),
    gameover: t => [N.G5, N.E5, N.C5, N.G4].forEach((f, i) => tone(f, t + i * 0.16, 0.3, "triangle", 0.25)),
    best: t => [N.C5, N.E5, N.G5, N.C6, N.G5, N.C6].forEach((f, i) => tone(f, t + i * 0.11, 0.25, "square", 0.12)),
    // A short party tune (about 3 seconds) with melody, chords and a drum-like pulse.
    celebrate: t => {
      const B = 0.14;
      const mel = [["G4",1],["C5",1],["E5",1],["G5",2],["E5",1],["G5",3],[0,1],["A5",1],["G5",1],["F5",1],["E5",1],["D5",1],["E5",1],["C6",4]];
      let x = t;
      mel.forEach(([n, len]) => { if (n) tone(N[n], x, B * len * 1.1, "square", 0.12); x += B * len; });
      [[N.C4, N.E4, N.G4], [N.F4, N.A4, N.C5], [N.G4, N.B4, N.D5], [N.C5, N.E5, N.G5]].forEach((ch, i) =>
        ch.forEach(f => tone(f, t + i * B * 5, B * 5, "triangle", 0.08)));
      for (let i = 0; i < 20; i++) tone(i % 4 === 0 ? 90 : 160, t + i * B, 0.08, "sine", i % 4 === 0 ? 0.35 : 0.12);
    },
  };

  function play(name) {
    // Confetti for level ups, and for every right answer for the youngest players.
    const little = window.BrainSettings && window.BrainSettings.get().age === "3-5";
    if (window.BrainConfetti && (name === "levelup" || (name === "correct" && little))) window.BrainConfetti.small();
    if (!soundsOn() || !init() || !EFFECTS[name]) return;
    try { EFFECTS[name](ctx.currentTime + 0.01); } catch {}
  }

  // A cheerful 8-bar loop: melody plus bass, 116 beats per minute.
  const BEAT = 60 / 116 / 2; // eighth notes
  const MELODY = ["C5",0,"E5","G5","A5",0,"G5",0, "F5",0,"A5",0,"G5","E5","C5",0,
                  "D5",0,"F5","A5","G5",0,"E5",0, "D5","E5","D5","C5","D5",0,0,0];
  const BASS = ["C3","G3","C3","G3","F3","C4","F3","C4","G3","D4","G3","D4","G3","D4","G3","B4"];

  function schedule() {
    while (nextTime < ctx.currentTime + 0.2) {
      const m = MELODY[musicStep % MELODY.length];
      if (m) tone(N[m], nextTime, BEAT * 1.6, "triangle", 0.35, musicGain);
      if (musicStep % 2 === 0) {
        const b = BASS[(musicStep / 2) % BASS.length];
        tone(N[b] || N.C3, nextTime, BEAT * 1.8, "sine", 0.45, musicGain);
      }
      nextTime += BEAT;
      musicStep++;
    }
  }

  function startMusic() {
    if (!musicOn() || !init() || musicTimer) return;
    // Quieter when the read-aloud voice is on, so speech stays clear.
    musicGain.gain.value = window.BrainSpeak && window.BrainSpeak.enabled() ? 0.05 : 0.12;
    musicStep = 0; nextTime = ctx.currentTime + 0.05;
    musicTimer = setInterval(schedule, 50);
  }
  function stopMusic() { clearInterval(musicTimer); musicTimer = null; }

  // Music and sound switches for the top bar.
  function mount(parent) {
    if (!parent || !AC) return;
    const mk = (label) => { const b = document.createElement("button"); b.type = "button"; b.className = "voice-toggle"; parent.appendChild(b); return b; };
    const mus = mk(), sfx = mk();
    const refresh = () => {
      mus.textContent = musicOn() ? "🎵 Music on" : "🎵 Music off";
      sfx.textContent = soundsOn() ? "🔔 Sounds on" : "🔕 Sounds off";
      mus.setAttribute("aria-pressed", musicOn()); sfx.setAttribute("aria-pressed", soundsOn());
    };
    mus.addEventListener("click", () => {
      setPref("music", !musicOn());
      if (musicOn()) { if (window.BrainSound.playing) startMusic(); } else stopMusic();
      refresh();
    });
    sfx.addEventListener("click", () => { setPref("sfx", !soundsOn()); refresh(); play("tap"); });
    refresh();
  }

  // Games call begin() when a round starts and end() when it finishes.
  const api = {
    playing: false,
    play, mount,
    begin() { api.playing = true; play("start"); startMusic(); },
    end(newBest) {
      api.playing = false;
      stopMusic();
      if (newBest) { if (window.BrainConfetti) window.BrainConfetti.big(); play("celebrate"); }
      else play("gameover");
    },
  };
  window.BrainSound = api;
})();
