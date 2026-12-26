import {
  inBounds,
  type MapData,
  type MapObject,
  type MapObjectKind,
  objectTiles,
  tileAt,
  tileIndex,
  TileKind,
} from '../../game/map/map-data';
import { VALUES } from '../../game/values';
import type { Point, TileRange } from './camera';
import { FACTION_SHADES, GROUND_INK, PALETTE } from './palette';
import { drawProp, drawTracks, PROP_REACH } from './prop-art';
import { traceOutlines } from './terrain-outline';

type Context = CanvasRenderingContext2D;
type GroundInk = (typeof GROUND_INK)[keyof typeof GROUND_INK];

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
  const ink = map.dark ? GROUND_INK.moss : GROUND_INK.sand;
  context.lineCap = 'round';
  context.fillStyle = ink.ground;
  context.fillRect(minX, minY, maxX - minX + 1, maxY - minY + 1);
  drawDunes(context, range, ink);
  drawRipples(context, around, ink);
  drawGrains(context, around, ink);
  drawSubstrate(context, map, around);
  drawIce(context, map, around);
  drawStones(context, map, around, ink);
  drawTracks(context, map.tracks, range);
  for (const { x, y } of map.nests) {
    if (x >= minX - 1 && x <= maxX + 1 && y >= minY - 1 && y <= maxY + 1) drawNest(context, x, y);
  }
  // An object draws its own rock, so it isn't drawn as part of a cliff too.
  const objects = objectsNear(map, range);
  const ofObjects = new Set(objects.flatMap(objectTiles).map(({ x, y }) => tileIndex(map, x, y)));
  drawRock(
    context,
    (x, y) =>
      tileAt(map, x, y) === TileKind.Rock &&
      // Off the map there is rock too, unless its edge is open, but no index.
      (inBounds(map, x, y) ? !ofObjects.has(tileIndex(map, x, y)) : !map.openEdge),
    around,
  );
  // All the shades first, so that none falls on another object.
  for (const object of objects) drawShade(context, object);
  for (const object of objects) drawObject(context, object);
  // Last, because the survey team sits in a shade.
  for (const prop of map.props) {
    if (
      prop.x >= minX - PROP_REACH &&
      prop.x <= maxX + 1 + PROP_REACH &&
      prop.y >= minY - PROP_REACH &&
      prop.y <= maxY + 1 + PROP_REACH
    ) {
      drawProp(context, prop);
    }
  }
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

function drawDunes(context: Context, range: TileRange, ink: GroundInk): void {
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
    fill(context, path, chance(sx, sy, 15) < 0.5 ? ink.duneLight : ink.duneDark);
  });
}

function drawRipples(context: Context, tiles: TileRange, ink: GroundInk): void {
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
  stroke(context, light, ink.rippleLight, 0.04);
  stroke(context, dark, ink.rippleDark, 0.04);
}

function drawGrains(context: Context, tiles: TileRange, ink: GroundInk): void {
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
  fill(context, light, ink.grainLight);
  fill(context, dark, ink.grainDark);
}

