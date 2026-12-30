import { describe, expect, it } from 'vitest';
import { type Building, distanceToBuilding, placeBuilding } from '../buildings/building';
import { TICK_RATE } from '../clock';
import type { Command } from '../commands';
import type { Side } from '../faction';
import { type MissionState, tick } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { missionOn, runUntilStill } from '../testing/units';
import { type BuildingType, type UnitType, VALUES } from '../values';
import { isRepairable, repairedBy } from './repair';
import { createUnit, isUnit, type Point, startTravel, type Unit } from './unit';
import { UNIT_RADIUS } from './unit-sizes';

declare function structuredClone<T>(value: T): T;

const { perSecond, reach, searchRange } = VALUES.repair;
const PER_TICK = perSecond / TICK_RATE;
/** Longer than any bot waits before it looks for work, or needs to get to its place. */
const A_WHILE = 10 * TICK_RATE;

const openGround = (): MissionState =>
  missionOn('B.......................', ...Array<string>(13).fill('.'.repeat(24)));

/** Adds a unit that lacks some of its health. */
function add(
  state: MissionState,
  type: UnitType,
  x: number,
  y: number,
  missing = 0,
  faction: Side = 'blue',
): Unit {
  const unit = createUnit(state, type, faction, x, y);
  unit.health -= missing;
  return unit;
}

/** Adds a finished building that lacks some of its health. */
function build(
  state: MissionState,
  type: BuildingType,
  x: number,
  y: number,
  missing = 0,
  finished = true,
): Building {
  const building = placeBuilding(state, type, 'blue', x, y, { finished });
  building.health -= missing;
  return building;
}

const repair = (targetId: number, ...units: Unit[]): Command => ({
  type: 'repair',
  faction: 'blue',
  unitIds: units.map(({ id }) => id),
  targetId,
});
const move = (x: number, y: number, ...units: Unit[]): Command => ({
  type: 'move',
  faction: 'blue',
  unitIds: units.map(({ id }) => id),
  x,
  y,
});
const stop = (...units: Unit[]): Command => ({
  type: 'stop',
  faction: 'blue',
  unitIds: units.map(({ id }) => id),
});

const between = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** How far a bot is from the edge of what it repairs. */
function toEdge(bot: Unit, target: Unit | Building): number {
  if (!isUnit(target)) return distanceToBuilding(target, bot);
  return between(bot, target) - UNIT_RADIUS[target.type];
}

/** Runs ticks until something is so, and returns how many it took. */
function runUntil(state: MissionState, isSo: () => boolean, limit = 1200): number {
  for (let ticks = 0; ticks <= limit; ticks++) {
    if (isSo()) return ticks;
    tick(state);
  }
  throw new Error(`not so after ${limit} ticks`);
}

const FULL_TANK = VALUES.units.mainTank.health;
const FULL_BARRACKS = VALUES.buildings.barracks.health;

describe('the values of repairs', () => {
  it('are those in values.md', () => {
    expect(VALUES.repair).toEqual({ perSecond: 10, reach: 1, searchRange: 4 });
  });
});

