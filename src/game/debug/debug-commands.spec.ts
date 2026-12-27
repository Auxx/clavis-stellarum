import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import type { Command } from '../commands';
import { nextRaids, routeOf, sendRaid } from '../enemy/raids';
import { createUnit, type FactionUnit, type Unit } from '../units/unit';
import { type MissionState, tick } from '../mission';
import { countOf, setup, startRaid } from '../testing/raid-setup';
import { missionOn } from '../testing/units';
import type { Faction } from '../faction';
import { runTicks } from '../testing/run-ticks';
import { VALUES, type WeaponType } from '../values';

const add = (substrate: number, water: number): Command => ({
  type: 'debugAddResources',
  faction: 'blue',
  substrate,
  water,
});

describe('debugAddResources (AC-APP-006.2)', () => {
  function setUp() {
    const state = missionOn('B...........', '...........R');
    state.resources.blue = { substrate: 5, water: 6 };
    state.resources.red = { substrate: 7, water: 8 };
    return state;
  }

  it('adds to what the faction has stored, and leaves the other faction alone', () => {
    const state = setUp();
    tick(state, [add(1000, 200)]);
    expect(state.resources).toMatchObject({
      blue: { substrate: 1005, water: 206 },
      red: { substrate: 7, water: 8 },
    });
  });

  it('leaves the part of a unit of water that the pumps keep (D-25.2)', () => {
    const state = setUp();
    state.pumpedWater = { blue: 0.75, red: 0.5, green: 0 };
    tick(state, [add(0, 1000)]);
    expect(state.pumpedWater).toEqual({ blue: 0.75, red: 0.5, green: 0 });
    expect(state.resources.blue).toEqual({ substrate: 5, water: 1006 });
  });

  it('counts twice when it is sent twice in one tick', () => {
    const state = setUp();
    tick(state, [add(1000, 0), add(1000, 0)]);
    expect(state.resources.blue).toEqual({ substrate: 2005, water: 6 });
  });
});

const raidCommand = (number: number): Command => ({ type: 'debugSendRaid', number });

/** Red's camp and something for its raids to head for. */
function setUpRaids(): MissionState {
  const state = setup();
  placeBuilding(state, 'fuelPlant', 'blue', 5, 5, { finished: true });
  return state;
}

const redUnits = (state: MissionState) => state.units.filter(({ faction }) => faction === 'red');

