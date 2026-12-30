import { describe, expect, it } from 'vitest';
import { type Bonus, BONUSES } from './bonuses';
import { type Building, placeBuilding } from './buildings/building';
import { buildingsOf } from './buildings/queries';
import { secondsToTicks } from './clock';
import type { Command } from './commands';
import type { Faction, Side } from './faction';
import { fuelBalance } from './economy/fuel';
import { surgeStatus } from './economy/overcharge';
import { waterPerSecond } from './economy/water';
import { objectTiles, tileIndex, TileKind } from './map/map-data';
import { createMission, type MissionState, tick } from './mission';
import { COMBAT } from './scenarios/combat';
import type { Scenario } from './scenarios/scenario';
import { TEST_MISSION } from './scenarios/test-mission';
import { runTicks } from './testing/run-ticks';
import { isRepairable } from './units/repair';
import { createUnit, soldiersShown, type Unit } from './units/unit';
import { BUILDING_TYPES, type BuildingType, type UnitType, VALUES } from './values';

// Its type is in the DOM types, which game logic leaves out (A-1.3).
declare function structuredClone<T>(value: T): T;

const FINISHED = { finished: true };

/** Casts the shade at (30, 6). */
const OVERHANG = { kind: 'overhang', x: 29, y: 4 } as const;
const SHADE = new Map(objectTiles(OVERHANG).map(({ x, y, kind }) => [`${x} ${y}`, kind]));

/** Open ground of 40 by 14 tiles, with substrate at (20, 6) and an overhang by (30, 6). */
const ROWS = Array.from({ length: 14 }, (_, y) =>
  Array.from({ length: 40 }, (_, x) => {
    if (y === 0 && x === 0) return 'B';
    if (y === 13 && x === 39) return 'R';
    if (y === 6 && x === 20) return 's';
    const kind = SHADE.get(`${x} ${y}`);
    if (kind === undefined) return '.';
    return kind === TileKind.Rock ? '#' : 'h';
  }).join(''),
);

function missionWith(bonuses: readonly Bonus[], rest: Partial<Scenario> = {}): MissionState {
  const map = { name: 'bonuses', rows: ROWS, objects: [OVERHANG] };
  return createMission({
    scenario: { name: 'bonuses', map, units: [], uncovered: true, ...rest },
    seed: 1,
    bonuses,
  });
}

/** Runs ticks until something is so, and returns how many it took. */
function runUntil(state: MissionState, isSo: () => boolean, limit = 2000): number {
  for (let ticks = 1; ticks <= limit; ticks++) {
    tick(state);
    if (isSo()) return ticks;
  }
  throw new Error(`not so after ${limit} ticks`);
}

