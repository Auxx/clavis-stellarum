import type { Point } from '../render/camera';
import { type PointerInput, PointerTracker, type TrackedPointer } from './pointer-tracker';

/**
 * What the player means by a gesture. Positions and distances are in CSS pixels.
 * A tap or a box starts where the pointer went down, not where it was recognised.
 */
export type Intent =
  /** Move the map along with the pointer, by this much. */
  | { type: 'pan'; dx: number; dy: number }
  /** Multiply the zoom, keeping what is under the point where it is. */
  | { type: 'zoom'; factor: number; x: number; y: number }
  /** A tap or a left click. Orders by touch are taps too, but not by mouse. */
  | { type: 'tap'; x: number; y: number; pointerType: string }
  /** Comes instead of the second tap. The first was already reported as a tap. */
  | { type: 'doubleTap'; x: number; y: number; pointerType: string }
  /** A right click. */
  | { type: 'order'; x: number; y: number }
  /** A box is being drawn between these corners. Comes again whenever it changes. */
  | { type: 'box'; from: Point; to: Point }
  /** The box is finished. */
  | { type: 'boxEnd'; from: Point; to: Point }
  /** The box is gone, and selects nothing. */
  | { type: 'boxCancel' }
  /** A finger went down on something that it drags instead of the map. */
  | { type: 'grab'; x: number; y: number }
  /** What was grabbed is dragged to here. */
  | { type: 'drag'; x: number; y: number }
  /** It was let go of, wherever it was dragged to last. */
  | { type: 'drop' };

/** What tells gestures apart. Distances are in CSS pixels. */
export const GESTURE_LIMITS = {
  /** A tap or click stays this close to its start. A finger past it is dragging. */
  tapPx: 10,
  /** A mouse past this shows a box, which is still a click if it stays within `tapPx`. */
  mouseBoxPx: 4,
  /** A finger held still for this long starts a box. */
  longPressMs: 500,
  /** The most time between the end of one tap and the start of the next. */
  doubleTapMs: 300,
  /** The most distance between two taps. */
  doubleTapPx: 20,
};

/** What a `WheelEvent` says, as plain data. */
export interface WheelInput extends Point {
  deltaY: number;
  /** What `deltaY` counts: 0 is pixels, 1 lines and 2 pages. */
  deltaMode: number;
  ctrlKey: boolean;
}

const LEFT_BUTTON = 0;
const MIDDLE_BUTTON = 1;
const RIGHT_BUTTON = 2;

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

/** Two fingers, and where they were when their movement was last taken in. */
interface Pinch {
  first: TrackedPointer;
  second: TrackedPointer;
  firstFrom: Point;
  secondFrom: Point;
}

/** What one finger, or the left mouse button, is doing. */
interface Press {
  readonly pointer: TrackedPointer;
  /** `undecided` until it moves, is held for long enough or lifts. */
  mode: 'undecided' | 'pan' | 'box' | 'drag';
  /** Whether it has ever been too far from its start for a tap. */
  strayed: boolean;
  /** Whether it went down soon after a tap, in the same place. */
  readonly followsTap: boolean;
}

interface Tap extends Point {
  pointerType: string;
  timeMs: number;
}

/** Turns pointer and wheel events into intents. Knows nothing of the camera. */
export class GestureRecogniser {
  /**
   * Makes the next drag draw a box, without a long press. For the box selection
   * button (AC-CTL-001.3). Turns itself off once a box is finished.
   */
  boxNext = false;

  /** Whether a finger that goes down here drags something, instead of the map or a box. */
  grabs: ((point: Point) => boolean) | undefined;
  /** Turned off where a finger draws no box, so that a long press goes on to move the map. */
  boxes = true;

  private readonly tracker = new PointerTracker();
  private pinch: Pinch | undefined;
  /** Never there during a pinch. */
  private press: Press | undefined;
  /** The last tap, if nothing was pressed since. */
  private lastTap: Tap | undefined;

