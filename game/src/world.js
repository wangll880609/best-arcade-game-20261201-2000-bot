// VOIDBREAKER simulation: one fixed-step update of the whole arena. The player
// steers with acceleration and friction, the cannons fire on their own at the
// aim (mouse, or the nearest enemy when the mouse has not moved), and every
// enemy kind, bullet, pickup and particle lives here. Scoring pays for risk:
// kills grow a combo multiplier that a hit resets, and an enemy bullet that
// passes close without hitting is a GRAZE worth points. Every death names its
// cause, so the player always knows why they died.

import {
  BOMBS_MAX,
  BOMBS_START,
  COMBO,
  ENEMY,
  FIELD,
  LIVES_START,
  PICKUP,
  PLAYER,
  POOL,
  SCORE,
  STEP,
  WAVE,
} from './config.js';
import { createRandom } from './random.js';
import {
  KIND_BOSS,
  KIND_SHARD,
  KIND_SPLITTER,
  makeEnemy,
  spawnInterval,
  spawnPoint,
  steerEnemy,
  waveQueue,
} from './enemies.js';

export const EVENT_SHOOT = 'shoot';
export const EVENT_KILL = 'kill';
export const EVENT_HIT = 'hit';
export const EVENT_OVER = 'over';
export const EVENT_GRAZE = 'graze';
export const EVENT_PICKUP = 'pickup';
export const EVENT_WAVE_START = 'wave-start';
export const EVENT_WAVE_CLEAR = 'wave-clear';
export const EVENT_BOMB = 'bomb';
export const EVENT_BOSS = 'boss';

const KIND_LABEL = {
  drifter: 'DRIFTER',
  weaver: 'WEAVER',
  splitter: 'SPLITTER',
  shard: 'SHARD',
  orbiter: 'ORBITER',
  boss: 'VOIDMAW',
};

export function createWorld(random) {
  // The starfield has its own stream, derived once: rebuilding it on reset
  // must never consume the gameplay stream, or a reset would change the game.
  const starSeed = Math.floor(random() * 4294967296);
  const world = {
    random,
    state: null,
    events: [],
  };
  world.reset = function reset() {
    const starRandom = createRandom(starSeed);
    const stars = [];
    for (let i = 0; i < 170; i += 1) {
      stars.push({
        x: starRandom() * FIELD.width,
        y: starRandom() * FIELD.height,
        layer: 0.25 + starRandom() * 0.75,
        size: 0.6 + starRandom() * 1.6,
        phase: starRandom() * Math.PI * 2,
      });
    }
    world.state = {
      time: 0,
      score: 0,
      mult: COMBO.start,
      lives: LIVES_START,
      bombs: BOMBS_START,
      wave: 1,
      waveState: 'banner',
      waveT: WAVE.bannerSeconds,
      spawnQueue: [],
      spawnT: 0,
      player: {
        x: FIELD.width / 2,
        y: FIELD.height - 120,
        vx: 0,
        vy: 0,
        radius: PLAYER.radius,
        angle: -Math.PI / 2,
        fireT: 0,
        invuln: 0,
        shield: false,
        rapidT: 0,
        alive: true,
      },
      bullets: [],
      ebullets: [],
      enemies: [],
      particles: [],
      floats: [],
      pickups: [],
      stars,
      shake: 0,
      flash: 0,
      kills: 0,
      grazeCount: 0,
      lastDeath: '',
      over: false,
      bossSpawned: false,
    };
    world.events = [];
    return world.state;
  };
  world.reset();
  return world;
}

function burst(state, random, x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    if (state.particles.length >= POOL.particles) return;
    const a = random() * Math.PI * 2;
    const v = speed * (0.3 + random() * 0.7);
    state.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life: 0.35 + random() * 0.45,
      maxLife: 0.8,
      size: 1.5 + random() * 2.5,
      color,
    });
  }
}

function floatText(state, x, y, text, color) {
  if (state.floats.length >= POOL.floats) state.floats.shift();
  state.floats.push({ x, y, text, color, life: 0.9 });
}

function addScore(state, base) {
  const gained = Math.round(base * state.mult);
  state.score += gained;
  return gained;
}

