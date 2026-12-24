import { ARRIVAL_FEE_MAP } from '../../game/map/arrival-fee-map';
import { loadMap } from '../../game/map/load-map';
import { MAP_PROP_KINDS, type MapPropKind } from '../../game/map/map-data';
import { TYRE_SPACING } from './ground-marks';
import { PALETTE } from './palette';
import { type Print, printsAlong } from './prop-art';
import { drawTerrain } from './terrain-art';

afterEach(() => vi.unstubAllGlobals());

/** What was drawn on a range of a map: where each prop or print is, and all inks. */
function draw(definition: object, minX: number, maxX: number, maxY: number) {
  const ignore = () => undefined;
  // jsdom has no Path2D or canvas. A plain function, because it is called with `new`.
  vi.stubGlobal('Path2D', function () {
    return new Proxy({}, { get: () => ignore });
  });
  const places: [number, number][] = [];
  const rects: string[] = [];
  const inks: string[] = [];
  const state: Record<string, unknown> = {
    fill: () => inks.push(String(state['fillStyle'])),
    fillRect: () => rects.push(String(state['fillStyle'])),
    translate: (x: number, y: number) => places.push([x, y]),
  };
  const context = new Proxy(state, { get: (target, key) => target[String(key)] ?? ignore });
  const map = loadMap(definition, 0);
  const range = { minX, minY: 0, maxX, maxY };
  drawTerrain(context as unknown as CanvasRenderingContext2D, map, range);
  return { places, rects, inks };
}

const rows = [`B${'.'.repeat(39)}`, ...Array.from({ length: 9 }, () => '.'.repeat(40))];

describe('props', () => {
  const withProp = (kind: MapPropKind) => ({
    name: 'x',
    rows,
    props: [{ kind, x: 16.2, y: 5.5 }],
  });
  const isDrawn = ({ places }: ReturnType<typeof draw>) =>
    places.some(([x, y]) => x === 16.2 && y === 5.5);

  it.each(MAP_PROP_KINDS)('draws the %s in every range it reaches into, and no other', (kind) => {
    expect(isDrawn(draw(withProp(kind), 16, 31, 9))).toBe(true);
    expect(isDrawn(draw(withProp(kind), 0, 15, 9))).toBe(true);
    expect(isDrawn(draw(withProp(kind), 32, 39, 9))).toBe(false);
  });

  it('draws the survey team over the shade that it sits in', () => {
    const { inks } = draw(ARRIVAL_FEE_MAP, 64, 79, 31);
    const recorder = inks.lastIndexOf('#f0b93a');
    expect(recorder).toBeGreaterThan(inks.lastIndexOf(PALETTE.shade));
  });
});

describe('old tyre marks (AC-TUT-002.2)', () => {
  const track = [
    { x: 2, y: 2 },
    { x: 10, y: 2 },
    { x: 10, y: 8 },
  ];

  it('are evenly spaced from the first point to the last', () => {
    const prints = printsAlong(track);
    expect(prints[0]).toMatchObject({ x: 2, y: 2, angle: 0 });
    const last = prints.at(-1) as Print;
    expect(Math.hypot(last.x - 10, last.y - 8)).toBeLessThan(TYRE_SPACING);
    prints.slice(1).forEach(({ x, y }, i) => {
      const before = prints[i] as Print;
      // A little less where it bends.
      const apart = Math.hypot(x - before.x, y - before.y);
      expect(apart).toBeGreaterThan(TYRE_SPACING * 0.95);
      expect(apart).toBeLessThan(TYRE_SPACING * 1.001);
    });
  });

  it('turn with the way', () => {
    const angles = printsAlong(track).map(({ angle }) => angle);
    expect(angles.at(-1)).toBeCloseTo(Math.PI / 2);
    angles
      .slice(1)
      .forEach((angle, i) => expect(angle).toBeGreaterThanOrEqual(angles[i] as number));
  });

  it('are drawn with the ground, where they are', () => {
    const map = { name: 'x', rows, tracks: [track] };
    expect(draw(map, 0, 15, 9).rects).toContain(PALETTE.tyreMark);
    expect(draw(map, 16, 31, 9).rects).not.toContain(PALETTE.tyreMark);
    expect(draw({ name: 'x', rows }, 0, 15, 9).rects).not.toContain(PALETTE.tyreMark);
  });
});
