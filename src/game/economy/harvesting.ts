import { gatheredPerTick, harvesterLoadOf, loadShareOf } from '../bonuses';
import type { Building } from '../buildings/building';
import { secondsToTicks } from '../clock';
import type { Faction } from '../faction';
import { inBounds, type TilePosition, TileKind } from '../map/map-data';
import type { MissionState } from '../mission';
import { findPath } from '../path/find-path';
import { nearestTile } from '../path/nearest-tile';
import { orderMove } from '../units/order-move';
import {
  type FactionUnit,
  isFactionUnit,
  isUnderway,
  type Point,
  startTravel,
  stopHere,
  type Unit,
} from '../units/unit';
import { VALUES } from '../values';
import { isRevealed } from '../vision';
import { noteUnloaded } from '../wildlife/harvest-packs';
import { factionFuel } from './fuel';
import {
  dockTiles,
  isAtRefinery,
  isWorkingRefinery,
  refineryOf,
  unloadingTurns,
} from './refinery-dock';

/** What a harvester is doing (AC-ECO-002.1). */
export type HarvestPhase =
  /** Has no field to go to yet, and looks for one. Also when there is none left. */
  | 'looking'
  | 'goingToField'
  | 'gathering'
  /** On its way to a refinery, or waiting for there to be one. */
  | 'returning'
  /** At a refinery, waiting for its turn. */
  | 'waiting'
  | 'unloading'
  /** An opponent's, whose last refinery is gone: on its way to its refuge, or there (AC-WAR-008.5). */
  | 'fleeing'
  /** Told to stop, so it does nothing until the next order. */
  | 'stopped';

/** The work of a harvester. Plain data (A-1.13). It rests while the unit has an order. */
export interface Harvest {
  phase: HarvestPhase;
  /** How much substrate it carries. Lost with the harvester (AC-ECO-002.6). */
  load: number;
  /** The index of the field tile it last gathered from, or null if it never has. */
  field: number | null;
  /** Where the player told it to gather, or null for the field nearest to itself. */
  near: Point | null;
  /**
   * The index of the tile it works at or is going to: of the field, or next to the
   * refinery. Other harvesters choose another one if they can.
   */
  tile: number | null;
  /** The refinery it takes its load to, or null until it has chosen one. */
  refineryId: number | null;
  /** The tick on which it got to the refinery. */
  arrivedTick: number;
  /** How far along the unloading is, in ticks at full speed. */
  progress: number;
  /** The load it had when it began to unload, of which `progress` says how much has moved. */
  unloadingLoad: number;
  /**
   * The first tick on which it looks for a field or refinery again, after finding none, or
   * sets out again when it is fleeing.
   */
  retryTick: number;
  /** Whether the player has been told that there is no field left for it. */
  toldNoField: boolean;
}

/**
 * How near the middle of a field tile a harvester can gather from it, in tiles. More than
 * the width of a harvester, so that several can share the last tile.
 */
const GATHER_REACH = 1.5;

/** How much farther a harvester goes, in tiles, rather than share a tile with another. */
const DETOUR = 8;

/** How long a harvester that found nowhere to go waits before it looks again. */
const RETRY_TICKS = secondsToTicks(1);

/**
 * How many harvesters look for a field or refinery in one tick, because in vain that goes
 * through the whole map. The others wait for the next ticks.
 */
const SEARCHES_PER_TICK = 1;

/** How near its refuge a fleeing harvester has to get to stay there, in tiles. */
const AT_REFUGE = 6;

/**
 * How long after it set out a fleeing harvester that stands short of its refuge tries again. Much longer than
 * for a field, because one that finds the refuge crowded or closed off tries for the rest of the mission.
 */
const REFUGE_RETRY_TICKS = secondsToTicks(10);

/** Rounding must not leave a crumb on a tile, or keep a load from being full. */
const CRUMB = 1e-6;

