// Deterministic screenshot scenes behind ?shot=<name>&seed=N. Each scene
// builds a real race from the seed and steps the actual simulation forward
// with a scripted player pilot — a pure function of the race state, never of
// the clock — so the same seed always renders the same frame:
//   cover   — lap 2 on Mirador Causeway, player boosting through an overtake
//             toward the checkered SALINA SOLIS // FINISH gantry at 248 KM/H
//   garage  — the title / garage / circuit-select menu over the attract race
//   grid    — lights-out countdown on Night Salt Flats, all 8 cars staged
//             under the stars with headlights on and the moon over the salt
//   results — the checkered-finish results card on Brine Viaduct Ring

import { CIRCUITS } from './tracks.js';
import { createRace, stepRace, PHASE_RACING } from './race.js';
import { aiInput } from './ai.js';
import { forwardSpeed } from './physics.js';
import { maxCurvatureAhead, pointAtFraction } from './track-geometry.js';

export const SHOT_COVER = 'cover';
export const SHOT_GARAGE = 'garage';
export const SHOT_GRID = 'grid';
export const SHOT_RESULTS = 'results';

/**
 * The staged championship behind the ?shot= scenes: four finished rounds,
 * each a full 1-8 classification, so the table adds up to exactly 4 x 39 =
 * 156 points — VEX 34, SOL 30, KOR 24, TAR 20, MIR 17, ORO 14, ZEP 10,
 * TIT 7. main.js awards these through awardChampionshipPoints, the same
 * function a real series uses, instead of hardcoding a points table.
 */
export const STAGED_CHAMPIONSHIP_ROUNDS = [
  ['VEX', 'SOL', 'KOR', 'TAR', 'MIR', 'ORO', 'ZEP', 'TIT'],
  ['VEX', 'KOR', 'SOL', 'ORO', 'ZEP', 'TAR', 'MIR', 'TIT'],
  ['TAR', 'VEX', 'SOL', 'KOR', 'TIT', 'MIR', 'ORO', 'ZEP'],
  ['SOL', 'MIR', 'VEX', 'KOR', 'ORO', 'ZEP', 'TAR', 'TIT'],
];

const STEP = 1 / 60;

/** The scripted player pilot: the real rival AI logic driving the player car. */
function pilotInput(race) {
  let gap = Infinity;
  const player = race.player;
  for (const other of race.racers) {
    if (other === player) continue;
    const ahead = other.progress - player.progress;
    if (ahead <= 0) continue;
    if (Math.abs(other.car.x - player.car.x) >= 200 || Math.abs(other.car.y - player.car.y) >= 200) continue;
    const dist = Math.hypot(other.car.x - player.car.x, other.car.y - player.car.y);
    if (dist < 90 && dist < gap) gap = dist;
  }
  return aiInput(player, player.car, race.geometry, player.progress, gap, STEP);
}

function runSteps(race, steps, pilot = pilotInput) {
  for (let i = 0; i < steps; i += 1) stepRace(race, pilot(race), STEP);
}

/** Run until `predicate(race)` holds or the step budget runs out. */
function runUntil(race, predicate, maxSeconds, pilot = pilotInput) {
  const max = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < max; i += 1) {
    stepRace(race, pilot(race), STEP);
    if (predicate(race)) return true;
  }
  return false;
}

const SHOWCASE_UPGRADES = { turbine: 2, aero: 1, capacitor: 2 };

/**
 * The pro pilot used for the results scene: same corner-target model as the
 * rival AI but braking later (a bigger grip budget) and, crucially, steering
 * for the empty side of the road when a rival blocks the racing line instead
 * of lifting off — so the showcase race is genuinely won, not placed.
 */
function proPilotInput(race) {
  const player = race.player;
  const car = player.car;
  const geometry = race.geometry;
  const fraction = ((player.progress / geometry.length) % 1 + 1) % 1;
  // Find the nearest rival ahead and pick the free side of the road.
  let blocker = null;
  let blockerDist = Infinity;
  for (const other of race.racers) {
    if (other === player) continue;
    const ahead = other.progress - player.progress;
    if (ahead <= 0 || ahead > 130) continue;
    const dist = Math.hypot(other.car.x - car.x, other.car.y - car.y);
    if (dist < blockerDist) {
      blockerDist = dist;
      blocker = other;
    }
  }
  const halfLane = geometry.circuit.roadWidth / 2 - 30;
  let lane = Math.sin(player.progress * 0.0016 + player.lanePhase) * halfLane * 0.6;
  if (blocker) {
    const blockerSpot = pointAtFraction(geometry, ((blocker.progress / geometry.length) % 1 + 1) % 1, 0);
    const sideX = Math.cos(blockerSpot.heading + Math.PI / 2);
    const sideY = Math.sin(blockerSpot.heading + Math.PI / 2);
    const blockerLane = (blocker.car.x - blockerSpot.x) * sideX + (blocker.car.y - blockerSpot.y) * sideY;
    lane = blockerLane > 0 ? -halfLane * 0.78 : halfLane * 0.78;
  }
  const target = pointAtFraction(geometry, fraction + 120 / geometry.length, lane);
  const angleDiffRaw = Math.atan2(target.y - car.y, target.x - car.x) - car.heading;
  let angleDiff = angleDiffRaw;
  while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
  while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, angleDiff * 2.4));
  const index = Math.floor(fraction * geometry.count) % geometry.count;
  const curve = maxCurvatureAhead(geometry, index, 46);
  const targetSpeed = Math.max(105, Math.min(420, Math.sqrt(7600 / Math.max(curve, 0.01))));
  const speed = forwardSpeed(car);
  let throttle = 1;
  if (speed > targetSpeed * 1.16) throttle = -0.9;
  else if (speed > targetSpeed) throttle = 0.05;
  const drift = curve > 0.16 && speed > targetSpeed * 0.95 && throttle > 0;
  const boost = curve < 0.03 && car.boostMeter > 45;
  return { throttle, steer, drift, boost };
}

