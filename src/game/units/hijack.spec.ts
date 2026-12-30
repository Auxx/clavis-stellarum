import { describe, expect, it } from 'vitest';
import { type Building, distanceToBuilding, placeBuilding } from '../buildings/building';
import { canPlace } from '../buildings/placement';
import { buildingsOf } from '../buildings/queries';
import { secondsToTicks, TICK_RATE } from '../clock';
import type { Command } from '../commands';
import { fuelBalance } from '../economy/fuel';
import { waterPerSecond } from '../economy/water';
import type { Faction } from '../faction';
import { createMission, type MissionState, tick } from '../mission';
import { sendRaidFromEdge } from '../enemy/raids';
import { addGuard, addGuardGroup } from '../testing/guards';
import { setup, startRaid } from '../testing/raid-setup';
import { runTicks } from '../testing/run-ticks';
import { coveredMissionOn, missionOn } from '../testing/units';
import { type BuildingType, type UnitType, VALUES } from '../values';
import { isTileInSight } from '../vision';
import { hijackedBy, hijackProgress } from './hijack';
import { isRepairable } from './repair';
import { createUnit, type Unit } from './unit';

// Every browser and Node have it, but its type is in the DOM types, which game
// logic leaves out (A-1.3).
declare function structuredClone<T>(value: T): T;

const TIME = secondsToTicks(VALUES.hijack.time);
const { reach } = VALUES.repair;

const ROWS = ['B'.padEnd(24, '.'), ...Array<string>(13).fill('.'.repeat(24))];
const openGround = (): MissionState => missionOn(...ROWS);

const add = (
  state: MissionState,
  type: UnitType,
  x: number,
  y: number,
  faction: Faction = 'blue',
) => createUnit(state, type, faction, x, y);
const build = (
  state: MissionState,
  type: BuildingType,
  x: number,
  y: number,
  faction: Faction = 'red',
  finished = true,
): Building => placeBuilding(state, type, faction, x, y, { finished });

const order = (type: 'hijack' | 'attack' | 'repair', targetId: number, ...units: Unit[]) =>
  ({
    type,
    faction: units[0]?.faction as Faction,
    unitIds: units.map(({ id }) => id),
    targetId,
  }) satisfies Command;
const hijack = (targetId: number, ...units: Unit[]) => order('hijack', targetId, ...units);
const move = (x: number, y: number, unit: Unit): Command => ({
  type: 'move',
  faction: 'blue',
  unitIds: [unit.id],
  x,
  y,
});
const stop = (unit: Unit): Command => ({ type: 'stop', faction: 'blue', unitIds: [unit.id] });

/** A red building at 6, 5 and a blue repair bot that stands beside it. */
function beside(type: BuildingType = 'barracks', state = openGround()) {
  const building = build(state, type, 6, 5);
  const bot = add(state, 'repairBot', 5.4, 5.5);
  return { state, building, bot };
}

/** Has a bot that stands beside a building take it over. */
function takeOver(state: MissionState, building: Building, bot: Unit): void {
  tick(state, [hijack(building.id, bot)]);
  runTicks(state, TIME - 1);
  expect(building.faction).toBe('blue');
}

describe('the values of hijacking', () => {
  it('are those in values.md', () => {
    expect(VALUES.hijack).toEqual({ time: 6 });
  });
});

describe('a building that is taken over with tougher buildings', () => {
  it('keeps the health it has, and can be repaired up to what the player gets (D-5.25)', () => {
    const { state, building, bot } = beside();
    state.bonuses = ['tougherBuildings'];
    const { health } = VALUES.buildings.barracks;
    expect(isRepairable(state, building)).toBe(false);
    takeOver(state, building, bot);
    expect(building.health).toBe(health);
    expect(isRepairable(state, building)).toBe(true);
    const other = add(state, 'repairBot', 5.4, 5.5);
    tick(state, [order('repair', building.id, other)]);
    for (let i = 0; i < 2000 && other.order; i++) tick(state);
    expect(building.health).toBeCloseTo(health * 1.2, 8);
  });
});

