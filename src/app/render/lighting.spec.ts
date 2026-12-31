import type { FlareStrength } from '../../game/economy/flare-strength';
import {
  drawDusk,
  drawFlareLight,
  DUSK_TINT,
  DUSK_TINT_STRENGTH,
  FLARE_TINT,
  FLARE_TINT_STRENGTH,
  GREAT_FLARE_TINT,
  GREAT_FLARE_TINT_STRENGTH,
} from './lighting';
import { GROUND_INK, INTERFACE_INK } from './palette';
import { fakeCanvas } from './testing/fake-canvas';

describe('drawFlareLight (AC-ECO-005.3)', () => {
  function draw(light: number, strength: FlareStrength = 'ordinary') {
    const screen = fakeCanvas(160, 120);
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    const alphas: number[] = [];
    const fill = context.fillRect.bind(context);
    context.fillRect = (...args) => {
      alphas.push(context.globalAlpha);
      fill(...args);
    };
    drawFlareLight(context, light, strength, 160, 120);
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

  it('tints it redder and more for a great flare (AC-ECO-007.5)', () => {
    const { screen, alphas } = draw(0.5, 'great');
    expect(screen.rectInks).toEqual([GREAT_FLARE_TINT]);
    expect(alphas[0]).toBeCloseTo(0.5 * GREAT_FLARE_TINT_STRENGTH);
    expect(GREAT_FLARE_TINT_STRENGTH).toBeGreaterThan(1.5 * FLARE_TINT_STRENGTH);
  });

  it('leaves marks and health bars easier to see in a great flare than without one (AC-ECO-007.5)', () => {
    const channels = (ink: string) =>
      (ink.slice(1).match(/../g) ?? []).map((channel) => parseInt(channel, 16));
    /** The relative luminance of WCAG 2. */
    const luminance = (rgb: readonly number[]) => {
      const [r = 0, g = 0, b = 0] = rgb.map((value) => {
        const share = value / 255;
        return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: readonly number[], b: readonly number[]) => {
      const [low = 0, high = 0] = [luminance(a), luminance(b)].sort((x, y) => x - y);
      return (high + 0.05) / (low + 0.05);
    };
    const sand = channels(GROUND_INK.sand.ground);
    const tint = channels(GREAT_FLARE_TINT);
    const lit = sand.map(
      (value, i) => value + ((tint[i] ?? 0) - value) * GREAT_FLARE_TINT_STRENGTH,
    );
    for (const name of ['select', 'healthGood', 'healthHurt', 'healthBad'] as const) {
      const ink = channels(INTERFACE_INK[name]);
      expect(contrast(ink, lit), name).toBeGreaterThan(contrast(ink, sand));
    }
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
