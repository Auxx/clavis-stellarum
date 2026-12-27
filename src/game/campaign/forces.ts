/** What the informant knows of a mission before it is played (AC-HUB-011.4, D-5.22). */
import type { Scenario, ScenarioUnit } from '../scenarios/scenario';
import { type BuildingType, type RaidForce, type UnitType, VALUES } from '../values';

/** What a unit is counted as. A deployed mech is as good as a gun turret, so it counts apart. */
export type ForceType = UnitType | 'deployedMech';

export interface Amount<Type extends string> {
  readonly type: Type;
  readonly count: number;
}

/** The opponent's units and buildings in a mission, and what else to expect there. */
export interface Forces {
  /** Those that are there at the start. */
  readonly units: readonly Amount<ForceType>[];
  readonly buildings: readonly Amount<BuildingType>[];
  /** What each raid sends. Empty if none come. */
  readonly raid: readonly Amount<ForceType>[];
  /** Who comes for each building that the player hijacks. Empty if nobody does. */
  readonly takeBack: readonly Amount<ForceType>[];
  /** How many waves come, and what they send together. */
  readonly waves: { readonly count: number; readonly units: readonly Amount<ForceType>[] };
  /** The wildlife that is there at the start. */
  readonly animals: readonly Amount<ForceType>[];
  /** Whether packs of nippers come for harvesters. */
  readonly packs: boolean;
  readonly flares: 'hurtUnits' | 'cutFuel';
}

/** All kinds in the order in which they are listed, so that two missions can be compared. */
const UNITS: readonly ForceType[] = (Object.keys(VALUES.units) as UnitType[]).flatMap((type) =>
  type === 'mech' ? [type, 'deployedMech' as const] : [type],
);
const BUILDINGS = Object.keys(VALUES.buildings) as BuildingType[];

function amountsOf<Type extends string>(
  order: readonly Type[],
  countOf: (type: Type) => number,
): Amount<Type>[] {
  return order.map((type) => ({ type, count: countOf(type) })).filter(({ count }) => count > 0);
}

const unitsIn = (units: readonly ScenarioUnit[]) =>
  amountsOf(
    UNITS,
    (type) => units.filter((unit) => (unit.deployed ? 'deployedMech' : unit.type) === type).length,
  );

const sentBy = (forces: readonly RaidForce[]) =>
  amountsOf(UNITS, (type) =>
    forces.reduce((sum, force: Partial<Record<ForceType, number>>) => sum + (force[type] ?? 0), 0),
  );

/** Undefined for a mission that doesn't say what the opponent sends later, so that nothing is left out. */
export function forcesOf(scenario: Scenario): Forces | undefined {
  const { sends, buildings = [], harvestingDrawsPacks = false, flaresHurtUnits } = scenario;
  if (!sends) return undefined;
  const { raid, takeBack, waves = [] } = sends;
  const units = scenario.units.filter(({ faction, bystander }) => faction !== 'blue' && !bystander);
  const enemyBuildings = buildings.filter(({ faction }) => faction !== 'blue');
  return {
    units: unitsIn(units.filter(({ faction }) => faction !== 'wildlife')),
    buildings: amountsOf(
      BUILDINGS,
      (type) => enemyBuildings.filter((building) => building.type === type).length,
    ),
    raid: sentBy(raid ? [raid] : []),
    takeBack: sentBy(takeBack ? [takeBack] : []),
    waves: { count: waves.length, units: sentBy(waves) },
    animals: unitsIn(units.filter(({ faction }) => faction === 'wildlife')),
    packs: harvestingDrawsPacks,
    flares: flaresHurtUnits ? 'hurtUnits' : 'cutFuel',
  };
}
