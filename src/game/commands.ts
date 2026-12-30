import type { ConstructibleType } from './buildings/availability';
import { type Building, middleOf } from './buildings/building';
import { cancelConstruction, constructBuilding } from './buildings/construction';
import { deployCamp } from './buildings/deploy';
import { constructWalls } from './buildings/walls';
import { dequeueUnit, enqueueUnit, setRally } from './buildings/production';
import { orderAttack, orderAttackRemembered } from './combat/attack';
import { isSpared } from './combat/choose-target';
import { weaponOf } from './combat/weapons';
import { orderGather, orderUnload, resumeHarvesting, stopHarvesting } from './economy/harvesting';
import { startOvercharge } from './economy/overcharge';
import { applyDebugCommand, type DebugCommand, isDebugCommand } from './debug/debug-commands';
import { hasGivenUp } from './enemy/gave-up';
import type { Faction, Side } from './faction';
import type { TilePosition } from './map/map-data';
import type { MissionState } from './mission';
import { endCountdown } from './story/goals';
import { endLastWords } from './story/script';
import { deployMechs } from './units/mech';
import { orderMove } from './units/order-move';
import { orderHijack } from './units/hijack';
import { endOwnWork, orderRepair } from './units/repair';
import { endOwnWay } from './units/workers';
import { isFactionUnit, isUnit, type Point, settle, type Unit } from './units/unit';
import type { BuildingType, UnitType } from './values';
import { canSee, isPlaceInSight } from './vision';

/** What every command says: who gives it, and to which units. */
interface UnitCommand {
  faction: Faction;
  unitIds: readonly number[];
}

/**
 * What a player tells the game logic to do. Plain data, so a list of commands can
 * repeat a mission (A-1.31).
 */
export type Command =
  /** Go to a point, in tiles, or as near as possible. */
  | (UnitCommand & { type: 'move'; x: number; y: number })
  /**
   * Fire at an enemy unit or building, going after it (AC-UNT-004.1). The building may be one
   * that is only remembered (AC-CTL-002.7). Units without a weapon ignore it. Refused for a building
   * that the player has to spare, and then they go on with what they did (AC-ENC-004.4). Nobody attacks
   * workers, so it is a move to where they are, for units without a weapon too (AC-UNT-018.1). Refused too
   * for a unit or building of a side that has given up (AC-WAR-011.6).
   */
  | (UnitCommand & { type: 'attack'; targetId: number })
  /**
   * Gather from the field nearest to a place, in tiles, and keep doing so. Units other than
   * harvesters ignore it.
   */
  | (UnitCommand & { type: 'gather'; x: number; y: number })
  /**
   * Repair a damaged vehicle or finished building of the faction (AC-UNT-008.1). Ignored for
   * what can't be repaired, and by units other than repair bots.
   */
  | (UnitCommand & { type: 'repair'; targetId: number })
  /**
   * Take over an enemy building that the faction sees or remembers (AC-UNT-010.1). Ignored for what
   * can't be hijacked, and by units other than repair bots.
   */
  | (UnitCommand & { type: 'hijack'; targetId: number })
  /** Take the load to a refinery of the faction. Units other than harvesters ignore it. */
  | (UnitCommand & { type: 'unload'; buildingId: number })
  /** Drop the order and stay (AC-CTL-002.5). */
  | (UnitCommand & { type: 'stop' })
  /**
   * Turn mobile camps into camp centres where they fit (AC-BLD-001.3), and mechs into turrets (AC-UNT-011.2).
   * Other units ignore it.
   */
  | (UnitCommand & { type: 'deploy' })
  /** Start constructing a building with its top-left tile at a place (AC-BLD-002.3). */
  | {
      type: 'construct';
      faction: Faction;
      buildingType: ConstructibleType;
      x: number;
      y: number;
    }
  /**
   * Start constructing a straight line of walls from one tile to another, both included
   * (AC-BLD-006.1 to 006.3). Tiles where no wall can stand are left out. Ignored if it is no line.
   */
  | { type: 'constructWalls'; faction: Faction; from: TilePosition; to: TilePosition }
  /**
   * Cancel an unfinished building and get its cost back (AC-BLD-002.7). For a wall, the whole
   * line that is not finished (AC-BLD-006.3).
   */
  | { type: 'cancelConstruction'; faction: Faction; buildingId: number }
  /** Add a unit to a production building's queue, paying for it at once (AC-BLD-003.3). */
  | { type: 'enqueue'; faction: Faction; buildingId: number; unitType: UnitType }
  /**
   * Take the unit at a place in the queue out, the first being in progress, and get its cost
   * back. Ignored if the unit there is not of the type given, so an old command does no harm.
   */
  | {
      type: 'dequeue';
      faction: Faction;
      buildingId: number;
      index: number;
      unitType: UnitType;
    }
  /** Empty a full capacitor bank to overcharge all of the faction's buildings (AC-BLD-008.4). */
  | { type: 'overcharge'; faction: Faction; buildingId: number }
  /** Set where a production building's units gather, in tiles (AC-BLD-003.5). */
  | { type: 'setRally'; faction: Faction; buildingId: number; x: number; y: number }
  /**
   * The player has heard the last words of the story, so the mission can end. Ignored before
   * the last goal is done.
   */
  | { type: 'storyHeard' }
  /** The player ends the countdown of a goal, by its id. Ignored for one that they can't end (AC-WAR-003.2). */
  | { type: 'endCountdown'; goal: string }
  | DebugCommand;

/**
 * Applies commands in the order they were sent. A command may be older than the state,
 * so units that are gone or destroyed are left out, and so are those of another faction.
 */