describe('an order to hijack (AC-UNT-010.1)', () => {
  it('sends the bot to within reach of the building, where it begins', () => {
    const state = openGround();
    const building = build(state, 'barracks', 14, 4);
    const bot = add(state, 'repairBot', 2.5, 5.5);
    tick(state, [hijack(building.id, bot)]);
    while (!hijackedBy(state, bot)) {
      expect(state.tick).toBeLessThan(800);
      expect(distanceToBuilding(building, bot)).toBeGreaterThan(reach);
      expect(hijackProgress(bot)).toBe(0);
      tick(state);
    }
    expect(distanceToBuilding(building, bot)).toBeLessThanOrEqual(reach);
    expect(bot.travel).toBeNull();
  });

  const refused: [string, (state: MissionState, bot: Unit) => number][] = [
    ['a camp centre (AC-UNT-010.4)', (state) => build(state, 'campCentre', 6, 5).id],
    ['a wall (AC-UNT-010.4)', (state) => build(state, 'wall', 6, 5).id],
    ['a survey rig', (state) => build(state, 'surveyRig', 6, 5).id],
    ['a head office (AC-UNT-010.4)', (state) => build(state, 'headOffice', 6, 5).id],
    ['a fuel rig (AC-BLD-010.6)', (state) => build(state, 'fuelRig', 6, 5).id],
    [
      'one that is rising (AC-UNT-010.4)',
      (state) => build(state, 'barracks', 6, 5, 'red', false).id,
    ],
    ["the player's own", (state) => build(state, 'barracks', 6, 5, 'blue').id],
    ['a unit', (state) => add(state, 'harvester', 6.5, 5.5, 'red').id],
    ['what is not there', () => 999],
  ];

  it.each(refused)('is refused for %s, and leaves the bot at what it did', (_, create) => {
    const state = openGround();
    const bot = add(state, 'repairBot', 5.4, 5.5);
    const id = create(state, bot);
    tick(state, [move(5.5, 12.5, bot)]);
    const before = bot.order;
    tick(state, [hijack(id, bot)]);
    expect(bot.order).toBe(before);
    expect(before).toMatchObject({ type: 'move' });
  });

  it('is ignored by other units', () => {
    const { state, building } = beside();
    const harvester = add(state, 'harvester', 5, 8.5);
    tick(state, [hijack(building.id, harvester)]);
    expect(harvester.order).toBeNull();
  });

  it('is never given by red to its own bots (AC-UNT-010.6)', () => {
    const state = openGround();
    const building = build(state, 'barracks', 6, 5, 'blue');
    add(state, 'repairBot', 5.4, 5.5, 'red');
    runTicks(state, 2 * TIME);
    expect(building.faction).toBe('blue');
  });

  describe('for a building that the player only remembers', () => {
    /** The player has seen red's barracks far off, and sees it no more. */
    function remembered() {
      const state = coveredMissionOn(...ROWS);
      const building = build(state, 'barracks', 18, 5);
      const scout = add(state, 'scoutVehicle', 14.5, 5.5);
      const bot = add(state, 'repairBot', 2.5, 5.5);
      tick(state);
      state.units = state.units.filter((unit) => unit !== scout);
      runTicks(state, 2);
      expect(isTileInSight(state, 'blue', building.x, building.y)).toBe(false);
      return { state, building, bot };
    }

    it('takes it over all the same', () => {
      const { state, building, bot } = remembered();
      tick(state, [hijack(building.id, bot)]);
      runTicks(state, 800);
      expect(building.faction).toBe('blue');
    });

    it('does not tell that it is gone until that is seen, and moves there then', () => {
      const { state, building, bot } = remembered();
      building.health = 0;
      tick(state);
      tick(state, [hijack(building.id, bot)]);
      runTicks(state, 40);
      expect(bot.order).toMatchObject({ type: 'hijack', targetId: building.id });
      while (!isTileInSight(state, 'blue', building.x, building.y)) tick(state);
      tick(state);
      expect(bot.order).toMatchObject({ type: 'move', x: 19, y: 6 });
    });

    it('is refused for one that the player has never seen', () => {
      const state = coveredMissionOn(...ROWS);
      const building = build(state, 'barracks', 18, 5);
      const bot = add(state, 'repairBot', 2.5, 5.5);
      tick(state);
      tick(state, [hijack(building.id, bot)]);
      expect(bot.order).toBeNull();
    });
  });
});

