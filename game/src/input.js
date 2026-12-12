// Keyboard + mouse controls for Lumen Maze.
// Arrows/WASD walk cell to cell (holding a key keeps walking), clicking a
// maze cell pathfinds and auto-walks there, H spends a hint, R deals a new
// maze, 1/2/3 switch difficulty, P pauses, M mutes. Overlay buttons and
// Enter/Space start runs.

import { STAGE } from './config.js';
import { cellFromPoint, overlayButtons } from './render.js';
import { SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './state.js';

const KEY_DIRECTIONS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export class InputController {
  /**
   * callbacks: { onStart(), onNewMaze(difficultyId|null), onHint(),
   *              onTogglePause(), onToggleMute(), onBump(), onAnyGesture() }
   */
  constructor(canvas, game, callbacks) {
    this.canvas = canvas;
    this.game = game;
    this.callbacks = callbacks;
    this.held = new Set();
    window.addEventListener('keydown', (event) => this.onKeyDown(event));
    window.addEventListener('keyup', (event) => this.held.delete(event.code));
    canvas.addEventListener('pointerdown', (event) => this.onPointer(event));
  }

  onKeyDown(event) {
    this.callbacks.onAnyGesture();
    const game = this.game;
    if (KEY_DIRECTIONS[event.code]) {
      event.preventDefault();
      if (game.screen === SCREEN_PLAY && !this.held.has(event.code)) {
        const [dx, dy] = KEY_DIRECTIONS[event.code];
        if (!game.queueStep(dx, dy)) this.callbacks.onBump();
      }
      this.held.add(event.code);
      return;
    }
    switch (event.code) {
      case 'Enter':
      case 'Space':
        event.preventDefault();
        if (game.screen === SCREEN_TITLE) this.callbacks.onStart();
        else if (game.screen === SCREEN_WIN) this.callbacks.onNewMaze(null);
        break;
      case 'KeyH':
        if (game.screen === SCREEN_PLAY) this.callbacks.onHint();
        break;
      case 'KeyR':
        if (game.screen !== SCREEN_TITLE) this.callbacks.onNewMaze(null);
        break;
      case 'Digit1':
      case 'Digit2':
      case 'Digit3': {
        const id = Number(event.code.slice(-1));
        if (game.screen === SCREEN_TITLE) this.callbacks.onNewMaze(id, true);
        else this.callbacks.onNewMaze(id);
        break;
      }
      case 'KeyP':
        if (game.screen === SCREEN_PLAY || game.screen === SCREEN_PAUSED) {
          this.callbacks.onTogglePause();
        }
        break;
      case 'KeyM':
        this.callbacks.onToggleMute();
        break;
      default:
        break;
    }
  }

  /** Held-key walking: called every frame while playing. */
  pollHeldKeys() {
    if (this.game.screen !== SCREEN_PLAY || this.game.moveQueue.length > 1) return;
    for (const code of this.held) {
      const direction = KEY_DIRECTIONS[code];
      if (direction) {
        this.game.queueStep(direction[0], direction[1]);
        break;
      }
    }
  }

  onPointer(event) {
    this.callbacks.onAnyGesture();
    const rect = this.canvas.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * STAGE.width;
    const py = ((event.clientY - rect.top) / rect.height) * STAGE.height;
    for (const button of overlayButtons(this.game)) {
      if (px >= button.x && px <= button.x + button.w
        && py >= button.y && py <= button.y + button.h) {
        if (button.id === 'start') this.callbacks.onStart();
        else if (button.id === 'next') this.callbacks.onNewMaze(null);
        else if (button.id.startsWith('diff-')) {
          this.callbacks.onNewMaze(Number(button.id.slice(5)), true);
        }
        return;
      }
    }
    if (this.game.screen === SCREEN_PLAY) {
      const cell = cellFromPoint(this.game, px, py);
      if (cell && !this.game.queuePathTo(cell.x, cell.y)) this.callbacks.onBump();
    }
  }
}
