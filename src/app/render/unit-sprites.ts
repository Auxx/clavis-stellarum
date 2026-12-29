import { harvesterLoadOf, type WithBonuses } from '../../game/bonuses';
import { TICK_RATE } from '../../game/clock';
import { isDark } from '../../game/combat/shields';
import { hasTurret, isCharged } from '../../game/combat/weapons';
import type { Side } from '../../game/faction';
import { isCalm, type Unit } from '../../game/units/unit';
import { DEPLOY_TICKS } from '../../game/units/mech';
import { isInfantry } from '../../game/units/unit-traits';
import { MUTATIONS, type Mutation, type UnitType } from '../../game/values';
import {
  ARC_INK,
  BEAST_INK,
  MARK_INK,
  PALETTE,
  SHADOW_INK,
  SIDE_SHADES,
  UNIT_INK,
} from './palette';
import { lungeReach } from './recoil';
import type { SpriteArt, SpriteKey, SpriteLayer, SpritePart } from './sprite-cache';

/**
 * Units are drawn after the art set (`prototypes/art-set/`) (D-9): flat shapes
 * with no outlines, seen from above. They point right, and the renderer rotates
 * the cached sprite. The sizes below are in tiles.
 *
 * Light comes from the upper left and shadows fall to the lower right (D-9.3),
 * whichever way a unit faces. A sprite that turns would turn its light and shadow
 * with it, so each sprite is split into layers that the renderer places on its own:
 *
 * - `shadow` is the silhouette in one colour. It is rotated with the unit, but
 *   moved by a fixed offset on the screen.
 * - `shade` holds the darkest shade, under a body of the same shape, and what is
 *   lowest. It is moved a little towards the lower right, so that a
 *   dark edge shows on the side away from the light.
 * - `body` holds the middle shade and most neutral parts, and stays where the unit is.
 * - `top` holds the lightest shade, the parts that catch the light. It is rotated
 *   with the unit, but moved a little towards the upper left, as if raised.
 * - `glow` is the bed of a harvester at the lightest of its pulse. It lies on the body, and the
 *   renderer changes its opacity.
 *
 * Nothing in the darkest or the lightest shade may lie on one side of a unit only,
 * because that side would turn away from the light, or towards it.
 *
 * Legs, tracks and wheels are the unit's `gear`, a part of its own with frames, which is
 * drawn under the hull (D-9.15). It has only a shade layer. Its shadow, which doesn't
 * move, is in the hull's.
 *
 * The turret of a tank, a scout vehicle or a deployed mech is a sprite of its own (D-9.5), so it can turn on
 * its own, and it is raised higher. Its gun is one too, drawn under it and turned with it, so
 * that the renderer can move it back when it fires.
 */

/** Where a layer is moved from the unit's place, in tiles on the screen. */
export const SHADOW_OFFSET: Record<SpritePart, { x: number; y: number }> = {
  gear: { x: 0.09, y: 0.11 },
  hull: { x: 0.09, y: 0.11 },
  gun: { x: 0.13, y: 0.16 },
  turret: { x: 0.13, y: 0.16 },
  mark: { x: 0, y: 0 },
};
export const SHADE_OFFSET: Record<SpritePart, { x: number; y: number }> = {
  gear: { x: 0.03, y: 0.04 },
  hull: { x: 0.03, y: 0.04 },
  gun: { x: 0.03, y: 0.04 },
  turret: { x: 0.03, y: 0.04 },
  mark: { x: 0, y: 0 },
};
export const TOP_OFFSET: Record<SpritePart, { x: number; y: number }> = {
  gear: { x: -0.03, y: -0.03 },
  hull: { x: -0.03, y: -0.03 },
  gun: { x: -0.05, y: -0.05 },
  turret: { x: -0.05, y: -0.05 },
  mark: { x: 0, y: 0 },
};

/** The parts of a unit over its gear, from the lowest. Only some have a turret and a gun. */
export function unitParts(
  unit: Pick<Unit, 'type' | 'deployed'>,
): readonly ('hull' | 'gun' | 'turret')[] {
  return hasTurret(unit) ? TURRETED_PARTS : HULL_ONLY;
}
// Shared, because the renderer asks for every unit in every frame.
const HULL_ONLY = ['hull'] as const;
const TURRETED_PARTS = ['hull', 'gun', 'turret'] as const;

/** Whether the unit is several people: a squad of soldiers, whose number shown varies, or workers. */
export function isSquad(type: UnitType): boolean {
  return isInfantry(type) || type === 'workers';
}

/** Whether the unit is an animal that Shinsei steers or grew. It isn't wildlife. */
function isBeast(type: UnitType): boolean {
  return type === 'tamedBeast' || type === 'chimera';
}

/** Whether the unit walks, and so stands with its legs still when it stops. */
function hasLegs(type: UnitType): boolean {
  return isSquad(type) || isBeast(type) || type === 'mech' || type === 'nipper' || type === 'slab';
}

/** A mutation's bit in the number of a set of them. */
function bitOf(mutation: Mutation): number {
  return 1 << MUTATIONS.indexOf(mutation);
}

/**
 * The mutations of a unit as one number, the same whatever order it got them in. It is what tells
 * their sprites apart. Allocates nothing, because the renderer asks for every unit in every frame.
 */
export function mutationBits({ living }: Pick<Unit, 'living'>): number {
  if (!living) return 0;
  let bits = 0;
  for (const mutation of living.mutations) bits |= bitOf(mutation);
  return bits;
}

const THICK_SKIN = bitOf('thickSkin');
const STRONG_MUSCLES = bitOf('strongMuscles');
const QUICK_LEGS = bitOf('quickLegs');
const FAST_HEALING = bitOf('fastHealing');

/** Those of a set of mutations that change how the legs look, so that there are fewer sprites. */
export function gearBits(bits: number): number {
  return bits & (STRONG_MUSCLES | QUICK_LEGS);
}

/**
 * How much farther the sprites of a part reach with these mutations, in tiles. Only longer legs need
 * much, and all that isn't needed takes memory in every sprite.
 */
function mutatedReach(part: SpriteKey['part'], bits: number): number {
  if (part === 'gear') return bits & QUICK_LEGS ? 0.7 : bits ? 0.05 : 0;
  return bits & QUICK_LEGS ? 0.25 : 0;
}

/** How much farther a unit with these mutations shows from its centre than others, in tiles. */
export function mutatedMargin(bits: number): number {
  return bits & QUICK_LEGS ? 0.5 : 0;
}

/** How far a unit's own sprite reaches from its centre, in tiles. */
const UNIT_REACH: Record<UnitType, number> = {
  rifleInfantry: 0.9,
  rocketInfantry: 0.9,
  mainTank: 0.85,
  harvester: 0.9,
  mobileCamp: 1.2,
  scoutVehicle: 0.65,
  repairBot: 0.8,
  arcBot: 0.75,
  // As far as the gun of a deployed one.
  mech: 1.1,
  artillery: 1.1,
  nipper: 0.45,
  slab: 1.4,
  augmentedTrooper: 0.9,
  tamedBeast: 0.8,
  chimera: 1.75,
  shieldCarrier: 0.8,
  workers: 0.9,
};

/** The same for its gear, which is smaller, so that the frames take less memory. */
const GEAR_REACH: Record<UnitType, number> = {
  rifleInfantry: 0.65,
  rocketInfantry: 0.65,
  mainTank: 0.6,
  harvester: 0.75,
  mobileCamp: 0.75,
  scoutVehicle: 0.5,
  repairBot: 0.45,
  arcBot: 0.6,
  mech: 0.7,
  artillery: 0.5,
  nipper: 0.45,
  slab: 0.95,
  augmentedTrooper: 0.65,
  tamedBeast: 0.55,
  chimera: 1.5,
  shieldCarrier: 0.6,
  workers: 0.65,
};

/** The same for a turret without its gun, which makes up for the gun's own images. */
const TURRET_REACH = 0.45;
/** That of a mech is all of it at first, with its two guns. */
const MECH_TURRET_REACH = 0.7;

/** Whose gear a unit is drawn with. All squads have the same legs. */
export const GEAR_TYPE: Record<UnitType, UnitType> = {
  rifleInfantry: 'rifleInfantry',
  rocketInfantry: 'rifleInfantry',
  mainTank: 'mainTank',
  harvester: 'harvester',
  mobileCamp: 'mobileCamp',
  scoutVehicle: 'scoutVehicle',
  repairBot: 'repairBot',
  arcBot: 'arcBot',
  mech: 'mech',
  artillery: 'artillery',
  nipper: 'nipper',
  slab: 'slab',
  augmentedTrooper: 'rifleInfantry',
  tamedBeast: 'tamedBeast',
  chimera: 'chimera',
  shieldCarrier: 'shieldCarrier',
  workers: 'rifleInfantry',
};

/**
 * How high above a unit the mark of an enemy is, to its middle, in tiles. It clears a
 * vehicle's hull whichever way that faces. A weapon that points up may reach under it:
 * any higher, and the mark would seem to belong to another unit.
 */
export const MARK_HEIGHT: Record<UnitType, number> = {
  rifleInfantry: 0.8,
  rocketInfantry: 0.8,
  mainTank: 0.9,
  harvester: 1.1,
  mobileCamp: 1.2,
  scoutVehicle: 0.9,
  repairBot: 1.05,
  arcBot: 1,
  mech: 1.05,
  artillery: 1.1,
  nipper: 0.65,
  slab: 1.35,
  augmentedTrooper: 0.8,
  tamedBeast: 1.05,
  chimera: 1.95,
  shieldCarrier: 1.05,
  workers: 0.8,
};
export const MARK_REACH = 0.3;

