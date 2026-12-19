// Spelling Bee: hear a word (always spoken, whatever the voice setting), see its picture, then spell it with
// letter tiles (younger) or by typing (older). Also: first letter, missing letter and "which spelling is right?".
(function () {
  "use strict";
  const { ri, pick, shuffle, choose, el } = window.GameKit;

  // [word, picture, sentence with ___ for the word]. UK spellings.
  const WORDS = [
    // 3-5: three-letter words
    [["cat", "🐱", "The ___ says meow."], ["dog", "🐶", "The ___ wags its tail."], ["sun", "☀️", "The ___ is hot."], ["pig", "🐷", "The ___ rolls in mud."],
      ["hat", "👒", "I wear a ___ on my head."], ["bus", "🚌", "We ride the ___ to town."], ["cup", "🥤", "Drink from a ___."], ["bed", "🛏️", "I sleep in my ___."],
      ["fox", "🦊", "The ___ has a bushy tail."], ["hen", "🐔", "The ___ lays eggs."], ["bee", "🐝", "The ___ makes honey."], ["ant", "🐜", "A tiny ___ carries a leaf."],
      ["owl", "🦉", "The ___ hoots at night."], ["egg", "🥚", "A chick hatches from an ___."], ["car", "🚗", "Dad drives the ___."], ["map", "🗺️", "Look at the ___ to find the way."]],
    // 5-7: four-letter words
    [["fish", "🐟", "The ___ swims in the pond."], ["frog", "🐸", "The ___ jumps high."], ["duck", "🦆", "The ___ says quack."], ["star", "⭐", "A ___ twinkles at night."],
      ["milk", "🥛", "I drink ___ for breakfast."], ["cake", "🎂", "A birthday ___ has candles."], ["tree", "🌳", "Birds nest in the ___."], ["ship", "🚢", "The ___ sails on the sea."],
      ["moon", "🌙", "The ___ shines at night."], ["bird", "🐦", "The ___ sings a song."], ["lion", "🦁", "The ___ roars loudly."], ["kite", "🪁", "Fly a ___ on a windy day."],
      ["book", "📖", "Read a ___ at bedtime."], ["drum", "🥁", "Bang the ___!"], ["boat", "⛵", "The ___ floats on the lake."], ["rain", "🌧️", "Take an umbrella in the ___."],
      ["snow", "❄️", "We built a man out of ___."], ["leaf", "🍃", "A ___ fell off the tree."], ["corn", "🌽", "Pop the ___ for a snack."], ["sock", "🧦", "I lost one ___."]],
    // 7-9: five to seven letters
    [["apple", "🍎", "An ___ a day keeps the doctor away."], ["house", "🏠", "We live in a red ___."], ["train", "🚆", "The ___ goes choo choo."], ["chair", "🪑", "Sit on the ___."],
      ["horse", "🐴", "The ___ gallops in the field."], ["pizza", "🍕", "We had ___ for tea."], ["rabbit", "🐰", "The ___ hops away."], ["tiger", "🐯", "The ___ has orange stripes."],
      ["cloud", "☁️", "A grey ___ means rain."], ["clock", "🕰️", "The ___ says three o'clock."], ["snake", "🐍", "The ___ hisses."], ["zebra", "🦓", "A ___ has black and white stripes."],
      ["bread", "🍞", "Make a sandwich with ___."], ["queen", "👑", "The ___ wears a crown."], ["pencil", "✏️", "Write with a ___."], ["rocket", "🚀", "The ___ blasts off to space."],
      ["turtle", "🐢", "The ___ is slow."], ["garden", "🌻", "Flowers grow in the ___."], ["school", "🏫", "We learn at ___."], ["monkey", "🐒", "The ___ swings in the trees."],
      ["castle", "🏰", "The king lives in a ___."], ["spider", "🕷️", "The ___ spins a web."], ["orange", "🍊", "An ___ is juicy."], ["planet", "🪐", "Earth is a ___."]],
    // 9-11: tricky everyday words
    [["because", "🤔", "I smiled ___ I was happy."], ["friend", "🤝", "My best ___ came to play."], ["island", "🏝️", "An ___ has water all around it."], ["knight", "🛡️", "The ___ rode a horse."],
      ["whistle", "📯", "The referee blew the ___."], ["enough", "🍽️", "Have you had ___ to eat?"], ["answer", "✅", "Put up your hand to ___."], ["believe", "🦄", "Do you ___ in magic?"],
      ["people", "👨‍👩‍👧", "Lots of ___ came to the party."], ["library", "📚", "Borrow a book from the ___."], ["different", "🎨", "Every snowflake is ___."], ["favourite", "💖", "Blue is my ___ colour."],
      ["thumb", "👍", "Give it a ___ up."], ["climb", "🧗", "We ___ up the hill."], ["calendar", "📅", "Check the date on the ___."], ["February", "❄️", "___ is the shortest month."],
      ["surprise", "🎁", "The party was a big ___."], ["guitar", "🎸", "She plays the ___."], ["breakfast", "🥣", "Eat ___ in the morning."], ["machine", "⚙️", "The washing ___ is noisy."]],
    // 11-14: commonly misspelt words
    [["necessary", "📌", "It is ___ to wear a seatbelt."], ["separate", "✂️", "Keep the colours ___ in the wash."], ["rhythm", "🎵", "Clap to the ___."], ["conscience", "😇", "Her ___ told her to own up."],
      ["embarrass", "😳", "Please don't ___ me in front of my friends."], ["accommodate", "🏨", "The hotel can ___ fifty guests."], ["definitely", "💯", "I will ___ be there."], ["government", "🏛️", "The ___ makes the laws."],
      ["environment", "🌍", "We must protect the ___."], ["occasionally", "🌦️", "It ___ snows here."], ["privilege", "🎟️", "It was a ___ to meet her."], ["recommend", "👌", "I ___ this book."],
      ["parliament", "🏛️", "Laws are debated in ___."], ["mischievous", "😼", "The ___ kitten knocked over the vase."], ["queue", "🧍", "Wait in the ___."], ["restaurant", "🍝", "We ate at an Italian ___."],
      ["committee", "👥", "The ___ voted on the plan."], ["guarantee", "🧾", "The toaster has a one-year ___."], ["silhouette", "🌆", "We saw the ___ of the castle at sunset."], ["achieve", "🏆", "Work hard to ___ your goals."]],
  ];
  const band = s => Math.min(4, Math.floor(s / 3));
  const listFor = s => WORDS[band(s)];
  const VOWELS = "aeiou";

  // Always speak the spelling word (this is the whole game), using the player's voice speed.
  function sayWord(text) {
    if (!("speechSynthesis" in window)) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const rate = window.BrainPrefs ? window.BrainPrefs.get("voiceRate") : "normal";
      u.rate = { slow: 0.65, normal: 0.8, fast: 1 }[rate] || 0.8;
      const voice = speechSynthesis.getVoices().find(v => /^en(-|_)GB/i.test(v.lang)) || speechSynthesis.getVoices().find(v => /^en(-|_)/i.test(v.lang));
      if (voice) u.voice = voice;
      speechSynthesis.speak(u);
    } catch {}
  }
  const spoken = (w, s) => s >= 6 ? `${w[0]}. ${w[2].replace("___", w[0])} ${w[0]}.` : `${w[0]}. ${w[0]}.`;
  const voiceOn = () => window.BrainSpeak && window.BrainSpeak.enabled();

  // The picture + 🔊 + 💡 hint card shown above the answer area.
  function card(w, s, opts = {}) {
    const box = el("div", "sb-card");
    box.appendChild(el("div", "sb-pic", w[1]));
    if (opts.sentence) { const p = el("p", "sb-sentence"); const [a, b] = w[2].split("___"); p.append(a, el("b", "", "_____"), b); box.appendChild(p); }
    const tools = el("div", "gk-tools");
    const hear = el("button", "gk-btn alt sb-hear", "🔊 Hear the word"); hear.type = "button";
    hear.addEventListener("click", () => sayWord(spoken(w, s)));
    tools.appendChild(hear);
    if (opts.hint) {
      const hint = el("button", "gk-btn alt sb-hint", "💡 Hint"); hint.type = "button";
      hint.addEventListener("click", () => { hint.disabled = true; hint.textContent = `💡 It starts with "${w[0][0]}" and has ${w[0].length} letters`; opts.onHint && opts.onHint(); });
      tools.appendChild(hint);
    }
    box.appendChild(tools);
    return box;
  }
  // Speak once the question is up (if the read-aloud voice is on, it reads q.say instead).
  const autoSay = (w, s) => { if (!voiceOn()) setTimeout(() => sayWord(spoken(w, s)), 150); };

  // ---- misspellings that look believable ----
  function misspell(word) {
    const out = new Set(), w = word.toLowerCase(), n = w.length;
    for (let i = 0; i < n - 1; i++) if (w[i] !== w[i + 1]) out.add(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2)); // swap
    for (let i = 0; i < n; i++) {
      if (w[i] === w[i + 1]) out.add(w.slice(0, i) + w.slice(i + 1)); // undouble
      else if (!VOWELS.includes(w[i]) && i > 0) out.add(w.slice(0, i) + w[i] + w.slice(i)); // double a consonant
      if (VOWELS.includes(w[i])) for (const v of "aeiou") if (v !== w[i]) out.add(w.slice(0, i) + v + w.slice(i + 1)); // vowel swap
    }
    const fixes = [["ie", "ei"], ["ei", "ie"], ["ph", "f"], ["ck", "k"], ["ous", "us"], ["ence", "ance"], ["ance", "ence"], ["k", "c"], ["c", "s"], ["que", "k"], ["gh", "f"], ["ture", "cher"]];
    fixes.forEach(([a, b]) => { if (w.includes(a)) out.add(w.replace(a, b)); });
    out.delete(w);
    const keepCase = x => word[0] === word[0].toUpperCase() ? x[0].toUpperCase() + x.slice(1) : x;
    return shuffle([...out]).map(keepCase);
  }

  // ---- question kinds ----
  function firstLetter(s) {
    const w = pick(listFor(s)), L = w[0][0];
    const wrong = shuffle("abcdefghijklmnoprstw".split("").filter(c => c !== L));
    return choose(`What letter does ${w[0]} start with?`, L, wrong, { say: `What letter does ${w[0]} start with?`, visual: card(w, s), explain: `${w[0]} starts with "${L}": ${L}… ${w[0]}.` }, 3);
  }
  function missingLetter(s) {
    const w = pick(listFor(s)), word = w[0].toLowerCase(), i = ri(0, word.length - 1), L = word[i];
    const shown = word.split("").map((c, j) => j === i ? "_" : c).join(" ");
    const wrong = (VOWELS.includes(L) ? VOWELS : "bcdfghklmnprstw").split("").filter(c => c !== L);
    const q = choose(`Which letter is missing?  ${shown}`, L, wrong, { say: `Which letter is missing from ${w[0]}?`, visual: card(w, s), explain: `It's "${L}": ${word}.` }, s < 6 ? 3 : 4);
    return q;
  }
  function pickSpelling(s) {
    const w = pick(listFor(s)), wrong = misspell(w[0]);
    return choose("Which spelling is right?", w[0], wrong, { say: `Which is the right spelling of ${w[0]}?`, visual: card(w, s, { sentence: s >= 9 }), explain: `It's spelt ${w[0].split("").join("-")}.` }, s < 9 ? 3 : 4);
  }
  // Tap tiles in order (younger players).
  function tiles(s) {
    const w = pick(listFor(s)), word = w[0].toLowerCase();
    const extra = s < 3 ? 0 : s < 6 ? 2 : 3, spare = shuffle("abcdefghilmnoprstuw".split("").filter(c => !word.includes(c))).slice(0, extra);
    let used = 0; // 1 once the hint is used (no bonus then)
    return {
      prompt: "Spell the word with the letter tiles.", say: `Spell ${w[0]}.`, answerText: w[0], explain: `It's spelt ${w[0].split("").join("-")}.`,
      visual: card(w, s, { hint: s >= 3, onHint: () => { used = 1; } }), word: w[0],
      render(area, done) {
        autoSay(w, s);
        const slots = el("div", "sb-slots"), bank = el("div", "sb-bank"), placed = [];
        const boxes = word.split("").map(() => slots.appendChild(el("span", "sb-slot")));
        const check = el("button", "gk-btn sb-check", "✓ Check"); check.type = "button"; check.disabled = true;
        const redraw = () => { boxes.forEach((b, k) => { b.textContent = placed[k] ? placed[k].dataset.l : ""; b.classList.toggle("on", !!placed[k]); }); check.disabled = placed.length !== word.length; };
        shuffle(word.split("").concat(spare)).forEach(l => {
          const t = el("button", "sb-tile", l); t.type = "button"; t.dataset.l = l;
          t.addEventListener("click", () => { if (placed.length >= word.length || t.disabled) return; t.disabled = true; placed.push(t); redraw(); window.BrainSound && window.BrainSound.play("tap"); });
          bank.appendChild(t);
        });
        boxes.forEach((b, k) => b.addEventListener("click", () => { if (!placed[k] || check.dataset.done) return; placed[k].disabled = false; placed.splice(k, 1); redraw(); }));
        check.addEventListener("click", () => {
          const got = placed.map(t => t.dataset.l).join(""), ok = got === word;
          check.dataset.done = "1"; bank.querySelectorAll("button").forEach(b => { b.disabled = true; });
          slots.classList.add(ok ? "good" : "bad");
          done(ok, ok ? null : `You spelt "${got}". It's ${word.split("").join("-")}.`, ok && used === 0 ? 2 : 0);
        });
        area.append(slots, bank, check);
      },
    };
  }
  // Type it (older players). Bonus point without the hint.
  function typeIt(s) {
    const w = pick(listFor(s)); let hinted = false;
    return {
      prompt: s >= 9 ? "Listen, then type the missing word." : "Listen, then type the word.", say: `Spell ${w[0]}. ${s >= 6 ? w[2].replace("___", w[0]) : ""}`, answerText: w[0],
      explain: `It's spelt ${w[0].split("").join("-")}.`, visual: card(w, s, { sentence: s >= 9, hint: true, onHint: () => { hinted = true; } }), word: w[0],
      render(area, done) {
        autoSay(w, s);
        const form = el("form", "sb-type");
        const inp = el("input", "gk-input"); Object.assign(inp, { type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: false, placeholder: "Type here…" });
        inp.setAttribute("autocorrect", "off"); inp.setAttribute("aria-label", "Your spelling");
        const check = el("button", "gk-btn sb-check", "✓ Check"); check.type = "submit";
        form.append(inp, check);
        form.addEventListener("submit", e => {
          e.preventDefault();
          const got = inp.value.trim();
          if (!got) { inp.focus(); return; }
          const ok = got.toLowerCase() === w[0].toLowerCase();
          inp.disabled = check.disabled = true; form.classList.add(ok ? "good" : "bad");
          done(ok, ok ? null : `You typed "${got}". It's spelt ${w[0].split("").join("-")}.`, ok && !hinted ? 3 : 0);
        });
        area.appendChild(form);
        setTimeout(() => inp.focus(), 50);
      },
    };
  }

  function make(s, i) {
    const kinds = s < 3 ? [firstLetter, tiles, firstLetter, tiles, missingLetter]
      : s < 6 ? [tiles, missingLetter, pickSpelling, tiles, firstLetter]
        : s < 9 ? [tiles, typeIt, missingLetter, pickSpelling, typeIt]
          : [typeIt, pickSpelling, typeIt, tiles, typeIt];
    return kinds[(i + ri(0, kinds.length - 1)) % kinds.length](s);
  }
  window.SpellingBee = { WORDS, misspell, make, band, kinds: { firstLetter, missingLetter, pickSpelling, tiles, typeIt } };

  window.GameKit.run({
    id: "spelling-bee", title: "Spelling Bee", icon: "🐝", subject: "words", rounds: 10, make,
    how: ["Look at the picture and press 🔊 to hear the word (the word is always read out, even with the voice off).",
      "Younger players tap the <b>letter tiles</b> in order. Tap a filled box to take a letter back.", "Older players <b>type</b> the word, often in a sentence with a gap.",
      "💡 Hint shows the first letter. Spell it without the hint for bonus points!", "10 words. Right answers in a row score a streak bonus."],
  });
})();
