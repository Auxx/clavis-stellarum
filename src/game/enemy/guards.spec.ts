import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { orderAttack } from '../combat/attack';
import type { Faction } from '../faction';
import { type MissionState, tick } from '../mission';
import { blockRect } from '../path/blocked-grid';
import { addGuard, addGuardGroup } from '../testing/guards';
import { runTicks } from '../testing/run-ticks';
import { coveredMissionOn, missionOn } from '../testing/units';
import { createUnit, type Unit } from '../units/unit';
import { VALUES } from '../values';
import { canSee } from '../vision';
import { createPatrol, type GuardGroup } from './guards';

/** 60 x 20 tiles of open ground. Blue starts on the left and red's camp is on the right. */
const ROWS = Array.from({ length: 20 }, (_, y) =>
  Array.from({ length: 60 }, (_, x) => {
    if (x === 0 || y === 0 || x === 59 || y === 19) return '#';
    if (x === 2 && y === 10) return 'B';
    if (x === 45 && y === 10) return 'R';
    return '.';
  }).join(''),
);

const CENTRE = { x: 46.5, y: 11.5 };

interface Setup {
  state: MissionState;
  group: GuardGroup;
  guards: Unit[];
}

/**
 * Red's camp centre on `R`, with one group of two guards round it. Everything is in sight, unless
 * the map is covered.
 */
function setup({ covered = false } = {}): Setup {
  const state = covered ? coveredMissionOn(...ROWS) : missionOn(...ROWS);
  placeBuilding(state, 'campCentre', 'red', 45, 10, { finished: true });
  const group = addGuardGroup(state, 'camp', CENTRE);
  const guards = [
    addGuard(state, group, 'mainTank', 42.5, 9.5),
    addGuard(state, group, 'rifleInfantry', 42.5, 13.5),
  ];
  return { state, group, guards };
}

/** A blue tank at a distance from the middle of the camp centre, to its west. */
function blueAt(state: MissionState, distance: number): Unit {
  return createUnit(state, 'mainTank', 'blue', CENTRE.x - distance, CENTRE.y);
}

const away = (unit: Unit, from = CENTRE) => Math.hypot(unit.x - from.x, unit.y - from.y);

/** Puts a unit elsewhere on its row, and makes that the place it keeps to. */
function putAt(unit: Unit, x: number): void {
  unit.x = unit.prevX = unit.hold.x = x;
}

/** How far a guard is from its post. */
const fromPost = (guard: Unit) => away(guard, guard.guardPost);

