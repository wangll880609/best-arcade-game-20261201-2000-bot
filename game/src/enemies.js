// Enemy kinds and the wave director. Each kind is one readable behaviour:
// drifter chases, weaver zigzags and shoots, splitter breaks into shards,
// orbiter circles and fires aimed orbs, and the boss sweeps radial bursts.
// The director turns a wave number into a spawn queue; the world drains it.

import { ENEMY, FIELD, WAVE } from './config.js';

export const KIND_DRIFTER = 'drifter';
export const KIND_WEAVER = 'weaver';
export const KIND_SPLITTER = 'splitter';
export const KIND_SHARD = 'shard';
export const KIND_ORBITER = 'orbiter';
export const KIND_BOSS = 'boss';

/** Spawn counts for wave n: kinds unlock one wave at a time, so wave 1 is one rule. */
export function waveQueue(wave, random) {
  const queue = [];
  const count = WAVE.baseCount + WAVE.perWave * (wave - 1);
  const kinds = [KIND_DRIFTER];
  if (wave >= 2) kinds.push(KIND_WEAVER);
  if (wave >= 3) kinds.push(KIND_SPLITTER);
  if (wave >= 4) kinds.push(KIND_ORBITER);
  for (let i = 0; i < count; i += 1) {
    const kind = kinds[Math.floor(random() * kinds.length)];
    queue.push(kind);
  }
  if (wave % 5 === 0) queue.push(KIND_BOSS);
  // Shuffle the queue so the wave never reads as one kind at a time.
  for (let i = queue.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = queue[i];
    queue[i] = queue[j];
    queue[j] = tmp;
  }
  // The boss opens its wave, so the wave is announced by the fight itself.
  const bossAt = queue.indexOf(KIND_BOSS);
  if (bossAt > 0) {
    queue.splice(bossAt, 1);
    queue.unshift(KIND_BOSS);
  }
  return queue;
}

/** Interval between spawns in wave n: faster every wave, down to a floor. */
export function spawnInterval(wave) {
  return Math.max(
    WAVE.spawnIntervalMin,
    WAVE.spawnInterval * Math.pow(WAVE.intervalScale, wave - 1),
  );
}

/** Where a spawn appears: a random edge point, never within 220px of the player. */
export function spawnPoint(kind, player, random) {
  const margin = 30;
  for (let tries = 0; tries < 12; tries += 1) {
    const edge = Math.floor(random() * 4);
    let x = 0;
    let y = 0;
    // The top edge spawns below the HUD bar, so nothing is born half-hidden.
    if (edge === 0) { x = margin + random() * (FIELD.width - margin * 2); y = 100; }
    else if (edge === 1) { x = margin + random() * (FIELD.width - margin * 2); y = FIELD.height - margin; }
    else if (edge === 2) { x = margin; y = 100 + random() * (FIELD.height - 130); }
    else { x = FIELD.width - margin; y = 100 + random() * (FIELD.height - 130); }
    if (Math.hypot(x - player.x, y - player.y) > 220) return { x, y };
  }
  return { x: FIELD.width / 2, y: 100 };
}

export function makeEnemy(kind, x, y, wave, random) {
  const def = ENEMY[kind];
  const hpBoost = kind === KIND_BOSS ? Math.floor(wave / 5) * 8 : 0;
  return {
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: def.radius,
    hp: def.hp + hpBoost,
    maxHp: def.hp + hpBoost,
    speed: def.speed * (1 + Math.min(0.6, (wave - 1) * 0.04)),
    t: 0,
    fireT: 1 + random() * 1.5,
    angle: 0,
    orbitAngle: 0,
    burst: 0,
    flash: 0,
    spawnT: 0.5,
  };
}

/**
 * Steer one enemy for dt seconds. Returns an array of shots to fire, each
 * {x, y, vx, vy} in world space; the world turns them into enemy bullets.
 */
export function steerEnemy(enemy, player, dt, random) {
  const shots = [];
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;
  enemy.t += dt;
  enemy.fireT -= dt;

  if (enemy.kind === KIND_DRIFTER) {
    enemy.vx = nx * enemy.speed;
    enemy.vy = ny * enemy.speed;
    enemy.angle = Math.atan2(dy, dx);
  } else if (enemy.kind === KIND_WEAVER) {
    const wobble = Math.sin(enemy.t * 4) * 0.9;
    const px = -ny;
    const py = nx;
    enemy.vx = (nx + px * wobble) * enemy.speed;
    enemy.vy = (ny + py * wobble) * enemy.speed;
    enemy.angle = Math.atan2(dy, dx);
    if (enemy.fireT <= 0 && dist < 560) {
      enemy.fireT = ENEMY.weaver.fireInterval;
      shots.push({ x: enemy.x, y: enemy.y, vx: nx * ENEMY.weaver.orbSpeed, vy: ny * ENEMY.weaver.orbSpeed });
    }
  } else if (enemy.kind === KIND_SPLITTER || enemy.kind === KIND_SHARD) {
    enemy.vx = nx * enemy.speed;
    enemy.vy = ny * enemy.speed;
    enemy.angle += dt * 3;
  } else if (enemy.kind === KIND_ORBITER) {
    enemy.orbitAngle += dt * 1.4;
    const want = ENEMY.orbiter.orbitRadius;
    const tx = player.x + Math.cos(enemy.orbitAngle) * want;
    const ty = player.y + Math.sin(enemy.orbitAngle) * want;
    const txd = tx - enemy.x;
    const tyd = ty - enemy.y;
    const td = Math.hypot(txd, tyd) || 1;
    enemy.vx = (txd / td) * enemy.speed;
    enemy.vy = (tyd / td) * enemy.speed;
    enemy.angle = Math.atan2(dy, dx);
    if (enemy.fireT <= 0) {
      enemy.fireT = ENEMY.orbiter.fireInterval;
      shots.push({ x: enemy.x, y: enemy.y, vx: nx * ENEMY.orbiter.orbSpeed, vy: ny * ENEMY.orbiter.orbSpeed });
    }
  } else if (enemy.kind === KIND_BOSS) {
    // The boss holds the upper field, below the HUD bar, and sweeps side to
    // side, firing radial bursts.
    const targetX = FIELD.width / 2 + Math.sin(enemy.t * 0.5) * 380;
    enemy.vx = (targetX - enemy.x) * 1.2;
    enemy.vy = (170 - enemy.y) * 1.2;
    enemy.angle = Math.PI / 2;
    if (enemy.fireT <= 0) {
      enemy.fireT = ENEMY.boss.fireInterval;
      enemy.burst += 1;
      const count = 10;
      const offset = (enemy.burst % 2) * (Math.PI / count);
      for (let i = 0; i < count; i += 1) {
        const a = offset + (i / count) * Math.PI * 2;
        shots.push({ x: enemy.x, y: enemy.y + 30, vx: Math.cos(a) * ENEMY.boss.orbSpeed, vy: Math.sin(a) * ENEMY.boss.orbSpeed });
      }
    }
  }

  enemy.x += enemy.vx * dt;
  enemy.y += enemy.vy * dt;
  enemy.x = Math.max(enemy.radius, Math.min(FIELD.width - enemy.radius, enemy.x));
  enemy.y = Math.max(enemy.radius, Math.min(FIELD.height - enemy.radius, enemy.y));
  return shots;
}