function killEnemy(world, enemy, award) {
  const { state, random } = world;
  const def = ENEMY[enemy.kind];
  burst(state, random, enemy.x, enemy.y, defColor(enemy.kind), enemy.kind === KIND_BOSS ? 60 : 16, enemy.kind === KIND_BOSS ? 320 : 220);
  if (award) {
    const gained = addScore(state, def.points);
    floatText(state, enemy.x, enemy.y - 10, `+${gained}`, '#eef1f5');
    state.mult = Math.min(COMBO.max, state.mult + COMBO.perKill);
  }
  state.kills += 1;
  world.events.push(EVENT_KILL);
  if (enemy.kind === KIND_SPLITTER) {
    for (let i = 0; i < ENEMY.splitter.shards; i += 1) {
      if (state.enemies.length >= POOL.enemies) break;
      const a = (i / ENEMY.splitter.shards) * Math.PI * 2 + random() * 0.6;
      const shard = makeEnemy(KIND_SHARD, enemy.x, enemy.y, state.wave, random);
      shard.vx = Math.cos(a) * ENEMY.shard.speed;
      shard.vy = Math.sin(a) * ENEMY.shard.speed;
      state.enemies.push(shard);
    }
  }
  if (enemy.kind === KIND_BOSS) {
    state.shake = Math.max(state.shake, 18);
    state.flash = 0.3;
  }
  maybeDropPickup(world, enemy);
}

function defColor(kind) {
  if (kind === 'drifter') return '#ff4fd8';
  if (kind === 'weaver') return '#ffb02e';
  if (kind === 'splitter' || kind === 'shard') return '#59f2a6';
  if (kind === 'orbiter') return '#b78cff';
  return '#ff3b5c';
}

function maybeDropPickup(world, enemy) {
  const { state, random } = world;
  if (enemy.kind === KIND_SHARD) return;
  if (random() >= PICKUP.dropChance) return;
  if (state.pickups.length >= POOL.pickups) return;
  let kind = 'shield';
  const roll = random();
  if (roll < PICKUP.lifeChance && state.lives < 5) kind = 'life';
  else if (roll < 0.35) kind = 'rapid';
  else if (roll < 0.6) kind = 'bomb';
  else kind = 'shield';
  state.pickups.push({
    kind,
    x: enemy.x,
    y: enemy.y,
    vx: 0,
    vy: PICKUP.driftSpeed,
    life: PICKUP.lifeSeconds,
    t: 0,
  });
}

function hitPlayer(world, cause) {
  const { state, random } = world;
  const player = state.player;
  if (player.invuln > 0 || state.over) return;
  if (player.shield) {
    player.shield = false;
    player.invuln = 1.0;
    burst(state, random, player.x, player.y, '#7dffd4', 20, 240);
    floatText(state, player.x, player.y - 24, 'SHIELD DOWN', '#7dffd4');
    world.events.push(EVENT_HIT);
    return;
  }
  state.lives -= 1;
  state.mult = COMBO.start;
  state.lastDeath = cause;
  state.shake = 16;
  burst(state, random, player.x, player.y, '#37f2ff', 40, 320);
  burst(state, random, player.x, player.y, '#ff5470', 24, 200);
  world.events.push(EVENT_HIT);
  if (state.lives <= 0) {
    state.over = true;
    state.player.alive = false;
    world.events.push(EVENT_OVER);
    return;
  }
  player.invuln = PLAYER.invulnerable;
  // Clear nearby bullets so the respawn is survivable: a clear reason, a fair restart.
  state.ebullets = state.ebullets.filter((b) => Math.hypot(b.x - player.x, b.y - player.y) > 260);
}

function fireBomb(world) {
  const { state, random } = world;
  if (state.bombs <= 0 || state.over) return;
  state.bombs -= 1;
  state.flash = 0.35;
  state.shake = Math.max(state.shake, 12);
  for (const b of state.ebullets) burst(state, random, b.x, b.y, '#ff8a3d', 2, 120);
  state.ebullets = [];
  for (const enemy of [...state.enemies]) {
    enemy.hp -= 3;
    enemy.flash = 0.1;
    if (enemy.hp <= 0) killEnemy(world, enemy, true);
  }
  state.enemies = state.enemies.filter((e) => e.hp > 0);
  world.events.push(EVENT_BOMB);
}

/**
 * Advance the world one fixed step. `input` is { move: {x, y}, aim: {x, y} | null,
 * bomb: boolean, firing: boolean }. Returns the events this step raised; the
 * caller drains them for sound. Returns a bitmask-free list of event names.
 */