describe('debugSendRaid (AC-APP-006.6)', () => {
  const { scheduled, repeating } = VALUES.raids;

  it.each([1, 2, 3, 4, 5, 8])('sends raid %i at once, with its units and route', (number) => {
    const state = setUpRaids();
    tick(state, [raidCommand(number)]);
    const units = (scheduled[number - 1] ?? repeating).units;
    for (const type of ['rifleInfantry', 'rocketInfantry', 'mainTank'] as const) {
      expect(countOf(redUnits(state), type)).toBe(units[type]);
    }
    expect(state.raids.active).toHaveLength(1);
    expect(state.raids.active[0]).toMatchObject({
      number,
      route: routeOf(number - 1),
      waiting: [],
    });
    expect(state.raids.active[0]?.unitIds).toEqual(redUnits(state).map(({ id }) => id));
  });

  it('lets them out of the barracks and the vehicle factory at no cost (AC-MIS-002.2)', () => {
    const state = setUpRaids();
    const before = { ...state.resources.red };
    tick(state, [raidCommand(3)]);
    for (const unit of redUnits(state)) {
      const source = state.buildings.find(
        ({ type }) => type === (unit.type === 'mainTank' ? 'vehicleFactory' : 'barracks'),
      );
      expect(Math.abs(unit.x - ((source?.x ?? 0) + 1))).toBeLessThan(3);
      expect(Math.abs(unit.y - ((source?.y ?? 0) + 1.5))).toBeLessThan(3);
    }
    expect(state.resources.red).toEqual(before);
  });

  it.each([0, -1, 1.5, NaN, Infinity, -Infinity, 2 ** 53, 1e300])(
    'ignores the number %d',
    (number) => {
      const state = setUpRaids();
      tick(state, [raidCommand(number)]);
      expect(state.raids.active).toEqual([]);
      expect(state.units).toEqual([]);
    },
  );

  describe('as an extra raid (D-31.7)', () => {
    const timer = (state: MissionState) => ({
      nextTick: state.raids.nextTick,
      sent: state.raids.sent,
      next: nextRaids(state),
    });

    it('leaves the timer, the next raid and its units as they were', () => {
      const state = setUpRaids();
      const other = setUpRaids();
      startRaid(state, 1);
      startRaid(other, 1);
      tick(state, [raidCommand(4)]);
      tick(other);
      expect(timer(state)).toEqual(timer(other));
    });

    it('leaves a timer that has not started yet to start as usual', () => {
      const state = setUpRaids();
      tick(state, [raidCommand(1)]);
      const other = setUpRaids();
      tick(other);
      expect(timer(state)).toEqual(timer(other));
    });

    it('does not keep the raid from coming at its own time', () => {
      const state = setUpRaids();
      tick(state);
      const due = state.raids.nextTick ?? 0;
      tick(state, [raidCommand(1)]);
      state.units = [];
      state.tick = due - 1;
      tick(state);
      expect(state.raids.sent).toBe(1);
      expect(countOf(redUnits(state), 'rifleInfantry')).toBe(2);
      expect(state.raids.active.map(({ number }) => number)).toEqual([1]);
    });

    it('comes along with the raid that is due in the same tick', () => {
      const state = setUpRaids();
      tick(state);
      state.tick = (state.raids.nextTick ?? 0) - 1;
      tick(state, [raidCommand(1)]);
      expect(state.raids.active).toHaveLength(2);
      expect(redUnits(state)).toHaveLength(4);
    });

    it('can be sent twice in one tick, and both come', () => {
      const state = setUpRaids();
      tick(state, [raidCommand(1), raidCommand(1)]);
      expect(state.raids.active.map(({ number }) => number)).toEqual([1, 1]);
      expect(redUnits(state)).toHaveLength(4);
    });

    it('has units that wait for a free exit, and come when there is one (D-28.1)', () => {
      const state = setUpRaids();
      // Crowd every tile round the barracks with units that can do it no harm.
      for (let x = 42; x <= 47; x++) {
        for (let y = 4; y <= 9; y++) {
          if (x >= 44 && x <= 45 && y >= 6 && y <= 7) continue;
          createUnit(state, 'harvester', 'blue', x + 0.5, y + 0.5);
        }
      }
      tick(state, [raidCommand(1), raidCommand(1)]);
      expect(state.raids.active.map(({ waiting }) => waiting.length)).toEqual([2, 2]);
      state.units = state.units.filter(({ faction }) => faction !== 'blue');
      tick(state);
      expect(state.raids.active.map(({ waiting }) => waiting.length)).toEqual([0, 0]);
      expect(redUnits(state)).toHaveLength(4);
    });
  });

  describe('without a target (D-28.2)', () => {
    it('makes no raid that would only lose its units later in the tick', () => {
      const state = setup();
      sendRaid(state, 1);
      expect(state.raids.active).toEqual([]);
    });

    it('does nothing', () => {
      const state = setup();
      tick(state, [raidCommand(1)]);
      expect(state.raids.active).toEqual([]);
      expect(state.units).toEqual([]);
    });

    it('does nothing once the last target is destroyed', () => {
      const state = setUpRaids();
      for (const building of state.buildings) if (building.faction === 'blue') building.health = 0;
      tick(state, [raidCommand(1)]);
      expect(state.raids.active).toEqual([]);
    });

    it('does nothing in a mission without raids', () => {
      const state = setup({ raidTargets: [] });
      placeBuilding(state, 'fuelPlant', 'blue', 5, 5, { finished: true });
      tick(state, [raidCommand(1)]);
      expect(state.raids.active).toEqual([]);
    });
  });

  describe('with buildings that are gone (AC-MIS-002.2)', () => {
    const without = (...types: string[]) => {
      const state = setUpRaids();
      state.buildings = state.buildings.filter(({ type }) => !types.includes(type));
      return state;
    };

    it('brings only the tanks without the barracks', () => {
      const state = without('barracks');
      tick(state, [raidCommand(3)]);
      expect(redUnits(state).map(({ type }) => type)).toEqual(['mainTank']);
      expect(state.raids.active[0]?.waiting).toEqual([]);
    });

    it('leaves no empty raid without the vehicle factory either', () => {
      const state = without('barracks', 'vehicleFactory');
      tick(state, [raidCommand(3)]);
      expect(state.units.filter(({ faction }) => faction === 'red')).toEqual([]);
      expect(state.raids.active).toEqual([]);
    });
  });
});

