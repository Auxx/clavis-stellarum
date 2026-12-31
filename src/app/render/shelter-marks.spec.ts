import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../../game/clock';
import { objectTiles, tileIndex, TileKind } from '../../game/map/map-data';
import { createMission, type MissionState } from '../../game/mission';
import { VALUES } from '../../game/values';
import type { Camera } from './camera';
import { INTERFACE_INK } from './palette';
import { drawShelterMarks } from './shelter-marks';
import { fakeCanvas } from './testing/fake-canvas';

/** A rock overhang at (8, 3), so that its shelter is (12, 4) and (9, 5) to (12, 5). */
const OBJECT = { kind: 'overhang', x: 8, y: 3 } as const;
const ROWS = Array.from({ length: 10 }, (_, y) =>
  Array.from({ length: 20 }, (_, x) => {
    if (x === 0 && y === 0) return 'B';
    if (x === 19 && y === 9) return 'R';
    const tile = objectTiles(OBJECT).find((t) => t.x === x && t.y === y);
    return tile ? (tile.kind === TileKind.Rock ? '#' : 'h') : '.';
  }).join(''),
);
/** Shows x from 6 to 14 and y from 2 to 8, at 20 pixels per tile. */
const CAMERA: Camera = { centre: { x: 10, y: 5 }, zoom: 20, viewport: { width: 160, height: 120 } };
const SHELTER_TILES = objectTiles(OBJECT).filter(({ kind }) => kind === TileKind.Shelter);

type Mood = 'none' | 'coming early' | 'coming' | 'under way';

function mission(mood: Mood, { discovered = true } = {}): MissionState {
  const state = createMission({
    scenario: {
      name: 'test',
      map: { name: 'test', rows: ROWS, objects: [OBJECT] },
      units: [],
    },
    seed: 1,
  });
  const start = state.flare?.startTick ?? NaN;
  state.tick = {
    none: 0,
    // As with a working radar (AC-RAD-004.4).
    'coming early': start - secondsToTicks(VALUES.flares.radarWarning),
    coming: start - secondsToTicks(VALUES.flares.warning),
    'under way': start,
  }[mood];
  if (state.flare && mood !== 'none') state.flare.told = true;
  if (discovered) state.vision.blue.revealed[tileIndex(state.map, 10, 5)] = true;
  return state;
}

function draw(
  state: MissionState,
  options: { camera?: Camera; fogHidden?: boolean; pixelRatio?: number } = {},
) {
  const { camera = CAMERA, fogHidden = false, pixelRatio = 1 } = options;
  const screen = fakeCanvas();
  const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
  drawShelterMarks(context, state, 'blue', camera, fogHidden, pixelRatio);
  return screen;
}

