import { towersWork } from './buildings/broadcast-tower';
import { type Building, footprintOf, healthLeft } from './buildings/building';
import { factionFuel, type FuelBalance } from './economy/fuel';
import type { UnitDestroyed } from './events';
import { type Faction, FACTIONS, type Side } from './faction';
import type { TileRect } from './map/map-checks';
import { inBounds, type TilePosition, tileIndex } from './map/map-data';
import type { MissionState } from './mission';
import { isUnit, type Unit } from './units/unit';
import { VALUES } from './values';

/** An enemy building as a faction last saw it (AC-MAP-003.3). Plain data (A-1.13). */
export interface RememberedBuilding extends Pick<
  Building,
  'id' | 'type' | 'faction' | 'x' | 'y' | 'builtTicks' | 'finished'
> {
  /** The fuel its faction had then, which shows in how it looks (AC-ECO-004.5). */
  fuel: FuelBalance;
  /** The share of its health that it had then, which shows in how a head office looks (AC-BLD-011.3). */
  healthLeft: number;
}

/** What one side sees, has seen and remembers. Plain data (A-1.13). */
export interface Vision {
  /** How many of its units and buildings see each tile now, indexed by `tileIndex`. */
  watchers: number[];
  /** Whether each tile has ever been seen (AC-MAP-003.1), indexed by `tileIndex`. */
  revealed: boolean[];
  /** Goes up whenever `watchers` or `revealed` changes, so the renderer knows to draw anew. */
  version: number;
  /**
   * The enemy buildings it knows, those in sight included. Up to date with what is in
   * sight at the end of each tick. Wildlife remembers none.
   */
  remembered: RememberedBuilding[];
}

/** The tiles that a unit or building is counted on in `watchers`: those round a rectangle. */
interface Watcher extends TileRect {
  faction: Side;
  vision: number;
}

/** The part of the mission state that this module keeps. */
export interface VisionStore {
  vision: Record<Side, Vision>;
  /** Where each unit and building was when it last looked, by id. */
  watching: Record<number, Watcher>;
}

/** What nobody has looked at yet. With `uncovered`, every side always sees the whole map. */
export function createVision(
  { width, height }: { width: number; height: number },
  uncovered = false,
): VisionStore {
  const vision = (): Vision => ({
    // One that never leaves, for a map that is uncovered.
    watchers: new Array<number>(width * height).fill(uncovered ? 1 : 0),
    revealed: new Array<boolean>(width * height).fill(uncovered),
    version: 0,
    remembered: [],
  });
  return {
    vision: { blue: vision(), red: vision(), green: vision(), wildlife: vision() },
    watching: {},
  };
}

/** Whether a tile is within the vision of any of a side's units and buildings now. */
export function isTileInSight(state: MissionState, faction: Side, x: number, y: number) {
  if (!inBounds(state.map, x, y)) return false;
  return (state.vision[faction].watchers[tileIndex(state.map, x, y)] as number) > 0;
}

/** Whether a faction has ever seen a tile (AC-MAP-003.1). */
export function isRevealed(state: MissionState, faction: Faction, { x, y }: TilePosition): boolean {
  if (!inBounds(state.map, x, y)) return false;
  return state.vision[faction].revealed[tileIndex(state.map, x, y)] as boolean;
}

/** Whether a faction has ever seen any part of where a building stands or stood. */
export function isPlaceRevealed(
  state: MissionState,
  faction: Faction,
  building: Pick<Building, 'type' | 'x' | 'y'>,
): boolean {
  const { map } = state;
  const { revealed } = state.vision[faction];
  const { width, height } = VALUES.buildings[building.type].size;
  for (let y = building.y; y < building.y + height; y++) {
    for (let x = building.x; x < building.x + width; x++) {
      if (inBounds(map, x, y) && revealed[tileIndex(map, x, y)]) return true;
    }
  }
  return false;
}

/** Whether any part of a building, or of where one stood, is in sight. */
export function isPlaceInSight(
  state: MissionState,
  faction: Side,
  building: Pick<Building, 'type' | 'x' | 'y'>,
): boolean {
  // Without `tilesOfRect`, because every frame and every choice of a target asks.
  const { width, height } = VALUES.buildings[building.type].size;
  for (let y = building.y; y < building.y + height; y++) {
    for (let x = building.x; x < building.x + width; x++) {
      if (isTileInSight(state, faction, x, y)) return true;
    }
  }
  return false;
}

