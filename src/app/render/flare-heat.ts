import { isFlareOn, isHurtByFlare } from '../../game/economy/flares';
import { TICK_RATE } from '../../game/clock';
import type { MissionState } from '../../game/mission';
import type { Unit } from '../../game/units/unit';
import type { Camera } from './camera';
import { blend } from './interpolate';
import { FLARE_INK } from './palette';
import { drawHealthBar } from './selection-marks';

/** Seconds a wave of heat takes to rise and fade. */
export const HEAT_PERIOD = 1.2;
/** How many waves each unit shows, side by side. */
const WAVES = 3;
/** Sizes in CSS pixels, so that the heat reads at every zoom. */
const SPACING = 8;
const RISE = 14;
const WIDTH = 2;
const UNDER_WIDTH = 4;
/** A wave goes this far to each side, and up by this much from one side to the other. */
const SWAY = 2;
const STEP = 4;
const STEPS = 3;

/**
 * How far a wave has risen, from 0 to 1, in the tick and frame it is drawn in. It is the
 * mission's own time, so that the heat stands still while the mission is paused (D-20.5).
 */
export function heatPhase(tick: number, alpha: number, wave: number): number {
  return ((tick + alpha) / TICK_RATE / HEAT_PERIOD + wave / WAVES) % 1;
}

/**
 * Draws heat rising over each of the given units that the flare is hurting, and its health
 * bar if it isn't selected, because a selected unit has one already (AC-ECO-006.4). Pass
 * only the units that are on screen and seen: this doesn't ask. Allocates nothing, because
 * this runs in every frame. Leaves the transform changed.
 */
export function drawFlareHeat(
  context: CanvasRenderingContext2D,
  state: MissionState,
  units: readonly Unit[],
  selected: ReadonlySet<number>,
  camera: Camera,
  alpha: number,
  pixelRatio: number,
): void {
  if (!state.flaresHurtUnits || !isFlareOn(state)) return;
  const { centre, zoom, viewport } = camera;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const unit of units) {
    if (!isHurtByFlare(state, unit)) continue;
    const x = (blend(unit.prevX, unit.x, alpha) - centre.x) * zoom + viewport.width / 2;
    const y = (blend(unit.prevY, unit.y, alpha) - centre.y) * zoom + viewport.height / 2;
    for (let wave = 0; wave < WAVES; wave++) {
      const q = heatPhase(state.tick, alpha, wave);
      const left = x - SPACING + wave * SPACING;
      const bottom = y - q * RISE;
      // It is clear for the first half of its way, and fades in the second.
      context.globalAlpha = Math.min(1, 2 - 2 * q);
      context.beginPath();
      context.moveTo(left - SWAY, bottom);
      for (let step = 1; step <= STEPS; step++) {
        context.lineTo(left + (step % 2 === 0 ? -SWAY : SWAY), bottom - step * STEP);
      }
      // Dark under light, so that it shows on light ground and dark ground alike.
      context.strokeStyle = FLARE_INK.heatUnder;
      context.lineWidth = UNDER_WIDTH;
      context.stroke();
      context.strokeStyle = FLARE_INK.heat;
      context.lineWidth = WIDTH;
      context.stroke();
    }
    context.globalAlpha = 1;
    if (!selected.has(unit.id)) drawHealthBar(context, state, unit, camera, alpha, pixelRatio);
  }
  // As they were, for what is drawn after it.
  context.lineCap = 'butt';
  context.lineJoin = 'miter';
}