describe("red's guards defending (AC-MIS-002.5)", () => {
  it('stay at their posts while no enemy is near', () => {
    const { state, guards } = setup();
    blueAt(state, VALUES.guards.alertRange + 2);
    runTicks(state, 40);
    for (const guard of guards) {
      expect(guard.order).toBeNull();
      expect(guard.travel).toBeNull();
    }
  });

  it('attack an animal that comes near, and one that bites a building of the camp', () => {
    const { state, group, guards } = setup();
    const near = CENTRE.x - VALUES.guards.alertRange + 1;
    const intruder = createUnit(state, 'nipper', 'wildlife', near, CENTRE.y);
    tick(state);
    for (const guard of guards) {
      expect(guard.order).toMatchObject({ type: 'attack', targetId: intruder.id });
    }
    intruder.health = 0;
    const plant = placeBuilding(state, 'fuelPlant', 'red', 33, 11, { finished: true });
    const biter = createUnit(state, 'nipper', 'wildlife', 32.5, 12);
    runTicks(state, 2);
    expect(plant.health).toBeLessThan(VALUES.buildings.fuelPlant.health);
    expect(group.targetIds).toEqual([biter.id]);
  });

  it('attack a blue unit that comes within 10 tiles of the camp centre', () => {
    const { state, guards } = setup();
    const intruder = blueAt(state, VALUES.guards.alertRange - 1);
    runTicks(state, 2);
    for (const guard of guards) {
      expect(guard.order).toMatchObject({ type: 'attack', targetId: intruder.id });
    }
  });

  it('go out to meet the enemy and destroy it', () => {
    const { state } = setup();
    // Out of range of the guards at their posts.
    const intruder = blueAt(state, VALUES.guards.alertRange - 0.1);
    runTicks(state, 600);
    expect(state.units.includes(intruder)).toBe(false);
  });

  it('attack a blue unit that damages one of red buildings, from further than 10 tiles', () => {
    const { state, guards } = setup();
    const plant = placeBuilding(state, 'fuelPlant', 'red', 50, 10, { finished: true });
    const range = VALUES.weapons.mainTank.range;
    const shooter = createUnit(state, 'mainTank', 'blue', 52 + range - 0.5, 11);
    expect(away(shooter)).toBeGreaterThan(VALUES.guards.alertRange);
    expect(away(shooter)).toBeLessThan(VALUES.guards.chaseLimit);
    runTicks(state, 1);
    orderAttack(state, shooter, plant);
    runTicks(state, 3);
    expect(plant.health).toBeLessThan(VALUES.buildings.fuelPlant.health);
    for (const guard of guards) {
      expect(guard.order).toMatchObject({ type: 'attack', targetId: shooter.id });
    }
  });

  it('attack a blue unit that damages one of them, from further than 10 tiles', () => {
    const { state, guards } = setup();
    const [tank, other] = guards as [Unit, Unit];
    // The tank has gone out, and a rifleman in range of it is far from the camp centre.
    putAt(tank, 36);
    tank.y = tank.prevY = 9.5;
    const shooter = createUnit(state, 'rifleInfantry', 'blue', 32, 9.5);
    expect(away(shooter)).toBeGreaterThan(VALUES.guards.alertRange);
    expect(away(shooter)).toBeLessThan(VALUES.guards.chaseLimit);
    orderAttack(state, shooter, tank);
    runTicks(state, 2);
    expect(tank.health).toBeLessThan(VALUES.units.mainTank.health);
    expect(other.order).toMatchObject({ type: 'attack', targetId: shooter.id });
  });

  /** Lures the guards at least 3 tiles from their posts, with a unit too tough to destroy. */
  function lureOut({ state, guards }: Pick<Setup, 'state' | 'guards'>): Unit {
    const intruder = blueAt(state, VALUES.guards.alertRange - 1);
    runTicks(state, 2);
    putAt(intruder, CENTRE.x - VALUES.guards.chaseLimit + 0.5);
    for (let i = 0; i < 200 && guards.some((guard) => fromPost(guard) < 3); i++) {
      intruder.health = VALUES.units.mainTank.health;
      for (const guard of guards) guard.health = VALUES.units[guard.type].health;
      tick(state);
    }
    for (const guard of guards) expect(fromPost(guard)).toBeGreaterThanOrEqual(3);
    return intruder;
  }

  function expectAtPosts(guards: Unit[]): void {
    for (const guard of guards) {
      expect(fromPost(guard)).toBeLessThan(0.5);
      expect(guard.travel).toBeNull();
    }
  }

  it('go back to their posts when the enemy is destroyed', () => {
    const { state, guards } = setup();
    lureOut({ state, guards }).health = 0;
    runTicks(state, 400);
    expectAtPosts(guards);
  });

  it('go back to their posts when the enemy gets away', () => {
    const { state, guards } = setup();
    const intruder = lureOut({ state, guards });
    putAt(intruder, CENTRE.x - VALUES.guards.chaseLimit - 8);
    runTicks(state, 400);
    expectAtPosts(guards);
  });

  it('go on defending the place when its camp centre is gone, and go back afterwards', () => {
    const { state, guards } = setup();
    state.buildings = [];
    const intruder = lureOut({ state, guards });
    putAt(intruder, 4);
    runTicks(state, 400);
    expectAtPosts(guards);
  });

  it('do not set out for a post that is built over more than once a second', () => {
    const { state, guards } = setup();
    const [tank] = guards as [Unit];
    placeBuilding(state, 'campCentre', 'blue', 41, 8, { finished: true });
    putAt(tank, 36.5);
    let trips = 0;
    let last = tank.travel;
    for (let i = 0; i < 600; i++) {
      tick(state);
      if (tank.travel && tank.travel !== last) trips++;
      last = tank.travel;
    }
    expect(trips).toBeGreaterThan(0);
    expect(trips).toBeLessThanOrEqual(30);
  });

  it('leave units of other factions alone, and units that have no post stand still', () => {
    const { state } = setup();
    const raider = createUnit(state, 'mainTank', 'red', 40, 4);
    createUnit(state, 'rifleInfantry', 'blue', CENTRE.x - 5, CENTRE.y);
    runTicks(state, 2);
    expect(raider.order).toBeNull();
    expect(raider.travel).toBeNull();
  });
});

