// Crashes never trap anyone: after you drive or walk into a vehicle you can always get away, cars put inside each
// other get pushed apart, and city traffic doesn't stay jammed.
const page = require("./_page");
// In the page: a flat, open spot with nothing within `r` metres (no walls, water, traffic or people).
function openSpot(r) {
  const M = window.MetroCity, W = M.W;
  for (let z = -120; z <= 200; z += 6) for (let x = -230; x <= 230; x += 6) {
    let ok = !W.hits(x, z, r * 0.5);
    for (let a = 0; ok && a < 6.28; a += 0.5) for (let d = 3; ok && d <= r; d += 3) {
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (W.hits(px, pz, 1.2) || Math.abs(W.ground(px, pz) - W.ground(x, z)) > 0.05 || W.water(px, pz) !== null) ok = false;
    }
    if (!ok) continue;
    if (M.vehicles.some(v => Math.hypot(v.x - x, v.z - z) < r + 4)) continue;
    if ((M.MC.npcs || []).some(n => Math.hypot(n.x - x, n.z - z) < r + 5)) continue;
    return [x, z];
  }
  return null;
}
const setup = `var openSpot = ${openSpot.toString()};
  var M = window.MetroCity, W = M.W, pl = M.player;
  var free = k => M.vehicles.find(v => !v.traffic && v.kind === k && v !== pl.vehicle);
  var place = (v, x, z, yaw) => Object.assign(v, { x, z, y: W.ground(x, z), yaw, speed: 0, vy: 0, onGround: true, parked: true });
  var ride = (v, x, z, yaw) => { if (pl.vehicle) { pl.vehicle.speed = 0; M.exit(); pl.vehicle = null; } place(v, x, z, yaw); v.parked = false; pl.x = x; pl.z = z; M.enter(v); return pl.vehicle === v; };
  var hold = (keys, secs) => { M.keys.clear(); for (const k of keys) M.keys.add(k); M.step(Math.round(secs * 30)); M.keys.clear(); };`;
