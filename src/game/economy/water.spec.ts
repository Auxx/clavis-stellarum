import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { canPlace } from '../buildings/placement';
import { buildingAt } from '../buildings/queries';
import { secondsToTicks, TICK_RATE } from '../clock';
import type { Faction } from '../faction';
import { type MissionState, tick } from '../mission';
import { missionOn } from '../testing/units';
import { VALUES } from '../values';

/** Ice at 10..11 × 4..5, between the two starts. */
const MAP = [
  'B...................',
  '....................',
  '....................',
  '....................',
  '..........ii........',
  '..........ii........',
  '....................',
  '....................',
  '....................',
  '...................R',
];

const RATE = VALUES.economy.waterPerPumpPerSecond;

const run = (state: MissionState, ticks: number) => {
  for (let i = 0; i < ticks; i++) tick(state);
};
const waterOf = (state: MissionState, faction: Faction = 'blue') => state.resources[faction].water;

/** A map with a finished pump of blue's on the ice, and enough fuel for it. */
function setUp({ fuel = true, finished = true } = {}) {
  const state = missionOn(...MAP);
  if (fuel) placeBuilding(state, 'fuelPlant', 'blue', 2, 2, { finished: true });
  const pump = placeBuilding(state, 'waterPump', 'blue', 10, 4, { finished });
  return { state, pump };
}

describe('pumping (AC-ECO-003.1)', () => {
  it('adds water at the rate in VALUES for as long as the mission runs', () => {
    const { state } = setUp();
    const start = waterOf(state);
    run(state, secondsToTicks(10));
    expect(waterOf(state)).toBe(start + 10 * RATE);
    // It never runs dry.
    run(state, secondsToTicks(600));
    expect(waterOf(state)).toBe(start + 610 * RATE);
  });

  it('adds for each pump', () => {
    const { state } = setUp();
    placeBuilding(state, 'waterPump', 'blue', 10, 6, { finished: true });
    // The second pump stands on ground here, which doesn't matter once it is built.
    const start = waterOf(state);
    run(state, secondsToTicks(5));
    expect(waterOf(state)).toBe(start + 2 * 5 * RATE);
  });

  it('keeps stored water whole, and loses none of the fractions between ticks', () => {
    const { state } = setUp();
    const start = waterOf(state);
    run(state, 1);
    expect(waterOf(state)).toBe(start);
    expect(state.pumpedWater.blue).toBeCloseTo(RATE / TICK_RATE);
    run(state, secondsToTicks(1) - 1);
    expect(waterOf(state)).toBe(start + RATE);
    expect(Number.isInteger(waterOf(state))).toBe(true);
  });

  it('adds nothing while the pump is rising', () => {
    const { state } = setUp({ finished: false });
    const start = waterOf(state);
    run(state, secondsToTicks(VALUES.buildings.waterPump.buildTime) - 1);
    expect(waterOf(state)).toBe(start);
  });

  it('is slowed by the fuel efficiency (AC-ECO-004.3)', () => {
    // Without a fuel plant nothing covers the pump's need, so it doesn't pump at all.
    const { state } = setUp({ fuel: false });
    const start = waterOf(state);
    run(state, secondsToTicks(10));
    expect(waterOf(state)).toBe(start);

    // With half the need covered, it pumps at half the rate.
    const need = VALUES.buildings.waterPump.fuelNeeded;
    const plant = VALUES.buildings.fuelPlant.fuelProduced;
    const pumps = (2 * plant) / need;
    const halfFed = missionOn(...MAP);
    placeBuilding(halfFed, 'fuelPlant', 'blue', 2, 2, { finished: true });
    for (let i = 0; i < pumps; i++) {
      placeBuilding(halfFed, 'waterPump', 'blue', 2 * i, 7, { finished: true });
    }
    const before = waterOf(halfFed);
    run(halfFed, secondsToTicks(10));
    expect(waterOf(halfFed)).toBe(before + (pumps * 10 * RATE) / 2);
  });

  it("adds to the pump's own faction only", () => {
    const state = missionOn(...MAP);
    placeBuilding(state, 'fuelPlant', 'red', 2, 2, { finished: true });
    placeBuilding(state, 'waterPump', 'red', 10, 4, { finished: true });
    const blue = waterOf(state, 'blue');
    const red = waterOf(state, 'red');
    run(state, secondsToTicks(3));
    expect(waterOf(state, 'blue')).toBe(blue);
    expect(waterOf(state, 'red')).toBe(red + 3 * RATE);
  });
});

describe('a lost pump (AC-ECO-003.2)', () => {
  it('stops adding water from the tick it is destroyed', () => {
    const { state, pump } = setUp();
    run(state, secondsToTicks(2));
    const before = waterOf(state);
    const pumped = state.pumpedWater.blue;
    pump.health = 0;
    run(state, 1);
    expect(state.buildings).not.toContain(pump);
    expect(waterOf(state)).toBe(before);
    expect(state.pumpedWater.blue).toBe(pumped);
    run(state, secondsToTicks(10));
    expect(waterOf(state)).toBe(before);
  });

  it.each<Faction>(['blue', 'red'])('leaves the deposit free for %s to pump again', (faction) => {
    const { state, pump } = setUp();
    // A camp centre within reach of the ice, for either faction.
    placeBuilding(state, 'campCentre', faction, 13, 4, { finished: true });
    expect(canPlace(state, faction, 'waterPump', 10, 4).allowed).toBe(false);
    pump.health = 0;
    run(state, 1);
    expect(buildingAt(state, { x: 10, y: 4 })).toBeUndefined();
    expect(canPlace(state, faction, 'waterPump', 10, 4)).toMatchObject({ allowed: true });

    if (faction === 'red') placeBuilding(state, 'fuelPlant', 'red', 15, 7, { finished: true });
    placeBuilding(state, 'waterPump', faction, 10, 4, { finished: true });
    const before = waterOf(state, faction);
    run(state, secondsToTicks(4));
    expect(waterOf(state, faction)).toBe(before + 4 * RATE);
  });
});
