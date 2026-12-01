// The screenshot scenes behind ?shot=title|play|battle|end. Each one plays the
// real rules forward from a fresh world for a fixed stretch, steered by an
// autopilot that scores each way it could move by the danger ahead, so the
// frame is what a short game really looks like and the same seed always gives
// the same frame. The title scene plays behind the title screen; the end
// scene plays well first, then turns reckless, so its game over is earned.

import { FIELD, PLAYER, STEP } from './config.js';
import { KIND_BOSS } from './enemies.js';
import { stepWorld } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 6;
const BATTLE_LIMIT_SECONDS = 300;
const END_LIMIT_SECONDS = 600;
const DIRS = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * Of the nine ways to move, the one whose landing spot is furthest from the
 * danger ahead. `horizon` is how far ahead, in seconds, it looks: a good pilot
 * looks half a second ahead; a reckless one barely looks at all.
 */
export function autopilot(state, horizon, chasePickups) {
  const player = state.player;
  let best = DIRS[0];
  let bestScore = -Infinity;
  for (const [dx, dy] of DIRS) {
    const len = Math.hypot(dx, dy) || 1;
    const nx = Math.max(player.radius, Math.min(FIELD.width - player.radius, player.x + (dx / len) * PLAYER.speed * horizon));
    const ny = Math.max(player.radius, Math.min(FIELD.height - player.radius, player.y + (dy / len) * PLAYER.speed * horizon));
    let danger = 0;
    for (const b of state.ebullets) {
      const bx = b.x + b.vx * horizon;
      const by = b.y + b.vy * horizon;
      const d = Math.hypot(bx - nx, by - ny);
      if (d < 80) danger += (80 - d) * 2;
    }
    for (const e of state.enemies) {
      const d = Math.hypot(e.x - nx, e.y - ny);
      if (d < 130) danger += (130 - d) * 2.5;
    }
    let score = -danger;
    if (chasePickups) {
      let nearest = Infinity;
      for (const p of state.pickups) {
        const d = Math.hypot(p.x - nx, p.y - ny);
        if (d < nearest) nearest = d;
      }
      if (nearest !== Infinity) score -= nearest * 0.01;
    }
    score -= Math.hypot(nx - FIELD.width / 2, ny - FIELD.height / 2) * 0.002;
    if (score > bestScore) {
      bestScore = score;
      best = [dx, dy];
    }
  }
  const len = Math.hypot(best[0], best[1]) || 1;
  const crowded = state.ebullets.filter((b) => Math.hypot(b.x - player.x, b.y - player.y) < 120).length;
  return {
    move: { x: best[0] / len, y: best[1] / len },
    aim: null,
    bomb: crowded >= 6 && state.bombs > 0,
    firing: true,
  };
}

function playSteps(world, seconds, horizon, chasePickups) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, STEP, autopilot(world.state, horizon, chasePickups));
    if (world.state.over) break;
  }
}

/**
 * Play until the frame is busy (a live wave with at least 8 enemies on screen
 * and at least minBullets enemy bullets in flight), between minSeconds and
 * maxSeconds. Returns false when the pilot died before any busy frame, so the
 * caller can restage instead of handing back a dead world.
 */
function stageAction(world, minSeconds, maxSeconds, horizon, minBullets) {
  const maxSteps = Math.floor(maxSeconds / STEP);
  const minSteps = Math.floor(minSeconds / STEP);
  for (let i = 0; i < maxSteps; i += 1) {
    stepWorld(world, STEP, autopilot(world.state, horizon, true));
    if (world.state.over) return false;
    if (
      i >= minSteps &&
      world.state.waveState === 'active' &&
      world.state.enemies.length >= 8 &&
      world.state.ebullets.length >= minBullets
    ) return true;
  }
  return !world.state.over;
}

/**
 * The reckless pilot: it flies straight at the nearest enemy and never dodges,
 * so the end scene's game over is earned within seconds, not minutes.
 */
function suicidePilot(state) {
  const player = state.player;
  let nearest = null;
  let nearestD = Infinity;
  for (const e of state.enemies) {
    const d = Math.hypot(e.x - player.x, e.y - player.y);
    if (d < nearestD) { nearestD = d; nearest = e; }
  }
  if (nearest === null) return { move: { x: 0, y: -1 }, aim: null, bomb: false, firing: true };
  const dx = nearest.x - player.x;
  const dy = nearest.y - player.y;
  const len = Math.hypot(dx, dy) || 1;
  return { move: { x: dx / len, y: dy / len }, aim: null, bomb: false, firing: true };
}

/**
 * Set `world` to the named scene (title, play, battle or end; any other name is
 * title) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    // Up to three attempts: a busy frame with enemy fire in it, else a safer
    // pilot, else a shorter window. A dead frame is never handed back.
    if (!stageAction(world, 25, 60, 0.5, 3)) {
      world.reset();
      if (!stageAction(world, 25, 60, 0.7, 3)) {
        world.reset();
        stageAction(world, 20, 35, 0.7, 0);
      }
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'battle') {
    // The boss wave: wave 5 brings the VOIDMAW, the most dramatic frame in the game.
    const limit = Math.floor(BATTLE_LIMIT_SECONDS / STEP);
    for (let i = 0; i < limit; i += 1) {
      stepWorld(world, STEP, autopilot(world.state, 0.7, true));
      if (world.state.over) break;
      const boss = world.state.enemies.find((e) => e.kind === KIND_BOSS);
      if (boss && boss.spawnT <= 0 && boss.y >= 150 && world.state.enemies.length >= 4) break;
      if (world.state.wave >= 5 && world.state.waveState === 'active' && world.state.enemies.length >= 8) break;
    }
    if (!world.state.over) return { screen: SCREEN_PLAY, best: world.state.score };
    // The pilot died on the way to the boss: restage as a live wave-4 action
    // frame instead of handing back a dead one.
    world.reset();
    stageAction(world, 25, 45, 0.7, 0);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    playSteps(world, 20, 0.5, true);
    const limit = Math.floor(END_LIMIT_SECONDS / STEP);
    for (let i = 0; i < limit; i += 1) {
      stepWorld(world, STEP, suicidePilot(world.state));
      if (world.state.over) break;
    }
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  playSteps(world, TITLE_SECONDS, 0.5, true);
  return { screen: SCREEN_TITLE, best: 0 };
}