/** Whether a side can see a unit or building now (AC-MAP-003.2). It always sees its own. */
export function canSee(state: MissionState, faction: Side, target: Unit | Building): boolean {
  if (target.faction === faction) return true;
  if (!isUnit(target)) return isPlaceInSight(state, faction, target);
  return isTileInSight(state, faction, Math.floor(target.x), Math.floor(target.y));
}

/** Whether a faction saw a unit's end in this tick: that of its own, or one in its sight. */
export function sawDestroyed(
  state: MissionState,
  faction: Faction,
  event: Pick<UnitDestroyed, 'faction' | 'x' | 'y'>,
): boolean {
  return (
    event.faction === faction ||
    isTileInSight(state, faction, Math.floor(event.x), Math.floor(event.y))
  );
}

/** How far a unit sees, in tiles. A mech sees further once it is deployed (AC-UNT-011.5). */
export function unitVision({ type, deployed }: Pick<Unit, 'type' | 'deployed'>): number {
  return deployed ? VALUES.mech.deployedVision : VALUES.units[type].vision;
}

/**
 * How far a building sees now. A broadcast tower sees nothing without fuel or before it is
 * finished (AC-BLD-007.3), and any other sees as far as ever.
 */
function visionOf(state: MissionState, { type, faction, finished }: Building): number {
  if (type === 'broadcastTower' && !(finished && towersWork(state, faction))) return 0;
  return VALUES.buildings[type].vision;
}

/**
 * Brings what each faction sees up to date with where its units and buildings are. Only
 * those that have crossed into another tile, changed sides, are new or are gone cost more than a look, and
 * broadcast towers, whose fuel comes and goes. Must run after what changes the fuel in a tick.
 * Must run after movement and before anything that asks what is in sight.
 */
export function look(state: MissionState): void {
  let present = 0;
  for (const unit of state.units) {
    const { id, faction, x, y } = unit;
    present++;
    const tileX = Math.floor(x);
    const tileY = Math.floor(y);
    const watcher = state.watching[id];
    const vision = unitVision(unit);
    if (
      watcher?.x === tileX &&
      watcher.y === tileY &&
      watcher.vision === vision &&
      // Workers can change sides (AC-UNT-018.2).
      watcher.faction === faction
    ) {
      continue;
    }
    if (watcher) watch(state, watcher, -1);
    const next = { faction, vision, x: tileX, y: tileY, width: 1, height: 1 };
    state.watching[id] = next;
    watch(state, next, 1);
  }
  // Buildings never move. One that is still rising sees too.
  for (const building of state.buildings) {
    present++;
    const watcher = state.watching[building.id];
    if (watcher && building.type !== 'broadcastTower') continue;
    const vision = visionOf(state, building);
    if (watcher?.vision === vision) continue;
    if (watcher) watch(state, watcher, -1);
    const next = { faction: building.faction, vision, ...footprintOf(building) };
    state.watching[building.id] = next;
    watch(state, next, 1);
  }
  const known = Object.entries(state.watching);
  // Everyone present is known by now, so any more are gone.
  if (known.length === present) return;
  const ids = new Set([...state.units, ...state.buildings].map(({ id }) => String(id)));
  for (const [id, watcher] of known) if (!ids.has(id)) watch(state, watcher, -1);
  state.watching = Object.fromEntries(known.filter(([id]) => ids.has(id)));
}

/**
 * Gives a building to another faction, which sees from it from now on. The one that loses it still
 * sees it happen, and so remembers whose it is now. Must run after `look`.
 */
export function changeSides(state: MissionState, building: Building, faction: Faction): void {
  const loser = building.faction;
  building.faction = faction;
  const watcher = state.watching[building.id];
  if (watcher) watch(state, watcher, -1);
  const { type, id } = building;
  // With the fuel of its new owner.
  const next = { faction, vision: visionOf(state, building), ...footprintOf(building) };
  state.watching[id] = next;
  watch(state, next, 1);
  const { x, y, builtTicks, finished } = building;
  const fuel = factionFuel(state, faction);
  state.vision[loser].remembered.push({
    id,
    type,
    faction,
    x,
    y,
    builtTicks,
    finished,
    fuel,
    healthLeft: healthLeft(state, building),
  });
}

