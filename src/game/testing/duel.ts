import { secondsToTicks } from '../clock';
import type { Faction } from '../faction';
import { TEST_MAP } from '../map/test-map';
import { createMission, type MissionState, tick } from '../mission';
import type { ScenarioUnit } from '../scenarios/scenario';
import type { Unit } from '../units/unit';
import type { UnitType } from '../values';

/** Far longer than any real duel takes, so reaching it means neither side can win. */
const MAX_DUEL_TICKS = secondsToTicks(600);

/** Who fights. A mech walks, unless it is a deployed one. */
export type Fighter = UnitType | 'deployedMech';

const fighter = (type: Fighter): Pick<ScenarioUnit, 'type' | 'deployed'> =>
  type === 'deployedMech' ? { type: 'mech', deployed: true } : { type };

/** How many tiles apart the two groups stand: within range of every weapon. */
const DISTANCE = 2;

export interface DuelResult {
  /** The side with health left, or null if both fell on the same tick. */
  winner: Faction | null;
  /** How many ticks the fight took. */
  ticks: number;
  /** Blue's units, then red's, each in the order given. */
  units: Unit[];
}

/**
 * Runs a fight between two small groups that stand in range and don't move
 * (AC-UNT-005.2 to 005.4, 007.2, 011.7 and 017.9). Who fires at whom is decided by the attack system, as in
 * a mission. `prepare` changes the mission before it starts.
 */
export function duel(
  blue: Fighter[],
  red: Fighter[],
  seed = 1,
  prepare?: (state: MissionState) => void,
): DuelResult {
  const group = (types: Fighter[], faction: Faction, dx: number): ScenarioUnit[] =>
    types.map((type, dy) => ({ ...fighter(type), faction, dx, dy }));
  return fight([...group(blue, 'blue', 0), ...group(red, 'red', DISTANCE)], seed, prepare);
}

/**
 * The same for one unit of blue's in the middle of some of red's, all of them `distance` tiles from it,
 * for a unit that bites and so has to be beside its target.
 */
export function duelAround(one: UnitType, others: UnitType[], distance: number): DuelResult {
  const round = others.map((type, i): ScenarioUnit => {
    const angle = (i / others.length) * Math.PI * 2;
    const [dx, dy] = [Math.cos(angle) * distance, Math.sin(angle) * distance];
    return { type, faction: 'red', dx, dy };
  });
  return fight([{ type: one, faction: 'blue', dx: 0, dy: 0 }, ...round], 1);
}

function fight(
  placed: ScenarioUnit[],
  seed: number,
  prepare?: (state: MissionState) => void,
): DuelResult {
  const state = createMission({
    scenario: { name: 'duel', map: TEST_MAP, units: placed },
    seed,
  });
  prepare?.(state);
  // Kept here, so that destroyed units are still in the result.
  const units = [...state.units];
  const standing = (faction: Faction) =>
    units.some((unit) => unit.faction === faction && unit.health > 0);

  while (state.tick < MAX_DUEL_TICKS) {
    tick(state);
    const blueStands = standing('blue');
    const redStands = standing('red');
    if (!blueStands || !redStands) {
      const winner = blueStands ? 'blue' : redStands ? 'red' : null;
      return { winner, ticks: state.tick, units };
    }
  }
  throw new Error(`Neither side can win: ${placed.map(({ type }) => type).join(', ')}`);
}
