# Whack-a-Mole Arcade

A fast-paced, colorful cartoon **Whack-a-Mole** browser game built with pure HTML, CSS, JavaScript, inline SVGs, and synthesized Web Audio API sound effects. Zero external build tools or audio downloads required.

## Features
- Responsive 3×3 mole grid for mobile, tablet, and desktop
- 3 difficulty levels: **Easy**, **Medium**, and **Hard**
- Random funny mole expressions, **Golden Mole (+50)**, **Bomb Mole (-20)**, and dizzy hit animations
- Combo streaks, **Slow-Mo (`❄️`)** and **2× Points (`⚡`)** power-ups, and a bomb-free **Bonus Frenzy Round (`+10s`)**
- All 6 screens: Welcome, Difficulty Selection, Gameplay, Pause, Game Over, and Results
- Web Audio sound effects + looping background music with mute/unmute toggles
- Daily Challenge, 10 Achievements, filterable Leaderboard, `localStorage` personal best tracking, WhatsApp score sharing, and shareable `?challenge=` friend links

## Project Structure
```text
.
├── index.html      # All screens, modals, HUD, and inline SVG favicon
├── styles.css      # Sunlit meadow arcade CSS theme & responsive layout
├── js/
│   ├── audio.js    # Web Audio API sound effects & music engine
│   ├── data.js     # Difficulty configs, SVG mole art, daily challenge, achievements, save helpers
│   └── game.js     # Game loop, spawning, combos, power-ups, confetti, viral sharing
├── vercel.json     # Static site deployment configuration for Vercel
└── .gitignore
```

## Deploy to Vercel via GitHub
1. Push this repository to GitHub (already prepared as a static site — no `npm install` or build step needed).
2. Go to [vercel.com/new](https://vercel.com/new) and sign in with GitHub.
3. Import this repository.
4. Confirm settings:
   - **Framework Preset:** `Other`
   - **Root Directory:** `./`
   - **Build Command:** *(leave empty)*
   - **Output Directory:** `.`
5. Click **Deploy**.

## Run Locally
Open `index.html` directly in a browser, or serve locally:
```bash
python3 -m http.server 8000
```
Then visit `http://localhost:8000`.
