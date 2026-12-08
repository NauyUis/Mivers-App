# Mivers

My own app, and the front door to Mivers. Three screens, as tabs:
- **Now**: my Top 3, what's coming up, and my open to-dos (work and personal), read from the vault. Tick one, and it's sent back through the inbox.
- **Build**: what's built in Mivers (Law 13, Built means seen): progress, a map of every part with its status, a timeline of changes, and what's next.
- **Capture**: type a thought, tap Save, and it lands in my vault's inbox (`00-inbox`, one note per day). Then `process inbox` files it.

## How it's built
| Where | What it does |
|---|---|
| `src/App.jsx` | the frame: the top bar, one screen at a time, and the tabs |
| `src/screens/Now.jsx` | Top 3, coming up, and each goal's open to-dos; ticking sends Done or Undo |
| `src/screens/Build.jsx` | what's built: progress, and the Map, Timeline and Next views |
| `src/screens/Capture.jsx` | the box, the kind (To-do · Idea · Note · Work), Save, and today's list |
| `src/screens/Settings.jsx` | the GitHub key, and a test that it reaches the vault |
| `src/lib/github.js` | talks to the vault on GitHub: adds captures to the inbox, reads the Now and Build files |
| `src/lib/queue.js` | keeps captures on the phone until they're sent (works with no signal) |
| `src/lib/vault.js` | gets the Now and Build files, keeps the last copy of each for offline, and remembers what's syncing |
| `src/lib/format.js` | dates in plain words |
| `tools/make-now.mjs` | run on the PC: builds the vault's `system/now.json` from the Dashboard and the goals |
| `tools/make-build.mjs` | run on the PC: builds the vault's `system/build.json` from the modules, the app's parts, the skills, the Changelog and What's new |
| `src/styles/` | the look: calm like a notepad, light or dark like the phone |
| `public/manifest.webmanifest`, `public/icons/` | makes it installable on the iPhone, with its icon |
| `public/sw.js` | keeps the app's own files on the phone, so it opens with no signal |

## Rules
- Work and personal both welcome. Work lines are sealed into the work project at `process inbox`, never mixed with personal notes.
- No full names (initials or roles instead), IDs, or passwords in captures: they go to GitHub. Feelings go to Discord.
- The app never changes a note itself: ticks travel through the inbox, and the PC vault stays the one place notes change.
- The GitHub key stays on the phone. Lost the phone? Delete the key on GitHub.

## Ship check (built means seen)
- Every change ships with a What's new entry in `src/whats-new.json` (newest first, plain words) and the matching version in `package.json`. The tests check that they match.
- `npm test` runs on the PC first, and again on GitHub before every publish: if any test fails, nothing goes live and the phone keeps the last good version.
- Tests live in `test/`, with a pretend GitHub, so no real key is ever used.

## Run it on the PC
- The app: `npm run dev`
- The tests: `npm test`
- The Now file: `node tools/make-now.mjs <vault folder>`
