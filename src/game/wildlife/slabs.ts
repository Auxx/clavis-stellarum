import { type Building, distanceToBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import { findStanding, goForTarget } from '../combat/fight-on-the-way';
import { forEachHit } from '../combat/hits';
import { isEnemy } from '../enemy/gave-up';
import type { MissionState } from '../mission';
import { queryRadius } from '../spatial-grid';
import {
  type Grazing,
  isFactionUnit,
  isUnit,
  type Point,
  settle,
  startTravel,
  type Unit,
} from '../units/unit';
import { indexUnits, type UnitIndex } from '../units/unit-index';
import { VALUES } from '../values';

type Slab = Unit & { grazing: Grazing };

// Scratch space, not mission state.
const nearby: number[] = [];

/**
 * Moves every slab (REQ-WLD-003). A calm one grazes. One that is provoked goes after who did
 * it last, until it gives up and goes back to its place. Must run after `attack`, which
 * records who hit whom.
 */
export function graze(state: MissionState): void {
  const slabs = state.units.filter(
    (unit): unit is Slab => unit.grazing !== undefined && unit.health > 0,
  );
  if (slabs.length === 0) return;
  const index = indexUnits(state);
  const shooters = findShooters(state);
  for (const slab of slabs) watch(state, index, slab, shooters.get(slab.id));
}

/**
 * Who hit what in this tick, apart from animals, by the id of what was hit. Also those
 * who fell in it, so that a slab notices their last shot.
 */
function findShooters(state: MissionState): Map<number, number[]> {
  const shooters = new Map<number, number[]>();
  forEachHit(state.events, (targetId, shooterId, side) => {
    if (side === 'wildlife') return;
    const ids = shooters.get(targetId);
    if (ids) ids.push(shooterId);
    else shooters.set(targetId, [shooterId]);
  });
  return shooters;
}

function watch(
  state: MissionState,
  index: UnitIndex,
  slab: Slab,
  shooters: readonly number[] | undefined,
): void {
  const { grazing } = slab;
  const { provokeRange, leash, retreat, patience } = VALUES.slabs;
  const { near, isAnyoneInSight } = lookRound(state, index, slab, provokeRange);
  const known = new Set(grazing.nearIds);
  grazing.nearIds = near.map(({ id }) => id);
  const newShooters = noteShooters(state, grazing, shooters ?? []);
  const away = distance(slab, grazing.home);
  if (away > leash) grazing.retreating = true;
  else if (away <= leash - retreat) grazing.retreating = false;

  if (!grazing.retreating) {
    // With nobody to go after, one who has been near or fired all along will do.
    const takesAnyone = grazing.mood !== 'provoked' || hasLostTarget(state, index, slab);
    const comers = near.filter(({ id }) => takesAnyone || !known.has(id));
    const attackers = takesAnyone ? (shooters ?? []) : newShooters;
    if (shooters || comers.length > 0) provoke(state, index, slab, attackers, comers);
  }

  if (grazing.mood === 'provoked') {
    const target = findStanding(state, index, grazing.targetId);
    const isSeen = isAnyoneInSight || (target !== undefined && isInSight(slab, target));
    grazing.unseenTicks = isSeen || shooters ? 0 : grazing.unseenTicks + 1;
    if (grazing.retreating || grazing.unseenTicks >= secondsToTicks(patience)) giveUp(slab);
    else if (target) goForTarget(state, slab, target);
    else {
      grazing.targetId = null;
      if (slab.order) settle(slab);
    }
  } else if (grazing.mood === 'returning' && !slab.order) {
    // It is there, or can't get nearer.
    grazing.mood = 'calm';
    grazing.changedTick = state.tick;
    grazing.retreating = false;
    // So far from its place nothing could provoke it, so it keeps to where it got.
    if (away > leash) grazing.home = { x: slab.x, y: slab.y };
  }
}

/**
 * Notes who hit a slab in this tick, and returns those who hadn't for a while. Somebody who
 * goes on firing provokes it only once, or two who fire in turn would have it turn from one to
 * the other with every shot, and get to neither.
 */
function noteShooters(
  state: MissionState,
  grazing: Grazing,
  shooters: readonly number[],
): number[] {
  const memory = secondsToTicks(VALUES.slabs.memory);
  grazing.shooters = grazing.shooters.filter(({ tick }) => state.tick - tick <= memory);
  const fresh: number[] = [];
  for (const id of shooters) {
    const known = grazing.shooters.find((shooter) => shooter.id === id);
    if (known) {
      known.tick = state.tick;
      continue;
    }
    grazing.shooters.push({ id, tick: state.tick });
    fresh.push(id);
  }
  return fresh;
}

/** Whether who it goes after is gone, or got out of its sight and doesn't fire at it. */
function hasLostTarget(state: MissionState, index: UnitIndex, slab: Slab): boolean {
  const { targetId, shooters } = slab.grazing;
  const target = findStanding(state, index, targetId);
  if (!target) return true;
  return !isInSight(slab, target) && !shooters.some(({ id }) => id === targetId);
}

/** The units of the factions within the range that provokes, the nearest first, and whether it sees any. */
function lookRound(state: MissionState, index: UnitIndex, slab: Slab, range: number) {
  const { vision } = VALUES.units[slab.type];
  queryRadius(index.grid, slab.x, slab.y, Math.max(range, vision), nearby);
  const near: Unit[] = [];
  let isAnyoneInSight = false;
  for (const id of nearby) {
    const unit = index.byId.get(id) as Unit;
    if (!isFactionUnit(unit) || unit.health <= 0 || unit.workers) continue;
    if (!isEnemy(state, slab.faction, unit.faction)) continue;
    const apart = distance(unit, slab);
    if (apart <= vision) isAnyoneInSight = true;
    if (apart <= range) near.push(unit);
  }
  near.sort((a, b) => distance(a, slab) - distance(b, slab) || a.id - b.id);
  return { near, isAnyoneInSight };
}

/**
 * Has a slab stand up, or stay up, and picks who it goes after: the one it is after already
 * if they are among those who provoked it now, or else one who shot it, or else one who came
 * near. Without any of them, such as after a last shot, it keeps who it had.
 */
function provoke(
  state: MissionState,
  index: UnitIndex,
  slab: Slab,
  shooters: readonly number[],
  comers: readonly Unit[],
): void {
  const { grazing } = slab;
  if (grazing.mood === 'calm') grazing.changedTick = state.tick;
  grazing.mood = 'provoked';
  grazing.unseenTicks = 0;
  const standing = shooters.filter((id) => findStanding(state, index, id));
  const current = grazing.targetId;
  const isStillAt = standing.includes(current ?? -1) || comers.some(({ id }) => id === current);
  if (!isStillAt) grazing.targetId = standing.at(-1) ?? comers[0]?.id ?? current;
}

/** Sends a slab back to its place. */
function giveUp(slab: Slab): void {
  const { grazing } = slab;
  const { x, y } = grazing.home;
  grazing.mood = 'returning';
  grazing.targetId = null;
  grazing.unseenTicks = 0;
  slab.order = { type: 'move', x, y };
  startTravel(slab, x, y);
}

function isInSight(slab: Slab, target: Unit | Building): boolean {
  const apart = isUnit(target) ? distance(slab, target) : distanceToBuilding(target, slab);
  return apart <= VALUES.units[slab.type].vision;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
