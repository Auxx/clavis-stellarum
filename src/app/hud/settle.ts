/**
 * How long what has just appeared where something was pressed ignores presses, in milliseconds. A
 * bit longer than a double tap, whose second press would otherwise land on it.
 */
export const SETTLE_MS = 400;

/**
 * Whether this press is the second of a double one on what appeared at `shownMs`, by the clock of
 * `performance.now()`. Only a press with a pointer can be one. It is prevented, so that it isn't
 * heard either.
 */
export function pressedTooSoon(event: Event, shownMs: number): boolean {
  const { pointerType } = event as PointerEvent;
  if (!pointerType || performance.now() - shownMs >= SETTLE_MS) return false;
  event.preventDefault();
  return true;
}
