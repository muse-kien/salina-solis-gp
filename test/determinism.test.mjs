// Determinism and sanity tests for Salina Solis GP, run with plain Node:
//   node test/determinism.test.mjs
// The game modules are pure ES modules with no DOM access at import time
// (except track-render, which is not imported here), so the simulation can be
// exercised headlessly: same seed + same scripted inputs must reproduce the
// same race fingerprint, a different seed must not, and a full race must
// actually finish with a classification.

import assert from 'node:assert/strict';
import { CIRCUITS } from '../game/src/tracks.js';
import { createRace, stepRace, raceFingerprint, classification, formatRaceTime, ordinal } from '../game/src/race.js';
import { aiInput } from '../game/src/ai.js';
import { createSeededRandom } from '../game/src/random.js';

const STEP = 1 / 60;

function pilotInput(race) {
  const player = race.player;
  let gap = Infinity;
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

function simulate(seed, seconds, circuit = CIRCUITS[0]) {
  const race = createRace(circuit, seed, 0, { turbine: 2, aero: 1, capacitor: 2 });
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) stepRace(race, pilotInput(race), STEP);
  return race;
}

// 1. Seeded PRNG: identical streams from identical seeds.
{
  const a = createSeededRandom(42);
  const b = createSeededRandom(42);
  for (let i = 0; i < 100; i += 1) assert.equal(a(), b());
}

// 2. Same seed, same inputs -> identical fingerprint after 30 s of racing.
{
  const first = raceFingerprint(simulate(7, 30));
  const second = raceFingerprint(simulate(7, 30));
  assert.equal(first, second, 'same seed must replay the same race');
  console.log('determinism fingerprint (seed 7, 30 s):', first);
}

// 3. A different seed diverges.
{
  const a = raceFingerprint(simulate(7, 30));
  const b = raceFingerprint(simulate(8, 30));
  assert.notEqual(a, b, 'different seeds must produce different races');
}

// 4. Every circuit produces a drivable geometry and a moving field.
for (const circuit of CIRCUITS) {
  const race = simulate(3, 20, circuit);
  assert.ok(race.geometry.length > 3000, `${circuit.id} lap should be long`);
  assert.ok(race.player.progress > 400, `${circuit.id}: player should be moving`);
  assert.equal(race.racers.length, 8, 'grid is 8 cars');
}

// 5. A full race finishes and classifies all eight racers.
{
  const race = createRace(CIRCUITS[0], 11, 0, { turbine: 2, aero: 1, capacitor: 2 });
  let guard = 0;
  while (race.phase !== 'finished' && guard < 60 * 900) {
    stepRace(race, pilotInput(race), STEP);
    guard += 1;
  }
  assert.equal(race.phase, 'finished', 'race must finish');
  assert.ok(race.player.finished, 'player must finish');
  const rows = classification(race);
  assert.equal(rows.length, 8);
  assert.deepEqual(rows.map((r) => r.position), [1, 2, 3, 4, 5, 6, 7, 8]);
  console.log(`full race: winner ${rows[0].tag} in ${formatRaceTime(rows[0].finishTime)}, player ${ordinal(race.player.position)} best lap ${formatRaceTime(race.player.bestLap)}`);
}

// 6. Time formatting is stable and tabular.
assert.equal(formatRaceTime(0), '0:00.00');
assert.equal(formatRaceTime(65.237), '1:05.23');
assert.equal(formatRaceTime(Infinity), '--:--.--');
assert.equal(ordinal(1), '1ST');
assert.equal(ordinal(2), '2ND');
assert.equal(ordinal(8), '8TH');

console.log('all determinism tests passed');
