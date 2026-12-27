import { describe, expect, it } from 'vitest';
import { loadMap } from './map/load-map';
import { type MapData, TileKind } from './map/map-data';
import type { Scenario } from './scenarios/scenario';
import { createMission, tick } from './mission';
import { createRandom } from './random';
import { runTicks } from './testing/run-ticks';
import { VALUES } from './values';

// Every browser and Node have it, but its type is in the DOM types, which game
// logic leaves out (A-1.3).
declare function structuredClone<T>(value: T): T;

const SMALL_MAP = { name: 'Small', rows: ['B.s', '.#.', 'i.R'] };

function smallMap(): MapData {
  return loadMap(SMALL_MAP, VALUES.economy.substratePerFieldTile);
}

/** One blue tank, one tile to the right of B. */
function smallScenario(): Scenario {
  return {
    name: 'small',
    map: SMALL_MAP,
    units: [{ type: 'mainTank', faction: 'blue', dx: 1, dy: 0 }],
  };
}

describe('createMission', () => {
  it('starts at tick 0 on the given map, with chance coming from the seed', () => {
    const map = smallMap();
    const state = createMission({ scenario: smallScenario(), seed: 42 });
    expect(state.tick).toBe(0);
    expect(state.map).toEqual(map);
    expect(state.random).toEqual(createRandom(42));
    expect(state.random).not.toEqual(createMission({ scenario: smallScenario(), seed: 43 }).random);
  });

  it('is plain data that can be cloned', () => {
    const state = createMission({ scenario: smallScenario(), seed: 42 });
    // toStrictEqual also compares types, so a class instance would fail.
    expect(structuredClone(state)).toStrictEqual(state);
  });

  it('gives each faction the starting substrate and water from VALUES', () => {
    const state = createMission({ scenario: smallScenario(), seed: 42 });
    expect(state.resources).toEqual({
      blue: { substrate: VALUES.start.substrate, water: VALUES.start.water },
      red: { substrate: VALUES.start.substrate, water: VALUES.start.water },
      green: { substrate: VALUES.start.substrate, water: VALUES.start.water },
    });
  });

  it('gives each faction its own resources, so spending for one leaves the other alone', () => {
    const state = createMission({ scenario: smallScenario(), seed: 42 });
    expect(state.resources.blue).not.toBe(state.resources.red);
    state.resources.blue.substrate = 0;
    expect(state.resources.red.substrate).toBe(VALUES.start.substrate);
  });

  it('has its own tiles and substrate, so harvesting leaves other missions as they were', () => {
    const scenario = smallScenario();
    const state = createMission({ scenario, seed: 42 });
    const other = createMission({ scenario, seed: 42 });
    state.map.substrate[2] = 0;
    state.map.tiles[2] = TileKind.Ground;
    expect(other.map).toEqual(smallMap());
    expect(createMission({ scenario, seed: 42 }).map).toEqual(smallMap());
  });
});

describe('tick', () => {
  it('advances the tick count by one', () => {
    const state = createMission({ scenario: smallScenario(), seed: 42 });
    tick(state);
    expect(state.tick).toBe(1);
    tick(state);
    expect(state.tick).toBe(2);
  });

  it('gives the same mission for the same seed', () => {
    const first = createMission({ scenario: smallScenario(), seed: 42 });
    const second = createMission({ scenario: smallScenario(), seed: 42 });
    runTicks(first, 1000);
    runTicks(second, 1000);
    expect(first.tick).toBe(1000);
    expect(first).toEqual(second);
  });
});

describe('units in the mission', () => {
  it('starts with the units of the scenario, with ids from 1', () => {
    const state = createMission({ scenario: smallScenario(), seed: 42 });
    expect(state.units.map((unit) => unit.id)).toEqual([1]);
    expect(state.nextId).toBe(2);
    // B is the tile (0, 0), and a unit stands in the middle of its tile.
    expect(state.units[0]).toMatchObject({ type: 'mainTank', faction: 'blue', x: 1.5, y: 0.5 });
  });

  it("copies each unit's position and angles to the previous ones in every tick, for blending (A-1.10)", () => {
    const state = createMission({ scenario: smallScenario(), seed: 42 });
    const [unit] = state.units;
    if (!unit) throw new Error('no unit');
    unit.x = 5;
    unit.y = 6;
    unit.hullAngle = 1;
    unit.turretAngle = 2;
    tick(state);
    expect(unit).toMatchObject({
      prevX: 5,
      prevY: 6,
      prevHullAngle: 1,
      prevTurretAngle: 2,
    });
    unit.x = 7;
    tick(state);
    expect(unit.prevX).toBe(7);
  });
});