export function applyCommands(state: MissionState, commands: readonly Command[]): void {
  for (const command of commands) {
    // A faction that has given up does nothing any more (AC-WAR-011.6).
    if ('faction' in command && !isDebugCommand(command) && hasGivenUp(state, command.faction)) {
      continue;
    }
    if (command.type === 'construct') {
      constructBuilding(state, command.faction, command.buildingType, command.x, command.y);
      continue;
    }
    if (command.type === 'constructWalls') {
      constructWalls(state, command.faction, command.from, command.to);
      continue;
    }
    if (command.type === 'cancelConstruction') {
      cancelConstruction(state, command.faction, command.buildingId);
      continue;
    }
    if (command.type === 'enqueue') {
      enqueueUnit(state, command.faction, command.buildingId, command.unitType);
      continue;
    }
    if (command.type === 'dequeue') {
      dequeueUnit(state, command.faction, command.buildingId, command.index, command.unitType);
      continue;
    }
    if (command.type === 'setRally') {
      setRally(state, command.faction, command.buildingId, command.x, command.y);
      continue;
    }
    if (command.type === 'overcharge') {
      startOvercharge(state, command.faction, command.buildingId);
      continue;
    }
    if (command.type === 'storyHeard') {
      endLastWords(state);
      continue;
    }
    if (command.type === 'endCountdown') {
      endCountdown(state, command.goal);
      continue;
    }
    if (isDebugCommand(command)) {
      applyDebugCommand(state, command);
      continue;
    }
    const ids = new Set(command.unitIds);
    // Animals belong to no faction, so no command reaches one (AC-WLD-001.2).
    const units = state.units.filter(isFactionUnit).filter(
      // A deployed mech takes no more orders (AC-UNT-011.5).
      ({ id, faction, health, deployed }) =>
        ids.has(id) && faction === command.faction && health > 0 && !deployed,
    );
    switch (command.type) {
      case 'move':
        move(state, units, command);
        break;
      case 'gather':
        units.forEach((unit) => orderGather(state, unit, command.x, command.y));
        break;
      case 'unload':
        units.forEach((unit) => orderUnload(state, unit, command.buildingId));
        break;
      case 'attack':
        attack(state, command.faction, units, command.targetId);
        break;
      case 'repair':
        units.forEach((unit) => orderRepair(state, unit, command.targetId));
        break;
      case 'hijack':
        units.forEach((unit) => orderHijack(state, unit, command.targetId));
        break;
      case 'stop':
        units.forEach((unit) => {
          settle(unit);
          stopHarvesting(unit);
          endOwnWork(unit);
          endOwnWay(unit);
        });
        break;
      case 'deploy':
        // An earlier camp in the list may have moved a later one, or taken its place.
        units.forEach((unit) => unit.type === 'mobileCamp' && deployCamp(state, unit));
        deployMechs(
          state,
          units.filter(({ type }) => type === 'mech'),
        );
        break;
    }
  }
}

function move(state: MissionState, units: readonly Unit[], { x, y }: Point): void {
  orderMove(
    state,
    units.map(({ id }) => id),
    x,
    y,
  );
  // Once they are there, harvesters go on harvesting.
  units.forEach(resumeHarvesting);
  units.forEach(endOwnWork);
  units.forEach(endOwnWay);
}

/** Whether a building is one to spare, which is then told (AC-ENC-004.4). */
function refuseAttack(
  state: MissionState,
  faction: Faction,
  building: { id: number; type: BuildingType; x: number; y: number },
): boolean {
  const { id, type } = building;
  if (!isSpared(state, faction, type)) return false;
  state.events.push({
    type: 'attackRefused',
    id,
    buildingType: type,
    faction,
    ...middleOf(building),
  });
  return true;
}

/** Whether a target is of a side that has given up, which is then told (AC-WAR-011.6). */
function refuseGivenUp(
  state: MissionState,
  faction: Faction,
  target: { id: number; faction: Side },
  { x, y }: Point,
): boolean {
  if (!hasGivenUp(state, target.faction)) return false;
  state.events.push({ type: 'targetGaveUp', id: target.id, faction, x, y });
  return true;
}

/**
 * Orders the units that have a weapon to attack, if the target is an enemy they can see or
 * a building that they remember and don't see.
 */
function attack(
  state: MissionState,
  faction: Faction,
  units: readonly Unit[],
  targetId: number,
): void {
  // The app may send an order for units that are gone by now.
  if (units.length === 0) return;
  const armed = units.filter((unit) => weaponOf(unit) !== null);
  // Units and buildings never share an id.
  const target: Unit | Building | undefined =
    state.units.find(({ id }) => id === targetId) ??
    state.buildings.find(({ id }) => id === targetId);
  if (target && target.faction !== faction && target.health > 0 && canSee(state, faction, target)) {
    if (isUnit(target) && target.workers) {
      move(state, units, target);
      return;
    }
    const at = isUnit(target) ? target : middleOf(target);
    if (refuseGivenUp(state, faction, target, at)) return;
    if (!isUnit(target) && refuseAttack(state, faction, target)) return;
    for (const unit of armed) orderAttack(state, unit, target);
    return;
  }
  // Whether the building still stands makes no difference, or the order would tell.
  const known = state.vision[faction].remembered.find(({ id }) => id === targetId);
  if (!known || isPlaceInSight(state, faction, known)) return;
  if (refuseGivenUp(state, faction, known, middleOf(known))) return;
  if (refuseAttack(state, faction, known)) return;
  for (const unit of armed) orderAttackRemembered(state, unit, targetId, known);
}
