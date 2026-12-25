import { afterEach, describe, expect, it, vi } from 'vitest';
import { secondsToTicks } from '../clock';
import type { Command } from '../commands';
import type { Faction } from '../faction';
import { type MissionState, tick } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { missionOn } from '../testing/units';
import { distanceToBuilding, middleOf, placeBuilding } from '../buildings/building';
import { createUnit, type FactionUnit, type Unit } from '../units/unit';
import { type UnitType, VALUES } from '../values';
import { canSee } from '../vision';
import { isCharged } from './weapons';

vi.mock('../vision', async (original) => ({
  ...(await original<typeof import('../vision')>()),
  canSee: vi.fn(() => true),
}));

afterEach(() => vi.mocked(canSee).mockImplementation(() => true));

/** 40 by 9 tiles of open ground. */
const OPEN = [`B${'.'.repeat(39)}`, ...Array<string>(7).fill('.'.repeat(40)), `${'.'.repeat(39)}R`];

const RIFLE_RANGE = VALUES.weapons.rifleInfantry.range;

function setUp(rows: string[] = OPEN) {
  const state = missionOn(...rows);
  const add = (type: UnitType, faction: Faction, x: number, y = 4.5) =>
    createUnit(state, type, faction, x, y);
  return { state, add };
}

function attack(state: MissionState, target: Unit, ...units: FactionUnit[]): void {
  const command: Command = {
    type: 'attack',
    faction: units[0]?.faction ?? 'blue',
    unitIds: units.map(({ id }) => id),
    targetId: target.id,
  };
  tick(state, [command]);
}

const apart = (a: Unit, b: Unit) => Math.hypot(a.x - b.x, a.y - b.y);
const full = (unit: Unit) => VALUES.units[unit.type].health;

/** Runs until the attacker stands still within its range. */
function approach(state: MissionState, unit: Unit): void {
  for (let i = 0; i < 1000; i++) {
    tick(state);
    if (unit.travel === null) return;
  }
  throw new Error('never arrived');
}

