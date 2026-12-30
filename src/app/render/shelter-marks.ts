import { flareStatus } from '../../game/economy/flares';
import type { Faction } from '../../game/faction';
import {
  objectTiles,
  SHELTER_KINDS,
  type ShelterKind,
  throwsShade,
  TileKind,
} from '../../game/map/map-data';
import type { MissionState } from '../../game/mission';
import { isRevealed } from '../../game/vision';
import type { Camera } from './camera';
import { INTERFACE_INK } from './palette';

/**
 * The shelter of one kind of object, in tiles from the object's own top-left tile. It depends
 * only on the kind, so it is worked out once and no frame allocates anything for it.
 */
interface ShelterShape {
  /** The shelter tiles, as pairs of x and y. */
  tiles: readonly number[];
  /** The edges that border something that isn't shelter, as x1, y1, x2, y2. */
  edges: readonly number[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** The middle of the topmost tile of the middle column: where the arrow points down at. */
  arrowX: number;
  arrowY: number;
}

function traceShelter(kind: ShelterKind): ShelterShape {
  const tiles = objectTiles({ kind, x: 0, y: 0 }).filter((tile) => tile.kind === TileKind.Shelter);
  const has = (x: number, y: number) => tiles.some((tile) => tile.x === x && tile.y === y);
  const edges: number[] = [];
  for (const { x, y } of tiles) {
    if (!has(x, y - 1)) edges.push(x, y, x + 1, y);
    if (!has(x, y + 1)) edges.push(x, y + 1, x + 1, y + 1);
    if (!has(x - 1, y)) edges.push(x, y, x, y + 1);
    if (!has(x + 1, y)) edges.push(x + 1, y, x + 1, y + 1);
  }
  const xs = tiles.map((tile) => tile.x);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs) + 1;
  const middle = (minX + maxX) / 2;
  // The column whose middle is nearest the middle of the shelter.
  const column = xs.reduce((best, x) =>
    Math.abs(x + 0.5 - middle) < Math.abs(best + 0.5 - middle) ? x : best,
  );
  const ys = tiles.map((tile) => tile.y);
  return {
    tiles: tiles.flatMap(({ x, y }) => [x, y]),
    edges,
    minX,
    minY: Math.min(...ys),
    maxX,
    maxY: Math.max(...ys) + 1,
    arrowX: column + 0.5,
    arrowY: Math.min(...tiles.filter((tile) => tile.x === column).map((tile) => tile.y)),
  };
}

const SHAPES = Object.fromEntries(
  SHELTER_KINDS.map((kind) => [kind, traceShelter(kind)]),
) as Record<ShelterKind, ShelterShape>;

/** Sizes in CSS pixels, so that the marks read at every zoom. */
const OUTLINE_WIDTH = 2;
const UNDER_WIDTH = 4;
/** About how long a dash and its gap are. Each edge gets a whole number of them. */
const DASH_PERIOD = 12;
const DASH_SHARE = 0.55;
/** The arrow: half its width, the heights of its shaft and point, and its gap to the shelter. */
const ARROW_HALF_WIDTH = 6;
const ARROW_SHAFT = 6;
const ARROW_POINT = 7;
const ARROW_GAP = 3;
const ARROW_UNDER_WIDTH = 3;
/** The arrow reaches this far above the top of the shelter. */
const ARROW_REACH = ARROW_GAP + ARROW_SHAFT + ARROW_POINT;

const NO_DASH: number[] = [];
/** Reused for every frame, because setLineDash copies it. */
const DASH = [0, 0];
/** Reused to ask whether a tile is discovered, so that nothing is allocated for each. */
const TILE = { x: 0, y: 0 };

/** Whether the faction has ever seen any of the shelter of this object. */
function isDiscovered(
  state: MissionState,
  faction: Faction,
  shape: ShelterShape,
  x: number,
  y: number,
): boolean {
  for (let i = 0; i < shape.tiles.length; i += 2) {
    TILE.x = x + (shape.tiles[i] as number);
    TILE.y = y + (shape.tiles[i + 1] as number);
    if (isRevealed(state, faction, TILE)) return true;
  }
  return false;
}

