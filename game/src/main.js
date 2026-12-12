// Lumen Maze entry point: wires the game state, renderer, input and chimes
// together, runs the animation loop, and honours ?seed=N / ?shot=NAME for
// reproducible mazes and screenshot scenes. No network requests, ever.

import { ChimeBox } from './audio.js';
import { STAGE } from './config.js';
import { InputController } from './input.js';
import { drawGame } from './render.js';
import { SHOT_CLOCK_SECONDS, stageShot } from './shots.js';
import { LumenMazeGame, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './state.js';

const canvas = document.getElementById('game');
canvas.width = STAGE.width;
canvas.height = STAGE.height;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const shotName = params.get('shot');
const startSeed = Number.isFinite(seedParam) ? seedParam : Math.floor(Math.random() * 100000) + 1;

const game = new LumenMazeGame(startSeed, 2);
const chimes = new ChimeBox();

if (shotName) stageShot(shotName, game);

function announce(text) {
  if (status) status.textContent = text;
}

function startRun() {
  game.screen = SCREEN_PLAY;
  announce('Maze started. Collect 3 Moon Shards, then reach the Exit Gate.');
}

function newMaze(difficultyId, stayOnTitle = false) {
  const nextSeed = game.seed + 1;
  game.newRun(nextSeed, difficultyId ?? game.difficulty.id);
  game.screen = stayOnTitle ? SCREEN_TITLE : SCREEN_PLAY;
  announce(`New ${game.difficulty.name} maze, seed ${nextSeed}.`);
}

const input = new InputController(canvas, game, {
  onAnyGesture: () => chimes.ensureStarted(),
  onStart: startRun,
  onNewMaze: newMaze,
  onHint: () => {
    if (game.useHint()) chimes.hint();
  },
  onTogglePause: () => {
    game.screen = game.screen === SCREEN_PAUSED ? SCREEN_PLAY : SCREEN_PAUSED;
  },
  onToggleMute: () => {
    const muted = chimes.toggleMute();
    announce(muted ? 'Sound muted.' : 'Sound on.');
  },
  onBump: () => chimes.bump(),
});

const EVENT_SOUNDS = {
  step: () => chimes.step(),
  shard: () => chimes.shard(),
  unlock: () => chimes.unlock(),
  locked: () => chimes.locked(),
  win: () => {
    chimes.win();
    announce(`Escaped in ${Math.round(game.elapsed)} seconds with ${game.steps} steps.`);
  },
};

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  input.pollHeldKeys();
  for (const event of game.update(dt)) {
    if (EVENT_SOUNDS[event]) EVENT_SOUNDS[event]();
  }
  const clock = shotName ? SHOT_CLOCK_SECONDS : timestamp / 1000;
  drawGame(ctx, game, clock, chimes.muted);
  window.requestAnimationFrame(frame);
}
window.requestAnimationFrame(frame);