describe('the bonuses of a mission', () => {
  it('has none unless they are given, and then plays the same, tick by tick', () => {
    const without = createMission({ scenario: COMBAT, seed: 5 });
    const empty = createMission({ scenario: COMBAT, seed: 5, bonuses: [] });
    expect(without.bonuses).toEqual([]);
    // The two sides stand out of range of each other until one of them goes over.
    const ids = without.units.filter(({ faction }) => faction === 'blue').map(({ id }) => id);
    const { x, y } = without.units.find(({ faction }) => faction === 'red') as Unit;
    const goOver: Command = { type: 'move', faction: 'blue', unitIds: ids, x, y };
    for (let i = 0; i < 400; i++) {
      const commands = i === 0 ? [goOver] : [];
      tick(without, commands);
      tick(empty, commands);
      // Comparing 400 whole missions with toEqual takes seconds, so it only shows what differs.
      if (JSON.stringify(empty) !== JSON.stringify(without)) expect(empty).toEqual(without);
    }
    expect(empty).toEqual(without);
    expect(without.units.length).toBeLessThan(COMBAT.units.length);
  });

  it('leaves the practice battle without any (AC-HUB-006.5)', () => {
    expect(createMission({ scenario: TEST_MISSION, seed: 1 }).bonuses).toEqual([]);
  });

  it('keeps its own list, as plain data', () => {
    const given: Bonus[] = ['flareProtection', 'supplyHack'];
    const state = missionWith(given);
    given.pop();
    expect(state.bonuses).toEqual(['flareProtection', 'supplyHack']);
    expect(structuredClone(state)).toStrictEqual(state);
  });

  it('takes those of the scenario when it is given none', () => {
    const scenario: Scenario = { ...COMBAT, bonuses: ['implantTuning'] };
    expect(createMission({ scenario, seed: 1 }).bonuses).toEqual(['implantTuning']);
    expect(createMission({ scenario, seed: 1, bonuses: [] }).bonuses).toEqual([]);
  });

  it('counts one that is given twice once', () => {
    const state = missionWith(['strongerWalls', 'strongerWalls']);
    const wall = placeBuilding(state, 'wall', 'blue', 5, 5, FINISHED);
    expect(wall.health).toBe(450);
  });

  it('gives red and the wildlife none, whatever they do (AC-HUB-006.3)', () => {
    /** Everything a bonus could change, all of it red's or an animal's. */
    const play = (bonuses: readonly Bonus[]) => {
      const state = missionWith(bonuses, { flaresHurtUnits: true, flares: 'announced' });
      const add = (type: BuildingType, x: number, y: number, finished = true) =>
        placeBuilding(state, type, 'red', x, y, { finished });
      add('fuelPlant', 1, 11);
      add('waterPump', 4, 11);
      add('substrateRefinery', 16, 5);
      add('gunTurret', 10, 3);
      add('wall', 12, 3);
      add('barracks', 7, 11, false);
      add('capacitorBank', 20, 11).charge = VALUES.overcharge.capacity;
      const barracks = add('barracks', 34, 10);
      barracks.production = { queue: ['rifleInfantry'], progress: 0, rally: null };
      createUnit(state, 'harvester', 'red', 20.5, 6.5);
      for (const [i, type] of (['rifleInfantry', 'rocketInfantry', 'mainTank'] as const).entries())
        createUnit(state, type, 'red', 8.5, 1.5 + 2 * i);
      createUnit(state, 'nipper', 'wildlife', 9.5, 2.5);
      createUnit(state, 'nipper', 'wildlife', 9.5, 4.5);
      createUnit(state, 'slab', 'wildlife', 7.5, 5.5);
      const bank = state.buildings.find(({ type }) => type === 'capacitorBank');
      // After the overcharge is over, or it would end that in a blackout.
      state.flare = {
        startTick: 750,
        endTick: 750 + secondsToTicks(10),
        told: true,
        strength: 'ordinary',
      };
      tick(state, [{ type: 'overcharge', faction: 'red', buildingId: bank?.id ?? 0 }]);
      expect(surgeStatus(state, 'red')).toEqual({ phase: 'overcharge', seconds: 25 });
      return state;
    };
    const plain = play([]);
    const all = play(BONUSES);
    for (let i = 0; i < 1000; i++) {
      tick(plain);
      tick(all);
      expect({ ...all, bonuses: [] }).toEqual(plain);
    }
    // Something did happen: an animal fell, a load came in, and a building rose.
    expect(plain.units.filter(({ faction }) => faction === 'wildlife').length).toBeLessThan(3);
    expect(plain.resources.red.substrate).toBeGreaterThan(VALUES.start.substrate);
    expect(plain.buildings.every(({ finished }) => finished)).toBe(true);
  });
});

