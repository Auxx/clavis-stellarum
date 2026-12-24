import { FACTION_SHADES, UNIT_INK } from '../render/palette';
import { CITY_INK, type CityBrush, type Metres, outlineOf, type Point } from './city-brush';
import { project } from './perspective';

/** A scout vehicle that is parked beside the road to the airlock. It looks as in the missions. */
const AT = { x: -60.5, z: 92.5 };
const HEADING = (-32 * Math.PI) / 180;
const AHEAD = [Math.cos(HEADING), Math.sin(HEADING)] as const;
const HALF_WIDTH = 2;

/** A point of the vehicle: metres ahead of its middle, up, and to the side away from the viewer. */
const onScout = (ahead: number, y: number, aside: number): Metres => [
  AT.x + AHEAD[0] * ahead - AHEAD[1] * aside,
  y,
  AT.z + AHEAD[1] * ahead + AHEAD[0] * aside,
];

/** Where it stands in the order of drawing, and the corners that its shadow comes from. */
export const PARKED_SCOUT = {
  x: AT.x - 5,
  z: AT.z - 4,
  w: 10,
  solid: [-4.6, 4.8].flatMap((ahead) =>
    [-3, 3].flatMap((aside) => [onScout(ahead, 0, aside), onScout(ahead, 3.4, aside)]),
  ),
} as const;

type Outline = readonly (readonly [ahead: number, y: number])[];
/** Seen from the side, from the lower back corner through the front to the upper back one. */
const HULL: Outline = [
  [-4.6, 1.3],
  [4.2, 1.3],
  [4.9, 2.2],
  [4.3, 3.1],
  [-4.6, 3.4],
];
const CABIN: Outline = [
  [-2.8, 3.2],
  [2.9, 3.1],
  [1.5, 4.8],
  [-2.4, 5],
];

/** Whether the corners go round against the clock, as those of a face towards the viewer do. */
function facesViewer(face: readonly Point[]): boolean {
  let area = 0;
  face.forEach(({ x, y }, index) => {
    const next = face[(index + 1) % face.length];
    if (next) area += x * next.y - next.x * y;
  });
  return area < 0;
}

/** Draws an outline that is as wide as the vehicle, with a colour for each edge of it. */
function drawPart(
  brush: CityBrush,
  outline: Outline,
  half: number,
  side: string,
  edges: readonly string[],
): void {
  brush.fill(
    outline.map(([ahead, y]) => project(...onScout(ahead, y, -half))),
    side,
  );
  outline.forEach(([ahead, y], index) => {
    const next = outline[(index + 1) % outline.length];
    if (!next) return;
    const face = [
      onScout(ahead, y, -half),
      onScout(ahead, y, half),
      onScout(next[0], next[1], half),
      onScout(next[0], next[1], -half),
    ].map((corner) => project(...corner));
    // The edges go round from the lower back corner, so the near side comes first in each.
    if (facesViewer(face)) brush.fill(face, edges[index] ?? side);
  });
}

function drawWheel(brush: CityBrush, ahead: number, aside: number): void {
  const circle = (radius: number, at: number) =>
    Array.from({ length: 20 }, (_, corner) => {
      const angle = (corner / 20) * 2 * Math.PI;
      const [along, up] = [radius * Math.cos(angle), radius * Math.sin(angle)];
      return project(...onScout(ahead + along, 1.4 + up, at));
    });
  brush.fill(outlineOf([...circle(1.4, aside), ...circle(1.4, aside + 1)]), CITY_INK.dark);
  brush.fill(circle(1.4, aside), UNIT_INK.dark);
  brush.fill(circle(0.7, aside), UNIT_INK.stone);
}

export function drawParkedScout(brush: CityBrush): void {
  const [light, middle, dark] = FACTION_SHADES.blue;
  for (const ahead of [-2.9, 2.9]) drawWheel(brush, ahead, HALF_WIDTH);
  drawPart(brush, HULL, HALF_WIDTH, middle, [dark, dark, dark, light, dark]);
  for (const aside of [-1.4, 1.4]) {
    const lamp = project(...onScout(4.7, 2.5, aside));
    brush.disc(lamp.x, lamp.y, 0.35 * lamp.scale, UNIT_INK.light);
  }
  for (const ahead of [-2.9, 2.9]) drawWheel(brush, ahead, -HALF_WIDTH - 1);
  drawPart(brush, CABIN, HALF_WIDTH - 0.3, middle, [dark, '#bfe0ee', light, dark]);
  const [x, , z] = onScout(-0.6, 0, 0);
  brush.drum(x, z, 1.4, 4.8, 6, 'blue');
  brush.line(onScout(0.6, 5.5, 0), onScout(4.4, 5.5, 0), UNIT_INK.dark, 0.4);
  brush.line(onScout(-4.1, 3.4, 1.4), onScout(-4.1, 8.4, 1.4), UNIT_INK.dark, 0.14);
}
