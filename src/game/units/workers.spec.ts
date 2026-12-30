import { beforeEach, describe, expect, it } from 'vitest';
import { type Building, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import type { Command } from '../commands';
import { canTarget } from '../combat/choose-target';
import { fireShell } from '../combat/shells';
import { shellOf } from '../combat/weapons';
import { unitsInTheOpen } from '../economy/flares';
import { nearestRaidTarget } from '../enemy/raids';
import type { MissionEvent } from '../events';
import type { Faction, Side } from '../faction';
import { createMission, type MissionState, tick } from '../mission';
import { addGuardGroup, addGuard } from '../testing/guards';
import { runTicks } from '../testing/run-ticks';
import { coveredMissionOn, missionOn } from '../testing/units';
import { type BuildingType, type UnitType, VALUES } from '../values';
import { canSee } from '../vision';
import { sendPack } from '../wildlife/packs';
import { standDeployed } from './mech';
import { createUnit, startTravel, type Unit } from './unit';
import { shareGoneOver } from './workers';

const { beside, near, timeToGoOver, timeToGoBack } = VALUES.workers;
const GO_OVER = secondsToTicks(timeToGoOver);
const GO_BACK = secondsToTicks(timeToGoBack);

/** 40 by 30 tiles of open ground with a nest. */
const OPEN = Array.from({ length: 30 }, (_, y) =>
  Array.from({ length: 40 }, (_, x) => {
    if (y === 0 && x === 0) return 'B';
    if (y === 29 && x === 39) return 'R';
    return x === 20 && y === 25 ? 'n' : '.';
  }).join(''),
);

let state: MissionState;
beforeEach(() => {
  state = missionOn(...OPEN);
  withoutFlares(state);
});

function withoutFlares(mission: MissionState): void {
  mission.randomFlares = false;
  mission.flare = null;
}

const add = (type: UnitType, side: Side, x: number, y = 10.5): Unit =>
  createUnit(state, type, side, x, y);
const group = (side: Faction = 'green', x = 20.5, y = 10.5): Unit => add('workers', side, x, y);
/** A group of the player's that walks to a camp centre by itself, as one that has come over does. */
function walkers(x = 20.5, y = 10.5): Unit {
  const unit = group('blue', x, y);
  if (unit.workers) unit.workers.onOwnWay = true;
  return unit;
}
const build = (type: BuildingType, x: number, y: number, faction: Faction = 'blue'): Building =>
  placeBuilding(state, type, faction, x, y, { finished: true });
const move = (unit: Unit, x: number, y: number): Command => ({
  type: 'move',
  faction: 'blue',
  unitIds: [unit.id],
  x,
  y,
});
const apart = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);
const remove = (unit: Unit) => state.units.splice(state.units.indexOf(unit), 1);

/** Runs ticks and gives all events of some types in them. */
function eventsOver(ticks: number, ...types: MissionEvent['type'][]): MissionEvent[] {
  const events: MissionEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    tick(state);
    events.push(...state.events.filter(({ type }) => types.includes(type)));
  }
  return events;
}

