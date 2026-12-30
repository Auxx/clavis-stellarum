import { constructionTicksOf, type WithBonuses } from '../../game/bonuses';
import type { Building } from '../../game/buildings/building';
import { TICK_RATE } from '../../game/clock';
import { type FuelBalance, turretsActive } from '../../game/economy/fuel';
import { FACTIONS, type Faction } from '../../game/faction';
import { BUILDING_TYPES, type BuildingType, VALUES } from '../../game/values';
import {
  BEAST_INK,
  BUILDING_INK,
  CITY_ROOF,
  FACTION_SHADES,
  PLANT_LIGHT,
  SHADOW_INK,
} from './palette';
import { drawHeadOffice, drawHeadOfficeRuin } from './head-office-art';
import type { CanvasFactory } from './terrain-cache';
import { drawMark, MARK_REACH } from './unit-sprites';

/**
 * Buildings are drawn after the art set (`prototypes/art-set/`) (D-9), as units are:
 * flat shapes with no outlines, seen from above, light from the upper left. They
 * never turn, so a sprite holds the whole drawing, and the shadow is a sprite of its
 * own that the renderer lays on the ground first, at a lower opacity, so that
 * the shadow of one building never falls over another one's roof.
 *
 * A gun turret's gun is a sprite of its own too, so that it can turn on its own
 * (D-9.5), and so are the dish of a radar, the drill of a survey rig or a fuel rig and the light on a
 * fuel plant. Sizes below are in tiles, from the middle of the building's footprint.
 */

/**
 * What a sprite shows. The shadows are silhouettes that the renderer lays down first. The ruin is what is
 * left when a head office is destroyed.
 */
export type BuildingPart = 'shadow' | 'body' | 'gun' | 'gunShadow' | 'light' | 'mark' | 'ruin';

/** Everything that makes one sprite differ from another. */
export interface BuildingKey {
  type: BuildingType;
  faction: Faction;
  /** How far the building has risen: 0 up to `BUILDING_STEPS` - 1, or `BUILDING_STEPS` when it is finished. */
  step: number;
  look: FuelLook;
  part: BuildingPart;
  /**
   * Which sides of a wall join up with a wall beside it: 1 top, 2 right, 4 bottom, 8 left, so
   * 0 to 15 (AC-BLD-006.1). 0 for everything but a wall.
   */
  joins: number;
}

export interface BuildingArt {
  /** Draws a sprite. The context is in tiles, with its origin in the middle of the canvas. */
  draw(context: CanvasRenderingContext2D, key: BuildingKey): void;
  /** How far the sprite reaches from its centre in any direction, in tiles. */
  reach(key: BuildingKey): number;
}

/** How a building looks for the fuel it gets (AC-ECO-004.5). */
export type FuelLook = 'full' | 'slowed' | 'dark';

/** The number of steps a building rises in. The last one is a finished building. */
export const BUILDING_STEPS = 10;

/**
 * How far a building has risen, as a step from 0 to `BUILDING_STEPS` - 1, or
 * `BUILDING_STEPS` once it is finished (AC-BLD-002.5). Rounded down, so that a
 * building makes few sprites on its way up.
 */
export function stepOf(
  state: WithBonuses,
  building: Pick<Building, 'type' | 'faction' | 'builtTicks' | 'finished'>,
): number {
  if (building.finished) return BUILDING_STEPS;
  const total = constructionTicksOf(state, building.type, building.faction);
  const share = total > 0 ? building.builtTicks / total : 0;
  return Math.min(Math.max(Math.floor(share * BUILDING_STEPS), 0), BUILDING_STEPS - 1);
}

/** How much a sprite is darkened by the fuel it gets, as the opacity of a dark layer over it. */
export const FUEL_DIMMING: Record<FuelLook, number> = { full: 0, slowed: 0.28, dark: 0.62 };

/**
 * How a building looks for its faction's fuel balance (AC-ECO-004.5). What needs no
 * fuel always looks normal. A gun turret goes dark when it stops firing, which is
 * below half the need (AC-ECO-004.4), and is otherwise normal. So do a broadcast
 * tower and a gene clinic, which then do nothing (AC-BLD-007.3, 009.3). A radar stops with any lack (D-50.4). The rest slow down
 * with the share of the need that is covered (AC-ECO-004.3), and stop with none.
 */
export function fuelLookOf(type: BuildingType, balance: FuelBalance): FuelLook {
  if (VALUES.buildings[type].fuelNeeded === 0) return 'full';
  if (type === 'gunTurret' || type === 'broadcastTower' || type === 'geneClinic')
    return turretsActive(balance) ? 'full' : 'dark';
  if (balance.efficiency >= 1) return 'full';
  if (type === 'radar') return 'dark';
  return balance.efficiency > 0 ? 'slowed' : 'dark';
}

/** Below this share of its health, a survey rig is broken: it has holes, and its lamp is out. */
const RIG_BROKEN = 0.5;

/** How a survey rig looks, which shows its damage instead of fuel. */
export function rigLookOf({ health }: Pick<Building, 'health'>): FuelLook {
  return health < VALUES.buildings.surveyRig.health * RIG_BROKEN ? 'dark' : 'full';
}

/** The shares of its health at which the look of a head office changes (AC-BLD-011.3). */
const OFFICE_DAMAGED = 2 / 3;
const OFFICE_WRECKED = 1 / 3;

/** How a head office looks for the share of its health that is left. It needs no fuel either. */
export function officeLookOf(healthLeft: number): FuelLook {
  if (healthLeft > OFFICE_DAMAGED) return 'full';
  return healthLeft > OFFICE_WRECKED ? 'slowed' : 'dark';
}

/** How fast the drill of a survey rig turns, in radians per second of the mission. */
const DRILL_SPEED = 4;
/** The way the drill points while it stands. */
const DRILL_REST = 0.4;

/** The angle of a rig's drill, in the mission's own time, so that it stands while that is paused. */
export function drillAngle(
  { drilling }: Pick<Building, 'drilling'>,
  tick: number,
  alpha: number,
): number {
  return drilling ? (((tick + alpha) / TICK_RATE) * DRILL_SPEED) % (Math.PI * 2) : DRILL_REST;
}

/** Where the shadow of each type falls, in tiles: taller buildings throw longer shadows. */
const SHADOW_LENGTH: Record<BuildingType, number> = {
  campCentre: 0.18,
  fuelPlant: 0.22,
  substrateRefinery: 0.22,
  waterPump: 0.16,
  fuelRig: 0.42,
  barracks: 0.18,
  vehicleFactory: 0.26,
  radar: 0.2,
  capacitorBank: 0.16,
  gunTurret: 0.1,
  wall: 0.07,
  surveyRig: 0.1,
  broadcastTower: 0.38,
  geneClinic: 0.2,
  headOffice: 0.7,
  dispatchTower: 0.6,
  clinic: 0.3,
  workshop: 0.24,
  market: 0.18,
  bar: 0.14,
};

