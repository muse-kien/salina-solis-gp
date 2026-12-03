// Garage persistence: Solar Credits bank, per-car upgrade levels, unlocked
// chassis, and per-circuit best laps and medals, kept in localStorage when
// the browser allows it and in memory otherwise. Reading is defensive — a
// corrupt or missing save simply starts a fresh garage.

const SAVE_KEY = 'salina-solis-gp-save-v1';

const DEFAULT_SAVE = {
  credits: 1450,
  selectedCar: 0,
  selectedTrack: 0,
  mode: 'single',
  upgrades: { turbine: 2, aero: 1, capacitor: 2 },
  unlockedCars: [true, true, false, false],
  bestLaps: {},
  medals: {},
  championship: { points: {}, rounds: 0, champion: null },
  soundOn: true,
};

/** Clamp one upgrade level to a finite integer in 0..5. */
function clampLevel(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(5, Math.floor(n)));
}

/** Keep only finite positive lap times from a possibly corrupt map. */
function cleanLapMap(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return {};
  const out = {};
  for (const [key, v] of Object.entries(value)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[key] = v;
  }
  return out;
}

/** Keep only real medal values from a possibly corrupt map. */
function cleanMedalMap(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return {};
  const out = {};
  for (const [key, v] of Object.entries(value)) {
    if (v === 'gold' || v === 'silver' || v === 'bronze') out[key] = v;
  }
  return out;
}

/** Load the garage save, merged over the defaults. */
export function loadGarage() {
  try {
    const raw = globalThis.localStorage?.getItem(SAVE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return structuredClone(DEFAULT_SAVE);
    }
    // A tampered save may carry points as a string or an array; spreading
    // one would mint junk tags ("0", "1") at 0 pts, so only a plain object
    // is accepted and anything else restarts the series empty.
    const rawPoints = parsed.championship?.points;
    const points = (rawPoints !== null && typeof rawPoints === 'object' && !Array.isArray(rawPoints))
      ? { ...rawPoints }
      : {};
    const championship = (parsed.championship !== null && typeof parsed.championship === 'object')
      ? {
        points,
        // Rounds must be an integer in 0..5: a fractional value like 4.5
        // never equals 5, so no champion would ever be crowned.
        rounds: Math.max(0, Math.min(5, Math.floor(Number(parsed.championship.rounds) || 0))),
        champion: typeof parsed.championship.champion === 'string' ? parsed.championship.champion : null,
      }
      : structuredClone(DEFAULT_SAVE.championship);
    // Every field below is sanitised, not spread raw: a tampered save
    // with credits: null, bestLaps: null or an out-of-range selectedCar
    // used to throw inside draw() before requestAnimationFrame re-armed,
    // freezing the game on every load — and a negative upgrade level
    // made the shop PAY the player (cost = 150 + level * 120).
    const rawUpgrades = (parsed.upgrades !== null && typeof parsed.upgrades === 'object') ? parsed.upgrades : {};
    return {
      ...structuredClone(DEFAULT_SAVE),
      ...parsed,
      credits: (typeof parsed.credits === 'number' && Number.isFinite(parsed.credits) && parsed.credits >= 0)
        ? parsed.credits
        : DEFAULT_SAVE.credits,
      selectedCar: (Number.isInteger(parsed.selectedCar) && parsed.selectedCar >= 0 && parsed.selectedCar <= 3)
        ? parsed.selectedCar
        : 0,
      selectedTrack: (Number.isInteger(parsed.selectedTrack) && parsed.selectedTrack >= 0 && parsed.selectedTrack <= 4)
        ? parsed.selectedTrack
        : 0,
      mode: parsed.mode === 'champ' ? 'champ' : 'single',
      upgrades: {
        turbine: clampLevel(rawUpgrades.turbine ?? DEFAULT_SAVE.upgrades.turbine),
        aero: clampLevel(rawUpgrades.aero ?? DEFAULT_SAVE.upgrades.aero),
        capacitor: clampLevel(rawUpgrades.capacitor ?? DEFAULT_SAVE.upgrades.capacitor),
      },
      unlockedCars: Array.isArray(parsed.unlockedCars)
        ? [0, 1, 2, 3].map((i) => (i < parsed.unlockedCars.length ? Boolean(parsed.unlockedCars[i]) : DEFAULT_SAVE.unlockedCars[i]))
        : [...DEFAULT_SAVE.unlockedCars],
      bestLaps: cleanLapMap(parsed.bestLaps),
      medals: cleanMedalMap(parsed.medals),
      soundOn: parsed.soundOn !== false,
      championship,
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

/** Persist the garage save; failures (private mode, quota) are ignored. */
export function saveGarage(save) {
  try {
    globalThis.localStorage?.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // The race continues with the in-memory save.
  }
}

/** Medal for a finishing position: 1 gold, 2 silver, 3 bronze, else null. */
export function medalForPosition(position) {
  if (position === 1) return 'gold';
  if (position === 2) return 'silver';
  if (position === 3) return 'bronze';
  return null;
}

/** Cost in Solar Credits of the next level of an upgrade track. */
export function upgradeCost(level) {
  return 150 + level * 120;
}
