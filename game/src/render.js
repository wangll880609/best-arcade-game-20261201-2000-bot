// Canvas renderer: the void, the ships, the HUD and the four screens. The game
// is drawn in a fixed 1280x720 logical area scaled to the window, so the
// screenshots and the player's window show the same frame. The HUD is the
// arcade cabinet at a glance: score across the top, lives in a corner, the
// wave number, and a game over that shows the final score.

import { FIELD, FONT, PALETTE } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Seconds a wave banner takes to fade in. */
const WAVE_BANNER_FADE = 2.5;

function fmtScore(n) {
  return String(Math.max(0, Math.floor(n))).padStart(7, '0');
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let view = { scale: 1, ox: 0, oy: 0, w: 0, h: 0 };

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const scale = Math.min(w / FIELD.width, h / FIELD.height);
    view = {
      scale: scale * dpr,
      ox: (w * dpr - FIELD.width * scale * dpr) / 2,
      oy: (h * dpr - FIELD.height * scale * dpr) / 2,
      w: w * dpr,
      h: h * dpr,
    };
    return view;
  }

  function toField(cssX, cssY) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    return {
      x: (cssX * dpr - view.ox) / view.scale,
      y: (cssY * dpr - view.oy) / view.scale,
    };
  }

  function drawBackground(state) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.backdrop);
    g.addColorStop(0.55, PALETTE.nebulaA);
    g.addColorStop(1, PALETTE.nebulaB);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Two slow nebula glows, fixed in the void.
    nebula(300, 180, 420, 'rgba(88, 40, 160, 0.28)');
    nebula(1020, 560, 460, 'rgba(20, 60, 140, 0.24)');
    nebula(760, 120, 300, 'rgba(160, 30, 110, 0.18)');
    for (const s of state.stars) {
      const tw = 0.55 + 0.45 * Math.sin(state.time * 1.7 + s.phase);
      ctx.globalAlpha = tw * s.layer;
      ctx.fillStyle = PALETTE.star;
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }

  function nebula(x, y, r, color) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function drawShipShape(x, y, angle, radius, color, core) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(radius + 6, 0);
    ctx.lineTo(-radius * 0.8, radius * 0.75);
    ctx.lineTo(-radius * 0.35, 0);
    ctx.lineTo(-radius * 0.8, -radius * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(radius * 0.25, 0, radius * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPlayer(state) {
    const p = state.player;
    if (!p.alive) return;
    if (p.invuln > 0 && Math.floor(state.time * 12) % 2 === 0) return;
    // Engine flame, flickering with speed.
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > 40) {
      const flame = 10 + Math.sin(state.time * 31) * 4 + speed * 0.02;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      ctx.fillStyle = 'rgba(255, 176, 46, 0.85)';
      ctx.beginPath();
      ctx.moveTo(-p.radius * 0.8, 0);
      ctx.lineTo(-p.radius * 0.8 - flame, 5);
      ctx.lineTo(-p.radius * 0.8 - flame, -5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    drawShipShape(p.x, p.y, p.angle, p.radius, PALETTE.player, PALETTE.playerCore);
    if (p.shield) {
      ctx.save();
      ctx.strokeStyle = PALETTE.shield;
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(state.time * 6);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawEnemy(e, time) {
    const alpha = e.spawnT > 0 ? 1 - e.spawnT / 0.5 : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0.15, alpha);
    if (e.spawnT > 0) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius + (0.5 - e.spawnT) * 40, 0, Math.PI * 2);
      ctx.stroke();
    }
    const flash = e.flash > 0;
    if (e.kind === 'drifter') {
      diamond(e.x, e.y, e.radius, e.angle, flash ? '#ffffff' : PALETTE.drifter);
    } else if (e.kind === 'weaver') {
      triangle(e.x, e.y, e.radius, e.angle, flash ? '#ffffff' : PALETTE.weaver);
    } else if (e.kind === 'splitter') {
      hexagon(e.x, e.y, e.radius, e.angle, flash ? '#ffffff' : PALETTE.splitter);
      ctx.fillStyle = 'rgba(7,5,18,0.85)';
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius * 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'shard') {
      triangle(e.x, e.y, e.radius, e.angle, flash ? '#ffffff' : PALETTE.shard);
    } else if (e.kind === 'orbiter') {
      ctx.strokeStyle = flash ? '#ffffff' : PALETTE.orbiter;
      ctx.lineWidth = 3;
      ctx.shadowColor = PALETTE.orbiter;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = PALETTE.orbiter;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'boss') {
      // Hit flash is a translucent wash over the red, never a white-out: the
      // boss is shot several times a second, and a full white flash would hide it.
      hexagon(e.x, e.y, e.radius, Math.sin(time * 0.8) * 0.3, PALETTE.boss);
      if (flash) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        hexagon(e.x, e.y, e.radius, Math.sin(time * 0.8) * 0.3, '#ffffff');
        ctx.restore();
      }
      const pulse = 0.6 + 0.4 * Math.sin(time * 5);
      ctx.fillStyle = `rgba(255, 255, 255, ${pulse})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius * 0.3, 0, Math.PI * 2);
      ctx.fill();
      // Health arc above the boss.
      ctx.strokeStyle = PALETTE.boss;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius + 12, -Math.PI / 2, -Math.PI / 2 + (e.hp / e.maxHp) * Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function diamond(x, y, r, angle, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(0, r * 0.7);
    ctx.lineTo(-r, 0);
    ctx.lineTo(0, -r * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function triangle(x, y, r, angle, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(-r * 0.8, r * 0.8);
    ctx.lineTo(-r * 0.8, -r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function hexagon(x, y, r, angle, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPickup(p, time) {
    const bob = Math.sin(time * 4 + p.x) * 3;
    const colors = { shield: PALETTE.shield, rapid: PALETTE.rapid, bomb: PALETTE.bomb, life: PALETTE.life };
    const color = colors[p.kind] || '#ffffff';
    const blink = p.life < 2 ? (Math.floor(time * 8) % 2 === 0 ? 1 : 0.25) : 1;
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = color;
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = { shield: 'S', rapid: 'R', bomb: 'B', life: '+1' }[p.kind] || '?';
    ctx.fillText(label, p.x, p.y + bob + 0.5);
    ctx.restore();
  }

  function drawHud(state, best) {
    // Top bar.
    ctx.fillStyle = 'rgba(10, 7, 24, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, 76);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 76.5);
    ctx.lineTo(FIELD.width, 76.5);
    ctx.stroke();

    ctx.textBaseline = 'middle';
    // Wave, top left.
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText('WAVE', 24, 26);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText(String(state.wave).padStart(2, '0'), 24, 50);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText(state.waveState === 'active' ? `${state.enemies.length + state.spawnQueue.length} HOSTILE` : ' ', 76, 50);

    // Score, top centre.
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText('SCORE', FIELD.width / 2, 22);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 32px ${FONT}`;
    ctx.fillText(fmtScore(state.score), FIELD.width / 2, 48);
    if (state.mult > 1) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText(`COMBO x${state.mult.toFixed(2)}`, FIELD.width / 2, 70);
    }

    // Lives, top right, as ship icons; best score beneath.
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText('SHIPS', FIELD.width - 24, 22);
    for (let i = 0; i < state.lives; i += 1) {
      const x = FIELD.width - 34 - i * 26;
      drawShipShape(x, 48, -Math.PI / 2, 9, PALETTE.player, PALETTE.playerCore);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText(`BEST ${fmtScore(Math.max(best, state.score))}`, FIELD.width - 24, 70);

    // Bombs, bottom left.
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText('BOMB  [SPACE]', 24, FIELD.height - 44);
    for (let i = 0; i < state.bombs; i += 1) {
      ctx.fillStyle = PALETTE.bomb;
      ctx.beginPath();
      ctx.arc(30 + i * 22, FIELD.height - 22, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    // Rapid-fire timer, bottom right.
    if (state.player.rapidT > 0) {
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.rapid;
      ctx.font = `bold 13px ${FONT}`;
      ctx.fillText('RAPID FIRE', FIELD.width - 24, FIELD.height - 44);
      ctx.fillStyle = 'rgba(255, 217, 77, 0.35)';
      ctx.fillRect(FIELD.width - 124, FIELD.height - 32, 100, 6);
      ctx.fillStyle = PALETTE.rapid;
      ctx.fillRect(FIELD.width - 124, FIELD.height - 32, 100 * (state.player.rapidT / 10), 6);
    }
    // Shield note, bottom right when no rapid timer.
    if (state.player.shield && state.player.rapidT <= 0) {
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.shield;
      ctx.font = `bold 13px ${FONT}`;
      ctx.fillText('SHIELD UP', FIELD.width - 24, FIELD.height - 30);
    }
  }

  function drawBanner(state) {
    if (state.waveState === 'banner') {
      const a = Math.min(1, (WAVE_BANNER_FADE - state.waveT) * 2 + 0.4);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 64px ${FONT}`;
      ctx.shadowColor = PALETTE.player;
      ctx.shadowBlur = 24;
      ctx.fillText(`WAVE ${state.wave}`, FIELD.width / 2, FIELD.height / 2 - 30);
      ctx.shadowBlur = 0;
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 18px ${FONT}`;
      ctx.fillText(state.wave % 5 === 0 ? 'VOIDMAW APPROACHES' : 'HOSTILES INBOUND', FIELD.width / 2, FIELD.height / 2 + 18);
      ctx.restore();
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(7, 5, 18, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 84px ${FONT}`;
    ctx.shadowColor = PALETTE.player;
    ctx.shadowBlur = 30;
    ctx.fillText('VOIDBREAKER', FIELD.width / 2, 240);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.drifter;
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('A NEON ARCADE SHOOTER', FIELD.width / 2, 286);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `17px ${FONT}`;
    ctx.fillText('WASD / ARROWS — FLY      MOUSE — AIM      SPACE — BOMB', FIELD.width / 2, 350);
    ctx.fillText('Your cannons fire on their own. Graze enemy fire for bonus points.', FIELD.width / 2, 380);
    ctx.fillText('Chain kills to raise your combo. One hit breaks it — and costs a ship.', FIELD.width / 2, 408);
    const pulse = 0.6 + 0.4 * Math.sin(state.time * 4);
    ctx.fillStyle = `rgba(238, 241, 245, ${pulse})`;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('PRESS SPACE OR CLICK TO START', FIELD.width / 2, 480);
    if (best > 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 18px ${FONT}`;
      ctx.fillText(`BEST  ${fmtScore(best)}`, FIELD.width / 2, 528);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText('P — PAUSE      M — MUTE', FIELD.width / 2, 580);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(7, 5, 18, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 56px ${FONT}`;
    ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 10);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `17px ${FONT}`;
    ctx.fillText('P OR ESC TO RESUME', FIELD.width / 2, FIELD.height / 2 + 34);
  }

  function drawOver(state, best, isNewBest) {
    ctx.fillStyle = 'rgba(7, 5, 18, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.danger;
    ctx.font = `bold 72px ${FONT}`;
    ctx.shadowColor = PALETTE.danger;
    ctx.shadowBlur = 24;
    ctx.fillText('GAME OVER', FIELD.width / 2, 210);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 16px ${FONT}`;
    ctx.fillText('FINAL SCORE', FIELD.width / 2, 268);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 56px ${FONT}`;
    ctx.fillText(fmtScore(state.score), FIELD.width / 2, 322);
    if (isNewBest) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 22px ${FONT}`;
      ctx.fillText('★ NEW BEST ★', FIELD.width / 2, 366);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `17px ${FONT}`;
    ctx.fillText(`WAVE ${state.wave}  ·  ${state.kills} KILLS  ·  ${state.grazeCount} GRAZES`, FIELD.width / 2, 412);
    if (state.lastDeath) {
      ctx.fillStyle = PALETTE.danger;
      ctx.font = `bold 18px ${FONT}`;
      ctx.fillText(state.lastDeath, FIELD.width / 2, 448);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText(`BEST  ${fmtScore(best)}`, FIELD.width / 2, 490);
    const pulse = 0.6 + 0.4 * Math.sin(state.time * 4);
    ctx.fillStyle = `rgba(238, 241, 245, ${pulse})`;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('SPACE — INSTANT RESTART', FIELD.width / 2, 552);
  }

  function draw(state, screen, best, opts = {}) {
    resize();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
    // Screen shake.
    if (state.shake > 0.5) {
      const s = state.shake;
      ctx.translate((Math.sin(state.time * 91) * s) / 2, (Math.cos(state.time * 113) * s) / 2);
    }
    drawBackground(state);
    // Bullets under the ships.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of state.bullets) {
      ctx.fillStyle = PALETTE.bullet;
      ctx.shadowColor = PALETTE.bullet;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const b of state.ebullets) {
      ctx.fillStyle = PALETTE.enemyBullet;
      ctx.shadowColor = PALETTE.enemyBullet;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    for (const p of state.pickups) drawPickup(p, state.time);
    for (const e of state.enemies) drawEnemy(e, state.time);
    drawPlayer(state);
    // Floating score popups.
    ctx.textAlign = 'center';
    for (const f of state.floats) {
      ctx.globalAlpha = Math.max(0, f.life / 0.9);
      ctx.fillStyle = f.color;
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    // Aim crosshair when the mouse is in play.
    if (opts.aimCss && screen === SCREEN_PLAY) {
      const a = toField(opts.aimCss.x, opts.aimCss.y);
      ctx.strokeStyle = 'rgba(174, 246, 255, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 9, 0, Math.PI * 2);
      ctx.moveTo(a.x - 13, a.y);
      ctx.lineTo(a.x - 5, a.y);
      ctx.moveTo(a.x + 5, a.y);
      ctx.lineTo(a.x + 13, a.y);
      ctx.moveTo(a.x, a.y - 13);
      ctx.lineTo(a.x, a.y - 5);
      ctx.moveTo(a.x, a.y + 5);
      ctx.lineTo(a.x, a.y + 13);
      ctx.stroke();
    }
    if (screen !== SCREEN_TITLE) drawHud(state, best);
    drawBanner(state);
    if (state.flash > 0) {
      ctx.fillStyle = `rgba(255, 240, 200, ${state.flash * 0.9})`;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best, opts.isNewBest === true);
    if (opts.muted) {
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 12px ${FONT}`;
      ctx.fillText('MUTED (M)', 24, FIELD.height - 66);
    }
  }

  return { draw, resize, toField };
}
