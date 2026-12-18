// City people: never inside walls or outside the map, and walkers don't get stuck (2 game minutes).
const page = require("./_page");
module.exports = {
  page: page(), reset: page.reset,
  tests: [
    {
      name: "city people stay out of walls and keep walking (2 game minutes)",
      run: p => p.evaluate(() => {
        const M = window.MetroCity, W = M.W, npcs = M.MC.npcs, fail = [], seen = new Set();
        M.player.x = 100; M.player.z = 60;
        const hist = new Map();   // walking people: where they were 12 s ago
        let stuck = 0;
        for (let f = 0; f < 30 * 120; f++) {
          M.step(1);
          if (f % 15) continue;
          for (const n of npcs) {
            if (n.state === "swim" || n.state === "sit" || n.state === "ko" || n.state === "lie" || n.hidden || (n.model && !n.model.visible && n.state === "trip")) continue;
            const out = Math.abs(n.x) > W.LIMIT || n.z < -W.LIMIT || n.z > W.SEA_LIMIT;
            if ((out || W.hits(n.x, n.z, 0.05)) && !seen.has(n)) { seen.add(n); fail.push(`${n.name || n.type} (${n.state}) is ${out ? "outside the map" : "inside a wall"} at ${n.x.toFixed(1)},${n.z.toFixed(1)}`); }
            // Stuck = trying to walk but covering under 3 m of ground in 12 s (pacing up and down is fine).
            if (n.state === "walk") {
              const h = hist.get(n) || []; h.push([f, n.x, n.z]); hist.set(n, h);
              while (h.length && f - h[0][0] > 30 * 12) h.shift();
              let walked = 0; for (let i = 1; i < h.length; i++) walked += Math.hypot(h[i][1] - h[i - 1][1], h[i][2] - h[i - 1][2]);
              if (f - h[0][0] >= 30 * 12 - 15 && walked < 3 && !seen.has(n)) { seen.add(n); stuck++; fail.push(`${n.name || n.type} has been walking on the spot for 12 s at ${n.x.toFixed(1)},${n.z.toFixed(1)}`); }
            } else hist.delete(n);
          }
        }
        return { fail, info: `${npcs.length} people` };
      }),
    },
  ],
};
