import { radarWorks } from '../../game/buildings/radar';
import { isFlareOn } from '../../game/economy/flares';
import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import { MINIMAP_INK } from '../render/palette';
import type { CanvasFactory } from '../render/terrain-cache';

/** Why the minimap has nothing to show. */
export type NoSignal = 'flare' | 'greatFlare' | 'fuel';

/**
 * Why the player's radar gives no picture, or undefined while one works (AC-RAD-002.5). Asked of a
 * player who has a finished radar, as the minimap goes with the last one.
 */
export function noSignalReason(state: MissionState, player: Faction): NoSignal | undefined {
  if (radarWorks(state, player)) return undefined;
  if (!isFlareOn(state)) return 'fuel';
  return state.flare?.strength === 'great' ? 'greatFlare' : 'flare';
}

/** How long the noise stays before it moves. */
export const NOISE_MS = 90;

/** The side of the square of noise that is repeated, in CSS pixels, and the length of a speck. */
const SIDE = 128;
const SPECK_LENGTH = 2;
/** How much of the noise is specks. */
const SPECKS = 0.14;

/**
 * The noise of a minimap without a signal (AC-RAD-002.5). One square of it is made once and laid
 * side by side, each time from another place, which costs little and never looks the same.
 */
export class MinimapNoise {
  private square: HTMLCanvasElement | undefined;
  private age = 0;

  constructor(private readonly canvasFactory: CanvasFactory) {}

  /**
   * Draws the noise when it is due to move, or at once if `fresh`. With `still`, it never moves.
   * The size is in CSS pixels. Leaves the transform changed.
   */
  draw(
    context: CanvasRenderingContext2D,
    width: number,
    height: number,
    pixelRatio: number,
    elapsedMs: number,
    still: boolean,
    fresh: boolean,
  ): void {
    this.age += elapsedMs;
    if (!fresh && (still || this.age < NOISE_MS)) return;
    this.age = 0;
    this.square ??= this.newSquare();
    const startX = still ? 0 : -Math.floor(Math.random() * SIDE);
    const startY = still ? 0 : -Math.floor(Math.random() * SIDE);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.imageSmoothingEnabled = false;
    for (let y = startY; y < height; y += SIDE) {
      for (let x = startX; x < width; x += SIDE) context.drawImage(this.square, x, y);
    }
  }

  private newSquare(): HTMLCanvasElement {
    const canvas = this.canvasFactory(SIDE, SIDE);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is not available');
    context.fillStyle = MINIMAP_INK.noise;
    context.fillRect(0, 0, SIDE, SIDE);
    context.fillStyle = MINIMAP_INK.speck;
    for (let i = 0; i < (SIDE * SIDE * SPECKS) / SPECK_LENGTH; i++) {
      context.globalAlpha = Math.random();
      const x = Math.floor(Math.random() * SIDE);
      context.fillRect(x, Math.floor(Math.random() * SIDE), SPECK_LENGTH, 1);
    }
    return canvas;
  }
}
