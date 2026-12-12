// Sound effects and background music, made live with the Web Audio API (no audio files to download).
(function () {
  const AC = window.AudioContext || window.webkitAudioContext;
  const P = () => window.BrainPrefs;
  let ctx = null, master = null, musicGain = null, sfxGain = null, musicTimer = null, musicStep = 0, nextTime = 0, track = null;

  function init() {
    if (!AC) return false;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.6; master.connect(ctx.destination);
      musicGain = ctx.createGain(); musicGain.connect(master);
      sfxGain = ctx.createGain(); sfxGain.connect(master);
      applyVolumes();
    }
    if (ctx.state === "suspended") ctx.resume();
    return true;
  }

  function applyVolumes() {
    if (!ctx) return;
    // Music plays quieter while the read-aloud voice is on, so speech stays clear.
    const duck = window.BrainSpeak && window.BrainSpeak.enabled() ? 0.45 : 1;
    musicGain.gain.value = (P().get("musicVol") / 100) * 0.3 * duck;
    sfxGain.gain.value = (P().get("sfxVol") / 100) * 0.9;
  }

  function tone(freq, start, dur, type = "sine", vol = 0.3, dest) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(vol, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, start + dur);
    o.connect(g); g.connect(dest || sfxGain);
    o.start(start); o.stop(start + dur + 0.05);
  }

  const N = { C3: 131, D3: 147, E3: 165, F3: 175, G3: 196, A3: 220, B3: 247, C4: 262, D4: 294, E4: 330, F4: 349, G4: 392, A4: 440, B4: 494,
    C5: 523, D5: 587, E5: 659, F5: 698, G5: 784, A5: 880, B5: 988, C6: 1047, Eb4: 311, Bb3: 233, Eb5: 622, Bb4: 466, Ab4: 415 };

  const EFFECTS = {
    tap: t => tone(N.A5, t, 0.06, "triangle", 0.15),
    correct: t => { tone(N.E5, t, 0.12, "triangle"); tone(N.A5, t + 0.09, 0.2, "triangle"); },
    wrong: t => { tone(N.C4, t, 0.15, "square", 0.12); tone(N.A3, t + 0.13, 0.25, "square", 0.12); },
    skip: t => tone(N.G4, t, 0.12, "triangle", 0.15),
    tick: t => tone(N.C6, t, 0.05, "square", 0.08),
    start: t => [N.C5, N.E5, N.G5].forEach((f, i) => tone(f, t + i * 0.09, 0.15, "triangle")),
    levelup: t => [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone(f, t + i * 0.08, 0.18, "square", 0.12)),
    gameover: t => [N.G5, N.E5, N.C5, N.G4].forEach((f, i) => tone(f, t + i * 0.16, 0.3, "triangle", 0.25)),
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

  // Background tracks. Each step is an eighth note; 0 is a rest.
  const TRACKS = {
    happy: { name: "Happy Hop", bpm: 116, lead: "triangle", bass: "sine",
      melody: ["C5",0,"E5","G5","A5",0,"G5",0,"F5",0,"A5",0,"G5","E5","C5",0,"D5",0,"F5","A5","G5",0,"E5",0,"D5","E5","D5","C5","D5",0,0,0],
      bassline: ["C3","G3","C3","G3","F3","C4","F3","C4","G3","D4","G3","D4","G3","D4","G3","B3"] },
    calm: { name: "Calm Garden", bpm: 76, lead: "sine", bass: "sine",
      melody: ["E5",0,0,"D5","C5",0,0,0,"G4",0,"A4",0,"C5",0,0,0,"D5",0,0,"E5","D5",0,"C5",0,"A4",0,0,0,"G4",0,0,0],
      bassline: ["C3",0,"A3",0,"F3",0,"G3",0,"C3",0,"A3",0,"F3",0,"G3",0] },
    space: { name: "Space Adventure", bpm: 100, lead: "sawtooth", bass: "triangle",
      melody: ["A4","C5","E5","A5","E5","C5","A4",0,"G4","B4","D5","G5","D5","B4","G4",0,"F4","A4","C5","F5","C5","A4","F4",0,"E4","G4","B4","E5","D5","B4","G4",0],
      bassline: ["A3",0,"A3",0,"G3",0,"G3",0,"F3",0,"F3",0,"E3",0,"E3",0] },
    racer: { name: "Retro Racer", bpm: 150, lead: "square", bass: "square",
      melody: ["E5","E5",0,"E5",0,"C5","E5",0,"G5",0,0,0,"G4",0,0,0,"C5",0,"G4",0,"E4",0,"A4","B4","Bb4","A4","G4","E5","G5","A5","F5","G5"],
      bassline: ["C3","C4","G3","C4","F3","C4","G3","B3","C3","C4","E3","G3","F3","A3","G3","B3"] },
  };

  // Tracks used by one game for a moment (not listed in Settings).
  const SPECIAL = {
    tour: { name: "Town Tour", bpm: 104, lead: "triangle", bass: "sine",
      melody: ["G4",0,"C5","E5","G5",0,"E5",0,"F5","E5","D5",0,"C5",0,"D5",0,"E5",0,"G5","A5","G5",0,"E5","C5","D5",0,"G4",0,"C5",0,0,0],
      bassline: ["C3","G3","E3","G3","F3","C4","A3","C4","G3","D4","B3","D4","C3","G3","C3",0] },
  };

  function schedule() {
    const beat = 60 / track.bpm / 2;
    while (nextTime < ctx.currentTime + 0.25) {
      const m = track.melody[musicStep % track.melody.length];
      if (m) tone(N[m], nextTime, beat * 1.6, track.lead, track.lead === "sawtooth" || track.lead === "square" ? 0.18 : 0.35, musicGain);
      if (musicStep % 2 === 0) {
        const b = track.bassline[(musicStep / 2) % track.bassline.length];
        if (b) tone(N[b], nextTime, beat * 1.8, track.bass, track.bass === "square" ? 0.15 : 0.45, musicGain);
      }
      nextTime += beat;
      musicStep++;
    }
  }

  function startMusic(force) {
    if ((!force && !P().get("music")) || !init()) return;
    stopMusic();
    track = TRACKS[P().get("track")] || TRACKS.happy;
    applyVolumes();
    musicStep = 0; nextTime = ctx.currentTime + 0.05;
    musicTimer = setInterval(schedule, 50);
  }
  function stopMusic() { clearInterval(musicTimer); musicTimer = null; }

  function play(name) {
    // Confetti for level ups, and for every right answer for the youngest players.
    const little = window.BrainSettings && window.BrainSettings.get().age === "3-5";
    if (window.BrainConfetti && (name === "levelup" || (name === "correct" && little))) window.BrainConfetti.small();
    if (!P().get("sfx") || !init() || !EFFECTS[name]) return;
    try { EFFECTS[name](ctx.currentTime + 0.01); } catch {}
  }

  let previewTimer = null;
  const api = {
    playing: false,
    TRACKS,
    play,
    begin() { api.playing = true; play("start"); startMusic(); },
    // Stop the music without a jingle (for quitting a game part way).
    stop() { api.playing = false; stopMusic(); },
    end(newBest) {
      api.playing = false;
      stopMusic();
      if (newBest) { if (window.BrainConfetti) window.BrainConfetti.big(); play("celebrate"); }
      else play("gameover");
    },
    // Play a track for 6 seconds so players can hear it in Settings.
    preview(id) {
      init();
      const old = P().get("track");
      clearTimeout(previewTimer);
      track = TRACKS[id];
      stopMusic(); applyVolumes();
      musicStep = 0; nextTime = ctx.currentTime + 0.05;
      musicTimer = setInterval(schedule, 50);
      previewTimer = setTimeout(() => { stopMusic(); if (api.playing && P().get("music")) startMusic(); }, 6000);
      return old;
    },
    stopPreview() { clearTimeout(previewTimer); stopMusic(); if (api.playing && P().get("music")) startMusic(); },
    // Play a special track (e.g. the Sunny Town tour) while music is on; normal() goes back to the chosen track.
    special(id) {
      if (!SPECIAL[id] || !P().get("music") || !init()) return;
      clearTimeout(previewTimer); stopMusic(); track = SPECIAL[id]; applyVolumes();
      musicStep = 0; nextTime = ctx.currentTime + 0.05; musicTimer = setInterval(schedule, 50);
    },
    normal() { stopMusic(); if (api.playing && P().get("music")) startMusic(); },
    // Back-compat: older pages call mount(); the Settings panel replaces the toggles.
    mount() {},
  };

  window.addEventListener("prefs-change", e => {
    const k = e.detail.key;
    applyVolumes();
    if (k === "music" || k === "track" || k === "*") { if (api.playing && P().get("music")) startMusic(); else if (!P().get("music")) stopMusic(); }
  });

  window.BrainSound = api;
})();
