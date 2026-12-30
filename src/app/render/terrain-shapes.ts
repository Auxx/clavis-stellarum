import type { Point, TileRange } from './camera';
import { traceOutlines } from './terrain-outline';

type Context = CanvasRenderingContext2D;

/** How far the corners of an outline are moved at random, in tiles. */
const WOBBLE = 0.14;

/** A number in [0, 1) that is always the same for a place. `salt` gives independent ones. */
export function chance(x: number, y: number, salt: number): number {
  // Mixed after each part: adding them up first would repeat along straight lines.
  let h = 0;
  for (const part of [x, y, salt]) {
    h = Math.imul(h ^ part, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return (h >>> 0) / 0x100000000;
}

export function forEachTile(range: TileRange, draw: (x: number, y: number) => void): void {
  for (let y = range.minY; y <= range.maxY; y++) {
    for (let x = range.minX; x <= range.maxX; x++) {
      draw(x, y);
    }
  }
}

/** Adds a closed curve that bends towards each point and passes between them. */
export function addSmoothLoop(path: Path2D, points: readonly Point[]): void {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return;
  path.moveTo((last.x + first.x) / 2, (last.y + first.y) / 2);
  points.forEach((point, i) => {
    const next = points[i + 1] ?? first;
    path.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
  });
  path.closePath();
}

/**
 * Adds a polygon around (x, y). `corners` holds x and y in turn, for a size of 1.
 *
 * It ends with a line to its first corner, not with `closePath`. In Chromium each `closePath` takes
 * longer the more the path holds already, and the thicket of a chunk has thousands of leaves in one.
 */
export function addPolygon(
  path: Path2D,
  x: number,
  y: number,
  size: number,
  corners: readonly number[],
): void {
  for (let i = 0; i < corners.length; i += 2) {
    path[i === 0 ? 'moveTo' : 'lineTo'](
      x + (corners[i] ?? 0) * size,
      y + (corners[i + 1] ?? 0) * size,
    );
  }
  path.lineTo(x + (corners[0] ?? 0) * size, y + (corners[1] ?? 0) * size);
}

/**
 * The area of the tiles that `isKind` accepts, with a natural-looking edge. `inset` makes it
 * smaller on every side, in tiles.
 */
export function areaWhere(
  isKind: (x: number, y: number) => boolean,
  range: TileRange,
  inset: number,
): Path2D {
  const path = new Path2D();
  for (const loop of traceOutlines(isKind, range)) {
    const points = loop.map(({ x, y }) => {
      const upperLeft = Number(isKind(x - 1, y - 1));
      const upperRight = Number(isKind(x, y - 1));
      const lowerLeft = Number(isKind(x - 1, y));
      const lowerRight = Number(isKind(x, y));
      const inwardX = Math.sign(upperRight + lowerRight - upperLeft - lowerLeft);
      const inwardY = Math.sign(lowerLeft + lowerRight - upperLeft - upperRight);
      return {
        x: x + (chance(x, y, 1) - 0.5) * 2 * WOBBLE + inwardX * inset,
        y: y + (chance(x, y, 2) - 0.5) * 2 * WOBBLE + inwardY * inset,
      };
    });
    addSmoothLoop(path, points);
  }
  return path;
}

export function fill(context: Context, path: Path2D, colour: string, dx = 0, dy = 0): void {
  context.translate(dx, dy);
  context.fillStyle = colour;
  context.fill(path);
  context.translate(-dx, -dy);
}

export function stroke(context: Context, path: Path2D, colour: string, width: number): void {
  context.lineWidth = width;
  context.strokeStyle = colour;
  context.stroke(path);
}
