/** What the informant knows of a mission before it is played (AC-HUB-011.4, D-5.22). */
import type { Scenario, ScenarioUnit } from '../scenarios/scenario';
import { type BuildingType, type RaidForce, type UnitType, VALUES } from '../values';

/** What a unit is counted as. A deployed mech is as good as a gun turret, so it counts apart. */
export type ForceType = UnitType | 'deployedMech';

export interface Amount<Type extends string> {
  readonly type: Type;
  readonly count: number;
}

/** Several attacks, and what they send together. */
export interface Attacks {
  readonly count: number;
  readonly units: readonly Amount<ForceType>[];
}

/** The opponent's units and buildings in a mission, and what else to expect there. */
export interface Forces {
  /** Those that are there at the start. */
  readonly units: readonly Amount<ForceType>[];
  readonly buildings: readonly Amount<BuildingType>[];
  /** What each raid sends. Empty if none come. */
  readonly raid: readonly Amount<ForceType>[];
  /** Whether that is only the largest, because raids get smaller or larger as the mission goes on. */
  readonly raidVaries: boolean;
  /** The raid that comes once before the first great flare, and the one with each. Empty if none come. */
  readonly greatFlares: {
    readonly before: readonly Amount<ForceType>[];
    readonly each: readonly Amount<ForceType>[];
  };
  /** Whether the opponent's radar has its groups of guards help each other (REQ-RAD-005). */
  readonly radarCallsGuards: boolean;
  /** Who comes for each building that the player hijacks. Empty if nobody does. */
  readonly takeBack: readonly Amount<ForceType>[];
  /** Who comes for each group of workers that joins the player. Empty if nobody does. */
  readonly forGroup: readonly Amount<ForceType>[];
  /** The attacks that come by how much of the fuel deposit is drained. */
  readonly drained: Attacks;
  /** The waves at the end. */
  readonly waves: Attacks;
  /** The wildlife that is there at the start. */
  readonly animals: readonly Amount<ForceType>[];
  /** Whether packs of nippers come for harvesters. */
  readonly packs: boolean;
  /** Whether packs come for fuel rigs. */
  readonly rigPacks: boolean;
  /** How many nippers come for the gardens that the player takes, in all. */
  readonly gardenPacks: number;
  /** Great ones hurt units too. */
  readonly flares: 'great' | 'hurtUnits' | 'cutFuel';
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

const attacksOf = (forces: readonly RaidForce[]): Attacks => ({
  count: forces.length,
  units: sentBy(forces),
});

/** Undefined for a mission that doesn't say what the opponent sends later, so that nothing is left out. */
export function forcesOf(scenario: Scenario): Forces | undefined {
  const { sends, buildings = [], harvestingDrawsPacks = false, flaresHurtUnits } = scenario;
  const { radarCallsGuards } = scenario;
  if (!sends) return undefined;
  const { raid, raidVaries = false, takeBack, forGroup, drained, waves = [] } = sends;
  const { greatFlares, gardenPacks = [] } = sends;
  // Workers are nobody's force, whoever has them (REQ-UNT-018).
  const units = scenario.units.filter(
    ({ type, faction, bystander }) => faction !== 'blue' && type !== 'workers' && !bystander,
  );
  const enemyBuildings = buildings.filter(({ faction }) => faction !== 'blue');
  return {
    units: unitsIn(units.filter(({ faction }) => faction !== 'wildlife')),
    buildings: amountsOf(
      BUILDINGS,
      (type) => enemyBuildings.filter((building) => building.type === type).length,
    ),
    raid: sentBy(raid ? [raid] : []),
    raidVaries,
    greatFlares: {
      before: sentBy(greatFlares?.before ? [greatFlares.before] : []),
      each: sentBy(greatFlares ? [greatFlares.each] : []),
    },
    radarCallsGuards: radarCallsGuards !== undefined && radarCallsGuards !== 'blue',
    takeBack: sentBy(takeBack ? [takeBack] : []),
    forGroup: sentBy(forGroup ? [forGroup] : []),
    drained: attacksOf(drained?.attacks ?? []),
    waves: attacksOf(waves),
    animals: unitsIn(units.filter(({ faction }) => faction === 'wildlife')),
    packs: harvestingDrawsPacks,
    rigPacks: drained?.drawsPacks ?? false,
    gardenPacks: gardenPacks.flat().reduce((sum, size) => sum + size, 0),
    flares: greatFlares ? 'great' : flaresHurtUnits ? 'hurtUnits' : 'cutFuel',
  };
}