describe('health', () => {
  const TOUGH: Bonus[] = ['tougherInfantry', 'strongerWalls'];

  it.each<[UnitType, number]>([
    ['rifleInfantry', 144],
    ['rocketInfantry', 120],
    ['augmentedTrooper', 120],
    ['tamedBeast', VALUES.units.tamedBeast.health],
    ['mainTank', VALUES.units.mainTank.health],
    ['repairBot', VALUES.units.repairBot.health],
    ['scoutVehicle', VALUES.units.scoutVehicle.health],
  ])('starts a %s with %i', (type, health) => {
    const state = missionWith(TOUGH, { units: [{ type, faction: 'blue', dx: 5, dy: 5 }] });
    expect(state.units[0]?.health).toBe(health);
    expect(createUnit(state, type, 'red', 9.5, 9.5).health).toBe(VALUES.units[type].health);
  });

  it('gives it to units that a barracks makes during the mission', () => {
    const state = missionWith(TOUGH);
    placeBuilding(state, 'fuelPlant', 'blue', 2, 9, FINISHED);
    const barracks = placeBuilding(state, 'barracks', 'blue', 8, 5, FINISHED);
    barracks.production = { queue: ['rifleInfantry'], progress: 0, rally: null };
    runUntil(state, () => state.units.length > 0);
    expect(state.units[0]).toMatchObject({ type: 'rifleInfantry', health: 144 });
  });

  it('gives it to walls that are constructed during the mission, and to no other building', () => {
    const state = missionWith(TOUGH);
    placeBuilding(state, 'campCentre', 'blue', 5, 5, FINISHED);
    tick(state, [{ type: 'construct', faction: 'blue', buildingType: 'fuelPlant', x: 9, y: 5 }]);
    runUntil(state, () => state.buildings.every(({ finished }) => finished));
    placeBuilding(state, 'barracks', 'blue', 12, 5, FINISHED);
    tick(state, [{ type: 'construct', faction: 'blue', buildingType: 'wall', x: 9, y: 8 }]);
    const healthOf = (type: BuildingType) =>
      state.buildings.find((building) => building.type === type)?.health;
    expect(healthOf('wall')).toBe(450);
    expect(healthOf('fuelPlant')).toBe(VALUES.buildings.fuelPlant.health);
    expect(placeBuilding(state, 'wall', 'red', 20, 2, FINISHED).health).toBe(300);
  });

  it.each<[UnitType, number]>([
    ['mainTank', 460],
    ['harvester', 575],
    ['mobileCamp', 690],
    ['scoutVehicle', 184],
    ['repairBot', 115],
    ['arcBot', 207],
    ['rifleInfantry', 120],
    ['rocketInfantry', 100],
    ['nipper', 45],
    ['slab', 400],
  ])('starts a %s with %i with tougher vehicles, new or there from the start', (type, health) => {
    const state = missionWith(['tougherVehicles'], {
      units: [{ type, faction: 'blue', dx: 5, dy: 5 }],
    });
    expect(state.units[0]?.health).toBeCloseTo(health, 8);
    expect(createUnit(state, type, 'blue', 7.5, 9.5).health).toBeCloseTo(health, 8);
    expect(createUnit(state, type, 'red', 9.5, 9.5).health).toBe(VALUES.units[type].health);
  });

  it.each(BUILDING_TYPES)('starts a %s with a fifth more with tougher buildings', (type) => {
    const state = missionWith(['tougherBuildings'], {
      buildings: [{ type, faction: 'blue', dx: 5, dy: 5 }],
    });
    const { health } = VALUES.buildings[type];
    // Walls have research of their own.
    const tougher = type === 'wall' ? health : health * 1.2;
    expect(state.buildings[0]?.health).toBeCloseTo(tougher, 8);
    expect(placeBuilding(state, type, 'blue', 12, 5, FINISHED).health).toBeCloseTo(tougher, 8);
    expect(placeBuilding(state, type, 'red', 20, 2, FINISHED).health).toBe(health);
  });

  it('counts each research for its own kind when there are all of them', () => {
    const state = missionWith(BONUSES);
    expect(placeBuilding(state, 'wall', 'blue', 5, 5, FINISHED).health).toBe(450);
    expect(placeBuilding(state, 'barracks', 'blue', 8, 5, FINISHED).health).toBeCloseTo(840, 8);
    expect(createUnit(state, 'rifleInfantry', 'blue', 5.5, 9.5).health).toBe(144);
    expect(createUnit(state, 'mainTank', 'blue', 8.5, 9.5).health).toBeCloseTo(460, 8);
  });

  it('is repaired up to the higher number of a vehicle too', () => {
    const state = missionWith(['tougherVehicles']);
    const tank = createUnit(state, 'mainTank', 'blue', 5.5, 5.5);
    expect(isRepairable(state, tank)).toBe(false);
    tank.health = 400;
    expect(isRepairable(state, tank)).toBe(true);
    const bot = createUnit(state, 'repairBot', 'blue', 6.5, 5.5);
    tick(state, [{ type: 'repair', faction: 'blue', unitIds: [bot.id], targetId: tank.id }]);
    runUntil(state, () => bot.order === null);
    expect(tank.health).toBeCloseTo(460, 8);
  });

  it('starts a damaged one with its share of the higher number', () => {
    const state = missionWith(TOUGH, {
      buildings: [{ type: 'wall', faction: 'blue', dx: 5, dy: 5, health: 0.5 }],
    });
    expect(state.buildings[0]?.health).toBe(225);
  });

  it('is repaired up to the higher number, and is full there', () => {
    const state = missionWith(TOUGH);
    const wall = placeBuilding(state, 'wall', 'blue', 5, 5, FINISHED);
    expect(isRepairable(state, wall)).toBe(false);
    wall.health = 440;
    expect(isRepairable(state, wall)).toBe(true);
    const bot = createUnit(state, 'repairBot', 'blue', 6.5, 5.5);
    tick(state, [{ type: 'repair', faction: 'blue', unitIds: [bot.id], targetId: wall.id }]);
    runUntil(state, () => bot.order === null);
    expect(wall.health).toBe(450);
    expect(isRepairable(state, wall)).toBe(false);
  });

  it('shows the soldiers of a squad by its own full health', () => {
    const state = missionWith(TOUGH);
    const squad = createUnit(state, 'rifleInfantry', 'blue', 5.5, 5.5);
    const enemy = createUnit(state, 'rifleInfantry', 'red', 30.5, 5.5);
    expect(soldiersShown(state, squad)).toBe(4);
    squad.health = enemy.health = 108;
    expect(soldiersShown(state, squad)).toBe(3);
    expect(soldiersShown(state, enemy)).toBe(4);
    squad.health = 36;
    expect(soldiersShown(state, squad)).toBe(1);
  });
});

