import { describe, expect, it } from 'vitest';
import { secondsToTicks, TICK_RATE } from '../clock';
import { createMission, type MissionState, tick } from '../mission';
import { distanceToBuilding, placeBuilding } from '../buildings/building';
import { blockRect, freeRect, isBlocked } from '../path/blocked-grid';
import { createRandom, nextInt } from '../random';
import { stopHarvesting } from '../economy/harvesting';
import { TEST_MISSION } from '../scenarios/test-mission';
import { runTicks } from '../testing/run-ticks';
import { deepestOverlap, isOnFreeTile, missionOn, runUntilStill } from '../testing/units';
import { UNIT_TYPES, VALUES } from '../values';
import { orderMove } from './order-move';
import { clearanceOf } from './rock-clearance';
import { createUnit, type Unit } from './unit';
import { TURN_RATE } from './unit-sizes';

/** Overlaps smaller than this can't be seen. */
const TOUCHING = 0.01;

const OPEN = [
  'B...................',
  ...Array<string>(12).fill('....................'),
  '...................R',
];

function distanceTo(unit: Unit, x: number, y: number): number {
  return Math.hypot(unit.x - x, unit.y - y);
}

describe('moving', () => {
  it('covers open ground at the speed from VALUES (AC-UNT-003.1)', () => {
    for (const type of UNIT_TYPES) {
      const state = missionOn(...OPEN);
      const unit = createUnit(state, type, 'blue', 2.5, 5.5);
      orderMove(state, [unit.id], 12.5, 5.5);
      runTicks(state, TICK_RATE);
      expect(unit.x - 2.5, type).toBeCloseTo(VALUES.units[type].speed, 5);
      const ticks = TICK_RATE + runUntilStill(state, 1000);
      expect(Math.abs(ticks - secondsToTicks(10 / VALUES.units[type].speed)), type).toBeLessThan(4);
      expect(unit).toMatchObject({ x: 12.5, y: 5.5, order: null, travel: null });
    }
  });

  it('finds its way to a place behind rocks (AC-UNT-003.1)', () => {
    const state = missionOn('B.........', '....#.....', '....#.....', '..###.....', '....#....R');
    const unit = createUnit(state, 'mainTank', 'blue', 2.5, 2.5);
    orderMove(state, [unit.id], 6.5, 2.5);
    for (let i = 0; i < 300; i++) {
      tick(state);
      expect(isOnFreeTile(state, unit)).toBe(true);
    }
    expect(unit).toMatchObject({ x: 6.5, y: 2.5, order: null });
  });

  it('goes to the nearest place it can reach when the target is walled off (AC-UNT-003.2)', () => {
    const state = missionOn('B....#...', '.....#...', '.....#..R');
    const unit = createUnit(state, 'rifleInfantry', 'blue', 0.5, 1.5);
    orderMove(state, [unit.id], 7.5, 1.5);
    runUntilStill(state, 300);
    expect(distanceTo(unit, 4.5, 1.5)).toBeLessThan(0.2);
  });

  it('stays where it is, with no order left, when it is walled in', () => {
    const state = missionOn('B..###..R', '...#.#...', '...###...');
    const unit = createUnit(state, 'rifleInfantry', 'blue', 4.5, 1.5);
    orderMove(state, [unit.id], 8.5, 1.5);
    runUntilStill(state, 100);
    expect(unit).toMatchObject({ x: 4.5, y: 1.5, order: null });
  });

  it('remembers where the unit was before each move, for blending (A-1.10)', () => {
    const state = missionOn(...OPEN);
    const unit = createUnit(state, 'mainTank', 'blue', 2.5, 5.5);
    orderMove(state, [unit.id], 2.5, 11.5);
    for (let i = 0; i < 40; i++) {
      const { x, y, hullAngle } = unit;
      tick(state);
      expect(unit).toMatchObject({ prevX: x, prevY: y, prevHullAngle: hullAngle });
    }
    expect(unit.y).toBeGreaterThan(unit.prevY);
  });

  it('turns the hull smoothly the shorter way, and the turret with it', () => {
    const state = missionOn(...OPEN);
    const unit = createUnit(state, 'mainTank', 'blue', 10.5, 7.5);
    orderMove(state, [unit.id], 10.5, 1.5);
    let turned = 0;
    for (let i = 0; i < 40; i++) {
      tick(state);
      const step = unit.hullAngle - unit.prevHullAngle;
      expect(step).toBeLessThan(1e-9);
      expect(step).toBeGreaterThan(-0.3);
      if (step < -1e-9) turned++;
    }
    expect(turned).toBeGreaterThan(3);
    // The curve took it a little to the side, so the way there isn't exactly up.
    const direction = Math.atan2(1.5 - unit.y, 10.5 - unit.x);
    expect(direction).toBeCloseTo(-Math.PI / 2, 1);
    expect(unit.hullAngle).toBeCloseTo(direction);
    expect(unit.turretAngle).toBeCloseTo(direction);
  });

  it('gives the same mission every time (A-1.14)', () => {
    const run = () => {
      const state = createMission({ scenario: TEST_MISSION, seed: 7 });
      orderMove(
        state,
        state.units.map(({ id }) => id),
        40.5,
        20.5,
      );
      runTicks(state, 800);
      return state;
    };
    expect(run()).toEqual(run());
  });

  it('reaches random places on the test map without getting stuck (AC-UNT-003.1)', () => {
    const random = createRandom(3);
    for (let round = 0; round < 40; round++) {
      const state = createMission({
        scenario: { ...TEST_MISSION, units: [], buildings: [] },
        seed: 1,
      });
      const place = () => {
        for (;;) {
          const x = nextInt(random, state.map.width);
          const y = nextInt(random, state.map.height);
          if (!isBlocked(state.blocked, x, y)) return { x: x + 0.5, y: y + 0.5 };
        }
      };
      const from = place();
      const to = place();
      const type = UNIT_TYPES[round % UNIT_TYPES.length] as (typeof UNIT_TYPES)[number];
      const unit = createUnit(state, type, 'blue', from.x, from.y);
      stopHarvesting(unit);
      orderMove(state, [unit.id], to.x, to.y);
      runUntilStill(state, 2400);
      expect(distanceTo(unit, to.x, to.y), `round ${round}`).toBeLessThan(0.2);
    }
  });
});

