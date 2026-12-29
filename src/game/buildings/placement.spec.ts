import { describe, expect, it } from 'vitest';
import { coveredMissionOn, missionOn } from '../testing/units';
import { tileIndex, TileKind } from '../map/map-data';
import type { MissionState } from '../mission';
import { createUnit } from '../units/unit';
import { BUILDING_TYPES, type BuildingType, VALUES } from '../values';
import { look } from '../vision';
import { placeBuilding } from './building';
import { checkDeploy } from './deploy';
import { canPlace, placeableTiles } from './placement';

const WIDE = Array.from({ length: 24 }, (_, y) =>
  y === 0 ? 'B' + '.'.repeat(39) : y === 23 ? '.'.repeat(39) + 'R' : '.'.repeat(40),
);

/** A state on a map with a finished camp centre, whose top-left tile is given. */
function withCamp(rows: string[], x: number, y: number) {
  const state = missionOn(...rows);
  const centre = placeBuilding(state, 'campCentre', 'blue', x, y, { finished: true });
  return { state, centre };
}

/** An open map with a finished camp centre at 10..12 × 8..10. */
const setUp = () => withCamp(WIDE, 10, 8);

describe('where a building may go (AC-BLD-002.3)', () => {
  it('allows free ground within 8 tiles of the edge of a camp centre', () => {
    const { state, centre } = setUp();
    const check = canPlace(state, 'blue', 'fuelPlant', 14, 8);
    expect(check).toEqual({ allowed: true, blocked: [], reason: null, campId: centre.id });
  });

  it('counts 8 tiles from the edge, in every direction', () => {
    const { state } = setUp();
    const allowed = (x: number, y: number) => canPlace(state, 'blue', 'gunTurret', x, y).allowed;
    // The right edge is tile 12, so tile 20 is the last one. The left edge is 10: tile 2.
    expect(allowed(20, 9)).toBe(true);
    expect(allowed(21, 9)).toBe(false);
    expect(allowed(2, 9)).toBe(true);
    expect(allowed(1, 9)).toBe(false);
    // The top edge is row 8 and the bottom one row 10.
    expect(allowed(11, 0)).toBe(true);
    expect(allowed(11, 18)).toBe(true);
    expect(allowed(11, 19)).toBe(false);
    // A diagonal step counts as one, like the distance to the edge.
    expect(allowed(20, 18)).toBe(true);
    expect(allowed(21, 19)).toBe(false);
  });

  it('lists the tiles that are outside the area', () => {
    const { state } = setUp();
    // A 2 × 2 fuel plant at 20..21 × 8..9: the right column is too far.
    const check = canPlace(state, 'blue', 'fuelPlant', 20, 8);
    expect(check.allowed).toBe(false);
    expect(check.reason).toBe('outOfArea');
    expect(check.blocked).toEqual([
      { x: 21, y: 8 },
      { x: 21, y: 9 },
    ]);
  });

  it("only counts the player's own finished camp centres", () => {
    const state = missionOn(...WIDE);
    expect(canPlace(state, 'blue', 'fuelPlant', 14, 8).allowed).toBe(false);
    placeBuilding(state, 'campCentre', 'blue', 10, 8, { finished: false });
    expect(canPlace(state, 'blue', 'fuelPlant', 14, 8).allowed).toBe(false);
    placeBuilding(state, 'campCentre', 'red', 20, 8, { finished: true });
    expect(canPlace(state, 'blue', 'fuelPlant', 14, 8).allowed).toBe(false);
  });

  it('belongs to the nearest camp centre whose area holds it', () => {
    const { state, centre } = setUp();
    const far = placeBuilding(state, 'campCentre', 'blue', 24, 8, { finished: true });
    expect(canPlace(state, 'blue', 'gunTurret', 14, 9).campId).toBe(centre.id);
    expect(canPlace(state, 'blue', 'gunTurret', 21, 9).campId).toBe(far.id);
    // 18 is 6 from each: the older camp centre wins a tie.
    expect(canPlace(state, 'blue', 'gunTurret', 18, 9).campId).toBe(centre.id);
  });

  it('is refused on tiles that are taken, rock, or off the map', () => {
    const { state } = withCamp(
      [
        'B...........',
        '............',
        '............',
        '............',
        '....###.....',
        '............',
        '............',
        '...........R',
      ],
      8,
      4,
    );
    placeBuilding(state, 'fuelPlant', 'blue', 0, 5, { finished: false });
    expect(canPlace(state, 'blue', 'gunTurret', 0, 5)).toMatchObject({
      allowed: false,
      reason: 'occupied',
      blocked: [{ x: 0, y: 5 }],
    });
    expect(canPlace(state, 'blue', 'fuelPlant', 3, 3).blocked).toEqual([{ x: 4, y: 4 }]);
    const edge = canPlace(state, 'blue', 'fuelPlant', 11, 6);
    expect(edge.allowed).toBe(false);
    expect(edge.blocked).toEqual([
      { x: 12, y: 6 },
      { x: 12, y: 7 },
    ]);
  });

  it('is refused on substrate, and on ice for anything but a water pump', () => {
    const { state } = withCamp(
      [
        'B........ss..............',
        '.........ii..............',
        '.........................',
        '.........................',
        '.........................',
        '........................R',
      ],
      2,
      2,
    );
    const onSubstrate = canPlace(state, 'blue', 'gunTurret', 9, 0);
    expect(onSubstrate).toMatchObject({ allowed: false, reason: 'terrain' });
    expect(onSubstrate.blocked).toEqual([{ x: 9, y: 0 }]);
    expect(canPlace(state, 'blue', 'gunTurret', 9, 1).allowed).toBe(false);
    expect(canPlace(state, 'blue', 'gunTurret', 8, 1).allowed).toBe(true);
  });
});

