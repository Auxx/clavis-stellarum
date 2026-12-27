import type { Shell } from '../../game/combat/shells';
import { shellOf } from '../../game/combat/weapons';
import type { ShotFired } from '../../game/events';
import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import { isTileInSight } from '../../game/vision';
import type { Camera } from './camera';
import { SHADOW_INK, SHADOW_OPACITY, SHELL_INK } from './palette';

/** How high a shell gets at the middle of its way, as a share of that way. */
const HEIGHT = 0.22;
/** How far its shadow falls to the lower right for each tile that it is high. */
const SHADOW_FALL = { x: 0.25, y: 0.3 };
/** Half the length and half the width of a shell on the ground, in tiles, and the least of the width in CSS pixels. */
const HALF_LENGTH = 0.24;
const HALF_WIDTH = 0.09;
const LEAST_HALF_WIDTH = 2;
/** How much larger a shell looks at the top of a way of 10 tiles, where it is nearest to the eye. */
const NEARER = 0.25;

/** The part of a quarter of the ring that each of its four arcs leaves open, in radians, at both ends. */
const GAP = 0.22;
/** How far the four ticks reach in from the ring, as a share of its radius. */
const TICK = 0.35;
const SIGN_WIDTH = 2;

/** Whether the player sees a shell: only while they see the place where it will land (AC-UNT-012.6). */
export function isShellShown(
  state: MissionState,
  player: Faction,
  { x, y }: Pick<Shell, 'x' | 'y'>,
  fogHidden = false,
): boolean {
  return fogHidden || isTileInSight(state, player, Math.floor(x), Math.floor(y));
}

/**
 * Whether the player sees the flash of a shot that fires a shell: of their own always, also when they
 * only see the edge of a large building and not its middle, where the shell lands.
 */
export function isShellShotShown(
  state: MissionState,
  player: Faction,
  { faction, toX, toY }: Pick<ShotFired, 'faction' | 'toX' | 'toY'>,
  fogHidden = false,
): boolean {
  return faction === player || isShellShown(state, player, { x: toX, y: toY }, fogHidden);
}

/**
 * Draws the shells in the air: on the ground a sign where each will land, whose inner ring closes as
 * the shell comes down, and over it the shell in an arc, with its shadow under it. The sign is
 * a ring with four ticks, which nothing else on the map has, so it needs no colour. It runs on the ticks
 * and stands still while the mission is paused. Leaves the transform and the opacity changed.
 */
export function drawShells(
  context: CanvasRenderingContext2D,
  state: MissionState,
  player: Faction,
  { centre, zoom, viewport }: Camera,
  alpha: number,
  pixelRatio: number,
  fogHidden = false,
): void {
  if (state.shells.length === 0) return;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  const left = viewport.width / 2 - centre.x * zoom;
  const top = viewport.height / 2 - centre.y * zoom;
  // All signs first, so that none lies over a shell.
  for (const shell of state.shells) {
    if (!isShellShown(state, player, shell, fogHidden)) continue;
    const x = shell.x * zoom + left;
    const y = shell.y * zoom + top;
    const radius = (shellOf(shell.weapon)?.radius ?? 0) * zoom;
    if (!isOnScreen(x, y, radius, viewport)) continue;
    drawSign(context, x, y, radius, 1 - shareOf(shell, state.tick, alpha));
  }
  for (const shell of state.shells) {
    if (!isShellShown(state, player, shell, fogHidden)) continue;
    const share = shareOf(shell, state.tick, alpha);
    const dx = shell.x - shell.fromX;
    const dy = shell.y - shell.fromY;
    const peak = Math.hypot(dx, dy) * HEIGHT;
    const height = peak * 4 * share * (1 - share);
    // Where it is over, on the ground.
    const x = (shell.fromX + dx * share) * zoom + left;
    const y = (shell.fromY + dy * share) * zoom + top;
    const lift = height * zoom;
    if (!isOnScreen(x, y, lift + HALF_LENGTH * 2 * zoom, viewport)) continue;
    const size = 1 + height * NEARER;
    const halfWidth = Math.max(HALF_WIDTH * zoom, LEAST_HALF_WIDTH) * size;
    const halfLength = Math.max(HALF_LENGTH * zoom, LEAST_HALF_WIDTH * 2) * size;
    context.globalAlpha = SHADOW_OPACITY;
    const shadowX = x + lift * SHADOW_FALL.x;
    const shadowY = y + lift * SHADOW_FALL.y;
    oval(context, shadowX, shadowY, halfLength, halfWidth, Math.atan2(dy, dx), SHADOW_INK);
    context.globalAlpha = 1;
    // Its nose points along the arc as it is seen on the screen: up first, and then down.
    const angle = Math.atan2(dy - peak * 4 * (1 - 2 * share), dx);
    oval(context, x, y - lift, halfLength + 1, halfWidth + 1, angle, SHELL_INK.edge);
    oval(context, x, y - lift, halfLength, halfWidth, angle, SHELL_INK.shell);
    const ahead = halfLength * 0.5;
    const tipX = x + Math.cos(angle) * ahead;
    const tipY = y - lift + Math.sin(angle) * ahead;
    oval(context, tipX, tipY, halfLength * 0.4, halfWidth * 0.7, angle, SHELL_INK.tip);
  }
}

/** How much of its way a shell has behind it in a frame, from 0 to 1. */
function shareOf({ firedTick, landTick }: Shell, tick: number, alpha: number): number {
  return Math.min(Math.max((tick + alpha - firedTick) / (landTick - firedTick), 0), 1);
}

/** Strokes the sign, dark under light. `left` is the share of the way that is still to come. */
function drawSign(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  left: number,
): void {
  context.globalAlpha = 1;
  context.beginPath();
  for (let i = 0; i < 4; i++) {
    const quarter = (i * Math.PI) / 2;
    const cos = Math.cos(quarter);
    const sin = Math.sin(quarter);
    context.moveTo(x + cos * radius, y + sin * radius);
    context.lineTo(x + cos * radius * (1 - TICK), y + sin * radius * (1 - TICK));
    const start = quarter + GAP;
    context.moveTo(x + Math.cos(start) * radius, y + Math.sin(start) * radius);
    context.arc(x, y, radius, start, quarter + Math.PI / 2 - GAP);
  }
  const inner = radius * left;
  context.moveTo(x + inner, y);
  context.arc(x, y, inner, 0, Math.PI * 2);
  context.strokeStyle = SHELL_INK.under;
  context.lineWidth = SIGN_WIDTH + 2;
  context.stroke();
  context.strokeStyle = SHELL_INK.sign;
  context.lineWidth = SIGN_WIDTH;
  context.stroke();
}

function oval(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  halfLength: number,
  halfWidth: number,
  angle: number,
  ink: string,
): void {
  context.beginPath();
  context.ellipse(x, y, halfLength, halfWidth, angle, 0, Math.PI * 2);
  context.fillStyle = ink;
  context.fill();
}

function isOnScreen(
  x: number,
  y: number,
  reach: number,
  { width, height }: Camera['viewport'],
): boolean {
  return x + reach >= 0 && x - reach <= width && y + reach >= 0 && y - reach <= height;
}
