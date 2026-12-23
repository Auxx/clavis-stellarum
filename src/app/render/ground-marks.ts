import { TICK_RATE } from '../../game/clock';
import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import type { UnitType } from '../../game/values';
import { canSee } from '../../game/vision';
import type { Camera } from './camera';
import { blend, blendAngle } from './interpolate';
import { PALETTE } from './palette';
import type { UnitMotion } from './unit-motion';
import { ART_SCALE } from './unit-sprites';

/** How far a vehicle goes from one pair of tyre marks to the next, in tiles. */
export const TYRE_SPACING = 0.16;
/**
 * The most pairs of tyre marks there are, as in the art set. The oldest go first. With 1200, a
 * slow computer without a graphics card draws the whole map half as fast (NF-4.1).
 */
export const TYRE_LIMIT = 420;
/** How long tyre marks last, in seconds of mission time. */
export const TYRE_FADE_SECONDS = 40;
/** In how many steps of opacity tyre marks fade. Those of a step are drawn in one path. */
export const TYRE_STEPS = 5;
const TYRE_OPACITY = 0.3;

/** The most scorch marks there are, as in the art set. */
export const SCORCH_LIMIT = 14;
/** How long scorch marks last, in seconds of mission time. */
export const SCORCH_FADE_SECONDS = 120;

/** The size of the print of one track or wheel along and across the way, in the art set's units. */
const PRINT_LENGTH = 1.3;
const PRINT_WIDTH = 3.6;

/**
 * What each vehicle leaves, in the art set's units: how far the middles of its tracks or
 * wheels are from its own, and the radius of its scorch mark. Infantry leave nothing.
 */
const VEHICLES: Partial<Record<UnitType, { side: number; scorch: number }>> = {
  mainTank: { side: 6.7, scorch: 11 },
  harvester: { side: 7.7, scorch: 13 },
  mobileCamp: { side: 9.2, scorch: 14 },
};

/** The dark patches of a scorch mark: x, y and radius, as shares of its own radius. */
const PATCHES = [
  [0, 0, 0.6],
  [0.43, 0.08, 0.36],
  [-0.35, 0.28, 0.4],
  [-0.29, -0.35, 0.37],
  [0.22, -0.43, 0.34],
  [0.18, 0.43, 0.31],
] as const;
/** The specks thrown out around it. */
const SPECKS = 5;
/** How far anything of a scorch mark reaches, as a share of its radius. */
const SCORCH_REACH = 1.3;

/** The prints of a vehicle's left and right track or wheel. All in tiles. */
export interface TyreMark {
  x: number;
  y: number;
  /** The direction the vehicle faced. */
  cos: number;
  sin: number;
  /** How far each print is from the middle. */
  side: number;
  halfLength: number;
  halfWidth: number;
  /** The tick in which it was made. */
  tick: number;
}

/** A burnt spot where a vehicle was destroyed. In tiles. */
export interface ScorchMark {
  x: number;
  y: number;
  angle: number;
  radius: number;
  tick: number;
}

/** A list with a most number of places. A new entry then takes the place of the oldest. */
class Ring<T> {
  private readonly places: T[] = [];
  /** Where the oldest entry is, once every place is taken. */
  private first = 0;

  constructor(
    readonly limit: number,
    private readonly create: () => T,
  ) {}

  get length(): number {
    return this.places.length;
  }

  /** The entries from the oldest, which is 0, to the newest. */
  at(index: number): T {
    return this.places[(this.first + index) % this.places.length] as T;
  }

  /** The place for a new entry, with old values in it that the caller replaces. */
  add(): T {
    if (this.places.length < this.limit) {
      const place = this.create();
      this.places.push(place);
      return place;
    }
    const place = this.places[this.first] as T;
    this.first = (this.first + 1) % this.limit;
    return place;
  }

  /**
   * How much of an entry is left, from 1 to 0: by its age, and by how many more can be added
   * before it is dropped, so that it has faded when that happens. Never less for a newer one.
   */
  strength(index: number, age: number, lifetime: number): number {
    const room = this.limit - (this.length - 1 - index);
    return Math.min(1 - age / lifetime, room / this.limit);
  }
}

interface Trail {
  /** How far the vehicle had gone when it last left a pair, or would have if it was seen. */
  distance: number;
  /** The last `record` that saw the vehicle. */
  seen: number;
}

