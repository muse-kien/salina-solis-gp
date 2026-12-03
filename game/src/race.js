// The race simulation: eight solar wedge racers (the player plus seven named
// AI rivals) on one circuit. This module owns the countdown, per-car progress
// tracking with lap and sector timing, live position ranking, Solar Boost
// charging from drifts and heliostat strips, overtake detection, callout
// events and the final classification. It is pure simulation — no drawing and
// no host clock — so a fixed seed and fixed inputs replay a race exactly.

import { buildTrackGeometry, nearestOnTrack, pointAtDistance } from './track-geometry.js';
import { createCar, stepCar, collideWithBarrier, collideCars, forwardSpeed } from './physics.js';
import { aiInput } from './ai.js';
import { createSeededRandom } from './random.js';
import { PLAYER_CARS, PLAYER_NAME, PLAYER_TAG, RIVAL_DRIVERS } from './palette.js';

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';
export const GRID_SIZE = 8;
const COUNTDOWN_SECONDS = 3.2;
const BOOST_CHARGE_DRIFT = 26;
const BOOST_CHARGE_STRIP = 34;

/** Championship points per finishing position: 10-8-6-5-4-3-2-1. */
export const CHAMP_POINTS = [10, 8, 6, 5, 4, 3, 2, 1];

/** Rounds in one championship series; the series ends and crowns a champion. */
export const CHAMPIONSHIP_ROUNDS = 5;

/** Whether a value is a plain object (not null, not an array): a tag->points map. */
export function isPointsMap(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Clamp a garage upgrade level to a finite number in 0..5. */
function clampUpgradeLevel(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(5, Math.floor(n)));
}

/** Normalise a possibly partial / corrupt upgrades record to full defaults. */
export function normaliseUpgrades(upgrades) {
  const source = (upgrades !== null && typeof upgrades === 'object') ? upgrades : {};
  return {
    turbine: clampUpgradeLevel(source.turbine),
    aero: clampUpgradeLevel(source.aero),
    capacitor: clampUpgradeLevel(source.capacitor),
  };
}

/** The championship standings rows, best first, from a tag -> points map. */
export function championshipStandings(points) {
  const names = new Map([[PLAYER_TAG, PLAYER_NAME]]);
  for (const driver of RIVAL_DRIVERS) names.set(driver.tag, driver.name);
  return Object.entries(points ?? {})
    .map(([tag, pts]) => ({ tag, name: names.get(tag) ?? tag, points: Number(pts) || 0 }))
    .sort((a, b) => b.points - a.points || a.tag.localeCompare(b.tag));
}

/**
 * Award championship points for a finished race into `save.championship`
 * ({ points: {tag: pts}, rounds, champion }) and bump the round counter.
 * Safe to call with a save that has no championship record yet, and with a
 * corrupt points value (a string or array is dropped, never spread into
 * junk tags). A series is exactly CHAMPIONSHIP_ROUNDS rounds: awarding past
 * the fifth starts a fresh series, and finishing the fifth crowns the
 * standings leader as champion.
 */
export function awardChampionshipPoints(save, rows) {
  if (!save.championship || typeof save.championship !== 'object') {
    save.championship = { points: {}, rounds: 0, champion: null };
  }
  if (!isPointsMap(save.championship.points)) {
    save.championship.points = {};
  }
  if ((Number(save.championship.rounds) || 0) >= CHAMPIONSHIP_ROUNDS) {
    save.championship.points = {};
    save.championship.rounds = 0;
    save.championship.champion = null;
  }
  for (const racer of rows) {
    const pts = CHAMP_POINTS[racer.position - 1] ?? 0;
    save.championship.points[racer.tag] = (Number(save.championship.points[racer.tag]) || 0) + pts;
  }
  save.championship.rounds = (Number(save.championship.rounds) || 0) + 1;
  if (save.championship.rounds === CHAMPIONSHIP_ROUNDS) {
    const standings = championshipStandings(save.championship.points);
    save.championship.champion = standings.length > 0 ? standings[0].tag : null;
  }
  return save.championship;
}

