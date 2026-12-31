import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { secondsToTicks, TICK_RATE } from '../clock';
import { createMission, type MissionState, tick } from '../mission';
import { missionOn } from '../testing/units';
import { armourOf } from '../combat/damage';
import { TEST_MISSION } from '../scenarios/test-mission';
import { createUnit, soldiersShown } from '../units/unit';
import { UNIT_TYPES, VALUES } from '../values';
import {
  announceFlare,
  flareFactor,
  flareLight,
  flareStatus,
  isHurtByFlare,
  unitsInTheOpen,
} from './flares';
import { tellOfFlare } from './flare-warnings';

// The game's code is compiled without the DOM's types, where this is declared.
declare function structuredClone<T>(value: T): T;

const { first, intervalMin, intervalMax, warning, length, fuelFraction, damagePerSecond } =
  VALUES.flares;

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
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: warning, strength: 'ordinary' });
    run(state, secondsToTicks(warning) - 1);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: 1, strength: 'ordinary' });
    tick(state);
    expect(flareStatus(state)).toEqual({
      phase: 'under way',
      seconds: length,
      strength: 'ordinary',
    });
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
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: warning, strength: 'ordinary' });
    run(state, secondsToTicks(warning) - 1);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: 1, strength: 'ordinary' });
    expect(flareFactor(state)).toBe(1);
    tick(state);
    expect(flareStatus(state)).toEqual({
      phase: 'under way',
      seconds: length,
      strength: 'ordinary',
    });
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
    expect(flareStatus(state)).toEqual({ phase: 'under way', seconds: 1, strength: 'ordinary' });
    // It gets its whole warning too.
    tick(state);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: warning, strength: 'ordinary' });
    run(state, secondsToTicks(warning));
    expect(flareStatus(state)).toEqual({
      phase: 'under way',
      seconds: length,
      strength: 'ordinary',
    });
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

/** A rock overhang whose shade is the four tiles from (3, 4) to (6, 4), and (6, 3). */
const SHELTER_MAP = [
  'B...................',
  '....................',
  '..####..............',
  '..####h.............',
  '...hhhh.............',
  '....................',
  '....................',
  '....................',
  '....................',
  '...................R',
];
const SHADE = { x: 4.5, y: 4.5 };
const OPEN = { x: 4.5, y: 7.5 };
// Nothing hurts workers (AC-UNT-018.1).
const LIGHT_TYPES = UNIT_TYPES.filter((type) => armourOf(type) === 'light' && type !== 'workers');
const HEAVY_TYPES = UNIT_TYPES.filter((type) => armourOf(type) === 'heavy');

/** A mission in which the first tick is the first of a flare. */
function burning({ hurt = true, startTick = 1 } = {}): MissionState {
  const state = createMission({
    scenario: {
      name: 'test',
      map: { name: 'test', rows: SHELTER_MAP, objects: [{ kind: 'overhang', x: 2, y: 2 }] },
      units: [],
      uncovered: true,
      ...(hurt ? { flaresHurtUnits: true } : {}),
    },
    seed: 1,
  });
  state.flare = {
    startTick,
    endTick: startTick + secondsToTicks(length),
    told: false,
    strength: 'ordinary',
  };
  return state;
}

