// Lumen Maze — shared layout, palette and difficulty constants.
// The stage is a fixed 1280x480 logical canvas (landscape), scaled to fit the
// window, so the whole maze, HUD and minimap are always on screen at once.

export const STAGE = { width: 1280, height: 480 };
export const HUD_HEIGHT = 46;
export const MAZE_AREA = { x: 14, y: 56, width: 950, height: 410 };
export const PANEL = { x: 978, y: 56, width: 288, height: 410 };

export const SHARD_COUNT = 3;
export const HINTS_PER_RUN = 3;
export const LANTERN_RADIUS = 2.7;   // cells fully revealed around the keeper
export const GLIMMER_RADIUS = 4.6;   // cells dimly glimpsed around the keeper
export const MOVE_SECONDS = 0.13;    // tween time for one cell step
export const HINT_SECONDS = 2.6;     // how long a hint breadcrumb trail glows

export const DIFFICULTIES = [
  { id: 1, name: 'Easy', cols: 21, rows: 11, braid: 0.16 },
  { id: 2, name: 'Normal', cols: 29, rows: 13, braid: 0.10 },
  { id: 3, name: 'Hard', cols: 37, rows: 15, braid: 0.06 },
];

export const PALETTE = {
  night: '#0b1026',
  nightDeep: '#070a1a',
  panel: 'rgba(16, 22, 48, 0.88)',
  panelEdge: 'rgba(94, 234, 212, 0.35)',
  floorSeen: '#1b2450',
  floorLit: '#2a2f5e',
  floorWarm: '#3d3568',
  wallCore: '#67e8f9',
  wallBody: '#0e7490',
  wallDim: 'rgba(45, 120, 160, 0.55)',
  trail: 'rgba(251, 191, 36, 0.85)',
  keeper: '#fde68a',
  keeperCore: '#fff7d6',
  shard: '#c084fc',
  shardCore: '#f3e8ff',
  exit: '#4ade80',
  exitLocked: '#f59e0b',
  text: '#e0f2fe',
  textDim: '#94a3c8',
  accent: '#5eead4',
  gold: '#fbbf24',
};

export const BEST_TIME_KEY = 'lumen-maze-best-seconds';
