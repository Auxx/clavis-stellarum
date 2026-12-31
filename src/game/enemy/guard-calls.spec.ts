import { describe, expect, it } from 'vitest';
import { type Building, placeBuilding } from '../buildings/building';
import { radarWorks } from '../buildings/radar';
import { TICK_RATE } from '../clock';
import { orderAttack } from '../combat/attack';
import { bringFlareForward } from '../economy/flares';
import type { Faction } from '../faction';
import { createMission, type MissionState, tick } from '../mission';
import { SCENARIOS } from '../scenarios/scenario';
import { addGuard, addGuardGroup } from '../testing/guards';
import { runTicks } from '../testing/run-ticks';
import { standDeployed } from '../units/mech';
import { createUnit, type Point, type Unit } from '../units/unit';
import { type UnitType, VALUES } from '../values';
import { canSee } from '../vision';
import { createPatrol, type GuardGroup } from './guards';

/** 100 x 30 tiles of open ground. Blue starts in the lower right corner, out of the way. */
const ROWS = Array.from({ length: 30 }, (_, y) =>
  Array.from({ length: 100 }, (_, x) => {
    if (x === 0 || y === 0 || x === 99 || y === 29) return '#';
    return x === 97 && y === 27 ? 'B' : '.';
  }).join(''),
);

const LIMITS = { alertRange: 9, chaseLimit: 13 };
/** The middle is near enough to help both others, which are too far from each other. */
const WEST = { x: 20.5, y: 15.5 };
const MIDDLE = { x: 45.5, y: 15.5 };
const EAST = { x: 75.5, y: 15.5 };

interface Post {
  group: GuardGroup;
  guards: Unit[];
}

/** Three groups of Shinsei's, and a radar with a plant far from all of them. */
function setUp({
  calls = 'green',
  owner = 'green',
  covered = false,
}: { calls?: Faction | null; owner?: Faction; covered?: boolean } = {}) {
  const state = createMission({
    scenario: {
      name: 'test',
      map: { name: 'test', rows: ROWS },
      units: [],
      uncovered: true,
      ...(calls && { radarCallsGuards: calls }),
    },
    seed: 1,
  });
  // Only what its units and buildings see. The player goes on seeing everything.
  if (covered) state.vision.green.watchers.fill(0);
  const plant = placeBuilding(state, 'fuelPlant', owner, 56, 2, { finished: true });
  const radar = placeBuilding(state, 'radar', owner, 60, 2, { finished: true });
  return {
    state,
    plant,
    radar,
    west: post(state, 'west', WEST),
    middle: post(state, 'middle', MIDDLE),
    east: post(state, 'east', EAST),
  };
}

function post(
  state: MissionState,
  name: string,
  at: Point,
  types: readonly UnitType[] = ['mainTank', 'augmentedTrooper'],
): Post {
  const group = addGuardGroup(state, name, at, LIMITS, 'green');
  const guards = types.map((type, i) => addGuard(state, group, type, at.x, at.y - 2 + 4 * i));
  return { group, guards };
}

/** A unit of the player's that never fires and is never destroyed. */
function intruderAt(state: MissionState, { x, y }: Point): Unit {
  const unit = createUnit(state, 'harvester', 'blue', x, y);
  unit.health = 1e6;
  return unit;
}

const near = ({ x, y }: Point, dx: number, dy = 0): Point => ({ x: x + dx, y: y + dy });
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function expectAfter({ guards }: Post, { id }: Unit): void {
  for (const guard of guards) expect(guard.order).toMatchObject({ type: 'attack', targetId: id });
}

function expectGoingHome({ guards }: Post): void {
  for (const guard of guards) {
    const { x, y } = guard.guardPost as Point;
    expect(guard.order).toEqual({ type: 'move', x, y });
  }
}

function expectAtPosts({ guards }: Post): void {
  for (const guard of guards) {
    expect(apart(guard, guard.guardPost as Point)).toBeLessThan(0.5);
    expect(guard.order).toBeNull();
    expect(guard.travel).toBeNull();
  }
}

/** Sends the middle group to help the west one, far enough to be beyond its own chase limit. */
function helping() {
  const all = setUp();
  const { state, middle } = all;
  const intruder = intruderAt(state, near(WEST, -8));
  for (let i = 0; middle.guards.some((guard) => apart(guard, MIDDLE) < 15); i++) {
    if (i > 600) throw new Error('nobody comes');
    tick(state);
  }
  expectAfter(middle, intruder);
  return { ...all, intruder };
}

