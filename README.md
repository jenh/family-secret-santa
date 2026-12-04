# Family Secret Santa 🎄🎅

A festive, mobile-friendly Family Secret Santa web app built with React, Vite, and Firebase (Spark free plan). Family members join with a personal 1-tap invite link and a Secret PIN (no email sign-up required), fill out their wishlists, and unwrap their match — while Firestore Security Rules keep everyone else's match and wishlist hidden inside the app.

## Features

- **In-App Match Privacy:** Once a participant claims their invite link, Firestore Security Rules restrict client-SDK reads of each `assignments/{participantId}` document to that participant (with no admin read path in the web UI), plus optional Spouse Peek if enabled. See the [Privacy & Threat Model](#privacy--threat-model) note below.
- **1-Tap Invite Links & Secret PINs:** Organizers add family members and copy or 1-tap text (`sms:`) personal invite links. Invitees choose a 4+ character Secret PIN (or sign in with Google) so they can return anytime from any device.
- **Admin PIN Reset (Even After Drawing):** If someone forgets their PIN, the organizer can reset it in one click (`Reset PIN`), retiring their old link/PIN and issuing a fresh invite link while keeping their match, wishlist, and pairings intact.
- **Couples & Custom Exclusions:** Pair spouses/couples (automatically blocking them from drawing each other) and toggle custom symmetric exclusions. Draw assignment uses randomized Minimum Remaining Values (MRV) backtracking (`src/utils/draw.js`).
- **Optional Spouse Peek:** Off by default. Organizers can toggle **"Let spouses see each other's Secret Santa recipient"** anytime (before or after drawing), giving paired couples an optional hidden toggle on their match screen to coordinate gifts.
- **Scoped Wishlists:** Participants save gift ideas, sizes, allergies/things to avoid, and links — readable in the app only by themselves and whoever drew their name.
- **Festive UI:** Christmas evergreen-and-gold theme, holiday string lights, falling snowflakes, confetti reveal, and an animated **Macarena Santa** SVG.

## Tech Stack

- **Frontend:** React 19, Vite 6, `lucide-react`, `canvas-confetti`
- **Backend & Hosting:** Firebase Authentication (Anonymous, Email/Password, Google Sign-In), Cloud Firestore, Firebase Hosting

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure local Firebase & organizer files

Copy each `.example` template to its local path (all local config files are listed in `.gitignore` and excluded from Git):

| Example Template | Local File | What to update |
| --- | --- | --- |
| `.env.example` | `.env.local` | Set `VITE_ADMIN_EMAIL` to the organizer's verified email |
| `src/firebaseConfig.example.js` | `src/firebaseConfig.js` | Paste your Firebase Web App SDK config |
| `.firebaserc.example` | `.firebaserc` | Set `"default"` to your Firebase project ID |
| `firebase.json.example` | `firebase.json` | Update `supportEmail` and authorized redirect URIs for your project ID |
| `firestore.rules.example` | `firestore.rules` | Replace `organizer@example.com` in `isAdmin()` with the organizer's lowercase email |

### 3. Firebase project prerequisites

1. Create a Firebase project on the Spark plan and register a Web App.
2. Provision a Cloud Firestore database (`(default)`).
3. Enable Authentication providers (**Anonymous**, **Email/Password**, and **Google**).
4. Deploy Auth config and Firestore rules:
   ```bash
   npx -y firebase-tools@latest deploy --only auth,firestore:rules --project your-firebase-project-id
   ```

## Privacy & Threat Model

- **What Firestore Security Rules enforce:** Through the web app (Firebase Client SDK), participants can only read their own assignment (and their paired spouse's recipient if the organizer toggles Spouse Peek on) and their recipient's wishlist. The organizer's in-app Admin tab has no UI or client-SDK rule permission to view assignments or wishlists.
- **Firebase Console / Project Owner caveat:** Firestore Security Rules do **not** restrict someone with owner/editor/viewer IAM roles on the Firebase or Google Cloud project. Anyone who administers the Firebase project can still open the Firebase Console (or use Admin SDKs) to inspect raw `assignments` and `wishlists` documents directly. This app relies on the project owner not peeking in the Firebase Console, and `firestore.rules.example` should be reviewed for your own threat model before sharing broadly.

## Development, Tests & Deployment

```bash
# Start local dev server (http://localhost:5173)
npm run dev

# Run draw algorithm & helper unit tests
node --test src/utils/draw.test.js

# Build production bundle into dist/
npm run build

# Deploy Hosting (or Hosting + Firestore rules)
npx -y firebase-tools@latest deploy --only hosting --project your-firebase-project-id
```

## Credits

Built with **Antigravity (`agy`) + Gemini 4 Hydrogen + Firebase**.

See [credits.md](credits.md) for library, typography, and SVG/asset attributions.
