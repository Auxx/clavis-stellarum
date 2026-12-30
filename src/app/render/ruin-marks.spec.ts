import { describe, expect, it } from 'vitest';
import type { Ruin } from '../../game/buildings/ruins';
import { PALETTE } from './palette';
import { drawRuinMarks } from './ruin-marks';
import { fakeCanvas } from './testing/fake-canvas';

// The middle of the screen is (24, 24), at 20 pixels per tile.
const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 400, height: 300 } };

function draw(ruins: readonly Ruin[], pixelRatio = 1) {
  const screen = fakeCanvas();
  const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
  drawRuinMarks(context, ruins, camera, pixelRatio);
  return screen;
}

const ruinAt = (x: number, y: number): Ruin => ({ type: 'headOffice', faction: 'green', x, y });

describe('drawing the ruin of a head office (AC-BLD-011.4)', () => {
  it('covers its tiles with a dark patch, and rubble on it', () => {
    const { rects, rectInks, shapeInks } = draw([ruinAt(22, 23)], 2);
    expect(rects).toEqual([
      { x: 0, y: 0, width: 4, height: 4, transform: [40, 0, 0, 40, 320, 260], alpha: 1 },
    ]);
    expect(rectInks).toEqual([PALETTE.ruinGround]);
    expect(shapeInks.length).toBeGreaterThan(0);
    expect(new Set(shapeInks)).toEqual(new Set([PALETTE.ruinRubble]));
  });

  it('leaves out what is off the screen, on every side', () => {
    const outside = [ruinAt(9, 23), ruinAt(35, 23), ruinAt(22, 12), ruinAt(22, 32)];
    expect(draw(outside).order).toEqual([]);
  });
});