describe('damage', () => {
  type Shooter = UnitType | 'gunTurret';

  /** The health that the first shot of a shooter takes from an unarmed target of the other side. */
  function firstShot(
    shooter: Shooter,
    bonuses: readonly Bonus[],
    { faction = 'blue', at = 'unit' }: { faction?: Faction; at?: 'unit' | 'building' } = {},
  ): number {
    const state = missionWith(bonuses);
    const enemy = faction === 'blue' ? 'red' : 'blue';
    if (shooter === 'gunTurret') placeBuilding(state, 'gunTurret', faction, 5, 5, FINISHED);
    else createUnit(state, shooter, faction, 5.5, 5.5);
    placeBuilding(state, 'fuelPlant', faction, 1, 10, FINISHED);
    const target: Unit | Building =
      at === 'unit'
        ? createUnit(state, 'harvester', enemy, 8.5, 5.5)
        : placeBuilding(state, 'barracks', enemy, 8, 5, FINISHED);
    const { health } = target;
    runUntil(state, () => state.events.some(({ type }) => type === 'fired'));
    return health - target.health;
  }

  it.each<[Bonus[], Shooter, number]>([
    [['sharperInfantry'], 'rifleInfantry', 1.15],
    [['sharperInfantry'], 'rocketInfantry', 1.15],
    [['sharperInfantry'], 'augmentedTrooper', 1.15],
    [['sharperInfantry'], 'mainTank', 1],
    [['sharperInfantry'], 'scoutVehicle', 1],
    [['sharperInfantry'], 'gunTurret', 1],
    [['strongerTurrets'], 'gunTurret', 30 / 25],
    [['strongerTurrets'], 'mainTank', 1],
    [['implantTuning'], 'rifleInfantry', 1.1],
    [['implantTuning'], 'mainTank', 1.1],
    [['implantTuning'], 'scoutVehicle', 1.1],
    [['implantTuning'], 'arcBot', 1.1],
    [['sharperInfantry'], 'arcBot', 1],
    // The boost is for units, and a gun turret is a building.
    [['implantTuning'], 'gunTurret', 1],
    [['strongerImplantTuning'], 'rifleInfantry', 1.15],
    [['strongerImplantTuning'], 'arcBot', 1.15],
    [['strongerImplantTuning'], 'gunTurret', 1],
    [['sharperInfantry', 'strongerImplantTuning'], 'rifleInfantry', 1.15 * 1.15],
    // The stronger boost is in place of the plain one, not on top of it.
    [['implantTuning', 'strongerImplantTuning'], 'mainTank', 1.15],
    [['sharperInfantry', 'strongerTurrets', 'implantTuning'], 'rifleInfantry', 1.15 * 1.1],
    [['sharperInfantry', 'strongerTurrets', 'implantTuning'], 'mainTank', 1.1],
    [['sharperInfantry', 'strongerTurrets', 'implantTuning'], 'gunTurret', 30 / 25],
  ])('with %j a %s does %f times as much (AC-HUB-008.6)', (bonuses, shooter, times) => {
    expect(firstShot(shooter, bonuses)).toBeCloseTo(firstShot(shooter, []) * times, 8);
  });

  it('counts against buildings too', () => {
    const at = 'building';
    const plain = firstShot('rocketInfantry', [], { at });
    const both = firstShot('rocketInfantry', ['sharperInfantry', 'implantTuning'], { at });
    expect(plain).toBeGreaterThan(0);
    expect(both).toBeCloseTo(plain * 1.15 * 1.1, 8);
  });

  it("doesn't count for red's shots at the player", () => {
    for (const shooter of ['rifleInfantry', 'mainTank', 'gunTurret'] as const) {
      const faction = 'red';
      expect(firstShot(shooter, BONUSES, { faction })).toBe(firstShot(shooter, [], { faction }));
    }
  });
});

