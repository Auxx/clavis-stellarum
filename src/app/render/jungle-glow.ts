import type { MapData } from '../../game/map/map-data';
import { type Camera, type TileRange, visibleTileRange } from './camera';
import { lightsOf } from './jungle-art';
import { JUNGLE_INK } from './palette';
import type { CanvasFactory } from './terrain-cache';

/** How far the glow of a plant reaches from its middle, in tiles. */
export const GLOW_REACH = 0.34;
/**
 * The rings of a glow from the outside in: how large each is against its reach, and how opaque on its own.
 * Together they stay dimmer than what tells the player something (AC-MAP-005.3).
 */
export const GLOW_RINGS = [
  { size: 1, opacity: 0.08 },
  { size: 0.7, opacity: 0.1 },
  { size: 0.44, opacity: 0.14 },
  { size: 0.18, opacity: 0.5 },
] as const;

/** The side of the picture of a glow, in pixels, about as large as it gets on a phone's sharp screen. */
const PICTURE_PIXELS = 96;

/** How long one pulse takes, in seconds of the mission. */
export const GLOW_SECONDS = 7;
/** How strong a glow is at the faintest of its pulse, and where it stands still. The most is 1. */
const FAINTEST = 0.45;
export const STILL_GLOW = 0.75;

/** How strong a glow is at a time in seconds that is `start` into its pulse at the beginning. */
export function glowStrength(seconds: number, start: number): number {
  const wave = Math.sin((seconds / GLOW_SECONDS + start) * 2 * Math.PI);
  return FAINTEST + ((1 - FAINTEST) * (1 + wave)) / 2;
}

/**
 * Draws the glow of a jungle (AC-MAP-005.3). It is apart from the terrain, which is kept from frame to
 * frame, because it pulses. A light is a small picture that is drawn stronger or fainter, so that a frame
 * paints little more than what glows. Two layers over the whole screen were tried
 * first, and cost far more (D-53.25).
 */
export class JungleGlow {
  /** One picture for each colour, made when it is first needed. */
  private pictures: HTMLCanvasElement[] | undefined;
  private readonly range: TileRange = { minX: 0, minY: 0, maxX: 0, maxY: 0 };

  constructor(private readonly canvasFactory: CanvasFactory) {}

  /** Draws it at a time in seconds, or standing still without one. Leaves the transform changed. */
  draw(
    context: CanvasRenderingContext2D,
    map: MapData,
    camera: Camera,
    pixelRatio: number,
    seconds?: number,
  ): void {
    const lights = lightsOf(map);
    if (lights.length === 0) return;
    const pictures = (this.pictures ??= JUNGLE_INK.glow.map((ink) => this.makePicture(ink)));
    const { centre, zoom, viewport } = camera;
    const { minX, minY, maxX, maxY } = visibleTileRange(camera, map, this.range);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    // The range has a tile more on every side, from which a light can reach onto the screen.
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const light = lights[y * map.width + x];
        const picture = light && pictures[light.colour];
        if (!picture) continue;
        const reach = GLOW_REACH * light.scale * zoom;
        context.globalAlpha =
          seconds === undefined ? STILL_GLOW : glowStrength(seconds, light.start);
        context.drawImage(
          picture,
          (light.x - centre.x) * zoom + viewport.width / 2 - reach,
          (light.y - centre.y) * zoom + viewport.height / 2 - reach,
          reach * 2,
          reach * 2,
        );
      }
    }
    context.globalAlpha = 1;
  }

  private makePicture(ink: string): HTMLCanvasElement {
    const canvas = this.canvasFactory(PICTURE_PIXELS, PICTURE_PIXELS);
    // Not through `get2d`: that context has no transparency.
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is not available');
    const middle = PICTURE_PIXELS / 2;
    context.fillStyle = ink;
    for (const { size, opacity } of GLOW_RINGS) {
      context.globalAlpha = opacity;
      context.beginPath();
      context.arc(middle, middle, size * middle, 0, 2 * Math.PI);
      context.fill();
    }
    return canvas;
  }
}
