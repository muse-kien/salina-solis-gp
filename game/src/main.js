// Salina Solis GP — application entry point. Wires the garage save, input,
// sound, race simulation, track renderer, HUD and screens into one fixed-step
// game loop with three modes (menu attract race, live race, results), a
// chase camera with velocity look-ahead, and the deterministic ?shot= scenes
// used to capture the entry's screenshots.

import { CIRCUITS } from './tracks.js';
import { aiInput } from './ai.js';
import { awardChampionshipPoints, classification, createRace, stepRace, totalCredits, PHASE_FINISHED, PHASE_RACING } from './race.js';
import { createInput } from './input.js';
import { createSoundSystem } from './audio.js';
import { loadGarage, saveGarage, medalForPosition } from './storage.js';
import { createSeededRandom } from './random.js';
import { NIGHT_OUTER } from './palette.js';
import { createParticleSystem, spawnParticles, stepParticles, drawParticles } from './particles.js';
import {
  bakeTrackLayer, drawBoostStrips, drawCallouts, drawCar, drawDynamicScenery, drawFinishGantry,
  drawHeadlights, drawRivalTag, drawSkidMarks,
} from './track-render.js';
import { drawBoostFx, drawCountdownLights, drawHud } from './hud.js';
import { drawMenuScreen, drawResultsScreen } from './screens.js';
import { stageShot, parseShotQuery, STAGED_CHAMPIONSHIP_ROUNDS } from './shots.js';
import { forwardSpeed } from './physics.js';
import { nearestOnTrack } from './track-geometry.js';

const VIEW_W = 1280;
const VIEW_H = 720;
const STEP = 1 / 60;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const input = createInput(canvas);
const sound = createSoundSystem();
const save = loadGarage();
if (!sound.muted && !save.soundOn) sound.toggleMute();

const shot = parseShotQuery(window.location.search);
const isShotMode = typeof shot.name === 'string' && shot.name.length > 0;

let mode = 'menu';
let race = null;
let baked = null;
let particles = createParticleSystem(createSeededRandom(99));
let raceSeed = 7;
let paused = false;
let resultsRecorded = false;
let resultsIsRecord = false;
let attractTimer = 0;
const camera = { x: 0, y: 0, zoom: 1, shakeX: 0, shakeY: 0 };

/** (Re)build the baked static layer for the current race's circuit. */
function bakeForRace() {
  baked = race ? bakeTrackLayer(race.geometry, race.seed) : null;
}

/** Start a fresh race on the selected circuit with the selected chassis. */
function startRace(seed) {
  // A finished 5-round series resets here: the next race opens a new series
  // instead of piling points onto a decided championship.
  if (save.mode === 'champ' && (Number(save.championship?.rounds) || 0) >= 5) {
    save.championship = { points: {}, rounds: 0, champion: null };
    saveGarage(save);
  }
  const circuit = CIRCUITS[save.selectedTrack] ?? CIRCUITS[0];
  race = createRace(circuit, seed, save.selectedCar, save.upgrades);
  particles = createParticleSystem(createSeededRandom(seed * 131 + 5));
  bakeForRace();
  resultsRecorded = false;
  resultsIsRecord = false;
  paused = false;
  mode = 'race';
}

/** Start (or restart) the menu's attract-mode race on Mirador Causeway. */
function startAttractRace() {
  race = createRace(CIRCUITS[0], 41, 0, save.upgrades);
  particles = createParticleSystem(createSeededRandom(1234));
  bakeForRace();
  mode = 'menu';
  attractTimer = 0;
}

/** Apply the finished race to the garage: credits, medals, best laps. */
function recordResults() {
  if (!race || resultsRecorded) return;
  resultsRecorded = true;
  const player = race.player;
  const previousBest = save.bestLaps[race.circuit.id];
  resultsIsRecord = Number.isFinite(player.bestLap) && (!previousBest || player.bestLap < previousBest);
  if (resultsIsRecord) save.bestLaps[race.circuit.id] = Math.round(player.bestLap * 100) / 100;
  const medal = medalForPosition(player.position);
  const medalRank = { gold: 3, silver: 2, bronze: 1 };
  if (medal && (medalRank[medal] ?? 0) > (medalRank[save.medals[race.circuit.id]] ?? 0)) {
    save.medals[race.circuit.id] = medal;
  }
  save.credits += totalCredits(race);
  if (save.mode === 'champ') awardChampionshipPoints(save, classification(race));
  saveGarage(save);
  if (player.position <= 3) sound.victory();
}

