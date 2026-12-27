import { secondsToTicks } from '../clock';
import type { Point, Unit } from './unit';

/** How a group stays together: how far apart its units may get, in tiles, and the longest wait, in seconds. */
export interface Togetherness {
  spread: number;
  patience: number;
}

/**
 * Has the first of a group on its way to a place wait for the last (AC-WLD-002.1, AC-WAR-004.2). Nobody waits
 * without a place, which is so once the group attacks.
 */
export function keepTogether(
  group: { waitedTicks: number },
  units: readonly Unit[],
  to: Point | null,
  { spread, patience }: Togetherness,
): void {
  for (const { travel } of units) if (travel) travel.paused = false;
  const isFar = (a: Unit, b: Unit) => Math.hypot(a.x - b.x, a.y - b.y) > spread;
  if (!to || !units.some((a) => units.some((b) => isFar(a, b)))) {
    group.waitedTicks = 0;
    return;
  }
  // One that is stuck mustn't hold the others up for ever.
  if (group.waitedTicks >= secondsToTicks(patience)) return;
  group.waitedTicks++;
  const left = units.map((unit) => wayLeft(unit, to));
  units.forEach((unit, i) => {
    if (!unit.travel) return;
    unit.travel.paused = units.some(
      (other, j) => (left[j] as number) > (left[i] as number) && isFar(unit, other),
    );
  });
}

/** How far a unit still has to go: along its path if it has one, or else in a straight line. */
function wayLeft(unit: Unit, to: Point): number {
  const { travel } = unit;
  if (!travel?.path) return Math.hypot(unit.x - to.x, unit.y - to.y);
  let left = 0;
  let from: Point = unit;
  for (let i = travel.next; i < travel.path.length; i++) {
    const point = travel.path[i] as Point;
    left += Math.hypot(from.x - point.x, from.y - point.y);
    from = point;
  }
  return left;
}
