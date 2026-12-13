// Sunny Town city edition (16-18+): story missions. Open with J (or 📋) -> 📖 Story missions.
// Each mission is a short list of steps (go somewhere, beat a timer, chase, steal, stunt, fight, escape).
// Rewards are cash plus a ⭐ the first time; progress is saved in metro:story.
(function () {
  const MC = window.MC; if (!MC || !MC.scene || !MC.jobKit) return;
  const W = MC.W, P = MC.People, player = MC.player, scene = MC.scene;
  const K = MC.jobKit, $ = id => document.getElementById(id);
  const MV = () => window.MetroCity;
  let done = {}; try { done = JSON.parse(MC.ls.get("metro:story", "{}")) || {}; } catch { done = {}; }
  const save = () => MC.ls.set("metro:story", JSON.stringify(done));

  // ---------- Places ----------
  // A point on the road in front of a block (south side), where a vehicle can stop.
  const front = (type, dx = 0) => { const b = W.blockOf(type); return b ? { x: b.cx + dx, z: b.z1 + 3.2 } : { x: 0, z: 0 }; };
  const spot = k => { const s = W.spots[k]; return s ? { x: s.x, z: s.z } : { x: 0, z: 0 }; };
  const AIRPORT = () => ({ x: -90, z: -150 });

  // ---------- Events from the rest of the game (stunts, gang knockouts, steals...) ----------
  let mission = null;
  const prevTrack = MC.track;
  MC.track = function (name, val) { if (prevTrack) prevTrack(name, val); if (mission && mission.onEvent) mission.onEvent(name, val); };

  const mkA = K.marker(0xff6b6b), mkB = K.marker(0x63e6be);
  const say = (who, text, ms = 3500) => MC.toast(`${who}: "${text}"`, ms);
  const vehicle = () => player.vehicle;
  const wanted = () => (MV().wanted ? MV().wanted() : 0);

  // ---------- The missions ----------
  // Each: id, title, blurb, pay, needs ('vehicle' | 'car' | null), start(m) -> sets m.steps; steps run in order.
  // A step: { text, at: {x,z}, r, stop, limit, check(m, dt) -> true when done, enter(m), fail(m) -> message }
  const goTo = (text, at, o = {}) => Object.assign({ text, at, r: o.r || 7, stop: o.stop !== false, limit: o.limit }, o);
  const MISSIONS = [
    {
      id: "pizza", title: "🍕 Pizza Rush", pay: 140, needs: "vehicle",
      blurb: "Tony's Pizza at City Mall is short of drivers. Grab 3 hot pizzas and deliver each one before it goes cold.",
      start(m) {
        const pick = front("mall"), drops = [];
        let from = pick;
        for (let i = 0; i < 3; i++) { const s = K.kerbSpot(from, [70, 170]) || K.kerbSpot(from, [40, 260]); if (s) { drops.push(s); from = s; } }
        m.steps = [goTo("Pick up the pizzas at City Mall", pick, { enter: () => say("Tony", "Three pizzas, still hot! Don't let them go cold!") })];
        drops.forEach((d, i) => m.steps.push(goTo(`Deliver pizza ${i + 1}/3 · 🔥 hot`, d, { limit: Math.round(Math.hypot(d.x - (i ? drops[i - 1].x : pick.x), d.z - (i ? drops[i - 1].z : pick.z)) / 6 + 22),
          done: () => { K.popup(`PIZZA ${i + 1} DELIVERED!`); MC.addCash(15); } })));
      },
    },
    {
      id: "flight", title: "✈️ Airport Dash", pay: 170, needs: "car",
      blurb: "A film star at the Grand Hotel is about to miss the last flight. Pick her up and get to the airport terminal in time.",
      start(m) {
        const hotel = front("hotel");
        m.steps = [
          goTo("Pick up the star at the Grand Hotel", hotel, { pax: true, enter: () => say("Star", "Darling, my flight leaves in 75 seconds! Step on it!") }),
          goTo("Get to the airport terminal before take-off", AIRPORT(), { r: 12, limit: 75, done: () => say("Star", "You're a legend! Here, keep the change.") }),
        ];
      },
    },
    {
      id: "stunt", title: "⛰️ Stunt Show", pay: 150, needs: "vehicle",
      blurb: "The crowd at the Stunt Park wants a show. Get there, then land 3 big jumps (1 second of air each) within 75 seconds.",
      start(m) {
        m.jumps = 0;
        m.steps = [
          goTo("Ride to the Stunt Park", spot("stunt"), { r: 26, stop: false, enter: () => say("Announcer", "Ladies and gentlemen... the show starts NOW!") }),
          { text: "Land 3 big jumps", limit: 75, check: mm => mm.jumps >= 3, info: mm => ` · ${mm.jumps}/3 jumps`,
            event: (mm, name, val) => { if (name === "air" && val >= 1) { mm.jumps++; K.popup(mm.jumps >= 3 ? "THE CROWD GOES WILD!" : `JUMP ${mm.jumps}/3 · ${val.toFixed(1)} s AIR`); } } },
        ];
      },
    },
    {
      id: "thief", title: "🏍️ Catch the Thief", pay: 200, needs: "vehicle",
      blurb: "Someone just snatched a bag on a red vehicle and is racing through traffic. Chase them down: stay right on their tail (within 6 m) for 3 seconds.",
      start(m) {
        const cars = MV().trafficCars;
        let target = cars.filter(c => { const d = Math.hypot(c.x - player.x, c.z - player.z); return d > 50 && d < 160; }).sort(() => Math.random() - 0.5)[0] || cars[0];
        if (!target) return "No traffic to chase right now.";
        m.target = target; m.saved = { cruise: target.cruise, color: target.color }; m.close = 0;
        target.cruise = target.kind === "cycle" ? 7 : 15; paint(target, 0xe03131);
        m.steps = [{ text: "Chase the red vehicle (red light above it)", follow: true, limit: 120,
          check: (mm, dt) => { const t = mm.target; if (!t.traffic) return true; const d = Math.hypot(t.x - vehicle().x, t.z - vehicle().z); mm.close = d < 6 ? mm.close + dt : Math.max(0, mm.close - dt * 0.5); return mm.close >= 3; },
          info: mm => ` · ${Math.round(Math.hypot(mm.target.x - player.x, mm.target.z - player.z))} m · grip ${Math.min(100, Math.round(mm.close / 3 * 100))}%`,
          done: mm => { mm.target.cruise = 0; say("Thief", "Okay, okay! You got me! Take the bag!"); } }];
      },
      cleanup(m) { if (m.target) { m.target.cruise = m.saved.cruise || 10; paint(m.target, m.saved.color); } },
    },
    {
      id: "gold", title: "🏆 The Gold Car", pay: 260, needs: null,
      blurb: "A collector wants the shiny gold car cruising the city. Steal it (walk up when it stops, press E) and bring it to the Showroom without wrecking your nerve: the police will chase you.",
      start(m) {
        const cars = MV().trafficCars.filter(c => c.def.car);
        const target = cars.sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z)).find(c => Math.hypot(c.x - player.x, c.z - player.z) > 30) || cars[0];
        if (!target) return "No cars on the road right now.";
        m.target = target; m.saved = { color: target.color }; paint(target, 0xc9a227);
        m.steps = [
          { text: "Find and steal the gold car (gold light above it)", follow: true, check: mm => player.vehicle === mm.target, done: () => say("Collector", "Beautiful! Now bring her to the Showroom.") },
          goTo("Deliver the gold car to the Showroom", spot("showroom"), { r: 9, check: mm => player.vehicle === mm.target, needSame: true }),
        ];
      },
      cleanup(m, ok) { if (m.target && !ok) paint(m.target, m.saved.color); },
    },
    {
      id: "getaway", title: "🚨 Getaway Driver", pay: 240, needs: "car",
      blurb: "Your friend Rico got into trouble at the Gang Warehouse and the police are on the way. Pick him up, lose every wanted star, then drop him at the beach.",
      start(m) {
        m.steps = [
          goTo("Pick up Rico at the Gang Warehouse", spot("warehouse"), { r: 14, pax: true, done: () => { say("Rico", "GO GO GO! The cops are right behind us!"); if (MC.addWanted) MC.addWanted(2); } }),
          { text: "Lose the police (no wanted stars)", check: () => wanted() === 0, info: () => ` · ${"⭐".repeat(wanted())}`, limit: 180, done: () => say("Rico", "Phew... I think we lost them.") },
          goTo("Drop Rico at the beach", { x: 0, z: W.BEACH - 3 }, { r: 12, done: () => say("Rico", "I owe you one, friend.") }),
        ];
      },
    },
    {
      id: "gang", title: "🥊 Clean Up the Turf", pay: 220, needs: null,
      blurb: "The gang at the Old Warehouse keeps scaring people. Walk into their yard and knock out all of them (F punch, G kick, hold B to block).",
      start(m) {
        m.won = false;
        m.steps = [
          goTo("Go to the Gang Warehouse yard", spot("warehouse"), { r: 14, stop: false, walk: true, enter: () => MC.toast("Get out of your vehicle and walk in. Watch your health!", 3500) }),
          { text: "Knock out the whole gang", walk: true, limit: 150, check: mm => mm.won, event: (mm, name) => { if (name === "gang") mm.won = true; } },
        ];
      },
    },
    {
      id: "tour", title: "📸 City Tour", pay: 120, needs: null,
      blurb: "A travel blog pays for photos of 5 landmarks. Visit them all in any order within 4 minutes, on foot or on wheels.",
      start(m) {
        m.left = [["Police Station", spot("police")], ["Park & Pond", spot("park")], ["Airport", AIRPORT()], ["Stunt Park", spot("stunt")], ["Beach", { x: 60, z: W.BEACH - 2 }]];
        m.steps = [{ text: "Snap all 5 landmarks", limit: 240, multi: true,
          info: mm => ` · ${5 - mm.left.length}/5 · next: ${mm.left[0] ? mm.left[0][0] : ""}`,
          check: mm => {
            const p = vehicle() || player;
            mm.left = mm.left.filter(([name, at]) => { if (Math.hypot(at.x - p.x, at.z - p.z) < 14) { K.popup(`📸 ${name.toUpperCase()}!`); MC.sfx("click"); return false; } return true; });
            return mm.left.length === 0;
          } }];
      },
    },
  ];
  function paint(v, c) { v.color = c; const pm = v.mesh.userData.paint; if (pm) pm.color.setHex(c); }

  // ---------- Running a mission ----------
  function start(def) {
    if (mission) return MC.toast("Finish or cancel your current mission first (J).");
    if (K.busy()) return MC.toast("Finish your taxi job or race first (J).");
    const v = vehicle();
    if (def.needs === "vehicle" && !v) return MC.toast("Get on a vehicle first: car, motorbike or cycle.");
    if (def.needs === "car" && !(v && v.def.car)) return MC.toast("You need a car for this one. Steal one from the road or try the showroom.");
    const m = { def, i: -1, t: 0, offT: 0 };
    const err = def.start(m); if (err) return MC.toast(err);
    mission = m;
    m.onEvent = (name, val) => { const s = m.steps[m.i]; if (s && s.event) s.event(m, name, val); };
    MC.toast(`${def.title}: ${def.blurb}`, 6000);
    MC.sfx("click");
    next();
  }
  function next() {
    const m = mission; m.i++; m.t = 0;
    const s = m.steps[m.i];
    if (!s) return finish(true);
    if (s.pax) s.paxModel = addPax(s.at);
    if (s.enter && !s.pax) s.enter(m);
    mkA.visible = mkB.visible = false;
    if (s.at) K.place(mkA, s.at.x, s.at.z);
  }
  function addPax(at) {
    // Someone waiting at the pick-up point (they hop in when you stop).
    const m = P.make({}); m.position.set(at.x, W.ground(at.x, at.z), at.z - 2.4); scene.add(m); return m;
  }
  function finish(ok, why) {
    const m = mission; if (!m) return;
    for (const s of m.steps) if (s.paxModel) scene.remove(s.paxModel);
    if (m.def.cleanup) m.def.cleanup(m, ok);
    mission = null; mkA.visible = mkB.visible = false; K.line.hidden = true;
    if (ok) {
      const first = !done[m.def.id];
      const pay = m.def.pay + (first ? 50 : 0);
      done[m.def.id] = (done[m.def.id] || 0) + 1; save();
      MC.addCash(pay); K.chaChing();
      K.popup(`MISSION PASSED! +$${pay}${first ? " · ⭐ NEW" : ""}`, 3200);
      if (prevTrack) prevTrack("mission", m.def.id);
      if (Object.keys(done).length === MISSIONS.length && first && prevTrack) prevTrack("allMissions");
    } else { K.popup("MISSION FAILED", 2400); if (why) MC.toast(why, 3500); }
  }
  MC.storyMenu = function () {
    const opts = [];
    if (mission) opts.push([`Cancel ${mission.def.title}`, () => { MC.panel.close(); finish(false, "Mission cancelled."); }]);
    for (const d of MISSIONS) opts.push([`${d.title} · $${d.pay}${done[d.id] ? " ✅" : ""}`, () => { MC.panel.close(); start(d); }]);
    opts.push(["Back", () => MC.panel.close()]);
    MC.panel.open("story", "📖 Story missions", `Done ${Object.keys(done).length}/${MISSIONS.length}. First time through each one pays a $50 bonus.${mission ? `\nNow playing: ${mission.def.title}` : ""}`, opts);
  };

  MC.systems.push({
    update(dt) {
      const m = mission; if (!m) return;
      const s = m.steps[m.i]; if (!s) return;
      m.t += dt;
      const v = vehicle(), p = v || player;
      // Needs a vehicle, but you got off (or were knocked out / busted): a few seconds of grace, then fail.
      const needV = m.def.needs && !s.walk;
      if (needV && !v) { m.offT += dt; if (m.offT > 10) return finish(false, "You left your vehicle for too long."); } else m.offT = 0;
      if (s.needSame && player.vehicle !== m.target) return finish(false, "You lost the gold car.");
      if (s.limit && m.t > s.limit) return finish(false, "Out of time!");
      if (m.target && !s.at) { const t = m.target; K.place(mkA, t.x, t.z); MC.mapMarkers.push({ x: t.x, z: t.z, color: "#ff6b6b", r: 5 }); }
      let ok = false, dist = 0;
      if (s.at) {
        dist = Math.hypot(s.at.x - p.x, s.at.z - p.z);
        MC.mapMarkers.push({ x: s.at.x, z: s.at.z, color: "#ff6b6b", r: 5 });
        ok = dist < s.r && (!s.stop || !v || Math.abs(v.speed) < 2) && (!s.check || s.check(m, dt));
        if (s.paxModel) P.pose(s.paxModel, { mode: "talk", phase: m.t * 4 });
      } else ok = s.check(m, dt);
      const tl = s.limit ? ` · ⏱ ${Math.max(0, Math.ceil(s.limit - m.t))} s` : "";
      K.line.hidden = false;
      K.line.textContent = `${m.def.title} · ${s.text}${s.at ? ` · ${Math.round(dist)} m ${K.arrowTo(s.at.x, s.at.z)}` : m.target ? ` ${K.arrowTo(m.target.x, m.target.z)}` : ""}${s.info ? s.info(m) : ""}${tl}${needV && !v ? " · get back on!" : ""}`;
      if (ok) {
        if (s.paxModel) { scene.remove(s.paxModel); s.paxModel = null; if (s.enter) s.enter(m); }
        if (s.done) s.done(m);
        MC.sfx("click");
        next();
      }
    },
  });
  Object.assign(MV(), { story: { MISSIONS, start: id => start(MISSIONS.find(d => d.id === id)), get mission() { return mission; }, finish, done: () => done } });
})();
