import { describe, expect, it } from 'vitest';
import { type Building, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import { type MissionState, tick } from '../mission';
import { DEPOSIT_ROWS } from '../scenarios/fuel-rig';
import { runTicks } from '../testing/run-ticks';
import { missionOn } from '../testing/units';
import { VALUES } from '../values';
import { bringFlareForward, isFlareOn } from './flares';
import { factionFuel } from './fuel';
import { drainedPercent } from './fuel-deposit';

const FINISHED = { finished: true };
const { fuel, drainPerSecond } = VALUES.fuelDeposit;
const { fuelProduced } = VALUES.buildings.fuelRig;
/** Where a fuel rig fits on each part of the deposit. */
const PARTS = [
  [0, 0],
  [3, 2],
  [1, 5],
] as const;

/** The deposit at the top left, with open ground beside it and some fuel rigs on it. */
function setUp(rigs = 0) {
  const state = missionOn(...DEPOSIT_ROWS.map((row) => row + '.'.repeat(30)), 'B'.padEnd(36, '.'));
  const add = (i: number, finished = true): Building => {
    const [x, y] = PARTS[i] ?? [0, 0];
    return placeBuilding(state, 'fuelRig', 'blue', x, y, { finished });
  };
  for (let i = 0; i < rigs; i++) add(i);
  return { state, add };
}

const drained = ({ map }: MissionState) => fuel - (map.fuelLeft ?? 0);

describe('draining the deposit (AC-BLD-010.3)', () => {
  it('starts full, and has none on a map without a deposit', () => {
    expect(setUp().state.map.fuelLeft).toBe(fuel);
    const state = missionOn('B...', '....');
    placeBuilding(state, 'fuelRig', 'blue', 2, 0, FINISHED);
    tick(state);
    expect(state.map.fuelLeft).toBeNull();
    expect(drainedPercent(state.map)).toBe(0);
  });

  it('stays as it is without a fuel rig', () => {
    const { state } = setUp();
    runTicks(state, 100);
    expect(drained(state)).toBe(0);
  });

  it.each([1, 2, 3])('goes at a steady rate for each of %d fuel rigs', (rigs) => {
    const { state } = setUp(rigs);
    runTicks(state, secondsToTicks(10));
    expect(drained(state)).toBeCloseTo(10 * drainPerSecond * rigs);
    runTicks(state, secondsToTicks(30));
    expect(drained(state)).toBeCloseTo(40 * drainPerSecond * rigs);
  });

  it('is not slowed by a flare', () => {
    const { state } = setUp(1);
    bringFlareForward(state, 0);
    tick(state);
    const before = drained(state);
    runTicks(state, secondsToTicks(10));
    expect(isFlareOn(state)).toBe(true);
    expect(drained(state) - before).toBeCloseTo(10 * drainPerSecond);
  });

  it('is not slowed by a lack of fuel or a blackout', () => {
    const { state } = setUp(1);
    for (const x of [10, 14, 18]) placeBuilding(state, 'vehicleFactory', 'blue', x, 0, FINISHED);
    expect(factionFuel(state, 'blue').efficiency).toBeLessThan(0.5);
    state.surges.blue = { kind: 'blackout', endTick: secondsToTicks(5) };
    runTicks(state, secondsToTicks(10));
    expect(drained(state)).toBeCloseTo(10 * drainPerSecond);
  });

  it('begins when a fuel rig is finished, and says so once', () => {
    const { state, add } = setUp();
    const rig = add(1, false);
    const { buildTime } = VALUES.buildings.fuelRig;
    runTicks(state, secondsToTicks(buildTime) - 1);
    expect(drained(state)).toBe(0);
    tick(state);
    expect(rig.finished).toBe(true);
    expect(state.events).toEqual([
      { type: 'drainingBegan', id: rig.id, faction: 'blue', x: 4, y: 3 },
    ]);
    runTicks(state, secondsToTicks(1));
    expect(state.events).toEqual([]);
    expect(drained(state)).toBeCloseTo(drainPerSecond, 0);
  });

  it('says nothing of a fuel rig that finds the deposit empty', () => {
    const { state, add } = setUp();
    state.map.fuelLeft = 0;
    const rig = add(0, false);
    runTicks(state, secondsToTicks(VALUES.buildings.fuelRig.buildTime));
    expect(rig.finished).toBe(true);
    expect(state.events).toEqual([]);
  });

  it('ends with a fuel rig that is lost, and what is drained stays drained (AC-WAR-007.4)', () => {
    const { state } = setUp(2);
    runTicks(state, secondsToTicks(12));
    expect(drainedPercent(state.map)).toBe(2);
    const before = drained(state);
    for (const rig of state.buildings) rig.health = 0;
    runTicks(state, secondsToTicks(10));
    expect(state.buildings).toEqual([]);
    expect(drained(state)).toBe(before);
    expect(drainedPercent(state.map)).toBe(2);
  });

  it('empties it exactly, however many drain the last bit', () => {
    const { state } = setUp(3);
    state.map.fuelLeft = drainPerSecond / 100;
    expect(drainedPercent(state.map)).toBe(99);
    tick(state);
    expect(state.map.fuelLeft).toBe(0);
    expect(drainedPercent(state.map)).toBe(100);
    tick(state);
    expect(state.map.fuelLeft).toBe(0);
  });

  it('takes one fuel rig the time in values.md to the tick', () => {
    const { state } = setUp(1);
    // The last minute, because all of it is 20 minutes.
    state.map.fuelLeft = 60 * drainPerSecond;
    runTicks(state, secondsToTicks(60) - 1);
    expect(state.map.fuelLeft).toBeGreaterThan(0);
    tick(state);
    expect(state.map.fuelLeft).toBe(0);
  });

  it('is told in whole percent (AC-WAR-007.4)', () => {
    const percent = (share: number) => drainedPercent({ fuelLeft: fuel * (1 - share) });
    expect([0, 0.009, 0.1, 0.3, 0.5, 0.699, 0.7, 0.999, 1].map(percent)).toEqual([
      0, 0, 10, 30, 50, 69, 70, 99, 100,
    ]);
  });
});

describe('the fuel for the camp (AC-BLD-010.4)', () => {
  it('is added while it drains, and also once the deposit is empty', () => {
    const { state } = setUp(2);
    placeBuilding(state, 'fuelPlant', 'blue', 10, 0, FINISHED);
    const production = () => factionFuel(state, 'blue').production;
    const all = VALUES.buildings.fuelPlant.fuelProduced + 2 * fuelProduced;
    expect(production()).toBe(all);
    state.map.fuelLeft = 0;
    tick(state);
    expect(production()).toBe(all);
  });

  it('comes from a finished one only', () => {
    const { state, add } = setUp();
    add(0, false);
    expect(factionFuel(state, 'blue').production).toBe(0);
  });

  it('is cut by a flare as that of a plant is', () => {
    const { state } = setUp(1);
    bringFlareForward(state, 0);
    tick(state);
    expect(isFlareOn(state)).toBe(true);
    const production = fuelProduced * VALUES.flares.fuelFraction;
    expect(factionFuel(state, 'blue').production).toBe(production);
  });

  it('gets nothing from the research for more productive plants', () => {
    const { state } = setUp(1);
    state.bonuses = ['productivePlants'];
    expect(factionFuel(state, 'blue').production).toBe(fuelProduced);
  });

  it('fills a capacitor bank', () => {
    const { state } = setUp(1);
    const bank = placeBuilding(state, 'capacitorBank', 'blue', 10, 0, FINISHED);
    runTicks(state, secondsToTicks(10));
    expect(bank.charge).toBeCloseTo(10 * fuelProduced);
  });
});