/** The camera follows the player with look-ahead and speed-based zoom. */
function updateCamera(dt) {
  const car = race.player.car;
  const speed = Math.hypot(car.vx, car.vy);
  const look = 0.42;
  const targetX = car.x + car.vx * look;
  const targetY = car.y + car.vy * look;
  const blend = Math.min(1, dt * 4.2);
  camera.x += (targetX - camera.x) * blend;
  camera.y += (targetY - camera.y) * blend;
  let targetZoom = speed > 300 ? 0.88 : speed > 180 ? 0.95 : 1.04;
  // Boost kick: while the Solar Boost burns the frame widens a touch, so
  // firing it feels like the world stretching past.
  if (car.boostActive > 0) targetZoom *= 0.93;
  camera.zoom += (targetZoom - camera.zoom) * Math.min(1, dt * 1.6);
  // High-speed tremor: a whisper of vibration past ~250 KM/H, a pure
  // function of the race clock so it can never feed back into the chase.
  const kmh = speed * 0.78;
  const amp = Math.max(0, Math.min(1, (kmh - 250) / 75)) * 2.2;
  camera.shakeX = Math.sin(race.time * 43.7) * amp;
  camera.shakeY = Math.cos(race.time * 38.3) * amp * 0.7;
}

/** Spawn the per-frame effect particles from car states. */
function emitParticles(dt) {
  for (const racer of race.racers) {
    const car = racer.car;
    if (car.boostActive > 0) {
      spawnParticles(particles, 'flame', car.x - Math.cos(car.heading) * 26, car.y - Math.sin(car.heading) * 26, car.heading, 3, 1.15);
    }
    if (car.drifting && car.speed > 90) {
      // Tyre smoke boiling off the rear axle — the visible signature of a
      // held drift, distinct from the warm salt dust of running wide.
      if (particles.random() < 0.85) {
        spawnParticles(particles, 'smoke', car.x - Math.cos(car.heading) * 16, car.y - Math.sin(car.heading) * 16, car.heading, 1, 0.9);
      }
    }
    if ((car.drifting && car.speed > 60) || car.offTrack) {
      if (particles.random() < 0.75) {
        spawnParticles(particles, 'dust', car.x, car.y, car.heading, 1, 0.8);
      }
    }
  }
  // Podium celebration: spark bursts around the player's car for the
  // first moments after the finish. The window is measured on raceTime —
  // finishedAt is a raceTime stamp, and the old race.time comparison sat
  // a whole countdown (~3.2 s) ahead of it, so the burst could never fire.
  if (race.phase === PHASE_FINISHED && race.player.position <= 3 && race.raceTime - race.finishedAt < 1.4) {
    const car = race.player.car;
    spawnParticles(particles, 'spark', car.x, car.y - 10, car.heading, race.player.position === 1 ? 3 : 2, 1.2);
  }
  stepParticles(particles, dt);
}

/** Draw the world: baked layer, dynamic track dressing, cars, gantry. */
function drawWorld() {
  ctx.fillStyle = race?.circuit?.night ? NIGHT_OUTER : '#EFE7D8';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (!race || !baked) return;
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x - camera.shakeX, -camera.y - camera.shakeY);
  ctx.drawImage(baked.canvas, -baked.ox, -baked.oy);
  drawDynamicScenery(ctx, baked.scenery, race.time, race.circuit.night);
  drawBoostStrips(ctx, race.geometry, race.time);
  drawSkidMarks(ctx, race.racers);
  drawParticles(ctx, particles);
  if (race.circuit.night) drawHeadlights(ctx, race.racers);
  const playerPos = { x: race.player.car.x, y: race.player.car.y };
  for (const racer of race.racers) {
    drawCar(ctx, racer, racer.isPlayer);
  }
  for (const racer of race.racers) {
    if (racer.isPlayer) continue;
    const dist = Math.hypot(racer.car.x - playerPos.x, racer.car.y - playerPos.y);
    if (dist < 240) drawRivalTag(ctx, racer);
  }
  drawCallouts(ctx, race.callouts);
  drawFinishGantry(ctx, race.geometry);
  ctx.restore();
}