describe('nobody hurts workers (AC-UNT-018.1)', () => {
  const ARMED: readonly [UnitType, Side][] = [
    ['rifleInfantry', 'blue'],
    ['rocketInfantry', 'blue'],
    ['mainTank', 'blue'],
    ['scoutVehicle', 'blue'],
    ['arcBot', 'blue'],
    ['mech', 'blue'],
    ['artillery', 'blue'],
    ['augmentedTrooper', 'red'],
    ['tamedBeast', 'red'],
    ['chimera', 'red'],
    ['nipper', 'wildlife'],
    ['slab', 'wildlife'],
  ];

  it.each(ARMED)('not a unit with the weapon of a %s, of %s', (type, side) => {
    const workers = group();
    // Beyond the shortest range of artillery and within its longest, or right beside them.
    const shooter = add(type, side, type === 'artillery' ? 26.5 : 21.5);
    const { health } = workers;
    expect(canTarget(state, shooter, workers)).toBe(false);
    const events = eventsOver(GO_OVER - 1, 'fired');
    expect(events).toEqual([]);
    expect(workers.health).toBe(health);
  });

  it('not a gun turret, nor a deployed mech', () => {
    const workers = group();
    build('gunTurret', 22, 10);
    build('fuelPlant', 30, 20);
    standDeployed(state, add('mech', 'blue', 20.5, 14.5));
    expect(eventsOver(100, 'fired')).toEqual([]);
    expect(state.units).toContain(workers);
  });

  it('not a shell that lands beside them, which hits others there', () => {
    const workers = group();
    const other = add('rifleInfantry', 'green', 21.5);
    const { health } = workers;
    const gun = add('artillery', 'blue', 2.5, 25.5);
    const shell = shellOf('artillery');
    if (!shell) throw new Error('artillery fires no shells');
    // Even one that was fired at them.
    fireShell(state, gun, 'artillery', shell, workers.id, workers, 1);
    const [landed] = eventsOver(secondsToTicks(shell.flightTime), 'shellLanded');
    expect(landed).toMatchObject({ hitIds: [other.id] });
    expect(workers.health).toBe(health);
  });

  it('not a flare, and they are not counted among those it will hurt', () => {
    const workers = group('blue');
    const soldier = add('rifleInfantry', 'blue', 5.5, 20.5);
    const { health } = workers;
    state.flaresHurtUnits = true;
    state.flare = { startTick: 1, endTick: 200, told: true, strength: 'ordinary' };
    runTicks(state, 100);
    expect(soldier.health).toBeLessThan(VALUES.units.rifleInfantry.health);
    expect(workers.health).toBe(health);
    expect(unitsInTheOpen(state, 'blue')).toBe(1);
  });

  it('not a capacitor bank that explodes beside them', () => {
    const workers = group();
    const bank = build('capacitorBank', 18, 10);
    bank.charge = VALUES.overcharge.capacity;
    bank.health = 0;
    expect(eventsOver(1, 'exploded')).toHaveLength(1);
    expect(state.units).toContain(workers);
  });

  it('not a pack, which goes on to somebody else', () => {
    const workers = group('blue', 20.5, 22.5);
    const soldier = add('mainTank', 'blue', 20.5, 5.5);
    const pack = sendPack(state, { x: 20, y: 25 }, 4);
    expect(pack.targetId).toBe(soldier.id);
    const hits = eventsOver(400, 'fired').filter(
      (event) => event.type === 'fired' && event.targetId === workers.id,
    );
    expect(hits).toEqual([]);
    expect(state.units).toContain(workers);
  });

  it('nor do they provoke a slab', () => {
    const slab = add('slab', 'wildlife', 21.7);
    group();
    runTicks(state, 60);
    expect(slab.grazing?.mood).toBe('calm');
  });

  it('nor do guards or raids go for them', () => {
    group('blue', 12.5);
    const guards = addGuardGroup(state, 'camp', { x: 16.5, y: 10.5 }, undefined, 'green');
    const guard = addGuard(state, guards, 'harvester', 16.5, 10.5);
    tick(state);
    expect(guards.targetIds).toEqual([]);
    expect(guard.order).toBeNull();
    state.raids.targets = [{ unit: 'any' }];
    expect(nearestRaidTarget(state)).toBeNull();
    const soldier = add('rifleInfantry', 'blue', 2.5, 2.5);
    expect(nearestRaidTarget(state)).toBe(soldier.id);
  });

  it('an order to attack them moves the units there instead, armed or not', () => {
    const workers = group();
    const tank = add('mainTank', 'blue', 8.5);
    const bot = add('repairBot', 'blue', 8.5, 12.5);
    const command: Command = {
      type: 'attack',
      faction: 'blue',
      unitIds: [tank.id, bot.id],
      targetId: workers.id,
    };
    tick(state, [command]);
    expect(tank.order?.type).toBe('move');
    expect(bot.order?.type).toBe('move');
    runTicks(state, 200);
    expect(apart(tank, workers)).toBeLessThanOrEqual(beside);
  });

  it('an order to attack them out of sight does nothing', () => {
    state = coveredMissionOn(...OPEN);
    const workers = group('green', 35.5);
    const tank = add('mainTank', 'blue', 2.5);
    runTicks(state, 1);
    tick(state, [{ type: 'attack', faction: 'blue', unitIds: [tank.id], targetId: workers.id }]);
    expect(tank.order).toBeNull();
  });
});

