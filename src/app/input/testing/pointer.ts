import type { PointerInput, PointerKind } from '../pointer-tracker';

/** A pointer event for a test. A finger, unless `extra` says otherwise. */
export function pointer(
  kind: PointerKind,
  id: number,
  x: number,
  y: number,
  extra: Partial<PointerInput> = {},
): PointerInput {
  return { kind, id, x, y, button: 0, pointerType: 'touch', timeMs: 0, ...extra };
}
