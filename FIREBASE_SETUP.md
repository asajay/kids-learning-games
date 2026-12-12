# Connect the online leaderboard (about 5 minutes)

Until this is done, each device keeps its own top 10.

1. Go to https://console.firebase.google.com and sign in with your Google account.
2. Click **Create a project**, name it (for example `brainarcade`). You can turn off Google Analytics.
3. In the left menu open **Build → Firestore Database** and click **Create database**.
   - Choose a location near your players, for example `asia-south1 (Mumbai)`.
   - Pick **Start in production mode**.
4. Open the **Rules** tab, delete what's there, paste everything from `firestore.rules` in this repo, and click **Publish**.
5. Click the gear icon → **Project settings** → under **Your apps** click the **</>** (Web) icon.
   Give it a nickname, skip Firebase Hosting, and click **Register app**.
6. Copy the `firebaseConfig = { ... }` block it shows and paste it into `js/firebase-config.js`
   in place of `null` (or send it to Claude to do it).

The config values are meant to be public. The rules are what keep the data safe:
anyone can read the top scores, scores can only be added (never changed or deleted),
nicknames must be 2 to 16 letters or numbers, and scores must be realistic for each game.