/** Tiles per unit of the art set, by unit type. Soldiers are drawn larger than the tank's scale. */
export const ART_SCALE: Record<UnitType, number> = {
  rifleInfantry: 0.055,
  rocketInfantry: 0.055,
  mainTank: 0.05,
  harvester: 0.05,
  mobileCamp: 0.06,
  scoutVehicle: 0.05,
  repairBot: 0.05,
  arcBot: 0.05,
  mech: 0.05,
  artillery: 0.05,
  nipper: 0.05,
  // Smaller, so that its head doesn't cover what it bites.
  slab: 0.042,
  augmentedTrooper: 0.055,
  tamedBeast: 0.05,
  chimera: 0.075,
  shieldCarrier: 0.05,
  workers: 0.055,
};

/**
 * How far from a unit's centre anything of it can show, in tiles: its sprite
 * with its shadow, moved forward if it is an animal that attacks, and the mark of
 * an enemy. A unit farther than this from the screen can be skipped.
 */
export const UNIT_MARGIN: Record<UnitType, number> = Object.fromEntries(
  (Object.keys(UNIT_REACH) as UnitType[]).map((type) => [
    type,
    Math.max(
      UNIT_REACH[type] + lungeReach(type) * ART_SCALE[type] + 0.2,
      MARK_HEIGHT[type] + MARK_REACH,
    ),
  ]),
) as Record<UnitType, number>;

interface Slot {
  x: number;
  y: number;
}

/** Where each soldier of a squad stands, in tiles from the squad's centre, by the number shown. */
const SLOTS: readonly (readonly Slot[])[] = [
  [],
  [{ x: 0, y: 0 }],
  [
    { x: 0.1, y: -0.22 },
    { x: 0.1, y: 0.22 },
  ],
  [
    { x: 0.22, y: 0 },
    { x: -0.14, y: -0.28 },
    { x: -0.14, y: 0.28 },
  ],
  [
    { x: 0.3, y: 0 },
    { x: -0.05, y: -0.3 },
    { x: -0.05, y: 0.3 },
    { x: -0.4, y: 0 },
  ],
];

/** The places soldiers stand in, for a squad that shows this many (1 to 4). */
export function soldierSlots(soldiers: number): readonly Slot[] {
  return SLOTS[Math.min(Math.max(soldiers, 0), 4)] ?? [];
}

/**
 * Where each weapon's muzzle is from the middle of the vehicle, or of a soldier, in the art
 * set's units. The weapons are drawn to end here.
 */
const MUZZLE_ART = {
  rifleInfantry: { x: 7.8, y: 1.8 },
  rocketInfantry: { x: 10, y: 2.8 },
  mainTank: { x: 16.4, y: 0 },
  scoutVehicle: { x: 8.8, y: 0 },
  arcBot: { x: 11.6, y: 0 },
  mech: { x: 11.5, y: 8 },
  deployedMech: { x: 20, y: 0 },
  artillery: { x: 20, y: 0 },
  augmentedTrooper: { x: 7.8, y: 1.8 },
} as const;

type ShapeLayer = Exclude<SpriteLayer, 'shadow'>;

/**
 * Draws shapes for one layer of a sprite. Shapes are written in the art set's
 * units, which `scale` turns into tiles, and each says which layer it belongs to.
 * The brush of the shadow layer draws all of them in one colour.
 */
class Brush {
  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly layer: SpriteLayer,
    /** Tiles per unit of the art set. */
    private readonly scale: number,
    private x = 0,
    private y = 0,
  ) {}

  /** A brush for the same layer that draws around a point, in tiles. */
  at(x: number, y: number): Brush {
    return new Brush(this.context, this.layer, this.scale, x, y);
  }

  rect(
    layer: ShapeLayer,
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number | number[],
    colour: string,
  ): void {
    if (!this.paint(layer, colour)) return;
    const { context, scale: k } = this;
    context.beginPath();
    const r = typeof radius === 'number' ? radius * k : radius.map((corner) => corner * k);
    context.roundRect(this.x + x * k, this.y + y * k, w * k, h * k, r);
    context.fill();
  }

  disc(layer: ShapeLayer, x: number, y: number, radius: number, colour: string): void {
    if (!this.paint(layer, colour)) return;
    const { context, scale: k } = this;
    context.beginPath();
    context.arc(this.x + x * k, this.y + y * k, radius * k, 0, Math.PI * 2);
    context.fill();
  }

  oval(layer: ShapeLayer, x: number, y: number, rx: number, ry: number, colour: string): void {
    if (!this.paint(layer, colour)) return;
    const { context, scale: k } = this;
    context.beginPath();
    context.ellipse(this.x + x * k, this.y + y * k, rx * k, ry * k, 0, 0, Math.PI * 2);
    context.fill();
  }

  /** A line with straight ends that bends at each point. */
  line(layer: ShapeLayer, colour: string, width: number, ...points: [number, number][]): void {
    points.forEach(([x, y], i) => {
      const next = points[i + 1];
      if (!next) return;
      const dx = next[0] - x;
      const dy = next[1] - y;
      const across = width / 2 / Math.hypot(dx, dy);
      const [ox, oy] = [-dy * across, dx * across];
      this.poly(
        layer,
        colour,
        [x + ox, y + oy],
        [next[0] + ox, next[1] + oy],
        [next[0] - ox, next[1] - oy],
        [x - ox, y - oy],
      );
      // Rounds the bend, which would otherwise show a gap.
      if (i > 0) this.disc(layer, x, y, width / 2, colour);
    });
  }

  poly(layer: ShapeLayer, colour: string, ...points: [number, number][]): void {
    if (!this.paint(layer, colour)) return;
    const { context, scale: k } = this;
    context.beginPath();
    points.forEach(([x, y], i) => {
      if (i) context.lineTo(this.x + x * k, this.y + y * k);
      else context.moveTo(this.x + x * k, this.y + y * k);
    });
    context.closePath();
    context.fill();
  }

  /** Sets the colour, and says whether a shape of this layer is drawn. */
  private paint(layer: ShapeLayer, colour: string): boolean {
    if (this.layer === 'shadow') {
      // It lies on the body, which has a shadow already.
      if (layer === 'glow') return false;
      this.context.fillStyle = SHADOW_INK;
      return true;
    }
    if (this.layer !== layer) return false;
    this.context.fillStyle = colour;
    return true;
  }
}

const INK = UNIT_INK;

/**
 * The frames in which a tread gets to the place of the next one. An odd number, so that a step
 * of nearly half the way between two treads isn't rounded up to half of it.
 */
export const TREAD_FRAMES = 7;
/** The colours of every animal, which don't depend on a side. */
const WILD = {
  dark: SIDE_SHADES.wildlife[2],
  jaw: '#e8d3b0',
  eye: '#ffd257',
  crust: PALETTE.substrate,
  crystal: PALETTE.crystal,
  crystalLight: PALETTE.crystalLight,
} as const;
/** How far each foot of a nipper swings, in the art set's units. */
const NIPPER_SWING = 1.7;
/** How far each foot of a soldier swings, in the art set's units. */
const LEG_SWING = 2.4;
/** The frames of two steps. They come after the one frame of a soldier or animal that stands. */
export const WALK_FRAMES = 8;
/**
 * How far a unit goes until its gear looks the same again, in the art set's units: the way
 * between two treads, or two steps of a soldier. The treads of the tank and the scout vehicle
 * are farther apart than in the art set. These are the fastest, and at 30 frames per second
 * treads that pass half their distance in one frame don't show which way they run. For the
 * scout vehicle that leaves one tread at a time on each wheel.
 */
const GEAR_LAP: Record<UnitType, number> = {
  rifleInfantry: (Math.PI * 2) / 0.9,
  rocketInfantry: (Math.PI * 2) / 0.9,
  mainTank: 4,
  harvester: 3,
  mobileCamp: 3,
  scoutVehicle: 5.5,
  repairBot: 3,
  arcBot: 3,
  // Slow and heavy: a little more than a second for two steps.
  mech: 22,
  artillery: 3,
  nipper: 10,
  slab: 18,
  augmentedTrooper: (Math.PI * 2) / 0.9,
  tamedBeast: 16,
  chimera: 20,
  shieldCarrier: 3,
  workers: (Math.PI * 2) / 0.9,
};
/** How near treads come to the ends of a track or wheel, in the art set's units. */
const TREAD_MARGIN = 0.6;
/** How far each soldier of a squad is ahead of the one before, as a share of two steps. */
const OUT_OF_STEP = 0.37;

/**
 * The frame that shows a unit's gear after it has gone this far, in tiles. Treads stay where
 * they are when a vehicle stops, but a squad or an animal then stands.
 */
export function gearFrame(type: UnitType, distance: number, moving: boolean): number {
  const legs = hasLegs(type);
  if (legs && !moving) return 0;
  const turns = distance / (GEAR_LAP[type] * ART_SCALE[type]);
  const frames = legs ? WALK_FRAMES : TREAD_FRAMES;
  // The remainder guards against a share so near 1 that it is rounded up to it.
  const frame = Math.floor((turns - Math.floor(turns)) * frames) % frames;
  return legs ? frame + 1 : frame;
}

/**
 * A track, or a wheel seen from above. The treads go backwards along it as the vehicle goes
 * forward, as in the art set, so they seem to hold the ground.
 */
