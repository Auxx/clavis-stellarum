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
  /** The colour that each of `shapes` was filled or stroked with. */
  shapeInks: string[];
  /** Every rectangle that was filled or stroked. */
  rects: {
    x: number;
    y: number;
    width: number;
    height: number;
    transform: number[];
    alpha: number;
  }[];
  /** The fill colour in force for each of `rects`. */
  rectInks: string[];
  /** The line width in force for each of `shapes`. */
  shapeWidths: number[];
  /** The dash pattern in force for each of `shapes`. */
  shapeDashes: number[][];
  /** The dash pattern of every `setLineDash` call, in order. */
  dashes: number[][];
  /** What was last put on it with `putImageData`, 4 numbers for each pixel. */
  pixels: () => number[];
  /** How often something was put on it with `putImageData`. */
  puts: () => number;
  /** How often it was cleared with `clearRect`. What was recorded before stays. */
  clears: () => number;
  /** The kind of every call that painted, in order. */
  order: ('image' | 'shape' | 'rect')[];
}

/** A canvas that records what is copied onto it. jsdom has no real one. */
export function fakeCanvas(width = 0, height = 0): FakeCanvas {
  const images: FakeCanvas['images'] = [];
  const shapes: FakeCanvas['shapes'] = [];
  const shapeInks: FakeCanvas['shapeInks'] = [];
  const rects: FakeCanvas['rects'] = [];
  const rectInks: FakeCanvas['rectInks'] = [];
  const order: FakeCanvas['order'] = [];
  const dashes: FakeCanvas['dashes'] = [];
  const shapeWidths: number[] = [];
  const shapeDashes: number[][] = [];
  let dash: number[] = [];
  let steps: string[] = [];
  let pixels: number[] = [];
  let puts = 0;
  let clears = 0;
  const step =
    (name: string) =>
    (...args: number[]) => {
      steps.push(`${name} ${args.join(' ')}`);
    };
  const paint = (ink: string) => {
    shapeInks.push(ink);
    shapeWidths.push(context.lineWidth);
    shapeDashes.push([...dash]);
    order.push('shape');
    shapes.push({ steps: [...steps], transform: [...transform], alpha: context.globalAlpha });
  };
  const rect = (x: number, y: number, w: number, h: number) => {
    order.push('rect');
    rectInks.push(context.fillStyle);
    rects.push({
      x,
      y,
      width: w,
      height: h,
      transform: [...transform],
      alpha: context.globalAlpha,
    });
  };
  let transform = [1, 0, 0, 1, 0, 0];
  const canvas = { width, height } as HTMLCanvasElement;
  const context = {
    canvas,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineDashOffset: 0,
    setLineDash: (pattern: number[]) => {
      dash = [...pattern];
      dashes.push(dash);
    },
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
    quadraticCurveTo: step('quadraticCurveTo'),
    arc: step('arc'),
    ellipse: step('ellipse'),
    roundRect: step('roundRect'),
    closePath: step('closePath'),
    fill: () => paint(context.fillStyle),
    stroke: () => paint(context.strokeStyle),
    createImageData: (w: number, h: number) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(w * h * 4),
    }),
    putImageData: ({ data }: ImageData) => {
      pixels = [...data];
      puts++;
    },
    clearRect: () => {
      clears++;
    },
    drawImage: (source: unknown, x: number, y: number, w: number, h: number) => {
      order.push('image');
      images.push({
        source,
        x,
        y,
        width: w,
        height: h,
        transform: [...transform],
        alpha: context.globalAlpha,
      });
    },
  };
  Object.assign(canvas, { getContext: () => context });
  return {
    canvas,
    images,
    shapes,
    shapeInks,
    rects,
    rectInks,
    order,
    dashes,
    shapeWidths,
    shapeDashes,
    pixels: () => pixels,
    puts: () => puts,
    clears: () => clears,
  };
}

export const fakeCanvasFactory: CanvasFactory = (width, height) => fakeCanvas(width, height).canvas;
