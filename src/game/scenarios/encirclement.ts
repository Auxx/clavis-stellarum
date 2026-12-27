import type { Faction } from '../faction';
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

/** The same in the missions of mission 6, with what is new in them (AC-WAR-001.2). */
export const WAR_CAN_MAKE = {
  buildings: [...ENCIRCLEMENT_CAN_MAKE.buildings, 'capacitorBank'],
  units: [...ENCIRCLEMENT_CAN_MAKE.units, 'mech', 'artillery'],
} as const satisfies Scenario['canMake'];

/** A place that an opponent holds. All places are tiles of the map, and a building's is its top-left one. */
export interface Garrison {
  name: string;
  middle: TilePosition;
  range: Pick<ScenarioGuardGroup, 'alertRange' | 'chaseLimit'>;
  buildings: readonly [BuildingType, number, number][];
  guards: readonly [UnitType, number, number][];
}

/**
 * What an opponent, El Mandato if not said, has in these places at the start, as a scenario measures
 * it from blue's start.
 */
export function heldBy(
  garrisons: readonly Garrison[],
  start: TilePosition,
  faction: Faction = 'red',
) {
  const fromStart = ({ x, y }: TilePosition) => ({ dx: x - start.x, dy: y - start.y });
  return {
    units: garrisons.flatMap(({ name, guards }) =>
      guards.map(
        ([type, x, y]) =>
          // They face west, where the player comes from.
          ({ type, faction, guard: name, angle: Math.PI, ...fromStart({ x, y }) }) as const,
      ),
    ),
    buildings: garrisons.flatMap(({ buildings }) =>
      buildings.map(([type, x, y]) => ({ type, faction, ...fromStart({ x, y }) }) as const),
    ),
    guardGroups: garrisons.map(({ name, middle, range }) => ({
      name,
      faction,
      ...range,
      ...fromStart(middle),
    })),
  };
}
