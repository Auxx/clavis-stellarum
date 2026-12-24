import { placeBuilding } from '../../game/buildings/building';
import type { Faction } from '../../game/faction';
import type { BuildingType } from '../../game/values';
import { missionOn } from '../../game/testing/units';
import { WallJoins } from './wall-joins';

describe('WallJoins (AC-BLD-006.1)', () => {
  const state = () => missionOn('B.........', ...Array<string>(8).fill('..........'), '.........R');
  const put = (
    mission: ReturnType<typeof state>,
    x: number,
    y: number,
    faction: Faction = 'blue',
    finished = true,
    type: BuildingType = 'wall',
  ) => placeBuilding(mission, type, faction, x, y, { finished });
  const fill = (mission: ReturnType<typeof state>, joins = new WallJoins()) => {
    joins.fill(mission.buildings, mission.map);
    return joins;
  };

  it('joins walls of one faction on the side where another stands', () => {
    const mission = state();
    const middle = put(mission, 4, 4);
    const joins = fill(mission);
    expect(joins.of(middle)).toBe(0);
    for (const [x, y, bit] of [
      [4, 3, 1],
      [5, 4, 2],
      [4, 5, 4],
      [3, 4, 8],
    ] as const) {
      const neighbour = put(mission, x, y);
      fill(mission, joins);
      expect(joins.of(middle)).toBe(bit);
      expect(joins.of(neighbour)).toBe({ 1: 4, 2: 8, 4: 1, 8: 2 }[bit]);
      mission.buildings = [middle];
    }
  });

  it.each([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])(
    'has the shape %i when exactly those sides have a wall',
    (shape) => {
      const mission = state();
      const middle = put(mission, 4, 4);
      const sides: [number, number, number][] = [
        [4, 3, 1],
        [5, 4, 2],
        [4, 5, 4],
        [3, 4, 8],
      ];
      for (const [x, y, bit] of sides) if (shape & bit) put(mission, x, y);
      expect(fill(mission).of(middle)).toBe(shape);
    },
  );

  it('joins walls that are still rising, and a rising wall joins others', () => {
    const mission = state();
    const finished = put(mission, 2, 2);
    const rising = put(mission, 3, 2, 'blue', false);
    const joins = fill(mission);
    expect(joins.of(finished)).toBe(2);
    expect(joins.of(rising)).toBe(8);
  });

  it('does not join the walls of another faction, or other buildings', () => {
    const mission = state();
    const wall = put(mission, 4, 4);
    put(mission, 5, 4, 'red');
    put(mission, 3, 4, 'blue', true, 'gunTurret');
    const turret = put(mission, 4, 6, 'blue', true, 'gunTurret');
    put(mission, 4, 5, 'blue', true, 'gunTurret');
    const joins = fill(mission);
    expect(joins.of(wall)).toBe(0);
    // Always 0 for what is no wall.
    expect(joins.of(turret)).toBe(0);
    const red = mission.buildings.find(({ faction }) => faction === 'red');
    expect(red && joins.of(red)).toBe(0);
  });

  it('changes the neighbours of a wall in the next frame after it is destroyed', () => {
    const mission = state();
    const left = put(mission, 3, 4);
    const middle = put(mission, 4, 4);
    const right = put(mission, 5, 4);
    const joins = fill(mission);
    expect([joins.of(left), joins.of(middle), joins.of(right)]).toEqual([2, 10, 8]);
    mission.buildings = [left, right];
    fill(mission, joins);
    expect([joins.of(left), joins.of(right)]).toEqual([0, 0]);
  });

  it('forgets what was filled before, and keeps to the map', () => {
    const mission = state();
    const edge = put(mission, 0, 0);
    put(mission, 9, 9);
    const joins = fill(mission);
    expect(joins.of(edge)).toBe(0);
    expect(joins.of({ type: 'wall', faction: 'blue', x: 9, y: 9 })).toBe(0);
    // Off the map, which a rebuilt map may leave behind.
    const bigger = missionOn('B..........', '...........', '..........R');
    fill(bigger, joins);
    expect(joins.of({ type: 'wall', faction: 'blue', x: 9, y: 9 })).toBe(0);
    expect(joins.of({ type: 'wall', faction: 'blue', x: 30, y: 9 })).toBe(0);
  });
});