describe.each([
  ['shelter (AC-MAP-004.2)', TileKind.Shelter],
  ['a nest (AC-WLD-004.1)', TileKind.Nest],
])('%s', (_, kind) => {
  it('is refused for every type of building, and never tinted as a place for one', () => {
    const { state } = setUp();
    state.map.tiles[tileIndex(state.map, 14, 8)] = kind;
    for (const type of BUILDING_TYPES) {
      expect(canPlace(state, 'blue', type, 14, 8)).toMatchObject({
        allowed: false,
        reason: 'terrain',
      });
      expect(placeableTiles(state, 'blue', type)).not.toContainEqual({ x: 14, y: 8 });
    }
    expect(canPlace(state, 'blue', 'gunTurret', 15, 8).allowed).toBe(true);
  });
});

describe('a water pump (AC-BLD-002.3)', () => {
  const ICE = [
    'B..........................',
    '...iii.....................',
    '...iii.....................',
    '...........................',
    '...........................',
    '...........................',
    '..........................R',
  ];

  it('goes only where all four tiles are ice, which is then one deposit', () => {
    const { state } = withCamp(ICE, 5, 3);
    expect(canPlace(state, 'blue', 'waterPump', 3, 1).allowed).toBe(true);
    expect(canPlace(state, 'blue', 'waterPump', 4, 1).allowed).toBe(true);
  });

  it('is refused where some tiles are not ice, and lists those', () => {
    const { state } = withCamp(ICE, 5, 3);
    const check = canPlace(state, 'blue', 'waterPump', 2, 1);
    expect(check).toMatchObject({ allowed: false, reason: 'terrain' });
    expect(check.blocked).toEqual([
      { x: 2, y: 1 },
      { x: 2, y: 2 },
    ]);
    expect(canPlace(state, 'blue', 'waterPump', 3, 3).allowed).toBe(false);
  });
});

