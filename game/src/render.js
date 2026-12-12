// Canvas rendering for Lumen Maze: moonlit crystal walls, lantern fog-of-war,
// golden trail, HUD counters, minimap that fills as you explore, and the
// title / pause / win overlays. Everything is drawn with paths and gradients
// — no image assets, no fonts to download.

import { HUD_HEIGHT, MAZE_AREA, PALETTE, PANEL, SHARD_COUNT, STAGE } from './config.js';
import { cellKey } from './maze.js';
import { SeededRandom } from './random.js';
import { SCREEN_PAUSED, SCREEN_TITLE, SCREEN_WIN, formatTime } from './state.js';

/** Pixel geometry of the maze grid inside MAZE_AREA for the current maze. */
export function mazeGeometry(game) {
  const cell = Math.min(MAZE_AREA.width / game.maze.cols, MAZE_AREA.height / game.maze.rows);
  const width = cell * game.maze.cols;
  const height = cell * game.maze.rows;
  return {
    cell,
    x: MAZE_AREA.x + (MAZE_AREA.width - width) / 2,
    y: MAZE_AREA.y + (MAZE_AREA.height - height) / 2,
    width,
    height,
  };
}

export function cellCenter(geo, cx, cy) {
  return { x: geo.x + (cx + 0.5) * geo.cell, y: geo.y + (cy + 0.5) * geo.cell };
}

/** Which maze cell a canvas point falls in, or null outside the maze. */
export function cellFromPoint(game, px, py) {
  const geo = mazeGeometry(game);
  const cx = Math.floor((px - geo.x) / geo.cell);
  const cy = Math.floor((py - geo.y) / geo.cell);
  return game.maze.at(cx, cy) ? { x: cx, y: cy } : null;
}

/** Clickable overlay buttons (shared by drawing and input hit-testing). */
export function overlayButtons(game) {
  if (game.screen === SCREEN_TITLE) {
    const cx = MAZE_AREA.x + MAZE_AREA.width / 2;
    return [
      { id: 'diff-1', label: 'Easy', x: cx - 210, y: 318, w: 128, h: 40 },
      { id: 'diff-2', label: 'Normal', x: cx - 64, y: 318, w: 128, h: 40 },
      { id: 'diff-3', label: 'Hard', x: cx + 82, y: 318, w: 128, h: 40 },
      { id: 'start', label: '▶  Enter the maze', x: cx - 130, y: 372, w: 260, h: 46 },
    ];
  }
  if (game.screen === SCREEN_WIN) {
    const cx = MAZE_AREA.x + MAZE_AREA.width / 2;
    return [{ id: 'next', label: '▶  Next maze (R)', x: cx - 130, y: 356, w: 260, h: 46 }];
  }
  return [];
}

const starField = (() => {
  const rng = new SeededRandom('lumen-stars');
  return Array.from({ length: 170 }, () => ({
    x: rng.range(0, STAGE.width),
    y: rng.range(0, STAGE.height),
    r: rng.range(0.6, 1.9),
    phase: rng.range(0, Math.PI * 2),
  }));
})();

const fireflies = (() => {
  const rng = new SeededRandom('lumen-fireflies');
  return Array.from({ length: 26 }, () => ({
    x: rng.range(MAZE_AREA.x, MAZE_AREA.x + MAZE_AREA.width),
    y: rng.range(MAZE_AREA.y, MAZE_AREA.y + MAZE_AREA.height),
    phase: rng.range(0, Math.PI * 2),
    speed: rng.range(0.25, 0.7),
  }));
})();

export function drawGame(ctx, game, nowSeconds, muted) {
  drawNightSky(ctx, nowSeconds);
  drawHud(ctx, game, muted);
  const geo = mazeGeometry(game);
  drawMaze(ctx, game, geo, nowSeconds);
  drawPanel(ctx, game, nowSeconds);
  if (game.screen === SCREEN_TITLE) drawTitleOverlay(ctx, game, nowSeconds);
  if (game.screen === SCREEN_PAUSED) drawCenterCard(ctx, 'Paused', 'Press P to keep wandering.');
  if (game.screen === SCREEN_WIN) drawWinOverlay(ctx, game);
  drawVignette(ctx);
}