describe('an order to repair (AC-UNT-008.1)', () => {
  it.each(['a building', 'a vehicle'])('sends the bot to within reach of %s', (kind) => {
    const state = openGround();
    const bot = add(state, 'repairBot', 2.5, 5.5);
    const target =
      kind === 'a building'
        ? build(state, 'barracks', 14, 4, 50)
        : add(state, 'mainTank', 14.5, 5.5, 50);
    const damaged = target.health;
    tick(state, [repair(target.id, bot)]);
    expect(bot.order).toMatchObject({ type: 'repair', targetId: target.id });
    while (target.health === damaged) {
      expect(state.tick).toBeLessThan(800);
      expect(toEdge(bot, target)).toBeGreaterThan(reach);
      tick(state);
    }
    expect(toEdge(bot, target)).toBeLessThanOrEqual(reach);
    // It stands there, and doesn't push on into its target.
    const { x, y } = bot;
    runTicks(state, 40);
    expect(between(bot, { x, y })).toBeLessThan(0.01);
  });

  it('restores 10 health per second up to full health and no further, and is then done', () => {
    const state = openGround();
    const tank = add(state, 'mainTank', 6.5, 5.5, 20.2);
    const bot = add(state, 'repairBot', 5.3, 5.5);
    tick(state, [repair(tank.id, bot)]);
    expect(tank.health).toBeCloseTo(FULL_TANK - 20.2 + PER_TICK);
    runTicks(state, TICK_RATE - 1);
    expect(tank.health).toBeCloseTo(FULL_TANK - 20.2 + perSecond);
    expect(bot.order).toMatchObject({ type: 'repair' });
    runTicks(state, TICK_RATE + 1);
    expect(tank.health).toBe(FULL_TANK);
    expect(bot.order).toBeNull();
    runTicks(state, 20);
    expect(tank.health).toBe(FULL_TANK);
  });

  it('turns the bot to what it repairs', () => {
    const state = openGround();
    const tank = add(state, 'mainTank', 5.5, 6.7, 100);
    const bot = add(state, 'repairBot', 5.5, 5.5);
    tick(state, [repair(tank.id, bot)]);
    runTicks(state, TICK_RATE);
    expect(bot.hullAngle).toBeCloseTo(Math.PI / 2);
  });

  it('has the bot follow a vehicle that drives off', () => {
    const state = openGround();
    const tank = add(state, 'mainTank', 6.5, 5.5, 60);
    const bot = add(state, 'repairBot', 5.3, 5.5);
    tick(state, [repair(tank.id, bot)]);
    runTicks(state, 20);
    tick(state, [move(18.5, 8.5, tank)]);
    runUntil(state, () => toEdge(bot, tank) > reach);
    expect(tank.health).toBeLessThan(FULL_TANK);
    runUntil(state, () => tank.health === FULL_TANK);
    expect(tank).toMatchObject({ x: 18.5, y: 8.5 });
    expect(toEdge(bot, tank)).toBeLessThanOrEqual(reach);
    expect(bot.order).toBeNull();
  });

  it('is followed however far the target is from where the bot was', () => {
    const state = openGround();
    const tank = add(state, 'mainTank', 22.5, 12.5, 10);
    const bot = add(state, 'repairBot', 1.5, 1.5);
    tick(state, [repair(tank.id, bot)]);
    runUntil(state, () => tank.health === FULL_TANK);
  });

  it('costs nothing (AC-UNT-008.3)', () => {
    const state = openGround();
    const tank = add(state, 'mainTank', 6.5, 5.5, 50);
    const bot = add(state, 'repairBot', 5.3, 5.5);
    const before = structuredClone(state.resources);
    tick(state, [repair(tank.id, bot)]);
    runUntil(state, () => tank.health === FULL_TANK);
    expect(state.resources).toEqual(before);
  });

  it('is replaced by the next order, and ends with a stop', () => {
    const state = openGround();
    const tank = add(state, 'mainTank', 16.5, 5.5, 50);
    const other = add(state, 'mainTank', 16.5, 11.5, 50);
    const bot = add(state, 'repairBot', 2.5, 5.5);
    tick(state, [repair(tank.id, bot)]);
    tick(state, [repair(other.id, bot)]);
    expect(bot.order).toMatchObject({ type: 'repair', targetId: other.id });
    tick(state, [move(8.5, 1.5, bot)]);
    expect(bot.order).toMatchObject({ type: 'move', x: 8.5, y: 1.5 });
    tick(state, [repair(tank.id, bot)]);
    tick(state, [stop(bot)]);
    expect(bot).toMatchObject({ order: null, travel: null });
    runTicks(state, A_WHILE);
    expect(tank.health).toBe(FULL_TANK - 50);
  });

  it('ends when the target is gone', () => {
    const state = openGround();
    const tank = add(state, 'mainTank', 16.5, 5.5, 50);
    const bot = add(state, 'repairBot', 2.5, 5.5);
    tick(state, [repair(tank.id, bot)]);
    runTicks(state, 20);
    tank.health = 0;
    runTicks(state, 2);
    expect(bot).toMatchObject({ order: null, travel: null });
  });

  it('is ignored by every other unit', () => {
    const state = openGround();
    const tank = add(state, 'mainTank', 12.5, 5.5, 50);
    const others = (['rifleInfantry', 'mainTank', 'harvester', 'mobileCamp'] as const).map(
      (type, i) => add(state, type, 2.5, 2.5 + 2 * i),
    );
    tick(state, [repair(tank.id, ...others)]);
    for (const { order, travel, type } of others) {
      expect({ order, travel }, type).toEqual({ order: null, travel: null });
    }
  });
});