describe('who helps while the radar works (AC-RAD-005.1)', () => {
  it('is a group within the distance of one that only saw an enemy, and none further away', () => {
    const { state, west, middle, east } = setUp();
    const intruder = intruderAt(state, near(WEST, -8));
    tick(state);
    expectAfter(west, intruder);
    expectAfter(middle, intruder);
    // It is within the distance of the middle, which only helps.
    runTicks(state, 200);
    expectAtPosts(east);
  });

  it.each([
    [VALUES.guardCalls.range, true],
    [VALUES.guardCalls.range + 0.5, false],
  ])('is one %s tiles away: %s', (distance, comes) => {
    const { state } = setUp();
    state.guardGroups = [];
    state.units = [];
    post(state, 'attacked', WEST);
    const other = post(state, 'other', near(WEST, distance));
    intruderAt(state, near(WEST, -8));
    tick(state);
    expect(other.guards.every(({ order }) => order?.type === 'attack')).toBe(comes);
    expect(other.guards.every(({ order }) => order === null)).toBe(!comes);
  });

  it('comes for one that was attacked from beyond its alert range', () => {
    const { state, west, middle } = setUp();
    const [tank] = west.guards as [Unit];
    tank.x = tank.prevX = tank.hold.x = WEST.x - 7;
    const shooter = createUnit(state, 'mainTank', 'blue', WEST.x - 11, tank.y);
    orderAttack(state, shooter, tank);
    runTicks(state, 2);
    expect(tank.health).toBeLessThan(VALUES.units.mainTank.health);
    expectAfter(middle, shooter);
  });

  it('comes for a place whose guards are all gone', () => {
    const { state, west, middle } = setUp();
    state.units = state.units.filter((unit) => !west.guards.includes(unit));
    const intruder = intruderAt(state, near(WEST, -8));
    tick(state);
    expectAfter(middle, intruder);
  });

  it('goes to artillery that fires from out of sight, and attacks once somebody sees it', () => {
    const { state, west, middle } = setUp({ covered: true });
    // Only the middle group can go.
    state.units = state.units.filter((unit) => !west.guards.includes(unit));
    const target = placeBuilding(state, 'fuelPlant', 'green', 19, 19, { finished: true });
    const artillery = createUnit(state, 'artillery', 'blue', WEST.x, WEST.y + 12);
    orderAttack(state, artillery, target);
    for (let i = 0; west.group.targetIds.length === 0; i++) {
      if (i > 200) throw new Error('nothing is hit');
      tick(state);
    }
    expect(canSee(state, 'green', artillery)).toBe(false);
    runTicks(state, TICK_RATE);
    for (const guard of middle.guards) {
      expect(guard.order).toMatchObject({ type: 'move', x: artillery.x, y: artillery.y });
    }
    for (let i = 0; !middle.guards.some(({ order }) => order?.type === 'attack'); i++) {
      if (i > 800) throw new Error('nobody gets there');
      artillery.health = VALUES.units.artillery.health;
      target.health = VALUES.buildings.fuelPlant.health;
      tick(state);
    }
    expect(canSee(state, 'green', artillery)).toBe(true);
  });

  it('comes for artillery that fires from beyond the chase limit too (D-60.20)', () => {
    const { state, west, middle } = setUp();
    const target = placeBuilding(state, 'fuelPlant', 'green', 19, 20, { finished: true });
    // As far from the middle of the place as it can get here, on a slant.
    const artillery = createUnit(state, 'artillery', 'blue', WEST.x - 7, WEST.y + 12);
    expect(apart(artillery, WEST)).toBeGreaterThan(LIMITS.chaseLimit);
    artillery.health = 1e6;
    orderAttack(state, artillery, target);
    for (let i = 0; west.group.targetIds.length === 0; i++) {
      if (i > 200) throw new Error('nothing is hit');
      tick(state);
    }
    expectAfter(west, artillery);
    expectAfter(middle, artillery);
  });

  it('is not a group that is busy itself', () => {
    const { state, west, middle } = setUp();
    const first = intruderAt(state, near(WEST, -8));
    const second = intruderAt(state, near(MIDDLE, 8));
    runTicks(state, 100);
    expectAfter(west, first);
    expectAfter(middle, second);
  });

  it('comes to the nearest of two places, and stays with it until nobody is left there', () => {
    const { state, middle } = setUp();
    const far = intruderAt(state, near(EAST, 8));
    tick(state);
    expectAfter(middle, far);
    const close = intruderAt(state, near(WEST, -8));
    runTicks(state, 20);
    expectAfter(middle, far);
    far.health = 0;
    runTicks(state, 2);
    expectAfter(middle, close);
    const third = intruderAt(state, near(EAST, 8));
    close.health = 0;
    runTicks(state, 2);
    expectAfter(middle, third);

    const both = setUp();
    intruderAt(both.state, near(EAST, 8));
    const nearest = intruderAt(both.state, near(WEST, -8));
    tick(both.state);
    expectAfter(both.middle, nearest);
  });

  it('gets to the enemy, beyond its own chase limit, and helps to destroy it', () => {
    const { state, west, middle, intruder } = helping();
    state.units = state.units.filter((unit) => !west.guards.includes(unit));
    intruder.health = 200;
    for (let i = 0; state.units.includes(intruder); i++) {
      if (i > 1000) throw new Error('it is still there');
      tick(state);
    }
    expect(middle.guards.every((guard) => state.units.includes(guard))).toBe(true);
  });

  it('gives up an enemy that gets beyond the chase limit of the group that it helps', () => {
    const { state, middle, intruder } = helping();
    intruder.x = intruder.prevX = intruder.hold.x = WEST.x - LIMITS.chaseLimit - 1;
    tick(state);
    expectGoingHome(middle);
  });

  it('brings whoever hits a helper to the attention of the group that it helps', () => {
    const { state, west, middle } = helping();
    const [tank] = middle.guards as [Unit];
    // Seen by nobody's alert range, but within the chase limit of the west alone.
    const shooter = createUnit(state, 'mainTank', 'blue', WEST.x + 11, tank.y - 3);
    expect(apart(shooter, WEST)).toBeGreaterThan(LIMITS.alertRange);
    expect(apart(shooter, WEST)).toBeLessThan(LIMITS.chaseLimit);
    expect(apart(shooter, MIDDLE)).toBeGreaterThan(LIMITS.chaseLimit);
    orderAttack(state, shooter, tank);
    for (let i = 0; tank.health === VALUES.units.mainTank.health; i++) {
      if (i > 60) throw new Error('it was not hit');
      tick(state);
    }
    expect(west.group.targetIds).toContain(shooter.id);
  });
});

