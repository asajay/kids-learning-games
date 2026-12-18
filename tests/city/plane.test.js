// The Sunny Air plane: flies its loop without hitting buildings, never spins on the spot, waits or goes around
// when you block the runway, and never rolls through you.
const page = require("./_page");
// In the page: run the plane for up to `secs` game seconds, checking turning and (optionally) buildings.
function flyCheck({ secs, solids, stopAtStand, onFrame }) {
  const M = window.MetroCity, W = M.W, FP = W.flightPath.FP, THREE = M.MC.THREE, fail = [];
  const wrap = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
  const v = new THREE.Vector3();
  let p = M.plane(), prevYaw = p.yaw, prevS = p.s, turned = 0, worst = 0, worstAt = null, frames = 0, hit = new Set(), arrived = false;
  for (let i = 0; i < secs * 30; i++) {
    M.step(1); frames++; p = M.plane();
    if (onFrame) onFrame(i, p, fail);
    const d = Math.abs(wrap(p.yaw - prevYaw)); turned += d;
    // Never turn faster than the path bends (curvature x distance moved). Go-arounds fly straight.
    const ds = Math.abs(p.s - prevS), k = Math.max(Math.abs(FP.K[Math.min(FP.L - 1, Math.floor(prevS))] || 0), Math.abs(FP.K[Math.min(FP.L - 1, Math.floor(p.s))] || 0));
    if (!p.ga && ds < 50) { const ex = d - k * ds - 2e-3; if (ex > worst) { worst = ex; worstAt = prevS.toFixed(1) + " -> " + p.s.toFixed(1); } }
    prevYaw = p.yaw; prevS = p.s;
    if (solids && i % 15 === 0) {
      p.g.updateMatrixWorld(true);
      const near = W.solids.filter(s => Math.abs(s.x - p.pos.x) < 30 + s.w / 2 && Math.abs(s.z - p.pos.z) < 30 + s.d / 2);
      if (near.length) p.g.traverse(o => {
        if (!o.isMesh) return;
        const pos = o.geometry.attributes.position;
        for (let j = 0; j < pos.count; j += 2) {
          v.fromBufferAttribute(pos, j).applyMatrix4(o.matrixWorld);
          for (const s of near) if (Math.abs(v.x - s.x) < s.w / 2 && Math.abs(v.z - s.z) < s.d / 2 && v.y > s.y0 && v.y < s.y0 + s.h) hit.add(`${s.tag} at s=${p.s.toFixed(0)}`);
        }
      });
    }
    if (stopAtStand && i > 60 && p.s === 0 && p.hold > 0) { arrived = true; break; }
  }
  if (worst > 0) fail.push(`plane turned faster than its path (spinning): ${worst.toFixed(2)} rad too much at s ${worstAt}`);
  for (const h of [...hit].slice(0, 6)) fail.push("plane touched " + h);
  return { fail, turned, arrived, frames };
}
module.exports = {
  page: page(), reset: page.reset,
  tests: [
    {
      name: "a whole flight: no buildings touched, no spinning, back at the hold point",
      run: p => p.evaluate(fc => {
        const M = window.MetroCity, check = new Function("return " + fc)();
        M.player.x = 100; M.player.z = 60;   // well away from the runway
        M.planeSet(0, 0, 0); M.step(1);
        const r = check({ secs: 420, solids: true, stopAtStand: true });
        if (!r.arrived) r.fail.push("plane didn't get back to the hold point within 7 minutes");
        // The loop is one circle of the airport plus two U-turns: exactly 4 pi of turning.
        if (Math.abs(r.turned - 4 * Math.PI) > 0.05) r.fail.push(`plane turned ${(r.turned / Math.PI).toFixed(2)} pi in one loop (should be 4 pi)`);
        return { fail: r.fail, info: `${(r.frames / 30).toFixed(0)} s flight` };
      }, flyCheck.toString()),
    },
    {
      name: "arriving at the hold point from any speed doesn't spin the plane",
      run: p => p.evaluate(fc => {
        const M = window.MetroCity, FP = M.W.flightPath.FP, check = new Function("return " + fc)(), fail = [];
        for (const [back, v] of [[60, 5], [20, 4], [5, 2], [1.2, 0.8], [1.2, 4], [0.5, 6]]) {
          M.planeSet(FP.L - back, 0, v); M.step(1);
          // How much the path itself still turns from here to the hold point (part of the last U-turn, or none).
          const s0 = M.plane().s, i0 = Math.floor(s0), psi0 = FP.PSI[i0] + (FP.PSI[Math.min(i0 + 1, FP.L - 1)] - FP.PSI[i0]) * (s0 - i0);
          const turn = Math.abs(FP.PSI[FP.L - 1] - psi0);
          const r = check({ secs: 60, stopAtStand: true });
          if (!r.arrived) fail.push(`from ${back} m out at ${v} m/s: never arrived`);
          if (Math.abs(r.turned - turn) > 0.05) fail.push(`from ${back} m out at ${v} m/s: turned ${(r.turned / Math.PI).toFixed(2)} pi (the path only turns ${(turn / Math.PI).toFixed(2)} pi)`);
          fail.push(...r.fail.map(m => `from ${back} m out: ${m}`));
        }
        return { fail };
      }, flyCheck.toString()),
    },
    {
      name: "standing on the runway: the landing plane goes around, comes back and never touches you",
      run: p => p.evaluate(fc => {
        const M = window.MetroCity, W = M.W, pl = M.player, mk = M.planeMarks, check = new Function("return " + fc)();
        Object.assign(pl, { x: 0, z: W.RW, y: 0, mode: "walk" });
        const g0 = M.plane().goArounds;
        M.planeSet(mk.FIN + 50, 0);
        const r = check({ secs: 600, stopAtStand: true, onFrame: (i, p, fail) => {
          if (i === 30 * 20) { pl.x = 100; pl.z = 60; }   // walk off after 20 s
          if (i < 30 * 20 && p.pos.y < 3 && M.MC.planeFoot(p.g.position.x, p.g.position.z, p.yaw, pl.x, pl.z, 0.4) && !fail.touched) { fail.touched = 1; fail.push("the plane touched you on the runway"); }
        } });
        if (M.plane().goArounds <= g0) r.fail.push("the plane didn't go around");
        if (!r.arrived) r.fail.push("the plane didn't come back to the hold point after going around");
        return { fail: r.fail };
      }, flyCheck.toString()),
    },
    {
      name: "a car on the runway: take-off is stopped short, then the plane taxis back",
      run: p => p.evaluate(fc => {
        const M = window.MetroCity, W = M.W, pl = M.player, check = new Function("return " + fc)();
        Object.assign(pl, { x: 80, z: W.RW, y: 0, mode: "walk" });
        M.planeSet(120, 0, 25);
        let rto = false, minGap = Infinity;
        const r = check({ secs: 600, stopAtStand: true, onFrame: (i, p, fail) => {
          rto = rto || p.rto;
          if (i < 30 * 15) { if (M.MC.planeFoot(p.g.position.x, p.g.position.z, p.yaw, pl.x, pl.z, 0.4) && !fail.touched) { fail.touched = 1; fail.push("the plane rolled into you"); } }
          if (i === 30 * 15) { pl.x = 100; pl.z = 60; }
        } });
        if (!rto) r.fail.push("take-off was not rejected");
        if (!r.arrived) r.fail.push("the plane didn't get back to the hold point");
        return { fail: r.fail };
      }, flyCheck.toString()),
    },
  ],
};
