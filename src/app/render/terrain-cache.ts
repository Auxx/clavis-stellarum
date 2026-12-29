import { type MapData, TileKind } from '../../game/map/map-data';
import {
  type Camera,
  CHUNK_TILES,
  type Point,
  type TileRange,
  visibleTileRange,
  worldToScreen,
} from './camera';
import { depositStep, depositTiles } from './deposit-look';
import { REACH, substrateStep } from './terrain-art';

/**
 * The longest side of a chunk's canvas, in device pixels, which is 128 pixels per
 * tile. Beyond that chunks are scaled up, because a phone's sharp screen would
 * otherwise need hundreds of megabytes when zoomed in.
 */
const MAX_CHUNK_PIXELS = 2048;

/**
 * Chunks off the screen are forgotten when all of them together have more pixels
 * than this. A pixel takes 4 bytes, so this is 128 MB.
 */
export const MAX_CACHED_PIXELS = 32 * 1024 * 1024;

/** A zoom counts as settled after this many frames without a change. */
export const SETTLE_FRAMES = 8;

export type CanvasFactory = (width: number, height: number) => HTMLCanvasElement;

/** Draws a range of tiles. The context is set up to draw in map coordinates. */
export type DrawTiles = (context: CanvasRenderingContext2D, map: MapData, range: TileRange) => void;

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** The context of a canvas that is always covered completely. */
export function get2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Canvas 2D is not available');
  return context;
}

interface Chunk {
  canvas: HTMLCanvasElement;
  /** The side of a whole chunk when this one was drawn, in device pixels. */
  size: number;
  /** The number of the last frame that showed it. */
  lastShown: number;
  /** Whether the terrain in it has changed since it was drawn. */
  stale: boolean;
}

/**
 * Draws the terrain once per zoom level, in chunks, and reuses it (A-1.12). While
 * the zoom changes, chunks are scaled. Once it settles they are redrawn, one per
 * frame, to be sharp again. So are those in which a field or the fuel deposit has shrunk
 * (AC-ECO-002.3, AC-BLD-010.5).
 *
 * Keeps the chunks of one map. Use a new cache for another one.
 */
export class TerrainCache {
  /** Row by row, with a hole where a chunk isn't drawn. */
  private readonly chunks: (Chunk | undefined)[] = [];
  private frame = 0;
  /** The tiles that had substrate at the first frame, and the step of each that is drawn. */
  private field: { index: number; step: number }[] | undefined;
  /** How much of the fuel deposit is drawn. */
  private depositStep: number | undefined;
  private lastScale = 0;
  private settledFrames = 0;
  private readonly range: TileRange = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  private readonly origin: Point = { x: 0, y: 0 };

  constructor(
    private readonly canvasFactory: CanvasFactory,
    private readonly drawTiles: DrawTiles,
  ) {}

  /** Draws the visible terrain to a context that has no transform. */
  draw(context: CanvasRenderingContext2D, map: MapData, camera: Camera, pixelRatio: number): void {
    this.frame++;
    this.markShrunkFields(map);
    this.markShrunkDeposit(map);
    const scale = camera.zoom * pixelRatio;
    this.settledFrames = scale === this.lastScale ? this.settledFrames + 1 : 0;
    this.lastScale = scale;
    const size = Math.min(Math.max(Math.round(CHUNK_TILES * scale), 1), MAX_CHUNK_PIXELS);
    let mayRedraw = this.settledFrames >= SETTLE_FRAMES;

    // Where the map's upper left corner is, in device pixels.
    const { origin } = this;
    origin.x = 0;
    origin.y = 0;
    worldToScreen(camera, origin, origin);
    origin.x *= pixelRatio;
    origin.y *= pixelRatio;

    const columns = Math.ceil(map.width / CHUNK_TILES);
    const range = visibleTileRange(camera, map, this.range);
    const firstColumn = Math.floor(range.minX / CHUNK_TILES);
    const lastColumn = Math.floor(range.maxX / CHUNK_TILES);
    const firstRow = Math.floor(range.minY / CHUNK_TILES);
    const lastRow = Math.floor(range.maxY / CHUNK_TILES);

    let hasNewChunk = false;
    for (let row = firstRow; row <= lastRow; row++) {
      for (let column = firstColumn; column <= lastColumn; column++) {
        const index = row * columns + column;
        let chunk = this.chunks[index];
        if (!chunk || (mayRedraw && (chunk.size !== size || chunk.stale))) {
          if (chunk) {
            mayRedraw = false;
            release(chunk);
          }
          chunk = this.drawChunk(map, column, row, size);
          this.chunks[index] = chunk;
          hasNewChunk = true;
        }
        chunk.lastShown = this.frame;

        // Rounding the edges, which neighbours share, leaves no gaps between them.
        const left = Math.round(origin.x + column * CHUNK_TILES * scale);
        const top = Math.round(origin.y + row * CHUNK_TILES * scale);
        const endX = Math.min((column + 1) * CHUNK_TILES, map.width);
        const endY = Math.min((row + 1) * CHUNK_TILES, map.height);
        const width = Math.round(origin.x + endX * scale) - left;
        const height = Math.round(origin.y + endY * scale) - top;
        context.drawImage(chunk.canvas, left, top, width, height);
      }
    }
    if (hasNewChunk) this.forgetOldChunks();
  }