describe('an attack order (AC-UNT-004.1)', () => {
  it('moves the unit until the target is in range, where it stops and fires', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'blue', 2.5);
    const target = add('mobileCamp', 'red', 20.5);
    attack(state, target, squad);
    expect(target.health).toBe(full(target));
    approach(state, squad);
    expect(apart(squad, target)).toBeLessThanOrEqual(RIFLE_RANGE);
    expect(apart(squad, target)).toBeGreaterThan(RIFLE_RANGE - 0.2);
    expect(squad.hold).toEqual({ x: squad.x, y: squad.y });
    const { x, y } = squad;
    runTicks(state, 100);
    expect(squad).toMatchObject({ x, y, travel: null, order: { type: 'attack' } });
    expect(target.health).toBeLessThan(full(target));
  });

  it('fires until the target is destroyed, then stops', () => {
    const { state, add } = setUp();
    const tank = add('mainTank', 'blue', 2.5);
    const target = add('rifleInfantry', 'red', 12.5);
    // Without a weapon of its own in play: the target must not fight back.
    target.type = 'harvester';
    target.health = 45;
    attack(state, target, tank);
    runTicks(state, 400);
    expect(target.health).toBe(0);
    expect(tank).toMatchObject({ order: null, travel: null, targetId: null });
  });

  it('stops when the target goes out of sight', () => {
    const { state, add } = setUp();
    const tank = add('mainTank', 'blue', 2.5);
    const target = add('mobileCamp', 'red', 20.5);
    attack(state, target, tank);
    runTicks(state, 20);
    expect(tank.travel).not.toBeNull();
    vi.mocked(canSee).mockImplementation(() => false);
    tick(state);
    expect(tank).toMatchObject({ order: null, travel: null });
    const { x } = tank;
    runTicks(state, 40);
    expect(tank.x).toBe(x);
  });

  it('follows the target if it moves away', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'blue', 2.5);
    const target = add('harvester', 'red', 10.5);
    attack(state, target, squad);
    approach(state, squad);
    tick(state, [{ type: 'move', faction: 'red', unitIds: [target.id], x: 30.5, y: 4.5 }]);
    runTicks(state, 800);
    expect(target.x).toBeCloseTo(30.5, 1);
    expect(apart(squad, target)).toBeLessThanOrEqual(RIFLE_RANGE);
    expect(squad.order).toMatchObject({ type: 'attack' });
  });

  it('does not search for a new path on every tick of a chase', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'blue', 2.5);
    const target = add('mainTank', 'red', 12.5);
    target.type = 'harvester';
    attack(state, target, squad);
    tick(state, [{ type: 'move', faction: 'red', unitIds: [target.id], x: 35.5, y: 4.5 }]);
    const paths = new Set<unknown>();
    for (let i = 0; i < 200; i++) {
      tick(state);
      // It never stands waiting for a path: it follows the old one until the new one.
      if (i > 2) expect(squad.travel?.path, `tick ${i}`).toBeTruthy();
      if (squad.travel) paths.add(squad.travel.path);
    }
    // 1.5 tiles a second for 10 seconds, with a new path for each tile or so.
    expect(paths.size).toBeGreaterThan(2);
    expect(paths.size).toBeLessThan(25);
  });

  it('closes in again when the attacker or the target is pushed out of range', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'blue', 2.5);
    const target = add('mobileCamp', 'red', 12.5);
    attack(state, target, squad);
    approach(state, squad);
    squad.x -= 0.5;
    runTicks(state, 40);
    expect(apart(squad, target)).toBeLessThanOrEqual(RIFLE_RANGE);
    target.x += 0.5;
    target.hold.x = target.x;
    runTicks(state, 40);
    expect(apart(squad, target)).toBeLessThanOrEqual(RIFLE_RANGE);
    expect(squad.hold).toEqual({ x: squad.x, y: squad.y });
  });

  it('is kept by a unit that makes way for another and goes back', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'blue', 5.5);
    const friend = add('mainTank', 'blue', 2.5);
    const target = add('mobileCamp', 'red', 10.4);
    attack(state, target, squad);
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [friend.id], x: 5.5, y: 4.5 }]);
    runTicks(state, 200);
    expect(squad.order).toMatchObject({ type: 'attack', targetId: target.id });
    expect(apart(squad, target)).toBeLessThanOrEqual(RIFLE_RANGE);
  });

  it('waits for a target it cannot reach, and chases again once that moves', () => {
    const wall = `${'.'.repeat(20)}#${'.'.repeat(19)}`;
    const { state, add } = setUp([
      `B${wall.slice(1)}`,
      ...Array<string>(7).fill(wall),
      `${wall.slice(0, -1)}R`,
    ]);
    const squad = add('rifleInfantry', 'blue', 2.5);
    const target = add('mobileCamp', 'red', 30.5);
    attack(state, target, squad);
    approach(state, squad);
    expect(squad.x).toBeGreaterThan(19);
    for (let i = 0; i < 50; i++) {
      tick(state);
      expect(squad.travel).toBeNull();
    }
    expect(squad.order).toMatchObject({ type: 'attack' });
    target.y = 1.5;
    target.hold.y = 1.5;
    tick(state);
    expect(squad.travel).not.toBeNull();
  });

  it('replaces the order the unit had (AC-CTL-002.6), and stop drops it', () => {
    const { state, add } = setUp();
    const tank = add('mainTank', 'blue', 2.5);
    const target = add('mobileCamp', 'red', 30.5);
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [tank.id], x: 2.5, y: 8.5 }]);
    attack(state, target, tank);
    expect(tank.order).toMatchObject({ type: 'attack', targetId: target.id });
    expect(tank.travel).toMatchObject({ x: 30.5, y: 4.5 });
    tick(state, [{ type: 'stop', faction: 'blue', unitIds: [tank.id] }]);
    expect(tank).toMatchObject({ order: null, travel: null });
  });

  it('is not taken for a target of the own faction, a destroyed one or one that is gone', () => {
    const { state, add } = setUp();
    const tank = add('mainTank', 'blue', 2.5);
    const friend = add('mobileCamp', 'blue', 20.5);
    const wreck = add('mobileCamp', 'red', 30.5);
    wreck.health = 0;
    attack(state, friend, tank);
    attack(state, wreck, tank);
    tick(state, [{ type: 'attack', faction: 'blue', unitIds: [tank.id], targetId: 999 }]);
    expect(tank).toMatchObject({ order: null, travel: null });
  });

  it('is not given to a unit without a weapon', () => {
    const { state, add } = setUp();
    const harvester = add('harvester', 'blue', 2.5);
    const target = add('mobileCamp', 'red', 30.5);
    attack(state, target, harvester);
    expect(harvester).toMatchObject({ order: null, travel: null });
  });
});