/** Drain race events into sound cues. */
function playRaceEvents() {
  for (const event of race.events) {
    if (event.type === 'beep') sound.beep(false);
    else if (event.type === 'go') sound.beep(true);
    else if (event.type === 'boost') sound.boost();
    else if (event.type === 'wall') sound.wall(event.strength);
    else if (event.type === 'lap') sound.lapChime();
    else if (event.type === 'fastestLap') { sound.lapChime(); sound.boost(); }
    else if (event.type === 'finalLap') sound.finalLap();
    else if (event.type === 'playerFinish') recordResults();
  }
  race.events.length = 0;
}

/** Handle menu-mode actions (mouse buttons and keys share action names). */
function handleMenuActions() {
  if (input.consume('modeSingle') && save.mode !== 'single') {
    save.mode = 'single';
    saveGarage(save);
    sound.click();
  }
  if (input.consume('modeChampionship') && save.mode !== 'champ') {
    save.mode = 'champ';
    saveGarage(save);
    sound.click();
  }
  for (let i = 0; i < CIRCUITS.length; i += 1) {
    if (input.consume(`track${i}`)) { save.selectedTrack = i; sound.click(); }
  }
  for (let i = 0; i < 4; i += 1) {
    if (input.consume(`car${i}`)) { save.selectedCar = i; sound.click(); }
  }
  for (const key of ['turbine', 'aero', 'capacitor']) {
    if (input.consume(`upgrade-${key}`)) {
      const level = save.upgrades[key];
      const cost = 150 + level * 120;
      if (level < 5 && save.credits >= cost) {
        save.credits -= cost;
        save.upgrades[key] = level + 1;
        saveGarage(save);
        sound.upgrade();
      }
    }
  }
  if (input.consume('startRace') || input.consume('confirm')) {
    const chassisIndex = save.selectedCar;
    const locked = !save.unlockedCars[chassisIndex];
    if (locked) {
      const cost = [0, 0, 600, 900][chassisIndex] ?? 0;
      if (save.credits >= cost) {
        save.credits -= cost;
        save.unlockedCars[chassisIndex] = true;
        saveGarage(save);
        sound.upgrade();
      }
      return;
    }
    raceSeed = (raceSeed * 1103515245 + 12345) % 2147483648;
    startRace(raceSeed % 100000);
  }
}

/** Handle results-mode actions. */
function handleResultsActions() {
  if (input.consume('nextRace') || input.consume('confirm')) {
    save.selectedTrack = (save.selectedTrack + 1) % CIRCUITS.length;
    raceSeed = (raceSeed * 1103515245 + 12345) % 2147483648;
    startRace(raceSeed % 100000);
  } else if (input.consume('raceAgain') || input.consume('reset')) {
    raceSeed = (raceSeed * 1103515245 + 12345) % 2147483648;
    startRace(raceSeed % 100000);
  } else if (input.consume('toMenu') || input.consume('back')) {
    saveGarage(save);
    startAttractRace();
  }
}

