import type { Faction, Side } from './faction';
import type { BuildingType, UnitType, WeaponType } from './values';

/** A building was destroyed in this tick. The position is that of its middle, in tiles. */
export interface BuildingDestroyed {
  type: 'destroyed';
  kind: 'building';
  id: number;
  buildingType: BuildingType;
  faction: Faction;
  x: number;
  y: number;
}

/** A unit was destroyed in this tick. The position is in tiles. */
export interface UnitDestroyed {
  type: 'destroyed';
  kind: 'unit';
  id: number;
  unitType: UnitType;
  faction: Side;
  x: number;
  y: number;
}

/**
 * A building was damaged in this tick. Not recorded again for the same building for a
 * while (AC-BLD-004.4). The position is that of its middle, in tiles.
 */
export interface BuildingUnderAttack {
  type: 'underAttack';
  kind: 'building';
  id: number;
  buildingType: BuildingType;
  faction: Faction;
  x: number;
  y: number;
}

/**
 * A unit that its owner is told about was damaged in this tick. Not recorded again for
 * a while (AC-UNT-006.3). The position is in tiles.
 */
export interface UnitUnderAttack {
  type: 'underAttack';
  kind: 'unit';
  id: number;
  unitType: UnitType;
  faction: Side;
  x: number;
  y: number;
}

/**
 * A unit or gun turret fired a shot in this tick. The positions are in tiles, as they were then. A shell
 * hits nothing yet, and flies to that place (`ShellLanded`). `forEachHit` tells who was hit by whom.
 */