/**
 * Where the shadow of a turret's gun falls, in tiles. The renderer moves the sprite by
 * this after turning it, so that the light keeps its direction (D-9.10).
 */
export const GUN_SHADOW_OFFSET = { x: 0.08, y: 0.1 } as const;
/** The same for the dish of a radar, which is higher up. */
export const DISH_SHADOW_OFFSET = { x: 0.14, y: 0.2 } as const;
const NO_OFFSET = { x: 0, y: 0 } as const;

/** Where the dish of a radar turns, from the middle of the radar downwards, in tiles. */
export const DISH_Y = -0.22;

/** Where the drill of a fuel rig turns, from the middle of the rig downwards, in tiles. */
export const RIG_DRILL_Y = 0.1;

/** How far a sprite reaches from the middle of its footprint, beyond half its longer side. */
const REACH_BEYOND = 0.7;
const GUN_REACH = 0.8;

/** The stripe of a fuel plant, which its light moves along (AC-APP-005.11). */
const PLANT_STRIPE = { x: -0.9, y: 0.18, width: 1.8, height: 0.2 } as const;
/** Half the length of the light, in tiles. */
const LIGHT_HALF = 0.36;
/** From the middle of the stripe to where the light starts and ends, so that it stays on it. */
const LIGHT_WAY = PLANT_STRIPE.width / 2 - LIGHT_HALF;
/** How strong the light is halfway. */
const LIGHT_OPACITY = 0.9;
/** How far below the middle of the plant the light is, in tiles. */
export const LIGHT_Y = PLANT_STRIPE.y + PLANT_STRIPE.height / 2;

/** How far right of the middle of the plant its light is, in tiles, for how far its round is. */
export function lightX(turn: number): number {
  return (turn * 2 - 1) * LIGHT_WAY;
}

/** How strong the light is: it fades in at the start of its way, and out at the end. */
export function lightOpacity(turn: number): number {
  return Math.sin(turn * Math.PI) * LIGHT_OPACITY;
}

/** The glass of the dome of a water pump, which the waves lie on. */
const PUMP_GLASS = { y: -0.12, radius: 0.5 } as const;
/** How far each wave is above or below the middle of the glass, in tiles. */
const WAVE_ROWS = [-0.05, 0.19] as const;
const WAVE = { length: 0.42, height: 0.045, thickness: 0.055, edge: 0.1 } as const;
/** The straight pieces of one wave. */
const WAVE_PIECES = 12;

/**
 * Draws the waves in the dome of a water pump, straight onto the canvas, moving right as `turn`
 * goes from 0 to 1. The context is in tiles, centred on the building. Each wave is only as wide
 * as the glass where it is, so that nothing has to be clipped.
 */
export function drawPumpWaves(context: CanvasRenderingContext2D, turn: number): void {
  context.strokeStyle = BUILDING_INK.wave;
  context.lineWidth = WAVE.thickness;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.beginPath();
  for (const row of WAVE_ROWS) {
    const half = Math.sqrt(PUMP_GLASS.radius ** 2 - row ** 2) - WAVE.edge;
    for (let i = 0; i <= WAVE_PIECES; i++) {
      const x = ((i / WAVE_PIECES) * 2 - 1) * half;
      // The lower one is half a wave behind.
      const phase = x / WAVE.length - turn + (row > 0 ? 0.5 : 0);
      const y = PUMP_GLASS.y + row + Math.sin(phase * Math.PI * 2) * WAVE.height;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
  }
  context.stroke();
  // As the canvas has them, for what is drawn next.
  context.lineCap = 'butt';
  context.lineJoin = 'miter';
}

/** The cells of a capacitor bank, side by side, in tiles from the middle of the building. */
const CELLS = { count: 4, left: -0.74, top: -0.66, width: 0.28, height: 0.88, step: 0.4 } as const;
/** The disc with the tick of a full bank. */
const TICK = { y: 0.5, radius: 0.27 } as const;

/**
 * Draws what a capacitor bank holds, straight onto the canvas, because it changes all the time
 * (AC-BLD-008.3). The cells fill up one after another, each from its lower edge. A full bank also has
 * a frame round its cells and a tick, so that it can be told from one that is nearly full without
 * colours. The context is in tiles, centred on the building.
 */
export function drawBankCharge(context: CanvasRenderingContext2D, share: number): void {
  const { count, left, top, width, height, step } = CELLS;
  context.fillStyle = BUILDING_INK.charge;
  for (let i = 0; i < count; i++) {
    const filled = Math.min(Math.max(share * count - i, 0), 1) * height;
    if (filled > 0) context.fillRect(left + i * step, top + height - filled, width, filled);
  }
  if (share < 1) return;
  context.strokeStyle = BUILDING_INK.full;
  context.lineWidth = 0.07;
  context.strokeRect(left - 0.07, top - 0.07, step * (count - 1) + width + 0.14, height + 0.14);
  context.fillStyle = BUILDING_INK.dark;
  context.beginPath();
  context.arc(0, TICK.y, TICK.radius, 0, Math.PI * 2);
  context.fill();
  context.lineWidth = 0.09;
  context.beginPath();
  context.moveTo(-0.13, TICK.y);
  context.lineTo(-0.03, TICK.y + 0.11);
  context.lineTo(0.15, TICK.y - 0.11);
  context.stroke();
}

export function buildingReach({ type, part }: Pick<BuildingKey, 'type' | 'part'>): number {
  if (part === 'mark') return MARK_REACH;
  if (part === 'gun' || part === 'gunShadow') return GUN_REACH;
  if (part === 'light') return LIGHT_HALF;
  const { width, height } = VALUES.buildings[type].size;
  return Math.max(width, height) / 2 + REACH_BEYOND;
}

/** How far above the top edge of a building the mark of an enemy is, to its middle, in tiles. */
export const BUILDING_MARK_GAP = 0.6;

/**
 * How far from the middle of a building anything of it can show, in tiles: its
 * sprite with its shadow, and the mark of an enemy. A building farther than this
 * from the screen can be skipped.
 */
export function buildingMargin(type: BuildingType): number {
  const { width, height } = VALUES.buildings[type].size;
  return Math.max(
    Math.max(width, height) / 2 + REACH_BEYOND,
    height / 2 + BUILDING_MARK_GAP + MARK_REACH,
  );
}

/**
 * The way a gun turret's gun points until it first fires, in radians (D-9.14). Each turret
 * has a fixed direction of its own, which differs from turret to turret.
 */
export function idleGunAngle(id: number): number {
  const goldenAngle = 2.399963;
  return (id * goldenAngle) % (Math.PI * 2);
}

export type Shades = (typeof FACTION_SHADES)[Faction];

/**
 * Draws shapes for one sprite. A shadow sprite draws every raised shape in one
 * colour, moved to where the shadow falls, and skips what lies flat on the ground.
 */
export class Painter {
  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly shadow: { x: number; y: number } | undefined,
    readonly look: FuelLook,
  ) {}

  get isShadow(): boolean {
    return this.shadow !== undefined;
  }

  /** The colour of a lamp, which goes out as the fuel does. */
  get lamp(): string {
    if (this.look === 'full') return BUILDING_INK.lamp;
    return this.look === 'slowed' ? BUILDING_INK.lampDim : BUILDING_INK.lampOff;
  }

  /** A shape on the ground, which has no shadow. */
  flat(x: number, y: number, w: number, h: number, radius: number, colour: string): void {
    if (this.shadow) return;
    this.rectPath(x, y, w, h, radius, colour);
  }

  rect(x: number, y: number, w: number, h: number, radius: number, colour: string): void {
    const { shadow } = this;
    this.rectPath(x + (shadow?.x ?? 0), y + (shadow?.y ?? 0), w, h, radius, colour);
  }

  disc(x: number, y: number, radius: number, colour: string): void {
    const { context, shadow } = this;
    context.fillStyle = shadow ? SHADOW_INK : colour;
    context.beginPath();
    context.arc(x + (shadow?.x ?? 0), y + (shadow?.y ?? 0), radius, 0, Math.PI * 2);
    context.fill();
  }

  ellipse(x: number, y: number, radiusX: number, radiusY: number, colour: string): void {
    const { context, shadow } = this;
    context.fillStyle = shadow ? SHADOW_INK : colour;
    context.beginPath();
    context.ellipse(
      x + (shadow?.x ?? 0),
      y + (shadow?.y ?? 0),
      radiusX,
      radiusY,
      0,
      0,
      Math.PI * 2,
    );
    context.fill();
  }

  poly(colour: string, ...points: [number, number][]): void {
    const { context, shadow } = this;
    context.fillStyle = shadow ? SHADOW_INK : colour;
    context.beginPath();
    points.forEach(([x, y], i) => {
      const px = x + (shadow?.x ?? 0);
      const py = y + (shadow?.y ?? 0);
      if (i) context.lineTo(px, py);
      else context.moveTo(px, py);
    });
    context.closePath();
    context.fill();
  }

  /** A block seen from above: its side shows a little below its roof. */
  box(
    x: number,
    y: number,
    w: number,
    h: number,
    rise: number,
    radius: number,
    roof: string,
    side: string = BUILDING_INK.side,
  ): void {
    this.rect(x, y + rise, w, h, radius, side);
    this.rect(x, y, w, h, radius, roof);
  }

  /** A lit window. */
  light(x: number, y: number): void {
    this.rect(x, y, 0.12, 0.09, 0.03, this.lamp);
  }

  private rectPath(
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
    colour: string,
  ): void {
    const { context } = this;
    context.fillStyle = this.shadow ? SHADOW_INK : colour;
    context.beginPath();
    context.roundRect(x, y, w, h, radius);
    context.fill();
  }
}

