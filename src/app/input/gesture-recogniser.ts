import type { Point } from '../render/camera';
import { type PointerInput, PointerTracker, type TrackedPointer } from './pointer-tracker';

/** What the player means by a gesture. Positions and distances are in CSS pixels. */
export type Intent =
  /** Move the map along with the pointer, by this much. */
  | { type: 'pan'; dx: number; dy: number }
  /** Multiply the zoom, keeping what is under the point where it is. */
  | { type: 'zoom'; factor: number; x: number; y: number };

/** What a `WheelEvent` says, as plain data. */
export interface WheelInput extends Point {
  deltaY: number;
  /** What `deltaY` counts: 0 is pixels, 1 lines and 2 pages. */
  deltaMode: number;
  ctrlKey: boolean;
}

const MIDDLE_BUTTON = 1;

/**
 * Fingers closer together than this, in CSS pixels, count as this far apart. The
 * distance is divided by, so it must never be 0.
 */
const MIN_FINGER_DISTANCE = 10;

/** Pixels in a line and in a page of wheel movement. A notch is 3 lines or 100 pixels. */
const WHEEL_UNITS = [1, 100 / 3, 300];
/** How much a pixel of wheel movement zooms. A notch is about 1.2 times. */
const WHEEL_ZOOM = 0.002;
/** Browsers report a touchpad pinch as Ctrl + wheel, 100 pixels for 2.7 times. */
const PINCH_ZOOM = 0.01;
/** The most one Ctrl + wheel event zooms, because it may come from a real wheel. */
const MAX_PINCH_STEP = 0.25;

/** Turns pointer and wheel events into intents. Knows nothing of the camera. */
export class GestureRecogniser {
  private readonly tracker = new PointerTracker();

  pointer(event: PointerInput): Intent[] {
    const pointer = this.tracker.handle(event);
    if (!pointer || event.kind !== 'move') return [];
    if (pointer.pointerType === 'mouse') {
      return pointer.button === MIDDLE_BUTTON ? [panBy(pointer)] : [];
    }
    // Two fingers make a gesture. More are left out until one of the two lifts.
    const [first, second] = [...this.tracker.active].filter((p) => p.pointerType !== 'mouse');
    if (!first || !second) return [panBy(pointer)];
    if (pointer === first) return pinch(pointer, second);
    if (pointer === second) return pinch(pointer, first);
    return [];
  }

  wheel({ x, y, deltaY, deltaMode, ctrlKey }: WheelInput): Intent[] {
    if (deltaY === 0) return [];
    const pixels = deltaY * (WHEEL_UNITS[deltaMode] ?? 1);
    const step = ctrlKey
      ? Math.min(Math.max(pixels * PINCH_ZOOM, -MAX_PINCH_STEP), MAX_PINCH_STEP)
      : pixels * WHEEL_ZOOM;
    return [{ type: 'zoom', factor: Math.exp(-step), x, y }];
  }
}

function panBy({ x, y, previous }: TrackedPointer): Intent {
  return { type: 'pan', dx: x - previous.x, dy: y - previous.y };
}

/** One finger of a pinch has moved, while the other stayed where it was. */
function pinch(moved: TrackedPointer, other: Point): Intent[] {
  const { previous } = moved;
  return [
    // The point between the fingers moves half as far as the finger does.
    { type: 'pan', dx: (moved.x - previous.x) / 2, dy: (moved.y - previous.y) / 2 },
    {
      type: 'zoom',
      factor: fingerDistance(moved, other) / fingerDistance(previous, other),
      x: (moved.x + other.x) / 2,
      y: (moved.y + other.y) / 2,
    },
  ];
}

function fingerDistance(a: Point, b: Point): number {
  return Math.max(Math.hypot(a.x - b.x, a.y - b.y), MIN_FINGER_DISTANCE);
}
