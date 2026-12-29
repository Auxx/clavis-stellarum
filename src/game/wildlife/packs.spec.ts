import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import type { Command } from '../commands';
import { FACTIONS } from '../faction';
import { type MissionState, tick } from '../mission';
import { createRandom, nextFloat } from '../random';
import { coveredMissionOn, isOnFreeTile, missionOn } from '../testing/units';
import { runTicks } from '../testing/run-ticks';
import { createUnit, startTravel, type Unit } from '../units/unit';
import { UNIT_TYPES, type UnitType, VALUES } from '../values';
import { canSee } from '../vision';
import { type Pack, restPack, sendPack } from './packs';

const NEST = { x: 4, y: 10 };
const WIDTH = 50;

/** 50 by 21 tiles of open ground with a nest on the left. */
const OPEN = Array.from({ length: 21 }, (_, y) =>
  Array.from({ length: WIDTH }, (_, x) => {
    if (x === NEST.x && y === NEST.y) return 'n';
    if (x === 0 && y === 0) return 'B';
    return x === WIDTH - 1 && y === 20 ? 'R' : '.';
  }).join(''),
);

const nippersOf = (state: MissionState, { unitIds }: Pack): Unit[] =>
  state.units.filter(({ id }) => unitIds.includes(id));

/** How far apart the two nippers are that are farthest from each other. */
function spreadOf(units: readonly Unit[]): number {
  return Math.max(...units.flatMap((a) => units.map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
}

/** Runs ticks until something is so, and returns how many it took. */
function runUntil(state: MissionState, isSo: () => boolean, seconds: number): number {
  for (let ticks = 0; ticks < secondsToTicks(seconds); ticks++) {
    if (isSo()) return ticks;
    tick(state);
  }
  throw new Error(`it isn't so after ${seconds} seconds`);
}

/** Keeps a unit from falling, so that a test can go on watching. */
const makeTough = (unit: Unit) => {
  unit.health = 1e6;
  return unit;
};

describe('wildlife as a side (REQ-WLD-001)', () => {
  it.each(FACTIONS)('fights with %s both ways (AC-WLD-001.1)', (faction) => {
    const state = missionOn(...OPEN);
    const squad = createUnit(state, 'rifleInfantry', faction, 20, 10);
    const nipper = createUnit(state, 'nipper', 'wildlife', 20.8, 10);
    tick(state);
    expect(squad.targetId).toBe(nipper.id);
    expect(nipper.targetId).toBe(squad.id);
    expect(squad.health).toBeLessThan(VALUES.units.rifleInfantry.health);
    expect(nipper.health).toBeLessThan(VALUES.units.nipper.health);
  });

  it('has animals never attack each other (AC-WLD-001.1)', () => {
    const state = missionOn(...OPEN);
    sendPack(state, NEST, 6);
    sendPack(state, NEST, 6);
    runTicks(state, secondsToTicks(10));
    expect(state.units).toHaveLength(12);
    expect(state.units.every(({ health }) => health === VALUES.units.nipper.health)).toBe(true);
    expect(state.units.every(({ targetId }) => targetId === null)).toBe(true);
  });

  it('lets no command of a player reach an animal (AC-WLD-001.2)', () => {
    const state = missionOn(...OPEN);
    const nipper = createUnit(state, 'nipper', 'wildlife', 20.5, 10.5);
    const enemy = createUnit(state, 'mobileCamp', 'red', 40.5, 10.5);
    const before = { ...nipper, hold: { ...nipper.hold } };
    const unitIds = [nipper.id];
    for (const faction of FACTIONS) {
      const commands: Command[] = [
        { type: 'move', faction, unitIds, x: 30, y: 10 },
        { type: 'attack', faction, unitIds, targetId: enemy.id },
        { type: 'gather', faction, unitIds, x: 30, y: 10 },
        { type: 'stop', faction, unitIds },
        { type: 'deploy', faction, unitIds },
      ];
      tick(state, commands);
      expect(nipper).toEqual(before);
    }
  });

  it('sees by the same rules as units, and is seen by them (AC-WLD-001.2)', () => {
    const state = coveredMissionOn(...OPEN);
    const nipper = createUnit(state, 'nipper', 'wildlife', 20.5, 10.5);
    const near = createUnit(state, 'harvester', 'blue', 20.5 + VALUES.units.nipper.vision, 10.5);
    const far = createUnit(state, 'harvester', 'blue', near.x + 1, 10.5);
    tick(state);
    expect(canSee(state, 'wildlife', near)).toBe(true);
    expect(canSee(state, 'wildlife', far)).toBe(false);
    // A harvester sees less far than a nipper.
    expect(canSee(state, 'blue', nipper)).toBe(false);
  });
});

describe('sendPack (AC-WLD-002.1, REQ-WLD-004)', () => {
  it.each([4, 5, 6])('has %i nippers appear at the nest, side by side', (size) => {
    const state = missionOn(...OPEN);
    const pack = sendPack(state, NEST, size);
    const nippers = nippersOf(state, pack);
    expect(nippers).toHaveLength(size);
    for (const [i, nipper] of nippers.entries()) {
      expect(nipper).toMatchObject({ type: 'nipper', faction: 'wildlife' });
      expect(Math.hypot(nipper.x - NEST.x - 0.5, nipper.y - NEST.y - 0.5)).toBeLessThan(1.5);
      for (const other of nippers.slice(i + 1)) {
        expect(Math.hypot(nipper.x - other.x, nipper.y - other.y)).toBeGreaterThanOrEqual(0.6);
      }
    }
  });

  it('keeps them on free ground they can leave, in a nest between rocks', () => {
    const state = missionOn(
      '#########',
      '#..#..#.#',
      '####n####',
      '#..#.#..#',
      '#..#.#..#',
      '#..#....#',
      '#B.######',
      '#########',
    );
    const pack = sendPack(state, { x: 4, y: 2 }, 6);
    expect(nippersOf(state, pack)).toHaveLength(6);
    const blue = makeTough(createUnit(state, 'harvester', 'blue', 7.5, 5.5));
    tick(state);
    for (const nipper of nippersOf(state, pack)) expect(isOnFreeTile(state, nipper)).toBe(true);
    runUntil(state, () => blue.health < 1e6, 10);
  });

  it('throws for a place without a nest, and for a size no pack has', () => {
    const state = missionOn(...OPEN);
    expect(() => sendPack(state, { x: 5, y: 10 }, 4)).toThrow(/no nest at 5, 10/);
    for (const size of [0, 3, 7, 4.5]) expect(() => sendPack(state, NEST, size)).toThrow(/4 to 6/);
    expect(state.units).toEqual([]);
    expect(state.packs).toEqual([]);
  });

  it('lets units walk over a nest (AC-WLD-004.1)', () => {
    const state = missionOn('B.n....', '#######', '......R');
    const squad = createUnit(state, 'rifleInfantry', 'blue', 0.5, 0.5);
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [squad.id], x: 6.5, y: 0.5 }]);
    runUntil(state, () => squad.travel === null, 10);
    expect(squad.x).toBeCloseTo(6.5);
  });

  it('keeps the state plain data that can be copied and repeated (A-1.13, A-1.14)', () => {
    const state = missionOn(...OPEN);
    createUnit(state, 'rifleInfantry', 'blue', 20, 10);
    sendPack(state, NEST, 5);
    runTicks(state, 40);
    const copy = JSON.parse(JSON.stringify(state)) as MissionState;
    expect(copy).toEqual(state);
    runTicks(state, 200);
    runTicks(copy, 200);
    expect(copy).toEqual(state);
  });
});

