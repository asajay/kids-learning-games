// Autosave: your spot is saved every 30 s and when the page closes, and the next time the game opens you carry on
// from there (never inside a wall or the sea). "Start again at the plaza" forgets it.
const page = require("./_page");
const ready = page().ready;
module.exports = {
  page: page(), reset: page.reset,
  tests: [
    {
      name: "autosave every 30 s, and you carry on from the same spot after reopening",
      run: async p => {
        const fail = [];
        const a = await p.evaluate(() => {
          const M = window.MetroCity, pl = M.player;
          localStorage.removeItem("metro:spot");
          Object.assign(pl, { x: 40.5, z: 60.25, y: M.W.ground(40.5, 60.25), yaw: 1.1, mode: "walk" });
          if (M.W.hits(pl.x, pl.z, 0.4)) M.MC.unstick(pl, 0.4);
          M.step(30 * 31);   // standing still for 31 s: one autosave
          const s = JSON.parse(localStorage.getItem("metro:spot") || "null");
          return { s, x: pl.x, z: pl.z, chip: document.getElementById("saved").classList.contains("show") || !!s };
        });
        if (!a.s) return { fail: ["nothing was saved after 31 s"] };
        if (Math.hypot(a.s.x - a.x, a.s.z - a.z) > 0.5) fail.push(`saved spot ${a.s.x},${a.s.z} is not where you stood (${a.x.toFixed(1)},${a.z.toFixed(1)})`);
        await p.reload(); await p.waitForFunction(ready, null, { timeout: 120000 });
        const b = await p.evaluate(() => ({ x: MetroCity.player.x, z: MetroCity.player.z, loaded: MetroCity.save.loaded, msg: document.getElementById("menu-msg").textContent }));
        if (!b.loaded || Math.hypot(b.x - a.x, b.z - a.z) > 0.6) fail.push(`after reopening you were at ${b.x.toFixed(1)},${b.z.toFixed(1)}, not ${a.x.toFixed(1)},${a.z.toFixed(1)}`);
        if (!/Welcome back/.test(b.msg)) fail.push("no 'Welcome back' message in the menu");
        return { fail, info: `back at ${b.x.toFixed(1)},${b.z.toFixed(1)}` };
      },
    },
    {
      name: "a saved spot inside a wall or the sea is never used; Start again goes to the plaza",
      run: async p => {
        const fail = [];
        for (const [x, z, what] of [[0, 400, "outside the map"], [0, 236, "deep sea"], [NaN, 3, "broken save"]]) {
          // Planted after the game's own save-on-close, so it is what the next page load finds.
          await p.evaluate(([x, z]) => { const plant = () => localStorage.setItem("metro:spot", JSON.stringify({ v: 1, x, z, yaw: 0, tod: 12, hp: 100 })); addEventListener("pagehide", plant); document.addEventListener("visibilitychange", plant); addEventListener("unload", plant); }, [x, z]);
          await p.reload(); await p.waitForFunction(ready, null, { timeout: 120000 });
          const r = await p.evaluate(() => { const M = window.MetroCity, pl = M.player; return { x: pl.x, z: pl.z, hit: M.W.hits(pl.x, pl.z, 0.36), loaded: M.save.loaded }; });
          if (r.loaded || r.hit) fail.push(`a save ${what} put you at ${r.x},${r.z}`);
        }
        const r = await p.evaluate(() => {
          const M = window.MetroCity, pl = M.player, h = M.save.home;
          pl.x += 30; M.save.save(false);
          [...document.querySelectorAll("#menu button")].find(b => /Start again/.test(b.textContent)).click();
          return { back: Math.hypot(pl.x - h.x, pl.z - h.z) < 0.5, gone: !localStorage.getItem("metro:spot") };
        });
        if (!r.back) fail.push("Start again didn't put you at the plaza");
        if (!r.gone) fail.push("Start again didn't forget the saved spot");
        await p.evaluate(() => localStorage.removeItem("metro:spot"));
        return { fail };
      },
    },
  ],
};
