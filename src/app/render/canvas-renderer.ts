import { PALETTE } from './palette';
import type { FrameInput, Renderer } from './renderer';
import { drawTerrain } from './terrain-art';
import {
  type CanvasFactory,
  createCanvas,
  type DrawTiles,
  get2d,
  TerrainCache,
} from './terrain-cache';

/** Draws the mission with Canvas 2D (A-1.4). */
export class CanvasRenderer implements Renderer {
  private readonly context: CanvasRenderingContext2D;
  private readonly terrain: TerrainCache;
  private pixelRatio = 1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    canvasFactory: CanvasFactory = createCanvas,
    drawTiles: DrawTiles = drawTerrain,
  ) {
    this.context = get2d(canvas);
    this.terrain = new TerrainCache(canvasFactory, drawTiles);
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.pixelRatio = pixelRatio;
    this.canvas.width = Math.round(width * pixelRatio);
    this.canvas.height = Math.round(height * pixelRatio);
  }

  render({ camera, state }: FrameInput): void {
    const { canvas, context } = this;
    // The map doesn't cover the whole screen when it is zoomed out.
    context.fillStyle = PALETTE.outsideMap;
    context.fillRect(0, 0, canvas.width, canvas.height);
    this.terrain.draw(context, state.map, camera, this.pixelRatio);
  }
}
