import { describe, expect, it } from 'vitest';
import { type Building, footprintOf, middleOf, placeBuilding } from '../buildings/building';
import type { Command } from '../commands';
import type { Faction } from '../faction';
import { type MissionState, tick } from '../mission';
import { freeRect } from '../path/blocked-grid';
import { runTicks } from '../testing/run-ticks';
import { coveredMissionOn, deepestOverlap, runUntilStill } from '../testing/units';
import { createUnit, type FactionUnit, type Unit } from '../units/unit';
import { VALUES } from '../values';
import { canSee, isPlaceInSight } from '../vision';

/** 40 by 9 tiles of open ground, where each faction sees only what its own can see. */
const setUp = () =>
  coveredMissionOn(
    `B${'.'.repeat(39)}`,
    ...Array<string>(7).fill('.'.repeat(40)),
    `${'.'.repeat(39)}R`,
  );

const order = (unit: FactionUnit, targetId: number): Command => ({
  type: 'attack',
  faction: unit.faction,
  unitIds: [unit.id],
  targetId,
});

describe('enemies out of sight (AC-MAP-003.4)', () => {
  it('are not attacked on order, unless it is a building that is remembered', () => {
    const state = setUp();
    const tank = createUnit(state, 'mainTank', 'blue', 5.5, 4.5);
    const unit = createUnit(state, 'harvester', 'red', 20.5, 4.5);
    const building = placeBuilding(state, 'barracks', 'red', 25, 4, { finished: true });
    tick(state);
    tick(state, [order(tank, unit.id)]);
    expect(tank).toMatchObject({ order: null, travel: null });
    tick(state, [order(tank, building.id)]);
    expect(tank).toMatchObject({ order: null, travel: null });
  });

  it('are attacked on order while anyone of the faction sees them', () => {
    const state = setUp();
    const tank = createUnit(state, 'mainTank', 'blue', 5.5, 4.5);
    createUnit(state, 'harvester', 'blue', 18.5, 4.5);
    const target = createUnit(state, 'mobileCamp', 'red', 21.5, 4.5);
    tick(state);
    tick(state, [order(tank, target.id)]);
    expect(tank.order).toMatchObject({ type: 'attack', targetId: target.id });
  });

  it('count as seen from where units are after they moved in the same tick', () => {
    const state = setUp();
    const scout = createUnit(state, 'harvester', 'blue', 14.99, 4.5);
    const tank = createUnit(state, 'mainTank', 'blue', 5.5, 4.5);
    const target = createUnit(state, 'mobileCamp', 'red', 19.5, 4.5);
    tick(state);
    expect(canSee(state, 'blue', target)).toBe(false);
    // The scout crosses into the tile from which it sees the target.
    tank.order = { type: 'attack', targetId: target.id, remembered: null, chase: null };
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [scout.id], x: 17.5, y: 4.5 }]);
    expect(Math.floor(scout.x)).toBe(15);
    expect(tank.order).toMatchObject({ type: 'attack' });
  });

  it('are not chosen as a target, even in range', () => {
    const state = setUp();
    // A weapon in range of what its owner doesn't see doesn't come about in the game, so
    // the unit is made blind.
    const squad = createUnit(state, 'rifleInfantry', 'blue', 5.5, 4.5);
    const target = createUnit(state, 'harvester', 'red', 8.5, 4.5);
    tick(state);
    expect(squad.targetId).toBe(target.id);
    state.vision.blue.watchers.fill(0);
    squad.nextShotTick = 0;
    tick(state);
    expect(squad.targetId).toBeNull();
  });

  it('end an attack order (AC-UNT-004.1)', () => {
    const state = setUp();
    const squad = createUnit(state, 'rifleInfantry', 'blue', 5.5, 4.5);
    // Faster than the squad, and too tough to fall before it is away.
    const target = createUnit(state, 'mainTank', 'red', 11.5, 4.5);
    tick(state);
    tick(state, [
      order(squad, target.id),
      { type: 'move', faction: 'red', unitIds: [target.id], x: 38.5, y: 4.5 },
    ]);
    expect(squad.order).toMatchObject({ type: 'attack' });
    for (let i = 0; i < 400 && squad.order; i++) {
      squad.health = VALUES.units.rifleInfantry.health;
      tick(state);
    }
    expect(squad).toMatchObject({ order: null, travel: null, targetId: null });
    expect(target.x - squad.x).toBeGreaterThan(VALUES.units.rifleInfantry.vision);
    const { x } = squad;
    runTicks(state, 40);
    expect(squad.x).toBe(x);
  });
});