/**
 * The marks that vehicles leave on the ground (D-9.16). They are only shown and no part of
 * the mission, so they are kept here, like the explosions. Their age is counted in ticks, so
 * they stand still while the mission is paused.
 */
export class GroundMarks {
  readonly tyres = new Ring<TyreMark>(TYRE_LIMIT, () => ({
    x: 0,
    y: 0,
    cos: 1,
    sin: 0,
    side: 0,
    halfLength: 0,
    halfWidth: 0,
    tick: 0,
  }));
  readonly scorches = new Ring<ScorchMark>(SCORCH_LIMIT, () => ({
    x: 0,
    y: 0,
    angle: 0,
    radius: 0,
    tick: 0,
  }));
  private readonly trails = new Map<number, Trail>();
  private records = 0;

  /** How many vehicles it keeps track of. */
  get followed(): number {
    return this.trails.size;
  }

  /**
   * Call after every tick, once `motion` has recorded it. An enemy leaves tyre marks only
   * while the player sees it, because they would tell where it went.
   */
  record(state: MissionState, motion: UnitMotion, player: Faction): void {
    this.recordScorches(state);
    const { trails } = this;
    const seen = ++this.records;
    let vehicles = 0;
    for (const unit of state.units) {
      const vehicle = VEHICLES[unit.type];
      if (!vehicle) continue;
      vehicles++;
      const distance = motion.distance(unit.id, 1);
      const before = motion.distance(unit.id, 0);
      let trail = trails.get(unit.id);
      if (!trail) {
        trail = { distance: before, seen };
        trails.set(unit.id, trail);
      }
      trail.seen = seen;
      const gone = distance - trail.distance;
      // One that is only nudged stands, and leaves nothing.
      if (Math.abs(gone) < TYRE_SPACING || !motion.moved(unit.id)) continue;
      // Between the two ticks, where it had gone just that far, so that they are evenly spaced.
      const next = trail.distance + Math.sign(gone) * TYRE_SPACING;
      const share = (next - before) / (distance - before);
      const inTick = share >= 0 && share <= 1;
      trail.distance = inTick ? next : distance;
      if (!canSee(state, player, unit)) continue;
      const at = inTick ? share : 1;
      const angle = blendAngle(unit.prevHullAngle, unit.hullAngle, at);
      const scale = ART_SCALE[unit.type];
      const mark = this.tyres.add();
      mark.x = blend(unit.prevX, unit.x, at);
      mark.y = blend(unit.prevY, unit.y, at);
      mark.cos = Math.cos(angle);
      mark.sin = Math.sin(angle);
      mark.side = vehicle.side * scale;
      mark.halfLength = (PRINT_LENGTH / 2) * scale;
      mark.halfWidth = (PRINT_WIDTH / 2) * scale;
      mark.tick = state.tick;
    }
    if (trails.size === vehicles) return;
    for (const [id, trail] of trails) if (trail.seen !== seen) trails.delete(id);
  }

  /** These need no check of what is in sight, like the explosions they are left by. */
  private recordScorches({ events, tick }: MissionState): void {
    for (const event of events) {
      if (event.type !== 'destroyed' || event.kind !== 'unit') continue;
      const vehicle = VEHICLES[event.unitType];
      if (!vehicle) continue;
      const mark = this.scorches.add();
      mark.x = event.x;
      mark.y = event.y;
      // Any angle will do, as long as neighbours differ.
      mark.angle = event.id * 2.4;
      mark.radius = vehicle.scorch * ART_SCALE[event.unitType];
      mark.tick = tick;
    }
  }
}

/**
 * Draws the marks on screen, as they are in this tick. Draw them after the terrain and before
 * the light of a flare, which reddens them with the ground. Leaves the transform changed.
 */
export function drawGroundMarks(
  context: CanvasRenderingContext2D,
  marks: GroundMarks,
  tick: number,
  camera: Camera,
  pixelRatio: number,
): void {
  drawTyreMarks(context, marks.tyres, tick, camera, pixelRatio);
  drawScorchMarks(context, marks.scorches, tick, camera, pixelRatio);
  context.globalAlpha = 1;
}

