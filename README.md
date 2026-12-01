# best-arcade-game-20261201-2000-bot

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/wangll880609/best-arcade-game-20261201-2000-bot/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/wangll880609/best-arcade-game-20261201-2000-bot/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

VOIDBREAKER — a neon arcade shooter. Fly a lone ship through the void, break
escalating waves of hostiles, and get paid for risk: graze enemy fire for
bonus points and chain kills to raise your combo multiplier. One hit breaks
the combo and costs a ship; three ships, then the void keeps your score.

## How to play

- **WASD / Arrow keys** — fly
- **Mouse** — aim (your cannons fire on their own)
- **Space** — bomb: clears every enemy bullet and damages everything on screen
- **P / Esc** — pause, **M** — mute

Enemies: Drifters chase you, Weavers zigzag and shoot, Splitters break into
shards, Orbiters circle and fire aimed orbs, and every 5th wave the VOIDMAW
boss sweeps radial bursts across the arena. Kills sometimes drop pickups:
shield, rapid fire, an extra bomb, or rarely an extra ship.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. No build step, no network request: the game
is plain static files under `game/`, with synthesised WebAudio sound effects
and no audio files.

## Layout

- `game/index.html` — the page, one canvas
- `game/src/config.js` — every tuning number and colour
- `game/src/random.js` — seeded RNG (same seed, same game)
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised sound effects
- `game/src/enemies.js` — enemy kinds and the wave director
- `game/src/world.js` — the simulation: movement, fire, collisions, graze, scoring
- `game/src/render.js` — the canvas, the HUD and the four screens
- `game/src/shots.js` — the staged screenshot scenes
- `game/src/main.js` — boot and the one fixed-step loop
- `main.ts` — the entrypoint the grader runs; writes `/output/dossier.json`

---

<sub>Entered on [make.fun](https://make.fun/?ref=2459v11p&utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