const INK = BUILDING_INK;

/** The camp centre: a squat hall with a dome and a ring of the faction's colour. */
function drawCampCentre(g: Painter, [light, mid, dark]: Shades): void {
  g.box(-1.2, -1.2, 2.4, 2.4, 0.14, 0.2, INK.roof);
  g.rect(-1.2, -0.12, 2.4, 0.24, 0, mid);
  g.rect(-1.2, -0.12, 2.4, 0.07, 0, light);
  g.rect(-0.3, 0.9, 0.6, 0.3, 0.06, INK.dark);
  g.disc(0, 0, 0.74, INK.side);
  g.disc(0, -0.04, 0.74, INK.pale);
  g.disc(0, -0.04, 0.58, mid);
  g.disc(0, -0.04, 0.46, dark);
  g.disc(-0.08, -0.12, 0.32, light);
  for (const x of [-1.05, 0.93]) {
    g.light(x, -1.08);
    g.light(x, 1.0);
  }
}

/** The fuel plant: a low hall with two stacks. */
function drawFuelPlant(g: Painter, [light, mid, dark]: Shades): void {
  g.box(-0.9, -0.05, 1.8, 0.9, 0.12, 0.1, INK.roof);
  const { x: left, y: top, width, height } = PLANT_STRIPE;
  g.rect(left, top, width, height, 0, mid);
  g.rect(left, top, width, 0.06, 0, light);
  for (let i = 0; i < 4; i++) g.light(-0.75 + i * 0.45, 0.58);
  for (const x of [-0.42, 0.42]) {
    g.disc(x + 0.06, -0.42, 0.4, INK.side);
    g.disc(x, -0.48, 0.4, INK.pale);
    g.disc(x, -0.48, 0.3, INK.roof);
    g.disc(x, -0.48, 0.18, dark);
  }
}

/** The light on the stripe of a fuel plant, as high as the stripe and fading out to both sides. */
function drawPlantLight(
  context: CanvasRenderingContext2D,
  type: BuildingType,
  faction: Faction,
): void {
  if (type !== 'fuelPlant') return;
  const [clear, bright] = PLANT_LIGHT[faction];
  const gradient = context.createLinearGradient(-LIGHT_HALF, 0, LIGHT_HALF, 0);
  gradient.addColorStop(0, clear);
  gradient.addColorStop(0.5, bright);
  gradient.addColorStop(1, clear);
  context.fillStyle = gradient;
  const { height } = PLANT_STRIPE;
  context.fillRect(-LIGHT_HALF, -height / 2, LIGHT_HALF * 2, height);
}

/** The substrate refinery: a processing hall beside a tall orange silo. */
function drawRefinery(g: Painter, [light, mid]: Shades): void {
  g.box(-1.4, -0.75, 1.75, 1.5, 0.14, 0.1, INK.roof);
  g.rect(-1.4, -0.1, 1.75, 0.22, 0, mid);
  g.rect(-1.4, -0.1, 1.75, 0.06, 0, light);
  for (let i = 0; i < 3; i++) g.rect(-1.25 + i * 0.5, -0.65, 0.34, 0.4, 0.06, INK.window);
  g.light(-1.25, 0.45);
  g.light(-0.35, 0.45);
  g.rect(0.3, 0.25, 0.4, 0.2, 0.05, INK.mid);
  g.disc(1.0, -0.15, 0.5, INK.side);
  g.disc(1.0, -0.22, 0.5, INK.pale);
  g.disc(1.0, -0.22, 0.38, INK.load);
  g.disc(0.92, -0.3, 0.2, INK.loadLight);
  g.rect(0.75, 0.45, 0.5, 0.35, 0.08, INK.dark);
  g.rect(0.75, 0.45, 0.5, 0.08, 0.04, INK.hazard);
}

