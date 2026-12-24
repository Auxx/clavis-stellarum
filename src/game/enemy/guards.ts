import { middleOf } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { canTarget } from '../combat/choose-target';
import { orderAttack } from '../combat/attack';
import { TICK_RATE } from '../clock';
import type { MissionState } from '../mission';
import { isCalm, type Point, startTravel, type Unit } from '../units/unit';
import { VALUES } from '../values';

/** How far a guard may be from its post and still count as being there, in tiles. */
const AT_POST = 1;

/** How far a unit out of sight may get from where a guard heads before it heads anew, in tiles. */
const REAIM = 1;

/**
 * How often a guard that stands away from its post sets out for it. Something may stand
 * on the post, and a search for a path every tick would keep other units waiting.
 */
const RETURN_TICKS = TICK_RATE;

/**
 * Red's guards defend its camp (AC-MIS-002.5). They attack an enemy unit that comes near
 * the camp centre, and one that damages a red building or a guard, and go back to their
 * posts when none is left. If red can't see it, they go to where it is. They give up a
 * chase beyond a limit from the camp centre, so that they can't be pulled across the map.
 * Only units with a post are guards. Must run after `attack`, which records who fired at
 * whom.
 */
export function defend(state: MissionState): void {
  // Also those destroyed in this tick, so that the others go after who did it.
  const guards = state.units.filter((unit) => unit.guardPost);
  const camp = buildingsOf(state, 'red', 'campCentre')[0];
  const centre = camp && middleOf(camp);
  const targets = centre ? findTargets(state, guards, centre) : [];
  state.guardTargets = targets.map(({ id }) => id);
  for (const guard of guards) {
    if (guard.health <= 0) continue;
    if (centre && distance(guard, centre) > VALUES.guards.chaseLimit) goBack(guard);
    else if (targets.length > 0) engage(state, guard, targets);
    else if (guard.order) goBack(guard);
    else if (!guard.travel && !isAtPost(guard) && state.tick % RETURN_TICKS === 0) goBack(guard);
  }
}

/** The enemy units that the guards are after now. */
function findTargets(state: MissionState, guards: readonly Unit[], centre: Point): Unit[] {
  const { alertRange, chaseLimit } = VALUES.guards;
  const wanted = new Set(state.guardTargets);
  for (const event of state.events) {
    if (event.type !== 'fired' || event.faction === 'red' || wanted.has(event.shooterId)) continue;
    const { targetId } = event;
    if (
      guards.some(({ id }) => id === targetId) ||
      state.buildings.some(({ id, faction }) => id === targetId && faction === 'red')
    ) {
      wanted.add(event.shooterId);
    }
  }
  return state.units.filter((unit) => {
    if (unit.faction === 'red' || unit.health <= 0 || isCalm(unit)) return false;
    const apart = distance(unit, centre);
    return apart <= alertRange || (apart <= chaseLimit && wanted.has(unit.id));
  });
}

/**
 * Has a guard attack the nearest of the targets that red sees, unless it already attacks
 * one. If red sees none, the guard goes to where the nearest one is (D-27.6).
 */
function engage(state: MissionState, guard: Unit, targets: readonly Unit[]): void {
  const { order } = guard;
  if (order?.type === 'attack' && targets.some(({ id }) => id === order.targetId)) return;
  const seen = nearestOf(
    guard,
    targets.filter((target) => canTarget(state, guard, target)),
  );
  if (seen) orderAttack(state, guard, seen);
  else approach(state, guard, nearestOf(guard, targets) as Unit);
}

function nearestOf(guard: Unit, targets: readonly Unit[]): Unit | undefined {
  let nearest: Unit | undefined;
  let nearestDistance = Infinity;
  for (const target of targets) {
    const apart = distance(guard, target);
    if (apart < nearestDistance) {
      nearest = target;
      nearestDistance = apart;
    }
  }
  return nearest;
}

/** Sends a guard to where a unit is that red can't see, and after it as it moves. */
function approach(state: MissionState, guard: Unit, target: Unit): void {
  const { travel, order } = guard;
  if (travel && order?.type === 'move' && distance(travel, target) <= REAIM) return;
  // It may be out of reach, so this waits as setting out for a post does.
  if (state.tick % RETURN_TICKS !== 0) return;
  guard.order = { type: 'move', x: target.x, y: target.y };
  startTravel(guard, target.x, target.y);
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
