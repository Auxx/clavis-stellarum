import { FIRST_WITH_SHIELDS } from '../campaign/missions';
import type { Faction } from '../faction';
import type { TilePosition } from '../map/map-data';
import type { BuildingType, Mutation, UnitType } from '../values';
import type { CanMake, ScenarioGuardGroup } from './scenario';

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
} as const satisfies CanMake;

/** The same in mission 6, whichever it is, with what is new in it (AC-WAR-001.2). */
export const WAR_CAN_MAKE = {
  buildings: [...ENCIRCLEMENT_CAN_MAKE.buildings, 'capacitorBank'],
  units: [...ENCIRCLEMENT_CAN_MAKE.units, 'mech', 'artillery'],
} as const satisfies CanMake;

/** The same in a mission of the war with Shinsei, by its number (AC-WAR-005.2). */
export function canMakeInWar(missionNumber: number | null): CanMake {
  if (missionNumber === null || missionNumber < FIRST_WITH_SHIELDS) return WAR_CAN_MAKE;
  return { ...WAR_CAN_MAKE, units: [...WAR_CAN_MAKE.units, 'shieldCarrier'] };
}

/** A place that an opponent holds. All places are tiles of the map, and a building's is its top-left one. */
export interface Garrison {
  name: string;
  middle: TilePosition;
  range: Pick<ScenarioGuardGroup, 'alertRange' | 'chaseLimit'>;
  buildings: readonly [BuildingType, number, number][];
  guards: readonly [UnitType, number, number][];
  /** The mutation that each living guard of a type starts with, or several. Leave out for none. */
  mutations?: Readonly<Partial<Record<UnitType, Mutation | readonly Mutation[]>>>;
  /** Mechs that are deployed from the start, which are guards too. Leave out for none. */
  deployedMechs?: readonly (readonly [number, number])[];
  /** Makes the guards a patrol that walks round these places, starting at the middle. Leave out for posts. */
  way?: readonly TilePosition[];
}

/**
 * What an opponent, El Mandato if not said, has in these places at the start, as a scenario measures
 * it from blue's start. The guards face west if not said, where the player mostly comes from.
 */
export function heldBy(
  garrisons: readonly Garrison[],
  start: TilePosition,
  faction: Faction = 'red',
  angle = Math.PI,
) {
  const fromStart = ({ x, y }: TilePosition) => ({ dx: x - start.x, dy: y - start.y });
  return {
    units: garrisons.flatMap(({ name, guards, mutations = {}, deployedMechs = [] }) => {
      const guard = { faction, guard: name, angle } as const;
      return [
        ...guards.map(([type, x, y]) => {
          const mutation = mutations[type];
          return {
            type,
            ...guard,
            ...fromStart({ x, y }),
            ...(mutation && { mutations: [mutation].flat() }),
          };
        }),
        ...deployedMechs.map(
          ([x, y]) => ({ type: 'mech', deployed: true, ...guard, ...fromStart({ x, y }) }) as const,
        ),
      ];
    }),
    buildings: garrisons.flatMap(({ buildings }) =>
      buildings.map(([type, x, y]) => ({ type, faction, ...fromStart({ x, y }) }) as const),
    ),
    guardGroups: garrisons.map(({ name, middle, range, way }) => ({
      name,
      faction,
      ...range,
      ...fromStart(middle),
      ...(way && { way: way.map(fromStart) }),
    })),
  };
}