describe('the way of a pack (AC-WLD-002.1, 002.2)', () => {
  it('leads to the target it was given, past a nearer unit', () => {
    const state = missionOn(...OPEN);
    const near = makeTough(createUnit(state, 'harvester', 'blue', 12, 3));
    const target = makeTough(createUnit(state, 'harvester', 'blue', 30, 10));
    const pack = sendPack(state, NEST, 4, target.id);
    runUntil(state, () => nippersOf(state, pack).every((n) => n.targetId === target.id), 20);
    expect(near.health).toBe(1e6);
  });

  it('leads to the nearest unit without a target, of whichever faction', () => {
    const state = missionOn(...OPEN);
    const near = makeTough(createUnit(state, 'harvester', 'red', 12, 3));
    const far = makeTough(createUnit(state, 'harvester', 'blue', 30, 10));
    const pack = sendPack(state, NEST, 4);
    expect(pack.targetId).toBe(near.id);
    runUntil(state, () => near.health < 1e6, 20);
    expect(far.health).toBe(1e6);
  });

  it('leads to a target that it can not see yet', () => {
    const state = coveredMissionOn(...OPEN);
    const target = makeTough(createUnit(state, 'harvester', 'blue', 30, 10));
    sendPack(state, NEST, 4, target.id);
    tick(state);
    expect(canSee(state, 'wildlife', target)).toBe(false);
    runUntil(state, () => target.health < 1e6, 20);
  });

  it('leads to a building, which they bite', () => {
    const state = coveredMissionOn(...OPEN);
    const plant = placeBuilding(state, 'fuelPlant', 'blue', 30, 9, { finished: true });
    const pack = sendPack(state, NEST, 4, plant.id);
    runUntil(state, () => nippersOf(state, pack).every((n) => n.targetId === plant.id), 25);
    expect(plant.health).toBeLessThan(VALUES.buildings.fuelPlant.health);
  });

  it('goes past a building that it does not want', () => {
    const state = missionOn(...OPEN);
    const passed = placeBuilding(state, 'fuelPlant', 'blue', 15, 11, { finished: true });
    const target = makeTough(createUnit(state, 'harvester', 'blue', 30, 10.5));
    sendPack(state, NEST, 6, target.id);
    runUntil(state, () => target.health < 1e6, 20);
    expect(passed.health).toBe(VALUES.buildings.fuelPlant.health);
  });

  it('leads on to the nearest unit when the target is gone', () => {
    const state = missionOn(...OPEN);
    const target = createUnit(state, 'harvester', 'blue', 20, 10);
    const next = makeTough(createUnit(state, 'harvester', 'red', 26, 14));
    const other = makeTough(createUnit(state, 'harvester', 'blue', 40, 3));
    const pack = sendPack(state, NEST, 4, target.id);
    runUntil(state, () => target.health < VALUES.units.harvester.health, 20);
    target.health = 1;
    runUntil(state, () => next.health < 1e6, 20);
    expect(state.units).not.toContain(target);
    expect(pack.targetId).toBe(next.id);
    expect(other.health).toBe(1e6);
  });

  it('ends where it is when nobody is left, and goes on when somebody comes', () => {
    const state = missionOn(...OPEN);
    const target = createUnit(state, 'harvester', 'blue', 20, 10);
    const pack = sendPack(state, NEST, 4);
    runTicks(state, 60);
    target.health = 0;
    runTicks(state, 60);
    expect(pack.targetId).toBeNull();
    for (const nipper of nippersOf(state, pack)) {
      expect(nipper).toMatchObject({ order: null, travel: null });
    }
    const late = makeTough(createUnit(state, 'harvester', 'red', 24, 10));
    runUntil(state, () => late.health < 1e6, 20);
  });

  it('is forgotten once its last nipper is gone', () => {
    const state = missionOn(...OPEN);
    const pack = sendPack(state, NEST, 4);
    for (const nipper of nippersOf(state, pack)) nipper.health = 0;
    tick(state);
    expect(state.packs).toEqual([]);
    tick(state);
    expect(state.units).toEqual([]);
  });
});