/** The work of a harvester, made when first needed. */
function harvestOf(unit: Unit): Harvest {
  return (unit.harvest ??= {
    phase: 'looking',
    load: 0,
    field: null,
    near: null,
    tile: null,
    refineryId: null,
    arrivedTick: 0,
    progress: 0,
    unloadingLoad: 0,
    retryTick: 0,
    toldNoField: false,
  });
}

/** Drops what a harvester was doing, but not its load. */
function restart(unit: Unit, phase: HarvestPhase): Harvest {
  const harvest = harvestOf(unit);
  harvest.phase = phase;
  harvest.near = null;
  harvest.tile = null;
  harvest.refineryId = null;
  harvest.progress = 0;
  harvest.retryTick = 0;
  return harvest;
}

/**
 * Tells a harvester to start over once it is without an order, as after a move. Other
 * units ignore it, as they do the orders below.
 */
export function resumeHarvesting(unit: Unit): void {
  if (unit.type === 'harvester') restart(unit, 'looking');
}

/** Tells a harvester to do nothing until its next order (AC-CTL-002.5). */
export function stopHarvesting(unit: Unit): void {
  if (unit.type === 'harvester') restart(unit, 'stopped');
}

/**
 * Orders a harvester to gather from the field nearest to a place, in tiles, now and after
 * each time it has unloaded. If it is full, it unloads first (REQ-CTL-002).
 */
export function orderGather(state: MissionState, unit: Unit, x: number, y: number): void {
  if (unit.type !== 'harvester' || !inBounds(state.map, Math.floor(x), Math.floor(y))) return;
  unit.order = null;
  stopHere(unit);
  restart(unit, 'looking').near = { x, y };
}

/** Orders a harvester to take what it has to one refinery of its faction (REQ-CTL-002). */
export function orderUnload(state: MissionState, unit: FactionUnit, buildingId: number): void {
  if (unit.type !== 'harvester' || !refineryOf(state, unit.faction, buildingId)) return;
  const work = harvestOf(unit);
  const isThere = work.phase === 'waiting' || work.phase === 'unloading';
  if (isThere && work.refineryId === buildingId) {
    // It keeps its turn, and only forgets which field it was told to go back to.
    work.near = null;
    return;
  }
  unit.order = null;
  stopHere(unit);
  restart(unit, 'returning').refineryId = buildingId;
}

/** What every harvester needs to know in a tick. */
interface Round {
  state: MissionState;
  harvesters: readonly FactionUnit[];
  turns: ReadonlyMap<number, number>;
  /** The speed at which each faction's refineries work, once it has been needed. */
  speeds: Map<Faction, number>;
  /** How many more may look for a field or refinery in this tick. */
  searchesLeft: number;
}

/**
 * Lets the harvesters that have no order gather substrate and bring it to a refinery
 * (REQ-ECO-002). Must run after the shots of the tick, so that a destroyed harvester or
 * refinery no longer delivers anything.
 */
export function harvest(state: MissionState): void {
  const harvesters = state.units
    .filter(isFactionUnit)
    .filter(({ type, health }) => type === 'harvester' && health > 0);
  if (harvesters.length === 0) return;
  flee(state, harvesters);
  const round: Round = {
    state,
    harvesters,
    turns: unloadingTurns(harvesters),
    speeds: new Map(),
    searchesLeft: SEARCHES_PER_TICK,
  };
  for (let i = 0; i < harvesters.length; i++) {
    // Another one is first in each tick, so that everyone gets to look.
    const unit = harvesters[(i + state.tick) % harvesters.length] as FactionUnit;
    const work = harvestOf(unit);
    if (unit.order === null) PHASES[work.phase](round, unit, work);
  }
}

/**
 * Has the harvesters of an opponent make for their refuge once its last refinery is gone
 * (AC-WAR-008.5). They keep their loads, and never go back to work, because no refinery comes back.
 * One that was held up on the way sets out again.
 */
