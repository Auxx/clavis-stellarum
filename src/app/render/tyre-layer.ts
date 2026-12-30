import type { MapData } from '../../game/map/map-data';
import { type Camera, type TileRange, visibleTileRange } from './camera';
import { drawTyreMarks, type GroundMarks } from './ground-marks';
import { levelFor } from './sprite-cache';
import type { CanvasFactory } from './terrain-cache';

/** The side of a chunk in tiles. Smaller than one of terrain, because most ground has no marks. */
export const TYRE_CHUNK_TILES = 8;
/**
 * The most device pixels per tile. A phone's sharp screen would otherwise need far more memory, and
 * marks are faint enough to be scaled up a little.
 */
const MAX_LEVEL = 96;
/** How many ticks a chunk is kept at least before marks that have faded are drawn anew. */
export const FADE_TICKS = 5;
/** A chunk that wasn't on the screen for this many frames is forgotten. */
export const FORGET_FRAMES = 120;

interface Chunk {
  /** Missing while there is no mark in it. */
  canvas: HTMLCanvasElement | undefined;
  /** What its canvas shows, as a camera of its own. */
  camera: Camera;
  /** How many marks had ever been made when it was last brought up to date. */
  seen: number;
  /** The `wear` at which the first of its marks looks different. */
  nextFade: number;
  /** The tick in which all of it was last drawn. */
  drawnTick: number;
  lastShown: number;
}

/**
 * Keeps the tyre marks in chunks from frame to frame, because there can be a thousand pairs of them,
 * and drawing each in every frame made phones slow (issue #247). A new mark is added to what is there.
 * A chunk is only drawn anew when marks in it have faded, a few times a second at most.
 */
export class TyreLayer {
  private readonly chunks = new Map<number, Chunk>();
  private marks: GroundMarks | undefined;
  private level = 0;
  private frame = 0;
  private readonly range: TileRange = { minX: 0, minY: 0, maxX: 0, maxY: 0 };

  constructor(private readonly canvasFactory: CanvasFactory) {}

  /** Draws the marks on screen, as they are in this tick. Leaves the transform changed. */
  draw(
    context: CanvasRenderingContext2D,
    marks: GroundMarks,
    tick: number,
    map: MapData,
    camera: Camera,
    pixelRatio: number,
  ): void {
    this.frame++;
    const scale = camera.zoom * pixelRatio;
    const level = Math.min(levelFor(scale), MAX_LEVEL);
    if (level !== this.level || marks !== this.marks) {
      for (const chunk of this.chunks.values()) release(chunk);
      this.chunks.clear();
      this.level = level;
      this.marks = marks;
    }
    const { centre, viewport } = camera;
    const originX = (viewport.width / 2) * pixelRatio - centre.x * scale;
    const originY = (viewport.height / 2) * pixelRatio - centre.y * scale;
    const { minX, minY, maxX, maxY } = visibleTileRange(camera, map, this.range);
    const columns = Math.ceil(map.width / TYRE_CHUNK_TILES);
    const lastColumn = Math.floor(maxX / TYRE_CHUNK_TILES);
    const lastRow = Math.floor(maxY / TYRE_CHUNK_TILES);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalAlpha = 1;
    for (let row = Math.floor(minY / TYRE_CHUNK_TILES); row <= lastRow; row++) {
      for (let column = Math.floor(minX / TYRE_CHUNK_TILES); column <= lastColumn; column++) {
        const chunk = this.update(row * columns + column, column, row, marks, tick);
        chunk.lastShown = this.frame;
        if (!chunk.canvas) continue;
        // Rounding the edges, which neighbours share, leaves no gaps between them.
        const left = Math.round(originX + column * TYRE_CHUNK_TILES * scale);
        const top = Math.round(originY + row * TYRE_CHUNK_TILES * scale);
        const right = Math.round(originX + (column + 1) * TYRE_CHUNK_TILES * scale);
        const bottom = Math.round(originY + (row + 1) * TYRE_CHUNK_TILES * scale);
        context.drawImage(chunk.canvas, left, top, right - left, bottom - top);
      }
    }
    for (const [index, chunk] of this.chunks) {
      if (this.frame - chunk.lastShown < FORGET_FRAMES) continue;
      release(chunk);
      this.chunks.delete(index);
    }
  }

  /** The chunk with every mark that touches it. */
  private update(
    index: number,
    column: number,
    row: number,
    marks: GroundMarks,
    tick: number,
  ): Chunk {
    const { level } = this;
    let chunk = this.chunks.get(index);
    if (!chunk) {
      const size = TYRE_CHUNK_TILES * level;
      const centre = { x: (column + 0.5) * TYRE_CHUNK_TILES, y: (row + 0.5) * TYRE_CHUNK_TILES };
      chunk = {
        canvas: undefined,
        camera: { centre, zoom: level, viewport: { width: size, height: size } },
        seen: 0,
        nextFade: Infinity,
        drawnTick: tick,
        lastShown: this.frame,
      };
      this.chunks.set(index, chunk);
    }
    const target = chunk;
    if (marks.wear >= target.nextFade && tick - target.drawnTick >= FADE_TICKS) {
      if (target.canvas) {
        const context = contextOf(target.canvas);
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.clearRect(0, 0, target.canvas.width, target.canvas.height);
      }
      target.seen = 0;
      target.nextFade = Infinity;
      target.drawnTick = tick;
    }
    if (target.seen === marks.made) return target;
    const first = Math.max(marks.tyres.length - (marks.made - target.seen), 0);
    const nextFade = drawTyreMarks(
      () => {
        const { width, height } = target.camera.viewport;
        target.canvas ??= this.canvasFactory(width, height);
        return contextOf(target.canvas);
      },
      marks,
      target.camera,
      1,
      first,
    );
    target.nextFade = Math.min(target.nextFade, nextFade);
    target.seen = marks.made;
    // Its last mark is gone, or it never had one.
    if (target.nextFade === Infinity) release(target);
    return target;
  }
}

function contextOf(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  // Not through `get2d`: that context has no transparency.
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is not available');
  return context;
}

/** Frees the memory now. Safari otherwise keeps it until garbage collection. */
function release(chunk: Chunk): void {
  if (chunk.canvas) {
    chunk.canvas.width = 0;
    chunk.canvas.height = 0;
  }
  chunk.canvas = undefined;
}
