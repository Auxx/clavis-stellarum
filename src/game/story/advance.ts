import type { ConstructibleType } from '../buildings/availability';
import type { Building } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { weaponOf } from '../combat/weapons';
import type { MissionState } from '../mission';
import { type UnitType, VALUES } from '../values';
import { isRevealed } from '../vision';
import { all, after, type Condition, happened, not, type Trigger } from './triggers';

/** What the player has to make to go on with the goals. */
export interface Needs {
  /**
   * In an order in which they can be constructed. One that the player has already costs nothing. A
   * type is here as many times as it is needed.
   */
  buildings: readonly ConstructibleType[];
  /** A unit to make once those stand, or null for none. */
  unit: UnitType | null;
}

/** One of these units is in the queue of a building of the player's, and so paid for. */
export function isPaid(state: MissionState, ...units: readonly UnitType[]): boolean {
  return buildingsOf(state, 'blue').some(({ production }) =>
    production?.queue.some((unit) => units.includes(unit)),
  );
}

const TO_MAKE_INFANTRY = ['fuelPlant', 'substrateRefinery', 'waterPump', 'barracks'] as const;

/**
 * What it takes to have somebody who can fight, or null while there is somebody. Water never runs out, so
 * with a pump and barracks there is always another squad. A deployed mech can't go where it is needed.
 * Leave the pump out of `buildings` where the camp may have no ice in reach: the water is then given.
 */
export function needsToFight(
  state: MissionState,
  buildings: Needs['buildings'] = TO_MAKE_INFANTRY,
): Needs | null {
  const canFight = state.units.some(
    (unit) => unit.faction === 'blue' && weaponOf(unit) !== null && !unit.deployed,
  );
  if (canFight) return null;
  return {
    buildings,
    unit: isPaid(state, 'rifleInfantry', 'rocketInfantry') ? null : 'rocketInfantry',
  };
}

/** The player's stock that the next step needs, if it is more than they have and nothing brings it in. */
interface Lacking {
  substrate: number;
  water: number;
}

const NOTHING: Lacking = { substrate: 0, water: 0 };

/** The player's buildings, without those that never get done because their camp centre is gone. */
function usableBuildings(state: MissionState): Building[] {
  const own = buildingsOf(state, 'blue');
  return own.filter(
    ({ finished, campId }) =>
      finished || campId === undefined || own.some(({ id }) => id === campId),
  );
}

/** Whether there is substrate that a harvester goes to, which is only what the player has discovered. */
function knowsField(state: MissionState): boolean {
  const { substrate, width } = state.map;
  return substrate.some(
    (amount, index) =>
      amount > 0 && isRevealed(state, 'blue', { x: index % width, y: Math.floor(index / width) }),
  );
}

/** Whether somebody brings in substrate, or soon will: a refinery that is still rising comes with a harvester. */
function isHarvesting(state: MissionState): boolean {
  const own = usableBuildings(state);
  const refineries = own.filter(({ type }) => type === 'substrateRefinery');
  const hasHarvester =
    refineries.some(({ finished }) => !finished) ||
    state.units.some(({ faction, type }) => faction === 'blue' && type === 'harvester') ||
    own.some(({ production }) => production?.queue.includes('harvester'));
  return (
    refineries.length > 0 &&
    hasHarvester &&
    own.some(({ type }) => type === 'fuelPlant') &&
    knowsField(state)
  );
}

/** What the player lacks for the next thing that they need, and can't get on their own. */
function lackingFor(state: MissionState, needs: Needs | null): Lacking {
  if (!needs) return NOTHING;
  const own = usableBuildings(state);
  const left = own.map(({ type }) => type);
  const building = needs.buildings.find((type) => {
    const at = left.indexOf(type);
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
  const cost = building
    ? { substrate: VALUES.buildings[building].substrate, water: 0 }
    : needs.unit
      ? VALUES.units[needs.unit]
      : NOTHING;
  const { substrate, water } = state.resources.blue;
  const pumps = own.some(({ type }) => type === 'waterPump');
  return {
    substrate: substrate >= cost.substrate || isHarvesting(state) ? 0 : cost.substrate,
    water: water >= cost.water || pumps ? 0 : cost.water,
  };
}

/**
 * Keeps a mission from getting stuck (AC-TUT-001.5): a player who can't pay for what they need next,
 * and has nothing that brings it in, is given that much after a while. If they spend it
 * on something else, it comes again after another while. `needsOf` gives null while they need nothing.
 */
export function advances(needsOf: (state: MissionState) => Needs | null): Trigger[] {
  const lacking = (state: MissionState) => lackingFor(state, needsOf(state));
  const isShort: Condition = all(
    // So that the wait begins anew after each time, also when it was spent at once.
    not(happened('suppliesAdvanced')),
    (state) => {
      const { substrate, water } = lacking(state);
      return substrate > 0 || water > 0;
    },
  );
  return [
    { name: 'outOfSupplies', when: isShort, until: not(isShort) },
    {
      name: 'suppliesAdvanced',
      when: after(VALUES.encirclement.advance, 'outOfSupplies'),
      until: not(happened('outOfSupplies')),
      then: (state) => {
        const { substrate, water } = lacking(state);
        const { blue } = state.resources;
        blue.substrate = Math.max(blue.substrate, substrate);
        blue.water = Math.max(blue.water, water);
      },
    },
  ];
}
