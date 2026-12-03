# CHANGELOG — Salina Solis GP

## v3 (2026-12-03, unsubmitted — built for resubmission before the 20:00Z deadline)

- **Championship now ends.** A series is exactly 5 rounds: the results card
  crowns `CHAMPION: <tag> <pts> PTS` at 5/5 and the next race opens a fresh
  series (points and rounds reset at race start). The race HUD and the menu
  strip show the series as `ROUND n/5`; the HUD carries a
  `CHAMPIONSHIP · ROUND n/5` pill while racing.
- **Menu crash guard.** A tampered save with `rounds > 0` but an empty or
  junk `championship.points` (string/array) no longer throws every frame:
  `loadGarage` only accepts a plain points object, and the standings strip
  renders its no-rounds line when there is no leader.
- **Staged standings add up.** The `?shot=` championship is built by
  awarding four staged classifications through `awardChampionshipPoints`,
  so the table totals exactly 4 x 39 = 156 pts (VEX 34, SOL 30, KOR 24,
  TAR 20, MIR 17, ORO 14, ZEP 10, TIT 7) instead of the impossible 170.
- **Night race in the gallery.** The grid screenshot is now the Night Salt
  Flats countdown — headlights, stars and the moon over the salt — and the
  moon moved to the open salt south of the circuit so it sits inside the
  grid camera's frame, clear of the HUD. Headlight beams are longer and
  brighter (alpha 0.26, reach 185) so they read on the dark asphalt.
  Night Salt Flats also has its own middle corners now (south straight dips
  inland, north straight drops) instead of echoing Caldera's line; the
  tail keeps its v2 line because moving it traps or slows the AI
  (measured: deeper south dip alone took the night winner 3:52 -> 7:12).
- **Keyboard circuit select.** Digit1–5 pick the five circuits from the
  menu (night reachable via Digit5); NEXT CIRCUIT already wrapped over all
  five. No old 4-circuit assumptions remain (`% 4`, track0–3 bindings).
- **Nits.** Test comment fixed (39, not 36, per round); the player tag is
  `PLAYER_TAG` everywhere instead of a hardcoded `'SOL'`; the night
  out-of-bounds fill is the palette constant `NIGHT_OUTER` (`#0E121E`,
  the baked ground seen through the dusk overlay, so the world edge has
  no seam); the countdown no longer repeats `NIGHT` for Night Salt Flats;
  circuit-card rows and the car bay share one `CARD_GAP` constant.
- **Screenshots re-rendered** from the game's own `?shot=` scenes (seed 7):
  cover (Mirador, LAP 2/3, 2ND, 248 KM/H, boost), garage (5 circuit cards
  + standings strip), grid (Night Salt Flats countdown, headlights +
  stars + moon), results (1ST + GOLD + NEW TRACK RECORD + championship
  standings, now totalling 156 pts).

## v2 (2026-12-03, unsubmitted — built for resubmission before the 20:00Z deadline)

- **5th circuit: Night Salt Flats.** A night race over the salt flats: dark
  terrain, seeded stars, a low moon, and a pale headlight cone ahead of every
  car. Same seeded-P RNG, same Solar Boost loop, new layout (3 laps).
- **Championship standings.** Races run in CHAMPIONSHIP mode award 10-8-6-5-4-3-2-1
  points to all eight drivers; the cumulative table shows in the menu strip
  (leader + your points) and as a full standings block on the results card.
  The mode toggle in the garage now really switches SINGLE RACE / CHAMPIONSHIP (5).
- **Robustness fixes (QA v1 MEDIUMs).** `createRace` now defaults a missing or
  non-finite seed to 7 and normalises partial/corrupt upgrade records to
  `{turbine, aero, capacitor}` in 0..5, so tuning can never go NaN. The grid
  shuffle is real now: the seven rivals are seeded-shuffled and the player
  takes P5, instead of a shuffled array that was never used.
- **Screenshots re-rendered** from the game's own `?shot=` scenes (seed 7):
  cover (Mirador, LAP 2/3, 2ND, 248 KM/H, boost), garage (5 circuit cards +
  standings strip), grid (Heliostat countdown), results (1ST + GOLD + NEW
  TRACK RECORD + championship standings).

## v1 (2026-12-03, submission 01a238cf)

- 4 circuits, 8-car grid, 7 named AI rivals, Solar Boost, garage upgrades,
  deterministic seeded sim, 4 real 1280x720 screenshots. Stage `checked`.
