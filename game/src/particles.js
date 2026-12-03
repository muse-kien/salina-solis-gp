// Lightweight particle system for salt dust, boost flames and finish sparks.
// Particles live in one pooled array, spawn from seeded random streams and
// integrate with plain Euler steps, so effect bursts in screenshot scenes
// are deterministic too.

import { randomRange } from './random.js';

const MAX_PARTICLES = 420;

/** Create an empty particle pool bound to a seeded random stream. */
export function createParticleSystem(random) {
  return { items: [], random };
}

/** Spawn `count` particles of a kind at a world position. */
export function spawnParticles(system, kind, x, y, heading, count, strength = 1) {
  for (let i = 0; i < count; i += 1) {
    if (system.items.length >= MAX_PARTICLES) return;
    const spread = randomRange(system.random, -0.9, 0.9);
    const back = heading + Math.PI + spread;
    const speedBase = kind === 'flame' ? 190 : kind === 'spark' ? 150 : kind === 'smoke' ? 26 : 46;
    const lifeBase = kind === 'flame' ? 0.3 : kind === 'spark' ? 0.8 : kind === 'smoke' ? 1.15 : 0.9;
    system.items.push({
      kind,
      x, y,
      vx: Math.cos(back) * speedBase * strength * randomRange(system.random, 0.5, 1.15),
      vy: Math.sin(back) * speedBase * strength * randomRange(system.random, 0.5, 1.15),
      life: lifeBase * randomRange(system.random, 0.6, 1.25),
      maxLife: lifeBase,
      size: randomRange(system.random, 2.5, kind === 'dust' ? 7 : kind === 'smoke' ? 9 : 4.5),
    });
  }
}

/** Advance every particle and drop the dead ones. */
export function stepParticles(system, dt) {
  for (let i = system.items.length - 1; i >= 0; i -= 1) {
    const p = system.items[i];
    p.life -= dt;
    if (p.life <= 0) {
      system.items.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const drag = p.kind === 'dust' ? 2.2 : p.kind === 'smoke' ? 1.5 : 0.7;
    p.vx *= Math.max(0, 1 - drag * dt);
    p.vy *= Math.max(0, 1 - drag * dt);
    if (p.kind === 'spark') p.vy += 190 * dt;
  }
}

/** Draw the pool in world space. Dust is warm salt, flames gold-white, sparks green-gold, drift smoke pale grey and swelling as it fades. */
export function drawParticles(ctx, system) {
  for (const p of system.items) {
    const fade = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(226, 232, 240, ${0.34 * fade})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (2.3 - fade * 1.1), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'dust') {
      ctx.fillStyle = `rgba(217, 190, 150, ${0.4 * fade})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - fade * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'flame') {
      ctx.fillStyle = fade > 0.5 ? `rgba(255, 214, 90, ${0.85 * fade})` : `rgba(255, 140, 40, ${0.8 * fade})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * fade + 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(255, 183, 3, ${0.9 * fade})`;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
  }
}
