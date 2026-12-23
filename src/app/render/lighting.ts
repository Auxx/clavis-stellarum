/** The colour the map takes on during a flare: the light of the star turns redder. */
export const FLARE_TINT = '#ff5a1f';

/**
 * How much of the tint shows at full strength. Low, because it is laid over the terrain
 * only, and units and buildings are drawn over it in their own colours.
 */
export const FLARE_TINT_STRENGTH = 0.22;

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
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalAlpha = Math.min(light, 1) * FLARE_TINT_STRENGTH;
  context.fillStyle = FLARE_TINT;
  context.fillRect(0, 0, width, height);
  context.globalAlpha = 1;
}