function drawNightSky(ctx, now) {
  const grad = ctx.createLinearGradient(0, 0, 0, STAGE.height);
  grad.addColorStop(0, PALETTE.night);
  grad.addColorStop(1, PALETTE.nightDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  for (const star of starField) {
    const twinkle = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(now * 1.6 + star.phase));
    ctx.fillStyle = `rgba(224, 242, 254, ${0.55 * twinkle})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Crescent moon, top-right of the HUD.
  ctx.save();
  ctx.fillStyle = '#fef9c3';
  ctx.shadowColor = 'rgba(254, 249, 195, 0.8)';
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(STAGE.width - 34, 24, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.night;
  ctx.beginPath();
  ctx.arc(STAGE.width - 27, 20, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHud(ctx, game, muted) {
  ctx.fillStyle = 'rgba(10, 14, 36, 0.92)';
  ctx.fillRect(0, 0, STAGE.width, HUD_HEIGHT);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(0, HUD_HEIGHT - 1, STAGE.width, 1);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('✦ LUMEN MAZE', 16, HUD_HEIGHT / 2 + 1);
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`${game.difficulty.name} · seed ${game.seed}`, 232, HUD_HEIGHT / 2 + 1);

  const shards = '◆'.repeat(game.shardsTaken) + '◇'.repeat(SHARD_COUNT - game.shardsTaken);
  const chips = [
    ['TIME', formatTime(game.elapsed)],
    ['STEPS', String(game.steps)],
    ['SHARDS', shards],
    ['EXPLORED', `${game.exploredPercent}%`],
    ['HINTS', '✧'.repeat(game.hintsLeft) || '—'],
    ['BEST', game.bestSeconds ? formatTime(game.bestSeconds) : '—'],
  ];
  let x = 430;
  for (const [label, value] of chips) {
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillText(label, x, 13);
    ctx.fillStyle = label === 'SHARDS' ? PALETTE.shard : PALETTE.text;
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(value, x, 32);
    x += Math.max(74, ctx.measureText(value).width + 34);
  }
  if (muted) {
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('muted (M)', STAGE.width - 58, HUD_HEIGHT / 2);
    ctx.textAlign = 'left';
  }
}

function drawMaze(ctx, game, geo, now) {
  const { maze } = game;
  // Frame + floor.
  ctx.save();
  roundRect(ctx, geo.x - 7, geo.y - 7, geo.width + 14, geo.height + 14, 12);
  ctx.fillStyle = 'rgba(13, 18, 44, 0.95)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(geo.x, geo.y, geo.width, geo.height);
  ctx.clip();

  for (const cell of maze.cells) {
    const key = cellKey(cell.x, cell.y);
    const px = geo.x + cell.x * geo.cell;
    const py = geo.y + cell.y * geo.cell;
    if (game.revealed.has(key)) {
      const warm = 1 - Math.min(1, Math.hypot(cell.x - game.renderPos.x, cell.y - game.renderPos.y) / 4);
      ctx.fillStyle = warm > 0.45 ? PALETTE.floorWarm : PALETTE.floorLit;
    } else if (game.glimpsed.has(key)) {
      ctx.fillStyle = PALETTE.floorSeen;
    } else {
      ctx.fillStyle = '#11173a';
    }
    ctx.fillRect(px, py, geo.cell + 0.5, geo.cell + 0.5);
    // Checkerboard stone hint on lit floor.
    if (game.revealed.has(key) && (cell.x + cell.y) % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      ctx.fillRect(px, py, geo.cell, geo.cell);
    }
  }

  drawTrail(ctx, game, geo);
  if (game.hintPath && game.hintTimer > 0) drawHintTrail(ctx, game, geo, now);
  drawExitGate(ctx, game, geo, now);
  for (const shard of game.shards) {
    if (!shard.taken) drawMoonShard(ctx, game, geo, shard, now);
  }
  drawWalls(ctx, game, geo);
  drawFireflies(ctx, now);
  drawKeeper(ctx, game, geo, now);
  drawSparkles(ctx, game, geo);
  ctx.restore();

  if (game.messageTimer > 0 && game.message) {
    ctx.font = 'bold 16px system-ui, sans-serif';
    const w = ctx.measureText(game.message).width + 36;
    const bx = MAZE_AREA.x + (MAZE_AREA.width - w) / 2;
    roundRect(ctx, bx, geo.y + 12, w, 34, 17);
    ctx.fillStyle = 'rgba(10, 14, 36, 0.88)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(game.message, bx + w / 2, geo.y + 30);
    ctx.textAlign = 'left';
  }
}

function drawTrail(ctx, game, geo) {
  if (game.trail.length < 2) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.34)';
  ctx.lineWidth = Math.max(3, geo.cell * 0.2);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  game.trail.forEach((cell, i) => {
    const p = cellCenter(geo, cell.x, cell.y);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  const head = cellCenter(geo, game.renderPos.x, game.renderPos.y);
  ctx.lineTo(head.x, head.y);
  ctx.stroke();
  ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
  for (let i = 0; i < game.trail.length; i += 3) {
    const p = cellCenter(geo, game.trail[i].x, game.trail[i].y);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHintTrail(ctx, game, geo, now) {
  ctx.save();
  const fade = Math.min(1, game.hintTimer / 0.6);
  game.hintPath.forEach((cell, i) => {
    if (i === 0) return;
    const p = cellCenter(geo, cell.x, cell.y);
    const pulse = 0.65 + 0.35 * Math.sin(now * 6 - i * 0.55);
    ctx.fillStyle = `rgba(94, 234, 212, ${0.9 * fade * pulse})`;
    ctx.shadowColor = PALETTE.accent;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(3, geo.cell * 0.14), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function drawExitGate(ctx, game, geo, now) {
  const p = cellCenter(geo, game.exit.x, game.exit.y);
  const unlocked = game.exitUnlocked;
  const color = unlocked ? PALETTE.exit : PALETTE.exitLocked;
  const pulse = 0.75 + 0.25 * Math.sin(now * 3.2);
  ctx.save();
  // Glow pool so the way out reads from across the maze.
  const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, geo.cell * 1.5);
  glow.addColorStop(0, unlocked ? 'rgba(74, 222, 128, 0.5)' : 'rgba(245, 158, 11, 0.42)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(p.x - geo.cell * 1.5, p.y - geo.cell * 1.5, geo.cell * 3, geo.cell * 3);
  // Stone arch.
  const w = geo.cell * 0.78;
  const h = geo.cell * 0.92;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.5, geo.cell * 0.11);
  ctx.shadowColor = color;
  ctx.shadowBlur = 12 * pulse;
  ctx.beginPath();
  ctx.moveTo(p.x - w / 2, p.y + h / 2);
  ctx.lineTo(p.x - w / 2, p.y - h / 6);
  ctx.quadraticCurveTo(p.x, p.y - h * 0.72, p.x + w / 2, p.y - h / 6);
  ctx.lineTo(p.x + w / 2, p.y + h / 2);
  ctx.stroke();
  // Inner light / seal.
  ctx.shadowBlur = 0;
  if (unlocked) {
    ctx.fillStyle = `rgba(187, 247, 208, ${0.55 + 0.3 * pulse})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + h * 0.08, w * 0.3, h * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#451a03';
    ctx.beginPath();
    ctx.arc(p.x, p.y + 1, geo.cell * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.exitLocked;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = PALETTE.exitLocked;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 1, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(p.x - 1.4, p.y, 2.8, 5);
  }
  ctx.fillStyle = color;
  ctx.font = `bold ${Math.max(9, geo.cell * 0.34)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', p.x, p.y - h * 0.62);
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawMoonShard(ctx, game, geo, shard, now) {
  const p = cellCenter(geo, shard.x, shard.y);
  const seen = game.revealed.has(cellKey(shard.x, shard.y));
  const bob = Math.sin(now * 2.6 + shard.x * 1.7 + shard.y) * geo.cell * 0.06;
  const r = geo.cell * 0.3;
  ctx.save();
  ctx.globalAlpha = seen ? 1 : 0.62; // moonlight glint: shards hint through fog
  const glow = ctx.createRadialGradient(p.x, p.y + bob, 1, p.x, p.y + bob, geo.cell * 1.05);
  glow.addColorStop(0, 'rgba(192, 132, 252, 0.55)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(p.x - geo.cell, p.y - geo.cell, geo.cell * 2, geo.cell * 2);
  ctx.translate(p.x, p.y + bob);
  ctx.rotate(Math.sin(now * 1.8 + shard.x) * 0.18);
  ctx.shadowColor = PALETTE.shard;
  ctx.shadowBlur = 14;
  ctx.fillStyle = PALETTE.shard;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.62, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.62, 0);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.shardCore;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.55);
  ctx.lineTo(r * 0.3, 0);
  ctx.lineTo(0, r * 0.55);
  ctx.lineTo(-r * 0.3, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWalls(ctx, game, geo) {
  const { maze } = game;
  const segments = { dim: [], glimpsed: [], lit: [] };
  for (const cell of maze.cells) {
    const x0 = geo.x + cell.x * geo.cell;
    const y0 = geo.y + cell.y * geo.cell;
    const x1 = x0 + geo.cell;
    const y1 = y0 + geo.cell;
    const key = cellKey(cell.x, cell.y);
    const bucket = game.revealed.has(key) ? segments.lit
      : game.glimpsed.has(key) ? segments.glimpsed : segments.dim;
    if (cell.walls.north) bucket.push([x0, y0, x1, y0]);
    if (cell.walls.west) bucket.push([x0, y0, x0, y1]);
    if (cell.y === maze.rows - 1 && cell.walls.south) bucket.push([x0, y1, x1, y1]);
    if (cell.x === maze.cols - 1 && cell.walls.east) bucket.push([x1, y0, x1, y1]);
  }
  const thickness = Math.max(3.2, geo.cell * 0.17);
  const strokeAll = (list, style, width, shadow) => {
    if (list.length === 0) return;
    ctx.save();
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    if (shadow) { ctx.shadowColor = shadow; ctx.shadowBlur = 7; }
    ctx.beginPath();
    for (const [ax, ay, bx, by] of list) {
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
    }
    ctx.stroke();
    ctx.restore();
  };
  // Crystal walls: deep teal body with a bright cyan core on lit cells;
  // unvisited walls stay faintly visible so the whole maze can be read.
  strokeAll(segments.dim, PALETTE.wallDim, thickness * 0.8, null);
  strokeAll(segments.glimpsed, 'rgba(14, 116, 144, 0.95)', thickness, null);
  strokeAll(segments.lit, PALETTE.wallBody, thickness, 'rgba(34, 211, 238, 0.65)');
  strokeAll(segments.lit, PALETTE.wallCore, thickness * 0.42, null);
  strokeAll(segments.glimpsed, 'rgba(103, 232, 249, 0.5)', thickness * 0.4, null);
}

function drawFireflies(ctx, now) {
  ctx.save();
  for (const fly of fireflies) {
    const x = fly.x + Math.sin(now * fly.speed + fly.phase) * 16;
    const y = fly.y + Math.cos(now * fly.speed * 0.8 + fly.phase * 1.3) * 11;
    const glow = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now * 2.2 + fly.phase * 3));
    ctx.fillStyle = `rgba(253, 224, 71, ${0.75 * glow})`;
    ctx.shadowColor = 'rgba(253, 224, 71, 0.9)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(x, y, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawKeeper(ctx, game, geo, now) {
  const p = cellCenter(geo, game.renderPos.x, game.renderPos.y);
  ctx.save();
  // Lantern light pool.
  const lantern = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, geo.cell * 3.1);
  lantern.addColorStop(0, 'rgba(253, 224, 71, 0.34)');
  lantern.addColorStop(0.55, 'rgba(251, 191, 36, 0.13)');
  lantern.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lantern;
  ctx.fillRect(p.x - geo.cell * 3.1, p.y - geo.cell * 3.1, geo.cell * 6.2, geo.cell * 6.2);
  // The keeper: a glowing firefly orb with a tiny lantern cap and wings.
  const bob = Math.sin(now * 3.4) * 1.6;
  const r = geo.cell * 0.3;
  ctx.translate(p.x, p.y + bob);
  ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
  const flap = 0.5 + 0.5 * Math.sin(now * 18);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * r * 0.95, -r * 0.35, r * 0.72, r * (0.24 + 0.2 * flap), side * -0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  const body = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.15, 0, 0, r);
  body.addColorStop(0, PALETTE.keeperCore);
  body.addColorStop(0.6, PALETTE.keeper);
  body.addColorStop(1, '#f59e0b');
  ctx.shadowColor = 'rgba(251, 191, 36, 0.95)';
  ctx.shadowBlur = 20;
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  // Eyes + smile.
  ctx.fillStyle = '#451a03';
  ctx.beginPath();
  ctx.arc(-r * 0.34, -r * 0.08, r * 0.13, 0, Math.PI * 2);
  ctx.arc(r * 0.34, -r * 0.08, r * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = Math.max(1.4, r * 0.1);
  ctx.beginPath();
  ctx.arc(0, r * 0.16, r * 0.36, 0.25 * Math.PI, 0.75 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

function drawSparkles(ctx, game, geo) {
  ctx.save();
  for (const s of game.sparkles) {
    const p = { x: geo.x + s.x * geo.cell, y: geo.y + s.y * geo.cell };
    const alpha = 1 - s.age / s.life;
    ctx.fillStyle = `hsla(${s.hue}, 90%, 78%, ${alpha})`;
    ctx.shadowColor = `hsla(${s.hue}, 90%, 70%, ${alpha})`;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.6 * alpha + 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPanel(ctx, game, now) {
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.width, PANEL.height, 12);
  ctx.fillStyle = PALETTE.panel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const innerX = PANEL.x + 16;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('MAP — FILLS AS YOU EXPLORE', innerX, PANEL.y + 20);
  drawMinimap(ctx, game, innerX, PANEL.y + 34, PANEL.width - 32, now);

  let y = PANEL.y + 34 + minimapHeight(game, PANEL.width - 32) + 22;
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 14px system-ui, sans-serif';
  const objective = game.exitUnlocked
    ? 'Gate open — reach the EXIT!'
    : `Find ${SHARD_COUNT - game.shardsTaken} more Moon Shard${SHARD_COUNT - game.shardsTaken === 1 ? '' : 's'} ◆`;
  ctx.fillText(objective, innerX, y);
  y += 24;

  const legend = [
    [PALETTE.keeper, 'You — the lantern keeper'],
    [PALETTE.shard, 'Moon Shard (collect 3)'],
    [game.exitUnlocked ? PALETTE.exit : PALETTE.exitLocked,
      game.exitUnlocked ? 'Exit Gate — open!' : 'Exit Gate — sealed'],
    [PALETTE.trail, 'Your golden trail'],
  ];
  ctx.font = '13px system-ui, sans-serif';
  for (const [color, label] of legend) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(innerX + 6, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.textDim;
    ctx.fillText(label, innerX + 20, y);
    y += 21;
  }
  y += 6;
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('CONTROLS', innerX, y);
  y += 21;
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = '13px system-ui, sans-serif';
  const controls = [
    'Arrows / WASD — walk',
    'Click a cell — pathfind there',
    'H — hint trail · R — new maze',
    '1 / 2 / 3 — difficulty',
    'P — pause · M — mute',
  ];
  for (const line of controls) {
    ctx.fillText(line, innerX, y);
    y += 19;
  }
}

function minimapHeight(game, width) {
  return Math.min(132, (width * game.maze.rows) / game.maze.cols);
}

function drawMinimap(ctx, game, x, y, width, now) {
  const height = minimapHeight(game, width);
  const cw = width / game.maze.cols;
  const ch = height / game.maze.rows;
  roundRect(ctx, x - 4, y - 4, width + 8, height + 8, 8);
  ctx.fillStyle = 'rgba(7, 10, 26, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(94, 234, 212, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  for (const cell of game.maze.cells) {
    const key = cellKey(cell.x, cell.y);
    if (game.revealed.has(key)) ctx.fillStyle = '#3b4478';
    else if (game.glimpsed.has(key)) ctx.fillStyle = '#232a55';
    else ctx.fillStyle = '#121836';
    ctx.fillRect(x + cell.x * cw, y + cell.y * ch, cw - 0.4, ch - 0.4);
  }
  ctx.fillStyle = 'rgba(251, 191, 36, 0.8)';
  for (const cell of game.trail) {
    ctx.fillRect(x + cell.x * cw + cw * 0.3, y + cell.y * ch + ch * 0.3, cw * 0.4, ch * 0.4);
  }
  for (const shard of game.shards) {
    if (shard.taken) continue;
    ctx.fillStyle = PALETTE.shard;
    ctx.beginPath();
    ctx.arc(x + (shard.x + 0.5) * cw, y + (shard.y + 0.5) * ch, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = game.exitUnlocked ? PALETTE.exit : PALETTE.exitLocked;
  ctx.fillRect(x + game.exit.x * cw + 1, y + game.exit.y * ch + 1, cw - 2, ch - 2);
  const pulse = 3 + Math.sin(now * 4) * 0.9;
  ctx.fillStyle = PALETTE.keeper;
  ctx.shadowColor = PALETTE.gold;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(x + (game.renderPos.x + 0.5) * cw, y + (game.renderPos.y + 0.5) * ch, pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

function drawButton(ctx, button, active) {
  roundRect(ctx, button.x, button.y, button.w, button.h, 12);
  ctx.fillStyle = active ? 'rgba(13, 148, 136, 0.9)' : 'rgba(30, 41, 82, 0.92)';
  ctx.fill();
  ctx.strokeStyle = active ? PALETTE.accent : 'rgba(148, 163, 200, 0.6)';
  ctx.lineWidth = active ? 2.2 : 1.4;
  ctx.stroke();
  ctx.fillStyle = '#f0fdfa';
  ctx.font = `bold ${button.id === 'start' || button.id === 'next' ? 19 : 16}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 1);
  ctx.textAlign = 'left';
}