describe('the damage of a flare (REQ-ECO-006)', () => {
  it.each(LIGHT_TYPES)('takes health from a %s in the open, of both factions', (type) => {
    const state = burning();
    const blue = createUnit(state, type, 'blue', 1.5, 7.5);
    const red = createUnit(state, type, 'red', 18.5, 1.5);
    run(state, secondsToTicks(10));
    const left = VALUES.units[type].health - 10 * damagePerSecond;
    expect(blue.health).toBeCloseTo(left);
    expect(red.health).toBeCloseTo(left);
  });

  it('takes nothing from an animal, though its armour is light (AC-WLD-001.3)', () => {
    const state = burning();
    const nipper = createUnit(state, 'nipper', 'wildlife', OPEN.x, OPEN.y);
    tick(state);
    expect(isHurtByFlare(state, nipper)).toBe(false);
    run(state, secondsToTicks(length));
    expect(nipper.health).toBe(VALUES.units.nipper.health);
  });

  it.each(HEAVY_TYPES)('takes nothing from a %s in the open', (type) => {
    const state = burning();
    const unit = createUnit(state, type, 'blue', OPEN.x, OPEN.y);
    run(state, secondsToTicks(length));
    expect(unit.health).toBe(VALUES.units[type].health);
  });

  it('takes nothing in shelter, and starts and stops as the unit leaves and enters it', () => {
    const state = burning();
    const unit = createUnit(state, 'rifleInfantry', 'blue', SHADE.x, SHADE.y);
    const full = unit.health;
    const goTo = ({ x, y }: { x: number; y: number }) => {
      Object.assign(unit, { x, y, hold: { x, y } });
      run(state, secondsToTicks(5));
    };
    goTo(SHADE);
    expect(unit.health).toBe(full);
    goTo(OPEN);
    expect(unit.health).toBeCloseTo(full - 5 * damagePerSecond);
    const hurt = unit.health;
    goTo(SHADE);
    expect(unit.health).toBe(hurt);
  });

  it('takes health in every tick of the flare and in no other', () => {
    const state = burning({ startTick: 5 });
    const unit = createUnit(state, 'rifleInfantry', 'blue', OPEN.x, OPEN.y);
    const full = unit.health;
    run(state, 4);
    expect(unit.health).toBe(full);
    run(state, 1);
    expect(unit.health).toBeCloseTo(full - damagePerSecond / TICK_RATE);
    run(state, secondsToTicks(length) - 1);
    const after = unit.health;
    expect(after).toBeCloseTo(full - length * damagePerSecond);
    run(state, secondsToTicks(5));
    expect(unit.health).toBe(after);
  });

  it('does nothing in a mission that does not say so, such as the practice battle (AC-TUT-005.3)', () => {
    const state = burning({ hurt: false });
    const unit = createUnit(state, 'rifleInfantry', 'blue', OPEN.x, OPEN.y);
    expect(isHurtByFlare(state, unit)).toBe(false);
    run(state, secondsToTicks(length));
    expect(unit.health).toBe(VALUES.units.rifleInfantry.health);
    expect(createMission({ scenario: TEST_MISSION, seed: 1 }).flaresHurtUnits).toBe(false);
  });

  it('never destroys a unit that had full health (AC-ECO-006.5)', () => {
    for (const type of UNIT_TYPES) {
      const state = burning();
      const unit = createUnit(state, type, 'blue', OPEN.x, OPEN.y);
      run(state, secondsToTicks(length) + 1);
      expect(state.units, type).toContain(unit);
      expect(unit.health, type).toBeGreaterThan(0);
    }
  });

  it('takes exactly half of a squad of rifle infantry, and the rest in a second flare (D-34.4)', () => {
    const state = burning();
    const squad = createUnit(state, 'rifleInfantry', 'blue', OPEN.x, OPEN.y);
    run(state, secondsToTicks(length));
    expect(squad.health).toBe(VALUES.units.rifleInfantry.health / 2);
    expect(soldiersShown(state, squad)).toBe(2);
    const startTick = state.tick + 1;
    state.flare = {
      startTick,
      endTick: startTick + secondsToTicks(length),
      told: true,
      strength: 'ordinary',
    };
    run(state, secondsToTicks(length));
    expect(state.units).not.toContain(squad);
  });

  it('destroys a unit that is nearly gone in the same tick, and never goes below zero', () => {
    const state = burning();
    const unit = createUnit(state, 'rifleInfantry', 'blue', OPEN.x, OPEN.y);
    unit.health = damagePerSecond / TICK_RATE / 2;
    tick(state);
    expect(unit.health).toBe(0);
    expect(state.units).not.toContain(unit);
    expect(state.events).toMatchObject([{ type: 'destroyed', id: unit.id }]);
  });

  it('adds to the shots of the same tick, after they are fired', () => {
    const shotOnly = burning({ hurt: false });
    const target = createUnit(shotOnly, 'rifleInfantry', 'blue', OPEN.x, OPEN.y);
    createUnit(shotOnly, 'rifleInfantry', 'red', OPEN.x + 3, OPEN.y);
    tick(shotOnly);
    const shot = VALUES.units.rifleInfantry.health - target.health;
    expect(shot).toBeGreaterThan(0);

    const state = burning();
    const weak = createUnit(state, 'rifleInfantry', 'blue', OPEN.x, OPEN.y);
    const enemy = createUnit(state, 'rifleInfantry', 'red', OPEN.x + 3, OPEN.y);
    // Neither the shot nor the flare is enough alone. It still fires, so the flare comes later.
    weak.health = shot + damagePerSecond / TICK_RATE / 2;
    tick(state);
    expect(state.units).toEqual([enemy]);
    expect(enemy.health).toBeCloseTo(
      VALUES.units.rifleInfantry.health - shot - damagePerSecond / TICK_RATE,
    );
  });

  it('spares buildings (AC-ECO-005.5)', () => {
    const state = burning();
    const plant = placeBuilding(state, 'fuelPlant', 'blue', 10, 6, { finished: true });
    run(state, secondsToTicks(length));
    expect(plant.health).toBe(VALUES.buildings.fuelPlant.health);
  });

  it('raises no alert, whatever it hurts (AC-ECO-006.6)', () => {
    const state = burning();
    UNIT_TYPES.forEach((type, i) => createUnit(state, type, 'blue', 2.5 + 2 * i, 7.5));
    for (let i = 0; i < secondsToTicks(length); i++) {
      tick(state);
      expect(state.events.filter(({ type }) => type === 'underAttack')).toEqual([]);
    }
  });

  it.each(['harvester', 'mobileCamp'] as const)(
    'leaves the alert for a %s that is fired at (AC-UNT-006.3)',
    (type) => {
      const state = burning();
      const unit = createUnit(state, type, 'blue', OPEN.x, OPEN.y);
      createUnit(state, 'rifleInfantry', 'red', OPEN.x + 3, OPEN.y);
      tick(state);
      expect(state.events).toContainEqual(
        expect.objectContaining({ type: 'underAttack', id: unit.id }),
      );
    },
  );
});