describe('corners', () => {
  it('gets round a corner from anywhere in a tile, and not only from its middle', () => {
    for (const x of [44.1, 44.4, 44.9, 45.1, 45.9, 46.05]) {
      const state = createMission({
        scenario: { ...TEST_MISSION, units: [], buildings: [] },
        seed: 1,
      });
      const unit = createUnit(state, 'mainTank', 'blue', x, 30.6);
      orderMove(state, [unit.id], 42.5, 51.5);
      runUntilStill(state, 600);
      expect(unit, `from ${x}`).toMatchObject({ x: 42.5, y: 51.5 });
    }
  });
});

describe('steering (AC-UNT-003.7)', () => {
  /** How far a unit went across its hull in the last tick, in tiles. */
  function sideways(unit: Unit): number {
    const dx = unit.x - unit.prevX;
    const dy = unit.y - unit.prevY;
    return Math.abs(dy * Math.cos(unit.hullAngle) - dx * Math.sin(unit.hullAngle));
  }

  /** How far a unit went along its hull in the last tick. Below 0 if it went backwards. */
  function ahead(unit: Unit): number {
    const dx = unit.x - unit.prevX;
    const dy = unit.y - unit.prevY;
    return dx * Math.cos(unit.hullAngle) + dy * Math.sin(unit.hullAngle);
  }

  /** Sends a unit to a place, and fails if it slides or backs on the way there. */
  function expectToDrive(state: MissionState, unit: Unit, x: number, y: number, limit = 600) {
    stopHarvesting(unit);
    orderMove(state, [unit.id], x, y);
    let ticks = 0;
    let most = 0;
    while (unit.order) {
      tick(state);
      most = Math.max(most, sideways(unit));
      expect(ahead(unit), `${unit.type} after ${ticks} ticks`).toBeGreaterThan(-1e-6);
      expect(++ticks, `ticks of ${unit.type}`).toBeLessThan(limit);
    }
    expect(most, unit.type).toBeLessThan(0.03);
    expect(distanceTo(unit, x, y), unit.type).toBeLessThan(1e-6);
  }

  it('drives round the corner of a rock without sliding', () => {
    for (const type of UNIT_TYPES) {
      const state = missionOn('B........', '.........', '..####...', '..####...', '........R');
      const unit = createUnit(state, type, 'blue', 1.5, 4.5);
      expectToDrive(state, unit, 7.5, 1.5);
      expectToDrive(state, unit, 1.5, 3.5);
    }
  });

  it('drives round the corners of a building without sliding', () => {
    for (const type of UNIT_TYPES) {
      const state = missionOn(...OPEN);
      placeBuilding(state, 'vehicleFactory', 'blue', 6, 5, { finished: true });
      const unit = createUnit(state, type, 'blue', 5.5, 9.5);
      expectToDrive(state, unit, 10.5, 5.5);
      expectToDrive(state, unit, 5.5, 5.5);
    }
  });

  it('turns in a lane one tile wide', () => {
    for (const type of UNIT_TYPES) {
      const state = missionOn('B#####R', '#######', '.....##', '####.##', '####.##', '####.##');
      const unit = createUnit(state, type, 'blue', 0.5, 2.5);
      expectToDrive(state, unit, 4.5, 5.5);
      expectToDrive(state, unit, 0.5, 2.5);
    }
  });

  it('goes a curve where there is room for one', () => {
    for (const type of UNIT_TYPES) {
      const state = missionOn(...OPEN);
      const unit = createUnit(state, type, 'blue', 5.5, 5.5);
      stopHarvesting(unit);
      orderMove(state, [unit.id], 11.5, 11.5);
      let turningAndMoving = 0;
      while (unit.order) {
        tick(state);
        // Not the tick in which it comes to face the place, because it goes straight in that.
        const off = Math.atan2(11.5 - unit.prevY, 11.5 - unit.prevX) - unit.hullAngle;
        if (Math.abs(off) > 0.05 && ahead(unit) > 0.01) turningAndMoving++;
      }
      expect(turningAndMoving, type).toBeGreaterThan(0);
    }
  });

  it('turns on the spot when it faces away', () => {
    for (const type of UNIT_TYPES) {
      const state = missionOn(...OPEN);
      const unit = createUnit(state, type, 'blue', 10.5, 5.5);
      stopHarvesting(unit);
      orderMove(state, [unit.id], 2.5, 5.5);
      while (Math.cos(unit.hullAngle) > 0) {
        expect(unit).toMatchObject({ x: 10.5, y: 5.5 });
        tick(state);
      }
      expectToDrive(state, unit, 2.5, 5.5);
    }
  });

  it('turns on the spot where rock leaves no room for a curve', () => {
    for (const type of UNIT_TYPES) {
      // It stands against the rock and faces it at a slant. The way leads along the rock.
      const state = missionOn('B........', '#########', '.........', '.........', '........R');
      const y = 2 + clearanceOf({ type });
      const unit = createUnit(state, type, 'blue', 2.5, y);
      unit.hullAngle = -0.9;
      stopHarvesting(unit);
      orderMove(state, [unit.id], 7.5, y);
      tick(state);
      while (unit.hullAngle < 0) {
        expect(unit, type).toMatchObject({ x: 2.5, y });
        tick(state);
      }
      expectToDrive(state, unit, 7.5, y);
    }
  });

  it('does not circle round a point nearer than its curve is wide', () => {
    for (const type of UNIT_TYPES) {
      for (const away of [0.05, 0.1, 0.15, 0.3, 0.6, 1]) {
        for (let angle = 0; angle < 2 * Math.PI; angle += Math.PI / 6) {
          const state = missionOn(...OPEN);
          const unit = createUnit(state, type, 'blue', 9.5, 6.5);
          const x = 9.5 + away * Math.cos(angle);
          const y = 6.5 + away * Math.sin(angle);
          // Half a turn, slower in a curve, and the way there.
          const seconds = (1.5 * Math.PI) / TURN_RATE[type] + (3 * away) / VALUES.units[type].speed;
          expectToDrive(state, unit, x, y, secondsToTicks(seconds) + 4);
        }
      }
    }
  });

  it('never slides on random ways over the test map', () => {
    const random = createRandom(17);
    const state = createMission({
      scenario: { ...TEST_MISSION, units: [], buildings: [] },
      seed: 1,
    });
    const place = () => {
      for (;;) {
        const x = nextInt(random, state.map.width);
        const y = nextInt(random, state.map.height);
        if (!isBlocked(state.blocked, x, y)) return { x: x + 0.5, y: y + 0.5 };
      }
    };
    for (const type of UNIT_TYPES) {
      const from = place();
      const unit = createUnit(state, type, 'blue', from.x, from.y);
      for (let round = 0; round < 12; round++) {
        const to = place();
        expectToDrive(state, unit, to.x, to.y, 2400);
      }
      state.units.length = 0;
    }
  });

  it('leaves for the next point as soon as it has room, and not only at the corner', () => {
    for (const type of UNIT_TYPES) {
      // The rock ends at x = 5, so the way turns in the tile after it.
      const state = missionOn('B.........', '..........', '#####.....', '#####.....', '#####....R');
      const unit = createUnit(state, type, 'blue', 0.5, 1.5);
      stopHarvesting(unit);
      orderMove(state, [unit.id], 5.5, 3.5);
      let nearest = Infinity;
      while (unit.order) {
        tick(state);
        nearest = Math.min(nearest, distanceTo(unit, 5.5, 1.5));
      }
      // Artillery ends its last step before that a little nearer to the corner.
      expect(nearest, type).toBeGreaterThan(type === 'artillery' ? 0.03 : 0.04);
    }
  });

  it('does not turn back when it looks for a new path on the way', () => {
    for (const type of UNIT_TYPES) {
      // The same routes for every type. About one route in sixty has two ways that are as
      // short, between which any type may change its mind.
      const random = createRandom(23);
      for (let round = 0; round < 12; round++) {
        const state = createMission({
          scenario: { ...TEST_MISSION, units: [], buildings: [] },
          seed: 1,
        });
        const place = () => {
          for (;;) {
            const x = nextInt(random, state.map.width);
            const y = nextInt(random, state.map.height);
            if (!isBlocked(state.blocked, x, y)) return { x: x + 0.5, y: y + 0.5 };
          }
        };
        const [from, to] = [place(), place()];
        const drive = (searchEvery: number) => {
          state.units.length = 0;
          const unit = createUnit(state, type, 'blue', from.x, from.y);
          stopHarvesting(unit);
          orderMove(state, [unit.id], to.x, to.y);
          let ticks = 0;
          let turnedBack = 0;
          const angles: number[] = [];
          while (unit.order) {
            tick(state);
            angles.push(unit.hullAngle);
            const before = angles.at(-20) ?? unit.hullAngle;
            if (Math.cos(unit.hullAngle - before) < 0) turnedBack++;
            // As when a building appears somewhere else.
            if (++ticks % searchEvery === 0) state.blocked.version++;
          }
          return turnedBack;
        };
        // Corners that turn it by more than a quarter count in both.
        expect(drive(30), `${type} ${round}`).toBeLessThanOrEqual(drive(Infinity) + 5);
      }
    }
  });

  it('still goes straight back to its place after making way, turning as it goes', () => {
    const state = missionOn(...OPEN);
    const unit = createUnit(state, 'mainTank', 'blue', 9.5, 6.5);
    unit.hold = { x: 11.5, y: 7.5 };
    let most = 0;
    for (let i = 0; i < 100; i++) {
      tick(state);
      most = Math.max(most, sideways(unit));
      // On the straight line to its place all the time.
      expect(unit.y - 6.5).toBeCloseTo((unit.x - 9.5) / 2);
    }
    expect(most).toBeGreaterThan(0);
    expect(distanceTo(unit, 11.5, 7.5)).toBeLessThan(0.1);
  });
});

