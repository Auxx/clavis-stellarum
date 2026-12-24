import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { type MissionState, tick } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { setup, startRaid } from '../testing/raid-setup';
import { createUnit, type Unit } from '../units/unit';
import { VALUES } from '../values';
import { nearestRaidTarget, routeOf } from './raids';

describe("a raid's target (AC-MIS-002.3)", () => {
  it('is the blue harvester or building nearest to red’s camp when it sets out', () => {
    const state = setup();
    createUnit(state, 'harvester', 'blue', 10.5, 12.5);
    const nearBuilding = placeBuilding(state, 'fuelPlant', 'blue', 20, 5, { finished: true });
    placeBuilding(state, 'fuelPlant', 'blue', 5, 5, { finished: true });
    createUnit(state, 'mainTank', 'blue', 40.5, 12.5);
    startRaid(state, 0);
    expect(state.raids.active[0]?.targetId).toBe(nearBuilding.id);
    expect(nearestRaidTarget(state)).toBe(nearBuilding.id);
  });

  it('is a harvester when that is nearest', () => {
    const state = setup();
    const harvester = createUnit(state, 'harvester', 'blue', 30.5, 12.5);
    placeBuilding(state, 'fuelPlant', 'blue', 5, 5, { finished: true });
    startRaid(state, 0);
    expect(state.raids.active[0]?.targetId).toBe(harvester.id);
  });

  it('is none once the last one is gone: the raiders stand still, and go on when there is a new one', () => {
    const state = setup();
    const target = placeBuilding(state, 'fuelPlant', 'blue', 5, 5, { finished: true });
    const raiders = startRaid(state, 0);
    runTicks(state, 5 * 20);
    target.health = 0;
    runTicks(state, 2);
    expect(state.raids.active[0]?.targetId).toBeNull();
    const places = raiders.map(({ x, y }) => ({ x, y }));
    runTicks(state, 30 * 20);
    raiders.forEach(({ x, y }, i) => {
      expect(Math.hypot(x - (places[i]?.x ?? 0), y - (places[i]?.y ?? 0))).toBeLessThan(1);
    });
    const next = placeBuilding(state, 'fuelPlant', 'blue', 5, 5, { finished: true });
    runTicks(state, 60 * 20);
    expect(state.raids.active[0]?.targetId ?? next.id).toBe(next.id);
    expect(raiders.every(({ x }) => x < 30)).toBe(true);
  });

  it('is none, but the raiders still fire at what comes in range', () => {
    const state = setup();
    const target = placeBuilding(state, 'fuelPlant', 'blue', 5, 5, { finished: true });
    const [first] = startRaid(state, 0) as [Unit];
    runTicks(state, 5 * 20);
    target.health = 0;
    runTicks(state, 2);
    const passer = createUnit(state, 'rifleInfantry', 'blue', first.x - 2, first.y);
    passer.health = 20;
    runTicks(state, 10 * 20);
    expect(passer.health).toBeLessThanOrEqual(0);
  });

  it('is the next one when the target is destroyed', () => {
    const state = setup();
    const first = placeBuilding(state, 'fuelPlant', 'blue', 20, 12, { finished: true });
    const second = placeBuilding(state, 'fuelPlant', 'blue', 10, 12, { finished: true });
    startRaid(state, 0);
    expect(state.raids.active[0]?.targetId).toBe(first.id);
    first.health = 0;
    runTicks(state, 1);
    expect(state.raids.active[0]?.targetId).toBe(second.id);
  });

  it('is reached: raiders go to a target that red cannot see and destroy it', () => {
    const state = setup({ covered: true });
    const target = placeBuilding(state, 'fuelPlant', 'blue', 12, 12, { finished: true });
    target.health = 100;
    // Blue's building is far from red's sight at the start.
    startRaid(state, 0);
    expect(state.raids.active[0]?.targetId).toBe(target.id);
    const raiders = state.units.filter(({ faction }) => faction === 'red');
    runTicks(state, 20);
    for (const unit of raiders) {
      expect(unit.order).toMatchObject({ type: 'move' });
    }
    runTicks(state, 120 * 20);
    expect(state.buildings.some(({ id }) => id === target.id)).toBe(false);
  });

  it('is followed past the marker while red cannot see it, also when it moves', () => {
    const state = setup({ covered: true });
    const target = createUnit(state, 'harvester', 'blue', 5.5, 5.5);
    const raiders = startRaid(state, 0);
    const passed = () => state.raids.active[0]?.passed.length === raiders.length;
    for (let i = 0; i < 60 * 20 && !passed(); i++) tick(state);
    runTicks(state, 5);
    for (const { order } of raiders) expect(order).toEqual({ type: 'move', x: 5.5, y: 5.5 });
    target.x = target.hold.x = 10.5;
    target.y = target.hold.y = 20.5;
    runTicks(state, 1);
    for (const { order } of raiders) expect(order).toEqual({ type: 'move', x: 10.5, y: 20.5 });
  });

  it('attacks the target as soon as red sees it, and does not end the order at once', () => {
    const state = setup({ covered: true });
    const target = placeBuilding(state, 'fuelPlant', 'blue', 30, 10, { finished: true });
    startRaid(state, 0);
    const raiders = state.units.filter(({ faction }) => faction === 'red');
    let attacked = false;
    for (let i = 0; i < 40 * 20 && !attacked; i++) {
      tick(state);
      attacked = raiders.some(
        (unit) => unit.order?.type === 'attack' && unit.order.targetId === target.id,
      );
    }
    expect(attacked).toBe(true);
    runTicks(state, 5);
    expect(raiders.some((unit) => unit.order?.type === 'attack')).toBe(true);
  });
});