function tread(
  g: Brush,
  x: number,
  y: number,
  width: number,
  height: number,
  spacing: number,
  frame: number,
): void {
  g.rect('shade', x, y, width, height, height * 0.4, INK.track);
  // A tread narrows at the ends, so that it slides in and out rather than popping up.
  const end = width - TREAD_MARGIN;
  for (let at = 0.8 - (frame / TREAD_FRAMES) * spacing; at < end; at += spacing) {
    const left = Math.max(at, TREAD_MARGIN);
    const right = Math.min(at + 1, end);
    if (right <= left) continue;
    g.rect('shade', x + left, y + 0.7, right - left, height - 1.4, 0.4, INK.tread);
  }
}

/**
 * The two feet of a soldier, together in frame 0. `ahead` is a share of two steps. Quick legs
 * reach out far behind, and strong muscles make them thick.
 */
function drawLegs(g: Brush, frame: number, ahead: number, mutations: number): void {
  const share = (frame - 1) / WALK_FRAMES + ahead;
  const swing = frame === 0 ? 0 : Math.sin(share * Math.PI * 2) * LEG_SWING;
  const thick = (mutations & STRONG_MUSCLES) !== 0;
  if (mutations & QUICK_LEGS) {
    for (const side of [-1, 1]) {
      const foot: [number, number] = [-8.4 + swing * side * -1, side * 4];
      g.line('shade', INK.dark, thick ? 3 : 1.7, [-0.4, side * 1.6], foot);
      g.rect('shade', foot[0] - 1.6, foot[1] - 1.2, 3.4, 2.4, 1, INK.dark);
    }
    return;
  }
  const height = thick ? 3 : 2;
  g.rect('shade', -1.4 + swing, -0.6 - height, 3.4, height, 0.9, INK.dark);
  g.rect('shade', -1.4 - swing, 0.6, 3.4, height, 0.9, INK.dark);
}

/**
 * The six legs of a nipper, from the tutorial prototype. The front and the back leg of a side
 * are nearly in step, and the two sides are half a step apart.
 */
function drawNipperLegs(g: Brush, frame: number): void {
  const step = ((frame - 1) / WALK_FRAMES) * Math.PI * 2;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const phase = step + i * 2.1 + (side > 0 ? Math.PI : 0);
      const swing = frame === 0 ? 0 : Math.sin(phase) * NIPPER_SWING;
      const x = 2 - i * 2.6;
      g.line(
        'shade',
        WILD.dark,
        1.2,
        [x, side * 1.6],
        [x + 0.6 - i * 0.5 + swing * 0.5, side * 4],
        [x - 0.4 - i * 0.8 + swing, side * 6],
      );
    }
  }
}

/** In how many steps a slab stands up, or lies down again (AC-WLD-003.3). */
export const RISE_STEPS = 6;
/** How long that takes, in ticks. */
const RISE_TICKS = TICK_RATE / 2;

/** How far a slab has stood up: 0 for a boulder, and `RISE_STEPS` on its feet. 0 for others. */
export function riseStep(unit: Pick<Unit, 'grazing'>, tick: number): number {
  const { grazing } = unit;
  if (!grazing) return 0;
  const since = grazing.changedTick === null ? RISE_TICKS : tick - grazing.changedTick;
  const step = Math.round(Math.min(Math.max(since / RISE_TICKS, 0), 1) * RISE_STEPS);
  return isCalm(unit) ? RISE_STEPS - step : step;
}

/** Where the crystals in a harvester's bed are, in the order in which they fill it. */
const CRYSTAL_PLACES: readonly [number, number][] = [
  [-9, -2],
  [-8.6, 2.4],
  [-5.2, 1.8],
  [-5, -2.4],
  [-1.4, -2.2],
  [-1.2, 2.2],
];
/** How many crystals show in the bed of a full harvester. */
export const LOAD_CRYSTALS = CRYSTAL_PLACES.length;

/** How many crystals show a load: one for each full share, so that all of them mean full (D-47.2). */
export function crystalsShown(load: number, fullLoad: number): number {
  return Math.min(Math.floor((load / fullLoad) * LOAD_CRYSTALS), LOAD_CRYSTALS);
}

/**
 * Whether the bed of a harvester pulses: while it gathers or unloads (AC-APP-005.10). One that was
 * pushed away keeps its phase while it drives back, and one with an order rests from its work.
 */
export function isBedPulsing({
  order,
  travel,
  harvest,
}: Pick<Unit, 'order' | 'travel' | 'harvest'>): boolean {
  if (order !== null || travel !== null) return false;
  return harvest?.phase === 'gathering' || harvest?.phase === 'unloading';
}

/**
 * How light the bed is in its pulse, from 0 to 1 and back once a second of the mission's own time,
 * so that it stands still while the mission is paused.
 */
export function bedPulse(tick: number, alpha: number): number {
  return (1 - Math.cos(((tick + alpha) / TICK_RATE) * Math.PI * 2)) / 2;
}

/**
 * The frame of a layer of a unit's hull: how far a slab has stood up or a mech has deployed, whether an arc bot is
 * charged or the shield of a carrier is up, and how many crystals a harvester shows. Those are only in
 * its top, so its other layers have one frame, as other hulls do.
 */
export function hullFrame(
  state: WithBonuses & { tick: number },
  unit: Pick<
    Unit,
    | 'type'
    | 'faction'
    | 'grazing'
    | 'nextShotTick'
    | 'burstShotsLeft'
    | 'harvest'
    | 'deployed'
    | 'shield'
  >,
  layer: SpriteLayer,
): number {
  if (unit.type === 'mech') return mechFrame(deployStep(unit, state.tick), 'hull', layer);
  if (unit.type === 'arcBot') return isCharged(unit, state.tick) ? CHARGED : EMPTY;
  if (unit.type === 'shieldCarrier') {
    // Only its top and the shadow of that change.
    if (layer !== 'top' && layer !== 'shadow') return FOLDED;
    return unit.shield && !isDark(unit.shield) ? SPREAD : FOLDED;
  }
  if (unit.type === 'harvester') {
    if (layer !== 'top' || !unit.harvest) return 0;
    return crystalsShown(unit.harvest.load, harvesterLoadOf(state, unit.faction));
  }
  return riseStep(unit, state.tick);
}

/**
 * The frame of a slab's legs while it stands up. They come after those of its steps, and it
 * doesn't step until it is on its feet.
 */
export function risingLegs(step: number): number {
  return WALK_FRAMES + 1 + step;
}

/** The frames of each of the three stages in which a mech deploys. */
const STAGE = 12;
/** In how many steps a mech deploys: it spreads its legs, then turns into a turret, then puts out its gun. */
export const DEPLOY_STEPS = 3 * STAGE;

/** How far a mech has deployed: 0 for one that walks, and `DEPLOY_STEPS` for a turret. */
export function deployStep({ deployed }: Pick<Unit, 'deployed'>, tick: number): number {
  if (!deployed) return 0;
  const share = 1 - (deployed.readyTick - tick) / DEPLOY_TICKS;
  return Math.min(Math.max(Math.round(share * DEPLOY_STEPS), 1), DEPLOY_STEPS);
}

/**
 * The frame of a part of a mech after some steps of deploying. Each part only has frames for the stage in
 * which it changes, so that there are few sprites. The shadow of the hull is that of the legs too.
 */
export function mechFrame(
  step: number,
  part: 'gear' | 'hull' | 'gun' | 'turret',
  layer: SpriteLayer,
): number {
  const legs = Math.min(step, STAGE);
  const body = Math.min(Math.max(step - STAGE, 0), STAGE);
  if (part === 'gear') return legs === 0 ? 0 : WALK_FRAMES + legs;
  if (part === 'gun') return Math.max(step - 2 * STAGE, 0);
  return part === 'hull' && layer === 'shadow' ? legs + body : body;
}

/** How far each foot of a slab swings, in the art set's units. */
const SLAB_SWING = 2;

/**
 * The six thick legs of a slab, from the tutorial prototype. A boulder shows none. They begin far
 * under the shell, so that it still covers their ends when it snaps forward.
 */
function drawSlabLegs(g: Brush, frame: number): void {
  const isWalking = frame > 0 && frame <= WALK_FRAMES;
  const up = frame > WALK_FRAMES ? (frame - WALK_FRAMES - 1) / RISE_STEPS : 1;
  if (up === 0) return;
  const phase = ((frame - 1) / WALK_FRAMES) * Math.PI * 2;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const swing = isWalking ? Math.sin(phase + i * 2 + (side > 0 ? 1.5 : 0)) * SLAB_SWING : 0;
      const x = 10 - i * 10;
      g.line('shade', WILD.dark, 5, [x, side * 4], [x + swing, side * (11 + 7 * up)]);
      g.disc('shade', x + swing, side * (12 + 7 * up), 2.8, WILD.dark);
    }
  }
}

/** How far each foot of a tamed beast and of a chimera swings, in the art set's units. */
const BEAST_SWING = 3;
const CHIMERA_SWING = 2.4;

/**
 * The four long legs of a tamed beast. Those across from each other step together, as with a
 * dog that trots.
 */
