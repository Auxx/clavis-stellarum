import { TICK_RATE } from '../../game/clock';
import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import type { UnitType } from '../../game/values';
import { canSee, sawDestroyed } from '../../game/vision';
import type { Camera } from './camera';
import { blend, blendAngle } from './interpolate';
import { PALETTE } from './palette';
import type { UnitMotion } from './unit-motion';
import { ART_SCALE } from './unit-sprites';

/**
 * How far a vehicle goes from one pair of tyre marks to the next, in tiles. More than the fastest
 * one goes in a tick, because a tick leaves one pair at most.
 */
export const TYRE_SPACING = 0.18;
/**
 * How long tyre marks last in seconds of mission time, while one vehicle drives and while many
 * do. It goes down evenly in between, to keep the number of marks in check.
 */
const TYRE_SECONDS = { one: 30, many: 5 };
/** How many vehicles are many. */
const MANY_VEHICLES = 10;
/** How many steps of opacity tyre marks have, the full one included. */
export const TYRE_STEPS = 5;
export const TYRE_OPACITY = 0.3;
/** The share of its life that a tyre mark has left when it starts to fade (AC-APP-005.6). */
const TYRE_FADE_FROM = 0.25;

/** The most scorch marks there are, as in the art set. */
export const SCORCH_LIMIT = 14;
/** How long scorch marks last, in seconds of mission time. */
const SCORCH_FADE_SECONDS = 120;

/** The size of the print of one track or wheel along and across the way, in the art set's units. */
export const PRINT_LENGTH = 1.3;
export const PRINT_WIDTH = 3.6;

/**
 * What each vehicle leaves, in the art set's units: how far the middles of its tracks or
 * wheels are from its own, and the radius of its scorch mark. A mech walks, so it only leaves the
 * latter. Infantry and workers leave nothing.
 */
const VEHICLES: Partial<Record<UnitType, { side?: number; scorch: number }>> = {
  mainTank: { side: 6.7, scorch: 11 },
  harvester: { side: 7.7, scorch: 13 },
  mobileCamp: { side: 9.2, scorch: 14 },
  scoutVehicle: { side: 5.6, scorch: 9 },
  repairBot: { side: 4.7, scorch: 9 },
  arcBot: { side: 7.1, scorch: 9 },
  mech: { scorch: 12 },
  artillery: { side: 5.7, scorch: 10 },
  shieldCarrier: { side: 6.8, scorch: 11 },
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
  /** The `wear` of all marks when it was made. */
  wear: number;
}

/** A burnt spot where a vehicle was destroyed. In tiles. */
export interface ScorchMark {
  x: number;
  y: number;
  angle: number;
  radius: number;
  tick: number;
}

/** A list whose oldest entries go first. New ones reuse their places. */
class Ring<T> {
  private readonly places: T[] = [];
  /** Where the oldest entry is. */
  private first = 0;
  private count = 0;

  constructor(private readonly create: () => T) {}

  get length(): number {
    return this.count;
  }

  /** The entries from the oldest, which is 0, to the newest. */
  at(index: number): T {
    return this.places[(this.first + index) % this.places.length] as T;
  }

  /** The place for a new entry, with old values in it that the caller replaces. */
  add(): T {
    if (this.count === this.places.length) {
      // A new place goes after the newest entry, so that one must be at the end.
      this.places.push(...this.places.splice(0, this.first), this.create());
      this.first = 0;
    }
    return this.at(this.count++);
  }

  dropOldest(): void {
    this.first = (this.first + 1) % this.places.length;
    this.count--;
  }
}

/** How long tyre marks last while this many vehicles drive, in ticks. */
function tyreLifetime(vehicles: number): number {
  const share = Math.min(Math.max(vehicles - 1, 0) / (MANY_VEHICLES - 1), 1);
  return blend(TYRE_SECONDS.one, TYRE_SECONDS.many, share) * TICK_RATE;
}

interface Trail {
  /** How far the vehicle had gone when it last left a pair, or would have if it was seen. */
  distance: number;
  /** The last `record` that saw the vehicle. */
  seen: number;
}

