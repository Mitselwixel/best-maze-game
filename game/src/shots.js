// Deterministic screenshot scenes behind ?shot=start|play|mid|end&seed=N.
// Each scene plays the real rules forward with the same BFS pathfinding a
// clicking player uses — walking to Moon Shards, revealing the lantern map,
// laying the golden trail — then freezes the clock at a believable value.
// The same seed always stages the identical frame.

import { HINT_SECONDS } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './state.js';

export const SHOT_NAMES = ['start', 'play', 'mid', 'end'];
export const SHOT_CLOCK_SECONDS = 1.234; // fixed animation phase for stills

/** Instantly walk the keeper along the shortest path, applying real rules. */
function walkTo(game, target, fraction = 1) {
  const path = game.maze.findPath(game.player.x, game.player.y, target.x, target.y);
  if (!path) return;
  const steps = Math.max(0, Math.floor((path.length - 1) * fraction));
  for (let i = 1; i <= steps; i += 1) {
    game.player = { x: path[i].x, y: path[i].y };
    game.steps += 1;
    game.onArrive();
    if (game.screen === SCREEN_WIN) break;
  }
  game.renderPos = { ...game.player };
  game.moveFrom = { ...game.player };
  game.moveProgress = 1;
  game.moveQueue = [];
}

function nearestShard(game) {
  let best = null;
  let bestLength = Infinity;
  for (const shard of game.shards) {
    if (shard.taken) continue;
    const path = game.maze.findPath(game.player.x, game.player.y, shard.x, shard.y);
    if (path && path.length < bestLength) {
      best = shard;
      bestLength = path.length;
    }
  }
  return best;
}

/** Stage `game` (already dealt from the shot seed) into the named scene. */
export function stageShot(name, game) {
  game.message = '';
  game.messageTimer = 0;
  if (name === 'start' || !SHOT_NAMES.includes(name)) {
    game.screen = SCREEN_TITLE;
    game.elapsed = 0;
    return game;
  }
  game.screen = SCREEN_PLAY;
  if (name === 'play') {
    walkTo(game, nearestShard(game));            // collect shard 1
    walkTo(game, nearestShard(game), 0.3);       // head toward shard 2
    game.elapsed = 38;
  } else if (name === 'mid') {
    walkTo(game, nearestShard(game));            // shard 1
    walkTo(game, nearestShard(game));            // shard 2
    walkTo(game, nearestShard(game), 0.35);      // en route to shard 3
    const path = game.useHint();                 // breadcrumb trail glowing
    if (path) game.hintTimer = HINT_SECONDS;
    game.elapsed = 96;
  } else if (name === 'end') {
    for (let i = 0; i < 3; i += 1) walkTo(game, nearestShard(game));
    walkTo(game, game.exit);                     // through the open gate
    game.elapsed = 148;
    game.bestSeconds = 148;
    game.screen = SCREEN_WIN;
  }
  game.message = '';
  game.messageTimer = 0;
  game.sparkles = [];
  return game;
}
