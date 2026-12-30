import {
  inBounds,
  type MapData,
  propTiles,
  tileAt,
  isBlockingTerrain,
  tileIndex,
  TileKind,
} from '../../game/map/map-data';
import type { TileRange } from './camera';
import { JUNGLE_INK, PALETTE } from './palette';
import { addPolygon, areaWhere, chance, fill, forEachTile, stroke } from './terrain-shapes';

type Context = CanvasRenderingContext2D;

/** A small plant on open ground. `x` and `y` are its middle, in tiles. */
interface Plant {
  x: number;
  y: number;
  /** From its middle to the tips of its leaves, in tiles. Well below the size of any unit. */
  size: number;
  look: 'fern' | 'caps';
  /** Which way it is turned, in radians. */
  turn: number;
}

/** Plants stand in groups. A square of this many tiles has either many or few. */
const GROVE_TILES = 4;
const GROVE_SHARE = 0.4;
/** The share of the tiles with a plant, in a group and outside. */
const DENSE = 0.55;
const SPARSE = 0.1;
/** From the middle of the largest plant to the tips of its leaves, and how much smaller others can be, in tiles. */
const LARGEST_PLANT = 0.22;
const SIZE_RANGE = 0.09;
/** How far from the place of a mark every plant stays, in tiles. */
export const CLEARING_RADIUS = 1.5;

/** How far a thicket rises above the ground, in tiles: a little less than rock. */
const THICKET_HEIGHT = 0.16;

/**
 * The plants of each map, by tile. Worked out once, because a field that has been used up is open
 * ground too, and nothing should grow there in the middle of a mission.
 */
const plantsOfMaps = new WeakMap<MapData, (Plant | undefined)[]>();

/** The small plants on the open ground of a jungle, indexed by tile (AC-MAP-005.1). */
export function plantsOf(map: MapData): readonly (Plant | undefined)[] {
  let plants = plantsOfMaps.get(map);
  if (!plants) {
    plants = [];
    if (map.jungle) growPlants(map, plants);
    plantsOfMaps.set(map, plants);
  }
  return plants;
}

function growPlants(map: MapData, plants: (Plant | undefined)[]): void {
  const underProps = new Set(map.props.flatMap(propTiles).map(({ x, y }) => tileIndex(map, x, y)));
  const clearings = [...map.clearings, ...map.props];
  forEachTile({ minX: 0, minY: 0, maxX: map.width - 1, maxY: map.height - 1 }, (tx, ty) => {
    const index = tileIndex(map, tx, ty);
    if (tileAt(map, tx, ty) !== TileKind.Ground || underProps.has(index)) return;
    // Rock and thicket rise over the upper part of the tile below them.
    if (isBlockingTerrain(tileAt(map, tx, ty - 1))) return;
    const isGrove =
      chance(Math.floor(tx / GROVE_TILES), Math.floor(ty / GROVE_TILES), 200) < GROVE_SHARE;
    if (chance(tx, ty, 201) > (isGrove ? DENSE : SPARSE)) return;
    // Its leaves stay inside its tile, so that none lie on ice or substrate.
    const x = tx + 0.3 + chance(tx, ty, 202) * 0.4;
    const y = ty + 0.3 + chance(tx, ty, 203) * 0.4;
    if (clearings.some((place) => Math.hypot(place.x - x, place.y - y) < CLEARING_RADIUS)) return;
    plants[index] = {
      x,
      y,
      size: LARGEST_PLANT - chance(tx, ty, 204) * SIZE_RANGE,
      look: chance(tx, ty, 205) < 0.6 ? 'fern' : 'caps',
      turn: chance(tx, ty, 207) * Math.PI,
    };
  });
}

function forEachPlant(map: MapData, tiles: TileRange, draw: (plant: Plant) => void): void {
  const plants = plantsOf(map);
  if (plants.length === 0) return;
  forEachTile(tiles, (x, y) => {
    const plant = inBounds(map, x, y) ? plants[tileIndex(map, x, y)] : undefined;
    if (plant) draw(plant);
  });
}

/** Where the caps of a plant are and how large, in sizes of the plant. */
const CAPS = [
  [-0.35, 0.1, 0.5],
  [0.45, -0.3, 0.36],
  [0.4, 0.5, 0.28],
] as const;

/** The leaves of a plant seen from above, as thin diamonds round its middle. */
function addRosette(
  path: Path2D,
  x: number,
  y: number,
  size: number,
  leaves: number,
  turn: number,
): void {
  for (let i = 0; i < leaves; i++) {
    const angle = turn + (i / leaves) * 2 * Math.PI;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    // From the middle over its widest place to the tip and back.
    addPolygon(path, x, y, size, [
      0,
      0,
      cos * 0.5 - sin * 0.2,
      sin * 0.5 + cos * 0.2,
      cos,
      sin,
      cos * 0.5 + sin * 0.2,
      sin * 0.5 - cos * 0.2,
    ]);
  }
}

function addDisc(path: Path2D, x: number, y: number, radius: number): void {
  path.moveTo(x + radius, y);
  path.arc(x, y, radius, 0, 2 * Math.PI);
}

