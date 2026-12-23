import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import type { Vision } from '../../game/vision';
import type { Camera } from './camera';
import { FOG_INK } from './palette';
import type { CanvasFactory } from './terrain-cache';

/** How opaque the fog is where the player has never looked, and where they don't look now. */
export const COVERED_ALPHA = 255;
export const DIMMED_ALPHA = 110;

/**
 * Darkens what the player doesn't see (AC-MAP-003.1). The fog is a small canvas with one
 * pixel for each tile, drawn only when what the player sees changes. Each pixel is blended
 * with those round it, and scaled up to the size of the map they run into each other, which
 * gives the fog soft edges without steps.
 */
export class Fog {
  private mask: HTMLCanvasElement | undefined;
  private pixels: ImageData | undefined;
  /** How opaque each tile is before it is blended with those round it. */
  private levels = new Uint8Array(0);
  /** What the mask was drawn from. */
  private drawn: Vision | undefined;
  private version = -1;
  /** Whether the player sees the whole map, so that there is nothing to draw. */
  private isClear = false;

  constructor(
    private readonly canvasFactory: CanvasFactory,
    private readonly player: Faction,
  ) {}

  /** Draws the fog over the map. Leaves the transform changed. */
  draw(
    context: CanvasRenderingContext2D,
    state: MissionState,
    { centre, zoom, viewport }: Camera,
    pixelRatio: number,
  ): void {
    const mask = this.update(state);
    if (this.isClear) return;
    const { width, height } = state.map;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.drawImage(
      mask,
      viewport.width / 2 - centre.x * zoom,
      viewport.height / 2 - centre.y * zoom,
      width * zoom,
      height * zoom,
    );
  }

  /** The mask, drawn anew if what the player sees has changed. */
  private update({ map, vision }: MissionState): HTMLCanvasElement {
    const seen = vision[this.player];
    this.mask ??= this.canvasFactory(map.width, map.height);
    if (seen === this.drawn && seen.version === this.version) return this.mask;
    this.drawn = seen;
    this.version = seen.version;
    // Not through `get2d`: that context has no transparency.
    const context = this.mask.getContext('2d');
    if (!context) throw new Error('Canvas 2D is not available');
    this.pixels ??= this.newPixels(context, map.width, map.height);
    if (this.levels.length !== seen.watchers.length) {
      this.levels = new Uint8Array(seen.watchers.length);
    }
    this.isClear = true;
    for (let i = 0; i < seen.watchers.length; i++) {
      const inSight = (seen.watchers[i] as number) > 0;
      if (!inSight) this.isClear = false;
      this.levels[i] = inSight ? 0 : seen.revealed[i] ? DIMMED_ALPHA : COVERED_ALPHA;
    }
    if (this.isClear) return this.mask;
    this.blend(this.pixels.data, map.width, map.height);
    context.putImageData(this.pixels, 0, 0);
    return this.mask;
  }

  /**
   * Makes each pixel as opaque as its tile and the 8 round it on average, the nearer ones
   * counting more. Past the edge of the map, the tile at the edge counts again.
   */
  private blend(data: Uint8ClampedArray, width: number, height: number): void {
    const { levels } = this;
    for (let y = 0; y < height; y++) {
      const row = y * width;
      const above = y > 0 ? row - width : row;
      const below = y < height - 1 ? row + width : row;
      for (let x = 0; x < width; x++) {
        const left = x > 0 ? x - 1 : x;
        const right = x < width - 1 ? x + 1 : x;
        const sum =
          across(levels, above, left, x, right) +
          2 * across(levels, row, left, x, right) +
          across(levels, below, left, x, right);
        data[(row + x) * 4 + 3] = sum / 16;
      }
    }
  }

  /** The pixels of the mask in the colour of the fog. Only how opaque they are changes. */
  private newPixels(context: CanvasRenderingContext2D, width: number, height: number): ImageData {
    const pixels = context.createImageData(width, height);
    for (let i = 0; i < pixels.data.length; i += 4) pixels.data.set(FOG_INK, i);
    return pixels;
  }
}

/** Three tiles of a row, the middle one counting twice. */
function across(levels: Uint8Array, row: number, left: number, x: number, right: number): number {
  return (
    (levels[row + left] as number) +
    2 * (levels[row + x] as number) +
    (levels[row + right] as number)
  );
}
