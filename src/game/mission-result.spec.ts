import { describe, expect, it } from 'vitest';
import { damageBuilding } from './combat/damage';
import { enqueueUnit } from './buildings/production';
import { placeBuilding } from './buildings/building';
import { TICK_RATE } from './clock';
import { announceFlare, bringFlareForward } from './economy/flares';
import type { Faction } from './faction';
import { createMission, type MissionState, tick } from './mission';
import { resultTime } from './mission-result';
import type { Scenario, ScenarioBuilding, ScenarioUnit } from './scenarios/scenario';
import { ROWS } from './testing/raid-setup';
import { createUnit } from './units/unit';
import { VALUES } from './values';

// Every browser and Node have it, but its type is in the DOM types, which game
// logic leaves out (A-1.3).
declare function structuredClone<T>(value: T): T;

const RED_CAMP: ScenarioBuilding = {
  type: 'campCentre',
  faction: 'red',
  dx: 0,
  dy: 0,
  from: 'red',
};
const BLUE_CAMP: ScenarioUnit = { type: 'mobileCamp', faction: 'blue', dx: 0, dy: 0 };

/** A mission on an open map, with only what is asked for. Everyone sees everything. */
function missionWith(
  units: ScenarioUnit[] = [BLUE_CAMP],
  buildings: ScenarioBuilding[] = [RED_CAMP],
): MissionState {
  const scenario: Scenario = {
    name: 'result',
    map: { name: 'result', rows: ROWS },
    units,
    buildings,
    uncovered: true,
  };
  return createMission({ scenario, seed: 1 });
}

const destroy = (state: MissionState, faction: Faction, type = 'campCentre') => {
  const building = state.buildings.find((b) => b.faction === faction && b.type === type);
  if (!building) throw new Error('no building');
  building.health = 0;
};
const blueCamp = (state: MissionState) => {
  const camp = state.units.find((unit) => unit.type === 'mobileCamp');
  if (!camp) throw new Error('no camp');
  return camp;
};

describe('winning (AC-MIS-003.1)', () => {
  it("is decided on the tick red's last camp centre is destroyed", () => {
    const state = missionWith([BLUE_CAMP], [RED_CAMP, { ...RED_CAMP, dx: -10 }]);
    tick(state);
    expect(state.result).toBeUndefined();
    destroy(state, 'red');
    tick(state);
    // One is left.
    expect(state.result).toBeUndefined();
    destroy(state, 'red');
    tick(state);
    expect(state.result).toMatchObject({ outcome: 'won', ticks: 3 });
  });

  it('does not come while the mission has no red camp centre to destroy', () => {
    const state = missionWith([BLUE_CAMP], []);
    for (let i = 0; i < 5; i++) tick(state);
    expect(state.result).toBeUndefined();
  });

  it("takes every opponent's last camp centre (D-53.1)", () => {
    const green: ScenarioBuilding = { ...RED_CAMP, faction: 'green', dx: -10 };
    const alone = missionWith([BLUE_CAMP], [green]);
    destroy(alone, 'green');
    tick(alone);
    expect(alone.result).toMatchObject({ outcome: 'won' });
    const both = missionWith([BLUE_CAMP], [RED_CAMP, green]);
    destroy(both, 'red');
    tick(both);
    expect(both.result).toBeUndefined();
    destroy(both, 'green');
    tick(both);
    expect(both.result).toMatchObject({ outcome: 'won' });
  });

  it('counts a camp centre that is still rising as one', () => {
    const state = missionWith([BLUE_CAMP], [{ ...RED_CAMP, built: 0.5 }]);
    destroy(state, 'red');
    tick(state);
    expect(state.result?.outcome).toBe('won');
  });
});

