/** How fast held keys move the view, in CSS pixels per second. */
export const KEYBOARD_PAN_SPEED = 900;

/** A frame counts as at most this long, so that a slow one doesn't make the view leap. */
const MAX_FRAME_MS = 100;

/**
 * The direction of each key. Keys are named by their place on the keyboard
 * (`KeyboardEvent.code`), so WASD works on every layout.
 */
const DIRECTIONS: ReadonlyMap<string, readonly [x: number, y: number]> = new Map([
  ['ArrowLeft', [-1, 0]],
  ['ArrowRight', [1, 0]],
  ['ArrowUp', [0, -1]],
  ['ArrowDown', [0, 1]],
  ['KeyA', [-1, 0]],
  ['KeyD', [1, 0]],
  ['KeyW', [0, -1]],
  ['KeyS', [0, 1]],
]);

/** Moves the view while the arrow keys or WASD are held. */
export class KeyboardPan {
  private readonly held = new Set<string>();

  press(code: string): void {
    if (DIRECTIONS.has(code)) this.held.add(code);
  }

  release(code: string): void {
    this.held.delete(code);
  }

  releaseAll(): void {
    this.held.clear();
  }

  /** How far the view moves in this time, in CSS pixels, or nothing if it stands still. */
  distance(elapsedMs: number): { dx: number; dy: number } | undefined {
    if (this.held.size === 0) return undefined;
    let x = 0;
    let y = 0;
    for (const code of this.held) {
      const [keyX, keyY] = DIRECTIONS.get(code) ?? [0, 0];
      x += keyX;
      y += keyY;
    }
    // Both keys for one direction are no faster than one.
    x = Math.sign(x);
    y = Math.sign(y);
    if (x === 0 && y === 0) return undefined;
    const pixels = (KEYBOARD_PAN_SPEED * Math.min(elapsedMs, MAX_FRAME_MS)) / 1000;
    const perAxis = pixels / Math.hypot(x, y);
    return { dx: x * perAxis, dy: y * perAxis };
  }
}