describe('a way that a pack is given (AC-ENC-003.8)', () => {
  const FIRST = { x: 14.5, y: 3.5 };
  const SECOND = { x: 26.5, y: 17.5 };
  const VIA = [FIRST, SECOND];
  const REACHED = VALUES.packs.reached;

  /** The least distance from the pack to a place. */
  const awayFrom = (state: MissionState, pack: Pack, { x, y }: { x: number; y: number }) =>
    Math.min(...nippersOf(state, pack).map((n) => Math.hypot(n.x - x, n.y - y)));

  function sent(size = 6) {
    const state = missionOn(...OPEN);
    const target = makeTough(createUnit(state, 'harvester', 'blue', 44, 4));
    const pack = sendPack(state, NEST, size, target.id, null, { via: VIA });
    return { state, target, pack };
  }

  it.each([4, 6])('leads a pack of %i through its places in order, together', (size) => {
    const { state, target, pack } = sent(size);
    let widest = 0;
    const until = (isSo: () => boolean) =>
      runUntil(
        state,
        () => {
          widest = Math.max(widest, spreadOf(nippersOf(state, pack)));
          return isSo();
        },
        30,
      );
    until(() => {
      expect(awayFrom(state, pack, SECOND)).toBeGreaterThan(REACHED);
      return awayFrom(state, pack, FIRST) <= REACHED;
    });
    until(() => {
      expect(target.health).toBe(1e6);
      return awayFrom(state, pack, SECOND) <= REACHED;
    });
    until(() => target.health < 1e6);
    expect(widest).toBeLessThan(VALUES.packs.spread + 1);
  });

  it('has the first wait for the last on it, also when the target is the other way', () => {
    const state = missionOn(...OPEN);
    const target = makeTough(createUnit(state, 'harvester', 'blue', 2.5, 18.5));
    const via = [{ x: 44.5, y: 10.5 }];
    const pack = sendPack(state, NEST, 5, target.id, null, { via });
    runTicks(state, secondsToTicks(5));
    const [straggler, ...others] = nippersOf(state, pack) as [Unit, ...Unit[]];
    straggler.x -= 8;
    straggler.prevX = straggler.x;
    if (straggler.travel) startTravel(straggler, straggler.travel.x, straggler.travel.y);
    const front = Math.max(...others.map(({ x }) => x));
    runTicks(state, secondsToTicks(1));
    expect(Math.max(...others.map(({ x }) => x))).toBeLessThan(front + 1);
  });

  it('has all of them turn on a unit that only one of them meets on it', () => {
    const state = missionOn(...OPEN);
    const target = makeTough(createUnit(state, 'harvester', 'blue', 44, 4));
    // Beside the way, where not all of them touch it.
    const met = makeTough(createUnit(state, 'harvester', 'red', 15, 11.5));
    const via = [{ x: 40.5, y: 10.5 }];
    const pack = sendPack(state, NEST, 6, target.id, null, { via });
    runUntil(state, () => met.health < 1e6, 20);
    runTicks(state, secondsToTicks(8));
    for (const nipper of nippersOf(state, pack)) expect(nipper.targetId).toBe(met.id);
  });

  it('waits while there is nobody to go for, and is gone on with when somebody comes', () => {
    const { state, target, pack } = sent();
    runTicks(state, 20);
    target.health = 0;
    runTicks(state, 60);
    for (const nipper of nippersOf(state, pack)) {
      expect(nipper).toMatchObject({ order: null, travel: null });
    }
    const late = makeTough(createUnit(state, 'harvester', 'blue', 44, 4));
    runUntil(state, () => awayFrom(state, pack, FIRST) <= REACHED, 20);
    runUntil(state, () => awayFrom(state, pack, SECOND) <= REACHED, 30);
    runUntil(state, () => late.health < 1e6, 30);
  });

  it('has them look along it when they appear', () => {
    const { state, pack } = sent();
    for (const { hullAngle, x, y } of nippersOf(state, pack)) {
      expect(hullAngle).toBeCloseTo(Math.atan2(FIRST.y - y, FIRST.x - x));
    }
  });

  it('is not used up for the next pack, and stays plain data', () => {
    const { state, target } = sent();
    runTicks(state, 40);
    const copy = JSON.parse(JSON.stringify(state)) as MissionState;
    expect(copy).toEqual(state);
    runUntil(state, () => target.health < 1e6, 40);
    expect(VIA).toEqual([FIRST, SECOND]);
    runTicks(copy, state.tick - copy.tick);
    expect(copy).toEqual(state);
  });

  it('is left for an attacker, and gone on with from there', () => {
    const { state, target, pack } = sent();
    runUntil(state, () => awayFrom(state, pack, FIRST) <= REACHED, 20);
    for (const nipper of nippersOf(state, pack)) makeTough(nipper);
    // Out of the way, so that they only turn on it because it fires.
    const squad = createUnit(state, 'rocketInfantry', 'red', 23, 6);
    runUntil(state, () => pack.attacker?.id === squad.id, 10);
    runUntil(state, () => !state.units.includes(squad), 20);
    expect(target.health).toBe(1e6);
    const before = awayFrom(state, pack, FIRST);
    runUntil(
      state,
      () => {
        // They don't go back to a place where they have been.
        expect(awayFrom(state, pack, FIRST)).toBeGreaterThan(before - 1);
        expect(target.health).toBe(1e6);
        return awayFrom(state, pack, SECOND) <= REACHED;
      },
      30,
    );
    runUntil(state, () => target.health < 1e6, 30);
  });

  it('has them bite a unit that is in the way, and then go on', () => {
    const { state, target, pack } = sent();
    const blocker = createUnit(state, 'mobileCamp', 'blue', 9.5, 7);
    blocker.health = 30;
    runUntil(state, () => !state.units.includes(blocker), 20);
    runUntil(state, () => awayFrom(state, pack, SECOND) <= REACHED, 30);
    expect(target.health).toBe(1e6);
    runUntil(state, () => target.health < 1e6, 30);
  });

  it('goes on past a place that has been built on', () => {
    const { state, target, pack } = sent();
    // Its middle is on the place, and its edges are farther away than the pack has to come.
    placeBuilding(state, 'campCentre', 'blue', 13, 2, { finished: true });
    runUntil(state, () => awayFrom(state, pack, SECOND) <= REACHED, 30);
    runUntil(state, () => target.health < 1e6, 30);
  });

  it('goes on past a place that nobody can get to', () => {
    const rows = OPEN.map((row, y) =>
      y >= 1 && y <= 6 ? `${row.slice(0, 12)}######${row.slice(18)}` : row,
    );
    const state = missionOn(...rows);
    const target = makeTough(createUnit(state, 'harvester', 'blue', 44, 4));
    const pack = sendPack(state, NEST, 6, target.id, null, { via: VIA });
    runUntil(state, () => awayFrom(state, pack, SECOND) <= REACHED, 40);
    runUntil(state, () => target.health < 1e6, 30);
  });

  it('goes on when the last of a pack already stands as near to such a place as it can get', () => {
    const rows = OPEN.map((row, y) =>
      y >= 1 && y <= 6 ? `${row.slice(0, 12)}######${row.slice(18)}` : row,
    );
    const state = missionOn(...rows);
    const target = makeTough(createUnit(state, 'harvester', 'blue', 44, 4));
    const pack = sendPack(state, NEST, 4, target.id, null, { via: VIA });
    const [last, ...others] = nippersOf(state, pack) as [Unit, ...Unit[]];
    for (const other of others) other.health = 0;
    const [x, y] = [11.5, 3.5];
    Object.assign(last, { x, y, prevX: x, prevY: y, hold: { x, y } });
    runUntil(state, () => awayFrom(state, pack, SECOND) <= REACHED, 20);
    runUntil(state, () => target.health < 1e6, 30);
  });

  it('is gone on with when the target falls', () => {
    const { state, target, pack } = sent();
    const next = makeTough(createUnit(state, 'harvester', 'blue', 44, 16));
    runTicks(state, 20);
    target.health = 0;
    runUntil(state, () => awayFrom(state, pack, FIRST) <= REACHED, 20);
    expect(pack.targetId).toBe(next.id);
    runUntil(state, () => awayFrom(state, pack, SECOND) <= REACHED, 30);
    runUntil(state, () => next.health < 1e6, 30);
  });
});

