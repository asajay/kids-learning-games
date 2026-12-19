// Sunny Road (js/sunny-road.js) in the kid town: Sunny Points, daily caps, daily goals, the road, the Top 20 and cheat checks.
const NICK = "roadkid";   // tests run on Wednesday 2026-12-16; that week starts Monday 2026-12-14

module.exports = {
  page: {
    url: "world/sunny-town/index.html",
    storage: { age: "9-11", nickname: NICK, "town:gfx": "low", "town:view": "2d", [`town:toured:${NICK}`]: "1", "town:weather": "sunny" },
    ready: () => window.SunnyTown && window.SunnyTown.step && window.SunnyRoad && window.SunnyRoad.state,
  },
  // A fresh Sunny Road save on a fixed day before each test.
  reset: (() => {
    const R = window.SunnyRoad;
    R.close();
    localStorage.removeItem("road:roadkid");
    localStorage.removeItem("lb:sunny-road_u12");
    R._test.setClock(() => new Date("2026-12-16T10:00:00"));
    R._test.reload();
  }),
  tests: [
    {
      name: "road levels: level 2 at 100 SP, level 50 at 28,420 SP, gold stars after that",
      run: page => page.evaluate(() => {
        const { levelStart, levelInfo } = window.SunnyRoad._test, fail = [];
        if (levelStart(1) !== 0 || levelStart(2) !== 100 || levelStart(3) !== 220) fail.push(`start of levels 1-3: ${levelStart(1)}, ${levelStart(2)}, ${levelStart(3)}`);
        if (levelStart(50) !== 28420) fail.push(`level 50 starts at ${levelStart(50)}`);
        let last = 0;
        for (let sp = 0; sp < 40000; sp += 37) { const L = levelInfo(sp).level; if (L < last) fail.push(`level went down at ${sp} SP`); last = L; }
        if (levelInfo(99).level !== 1 || levelInfo(100).level !== 2) fail.push("level 2 should start at exactly 100 SP");
        const g = levelInfo(28420 + 1500 * 2 + 10);
        if (g.level !== 50 || g.goldStars !== 2) fail.push(`past level 50: level ${g.level}, gold stars ${g.goldStars}`);
        return { fail };
      }),
    },
    {
      name: "everyday points stop at 300 a day and at 40 a minute played",
      run: page => page.evaluate(() => {
        const R = window.SunnyRoad, fail = [];
        const d = () => R.state.days["2026-12-16"];
        // Not played yet: only the start allowance (60) counts, however many shifts are faked.
        for (let i = 0; i < 50; i++) R.track("shift");
        if (R.totals().total > 60 + 150) fail.push(`50 shifts with no play time gave ${R.totals().total} SP`);
        const everyday = R._test.everyday;
        if (everyday() !== 60) fail.push(`everyday SP with 0 minutes is ${everyday()}, expected 60`);
        d().m = 2;
        if (everyday() !== 140) fail.push(`everyday SP after 2 minutes is ${everyday()}, expected 140`);
        d().m = 60;
        for (let i = 0; i < 200; i++) R.track("shift");
        if (everyday() !== 300) fail.push(`everyday SP after 250 shifts and an hour is ${everyday()}, expected 300`);
        // Saying hello to the same person again the same day gives nothing more.
        const a = R.track("talk", { key: "Baker Lily" }), b = R.track("talk", { key: "Baker Lily" });
        if (b !== 0 || d().a.talk !== 1) fail.push(`hello twice to the same person counted ${d().a.talk} times`);
        // Stealing is never worth points.
        if (R.track("steal") !== 0) fail.push("stealing gave SP");
        return { fail, info: `total ${R.totals().total} SP` };
      }),
    },
    {
      name: "daily goals: 2 for under 12s, +50 each, +50 bonus for all, new goals the next day",
      run: page => page.evaluate(() => {
        const R = window.SunnyRoad, fail = [];
        R.state.days["2026-12-16"] = { a: {}, e: 0, m: 60, g: [], o: {}, k: [] };
        const goals = R.goals();
        if (goals.length !== 2) fail.push(`${goals.length} goals for a 9-11 player, expected 2`);
        if (JSON.stringify(goals) !== JSON.stringify(R.goals())) fail.push("goals change during the same day");
        const t0 = R.totals().total;
        for (let i = 0; i < goals[0].n; i++) R.track(goals[0].act, { key: "p" + i });
        const t1 = R.totals().total;
        const per = window.SunnyRoad._test.ACTIONS[goals[0].act];
        const ev = per.sp * (per.learn ? 2 : 1) * goals[0].n;
        if (t1 - t0 !== 50 + ev) fail.push(`first goal gave ${t1 - t0} SP, expected 50 + ${ev}`);
        for (let i = 0; i < goals[1].n; i++) R.track(goals[1].act, { key: "q" + i });
        const g = R.state.days["2026-12-16"].g;
        if (!g.includes("*all")) fail.push("finishing both goals didn't give the bonus");
        const t2 = R.totals().total;
        const per2 = window.SunnyRoad._test.ACTIONS[goals[1].act];
        if (t2 - t1 !== 100 + per2.sp * (per2.learn ? 2 : 1) * goals[1].n) fail.push(`second goal + bonus gave ${t2 - t1} SP`);
        // Doing more of the same gives no more goal points.
        R.track(goals[0].act, { key: "extra" });
        if (R.state.days["2026-12-16"].g.length !== 3) fail.push(`goals list is ${JSON.stringify(R.state.days["2026-12-16"].g)}`);
        // Another day: goals start again (and are picked for that day).
        window.SunnyRoad._test.setClock(() => new Date("2026-12-17T10:00:00"));
        const tomorrow = R.goals();
        if (!tomorrow.length) fail.push("no goals the next day");
        return { fail, info: `today: ${goals.map(x => x.text).join(" / ")}; tomorrow: ${tomorrow.map(x => x.text).join(" / ")}` };
      }),
    },
    {
      name: "quests give 100 SP once; real town actions (visit, sign, crossing) earn SP",
      run: page => page.evaluate(() => {
        const R = window.SunnyRoad, S = window.SunnyTown, fail = [];
        R.state.days["2026-12-16"] = { a: {}, e: 0, m: 60, g: ["x", "y"], o: {}, k: [] };   // goals out of the way
        if (R.quest("friends", "Make friends") !== 100) fail.push("first quest didn't give 100 SP");
        if (R.quest("friends", "Make friends") !== 0) fail.push("the same quest paid twice");
        S.openPlace(S.PLACES[0]); S.closePlace();
        S.openPlace(S.PLACES[0]); S.closePlace();
        S.readSign(S.SIGNS[0], true);
        const a = R.state.days["2026-12-16"].a;
        if (a.enter !== 1) fail.push(`visiting the same place twice counted ${a.enter} visits`);
        if (a.sign !== 1) fail.push(`reading a sign counted ${a.sign}`);
        return { fail, info: `total ${R.totals().total} SP` };
      }),
    },
    {
      name: "Top 20: off by default for under 12s, then 20 rows, your row pinned below, last week's points not in this week",
      run: page => page.evaluate(() => {
        const R = window.SunnyRoad, fail = [];
        R.open("top");
        const panel = document.querySelector(".sr-panel");
        if (panel.hidden) fail.push("panel didn't open");
        if (panel.querySelector(".sr-top")) fail.push("an under-12 player sees the Top 20 before switching it on");
        if (R.board("all").some(e => e.nickname === "roadkid")) fail.push("an under-12 player is on the board before switching it on");
        panel.querySelector(".sr-body .sr-btn").click();
        // 25 other players this week, 5 more only last week.
        const list = [];
        for (let i = 0; i < 25; i++) list.push({ nickname: "kid" + i, icon: "cat", bg: 1, level: 5, total: 2000 + i * 10, wk: "2026-12-14", week: 500 + i * 10, t: i });
        for (let i = 0; i < 5; i++) list.push({ nickname: "old" + i, icon: "dog", bg: 2, level: 9, total: 9000, wk: "2026-12-07", week: 4000, t: i });
        localStorage.setItem("lb:sunny-road_u12", JSON.stringify(list));
        R.state.days["2026-12-16"] = { a: {}, e: 100, m: 60, g: [], o: {}, k: [] };
        R.track("shift");   // writes my row
        R.open("top");
        const rows = panel.querySelectorAll(".sr-top:not(.pinned) li");
        if (rows.length !== 20) fail.push(`${rows.length} rows in the Top 20`);
        if ([...rows].some(r => r.textContent.includes("old"))) fail.push("a player with no points this week is in this week's Top 20");
        if (!panel.querySelector(".sr-top.pinned li.me")) fail.push("your own row isn't pinned below the Top 20");
        const place = R.place("week");
        if (place !== 26) fail.push(`your place this week is ${place}, expected 26`);
        const chip = document.getElementById("road-chip");
        if (!chip || !/Lv/.test(chip.textContent)) fail.push(`HUD chip says "${chip && chip.textContent}"`);
        panel.querySelectorAll(".sr-subtabs button")[1].click();
        if (panel.querySelectorAll(".sr-top:not(.pinned) li")[0].textContent.indexOf("old") < 0) fail.push("all-time tab doesn't show the all-time leader first");
        R.close();
        return { fail };
      }),
    },
    {
      name: "a hand-edited save leaves the Top 20; a clock moved back pauses goals",
      run: page => page.evaluate(() => {
        const R = window.SunnyRoad, fail = [];
        R.state.board = true;
        R.state.days["2026-12-16"] = { a: {}, e: 100, m: 60, g: [], o: {}, k: [] };
        R.track("shift");
        if (!R.board("all").some(e => e.nickname === "roadkid")) fail.push("not on the board before the edit");
        const raw = JSON.parse(localStorage.getItem("road:roadkid"));
        raw.days["2026-12-16"].o["quest:fake"] = 99999;
        localStorage.setItem("road:roadkid", JSON.stringify(raw));
        R._test.reload();
        R.track("shift");
        if (!R.state.u) fail.push("edited save wasn't spotted");
        if (R.board("all").some(e => e.nickname === "roadkid")) fail.push("edited save is still on the board");
        // Clock back a day: the day already played is "in the future", goals are paused and it isn't counted.
        localStorage.removeItem("road:roadkid"); R._test.reload();
        R.state.days["2026-12-16"] = { a: {}, e: 100, m: 60, g: [], o: {}, k: [] };
        R._test.setClock(() => new Date("2026-12-15T10:00:00"));
        const goals = R.goals();
        for (const g of goals) for (let i = 0; i < g.n; i++) R.track(g.act, { key: "c" + i });
        if ((R.state.days["2026-12-15"].g || []).length) fail.push("goals were paid with the clock moved back");
        if (R.totals().total >= 100) fail.push(`a future day still counts: ${R.totals().total} SP`);
        return { fail };
      }),
    },
    {
      name: "icon picker: 12 free icons, locked ones can't be picked, choice is saved",
      run: page => page.evaluate(() => {
        const R = window.SunnyRoad, fail = [];
        R.open("me");
        const btns = [...document.querySelectorAll(".sr-icons button")];
        const free = btns.filter(b => !b.disabled).length;
        if (btns.length !== 48 || free !== 12) fail.push(`${btns.length} icons, ${free} free at level 1`);
        btns[3].click();
        if (R.state.icon !== "panda") fail.push(`picked icon saved as ${R.state.icon}`);
        if (JSON.parse(localStorage.getItem("road:roadkid")).icon !== "panda") fail.push("icon not stored");
        document.querySelectorAll(".sr-bgs button")[5].click();
        if (R.state.bg !== 5) fail.push("background colour not saved");
        R.close();
        return { fail };
      }),
    },
  ],
};
