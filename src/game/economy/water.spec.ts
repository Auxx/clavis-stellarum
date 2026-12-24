import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { canPlace } from '../buildings/placement';
import type { ConstructibleType } from '../buildings/availability';
import { buildingAt, buildingsOf } from '../buildings/queries';
import { secondsToTicks, TICK_RATE } from '../clock';
import type { Command } from '../commands';
import type { Faction } from '../faction';
import { createMission, type MissionState, tick } from '../mission';
import { TEST_MISSION } from '../scenarios/test-mission';
import { missionOn } from '../testing/units';
import { VALUES } from '../values';
import { waterPerSecond } from './water';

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

describe('the water per second (AC-ECO-003.3, D-25.3)', () => {
  it('is nothing to show without a finished pump of the faction', () => {
    expect(waterPerSecond(setUp({ finished: false }).state, 'blue')).toBeUndefined();
    expect(waterPerSecond(setUp().state, 'red')).toBeUndefined();
  });

  it('is what the finished pumps add, and follows a second and a lost one', () => {
    const { state, pump } = setUp();
    expect(waterPerSecond(state, 'blue')).toBe(RATE);
    placeBuilding(state, 'waterPump', 'blue', 10, 6, { finished: true });
    expect(waterPerSecond(state, 'blue')).toBe(2 * RATE);
    pump.health = 0;
    expect(waterPerSecond(state, 'blue')).toBe(RATE);
  });

  it('is zero when the pumps stand still for lack of fuel', () => {
    expect(waterPerSecond(setUp({ fuel: false }).state, 'blue')).toBe(0);
  });

  it('is slowed by the fuel efficiency, and by a flare (AC-ECO-005.3)', () => {
    const { state } = setUp();
    const { fuelProduced } = VALUES.buildings.fuelPlant;
    const { fuelNeeded } = VALUES.buildings.barracks;
    // Barracks that use up the rest of the plant's fuel, so that a flare leaves a shortage.
    const barracks = (fuelProduced - VALUES.buildings.waterPump.fuelNeeded) / fuelNeeded;
    for (let i = 0; i < barracks; i++) {
      placeBuilding(state, 'barracks', 'blue', 2 * i, 7, { finished: true });
    }
    expect(waterPerSecond(state, 'blue')).toBe(RATE);
    state.tick = state.flare?.startTick ?? NaN;
    expect(waterPerSecond(state, 'blue')).toBeCloseTo(RATE * VALUES.flares.fuelFraction);
    state.tick = state.flare?.endTick ?? NaN;
    expect(waterPerSecond(state, 'blue')).toBe(RATE);
  });

  it('is what is added during a flare', () => {
    const { state } = setUp();
    placeBuilding(state, 'barracks', 'blue', 0, 7, { finished: true });
    placeBuilding(state, 'vehicleFactory', 'blue', 3, 6, { finished: true });
    placeBuilding(state, 'vehicleFactory', 'blue', 6, 6, { finished: true });
    state.tick = state.flare?.startTick ?? NaN;
    const rate = waterPerSecond(state, 'blue') ?? 0;
    expect(rate).toBeLessThan(RATE);
    const before = waterOf(state) + state.pumpedWater.blue;
    run(state, secondsToTicks(5));
    expect(waterOf(state) + state.pumpedWater.blue - before).toBeCloseTo(5 * rate);
  });
});

describe('a second pump in the test mission (AC-ECO-003.3, AC-ECO-004.3)', () => {
  const build = (buildingType: ConstructibleType, x: number, y: number): Command => ({
    type: 'construct',
    faction: 'blue',
    buildingType,
    x,
    y,
  });
  const finish = (state: MissionState, type: ConstructibleType, ...commands: Command[]) => {
    tick(state, commands);
    run(state, secondsToTicks(VALUES.buildings[type].buildTime));
  };
  const finishedPumps = (state: MissionState) =>
    buildingsOf(state, 'blue', 'waterPump').filter(({ finished }) => finished).length;
  /** The water blue gains in a time, the part that isn't a whole unit yet included. */
  const gained = (state: MissionState, seconds: number) => {
    const total = () => waterOf(state) + state.pumpedWater.blue;
    const before = total();
    run(state, secondsToTicks(seconds));
    return total() - before;
  };

  /**
   * Blue's camp at the start with a fuel plant and a pump on the near deposit, and a second
   * camp centre by the deposit in the middle of the map, with no pump yet.
   */
  function onePump() {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    const mobileCamp = state.units.find(
      ({ faction, type }) => faction === 'blue' && type === 'mobileCamp',
    );
    tick(state, [{ type: 'deploy', faction: 'blue', unitIds: [mobileCamp?.id ?? 0] }]);
    run(state, secondsToTicks(VALUES.buildings.campCentre.buildTime));
    // There is only one mobile camp, so the second camp centre is put there.
    placeBuilding(state, 'campCentre', 'blue', 33, 39, { finished: true });
    finish(state, 'fuelPlant', build('fuelPlant', 4, 31));
    finish(state, 'waterPump', build('waterPump', 10, 24));
    expect(finishedPumps(state)).toBe(1);
    return state;
  }
  const addSecondPump = (state: MissionState) => {
    finish(state, 'waterPump', build('waterPump', 30, 40));
    expect(finishedPumps(state)).toBe(2);
  };

  it('doubles the water when fuel covers the need', () => {
    const state = onePump();
    const one = gained(state, 60);
    expect(one).toBeCloseTo(60 * RATE);
    addSecondPump(state);
    expect(gained(state, 60)).toBeCloseTo(2 * one);
  });

  it('doubles only the share that is covered, which slows the first pump too', () => {
    const state = onePump();
    const plant = VALUES.buildings.fuelPlant.fuelProduced;
    const pumpNeed = VALUES.buildings.waterPump.fuelNeeded;
    const barracksNeed = VALUES.buildings.barracks.fuelNeeded;
    // Barracks that use up the rest of the plant's fuel, so that one pump is just covered.
    const barracks = (plant - pumpNeed) / barracksNeed;
    for (let i = 0; i < barracks; i++) {
      placeBuilding(state, 'barracks', 'blue', 3 + 2 * i, 35, { finished: true });
    }
    expect(gained(state, 60)).toBeCloseTo(60 * RATE);
    addSecondPump(state);
    const covered = plant / (plant + pumpNeed);
    expect(gained(state, 60)).toBeCloseTo(2 * 60 * RATE * covered);
  });
});
