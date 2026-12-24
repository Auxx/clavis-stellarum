import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { secondsToTicks, TICK_RATE } from '../clock';
import { createMission, type MissionState, tick } from '../mission';
import { missionOn } from '../testing/units';
import { createUnit } from '../units/unit';
import { VALUES } from '../values';
import { announceFlare, flareFactor, flareLight, flareStatus } from './flares';

// The game's code is compiled without the DOM's types, where this is declared.
declare function structuredClone<T>(value: T): T;

const { first, intervalMin, intervalMax, warning, length, fuelFraction } = VALUES.flares;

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

const run = (state: MissionState, ticks: number) => {
  for (let i = 0; i < ticks; i++) tick(state);
};

/** Runs the mission and returns the tick each flare starts at, up to `until` seconds. */
function startsOf(seed: number, until: number): number[] {
  const state = createMission({
    scenario: { name: 'test', map: { name: 'test', rows: MAP }, units: [] },
    seed,
  });
  const starts: number[] = [];
  let before = false;
  for (let i = 0; i < secondsToTicks(until); i++) {
    tick(state);
    const during = flareFactor(state) < 1;
    if (during && !before) starts.push(state.tick);
    before = during;
  }
  return starts;
}

describe('the flare schedule (AC-ECO-005.1)', () => {
  it('starts the first flare at the time in VALUES', () => {
    const state = missionOn(...MAP);
    run(state, secondsToTicks(first) - 1);
    expect(flareFactor(state)).toBe(1);
    tick(state);
    expect(flareFactor(state)).toBe(fuelFraction);
  });

  it('starts each later flare after a gap in the range in VALUES', () => {
    const starts = startsOf(7, 2500);
    expect(starts.length).toBeGreaterThanOrEqual(8);
    expect(starts[0]).toBe(secondsToTicks(first));
    const gaps = starts.slice(1).map((start, i) => (start - (starts[i] ?? 0)) / TICK_RATE - length);
    for (const gap of gaps) {
      expect(gap).toBeGreaterThanOrEqual(intervalMin - 0.05);
      expect(gap).toBeLessThanOrEqual(intervalMax + 0.05);
    }
    // The gaps are drawn, not all the same.
    expect(new Set(gaps).size).toBeGreaterThan(1);
  });

  it('repeats the flares for the same seed and changes them for another', () => {
    expect(startsOf(7, 1500)).toEqual(startsOf(7, 1500));
    expect(startsOf(7, 1500)).not.toEqual(startsOf(8, 1500));
  });
});

describe('the effect of a flare (AC-ECO-005.3 to 005.5)', () => {
  it('cuts the production factor for the length of the flare, then returns it to 1', () => {
    const state = missionOn(...MAP);
    run(state, secondsToTicks(first) + secondsToTicks(length) - 1);
    expect(flareFactor(state)).toBe(fuelFraction);
    tick(state);
    expect(flareFactor(state)).toBe(1);
    // And stays normal until the next one.
    run(state, secondsToTicks(intervalMin) - 2);
    expect(flareFactor(state)).toBe(1);
  });

  it('slows pumping for both factions while it lasts', () => {
    const state = missionOn(...MAP);
    // Five pumps need all of the plant's production when there is no flare.
    const pumps = VALUES.buildings.fuelPlant.fuelProduced / VALUES.buildings.waterPump.fuelNeeded;
    for (const faction of ['blue', 'red'] as const) {
      const left = faction === 'blue' ? 0 : 10;
      placeBuilding(state, 'fuelPlant', faction, left + 2, 2, { finished: true });
      for (let i = 0; i < pumps; i++) {
        placeBuilding(state, 'waterPump', faction, left + 2 * i, 7, { finished: true });
      }
    }
    const rate = pumps * VALUES.economy.waterPerPumpPerSecond;
    // Stored water is whole, so count what is waiting to be added too.
    const total = (faction: 'blue' | 'red') =>
      state.resources[faction].water + state.pumpedWater[faction];
    const gained = (seconds: number) => {
      const before = [total('blue'), total('red')];
      run(state, secondsToTicks(seconds));
      return [total('blue') - (before[0] ?? 0), total('red') - (before[1] ?? 0)].map(
        (n) => Math.round(n * 1e6) / 1e6,
      );
    };
    expect(gained(10)).toEqual([10 * rate, 10 * rate]);
    run(state, secondsToTicks(first - 10) - 1);
    // The flare starts with the next tick.
    run(state, 1);
    expect(gained(10)).toEqual([10 * rate * fuelFraction, 10 * rate * fuelFraction]);
    run(state, secondsToTicks(length - 10));
    expect(gained(10)).toEqual([10 * rate, 10 * rate]);
  });

  it('damages no unit or building', () => {
    const state = missionOn(...MAP);
    for (const faction of ['blue', 'red'] as const) {
      const left = faction === 'blue' ? 2 : 14;
      placeBuilding(state, 'fuelPlant', faction, left, 2, { finished: true });
      createUnit(state, 'rifleInfantry', faction, left + 0.5, 7.5);
      createUnit(state, 'mainTank', faction, left + 2.5, 7.5);
    }
    const health = () => [...state.units, ...state.buildings].map((each) => each.health);
    const before = health();
    expect(before).toHaveLength(6);
    for (let i = 0; i < secondsToTicks(first + length + 1); i++) {
      tick(state);
      // They hold only what happened in the last tick.
      expect(state.events).toEqual([]);
    }
    expect(health()).toEqual(before);
  });
});