function drawBeastLegs(g: Brush, frame: number, mutations: number): void {
  const step = ((frame - 1) / WALK_FRAMES) * Math.PI * 2;
  const thick = (mutations & STRONG_MUSCLES) !== 0;
  const long = (mutations & QUICK_LEGS) !== 0;
  for (const side of [-1, 1]) {
    for (const x of [3.6, -4.6]) {
      const swing = frame === 0 ? 0 : Math.sin(step + (x * side > 0 ? 0 : Math.PI)) * BEAST_SWING;
      // Long ones reach out far behind and in front, as of one that leaps.
      const end = long ? (x > 0 ? 13.6 : -16) : x + 0.8;
      const foot: [number, number] = [end + swing, side * (long ? 7.6 : 6.4)];
      g.line(
        'shade',
        BEAST_INK.dark,
        thick ? 3.8 : 1.9,
        [x, side * 1.8],
        [long ? (x + end) / 2 - 2 : x - 0.6 + swing * 0.4, side * (long ? 6.6 : 4)],
        foot,
      );
      g.oval('shade', foot[0] + 0.6, foot[1], thick ? 2.8 : 1.6, thick ? 2 : 1, BEAST_INK.dark);
    }
  }
}

/** The four thick legs of a chimera, with claws. The front ones are the larger. */
function drawChimeraLegs(g: Brush, frame: number, mutations: number): void {
  const step = ((frame - 1) / WALK_FRAMES) * Math.PI * 2;
  const thick = (mutations & STRONG_MUSCLES) !== 0;
  const long = (mutations & QUICK_LEGS) !== 0;
  for (const side of [-1, 1]) {
    for (const [x, y, size] of [
      [6.6, long ? 17 : 14, thick ? 5 : 3.8],
      [-10, long ? 14 : 11, thick ? 4.2 : 3],
    ] as const) {
      const swing = frame === 0 ? 0 : Math.sin(step + (x * side > 0 ? 0 : Math.PI)) * CHIMERA_SWING;
      const reach = long ? (x > 0 ? 9 : -13) : 0;
      const foot = x + 1 + reach + swing;
      g.line('shade', BEAST_INK.dark, size * (thick ? 2.2 : 1.6), [x, side * 4], [foot, side * y]);
      for (const spread of [-0.6, 0, 0.6]) {
        const [tip, across] = [foot + size * 1.7, side * y + spread * size * 1.4];
        const base = side * y + spread * size;
        g.poly('shade', WILD.jaw, [foot, base - 0.9], [tip, across], [foot, base + 0.9]);
      }
      g.disc('shade', foot, side * y, size, BEAST_INK.dark);
    }
  }
}

/** How far each foot of a mech swings, in the art set's units. */
const MECH_SWING = 4;

function mix(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}

/**
 * The two long feet of a mech, which step in turn. In the frames after those of its steps it spreads
 * them to the front corners of its tile, and two more legs that were folded under it to the back ones.
 */
function drawMechLegs(g: Brush, frame: number): void {
  const spread = Math.max(frame - WALK_FRAMES, 0) / STAGE;
  if (spread === 0) {
    const step = ((frame - 1) / WALK_FRAMES) * Math.PI * 2;
    for (const side of [-1, 1]) {
      const x = frame === 0 ? 0 : Math.sin(step) * side * MECH_SWING;
      g.rect('shade', x - 8, side * 4 - 2.6, 17, 5.2, 1.6, INK.dark);
      g.rect('shade', x + 5.4, side * 4 - 1.7, 2.4, 3.4, 0.6, INK.mid);
    }
    return;
  }
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const foot: [number, number] = [mix(end * 3, end * 8.2, spread), side * mix(4, 8.2, spread)];
      g.line('shade', INK.dark, 3.4, [end * 2, side * 2], foot);
      g.disc('shade', ...foot, 2.8, INK.dark);
      g.disc('shade', ...foot, 1.3, INK.mid);
    }
  }
}

/** The middle of the arc bot's coil, in the art set's units. */
const COIL = { x: -0.6 };

/** What moves under a unit: its tracks, wheels or legs. */
function drawGear(
  g: Brush,
  type: UnitType,
  soldiers: number,
  frame: number,
  mutations: number,
): void {
  const lap = GEAR_LAP[type];
  switch (type) {
    case 'mainTank':
      for (const y of [-9, 4.4]) tread(g, -11.5, y, 23, 4.6, lap, frame);
      break;
    case 'harvester':
      for (const y of [-10, 5.4]) tread(g, -14.5, y, 28, 4.6, lap, frame);
      break;
    case 'mobileCamp':
      for (const x of [-12, -4.5, 3]) {
        for (const y of [-11, 7.4]) tread(g, x, y, 6, 3.6, lap, frame);
      }
      break;
    case 'scoutVehicle':
      // The rear wheels are a little farther out than the front ones.
      for (const y of [-7.4, 4.2]) tread(g, -9, y, 5.6, 3.2, lap, frame);
      for (const y of [-7, 3.8]) tread(g, 3.6, y, 5.6, 3.2, lap, frame);
      break;
    case 'repairBot':
      for (const y of [-6.4, 3]) tread(g, -7.4, y, 13.4, 3.4, lap, frame);
      break;
    case 'arcBot':
      for (const y of [-9, 5.2]) tread(g, -6.6, y, 12.4, 3.8, lap, frame);
      break;
    case 'shieldCarrier':
      for (const y of [-8.8, 4.8]) tread(g, -9.5, y, 19, 4, lap, frame);
      break;
    case 'mech':
      drawMechLegs(g, frame);
      break;
    case 'artillery':
      for (const x of [-7.4, 0.6]) {
        for (const y of [-7.4, 4]) tread(g, x, y, 5.4, 3.4, lap, frame);
      }
      break;
    case 'nipper':
      drawNipperLegs(g, frame);
      break;
    case 'slab':
      drawSlabLegs(g, frame);
      break;
    case 'tamedBeast':
      drawBeastLegs(g, frame, mutations);
      break;
    case 'chimera':
      drawChimeraLegs(g, frame, mutations);
      break;
    case 'rifleInfantry':
    case 'rocketInfantry':
    case 'augmentedTrooper':
    case 'workers':
      soldierSlots(soldiers).forEach((slot, i) => {
        drawLegs(g.at(slot.x, slot.y), frame, i * OUT_OF_STEP, mutations);
      });
      break;
  }
}

function drawTankHull(g: Brush, shades: Shades): void {
  const [light, mid, dark] = shades;
  g.rect('shade', -10.5, -5.6, 20.5, 11.2, [2, 4, 4, 2], dark);
  g.rect('body', -10.5, -5.6, 20.5, 11.2, [2, 4, 4, 2], mid);
  g.rect('body', -10, -3.4, 3, 6.8, 1, INK.dark);
  g.rect('top', 7, -3.6, 1.6, 7.2, 0.8, light);
}

/** Where the front of the tank's turret is, in the art set's units. */
const TURRET_FRONT = 5.5;

/**
 * The gun, whose barrel starts under the turret, so that no gap shows as it moves back. Its
 * shadow starts where the turret's ends, because two shadows over each other are darker.
 * Only while the gun is back do the two still overlap, by as much as it is back.
 */
function drawTankGun(g: Brush, layer: SpriteLayer): void {
  const end = MUZZLE_ART.mainTank.x;
  if (layer === 'shadow') {
    g.rect('body', TURRET_FRONT, -1.1, 16 - TURRET_FRONT, 2.2, [0, 0.8, 0.8, 0], INK.stone);
  } else {
    g.rect('body', 4, -1.1, 12, 2.2, 0.8, INK.stone);
  }
  g.rect('body', 13, -1.9, end - 13, 3.8, 1, INK.muzzle);
}

function drawTankTurret(g: Brush, shades: Shades): void {
  const [light, mid, dark] = shades;
  g.rect('shade', -6.5, -4.6, 12, 9.2, 3, dark);
  g.rect('body', -6.5, -4.6, 12, 9.2, 3, mid);
  g.disc('body', -2.6, 0, 1.8, INK.dark);
  g.rect('top', 1.2, -3.2, 2.6, 6.4, 1.2, light);
}

/** The scout vehicle: a short hull between four wheels, with a windscreen and an aerial. */
function drawScoutHull(g: Brush, shades: Shades): void {
  const [, mid, dark] = shades;
  g.rect('shade', -6.4, -5, 11, 10, 1.4, INK.stone);
  g.rect('shade', -8.6, -3.9, 17.4, 7.8, [2, 3.6, 3.6, 2], dark);
  g.rect('body', -8.6, -3.9, 17.4, 7.8, [2, 3.6, 3.6, 2], mid);
  g.rect('body', -8, -2.8, 3, 5.6, 0.8, INK.dark);
  g.poly('body', INK.dark, [-6.5, -3.2], [-11.4, -4.6], [-11.6, -4.2], [-6.7, -2.8]);
  g.rect('top', 3.6, -2.7, 2.4, 5.4, 0.9, INK.glass);
  for (const y of [-2.4, 2.4]) g.disc('top', 8, y, 0.8, INK.amber);
}

/** The middle and the radius of the scout vehicle's round turret, in the art set's units. */
const SCOUT_TURRET = { x: -0.8, radius: 3 };

/** Its gun, which starts under the turret and has a shadow from there on, as the tank's does. */
function drawScoutGun(g: Brush, layer: SpriteLayer): void {
  const end = MUZZLE_ART.scoutVehicle.x;
  const start = layer === 'shadow' ? SCOUT_TURRET.x + SCOUT_TURRET.radius : 0;
  g.rect('body', start, -0.9, end - 0.2 - start, 1.8, 0.7, INK.stone);
  g.rect('body', end - 2, -1.2, 2, 2.4, 0.6, INK.muzzle);
}