describe('a fuel rig (AC-BLD-010.2)', () => {
  /** The camp centre is far to the left of the deposit. */
  const DEPOSIT = [
    'B...........................',
    '......................fff...',
    '......................fff...',
    '......................fff...',
    '............................',
    '............................',
  ];

  it('goes only where all four tiles are the deposit, however far from the camp centre', () => {
    const { state, centre } = withCamp(DEPOSIT, 1, 1);
    expect(canPlace(state, 'blue', 'fuelRig', 22, 1)).toEqual({
      allowed: true,
      blocked: [],
      reason: null,
      campId: centre.id,
    });
    expect(canPlace(state, 'blue', 'fuelRig', 23, 2).allowed).toBe(true);
    const half = canPlace(state, 'blue', 'fuelRig', 21, 1);
    expect(half).toMatchObject({ allowed: false, reason: 'terrain' });
    expect(half.blocked).toEqual([
      { x: 21, y: 1 },
      { x: 21, y: 2 },
    ]);
    // Nor on open ground beside the camp centre.
    expect(canPlace(state, 'blue', 'fuelRig', 5, 1).reason).toBe('terrain');
  });

  it('is tinted on all of the deposit, and nowhere else', () => {
    const { state } = withCamp(DEPOSIT, 1, 1);
    const tiles = placeableTiles(state, 'blue', 'fuelRig');
    expect(tiles).toHaveLength(9);
    expect(tiles.every(({ x, y }) => x >= 22 && x < 25 && y >= 1 && y < 4)).toBe(true);
  });

  it('is constructed by the nearest finished camp centre, and by none if there is none', () => {
    const { state } = withCamp(DEPOSIT, 1, 1);
    const near = placeBuilding(state, 'campCentre', 'blue', 10, 1, { finished: true });
    expect(canPlace(state, 'blue', 'fuelRig', 22, 1).campId).toBe(near.id);
    const only = (campId: number) =>
      placeableTiles(state, 'blue', 'fuelRig', (id) => id === campId);
    expect(only(near.id)).toHaveLength(9);
    expect(only(near.id - 1)).toEqual([]);
    state.buildings = [];
    expect(canPlace(state, 'blue', 'fuelRig', 22, 1).reason).toBe('outOfArea');
  });

  it('has the deposit for itself', () => {
    const { state } = withCamp(DEPOSIT, 17, 1);
    for (const type of BUILDING_TYPES) {
      if (type === 'fuelRig') continue;
      expect(canPlace(state, 'blue', type, 22, 1), type).toMatchObject({
        allowed: false,
        reason: 'terrain',
      });
    }
  });
});

describe('revealed ground (AC-BLD-002.3)', () => {
  it('is all that takes a building', () => {
    const state = coveredMissionOn(...WIDE);
    placeBuilding(state, 'campCentre', 'blue', 10, 8, { finished: true });
    // The corner of the area, which is farther than the camp centre sees.
    const corner = () => canPlace(state, 'blue', 'gunTurret', 20, 18);
    look(state);
    expect(corner()).toEqual({
      allowed: false,
      blocked: [{ x: 20, y: 18 }],
      reason: 'notRevealed',
      campId: null,
    });
    const scout = createUnit(state, 'rifleInfantry', 'blue', 22.5, 18.5);
    look(state);
    expect(corner().allowed).toBe(true);
    // It doesn't have to be in sight any more.
    scout.x = 38.5;
    look(state);
    expect(corner().allowed).toBe(true);
  });

  it("doesn't tell what is in the way where nobody has looked", () => {
    const state = coveredMissionOn(...WIDE);
    placeBuilding(state, 'campCentre', 'blue', 10, 8, { finished: true });
    placeBuilding(state, 'gunTurret', 'red', 20, 18, { finished: true });
    look(state);
    expect(canPlace(state, 'blue', 'gunTurret', 20, 18).reason).toBe('notRevealed');
    expect(canPlace(state, 'blue', 'gunTurret', 40, 18).reason).toBe('occupied');
  });
});