/** The water pump: a round tank of water on a pad, with a pipe and a pump head. */
function drawWaterPump(g: Painter, [light, mid, dark]: Shades): void {
  g.disc(0, -0.04, 0.82, INK.side);
  g.disc(0, -0.12, 0.82, INK.pale);
  g.disc(0, -0.12, 0.68, mid);
  g.disc(0, -0.12, 0.58, dark);
  g.disc(0, PUMP_GLASS.y, PUMP_GLASS.radius, INK.window);
  // Small, and above the waves (see `drawPumpWaves`).
  g.disc(-0.17, -0.38, 0.1, INK.roof);
  g.rect(-0.95, 0.56, 1.1, 0.2, 0.08, INK.mid);
  g.box(0.3, 0.3, 0.6, 0.5, 0.08, 0.1, INK.roof);
  g.rect(0.3, 0.4, 0.6, 0.12, 0, light);
}

/** The barracks: a long hall with a stripe, a door and a flag. */
function drawBarracks(g: Painter, [light, mid]: Shades): void {
  g.box(-0.95, -0.6, 1.9, 1.4, 0.14, 0.1, INK.roof);
  for (let i = 0; i < 6; i++) g.rect(-0.8 + i * 0.3, -0.55, 0.05, 1.3, 0, INK.pad);
  g.rect(-0.95, -0.1, 1.9, 0.26, 0, mid);
  g.rect(-0.95, -0.1, 1.9, 0.07, 0, light);
  g.rect(-0.25, 0.4, 0.5, 0.32, 0.06, INK.dark);
  g.light(-0.75, 0.55);
  g.light(0.63, 0.55);
  g.rect(0.7, -0.96, 0.05, 0.62, 0.02, INK.dark);
  g.poly(mid, [0.75, -0.96], [1.2, -0.84], [0.75, -0.7]);
}

/** The vehicle factory: a big hall with a row of windows, a stripe and a bay door. */
function drawVehicleFactory(g: Painter, [light, mid]: Shades): void {
  g.box(-1.4, -1.2, 2.8, 2.1, 0.2, 0.12, INK.wall);
  g.rect(-1.25, -1.05, 1.7, 1.8, 0.06, INK.pale);
  for (let i = 0; i < 4; i++) g.rect(-1.15, -0.95 + i * 0.42, 1.5, 0.3, 0.05, INK.window);
  g.rect(0.7, -1.2, 0.34, 2.1, 0, mid);
  g.rect(0.7, -1.2, 0.1, 2.1, 0, light);
  g.disc(1.15, -0.7, 0.2, INK.side);
  g.disc(1.15, -0.74, 0.14, INK.dark);
  g.rect(-0.8, 0.9, 1.6, 0.52, 0.06, INK.dark);
  g.rect(-0.8, 0.88, 1.6, 0.1, 0, INK.hazard);
  g.light(-1.3, 1.1);
  g.light(1.18, 1.1);
}

/** The radar without its dish: a low hall with a stripe, and the foot that the dish turns on. */
function drawRadar(g: Painter, [light, mid]: Shades): void {
  g.box(-0.92, -0.72, 1.84, 1.45, 0.14, 0.1, INK.roof);
  g.rect(-0.92, 0.36, 1.84, 0.22, 0, mid);
  g.rect(-0.92, 0.36, 1.84, 0.06, 0, light);
  for (const x of [-0.75, -0.06, 0.63]) g.light(x, 0.64);
  g.disc(0.03, DISH_Y + 0.06, 0.36, INK.pad);
  g.disc(0, DISH_Y, 0.34, INK.side);
  g.disc(0, DISH_Y, 0.26, INK.mid);
}

/** The capacitor bank: a low block with four dark cells, which `drawBankCharge` fills. */
function drawCapacitorBank(g: Painter, [light, mid]: Shades): void {
  g.box(-0.9, -0.82, 1.8, 1.6, 0.13, 0.1, INK.roof);
  const { count, left, top, width, height, step } = CELLS;
  for (let i = 0; i < count; i++) {
    const x = left + i * step;
    g.rect(x - 0.03, top - 0.03, width + 0.06, height + 0.06, 0.04, INK.side);
    g.rect(x, top, width, height, 0, INK.cell);
  }
  g.rect(-0.9, 0.38, 1.8, 0.24, 0, mid);
  g.rect(-0.9, 0.38, 1.8, 0.07, 0, light);
  // The poles that the fuel comes in by.
  for (const x of [-0.66, 0.66]) {
    g.disc(x, 0.5, 0.13, INK.dark);
    g.disc(x, 0.5, 0.07, INK.pale);
  }
}

/**
 * The gene clinic: a ward with a round dome that bears a plus, and two glass vats in which what is
 * grown glows.
 */
function drawGeneClinic(g: Painter, [light, mid, dark]: Shades): void {
  g.box(-0.94, -0.78, 1.88, 1.56, 0.2, 0.1, INK.roof);
  g.rect(-0.94, 0.44, 1.88, 0.2, 0, mid);
  g.rect(-0.94, 0.44, 1.88, 0.06, 0, light);
  // The dome, with its plus.
  g.disc(-0.32, -0.16, 0.54, dark);
  g.disc(-0.34, -0.19, 0.48, mid);
  g.disc(-0.42, -0.28, 0.3, light);
  g.rect(-0.44, -0.54, 0.2, 0.7, 0.04, INK.roof);
  g.rect(-0.69, -0.29, 0.7, 0.2, 0.04, INK.roof);
  // The vats, each with a shape in it.
  for (const y of [-0.62, -0.02]) {
    g.rect(0.3, y, 0.56, 0.44, 0.22, INK.side);
    g.rect(0.36, y + 0.06, 0.44, 0.32, 0.16, BEAST_INK.implant);
    g.ellipse(0.58, y + 0.22, 0.14, 0.07, BEAST_INK.hide);
  }
  g.light(-0.8, 0.66);
  g.light(0.62, 0.66);
}

/**
 * The Dispatch tower, as the hub shows it: a steel tower with the board of the debts at its foot, and a
 * wider control room on top, in blue with windows all round, that carries the mast.
 */
function drawDispatchTower(g: Painter, [light, mid, dark]: Shades): void {
  g.box(-1.1, -0.5, 2.2, 1.72, 0.14, 0.1, CITY_ROOF.steel, INK.side);
  // The board, and the door under it.
  g.rect(-0.8, 0.86, 1.6, 0.34, 0.04, INK.dark);
  for (const [x, w] of [
    [-0.7, 0.34],
    [-0.28, 0.5],
    [0.3, 0.38],
  ] as const) {
    g.rect(x, 0.98, w, 0.1, 0.03, g.lamp);
  }
  // The control room.
  g.box(-1.3, -1.36, 2.6, 1.86, 0.26, 0.24, mid, dark);
  g.rect(-1.16, 0.53, 2.32, 0.15, 0.05, INK.window);
  for (let x = -0.78; x < 1; x += 0.39) g.rect(x - 0.02, 0.53, 0.04, 0.15, 0, dark);
  g.rect(-1.08, -1.14, 2.16, 1.42, 0.16, dark);
  g.rect(-1, -1.06, 2, 1.26, 0.12, light);
  g.rect(-0.9, -0.96, 1.8, 1.06, 0.08, mid);
  // The mast, on a round foot, with its arms, and what else is on the roof.
  g.disc(0, -0.43, 0.4, dark);
  g.disc(0, -0.46, 0.34, INK.pale);
  g.poly(INK.dark, [-0.05, -0.42], [0.05, -0.42], [0.03, -1.3], [-0.03, -1.3]);
  for (const [y, half] of [
    [-0.72, 0.2],
    [-0.96, 0.14],
  ] as const) {
    g.rect(-half, y, half * 2, 0.05, 0.02, INK.dark);
  }
  g.disc(0, -1.3, 0.08, g.lamp);
  g.box(0.5, -0.36, 0.3, 0.3, 0.06, 0.04, INK.roof);
  g.box(-0.8, -0.8, 0.26, 0.4, 0.06, 0.04, INK.roof);
}

