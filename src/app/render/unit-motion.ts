import type { Unit } from '../../game/units/unit';

/**
 * How little a unit may go in a tick and still count as standing, in tiles. Units that stand
 * close together are nudged now and then by less than one sees. Every unit walks or drives at
 * least ten times as far.
 */
const NUDGE = 0.005;

interface Way {
  /** How far the unit had gone after the last tick, in tiles. */
  distance: number;
  /** How far it went in the last tick. Negative if it went backwards. */
  step: number;
  /** The last `record` that saw the unit. */
  seen: number;
}

/**
 * How far each unit has gone, which its legs, tracks and wheels follow (D-9.15). It is only
 * shown and no part of the mission, so it is kept here, like the shots. Nothing changes
 * between ticks, so a pause stops the animations.
 */
export class UnitMotion {
  private readonly ways = new Map<number, Way>();
  private records = 0;

  /** Call after every tick, because a unit only holds its position of the tick before. */
  record(units: readonly Unit[]): void {
    const { ways } = this;
    const seen = ++this.records;
    for (const unit of units) {
      const dx = unit.x - unit.prevX;
      const dy = unit.y - unit.prevY;
      const length = Math.hypot(dx, dy);
      const ahead = dx * Math.cos(unit.hullAngle) + dy * Math.sin(unit.hullAngle);
      // Sideways, or as good as that, counts as forward.
      const step = ahead < -1e-9 ? -length : length;
      const way = ways.get(unit.id);
      if (way) {
        way.distance += step;
        way.step = step;
        way.seen = seen;
      } else {
        ways.set(unit.id, { distance: step, step, seen });
      }
    }
    if (ways.size === units.length) return;
    for (const [id, way] of ways) if (way.seen !== seen) ways.delete(id);
  }

  /** How far a unit has gone, in tiles, `alpha` of the way from the last tick to the next one. */
  distance(id: number, alpha: number): number {
    const way = this.ways.get(id);
    // As with positions, a frame shows the way from the tick before to the last one.
    return way ? way.distance - way.step * (1 - alpha) : 0;
  }

  /** Whether a unit moved in the last tick, by more than a nudge that nobody sees. */
  moved(id: number): boolean {
    return Math.abs(this.ways.get(id)?.step ?? 0) > NUDGE;
  }
}
