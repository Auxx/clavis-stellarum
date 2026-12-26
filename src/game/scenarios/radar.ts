import type { BuildingType } from '../values';
import { COLLATERAL } from './collateral';
import type { Scenario } from './scenario';

/** Blue's camp, finished, from the top-left tile of each building to `B`. */
const CAMP: readonly [BuildingType, number, number][] = [
  ['campCentre', 2, 4],
  ['fuelPlant', 6, 4],
  ['fuelPlant', 6, 7],
  ['barracks', 2, 8],
  ['radar', -2, 4],
];

/**
 * A development scenario to try the minimap: the map and the units of Collateral, with a camp
 * and a radar that works from the start (REQ-RAD-003). It has no story, and El Mandato have no camp
 * centre, so it never ends in a victory. Start it from the list of `?test`. It isn't part of a
 * player's path.
 */
export const RADAR: Scenario = {
  name: 'radar',
  map: COLLATERAL.map,
  units: COLLATERAL.units,
  buildings: [
    ...(COLLATERAL.buildings ?? []),
    ...CAMP.map(([type, dx, dy]) => ({ type, faction: 'blue', dx, dy }) as const),
  ],
  guardGroups: COLLATERAL.guardGroups ?? [],
};
