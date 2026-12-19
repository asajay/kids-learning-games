// Sunny Road in the city edition: city actions earn SP (crime never does), quests pay once, the chip sits in the HUD,
// the 16-18 Top 20 is on by default, and opening the panel pauses the game.
const page = require("./_page");

module.exports = {
  page: page(),
  reset: () => {
    const R = window.SunnyRoad;
    R.close();
    localStorage.removeItem("road:tester");
    localStorage.removeItem("lb:sunny-road_16-18");
    R._test.setClock(() => new Date("2026-12-16T10:00:00"));
    R._test.reload();
    R.state.days["2026-12-16"] = { a: {}, e: 0, m: 60, g: R.goals().map(g => g.id).concat("*all"), o: {}, k: [] };   // today's goals already done
  },
  tests: [
    {
      name: "city actions earn Sunny Points; stealing and gang fights earn none",
      run: p => p.evaluate(() => {
        const R = window.SunnyRoad, MC = window.MC, fail = [];
        if (R.band !== "16-18") fail.push(`band is ${R.band}`);
        // Everyday SP only: a first taxi fare or jump can also finish a city quest, which pays its own 100.
        const ev = R._test.everyday;
        MC.track("taxi");
        if (ev() !== 15) fail.push(`a taxi fare gave ${ev()} SP`);
        MC.track("steal"); MC.track("gang");
        if (ev() !== 15) fail.push(`stealing or a gang fight gave ${ev() - 15} SP`);
        MC.track("air", 0.4);
        if (ev() !== 15) fail.push("a tiny hop off a ramp gave SP");
        MC.track("air", 2.2);
        if (ev() !== 20) fail.push(`2 s of air gave ${ev() - 15} SP`);
        return { fail, info: `${R.totals().total} SP` };
      }),
    },
    {
      name: "city quests pay 100 SP once, the HUD chip shows your place, the Top 20 is on for 16-18",
      run: p => p.evaluate(() => {
        const R = window.SunnyRoad, MC = window.MC, fail = [];
        const t0 = R.totals().total;
        MC.track("fuel");   // finishes the "Fill her up" quest if it isn't done yet
        const quest = R.totals().total - t0 - 5;
        if (quest !== 100 && quest !== 0) fail.push(`quest paid ${quest} SP`);
        if (R.quest("fuel", "Fill her up") !== 0 && quest === 100) fail.push("the same quest paid twice");
        const chip = document.getElementById("road-chip");
        if (!chip || !chip.closest(".mc-hud")) fail.push("no Sunny Road chip in the city HUD");
        if (!R.board("all").some(e => e.nickname === "tester")) fail.push("a 16-18 player isn't on the Top 20 by default");
        if (chip && !/#1/.test(chip.textContent)) fail.push(`chip says "${chip.textContent}", expected #1`);
        return { fail };
      }),
    },
    {
      name: "opening Sunny Road pauses the city; Escape closes the panel and leaves the menu up",
      run: p => p.evaluate(() => {
        const R = window.SunnyRoad, fail = [];
        document.getElementById("play-btn").click();
        if (!document.getElementById("menu").hidden) fail.push("Play didn't close the menu");
        document.getElementById("road-chip").click();
        if (!R.isOpen) fail.push("chip didn't open the panel");
        if (document.getElementById("menu").hidden) fail.push("the game kept running behind the panel");
        document.querySelector(".sr-panel .sr-tabs button").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        if (R.isOpen) fail.push("Escape didn't close the panel");
        if (document.getElementById("menu").hidden) fail.push("Escape in the panel also closed the pause menu");
        return { fail };
      }),
    },
  ],
};
