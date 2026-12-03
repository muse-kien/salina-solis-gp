// The non-racing screens: the title / garage / circuit-select menu and the
// post-race results broadcast card. Both are drawn on the canvas over the
// living track, and both register their clickable rectangles with the input
// system so mouse and keyboard drive the same actions.

import {
  BOOST_GOLD, HUD_ALERT, HUD_BORDER, HUD_GOOD, HUD_MUTED, HUD_TEXT, NIGHT_ACCENT,
  PLAYER_CARS, PLAYER_TAG,
} from './palette.js';
import { CIRCUITS } from './tracks.js';
import { buildTrackGeometry } from './track-geometry.js';
import { championshipStandings, classification, formatRaceTime, ordinal, totalCredits } from './race.js';
import { medalForPosition, upgradeCost } from './storage.js';
import { drawCar } from './track-render.js';
import { hudCard } from './hud.js';

const DISPLAY_FONT = "'Bahnschrift', 'Arial Narrow', 'Impact', system-ui, sans-serif";
const MONO_FONT = "'JetBrains Mono', 'SF Mono', 'Consolas', monospace";
const outlineCache = new Map();

/** Miniature circuit outline points for a menu track card, cached per id. */
function circuitOutline(circuit) {
  if (!outlineCache.has(circuit.id)) {
    const geometry = buildTrackGeometry(circuit);
    outlineCache.set(circuit.id, geometry);
  }
  return outlineCache.get(circuit.id);
}

