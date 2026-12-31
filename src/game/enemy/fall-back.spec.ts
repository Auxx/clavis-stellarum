import { describe, expect, it } from 'vitest';
import { distanceToBuilding, middleOf, placeBuilding } from '../buildings/building';
import { VALUES } from '../values';
import { isEnemy } from './gave-up';
import { secondsToTicks } from '../clock';
import { createMission, type MissionState, tick } from '../mission';
import { blockRect, isBlocked } from '../path/blocked-grid';
import { addGuard, addGuardGroup } from '../testing/guards';
import { runTicks } from '../testing/run-ticks';
import { createUnit, type Point, type Unit } from '../units/unit';
import { UNIT_RADIUS } from '../units/unit-sizes';
import type { UnitType } from '../values';
import { fallBack, type GuardGroup } from './guards';

/** 90 x 30 tiles of open ground. Blue starts in a corner, out of the way. */
const ROWS = Array.from({ length: 30 }, (_, y) =>
  Array.from({ length: 90 }, (_, x) => {
    if (x === 0 || y === 0 || x === 89 || y === 29) return '#';
    return x === 87 && y === 27 ? 'B' : '.';
  }).join(''),
);

const LIMITS = { alertRange: 8, chaseLimit: 12 };
const FROM = { x: 15.5, y: 15.5 };
const TO = { x: 42.5, y: 15.5 };
const FAR = { x: 70.5, y: 15.5 };

interface Setup {
  state: MissionState;
  from: GuardGroup;
  to: GuardGroup;
  far: GuardGroup;
}

function setUp({ calls = false } = {}): Setup {
  const state = createMission({
    scenario: {
      name: 'test',
      map: { name: 'test', rows: ROWS },
      units: [],
      uncovered: true,
      ...(calls && { radarCallsGuards: 'green' }),
    },
    seed: 1,
  });
  if (calls) {
    placeBuilding(state, 'fuelPlant', 'green', 80, 2, { finished: true });
    placeBuilding(state, 'radar', 'green', 84, 2, { finished: true });
  }
  return {
    state,
    from: addGuardGroup(state, 'from', FROM, LIMITS, 'green'),
    to: addGuardGroup(state, 'to', TO, LIMITS, 'green'),
    far: addGuardGroup(state, 'far', FAR, LIMITS, 'green'),
  };
}

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const near = ({ x, y }: Point, dx: number, dy = 0): Point => ({ x: x + dx, y: y + dy });
const guardAt = (state: MissionState, group: GuardGroup, type: UnitType, at: Point): Unit =>
  addGuard(state, group, type, at.x, at.y);

/** A unit of the player's that never fires and is never destroyed. */
function intruderAt(state: MissionState, { x, y }: Point): Unit {
  const unit = createUnit(state, 'harvester', 'blue', x, y);
  unit.health = 1e6;
  return unit;
}

/** One of the player's that fires, does no harm to speak of, and is never destroyed. */
function shooterAt(state: MissionState, type: UnitType, { x, y }: Point): Unit {
  const unit = createUnit(state, type, 'blue', x, y);
  unit.health = 1e6;
  return unit;
}

function runUntil(state: MissionState, isDone: () => boolean, seconds = 90): void {
  for (let i = 0; !isDone(); i++) {
    if (i > secondsToTicks(seconds)) throw new Error('it never happens');
    tick(state);
  }
}

const isGoingToPost = ({ order, guardPost }: Unit) =>
  order?.type === 'move' && order.x === guardPost?.x && order.y === guardPost.y;
const isAtPost = (guard: Unit) =>
  apart(guard, guard.guardPost as Point) < 0.5 && guard.order === null && !guard.travel;

