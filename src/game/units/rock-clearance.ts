import { type BlockedGrid, isBlocked } from '../path/blocked-grid';
import { MAX_CLEARANCE } from '../path/clear-walk';
import { UNIT_RADIUS } from './unit-sizes';
import type { Point, Unit } from './unit';

/** A place nearer than the clearance by less than this isn't too near, in tiles. */
const ROUNDING = 1e-6;

export function clearanceOf(unit: Pick<Unit, 'type'>): number {
  return Math.min(UNIT_RADIUS[unit.type], MAX_CLEARANCE);
}

/**
 * Moves a point away from blocked tiles nearer than `clearance`, in place. A point
 * on a blocked tile is left alone, so that a unit can walk off it.
 */
export function keepOffRock(grid: BlockedGrid, point: Point, clearance: number): void {
  const tileX = Math.floor(point.x);
  const tileY = Math.floor(point.y);
  if (isBlocked(grid, tileX, tileY)) return;
  const left = isBlocked(grid, tileX - 1, tileY);
  const right = isBlocked(grid, tileX + 1, tileY);
  const above = isBlocked(grid, tileX, tileY - 1);
  const below = isBlocked(grid, tileX, tileY + 1);
  if (left) point.x = Math.max(point.x, tileX + clearance);
  if (right) point.x = Math.min(point.x, tileX + 1 - clearance);
  if (above) point.y = Math.max(point.y, tileY + clearance);
  if (below) point.y = Math.min(point.y, tileY + 1 - clearance);

  // A corner sticks out only where both tiles beside it are free.
  const sideX = point.x < tileX + 0.5 ? -1 : 1;
  const sideY = point.y < tileY + 0.5 ? -1 : 1;
  if ((sideX < 0 ? left : right) || (sideY < 0 ? above : below)) return;
  if (!isBlocked(grid, tileX + sideX, tileY + sideY)) return;
  const cornerX = sideX < 0 ? tileX : tileX + 1;
  const cornerY = sideY < 0 ? tileY : tileY + 1;
  const dx = point.x - cornerX;
  const dy = point.y - cornerY;
  const distance = Math.hypot(dx, dy);
  if (distance >= clearance || distance === 0) return;
  point.x = cornerX + (dx / distance) * clearance;
  point.y = cornerY + (dy / distance) * clearance;
}

/** Whether a place is on a blocked tile, or nearer than `clearance` to one. */
export function isTooNearRock(grid: BlockedGrid, { x, y }: Point, clearance: number): boolean {
  if (isBlocked(grid, Math.floor(x), Math.floor(y))) return true;
  const kept = { x, y };
  keepOffRock(grid, kept, clearance);
  return Math.hypot(kept.x - x, kept.y - y) > ROUNDING;
}
