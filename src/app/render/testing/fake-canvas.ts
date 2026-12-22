import type { CanvasFactory } from '../terrain-cache';

export interface FakeCanvas {
  canvas: HTMLCanvasElement;
  /**
   * The arguments of every `drawImage` call on this canvas since the list was last
   * emptied, with the transform and opacity in force when it was made.
   */
  images: {
    source: unknown;
    x: number;
    y: number;
    width: number;
    height: number;
    transform: number[];
    alpha: number;
  }[];
}

/** A canvas that records what is copied onto it. jsdom has no real one. */
export function fakeCanvas(width = 0, height = 0): FakeCanvas {
  const images: FakeCanvas['images'] = [];
  let transform = [1, 0, 0, 1, 0, 0];
  const canvas = { width, height } as HTMLCanvasElement;
  const context = {
    canvas,
    fillStyle: '',
    globalAlpha: 1,
    setTransform: (...matrix: number[]) => {
      transform = matrix;
    },
    fillRect: () => undefined,
    drawImage: (source: unknown, x: number, y: number, w: number, h: number) =>
      images.push({
        source,
        x,
        y,
        width: w,
        height: h,
        transform: [...transform],
        alpha: context.globalAlpha,
      }),
  };
  Object.assign(canvas, { getContext: () => context });
  return { canvas, images };
}

export const fakeCanvasFactory: CanvasFactory = (width, height) => fakeCanvas(width, height).canvas;
