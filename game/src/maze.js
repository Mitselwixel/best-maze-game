// Maze generation and pathfinding for Lumen Maze.
// Generation: iterative recursive-backtracker carving, then "braiding" — a
// fraction of dead-end walls are knocked through so the labyrinth has loops
// and route choices instead of being a single forced tree path.
// Pathfinding: breadth-first search over open passages (click-to-walk, hints,
// shard/exit placement and the screenshot autopilot all share it).

export const DIRECTIONS = [
  { dx: 0, dy: -1, wall: 'north', opposite: 'south' },
  { dx: 1, dy: 0, wall: 'east', opposite: 'west' },
  { dx: 0, dy: 1, wall: 'south', opposite: 'north' },
  { dx: -1, dy: 0, wall: 'west', opposite: 'east' },
];

export function cellKey(x, y) {
  return `${x},${y}`;
}

export class Maze {
  constructor(cols, rows, rng, braidFraction) {
    this.cols = cols;
    this.rows = rows;
    this.cells = [];
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        this.cells.push({
          x, y,
          walls: { north: true, east: true, south: true, west: true },
          visited: false,
        });
      }
    }
    this.carve(rng);
    this.braid(rng, braidFraction);
  }

  at(x, y) {
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return null;
    return this.cells[y * this.cols + x];
  }

  carve(rng) {
    const stack = [this.at(0, this.rows - 1)];
    stack[0].visited = true;
    while (stack.length > 0) {
      const current = stack[stack.length - 1];
      const options = DIRECTIONS
        .map((d) => ({ d, next: this.at(current.x + d.dx, current.y + d.dy) }))
        .filter((o) => o.next && !o.next.visited);
      if (options.length === 0) {
        stack.pop();
        continue;
      }
      const { d, next } = rng.pick(options);
      current.walls[d.wall] = false;
      next.walls[d.opposite] = false;
      next.visited = true;
      stack.push(next);
    }
  }

  braid(rng, fraction) {
    const deadEnds = this.cells.filter((c) => this.openNeighbours(c).length === 1);
    for (const cell of rng.shuffle(deadEnds)) {
      if (rng.next() > fraction) continue;
      const closed = DIRECTIONS.filter((d) => {
        const n = this.at(cell.x + d.dx, cell.y + d.dy);
        return n && cell.walls[d.wall];
      });
      if (closed.length === 0) continue;
      const d = rng.pick(closed);
      cell.walls[d.wall] = false;
      this.at(cell.x + d.dx, cell.y + d.dy).walls[d.opposite] = false;
    }
  }

  openNeighbours(cell) {
    const result = [];
    for (const d of DIRECTIONS) {
      if (cell.walls[d.wall]) continue;
      const next = this.at(cell.x + d.dx, cell.y + d.dy);
      if (next) result.push(next);
    }
    return result;
  }

  canMove(x, y, dx, dy) {
    const cell = this.at(x, y);
    if (!cell) return false;
    const d = DIRECTIONS.find((dir) => dir.dx === dx && dir.dy === dy);
    return Boolean(d) && !cell.walls[d.wall] && this.at(x + dx, y + dy) !== null;
  }

  /** BFS distances from (sx, sy) to every reachable cell. */
  distancesFrom(sx, sy) {
    const dist = new Map([[cellKey(sx, sy), 0]]);
    const queue = [this.at(sx, sy)];
    while (queue.length > 0) {
      const current = queue.shift();
      const base = dist.get(cellKey(current.x, current.y));
      for (const next of this.openNeighbours(current)) {
        const key = cellKey(next.x, next.y);
        if (!dist.has(key)) {
          dist.set(key, base + 1);
          queue.push(next);
        }
      }
    }
    return dist;
  }

  /** Shortest open path from (sx, sy) to (tx, ty), inclusive, or null. */
  findPath(sx, sy, tx, ty) {
    if (!this.at(tx, ty)) return null;
    const parent = new Map([[cellKey(sx, sy), null]]);
    const queue = [this.at(sx, sy)];
    while (queue.length > 0) {
      const current = queue.shift();
      if (current.x === tx && current.y === ty) break;
      for (const next of this.openNeighbours(current)) {
        const key = cellKey(next.x, next.y);
        if (!parent.has(key)) {
          parent.set(key, current);
          queue.push(next);
        }
      }
    }
    if (!parent.has(cellKey(tx, ty))) return null;
    const path = [];
    let node = this.at(tx, ty);
    while (node) {
      path.push({ x: node.x, y: node.y });
      node = parent.get(cellKey(node.x, node.y));
    }
    return path.reverse();
  }

  deadEnds() {
    return this.cells.filter((c) => this.openNeighbours(c).length === 1);
  }
}

/**
 * Choose the exit (the cell farthest by walking distance from the start) and
 * `shardCount` Moon Shards in far-apart dead ends, so a run must genuinely
 * explore the labyrinth rather than stroll down one corridor.
 */
export function placeObjectives(maze, start, shardCount, rng) {
  const dist = maze.distancesFrom(start.x, start.y);
  let exit = start;
  let best = -1;
  for (const cell of maze.cells) {
    const d = dist.get(cellKey(cell.x, cell.y)) ?? 0;
    if (d > best) { best = d; exit = cell; }
  }

  const candidates = maze.deadEnds()
    .filter((c) => !(c.x === start.x && c.y === start.y) && !(c.x === exit.x && c.y === exit.y))
    .sort((a, b) => (dist.get(cellKey(b.x, b.y)) ?? 0) - (dist.get(cellKey(a.x, a.y)) ?? 0));
  const shards = [];
  for (const cell of candidates) {
    if (shards.length >= shardCount) break;
    const farFromOthers = shards.every(
      (s) => Math.abs(s.x - cell.x) + Math.abs(s.y - cell.y) >= Math.floor(maze.cols / 3),
    );
    if (farFromOthers) shards.push({ x: cell.x, y: cell.y, taken: false });
  }
  // Fallback if dead ends were too clustered: farthest remaining cells.
  if (shards.length < shardCount) {
    const rest = rng.shuffle(maze.cells.slice())
      .sort((a, b) => (dist.get(cellKey(b.x, b.y)) ?? 0) - (dist.get(cellKey(a.x, a.y)) ?? 0));
    for (const cell of rest) {
      if (shards.length >= shardCount) break;
      const clash = shards.some((s) => s.x === cell.x && s.y === cell.y)
        || (cell.x === exit.x && cell.y === exit.y)
        || (cell.x === start.x && cell.y === start.y);
      if (!clash) shards.push({ x: cell.x, y: cell.y, taken: false });
    }
  }
  return { exit: { x: exit.x, y: exit.y }, shards };
}
