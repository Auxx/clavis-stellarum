import { boundingRect, type TileRect } from '../../game/map/map-checks';
import type { TilePosition } from '../../game/map/map-data';
import type { Camera } from './camera';
import { INTERFACE_INK } from './palette';

/**
 * What the player sees of a place for a building before confirming it: its tiles, each
 * allowed or not, and the area where it allows construction. In map tiles. Plain data.
 */
export interface FootprintOverlay {
  /** The tiles of the building. */
  tiles: readonly { x: number; y: number; allowed: boolean }[];
  /** Whether the blocked tiles are only left out, as in a line of walls, and don't refuse it all. */
  leavesOut?: boolean;
  /** Whether each tile is a place of its own, for one mech of several, and gets its own border. */
  apart?: boolean;
  /** Where the building allows construction, or undefined to leave it out. */
  area: TileRect | undefined;
  /** Where the building that is being placed can go, or undefined to leave it out. */
  ground?: readonly TilePosition[] | undefined;
}

/** How far a cross on a blocked tile is from the sides, as a share of the tile. */
const CROSS_INSET = 0.25;
/** The border round the tiles, in CSS pixels. */
const BORDER_WIDTH = 2;
const BORDER_RADIUS = 3;

/**
 * Draws the tiles of a building that is to be placed, allowed ones and blocked ones, over
 * the area round it or the ground where it can go. Leaves the transform changed.
 */
export function drawFootprintOverlay(
  context: CanvasRenderingContext2D,
  { tiles, area, ground, leavesOut, apart }: FootprintOverlay,
  camera: Camera,
  pixelRatio: number,
): void {
  if (!area && !ground?.length && tiles.length === 0) return;
  const { centre, zoom, viewport } = camera;
  const left = (x: number) => (x - centre.x) * zoom + viewport.width / 2;
  const top = (y: number) => (y - centre.y) * zoom + viewport.height / 2;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  if (area) {
    const { x, y, width, height } = area;
    context.fillStyle = INTERFACE_INK.areaFill;
    context.fillRect(left(x), top(y), width * zoom, height * zoom);
    context.strokeStyle = INTERFACE_INK.areaEdge;
    context.lineWidth = 2;
    context.strokeRect(left(x), top(y), width * zoom, height * zoom);
  }
  if (ground) {
    context.fillStyle = INTERFACE_INK.ground;
    // On whole device pixels, or the edges that two tiles share would show as lines.
    const snap = (position: number) => Math.round(position * pixelRatio) / pixelRatio;
    for (const { x, y } of ground) {
      const x1 = snap(left(x));
      const y1 = snap(top(y));
      context.fillRect(x1, y1, snap(left(x + 1)) - x1, snap(top(y + 1)) - y1);
    }
  }
  for (const { x, y, allowed } of tiles) {
    context.fillStyle = allowed ? INTERFACE_INK.allowed : INTERFACE_INK.blocked;
    context.fillRect(left(x), top(y), zoom, zoom);
    if (allowed) continue;
    // A cross as well, so that it doesn't rest on colour alone.
    const inset = CROSS_INSET * zoom;
    const a = left(x) + inset;
    const b = left(x) + zoom - inset;
    const c = top(y) + inset;
    const d = top(y) + zoom - inset;
    context.beginPath();
    context.moveTo(a, c);
    context.lineTo(b, d);
    context.moveTo(b, c);
    context.lineTo(a, d);
    context.strokeStyle = INTERFACE_INK.blockedCross;
    context.lineWidth = 2;
    context.stroke();
  }
  if (tiles.length === 0) return;
  // Just outside the tiles, so that they stand out from the ground, which is tinted too.
  const border = ({ x, y, width, height }: TileRect, allowed: boolean) => {
    const out = BORDER_WIDTH / 2;
    context.beginPath();
    context.roundRect(
      left(x) - out,
      top(y) - out,
      width * zoom + 2 * out,
      height * zoom + 2 * out,
      BORDER_RADIUS,
    );
    context.strokeStyle = allowed ? INTERFACE_INK.allowedEdge : INTERFACE_INK.blockedEdge;
    context.lineWidth = BORDER_WIDTH;
    context.stroke();
  };
  if (apart) {
    for (const { x, y, allowed } of tiles) border({ x, y, width: 1, height: 1 }, allowed);
  } else {
    border(boundingRect(tiles), leavesOut || tiles.every(({ allowed }) => allowed));
  }
}
