import type { Point, TileRange } from './camera';

// Directions, numbered clockwise, so that adding 1 turns right.
const RIGHT = 0;
const DOWN = 1;
const LEFT = 2;
const UP = 3;
const STEP_X = [1, 0, -1, 0] as const;
const STEP_Y = [0, 1, 0, -1] as const;

/**
 * The outlines of the areas of tiles in `range` for which `isInside` is true, as
 * loops of tile corners. Each loop lists every corner it passes, also on straight
 * edges. The area is on the right-hand side, so loops run clockwise and those
 * around holes the other way. Tiles that only touch at a corner are separate.
 */
export function traceOutlines(
  isInside: (x: number, y: number) => boolean,
  range: TileRange,
): Point[][] {
  const { minX, minY, maxX, maxY } = range;
  const inside = (x: number, y: number) =>
    x >= minX && y >= minY && x <= maxX && y <= maxY && isInside(x, y);

  // For each corner, a bit for each direction in which an edge leaves it.
  const columns = maxX - minX + 2;
  const edges = new Uint8Array(columns * (maxY - minY + 2));
  const cornerIndex = (x: number, y: number) => (y - minY) * columns + (x - minX);
  const addEdge = (x: number, y: number, direction: number) => {
    const index = cornerIndex(x, y);
    edges[index] = (edges[index] ?? 0) | (1 << direction);
  };
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (!inside(x, y)) continue;
      if (!inside(x, y - 1)) addEdge(x, y, RIGHT);
      if (!inside(x + 1, y)) addEdge(x + 1, y, DOWN);
      if (!inside(x, y + 1)) addEdge(x + 1, y + 1, LEFT);
      if (!inside(x - 1, y)) addEdge(x, y + 1, UP);
    }
  }

  const loops: Point[][] = [];
  for (let startY = minY; startY <= maxY + 1; startY++) {
    for (let startX = minX; startX <= maxX + 1; startX++) {
      // A corner has edges left only if a loop through it isn't traced yet.
      while (edges[cornerIndex(startX, startY)]) {
        loops.push(traceLoop(startX, startY));
      }
    }
  }
  return loops;

  /** Follows the edges from a corner until it is back, using them up. */
  function traceLoop(startX: number, startY: number): Point[] {
    const loop: Point[] = [];
    let x = startX;
    let y = startY;
    let direction = RIGHT;
    do {
      const index = cornerIndex(x, y);
      const leaving = edges[index] ?? 0;
      // Where two edges leave, turning right stays on the same tile.
      const rightTurn = (direction + 1) % 4;
      direction = leaving & (1 << rightTurn) ? rightTurn : 31 - Math.clz32(leaving);
      edges[index] = leaving & ~(1 << direction);
      loop.push({ x, y });
      x += STEP_X[direction] ?? 0;
      y += STEP_Y[direction] ?? 0;
    } while (x !== startX || y !== startY);
    return loop;
  }
}