/** Strokes every edge of the outline as one path, each edge starting its own dashes. */
function strokeEdges(
  context: CanvasRenderingContext2D,
  { edges }: ShelterShape,
  left: number,
  top: number,
  zoom: number,
  ink: string,
  width: number,
): void {
  context.beginPath();
  for (let i = 0; i < edges.length; i += 4) {
    context.moveTo(left + (edges[i] as number) * zoom, top + (edges[i + 1] as number) * zoom);
    context.lineTo(left + (edges[i + 2] as number) * zoom, top + (edges[i + 3] as number) * zoom);
  }
  context.strokeStyle = ink;
  context.lineWidth = width;
  context.stroke();
}

/**
 * While a flare is announced or under way, outlines the shelter the player has discovered
 * with dashes and points an arrow down at it from above (AC-MAP-004.4). The shelter of an
 * object that hasn't been discovered isn't marked, because the mark would give it away. It
 * is drawn over the fog, so that it shows on dimmed ground too. Allocates nothing for each
 * object, because this runs in every frame. Leaves the transform changed.
 */
export function drawShelterMarks(
  context: CanvasRenderingContext2D,
  state: MissionState,
  faction: Faction,
  { centre, zoom, viewport }: Camera,
  fogHidden: boolean,
  pixelRatio: number,
): void {
  if (state.map.objects.length === 0 || flareStatus(state).phase === 'none') return;
  // Dashes that begin and end each edge with half a dash, so that they are even.
  const edgeLength = zoom;
  const period = edgeLength / Math.max(1, Math.round(edgeLength / DASH_PERIOD));
  DASH[0] = period * DASH_SHARE;
  DASH[1] = period - DASH[0];
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  for (const object of state.map.objects) {
    if (!throwsShade(object)) continue;
    const shape = SHAPES[object.kind];
    const left = (object.x - centre.x) * zoom + viewport.width / 2;
    const top = (object.y - centre.y) * zoom + viewport.height / 2;
    if (
      left + shape.maxX * zoom < 0 ||
      left + shape.minX * zoom > viewport.width ||
      top + shape.maxY * zoom < 0 ||
      top + shape.minY * zoom - ARROW_REACH > viewport.height
    ) {
      continue;
    }
    if (!fogHidden && !isDiscovered(state, faction, shape, object.x, object.y)) continue;

    // Dark under light, so that it shows on light ground and dark ground alike.
    context.setLineDash(DASH);
    context.lineDashOffset = DASH[0] / 2;
    strokeEdges(context, shape, left, top, zoom, INTERFACE_INK.under, UNDER_WIDTH);
    strokeEdges(context, shape, left, top, zoom, INTERFACE_INK.select, OUTLINE_WIDTH);
    // Other marks are drawn after this one, and they are not dashed.
    context.setLineDash(NO_DASH);
    context.lineDashOffset = 0;

    const x = left + shape.arrowX * zoom;
    const tip = top + shape.arrowY * zoom - ARROW_GAP;
    context.beginPath();
    context.moveTo(x - ARROW_HALF_WIDTH, tip - ARROW_SHAFT - ARROW_POINT);
    context.lineTo(x + ARROW_HALF_WIDTH, tip - ARROW_SHAFT - ARROW_POINT);
    context.lineTo(x + ARROW_HALF_WIDTH, tip - ARROW_POINT);
    context.lineTo(x, tip);
    context.lineTo(x - ARROW_HALF_WIDTH, tip - ARROW_POINT);
    context.closePath();
    context.strokeStyle = INTERFACE_INK.under;
    context.lineWidth = ARROW_UNDER_WIDTH;
    context.stroke();
    context.fillStyle = INTERFACE_INK.select;
    context.fill();
  }
}