describe('crowds', () => {
  it('brings 40 units of one faction near the place each was given, whatever the way', () => {
    const random = createRandom(11);
    for (let round = 0; round < 5; round++) {
      const state = createMission({
        scenario: { ...TEST_MISSION, units: [], buildings: [] },
        seed: 1,
      });
      const place = () => {
        for (;;) {
          const x = nextInt(random, state.map.width);
          const y = nextInt(random, state.map.height);
          if (!isBlocked(state.blocked, x, y)) return { x: x + 0.5, y: y + 0.5 };
        }
      };
      for (let i = 0; i < 40; i++) {
        const { x, y } = place();
        const type = UNIT_TYPES[i % UNIT_TYPES.length] as (typeof UNIT_TYPES)[number];
        stopHarvesting(createUnit(state, type, 'blue', x, y));
      }
      for (const half of [0, 1]) {
        const { x, y } = place();
        const ids = state.units.map(({ id }) => id).filter((id) => id % 2 === half);
        orderMove(state, ids, x, y);
      }
      const goals = state.units.map(({ order }) => (order?.type === 'move' ? order : null));
      runUntilStill(state, secondsToTicks(150));
      expect(deepestOverlap(state.units)).toBeLessThan(TOUCHING);
      const away = state.units.map((unit, i) => {
        const goal = goals[i];
        if (!goal) throw new Error('no order');
        return distanceTo(unit, goal.x, goal.y);
      });
      // A few in the thick of a crowd can't get to their exact place.
      expect(Math.max(...away), `round ${round}`).toBeLessThan(4);
      expect(away.filter((distance) => distance < 1).length).toBeGreaterThan(30);
    }
  });
});