describe('losing (AC-MIS-003.2)', () => {
  it('is decided on the tick the last mobile camp is destroyed', () => {
    const state = missionWith();
    tick(state);
    expect(state.result).toBeUndefined();
    blueCamp(state).health = 0;
    tick(state);
    expect(state.result).toMatchObject({ outcome: 'lost', ticks: 2 });
  });

  it('is decided on the tick the last camp centre is destroyed, finished or rising', () => {
    for (const built of [undefined, 0.5]) {
      const state = missionWith(
        [{ type: 'rifleInfantry', faction: 'blue', dx: 0, dy: 0 }],
        [
          RED_CAMP,
          {
            type: 'campCentre',
            faction: 'blue',
            dx: 0,
            dy: 0,
            ...(built === undefined ? {} : { built }),
          },
        ],
      );
      expect(state.result).toBeUndefined();
      destroy(state, 'blue');
      tick(state);
      expect(state.result?.outcome).toBe('lost');
    }
  });

  it('does not come while a camp centre rises from the mobile camp that deployed (D-18.2)', () => {
    const state = missionWith();
    tick(state, [{ type: 'deploy', faction: 'blue', unitIds: [blueCamp(state).id] }]);
    expect(state.units.some((unit) => unit.type === 'mobileCamp')).toBe(false);
    expect(state.buildings.some((b) => b.faction === 'blue' && !b.finished)).toBe(true);
    for (let i = 0; i < 5; i++) tick(state);
    expect(state.result).toBeUndefined();
  });

  /** Blue has only a fuel plant and a vehicle factory; the mobile camp it started with is gone. */
  function withFactory() {
    const state = missionWith();
    state.units = [];
    placeBuilding(state, 'fuelPlant', 'blue', 2, 2, { finished: true });
    const factory = placeBuilding(state, 'vehicleFactory', 'blue', 6, 2, { finished: true });
    return { state, factory };
  }

  it('does not come while a mobile camp is in production (AC-MIS-003.2)', () => {
    const { state, factory } = withFactory();
    expect(enqueueUnit(state, 'blue', factory.id, 'mobileCamp')).toBe(true);
    tick(state);
    expect(state.result).toBeUndefined();
  });

  it("does not count a mobile camp that waits in a queue and hasn't started (_(My call.)_)", () => {
    const { state, factory } = withFactory();
    state.resources.blue.substrate = 10_000;
    state.resources.blue.water = 10_000;
    enqueueUnit(state, 'blue', factory.id, 'mainTank');
    enqueueUnit(state, 'blue', factory.id, 'mobileCamp');
    tick(state);
    expect(state.result?.outcome).toBe('lost');
  });

  it('is decided when the factory making the last mobile camp is destroyed', () => {
    const { state, factory } = withFactory();
    enqueueUnit(state, 'blue', factory.id, 'mobileCamp');
    tick(state);
    expect(state.result).toBeUndefined();
    factory.health = 0;
    tick(state);
    expect(state.result?.outcome).toBe('lost');
  });

  it('does not come in a mission that starts without a camp for the player', () => {
    const state = missionWith([], [RED_CAMP]);
    for (let i = 0; i < 5; i++) tick(state);
    expect(state.result).toBeUndefined();
  });
});

describe('the order of events within a tick', () => {
  it('finishing a mobile camp on the tick the last one is destroyed keeps the mission going', () => {
    const state = missionWith();
    state.units = [];
    placeBuilding(state, 'fuelPlant', 'blue', 2, 2, { finished: true });
    const factory = placeBuilding(state, 'vehicleFactory', 'blue', 6, 2, { finished: true });
    state.resources.blue.substrate = 10_000;
    state.resources.blue.water = 10_000;
    enqueueUnit(state, 'blue', factory.id, 'mobileCamp');
    const camp = createUnit(state, 'mobileCamp', 'blue', 4, 4);
    camp.health = 0;
    // Nearly finished: it comes out on this tick.
    const needed = Math.round(VALUES.units.mobileCamp.buildTime * TICK_RATE);
    if (!factory.production) throw new Error('no queue');
    factory.production.progress = needed - 1;
    tick(state);
    expect(state.units.some((unit) => unit.type === 'mobileCamp' && unit.health > 0)).toBe(true);
    expect(state.result).toBeUndefined();
  });

  it('is won when both sides meet their condition on the same tick', () => {
    const state = missionWith();
    destroy(state, 'red');
    blueCamp(state).health = 0;
    tick(state);
    expect(state.result?.outcome).toBe('won');
  });

  it('is decided once: nothing changes and nothing advances afterwards', () => {
    const state = missionWith();
    destroy(state, 'red');
    tick(state);
    const decided = structuredClone(state.result);
    const at = state.tick;
    blueCamp(state).health = 0;
    createUnit(state, 'mainTank', 'red', 20, 5).health = 0;
    tick(state);
    expect(state.tick).toBe(at);
    expect(state.result).toEqual(decided);
    expect(state.events).toEqual([]);
    expect(state.units.some((unit) => unit.type === 'mobileCamp')).toBe(true);
    expect(state.destroyed).toEqual({ blue: 0, red: 0, green: 0, wildlife: 0 });
  });

  it('judges what is left after destruction, not what was in the way of a shot', () => {
    const state = missionWith();
    const red = state.buildings.find((b) => b.faction === 'red');
    if (!red) throw new Error('no red camp');
    while (red.health > 0) damageBuilding(state, 'mainTank', 'blue', red);
    tick(state);
    expect(state.result?.outcome).toBe('won');
  });
});

