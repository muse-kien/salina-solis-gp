// Seeded randomness for Salina Solis GP. Every random choice in the race —
// AI pace jitter, dust puffs, spark bursts — comes from a mulberry32 stream
// created from the race seed, so the same seed always replays the same race
// and the screenshot scenes are perfectly repeatable. The game logic never
// touches the host clock or the unseeded global random source.

/** Create a mulberry32 pseudo-random stream from a 32-bit integer seed. */
export function createSeededRandom(seed) {
  let state = seed | 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [min, max) drawn from a seeded stream. */
export function randomRange(random, min, max) {
  return min + random() * (max - min);
}

/** An integer in [min, max] (both ends included) drawn from a seeded stream. */
export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}
