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
  championship: { points: {}, rounds: 0 },
  soundOn: true,
};

/** Load the garage save, merged over the defaults. */
export function loadGarage() {
  try {
    const raw = globalThis.localStorage?.getItem(SAVE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw);
    const championship = (parsed.championship !== null && typeof parsed.championship === 'object')
      ? { points: { ...(parsed.championship.points ?? {}) }, rounds: Number(parsed.championship.rounds) || 0 }
      : structuredClone(DEFAULT_SAVE.championship);
    return {
      ...structuredClone(DEFAULT_SAVE),
      ...parsed,
      mode: parsed.mode === 'champ' ? 'champ' : 'single',
      upgrades: { ...DEFAULT_SAVE.upgrades, ...(parsed.upgrades ?? {}) },
      unlockedCars: Array.isArray(parsed.unlockedCars) ? parsed.unlockedCars : [...DEFAULT_SAVE.unlockedCars],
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
