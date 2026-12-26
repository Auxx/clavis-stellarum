import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import type { Command } from '../commands';
import type { Faction } from '../faction';
import type { TilePosition } from '../map/map-data';
import { type MissionState, tick } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { isOnFreeTile, missionOn } from '../testing/units';
import { createUnit } from '../units/unit';
import { VALUES } from '../values';
import { placeBuilding } from './building';
import { checkConstruction, constructionOf } from './construction';
import { canPlace, canPlaceLine } from './placement';
import { buildingAt, buildingsOf } from './queries';
import { checkWalls } from './walls';

const WIDE = Array.from({ length: 24 }, (_, y) =>
  y === 0 ? 'B' + '.'.repeat(39) : y === 23 ? '.'.repeat(39) + 'R' : '.'.repeat(40),
);
const COST = VALUES.buildings.wall.substrate;
const RISE = secondsToTicks(VALUES.buildings.wall.buildTime);

/** A map with a finished camp centre at 10..12 × 8..10, whose area is 2..20 × 0..18. */
function setUp(rows: string[] = WIDE) {
  const state = missionOn(...rows);
  const centre = placeBuilding(state, 'campCentre', 'blue', 10, 8, { finished: true });
  return { state, centre };
}

const at = (x: number, y: number): TilePosition => ({ x, y });
const line = (from: TilePosition, to: TilePosition, faction: Faction = 'blue'): Command => ({
  type: 'constructWalls',
  faction,
  from,
  to,
});
const cancel = (buildingId: number): Command => ({
  type: 'cancelConstruction',
  faction: 'blue',
  buildingId,
});
const wallsOf = (state: MissionState) => buildingsOf(state, 'blue', 'wall');
const placesOf = (state: MissionState) => wallsOf(state).map(({ x, y }) => at(x, y));
const substrate = (state: MissionState) => state.resources.blue.substrate;
const ticksOf = (state: MissionState, count: number) => {
  for (let i = 0; i < count; i++) tick(state);
};