describe('a building that is only remembered (AC-CTL-002.7, D-27.4)', () => {
  /** A finished red barracks that blue remembers but doesn't see, and how to add blue's tanks. */
  function remembered() {
    const state = setUp();
    const target = placeBuilding(state, 'barracks', 'red', 25, 4, { finished: true });
    const scout = addScout(state);
    tick(state);
    expect(canSee(state, 'blue', target)).toBe(true);
    remove(state, scout);
    tick(state);
    expect(canSee(state, 'blue', target)).toBe(false);
    const tank = (x = 5.5, y = 4.5) => createUnit(state, 'mainTank', 'blue', x, y);
    return { state, target, tank };
  }

  /** A unit without a weapon that sees the barracks. */
  const addScout = (state: MissionState, faction: Faction = 'blue') =>
    createUnit(state, 'harvester', faction, 23.5, 7.5);

  function remove(state: MissionState, unit: Unit): void {
    state.units = state.units.filter((other) => other !== unit);
  }

  /** Has a building disappear without a trace, which no weapon can do yet. */
  function takeAway(state: MissionState, building: Building): void {
    state.buildings = state.buildings.filter((other) => other !== building);
    freeRect(state.blocked, footprintOf(building));
  }

  const place = { type: 'barracks', x: 25, y: 4 };
  const fired = (state: MissionState) => state.events.filter(({ type }) => type === 'fired');

  /** Runs until blue sees where the barracks stood, checking each tick before that. */
  function runUntilSeen(state: MissionState, check: () => void): void {
    for (let i = 0; i < 1000; i++) {
      tick(state);
      if (isPlaceInSight(state, 'blue', { type: 'barracks', x: 25, y: 4 })) return;
      check();
    }
    throw new Error('never seen');
  }

  it('is attacked on order, and the order keeps where it stood', () => {
    const { state, target, tank } = remembered();
    const attacker = tank();
    tick(state, [order(attacker, target.id)]);
    expect(attacker.order).toMatchObject({
      type: 'attack',
      targetId: target.id,
      remembered: place,
    });
    expect(attacker.travel).toMatchObject(middleOf(target));
    expect(JSON.parse(JSON.stringify(attacker.order))).toEqual(attacker.order);
  });

  it('is attacked on order by red too', () => {
    const state = setUp();
    const target = placeBuilding(state, 'barracks', 'blue', 25, 4, { finished: true });
    const scout = addScout(state, 'red');
    tick(state);
    remove(state, scout);
    const attacker = createUnit(state, 'mainTank', 'red', 5.5, 4.5);
    tick(state);
    expect(canSee(state, 'red', target)).toBe(false);
    tick(state, [order(attacker, target.id)]);
    expect(attacker.order).toMatchObject({ type: 'attack', remembered: place });
  });

  it.each([
    ['already gone', 0],
    ['gone a while later', 30],
  ])('is gone to by the same way when it is %s', (_, goneAfter) => {
    /** Where units from different sides are in each tick, until blue sees the place. */
    const ways = (isGone: boolean) => {
      const { state, target, tank } = remembered();
      const units = [tank(5.5, 1.5), tank(8.5, 7.5), tank(38.5, 1.5)];
      const seen: unknown[] = [];
      for (let ticks = 0; ticks < 1000; ticks++) {
        if (isGone && ticks === goneAfter) takeAway(state, target);
        tick(state, ticks === 0 ? units.map((unit) => order(unit, target.id)) : []);
        if (isPlaceInSight(state, 'blue', target)) return seen;
        seen.push(units.map(({ x, y, hullAngle }) => ({ x, y, hullAngle })));
      }
      throw new Error('never seen');
    };
    const standing = ways(false);
    expect(standing.length).toBeGreaterThan(goneAfter);
    expect(ways(true)).toEqual(standing);
  });

  it('is ignored by a unit without a weapon', () => {
    const { state, target } = remembered();
    const harvester = createUnit(state, 'harvester', 'blue', 5.5, 4.5);
    tick(state, [order(harvester, target.id)]);
    expect(harvester).toMatchObject({ order: null, travel: null });
  });

  it('is not fired at until it is in sight, and then it is', () => {
    const { state, target, tank } = remembered();
    const squad = createUnit(state, 'rifleInfantry', 'blue', 12.5, 3.5);
    const attacker = tank();
    tick(state, [order(attacker, target.id), order(squad, target.id)]);
    runUntilSeen(state, () => {
      expect(fired(state)).toEqual([]);
      expect(attacker.targetId).toBeNull();
      expect(squad.targetId).toBeNull();
    });
    expect(squad.order).toMatchObject({ type: 'attack', targetId: target.id, remembered: null });
    runTicks(state, 400);
    expect(attacker).toMatchObject({ targetId: target.id, travel: null });
    expect(squad).toMatchObject({ targetId: target.id, travel: null });
    expect(target.health).toBeLessThan(VALUES.buildings.barracks.health);
  });

  it('is fired at from afar only while anyone of the faction sees it', () => {
    const { state, target, tank } = remembered();
    // Farther than a tank sees, which only the debug tools can do (AC-APP-006.7).
    state.ranges.mainTank = 30;
    const attacker = tank();
    tick(state, [order(attacker, target.id)]);
    runTicks(state, 10);
    expect(attacker.targetId).toBeNull();
    expect(attacker.x).toBeGreaterThan(5.5);
    const scout = addScout(state);
    tick(state);
    expect(attacker).toMatchObject({ targetId: target.id, travel: null });
    remove(state, scout);
    tick(state);
    expect(attacker.targetId).toBeNull();
    expect(attacker.order).toMatchObject({ type: 'attack', remembered: place });
    expect(attacker.travel).toMatchObject(middleOf(target));
  });

  it('is still attacked when the fog closes over it on the way (AC-UNT-004.1)', () => {
    const { state, target, tank } = remembered();
    const scout = addScout(state);
    const attacker = tank();
    tick(state);
    tick(state, [order(attacker, target.id)]);
    expect(attacker.order).toMatchObject({ type: 'attack', remembered: null });
    remove(state, scout);
    runUntilSeen(state, () => {
      expect(attacker.order).toMatchObject({ targetId: target.id, remembered: place });
      expect(attacker.travel).not.toBeNull();
    });
    expect(attacker.order).toMatchObject({ targetId: target.id, remembered: null });
    runTicks(state, 200);
    expect(attacker).toMatchObject({ targetId: target.id, travel: null });
  });

  it('has the units move to where it stood once they see that it is gone', () => {
    const { state, target, tank } = remembered();
    const units = [tank(5.5, 2.5), tank(5.5, 4.5), tank(5.5, 6.5), tank(3.5, 4.5)];
    tick(
      state,
      units.map((unit) => order(unit, target.id)),
    );
    takeAway(state, target);
    runUntilSeen(state, () => {
      for (const unit of units) {
        expect(unit.order).toMatchObject({ type: 'attack', targetId: target.id });
      }
    });
    // All of them in the tick in which the first of them sees it.
    for (const unit of units) expect(unit.order).toMatchObject({ type: 'move' });
    runUntilStill(state, 1000);
    expect(deepestOverlap(units)).toBeLessThan(0.01);
    const middle = middleOf(target);
    for (const { x, y } of units) {
      expect(Math.hypot(x - middle.x, y - middle.y)).toBeLessThan(2.5);
    }
  });

  it('does not tell that it was destroyed out of sight', () => {
    const { state, target, tank } = remembered();
    const attacker = tank();
    tick(state, [order(attacker, target.id)]);
    target.health = 0;
    tick(state);
    expect(state.buildings).toEqual([]);
    expect(attacker.order).toMatchObject({ type: 'attack', remembered: place });
    expect(attacker.travel).not.toBeNull();
    runUntilSeen(state, () => expect(attacker.order).toMatchObject({ type: 'attack' }));
    expect(attacker.order).toMatchObject({ type: 'move' });
  });

  it('has the units on their way stop when it is destroyed in sight', () => {
    const { state, target, tank } = remembered();
    const attacker = tank();
    tick(state, [order(attacker, target.id)]);
    expect(attacker.order).toMatchObject({ remembered: place });
    addScout(state);
    target.health = 0;
    tick(state);
    expect(state.buildings).toEqual([]);
    expect(attacker).toMatchObject({ order: null, travel: null });
  });

  it('has the units on their way stop when red cancels it in sight', () => {
    const state = setUp();
    const target = placeBuilding(state, 'barracks', 'red', 25, 4, { finished: false });
    addScout(state);
    const attacker = createUnit(state, 'mainTank', 'blue', 5.5, 4.5);
    tick(state);
    tick(state, [order(attacker, target.id)]);
    expect(attacker.order).toMatchObject({ type: 'attack', remembered: null });
    tick(state, [{ type: 'cancelConstruction', faction: 'red', buildingId: target.id }]);
    expect(state.buildings).toEqual([]);
    expect(attacker).toMatchObject({ order: null, travel: null });
  });

  it('is no target any more when it goes in sight just before the order', () => {
    const state = setUp();
    const target = placeBuilding(state, 'barracks', 'red', 25, 4, { finished: false });
    addScout(state);
    const attacker = createUnit(state, 'mainTank', 'blue', 5.5, 4.5);
    tick(state);
    tick(state, [
      { type: 'move', faction: 'blue', unitIds: [attacker.id], x: 9.5, y: 4.5 },
      { type: 'cancelConstruction', faction: 'red', buildingId: target.id },
      order(attacker, target.id),
    ]);
    // It keeps the order it had.
    expect(attacker.order).toMatchObject({ type: 'move', x: 9.5, y: 4.5 });
  });

  it('is no target any more once it is seen to be gone', () => {
    const { state, target, tank } = remembered();
    takeAway(state, target);
    addScout(state);
    const attacker = tank();
    tick(state);
    tick(state, [order(attacker, target.id)]);
    expect(attacker).toMatchObject({ order: null, travel: null });
  });
});