describe('firing', () => {
  it('records each shot for the tick it was fired in only', () => {
    const { state, add } = setUp();
    const tank = add('mainTank', 'blue', 2.5);
    const target = add('mobileCamp', 'red', 6.5);
    attack(state, target, tank);
    // A mobile camp's damage is reported too.
    expect(state.events.filter(({ type }) => type === 'fired')).toEqual([
      {
        type: 'fired',
        weapon: 'mainTank',
        faction: 'blue',
        shooterId: tank.id,
        targetId: target.id,
        fromX: 2.5,
        fromY: 4.5,
        toX: 6.5,
        toY: 4.5,
      },
    ]);
    tick(state);
    expect(state.events).toEqual([]);
  });

  it('lets everyone alive at the start of a tick fire, whatever their order in the state', () => {
    const { state, add } = setUp();
    const first = add('mainTank', 'blue', 2.5);
    const second = add('mainTank', 'red', 6.5);
    first.health = 1;
    second.health = 1;
    tick(state);
    expect([first.health, second.health]).toEqual([0, 0]);
  });

  it('is not done by a destroyed unit, whatever it is told', () => {
    const { state, add } = setUp();
    const tank = add('mainTank', 'blue', 2.5);
    const enemy = add('mobileCamp', 'red', 6.5);
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [tank.id], x: 2.5, y: 8.5 }]);
    runTicks(state, 10);
    tank.health = 0;
    tick(state);
    const health = enemy.health;
    tick(state, [{ type: 'attack', faction: 'blue', unitIds: [tank.id], targetId: enemy.id }]);
    runTicks(state, 60);
    expect(enemy.health).toBe(health);
  });
});

describe('a unit with no order (AC-UNT-004.2)', () => {
  it('fires at an enemy in range without moving', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'blue', 2.5);
    const enemy = add('harvester', 'red', 2.5 + RIFLE_RANGE);
    runTicks(state, 40);
    expect(enemy.health).toBeLessThan(full(enemy));
    expect(squad).toMatchObject({ x: 2.5, y: 4.5, order: null, travel: null });
    expect(squad.targetId).toBe(enemy.id);
  });

  it('turns towards the enemy', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'blue', 6.5);
    const tank = add('mainTank', 'blue', 6.5, 6.5);
    add('harvester', 'red', 3.5, 5.5);
    runTicks(state, 40);
    expect(Math.cos(squad.hullAngle)).toBeLessThan(-0.9);
    expect(Math.cos(tank.turretAngle)).toBeLessThan(-0.9);
    expect(tank.hullAngle).toBe(0);
  });

  it('does not chase an enemy that leaves range', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'blue', 2.5);
    const enemy = add('harvester', 'red', 5.5);
    runTicks(state, 10);
    tick(state, [{ type: 'move', faction: 'red', unitIds: [enemy.id], x: 25.5, y: 4.5 }]);
    runTicks(state, 400);
    expect(squad).toMatchObject({ x: 2.5, y: 4.5, travel: null, targetId: null });
  });

  it('does not fire out of range, or at its own faction, or at a destroyed unit', () => {
    const { state, add } = setUp();
    add('rifleInfantry', 'blue', 2.5);
    const friend = add('harvester', 'blue', 4.5);
    const far = add('harvester', 'red', 2.6 + RIFLE_RANGE);
    const wreck = add('harvester', 'red', 2.5, 7.5);
    wreck.health = 0;
    runTicks(state, 40);
    expect(state.events).toEqual([]);
    expect(friend.health).toBe(full(friend));
    expect(far.health).toBe(full(far));
  });
});