describe('artillery that hits a helper (D-60.17, D-60.20)', () => {
  it('is an enemy of the group that it helps, and brings out neither its own chimera nor a third group', () => {
    const { state, west, middle, east, intruder } = helping();
    const chimera = addGuard(state, middle.group, 'chimera', MIDDLE.x + 2, MIDDLE.y);
    const [tank] = middle.guards as [Unit];
    // Within its longer limit from the middle, too.
    const artillery = createUnit(state, 'artillery', 'blue', WEST.x + 7, WEST.y + 9);
    expect(apart(artillery, MIDDLE)).toBeLessThan(
      LIMITS.chaseLimit + VALUES.weapons.artillery.range,
    );
    artillery.health = 1e6;
    orderAttack(state, artillery, tank);
    for (let i = 0; !west.group.targetIds.includes(artillery.id); i++) {
      if (i > 200) throw new Error('nothing is hit');
      tank.health = VALUES.units.mainTank.health;
      tick(state);
      expectAfter(middle, intruder);
    }
    for (let i = 0; i < 200; i++) {
      tank.health = VALUES.units.mainTank.health;
      tick(state);
      expect(middle.group.targetIds).toEqual([]);
      expect(chimera.order).toBeNull();
    }
    expectAtPosts(east);
  });

  it('brings nobody out either while the helper is on its way back', () => {
    const { state, middle, east, intruder } = helping();
    intruder.health = 0;
    const [tank] = middle.guards as [Unit];
    const artillery = createUnit(state, 'artillery', 'blue', tank.x, tank.y + 9);
    orderAttack(state, artillery, tank);
    const full = tank.health;
    for (let i = 0; tank.health === full; i++) {
      if (i > 200) throw new Error('it was not hit');
      expect(apart(tank, MIDDLE)).toBeGreaterThan(LIMITS.chaseLimit);
      tank.x = tank.prevX;
      tick(state);
    }
    expect(middle.group.targetIds).toEqual([]);
    expectAtPosts(east);
  });
});

