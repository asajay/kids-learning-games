// Sunny Town city: knocked flying by a vehicle. A car, motorbike or cycle that runs into someone on foot (you or a
// city person, whoever is driving) throws them away from it: they tumble through the air, land on their back, lie
// dazed for a moment (cartoon stars, never injuries) and get up again. The faster and heavier the vehicle, the
// further they fly: a cycle just knocks you over, a fast car sends you flying with a somersault.
// Flying people still obey the world: walls and the map border stop them (they bounce off), city people never land
// in deep water, and you can land in the sea or the pond and simply start swimming.
(() => {
  const MC = window.MC, W = MC.W, damp = MC.damp;
  const G = 15;                      // gravity used for people (same as jumping)
  const HIT_MIN = 2.2;               // m/s: slower than this a vehicle just nudges you (the normal collision rules)
  const MASS = { cycle: 0.5, motorbike: 0.78 };   // cars, vans, buses... are 1
  const K = MC.knock = { HIT_MIN, hits: 0, log: [] };
  const TAU = Math.PI * 2, HALF = Math.PI / 2;

  // Throw o (the player or a city person) away from vehicle v.
  K.launch = function (o, v) {
    const sp = Math.abs(v.speed), dir = Math.sign(v.speed) || 1, m = MASS[v.kind] || 1;
    const s = Math.sin(v.yaw) * dir, c = Math.cos(v.yaw) * dir;          // the way the vehicle is moving
    const side = (o.x - v.x) * c - (o.z - v.z) * s, sd = side >= 0 ? 1 : -1;   // > 0: on its right
    const fwd = Math.min(15, sp * 0.85 * m + 1), lat = sd * Math.min(5, sp * 0.28 * m + 0.8);
    const vy = Math.min(7, 1.6 + sp * 0.33) * (0.55 + 0.45 * m);
    const vx = s * fwd + c * lat, vz = c * fwd - s * lat;
    o.fling = {
      vx, vz, vy, t: 0, ph: "air", th: 0, bounced: false, by: v,
      tAir: Math.max(0.25, 2 * vy / G),
      spinTo: HALF + (fwd > 9 ? TAU : 0),                                   // fast hits: one somersault first
      lieT: 1.3 + Math.min(1.2, sp / 14),
    };
    // The body faces the vehicle, so they fall on their back the way they fly. (Your own heading is left alone,
    // so the camera doesn't swing round.)
    o.fling.yaw = Math.atan2(-vx, -vz);
    if (o !== MC.player) o.yaw = o.fling.yaw;
    o.y += 0.05; o.onGround = false; o.vy = 0;
    K.hits++;
    K.log.push({ t: MC.clock ? MC.clock.t : 0, who: o === MC.player ? "player" : o.type, by: v === MC.player.vehicle ? "player" : v.traffic ? "traffic" : "vehicle", kind: v.kind, speed: +sp.toFixed(1) });
    if (K.log.length > 50) K.log.shift();
  };

  // One step of flying / lying / getting up. Returns true while still knocked over, false once standing again.
  // opts.noWater: city people bounce off deep water instead of landing in it. opts.swims: you end the fall in water.
  K.step = function (o, dt, r, opts = {}) {
    const f = o.fling;
    if (!f) return false;
    f.t += dt;
    if (f.ph === "air") {
      f.vy -= G * dt;
      const g0 = W.ground(o.x, o.z);
      const ok = MC.tryMove(o, f.vx * dt, f.vz * dt, r, 0.6 + Math.max(0, o.y - g0), opts);
      if (!ok) { f.vx *= -0.3; f.vz *= -0.3; }   // hit a wall, fence or the border: bounce back off it
      o.y += f.vy * dt;
      f.th = Math.min(f.spinTo, f.spinTo * f.t / f.tAir);
      const g = W.ground(o.x, o.z), w = W.water(o.x, o.z);
      if (opts.swims && w !== null && w - g > 1.15 && o.y < w) { o.fling = null; o.onGround = false; o.vy = Math.min(0, f.vy * 0.2); return false; }
      if (o.y <= g) {
        o.y = g;
        if (!f.bounced && f.vy < -4) { f.bounced = true; f.vy = -f.vy * 0.22; f.vx *= 0.5; f.vz *= 0.5; MC.sfx("land"); }
        else { f.ph = "down"; f.t = 0; f.th = f.th % TAU; MC.sfx("land"); }
      }
      if (f.t > 4) { f.ph = "down"; f.t = 0; o.y = Math.max(o.y, g); }   // safety: never fly for ever
      return true;
    }
    o.y = W.ground(o.x, o.z);
    if (f.ph === "down") {
      // Slide to a stop, settle flat on the back, lie dazed for a moment.
      f.vx = damp(f.vx, 0, 6, dt); f.vz = damp(f.vz, 0, 6, dt);
      if (Math.abs(f.vx) + Math.abs(f.vz) > 0.05 && !MC.tryMove(o, f.vx * dt, f.vz * dt, r, 0.6, opts)) { f.vx = 0; f.vz = 0; }
      o.y = W.ground(o.x, o.z);
      f.th = damp(f.th, HALF, 12, dt);
      if (f.t > f.lieT) { f.ph = "up"; f.t = 0; f.th0 = f.th; }
      return true;
    }
    // Getting up.
    f.th = f.th0 * Math.max(0, 1 - f.t / 0.6);
    if (f.t >= 0.6) { o.fling = null; o.onGround = true; MC.unstick(o, r); return false; }
    return true;
  };

  // Pose a person model for o.fling (call after P.pose with mode "fling" or "flop"). The body turns round the hips,
  // so the tumble looks like a real somersault, and sinks to the ground as it gets near flat.
  K.body = function (m, f) {
    const u = m.userData, th = f.th;
    u.body.rotation.set(-th, 0, 0);
    u.body.position.set(0, 0.95 - 0.95 * Math.cos(th) - 0.8 * Math.abs(Math.sin(th)), 0.95 * Math.sin(th));
    u.shadow.visible = f.ph !== "air";
  };
  K.mode = f => (f.ph === "air" ? "fling" : "flop");
  // Is someone lying in the way (down or getting up)? Vehicles treat them like a person lying on the ground.
  K.lying = o => !!(o.fling && o.fling.ph !== "air");
  K.flying = o => !!(o.fling && o.fling.ph === "air");
})();
