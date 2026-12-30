import { endBurst, weaponOf } from '../combat/weapons';
import { stopHarvesting } from '../economy/harvesting';
import type { Faction, Side } from '../faction';
import type { MissionState } from '../mission';
import { endOwnWork } from '../units/repair';
import { settle, type Unit } from '../units/unit';
import { endOwnWay } from '../units/workers';

/**
 * A city that gives up (AC-WAR-011.6, D-60.2, D-60.3). A faction whose head office is destroyed stops
 * fighting for good: its units and gun turrets stay where they are, nobody else comes from it, and it is
 * nobody's enemy, nor is anybody its enemy. Which factions did is plain data in the mission (A-1.13).
 */

/** Whether a side's city has given up. Wildlife has none. */
export function hasGivenUp({ gaveUp }: Pick<MissionState, 'gaveUp'>, side: Side): boolean {
  return gaveUp.length > 0 && (gaveUp as readonly Side[]).includes(side);
}

/**
 * Whether two sides fight each other: they are different ones, and neither has given up. Every place that
 * asks "is this an enemy" asks here. It is asked very often, and allocates nothing.
 */
export function isEnemy(state: Pick<MissionState, 'gaveUp'>, a: Side, b: Side): boolean {
  return a !== b && !hasGivenUp(state, a) && !hasGivenUp(state, b);
}

/**
 * Has the factions give up whose head office was destroyed in this tick. Must run right after what is
 * destroyed is removed, so that all that hunts, rises or comes later in the next ticks sees it.
 */
export function giveUp(state: MissionState): void {
  for (const event of state.events) {
    if (event.type !== 'destroyed' || event.kind !== 'building') continue;
    if (event.buildingType !== 'headOffice' || hasGivenUp(state, event.faction)) continue;
    surrender(state, event.faction);
  }
}

function surrender(state: MissionState, side: Faction): void {
  state.gaveUp.push(side);
  /** The units and buildings of that side that are still there. */
  const theirs = new Set<number>();
  for (const building of state.buildings) {
    if (building.faction !== side) continue;
    theirs.add(building.id);
    delete building.production;
  }
  for (const unit of state.units) {
    if (unit.faction !== side) continue;
    theirs.add(unit.id);
    stop(state, unit);
  }
  for (const unit of state.units) {
    if (unit.faction !== side) letGo(state, unit, side, theirs);
  }
  sendNobody(state, side, theirs);
}

/** Has a unit of a side that gives up end whatever it did, and stay where it is. */
function stop(state: MissionState, unit: Unit): void {
  // A deployed mech has no order, and may still be on its way to the middle of its tile.
  if (!unit.deployed) settle(unit);
  unit.targetId = null;
  const weapon = weaponOf(unit);
  if (weapon !== null) endBurst(unit, weapon, state.tick);
  stopHarvesting(unit);
  endOwnWork(unit);
  endOwnWay(unit);
}

/** Has a unit of anybody else stop going after what belongs to a side that gives up. */
function letGo(state: MissionState, unit: Unit, side: Faction, theirs: ReadonlySet<number>): void {
  // Also a building that is only remembered, which may be gone already.
  const { remembered } = state.vision[unit.faction];
  const isTheirs = (id: number) =>
    theirs.has(id) || remembered.some((known) => known.id === id && known.faction === side);
  const { order, targetId } = unit;
  if (order?.type === 'attack' && isTheirs(order.targetId)) settle(unit);
  if (targetId !== null && isTheirs(targetId)) unit.targetId = null;
}

/** Calls off all that would still come from a side, and what goes for it of its own accord. */
function sendNobody(state: MissionState, side: Faction, theirs: ReadonlySet<number>): void {
  const { raids } = state;
  raids.active = raids.active.filter(({ faction }) => faction !== side);
  if (raids.faction === side) {
    raids.targets = [];
    raids.nextTick = null;
  }
  state.arrivals = state.arrivals.filter(({ faction }) => faction !== side);
  if (state.opponentHarvesting?.faction === side) state.opponentHarvesting = null;
  for (const group of state.guardGroups) if (group.faction === side) group.targetIds = [];
  // No new packs come either (AC-WAR-011.8).
  state.harvestPacks = null;
  for (const pack of state.packs) {
    if (pack.targetId !== null && theirs.has(pack.targetId)) pack.targetId = null;
    if (pack.attacker && theirs.has(pack.attacker.id)) pack.attacker = null;
  }
  for (const { grazing } of state.units) {
    if (grazing && grazing.targetId !== null && theirs.has(grazing.targetId)) {
      grazing.targetId = null;
    }
  }
}