describe('guards who fall back (AC-WAR-013.6)', () => {
  it('are the living ones, who belong to the other group from then on and go to a post there', () => {
    const { state, from, to } = setUp();
    const living = (['augmentedTrooper', 'rocketInfantry', 'tamedBeast'] as const).map((type, i) =>
      guardAt(state, from, type, near(FROM, 0, 2 * i)),
    );
    const tank = guardAt(state, from, 'mainTank', near(FROM, 3));
    const post = { ...tank.guardPost };
    tick(state);
    fallBack(state, 'from', 'to');
    for (const guard of living) {
      expect(guard.guardPost?.group).toBe('to');
      expect(apart(guard.guardPost as Point, to)).toBeLessThan(LIMITS.chaseLimit);
      expect(isGoingToPost(guard)).toBe(true);
    }
    expect(tank.guardPost).toEqual(post);
    expect(tank.order).toBeNull();
    runUntil(state, () => living.every(isAtPost));
    expect(isAtPost(tank)).toBe(true);
  });

  it('leave those of other groups alone', () => {
    const { state, to } = setUp();
    const there = guardAt(state, to, 'augmentedTrooper', TO);
    const raider = createUnit(state, 'augmentedTrooper', 'green', 15.5, 10.5);
    fallBack(state, 'from', 'to');
    expect(there.guardPost).toEqual({ ...TO, group: 'to' });
    expect(there.order).toBeNull();
    expect(raider.guardPost).toBeUndefined();
    expect(raider.order).toBeNull();
  });

  it('break off a chase and go, although the enemy is still there', () => {
    const { state, from } = setUp();
    const guard = guardAt(state, from, 'augmentedTrooper', near(FROM, 4));
    const intruder = intruderAt(state, near(FROM, -7));
    tick(state);
    expect(guard.order).toMatchObject({ type: 'attack', targetId: intruder.id });
    expect(guard.travel).not.toBeNull();
    fallBack(state, 'from', 'to');
    runTicks(state, 5);
    expect(isGoingToPost(guard)).toBe(true);
    runUntil(state, () => isAtPost(guard));
    expect(apart(guard, TO)).toBeLessThan(LIMITS.chaseLimit);
  });

  it('go out of a fight with somebody who never fires at them', () => {
    const { state, from } = setUp();
    const guard = guardAt(state, from, 'augmentedTrooper', FROM);
    const intruder = intruderAt(state, near(FROM, -2));
    runTicks(state, 10);
    expect(guard.targetId).toBe(intruder.id);
    fallBack(state, 'from', 'to');
    runUntil(state, () => isAtPost(guard));
  });

  it('stop for whoever fires at them within their range, and go on once they are gone', () => {
    const { state, from } = setUp();
    const guard = guardAt(state, from, 'augmentedTrooper', FROM);
    fallBack(state, 'from', 'to');
    runUntil(state, () => guard.x > 28);
    guard.health = 1e6;
    const shooter = shooterAt(state, 'rifleInfantry', near(guard, 3));
    runTicks(state, 40);
    expect(guard.order).toMatchObject({ type: 'attack', targetId: shooter.id });
    expect(shooter.health).toBeLessThan(1e6);
    shooter.health = 0;
    runTicks(state, 2);
    expect(isGoingToPost(guard)).toBe(true);
    runUntil(state, () => isAtPost(guard));
  });

  it("don't go after whoever fires at them from beyond their range, or gets out of it", () => {
    const { state, from } = setUp();
    const beast = guardAt(state, from, 'tamedBeast', FROM);
    fallBack(state, 'from', 'to');
    runUntil(state, () => beast.x > 26);
    beast.health = 1e6;
    shooterAt(state, 'rifleInfantry', near(beast, 0, 4));
    const before = beast.x;
    runTicks(state, 15);
    expect(beast.health).toBeLessThan(1e6);
    expect(beast.x).toBeGreaterThan(before + 1);
    expect(isGoingToPost(beast)).toBe(true);

    const other = setUp();
    const guard = guardAt(other.state, other.from, 'augmentedTrooper', FROM);
    fallBack(other.state, 'from', 'to');
    runUntil(other.state, () => guard.x > 28);
    guard.health = 1e6;
    const shooter = shooterAt(other.state, 'rifleInfantry', near(guard, 3));
    runTicks(other.state, 40);
    expect(guard.order).toMatchObject({ type: 'attack', targetId: shooter.id });
    shooter.y = shooter.prevY = shooter.hold.y = 3.5;
    shooter.x = shooter.prevX = shooter.hold.x = guard.x;
    runTicks(other.state, 3);
    expect(isGoingToPost(guard)).toBe(true);
  });

  it('defend the new place as soon as they are near it, and get back to their post', () => {
    const { state, from } = setUp();
    const guard = guardAt(state, from, 'augmentedTrooper', FROM);
    const intruder = intruderAt(state, near(TO, 0, -5));
    fallBack(state, 'from', 'to');
    runUntil(state, () => guard.order?.type === 'attack');
    expect(guard.order).toMatchObject({ targetId: intruder.id });
    expect(apart(guard, TO)).toBeLessThanOrEqual(LIMITS.chaseLimit + 0.5);
    intruder.health = 0;
    runUntil(state, () => isAtPost(guard));
  });

  it("don't turn round for artillery that the guards of the new place go after", () => {
    const { state, from, to } = setUp();
    const guard = guardAt(state, from, 'augmentedTrooper', FROM);
    const tank = guardAt(state, to, 'mainTank', near(TO, -4));
    tank.health = 1e6;
    const artillery = shooterAt(state, 'artillery', near(TO, -11.5, -6));
    runUntil(state, () => tank.order?.type === 'attack');
    expect(tank.order).toMatchObject({ targetId: artillery.id });
    // Beyond the chase limit, but not beyond how far the others go for artillery.
    guard.x = guard.prevX = guard.hold.x = TO.x - 20;
    fallBack(state, 'from', 'to');
    for (let i = 0; !isAtPost(guard); i++) {
      if (i > secondsToTicks(60)) throw new Error('it never gets there');
      expect(guard.order).not.toMatchObject({ type: 'attack' });
      tick(state);
      artillery.x = artillery.hold.x = TO.x - 11.5;
      artillery.y = artillery.hold.y = TO.y - 6;
      if (guard.guardPost?.fallingBack === undefined) break;
    }
    expect(apart(guard, guard.guardPost as Point)).toBeLessThanOrEqual(1);
  });

  it('go on to a third place when the second falls while they are on their way', () => {
    const { state, from } = setUp();
    const guard = guardAt(state, from, 'augmentedTrooper', FROM);
    fallBack(state, 'from', 'to');
    runTicks(state, 60);
    fallBack(state, 'to', 'far');
    expect(guard.guardPost?.group).toBe('far');
    runUntil(state, () => isAtPost(guard), 180);
    expect(apart(guard, FAR)).toBeLessThan(LIMITS.chaseLimit);
  });

  it('do nothing once their city has given up', () => {
    const { state, from } = setUp();
    const guard = guardAt(state, from, 'augmentedTrooper', FROM);
    state.gaveUp.push('green');
    expect(isEnemy(state, 'green', 'blue')).toBe(false);
    fallBack(state, 'from', 'to');
    expect(guard.guardPost).toEqual({ ...FROM, group: 'from' });
    expect(guard.order).toBeNull();
  });
});

