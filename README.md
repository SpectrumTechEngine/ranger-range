# Ranger Range (working name)

One-button Wild West shooting range for the Bluetooth shutter clicker. Plain HTML/JS canvas PWA, no build, no image files.
**Local only for now: not on GitHub or the website.** Test locally: launch.json entry `ranger-range` (port 5403).

## Rules (owner's choices, 19 Dec 2026)
- Ranger training fake village (Dusty Gulch): cardboard cutouts pop up in 9 windows/doors + behind barrels, trough, crates.
- Gun = baddie: press to blast it (cardboard + confetti explosion). Anyone without a gun is a citizen: shooting one = -1 life.
- Start options: **Speed slider 1–10** (names: 1–2 Greenhorn, 3–4 Deputy, 5–6 Ranger, 7–9 Gunslinger, 10 Legend),
  **Lives 1 / 3 / 5 / ∞**, **Length Short 10 / Medium 20 / Long 50 baddies**.
- Reaction time flashes up after each hit.
- **Score = (sum of reaction times + 1s per baddie that got away) ÷ baddies hit. Lowest wins.**
- Loophole fixes: out of lives → every baddie not yet reached counts as got away (+1s); pressing at nothing jams the gun for 1s; 0 hits = "No score" (not saved).
- Two at once only if both baddies (one press gets both) or both citizens.
- Tricks are in every speed, more often/sneakier higher up: lookalikes (dark hat + vest, smiling, holding banana/flower/lollipop, later bottle/telescope/harmonica), spin innocent→baddie, spin baddie→innocent, fake pop-up, baddie behind a hostage (wait for him to step out), pairs.
- Good guys (no gun) never wear a bandana and always smile, even lookalikes. Baddies: bandana or angry frown.
- Huge cartoon explosions (starburst, shockwave ring, fireballs, 40 shards, 70 confetti, white flash, big shake): `explode()` in game.js.
- No crosshair: normal mouse pointer.
- Silly instructor Sheriff Buck (text bar under the field). Pause button, Esc/P, auto-pause when hidden (pausing takes targets down; unshot baddies come back later).
- Best score kept per speed+lives+length; portrait 1080x1350 share card.

## Tuning (game.js, top)
- `upTime(s)`: how long cutouts stay up (2.6s at 1 → 0.32s at 10).
- `cfgFor(s)`: pop-up speed, gaps, chance of each trick.
- `MISS_PENALTY`, `JAM_TIME`, `SHOW_AT` (reaction clock starts at 60% up).
- Console test helpers: `RR.state()`, `RR.demo()` (freezes with a cutout in every spot), `RR.lineup()` (big line-up of faces).
