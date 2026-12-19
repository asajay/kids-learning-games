// Money Market: count coins, give change with real coins, compare prices, budget and find the best buy.
(function () {
  "use strict";
  const { ri, pick, shuffle, choose } = window.GameKit;
  const ITEMS = [["🍎", "apple"], ["🍌", "banana"], ["🧃", "juice"], ["🍪", "cookie"], ["🧸", "teddy"], ["✏️", "pencil"], ["📒", "notebook"], ["⚽", "ball"],
    ["🪁", "kite"], ["🧁", "cupcake"], ["🎈", "balloon"], ["🍦", "ice cream"], ["🧦", "socks"], ["📚", "book"], ["🎨", "paint set"], ["🚲", "bike bell"]];
  const pence = s => s >= 12;
  const fmt = (v, s) => pence(s) ? (v >= 100 ? `£${(v / 100).toFixed(2)}` : `${v}p`) : `${v} coin${v === 1 ? "" : "s"}`;
  const short = (v, s) => pence(s) ? fmt(v, s) : `${v}`;
  const coinSet = s => s < 3 ? [1] : s < 6 ? [1, 2, 5] : s < 9 ? [1, 2, 5, 10, 20] : s < 12 ? [1, 2, 5, 10, 20, 50] : [1, 2, 5, 10, 20, 50, 100, 200];
  const metal = v => v <= 2 ? "cu" : v >= 500 ? "note" : v >= 100 ? "au" : "ag";
  const coinHTML = (v, s) => `<span class="mm-coin ${metal(v)}">${pence(s) ? (v >= 100 ? `£${v / 100}` : `${v}p`) : v}</span>`;
  const tag = (it, p, s) => `<span class="mm-item"><span class="mm-pic">${it[0]}</span><span class="mm-tag">${short(p, s)}</span></span>`;
  const near = (v, step) => [v + step, Math.max(1, v - step), v + 2 * step, Math.max(1, v - 2 * step), v + 1, Math.max(1, v - 1)];

  function countCoins(s) {
    const set = coinSet(s), n = s < 3 ? ri(2, s < 1 ? 4 : 6) : ri(3, s < 9 ? 5 : 7);
    const coins = Array.from({ length: n }, () => pick(set)).sort((a, b) => b - a);
    const total = coins.reduce((a, b) => a + b, 0), step = s < 6 ? 1 : s < 12 ? 2 : 10;
    return choose(s < 3 ? "How many coins are there?" : "How much money is here?", fmt(total, s), near(total, step).map(v => fmt(v, s)),
      { visual: coins.map(v => coinHTML(v, s)).join(""), explain: s < 3 ? `Count them: ${coins.map((_, i) => i + 1).join(", ")}. That's ${total}.` : `Add them up: ${coins.map(v => short(v, s)).join(" + ")} = ${fmt(total, s)}.` }, s < 3 ? 3 : 4);
  }
  function compare(s) {
    const [a, b, c] = shuffle(ITEMS.slice()).slice(0, 3), hi = s < 3 ? 9 : s < 9 ? 50 : 900;
    const ps = new Set(); while (ps.size < 3) ps.add(s < 12 ? ri(1, hi) : ri(20, hi));
    const [pa, pb, pc] = [...ps], more = Math.random() < 0.5;
    const list = [[a, pa], [b, pb], [c, pc]], best = list.slice().sort((x, y) => more ? y[1] - x[1] : x[1] - y[1])[0];
    return choose(`Which costs ${more ? "the most" : "the least"}?`, `${best[0][0]} ${best[0][1]}`, list.filter(x => x !== best).map(x => `${x[0][0]} ${x[0][1]}`),
      { visual: list.map(([it, p]) => tag(it, p, s)).join(""), explain: `The ${best[0][1]} costs ${fmt(best[1], s)}, ${more ? "more" : "less"} than the others.` }, 3);
  }
  function afford(s) {
    const [a, b] = shuffle(ITEMS.slice()).slice(0, 2), k = s < 9 ? 1 : 10, pa = ri(2, s < 9 ? 12 : 60) * (s >= 12 ? 5 : 1), pb = ri(2, s < 9 ? 12 : 60) * (s >= 12 ? 5 : 1);
    const have = (pa + pb) + pick([-3, -1, 0, 2, 5]) * k * (s >= 12 ? 5 : 1), ok = have >= pa + pb;
    if (s >= 9 && ok) {
      const left = have - pa - pb;
      return choose(`You have ${fmt(have, s)}. You buy the ${a[1]} and the ${b[1]}. How much is left?`, fmt(left, s), near(left || 1, s >= 12 ? 5 : 2).concat([left + 10]).filter(v => v !== left).map(v => fmt(v, s)),
        { visual: tag(a, pa, s) + tag(b, pb, s), explain: `${short(pa, s)} + ${short(pb, s)} = ${fmt(pa + pb, s)}, and ${fmt(have, s)} − ${fmt(pa + pb, s)} = ${fmt(left, s)}.` }, 4);
    }
    return choose(`You have ${fmt(have, s)}. Can you buy the ${a[1]} and the ${b[1]}?`, ok ? "✅ Yes" : "❌ No", [ok ? "❌ No" : "✅ Yes"],
      { visual: tag(a, pa, s) + tag(b, pb, s), explain: `Together they cost ${fmt(pa + pb, s)}, ${ok ? "and you have enough" : `but you only have ${fmt(have, s)}`}.` }, 2);
  }
  function saveUp(s) {
    const it = pick(ITEMS), per = pick(s < 12 ? [2, 3, 4, 5, 10] : [50, 75, 125, 150, 250]), weeks = ri(3, 10), price = per * weeks;
    return choose(`A ${it[1]} costs ${fmt(price, s)}. You save ${fmt(per, s)} every week. How many weeks until you can buy it?`, `${weeks} weeks`,
      [`${weeks + 1} weeks`, `${weeks - 1} weeks`, `${weeks + 2} weeks`, `${Math.max(1, weeks - 2)} weeks`], { visual: tag(it, price, s), explain: `${fmt(price, s)} ÷ ${fmt(per, s)} = ${weeks} weeks.` }, 4);
  }
  function bestBuy() {
    const unit = ri(30, 90), a = pick([2, 3, 4]), b = a + pick([2, 3, 4]), cheaper = Math.random() < 0.5 ? "a" : "b";
    const ua = cheaper === "a" ? unit : unit + ri(5, 15), ub = cheaper === "b" ? unit : unit + ri(5, 15);
    const f = v => `£${(v / 100).toFixed(2)}`;
    return choose(`Which pack is the better value?`, cheaper === "a" ? `Pack of ${a}` : `Pack of ${b}`, [cheaper === "a" ? `Pack of ${b}` : `Pack of ${a}`, "They're the same"],
      { visual: `<span class="mm-item"><span class="mm-pic">🧃×${a}</span><span class="mm-tag">${f(ua * a)}</span></span><span class="mm-item"><span class="mm-pic">🧃×${b}</span><span class="mm-tag">${f(ub * b)}</span></span>`,
        explain: `Price for one: ${f(ua * a)} ÷ ${a} = ${f(ua)}, and ${f(ub * b)} ÷ ${b} = ${f(ub)}. The lower one is better value.` }, 3);
  }
  function discount() {
    const price = pick([20, 30, 40, 60, 80, 120, 150]), off = pick([10, 20, 25, 50]), now = price - price * off / 100;
    return choose(`A ${pick(["jacket", "game", "scooter", "pair of trainers"])} costs £${price}. It's ${off}% off today. What's the new price?`, `£${now}`,
      [`£${price - off}`, `£${now + 5}`, `£${price * off / 100}`, `£${Math.max(1, now - 5)}`], { visual: `<span class="mm-sale">🏷️ ${off}% OFF</span>`, explain: `${off}% of £${price} is £${price * off / 100}. £${price} − £${price * off / 100} = £${now}.` }, 4);
  }
  // Hands-on: be the cashier and give change with real coins (shared with Sunny Town's Supermarket job).
  function till(s) { const t = window.TownLearn.makeTill(s); return { prompt: t.prompt, visual: `<span class="mm-big">${t.show}</span>`, answerText: t.answerText, render: t.render }; }

  function make(s, i) {
    const kinds = s < 3 ? [countCoins, till, compare, countCoins]
      : s < 6 ? [countCoins, till, compare, afford]
        : s < 9 ? [countCoins, till, compare, afford, saveUp]
          : s < 12 ? [till, countCoins, afford, saveUp, compare]
            : [till, countCoins, afford, bestBuy, discount, saveUp];
    return (i === 0 ? countCoins : kinds[(i * 7 + ri(0, kinds.length - 1)) % kinds.length])(s);
  }
  window.MoneyMarket = { make, coinSet, fmt };
  window.GameKit.run({
    id: "money-market", title: "Money Market", icon: "🪙", subject: "maths", rounds: 10, make,
    how: ["Count coins, compare prices and decide if you have enough money.", "<b>Cashier</b> questions: tap coins into the tray to give the right change, then press ✅. Tap a coin in the tray to take it back.",
      "Use the fewest coins for a bonus point!", "Older players work with pounds and pence, savings, discounts and best buys.", "10 questions. Right answers in a row score a streak bonus."],
  });
})();