/**
 * Adds a watcher to every tile in its vision, or takes it away: the tiles whose middle is
 * within its vision and half a tile of the middle of its nearest tile. The half tile makes
 * up for where in their tiles two units stand, so that no weapon reaches farther than its
 * owner sees. A vision of 0 sees nothing, not even its own tiles (a wall).
 */
function watch(state: MissionState, watcher: Watcher, change: 1 | -1): void {
  if (watcher.vision === 0) return;
  const { map } = state;
  const { watchers, revealed } = state.vision[watcher.faction];
  const { vision, x: left, y: top } = watcher;
  const right = left + watcher.width - 1;
  const bottom = top + watcher.height - 1;
  const reach = vision + 0.5;
  for (let y = Math.max(top - vision, 0); y <= Math.min(bottom + vision, map.height - 1); y++) {
    const dy = Math.max(top - y, 0, y - bottom);
    const across = Math.floor(Math.sqrt(reach * reach - dy * dy));
    const last = tileIndex(map, Math.min(right + across, map.width - 1), y);
    for (let index = tileIndex(map, Math.max(left - across, 0), y); index <= last; index++) {
      watchers[index] = (watchers[index] as number) + change;
      // What it no longer sees was revealed before.
      if (change === 1) revealed[index] = true;
    }
  }
  state.vision[watcher.faction].version++;
}

/**
 * Lets a side see the tiles of a rectangle from now on, whoever stands where. The part outside the
 * map is ignored.
 */
export function uncover(state: MissionState, side: Side, rect: TileRect): void {
  const { map } = state;
  const vision = state.vision[side];
  for (let y = Math.max(rect.y, 0); y < Math.min(rect.y + rect.height, map.height); y++) {
    for (let x = Math.max(rect.x, 0); x < Math.min(rect.x + rect.width, map.width); x++) {
      const index = tileIndex(map, x, y);
      // Like one who watches and never leaves.
      vision.watchers[index] = (vision.watchers[index] as number) + 1;
      vision.revealed[index] = true;
    }
  }
  vision.version++;
}

/**
 * Has each faction remember how the enemy buildings in sight look, and forget those that it
 * sees are gone (AC-MAP-003.3). Must run at the end of the tick, after what was destroyed is
 * removed. What was in sight during the tick still counts, so a faction knows of a building
 * whose end was the last thing it saw.
 */
export function rememberBuildings(state: MissionState): void {
  for (const viewer of FACTIONS) {
    const vision = state.vision[viewer];
    if (vision.remembered.length > 0) forget(state, viewer, vision);
    remember(state, viewer, vision);
  }
}

/** Drops the buildings that are gone from places in sight, or belong to the viewer now. */
function forget(state: MissionState, viewer: Faction, vision: Vision): void {
  vision.remembered = vision.remembered.filter(
    (known) =>
      !isPlaceInSight(state, viewer, known) ||
      state.buildings.some(({ id, faction }) => id === known.id && faction !== viewer),
  );
}

/** Notes how the enemy buildings look that are in sight. */
function remember(state: MissionState, viewer: Faction, vision: Vision): void {
  // Of each enemy with a building in sight, so that it is worked out once.
  const fuels: Partial<Record<Faction, FuelBalance>> = {};
  for (const building of state.buildings) {
    if (building.faction === viewer || !isPlaceInSight(state, viewer, building)) continue;
    const { id, type, faction, x, y, builtTicks, finished } = building;
    const fuel = (fuels[faction] ??= factionFuel(state, faction));
    const known = vision.remembered.find((other) => other.id === id);
    if (known) {
      // Another enemy may have hijacked it.
      known.faction = faction;
      known.builtTicks = builtTicks;
      known.finished = finished;
      known.fuel = { ...fuel };
      known.healthLeft = healthLeft(state, building);
      continue;
    }
    // Whatever was remembered in its place must be gone.
    vision.remembered = vision.remembered.filter(
      (other) => !overlaps(footprintOf(other), footprintOf(building)),
    );
    vision.remembered.push({
      id,
      type,
      faction,
      x,
      y,
      builtTicks,
      finished,
      fuel: { ...fuel },
      healthLeft: healthLeft(state, building),
    });
  }
}

function overlaps(a: TileRect, b: TileRect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}