describe('a line of walls (AC-BLD-006.1, D-33.5)', () => {
  it('goes across or down, from the first end to the other, in any direction', () => {
    for (const [from, to, places] of [
      [at(5, 13), at(7, 13), [at(5, 13), at(6, 13), at(7, 13)]],
      [at(7, 13), at(5, 13), [at(7, 13), at(6, 13), at(5, 13)]],
      [at(5, 13), at(5, 15), [at(5, 13), at(5, 14), at(5, 15)]],
      [at(5, 15), at(5, 13), [at(5, 15), at(5, 14), at(5, 13)]],
      [at(5, 13), at(5, 13), [at(5, 13)]],
    ] as const) {
      const { state, centre } = setUp();
      tick(state, [line(from, to)]);
      expect(placesOf(state)).toEqual(places);
      expect(substrate(state)).toBe(VALUES.start.substrate - places.length * COST);
      for (const wall of wallsOf(state)) {
        expect(wall).toMatchObject({ finished: false, campId: centre.id });
        expect(isBlocked(state.blocked, wall.x, wall.y)).toBe(true);
      }
    }
  });

  it('has at most 10 walls', () => {
    expect(VALUES.construction.maxWallLine).toBe(10);
    const { state } = setUp();
    tick(state, [line(at(4, 13), at(14, 13))]);
    expect(wallsOf(state)).toEqual([]);
    expect(substrate(state)).toBe(VALUES.start.substrate);
    tick(state, [line(at(4, 13), at(13, 13))]);
    expect(wallsOf(state)).toHaveLength(10);
  });

  it.each([
    ['aslant', at(5, 13), at(7, 14)],
    ['between tiles', at(5.5, 13), at(7.5, 13)],
    ['nowhere', at(NaN, 13), at(NaN, 13)],
    ['without an end', at(5, 13), at(Infinity, 13)],
  ])('is refused if it runs %s', (_, from, to) => {
    const { state } = setUp();
    expect(checkWalls(state, 'blue', from, to).refusal).toBe('notALine');
    tick(state, [line(from, to)]);
    expect(wallsOf(state)).toEqual([]);
    expect(substrate(state)).toBe(VALUES.start.substrate);
  });

  it('leaves out the tiles where no wall can stand, and does not charge for them', () => {
    const rows = WIDE.map((row, y) =>
      y === 13 ? row.slice(0, 5) + '#.s' + row.slice(8, 9) + 'i' + row.slice(10) : row,
    );
    const { state } = setUp(rows);
    placeBuilding(state, 'gunTurret', 'blue', 11, 13, { finished: true });
    const { place, cost, refusal } = checkWalls(state, 'blue', at(5, 13), at(12, 13));
    expect(refusal).toBeNull();
    expect(place.tiles).toEqual([at(6, 13), at(8, 13), at(10, 13), at(12, 13)]);
    expect(place.blocked).toEqual([at(5, 13), at(7, 13), at(9, 13), at(11, 13)]);
    expect(cost).toEqual({ substrate: 4 * COST });
    tick(state, [line(at(5, 13), at(12, 13))]);
    expect(placesOf(state)).toEqual(place.tiles);
    expect(substrate(state)).toBe(VALUES.start.substrate - 4 * COST);
  });

  it('leaves out what is outside the area, and is refused if nothing is left', () => {
    const { state } = setUp();
    expect(canPlaceLine(state, 'blue', at(18, 13), at(23, 13))).toMatchObject({
      tiles: [at(18, 13), at(19, 13), at(20, 13)],
      blocked: [at(21, 13), at(22, 13), at(23, 13)],
      reason: null,
    });
    expect(checkWalls(state, 'blue', at(21, 13), at(23, 13))).toMatchObject({
      place: { tiles: [], reason: 'outOfArea', campId: null },
      refusal: 'outOfArea',
    });
    expect(checkWalls(state, 'blue', at(10, 8), at(12, 8)).refusal).toBe('occupied');
  });

  it('is refused if the walls that are left cannot be paid', () => {
    const { state } = setUp();
    state.resources.blue.substrate = 3 * COST - 1;
    expect(checkWalls(state, 'blue', at(5, 13), at(7, 13)).refusal).toBe('cost');
    tick(state, [line(at(5, 13), at(7, 13))]);
    expect(wallsOf(state)).toEqual([]);
    expect(substrate(state)).toBe(3 * COST - 1);
    // Two of the five tiles are under the camp centre, so three can be paid.
    state.resources.blue.substrate = 3 * COST;
    tick(state, [line(at(11, 9), at(11, 13))]);
    expect(placesOf(state)).toEqual([at(11, 11), at(11, 12), at(11, 13)]);
    expect(substrate(state)).toBe(0);
  });

  it('is refused without a camp centre, and where the mission offers no walls', () => {
    const { state } = setUp();
    tick(state, [line(at(5, 13), at(7, 13), 'red')]);
    expect(buildingsOf(state, 'red')).toEqual([]);
    state.canMake.buildings = ['fuelPlant'];
    expect(checkWalls(state, 'blue', at(5, 13), at(7, 13)).refusal).toBe('unavailable');
    tick(state, [line(at(5, 13), at(7, 13))]);
    expect(wallsOf(state)).toEqual([]);
  });

  it('belongs to the camp centre of its first wall, and leaves out what that one does not hold', () => {
    const { state, centre } = setUp();
    // Its area is 16..34.
    const second = placeBuilding(state, 'campCentre', 'blue', 24, 8, { finished: true });
    const place = canPlaceLine(state, 'blue', at(14, 13), at(23, 13));
    expect(place.campId).toBe(centre.id);
    expect(place.tiles.at(-1)).toEqual(at(20, 13));
    const back = canPlaceLine(state, 'blue', at(23, 13), at(14, 13));
    expect(back.campId).toBe(second.id);
    expect(back.tiles.at(-1)).toEqual(at(16, 13));
  });

  it('is what the check said, which changes nothing', () => {
    const { state } = setUp();
    const before = JSON.stringify(state);
    checkWalls(state, 'blue', at(5, 13), at(9, 13));
    expect(JSON.stringify(state)).toBe(before);
  });
});

describe('units in the way of a line (AC-BLD-002.8)', () => {
  it('move off all of it', () => {
    const { state } = setUp();
    const units = [5.5, 6.5, 7.5, 8.5].map((x) =>
      createUnit(state, 'rifleInfantry', 'blue', x, 13.5),
    );
    tick(state, [line(at(4, 13), at(10, 13))]);
    expect(wallsOf(state)).toHaveLength(7);
    for (const unit of units) expect(isOnFreeTile(state, unit)).toBe(true);
  });

  it('are not shut in by it, though each wall alone would leave a way out', () => {
    // A bay of 3 × 2 tiles at 14..16 × 13..14, open at the top.
    const rows = WIDE.map((row, y) => {
      if (y >= 12 && y <= 14) return row.slice(0, 13) + '#...#' + row.slice(18);
      return y === 15 ? row.slice(0, 13) + '#####' + row.slice(18) : row;
    });
    const { state } = setUp(rows);
    const unit = createUnit(state, 'rifleInfantry', 'blue', 15.5, 14.5);
    tick(state, [line(at(14, 12), at(16, 12))]);
    expect(wallsOf(state)).toHaveLength(3);
    // Above the walls or below the rock, whichever is nearer, but not in the bay.
    expect(isOnFreeTile(state, unit)).toBe(true);
    expect(unit.y < 12 || unit.y > 16).toBe(true);
  });
});

