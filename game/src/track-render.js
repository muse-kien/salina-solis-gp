// Track rendering. The static world — salt crust, brine terraces, mesa
// shadows, the asphalt ribbon with its rubbered groove, apex kerbs, grid
// slots, braking boards, pit apron and heliostat arrays — is baked once per
// circuit onto an offscreen canvas. Each frame then blits the camera slice
// and draws the dynamic layers: skid marks, animated boost chevrons, cars,
// floating tags and callouts, and finally the start/finish gantry arch above
// the cars so racers visibly pass underneath it.

import {
  ASPHALT, BARRIER, BOOST_GOLD, BRINE_SHALLOW, HEADLIGHT, KERB_IVORY, KERB_RED,
  MESA_SHADOW, NIGHT_GROUND, NIGHT_OVERLAY, RACING_GROOVE, SALT_CRUST, SALT_DIKE, SUN_SHADOW,
} from './palette.js';
import { createSeededRandom } from './random.js';
import { pointAtDistance, pointAtFraction } from './track-geometry.js';
import { CAR_LENGTH, CAR_WIDTH } from './physics.js';

const WORLD_PAD = 660;

/** Stroke the closed centreline as one path with the given width. */
function strokeLoop(ctx, geometry, width, style) {
  const pts = geometry.points;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Draw one brine pond: a stepped terrace polygon in two shades. */
function drawPond(ctx, cx, cy, radius, color, random) {
  const corners = 7;
  const outer = [];
  for (let i = 0; i < corners; i += 1) {
    const a = (i / corners) * Math.PI * 2;
    const r = radius * (0.78 + random() * 0.4);
    outer.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.74]);
  }
  ctx.fillStyle = SALT_DIKE;
  ctx.beginPath();
  outer.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  outer.forEach(([x, y], i) => {
    const sx = cx + (x - cx) * 0.86;
    const sy = cy + (y - cy) * 0.86;
    return i === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy);
  });
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = BRINE_SHALLOW;
  ctx.lineWidth = 3;
  ctx.beginPath();
  outer.forEach(([x, y], i) => {
    const sx = cx + (x - cx) * 0.7;
    const sy = cy + (y - cy) * 0.7;
    return i === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy);
  });
  ctx.closePath();
  ctx.stroke();
}

/** Draw a hexagonal heliostat mirror cluster on a salt island. */
function drawHeliostatCluster(ctx, cx, cy, random) {
  ctx.fillStyle = SALT_DIKE;
  ctx.beginPath();
  ctx.arc(cx, cy, 64, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 9; i += 1) {
    const a = random() * Math.PI * 2;
    const d = random() * 44;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(random() * 0.8 - 0.4);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(-11, -8, 22, 16);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2;
    ctx.strokeRect(-11, -8, 22, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(-11, -8, 9, 16);
    ctx.restore();
  }
}

/** Draw the checkered start/finish deck across the road at fraction 0. */
function drawFinishDeck(ctx, geometry) {
  const spot = pointAtFraction(geometry, 0, 0);
  const half = geometry.circuit.roadWidth / 2;
  ctx.save();
  ctx.translate(spot.x, spot.y);
  ctx.rotate(spot.heading);
  const rows = 3;
  const cols = 8;
  const cellW = (half * 2) / cols;
  const cellH = 13;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#11151E' : '#F7F1E3';
      ctx.fillRect(-cellH * rows / 2 + r * cellH, -half + c * cellW, cellH, cellW);
    }
  }
  ctx.restore();
}

/** Painted starting grid slots P1..P8 behind the finish line. */
function drawGridSlots(ctx, geometry) {
  const half = geometry.circuit.roadWidth;
  ctx.save();
  ctx.fillStyle = KERB_IVORY;
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let slot = 0; slot < 8; slot += 1) {
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const back = 26 + row * 52;
    // Arc-length placement, matching makeRacer: the painted slot must sit
    // exactly where the car is placed (index-fraction placement squeezed
    // the rows together on the short closing segment).
    const spot = pointAtDistance(geometry, geometry.length - back, side * half * 0.21);
    ctx.save();
    ctx.translate(spot.x, spot.y);
    ctx.rotate(spot.heading);
    ctx.strokeStyle = 'rgba(247, 241, 227, 0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(-26, -15, 52, 30);
    ctx.fillText(`P${slot + 1}`, 0, -22);
    ctx.restore();
  }
  ctx.restore();
}

