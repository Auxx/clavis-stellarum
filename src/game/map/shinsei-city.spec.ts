import { describe, expect, it } from 'vitest';
import { footprintOf, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import { createMission, tick } from '../mission';
import { findPath } from '../path/find-path';
import { blockRect, isBlocked } from '../path/blocked-grid';
import { createUnit } from '../units/unit';
import type { BuildingType, UnitType } from '../values';
import { distanceToRect, tilesOfRect } from './map-checks';
import { CITY_OBJECT_KINDS, objectTiles, type TilePosition } from './map-data';
import { CITY_SIZE, type CityEdge, type CityPlaces, setShinseiCity } from './shinsei-city';

const EDGES = ['north', 'south'] as const;
const CORNER = { x: 6, y: 14 };
/** Open ground all round, with room for a force on both sides. */
const GROUND = Array.from({ length: CITY_SIZE.height + 28 }, (_, y) =>
  Array.from({ length: CITY_SIZE.width + 12 }, (_, x) => (x + y === 0 ? 'B' : '.')).join(''),
);

const cityOpenTo = (open: CityEdge, by: 't' | '#' = 't') =>
  setShinseiCity(GROUND, CORNER, { closed: open === 'north' ? 'south' : 'north', by });

const buildingsOf = (places: CityPlaces): [BuildingType, TilePosition][] => [
  ['headOffice', places.headOffice],
  ...places.fuelPlants.map((place): [BuildingType, TilePosition] => ['fuelPlant', place]),
  ['barracks', places.barracks],
  ['vehicleFactory', places.vehicleFactory],
  ['geneClinic', places.geneClinic],
  ['radar', places.radar],
  ...[...places.officeTurrets, ...places.ways.flatMap(({ turrets }) => turrets)].map(
    (place): [BuildingType, TilePosition] => ['gunTurret', place],
  ),
];

/** A mission on that map, with everything of Shinsei's that the city has room for. */
function missionIn(open: CityEdge) {
  const { rows, objects, places } = cityOpenTo(open);
  const state = createMission({
    scenario: { name: 'x', map: { name: 'x', rows, objects }, units: [], uncovered: true },
    seed: 1,
  });
  // Throws where two would overlap, or one would stand in a house.
  for (const [type, { x, y }] of buildingsOf(places)) {
    placeBuilding(state, type, 'green', x, y, { finished: true });
  }
  return { state, places };
}

/** A tile this far outside a way in. */
const before = (open: CityEdge, { x, y }: TilePosition, tiles: number) => ({
  x,
  y: open === 'north' ? y - tiles : y + tiles,
});

describe("Shinsei's city (AC-WAR-011.3)", () => {
  it('has every kind of house and glasshouse', () => {
    const { objects } = cityOpenTo('north');
    expect(new Set(objects.map(({ kind }) => kind))).toEqual(new Set(CITY_OBJECT_KINDS));
  });

  it('has two ways in on the side that is open, and none on the other, by thicket or rock', () => {
    for (const open of EDGES) {
      for (const by of ['t', '#'] as const) {
        const { rows, places } = cityOpenTo(open, by);
        const [north, south] = [CORNER.y, CORNER.y + CITY_SIZE.height - 1].map((y) =>
          rows[y]?.slice(CORNER.x, CORNER.x + CITY_SIZE.width),
        );
        const [there, other] = open === 'north' ? [north, south] : [south, north];
        expect(there?.match(/\.+/g)).toEqual(['....', '....']);
        expect(other).not.toContain('.');
        expect(other).toContain(by);
        expect(places.ways.map(({ side }) => side)).toEqual(['west', 'east']);
        for (const { middle } of places.ways) expect(rows[middle.y]?.[middle.x]).toBe('.');
      }
    }
  });

  it('has nothing in the way round it but thicket, so that nobody walks in anywhere else', () => {
    for (const open of EDGES) {
      const { state, places } = missionIn(open);
      for (const { middle } of places.ways) {
        blockRect(state.blocked, { x: middle.x - 2, y: middle.y, width: 4, height: 1 });
      }
      const end = findPath(state.blocked, { x: 0, y: 1 }, { x: CORNER.x + 20, y: CORNER.y + 11 });
      const last = end.at(-1) ?? { x: 0, y: 0 };
      const isInside =
        last.x >= CORNER.x &&
        last.x < CORNER.x + CITY_SIZE.width &&
        last.y >= CORNER.y + 2 &&
        last.y < CORNER.y + CITY_SIZE.height - 2;
      expect(isInside).toBe(false);
    }
  });

  it('has streets of at least three tiles from each way in to every building', () => {
    for (const open of EDGES) {
      const { state, places } = missionIn(open);
      const { width, height } = state.map;
      const isWide = (x: number, y: number) =>
        tilesOfRect({ x: x - 1, y: y - 1, width: 3, height: 3 }).every(
          (tile) => !isBlocked(state.blocked, tile.x, tile.y),
        );
      for (const { middle } of places.ways) {
        const start = before(open, middle, 2);
        const seen = new Set([`${start.x} ${start.y}`]);
        const queue = [start];
        for (const { x, y } of queue) {
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ] as const) {
            const next = { x: x + dx, y: y + dy };
            const key = `${next.x} ${next.y}`;
            const isOnMap = next.x >= 0 && next.y >= 0 && next.x < width && next.y < height;
            if (!isOnMap || seen.has(key) || !isWide(next.x, next.y)) continue;
            seen.add(key);
            queue.push(next);
          }
        }
        for (const building of state.buildings) {
          const near = queue.some((tile) => distanceToRect(tile, footprintOf(building)) <= 3);
          expect(near, `${building.type} at ${building.x}, ${building.y}`).toBe(true);
        }
      }
    }
  });

  it('has no street that is narrower than three tiles anywhere', () => {
    for (const open of EDGES) {
      const { state } = missionIn(open);
      const isFree = ({ x, y }: TilePosition) => !isBlocked(state.blocked, x, y);
      const isInWideStreet = ({ x, y }: TilePosition) =>
        tilesOfRect({ x: x - 2, y: y - 2, width: 3, height: 3 }).some((corner) =>
          tilesOfRect({ ...corner, width: 3, height: 3 }).every(isFree),
        );
      // Inside the thicket round the city, in which there are niches beside the ways in.
      const inside = {
        x: CORNER.x + 2,
        y: CORNER.y + 2,
        width: CITY_SIZE.width - 4,
        height: CITY_SIZE.height - 4,
      };
      const narrow = tilesOfRect(inside).filter((tile) => isFree(tile) && !isInWideStreet(tile));
      expect(narrow).toEqual([]);
    }
  });

  it('has a free square round the head office', () => {
    const { state, places } = missionIn('south');
    const { x, y } = places.headOffice;
    // Below its door, as wide as the office and as deep.
    for (const tile of tilesOfRect({ x, y: y + 4, width: 4, height: 4 })) {
      expect(isBlocked(state.blocked, tile.x, tile.y)).toBe(false);
    }
  });

  const FORCE: readonly UnitType[] = [
    ...Array<UnitType>(8).fill('mainTank'),
    ...Array<UnitType>(6).fill('rifleInfantry'),
    ...Array<UnitType>(4).fill('rocketInfantry'),
    ...Array<UnitType>(2).fill('mech'),
  ];

  it.each(EDGES.flatMap((open) => (['west', 'east'] as const).map((side) => ({ open, side }))))(
    'lets 20 units through from the $open-$side to the head office',
    ({ open, side }) => {
      const { state, places } = missionIn(open);
      // The turrets would only thin them out.
      state.buildings = state.buildings.filter(({ type }) => type !== 'gunTurret');
      const way = places.ways.find((one) => one.side === side);
      if (!way) throw new Error('no way in');
      const middle = before(open, way.middle, 6);
      const units = FORCE.map((type, i) =>
        createUnit(
          state,
          type,
          'blue',
          middle.x - 2 + (i % 5) + 0.5,
          middle.y - 1 + Math.floor(i / 5) + 0.5,
        ),
      );
      const { x, y } = places.headOffice;
      const target = { x: x + 2, y: y + 6 };
      tick(state, [
        { type: 'move', faction: 'blue', unitIds: units.map(({ id }) => id), ...target },
      ]);
      const isThere = ({ x: ux, y: uy }: { x: number; y: number }) =>
        Math.hypot(ux - target.x, uy - target.y) < 7;
      for (let i = 0; i < secondsToTicks(75) && !units.every(isThere); i++) tick(state);
      expect(units.filter((unit) => !isThere(unit)).map(({ type }) => type)).toEqual([]);
    },
  );
});