describe('workers change sides (AC-UNT-018.2)', () => {
  it('when an armed unit of the other side is beside them for the whole time', () => {
    const workers = group();
    add('rifleInfantry', 'blue', 20.5 + beside);
    runTicks(state, GO_OVER - 1);
    expect(workers.faction).toBe('green');
    expect(shareGoneOver(workers)).toBeCloseTo((GO_OVER - 1) / GO_OVER);
    tick(state);
    expect(workers.faction).toBe('blue');
    expect(state.units).toContain(workers);
    expect(shareGoneOver(workers)).toBe(0);
    expect(state.events).toContainEqual(
      expect.objectContaining({ type: 'workersWentOver', id: workers.id, faction: 'blue' }),
    );
  });

  it('back to Shinsei in the same way', () => {
    const workers = group('blue');
    add('augmentedTrooper', 'green', 21.5);
    runTicks(state, GO_OVER);
    expect(workers.faction).toBe('green');
  });

  it('not while nobody is beside them', () => {
    const workers = group();
    add('rifleInfantry', 'blue', 20.5 + beside + 0.1);
    runTicks(state, 2 * GO_OVER);
    expect(shareGoneOver(workers)).toBe(0);
    expect(workers.faction).toBe('green');
  });

  it('not while an armed unit of their own side is just within the distance', () => {
    const workers = group();
    // Artillery can't fire at what is so near, so that neither of the two falls.
    add('artillery', 'blue', 21.5);
    const guard = add('artillery', 'green', 20.5, 10.5 - near);
    runTicks(state, GO_OVER);
    expect(workers.faction).toBe('green');
    expect(shareGoneOver(workers)).toBe(0);
    guard.y = guard.prevY = guard.hold.y = 10.5 - near - 0.1;
    runTicks(state, GO_OVER);
    expect(workers.faction).toBe('blue');
  });

  it('begins again when it is interrupted', () => {
    const workers = group();
    const soldier = add('rifleInfantry', 'blue', 21.5);
    runTicks(state, GO_OVER - 1);
    remove(soldier);
    tick(state);
    expect(shareGoneOver(workers)).toBe(0);
    add('rifleInfantry', 'blue', 21.5);
    runTicks(state, GO_OVER - 1);
    expect(workers.faction).toBe('green');
  });

  it('not for units without a weapon, on either side', () => {
    const workers = group();
    const bot = add('repairBot', 'blue', 21.5);
    runTicks(state, 2 * GO_OVER);
    expect(workers.faction).toBe('green');
    remove(bot);
    add('harvester', 'green', 19.3);
    add('rifleInfantry', 'blue', 21.5);
    // It would fall before the time is over, and is there all the same at first.
    tick(state);
    expect(shareGoneOver(workers)).toBeGreaterThan(0);
  });

  it('for a deployed mech, and not while one of their own is near', () => {
    const workers = group();
    const mech = add('mech', 'blue', 21.5);
    expect(standDeployed(state, mech)).toBe(true);
    runTicks(state, GO_OVER);
    expect(workers.faction).toBe('blue');
    const guarded = group('green', 10.5, 20.5);
    expect(standDeployed(state, add('mech', 'green', 10.5, 17.5))).toBe(true);
    add('artillery', 'blue', 10.5, 21.5);
    tick(state);
    expect(shareGoneOver(guarded)).toBe(0);
  });

  it('takes no notice of animals, or of who has fallen', () => {
    const workers = group();
    add('nipper', 'wildlife', 21.5);
    const fallen = add('rifleInfantry', 'blue', 19.5);
    fallen.health = 0;
    tick(state);
    expect(shareGoneOver(workers)).toBe(0);
  });

  it('gives their sight to whoever has them', () => {
    state = coveredMissionOn(...OPEN);
    withoutFlares(state);
    const workers = group();
    const soldier = add('rifleInfantry', 'blue', 21.5);
    runTicks(state, GO_OVER);
    expect(workers.faction).toBe('blue');
    remove(soldier);
    const enemy = add('harvester', 'green', 22.5);
    tick(state);
    expect(canSee(state, 'blue', enemy)).toBe(true);
    remove(enemy);
    const other = add('harvester', 'red', 22.5);
    tick(state);
    expect(canSee(state, 'green', other)).toBe(false);
  });
});