describe('never closed (AC-BLD-006.5, AC-BLD-002.10)', () => {
  /** Two halves with rock between them and a gap of three tiles at 14 × 8..10. */
  const HALVES = WIDE.map((row, y) =>
    y >= 8 && y <= 10 ? row : row.slice(0, 14) + '#' + row.slice(15),
  );

  it('refuses a line that closes a gap which none of its walls would close alone', () => {
    const { state } = setUp(HALVES);
    for (const y of [8, 9, 10]) {
      expect(canPlace(state, 'blue', 'wall', 14, y).allowed, `row ${y}`).toBe(true);
    }
    // Also when the line goes on over the rock.
    for (const [from, to] of [
      [at(14, 8), at(14, 10)],
      [at(14, 12), at(14, 5)],
    ] as const) {
      const { place, refusal } = checkWalls(state, 'blue', from, to);
      expect(refusal).toBe('cutsMap');
      expect(place).toMatchObject({ tiles: [], reason: 'cutsMap', campId: null });
      // The whole line is shown as not allowed.
      expect(place.blocked).toHaveLength(Math.abs(to.y - from.y) + 1);
      tick(state, [line(from, to)]);
      expect(wallsOf(state)).toEqual([]);
    }
    expect(substrate(state)).toBe(VALUES.start.substrate);
  });

  it('allows one that leaves a gap, which then cannot be closed any more', () => {
    const { state } = setUp(HALVES);
    tick(state, [line(at(14, 8), at(14, 9))]);
    expect(wallsOf(state)).toHaveLength(2);
    // Also while the walls are still rising.
    expect(checkWalls(state, 'blue', at(14, 10), at(14, 10)).refusal).toBe('cutsMap');
    expect(checkConstruction(state, 'blue', 'wall', 14, 10).refusal).toBe('cutsMap');
  });

  it('costs no more to check than a building, and nothing for the same line again', () => {
    const { state } = setUp();
    let reads = 0;
    state.blocked.tiles = new Proxy(state.blocked.tiles, {
      get(target, key, receiver) {
        if (typeof key === 'string' && /^\d+$/.test(key)) reads++;
        return Reflect.get(target, key, receiver) as unknown;
      },
    });
    const readsOf = (ask: () => unknown) => {
      reads = 0;
      ask();
      return reads;
    };
    const one = readsOf(() => canPlace(state, 'blue', 'fuelPlant', 5, 13));
    const ten = readsOf(() => canPlaceLine(state, 'blue', at(4, 13), at(13, 13)));
    expect(ten).toBeGreaterThan(0);
    expect(ten).toBeLessThan(1.1 * one);
    const again = readsOf(() => canPlaceLine(state, 'blue', at(4, 13), at(13, 13)));
    expect(again).toBeLessThan(100);
  });
});

