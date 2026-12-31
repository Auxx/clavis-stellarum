import { fullHealthOf, unitHealthOf, type WithBonuses } from '../bonuses';
import type { Building } from '../buildings/building';
import type { Harvest } from '../economy/harvesting';
import { newShield, type Shield } from '../combat/shields';
import { type Faction, isFaction, type Side } from '../faction';
import type { Mutation, UnitType } from '../values';
import { isAlive } from './unit-traits';
import { newWorkers, type Workers } from './workers';

/** Go to a place, in tiles. */
export interface MoveOrder {
  type: 'move';
  x: number;
  y: number;
}

/**
 * Fire at one enemy unit or building until it is destroyed (AC-UNT-004.1). On a unit it
 * also ends when the unit is out of sight. A building is gone to as it is remembered, and
 * the order becomes a move once its faction sees that it isn't there (D-27.4).
 */
export interface AttackOrder {
  type: 'attack';
  targetId: number;
  /**
   * Where the target building stood, while it is out of sight. Null while the target is in
   * sight, and always for a unit.
   */
  remembered: Pick<Building, 'type' | 'x' | 'y'> | null;
  chase: Chase | null;
}

/**
 * Where the chase of a target is heading, or was when it ended out of reach, and the version
 * of the blocked grid then. Also for how many ticks the unit has waited since it ended.
 */
export interface Chase {
  x: number;
  y: number;
  version: number;
  waitedTicks: number;
}

/**
 * Repair a unit or building of the unit's faction until it is at full health (AC-UNT-008.1).
 * Only a repair bot has one. A repair bot gives itself the same order when it finds work
 * (AC-UNT-008.2); `Unit.workHome` tells the two apart.
 */
export interface RepairOrder {
  type: 'repair';
  targetId: number;
  /** Where the chase of the target is heading, or null while it is within reach. */
  chase: Chase | null;
}

/**
 * Take over an enemy building (AC-UNT-010.1). Only a repair bot has one, and it is used up by it. A
 * building out of sight is gone to as it is remembered, as with an attack.
 */
export interface HijackOrder {
  type: 'hijack';
  targetId: number;
  /** Where the building stood, while it is out of sight. Null while it is in sight. */
  remembered: Pick<Building, 'type' | 'x' | 'y'> | null;
  /** For how many ticks the bot has worked on it. Lost with the order. */
  workedTicks: number;
  /** Where the way to the building is heading, or null while it is within reach. */
  chase: Chase | null;
}

/** What a unit has been told to do. */
export type Order = MoveOrder | AttackOrder | RepairOrder | HijackOrder;

/** Where a guard stands when nothing is up, and which group it belongs to. */
export interface GuardPost extends Point {
  /** The `name` of its `GuardGroup`. */
  group: string;
  /**
   * That it is on its way to a new place, after it left its garden (AC-WAR-013.6). `foeId` is who it has stopped
   * to fight, or null. Left out once it is at its post.
   */
  fallingBack?: { foeId: number | null };
}

/** What a slab does (REQ-WLD-003). Plain data. */
export interface Grazing {
  /** `returning` is on its way back to its place, still on its feet. */
  mood: 'calm' | 'provoked' | 'returning';
  /** Its place, which it goes back to. */
  home: Point;
  /** Who provoked it last, or null if they are gone. */
  targetId: number | null;
  /** The units that were near enough to provoke it in the last tick, so that it knows who is new. */
  nearIds: number[];
  /** Who has hit it lately, and the tick of their last hit, for the same reason. */
  shooters: { id: number; tick: number }[];
  /** Whether it has gone too far, so that nobody provokes it until it is nearer to its place. */
  retreating: boolean;
  /** For how many ticks nobody has been in its sight. */
  unseenTicks: number;
  /** The tick in which it last stopped or started being calm, or null if it always has been. For the interface. */
  changedTick: number | null;
}