describe('economy', () => {
  /** How much a harvester gathers before it leaves the field, and how many ticks that takes. */
  function gather(bonuses: readonly Bonus[]) {
    const state = missionWith(bonuses);
    const harvester = createUnit(state, 'harvester', 'blue', 20.5, 6.5);
    runUntil(state, () => harvester.harvest?.phase === 'gathering');
    const ticks = runUntil(state, () => harvester.harvest?.phase === 'returning');
    return { load: harvester.harvest?.load, ticks };
  }

  it.each<[Bonus[], number, number]>([
    [[], 100, 200],
    // At the same rate, a larger load takes longer.
    [['largerLoads'], 130, 260],
    [['supplyHack'], 100, 160],
    [['largerLoads', 'supplyHack'], 130, 208],
    // 0.675 in a tick.
    [['strongerSupplyHack'], 100, 149],
    [['largerLoads', 'strongerSupplyHack'], 130, 193],
    [['supplyHack', 'strongerSupplyHack'], 100, 149],
    // What the player gets for it doesn't change what is gathered.
    [['betterRefining'], 100, 200],
  ])('with %j a harvester gathers %i in %i ticks (AC-HUB-008.6)', (bonuses, load, ticks) => {
    expect(gather(bonuses)).toEqual({ load, ticks });
  });

  it('goes on to the next tile until a larger load is full', () => {
    const state = missionWith(['largerLoads']);
    const harvester = createUnit(state, 'harvester', 'blue', 20.5, 6.5);
    const { map } = state;
    const [first, second] = [tileIndex(map, 20, 6), tileIndex(map, 21, 6)];
    // More than a plain load, but less than a larger one.
    map.substrate[first] = 110;
    map.substrate[second] = 200;
    map.tiles[second] = TileKind.Substrate;
    runUntil(state, () => harvester.harvest?.phase === 'returning');
    expect(harvester.harvest?.load).toBe(130);
    expect(map.substrate[first]).toBe(0);
    expect(map.substrate[second]).toBeCloseTo(180);
  });

  it('brings all of a larger load in, and takes no more than that from the field', () => {
    const state = missionWith(['largerLoads', 'supplyHack']);
    placeBuilding(state, 'fuelPlant', 'blue', 2, 9, FINISHED);
    placeBuilding(state, 'substrateRefinery', 'blue', 15, 5, FINISHED);
    createUnit(state, 'harvester', 'blue', 20.5, 6.5);
    const { blue } = state.resources;
    runUntil(state, () => blue.substrate >= VALUES.start.substrate + 130);
    expect(blue.substrate).toBe(VALUES.start.substrate + 130);
    expect(state.map.substrate.reduce((sum, amount) => sum + amount, 0)).toBeCloseTo(70);
  });

  describe('better refining', () => {
    /** A harvester with a load that is about to unload, and what blue has got since. */
    function unloading(bonuses: readonly Bonus[], load: number, faction: Faction = 'blue') {
      const state = missionWith(bonuses, { harvestingDrawsPacks: true });
      placeBuilding(state, 'fuelPlant', faction, 2, 9, FINISHED);
      placeBuilding(state, 'substrateRefinery', faction, 15, 5, FINISHED);
      const harvester = createUnit(state, 'harvester', faction, 18.6, 6.5);
      tick(state);
      const work = harvester.harvest;
      if (!work) throw new Error('it has no work');
      work.load = load;
      // As if it had gathered that from the field.
      work.field = tileIndex(state.map, 20, 6);
      const got = () => state.resources[faction].substrate - VALUES.start.substrate;
      const unload = () => {
        const refinery = state.buildings.find(({ type }) => type === 'substrateRefinery');
        const command = { type: 'unload', faction, unitIds: [harvester.id] } as const;
        tick(state, [{ ...command, buildingId: refinery?.id ?? 0 }]);
        runUntil(state, () => work.phase === 'unloading');
      };
      return { state, harvester, work, got, unload };
    }

    it.each<[Bonus[], number, number]>([
      [['betterRefining'], 100, 115],
      [['betterRefining', 'largerLoads'], 130, 149.5],
      [['betterRefining'], 60, 69],
      [['betterRefining'], 35, 40.25],
      [['betterRefining'], 67.5, 77.625],
      [['largerLoads'], 130, 130],
    ])('with %j gives the player for a load of %i exactly %f', (bonuses, load, given) => {
      const { state, work, got, unload } = unloading(bonuses, load);
      unload();
      let before = 0;
      while (work.phase === 'unloading') {
        tick(state);
        expect(got()).toBeGreaterThanOrEqual(before);
        before = got();
        // Whole units only until the last tick, or their sum would be a crumb short.
        if (work.phase === 'unloading') expect(Number.isInteger(got())).toBe(true);
      }
      expect(got()).toBe(given);
    });

    it('gives it bit by bit too, and for what was unloaded before it was sent away', () => {
      const { state, harvester, work, got, unload } = unloading(['betterRefining'], 100);
      unload();
      runUntil(state, () => work.load <= 50);
      const unloaded = 100 - work.load;
      const half = got();
      expect(half).toBeLessThanOrEqual(unloaded * 1.15 + 1e-6);
      expect(half).toBeGreaterThan(unloaded * 1.15 - 1);
      tick(state, [{ type: 'stop', faction: 'blue', unitIds: [harvester.id] }]);
      expect(got()).toBe(half);
      unload();
      runUntil(state, () => work.phase !== 'unloading');
      // Being sent away can cost less than one unit, and never gives more.
      expect(got()).toBeLessThanOrEqual(115);
      expect(got()).toBeGreaterThan(114);
    });

    it('takes the same from the field, and draws packs by that (AC-WLD-005.1)', () => {
      const { state, work, unload } = unloading(['betterRefining'], 100);
      const inField = () => state.map.substrate.reduce((sum, amount) => sum + amount, 0);
      const before = inField();
      unload();
      runUntil(state, () => work.phase !== 'unloading');
      expect(inField()).toBe(before);
      expect(state.harvestPacks?.unloaded).toBeCloseTo(100, 8);
    });

    it('is not for red', () => {
      const { state, work, got, unload } = unloading(['betterRefining'], 100, 'red');
      unload();
      runUntil(state, () => work.phase !== 'unloading');
      expect(got()).toBe(100);
    });
  });

  describe('the speed of', () => {
    /** How far a unit drives in two seconds, on open ground the way it faces. */
    function driven(bonuses: readonly Bonus[], type: UnitType, faction: Faction = 'blue') {
      const state = missionWith(bonuses);
      const unit = createUnit(state, type, faction, 3.5, 2.5);
      unit.hullAngle = unit.prevHullAngle = 0;
      tick(state, [{ type: 'move', faction, unitIds: [unit.id], x: 18.5, y: 2.5 }]);
      const from = unit.x;
      runTicks(state, secondsToTicks(2));
      return unit.x - from;
    }

    it.each<[UnitType, Faction, number]>([
      ['harvester', 'blue', 1.8],
      ['harvester', 'red', 1.5],
      ['mainTank', 'blue', VALUES.units.mainTank.speed],
      ['mobileCamp', 'blue', VALUES.units.mobileCamp.speed],
      ['rifleInfantry', 'blue', VALUES.units.rifleInfantry.speed],
    ])('a %s of %s is %f with faster harvesters', (type, faction, speed) => {
      expect(driven(['fasterHarvesters'], type, faction)).toBeCloseTo(2 * speed, 6);
    });
  });

  it('pumps water faster, for the player only', () => {
    const state = missionWith(['fasterPumps']);
    for (const [faction, x] of [
      ['blue', 2],
      ['red', 30],
    ] as const) {
      placeBuilding(state, 'fuelPlant', faction, x, 9, FINISHED);
      placeBuilding(state, 'waterPump', faction, x + 3, 9, FINISHED);
    }
    expect(waterPerSecond(state, 'blue')).toBe(1.25);
    expect(waterPerSecond(state, 'red')).toBe(1);
    runTicks(state, secondsToTicks(8));
    expect(state.resources.blue.water).toBe(VALUES.start.water + 10);
    expect(state.resources.red.water).toBe(VALUES.start.water + 8);
  });

  it('gets more fuel from a plant, of which a flare still leaves half', () => {
    const state = missionWith(['productivePlants']);
    placeBuilding(state, 'fuelPlant', 'blue', 2, 9, FINISHED);
    placeBuilding(state, 'barracks', 'blue', 5, 9, FINISHED);
    placeBuilding(state, 'fuelPlant', 'red', 30, 9, FINISHED);
    const productionOf = (faction: Faction, factor: number) =>
      fuelBalance(state, buildingsOf(state, faction), factor).production;
    expect(productionOf('blue', 1)).toBe(120);
    expect(productionOf('blue', 0.5)).toBe(60);
    expect(productionOf('red', 1)).toBe(100);
    expect(fuelBalance(state, buildingsOf(state, 'blue'), 1).need).toBe(20);
  });
});

