// Shared page setup for the city tests: the Sunny Town city edition (age 16-18), Low graphics, weather off.
// The draw loop runs on its own, but the tests move time with MetroCity.step(n) (n updates of 1/30 s).
module.exports = (gfx = "low") => ({
  url: "world/sunny-town/city.html",
  storage: { age: "16-18", nickname: "tester", "metro:gfx": gfx, "metro:weather": "sunny", "metro:time": "day" },
  ready: () => window.MetroCity && window.MetroCity.step && window.MetroCity.plane,
});
// Put you back on foot, keys up, before each test.
module.exports.reset = () => {
  const M = window.MetroCity, p = M.player;
  M.keys.clear();
  if (p.vehicle) { p.vehicle.speed = 0; M.exit(); if (p.vehicle) p.vehicle = null; }
  Object.assign(p, { mode: "walk", vy: 0, onGround: true, fling: null });
};