describe('keeping units apart', () => {
  it('lets units pass each other head-on, and leaves none overlapping (AC-UNT-003.3)', () => {
    for (const faction of ['blue', 'red'] as const) {
      const state = missionOn(...OPEN);
      const a = createUnit(state, 'mainTank', 'blue', 3.5, 6.5);
      const b = createUnit(state, 'mainTank', faction, 15.5, 6.5);
      orderMove(state, [a.id], 17.5, 6.5);
      orderMove(state, [b.id], 1.5, 6.5);
      runUntilStill(state, 400);
      expect(distanceTo(a, 17.5, 6.5)).toBeLessThan(0.1);
      expect(distanceTo(b, 1.5, 6.5)).toBeLessThan(0.1);
      expect(deepestOverlap(state.units)).toBeLessThan(TOUCHING);
    }
  });

  it('separates units that arrive at the same place at the same time (AC-UNT-003.3)', () => {
    const state = missionOn(...OPEN);
    const a = createUnit(state, 'mainTank', 'blue', 5.5, 6.5);
    const b = createUnit(state, 'mainTank', 'red', 13.5, 6.5);
    const c = createUnit(state, 'harvester', 'blue', 9.5, 1.5);
    for (const unit of [a, b, c]) orderMove(state, [unit.id], 9.5, 6.5);
    runUntilStill(state, 600);
    expect(deepestOverlap(state.units)).toBeLessThan(TOUCHING);
    for (const unit of state.units) expect(distanceTo(unit, 9.5, 6.5)).toBeLessThan(2.5);
  });

  it('separates units that stand in exactly the same place', () => {
    const state = missionOn(...OPEN);
    createUnit(state, 'rifleInfantry', 'blue', 5.5, 5.5);
    createUnit(state, 'rifleInfantry', 'blue', 5.5, 5.5);
    createUnit(state, 'mobileCamp', 'red', 5.5, 5.5);
    runUntilStill(state, 200);
    expect(deepestOverlap(state.units)).toBeLessThan(TOUCHING);
  });

  it('goes round an enemy that stands in the way, without moving it', () => {
    const state = missionOn(...OPEN);
    const tank = createUnit(state, 'mainTank', 'blue', 3.5, 6.5);
    const enemy = createUnit(state, 'mobileCamp', 'red', 9.5, 6.5);
    orderMove(state, [tank.id], 15.5, 6.5);
    runUntilStill(state, 400);
    expect(tank).toMatchObject({ x: 15.5, y: 6.5 });
    expect(enemy).toMatchObject({ x: 9.5, y: 6.5 });
  });

  it('never pushes a unit into rock', () => {
    const state = missionOn('B.......', '.######.', '........', '........', '.######.', '.......R');
    for (let x = 0; x < 6; x++) createUnit(state, 'mainTank', 'blue', 0.5 + x, 2.5);
    orderMove(
      state,
      state.units.map(({ id }) => id),
      7.5,
      3.5,
    );
    for (let i = 0; i < 400; i++) {
      tick(state);
      for (const unit of state.units) expect(isOnFreeTile(state, unit)).toBe(true);
    }
  });
});