describe('taking over (AC-UNT-010.2, AC-UNT-010.3)', () => {
  it('takes 6 seconds, keeps the health and uses up the bot', () => {
    const { state, building, bot } = beside();
    building.health = 123;
    tick(state, [hijack(building.id, bot)]);
    runTicks(state, TIME - 2);
    expect(building.faction).toBe('red');
    expect(hijackedBy(state, bot)).toBe(building);
    expect(hijackProgress(bot)).toBeCloseTo((TIME - 1) / TIME);
    tick(state);
    expect(building).toMatchObject({ faction: 'blue', health: 123, finished: true });
    expect(state.units).not.toContain(bot);
    expect(state.events).toEqual([
      { type: 'hijacked', id: building.id, buildingType: 'barracks', faction: 'blue', x: 7, y: 6 },
    ]);
  });

  it('leaves the building as it was when the bot is destroyed, also in the last tick', () => {
    const { state, building, bot } = beside();
    tick(state, [hijack(building.id, bot)]);
    runTicks(state, TIME - 2);
    bot.health = 0;
    runTicks(state, TIME);
    expect(building).toMatchObject({ faction: 'red', health: VALUES.buildings.barracks.health });
  });

  it('does not save a building that is destroyed in the last tick', () => {
    const { state, building, bot } = beside();
    tick(state, [hijack(building.id, bot)]);
    runTicks(state, TIME - 2);
    building.health = 0;
    tick(state);
    expect(state.buildings).not.toContain(building);
    expect(state.units).toContain(bot);
    expect(bot.order).toBeNull();
  });

  it.each([
    ['stop', stop],
    ['move', (bot: Unit) => move(5.4, 6.5, bot)],
  ])('starts from nothing after an order to %s', (_, other) => {
    const { state, building, bot } = beside();
    tick(state, [hijack(building.id, bot)]);
    runTicks(state, TIME - 2);
    tick(state, [other(bot)]);
    runTicks(state, TICK_RATE);
    expect(building.faction).toBe('red');
    tick(state, [hijack(building.id, bot)]);
    runTicks(state, TIME - 2);
    expect(building.faction).toBe('red');
    tick(state);
    expect(building.faction).toBe('blue');
  });

  it('goes on when the same order comes again', () => {
    const { state, building, bot } = beside();
    tick(state, [hijack(building.id, bot)]);
    runTicks(state, TIME - 2);
    tick(state, [hijack(building.id, bot)]);
    expect(building.faction).toBe('blue');
  });

  it('carries on where it was when the bot has been pushed away and is back', () => {
    const { state, building, bot } = beside();
    tick(state, [hijack(building.id, bot)]);
    runTicks(state, TIME / 2 - 1);
    Object.assign(bot, { x: 3.5, prevX: 3.5 });
    tick(state);
    expect(hijackedBy(state, bot)).toBeUndefined();
    while (!hijackedBy(state, bot)) {
      expect(state.tick).toBeLessThan(TIME + 200);
      tick(state);
    }
    const left = Math.round(TIME * (1 - hijackProgress(bot)));
    expect(left).toBeGreaterThanOrEqual(TIME / 2 - 1);
    expect(left).toBeLessThanOrEqual(TIME / 2);
    runTicks(state, left - 1);
    expect(building.faction).toBe('red');
    tick(state);
    expect(building.faction).toBe('blue');
  });

  it('is no faster with two bots, and uses up only the first', () => {
    const { state, building, bot } = beside();
    const second = add(state, 'repairBot', 5.4, 6.6);
    tick(state, [hijack(building.id, bot, second)]);
    runTicks(state, TIME - 2);
    expect(building.faction).toBe('red');
    tick(state);
    expect(building.faction).toBe('blue');
    expect(state.units).toEqual([second]);
    expect(second.order).toBeNull();
  });
});

