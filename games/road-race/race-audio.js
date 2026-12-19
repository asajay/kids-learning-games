// Road Race sounds: engine hum, fuel pickup, bumps, horn, boost and countdown beeps.
// Made live with the Web Audio API, so there are no sound files. Follows the player's sound settings.
(function () {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, out = null, eng = null, rumble = null, noiseBuf = null;
  const P = () => window.BrainPrefs;
  const on = () => !P() || P().get("sfx");
  const vol = () => (P() ? P().get("sfxVol") : 70) / 100;

  function init() {
    if (!AC) return false;
    if (!ctx) {
      ctx = new AC();
      out = ctx.createGain(); out.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume();
    out.gain.value = vol() * 0.8;
    return true;
  }

  function tone(f, t, dur, type = "square", v = 0.2, f2) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(t, dur, v, freq, type = "lowpass", f2) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, t);
    if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + dur + 0.05);
  }

  const FX = {
    pickup: t => { [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.06, 0.12, "triangle", 0.22)); },
    bump: t => { noise(t, 0.25, 0.6, 400); tone(90, t, 0.2, "sine", 0.5, 50); },
    horn: t => { tone(392, t, 0.28, "square", 0.08); tone(494, t, 0.28, "square", 0.08); },
    boost: t => { noise(t, 0.7, 0.35, 300, "bandpass", 3000); tone(220, t, 0.6, "sawtooth", 0.08, 880); },
    beep: t => tone(440, t, 0.18, "square", 0.15),
    go: t => tone(880, t, 0.45, "square", 0.18),
    right: t => { tone(659, t, 0.12, "triangle", 0.25); tone(988, t + 0.1, 0.25, "triangle", 0.25); },
    wrong: t => { tone(330, t, 0.15, "triangle", 0.18); tone(262, t + 0.13, 0.25, "triangle", 0.18); },
    low: t => { tone(880, t, 0.1, "square", 0.1); tone(880, t + 0.18, 0.1, "square", 0.1); },
    warn: t => { tone(600, t, 0.12, "square", 0.1); tone(450, t + 0.14, 0.12, "square", 0.1); },
    tick: t => tone(1200, t, 0.05, "square", 0.07),
    finish: t => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, t + i * 0.1, 0.2, "square", 0.12)),
    sputter: t => { for (let i = 0; i < 4; i++) noise(t + i * 0.18, 0.1, 0.3, 200); },
  };

  function play(name) {
    if (!on() || !init() || !FX[name]) return;
    try { FX[name](ctx.currentTime + 0.01); } catch {}
  }

  // Engine: two detuned waves through a soft filter. Pitch follows speed.
  function engineStart() {
    if (!on() || !init() || eng) return;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o1.type = "sawtooth"; o2.type = "square"; o2.detune.value = -1200;
    f.type = "lowpass"; f.frequency.value = 500; g.gain.value = 0;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(out);
    o1.start(); o2.start();
    const s = ctx.createBufferSource(), rf = ctx.createBiquadFilter(), rg = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; rf.type = "lowpass"; rf.frequency.value = 160; rg.gain.value = 0;
    s.connect(rf); rf.connect(rg); rg.connect(out); s.start();
    eng = { o1, o2, f, g }; rumble = { s, rg };
  }
  function engine(speed01, rough) {
    if (!eng) return;
    const t = ctx.currentTime;
    const f = 45 + speed01 * 95;
    eng.o1.frequency.setTargetAtTime(f, t, 0.08);
    eng.o2.frequency.setTargetAtTime(f, t, 0.08);
    eng.f.frequency.setTargetAtTime(350 + speed01 * 900, t, 0.1);
    eng.g.gain.setTargetAtTime(0.035 + speed01 * 0.04, t, 0.1);
    rumble.rg.gain.setTargetAtTime(rough ? 0.5 : 0, t, 0.05);
  }
  function engineStop() {
    if (!eng) return;
    const t = ctx.currentTime;
    try {
      eng.g.gain.setTargetAtTime(0, t, 0.05); rumble.rg.gain.setTargetAtTime(0, t, 0.05);
      eng.o1.stop(t + 0.3); eng.o2.stop(t + 0.3); rumble.s.stop(t + 0.3);
    } catch {}
    eng = null; rumble = null;
  }

  window.addEventListener("prefs-change", () => { if (ctx) out.gain.value = vol() * 0.8; if (!on()) engineStop(); });
  window.RaceAudio = { play, engineStart, engine, engineStop, unlock: init };
})();