/**
 * The marks that vehicles leave on the ground (D-9.16). They are only shown and no part of
 * the mission, so they are kept here, like the explosions. They age with the ticks, so they
 * stand still while the mission is paused.
 */
export class GroundMarks {
  readonly tyres = new Ring<TyreMark>(() => ({
    x: 0,
    y: 0,
    cos: 1,
    sin: 0,
    side: 0,
    halfLength: 0,
    halfWidth: 0,
    wear: 0,
  }));
  readonly scorches = new Ring<ScorchMark>(() => ({
    x: 0,
    y: 0,
    angle: 0,
    radius: 0,
    tick: 0,
  }));
  private readonly trails = new Map<number, Trail>();
  private records = 0;
  /**
   * How much of its life a tyre mark that was there from the start has behind it, where 1 is all.
   * It grows faster while many vehicles drive. All marks age by it, so none ever gets stronger
   * again when they stop, and an older mark is never stronger than a newer one.
   */
  private worn = 0;
  private count = 0;

  get wear(): number {
    return this.worn;
  }

  /** How many pairs of tyre marks there have ever been. */
  get made(): number {
    return this.count;
  }

  /** How much is left of a tyre mark, from 1 to 0. */
  tyreStrength(mark: TyreMark): number {
    return 1 - (this.wear - mark.wear);
  }

  /** How many vehicles it keeps track of. */
  get followed(): number {
    return this.trails.size;
  }

  /**
   * Call after every tick, once `motion` has recorded it. An enemy leaves tyre marks only
   * while the player sees it, because they would tell where it went.
   */
  record(state: MissionState, motion: UnitMotion, player: Faction): void {
    this.recordScorches(state, player);
    const { trails } = this;
    const seen = ++this.records;
    let vehicles = 0;
    let driving = 0;
    for (const unit of state.units) {
      const vehicle = VEHICLES[unit.type];
      if (vehicle?.side === undefined) continue;
      vehicles++;
      const distance = motion.distance(unit.id, 1);
      const before = motion.distance(unit.id, 0);
      let trail = trails.get(unit.id);
      if (!trail) {
        trail = { distance: before, seen };
        trails.set(unit.id, trail);
      }
      trail.seen = seen;
      // One that is only nudged stands, and leaves nothing.
      if (!motion.moved(unit.id)) continue;
      const inSight = canSee(state, player, unit);
      // Those out of sight don't count, because how fast marks fade would tell of them.
      if (inSight) driving++;
      const gone = distance - trail.distance;
      if (Math.abs(gone) < TYRE_SPACING) continue;
      // Between the two ticks, where it had gone just that far, so that they are evenly spaced.
      const next = trail.distance + Math.sign(gone) * TYRE_SPACING;
      const share = (next - before) / (distance - before);
      const inTick = share >= 0 && share <= 1;
      trail.distance = inTick ? next : distance;
      if (!inSight) continue;
      const at = inTick ? share : 1;
      const angle = blendAngle(unit.prevHullAngle, unit.hullAngle, at);
      const scale = ART_SCALE[unit.type];
      const mark = this.tyres.add();
      this.count++;
      mark.x = blend(unit.prevX, unit.x, at);
      mark.y = blend(unit.prevY, unit.y, at);
      mark.cos = Math.cos(angle);
      mark.sin = Math.sin(angle);
      mark.side = vehicle.side * scale;
      mark.halfLength = (PRINT_LENGTH / 2) * scale;
      mark.halfWidth = (PRINT_WIDTH / 2) * scale;
      mark.wear = this.wear;
    }
    this.worn += 1 / tyreLifetime(driving);
    while (this.tyres.length > 0 && this.tyreStrength(this.tyres.at(0)) <= 0) {
      this.tyres.dropOldest();
    }
    if (trails.size === vehicles) return;
    for (const [id, trail] of trails) if (trail.seen !== seen) trails.delete(id);
  }