describe('the new owner (AC-UNT-010.5)', () => {
  it('changes who sees from it in the same tick, and what each side remembers', () => {
    const state = coveredMissionOn(...ROWS);
    const building = build(state, 'gunTurret', 14, 5);
    const bot = add(state, 'repairBot', 13.4, 5.5);
    // The turret would destroy the bot.
    building.nextShotTick = Infinity;
    // Nobody has looked round yet.
    tick(state);
    tick(state, [hijack(building.id, bot)]);
    runTicks(state, TIME - 2);
    const far = [21, 5] as const;
    expect(isTileInSight(state, 'red', ...far)).toBe(true);
    expect(isTileInSight(state, 'blue', ...far)).toBe(false);
    expect(state.vision.blue.remembered.map(({ id }) => id)).toEqual([building.id]);
    tick(state);
    expect(isTileInSight(state, 'red', ...far)).toBe(false);
    expect(isTileInSight(state, 'blue', ...far)).toBe(true);
    expect(state.vision.blue.remembered).toEqual([]);
    // Red saw it change sides.
    expect(state.vision.red.remembered).toMatchObject([{ id: building.id, faction: 'blue' }]);
    tick(state);
    expect(state.vision.red.watchers.every((count) => count === 0)).toBe(true);
    // Once it is gone, nobody watches from there any more.
    building.health = 0;
    runTicks(state, 2);
    expect(state.vision.blue.watchers.every((count) => count === 0)).toBe(true);
  });

  it('moves its need for fuel to the other side', () => {
    const { state, building, bot } = beside();
    const need = (faction: Faction) => fuelBalance(state, buildingsOf(state, faction), 1).need;
    const { fuelNeeded } = VALUES.buildings.barracks;
    expect([need('blue'), need('red')]).toEqual([0, fuelNeeded]);
    takeOver(state, building, bot);
    expect([need('blue'), need('red')]).toEqual([fuelNeeded, 0]);
  });

  it("drops red's queue, and pays nobody for it", () => {
    const { state, building, bot } = beside('vehicleFactory');
    building.production = { queue: ['mobileCamp'], progress: 3, rally: { x: 1, y: 1 } };
    const before = structuredClone(state.resources);
    takeOver(state, building, bot);
    expect(building.production).toBeUndefined();
    expect(state.resources).toEqual(before);
  });

  it("ends the player's attacks on it, also of units that don't see it yet", () => {
    const { state, building, bot } = beside();
    const tank = add(state, 'mainTank', 20.5, 5.5);
    const other = add(state, 'mainTank', 20.5, 8.5);
    tick(state, [hijack(building.id, bot), order('attack', building.id, tank, other)]);
    building.health = 1e6;
    runTicks(state, TIME - 2);
    if (other.order?.type !== 'attack') throw new Error('no attack');
    other.order.remembered = { type: 'barracks', x: 6, y: 5 };
    tick(state);
    expect(building.faction).toBe('blue');
    for (const unit of [tank, other]) {
      expect(unit).toMatchObject({ order: null, targetId: null, travel: null });
    }
    const { health } = building;
    runTicks(state, TICK_RATE);
    expect(building.health).toBe(health);
  });

  it('ends attacks on the bot, which is gone', () => {
    const { state, building, bot } = beside();
    const enemy = add(state, 'mainTank', 9.5, 5.5, 'red');
    enemy.nextShotTick = Infinity;
    tick(state, [hijack(building.id, bot), order('attack', bot.id, enemy)]);
    expect(enemy.targetId).toBe(bot.id);
    runTicks(state, TIME - 1);
    expect(building.faction).toBe('blue');
    expect(enemy).toMatchObject({ order: null, targetId: null });
    tick(state);
    expect(enemy.targetId).toBe(building.id);
  });

  it('tells its new owner of the first attack on it, however lately it was attacked', () => {
    const { state, building, bot } = beside();
    building.nextAlertTick = Infinity;
    takeOver(state, building, bot);
    add(state, 'mainTank', 9.5, 5.5, 'red');
    tick(state);
    expect(state.events).toContainEqual(
      expect.objectContaining({ type: 'underAttack', id: building.id, faction: 'blue' }),
    );
  });

  it('lets no raider out any more, and is what raids head for', () => {
    const state = setup();
    const barracks = buildingsOf(state, 'red', 'barracks')[0] as Building;
    const bot = add(state, 'repairBot', barracks.x - 0.6, barracks.y + 0.5);
    takeOver(state, barracks, bot);
    // Raid 1 is infantry only, and red has nowhere to make any now.
    expect(startRaid(state, 0)).toEqual([]);
    expect(state.raids.active).toEqual([]);
    // One that comes in from the edge goes for the building.
    sendRaidFromEdge(state, {
      number: 1,
      units: { rifleInfantry: 1, rocketInfantry: 0, mainTank: 0 },
      edge: 'east',
      at: { x: 58, y: 6 },
      targets: [{ building: 'any' }],
    });
    tick(state);
    expect(state.raids.active).toMatchObject([{ targetId: barracks.id }]);
  });

  it('leaves the guards without a target when the bot was all they were after', () => {
    const state = setup();
    const factory = buildingsOf(state, 'red', 'vehicleFactory')[0] as Building;
    const group = addGuardGroup(state, 'camp', { x: 51.5, y: 13.5 });
    const guard = addGuard(state, group, 'mainTank', 52.5, 8.5);
    const bot = add(state, 'repairBot', factory.x - 0.6, factory.y + 0.5);
    bot.health = 1e6;
    tick(state, [hijack(factory.id, bot)]);
    expect(group.targetIds).toEqual([bot.id]);
    runTicks(state, TIME - 1);
    expect(factory.faction).toBe('blue');
    runTicks(state, 2);
    expect(group.targetIds).toEqual([]);
    expect(guard.order === null || guard.order.type === 'move').toBe(true);
  });
});