describe('what a repair bot refuses (AC-UNT-008.5)', () => {
  const targets: [string, (state: MissionState, bot: Unit) => number][] = [
    ['infantry', (state) => add(state, 'rifleInfantry', 4.5, 7.5, 50).id],
    ['a building that is still rising', (state) => build(state, 'barracks', 4, 7, 50, false).id],
    ["a vehicle of the enemy's", (state) => add(state, 'harvester', 4.5, 7.5, 50, 'red').id],
    [
      "a building of the enemy's",
      (state) => {
        const enemy = placeBuilding(state, 'barracks', 'red', 4, 7, { finished: true });
        enemy.health -= 50;
        return enemy.id;
      },
    ],
    ['a vehicle at full health', (state) => add(state, 'mainTank', 4.5, 7.5).id],
    ['a building at full health', (state) => build(state, 'barracks', 4, 7).id],
    ['itself (AC-UNT-008.4)', (_, bot) => bot.id],
    ['what is not there', () => 999],
  ];

  it("neither repairs nor hijacks a building of the enemy's when told to repair it (AC-UNT-008.5)", () => {
    const state = openGround();
    const bot = add(state, 'repairBot', 3.5, 5.5);
    const enemy = placeBuilding(state, 'barracks', 'red', 4, 7, { finished: true });
    enemy.health -= 50;
    tick(state, [repair(enemy.id, bot)]);
    runTicks(state, A_WHILE);
    expect(enemy.faction).toBe('red');
    expect(state.units).toContain(bot);
  });

  it.each(targets)('leaves its order as it was when told to repair %s', (_, create) => {
    const state = openGround();
    const bot = add(state, 'repairBot', 3.5, 5.5, 50);
    const targetId = create(state, bot);
    tick(state, [move(20.5, 5.5, bot)]);
    tick(state, [repair(targetId, bot)]);
    expect(bot.order).toEqual({ type: 'move', x: 20.5, y: 5.5 });
  });

  it.each(targets)('does not repair %s by itself either', (_, create) => {
    const state = openGround();
    const bot = add(state, 'repairBot', 3.5, 5.5, 50);
    const targetId = create(state, bot);
    const target = [...state.units, ...state.buildings].find(({ id }) => id === targetId);
    const before = target?.health;
    runTicks(state, A_WHILE);
    expect(target?.health).toBe(before);
    expect(bot).toMatchObject({ x: 3.5, y: 5.5, order: null });
  });
});

describe('several repair bots (AC-UNT-008.4)', () => {
  it('repair one target twice as fast when there are two', () => {
    const state = openGround();
    const tank = add(state, 'mainTank', 6.5, 5.5, 100);
    const bots = [add(state, 'repairBot', 5.3, 5.5), add(state, 'repairBot', 7.7, 5.5)];
    tick(state, [repair(tank.id, ...bots)]);
    runTicks(state, TICK_RATE - 1);
    expect(tank.health).toBeCloseTo(FULL_TANK - 100 + 2 * perSecond);
    runUntil(state, () => tank.health >= FULL_TANK);
    expect(tank.health).toBe(FULL_TANK);
  });

  it('both get within reach of a target that they come to from the same side', () => {
    const state = openGround();
    const barracks = build(state, 'barracks', 12, 5, 300);
    const bots = [add(state, 'repairBot', 2.5, 5.5), add(state, 'repairBot', 2.5, 6.5)];
    tick(state, [repair(barracks.id, ...bots)]);
    runUntil(state, () => bots.every((bot) => toEdge(bot, barracks) <= reach), 200);
    expect(barracks.health).toBeLessThan(FULL_BARRACKS);
  });

  it('can repair an arc bot (AC-UNT-009.4)', () => {
    const state = openGround();
    const hurt = add(state, 'arcBot', 10.5, 5.5, 30);
    const bot = add(state, 'repairBot', 3.5, 5.5);
    tick(state, [repair(hurt.id, bot)]);
    runUntil(state, () => hurt.health === VALUES.units.arcBot.health);
  });

  it('can repair another bot', () => {
    const state = openGround();
    const hurt = add(state, 'repairBot', 10.5, 5.5, 30);
    const bot = add(state, 'repairBot', 3.5, 5.5);
    tick(state, [repair(hurt.id, bot)]);
    runUntil(state, () => hurt.health === VALUES.units.repairBot.health);
  });
});