export interface ShotFired {
  type: 'fired';
  weapon: WeaponType;
  faction: Side;
  /** The id of the unit or gun turret. */
  shooterId: number;
  /** Whether an overcharge made it stronger, which its flash shows (AC-BLD-008.5). Left out if not. */
  overcharged?: true;
  /** The id of the unit or building that it was fired at. */
  targetId: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

/** A shell landed in this tick (AC-UNT-012.4). The position is in tiles. */
export interface ShellLanded {
  type: 'shellLanded';
  weapon: WeaponType;
  /** The side that fired it. */
  faction: Side;
  /** The id of the unit that fired it, which may be gone. */
  shooterId: number;
  /** The ids of the units and buildings that it damaged. */
  hitIds: number[];
  x: number;
  y: number;
}

/** A harvester found no field it could go to (AC-ECO-002.4). The position is in tiles. */
export interface NoFieldLeft {
  type: 'noFieldLeft';
  id: number;
  faction: Faction;
  x: number;
  y: number;
}

/**
 * A building was taken over in this tick (AC-UNT-010.3). The faction is its new owner, and the
 * position that of its middle, in tiles.
 */
export interface BuildingHijacked {
  type: 'hijacked';
  id: number;
  buildingType: BuildingType;
  faction: Faction;
  x: number;
  y: number;
}

/**
 * An order to attack a building was refused in this tick, because the mission has the player spare
 * it (AC-ENC-004.4). The faction is that of the units, and the position that of the building's middle,
 * in tiles.
 */
export interface AttackRefused {
  type: 'attackRefused';
  id: number;
  buildingType: BuildingType;
  faction: Faction;
  x: number;
  y: number;
}

/**
 * An order to attack was refused in this tick, because the target's side has given up (AC-WAR-011.6). The
 * faction is that of the units ordered, and the position that of the target, a building's middle, in tiles.
 */
export interface TargetGaveUp {
  type: 'targetGaveUp';
  id: number;
  faction: Faction;
  x: number;
  y: number;
}

/**
 * Construction of a building began in this tick, or of a line of walls, which says so once. The
 * position is that of its middle, in tiles. A camp centre is `deployed` instead.
 */
export interface ConstructionBegan {
  type: 'constructionBegan';
  buildingType: BuildingType;
  faction: Faction;
  x: number;
  y: number;
}

/** A mobile camp deployed in this tick. The position is the middle of its camp centre, in tiles. */
export interface CampDeployed {
  type: 'deployed';
  faction: Faction;
  x: number;
  y: number;
}

/** A mech began to deploy in this tick (AC-UNT-011.4). The position is where it stood, in tiles. */
export interface MechDeploys {
  type: 'mechDeploys';
  faction: Faction;
  x: number;
  y: number;
}

/**
 * Mechs that were told to deploy can't where they stand (AC-UNT-011.3). Recorded once for an order. The
 * position is that of the first of them, in tiles.
 */
export interface MechsNotDeployed {
  type: 'mechsNotDeployed';
  faction: Faction;
  count: number;
  x: number;
  y: number;
}

/** A capacitor bank became full in this tick (AC-BLD-008.3). The position is that of its middle, in tiles. */
export interface BankFull {
  type: 'bankFull';
  id: number;
  faction: Faction;
  x: number;
  y: number;
}

/** An overcharge began in this tick, or the blackout that a flare made of one (AC-BLD-008.4, 008.7). */
export interface SurgeBegan {
  type: 'surgeBegan';
  kind: 'overcharge' | 'blackout';
  faction: Faction;
}

/**
 * A full capacitor bank exploded in this tick (AC-BLD-008.9). It is `destroyed` too. The position is
 * that of its middle, in tiles.
 */
export interface BankExploded {
  type: 'exploded';
  id: number;
  faction: Faction;
  x: number;
  y: number;
}

/**
 * A shield stopped all or part of a hit in this tick (AC-UNT-017.3). The position is that of the unit
 * that was hit, in tiles.
 */
export interface ShieldHit {
  type: 'shieldHit';
  carrierId: number;
  targetId: number;
  faction: Side;
  x: number;
  y: number;
}

/**
 * A shield went dark in this tick (AC-UNT-017.4, 017.5). The id and the position are those of its
 * carrier, in tiles.
 */
export interface ShieldDown {
  type: 'shieldDown';
  id: number;
  faction: Side;
  x: number;
  y: number;
}

/** A dark shield came back in this tick. The id and the position are those of its carrier, in tiles. */
export interface ShieldUp {
  type: 'shieldUp';
  id: number;
  faction: Side;
  x: number;
  y: number;
}

/**
 * A group of workers went over to another side in this tick (AC-UNT-018.2, 018.6). The faction is that which
 * has it now. The position is in tiles.
 */
export interface WorkersWentOver {
  type: 'workersWentOver';
  id: number;
  faction: Faction;
  x: number;
  y: number;
}

/**
 * A group of workers went into a camp centre of its faction in this tick, and is gone from the map
 * (AC-UNT-018.5). It isn't `destroyed`. The position is in tiles.
 */
export interface WorkersSafe {
  type: 'workersSafe';
  id: number;
  faction: Faction;
  x: number;
  y: number;
}

/**
 * A fuel rig was finished in this tick and begins to drain the deposit (AC-BLD-010.3). The position is that of
 * its middle, in tiles. Not recorded for one that finds the deposit empty.
 */
export interface DrainingBegan {
  type: 'drainingBegan';
  id: number;
  faction: Faction;
  x: number;
  y: number;
}

/** A goal was done or a trigger went off, by its name in the mission's script. */
export interface StoryHappened {
  type: 'happened';
  name: string;
}

/**
 * Something that happened in a tick, for the interface to show. Plain data (A-1.13).
 * The mission state holds only those of the last tick.
 */
export type MissionEvent =
  | BuildingDestroyed
  | UnitDestroyed
  | UnitUnderAttack
  | BuildingUnderAttack
  | ShotFired
  | ShellLanded
  | NoFieldLeft
  | BuildingHijacked
  | AttackRefused
  | TargetGaveUp
  | ConstructionBegan
  | CampDeployed
  | MechDeploys
  | MechsNotDeployed
  | BankFull
  | SurgeBegan
  | BankExploded
  | ShieldHit
  | ShieldDown
  | ShieldUp
  | WorkersWentOver
  | WorkersSafe
  | DrainingBegan
  | StoryHappened;
