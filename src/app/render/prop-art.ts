import type { MapProp, MapPropKind } from '../../game/map/map-data';
import type { Point, TileRange } from './camera';
import { PRINT_LENGTH, PRINT_WIDTH, TYRE_OPACITY, TYRE_SPACING } from './ground-marks';
import { FACTION_SHADES, PALETTE, UNIT_INK } from './palette';

/**
 * What lies about on the ground, from the tutorial prototype (`prototypes/tutorial/art.js`). It
 * never moves, so it is drawn with the terrain, and fog covers it like the terrain.
 */

type Context = CanvasRenderingContext2D;

/** How many units of the art set are one tile. */
const ART_UNITS = 24;

/** How far the drawing of a prop can reach from its middle, in tiles. */
export const PROP_REACH = 1.5;

/** How far the wheels of the rover are from its middle, in the art set's units. */
const ROVER_SIDE = 7.7;
/** Its tyre marks have to be seen from afar, so they are a little stronger than those of units. */
const TRACK_OPACITY = TYRE_OPACITY * 1.5;
/** How many straight parts each bend of a track has. */
const BEND_STEPS = 24;

const [LIGHT_BLUE, BLUE, DARK_BLUE] = FACTION_SHADES.blue;

/** Fills shapes in the art set's units. */
class Pen {
  constructor(private readonly context: Context) {}

  box(
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number | number[],
    ink: string,
  ): void {
    const { context } = this;
    context.fillStyle = ink;
    context.beginPath();
    context.roundRect(x, y, width, height, radius);
    context.fill();
  }