/** The clinic: a bright, high block with a line of a heartbeat on its sign, and glass on the roof. */
function drawClinic(g: Painter, [light, mid]: Shades): void {
  g.box(-0.78, -0.86, 1.56, 1.42, 0.3, 0.08, CITY_ROOF.pale, INK.pad);
  for (let x = -0.68; x < 0.6; x += 0.34) g.rect(x, 0.64, 0.24, 0.12, 0.02, CITY_ROOF.cool);
  // The laboratory, with a tank that shines through the glass.
  g.box(-0.62, -0.72, 0.76, 0.6, 0.08, 0.05, CITY_ROOF.cool, INK.side);
  g.rect(-0.27, -0.72, 0.05, 0.6, 0, INK.pale);
  g.rect(-0.62, -0.45, 0.76, 0.05, 0, INK.pale);
  g.disc(0.48, -0.46, 0.2, INK.side);
  g.disc(0.46, -0.5, 0.19, INK.roof);
  g.rect(-0.78, -0.02, 1.56, 0.08, 0, mid);
  g.rect(-0.66, 0.1, 1.32, 0.36, 0.05, INK.dark);
  g.poly(
    light,
    ...ribbon(0.03, [
      [-0.58, 0.29],
      [-0.28, 0.29],
      [-0.17, 0.15],
      [-0.02, 0.42],
      [0.1, 0.22],
      [0.18, 0.29],
      [0.58, 0.29],
    ]),
  );
}

/** The workshop: a brick hall with a saw-tooth roof, a chimney and an open gate. */
function drawWorkshop(g: Painter, [light, mid]: Shades): void {
  g.box(-0.9, -0.7, 1.8, 1.28, 0.24, 0.05, CITY_ROOF.brick, CITY_ROOF.brickDark);
  // Each tooth has glass on one side and tiles on the other.
  for (const x of [-0.9, -0.3, 0.3]) {
    g.rect(x + 0.03, -0.66, 0.2, 1.2, 0.02, INK.window);
    g.rect(x + 0.23, -0.66, 0.07, 1.2, 0, CITY_ROOF.brickLight);
    for (const y of [-0.28, 0.12]) g.rect(x + 0.03, y, 0.2, 0.05, 0, CITY_ROOF.brickDark);
  }
  g.rect(-0.9, 0.44, 1.8, 0.16, 0, mid);
  g.rect(-0.9, 0.44, 1.8, 0.05, 0, light);
  g.rect(-0.62, 0.6, 0.78, 0.24, 0.02, INK.dark);
  g.rect(-0.54, 0.66, 0.62, 0.18, 0, g.lamp);
  g.disc(0.64, -0.62, 0.23, CITY_ROOF.brickDark);
  g.disc(0.62, -0.68, 0.22, CITY_ROOF.brickLight);
  g.disc(0.62, -0.68, 0.13, INK.dark);
}

/** The market: a long round roof of striped cloth, and stalls with goods in front of it. */
function drawMarket(g: Painter, [light, mid]: Shades): void {
  g.rect(-0.92, -0.62, 1.84, 1.12, 0.12, INK.side);
  const strips = 8;
  for (let strip = 0; strip < strips; strip++) {
    const x = -0.92 + (strip * 1.84) / strips;
    g.rect(x, -0.74, 1.84 / strips, 1.1, 0, strip % 2 ? CITY_ROOF.cloth : CITY_ROOF.clothOrange);
  }
  // The round roof is lighter along its ridge.
  g.flat(-0.92, -0.42, 1.84, 0.16, 0, 'rgba(255,246,222,.4)');
  g.flat(-0.92, 0.12, 1.84, 0.24, 0, 'rgba(74,37,48,.28)');
  g.rect(-0.92, 0.36, 1.84, 0.12, 0, mid);
  g.rect(-0.92, 0.36, 1.84, 0.04, 0, light);
  const goods = [INK.load, INK.window, INK.hazard, light] as const;
  goods.forEach((colour, index) => {
    const x = -0.86 + index * 0.45;
    g.box(x, 0.58, 0.36, 0.22, 0.07, 0.03, CITY_ROOF.wood, INK.side);
    for (const dx of [0.09, 0.18, 0.27]) g.disc(x + dx, 0.68, 0.055, colour);
  });
}

/** The bar: a low house with warm light, a mug on its roof, and tables on the terrace. */
function drawBar(g: Painter, [light, mid]: Shades): void {
  g.box(-0.88, -0.8, 1.76, 1.08, 0.12, 0.08, CITY_ROOF.plum, INK.dark);
  g.rect(-0.8, -0.72, 1.6, 0.92, 0.05, CITY_ROOF.plumLight);
  g.rect(-0.88, 0.2, 1.76, 0.16, 0.03, CITY_ROOF.awning);
  g.rect(-0.88, 0.2, 1.76, 0.07, 0.02, mid);
  g.rect(-0.88, 0.2, 1.76, 0.03, 0.01, light);
  // The mug, seen from the front as in the hub: its handle, the beer and the foam.
  g.rect(0.16, -0.4, 0.3, 0.38, 0.1, INK.hazard);
  g.rect(0.2, -0.31, 0.17, 0.2, 0.06, CITY_ROOF.plumLight);
  g.rect(-0.3, -0.5, 0.54, 0.58, 0.07, INK.hazard);
  g.rect(-0.24, -0.38, 0.42, 0.42, 0.04, INK.load);
  for (const x of [-0.24, -0.03, 0.18]) g.disc(x, -0.5, 0.14, INK.roof);
  g.box(-0.76, -0.62, 0.28, 0.3, 0.05, 0.04, CITY_ROOF.steel);
  for (const [x, y] of [
    [-0.6, 0.66],
    [0.02, 0.72],
    [0.62, 0.64],
  ] as const) {
    g.disc(x, y, 0.17, CITY_ROOF.wood);
    g.disc(x, y, 0.06, g.lamp);
  }
}

