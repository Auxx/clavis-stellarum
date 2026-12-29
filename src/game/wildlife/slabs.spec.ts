import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import type { Command } from '../commands';
import { FACTIONS } from '../faction';
import { type MissionState, tick } from '../mission';
import { blockRect } from '../path/blocked-grid';
import { createRandom, nextFloat } from '../random';
import { addGuard, addGuardGroup } from '../testing/guards';
import { setup as raidSetup, startRaid } from '../testing/raid-setup';
import { runTicks } from '../testing/run-ticks';
import { coveredMissionOn, missionOn } from '../testing/units';
import { createUnit, isCalm, type Point, type Unit } from '../units/unit';
import { UNIT_TYPES, type UnitType, VALUES } from '../values';

const HOME = { x: 25.5, y: 10.5 };
const WIDTH = 50;
const { provokeRange, leash, patience } = VALUES.slabs;
const FULL = VALUES.units.slab.health;

/** 50 by 21 tiles of open ground. */
const OPEN = Array.from({ length: 21 }, (_, y) =>
  Array.from({ length: WIDTH }, (_, x) => {
    if (x === 0 && y === 0) return 'B';
    return x === WIDTH - 1 && y === 20 ? 'R' : '.';
  }).join(''),
);

function setUp({ covered = false } = {}) {
  const state = covered ? coveredMissionOn(...OPEN) : missionOn(...OPEN);
  const slab = createUnit(state, 'slab', 'wildlife', HOME.x, HOME.y);
  return { state, slab };
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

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

/** Puts a unit elsewhere, and makes that the place it keeps to. */
function putAt(unit: Unit, x: number, y = unit.y): void {
  Object.assign(unit, { x, y, prevX: x, prevY: y, hold: { x, y }, travel: null, order: null });
}

const attackedBy = ({ order }: Unit) => (order?.type === 'attack' ? order.targetId : null);

/** Has a harvester provoke the slab and stay just ahead of it until the slab turns back. */
function lureAway(state: MissionState, slab: Unit): { bait: Unit; farthest: number } {
  const bait = makeTough(createUnit(state, 'harvester', 'blue', slab.x + 1.8, slab.y));
  tick(state);
  let farthest = 0;
  for (let i = 0; i < secondsToTicks(30); i++) {
    // In its sight, but not so near that it provokes the slab again.
    putAt(bait, slab.x + provokeRange + 1);
    tick(state);
    const away = distance(slab, HOME);
    if (away < farthest - 0.05) return { bait, farthest };
    farthest = Math.max(farthest, away);
  }
  throw new Error('the slab never turned back');
}

describe('a calm slab (AC-WLD-003.1, 003.2)', () => {
  it.each(['rifleInfantry', 'rocketInfantry', 'mainTank', 'scoutVehicle'] as const)(
    'is left alone by %s without an order, of either faction',
    (type) => {
      const { state, slab } = setUp();
      const units = [
        createUnit(state, type, 'blue', HOME.x, HOME.y + 3),
        createUnit(state, type, 'blue', HOME.x + 1, HOME.y - 3),
      ];
      for (let i = 0; i < secondsToTicks(5); i++) {
        tick(state);
        expect(units.every(({ targetId }) => targetId === null)).toBe(true);
      }
      expect(isCalm(slab)).toBe(true);
      expect(slab).toMatchObject({ ...HOME, health: FULL });
      const red = createUnit(state, type, 'red', HOME.x - 3, HOME.y - 8);
      for (const unit of units) unit.health = 0;
      putAt(red, HOME.x - 3, HOME.y);
      runTicks(state, secondsToTicks(5));
      expect(red.targetId).toBeNull();
      expect(slab.health).toBe(FULL);
    },
  );

  it('is left alone by a gun turret', () => {
    const { state, slab } = setUp();
    placeBuilding(state, 'fuelPlant', 'blue', 20, 16, { finished: true });
    const turret = placeBuilding(state, 'gunTurret', 'blue', 28, 10, { finished: true });
    runTicks(state, secondsToTicks(5));
    expect(slab.health).toBe(FULL);
    // The turret does fire once the slab is provoked.
    makeTough(createUnit(state, 'harvester', 'blue', HOME.x, HOME.y + 1.5));
    runUntil(state, () => slab.health < FULL, 5);
    expect(turret.health).toBeGreaterThan(0);
  });

  it('is left alone by raiders on their way', () => {
    const state = raidSetup();
    placeBuilding(state, 'fuelPlant', 'blue', 5, 5, { finished: true });
    const raiders = startRaid(state, 3);
    // Beside them, in range of every weapon, wherever they go.
    const slab = createUnit(state, 'slab', 'wildlife', 0, 0);
    const lead = raiders[0] as Unit;
    const from = lead.x;
    for (let i = 0; i < secondsToTicks(8); i++) {
      const bottom = Math.max(...raiders.map(({ y }) => y));
      putAt(slab, lead.x, bottom + provokeRange + 0.5);
      tick(state);
      expect(raiders.every(({ targetId }) => targetId === null)).toBe(true);
    }
    expect(distance(lead, { x: from, y: lead.y })).toBeGreaterThan(3);
    expect(slab.health).toBe(FULL);
  });

  it("is left alone by red's guards, near their camp", () => {
    const { state, slab } = setUp();
    placeBuilding(state, 'campCentre', 'red', 30, 9, { finished: true });
    const group = addGuardGroup(state, 'camp', { x: 31.5, y: 10.5 });
    const guard = addGuard(state, group, 'mainTank', 29, 14);
    runTicks(state, secondsToTicks(5));
    expect(guard.order).toBeNull();
    expect(group.targetIds).toEqual([]);
    expect(slab.health).toBe(FULL);
  });

  it('can be attacked on an order, which provokes it', () => {
    const { state, slab } = setUp();
    const squad = createUnit(state, 'rocketInfantry', 'blue', HOME.x - 5, HOME.y);
    tick(state, [{ type: 'attack', faction: 'blue', unitIds: [squad.id], targetId: slab.id }]);
    runUntil(state, () => slab.health < FULL, 5);
    expect(isCalm(slab)).toBe(false);
  });

  it('is gone to by a unit that is ordered to attack it from out of range', () => {
    const { state, slab } = setUp();
    const tank = createUnit(state, 'mainTank', 'blue', HOME.x - 12, HOME.y);
    tick(state, [{ type: 'attack', faction: 'blue', unitIds: [tank.id], targetId: slab.id }]);
    runUntil(state, () => slab.health < FULL, 10);
  });

  it('grazes where it is, and hurts no building beside it', () => {
    const { state, slab } = setUp();
    const plant = placeBuilding(state, 'fuelPlant', 'blue', 26, 11, { finished: true });
    putAt(slab, 25.5, 11.5);
    runTicks(state, secondsToTicks(5));
    expect(plant.health).toBe(VALUES.buildings.fuelPlant.health);
    expect(isCalm(slab)).toBe(true);
    expect(slab).toMatchObject({ x: 25.5, y: 11.5, targetId: null });
  });
});

/** Animals take no notice of workers (AC-UNT-018.1). */
const NOTICED_TYPES = UNIT_TYPES.filter((type) => type !== 'workers');

describe('provoking a slab (AC-WLD-003.1, 003.3)', () => {
  it.each(FACTIONS.flatMap((faction) => NOTICED_TYPES.map((type) => [faction, type] as const)))(
    'is done by a unit within 2 tiles, and not by one farther away: %s %s',
    (faction, type) => {
      const { state, slab } = setUp();
      const unit = makeTough(createUnit(state, type, faction, HOME.x + 2.1, HOME.y));
      runTicks(state, secondsToTicks(2));
      expect(isCalm(slab)).toBe(true);
      putAt(unit, HOME.x + 1.95);
      tick(state);
      expect(isCalm(slab)).toBe(false);
      expect(attackedBy(slab)).toBe(unit.id);
      // A shield carrier's shield takes the blows first (AC-UNT-017.7).
      const isStruck = () =>
        unit.health < 1e6 ||
        (unit.shield !== undefined && unit.shield.strength < VALUES.shields.strength);
      runUntil(state, isStruck, 5);
    },
  );

  it('is not done by animals', () => {
    const { state, slab } = setUp();
    createUnit(state, 'nipper', 'wildlife', HOME.x + 1.2, HOME.y);
    const other = createUnit(state, 'slab', 'wildlife', HOME.x - 1.8, HOME.y);
    runTicks(state, secondsToTicks(3));
    expect(isCalm(slab)).toBe(true);
    expect(isCalm(other)).toBe(true);
  });

  it('is not done by a unit that has fallen', () => {
    const { state, slab } = setUp();
    createUnit(state, 'harvester', 'blue', HOME.x + 1.5, HOME.y).health = 0;
    tick(state);
    expect(isCalm(slab)).toBe(true);
  });

  it('is done by a shot from beyond its sight, and it goes to where that came from', () => {
    const { state, slab } = setUp({ covered: true });
    const range = VALUES.weapons.rocketInfantry.range;
    expect(range).toBeGreaterThan(VALUES.units.slab.vision + 1);
    const squad = makeTough(
      createUnit(state, 'rocketInfantry', 'blue', HOME.x - range + 0.1, HOME.y),
    );
    makeTough(slab);
    // Before the squad has looked round, it can't be given the order.
    tick(state);
    expect(isCalm(slab)).toBe(true);
    tick(state, [{ type: 'attack', faction: 'blue', unitIds: [squad.id], targetId: slab.id }]);
    runUntil(state, () => !isCalm(slab), 1);
    runUntil(state, () => squad.health < 1e6, 15);
  });

  it('is done by a shot whose shooter falls in the same tick', () => {
    const { state, slab } = setUp();
    const squad = createUnit(state, 'rocketInfantry', 'blue', HOME.x - 5, HOME.y);
    const killer = createUnit(state, 'mainTank', 'red', HOME.x - 9, HOME.y);
    squad.health = 1;
    tick(state, [
      { type: 'attack', faction: 'blue', unitIds: [squad.id], targetId: slab.id },
      { type: 'attack', faction: 'red', unitIds: [killer.id], targetId: squad.id },
    ]);
    expect(state.units).not.toContain(squad);
    expect(slab.health).toBeLessThan(FULL);
    expect(isCalm(slab)).toBe(false);
  });

  it('is done by a gun turret too, which it then goes after', () => {
    const { state, slab } = setUp();
    makeTough(slab);
    placeBuilding(state, 'fuelPlant', 'blue', 20, 17, { finished: true });
    const turret = placeBuilding(state, 'gunTurret', 'blue', 29, 10, { finished: true });
    const bait = createUnit(state, 'harvester', 'blue', HOME.x, HOME.y + 1.8);
    tick(state);
    expect(isCalm(slab)).toBe(false);
    putAt(bait, 2, 2);
    runUntil(state, () => turret.health < VALUES.buildings.gunTurret.health, 15);
  });

  it('has units fire at it by themselves from then on', () => {
    const { state, slab } = setUp();
    const squad = createUnit(state, 'rifleInfantry', 'red', HOME.x - 4, HOME.y);
    runTicks(state, 10);
    expect(slab.health).toBe(FULL);
    makeTough(createUnit(state, 'harvester', 'blue', HOME.x + 1.8, HOME.y));
    runTicks(state, 3);
    expect(squad.targetId).toBe(slab.id);
    expect(slab.health).toBeLessThan(FULL);
  });

  it('has it go after the last one who came near, though the first is still there', () => {
    const { state, slab } = setUp();
    const first = makeTough(createUnit(state, 'harvester', 'blue', HOME.x + 1.8, HOME.y));
    tick(state);
    expect(attackedBy(slab)).toBe(first.id);
    const second = makeTough(createUnit(state, 'harvester', 'red', HOME.x - 1.8, HOME.y));
    for (let i = 0; i < 20; i++) {
      tick(state);
      expect(attackedBy(slab)).toBe(second.id);
    }
    runUntil(state, () => second.health < 1e6, 5);
  });

  it('has it go after the nearest of those who come near in the same tick', () => {
    const { state, slab } = setUp();
    createUnit(state, 'harvester', 'blue', HOME.x + 1.9, HOME.y);
    const nearest = createUnit(state, 'harvester', 'blue', HOME.x - 1.5, HOME.y);
    tick(state);
    expect(attackedBy(slab)).toBe(nearest.id);
  });

  it('has it stay after the one it bites when they fire together with another', () => {
    const { state, slab } = setUp();
    makeTough(slab);
    const [first, second] = [-1.4, 1.4].map((dx) =>
      makeTough(createUnit(state, 'mainTank', 'blue', HOME.x + dx, HOME.y)),
    ) as [Unit, Unit];
    tick(state);
    const bitten = attackedBy(slab);
    expect([first.id, second.id]).toContain(bitten);
    // Both fire for the first time in a while in the same tick.
    tick(state);
    expect(attackedBy(slab)).toBe(bitten);
  });

  it('has it leave one who came near for one who shot it later', () => {
    const { state, slab } = setUp();
    makeTough(slab);
    const near = makeTough(createUnit(state, 'harvester', 'blue', HOME.x + 1.8, HOME.y));
    tick(state);
    expect(attackedBy(slab)).toBe(near.id);
    const tank = makeTough(createUnit(state, 'mainTank', 'blue', HOME.x - 4, HOME.y));
    runUntil(state, () => tank.health < 1e6, 10);
  });

  it('has it stay after one of two who fire at it in turn from both sides', () => {
    const { state, slab } = setUp();
    makeTough(slab);
    const [left, right] = [-5, 5].map((dx) =>
      makeTough(createUnit(state, 'mainTank', 'blue', HOME.x + dx, HOME.y)),
    ) as [Unit, Unit];
    tick(state, [{ type: 'attack', faction: 'blue', unitIds: [left.id], targetId: slab.id }]);
    runUntil(state, () => slab.health < 1e6, 2);
    runTicks(state, 7);
    // Provoked, it is fired at by the other one too, a moment later. It still gets to one.
    right.nextShotTick = state.tick + 3;
    runUntil(state, () => right.health < 1e6 || left.health < 1e6, 10);
  });

  it('has it stay after one who fires steadily when an arc bot fires its next burst (D-40.5)', () => {
    const { state, slab } = setUp();
    makeTough(slab);
    const bot = makeTough(createUnit(state, 'arcBot', 'blue', HOME.x - 4, HOME.y));
    // Near enough that the slab stays in range of the bot, but not that it provokes it by that.
    const tank = makeTough(createUnit(state, 'mainTank', 'blue', HOME.x + 2.5, HOME.y));
    tank.nextShotTick = secondsToTicks(2);
    const order = (unit: Unit): Command => ({
      type: 'attack',
      faction: 'blue',
      unitIds: [unit.id],
      targetId: slab.id,
    });
    tick(state, [order(bot), order(tank)]);
    expect(attackedBy(slab)).toBe(bot.id);
    runUntil(state, () => attackedBy(slab) === tank.id, 3);
    let shots = 0;
    for (let i = 0; i < secondsToTicks(6); i++) {
      tick(state);
      shots += state.events.filter((e) => e.type === 'fired' && e.shooterId === bot.id).length;
      expect(attackedBy(slab)).toBe(tank.id);
    }
    expect(shots).toBe(3);
  });

  it('has it leave one who got away for one who has fired at it all along', () => {
    const { state, slab } = setUp();
    makeTough(slab);
    const tank = makeTough(createUnit(state, 'mainTank', 'blue', HOME.x - 5, HOME.y));
    tick(state, [{ type: 'attack', faction: 'blue', unitIds: [tank.id], targetId: slab.id }]);
    runUntil(state, () => slab.health < 1e6, 2);
    const near = makeTough(createUnit(state, 'harvester', 'blue', slab.x + 1.8, slab.y));
    tick(state);
    expect(attackedBy(slab)).toBe(near.id);
    runTicks(state, secondsToTicks(1.5));
    expect(attackedBy(slab)).toBe(near.id);
    putAt(near, 48);
    runUntil(state, () => tank.health < 1e6, 15);
  });

  it('has it hit hard, once a second', () => {
    const { state } = setUp();
    const tank = makeTough(createUnit(state, 'harvester', 'blue', HOME.x + 1.4, HOME.y));
    runTicks(state, secondsToTicks(10));
    const { damagePerSecond } = VALUES.weapons.slab;
    expect(1e6 - tank.health).toBeGreaterThanOrEqual(9 * damagePerSecond);
    expect(1e6 - tank.health).toBeLessThanOrEqual(10 * damagePerSecond);
  });
});

describe('a slab giving up (AC-WLD-003.4)', () => {
  it('turns back beyond 8 tiles from its place, and is calm there, no healthier', () => {
    const { state, slab } = setUp();
    slab.health = 321;
    const { farthest } = lureAway(state, slab);
    expect(farthest).toBeGreaterThan(leash);
    expect(farthest).toBeLessThan(leash + 0.2);
    // It stays on its feet until it is back.
    expect(isCalm(slab)).toBe(false);
    runUntil(state, () => isCalm(slab), 20);
    expect(distance(slab, HOME)).toBeLessThan(0.1);
    expect(slab.health).toBe(321);
    runTicks(state, secondsToTicks(5));
    expect(isCalm(slab)).toBe(true);
    expect(distance(slab, HOME)).toBeLessThan(0.1);
  });

  it('turns back when nobody has been in its sight for 5 seconds, and no sooner', () => {
    const { state, slab } = setUp();
    const bait = makeTough(createUnit(state, 'harvester', 'blue', HOME.x + 1.8, HOME.y));
    tick(state);
    putAt(bait, 48);
    let farthest = 0;
    let turned = 0;
    for (let i = 1; i <= secondsToTicks(patience + 3); i++) {
      tick(state);
      const away = distance(slab, HOME);
      if (away > farthest) {
        farthest = away;
        turned = i;
      }
    }
    expect(Math.abs(turned - secondsToTicks(patience))).toBeLessThanOrEqual(3);
    expect(farthest).toBeLessThan(leash);
    runUntil(state, () => isCalm(slab), 20);
    expect(distance(slab, HOME)).toBeLessThan(0.1);
    expect(slab.health).toBe(FULL);
  });

  it('starts the 5 seconds anew when somebody is in its sight again', () => {
    const { state, slab } = setUp();
    const bait = makeTough(createUnit(state, 'harvester', 'blue', HOME.x + 1.8, HOME.y));
    tick(state);
    putAt(bait, 48);
    runTicks(state, secondsToTicks(patience - 1));
    putAt(bait, slab.x + provokeRange + 1);
    tick(state);
    putAt(bait, 48);
    const away = distance(slab, HOME);
    runTicks(state, secondsToTicks(patience - 1));
    expect(distance(slab, HOME)).toBeGreaterThan(away);
    runUntil(state, () => isCalm(slab), 30);
  });

  it('stays provoked while somebody else is in its sight, though who provoked it is gone', () => {
    const { state, slab } = setUp();
    const first = createUnit(state, 'harvester', 'blue', HOME.x + 1.8, HOME.y);
    const watcher = makeTough(createUnit(state, 'harvester', 'blue', HOME.x, HOME.y + 3.3));
    tick(state);
    first.health = 0;
    runTicks(state, secondsToTicks(patience * 2));
    expect(isCalm(slab)).toBe(false);
    putAt(watcher, 2, 2);
    runTicks(state, secondsToTicks(patience - 0.5));
    expect(isCalm(slab)).toBe(false);
    runUntil(state, () => isCalm(slab), 10);
  });

  it.each([
    ['harvester', 9.6],
    ['harvester', 9.8],
    ['mainTank', 9.8],
  ] as const)(
    "doesn't stay at its limit, turning, while a %s stands %f tiles from its place",
    (type, away) => {
      const { state, slab } = setUp();
      makeTough(slab);
      lureAway(state, slab).bait.health = 0;
      const waiting = makeTough(createUnit(state, type, 'blue', HOME.x + away, HOME.y));
      let nearest = Infinity;
      let turns = 0;
      let mood = slab.grazing?.mood;
      for (let i = 0; i < secondsToTicks(20); i++) {
        tick(state);
        nearest = Math.min(nearest, distance(slab, HOME));
        if (slab.grazing?.mood !== mood) turns++;
        mood = slab.grazing?.mood;
      }
      expect(nearest).toBeLessThan(leash - 1);
      expect(turns).toBeLessThan(8);
      waiting.health = 0;
      runUntil(state, () => isCalm(slab), 40);
      expect(distance(slab, HOME)).toBeLessThan(0.1);
    },
  );

  it('starts the 5 seconds anew with every shot from beyond its sight', () => {
    const { state, slab } = setUp();
    makeTough(slab);
    const tank = makeTough(createUnit(state, 'mainTank', 'blue', HOME.x - 5, HOME.y));
    tick(state, [{ type: 'attack', faction: 'blue', unitIds: [tank.id], targetId: slab.id }]);
    for (let i = 0; i < secondsToTicks(patience + 3); i++) {
      // It keeps its distance.
      putAt(tank, slab.x - 5);
      tick(state, [{ type: 'attack', faction: 'blue', unitIds: [tank.id], targetId: slab.id }]);
      if (distance(slab, HOME) > leash - 1) break;
      if (i > 20) expect(slab.grazing?.mood).toBe('provoked');
    }
  });

  it('notes when it stands up and when it is calm again, for the change of its look', () => {
    const { state, slab } = setUp();
    runTicks(state, 5);
    expect(slab.grazing?.changedTick).toBeNull();
    const bait = makeTough(createUnit(state, 'harvester', 'blue', HOME.x + 1.8, HOME.y));
    tick(state);
    const stoodUp = state.tick;
    expect(slab.grazing?.changedTick).toBe(stoodUp);
    putAt(bait, 48);
    runTicks(state, secondsToTicks(patience + 1));
    expect(slab.grazing?.changedTick).toBe(stoodUp);
    runUntil(state, () => isCalm(slab), 30);
    expect(slab.grazing?.changedTick).toBe(state.tick);
  });

  it('is provoked again by somebody who comes near on its way back', () => {
    const { state, slab } = setUp();
    const { bait } = lureAway(state, slab);
    putAt(bait, 48);
    runUntil(state, () => distance(slab, HOME) < 5, 10);
    const other = makeTough(createUnit(state, 'repairBot', 'blue', slab.x, slab.y - 1.8));
    tick(state);
    expect(attackedBy(slab)).toBe(other.id);
    runUntil(state, () => other.health < 1e6, 5);
    putAt(other, 2, 2);
    // Its place is still the same.
    runUntil(state, () => isCalm(slab), 30);
    expect(distance(slab, HOME)).toBeLessThan(0.1);
  });

  it('is provoked again by a shot on its way back', () => {
    const { state, slab } = setUp();
    const { bait } = lureAway(state, slab);
    putAt(bait, 48);
    runUntil(state, () => distance(slab, HOME) < 5, 10);
    const tank = makeTough(createUnit(state, 'mainTank', 'red', slab.x, slab.y - 5));
    makeTough(slab);
    runUntil(state, () => tank.health < 1e6, 20);
  });

  it('is calm where it gets to when its place has been built over', () => {
    const { state, slab } = setUp();
    const { bait } = lureAway(state, slab);
    putAt(bait, 48);
    blockRect(state.blocked, { x: 24, y: 9, width: 3, height: 3 });
    runUntil(state, () => isCalm(slab), 60);
    expect(distance(slab, HOME)).toBeLessThan(4);
  });

  it('can be provoked again where it had to stop, however far from its place that is', () => {
    const { state, slab } = setUp();
    const { bait } = lureAway(state, slab);
    putAt(bait, 48);
    // On the far side of a wall right across the map.
    slab.x = slab.prevX = HOME.x + leash + 3;
    blockRect(state.blocked, { x: Math.floor(slab.x) - 2, y: 0, width: 1, height: 21 });
    runUntil(state, () => isCalm(slab), 60);
    expect(distance(slab, HOME)).toBeGreaterThan(leash);
    putAt(bait, slab.x + 1.8, slab.y);
    tick(state);
    expect(attackedBy(slab)).toBe(bait.id);
  });
});

describe('getting away from a slab', () => {
  it.each(NOTICED_TYPES.filter((type) => type !== 'mobileCamp'))(
    'is done by a %s that runs from it (AC-WLD-003.5)',
    (type) => {
      expect(VALUES.units[type].speed).toBeGreaterThan(VALUES.units.slab.speed);
      const { state, slab } = setUp();
      const runner = makeTough(createUnit(state, type, 'blue', HOME.x + 1.8, HOME.y));
      tick(state, [{ type: 'move', faction: 'blue', unitIds: [runner.id], x: 48, y: HOME.y }]);
      expect(isCalm(slab)).toBe(false);
      runTicks(state, secondsToTicks(8));
      expect(runner.health).toBe(1e6);
      expect(distance(runner, slab)).toBeGreaterThan(VALUES.units.slab.vision);
    },
  );
});

describe('duels of a slab', () => {
  const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1);

  /** Two squads of a kind, side by side at the end of their range, are ordered to attack. */
  function fight(type: UnitType & keyof typeof VALUES.weapons, seed: number) {
    const { state, slab } = setUp();
    const random = createRandom(seed);
    const angle = nextFloat(random) * 2 * Math.PI;
    const range = VALUES.weapons[type].range + nextFloat(random);
    const squads = [-0.45, 0.45].map((aside) =>
      createUnit(
        state,
        type,
        'blue',
        HOME.x + Math.cos(angle) * range - Math.sin(angle) * aside,
        HOME.y + Math.sin(angle) * range + Math.cos(angle) * aside,
      ),
    );
    const unitIds = squads.map(({ id }) => id);
    tick(state, [{ type: 'attack', faction: 'blue', unitIds, targetId: slab.id }]);
    const left = () => squads.filter(({ health }) => health > 0).length;
    runUntil(state, () => slab.health <= 0 || left() === 0, 120);
    return { won: slab.health <= 0, left: left() };
  }

  it.each(SEEDS)('is won by two squads of rocket infantry without a loss, seed %i', (seed) => {
    expect(fight('rocketInfantry', seed)).toEqual({ won: true, left: 2 });
  });
});
