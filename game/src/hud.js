// Broadcast HUD for Salina Solis GP: Swiss TV-style telemetry pinned to the
// viewport edges — position badge and standings tower top-left, lap and
// sector header top-center, Solar Credits top-right, full-circuit minimap
// bottom-left, and the RPM / speed / gear / Solar Boost cluster bottom-right.
// Everything is drawn from the race record each frame with tabular numerals.

import {
  BOOST_GOLD, HUD_ALERT, HUD_BORDER, HUD_GOOD, HUD_MUTED, HUD_SURFACE, HUD_TEXT,
} from './palette.js';
import { createSeededRandom } from './random.js';
import { classification, formatRaceTime, gapToAhead, ordinal, totalCredits } from './race.js';
import { gearForSpeed, rpmForSpeed, speedKmh } from './physics.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING } from './race.js';

const DISPLAY_FONT = "'Bahnschrift', 'Arial Narrow', 'Impact', system-ui, sans-serif";
const MONO_FONT = "'JetBrains Mono', 'SF Mono', 'Consolas', monospace";

/** A dark telemetry card with a crisp 1px hairline border. */
export function hudCard(ctx, x, y, w, h) {
  ctx.fillStyle = HUD_SURFACE;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = HUD_BORDER;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

/** Small uppercase micro-label in the muted slate tone. */
function microLabel(ctx, text, x, y, align = 'left') {
  ctx.fillStyle = HUD_MUTED;
  ctx.font = "600 10px system-ui, sans-serif";
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

/** Oversized angled position badge plus the live standings tower. */
function drawStandings(ctx, race) {
  const player = race.player;
  hudCard(ctx, 14, 14, 196, 168);
  ctx.save();
  ctx.translate(30, 58);
  ctx.transform(1, 0, -0.1, 1, 0, 0);
  ctx.fillStyle = HUD_TEXT;
  ctx.font = `700 44px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  const ordLabel = ordinal(player.position);
  ctx.fillText(ordLabel, 0, 0);
  const ordW = ctx.measureText(ordLabel).width;
  ctx.fillStyle = HUD_MUTED;
  ctx.font = `700 19px ${DISPLAY_FONT}`;
  ctx.fillText('/ 8', ordW + 8, 0);
  ctx.restore();
  microLabel(ctx, 'POSITION', 24, 26);
  const rows = classification(race).slice(0, 5);
  ctx.font = `600 12.5px ${MONO_FONT}`;
  rows.forEach((racer, i) => {
    const y = 88 + i * 19;
    if (racer.isPlayer) {
      ctx.fillStyle = 'rgba(255, 77, 46, 0.28)';
      ctx.fillRect(20, y - 12, 184, 16);
    }
    ctx.fillStyle = racer.color;
    ctx.fillRect(24, y - 10, 9, 9);
    ctx.fillStyle = HUD_TEXT;
    ctx.textAlign = 'left';
    const tagLabel = `${racer.position} ${racer.tag}`;
    ctx.fillText(tagLabel, 40, y);
    // Trend arrow: places gained (green ▲) or lost (red ▼) over the last
    // trend snapshot (~1 s), so the tower tells the race's story at a glance.
    if (racer.trend) {
      const tagW = ctx.measureText(tagLabel).width;
      ctx.fillStyle = racer.trend > 0 ? HUD_GOOD : HUD_ALERT;
      ctx.fillText(racer.trend > 0 ? '▲' : '▼', 44 + tagW, y);
    }
    ctx.fillStyle = HUD_MUTED;
    ctx.textAlign = 'right';
    const gap = racer.position === 1 ? 'LEADER' : `+${gapToAhead(race, racer).toFixed(2)}s`;
    ctx.fillText(racer.finished ? formatRaceTime(racer.finishTime) : gap, 200, y);
  });
}

/** Top-center lap counter, current/best lap times and sector split pill. */
function drawLapHeader(ctx, race, viewW) {
  const player = race.player;
  const lapShown = Math.min(Math.max(player.lap, 1), race.circuit.laps);
  hudCard(ctx, viewW / 2 - 172, 14, 344, 52);
  ctx.textAlign = 'center';
  const finalLap = player.lap === race.circuit.laps && race.phase !== PHASE_FINISHED;
  ctx.fillStyle = finalLap ? HUD_ALERT : HUD_TEXT;
  ctx.font = `700 24px ${DISPLAY_FONT}`;
  ctx.fillText(finalLap ? 'FINAL LAP' : `LAP ${lapShown} / ${race.circuit.laps}`, viewW / 2 - 84, 49);
  ctx.fillStyle = HUD_TEXT;
  ctx.font = `600 14px ${MONO_FONT}`;
  ctx.fillText(`CUR ${formatRaceTime(player.currentLap)}`, viewW / 2 + 62, 40);
  ctx.fillStyle = HUD_MUTED;
  ctx.font = `600 11.5px ${MONO_FONT}`;
  ctx.fillText(`BEST ${formatRaceTime(player.bestLap)}`, viewW / 2 + 62, 58);
  if (player.lastSectorDelta !== 0 && race.phase === PHASE_RACING) {
    const good = player.lastSectorDelta < 0;
    ctx.fillStyle = good ? HUD_GOOD : BOOST_GOLD;
    const label = `S${player.lastSector + 1} ${player.lastSectorDelta > 0 ? '+' : ''}${player.lastSectorDelta.toFixed(2)}s`;
    ctx.font = `700 12px ${MONO_FONT}`;
    const w = ctx.measureText(label).width + 18;
    ctx.fillRect(viewW / 2 - w / 2, 72, w, 20);
    ctx.fillStyle = '#11151E';
    ctx.fillText(label, viewW / 2, 86);
  }
}

/** Top-right utility strip: live credits earned and the sound state. */
function drawUtilityStrip(ctx, race, viewW, soundOn) {
  hudCard(ctx, viewW - 196, 14, 182, 36);
  ctx.fillStyle = BOOST_GOLD;
  ctx.font = `700 15px ${MONO_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`+${totalCredits(race)} SC`, viewW - 184, 38);
  ctx.fillStyle = HUD_MUTED;
  ctx.font = "600 10.5px system-ui, sans-serif";
  ctx.textAlign = 'right';
  ctx.fillText(soundOn ? '[M] SOUND ON' : '[M] MUTED', viewW - 26, 38);
}

/** Full-circuit minimap: track silhouette, boost ticks, finish tick, pack dots. */
export function drawMinimap(ctx, race, x, y, w, h) {
  hudCard(ctx, x, y, w, h);
  const geometry = race.geometry;
  const { bounds } = geometry;
  const pad = 12;
  const scale = Math.min((w - pad * 2) / (bounds.maxX - bounds.minX), (h - pad * 2 - 12) / (bounds.maxY - bounds.minY));
  const ox = x + pad + (w - pad * 2 - (bounds.maxX - bounds.minX) * scale) / 2;
  const oy = y + pad + 12;
  const toMap = (px, py) => [ox + (px - bounds.minX) * scale, oy + (py - bounds.minY) * scale];
  microLabel(ctx, `MINIMAP — ${race.circuit.short}`, x + 10, y + 15);
  // Track ribbon.
  ctx.beginPath();
  geometry.points.forEach((p, i) => {
    const [mx, my] = toMap(p[0], p[1]);
    return i === 0 ? ctx.moveTo(mx, my) : ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.strokeStyle = '#3A4356';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#8E9BB3';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // The player's current sector lit in gold over the ribbon.
  const sector = race.player.sector ?? 0;
  const segFrom = Math.floor((sector / 3) * geometry.count);
  const segTo = Math.floor(((sector + 1) / 3) * geometry.count);
  ctx.beginPath();
  for (let i = segFrom; i <= segTo; i += 1) {
    const [mx, my] = toMap(geometry.points[i % geometry.count][0], geometry.points[i % geometry.count][1]);
    if (i === segFrom) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  }
  ctx.strokeStyle = BOOST_GOLD;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // Boost strips in gold.
  ctx.fillStyle = BOOST_GOLD;
  for (const zone of race.circuit.boostZones) {
    const idx = Math.floor(zone * geometry.count) % geometry.count;
    const [mx, my] = toMap(geometry.points[idx][0], geometry.points[idx][1]);
    ctx.fillRect(mx - 2.5, my - 2.5, 5, 5);
  }
  // Checkered finish tick.
  const [fx, fy] = toMap(geometry.points[0][0], geometry.points[0][1]);
  ctx.fillStyle = '#F7F1E3';
  ctx.fillRect(fx - 3.5, fy - 3.5, 7, 7);
  ctx.strokeStyle = '#11151E';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(fx - 3.5, fy - 3.5, 7, 7);
  // Rival dots, then the larger player arrow. A rival inside striking
  // range (~75 world units) gets a pulsing alert ring, so a duel building
  // off-screen still reads on the minimap at a glance.
  const playerForBattle = race.player;
  let inBattle = false;
  for (const racer of race.racers) {
    if (racer.isPlayer) continue;
    const [mx, my] = toMap(racer.car.x, racer.car.y);
    ctx.fillStyle = racer.color;
    ctx.beginPath();
    ctx.arc(mx, my, 3.4, 0, Math.PI * 2);
    ctx.fill();
    const dist = Math.hypot(racer.car.x - playerForBattle.car.x, racer.car.y - playerForBattle.car.y);
    if (dist < 75) {
      inBattle = true;
      ctx.strokeStyle = HUD_ALERT;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(mx, my, 6.4 + Math.sin(race.time * 6) * 1.1, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const player = race.player;
  const [px, py] = toMap(player.car.x, player.car.y);
  if (inBattle) {
    ctx.strokeStyle = BOOST_GOLD;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(px, py, 8.6 + Math.sin(race.time * 6) * 1.1, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(player.car.heading);
  ctx.fillStyle = '#FF4D2E';
  ctx.strokeStyle = '#F7F1E3';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, -4.6);
  ctx.lineTo(-5, 4.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Bottom-right telemetry: RPM arc, digital speed, gear and Solar Boost bar. */
function drawTelemetryCluster(ctx, race, viewW, viewH) {
  const player = race.player;
  const car = player.car;
  const x = viewW - 252;
  const y = viewH - 128;
  hudCard(ctx, x, y, 238, 114);
  // Segmented RPM arc.
  const rpm = rpmForSpeed(car);
  const cx = x + 52;
  const cy = y + 62;
  for (let seg = 0; seg < 12; seg += 1) {
    const a = Math.PI * 0.8 + (seg / 12) * Math.PI * 1.4;
    const lit = rpm / 9000 * 12 > seg;
    ctx.strokeStyle = !lit ? '#2E3748' : seg > 9 ? HUD_ALERT : BOOST_GOLD;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, a, a + 0.13);
    ctx.stroke();
  }
  ctx.fillStyle = HUD_TEXT;
  ctx.font = `700 13px ${MONO_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText((rpm / 1000).toFixed(1), cx, cy + 5);
  microLabel(ctx, 'RPM x1000', cx, cy + 20, 'center');
  // Digital speed and gear.
  ctx.fillStyle = HUD_TEXT;
  ctx.font = `700 46px ${MONO_FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(String(speedKmh(car)), x + 196, y + 62);
  microLabel(ctx, 'KM/H', x + 196, y + 78, 'right');
  ctx.fillStyle = BOOST_GOLD;
  ctx.font = `700 15px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`G${gearForSpeed(car)}`, x + 102, y + 30);
  // Solar Boost meter.
  microLabel(ctx, 'SOLAR BOOST', x + 14, y + 96);
  ctx.fillStyle = '#232B3A';
  ctx.fillRect(x + 92, y + 86, 132, 11);
  ctx.fillStyle = car.boostActive > 0 ? '#FFE066' : BOOST_GOLD;
  ctx.fillRect(x + 92, y + 86, 132 * (car.boostMeter / 100), 11);
  ctx.strokeStyle = HUD_BORDER;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 92.5, y + 86.5, 131, 10);
  if (car.boostActive > 0) {
    ctx.fillStyle = '#FFE066';
    ctx.font = `700 11px ${DISPLAY_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('BOOST!', x + 102, y + 76);
  }
}

/** Draw the full racing HUD for the current race state. `champRound` is the
 * series round being raced (0 when not in championship mode). */
export function drawHud(ctx, race, viewW, viewH, soundOn, champRound = 0) {
  drawStandings(ctx, race);
  drawLapHeader(ctx, race, viewW);
  drawUtilityStrip(ctx, race, viewW, soundOn);
  if (champRound > 0) {
    // Series progress pill under the utility strip: the round in play.
    hudCard(ctx, viewW - 196, 56, 182, 24);
    ctx.fillStyle = BOOST_GOLD;
    ctx.font = `700 11px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`CHAMPIONSHIP · ROUND ${champRound}/5`, viewW - 105, 72);
  }
  drawMinimap(ctx, race, 14, viewH - 158, 208, 144);
  drawTelemetryCluster(ctx, race, viewW, viewH);
  if (race.player.car.offTrack && race.phase === PHASE_RACING) {
    ctx.fillStyle = HUD_ALERT;
    ctx.font = `700 15px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('OFF TRACK — SALT DRAG', viewW / 2, 116);
  }
}

// Fixed streak layout for the boost overlay, generated once from a seeded
// stream: angle and radius per streak, identical on every machine.
const BOOST_STREAKS = (() => {
  const random = createSeededRandom(20261203);
  const streaks = [];
  for (let i = 0; i < 30; i += 1) {
    streaks.push({ angle: random() * Math.PI * 2, radius: 0.32 + random() * 0.5, len: 26 + random() * 46, phase: random() });
  }
  return streaks;
})();

/**
 * Screen-space speed sensation: radial streaks streaming past the camera
 * and a warm gold edge glow. The streaks fade in with raw pace (from
 * ~215 KM/H, so a fast clean run already feels fast) and burn at full
 * strength while the player's Solar Boost fires; a soft vignette deepens
 * with the same intensity so speed reads at the frame edges too.
 * A pure function of the race state — no state, no host randomness.
 */
export function drawBoostFx(ctx, race, viewW, viewH) {
  const car = race.player.car;
  if (race.phase !== PHASE_RACING) return;
  const boosting = car.boostActive > 0;
  const kmh = speedKmh(car);
  // 0 below ~215 KM/H, ramping to 0.55 at full pace; boost pins it to 1.
  const intensity = boosting ? 1 : Math.max(0, Math.min(0.55, (kmh - 215) / 155));
  if (intensity <= 0) return;
  const cx = viewW / 2;
  const cy = viewH / 2;
  const maxR = Math.hypot(cx, cy);
  ctx.save();
  ctx.strokeStyle = '#FFE066';
  ctx.lineCap = 'round';
  for (const streak of BOOST_STREAKS) {
    // Each streak cycles outward; its phase offset keeps them desynced.
    const cycle = (race.time * 1.7 + streak.phase) % 1;
    const r = (streak.radius + cycle * 0.55) * maxR;
    const alpha = Math.sin(cycle * Math.PI) * 0.34 * intensity;
    if (alpha <= 0.02) continue;
    const dx = Math.cos(streak.angle);
    const dy = Math.sin(streak.angle);
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + dx * r, cy + dy * r);
    ctx.lineTo(cx + dx * (r + streak.len * (0.5 + cycle)), cy + dy * (r + streak.len * (0.5 + cycle)));
    ctx.stroke();
  }
  ctx.restore();
  // Speed vignette: the corners close in as pace builds (stronger on boost).
  ctx.save();
  const vignette = ctx.createRadialGradient(cx, cy, maxR * 0.52, cx, cy, maxR * 1.02);
  vignette.addColorStop(0, 'rgba(12, 9, 4, 0)');
  vignette.addColorStop(1, `rgba(12, 9, 4, ${(0.17 * intensity).toFixed(3)})`);
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.restore();
  if (!boosting) return;
  // Gold edge glow, layered strokes (no shadow blur) breathing with time.
  ctx.save();
  const pulse = 0.1 + 0.05 * Math.sin(race.time * 9);
  for (let i = 0; i < 3; i += 1) {
    ctx.strokeStyle = `rgba(255, 183, 3, ${pulse - i * 0.03})`;
    ctx.lineWidth = 5 + i * 7;
    ctx.strokeRect(0, 0, viewW, viewH);
  }
  ctx.restore();
}

/** The 5-pod start light bar for the countdown screen. */
export function drawCountdownLights(ctx, race, viewW) {
  const lit = race.phase === PHASE_COUNTDOWN
    ? Math.min(5, Math.floor((3.2 - race.countdown) / 3.2 * 5) + 1)
    : 5;
  const w = 300;
  const x = viewW / 2 - w / 2;
  hudCard(ctx, x, 86, w, 96);
  for (let i = 0; i < 5; i += 1) {
    const cx = x + 42 + i * 54;
    ctx.beginPath();
    ctx.arc(cx, 116, 15, 0, Math.PI * 2);
    ctx.fillStyle = race.phase !== PHASE_COUNTDOWN ? HUD_GOOD : i < lit ? '#E02424' : '#3A2027';
    ctx.fill();
    ctx.strokeStyle = HUD_BORDER;
    ctx.stroke();
  }
  ctx.fillStyle = HUD_TEXT;
  ctx.font = `700 15px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  if (race.phase !== PHASE_COUNTDOWN) {
    ctx.fillStyle = HUD_GOOD;
    ctx.font = `700 26px ${DISPLAY_FONT}`;
    ctx.fillText('GO!', viewW / 2, 152);
  } else {
    // The "· NIGHT" suffix only when the circuit name does not already say it.
    const nightSuffix = race.circuit.night && !race.circuit.name.toUpperCase().includes('NIGHT') ? ' · NIGHT' : '';
    ctx.fillText(`${race.circuit.name.toUpperCase()} · ${race.circuit.laps} LAPS · 8 RACERS${nightSuffix}`, viewW / 2, 152, w - 24);
    // First-seconds discoverability: the two hidden charge mechanics get
    // one quiet line inside the lights card while the player waits for GO.
    ctx.fillStyle = HUD_MUTED;
    ctx.font = `600 11px ${DISPLAY_FONT}`;
    ctx.fillText('SHIFT = DRIFT · SPACE = SOLAR BOOST', viewW / 2, 172, w - 24);
  }
}
