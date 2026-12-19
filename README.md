# BrainArcade

Free learning games for ages 3 to 14, built with plain HTML, CSS and JavaScript.

## Games
- Maths Sprint: 60-second mental maths
- Word Builder: make words from scrambled letters
- Logic Grid: pattern and sequence puzzles
- Science Quiz Dash: quick science questions

## Open World: Sunny Town

`world/sunny-town/` is a kid-safe open-world town seen from above (no violence or crime). Walk, ride or drive around, take jobs that teach maths, science and safety, earn coins, shop, save in the bank, adopt a pet, decorate your home and finish quests for Town Stars.

- `town.js`: map, drawing, movement, traffic, bank, pets, quests. `jobs.js`: job questions per age and level, shop items. `town-audio.js`: all sound effects (Web Audio, no files).
- 3D view: `town3d.js` draws the same town with Three.js (`vendor/three.min.js`, r186, MIT). The 🗺️ 2D / 🎥 3D button switches views; phones without WebGL stay in 2D.
- Controls: arrows or WASD, E or Space to go in or talk, C to drive. On phones: joystick, tap to walk, ✋ button.
- Progress is saved per nickname under `town:<nickname>`. Town Stars go to the local leaderboard (`lb:sunny-town_<age>_<level>`).

## Racing Zone: Road Race

`games/road-race/` is a top-down road racer. Drive up a scrolling road, collect fuel cans, beat the clock and drive through the right answer on maths road signs for a speed boost. Bumps only slow you down.

- 16 levels in 4 modes: Open Road (no traffic), Busy Road (traffic your way), One-Way Street (4 lanes, cars change lanes), Two-Way Road (keep left, oncoming traffic on the right). Levels 8, 12 and 16 are evening drives.
- 1 to 3 stars per level; stars unlock the next level and new cars in the Garage. Free Drive: distance target, 60-second time trial or fuel challenge.
- Speed, timers, fuel and maths questions follow the player's age group and level. Ages 3 to 5 get no clock, auto gas and lane help.
- `levels.js`: modes, levels, cars, maths signs, saves. `race.js`: road, traffic, physics, drawing. `ui.js`: screens and HUD. `race-audio.js`: engine and effects.
- Progress is saved per nickname under `roadrace:<nickname>` (several drivers can share a device). Points go to the local leaderboard `lb:road-race_<age>_<level>`.
- Controls: arrows or WASD (Space brakes, P or Esc pauses). Phones: on-screen buttons, or tilt steering.

## Run locally
Open `index.html` in a browser, or run `python3 -m http.server` in this folder and visit http://localhost:8000.

## Add a game
Create `games/<id>/index.html` and add an entry to `GAMES` in `js/main.js`.

## Safety
Players use a nickname only. No real names, emails or logins are collected.

## Leaderboard
Top 10 per game, stored in Firebase Firestore. See `FIREBASE_SETUP.md` to connect it.
Until then, scores are kept on each device. Security rules live in `firestore.rules`.

## Age groups and levels
Players pick an age group (3-5, 5-7, 7-9, 9-11, 11-14) and a level (Beginner, Intermediate, Advanced) on the home page.
Settings live in `js/settings.js`; each game adjusts its questions, word sizes and timers. Each age group and level has its own leaderboard.

## Read aloud
`js/speech.js` reads questions, answer choices and feedback aloud with the browser's built-in voice.
It is on by default for ages 3 to 5, and any player can switch it on or off with the Voice button.

## Music and sounds
`js/sound.js` makes sound effects (correct, wrong, level up, timer ticks, game over, new best) and a looping background tune with the Web Audio API, so there are no audio files. Players can switch music and sounds on or off on each game page. `js/confetti.js` adds confetti for level ups, every right answer for ages 3 to 5, and a big party with a celebration tune for a new personal best.

## Player settings
The ⚙️ Settings panel (`js/settings-panel.js`) on the home page and every game lets each player pick a music track
(Happy Hop, Calm Garden, Space Adventure, Retro Racer), set music and sound volumes, choose when questions are read
aloud and how fast, and turn confetti on or off. Settings are saved per nickname on the device (`js/prefs.js`).

## Versioning (so updates show without a hard refresh)

Before every commit, run:

```
node tools/stamp-version.mjs
```

It adds `?v=<file hash>` to every local script and stylesheet in every page, so changed files get a new address and download fresh, and unchanged ones stay cached. It also writes `version.json` and a small check at the top of each page: if someone's browser shows an older copy of a page, the check sees the newer `version.json` and reloads the page once with the new version.
