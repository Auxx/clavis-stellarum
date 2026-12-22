import { signal } from '@angular/core';
import type { Faction } from '../../game/faction';
import { type Camera, type Point, screenToWorld } from '../render/camera';

/**
 * How far a tap may be from the middle of a small target, in CSS pixels
 * (AC-CTL-001.8). Every target is then at least 44 across, like a button.
 */
const TAP_REACH_PX = 22;

/**
 * What the rules need to know about a unit or building. The position is that of its
 * middle and the size is the space it takes up, both in tiles.
 */
export interface Selectable {
  kind: 'unit' | 'building';
  id: number;
  type: string;
  faction: Faction;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The player's unit or building that a tap at a screen position selects: the one
 * under it, or else the nearest within reach (AC-CTL-001.1, 001.8). Nothing if
 * something of an enemy is closer, because the tap is meant for that. So pass
 * everything the player can see, and nothing that is hidden from them.
 */
export function pickAt<T extends Selectable>(
  targets: Iterable<T>,
  player: Faction,
  camera: Camera,
  screen: Point,
): T | undefined {
  const point = screenToWorld(camera, screen);
  let best: T | undefined;
  let bestIsUnder = false;
  let bestDistance = TAP_REACH_PX / camera.zoom;
  for (const target of targets) {
    const dx = Math.abs(target.x - point.x);
    const dy = Math.abs(target.y - point.y);
    const distance = Math.hypot(dx, dy);
    const isUnder = dx <= target.width / 2 && dy <= target.height / 2;
    // What is under the point goes before anything that is only near it.
    if (isUnder === bestIsUnder ? distance <= bestDistance : isUnder) {
      best = target;
      bestIsUnder = isUnder;
      bestDistance = distance;
    }
  }
  return best?.faction === player ? best : undefined;
}

/**
 * The player's units whose middle is inside a box between two opposite corners on
 * the screen, in any order. Never buildings (AC-CTL-001.2, 001.4).
 */
export function boxSelect<T extends Selectable>(
  targets: readonly T[],
  player: Faction,
  camera: Camera,
  from: Point,
  to: Point,
): T[] {
  const a = screenToWorld(camera, from);
  const b = screenToWorld(camera, to);
  const [left, right] = a.x < b.x ? [a.x, b.x] : [b.x, a.x];
  const [top, bottom] = a.y < b.y ? [a.y, b.y] : [b.y, a.y];
  return targets.filter(
    ({ kind, faction, x, y }) =>
      kind === 'unit' && faction === player && x >= left && x <= right && y >= top && y <= bottom,
  );
}

/**
 * All the player's units of the tapped unit's type that are at least partly on the
 * screen (AC-CTL-001.5), and the tapped one itself, which a tap near the edge can
 * reach just outside. Nothing if a building was tapped.
 */
export function selectSameType<T extends Selectable>(
  targets: readonly T[],
  player: Faction,
  camera: Camera,
  tapped: T,
): T[] {
  const { centre, zoom, viewport } = camera;
  const halfWidth = viewport.width / 2 / zoom;
  const halfHeight = viewport.height / 2 / zoom;
  return targets.filter(
    (target) =>
      target.kind === 'unit' &&
      target.faction === player &&
      target.type === tapped.type &&
      (target.id === tapped.id ||
        (Math.abs(target.x - centre.x) < halfWidth + target.width / 2 &&
          Math.abs(target.y - centre.y) < halfHeight + target.height / 2)),
  );
}

/**
 * The ids of the selected units. It belongs to the interface and isn't part of the
 * mission state.
 */
export class Selection {
  private readonly current = signal<ReadonlySet<number>>(new Set());
  readonly ids = this.current.asReadonly();

  /** Selects these and deselects everything else. */
  replace(units: readonly { id: number }[]): void {
    this.current.set(new Set(units.map(({ id }) => id)));
  }

  clear(): void {
    this.replace([]);
  }

  /**
   * Deselects units that are no longer among `existing`. Cheap enough for every
   * frame, and only changes the signal if something is dropped.
   */
  dropMissing(existing: readonly { id: number }[]): void {
    const ids = this.current();
    if (ids.size === 0) return;
    let found = 0;
    for (const { id } of existing) if (ids.has(id)) found++;
    if (found < ids.size) this.replace(existing.filter(({ id }) => ids.has(id)));
  }
}
