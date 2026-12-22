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
  /** Every shape that was filled or stroked, with the calls that made its path. */
  shapes: { steps: string[]; transform: number[]; alpha: number }[];
  /** Every rectangle that was filled or stroked. */
  rects: { x: number; y: number; width: number; height: number; transform: number[] }[];
}

/** A canvas that records what is copied onto it. jsdom has no real one. */
export function fakeCanvas(width = 0, height = 0): FakeCanvas {
  const images: FakeCanvas['images'] = [];
  const shapes: FakeCanvas['shapes'] = [];
  const rects: FakeCanvas['rects'] = [];
  let steps: string[] = [];
  const step =
    (name: string) =>
    (...args: number[]) => {
      steps.push(`${name} ${args.join(' ')}`);
    };
  const paint = () => {
    shapes.push({ steps: [...steps], transform: [...transform], alpha: context.globalAlpha });
  };
  const rect = (x: number, y: number, w: number, h: number) => {
    rects.push({ x, y, width: w, height: h, transform: [...transform] });
  };
  let transform = [1, 0, 0, 1, 0, 0];
  const canvas = { width, height } as HTMLCanvasElement;
  const context = {
    canvas,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    setTransform: (...matrix: number[]) => {
      transform = matrix;
    },
    fillRect: rect,
    strokeRect: rect,
    beginPath: () => {
      steps = [];
    },
    moveTo: step('moveTo'),
    lineTo: step('lineTo'),
    arc: step('arc'),
    closePath: step('closePath'),
    fill: paint,
    stroke: paint,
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
  return { canvas, images, shapes, rects };
}

export const fakeCanvasFactory: CanvasFactory = (width, height) => fakeCanvas(width, height).canvas;
