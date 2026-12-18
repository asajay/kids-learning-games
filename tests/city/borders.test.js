// Nobody gets out of the city: walking, running and driving every kind of vehicle into the map border and the
// airport wall (only way through is the gate).
const page = require("./_page");
module.exports = {
  page: page(), reset: page.reset,
  tests: [
    {
      name: "walking and running into the map border stops at the border",
      run: p => p.evaluate(() => {
        const M = window.MetroCity, W = M.W, pl = M.player, fail = [], L = W.LIMIT, S = W.SEA_LIMIT;
        let runs = 0;
        const edges = [["north", 0, -1], ["east", 1, 0], ["west", -1, 0], ["south (sea)", 0, 1]];
        for (const [name, ex, ez] of edges) for (let u = -230; u <= 230; u += 20) {
          const x = ex ? ex * (L - 6) : u, z = ez ? (ez > 0 ? S - 6 : -L + 6) : u;
          if (W.hits(x, z, 0.5)) continue;
          for (const skew of [0, 0.5, -0.5]) {
            M.keys.clear(); Object.assign(pl, { x, z, y: W.ground(x, z), vy: 0, onGround: true, mode: "walk", headYaw: 0, fling: null });
            pl.yaw = Math.atan2(ex, ez) + skew;
            M.keys.add("w"); M.keys.add("shift");
            M.step(30 * 4);
            runs++;
            if (Math.abs(pl.x) > L || pl.z < -L || pl.z > S) fail.push(`went past the ${name} border from ${x.toFixed(0)},${z.toFixed(0)}: now ${pl.x.toFixed(1)},${pl.z.toFixed(1)}`);
          }
        }
        M.keys.clear();
        return { fail, info: `${runs} runs` };
      }),
    },
    {
      name: "driving car, sports car, motorbike and bicycle into the map border stops at the border",
      run: p => p.evaluate(() => {
        const M = window.MetroCity, W = M.W, pl = M.player, fail = [], L = W.LIMIT, S = W.SEA_LIMIT;
        const kinds = ["sedan", "sports", "motorbike", "cycle"], rides = kinds.map(k => M.vehicles.find(v => !v.traffic && v.kind === k));
        let runs = 0, moved = 0;
        for (const v of rides) {
          if (!v) { fail.push("no free vehicle of a kind to test"); continue; }
          for (const [name, ex, ez] of [["north", 0, -1], ["east", 1, 0], ["west", -1, 0], ["south (sea)", 0, 1]]) for (let u = -200; u <= 200; u += 50) {
            const x = ex ? ex * (L - 25) : u, z = ez ? (ez > 0 ? S - 25 : -L + 25) : u;
            if (W.hits(x, z, 2)) continue;
            if (M.player.vehicle) M.exit();
            M.keys.clear(); M.player.vehicle = null;
            Object.assign(v, { x, z, y: W.ground(x, z), yaw: Math.atan2(ex, ez) + 0.3, speed: 0, vy: 0, onGround: true, parked: false });
            pl.x = x; pl.z = z; M.enter(v);
            if (pl.vehicle !== v) continue;
            M.keys.add("w");
            for (let i = 0; i < 30 * 8; i++) {
              M.step(1);
              if (Math.abs(v.x) > L || v.z < -L || v.z > S) { fail.push(`${v.kind} went past the ${name} border from ${x},${z}: now ${v.x.toFixed(1)},${v.z.toFixed(1)}`); break; }
            }
            runs++; if (Math.hypot(v.x - x, v.z - z) > 8) moved++;
            M.keys.clear(); v.speed = 0; M.exit(); pl.vehicle = null;
          }
        }
        if (moved < runs / 2) fail.push(`vehicles hardly moved (${moved} of ${runs}): the test is not testing`);
        return { fail, info: `${runs} drives` };
      }),
    },
    {
      name: "the airport wall can only be crossed at the gate",
      run: p => p.evaluate(() => {
        const M = window.MetroCity, W = M.W, pl = M.player, fail = [], AZ = W.AIRPORT_WALL_Z, G = W.GATE;
        const gx0 = Math.min(...G.lanes.flat()) - 3, gx1 = Math.max(...G.lanes.flat()) + 3;
        let runs = 0;
        for (let x = -244; x <= 244; x += 8) {
          if (x > gx0 && x < gx1) continue;
          const z = AZ + 6;
          if (W.hits(x, z, 0.5)) continue;
          M.keys.clear(); Object.assign(pl, { x, z, y: W.ground(x, z), vy: 0, onGround: true, mode: "walk", headYaw: 0, yaw: Math.PI });   // facing north (-z)
          M.keys.add("w"); M.keys.add("shift");
          M.step(30 * 3);
          runs++;
          if (pl.z < AZ) fail.push(`walked through the airport wall at x ${x}: now z ${pl.z.toFixed(1)}`);
        }
        M.keys.clear();
        return { fail, info: `${runs} walks` };
      }),
    },
  ],
};