function drawTitleOverlay(ctx, game, now) {
  const cx = MAZE_AREA.x + MAZE_AREA.width / 2;
  // Translucent card: the maze, shards and EXIT stay visible around it.
  roundRect(ctx, cx - 330, 92, 660, 344, 20);
  ctx.fillStyle = 'rgba(8, 11, 32, 0.82)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.shadowColor = 'rgba(251, 191, 36, 0.75)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText('✦ LUMEN MAZE ✦', cx, 142);
  ctx.restore();
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillText('a moonlit crystal labyrinth', cx, 178);

  ctx.fillStyle = PALETTE.text;
  ctx.font = '16.5px system-ui, sans-serif';
  const lines = [
    'You are the lantern keeper. Gather the 3 Moon Shards ◆ hidden',
    'in the dead ends to unseal the Exit Gate, then escape.',
    'Your lantern reveals the map as you go — the golden trail',
    'marks where you have walked. Beat the clock, spare the hints!',
  ];
  lines.forEach((line, i) => ctx.fillText(line, cx, 212 + i * 23));

  ctx.fillStyle = PALETTE.textDim;
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD or click to walk · H hint · R new maze', cx, 300);
  for (const button of overlayButtons(game)) {
    const active = button.id === `diff-${game.difficulty.id}` || button.id === 'start';
    drawButton(ctx, button, active);
  }
  ctx.textAlign = 'left';
  void now;
}

