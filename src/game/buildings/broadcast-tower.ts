import { flareFactor } from '../economy/flares';
import { fuelBalance, turretsActive } from '../economy/fuel';
import type { Faction, Side } from '../faction';
import type { MissionState } from '../mission';
import type { Unit } from '../units/unit';
import { type BuildingType, VALUES } from '../values';
import { type Building, distanceToBuilding } from './building';
import { buildingsOf } from './queries';

/** The faction whose towers make its units fight better. One that is hijacked helps nobody (AC-BLD-007.4). */
const HELPED: Faction = 'red';

/** Whether a faction's fuel is enough for its towers: as much as gun turrets need (AC-BLD-007.3). */
export function towersWork(state: MissionState, faction: Faction): boolean {
  return turretsActive(fuelBalance(state, buildingsOf(state, faction), flareFactor(state)));
}

/** Whether a building is of a kind and side that helps the units near it, if it has the fuel. */
export function helpsUnits({ type, faction }: { type: BuildingType; faction: Side }): boolean {
  return type === 'broadcastTower' && faction === HELPED;
}

/**
 * The towers that help red's units in this tick (AC-BLD-007.2). Look them up once per tick and
 * before anyone fires, so that a tower that falls in the tick helps all who fire in it.
 */
export function helpingTowers(state: MissionState): Building[] {
  const towers = state.buildings.filter(
    (building) => helpsUnits(building) && building.finished && building.health > 0,
  );
  return towers.length > 0 && towersWork(state, HELPED) ? towers : [];
}

/**
 * What the damage of a unit is multiplied by for the towers near it: 1 without any. Several don't
 * add up. The distance is to the edge of a tower.
 */
export function towerDamageFactor(towers: readonly Building[], unit: Unit): number {
  if (unit.faction !== HELPED) return 1;
  const { range, damageFactor } = VALUES.broadcastTower;
  for (const tower of towers) if (distanceToBuilding(tower, unit) <= range) return damageFactor;
  return 1;
}