describe('staying together (AC-WLD-002.1)', () => {
  /** A pack on its way to a far harvester, with one of them put back by some tiles. */
  function withStraggler(back: number) {
    const state = missionOn(...OPEN);
    const target = makeTough(createUnit(state, 'harvester', 'blue', 45, 10));
    const pack = sendPack(state, NEST, 5, target.id);
    runTicks(state, secondsToTicks(5));
    const [straggler, ...others] = nippersOf(state, pack) as [Unit, ...Unit[]];
    straggler.x -= back;
    straggler.prevX = straggler.x;
    if (straggler.travel) startTravel(straggler, straggler.travel.x, straggler.travel.y);
    return { state, target, pack, straggler, others };
  }

  it('keeps an undisturbed pack together all the way', () => {
    const state = missionOn(...OPEN);
    const target = makeTough(createUnit(state, 'harvester', 'blue', 45, 10));
    const pack = sendPack(state, NEST, 6, target.id);
    let widest = 0;
    runUntil(
      state,
      () => {
        widest = Math.max(widest, spreadOf(nippersOf(state, pack)));
        return target.health < 1e6;
      },
      30,
    );
    expect(widest).toBeLessThan(VALUES.packs.spread + 1);
  });

  it('has the first wait for the last, and then attack together', () => {
    const { state, target, pack, others } = withStraggler(8);
    const front = Math.max(...others.map(({ x }) => x));
    runTicks(state, secondsToTicks(1));
    // At full speed they would be 2.6 tiles on.
    expect(Math.max(...others.map(({ x }) => x))).toBeLessThan(front + 1);
    runUntil(state, () => target.health < 1e6, 30);
    expect(spreadOf(nippersOf(state, pack))).toBeLessThan(VALUES.packs.spread + 1);
  });

  it('goes on without one that is stuck, after a while', () => {
    const { state, target, straggler } = withStraggler(8);
    const hold = { x: straggler.x, y: straggler.y };
    const start = state.tick;
    runUntil(
      state,
      () => {
        Object.assign(straggler, hold);
        return target.health < 1e6;
      },
      40,
    );
    expect(state.tick - start).toBeGreaterThan(secondsToTicks(VALUES.packs.patience));
  });

  it('has nobody wait once they attack', () => {
    const { state, target, straggler, others } = withStraggler(8);
    for (const nipper of others) Object.assign(nipper, { x: target.x - 0.8, y: target.y });
    Object.assign(straggler, { x: 20, y: 10 });
    tick(state);
    tick(state);
    expect([straggler, ...others].some(({ travel }) => travel?.paused)).toBe(false);
  });
});