  disc(x: number, y: number, radius: number, ink: string): void {
    const { context } = this;
    context.fillStyle = ink;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  line(ink: string, width: number, ...corners: [x: number, y: number][]): void {
    const { context } = this;
    context.strokeStyle = ink;
    context.lineWidth = width;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    corners.forEach(([x, y], i) => (i === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
    context.stroke();
  }

  /** Draws something turned by an angle, with its middle at a place. */
  at(x: number, y: number, angle: number, draw: () => void): void {
    const { context } = this;
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    draw();
    context.restore();
  }
}

const PROPS: Record<MapPropKind, (pen: Pen, angle: number) => void> = {
  beacon: drawBeacon,
  rover: drawRover,
  surveyTeam: drawSurveyTeam,
  pickupPoint: drawPickupPoint,
};

/** Draws a prop in map coordinates. */
export function drawProp(context: Context, { kind, x, y, angle }: MapProp): void {
  context.save();
  context.translate(x, y);
  context.scale(1 / ART_UNITS, 1 / ART_UNITS);
  PROPS[kind](new Pen(context), angle);
  context.restore();
}

/** A lamp on three legs. */
function drawBeacon(pen: Pen): void {
  const legs = [0, 1, 2].map((leg) => (leg * Math.PI * 2) / 3 + 0.5);
  for (const angle of legs) {
    pen.line(PALETTE.shadow, 1.8, [1.4, 2], [1.4 + Math.cos(angle) * 11, 2 + Math.sin(angle) * 11]);
  }
  for (const angle of legs) {
    pen.line(UNIT_INK.stone, 1.8, [0, 0], [Math.cos(angle) * 11, Math.sin(angle) * 11]);
  }
  pen.disc(0, 0, 5, UNIT_INK.light);
  pen.disc(0, 0, 3.2, BLUE);
  pen.disc(-0.7, -0.7, 1.7, LIGHT_BLUE);
}

/** The team's vehicle, with both doors open. */
function drawRover(pen: Pen, angle: number): void {
  pen.at(2, 2.8, angle, () => pen.box(-14, -8.6, 28, 17.2, 3, PALETTE.shadow));
  pen.at(0, 0, angle, () => {
    for (const x of [-13, -3.4, 6.4]) {
      for (const y of [-9.4, 6]) pen.box(x, y, 7, 3.4, 1.3, UNIT_INK.track);
    }
    pen.box(-13, -6.6, 26, 13.2, 3, PALETTE.wreckLight);
    pen.box(-12, -5.4, 13, 10.8, 1.6, UNIT_INK.pale);
    pen.box(-12, -1.4, 13, 2.8, 0, BLUE);
    pen.box(6.6, -5, 3.4, 10, 1.2, PALETTE.iceEdge);
    for (const y of [-11.6, 6.6]) pen.box(2, y, 6, 5, 1, UNIT_INK.tread);
    pen.disc(-9, 3, 1.4, UNIT_INK.dark);
  });
}

/** Where each of the four sits, in a row, and which way they face. */
const SEATS = [
  [-15, -1, 1.5],
  [-5.5, 1, 1.75],
  [4, -0.5, 1.4],
  [12.5, 1.5, 1.9],
] as const;

/** Four people who sit in the shade with their legs stretched out, and the recorder beside them. */
function drawSurveyTeam(pen: Pen): void {
  for (const [x, y, angle] of SEATS) {
    pen.at(x, y, angle, () => {
      for (const side of [-2.6, 0.7]) pen.box(0, side, 7.5, 1.9, 0.9, UNIT_INK.dark);
      pen.box(-2.2, -4, 4.4, 8, 2, DARK_BLUE);
      pen.box(-2.4, -3.8, 3.4, 7.6, 1.7, UNIT_INK.pale);
      pen.disc(0, 0, 2.6, DARK_BLUE);
      pen.disc(-0.3, 0, 2, LIGHT_BLUE);
    });
  }
  // Its lamp is still on.
  pen.box(18.4, 3.6, 5.4, 4, 0.8, UNIT_INK.dark);
  pen.box(18, 3, 5.4, 4, 0.8, UNIT_INK.amber);
  pen.disc(21.8, 5, 0.9, UNIT_INK.light);
}

/** A ring with four corners, painted on the ground, where a vehicle can land. */
function drawPickupPoint(pen: Pen): void {
  const size = 27;
  const arm = 9;
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      pen.line(
        PALETTE.groundPaint,
        2.4,
        [x * (size - arm), y * size],
        [x * size, y * size],
        [x * size, y * (size - arm)],
      );
    }
  }
  const dashes = 8;
  for (let i = 0; i < dashes; i++) {
    const from = (i / dashes) * Math.PI * 2;
    const corners = Array.from({ length: 6 }, (_, step): [number, number] => {
      const angle = from + (step / 5) * ((Math.PI * 2) / dashes) * 0.6;
      return [Math.cos(angle) * 17, Math.sin(angle) * 17];
    });
    pen.line(PALETTE.groundPaint, 2.4, ...corners);
  }
  pen.disc(0, 0, 3, BLUE);
}

/** A place along a track and the direction there. */
export interface Print extends Point {
  angle: number;
}

/** The places of the prints along a track, evenly spaced. It bends towards its points. */
export function printsAlong(track: readonly Point[]): Print[] {
  const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const [first] = track;
  const last = track.at(-1);
  if (!first || !last) return [];
  // Straight parts that follow the curve: from middle to middle, with each point as the bend.
  const line: Point[] = [first];
  track.slice(1, -1).forEach((bend, i) => {
    const from = middle(track[i] as Point, bend);
    const to = middle(bend, track[i + 2] as Point);
    for (let step = 0; step <= BEND_STEPS; step++) {
      const t = step / BEND_STEPS;
      const a = { x: from.x + (bend.x - from.x) * t, y: from.y + (bend.y - from.y) * t };
      const b = { x: bend.x + (to.x - bend.x) * t, y: bend.y + (to.y - bend.y) * t };
      line.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  });
  line.push(last);

  const prints: Print[] = [];
  /** How far it still is to the next print. */
  let left = 0;
  line.slice(1).forEach((to, i) => {
    const from = line[i] as Point;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    for (; left < length; left += TYRE_SPACING) {
      const share = left / length;
      prints.push({
        x: from.x + (to.x - from.x) * share,
        y: from.y + (to.y - from.y) * share,
        angle,
      });
    }
    left -= length;
  });
  return prints;
}

/**
 * Draws old tyre marks where they are in a range of tiles or reach into it, in map coordinates.
 * They look like those of units, but don't fade, because they are a part of the ground.
 */
export function drawTracks(
  context: Context,
  tracks: readonly (readonly Point[])[],
  { minX, minY, maxX, maxY }: TileRange,
): void {
  if (tracks.length === 0) return;
  context.save();
  context.globalAlpha = TRACK_OPACITY;
  context.fillStyle = PALETTE.tyreMark;
  const side = ROVER_SIDE / ART_UNITS;
  const width = PRINT_WIDTH / ART_UNITS;
  const length = PRINT_LENGTH / ART_UNITS;
  for (const { x, y, angle } of tracks.flatMap(printsAlong)) {
    if (x < minX - 1 || x > maxX + 2 || y < minY - 1 || y > maxY + 2) continue;
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.fillRect(-length / 2, side - width / 2, length, width);
    context.fillRect(-length / 2, -side - width / 2, length, width);
    context.restore();
  }
  context.restore();
}
