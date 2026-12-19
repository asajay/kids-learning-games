// Kid town 3D view: rain, umbrellas and the word signs are really drawn (Low graphics, so it runs headless).
module.exports = {
  page: {
    url: "world/sunny-town/index.html",
    storage: { age: "7-9", nickname: "rain3d", "town:gfx": "low", "town:view": "3d", "town:toured:rain3d": "1", "town:weather": "rainy" },
    ready: () => window.SunnyTown && window.SunnyTown.step && window.SunnyTown3D && window.SunnyTown3D.active && window.SunnyTown3D.rain,
  },
  tests: [
    {
      name: "3D rain falls, people hold umbrellas and signs stand on posts",
      run: async page => {
        await page.evaluate(() => { const S = window.SunnyTown, s = S.SIGNS[0]; S.player.x = s.x - 30; S.player.y = s.y + 24; S.step(30 * 20); });
        await page.waitForTimeout(2500);   // let the 3D view draw a few frames
        const a = await page.evaluate(() => {
          const A = window.SunnyTown3D, S = window.SunnyTown, r = A.rain;
          const signs = []; A.scene.traverse(o => { if (o.userData && o.userData.sign) signs.push(o.userData.sign.id); });
          return { rain: r.visible, drops: r.geometry.drawRange.count / 2, umbrellas: A.umbrellas.count, signs: new Set(signs).size, total: S.SIGNS.length, wet: S.weather.rain };
        });
        const fail = [];
        if (!a.rain || a.drops < 500) fail.push(`rain not falling in 3D (visible ${a.rain}, ${a.drops} drops)`);
        if (a.umbrellas < 5) fail.push(`only ${a.umbrellas} umbrellas up in the rain`);
        if (a.signs !== a.total) fail.push(`${a.signs} of ${a.total} signs have a 3D board`);
        await page.evaluate(() => { window.SunnyTown.setWeather("sunny"); window.SunnyTown.step(30 * 25); });
        await page.waitForTimeout(1500);
        const b = await page.evaluate(() => ({ rain: window.SunnyTown3D.rain.visible, umbrellas: window.SunnyTown3D.umbrellas.count }));
        if (b.rain || b.umbrellas) fail.push(`after the rain stopped: rain visible ${b.rain}, ${b.umbrellas} umbrellas still up`);
        return { fail, info: `${a.drops} drops, ${a.umbrellas} umbrellas, ${a.signs} signs` };
      },
    },
  ],
};