describe("red's guards giving up (not too far)", () => {
  it('stop chasing a unit that gets more than 15 tiles from the camp centre', () => {
    const { state, group, guards } = setup();
    const intruder = blueAt(state, VALUES.guards.alertRange - 1);
    runTicks(state, 2);
    expect(guards.every((guard) => guard.order?.type === 'attack')).toBe(true);
    // The intruder keeps its distance and is dragged out of the chase limit.
    putAt(intruder, CENTRE.x - VALUES.guards.chaseLimit - 1);
    runTicks(state, 2);
    for (const guard of guards) expect(guard.order?.type).not.toBe('attack');
    expect(group.targetIds).not.toContain(intruder.id);
  });

  it('keep chasing a unit that is still within 15 tiles, beyond the first 10', () => {
    const { state, guards } = setup();
    const intruder = blueAt(state, VALUES.guards.alertRange - 1);
    runTicks(state, 2);
    putAt(intruder, CENTRE.x - VALUES.guards.chaseLimit + 1);
    runTicks(state, 2);
    for (const guard of guards) {
      expect(guard.order).toMatchObject({ type: 'attack', targetId: intruder.id });
    }
  });

  it('turn back when they are themselves more than 15 tiles away, although the enemy is not', () => {
    const { state, group, guards } = setup();
    const [tank] = guards as [Unit];
    const intruder = blueAt(state, VALUES.guards.alertRange - 1);
    runTicks(state, 2);
    putAt(tank, CENTRE.x - VALUES.guards.chaseLimit - 2);
    runTicks(state, 1);
    expect(group.targetIds).toContain(intruder.id);
    expect(tank.order).toMatchObject({ type: 'move', x: 42.5, y: 9.5 });
  });

  it('never get more than 15 tiles from the camp centre', () => {
    const { state, guards } = setup();
    const intruder = blueAt(state, VALUES.guards.alertRange - 1);
    // A fast runner that flees west for a long time.
    for (let i = 0; i < 600; i++) {
      intruder.x -= 0.05;
      intruder.prevX = intruder.x;
      tick(state);
      for (const guard of guards) {
        expect(away(guard)).toBeLessThanOrEqual(VALUES.guards.chaseLimit + 1);
      }
    }
  });
});

