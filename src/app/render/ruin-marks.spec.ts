import { describe, expect, it } from 'vitest';
import type { Ruin } from '../../game/buildings/ruins';
import { type BuildingKey, BuildingSpriteCache } from './building-sprites';
import { drawRuinMarks } from './ruin-marks';
import { fakeCanvas, fakeCanvasFactory } from './testing/fake-canvas';

// The middle of the screen is (24, 24), at 20 pixels per tile.
const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 400, height: 300 } };

function draw(ruins: readonly Ruin[], pixelRatio = 1) {
  const screen = fakeCanvas();
  const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
  const drawn: BuildingKey[] = [];
  const sprites = new BuildingSpriteCache(fakeCanvasFactory, {
    reach: () => 2.7,
    draw: (_, key) => drawn.push({ ...key }),
  });
  drawRuinMarks(context, ruins, camera, pixelRatio, sprites);
  return { ...screen, drawn };
}

const ruinAt = (x: number, y: number): Ruin => ({ type: 'headOffice', faction: 'green', x, y });

describe('drawing the ruin of a head office (AC-BLD-011.4)', () => {
  it('draws its sprite once, in the middle of its tiles', () => {
    const { images, drawn } = draw([ruinAt(22, 23), ruinAt(26, 23)], 2);
    expect(drawn).toMatchObject([{ type: 'headOffice', faction: 'green', part: 'ruin' }]);
    // The middle of the first is on the middle of the screen, and a tile lower.
    expect(images.map(({ transform }) => transform.slice(4))).toEqual([
      [400, 340],
      [560, 340],
    ]);
  });

  it('leaves out what is off the screen, on every side', () => {
    const outside = [ruinAt(9, 23), ruinAt(35, 23), ruinAt(22, 12), ruinAt(22, 32)];
    expect(draw(outside).order).toEqual([]);
  });
});
