// Sunny Town (kid town, ages 3-14): borders, gates, traffic and swimming.
// Logic runs through SunnyTown.step(n) (30 updates a second), so a test can run minutes of game time quickly.
module.exports = {
  page: {
    url: "world/sunny-town/index.html",
    storage: { age: "9-11", nickname: "tester", "town:gfx": "low", "town:view": "2d", "town:toured:tester": "1" },
    ready: () => window.SunnyTown && window.SunnyTown.step,
  },
  // Before each test: on foot, standing still, no keys held.
  reset: () => {
    const S = window.SunnyTown, p = S.player;
    for (const k in S.keys) S.keys[k] = false;
    if (p.inCar) p.inCar = false;
    Object.assign(p, { carV: 0, swimming: false, jump: 0, jumpZ: 0, kx: 0, ky: 0, sit: null, ride: null });
  },
  tests: [
    {
      name: "walking into every edge of town never leaves the map",
      run: page => page.evaluate(() => {
        const S = window.SunnyTown, { T, W, H, TILES } = S, p = S.player, fail = [];
        const free = new Set([TILES.G, TILES.PATH, TILES.SAND, TILES.FLOWER, TILES.FIELD, TILES.ROAD, TILES.CROSS]);
        const DIRS = { up: ["arrowup"], down: ["arrowdown"], left: ["arrowleft"], right: ["arrowright"],
          "up-left": ["arrowup", "arrowleft"], "up-right": ["arrowup", "arrowright"], "down-left": ["arrowdown", "arrowleft"], "down-right": ["arrowdown", "arrowright"] };
        const starts = [];
        // Every 3rd tile along each edge, 2 tiles in, walking straight out and diagonally out.
        for (let x = 1; x < W - 1; x += 3) { starts.push([x, 2, ["up", "up-left", "up-right"]]); starts.push([x, H - 3, ["down", "down-left", "down-right"]]); }
        for (let y = 1; y < H - 1; y += 3) { starts.push([2, y, ["left", "up-left", "down-left"]]); starts.push([W - 3, y, ["right", "up-right", "down-right"]]); }
        let runs = 0;
        for (const [tx, ty, dirs] of starts) {
          if (!free.has(S.at(tx, ty))) continue;
          for (const d of dirs) {
            p.x = tx * T + T / 2; p.y = ty * T + T / 2; p.swimming = false;
            for (const k in S.keys) S.keys[k] = false;
            for (const k of DIRS[d]) S.keys[k] = true;
            S.keys.shift = true;   // running
            for (let i = 0; i < 120; i++) {
              S.step(1);
              if (p.x < 0 || p.y < 0 || p.x > W * T || p.y > H * T) { fail.push(`left the map walking ${d} from tile ${tx},${ty}: now ${p.x.toFixed(0)},${p.y.toFixed(0)}`); break; }
            }
            runs++;
            const v = S.at(Math.floor(p.x / T), Math.floor(p.y / T));
            if (v === TILES.BUILD || v === TILES.TREE) fail.push(`ended inside a ${v === TILES.BUILD ? "building" : "tree"} walking ${d} from tile ${tx},${ty}`);
          }
        }
        for (const k in S.keys) S.keys[k] = false;
        return { fail, info: `${runs} walks` };
      }),
    },
    {
      name: "driving your car at every gate and the beach stays in town",
      run: page => page.evaluate(() => {
        const S = window.SunnyTown, { T, W, H, TILES } = S, p = S.player, fail = [];
        S.save.owned = Object.assign({}, S.save.owned, { "ride-car": true });
        const runs = [];
        // Along every road row (west and east gates) and down/up every road column (north gate, beach road).
        for (const r of S.ROAD_ROWS) { runs.push([6 * T, (r + 1) * T, "arrowleft"]); runs.push([(W - 6) * T, (r + 1) * T, "arrowright"]); }
        for (const c of S.ROAD_COLS) { runs.push([(c + 1) * T, 5 * T, "arrowup"]); runs.push([(c + 1) * T, (S.ROAD_ROWS[S.ROAD_ROWS.length - 1] + 3) * T, "arrowdown"]); }
        let drove = 0;
        for (const [x, y, key] of runs) {
          for (const k in S.keys) S.keys[k] = false;
          p.inCar = false; p.x = x; p.y = y; p.carV = 0;
          S.toggleCar();
          if (!p.inCar) { fail.push(`could not get in the car at ${x / T},${y / T}`); continue; }
          S.keys[key] = true;
          const sx = p.x, sy = p.y;
          for (let i = 0; i < 30 * 8; i++) {
            S.step(1);
            const v = S.at(Math.floor(p.x / T), Math.floor(p.y / T));
            if (p.x < T * 0.5 || p.y < T * 0.5 || p.x > (W - 0.5) * T || p.y > (H - 0.5) * T) { fail.push(`car drove out of town (${key} from ${x / T},${y / T}): ${(p.x / T).toFixed(1)},${(p.y / T).toFixed(1)}`); break; }
            if (v === TILES.WATER || v === TILES.BUILD || v === TILES.TREE) { fail.push(`car drove into ${v === TILES.WATER ? "water" : "a building or tree"} (${key} from ${x / T},${y / T})`); break; }
          }
          if (Math.hypot(p.x - sx, p.y - sy) > T) drove++;
          S.keys[key] = false;
        }
        if (drove < runs.length / 2) fail.push(`the car hardly moved: only ${drove} of ${runs.length} drives went anywhere (test is not testing)`);
        for (const k in S.keys) S.keys[k] = false;
        return { fail, info: `${runs.length} drives` };
      }),
    },
    {
      name: "traffic never leaves town, never drives through itself and never jams (10 game minutes)",
      run: page => page.evaluate(() => {
        const S = window.SunnyTown, { T, W, H, CAR_L, CAR_W } = S, fail = [];
        S.player.x = 2 * T; S.player.y = 2 * T;   // out of the way
        const len = c => c.bus ? CAR_L * 1.35 : CAR_L;
        function corners(c) {
          const [x, y] = S.carXY(c), a = S.carAngle(c), l = len(c) / 2 - 2, w = CAR_W / 2 - 2, ca = Math.cos(a), sa = Math.sin(a);
          return [[l, w], [l, -w], [-l, -w], [-l, w]].map(([u, v]) => [x + u * ca - v * sa, y + u * sa + v * ca]);
        }
        function overlap(A, B) {
          for (const P of [A, B]) for (let i = 0; i < 4; i++) {
            const [x0, y0] = P[i], [x1, y1] = P[(i + 1) % 4], nx = y0 - y1, ny = x1 - x0;
            const pa = A.map(q => q[0] * nx + q[1] * ny), pb = B.map(q => q[0] * nx + q[1] * ny);
            if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
          }
          return true;
        }
        const seen = new Set();
        // Distance each car drives (they loop and U-turn, so where they end up says little).
        let moved = 0; const driven = S.cars.map(() => 0), last = S.cars.map(c => S.carXY(c)), still = S.cars.map(() => 0), worst = S.cars.map(() => 0);
        for (let f = 0; f < 30 * 600; f++) {
          S.step(1);
          if (f % 3) continue;
          const boxes = S.cars.map(corners);
          S.cars.forEach((c, i) => { const xy = S.carXY(c), d = Math.hypot(xy[0] - last[i][0], xy[1] - last[i][1]); if (d < T * 3) driven[i] += d; still[i] = d < 1 ? still[i] + 0.1 : 0; worst[i] = Math.max(worst[i], still[i]); last[i] = xy; });
          S.cars.forEach((c, i) => {
            const [x, y] = S.carXY(c);
            if (x < 0 || y < 0 || x > W * T || y > H * T) { const k = "out" + i; if (!seen.has(k)) { seen.add(k); fail.push(`car ${i} left town at ${(x / T).toFixed(1)},${(y / T).toFixed(1)} (game time ${(f / 30).toFixed(0)} s)`); } }
            for (let j = i + 1; j < S.cars.length; j++) if (overlap(boxes[i], boxes[j])) { const k = i + "-" + j; if (!seen.has(k)) { seen.add(k); fail.push(`cars ${i} and ${j} overlap at ${(x / T).toFixed(1)},${(y / T).toFixed(1)} (game time ${(f / 30).toFixed(0)} s)`); } }
          });
        }
        driven.forEach(d => { if (d > T * 10) moved++; });
        if (moved < S.cars.length * 0.8) fail.push(`only ${moved} of ${S.cars.length} cars drove 10 tiles in 10 minutes (traffic is stuck)`);
        // A red light is about 20 s; a car standing a minute is in a jam.
        const longest = Math.max(...worst);
        if (longest > 60) fail.push(`traffic jam: a car stood still ${longest.toFixed(0)} s`);
        if (longest > 60) S.cars.forEach((c, i) => { if (worst[i] > 60) { const [x, y] = S.carXY(c); fail.push(`  stuck: car ${i}${c.bus ? " (bus)" : ""} ${c.axis} dir ${c.dir} at ${(x / T).toFixed(1)},${(y / T).toFixed(1)}, stood ${worst[i].toFixed(0)} s${c.turn ? ", mid U-turn" : ""}, light ${S.lightFor(c.axis)}`); } });
        return { fail, info: `${S.cars.length} cars, ${moved} drove 10+ tiles, longest stop ${longest.toFixed(0)} s` };
      }),
    },
    {
      // A car passing the beach-road junction used to clip the nose of a car making its U-turn at the bottom of the side road.
      // The turn stops for anyone walking into it; the passing car only waited if the turning car's middle was close to its
      // lane, drove on, and the turn then swung its nose into it. Now the whole space a turn sweeps is kept clear.
      name: "a car passing the beach-road junction never clips a car making its U-turn",
      run: page => page.evaluate(() => {
        const S = window.SunnyTown, { T, CAR_L, CAR_W } = S, fail = [];
        const len = c => c.bus ? CAR_L * 1.35 : CAR_L;
        const corners = c => { const [x, y] = S.carXY(c), a = S.carAngle(c), l = len(c) / 2 - 2, w = CAR_W / 2 - 2, ca = Math.cos(a), sa = Math.sin(a); return [[l, w], [l, -w], [-l, -w], [-l, w]].map(([u, v]) => [x + u * ca - v * sa, y + u * sa + v * ca]); };
        const overlap = (A, B) => { for (const P of [A, B]) for (let i = 0; i < 4; i++) { const [x0, y0] = P[i], [x1, y1] = P[(i + 1) % 4], nx = y0 - y1, ny = x1 - x0; const pa = A.map(q => q[0] * nx + q[1] * ny), pb = B.map(q => q[0] * nx + q[1] * ny); if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false; } return true; };
        const all = S.cars.splice(0), save = all.map(c => ({ ...c, turn: c.turn && { ...c.turn } }));
        S.player.x = 2 * T; S.player.y = 2 * T;
        const npcs = S.NPCS.map(n => [n.x, n.y]); S.NPCS.forEach(n => { n.x = n.tx = 2 * T; n.y = n.ty = 4 * T; n.wait = 99; });
        const last = S.ROAD_ROWS[S.ROAD_ROWS.length - 1];
        let runs = 0, passed = 0;
        try {
          for (let phase = 0; phase < 10; phase++) for (const col of S.ROAD_COLS) for (const gap of [1.6, 2.0, 2.4, 2.8, 3.2, 3.6, 4.0, 4.5]) {
            S.cars.length = 0; S.step(17);   // move the traffic lights on a bit, so cars meet on green and on red
            const down = { ...all.find(c => c.axis === "v" && c.dir > 0), lane: (col + 1.5) * T, pos: (last - 2.2) * T, v: 80, turn: null };
            const cross = { ...all.find(c => c.axis === "h" && c.dir > 0 && !c.bus), lane: (last + 0.5) * T, pos: (col + 1 - gap) * T, v: 110, turn: null };
            S.cars.length = 0; S.cars.push(down, cross);
            let hit = false, turned = false, walkT = 0;
            const walker = S.NPCS.find(n => !n.dog);
            for (let f = 0; f < 30 * 30 && !hit; f++) {
              S.step(1);
              // Someone steps into the turning space just as the turn starts, waits, then walks off.
              if (down.turn && !turned) { turned = true; walkT = 45; }
              if (walkT > 0) { const [x, y] = S.carXY(down); walker.x = walker.tx = x + 0.6 * T; walker.y = walker.ty = y - 0.5 * T; if (--walkT === 0) { walker.x = walker.tx = 2 * T; walker.y = walker.ty = 4 * T; } }
              if (turned && !down.turn && S.carXY(cross)[0] > (col + 3) * T) break;
              if (overlap(corners(down), corners(cross))) { hit = true; fail.push(`col ${col}, cross car ${gap} tiles back: cars touch at ${(S.carXY(cross)[0] / T).toFixed(1)},${(S.carXY(cross)[1] / T).toFixed(1)} (turn ${down.turn ? down.turn.s.toFixed(2) : "done"})`); }
            }
            runs++;
            if (!turned) fail.push(`col ${col}: the car never made its U-turn (test is not testing)`);
            if (S.carXY(cross)[0] > (col + 3) * T) passed++;
          }
        } finally { S.cars.length = 0; S.cars.push(...save); S.NPCS.forEach((n, i) => { n.x = n.tx = npcs[i][0]; n.y = n.ty = npcs[i][1]; n.wait = 1; }); }
        if (passed < runs) fail.push(`the passing car got through only ${passed} of ${runs} times`);
        return { fail: fail.slice(0, 8), info: `${runs} meetings` };
      }),
    },
    {
      name: "swimming in the sea stays inside the buoy ropes",
      run: page => page.evaluate(() => {
        const S = window.SunnyTown, { T, W, H } = S, p = S.player, fail = [];
        const keysets = [["arrowdown"], ["arrowleft"], ["arrowright"], ["arrowdown", "arrowleft"], ["arrowdown", "arrowright"]];
        let swam = 0;
        for (let x = 3; x < W - 3; x += 6) for (const ks of keysets) {
          for (const k in S.keys) S.keys[k] = false;
          p.x = x * T + T / 2; p.y = 41.5 * T;   // on the beach
          for (const k of ["arrowdown"]) S.keys[k] = true;
          S.step(60);   // walk into the sea
          for (const k in S.keys) S.keys[k] = false;
          for (const k of ks) S.keys[k] = true;
          for (let i = 0; i < 30 * 6; i++) {
            S.step(1);
            if (p.swimming) swam++;
            if (p.y >= 46 * T - 4 || p.x < T || p.x > (W - 1) * T || p.y > H * T) { fail.push(`swam past the ropes from x ${x}: now ${(p.x / T).toFixed(2)},${(p.y / T).toFixed(2)}`); break; }
          }
        }
        for (const k in S.keys) S.keys[k] = false;
        if (!swam) fail.push("never got into the water (test is not testing)");
        for (const sw of S.SWIMMERS) if (sw.y >= 46 * T || sw.x < 0 || sw.x > W * T) fail.push(`a town swimmer is past the ropes at ${(sw.x / T).toFixed(1)},${(sw.y / T).toFixed(1)}`);
        return { fail };
      }),
    },
    {
      name: "town people never stand inside buildings or trees",
      run: page => page.evaluate(() => {
        const S = window.SunnyTown, { T, W, H, TILES } = S, fail = [], seen = new Set();
        S.player.x = 2 * T; S.player.y = 2 * T;
        for (let f = 0; f < 30 * 60; f++) {
          S.step(1);
          if (f % 15) continue;
          S.NPCS.forEach((n, i) => {
            const v = S.at(Math.floor(n.x / T), Math.floor(n.y / T));
            const bad = n.x < 0 || n.y < 0 || n.x > W * T || n.y > H * T ? "outside the map" : v === TILES.BUILD ? "inside a building" : v === TILES.TREE ? "inside a tree" : null;
            if (bad && !n.inside && !seen.has(i)) { seen.add(i); fail.push(`${n.name || "person " + i} is ${bad} at ${(n.x / T).toFixed(1)},${(n.y / T).toFixed(1)}`); }
          });
        }
        return { fail, info: `${S.NPCS.length} people` };
      }),
    },
  ],
};