/** Format a race time in seconds as M:SS.cc for the telemetry readouts. */
export function formatRaceTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.--';
  // Work in whole centiseconds: subtracting the whole seconds first and
  // flooring the remainder lost a centisecond to float error (a stored
  // 28.29 displayed as 0:28.28).
  const totalCs = Math.floor(seconds * 100 + 1e-6);
  const minutes = Math.floor(totalCs / 6000);
  const whole = Math.floor((totalCs % 6000) / 100);
  const hundredths = totalCs % 100;
  return `${minutes}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

/** Ordinal label for a race position: 1 -> "1ST", 2 -> "2ND", ... */
export function ordinal(position) {
  const labels = ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH', '7TH', '8TH'];
  return labels[position - 1] ?? `${position}TH`;
}

/**
 * Create a race on `circuit` for player chassis index `carIndex`, with garage
 * upgrade levels {turbine, aero, capacitor} (0..5). The seed defaults to 7
 * and upgrades default to 0 per track, so a missing, partial or corrupt
 * record can never produce a NaN tuning value. The rival running order is
 * seeded-shuffled, then the player takes grid slot 5 (P5) and the shuffled
 * rivals fill the other seven slots in that order.
 */
export function createRace(circuit, seed = 7, carIndex = 0, upgrades = {}) {
  const safeSeed = Number.isFinite(seed) ? seed : 7;
  const safeUpgrades = normaliseUpgrades(upgrades);
  const geometry = buildTrackGeometry(circuit);
  const random = createSeededRandom(safeSeed * 7919 + 17);
  const chassis = PLAYER_CARS[carIndex] ?? PLAYER_CARS[0];
  const tuning = {
    topSpeed: chassis.topSpeed * (1 + safeUpgrades.turbine * 0.022),
    grip: chassis.grip * (1 + safeUpgrades.aero * 0.03),
    boost: chassis.boost * (1 + safeUpgrades.capacitor * 0.09),
  };
  const racers = [];
  // Seeded shuffle of the seven rivals: the player takes grid slot 5 (P5)
  // and the shuffled rivals fill the other seven slots in this order, so
  // every seed opens with a different midfield to fight through.
  const rivalOrder = [...RIVAL_DRIVERS];
  for (let i = rivalOrder.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = rivalOrder[i];
    rivalOrder[i] = rivalOrder[j];
    rivalOrder[j] = tmp;
  }
  const makeRacer = (slot, isPlayer, driver, spec) => {
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const back = 26 + row * 52;
    // Grid rows are placed by true arc length: feeding `back` through the
    // index-fraction helper squeezed the rows to 20-37 units apart on the
    // short closing segment (cars are 46 long, so the grid overlapped).
    const spot = pointAtDistance(geometry, geometry.length - back, side * circuit.roadWidth * 0.21);
    const car = createCar(spot.x, spot.y, spot.heading, spec);
    return {
      isPlayer,
      tag: driver.tag,
      name: driver.name,
      number: driver.number ?? spec.number,
      color: spec.color,
      stripe: spec.stripe,
      car,
      tuning: isPlayer ? tuning : { topSpeed: driver.pace, grip: 1, boost: 1 },
      lanePhase: random() * Math.PI * 2,
      laneSpeed: 0.05 + random() * 0.08,
      boostCooldown: 2 + random() * 4,
      pace: driver.pace ?? 1,
      // Driving personality for the AI (neutral defaults for the player).
      nerve: driver.nerve ?? 1,
      greed: driver.greed ?? 0.4,
      swagger: driver.swagger ?? 1,
      // Position one trend-snapshot ago and the places gained/lost since,
      // for the standings tower's trend arrows.
      positionSnapshot: slot + 1,
      trend: 0,
      progress: -back,
      lastFraction: geometry.distances[spot.index] / geometry.length,
      lineProgress: -Infinity,
      lap: 0,
      lapStart: 0,
      currentLap: 0,
      bestLap: Infinity,
      lastLap: 0,
      sector: 0,
      sectorStartTime: 0,
      lastSector: 0,
      lastSectorDelta: 0,
      finished: false,
      finishTime: 0,
      position: slot + 1,
      skid: [],
      calloutTimer: 0,
    };
  };
  racers.push(makeRacer(4, true, { tag: PLAYER_TAG, name: PLAYER_NAME }, chassis));
  let rivalSlot = 0;
  for (let i = 0; i < rivalOrder.length; i += 1) {
    if (rivalSlot === 4) rivalSlot += 1;
    racers.push(makeRacer(rivalSlot, false, rivalOrder[i], rivalOrder[i]));
    rivalSlot += 1;
  }
  return {
    circuit,
    geometry,
    seed: safeSeed,
    racers,
    player: racers[0],
    phase: PHASE_COUNTDOWN,
    countdown: COUNTDOWN_SECONDS,
    time: 0,
    raceTime: 0,
    callouts: [],
    credits: { finish: 0, fastestLap: 0, skill: 0 },
    overtakeCount: 0,
    bestPlayerPosition: 5,
    trendClock: 0,
    driftScore: 0,
    playerBestSector: [Infinity, Infinity, Infinity],
    finishedAt: 0,
    events: [],
  };
}

/** Push a floating world callout for the player ("DRIFT +14% SOLAR", ...). */
function addCallout(race, text, x, y, color) {
  race.callouts.push({ text, x, y, color, life: 1.6 });
  if (race.callouts.length > 5) race.callouts.shift();
}

/** Whether a lap fraction sits inside one of the circuit's boost strips. */
function onBoostStrip(race, fraction) {
  for (const zone of race.circuit.boostZones) {
    const span = 90 / race.geometry.length;
    let d = fraction - zone;
    if (d < -0.5) d += 1;
    if (d > 0.5) d -= 1;
    if (d >= 0 && d <= span) return true;
  }
  return false;
}

/**
 * Record a line crossing for a racer. The grid sits behind the line, so the
 * first crossing only starts lap 1 (lap counts from 0); later crossings
 * complete a lap, and crossing after the final lap finishes the race.
 */
function completeLap(race, racer) {
  if (racer.lap >= 1) {
    const lapTime = race.raceTime - racer.lapStart;
    racer.lastLap = lapTime;
    if (lapTime < racer.bestLap) racer.bestLap = lapTime;
    // A purple FASTEST LAP moment: the player's completed lap is the best
    // of the whole race so far (strictly faster than every rival's best).
    if (racer.isPlayer && lapTime === racer.bestLap
      && race.racers.every((other) => other === racer || other.bestLap > lapTime)) {
      addCallout(race, 'FASTEST LAP', racer.car.x, racer.car.y - 44, '#C084FC');
      race.events.push({ type: 'fastestLap' });
    }
  }
  racer.lapStart = race.raceTime;
  racer.lap += 1;
  if (racer.isPlayer && racer.lap >= 2) {
    race.events.push({ type: 'lap', lap: racer.lap });
    if (racer.lap === race.circuit.laps) race.events.push({ type: 'finalLap' });
    if (racer.lap > race.circuit.laps) race.events.push({ type: 'finish' });
  }
  if (racer.lap > race.circuit.laps && !racer.finished) {
    racer.finished = true;
    racer.finishTime = race.raceTime;
  }
}

/** Advance progress/lap bookkeeping for one racer from its centreline sample. */
function updateProgress(race, racer, nearest) {
  const lapBefore = racer.lap;
  const fraction = race.geometry.distances[nearest.index] / race.geometry.length;
  let delta = fraction - racer.lastFraction;
  let wrapped = false;
  if (delta < -0.5) {
    delta += 1;
    wrapped = true;
  } else if (delta > 0.5) {
    delta -= 1;
  }
  racer.progress += delta * race.geometry.length;
  // A crossing only counts as a lap after more than half a lap of net
  // progress since the last counted crossing. Without this guard, driving
  // (or being shoved) back over the line and forward again farms laps:
  // reverse across, forward across, repeat, and a 3-lap race "finishes"
  // in seconds with a bogus track record.
  if (wrapped && racer.progress - racer.lineProgress > 0.5 * race.geometry.length) {
    racer.lineProgress = racer.progress;
    completeLap(race, racer);
  }
  racer.lastFraction = fraction;
  racer.currentLap = race.raceTime - racer.lapStart;
  const sector = Math.min(2, Math.floor(fraction * 3));
  if (sector !== racer.sector) {
    // Sector splits are real elapsed times, scored only for sectors run
    // inside a lap that began at the line (lapBefore >= 1): the old code
    // divided sector distance by current speed (a fake "time"), stored
    // the ~0.4 s grid roll as the Sector 3 best, and labelled the split
    // with the NEXT sector's number.
    if (racer.isPlayer && lapBefore >= 1 && lapBefore <= race.circuit.laps) {
      const sectorTime = race.raceTime - racer.sectorStartTime;
      // A real sector takes seconds; a sub-second "sector" is a boundary
      // re-crossing after a spin/reverse, not a split — never score it.
      if (sectorTime < 1) {
        racer.sector = sector;
        racer.sectorStartTime = race.raceTime;
        return;
      }
      const best = race.playerBestSector[racer.sector];
      racer.lastSectorDelta = Number.isFinite(best) ? sectorTime - best : 0;
      if (sectorTime < best) race.playerBestSector[racer.sector] = sectorTime;
      racer.lastSector = racer.sector;
    }
    racer.sector = sector;
    racer.sectorStartTime = race.raceTime;
  }
}

/** Sort racers into live positions by total progress (finished cars first). */
function updatePositions(race) {
  const sorted = [...race.racers].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime - b.finishTime) || (b.progress - a.progress);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  for (let i = 0; i < sorted.length; i += 1) sorted[i].position = i + 1;
  // Overtake credits pay only for reaching a NEW best position: two cars
  // running side by side flip positions every frame, and paying on every
  // re-gain would farm credits (and spam OVERTAKE! callouts) for free.
  if (race.phase === PHASE_RACING && race.player.position < race.bestPlayerPosition) {
    const gained = race.bestPlayerPosition - race.player.position;
    race.bestPlayerPosition = race.player.position;
    race.overtakeCount += gained;
    race.credits.skill += 15 * gained;
    addCallout(race, 'OVERTAKE!', race.player.car.x, race.player.car.y - 44, '#22C55E');
    race.events.push({ type: 'overtake' });
  }
}

/**
 * Advance the whole race by `dt` seconds. `playerInput` is the player's
 * {throttle, steer, drift, boost} record. Returns nothing; read the race
 * record for state and drain `race.events` for sound cues.
 */
export function stepRace(race, playerInput, dt) {
  race.time += dt;
  for (let i = race.callouts.length - 1; i >= 0; i -= 1) {
    race.callouts[i].life -= dt;
    race.callouts[i].y -= 22 * dt;
    if (race.callouts[i].life <= 0) race.callouts.splice(i, 1);
  }
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.phase = PHASE_RACING;
      race.events.push({ type: 'go' });
    } else if (Math.ceil(race.countdown) !== Math.ceil(race.countdown + dt)) {
      race.events.push({ type: 'beep' });
    }
    return;
  }
  if (race.phase === PHASE_FINISHED) {
    // Cool-down lap: cars keep rolling so the results overlay sits over a
    // living track. The race clock keeps running so the cars still out on
    // the road record honest finish times and lap times.
    race.raceTime += dt;
    for (const racer of race.racers) {
      const near = nearestOnTrack(race.geometry, racer.car.x, racer.car.y);
      const input = aiInput(racer, racer.car, race.geometry, racer.progress, Infinity, dt);
      input.throttle = Math.min(input.throttle, 0.45);
      stepCar(racer.car, input, dt, { onTrack: Math.abs(near.lateral) <= race.circuit.roadWidth / 2, halfWidth: race.circuit.roadWidth / 2 }, racer.tuning);
      const after = nearestOnTrack(race.geometry, racer.car.x, racer.car.y);
      collideWithBarrier(racer.car, after, race.circuit.roadWidth / 2);
      updateProgress(race, racer, after);
    }
    // Keep the classification live during the cool-down: rivals are still
    // finishing, so the results table must order by real finish order,
    // not by the progress snapshot taken when the player crossed.
    updatePositions(race);
    return;
  }

  race.raceTime += dt;
  const halfWidth = race.circuit.roadWidth / 2;
  const inputs = new Map();
  for (const racer of race.racers) {
    if (racer.isPlayer) {
      inputs.set(racer, playerInput);
    } else {
      let gap = Infinity;
      for (const other of race.racers) {
        if (other === racer) continue;
        const ahead = other.progress - racer.progress;
        if (ahead > 0 && ahead < gap && Math.abs(other.car.x - racer.car.x) < 200 && Math.abs(other.car.y - racer.car.y) < 200) {
          const dist = Math.hypot(other.car.x - racer.car.x, other.car.y - racer.car.y);
          if (dist < 90) gap = Math.min(gap, dist);
        }
      }
      inputs.set(racer, aiInput(racer, racer.car, race.geometry, racer.progress, gap, dt));
    }
  }
  for (const racer of race.racers) {
    const input = inputs.get(racer);
    const car = racer.car;
    // Solar Boost: spend the capacitor for a turbine surge.
    if (input.boost && car.boostMeter > 12 && car.boostActive <= 0) {
      car.boostActive = 1.15 * racer.tuning.boost;
      car.boostMeter = Math.max(0, car.boostMeter - 34);
      if (racer.isPlayer) race.events.push({ type: 'boost' });
    }
    const nearBefore = nearestOnTrack(race.geometry, car.x, car.y);
    const result = stepCar(car, input, dt, { onTrack: Math.abs(nearBefore.lateral) <= halfWidth, halfWidth }, racer.tuning);
    const nearAfter = nearestOnTrack(race.geometry, car.x, car.y);
    const hit = collideWithBarrier(car, nearAfter, halfWidth);
    if (hit > 40 && racer.isPlayer) race.events.push({ type: 'wall', strength: hit });
    // Charge the capacitor: drifting and heliostat strips.
    if (result.driftAmount > 0.1) {
      car.boostMeter = Math.min(100, car.boostMeter + result.driftAmount * BOOST_CHARGE_DRIFT * racer.tuning.boost * dt * 3.2);
      if (racer.isPlayer) {
        race.driftScore += result.driftAmount * dt * 10;
        race.credits.skill += result.driftAmount * dt * 1.4;
        racer.calloutTimer -= dt;
        if (racer.calloutTimer <= 0 && result.driftAmount > 0.45) {
          addCallout(race, `DRIFT +${Math.round(car.boostMeter)}% SOLAR`, car.x, car.y - 44, '#FFB703');
          racer.calloutTimer = 2.4;
        }
      }
    }
    // Charge test in index space, the same space drawBoostStrips and the
    // minimap use to paint the chevrons: in arc-length space the charge
    // zone sat up to ~260 units away from the painted strip on Night
    // Flats, so driving over the chevrons charged nothing.
    if (onBoostStrip(race, nearAfter.index / race.geometry.count)) {
      const wasCharged = car.boostMeter;
      car.boostMeter = Math.min(100, car.boostMeter + BOOST_CHARGE_STRIP * dt * racer.tuning.boost);
      if (racer.isPlayer && wasCharged < 100 && car.boostMeter >= 100) {
        addCallout(race, 'SOLAR FULL', car.x, car.y - 44, '#FFB703');
      }
    }
    // Skid marks while drifting or sliding hard.
    if (car.drifting || car.slip > 42) {
      racer.skid.push({ x: car.x, y: car.y, heading: car.heading, life: 5 });
      if (racer.skid.length > 130) racer.skid.shift();
    }
    for (let i = racer.skid.length - 1; i >= 0; i -= 1) {
      racer.skid[i].life -= dt;
      if (racer.skid[i].life <= 0) racer.skid.splice(i, 1);
    }
    updateProgress(race, racer, nearAfter);
  }
  for (let i = 0; i < race.racers.length; i += 1) {
    for (let j = i + 1; j < race.racers.length; j += 1) {
      collideCars(race.racers[i].car, race.racers[j].car);
    }
  }
  updatePositions(race);
  // Trend snapshot once a second: places gained/lost since the last
  // snapshot drive the standings tower's ▲/▼ arrows. Bookkeeping only —
  // it never feeds back into the simulation.
  race.trendClock += dt;
  if (race.trendClock >= 1) {
    race.trendClock = 0;
    for (const racer of race.racers) {
      racer.trend = racer.positionSnapshot - racer.position;
      racer.positionSnapshot = racer.position;
    }
  }
  if (race.player.finished && race.phase === PHASE_RACING) {
    race.phase = PHASE_FINISHED;
    race.finishedAt = race.raceTime;
    const placeBonus = [400, 300, 220, 160, 120, 90, 60, 40][race.player.position - 1] ?? 40;
    race.credits.finish = placeBonus;
    const fastest = Math.min(...race.racers.map((r) => r.bestLap));
    if (race.player.bestLap === fastest && Number.isFinite(fastest)) race.credits.fastestLap = 150;
    race.credits.skill = Math.round(race.credits.skill);
    race.events.push({ type: 'playerFinish' });
  }
  if (race.raceTime > 0 && race.racers.every((r) => r.finished)) {
    race.phase = PHASE_FINISHED;
  }
}

/** Total Solar Credits the player has earned so far in this race. */
export function totalCredits(race) {
  return race.credits.finish + race.credits.fastestLap + Math.round(race.credits.skill);
}

/** Live interval in seconds from `racer` to the car directly ahead. */
export function gapToAhead(race, racer) {
  let ahead = null;
  for (const other of race.racers) {
    if (other === racer) continue;
    if (other.position === racer.position - 1) ahead = other;
  }
  if (!ahead) return 0;
  const speed = Math.max(60, forwardSpeed(racer.car));
  return Math.max(0, (ahead.progress - racer.progress) / speed);
}

/** The classification rows in position order, for standings and results. */
export function classification(race) {
  return [...race.racers].sort((a, b) => a.position - b.position);
}

/** A compact deterministic fingerprint of the race state, for tests. */
export function raceFingerprint(race) {
  let hash = 0;
  const mix = (value) => {
    hash = (Math.imul(hash ^ (value | 0), 2654435761) >>> 0);
  };
  for (const racer of race.racers) {
    mix(Math.round(racer.car.x * 10));
    mix(Math.round(racer.car.y * 10));
    mix(Math.round(racer.progress));
    mix(racer.lap * 100 + racer.position);
    mix(Math.round(racer.car.boostMeter * 10));
  }
  mix(Math.round(race.raceTime * 60));
  return hash.toString(16).padStart(8, '0');
}