/** One fixed simulation step for the current mode. */
function stepOnce(dt) {
  input.poll();
  if (input.consume('mute')) {
    // toggleMute returns the MUTED flag; soundOn is its inverse. Storing
    // it directly inverted both the HUD label and the saved setting.
    save.soundOn = !sound.toggleMute();
    saveGarage(save);
  }
  if (mode === 'menu') {
    attractTimer += dt;
    // Attract race: the rival AI logic drives the camera car too.
    stepRace(race, attractInput(), dt);
    race.events.length = 0;
    if (race.phase === PHASE_FINISHED || attractTimer > 150) startAttractRace();
    updateCamera(dt);
    sound.updateEngine(0, 0, false, false);
    handleMenuActions();
    input.pressed.clear();
    return;
  }
  if (mode === 'results') {
    stepRace(race, { throttle: 0, steer: 0, drift: false, boost: false }, dt);
    race.events.length = 0;
    emitParticles(dt);
    updateCamera(dt);
    sound.updateEngine(0, 0, false, false);
    handleResultsActions();
    input.pressed.clear();
    return;
  }
  // Live race.
  if (input.consume('pause')) paused = !paused;
  if (input.consume('back')) {
    saveGarage(save);
    input.pressed.clear();
    startAttractRace();
    return;
  }
  if (input.consume('reset')) {
    // Reset puts the car back on the centreline AT ITS OWN position
    // (nearest sample), during live racing only. The old code indexed the
    // sample array with the arc-length fraction, teleporting the car up
    // to ~340 units forward — R became a warp key, usable even while
    // paused or counting down.
    if (race.phase === PHASE_RACING && !paused) {
      const near = nearestOnTrack(race.geometry, race.player.car.x, race.player.car.y);
      const spot = race.geometry.points[near.index];
      race.player.car.x = spot[0];
      race.player.car.y = spot[1];
      race.player.car.vx = 0;
      race.player.car.vy = 0;
      race.player.car.heading = race.geometry.headings[near.index];
      race.player.lastFraction = race.geometry.distances[near.index] / race.geometry.length;
    }
  }
  if (!paused) {
    stepRace(race, {
      throttle: input.throttle,
      steer: input.steer,
      drift: input.drift,
      boost: input.boost,
    }, dt);
    playRaceEvents();
    emitParticles(dt);
    if (race.phase === PHASE_FINISHED) {
      recordResults();
      mode = 'results';
    }
  }
  updateCamera(dt);
  const car = race.player.car;
  sound.updateEngine(1600 + Math.abs(forwardSpeed(car)) * 22, car.slip, car.offTrack, race.phase === PHASE_RACING && !paused);
  if (statusLine) {
    statusLine.textContent = `Lap ${Math.min(Math.max(race.player.lap, 1), race.circuit.laps)} of ${race.circuit.laps}, position ${race.player.position} of 8, ${Math.round(car.speed * 0.78)} kilometres per hour.`;
  }
  // One-shot flags live for exactly one step: an unconsumed flag used to
  // survive across screens (Esc queued in the garage instantly quit the
  // next race; Enter queued during a race skipped the results card).
  input.pressed.clear();
}

/** Attract-mode pilot: reuse the rival AI for the camera car. */
function attractInput() {
  const player = race.player;
  let gap = Infinity;
  for (const other of race.racers) {
    if (other === player) continue;
    const ahead = other.progress - player.progress;
    if (ahead <= 0) continue;
    if (Math.abs(other.car.x - player.car.x) >= 200 || Math.abs(other.car.y - player.car.y) >= 200) continue;
    const dist = Math.hypot(other.car.x - player.car.x, other.car.y - player.car.y);
    if (dist < 90 && dist < gap) gap = dist;
  }
  return aiInput(player, player.car, race.geometry, player.progress, gap, STEP);
}

/** The series round number for the HUD pill: the round in play while
 * racing (completed rounds + 1), the completed count on the results card.
 * 0 when not in championship mode. */
function champRoundForHud(inRace) {
  if (save.mode !== 'champ') return 0;
  const done = Number(save.championship?.rounds) || 0;
  return Math.min(5, Math.max(1, done + (inRace ? 1 : 0)));
}

