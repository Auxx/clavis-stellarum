import type { Camera } from './camera';
import { INTERFACE_INK } from './palette';

/** What an order does with its target, which decides the shape of the mark. */
export type TargetMarkKind = 'move' | 'attack' | 'hijack';

/** Shows for a moment where an order goes (AC-CTL-002.3). The position is in tiles. */
export interface TargetMark {
  readonly kind: TargetMarkKind;
  readonly x: number;
  readonly y: number;
  /** Real time since the first frame that showed it. */
  readonly ageMs: number;
}

/** How long a mark takes to fade away. */
const MARK_MS = 500;

/**
 * The marks to draw. They belong to the interface and not to the mission, so they run
 * on real time and also fade while the mission is paused.
 */
export class TargetMarks {
  private readonly marks: { kind: TargetMarkKind; x: number; y: number; ageMs: number }[] = [];
  /** Marks added since the last frame. Their time hasn't started, however slow that was. */
  private fresh = 0;

  /** Always the same list, so that a frame can hold on to it. */
  readonly current: readonly TargetMark[] = this.marks;

  add(kind: TargetMarkKind, x: number, y: number): void {
    this.marks.push({ kind, x, y, ageMs: 0 });
    this.fresh++;
  }

  /** Call once per frame, before drawing, with the time since the frame before. */
  update(elapsedMs: number): void {
    const { marks } = this;
    if (marks.length === 0) return;
    const shown = marks.length - this.fresh;
    this.fresh = 0;
    let gone = 0;
    marks.forEach((mark, i) => {
      if (i >= shown) return;
      mark.ageMs += elapsedMs;
      if (mark.ageMs >= MARK_MS) gone++;
    });
    // Marks are in the order they were added, so the oldest come first.
    if (gone > 0) marks.splice(0, gone);
  }
}

/** Sizes in CSS pixels, so that a mark is as easy to see at every zoom. */
const RING_RADIUS = 11;
const DOT_RADIUS = 2.5;
const ARROW_TIP = 6;
const ARROW_END = 15;
const ARROW_HALF_WIDTH = 5;
const BRACKET = 12;
const BRACKET_ARM = 7;

/** Draws the marks. Leaves the transform and the opacity changed. */
export function drawTargetMarks(
  context: CanvasRenderingContext2D,
  marks: readonly TargetMark[],
  { centre, zoom, viewport }: Camera,
  pixelRatio: number,
): void {
  for (const { kind, x, y, ageMs } of marks) {
    const screenX = (x - centre.x) * zoom + viewport.width / 2;
    const screenY = (y - centre.y) * zoom + viewport.height / 2;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, screenX * pixelRatio, screenY * pixelRatio);
    context.globalAlpha = Math.max(0, 1 - ageMs / MARK_MS);
    if (kind === 'move') drawMoveMark(context);
    else if (kind === 'attack') drawAttackMark(context);
    else drawHijackMark(context);
  }
}

/** A ring with a dot in it. */
function drawMoveMark(context: CanvasRenderingContext2D): void {
  context.beginPath();
  context.arc(0, 0, RING_RADIUS, 0, Math.PI * 2);
  outline(context, INTERFACE_INK.move);
  context.beginPath();
  context.arc(0, 0, DOT_RADIUS, 0, Math.PI * 2);
  context.fillStyle = INTERFACE_INK.move;
  context.fill();
}

/** The four corners of a square round a dot, as if to take hold of what is in it. */
function drawHijackMark(context: CanvasRenderingContext2D): void {
  context.beginPath();
  for (const [dx, dy] of CORNERS) {
    context.moveTo(dx * (BRACKET - BRACKET_ARM), dy * BRACKET);
    context.lineTo(dx * BRACKET, dy * BRACKET);
    context.lineTo(dx * BRACKET, dy * (BRACKET - BRACKET_ARM));
  }
  outline(context, INTERFACE_INK.move);
  context.beginPath();
  context.arc(0, 0, DOT_RADIUS, 0, Math.PI * 2);
  context.fillStyle = INTERFACE_INK.move;
  context.fill();
}

const CORNERS = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
] as const;

/** Four arrows that point at the target. */
function drawAttackMark(context: CanvasRenderingContext2D): void {
  context.beginPath();
  for (const [dx, dy] of ARROW_SIDES) {
    context.moveTo(dx * ARROW_TIP, dy * ARROW_TIP);
    context.lineTo(dx * ARROW_END - dy * ARROW_HALF_WIDTH, dy * ARROW_END + dx * ARROW_HALF_WIDTH);
    context.lineTo(dx * ARROW_END + dy * ARROW_HALF_WIDTH, dy * ARROW_END - dx * ARROW_HALF_WIDTH);
    context.closePath();
  }
  outline(context, INTERFACE_INK.attack);
  context.fillStyle = INTERFACE_INK.attack;
  context.fill();
}

const ARROW_SIDES = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

/** Strokes the path over a wider dark line, so that it shows on light and dark ground. */
function outline(context: CanvasRenderingContext2D, colour: string): void {
  context.strokeStyle = INTERFACE_INK.under;
  context.lineWidth = 5;
  context.stroke();
  context.strokeStyle = colour;
  context.lineWidth = 2.5;
  context.stroke();
}
