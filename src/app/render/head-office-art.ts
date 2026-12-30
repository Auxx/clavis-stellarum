import type { Painter, Shades } from './building-sprites';
import { BUILDING_INK as INK, GARDEN_INK, PALETTE } from './palette';

/**
 * The head office (REQ-BLD-011): three steps with plants on each, and a glass top with a leaf on its roof,
 * because the company sells gardens. Its damage shows in holes, burnt beds and windows without light.
 * Sizes are in tiles, from the middle of its footprint, as in `building-sprites.ts`.
 */

type Corner = [x: number, y: number];

/** The straight pieces of one edge of the leaf. */
const LEAF_PIECES = 14;

/** The outline of a leaf from its stem to its tip, as wide as `half` to each side. */
function leaf(x: number, y: number, length: number, half: number, angle: number): Corner[] {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const edge = (side: number) =>
    Array.from({ length: LEAF_PIECES + 1 }, (_, i): Corner => {
      const part = i / LEAF_PIECES;
      const along = part * length;
      const aside = side * half * Math.sin(Math.PI * part ** 0.8) ** 0.85;
      return [x + cos * along - sin * aside, y + sin * along + cos * aside];
    });
  return [...edge(-1), ...edge(1).reverse()];
}

/** The corners of a straight strip from one place to another. */
function strip([x1, y1]: Corner, [x2, y2]: Corner, width: number): Corner[] {
  const length = Math.hypot(x2 - x1, y2 - y1);
  const dx = ((y2 - y1) / length) * (width / 2);
  const dy = ((x2 - x1) / length) * (width / 2);
  return [
    [x1 + dx, y1 - dy],
    [x2 + dx, y2 - dy],
    [x2 - dx, y2 + dy],
    [x1 - dx, y1 + dy],
  ];
}

/** A hole with a ragged edge, by its middle and size. */
function hole(g: Painter, x: number, y: number, size: number): void {
  const corners: Corner[] = [
    [-1, -0.2],
    [-0.35, -0.75],
    [0.2, -0.55],
    [0.75, -0.8],
    [1, 0.1],
    [0.45, 0.35],
    [0.3, 0.85],
    [-0.4, 0.5],
  ];
  const at = (scale: number) => corners.map(([cx, cy]): Corner => [x + cx * scale, y + cy * scale]);
  g.poly(INK.mid, ...at(size * 1.18));
  g.poly(INK.dark, ...at(size));
}

/** How wide a bed is, how far it is from the edge of its step, and how far apart its shrubs are. */
const BED = { width: 0.24, inset: 0.08, spacing: 0.21 } as const;

/**
 * A bed with a row of shrubs. `burnt` is the share of them that is charred. Which ones they are depends on
 * where they stand, so that more of them are with more damage, and never others.
 */
function drawBed(g: Painter, x: number, y: number, w: number, h: number, burnt: number): void {
  g.flat(x, y, w, h, 0.06, GARDEN_INK.soil);
  if (g.isShadow) return;
  const along = Math.max(w, h);
  const count = Math.max(Math.round(along / BED.spacing), 1);
  const radius = BED.width * 0.52;
  for (let i = 0; i < count; i++) {
    const middle = ((i + 0.5) / count) * along;
    const [cx, cy] = w > h ? [x + middle, y + h / 2] : [x + w / 2, y + middle];
    if (((i * 7 + Math.round((x + y) * 10) + 100) % 10) / 10 < burnt) {
      g.disc(cx, cy, radius * 0.7, INK.dark);
      continue;
    }
    const [shrub, light] = i % 3 === 1 ? GARDEN_INK.fern : GARDEN_INK.shrub;
    g.disc(cx, cy, radius, shrub);
    g.disc(cx - radius * 0.25, cy - radius * 0.3, radius * 0.55, light);
  }
}

/** One step: a block with a row of windows below its roof, and beds along the edges of it. */
function drawStep(
  g: Painter,
  half: number,
  top: number,
  bottom: number,
  roof: string,
  burnt: number,
): void {
  const rise = 0.34;
  g.box(-half, top, half * 2, bottom - top, rise, 0.16, roof);
  if (g.isShadow) return;
  // The windows, some of which are broken.
  const glassTop = bottom + 0.05;
  const count = Math.round((half * 2 - 0.2) / 0.3);
  const width = (half * 2 - 0.2) / count;
  for (let i = 0; i < count; i++) {
    const isBroken = ((i * 3 + Math.round(half * 10)) % 8) / 8 < burnt;
    const x = -half + 0.1 + i * width;
    g.rect(x, glassTop, width - 0.05, rise - 0.1, 0.02, isBroken ? INK.dark : INK.window);
  }
  const { width: bed, inset } = BED;
  const [left, right] = [-half + inset, half - inset - bed];
  drawBed(g, left, top + inset, (half - inset) * 2, bed, burnt);
  drawBed(g, left, top + 0.4, bed, bottom - top - 0.8, burnt);
  drawBed(g, right, top + 0.4, bed, bottom - top - 0.8, burnt);
  // With a way between them, down to the door.
  drawBed(g, left, bottom - inset - bed, half - 0.4, bed, burnt);
  drawBed(g, 0.32, bottom - inset - bed, half - 0.4, bed, burnt);
}

/** The share of the shrubs and windows that is lost, by how damaged the building is. */
const LOST = { full: 0, slowed: 0.35, dark: 0.75 } as const;