describe('shelter marks (AC-MAP-004.4)', () => {
  it('draws nothing while there is no flare', () => {
    expect(draw(mission('none')).shapes).toEqual([]);
  });

  it('draws nothing between two great flares, although the player knows of the next one', () => {
    const state = mission('none');
    if (state.flare) state.flare.strength = 'great';
    expect(draw(state).shapes).toEqual([]);
  });

  it('draws nothing for shelter that is not discovered, which would give it away', () => {
    expect(draw(mission('under way', { discovered: false })).shapes).toEqual([]);
    expect(draw(mission('coming', { discovered: false })).shapes).toEqual([]);
  });

  it('marks discovered shelter when a flare is announced and when it is under way', () => {
    for (const mood of ['coming early', 'coming', 'under way'] as const) {
      const { shapeInks, shapeWidths } = draw(mission(mood));
      // The outline, dark under light, then the arrow, dark under light.
      expect(shapeInks, mood).toEqual([
        INTERFACE_INK.under,
        INTERFACE_INK.select,
        INTERFACE_INK.under,
        INTERFACE_INK.select,
      ]);
      expect(shapeWidths[0], mood).toBeGreaterThan(shapeWidths[1] as number);
    }
  });

  it('counts a tile as discovered if any one tile of the shelter is', () => {
    const state = mission('under way', { discovered: false });
    state.vision.blue.revealed[tileIndex(state.map, 12, 4)] = true;
    expect(draw(state).shapes).toHaveLength(4);
  });

  it('marks shelter that was discovered but is out of sight now', () => {
    const state = mission('under way');
    state.vision.blue.watchers.fill(0);
    expect(draw(state).shapes).toHaveLength(4);
  });

  it('marks all shelter with the fog hidden', () => {
    const state = mission('under way', { discovered: false });
    expect(draw(state, { fogHidden: true }).shapes).toHaveLength(4);
  });

  it('follows the edges of the shelter tiles, one segment for each', () => {
    const { shapes } = draw(mission('under way'));
    const steps = shapes[0]?.steps ?? [];
    expect(shapes[1]?.steps).toEqual(steps);
    // In tiles, whatever the zoom: the camera shows x from 6 and y from 2.
    const drawn = new Set<string>();
    for (let i = 0; i < steps.length; i += 2) {
      const point = (step: string) => {
        const [, x, y] = step.split(' ').map(Number) as [string, number, number];
        return `${x / 20 + 6},${y / 20 + 2}`;
      };
      drawn.add(`${point(steps[i] as string)}-${point(steps[i + 1] as string)}`);
    }
    // The edges between a shelter tile and what isn't shelter, worked out the long way.
    const isShelter = (x: number, y: number) => SHELTER_TILES.some((t) => t.x === x && t.y === y);
    const expected = new Set<string>();
    for (const { x, y } of SHELTER_TILES) {
      if (!isShelter(x, y - 1)) expected.add(`${x},${y}-${x + 1},${y}`);
      if (!isShelter(x, y + 1)) expected.add(`${x},${y + 1}-${x + 1},${y + 1}`);
      if (!isShelter(x - 1, y)) expected.add(`${x},${y}-${x},${y + 1}`);
      if (!isShelter(x + 1, y)) expected.add(`${x + 1},${y}-${x + 1},${y + 1}`);
    }
    expect(expected.size).toBe(12);
    expect(drawn).toEqual(expected);
    expect(steps.filter((step) => step.startsWith('moveTo'))).toHaveLength(12);
  });

  it('dashes the outline evenly, with half a dash at both ends of each edge', () => {
    const { shapeDashes, shapes } = draw(mission('under way'));
    const [dash, gap] = shapeDashes[0] as [number, number];
    expect(shapeDashes[1]).toEqual(shapeDashes[0]);
    // A whole number of dashes and gaps fit in an edge of 20 pixels, and the arrow isn't dashed.
    expect(20 / (dash + gap)).toBeCloseTo(Math.round(20 / (dash + gap)));
    expect(dash).toBeGreaterThan(0);
    expect(gap).toBeGreaterThan(0);
    expect(shapeDashes[2]).toEqual([]);
    expect(shapes).toHaveLength(4);
  });

  it('resets the line dash, because other marks are drawn after it', () => {
    const { dashes, canvas } = draw(mission('under way'));
    expect(dashes.at(-1)).toEqual([]);
    expect((canvas.getContext('2d') as CanvasRenderingContext2D).lineDashOffset).toBe(0);
  });

  it('points an arrow down at the shelter from above, over its top edge', () => {
    const { shapes } = draw(mission('under way'));
    const arrow = shapes[2]?.steps ?? [];
    const points = arrow
      .filter((step) => !step.startsWith('closePath'))
      .map((step) => step.split(' ').slice(1).map(Number) as [number, number]);
    const tip = points.reduce((low, point) => (point[1] > low[1] ? point : low));
    const top = Math.min(...points.map(([, y]) => y));
    // The top edge of the middle column, at tile (10, 5), is 60 pixels down.
    expect(tip[0]).toBeCloseTo((10.5 - 6) * 20);
    expect(tip[1]).toBeLessThan(60);
    expect(tip[1]).toBeGreaterThan(50);
    expect(tip[1]).toBeGreaterThan(top);
    expect(points.filter(([, y]) => y === tip[1])).toHaveLength(1);
  });

  it('draws nothing for an object that is off the screen', () => {
    const state = mission('under way');
    const far = { ...CAMERA, centre: { x: 100, y: 100 } };
    expect(draw(state, { camera: far }).shapes).toEqual([]);
  });

  it('draws line widths in CSS pixels, so that a sharp screen gets the same widths', () => {
    const normal = draw(mission('under way'));
    const sharp = draw(mission('under way'), { pixelRatio: 2 });
    expect(sharp.shapeWidths).toEqual(normal.shapeWidths);
    expect(sharp.shapes.map(({ steps }) => steps)).toEqual(normal.shapes.map(({ steps }) => steps));
    expect(sharp.shapes[0]?.transform).toEqual([2, 0, 0, 2, 0, 0]);
  });

  it('keeps the same marks at other zooms, with dashes that still fit the edge', () => {
    const near = { ...CAMERA, zoom: 48 };
    const { shapeDashes, shapeWidths } = draw(mission('under way'), { camera: near });
    const [dash, gap] = shapeDashes[0] as [number, number];
    expect(48 / (dash + gap)).toBeCloseTo(Math.round(48 / (dash + gap)));
    expect(shapeWidths).toEqual(draw(mission('under way')).shapeWidths);
  });
});
