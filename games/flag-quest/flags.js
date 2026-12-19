// Flag & Map Quest: hand-drawn SVG flags (flag emoji do not show on Windows), continents, capitals,
// compass directions and grid maps.
(function () {
  "use strict";
  const { ri, pick, shuffle, choose } = window.GameKit;

  // ---- tiny SVG helpers (viewBox 0 0 30 20) ----
  const R = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
  const C = (x, y, r, c, extra = "") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"${extra}/>`;
  const P = (pts, c) => `<polygon points="${pts}" fill="${c}"/>`;
  const L = (x1, y1, x2, y2, c, w) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}"/>`;
  const H = cols => cols.map((c, i) => R(0, (20 / cols.length) * i, 30, 20 / cols.length + 0.05, c)).join("");
  const V = cols => cols.map((c, i) => R((30 / cols.length) * i, 0, 30 / cols.length + 0.05, 20, c)).join("");
  const star = (cx, cy, r, c, rot = -90) => {
    const p = [];
    for (let i = 0; i < 10; i++) { const a = (rot + i * 36) * Math.PI / 180, rr = i % 2 ? r * 0.4 : r; p.push(`${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`); }
    return P(p.join(" "), c);
  };
  const nordic = (bg, cross, inner) => R(0, 0, 30, 20, bg) + R(8, 0, 5, 20, cross) + R(0, 7.5, 30, 5, cross) + (inner ? R(9.25, 0, 2.5, 20, inner) + R(0, 8.75, 30, 2.5, inner) : "");
  const unionJack = (w = 30, h = 20) => {
    const sx = w / 30, sy = h / 20;
    return `<g transform="scale(${sx} ${sy})">${R(0, 0, 30, 20, "#012169")}${L(0, 0, 30, 20, "#fff", 4)}${L(30, 0, 0, 20, "#fff", 4)}${L(0, 0, 30, 20, "#C8102E", 1.4)}${L(30, 0, 0, 20, "#C8102E", 1.4)}${R(12, 0, 6, 20, "#fff")}${R(0, 7, 30, 6, "#fff")}${R(13.2, 0, 3.6, 20, "#C8102E")}${R(0, 8.2, 30, 3.6, "#C8102E")}</g>`;
  };
  const MAPLE = "15,4.5 16.3,7 17.8,6.3 17.3,9.3 19.6,7.6 19.9,8.8 21.2,8.5 20.4,11 21.3,11.5 17.8,13.3 18.2,14.4 15.4,14 15.4,16 14.6,16 14.6,14 11.8,14.4 12.2,13.3 8.7,11.5 9.6,11 8.8,8.5 10.1,8.8 10.4,7.6 12.7,9.3 12.2,6.3 13.7,7";

  // t = tier (1 famous, 2 known, 3 harder), g = look-alike group, cont = continent (null = spans two), clue = for the youngest
  const FLAGS = [
    { id: "gb", name: "United Kingdom", cap: "London", cont: "Europe", t: 1, g: "cross", svg: () => unionJack() },
    { id: "us", name: "United States", cap: "Washington, D.C.", cont: "North America", t: 1, g: "stripes", clue: "stars and stripes",
      svg: () => { let s = ""; for (let i = 0; i < 13; i++) s += R(0, i * 20 / 13, 30, 20 / 13 + 0.05, i % 2 ? "#fff" : "#B22234"); s += R(0, 0, 12, 20 * 7 / 13, "#3C3B6E");
        for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) s += C(1.4 + c * 2.3 + (r % 2) * 1.1, 1.5 + r * 2.4, 0.45, "#fff"); return s; } },
    { id: "ca", name: "Canada", cap: "Ottawa", cont: "North America", t: 1, g: "leaf", clue: "a red leaf", svg: () => R(0, 0, 30, 20, "#fff") + R(0, 0, 7.5, 20, "#D80621") + R(22.5, 0, 7.5, 20, "#D80621") + P(MAPLE, "#D80621") },
    { id: "in", name: "India", cap: "New Delhi", cont: "Asia", t: 1, g: "tri-h", clue: "a blue wheel in the middle",
      svg: () => { let s = H(["#FF9933", "#fff", "#138808"]) + C(15, 10, 2.6, "none", ` stroke="#000080" stroke-width="0.5"`) + C(15, 10, 0.5, "#000080");
        for (let i = 0; i < 12; i++) { const a = i * Math.PI / 12; s += L(15 - 2.5 * Math.cos(a), 10 - 2.5 * Math.sin(a), 15 + 2.5 * Math.cos(a), 10 + 2.5 * Math.sin(a), "#000080", 0.18); } return s; } },
    { id: "jp", name: "Japan", cap: "Tokyo", cont: "Asia", t: 1, g: "circle", clue: "a big red circle", svg: () => R(0, 0, 30, 20, "#fff") + C(15, 10, 6, "#BC002D") },
    { id: "fr", name: "France", cap: "Paris", cont: "Europe", t: 1, g: "tri-v", svg: () => V(["#0055A4", "#fff", "#EF4135"]) },
    { id: "cn", name: "China", cap: "Beijing", cont: "Asia", t: 1, g: "star", clue: "yellow stars on red",
      svg: () => R(0, 0, 30, 20, "#DE2910") + star(5, 5, 3, "#FFDE00") + star(10, 2, 1, "#FFDE00", -60) + star(12, 4, 1, "#FFDE00", -80) + star(12, 7, 1, "#FFDE00", -100) + star(10, 9, 1, "#FFDE00", -120) },
    { id: "br", name: "Brazil", cap: "Brasília", cont: "South America", t: 1, g: "diamond", clue: "a yellow diamond",
      svg: () => R(0, 0, 30, 20, "#009C3B") + P("2.5,10 15,2 27.5,10 15,18", "#FFDF00") + C(15, 10, 5, "#002776") + `<path d="M10.2,9 Q15,7.6 19.9,11" stroke="#fff" stroke-width="0.8" fill="none"/>` },
    { id: "it", name: "Italy", cap: "Rome", cont: "Europe", t: 1, g: "tri-v", svg: () => V(["#009246", "#fff", "#CE2B37"]) },
    { id: "de", name: "Germany", cap: "Berlin", cont: "Europe", t: 1, g: "tri-h", svg: () => H(["#000", "#DD0000", "#FFCE00"]) },
    { id: "au", name: "Australia", cap: "Canberra", cont: "Oceania", t: 1, g: "southern",
      svg: () => R(0, 0, 30, 20, "#00008B") + unionJack(15, 10) + star(7.5, 15, 2.2, "#fff") + star(22.5, 16.5, 1.1, "#fff") + star(19, 9.5, 1.1, "#fff") + star(22.5, 4, 1.1, "#fff") + star(26, 8.5, 1.1, "#fff") + star(24.5, 11.5, 0.6, "#fff") },
    { id: "ch", name: "Switzerland", cap: "Bern", cont: "Europe", t: 1, g: "cross", clue: "a white cross on red", svg: () => R(0, 0, 30, 20, "#DA291C") + R(13, 4, 4, 12, "#fff") + R(9, 8, 12, 4, "#fff") },
    { id: "np", name: "Nepal", cap: "Kathmandu", cont: "Asia", t: 2, g: "odd", clue: "two triangles",
      svg: () => P("4,0.5 21,10.3 9.5,10.3 21,19.5 4,19.5", "#003893") + P("5.2,2.6 18,10 7.2,10 7.2,10.9 18,18.5 5.2,18.5", "#DC143C") + C(9.5, 7, 1.6, "#fff") + C(9.5, 15, 1.9, "#fff") },
    { id: "vn", name: "Vietnam", cap: "Hanoi", cont: "Asia", t: 2, g: "star", clue: "one yellow star on red", svg: () => R(0, 0, 30, 20, "#DA251D") + star(15, 10.5, 6, "#FFFF00") },
    { id: "tr", name: "Turkey", cap: "Ankara", cont: null, t: 2, g: "moon", svg: () => R(0, 0, 30, 20, "#E30A17") + C(11, 10, 5, "#fff") + C(12.3, 10, 4, "#E30A17") + star(17, 10, 2.1, "#fff", 180) },
    { id: "pk", name: "Pakistan", cap: "Islamabad", cont: "Asia", t: 2, g: "moon", svg: () => R(0, 0, 7.5, 20, "#fff") + R(7.5, 0, 22.5, 20, "#01411C") + C(19, 10.5, 5, "#fff") + C(20.6, 9.2, 4.4, "#01411C") + star(21.5, 7.5, 1.4, "#fff", -50) },
    { id: "bd", name: "Bangladesh", cap: "Dhaka", cont: "Asia", t: 2, g: "circle", svg: () => R(0, 0, 30, 20, "#006A4E") + C(13.5, 10, 6, "#F42A41") },
    { id: "fi", name: "Finland", cap: "Helsinki", cont: "Europe", t: 2, g: "nordic", svg: () => nordic("#fff", "#002F6C") },
    { id: "se", name: "Sweden", cap: "Stockholm", cont: "Europe", t: 2, g: "nordic", svg: () => nordic("#006AA7", "#FECC00") },
    { id: "dk", name: "Denmark", cap: "Copenhagen", cont: "Europe", t: 2, g: "nordic", svg: () => nordic("#C8102E", "#fff") },
    { id: "no", name: "Norway", cap: "Oslo", cont: "Europe", t: 2, g: "nordic", svg: () => nordic("#BA0C2F", "#fff", "#00205B") },
    { id: "is", name: "Iceland", cap: "Reykjavík", cont: "Europe", t: 3, g: "nordic", svg: () => nordic("#02529C", "#fff", "#DC1E35") },
    { id: "gr", name: "Greece", cap: "Athens", cont: "Europe", t: 2, g: "stripes",
      svg: () => { let s = ""; for (let i = 0; i < 9; i++) s += R(0, i * 20 / 9, 30, 20 / 9 + 0.05, i % 2 ? "#fff" : "#0D5EAF"); return s + R(0, 0, 11.1, 11.1, "#0D5EAF") + R(4.44, 0, 2.22, 11.1, "#fff") + R(0, 4.44, 11.1, 2.22, "#fff"); } },
    { id: "jm", name: "Jamaica", cap: "Kingston", cont: "North America", t: 2, g: "odd",
      svg: () => R(0, 0, 30, 20, "#009B3A") + P("0,0 0,20 15,10", "#000") + P("30,0 30,20 15,10", "#000") + L(0, 0, 30, 20, "#FED100", 3) + L(30, 0, 0, 20, "#FED100", 3) },
    { id: "ar", name: "Argentina", cap: "Buenos Aires", cont: "South America", t: 2, g: "tri-h", svg: () => H(["#74ACDF", "#fff", "#74ACDF"]) + C(15, 10, 2.2, "#F6B40E") },
    { id: "es", name: "Spain", cap: "Madrid", cont: "Europe", t: 1, g: "tri-h", svg: () => R(0, 0, 30, 20, "#AA151B") + R(0, 5, 30, 10, "#F1BF00") },
    { id: "th", name: "Thailand", cap: "Bangkok", cont: "Asia", t: 2, g: "tri-h", svg: () => R(0, 0, 30, 20, "#A51931") + R(0, 3.33, 30, 13.34, "#fff") + R(0, 6.67, 30, 6.66, "#2D2A4A") },
    { id: "cl", name: "Chile", cap: "Santiago", cont: "South America", t: 3, g: "star", svg: () => R(0, 0, 30, 20, "#fff") + R(0, 10, 30, 10, "#D52B1E") + R(0, 0, 10, 10, "#0039A6") + star(5, 5, 2.4, "#fff") },
    { id: "gh", name: "Ghana", cap: "Accra", cont: "Africa", t: 3, g: "star", svg: () => H(["#CE1126", "#FCD116", "#006B3F"]) + star(15, 10.3, 3.2, "#000") },
    { id: "eg", name: "Egypt", cap: "Cairo", cont: "Africa", t: 2, g: "tri-h", svg: () => H(["#CE1126", "#fff", "#000"]) + C(15, 10, 2, "#C09300") },
    { id: "ng", name: "Nigeria", cap: "Abuja", cont: "Africa", t: 2, g: "tri-v", svg: () => V(["#008751", "#fff", "#008751"]) },
    { id: "ie", name: "Ireland", cap: "Dublin", cont: "Europe", t: 2, g: "tri-v", svg: () => V(["#169B62", "#fff", "#FF883E"]) },
    { id: "ru", name: "Russia", cap: "Moscow", cont: null, t: 2, g: "tri-h", svg: () => H(["#fff", "#0039A6", "#D52B1E"]) },
    { id: "nl", name: "Netherlands", cap: "Amsterdam", cont: "Europe", t: 2, g: "tri-h", svg: () => H(["#AE1C28", "#fff", "#21468B"]) },
    { id: "be", name: "Belgium", cap: "Brussels", cont: "Europe", t: 3, g: "tri-v", svg: () => V(["#000", "#FDDA24", "#EF3340"]) },
    { id: "ua", name: "Ukraine", cap: "Kyiv", cont: "Europe", t: 2, g: "tri-h", svg: () => H(["#0057B7", "#FFD700"]) },
    { id: "pl", name: "Poland", cap: "Warsaw", cont: "Europe", t: 3, g: "two", svg: () => H(["#fff", "#DC143C"]) },
    { id: "id", name: "Indonesia", cap: "Jakarta", cont: "Asia", t: 3, g: "two", svg: () => H(["#CE1126", "#fff"]) },
    { id: "co", name: "Colombia", cap: "Bogotá", cont: "South America", t: 3, g: "tri-h", svg: () => R(0, 0, 30, 20, "#CE1126") + R(0, 0, 30, 15, "#003893") + R(0, 0, 30, 10, "#FCD116") },
    { id: "pe", name: "Peru", cap: "Lima", cont: "South America", t: 3, g: "tri-v", svg: () => V(["#D91023", "#fff", "#D91023"]) },
    { id: "mx", name: "Mexico", cap: "Mexico City", cont: "North America", t: 2, g: "tri-v", svg: () => V(["#006847", "#fff", "#CE1126"]) + C(15, 10, 2.2, "#8C5A2B") + C(15, 10, 1.2, "#6B8E23") },
    { id: "za", name: "South Africa", cap: "Pretoria", cont: "Africa", t: 2, g: "odd",
      svg: () => R(0, 0, 30, 10, "#E03C31") + R(0, 10, 30, 10, "#001489") + `<polyline points="0,0 13,10 30,10" stroke="#fff" stroke-width="6.6" fill="none"/><polyline points="0,20 13,10" stroke="#fff" stroke-width="6.6" fill="none"/>`
        + `<polyline points="0,0 13,10 30,10" stroke="#007749" stroke-width="4" fill="none"/><polyline points="0,20 13,10" stroke="#007749" stroke-width="4" fill="none"/>` + P("0,2.2 0,17.8 10.4,10", "#FFB81C") + P("0,4 0,16 8,10", "#000") },
    { id: "ae", name: "United Arab Emirates", cap: "Abu Dhabi", cont: "Asia", t: 3, g: "tri-h", svg: () => H(["#00732F", "#fff", "#000"]) + R(0, 0, 8, 20, "#FF0000") },
    { id: "kr", name: "South Korea", cap: "Seoul", cont: "Asia", t: 2, g: "circle",
      svg: () => R(0, 0, 30, 20, "#fff") + `<g transform="rotate(34 15 10)"><path d="M10,10 A5,5 0 0 1 20,10 Z" fill="#CD2E3A"/><path d="M10,10 A5,5 0 0 0 20,10 Z" fill="#0047A0"/>${C(12.5, 10, 2.5, "#CD2E3A")}${C(17.5, 10, 2.5, "#0047A0")}</g>`
        + [[5, 4.5, 34], [25, 15.5, 34], [25, 4.5, -34], [5, 15.5, -34]].map(([x, y, a]) => `<g transform="rotate(${a} ${x} ${y})">${R(x - 2.2, y - 2, 4.4, 0.8, "#000")}${R(x - 2.2, y - 0.4, 4.4, 0.8, "#000")}${R(x - 2.2, y + 1.2, 4.4, 0.8, "#000")}</g>`).join("") },
  ];
  const byId = Object.fromEntries(FLAGS.map(f => [f.id, f]));
  const flagSVG = (f, cls = "fq-flag") => `<svg class="${cls}" viewBox="0 0 30 20" role="img" aria-label="Flag of ${f.name}">${f.svg()}</svg>`;
  const flagChoice = f => ({ label: f.name, html: flagSVG(f) });
  const CONTS = ["Europe", "Asia", "Africa", "North America", "South America", "Oceania"];

  // Wrong answers: prefer look-alikes for older players, any flag otherwise.
  function others(f, pool, s, k = 6) {
    const same = shuffle(pool.filter(o => o !== f && o.g === f.g)), rest = shuffle(pool.filter(o => o !== f && o.g !== f.g));
    return (s >= 9 ? same.concat(rest) : shuffle(same.concat(rest))).slice(0, k);
  }
  const poolFor = s => FLAGS.filter(f => f.t <= (s < 6 ? 1 : s < 9 ? 2 : 3));

  function spotFlag(s) {
    const f = pick(FLAGS.filter(x => x.clue)), wrong = shuffle(FLAGS.filter(x => x !== f && x.g !== f.g && x.clue)).slice(0, 2);
    return choose(`Find the flag with ${f.clue}.`, flagChoice(f), wrong.map(flagChoice), { explain: `This is ${f.name}'s flag. It has ${f.clue}.` }, 3);
  }
  function flagOf(s) { // name -> pick the flag
    const pool = poolFor(s), f = pick(pool);
    return choose(`Which is the flag of ${f.name}?`, flagChoice(f), others(f, pool, s).map(flagChoice), { explain: `${f.name}'s flag is the one shown here.` }, s < 6 ? 3 : 4);
  }
  function nameFlag(s) { // flag -> name it
    const pool = poolFor(s), f = pick(pool);
    return choose("Which country has this flag?", f.name, others(f, pool, s).map(o => o.name), { visual: flagSVG(f, "fq-flag big"), explain: `That's the flag of ${f.name}.` }, s < 6 ? 3 : 4);
  }
  function continent(s) {
    const f = pick(poolFor(s).filter(x => x.cont));
    return choose(`Which continent is ${f.name} in?`, f.cont, CONTS.filter(c => c !== f.cont), { visual: flagSVG(f, "fq-flag big"), explain: `${f.name} is in ${f.cont}.${f.cont === "Oceania" ? " Oceania is Australia and the Pacific islands." : ""}` }, s < 9 ? 3 : 4);
  }
  function capital(s) {
    const pool = poolFor(s).filter(f => f.cap !== f.name), f = pick(pool);
    const wrong = shuffle(pool.filter(o => o !== f && (s >= 12 ? o.cont === f.cont : true))).map(o => o.cap);
    if (wrong.length < 3) wrong.push(...shuffle(pool.filter(o => o !== f)).map(o => o.cap));
    return choose(`What is the capital city of ${f.name}?`, f.cap, wrong, { visual: flagSVG(f, "fq-flag big"), explain: `The capital of ${f.name} is ${f.cap}.` }, 4);
  }

  // ---- compass ----
  const DIRS8 = ["North", "North-East", "East", "South-East", "South", "South-West", "West", "North-West"];
  const compassSVG = deg => `<svg class="fq-compass" viewBox="-50 -50 100 100" role="img" aria-label="Compass with an arrow">
    <circle r="46" fill="#fff" stroke="#adb5bd" stroke-width="3"/>
    ${["N", "E", "S", "W"].map((t, i) => `<text x="${Math.sin(i * Math.PI / 2) * 36}" y="${-Math.cos(i * Math.PI / 2) * 36 + 5}" text-anchor="middle" font-size="14" font-weight="bold" fill="${t === "N" ? "#e03131" : "#495057"}">${t}</text>`).join("")}
    <g transform="rotate(${deg})"><polygon points="0,-30 7,4 0,-2 -7,4" fill="#1c7ed6"/><circle r="4" fill="#1a1f36"/></g></svg>`;
  function compass(s) {
    const eight = s >= 9, k = eight ? ri(0, 7) : ri(0, 3) * 2, d = DIRS8[k];
    return choose("Which way is the blue arrow pointing?", d, (eight ? DIRS8 : DIRS8.filter((_, i) => i % 2 === 0)).filter(x => x !== d),
      { visual: compassSVG(k * 45), explain: `The arrow points ${d}. Remember: N is at the top, then E, S, W going clockwise ("Never Eat Soggy Waffles").` }, 4);
  }

  // ---- grid map ----
  const PLACES = [["🏠", "house"], ["🏫", "school"], ["🌳", "tree"], ["🏥", "hospital"], ["⛲", "fountain"], ["🏪", "shop"], ["🐄", "farm"], ["🏰", "castle"], ["🎡", "big wheel"], ["🚉", "station"], ["🏖️", "beach"], ["🛝", "playground"]];
  const COLS = "ABCDE";
  function makeMap(n, count, fixed = []) {
    const cells = Array.from({ length: n * n }, () => null);
    fixed.forEach(([x, y, p]) => { cells[y * n + x] = p; });
    const left = shuffle(PLACES.filter(p => !fixed.some(f => f[2] === p))), free = shuffle(cells.map((c, i) => c ? -1 : i).filter(i => i >= 0));
    for (let i = 0; i < count - fixed.length && i < free.length; i++) cells[free[i]] = left[i];
    return cells;
  }
  function mapHTML(cells, n, opts = {}) {
    let h = `<div class="fq-mapwrap"><div class="fq-map" style="grid-template-columns:${opts.refs ? "18px " : ""}repeat(${n}, 1fr)">`;
    for (let y = 0; y < n; y++) {
      if (opts.refs) h += `<span class="fq-ref">${n - y}</span>`;
      for (let x = 0; x < n; x++) { const c = cells[y * n + x]; h += `<span class="fq-cell"${c ? ` title="${c[1]}"` : ""}>${c ? c[0] : ""}</span>`; }
    }
    if (opts.refs) { h += `<span></span>`; for (let x = 0; x < n; x++) h += `<span class="fq-ref">${COLS[x]}</span>`; }
    h += `</div>${opts.young ? "" : `<div class="fq-rose" aria-hidden="true"><b>N</b><span>W ✛ E</span><b>S</b></div>`}</div>`;
    return h;
  }
  const W4 = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  function mapNear(s) { // youngest: above / below / left / right
    const n = 3, word = pick(Object.keys(W4)), [dx, dy] = W4[word];
    let x, y; do { x = ri(0, n - 1); y = ri(0, n - 1); } while (x + dx < 0 || x + dx >= n || y + dy < 0 || y + dy >= n);
    const [a, b] = shuffle(PLACES.slice()).slice(0, 2), cells = makeMap(n, 4, [[x, y, a], [x + dx, y + dy, b]]);
    const ask = { up: "just above", down: "just below", left: "just left of", right: "just right of" }[word];
    const wrong = cells.filter(c => c && c !== b && c !== a).map(c => `${c[0]} ${c[1]}`);
    return choose(`What is ${ask} the ${a[0]} ${a[1]}?`, `${b[0]} ${b[1]}`, wrong.concat([`${a[0]} ${a[1]}`]), { visual: mapHTML(cells, n, { young: true }), explain: `The ${b[1]} is ${ask} the ${a[1]}.` }, 3);
  }
  function dirName(dx, dy) { // dy > 0 = further down the map = south
    const ns = dy < 0 ? "North" : dy > 0 ? "South" : "", ew = dx > 0 ? "East" : dx < 0 ? "West" : "";
    return ns && ew ? `${ns}-${ew}` : ns || ew;
  }
  function mapDir(s) {
    const n = s < 9 ? 4 : 5, eight = s >= 9, [a, b] = shuffle(PLACES.slice()).slice(0, 2);
    let ax, ay, bx, by;
    do { ax = ri(0, n - 1); ay = ri(0, n - 1); bx = ri(0, n - 1); by = ri(0, n - 1); }
    while ((ax === bx && ay === by) || (!eight && ax !== bx && ay !== by));
    const d = dirName(bx - ax, by - ay), cells = makeMap(n, s < 9 ? 5 : 7, [[ax, ay, a], [bx, by, b]]);
    const opts = (eight ? DIRS8 : DIRS8.filter((_, i) => i % 2 === 0)).filter(x => x !== d);
    return choose(`Which direction is the ${b[0]} ${b[1]} from the ${a[0]} ${a[1]}?`, d, opts, { visual: mapHTML(cells, n), explain: `Start at the ${a[1]} and look for the ${b[1]}: it is ${d}. North is the top of the map.` }, 4);
  }
  function gridRef(s) {
    const n = 5, cells = makeMap(n, 7), filled = cells.map((c, i) => c ? i : -1).filter(i => i >= 0), i = pick(filled), c = cells[i];
    const ref = j => `${COLS[j % n]}${n - Math.floor(j / n)}`;
    if (Math.random() < 0.5) {
      return choose(`What is at ${ref(i)}?`, `${c[0]} ${c[1]}`, filled.filter(j => j !== i).map(j => `${cells[j][0]} ${cells[j][1]}`),
        { visual: mapHTML(cells, n, { refs: true }), explain: `Go along the bottom to ${COLS[i % n]}, then up the side to ${n - Math.floor(i / n)}: that's the ${c[1]}. Along the corridor, then up the stairs!` }, 4);
    }
    const x = i % n, y = Math.floor(i / n), near = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]].map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => a >= 0 && a < n && b >= 0 && b < n).map(([a, b]) => ref(b * n + a));
    return choose(`What is the grid reference of the ${c[0]} ${c[1]}?`, ref(i), near.concat([`${n - y}${COLS[x]}`]),
      { visual: mapHTML(cells, n, { refs: true }), explain: `The ${c[1]} is in column ${COLS[x]} and row ${n - y}, so it's ${ref(i)}. Letter first, then number.` }, 4);
  }

  function make(s, i) {
    const kinds = s < 3 ? [spotFlag, mapNear]
      : s < 6 ? [flagOf, nameFlag, compass, spotFlag, mapNear]
        : s < 9 ? [flagOf, nameFlag, continent, compass, mapDir]
          : s < 12 ? [nameFlag, flagOf, capital, continent, compass, mapDir]
            : [capital, flagOf, nameFlag, mapDir, gridRef, continent];
    return kinds[(i + ri(0, 1) * kinds.length + Math.floor(i / kinds.length)) % kinds.length](s);
  }
  window.FlagQuest = { FLAGS, byId, flagSVG, make, dirName, kinds: { spotFlag, flagOf, nameFlag, continent, capital, compass, mapNear, mapDir, gridRef } };

  window.GameKit.run({
    id: "flag-quest", title: "Flag & Map Quest", icon: "🌍", subject: "world", rounds: 10, make,
    how: ["Spot flags, name countries and find your way on maps.", "The youngest players find flags by their pictures and say what's above, below, left or right.",
      "Older players learn continents, capital cities, compass directions (N, E, S, W and the in-betweens) and grid references.",
      "On a grid map: letter first (along the bottom), then number (up the side).", "10 questions. Right answers in a row score a streak bonus."],
  });
})();