describe('flareStatus', () => {
  it('counts down in the warning time, then shows the flare under way', () => {
    const state = missionOn(...MAP);
    run(state, secondsToTicks(first - warning) - 1);
    expect(flareStatus(state)).toEqual({ phase: 'none' });
    tick(state);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: warning });
    run(state, secondsToTicks(warning) - 1);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: 1 });
    tick(state);
    expect(flareStatus(state)).toEqual({ phase: 'under way', seconds: length });
    run(state, secondsToTicks(length));
    expect(flareStatus(state)).toEqual({ phase: 'none' });
  });
});

describe('flareLight', () => {
  it('fades in, holds, and fades out over the flare', () => {
    const state = missionOn(...MAP);
    run(state, secondsToTicks(first) - 1);
    expect(flareLight(state)).toBe(0);
    run(state, secondsToTicks(1));
    const early = flareLight(state);
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(1);
    run(state, secondsToTicks(10));
    expect(flareLight(state)).toBe(1);
    run(state, secondsToTicks(length - 11 - 1));
    const late = flareLight(state);
    expect(late).toBeGreaterThan(0);
    expect(late).toBeLessThan(1);
    run(state, secondsToTicks(2));
    expect(flareLight(state)).toBe(0);
  });
});

describe('flares that the script announces (AC-TUT-001.7)', () => {
  const quiet = () =>
    createMission({
      scenario: {
        name: 'test',
        map: { name: 'test', rows: MAP },
        units: [],
        flares: 'announced',
      },
      seed: 1,
    });

  it('has none by itself, and plans none', () => {
    const state = quiet();
    for (let i = 0; i < secondsToTicks(first + intervalMax + 2 * length); i++) {
      tick(state);
      expect(state.flare).toBeNull();
    }
    expect(flareStatus(state)).toEqual({ phase: 'none' });
    expect(flareFactor(state)).toBe(1);
    expect(flareLight(state)).toBe(0);
  });

  it('starts after the usual warning, and plans none after it', () => {
    const state = quiet();
    run(state, 50);
    announceFlare(state);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: warning });
    run(state, secondsToTicks(warning) - 1);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: 1 });
    expect(flareFactor(state)).toBe(1);
    tick(state);
    expect(flareStatus(state)).toEqual({ phase: 'under way', seconds: length });
    expect(flareFactor(state)).toBe(fuelFraction);
    run(state, secondsToTicks(length) - 1);
    expect(flareFactor(state)).toBe(fuelFraction);
    tick(state);
    expect(state.flare).toBeNull();
    expect(flareFactor(state)).toBe(1);
  });

  it.each([
    ['is still coming', warning / 2],
    ['is under way', warning + length / 2],
  ])('has one that is announced while another %s wait until that is over', (_, seconds) => {
    const state = quiet();
    announceFlare(state);
    run(state, secondsToTicks(seconds));
    const before = structuredClone(state.flare);
    announceFlare(state);
    expect(state.flare).toEqual(before);

    run(state, secondsToTicks(warning + length - seconds) - 1);
    expect(flareStatus(state)).toEqual({ phase: 'under way', seconds: 1 });
    // It gets its whole warning too.
    tick(state);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: warning });
    run(state, secondsToTicks(warning));
    expect(flareStatus(state)).toEqual({ phase: 'under way', seconds: length });
    run(state, secondsToTicks(length));
    expect(state.flare).toBeNull();
  });

  it('forgets none of several that wait', () => {
    const state = quiet();
    for (let i = 0; i < 3; i++) announceFlare(state);
    let starts = 0;
    let before = 1;
    for (let i = 0; i < secondsToTicks(4 * (warning + length)); i++) {
      tick(state);
      const now = flareFactor(state);
      if (now < before) starts++;
      before = now;
    }
    expect(starts).toBe(3);
    expect(state.flare).toBeNull();
  });

  it('refuses to announce one in a mission with random flares', () => {
    const state = missionOn(...MAP);
    expect(() => announceFlare(state)).toThrow(/random/);
  });
});
