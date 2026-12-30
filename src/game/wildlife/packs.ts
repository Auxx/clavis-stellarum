import { type Building, middleOf } from '../buildings/building';
import { isClear } from '../buildings/exit';
import { secondsToTicks } from '../clock';
import { findStanding, fightOnTheWay, goForTarget, goTo } from '../combat/fight-on-the-way';
import { forEachHit } from '../combat/hits';
import { weaponOf } from '../combat/weapons';
import { isEnemy } from '../enemy/gave-up';
import { nearestTarget } from '../enemy/raids';
import type { Faction } from '../faction';
import type { TilePosition } from '../map/map-data';
import type { MissionState } from '../mission';
import { hasRoomToWalk } from '../path/clear-walk';
import { findPath } from '../path/find-path';
import { keepTogether } from '../units/keep-together';
import { clearanceOf, isTooNearRock } from '../units/rock-clearance';
import { createUnit, isFactionUnit, isUnit, type Point, settle, type Unit } from '../units/unit';
import { indexUnits, type UnitIndex } from '../units/unit-index';
import { UNIT_RADIUS } from '../units/unit-sizes';
import { type BuildingType, type UnitType, VALUES } from '../values';

/** A group of nippers that hunts together (REQ-WLD-002). Plain data (A-1.13). */
export interface Pack {
  /** The ids of the nippers that are still alive. */
  unitIds: number[];
  /** The unit or building the pack heads for, or null while there is none. */
  targetId: number | null;
  /** The type of unit it goes for as long as there is one, or null for any. */
  prey: UnitType | null;
  /** Who attacked the pack, and the tick of the last hit. The pack turns on them first. */
  attacker: { id: number; tick: number } | null;
  /**
   * The type of building of the player's that it goes for as long as there is a finished one. After that it
   * takes the nearest building, and units only once there is none (AC-WAR-007.5). Left out for one that hunts units.
   */
  razes?: BuildingType;
  /**
   * How near somebody has to come, in tiles, or hit one of them, to wake it. Until then it stays where it is.
   * Left out for one that hunts already.
   */
  wakesWithin?: number;
  /** Whose units it goes for, or left out for those of any faction. */
  hunts?: Faction;
  /** What a mission's script calls it, so that it can ask for it later. Left out if it has no name. */
  name?: string;
  /**
   * The places it still goes through before it heads for its target, in order. Left out if there
   * are none.
   */
  via?: Point[];
  /** For how many ticks in a row some have waited for others. */
  waitedTicks: number;
}

/** How far apart nippers appear, in tiles: a little more than they need. */
const SPACING = 2 * UNIT_RADIUS.nipper + 0.1;

/**
 * Has a pack of nippers appear at a nest and go for a unit or building, or for the nearest
 * unit without one (AC-WLD-002.1, 002.2). With `prey`, it goes on to the nearest unit of that type
 * when its target is gone, and only takes another if there is none. With `hunts`, it only looks for
 * units of that faction. With `razes`, it goes for buildings of the player's instead, those of that type
 * first. With `via`, it goes through those places first. Throws if there is no nest at the place, or if
 * the size isn't that of a pack, because that is a mistake in the mission. Once a city has given up, nobody
 * appears, and the pack returned has no nippers and isn't one of the mission's.
 */
export function sendPack(
  state: MissionState,
  nest: TilePosition,
  size: number,
  targetId: number | null = null,
  prey: UnitType | null = null,
  {
    hunts,
    name,
    razes,
    via,
  }: Pick<Pack, 'hunts' | 'name' | 'razes'> & {
    via?: readonly Point[];
  } = {},
): Pack {
  if (!state.map.nests.some(({ x, y }) => x === nest.x && y === nest.y)) {
    throw new Error(`Map "${state.map.name}" has no nest at ${nest.x}, ${nest.y}`);
  }
  const { min, max } = VALUES.packs.size;
  if (!Number.isInteger(size) || size < min || size > max) {
    throw new Error(`A pack has ${min} to ${max} nippers, not ${size}`);
  }
  // No new packs come once a city has given up (AC-WAR-011.8).
  if (state.gaveUp.length > 0) {
    return { unitIds: [], targetId: null, prey, attacker: null, waitedTicks: 0 };
  }
  const middle = { x: nest.x + 0.5, y: nest.y + 0.5 };
  const index = indexUnits(state);
  const target =
    findStanding(state, index, targetId) ??
    nearestPrey(state, index, middle, { prey, hunts, razes });
  const pack: Pack = {
    unitIds: [],
    targetId: target?.id ?? null,
    prey,
    attacker: null,
    ...(razes && { razes }),
    ...(hunts && { hunts }),
    ...(name && { name }),
    // A copy, because the places are taken off it as the pack reaches them.
    ...(via?.length && { via: via.map(({ x, y }) => ({ x, y })) }),
    waitedTicks: 0,
  };
  for (const { x, y } of placesRound(state, middle, size)) {
    const nipper = createUnit(state, 'nipper', 'wildlife', x, y);
    const to = pack.via?.[0] ?? (target && placeOf(target));
    if (to) {
      const angle = Math.atan2(to.y - y, to.x - x);
      nipper.hullAngle = nipper.prevHullAngle = angle;
      nipper.turretAngle = nipper.prevTurretAngle = angle;
    }
    pack.unitIds.push(nipper.id);
  }
  state.packs.push(pack);
  return pack;
}