function flee(state: MissionState, harvesters: readonly FactionUnit[]): void {
  const opponent = state.opponentHarvesting;
  if (!opponent?.refuge) return;
  const { faction, refuge } = opponent;
  if (state.buildings.some((building) => isWorkingRefinery(building, faction))) return;
  const settingOut: number[] = [];
  for (const unit of harvesters) {
    if (unit.faction !== faction) continue;
    let work = harvestOf(unit);
    if (work.phase === 'fleeing') {
      if (unit.order !== null || isUnderway(unit) || state.tick < work.retryTick) continue;
      if (Math.hypot(unit.x - refuge.x, unit.y - refuge.y) <= AT_REFUGE) continue;
    } else {
      work = restart(unit, 'fleeing');
    }
    work.retryTick = state.tick + REFUGE_RETRY_TICKS;
    settingOut.push(unit.id);
  }
  // All at once, so that each gets a place of its own.
  if (settingOut.length > 0) orderMove(state, settingOut, refuge.x, refuge.y);
}

const PHASES: Record<HarvestPhase, (round: Round, unit: FactionUnit, work: Harvest) => void> = {
  looking: (round, unit, work) => {
    // A new one first goes to the rally point of its factory.
    if (!isUnderway(unit) && round.state.tick >= work.retryTick) goToField(round, unit, work);
  },
  goingToField: arriveAtField,
  gathering: gather,
  returning: arriveAtRefinery,
  waiting: (round, unit, work) => {
    const refinery = keepRefinery(round, unit, work);
    if (refinery && round.turns.get(refinery.id) === unit.id) {
      work.phase = 'unloading';
      work.progress = 0;
      work.unloadingLoad = work.load;
    }
  },
  unloading: unload,
  // `flee` looks after it.
  fleeing: () => undefined,
  stopped: () => undefined,
};

function tileOf({ x, y }: Point): TilePosition {
  return { x: Math.floor(x), y: Math.floor(y) };
}

/** The middle of a tile. */
function middleOfTile({ map }: MissionState, index: number): Point {
  const x = index % map.width;
  return { x: x + 0.5, y: (index - x) / map.width + 0.5 };
}

/** Whether another harvester works at a tile or is going there. */
function isTakenFrom({ harvesters }: Round, unit: FactionUnit): (index: number) => boolean {
  const taken = new Set(
    harvesters.map((other) => (other === unit ? null : (other.harvest?.tile ?? null))),
  );
  return (index) => taken.has(index);
}

/** Sends a harvester to a tile. */
function goTo(state: MissionState, unit: FactionUnit, work: Harvest, tile: number): void {
  work.tile = tile;
  const { x, y } = middleOfTile(state, tile);
  startTravel(unit, x, y);
}

/** The nearest known tile with substrate, preferably one that no other harvester uses. */
function findField(round: Round, unit: FactionUnit, from: Point): number | undefined {
  const { map, blocked } = round.state;
  const isField = (index: number) =>
    (map.substrate[index] as number) > 0 &&
    isRevealed(round.state, unit.faction, tileOf(middleOfTile(round.state, index)));
  return nearestTile(blocked, tileOf(from), isField, isTakenFrom(round, unit), DETOUR);
}

/** Whether a harvester may search in this tick. If not, it stops and does so in a later one. */
function maySearch(round: Round, unit: FactionUnit): boolean {
  if (round.searchesLeft > 0) {
    round.searchesLeft--;
    return true;
  }
  stopHere(unit);
  return false;
}

function canReach(state: MissionState, unit: FactionUnit, tile: number): boolean {
  const target = tileOf(middleOfTile(state, tile));
  const start = tileOf(unit);
  if (start.x === target.x && start.y === target.y) return true;
  const end = findPath(state.blocked, start, target).at(-1);
  return end?.x === target.x && end.y === target.y;
}