function drawCenterCard(ctx, title, subtitle) {
  const cx = MAZE_AREA.x + MAZE_AREA.width / 2;
  roundRect(ctx, cx - 220, 190, 440, 110, 18);
  ctx.fillStyle = 'rgba(8, 11, 32, 0.88)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 36px Georgia, serif';
  ctx.fillText(title, cx, 228);
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(subtitle, cx, 266);
  ctx.textAlign = 'left';
}

function drawWinOverlay(ctx, game) {
  const cx = MAZE_AREA.x + MAZE_AREA.width / 2;
  roundRect(ctx, cx - 300, 104, 600, 312, 20);
  ctx.fillStyle = 'rgba(8, 20, 24, 0.88)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.exit;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.shadowColor = 'rgba(74, 222, 128, 0.8)';
  ctx.shadowBlur = 20;
  ctx.fillStyle = '#dcfce7';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText('🌙 You escaped!', cx, 152);
  ctx.restore();
  const stars = game.starRating();
  ctx.font = '40px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('★'.repeat(stars) + '☆'.repeat(3 - stars), cx, 200);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '17px system-ui, sans-serif';
  const rows = [
    `Time  ${formatTime(game.elapsed)}${game.bestSeconds ? `   ·   Best  ${formatTime(game.bestSeconds)}` : ''}`,
    `Steps  ${game.steps}   ·   Explored  ${game.exploredPercent}%   ·   Hints used  ${game.hintsUsed}`,
    `${game.difficulty.name} maze · seed ${game.seed} · shards ${game.shardsTaken}/${SHARD_COUNT} ◆`,
  ];
  rows.forEach((line, i) => ctx.fillText(line, cx, 242 + i * 27));
  for (const button of overlayButtons(game)) drawButton(ctx, button, true);
  ctx.textAlign = 'left';
}

function drawVignette(ctx) {
  const grad = ctx.createRadialGradient(
    STAGE.width / 2, STAGE.height / 2, STAGE.height * 0.55,
    STAGE.width / 2, STAGE.height / 2, STAGE.width * 0.72,
  );
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(2, 4, 14, 0.5)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
}

export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
