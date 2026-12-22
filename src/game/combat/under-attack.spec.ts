import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import type { UnitUnderAttack } from '../events';
import type { Faction } from '../faction';
import { type MissionState, tick } from '../mission';
import { missionOn } from '../testing/units';
import { createUnit } from '../units/unit';
import type { UnitType } from '../values';

const OPEN = [`B${'.'.repeat(19)}`, ...Array<string>(7).fill('.'.repeat(20)), `${'.'.repeat(19)}R`];

const INTERVAL = secondsToTicks(10);

function setUp() {
  const state = missionOn(...OPEN);
  const add = (type: UnitType, faction: Faction, x: number, y = 4.5) =>
    createUnit(state, type, faction, x, y);
  return { state, add };
}

/** Runs ticks, and returns each "under attack" event with the tick it was raised on. */
function alertsOver(state: MissionState, ticks: number): [number, UnitUnderAttack][] {
  const alerts: [number, UnitUnderAttack][] = [];
  for (let i = 0; i < ticks; i++) {
    tick(state);
    for (const event of state.events) {
      if (event.type === 'underAttack') alerts.push([state.tick, event]);
    }
  }
  return alerts;
}

describe('a unit under attack (AC-UNT-006.3)', () => {
  it.each(['harvester', 'mobileCamp'] as const)(
    'raises an event when a %s is damaged, with what and where',
    (type) => {
      const { state, add } = setUp();
      const { id } = add(type, 'blue', 2.5);
      add('rifleInfantry', 'red', 5.5);
      expect(alertsOver(state, 1)).toEqual([
        [
          1,
          {
            type: 'underAttack',
            kind: 'unit',
            id,
            unitType: type,
            faction: 'blue',
            x: 2.5,
            y: 4.5,
          },
        ],
      ]);
    },
  );

  it.each(['mainTank', 'rifleInfantry', 'rocketInfantry'] as const)(
    'raises none when a %s is damaged',
    (type) => {
      const { state, add } = setUp();
      const unit = add(type, 'blue', 2.5);
      const { health } = unit;
      add('rifleInfantry', 'red', 5.5);
      expect(alertsOver(state, 20)).toEqual([]);
      expect(unit.health).toBeLessThan(health);
    },
  );

  it('raises one at most every 10 seconds, however often the unit is hit', () => {
    const { state, add } = setUp();
    add('harvester', 'blue', 2.5);
    add('rifleInfantry', 'red', 5.5);
    add('rifleInfantry', 'red', 5.5, 5.5);
    const ticks = alertsOver(state, 2 * INTERVAL + 1).map(([at]) => at);
    expect(ticks).toEqual([1, 1 + INTERVAL, 1 + 2 * INTERVAL]);
  });

  it('counts the 10 seconds for each unit on its own', () => {
    const { state, add } = setUp();
    const first = add('harvester', 'blue', 2.5);
    const second = add('harvester', 'blue', 2.5, 8.5);
    add('rifleInfantry', 'red', 5.5);
    expect(alertsOver(state, 1).map(([, { id }]) => id)).toEqual([first.id]);
    add('rifleInfantry', 'red', 5.5, 8.5);
    expect(alertsOver(state, 1).map(([, { id }]) => id)).toEqual([second.id]);
  });

  it('raises none while nothing damages the unit', () => {
    const { state, add } = setUp();
    add('harvester', 'blue', 2.5);
    add('rifleInfantry', 'red', 15.5);
    add('rifleInfantry', 'blue', 4.5);
    expect(alertsOver(state, 100)).toEqual([]);
  });

  it('raises one for the shot that destroys the unit too', () => {
    const { state, add } = setUp();
    const harvester = add('harvester', 'blue', 2.5);
    harvester.health = 1;
    add('rifleInfantry', 'red', 5.5);
    expect(alertsOver(state, 1)).toHaveLength(1);
    expect(state.units).not.toContain(harvester);
  });
});