describe('the routes (AC-MIS-002.4)', () => {
  it('alternate, the first taking marker 1', () => {
    expect([0, 1, 2, 3, 4].map(routeOf)).toEqual([1, 2, 1, 2, 1]);
    const state = setup();
    placeBuilding(state, 'fuelPlant', 'blue', 5, 12, { finished: true });
    startRaid(state, 0);
    startRaid(state, 1);
    expect(state.raids.active.map(({ route }) => route)).toEqual([1, 2]);
  });

  it('pass through the marker on the way to the target', () => {
    const state = setup();
    const marker = { x: 30.5, y: 3.5 };
    // The direct way from the camp to the target runs far from the marker.
    placeBuilding(state, 'fuelPlant', 'blue', 5, 12, { finished: true });
    const raiders = startRaid(state, 0);
    let nearest = Infinity;
    for (let i = 0; i < 60 * 20; i++) {
      tick(state);
      for (const unit of raiders) {
        nearest = Math.min(nearest, Math.hypot(unit.x - marker.x, unit.y - marker.y));
      }
    }
    expect(nearest).toBeLessThan(3);
    expect(raiders.every(({ x }) => x < 30)).toBe(true);
  });

  it('take route 2 for the second raid', () => {
    const state = setup();
    placeBuilding(state, 'fuelPlant', 'blue', 5, 12, { finished: true });
    const raiders = startRaid(state, 1);
    const marker = { x: 30.5, y: 20.5 };
    let nearest = Infinity;
    for (let i = 0; i < 60 * 20; i++) {
      tick(state);
      for (const unit of raiders) {
        nearest = Math.min(nearest, Math.hypot(unit.x - marker.x, unit.y - marker.y));
      }
    }
    expect(nearest).toBeLessThan(3);
  });
});