describe('firing on the move (AC-UNT-004.3)', () => {
  const TURRETED = ['mainTank', 'scoutVehicle'] as const;

  it.each(TURRETED)('has a %s fire while it drives on, its turret turned to the enemy', (type) => {
    const { state, add } = setUp();
    const tank = add(type, 'blue', 4.5);
    const enemy = add('harvester', 'red', 8.5, 7.5);
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [tank.id], x: 14.5, y: 4.5 }]);
    runTicks(state, 40);
    expect(tank.order).toMatchObject({ type: 'move' });
    expect(tank.x).toBeGreaterThan(7);
    expect(tank.hullAngle).toBeCloseTo(0, 1);
    const bearing = Math.atan2(enemy.y - tank.y, enemy.x - tank.x);
    expect(tank.turretAngle).toBeCloseTo(bearing, 1);
    expect(enemy.health).toBeLessThan(full(enemy));
    runTicks(state, 200);
    expect(tank.x).toBeCloseTo(14.5);
  });

  it.each(TURRETED)('turns the turret of a %s back to the hull once it has no target', (type) => {
    const { state, add } = setUp();
    const tank = add(type, 'blue', 4.5);
    add('harvester', 'red', 4.5, 8.5);
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [tank.id], x: 30.5, y: 4.5 }]);
    runTicks(state, 10);
    expect(tank.turretAngle).toBeGreaterThan(1);
    runTicks(state, 120);
    expect(tank.turretAngle).toBeCloseTo(0, 1);
  });

  it.each(['rifleInfantry', 'rocketInfantry'] as const)(
    'has %s with a move order keep going without firing',
    (type) => {
      const { state, add } = setUp();
      const squad = add(type, 'blue', 4.5);
      const enemy = add('harvester', 'red', 6.5, 7.5);
      tick(state, [{ type: 'move', faction: 'blue', unitIds: [squad.id], x: 8.5, y: 4.5 }]);
      for (let i = 0; i < 80; i++) {
        tick(state);
        if (squad.order) expect(enemy.health).toBe(full(enemy));
      }
      expect(squad.order).toBeNull();
      expect(enemy.health).toBeLessThan(full(enemy));
    },
  );

  it('has infantry that are only going back to their place fire', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'blue', 4.5);
    const enemy = add('harvester', 'red', 6.5, 7.5);
    squad.hold.x = 3.5;
    tick(state);
    expect(squad.travel).toMatchObject({ returning: true });
    expect(enemy.health).toBeLessThan(full(enemy));
  });

  it('has a tank that chases one enemy fire at another on the way', () => {
    const { state, add } = setUp();
    const tank = add('mainTank', 'blue', 2.5);
    const near = add('harvester', 'red', 4.5, 7.5);
    const far = add('mobileCamp', 'red', 30.5);
    attack(state, far, tank);
    runTicks(state, 10);
    expect(near.health).toBeLessThan(full(near));
    approach(state, tank);
    tick(state);
    expect(tank.targetId).toBe(far.id);
  });

  it('has an ordered attacker fire at its target, though another enemy is nearer', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'blue', 2.5);
    const near = add('harvester', 'red', 3.5);
    const ordered = add('mobileCamp', 'red', 6.5);
    attack(state, ordered, squad);
    runTicks(state, 40);
    expect(near.health).toBe(full(near));
    expect(ordered.health).toBeLessThan(full(ordered));
  });
});

