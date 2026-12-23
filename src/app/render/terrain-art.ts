import { type MapData, tileAt, tileIndex, TileKind } from '../../game/map/map-data';
import { VALUES } from '../../game/values';
import type { Point, TileRange } from './camera';
import { PALETTE } from './palette';
import { traceOutlines } from './terrain-outline';

type Context = CanvasRenderingContext2D;

/** How far the parts of one tile can reach, in tiles. Dunes have their own reach. */
export const REACH = 2;

/** Dunes are larger than other parts. There is at most one per square of this many tiles. */
const DUNE_TILES = 4;
/** How far a dune can reach, in squares of `DUNE_TILES`. */
const DUNE_REACH = 2;

/** How far the corners of an outline are moved at random, in tiles. */
const WOBBLE = 0.14;

/** How far rocks rise above the ground, in tiles. */
const ROCK_HEIGHT = 0.2;

/**
 * Draws the terrain of a range of tiles in the art set's style (D-9), in map
 * coordinates. What is drawn depends only on the map and the place, so ranges
 * drawn separately fit together: each also draws the tiles around it, whose parts
 * reach into it.
 */
export function drawTerrain(context: Context, map: MapData, range: TileRange): void {
  const { minX, minY, maxX, maxY } = range;
  const around: TileRange = {
    minX: minX - REACH,
    minY: minY - REACH,
    maxX: maxX + REACH,
    maxY: maxY + REACH,
  };
  context.lineCap = 'round';
  context.fillStyle = PALETTE.ground;
  context.fillRect(minX, minY, maxX - minX + 1, maxY - minY + 1);
  drawDunes(context, range);
  drawRipples(context, around);
  drawGrains(context, around);
  drawSubstrate(context, map, around);
  drawIce(context, map, around);
  drawStones(context, map, around);
  drawRock(context, map, around);
}