function drawScoutTurret(g: Brush, shades: Shades): void {
  const [light, mid, dark] = shades;
  const { x, radius } = SCOUT_TURRET;
  g.disc('shade', x, 0, radius, dark);
  g.disc('body', x, 0, radius, mid);
  g.disc('top', x, 0, 2.2, light);
}

/**
 * The repair bot, from the tutorial prototype: a hull between two tracks, with a tool box and
 * a lamp, and one long arm with a claw, at rest. The arm bends to one side, which it may because
 * none of it is in a shade of the faction.
 */
function drawRepairBot(g: Brush, shades: Shades): void {
  const [, mid, dark] = shades;
  g.rect('shade', -6.4, -4, 11.4, 8, 2, dark);
  g.rect('body', -6.4, -4, 11.4, 8, 2, mid);
  g.rect('body', -5.6, -3, 4.4, 6, 0.8, INK.amber);
  for (const y of [-2, 0, 2]) g.rect('body', -5, y - 0.4, 3.2, 0.8, 0.3, INK.dark);
  g.disc('body', 1.6, 0, 2.6, INK.pale);
  g.disc('body', 1.6, 0, 1.4, INK.dark);
  const arm = REPAIR_ARM;
  g.line('top', INK.dark, 2.6, ...arm);
  g.line('top', INK.amber, 1.6, ...arm);
  g.disc('top', arm[1][0], arm[1][1], 1.3, INK.dark);
  const [p, q] = arm[2];
  for (const side of [-1, 1]) {
    g.line(
      'top',
      INK.light,
      1,
      [p, q + side * 0.4],
      [p + 1.8, q + side * 1.7],
      [p + 3, q + side * 0.9],
    );
  }
}

/** The points of the repair bot's arm at rest: its base, its elbow and its claw. */
const REPAIR_ARM: [[number, number], [number, number], [number, number]] = [
  [2, 1.4],
  [6.4, -2.4],
  [11, 0.4],
];

/** The frames of an arc bot's hull: while it recharges, and charged. */
const EMPTY = 0;
const CHARGED = 1;

/** The points of the star that a charged coil throws out, every second one near the middle. */
const COIL_STAR = Array.from({ length: 16 }, (_, i): [number, number] => {
  const angle = (i / 16) * Math.PI * 2;
  const reach = i % 2 ? 4.4 : 7.4;
  return [COIL.x + Math.cos(angle) * reach, Math.sin(angle) * reach];
});

/**
 * The arc bot: a round body between two short tracks, with a coil on top and two prongs in
 * front that the arc leaps from. Charged, the coil is a large bright star and a spark stands
 * between the prongs. Empty, it is a dark hole in a thin ring. So the two differ in shape and
 * in how bright they are, and not only in colour (AC-UNT-009.1). The shadow is the same.
 */
function drawArcBot(g: Brush, layer: SpriteLayer, shades: Shades, frame: number): void {
  const [, mid, dark] = shades;
  g.disc('shade', -0.6, 0, 7, dark);
  g.disc('body', -0.6, 0, 6.7, mid);
  const tip = MUZZLE_ART.arcBot.x;
  for (const side of [-1, 1]) {
    g.line('body', INK.dark, 2, [4, side * 4], [8, side * 4], [tip, side * 2.6]);
  }
  g.disc('body', COIL.x, 0, 5, INK.dark);
  if (frame === CHARGED && layer !== 'shadow') {
    g.poly('top', ARC_INK.glow, ...COIL_STAR);
    g.disc('top', COIL.x, 0, 3.4, ARC_INK.core);
    g.disc('top', tip - 1.4, 0, 1.7, ARC_INK.core);
  } else {
    g.disc('top', COIL.x, 0, 3.6, INK.stone);
    g.disc('top', COIL.x, 0, 2.6, INK.markUnder);
  }
}

/**
 * The body of a mech. It walks as a broad pair of shoulders with a gun on each side and a small
 * head. As it deploys, `share` from 0 to 1, the guns go in and it becomes a squat, square turret with a hatch.
 */
function drawMechBody(g: Brush, shades: Shades, share: number): void {
  const [light, mid, dark] = shades;
  const { x: tip, y: aside } = MUZZLE_ART.mech;
  if (share < 1) {
    const end = mix(tip, 2, share);
    for (const side of [-1, 1]) {
      g.rect('body', -3, side * aside - 1.2, end + 3, 2.4, 0.6, INK.stone);
      g.rect('body', end - 2.4, side * aside - 1.6, 2.4, 3.2, 0.6, INK.muzzle);
    }
  }
  const back = mix(-6, -6.4, share);
  const front = mix(4.6, 5.6, share);
  const half = mix(10, 5.8, share);
  g.rect('shade', back, -half, front - back, 2 * half, 1.8, dark);
  g.rect('body', back, -half, front - back, 2 * half, 1.8, mid);
  g.rect('top', back + 1.4, -half + 1.4, 2.2, 2 * half - 2.8, 0.8, light);
  g.disc('body', mix(1.6, 1.4, share), 0, mix(4, 2.2, share), INK.dark);
  if (share < 1) g.rect('top', 2.6, -1.8, 2, 3.6, 0.6, INK.glass);
}

/** The one long gun of a deployed mech, which comes out from under its turret. */
function drawMechGun(g: Brush, layer: SpriteLayer, share: number): void {
  if (share === 0) return;
  const end = mix(5.6, MUZZLE_ART.deployedMech.x, share);
  // Its shadow starts where the turret's ends, as the tank's does.
  const start = layer === 'shadow' ? 5.6 : 2;
  g.rect('body', start, -1.5, end - start, 3, 0.6, INK.stone);
  const brake = Math.max(end - 3.6, start);
  g.rect('body', brake, -2.4, end - brake, 4.8, 0.9, INK.muzzle);
}

/** A mech that walks, or what lies under the turret of one that deploys. */
function drawMech(g: Brush, layer: SpriteLayer, shades: Shades, frame: number): void {
  // The shadow has the frames of the legs before those of the body.
  const share = (layer === 'shadow' ? Math.max(frame - STAGE, 0) : frame) / STAGE;
  if (share > 0) g.disc('shade', 0, 0, 7, INK.dark);
  // Its turret covers it at first, but would show it once it turns.
  if (share < 1) drawMechBody(g, shades, share);
}

/**
 * Artillery: a short open chassis on four wheels under a very long gun, which has a shield at its
 * front and a brake at its muzzle, and two legs that spread behind it. The gun turns with the
 * whole vehicle, and the legs tell the two ends apart from afar.
 */
function drawArtillery(g: Brush, shades: Shades): void {
  const [light, mid, dark] = shades;
  for (const side of [-1, 1]) {
    g.line('shade', INK.stone, 2.2, [-4, side * 2.4], [-13, side * 7.4]);
    g.rect('shade', -14.8, side * 7.6 - 2, 2.6, 4, 0.8, INK.dark);
  }
  g.rect('shade', -8.4, -4.4, 14.6, 8.8, [2, 3, 3, 2], dark);
  g.rect('body', -8.4, -4.4, 14.6, 8.8, [2, 3, 3, 2], mid);
  // The shells that wait beside the breech.
  for (const y of [-2.9, 2.9]) {
    for (const x of [-6.6, -4.4]) g.disc('body', x, y, 0.9, INK.amber);
  }
  g.rect('top', 2.6, -5.4, 2.2, 10.8, 1, light);
  g.rect('top', -7.4, -1.9, 6, 3.8, 1, INK.dark);
  const end = MUZZLE_ART.artillery.x;
  g.rect('top', -3, -1.2, end - 2, 2.4, 0.6, INK.stone);
  g.rect('top', end - 3.6, -2, 3.6, 4, 0.9, INK.muzzle);
}

/** The harvester, with as many crystals in its bed as the frame says. */
function drawHarvester(g: Brush, shades: Shades, crystals: number): void {
  const [light, mid, dark] = shades;
  g.rect('shade', -14, -7.2, 25.4, 14.4, 2.5, dark);
  g.rect('body', -14, -7.2, 24, 14.4, 2.5, INK.pale);
  g.rect('body', -12.4, -5.6, 14.4, 11.2, 1.8, INK.mid);
  g.rect('body', -11.4, -4.6, 12.4, 9.2, 1.4, INK.load);
  g.rect('glow', -11.4, -4.6, 12.4, 9.2, 1.4, INK.loadGlow);
  for (const [x, y] of CRYSTAL_PLACES.slice(0, crystals)) {
    g.poly('top', INK.loadLight, [x - 1.6, y], [x, y + 1.4], [x + 1.6, y], [x, y - 1.8]);
  }
  g.rect('body', 3.4, -7.2, 8, 14.4, 2, mid);
  g.rect('top', 4.2, -5.6, 2.6, 11.2, 1.2, light);
  g.rect('top', 7.6, -4.2, 2.4, 8.4, 1, INK.glass);
  g.rect('body', 12.4, -8.6, 2.8, 17.2, 1.2, INK.stone);
}

