import { beforeEach, describe, expect, it } from 'vitest';
import { fullHealthOf } from '../bonuses';
import { type Building, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import type { Faction, Side } from '../faction';
import { createMission, type MissionState, tick } from '../mission';
import { createRandom } from '../random';
import { runTicks } from '../testing/run-ticks';
import { missionOn } from '../testing/units';
import { type Mutation, MUTATIONS, type UnitType, VALUES } from '../values';
import { live, mutate } from './living';
import { orderMove } from './order-move';
import { createUnit, soldiersShown, type Unit } from './unit';

// Every browser and Node have it, but its type is in the DOM types, which game
// logic leaves out (A-1.3).
declare function structuredClone<T>(value: T): T;

const ROWS = [
  `B${'.'.repeat(49)}`,
  ...Array<string>(28).fill('.'.repeat(50)),
  `${'.'.repeat(49)}R`,
];
const REST = secondsToTicks(5);
const SECOND = secondsToTicks(1);

let state: MissionState;
beforeEach(() => {
  state = missionOn(...ROWS);
});

const add = (type: UnitType, faction: Side = 'green', x = 10.5, y = 10.5): Unit =>
  createUnit(state, type, faction, x, y);

/** Takes health away, as any damage does. The next tick sees it. */
const hurt = (unit: Unit, damage: number) => {
  unit.health -= damage;
};

/** Hurts a unit and lets it get away from the fight, to the very tick in which that counts. */
const survive = (unit: Unit, damage: number) => {
  hurt(unit, damage);
  runTicks(state, REST + 1);
};

const mutationsOf = (unit: Unit): readonly Mutation[] => unit.living?.mutations ?? [];

/** A clinic of green's on 20..21 x 10..11, with a plant far away that covers its need. */
function withClinic(): { clinic: Building; plant: Building } {
  const clinic = placeBuilding(state, 'geneClinic', 'green', 20, 10, { finished: true });
  const plant = placeBuilding(state, 'fuelPlant', 'green', 40, 25, { finished: true });
  return { clinic, plant };
}
/** Just within reach of the clinic, and just out of it: its left edge is at 20. */
const NEAR = 14.1;
const FAR = 13.9;

describe('the values of living units', () => {
  it('are those in values.md', () => {
    expect(VALUES.living).toEqual({
      rest: 5,
      healthPerSecond: 1,
      trooperHealthPerSecond: 3,
      lossPerMutation: 0.5,
      mostMutations: 2,
    });
    expect(VALUES.geneClinic).toEqual({ reach: 6, healthPerSecond: 5 });
    expect(VALUES.mutations).toEqual({
      thickSkin: 1.4,
      strongMuscles: 1.4,
      quickLegs: 1.3,
      fastHealing: 2,
    });
    expect(VALUES.buildings.geneClinic).toEqual({
      substrate: 0,
      buildTime: 0,
      health: 600,
      fuelProduced: 0,
      fuelNeeded: 30,
      size: { width: 2, height: 2 },
      vision: 5,
    });
  });
});

describe('healing (AC-UNT-013.2)', () => {
  it.each([
    'augmentedTrooper',
    'rifleInfantry',
    'rocketInfantry',
    'tamedBeast',
    'chimera',
  ] as const)(
    'gives a %s of green its health back once it has been left alone for 5 seconds',
    (type) => {
      const unit = add(type);
      hurt(unit, 30);
      const { health } = unit;
      // The first tick sees the damage.
      runTicks(state, REST);
      expect(unit.health).toBe(health);
      tick(state);
      expect(unit.health).toBeGreaterThan(health);
    },
  );

  it.each([
    ['tamedBeast', 1],
    ['rifleInfantry', 1],
    ['chimera', 1],
    ['augmentedTrooper', 3],
  ] as const)('gives a %s %i health per second (AC-UNT-014.2)', (type, rate) => {
    const unit = add(type);
    survive(unit, 40);
    const { health } = unit;
    runTicks(state, 4 * SECOND);
    expect(unit.health - health).toBeCloseTo(4 * rate, 4);
  });

  it('stops at exactly full health', () => {
    const unit = add('augmentedTrooper');
    survive(unit, 5);
    runTicks(state, 10 * SECOND);
    expect(unit.health).toBe(VALUES.units.augmentedTrooper.health);
  });

  it.each([
    ['mainTank', 'green'],
    ['repairBot', 'green'],
    ['mech', 'green'],
    ['rifleInfantry', 'blue'],
    ['rifleInfantry', 'red'],
    ['nipper', 'wildlife'],
    ['slab', 'wildlife'],
  ] as const)('never heals a %s of %s (AC-UNT-013.1)', (type, side) => {
    const unit = add(type, side);
    hurt(unit, 30);
    const { health } = unit;
    runTicks(state, 20 * SECOND);
    expect(unit.health).toBe(health);
  });

  it('starts the 5 seconds again with every hit', () => {
    const unit = add('tamedBeast');
    hurt(unit, 20);
    runTicks(state, REST - 10);
    hurt(unit, 20);
    const { health } = unit;
    runTicks(state, REST);
    expect(unit.health).toBe(health);
    tick(state);
    expect(unit.health).toBeGreaterThan(health);
  });

  it('sees the hits of a weapon', () => {
    // It can't bite as far as a rifle reaches, so it is only hit.
    const beast = add('tamedBeast');
    const squad = add('rifleInfantry', 'blue', 14.5, 10.5);
    runTicks(state, 4 * SECOND);
    squad.health = 0;
    tick(state);
    const { health } = beast;
    expect(health).toBeLessThan(VALUES.units.tamedBeast.health);
    runTicks(state, REST - 2 * SECOND);
    expect(beast.health).toBe(health);
    runTicks(state, 3 * SECOND);
    expect(beast.health).toBeGreaterThan(health);
  });

  it('sees a shot in the very tick in which it lands', () => {
    const beast = add('tamedBeast');
    hurt(beast, 90);
    // The next tick would be the one in which it has got away.
    runTicks(state, REST);
    const { health } = beast;
    // Its first shot is in that tick.
    add('rifleInfantry', 'blue', 14.5, 10.5);
    tick(state);
    expect(beast.health).toBeLessThan(health);
    expect(beast.living?.healing).toBe(false);
    expect(beast.living?.earned).toBe(0);
  });

  it('waits for 5 seconds after its own last shot too', () => {
    const squad = add('augmentedTrooper');
    // It has no weapon and much health.
    const target = add('mobileCamp', 'blue', 13.5, 10.5);
    hurt(squad, 30);
    const { health } = squad;
    runTicks(state, 10 * SECOND);
    expect(target.health).toBeLessThan(VALUES.units.mobileCamp.health);
    expect(squad.health).toBe(health);
    target.health = 0;
    runTicks(state, REST - SECOND);
    expect(squad.health).toBe(health);
    runTicks(state, 2 * SECOND);
    expect(squad.health).toBeGreaterThan(health);
  });

  it('never brings back a unit that fell', () => {
    withClinic();
    const unit = add('tamedBeast', 'green', NEAR);
    unit.health = 0;
    tick(state);
    expect(state.units).not.toContain(unit);
    expect(unit.health).toBe(0);
  });

  it('says of a unit whether it is healing now', () => {
    const unit = add('augmentedTrooper');
    tick(state);
    expect(unit.living?.healing).toBe(false);
    hurt(unit, 5);
    runTicks(state, REST);
    expect(unit.living?.healing).toBe(false);
    tick(state);
    expect(unit.living?.healing).toBe(true);
    runTicks(state, 5 * SECOND);
    expect(unit.living?.healing).toBe(false);
  });
});

describe('healing near a gene clinic (AC-BLD-009.1)', () => {
  it('adds 5 health per second within its reach, and nothing beyond it', () => {
    withClinic();
    const near = add('tamedBeast', 'green', NEAR);
    const far = add('tamedBeast', 'green', FAR, 11.5);
    hurt(near, 70);
    hurt(far, 70);
    runTicks(state, REST + 1);
    const before = [near.health, far.health] as const;
    runTicks(state, 2 * SECOND);
    expect(near.health - before[0]).toBeCloseTo(12, 4);
    expect(far.health - before[1]).toBeCloseTo(2, 4);
  });

  it('adds it during a fight too, but not what a unit gets back by itself', () => {
    withClinic();
    const unit = add('tamedBeast', 'green', NEAR);
    hurt(unit, 60);
    tick(state);
    const { health } = unit;
    runTicks(state, 2 * SECOND);
    expect(unit.health - health).toBeCloseTo(10, 4);
    expect(unit.living?.healing).toBe(true);
  });

  it('does not add up with a second clinic', () => {
    withClinic();
    placeBuilding(state, 'geneClinic', 'green', 20, 13, { finished: true });
    const unit = add('tamedBeast', 'green', NEAR + 1, 12.5);
    hurt(unit, 60);
    tick(state);
    const { health } = unit;
    runTicks(state, SECOND);
    expect(unit.health - health).toBeCloseTo(5, 4);
  });

  it.each(['mainTank', 'repairBot'] as const)('does nothing for a %s of green', (type) => {
    withClinic();
    const unit = add(type, 'green', NEAR);
    hurt(unit, 30);
    const { health } = unit;
    runTicks(state, 10 * SECOND);
    expect(unit.health).toBe(health);
  });
});

describe('earning a mutation (AC-UNT-013.3)', () => {
  const HALF = VALUES.units.tamedBeast.health / 2;
  let unit: Unit;
  beforeEach(() => {
    unit = add('tamedBeast');
  });

  it('takes half of the full health, lost in one fight and survived for 5 seconds', () => {
    hurt(unit, HALF);
    runTicks(state, REST);
    expect(unit.living?.earned).toBe(0);
    tick(state);
    expect(unit.living?.earned).toBe(1);
  });

  it('takes no less than half', () => {
    survive(unit, HALF - 1);
    expect(unit.living?.earned).toBe(0);
  });

  it('counts what was lost in several fights, whatever was healed between them', () => {
    survive(unit, HALF / 2);
    runTicks(state, 60 * SECOND);
    expect(unit.health).toBe(VALUES.units.tamedBeast.health);
    expect(unit.living?.earned).toBe(0);
    survive(unit, HALF / 2);
    expect(unit.living?.earned).toBe(1);
  });

  it('counts all damage while a clinic heals during the fight', () => {
    withClinic();
    const other = add('tamedBeast', 'green', NEAR);
    for (let i = 0; i < 8; i++) {
      hurt(other, HALF / 7);
      runTicks(state, 2 * SECOND);
    }
    expect(mutationsOf(other)).toHaveLength(0);
    runTicks(state, REST);
    expect(mutationsOf(other)).toHaveLength(1);
  });

  it('never happens in the middle of a fight, however much was lost', () => {
    for (const damage of [HALF * 0.9, 1, HALF * 0.2]) {
      hurt(unit, damage);
      runTicks(state, REST - 1);
      expect(unit.living?.earned).toBe(0);
    }
    runTicks(state, 2);
    expect(unit.living?.earned).toBe(1);
  });

  it('starts from nothing again after each one', () => {
    survive(unit, HALF + 20);
    unit.health = VALUES.units.tamedBeast.health;
    tick(state);
    survive(unit, HALF - 10);
    expect(unit.living?.earned).toBe(1);
    survive(unit, 11);
    expect(unit.living?.earned).toBe(2);
  });

  it('gives at most two, those that wait for a clinic included (AC-UNT-013.5)', () => {
    for (let i = 0; i < 4; i++) {
      unit.health = VALUES.units.tamedBeast.health;
      tick(state);
      survive(unit, HALF);
    }
    expect(unit.living?.earned).toBe(2);
  });

  it('measures half of the health that a unit with thick skin has', () => {
    mutate(state, unit, 'thickSkin');
    survive(unit, HALF);
    expect(unit.living?.earned).toBe(0);
    survive(unit, HALF * 0.41);
    expect(unit.living?.earned).toBe(1);
  });

  it('is not for a chimera (AC-UNT-016.3)', () => {
    withClinic();
    const chimera = add('chimera', 'green', NEAR);
    survive(chimera, 1000);
    expect(chimera.living?.earned).toBe(0);
    expect(mutationsOf(chimera)).toHaveLength(0);
  });
});

describe('getting a mutation (AC-UNT-013.4, AC-BLD-009.2)', () => {
  const { health } = VALUES.units.augmentedTrooper;
  const LOSS = health * 0.6;

  it('happens in the tick in which it is earned, within reach of a clinic', () => {
    withClinic();
    const near = add('augmentedTrooper', 'green', NEAR);
    const far = add('augmentedTrooper', 'green', FAR, 11.5);
    hurt(near, LOSS);
    survive(far, LOSS);
    expect(mutationsOf(near)).toHaveLength(1);
    expect(near.living?.earned).toBe(0);
    expect(mutationsOf(far)).toHaveLength(0);
    expect(far.living?.earned).toBe(1);
  });

  it('waits until a unit that earned one far away comes back', () => {
    withClinic();
    const unit = add('augmentedTrooper', 'green', 5.5);
    survive(unit, LOSS);
    runTicks(state, 30 * SECOND);
    expect(mutationsOf(unit)).toHaveLength(0);
    orderMove(state, [unit.id], 16.5, 10.5);
    runTicks(state, 15 * SECOND);
    expect(mutationsOf(unit)).toHaveLength(1);
  });

  it.each<[string, (clinic: Building, plant: Building) => void]>([
    ['without fuel (AC-BLD-009.3)', (_, plant) => (plant.health = 0)],
    ['that was hijacked (AC-BLD-009.4)', (clinic) => (clinic.faction = 'blue')],
    ['that is destroyed', (clinic) => (clinic.health = 0)],
  ])('does not happen at a clinic %s, which heals nobody either', (_, spoil) => {
    const { clinic, plant } = withClinic();
    // The new owner has fuel for it.
    placeBuilding(state, 'fuelPlant', 'blue', 40, 20, { finished: true });
    spoil(clinic, plant);
    tick(state);
    const unit = add('tamedBeast', 'green', NEAR);
    hurt(unit, 90);
    const left = unit.health;
    runTicks(state, REST);
    expect(unit.health).toBe(left);
    runTicks(state, 5 * SECOND);
    expect(unit.living?.earned).toBe(1);
    expect(mutationsOf(unit)).toHaveLength(0);
  });

  it('does not happen at a clinic that is still rising, but once it is finished', () => {
    const { clinic } = withClinic();
    const unit = add('augmentedTrooper', 'green', 5.5);
    survive(unit, LOSS);
    expect(unit.living?.earned).toBe(1);
    unit.x = NEAR;
    // Without the other systems, because one that takes no time to rise is finished in the next tick.
    clinic.finished = false;
    live(state);
    expect(mutationsOf(unit)).toHaveLength(0);
    clinic.finished = true;
    live(state);
    expect(mutationsOf(unit)).toHaveLength(1);
  });

  it('works with half of the fuel, by the rule for gun turrets (AC-BLD-009.3)', () => {
    const { plant } = withClinic();
    // 100 fuel for 30 + 4 x 40 is more than half.
    for (let i = 0; i < 4; i++) {
      placeBuilding(state, 'vehicleFactory', 'green', 2 + i * 4, 24, { finished: true });
    }
    const unit = add('augmentedTrooper', 'green', NEAR);
    survive(unit, LOSS);
    expect(plant.finished).toBe(true);
    expect(mutationsOf(unit)).toHaveLength(1);
  });

  it('gives two at most, and never the same twice (AC-UNT-013.5)', () => {
    for (let seed = 1; seed <= 20; seed++) {
      state = missionOn(...ROWS);
      state.random = createRandom(seed);
      withClinic();
      const unit = add('tamedBeast', 'green', NEAR);
      for (let i = 0; i < 4; i++) {
        unit.health = fullHealthOf(state, unit);
        tick(state);
        survive(unit, fullHealthOf(state, unit) * 0.6);
      }
      expect(mutationsOf(unit)).toHaveLength(2);
      expect(new Set(mutationsOf(unit)).size).toBe(2);
    }
  });

  it('chooses by chance from all four, and the same with the same seed (A-1.14)', () => {
    const chosen = (seed: number): Mutation => {
      state = missionOn(...ROWS);
      state.random = createRandom(seed);
      withClinic();
      const unit = add('augmentedTrooper', 'green', NEAR);
      survive(unit, LOSS);
      return mutationsOf(unit)[0] as Mutation;
    };
    const seeds = Array.from({ length: 30 }, (_, i) => i + 1);
    const first = seeds.map(chosen);
    expect(new Set(first)).toEqual(new Set(MUTATIONS));
    expect(seeds.map(chosen)).toEqual(first);
  });
});

describe('what a mutation changes', () => {
  it('is 40% more health for thick skin, added to what the unit has (AC-UNT-013.7)', () => {
    const unit = add('tamedBeast');
    unit.health = 50;
    mutate(state, unit, 'thickSkin');
    expect(fullHealthOf(state, unit)).toBeCloseTo(224, 6);
    expect(unit.health).toBeCloseTo(114, 6);
    survive(unit, 0);
    runTicks(state, 200 * SECOND);
    expect(unit.health).toBeCloseTo(224, 6);
  });

  it('shows the soldiers of a squad by the health it can have now (AC-UNT-002.2)', () => {
    const squad = add('augmentedTrooper');
    mutate(state, squad, 'thickSkin');
    expect(soldiersShown(state, squad)).toBe(4);
    // More than the 100 of a squad without it, but less than three quarters of 140.
    squad.health = 101;
    expect(soldiersShown(state, squad)).toBe(3);
  });

  it('is no loss of health that counts for the next mutation', () => {
    const unit = add('tamedBeast');
    tick(state);
    mutate(state, unit, 'thickSkin');
    // Half of 224 is 112.
    survive(unit, 111);
    expect(unit.living?.earned).toBe(0);
    survive(unit, 2);
    expect(unit.living?.earned).toBe(1);
  });

  it.each<[UnitType, Faction, UnitType, number]>([
    ['augmentedTrooper', 'blue', 'mobileCamp', 3],
    ['tamedBeast', 'blue', 'mobileCamp', 0.9],
    ['chimera', 'blue', 'mobileCamp', 1.2],
  ])('is 40%% more damage of a %s for strong muscles', (type, faction, target, distance) => {
    const lossWith = (...mutations: Mutation[]): number => {
      state = missionOn(...ROWS);
      const unit = add(type);
      for (const mutation of mutations) mutate(state, unit, mutation);
      const enemy = add(target, faction, 10.5 + distance);
      const { health } = enemy;
      while (enemy.health === health) tick(state);
      return health - enemy.health;
    };
    expect(lossWith('strongMuscles') / lossWith()).toBeCloseTo(1.4, 6);
    expect(lossWith('thickSkin', 'quickLegs')).toBe(lossWith());
  });

  it('is more damage to a building too', () => {
    const lossWith = (...mutations: Mutation[]): number => {
      state = missionOn(...ROWS);
      const unit = add('augmentedTrooper');
      for (const mutation of mutations) mutate(state, unit, mutation);
      const plant = placeBuilding(state, 'fuelPlant', 'blue', 12, 10, { finished: true });
      const { health } = plant;
      while (plant.health === health) tick(state);
      return health - plant.health;
    };
    expect(lossWith('strongMuscles') / lossWith()).toBeCloseTo(1.4, 6);
  });

  it('is 30% more speed for quick legs', () => {
    const walked = (...mutations: Mutation[]): number => {
      state = missionOn(...ROWS);
      const unit = add('augmentedTrooper', 'green', 5.5);
      for (const mutation of mutations) mutate(state, unit, mutation);
      orderMove(state, [unit.id], 40.5, 10.5);
      runTicks(state, SECOND);
      const { x } = unit;
      runTicks(state, 5 * SECOND);
      return unit.x - x;
    };
    expect(walked('quickLegs') / walked()).toBeCloseTo(1.3, 3);
  });

  it('is healing twice as fast for fast healing, alone and at a clinic', () => {
    withClinic();
    const near = add('tamedBeast', 'green', NEAR);
    const far = add('tamedBeast', 'green', FAR, 11.5);
    for (const unit of [near, far]) {
      mutate(state, unit, 'fastHealing');
      // Not enough to earn another mutation.
      hurt(unit, 75);
    }
    tick(state);
    let before = near.health;
    runTicks(state, SECOND);
    expect(near.health - before).toBeCloseTo(10, 4);
    runTicks(state, REST - SECOND);
    before = far.health;
    runTicks(state, 2 * SECOND);
    expect(far.health - before).toBeCloseTo(4, 4);
  });
});

describe('mutations that a mission gives (AC-UNT-016.3)', () => {
  it('are there from the start, with the health of thick skin', () => {
    const mission = createMission({
      scenario: {
        name: 'test',
        map: { name: 'test', rows: ROWS },
        units: [
          {
            type: 'chimera',
            faction: 'green',
            dx: 5,
            dy: 5,
            mutations: ['thickSkin', 'fastHealing'],
          },
        ],
      },
      seed: 1,
    });
    const [chimera] = mission.units;
    expect(chimera?.living?.mutations).toEqual(['thickSkin', 'fastHealing']);
    expect(chimera?.health).toBeCloseTo(1960, 6);
  });

  it('can start a unit wounded, which is no loss that earns a mutation', () => {
    const mission = createMission({
      scenario: {
        name: 'test',
        map: { name: 'test', rows: ROWS },
        units: [{ type: 'tamedBeast', faction: 'green', dx: 5, dy: 5, health: 0.25 }],
      },
      seed: 1,
    });
    const beast = mission.units[0] as Unit;
    expect(beast.health).toBe(40);
    runTicks(mission, REST + 2);
    expect(beast.living?.earned).toBe(0);
    expect(beast.health).toBeGreaterThan(40);
  });

  it('are refused for what is not alive, twice the same, and more than two', () => {
    expect(() => mutate(state, add('mainTank'), 'thickSkin')).toThrow();
    expect(() => mutate(state, add('rifleInfantry', 'blue'), 'thickSkin')).toThrow();
    const unit = add('tamedBeast');
    mutate(state, unit, 'thickSkin');
    expect(() => mutate(state, unit, 'thickSkin')).toThrow();
    mutate(state, unit, 'quickLegs');
    expect(() => mutate(state, unit, 'fastHealing')).toThrow();
  });
});

describe('the state of living units', () => {
  it('is plain data, and left out for other units (A-1.13)', () => {
    const unit = add('tamedBeast');
    const others = [add('mainTank', 'green', 20.5), add('rifleInfantry', 'red', 40.5, 25.5)];
    survive(unit, 90);
    expect(structuredClone(state)).toEqual(state);
    for (const other of others) expect(other.living).toBeUndefined();
  });
});