export function stepWorld(world, dt, input) {
  const { state, random } = world;
  const events = world.events;
  events.length = 0;
  if (state.over) {
    state.time += dt;
    updateParticles(state, dt);
    updateFloats(state, dt);
    state.shake = Math.max(0, state.shake - dt * 30);
    return events;
  }
  state.time += dt;
  const player = state.player;

  // --- waves ---
  if (state.waveState === 'banner' || state.waveState === 'clear') {
    state.waveT -= dt;
    if (state.waveT <= 0) {
      if (state.waveState === 'clear') {
        state.wave += 1;
        state.waveState = 'banner';
        state.waveT = WAVE.bannerSeconds;
      } else {
        state.waveState = 'active';
        state.spawnQueue = waveQueue(state.wave, random);
        state.spawnT = 0.4;
        state.bossSpawned = state.spawnQueue.includes(KIND_BOSS);
        events.push(EVENT_WAVE_START);
        if (state.bossSpawned) events.push(EVENT_BOSS);
      }
    }
  } else if (state.waveState === 'active') {
    state.spawnT -= dt;
    if (state.spawnT <= 0 && state.spawnQueue.length > 0) {
      const kind = state.spawnQueue.shift();
      const at = spawnPoint(kind, player, random);
      state.enemies.push(makeEnemy(kind, at.x, at.y, state.wave, random));
      state.spawnT = spawnInterval(state.wave);
    } else if (state.spawnQueue.length === 0 && state.enemies.length === 0) {
      const bonus = WAVE.clearBonusPerWave * state.wave;
      state.score += bonus;
      state.bombs = Math.min(BOMBS_MAX, state.bombs + 1);
      floatText(state, FIELD.width / 2, FIELD.height / 2 - 40, `WAVE ${state.wave} CLEAR  +${bonus}`, '#ffd94d');
      state.waveState = 'clear';
      state.waveT = 2.2;
      events.push(EVENT_WAVE_CLEAR);
    }
  }

  // --- player movement ---
  const accel = PLAYER.accel;
  player.vx += input.move.x * accel * dt;
  player.vy += input.move.y * accel * dt;
  const damp = Math.exp(-PLAYER.friction * dt);
  player.vx *= damp;
  player.vy *= damp;
  const speed = Math.hypot(player.vx, player.vy);
  const maxSpeed = PLAYER.speed;
  if (speed > maxSpeed) {
    player.vx = (player.vx / speed) * maxSpeed;
    player.vy = (player.vy / speed) * maxSpeed;
  }
  player.x = Math.max(player.radius, Math.min(FIELD.width - player.radius, player.x + player.vx * dt));
  player.y = Math.max(player.radius, Math.min(FIELD.height - player.radius, player.y + player.vy * dt));
  if (player.invuln > 0) player.invuln -= dt;
  if (player.rapidT > 0) player.rapidT -= dt;

  // --- aim: mouse, else nearest enemy, else keep the last angle ---
  let aimX = null;
  let aimY = null;
  if (input.aim !== null && input.aim !== undefined) {
    aimX = input.aim.x;
    aimY = input.aim.y;
  } else {
    let nearest = null;
    let nearestD = Infinity;
    for (const e of state.enemies) {
      const d = Math.hypot(e.x - player.x, e.y - player.y);
      if (d < nearestD) { nearestD = d; nearest = e; }
    }
    if (nearest !== null) { aimX = nearest.x; aimY = nearest.y; }
  }
  if (aimX !== null) player.angle = Math.atan2(aimY - player.y, aimX - player.x);

  // --- player fire ---
  player.fireT -= dt;
  const interval = player.rapidT > 0 ? PLAYER.rapidInterval : PLAYER.fireInterval;
  if (input.firing && player.fireT <= 0 && state.enemies.length > 0) {
    player.fireT = interval;
    if (state.bullets.length < POOL.bullets) {
      const spread = player.rapidT > 0 ? 0.09 : 0;
      const a = player.angle + (random() - 0.5) * spread;
      state.bullets.push({
        x: player.x + Math.cos(player.angle) * 22,
        y: player.y + Math.sin(player.angle) * 22,
        vx: Math.cos(a) * PLAYER.bulletSpeed,
        vy: Math.sin(a) * PLAYER.bulletSpeed,
        radius: 5,
      });
      events.push(EVENT_SHOOT);
    }
  }

  if (input.bomb) fireBomb(world);

  // --- enemies ---
  for (const enemy of state.enemies) {
    if (enemy.spawnT > 0) { enemy.spawnT -= dt; continue; }
    if (enemy.flash > 0) enemy.flash -= dt;
    const shots = steerEnemy(enemy, player, dt, random);
    for (const s of shots) {
      if (state.ebullets.length >= POOL.enemyBullets) break;
      state.ebullets.push({ x: s.x, y: s.y, vx: s.vx, vy: s.vy, radius: 7, grazed: false });
    }
  }

  // --- player bullets ---
  for (const b of state.bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }
  state.bullets = state.bullets.filter((b) => b.x > -20 && b.x < FIELD.width + 20 && b.y > -20 && b.y < FIELD.height + 20);

  // --- enemy bullets ---
  for (const b of state.ebullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }
  state.ebullets = state.ebullets.filter((b) => b.x > -30 && b.x < FIELD.width + 30 && b.y > -30 && b.y < FIELD.height + 30);

  // --- bullet vs enemy ---
  for (const b of state.bullets) {
    for (const enemy of state.enemies) {
      if (enemy.hp <= 0 || enemy.spawnT > 0) continue;
      const d = Math.hypot(b.x - enemy.x, b.y - enemy.y);
      if (d < b.radius + enemy.radius) {
        b.dead = true;
        enemy.hp -= 1;
        enemy.flash = 0.09;
        burst(state, random, b.x, b.y, '#aef6ff', 3, 140);
        if (enemy.hp <= 0) killEnemy(world, enemy, true);
        break;
      }
    }
  }
  state.bullets = state.bullets.filter((b) => !b.dead);
  state.enemies = state.enemies.filter((e) => e.hp > 0);

  // --- enemy bullets vs player: graze first, then hit ---
  for (const b of state.ebullets) {
    const d = Math.hypot(b.x - player.x, b.y - player.y);
    if (d < PLAYER.grazeRadius + b.radius && !b.grazed && d >= player.radius + b.radius) {
      b.grazed = true;
      state.grazeCount += 1;
      const gained = addScore(state, SCORE.graze);
      floatText(state, player.x + 18, player.y - 18, `GRAZE +${gained}`, '#ffd94d');
      events.push(EVENT_GRAZE);
    }
    if (d < player.radius + b.radius - 2) {
      b.dead = true;
      hitPlayer(world, 'CAUGHT BY AN ORB');
      if (state.over) break;
    }
  }
  state.ebullets = state.ebullets.filter((b) => !b.dead);

  // --- enemies vs player: ramming ---
  if (!state.over) {
    for (const enemy of state.enemies) {
      if (enemy.spawnT > 0) continue;
      const d = Math.hypot(enemy.x - player.x, enemy.y - player.y);
      if (d < enemy.radius + player.radius - 2) {
        enemy.hp = 0;
        killEnemy(world, enemy, false);
        hitPlayer(world, `RAMMED BY A ${KIND_LABEL[enemy.kind]}`);
        break;
      }
    }
    state.enemies = state.enemies.filter((e) => e.hp > 0);
  }

  // --- pickups ---
  for (const p of state.pickups) {
    p.t += dt;
    p.life -= dt;
    const dx = player.x - p.x;
    const dy = player.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < PICKUP.magnetRadius) {
      p.vx = (dx / (d || 1)) * PICKUP.magnetSpeed;
      p.vy = (dy / (d || 1)) * PICKUP.magnetSpeed;
    } else {
      p.vx *= 0.98;
      p.vy = PICKUP.driftSpeed;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (d < player.radius + PICKUP.radius) {
      p.dead = true;
      applyPickup(world, p);
    }
  }
  state.pickups = state.pickups.filter((p) => !p.dead && p.life > 0 && p.y < FIELD.height + 30);

  updateParticles(state, dt);
  updateFloats(state, dt);
  state.shake = Math.max(0, state.shake - dt * 30);
  state.flash = Math.max(0, state.flash - dt * 1.4);
  return events;
}