describe('until when they help (AC-RAD-005.1, 005.2)', () => {
  it('is until the tick after the radar is destroyed', () => {
    const { state, radar, middle, west, intruder } = helping();
    radar.health = 0;
    tick(state);
    expectAfter(middle, intruder);
    tick(state);
    expectGoingHome(middle);
    expectAfter(west, intruder);
  });

  it('is until it is hijacked, and then it works for the player (AC-RAD-005.5)', () => {
    const { state, radar, middle, intruder } = helping();
    placeBuilding(state, 'fuelPlant', 'blue', 90, 2, { finished: true });
    expect(radarWorks(state, 'blue')).toBe(false);
    const bot = createUnit(state, 'repairBot', 'blue', 62.6, 3);
    tick(state, [{ type: 'hijack', faction: 'blue', unitIds: [bot.id], targetId: radar.id }]);
    for (let i = 0; radar.faction === 'green'; i++) {
      if (i > 1000) throw new Error('it is not hijacked');
      expectAfter(middle, intruder);
      tick(state);
    }
    expectAfter(middle, intruder);
    expect(radarWorks(state, 'blue')).toBe(true);
    tick(state);
    expectGoingHome(middle);
  });

  it('is until there is too little fuel', () => {
    const { state, plant, middle, intruder } = helping();
    plant.health = 0;
    tick(state);
    expectAfter(middle, intruder);
    tick(state);
    expectGoingHome(middle);
  });

  it('is until a flare starts, and again after it', () => {
    const { state, middle, intruder } = helping();
    bringFlareForward(state, state.tick / TICK_RATE + 1);
    runTicks(state, TICK_RATE - 1);
    expectAfter(middle, intruder);
    tick(state);
    expectGoingHome(middle);
    runTicks(state, VALUES.flares.length * TICK_RATE - 1);
    expectAtPosts(middle);
    tick(state);
    expectAfter(middle, intruder);
  });

  it('changes at most once a second when the radar goes on and off', () => {
    const { state, radar, middle } = helping();
    const [tank] = middle.guards as [Unit];
    let changes = 0;
    let last = tank.order?.type;
    const seconds = 10;
    for (let i = 0; i < seconds * TICK_RATE; i++) {
      if (i % 3 === 0) radar.finished = !radar.finished;
      tick(state);
      if (tank.order?.type !== last) changes++;
      last = tank.order?.type;
    }
    expect(changes).toBeGreaterThan(0);
    expect(changes).toBeLessThanOrEqual(seconds);
  });
});

describe('going back (AC-RAD-005.1)', () => {
  it('is to their own posts, when nobody is left to help against', () => {
    const { state, west, middle, intruder } = helping();
    intruder.health = 0;
    runTicks(state, 2);
    expectGoingHome(middle);
    runTicks(state, 600);
    expectAtPosts(west);
    expectAtPosts(middle);
  });

  it('is at once when their own place needs them, and they help again afterwards', () => {
    const { state, middle, intruder } = helping();
    const second = intruderAt(state, near(MIDDLE, 8));
    tick(state);
    // Too far from their own place to attack there yet.
    expectGoingHome(middle);
    runTicks(state, 400);
    expectAfter(middle, second);
    second.health = 0;
    runTicks(state, 2);
    expectAfter(middle, intruder);
  });

  it('is also when a building of their own place is hit from beyond their alert range', () => {
    const { state, middle } = helping();
    const target = placeBuilding(state, 'fuelPlant', 'green', 51, 14, { finished: true });
    const shooter = createUnit(state, 'mainTank', 'blue', MIDDLE.x + 11, MIDDLE.y);
    shooter.health = 1e6;
    orderAttack(state, shooter, target);
    for (let i = 0; target.health === VALUES.buildings.fuelPlant.health; i++) {
      if (i > 60) throw new Error('it was not hit');
      tick(state);
    }
    expect(middle.group.targetIds).toEqual([shooter.id]);
    expectGoingHome(middle);
  });
});