/** What a living unit of Shinsei's has healed, lost and mutated (REQ-UNT-013). Plain data. */
export interface Living {
  /** At most two, and never one twice. */
  mutations: Mutation[];
  /** How many it has earned and waits for a gene clinic to give it. */
  earned: number;
  /** The health it has lost since it last earned one. */
  lostHealth: number;
  /** Its health after the last tick, so that a drop since then, from anything, is a hit. */
  lastHealth: number;
  /** The last tick in which it was hit or fired, or null if it never was. */
  foughtTick: number | null;
  /** Whether it got health back in the last tick. For the interface. */
  healing: boolean;
}

/** A position on the map in tiles. Fractional, unlike a `TilePosition`. */
export interface Point {
  x: number;
  y: number;
}

/**
 * A unit's way to a place. Separate from its order, because a unit also travels
 * without one, back to its place after making way.
 */
export interface Travel {
  /** Where the unit wants to be, even if it can only get near. */
  x: number;
  y: number;
  /** Whether it is only going back to its `hold` after making way for another unit. */
  returning: boolean;
  /** The points to go to, in straight lines, or null until the path has been searched. */
  path: Point[] | null;
  /** The version of the blocked grid the path was made for, or -1 to have a new path made. */
  pathVersion: number;
  /** Which point of the path the unit is going to. */
  next: number;
  /** The nearest it has been to that point. */
  nearest: number;
  /** For how many ticks it hasn't come nearer. */
  stuckTicks: number;
  /** Where it was when it last got somewhere, and for how many ticks it has stayed near. */
  anchorX: number;
  anchorY: number;
  anchorTicks: number;
  /** Whether it stands and waits on its way, as the first of a pack do for the last. */
  paused: boolean;
}

/**
 * A unit in the mission. Plain data (A-1.13). Positions are in tiles. Angles are
 * in radians, as `Math.atan2(dy, dx)` gives them: 0 points right and they grow
 * clockwise on the screen. The turret's angle is its own direction on the map, not
 * relative to the hull. The previous position and angles are those of the tick
 * before, so the renderer can blend between ticks (A-1.10).
 */
export interface Unit {
  id: number;
  type: UnitType;
  /** The side it belongs to, which for an animal is the wildlife. */
  faction: Side;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  hullAngle: number;
  turretAngle: number;
  prevHullAngle: number;
  prevTurretAngle: number;
  health: number;
  /** The first tick on which its weapon can fire again; 0 for a weapon that is loaded. */
  nextShotTick: number;
  /** The shots left of a burst that has begun (REQ-UNT-009). 0 or left out while there is none. */
  burstShotsLeft?: number;
  /** The first tick on which damage can raise an "under attack" event again. */
  nextAlertTick: number;
  /** The current order, or null for none. */
  order: Order | null;
  /** The enemy in range that it is firing at, which it is turned towards, or null. */
  targetId: number | null;
  /** Where the unit is going, or null when it stands still. */
  travel: Travel | null;
  /**
   * The place it holds while it stands. It goes back there after making way for
   * another unit (AC-UNT-003.6).
   */
  hold: Point;
  /** For a guard of an opponent's, the place it defends and returns to. Left out for other units. */
  guardPost?: GuardPost;
  /** The work of a harvester. Made when it first has something to do. */
  harvest?: Harvest;
  /**
   * For a repair bot that is away on work it found by itself, or on its way back from it: the
   * place it goes back to, and looks for more work round (AC-UNT-008.2). Left out otherwise.
   */
  workHome?: Point;
  /** What a slab does (REQ-WLD-003). Left out for other units. */
  grazing?: Grazing;
  /**
   * For a mech that has been told to deploy, which can't be undone: the tick in which it is ready to
   * fire (AC-UNT-011.4). It takes no orders, blocks its tile and never leaves it. Left out for others.
   */
  deployed?: { readyTick: number };
  /** For a nipper that attacks nobody any more, and whom nobody attacks (AC-WLD-005.3). */
  calm?: true;
  /** For what is alive of Shinsei's (AC-UNT-013.1). Left out for other units. */
  living?: Living;
  /** For a shield carrier, its shield (REQ-UNT-017). Left out for other units. */
  shield?: Shield;
  /** For a group of workers, where they belong and who is about to have them (REQ-UNT-018). Left out for other units. */
  workers?: Workers;
}

