import type { Building } from '../../game/buildings/building';
import { TICK_RATE } from '../../game/clock';
import { isHurtByFlare } from '../../game/economy/flares';
import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import { repairedBy } from '../../game/units/repair';
import { isUnit, type Unit } from '../../game/units/unit';
import { UNIT_RADIUS } from '../../game/units/unit-sizes';
import { VALUES } from '../../game/values';
import { canSee } from '../../game/vision';
import { busySignSize } from './busy-signs';
import type { Camera } from './camera';
import { blend, blendAngle } from './interpolate';
import { INTERFACE_INK, REPAIR_INK } from './palette';
import {
  BAR_HEIGHT,
  drawBuildingHealthBar,
  drawHealthBar,
  unitBarRise,
  unitBarWidth,
} from './selection-marks';
import { REPAIR_CLAW, TOP_OFFSET } from './unit-sprites';

/** Seconds a spark flies before the next one takes its place. */
const SPARK_SECONDS = 0.3;
const SPARKS = 5;
/** How far a spark flies from the claw and how long it is at first, in tiles. */
const FLIGHT = 0.28;
const LENGTH = 0.14;
/** Sparks fly this far to each side of where the arm points, in radians. */
const SPREAD = 1.3;
/** In CSS pixels. */
const SPARK_WIDTH = 1.5;
const SPARK_UNDER_WIDTH = 3.5;
/** Between the sign of a vehicle and its health bar, and from the corner of a building. */
const SIGN_GAP = 2;
/** A vehicle this far outside the screen, in tiles, can't have a sign or bar that reaches in. */
const MARK_REACH = 1.5;

/** What is being repaired, so that each is marked once. Reused in every frame. */
const repaired = new Set<Unit | Building>();

/**
 * Shows each repair that is going on (AC-UNT-008.6): sparks at the claw of the bot, and on
 * what it repairs a sign and the health bar, if it isn't selected and so has one already.
 * The bot and its target each show only if the player sees them, or the fog is hidden.
 *
 * The sparks follow the mission's own time, so that they stand still while it is paused
 * (D-20.5). Allocates nothing for each unit. Leaves the transform changed.
 */
export function drawRepairs(
  context: CanvasRenderingContext2D,
  state: MissionState,
  faction: Faction,
  selected: ReadonlySet<number>,
  camera: Camera,
  alpha: number,
  pixelRatio: number,
  fogHidden: boolean,
): void {
  repaired.clear();
  const lives = (state.tick + alpha) / TICK_RATE / SPARK_SECONDS;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.lineCap = 'round';
  for (const bot of state.units) {
    if (bot.type !== 'repairBot') continue;
    const target = repairedBy(state, bot);
    if (!target) continue;
    if (fogHidden || canSee(state, faction, target)) repaired.add(target);
    if (fogHidden || canSee(state, faction, bot)) drawSparks(context, bot, camera, alpha, lives);
  }
  context.globalAlpha = 1;
  // Over the sparks, which would hide them.
  for (const target of repaired) {
    if (isUnit(target)) {
      const isHurt = isHurtByFlare(state, target);
      markVehicle(context, state, target, isHurt, selected, camera, alpha, pixelRatio);
    } else markBuilding(context, state, target, selected, camera, pixelRatio);
  }
  repaired.clear();
  // As it was, for what is drawn after it.
  context.lineCap = 'butt';
}

/** Draws a few short strokes that fly from a bot's claw and fade. */
function drawSparks(
  context: CanvasRenderingContext2D,
  bot: Unit,
  { centre, zoom, viewport }: Camera,
  alpha: number,
  lives: number,
): void {
  const heading = blendAngle(bot.prevHullAngle, bot.hullAngle, alpha);
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  // The arm is in the top layer of the sprite, which is moved by this.
  const x =
    blend(bot.prevX, bot.x, alpha) + REPAIR_CLAW.x * cos - REPAIR_CLAW.y * sin + TOP_OFFSET.hull.x;
  const y =
    blend(bot.prevY, bot.y, alpha) + REPAIR_CLAW.x * sin + REPAIR_CLAW.y * cos + TOP_OFFSET.hull.y;
  const clawX = (x - centre.x) * zoom + viewport.width / 2;
  const clawY = (y - centre.y) * zoom + viewport.height / 2;
  const reach = (FLIGHT + LENGTH) * zoom;
  if (
    clawX + reach < 0 ||
    clawX - reach > viewport.width ||
    clawY + reach < 0 ||
    clawY - reach > viewport.height
  ) {
    return;
  }
  for (let spark = 0; spark < SPARKS; spark++) {
    // Spread out in time by the spark and the bot, so that no two bots flicker alike.
    const life = lives + spark / SPARKS + bot.id * 0.618;
    const age = life % 1;
    // Another way every time, though nothing is random.
    const way = (Math.floor(life) * 0.618 + spark * 0.382) % 1;
    const angle = heading + (way * 2 - 1) * SPREAD;
    const from = age * FLIGHT * zoom;
    const to = from + (1 - age) * LENGTH * zoom;
    context.globalAlpha = 1 - age;
    context.beginPath();
    context.moveTo(clawX + Math.cos(angle) * from, clawY + Math.sin(angle) * from);
    context.lineTo(clawX + Math.cos(angle) * to, clawY + Math.sin(angle) * to);
    context.strokeStyle = REPAIR_INK.sparkUnder;
    context.lineWidth = SPARK_UNDER_WIDTH;
    context.stroke();
    context.strokeStyle = REPAIR_INK.spark;
    context.lineWidth = SPARK_WIDTH;
    context.stroke();
  }
}

