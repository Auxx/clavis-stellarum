import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { unitsMadeIn } from '../buildings/production';
import { secondsToTicks } from '../clock';
import { goTo } from '../combat/fight-on-the-way';
import type { Command } from '../commands';
import type { MechsNotDeployed } from '../events';
import { type Faction, FACTIONS, type Side } from '../faction';
import { TileKind, tileIndex } from '../map/map-data';
import { createMission, type MissionState, tick } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import type { ScenarioUnit } from '../scenarios/scenario';
import { addGuard, addGuardGroup } from '../testing/guards';
import { runTicks } from '../testing/run-ticks';
import { isOnFreeTile, missionOn, runUntilStill } from '../testing/units';
import { type UnitType, VALUES } from '../values';
import { hijackedBy } from './hijack';
import { checkMechs, DEPLOY_TICKS, isDeploying, standDeployed } from './mech';
import { repairedBy } from './repair';
import { createUnit, type FactionUnit, type Unit } from './unit';

const OPEN = ['B'.padEnd(24, '.'), ...Array<string>(13).fill('.'.repeat(24))];

const add = (state: MissionState, type: UnitType, x: number, y: number, faction: Side = 'blue') =>
  createUnit(state, type, faction, x, y);

/** Adds a mech that has been deployed for long. */
function addDeployed(state: MissionState, x: number, y: number, faction: Faction = 'blue'): Unit {
  const mech = add(state, 'mech', x, y, faction);
  if (!standDeployed(state, mech)) throw new Error('no place');
  return mech;
}

const ids = (units: readonly Unit[]) => units.map(({ id }) => id);
const deploy = (...units: Unit[]): Command => ({
  type: 'deploy',
  faction: 'blue',
  unitIds: ids(units),
});
const move = (x: number, y: number, ...units: Unit[]): Command => ({
  type: 'move',
  faction: 'blue',
  unitIds: ids(units),
  x,
  y,
});

const refusals = (state: MissionState) =>
  state.events.filter((event): event is MechsNotDeployed => event.type === 'mechsNotDeployed');
const fits = (state: MissionState, ...mechs: Unit[]) =>
  checkMechs(state, mechs).map((place) => place.fits);
const placeOf = ({ x, y }: Unit) => ({ x, y });

describe('making a mech (AC-UNT-011.1)', () => {
  it('is something the vehicle factory of every faction does', () => {
    const state = missionOn(...OPEN);
    for (const faction of FACTIONS)
      expect(unitsMadeIn(state, faction, 'vehicleFactory')).toContain('mech');
  });

  it('takes longer than any other unit that fights, and costs substrate only', () => {
    const { mech, ...others } = VALUES.units;
    expect(mech.water).toBe(0);
    for (const type of [
      'rifleInfantry',
      'rocketInfantry',
      'mainTank',
      'scoutVehicle',
      'arcBot',
    ] as const)
      expect(others[type].buildTime).toBeLessThan(mech.buildTime);
  });

  it('has to stop to fire', () => {
    const state = missionOn(...OPEN);
    const mech = add(state, 'mech', 5.5, 5.5);
    add(state, 'harvester', 8.5, 7.5, 'red');
    tick(state, [move(12.5, 5.5, mech)]);
    runTicks(state, secondsToTicks(2));
    expect(mech.travel).not.toBeNull();
    expect(mech.targetId).toBeNull();
    tick(state, [{ type: 'stop', faction: 'blue', unitIds: [mech.id] }]);
    runTicks(state, 2);
    expect(mech.targetId).not.toBeNull();
  });
});