describe("red's guards and an enemy that red can't see (AC-MIS-002.5, AC-MAP-003.4)", () => {
  /** A blue tank that fires at a fuel plant from beyond what red sees. */
  function snipe() {
    const { state, group, guards } = setup({ covered: true });
    const plant = placeBuilding(state, 'fuelPlant', 'red', 53, 10, { finished: true });
    const shooter = createUnit(state, 'mainTank', 'blue', 57, 15.5);
    tick(state);
    orderAttack(state, shooter, plant);
    for (let i = 0; i < 60 && group.targetIds.length === 0; i++) tick(state);
    expect(group.targetIds).toEqual([shooter.id]);
    expect(canSee(state, 'red', shooter)).toBe(false);
    return { state, guards, shooter };
  }

  it('go to where it is, and attack once they see it', () => {
    const { state, guards, shooter } = snipe();
    const [tank] = guards as [Unit];
    runTicks(state, 20);
    expect(tank.order).toMatchObject({ type: 'move', x: shooter.x, y: shooter.y });
    for (let i = 0; i < 400 && tank.order?.type !== 'attack'; i++) {
      shooter.health = VALUES.units.mainTank.health;
      tick(state);
    }
    expect(tank.order).toMatchObject({ type: 'attack', targetId: shooter.id });
    expect(canSee(state, 'red', shooter)).toBe(true);
  });

  it('go back to their posts when it leaves before they have seen it', () => {
    const { state, guards, shooter } = snipe();
    runTicks(state, 40);
    shooter.order = null;
    putAt(shooter, 5);
    runTicks(state, 400);
    for (const guard of guards) {
      expect(fromPost(guard)).toBeLessThan(0.5);
      expect(guard.travel).toBeNull();
    }
  });

  it('go after it as it moves, and turn back at once when it gets away', () => {
    const { state, guards, shooter } = snipe();
    const [tank] = guards as [Unit];
    runTicks(state, 20);
    shooter.order = null;
    shooter.y = shooter.prevY = shooter.hold.y = 17.5;
    state.vision.red.watchers.fill(0);
    runTicks(state, 20);
    expect(tank.order).toMatchObject({ type: 'move', x: shooter.x, y: 17.5 });
    putAt(shooter, 5);
    tick(state);
    expect(tank.order).toMatchObject({ type: 'move', x: 42.5, y: 9.5 });
  });

  it('do not set out more than once a second', () => {
    const { state, guards, shooter } = snipe();
    const [tank] = guards as [Unit];
    // Walled in, so that no guard gets near.
    blockRect(state.blocked, { x: 50, y: 1, width: 1, height: 18 });
    const run = (ticks: number) => {
      let trips = 0;
      let last = tank.travel;
      for (let i = 0; i < ticks; i++) {
        shooter.health = VALUES.units.mainTank.health;
        tick(state);
        if (tank.travel && tank.travel !== last) trips++;
        last = tank.travel;
      }
      return trips;
    };
    // Long enough to get to the wall, from where every trip ends at once.
    run(300);
    const trips = run(200);
    expect(trips).toBeGreaterThan(0);
    expect(trips).toBeLessThanOrEqual(10);
  });
});

describe("what red's guards see (AC-ENC-002.5, AC-BLD-007.1)", () => {
  /** Within the alert range, on the far side from the guards, where the camp centre sees nothing. */
  const HIDDEN = { x: 56, y: 11.5 };

  function hide() {
    const { state, group, guards } = setup({ covered: true });
    const intruder = createUnit(state, 'harvester', 'blue', HIDDEN.x, HIDDEN.y);
    expect(away(intruder)).toBeLessThan(VALUES.guards.alertRange);
    return { state, group, guards, intruder };
  }

  it('is not a unit near them that nobody sees and that hurt nobody', () => {
    const { state, group, guards, intruder } = hide();
    runTicks(state, 60);
    expect(canSee(state, 'red', intruder)).toBe(false);
    expect(group.targetIds).toEqual([]);
    for (const guard of guards) {
      expect(guard.order).toBeNull();
      expect(guard.travel).toBeNull();
    }
  });

  it('is a unit near them that only a building sees', () => {
    const { state, group, guards, intruder } = hide();
    placeBuilding(state, 'fuelPlant', 'red', 55, 14, { finished: true });
    tick(state);
    expect(group.targetIds).toEqual([intruder.id]);
    for (const guard of guards) {
      expect(away(guard, intruder)).toBeGreaterThan(VALUES.units[guard.type].vision + 1);
      expect(guard.order).toMatchObject({ type: 'attack', targetId: intruder.id });
    }
  });

  it('is not a unit beyond the alert range that a building sees', () => {
    const { state, group } = setup({ covered: true });
    placeBuilding(state, 'gunTurret', 'red', 34, 2, { finished: true });
    const passing = createUnit(state, 'harvester', 'blue', 34.5, 5.5);
    expect(away(passing)).toBeGreaterThan(VALUES.guards.alertRange);
    expect(away(passing)).toBeLessThan(VALUES.guards.chaseLimit);
    tick(state);
    expect(canSee(state, 'red', passing)).toBe(true);
    expect(group.targetIds).toEqual([]);
  });

  it('is still a target when it gets out of sight, until it is beyond the chase limit', () => {
    const { state, group, intruder } = hide();
    putAt(intruder, CENTRE.x - 6);
    tick(state);
    expect(group.targetIds).toEqual([intruder.id]);
    putAt(intruder, HIDDEN.x);
    tick(state);
    expect(canSee(state, 'red', intruder)).toBe(false);
    expect(group.targetIds).toEqual([intruder.id]);
    putAt(intruder, CENTRE.x - VALUES.guards.chaseLimit - 1);
    tick(state);
    expect(group.targetIds).toEqual([]);
  });
});

