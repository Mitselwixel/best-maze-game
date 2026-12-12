// Lumen Maze run state: the keeper, the lantern fog-of-war, the golden trail,
// Moon Shards, the Exit Gate, timer/steps/explored counters and win rating.
// Pure logic — rendering and input live in their own modules.

import {
  BEST_TIME_KEY, DIFFICULTIES, GLIMMER_RADIUS, HINTS_PER_RUN, HINT_SECONDS,
  LANTERN_RADIUS, MOVE_SECONDS, SHARD_COUNT,
} from './config.js';
import { Maze, cellKey, placeObjectives } from './maze.js';
import { SeededRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';

export class LumenMazeGame {
  constructor(seed = 1, difficultyId = 2) {
    this.seed = seed;
    this.difficulty = DIFFICULTIES.find((d) => d.id === difficultyId) ?? DIFFICULTIES[1];
    this.screen = SCREEN_TITLE;
    this.bestSeconds = loadBestSeconds();
    this.newRun(seed, this.difficulty.id);
  }

  newRun(seed, difficultyId = this.difficulty.id) {
    this.seed = seed;
    this.difficulty = DIFFICULTIES.find((d) => d.id === difficultyId) ?? DIFFICULTIES[1];
    const rng = new SeededRandom(`lumen-maze:${seed}:${this.difficulty.id}`);
    this.maze = new Maze(this.difficulty.cols, this.difficulty.rows, rng, this.difficulty.braid);
    this.start = { x: 0, y: this.maze.rows - 1 };
    const objectives = placeObjectives(this.maze, this.start, SHARD_COUNT, rng);
    this.exit = objectives.exit;
    this.shards = objectives.shards;

    this.player = { x: this.start.x, y: this.start.y };
    this.renderPos = { x: this.player.x, y: this.player.y }; // tweened, in cell units
    this.moveQueue = [];       // pending {x, y} cells (keyboard taps + click paths)
    this.moveProgress = 1;     // 0..1 through the current step tween
    this.moveFrom = { ...this.player };

    this.revealed = new Set(); // lantern-lit forever: the map that fills as you go
    this.glimpsed = new Set(); // dimly seen ring around the lantern
    this.trail = [{ ...this.player }]; // every cell stepped on, in order
    this.elapsed = 0;
    this.steps = 0;
    this.hintsLeft = HINTS_PER_RUN;
    this.hintsUsed = 0;
    this.hintPath = null;
    this.hintTimer = 0;
    this.message = '';
    this.messageTimer = 0;
    this.sparkles = [];        // shard/win particle bursts {x, y, vx, vy, life, hue}
    this.fxRandom = new SeededRandom(`fx:${seed}`);
    this.revealAround(this.player.x, this.player.y);
  }

  get shardsTaken() {
    return this.shards.filter((s) => s.taken).length;
  }

  get exitUnlocked() {
    return this.shardsTaken >= SHARD_COUNT;
  }

  get exploredPercent() {
    return Math.round((100 * this.revealed.size) / (this.maze.cols * this.maze.rows));
  }

  revealAround(cx, cy) {
    const reach = Math.ceil(GLIMMER_RADIUS);
    for (let y = cy - reach; y <= cy + reach; y += 1) {
      for (let x = cx - reach; x <= cx + reach; x += 1) {
        if (!this.maze.at(x, y)) continue;
        const d = Math.hypot(x - cx, y - cy);
        if (d <= LANTERN_RADIUS) this.revealed.add(cellKey(x, y));
        else if (d <= GLIMMER_RADIUS) this.glimpsed.add(cellKey(x, y));
      }
    }
  }

  /** Queue one keyboard step; returns false (a bump) when a wall blocks it. */
  queueStep(dx, dy) {
    const tail = this.moveQueue[this.moveQueue.length - 1] ?? this.player;
    if (!this.maze.canMove(tail.x, tail.y, dx, dy)) return false;
    if (this.moveQueue.length < 24) this.moveQueue.push({ x: tail.x + dx, y: tail.y + dy });
    return true;
  }

  /** Click-to-walk: BFS path from the keeper to the clicked cell. */
  queuePathTo(tx, ty) {
    const path = this.maze.findPath(this.player.x, this.player.y, tx, ty);
    if (!path || path.length < 2) return false;
    this.moveQueue = path.slice(1);
    return true;
  }

  /** Spend a hint: glowing breadcrumbs to the nearest shard, else the exit. */
  useHint() {
    if (this.hintsLeft <= 0) {
      this.say('No hints left — trust the lantern.');
      return null;
    }
    const targets = this.exitUnlocked
      ? [this.exit]
      : this.shards.filter((s) => !s.taken);
    let bestPath = null;
    for (const target of targets) {
      const path = this.maze.findPath(this.player.x, this.player.y, target.x, target.y);
      if (path && (!bestPath || path.length < bestPath.length)) bestPath = path;
    }
    if (!bestPath) return null;
    this.hintsLeft -= 1;
    this.hintsUsed += 1;
    this.hintPath = bestPath;
    this.hintTimer = HINT_SECONDS;
    return bestPath;
  }

  say(text) {
    this.message = text;
    this.messageTimer = 2.4;
  }

  burst(cellX, cellY, count, hue) {
    for (let i = 0; i < count; i += 1) {
      const angle = this.fxRandom.range(0, Math.PI * 2);
      const speed = this.fxRandom.range(0.6, 2.4);
      this.sparkles.push({
        x: cellX + 0.5, y: cellY + 0.5,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.7,
        life: this.fxRandom.range(0.5, 1.1), age: 0, hue,
      });
    }
  }

  /** Advance the run; returns event names ('step', 'shard', 'unlock', 'locked', 'win'). */
  update(dt) {
    const events = [];
    if (this.screen !== SCREEN_PLAY) return events;
    this.elapsed += dt;
    if (this.hintTimer > 0) this.hintTimer -= dt;
    if (this.messageTimer > 0) this.messageTimer -= dt;
    for (const s of this.sparkles) {
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 1.6 * dt;
    }
    this.sparkles = this.sparkles.filter((s) => s.age < s.life);

    if (this.moveProgress < 1) {
      this.moveProgress = Math.min(1, this.moveProgress + dt / MOVE_SECONDS);
      const t = easeInOut(this.moveProgress);
      this.renderPos.x = this.moveFrom.x + (this.player.x - this.moveFrom.x) * t;
      this.renderPos.y = this.moveFrom.y + (this.player.y - this.moveFrom.y) * t;
      if (this.moveProgress >= 1) events.push(...this.onArrive());
    }
    if (this.moveProgress >= 1 && this.moveQueue.length > 0 && this.screen === SCREEN_PLAY) {
      this.moveFrom = { ...this.player };
      this.player = this.moveQueue.shift();
      this.moveProgress = 0;
      this.steps += 1;
      events.push('step');
    }
    return events;
  }

  onArrive() {
    const events = [];
    this.trail.push({ ...this.player });
    this.revealAround(this.player.x, this.player.y);
    const shard = this.shards.find(
      (s) => !s.taken && s.x === this.player.x && s.y === this.player.y,
    );
    if (shard) {
      shard.taken = true;
      this.burst(shard.x, shard.y, 26, 275);
      events.push('shard');
      if (this.exitUnlocked) {
        events.push('unlock');
        this.say('All Moon Shards gathered — the Exit Gate is open!');
      } else {
        this.say(`Moon Shard ${this.shardsTaken} of ${SHARD_COUNT} gathered.`);
      }
    }
    if (this.player.x === this.exit.x && this.player.y === this.exit.y) {
      if (this.exitUnlocked) {
        this.screen = SCREEN_WIN;
        this.moveQueue = [];
        this.burst(this.exit.x, this.exit.y, 60, 140);
        if (!this.bestSeconds || this.elapsed < this.bestSeconds) {
          this.bestSeconds = this.elapsed;
          saveBestSeconds(this.elapsed);
        }
        events.push('win');
      } else {
        events.push('locked');
        this.say(`The Exit Gate is sealed — ${SHARD_COUNT - this.shardsTaken} Moon Shard(s) remain.`);
      }
    }
    return events;
  }

  /** 1–3 stars from time, hints and exploration, shown on the win screen. */
  starRating() {
    let stars = 1;
    if (this.hintsUsed === 0) stars += 1;
    const par = this.maze.cols * this.maze.rows * 0.55;
    if (this.elapsed <= par) stars += 1;
    return stars;
  }
}

export function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

function loadBestSeconds() {
  try {
    const raw = window.localStorage.getItem(BEST_TIME_KEY);
    const value = raw === null ? NaN : Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function saveBestSeconds(seconds) {
  try {
    window.localStorage.setItem(BEST_TIME_KEY, String(Math.round(seconds * 10) / 10));
  } catch {
    // Private-mode storage refusal: the run still counts, it just is not kept.
  }
}
