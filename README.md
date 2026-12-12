# BrainArcade

Free learning games for ages 12 to 14, built with plain HTML, CSS and JavaScript.

## Games
- Maths Sprint: 60-second mental maths
- Word Builder: make words from scrambled letters
- Logic Grid: pattern and sequence puzzles
- Science Quiz Dash: quick science questions

## Run locally
Open `index.html` in a browser, or run `python3 -m http.server` in this folder and visit http://localhost:8000.

## Add a game
Create `games/<id>/index.html` and add an entry to `GAMES` in `js/main.js`.

## Safety
Players use a nickname only. No real names, emails or logins are collected.

## Leaderboard
Top 10 per game, stored in Firebase Firestore. See `FIREBASE_SETUP.md` to connect it.
Until then, scores are kept on each device. Security rules live in `firestore.rules`.