/** The small plants on open ground, without their glow. */
export function drawPlants(context: Context, map: MapData, tiles: TileRange): void {
  const shadows = new Path2D();
  const leaves = new Path2D();
  const lights = new Path2D();
  let any = false;
  forEachPlant(map, tiles, ({ x, y, size, look, turn }) => {
    any = true;
    if (look === 'fern') {
      addRosette(shadows, x + 0.03, y + 0.045, size, 7, turn);
      addRosette(leaves, x, y, size, 7, turn);
      addRosette(lights, x, y, size * 0.6, 5, turn + 0.3);
      return;
    }
    for (const [dx, dy, radius] of CAPS) {
      addDisc(shadows, x + dx * size + 0.03, y + dy * size + 0.045, radius * size);
      addDisc(leaves, x + dx * size, y + dy * size, radius * size);
      addDisc(lights, x + (dx - 0.08) * size, y + (dy - 0.1) * size, radius * size * 0.6);
    }
  });
  if (!any) return;
  fill(context, shadows, PALETTE.shadow);
  fill(context, leaves, JUNGLE_INK.sprout);
  fill(context, lights, JUNGLE_INK.sproutLight);
}

/** The crowns in a tile of thicket: the place in it, the size, and the layer from the bottom up. */
const CROWNS = [
  [0.22, 0.28, 0.44, 0],
  [0.74, 0.7, 0.42, 0],
  [0.76, 0.24, 0.36, 1],
  [0.26, 0.76, 0.36, 1],
  [0.5, 0.5, 0.32, 2],
] as const;

/** The middle of one crown of a tile, moved a little at random. */
function crownPlace(tx: number, ty: number, crown: number): [x: number, y: number] {
  const [x = 0, y = 0] = CROWNS[crown] ?? [];
  return [
    tx + x + (chance(tx, ty, 220 + crown * 3) - 0.5) * 0.16,
    ty + y + (chance(tx, ty, 221 + crown * 3) - 0.5) * 0.16,
  ];
}

const isThicketOn = (map: MapData) => (x: number, y: number) =>
  tileAt(map, x, y) === TileKind.Thicket;

/**
 * Plants that stand too close to pass, crown by crown, without their glow (AC-MAP-005.2).
 *
 * Each crown has a path of its own. Chromium browsers that draw with the older of its two renderers,
 * such as Vivaldi, take about six times as long for a chunk with one path for each layer (NF-4.1).
 */
export function drawThicket(context: Context, map: MapData, tiles: TileRange): void {
  const isThicket = isThicketOn(map);
  const layers: Path2D[][] = [[], [], []];
  let any = false;
  forEachTile(tiles, (tx, ty) => {
    if (!isThicket(tx, ty)) return;
    any = true;
    CROWNS.forEach(([, , size, layer], i) => {
      const [x, y] = crownPlace(tx, ty, i);
      const crown = new Path2D();
      addRosette(crown, x, y, size, 8, chance(tx, ty, 222 + i * 3) * Math.PI);
      layers[layer]?.push(crown);
    });
  });
  if (!any) return;
  const outline = areaWhere(isThicket, tiles, 0);
  fill(context, outline, PALETTE.shadow, 0.22, THICKET_HEIGHT + 0.18);
  fill(context, outline, JUNGLE_INK.side, 0, THICKET_HEIGHT);
  fill(context, outline, JUNGLE_INK.floor);
  [JUNGLE_INK.leafDark, JUNGLE_INK.leaf, JUNGLE_INK.leafLight].forEach((ink, i) => {
    const crowns = layers[i] ?? [];
    // A dark line round each layer tells its leaves from those below. All lines come first, so that
    // none lies on another crown of the same layer.
    for (const crown of crowns) stroke(context, crown, JUNGLE_INK.side, 0.035);
    for (const crown of crowns) fill(context, crown, ink);
  });
}

/** The share of the tiles of a thicket that have a light. */
const LIT_THICKET = 0.6;

/** Something that glows, at a place in tiles. */
export interface Light {
  x: number;
  y: number;
  /** How large its glow is, against `GLOW_REACH`. */
  scale: number;
  /** Which of the colours of the glow it has. */
  colour: 0 | 1;
  /** How far into its pulse it starts, in [0, 1), so that not all of them pulse in step. */
  start: number;
}

/** The lights of each map, by tile, worked out once like its plants. */
const lightsOfMaps = new WeakMap<MapData, (Light | undefined)[]>();

/**
 * What glows on a map, at most one light for each tile, indexed by tile. Empty if nothing does, as in
 * the light of a map that isn't near the dark side.
 */
export function lightsOf(map: MapData): readonly (Light | undefined)[] {
  let lights = lightsOfMaps.get(map);
  if (lights) return lights;
  lights = [];
  lightsOfMaps.set(map, lights);
  if (!map.dark) return lights;
  for (const plant of plantsOf(map)) {
    if (!plant) continue;
    const { x, y, size } = plant;
    addLight(map, lights, Math.floor(x), Math.floor(y), x, y, size / LARGEST_PLANT);
  }
  const isThicket = isThicketOn(map);
  forEachTile({ minX: 0, minY: 0, maxX: map.width - 1, maxY: map.height - 1 }, (tx, ty) => {
    if (!isThicket(tx, ty) || chance(tx, ty, 240) > LIT_THICKET) return;
    // On the topmost crown.
    const [x, y] = crownPlace(tx, ty, CROWNS.length - 1);
    addLight(map, lights, tx, ty, x, y, 1.2);
  });
  return lights;
}

function addLight(
  map: MapData,
  lights: (Light | undefined)[],
  tx: number,
  ty: number,
  x: number,
  y: number,
  scale: number,
): void {
  const colour = chance(tx, ty, 241) < 0.5 ? 0 : 1;
  lights[tileIndex(map, tx, ty)] = { x, y, scale, colour, start: chance(tx, ty, 242) };
}
