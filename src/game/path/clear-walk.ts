import { type BlockedGrid, isBlocked } from './blocked-grid';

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
