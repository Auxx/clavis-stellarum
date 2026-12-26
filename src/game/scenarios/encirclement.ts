import type { TilePosition } from '../map/map-data';
import type { BuildingType, UnitType } from '../values';
import type { Scenario, ScenarioGuardGroup } from './scenario';

/** What the player can make in missions 4 and 5 (AC-ENC-001.2). */
export const ENCIRCLEMENT_CAN_MAKE = {
  buildings: [
    'fuelPlant',
    'substrateRefinery',
    'waterPump',
    'barracks',
    'vehicleFactory',
    'radar',
    'gunTurret',
    'wall',
  ],
  units: [
    'rifleInfantry',
    'rocketInfantry',
    'mainTank',
    'harvester',
    'mobileCamp',
    'scoutVehicle',
    'repairBot',
    'arcBot',
  ],
} as const satisfies Scenario['canMake'];

/** A place that El Mandato hold. All places are tiles of the map, and a building's is its top-left one. */
export interface Garrison {
  name: string;
  middle: TilePosition;
  range: Pick<ScenarioGuardGroup, 'alertRange' | 'chaseLimit'>;
  buildings: readonly [BuildingType, number, number][];
  guards: readonly [UnitType, number, number][];
}

/** What El Mandato have in these places at the start, as a scenario measures it from blue's start. */
export function heldBy(garrisons: readonly Garrison[], start: TilePosition) {
  const fromStart = ({ x, y }: TilePosition) => ({ dx: x - start.x, dy: y - start.y });
  return {
    units: garrisons.flatMap(({ name, guards }) =>
      guards.map(
        ([type, x, y]) =>
          // They face west, where the player comes from.
          ({ type, faction: 'red', guard: name, angle: Math.PI, ...fromStart({ x, y }) }) as const,
      ),
    ),
    buildings: garrisons.flatMap(({ buildings }) =>
      buildings.map(([type, x, y]) => ({ type, faction: 'red', ...fromStart({ x, y }) }) as const),
    ),
    guardGroups: garrisons.map(({ name, middle, range }) => ({
      name,
      ...range,
      ...fromStart(middle),
    })),
  };
}