/** Draw a circuit's outline fitted into a rectangle. */
function drawCircuitOutline(ctx, circuit, x, y, w, h, color) {
  const geometry = circuitOutline(circuit);
  const { bounds } = geometry;
  const scale = Math.min(w / (bounds.maxX - bounds.minX), h / (bounds.maxY - bounds.minY));
  ctx.save();
  ctx.beginPath();
  geometry.points.forEach((p, i) => {
    const mx = x + (p[0] - bounds.minX) * scale;
    const my = y + (p[1] - bounds.minY) * scale;
    return i === 0 ? ctx.moveTo(mx, my) : ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.stroke();
  const start = geometry.points[0];
  ctx.fillStyle = '#F7F1E3';
  ctx.fillRect(x + (start[0] - bounds.minX) * scale - 3, y + (start[1] - bounds.minY) * scale - 3, 6, 6);
  ctx.restore();
}

/** Five-segment upgrade pips, e.g. level 3 renders three filled blocks. */
function drawPips(ctx, x, y, level, color) {
  for (let i = 0; i < 5; i += 1) {
    ctx.fillStyle = i < level ? color : '#2A3242';
    ctx.fillRect(x + i * 17, y, 13, 10);
  }
}

/** A chunky call-to-action button; registers itself for mouse clicks. */
function drawButton(ctx, input, x, y, w, h, label, action, primary) {
  const hover = input.mouse.x >= x && input.mouse.x <= x + w && input.mouse.y >= y && input.mouse.y <= y + h;
  ctx.fillStyle = primary ? (hover ? '#FF6242' : '#FF4D2E') : 'rgba(21, 27, 40, 0.92)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = primary ? '#FF8A70' : HUD_BORDER;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = primary ? '#FFF7ED' : HUD_TEXT;
  ctx.font = `700 15px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + 5.5);
  input.attachButton(x, y, w, h, action);
}

/**
 * The title screen: brand wordmark, credits balance, mode toggle, the four
 * circuit cards, the car bay with upgrade pips, and the start CTA — all on a
 * floating panel over the attract-mode race.
 */
export function drawMenuScreen(ctx, viewW, viewH, save, input, time) {
  const panelX = 26;
  const panelY = 22;
  const panelW = 566;
  const panelH = viewH - 44;
  ctx.fillStyle = 'rgba(13, 17, 26, 0.94)';
  ctx.fillRect(panelX, panelY, panelW, panelH);
  ctx.strokeStyle = HUD_BORDER;
  ctx.strokeRect(panelX + 0.5, panelY + 0.5, panelW - 1, panelH - 1);
  // Brand header with the vermilion/gold slash.
  ctx.save();
  ctx.translate(panelX + 26, panelY + 56);
  ctx.transform(1, 0, -0.08, 1, 0, 0);
  ctx.fillStyle = HUD_TEXT;
  ctx.font = `700 43px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('SALINA SOLIS', 0, 0);
  const brandWidth = ctx.measureText('SALINA SOLIS ').width;
  ctx.fillStyle = '#FF4D2E';
  ctx.fillText('GP', brandWidth, 0);
  ctx.restore();
  ctx.fillStyle = BOOST_GOLD;
  ctx.fillRect(panelX + 26, panelY + 66, 118, 5);
  ctx.fillStyle = HUD_MUTED;
  ctx.font = "600 10.5px system-ui, sans-serif";
  ctx.textAlign = 'left';
  ctx.fillText('HIGH-ALTITUDE SOLAR SALTWORKS CHAMPIONSHIP', panelX + 26, panelY + 88);
  // Credits balance pill.
  ctx.fillStyle = 'rgba(255, 183, 3, 0.14)';
  ctx.fillRect(panelX + 396, panelY + 26, 144, 32);
  ctx.strokeStyle = BOOST_GOLD;
  ctx.strokeRect(panelX + 396.5, panelY + 26.5, 143, 31);
  ctx.fillStyle = BOOST_GOLD;
  ctx.font = `700 16px ${MONO_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${save.credits.toLocaleString('en-US')} SC`, panelX + 468, panelY + 48);
  // Mode toggle: SINGLE RACE or the 5-race CHAMPIONSHIP series.
  const modeY = panelY + 104;
  const champ = save.mode === 'champ';
  ctx.fillStyle = '#171E2C';
  ctx.fillRect(panelX + 26, modeY, 250, 30);
  ctx.fillStyle = '#FF4D2E';
  ctx.fillRect(panelX + (champ ? 152 : 28), modeY + 2, 122, 26);
  ctx.fillStyle = champ ? HUD_MUTED : '#FFF7ED';
  ctx.font = "700 11px system-ui, sans-serif";
  ctx.textAlign = 'center';
  ctx.fillText('SINGLE RACE', panelX + 89, modeY + 19);
  ctx.fillStyle = champ ? '#FFF7ED' : HUD_MUTED;
  ctx.fillText('CHAMPIONSHIP (5)', panelX + 213, modeY + 19);
  input.attachButton(panelX + 26, modeY, 124, 30, 'modeSingle');
  input.attachButton(panelX + 152, modeY, 124, 30, 'modeChampionship');
  // Circuit cards, 2 columns x 3 rows for the five circuits. The row step
  // and the car-bay offset share one gap so the bay never drifts onto the
  // third row when the card height changes.
  const cardW = 254;
  const cardH = 96;
  const CARD_GAP = 10;
  CIRCUITS.forEach((circuit, i) => {
    const cx = panelX + 26 + (i % 2) * (cardW + 12);
    const cy = panelY + 148 + Math.floor(i / 2) * (cardH + CARD_GAP);
    const selected = save.selectedTrack === i;
    ctx.fillStyle = selected ? 'rgba(255, 77, 46, 0.13)' : 'rgba(23, 30, 44, 0.9)';
    ctx.fillRect(cx, cy, cardW, cardH);
    ctx.strokeStyle = selected ? '#FF4D2E' : HUD_BORDER;
    ctx.lineWidth = selected ? 2 : 1;
    ctx.strokeRect(cx + 0.5, cy + 0.5, cardW - 1, cardH - 1);
    drawCircuitOutline(ctx, circuit, cx + 14, cy + 10, 96, 58, circuit.accent);
    ctx.fillStyle = HUD_TEXT;
    ctx.textAlign = 'left';
    // Shrink the display font until the circuit name fits its card column.
    let nameSize = 14.5;
    ctx.font = `700 ${nameSize}px ${DISPLAY_FONT}`;
    while (ctx.measureText(circuit.name.toUpperCase()).width > 122 && nameSize > 9) {
      nameSize -= 0.5;
      ctx.font = `700 ${nameSize}px ${DISPLAY_FONT}`;
    }
    ctx.fillText(circuit.name.toUpperCase(), cx + 122, cy + 26);
    ctx.fillStyle = HUD_MUTED;
    ctx.font = "600 10.5px system-ui, sans-serif";
    ctx.fillText(`${circuit.laps} LAPS · 8 RACERS`, cx + 122, cy + 44);
    const best = save.bestLaps[circuit.id];
    ctx.font = `600 11px ${MONO_FONT}`;
    ctx.fillStyle = best ? BOOST_GOLD : HUD_MUTED;
    ctx.fillText(best ? `BEST ${formatRaceTime(best)}` : 'BEST --:--.--', cx + 122, cy + 62);
    if (circuit.night) {
      ctx.fillStyle = NIGHT_ACCENT;
      ctx.font = "700 10.5px system-ui, sans-serif";
      ctx.fillText('NIGHT RACE', cx + 122, cy + 80);
    }
    const medal = save.medals[circuit.id];
    if (medal) {
      ctx.fillStyle = medal === 'gold' ? '#FFB703' : medal === 'silver' ? '#CBD5E1' : '#D08A4E';
      ctx.beginPath();
      ctx.arc(cx + cardW - 20, cy + 18, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#11151E';
      ctx.font = '700 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(medal === 'gold' ? 'G' : medal === 'silver' ? 'S' : 'B', cx + cardW - 20, cy + 21);
    }
    input.attachButton(cx, cy, cardW, cardH, `track${i}`);
  });
  // Car bay: rotating chassis preview, car tabs and upgrade tracks.
  const bayY = panelY + 148 + 3 * (cardH + CARD_GAP) + 8;
  const bayH = 88;
  const chassis = PLAYER_CARS[save.selectedCar];
  const preview = {
    car: { x: 0, y: 0, heading: time * 0.45, steer: 0.25, brakeLight: false },
    color: chassis.color, stripe: chassis.stripe, number: chassis.number,
  };
  ctx.fillStyle = 'rgba(23, 30, 44, 0.9)';
  ctx.fillRect(panelX + 26, bayY, 150, bayH);
  ctx.strokeStyle = HUD_BORDER;
  ctx.strokeRect(panelX + 26.5, bayY + 0.5, 149, bayH - 1);
  ctx.save();
  ctx.translate(panelX + 101, bayY + 44);
  ctx.scale(1.5, 1.5);
  drawCar(ctx, preview, false);
  ctx.restore();
  ctx.fillStyle = HUD_TEXT;
  ctx.font = `700 15px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(chassis.name.toUpperCase(), panelX + 190, bayY + 20);
  const locked = !save.unlockedCars[save.selectedCar];
  ctx.fillStyle = locked ? HUD_ALERT : HUD_GOOD;
  ctx.font = "600 10.5px system-ui, sans-serif";
  ctx.fillText(locked ? `LOCKED — ${chassis.cost} SC TO UNLOCK` : 'READY TO RACE', panelX + 190, bayY + 37);
  PLAYER_CARS.forEach((carDef, i) => {
    const tx = panelX + 190 + i * 34;
    ctx.fillStyle = carDef.color;
    ctx.fillRect(tx, bayY + 48, 28, 16);
    if (save.selectedCar === i) {
      ctx.strokeStyle = '#F7F1E3';
      ctx.lineWidth = 2;
      ctx.strokeRect(tx - 1, bayY + 47, 30, 18);
    }
    input.attachButton(tx, bayY + 46, 28, 20, `car${i}`);
  });
  // Upgrade tracks with pips and buy buttons.
  const tracks = [
    ['TURBINE', 'turbine', '#FF4D2E'],
    ['AERO GRIP', 'aero', '#3B82F6'],
    ['CAPACITOR', 'capacitor', BOOST_GOLD],
  ];
  tracks.forEach(([label, key, color], i) => {
    const uy = bayY + 12 + i * 27;
    const ux = panelX + 356;
    ctx.fillStyle = HUD_MUTED;
    ctx.font = "600 9.5px system-ui, sans-serif";
    ctx.textAlign = 'left';
    ctx.fillText(label, ux, uy + 2);
    drawPips(ctx, ux, uy + 6, save.upgrades[key], color);
    const level = save.upgrades[key];
    if (level < 5) {
      const cost = upgradeCost(level);
      const afford = save.credits >= cost;
      ctx.fillStyle = afford ? 'rgba(34, 197, 94, 0.18)' : 'rgba(60, 68, 84, 0.4)';
      ctx.fillRect(ux + 96, uy - 4, 82, 20);
      ctx.fillStyle = afford ? HUD_GOOD : HUD_MUTED;
      ctx.font = `700 10.5px ${MONO_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`+ ${cost} SC`, ux + 137, uy + 10);
      input.attachButton(ux + 96, uy - 4, 82, 20, `upgrade-${key}`);
    } else {
      ctx.fillStyle = BOOST_GOLD;
      ctx.font = `700 10.5px ${MONO_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('MAX', ux + 137, uy + 10);
    }
  });
  // Championship standings strip: the series leader and the player's points.
  // A broken save can carry rounds > 0 with an empty points table, so the
  // leader row is guarded — no `leader.tag` on an empty standings list.
  {
    const standings = championshipStandings(save.championship?.points ?? {});
    const rounds = Number(save.championship?.rounds) || 0;
    const you = standings.find((row) => row.tag === PLAYER_TAG);
    const leader = standings[0];
    const youPts = you ? you.points : 0;
    let line;
    if (rounds === 0 || !leader) {
      line = 'CHAMPIONSHIP (5 RACES) — NO ROUNDS YET · SWITCH MODE TO RACE THE SERIES';
    } else if (rounds >= 5) {
      line = `CHAMPIONSHIP · CHAMPION ${leader.tag} ${leader.points} PTS · YOU ${youPts} PTS · NEXT RACE STARTS A NEW SERIES`;
    } else {
      line = `CHAMPIONSHIP · ${rounds}/5 ROUNDS · LEADER ${leader.tag} ${leader.points} PTS · YOU ${youPts} PTS`;
    }
    ctx.fillStyle = HUD_MUTED;
    ctx.font = "600 11px system-ui, sans-serif";
    ctx.textAlign = 'left';
    ctx.fillText(line, panelX + 26, bayY + bayH + 16);
  }
  // Start CTA and the key legend.
  const ctaY = panelY + panelH - 84;
  drawButton(ctx, input, panelX + 26, ctaY, 514, 44, locked ? `UNLOCK ${chassis.name.toUpperCase()} — ${chassis.cost} SC` : 'START RACE  [ENTER]', 'startRace', true);
  ctx.fillStyle = HUD_MUTED;
  ctx.font = "600 10.5px system-ui, sans-serif";
  ctx.textAlign = 'center';
  ctx.fillText('1-5 Select Circuit · WASD / ARROWS Drive · SHIFT Drift · SPACE Solar Boost · R Reset · M Sound', panelX + panelW / 2, ctaY + 66);
}

/** The results broadcast card: hero rank, classification, credits, upgrades. */
export function drawResultsScreen(ctx, viewW, viewH, race, save, input, isRecord) {
  ctx.fillStyle = 'rgba(8, 10, 16, 0.45)';
  ctx.fillRect(0, 0, viewW, viewH);
  const w = 800;
  const h = 600;
  const x = (viewW - w) / 2;
  const y = (viewH - h) / 2;
  hudCard(ctx, x, y, w, h);
  const player = race.player;
  const medal = medalForPosition(player.position);
  // Hero banner.
  ctx.save();
  ctx.translate(x + 34, y + 66);
  ctx.transform(1, 0, -0.08, 1, 0, 0);
  ctx.fillStyle = HUD_TEXT;
  ctx.font = `700 46px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`${ordinal(player.position)} PLACE`, 0, 0);
  ctx.restore();
  if (medal) {
    ctx.fillStyle = medal === 'gold' ? BOOST_GOLD : medal === 'silver' ? '#CBD5E1' : '#D08A4E';
    ctx.font = `700 19px ${DISPLAY_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(medal === 'gold' ? '— GOLD TROPHY' : medal === 'silver' ? '— SILVER TROPHY' : '— BRONZE TROPHY', x + 330, y + 62);
  }
  if (isRecord) {
    ctx.fillStyle = HUD_GOOD;
    const label = 'NEW TRACK RECORD!';
    ctx.font = `700 12.5px ${MONO_FONT}`;
    const lw = ctx.measureText(label).width + 20;
    ctx.fillRect(x + w - lw - 26, y + 24, lw, 24);
    ctx.fillStyle = '#0B1410';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w - lw / 2 - 26, y + 40);
  }
  ctx.fillStyle = HUD_MUTED;
  ctx.font = "600 11.5px system-ui, sans-serif";
  ctx.textAlign = 'left';
  ctx.fillText(`${race.circuit.name.toUpperCase()} · TOTAL ${formatRaceTime(player.finishTime)} · BEST LAP ${formatRaceTime(player.bestLap)}`, x + 34, y + 92);
  // Classification table.
  const rows = classification(race);
  ctx.font = `600 13px ${MONO_FONT}`;
  rows.forEach((racer, i) => {
    const ry = y + 128 + i * 24;
    if (racer.isPlayer) {
      ctx.fillStyle = 'rgba(255, 77, 46, 0.25)';
      ctx.fillRect(x + 22, ry - 16, w - 44, 23);
    }
    ctx.fillStyle = racer.color;
    ctx.fillRect(x + 34, ry - 12, 10, 10);
    ctx.fillStyle = HUD_TEXT;
    ctx.textAlign = 'left';
    ctx.fillText(`${racer.position}  ${racer.tag}  ${racer.name}`, x + 54, ry);
    ctx.textAlign = 'right';
    const gap = racer.position === 1 ? 'WINNER' : `+${(racer.finishTime - rows[0].finishTime).toFixed(2)}s`;
    ctx.fillText(racer.finished ? gap : 'RUNNING', x + w - 190, ry);
    ctx.fillStyle = HUD_MUTED;
    ctx.fillText(formatRaceTime(racer.bestLap), x + w - 40, ry);
  });
  // Credits payout breakdown.
  const payY = y + 128 + 8 * 24 + 14;
  ctx.fillStyle = HUD_MUTED;
  ctx.font = "600 10.5px system-ui, sans-serif";
  ctx.textAlign = 'left';
  ctx.fillText('SOLAR CREDITS EARNED', x + 34, payY);
  ctx.fillStyle = HUD_TEXT;
  ctx.font = `600 13.5px ${MONO_FONT}`;
  ctx.fillText(`FINISH +${race.credits.finish} SC   FASTEST LAP +${race.credits.fastestLap} SC   DRIFT & OVERTAKES +${race.credits.skill} SC`, x + 34, payY + 22);
  ctx.fillStyle = BOOST_GOLD;
  ctx.font = `700 16px ${MONO_FONT}`;
  ctx.fillText(`TOTAL +${totalCredits(race)} SC`, x + 34, payY + 46);
  ctx.fillStyle = HUD_MUTED;
  ctx.font = `600 12px ${MONO_FONT}`;
  ctx.fillText(`BANK ${save.credits.toLocaleString('en-US')} SC`, x + 250, payY + 46);
  // Championship standings: cumulative points across the 5-race series.
  // A finished series crowns its champion in the header line.
  const standY = payY + 66;
  ctx.fillStyle = HUD_MUTED;
  ctx.font = "600 10.5px system-ui, sans-serif";
  ctx.textAlign = 'left';
  const rounds = Number(save.championship?.rounds) || 0;
  const standings = championshipStandings(save.championship?.points ?? {});
  const champion = rounds >= 5 && standings.length > 0 ? standings[0] : null;
  ctx.fillText(
    champion
      ? `CHAMPIONSHIP STANDINGS — 5/5 ROUNDS · CHAMPION ${champion.tag} ${champion.points} PTS`
      : `CHAMPIONSHIP STANDINGS — ${rounds}/5 ROUNDS · 10-8-6-5-4-3-2-1 PTS`,
    x + 34, standY,
  );
  if (standings.length === 0) {
    ctx.fillStyle = HUD_MUTED;
    ctx.font = `600 12px ${MONO_FONT}`;
    ctx.fillText('NO ROUNDS YET — SWITCH TO CHAMPIONSHIP MODE TO SCORE SERIES POINTS', x + 34, standY + 22);
  } else {
    const shown = standings.slice(0, 5);
    if (!shown.some((row) => row.tag === PLAYER_TAG) && standings.some((row) => row.tag === PLAYER_TAG)) {
      shown.push(standings.find((row) => row.tag === PLAYER_TAG));
    }
    ctx.font = `600 13px ${MONO_FONT}`;
    shown.forEach((row) => {
      const rank = standings.indexOf(row) + 1;
      const sy = standY + 22 + shown.indexOf(row) * 18;
      if (row.tag === PLAYER_TAG) {
        ctx.fillStyle = 'rgba(255, 77, 46, 0.25)';
        ctx.fillRect(x + 22, sy - 14, w - 44, 17);
      }
      ctx.fillStyle = HUD_TEXT;
      ctx.textAlign = 'left';
      ctx.fillText(`${rank}  ${row.tag}  ${row.name}`, x + 34, sy);
      ctx.fillStyle = BOOST_GOLD;
      ctx.textAlign = 'right';
      ctx.fillText(`${row.points} PTS`, x + w - 40, sy);
    });
  }
  // Action footer.
  const btnY = y + h - 58;
  drawButton(ctx, input, x + 34, btnY, 220, 40, 'NEXT CIRCUIT  [ENTER]', 'nextRace', true);
  drawButton(ctx, input, x + 270, btnY, 190, 40, 'RACE AGAIN  [R]', 'raceAgain', false);
  drawButton(ctx, input, x + 476, btnY, 190, 40, 'GARAGE  [ESC]', 'toMenu', false);
}