describe('isHurtByFlare (AC-ECO-006.4)', () => {
  it('is so only for a light unit in the open while a flare is under way', () => {
    const state = burning({ startTick: 5 });
    const squad = createUnit(state, 'rifleInfantry', 'blue', OPEN.x, OPEN.y);
    const hidden = createUnit(state, 'scoutVehicle', 'blue', SHADE.x, SHADE.y);
    const tank = createUnit(state, 'mainTank', 'blue', 10.5, 7.5);
    const hurt = () => [squad, hidden, tank].map((unit) => isHurtByFlare(state, unit));
    state.tick = 4;
    expect(hurt()).toEqual([false, false, false]);
    state.tick = 5;
    expect(hurt()).toEqual([true, false, false]);
    state.tick = state.flare?.endTick ?? NaN;
    expect(hurt()).toEqual([false, false, false]);
  });
});

describe('unitsInTheOpen (AC-ECO-006.4)', () => {
  it("counts a faction's light units outside shelter, while a flare is announced or under way", () => {
    const startTick = secondsToTicks(warning) + 5;
    const state = burning({ startTick });
    createUnit(state, 'rifleInfantry', 'blue', OPEN.x, OPEN.y);
    createUnit(state, 'scoutVehicle', 'blue', 8.5, 7.5);
    createUnit(state, 'rocketInfantry', 'blue', SHADE.x, SHADE.y);
    createUnit(state, 'mainTank', 'blue', 10.5, 7.5);
    createUnit(state, 'rifleInfantry', 'red', 16.5, 7.5);
    state.tick = 4;
    expect(unitsInTheOpen(state, 'blue')).toBe(0);
    tellOfFlare(state);
    for (const at of [5, startTick, (state.flare?.endTick ?? NaN) - 1]) {
      state.tick = at;
      expect(unitsInTheOpen(state, 'blue')).toBe(2);
      expect(unitsInTheOpen(state, 'red')).toBe(1);
    }
    state.tick = state.flare?.endTick ?? NaN;
    expect(unitsInTheOpen(state, 'blue')).toBe(0);
  });

  it('is none where flares hurt nobody', () => {
    const state = burning({ hurt: false });
    createUnit(state, 'rifleInfantry', 'blue', OPEN.x, OPEN.y);
    state.tick = 5;
    expect(unitsInTheOpen(state, 'blue')).toBe(0);
  });
});
