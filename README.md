# ✦ Lumen Maze — a moonlit crystal labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Mitselwixel/best-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Mitselwixel/best-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Entered in the make.fun bounty [Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200).

A complete, original maze game for the desktop browser. You are the lantern
keeper, a glowing firefly orb lost in a procedurally generated crystal
labyrinth under a starry sky. Gather the **3 Moon Shards** hidden in the dead
ends to unseal the **Exit Gate**, then escape — against the clock, with your
steps counted and the map filling in as your lantern reveals it.

## How to play

- **Arrows / WASD** — walk cell to cell (hold to keep walking)
- **Mouse click** — click any cell and the keeper pathfinds (BFS) and walks there
- **H** — spend one of 3 hints: a glowing breadcrumb trail to the nearest
  Moon Shard (or the Exit Gate once it is open)
- **R** — deal a new maze (next seed) · **1 / 2 / 3** — Easy / Normal / Hard
- **P** — pause · **M** — mute the synthesized chimes
- **Enter / Space** or the on-screen buttons — start / next maze

Your lantern permanently reveals the cells around you (watch **EXPLORED %**
and the minimap fill in), unvisited walls glimmer faintly so the whole maze
stays readable, and a golden trail marks everywhere you have walked. The HUD
tracks time, steps, shards, explored %, hints left and your best time
(kept in `localStorage`). Escaping earns a 1–3 star rating based on time and
hints spared.

## The maze

Each run is generated from a seed with an iterative recursive-backtracker,
then "braided" — some dead-end walls are knocked through so the labyrinth has
loops and real route choices. The Exit Gate sits at the cell farthest by
walking distance from the start; Moon Shards occupy far-apart dead ends.
Add `?seed=N` to the URL to replay an exact maze.

## Run it

Static files only, no build step, no network requests, no assets — all art is
canvas-drawn and all sound is WebAudio-synthesized:

```sh
python3 -m http.server -d game 8080
# open http://localhost:8080
```

Screenshot scenes (deterministic, same seed → same frame):
`?shot=start|play|mid|end&seed=7` — see `shots.json`.

Hand-in build (Node 22, standard library only):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `main.ts` — copies `game/` + `screenshots/` to the output dir, writes `dossier.json`
- `vendor/makefun-game.ts` — vendored make.fun dossier library (unmodified)
- `game/index.html` — the page; loads only files under `game/`
- `game/src/config.js` — stage layout, palette, difficulties
- `game/src/random.js` — seeded RNG (mulberry32)
- `game/src/maze.js` — generation, braiding, BFS pathfinding, objective placement
- `game/src/state.js` — run state: lantern fog-of-war, trail, counters, win rating
- `game/src/render.js` — canvas art: crystal walls, HUD, minimap, overlays
- `game/src/input.js` — keyboard + mouse controls
- `game/src/audio.js` — synthesized WebAudio chimes
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/main.js` — wiring and the animation loop
- `screenshots/` — real 1280×480 renders of the game

## Originality

Written from scratch for the make.fun "Make the best maze game" bounty: game
design, code, canvas art and synthesized audio are all original to this entry.
No external assets, fonts, libraries or network requests are used.