describe('who stays (AC-RAD-005.3)', () => {
  it('is the chimera, which still defends its own place', () => {
    const { state, middle } = setUp();
    const chimera = addGuard(state, middle.group, 'chimera', MIDDLE.x + 2, MIDDLE.y);
    const intruder = intruderAt(state, near(WEST, -8));
    for (let i = 0; i < 100; i++) {
      tick(state);
      expect(chimera.order).toBeNull();
      expect(chimera.travel).toBeNull();
    }
    expectAfter(middle, intruder);
    const second = intruderAt(state, near(MIDDLE, 8));
    tick(state);
    expect(chimera.order).toMatchObject({ type: 'attack', targetId: second.id });
  });

  it.each(['chimera', 'mech'] as const)(
    'is a %s, and a hit on it is no attack on the group that the others help',
    (type) => {
      const { state, west } = setUp();
      // The two are near enough for one attacker to be within the chase limit of both.
      state.guardGroups = [west.group];
      state.units = [...west.guards];
      const close = post(state, 'close', near(WEST, 22));
      const stays = addGuard(state, close.group, type, WEST.x + 14, WEST.y);
      if (type === 'mech') expect(standDeployed(state, stays)).toBe(true);
      const intruder = intruderAt(state, near(WEST, -8));
      tick(state);
      expect(close.group.helps).toBe('west');
      const shooter = createUnit(state, 'mainTank', 'blue', WEST.x + 11, WEST.y);
      shooter.health = 1e6;
      orderAttack(state, shooter, stays);
      const full = stays.health;
      for (let i = 0; stays.health === full; i++) {
        if (i > 60) throw new Error('it was not hit');
        tick(state);
      }
      expect(close.group.targetIds).toEqual([shooter.id]);
      expect(west.group.targetIds).toEqual([intruder.id]);
    },
  );

  it('is a patrol, which others do come to help', () => {
    const { state, west, middle } = setUp();
    state.guardGroups = state.guardGroups.filter(({ name }) => name !== 'west');
    state.units = state.units.filter((unit) => !west.guards.includes(unit));
    const patrol = post(state, 'patrol', WEST, ['augmentedTrooper']);
    patrol.group.patrol = createPatrol([near(WEST, 0, -4), near(WEST, 0, 4)], WEST);
    const elsewhere = intruderAt(state, near(MIDDLE, 8));
    for (let i = 0; i < 100; i++) {
      tick(state);
      expect(patrol.group.patrol.doing).toBe('walking');
      for (const guard of patrol.guards) expect(guard.order?.type).not.toBe('attack');
    }
    expectAfter(middle, elsewhere);
    elsewhere.health = 0;
    const intruder = intruderAt(state, near(patrol.group, -8));
    runTicks(state, 2);
    expectAfter(patrol, intruder);
    expectAfter(middle, intruder);
  });
});

describe('a radar that calls nobody (AC-RAD-005.2)', () => {
  const expectNoHelp = ({ state, middle }: { state: MissionState; middle: Post }) => {
    const intruder = intruderAt(state, near(WEST, -8));
    runTicks(state, 60);
    expect(state.guardGroups[0]?.targetIds).toEqual([intruder.id]);
    expectAtPosts(middle);
  };

  it('is any that the scenario does not name', () => {
    const all = setUp({ calls: null });
    expect(radarWorks(all.state, 'green')).toBe(true);
    expect(all.state.guardCalls).toBeNull();
    expectNoHelp(all);
  });

  it("is another faction's", () => {
    expectNoHelp(setUp({ owner: 'red' }));
    const others = setUp({ calls: 'red', owner: 'red' });
    expect(radarWorks(others.state, 'red')).toBe(true);
    expectNoHelp(others);
  });

  it("is Shinsei's, for a group of another opponent's", () => {
    const { state, middle } = setUp();
    state.guardGroups = [middle.group];
    state.units = [...middle.guards];
    const others = addGuardGroup(state, 'red', WEST, LIMITS, 'red');
    const intruder = intruderAt(state, near(WEST, -8));
    runTicks(state, 60);
    expect(others.targetIds).toEqual([intruder.id]);
    expectAtPosts(middle);
  });

  it('is one that does not work', () => {
    const all = setUp();
    all.state.buildings = all.state.buildings.filter((one: Building) => one !== all.plant);
    expectNoHelp(all);
  });

  it('is that of every mission before mission 9', () => {
    for (const [name, { radarCallsGuards }] of Object.entries(SCENARIOS)) {
      const inCity = ['shockTreatment', 'throughTheGardens'].includes(name);
      expect(radarCallsGuards, name).toBe(inCity ? 'green' : undefined);
    }
  });
});
