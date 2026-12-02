# CHANGELOG — Salina Solis GP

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