function drawTyreMarks(
  context: CanvasRenderingContext2D,
  tyres: GroundMarks['tyres'],
  tick: number,
  { centre, zoom, viewport }: Camera,
  pixelRatio: number,
): void {
  const { length } = tyres;
  if (length === 0) return;
  const lifetime = TYRE_FADE_SECONDS * TICK_RATE;
  const middleX = viewport.width / 2;
  const middleY = viewport.height / 2;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.fillStyle = PALETTE.tyreMark;
  // Newer marks are never fainter, so those of one step follow each other.
  let pathStep = 0;
  for (let i = 0; i < length; i++) {
    const mark = tyres.at(i);
    const step = Math.ceil(tyres.strength(i, tick - mark.tick, lifetime) * TYRE_STEPS);
    if (step <= 0) continue;
    const x = (mark.x - centre.x) * zoom + middleX;
    const y = (mark.y - centre.y) * zoom + middleY;
    const reach = (mark.side + mark.halfWidth + mark.halfLength) * zoom;
    if (Math.abs(x - middleX) > middleX + reach || Math.abs(y - middleY) > middleY + reach) {
      continue;
    }
    if (step !== pathStep) {
      if (pathStep > 0) context.fill();
      pathStep = step;
      context.globalAlpha = (TYRE_OPACITY * step) / TYRE_STEPS;
      context.beginPath();
    }
    // Along the way and across it.
    const alongX = mark.cos * mark.halfLength * zoom;
    const alongY = mark.sin * mark.halfLength * zoom;
    const near = (mark.side - mark.halfWidth) * zoom;
    const far = (mark.side + mark.halfWidth) * zoom;
    addPrint(context, x, y, alongX, alongY, -mark.sin, mark.cos, near, far);
    addPrint(context, x, y, alongX, alongY, -mark.sin, mark.cos, -far, -near);
  }
  if (pathStep > 0) context.fill();
}

/** Adds the print of one track or wheel to the path, from `from` to `to` across the way. */
function addPrint(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  alongX: number,
  alongY: number,
  acrossX: number,
  acrossY: number,
  from: number,
  to: number,
): void {
  const fromX = x + acrossX * from;
  const fromY = y + acrossY * from;
  const toX = x + acrossX * to;
  const toY = y + acrossY * to;
  context.moveTo(fromX - alongX, fromY - alongY);
  context.lineTo(fromX + alongX, fromY + alongY);
  context.lineTo(toX + alongX, toY + alongY);
  context.lineTo(toX - alongX, toY - alongY);
  context.closePath();
}

function drawScorchMarks(
  context: CanvasRenderingContext2D,
  scorches: GroundMarks['scorches'],
  tick: number,
  { centre, zoom, viewport }: Camera,
  pixelRatio: number,
): void {
  const lifetime = SCORCH_FADE_SECONDS * TICK_RATE;
  for (let i = 0; i < scorches.length; i++) {
    const mark = scorches.at(i);
    const strength = scorches.strength(i, tick - mark.tick, lifetime);
    if (strength <= 0) continue;
    const x = (mark.x - centre.x) * zoom;
    const y = (mark.y - centre.y) * zoom;
    const reach = mark.radius * SCORCH_REACH * zoom;
    if (Math.abs(x) > viewport.width / 2 + reach || Math.abs(y) > viewport.height / 2 + reach) {
      continue;
    }
    // One unit is the radius of the mark.
    const scale = mark.radius * zoom * pixelRatio;
    const cos = Math.cos(mark.angle) * scale;
    const sin = Math.sin(mark.angle) * scale;
    context.setTransform(
      cos,
      sin,
      -sin,
      cos,
      (x + viewport.width / 2) * pixelRatio,
      (y + viewport.height / 2) * pixelRatio,
    );
    context.globalAlpha = strength;
    for (const [patchX, patchY, radius] of PATCHES) {
      disc(context, patchX, patchY, radius, PALETTE.scorchPatch);
    }
    disc(context, 0, 0, 0.62, PALETTE.scorch);
    disc(context, 0.05, -0.04, 0.34, PALETTE.scorchCore);
    for (let speck = 0; speck < SPECKS; speck++) {
      const angle = speck * 1.3;
      disc(context, Math.cos(angle) * 1.2, Math.sin(angle) * 1.1, 0.08, PALETTE.scorch);
    }
  }
}

function disc(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  ink: string,
): void {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = ink;
  context.fill();
}