/** The outline of a line with corners, so thick to each side of it, up and down. */
function ribbon(half: number, line: readonly [number, number][]): [number, number][] {
  const upper = line.map(([x, y]): [number, number] => [x, y - half]);
  const lower = line.map(([x, y]): [number, number] => [x, y + half]);
  return [...upper, ...lower.reverse()];
}

/** The dish of a radar from above, looking right, round the point that it turns on. */
function drawDish(g: Painter, [light, mid]: Shades): void {
  g.ellipse(0, 0, 0.3, 0.7, INK.side);
  g.ellipse(0.07, 0, 0.23, 0.62, INK.pale);
  g.ellipse(0.11, 0, 0.14, 0.45, INK.roof);
  // The receiver, on an arm in front of the hollow.
  g.rect(0.02, -0.04, 0.5, 0.08, 0.03, INK.dark);
  g.disc(0.54, 0, 0.12, mid);
  g.disc(0.54, 0, 0.06, light);
}

/** The base of the gun turret: a round pad with a ring of the faction's colour. */
function drawTurretBase(g: Painter, [light, mid, dark]: Shades): void {
  g.disc(0.02, 0.06, 0.4, INK.side);
  g.disc(0, 0, 0.4, INK.padEdge);
  g.disc(0, 0, 0.32, INK.roof);
  g.disc(0, 0, 0.22, dark);
  g.disc(0, 0, 0.17, mid);
  g.disc(0, 0, 0.07, light);
}

/** Where the dark tips of the turret's barrels start, and how long they are, in tiles. */
const BARREL_TIP = { x: 0.55, length: 0.14 };
/** How far the end of the barrels is from the turret's middle, in tiles. */
export const TURRET_MUZZLE = BARREL_TIP.x + BARREL_TIP.length;

/** The gun of the turret, pointing right. Nothing in it is lit on one side only. */
function drawTurretGun(g: Painter, [light, mid]: Shades): void {
  g.rect(0.05, -0.2, 0.62, 0.09, 0.04, INK.mid);
  g.rect(0.05, 0.11, 0.62, 0.09, 0.04, INK.mid);
  g.rect(BARREL_TIP.x, -0.23, BARREL_TIP.length, 0.15, 0.04, INK.dark);
  g.rect(BARREL_TIP.x, 0.08, BARREL_TIP.length, 0.15, 0.04, INK.dark);
  g.rect(-0.28, -0.28, 0.56, 0.56, 0.14, mid);
  g.disc(0, 0, 0.12, light);
}

/** The survey rig, from the tutorial prototype: a round housing on four legs. */
function drawSurveyRig(g: Painter, [light, mid]: Shades): void {
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      const [footX, footY] = [x * 0.75, y * 0.58];
      g.poly(
        INK.side,
        [footX - 0.06 * x, footY + 0.06 * y],
        [footX + 0.06 * x, footY - 0.06 * y],
        [0.06 * x, -0.06 * y],
        [-0.06 * x, 0.06 * y],
      );
      g.disc(footX, footY, 0.13, INK.mid);
    }
  }
  g.disc(0, 0.06, 0.44, INK.side);
  g.disc(0, 0, 0.44, INK.roof);
  g.disc(0, 0, 0.29, mid);
  g.disc(-0.025, -0.025, 0.23, light);
  g.disc(0.32, -0.2, 0.05, g.lamp);
  if (g.look !== 'dark') return;
  for (const [x, y] of [
    [-0.36, -0.2],
    [0.27, 0.27],
    [0.5, -0.34],
    [-0.55, 0.42],
  ] as const) {
    g.poly(
      INK.dark,
      [x - 0.15, y],
      [x - 0.03, y - 0.1],
      [x + 0.13, y - 0.04],
      [x + 0.16, y + 0.06],
      [x - 0.04, y + 0.1],
    );
  }
}

/** The broadcast tower: a hall with a lattice mast behind it, which carries a wide dish. */
function drawBroadcastTower(g: Painter, [light, mid, dark]: Shades): void {
  g.box(-0.85, 0.1, 1.7, 0.7, 0.13, 0.1, INK.roof);
  g.rect(-0.85, 0.36, 1.7, 0.18, 0, mid);
  g.rect(-0.85, 0.36, 1.7, 0.06, 0, light);
  for (const x of [-0.75, -0.53, 0.41, 0.63]) g.light(x, 0.62);
  // The mast, a lattice from its feet on the roof up to the dish.
  g.poly(INK.mid, [-0.4, 0.3], [-0.3, 0.3], [-0.06, -0.5], [-0.15, -0.5]);
  g.poly(INK.mid, [0.4, 0.3], [0.3, 0.3], [0.06, -0.5], [0.15, -0.5]);
  g.rect(-0.31, 0.12, 0.62, 0.05, 0, INK.mid);
  g.poly(INK.mid, [-0.31, 0.16], [-0.27, 0.19], [0.24, -0.08], [0.2, -0.11]);
  // The dish, which looks up and to the left, so its hollow lies towards there.
  g.disc(0.06, -0.55, 0.54, INK.side);
  g.disc(0, -0.62, 0.54, INK.pale);
  g.disc(0, -0.62, 0.47, mid);
  g.disc(0, -0.62, 0.39, INK.roof);
  g.disc(0.06, -0.56, 0.29, INK.pale);
  // The receiver, on one arm from the rim.
  g.poly(INK.dark, [0.27, -0.29], [0.33, -0.35], [-0.09, -0.75], [-0.13, -0.7]);
  g.disc(-0.12, -0.74, 0.13, dark);
  g.disc(-0.12, -0.74, 0.07, g.lamp);
}

/**
 * The fuel rig: a tall derrick over the drill, with a pump house at its foot and a tank beside it. The round
 * survey rig is low and has neither.
 */
function drawFuelRig(g: Painter, [light, mid, dark]: Shades): void {
  // The tank, full of what comes up, and its pipe.
  g.rect(0.3, 0.02, 0.4, 0.1, 0, INK.mid);
  g.disc(0.68, -0.1, 0.27, INK.side);
  g.disc(0.66, -0.16, 0.27, INK.pale);
  g.disc(0.66, -0.16, 0.17, INK.charge);
  // The table that the drill turns in.
  g.disc(0, RIG_DRILL_Y, 0.3, INK.side);
  g.disc(0, RIG_DRILL_Y, 0.25, INK.cell);
  // The derrick, a lattice from its four feet up to the crown.
  for (const side of [-1, 1]) {
    g.poly(
      INK.side,
      [side * 0.38, -0.12],
      [side * 0.3, -0.12],
      [side * 0.06, -0.95],
      [side * 0.14, -0.95],
    );
    g.poly(
      INK.dark,
      [side * 0.62, 0.4],
      [side * 0.5, 0.4],
      [side * 0.08, -0.95],
      [side * 0.18, -0.95],
    );
  }
  g.rect(-0.42, -0.24, 0.84, 0.06, 0, INK.dark);
  g.rect(-0.3, -0.56, 0.6, 0.06, 0, INK.dark);
  g.poly(INK.mid, [-0.4, -0.22], [-0.34, -0.2], [0.27, -0.52], [0.22, -0.55]);
  g.poly(INK.mid, [0.4, -0.22], [0.34, -0.2], [-0.27, -0.52], [-0.22, -0.55]);
  g.box(-0.26, -1.08, 0.52, 0.2, 0.07, 0.04, INK.hazard, dark);
  g.rect(-0.26, -1.08, 0.52, 0.07, 0.03, light);
  g.disc(0, -0.96, 0.06, g.lamp);
  // The pump house.
  g.box(-0.9, 0.38, 1.8, 0.46, 0.1, 0.08, INK.roof);
  g.rect(-0.9, 0.5, 1.8, 0.16, 0, mid);
  g.rect(-0.9, 0.5, 1.8, 0.05, 0, light);
  for (const x of [-0.75, -0.06, 0.63]) g.light(x, 0.71);
}

