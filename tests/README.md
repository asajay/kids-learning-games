# Game tests

Automatic tests for **Sunny Town** (the kid town) and the **Sunny Town city edition**. They open each game in a
hidden Chrome window, move time forward fast, and check the things that broke before, so old bugs can't come back.

## Run them

One-time setup (needs [Node.js](https://nodejs.org) 18 or newer):

```
cd tests
npm install
npx playwright install chromium
```

Then, from the `tests` folder:

```
npm test               # everything (about 3 minutes)
npm run test:town      # only the kid town
npm run test:city      # only the city
node run.js plane      # only tests whose file or name contains "plane"
```

Each test prints ✓ or ✗ with the reason. The command ends with an error code if anything failed, so it also runs
on GitHub for every pull request (`.github/workflows/tests.yml`).

## What is checked

**Kid town** (`town/town.test.js`)
- Walking and running into every edge of town never leaves the map or ends inside a building or tree.
- Driving your car at every gate and down to the beach stays in town and out of the water.
- 10 minutes of traffic: no car leaves town, no two cars ever drive through each other, and no car stands still
  over a minute (a red light is about 20 s).
- Swimming in the sea stays inside the buoy ropes; town swimmers too.
- Town people never stand inside buildings or trees.
- A car passing the beach-road junction never clips a car making its U-turn, even when the turn pauses for a walker.

**Kid town learning** (`town/learn.test.js`, `town/weather3d.test.js`)
- Word signs stand on free lawn away from the kerb, their posts are solid from every side (you and the townsfolk walk
  round them), and walking up to each sign reads it.
- Stopping at the kerb before a zebra crossing counts as stop-and-look, and every 3 such crossings give one star.
- Weather follows the setting, fades in and out, leaves a rainbow after rain, and Auto picks sun, cloud and rain.
- Cashier: change sums work for every age, a full shift pays, and wrong change explains how to count on.
- Every school lesson question (road safety, signs, weather) has exactly one right answer for every age, with no repeats.
- Reaching a savings goal at the bank (bank savings only, not wallet coins) gives one star, once.
- 3D view: rain falls, people hold umbrellas, and every sign has a 3D board.

**City** (`city/*.test.js`)
- `borders`: walking, running, and driving a car, sports car, motorbike and bicycle into all four map borders; the
  airport wall can only be crossed at the gate.
- `scenery`: hills, farm fields, hedges, barns, silos and hay all stay outside the city wall; parked planes don't
  touch any building.
- `plane`: a whole flight never touches a building and never spins (it turns exactly one circuit plus two U-turns);
  arriving at the hold point at any speed doesn't spin it; standing on the runway makes it go around and it never
  touches you; a car on the runway stops the take-off and the plane taxis back.
- `collisions`: crash a car, SUV, motorbike or bicycle into a car or motorbike from every side, then you can always
  get away (and you never drive deep into it); two vehicles put inside each other get pushed apart and you can
  drive off; walking into a car you can always walk away; 3 minutes of traffic keeps moving and stays in the city.
- `people`: city people never stand inside walls or outside the map, and nobody walks on the spot for 12 s.
- `tutorial`: the tour starts on the first Play every time the game opens, each try-it step moves on when you do
  it, Next / Skip work, Resume doesn't restart it and 📘 Tutorial plays it again.
- `save`: your spot autosaves every 30 s and you carry on there after reopening; a save outside the map, in deep
  sea or damaged is never used; Start again goes back to the plaza.
- `fly`: no ticket without the money or while wanted; buy a ticket, check in, board at Gate 1 (the door waits
  for you), ride a whole flight in the window seat without being hurt, skip ahead, land and walk off the stairs.

## Adding a test

Add a `*.test.js` file in `town/` or `city/` (copy one that's there). It exports the page to open and a list of
tests; each test runs code in the page and returns `{ fail: [messages], info }`. Game hooks the tests use:
`SunnyTown.step(n)` / `SunnyTown.keys` (kid town) and `MetroCity.step(n)` / `MetroCity.keys` / `MetroCity.planeSet`
(city). A good test is checked by breaking the game on purpose once and seeing it fail.
