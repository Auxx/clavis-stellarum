import type { CanvasFactory } from '../terrain-cache';

export interface FakeCanvas {
  canvas: HTMLCanvasElement;
  /** The arguments of every `drawImage` call on this canvas since the list was last emptied. */
  images: { source: unknown; x: number; y: number; width: number; height: number }[];
}

/** A canvas that records what is copied onto it. jsdom has no real one. */
export function fakeCanvas(width = 0, height = 0): FakeCanvas {
  const images: FakeCanvas['images'] = [];
  const context = {
    fillStyle: '',
    setTransform: () => undefined,
    fillRect: () => undefined,
    drawImage: (source: unknown, x: number, y: number, w: number, h: number) =>
      images.push({ source, x, y, width: w, height: h }),
  };
  const canvas = { width, height, getContext: () => context };
  return { canvas: canvas as unknown as HTMLCanvasElement, images };
}

export const fakeCanvasFactory: CanvasFactory = (width, height) => fakeCanvas(width, height).canvas;