describe('what a pack stops for (AC-WLD-002.2)', () => {
  it('bites a unit in its way, and then goes on to its target', () => {
    const state = missionOn(...OPEN);
    const target = makeTough(createUnit(state, 'harvester', 'blue', 30, 10.5));
    const blocker = createUnit(state, 'mobileCamp', 'blue', 15, 10.5);
    blocker.health = 30;
    sendPack(state, NEST, 4, target.id);
    runUntil(state, () => !state.units.includes(blocker), 20);
    expect(target.health).toBe(1e6);
    runUntil(state, () => target.health < 1e6, 20);
  });

  it('turns on somebody who fires at it from afar, and then goes on to its target', () => {
    const state = coveredMissionOn(...OPEN);
    const target = makeTough(createUnit(state, 'harvester', 'blue', 40, 10));
    const squad = createUnit(state, 'rocketInfantry', 'red', 15, 14.5);
    const pack = sendPack(state, NEST, 6, target.id);
    runUntil(state, () => !state.units.includes(squad), 30);
    expect(target.health).toBe(1e6);
    expect(pack.targetId).toBe(target.id);
    expect(nippersOf(state, pack).length).toBeGreaterThan(0);
    runUntil(state, () => target.health < 1e6, 30);
  });

  it('notices somebody whose shots kill at once', () => {
    const state = missionOn(...OPEN);
    const target = makeTough(createUnit(state, 'harvester', 'blue', 40, 10));
    const pack = sendPack(state, NEST, 6, target.id);
    for (const nipper of nippersOf(state, pack)) nipper.health = 10;
    const tank = createUnit(state, 'mainTank', 'red', 10, 10);
    runUntil(state, () => pack.unitIds.length < 6, 10);
    expect(pack.attacker).toEqual({ id: tank.id, tick: state.tick });
  });

  it('stays together when only one of it meets somebody on the way', () => {
    const state = missionOn(...OPEN);
    const target = makeTough(createUnit(state, 'harvester', 'blue', 40, 10));
    // Beside the way, where not all of them touch it.
    const met = makeTough(createUnit(state, 'harvester', 'red', 15, 11.5));
    const pack = sendPack(state, NEST, 6, target.id);
    runUntil(state, () => met.health < 1e6, 20);
    runTicks(state, secondsToTicks(8));
    expect(spreadOf(nippersOf(state, pack))).toBeLessThan(VALUES.packs.spread + 1);
    expect(target.health).toBe(1e6);
    met.health = 0;
    runUntil(state, () => target.health < 1e6, 30);
    expect(spreadOf(nippersOf(state, pack))).toBeLessThan(VALUES.packs.spread + 1);
  });

  it('leaves a harvester that it bites for a squad that fires at it', () => {
    const state = missionOn(...OPEN);
    const target = makeTough(createUnit(state, 'harvester', 'blue', 20, 10));
    const pack = sendPack(state, NEST, 6, target.id);
    runUntil(state, () => nippersOf(state, pack).every((n) => n.targetId === target.id), 20);
    const squad = createUnit(state, 'rifleInfantry', 'blue', 24, 10);
    const full = squad.health;
    runUntil(state, () => squad.health < full, 5);
    runUntil(state, () => !state.units.includes(squad), 20);
    const left = target.health;
    runUntil(state, () => target.health < left, 10);
  });

  it('turns on a gun turret that fires at it', () => {
    const state = coveredMissionOn(...OPEN);
    const target = makeTough(createUnit(state, 'harvester', 'blue', 40, 10));
    placeBuilding(state, 'fuelPlant', 'blue', 20, 16, { finished: true });
    const turret = placeBuilding(state, 'gunTurret', 'blue', 16, 13, { finished: true });
    const pack = sendPack(state, NEST, 6, target.id);
    for (const nipper of nippersOf(state, pack)) makeTough(nipper);
    runUntil(state, () => turret.health < VALUES.buildings.gunTurret.health, 20);
    runUntil(state, () => target.health < 1e6, 60);
    expect(state.buildings).not.toContain(turret);
  });

  it('forgets somebody who fired at it and got away', () => {
    const state = missionOn(...OPEN);
    const target = makeTough(createUnit(state, 'harvester', 'blue', 40, 10));
    const scout = createUnit(state, 'scoutVehicle', 'blue', 12, 13);
    const pack = sendPack(state, NEST, 6, target.id);
    runUntil(state, () => pack.attacker !== null, 10);
    Object.assign(scout, { x: 48, y: 19, hold: { x: 48, y: 19 } });
    runTicks(state, secondsToTicks(VALUES.packs.grudge) + 2);
    expect(pack.attacker).toBeNull();
    runUntil(state, () => target.health < 1e6, 40);
  });

  // Nor does a pack go for workers (AC-UNT-018.1).
  const CAUGHT = UNIT_TYPES.filter(
    (type) => type !== 'scoutVehicle' && type !== 'tamedBeast' && type !== 'workers',
  );
  it.each(CAUGHT)('catches a %s that runs from it (AC-WLD-002.3)', (type) => {
    const state = missionOn(...OPEN);
    const runner = createUnit(state, type, 'blue', 12, 10);
    const full = runner.health;
    sendPack(state, NEST, 4, runner.id);
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [runner.id], x: 48, y: 10 }]);
    // A bite that a shield carrier's shield stops has caught it too (AC-UNT-017.7).
    const isBitten = () =>
      runner.health < full ||
      (runner.shield !== undefined && runner.shield.strength < VALUES.shields.strength);
    runUntil(state, isBitten, 25);
    expect(runner.travel).not.toBeNull();
  });
});

