import { createSpatialGrid, rebuild, type SpatialGrid } from '../spatial-grid';
import type { Unit, UnitStore } from './unit';

/** Finds units by place and by id. */
export interface UnitIndex {
  /** Holds the positions as they were at the last `indexUnits`. */
  grid: SpatialGrid;
  byId: Map<number, Unit>;
}

/** What an index needs of the mission state. */
type IndexedState = UnitStore & { map: { width: number; height: number } };

// Derived from the state and not part of it (A-1.9), so it is kept beside it. A
// mission that is no longer used takes its index with it.
const indexes = new WeakMap<IndexedState, UnitIndex>();

/**
 * Brings the index of a mission up to date and returns it. A system that needs
 * neighbours calls this once, at its start: it costs little, and the system then
 * sees where the ones before it have left the units.
 */
export function indexUnits(state: IndexedState): UnitIndex {
  let index = indexes.get(state);
  if (!index) {
    index = { grid: createSpatialGrid(state.map), byId: new Map() };
    indexes.set(state, index);
  }
  rebuild(index.grid, state.units);
  index.byId.clear();
  for (const unit of state.units) index.byId.set(unit.id, unit);
  return index;
}