describe('on the way (AC-MIS-002.3)', () => {
  /** Marks whether any raider has ever had an attack order on each id. */
  function watchAttacks(state: MissionState, raiders: Unit[], ticks: number): Set<number> {
    const attacked = new Set<number>();
    for (let i = 0; i < ticks; i++) {
      tick(state);
      for (const { order } of raiders) if (order?.type === 'attack') attacked.add(order.targetId);
    }
    return attacked;
  }

  it('attack blue units that they meet, then go on to the target', () => {
    const state = setup();
    // The target is near red's camp, so the way by the marker is a detour past the rifleman.
    const target = placeBuilding(state, 'fuelPlant', 'blue', 40, 16, { finished: true });
    const bystander = createUnit(state, 'rifleInfantry', 'blue', 31.5, 6.5);
    const raiders = startRaid(state, 2);
    const attacked = watchAttacks(state, raiders, 120 * 20);
    expect(attacked.has(bystander.id)).toBe(true);
    expect(bystander.health).toBeLessThanOrEqual(0);
    expect(attacked.has(target.id)).toBe(true);
  });

  it('attack blue buildings that they meet in range, then go on', () => {
    const state = setup();
    const target = placeBuilding(state, 'fuelPlant', 'blue', 40, 16, { finished: true });
    const bystander = placeBuilding(state, 'waterPump', 'blue', 31, 5, { finished: true });
    bystander.health = 50;
    const raiders = startRaid(state, 2);
    const attacked = watchAttacks(state, raiders, 120 * 20);
    expect(attacked.has(bystander.id)).toBe(true);
    expect(state.buildings.some(({ id }) => id === bystander.id)).toBe(false);
    expect(attacked.has(target.id)).toBe(true);
  });

  it('attack what they meet although red already sees the target', () => {
    // Nothing is covered here, so red sees the target all the time.
    const state = setup();
    const target = placeBuilding(state, 'fuelPlant', 'blue', 5, 3, { finished: true });
    const bystander = createUnit(state, 'rifleInfantry', 'blue', 16.5, 5.5);
    const raiders = startRaid(state, 0);
    const attacked = watchAttacks(state, raiders, 120 * 20);
    expect(attacked.has(bystander.id)).toBe(true);
    expect(bystander.health).toBeLessThanOrEqual(0);
    expect(attacked.has(target.id)).toBe(true);
  });

  it('do not chase an enemy that gets out of range, but go on', () => {
    const state = setup();
    const target = placeBuilding(state, 'fuelPlant', 'blue', 5, 3, { finished: true });
    const bait = createUnit(state, 'harvester', 'blue', 30.5, 6.5);
    const raiders = startRaid(state, 0);
    const one = state.raids.active[0];
    if (one) one.targetId = target.id;
    for (let i = 0; i < 60 * 20; i++) {
      tick(state);
      if (raiders.some(({ order }) => order?.type === 'attack' && order.targetId === bait.id))
        break;
    }
    bait.x = bait.hold.x = 50.5;
    bait.y = bait.hold.y = 20.5;
    runTicks(state, 2);
    for (const { order } of raiders) {
      expect(order).not.toMatchObject({ type: 'attack', targetId: bait.id });
    }
    runTicks(state, 30 * 20);
    expect(raiders.every(({ x }) => x < 30)).toBe(true);
  });

  it('turn from a building to a unit that comes in range, then back to the building', () => {
    const state = setup();
    const target = placeBuilding(state, 'campCentre', 'blue', 5, 10, { finished: true });
    const raiders = startRaid(state, 0);
    const attacks = (id: number) =>
      raiders.every(({ order }) => order?.type === 'attack' && order.targetId === id);
    for (let i = 0; i < 90 * 20 && target.health === VALUES.buildings.campCentre.health; i++) {
      tick(state);
    }
    // Until both stand and fire at it.
    runTicks(state, 5 * 20);
    expect(raiders.every(({ targetId }) => targetId === target.id)).toBe(true);
    const [first] = raiders as [Unit];
    const defender = createUnit(state, 'rifleInfantry', 'blue', first.x + 2, first.y);
    defender.health = 20;
    runTicks(state, 2);
    expect(attacks(defender.id)).toBe(true);
    runTicks(state, 10 * 20);
    expect(defender.health).toBeLessThanOrEqual(0);
    expect(attacks(target.id)).toBe(true);
  });
});