describe('duels of a pack', () => {
  /**
   * A pack of 4 against squads that stand side by side, at a place that the seed decides.
   * Returns the seconds until one side is gone, and the squads that are left.
   */
  function fight(squads: readonly UnitType[], seed: number) {
    const state = missionOn(...OPEN);
    const random = createRandom(seed);
    const x = 14 + nextFloat(random) * 10;
    const y = 4 + nextFloat(random) * 10;
    squads.forEach((type, i) => createUnit(state, type, 'blue', x, y + i));
    const pack = sendPack(state, NEST, 4);
    const left = () => state.units.filter(({ faction }) => faction === 'blue').length;
    const ticks = runUntil(state, () => pack.unitIds.length === 0 || left() === 0, 60);
    return { ticks, left: left(), won: pack.unitIds.length === 0 };
  }

  const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1);

  it.each(SEEDS)(
    'is won by two squads of rifle infantry without a loss, seed %i (AC-WLD-002.4)',
    (seed) => {
      expect(fight(['rifleInfantry', 'rifleInfantry'], seed)).toMatchObject({ won: true, left: 2 });
    },
  );

  it.each(SEEDS)('is lost by one squad, seed %i (AC-WLD-002.4)', (seed) => {
    expect(fight(['rifleInfantry'], seed)).toMatchObject({ won: false, left: 0 });
  });

  it.each(SEEDS)(
    'is won faster by rifle than by rocket infantry, however many, seed %i (AC-WLD-002.5)',
    (seed) => {
      for (const count of [2, 3, 4, 5]) {
        const squads = (type: UnitType) => fight(Array<UnitType>(count).fill(type), seed);
        const rifles = squads('rifleInfantry');
        const rockets = squads('rocketInfantry');
        expect(rifles.won, `${count} squads`).toBe(true);
        // Two squads of rocket infantry may even lose. The others show how long it takes.
        if (count > 2) expect(rockets.won, `${count} squads`).toBe(true);
        if (rockets.won) expect(rifles.ticks, `${count} squads`).toBeLessThan(rockets.ticks);
      }
    },
  );
});