describe('a map without a camp of red', () => {
  const PEACEFUL = { name: 'Peaceful', rows: ['B...', '....', '....', '....'] };

  it('has a mission like any other, which runs', () => {
    const scenario = { ...smallScenario(), map: PEACEFUL };
    const state = createMission({ scenario, seed: 1 });
    runTicks(state, 20);
    expect(state.units).toHaveLength(1);
    expect(state.result).toBeUndefined();
  });

  it.each<[string, Partial<Scenario>]>([
    ['a unit', { units: [{ type: 'mainTank', faction: 'red', dx: 0, dy: 0, from: 'red' }] }],
    [
      'a building',
      { buildings: [{ type: 'barracks', faction: 'red', dx: 0, dy: 0, from: 'red' }] },
    ],
    // Raids take the target nearest to red's camp.
    ['raids', { raidTargets: [{ building: 'any' }] }],
  ])('fails as it opens with %s measured from the camp, naming the map', (_, change) => {
    const scenario = { ...smallScenario(), map: PEACEFUL, ...change };
    expect(() => createMission({ scenario, seed: 1 })).toThrow(/"Peaceful".*"R"/);
  });
});

describe('what a scenario says of its units and buildings', () => {
  it('has bystanders apart from the units, with ids of their own', () => {
    const bystander = { type: 'mainTank', faction: 'red', dx: 0, dy: 2, bystander: true } as const;
    const scenario = smallScenario();
    const state = createMission({
      scenario: { ...scenario, units: [bystander, ...scenario.units] },
      seed: 1,
    });
    expect(state.units.map(({ id, faction }) => [id, faction])).toEqual([[2, 'blue']]);
    expect(state.bystanders).toMatchObject([{ id: 1, faction: 'red', x: 0.5, y: 2.5 }]);
    // The blue tank would fire at it, if it were a unit.
    runTicks(state, 100);
    expect(state.units).toMatchObject([{ x: 1.5, y: 0.5, nextShotTick: 0 }]);
    expect(state.bystanders).toMatchObject([{ health: VALUES.units.mainTank.health }]);
  });

  it('has a building start with a share of its health', () => {
    const map = { name: 'open', rows: ['B....', '.....', '.....'] };
    const rig = { type: 'surveyRig', faction: 'blue', dy: 0 } as const;
    const buildings = [
      { ...rig, dx: 1, health: 0.25 },
      { ...rig, dx: 3 },
    ];
    const state = createMission({ scenario: { name: 'x', map, units: [], buildings }, seed: 1 });
    expect(state.buildings.map(({ health }) => health)).toEqual([200, 800]);
  });

  it("has groups of guards round a place measured from either camp, each with its own limits, red's unless they say", () => {
    const map = { name: 'open', rows: ['B....', '....R', '.....'] };
    const limits = { alertRange: 3, chaseLimit: 5 };
    const guard = { type: 'mainTank', faction: 'red', dx: 3, dy: 1 } as const;
    const scenario: Scenario = {
      name: 'x',
      map,
      guardGroups: [
        { name: 'camp', dx: 0, dy: 1, from: 'red', ...limits },
        { name: 'outpost', faction: 'green', dx: 1, dy: 2, alertRange: 1, chaseLimit: 3 },
      ],
      units: [
        { ...guard, faction: 'green', guard: 'outpost' },
        { ...guard, dy: 2 },
      ],
    };
    const state = createMission({ scenario, seed: 1 });
    expect(state.guardGroups).toEqual([
      { name: 'camp', faction: 'red', x: 4.5, y: 2.5, ...limits, targetIds: [] },
      {
        name: 'outpost',
        faction: 'green',
        x: 1.5,
        y: 2.5,
        alertRange: 1,
        chaseLimit: 3,
        targetIds: [],
      },
    ]);
    expect(state.units[0]?.guardPost).toEqual({ x: 3.5, y: 1.5, group: 'outpost' });
    expect(state.units[1]?.guardPost).toBeUndefined();
  });

  it.each([
    ['two groups of one name', { alertRange: 3, chaseLimit: 5 }, 2, /"small".*two.*"outpost"/],
    [
      'a chase limit below the alert range',
      { alertRange: 3, chaseLimit: 2 },
      1,
      /"small".*"outpost"/,
    ],
    [
      'a post beyond the chase limit',
      { alertRange: 0.5, chaseLimit: 0.5 },
      1,
      /"small".*post.*"outpost"/,
    ],
  ])('fails as it opens with %s', (_, limits, count, message) => {
    const scenario: Scenario = {
      ...smallScenario(),
      guardGroups: Array(count).fill({ name: 'outpost', dx: 0, dy: 0, ...limits }),
      units: [{ type: 'mainTank', faction: 'red', dx: 1, dy: 0, guard: 'outpost' }],
    };
    expect(() => createMission({ scenario, seed: 1 })).toThrow(message);
  });

  it('fails as it opens with a guard of another faction than its group', () => {
    const scenario: Scenario = {
      ...smallScenario(),
      guardGroups: [{ name: 'outpost', faction: 'green', dx: 0, dy: 0, ...VALUES.guards }],
      units: [{ type: 'mainTank', faction: 'red', dx: 1, dy: 0, guard: 'outpost' }],
    };
    expect(() => createMission({ scenario, seed: 1 })).toThrow(/"small".*"outpost".*green/);
  });

  it('fails as it opens with a guard of a group that there is not', () => {
    const units = [{ type: 'mainTank', faction: 'red', dx: 1, dy: 0, guard: 'outpost' }] as const;
    const scenario: Scenario = { ...smallScenario(), units: [...units] };
    expect(() => createMission({ scenario, seed: 1 })).toThrow(/"small".*"outpost"/);
  });
});