describe('setting the city into a map', () => {
  it('moves its houses and places with it, and leaves the rest of the map alone', () => {
    const near = setShinseiCity(GROUND, { x: 0, y: 0 }, { closed: 'north', by: 't' });
    const far = setShinseiCity(GROUND, CORNER, { closed: 'north', by: 't' });
    const moved = (value: unknown): unknown =>
      Array.isArray(value)
        ? value.map(moved)
        : typeof value === 'object' && value !== null
          ? Object.fromEntries(
              Object.entries(value).map(([key, one]) => {
                if (key === 'x') return [key, (one as number) + CORNER.x];
                if (key === 'y') return [key, (one as number) + CORNER.y];
                return [key, moved(one)];
              }),
            )
          : value;
    expect(far.places).toEqual(moved(near.places));
    expect(far.objects).toEqual(moved(near.objects));
    expect(far.rows).toHaveLength(GROUND.length);
    far.rows.forEach((row, y) => {
      const isBeside = y < CORNER.y || y >= CORNER.y + CITY_SIZE.height;
      if (isBeside) expect(row).toBe(GROUND[y]);
      expect(row).toHaveLength(GROUND[y]?.length ?? 0);
      expect(row.slice(0, CORNER.x)).toBe(GROUND[y]?.slice(0, CORNER.x));
      expect(row.slice(CORNER.x + CITY_SIZE.width)).toBe(
        GROUND[y]?.slice(CORNER.x + CITY_SIZE.width),
      );
    });
    for (const tile of far.objects.flatMap(objectTiles))
      expect(far.rows[tile.y]?.[tile.x]).toBe('#');
  });

  it('refuses rows of the wrong length, and a place where it does not fit', () => {
    const options = { closed: 'north', by: 't' } as const;
    const crooked = GROUND.map((row, y) => (y === 3 ? `${row}.` : row));
    expect(() => setShinseiCity(crooked, CORNER, options)).toThrow(/Row 4 has 53 tiles/);
    const width = GROUND[0]?.length ?? 0;
    for (const corner of [
      { x: -1, y: 0 },
      { x: 0, y: -1 },
      { x: width - CITY_SIZE.width + 1, y: 0 },
      { x: 0, y: GROUND.length - CITY_SIZE.height + 1 },
    ]) {
      expect(() => setShinseiCity(GROUND, corner, options)).toThrow(/doesn't fit/);
    }
  });
});