describe('where a mech can deploy (AC-UNT-011.3)', () => {
  it('is the tile that it stands on, without a camp near it', () => {
    const state = missionOn(...OPEN);
    const mech = add(state, 'mech', 5.9, 5.1);
    expect(checkMechs(state, [mech])).toEqual([
      { mech, tile: { x: 5, y: 5, width: 1, height: 1 }, fits: true },
    ]);
  });

  it.each([
    ['ice', TileKind.Ice],
    ['substrate', TileKind.Substrate],
    ['shelter', TileKind.Shelter],
    ['a nest', TileKind.Nest],
    ['the fuel deposit (AC-BLD-010.2)', TileKind.FuelDeposit],
  ])('is not on %s, and the mech stays as it was', (_, kind) => {
    const state = missionOn(...OPEN);
    const mech = add(state, 'mech', 5.5, 5.5);
    state.map.tiles[tileIndex(state.map, 5, 5)] = kind;
    expect(fits(state, mech)).toEqual([false]);
    tick(state, [deploy(mech)]);
    expect(mech.deployed).toBeUndefined();
    expect(isBlocked(state.blocked, 5, 5)).toBe(false);
    expect(refusals(state)).toEqual([
      { type: 'mechsNotDeployed', faction: 'blue', count: 1, x: 5.5, y: 5.5 },
    ]);
  });

  // A wall of rock with one gap, at (12, 5).
  const gate = (gaps: number[]) =>
    OPEN.map((row, y) => (gaps.includes(y) ? row : `${row.slice(0, 12)}#${row.slice(13)}`));

  it('is not where it closes the last way (AC-BLD-002.10)', () => {
    const state = missionOn(...gate([5]));
    const mech = add(state, 'mech', 12.5, 5.5);
    expect(fits(state, mech)).toEqual([false]);
    tick(state, [deploy(mech)]);
    expect(mech.deployed).toBeUndefined();
    expect(refusals(state)).toHaveLength(1);
  });

  it('is not where it closes the last way together with the one before it', () => {
    const state = missionOn(...gate([5, 6]));
    const mechs = [add(state, 'mech', 12.5, 5.5), add(state, 'mech', 12.5, 6.5)];
    const other = add(state, 'mech', 5.5, 5.5);
    expect(fits(state, ...mechs, other)).toEqual([true, false, true]);
    tick(state, [deploy(...mechs, other)]);
    expect([...mechs, other].map(({ deployed }) => deployed !== undefined)).toEqual([
      true,
      false,
      true,
    ]);
    expect(refusals(state)).toMatchObject([{ count: 1, x: 12.5, y: 6.5 }]);
  });

  it('is not the tile of another mech of the group', () => {
    const state = missionOn(...OPEN);
    const mechs = [add(state, 'mech', 5.2, 5.5), add(state, 'mech', 5.9, 5.5)];
    expect(fits(state, ...mechs)).toEqual([true, false]);
  });
});