describe('an attacker that waits because it can get no nearer', () => {
  /** A wall with a gap of one tile, at (12, 4), and room on both sides. */
  const GAP = OPEN.map((row, y) => (y === 4 ? row : `${row.slice(0, 12)}#${row.slice(13)}`));
  const WALL = OPEN.map((row) => `${row.slice(0, 12)}#${row.slice(13)}`);

  it('goes on once a unit that stood in the way is gone', () => {
    const { state, add } = setUp(GAP);
    const squad = add('rifleInfantry', 'blue', 9.5);
    const blocker = add('harvester', 'red', 12.5);
    const target = add('mobileCamp', 'red', 25.5);
    // It would shoot its way through on its own.
    vi.mocked(canSee).mockImplementation((_, __, unit) => unit.id !== blocker.id);
    attack(state, target, squad);
    runTicks(state, secondsToTicks(40));
    expect(squad).toMatchObject({ order: { type: 'attack' } });
    expect(squad.x).toBeLessThan(12);
    state.units = state.units.filter((unit) => unit !== blocker);
    runTicks(state, secondsToTicks(20));
    expect(apart(squad, target)).toBeLessThanOrEqual(RIFLE_RANGE);
    expect(target.health).toBeLessThan(full(target));
  });

  it('does not leave a fight on the way to try again', () => {
    const { state, add } = setUp(WALL);
    const squad = add('rifleInfantry', 'blue', 9.5);
    const target = add('mobileCamp', 'red', 30.5);
    attack(state, target, squad);
    runTicks(state, secondsToTicks(5));
    const other = add('mobileCamp', 'red', squad.x - 3);
    tick(state);
    const { x, y } = squad;
    for (let i = 0; i < secondsToTicks(15); i++) {
      tick(state);
      expect(squad).toMatchObject({ x, y, targetId: other.id, travel: null });
    }
  });

  it('tries again though it has another building to fire at meanwhile (D-16.2)', () => {
    const { state, add } = setUp(GAP);
    const squad = add('rifleInfantry', 'blue', 9.5);
    const blocker = add('harvester', 'red', 12.5);
    const other = placeBuilding(state, 'barracks', 'red', 9, 7, { finished: true });
    const target = placeBuilding(state, 'barracks', 'red', 25, 4, { finished: true });
    other.health = target.health = 1e6;
    vi.mocked(canSee).mockImplementation((_, __, { id }) => id !== blocker.id);
    tick(state, [{ type: 'attack', faction: 'blue', unitIds: [squad.id], targetId: target.id }]);
    runTicks(state, secondsToTicks(40));
    expect(squad.x).toBeLessThan(12);
    expect(other.health).toBeLessThan(1e6);
    state.units = state.units.filter((unit) => unit !== blocker);
    runTicks(state, secondsToTicks(20));
    expect(squad.targetId).toBe(target.id);
  });

  it('tries again when the blocked tiles change (D-16.2)', () => {
    const { state, add } = setUp(WALL);
    const squad = add('rifleInfantry', 'blue', 9.5);
    const target = add('mobileCamp', 'red', 30.5);
    attack(state, target, squad);
    while (squad.travel) tick(state);
    tick(state);
    expect(squad.travel).toBeNull();
    state.blocked.version++;
    tick(state);
    expect(squad.travel).not.toBeNull();
  });
});

describe('choosing again (AC-UNT-004.4)', () => {
  it('switches to a better target that comes into range, once the weapon is loaded', () => {
    const { state, add } = setUp();
    const squad = add('rocketInfantry', 'blue', 5.5);
    const first = add('rifleInfantry', 'red', 8.5);
    tick(state);
    expect(squad.targetId).toBe(first.id);
    const better = add('mobileCamp', 'red', 5.5, 7.5);
    tick(state);
    expect(squad.targetId).toBe(first.id);
    const loaded = squad.nextShotTick;
    while (state.tick < loaded - 1) tick(state);
    expect(squad.targetId).toBe(first.id);
    tick(state);
    expect(squad.targetId).toBe(better.id);
  });
});

describe('sight', () => {
  it('keeps a unit from firing on its own at an enemy it cannot see', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'blue', 5.5);
    const target = add('mobileCamp', 'red', 7.5);
    vi.mocked(canSee).mockImplementation(() => false);
    runTicks(state, 20);
    expect(squad.targetId).toBeNull();
    expect(target.health).toBe(full(target));
  });

  it('keeps the order a unit has when it is told to attack an enemy it cannot see', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'blue', 2.5);
    const target = add('mobileCamp', 'red', 30.5);
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [squad.id], x: 5.5, y: 4.5 }]);
    vi.mocked(canSee).mockImplementation(() => false);
    attack(state, target, squad);
    expect(squad.order).toMatchObject({ type: 'move' });
  });
});

