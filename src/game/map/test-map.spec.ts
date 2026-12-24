import { describe, expect, it } from 'vitest';
import { VALUES } from '../values';
import {
  boundingRect,
  connectedRegions,
  distance,
  distanceToRect,
  floodFill,
  isFreeGround,
  isReached,
  rectCentredOn,
  tilesOfRect,
} from './map-checks';
import {
  type MapData,
  type TilePosition,
  TileKind,
  isPassableTerrain,
  redStartOf,
} from './map-data';
import { loadMap } from './load-map';
import { TEST_MAP } from './test-map';

const map: MapData = loadMap(TEST_MAP, VALUES.economy.substratePerFieldTile);

/** How far a field or deposit may be from a start to count as "near" it (tiles). */
const NEAR = 12;
/** Routes must stay this far from the other route's marker (tiles). */
const LANE_GAP = 6;
/** Half the height of the band that keeps the two routes apart (tiles). */
const RIDGE = 4;
/** How long the lanes run side by side without joining (tiles). */
const LANE_LENGTH = 20;
const CAMP = VALUES.buildings.campCentre.size;
const PUMP = VALUES.buildings.waterPump.size;
const BUILD_RANGE = VALUES.construction.range;

const centre: TilePosition = { x: map.width / 2, y: map.height / 2 };

const meanX = (tiles: TilePosition[]) => tiles.reduce((s, t) => s + t.x, 0) / tiles.length;

describe('test map: size and starts (AC-MAP-001.1, .2)', () => {
  it('is 64 x 64', () => {
    expect(map.width).toBe(64);
    expect(map.height).toBe(64);
    expect(map.tiles).toHaveLength(64 * 64);
  });

  it('has B in the west third and R in the east third', () => {
    expect(map.blueStart.x).toBeLessThan(map.width / 3);
    expect(redStartOf(map).x).toBeGreaterThanOrEqual((map.width * 2) / 3);
  });

  it('has exactly one marker 1 and one marker 2', () => {
    expect(map.routeMarkers1).toHaveLength(1);
    expect(map.routeMarkers2).toHaveLength(1);
  });
});

describe('test map: routes (AC-MAP-001.3)', () => {
  const [one] = map.routeMarkers1 as [TilePosition];
  const [two] = map.routeMarkers2 as [TilePosition];
  const nearStart = (tile: TilePosition) =>
    distance(tile, map.blueStart) <= LANE_GAP || distance(tile, redStartOf(map)) <= LANE_GAP;
  // Away from the starts, each route keeps to its own side of a band along the
  // middle of the map. So the two can't share a tile or a choke point there.
  const outsideNorth = (x: number, y: number) =>
    distance({ x, y }, two) <= LANE_GAP || (y >= centre.y - RIDGE && !nearStart({ x, y }));
  const outsideSouth = (x: number, y: number) =>
    distance({ x, y }, one) <= LANE_GAP || (y < centre.y + RIDGE && !nearStart({ x, y }));

  it('has a northern route from B to R through marker 1, away from marker 2', () => {
    const reached = floodFill(map, map.blueStart, outsideNorth);
    expect(isReached(map, reached, one)).toBe(true);
    expect(isReached(map, reached, redStartOf(map))).toBe(true);
  });

  it('has a southern route from B to R through marker 2, away from marker 1', () => {
    const reached = floodFill(map, map.blueStart, outsideSouth);
    expect(isReached(map, reached, two)).toBe(true);
    expect(isReached(map, reached, redStartOf(map))).toBe(true);
  });

  it('keeps the lanes separate along the middle of the map', () => {
    const reached = floodFill(map, one, (x) => Math.abs(x + 0.5 - centre.x) > LANE_LENGTH / 2);
    expect(isReached(map, reached, two)).toBe(false);
  });

  it('keeps the two markers apart, one in each half of the map', () => {
    expect(one.y).toBeLessThan(centre.y);
    expect(two.y).toBeGreaterThan(centre.y);
    expect(distance(one, two)).toBeGreaterThan(2 * LANE_GAP);
  });

  it('has a few passages two tiles wide to try movement through gaps', () => {
    const open = (x: number, y: number) => isPassableTerrain(map, x, y);
    const isGap = (x: number, y: number) =>
      !open(x, y - 1) && open(x, y) && open(x, y + 1) && !open(x, y + 2);
    let passages = 0;
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        if (!isGap(x, y) || isGap(x - 1, y)) continue;
        let end = x;
        while (isGap(end + 1, y)) end++;
        // A passage is open at both ends; otherwise it is a dead end.
        const openAt = (column: number) => open(column, y) || open(column, y + 1);
        if (openAt(x - 1) && openAt(end + 1)) passages++;
      }
    }
    expect(passages).toBeGreaterThanOrEqual(3);
  });
});

describe('test map: substrate fields (AC-MAP-001.4)', () => {
  const fields = connectedRegions(map, TileKind.Substrate).sort((a, b) => meanX(a) - meanX(b));
  const [west, middle, east] = fields as [TilePosition[], TilePosition[], TilePosition[]];

  it('has exactly three connected fields', () => {
    expect(fields).toHaveLength(3);
  });

  it('has a near field of 25 tiles within 12 tiles of B', () => {
    expect(west).toHaveLength(VALUES.economy.nearFieldTiles);
    expect(west.every((t) => distance(t, map.blueStart) <= NEAR)).toBe(true);
  });

  it('has a near field of 25 tiles within 12 tiles of R', () => {
    expect(east).toHaveLength(VALUES.economy.nearFieldTiles);
    expect(east.every((t) => distance(t, redStartOf(map)) <= NEAR)).toBe(true);
  });

  it('has a middle field of 40 tiles nearer the middle than either start', () => {
    expect(middle).toHaveLength(VALUES.economy.middleFieldTiles);
    const away = Math.min(
      ...middle.map((t) => Math.min(distance(t, map.blueStart), distance(t, redStartOf(map)))),
    );
    const toMiddle = Math.max(...middle.map((t) => distance(t, centre)));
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
  const deposits = connectedRegions(map, TileKind.Ice).sort((a, b) => meanX(a) - meanX(b));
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
    expect(west.every((t) => distance(t, map.blueStart) <= NEAR)).toBe(true);
    expect(east.every((t) => distance(t, redStartOf(map)) <= NEAR)).toBe(true);
  });

  it('has one in the middle', () => {
    expect(middle.every((t) => distance(t, centre) <= NEAR)).toBe(true);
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
    const area = { x: redStartOf(map).x - 7, y: redStartOf(map).y - 7, width: 14, height: 14 };
    expect(tilesOfRect(area)).toHaveLength(196);
    expect(isFreeGround(map, area)).toBe(true);
  });
});