/** The mobile camp: a long truck on wheels with a module on its bed and a dish. */
function drawMobileCamp(g: Brush, shades: Shades): void {
  const [light, mid, dark] = shades;
  g.rect('shade', -14.5, -8, 29, 16, 3, dark);
  g.rect('body', -14.5, -8, 29, 16, 3, mid);
  g.rect('top', -13, -6.2, 18, 12.4, 2, INK.light);
  g.rect('top', -13, -1.2, 18, 2.4, 0.6, light);
  g.rect('top', -4.6, -6.2, 0.9, 12.4, 0.4, INK.stone);
  g.disc('top', -9, 0, 4.2, INK.stone);
  g.disc('top', -9, 0, 3.2, INK.pale);
  g.disc('top', -9, 0, 1.2, INK.dark);
  g.rect('top', 6.8, -5.8, 3.2, 11.6, 1.4, light);
  g.rect('top', 10.6, -4.4, 2.4, 8.8, 1, INK.glass);
  g.disc('top', 8.4, 0, 1.3, INK.amber);
}

/** The frames of what is on a shield carrier's roof: folded while its shield is dark, and spread. */
const FOLDED = 0;
const SPREAD = 1;
/** The middle of the mast on its roof, in the art set's units. */
const MAST = { x: -1.6 };

/**
 * The shield carrier: a flat hull between two tracks, with a mast on its roof that carries four long
 * arms. While the shield is up they stand out over the tracks like a cross, each with a plate at its
 * end, round a bright lamp. While it is dark they lie folded along the roof and the lamp is a dark
 * hole. So the two differ in shape, and not only in colour (AC-UNT-017.8). It has no muzzle, as it has
 * no weapon.
 */
function drawShieldCarrier(g: Brush, shades: Shades, frame: number): void {
  const [light, mid, dark] = shades;
  g.rect('shade', -10, -5.6, 20, 11.2, [2, 3, 3, 2], dark);
  g.rect('body', -10, -5.6, 20, 11.2, [2, 3, 3, 2], mid);
  g.rect('body', -7.6, -4.2, 12, 8.4, 1.2, INK.mid);
  g.rect('top', 6.6, -4, 2, 8, 0.8, INK.glass);
  const { x } = MAST;
  for (const end of [-1, 1]) {
    for (const side of [-1, 1]) {
      if (frame === SPREAD) {
        const [tipX, tipY] = [x + end * 7.4, side * 8.6];
        g.line('top', INK.dark, 1.8, [x, 0], [tipX, tipY]);
        // The plate, across the end of the arm.
        g.line(
          'top',
          INK.light,
          2.2,
          [tipX - end * 2.4, tipY + side * 2.1],
          [tipX + end * 2.4, tipY - side * 2.1],
        );
      } else {
        g.line('top', INK.dark, 1.4, [x, side * 1.3], [x + end * 5.4, side * 1.3]);
        g.rect('top', x + end * 5 - 0.9, side * 1.7 - 1.3, 1.8, 2.6, 0.4, INK.stone);
      }
    }
  }
  g.disc('top', x, 0, 3.4, INK.dark);
  if (frame === SPREAD) {
    g.disc('top', x, 0, 2.7, light);
    g.disc('top', x, 0, 1.6, ARC_INK.core);
  } else {
    g.disc('top', x, 0, 2.5, INK.stone);
    g.disc('top', x, 0, 1.6, INK.markUnder);
  }
}

/**
 * A nipper, from the tutorial prototype: a tail, a body and a head with two jaws, and one
 * crystal that has begun to grow.
 */
function drawNipper(g: Brush, shades: Shades): void {
  const [light, mid, dark] = shades;
  g.oval('shade', -4, 0, 3.6, 2.7, dark);
  for (const side of [-1, 1]) {
    g.line('shade', WILD.jaw, 1, [4.4, side * 1.4], [7, side * 2.2], [8, side * 0.7]);
  }
  g.oval('body', -0.6, 0, 3.4, 3.2, mid);
  g.oval('body', 3.4, 0, 2.5, 2.3, mid);
  for (const y of [-1, 1]) g.disc('body', 4.4, y, 0.6, WILD.crystalLight);
  g.oval('top', -0.6, 0, 2, 1.7, light);
  g.poly('body', WILD.crystal, [-5.2, 0], [-3.7, 1.4], [-2.2, 0], [-3.7, -1.4]);
  g.poly('top', WILD.crystalLight, [-4.6, 0], [-3.7, 0.8], [-2.8, 0], [-3.7, -0.8]);
}

/** The corners of a slab's shell, which are rounded off. */
const SLAB_CORNERS: readonly [number, number][] = [
  [17, -4],
  [14, -11],
  [4, -14],
  [-8, -13],
  [-17, -8],
  [-19, 2],
  [-15, 11],
  [-4, 14],
  [8, 13],
  [15, 9],
  [18, 3],
];
/** The crust of substrate on its back. */
const SLAB_CRUST: readonly [number, number][] = [
  [6, -6],
  [0, -8.5],
  [-8, -6],
  [-10, 1],
  [-5, 6.5],
  [3, 6],
  [8, 1],
];

/** A closed shape whose corners are rounded off, as points on its edge. */
function rounded(corners: readonly [number, number][], size = 1): [number, number][] {
  const PER_CORNER = 5;
  return corners.flatMap(([x, y], i) => {
    const [px, py] = corners.at(i - 1) as [number, number];
    const [nx, ny] = corners[(i + 1) % corners.length] as [number, number];
    // A curve from the middle of one side to the middle of the next, pulled to the corner.
    return Array.from({ length: PER_CORNER }, (_, step): [number, number] => {
      const t = step / PER_CORNER;
      const [a, b, c] = [(1 - t) ** 2 / 2, 2 * t * (1 - t), t ** 2 / 2];
      const along = (p: number, q: number, n: number) => (a * (p + q) + b * q + c * (q + n)) * size;
      return [along(px, x, nx), along(py, y, ny)];
    });
  });
}

/** Its shell from the lowest layer to the highest, each a little smaller, and the crust. */
const SLAB_SHELL = {
  shade: rounded(SLAB_CORNERS),
  body: rounded(SLAB_CORNERS, 0.97),
  top: rounded(SLAB_CORNERS, 0.76),
  crust: rounded(SLAB_CRUST),
};

/**
 * A slab, from the tutorial prototype. Calm, it is a boulder with crust and crystals on its
 * back. As it stands up, a head comes out and the seams of its shell glow.
 */
function drawSlab(g: Brush, shades: Shades, step: number): void {
  const [light, mid, dark] = shades;
  const up = step / RISE_STEPS;
  if (up > 0) {
    const head = 12 + 9 * up;
    g.oval('shade', head, 0, 6.5, 5.6, dark);
    for (const side of [-1, 1]) {
      g.line(
        'shade',
        WILD.jaw,
        2,
        [head + 4, side * 3],
        [head + 9, side * 4],
        [head + 11, side * 1.4],
      );
    }
    g.oval('body', head, 0, 5.6, 4.6, mid);
    for (const side of [-1, 1]) g.disc('body', head + 2.6, side * 2.2, 1.1, WILD.eye);
  }
  g.poly('shade', dark, ...SLAB_SHELL.shade);
  g.poly('body', mid, ...SLAB_SHELL.body);
  g.poly('top', light, ...SLAB_SHELL.top);
  for (const y of [-7, 0, 7]) {
    const seam = up > 0.3 ? WILD.crystal : mid;
    g.line('top', seam, 0.9 + up, [-13, y], [0, y * 1.25], [12, y]);
  }
  g.poly('top', WILD.crust, ...SLAB_SHELL.crust);
  for (const [x, y, size] of [
    [-5, -2.5, 2.6],
    [1, 2.4, 2.2],
    [3, -3.6, 1.9],
    [-4, 3.6, 1.7],
  ] as const) {
    crystal(g, x, y, size, WILD.crystal);
    crystal(g, x, y, size * 0.55, WILD.crystalLight);
  }
}

function crystal(g: Brush, x: number, y: number, size: number, colour: string): void {
  g.poly('top', colour, [x - size, y], [x, y + size * 1.2], [x + size, y], [x, y - size * 1.2]);
}

/** One soldier of a squad, in the art set's units, standing at the brush's place. */
function drawSoldier(g: Brush, shades: Shades, rocket: boolean): void {
  const [light, mid, dark] = shades;
  g.rect('shade', -3.6, -2, 2.6, 4, 1, INK.mid);
  g.rect('shade', -1.8, -4, 3.4, 8, 1.7, dark);
  g.rect('body', -1.8, -4, 3.4, 8, 1.7, mid);
  g.rect('body', 0.6, -2.6, 2.6, 1.5, 0.7, INK.skin);
  if (rocket) {
    // A fat launcher on the shoulder, with a bright warhead.
    g.rect('body', -6, 1.2, 13.5, 3.2, 1.2, INK.olive);
    g.rect('body', 5.2, 0.8, 2.4, 4, 0.8, INK.dark);
    const tip = MUZZLE_ART.rocketInfantry;
    g.poly('body', INK.amber, [7.6, 1.2], [tip.x, tip.y], [7.6, 4.4]);
  } else {
    g.rect('body', 1, 2, 3.4, 1.5, 0.7, INK.skin);
    const muzzle = MUZZLE_ART.rifleInfantry;
    g.rect('body', 0.4, muzzle.y - 0.6, muzzle.x - 0.4, 1.2, 0.5, INK.track);
  }
  g.disc('top', 0, 0, 2.3, dark);
  g.disc('top', 0, 0, 1.9, light);
}

/**
 * One soldier of a squad of augmented troopers: broader than others, with an arm of metal in
 * place of the pack and implants that glow along the spine and on both shoulders.
 */
