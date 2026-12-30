import { type Building, distanceToBuilding, middleOf } from '../buildings/building';
import { secondsToTicks } from '../clock';
import { headFor } from '../combat/attack';
import { dropTargets } from '../combat/destruction';
import { hasGivenUp } from '../enemy/gave-up';
import type { Side } from '../faction';
import type { MissionState } from '../mission';
import { type BuildingType, CITY_BUILDING_TYPES, VALUES } from '../values';
import { canSee, changeSides, isPlaceInSight } from '../vision';
import { orderMove } from './order-move';
import { endOwnWork, face } from './repair';
import {
  type FactionUnit,
  type HijackOrder,
  isFactionUnit,
  settle,
  stopHere,
  type Unit,
} from './unit';

const { reach } = VALUES.repair;
const HIJACK_TICKS = secondsToTicks(VALUES.hijack.time);

/** What can't be hijacked, even when it is finished (AC-UNT-010.4, AC-BLD-010.6, AC-BLD-011.1, AC-WAR-003.4). */
const NEVER: readonly BuildingType[] = [
  'campCentre',
  'wall',
  'surveyRig',
  'fuelRig',
  'headOffice',
  ...CITY_BUILDING_TYPES,
];

/**
 * Whether a building is of a kind and in a state that a repair bot can take over, whoever owns it.
 * Takes one that is only remembered too.
 */
export function isHijackable({ type, finished }: Pick<Building, 'type' | 'finished'>): boolean {
  return finished && !NEVER.includes(type);
}

function canHijack(side: Side, building: Building): boolean {
  return building.faction !== side && building.health > 0 && isHijackable(building);
}

function findBuilding(state: MissionState, id: number): Building | undefined {
  for (const building of state.buildings) if (building.id === id) return building;
  return undefined;
}

/**
 * Orders a repair bot to take over an enemy building that its faction sees or remembers
 * (AC-UNT-010.1). A command that can't be done changes nothing, as with a repair, and neither does
 * one for the building that it is already ordered to. Other units ignore it.
 */
export function orderHijack(state: MissionState, bot: FactionUnit, targetId: number): void {
  if (bot.type !== 'repairBot') return;
  if (bot.order?.type === 'hijack' && bot.order.targetId === targetId) return;
  const building = findBuilding(state, targetId);
  let remembered: HijackOrder['remembered'] = null;
  if (building && canSee(state, bot.faction, building)) {
    if (!canHijack(bot.faction, building)) return;
  } else {
    // Judged by what the faction knows, or the refusal would tell what it doesn't.
    const known = state.vision[bot.faction].remembered.find(({ id }) => id === targetId);
    if (!known || !isHijackable(known) || isPlaceInSight(state, bot.faction, known)) return;
    remembered = { type: known.type, x: known.x, y: known.y };
  }
  endOwnWork(bot);
  bot.order = { type: 'hijack', targetId, remembered, workedTicks: 0, chase: null };
  stopHere(bot);
}

/**
 * The building that a bot is taking over now, for the app to show (AC-UNT-010.2): the target of
 * its order, once it is within reach.
 */
export function hijackedBy(state: MissionState, bot: Unit): Building | undefined {
  if (bot.health <= 0 || bot.order?.type !== 'hijack') return undefined;
  const building = findBuilding(state, bot.order.targetId);
  if (!building || !canHijack(bot.faction, building)) return undefined;
  return distanceToBuilding(building, bot) <= reach ? building : undefined;
}

/** How far a bot is with its hijacking, from 0 to 1. */
export function hijackProgress({ order }: Unit): number {
  return order?.type === 'hijack' ? order.workedTicks / HIJACK_TICKS : 0;
}

/**
 * Has repair bots go to the buildings they were ordered to take over, and take them over
 * (REQ-UNT-010). Must run after everything that damages, so that neither a bot nor a building that
 * is destroyed in the tick counts, and before what is destroyed is removed.
 */
export function hijack(state: MissionState): void {
  // A copy of the list isn't needed: taking over puts a new list in place of this one.
  for (const bot of state.units) {
    // One that worked at the same building as an earlier one has no order any more.
    if (bot.health <= 0 || bot.order?.type !== 'hijack' || !isFactionUnit(bot)) continue;
    if (hasGivenUp(state, bot.faction)) continue;
    work(state, bot, bot.order);
  }
}

/** One tick of an order: goes to the building, and works on it once it is within reach. */
function work(state: MissionState, bot: FactionUnit, order: HijackOrder): void {
  const building = findBuilding(state, order.targetId);
  if (!building || !canSee(state, bot.faction, building)) {
    goToRemembered(state, bot, order);
    return;
  }
  order.remembered = null;
  if (!canHijack(bot.faction, building)) {
    settle(bot);
    return;
  }
  const middle = middleOf(building);
  if (distanceToBuilding(building, bot) > reach) {
    headFor(state, bot, order, middle, !order.chase);
    return;
  }
  order.chase = null;
  stopHere(bot);
  face(bot, middle);
  order.workedTicks++;
  if (order.workedTicks >= HIJACK_TICKS) takeOver(state, bot, building);
}

/**
 * Sends a bot on to where a building stood that its faction doesn't see. Once that place is in
 * sight, the building is known to be gone, and the order becomes a move, as an attack does (D-27.4).
 */
function goToRemembered(state: MissionState, bot: FactionUnit, order: HijackOrder): void {
  const known =
    order.remembered ??
    state.vision[bot.faction].remembered.find(({ id }) => id === order.targetId);
  if (!known) {
    settle(bot);
    return;
  }
  order.remembered ??= { type: known.type, x: known.x, y: known.y };
  const { x, y } = middleOf(order.remembered);
  if (isPlaceInSight(state, bot.faction, order.remembered)) orderMove(state, [bot.id], x, y);
  else headFor(state, bot, order, { x, y }, !order.chase);
}

/**
 * Gives a building to the faction of a bot, with the health it has, and uses the bot up
 * (AC-UNT-010.3). The bot is no lost unit, so there is no event that it was destroyed.
 */
function takeOver(state: MissionState, bot: FactionUnit, building: Building): void {
  const { faction } = bot;
  const { id, type } = building;
  changeSides(state, building, faction);
  // What it was making is lost, as with a building that is destroyed.
  delete building.production;
  // The new owner hasn't been told of any attack on it.
  building.nextAlertTick = 0;
  state.units = state.units.filter((unit) => unit !== bot);
  dropTargets(state, new Set([bot.id]));
  for (const unit of state.units) {
    if (unit.faction !== faction) continue;
    const { order } = unit;
    const isAfterIt = order?.type === 'attack' || order?.type === 'hijack';
    if (isAfterIt && order.targetId === id) settle(unit);
    if (unit.targetId === id) unit.targetId = null;
  }
  state.events.push({ type: 'hijacked', id, buildingType: type, faction, ...middleOf(building) });
}