/** White braking distance boards (150 / 100 / 50) before the two hardest corners. */
function drawBrakingBoards(ctx, geometry) {
  let hardest = [];
  for (let i = 0; i < geometry.count; i += 12) hardest.push({ i, c: geometry.curvature[i] });
  hardest.sort((a, b) => b.c - a.c);
  const chosen = [];
  for (const h of hardest) {
    if (chosen.every((o) => Math.abs(o.i - h.i) > 90)) chosen.push(h);
    if (chosen.length === 2) break;
  }
  ctx.save();
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const corner of chosen) {
    for (let k = 0; k < 3; k += 1) {
      const backIndex = (corner.i - (k + 1) * 16 + geometry.count) % geometry.count;
      const p = geometry.points[backIndex];
      const heading = geometry.headings[backIndex];
      const side = geometry.curvature[backIndex] > 0 ? 1 : 1;
      const x = p[0] + Math.cos(heading + Math.PI / 2) * side * (geometry.circuit.roadWidth / 2 + 26);
      const y = p[1] + Math.sin(heading + Math.PI / 2) * side * (geometry.circuit.roadWidth / 2 + 26);
      ctx.fillStyle = '#F7F1E3';
      ctx.fillRect(x - 17, y - 13, 34, 26);
      ctx.fillStyle = '#11151E';
      ctx.fillText(String(150 - k * 50), x, y + 7);
    }
  }
  ctx.restore();
}

/** Pit lane with four solar recharge bays and the race-control tower. */
function drawPitLane(ctx, geometry) {
  const half = geometry.circuit.roadWidth / 2;
  ctx.save();
  for (let bay = 0; bay < 4; bay += 1) {
    const fraction = 0.965 - bay * 0.016;
    const spot = pointAtFraction(geometry, fraction, half + 34);
    ctx.save();
    ctx.translate(spot.x, spot.y);
    ctx.rotate(spot.heading);
    ctx.fillStyle = '#39424F';
    ctx.fillRect(-30, -17, 60, 34);
    ctx.strokeStyle = BOOST_GOLD;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(-30, -17, 60, 34);
    ctx.setLineDash([]);
    ctx.fillStyle = BOOST_GOLD;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SOLAR', 0, 5);
    ctx.restore();
  }
  const tower = pointAtFraction(geometry, 0.9, half + 130);
  ctx.fillStyle = '#0F131C';
  ctx.beginPath();
  ctx.arc(tower.x, tower.y, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = BARRIER;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#F7F1E3';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TOWER', tower.x, tower.y - 2);
  ctx.fillText('01', tower.x, tower.y + 12);
  ctx.restore();
}

/** The main grandstand opposite the finish line: terraced seats, a seeded crowd and a roof banner. */
function drawGrandstand(ctx, geometry, random) {
  const half = geometry.circuit.roadWidth / 2;
  const spot = pointAtFraction(geometry, 0.035, half + 138);
  ctx.save();
  ctx.translate(spot.x, spot.y);
  ctx.rotate(spot.heading);
  // Terrace block and seat rows.
  ctx.fillStyle = '#39424F';
  ctx.fillRect(-95, -34, 190, 68);
  const seatColors = ['#E6482E', '#F7F1E3', '#2563EB', '#FFB703', '#1CA7A1'];
  for (let row = 0; row < 5; row += 1) {
    ctx.fillStyle = row % 2 === 0 ? '#2A3140' : '#323B4B';
    ctx.fillRect(-90 + row * 3, -28 + row * 12, 180 - row * 6, 10);
  }
  // The crowd: seeded dots in livery colours, denser in the middle rows.
  for (let i = 0; i < 240; i += 1) {
    const row = Math.floor(random() * 5);
    const x = -86 + row * 3 + random() * (172 - row * 6);
    const y = -26 + row * 12 + random() * 8;
    ctx.fillStyle = seatColors[Math.floor(random() * seatColors.length)];
    ctx.beginPath();
    ctx.arc(x, y, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  // Roof on four posts, with the championship banner.
  ctx.fillStyle = '#11151E';
  for (const px of [-88, -30, 30, 88]) ctx.fillRect(px - 2, -52, 4, 20);
  ctx.fillStyle = '#0F131C';
  ctx.fillRect(-100, -64, 200, 13);
  ctx.fillStyle = BOOST_GOLD;
  ctx.font = '700 10.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SALINA SOLIS GRAND PRIX', 0, -54);
  ctx.restore();
}

/** A photovoltaic farm on a salt dike: rows of tilted dark panels with a sun glint. */
function drawSolarFarm(ctx, geometry, random) {
  const half = geometry.circuit.roadWidth / 2;
  const spot = pointAtFraction(geometry, 0.45, -(half + 205));
  ctx.save();
  ctx.translate(spot.x, spot.y);
  ctx.rotate(spot.heading);
  ctx.fillStyle = SALT_DIKE;
  ctx.beginPath();
  ctx.ellipse(0, 0, 150, 92, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 6; col += 1) {
      const x = -118 + col * 47;
      const y = -52 + row * 48;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.16);
      ctx.fillStyle = '#16283F';
      ctx.fillRect(-19, -13, 38, 26);
      ctx.strokeStyle = '#3D5A80';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-19, -13, 38, 26);
      ctx.fillStyle = 'rgba(190, 225, 255, 0.5)';
      ctx.fillRect(-19, -13, 12 + random() * 8, 26);
      ctx.restore();
    }
  }
  ctx.restore();
}

