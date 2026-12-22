import type { Point } from '../render/camera';

export type PointerKind = 'down' | 'move' | 'up' | 'cancel';

/** What a `PointerEvent` says, as plain data, so that tests don't need a browser. */
export interface PointerInput extends Point {
  kind: PointerKind;
  /** A finger's own number. All buttons of a mouse share one. */
  id: number;
  /** The button that went down or up: 0 is left or a finger, 1 middle, 2 right. */
  button: number;
  /** `mouse`, `touch` or `pen`. */
  pointerType: string;
  timeMs: number;
}

/** A finger on the screen, or a mouse with a button held. */
export interface TrackedPointer extends Point {
  readonly id: number;
  readonly pointerType: string;
  readonly button: number;
  readonly start: Readonly<Point & { timeMs: number }>;
  /** Where it was one event ago. */
  readonly previous: Point;
}

/** Remembers the pointers that are down, and where they have been. */
export class PointerTracker {
  private readonly pointers = new Map<number, TrackedPointer>();

  /** The pointers that are down, in the order they went down. */
  get active(): Iterable<TrackedPointer> {
    return this.pointers.values();
  }

  /**
   * Takes in an event and returns the pointer it is about, which is no longer
   * active after `up` or `cancel`. Returns nothing for an event to ignore: of a
   * hovering mouse, or of a second mouse button while the first is held.
   */
  handle(event: PointerInput): TrackedPointer | undefined {
    const { kind, id, x, y } = event;
    const pointer = this.pointers.get(id);
    if (kind === 'down') {
      if (pointer) return undefined;
      const { pointerType, button, timeMs } = event;
      const start = { x, y, timeMs };
      const added = { id, pointerType, button, start, previous: { x, y }, x, y };
      this.pointers.set(id, added);
      return added;
    }
    if (!pointer || (kind === 'up' && event.button !== pointer.button)) return undefined;
    pointer.previous.x = pointer.x;
    pointer.previous.y = pointer.y;
    pointer.x = x;
    pointer.y = y;
    if (kind !== 'move') this.pointers.delete(id);
    return pointer;
  }
}