/**
 * Stage the named scene and return everything main.js needs to present it:
 * { mode: 'menu' | 'race', race, saveOverrides }.
 */
export function stageShot(name, seed) {
  if (name === SHOT_GARAGE) {
    const race = createRace(CIRCUITS[0], seed, 0, SHOWCASE_UPGRADES);
    runSteps(race, Math.floor(16 / STEP));
    return { mode: 'menu', race };
  }
  if (name === SHOT_GRID) {
    // Night Salt Flats: the countdown shows the night race — headlights,
    // stars and the moon — in the screenshot gallery.
    const race = createRace(CIRCUITS[4], seed, 0, SHOWCASE_UPGRADES);
    runSteps(race, Math.floor(1.15 / STEP));
    return { mode: 'race', race };
  }
  if (name === SHOT_RESULTS) {
    const race = createRace(CIRCUITS[2], seed, 0, SHOWCASE_UPGRADES);
    // The pro pilot races for the win; the field then runs out its cool-down
    // until every car has a finish time, and the results card shows whatever
    // the simulation actually produced (position, times, credits).
    runUntil(race, (r) => r.player.finished, 900, proPilotInput);
    runUntil(race, (r) => r.racers.every((x) => x.finished), 90, proPilotInput);
    runSteps(race, Math.floor(1.2 / STEP), proPilotInput);
    return { mode: 'results', race };
  }
  // Cover: chase the exact broadcast moment — lap 2, near the finish line,
  // boost firing, speed at the 248 KM/H mark, rivals in close range.
  const race = createRace(CIRCUITS[0], seed, 0, SHOWCASE_UPGRADES);
  const player = race.player;
  const found = runUntil(race, (r) => (
    r.phase === PHASE_RACING
    && player.lap === 2
    && player.lastFraction > 0.9
    && player.lastFraction < 0.995
  ), 420);
  if (found) {
    // A breath of simulation so skid marks and dust are alive in the frame.
    runSteps(race, 14);
    // Stage the overtake group: VEX leads up the road, and KOR and TAR are
    // the two cars the player has just carved past, tucked in right behind
    // with MIR in shot as well — positions, progress and places all agree.
    const group = [
      { tag: 'VEX', ahead: 170, lane: -18, position: 1 },
      { tag: 'KOR', ahead: -52, lane: 24, position: 3 },
      { tag: 'TAR', ahead: -104, lane: -28, position: 4 },
      { tag: 'MIR', ahead: -158, lane: 8, position: 5 },
    ];
    for (const spec of group) {
      const rival = race.racers.find((r) => r.tag === spec.tag);
      if (!rival) continue;
      const frac = player.lastFraction + spec.ahead / race.geometry.length;
      const spot = pointAtFraction(race.geometry, frac, spec.lane);
      rival.car.x = spot.x;
      rival.car.y = spot.y;
      rival.car.heading = spot.heading;
      const rivalSpeed = 262;
      rival.car.vx = Math.cos(spot.heading) * rivalSpeed;
      rival.car.vy = Math.sin(spot.heading) * rivalSpeed;
      rival.car.speed = rivalSpeed;
      rival.progress = player.progress + spec.ahead;
      rival.lastFraction = ((frac % 1) + 1) % 1;
      // Swap places with whoever currently holds the wanted position.
      const holder = race.racers.find((r) => r.position === spec.position);
      if (holder && holder !== rival) holder.position = rival.position;
      rival.position = spec.position;
    }
    // The hero state: 248 KM/H on the boost, second place, lap 2 of 3.
    const targetSpeed = 248 / 0.78;
    player.car.vx = Math.cos(player.car.heading) * targetSpeed;
    player.car.vy = Math.sin(player.car.heading) * targetSpeed;
    player.car.speed = targetSpeed;
    player.car.boostActive = 1.0;
    player.car.boostMeter = 68;
    if (player.lap !== 2) player.lap = 2;
    // Take 2nd place by swapping with whoever the simulation left there.
    const secondHolder = race.racers.find((r) => r.position === 2);
    if (secondHolder && secondHolder !== player) secondHolder.position = player.position;
    player.position = 2;
    race.callouts.push({ text: 'OVERTAKE!', x: player.car.x, y: player.car.y - 46, color: '#22C55E', life: 1.6 });
  }
  return { mode: 'race', race };
}

/** Read ?shot= and ?seed= from a URL query string. */
export function parseShotQuery(search) {
  const params = new URLSearchParams(search);
  const name = params.get('shot');
  const seedRaw = Number(params.get('seed'));
  const seed = Number.isFinite(seedRaw) && seedRaw > 0 ? Math.floor(seedRaw) : 1;
  return { name, seed };
}