describe('statistics (AC-MIS-003.3)', () => {
  it('counts the units each side lost, once each', () => {
    const state = missionWith();
    const mine = [
      createUnit(state, 'mainTank', 'blue', 10, 5),
      createUnit(state, 'rifleInfantry', 'blue', 11, 5),
    ];
    const theirs = createUnit(state, 'mainTank', 'red', 40, 5);
    for (const unit of [...mine, theirs]) unit.health = 0;
    tick(state);
    expect(state.destroyed).toEqual({ blue: 2, red: 1, green: 0, wildlife: 0 });
    tick(state);
    expect(state.destroyed).toEqual({ blue: 2, red: 1, green: 0, wildlife: 0 });
  });

  it('counts a unit lost to any cause, such as a harvester or a mobile camp', () => {
    const state = missionWith([BLUE_CAMP, { type: 'harvester', faction: 'blue', dx: 3, dy: 0 }]);
    for (const unit of state.units) unit.health = 0;
    tick(state);
    expect(state.destroyed.blue).toBe(2);
  });

  it('counts animals apart, and among the enemies destroyed', () => {
    const state = missionWith();
    createUnit(state, 'nipper', 'wildlife', 10, 5).health = 0;
    createUnit(state, 'mainTank', 'red', 40, 5).health = 0;
    tick(state);
    expect(state.destroyed).toEqual({ blue: 0, red: 1, green: 0, wildlife: 1 });
    destroy(state, 'red');
    tick(state);
    expect(state.result).toMatchObject({ unitsLost: 0, enemiesDestroyed: 2 });
  });

  it('does not count a deployed mobile camp, or buildings', () => {
    const state = missionWith();
    tick(state, [{ type: 'deploy', faction: 'blue', unitIds: [blueCamp(state).id] }]);
    destroy(state, 'red');
    tick(state);
    expect(state.destroyed).toEqual({ blue: 0, red: 0, green: 0, wildlife: 0 });
  });

  it('is in the result, with the time taken', () => {
    const state = missionWith();
    createUnit(state, 'mainTank', 'blue', 10, 5).health = 0;
    createUnit(state, 'mainTank', 'red', 40, 5).health = 0;
    createUnit(state, 'rifleInfantry', 'red', 41, 5).health = 0;
    for (let i = 0; i < TICK_RATE * 3 - 1; i++) tick(state);
    destroy(state, 'red');
    tick(state);
    expect(state.result).toEqual({
      outcome: 'won',
      ticks: TICK_RATE * 3,
      flares: 0,
      unitsLost: 1,
      enemiesDestroyed: 2,
    });
    if (!state.result) throw new Error('no result');
    expect(resultTime(state.result)).toBe(3);
  });

  it('counts the units destroyed on the tick that decides it', () => {
    const state = missionWith();
    destroy(state, 'red');
    createUnit(state, 'mainTank', 'red', 40, 5).health = 0;
    tick(state);
    expect(state.result?.enemiesDestroyed).toBe(1);
  });

  /** The result of a mission that is won at this second, with the first flare at 10 seconds. */
  function flaresOfOneWonAt(seconds: number): number | undefined {
    const state = missionWith();
    bringFlareForward(state, 10);
    while (state.tick < seconds * TICK_RATE - 1) tick(state);
    destroy(state, 'red');
    tick(state);
    expect(state.result?.ticks).toBe(seconds * TICK_RATE);
    return state.result?.flares;
  }

  it('counts the flares that began, also one that is not over yet (AC-STO-004.2)', () => {
    // It was announced, and came too late to be paid for.
    expect(flaresOfOneWonAt(9)).toBe(0);
    expect(flaresOfOneWonAt(10)).toBe(1);
    expect(flaresOfOneWonAt(10 + VALUES.flares.length + 5)).toBe(1);
  });

  it('counts each flare once', () => {
    const { length, intervalMax } = VALUES.flares;
    // Late enough for the second, and too early for the third.
    expect(flaresOfOneWonAt(10 + length + intervalMax + 1)).toBe(2);
  });

  it('counts flares that the script announced', () => {
    const state = createMission({
      scenario: {
        name: 'result',
        map: { name: 'result', rows: ROWS },
        units: [BLUE_CAMP],
        buildings: [RED_CAMP],
        flares: 'announced',
      },
      seed: 1,
    });
    const { warning, length } = VALUES.flares;
    announceFlare(state);
    announceFlare(state);
    while (state.tick < (2 * (warning + length) + 5) * TICK_RATE) tick(state);
    destroy(state, 'red');
    tick(state);
    expect(state.result?.flares).toBe(2);
  });
});