describe("two groups of red's guards (AC-ENC-001.6)", () => {
  const WEST = { x: 20.5, y: 10.5 };
  const EAST = { x: 45.5, y: 10.5 };

  /** Two groups without a building, each with a tank and a squad at its middle. */
  function twoGroups(limits = { alertRange: 6, chaseLimit: 15 }) {
    const state = missionOn(...ROWS);
    const make = (name: string, middle: typeof WEST) => {
      const group = addGuardGroup(state, name, middle, limits);
      const guards = [
        addGuard(state, group, 'mainTank', middle.x, middle.y - 2),
        addGuard(state, group, 'rifleInfantry', middle.x, middle.y + 2),
      ];
      return { group, guards };
    };
    return { state, west: make('west', WEST), east: make('east', EAST) };
  }

  const expectAfter = (guards: Unit[], { id }: Unit) => {
    for (const guard of guards) expect(guard.order).toMatchObject({ type: 'attack', targetId: id });
  };
  const expectUnmoved = (guards: Unit[]) => {
    for (const guard of guards) {
      expect(guard.order).toBeNull();
      expect(fromPost(guard)).toBeLessThan(0.01);
    }
  };

  it('do not come for each other, and each goes back to its own posts', () => {
    const { state, west, east } = twoGroups();
    const intruder = createUnit(state, 'harvester', 'blue', WEST.x - 5.9, WEST.y);
    tick(state);
    expect(west.group.targetIds).toEqual([intruder.id]);
    expect(east.group.targetIds).toEqual([]);
    expectAfter(west.guards, intruder);
    // Out of range of the squad, so that it leaves its post.
    putAt(intruder, WEST.x - 14);
    for (let i = 0; i < 100; i++) {
      intruder.health = 1e6;
      tick(state);
      expectUnmoved(east.guards);
    }
    expect(west.guards.some((guard) => fromPost(guard) > 2)).toBe(true);
    intruder.health = 0;
    runTicks(state, 400);
    for (const guard of [...west.guards, ...east.guards]) {
      expect(fromPost(guard)).toBeLessThan(0.5);
      expect(guard.travel).toBeNull();
    }
  });

  it('each fight their own intruder at the same time', () => {
    const { state, west, east } = twoGroups();
    const first = createUnit(state, 'harvester', 'blue', WEST.x - 5, WEST.y);
    const second = createUnit(state, 'harvester', 'blue', EAST.x + 5, EAST.y);
    tick(state);
    expectAfter(west.guards, first);
    expectAfter(east.guards, second);
  });

  it('go after whoever damages a guard of their own group only', () => {
    const { state, west, east } = twoGroups();
    const [tank, squad] = west.guards as [Unit, Unit];
    putAt(tank, WEST.x - 9);
    const shooter = createUnit(state, 'mainTank', 'blue', WEST.x - 12, tank.y);
    orderAttack(state, shooter, tank);
    runTicks(state, 2);
    expect(tank.health).toBeLessThan(VALUES.units.mainTank.health);
    expect(squad.order).toMatchObject({ type: 'attack', targetId: shooter.id });
    expectUnmoved(east.guards);
  });

  it('go after who destroyed one of them, in the same tick', () => {
    const { state, west } = twoGroups();
    const [tank, squad] = west.guards as [Unit, Unit];
    putAt(tank, WEST.x - 9);
    tank.health = 1;
    const shooter = createUnit(state, 'mainTank', 'blue', WEST.x - 12, tank.y);
    orderAttack(state, shooter, tank);
    for (let i = 0; i < 40 && state.units.includes(tank); i++) tick(state);
    expect(state.units).not.toContain(tank);
    expect(squad.order).toMatchObject({ type: 'attack', targetId: shooter.id });
  });

  it('go after whoever damages a building that is nearer to them than to the other group', () => {
    const { state, west, east } = twoGroups();
    // Within the chase limit of both, as the shooter is.
    const plant = placeBuilding(state, 'fuelPlant', 'red', 33, 9, { finished: true });
    const shooter = createUnit(state, 'mainTank', 'blue', 33.5, 14.5);
    runTicks(state, 2);
    expect(plant.health).toBeLessThan(VALUES.buildings.fuelPlant.health);
    expect(away(shooter, WEST)).toBeLessThan(west.group.chaseLimit);
    expect(west.group.targetIds).toEqual([]);
    expect(east.group.targetIds).toEqual([shooter.id]);
    expectUnmoved(west.guards);
    expectAfter(east.guards, shooter);
  });

  it('go after nobody who damages a building beyond the chase limit of every group', () => {
    const { state, west, east } = twoGroups({ alertRange: 6, chaseLimit: 10 });
    const plant = placeBuilding(state, 'fuelPlant', 'red', 31, 10, { finished: true });
    const shooter = createUnit(state, 'mainTank', 'blue', 29, 10.5);
    runTicks(state, 2);
    expect(plant.health).toBeLessThan(VALUES.buildings.fuelPlant.health);
    expect(away(shooter, WEST)).toBeLessThan(west.group.chaseLimit);
    expect([west.group.targetIds, east.group.targetIds]).toEqual([[], []]);
    expectUnmoved([...west.guards, ...east.guards]);
  });

  it('each keep to their own limits', () => {
    const { state, west, east } = twoGroups();
    east.group.alertRange = 9;
    createUnit(state, 'harvester', 'blue', WEST.x - 8, WEST.y);
    const second = createUnit(state, 'harvester', 'blue', EAST.x + 8, EAST.y);
    tick(state);
    expect(west.group.targetIds).toEqual([]);
    expect(east.group.targetIds).toEqual([second.id]);
  });
});