  private drawChunk(map: MapData, column: number, row: number, size: number): Chunk {
    const minX = column * CHUNK_TILES;
    const minY = row * CHUNK_TILES;
    const tilesX = Math.min(CHUNK_TILES, map.width - minX);
    const tilesY = Math.min(CHUNK_TILES, map.height - minY);
    const canvas = this.canvasFactory(
      Math.max(Math.round((tilesX / CHUNK_TILES) * size), 1),
      Math.max(Math.round((tilesY / CHUNK_TILES) * size), 1),
    );
    const context = get2d(canvas);
    const scaleX = canvas.width / tilesX;
    const scaleY = canvas.height / tilesY;
    context.setTransform(scaleX, 0, 0, scaleY, -minX * scaleX, -minY * scaleY);
    const maxX = minX + tilesX - 1;
    const maxY = minY + tilesY - 1;
    this.drawTiles(context, map, { minX, minY, maxX, maxY });
    return { canvas, size, lastShown: this.frame, stale: false };
  }

  /**
   * Marks the chunks that show a tile whose substrate has crossed a step, also from a tile
   * in the next chunk, because what a tile draws reaches out of it.
   */
  private markShrunkFields(map: MapData): void {
    if (!this.field) {
      this.field = [];
      for (let index = 0; index < map.tiles.length; index++) {
        if (map.tiles[index] !== TileKind.Substrate) continue;
        this.field.push({ index, step: substrateStep(map, index) });
      }
    }
    for (const tile of this.field) {
      const step = substrateStep(map, tile.index);
      if (step === tile.step) continue;
      tile.step = step;
      this.markStale(map, tile.index);
    }
  }

  /** The same for the fuel deposit, which shrinks as a whole. */
  private markShrunkDeposit(map: MapData): void {
    const step = depositStep(map);
    if (this.depositStep === step) return;
    const isFirst = this.depositStep === undefined;
    this.depositStep = step;
    if (isFirst) return;
    for (const index of depositTiles(map).keys()) this.markStale(map, index);
  }

  /** Marks the chunks that a tile reaches into. */
  private markStale(map: MapData, index: number): void {
    const x = index % map.width;
    const y = (index - x) / map.width;
    const columns = Math.ceil(map.width / CHUNK_TILES);
    const lastColumn = Math.min(Math.floor((x + REACH) / CHUNK_TILES), columns - 1);
    const lastRow = Math.floor((y + REACH) / CHUNK_TILES);
    for (let row = Math.floor(Math.max(y - REACH, 0) / CHUNK_TILES); row <= lastRow; row++) {
      const firstColumn = Math.floor(Math.max(x - REACH, 0) / CHUNK_TILES);
      for (let column = firstColumn; column <= lastColumn; column++) {
        const chunk = this.chunks[row * columns + column];
        if (chunk) chunk.stale = true;
      }
    }
  }

  /** Forgets the chunks shown longest ago, but never one that is on screen. */
  private forgetOldChunks(): void {
    let pixels = 0;
    for (const chunk of this.chunks) {
      if (chunk) pixels += chunk.canvas.width * chunk.canvas.height;
    }
    while (pixels > MAX_CACHED_PIXELS) {
      let oldest: Chunk | undefined;
      for (const chunk of this.chunks) {
        if (chunk && chunk.lastShown < (oldest?.lastShown ?? this.frame)) oldest = chunk;
      }
      if (!oldest) return;
      pixels -= oldest.canvas.width * oldest.canvas.height;
      release(oldest);
      this.chunks[this.chunks.indexOf(oldest)] = undefined;
    }
  }
}

/** Frees the memory now. Safari otherwise keeps it until garbage collection. */
function release({ canvas }: Chunk): void {
  canvas.width = 0;
  canvas.height = 0;
}
