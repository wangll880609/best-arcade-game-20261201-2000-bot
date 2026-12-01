// VOIDBREAKER tuning: every number and colour in one place. The playfield is a
// fixed 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 17,
  speed: 340,
  accel: 2600,
  friction: 6.5,
  fireInterval: 0.14,
  rapidInterval: 0.075,
  bulletSpeed: 640,
  invulnerable: 2.0,
  grazeRadius: 34,
};

export const LIVES_START = 3;
export const LIVES_MAX = 5;
export const BOMBS_START = 3;
export const BOMBS_MAX = 5;

/** Points per kill, before the combo multiplier. */
export const SCORE = {
  drifter: 100,
  weaver: 150,
  splitter: 200,
  shard: 50,
  orbiter: 300,
  boss: 2000,
  graze: 25,
  waveClear: 500,
  pickup: 50,
};

/** Combo multiplier: +0.25 per kill, up to x8, lost on a hit. */
export const COMBO = { perKill: 0.25, max: 8, start: 1 };

/** A wave lasts until its spawn queue is empty and every enemy is dead. */
export const WAVE = {
  bannerSeconds: 2.5,
  clearBonusPerWave: 500,
  /** Enemies in wave n: base + perWave * (n - 1), plus the boss on every 5th wave. */
  baseCount: 6,
  perWave: 3,
  spawnInterval: 0.6,
  spawnIntervalMin: 0.3,
  intervalScale: 0.94,
};

/** Enemy kinds. speed is px/s; hp is hits; fireInterval is seconds between shots (0 = never). */
export const ENEMY = {
  drifter: { radius: 20, speed: 95, hp: 1, points: 100, fireInterval: 0 },
  weaver: { radius: 19, speed: 130, hp: 2, points: 150, fireInterval: 3.0, orbSpeed: 140 },
  splitter: { radius: 25, speed: 75, hp: 2, points: 200, fireInterval: 0, shards: 3 },
  shard: { radius: 11, speed: 230, hp: 1, points: 50, fireInterval: 0 },
  orbiter: { radius: 21, speed: 150, hp: 3, points: 300, fireInterval: 2.6, orbSpeed: 160, orbitRadius: 190 },
  boss: { radius: 60, speed: 55, hp: 42, points: 2000, fireInterval: 1.6, orbSpeed: 190 },
};

export const PICKUP = {
  radius: 13,
  magnetRadius: 110,
  magnetSpeed: 260,
  driftSpeed: 40,
  lifeSeconds: 9,
  dropChance: 0.12,
  lifeChance: 0.02,
  rapidSeconds: 10,
};

export const BOMB = { damage: 3, clearRadius: 0 };

/** How many bullets, enemies, particles and popups can exist at once; pools are allocated once. */
export const POOL = { bullets: 96, enemyBullets: 160, enemies: 48, particles: 320, floats: 32, pickups: 12 };

export const PALETTE = {
  backdrop: '#070512',
  nebulaA: '#1c0b33',
  nebulaB: '#0d1233',
  star: '#cdd7ff',
  player: '#37f2ff',
  playerCore: '#eafcff',
  bullet: '#aef6ff',
  drifter: '#ff4fd8',
  weaver: '#ffb02e',
  splitter: '#59f2a6',
  shard: '#8dffc9',
  orbiter: '#b78cff',
  boss: '#ff3b5c',
  enemyBullet: '#ff5d7a',
  shield: '#7dffd4',
  rapid: '#ffd94d',
  bomb: '#ff8a3d',
  life: '#ff6fa5',
  panel: '#14102a',
  panelEdge: '#3a2d6b',
  text: '#eef1f5',
  muted: '#9a94b8',
  danger: '#ff5470',
  gold: '#ffd94d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'voidbreaker.best';