describe("guards near a harvester of their faction's (plan 0.7.0-11)", () => {
  const FIELD = { x: 20.5, y: 10.5 };
  const LIMITS = { alertRange: 5, chaseLimit: 10 };

  /** A group whose alert range the attacker stays out of, and a harvester that it hits. */
  function attacked({ apart = 0, faction = 'green' }: { apart?: number; faction?: Faction } = {}) {
    const state = missionOn(...ROWS);
    const group = addGuardGroup(state, 'field', FIELD, LIMITS, faction);
    const guard = addGuard(state, group, 'mainTank', FIELD.x, FIELD.y);
    const harvester = createUnit(state, 'harvester', 'green', FIELD.x + 5 + apart, FIELD.y);
    const attacker = createUnit(state, 'mainTank', 'blue', FIELD.x + 8.5 + apart, FIELD.y);
    orderAttack(state, attacker, harvester);
    return { state, group, guard, harvester, attacker };
  }

  it('go after whoever hits it, further away than they notice an enemy', () => {
    const { state, group, guard, harvester, attacker } = attacked();
    const full = harvester.health;
    runTicks(state, 3);
    expect(harvester.health).toBeLessThan(full);
    expect(group.targetIds).toEqual([attacker.id]);
    expect(guard.order).toMatchObject({ type: 'attack', targetId: attacker.id });
  });

  it('go after a nipper that bites it', () => {
    const { state, group, harvester, attacker } = attacked();
    state.units = state.units.filter((unit) => unit !== attacker);
    const nipper = createUnit(state, 'nipper', 'wildlife', harvester.x + 0.9, harvester.y);
    runTicks(state, 10);
    expect(group.targetIds).toEqual([nipper.id]);
  });

  it('go after whoever destroys it with one hit', () => {
    const { state, group, harvester, attacker } = attacked();
    harvester.health = 1;
    while (state.units.includes(harvester) && state.tick < 20) tick(state);
    expect(state.units).not.toContain(harvester);
    expect(group.targetIds).toEqual([attacker.id]);
  });

  it('stay when another unit without a post is hit', () => {
    const { state, group, harvester, attacker } = attacked();
    state.units = state.units.filter((unit) => unit !== harvester);
    const raider = createUnit(state, 'mainTank', 'green', harvester.x, harvester.y);
    orderAttack(state, attacker, raider);
    const full = raider.health;
    runTicks(state, 3);
    expect(raider.health).toBeLessThan(full);
    expect(group.targetIds).toEqual([]);
  });

  it('stay when it is hit just beyond their chase limit by somebody within it', () => {
    const { state, group, harvester, attacker } = attacked();
    putAt(harvester, FIELD.x + LIMITS.chaseLimit + 0.5);
    putAt(attacker, FIELD.x + LIMITS.chaseLimit - 2);
    const full = harvester.health;
    runTicks(state, 3);
    expect(harvester.health).toBeLessThan(full);
    expect(group.targetIds).toEqual([]);
  });

  it('stay when it is hit beyond their chase limit', () => {
    const { state, group, guard, harvester } = attacked({ apart: 12 });
    const full = harvester.health;
    runTicks(state, 10);
    expect(harvester.health).toBeLessThan(full);
    expect(group.targetIds).toEqual([]);
    expect(guard.order).toBeNull();
  });

  it('come as a patrol too, together with those of the field', () => {
    const { state, group, attacker } = attacked();
    const patrol = addGuardGroup(state, 'patrol', { x: 24.5, y: 14.5 }, LIMITS, 'green');
    patrol.patrol = createPatrol(
      [
        { x: 24.5, y: 14.5 },
        { x: 14.5, y: 14.5 },
      ],
      patrol,
    );
    addGuard(state, patrol, 'rifleInfantry', 24.5, 14.5);
    // Nobody sees the attacker by coming near: it stands out of the alert range of both.
    patrol.alertRange = 1;
    runTicks(state, 3);
    expect(group.targetIds).toEqual([attacker.id]);
    expect(patrol.targetIds).toEqual([attacker.id]);
  });

  it("leave a harvester of another faction's alone", () => {
    const { state, group } = attacked({ faction: 'red' });
    group.alertRange = 1;
    runTicks(state, 3);
    expect(group.targetIds).toEqual([]);
  });
});

