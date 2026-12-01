// Synthesised sound effects, all WebAudio, no audio files. The context is created
// on the first user gesture (main.js calls unlock()), so the title screen stays
// silent until the player starts; every effect guards a missing context and is a
// no-op when muted or before unlock, which keeps the screenshot scenes silent too.

let ctx = null;
let master = null;
let muted = false;
let lastShoot = 0;

export function unlockAudio() {
  if (ctx !== null) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  try {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
}

export function setMuted(value) {
  muted = value;
  if (master !== null) master.gain.value = value ? 0 : 0.35;
}

export function isMuted() {
  return muted;
}

function tone({ type = 'square', from = 440, to = null, seconds = 0.08, volume = 0.2, when = 0 }) {
  if (ctx === null || master === null || muted) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t0);
  if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + seconds);
  gain.gain.setValueAtTime(volume, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.02);
}

function noise({ seconds = 0.2, volume = 0.3, from = 1200, to = 100 }) {
  if (ctx === null || master === null || muted) return;
  const t0 = ctx.currentTime;
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(from, t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + seconds);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start(t0);
}

/** Player shot: short bright blip, throttled so a full-auto stream never clips. */
export function sfxShoot() {
  if (ctx === null) return;
  const now = ctx.currentTime;
  if (now - lastShoot < 0.05) return;
  lastShoot = now;
  tone({ type: 'square', from: 880, to: 520, seconds: 0.06, volume: 0.08 });
}

export function sfxExplosion(big) {
  noise({ seconds: big ? 0.5 : 0.22, volume: big ? 0.4 : 0.22, from: 1600, to: 80 });
  tone({ type: 'sine', from: 160, to: 40, seconds: big ? 0.4 : 0.2, volume: 0.25 });
}

export function sfxGraze() {
  tone({ type: 'sine', from: 1560, to: 2100, seconds: 0.07, volume: 0.1 });
}

export function sfxPickup() {
  tone({ type: 'triangle', from: 660, seconds: 0.07, volume: 0.16 });
  tone({ type: 'triangle', from: 990, seconds: 0.09, volume: 0.16, when: 0.06 });
}

export function sfxHit() {
  noise({ seconds: 0.35, volume: 0.35, from: 900, to: 60 });
  tone({ type: 'sawtooth', from: 220, to: 40, seconds: 0.3, volume: 0.3 });
}

export function sfxWaveHorn() {
  tone({ type: 'triangle', from: 330, seconds: 0.12, volume: 0.18 });
  tone({ type: 'triangle', from: 495, seconds: 0.16, volume: 0.18, when: 0.1 });
}

export function sfxBomb() {
  noise({ seconds: 0.6, volume: 0.35, from: 2400, to: 50 });
  tone({ type: 'sine', from: 320, to: 30, seconds: 0.55, volume: 0.3 });
}

export function sfxGameOver() {
  tone({ type: 'triangle', from: 392, seconds: 0.18, volume: 0.2 });
  tone({ type: 'triangle', from: 311, seconds: 0.18, volume: 0.2, when: 0.18 });
  tone({ type: 'triangle', from: 233, seconds: 0.34, volume: 0.2, when: 0.36 });
}
