import { type Building, middleOf } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { canTarget } from '../combat/choose-target';
import { orderAttack } from '../combat/attack';
import { TICK_RATE } from '../clock';
import type { Faction } from '../faction';
import type { MissionState } from '../mission';
import { isCalm, type Point, startTravel, type Unit } from '../units/unit';
import { canSee } from '../vision';

/** How far a guard may be from its post and still count as being there, in tiles. */
const AT_POST = 1;

/** How far a unit out of sight may get from where a guard heads before it heads anew, in tiles. */
const REAIM = 1;

/**
 * How often a guard that stands away from its post sets out for it. Something may stand
 * on the post, and a search for a path every tick would keep other units waiting.
 */
const RETURN_TICKS = TICK_RATE;

/** The guards of one opponent round one place, and what they are after. Plain data (A-1.13). */
export interface GuardGroup extends Point {
  /** What `GuardPost.group` calls it. */
  name: string;
  /** Whose guards they are. Everyone else is their enemy. */
  faction: Faction;
  /** Its guards attack an enemy that comes this near its middle and that their faction sees. */
  alertRange: number;
  /** They give up a chase of a unit that gets this far from it. Beyond the alert range. */
  chaseLimit: number;
  /**
   * The ids of the enemy units that its guards are after: those that came near or damaged one of
   * its buildings or guards, until they are destroyed or get away.
   */
  targetIds: number[];
}

/**
 * Guards defend the place of their group (AC-MIS-002.5, AC-ENC-001.6), with or without a
 * camp centre there. They attack an enemy unit that comes near its middle and that their faction
 * sees, and one that damages a guard or building of the group, and go back to their posts when none
 * is left. If their faction can't see it, they go to where it is. They give up a chase beyond a limit from the
 * middle, so that they can't be pulled across the map. Only units with a post are guards. Must
 * run after `attack`, which records who fired at whom.
 */
export function defend(state: MissionState): void {
  // Also those destroyed in this tick, so that the others go after who did it.
  const guards = state.units.filter((unit) => unit.guardPost);
  const attackers = findAttackers(state, guards);
  for (const group of state.guardGroups) {
    const own = guards.filter(({ guardPost }) => guardPost?.group === group.name);
    const targets = findTargets(state, group, attackers.get(group.name));
    group.targetIds = targets.map(({ id }) => id);
    for (const guard of own) {
      // A deployed mech stays, and fires at whoever comes in range.
      if (guard.health <= 0 || guard.deployed) continue;
      if (distance(guard, group) > group.chaseLimit) goBack(guard);
      else if (targets.length > 0) engage(state, guard, targets);
      else if (guard.order) goBack(guard);
      else if (!guard.travel && !isAtPost(guard) && state.tick % RETURN_TICKS === 0) goBack(guard);
    }
  }
}

/** The buildings that belong to the outpost of a guard group, which are of its faction. */
export function buildingsOfOutpost(state: MissionState, name: string): Building[] {
  const group = state.guardGroups.find((one) => one.name === name);
  if (!group) return [];
  return buildingsOf(state, group.faction).filter(
    (building) => groupOf(state.guardGroups, building) === group,
  );
}

/**
 * The group a building belongs to: of those of its faction within whose chase limit it is, the one whose
 * middle is nearest, the first of them if several are equally near. Undefined if there is none.
 */
function groupOf(groups: readonly GuardGroup[], building: Building): GuardGroup | undefined {
  const middle = middleOf(building);
  let nearest: GuardGroup | undefined;
  let nearestDistance = Infinity;
  for (const group of groups) {
    if (group.faction !== building.faction) continue;
    const apart = distance(middle, group);
    if (apart <= group.chaseLimit && apart < nearestDistance) {
      nearest = group;
      nearestDistance = apart;
    }
  }
  return nearest;
}

/** Who damaged a guard or building of each group in this tick, by the group's name. */
function findAttackers(state: MissionState, guards: readonly Unit[]): Map<string, number[]> {
  const attackers = new Map<string, number[]>();
  if (state.guardGroups.length === 0) return attackers;
  for (const event of state.events) {
    if (event.type !== 'fired') continue;
    const { targetId, shooterId } = event;
    let name = guards.find(({ id }) => id === targetId)?.guardPost?.group;
    if (name === undefined) {
      const hit = state.buildings.find(({ id }) => id === targetId);
      if (hit) name = groupOf(state.guardGroups, hit)?.name;
    }
    if (name === undefined) continue;
    const shooters = attackers.get(name);
    if (shooters) shooters.push(shooterId);
    else attackers.set(name, [shooterId]);
  }
  return attackers;
}

/** The enemy units that the guards of a group are after now. */
function findTargets(
  state: MissionState,
  group: GuardGroup,
  attackers: readonly number[] = [],
): Unit[] {
  const { faction, alertRange, chaseLimit } = group;
  const wanted = new Set([...group.targetIds, ...attackers]);
  return state.units.filter((unit) => {
    if (unit.faction === faction || unit.health <= 0 || isCalm(unit)) return false;
    const apart = distance(unit, group);
    if (wanted.has(unit.id)) return apart <= chaseLimit;
    return apart <= alertRange && canSee(state, faction, unit);
  });
}

/**
 * Has a guard attack the nearest of the targets that its faction sees, unless it already attacks
 * one. If it sees none, the guard goes to where the nearest one is (D-27.6).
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

/** Sends a guard to where a unit is that its faction can't see, and after it as it moves. */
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