describe('where workers walk (AC-UNT-018.3, 018.4)', () => {
  /** A group that has just come over to the player, who has nobody else there any more. */
  function joined(x = 20.5, y = 10.5): Unit {
    const workers = group('green', x, y);
    const soldier = add('rifleInfantry', 'blue', x + 1, y);
    runTicks(state, GO_OVER);
    expect(workers.faction).toBe('blue');
    remove(soldier);
    return workers;
  }

  it('to the nearest camp centre of the player', () => {
    build('campCentre', 34, 9);
    build('campCentre', 2, 9);
    build('campCentre', 22, 1, 'green');
    const workers = joined(24.5);
    runTicks(state, 60);
    expect(workers.x).toBeGreaterThan(25.5);
  });

  it('to another one if that falls', () => {
    const first = build('campCentre', 34, 9);
    build('campCentre', 2, 9);
    const workers = joined(24.5);
    runTicks(state, 60);
    first.health = 0;
    const { x } = workers;
    runTicks(state, 60);
    expect(workers.x).toBeLessThan(x);
  });

  it('keeps to one that it has set out for, although another becomes nearer', () => {
    build('campCentre', 34, 9);
    const workers = joined(20.5);
    runTicks(state, 30);
    build('campCentre', 15, 9);
    const { x } = workers;
    runTicks(state, 60);
    expect(workers.x).toBeGreaterThan(x);
  });

  it('nowhere without one that is finished, and on their way once there is one', () => {
    placeBuilding(state, 'campCentre', 'blue', 2, 9, { finished: false });
    const workers = joined();
    // It rises by itself, so it is held back.
    for (let i = 0; i < 40; i++) {
      const [site] = state.buildings;
      if (site) site.builtTicks = 0;
      tick(state);
    }
    expect(apart(workers, workers.workers?.home ?? { x: 0, y: 0 })).toBeLessThan(0.1);
    build('campCentre', 34, 9);
    runTicks(state, 60);
    expect(workers.x).toBeGreaterThan(21.5);
  });

  it('stops where they are when the last camp centre falls', () => {
    const camp = build('campCentre', 34, 9);
    const workers = joined();
    runTicks(state, 60);
    camp.health = 0;
    runTicks(state, 2);
    const { x } = workers;
    runTicks(state, 60);
    expect(workers.x).toBeCloseTo(x);
    expect(workers.order).toBeNull();
  });

  it('to where the player sends them, and they stay there', () => {
    build('campCentre', 34, 9);
    const workers = joined();
    tick(state, [move(workers, 12.5, 20.5)]);
    runTicks(state, 400);
    expect(apart(workers, { x: 12.5, y: 20.5 })).toBeLessThan(0.1);
  });

  it('and stay where the player stops them', () => {
    build('campCentre', 34, 9);
    const workers = joined();
    runTicks(state, 40);
    tick(state, [{ type: 'stop', faction: 'blue', unitIds: [workers.id] }]);
    const { x } = workers;
    runTicks(state, 60);
    expect(workers.x).toBeCloseTo(x);
  });

  it('back to their settlement once Shinsei have them again, whatever the player told them', () => {
    const workers = joined();
    tick(state, [move(workers, 8.5, 10.5)]);
    runTicks(state, 300);
    expect(workers.x).toBeCloseTo(8.5);
    const trooper = add('augmentedTrooper', 'green', 7.5);
    runTicks(state, GO_OVER);
    expect(workers.faction).toBe('green');
    remove(trooper);
    tick(state, [move(workers, 2.5, 2.5)]);
    runTicks(state, 400);
    expect(apart(workers, { x: 20.5, y: 10.5 })).toBeLessThanOrEqual(1);
    expect(workers.order).toBeNull();
  });

  it('goes over on the way too, and to the camp again when the player gets them back', () => {
    build('campCentre', 34, 9);
    const workers = joined();
    runTicks(state, 40);
    // They don't stop for whoever takes them, who has to go along.
    const trooper = add('augmentedTrooper', 'green', workers.x, workers.y + 1);
    startTravel(trooper, 33.5, workers.y + 1);
    runTicks(state, GO_OVER);
    expect(workers.faction).toBe('green');
    remove(trooper);
    const soldier = add('rifleInfantry', 'blue', workers.x, workers.y + 1);
    startTravel(soldier, 21.5, workers.y + 1);
    runTicks(state, GO_OVER);
    expect(workers.faction).toBe('blue');
    const { x } = workers;
    runTicks(state, 60);
    expect(workers.x).toBeGreaterThan(x + 1);
  });
});