module.exports = {
  page: page(), reset: page.reset,
  tests: [
    {
      name: "after driving into a car or bike from any side you can always back away",
      run: p => p.evaluate(setup => {
        eval(setup);
        const fail = [], spot = openSpot(18);
        if (!spot) return { fail: ["no open spot found for the crash test"] };
        const [cx, cz] = spot;
        let runs = 0;
        for (const dk of ["sedan", "suv", "motorbike", "cycle"]) for (const tk of ["sedan", "motorbike"]) for (const ang of [0, 45, 90, 135, 180]) {
          const me = free(dk), them = M.vehicles.find(v => !v.traffic && v.kind === tk && v !== me);
          if (!me || !them) { fail.push(`no free ${dk} or ${tk}`); continue; }
          place(them, cx, cz, (ang * Math.PI) / 180);
          // Start 12 m away, aimed at its middle.
          const a = 0.7 * runs, sx = cx + Math.sin(a) * 12, sz = cz + Math.cos(a) * 12, yaw = Math.atan2(cx - sx, cz - sz);
          if (!ride(me, sx, sz, yaw)) { fail.push(`couldn't get on the ${dk}`); continue; }
          // Crash, checking the two never drive deep into each other on the way.
          M.keys.clear(); M.keys.add("w");
          let closest = Infinity;
          for (let i = 0; i < 105; i++) { M.step(1); closest = Math.min(closest, Math.hypot(me.x - them.x, me.z - them.z)); }
          M.keys.clear();
          const minGap = (me.def.bike ? 0.45 : 0.98) + (them.def.bike ? 0.45 : 0.98) - 0.35;   // side by side, minus a scrape
          if (closest < minGap) fail.push(`${dk} drove into the ${tk} (parked at ${ang} degrees): middles ${closest.toFixed(2)} m apart`);
          const hx = me.x, hz = me.z;
          hold(["s"], 4);     // back away
          const got = Math.hypot(me.x - hx, me.z - hz);
          if (got < 2) fail.push(`${dk} into ${tk} (parked at ${ang} degrees): stuck after the crash, backed only ${got.toFixed(2)} m`);
          runs++;
          me.speed = 0; M.exit(); pl.vehicle = null;
          place(them, them.x + 500, them.z, 0); them.x -= 500;   // leave it where it was pushed (no-op)
        }
        return { fail, info: `${runs} crashes` };
      }, setup),
    },
    {
      name: "two vehicles put inside each other get pushed apart and you can drive off",
      run: p => p.evaluate(setup => {
        eval(setup);
        const fail = [], spot = openSpot(20);
        if (!spot) return { fail: ["no open spot found"] };
        const [cx, cz] = spot;
        for (const dk of ["sedan", "motorbike"]) for (const [ox, rot] of [[0.5, 0], [1.0, 1.57], [0.2, 3.14]]) {
          const me = free(dk), them = M.vehicles.find(v => !v.traffic && v.kind === "sedan" && v !== me);
          place(them, cx, cz, 0.3);
          if (!ride(me, cx + ox, cz, 0.3 + rot)) { fail.push("couldn't get on " + dk); continue; }
          M.step(30 * 3);
          const d0 = Math.hypot(me.x - them.x, me.z - them.z);
          // Some way out must work: forward, back, or forward steering either way (they can be touching
          // corner to corner, so straight ahead may be truly blocked).
          let got = 0;
          for (const keys of [["w"], ["s"], ["w", "a"], ["w", "d"]]) {
            const hx = me.x, hz = me.z;
            hold(keys, 3); me.speed = 0;
            got = Math.max(got, Math.hypot(me.x - hx, me.z - hz));
            if (got >= 2) break;
          }
          if (got < 2) fail.push(`${dk} put inside a car (offset ${ox} m, turned ${rot}): no way out, moved at most ${got.toFixed(2)} m (apart ${d0.toFixed(2)} m)`);
          me.speed = 0; M.exit(); pl.vehicle = null;
        }
        return { fail };
      }, setup),
    },
    {
      name: "walking into a parked car, you can always walk away",
      run: p => p.evaluate(setup => {
        eval(setup);
        const fail = [], spot = openSpot(14);
        if (!spot) return { fail: ["no open spot found"] };
        const [cx, cz] = spot, car = free("sedan");
        place(car, cx, cz, 0);
        for (let a = 0; a < 6.28; a += 0.5) {
          const sx = cx + Math.sin(a) * 6, sz = cz + Math.cos(a) * 6;
          Object.assign(pl, { x: sx, z: sz, y: W.ground(sx, sz), mode: "walk", vy: 0, onGround: true, headYaw: 0, yaw: Math.atan2(cx - sx, cz - sz) });
          hold(["w"], 3);
          const hx = pl.x, hz = pl.z;
          pl.yaw += Math.PI; pl.headYaw = 0;
          hold(["w"], 2);
          const got = Math.hypot(pl.x - hx, pl.z - hz);
          if (got < 2) fail.push(`walked into the car from angle ${a.toFixed(1)}: then stuck, walked only ${got.toFixed(2)} m away`);
        }
        return { fail };
      }, setup),
    },
    {
      name: "city traffic keeps moving and stays in the city (3 game minutes)",
      run: p => p.evaluate(() => {
        const M = window.MetroCity, W = M.W, fail = [], cars = M.trafficCars;
        M.player.x = 100; M.player.z = 60;
        let maxStall = 0, worst = null, out = new Set(), overlapT = new Map(), seen = new Set();
        const start = cars.map(c => [c.x, c.z]);
        for (let f = 0; f < 30 * 180; f++) {
          M.step(1);
          for (const c of cars) {
            if ((c.stallT || 0) > maxStall) { maxStall = c.stallT; worst = c; }
            if (Math.abs(c.x) > W.LIMIT || c.z < -W.LIMIT || c.z > W.SEA_LIMIT) out.add(c.kind + " at " + c.x.toFixed(0) + "," + c.z.toFixed(0));
          }
          if (f % 5) continue;
          for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
            const a = cars[i], b = cars[j], k = a.id + "-" + b.id, close = Math.hypot(a.x - b.x, a.z - b.z) < 1.0;
            const t = close ? (overlapT.get(k) || 0) + 5 / 30 : 0; overlapT.set(k, t);
            if (t > 3 && !seen.has(k)) { seen.add(k); fail.push(`two traffic vehicles (${a.kind}, ${b.kind}) stuck inside each other at ${a.x.toFixed(0)},${a.z.toFixed(0)}`); }
          }
        }
        for (const o of out) fail.push("traffic left the city: " + o);
        if (maxStall > 50) fail.push(`a ${worst.kind} stood still ${maxStall.toFixed(0)} s at ${worst.x.toFixed(0)},${worst.z.toFixed(0)}`);
        return { fail, info: `${cars.length} vehicles, longest stop ${maxStall.toFixed(0)} s, passes ${M.MC.jamStats.passes}, respawns ${M.MC.jamStats.respawns}` };
      }),
    },
  ],
};