const setRange = (weapon: WeaponType, range: number): Command => ({
  type: 'debugSetRange',
  weapon,
  range,
});

/** 40 by 9 tiles of open ground, where everyone sees everything. */
const OPEN = [`B${'.'.repeat(39)}`, ...Array<string>(7).fill('.'.repeat(40)), `${'.'.repeat(39)}R`];

describe('debugSetRange (AC-APP-006.7)', () => {
  const enemyOf = (faction: Faction): Faction => (faction === 'blue' ? 'red' : 'blue');
  const shooters = (state: MissionState) =>
    state.events.flatMap((event) => (event.type === 'fired' ? [event.shooterId] : []));
  const attack = (unit: FactionUnit, target: Unit): Command => ({
    type: 'attack',
    faction: unit.faction,
    unitIds: [unit.id],
    targetId: target.id,
  });

  const cases = (['rifleInfantry', 'rocketInfantry', 'mainTank'] as const).flatMap((type) =>
    (['blue', 'red'] as const).map((faction) => ({ type, faction })),
  );

  it.each(cases)('has a $faction $type fire that far from that tick', ({ type, faction }) => {
    const state = missionOn(...OPEN);
    const unit = createUnit(state, type, faction, 5.5, 4.5);
    // Unarmed, so that only the unit fires.
    createUnit(state, 'mobileCamp', enemyOf(faction), 5.5 + 8, 4.5);
    tick(state);
    expect(shooters(state)).toEqual([]);
    tick(state, [setRange(type, 8)]);
    expect(shooters(state)).toEqual([unit.id]);
  });

  it.each(cases)('has a $faction $type fire no farther', ({ type, faction }) => {
    const state = missionOn(...OPEN);
    createUnit(state, type, faction, 5.5, 4.5);
    const near = createUnit(state, 'mobileCamp', enemyOf(faction), 5.5 + 4, 4.5);
    tick(state, [setRange(type, 3.5)]);
    expect(shooters(state)).toEqual([]);
    runTicks(state, 60);
    expect(near.health).toBe(VALUES.units.mobileCamp.health);
  });

  it('takes a target away from a unit that was firing at it', () => {
    const state = missionOn(...OPEN);
    const unit = createUnit(state, 'rifleInfantry', 'blue', 5.5, 4.5);
    const target = createUnit(state, 'mobileCamp', 'red', 9.5, 4.5);
    tick(state);
    expect(unit.targetId).toBe(target.id);
    // The weapon isn't loaded again yet, so the unit would otherwise stay with its target.
    tick(state, [setRange('rifleInfantry', 3)]);
    expect(unit.targetId).toBeNull();
    // Nobody ordered it to go after the target.
    expect(unit.travel).toBeNull();
  });

  it.each(['blue', 'red'] as const)('changes the gun turrets of %s', (faction) => {
    const state = missionOn(...OPEN);
    placeBuilding(state, 'fuelPlant', faction, 30, 1, { finished: true });
    const turret = placeBuilding(state, 'gunTurret', faction, 5, 4, { finished: true });
    createUnit(state, 'mobileCamp', enemyOf(faction), 5.5 + 10, 4.5);
    tick(state);
    expect(shooters(state)).toEqual([]);
    tick(state, [setRange('gunTurret', 10)]);
    expect(shooters(state)).toEqual([turret.id]);
    runTicks(state, 40);
    tick(state, [setRange('gunTurret', 9.5)]);
    for (let i = 0; i < 40; i++) {
      expect(shooters(state)).toEqual([]);
      tick(state);
    }
  });

  it('leaves the other weapons as they are', () => {
    const state = missionOn(...OPEN);
    const before = { ...state.ranges };
    tick(state, [setRange('mainTank', 9)]);
    expect(state.ranges).toEqual({ ...before, mainTank: 9 });
  });

  it('stops a chase that now has its target in range, and fires', () => {
    const state = missionOn(...OPEN);
    const unit = createUnit(state, 'rifleInfantry', 'blue', 5.5, 4.5);
    const target = createUnit(state, 'mobileCamp', 'red', 17.5, 4.5);
    tick(state, [attack(unit, target)]);
    runTicks(state, 40);
    expect(unit.travel).not.toBeNull();
    expect(unit.x).toBeGreaterThan(6);
    tick(state, [setRange('rifleInfantry', 12)]);
    expect(unit.travel).toBeNull();
    expect(shooters(state)).toEqual([unit.id]);
    const { x } = unit;
    runTicks(state, 40);
    expect(unit.x).toBe(x);
  });

  it('sends an attacker after a target that is now out of range', () => {
    const state = missionOn(...OPEN);
    const unit = createUnit(state, 'rifleInfantry', 'blue', 5.5, 4.5);
    const target = createUnit(state, 'mobileCamp', 'red', 10, 4.5);
    tick(state, [attack(unit, target)]);
    expect(unit.travel).toBeNull();
    tick(state, [setRange('rifleInfantry', 2)]);
    expect(unit.travel).not.toBeNull();
    runTicks(state, 100);
    expect(unit.travel).toBeNull();
    expect(target.x - unit.x).toBeLessThanOrEqual(2);
    expect(target.x - unit.x).toBeGreaterThan(1.7);
    expect(unit.targetId).toBe(target.id);
  });

  it('has a raider leave what it met on the way once that is out of range', () => {
    const state = setup();
    const goal = placeBuilding(state, 'fuelPlant', 'blue', 5, 5, { finished: true });
    const [raider] = startRaid(state, 0);
    if (!raider) throw new Error('no raider');
    runTicks(state, 5 * 20);
    const met = createUnit(state, 'mobileCamp', 'blue', raider.x - 4, raider.y);
    runTicks(state, 2);
    expect(raider.order).toMatchObject({ type: 'attack', targetId: met.id });
    tick(state, [setRange('rifleInfantry', 1)]);
    expect(state.raids.active[0]?.targetId).toBe(goal.id);
    expect(raider.order).not.toMatchObject({ type: 'attack', targetId: met.id });
  });

  it.each([
    [0, 1],
    [-5, 1],
    [0.5, 1],
    [1, 1],
    [12, 12],
    [12.5, 12],
    [Infinity, 12],
  ])('brings %d into the range from 1 to 12, as %d (D-31.8)', (sent, expected) => {
    const state = missionOn(...OPEN);
    tick(state, [setRange('mainTank', sent)]);
    expect(state.ranges.mainTank).toBe(expected);
  });

  it('ignores a range that is not a number', () => {
    const state = missionOn(...OPEN);
    tick(state, [setRange('mainTank', NaN)]);
    expect(state.ranges.mainTank).toBe(VALUES.weapons.mainTank.range);
  });

  it('takes the last of several in one tick', () => {
    const state = missionOn(...OPEN);
    tick(state, [setRange('mainTank', 9), setRange('mainTank', 7)]);
    expect(state.ranges.mainTank).toBe(7);
  });
});