describe('walls (AC-BLD-006.5, AC-BLD-006.6)', () => {
  /** A line of walls down the whole map at column 15, with a gap at rows 18 and 19. */
  function wallOff(state: MissionState) {
    const rows = Array.from({ length: 22 }, (_, i) => i + 1).filter((y) => y !== 18 && y !== 19);
    return rows.map((y) => placeBuilding(state, 'wall', 'blue', 15, y, { finished: true }));
  }

  it('are never what a raid heads for, though any building is', () => {
    const state = setup();
    placeBuilding(state, 'wall', 'blue', 30, 12, { finished: true });
    expect(nearestRaidTarget(state)).toBeNull();
    const plant = placeBuilding(state, 'fuelPlant', 'blue', 5, 12, { finished: true });
    expect(nearestRaidTarget(state)).toBe(plant.id);
  });

  it('are walked round, through the gap', () => {
    const state = setup();
    const target = placeBuilding(state, 'fuelPlant', 'blue', 5, 12, { finished: true });
    const walls = wallOff(state);
    const raiders = startRaid(state, 0);
    const crossings: number[] = [];
    for (let i = 0; i < 60 * 20; i++) {
      tick(state);
      for (const { prevX, x, y } of raiders) if (prevX >= 15.5 && x < 15.5) crossings.push(y);
    }
    expect(crossings).toHaveLength(raiders.length);
    for (const y of crossings) {
      expect(y).toBeGreaterThan(18);
      expect(y).toBeLessThan(20);
    }
    expect(target.health).toBeLessThan(VALUES.buildings.fuelPlant.health);
    // Infantry can't fire while it walks, and it doesn't stop for a wall.
    for (const wall of walls) expect(wall.health).toBe(VALUES.buildings.wall.health);
  });

  it('are fired at in passing only, and only with nothing else in range', () => {
    const state = setup();
    const target = placeBuilding(state, 'fuelPlant', 'blue', 5, 12, { finished: true });
    // It mustn't fall, because raiders without a target stand still.
    target.health = 1e6;
    const ids = new Set(wallOff(state).map(({ id }) => id));
    // Raid 3, which has a main tank.
    const raiders = startRaid(state, 2);
    let atWalls = 0;
    for (let i = 0; i < 75 * 20; i++) {
      tick(state);
      for (const { order, targetId, travel } of raiders) {
        expect(order?.type === 'attack' && ids.has(order.targetId)).toBe(false);
        if (targetId === null || !ids.has(targetId)) continue;
        atWalls++;
        expect(travel).not.toBeNull();
      }
    }
    expect(atWalls).toBeGreaterThan(0);
    expect(target.health).toBeLessThan(1e6);
  });

  it('are fired at by raiders that stand with nothing else in range, until a unit comes', () => {
    const state = setup();
    const target = placeBuilding(state, 'fuelPlant', 'blue', 5, 12, { finished: true });
    const raiders = startRaid(state, 0);
    runTicks(state, 5 * 20);
    // Without a target they stand still.
    target.health = 0;
    runTicks(state, 2 * 20);
    const [first] = raiders as [Unit];
    const x = Math.floor(first.x) - 3;
    const wall = placeBuilding(state, 'wall', 'blue', x, Math.floor(first.y), { finished: true });
    runTicks(state, 3 * 20);
    expect(wall.health).toBeLessThan(VALUES.buildings.wall.health);
    const unit = createUnit(state, 'harvester', 'blue', x + 0.5, first.y + 2);
    runTicks(state, 20);
    const left = wall.health;
    runTicks(state, 2 * 20);
    expect(wall.health).toBe(left);
    expect(unit.health).toBeLessThan(VALUES.units.harvester.health);
  });
});