export function drawHeadOffice(g: Painter, [light, mid, dark]: Shades): void {
  const { look } = g;
  const lost = LOST[look];
  drawStep(g, 1.9, -1.86, 1.5, INK.roof, lost);
  g.rect(-0.26, 1.5, 0.52, 0.34, 0.04, INK.dark);
  g.rect(-0.26, 1.44, 0.52, 0.1, 0, light);
  for (const x of [-0.17, 0.05]) g.light(x, 1.62);
  drawStep(g, 1.36, -1.5, 0.76, INK.wall, lost);
  // The top, with the leaf on it.
  g.box(-0.82, -1.3, 1.64, 1.3, 0.36, 0.14, mid, dark);
  g.rect(-0.72, 0.06, 1.44, 0.22, 0.03, look === 'dark' ? INK.dark : INK.window);
  g.rect(-0.7, -1.2, 1.4, 1.1, 0.1, dark);
  g.poly(light, ...leaf(-0.5, -0.2, 1.36, 0.4, -Math.PI / 4));
  g.poly(dark, ...strip([-0.44, -0.26], [0.3, -1], 0.07));
  if (g.isShadow || look === 'full') return;
  hole(g, 1.05, 1.02, 0.42);
  hole(g, -1.5, -1.05, 0.34);
  hole(g, 0.5, -0.36, 0.24);
  if (look === 'slowed') return;
  // The top has caved in at one corner, and the lower steps under it.
  hole(g, 0.42, -0.98, 0.46);
  hole(g, -0.45, -0.25, 0.3);
  hole(g, -1.05, 0.72, 0.52);
  hole(g, 1.42, -1.2, 0.44);
  hole(g, 0.1, 1.2, 0.3);
}

/** Pieces of the walls and the roof that lie on a ruin: x, y, width, height and angle. */
const SLABS = [
  [-1.15, -1.1, 0.95, 0.42, 0.35],
  [0.95, -1.25, 0.8, 0.36, -0.5],
  [1.2, 0.35, 0.9, 0.4, 1.2],
  [-1.3, 0.75, 0.7, 0.4, -0.9],
  [0.25, 1.25, 0.9, 0.34, 0.15],
  [0.05, -0.1, 0.6, 0.34, 0.8],
] as const;
/** The smaller rubble: x, y and radius. */
const RUBBLE = [
  [-0.55, -1.55, 0.13],
  [0.3, -1.05, 0.17],
  [1.6, -0.55, 0.12],
  [-0.65, 0.1, 0.2],
  [0.65, 0.75, 0.15],
  [-0.55, 1.35, 0.16],
  [1.5, 1.35, 0.14],
  [-1.65, -0.25, 0.11],
  [0.6, -0.45, 0.12],
] as const;
/** What still grows: x and y. */
const SURVIVORS = [
  [-1.62, -1.62],
  [-1.4, -1.66],
  [1.62, 0.95],
  [-1.6, 1.5],
] as const;

/**
 * What is left of the head office (AC-BLD-011.4): its floor, burnt, with pieces of the walls and of the
 * leaf on it. All of it is low, because units walk over it, and it throws no shadow on the ground beside it.
 */
export function drawHeadOfficeRuin(g: Painter, [light, mid, dark]: Shades): void {
  g.rect(-2, -2, 4, 4, 0.16, INK.side);
  g.rect(-1.92, -1.92, 3.84, 3.84, 0.12, INK.scaffold);
  g.ellipse(0.1, 0, 1.75, 1.6, PALETTE.ruinGround);
  g.ellipse(-0.1, -0.15, 1.15, 1, PALETTE.ruinGround);
  // Where the walls of the steps stood.
  for (const half of [1.75, 1.2]) {
    g.poly(INK.mid, ...strip([-half, -half], [half * 0.3, -half], 0.1));
    g.poly(INK.mid, ...strip([-half, -half], [-half, half * 0.45], 0.1));
    g.poly(INK.mid, ...strip([half, half * 0.1], [half, half], 0.1));
    g.poly(INK.mid, ...strip([half, half], [-half * 0.35, half], 0.1));
  }
  const slab = (
    [x, y, w, h, angle]: (typeof SLABS)[number],
    ink: string,
    dx: number,
    dy: number,
  ) => {
    const [ax, ay] = [(Math.cos(angle) * w) / 2, (Math.sin(angle) * w) / 2];
    g.poly(ink, ...strip([x - ax + dx, y - ay + dy], [x + ax + dx, y + ay + dy], h));
  };
  for (const [x, y, radius] of RUBBLE) {
    g.disc(x + 0.04, y + 0.06, radius, PALETTE.ruinRubble);
    g.disc(x, y, radius, INK.side);
    g.disc(x - radius * 0.2, y - radius * 0.25, radius * 0.6, INK.pad);
  }
  SLABS.forEach((one, i) => {
    slab(one, PALETTE.ruinRubble, 0.05, 0.08);
    slab(one, i % 3 === 0 ? INK.wall : INK.padEdge, 0, 0);
  });
  // The leaf, broken in two.
  g.poly(dark, ...leaf(-0.72, 0.62, 0.95, 0.36, -0.5));
  g.poly(light, ...leaf(-0.7, 0.58, 0.9, 0.3, -0.5));
  g.poly(mid, ...leaf(1.3, -0.42, 0.85, 0.28, -2.5));
  g.poly(dark, ...strip([-0.64, 0.55], [0.02, 0.19], 0.05));
  for (const [x, y] of SURVIVORS) {
    const [shrub, bright] = GARDEN_INK.shrub;
    g.disc(x, y, 0.13, shrub);
    g.disc(x - 0.03, y - 0.04, 0.07, bright);
  }
}