/** A number in [0, 1) that is always the same for a place. `salt` gives independent ones. */
function chance(x: number, y: number, salt: number): number {
  // Mixed after each part: adding them up first would repeat along straight lines.
  let h = 0;
  for (const part of [x, y, salt]) {
    h = Math.imul(h ^ part, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return (h >>> 0) / 0x100000000;
}

function forEachTile(range: TileRange, draw: (x: number, y: number) => void): void {
  for (let y = range.minY; y <= range.maxY; y++) {
    for (let x = range.minX; x <= range.maxX; x++) {
      draw(x, y);
    }
  }
}

/** Adds a closed curve that bends towards each point and passes between them. */
function addSmoothLoop(path: Path2D, points: readonly Point[]): void {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return;
  path.moveTo((last.x + first.x) / 2, (last.y + first.y) / 2);
  points.forEach((point, i) => {
    const next = points[i + 1] ?? first;
    path.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
  });
  path.closePath();
}

/** Adds a polygon around (x, y). `corners` holds x and y in turn, for a size of 1. */
function addPolygon(
  path: Path2D,
  x: number,
  y: number,
  size: number,
  corners: readonly number[],
): void {
  for (let i = 0; i < corners.length; i += 2) {
    path[i === 0 ? 'moveTo' : 'lineTo'](
      x + (corners[i] ?? 0) * size,
      y + (corners[i + 1] ?? 0) * size,
    );
  }
  path.closePath();
}

/**
 * The area covered by one kind of terrain, with a natural-looking edge. `inset`
 * makes it smaller on every side, in tiles.
 */
function areaOf(map: MapData, kind: TileKind, range: TileRange, inset = 0): Path2D {
  return areaWhere((x, y) => tileAt(map, x, y) === kind, range, inset);
}

/** The same for the tiles that `isKind` accepts. */
function areaWhere(
  isKind: (x: number, y: number) => boolean,
  range: TileRange,
  inset: number,
): Path2D {
  const path = new Path2D();
  for (const loop of traceOutlines(isKind, range)) {
    const points = loop.map(({ x, y }) => {
      const upperLeft = Number(isKind(x - 1, y - 1));
      const upperRight = Number(isKind(x, y - 1));
      const lowerLeft = Number(isKind(x - 1, y));
      const lowerRight = Number(isKind(x, y));
      const inwardX = Math.sign(upperRight + lowerRight - upperLeft - lowerLeft);
      const inwardY = Math.sign(lowerLeft + lowerRight - upperLeft - upperRight);
      return {
        x: x + (chance(x, y, 1) - 0.5) * 2 * WOBBLE + inwardX * inset,
        y: y + (chance(x, y, 2) - 0.5) * 2 * WOBBLE + inwardY * inset,
      };
    });
    addSmoothLoop(path, points);
  }
  return path;
}

function fill(context: Context, path: Path2D, colour: string, dx = 0, dy = 0): void {
  context.translate(dx, dy);
  context.fillStyle = colour;
  context.fill(path);
  context.translate(-dx, -dy);
}

function stroke(context: Context, path: Path2D, colour: string, width: number): void {
  context.lineWidth = width;
  context.strokeStyle = colour;
  context.stroke(path);
}

function drawDunes(context: Context, range: TileRange): void {
  const squares: TileRange = {
    minX: Math.floor(range.minX / DUNE_TILES) - DUNE_REACH,
    minY: Math.floor(range.minY / DUNE_TILES) - DUNE_REACH,
    maxX: Math.floor(range.maxX / DUNE_TILES) + DUNE_REACH,
    maxY: Math.floor(range.maxY / DUNE_TILES) + DUNE_REACH,
  };
  forEachTile(squares, (sx, sy) => {
    if (chance(sx, sy, 10) < 0.35) return;
    const x = (sx + chance(sx, sy, 11)) * DUNE_TILES;
    const y = (sy + chance(sx, sy, 12)) * DUNE_TILES;
    const radiusX = 2 + chance(sx, sy, 13) * 2.5;
    const radiusY = 0.6 + chance(sx, sy, 14) * 0.9;
    const corners = Array.from({ length: 11 }, (_, i) => {
      const angle = (i / 11) * 2 * Math.PI;
      const radius = 1 + (chance(sx, sy, 20 + i) - 0.5) * 0.35;
      return {
        x: x + Math.cos(angle) * radiusX * radius,
        y: y + Math.sin(angle) * radiusY * radius,
      };
    });
    const path = new Path2D();
    addSmoothLoop(path, corners);
    fill(context, path, chance(sx, sy, 15) < 0.5 ? PALETTE.duneLight : PALETTE.duneDark);
  });
}

function drawRipples(context: Context, tiles: TileRange): void {
  const light = new Path2D();
  const dark = new Path2D();
  forEachTile(tiles, (tx, ty) => {
    if (chance(tx, ty, 40) > 0.28) return;
    const x = tx + chance(tx, ty, 41);
    const y = ty + chance(tx, ty, 42);
    const length = 0.35 + chance(tx, ty, 43) * 0.8;
    const path = chance(tx, ty, 44) < 0.5 ? light : dark;
    path.moveTo(x, y);
    path.quadraticCurveTo(x + length / 2, y - length * 0.28, x + length, y);
  });
  stroke(context, light, PALETTE.rippleLight, 0.04);
  stroke(context, dark, PALETTE.rippleDark, 0.04);
}

function drawGrains(context: Context, tiles: TileRange): void {
  const light = new Path2D();
  const dark = new Path2D();
  forEachTile(tiles, (tx, ty) => {
    for (let i = 0; i < 6; i++) {
      const salt = 50 + i * 4;
      const x = tx + chance(tx, ty, salt);
      const y = ty + chance(tx, ty, salt + 1);
      const radius = 0.012 + chance(tx, ty, salt + 2) * 0.02;
      const path = chance(tx, ty, salt + 3) < 0.5 ? light : dark;
      path.moveTo(x + radius, y);
      path.arc(x, y, radius, 0, 2 * Math.PI);
    }
  });
  fill(context, light, PALETTE.grainLight);
  fill(context, dark, PALETTE.grainDark);
}

function drawStones(context: Context, map: MapData, tiles: TileRange): void {
  const shadows = new Path2D();
  const stones = new Path2D();
  const tops = new Path2D();
  forEachTile(tiles, (tx, ty) => {
    if (chance(tx, ty, 80) > 0.1 || tileAt(map, tx, ty) !== TileKind.Ground) return;
    const size = 0.05 + chance(tx, ty, 81) * 0.11;
    const x = tx + 0.2 + chance(tx, ty, 82) * 0.6;
    const y = ty + 0.2 + chance(tx, ty, 83) * 0.6;
    // Mirrored rather than turned, so that the light stays in the upper left.
    const side = chance(tx, ty, 84) < 0.5 ? -1 : 1;
    shadows.moveTo(x + size * 1.5, y + size * 0.6);
    shadows.arc(x + size * 0.5, y + size * 0.6, size, 0, 2 * Math.PI);
    addPolygon(stones, x, y, size, [
      -side,
      0,
      -0.4 * side,
      -0.9,
      0.7 * side,
      -0.7,
      side,
      0.2,
      0.2 * side,
      0.8,
    ]);
    addPolygon(tops, x - size * 0.2, y - size * 0.25, size, [
      -0.6 * side,
      0,
      -0.2 * side,
      -0.5,
      0.4 * side,
      -0.4,
      0.3 * side,
      0.2,
    ]);
  });
  fill(context, shadows, PALETTE.shadow);
  fill(context, stones, PALETTE.stone);
  fill(context, tops, PALETTE.stoneLight);
}

/** In how many steps a substrate tile gets smaller, which is also how many crystals it has. */
const SUBSTRATE_STEPS = 4;
/** With fewer steps left than this, only the thin edge of the crust is left on a tile. */
const THICK_CRUST = 3;

/** How much of the substrate of a tile is drawn, from 0 when it is empty to 4 when it is full. */
export function substrateStep(map: MapData, index: number): number {
  const share = (map.substrate[index] ?? 0) / VALUES.economy.substratePerFieldTile;
  return Math.min(SUBSTRATE_STEPS, Math.ceil(share * SUBSTRATE_STEPS));
}

/**
 * A rust-coloured crust with crystals, like the load of the art set's harvester. As a tile
 * is used up it loses its crystals one by one, and halfway the thick part of its crust
 * (AC-ECO-002.3).
 */
function drawSubstrate(context: Context, map: MapData, tiles: TileRange): void {
  fill(context, areaOf(map, TileKind.Substrate, tiles), PALETTE.substrateEdge);
  const isThick = (x: number, y: number) =>
    tileAt(map, x, y) === TileKind.Substrate &&
    substrateStep(map, tileIndex(map, x, y)) >= THICK_CRUST;
  fill(context, areaWhere(isThick, tiles, 0.14), PALETTE.substrate);

  const shadows = new Path2D();
  const crystals = new Path2D();
  const litSides = new Path2D();
  forEachTile(tiles, (tx, ty) => {
    if (tileAt(map, tx, ty) !== TileKind.Substrate) return;
    const step = substrateStep(map, tileIndex(map, tx, ty));
    for (let i = 0; i < step; i++) {
      const salt = 100 + i * 3;
      const size = 0.1 + chance(tx, ty, salt) * 0.09;
      // One in each quarter of the tile, so that they don't cover each other.
      const x = tx + 0.25 + (i % 2) * 0.5 + (chance(tx, ty, salt + 1) - 0.5) * 0.24;
      const y = ty + 0.25 + (i >> 1) * 0.5 + (chance(tx, ty, salt + 2) - 0.5) * 0.24;
      const crystal = [-0.8, 0, 0, -1.2, 0.8, 0, 0, 0.9];
      addPolygon(shadows, x + 0.05, y + 0.07, size, crystal);
      addPolygon(crystals, x, y, size, crystal);
      addPolygon(litSides, x, y, size, [-0.8, 0, 0, -1.2, 0.15, 0, 0, 0.9]);
    }
  });
  fill(context, shadows, PALETTE.shadow);
  fill(context, crystals, PALETTE.crystal);
  fill(context, litSides, PALETTE.crystalLight);
}

function drawIce(context: Context, map: MapData, tiles: TileRange): void {
  fill(context, areaOf(map, TileKind.Ice, tiles), PALETTE.iceEdge);
  fill(context, areaOf(map, TileKind.Ice, tiles, 0.12), PALETTE.ice, -0.02, -0.03);

  const shine = new Path2D();
  const cracks = new Path2D();
  forEachTile(tiles, (tx, ty) => {
    if (tileAt(map, tx, ty) !== TileKind.Ice) return;
    const x = tx + 0.4 + chance(tx, ty, 120) * 0.2;
    const y = ty + 0.4 + chance(tx, ty, 121) * 0.2;
    const size = 0.2 + chance(tx, ty, 122) * 0.08;
    addPolygon(shine, x - 0.05, y - 0.05, size, [-1, 0.3, 0.2, -0.9, 0.7, -0.7, -0.6, 0.6]);
    cracks.moveTo(x - 0.1, y + 0.3);
    cracks.lineTo(x + 0.08, y + 0.14);
    cracks.lineTo(x + 0.14, y - 0.02);
    cracks.moveTo(x + 0.08, y + 0.14);
    cracks.lineTo(x + 0.27, y + 0.2);
  });
  fill(context, shine, PALETTE.iceLight);
  stroke(context, cracks, PALETTE.iceCrack, 0.035);
}

function drawRock(context: Context, map: MapData, tiles: TileRange): void {
  const outline = areaOf(map, TileKind.Rock, tiles);
  fill(context, outline, PALETTE.shadow, 0.28, ROCK_HEIGHT + 0.22);
  fill(context, outline, PALETTE.rockSide, 0, ROCK_HEIGHT);
  fill(context, outline, PALETTE.rock);
  fill(context, areaOf(map, TileKind.Rock, tiles, 0.26), PALETTE.rockTop, -0.03, -0.05);

  const cracks = new Path2D();
  forEachTile(tiles, (tx, ty) => {
    if (chance(tx, ty, 130) > 0.22 || tileAt(map, tx, ty) !== TileKind.Rock) return;
    const length = 0.18 + chance(tx, ty, 131) * 0.14;
    const angle = chance(tx, ty, 132) * Math.PI;
    const cos = Math.cos(angle) * length;
    const sin = Math.sin(angle) * length;
    /** A point some way along the crack and some way to its side. */
    const at = (along: number, aside: number): [number, number] => [
      tx + 0.5 + along * cos - aside * sin,
      ty + 0.5 + along * sin + aside * cos,
    ];
    cracks.moveTo(...at(-1, 0));
    cracks.lineTo(...at(-0.3, 0.22));
    cracks.lineTo(...at(0.2, -0.15));
    cracks.lineTo(...at(1, 0.12));
  });
  stroke(context, cracks, PALETTE.rockCrack, 0.04);
}