describe('flares', () => {
  /** The health that 10 seconds of a flare take from a squad at a place. */
  function lost(bonuses: readonly Bonus[], faction: Side, x: number): number {
    const state = missionWith(bonuses, { flaresHurtUnits: true, flares: 'announced' });
    const squad = createUnit(state, 'rifleInfantry', faction, x, 6.5);
    const { health } = squad;
    state.flare = {
      startTick: 1,
      endTick: 1 + secondsToTicks(30),
      told: true,
      strength: 'ordinary',
    };
    runTicks(state, secondsToTicks(10));
    return health - squad.health;
  }

  it("halve what they take from the player's units in the open with flare protection", () => {
    expect(lost([], 'blue', 10.5)).toBeCloseTo(20);
    expect(lost(['flareProtection'], 'blue', 10.5)).toBeCloseTo(10);
    expect(lost(['flareProtection'], 'red', 10.5)).toBeCloseTo(20);
    expect(lost(['flareProtection'], 'blue', 30.5)).toBe(0);
  });
});

describe('construction', () => {
  it.each<[BuildingType, number, number]>([
    ['wall', 40, 32],
    ['campCentre', 100, 80],
    ['fuelPlant', 200, 160],
    ['gunTurret', 240, 192],
    ['vehicleFactory', 500, 400],
  ])('of a %s takes %i ticks, and %i with grid rerouting', (type, plain, faster) => {
    const ticksFor = (bonuses: readonly Bonus[], faction: Faction) => {
      const state = missionWith(bonuses);
      const building = placeBuilding(state, type, faction, 5, 5, { finished: false });
      return runUntil(state, () => building.finished);
    };
    expect(ticksFor([], 'blue')).toBe(plain);
    expect(ticksFor(['gridRerouting'], 'blue')).toBe(faster);
    expect(ticksFor(['gridRerouting'], 'red')).toBe(plain);
  });

  it('starts one that a scenario has half built at half of the shorter time', () => {
    const state = missionWith(['gridRerouting'], {
      buildings: [{ type: 'fuelPlant', faction: 'blue', dx: 5, dy: 5, built: 0.5 }],
    });
    expect(runUntil(state, () => state.buildings[0]?.finished === true)).toBe(80);
  });

  it.each<[Bonus[], number]>([
    [['strongerGridRerouting'], 148],
    [['gridRerouting', 'strongerGridRerouting'], 148],
    [['strongerGridRerouting', 'fasterTraining', 'tougherBuildings'], 148],
  ])('of a fuel plant takes with %j %i ticks', (bonuses, ticks) => {
    const state = missionWith(bonuses);
    const plant = placeBuilding(state, 'fuelPlant', 'blue', 5, 5, { finished: false });
    expect(runUntil(state, () => plant.finished)).toBe(ticks);
  });

  it("doesn't change how long units take to make", () => {
    const state = missionWith(['gridRerouting', 'strongerGridRerouting']);
    placeBuilding(state, 'fuelPlant', 'blue', 2, 9, FINISHED);
    const barracks = placeBuilding(state, 'barracks', 'blue', 8, 5, FINISHED);
    barracks.production = { queue: ['rifleInfantry'], progress: 0, rally: null };
    const { buildTime } = VALUES.units.rifleInfantry;
    expect(runUntil(state, () => state.units.length > 0)).toBe(secondsToTicks(buildTime));
  });
});

