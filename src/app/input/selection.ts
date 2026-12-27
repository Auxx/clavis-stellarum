import { signal } from '@angular/core';
import { type Building, footprintOf, middleOf } from '../../game/buildings/building';
import type { Faction, Side } from '../../game/faction';
import { type Camera, type Point, screenToWorld } from '../render/camera';

/**
 * How far a tap may be from the middle of a small target, in CSS pixels
 * (AC-CTL-001.8). Every target is then at least 44 across, like a button.
 */
const TAP_REACH_PX = 22;

/**
 * How far a tap may be from the edge of a building, in CSS pixels (D-13.15). Short,
 * so that units can still be sent to the ground beside it.
 */
const BUILDING_EDGE_REACH_PX = 8;

/**
 * What the rules need to know about a unit or building. The position is that of its
 * middle and the size is the space it takes up, both in tiles.
 */
export interface Selectable {
  kind: 'unit' | 'building';
  id: number;
  type: string;
  faction: Side;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A building as the rules see it. */
export function buildingTarget(
  building: Pick<Building, 'id' | 'type' | 'faction' | 'x' | 'y'>,
): Selectable {
  const { width, height } = footprintOf(building);
  const { id, type, faction } = building;
  return { kind: 'building', id, type, faction, ...middleOf(building), width, height };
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
  const closest = closestAt(targets, camera, screen);
  return closest?.faction === player ? closest : undefined;
}

/**
 * What a tap at a screen position is meant for, of whichever side: what is under it,
 * or else the nearest within reach. Nothing if there is nothing there.
 */
export function closestAt<T extends Selectable>(
  targets: Iterable<T>,
  camera: Camera,
  screen: Point,
): T | undefined {
  const point = screenToWorld(camera, screen);
  let best: T | undefined;
  let bestIsUnder = false;
  let bestDistance = Infinity;
  for (const target of targets) {
    const dx = Math.abs(target.x - point.x);
    const dy = Math.abs(target.y - point.y);
    const toMiddle = Math.hypot(dx, dy);
    const toEdge = Math.hypot(
      Math.max(dx - target.width / 2, 0),
      Math.max(dy - target.height / 2, 0),
    );
    const isUnder = toEdge === 0;
    const isInReach =
      toMiddle * camera.zoom <= TAP_REACH_PX ||
      (target.kind === 'building' && toEdge * camera.zoom <= BUILDING_EDGE_REACH_PX);
    if (!isUnder && !isInReach) continue;
    // Among those only near the point, a large one mustn't seem farther than a small one.
    const distance = isUnder ? toMiddle : toEdge;
    // What is under the point goes before anything that is only near it.
    if (isUnder === bestIsUnder ? distance <= bestDistance : isUnder) {
      best = target;
      bestIsUnder = isUnder;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Whether a tap may select something of an enemy: only a broadcast tower or a gene clinic, to see
 * how far it helps (AC-BLD-007.2, 009.5).
 */
export function isSelectableOfEnemy({ kind, type }: Pick<Selectable, 'kind' | 'type'>): boolean {
  return kind === 'building' && (type === 'broadcastTower' || type === 'geneClinic');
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
 * The ids of the selected units, or of the selected building, which may be a broadcast tower or a
 * gene clinic of an enemy. It belongs to the interface and isn't part of the mission state.
 */
export class Selection {
  private readonly current = signal<ReadonlySet<number>>(new Set());
  readonly ids = this.current.asReadonly();

  /** Selects these and deselects everything else. */
  replace(selected: readonly { id: number }[]): void {
    this.current.set(new Set(selected.map(({ id }) => id)));
  }

  clear(): void {
    this.replace([]);
  }

  /**
   * Deselects what is no longer in any of the lists. Cheap enough for every
   * frame, and only changes the signal if something is dropped.
   */
  dropMissing(...existing: (readonly { id: number }[])[]): void {
    const ids = this.current();
    if (ids.size === 0) return;
    let found = 0;
    for (const list of existing) {
      for (const { id } of list) if (ids.has(id)) found++;
    }
    if (found < ids.size) this.replace(existing.flat().filter(({ id }) => ids.has(id)));
  }
}
