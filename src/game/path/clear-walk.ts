import { type BlockedGrid, isBlocked } from './blocked-grid';

/**
 * How near the centre of a unit may come to a blocked tile (D-14.3). Paths lead through
 * gaps one tile wide, so a larger unit has to overlap the edges of rock a little. Must be
 * less than half a tile.
 */
export const MAX_CLEARANCE = 0.4;

/** A line may be this much nearer than the clearance, so that rounding doesn't count. */
const ROUNDING = 1e-6;

/**
 * Whether the straight line between two exact positions, in tiles, touches no blocked
 * tile, apart from the one it starts on. Where it passes exactly through a corner,
 * both tiles beside the corner must be free.
 */
export function isClearWalk(
  grid: BlockedGrid,
  from: { x: number; y: number },
  to: { x: number; y: number },
): boolean {
  let x = Math.floor(from.x);
  let y = Math.floor(from.y);
  const endX = Math.floor(to.x);
  const endY = Math.floor(to.y);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  // How far along the line, from 0 to 1, the next edge to the side and the next edge
  // above or below are, and how far it is from one to the one after.
  const acrossX = dx === 0 ? Infinity : Math.abs(1 / dx);
  const acrossY = dy === 0 ? Infinity : Math.abs(1 / dy);
  let edgeX = dx === 0 ? Infinity : (dx > 0 ? x + 1 - from.x : from.x - x) * acrossX;
  let edgeY = dy === 0 ? Infinity : (dy > 0 ? y + 1 - from.y : from.y - y) * acrossY;
  // Counted, because rounding could step past the last tile.
  for (let left = Math.abs(endX - x) + Math.abs(endY - y); left > 0; left--) {
    if (edgeX === edgeY) {
      if (isBlocked(grid, x + stepX, y) || isBlocked(grid, x, y + stepY)) return false;
      x += stepX;
      y += stepY;
      edgeX += acrossX;
      edgeY += acrossY;
      left--;
    } else if (edgeX < edgeY) {
      x += stepX;
      edgeX += acrossX;
    } else {
      y += stepY;
      edgeY += acrossY;
    }
    if (isBlocked(grid, x, y)) return false;
  }
  return true;
}

/**
 * Whether the walk is clear with room for a unit that keeps `clearance` from blocked tiles.
 * Both ends must have that room already. It is enough to look at the line itself and the
 * lines at the clearance on both sides, because a tile is wider than the space between them.
 */
export function hasRoomToWalk(
  grid: BlockedGrid,
  from: { x: number; y: number },
  to: { x: number; y: number },
  clearance: number,
): boolean {
  if (!isClearWalk(grid, from, to)) return false;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length === 0 || clearance === 0) return true;
  const sideX = (-dy / length) * (clearance - ROUNDING);
  const sideY = (dx / length) * (clearance - ROUNDING);
  return (
    isClearBeside(grid, from, to, sideX, sideY) && isClearBeside(grid, from, to, -sideX, -sideY)
  );
}

// Scratch space, because units on their way look ahead in every tick.
const besideFrom = { x: 0, y: 0 };
const besideTo = { x: 0, y: 0 };

function isClearBeside(
  grid: BlockedGrid,
  from: { x: number; y: number },
  to: { x: number; y: number },
  sideX: number,
  sideY: number,
): boolean {
  besideFrom.x = from.x + sideX;
  besideFrom.y = from.y + sideY;
  besideTo.x = to.x + sideX;
  besideTo.y = to.y + sideY;
  return isClearWalk(grid, besideFrom, besideTo);
}
