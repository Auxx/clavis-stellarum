import {
  drawDusk,
  drawFlareLight,
  DUSK_TINT,
  DUSK_TINT_STRENGTH,
  FLARE_TINT,
  FLARE_TINT_STRENGTH,
} from './lighting';
import { fakeCanvas } from './testing/fake-canvas';

describe('drawFlareLight (AC-ECO-005.3)', () => {
  function draw(light: number) {
    const screen = fakeCanvas(160, 120);
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    const alphas: number[] = [];
    const fill = context.fillRect.bind(context);
    context.fillRect = (...args) => {
      alphas.push(context.globalAlpha);
      fill(...args);
    };
    drawFlareLight(context, light, 160, 120);
    return { screen, alphas, context };
  }

  it('draws nothing when there is no flare', () => {
    const { screen } = draw(0);
    expect(screen.rects).toEqual([]);
  });

  it('tints the whole canvas, more as the flare fades in', () => {
    const half = draw(0.5);
    expect(half.screen.rects).toMatchObject([{ x: 0, y: 0, width: 160, height: 120 }]);
    expect(half.screen.rectInks).toEqual([FLARE_TINT]);
    expect(half.alphas[0]).toBeCloseTo(0.5 * FLARE_TINT_STRENGTH);
    expect(draw(1).alphas[0]).toBeCloseTo(FLARE_TINT_STRENGTH);
  });

  it('is only a tint, so that what is drawn over it stays readable', () => {
    expect(FLARE_TINT_STRENGTH).toBeGreaterThan(0);
    expect(FLARE_TINT_STRENGTH).toBeLessThanOrEqual(0.3);
  });

  it('draws in device pixels and leaves the opacity as it found it', () => {
    const { screen, context } = draw(1);
    expect(screen.rects[0]?.transform).toEqual([1, 0, 0, 1, 0, 0]);
    expect(context.globalAlpha).toBe(1);
  });
});

describe('drawDusk (AC-ENC-003.2)', () => {
  function draw(dark: boolean) {
    const screen = fakeCanvas(160, 120);
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    let opacity = 0;
    const fill = context.fillRect.bind(context);
    context.fillRect = (...args) => {
      opacity = context.globalAlpha;
      fill(...args);
    };
    drawDusk(context, dark, 160, 120);
    expect(context.globalAlpha).toBe(1);
    return { ...screen, opacity };
  }

  it('darkens the whole canvas of a dark map, and leaves any other as it is', () => {
    const { rects, rectInks, opacity } = draw(true);
    expect(rects).toMatchObject([{ x: 0, y: 0, width: 160, height: 120 }]);
    expect(rectInks).toEqual([DUSK_TINT]);
    expect(opacity).toBeCloseTo(DUSK_TINT_STRENGTH);
    expect(draw(false).rects).toEqual([]);
  });
});