function drawTrooper(g: Brush, shades: Shades): void {
  const [light, mid, dark] = shades;
  g.rect('shade', -2.4, -5, 4.2, 10, 2, dark);
  g.rect('body', -2.4, -5, 4.2, 10, 2, mid);
  // The arm of metal, and the one of flesh that holds the rifle too.
  g.line('body', INK.dark, 1.7, [0.4, -3.6], [2.4, -2.2], [2.6, 1]);
  g.rect('body', 1, 2, 3.4, 1.5, 0.7, INK.skin);
  const muzzle = MUZZLE_ART.augmentedTrooper;
  g.rect('body', 0.4, muzzle.y - 0.7, muzzle.x - 0.4, 1.4, 0.5, INK.track);
  g.rect('body', -5, -0.9, 4, 1.8, 0.8, INK.dark);
  g.rect('top', -4.6, -0.5, 3, 1, 0.5, BEAST_INK.implant);
  for (const side of [-1, 1]) g.disc('top', -0.4, side * 3.7, 0.95, BEAST_INK.implant);
  g.disc('top', 0, 0, 2.3, dark);
  g.disc('top', 0, 0, 1.9, light);
  g.rect('top', 0.7, -1.2, 0.9, 2.4, 0.4, INK.dark);
}

/** What each of the four workers of a group wears and carries, so that they don't look like a squad. */
const WORKERS = [
  { coat: '#8a7a5f', bag: '#5b4634', hair: '#3a2c22' },
  { coat: '#6f7a80', bag: '#8c5f3c', hair: '#8b8378' },
  { coat: '#94694f', bag: '#4f5a4c', hair: '#5d3b22' },
  { coat: '#7c7a5c', bag: '#6d5a72', hair: '#221d1b' },
] as const;

/**
 * One worker of a group (AC-UNT-018.7): bare-headed, in a plain coat, with a pack on the back and a bag
 * in one hand. No weapon and no plates. A scarf has the colours of whoever has them.
 */
function drawWorker(g: Brush, [light, mid, dark]: Shades, look: (typeof WORKERS)[number]): void {
  g.rect('shade', -1.8, -3.4, 3.2, 6.8, 1.6, INK.dark);
  g.rect('body', -1.8, -3.2, 3.2, 6.4, 1.6, look.coat);
  // The arms hang at the sides, and the bag from one hand.
  g.disc('body', 0.7, -3.3, 0.85, INK.skin);
  g.rect('shade', -1.6, 2.9, 4, 2.5, 0.7, INK.markUnder);
  g.rect('body', -1.4, 3.1, 3.6, 2.1, 0.6, look.bag);
  g.disc('body', 0.4, 3.3, 0.85, INK.skin);
  // The pack, with a rolled blanket across it.
  g.rect('body', -4.6, -2.3, 3.2, 4.6, 1.1, look.bag);
  g.rect('body', -4, -2.6, 1.3, 5.2, 0.6, INK.pale);
  g.disc('top', -0.1, 0, 2.6, dark);
  g.disc('top', -0.1, 0, 2.3, mid);
  g.rect('top', -2.3, -0.8, 1.6, 1.6, 0.4, light);
  g.disc('top', 0.5, 0, 1.75, INK.skin);
  g.disc('top', 0, 0, 1.75, look.hair);
}

/** The strokes of the digits on the plates of animals, in a box of 1 by 2. */
const DIGITS: Record<0 | 1 | 7, readonly [number, number][]> = {
  0: [
    [0, 0],
    [1, 0],
    [1, 2],
    [0, 2],
    [0, 0],
  ],
  1: [
    [0.5, 0],
    [0.5, 2],
  ],
  7: [
    [0, 0],
    [1, 0],
    [0.4, 2],
  ],
};

/** A pale plate with a number of two digits around a point. The number is read from behind. */
function numberPlate(g: Brush, x: number, digits: readonly (0 | 1 | 7)[], size: number): void {
  g.rect('top', x - size * 1.6, -size * 1.9, size * 3.2, size * 3.8, size * 0.5, INK.light);
  digits.forEach((digit, i) => {
    const left = (i - 1) * 1.6 + 0.3;
    const strokes = DIGITS[digit].map(([across, down]): [number, number] => [
      x + (1 - down) * size,
      (left + across) * size,
    ]);
    g.line('top', INK.markUnder, size * 0.5, ...strokes);
  });
}

/**
 * A tamed beast: long and lean, on high legs, with ears laid back and a tail. A harness in the
 * colour of its faction lies over its grey hide, with a number, and a collar with a light.
 */
function drawTamedBeast(g: Brush, shades: Shades): void {
  const [light, mid, dark] = shades;
  g.poly('shade', BEAST_INK.dark, [-6, -1.5], [-14, -0.4], [-14, 0.4], [-6, 1.5]);
  g.oval('shade', -4.4, 0, 3.8, 3, BEAST_INK.dark);
  g.oval('shade', 2.6, 0, 4.4, 3.5, BEAST_INK.dark);
  g.oval('body', -4.4, 0, 3.5, 2.7, BEAST_INK.hide);
  g.oval('body', 2.6, 0, 4.1, 3.2, BEAST_INK.hide);
  // The head, with jaws that stand open.
  for (const side of [-1, 1]) {
    g.poly('shade', WILD.jaw, [9, side * 0.6], [13.4, side * 1], [9.4, side * 1.9]);
    g.poly('body', BEAST_INK.dark, [9, side * 1.2], [4.6, side * 4], [7.4, side * 0.9]);
  }
  g.oval('body', 8.8, 0, 3.1, 2.1, BEAST_INK.hide);
  g.oval('top', 9, 0, 1.9, 1, BEAST_INK.light);
  for (const side of [-1, 1]) g.disc('top', 10.2, side * 1.2, 0.6, WILD.eye);
  g.rect('shade', -6.6, -3.3, 8.6, 6.6, 1.6, dark);
  g.rect('body', -6.6, -3.1, 8.6, 6.2, 1.6, mid);
  g.rect('top', -6, -2.6, 7.4, 5.2, 1.2, light);
  numberPlate(g, -2.3, [0, 7], 1.15);
  g.rect('body', 4, -3.7, 2.2, 7.4, 1, INK.dark);
  g.disc('top', 5.1, 0, 1.9, dark);
  g.disc('top', 5.1, 0, 1.4, BEAST_INK.implant);
}

/** The corners of a chimera's body from above: broad shoulders, a waist and haunches. */
const CHIMERA_BODY: readonly [number, number][] = [
  [13, -6],
  [9, -13],
  [1, -13],
  [-4, -6],
  [-9, -10],
  [-15, -7],
  [-16, 0],
  [-15, 7],
  [-9, 10],
  [-4, 6],
  [1, 13],
  [9, 13],
  [13, 6],
];
/** Its body from the lowest layer to the highest, each a little smaller. */
const CHIMERA_SHELL = { shade: rounded(CHIMERA_BODY), body: rounded(CHIMERA_BODY, 0.94) };

/** The plates of armour along its back, from its shoulders to its tail. */
const CHIMERA_PLATES = [
  { x: 1, width: 8.6, half: 9 },
  { x: -7, width: 6.8, half: 6.4 },
  { x: -13.4, width: 5.2, half: 4.6 },
] as const;

/**
 * A chimera: the shoulders of a bull with two curved horns, thick arms with claws, and a heavy
 * tail. Three plates in the colour of its faction are bolted along its back, and what keeps it
 * alive glows in the tubes between them.
 */
function drawChimera(g: Brush, shades: Shades): void {
  const [light, mid, dark] = shades;
  g.poly('shade', BEAST_INK.dark, [-13, -4], [-21, -1], [-21, 1], [-13, 4]);
  g.poly('shade', BEAST_INK.dark, ...CHIMERA_SHELL.shade);
  g.poly('body', BEAST_INK.hide, ...CHIMERA_SHELL.body);
  // The head, with its jaws, eyes and horns.
  for (const side of [-1, 1]) {
    g.poly('shade', WILD.jaw, [15, side * 1], [21, side * 1.4], [16, side * 4.6]);
  }
  g.oval('shade', 13.4, 0, 6.2, 5.6, BEAST_INK.dark);
  g.oval('body', 13.4, 0, 5.8, 5.2, BEAST_INK.hide);
  g.oval('top', 14.2, 0, 3.6, 2.6, BEAST_INK.light);
  for (const side of [-1, 1]) {
    g.line('body', WILD.jaw, 2.4, [10.6, side * 4], [12.6, side * 8.4], [16.6, side * 8.8]);
    g.poly('body', WILD.jaw, [16.4, side * 7.6], [21, side * 6.6], [16.6, side * 10]);
    g.disc('top', 16.4, side * 3, 1.1, WILD.eye);
  }
  for (const side of [-1, 1]) {
    const tube: [number, number][] = [
      [8, side * 5],
      [0, side * 5],
      [-12, side * 2.6],
    ];
    g.line('body', INK.dark, 2.6, ...tube);
    g.line('body', BEAST_INK.implant, 1.5, ...tube);
  }
  for (const { x, width, half } of CHIMERA_PLATES) {
    g.rect('body', x - 0.4, -half - 0.4, width + 0.8, half * 2 + 0.8, 2.6, dark);
    g.rect('body', x, -half, width, half * 2, 2.4, mid);
    g.rect('top', x + width * 0.45, 0.8 - half, width * 0.42, half * 2 - 1.6, 1.4, light);
  }
  numberPlate(g, 4.6, [0, 1], 1.7);
  g.disc('top', 11.2, 0, 2.4, INK.dark);
  g.disc('top', 11.2, 0, 1.7, BEAST_INK.implant);
}

