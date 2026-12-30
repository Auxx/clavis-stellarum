import type { CityObjectKind, MapObject } from '../../game/map/map-data';
import { CITY_INK as INK, GARDEN_INK, PALETTE } from './palette';
import { chance } from './terrain-shapes';

/**
 * What stands between the buildings of Shinsei's city (AC-WAR-011.4): houses with gardens on their roofs, and
 * glasshouses. It never moves, so it is drawn with the terrain, and fog covers it like the terrain. The
 * light is the same as on buildings, and the colours differ from place to place.
 *
 * Every shape is a path of its own, because the older renderer of Chromium is slow with long ones (NF-4.1).
 */

type Context = CanvasRenderingContext2D;

/** Draws one object. The context is in tiles, from its top-left tile. */
type Draw = (pen: Pen, x: number, y: number) => void;

/** How far a shadow falls, for each tile of height. */
const SHADOW = { x: 0.8, y: 1 } as const;

class Pen {
  constructor(private readonly context: Context) {}

  box(x: number, y: number, w: number, h: number, round: number, ink: string): void {
    const { context } = this;
    context.fillStyle = ink;
    context.beginPath();
    context.roundRect(x, y, w, h, round);
    context.fill();
  }

  disc(x: number, y: number, radius: number, ink: string): void {
    const { context } = this;
    context.fillStyle = ink;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  line(ink: string, width: number, x1: number, y1: number, x2: number, y2: number): void {
    const { context } = this;
    context.strokeStyle = ink;
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
  }

  /** The pavement that an object stands on, which fills its tiles. */
  pavement(w: number, h: number): void {
    this.box(0, 0, w, h, 0.12, INK.kerb);
    this.box(0.05, 0.05, w - 0.1, h - 0.1, 0.1, INK.pavement);
  }

  /** A shrub, lit from the upper left. */
  shrub(x: number, y: number, radius: number, isFern: boolean): void {
    const [ink, light] = isFern ? GARDEN_INK.fern : GARDEN_INK.shrub;
    this.disc(x, y, radius, ink);
    this.disc(x - radius * 0.25, y - radius * 0.3, radius * 0.55, light);
  }

  /** A bed from left to right, with shrubs along it. */
  bed(x: number, y: number, w: number, h: number, seed: number): void {
    this.box(x, y, w, h, 0.05, GARDEN_INK.soil);
    const count = Math.max(Math.round(w / (h * 0.9)), 1);
    for (let i = 0; i < count; i++) {
      this.shrub(x + ((i + 0.5) / count) * w, y + h / 2, h * 0.5, chance(i, seed, 300) < 0.35);
    }
  }
}

const OBJECTS: Record<CityObjectKind, Draw> = {
  terrace: drawTerrace,
  flats: drawFlats,
  glasshouse: drawGlasshouse,
  glassDome: drawGlassDome,
};

/** Draws one object of the city in map coordinates. Nothing of it leaves its tiles. */
export function drawCityObject(
  context: Context,
  { kind, x, y }: MapObject & { kind: CityObjectKind },
): void {
  context.save();
  context.translate(x, y);
  context.lineCap = 'butt';
  OBJECTS[kind](new Pen(context), x, y);
  context.restore();
}

/** The colours of a roof, by the place of the house. */
function roofAt(x: number, y: number, salt: number): readonly [string, string] {
  return INK.roofs[Math.floor(chance(x, y, salt) * INK.roofs.length)] ?? INK.roofs[0];
}

/** A lit window or a dark one, by its place. */
const windowAt = (x: number, y: number, salt: number) =>
  chance(x, y, salt) < 0.6 ? INK.window : INK.dark;

/** Four narrow houses wall to wall, each with a roof of its own colour and a bed before its door. */
function drawTerrace(pen: Pen, x: number, y: number): void {
  pen.pavement(6, 2);
  pen.box(0.24, 0.22, 5.7, 1.4, 0.05, PALETTE.shadow);
  const width = 1.41;
  for (let i = 0; i < 4; i++) {
    const left = 0.16 + i * width;
    const [bright, dim] = roofAt(x + i, y, 310);
    pen.box(left, 1.02, width, 0.44, 0, INK.wall);
    pen.box(left + 0.16, 1.12, 0.2, 0.34, 0, INK.door);
    for (const at of [0.52, 0.94]) {
      pen.box(left + at, 1.16, 0.26, 0.18, 0.02, windowAt(x + i, y, 320 + at * 100));
    }
    // The slope that faces away from the player is darker.
    pen.box(left, 0.12, width, 0.4, 0, dim);
    pen.box(left, 0.5, width, 0.56, 0, bright);
    pen.line(dim, 0.05, left + width, 0.12, left + width, 1.06);
    if (chance(x + i, y, 311) < 0.5) pen.box(left + 0.9, 0.24, 0.2, 0.24, 0.02, INK.vent);
    // Every garden is a little strip, which is all that was promised.
    pen.bed(left + 0.46, 1.64, 0.84, 0.2, x + i);
  }
}

/** A block of flats, with a garden on its roof. */
function drawFlats(pen: Pen, x: number, y: number): void {
  pen.pavement(3, 3);
  const [bright, dim] = roofAt(x, y, 330);
  const rise = 0.5;
  pen.box(0.16 + rise * SHADOW.x * 0.4, 0.2, 2.6, 2.7, 0.08, PALETTE.shadow);
  pen.box(0.16, 0.5, 2.6, 2.2, 0.06, INK.wall);
  for (const [row, top] of [2.28, 2.5].entries()) {
    for (let i = 0; i < 6; i++) {
      pen.box(0.3 + i * 0.4, top, 0.24, 0.13, 0.02, windowAt(x * 6 + i, y, 340 + row));
    }
  }
  pen.box(0.16, 0.14, 2.6, 2.04, 0.06, dim);
  pen.box(0.26, 0.24, 2.4, 1.84, 0.05, bright);
  if (chance(x, y, 331) < 0.5) {
    // Beds round the hut of the stairs.
    for (const top of [0.36, 1.66]) pen.bed(0.4, top, 2.12, 0.28, x + top);
    pen.box(1.14, 0.86, 0.74, 0.62, 0.04, PALETTE.shadow);
    pen.box(1.06, 0.82, 0.74, 0.56, 0.04, dim);
    pen.box(0.46, 0.92, 0.3, 0.42, 0.03, INK.vent);
  } else {
    for (const top of [0.4, 0.84, 1.28]) pen.bed(0.4, top, 1.3, 0.26, y + top);
    pen.disc(2.2, 0.76, 0.32, PALETTE.shadow);
    pen.disc(2.16, 0.7, 0.32, INK.vent);
    pen.disc(2.13, 0.66, 0.22, bright);
    for (const top of [1.3, 1.56]) pen.box(1.94, top, 0.52, 0.17, 0.02, INK.dark);
  }
}

/** A long glasshouse with a ridge, and rows of plants that show through the glass. */
function drawGlasshouse(pen: Pen, x: number, y: number): void {
  pen.pavement(3, 2);
  pen.box(0.3, 0.3, 2.62, 1.58, 0.06, PALETTE.shadow);
  pen.box(0.14, 0.4, 2.66, 1.4, 0.06, INK.frameSide);
  pen.box(0.14, 0.14, 2.66, 1.44, 0.06, INK.frame);
  pen.box(0.2, 0.2, 2.54, 0.66, 0.02, INK.glassLight);
  pen.box(0.2, 0.86, 2.54, 0.66, 0.02, INK.glass);
  for (const [row, middle] of [0.53, 1.19].entries()) {
    for (let i = 0; i < 6; i++) {
      pen.shrub(0.42 + i * 0.42, middle, 0.17, chance(x + row, y + i, 350) < 0.4);
    }
  }
  pen.box(0.2, 0.26, 2.54, 0.14, 0, INK.shine);
  for (let i = 1; i < 6; i++)
    pen.line(INK.frame, 0.05, 0.2 + i * 0.423, 0.2, 0.2 + i * 0.423, 1.52);
  pen.line(INK.frame, 0.09, 0.14, 0.86, 2.8, 0.86);
  // The machine that keeps it warm.
  if (chance(x, y, 351) < 0.5) pen.box(2.36, 1.44, 0.34, 0.3, 0.03, INK.vent);
}

/** A round glasshouse with a tree in the middle and shrubs round it. */
function drawGlassDome(pen: Pen, x: number, y: number): void {
  pen.pavement(3, 3);
  const [cx, cy, radius] = [1.48, 1.4, 1.26];
  pen.disc(cx + 0.14, cy + 0.2, radius, PALETTE.shadow);
  pen.disc(cx, cy + 0.14, radius, INK.frameSide);
  pen.disc(cx, cy, radius, INK.frame);
  pen.disc(cx, cy, radius - 0.1, INK.glass);
  const turn = chance(x, y, 360);
  for (let i = 0; i < 9; i++) {
    const angle = ((i + turn) / 9) * Math.PI * 2;
    const [sx, sy] = [cx + Math.cos(angle) * 0.86, cy + Math.sin(angle) * 0.86];
    pen.shrub(sx, sy, 0.19, chance(x + i, y, 361) < 0.4);
  }
  pen.shrub(cx, cy, 0.5, chance(x, y, 362) < 0.4);
  pen.disc(cx - 0.42, cy - 0.46, 0.4, INK.shine);
  for (let i = 0; i < 4; i++) {
    const angle = ((i + 0.5) / 4) * Math.PI;
    const [dx, dy] = [Math.cos(angle) * (radius - 0.1), Math.sin(angle) * (radius - 0.1)];
    pen.line(INK.frame, 0.05, cx - dx, cy - dy, cx + dx, cy + dy);
  }
  pen.disc(cx, cy, 0.13, INK.frame);
}