describe('what a hijacked building does (AC-UNT-010.5)', () => {
  it('fires at red as a gun turret', () => {
    const { state, building, bot } = beside('gunTurret');
    building.nextShotTick = TIME + 1;
    build(state, 'fuelPlant', 1, 1, 'blue');
    const enemy = add(state, 'mainTank', 10.5, 5.5, 'red');
    enemy.nextShotTick = Infinity;
    takeOver(state, building, bot);
    const { health } = enemy;
    runTicks(state, 2);
    expect(enemy.health).toBeLessThan(health);
  });

  it('gives water as a pump, with enough fuel', () => {
    const { state, building, bot } = beside('waterPump');
    takeOver(state, building, bot);
    expect(waterPerSecond(state, 'blue')).toBe(0);
    expect(waterPerSecond(state, 'red')).toBeUndefined();
    build(state, 'fuelPlant', 1, 1, 'blue');
    const before = state.resources.blue.water;
    runTicks(state, 10 * TICK_RATE);
    expect(state.resources.blue.water).toBeGreaterThan(before);
  });

  it('takes loads as a refinery', () => {
    const { state, building, bot } = beside('substrateRefinery');
    build(state, 'fuelPlant', 1, 1, 'blue');
    takeOver(state, building, bot);
    const harvester = add(state, 'harvester', 3.5, 8.5);
    const before = state.resources.blue.substrate;
    tick(state);
    if (harvester.harvest) harvester.harvest.load = 50;
    tick(state, [
      { type: 'unload', faction: 'blue', unitIds: [harvester.id], buildingId: building.id },
    ]);
    runTicks(state, 30 * TICK_RATE);
    expect(state.resources.blue.substrate).toBe(before + 50);
  });

  it('makes what the mission lets the player make as a barracks, and nothing else', () => {
    const state = createMission({
      scenario: {
        name: 'test',
        map: { name: 'test', rows: ROWS },
        units: [],
        uncovered: true,
        canMake: { buildings: [], units: ['rifleInfantry'] },
      },
      seed: 1,
    });
    const { building, bot } = beside('barracks', state);
    build(state, 'fuelPlant', 1, 1, 'blue');
    state.resources.blue = { substrate: 1000, water: 1000 };
    takeOver(state, building, bot);
    const enqueue = (unitType: UnitType): Command => ({
      type: 'enqueue',
      faction: 'blue',
      buildingId: building.id,
      unitType,
    });
    tick(state, [enqueue('rocketInfantry'), enqueue('rifleInfantry')]);
    expect(building.production?.queue).toEqual(['rifleInfantry']);
    runTicks(state, secondsToTicks(VALUES.units.rifleInfantry.buildTime));
    expect(state.units).toMatchObject([{ type: 'rifleInfantry', faction: 'blue' }]);
  });

  it('lets nothing be constructed around it, because it is no camp centre', () => {
    const { state, building, bot } = beside();
    takeOver(state, building, bot);
    expect(canPlace(state, 'blue', 'fuelPlant', 10, 5)).toMatchObject({
      allowed: false,
      reason: 'outOfArea',
    });
  });
});

describe('winning and losing after hijacking', () => {
  /** Both sides have a camp, as in the practice battle, and red has a barracks too. */
  function battle() {
    const rows = [...ROWS];
    rows[13] = 'R'.padStart(24, '.');
    const state = createMission({
      scenario: {
        name: 'test',
        map: { name: 'test', rows },
        units: [{ type: 'mobileCamp', faction: 'blue', dx: 1, dy: 1 }],
        buildings: [{ type: 'campCentre', faction: 'red', from: 'red', dx: -3, dy: -3 }],
        uncovered: true,
      },
      seed: 1,
    });
    return { ...beside('barracks', state), camp: state.buildings[0] as Building };
  }

  it("still wins when red's camp centre falls after its last other building was hijacked", () => {
    const { state, building, bot, camp } = battle();
    takeOver(state, building, bot);
    expect(state.result).toBeUndefined();
    camp.health = 0;
    tick(state);
    // The bot isn't counted as lost (AC-UNT-010.3).
    expect(state.result).toMatchObject({ outcome: 'won', unitsLost: 0, enemiesDestroyed: 0 });
  });

  it('wins in the tick in which both happen', () => {
    const { state, building, bot, camp } = battle();
    tick(state, [hijack(building.id, bot)]);
    runTicks(state, TIME - 2);
    camp.health = 0;
    tick(state);
    expect(building.faction).toBe('blue');
    expect(state.result).toMatchObject({ outcome: 'won', unitsLost: 0 });
  });
});