describe('closing the last way (AC-BLD-002.10, D-18.7)', () => {
  /** Two rooms with a wall between them and a gap of one tile in the middle. */
  const ROOMS = [
    'B.......#........',
    '........#........',
    '.................',
    '........#........',
    '........#.......R',
  ];

  it('refuses a place that closes the gap between two big parts', () => {
    const { state } = withCamp(ROOMS, 2, 1);
    const check = canPlace(state, 'blue', 'gunTurret', 8, 2);
    expect(check).toMatchObject({ allowed: false, reason: 'cutsMap' });
    // The whole place is shown as not allowed.
    expect(check.blocked).toEqual([{ x: 8, y: 2 }]);
  });

  it('allows a place that leaves the gap open', () => {
    const { state } = withCamp(ROOMS, 2, 1);
    expect(canPlace(state, 'blue', 'gunTurret', 6, 2).allowed).toBe(true);
    expect(canPlace(state, 'blue', 'fuelPlant', 6, 3).allowed).toBe(true);
  });

  /** A room with a gap in its floor into a pocket of the given width and two rows. */
  function pocketMap(width: number, extra = false) {
    return [
      'B.........R.',
      '............',
      '............',
      '#######.####',
      `#${'.'.repeat(width)}${'#'.repeat(11 - width)}`,
      `#${'.'.repeat(width)}${'#'.repeat(11 - width)}`,
      extra ? '#.##########' : '############',
    ];
  }

  it('allows a place that cuts off a pocket of at most 16 tiles', () => {
    // 7 × 2 = 14, and 8 × 2 = 16.
    for (const width of [7, 8]) {
      const { state } = withCamp(pocketMap(width), 1, 0);
      expect(canPlace(state, 'blue', 'gunTurret', 7, 3).allowed, `width ${width}`).toBe(true);
    }
  });

  it('refuses a place that cuts off a pocket of 17 tiles', () => {
    const { state } = withCamp(pocketMap(8, true), 1, 0);
    expect(canPlace(state, 'blue', 'gunTurret', 7, 3)).toMatchObject({
      allowed: false,
      reason: 'cutsMap',
    });
  });

  it('uses the limit from the values', () => {
    expect(VALUES.construction.maxPocket).toBe(16);
  });

  it('refuses to deploy a mobile camp where it would close the way too', () => {
    const state = missionOn(
      'B.......###.......',
      '..................',
      '..................',
      '..................',
      '........###......R',
    );
    const camp = createUnit(state, 'mobileCamp', 'blue', 4.5, 2.5);
    expect(checkDeploy(state, camp.id)).toMatchObject({ fits: true, cutsMap: false });
    camp.x = 9.5;
    camp.y = 2.5;
    expect(checkDeploy(state, camp.id)).toMatchObject({ fits: false, cutsMap: true, blocked: [] });
  });

  it("doesn't search the map again for the same place and the same blocked tiles", () => {
    const { state } = withCamp(ROOMS, 2, 1);
    const first = canPlace(state, 'blue', 'gunTurret', 8, 2);
    const tiles = state.blocked.tiles;
    let reads = 0;
    state.blocked.tiles = new Proxy(tiles, {
      get(target, key, receiver) {
        if (typeof key === 'string' && /^\d+$/.test(key)) reads++;
        return Reflect.get(target, key, receiver) as unknown;
      },
    });
    const again = canPlace(state, 'blue', 'gunTurret', 8, 2);
    // Reading the tiles of the place is fine; walking the map is not.
    expect(reads).toBeLessThan(tiles.length);
    expect(again).toEqual(first);
  });

  it('searches again when the place or the blocked tiles change', () => {
    const { state } = withCamp(ROOMS, 2, 1);
    expect(canPlace(state, 'blue', 'gunTurret', 8, 2).allowed).toBe(false);
    expect(canPlace(state, 'blue', 'gunTurret', 6, 2).allowed).toBe(true);
    // Something else closes the way first, so that nothing is left to close.
    placeBuilding(state, 'gunTurret', 'red', 9, 2, { finished: true });
    expect(canPlace(state, 'blue', 'gunTurret', 8, 2).allowed).toBe(true);
  });
});

