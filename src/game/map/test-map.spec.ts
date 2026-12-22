import { describe, expect, it } from 'vitest';
import { VALUES } from '../values';
import {
  boundingRect,
  chebyshev,
  connectedRegions,
  distance,
  distanceToRect,
  floodFill,
  isFreeGround,
  isReached,
  rectCentredOn,
  tilesOfRect,
} from './map-checks';
import { type MapData, type TilePosition, TileKind, tileAt } from './map-data';
import { loadMap } from './load-map';
import { TEST_MAP } from './test-map';

const map: MapData = loadMap(TEST_MAP, VALUES.economy.substratePerFieldTile);

/** How far a field or deposit may be from a start to count as "near" it (tiles). */
const NEAR = 12;
/** Routes must stay this far from the other route's marker (tiles). */
const LANE_GAP = 6;
const CAMP = VALUES.buildings.campCentre.size;
const PUMP = VALUES.buildings.waterPump.size;
const BUILD_RANGE = VALUES.construction.range;

const centre: TilePosition = { x: map.width / 2, y: map.height / 2 };

const byX = (tiles: TilePosition[]) => tiles.reduce((s, t) => s + t.x, 0) / tiles.length;

describe('test map: size and starts (AC-MAP-001.1, .2)', () => {
  it('is 64 x 64', () => {
    expect(map.width).toBe(64);
    expect(map.height).toBe(64);
    expect(map.tiles).toHaveLength(64 * 64);
  });

  it('has B in the west third and R in the east third', () => {
    expect(map.blueStart.x).toBeLessThan(map.width / 3);
    expect(map.redStart.x).toBeGreaterThanOrEqual((map.width * 2) / 3);
  });

  it('has exactly one marker 1 and one marker 2', () => {
    expect(map.routeMarkers1).toHaveLength(1);
    expect(map.routeMarkers2).toHaveLength(1);
  });
});

describe('test map: routes (AC-MAP-001.3)', () => {
  const [one] = map.routeMarkers1 as [TilePosition];
  const [two] = map.routeMarkers2 as [TilePosition];
  // Staying away from a marker is not enough to stay out of its lane: a lane can
  // be wider than that. So the lane is also closed off at the marker's column.
  const northClosed = (x: number, y: number) =>
    distance({ x, y }, one) <= LANE_GAP || (x === one.x && y < centre.y);
  const southClosed = (x: number, y: number) =>
    distance({ x, y }, two) <= LANE_GAP || (x === two.x && y >= centre.y);

  it('has a route from B to R through marker 1, away from marker 2', () => {
    const reached = floodFill(map, map.blueStart, southClosed);
    expect(isReached(map, reached, one)).toBe(true);
    expect(isReached(map, reached, map.redStart)).toBe(true);
  });

  it('has a route from B to R through marker 2, away from marker 1', () => {
    const reached = floodFill(map, map.blueStart, northClosed);
    expect(isReached(map, reached, two)).toBe(true);
    expect(isReached(map, reached, map.redStart)).toBe(true);
  });

  it('has no third route when both lanes are closed', () => {
    const reached = floodFill(map, map.blueStart, (x, y) => northClosed(x, y) || southClosed(x, y));
    expect(isReached(map, reached, map.redStart)).toBe(false);
  });

  it('keeps the two markers apart, one in each half of the map', () => {
    expect(one.y).toBeLessThan(centre.y);
    expect(two.y).toBeGreaterThan(centre.y);
    expect(distance(one, two)).toBeGreaterThan(2 * LANE_GAP);
  });

  it('has rock between the lanes, along the middle of the map', () => {
    const column = Array.from({ length: map.height }, (_, y) => tileAt(map, centre.x, y));
    expect(column[centre.y]).toBe(TileKind.Rock);
    expect(column[centre.y - 1]).toBe(TileKind.Rock);
  });

  it('has narrow passages two tiles wide to try movement through gaps', () => {
    let gaps = 0;
    for (let x = 0; x < map.width; x++) {
      let open = 0;
      for (let y = 0; y <= map.height; y++) {
        if (y < map.height && tileAt(map, x, y) !== TileKind.Rock) {
          open++;
          continue;
        }
        // An opening of exactly two tiles with rock on both sides, in a column.
        if (open === 2) gaps++;
        open = 0;
      }
    }
    expect(gaps).toBeGreaterThanOrEqual(2);
  });
});