/** Sends a harvester to a field, or to a refinery if it is full or there is no field left. */
function goToField(round: Round, unit: FactionUnit, work: Harvest): void {
  const { state } = round;
  work.tile = null;
  if (work.load >= harvesterLoadOf(state, unit.faction)) {
    goToRefinery(round, unit, work);
    return;
  }
  work.phase = 'looking';
  // Without substrate anywhere there is nothing to search for.
  const isAnyLeft = state.map.substrate.some((amount) => amount > 0);
  if (isAnyLeft && !maySearch(round, unit)) return;
  let tile: number | undefined;
  if (isAnyLeft && work.near) {
    tile = findField(round, unit, work.near);
    if (tile === undefined || !canReach(state, unit, tile)) {
      // It looks round itself in the next tick instead.
      work.near = null;
      return;
    }
  } else if (isAnyLeft) {
    tile = findField(round, unit, unit);
  }
  if (tile !== undefined) {
    work.toldNoField = false;
    work.phase = 'goingToField';
    goTo(state, unit, work, tile);
    return;
  }
  if (!work.toldNoField) {
    const { id, faction, x, y } = unit;
    state.events.push({ type: 'noFieldLeft', id, faction, x, y });
    work.toldNoField = true;
  }
  if (work.load > 0) {
    goToRefinery(round, unit, work);
    return;
  }
  work.retryTick = state.tick + RETRY_TICKS;
}

function arriveAtField(round: Round, unit: FactionUnit, work: Harvest): void {
  const { state } = round;
  const tile = work.tile as number;
  if (state.map.substrate[tile] === 0) {
    // Others have emptied it in the meantime.
    goToField(round, unit, work);
  } else if (isUnderway(unit)) {
    return;
  } else if (isAtTile(state, unit, tile)) {
    work.phase = 'gathering';
  } else {
    // Something is in the way. It may be the way to the place the player chose.
    work.phase = 'looking';
    work.near = null;
    work.tile = null;
    work.retryTick = state.tick + RETRY_TICKS;
  }
}

function isAtTile(state: MissionState, unit: FactionUnit, tile: number): boolean {
  const { x, y } = middleOfTile(state, tile);
  return Math.hypot(unit.x - x, unit.y - y) <= GATHER_REACH;
}

/** Takes one tick's worth of substrate from the tile (AC-ECO-002.3). */
function gather(round: Round, unit: FactionUnit, work: Harvest): void {
  const { state } = round;
  const { map } = state;
  const tile = work.tile as number;
  if (!isAtTile(state, unit, tile)) {
    // Pushed away by others. It either goes back by itself, or has lost its place.
    if (!unit.travel) goToField(round, unit, work);
    return;
  }
  const harvesterLoad = harvesterLoadOf(state, unit.faction);
  const amount = map.substrate[tile] as number;
  const taken = Math.min(gatheredPerTick(state, unit.faction), harvesterLoad - work.load, amount);
  const isEmpty = amount - taken < CRUMB;
  map.substrate[tile] = isEmpty ? 0 : amount - taken;
  if (isEmpty) map.tiles[tile] = TileKind.Ground;
  work.load += taken;
  work.field = tile;
  if (work.load > harvesterLoad - CRUMB) work.load = harvesterLoad;
  // Full or not, that finds out where to go next.
  if (isEmpty || work.load === harvesterLoad) goToField(round, unit, work);
}

/** Sends a harvester to the refinery it has, or else to the nearest. Waits if there is none. */
function goToRefinery(round: Round, unit: FactionUnit, work: Harvest): void {
  const { state } = round;
  work.phase = 'returning';
  work.tile = null;
  if (!refineryOf(state, unit.faction, work.refineryId)) work.refineryId = null;
  const docks = dockTiles(state, unit.faction, work.refineryId);
  if (docks.size > 0) {
    if (!maySearch(round, unit)) return;
    const isDock = (index: number) => docks.has(index);
    const isTaken = isTakenFrom(round, unit);
    const tile = nearestTile(state.blocked, tileOf(unit), isDock, isTaken, DETOUR);
    if (tile !== undefined) {
      work.refineryId = docks.get(tile) as number;
      goTo(state, unit, work, tile);
      return;
    }
  }
  // If it can't get to the one it has, any other will do the next time.
  work.refineryId = null;
  work.retryTick = state.tick + RETRY_TICKS;
}