/** Render one frame for the current mode. */
function draw() {
  input.clearButtons();
  drawWorld();
  if (mode === 'menu') {
    // The menu panel is the interface here; the attract race runs clean
    // behind it with no racing HUD.
    drawMenuScreen(ctx, VIEW_W, VIEW_H, save, input, race.time);
  } else if (mode === 'results') {
    drawHud(ctx, race, VIEW_W, VIEW_H, save.soundOn, champRoundForHud(false));
    drawResultsScreen(ctx, VIEW_W, VIEW_H, race, save, input, resultsIsRecord);
  } else {
    drawBoostFx(ctx, race, VIEW_W, VIEW_H);
    drawHud(ctx, race, VIEW_W, VIEW_H, save.soundOn, champRoundForHud(true));
    // Countdown lights during the countdown and for a beat after GO, so
    // the green GO! state of the lights card is actually seen (it used
    // to be unreachable: the card was only drawn during countdown).
    if (race.phase !== PHASE_FINISHED && (race.phase !== PHASE_RACING || race.raceTime < 0.7)) {
      drawCountdownLights(ctx, race, VIEW_W);
    }
    if (paused) {
      ctx.fillStyle = 'rgba(8, 10, 16, 0.55)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = "700 40px 'Bahnschrift', 'Arial Narrow', system-ui, sans-serif";
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
      ctx.font = "600 13px system-ui, sans-serif";
      ctx.fillStyle = '#94A3B8';
      ctx.fillText('[P] Resume · [ESC] Garage', VIEW_W / 2, VIEW_H / 2 + 30);
    }
  }
  input.endFrame();
}

// ---- Boot: either a staged screenshot scene or the live game. ----
if (isShotMode) {
  // Screenshot scenes must render identically in any browser: reset the
  // save fields the scenes display (credits, medals, best laps, sound
  // label, upgrades, car unlocks) to the fresh-profile defaults instead
  // of whatever the visitor's localStorage happens to hold.
  save.credits = 1450;
  save.bestLaps = {};
  save.medals = {};
  save.soundOn = true;
  save.upgrades = { turbine: 2, aero: 1, capacitor: 2 };
  save.unlockedCars = [true, true, false, false];
  const staged = stageShot(shot.name, shot.seed);
  race = staged.race;
  bakeForRace();
  particles = createParticleSystem(createSeededRandom(shot.seed * 131 + 5));
  // Staged championship table for the screenshot scenes: four rounds in,
  // VEX leads the series and the player sits second — the same numbers the
  // results card and the menu strip show in every ?shot= render. Built by
  // awarding four staged classifications, so the table sums to exactly
  // 4 x 39 = 156 points (see STAGED_CHAMPIONSHIP_ROUNDS in shots.js).
  save.championship = { points: {}, rounds: 0, champion: null };
  for (const tags of STAGED_CHAMPIONSHIP_ROUNDS) {
    awardChampionshipPoints(save, tags.map((tag, i) => ({ position: i + 1, tag })));
  }
  if (staged.mode === 'menu') {
    mode = 'menu';
    save.selectedTrack = 0;
    save.selectedCar = 0;
  } else if (staged.mode === 'results') {
    mode = 'results';
    resultsRecorded = true;
    resultsIsRecord = true;
    save.credits = 1450 + totalCredits(race);
  } else {
    mode = 'race';
  }
  camera.x = race.player.car.x;
  camera.y = race.player.car.y;
  camera.zoom = 1;
  if (race.phase === 'countdown') {
    // Frame the whole grid and the finish gantry for the lights-out shot.
    const gridCentre = race.geometry.points[Math.floor(0.955 * race.geometry.count) % race.geometry.count];
    camera.x = gridCentre[0];
    camera.y = gridCentre[1];
    camera.zoom = 0.8;
  }
  emitParticles(STEP);
  draw();
  window.__shotReady = true;
} else {
  startAttractRace();
  camera.x = race.player.car.x;
  camera.y = race.player.car.y;
  let last = performance.now();
  let accumulator = 0;
  const frame = (now) => {
    accumulator += Math.min(0.1, (now - last) / 1000);
    last = now;
    while (accumulator >= STEP) {
      stepOnce(STEP);
      accumulator -= STEP;
    }
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

window.addEventListener('pointerdown', () => sound.unlock(), { once: false });
window.addEventListener('keydown', () => sound.unlock(), { once: false });
