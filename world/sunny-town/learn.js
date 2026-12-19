// Sunny Town learning: the hands-on cashier job, school lessons (road safety, reading signs, weather)
// and the word signs that stand around town. town.js uses these through window.TownLearn.
(function () {
  "use strict";
  const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // One right answer and two wrong ones, mixed up.
  const choose = (prompt, right, wrongs, show = "") =>
    ({ prompt, show, choices: shuffle([{ label: right, ok: true }, ...shuffle(wrongs.slice()).slice(0, 2).map(w => ({ label: w, ok: false }))]), answerText: right });
  const band = s => s < 6 ? 0 : s < 12 ? 1 : 2;   // 3-7, 7-11, 11-14

  // ---------- Signs around town ----------
  // x, y: the tile the town tries first (it moves the sign to the nearest free lawn).
  const SIGNS = [
    { id: "stop", word: "STOP", icon: "🛑", shape: "octagon", bg: "#e03131", fg: "#fff", x: 32, y: 21, meaning: "Stop and wait until it is safe to go." },
    { id: "school", word: "SCHOOL", icon: "🏫", shape: "triangle", bg: "#fff", fg: "#1a1f36", rim: "#e03131", x: 13, y: 7, meaning: "Children are near, so drivers must go slowly." },
    { id: "cross", word: "CROSS HERE", icon: "🦓", shape: "square", bg: "#1971c2", fg: "#fff", x: 27, y: 7, meaning: "This is a safe place to cross the road." },
    { id: "slow", word: "SLOW", icon: "🐢", shape: "diamond", bg: "#fcc419", fg: "#1a1f36", x: 47, y: 38, meaning: "Go slowly here." },
    { id: "beach", word: "BEACH", arrow: "⬇", icon: "🏖️", shape: "arrow", bg: "#fff3bf", fg: "#1864ab", x: 12, y: 38, meaning: "The beach is this way." },
    { id: "hospital", word: "HOSPITAL", arrow: "➜", icon: "🏥", shape: "arrow", bg: "#fff", fg: "#c92a2a", x: 51, y: 20, meaning: "The hospital is this way." },
    { id: "quiet", word: "QUIET", icon: "🤫", shape: "round", bg: "#e7f5ff", fg: "#1864ab", rim: "#1864ab", x: 60, y: 19, meaning: "Please be quiet. People are resting." },
    { id: "swim", word: "SWIM HERE", icon: "🏊", shape: "square", bg: "#0b7285", fg: "#fff", x: 40, y: 41, meaning: "Swim here, inside the buoys, where the lifeguard can see you." },
    { id: "bin", word: "BIN IT", icon: "♻️", shape: "round", bg: "#2b8a3e", fg: "#fff", rim: "#fff", x: 17, y: 20, meaning: "Put your litter in the bin." },
    { id: "farm", word: "FARM", arrow: "➜", icon: "🐄", shape: "arrow", bg: "#fff", fg: "#a61e1e", x: 52, y: 29, meaning: "Sunny Farm is this way." },
  ];
  // Draws a sign board on a 2D canvas, centred on cx, cy, w pixels wide.
  function drawBoard(g, s, cx, cy, w) {
    const h = s.shape === "arrow" || s.shape === "square" ? w * 0.5 : w, r = w / 2;
    g.save(); g.translate(cx, cy);
    g.beginPath();
    if (s.shape === "octagon") for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    else if (s.shape === "triangle") { g.moveTo(0, -r); g.lineTo(r, r * 0.8); g.lineTo(-r, r * 0.8); }
    else if (s.shape === "diamond") { g.moveTo(0, -r); g.lineTo(r, 0); g.lineTo(0, r); g.lineTo(-r, 0); }
    else if (s.shape === "round") g.arc(0, 0, r, 0, Math.PI * 2);
    else { const x = -w / 2, y = -h / 2, k = h * 0.18; g.moveTo(x + k, y); g.arcTo(x + w, y, x + w, y + h, k); g.arcTo(x + w, y + h, x, y + h, k); g.arcTo(x, y + h, x, y, k); g.arcTo(x, y, x + w, y, k); }
    g.closePath();
    g.fillStyle = s.bg; g.fill();
    g.lineWidth = Math.max(1.5, w * 0.06); g.strokeStyle = s.rim || (s.bg === "#fff" ? "#495057" : "#fff"); g.stroke();
    g.fillStyle = s.fg; g.textAlign = "center"; g.textBaseline = "middle";
    const text = s.arrow ? `${s.word} ${s.arrow}` : s.word;
    const fs = Math.min(h * 0.42, w * 1.5 / Math.max(3, text.length));
    g.font = `900 ${fs}px 'Trebuchet MS', 'Segoe UI', sans-serif`;
    g.fillText(text, 0, s.shape === "triangle" ? r * 0.25 : 0, w * 0.86);
    g.restore();
  }

  // ---------- School lessons ----------
  // Each lesson gives 5 questions from a pool that fits the player's age, without repeats in one lesson.
  function lesson(def) {
    let bag = [];
    return Object.assign(def, {
      start() { bag = []; },
      q(s) {
        if (!bag.length) bag = shuffle(def.pool(band(s), s).slice());
        return bag.pop()();
      },
    });
  }
  const ROAD = lesson({
    key: "lesson-road", verb: "Take the", title: "Road Safety Lesson", icon: "🚸", teach: "Stop, look, listen and cross safely",
    pool(b) {
      const young = [
        () => choose("Where is the safest place to cross the road?", "🦓 At the zebra crossing", ["🚗 Between parked cars", "🌀 On a bend", "🏃 Anywhere, if I run fast"]),
        () => choose("What do you do first, before you cross?", "🛑 Stop at the kerb", ["🏃 Run across", "📱 Look at a phone", "⚽ Kick a ball"]),
        () => choose("Before you cross, where do you look?", "👀 Both ways, more than once", ["🙈 Nowhere", "⬆️ Up at the sky", "👟 At my shoes"]),
        () => choose("The little man is red. What do you do?", "✋ Wait", ["🏃 Go", "💃 Dance across", "🛹 Skate across"], "🔴🚶"),
        () => choose("The little man is green. What do you do?", "👀 Look, then cross", ["🙈 Close my eyes", "🛌 Lie down", "⏳ Wait for red"], "🟢🚶"),
        () => choose("Who should hold your hand near busy roads?", "🧑 A grown-up", ["🐶 A puppy", "🎈 A balloon", "🧸 A teddy"]),
        () => choose("Your ball rolls into the road. What should you do?", "🙋 Ask a grown-up to get it", ["🏃 Run after it", "🚗 Stop the cars", "🦘 Jump in"], "⚽"),
        () => choose("What should you wear when you ride a bike?", "⛑️ A helmet", ["👑 A crown", "🎩 A top hat", "🕶️ Only sunglasses"], "🚲"),
        () => choose("In a car, what do you always wear?", "🔒 A seatbelt", ["🧣 A scarf", "🧤 Gloves", "🎒 A school bag"], "🚗"),
        () => choose("It is dark. What helps drivers see you?", "✨ Bright or shiny clothes", ["🖤 All black clothes", "🫥 Hiding", "🌑 No lights"], "🌙"),
      ];
      const mid = [
        () => choose("Why should you not cross between parked cars?", "Drivers can't see you", ["It is too slow", "Cars like it", "It is always fine"]),
        () => choose("Sunny Town cars drive on the LEFT. When you step off the kerb, the nearest cars come from your…", "Right", ["Left", "Back", "Nowhere"], "⬅️🚗"),
        () => choose("Why should you walk, not run, across the road?", "So you don't trip and can keep looking", ["Running is against the law", "Cars go faster", "To get tired"]),
        () => choose("What does \"Stop, look, listen, think\" help you do?", "Cross the road safely", ["Bake a cake", "Win a race", "Find the beach"]),
        () => choose("A car is 30 m away and goes 10 m every second. How long until it reaches you?", "3 seconds", ["10 seconds", "30 seconds", "1 second"], "🚗 ➡️ 30 m"),
        () => choose("Why is listening important when you cross?", "You can hear cars you can't see yet", ["Cars sing songs", "It is not important", "To hear birds"], "👂"),
        () => choose("Where is the best place to wait to cross?", "On the pavement, back from the kerb", ["In the middle of the road", "Behind a bus", "On the white lines"]),
        () => choose("A car has stopped to let you cross. What should you still do?", "Check other lanes are clear too", ["Run without looking", "Wave and walk slowly in the middle", "Nothing"]),
      ];
      const old = [
        () => choose("At 20 mph a car needs about 12 m to stop. At 30 mph about 23 m. Why are school roads 20 mph?", "Cars can stop in a shorter distance", ["It saves petrol only", "Signs are cheaper", "Children drive there"], "🏫 20"),
        () => choose("A driver needs 0.7 s to react. At 14 m/s, how far does the car go before braking starts?", "About 10 m", ["About 2 m", "About 30 m", "About 50 m"]),
        () => choose("Why does rain make crossing more dangerous?", "Wet roads make cars need longer to stop", ["Rain makes cars faster", "Drivers like rain", "It doesn't"], "🌧️"),
        () => choose("Why are headphones risky when crossing?", "You can't hear cars coming", ["They make you taller", "Cars can hear them", "They're too heavy"], "🎧"),
        () => choose("A car going twice as fast needs about how much braking distance?", "About 4 times as much", ["The same", "Half as much", "Twice as much"], "📈"),
        () => choose("Why should you make eye contact with a driver before crossing?", "To be sure they have seen you", ["To be polite only", "To see their car", "It is a game"], "👀"),
        () => choose("Which is the safest choice at night?", "Wear something reflective and cross at a lit crossing", ["Cross anywhere quickly", "Wear dark clothes", "Cross between parked vans"], "🌙"),
      ];
      return b === 0 ? young : b === 1 ? [...mid, ...young.slice(0, 3)] : [...old, ...mid.slice(0, 4)];
    },
  });
  const readMeaning = s => `${s.icon} ${s.meaning.split(".")[0]}`;
  const SIGNS_LESSON = lesson({
    key: "lesson-signs", verb: "Take the", title: "Reading Signs Lesson", icon: "📖", teach: "Reading the word signs around town",
    pool(b) {
      const other = s => SIGNS.filter(o => o !== s);
      const young = SIGNS.map(s => () => choose("Read the sign. Which picture matches?", `${s.icon} ${s.word.toLowerCase()}`, other(s).map(o => `${o.icon} ${o.word.toLowerCase()}`), `🪧 ${s.word}`));
      const mid = SIGNS.map(s => () => choose(`The sign says "${s.word}". What does it mean?`, readMeaning(s), other(s).map(readMeaning), `🪧 ${s.word}`));
      const spell = [["🏫", "SCHOOL", "SKOOL", "SCOOL"], ["🏥", "HOSPITAL", "HOSPITLE", "HOSPIDAL"], ["🤫", "QUIET", "QWIET", "QUITE"], ["🏖️", "BEACH", "BEECH", "BEECHE"], ["🦓", "CROSS", "KROSS", "CROS"]];
      const old = [
        ...spell.map(([ic, r, ...w]) => () => choose("Which word is spelled correctly on this sign?", r, w, `🪧 ${ic} ?`)),
        () => choose("Which sign gives an ORDER (something you must do)?", "🛑 STOP", ["🏥 HOSPITAL ➜", "🏖️ BEACH ⬇", "🐄 FARM ➜"]),
        () => choose("Which sign gives DIRECTIONS?", "🏥 HOSPITAL ➜", ["🛑 STOP", "🐢 SLOW", "🤫 QUIET"]),
        () => choose("Why is the STOP sign an octagon (8 sides)?", "So drivers know it even from behind or in snow", ["Octagons are cheaper", "It looks like a flower", "No reason"], "🛑"),
        () => choose("Why are warning signs often triangles?", "The shape warns of danger ahead", ["They fit on poles", "Triangles are tasty", "To point at the sky"], "⚠️"),
      ];
      return b === 0 ? young : b === 1 ? [...mid, ...young.slice(0, 2)] : [...old, ...mid.slice(0, 5)];
    },
  });
  const WEATHER = lesson({
    key: "lesson-weather", verb: "Take the", title: "Weather Lesson", icon: "🌦️", teach: "Rain, clouds, sun and the water cycle",
    pool(b) {
      const young = [
        () => choose("It is raining. What should you wear?", "🧥 A raincoat and boots", ["🩱 A swimsuit only", "🧤 Oven gloves", "👑 A crown"], "🌧️"),
        () => choose("It is sunny and hot. What keeps you safe?", "🧴 Sun cream, a hat and water", ["🧥 Three coats", "🧣 A scarf", "🍦 Ten ice creams"], "☀️"),
        () => choose("Where does rain come from?", "☁️ Clouds", ["🌳 Trees", "🏠 Houses", "🚗 Cars"], "🌧️"),
        () => choose("What can you see when the sun shines through rain?", "🌈 A rainbow", ["⭐ Stars", "🌙 The moon", "🎈 Balloons"]),
        () => choose("Which picture shows a cloudy day?", "☁️", ["☀️", "🌈", "⭐"]),
        () => choose("What do plants need to grow?", "💧 Rain and ☀️ sun", ["🍬 Sweets", "📺 TV", "🧦 Socks"], "🌱"),
        () => choose("Which animals love the rain?", "🦆 Ducks", ["🐫 Camels", "🐈 Most cats", "🐝 Bees"], "🌧️"),
      ];
      const mid = [
        () => choose("The sun warms the sea and water rises into the air as vapour. What is this called?", "Evaporation", ["Condensation", "Freezing", "Melting"], "☀️🌊⬆️"),
        () => choose("Water vapour cools high up and makes clouds. What is this called?", "Condensation", ["Evaporation", "Erosion", "Boiling"], "☁️"),
        () => choose("Rain, snow and hail falling from clouds are called…", "Precipitation", ["Evaporation", "Pollination", "Gravity"], "🌧️❄️"),
        () => choose("What do we use to measure temperature?", "A thermometer", ["A rain gauge", "A ruler", "A compass"], "🌡️"),
        () => choose("What do we use to measure how much rain fell?", "A rain gauge", ["A thermometer", "A clock", "A scale"], "🌧️📏"),
        () => choose("Which temperature is the coldest?", "-2 °C", ["5 °C", "12 °C", "0 °C"], "🌡️"),
        () => choose("Grey, heavy clouds usually mean…", "Rain might be coming", ["It will be very sunny", "It is night", "Snow in summer"], "☁️"),
      ];
      const old = [
        () => choose("Rain: 4 mm on Monday, 10 mm on Tuesday, 7 mm on Wednesday. What is the mean rainfall?", "7 mm", ["10 mm", "21 mm", "6 mm"], "🌧️📊"),
        () => choose("The temperature went from -3 °C to 8 °C. How much did it rise?", "11 °C", ["5 °C", "8 °C", "3 °C"], "🌡️"),
        () => choose("You see lightning before you hear thunder because…", "Light travels faster than sound", ["Thunder is shy", "Sound travels faster", "Eyes are closer"], "⚡"),
        () => choose("You hear thunder 6 s after the flash. Sound travels about 1 km every 3 s. How far away is the storm?", "About 2 km", ["About 6 km", "About 18 km", "About 0.5 km"], "⚡🔊"),
        () => choose("Why are rain clouds dark underneath?", "They are thick with drops that block sunlight", ["They are dirty", "They are made of smoke", "They are far away"], "☁️"),
        () => choose("What powers the water cycle?", "Heat from the sun", ["The moon", "Wind turbines", "Rivers"], "☀️🔄"),
      ];
      return b === 0 ? young : b === 1 ? [...mid, ...young.slice(0, 3)] : [...old, ...mid.slice(0, 4)];
    },
  });

  // ---------- Hands-on cashier (Supermarket) ----------
  // A shopper buys something and pays. You tap real coins into the tray to give the right change.
  const ITEMS = [["🍎", "apple"], ["🍌", "banana"], ["🥕", "carrot"], ["🧃", "juice"], ["🍞", "bread"], ["🧀", "cheese"], ["🥛", "milk"], ["🍪", "cookies"], ["🧁", "cupcake"], ["🥚", "eggs"]];
  const art = n => ["apple", "banana", "carrot", "cupcake"].includes(n) ? (/^[aeiou]/.test(n) ? "an " : "a ") + n : n;
  function makeTill(s) {
    const pence = s >= 12, fmt = v => pence ? (v >= 100 ? `£${(v / 100).toFixed(2)}` : `${v}p`) : `${v}`;
    const coinName = v => pence ? (v >= 100 ? `£${v / 100}` : `${v}p`) : `${v}`;
    let coins, price, paid, items, mode = "change";
    if (s < 3) { mode = "count"; coins = [1]; price = ri(1, s < 1 ? 3 : 5); paid = price; items = [pick(ITEMS)]; }
    else if (s < 6) { coins = [1, 2, 5]; paid = 10; price = ri(1, 9); items = [pick(ITEMS)]; }
    else if (s < 9) { coins = [1, 2, 5, 10, 20]; paid = s < 7 ? 20 : pick([20, 50]); price = ri(3, paid - 1); items = [pick(ITEMS)]; }
    else if (s < 12) {
      coins = [1, 2, 5, 10, 20, 50]; const two = shuffle(ITEMS.slice()).slice(0, 2), a = ri(4, 30), b = ri(4, 30);
      price = a + b; paid = price < 50 ? 50 : 100; items = two.map((it, i) => [...it, i ? b : a]);
    } else {
      coins = s < 13 ? [5, 10, 20, 50, 100, 200, 500] : [1, 2, 5, 10, 20, 50, 100, 200, 500];
      const step = s < 13 ? 5 : 1, two = shuffle(ITEMS.slice()).slice(0, 2), a = ri(30, 650 / step | 0) * step, b = ri(20, 450 / step | 0) * step;
      price = a + b; paid = price < 500 ? 500 : price < 1000 ? 1000 : 2000; items = two.map((it, i) => [...it, i ? b : a]);
    }
    const target = mode === "count" ? price : paid - price;
    // The fewest coins that make the change (greedy works for these coin sets).
    const fewest = []; { let left = target; for (const c of coins.slice().reverse()) while (left >= c) { fewest.push(c); left -= c; } }
    const item = items[0];
    const show = mode === "count" ? `${item[0]} = ${"🪙".repeat(price)}`
      : items.length > 1 ? items.map(([ic, , p]) => `${ic} ${fmt(p)}`).join("  +  ") : `${item[0]} ${fmt(price)}`;
    const costs = /s$/.test(item[1]) ? "cost" : "costs";
    const prompt = mode === "count" ? `The ${item[1]} ${costs} ${price} coin${price > 1 ? "s" : ""}. Put ${price} coin${price > 1 ? "s" : ""} in the tray.`
      : items.length > 1 ? `The shopper buys ${art(items[0][1])} and ${art(items[1][1])} and pays with ${fmt(paid)}. Give the right change.`
        : `The ${item[1]} ${costs} ${fmt(price)}. The shopper pays with ${fmt(paid)}. Give the right change.`;
    return {
      prompt, show, answerText: fmt(target), target, coins, fewest, mode,
      render(box, done) {
        const wrap = document.createElement("div"); wrap.className = "till";
        wrap.dataset.change = target;
        const info = document.createElement("div"); info.className = "till-info";
        if (mode === "change") info.innerHTML = `<span>🧾 Price <b>${fmt(price)}</b></span><span>💵 Paid <b>${fmt(paid)}</b></span><span>🤔 Change <b>?</b></span>`;
        const tray = document.createElement("div"); tray.className = "till-tray"; tray.setAttribute("aria-label", "Change tray");
        const sum = document.createElement("p"); sum.className = "till-sum";
        const given = [];
        const coinEl = (v, tag) => { const b = document.createElement(tag); b.className = `coin coin-${coins.indexOf(v)}${pence && v >= 500 ? " big" : ""}`; b.textContent = coinName(v); b.dataset.v = v; return b; };
        const redraw = () => {
          tray.innerHTML = "";
          given.forEach((v, i) => { const c = coinEl(v, "button"); c.type = "button"; c.title = "Take this coin back"; c.onclick = () => { given.splice(i, 1); redraw(); }; tray.appendChild(c); });
          if (!given.length) tray.appendChild(Object.assign(document.createElement("small"), { textContent: "Tap coins to put them here" }));
          const total = given.reduce((a, b) => a + b, 0);
          sum.textContent = `In the tray: ${fmt(total)}`;
          give.disabled = !given.length;
        };
        const purse = document.createElement("div"); purse.className = "till-coins";
        coins.forEach(v => { const b = coinEl(v, "button"); b.type = "button"; b.setAttribute("aria-label", `Add ${coinName(v)}`); b.onclick = () => { if (given.length < 30) { given.push(v); window.TownAudio && window.TownAudio.play("coin"); redraw(); } }; purse.appendChild(b); });
        const row = document.createElement("div"); row.className = "till-row";
        const clear = document.createElement("button"); clear.type = "button"; clear.className = "btn-town alt"; clear.textContent = "↩️ Clear";
        clear.onclick = () => { given.length = 0; redraw(); };
        const give = document.createElement("button"); give.type = "button"; give.className = "btn-town till-give"; give.textContent = mode === "count" ? "✅ Done" : "✅ Give change";
        give.onclick = () => {
          wrap.querySelectorAll("button").forEach(b => { b.disabled = true; });
          const total = given.reduce((a, b) => a + b, 0), ok = total === target;
          const best = ok && mode === "change" && given.length === fewest.length && fewest.length > 1;
          if (ok) done(true, mode === "count" ? `Yes! ${target} coins.` : `Right! ${fmt(target)} change.${best ? " And you used the fewest coins! +1 bonus coin" : ""}`, best ? 1 : 0);
          else if (mode === "count") done(false, `You put ${total}. The ${item[1]} ${costs} ${target}. Count them: ${Array.from({ length: target }, (_, i) => i + 1).join(", ")}.`);
          else done(false, `You gave ${fmt(total)}, but the change is ${fmt(target)}. Count on from ${fmt(price)} up to ${fmt(paid)}. One way: ${fewest.map(fmt).join(" + ")}.`);
        };
        row.append(clear, give);
        wrap.append(info, tray, sum, purse, row);
        box.appendChild(wrap);
        redraw();
        return give;
      },
    };
  }
  const TILL = {
    key: "till", verb: "Work as", title: "Cashier", icon: "🧾", teach: "Give the right change with real coins",
    q: s => makeTill(s),
  };

  window.TownLearn = { SIGNS, drawBoard, TILL, LESSONS: [ROAD, SIGNS_LESSON, WEATHER], EXTRA: { market: [TILL], school: [ROAD, SIGNS_LESSON, WEATHER] }, makeTill, band };
})();