describe('attacking a building (REQ-CTL-002)', () => {
  const factory = (state: MissionState, x = 20, faction: Faction = 'red') =>
    placeBuilding(state, 'vehicleFactory', faction, x, 3, { finished: true });

  function order(state: MissionState, target: { id: number }, ...units: Unit[]): void {
    tick(state, [
      { type: 'attack', faction: 'blue', unitIds: units.map(({ id }) => id), targetId: target.id },
    ]);
  }

  it('moves the unit until the nearest edge of the building is in range, and fires', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'blue', 2.5);
    const target = factory(state);
    order(state, target, squad);
    expect(squad.order).toMatchObject({ type: 'attack', targetId: target.id });
    approach(state, squad);
    expect(distanceToBuilding(target, squad)).toBeLessThanOrEqual(RIFLE_RANGE);
    expect(distanceToBuilding(target, squad)).toBeGreaterThan(RIFLE_RANGE - 0.2);
    // The middle is further off than the range, so the unit did not go there.
    expect(apart(squad, { x: 21.5, y: 4.5 } as Unit)).toBeGreaterThan(RIFLE_RANGE + 1);
    runTicks(state, 40);
    expect(target.health).toBeLessThan(VALUES.buildings.vehicleFactory.health);
    expect(squad.targetId).toBe(target.id);
  });

  it('records the shots, at the middle of the building', () => {
    const { state, add } = setUp();
    const tank = add('mainTank', 'blue', 15.5);
    const target = factory(state);
    order(state, target, tank);
    expect(state.events).toContainEqual({
      type: 'fired',
      weapon: 'mainTank',
      faction: 'blue',
      shooterId: tank.id,
      targetId: target.id,
      fromX: tank.x,
      fromY: tank.y,
      toX: 21.5,
      toY: 4.5,
    });
  });

  it('fires until the building is destroyed, and then stops', () => {
    const { state, add } = setUp();
    const tank = add('mainTank', 'blue', 15.5);
    const target = factory(state);
    target.health = 100;
    order(state, target, tank);
    for (let i = 0; i < 400 && state.buildings.length > 0; i++) tick(state);
    expect(state.buildings).toEqual([]);
    // In the same tick, so that nothing is left aiming at what is gone.
    expect(tank).toMatchObject({ order: null, travel: null, targetId: null });
    tick(state);
    expect(state.events.filter(({ type }) => type === 'fired')).toEqual([]);
  });

  it('is not given for a building of the own faction, a destroyed one or one that is gone', () => {
    const { state, add } = setUp();
    const tank = add('mainTank', 'blue', 2.5);
    order(state, factory(state, 20, 'blue'), tank);
    expect(tank.order).toBeNull();
    order(state, { id: 999 }, tank);
    expect(tank.order).toBeNull();
    const wreck = factory(state, 30);
    wreck.health = 0;
    order(state, wreck, tank);
    expect(tank.order).toBeNull();
  });

  it('is not given to a unit without a weapon', () => {
    const { state, add } = setUp();
    const harvester = add('harvester', 'blue', 2.5);
    order(state, factory(state), harvester);
    expect(harvester.order).toBeNull();
  });
});

describe('a unit with no order and a building in range', () => {
  const barracks = (state: MissionState, x: number, faction: Faction = 'red', y = 3) =>
    placeBuilding(state, 'barracks', faction, x, y, { finished: true });

  it('fires at an enemy building in range without moving', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'blue', 2.5);
    const target = barracks(state, 6);
    runTicks(state, 40);
    expect(target.health).toBeLessThan(VALUES.buildings.barracks.health);
    expect(squad).toMatchObject({ x: 2.5, y: 4.5, order: null, travel: null });
    expect(squad.targetId).toBe(target.id);
  });

  it('prefers an enemy unit in range, though a building is nearer', () => {
    const { state, add } = setUp();
    add('rifleInfantry', 'blue', 2.5);
    const target = barracks(state, 4);
    const enemy = add('harvester', 'red', 2.5 + RIFLE_RANGE - 0.5);
    runTicks(state, 40);
    expect(enemy.health).toBeLessThan(full(enemy));
    expect(target.health).toBe(VALUES.buildings.barracks.health);
  });

  it('turns to a building once no enemy unit is in range', () => {
    const { state, add } = setUp();
    add('mainTank', 'blue', 2.5);
    const target = barracks(state, 6);
    const enemy = add('harvester', 'red', 4.5);
    enemy.health = 1;
    runTicks(state, 100);
    expect(state.units).toHaveLength(1);
    expect(target.health).toBeLessThan(VALUES.buildings.barracks.health);
  });

  it('does not chase a building out of range, or fire at the own faction, or at a wreck', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'blue', 2.5);
    const far = barracks(state, 3 + RIFLE_RANGE);
    const friend = barracks(state, 4, 'blue', 6);
    const wreck = barracks(state, 4, 'red', 0);
    wreck.health = 0;
    tick(state);
    expect(state.events.filter(({ type }) => type === 'fired')).toEqual([]);
    expect(far.health).toBe(VALUES.buildings.barracks.health);
    expect(friend.health).toBe(VALUES.buildings.barracks.health);
    runTicks(state, 100);
    expect(squad).toMatchObject({ x: 2.5, travel: null });
  });

  it('judges the range from the nearest edge, not from the middle', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'blue', 2.5);
    const target = barracks(state, Math.floor(2.5 + RIFLE_RANGE));
    const { x, y } = middleOf(target);
    expect(Math.hypot(x - squad.x, y - squad.y)).toBeGreaterThan(RIFLE_RANGE);
    tick(state);
    expect(squad.targetId).toBe(target.id);
  });

  it('takes the building with the nearest edge, though the middle of another is nearer', () => {
    const { state, add } = setUp();
    const squad = add('rocketInfantry', 'blue', 9.5);
    // To the right, 2.8 tiles to its edge and 3.3 to its middle.
    const small = placeBuilding(state, 'gunTurret', 'red', 12, 4, { finished: true });
    // To the left, 2.2 tiles to its edge and 3.7 to its middle.
    const large = placeBuilding(state, 'campCentre', 'red', 4, 3, { finished: true });
    squad.x = squad.hold.x = 9.2;
    expect(distanceToBuilding(large, squad)).toBeLessThan(distanceToBuilding(small, squad));
    expect(Math.abs(middleOf(large).x - squad.x)).toBeGreaterThan(
      Math.abs(middleOf(small).x - squad.x),
    );
    tick(state);
    expect(squad.targetId).toBe(large.id);
  });

  it('takes the lower id of two that are equally near, whatever their order in the state', () => {
    const { state, add } = setUp();
    const squad = add('rocketInfantry', 'blue', 10);
    const first = barracks(state, 12);
    barracks(state, 6);
    state.buildings.reverse();
    tick(state);
    expect(squad.targetId).toBe(first.id);
  });

  it('is not done by a gun turret, which never fires at buildings', () => {
    const { state } = setUp();
    placeBuilding(state, 'gunTurret', 'blue', 4, 4, { finished: true });
    placeBuilding(state, 'fuelPlant', 'blue', 20, 1, { finished: true });
    barracks(state, 6);
    runTicks(state, 40);
    expect(state.events).toEqual([]);
  });
});