  pointer(event: PointerInput): Intent[] {
    const intents = event.kind !== 'move' && this.pinch ? this.pinched(this.pinch) : [];
    const pointer = this.tracker.handle(event);
    if (!pointer) return intents;
    switch (event.kind) {
      case 'down':
        intents.push(...this.down(pointer));
        break;
      case 'move':
        // Movement first: after a stall, a late event must not look like a long press.
        intents.push(...this.moved(pointer), ...this.held(event.timeMs));
        break;
      case 'up':
        // The finger may lift somewhere no move was reported.
        intents.push(...this.moved(pointer), ...this.held(event.timeMs));
        intents.push(...this.lifted(pointer, event.timeMs));
        break;
      case 'cancel':
        intents.push(...this.dropped(pointer));
        break;
    }
    return intents;
  }

  /**
   * What happened since the last call without an event: a long press, or two fingers
   * that moved. Call it once per frame, with the time on the clock of the events.
   *
   * Browsers report one finger at a time, so in between, fingers that move together
   * seem to spread and close, which changes the zoom when it is at a limit.
   */
  frame(timeMs: number): Intent[] {
    return this.pinch ? this.pinched(this.pinch) : this.held(timeMs);
  }

  wheel({ x, y, deltaY, deltaMode, ctrlKey }: WheelInput): Intent[] {
    if (deltaY === 0) return [];
    const pixels = deltaY * (WHEEL_UNITS[deltaMode] ?? 1);
    const step = ctrlKey
      ? Math.min(Math.max(pixels * PINCH_ZOOM, -MAX_PINCH_STEP), MAX_PINCH_STEP)
      : pixels * WHEEL_ZOOM;
    return [{ type: 'zoom', factor: Math.exp(-step), x, y }];
  }

  private down(pointer: TrackedPointer): Intent[] {
    const { lastTap } = this;
    this.lastTap = undefined;
    if (pointer.pointerType === 'mouse') {
      // Fingers that are already down go first.
      if (this.press || this.pinch) return [];
      if (pointer.button === RIGHT_BUTTON) return [{ type: 'order', x: pointer.x, y: pointer.y }];
      if (pointer.button === LEFT_BUTTON) this.press = pressOf(pointer, lastTap);
      return [];
    }
    const cancelled = this.endPress();
    this.pinch = this.findPinch();
    if (this.pinch) return cancelled;
    this.press = pressOf(pointer, lastTap);
    if (!this.grabs?.(pointer)) return cancelled;
    this.press.mode = 'drag';
    return [...cancelled, { type: 'grab', x: pointer.x, y: pointer.y }];
  }

  private moved(pointer: TrackedPointer): Intent[] {
    if (isAt(pointer, pointer.previous)) return [];
    if (pointer.pointerType === 'mouse' && pointer.button === MIDDLE_BUTTON) {
      return [panBy(pointer, pointer.previous)];
    }
    const { press } = this;
    if (press?.pointer !== pointer) return [];
    const moved = distance(pointer, pointer.start);
    if (moved > GESTURE_LIMITS.tapPx) press.strayed = true;
    switch (press.mode) {
      case 'pan':
        return [panBy(pointer, pointer.previous)];
      case 'box':
        return [{ type: 'box', ...boxOf(pointer) }];
      case 'drag':
        return [{ type: 'drag', x: pointer.x, y: pointer.y }];
      case 'undecided':
        if (pointer.pointerType === 'mouse') {
          return moved > GESTURE_LIMITS.mouseBoxPx ? [startBox(press)] : [];
        }
        if (!press.strayed) return [];
        if (this.boxNext && this.boxes) return [startBox(press)];
        press.mode = 'pan';
        // From the start, so that the map catches up with the finger.
        return [panBy(pointer, pointer.start)];
    }
  }

