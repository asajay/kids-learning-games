// Metro City people and fights: walkers, sitters, swimmers, police officers, the showroom seller, the gym coach
// and the warehouse gang. Talk to anyone with E. Fights are game-style: punches, kicks, blocks and knock-downs
// with cartoon stars, never blood or injuries.
(function () {
  const MC = window.MC; if (!MC.scene) return;
  const THREE = MC.THREE, W = MC.W, P = MC.People, scene = MC.scene, player = MC.player, Q = MC.Q;
  const { clamp, damp, wrapAngle, rr, pick } = MC;
  const $ = id => document.getElementById(id);
  const npcs = MC.npcs = [];

  const FIRST = ["Aarav", "Maya", "Leo", "Zara", "Kabir", "Nina", "Omar", "Isla", "Ravi", "Sofia", "Dev", "Ana", "Sam", "Priya", "Jay", "Lena", "Arjun", "Mei", "Tom", "Asha", "Noah", "Kiara", "Ethan", "Riya", "Max", "Tara"];
  const compass = (dx, dz) => ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(((Math.atan2(dx, -dz) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];

  // ---------- Making people ----------
  function add(type, x, z, o = {}) {
    const look = Object.assign({}, o.look || {});
    if (type === "officer") Object.assign(look, { shirt: 0x1c3f94, pants: 0x14213d, cap: 0x14213d, police: true, longSleeve: true });
    if (type === "gang") Object.assign(look, { jacket: 0x9c1c1c, cap: MC.rand() < 0.5 ? 0x111111 : undefined, pants: 0x222222, female: false });
    if (type === "coach") Object.assign(look, { shirt: 0x111111, pants: 0x343a40, female: false, style: "buzz" });
    if (type === "seller") Object.assign(look, { shirt: 0xf8f9fa, jacket: 0x212529, pants: 0x212529 });
    const model = P.make(look);
    model.position.set(x, W.ground(x, z), z);
    scene.add(model);
    const n = {
      type, x, z, y: W.ground(x, z), yaw: o.yaw ?? rr(0, 6.28), model, name: o.name || pick(FIRST),
      state: o.state || "idle", home: { x, z, yaw: o.yaw ?? 0 }, hp: type === "gang" ? 70 : type === "coach" ? 90 : 60, maxHp: 0,
      speed: rr(1.2, 1.6), phase: rr(0, 6.28), move: 0, t: 0, act: 0, hitT: 0, cool: rr(0.5, 1.5), hostile: false, flee: 0, ring: o.ring, dir: MC.rand() < 0.5 ? 1 : -1, wp: 0, stuck: 0,
      tough: type === "civ" && !look.female && MC.rand() < 0.3, bench: o.bench || null, swim: o.swim || null, koT: 0,
    };
    n.maxHp = n.hp;
    if (n.bench) { n.bench.taken = true; n.state = "sit"; }
    npcs.push(n);
    return n;
  }
  // Walkers loop round a block on the sidewalk.
  function ringFor(b, o = 3.2) { return [[b.x0 + o, b.z0 + o], [b.x1 - o, b.z0 + o], [b.x1 - o, b.z1 - o], [b.x0 + o, b.z1 - o]]; }
  const walkBlocks = W.blocks.filter(b => b.type !== "stunt" && b.type !== "warehouse");
  // Two walking lanes per block (inner and outer) so crowds don't bunch up. Some people jog.
  const rings = [];
  for (const b of walkBlocks) for (const o of [2.7, 3.4]) { const r = ringFor(b, o); if (!r.some(([x, z]) => W.hits(x, z, 0.45))) rings.push(r); }
  for (let i = 0, tries = 0; i < Q.npcs && tries < Q.npcs * 4; tries++) {
    const ring = rings[(i * 7 + tries) % rings.length], k = Math.floor(MC.rand() * 4), t = MC.rand();
    const [ax, az] = ring[k], [bx, bz] = ring[(k + 1) % 4];
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    if (W.hits(x, z, 0.4) || npcs.some(o => Math.abs(o.x - x) < 0.8 && Math.abs(o.z - z) < 0.8)) continue;
    const jog = MC.rand() < 0.14;
    const n = add("civ", x, z, { ring, state: "walk", look: jog ? { shirt: pick([0xf03e3e, 0x1c7ed6, 0x37b24d, 0xfab005]), pants: 0x212529, shoes: 0xf1f3f5 } : undefined });
    n.wp = (k + (n.dir > 0 ? 1 : 0)) % 4; if (jog) { n.speed = rr(2.9, 3.5); n.jogger = true; }
    i++;
  }
  // People sitting on some benches.
  W.benches.forEach((bn, i) => { if (i % 3 === 0) add("civ", bn.x + Math.sin(bn.yaw) * 0.1, bn.z + Math.cos(bn.yaw) * 0.1, { bench: bn, yaw: bn.yaw }); });
  // Swimmers in the sea and one in the pond.
  for (let i = 0; i < 3; i++) add("civ", -60 + i * 45, 218 + i * 6, { swim: { x0: -80 + i * 45, x1: -20 + i * 45, z: 218 + i * 6 }, state: "swim", look: { shirt: pick([0xe03131, 0x1971c2, 0x2f9e44]) } });
  add("civ", W.POND.x - 3, W.POND.z, { swim: { pond: true, a: 0 }, state: "swim" });
  // Police officers at the station.
  const ps = W.spots.police;
  add("officer", ps.x - 3, ps.z - 2.5, { yaw: 0, name: "Officer Rao" }); add("officer", ps.x + 3, ps.z - 2.5, { yaw: 0, name: "Officer Lee" });
  // Showroom seller.
  const sr = W.spots.showroom; add("seller", sr.x + 4, sr.z + 7, { yaw: Math.PI, name: "Vik (sales)" });
  // Gym coach outside the Fight Gym.
  const gym = W.blockOf("gym"); add("coach", gym.cx - 6, gym.cz + 18.5, { yaw: 0, name: "Coach Bianca", look: { female: true, style: "bun" } });
  // The warehouse gang.
  const wh = W.spots.warehouse, gang = [];
  for (let i = 0; i < 5; i++) gang.push(add("gang", wh.x + Math.cos(i * 1.3) * 4, wh.z + Math.sin(i * 1.3) * 3, { yaw: rr(0, 6.28), name: ["Razor", "Blade", "Knuckles", "Spike", "Viper"][i] }));
  // Chatting pairs and people on their phones on the plazas.
  for (let i = 0; i < Math.round(Q.npcs / 8); i++) {
    const b = walkBlocks[(i * 5 + 3) % walkBlocks.length], x = b.cx + rr(-20, 20), z = (MC.rand() < 0.5 ? b.z0 + 6 : b.z1 - 6);
    if (W.hits(x, z, 1.4)) continue;
    if (i % 3 === 2) { add("civ", x, z, { yaw: rr(0, 6.28) }).phone = true; continue; }
    const a = add("civ", x - 0.55, z, { yaw: Math.PI / 2 }), c = add("civ", x + 0.55, z, { yaw: -Math.PI / 2 });
    a.chat = c.chat = true; c.phase += 2;
  }
  // Sunbathers on towels under umbrellas, and drink sellers by the beach kiosks.
  W.beachSpots = [];
  for (let i = 0; i < Math.round(Q.npcs / 6); i++) {
    const x = rr(-225, 225), z = rr(178, 193);
    if (W.hits(x, z, 2) || W.beachSpots.some(([bx, bz]) => Math.hypot(bx - x, bz - z) < 5) || W.ramps.some(r => Math.abs(r.x - x) < 9 && Math.abs(r.z - z) < 6)) continue;
    const yaw = rr(-0.4, 0.4) + Math.PI;   // head towards the sea
    W.beachSpots.push([x, z, yaw]);
    add("civ", x, z, { yaw, state: "lie", look: { shirt: pick([0xe03131, 0x1971c2, 0xf08c00, 0x2f9e44, 0xae3ec9]), pants: pick([0x1971c2, 0x212529, 0xe8590c]) } });
  }
  {
    // Towels and umbrellas (instanced: 3 draw calls for the whole beach).
    const S = W.beachSpots, n = S.length, cols = [0xe03131, 0x1971c2, 0xfab005, 0x2f9e44, 0xf783ac, 0xffffff].map(c => new THREE.Color(c));
    const towel = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.02, 1.9), MC.mat(0xffffff, 0.9), n);
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 6).translate(0, 1.15, 0), MC.mat(0xdee2e6, 0.4, 0.5), n);
    const top = new THREE.InstancedMesh(new THREE.ConeGeometry(1.4, 0.5, 10, 1, true).translate(0, 2.3, 0), new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), n);
    S.forEach(([x, z, yaw], i) => {
      const g = W.ground(x, z), bx = x - Math.sin(yaw) * 0.85, bz = z - Math.cos(yaw) * 0.85;
      towel.setMatrixAt(i, MC.mtx(bx, g + 0.01, bz, yaw)); towel.setColorAt(i, cols[i % cols.length]);
      const ux = bx + Math.cos(yaw) * 1.1, uz = bz - Math.sin(yaw) * 1.1, ug = W.ground(ux, uz);
      pole.setMatrixAt(i, MC.mtx(ux, ug, uz, 0, 1, 1, 1, 0.08)); top.setMatrixAt(i, MC.mtx(ux, ug, uz, 0, 1, 1, 1, 0.08)); top.setColorAt(i, cols[(i + 2) % cols.length]);
      W.addCircle(ux, uz, 0.12, 2.5, "umbrella");
    });
    towel.receiveShadow = true; top.castShadow = true; pole.castShadow = true;
    scene.add(towel); scene.add(pole); scene.add(top);
  }
  W.blocks.filter(b => b.type === "beachfront").forEach((b, i) => { if (i % 2 === 0) add("civ", b.cx - 14, b.cz + 5.2, { yaw: 0, name: pick(["Ice cream Rafi", "Juice Nora", "Snack Sid"]) }).vendor = true; });
  // Airport travellers. The only way in is the sensor gate, so their walking loops go through it: from the hotel
  // sidewalk across the airport road, in through the west lane, along the terminal doors and out through the east lane.
  // A few more stroll up and down the drop-off forecourt with their bags.
  add("civ", -100, W.TERMINAL_Z + 10.4, { yaw: Math.PI, name: "Traveller Jo", look: { shirt: 0xe8590c } }).bag = true;   // rolling suitcase (drawn by mc-travel)
  {
    const G = W.GATE, inX = G.lanes[0][0] + 1.1, outX = G.lanes[1][1] - 1.0, kerb = W.TERMINAL_Z + 10.6;   // walk at the lane edges, clear of the cars
    const gateRing = [[inX, -141.6], [inX, kerb], [outX, kerb], [outX, -141.6]];
    const yard = [[-124, kerb - 0.9], [-58, kerb - 0.9], [-58, kerb + 0.2], [-124, kerb + 0.2]];
    const trips = [[gateRing, 0, 0.2], [gateRing, 2, 0.5], [gateRing, 3, 0.1], [yard, 0, 0.3], [yard, 1, 0.6], [yard, 2, 0.4]];
    for (const [ring, k, t] of trips) {
      const [ax, az] = ring[k], [bx, bz] = ring[(k + 1) % 4], x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      if (W.hits(x, z, 0.4)) continue;
      const n = add("civ", x, z, { ring, state: "walk", look: { shirt: pick([0xe8590c, 0x1971c2, 0x2f9e44, 0xae3ec9, 0xf08c00]) } });
      n.dir = 1; n.wp = (k + 1) % 4; n.traveller = true; n.bag = true; n.name = "Traveller " + n.name;
    }
  }

  // ---------- Things that block ----------
  MC.peopleHit = function (x, z, r, self) {
    for (const n of npcs) {
      if (n === self || n.state === "ko" || n.state === "sit" || n.state === "swim") continue;
      if (n.fling) {
        // Knocked flying: nothing bumps into them in the air. Lying on the ground afterwards they only block
        // vehicles (along the body: hips at n.x/z, head behind, feet in front).
        if (n.fling.ph === "air" || !self || !self.def) continue;
        for (const o of [-0.45, 0.5]) { const bx = n.x + Math.sin(n.yaw) * o, bz = n.z + Math.cos(n.yaw) * o; if ((bx - x) ** 2 + (bz - z) ** 2 < (r + 0.35) ** 2) return true; }
        continue;
      }
      if (n.ghostT > 0 && self && self.type) continue;   // someone squeezing past: other walkers don't bump into them
      if (n.state === "lie") {
        // Lying people only block vehicles (you can step past them on foot); check along the body.
        if (!self || !self.def) continue;
        for (const o of [0.4, 1.2]) { const bx = n.x - Math.sin(n.yaw) * o, bz = n.z - Math.cos(n.yaw) * o; if ((bx - x) ** 2 + (bz - z) ** 2 < (r + 0.35) ** 2) return true; }
        continue;
      }
      if (Math.abs(n.x - x) > 2 || Math.abs(n.z - z) > 2) continue;
      if ((n.x - x) ** 2 + (n.z - z) ** 2 < (r + 0.3) ** 2) return true;
    }
    if (self && self.type && MC.onFoot() && (player.x - x) ** 2 + (player.z - z) ** 2 < (r + 0.35) ** 2) return true;
    return false;
  };
  MC.peopleAhead = check => npcs.some(n => n.state !== "swim" && n.state !== "sit" && check(n.x, n.z, 0.3));

  // ---------- Speech bubbles and dizzy stars ----------
  function bubbleTex(text) {
    const [c, g] = MC.canvas(512, 128);
    g.font = "bold 40px Arial"; const w = Math.min(500, g.measureText(text).width + 40);
    g.fillStyle = "rgba(255,255,255,.95)"; g.beginPath(); g.roundRect((512 - w) / 2, 10, w, 80, 24); g.fill();
    g.beginPath(); g.moveTo(240, 88); g.lineTo(256, 118); g.lineTo(272, 88); g.fill();
    g.fillStyle = "#1b1b1b"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 256, 52, 480);
    return MC.tex(c, false);
  }
  function say(n, text, secs = 2.5) {
    if (n.bubble) { scene.remove(n.bubble); n.bubble.material.map.dispose(); n.bubble.material.dispose(); }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex(text), depthTest: false, transparent: true }));
    s.scale.set(2.4, 0.6, 1); s.renderOrder = 10; scene.add(s); n.bubble = s; n.bubbleT = secs;
  }
  MC.say = say;
  const starTex = (() => { const [c, g] = MC.canvas(128, 128); g.font = "56px Arial"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("⭐", 32, 64); g.fillText("💫", 96, 64); g.fillText("⭐", 64, 30); return MC.tex(c, false); })();
  const powTex = (() => { const [c, g] = MC.canvas(256, 128); g.fillStyle = "#ffd43b"; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, r = i % 2 ? 40 : 62; g.lineTo(128 + Math.cos(a) * r * 1.8, 64 + Math.sin(a) * r); } g.fill(); g.font = "900 48px Arial"; g.fillStyle = "#c92a2a"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("POW!", 128, 66); return MC.tex(c, false); })();
  const pows = [];
  function pow(x, y, z, text) {
    const mat = new THREE.SpriteMaterial({ map: powTex, depthTest: false, transparent: true });
    const s = new THREE.Sprite(mat); s.position.set(x, y, z); s.scale.set(1.1, 0.55, 1); s.renderOrder = 11; scene.add(s); pows.push({ s, t: 0.45 });
    void text;
  }

  // ---------- Talking ----------
  let talking = null;
  const PLACES = ["airport", "police", "showroom", "park", "stunt", "warehouse"];
  function directions(n) {
    const lines = PLACES.map(k => { const s = W.spots[k]; const dx = s.x - n.x, dz = s.z - n.z; return [s.label, Math.round(Math.hypot(dx, dz) / 10) * 10, compass(dx, dz)]; });
    lines.push(["the beach", Math.round(Math.abs(W.BEACH + 10 - n.z) / 10) * 10, "south"]);
    return lines;
  }
  const CHAT = [
    "Busy day! The traffic downtown is crazy.", "I love sitting by the duck pond after work.", "Have you seen the planes take off? They fly right over the towers.",
    "Somebody did a huge jump at the stunt park yesterday!", "The sea is lovely today. Stay inside the orange buoys though.", "I'm saving up for a sports car from the showroom.",
    "Don't go near the old warehouse. That gang starts fights with anyone.", "The view from the top of those towers must be amazing.",
  ];
  const TIPS = [
    "Tip: hold Shift to run, and press Space just as you reach a ramp in a car for a big jump.", "Tip: hold B to block. Blocking takes most of the sting out of a punch.",
    "Tip: the showroom lets you test ride anything for free. Press E next to a vehicle.", "Tip: if you get into trouble with the police, get away and lie low until the stars go.",
    "Tip: Coach Bianca outside the Fight Gym will spar with you if you want practice.", "Tip: press M for the big map, and C to look straight ahead again.",
  ];
  function openTalk(n) {
    talking = n; n.prevState = n.state === "talk" ? n.prevState : n.state; if (n.state !== "sit" && n.state !== "swim") n.state = "talk";
    $("talk").hidden = false; $("talk-name").textContent = n.name;
    if (document.pointerLockElement) document.exitPointerLock();
    showMain(n);
  }
  function closeTalk() { if (!talking) return; const n = talking; talking = null; $("talk").hidden = true; if (n.state === "talk") n.state = n.prevState || "idle"; }
  MC.closeTalk = closeTalk;
  function setTalk(text, opts) {
    $("talk-text").textContent = text;
    const box = $("talk-opts"); box.innerHTML = "";
    opts.forEach(([label, fn], i) => { const b = document.createElement("button"); b.type = "button"; b.textContent = `${i + 1}. ${label}`; b.addEventListener("click", () => { MC.sfx("click"); fn(); }); box.appendChild(b); });
  }
  addEventListener("keydown", e => { if (!talking) return; const k = Number(e.key); if (k >= 1 && k <= 9) { const b = $("talk-opts").children[k - 1]; if (b) b.click(); } if (e.key === "Escape") closeTalk(); });
  function whereMenu(n) {
    const d = directions(n);
    setTalk("Where do you want to go?", [...d.slice(0, 7).map(([label, dist, dir]) => [label, () => setTalk(`${label}? About ${dist} metres ${dir} of here.`, [["Ask about somewhere else", () => whereMenu(n)], ["Thanks, bye", closeTalk]])]), ["Never mind", () => showMain(n)]]);
  }
  function showMain(n) {
    const bye = ["Bye", closeTalk];
    if (n.type === "gang") {
      if (n.hostile) return setTalk("Too late for talking!", [bye]);
      return setTalk(pick(["This is our yard. You lost?", "Nobody walks in here without asking us.", "You looking for trouble?"]), [
        ["I want to fight.", () => { closeTalk(); gangAngry("Let's go!"); }],
        ["Just passing through.", () => setTalk("Then keep walking. Fast.", [bye])],
        bye,
      ]);
    }
    if (n.type === "officer") {
      return setTalk(wanted > 0 ? "You're the one causing trouble! Stay right there." : pick(["Stay out of trouble out there.", "Quiet day so far. Let's keep it that way.", "Need help finding something?"]), [
        ["Where is...?", () => whereMenu(n)],
        ["What if I start a fight?", () => setTalk("Hit people in the street and you'll get wanted stars. We'll come after you, and if we catch you, you're spending the night here. Fighting the warehouse gang or sparring at the gym is your own business.", [["OK", () => showMain(n)], bye])],
        bye,
      ]);
    }
    if (n.type === "seller") {
      return setTalk("Welcome to the showroom! Every vehicle is free to test ride. Walk up to one and press E.", [
        ["Which is fastest?", () => setTalk("The sports car tops out around 165 km/h. The motorbike does about 145 and leans into corners. The cycle is slow but great for the park.", [["Back", () => showMain(n)], bye])],
        ["What about the ramps?", () => setTalk("The stunt park is south-east of here, and there are two ramps on the beach. Hit them fast!", [["Back", () => showMain(n)], bye])],
        bye,
      ]);
    }
    if (n.type === "coach") {
      return setTalk("Want to learn to fight properly? F to punch, G to kick, hold B to block. Spar with me if you dare!", [
        ["Let's spar!", () => { closeTalk(); n.hostile = true; n.spar = true; say(n, "Guard up!"); MC.toast("Sparring with Coach Bianca. Knock her down to win!"); }],
        ["Any tips?", () => setTalk("Don't just stand in front of me. Hit, then step back. Block when I wind up.", [["Back", () => showMain(n)], bye])],
        bye,
      ]);
    }
    if (n.flee > 0 || n.hostile) return setTalk("Get away from me!", [bye]);
    if (n.vendor) return setTalk(pick(["Ice cream! Cold drinks! Best on the beach!", "Hot day, eh? Grab a juice!"]), [["What's good?", () => setTalk("Mango ice cream, no question. The surfers swear by it.", [["Ask something else", () => showMain(n)], bye])], ["Where is...?", () => whereMenu(n)], bye]);
    if (n.state === "lie") return setTalk(pick(["Mmm, perfect sun today.", "Shh, I'm trying to nap.", "Watch out for the volleyball!"]), [["Where is...?", () => whereMenu(n)], ["Any tips?", () => setTalk(pick(TIPS), [bye])], bye]);
    const trip = MC.travelTalk && MC.travelTalk(n);
    if (trip) return setTalk(trip, [["Where is...?", () => whereMenu(n)], bye]);
    if (n.jogger) return setTalk(pick(["Can't stop, I'm on lap three!", "Morning run! You should try it."]), [["Where is...?", () => whereMenu(n)], bye]);
    setTalk(pick(["Hi there!", "Hello! Lovely day.", "Hey. Can I help you?", "Oh, hi!"]), [
      ["Where is...?", () => whereMenu(n)],
      ["How's your day?", () => setTalk(pick(CHAT), [["Ask something else", () => showMain(n)], bye])],
      ["Any tips?", () => setTalk(pick(TIPS), [["Ask something else", () => showMain(n)], bye])],
      bye,
    ]);
  }
  MC.interactables.push({
    label: "",
    dist(p) {
      this._n = null; if (p.vehicle || p.mode === "sit" || talking) return Infinity;
      let best = Infinity;
      for (const n of npcs) {
        if (n.state === "ko" || n.hostile) continue;
        const d = Math.hypot(n.x - p.x, n.z - p.z);
        if (d < 2 && d < best) { best = d; this._n = n; }
      }
      if (this._n) this.label = `E: Talk to ${this._n.name}`;
      return best + 0.2;
    },
    use() { if (this._n) openTalk(this._n); },
  });

  // ---------- Fighting ----------
  let attack = null;          // { kind: punch|kick, t, dur, hitAt, done, side }
  let side = 1, combatT = 0, hurtT = 0, wanted = 0, wantedCool = 0, koOverlay = 0;
  const foe = { n: null, t: 0 };
  MC.fight = {
    busy: () => !!attack && attack.t < attack.dur * 0.8,
    pose: () => {
      if (attack) return { mode: attack.kind, act: attack.t / attack.dur, side: attack.side };
      if (MC.input.block) return { mode: "block" };
      if (combatT > 0) return { guard: true };
      return null;
    },
  };
  function startAttack(kind) {
    if (attack || player.vehicle || player.mode !== "walk" || talking) return;
    side = -side;
    attack = kind === "punch" ? { kind, t: 0, dur: 0.38, hitAt: 0.14, side } : { kind, t: 0, dur: 0.6, hitAt: 0.27, side };
    combatT = 4; MC.sfx("whoosh");
  }
  function inFront(ax, az, ayaw, bx, bz, range, arc) {
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
    if (d > range) return false;
    return Math.abs(wrapAngle(Math.atan2(dx, dz) - ayaw)) < arc;
  }
  function playerHits() {
    const range = attack.kind === "kick" ? 1.7 : 1.35, dmg = attack.kind === "kick" ? rr(16, 20) : rr(9, 13);
    let target = null, bd = 99;
    for (const n of npcs) {
      if (n.state === "ko" || n.state === "swim" || n.state === "sit") continue;
      const d = Math.hypot(n.x - player.x, n.z - player.z);
      if (d < bd && inFront(player.x, player.z, player.yaw, n.x, n.z, range, 0.9)) { bd = d; target = n; }
    }
    if (!target) return;
    hitNpc(target, dmg, attack.kind);
  }
  function hitNpc(n, dmg, kind) {
    if (talking === n) closeTalk();
    const blocking = n.hostile && n.block > 0;
    if (blocking) dmg *= 0.3;
    n.hp -= dmg; n.hitT = 0.3; combatT = 4;
    MC.sfx("punch"); MC.shake(kind === "kick" ? 0.12 : 0.07);
    pow((player.x + n.x) / 2, n.y + 1.45, (player.z + n.z) / 2);
    // Knock back.
    const dx = n.x - player.x, dz = n.z - player.z, d = Math.hypot(dx, dz) || 1, kb = kind === "kick" ? 0.9 : 0.5;
    MC.tryMove(n, dx / d * kb, dz / d * kb, 0.3, 0.55, { extra: (x, z) => MC.dynamicMoveHit(n, n.x, n.z, x, z, 0.3) });
    foe.n = n; foe.t = 5;
    if (n.state === "sit") standNpc(n);
    // Who cares about being hit?
    if (n.type === "gang") gangAngry(pick(["Get him!", "You'll pay for that!", "Boys!"]));
    else if (n.type === "coach") { n.hostile = true; n.spar = true; }
    else if (n.type === "officer") { n.hostile = true; addWanted(2); }
    else {
      addWanted(1);
      if (n.tough) { n.hostile = true; say(n, pick(["Oh, you want a fight?", "Big mistake!", "Come on then!"])); }
      else { n.flee = 9; n.state = "walk"; say(n, pick(["Hey! Stop it!", "Help! Police!", "Leave me alone!", "Ow! What was that for?"])); }
    }
    if (n.hp <= 0) knockOut(n);
  }
  function knockOut(n) {
    n.state = "ko"; n.act = 0; n.koT = 10; n.hostile = false; n.hp = 0;
    addStars(n);
    if (n.type === "gang" && gang.every(g => g.state === "ko")) { popup("GANG DEFEATED!"); if (MC.track) MC.track("gang"); }
    else if (n.spar) { popup("YOU WIN THE SPAR!"); n.spar = false; if (MC.track) MC.track("spar"); }
    else popup("KNOCKOUT!");
  }
  function addStars(n) { const st = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, depthTest: true, transparent: true })); st.scale.set(0.8, 0.8, 1); scene.add(st); n.stars = st; }
  // Someone was knocked flying by a vehicle (from mc-vehicles). Sitting, talking or sunbathing ends; police and
  // the gang don't like being run into by you.
  MC.onKnock = (n, v) => {
    if (n === player) return;
    if (talking === n) closeTalk();
    if (n.bench) { n.bench.taken = false; n.bench = null; }
    n.wind = null; n.hitT = 0; n.block = 0;
    if (n.state === "pause" || n.state === "talk") n.state = n.ring ? "walk" : "idle";
    if (v === player.vehicle) {
      combatT = 4;
      if (n.type === "officer") { n.hostile = false; addWanted(1); }
      else if (n.type === "gang") gangAngry(pick(["Get him!", "He ran into Vinnie!"]));
    }
  };
  function popup(text) { const pop = $("popup"); pop.textContent = text; pop.classList.add("show"); clearTimeout(popup.t); popup.t = setTimeout(() => pop.classList.remove("show"), 1600); }
  function gangAngry(line) {
    for (const g of gang) if (g.state !== "ko" && !g.hostile) { g.hostile = true; g.cool = rr(0.6, 1.6); }
    const g = gang.find(g => g.state !== "ko"); if (g && line) say(g, line);
    combatT = 4;
  }
  function addWanted(k) {
    const before = wanted; wanted = Math.min(3, wanted + k); wantedCool = 18;
    if (wanted > before) { MC.toast(wanted === 1 ? "⭐ Wanted! The police are coming. Get away or they'll arrest you." : `${"⭐".repeat(wanted)} The police want you more!`); dispatchPolice(); }
  }
  MC.addWanted = addWanted;
  MC.wantedLevel = () => wanted;
  // Someone whose vehicle you just stole: they jump out, shout and run off (then leave when you're far away).
  MC.spawnVictim = function (x, z, look, yaw) {
    const n = add("civ", x, z, { look, yaw, state: "walk" });
    n.extra = true; n.flee = 7; n.tough = false;
    say(n, pick(["Hey! That's my ride!", "Help! Police! Thief!", "Give it back!", "Somebody stop them!"]), 3);
    return n;
  };
  function dispatchPolice() {
    const officers = npcs.filter(n => n.type === "officer" && n.state !== "ko" && Math.hypot(n.x - player.x, n.z - player.z) < 90);
    // More stars, more officers (up to 4); extra ones appear out of sight nearby.
    while (officers.length < 1 + wanted) {
      const a = rr(0, 6.28); let x = player.x + Math.cos(a) * 45, z = player.z + Math.sin(a) * 45;
      x = clamp(x, -240, 240); z = clamp(z, -240, 165);
      if (W.hits(x, z, 0.5)) continue;
      const o = add("officer", x, z, { name: pick(["Officer Khan", "Officer Diaz", "Officer Park"]) }); o.extra = true; officers.push(o);
    }
    for (const o of officers) if (o.state !== "ko") o.chase = true;
  }
  function playerHurt(dmg, from) {
    if (MC.input.block && inFront(player.x, player.z, player.yaw, from.x, from.z, 3, 1.2)) { dmg *= 0.25; MC.sfx("click"); }
    else MC.sfx("hurt");
    player.hp -= dmg; hurtT = 5; combatT = 4; MC.shake(0.15);
    $("hurt").classList.add("show"); setTimeout(() => $("hurt").classList.remove("show"), 180);
    if (player.hp <= 0) playerDown("Knocked out! You wake up on a park bench.", W.spots.park);
  }
  function playerDown(msg, spot) {
    player.hp = player.maxHp; attack = null; combatT = 0;
    if (player.vehicle) player.vehicle = null;
    if (player.sitOn) { player.sitOn.taken = false; player.sitOn = null; }
    Object.assign(player, { x: spot.x, z: spot.z, y: W.ground(spot.x, spot.z), vy: 0, mode: "walk", onGround: true });
    MC.unstick(player, 0.35);
    $("speedo").hidden = true;
    for (const n of npcs) { n.hostile = false; n.chase = false; n.spar = false; }
    wanted = 0; koOverlay = 1.2; $("ko").classList.add("show"); setTimeout(() => $("ko").classList.remove("show"), 1400);
    MC.toast(msg, 4000);
    closeTalk();
  }
  function busted() { playerDown("Busted! You spent the night at the police station. Wanted stars cleared.", W.spots.police); }

  // ---------- Path finding (for people chasing you round walls and containers) ----------
  // Breadth-first search on a 1 m grid in a window round the two points. Returns waypoints or null.
  function clearLine(ax, az, bx, bz, r) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.5);
    for (let i = 1; i <= n; i++) { const t = i / n; if (W.hits(ax + (bx - ax) * t, az + (bz - az) * t, r)) return false; }
    return true;
  }
  function findPath(sx, sz, tx, tz) {
    const half = 24, ox = Math.round((sx + tx) / 2) - half, oz = Math.round((sz + tz) / 2) - half, N = half * 2;
    const idx = (i, j) => j * N + i, free = new Int8Array(N * N).fill(-1), prev = new Int32Array(N * N).fill(-1);
    const ok = (i, j) => { if (i < 0 || j < 0 || i >= N || j >= N) return false; const k = idx(i, j); if (free[k] < 0) free[k] = W.hits(ox + i, oz + j, 0.35) ? 0 : 1; return free[k] === 1; };
    const si = Math.round(sx - ox), sj = Math.round(sz - oz), ti = Math.round(tx - ox), tj = Math.round(tz - oz);
    if (si < 0 || sj < 0 || si >= N || sj >= N || ti < 0 || tj < 0 || ti >= N || tj >= N) return null;
    const q = [idx(si, sj)]; prev[idx(si, sj)] = idx(si, sj);
    let found = -1;
    for (let h = 0; h < q.length; h++) {
      const k = q[h], i = k % N, j = (k / N) | 0;
      if (Math.abs(i - ti) <= 1 && Math.abs(j - tj) <= 1) { found = k; break; }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ni = i + di, nj = j + dj, nk = idx(ni, nj);
        if (prev[nk] >= 0 || !ok(ni, nj)) continue;
        if (di && dj && (!ok(i + di, j) || !ok(i, j + dj))) continue;   // no cutting corners
        prev[nk] = k; q.push(nk);
      }
    }
    if (found < 0) return null;
    const pts = []; for (let k = found; prev[k] !== k; k = prev[k]) pts.push([ox + k % N, oz + ((k / N) | 0)]);
    return pts.reverse();
  }
  MC.findPath = findPath;
  // Head for (tx, tz), going round obstacles if the straight line is blocked.
  function chaseTo(n, tx, tz, speed, dt) {
    if (clearLine(n.x, n.z, tx, tz, 0.3)) { n.path = null; return moveNpc(n, tx, tz, speed, dt); }
    n.pathT = (n.pathT || 0) - dt;
    if (!n.path || n.pathT <= 0) { n.path = findPath(n.x, n.z, tx, tz); n.pathT = 0.6; }
    if (!n.path || !n.path.length) return moveNpc(n, tx, tz, speed, dt);
    // Skip waypoints we can already see past.
    while (n.path.length > 1 && clearLine(n.x, n.z, n.path[1][0], n.path[1][1], 0.3)) n.path.shift();
    const [wx, wz] = n.path[0];
    if (Math.hypot(wx - n.x, wz - n.z) < 0.5) n.path.shift();
    return moveNpc(n, wx, wz, speed, dt);
  }

  // ---------- People AI ----------
  const tmp = { x: 0, z: 0, y: 0 };
  // Steering: look ahead before walking. If a post, bin, bench, tree, wall or another person is in the way,
  // try headings fanning out from the straight line (people prefer to pass on their right, like real crowds,
  // so two people walking at each other step aside in opposite directions instead of mirroring).
  const FAN = [0.35, 0.7, 1.05, 1.4, 1.8, 2.3];
  function freeAt(n, x, z, ghost) {
    if (W.hits(x, z, 0.32)) return false;
    if (ghost ? MC.dynamicHitNoPeople(x, z, 0.32, n) : MC.dynamicHit(x, z, 0.32, n)) return false;
    const g = W.ground(x, z); if (g - n.y > 0.55) return false;
    const w = W.water(x, z); if (w !== null && w - g > 0.9) return false;
    return true;
  }
  function headingFree(n, a, look, ghost) {
    const s = Math.sin(a), c = Math.cos(a);
    return freeAt(n, n.x + s * look * 0.5, n.z + c * look * 0.5, ghost) && freeAt(n, n.x + s * look, n.z + c * look, ghost);
  }
  function moveNpc(n, tx, tz, speed, dt) {
    const dx = tx - n.x, dz = tz - n.z, d = Math.hypot(dx, dz);
    if (d < 0.05) { n.move = damp(n.move, 0, 8, dt); n.stuck = 0; return true; }
    const step = Math.min(d, speed * dt);
    const want = Math.atan2(dx, dz), ghost = n.ghostT > 0;
    if (!n.walkTick) n.ghostT = Math.max(0, (n.ghostT || 0) - dt);
    n.walkTick = false;
    const look = Math.min(d, Math.max(0.9, step + 0.5));
    let head = want;
    n.sideT = Math.max(0, (n.sideT || 0) - dt);
    n.pblock = n.pblock || 0;
    if (!headingFree(n, want, look, ghost)) {
      // Only a person in the way (nothing solid)? Step aside on the side away from them, and if they're still
      // there after a moment, squeeze past instead of being herded off course.
      let pref = n.sideT > 0 ? n.side : -1;
      if (!ghost && headingFree(n, want, look, true)) {
        n.pblock += dt;
        let o = null, od = 9;
        for (const m of npcs) { if (m === n) continue; const q = Math.abs(m.x - n.x) + Math.abs(m.z - n.z); if (q < od) { od = q; o = m; } }
        if (o && n.sideT <= 0) pref = (Math.cos(want) * (o.x - n.x) - Math.sin(want) * (o.z - n.z)) > 0 ? -1 : 1;
        if (n.pblock > 0.6) { n.ghostT = 1.5; n.pblock = 0; }
      }
      let found = false;
      for (const off of FAN) {
        for (const sd of [pref, -pref]) {
          if (headingFree(n, want + off * sd, Math.min(look, 1.0), ghost)) { head = want + off * sd; n.side = sd; n.sideT = 1.2; found = true; break; }
        }
        if (found) break;
      }
    }
    else n.pblock = Math.max(0, n.pblock - dt);
    n.yaw += wrapAngle(head - n.yaw) * Math.min(1, dt * 8);
    tmp.x = n.x; tmp.z = n.z; tmp.y = n.y;
    const opts = { extra: ghost ? (x, z) => MC.dynamicHitNoPeople(x, z, 0.3, n) : (x, z) => MC.dynamicMoveHit(n, n.x, n.z, x, z, 0.3), noWater: 0.9 };
    MC.tryMove(n, Math.sin(head) * step, Math.cos(head) * step, 0.3, 0.55, opts);
    let moved = Math.hypot(n.x - tmp.x, n.z - tmp.z);
    if (moved < step * 0.3) {
      // Still pinned (e.g. squeezed between two things): try any heading at all that moves us.
      for (const off of FAN) for (const sd of [1, -1]) {
        if (moved >= step * 0.3) break;
        const a = want + off * sd, bx = n.x, bz = n.z;
        MC.tryMove(n, Math.sin(a) * step, Math.cos(a) * step, 0.3, 0.55, opts);
        moved = Math.hypot(n.x - tmp.x, n.z - tmp.z);
        if (moved >= step * 0.3) { n.side = sd; n.sideT = 1.2; } else { n.x = bx; n.z = bz; }
      }
    }
    n.move = damp(n.move, clamp(moved / dt / 1.4, 0, 1.4), 8, dt);
    n.stuck = moved < step * 0.3 ? n.stuck + dt : 0;
    return d < 0.3;
  }
  // Progress watchdog for anyone walking to a goal: if the distance to the goal hasn't shrunk for a while,
  // escalate: 1) let them squeeze past other people, 2) plan a path round the obstacle, 3) give up on that
  // goal, 4) out of sight, quietly move them to a free spot on their route.
  function watchdog(n, tx, tz, dt) {
    const d = Math.hypot(tx - n.x, tz - n.z);
    if (n.goalX !== tx || n.goalZ !== tz) { n.goalX = tx; n.goalZ = tz; n.bestD = d; n.noProg = 0; n.path = null; return 0; }
    if (d < n.bestD - 0.4) { n.bestD = d; n.noProg = 0; return 0; }
    n.noProg += dt;
    if (n.noProg > 1.5) n.ghostT = 2;
    return n.noProg;
  }
  function walkTo(n, tx, tz, speed, dt) {
    n.ghostT = Math.max(0, (n.ghostT || 0) - dt); n.walkTick = true;
    const np = watchdog(n, tx, tz, dt);
    if (np > 2.5 || (n.path && n.path.length)) {
      n.pathT = (n.pathT || 0) - dt;
      if ((!n.path || n.pathT <= 0) && np > 2.5) { n.path = findPath(n.x, n.z, tx, tz); n.pathT = 3; }
      if (n.path && n.path.length) {
        while (n.path.length > 1 && clearLine(n.x, n.z, n.path[1][0], n.path[1][1], 0.3)) n.path.shift();
        const [wx, wz] = n.path[0];
        if (Math.hypot(wx - n.x, wz - n.z) < 0.5) n.path.shift();
        moveNpc(n, wx, wz, speed, dt);
        return Math.hypot(tx - n.x, tz - n.z) < 0.4;
      }
    }
    return moveNpc(n, tx, tz, speed, dt);
  }
  // Crossing the road: now and then a walker at a block corner crosses straight over to the matching corner of the
  // block across the road and carries on round that one. (Not always looking first: traffic brakes hard for them,
  // but a car that is too close can't stop in time, and they get knocked flying, see mc-knock.js.)
  // Only near you (where it can be seen); travellers keep to their airport loop.
  MC.crossRate = 0.3;   // chance at each corner (tests change it)
  MC.crossings = 0;
  function maybeCross(n, k) {
    if (n.traveller || !n.ring || n.dist > 90 || MC.rand() > MC.crossRate) return;
    const [cx, cz] = n.ring[k], mx = (n.ring[0][0] + n.ring[2][0]) / 2, mz = (n.ring[0][1] + n.ring[2][1]) / 2;
    const opts = [];
    for (const r of rings) {
      if (r === n.ring) continue;
      for (let j = 0; j < 4; j++) {
        const [x, z] = r[j], dx = x - cx, dz = z - cz;
        const acrossX = Math.abs(dz) < 0.05 && Math.abs(dx) > W.ROAD - 2 && Math.abs(dx) < W.ROAD + 10 && Math.sign(dx) === Math.sign(cx - mx);
        const acrossZ = Math.abs(dx) < 0.05 && Math.abs(dz) > W.ROAD - 2 && Math.abs(dz) < W.ROAD + 10 && Math.sign(dz) === Math.sign(cz - mz);
        if (acrossX || acrossZ) opts.push([r, j]);
      }
    }
    if (!opts.length) return;
    const [r, j] = pick(opts);
    n.ring = r; n.wp = j; n.goalX = null; n.path = null; n.noProg = 0; MC.crossings++;
  }
  // Put someone back on a free spot of their walking loop (only used when nobody can see it happen).
  function respawnOnRing(n) {
    const r = n.ring; if (!r) return false;
    for (let k = 0; k < 24; k++) {
      const i = Math.floor(MC.rand() * 4), t = MC.rand(), [ax, az] = r[i], [bx, bz] = r[(i + 1) % 4];
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      if (!W.hits(x, z, 0.45) && !MC.dynamicHit(x, z, 0.45, n) && Math.hypot(x - player.x, z - player.z) > 45) {
        n.x = x; n.z = z; n.y = W.ground(x, z); n.wp = (i + (n.dir > 0 ? 1 : 0)) % 4; n.noProg = 0; n.goalX = null; n.path = null; n.stuck = 0; return true;
      }
    }
    return false;
  }
  function standNpc(n) {
    if (n.bench) { n.bench.taken = false; const b = n.bench; n.bench = null; n.x = b.x + Math.sin(b.yaw) * 1.0; n.z = b.z + Math.cos(b.yaw) * 1.0; MC.unstick(n, 0.3); }
    n.state = "walk"; n.ring = n.ring || ringFor(W.blockAt(n.x, n.z) || walkBlocks[0]);
  }
  function updateNpc(n, dt, t) {
    n.t += dt; n.hitT = Math.max(0, n.hitT - dt); n.cool -= dt; n.block = Math.max(0, (n.block || 0) - dt);
    if (n.bubble) { n.bubbleT -= dt; if (n.bubbleT <= 0) { scene.remove(n.bubble); n.bubble.material.map.dispose(); n.bubble.material.dispose(); n.bubble = null; } }
    const pd = Math.hypot(player.x - n.x, player.z - n.z);
    if (n.fling) {
      // Knocked flying by a vehicle (mc-knock.js): tumble, lie dazed with stars, get up.
      const by = n.fling.by;
      if (MC.knock.step(n, dt, 0.3, { noWater: 0.9 })) {
        n.move = 0;
        if (n.fling.ph !== "air" && !n.stars) addStars(n);
        return;
      }
      if (n.state !== "ko" && n.stars) { scene.remove(n.stars); n.stars = null; }
      n.path = null; n.goalX = null; n.noProg = 0; n.stuck = 0; n.cross = null;
      if (n.state === "lie") { n.state = "idle"; n.home = { x: n.x, z: n.z, yaw: n.yaw }; }
      if (n.state === "ko") return;
      if (n.type === "gang" || n.type === "coach" || n.type === "officer") say(n, pick(["Ow! Watch the road!", "Hey! Who taught you to drive?", "I'm okay... I think."]), 2.5);
      else say(n, pick(["Whoa! I'm okay!", "Ouch! Watch where you're going!", "That was close... I'm fine!", "Hey! Slow down!", "Wheee... I mean, OUCH!"]), 2.5);
      if (by === player.vehicle && n.type === "civ" && !n.hostile) n.flee = 4;
      return;
    }
    if (n.state === "ko") {
      n.act += dt; n.koT -= dt;
      if (n.koT <= 0) {
        n.state = n.trip ? "trip" : n.type === "civ" && n.ring ? "walk" : "idle"; n.hp = n.maxHp * 0.6; scene.remove(n.stars); n.stars = null;
        if (n.type !== "gang" && n.type !== "coach") n.flee = 8;
        say(n, pick(["Ugh... my head.", "What happened?", "Okay, okay, I give up!"]));
        if (n.extra) { n.remove = true; }
      }
      return;
    }
    if (n.hitT > 0) { n.move = damp(n.move, 0, 10, dt); return; }
    // Hostile: close in, circle a little, wind up and strike. Can't reach you in a vehicle or in the water.
    const canReach = MC.onFoot() && player.mode !== "swim";
    if ((n.hostile || n.chase) && canReach) {
      if (pd > (n.type === "officer" ? 120 : 35)) { n.hostile = false; n.chase = false; if (n.type === "gang") say(n, "And stay out!"); return; }
      // Close in from the side you're already on, spread out a little so a group surrounds you.
      const idx = npcs.indexOf(n), reach = n.chase ? 0.9 : 1.15;
      let ang = Math.atan2(n.x - player.x, n.z - player.z) + ((idx % 3) - 1) * 0.5;
      let tx = player.x + Math.sin(ang) * reach, tz = player.z + Math.cos(ang) * reach;
      if (W.hits(tx, tz, 0.3) || !clearLine(tx, tz, player.x, player.z, 0.2)) {
        // That spot is behind something: pick a free spot right next to you instead.
        for (let k = 0; k < 8; k++) { const a = ang + k * 0.785; const x = player.x + Math.sin(a) * reach, z = player.z + Math.cos(a) * reach; if (!W.hits(x, z, 0.3)) { tx = x; tz = z; break; } }
      }
      chaseTo(n, tx, tz, n.chase ? 5.2 : 3.6, dt);
      n.yaw += wrapAngle(Math.atan2(player.x - n.x, player.z - n.z) - n.yaw) * Math.min(1, dt * 10);
      if (n.chase) {
        // Officers arrest you if they hold on to you.
        if (pd < 1.35) { arrestT += dt; if ((n.sayT = (n.sayT || 0) - dt) <= 0) { say(n, pick(["Stop! Police!", "You're under arrest!", "Don't move!"]), 1.5); n.sayT = 3; } }
      } else if (pd < 1.6) {
        // Only two attack at once: the rest circle and wait their turn.
        if (!n.wind && n.cool <= 0 && npcs.filter(o => o.wind).length < 2) { n.wind = { t: 0, kind: MC.rand() < 0.25 ? "kick" : "punch", side: MC.rand() < 0.5 ? -1 : 1 }; }
        if (MC.rand() < 0.01) n.block = 0.8;
      }
      if (n.wind) {
        n.wind.t += dt; const dur = n.wind.kind === "kick" ? 0.8 : 0.6;
        if (!n.wind.hit && n.wind.t > dur * 0.5) {
          n.wind.hit = true;
          if (pd < (n.wind.kind === "kick" ? 1.8 : 1.5) && inFront(n.x, n.z, n.yaw, player.x, player.z, 2, 0.9)) playerHurt(n.type === "coach" ? 6 : n.wind.kind === "kick" ? 11 : 7, n);
        }
        if (n.wind.t > dur) { n.wind = null; n.cool = rr(0.9, 1.8) - (n.type === "coach" ? 0.2 : 0); }
      }
      return;
    }
    if (n.wind) n.wind = null;
    if (n.flee > 0) {
      n.flee -= dt;
      const dx = n.x - player.x, dz = n.z - player.z, d = Math.hypot(dx, dz) || 1;
      moveNpc(n, n.x + dx / d * 3, n.z + dz / d * 3, 4.5, dt);
      if (n.stuck > 0.6) { n.yaw += 1.5; moveNpc(n, n.x + Math.sin(n.yaw) * 2, n.z + Math.cos(n.yaw) * 2, 4.5, dt); }
      return;
    }
    // Dodge a vehicle coming at you. Not everyone notices in time (about half do), and nobody can jump clear of
    // something that is already right on top of them: those get knocked flying (mc-knock.js).
    const pv = player.vehicle;
    const threat = pv && Math.abs(pv.speed) > 4 && Math.hypot(pv.x - n.x, pv.z - n.z) < 9 && inFront(pv.x, pv.z, pv.yaw + (pv.speed < 0 ? Math.PI : 0), n.x, n.z, 9, 0.5) && n.state !== "sit" && n.state !== "swim";
    if (threat && n.dodgeRoll === undefined) n.dodgeRoll = MC.rand() < 0.5 && Math.hypot(pv.x - n.x, pv.z - n.z) > Math.abs(pv.speed) * 0.35 + 2;
    if (threat && n.dodgeRoll) {
      const s = Math.sin(pv.yaw), c = Math.cos(pv.yaw), side = ((n.x - pv.x) * c - (n.z - pv.z) * s) > 0 ? 1 : -1;
      moveNpc(n, n.x + c * side * 2, n.z - s * side * 2, 5, dt);
      if (!n.dodgeSaid) { say(n, pick(["Whoa!", "Watch it!", "Hey, slow down!"]), 1.5); n.dodgeSaid = true; }
      return;
    }
    n.dodgeSaid = false;
    if (!threat) n.dodgeRoll = undefined;
    if (n.state === "talk") { n.move = damp(n.move, 0, 8, dt); n.yaw += wrapAngle(Math.atan2(player.x - n.x, player.z - n.z) - n.yaw) * Math.min(1, dt * 6); return; }
    if (n.state === "sit" || n.state === "lie") { n.move = 0; return; }
    if (n.state === "swim") {
      const s = n.swim;
      if (s.pond) { s.a += dt * 0.12; moveNpcFree(n, W.POND.x + Math.cos(s.a) * 5.5, W.POND.z + Math.sin(s.a) * 5.5, dt, 0.8); }
      else { const tx = n.dir > 0 ? s.x1 : s.x0; if (Math.abs(n.x - tx) < 1) n.dir = -n.dir; moveNpcFree(n, tx, s.z, dt, 1.1); }
      return;
    }
    if (n.state === "trip") { MC.travelStep(n, dt); return; }   // flying in or out (mc-travel.js)
    if (n.state === "walk" && n.ring) {
      const [tx, tz] = n.ring[n.wp];
      if (walkTo(n, tx, tz, n.speed, dt) || Math.hypot(tx - n.x, tz - n.z) < 0.6) { const at = n.wp; n.wp = (n.wp + (n.dir > 0 ? 1 : 3)) % 4; maybeCross(n, at); }
      else if (n.noProg > 6) {
        // Truly boxed in: out of sight, hop to a free spot on the loop; in sight, turn round and go the other way.
        if (!(n.dist > 45 && respawnOnRing(n))) { n.dir = -n.dir; n.wp = (n.wp + (n.dir > 0 ? 1 : 3)) % 4; n.noProg = 0; n.goalX = null; n.path = null; }
      }
      // Now and then stop for a moment (not while squeezing past something, so nobody stands staring at a post).
      if (MC.rand() < dt * 0.02 && n.noProg < 0.3 && !W.hits(n.x, n.z, 1.0)) { n.state = "pause"; n.pauseT = rr(2, 5); }
      return;
    }
    if (n.state === "pause") { n.move = damp(n.move, 0, 8, dt); if ((n.pauseT -= dt) <= 0) n.state = "walk"; return; }
    // Idle: stand near home, return there if pushed.
    if (Math.hypot(n.home.x - n.x, n.home.z - n.z) > 1) walkTo(n, n.home.x, n.home.z, 1.3, dt);
    else { n.move = damp(n.move, 0, 8, dt); n.yaw += wrapAngle(n.home.yaw - n.yaw) * Math.min(1, dt * 2); }
  }
  function moveNpcFree(n, tx, tz, dt, speed) {
    const dx = tx - n.x, dz = tz - n.z, d = Math.hypot(dx, dz); if (d < 0.05) return;
    n.yaw += wrapAngle(Math.atan2(dx, dz) - n.yaw) * Math.min(1, dt * 3);
    n.x += dx / d * Math.min(d, speed * dt); n.z += dz / d * Math.min(d, speed * dt); n.move = 1;
  }
  function placeNpc(n, dt, dist) {
    const m = n.model;
    n.phase += dt * (n.move > 1.1 ? 10 : 6.2) * Math.max(0.15, n.move);
    let mode = "stand", act = 0, s = 1;
    if (n.fling) mode = MC.knock.mode(n.fling);
    else if (n.state === "ko") { mode = "ko"; act = n.act; }
    else if (n.state === "sit") mode = "sit";
    else if (n.state === "swim") mode = "swim";
    else if (n.hitT > 0) mode = "hit";
    else if (n.wind) { mode = n.wind.kind; act = n.wind.t / (n.wind.kind === "kick" ? 0.8 : 0.6); s = n.wind.side; }
    else if (n.block > 0) mode = "block";
    else if (n.state === "talk") mode = "talk";
    else if (n.state === "lie") mode = "lie";
    else if (n.phone && n.move < 0.2) mode = "phone";
    else if (n.chat && n.move < 0.2 && Math.sin(n.t * 0.7 + n.phase) > 0) mode = "talk";
    const y = n.state === "swim" ? (n.swim.pond ? W.POND.y : W.SEA_Y) - 0.66 : n.state === "sit" ? W.ground(n.x, n.z) : n.y;
    m.position.set(n.x, y, n.z); m.rotation.y = n.yaw;
    m.userData.suitcase = !!n.bag;
    P.pose(m, { mode, act, side: s, phase: n.fling ? n.t * 4 : n.phase, move: Math.min(1, n.move), run: n.move > 1.1, guard: (n.hostile || n.chase) && mode === "stand" });
    if (n.fling) MC.knock.body(m, n.fling);
    P.lod(m, dist);
    if (n.bubble) n.bubble.position.set(n.x, y + 2.3, n.z);
    if (n.stars) { n.stars.position.set(n.x - Math.sin(n.yaw) * 0.9, y + 0.6, n.z - Math.cos(n.yaw) * 0.9); n.stars.material.rotation += dt * 3; }
  }

  // ---------- Per-frame ----------
  let arrestT = 0, frame = 0;
  const order = [], crowd = P.crowd(400), crowdM = new THREE.Matrix4(), cpos = new THREE.Vector3(), cq = new THREE.Quaternion(), cup = new THREE.Vector3(0, 1, 0), csc = new THREE.Vector3(), ccol = new THREE.Color();
  MC.crowd = crowd;
  for (const m of crowd.all) { m.receiveShadow = true; scene.add(m); }
  const shadowNear = 28, visFar = Math.min(170, Q.draw * 0.5);
  MC.systems.push({
    update(dt, t) {
      frame++;
      const inp = MC.input;
      if (inp.punch) startAttack("punch");
      if (inp.kick) startAttack("kick");
      if (attack) { attack.t += dt; if (!attack.done && attack.t >= attack.hitAt) { attack.done = true; playerHits(); } if (attack.t >= attack.dur) attack = null; }
      combatT = Math.max(0, combatT - dt);
      // Health comes back when you stay out of fights.
      hurtT -= dt; if (hurtT <= 0 && player.hp < player.maxHp) player.hp = Math.min(player.maxHp, player.hp + 6 * dt);
      // Gang turf: walk into their yard and they warn you, then attack.
      const wd = Math.hypot(player.x - wh.x, player.z - wh.z);
      if (wd < 16 && MC.onFoot() && !gang.some(g => g.hostile)) {
        turfT += dt;
        if (turfT > 0.2 && !turfWarned) { const g = gang.find(g => g.state !== "ko"); if (g) say(g, "Hey! Get out of our yard!", 3); turfWarned = true; MC.toast("You're on gang turf. Leave, or get ready to fight!"); }
        if (turfT > 5) gangAngry("You were warned!");
      } else if (wd > 22) { turfT = 0; turfWarned = false; }
      // Police: arrests, and the stars fade if you get away.
      arrestT = Math.max(0, arrestT - dt * 0.5);
      if (arrestT > 1.3) { arrestT = 0; busted(); }
      if (wanted > 0) {
        const near = npcs.some(n => n.type === "officer" && n.chase && n.state !== "ko" && Math.hypot(n.x - player.x, n.z - player.z) < 35);
        if (!near) { wantedCool -= dt; if (wantedCool <= 0) { wanted--; wantedCool = 15; if (wanted === 0) { MC.toast("You lost the police. Wanted stars cleared."); for (const n of npcs) n.chase = false; } } }
      } else for (const n of npcs) if (n.chase) n.chase = false;
      $("wanted").textContent = wanted ? "⭐".repeat(wanted) + "☆".repeat(3 - wanted) : "";
      // Close the talk box if you walk away.
      if (talking && (Math.hypot(talking.x - player.x, talking.z - player.z) > 4 || player.vehicle)) closeTalk();
      // Update everyone. Far people update less often (cheaper).
      for (const n of npcs) {
        const d = Math.hypot(n.x - player.x, n.z - player.z);
        n.dist = d; n.acc = (n.acc || 0) + dt;
        const every = d < 60 || n.hostile || n.chase || n.fling ? 1 : d < 140 ? 3 : 8;
        if (frame % every !== 0) continue;
        const sdt = Math.min(n.acc, 0.25); n.acc = 0; n.lastDt = sdt;
        updateNpc(n, sdt, t);
        if (n.hostile) MC.mapMarkers.push({ x: n.x, z: n.z, color: "#fa5252", r: 3 });
        else if (n.chase) MC.mapMarkers.push({ x: n.x, z: n.z, color: "#4dabf7", r: 3 });
      }
      // Detail levels: the nearest people get the full model, the rest of the visible crowd is instanced.
      order.length = 0; for (const n of npcs) if (n.dist < visFar) order.push(n);
      order.sort((a, b) => a.dist - b.dist);
      let full = 0, ci = 0;
      const upright = n => !n.fling && (n.state === "walk" || n.state === "pause" || n.state === "idle" || n.state === "talk" || n.state === "trip");
      for (const n of npcs) n.lod = 0;
      for (const n of order) {
        const fighter = n.hostile || n.chase || n.state === "ko" || n.bubble || n.fling;
        if (fighter || (n.dist < Q.near && full < Q.maxFull) || (!upright(n) && n.dist < Q.near * 1.8 && full < Q.maxFull + 8)) { n.lod = 2; full++; }
        else if (upright(n) && ci < crowd.body.instanceMatrix.count) {
          n.lod = 1;
          const bob = n.move > 0.1 ? Math.abs(Math.sin(n.phase)) * 0.04 : 0;
          n.phase += dt * 6 * Math.min(1, n.move);
          crowdM.compose(cpos.set(n.x, n.y + bob, n.z), cq.setFromAxisAngle(cup, n.yaw), csc.setScalar(n.model.userData.scale));
          n.ci = ci; crowd.set(ci, crowdM, n.phase, n.move, n.model.userData.top, n.model.userData.skin, n.model.userData.pal[2].getHex(), P.rain && n.move < 1.1, n.bag);
          ci++;
        }
      }
      crowd.finish(ci);
      for (const n of npcs) {
        const vis = n.lod === 2;
        if (n.model.visible !== vis) n.model.visible = vis;
        if (vis) {
          placeNpc(n, n.lastDt || dt, n.dist);
          const cast = n.dist < shadowNear;
          if (n.cast !== cast) { n.cast = cast; for (const m of n.model.userData.parts) m.castShadow = cast; }
        }
      }
      // Officers called in for the chase go home when they're done.
      for (let i = npcs.length - 1; i >= 0; i--) { const n = npcs[i]; if (n.remove || (n.extra && !n.chase && Math.hypot(n.x - player.x, n.z - player.z) > 60)) { scene.remove(n.model); if (n.bubble) scene.remove(n.bubble); if (n.stars) scene.remove(n.stars); npcs.splice(i, 1); } }
      // POW sprites fade.
      for (let i = pows.length - 1; i >= 0; i--) { const p = pows[i]; p.t -= dt; p.s.material.opacity = Math.max(0, p.t / 0.45); p.s.scale.multiplyScalar(1 + dt * 1.5); if (p.t <= 0) { scene.remove(p.s); p.s.material.dispose(); pows.splice(i, 1); } }
      // Foe health bar.
      foe.t -= dt;
      const fb = $("foe");
      if (foe.n && foe.t > 0 && foe.n.state !== "ko") { fb.hidden = false; $("foe-name").textContent = foe.n.name; $("foe-fill").style.width = `${clamp(foe.n.hp / foe.n.maxHp, 0, 1) * 100}%`; }
      else fb.hidden = true;
    },
  });
  // ---------- Airport sensor gate ----------
  // Each lane's boom arm lifts when anyone (you, a walker or any vehicle) is inside its sensor zone, from the road
  // side or the airport side, and drops again a couple of seconds after the zone is clear. Faster vehicles are seen
  // from further away so the arm is up before they reach it. A lane with its arm down is solid (W.gateHit).
  {
    const G = W.GATE;
    const stripes = (() => { const [c, g] = MC.canvas(256, 16); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#f8f9fa" : "#e03131"; g.fillRect(i * 32, 0, 32, 16); } return MC.tex(c, false); })();
    const armMat = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.5 });
    const lampOn = c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.2 });
    const red = lampOn(0xff2a1a), green = lampOn(0x20e060);
    G.arms = G.pivots.map(pv => {
      const pivot = new THREE.Group(); pivot.position.set(pv.x, pv.y, pv.z);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(pv.len, 0.12, 0.1), armMat); arm.position.x = pv.dir * pv.len / 2; arm.castShadow = true; pivot.add(arm);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), red); lamp.position.set(pv.x, 1.48, pv.z);
      scene.add(pivot); scene.add(lamp);
      return { pivot, lamp, pv, hold: 0 };
    });
    const inZone = (k, x, z, reach) => {
      const [x0, x1] = G.lanes[k];
      return x > x0 - 1.8 && x < x1 + 1.8 && Math.abs(z - G.armZ) < reach;
    };
    MC.systems.push({
      update(dt) {
        const vs = (window.MetroCity && window.MetroCity.vehicles) || [];
        G.arms.forEach((a, k) => {
          let want = false;
          if (MC.onFoot() && inZone(k, player.x, player.z, 6)) want = true;
          for (let i = 0; i < vs.length && !want; i++) { const v = vs[i]; if (inZone(k, v.x, v.z, 10 + Math.abs(v.speed || 0) * 1.3)) want = true; }
          for (let i = 0; i < npcs.length && !want; i++) { const n = npcs[i]; if (inZone(k, n.x, n.z, 5)) want = true; }
          if (want) a.hold = 2.2; else a.hold -= dt;
          const target = a.hold > 0 ? 1 : 0, o = G.open[k];
          G.open[k] = target ? Math.min(1, o + dt / 0.9) : Math.max(0, o - dt / 1.6);
          // Ease in and out so the arm swings like a real boom barrier.
          const e = G.open[k] * G.open[k] * (3 - 2 * G.open[k]);
          a.pivot.rotation.z = a.pv.dir * e * 1.45;
          a.lamp.material = G.open[k] > 0.95 ? green : red;
          if (target && o === 0 && Math.hypot(player.x - a.pv.x, player.z - a.pv.z) < 30) MC.sfx && MC.sfx("click");
        });
      },
    });
  }

  // For the air travel system (mc-travel.js).
  MC.npcKit = { add, walkTo, moveNpcFree, rings, clearLine, closeTalk, say, isTalking: n => talking === n };

  let turfT = 0, turfWarned = false;
  void koOverlay;
  Object.assign(window.MetroCity, { npcs, openTalk, closeTalk, hitNpc, wanted: () => wanted, gang });
})();