describe('deploying (AC-UNT-011.2, 011.4)', () => {
  it('blocks the tile at once, and walks to its middle', () => {
    const state = missionOn(...OPEN);
    const mech = add(state, 'mech', 5.1, 5.9);
    tick(state, [deploy(mech)]);
    expect(isBlocked(state.blocked, 5, 5)).toBe(true);
    expect(Math.hypot(mech.x - 5.1, mech.y - 5.9)).toBeLessThan(0.1);
    runTicks(state, DEPLOY_TICKS);
    expect(placeOf(mech)).toEqual({ x: 5.5, y: 5.5 });
    expect(state.units).toContain(mech);
  });

  it('takes 4 seconds, in which it cannot fire, and then fires its new gun', () => {
    const state = missionOn(...OPEN);
    const mech = add(state, 'mech', 5.5, 5.5);
    const target = add(state, 'harvester', 8.5, 5.5, 'red');
    tick(state, [deploy(mech)]);
    const begun = state.tick;
    expect(secondsToTicks(4)).toBe(DEPLOY_TICKS);
    while (state.tick < begun + secondsToTicks(4) - 1) {
      expect(isDeploying(mech, state.tick)).toBe(true);
      expect(state.events.some(({ type }) => type === 'fired')).toBe(false);
      tick(state);
    }
    expect(target.health).toBe(VALUES.units.harvester.health);
    runTicks(state, 3);
    expect(isDeploying(mech, state.tick)).toBe(false);
    expect(target.health).toBe(VALUES.units.harvester.health - 50);
  });

  it('refuses every other order from then on, and lets the rest of the group follow it', () => {
    const state = missionOn(...OPEN);
    const mech = add(state, 'mech', 5.5, 5.5);
    const tank = add(state, 'mainTank', 5.5, 8.5);
    const enemy = add(state, 'harvester', 21.5, 12.5, 'red');
    const bank = placeBuilding(state, 'fuelPlant', 'red', 20, 2, { finished: true });
    tick(state, [deploy(mech)]);
    const unitIds = [mech.id, tank.id];
    const orders: Command[] = [
      move(15.5, 5.5, mech, tank),
      { type: 'attack', faction: 'blue', unitIds, targetId: enemy.id },
      { type: 'attack', faction: 'blue', unitIds, targetId: bank.id },
      { type: 'stop', faction: 'blue', unitIds },
      deploy(mech, tank),
      move(15.5, 5.5, mech, tank),
    ];
    for (const command of orders) {
      tick(state, [command]);
      expect(mech.travel).toBeNull();
      expect(mech.order).toBeNull();
      expect(refusals(state)).toEqual([]);
    }
    runUntilStill(state, 2000);
    expect(placeOf(mech)).toEqual({ x: 5.5, y: 5.5 });
    // The whole of the group that can move goes where it was sent.
    expect(Math.hypot(tank.x - 15.5, tank.y - 5.5)).toBeLessThan(0.6);
  });

  it('forgets the order that it had', () => {
    const state = missionOn(...OPEN);
    const mech = add(state, 'mech', 5.5, 5.5);
    tick(state, [move(15.5, 5.5, mech)]);
    runTicks(state, 20);
    const { x } = mech;
    tick(state, [deploy(mech)]);
    runTicks(state, DEPLOY_TICKS);
    expect(Math.abs(mech.x - x)).toBeLessThan(0.6);
    expect(mech.travel).toBeNull();
  });

  it('moves other units off its tile, whoever they belong to', () => {
    const state = missionOn(...OPEN);
    const mech = add(state, 'mech', 5.5, 5.5);
    const others = [add(state, 'rifleInfantry', 5.2, 5.2), add(state, 'mainTank', 5.8, 5.6, 'red')];
    tick(state, [deploy(mech)]);
    runTicks(state, 60);
    for (const other of others) expect(isOnFreeTile(state, other)).toBe(true);
    expect(placeOf(mech)).toEqual({ x: 5.5, y: 5.5 });
  });

  it('has each of several deploy where it stands, side by side too', () => {
    const state = missionOn(...OPEN);
    const mechs = [4.6, 5.4, 6.5].map((x) => add(state, 'mech', x, 5.5));
    tick(state, [deploy(...mechs)]);
    runTicks(state, DEPLOY_TICKS);
    expect(mechs.map(placeOf)).toEqual([4.5, 5.5, 6.5].map((x) => ({ x, y: 5.5 })));
  });

  it('skips those that cannot, and says once how many', () => {
    const state = missionOn(...OPEN);
    const mechs = [3.5, 6.5, 9.5].map((x) => add(state, 'mech', x, 5.5));
    for (const x of [3, 6]) state.map.tiles[tileIndex(state.map, x, 5)] = TileKind.Substrate;
    tick(state, [deploy(...mechs)]);
    expect(mechs.map(({ deployed }) => deployed !== undefined)).toEqual([false, false, true]);
    expect(refusals(state)).toEqual([
      { type: 'mechsNotDeployed', faction: 'blue', count: 2, x: 3.5, y: 5.5 },
    ]);
  });

  it('tells once of each that begins, and of none that cannot (AC-SND-001.6)', () => {
    const state = missionOn(...OPEN);
    const mechs = [3.5, 6.5, 9.25].map((x) => add(state, 'mech', x, 5.5));
    state.map.tiles[tileIndex(state.map, 3, 5)] = TileKind.Substrate;
    const told = () => state.events.filter(({ type }) => type === 'mechDeploys');
    tick(state, [deploy(...mechs)]);
    expect(told()).toEqual([
      { type: 'mechDeploys', faction: 'blue', x: 6.5, y: 5.5 },
      { type: 'mechDeploys', faction: 'blue', x: 9.25, y: 5.5 },
    ]);
    for (let i = 0; i <= DEPLOY_TICKS; i++) {
      tick(state, [deploy(...mechs.slice(1))]);
      expect(told()).toEqual([]);
    }
  });

  it('works beside mobile camps in the same command, after them', () => {
    const state = missionOn(...OPEN);
    const camp = add(state, 'mobileCamp', 5.5, 5.5);
    const mech = add(state, 'mech', 10.5, 5.5);
    tick(state, [deploy(mech, camp)]);
    expect(state.buildings).toMatchObject([{ type: 'campCentre', x: 4, y: 4 }]);
    expect(mech.deployed).toBeDefined();
  });
});

