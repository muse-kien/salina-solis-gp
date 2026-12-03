// Arcade car physics for the solar wedge racers: velocity along the heading,
// bicycle-style steering that scales with speed, a drift mode that trades
// grip for rotation and Solar charge, off-track salt drag, and soft barrier
// collision that pushes a car back onto the asphalt with a speed penalty.
// Everything is a fixed-step function of the car record and its input, so a
// race replays identically from the same seed and inputs.

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 22;
const ACCELERATION = 300;
const BOOST_ACCELERATION = 260;
const BRAKE_DECELERATION = 520;
const REVERSE_MAX = 90;
const ROLLING_DRAG = 0.55;
const OFFTRACK_DRAG = 2.4;
const STEER_RATE = 2.55;
const GRIP_LATERAL = 9.5;

/** A fresh car record at a world position, facing `heading`. */
export function createCar(x, y, heading, spec) {
  return {
    x, y, heading,
    vx: 0, vy: 0,
    speed: 0,
    steer: 0,
    drifting: false,
    slip: 0,
    boostMeter: 25,
    boostActive: 0,
    offTrack: false,
    brakeLight: false,
    spec,
  };
}

/** Forward speed of a car in world units per second (signed). */
export function forwardSpeed(car) {
  return car.vx * Math.cos(car.heading) + car.vy * Math.sin(car.heading);
}

/**
 * Advance one car by `dt` seconds. `input` is {throttle -1..1, steer -1..1,
 * drift, boost}; `surface` is {onTrack, halfWidth} from the race's track
 * query; `tuning` carries the chassis multipliers (topSpeed, grip, boost).
 * Returns events the caller turns into sound and particles.
 */
export function stepCar(car, input, dt, surface, tuning) {
  const events = { wallHit: 0, driftAmount: 0 };
  const topSpeed = 342 * tuning.topSpeed * (car.boostActive > 0 ? 1.22 : 1);
  const before = forwardSpeed(car);

  // Engine, brake and boost along the heading.
  let accel = 0;
  if (input.throttle > 0) accel = ACCELERATION * input.throttle;
  else if (input.throttle < 0) accel = before > 12 ? -BRAKE_DECELERATION : ACCELERATION * input.throttle * 0.6;
  if (car.boostActive > 0) accel += BOOST_ACCELERATION;
  car.vx += Math.cos(car.heading) * accel * dt;
  car.vy += Math.sin(car.heading) * accel * dt;

  // Drag: rolling resistance everywhere, heavy salt drag off the asphalt.
  const drag = surface.onTrack ? ROLLING_DRAG : OFFTRACK_DRAG;
  const keep = Math.max(0, 1 - drag * dt * 0.36);
  car.vx *= keep;
  car.vy *= keep;

  // Steering: sharper at low speed, drift loosens the rear for rotation.
  car.drifting = Boolean(input.drift) && before > 90;
  const steerAuthority = STEER_RATE * (car.drifting ? 1.45 : 1) * tuning.grip;
  const speedFactor = Math.min(1, Math.abs(before) / 130 + 0.18);
  car.steer = input.steer;
  car.heading += input.steer * steerAuthority * speedFactor * dt * (before < -1 ? -1 : 1);

  // Grip: bleed velocity sideways to the heading; drifting keeps more slide.
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const fwd = car.vx * fx + car.vy * fy;
  let latX = car.vx - fx * fwd;
  let latY = car.vy - fy * fwd;
  const grip = (car.drifting ? GRIP_LATERAL * 0.32 : GRIP_LATERAL) * tuning.grip;
  const bleed = Math.min(1, grip * dt);
  latX *= 1 - bleed;
  latY *= 1 - bleed;
  car.vx = fx * fwd + latX;
  car.vy = fy * fwd + latY;
  car.slip = Math.hypot(latX, latY);

  // Cap at the chassis top speed.
  const speedNow = Math.hypot(car.vx, car.vy);
  if (speedNow > topSpeed) {
    car.vx *= topSpeed / speedNow;
    car.vy *= topSpeed / speedNow;
  }
  // Reverse speed cap: scale BOTH velocity components. The old code
  // scaled only vx, so heading north/south the car reversed at full top
  // speed instead of REVERSE_MAX.
  if (input.throttle < 0) {
    const fwdNow = car.vx * fx + car.vy * fy;
    if (fwdNow < -REVERSE_MAX) {
      const k = REVERSE_MAX / -fwdNow;
      car.vx *= k;
      car.vy *= k;
    }
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.abs(forwardSpeed(car));
  car.brakeLight = input.throttle < 0 && before > 12;
  car.offTrack = !surface.onTrack;
  if (car.drifting) events.driftAmount = Math.min(1, car.slip / 90);
  if (car.boostActive > 0) car.boostActive = Math.max(0, car.boostActive - dt);
  return events;
}

/**
 * Keep a car inside the barrier: if its centre passes the wall line, project
 * it back to the wall, remove the outward velocity and report the impact.
 */
export function collideWithBarrier(car, nearest, halfWidth) {
  const limit = halfWidth - 8;
  if (Math.abs(nearest.lateral) <= limit) return 0;
  const heading = nearest.heading;
  const sideX = Math.cos(heading + Math.PI / 2);
  const sideY = Math.sin(heading + Math.PI / 2);
  const sign = nearest.lateral > 0 ? 1 : -1;
  const excess = Math.abs(nearest.lateral) - limit;
  car.x -= sideX * sign * excess;
  car.y -= sideY * sign * excess;
  const outward = car.vx * sideX * sign + car.vy * sideY * sign;
  if (outward > 0) {
    car.vx -= sideX * sign * outward * 1.4;
    car.vy -= sideY * sign * outward * 1.4;
    car.vx *= 0.82;
    car.vy *= 0.82;
    return outward;
  }
  return 0;
}

/** Simple circle collision between two cars: separate them and share speed. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = 34;
  if (dist === 0 || dist >= minDist) return 0;
  const nx = dx / dist;
  const ny = dy / dist;
  const push = (minDist - dist) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    a.vx += nx * rel * 0.5;
    a.vy += ny * rel * 0.5;
    b.vx -= nx * rel * 0.5;
    b.vy -= ny * rel * 0.5;
    return -rel;
  }
  return 0;
}

/** Display speed in km/h for the telemetry readout. */
export function speedKmh(car) {
  return Math.round(car.speed * 0.78);
}

/** Simulated gear 1..6 from forward speed, for the HUD gear box. */
export function gearForSpeed(car) {
  const fwd = Math.abs(forwardSpeed(car));
  return Math.max(1, Math.min(6, 1 + Math.floor(fwd / 62)));
}

/** Tachometer value 0..9000 rpm from speed within the current gear band. */
export function rpmForSpeed(car) {
  const fwd = Math.abs(forwardSpeed(car));
  // Band within the CURRENT gear: (fwd % 62) wrapped to zero above
  // 6 * 62 = 372 units/s, collapsing the tach to ~1800 rpm mid-boost
  // (boosted top speed is ~410-500 units/s).
  const gear = gearForSpeed(car);
  const band = Math.min(1, Math.max(0, (fwd - (gear - 1) * 62) / 62));
  return Math.round(1800 + band * 6600 + (car.boostActive > 0 ? 500 : 0));
}
