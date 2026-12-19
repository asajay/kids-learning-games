// Sunny Town learning: word signs, stop-look-cross stars, weather, the hands-on cashier, school lessons and the bank goal.
module.exports = {
  page: {
    url: "world/sunny-town/index.html",
    storage: { age: "9-11", nickname: "learner", "town:gfx": "low", "town:view": "2d", "town:toured:learner": "1", "town:weather": "sunny" },
    ready: () => window.SunnyTown && window.SunnyTown.step && window.TownLearn,
  },
  reset: () => {
    const S = window.SunnyTown, p = S.player;
    for (const k in S.keys) S.keys[k] = false;
    if (p.inCar) p.inCar = false;
    Object.assign(p, { carV: 0, swimming: false, jump: 0, jumpZ: 0, kx: 0, ky: 0, sit: null, ride: null, lookT: 0 });
    S.closePlace();
    // Mark every quest done, so a quest finishing in the middle of a test doesn't add stars.
    S.save.questsDone = Object.fromEntries(["friends", "explore", "litter", "cat", "bread", "worker", "cross", "saver", "pet", "signs", "lookcross", "till", "lessons", "goal", "weather", "home"].map(k => [k, true]));
  },
  tests: [
    {
      name: "word signs stand on free ground, are solid from every side and read themselves",
      run: page => page.evaluate(() => {
        const S = window.SunnyTown, { T, TILES } = S, p = S.player, fail = [];
        if (S.SIGNS.length < 8) fail.push(`only ${S.SIGNS.length} of ${window.TownLearn.SIGNS.length} signs found a spot`);
        const ok = new Set([TILES.G, TILES.FLOWER, TILES.SAND]);
        S.save.signs = {};
        const DIRS = [["arrowup"], ["arrowdown"], ["arrowleft"], ["arrowright"], ["arrowup", "arrowleft"], ["arrowup", "arrowright"], ["arrowdown", "arrowleft"], ["arrowdown", "arrowright"]];
        let walks = 0;
        for (const s of S.SIGNS) {
          if (!ok.has(S.at(s.tx, s.ty))) fail.push(`${s.id} sign stands on tile type ${S.at(s.tx, s.ty)} at ${s.tx},${s.ty}`);
          if (S.BENCHES.some(b => Math.hypot(b.x - s.x, b.y - s.y) < T)) fail.push(`${s.id} sign is on a bench`);
          if (S.lamps.some(([lx, ly]) => Math.hypot(lx - s.x, ly + 26 - s.y) < T * 0.8)) fail.push(`${s.id} sign is on a lamp post`);
          for (const keys of DIRS) {
            // Start 1.4 tiles away on the opposite side and walk straight at the post.
            const dx = (keys.includes("arrowleft") ? 1 : keys.includes("arrowright") ? -1 : 0), dy = (keys.includes("arrowup") ? 1 : keys.includes("arrowdown") ? -1 : 0);
            p.x = s.x + dx * T * 1.4; p.y = s.y - 3 + dy * T * 1.4;
            if (S.at(Math.floor(p.x / T), Math.floor(p.y / T)) === TILES.TREE || S.at(Math.floor(p.x / T), Math.floor(p.y / T)) === TILES.BUILD) continue;
            for (const k in S.keys) S.keys[k] = false;
            for (const k of keys) S.keys[k] = true;
            let closest = Infinity;
            for (let i = 0; i < 45; i++) { S.step(1); closest = Math.min(closest, Math.hypot(p.x - s.x, p.y + 3 - s.y)); }
            walks++;
            if (closest < 13.5) { fail.push(`walked into the ${s.id} sign post from ${keys.join("+")}: ${closest.toFixed(1)} px from its middle`); break; }
          }
        }
        for (const k in S.keys) S.keys[k] = false;
        const read = Object.keys(S.save.signs || {}).length;
        if (read < S.SIGNS.length) fail.push(`walking up to every sign read only ${read} of ${S.SIGNS.length}`);
        return { fail, info: `${S.SIGNS.length} signs, ${walks} walks` };
      }),
    },
    {
      name: "townsfolk never walk through a sign post (60 game seconds)",
      run: page => page.evaluate(() => {
        const S = window.SunnyTown, fail = [];
        for (let i = 0; i < 60 * 30; i++) {
          S.step(1);
          if (i % 5) continue;
          for (const n of S.NPCS) for (const s of S.SIGNS) if (Math.hypot(n.x - s.x, n.y + 3 - s.y) < 12) { fail.push(`${n.name} walked into the ${s.id} sign`); return { fail }; }
        }
        return { fail, info: `${S.NPCS.length} people` };
      }),
    },
    {
      name: "stopping at the kerb before a zebra crossing earns a star every 3 crossings",
      run: page => page.evaluate(() => {
        const S = window.SunnyTown, { T, TILES } = S, p = S.player, fail = [], sv = S.save;
        const cars = S.cars.splice(0);   // an empty road, so nothing stops you crossing
        try {
          const c = S.ROAD_COLS[1], r = S.ROAD_ROWS[1], zx = c - 2;
          if (S.at(zx, r) !== TILES.CROSS) return { fail: [`no zebra at ${zx},${r}`] };
          Object.assign(sv, { lookCross: 0, crossStars: 0, safeCross: 5 });
          const cross = (stop, down) => {
            for (const k in S.keys) S.keys[k] = false;
            p.x = (zx + 0.5) * T; p.y = (down ? r - 1 + 0.4 : r + 2 + 0.6) * T; S.step(2);
            if (stop) S.step(Math.ceil(S.LOOK_WAIT * 30) + 6);
            const looked = S.kerb.looked;
            S.keys[down ? "arrowdown" : "arrowup"] = true;
            for (let i = 0; i < 90; i++) { S.step(1); if (down ? p.y > (r + 2.7) * T : p.y < (r - 1.7) * T) break; }
            S.keys.arrowdown = S.keys.arrowup = false; S.step(3);
            return looked;
          };
          const stars0 = sv.stars;
          if (cross(false, true)) fail.push("counted as looking without stopping at the kerb");
          if (sv.lookCross !== 0) fail.push(`crossing without stopping counted as stop-and-look (${sv.lookCross})`);
          if (sv.safeCross !== 6) fail.push(`a zebra crossing should still count as safe (safeCross ${sv.safeCross})`);
          for (let i = 0; i < 3; i++) if (!cross(true, i % 2 === 0)) fail.push(`stopping at the kerb (crossing ${i + 1}) did not count as looking`);
          if (sv.lookCross !== 3) fail.push(`3 stop-and-look crossings counted ${sv.lookCross}`);
          if (sv.crossStars !== 1 || sv.stars !== stars0 + 1) fail.push(`3 careful crossings should give 1 star (crossStars ${sv.crossStars}, stars +${sv.stars - stars0})`);
          return { fail, info: `lookCross ${sv.lookCross}, stars +${sv.stars - stars0}` };
        } finally { S.cars.push(...cars); for (const k in S.keys) S.keys[k] = false; }
      }),
    },
    {
      name: "weather follows the setting, fades in and out, and auto weather changes with time",
      run: page => page.evaluate(() => {
        const S = window.SunnyTown, W = S.weather, fail = [];
        S.setWeather("rainy"); S.step(30 * 20);
        if (W.kind !== "rainy" || W.rain < 0.95 || W.cloud < 0.95) fail.push(`rainy setting: kind ${W.kind}, rain ${W.rain.toFixed(2)}, cloud ${W.cloud.toFixed(2)}`);
        if (localStorage.getItem("town:weather") !== "rainy") fail.push("weather setting is not saved");
        S.setWeather("sunny"); S.step(30 * 2);
        if (!(W.rain > 0 && W.rain < 1)) fail.push(`rain should fade out, not stop at once (rain ${W.rain})`);
        S.step(30 * 20);
        if (W.rain !== 0 || W.cloud !== 0) fail.push(`after the rain stopped: rain ${W.rain}, cloud ${W.cloud}`);
        if (!(W.rainbow > 0)) fail.push("no rainbow after rain turned to sun");
        S.setWeather("cloudy"); S.step(30 * 20);
        if (W.rain !== 0 || Math.abs(W.cloud - 0.6) > 0.01) fail.push(`cloudy: rain ${W.rain}, cloud ${W.cloud}`);
        S.setWeather("auto");
        const kinds = {}, day0 = S.save.day, min0 = S.save.minutes;
        for (let d = 1; d <= 8; d++) for (let b = 0; b < 6; b++) { S.save.day = d; S.save.minutes = b * 240 + 30; S.step(1); kinds[W.kind] = (kinds[W.kind] || 0) + 1; }
        S.save.day = day0; S.save.minutes = min0;
        for (const k of ["sunny", "cloudy", "rainy"]) if (!kinds[k]) fail.push(`auto weather never picked ${k} in 8 days: ${JSON.stringify(kinds)}`);
        S.setWeather("sunny"); S.step(30 * 20);
        return { fail, info: JSON.stringify(kinds) };
      }),
    },
    {
      name: "cashier change sums work for every age and level",
      run: page => page.evaluate(() => {
        const L = window.TownLearn, fail = [];
        for (let s = 0; s <= 14; s++) for (let i = 0; i < 40; i++) {
          const t = L.makeTill(s), sum = t.fewest.reduce((a, b) => a + b, 0);
          if (!(t.target > 0)) fail.push(`skill ${s}: change ${t.target}`);
          if (sum !== t.target) fail.push(`skill ${s}: fewest coins add to ${sum}, not ${t.target}`);
          if (t.fewest.some(c => !t.coins.includes(c))) fail.push(`skill ${s}: uses a coin you can't tap`);
          if (t.fewest.length > 30) fail.push(`skill ${s}: needs ${t.fewest.length} coins (tray holds 30)`);
          if (fail.length > 6) return { fail };
        }
        return { fail, info: "15 skills x 40 shoppers" };
      }),
    },
    {
      name: "cashier shift: right change pays, wrong change explains how to count on",
      run: async page => {
        const fail = [];
        const coins0 = await page.evaluate(() => {
          const S = window.SunnyTown; S.save.minutes = 10 * 60; S.save.jobs = {};
          S.openPlace(S.PLACES.find(p => p.id === "market"));
          document.querySelector('[data-job="till"]').click();
          return S.save.coins;
        });
        for (let round = 0; round < 5; round++) {
          await page.waitForSelector(".till .till-give:not([disabled]), .till .till-coins .coin:not([disabled])", { timeout: 8000 });
          const res = await page.evaluate(wrong => {
            const box = document.querySelector(".till"), target = +box.dataset.change;
            const vals = [...box.querySelectorAll(".till-coins .coin")].map(b => +b.dataset.v).sort((a, b) => b - a);
            let left = target + (wrong ? vals[vals.length - 1] : 0);
            for (const v of vals) while (left >= v) { box.querySelector(`.till-coins .coin[data-v="${v}"]`).click(); left -= v; }
            box.querySelector(".till-give").click();
            return { target, fb: document.querySelector(".job-fb").className + " | " + document.querySelector(".job-fb").textContent };
          }, round === 1);
          if (round === 1 ? !/bad/.test(res.fb) || !/Count on|Count them/.test(res.fb) : !/good/.test(res.fb)) fail.push(`round ${round + 1} (change ${res.target}): ${res.fb}`);
          await page.waitForFunction(r => !document.querySelector(".till") || document.querySelector("#place-title").textContent.includes("done") || document.querySelector("#place-text").textContent.includes(`Job ${r + 2} `), round, { timeout: 8000 });
        }
        await page.waitForFunction(() => document.querySelector("#place-title").textContent.includes("done"), null, { timeout: 8000 });
        const end = await page.evaluate(() => ({ coins: window.SunnyTown.save.coins, jobs: window.SunnyTown.save.jobs }));
        if (end.jobs.till !== 1) fail.push(`cashier shift not saved: ${JSON.stringify(end.jobs)}`);
        if (end.coins <= coins0) fail.push(`no pay: coins ${coins0} -> ${end.coins}`);
        await page.evaluate(() => window.SunnyTown.closePlace());
        return { fail, info: `paid ${end.coins - coins0}` };
      },
    },
    {
      name: "every school lesson question has one right answer, for every age",
      run: page => page.evaluate(() => {
        const L = window.TownLearn, fail = [];
        for (const les of L.LESSONS) for (let s = 0; s <= 14; s++) {
          les.start(); const seen = new Set();
          for (let i = 0; i < 5; i++) {
            const q = les.q(s), oks = q.choices.filter(c => c.ok), labels = new Set(q.choices.map(c => c.label));
            if (q.choices.length !== 3 || oks.length !== 1 || labels.size !== 3 || oks[0].label !== q.answerText) fail.push(`${les.title} skill ${s}: bad question "${q.prompt}"`);
            if (seen.has(q.prompt + q.show)) fail.push(`${les.title} skill ${s}: question repeated in one lesson: "${q.prompt}"`);
            seen.add(q.prompt + q.show);
          }
          if (fail.length > 6) return { fail };
        }
        return { fail, info: `${L.LESSONS.length} lessons x 15 skills` };
      }),
    },
    {
      name: "taking a lesson at the school pays and is saved",
      run: async page => {
        await page.evaluate(() => {
          const S = window.SunnyTown; S.save.minutes = 10 * 60; S.save.jobs = {};
          S.openPlace(S.PLACES.find(p => p.id === "school"));
          document.querySelector('[data-job="lesson-weather"]').click();
        });
        for (let i = 0; i < 5; i++) {
          await page.waitForSelector(".job-choices .choice:not([disabled])", { timeout: 8000 });
          await page.evaluate(() => document.querySelector(".job-choices .choice").click());
          await page.waitForFunction(() => !document.querySelector(".job-choices .choice:not([disabled])"), null, { timeout: 4000 });
        }
        await page.waitForFunction(() => document.querySelector("#place-title").textContent.includes("Lesson done"), null, { timeout: 8000 });
        const jobs = await page.evaluate(() => { const j = window.SunnyTown.save.jobs; window.SunnyTown.closePlace(); return j; });
        return { fail: jobs["lesson-weather"] === 1 ? [] : [`lesson not saved: ${JSON.stringify(jobs)}`] };
      },
    },
    {
      name: "reaching a savings goal at the bank gives a star once",
      run: page => page.evaluate(() => {
        const S = window.SunnyTown, sv = S.save, fail = [];
        sv.owned = {}; sv.goalHit = null; sv.goalsDone = 0;
        S.openPlace(S.PLACES.find(p => p.id === "bank"));
        const chip = document.querySelector(".goal-pick [data-goal]");
        if (!chip) return { fail: ["no goals to pick at the bank"] };
        chip.click();
        const goal = sv.goal, price = window.TownJobs.SHOPS.garage.concat(window.TownJobs.SHOPS.clothes, window.TownJobs.SHOPS.home, window.TownJobs.SHOPS.pets).find(i => i.id === goal).price;
        sv.bank = price - 1; sv.coins = 500;
        S.openPlace(S.PLACES.find(p => p.id === "bank"));
        if (!document.querySelector(".goal-plan")) fail.push("no saving plan shown below the goal");
        S.closePlace();
        const st0 = sv.stars;
        S.step(30);
        if (sv.goalHit) fail.push("goal counted before savings reached it (wallet coins must not count)");
        sv.bank = price; S.step(30);
        if (sv.goalHit !== goal || sv.stars !== st0 + 1) fail.push(`goal reached: goalHit ${sv.goalHit}, stars +${sv.stars - st0}`);
        S.step(60);
        if (sv.stars !== st0 + 1) fail.push(`goal star given again: stars +${sv.stars - st0}`);
        return { fail, info: `goal ${goal} (${price})` };
      }),
    },
  ],
};