/** A node of an implant that glows, as a ring with a dot, for fast healing. */
function node(g: Brush, x: number, y: number, radius: number): void {
  g.disc('top', x, y, radius * 1.25, INK.markUnder);
  g.disc('top', x, y, radius, BEAST_INK.implant);
  g.disc('top', x, y, radius * 0.55, INK.markUnder);
  g.disc('top', x, y, radius * 0.25, BEAST_INK.implant);
}

/** A plate of armour with a dark edge, for thick skin. */
function armour(g: Brush, x: number, y: number, width: number, height: number, edge: number): void {
  g.rect('body', x, y, width, height, edge * 2, INK.markUnder);
  g.rect('top', x + edge, y + edge, width - edge * 2, height - edge * 2, edge, INK.light);
}

/**
 * What a soldier's mutations show on the body: square plates on the shoulders, arms as thick as
 * legs with large fists, and a node on the back.
 */
function drawSoldierMutations(g: Brush, mutations: number): void {
  if (mutations & STRONG_MUSCLES) {
    for (const side of [-1, 1]) {
      g.line('body', INK.markUnder, 3.4, [0, side * 3.4], [2.6, side * 5.2], [5.4, side * 3.6]);
      g.line('body', INK.skin, 2.2, [0, side * 3.4], [2.6, side * 5.2], [5.4, side * 3.6]);
      g.disc('body', 5.6, side * 3.4, 1.9, INK.skin);
    }
  }
  if (mutations & THICK_SKIN) {
    for (const side of [-1, 1]) armour(g, -3, side * 5 - 2.2, 5, 4.4, 0.7);
  }
  if (mutations & FAST_HEALING) node(g, -3.4, 0, 2.3);
}

/** The same for a tamed beast: plates on its flanks, bulging muscles and nodes on its haunches. */
function drawBeastMutations(g: Brush, mutations: number): void {
  if (mutations & STRONG_MUSCLES) {
    for (const side of [-1, 1]) {
      for (const x of [-4.6, 3]) {
        g.oval('shade', x, side * 3.4, 3.6, 2.7, BEAST_INK.dark);
        g.oval('body', x, side * 3.2, 3.1, 2.2, BEAST_INK.light);
      }
    }
  }
  if (mutations & THICK_SKIN) {
    for (const side of [-1, 1]) {
      for (const x of [-9, 0.2]) armour(g, x, side * 6 - 2.8, 7, 5.6, 0.9);
    }
  }
  if (mutations & FAST_HEALING) {
    node(g, -7.6, 0, 2.7);
    node(g, 8.4, 0, 1.6);
  }
}

/** The same for a chimera, all of it larger. */
function drawChimeraMutations(g: Brush, mutations: number): void {
  if (mutations & STRONG_MUSCLES) {
    for (const side of [-1, 1]) {
      g.oval('shade', 7, side * 11.6, 6.4, 4.6, BEAST_INK.dark);
      g.oval('body', 7, side * 11.2, 5.6, 3.9, BEAST_INK.light);
    }
  }
  if (mutations & THICK_SKIN) {
    for (const side of [-1, 1]) {
      armour(g, -1, side * 14 - 5, 12, 10, 1.6);
      armour(g, -17, side * 11.5 - 4.5, 10, 9, 1.6);
    }
  }
  if (mutations & FAST_HEALING) {
    node(g, -11, 0, 3.8);
    for (const side of [-1, 1]) node(g, 3, side * 7.4, 2.8);
  }
}

type Shades = (typeof SIDE_SHADES)[Side];

/** Tiles per unit of the art set for what has a weapon. */
export function scaleOf(weapon: keyof typeof MUZZLE_ART): number {
  return ART_SCALE[weapon === 'deployedMech' ? 'mech' : weapon];
}

/** The same places as `MUZZLE_ART`, in tiles. */
export const MUZZLE = Object.fromEntries(
  (Object.keys(MUZZLE_ART) as (keyof typeof MUZZLE_ART)[]).map((type) => [
    type,
    { x: MUZZLE_ART[type].x * scaleOf(type), y: MUZZLE_ART[type].y * scaleOf(type) },
  ]),
) as Record<keyof typeof MUZZLE_ART, Readonly<{ x: number; y: number }>>;

/** How far the tips of the repair bot's claw reach past the end of its arm, in art units. */
const CLAW_REACH = 3;

/** Where the claw of the repair bot's arm is, in tiles, ahead of and beside its middle. */
export const REPAIR_CLAW: Readonly<{ x: number; y: number }> = {
  x: (REPAIR_ARM[2][0] + CLAW_REACH) * ART_SCALE.repairBot,
  y: REPAIR_ARM[2][1] * ART_SCALE.repairBot,
};

/** The mark of an enemy: two chevrons, a shape that doesn't depend on colour (AC-APP-005.3). */
export function drawMark(context: CanvasRenderingContext2D, faction: Side): void {
  const chevron = (colour: string, dx: number, dy: number, y: number): void => {
    context.fillStyle = colour;
    context.beginPath();
    context.moveTo(-0.2 + dx, y - 0.09 + dy);
    context.lineTo(0 + dx, y + 0.07 + dy);
    context.lineTo(0.2 + dx, y - 0.09 + dy);
    context.lineTo(0.2 + dx, y + 0.02 + dy);
    context.lineTo(0 + dx, y + 0.18 + dy);
    context.lineTo(-0.2 + dx, y + 0.02 + dy);
    context.closePath();
    context.fill();
  };
  for (const y of [-0.14, 0.06]) {
    chevron(INK.markUnder, 0.02, 0.03, y);
    chevron(MARK_INK[faction], 0, 0, y);
  }
}

/**
 * The frame of the legs in the shadow of a hull. The shadow doesn't step, so it is that of a unit that
 * stands, of a slab standing up or of a mech deploying.
 */
function shadowLegs(type: UnitType, frame: number): number {
  if (type === 'slab') return risingLegs(frame);
  return type === 'mech' ? mechFrame(Math.min(frame, STAGE), 'gear', 'shade') : 0;
}

/** Draws one sprite of a unit. The context is in tiles, centred on the unit. */
export function drawUnitSprite(context: CanvasRenderingContext2D, key: SpriteKey): void {
  const { type, faction, part, layer, mutations } = key;
  if (part === 'mark') {
    if (layer === 'body') drawMark(context, faction);
    return;
  }
  const shades = SIDE_SHADES[faction];
  const brush = new Brush(context, layer, ART_SCALE[type]);
  if (part === 'gear') {
    drawGear(brush, type, key.soldiers, key.frame, mutations);
    return;
  }
  if (part === 'hull' && layer === 'shadow') {
    drawGear(brush, type, key.soldiers, shadowLegs(type, key.frame), mutations);
  }
  switch (type) {
    case 'mainTank':
      if (part === 'turret') drawTankTurret(brush, shades);
      else if (part === 'gun') drawTankGun(brush, layer);
      else drawTankHull(brush, shades);
      break;
    case 'scoutVehicle':
      if (part === 'turret') drawScoutTurret(brush, shades);
      else if (part === 'gun') drawScoutGun(brush, layer);
      else drawScoutHull(brush, shades);
      break;
    case 'repairBot':
      drawRepairBot(brush, shades);
      break;
    case 'arcBot':
      drawArcBot(brush, layer, shades, key.frame);
      break;
    case 'mech':
      if (part === 'turret') drawMechBody(brush, shades, key.frame / STAGE);
      else if (part === 'gun') drawMechGun(brush, layer, key.frame / STAGE);
      else drawMech(brush, layer, shades, key.frame);
      break;
    case 'artillery':
      drawArtillery(brush, shades);
      break;
    case 'shieldCarrier':
      drawShieldCarrier(brush, shades, key.frame);
      break;
    case 'nipper':
      drawNipper(brush, shades);
      break;
    case 'tamedBeast':
      drawTamedBeast(brush, shades);
      drawBeastMutations(brush, mutations);
      break;
    case 'chimera':
      drawChimera(brush, shades);
      drawChimeraMutations(brush, mutations);
      break;
    case 'slab':
      drawSlab(brush, shades, key.frame);
      break;
    case 'harvester':
      drawHarvester(brush, shades, key.frame);
      break;
    case 'mobileCamp':
      drawMobileCamp(brush, shades);
      break;
    case 'rifleInfantry':
    case 'rocketInfantry':
      for (const slot of soldierSlots(key.soldiers)) {
        const g = brush.at(slot.x, slot.y);
        drawSoldier(g, shades, type === 'rocketInfantry');
        drawSoldierMutations(g, mutations);
      }
      break;
    case 'workers':
      soldierSlots(key.soldiers).forEach(({ x, y }, i) => {
        drawWorker(brush.at(x, y), shades, WORKERS[i % WORKERS.length] ?? WORKERS[0]);
      });
      break;
    case 'augmentedTrooper':
      for (const { x, y } of soldierSlots(key.soldiers)) {
        const g = brush.at(x, y);
        drawTrooper(g, shades);
        drawSoldierMutations(g, mutations);
      }
      break;
  }
}

export const UNIT_ART: SpriteArt = {
  draw: drawUnitSprite,
  reach: ({ type, part, mutations }) => {
    if (part === 'mark') return MARK_REACH;
    if (part === 'turret') return type === 'mech' ? MECH_TURRET_REACH : TURRET_REACH;
    const reach = part === 'gear' ? GEAR_REACH[type] : UNIT_REACH[type];
    return reach + mutatedReach(part, mutations);
  },
};