describe('a deployed mech (AC-UNT-011.5, 011.6)', () => {
  it('turns only its gun to its target', () => {
    const state = missionOn(...OPEN);
    const mech = addDeployed(state, 10.5, 5.5);
    add(state, 'harvester', 10.5, 9.5, 'red').health = 1e6;
    runTicks(state, 40);
    expect(mech.hullAngle).toBe(0);
    expect(mech.turretAngle).toBeCloseTo(Math.PI / 2);
  });

  it('fires further than a main tank, and does not follow', () => {
    const state = missionOn(...OPEN);
    const mech = addDeployed(state, 10.5, 5.5);
    const near = add(state, 'harvester', 17.4, 5.5, 'red');
    const far = add(state, 'harvester', 18.6, 8.5, 'red');
    runTicks(state, 60);
    expect(near.health).toBeLessThan(VALUES.units.harvester.health);
    expect(far.health).toBe(VALUES.units.harvester.health);
    expect(placeOf(mech)).toEqual({ x: 10.5, y: 5.5 });
  });

  it('is never pushed, and is walked round', () => {
    const state = missionOn(...OPEN);
    const mech = addDeployed(state, 10.5, 5.5);
    const group = [4.5, 5.5, 6.5].map((y) => add(state, 'mainTank', 5.5, y));
    tick(state, [move(16.5, 5.5, ...group)]);
    for (let i = 0; i < 400; i++) {
      tick(state);
      expect(placeOf(mech)).toEqual({ x: 10.5, y: 5.5 });
      for (const tank of group) expect(isOnFreeTile(state, tank)).toBe(true);
    }
    for (const tank of group) expect(Math.hypot(tank.x - 16.5, tank.y - 5.5)).toBeLessThan(2);
  });

  it('frees its tile in the tick after the one that destroys it, and counts as a lost unit', () => {
    const state = missionOn(...OPEN);
    const mech = addDeployed(state, 10.5, 5.5);
    add(state, 'mobileCamp', 2.5, 2.5);
    mech.health = 0;
    tick(state);
    expect(state.units).not.toContain(mech);
    expect(isBlocked(state.blocked, 10, 5)).toBe(false);
    expect(state.events).toContainEqual(
      expect.objectContaining({ type: 'destroyed', kind: 'unit', id: mech.id, unitType: 'mech' }),
    );
    expect(state.destroyed.blue).toBe(1);
    const tank = add(state, 'mainTank', 8.5, 5.5);
    tick(state, [move(10.5, 5.5, tank)]);
    runUntilStill(state, 500);
    expect(Math.hypot(tank.x - 10.5, tank.y - 5.5)).toBeLessThan(0.3);
  });

  it('can be repaired, and stays', () => {
    const state = missionOn(...OPEN);
    const mech = addDeployed(state, 10.5, 5.5);
    mech.health -= 20;
    const bot = add(state, 'repairBot', 5.5, 8.5);
    tick(state, [{ type: 'repair', faction: 'blue', unitIds: [bot.id], targetId: mech.id }]);
    let repaired = false;
    for (let i = 0; i < 400; i++) {
      tick(state);
      repaired ||= repairedBy(state, bot) === mech;
    }
    expect(repaired).toBe(true);
    expect(mech.health).toBe(VALUES.units.mech.health);
    expect(placeOf(mech)).toEqual({ x: 10.5, y: 5.5 });
  });

  it("can't be hijacked", () => {
    const state = missionOn(...OPEN);
    const mech = addDeployed(state, 10.5, 5.5, 'red');
    mech.nextShotTick = Infinity;
    const bot = add(state, 'repairBot', 8.5, 5.5);
    tick(state, [{ type: 'hijack', faction: 'blue', unitIds: [bot.id], targetId: mech.id }]);
    runTicks(state, 100);
    expect(hijackedBy(state, bot)).toBeUndefined();
    expect(mech.faction).toBe('red');
    expect(state.units).toContain(bot);
  });

  it('stays at its post as a guard', () => {
    const state = missionOn(...OPEN);
    const group = addGuardGroup(state, 'gate', { x: 15.5, y: 5.5 });
    const mech = addGuard(state, group, 'mech', 15.5, 5.5);
    expect(standDeployed(state, mech)).toBe(true);
    const enemy = add(state, 'harvester', 5.5, 5.5);
    enemy.health = 1e6;
    runTicks(state, 200);
    expect(placeOf(mech)).toEqual({ x: 15.5, y: 5.5 });
    expect(mech.order).toBeNull();
  });

  it('stays in a raid, and fires at whoever comes in range', () => {
    const state = missionOn(...OPEN);
    const mech = addDeployed(state, 10.5, 5.5, 'red');
    for (let i = 0; i < 40; i++) {
      goTo(state, mech, { x: 2.5, y: 5.5 });
      tick(state);
    }
    expect(mech.order).toBeNull();
    expect(placeOf(mech)).toEqual({ x: 10.5, y: 5.5 });
  });

  const AROUND = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);

  it.each([
    ['nipper', 'wildlife'],
    ['slab', 'wildlife'],
    ['tamedBeast', 'green'],
    ['chimera', 'green'],
    ['mainTank', 'green'],
  ] as const)('is reached by a %s from every side', (type, side) => {
    for (const angle of AROUND) {
      const state = missionOn(...OPEN);
      const mech = addDeployed(state, 10.5, 6.5);
      mech.nextShotTick = Infinity;
      const [x, y] = [10.5 + 5 * Math.cos(angle), 6.5 + 5 * Math.sin(angle)];
      const attacker = add(state, type, x, y, side);
      attacker.order = { type: 'attack', targetId: mech.id, remembered: null, chase: null };
      runTicks(state, secondsToTicks(8));
      expect(mech.health, `from ${angle}`).toBeLessThan(VALUES.units.mech.health);
    }
  });
});

