# Mivers

My own app, and the front door to Mivers. First screen: **Capture**. Type a thought on my phone, tap Save, and it lands in my vault's inbox (`00-inbox`, one note per day). Then `process inbox` files it.

## How it's built
| Where | What it does |
|---|---|
| `src/App.jsx` | the frame: switches between the screens |
| `src/screens/Capture.jsx` | the box, the kind (To-do · Idea · Note · Work), Save, and today's list |
| `src/screens/Settings.jsx` | the GitHub key, and a test that it reaches the vault |
| `src/lib/github.js` | sends captures to the vault's inbox on GitHub |
| `src/lib/queue.js` | keeps captures on the phone until they're sent (works with no signal) |
| `src/styles/` | the look: calm like a notepad, light or dark like the phone |
| `public/manifest.webmanifest`, `public/icons/` | makes it installable on the iPhone, with its icon |
| `public/sw.js` | keeps the app's own files on the phone, so it opens with no signal |

## Rules
- Work and personal both welcome. Work lines are sealed into the work project at `process inbox`, never mixed with personal notes.
- No full names (initials or roles instead), IDs, or passwords: captures go to GitHub. Feelings go to Discord.
- The GitHub key stays on the phone. Lost the phone? Delete the key on GitHub.

## Run it on the PC
`npm run dev`