describe('a repair bot without an order (AC-UNT-008.2)', () => {
  it('repairs a damaged vehicle near it, and goes back to its place', () => {
    const state = openGround();
    const home = { x: 5.5, y: 5.5 };
    const bot = add(state, 'repairBot', home.x, home.y);
    const tank = add(state, 'mainTank', 9.5, 5.5, 30);
    runUntil(state, () => tank.health > FULL_TANK - 30, 100);
    expect(between(bot, home)).toBeGreaterThan(1);
    runUntil(state, () => tank.health === FULL_TANK);
    runUntilStill(state, A_WHILE);
    expect(between(bot, home)).toBeLessThan(0.05);
  });

  it('goes back also when others drive to and fro near where it worked', () => {
    const state = openGround();
    const home = { x: 5.5, y: 5.5 };
    const bot = add(state, 'repairBot', home.x, home.y);
    const tank = add(state, 'mainTank', 9.5, 5.5, 10);
    const passer = add(state, 'scoutVehicle', 9.5, 7.5);
    for (let i = 0; i < 300; i++) {
      // It never stands still for long.
      tick(state, i % 20 === 0 ? [move(i % 40 === 0 ? 11.5 : 9.5, 7.5, passer)] : []);
    }
    expect(tank.health).toBe(FULL_TANK);
    expect(between(bot, home)).toBeLessThan(0.5);
  });

  // A fuel rig too (AC-BLD-010.6).
  it.each(['barracks', 'fuelRig'] as const)('repairs a damaged %s near it', (type) => {
    const state = openGround();
    add(state, 'repairBot', 5.5, 5.5);
    const building = build(state, type, 9, 5, 20);
    runUntil(state, () => building.health === VALUES.buildings[type].health, 300);
  });

  it('leaves alone what is farther than 4 tiles from its place', () => {
    const state = openGround();
    const bot = add(state, 'repairBot', 5.5, 5.5);
    const away = searchRange + UNIT_RADIUS.mainTank + 0.1;
    const tank = add(state, 'mainTank', 5.5 + away, 5.5, 30);
    const barracks = build(state, 'barracks', 5, 10, 30);
    expect(toEdge(bot, barracks)).toBeGreaterThan(searchRange);
    runTicks(state, A_WHILE);
    expect(bot).toMatchObject({ x: 5.5, y: 5.5, order: null });
    expect(tank.health).toBe(FULL_TANK - 30);
  });

  it('starts with the nearest, and goes on to the next', () => {
    const state = openGround();
    const far = add(state, 'mainTank', 2.5, 5.5, 20);
    const bot = add(state, 'repairBot', 5.5, 5.5);
    const near = add(state, 'mainTank', 7.7, 5.5, 20);
    runUntil(state, () => near.health === FULL_TANK, 200);
    expect(far.health).toBe(FULL_TANK - 20);
    runUntil(state, () => far.health === FULL_TANK, 300);
    runUntilStill(state, A_WHILE);
    expect(between(bot, { x: 5.5, y: 5.5 })).toBeLessThan(0.05);
  });

  it('does not wander off from its place from one repair to the next', () => {
    const state = openGround();
    const home = { x: 5.5, y: 5.5 };
    const bot = add(state, 'repairBot', home.x, home.y);
    // Within 4 tiles of where it repairs the first, but not of its place.
    const first = add(state, 'mainTank', 9.5, 5.5, 20);
    const second = add(state, 'mainTank', 12.5, 5.5, 20);
    runUntil(state, () => first.health === FULL_TANK, 300);
    runTicks(state, A_WHILE);
    expect(second.health).toBe(FULL_TANK - 20);
    expect(between(bot, home)).toBeLessThan(0.05);
  });

  it('lets a vehicle go that drives away, and goes back', () => {
    const state = openGround();
    const home = { x: 5.5, y: 5.5 };
    const bot = add(state, 'repairBot', home.x, home.y);
    const tank = add(state, 'mainTank', 8.5, 5.5, 200);
    runUntil(state, () => tank.health > FULL_TANK - 200, 100);
    tick(state, [move(20.5, 5.5, tank)]);
    let farthest = 0;
    for (let i = 0; i < 2 * A_WHILE; i++) {
      tick(state);
      farthest = Math.max(farthest, between(bot, home));
    }
    expect(farthest).toBeLessThan(searchRange + 1);
    expect(tank.health).toBeLessThan(FULL_TANK);
    expect(between(bot, home)).toBeLessThan(0.05);
  });

  it.each(['is repaired by another bot', 'is destroyed'])(
    'stays in its place when the target %s before it has set off',
    (end) => {
      const state = openGround();
      const home = { x: 8.5, y: 5.5 };
      const bot = add(state, 'repairBot', home.x, home.y);
      // It has to turn round first.
      bot.hullAngle = Math.PI;
      const tank = add(state, 'mainTank', 11.9, 5.5, 100);
      runUntil(state, () => bot.travel !== null, 20);
      expect(between(bot, home)).toBeLessThan(0.05);
      tank.health = end === 'is destroyed' ? 0 : FULL_TANK;
      let farthest = 0;
      for (let i = 0; i < A_WHILE; i++) {
        tick(state);
        farthest = Math.max(farthest, between(bot, home));
      }
      expect(farthest).toBeLessThan(0.05);
      expect(bot).toMatchObject({ order: null, travel: null });
      expect(bot.workHome).toBeUndefined();
    },
  );

  it('takes the work up again after a stop beside something that is still damaged', () => {
    const state = openGround();
    const bot = add(state, 'repairBot', 5.5, 5.5);
    const tank = add(state, 'mainTank', 9.5, 5.5, 60);
    runUntil(state, () => tank.health > FULL_TANK - 60, 200);
    const place = { x: bot.x, y: bot.y };
    tick(state, [stop(bot)]);
    runUntil(state, () => tank.health === FULL_TANK, 300);
    runTicks(state, A_WHILE);
    // The stop made this its place, and not where it came from.
    expect(between(bot, place)).toBeLessThan(0.05);
  });

  it('stays where it is when it has no short way to what is damaged', () => {
    const state = missionOn(
      'B.......#...............',
      ...Array<string>(12).fill('........#...............'),
      '........................',
    );
    const bot = add(state, 'repairBot', 6.5, 2.5);
    // Two tiles away, but behind a long rock.
    const tank = add(state, 'mainTank', 10.5, 2.5, 30);
    let farthest = 0;
    for (let i = 0; i < 2 * A_WHILE; i++) {
      tick(state);
      farthest = Math.max(farthest, between(bot, { x: 6.5, y: 2.5 }));
    }
    expect(farthest).toBe(0);
    expect(tank.health).toBe(FULL_TANK - 30);
  });

  it('takes work that it can get to before nearer work that it can not', () => {
    const state = missionOn(
      'B.......#...............',
      ...Array<string>(13).fill('........#...............'),
    );
    add(state, 'repairBot', 6.5, 5.5);
    add(state, 'mainTank', 9.6, 5.5, 30);
    const reachable = add(state, 'mainTank', 3.2, 5.5, 30);
    runUntil(state, () => reachable.health === FULL_TANK, 300);
  });

  it('has its place where it last stopped after an order', () => {
    const state = openGround();
    const bot = add(state, 'repairBot', 2.5, 5.5);
    const tank = add(state, 'mainTank', 12.5, 5.5, 10);
    tick(state, [repair(tank.id, bot)]);
    runUntil(state, () => tank.health === FULL_TANK);
    runUntilStill(state, A_WHILE);
    const place = { x: bot.x, y: bot.y };
    expect(toEdge(bot, tank)).toBeLessThanOrEqual(reach);
    const other = add(state, 'mainTank', place.x, place.y + 4, 10);
    runUntil(state, () => other.health === FULL_TANK, 200);
    runUntilStill(state, A_WHILE);
    expect(between(bot, place)).toBeLessThan(0.05);
  });

  it.each(['on its way there', 'while it repairs', 'on its way back'])(
    'obeys an order at once %s, and does not go back to the old place',
    (when) => {
      for (const command of ['move', 'stop'] as const) {
        const state = openGround();
        const bot = add(state, 'repairBot', 5.5, 5.5);
        const tank = add(state, 'mainTank', 9.5, 5.5, 20);
        const isWorking = () => tank.health > FULL_TANK - 20;
        if (when === 'on its way there') runUntil(state, () => bot.x > 6, 100);
        else if (when === 'while it repairs') runUntil(state, isWorking, 200);
        else {
          runUntil(state, () => tank.health === FULL_TANK, 300);
          runUntil(state, () => bot.x < 7.5, 100);
        }
        if (command === 'move') {
          tick(state, [move(9.5, 12.5, bot)]);
          expect(bot.order).toMatchObject({ type: 'move' });
          runTicks(state, A_WHILE);
          expect(between(bot, { x: 9.5, y: 12.5 })).toBeLessThan(0.05);
        } else {
          tank.health = FULL_TANK;
          const { x, y } = bot;
          tick(state, [stop(bot)]);
          runTicks(state, A_WHILE);
          expect(between(bot, { x, y })).toBeLessThan(0.2);
        }
      }
    },
  );

  it('does not stop for work on the way it was sent, by an order or out of the factory', () => {
    const state = openGround();
    const tank = add(state, 'mainTank', 8.5, 6.5, 30);
    const ordered = add(state, 'repairBot', 2.5, 4.5);
    const made = add(state, 'repairBot', 2.5, 8.5);
    startTravel(made, 20.5, 8.5);
    tick(state, [move(20.5, 4.5, ordered)]);
    runUntilStill(state, 600);
    expect(tank.health).toBe(FULL_TANK - 30);
    expect(ordered).toMatchObject({ x: 20.5, y: 4.5 });
    expect(made).toMatchObject({ x: 20.5, y: 8.5 });
  });

  it('repairs another damaged bot while that one repairs it, without walking in circles', () => {
    const state = openGround();
    const homes = [
      { x: 5.5, y: 5.5 },
      { x: 9, y: 5.5 },
    ];
    const bots = homes.map(({ x, y }, i) => add(state, 'repairBot', x, y, 40 + 10 * i));
    const walked = [0, 0];
    for (let i = 0; i < 2 * A_WHILE; i++) {
      tick(state);
      bots.forEach((bot, j) => {
        walked[j] = (walked[j] ?? 0) + Math.hypot(bot.x - bot.prevX, bot.y - bot.prevY);
      });
    }
    bots.forEach((bot, i) => {
      expect(bot.health).toBe(VALUES.units.repairBot.health);
      expect(between(bot, homes[i] as Point)).toBeLessThan(0.1);
      // At most to the other and back, with a little to spare.
      expect(walked[i]).toBeLessThan(2 * 3.5 + 1);
    });
  });
});

