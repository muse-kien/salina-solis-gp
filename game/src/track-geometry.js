// Spline sampling for the circuits. A circuit's control points become a
// dense closed centreline (Catmull-Rom), and from that one polyline this
// module derives everything the game needs: cumulative lap length, the point
// and heading at any lap fraction, local curvature (for apex kerbs and AI
// braking), and the nearest centreline sample to any world position (for
// race progress, position ranking and off-track checks).

const SAMPLES_PER_SEGMENT = 24;

/** One Catmull-Rom interpolation between p1 and p2, guided by p0 and p3. */
function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/**
 * Build the full geometry record for a circuit definition: sampled points,
 * per-sample heading and curvature, cumulative distances and total length.
 */
export function buildTrackGeometry(circuit) {
  const control = circuit.points;
  const count = control.length;
  const points = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = control[(i + count - 1) % count];
    const p1 = control[i];
    const p2 = control[(i + 1) % count];
    const p3 = control[(i + 2) % count];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      points.push(catmullRomPoint(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  const total = points.length;
  const headings = new Array(total);
  const distances = new Array(total);
  let length = 0;
  for (let i = 0; i < total; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % total];
    headings[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    distances[i] = length;
    length += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const curvature = new Array(total);
  for (let i = 0; i < total; i += 1) {
    let delta = headings[(i + 1) % total] - headings[(i + total - 1) % total];
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    curvature[i] = Math.abs(delta);
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p[0] < minX) minX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] > maxY) maxY = p[1];
  }
  return {
    circuit,
    points,
    headings,
    distances,
    curvature,
    length,
    count: total,
    bounds: { minX, minY, maxX, maxY },
  };
}

/** The centreline sample index nearest to a lap fraction in [0, 1). */
export function sampleIndexAtFraction(geometry, fraction) {
  const wrapped = ((fraction % 1) + 1) % 1;
  return Math.floor(wrapped * geometry.count) % geometry.count;
}

/** World position and heading at a lap fraction, offset sideways by `lateral` world units. */
export function pointAtFraction(geometry, fraction, lateral = 0) {
  const index = sampleIndexAtFraction(geometry, fraction);
  const p = geometry.points[index];
  const heading = geometry.headings[index];
  return {
    x: p[0] + Math.cos(heading + Math.PI / 2) * lateral,
    y: p[1] + Math.sin(heading + Math.PI / 2) * lateral,
    heading,
    index,
  };
}

/**
 * Find the centreline sample nearest to a world position. Returns the sample
 * index, the signed sideways distance from the centreline (negative = left
 * of the direction of travel) and the distance itself.
 */
export function nearestOnTrack(geometry, x, y) {
  let bestIndex = 0;
  let bestDistSq = Infinity;
  for (let i = 0; i < geometry.count; i += 1) {
    const p = geometry.points[i];
    const dx = x - p[0];
    const dy = y - p[1];
    const d = dx * dx + dy * dy;
    if (d < bestDistSq) {
      bestDistSq = d;
      bestIndex = i;
    }
  }
  const p = geometry.points[bestIndex];
  const heading = geometry.headings[bestIndex];
  const sideX = Math.cos(heading + Math.PI / 2);
  const sideY = Math.sin(heading + Math.PI / 2);
  const lateral = (x - p[0]) * sideX + (y - p[1]) * sideY;
  return { index: bestIndex, lateral, distance: Math.sqrt(bestDistSq), heading };
}

/** Lap fraction [0, 1) of a centreline sample index. */
export function fractionOfIndex(geometry, index) {
  return geometry.distances[index] / geometry.length;
}

/**
 * The centreline sample at (or just before) an arc-length distance along
 * the lap. Unlike sampleIndexAtFraction this is true arc length: the
 * samples are evenly spaced per spline segment, not per metre, so an
 * index fraction and an arc-length fraction disagree by up to ~8% of a
 * lap on these circuits. Anything placed by metres (grid rows, reset
 * spots) must go through here, never through pointAtFraction.
 */
export function indexAtDistance(geometry, distance) {
  const length = geometry.length;
  const d = ((distance % length) + length) % length;
  let lo = 0;
  let hi = geometry.count - 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi + 1) / 2);
    if (geometry.distances[mid] <= d) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** World position and heading at an arc-length distance, offset sideways. */
export function pointAtDistance(geometry, distance, lateral = 0) {
  const index = indexAtDistance(geometry, distance);
  const p = geometry.points[index];
  const heading = geometry.headings[index];
  return {
    x: p[0] + Math.cos(heading + Math.PI / 2) * lateral,
    y: p[1] + Math.sin(heading + Math.PI / 2) * lateral,
    heading,
    index,
  };
}

/** The sharpest curvature within `lookAhead` samples after `index` (AI braking). */
export function maxCurvatureAhead(geometry, index, lookAhead) {
  let peak = 0;
  for (let k = 0; k < lookAhead; k += 4) {
    const c = geometry.curvature[(index + k) % geometry.count];
    if (c > peak) peak = c;
  }
  return peak;
}