describe('one construction (AC-BLD-006.3)', () => {
  it('has the walls rise one after another from the first end', () => {
    const { state } = setUp();
    tick(state, [line(at(7, 13), at(5, 13))]);
    // The tick that started it counted as the first.
    ticksOf(state, RISE - 2);
    expect(wallsOf(state).map(({ finished }) => finished)).toEqual([false, false, false]);
    expect(wallsOf(state).map(({ builtTicks }) => builtTicks)).toEqual([RISE - 1, 0, 0]);
    tick(state);
    expect(wallsOf(state).map(({ finished }) => finished)).toEqual([true, false, false]);
    expect(wallsOf(state).map(({ builtTicks }) => builtTicks)).toEqual([RISE, 0, 0]);
    ticksOf(state, 2 * RISE - 1);
    expect(wallsOf(state).map(({ finished }) => finished)).toEqual([true, true, false]);
    tick(state);
    expect(wallsOf(state).map(({ finished }) => finished)).toEqual([true, true, true]);
  });

  it('keeps the camp centre busy until the last wall is up', () => {
    const { state, centre } = setUp();
    tick(state, [line(at(5, 13), at(7, 13)), line(at(5, 15), at(7, 15))]);
    expect(wallsOf(state)).toHaveLength(3);
    ticksOf(state, 3 * RISE - 2);
    expect(constructionOf(state, centre.id)).toBeDefined();
    expect(checkConstruction(state, 'blue', 'fuelPlant', 5, 4).refusal).toBe('busy');
    expect(checkWalls(state, 'blue', at(5, 15), at(7, 15)).refusal).toBe('busy');
    tick(state);
    expect(constructionOf(state, centre.id)).toBeUndefined();
    expect(checkWalls(state, 'blue', at(5, 15), at(7, 15)).refusal).toBeNull();
  });

  it('leaves another camp centre to construct at the same time', () => {
    const { state } = setUp();
    placeBuilding(state, 'campCentre', 'blue', 30, 8, { finished: true });
    tick(state, [line(at(5, 13), at(6, 13)), line(at(30, 13), at(31, 13))]);
    ticksOf(state, RISE - 1);
    expect(wallsOf(state).map(({ finished }) => finished)).toEqual([true, false, true, false]);
  });

  it('goes on with the next wall when the one that is rising is destroyed', () => {
    const { state } = setUp();
    tick(state, [line(at(5, 13), at(7, 13))]);
    const [first, second] = wallsOf(state);
    if (!first || !second) throw new Error('no walls');
    first.health = 0;
    ticksOf(state, RISE);
    expect(wallsOf(state)).toHaveLength(2);
    expect(second.finished).toBe(true);
  });

  it.each([0, 1, 2])(
    'is cancelled as a whole by its unfinished wall %i, but keeps what is finished',
    (index) => {
      const { state, centre } = setUp();
      tick(state, [line(at(5, 13), at(8, 13))]);
      ticksOf(state, RISE + 5);
      const unfinished = wallsOf(state).filter(({ finished }) => !finished);
      expect(unfinished).toHaveLength(3);
      tick(state, [cancel(unfinished[index]?.id ?? 0)]);
      expect(placesOf(state)).toEqual([at(5, 13)]);
      expect(substrate(state)).toBe(VALUES.start.substrate - COST);
      expect(isBlocked(state.blocked, 5, 13)).toBe(true);
      for (const x of [6, 7, 8]) expect(isBlocked(state.blocked, x, 13)).toBe(false);
      expect(constructionOf(state, centre.id)).toBeUndefined();
      // A finished wall can't be cancelled.
      tick(state, [cancel(wallsOf(state)[0]?.id ?? 0)]);
      expect(wallsOf(state)).toHaveLength(1);
    },
  );

  it('gives nothing back for a wall that was destroyed', () => {
    const { state } = setUp();
    tick(state, [line(at(5, 13), at(7, 13))]);
    const [, second, third] = wallsOf(state);
    if (!second || !third) throw new Error('no walls');
    second.health = 0;
    tick(state);
    tick(state, [cancel(third.id)]);
    expect(wallsOf(state)).toEqual([]);
    expect(substrate(state)).toBe(VALUES.start.substrate - COST);
  });

  it('is cancelled without the line of another camp centre', () => {
    const { state } = setUp();
    placeBuilding(state, 'campCentre', 'blue', 30, 8, { finished: true });
    tick(state, [line(at(5, 13), at(6, 13)), line(at(30, 13), at(31, 13))]);
    tick(state, [cancel(buildingAt(state, at(31, 13))?.id ?? 0)]);
    expect(placesOf(state)).toEqual([at(5, 13), at(6, 13)]);
  });

  it('stops rising when the camp centre is gone, and can still be cancelled', () => {
    const { state, centre } = setUp();
    tick(state, [line(at(5, 13), at(7, 13))]);
    centre.health = 0;
    ticksOf(state, 4 * RISE);
    expect(wallsOf(state).map(({ finished }) => finished)).toEqual([false, false, false]);
    tick(state, [cancel(wallsOf(state)[1]?.id ?? 0)]);
    expect(wallsOf(state)).toEqual([]);
    expect(substrate(state)).toBe(VALUES.start.substrate);
  });
});

describe('telling that a line began (AC-SND-001.1)', () => {
  const began = (state: MissionState) =>
    state.events.filter(({ type }) => type === 'constructionBegan');

  it('says so once for the whole line, in its middle, and not for each wall', () => {
    const { state } = setUp();
    tick(state, [line(at(5, 13), at(8, 13))]);
    expect(began(state)).toEqual([
      { type: 'constructionBegan', buildingType: 'wall', faction: 'blue', x: 7, y: 13.5 },
    ]);
    for (let i = 0; i < 5 * RISE; i++) {
      tick(state);
      expect(began(state)).toEqual([]);
    }
    expect(wallsOf(state).every(({ finished }) => finished)).toBe(true);
  });

  it('says nothing for a line that is refused', () => {
    const { state } = setUp();
    tick(state, [line(at(5, 13), at(8, 14))]);
    expect(began(state)).toEqual([]);
  });
});
