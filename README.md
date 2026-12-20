# GishmaCard · געשמאקארד — the whole-school card game

בס״ד

A classroom quiz game played with printed answer cards. Students hold up their card with
**א, ב, ג or ד** on top; teachers scan the room with their phones; classes compete as teams on
the projector, with per-question points, streak and behaviour bonuses, and reports.

## Setting it up (free)

1. **Firebase** (Google's free database): at <https://console.firebase.google.com> create a project.
   - *Firestore Database* → Create database → production mode.
   - *Firestore Database → Rules*: replace everything with the contents of `firestore.rules` and press **Publish**.
   - *Authentication* → Get started → turn on **Google** and **Anonymous**.
   - *Authentication → Settings → Authorized domains*: add the site's address (for example `yourname.github.io`).
   - *Project settings → Your apps → Web (</>)*: register an app and copy its `firebaseConfig` into `js/config.js`.
2. **Website**: turn on GitHub Pages for this repository (*Settings → Pages → Deploy from a branch → main / root*).
3. Open the site, sign in with Google, and create your school. Send teachers the scanner link from the Home page.

## How it works

- `js/detector.js` — reads cards in a photo or video frame (8×8 pattern, 1,000 card numbers, any two cards differ in at least 10 squares at every rotation).
- `js/cards.js` — printable PDF cards (Hebrew names, בס״ד, א ב ג ד on the edges).
- `js/game.js` — rounds, scoring and bonuses; the projector screen.
- `js/scan.js` — the scanner (live camera, or photos).
- `js/cloud.js` — Firebase sign-in and data; each school is its own space.

The same files also run inside Claude as an artifact, using Claude's shared storage instead of Firebase.