function drawStones(context: Context, map: MapData, tiles: TileRange, ink: GroundInk): void {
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
  fill(context, stones, ink.stone);
  fill(context, tops, ink.stoneLight);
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

/** Draws cliffs. `isRock` says which tiles they are on. */
function drawRock(
  context: Context,
  isRock: (x: number, y: number) => boolean,
  tiles: TileRange,
): void {
  const outline = areaWhere(isRock, tiles, 0);
  fill(context, outline, PALETTE.shadow, 0.28, ROCK_HEIGHT + 0.22);
  fill(context, outline, PALETTE.rockSide, 0, ROCK_HEIGHT);
  fill(context, outline, PALETTE.rock);
  fill(context, areaWhere(isRock, tiles, 0.26), PALETTE.rockTop, -0.03, -0.05);

  const cracks = new Path2D();
  forEachTile(tiles, (tx, ty) => {
    if (chance(tx, ty, 130) > 0.22 || !isRock(tx, ty)) return;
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

/**
 * The shade of each object, as the corners of a smooth loop, in tiles from its top-left tile.
 * It covers the shelter tiles, so that a player can see where units are safe.
 */
export const OBJECT_SHADES: Record<MapObjectKind, readonly Point[]> = {
  overhang: points(
    [1, 1.6],
    [1.6, 1.1],
    [4.1, 0.95],
    [4.95, 1.05],
    [5.1, 2],
    [5, 2.85],
    [4.2, 3.05],
    [2.9, 3],
    [1.5, 3.05],
    [0.95, 2.7],
  ),
  wreck: points(
    [1, 1.9],
    [1.5, 1.2],
    [4.8, 0.95],
    [5.95, 1.05],
    [6.1, 1.9],
    [5.95, 2.85],
    [5, 3.05],
    [2.9, 3.05],
    [1.4, 3.1],
    [0.95, 2.7],
  ),
};

/** The top of a rock overhang, in tiles from its top-left tile. */
const OVERHANG = points(
  [0.03, 0.78],
  [0.53, 0.03],
  [1.62, -0.13],
  [2.78, 0.08],
  [3.7, 0.49],
  [3.87, 1.28],
  [3.2, 1.74],
  [2.12, 1.83],
  [1.03, 1.7],
  [0.2, 1.45],
);

/** How many units of the art set are one tile. */
const ART_UNITS = 24;

/** How far the drawing of an object reaches out of the tiles of its shape, in tiles. */
const OBJECT_REACH = 1;

function points(...corners: [x: number, y: number][]): Point[] {
  return corners.map(([x, y]) => ({ x, y }));
}

/** The objects whose drawing may reach into a range of tiles. */
function objectsNear(map: MapData, range: TileRange): MapObject[] {
  return map.objects.filter((object) =>
    objectTiles(object).some(
      ({ x, y }) =>
        x >= range.minX - OBJECT_REACH &&
        x <= range.maxX + OBJECT_REACH &&
        y >= range.minY - OBJECT_REACH &&
        y <= range.maxY + OBJECT_REACH,
    ),
  );
}

function smoothPath(corners: readonly Point[]): Path2D {
  const path = new Path2D();
  addSmoothLoop(path, corners);
  return path;
}

function drawShade(context: Context, { kind, x, y }: MapObject): void {
  const shade = smoothPath(OBJECT_SHADES[kind]);
  fill(context, shade, PALETTE.shade, x, y);
  // Nearer to the object it is deeper.
  fill(context, shade, PALETTE.shadeEdge, x - 0.25, y - 0.29);
}

function drawObject(context: Context, { kind, x, y }: MapObject): void {
  context.save();
  context.translate(x, y);
  if (kind === 'overhang') drawOverhang(context);
  else drawWreck(context);
  context.restore();
}

/** A slab of rock that leans out over the ground, from the tutorial prototype. */
function drawOverhang(context: Context): void {
  const top = smoothPath(OVERHANG);
  fill(context, top, PALETTE.rockSide, 0, 0.25);
  fill(context, top, PALETTE.rock);
  const inner = OVERHANG.map(({ x, y }) => ({ x: x * 0.78 + 0.26, y: y * 0.72 + 0.17 }));
  fill(context, smoothPath(inner), PALETTE.rockTop);
  const cracks = new Path2D();
  cracks.moveTo(0.87, 0.7);
  cracks.lineTo(1.53, 0.83);
  cracks.lineTo(2.03, 0.58);
  cracks.moveTo(2.28, 1.12);
  cracks.lineTo(2.78, 0.95);
  cracks.lineTo(3.24, 1.03);
  stroke(context, cracks, PALETTE.rockCrack, 0.04);
}

/** An old freight lander with a broken back, from the tutorial prototype, in its units. */
function drawWreck(context: Context): void {
  const [, blue, darkBlue] = FACTION_SHADES.blue;
  const box = (
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number | number[],
    colour: string,
  ) => {
    const path = new Path2D();
    path.roundRect(x, y, width, height, radius);
    fill(context, path, colour);
  };
  const polygon = (colour: string, corners: readonly number[]) => {
    const path = new Path2D();
    addPolygon(path, 0, 0, 1, corners);
    fill(context, path, colour);
  };

  // Larger and less tilted than in the prototype, so that it fills the tiles it blocks.
  context.translate(2.5, 1.15);
  context.scale(1.18 / ART_UNITS, 1.18 / ART_UNITS);
  context.save();
  context.rotate(-0.1);
  const burnt = points([-66, 4], [-30, -30], [40, -30], [62, 6], [40, 40], [-30, 42]);
  fill(context, smoothPath(burnt), PALETTE.wreckGround);
  const hull = [16, 5, 5, 16];
  box(-50, -20, 98, 36, hull, PALETTE.wreckSide);
  box(-50, -20, 98, 30, hull, PALETTE.wreck);
  box(-44, -17, 88, 7, 3, PALETTE.wreckLight);
  polygon(PALETTE.wreckHole, [-2, -20, 10, -20, 14, -8, 7, 0, 11, 16, -4, 16, 0, 2, -6, -8]);
  for (const x of [-1, 4, 9]) box(x, -18, 1.4, 32, 0, PALETTE.wreckRib);
  for (const x of [-34, -22, 22, 34]) box(x, -20, 1, 35, 0, PALETTE.wreckSeam);
  box(18, -8, 24, 9, 0, darkBlue);
  box(18, -8, 24, 3, 0, blue);
  const engine = new Path2D();
  engine.ellipse(-42, -3, 4.4, 8, 0, 0, 2 * Math.PI);
  fill(context, engine, PALETTE.wreckEngine);
  // Shorter than in the prototype, so that they don't lie on tiles that units can enter.
  polygon(PALETTE.wreckFin, [44, -18, 50, -21, 50, -10, 46, -7]);
  polygon(PALETTE.wreckFin, [42, 13, 50, 17, 49, 23, 38, 16]);
  context.restore();

  const scrap = [
    [-62, 22, 3],
    [60, 30, 4],
    [72, -4, 2.4],
    [-50, -28, 2],
  ] as const;
  for (const [x, y, size] of scrap) {
    box(x + 1.5, y + 2, size * 2, size * 1.4, 0.6, PALETTE.shadow);
    box(x, y, size * 2, size * 1.4, 0.6, PALETTE.wreckScrap);
  }
}

/** A nest in the middle of its tile, from the tutorial prototype, in its units (REQ-WLD-004). */
function drawNest(context: Context, tileX: number, tileY: number): void {
  context.save();
  context.translate(tileX + 0.5, tileY + 0.5);
  context.scale(1 / ART_UNITS, 1 / ART_UNITS);
  const sand = points([-15, -3], [-6, -11], [7, -10], [15, -1], [9, 9], [-4, 11], [-13, 6]);
  const mound = points([-11, -3], [-4, -8], [6, -7], [11, 0], [6, 6], [-4, 8], [-10, 4]);
  fill(context, smoothPath(sand), PALETTE.nestSand);
  fill(context, smoothPath(mound), PALETTE.nestMound);
  const oval = (x: number, y: number, rx: number, ry: number, colour: string) => {
    const path = new Path2D();
    path.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    fill(context, path, colour);
  };
  oval(0.4, 0.3, 6.4, 4.8, PALETTE.nestRim);
  oval(1, 0.9, 4.8, 3.4, PALETTE.nestHole);
  for (const [x, y, size] of [
    [-9, 3, 1.7],
    [8, -4, 1.4],
    [5, 7, 1.2],
  ] as const) {
    const crystal = new Path2D();
    addPolygon(crystal, x, y, size, [-1, 0, 0, 1.1, 1, 0, 0, -1.5]);
    fill(context, crystal, PALETTE.crystal);
    const lit = new Path2D();
    addPolygon(lit, x, y, size, [-1, 0, 0, 0.3, 0.2, -0.2, 0, -1.5]);
    fill(context, lit, PALETTE.crystalLight);
  }
  context.restore();
}
