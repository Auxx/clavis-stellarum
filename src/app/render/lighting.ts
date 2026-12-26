/** The colour the map takes on during a flare: the light of the star turns redder. */
export const FLARE_TINT = '#ff5a1f';

/**
 * How much of the tint shows at full strength. Low, because it is laid over the terrain
 * only, and units and buildings are drawn over it in their own colours.
 */
export const FLARE_TINT_STRENGTH = 0.22;

/** What lies over the terrain of a map near the dark side, and how much of it shows (AC-ENC-003.2). */
export const DUSK_TINT = '#101b38';
export const DUSK_TINT_STRENGTH = 0.42;

/**
 * Darkens the canvas on a map near the dark side. Draw it after the terrain and before anything on it,
 * so that units and buildings keep their own colours and stand out.
 */
export function drawDusk(
  context: CanvasRenderingContext2D,
  dark: boolean,
  width: number,
  height: number,
): void {
  if (dark) tint(context, DUSK_TINT, DUSK_TINT_STRENGTH, width, height);
}

/**
 * Tints the canvas for a flare. `light` goes from 0 to 1 (see `flareLight`), so the light
 * fades in and out (AC-ECO-005.3). Draw it after the terrain and before anything on it.
 */
export function drawFlareLight(
  context: CanvasRenderingContext2D,
  light: number,
  width: number,
  height: number,
): void {
  if (light <= 0) return;
  tint(context, FLARE_TINT, Math.min(light, 1) * FLARE_TINT_STRENGTH, width, height);
}

/** Lays a colour over the whole canvas. */
function tint(
  context: CanvasRenderingContext2D,
  colour: string,
  opacity: number,
  width: number,
  height: number,
): void {
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalAlpha = opacity;
  context.fillStyle = colour;
  context.fillRect(0, 0, width, height);
  context.globalAlpha = 1;
}