describe('a deployed mech in a corner of rock', () => {
  // The mech is at (10, 6), with rock above it and to its right.
  const corner = OPEN.map((row, y) => {
    if (y === 5) return `${row.slice(0, 10)}#${row.slice(11)}`;
    return y === 6 ? `${row.slice(0, 11)}#${row.slice(12)}` : row;
  });

  it.each([
    ['nipper', 'wildlife'],
    ['tamedBeast', 'green'],
  ] as const)('is reached by a %s that comes from behind the rock', (type, side) => {
    const state = missionOn(...corner);
    const mech = addDeployed(state, 10.5, 6.5);
    mech.nextShotTick = Infinity;
    const attacker = add(state, type, 15.5, 1.5, side);
    attacker.order = { type: 'attack', targetId: mech.id, remembered: null, chase: null };
    runTicks(state, secondsToTicks(12));
    expect(mech.health).toBeLessThan(VALUES.units.mech.health);
  });
});

describe('a scenario that starts with a deployed mech', () => {
  const start = (unit: Partial<ScenarioUnit> = {}, row = OPEN) =>
    createMission({
      scenario: {
        name: 'test',
        map: { name: 'test', rows: row },
        units: [{ type: 'mech', faction: 'red', dx: 5, dy: 5, angle: 1, deployed: true, ...unit }],
      },
      seed: 1,
    });

  it('has it ready to fire, with its gun the way it faces', () => {
    const state = start();
    const mech = state.units[0] as FactionUnit;
    expect(isBlocked(state.blocked, 5, 5)).toBe(true);
    expect(isDeploying(mech, state.tick)).toBe(false);
    expect(mech).toMatchObject({ turretAngle: 1, hullAngle: 1, deployed: { readyTick: 0 } });
  });

  it('refuses one that is no mech', () => {
    expect(() => start({ type: 'mainTank' })).toThrow("a mainTank can't be deployed");
  });
});