  /** Only where the player saw the end of the vehicle, like the explosions they are left by. */
  private recordScorches(state: MissionState, player: Faction): void {
    const { events, tick } = state;
    for (const event of events) {
      if (event.type !== 'destroyed' || event.kind !== 'unit') continue;
      const vehicle = VEHICLES[event.unitType];
      if (!vehicle || !sawDestroyed(state, player, event)) continue;
      if (this.scorches.length === SCORCH_LIMIT) this.scorches.dropOldest();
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
 * Draws the tyre marks on screen from the one at `first` on, as they are in this tick, and returns the
 * `wear` at which the first of them will look different, or infinity if it drew none. It asks for the
 * context only if there is something to draw. Leaves the transform changed.
 */
export function drawTyreMarks(
  contextOf: () => CanvasRenderingContext2D,
  marks: GroundMarks,
  { centre, zoom, viewport }: Camera,
  pixelRatio: number,
  first = 0,
): number {
  const { tyres } = marks;
  const { length } = tyres;
  const middleX = viewport.width / 2;
  const middleY = viewport.height / 2;
  const scale = zoom * pixelRatio;
  let context: CanvasRenderingContext2D | undefined;
  let nextFade = Infinity;
  // Newer marks are never fainter, so those of one step follow each other.
  let lastStep = 0;
  for (let i = first; i < length; i++) {
    const mark = tyres.at(i);
    const strength = marks.tyreStrength(mark);
    if (strength <= 0) continue;
    // Full, and then the fainter steps below it, down to the last one before nothing.
    const step =
      strength >= TYRE_FADE_FROM
        ? TYRE_STEPS
        : Math.ceil((strength / TYRE_FADE_FROM) * (TYRE_STEPS - 1));
    const x = (mark.x - centre.x) * zoom + middleX;
    const y = (mark.y - centre.y) * zoom + middleY;
    const { side, halfLength, halfWidth } = mark;
    const reach = (side + halfWidth + halfLength) * zoom;
    if (Math.abs(x - middleX) > middleX + reach || Math.abs(y - middleY) > middleY + reach) {
      continue;
    }
    if (!context) {
      context = contextOf();
      context.fillStyle = PALETTE.tyreMark;
    }
    // The strength at which it falls to the next step.
    const fadesAt = (TYRE_FADE_FROM * (step - 1)) / (TYRE_STEPS - 1);
    nextFade = Math.min(nextFade, mark.wear + 1 - fadesAt);
    if (step !== lastStep) {
      lastStep = step;
      context.globalAlpha = (TYRE_OPACITY * step) / TYRE_STEPS;
    }
    // Rectangles and not paths. A path with several prints is a shape that the browser has to
    // work out anew in every frame, and the larger it is on the screen, the longer that takes.
    const cos = mark.cos * scale;
    const sin = mark.sin * scale;
    context.setTransform(cos, sin, -sin, cos, x * pixelRatio, y * pixelRatio);
    context.fillRect(-halfLength, side - halfWidth, halfLength * 2, halfWidth * 2);
    context.fillRect(-halfLength, -side - halfWidth, halfLength * 2, halfWidth * 2);
  }
  if (context) context.globalAlpha = 1;
  return nextFade;
}

/** Draws the scorch marks on screen, as they are in this tick. Leaves the transform changed. */
export function drawScorchMarks(
  context: CanvasRenderingContext2D,
  scorches: GroundMarks['scorches'],
  tick: number,
  { centre, zoom, viewport }: Camera,
  pixelRatio: number,
): void {
  const lifetime = SCORCH_FADE_SECONDS * TICK_RATE;
  for (let i = 0; i < scorches.length; i++) {
    const mark = scorches.at(i);
    // By its age, and by how many more there can be before it is dropped, so that it has faded
    // when that happens.
    const room = SCORCH_LIMIT - (scorches.length - 1 - i);
    const strength = Math.min(1 - (tick - mark.tick) / lifetime, room / SCORCH_LIMIT);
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
  context.globalAlpha = 1;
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
