import { describe, expect, it } from 'vitest';
import { runTicks } from '../testing/run-ticks';
import { missionOn } from '../testing/units';
import { bringFlareForward } from '../economy/flares';
import { CONSTRUCTIBLE_TYPES } from './availability';
import { canMakeOf, SCENARIOS } from '../scenarios/scenario';
import { type BuildingType, VALUES } from '../values';
import { type Building, placeBuilding } from './building';
import { radarWorks } from './radar';

const OPEN = Array.from({ length: 12 }, (_, y) =>
  y === 0 ? 'B..................R' : '.'.repeat(20),
);

/** A mission in which the player has these finished buildings, in a row. */
function setUp(...types: BuildingType[]) {
  const state = missionOn(...OPEN);
  const add = (type: BuildingType, finished = true): Building =>
    placeBuilding(
      state,
      type,
      'blue',
      (state.buildings.length % 5) * 4,
      2 + 4 * Math.floor(state.buildings.length / 5),
      { finished },
    );
  return { state, buildings: types.map((type) => add(type)), add };
}

describe('radarWorks (AC-RAD-001.2)', () => {
  it('is true with a finished radar and enough fuel, only for the faction that has it', () => {
    const { state } = setUp('fuelPlant', 'radar');
    expect(radarWorks(state, 'blue')).toBe(true);
    expect(radarWorks(state, 'red')).toBe(false);
  });

  it('is false without one, and while it rises', () => {
    const { state, add } = setUp('fuelPlant');
    expect(radarWorks(state, 'blue')).toBe(false);
    const radar = add('radar', false);
    expect(radarWorks(state, 'blue')).toBe(false);
    radar.finished = true;
    expect(radarWorks(state, 'blue')).toBe(true);
  });

  it('is false once it is destroyed', () => {
    const { state, buildings } = setUp('fuelPlant', 'radar');
    (buildings[1] as Building).health = 0;
    runTicks(state, 1);
    expect(radarWorks(state, 'blue')).toBe(false);
  });

  it('is false with any lack of fuel, and true with exactly enough (D-50.4)', () => {
    // They need 40, 40 and 20 of the 100 that a plant makes.
    const { state, add } = setUp('fuelPlant', 'radar', 'vehicleFactory', 'barracks');
    expect(radarWorks(state, 'blue')).toBe(true);
    add('gunTurret');
    expect(radarWorks(state, 'blue')).toBe(false);
  });

  it('is false in a flare, with however much fuel, and true again after it', () => {
    const { state } = setUp('fuelPlant', 'fuelPlant', 'fuelPlant', 'radar');
    bringFlareForward(state, 1);
    runTicks(state, 19);
    expect(radarWorks(state, 'blue')).toBe(true);
    runTicks(state, 1);
    expect(radarWorks(state, 'blue')).toBe(false);
    runTicks(state, VALUES.flares.length * 20);
    expect(radarWorks(state, 'blue')).toBe(true);
  });

  it('needs only one of two', () => {
    const { state, buildings } = setUp('fuelPlant', 'radar', 'radar');
    expect(radarWorks(state, 'blue')).toBe(true);
    (buildings[1] as Building).health = 0;
    runTicks(state, 1);
    expect(radarWorks(state, 'blue')).toBe(true);
  });
});

describe('where a radar can be constructed (AC-RAD-001.1)', () => {
  it.each([
    ['test-mission', true],
    ['arrival-fee', false],
    ['first-instalment', false],
    ['foundation', false],
    ['hotEdge', true],
    ['hotEdgeHarder', true],
    ['darkEdge', true],
    ['darkEdgeHarder', true],
    ['collateral', true],
    ['collateralHarder', true],
    ['hostileTakeover', true],
    ['hostileTakeoverHarder', true],
    ['runOnTheBank', true],
    ['runOnTheBankHarder', true],
    ['assetRecovery', true],
    ['assetRecoveryHarder', true],
    ['bigStrike', true],
    ['shortSupply', true],
    ['shockTreatment', true],
  ])('in %s: %s', (name, expected) => {
    const scenario = SCENARIOS[name];
    if (!scenario) throw new Error(`no scenario "${name}"`);
    const buildings = canMakeOf(scenario, null)?.buildings ?? CONSTRUCTIBLE_TYPES;
    expect(buildings.includes('radar')).toBe(expected);
  });

  it('is asked of every mission there is', () => {
    expect(Object.keys(SCENARIOS)).toHaveLength(19);
  });
});