/**
 * Makes a pack of nippers that are on the map already. It rests where it is until somebody comes near
 * or hits one of them, and then hunts like any other (AC-WAR-007.3).
 */
export function restPack(
  state: MissionState,
  nippers: readonly Unit[],
  { wakesWithin, hunts }: Pick<Pack, 'hunts'> & Required<Pick<Pack, 'wakesWithin'>>,
): void {
  if (nippers.length === 0) return;
  state.packs.push({
    unitIds: nippers.map(({ id }) => id),
    targetId: null,
    prey: null,
    attacker: null,
    wakesWithin,
    ...(hunts && { hunts }),
    waitedTicks: 0,
  });
}

/**
 * Where the nippers of a pack appear: side by side round the middle of the nest, where they
 * can walk to from there, and clear of units first. In the middle if there is no room.
 */
function placesRound(state: MissionState, middle: Point, size: number): Point[] {
  const clearance = clearanceOf({ type: 'nipper' });
  const free: Point[] = [];
  const crowded: Point[] = [];
  const steps = [0, 1, -1, 2, -2].map((step) => step * SPACING);
  const places = steps.flatMap((dy) => steps.map((dx) => ({ x: middle.x + dx, y: middle.y + dy })));
  const away = ({ x, y }: Point) => Math.hypot(x - middle.x, y - middle.y);
  for (const place of places.sort((a, b) => away(a) - away(b))) {
    if (isTooNearRock(state.blocked, place, clearance)) continue;
    if (!hasRoomToWalk(state.blocked, middle, place, clearance)) continue;
    (isClear(state, 'nipper', place.x, place.y) ? free : crowded).push(place);
  }
  const usable = [...free, ...crowded];
  // Units in the same place are pushed apart when they move.
  return Array.from({ length: size }, (_, i) => usable[i] ?? middle);
}

/**
 * Moves every pack. Must run after `attack`, which records who hurt whom. The nippers of a
 * pack bite what is in their way, turn on who attacks them, and then go on to their target
 * (AC-WLD-002.2), by way of the places they were given (AC-ENC-003.8).
 */
export function hunt(state: MissionState): void {
  if (state.packs.length === 0) return;
  const index = indexUnits(state);
  // Before the dead are left out, so that a shot that kills is noticed too.
  noticeAttackers(state, index);
  for (const pack of state.packs) {
    pack.unitIds = pack.unitIds.filter((id) => (index.byId.get(id)?.health ?? 0) > 0);
  }
  state.packs = state.packs.filter(({ unitIds }) => unitIds.length > 0);
  for (const pack of state.packs) huntTogether(state, index, pack);
}

/** Notes who hit each pack in this tick. A pack stays with the first until it lets go. */
function noticeAttackers(state: MissionState, index: UnitIndex): void {
  const grudge = secondsToTicks(VALUES.packs.grudge);
  for (const pack of state.packs) {
    const { attacker } = pack;
    if (!attacker) continue;
    const isOver = state.tick - attacker.tick > grudge;
    if (isOver || !findStanding(state, index, attacker.id)) pack.attacker = null;
  }
  forEachHit(state.events, (targetId, shooterId, side) => {
    if (side === 'wildlife') return;
    const pack = state.packs.find(({ unitIds }) => unitIds.includes(targetId));
    if (!pack || !findStanding(state, index, shooterId)) return;
    pack.attacker ??= { id: shooterId, tick: state.tick };
    if (pack.attacker.id === shooterId) pack.attacker.tick = state.tick;
  });
}

function huntTogether(state: MissionState, index: UnitIndex, pack: Pack): void {
  const nippers = pack.unitIds.map((id) => index.byId.get(id) as Unit);
  if (rests(state, pack, nippers)) return;
  if (!findStanding(state, index, pack.targetId)) {
    pack.targetId = nearestPrey(state, index, middleOfAll(nippers), pack)?.id ?? null;
  }
  const attacker = findStanding(state, index, pack.attacker?.id ?? null);
  const wanted = attacker ?? findStanding(state, index, pack.targetId);
  // A pack without anybody to go for stays where it is, and goes on through its places later.
  if (wanted) dropReached(state, pack, nippers);
  /**
   * What they stop for: any unit that is so near that it is in the way, but while they are
   * attacked only one that can hurt them. They run past buildings, unless they want one.
   */
  const minds = (enemy: Unit | Building) =>
    enemy === wanted || (isUnit(enemy) && (!attacker || weaponOf(enemy) !== null));

  const fighting = nippers.filter((nipper) => fightOnTheWay(state, index, nipper, minds));
  // The others join in, or the pack would split up between who they met and their target.
  const met = attacker ? undefined : enemyOf(state, index, fighting[0]);
  const prey = met ?? wanted;
  // The places on the way come before the target, but not before anybody else.
  const place = !attacker && !met && wanted ? pack.via?.[0] : undefined;
  for (const nipper of nippers) {
    if (fighting.includes(nipper)) continue;
    if (place) goTo(state, nipper, place);
    else if (prey) goForTarget(state, nipper, prey);
    else if (nipper.order) settle(nipper);
  }
  const to = place ?? (prey && placeOf(prey));
  keepTogether(pack, nippers, to && fighting.length === 0 ? to : null, VALUES.packs);
}

