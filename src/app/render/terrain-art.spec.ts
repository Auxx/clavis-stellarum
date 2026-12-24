import { MAP_OBJECT_KINDS, objectTiles, TileKind } from '../../game/map/map-data';
import type { Point } from './camera';
import { OBJECT_SHADES } from './terrain-art';

/** Points along the curve that is drawn for a loop, which bends towards each corner. */
function alongCurve(loop: readonly Point[]): Point[] {
  const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  return loop.flatMap((corner, i) => {
    const from = middle(loop.at(i - 1) as Point, corner);
    const to = middle(corner, loop[(i + 1) % loop.length] as Point);
    return Array.from({ length: 8 }, (_, step) => {
      const t = step / 8;
      return middleOf(middleOf(from, corner, t), middleOf(corner, to, t), t);
    });
  });
}

function middleOf(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function holds(loop: readonly Point[], { x, y }: Point): boolean {
  let inside = false;
  loop.forEach((a, i) => {
    const b = loop.at(i - 1) as Point;
    if (a.y > y !== b.y > y && x < a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x)) inside = !inside;
  });
  return inside;
}

describe('the shade of an object', () => {
  it.each(MAP_OBJECT_KINDS)('of the %s is drawn where its shelter is (AC-MAP-004.1)', (kind) => {
    const shade = alongCurve(OBJECT_SHADES[kind]);
    const tiles = objectTiles({ kind, x: 0, y: 0 });
    const kindAt = (x: number, y: number) => tiles.find((t) => t.x === x && t.y === y)?.kind;
    for (let y = -2; y < 6; y++) {
      for (let x = -2; x < 9; x++) {
        // Under the object itself, it doesn't matter.
        if (kindAt(x, y) === TileKind.Rock) continue;
        const isDrawn = holds(shade, { x: x + 0.5, y: y + 0.5 });
        expect(isDrawn, `tile ${x}, ${y}`).toBe(kindAt(x, y) === TileKind.Shelter);
      }
    }
  });
});