describe('an arc bot (REQ-UNT-009)', () => {
  const SHOT = secondsToTicks(0.4);
  const RECHARGE = secondsToTicks(6);

  /** Runs some ticks, and gives the tick and the target of each shot of a unit in them. */
  function shotsOf(state: MissionState, unit: Unit, ticks: number) {
    const shots: { tick: number; targetId: number }[] = [];
    for (let i = 0; i < ticks; i++) {
      tick(state);
      for (const event of state.events) {
        if (event.type !== 'fired' || event.shooterId !== unit.id) continue;
        shots.push({ tick: state.tick, targetId: event.targetId });
      }
    }
    return shots;
  }

  const move = (unit: Unit, x: number, y = 4.5): Command => ({
    type: 'move',
    faction: 'blue',
    unitIds: [unit.id],
    x,
    y,
  });

  it('fires 3 shots 0.4 seconds apart, and then nothing for 6 seconds (AC-UNT-009.1)', () => {
    const { state, add } = setUp();
    const bot = add('arcBot', 'blue', 5.5);
    const target = add('mobileCamp', 'red', 8.5);
    const shots = shotsOf(state, bot, 2 * RECHARGE);
    const burst = [0, SHOT, 2 * SHOT];
    const again = 2 * SHOT + RECHARGE;
    const expected = [...burst, ...burst.map((at) => again + at)];
    expect(shots.map((shot) => shot.tick - (shots[0]?.tick ?? 0))).toEqual(expected);
    expect(full(target) - target.health).toBeCloseTo(6 * 30, 8);
  });

  it('does the same to a building', () => {
    const { state, add } = setUp();
    const bot = add('arcBot', 'blue', 5.5);
    const target = placeBuilding(state, 'barracks', 'red', 8, 4, { finished: true });
    const shots = shotsOf(state, bot, RECHARGE);
    expect(shots.map((shot) => shot.tick - (shots[0]?.tick ?? 0))).toEqual([0, SHOT, 2 * SHOT]);
    expect(VALUES.buildings.barracks.health - target.health).toBe(3 * 20);
  });

  it('stays charged while nothing is in range (AC-UNT-009.2)', () => {
    const { state, add } = setUp();
    const bot = add('arcBot', 'blue', 5.5);
    add('mobileCamp', 'red', 12.5);
    expect(shotsOf(state, bot, 40)).toEqual([]);
    expect(isCharged(bot, state.tick)).toBe(true);
    const near = add('mobileCamp', 'red', 8.5);
    expect(shotsOf(state, bot, 2 * SHOT + 1).map(({ targetId }) => targetId)).toEqual(
      Array(3).fill(near.id),
    );
  });

  it('fires the rest of a burst at the next one in range if its target falls (AC-UNT-009.2)', () => {
    const { state, add } = setUp();
    const bot = add('arcBot', 'blue', 5.5);
    const first = add('harvester', 'red', 7.5);
    const next = add('harvester', 'red', 9.5);
    first.health = 1;
    const shots = shotsOf(state, bot, RECHARGE);
    expect(shots.map(({ targetId }) => targetId)).toEqual([first.id, next.id, next.id]);
    expect(shots.map((shot) => shot.tick - (shots[0]?.tick ?? 0))).toEqual([0, SHOT, 2 * SHOT]);
  });

  it('does the same if it was ordered to attack the one that fell', () => {
    const { state, add } = setUp();
    const bot = add('arcBot', 'blue', 5.5);
    const next = add('harvester', 'red', 7.5);
    const ordered = add('harvester', 'red', 9.5);
    ordered.health = 1;
    attack(state, ordered, bot);
    expect(ordered.health).toBe(0);
    const shots = shotsOf(state, bot, RECHARGE);
    expect(shots.map(({ targetId }) => targetId)).toEqual([next.id, next.id]);
  });

  it('stays with its target during a burst, though a better one comes', () => {
    const { state, add } = setUp();
    const bot = add('arcBot', 'blue', 5.5);
    const first = add('mobileCamp', 'red', 8.5);
    tick(state);
    const better = add('repairBot', 'red', 5.5, 7.5);
    const shots = shotsOf(state, bot, 2 * SHOT + RECHARGE);
    expect(shots.map(({ targetId }) => targetId)).toEqual([first.id, first.id, better.id]);
  });

  it('ends its burst and recharges without another one in range', () => {
    const { state, add } = setUp();
    const bot = add('arcBot', 'blue', 5.5);
    const only = add('harvester', 'red', 7.5);
    only.health = 1;
    expect(shotsOf(state, bot, 1)).toHaveLength(1);
    // The next shot is due, and there is nothing to fire it at.
    expect(shotsOf(state, bot, SHOT)).toEqual([]);
    const ended = state.tick;
    expect(isCharged(bot, state.tick)).toBe(false);
    add('mobileCamp', 'red', 8.5);
    const shots = shotsOf(state, bot, RECHARGE + 2 * SHOT);
    expect(shots.map((shot) => shot.tick - ended)).toEqual([
      RECHARGE,
      RECHARGE + SHOT,
      RECHARGE + 2 * SHOT,
    ]);
  });

  it('loses the rest of its burst when it is sent off, because it has to stand to fire', () => {
    const { state, add } = setUp();
    const bot = add('arcBot', 'blue', 5.5);
    add('mobileCamp', 'red', 8.5);
    expect(shotsOf(state, bot, 1)).toHaveLength(1);
    tick(state, [move(bot, 4.5)]);
    const shots = shotsOf(state, bot, SHOT + RECHARGE - 2);
    expect(bot.travel).toBeNull();
    expect(shots).toEqual([]);
    expect(shotsOf(state, bot, 1)).toHaveLength(1);
  });

  it('does not get its charge back by moving off (AC-UNT-009.2)', () => {
    const { state, add } = setUp();
    const bot = add('arcBot', 'blue', 5.5);
    add('mobileCamp', 'red', 8.5);
    const [first, , third] = shotsOf(state, bot, 2 * SHOT + 1);
    expect(first).toBeDefined();
    tick(state, [move(bot, 4.5)]);
    const [next] = shotsOf(state, bot, 2 * RECHARGE);
    expect((next?.tick ?? 0) - (third?.tick ?? 0)).toBe(RECHARGE);
  });

  it('keeps its state plain data', () => {
    const { state, add } = setUp();
    const bot = add('arcBot', 'blue', 5.5);
    add('mobileCamp', 'red', 8.5);
    tick(state);
    expect(JSON.parse(JSON.stringify(bot))).toEqual(bot);
  });
});