/** The drill of a rig, seen from above: three blades. It lies in the housing, without a shadow. */
function drawDrill(g: Painter): void {
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const [length, half] = [0.21, 0.045];
    g.poly(
      INK.dark,
      [-sin * half, cos * half],
      [cos * length - sin * half, sin * length + cos * half],
      [cos * length + sin * half, sin * length - cos * half],
      [sin * half, -cos * half],
    );
  }
  g.disc(0, 0, 0.07, INK.hazard);
}

/** Half the thickness of a wall's arm, and how far its side shows below its top, in tiles. */
const WALL_HALF = 0.17;
const WALL_RISE = 0.12;
/** From the middle of a wall to the edge of its tile. */
const WALL_EDGE = 0.5;
/** How far an arm goes on into the next tile, so that no blurred edge shows where two meet. */
export const WALL_OVERLAP = 0.02;

/** The arms of a wall that end at a distance, by the bit that joins them: x, y, width, height. */
function wallArms(end: number): readonly (readonly [number, number, number, number, number])[] {
  return [
    [1, -WALL_HALF, -end, 2 * WALL_HALF, end + WALL_HALF],
    [2, -WALL_HALF, -WALL_HALF, end + WALL_HALF, 2 * WALL_HALF],
    [4, -WALL_HALF, -WALL_HALF, 2 * WALL_HALF, end + WALL_HALF],
    [8, -end, -WALL_HALF, end + WALL_HALF, 2 * WALL_HALF],
  ];
}
const WALL_ARMS = wallArms(WALL_EDGE + WALL_OVERLAP);
/** Shadows are see-through, so where they overlapped they would be darker. */
const WALL_SHADOW_ARMS = wallArms(WALL_EDGE);

/**
 * A wall: a low block with an arm to each side that joins a wall, and a post in the middle
 * with a cap in the faction's colour. On a straight run the post is a small stud instead,
 * so that every shape shows its faction. The arms end just beyond the edge of the tile, and
 * their shadows at it (moved by the shadow's offset), so that a line looks like one piece.
 */
function drawWall(g: Painter, [light, mid]: Shades, joins: number): void {
  const isStraight = joins === 5 || joins === 10;
  const arms = (g.isShadow ? WALL_SHADOW_ARMS : WALL_ARMS).filter(([bit]) => (joins & bit) !== 0);
  // The sides, which have no shadow of their own. The bottom arm's stops where the arm does.
  for (const [, x, y, w, h] of arms) {
    const top = y + WALL_RISE;
    g.flat(x, top, w, Math.min(y + h + WALL_RISE, WALL_EDGE + WALL_OVERLAP) - top, 0, INK.side);
  }
  // Under the arms, or the side of the post would show on the arm below it.
  if (!isStraight) g.flat(-0.3, -0.3 + WALL_RISE, 0.6, 0.6, 0.1, INK.side);
  for (const [bit, x, y, w, h] of arms) {
    g.rect(x, y, w, h, 0, INK.wall);
    // A light line along the top of the arm, and along its left side if it goes up or down.
    const across = bit === 1 || bit === 4;
    g.flat(x, y, across ? 0.05 : w, across ? h : 0.05, 0, INK.roof);
  }
  if (isStraight) {
    g.disc(0, 0, 0.1, mid);
    g.disc(-0.02, -0.03, 0.055, light);
    return;
  }
  g.rect(-0.3, -0.3, 0.6, 0.6, 0.1, INK.wall);
  g.flat(-0.22, -0.22, 0.44, 0.44, 0.07, mid);
  g.flat(-0.22, -0.22, 0.44, 0.12, 0.05, light);
}

function foundation(g: Painter, type: BuildingType): void {
  const { width, height } = VALUES.buildings[type].size;
  if (type === 'gunTurret') {
    g.flat(-0.5, -0.5, 1, 1, 0.2, INK.padEdge);
    g.flat(-0.44, -0.44, 0.88, 0.88, 0.16, INK.pad);
    return;
  }
  g.flat(-width / 2, -height / 2, width, height, 0.16, INK.padEdge);
  g.flat(-width / 2 + 0.06, -height / 2 + 0.06, width - 0.12, height - 0.12, 0.12, INK.pad);
}

/** The frame that stands round a building while it rises. */
function drawScaffold(g: Painter, type: BuildingType): void {
  const { width, height } = VALUES.buildings[type].size;
  const [x, y, t] = [-width / 2, -height / 2, 0.06];
  g.rect(x, y, width, t, 0, INK.scaffold);
  g.rect(x, y + height - t, width, t, 0, INK.scaffold);
  g.rect(x, y, t, height, 0, INK.scaffold);
  g.rect(x + width - t, y, t, height, 0, INK.scaffold);
  g.poly(INK.scaffold, [x, y], [x + t * 1.5, y], [-x, -y], [-x - t * 1.5, -y]);
  g.poly(INK.scaffold, [-x, y], [-x - t * 1.5, y], [x, -y], [x + t * 1.5, -y]);
  for (const [cx, cy] of [
    [x, y],
    [-x, y],
    [x, -y],
    [-x, -y],
  ] as const) {
    g.disc(cx, cy, 0.1, INK.hazard);
  }
}

