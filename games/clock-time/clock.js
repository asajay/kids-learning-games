// Clock Time: read analogue and digital clocks, set the hands, and work out how much time has passed.
(function () {
  "use strict";
  const { ri, pick, shuffle, choose, el } = window.GameKit;
  const NUM = ["twelve", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
  const h12 = h => ((h + 11) % 12) + 1;
  const pad = n => String(n).padStart(2, "0");
  const digital = (h, m) => `${h12(h)}:${pad(m)}`;
  // Time in words, the way children learn it: "half past 3", "quarter to 9", "20 past 4", "3 o'clock".
  function words(h, m) {
    if (m === 0) return `${h12(h)} o'clock`;
    if (m === 30) return `half past ${h12(h)}`;
    if (m === 15) return `quarter past ${h12(h)}`;
    if (m === 45) return `quarter to ${h12(h + 1)}`;
    if (m < 30) return `${m} past ${h12(h)}`;
    return `${60 - m} to ${h12(h + 1)}`;
  }
  const spoken = (h, m) => words(h, m).replace(/\d+/g, n => NUM[+n] || n);

  // An analogue clock as SVG. Hours hand moves on with the minutes, like a real clock.
  function clock(h, m, size = 180, opts = {}) {
    const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", opts.minutes ? "-14 -14 228 228" : "0 0 200 200"); svg.setAttribute("width", size); svg.setAttribute("height", size);
    svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "A clock");
    let s = `<circle cx="100" cy="100" r="94" fill="#fff" stroke="${opts.rim || "#364fc7"}" stroke-width="8"/>`;
    for (let i = 0; i < 60; i++) {
      const a = i / 60 * Math.PI * 2, big = i % 5 === 0, r0 = big ? 76 : 82;
      s += `<line x1="${100 + Math.sin(a) * r0}" y1="${100 - Math.cos(a) * r0}" x2="${100 + Math.sin(a) * 88}" y2="${100 - Math.cos(a) * 88}" stroke="#495057" stroke-width="${big ? 3 : 1}"/>`;
    }
    for (let n = 1; n <= 12; n++) { const a = n / 12 * Math.PI * 2; s += `<text x="${100 + Math.sin(a) * 63}" y="${100 - Math.cos(a) * 63 + 7}" text-anchor="middle" font-size="20" font-weight="bold" fill="#212529" font-family="Trebuchet MS, sans-serif">${n}</text>`; }
    if (opts.minutes) for (let n = 1; n <= 12; n++) { const a = n / 12 * Math.PI * 2; s += `<text x="${100 + Math.sin(a) * 101}" y="${100 - Math.cos(a) * 101 + 4}" text-anchor="middle" font-size="11" font-weight="bold" fill="#868e96">${n * 5 % 60}</text>`; }
    const ha = ((h % 12) + m / 60) / 12 * Math.PI * 2, ma = m / 60 * Math.PI * 2;
    s += `<line class="hh" data-hand="h" x1="100" y1="100" x2="${100 + Math.sin(ha) * 44}" y2="${100 - Math.cos(ha) * 44}" stroke="#e03131" stroke-width="9" stroke-linecap="round"/>`;
    s += `<line class="mh" data-hand="m" x1="100" y1="100" x2="${100 + Math.sin(ma) * 70}" y2="${100 - Math.cos(ma) * 70}" stroke="#1971c2" stroke-width="6" stroke-linecap="round"/>`;
    s += `<circle cx="100" cy="100" r="7" fill="#212529"/>`;
    svg.innerHTML = s;
    svg.dataset.time = `${h12(h)}:${m}`;
    return svg;
  }
  const clockHTML = (h, m, size) => clock(h, m, size).outerHTML;
  const digi = t => `<span class="ct-digital">${t}</span>`;

  // Pick a time that fits the level: o'clock, half past, quarters, 5 minutes or any minute.
  const STEP = s => s < 2 ? 60 : s < 4 ? 30 : s < 6 ? 15 : s < 9 ? 5 : 1;
  const time = s => { const st = STEP(s); return [ri(1, 12), ri(0, 60 / st - 1) * st]; };
  const near = (h, m, s, n = 6) => {   // wrong answers that look close: hands swapped, an hour off, minutes off
    const st = STEP(s), out = [[h12(h + 1), m], [h12(h - 1), m], [h, (m + st) % 60], [h, (m + 60 - st) % 60]];
    if (m % 5 === 0 && m !== 0 && m / 5 !== h % 12) out.push([m / 5 || 12, (h % 12) * 5]);   // mixed up the hands
    if (st >= 30) out.push([h12(h + 3), m], [h12(h + 6), m]);
    return shuffle(out).slice(0, n);
  };

  function readClock(s) {   // "What time does the clock show?"
    const [h, m] = time(s), wordy = s < 9 && Math.random() < 0.6;
    const fmt = (a, b) => wordy ? words(a, b) : digital(a, b);
    return choose("What time does the clock show?", fmt(h, m), near(h, m, s).map(([a, b]) => fmt(a, b)),
      { visual: clock(h, m, 190, { minutes: s >= 6 }), say: "What time does the clock show?", explain: `It's ${words(h, m)} (${digital(h, m)}). The short red hand points to the hour, the long blue hand to the minutes.` }, s < 3 ? 3 : 4);
  }
  function pickClock(s) {   // "Which clock shows half past 4?"
    const [h, m] = time(s);
    const c = choose(`Which clock shows ${s < 9 ? words(h, m) : digital(h, m)}?`, { label: words(h, m), html: clockHTML(h, m, 110) },
      near(h, m, s).map(([a, b]) => ({ label: words(a, b), html: clockHTML(a, b, 110) })), { say: `Which clock shows ${spoken(h, m)}?` }, 3);
    c.explain = `${words(h, m)} is when the short hand is near ${h12(h)} and the long hand points at ${m === 0 ? 12 : m / 5}.`;
    return c;
  }
  function wordsToDigital(s) {
    const [h, m] = time(Math.max(s, 6));
    return choose(`How do you write "${words(h, m)}" on a digital clock?`, digital(h, m), near(h, m, Math.max(s, 6)).map(([a, b]) => digital(a, b)),
      { explain: `${words(h, m)} is ${digital(h, m)}.` }, 4);
  }
  function later(s) {   // elapsed time
    const [h, m] = time(Math.max(s, 6)), add = s < 9 ? pick([15, 30, 45, 60]) : s < 12 ? pick([10, 20, 25, 35, 40, 50, 75, 90]) : pick([25, 45, 55, 80, 95, 110, 135]);
    const t = h * 60 + m + add, H = Math.floor(t / 60), M = t % 60;
    const fmtAdd = add >= 60 ? `${Math.floor(add / 60)} hour${add >= 120 ? "s" : ""}${add % 60 ? ` ${add % 60} minutes` : ""}` : `${add} minutes`;
    return choose(`It is ${digital(h, m)}. What time will it be in ${fmtAdd}?`, digital(H, M),
      [digital(H + 1, M), digital(H - 1, M), digital(H, (M + 10) % 60), digital(H, (M + 50) % 60), digital(h, (m + add) % 60)],
      { visual: clock(h, m, 150), explain: `Count on ${fmtAdd} from ${digital(h, m)} to get ${digital(H, M)}.` }, 4);
  }
  function howLong(s) {   // durations, with a 24-hour timetable for the oldest
    const h = ri(6, 19), m = ri(0, 11) * 5, dur = s < 12 ? pick([20, 30, 40, 45, 50, 70, 90]) : ri(5, 30) * 5 + ri(0, 1) * 60;
    const t = h * 60 + m + dur, a = s >= 12 ? `${pad(h)}:${pad(m)}` : digital(h, m), b = s >= 12 ? `${pad(Math.floor(t / 60) % 24)}:${pad(t % 60)}` : digital(Math.floor(t / 60), t % 60);
    const f = d => d >= 60 ? `${Math.floor(d / 60)} h ${pad(d % 60)} min` : `${d} min`;
    return choose(`The ${pick(["train", "bus", "film", "football match", "swimming lesson"])} starts at ${a} and ends at ${b}. How long is it?`, f(dur),
      [f(dur + 10), f(Math.max(5, dur - 10)), f(dur + 60), f(Math.max(5, dur - 60)), f(dur + 15)], { explain: `From ${a} to ${b} is ${f(dur)}.` }, 4);
  }
  function twentyFour(s) {
    const H = ri(13, 23), m = ri(0, 11) * 5, pm = Math.random() < 0.5;
    if (pm) return choose(`What is ${pad(H)}:${pad(m)} on a 12-hour clock?`, `${H - 12}:${pad(m)} pm`, [`${H - 12}:${pad(m)} am`, `${H - 10}:${pad(m)} pm`, `${(H - 2) % 12 || 12}:${pad(m)} pm`, `${H}:${pad(m)} pm`], { explain: `Take away 12 from afternoon hours: ${H} − 12 = ${H - 12}, so it's ${H - 12}:${pad(m)} pm.` }, 4);
    return choose(`What is ${H - 12}:${pad(m)} pm on a 24-hour clock?`, `${pad(H)}:${pad(m)}`, [`${pad(H - 12)}:${pad(m)}`, `${pad(H + 2 > 23 ? H - 2 : H + 2)}:${pad(m)}`, `${pad(H - 1)}:${pad(m)}`], { explain: `Add 12 to pm hours: ${H - 12} + 12 = ${H}.` }, 4);
  }
  function zones() {
    const [city, diff] = pick([["Dubai", 4], ["Delhi", 5.5], ["Tokyo", 9], ["New York", -5], ["Sydney", 11], ["Paris", 1]]);
    const h = ri(6, 14), t = h * 60 + diff * 60, H = Math.floor(((t % 1440) + 1440) % 1440 / 60), M = ((t % 60) + 60) % 60;
    const f = (a, b) => `${pad(a)}:${pad(b)}`;
    return choose(`It is ${f(h, 0)} in London. ${city} is ${Math.abs(diff)} hour${Math.abs(diff) === 1 ? "" : "s"} ${diff > 0 ? "ahead" : "behind"}. What time is it in ${city}?`, f(H, M),
      [f((H + 2) % 24, M), f((H + 22) % 24, M), f((h - diff * 1 + 24) % 24 | 0, M), f(h, M)], { explain: `${diff > 0 ? "Add" : "Take away"} ${Math.abs(diff)} hours: ${f(H, M)} in ${city}.` }, 4);
  }

  // Hands-on: move the hands to the time asked.
  function setClock(s) {
    // Times on 5-minute marks at most, so setting the hands never takes dozens of taps.
    const big = Math.max(5, STEP(Math.max(s, 3))), h = ri(1, 12), m = ri(0, 60 / big - 1) * big, st = Math.min(15, big);
    return {
      prompt: `Set the clock to ${s < 9 ? words(h, m) : digital(h, m)}.`, say: `Set the clock to ${spoken(h, m)}.`, answerText: digital(h, m),
      explain: `${words(h, m)}: short hand near ${h12(h)}, long hand on ${m === 0 ? 12 : m / 5}.`,
      render(area, done) {
        let ch = ri(1, 12), cm = 0;
        if (ch === h && cm === m) ch = h12(h + 4);
        const box = el("div", "ct-set");
        const face = el("div", "ct-face"), dig = el("p", "ct-now");
        const draw = () => { face.innerHTML = ""; face.appendChild(clock(ch, cm, 200, { minutes: s >= 6 })); dig.textContent = s >= 6 ? `Clock says ${digital(ch, cm)}` : ""; };
        const btn = (t, f, lbl) => { const b = el("button", "gk-btn alt ct-b", t); b.type = "button"; b.setAttribute("aria-label", lbl); b.onclick = () => { f(); window.BrainSound && window.BrainSound.play("tap"); draw(); }; return b; };
        const row1 = el("div", "gk-tools"), row2 = el("div", "gk-tools");
        row1.append(el("span", "ct-l", "Short hand (hours):"), btn("◀", () => { ch = h12(ch - 1); }, "Hour back"), btn("▶", () => { ch = h12(ch + 1); }, "Hour on"));
        row2.append(el("span", "ct-l", "Long hand (minutes):"), btn("◀", () => { cm = (cm + 60 - st) % 60; }, "Minutes back"), btn("▶", () => { cm = (cm + st) % 60; }, "Minutes on"));
        const ok = el("button", "gk-btn ct-check", "✓ Check"); ok.type = "button";
        ok.onclick = () => { box.querySelectorAll("button").forEach(b => { b.disabled = true; }); done(ch === h && cm === m, ch === h && cm === m ? "Perfect, the clock is right!" : `Not quite. You set ${words(ch, cm)}. ${words(h, m)} has the short hand near ${h12(h)} and the long hand on ${m === 0 ? 12 : m / 5}.`); };
        box.append(face, dig, row1, row2, ok);
        area.appendChild(box); draw();
        box.dataset.want = `${h}:${m}`; box.dataset.step = st;
      },
    };
  }

  // Which kinds of question each skill (0 youngest beginner ... 14 oldest advanced) gets.
  function make(s, i) {
    const kinds = s < 3 ? [readClock, pickClock, readClock, setClock]
      : s < 6 ? [readClock, pickClock, setClock, wordsToDigital]
        : s < 9 ? [readClock, pickClock, setClock, wordsToDigital, later]
          : s < 12 ? [readClock, setClock, later, howLong, wordsToDigital]
            : [readClock, later, howLong, twentyFour, zones, setClock];
    const fn = i === 0 ? readClock : kinds[(i + ri(0, kinds.length - 1)) % kinds.length];
    return fn === setClock && s < 1 ? readClock(s) : fn(s);
  }

  window.ClockTime = { words, digital, clock, make, time, STEP, setClock };
  window.GameKit.run({
    id: "clock-time", title: "Clock Time", icon: "🕒", subject: "maths", rounds: 10, make,
    how: ["Look at the clock and pick the right time.", "The <b>short red hand</b> shows the hour. The <b>long blue hand</b> shows the minutes.",
      "Some questions ask you to <b>set the clock</b>: use the ◀ ▶ buttons to move the hands, then press Check.",
      "Older players work out how much time has passed, use the 24-hour clock and time zones.", "10 questions. Right answers in a row score a streak bonus."],
  });
})();