describe('a pack that hunts one faction', () => {
  it("goes past others for that faction's units, also once its target is gone", () => {
    const state = missionOn(...OPEN);
    createUnit(state, 'harvester', 'red', 12, 3);
    const [far, farther] = [30, 40].map((x) => createUnit(state, 'harvester', 'blue', x, 10));
    const pack = sendPack(state, NEST, 4, null, null, { hunts: 'blue', name: 'hunters' });
    expect(pack).toMatchObject({ targetId: far?.id, name: 'hunters' });
    (far as Unit).health = 0;
    runTicks(state, 2);
    expect(pack.targetId).toBe(farther?.id);
    (farther as Unit).health = 0;
    runTicks(state, 2);
    expect(pack.targetId).toBeNull();
    // Without a faction it takes whoever is nearest.
    expect(state.units.find(({ id }) => id === sendPack(state, NEST, 4).targetId)?.faction).toBe(
      'red',
    );
  });
});

describe('a pack that goes for buildings (AC-WAR-007.5)', () => {
  const RIG = { razes: 'fuelRig', hunts: 'blue' } as const;
  const setUp = () => {
    const state = missionOn(...OPEN);
    const add = (type: 'fuelRig' | 'fuelPlant', x: number, finished = true) =>
      placeBuilding(state, type, 'blue', x, 9, { finished });
    return { state, add };
  };

  it('goes for the nearest one of its type, past nearer buildings, and bites it', () => {
    const { state, add } = setUp();
    add('fuelPlant', 12);
    add('fuelRig', 16, false);
    const far = add('fuelRig', 30);
    const near = add('fuelRig', 24);
    const pack = sendPack(state, NEST, 6, null, null, RIG);
    expect(pack.targetId).toBe(near.id);
    runTicks(state, secondsToTicks(20));
    expect(near.health).toBeLessThan(VALUES.buildings.fuelRig.health);
    expect(far.health).toBe(VALUES.buildings.fuelRig.health);
  });

  it('goes on to the next, then to any building but a wall, and then to units', () => {
    const { state, add } = setUp();
    const [first, second, plant] = [add('fuelRig', 20), add('fuelRig', 30), add('fuelPlant', 12)];
    const wall = placeBuilding(state, 'wall', 'blue', 9, 10, { finished: true });
    const squad = makeTough(createUnit(state, 'mobileCamp', 'blue', 40, 10));
    createUnit(state, 'mobileCamp', 'red', 10, 18).health = 1e6;
    const pack = sendPack(state, NEST, 6, null, null, RIG);
    for (const [gone, next] of [
      [first, second],
      [second, plant],
      [plant, squad],
    ] as const) {
      expect(pack.targetId).toBe(gone.id);
      gone.health = 0;
      runTicks(state, 2);
      expect(pack.targetId).toBe(next.id);
    }
    expect(wall.health).toBe(VALUES.buildings.wall.health);
  });

  it('bites units that are in its way, whoever they belong to', () => {
    const { state, add } = setUp();
    const rig = add('fuelRig', 40);
    const beast = makeTough(createUnit(state, 'tamedBeast', 'green', 20, 10.5));
    const pack = sendPack(state, NEST, 6, null, null, RIG);
    runTicks(state, secondsToTicks(8));
    expect(beast.health).toBeLessThan(1e6);
    expect(pack.targetId).toBe(rig.id);
  });
});