describe('making way (AC-UNT-003.6)', () => {
  const CORRIDOR = [
    'B###########R',
    '#############',
    '.............',
    '.............',
    '#############',
  ];

  it('moves a standing unit aside for a friend, and puts it back afterwards', () => {
    const state = missionOn(...CORRIDOR);
    const tank = createUnit(state, 'mainTank', 'blue', 1, 3);
    const squad = createUnit(state, 'rifleInfantry', 'blue', 6, 3);
    orderMove(state, [tank.id], 11.5, 2.5);
    let farthest = 0;
    for (let i = 0; i < 200; i++) {
      tick(state);
      farthest = Math.max(farthest, distanceTo(squad, 6, 3));
    }
    expect(farthest).toBeGreaterThan(0.2);
    expect(distanceTo(tank, 11.5, 2.5)).toBeLessThan(0.1);
    runUntilStill(state, 200);
    expect(distanceTo(squad, 6, 3)).toBeLessThan(0.1);
  });

  it('lets itself be pushed along where there is no room to step aside', () => {
    const state = missionOn('B##########R', '############', '............', '############');
    const tank = createUnit(state, 'mainTank', 'blue', 1.5, 2.5);
    const squad = createUnit(state, 'rifleInfantry', 'blue', 5.5, 2.5);
    orderMove(state, [tank.id], 8.5, 2.5);
    runUntilStill(state, 400);
    expect(distanceTo(tank, 8.5, 2.5)).toBeLessThan(0.1);
    expect(squad.x).toBeGreaterThan(9);
  });

  it('goes back round a friend that stands in between', () => {
    const state = missionOn(...OPEN);
    const tank = createUnit(state, 'mainTank', 'blue', 12.5, 6.5);
    const friend = createUnit(state, 'mainTank', 'blue', 10.5, 6.5);
    tank.hold = { x: 7.5, y: 6.5 };
    runUntilStill(state, 200);
    expect(distanceTo(tank, 7.5, 6.5)).toBeLessThan(0.1);
    expect(distanceTo(friend, 10.5, 6.5)).toBeLessThan(0.1);
  });

  it('stays where it is after a few seconds if it cannot get back', () => {
    const state = missionOn('B##########R', '############', '............', '############');
    const tank = createUnit(state, 'mainTank', 'blue', 8.5, 2.5);
    createUnit(state, 'mainTank', 'blue', 5.5, 2.5);
    tank.hold = { x: 1.5, y: 2.5 };
    runUntilStill(state, secondsToTicks(8));
    expect(distanceTo(tank, tank.hold.x, tank.hold.y)).toBeLessThan(0.01);
    expect(tank.x).toBeGreaterThan(6);
  });

  it('stays where it was pushed if another unit has taken its place', () => {
    const state = missionOn(...OPEN);
    const squad = createUnit(state, 'rifleInfantry', 'blue', 9.5, 6.5);
    const enemy = createUnit(state, 'mainTank', 'red', 9.9, 6.5);
    runUntilStill(state, 200);
    expect(deepestOverlap([squad, enemy])).toBeLessThan(TOUCHING);
    expect(squad.hold).toEqual({ x: squad.x, y: squad.y });
  });
});

