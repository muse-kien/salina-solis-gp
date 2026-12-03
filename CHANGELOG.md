# CHANGELOG — Salina Solis GP

## v6 (2026-12-03, unsubmitted — presentation polish on v5, parent submits)

- **Speed you can feel.** The radial speed streaks no longer wait for the
  Solar Boost: they fade in with raw pace from ~215 KM/H (up to half
  strength on a fast clean run) and a soft vignette deepens with the same
  intensity, so the frame edges close in as speed builds. Boost still
  burns at full strength with its gold edge-glow. Everything is a pure
  function of the race state — the simulation is untouched and the seed-7
  fingerprint stays `ede5fdc8`.
- **Camera with a pulse.** Firing the boost now kicks the chase camera
  slightly wider while it burns, and past ~250 KM/H the frame carries a
  whisper of deterministic tremor (a function of the race clock, never
  fed back into the chase blend).
- **The finish moment actually fires.** The podium spark celebration was
  gated on `race.time - finishedAt`, but `finishedAt` is a raceTime stamp
  and `race.time` runs a whole countdown ahead of it — the burst could
  never trigger. The window is now measured on raceTime, and any podium
  finish (not just the win) celebrates with spark bursts behind the
  results card.
- **Duels on the minimap.** A rival inside ~75 units of the player gets a
  pulsing red ring on the minimap and the player marker answers with a
  gold ring, so a battle building off-screen reads at a glance.

## v5 (2026-12-03, unsubmitted — feature upgrade on the QC-passed v4, parent submits)

- **Rival personalities.** Each of the seven AI rivals now carries a
  driving personality the AI reads every step: `nerve` scales the
  corner-speed budget (Vex brakes last at 1.07x, Tito lifts early at
  0.93x), `greed` sets the Solar Boost fire threshold (~35% meter for
  Zeph, ~55% for Tito) and re-fire cooldown, and `swagger` scales how
  wide and how fast the personal lane wanders (Oro uses the whole road,
  Vex barely moves). Personalities are constants on the driver records —
  the seeded simulation still replays exactly (new fingerprint
  `ede5fdc8`), and all 14 determinism checks pass.
- **A living circuit.** Every circuit gains a crowded main grandstand
  opposite the finish line (terraced seats, 240 seeded crowd dots, roof
  banner), a photovoltaic farm on a salt dike, three wind turbines whose
  rotors turn over the salt, and seven flags snapping along the start
  straight. Static dressing is baked into the track layer; turbines and
  flags are a dynamic layer that is a pure function of the race clock,
  so screenshot scenes stay deterministic.
- **Boost and drift spectacle.** Held drifts now boil pale tyre smoke
  off the rear axle (a new particle kind, distinct from warm salt dust),
  boost flames burn denser, and while the player's Solar Boost fires the
  screen itself answers: radial speed streaks stream past the camera and
  a gold edge-glow breathes around the frame.
- **The HUD tells the race's story.** The standings tower gains ▲/▼
  trend arrows (places gained/lost over a 1-second snapshot taken in
  the simulation, bookkeeping only — it never feeds back), the minimap
  lights the player's current sector in gold over the ribbon, and a
  purple FASTEST LAP callout (with its own sound cue) fires when the
  player's completed lap is the best of the race so far.
- **Screenshots re-rendered** from the upgraded game (seed 7, headless
  Chrome, 0 console errors): cover shows turbines, flags and the gold
  minimap sector mid-boost; the night grid shot frames the crowded
  grandstand under the moon; results is still a genuine pro-pilot win
  (1ST + GOLD + NEW TRACK RECORD, standings totalling 156). Dossier
  regenerates byte-identically (785,972 B).

## v4 (2026-12-03, unsubmitted — 5-round QC pass on v3, parent submits)

- **Lap farming closed.** A line crossing now counts only after more than
  half a lap of net progress since the last counted crossing
  (`lineProgress` guard in `updateProgress`). Reversing back over the
  line and forward again used to award instant laps, ~1 s "track
  records" and ~4 s race wins; verified blocked in simulation while
  genuine laps still count.
- **One fraction space.** The root cause of three bugs was mixing
  arc-length fractions with sample-index fractions (they diverge by up
  to ~8% of a lap). Boost strips now charge in the same index space the
  chevrons are painted in (they sat up to ~260 units apart on Night
  Flats — driving over the gold paint charged nothing). Grid rows and
  painted slots are placed by true arc length via the new
  `pointAtDistance` helper: row gaps are now 47–61 units on all five
  circuits instead of 20–37, so the 46-unit cars no longer overlap on
  the grid. The R reset now snaps to the car's own nearest centreline
  sample (it teleported up to ~340 units forward, even while paused or
  counting down).
- **Input hygiene.** One-shot key flags live for exactly one step:
  Enter queued during a race no longer skips the results card, Esc
  queued in the garage no longer quits the race it starts. The mute
  toggle was inverted (`soundOn` stored the muted flag) — fixed, and
  the engine drone now fades out on the menu/results instead of droning
  at the last race's RPM forever.
- **Player roof number.** The player's car rendered the literal text
  "undefined" on its roof roundel (`driver.number` missing for the
  player record); it now falls back to the chassis number.
- **Results stay live.** Positions keep sorting during the cool-down
  lap, so the classification is the real finish order with monotonic
  gaps; unfinished cars read RUNNING, not DNF. Overtake credits pay
  only for reaching a new best position (side-by-side position flips
  farmed +15 SC per re-gain). Same-tick finishes break ties by
  progress.
- **Save hardening.** `loadGarage` sanitises every field (credits,
  selections, upgrade levels, unlocks, lap/medal maps, fractional
  championship rounds): a tampered save can no longer freeze the game
  in `draw()` or make the shop pay the player for a negative-level
  upgrade. Shot mode renders from fresh-profile defaults, so the
  gallery is identical in any browser.
- **Telemetry honesty.** Sector splits are real elapsed times (was:
  sector distance ÷ current speed), labelled with the sector just
  completed, never scored for the grid roll or a sub-second boundary
  re-crossing. The tachometer no longer collapses to ~1800 rpm above
  372 units/s under boost (band is computed within the current gear).
  `formatRaceTime` uses centisecond arithmetic (a stored 28.29 no
  longer displays as 0:28.28). Reverse speed is capped on both axes
  (was: vx only, so reversing north/south hit full top speed).
- **Countdown completes.** All five start lights now light, the green
  GO! state shows for a beat, and the lights card carries a quiet
  "SHIFT = DRIFT · SPACE = SOLAR BOOST" hint. The position badge's
  "/ 8" is positioned by measured text width (no more cramped badge on
  wide fallback fonts), and canvas lineWidth leaks in the telemetry
  cluster and circuit outlines are contained.
- **Screenshots re-rendered** from the patched game (seed 7): grid cars
  sit in their painted slots, the player roundel reads 01, the badge
  has room to breathe, results gaps are monotonic.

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