describe('a pack that rests (AC-WAR-007.3)', () => {
  const setUp = () => {
    const state = missionOn(...OPEN);
    const nippers = [20, 21, 22, 23].map((x) =>
      createUnit(state, 'nipper', 'wildlife', x + 0.5, 10.5),
    );
    restPack(state, nippers, { wakesWithin: 6, hunts: 'blue' });
    return { state, nippers };
  };
  const placesOf = (units: readonly Unit[]) => units.map(({ x, y }) => ({ x, y }));

  it('stays until somebody it hunts comes near, and then goes after them', () => {
    const { state, nippers } = setUp();
    const before = placesOf(nippers);
    const camp = makeTough(createUnit(state, 'mobileCamp', 'blue', 30.5, 10.5));
    makeTough(createUnit(state, 'harvester', 'green', 21.5, 14.5));
    runTicks(state, secondsToTicks(3));
    expect(placesOf(nippers)).toEqual(before);
    camp.x = 29;
    runTicks(state, secondsToTicks(6));
    expect(camp.health).toBeLessThan(1e6);
  });

  it('wakes when one of them is hit from afar', () => {
    const { state, nippers } = setUp();
    const [first] = nippers as [Unit];
    first.health = 1e6;
    const gun = makeTough(createUnit(state, 'artillery', 'blue', 34.5, 10.5));
    tick(state, [{ type: 'attack', faction: 'blue', unitIds: [gun.id], targetId: first.id }]);
    runTicks(state, secondsToTicks(8));
    expect(state.packs[0]).not.toHaveProperty('wakesWithin');
    expect(Math.max(...nippers.map(({ x }) => x))).toBeGreaterThan(24);
  });
});