describe('the new posts (AC-WAR-013.6)', () => {
  function crowd(state: MissionState, from: GuardGroup): Unit[] {
    return Array.from({ length: 9 }, (_, i) =>
      guardAt(
        state,
        from,
        i % 3 === 0 ? 'tamedBeast' : 'augmentedTrooper',
        near(FROM, (i % 3) * 2, Math.floor(i / 3) * 2),
      ),
    );
  }

  /** No two of these posts overlap, and all are on free ground. */
  function expectRoom(state: MissionState, guards: readonly Unit[]): void {
    guards.forEach((a, i) => {
      const post = a.guardPost as Point;
      expect(isBlocked(state.blocked, Math.floor(post.x), Math.floor(post.y))).toBe(false);
      for (const b of guards.slice(i + 1)) {
        const room = UNIT_RADIUS[a.type] + UNIT_RADIUS[b.type] - 1e-6;
        expect(apart(post, b.guardPost as Point)).toBeGreaterThanOrEqual(room);
      }
    });
  }

  it('have room beside each other, the posts that are there, buildings and rock', () => {
    const { state, from, to } = setUp();
    const there = [
      guardAt(state, to, 'augmentedTrooper', TO),
      guardAt(state, to, 'mainTank', near(TO, 1)),
      guardAt(state, to, 'tamedBeast', near(TO, 0, 1)),
    ];
    // One of them is away from its post, which is still taken.
    const [first] = there as [Unit];
    first.x = first.prevX = first.hold.x = TO.x - 6;
    placeBuilding(state, 'geneClinic', 'green', 43, 12, { finished: true });
    blockRect(state.blocked, { x: 38, y: 14, width: 3, height: 3 });
    const guards = crowd(state, from);
    fallBack(state, 'from', 'to');
    expectRoom(state, [...guards, ...there]);
    runUntil(state, () => guards.every(isAtPost));
  });

  it('are within reach of the clinic there and inside the chase limit, also when it is far from the middle', () => {
    const { state, from } = setUp();
    const clinic = placeBuilding(state, 'geneClinic', 'green', 50, 8, { finished: true });
    expect(apart(middleOf(clinic), TO)).toBeGreaterThan(10);
    const guards = crowd(state, from);
    fallBack(state, 'from', 'to');
    expectRoom(state, guards);
    for (const { guardPost } of guards) {
      const post = guardPost as Point;
      expect(distanceToBuilding(clinic, post)).toBeLessThanOrEqual(VALUES.geneClinic.reach);
      expect(apart(post, TO)).toBeLessThanOrEqual(LIMITS.chaseLimit);
    }
  });

  it('can be walked to, and are not behind a wall of rock', () => {
    const { state, from } = setUp();
    // The middle itself is closed in.
    for (const [x, y, width, height] of [
      [40, 13, 5, 1],
      [40, 17, 5, 1],
      [40, 13, 1, 5],
      [44, 13, 1, 5],
    ] as const) {
      blockRect(state.blocked, { x, y, width, height });
    }
    const guards = crowd(state, from);
    fallBack(state, 'from', 'to');
    expectRoom(state, guards);
    runUntil(state, () => guards.every(isAtPost));
  });
});