/** A unit of a faction, and not an animal. Only these can be ordered and use what a camp has. */
export type FactionUnit = Unit & { faction: Faction };

export function isFactionUnit(unit: Unit): unit is FactionUnit {
  return isFaction(unit.faction);
}

/**
 * Whether nobody takes it for an enemy: a slab that grazes (AC-WLD-003.2), or a nipper that has
 * gathered with others round a field (AC-WLD-005.3).
 */
export function isCalm(unit: Pick<Unit, 'grazing' | 'calm'>): boolean {
  return unit.calm === true || unit.grazing?.mood === 'calm';
}

/**
 * Whether nobody attacks it by themselves, and nothing notices it as an enemy: what is calm, and workers,
 * who can't be attacked at all (AC-UNT-018.1).
 */
export function isLeftInPeace(unit: Pick<Unit, 'grazing' | 'calm' | 'workers'>): boolean {
  return unit.workers !== undefined || isCalm(unit);
}

/** The part of the mission state that holds units. */
export interface UnitStore extends WithBonuses {
  units: Unit[];
  /** The id the next unit or building gets. Ids are never reused. */
  nextId: number;
}

/** Whether it is a unit. Only units have an angle, which is how the two are told apart. */
export function isUnit(target: Unit | Building): target is Unit {
  return 'hullAngle' in target;
}

/** Adds a unit at full health, standing at a position in tiles, and returns it. */
export function createUnit<Owner extends Side>(
  state: UnitStore,
  type: UnitType,
  faction: Owner,
  x: number,
  y: number,
): Unit & { faction: Owner } {
  const unit: Unit & { faction: Owner } = {
    id: state.nextId++,
    type,
    faction,
    x,
    y,
    prevX: x,
    prevY: y,
    hullAngle: 0,
    turretAngle: 0,
    prevHullAngle: 0,
    prevTurretAngle: 0,
    health: unitHealthOf(state, type, faction),
    nextShotTick: 0,
    nextAlertTick: 0,
    order: null,
    targetId: null,
    travel: null,
    hold: { x, y },
  };
  if (type === 'slab') {
    unit.grazing = {
      mood: 'calm',
      home: { x, y },
      targetId: null,
      nearIds: [],
      shooters: [],
      retreating: false,
      unseenTicks: 0,
      changedTick: null,
    };
  }
  if (type === 'shieldCarrier') unit.shield = newShield();
  if (type === 'workers') unit.workers = newWorkers({ x, y });
  if (faction === 'green' && isAlive(type) && type !== 'workers') {
    unit.living = {
      mutations: [],
      earned: 0,
      lostHealth: 0,
      lastHealth: unit.health,
      foughtTick: null,
      healing: false,
    };
  }
  state.units.push(unit);
  return unit;
}

/** Sends a unit to a place. The movement system finds the way in the next ticks. */
export function startTravel(unit: Unit, x: number, y: number, returning = false): void {
  unit.travel = {
    x,
    y,
    returning,
    path: null,
    pathVersion: -1,
    next: 0,
    nearest: Infinity,
    stuckTicks: 0,
    anchorX: unit.x,
    anchorY: unit.y,
    anchorTicks: 0,
    paused: false,
  };
}

/** Ends a unit's travel and makes where it stands its place. Keeps its order. */
export function stopHere(unit: Unit): void {
  unit.travel = null;
  unit.hold.x = unit.x;
  unit.hold.y = unit.y;
}

/** Stops a unit, drops its order and makes where it stands its place. */
export function settle(unit: Unit): void {
  unit.order = null;
  unit.travel = null;
  unit.hold = { x: unit.x, y: unit.y };
}

/** Whether a unit is on its way somewhere, and not only going back to its place. */
export function isUnderway(unit: Unit): boolean {
  return unit.travel !== null && !unit.travel.returning;
}

/** The soldiers a squad shows (AC-UNT-002.2): 4 at full health, 1 below a quarter. */
export function soldiersShown(state: WithBonuses, unit: Unit): number {
  const share = unit.health / fullHealthOf(state, unit);
  return Math.min(4, Math.max(1, Math.ceil(share * 4)));
}