/** Draws one sprite of a building. The context is in tiles, centred on the building. */
export function drawBuildingSprite(context: CanvasRenderingContext2D, key: BuildingKey): void {
  const { type, faction, part, look } = key;
  if (part === 'mark') {
    drawMark(context, faction);
    return;
  }
  if (part === 'light') {
    drawPlantLight(context, type, faction);
    return;
  }
  const shades = FACTION_SHADES[faction];
  if (part === 'ruin') {
    if (type === 'headOffice') drawHeadOfficeRuin(new Painter(context, undefined, look), shades);
    return;
  }
  const isShadow = part === 'shadow' || part === 'gunShadow';
  const length = SHADOW_LENGTH[type];
  let shadow: { x: number; y: number } | undefined;
  if (part === 'shadow') shadow = { x: length * 0.8, y: length };
  // It turns with the gun, so the renderer moves it (see `GUN_SHADOW_OFFSET`).
  if (part === 'gunShadow') shadow = NO_OFFSET;
  const g = new Painter(context, shadow, look);
  const rising = key.step < BUILDING_STEPS;
  if (part === 'gun' || part === 'gunShadow') {
    // A turret gets its gun when it is finished.
    if (type === 'gunTurret' && !rising) {
      drawTurretGun(g, shades);
      if (!isShadow) dim(context, look, GUN_REACH);
    }
    if (type === 'radar' && !rising) {
      drawDish(g, shades);
      if (!isShadow) dim(context, look, GUN_REACH);
    }
    if (type === 'surveyRig' && !isShadow) drawDrill(g);
    if (type === 'fuelRig' && !rising && !isShadow) drawDrill(g);
    return;
  }
  // A wall stands on the ground without a pad.
  if (type !== 'wall') foundation(g, type);
  if (rising) {
    // What has risen so far: the part of the building from its bottom edge up.
    const { width, height } = VALUES.buildings[type].size;
    const share = (key.step + 1) / (BUILDING_STEPS + 1);
    context.save();
    context.beginPath();
    context.rect(
      -width + (shadow?.x ?? 0),
      height / 2 - share * height + (shadow?.y ?? 0),
      width * 2,
      share * height,
    );
    context.clip();
  }
  drawBuilding(g, type, shades, key.joins);
  // A broken rig shows that by its holes, and so does a head office.
  const showsDamage = type === 'surveyRig' || type === 'headOffice';
  if (!isShadow && !rising && !showsDamage) dim(context, look, buildingReach(key));
  if (rising) {
    context.restore();
    if (!isShadow) drawScaffold(g, type);
  }
}

/** Darkens what has been drawn so far, and nothing else, for a building short of fuel. */
function dim(context: CanvasRenderingContext2D, look: FuelLook, reach: number): void {
  const opacity = FUEL_DIMMING[look];
  if (opacity === 0) return;
  context.save();
  context.globalCompositeOperation = 'source-atop';
  context.globalAlpha = opacity;
  context.fillStyle = BUILDING_INK.dim;
  context.fillRect(-reach, -reach, reach * 2, reach * 2);
  context.restore();
}

function drawBuilding(g: Painter, type: BuildingType, shades: Shades, joins: number): void {
  switch (type) {
    case 'campCentre':
      drawCampCentre(g, shades);
      break;
    case 'fuelPlant':
      drawFuelPlant(g, shades);
      break;
    case 'substrateRefinery':
      drawRefinery(g, shades);
      break;
    case 'waterPump':
      drawWaterPump(g, shades);
      break;
    case 'barracks':
      drawBarracks(g, shades);
      break;
    case 'vehicleFactory':
      drawVehicleFactory(g, shades);
      break;
    case 'radar':
      drawRadar(g, shades);
      break;
    case 'capacitorBank':
      drawCapacitorBank(g, shades);
      break;
    case 'gunTurret':
      drawTurretBase(g, shades);
      break;
    case 'wall':
      drawWall(g, shades, joins);
      break;
    case 'fuelRig':
      drawFuelRig(g, shades);
      break;
    case 'surveyRig':
      drawSurveyRig(g, shades);
      break;
    case 'broadcastTower':
      drawBroadcastTower(g, shades);
      break;
    case 'geneClinic':
      drawGeneClinic(g, shades);
      break;
    case 'headOffice':
      drawHeadOffice(g, shades);
      break;
    case 'dispatchTower':
      drawDispatchTower(g, shades);
      break;
    case 'clinic':
      drawClinic(g, shades);
      break;
    case 'workshop':
      drawWorkshop(g, shades);
      break;
    case 'market':
      drawMarket(g, shades);
      break;
    case 'bar':
      drawBar(g, shades);
      break;
  }
}

export const BUILDING_ART: BuildingArt = {
  draw: drawBuildingSprite,
  reach: buildingReach,
};

const PARTS: readonly BuildingPart[] = [
  'shadow',
  'body',
  'gun',
  'gunShadow',
  'light',
  'mark',
  'ruin',
];
/** The ways a wall can join up with those beside it. */
const WALL_SHAPES = 16;
const LOOKS: readonly FuelLook[] = ['full', 'slowed', 'dark'];

/**
 * Draws each building sprite once per zoom level and reuses it (A-1.12). There is
 * one for each type, faction, step of rising, fuel look, part and shape of a wall. Changing the
 * level drops them all, as it does for units.
 */
export class BuildingSpriteCache {
  private readonly sprites = new Map<number, HTMLCanvasElement>();
  private level = 0;
  /** Reused for the key of a sprite that has to be drawn. */
  private readonly key: BuildingKey = {
    type: 'campCentre',
    faction: 'blue',
    step: BUILDING_STEPS,
    look: 'full',
    part: 'body',
    joins: 0,
  };

  constructor(
    private readonly canvasFactory: CanvasFactory,
    private readonly art: BuildingArt,
  ) {}

  /** The sprite, drawn at `level` device pixels per tile (see `levelFor`). */
  get(
    level: number,
    type: BuildingType,
    faction: Faction,
    step: number,
    look: FuelLook,
    part: BuildingPart,
    joins = 0,
  ): HTMLCanvasElement {
    if (level !== this.level) {
      this.clear();
      this.level = level;
    }
    // Numbers as keys, because a string made for each lookup would be garbage.
    const index =
      ((((BUILDING_TYPES.indexOf(type) * FACTIONS.length + FACTIONS.indexOf(faction)) *
        (BUILDING_STEPS + 1) +
        step) *
        LOOKS.length +
        LOOKS.indexOf(look)) *
        PARTS.length +
        PARTS.indexOf(part)) *
        WALL_SHAPES +
      joins;
    let canvas = this.sprites.get(index);
    if (!canvas) {
      canvas = this.draw(type, faction, step, look, part, joins);
      this.sprites.set(index, canvas);
    }
    return canvas;
  }

  private draw(
    type: BuildingType,
    faction: Faction,
    step: number,
    look: FuelLook,
    part: BuildingPart,
    joins: number,
  ): HTMLCanvasElement {
    const key = this.key;
    key.type = type;
    key.faction = faction;
    key.step = step;
    key.look = look;
    key.part = part;
    key.joins = joins;
    const size = Math.max(Math.ceil(2 * this.art.reach(key) * this.level), 1);
    const canvas = this.canvasFactory(size, size);
    // Not through `get2d`: that context has no transparency.
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is not available');
    context.setTransform(this.level, 0, 0, this.level, size / 2, size / 2);
    this.art.draw(context, key);
    return canvas;
  }

  private clear(): void {
    for (const canvas of this.sprites.values()) {
      // Frees the memory now. Safari otherwise keeps it until garbage collection.
      canvas.width = 0;
      canvas.height = 0;
    }
    this.sprites.clear();
  }
}