/**
 * Bake the static world for a circuit onto an offscreen canvas sized to the
 * track bounds plus padding. Returns the canvas, its world offset, and the
 * animated-scenery spots (turbine hubs, flag poles) for the dynamic layer.
 */
export function bakeTrackLayer(geometry, seed) {
  const { bounds } = geometry;
  const width = Math.ceil(bounds.maxX - bounds.minX + WORLD_PAD * 2);
  const height = Math.ceil(bounds.maxY - bounds.minY + WORLD_PAD * 2);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const ox = WORLD_PAD - bounds.minX;
  const oy = WORLD_PAD - bounds.minY;
  ctx.translate(ox, oy);
  const random = createSeededRandom(seed * 31 + 7);
  const circuit = geometry.circuit;

  // Salt crust base and scattered dry patches.
  ctx.fillStyle = circuit.night ? NIGHT_GROUND : SALT_CRUST;
  ctx.fillRect(bounds.minX - WORLD_PAD, bounds.minY - WORLD_PAD, width, height);
  ctx.fillStyle = 'rgba(217, 199, 176, 0.5)';
  for (let i = 0; i < 40; i += 1) {
    const x = bounds.minX - WORLD_PAD + random() * (bounds.maxX - bounds.minX + WORLD_PAD * 2);
    const y = bounds.minY - WORLD_PAD + random() * (bounds.maxY - bounds.minY + WORLD_PAD * 2);
    ctx.beginPath();
    ctx.ellipse(x, y, 40 + random() * 90, 24 + random() * 50, random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Brine ponds ringed around and inside the circuit.
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  const pondSpots = [
    [cx, cy, 300], [bounds.minX - 60, bounds.minY - 40, 250], [bounds.maxX + 40, bounds.minY - 20, 270],
    [bounds.minX - 40, bounds.maxY + 30, 260], [bounds.maxX + 60, bounds.maxY + 40, 290],
    [cx - 420, cy + 260, 170], [cx + 430, cy - 250, 180],
  ];
  pondSpots.forEach(([x, y, r], i) => drawPond(ctx, x, y, r, circuit.biome[i % circuit.biome.length], random));

  // Mesa buttes in one corner of the world.
  ctx.fillStyle = MESA_SHADOW;
  ctx.beginPath();
  ctx.ellipse(bounds.maxX + 90, bounds.minY - 60, 190, 90, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#B85D3B';
  ctx.beginPath();
  ctx.ellipse(bounds.maxX + 70, bounds.minY - 80, 170, 78, 0.4, 0, Math.PI * 2);
  ctx.fill();

  // Heliostat clusters near two corners.
  const helioA = pointAtFraction(geometry, 0.27, circuit.roadWidth / 2 + 120);
  const helioB = pointAtFraction(geometry, 0.68, -(circuit.roadWidth / 2 + 130));
  drawHeliostatCluster(ctx, helioA.x, helioA.y, random);
  drawHeliostatCluster(ctx, helioB.x, helioB.y, random);

  // Night circuits: dim the terrain under a dusk overlay, then pin stars and
  // a low moon over it. The road, kerbs and markings are drawn after this,
  // so they stay bright against the darkened salt flats.
  if (circuit.night) {
    ctx.fillStyle = NIGHT_OVERLAY;
    ctx.fillRect(bounds.minX - WORLD_PAD, bounds.minY - WORLD_PAD, width, height);
    for (let i = 0; i < 110; i += 1) {
      const x = bounds.minX - WORLD_PAD + random() * (bounds.maxX - bounds.minX + WORLD_PAD * 2);
      const y = bounds.minY - WORLD_PAD + random() * (bounds.maxY - bounds.minY + WORLD_PAD * 2);
      ctx.fillStyle = `rgba(247, 241, 227, ${0.25 + random() * 0.6})`;
      const r = random() < 0.12 ? 2.4 : 1.2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // The moon sits low over the open salt south of the circuit, inside the
    // grid camera's frame and clear of the HUD: at the countdown zoom it
    // lands near screen (932, 647), between the minimap and the telemetry
    // cluster, so the night grid shot shows it with the stars.
    const moonX = bounds.minX + 376;
    const moonY = bounds.maxY + 245;
    ctx.fillStyle = 'rgba(247, 241, 227, 0.16)';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 64, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F7F1E3';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(203, 213, 225, 0.85)';
    ctx.beginPath();
    ctx.arc(moonX - 10, moonY - 6, 7, 0, Math.PI * 2);
    ctx.arc(moonX + 9, moonY + 10, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Viaduct shadow, barrier wall, kerbs, asphalt and racing groove.
  ctx.save();
  ctx.translate(26, 30);
  strokeLoop(ctx, geometry, circuit.roadWidth + 26, SUN_SHADOW);
  ctx.restore();
  strokeLoop(ctx, geometry, circuit.roadWidth + 22, BARRIER);
  // Apex kerbs: short alternating segments where curvature is high.
  const pts = geometry.points;
  for (let i = 0; i < geometry.count; i += 2) {
    if (geometry.curvature[i] < 0.045) continue;
    const a = pts[i];
    const b = pts[(i + 2) % geometry.count];
    // Turn direction decides which side wears the kerb.
    let delta = geometry.headings[(i + 1) % geometry.count] - geometry.headings[(i + geometry.count - 1) % geometry.count];
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    const sideSign = delta >= 0 ? 1 : -1;
    const heading = geometry.headings[i];
    const off = (circuit.roadWidth / 2 + 4) * sideSign;
    const ox2 = Math.cos(heading + Math.PI / 2) * off;
    const oy2 = Math.sin(heading + Math.PI / 2) * off;
    ctx.beginPath();
    ctx.moveTo(a[0] + ox2, a[1] + oy2);
    ctx.lineTo(b[0] + ox2, b[1] + oy2);
    ctx.lineWidth = 9;
    ctx.strokeStyle = Math.floor(i / 4) % 2 === 0 ? KERB_RED : KERB_IVORY;
    ctx.stroke();
  }
  strokeLoop(ctx, geometry, circuit.roadWidth, ASPHALT);
  strokeLoop(ctx, geometry, circuit.roadWidth * 0.52, RACING_GROOVE);
  // Centre dashes on the straights.
  ctx.save();
  ctx.setLineDash([26, 34]);
  strokeLoop(ctx, geometry, 3, 'rgba(247, 241, 227, 0.35)');
  ctx.restore();

  drawFinishDeck(ctx, geometry);
  drawGridSlots(ctx, geometry);
  drawBrakingBoards(ctx, geometry);
  drawPitLane(ctx, geometry);
  drawGrandstand(ctx, geometry, random);
  drawSolarFarm(ctx, geometry, random);

  // Animated scenery spots for the dynamic layer: three wind turbines on
  // the open salt and a run of flags along the start straight. Positions
  // are pure functions of the geometry, so every bake agrees.
  const scenery = [];
  const turbineSpots = [
    { fraction: 0.18, offset: circuit.roadWidth / 2 + 185 },
    { fraction: 0.55, offset: -(circuit.roadWidth / 2 + 205) },
    { fraction: 0.84, offset: circuit.roadWidth / 2 + 165 },
  ];
  turbineSpots.forEach((s, i) => {
    const spot = pointAtFraction(geometry, s.fraction, s.offset);
    scenery.push({ kind: 'turbine', x: spot.x, y: spot.y, phase: i * 2.1 });
  });
  for (let i = 0; i < 7; i += 1) {
    const side = i % 2 === 0 ? 1 : -1;
    const spot = pointAtFraction(geometry, 0.9 + i * 0.015, side * (circuit.roadWidth / 2 + 22));
    scenery.push({ kind: 'flag', x: spot.x, y: spot.y, heading: spot.heading, phase: i * 0.9, gold: i % 2 === 0 });
  }
  return { canvas, ox, oy, scenery };
}

/**
 * The animated scenery layer: wind-turbine rotors turning over the salt
 * and start-straight flags snapping in the desert wind. A pure function of
 * the race clock, so screenshot scenes stay deterministic.
 */
export function drawDynamicScenery(ctx, scenery, time, night) {
  if (!scenery) return;
  const steel = night ? '#5B6B82' : '#CBD5E1';
  const steelDark = night ? '#39445A' : '#94A3B8';
  ctx.save();
  for (const item of scenery) {
    if (item.kind === 'turbine') {
      // Mast (drawn leaning into its shadow) and a three-blade rotor.
      ctx.strokeStyle = steelDark;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(item.x + 5, item.y + 7);
      ctx.lineTo(item.x + 5, item.y - 78);
      ctx.stroke();
      ctx.strokeStyle = steel;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(item.x, item.y);
      ctx.lineTo(item.x, item.y - 84);
      ctx.stroke();
      ctx.save();
      ctx.translate(item.x, item.y - 84);
      ctx.rotate(time * 0.8 + item.phase);
      ctx.fillStyle = steel;
      for (let b = 0; b < 3; b += 1) {
        ctx.save();
        ctx.rotate((b / 3) * Math.PI * 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(44, -4.5);
        ctx.lineTo(44, 4.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      ctx.fillStyle = steelDark;
      ctx.beginPath();
      ctx.arc(item.x, item.y - 84, 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Flag pole with a cloth streaming back down the straight, waving.
      ctx.strokeStyle = steelDark;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(item.x, item.y);
      ctx.lineTo(item.x, item.y - 46);
      ctx.stroke();
      const bx = Math.cos(item.heading);
      const by = Math.sin(item.heading);
      const wave = Math.sin(time * 3.2 + item.phase) * 5;
      const wave2 = Math.sin(time * 3.2 + item.phase + 0.8) * 7;
      ctx.fillStyle = item.gold ? BOOST_GOLD : '#F7F1E3';
      if (night) ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.moveTo(item.x, item.y - 46);
      ctx.lineTo(item.x - bx * 17, item.y - 46 - by * 17 + wave);
      ctx.lineTo(item.x - bx * 32, item.y - 40 - by * 32 + wave2);
      ctx.lineTo(item.x - bx * 32, item.y - 28 - by * 32 + wave2);
      ctx.lineTo(item.x - bx * 17, item.y - 30 - by * 17 + wave);
      ctx.lineTo(item.x, item.y - 30);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

/** Animated golden chevrons on the inlaid solar boost strips. */
export function drawBoostStrips(ctx, geometry, time) {
  const length = geometry.length;
  ctx.save();
  for (const zone of geometry.circuit.boostZones) {
    const span = 90 / length;
    for (let k = 0; k < 4; k += 1) {
      const fraction = zone + (k / 4) * span + ((time * 0.012) % (span / 4));
      const spot = pointAtFraction(geometry, fraction % 1, 0);
      ctx.save();
      ctx.translate(spot.x, spot.y);
      ctx.rotate(spot.heading);
      ctx.fillStyle = BOOST_GOLD;
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(time * 5 + k * 1.7);
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-8, -17);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-8, 17);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Fading charcoal skid marks left by drifting cars. */
export function drawSkidMarks(ctx, racers) {
  ctx.save();
  ctx.fillStyle = '#101319';
  for (const racer of racers) {
    for (const mark of racer.skid) {
      ctx.globalAlpha = Math.min(0.5, mark.life / 5 * 0.5);
      ctx.save();
      ctx.translate(mark.x, mark.y);
      ctx.rotate(mark.heading);
      ctx.fillRect(-7, -CAR_WIDTH / 2 + 2, 14, 4);
      ctx.fillRect(-7, CAR_WIDTH / 2 - 6, 14, 4);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Headlight beams for night circuits: a pale cone ahead of every car. */
export function drawHeadlights(ctx, racers) {
  ctx.save();
  ctx.fillStyle = HEADLIGHT;
  for (const racer of racers) {
    const car = racer.car;
    const reach = 185;
    const spread = 52;
    const nx = Math.cos(car.heading);
    const ny = Math.sin(car.heading);
    const px = -ny;
    const py = nx;
    ctx.beginPath();
    ctx.moveTo(car.x + nx * 20 - px * 8, car.y + ny * 20 - py * 8);
    ctx.lineTo(car.x + nx * reach - px * spread, car.y + ny * reach - py * spread);
    ctx.lineTo(car.x + nx * reach + px * spread, car.y + ny * reach + py * spread);
    ctx.lineTo(car.x + nx * 20 + px * 8, car.y + ny * 20 + py * 8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** One top-down solar wedge racer: shadow, wheels, hull, stripe, canopy, number. */
export function drawCar(ctx, racer, isPlayer) {
  const car = racer.car;
  ctx.save();
  ctx.translate(car.x, car.y);
  // Ground shadow cast southeast by the high desert sun.
  ctx.save();
  ctx.translate(7, 9);
  ctx.rotate(car.heading);
  ctx.fillStyle = SUN_SHADOW;
  ctx.fillRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH);
  ctx.restore();
  ctx.rotate(car.heading + car.steer * 0.06);
  // Wheels (front pair visibly steered).
  ctx.fillStyle = '#0B0D12';
  const wheel = (x, y, steerAngle) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steerAngle);
    ctx.fillRect(-5, -3, 10, 6);
    ctx.restore();
  };
  wheel(14, -CAR_WIDTH / 2 + 1, car.steer * 0.42);
  wheel(14, CAR_WIDTH / 2 - 1, car.steer * 0.42);
  wheel(-15, -CAR_WIDTH / 2 + 1, 0);
  wheel(-15, CAR_WIDTH / 2 - 1, 0);
  // Wedge hull with a pointed nose.
  ctx.beginPath();
  ctx.moveTo(CAR_LENGTH / 2, 0);
  ctx.lineTo(CAR_LENGTH / 2 - 13, -CAR_WIDTH / 2 + 2);
  ctx.lineTo(-CAR_LENGTH / 2 + 4, -CAR_WIDTH / 2);
  ctx.lineTo(-CAR_LENGTH / 2, -CAR_WIDTH / 2 + 4);
  ctx.lineTo(-CAR_LENGTH / 2, CAR_WIDTH / 2 - 4);
  ctx.lineTo(-CAR_LENGTH / 2 + 4, CAR_WIDTH / 2);
  ctx.lineTo(CAR_LENGTH / 2 - 13, CAR_WIDTH / 2 - 2);
  ctx.closePath();
  ctx.fillStyle = racer.color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(10, 12, 18, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Sidepod intakes.
  ctx.fillStyle = 'rgba(10, 12, 18, 0.55)';
  ctx.fillRect(-6, -CAR_WIDTH / 2 + 1, 13, 4);
  ctx.fillRect(-6, CAR_WIDTH / 2 - 5, 13, 4);
  // Livery centre stripe.
  ctx.fillStyle = racer.stripe;
  ctx.fillRect(-CAR_LENGTH / 2 + 5, -3, CAR_LENGTH - 16, 6);
  // Canopy with a specular glint.
  ctx.beginPath();
  ctx.ellipse(-3, 0, 10, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#11151E';
  ctx.fill();
  ctx.fillStyle = 'rgba(190, 225, 255, 0.8)';
  ctx.fillRect(-9, -4, 8, 2.4);
  // Rear wing.
  ctx.fillStyle = '#11151E';
  ctx.fillRect(-CAR_LENGTH / 2 - 1, -CAR_WIDTH / 2 - 2, 5, CAR_WIDTH + 4);
  // Brake light bar.
  if (car.brakeLight) {
    ctx.fillStyle = '#FF2A1E';
    ctx.fillRect(-CAR_LENGTH / 2 - 3, -6, 3, 12);
  }
  // Roof number roundel.
  ctx.fillStyle = '#F7F1E3';
  ctx.beginPath();
  ctx.arc(9, 0, 7.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#11151E';
  ctx.font = '700 9.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(racer.number, 9, 0.5);
  if (isPlayer) {
    ctx.strokeStyle = '#FFB703';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -CAR_WIDTH / 2 - 13);
    ctx.lineTo(-6, -CAR_WIDTH / 2 - 22);
    ctx.lineTo(6, -CAR_WIDTH / 2 - 22);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

/** The overhead start/finish gantry, drawn above the cars. */
export function drawFinishGantry(ctx, geometry) {
  const spot = pointAtFraction(geometry, 0, 0);
  const half = geometry.circuit.roadWidth / 2 + 16;
  ctx.save();
  ctx.translate(spot.x, spot.y);
  ctx.rotate(spot.heading);
  // Lattice shadow cast across the asphalt.
  ctx.save();
  ctx.translate(20, 24);
  ctx.fillStyle = SUN_SHADOW;
  ctx.fillRect(-7, -half, 14, half * 2);
  ctx.restore();
  // Towers and truss.
  ctx.fillStyle = '#39424F';
  ctx.fillRect(-6, -half - 8, 12, 16);
  ctx.fillRect(-6, half - 8, 12, 16);
  ctx.fillStyle = '#0F131C';
  ctx.fillRect(-9, -half, 18, half * 2);
  ctx.strokeStyle = '#2E3748';
  ctx.lineWidth = 1;
  for (let y = -half + 12; y < half - 6; y += 16) {
    ctx.beginPath();
    ctx.moveTo(-9, y);
    ctx.lineTo(9, y + 10);
    ctx.stroke();
  }
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#F7F1E3';
  ctx.font = '700 12.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SALINA SOLIS // FINISH', 0, 4.5);
  ctx.restore();
  ctx.restore();
}

/** Compact floating name tag above a rival in close battle range. */
export function drawRivalTag(ctx, racer) {
  const car = racer.car;
  ctx.save();
  ctx.translate(car.x, car.y - 30);
  ctx.fillStyle = 'rgba(15, 19, 28, 0.82)';
  const label = `#${racer.number} ${racer.tag}`;
  ctx.font = '600 10.5px system-ui, sans-serif';
  const w = ctx.measureText(label).width + 12;
  ctx.fillRect(-w / 2, -9, w, 15);
  ctx.fillStyle = racer.color;
  ctx.fillRect(-w / 2, -9, 4, 15);
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.fillText(label, 2, 2.5);
  ctx.restore();
}

/** Floating world callouts (DRIFT +SOLAR, OVERTAKE!, ...) above the player. */
export function drawCallouts(ctx, callouts) {
  ctx.save();
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const callout of callouts) {
    ctx.globalAlpha = Math.min(1, callout.life);
    ctx.fillStyle = callout.color;
    ctx.strokeStyle = 'rgba(10, 12, 18, 0.7)';
    ctx.lineWidth = 3;
    ctx.strokeText(callout.text, callout.x, callout.y);
    ctx.fillText(callout.text, callout.x, callout.y);
  }
  ctx.restore();
}