describe('test map: substrate fields (AC-MAP-001.4)', () => {
  const fields = connectedRegions(map, TileKind.Substrate).sort((a, b) => byX(a) - byX(b));
  const [west, middle, east] = fields as [TilePosition[], TilePosition[], TilePosition[]];

  it('has exactly three connected fields', () => {
    expect(fields).toHaveLength(3);
  });

  it('has a near field of 25 tiles within 12 tiles of B', () => {
    expect(west).toHaveLength(VALUES.economy.nearFieldTiles);
    expect(west.every((t) => chebyshev(t, map.blueStart) <= NEAR)).toBe(true);
  });

  it('has a near field of 25 tiles within 12 tiles of R', () => {
    expect(east).toHaveLength(VALUES.economy.nearFieldTiles);
    expect(east.every((t) => chebyshev(t, map.redStart) <= NEAR)).toBe(true);
  });

  it('has a middle field of 40 tiles nearer the middle than either start', () => {
    expect(middle).toHaveLength(VALUES.economy.middleFieldTiles);
    const away = Math.min(
      ...middle.map((t) => Math.min(chebyshev(t, map.blueStart), chebyshev(t, map.redStart))),
    );
    const toMiddle = Math.max(...middle.map((t) => chebyshev(t, centre)));
    expect(toMiddle).toBeLessThan(away);
  });

  it('is reachable on foot from B', () => {
    const reached = floodFill(map, map.blueStart);
    for (const t of fields.flat()) expect(isReached(map, reached, t)).toBe(true);
  });

  it('holds the amount from the values in each field tile', () => {
    for (const t of fields.flat()) {
      expect(map.substrate[t.y * map.width + t.x]).toBe(VALUES.economy.substratePerFieldTile);
    }
  });
});

describe('test map: ice deposits (AC-MAP-001.5)', () => {
  const deposits = connectedRegions(map, TileKind.Ice).sort((a, b) => byX(a) - byX(b));
  const [west, middle, east] = deposits as [TilePosition[], TilePosition[], TilePosition[]];

  it('has exactly three deposits, each a block that fits a water pump', () => {
    expect(deposits).toHaveLength(3);
    for (const deposit of deposits) {
      const box = boundingRect(deposit);
      expect(box.width).toBe(PUMP.width);
      expect(box.height).toBe(PUMP.height);
      expect(deposit).toHaveLength(PUMP.width * PUMP.height);
    }
  });

  it('has one within 12 tiles of B and one within 12 tiles of R', () => {
    expect(west.every((t) => chebyshev(t, map.blueStart) <= NEAR)).toBe(true);
    expect(east.every((t) => chebyshev(t, map.redStart) <= NEAR)).toBe(true);
  });

  it('has one in the middle', () => {
    expect(middle.every((t) => chebyshev(t, centre) <= NEAR)).toBe(true);
  });

  it('puts the one near B within build range of a camp centre centred on B', () => {
    const camp = rectCentredOn(map.blueStart, CAMP);
    for (const t of west) expect(distanceToRect(t, camp)).toBeLessThanOrEqual(BUILD_RANGE);
  });

  it('is reachable on foot from B', () => {
    const reached = floodFill(map, map.blueStart);
    for (const t of deposits.flat()) expect(isReached(map, reached, t)).toBe(true);
  });
});

describe('test map: room to build', () => {
  it('has a 3 x 3 camp centre fitting on free ground within 4 tiles of B', () => {
    let fits = false;
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const spot = { x: map.blueStart.x + dx, y: map.blueStart.y + dy };
        if (isFreeGround(map, rectCentredOn(spot, CAMP))) fits = true;
      }
    }
    expect(fits).toBe(true);
  });

  it('keeps the tile B free ground with a free camp centre footprint around it', () => {
    expect(isFreeGround(map, rectCentredOn(map.blueStart, CAMP))).toBe(true);
  });

  it('has an open area of 14 x 14 free ground around R', () => {
    const area = { x: map.redStart.x - 7, y: map.redStart.y - 7, width: 14, height: 14 };
    expect(tilesOfRect(area)).toHaveLength(196);
    expect(isFreeGround(map, area)).toBe(true);
  });
});