describe('narrow gaps', () => {
  it('gets 20 units through a gap two tiles wide (AC-UNT-003.4)', () => {
    const wall = '..............#...............';
    const state = missionOn(
      'B.............#...............',
      ...Array<string>(7).fill(wall),
      '..............................',
      '..............................',
      ...Array<string>(7).fill(wall),
      '..............#..............R',
    );
    for (let i = 0; i < 20; i++) {
      const type = UNIT_TYPES[i % 4] as (typeof UNIT_TYPES)[number];
      createUnit(state, type, 'blue', 2.5 + (i % 4) * 1.2, 4.5 + Math.floor(i / 4) * 1.5);
    }
    orderMove(
      state,
      state.units.map(({ id }) => id),
      23.5,
      9,
    );
    const places = state.units.map(({ order }) => (order?.type === 'move' ? order : null));
    let ticks = 0;
    while (state.units.some((unit) => unit.order)) {
      tick(state);
      // The slowest unit needs about 15 seconds alone.
      expect(++ticks).toBeLessThan(secondsToTicks(35));
    }
    runUntilStill(state, secondsToTicks(30));
    expect(deepestOverlap(state.units)).toBeLessThan(TOUCHING);
    state.units.forEach((unit, i) => {
      const place = places[i];
      if (!place) throw new Error('no order');
      expect(unit.x).toBeGreaterThan(15);
      expect(distanceTo(unit, place.x, place.y), `unit ${unit.id}`).toBeLessThan(2.5);
    });
  });

  it('gets a chimera through a gap two tiles wide among others, and through one of one tile', () => {
    for (const gap of [['.', '.'], ['.']]) {
      const wall = '..............#...............';
      const open = '..............................';
      const state = missionOn(
        'B.............#...............',
        ...Array<string>(6).fill(wall),
        ...gap.map(() => open),
        ...Array<string>(6).fill(wall),
      );
      const chimera = createUnit(state, 'chimera', 'green', 5.5, 7.5);
      const beasts = [2.5, 11.5].map((y) => createUnit(state, 'tamedBeast', 'green', 5.5, y));
      const units = [chimera, ...beasts];
      orderMove(
        state,
        units.map(({ id }) => id),
        24.5,
        7.5,
      );
      runUntilStill(state, secondsToTicks(40));
      for (const { type, x } of units) expect(x, `${type}, ${gap.length}`).toBeGreaterThan(20);
      expect(deepestOverlap(units)).toBeLessThan(TOUCHING);
    }
  });

  it('lets two units into a lane one tile wide that get to its corner together', () => {
    for (const type of UNIT_TYPES) {
      const state = missionOn(
        'B..........R',
        '............',
        '...#########',
        '............',
        '...#########',
        '............',
        '............',
      );
      const a = createUnit(state, type, 'blue', 1.5, 1.5);
      const b = createUnit(state, 'harvester', 'blue', 1.5, 5.5);
      stopHarvesting(a);
      stopHarvesting(b);
      orderMove(state, [a.id], 8.5, 3.5);
      orderMove(state, [b.id], 10.5, 3.5);
      let ticks = 0;
      while (a.x < 4 || b.x < 4) {
        tick(state);
        // The mobile camp needs about 5 seconds alone.
        expect(++ticks, type).toBeLessThan(secondsToTicks(10));
      }
    }
  });

  it('lets two groups through the same gap in opposite directions', () => {
    const wall = '..............#...............';
    const state = missionOn(
      'B.............#...............',
      ...Array<string>(5).fill(wall),
      '..............................',
      '..............................',
      ...Array<string>(5).fill(wall),
      '..............#..............R',
    );
    const left: number[] = [];
    const right: number[] = [];
    for (let i = 0; i < 6; i++) {
      left.push(createUnit(state, 'mainTank', 'blue', 5.5 + (i % 2) * 1.5, 4.5 + i).id);
      right.push(createUnit(state, 'mainTank', 'blue', 22.5 + (i % 2) * 1.5, 4.5 + i).id);
    }
    orderMove(state, left, 23.5, 7);
    orderMove(state, right, 5.5, 7);
    runUntilStill(state, secondsToTicks(60));
    for (const unit of state.units) {
      if (left.includes(unit.id)) expect(unit.x).toBeGreaterThan(15);
      else expect(unit.x).toBeLessThan(14);
    }
  });
});