describe('guards who fall back while a radar calls guards (REQ-RAD-005)', () => {
  it("don't go to help on their way, and nobody comes to help a place that was given up", () => {
    const { state, from, to } = setUp({ calls: true });
    const guard = guardAt(state, from, 'augmentedTrooper', FROM);
    const tank = guardAt(state, from, 'mainTank', near(FROM, 0, 3));
    const there = guardAt(state, to, 'augmentedTrooper', TO);
    const intruder = intruderAt(state, near(FROM, -6));
    tick(state);
    expect(there.order).toMatchObject({ type: 'attack', targetId: intruder.id });
    fallBack(state, 'from', 'to');
    runTicks(state, 3);
    expect(isGoingToPost(guard)).toBe(true);
    expect(there.order?.type).not.toBe('attack');
    // Whoever stays goes on with the fight.
    expect(tank.order).toMatchObject({ type: 'attack', targetId: intruder.id });
    runUntil(state, () => isAtPost(guard) && isAtPost(there));
    runTicks(state, 40);
    expect(isAtPost(guard)).toBe(true);
  });

  it("don't go to help a third place before they have reached their post", () => {
    const { state, from } = setUp({ calls: true });
    const guard = guardAt(state, from, 'augmentedTrooper', FROM);
    const intruder = intruderAt(state, near(FAR, 6));
    fallBack(state, 'from', 'to');
    runTicks(state, 5);
    expect(isGoingToPost(guard)).toBe(true);
    // Then they do as any other guard.
    runUntil(state, () => guard.order?.type === 'attack');
    expect(guard.order).toMatchObject({ targetId: intruder.id });
    expect(apart(guard, guard.guardPost as Point)).toBeLessThan(1.5);
  });
});
