import { middleOf } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { canTarget } from '../combat/choose-target';
import { orderAttack } from '../combat/attack';
import type { MissionState } from '../mission';
import { type Point, startTravel, type Unit } from '../units/unit';
import { VALUES } from '../values';

/** How far a guard may be from its post and still count as being there, in tiles. */
const AT_POST = 1;

/**
 * Red's guards defend its camp (AC-MIS-002.5). They attack a blue unit that comes near
 * the camp centre, and one that damages a red building or a guard, and go back to their
 * posts when none is left. They give up a chase beyond a limit from the camp centre, so
 * that they can't be pulled across the map. Only units with a post are guards. Must run
 * after `attack`, which records who fired at whom.
 */
export function defend(state: MissionState): void {
  const guards = state.units.filter((unit) => unit.guardPost && unit.health > 0);
  const camp = buildingsOf(state, 'red', 'campCentre')[0];
  if (!camp || guards.length === 0) {
    state.guardTargets.length = 0;
    return;
  }
  const centre = middleOf(camp);
  findTargets(state, centre);
  for (const guard of guards) {
    if (distance(guard, centre) > VALUES.guards.chaseLimit) goBack(guard);
    else if (state.guardTargets.length > 0) engage(state, guard);
    else if (guard.order?.type === 'attack' || (!guard.travel && !isAtPost(guard))) goBack(guard);
  }
}

/** Updates the blue units that the guards are after. */
function findTargets(state: MissionState, centre: Point): void {
  const { alertRange, chaseLimit } = VALUES.guards;
  const wanted = new Set(state.guardTargets);
  for (const unit of state.units) {
    if (unit.faction === 'blue' && distance(unit, centre) <= alertRange) wanted.add(unit.id);
  }
  for (const event of state.events) {
    if (event.type !== 'fired' || event.faction !== 'blue') continue;
    if (isRedGuardOrBuilding(state, event.targetId)) wanted.add(event.shooterId);
  }
  // Buildings fire too, but a building is no unit to chase.
  state.guardTargets = state.units
    .filter(
      (unit) =>
        wanted.has(unit.id) &&
        unit.faction === 'blue' &&
        unit.health > 0 &&
        distance(unit, centre) <= chaseLimit,
    )
    .map(({ id }) => id);
}

function isRedGuardOrBuilding(state: MissionState, id: number): boolean {
  return (
    state.buildings.some((building) => building.id === id && building.faction === 'red') ||
    state.units.some((unit) => unit.id === id && unit.faction === 'red' && unit.guardPost)
  );
}

/** Has a guard attack the nearest unit that the guards are after, unless it already attacks one. */
function engage(state: MissionState, guard: Unit): void {
  const { order } = guard;
  if (order?.type === 'attack' && state.guardTargets.includes(order.targetId)) return;
  let nearest: Unit | undefined;
  let nearestDistance = Infinity;
  for (const id of state.guardTargets) {
    const target = state.units.find((unit) => unit.id === id);
    if (!target || !canTarget(state, guard, target)) continue;
    const apart = distance(guard, target);
    if (apart < nearestDistance) {
      nearest = target;
      nearestDistance = apart;
    }
  }
  if (nearest) orderAttack(state, guard, nearest);
  else if (order?.type === 'attack') goBack(guard);
}

/** Sends a guard back to its post, unless it is already going or there. */
function goBack(guard: Unit): void {
  const post = guard.guardPost;
  if (!post) return;
  const { travel, order } = guard;
  if (order?.type === 'move' && travel && travel.x === post.x && travel.y === post.y) return;
  if (!travel && isAtPost(guard) && order === null) return;
  guard.order = { type: 'move', x: post.x, y: post.y };
  startTravel(guard, post.x, post.y);
}

function isAtPost(guard: Unit): boolean {
  return !guard.guardPost || distance(guard, guard.guardPost) <= AT_POST;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
