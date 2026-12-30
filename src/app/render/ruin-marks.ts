import type { Ruin } from '../../game/buildings/ruins';
import { VALUES } from '../../game/values';
import { BUILDING_STEPS, type BuildingSpriteCache } from './building-sprites';
import type { Camera } from './camera';
import { levelFor } from './sprite-cache';

/**
 * Draws what is left of each destroyed head office on screen, on the ground (AC-BLD-011.4). Leaves the
 * transform changed. It is called every frame, and allocates nothing once the sprite is there.
 */
export function drawRuinMarks(
  context: CanvasRenderingContext2D,
  ruins: readonly Ruin[],
  { centre, zoom, viewport }: Camera,
  pixelRatio: number,
  sprites: BuildingSpriteCache,
): void {
  const scale = zoom * pixelRatio;
  const level = levelFor(scale);
  const ratio = scale / level;
  for (const { type, faction, x, y } of ruins) {
    const { width, height } = VALUES.buildings[type].size;
    const left = (x - centre.x) * zoom + viewport.width / 2;
    const top = (y - centre.y) * zoom + viewport.height / 2;
    if (left > viewport.width || top > viewport.height) continue;
    if (left + width * zoom < 0 || top + height * zoom < 0) continue;
    const sprite = sprites.get(level, type, faction, BUILDING_STEPS, 'full', 'ruin');
    const middleX = (left + (width * zoom) / 2) * pixelRatio;
    const middleY = (top + (height * zoom) / 2) * pixelRatio;
    context.setTransform(ratio, 0, 0, ratio, middleX, middleY);
    context.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
  }
}
