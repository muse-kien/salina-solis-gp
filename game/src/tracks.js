// Circuit definitions for Salina Solis GP. Each circuit is a closed loop of
// Catmull-Rom control points plus a road width, a lap count, a biome palette
// and the fractions of the lap where inlaid solar boost strips sit. One
// shared sampler (track-geometry.js) turns these points into the rendered
// road, the collision walls, the AI racing line and the minimap, so a track
// is only ever described once.

import { BRINE_AMBER, BRINE_CORAL, BRINE_EMERALD, BRINE_TEAL, MESA, NIGHT_ACCENT } from './palette.js';

/** The five championship circuits, in menu order. */
export const CIRCUITS = [
  {
    id: 'mirador',
    name: 'Mirador Causeway',
    short: 'MIRADOR',
    laps: 3,
    roadWidth: 118,
    biome: [BRINE_TEAL, BRINE_CORAL, BRINE_AMBER],
    accent: BRINE_TEAL,
    boostZones: [0.06, 0.52],
    points: [
      [420, 1080], [760, 1010], [1080, 1060], [1420, 950], [1660, 760],
      [1560, 520], [1720, 300], [1420, 190], [1090, 300], [830, 210],
      [520, 300], [330, 540], [470, 760], [300, 940],
    ],
  },
  {
    id: 'heliostat',
    name: 'Heliostat Hairpins',
    short: 'HELIOSTAT',
    laps: 3,
    roadWidth: 104,
    biome: [MESA, BRINE_AMBER, BRINE_CORAL],
    accent: MESA,
    boostZones: [0.3, 0.78],
    points: [
      [400, 1000], [700, 1060], [760, 800], [520, 700], [560, 470],
      [830, 420], [900, 660], [1180, 640], [1240, 380], [1010, 220],
      [700, 300], [430, 210], [250, 420], [300, 720],
    ],
  },
  {
    id: 'viaduct',
    name: 'Brine Viaduct Ring',
    short: 'VIADUCT',
    laps: 4,
    roadWidth: 126,
    biome: [BRINE_EMERALD, BRINE_AMBER, BRINE_TEAL],
    accent: BRINE_EMERALD,
    boostZones: [0.12, 0.45, 0.8],
    points: [
      [350, 900], [650, 1020], [1010, 1030], [1380, 950], [1620, 720],
      [1560, 430], [1290, 260], [950, 330], [640, 240], [360, 380],
      [250, 640],
    ],
  },
  {
    id: 'caldera',
    name: 'Caldera Grand Circuit',
    short: 'CALDERA',
    laps: 4,
    roadWidth: 110,
    biome: [BRINE_CORAL, MESA, BRINE_TEAL],
    accent: BRINE_CORAL,
    boostZones: [0.2, 0.62],
    points: [
      [380, 1050], [720, 980], [1000, 1080], [1330, 1000], [1620, 830],
      [1480, 560], [1660, 330], [1330, 200], [1080, 360], [820, 210],
      [520, 300], [300, 520], [480, 700], [280, 880],
    ],
  },
  {
    id: 'nightflats',
    name: 'Night Salt Flats',
    short: 'NIGHT FLATS',
    laps: 3,
    roadWidth: 112,
    biome: [BRINE_TEAL, BRINE_CORAL, BRINE_AMBER],
    accent: NIGHT_ACCENT,
    boostZones: [0.25, 0.7],
    night: true,
    // Its own layout, not a Caldera re-skin: the south straight dips inland
    // and the north straight drops — two corners Caldera does not have.
    // (Measured while tuning: deeper dips, or moving the west/tail points,
    // trap the AI in the east hairpins — winner 7:12 vs 3:52 baseline — so
    // the tail keeps its v2 line and the difference lives in the middle.)
    points: [
      [400, 1000], [760, 1080], [1130, 970], [1460, 1080], [1680, 860],
      [1560, 600], [1700, 360], [1400, 220], [1060, 340], [700, 330],
      [500, 300], [300, 520], [440, 760], [280, 940],
    ],
  },
];

/** Look a circuit up by its id, defaulting to the signature Mirador Causeway. */
export function circuitById(id) {
  for (const circuit of CIRCUITS) if (circuit.id === id) return circuit;
  return CIRCUITS[0];
}
