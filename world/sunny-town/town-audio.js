// Sunny Town sounds: footsteps, doors, coins, voices, birds, waves, crickets, engines and more.
// All made live with the Web Audio API, so there are no audio files to download.
(function () {
  "use strict";
  const AC = window.AudioContext || window.webkitAudioContext;
  const P = () => window.BrainPrefs;
  let ctx = null, out = null, noiseBuf = null;
  let waves = null, wind = null, night = null;

  function on() { return !P() || P().get("sfx"); }
  function vol() { return P() ? P().get("sfxVol") / 100 : 0.7; }

  function init() {
    if (!AC) return false;
    if (!ctx) {
      ctx = new AC();
      out = ctx.createGain(); out.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      setVol();
    }
    if (ctx.state === "suspended") ctx.resume();
    return true;
  }
  function setVol() { if (out) out.gain.value = on() ? vol() * 0.8 : 0; }
  window.addEventListener("prefs-change", setVol);
  // Tab hidden or window minimised: silence the town (waves, birds, engines) and let the sound chip rest.
  let wasRunning = false;
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) { wasRunning = ctx.state === "running"; if (wasRunning) ctx.suspend(); }
    else if (wasRunning) ctx.resume();
  });

  function noise(t, dur, { type = "bandpass", freq = 1000, q = 1, gain = 0.3, attack = 0.005, dest = out, sweep } = {}) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  function tone(t, freq, dur, { type = "sine", gain = 0.2, to, attack = 0.01, dest = out } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }

  // Footsteps sound different on each surface.
  const STEPS = {
    grass: t => noise(t, 0.09, { type: "highpass", freq: 2500, gain: 0.07 }),
    road: t => { noise(t, 0.05, { freq: 900, q: 2, gain: 0.12 }); tone(t, 120, 0.05, { gain: 0.06 }); },
    path: t => noise(t, 0.07, { freq: 1800, q: 1.5, gain: 0.1 }),
    sand: t => noise(t, 0.14, { type: "lowpass", freq: 1200, gain: 0.08, attack: 0.03 }),
    wood: t => { tone(t, 180, 0.08, { type: "triangle", gain: 0.12 }); noise(t, 0.04, { freq: 600, gain: 0.05 }); },
    field: t => noise(t, 0.1, { type: "lowpass", freq: 700, gain: 0.09, attack: 0.02 }),
  };

  const FX = {
    door: t => { tone(t, 1320, 0.5, { type: "triangle", gain: 0.12 }); tone(t + 0.12, 990, 0.6, { type: "triangle", gain: 0.1 }); noise(t, 0.12, { type: "lowpass", freq: 400, gain: 0.15 }); },
    doorOut: t => { noise(t, 0.1, { type: "lowpass", freq: 350, gain: 0.18 }); tone(t, 90, 0.12, { gain: 0.12 }); },
    coin: t => { tone(t, 988, 0.08, { type: "square", gain: 0.08 }); tone(t + 0.07, 1319, 0.3, { type: "square", gain: 0.08 }); },
    star: t => [784, 988, 1175, 1568].forEach((f, i) => tone(t + i * 0.07, f, 0.35, { type: "triangle", gain: 0.12 })),
    bark: t => { tone(t, 520, 0.12, { type: "sawtooth", gain: 0.12, to: 300 }); tone(t + 0.18, 560, 0.12, { type: "sawtooth", gain: 0.1, to: 320 }); },
    bump: t => { tone(t, 140, 0.12, { gain: 0.15, to: 70 }); },
    splash: t => noise(t, 0.4, { type: "lowpass", freq: 2500, sweep: 400, gain: 0.25 }),
    sleep: t => [523, 440, 349, 262].forEach((f, i) => tone(t + i * 0.25, f, 0.6, { type: "sine", gain: 0.12 })),
    tweet: t => { const f = 2600 + Math.random() * 1200; tone(t, f, 0.08, { gain: 0.05, to: f * 1.4 }); tone(t + 0.1, f * 1.1, 0.07, { gain: 0.04, to: f * 0.8 }); },
    gull: t => tone(t, 1400, 0.4, { type: "sawtooth", gain: 0.025, to: 900 }),
    moo: t => tone(t, 160, 1.0, { type: "sawtooth", gain: 0.05, to: 120, attack: 0.2 }),
    cluck: t => { for (let i = 0; i < 3; i++) tone(t + i * 0.09, 700, 0.05, { type: "square", gain: 0.03, to: 500 }); },
    horn: t => { tone(t, 392, 0.25, { type: "square", gain: 0.05 }); tone(t, 494, 0.25, { type: "square", gain: 0.04 }); },
    bell: t => { tone(t, 1760, 1.2, { gain: 0.05 }); tone(t, 2640, 0.8, { gain: 0.02 }); },
    pop: t => tone(t, 600, 0.08, { gain: 0.1, to: 1200 }),
    whoosh: t => { noise(t, 0.45, { type: "bandpass", freq: 500, q: 0.8, gain: 0.16, attack: 0.12, sweep: 2400 }); tone(t + 0.25, 1568, 0.25, { type: "triangle", gain: 0.05 }); },
    jump: t => { tone(t, 330, 0.18, { type: "triangle", gain: 0.09, to: 660 }); noise(t, 0.06, { type: "lowpass", freq: 600, gain: 0.08 }); },
    land: t => noise(t, 0.08, { type: "lowpass", freq: 500, gain: 0.12 }),
    quack: t => { for (let i = 0; i < 2; i++) { tone(t + i * 0.2, 520, 0.12, { type: "sawtooth", gain: 0.05, to: 380 }); noise(t + i * 0.2, 0.1, { type: "bandpass", freq: 900, gain: 0.05 }); } },
    sit: t => noise(t, 0.12, { type: "lowpass", freq: 300, gain: 0.12 }),
    meow: t => { tone(t, 700, 0.15, { type: "triangle", gain: 0.08, to: 1100 }); tone(t + 0.15, 1100, 0.3, { type: "triangle", gain: 0.07, to: 600 }); },
  };

  // Each person has their own little talking voice made of blips.
  function talk(pitch = 1, words = 6) {
    if (!init()) return;
    const t = ctx.currentTime + 0.01;
    for (let i = 0; i < words; i++) {
      const f = (220 + Math.random() * 140) * pitch;
      tone(t + i * 0.085, f, 0.07, { type: "triangle", gain: 0.06, to: f * (0.9 + Math.random() * 0.3) });
    }
  }

  // Looping background beds that fade in and out by place and time of day.
  function loopNoise(type, freq, q) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7;
    const g = ctx.createGain(); g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(out); s.start();
    return { g, f };
  }
  let chirpTimer = 0, crickTimer = 0;
  let rainBed = null;
  function ambience(dt, { beach = 0, park = 0, farm = 0, nightAmt = 0, road = 0, rain = 0 }) {
    if (!ctx || ctx.state !== "running") return;
    if (!waves) {
      waves = loopNoise("lowpass", 600); wind = loopNoise("bandpass", 400, 0.5); night = { t: 0 };
    }
    const now = ctx.currentTime;
    // Waves swell up and down like real surf.
    const swell = 0.5 + 0.5 * Math.sin(now * 0.9);
    waves.g.gain.setTargetAtTime(beach * (0.05 + swell * 0.1), now, 0.3);
    waves.f.frequency.setTargetAtTime(400 + swell * 500, now, 0.3);
    wind.g.gain.setTargetAtTime(0.012 + road * 0.02, now, 0.5);
    // Soft rain: a hiss plus a low patter.
    if (rain > 0.01 && !rainBed) rainBed = [loopNoise("highpass", 1800, 0.4), loopNoise("lowpass", 500, 0.6)];
    if (rainBed) { rainBed[0].g.gain.setTargetAtTime(rain * 0.05, now, 0.8); rainBed[1].g.gain.setTargetAtTime(rain * 0.04, now, 0.8); }
    // Birds by day in green places, crickets at night.
    chirpTimer -= dt; crickTimer -= dt;
    if (chirpTimer <= 0) {
      chirpTimer = 0.6 + Math.random() * 2.5;
      const t = now + 0.02;
      if (nightAmt < 0.3) {
        if (Math.random() < 0.35 + park * 0.6) FX.tweet(t);
        if (beach > 0.3 && Math.random() < 0.35) FX.gull(t);
        if (farm > 0.3 && Math.random() < 0.25) (Math.random() < 0.5 ? FX.moo : FX.cluck)(t);
      }
    }
    if (nightAmt > 0.3 && crickTimer <= 0) {
      crickTimer = 0.3 + Math.random() * 0.5;
      const t = now + 0.02, f = 4200 + Math.random() * 400;
      for (let i = 0; i < 3; i++) tone(t + i * 0.05, f, 0.03, { type: "square", gain: 0.012 * nightAmt });
    }
  }

  // A soft engine hum for your car. k is 0 (idle) to 1 (full speed); below 0 switches it off.
  let eng = null;
  function engine(k) {
    if (!ctx || ctx.state !== "running") { if (k < 0) return; if (!init()) return; }
    if (!eng) {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = "sawtooth"; o2.type = "square"; f.type = "lowpass"; f.frequency.value = 380; g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(out); o.start(); o2.start();
      eng = { o, o2, g };
    }
    const now = ctx.currentTime;
    if (k < 0 || !on()) { eng.g.gain.setTargetAtTime(0, now, 0.1); return; }
    eng.o.frequency.setTargetAtTime(48 + k * 70, now, 0.1);
    eng.o2.frequency.setTargetAtTime(24 + k * 35, now, 0.1);
    eng.g.gain.setTargetAtTime(0.05 + k * 0.05, now, 0.1);
  }

  window.TownAudio = {
    engine,
    init,
    step(surface) { if (init() && on()) (STEPS[surface] || STEPS.grass)(ctx.currentTime + 0.005); },
    play(name) { if (init() && on() && FX[name]) FX[name](ctx.currentTime + 0.01); },
    talk(pitch, words) { if (on()) talk(pitch, words); },
    ambience(dt, mix) { if (on()) ambience(dt, mix); else if (waves) { waves.g.gain.value = 0; wind.g.gain.value = 0; if (rainBed) rainBed.forEach(b => { b.g.gain.value = 0; }); } },
  };
})();