/** Marks a vehicle: its health bar, and the sign left of the bar. */
function markVehicle(
  context: CanvasRenderingContext2D,
  state: MissionState,
  unit: Unit,
  isHurt: boolean,
  selected: ReadonlySet<number>,
  camera: Camera,
  alpha: number,
  pixelRatio: number,
): void {
  const { centre, zoom, viewport } = camera;
  const x = blend(unit.prevX, unit.x, alpha);
  const y = blend(unit.prevY, unit.y, alpha);
  if (
    Math.abs(x - centre.x) > viewport.width / 2 / zoom + MARK_REACH ||
    Math.abs(y - centre.y) > viewport.height / 2 / zoom + MARK_REACH
  ) {
    return;
  }
  // The heat over a unit that a flare is hurting comes with the bar too.
  if (!selected.has(unit.id) && !isHurt)
    drawHealthBar(context, state, unit, camera, alpha, pixelRatio);
  const radius = busySignSize(zoom, 2 * UNIT_RADIUS[unit.type]) / 2;
  const left = (x - centre.x) * zoom + viewport.width / 2 - unitBarWidth(unit.type, zoom) / 2;
  const top = (y - centre.y) * zoom + viewport.height / 2 - unitBarRise(unit.type, zoom);
  drawSign(context, left - SIGN_GAP - radius, top + BAR_HEIGHT / 2, radius, pixelRatio);
}

/** Marks a building: its health bar, and the sign in its upper left corner. */
function markBuilding(
  context: CanvasRenderingContext2D,
  state: MissionState,
  building: Building,
  selected: ReadonlySet<number>,
  camera: Camera,
  pixelRatio: number,
): void {
  const { centre, zoom, viewport } = camera;
  // Not through `footprintOf`, which allocates.
  const { width, height } = VALUES.buildings[building.type].size;
  const left = (building.x - centre.x) * zoom + viewport.width / 2;
  const top = (building.y - centre.y) * zoom + viewport.height / 2;
  // A tile to spare, for the bar above it.
  if (
    left + width * zoom < -zoom ||
    left > viewport.width + zoom ||
    top + height * zoom < -zoom ||
    top > viewport.height + zoom
  ) {
    return;
  }
  if (!selected.has(building.id))
    drawBuildingHealthBar(context, state, building, camera, pixelRatio);
  // The busy spinner has the upper right corner.
  const radius = busySignSize(zoom, Math.min(width, height)) / 2;
  const inset = Math.min(SIGN_GAP, radius / 2);
  drawSign(context, left + inset + radius, top + inset + radius, radius, pixelRatio);
}

/** Draws a wrench on a dark disc, round a place in CSS pixels. */
function drawSign(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  pixelRatio: number,
): void {
  context.setTransform(pixelRatio, 0, 0, pixelRatio, x * pixelRatio, y * pixelRatio);
  context.lineCap = 'round';
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.fillStyle = INTERFACE_INK.busyDisc;
  context.fill();
  context.strokeStyle = REPAIR_INK.sign;
  context.lineWidth = Math.max(radius * 0.24, 1);
  // Its handle, from the lower left.
  context.beginPath();
  context.moveTo(-radius * 0.45, radius * 0.45);
  context.lineTo(0, 0);
  context.stroke();
  // Its jaw, open to the upper right.
  context.beginPath();
  context.arc(radius * 0.2, -radius * 0.2, radius * 0.3, -Math.PI / 4 + 0.8, Math.PI * 1.75 - 0.8);
  context.stroke();
}
