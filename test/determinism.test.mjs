// Determinism and sanity tests for Salina Solis GP, run with plain Node:
//   node test/determinism.test.mjs
// The game modules are pure ES modules with no DOM access at import time
// (except track-render, which is not imported here), so the simulation can be
// exercised headlessly: same seed + same scripted inputs must reproduce the
// same race fingerprint, a different seed must not, and a full race must
// actually finish with a classification.

import assert from 'node:assert/strict';
import { CIRCUITS } from '../game/src/tracks.js';
import {
  awardChampionshipPoints, championshipStandings, CHAMP_POINTS, createRace,
  stepRace, raceFingerprint, classification, formatRaceTime, normaliseUpgrades, ordinal,
} from '../game/src/race.js';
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

// 7. createRace is robust to missing / partial / corrupt upgrade records and
// a missing or non-finite seed: tuning stays finite, never NaN.
{
  assert.deepEqual(normaliseUpgrades(undefined), { turbine: 0, aero: 0, capacitor: 0 });
  assert.deepEqual(normaliseUpgrades(null), { turbine: 0, aero: 0, capacitor: 0 });
  assert.deepEqual(normaliseUpgrades({ turbine: 3 }), { turbine: 3, aero: 0, capacitor: 0 });
  assert.deepEqual(normaliseUpgrades({ turbine: 'x', aero: NaN, capacitor: 99 }), { turbine: 0, aero: 0, capacitor: 5 });
  for (const upgrades of [undefined, null, {}, { turbine: 5 }, { aero: 'fast' }]) {
    const race = createRace(CIRCUITS[0], undefined, 0, upgrades);
    assert.equal(race.seed, 7, 'missing seed defaults to 7');
    for (const value of Object.values(race.player.tuning)) assert.ok(Number.isFinite(value), 'tuning must stay finite');
  }
  const noSeed = createRace(CIRCUITS[0]);
  assert.equal(noSeed.seed, 7);
  assert.equal(noSeed.player.position, 5, 'player starts P5');
  assert.equal(noSeed.racers.length, 8);
  // The seeded rival shuffle is real: different seeds order the rivals
  // differently, while the same seed replays the same order.
  const orderOf = (seed) => createRace(CIRCUITS[0], seed).racers.slice(1).map((r) => r.tag).join(',');
  assert.notEqual(orderOf(7), orderOf(8), 'rival order must vary by seed');
  assert.equal(orderOf(7), orderOf(7), 'rival order must replay per seed');
}

// 8. The night circuit finishes a full race with a complete classification,
// and the championship points table sums to 36 per round.
{
  const night = CIRCUITS.find((c) => c.id === 'nightflats');
  assert.ok(night && night.night, 'Night Salt Flats must exist and be flagged night');
  const race = createRace(night, 5, 0, { turbine: 2, aero: 1, capacitor: 2 });
  let guard = 0;
  while (race.phase !== 'finished' && guard < 60 * 900) {
    stepRace(race, pilotInput(race), STEP);
    guard += 1;
  }
  assert.equal(race.phase, 'finished', 'night race must finish');
  const rows = classification(race);
  assert.deepEqual(rows.map((r) => r.position), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(CHAMP_POINTS.reduce((a, b) => a + b, 0), 39);
  const save = { championship: { points: {}, rounds: 0 } };
  awardChampionshipPoints(save, rows);
  assert.equal(save.championship.rounds, 1);
  assert.equal(Object.values(save.championship.points).reduce((a, b) => a + b, 0), 39);
  const standings = championshipStandings(save.championship.points);
  assert.equal(standings.length, 8);
  assert.ok(standings.every((row, i) => i === 0 || standings[i - 1].points >= row.points), 'standings sorted best first');
  assert.equal(standings.find((row) => row.tag === rows[0].tag).points, 10, 'race winner takes 10 pts');
  console.log(`night race: winner ${rows[0].tag} in ${formatRaceTime(rows[0].finishTime)}, standings leader ${standings[0].tag} ${standings[0].points} pts`);
}

// 9. Five circuits, five rounds: the championship accumulates across races.
{
  assert.equal(CIRCUITS.length, 5, 'five circuits in v2');
  const save = { championship: { points: {}, rounds: 0 } };
  for (const circuit of CIRCUITS) {
    const race = createRace(circuit, 3, 0, { turbine: 2, aero: 1, capacitor: 2 });
    let guard = 0;
    while (race.phase !== 'finished' && guard < 60 * 900) {
      stepRace(race, pilotInput(race), STEP);
      guard += 1;
    }
    assert.equal(race.phase, 'finished', `${circuit.id} must finish`);
    awardChampionshipPoints(save, classification(race));
  }
  assert.equal(save.championship.rounds, 5);
  assert.equal(Object.values(save.championship.points).reduce((a, b) => a + b, 0), 39 * 5);
  console.log('championship after 5 rounds:', championshipStandings(save.championship.points).map((r) => `${r.tag} ${r.points}`).join(', '));
}

console.log('all determinism tests passed');
