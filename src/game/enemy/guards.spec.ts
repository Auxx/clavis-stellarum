import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { orderAttack } from '../combat/attack';
import { createMission, type MissionState, tick } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { createUnit, type Unit } from '../units/unit';
import { VALUES } from '../values';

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

/** Red's camp centre on `R` and two guards that stand near it. */
function setup(): Setup {
  const state = createMission({
    scenario: { name: 'test', map: { name: 'test', rows: ROWS }, units: [] },
    seed: 1,
  });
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
    const plant = placeBuilding(state, 'fuelPlant', 'red', 54, 10, { finished: true });
    const range = VALUES.weapons.mainTank.range;
    const shooter = createUnit(state, 'mainTank', 'blue', 55 + range - 0.5, 11);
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
    tank.x = tank.prevX = 36;
    tank.y = tank.prevY = 9.5;
    const shooter = createUnit(state, 'rifleInfantry', 'blue', 32, 9.5);
    expect(away(shooter)).toBeGreaterThan(VALUES.guards.alertRange);
    expect(away(shooter)).toBeLessThan(VALUES.guards.chaseLimit);
    orderAttack(state, shooter, tank);
    runTicks(state, 2);
    expect(tank.health).toBeLessThan(VALUES.units.mainTank.health);
    expect(other.order).toMatchObject({ type: 'attack', targetId: shooter.id });
  });

  it('go back to their posts when no such enemy is left', () => {
    const { state, guards } = setup();
    const intruder = blueAt(state, VALUES.guards.alertRange - 1);
    runTicks(state, 2);
    expect(guards.every((guard) => guard.order?.type === 'attack')).toBe(true);
    intruder.health = 0;
    runTicks(state, 2);
    for (const guard of guards) {
      // Away from the post they walk back; nothing keeps them on the enemy.
      expect(guard.order?.type).not.toBe('attack');
    }
    runTicks(state, 400);
    for (const guard of guards) {
      const post = guard.guardPost as { x: number; y: number };
      expect(Math.hypot(guard.x - post.x, guard.y - post.y)).toBeLessThan(0.5);
      expect(guard.travel).toBeNull();
    }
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
    intruder.x = intruder.prevX = CENTRE.x - VALUES.guards.chaseLimit - 1;
    runTicks(state, 2);
    for (const guard of guards) expect(guard.order?.type).not.toBe('attack');
    expect(state.guardTargets).not.toContain(intruder.id);
  });

  it('keep chasing a unit that is still within 15 tiles, beyond the first 10', () => {
    const { state, guards } = setup();
    const intruder = blueAt(state, VALUES.guards.alertRange - 1);
    runTicks(state, 2);
    intruder.x = intruder.prevX = CENTRE.x - VALUES.guards.chaseLimit + 1;
    runTicks(state, 2);
    for (const guard of guards) {
      expect(guard.order).toMatchObject({ type: 'attack', targetId: intruder.id });
    }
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