describe('repairs in the order of a tick', () => {
  it('do not save a vehicle that a shot destroys in the same tick', () => {
    const state = openGround();
    const harvester = add(state, 'harvester', 10.5, 5.5);
    harvester.health = 30;
    const bot = add(state, 'repairBot', 9, 5.5);
    // Nearer to the harvester than to the bot, and one shot does 30.
    add(state, 'mainTank', 13.5, 5.5, 0, 'red');
    tick(state, [repair(harvester.id, bot)]);
    expect(harvester.health).toBe(0);
    expect(state.units).not.toContain(harvester);
  });

  it('do not save a building that a shot destroys in the same tick', () => {
    const state = openGround();
    const barracks = build(state, 'barracks', 10, 5);
    barracks.health = 30;
    const bot = add(state, 'repairBot', 9.3, 5.5);
    const enemy = add(state, 'mainTank', 16.5, 5.5, 0, 'red');
    enemy.order = { type: 'attack', targetId: barracks.id, remembered: null, chase: null };
    tick(state, [repair(barracks.id, bot)]);
    expect(state.buildings).not.toContain(barracks);
  });

  it('do not save a light vehicle that a flare destroys in the same tick', () => {
    const state = openGround();
    state.flaresHurtUnits = true;
    state.flare = { startTick: 1, endTick: 100, told: true, strength: 'ordinary' };
    const scout = add(state, 'scoutVehicle', 6.5, 5.5);
    scout.health = VALUES.flares.damagePerSecond / TICK_RATE / 2;
    const bot = add(state, 'repairBot', 5.3, 5.5);
    tick(state, [repair(scout.id, bot)]);
    expect(state.units).not.toContain(scout);
  });

  it('are not done by a bot that is destroyed in this tick', () => {
    const state = openGround();
    const harvester = add(state, 'harvester', 10.5, 5.5, 100);
    const bot = add(state, 'repairBot', 9, 5.5);
    bot.health = 1;
    const enemy = add(state, 'mainTank', 9, 9.5, 0, 'red');
    enemy.order = { type: 'attack', targetId: bot.id, remembered: null, chase: null };
    const before = harvester.health;
    tick(state, [repair(harvester.id, bot)]);
    expect(state.units).not.toContain(bot);
    expect(harvester.health).toBe(before);
  });
});

