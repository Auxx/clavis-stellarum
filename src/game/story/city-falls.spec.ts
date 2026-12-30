import { describe, expect, it } from 'vitest';
import { type Building, placeBuilding } from '../buildings/building';
import { type MissionState, tick } from '../mission';
import { happenedNow, missionWithScript } from '../testing/story';
import { standDeployed } from '../units/mech';
import { createUnit } from '../units/unit';
import { VALUES } from '../values';
import { cityGoals, lostBeforeFall } from './city-falls';
import type { GoalSteps } from './goals';

/** Goals of every kind, none of which is done by itself. */
const BEFORE: GoalSteps = [
  [{ id: 'never', done: () => false }],
  [
    { id: 'counted', count: () => 1, needed: 3 },
    { id: 'timed', seconds: 500 },
    { id: 'drained', percent: () => 10 },
  ],
];

/** The head office takes 30 to 33 across and 10 to 13 down. */
function mission(before?: GoalSteps): { state: MissionState; office: Building } {
  const state = missionWithScript({
    goals: cityGoals('green', before),
    lost: lostBeforeFall('green'),
  });
  const office = placeBuilding(state, 'headOffice', 'green', 30, 10, { finished: true });
  // Without one the mission is lost at once.
  placeBuilding(state, 'campCentre', 'blue', 4, 10, { finished: true });
  return { state, office };
}

const fall = (state: MissionState, office: Building) => {
  office.health = 0;
  tick(state);
};
const undone = (state: MissionState) =>
  state.story?.goals.filter(({ done }) => !done).map(({ id }) => id);
const { searchWithin } = VALUES.headOffice;

describe('the goals that an attack on a city ends with (AC-WAR-011.7)', () => {
  it('searches the ruins from the distance in values.md', () => {
    expect(VALUES.headOffice).toEqual({ searchWithin: 2 });
  });

  it('has the player destroy the head office, and then search its ruins, both at its middle', () => {
    const { state, office } = mission();
    const tank = createUnit(state, 'mainTank', 'blue', 15.5, 12.5);
    tick(state);
    expect(undone(state)).toEqual(['headOfficeDestroyed']);
    expect(state.story?.goals.at(-1)?.place).toEqual({ x: 32, y: 12 });
    fall(state, office);
    expect(happenedNow(state)).toEqual(['headOfficeDestroyed']);
    tick(state);
    expect(undone(state)).toEqual(['ruinsSearched']);
    expect(state.story?.goals.at(-1)?.place).toEqual({ x: 32, y: 12 });
    tank.x = 30 - searchWithin - 0.1;
    tick(state);
    expect(undone(state)).toEqual(['ruinsSearched']);
    tank.x = 30 - searchWithin + 0.1;
    tick(state);
    expect(happenedNow(state)).toEqual(['ruinsSearched']);
    expect(state.story?.endsAt).not.toBeNull();
  });

  it('is done at once with a unit that is there already', () => {
    const { state, office } = mission();
    createUnit(state, 'repairBot', 'blue', 29.5, 12.5);
    fall(state, office);
    expect(happenedNow(state)).toEqual(['headOfficeDestroyed', 'ruinsSearched']);
  });

  it("isn't done by a unit of anybody else", () => {
    const { state, office } = mission();
    createUnit(state, 'mainTank', 'blue', 15.5, 12.5);
    createUnit(state, 'tamedBeast', 'green', 29.5, 12.5);
    createUnit(state, 'mainTank', 'red', 32.5, 14.5);
    fall(state, office);
    tick(state);
    expect(undone(state)).toEqual(['ruinsSearched']);
  });

  it('counts a deployed mech near the ruins, but not one far away while another unit can go', () => {
    const near = mission();
    const [mech] = [createUnit(near.state, 'mech', 'blue', 29.5, 12.5)];
    if (mech) standDeployed(near.state, mech);
    createUnit(near.state, 'mainTank', 'blue', 15.5, 12.5);
    fall(near.state, near.office);
    expect(undone(near.state)).toEqual([]);

    const far = mission();
    standDeployed(far.state, createUnit(far.state, 'mech', 'blue', 20.5, 12.5));
    createUnit(far.state, 'mainTank', 'blue', 15.5, 12.5);
    fall(far.state, far.office);
    tick(far.state);
    expect(undone(far.state)).toEqual(['ruinsSearched']);
  });

  it('is done at once for a player without any unit that can move', () => {
    const none = mission();
    fall(none.state, none.office);
    expect(undone(none.state)).toEqual([]);

    const mechOnly = mission();
    standDeployed(mechOnly.state, createUnit(mechOnly.state, 'mech', 'blue', 20.5, 12.5));
    fall(mechOnly.state, mechOnly.office);
    expect(undone(mechOnly.state)).toEqual([]);
  });

  it('is done once the last unit that could go there is lost', () => {
    const { state, office } = mission();
    const tank = createUnit(state, 'mainTank', 'blue', 15.5, 12.5);
    fall(state, office);
    expect(undone(state)).toEqual(['ruinsSearched']);
    tank.health = 0;
    tick(state);
    expect(undone(state)).toEqual([]);
  });
});

describe('a head office that is destroyed before its goal (AC-WAR-011.10)', () => {
  it('has all goals before the last count as done, of every kind', () => {
    const { state, office } = mission(BEFORE);
    createUnit(state, 'mainTank', 'blue', 15.5, 12.5);
    tick(state);
    expect(undone(state)).toEqual(['never']);
    fall(state, office);
    expect(happenedNow(state)).toEqual([
      'never',
      'counted',
      'timed',
      'drained',
      'headOfficeDestroyed',
    ]);
    expect(undone(state)).toEqual(['ruinsSearched']);
  });

  it('leaves those goals as they are until then', () => {
    const { state } = mission([
      [{ id: 'soon', done: ({ tick }) => tick >= 3 }],
      [{ id: 'counted', count: () => 1, needed: 3 }],
    ]);
    for (let i = 0; i < 5; i++) tick(state);
    expect(undone(state)).toEqual(['counted']);
    expect(state.story?.goals.at(-1)?.count).toEqual({ now: 1, needed: 3 });
  });
});

describe('losing an attack on a city (AC-WAR-011.8, 011.11)', () => {
  const loseCamp = (state: MissionState) => {
    for (const building of state.buildings) {
      if (building.type === 'campCentre') building.health = 0;
    }
  };

  it('is lost without a camp while the city stands', () => {
    const { state } = mission();
    createUnit(state, 'mainTank', 'blue', 15.5, 12.5);
    loseCamp(state);
    tick(state);
    expect(state.result?.outcome).toBe('lost');
  });

  it("isn't when the last camp centre falls in the same tick as the head office", () => {
    const { state, office } = mission();
    createUnit(state, 'mainTank', 'blue', 15.5, 12.5);
    loseCamp(state);
    fall(state, office);
    for (let i = 0; i < 100; i++) tick(state);
    expect(state.result).toBeUndefined();
    expect(undone(state)).toEqual(['ruinsSearched']);
  });

  it("isn't when it falls afterwards, and is still won", () => {
    const { state, office } = mission();
    const tank = createUnit(state, 'mainTank', 'blue', 15.5, 12.5);
    fall(state, office);
    loseCamp(state);
    for (let i = 0; i < 100; i++) tick(state);
    expect(state.result).toBeUndefined();
    tank.x = 29.5;
    tick(state);
    tick(state, [{ type: 'storyHeard' }]);
    expect(state.result?.outcome).toBe('won');
  });
});