/** Whether a pack still waits for somebody to come. Wakes it if somebody has, or has hit one of them. */
function rests(state: MissionState, pack: Pack, nippers: readonly Unit[]): boolean {
  const { wakesWithin, attacker, hunts } = pack;
  if (wakesWithin === undefined) return false;
  const isNear = nippers.some((nipper) => {
    const nearest = nearestUnit(state, nipper, undefined, hunts);
    return nearest !== undefined && distance(nearest, nipper) <= wakesWithin;
  });
  if (!attacker && !isNear) return true;
  delete pack.wakesWithin;
  return false;
}

/** Takes the places that a pack has reached off its way, so that it never goes back to them. */
function dropReached(state: MissionState, pack: Pack, nippers: readonly Unit[]): void {
  const { via } = pack;
  if (!via) return;
  while (via[0] && (hasReached(nippers, via[0]) || isAsNearAsCanBe(state, nippers, via[0]))) {
    via.shift();
  }
  if (via.length === 0) delete pack.via;
}

/**
 * Whether one of them is near a place, or near the end of its path there. The path ends short of a
 * place that is built on or can't be reached, which mustn't hold the pack up.
 */
function hasReached(nippers: readonly Unit[], place: Point): boolean {
  const { reached } = VALUES.packs;
  return nippers.some((nipper) => {
    if (distance(nipper, place) <= reached) return true;
    const { travel } = nipper;
    if (travel?.x !== place.x || travel.y !== place.y) return false;
    const end = travel.path?.at(-1);
    return end !== undefined && distance(nipper, end) <= reached;
  });
}

/**
 * Whether a pack that stands still has no way to go that leads nearer to a place. Movement ends such
 * a way at once, so it leaves no path to look at. Packs only stand still for a moment, when they set
 * out or after a fight, so this seldom searches.
 */
function isAsNearAsCanBe(state: MissionState, nippers: readonly Unit[], place: Point): boolean {
  const [first] = nippers;
  if (!first || nippers.some(({ travel, order }) => travel || order)) return false;
  return findPath(state.blocked, tileOf(first), tileOf(place)).length === 0;
}

function tileOf({ x, y }: Point): TilePosition {
  return { x: Math.floor(x), y: Math.floor(y) };
}

/** Who a nipper that is fighting attacks. */
function enemyOf(
  state: MissionState,
  index: UnitIndex,
  nipper: Unit | undefined,
): Unit | Building | undefined {
  const order = nipper?.order;
  return order?.type === 'attack' ? findStanding(state, index, order.targetId) : undefined;
}

/** The nearest of what a pack goes for: buildings first if it razes them, or else the nearest unit. */
function nearestPrey(
  state: MissionState,
  index: UnitIndex,
  from: Point,
  {
    prey,
    hunts,
    razes,
  }: { prey: UnitType | null; hunts?: Faction | undefined; razes?: BuildingType | undefined },
): Unit | Building | undefined {
  if (razes) {
    const id =
      nearestTarget(state, [{ building: razes }], from) ??
      nearestTarget(state, [{ building: 'any' }], from);
    if (id !== null) return findStanding(state, index, id);
  }
  return (
    (prey && nearestUnit(state, from, prey, hunts)) || nearestUnit(state, from, undefined, hunts)
  );
}

/**
 * The unit of a faction, of one type and of one faction if they are given, that is nearest to a place, and the first
 * of two that are equally near. Never workers (AC-UNT-018.1), or a unit of a side that has given up.
 */
export function nearestUnit(
  state: MissionState,
  from: Point,
  type?: UnitType,
  faction?: Faction,
): Unit | undefined {
  let nearest: Unit | undefined;
  let nearestDistance = Infinity;
  for (const unit of state.units) {
    if (!isFactionUnit(unit) || unit.health <= 0 || unit.workers) continue;
    if (!isEnemy(state, 'wildlife', unit.faction)) continue;
    if (type !== undefined && unit.type !== type) continue;
    if (faction !== undefined && unit.faction !== faction) continue;
    const apart = distance(unit, from);
    if (apart < nearestDistance) {
      nearest = unit;
      nearestDistance = apart;
    }
  }
  return nearest;
}

function middleOfAll(units: readonly Unit[]): Point {
  const sum = { x: 0, y: 0 };
  for (const { x, y } of units) {
    sum.x += x;
    sum.y += y;
  }
  return { x: sum.x / units.length, y: sum.y / units.length };
}

function placeOf(target: Unit | Building): Point {
  return isUnit(target) ? target : middleOf(target);
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