function applyPickup(world, p) {
  const { state } = world;
  const player = state.player;
  const gained = addScore(state, SCORE.pickup);
  if (p.kind === 'shield') {
    player.shield = true;
    floatText(state, player.x, player.y - 26, `SHIELD +${gained}`, '#7dffd4');
  } else if (p.kind === 'rapid') {
    player.rapidT = PICKUP.rapidSeconds;
    floatText(state, player.x, player.y - 26, `RAPID FIRE +${gained}`, '#ffd94d');
  } else if (p.kind === 'bomb') {
    state.bombs = Math.min(BOMBS_MAX, state.bombs + 1);
    floatText(state, player.x, player.y - 26, `BOMB +1 +${gained}`, '#ff8a3d');
  } else if (p.kind === 'life') {
    state.lives = Math.min(5, state.lives + 1);
    floatText(state, player.x, player.y - 26, `EXTRA SHIP +${gained}`, '#ff6fa5');
  }
  world.events.push(EVENT_PICKUP);
}

function updateParticles(state, dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.98;
    p.vy *= 0.98;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function updateFloats(state, dt) {
  for (const f of state.floats) {
    f.y -= 34 * dt;
    f.life -= dt;
  }
  state.floats = state.floats.filter((f) => f.life > 0);
}

export { STEP };