describe('workers in the camp centre (AC-UNT-018.5)', () => {
  it('go inside, which is no loss', () => {
    build('campCentre', 26, 9);
    const workers = walkers();
    const events = eventsOver(200, 'workersSafe', 'destroyed');
    expect(events).toEqual([expect.objectContaining({ type: 'workersSafe', id: workers.id })]);
    expect(state.units).toEqual([]);
    expect(state.destroyed.blue).toBe(0);
  });

  it('also when the player sent them there', () => {
    build('campCentre', 26, 9);
    const workers = group('blue');
    tick(state, [move(workers, 27.5, 10.5)]);
    runTicks(state, 200);
    expect(state.units).toEqual([]);
  });

  it('not into one that is Shinsei’s, or that still rises', () => {
    build('campCentre', 22, 9, 'green');
    placeBuilding(state, 'campCentre', 'blue', 16, 9, { finished: false });
    group('blue');
    tick(state);
    expect(state.units).toHaveLength(1);
  });

  it('one group after another', () => {
    build('campCentre', 26, 9);
    for (const y of [9.5, 10.5, 11.5]) walkers(18.5, y);
    const events = eventsOver(400, 'workersSafe');
    expect(events).toHaveLength(3);
    expect(state.units).toEqual([]);
  });

  it('also when units stand all round it', () => {
    build('campCentre', 26, 9);
    for (let x = 25; x <= 29; x++) {
      for (let y = 8; y <= 12; y++) {
        const isRing = x === 25 || x === 29 || y === 8 || y === 12;
        if (isRing) add('mainTank', 'blue', x + 0.5, y + 0.5);
      }
    }
    for (const y of [9.5, 11.5]) walkers(18.5, y);
    expect(eventsOver(600, 'workersSafe')).toHaveLength(2);
    expect(state.units.every(({ type }) => type === 'mainTank')).toBe(true);
  });

  it('safe before anybody takes them in the same tick', () => {
    build('campCentre', 22, 9);
    const workers = group('blue', 21.2);
    const { workers: held } = workers;
    if (held) held.takenTicks = GO_OVER - 1;
    add('augmentedTrooper', 'green', 21.2, 11.5);
    expect(eventsOver(1, 'workersSafe', 'workersWentOver')).toEqual([
      expect.objectContaining({ type: 'workersSafe' }),
    ]);
  });
});

describe('workers who go back by themselves (AC-UNT-018.6)', () => {
  it('only where the scenario says so', () => {
    const workers = group('blue');
    runTicks(state, 2 * GO_BACK);
    expect(workers.faction).toBe('blue');
    expect(shareGoneOver(workers)).toBe(0);
    const harder = createMission({
      scenario: {
        name: 'test',
        map: { name: 'test', rows: OPEN },
        units: [{ type: 'workers', faction: 'blue', dx: 20, dy: 10 }],
        workersGoBack: true,
      },
      seed: 1,
    });
    runTicks(harder, GO_BACK - 1);
    const [other] = harder.units;
    if (!other) throw new Error('the workers are gone');
    expect(other.faction).toBe('blue');
    expect(shareGoneOver(other)).toBeCloseTo((GO_BACK - 1) / GO_BACK);
    tick(harder);
    expect(other.faction).toBe('green');
  });

  it('not with an armed unit of the player near, but with an unarmed one', () => {
    state.workersGoBack = true;
    const workers = group('blue');
    const soldier = add('rifleInfantry', 'blue', 20.5 + near);
    runTicks(state, 2 * GO_BACK);
    expect(workers.faction).toBe('blue');
    remove(soldier);
    add('repairBot', 'blue', 21.5);
    runTicks(state, GO_BACK);
    expect(workers.faction).toBe('green');
  });

  it('never from Shinsei', () => {
    state.workersGoBack = true;
    const workers = group();
    runTicks(state, 2 * GO_BACK);
    expect(workers.faction).toBe('green');
    expect(shareGoneOver(workers)).toBe(0);
  });
});

describe('workers in a mission', () => {
  it('stay where they start until they change sides', () => {
    build('campCentre', 30, 9);
    const workers = group('blue');
    runTicks(state, 60);
    expect(workers.x).toBe(20.5);
  });

  it('are no living unit of Shinsei’s, which would heal and mutate', () => {
    expect(group().living).toBeUndefined();
  });

  it('don’t keep a mission from being lost with the camp', () => {
    const camp = build('campCentre', 34, 9);
    build('campCentre', 2, 20, 'green');
    group('blue');
    state.judged = { win: true, lose: true };
    camp.health = 0;
    tick(state);
    expect(state.result?.outcome).toBe('lost');
  });

  it('can’t be made', () => {
    const barracks = build('barracks', 10, 10);
    tick(state, [
      { type: 'enqueue', faction: 'blue', buildingId: barracks.id, unitType: 'workers' },
    ]);
    expect(barracks.production?.queue ?? []).toEqual([]);
  });

  it('are plain data', () => {
    group();
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
});