describe('guards and artillery beyond their chase limit (D-60.20)', () => {
  const PLACE = { x: 45.5, y: 10.5 };
  const LIMITS = { alertRange: 6, chaseLimit: 10 };
  /** The largest building is 4 x 4 tiles, and artillery reaches its corner. */
  const FURTHEST = LIMITS.chaseLimit + VALUES.weapons.artillery.range + Math.hypot(2, 2);

  /** A tank that guards a plant, which a unit of the player's fires at from this far from its middle. */
  function shelled(type: 'artillery' | 'mainTank', apart: number) {
    const state = missionOn(...ROWS);
    const group = addGuardGroup(state, 'place', PLACE, LIMITS);
    const guard = addGuard(state, group, 'mainTank', PLACE.x, PLACE.y);
    const plant = placeBuilding(state, 'fuelPlant', 'red', 36, 10, { finished: true });
    const shooter = createUnit(state, type, 'blue', PLACE.x - apart, 11);
    orderAttack(state, shooter, plant);
    for (let i = 0; plant.health === VALUES.buildings.fuelPlant.health; i++) {
      if (i > 200) throw new Error('it was not hit');
      tick(state);
    }
    return { state, group, guard, shooter };
  }

  it('go after it, all the way until it is destroyed, and go back', () => {
    const { state, group, guard, shooter } = shelled('artillery', 18);
    expect(group.targetIds).toEqual([shooter.id]);
    let furthest = 0;
    for (let i = 0; state.units.includes(shooter); i++) {
      if (i > 1200) throw new Error('it is still there');
      tick(state);
      furthest = Math.max(furthest, away(guard, PLACE));
    }
    expect(furthest).toBeGreaterThan(LIMITS.chaseLimit);
    runTicks(state, 400);
    expect(fromPost(guard)).toBeLessThan(0.5);
  });

  it('give it up where it could hit nothing of theirs any more', () => {
    const { state, group, guard, shooter } = shelled('artillery', 18);
    putAt(shooter, PLACE.x - FURTHEST + 0.1);
    tick(state);
    expect(group.targetIds).toEqual([shooter.id]);
    putAt(shooter, PLACE.x - FURTHEST - 0.1);
    tick(state);
    expect(group.targetIds).toEqual([]);
    expect(guard.order?.type).not.toBe('attack');
  });

  it('go after it when it hits the outermost building from as far as it can', () => {
    const state = missionOn(...ROWS);
    const edge = addGuardGroup(state, 'edge', PLACE, LIMITS);
    const plant = placeBuilding(state, 'fuelPlant', 'red', 35, 10, { finished: true });
    // The middle of the plant is 9.5 tiles out.
    const artillery = createUnit(state, 'artillery', 'blue', 35 - 9.9, 11);
    expect(away(artillery, PLACE)).toBeGreaterThan(20);
    orderAttack(state, artillery, plant);
    for (let i = 0; plant.health === VALUES.buildings.fuelPlant.health; i++) {
      if (i > 200) throw new Error('it was not hit');
      tick(state);
    }
    expect(edge.targetIds).toEqual([artillery.id]);
  });

  it('go on after it when they are after another unit too', () => {
    const { state, group, guard, shooter } = shelled('artillery', 18);
    shooter.health = 1e6;
    for (let i = 0; away(guard, PLACE) <= LIMITS.chaseLimit; i++) {
      if (i > 400) throw new Error('it does not come');
      tick(state);
    }
    // The first of the targets, whose limit is the nearer one.
    const second = createUnit(state, 'harvester', 'blue', PLACE.x + 5, PLACE.y);
    state.units = [second, ...state.units.filter((unit) => unit !== second)];
    runTicks(state, 5);
    expect(group.targetIds).toEqual([second.id, shooter.id]);
    expect(guard.order).toMatchObject({ type: 'attack', targetId: shooter.id });
  });

  it('go after it as a patrol too', () => {
    const state = missionOn(...ROWS);
    const group = addGuardGroup(state, 'patrol', PLACE, LIMITS);
    group.patrol = createPatrol([PLACE, { x: PLACE.x, y: PLACE.y + 4 }], PLACE);
    const guard = addGuard(state, group, 'mainTank', PLACE.x, PLACE.y);
    const harvester = createUnit(state, 'harvester', 'red', PLACE.x - 9, PLACE.y);
    const artillery = createUnit(state, 'artillery', 'blue', PLACE.x - 18, PLACE.y);
    orderAttack(state, artillery, harvester);
    for (let i = 0; group.targetIds.length === 0; i++) {
      if (i > 200) throw new Error('nobody notices');
      tick(state);
    }
    expect(guard.order).toMatchObject({ type: 'attack', targetId: artillery.id });
  });

  it('do not go after it when it only stands there', () => {
    const state = missionOn(...ROWS);
    const group = addGuardGroup(state, 'place', PLACE, LIMITS);
    const guard = addGuard(state, group, 'mainTank', PLACE.x, PLACE.y);
    createUnit(state, 'artillery', 'blue', PLACE.x - 15, 11);
    runTicks(state, 60);
    expect(group.targetIds).toEqual([]);
    expect(guard.order).toBeNull();
  });

  it('do not go after another unit that fires from there', () => {
    const { group, guard } = shelled('mainTank', LIMITS.chaseLimit + 1.5);
    expect(group.targetIds).toEqual([]);
    expect(guard.order).toBeNull();
  });
});
