// Sunny Town jobs and shops. Each job makes questions that fit the player's age and level (skill 0 to 14).
(function () {
  "use strict";
  const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const rep = (e, n) => Array(n).fill(e).join("");

  // Number question with near-miss wrong answers.
  function num(prompt, answer, { show = "", unit = "", spread = 3 } = {}) {
    const set = new Set([answer]);
    let guard = 0;
    while (set.size < 3 && guard++ < 50) {
      const w = answer + pick([-1, 1]) * ri(1, spread);
      if (w >= 0 && w !== answer) set.add(Math.round(w * 100) / 100);
    }
    const fmt = v => unit === "£" ? `£${v.toFixed(2)}` : `${v}${unit}`;
    return { prompt, show, choices: shuffle([...set]).map(v => ({ label: fmt(v), ok: v === answer })), answerText: fmt(answer) };
  }
  // Picture or word question with one right answer.
  function choose(prompt, right, wrongs, show = "") {
    return { prompt, show, choices: shuffle([{ label: right, ok: true }, ...shuffle(wrongs.slice()).slice(0, 2).map(w => ({ label: w, ok: false }))]), answerText: right };
  }

  const JOBS = {
    bakery: {
      title: "Baker's Helper", icon: "👩‍🍳", teach: "Counting, adding, times tables and fractions",
      q(s) {
        if (s < 3) { const n = ri(1, s < 1 ? 3 : 5), e = pick(["🧁", "🍪", "🥐", "🍩"]); return num(`How many treats are on the tray?`, n, { show: rep(e, n), spread: 2 }); }
        if (s < 6) { const need = ri(3, 9), have = ri(1, need - 1); return num(`The recipe needs ${need} eggs. You have ${have}. How many more eggs do you need?`, need - have, { show: rep("🥚", have) }); }
        if (s < 9) { const per = ri(2, 5), cakes = ri(2, s < 7 ? 5 : 9); return num(`One cake needs ${per} eggs. How many eggs for ${cakes} cakes?`, per * cakes, { show: rep("🎂", Math.min(cakes, 9)), spread: per }); }
        if (s < 12) {
          const slices = pick([4, 6, 8, 12]), parts = pick([2, 4].filter(d => slices % d === 0)), eat = ri(1, parts - 1);
          return num(`A pizza is cut into ${slices} slices. You eat ${eat}/${parts} of it. How many slices is that?`, slices / parts * eat, { show: "🍕" });
        }
        const base = pick([2, 4]), flour = base * pick([50, 75, 100]), want = base * pick([2, 3]) / (base === 4 ? 2 : 1);
        return num(`A recipe for ${base} people uses ${flour} g of flour. How much flour for ${want} people?`, flour / base * want, { unit: " g", spread: 50, show: "🥖" });
      },
    },
    market: {
      title: "Till Helper", icon: "🧾", teach: "Paying with coins and giving the right change",
      q(s) {
        if (s < 3) { const p = ri(1, s < 1 ? 3 : 5); const item = pick(["🍎", "🍌", "🥕", "🧃"]); return num(`This ${item} costs ${p} coins. How many coins should the shopper give?`, p, { show: `${item} = ${rep("🪙", p)}`, spread: 2 }); }
        if (s < 6) { const p = ri(1, 9); return num(`An apple costs ${p} coins. The shopper pays with 10 coins. How much change?`, 10 - p, { show: "🍎 🪙×10" }); }
        if (s < 9) { const pay = pick([20, 50, 100]), p = ri(5, pay - 1); return num(`The shopping costs ${p} coins. The shopper pays ${pay}. How much change?`, pay - p, { show: "🛒", spread: 5 }); }
        if (s < 12) { const p = ri(3, 18) + pick([0.25, 0.5, 0.75]), pay = p < 10 ? 10 : 20; return num(`The bill is £${p.toFixed(2)}. The shopper pays with £${pay}. How much change?`, pay - p, { unit: "£", spread: 1, show: "🧾" }); }
        const price = pick([20, 40, 60, 80, 120]), off = pick([10, 25, 50]);
        return num(`A jacket costs ${price} coins. Today it is ${off}% off. What is the new price?`, price - price * off / 100, { spread: 6, show: "🏷️" });
      },
    },
    vet: {
      title: "Vet Helper", icon: "🐾", teach: "Caring for animals and animal science",
      q(s) {
        if (s < 5) {
          return pick([
            () => choose("The puppy is thirsty. What does it need?", "💧 Water", ["🧸 A toy", "🎩 A hat", "📺 TV"], "🐶"),
            () => choose("The kitten is hungry. What should it eat?", "🐟 Cat food", ["🍭 Sweets", "🧦 A sock", "🪨 A rock"], "🐱"),
            () => choose("The bunny is sleepy. Where should it go?", "🛏️ A cosy bed", ["🌊 The sea", "🚗 A car", "🍳 A pan"], "🐰"),
          ])();
        }
        if (s < 9) {
          return pick([
            () => choose("Which animal hatches from an egg?", "🐔 Chicken", ["🐶 Dog", "🐄 Cow", "🐱 Cat"]),
            () => choose("Which animal has gills to breathe underwater?", "🐟 Fish", ["🐸 Frog (adult)", "🐬 Dolphin", "🐢 Turtle"]),
            () => choose("What do we call an animal that only eats plants?", "Herbivore", ["Carnivore", "Omnivore"]),
            () => choose("How many legs does an insect have?", "6", ["8", "4", "10"], "🐞"),
          ])();
        }
        const per = pick([2, 3]), kg = pick([5, 10]), w = kg * ri(2, 6);
        return pick([
          () => num(`Medicine dose is ${per} ml for every ${kg} kg. The dog weighs ${w} kg. How many ml?`, per * w / kg, { unit: " ml", show: "💊🐕" }),
          () => choose("Which of these is a mammal?", "🦇 Bat", ["🦈 Shark", "🐍 Snake", "🐧 Penguin"]),
          () => choose("Why do some animals hibernate in winter?", "To save energy when food is hard to find", ["Because they are bored", "To grow taller"]),
        ])();
      },
    },
    garden: {
      title: "Gardener", icon: "🌱", teach: "How plants grow",
      q(s) {
        if (s < 5) {
          return pick([
            () => choose("What do plants need to grow?", "☀️ Sunshine", ["🍫 Chocolate", "🎮 Games", "🧊 Ice"]),
            () => choose("What do we give plants to drink?", "💧 Water", ["🥤 Fizzy pop", "🥛 Milk", "🍵 Tea"]),
            () => choose("Which one grows into a plant?", "🌰 A seed", ["🪨 A stone", "🔑 A key", "🧽 A sponge"]),
          ])();
        }
        if (s < 9) {
          return pick([
            () => choose("Which part of the plant drinks water from the soil?", "Roots", ["Petals", "Leaves"]),
            () => choose("What helps carry pollen from flower to flower?", "🐝 Bees", ["🐌 Snails", "🐟 Fish"]),
            () => choose("What comes first in a plant's life cycle?", "Seed", ["Flower", "Fruit"]),
            () => num("You plant 4 rows with 5 seeds in each. How many seeds?", 20, { spread: 4, show: "🌱" }),
          ])();
        }
        return pick([
          () => choose("Plants make food from sunlight. What is this called?", "Photosynthesis", ["Evaporation", "Digestion"]),
          () => choose("Which gas do plants take in from the air?", "Carbon dioxide", ["Oxygen", "Helium"]),
          () => choose("What gives leaves their green colour?", "Chlorophyll", ["Calcium", "Glucose"]),
          () => num("A plant grows 3 cm a week. How tall after 7 weeks if it started at 5 cm?", 26, { unit: " cm", spread: 3, show: "🌻" }),
        ])();
      },
    },
    barn: {
      title: "Farm Helper", icon: "🧺", teach: "Counting, groups and area",
      q(s) {
        if (s < 3) { const n = ri(1, s < 1 ? 4 : 6); return num("Count the eggs in the basket!", n, { show: rep("🥚", n), spread: 2 }); }
        if (s < 6) { const h = ri(2, 5), e = 2; return num(`Each hen lays ${e} eggs. There are ${h} hens. How many eggs?`, h * e, { show: rep("🐔", h), spread: 2 }); }
        if (s < 9) { const box = pick([6, 10, 12]), n = box * ri(2, 6); return num(`You collect ${n} eggs. Each box holds ${box}. How many boxes do you fill?`, n / box, { show: "📦🥚", spread: 2 }); }
        const a = ri(4, 12), b = ri(3, 9);
        return pick([
          () => num(`A field is ${a} m long and ${b} m wide. What is its area?`, a * b, { unit: " m²", spread: 6, show: "🌾" }),
          () => num(`A fence goes all the way round a field ${a} m by ${b} m. How long is the fence?`, 2 * (a + b), { unit: " m", spread: 4, show: "🚧" }),
        ])();
      },
    },
    fire: {
      title: "Safety Helper", icon: "🧯", teach: "Fire safety",
      q(s) {
        if (s < 6) {
          return pick([
            () => choose("If there is a fire, what should you do?", "🏃 Get out fast and tell a grown-up", ["🙈 Hide under the bed", "🧸 Grab your toys first"]),
            () => choose("If your clothes catch fire, what do you do?", "Stop, drop and roll", ["Run around", "Jump up and down"]),
            () => choose("Is it OK to play with matches?", "No, never", ["Yes, if you are careful", "Only at night"]),
          ])();
        }
        return pick([
          () => choose("There is smoke in the room. How should you move?", "Stay low and crawl under the smoke", ["Stand tall", "Open every cupboard"]),
          () => choose("A door feels hot. What should you do?", "Don't open it, use another way out", ["Open it quickly", "Kick it"]),
          () => choose("What does a smoke alarm do?", "Beeps loudly when it senses smoke", ["Puts out fires", "Turns on the lights"]),
          () => choose("Once you are out of a burning building, you should...", "Stay out and call for help", ["Go back for your phone", "Go back for a pet"]),
        ])();
      },
    },
    hospital: {
      title: "Healthy Helper", icon: "🩹", teach: "Keeping healthy",
      q(s) {
        if (s < 6) {
          return pick([
            () => choose("Which snack is the healthiest?", "🍎 Apple", ["🍬 Sweets", "🍟 Chips"]),
            () => choose("When should you wash your hands?", "🧼 Before eating", ["Only on birthdays", "Never"]),
            () => choose("What helps your teeth stay strong?", "🪥 Brushing twice a day", ["🍭 Lollipops", "🥤 Fizzy drinks"]),
          ])();
        }
        return pick([
          () => choose("How long should you wash your hands with soap?", "About 20 seconds", ["2 seconds", "5 minutes"]),
          () => choose("Which food group gives you lots of energy?", "Carbohydrates like bread and rice", ["Salt", "Water"]),
          () => choose("Which organ pumps blood around your body?", "Heart", ["Lungs", "Stomach"]),
          () => num("Kids your age should sleep about how many hours a night?", s < 12 ? 10 : 9, { unit: " hours", spread: 4, show: "😴" }),
        ])();
      },
    },
  };

  // Things to buy. kind: shirt and hat change your look, ride makes you faster, treat is a little snack.
  const SHOPS = {
    clothes: [
      { id: "shirt-red", name: "Red T-shirt", icon: "👕", price: 10, kind: "shirt", value: "#e03131" },
      { id: "shirt-green", name: "Green T-shirt", icon: "👕", price: 10, kind: "shirt", value: "#2f9e44" },
      { id: "shirt-purple", name: "Purple T-shirt", icon: "👕", price: 12, kind: "shirt", value: "#7048e8" },
      { id: "shirt-pink", name: "Pink T-shirt", icon: "👕", price: 12, kind: "shirt", value: "#f06595" },
      { id: "hat-cap", name: "Blue cap", icon: "🧢", price: 15, kind: "hat", value: "#1c7ed6" },
      { id: "hat-sun", name: "Sun hat", icon: "👒", price: 20, kind: "hat", value: "#ffd43b" },
      { id: "hat-crown", name: "Shiny crown", icon: "👑", price: 80, kind: "hat", value: "#fab005" },
    ],
    garage: [
      { id: "ride-scooter", name: "Scooter", icon: "🛴", price: 40, kind: "ride", value: 1.3, note: "Zoom 30% faster on paths and roads" },
      { id: "ride-bike", name: "Bike", icon: "🚲", price: 120, kind: "ride", value: 1.6, note: "60% faster. Remember your helmet!" },
      { id: "ride-car", name: "Little car", icon: "🚗", price: 250, kind: "car", note: "Drive on the roads! Press C or tap 🚗 Drive next to a road." },
    ],
    pets: [
      { id: "pet-bunny", name: "Bunny", icon: "🐰", price: 40, kind: "pet", value: "bunny", note: "Loves carrots and hopping" },
      { id: "pet-kitten", name: "Kitten", icon: "🐱", price: 50, kind: "pet", value: "cat", note: "Curious and cuddly" },
      { id: "pet-puppy", name: "Puppy", icon: "🐶", price: 60, kind: "pet", value: "dog", note: "Wants walks and games" },
      { id: "pet-food", name: "Pet food", icon: "🦴", price: 2, kind: "petfood", note: "Keep your pet happy and full" },
    ],
    home: [
      { id: "home-plant", name: "Plant", icon: "🪴", price: 10, kind: "furniture" },
      { id: "home-rug", name: "Rainbow rug", icon: "🟪", price: 12, kind: "furniture" },
      { id: "home-art", name: "Painting", icon: "🖼️", price: 15, kind: "furniture" },
      { id: "home-books", name: "Bookshelf", icon: "📚", price: 25, kind: "furniture" },
      { id: "home-bed", name: "Cosy bed", icon: "🛏️", price: 30, kind: "furniture" },
      { id: "home-sofa", name: "Sofa", icon: "🛋️", price: 35, kind: "furniture" },
      { id: "home-fish", name: "Fish tank", icon: "🐠", price: 40, kind: "furniture" },
      { id: "home-piano", name: "Piano", icon: "🎹", price: 70, kind: "furniture" },
      { id: "paint-blue", name: "Paint house blue", icon: "🎨", price: 20, kind: "paint", value: "#d0ebff" },
      { id: "paint-mint", name: "Paint house mint", icon: "🎨", price: 20, kind: "paint", value: "#c3fae8" },
      { id: "paint-yellow", name: "Paint house yellow", icon: "🎨", price: 20, kind: "paint", value: "#fff3bf" },
      { id: "paint-pink", name: "Paint house pink", icon: "🎨", price: 0, kind: "paint", value: "#ffd6e0", note: "The colour it started with" },
    ],
    bakery: [
      { id: "treat-cookie", name: "Cookie", icon: "🍪", price: 3, kind: "treat" },
      { id: "treat-cake", name: "Slice of cake", icon: "🍰", price: 5, kind: "treat" },
    ],
    market: [
      { id: "treat-fruit", name: "Fruit bowl", icon: "🍓", price: 4, kind: "treat" },
      { id: "treat-juice", name: "Orange juice", icon: "🧃", price: 2, kind: "treat" },
    ],
  };

  window.TownJobs = { JOBS, SHOPS, ROUNDS: 5 };
})();
