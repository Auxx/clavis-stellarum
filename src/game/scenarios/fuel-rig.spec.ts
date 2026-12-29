import { describe, expect, it } from 'vitest';
import { canPlace } from '../buildings/placement';
import { constructBuilding } from '../buildings/construction';
import { buildingsOf } from '../buildings/queries';
import { secondsToTicks } from '../clock';
import { drainedPercent } from '../economy/fuel-deposit';
import { createMission } from '../mission';
import { runScenario } from '../testing/run-ticks';
import { VALUES } from '../values';
import { DEV_SCENARIOS } from './dev-scenarios';
import { DEPOSIT_ROWS, FUEL_RIG } from './fuel-rig';

/** Every place on the deposit where a fuel rig fits. */
const PLACES = DEPOSIT_ROWS.flatMap((row, y) =>
  [...row].flatMap((_, x) =>
    [0, 1].every((dy) => [0, 1].every((dx) => DEPOSIT_ROWS[y + dy]?.[x + dx] === 'f'))
      ? [{ x, y }]
      : [],
  ),
);
type Place = (typeof PLACES)[number];

/** The most further rigs that fit, and the fewest that leave no room for another. */
function further(taken: readonly Place[]): { most: number; fewest: number } {
  const free = PLACES.filter((one) =>
    taken.every((other) => Math.abs(one.x - other.x) > 1 || Math.abs(one.y - other.y) > 1),
  );
  if (free.length === 0) return { most: 0, fewest: 0 };
  const after = free.map((one) => further([...taken, one]));
  return {
    most: 1 + Math.max(...after.map(({ most }) => most)),
    fewest: 1 + Math.min(...after.map(({ fewest }) => fewest)),
  };
}

describe('the deposit (AC-BLD-010.2)', () => {
  it('has room for three fuel rigs, however the first two stand, and never for a fourth', () => {
    const { room } = VALUES.fuelDeposit;
    expect(further([])).toEqual({ most: room, fewest: room });
  });
});

describe('the fuel rig scenario', () => {
  const create = () => createMission({ scenario: FUEL_RIG, seed: 1 });

  it('is a development scenario, found by its name', () => {
    expect(DEV_SCENARIOS[FUEL_RIG.name]).toBe(FUEL_RIG);
  });

  it('drains the deposit with one rig, then two, and fills the bank', () => {
    const state = create();
    const rigs = buildingsOf(state, 'blue', 'fuelRig');
    expect(rigs.map(({ finished }) => finished)).toEqual([true, false]);
    runScenario(state, FUEL_RIG, secondsToTicks(30));
    expect(rigs.map(({ finished }) => finished)).toEqual([true, true]);
    expect(drainedPercent(state.map)).toBeGreaterThan(2);
    expect(buildingsOf(state, 'blue', 'capacitorBank')[0]?.charge).toBeGreaterThan(500);
  });

  it('lets the player construct a third there, and no fourth', () => {
    const state = create();
    const allowed = () => {
      const { width, height } = state.map;
      return Array.from({ length: width * height }, (_, i) => ({
        x: i % width,
        y: Math.floor(i / width),
      })).filter(({ x, y }) => canPlace(state, 'blue', 'fuelRig', x, y).allowed);
    };
    const [spot] = allowed();
    if (!spot) throw new Error('no room');
    expect(constructBuilding(state, 'blue', 'fuelRig', spot.x, spot.y)).toBeDefined();
    expect(allowed()).toEqual([]);
  });
});
