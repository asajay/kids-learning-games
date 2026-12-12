// Lightweight confetti on a full-screen canvas. Turns itself off for people who prefer reduced motion.
(function () {
  const COLORS = ["#ff6b6b", "#4dabf7", "#9775fa", "#20c997", "#ffd43b", "#ff922b", "#f783ac"];
  let canvas, ctx, parts = [], raf = null;

  function setup() {
    if (canvas) return;
    canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "9999" });
    document.body.appendChild(canvas);
    ctx = canvas.getContext("2d");
    const size = () => { canvas.width = innerWidth * devicePixelRatio; canvas.height = innerHeight * devicePixelRatio; };
    size();
    addEventListener("resize", size);
  }

  function spawn(n, x, y, spread, power) {
    const d = devicePixelRatio;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * spread;
      const v = (power * (0.5 + Math.random() * 0.7)) * d;
      parts.push({
        x: x * d, y: y * d, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        w: (6 + Math.random() * 6) * d, h: (8 + Math.random() * 8) * d,
        r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
        c: COLORS[(Math.random() * COLORS.length) | 0], life: 0, shape: Math.random() < 0.3 ? "circle" : "rect",
      });
    }
    if (!raf) raf = requestAnimationFrame(frame);
  }

  function frame() {
    const d = devicePixelRatio;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    parts = parts.filter(p => p.y < canvas.height + 40 * d && p.life < 400);
    for (const p of parts) {
      p.life++;
      p.vy += 0.25 * d; p.vx *= 0.99; p.vy *= 0.99;
      p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      if (p.shape === "circle") { ctx.beginPath(); ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.life / 8)));
      ctx.restore();
    }
    raf = parts.length ? requestAnimationFrame(frame) : (ctx.clearRect(0, 0, canvas.width, canvas.height), null);
  }

  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches ||
    (window.BrainPrefs && !window.BrainPrefs.get("confetti"));

  window.BrainConfetti = {
    // Small pop from the middle, for level ups and great answers.
    small() { if (calm()) return; setup(); spawn(40, innerWidth / 2, innerHeight * 0.45, 1.6, 14); },
    // Big party from both bottom corners and the top, for a new personal best.
    big() {
      if (calm()) return;
      setup();
      const go = () => {
        spawn(70, 0, innerHeight, 1.2, 22);
        spawn(70, innerWidth, innerHeight, 1.2, 22);
        // Tilt the corner bursts inwards.
        parts.slice(-140).forEach((p, i) => { p.vx = Math.abs(p.vx) * (i < 70 ? 1 : -1) + (i < 70 ? 4 : -4); });
      };
      go(); setTimeout(go, 500); setTimeout(() => spawn(90, innerWidth / 2, -20, Math.PI * 2, 6), 900);
    },
  };
})();