describe('training', () => {
  /** How many ticks a building takes to make a unit, with an overcharge from the start or without. */
  function ticksToMake(
    unit: UnitType,
    bonuses: readonly Bonus[],
    { faction = 'blue', overcharged = false }: { faction?: Faction; overcharged?: boolean } = {},
  ): number {
    const state = missionWith(bonuses);
    const infantry = unit === 'rifleInfantry' || unit === 'rocketInfantry';
    placeBuilding(state, 'fuelPlant', faction, 2, 9, FINISHED);
    const bank = placeBuilding(state, 'capacitorBank', faction, 5, 9, FINISHED);
    bank.charge = VALUES.overcharge.capacity;
    const maker = infantry ? 'barracks' : 'vehicleFactory';
    const building = placeBuilding(state, maker, faction, 8, 5, FINISHED);
    building.production = { queue: [unit], progress: 0, rally: null };
    if (overcharged) tick(state, [{ type: 'overcharge', faction, buildingId: bank.id }]);
    const already = state.tick;
    return already + runUntil(state, () => state.units.length > 0);
  }

  it.each<[UnitType, number]>([
    ['rifleInfantry', 160],
    ['rocketInfantry', 224],
    ['mainTank', 320],
    ['scoutVehicle', 192],
    ['arcBot', 288],
  ])('of a %s takes %i ticks when it is faster', (unit, ticks) => {
    expect(ticksToMake(unit, ['fasterTraining'])).toBe(ticks);
    const plain = secondsToTicks(VALUES.units[unit].buildTime);
    expect(ticksToMake(unit, [])).toBe(plain);
    expect(ticksToMake(unit, ['fasterTraining'], { faction: 'red' })).toBe(plain);
  });

  it('is multiplied with an overcharge', () => {
    expect(ticksToMake('mainTank', ['fasterTraining'], { overcharged: true })).toBe(160);
    expect(ticksToMake('mainTank', [], { overcharged: true })).toBe(200);
  });
});

