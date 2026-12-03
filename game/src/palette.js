// The Salina Solis visual identity in one place: sun-baked salt crust, vivid
// brine terraces, dark volcanic basalt asphalt and the broadcast HUD chrome.
// Every renderer reads colours from here so the four circuits, the cars and
// the telemetry all share one art direction.

export const SALT_CRUST = '#F2EAE0';
export const SALT_DIKE = '#D9C7B0';
export const BRINE_TEAL = '#1CA7A1';
export const BRINE_SHALLOW = '#59C8C0';
export const BRINE_CORAL = '#DF6F75';
export const BRINE_AMBER = '#E6A85C';
export const BRINE_EMERALD = '#2FA36B';
export const MESA = '#B85D3B';
export const MESA_SHADOW = '#8A3F26';

export const ASPHALT = '#1D222B';
export const RACING_GROOVE = '#272E3A';
export const BARRIER = '#CBD5E1';
export const KERB_RED = '#E6482E';
export const KERB_IVORY = '#F7F1E3';
export const BOOST_GOLD = '#FFB703';
export const SUN_SHADOW = 'rgba(17, 21, 30, 0.34)';

export const NIGHT_ACCENT = '#7DD3FC';
export const NIGHT_GROUND = '#151A26';
export const NIGHT_OVERLAY = 'rgba(8, 11, 22, 0.52)';
// Out-of-bounds fill for night races: NIGHT_GROUND seen through the dusk
// overlay composites to this, so the world edge has no visible seam.
export const NIGHT_OUTER = '#0E121E';
export const HEADLIGHT = 'rgba(255, 233, 168, 0.26)';

export const HUD_SURFACE = 'rgba(15, 19, 28, 0.90)';
export const HUD_BORDER = '#2E3748';
export const HUD_TEXT = '#F8FAFC';
export const HUD_MUTED = '#94A3B8';
export const HUD_ALERT = '#EF4444';
export const HUD_GOOD = '#22C55E';

/** The four selectable player chassis: name, livery, stripe and handling bias. */
export const PLAYER_CARS = [
  { id: 'solis', name: 'Solis-01', number: '01', color: '#FF4D2E', stripe: '#F7F1E3', topSpeed: 1.0, grip: 1.0, boost: 1.0, cost: 0 },
  { id: 'valkyrie', name: 'Valkyrie-09', number: '09', color: '#2563EB', stripe: '#F7F1E3', topSpeed: 0.97, grip: 1.12, boost: 0.95, cost: 0 },
  { id: 'helios', name: 'Helios-X7', number: '07', color: '#F59E0B', stripe: '#11151E', topSpeed: 1.08, grip: 0.94, boost: 1.0, cost: 600 },
  { id: 'mirage', name: 'Mirage-04', number: '04', color: '#10B981', stripe: '#F7F1E3', topSpeed: 0.99, grip: 1.02, boost: 1.25, cost: 900 },
];

/**
 * The seven named AI rivals: tag, roof number, livery, base pace factor and
 * a driving personality the AI reads every step —
 *   nerve:   corner-speed budget multiplier (higher brakes later),
 *   greed:   Solar Boost eagerness (lower fire threshold, shorter cooldown),
 *   swagger: how wide and how fast the personal lane wanders.
 * The personalities are plain constants, so a seeded race still replays
 * exactly; they only change HOW each rival drives, never the physics.
 */
export const RIVAL_DRIVERS = [
  { tag: 'VEX', name: 'Vex Aranda', number: '07', color: '#3B82F6', stripe: '#F7F1E3', pace: 0.985, nerve: 1.07, greed: 0.8, swagger: 0.8 },
  { tag: 'KOR', name: 'Kor Sable', number: '12', color: '#FACC15', stripe: '#11151E', pace: 0.975, nerve: 1.03, greed: 0.5, swagger: 1.25 },
  { tag: 'TAR', name: 'Tara Ilex', number: '04', color: '#A855F7', stripe: '#F7F1E3', pace: 0.965, nerve: 0.97, greed: 0.65, swagger: 1.1 },
  { tag: 'MIR', name: 'Mira Sol', number: '21', color: '#EC4899', stripe: '#F7F1E3', pace: 0.955, nerve: 1.0, greed: 0.35, swagger: 0.9 },
  { tag: 'ORO', name: 'Oro Lindt', number: '33', color: '#22C55E', stripe: '#11151E', pace: 0.945, nerve: 0.95, greed: 0.55, swagger: 1.35 },
  { tag: 'ZEP', name: 'Zeph Kade', number: '18', color: '#F97316', stripe: '#F7F1E3', pace: 0.935, nerve: 1.05, greed: 0.9, swagger: 1.0 },
  { tag: 'TIT', name: 'Tito Marne', number: '44', color: '#E2E8F0', stripe: '#11151E', pace: 0.925, nerve: 0.93, greed: 0.25, swagger: 0.7 },
];

export const PLAYER_TAG = 'SOL';
export const PLAYER_NAME = 'You — Solis Works';