describe('what can be repaired', () => {
  it('is a damaged vehicle or a damaged finished building, and nothing alive and no wreck', () => {
    const state = openGround();
    expect(isRepairable(state, add(state, 'mainTank', 4.5, 5.5, 1))).toBe(true);
    expect(isRepairable(state, add(state, 'repairBot', 4.5, 6.5, 1))).toBe(true);
    expect(isRepairable(state, build(state, 'barracks', 8, 4, 1))).toBe(true);
    expect(isRepairable(state, add(state, 'mainTank', 4.5, 7.5))).toBe(false);
    expect(isRepairable(state, build(state, 'barracks', 12, 4))).toBe(false);
    expect(isRepairable(state, build(state, 'barracks', 16, 4, 1, false))).toBe(false);
    expect(isRepairable(state, add(state, 'rifleInfantry', 4.5, 8.5, 1))).toBe(false);
    for (const type of ['augmentedTrooper', 'tamedBeast', 'chimera'] as const) {
      expect(isRepairable(state, add(state, type, 14.5, 8.5, 1)), type).toBe(false);
    }
    const wreck = add(state, 'mainTank', 4.5, 9.5);
    wreck.health = 0;
    expect(isRepairable(state, wreck)).toBe(false);
  });
});

describe('what a bot is repairing now (AC-UNT-008.6)', () => {
  it('is nothing on the way, the target once within reach, and nothing when done', () => {
    const state = openGround();
    const tank = add(state, 'mainTank', 12.5, 5.5, 5);
    const bot = add(state, 'repairBot', 2.5, 5.5);
    tick(state, [repair(tank.id, bot)]);
    // It has no place to go to yet, but it is not there either.
    expect(repairedBy(state, bot)).toBeUndefined();
    runUntil(state, () => toEdge(bot, tank) <= reach);
    expect(repairedBy(state, bot)).toBe(tank);
    runUntil(state, () => tank.health === FULL_TANK);
    expect(repairedBy(state, bot)).toBeUndefined();
  });

  it('is a building too', () => {
    const state = openGround();
    const barracks = build(state, 'barracks', 8, 4, 100);
    const bot = add(state, 'repairBot', 7.3, 5.5);
    tick(state, [repair(barracks.id, bot)]);
    expect(repairedBy(state, bot)).toBe(barracks);
  });

  it.each(['mobileCamp', 'harvester'] as const)(
    'is a %s all the time that the bot keeps up with it, so that what shows it does not blink',
    (type) => {
      const state = openGround();
      const vehicle = add(state, type, 4.5, 5.5, 100);
      const bot = add(state, 'repairBot', 2.9, 5.5);
      startTravel(vehicle, 20.5, 5.5);
      tick(state, [repair(vehicle.id, bot)]);
      runUntil(state, () => toEdge(bot, vehicle) <= reach);
      let away = 0;
      for (let i = 0; i < 5 * TICK_RATE; i++) {
        runTicks(state, 1);
        if (toEdge(bot, vehicle) > reach) away++;
        expect(repairedBy(state, bot)).toBe(vehicle);
      }
      // It did have to catch up.
      expect(away).toBeGreaterThan(0);
    },
  );

  it('is nothing for a bot that is destroyed, has another order or is no bot', () => {
    const state = openGround();
    const tank = add(state, 'mainTank', 6.5, 5.5, 100);
    const bot = add(state, 'repairBot', 5.3, 5.5);
    const other = add(state, 'scoutVehicle', 7.7, 5.5);
    tick(state, [repair(tank.id, bot)]);
    expect(repairedBy(state, other)).toBeUndefined();
    bot.health = 0;
    expect(repairedBy(state, bot)).toBeUndefined();
    bot.health = 1;
    tick(state, [stop(bot)]);
    expect(repairedBy(state, bot)).toBeUndefined();
  });
});
