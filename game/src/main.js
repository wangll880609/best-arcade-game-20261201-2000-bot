// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play,
// paused and game over. Restarts are instant: one press starts a fresh world.
//
// ?seed=N fixes the falling pattern. ?shot=title|play|battle|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld,
  EVENT_BOMB,
  EVENT_BOSS,
  EVENT_GRAZE,
  EVENT_HIT,
  EVENT_KILL,
  EVENT_OVER,
  EVENT_PICKUP,
  EVENT_SHOOT,
  EVENT_WAVE_CLEAR,
  EVENT_WAVE_START,
  stepWorld,
} from './world.js';
import { ACTION_BOMB, ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { autopilot, stageShot } from './shots.js';
import {
  isMuted,
  setMuted,
  sfxBomb,
  sfxExplosion,
  sfxGameOver,
  sfxGraze,
  sfxHit,
  sfxPickup,
  sfxShoot,
  sfxWaveHorn,
  unlockAudio,
} from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, { isNewBest: scene.screen === SCREEN_OVER });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let isNewBest = false;
  let accumulator = 0;
  let last = performance.now();

  function playEvents(events) {
    for (const event of events) {
      if (event === EVENT_SHOOT) sfxShoot();
      else if (event === EVENT_KILL) sfxExplosion(false);
      else if (event === EVENT_GRAZE) sfxGraze();
      else if (event === EVENT_PICKUP) sfxPickup();
      else if (event === EVENT_HIT) sfxHit();
      else if (event === EVENT_BOMB) sfxBomb();
      else if (event === EVENT_WAVE_START || event === EVENT_WAVE_CLEAR || event === EVENT_BOSS) sfxWaveHorn();
      else if (event === EVENT_OVER) {
        sfxExplosion(true);
        sfxGameOver();
        if (world.state.score > best) {
          best = world.state.score;
          isNewBest = true;
          saveBest(best);
        }
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    accumulator += elapsed;

    let actions = input.takeActions();
    if (actions & ACTION_MUTE) setMuted(!isMuted());
    if (screen === SCREEN_TITLE) {
      // Space is the bomb in play and the start key on the menus.
      if (actions & (ACTION_CONFIRM | ACTION_BOMB)) {
        unlockAudio();
        world.reset();
        isNewBest = false;
        screen = SCREEN_PLAY;
      }
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) screen = SCREEN_PAUSED;
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) screen = SCREEN_PLAY;
    } else if (screen === SCREEN_OVER) {
      if (actions & (ACTION_CONFIRM | ACTION_BOMB)) {
        unlockAudio();
        world.reset();
        isNewBest = false;
        screen = SCREEN_PLAY;
      }
    }

    let steps = 0;
    while (accumulator >= STEP && steps < 5) {
      accumulator -= STEP;
      steps += 1;
      if (screen === SCREEN_PLAY) {
        const aimCss = input.aim();
        const aim = aimCss === null ? null : renderer.toField(aimCss.x, aimCss.y);
        const events = stepWorld(world, STEP, {
          move: input.move(),
          aim,
          bomb: (actions & ACTION_BOMB) !== 0,
          firing: true,
        });
        actions &= ~ACTION_BOMB;
        playEvents(events);
        if (world.state.over) screen = SCREEN_OVER;
      } else if (screen === SCREEN_TITLE) {
        // Attract mode: the void plays itself behind the title. A death restarts it.
        stepWorld(world, STEP, autopilot(world.state, 0.5, true));
        if (world.state.over) world.reset();
      }
    }
    if (steps === 5) accumulator = 0;

    const aimCss = input.aim();
    renderer.draw(world.state, screen, best, {
      aimCss,
      muted: isMuted(),
      isNewBest,
    });
    status.textContent =
      screen === SCREEN_TITLE
        ? 'VOIDBREAKER. Press Space to start.'
        : screen === SCREEN_OVER
          ? `Game over. Final score ${world.state.score}. Press Space to restart.`
          : `Score ${world.state.score}, wave ${world.state.wave}, ${world.state.lives} ships left.`;
  }

  requestAnimationFrame(frame);
}

if (shot !== null) runShot(shot);
else runGame();
