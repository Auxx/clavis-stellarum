import type { MissionState } from '../mission';
import { freeRect } from '../path/blocked-grid';
import { footprintOf, middleOf } from './building';

/**
 * Removes the buildings at zero health, frees their tiles and records an event for
 * each (AC-BLD-004.1). Must run at the end of the tick, after all its shots.
 */
export function removeDestroyedBuildings(state: MissionState): void {
  if (state.buildings.every(({ health }) => health > 0)) return;
  state.buildings = state.buildings.filter((building) => {
    if (building.health > 0) return true;
    freeRect(state.blocked, footprintOf(building));
    const { id, type, faction } = building;
    state.events.push({
      type: 'destroyed',
      kind: 'building',
      id,
      buildingType: type,
      faction,
      ...middleOf(building),
    });
    return false;
  });
}
