// Rival driver AI. Each AI steers toward a target point ahead of its own
// progress on the centreline, offset sideways by a personal lane that drifts
// slowly over the lap (so rivals genuinely change line and overtake), brakes
// early for sharp curvature ahead, lifts off when a car blocks its nose, and
// spends Solar Boost on straights. Pace differences come from the driver
// record, so the field spreads realistically but stays in touch. Each driver
// record also carries a personality — nerve (how late it brakes), greed
// (how eagerly it fires Solar Boost) and swagger (how wide its lane wanders)
// — so the seven rivals visibly drive like seven different people: Vex
// brakes last and boosts early, Oro swings across the whole road, Tito
// lifts early and keeps his capacitor in reserve.

import { maxCurvatureAhead, pointAtFraction, fractionOfIndex } from './track-geometry.js';
import { forwardSpeed } from './physics.js';

const LOOKAHEAD_DISTANCE = 120;
/** Lateral grip budget: corner target speed = sqrt(GRIP_BUDGET / curvature). */
const GRIP_BUDGET = 6500;

/**
 * Build the input record for one AI driver this step. `driver` carries pace,
 * lane phase and boost state; `progress` is the driver's total race progress
 * in world units; `carAheadGap` is the distance to the next car in front
 * (Infinity when clear).
 */
export function aiInput(driver, car, geometry, progress, carAheadGap, dt) {
  const fraction = ((progress / geometry.length) % 1 + 1) % 1;
  const lookFraction = fraction + LOOKAHEAD_DISTANCE / geometry.length;
  // Personality, with neutral defaults so records without one (the player
  // pilot in attract mode and the test pilot) drive the baseline style.
  const nerve = driver.nerve ?? 1;
  const greed = driver.greed ?? 0.4;
  const swagger = driver.swagger ?? 1;

  // Personal lane: a slow sine over the lap, kept inside the asphalt. The
  // amplitude scales with the driver's swagger (clamped so even the
  // wildest line stays on the road).
  const halfLane = geometry.circuit.roadWidth / 2 - 30;
  const laneAmp = Math.min(0.92, 0.72 * swagger);
  const lane = Math.sin(progress * 0.0016 + driver.lanePhase) * halfLane * laneAmp;
  const target = pointAtFraction(geometry, lookFraction, lane);

  // Steer toward the target in car space.
  const dx = target.x - car.x;
  const dy = target.y - car.y;
  const angleToTarget = Math.atan2(dy, dx);
  let angleDiff = angleToTarget - car.heading;
  while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
  while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, angleDiff * 2.4));

  // Brake for curvature: every corner has a target speed from its sharpest
  // curvature ahead; brake hard above it, lift just above it, and only then
  // does the chassis top speed (the driver's pace) decide the straights.
  const index = Math.floor(fraction * geometry.count) % geometry.count;
  const curve = maxCurvatureAhead(geometry, index, 46);
  // Nerve scales the corner-speed budget: a late braker's budget is bigger,
  // a cautious driver's smaller — same grip model, different courage.
  const targetSpeed = Math.max(105, Math.min(400, Math.sqrt(GRIP_BUDGET * nerve / Math.max(curve, 0.01))));
  const speed = forwardSpeed(car);
  let throttle = 1;
  if (speed > targetSpeed * 1.14) throttle = -0.85;
  else if (speed > targetSpeed) throttle = 0.05;
  if (carAheadGap < 64) throttle = Math.min(throttle, 0.1);
  if (carAheadGap < 40 && speed > 120) throttle = -0.6;
  const drift = curve > 0.16 && speed > targetSpeed * 0.92 && throttle > 0;

  // Boost on straights when the capacitor is healthy. Greed sets both the
  // meter threshold (a greedy driver fires at ~35%, a patient one waits
  // for ~55%) and how soon it may fire again.
  let boost = false;
  if (driver.boostCooldown > 0) driver.boostCooldown -= dt;
  if (curve < 0.03 && car.boostMeter > 62 - greed * 30 && driver.boostCooldown <= 0) {
    boost = true;
    driver.boostCooldown = 6.5 - greed * 3;
  }
  // Swagger also sets how fast the lane wanders across the road.
  driver.lanePhase += dt * driver.laneSpeed * swagger;
  return { throttle, steer, drift, boost };
}

/** The lap fraction a driver has reached, from their nearest centreline index. */
export function driverFraction(geometry, nearestIndex) {
  return fractionOfIndex(geometry, nearestIndex);
}
