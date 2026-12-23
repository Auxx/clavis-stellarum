import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import type { Command } from '../commands';
import { nextRaids, routeOf, sendRaid } from '../enemy/raids';
import { createUnit } from '../units/unit';
import { type MissionState, tick } from '../mission';
import { countOf, setup, startRaid } from '../testing/raid-setup';
import { missionOn } from '../testing/units';
import { VALUES } from '../values';

const add = (substrate: number, water: number): Command => ({
  type: 'debugAddResources',
  faction: 'blue',
  substrate,
  water,
});

describe('debugAddResources (AC-APP-006.2)', () => {
  function setUp() {
    const state = missionOn('B...........', '...........R');
    state.resources = { blue: { substrate: 5, water: 6 }, red: { substrate: 7, water: 8 } };
    return state;
  }

  it('adds to what the faction has stored, and leaves the other faction alone', () => {
    const state = setUp();
    tick(state, [add(1000, 200)]);
    expect(state.resources).toEqual({
      blue: { substrate: 1005, water: 206 },
      red: { substrate: 7, water: 8 },
    });
  });

  it('leaves the part of a unit of water that the pumps keep (D-25.2)', () => {
    const state = setUp();
    state.pumpedWater = { blue: 0.75, red: 0.5 };
    tick(state, [add(0, 1000)]);
    expect(state.pumpedWater).toEqual({ blue: 0.75, red: 0.5 });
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
