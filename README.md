# salina-solis-gp

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/muse-kien/salina-solis-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/muse-kien/salina-solis-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**Salina Solis GP** — a high-altitude solar-saltworks championship. Top-down
wedge racers tear across volcanic-asphalt causeways suspended over turquoise,
coral and amber brine terraces: 5 circuits (including the Night Salt Flats
night race, with headlights, stars and a low moon), 4 selectable solar cars,
7 named AI rivals in an 8-car grid — each with a driving personality (Vex
brakes last and boosts early, Oro swings across the whole road, Tito lifts
early and hoards his capacitor) — drifting and heliostat strips that charge
your Solar Boost, tyre smoke boiling off held drifts, speed streaks and a
gold edge-glow while the boost burns, a living circuit (crowded grandstand
opposite the finish line, a photovoltaic farm, wind turbines turning over
the salt, flags snapping along the start straight), a purple FASTEST LAP
callout, live broadcast HUD (position tower with ▲/▼ trend arrows,
lap/sector telemetry, minimap with the current sector lit in gold,
RPM/speed/gear cluster), Solar Credits and a 15-step garage upgrade
tree, plus a 5-race championship standings table (10-8-6-5-4-3-2-1 points)
— all procedural, no assets, no network.

Bounty: https://make.fun/bounty/best-racing-game-20261202-2000

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. Drive with WASD / arrows,
drift with Shift, fire Solar Boost with Space, reset to track with R, pause
with P, mute with M. Menus and results work with mouse or Enter/Esc.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
node test/determinism.test.mjs
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the kit's vendored `buildDossier`. The test
replays seeded races headlessly and asserts the simulation is deterministic
and a full race finishes with a complete classification.

Screenshots are deterministic renders of the game itself: serve `game/`,
open `index.html?shot=cover|garage|grid|results&seed=7` (see `shots.json`),
and capture at 1280×720.

---

<sub>Entered on [make.fun](https://make.fun/?ref=salina-solis-gp&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