describe('changed routes (AC-UNT-003.5)', () => {
  const ROOM = ['B...........', '............', '............', '............', '...........R'];

  function crossing(): { state: MissionState; unit: Unit } {
    const state = missionOn(...ROOM);
    const unit = createUnit(state, 'mainTank', 'blue', 1.5, 2.5);
    return { state, unit };
  }

  it('goes round something that appears in its way', () => {
    const { state, unit } = crossing();
    orderMove(state, [unit.id], 10.5, 2.5);
    runTicks(state, 20);
    blockRect(state.blocked, { x: 6, y: 1, width: 1, height: 4 });
    runTicks(state, 5);
    // It turns off at once, well before the wall.
    expect(unit.x).toBeLessThan(4.5);
    expect(Math.abs(unit.y - 2.5)).toBeGreaterThan(0.05);
    let highest = unit.y;
    for (let i = 0; i < 300; i++) {
      tick(state);
      expect(isOnFreeTile(state, unit)).toBe(true);
      highest = Math.min(highest, unit.y);
    }
    expect(highest).toBeLessThan(1);
    expect(unit).toMatchObject({ x: 10.5, y: 2.5, order: null });
  });

  it('goes round a building placed in front of it', () => {
    const { state, unit } = crossing();
    orderMove(state, [unit.id], 10.5, 2.5);
    runTicks(state, 20);
    const factory = placeBuilding(state, 'vehicleFactory', 'blue', 6, 1, { finished: false });
    runTicks(state, 5);
    // It turns off at once, well before the building.
    expect(unit.x).toBeLessThan(4.5);
    expect(Math.abs(unit.y - 2.5)).toBeGreaterThan(0.05);
    for (let i = 0; i < 300; i++) {
      tick(state);
      expect(distanceToBuilding(factory, unit)).toBeGreaterThan(0);
    }
    expect(unit).toMatchObject({ x: 10.5, y: 2.5, order: null });
  });

  it('takes the shorter way that opens when a building is destroyed', () => {
    // The turret fills a door near the top. The only other way is far below.
    const state = missionOn(
      'B.....#......',
      '.............',
      ...Array<string>(11).fill('......#......'),
      '.............',
      '............R',
    );
    const turret = placeBuilding(state, 'gunTurret', 'red', 6, 1, { finished: true });
    const unit = createUnit(state, 'mainTank', 'blue', 2.5, 5.5);
    orderMove(state, [unit.id], 10.5, 5.5);
    runTicks(state, 20);
    expect(unit.y).toBeGreaterThan(5.6);
    turret.health = 0;
    let lowest = unit.y;
    for (let i = 0; i < 400; i++) {
      tick(state);
      lowest = Math.max(lowest, unit.y);
    }
    expect(lowest).toBeLessThan(9);
    expect(unit).toMatchObject({ x: 10.5, y: 5.5, order: null });
  });

  it('takes a shorter way that opens up, even when it is out of sight', () => {
    // A wall with a door near the top, and the only other way round it far below.
    const state = missionOn(
      'B.....#......',
      '.............',
      ...Array<string>(11).fill('......#......'),
      '.............',
      '............R',
    );
    const door = { x: 6, y: 1, width: 1, height: 1 };
    blockRect(state.blocked, door);
    const unit = createUnit(state, 'mainTank', 'blue', 2.5, 5.5);
    orderMove(state, [unit.id], 10.5, 5.5);
    runTicks(state, 20);
    expect(unit.y).toBeGreaterThan(5.6);
    const { y } = unit;
    freeRect(state.blocked, door);
    runTicks(state, 15);
    expect(unit.y).toBeLessThan(y);
    runUntilStill(state, 400);
    expect(unit).toMatchObject({ x: 10.5, y: 5.5 });
  });

  it('still goes to the place it was sent to when that is walled off for a while', () => {
    const { state, unit } = crossing();
    const wall = { x: 8, y: 0, width: 1, height: 5 };
    orderMove(state, [unit.id], 10.5, 2.5);
    runTicks(state, 10);
    blockRect(state.blocked, wall);
    runTicks(state, 20);
    freeRect(state.blocked, wall);
    runUntilStill(state, 400);
    expect(unit).toMatchObject({ x: 10.5, y: 2.5 });
  });
});
