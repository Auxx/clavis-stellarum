import { createAtExit, defaultRally } from '../buildings/exit';
import { secondsToTicks } from '../clock';
import { isWorkingRefinery } from '../economy/refinery-dock';
import type { Faction } from '../faction';
import type { MissionState } from '../mission';
import { type Point, startTravel } from '../units/unit';
import { VALUES } from '../values';

/** An opponent that harvests (REQ-WAR-008). Plain data (A-1.13). */
export interface OpponentHarvesting {
  faction: Faction;
  /** How many harvesters it has at the start, and never more by being replaced. */
  most: number;
  /** Where its harvesters flee to when its last refinery is gone, or null if they wait where they are. */
  refuge: Point | null;
  /** For each harvester that is to be replaced, the tick on which the new one is due, the soonest first. */
  due: number[];
}

/**
 * Brings a new harvester out of a vehicle factory for each one that the opponent has lost, after a
 * time (AC-WAR-008.4). It costs nothing and waits in no queue. Without a vehicle factory or a
 * refinery none comes, also not one that was nearly due (D-58.11).
 */
export function replaceHarvesters(state: MissionState): void {
  const opponent = state.opponentHarvesting;
  if (!opponent) return;
  const { faction, most, due } = opponent;
  const factories = state.buildings.filter(
    (building) =>
      building.type === 'vehicleFactory' &&
      building.faction === faction &&
      building.finished &&
      building.health > 0,
  );
  if (
    factories.length === 0 ||
    !state.buildings.some((building) => isWorkingRefinery(building, faction))
  ) {
    due.length = 0;
    return;
  }
  let left = 0;
  for (const unit of state.units) {
    if (unit.type === 'harvester' && unit.faction === faction && unit.health > 0) left++;
  }
  const missing = Math.max(0, most - left);
  while (due.length < missing) {
    due.push(state.tick + secondsToTicks(VALUES.shortSupply.newHarvester));
  }
  // One that came from elsewhere takes the place of the one that was to come last.
  due.length = missing;
  while (due.length > 0 && (due[0] as number) <= state.tick) {
    if (!comeOut(state, factories)) return;
    due.shift();
  }
}

/** Makes a harvester at the first factory that has a free way out. Says whether one did. */
function comeOut(state: MissionState, factories: MissionState['buildings']): boolean {
  for (const factory of factories) {
    const unit = createAtExit(state, factory, 'harvester');
    if (!unit) continue;
    const { x, y } = factory.production?.rally ?? defaultRally(factory);
    startTravel(unit, x, y);
    return true;
  }
  return false;
}