  private lifted(pointer: TrackedPointer, timeMs: number): Intent[] {
    const { press } = this;
    if (press?.pointer !== pointer || press.mode === 'pan' || press.mode === 'drag') {
      return this.dropped(pointer);
    }
    const { pointerType } = pointer;
    if (press.mode === 'box') {
      if (distance(pointer, pointer.start) > GESTURE_LIMITS.tapPx) {
        this.press = undefined;
        this.boxNext = false;
        return [{ type: 'boxEnd', ...boxOf(pointer) }];
      }
      // Too small for a box: the player gave up on it, or the mouse slipped in a click.
      if (press.strayed || pointerType !== 'mouse') return this.endPress();
    }
    const intents = this.endPress();
    const { x, y } = pointer.start;
    if (press.followsTap) return [...intents, { type: 'doubleTap', x, y, pointerType }];
    this.lastTap = { x, y, pointerType, timeMs };
    return [...intents, { type: 'tap', x, y, pointerType }];
  }

  /** Forgets a pointer that is no longer down, without a tap or a finished box. */
  private dropped(pointer: TrackedPointer): Intent[] {
    if (this.press?.pointer === pointer) return this.endPress();
    if (this.pinch && pointer.pointerType !== 'mouse') {
      this.pinch = this.findPinch();
      const [left] = this.fingers();
      // The finger that is left was moving the map, so it goes on at once.
      if (!this.pinch && left) this.press = { ...pressOf(left, undefined), mode: 'pan' };
    }
    return [];
  }

  /** Starts a box once a finger has been held still for long enough. */
  private held(timeMs: number): Intent[] {
    const { press } = this;
    if (!this.boxes || press?.mode !== 'undecided' || press.pointer.pointerType === 'mouse') {
      return [];
    }
    if (timeMs - press.pointer.start.timeMs < GESTURE_LIMITS.longPressMs) return [];
    return [startBox(press)];
  }

  private endPress(): Intent[] {
    const mode = this.press?.mode;
    this.press = undefined;
    if (mode === 'drag') return [{ type: 'drop' }];
    return mode === 'box' ? [{ type: 'boxCancel' }] : [];
  }

  private pinched({ first, second, firstFrom, secondFrom }: Pinch): Intent[] {
    if (isAt(first, firstFrom) && isAt(second, secondFrom)) return [];
    this.pinch = pinchFrom(first, second);
    const from = midpoint(firstFrom, secondFrom);
    const to = midpoint(first, second);
    const factor = fingerDistance(first, second) / fingerDistance(firstFrom, secondFrom);
    return [panBy(to, from), { type: 'zoom', factor, ...to }];
  }

  /** Two fingers make a pinch. More are left out until one of the two lifts. */
  private findPinch(): Pinch | undefined {
    const [first, second] = this.fingers();
    return first && second ? pinchFrom(first, second) : undefined;
  }

  private fingers(): TrackedPointer[] {
    return [...this.tracker.active].filter(({ pointerType }) => pointerType !== 'mouse');
  }
}

function panBy(to: Point, from: Point): Intent {
  return { type: 'pan', dx: to.x - from.x, dy: to.y - from.y };
}

function boxOf({ x, y, start }: TrackedPointer): { from: Point; to: Point } {
  return { from: { x: start.x, y: start.y }, to: { x, y } };
}

function pressOf(pointer: TrackedPointer, lastTap: Tap | undefined): Press {
  return {
    pointer,
    mode: 'undecided',
    strayed: false,
    followsTap: follows(pointer, lastTap),
  };
}

function startBox(press: Press): Intent {
  press.mode = 'box';
  return { type: 'box', ...boxOf(press.pointer) };
}

/** Whether a pointer went down soon enough and close enough to make a double tap. */
function follows({ pointerType, start }: TrackedPointer, tap: Tap | undefined): boolean {
  return (
    tap?.pointerType === pointerType &&
    start.timeMs - tap.timeMs <= GESTURE_LIMITS.doubleTapMs &&
    distance(start, tap) <= GESTURE_LIMITS.doubleTapPx
  );
}

function pinchFrom(first: TrackedPointer, second: TrackedPointer): Pinch {
  return {
    first,
    second,
    firstFrom: { x: first.x, y: first.y },
    secondFrom: { x: second.x, y: second.y },
  };
}

function isAt(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function fingerDistance(a: Point, b: Point): number {
  return Math.max(distance(a, b), MIN_FINGER_DISTANCE);
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
