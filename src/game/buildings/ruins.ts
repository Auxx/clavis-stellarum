import { distanceToRect } from '../map/map-checks';
import type { MissionState } from '../mission';
import { type Building, footprintOf } from './building';

/**
 * What a destroyed head office leaves for the rest of the mission (AC-BLD-011.4): where it stood and
 * whose it was. Plain data (A-1.13). Units walk over it, and nothing can be constructed or deployed on it.
 */
export type Ruin = Pick<Building, 'type' | 'faction' | 'x' | 'y'>;

/** Whether a tile is one of a ruin's. */
export function isOnRuin({ ruins }: Pick<MissionState, 'ruins'>, x: number, y: number): boolean {
  return ruins.some((ruin) => distanceToRect({ x, y }, footprintOf(ruin)) === 0);
}