describe('an overcharge', () => {
  it.each<[Bonus[], Faction, number]>([
    [[], 'blue', 25],
    [['longerOvercharge'], 'blue', 35],
    [['longerOvercharge'], 'red', 25],
  ])('with %j of %s lasts %i seconds', (bonuses, faction, seconds) => {
    const state = missionWith(bonuses, { flares: 'announced' });
    const bank = placeBuilding(state, 'capacitorBank', faction, 5, 5, FINISHED);
    bank.charge = VALUES.overcharge.capacity;
    tick(state, [{ type: 'overcharge', faction, buildingId: bank.id }]);
    expect(surgeStatus(state, faction)).toEqual({ phase: 'overcharge', seconds });
    const isOver = () => surgeStatus(state, faction).phase === 'none';
    expect(runUntil(state, isOver)).toBe(secondsToTicks(seconds));
  });

  it('that is longer makes no longer blackout', () => {
    const state = missionWith(['longerOvercharge'], { flares: 'announced' });
    const bank = placeBuilding(state, 'capacitorBank', 'blue', 5, 5, FINISHED);
    bank.charge = VALUES.overcharge.capacity;
    tick(state, [{ type: 'overcharge', faction: 'blue', buildingId: bank.id }]);
    // Later than an overcharge without the research would still be on.
    const startTick = state.tick + secondsToTicks(30);
    state.flare = {
      startTick,
      endTick: startTick + secondsToTicks(30),
      told: true,
      strength: 'ordinary',
    };
    runUntil(state, () => surgeStatus(state, 'blue').phase === 'blackout');
    expect(state.tick).toBe(startTick);
    const { blackout } = VALUES.overcharge;
    expect(surgeStatus(state, 'blue')).toEqual({ phase: 'blackout', seconds: blackout });
  });
});
