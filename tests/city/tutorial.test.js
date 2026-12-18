// The quick tutorial: starts every time the game opens (first Play), each "try it" step moves on by itself
// once you do it, Next and Skip work, and the 📘 Tutorial button plays it again.
const page = require("./_page");
module.exports = {
  page: page(), reset: page.reset,
  tests: [
    {
      name: "tutorial starts on the first Play and each step moves on when you try it",
      run: p => p.evaluate(() => {
        const M = window.MetroCity, T = M.tutorial, pl = M.player, fail = [];
        document.getElementById("play-btn").click();
        if (!T.on || T.step !== 0) return { fail: ["tutorial did not start on Play"] };
        document.getElementById("tut-next").click();
        if (T.step !== 1) fail.push("Next didn't go to step 2");
        // Walk: hold W.
        Object.assign(pl, { x: pl.x, yaw: pl.yaw }); M.keys.add("w"); M.step(30 * 3); M.keys.clear(); M.step(40);
        if (T.step !== 2) fail.push(`walking didn't finish the Walk step (on step ${T.step + 1})`);
        // Look: arrow keys turn the head.
        M.keys.add("arrowleft"); M.step(30); M.keys.clear(); M.step(40);
        if (T.step !== 3) fail.push(`looking around didn't finish the Look step (on step ${T.step + 1})`);
        // Run and jump.
        M.keys.add("w"); M.keys.add("shift"); M.step(30); M.MC.input.jump = true; M.step(30); M.keys.clear(); M.step(40);
        if (T.step !== 4) fail.push(`running and jumping didn't finish the Run step (on step ${T.step + 1})`);
        // Map: M opens, M closes.
        const mm = document.getElementById("minimap");
        mm.classList.add("big"); M.step(5); mm.classList.remove("big"); M.step(40);
        if (T.step !== 5) fail.push(`opening and closing the map didn't finish the Map step (on step ${T.step + 1})`);
        for (let i = 5; i < T.STEPS.length; i++) document.getElementById("tut-next").click();
        if (T.on) fail.push("the last Next didn't close the tutorial");
        // Resume after a pause doesn't restart it; the 📘 Tutorial button does.
        document.getElementById("play-btn").click();
        if (T.on) fail.push("Resume restarted the tutorial");
        document.querySelector(".mc-tut-again").click();
        if (!T.on || T.step !== 0) fail.push("📘 Tutorial didn't play it again");
        document.getElementById("tut-skip").click();
        if (T.on) fail.push("Skip didn't close it");
        return { fail };
      }),
    },
  ],
};