function arriveAtRefinery(round: Round, unit: FactionUnit, work: Harvest): void {
  const { state } = round;
  if (work.tile === null) {
    if (state.tick >= work.retryTick) goToRefinery(round, unit, work);
    return;
  }
  const refinery = refineryOf(state, unit.faction, work.refineryId);
  if (!refinery) {
    stopHere(unit);
    goToRefinery(round, unit, work);
  } else if (isUnderway(unit)) {
    return;
  } else if (!isAtRefinery(refinery, unit)) {
    // Something is in the way.
    work.tile = null;
    work.retryTick = state.tick + RETRY_TICKS;
  } else if (work.load === 0) {
    leaveRefinery(round, unit, work);
  } else {
    work.phase = 'waiting';
    work.arrivedTick = state.tick;
  }
}

/**
 * The refinery that a harvester waits or unloads at. If that is gone, or the harvester has
 * been pushed away from it for good, sends it to one again and gives undefined.
 */
function keepRefinery(round: Round, unit: FactionUnit, work: Harvest): Building | undefined {
  const refinery = refineryOf(round.state, unit.faction, work.refineryId);
  if (refinery && isAtRefinery(refinery, unit)) return refinery;
  // While it is on its way back to its place, it only has to wait.
  if (!refinery || !unit.travel) goToRefinery(round, unit, work);
  return undefined;
}

/**
 * Unloads bit by bit, at the speed at which the refinery works (AC-ECO-002.2, 004.3). What
 * has arrived is the player's at once (D-21.11).
 */
function unload(round: Round, unit: FactionUnit, work: Harvest): void {
  if (!keepRefinery(round, unit, work)) return;
  const { state, speeds } = round;
  let speed = speeds.get(unit.faction);
  if (speed === undefined) {
    speed = factionFuel(state, unit.faction).efficiency;
    speeds.set(unit.faction, speed);
  }
  work.progress += speed;
  const fullTime = secondsToTicks(VALUES.economy.unloadTime);
  if (work.progress < fullTime) {
    // Whole units only, because fractions don't add up to the whole load. The rounding of
    // what has moved so far keeps a crumb of an earlier subtraction from counting.
    const moved = Math.floor((work.unloadingLoad * work.progress) / fullTime);
    const more = moved - Math.round(work.unloadingLoad - work.load);
    deliver(state, unit, work, more, false);
    return;
  }
  deliver(state, unit, work, work.load, true);
  work.load = 0;
  leaveRefinery(round, unit, work);
}

/** Rounds to a millionth. Dividing gives the nearest number there is, which multiplying doesn't. */
const withoutCrumb = (amount: number) => Math.round(amount * 1e6) / 1e6;

/**
 * What the player gets for the next part of a load, which better refining makes more than the part.
 * It is worked out from all that has moved of the load, so that the whole load comes out exactly.
 * Before the last part it is in whole units, as what moves is.
 */
function receivedFor(share: number, work: Harvest, amount: number, isLast: boolean): number {
  if (share === 1) return amount;
  const before = Math.round(work.unloadingLoad - work.load);
  const upTo = isLast
    ? withoutCrumb(work.unloadingLoad * share)
    : Math.floor((before + amount) * share + CRUMB);
  return upTo - Math.floor(before * share + CRUMB);
}

/** Moves a part of the load of a harvester to what its faction has. */
function deliver(
  state: MissionState,
  unit: FactionUnit,
  work: Harvest,
  amount: number,
  isLast: boolean,
): void {
  const share = loadShareOf(state, unit.faction);
  state.resources[unit.faction].substrate += receivedFor(share, work, amount, isLast);
  work.load -= amount;
  if (work.field !== null) noteUnloaded(state, unit.faction, amount, work.field);
}

function leaveRefinery(round: Round, unit: FactionUnit, work: Harvest): void {
  work.refineryId = null;
  goToField(round, unit, work);
}
