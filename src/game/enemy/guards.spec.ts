import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { orderAttack } from '../combat/attack';
import { type MissionState, tick } from '../mission';
import { blockRect } from '../path/blocked-grid';
import { runTicks } from '../testing/run-ticks';
import { coveredMissionOn, missionOn } from '../testing/units';
import { createUnit, type Unit } from '../units/unit';
import { VALUES } from '../values';
import { canSee } from '../vision';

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
  guards: Unit[];
}

/**
 * Red's camp centre on `R` and two guards that stand near it. Everything is in sight, unless
 * the map is covered.
 */
function setup({ covered = false } = {}): Setup {
  const state = covered ? coveredMissionOn(...ROWS) : missionOn(...ROWS);
  placeBuilding(state, 'campCentre', 'red', 45, 10, { finished: true });
  const guards = [
    createUnit(state, 'mainTank', 'red', 42.5, 9.5),
    createUnit(state, 'rifleInfantry', 'red', 42.5, 13.5),
  ];
  for (const guard of guards) guard.guardPost = { x: guard.x, y: guard.y };
  return { state, guards };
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
    const { state, guards } = setup();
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
    expect(state.guardTargets).toEqual([biter.id]);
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
  function lureOut({ state, guards }: Setup): Unit {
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

  it('go back to their posts when the camp centre is destroyed during a chase', () => {
    const { state, guards } = setup();
    const intruder = lureOut({ state, guards });
    state.buildings = [];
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

  it('do nothing once the camp centre is gone', () => {
    const { state, guards } = setup();
    state.buildings = [];
    blueAt(state, 3);
    runTicks(state, 2);
    for (const guard of guards) expect(guard.order).toBeNull();
  });
});

describe("red's guards giving up (not too far)", () => {
  it('stop chasing a unit that gets more than 15 tiles from the camp centre', () => {
    const { state, guards } = setup();
    const intruder = blueAt(state, VALUES.guards.alertRange - 1);
    runTicks(state, 2);
    expect(guards.every((guard) => guard.order?.type === 'attack')).toBe(true);
    // The intruder keeps its distance and is dragged out of the chase limit.
    putAt(intruder, CENTRE.x - VALUES.guards.chaseLimit - 1);
    runTicks(state, 2);
    for (const guard of guards) expect(guard.order?.type).not.toBe('attack');
    expect(state.guardTargets).not.toContain(intruder.id);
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
    const { state, guards } = setup();
    const [tank] = guards as [Unit];
    const intruder = blueAt(state, VALUES.guards.alertRange - 1);
    runTicks(state, 2);
    putAt(tank, CENTRE.x - VALUES.guards.chaseLimit - 2);
    runTicks(state, 1);
    expect(state.guardTargets).toContain(intruder.id);
    expect(tank.order).toMatchObject({ type: 'move', ...tank.guardPost });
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
    const { state, guards } = setup({ covered: true });
    const plant = placeBuilding(state, 'fuelPlant', 'red', 53, 10, { finished: true });
    const shooter = createUnit(state, 'mainTank', 'blue', 57, 15.5);
    tick(state);
    orderAttack(state, shooter, plant);
    for (let i = 0; i < 60 && state.guardTargets.length === 0; i++) tick(state);
    expect(state.guardTargets).toEqual([shooter.id]);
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
    expect(tank.order).toMatchObject({ type: 'move', ...tank.guardPost });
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
