// Flying yourself: buy a ticket at check-in, go airside, board at Gate 1, ride a whole flight in the window seat
// (nothing on the ground stops for or hits you while you're up there), skip ahead, land and walk off the stairs.
const page = require("./_page");
module.exports = {
  page: page(), reset: page.reset,
  tests: [
    {
      name: "no ticket without the money, or while the police want you",
      run: p => p.evaluate(() => {
        const M = window.MetroCity, F = M.fly, pl = M.player, fail = [];
        Object.assign(pl, { x: F.DESK.x, z: F.DESK.z + 0.5, mode: "walk" });
        const cash = M.MC.cash; M.MC.addCash(-cash + 10);
        M.step(2); M.MC.input.act = true; M.step(3);
        if (F.ticket) fail.push("bought a ticket with only $10");
        M.MC.addCash(200); M.MC.addWanted(1); M.step(2);
        Object.assign(pl, { x: F.DESK.x, z: F.DESK.z + 0.5, mode: "walk" }); M.MC.input.act = true; M.step(3);
        if (F.ticket) fail.push("bought a ticket while wanted by the police");
        return { fail };
      }),
    },
    {
      name: "buy a ticket, board, fly a whole flight in the window seat and walk off",
      run: p => p.evaluate(() => {
        const M = window.MetroCity, F = M.fly, FL = M.MC.flight, TP = M.MC.travelPlaces, pl = M.player, fail = [];
        // Let the police give up first (previous test).
        for (let i = 0; i < 60 && M.MC.wantedLevel() > 0; i++) { Object.assign(pl, { x: 100, z: 60 }); M.step(30 * 5); }
        if (M.MC.wantedLevel() > 0) return { fail: ["police never gave up (can't test)"] };
        M.MC.addCash(100);
        const cash0 = M.MC.cash;
        Object.assign(pl, { x: F.DESK.x, z: F.DESK.z + 0.5, mode: "walk", vehicle: null });
        M.step(2);
        if (!/Buy a flight ticket/.test(document.getElementById("prompt").textContent)) fail.push("no 'Buy a flight ticket' hint at the check-in door");
        M.MC.input.act = true; M.step(2);
        if (!F.ticket) return { fail: [...fail, "pressing E at check-in didn't buy a ticket"] };
        if (M.MC.cash !== cash0 - F.PRICE) fail.push(`ticket cost ${cash0 - M.MC.cash}, not ${F.PRICE}`);
        if (!(pl.z < M.W.TERMINAL_Z) || M.W.hits(pl.x, pl.z, 0.36)) fail.push(`after check-in you're not on the apron behind the terminal (${pl.x.toFixed(1)},${pl.z.toFixed(1)})`);
        // Walk to the waiting line and wait for boarding.
        Object.assign(pl, { x: TP.WAIT.x + 4, z: TP.WAIT.z + 2.5 });
        let t = 0; while (TP.phase() !== "board" && t < 30 * 600) { M.step(15); t += 15; }
        if (TP.phase() !== "board") return { fail: [...fail, "boarding never started"] };
        // The door stays open for you while you dawdle near the stairs.
        M.step(30 * 20);
        if (TP.phase() !== "board") fail.push("the plane closed the door while you were waiting with a ticket");
        M.step(2);
        if (!/Board flight/.test(document.getElementById("prompt").textContent)) fail.push("no 'Board flight' hint at the waiting line");
        M.MC.input.act = true; M.step(2);
        if (pl.mode !== "fly" || !F.flying) return { fail: [...fail, "pressing E didn't board the plane"] };
        if (pl.model.visible) fail.push("your body is still visible after boarding");
        // Fly: nothing hurts you, the plane never waits for "you", the camera is at the window.
        const hp0 = pl.hp, m = FL.marks; let skipped = false, maxS = 0, sawAir = false, camOk = true;
        t = 0;
        while (pl.mode === "fly" && t < 30 * 900) {
          M.step(5); t += 5;
          const s = FL.s(); maxS = Math.max(maxS, s);
          if (FL.phase() === "air") sawAir = true;
          if (!skipped && FL.phase() === "air" && s > m.S_LO + 400) { const before = s; M.MC.flyAct = true; M.step(1); skipped = FL.s() > before + 300; }
          if (t % 150 === 0) { const c = M.camera.position, g = FL.plane.position; if (Math.hypot(c.x - g.x, c.z - g.z) > 12 || c.y < 1) camOk = false; }
        }
        if (!sawAir) fail.push("the plane never took off with you");
        if (!skipped) fail.push("Skip to landing didn't jump ahead");
        if (!camOk) fail.push("the camera wasn't at the plane's window during the flight");
        if (pl.hp < hp0) fail.push(`you lost health while flying (${hp0} -> ${pl.hp})`);
        if (pl.mode === "fly") return { fail: [...fail, `never got off the plane (${(t / 30).toFixed(0)} s, s=${FL.s().toFixed(0)}, phase ${FL.phase()}, stand ${TP.phase()})`] };
        // Off the plane: at the foot of the stairs, standing, not inside anything, visible again.
        M.step(3);
        const [fx, fz] = TP.FOOT_ARR;
        if (Math.hypot(pl.x - fx, pl.z - fz) > 3) fail.push(`got off at ${pl.x.toFixed(1)},${pl.z.toFixed(1)}, not by the stairs`);
        if (M.W.hits(pl.x, pl.z, 0.36)) fail.push("got off inside a wall");
        if (!pl.model.visible) fail.push("your body is still hidden after getting off");
        if (document.getElementById("fly").hidden === false) fail.push("the window frame is still showing");
        return { fail, info: `flight took ${(t / 30).toFixed(0)} s with a skip` };
      }),
    },
  ],
};