describe('the tiles where a building can go (AC-BLD-002.13, D-22.9)', () => {
  const tilesFor = (state: MissionState, type: BuildingType) =>
    placeableTiles(state, 'blue', type).map(({ x, y }) => `${x},${y}`);

  /** The same tiles, found by asking about every place on the map. */
  function askedOneByOne(state: MissionState, type: BuildingType): string[] {
    const { width, height } = VALUES.buildings[type].size;
    const tiles = new Set<number>();
    for (let y = 0; y < state.map.height; y++) {
      for (let x = 0; x < state.map.width; x++) {
        if (!canPlace(state, 'blue', type, x, y).allowed) continue;
        for (let dy = 0; dy < height; dy++) {
          for (let dx = 0; dx < width; dx++) tiles.add((y + dy) * state.map.width + x + dx);
        }
      }
    }
    return [...tiles]
      .sort((a, b) => a - b)
      .map((index) => `${index % state.map.width},${Math.floor(index / state.map.width)}`);
  }

  it('are those within 8 tiles of the edge of a camp centre, without its own', () => {
    const { state } = setUp();
    const tiles = tilesFor(state, 'fuelPlant');
    // 19 × 19 round the camp centre at 10..12 × 8..10, which takes 9.
    expect(tiles).toHaveLength(19 * 19 - 9);
    for (const corner of ['2,0', '20,0', '2,18', '20,18']) expect(tiles).toContain(corner);
    for (const outside of ['1,9', '21,9', '11,19', '11,9']) expect(tiles).not.toContain(outside);
  });

  it('are none without a finished camp centre of the player', () => {
    const state = missionOn(...WIDE);
    placeBuilding(state, 'campCentre', 'blue', 10, 8, { finished: false });
    placeBuilding(state, 'campCentre', 'red', 20, 8, { finished: true });
    expect(tilesFor(state, 'fuelPlant')).toEqual([]);
  });

  /** Rock, substrate and ice, a gap of one tile between rocks, and two areas that overlap. */
  const MIXED = [
    'B.........................',
    '....#.#......ss...........',
    '....#.#......ss....iii....',
    '....#.#............iii....',
    '..........................',
    '..........................',
    '..........................',
    '.............#............',
    '..........................',
    '.........................R',
  ];

  function mixed() {
    const { state } = withCamp(MIXED, 8, 5);
    placeBuilding(state, 'campCentre', 'blue', 20, 6, { finished: true });
    placeBuilding(state, 'fuelPlant', 'blue', 12, 4, { finished: false });
    return state;
  }

  it('leave out a gap that is too narrow for the building', () => {
    const state = mixed();
    expect(tilesFor(state, 'gunTurret')).toContain('5,2');
    expect(tilesFor(state, 'fuelPlant')).not.toContain('5,2');
  });

  it('are ice only for a water pump, and never ice for anything else', () => {
    const state = mixed();
    expect(tilesFor(state, 'waterPump')).toEqual(['19,2', '20,2', '21,2', '19,3', '20,3', '21,3']);
    expect(tilesFor(state, 'gunTurret')).not.toContain('20,2');
  });

  it.each(['fuelPlant', 'waterPump', 'vehicleFactory', 'gunTurret'] as const)(
    'are those of every place that is allowed for a %s',
    (type) => {
      const state = mixed();
      const tiles = tilesFor(state, type);
      expect(tiles.length).toBeGreaterThan(0);
      expect(tiles).toEqual(askedOneByOne(state, type));
    },
  );

  it('are only on ground that was revealed', () => {
    const state = coveredMissionOn(...WIDE);
    placeBuilding(state, 'campCentre', 'blue', 10, 8, { finished: true });
    look(state);
    expect(tilesFor(state, 'gunTurret')).not.toContain('20,18');
    expect(tilesFor(state, 'gunTurret')).toEqual(askedOneByOne(state, 'gunTurret'));
    createUnit(state, 'rifleInfantry', 'blue', 22.5, 18.5);
    look(state);
    expect(tilesFor(state, 'gunTurret')).toContain('20,18');
  });
});
