import { type Building, distanceToBuilding, middleOf } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { canTarget, isInReach } from '../combat/choose-target';
import { orderAttack } from '../combat/attack';
import { forEachHit } from '../combat/hits';
import { rangeOf, weaponOf } from '../combat/weapons';
import { secondsToTicks, TICK_RATE } from '../clock';
import type { Faction } from '../faction';
import { isInShelter, objectTiles, TileKind } from '../map/map-data';
import type { MissionState } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { findPath } from '../path/find-path';
import { keepTogether } from '../units/keep-together';
import { findSpot, type Place, placeOf, reachablePoint, spotsRound } from '../units/order-move';
import { type GuardPost, isLeftInPeace, type Point, startTravel, type Unit } from '../units/unit';
import { UNIT_RADIUS } from '../units/unit-sizes';
import { type UnitType, VALUES } from '../values';
import { canSee } from '../vision';
import { type GuardCalls, updateGuardCalls } from './guard-calls';
import { hasGivenUp, isEnemy } from './gave-up';

/** How far a guard may be from its post and still count as being there, in tiles. */
const AT_POST = 1;

/**
 * How far inside the chase limit and the reach of a clinic a new post is, in tiles, so that a guard that stops a
 * bit short of it is still inside.
 */
const POST_MARGIN = 0.5;

/** How far a unit out of sight may get from where a guard heads before it heads anew, in tiles. */
const REAIM = 1;

/**
 * How often a guard that stands away from its post sets out for it. Something may stand
 * on the post, and a search for a path every tick would keep other units waiting.
 */
const RETURN_TICKS = TICK_RATE;

/** From the middle of the largest building to its corner, in tiles. Ranges count from the edge of a building. */
const BUILDING_REACH = Math.max(
  ...Object.values(VALUES.buildings).map(({ size }) => Math.hypot(size.width, size.height) / 2),
);

/** How far a place in the shade has to be from others for a patrol to go there, in tiles. */
const SHADE_ROOM = 0.9;

/** The guards of one opponent round one place, and what they are after. Plain data (A-1.13). */
export interface GuardGroup extends Point {
  /** What `GuardPost.group` calls it. */
  name: string;
  /** Whose guards they are. Everyone else is their enemy. */
  faction: Faction;
  /** Its guards attack an enemy that comes this near its middle and that their faction sees. */
  alertRange: number;
  /** They give up a chase of a unit that gets this far from it, artillery excepted. Beyond the alert range. */
  chaseLimit: number;
  /**
   * The ids of the enemy units that its guards are after: those that came near or damaged one of
   * its buildings or guards or a harvester near it, until they are destroyed or get away. Only those of
   * its own place, and not those of a group that it helps.
   */
  targetIds: number[];
  /**
   * That its living guards have left it (`fallBack`), so that no other group comes to help it. Left out until then.
   */
  givenUp?: true;
  /** The name of the group that its guards have gone to help (REQ-RAD-005). Left out while they help none. */
  helps?: string;
  /**
   * For guards that walk a way instead of standing at posts (AC-WAR-004.2). The middle of the group is then
   * where they are on it, and the post of each is where it goes next. Left out for other guards.
   */
  patrol?: Patrol;
}

/** The way of a patrol, and how far it has got. Plain data (A-1.13). */
export interface Patrol {
  /** The places it walks to, one after another, and from the last to the first again. At least two. */
  way: Point[];
  /** Which of them it goes to now. */
  next: number;
  /** Where it goes back to its way first, after it has left it, or null while it is on it. */
  rejoin: Point | null;
  /** Whether it walks its way, is after an enemy, is in the shade because of a flare, or comes back from there. */
  doing: 'walking' | 'chasing' | 'sheltering' | 'leavingShade';
  /** For how many ticks in a row some have waited for others. */
  waitedTicks: number;
}

/**
 * Guards defend the place of their group (AC-MIS-002.5, AC-ENC-001.6), with or without a
 * camp centre there. They attack an enemy unit that comes near its middle and that their faction
 * sees, one that damages a guard or building of the group, and one that damages a harvester of their
 * faction's within the chase limit (D-58.34). They go back to their posts when none is left. If their
 * faction can't see it, they go to where it is. They give up a chase beyond a limit from the
 * middle, so that they can't be pulled across the map. For artillery the limit is further (D-60.20). A
 * patrol does the same from where it is on its way, and then goes on with it (AC-WAR-004.2). Only units
 * with a post are guards. Must run after `attack`, which records who fired at whom.
 *
 * While a radar calls them (REQ-RAD-005), a group with nobody to fight at its own place helps a group of
 * its faction within `VALUES.guardCalls.range` that has. Its guards are then held by the chase limit of that
 * group and not their own, and whoever hits them is that group's attacker too. Patrols and the chimera don't
 * go to help, though a patrol is helped.
 *
 * A guard that is falling back to a new place (`fallBack`) goes there, and doesn't go to help. On its way it
 * stops only for somebody who fires at it and is in reach of its weapon, and never chases. Once it is within the
 * chase limit of its new group it defends that place as any guard.
 */
export function defend(state: MissionState): void {
  if (state.guardCalls) updateGuardCalls(state);
  // Also those destroyed in this tick, so that the others go after who did it.
  const guards = state.units.filter((unit) => unit.guardPost);
  const attackers = findAttackers(state, guards);
  // Looked up only when there is somebody who is falling back.
  const shooters = guards.some(({ guardPost }) => guardPost?.fallingBack)
    ? findShooters(state)
    : undefined;
  // Those of every group come first, so that a group knows who else needs help.
  const found = new Map<GuardGroup, Unit[]>();
  for (const group of state.guardGroups) {
    // They stay where they are (AC-WAR-011.6).
    if (hasGivenUp(state, group.faction)) continue;
    const targets = findTargets(state, group, attackers.get(group.name));
    group.targetIds = targets.map(({ id }) => id);
    found.set(group, targets);
  }
  for (const [group, targets] of found) {
    const own = guards.filter(({ guardPost }) => guardPost?.group === group.name);
    const helped = state.guardCalls ? chooseHelped(state.guardCalls, group, found) : undefined;
    const theirs = helped && found.get(helped);
    // As far as the furthest of them may be, so that nobody turns round on the way to artillery.
    let limit = group.chaseLimit;
    for (const target of targets) limit = Math.max(limit, chaseLimitFor(state, group, target));
    if (group.patrol) {
      leadPatrol(
        state,
        group,
        group.patrol,
        own.filter(({ health }) => health > 0),
      );
    }
    for (const guard of own) {
      // A deployed mech stays, and fires at whoever comes in range.
      if (guard.health <= 0 || guard.deployed) continue;
      const post = guard.guardPost;
      if (post?.fallingBack) {
        if (isAtPost(guard)) delete post.fallingBack;
        else {
          goOn(state, group, guard, post.fallingBack, targets, shooters?.get(guard.id));
          continue;
        }
      }
      // Their targets are within the chase limit of their own group, which is the one that counts here.
      if (theirs && goesToHelp(guard)) engage(state, guard, theirs);
      else if (distance(guard, group) > limit) goBack(guard);
      else if (targets.length > 0) engage(state, guard, targets);
      else if (guard.order) goBack(guard);
      else if (
        !guard.travel &&
        state.tick % RETURN_TICKS === 0 &&
        !isSettled(state, group, guard)
      ) {
        setOut(guard);
      }
    }
  }
}

/**
 * The group that the guards of a group go to help now, and undefined if none. It stays with the one that it
 * helps while that one has targets, and else takes the nearest, the first of them if several are equally near.
 * `found` has the targets of each group at its own place.
 */
function chooseHelped(
  calls: GuardCalls,
  group: GuardGroup,
  found: ReadonlyMap<GuardGroup, readonly Unit[]>,
): GuardGroup | undefined {
  if (group.faction !== calls.faction) return undefined;
  let helped: GuardGroup | undefined;
  if (calls.on && !group.patrol && found.get(group)?.length === 0) {
    let nearestDistance = Infinity;
    for (const [other, targets] of found) {
      if (other.faction !== group.faction || targets.length === 0) continue;
      // Nobody comes for a place that was given up.
      if (other.givenUp) continue;
      const apart = distance(group, other);
      if (apart > VALUES.guardCalls.range) continue;
      if (other.name === group.helps) {
        helped = other;
        break;
      }
      if (apart < nearestDistance) {
        helped = other;
        nearestDistance = apart;
      }
    }
  }
  if (helped) group.helps = helped.name;
  else delete group.helps;
  return helped;
}

/** Who hit each unit or building in this tick, by its id. */
function findShooters(state: MissionState): Map<number, number[]> {
  const shooters = new Map<number, number[]>();
  forEachHit(state.events, (targetId, shooterId) => {
    const all = shooters.get(targetId);
    if (all) all.push(shooterId);
    else shooters.set(targetId, [shooterId]);
  });
  return shooters;
}

/**
 * Has a guard that is falling back go on, fight whoever fires at it from within reach, or defend its new place.
 * `hitBy` has who hit it in this tick.
 */
function goOn(
  state: MissionState,
  group: GuardGroup,
  guard: Unit,
  fallingBack: NonNullable<GuardPost['fallingBack']>,
  targets: readonly Unit[],
  hitBy: readonly number[] = [],
): void {
  const weapon = weaponOf(guard);
  const inReach = (id: number): Unit | Building | undefined => {
    const foe =
      state.units.find((unit) => unit.id === id) ??
      state.buildings.find((building) => building.id === id);
    if (!foe || weapon === null || !canTarget(state, guard, foe)) return undefined;
    return isInReach(state, guard, foe, weapon) ? foe : undefined;
  };
  const { chaseLimit } = group;
  /** Not artillery that the others chase beyond the limit, or it would turn round on its way (D-60.24). */
  const isAtPlace = (one: Point) => distance(one, group) <= chaseLimit;
  const before = fallingBack.foeId;
  let foe = before === null ? undefined : inReach(before);
  for (let i = 0; !foe && i < hitBy.length; i++) foe = inReach(hitBy[i] as number);
  fallingBack.foeId = foe?.id ?? null;
  if (foe) {
    const { order } = guard;
    if (order?.type !== 'attack' || order.targetId !== foe.id) orderAttack(state, guard, foe);
  } else if (isAtPlace(guard) && targets.some(isAtPlace)) {
    engage(state, guard, targets.filter(isAtPlace));
  } else if (before !== null || guard.order || guard.travel) {
    goBack(guard);
  } else if (state.tick % RETURN_TICKS === 0) {
    // It got as near as it could, and tries again once in a while.
    setOut(guard);
  }
}

/**
 * Has the living guards of a group leave it for another one, when their garden is lost (AC-WAR-013.6). Each gets
 * a new post there, and sets out at once. Others, such as tanks, stay, and nobody comes to help the group that
 * was left. Nothing happens once their city has given up. Throws if there is no group of a name, which is a
 * mistake in the mission.
 */
export function fallBack(state: MissionState, from: string, to: string): void {
  const groupNamed = (name: string) => {
    const group = state.guardGroups.find((one) => one.name === name);
    if (!group) throw new Error(`There is no guard group "${name}"`);
    return group;
  };
  const left = groupNamed(from);
  const joined = groupNamed(to);
  if (hasGivenUp(state, left.faction)) return;
  left.givenUp = true;
  const guards = state.units.filter(
    (unit) => unit.guardPost?.group === from && unit.living && unit.health > 0,
  );
  if (guards.length === 0) return;
  const posts = newPosts(state, joined, guards);
  posts.forEach(([guard, { x, y }]) => {
    guard.guardPost = { x, y, group: to, fallingBack: { foeId: null } };
    setOut(guard);
  });
}

/**
 * A post in a group for each of some guards who come to it, the nearest to its middle first. No post overlaps
 * another, the post of any other guard or a unit without a post. All are within the chase limit, and within
 * reach of a gene clinic of the group's if there is room there, because only there do they get their mutations.
 */
function newPosts(
  state: MissionState,
  group: GuardGroup,
  guards: readonly Unit[],
): [Unit, Point][] {
  const coming = new Set(guards);
  const taken: Place[] = state.units
    .filter((unit) => !coming.has(unit) && unit.health > 0)
    .map((unit) =>
      unit.guardPost
        ? { x: unit.guardPost.x, y: unit.guardPost.y, radius: UNIT_RADIUS[unit.type] }
        : placeOf(unit),
    );
  const away = (point: Point) => distance(point, group);
  const sorted = [...guards].sort((a, b) => away(a) - away(b) || a.id - b.id);
  // The middle itself may be under a building or closed in, so this starts where a guard can get to.
  const centre = reachablePoint(state, sorted[0] as Unit, group.x, group.y);
  // Enough to cover the circle of the chase limit on open ground.
  const around = spotsRound(state, centre, 4 * (group.chaseLimit + 1) ** 2)
    .filter((spot) => away(spot) <= group.chaseLimit - POST_MARGIN)
    .sort((a, b) => away(a) - away(b));
  const clinics = buildingsOfOutpost(state, group.name).filter(
    ({ type, health }) => type === 'geneClinic' && health > 0,
  );
  const reach = VALUES.geneClinic.reach - POST_MARGIN;
  const byClinic = around.filter((spot) =>
    clinics.some((clinic) => distanceToBuilding(clinic, spot) <= reach),
  );
  const triedByClinic = new Map<UnitType, number>();
  const triedAround = new Map<UnitType, number>();
  return sorted.map((guard) => {
    const post =
      findSpot(state, guard, byClinic, taken, triedByClinic) ??
      findSpot(state, guard, around, taken, triedAround) ??
      centre;
    taken.push({ x: post.x, y: post.y, radius: UNIT_RADIUS[guard.type] });
    return [guard, post];
  });
}

/** Whether a guard leaves its place to help another group. The chimera doesn't (AC-RAD-005.3). */
function goesToHelp({ type, deployed }: Unit): boolean {
  return type !== 'chimera' && !deployed;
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
    // A patrol only passes by.
    if (group.faction !== building.faction || group.patrol) continue;
    const apart = distance(middle, group);
    if (apart <= group.chaseLimit && apart < nearestDistance) {
      nearest = group;
      nearestDistance = apart;
    }
  }
  return nearest;
}

/**
 * Who damaged in this tick what each group defends, by the group's name: a guard or building of its
 * own, or a harvester of its faction's near it, which every group that would chase that far comes for.
 * A hit on a guard that has gone to help counts for the group that it helps, and for its own only while it is
 * still near its own place.
 */
function findAttackers(state: MissionState, guards: readonly Unit[]): Map<string, number[]> {
  const attackers = new Map<string, number[]>();
  if (state.guardGroups.length === 0) return attackers;
  // Those of factions with guards, which are few, so that a hit doesn't search all units.
  const harvesters = state.units.filter(
    ({ type, faction }) =>
      type === 'harvester' && state.guardGroups.some((group) => group.faction === faction),
  );
  const add = (name: string, shooterId: number) => {
    const shooters = attackers.get(name);
    if (shooters) shooters.push(shooterId);
    else attackers.set(name, [shooterId]);
  };
  forEachHit(state.events, (targetId, shooterId) => {
    const guard = guards.find(({ id }) => id === targetId);
    const name = guard?.guardPost?.group;
    if (guard && name !== undefined) {
      const group = state.guardGroups.find((one) => one.name === name);
      if (!group || isAtOwnPlace(group, guard)) add(name, shooterId);
      if (group?.helps && goesToHelp(guard)) add(group.helps, shooterId);
      return;
    }
    const building = state.buildings.find(({ id }) => id === targetId);
    if (building) {
      const group = groupOf(state.guardGroups, building);
      if (group) add(group.name, shooterId);
      return;
    }
    const hit = harvesters.find(({ id }) => id === targetId);
    if (!hit) return;
    for (const group of state.guardGroups) {
      if (group.faction === hit.faction && distance(hit, group) <= group.chaseLimit) {
        add(group.name, shooterId);
      }
    }
  });
  return attackers;
}

/**
 * Whether a hit on a guard is an attack on the place of its group: near it, or while the group is after somebody
 * who attacked it. A guard that is away to help, or on its way back from there, would else bring everybody out.
 */
function isAtOwnPlace(group: GuardGroup, guard: Unit): boolean {
  return group.targetIds.length > 0 || distance(guard, group) <= group.chaseLimit;
}

/**
 * How far from the middle of a group its guards chase a unit: up to the chase limit, and artillery as much
 * further as it can stand and still hit a building there, or it could destroy the edge of their place
 * undisturbed (D-60.20).
 */
function chaseLimitFor(state: MissionState, { chaseLimit }: GuardGroup, { type }: Unit): number {
  if (type !== 'artillery') return chaseLimit;
  return chaseLimit + rangeOf(state, 'artillery') + BUILDING_REACH;
}

/** The enemy units that the guards of a group are after now. */
function findTargets(
  state: MissionState,
  group: GuardGroup,
  attackers: readonly number[] = [],
): Unit[] {
  const { faction, alertRange } = group;
  const wanted = new Set([...group.targetIds, ...attackers]);
  return state.units.filter((unit) => {
    if (!isEnemy(state, faction, unit.faction) || unit.health <= 0 || isLeftInPeace(unit)) {
      return false;
    }
    const apart = distance(unit, group);
    if (wanted.has(unit.id)) return apart <= chaseLimitFor(state, group, unit);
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
  setOut(guard);
}

function setOut(guard: Unit): void {
  const { guardPost: post } = guard;
  if (!post) return;
  guard.order = { type: 'move', x: post.x, y: post.y };
  startTravel(guard, post.x, post.y);
}

/** Whether a guard can stay where it is. During a flare that is only in the shade itself, and not beside it. */
function isSettled({ map }: MissionState, { patrol }: GuardGroup, guard: Unit): boolean {
  return patrol?.doing === 'sheltering' ? isInShelter(map, guard) : isAtPost(guard);
}

/**
 * Decides where a patrol is and where each of its guards goes next, which is then its post. After a chase or a
 * flare it goes on with its way at the nearest place. While it is after somebody its middle stays, and after a
 * chase it is on the way at once, so that it can't be pulled away bit by bit. In the shade, and on the way
 * back from there, the middle is where the guards are.
 */
function leadPatrol(
  state: MissionState,
  group: GuardGroup,
  patrol: Patrol,
  guards: readonly Unit[],
): void {
  if (guards.length === 0) return;
  const setPosts = (postOf: (index: number) => Point) =>
    guards.forEach(({ guardPost }, index) => {
      if (!guardPost) return;
      const { x, y } = postOf(index);
      guardPost.x = x;
      guardPost.y = y;
    });
  if (group.targetIds.length > 0) {
    if (patrol.doing !== 'chasing') setPosts(() => group);
    patrol.doing = 'chasing';
    keepTogether(patrol, guards, null, VALUES.patrols);
    return;
  }
  const middle = middleOfAll(guards);
  if (isFlareNear(state)) {
    if (patrol.doing !== 'sheltering') {
      const shade = shadeNear(state, middle, guards);
      if (shade.length > 0) setPosts((index) => shade[index] as Point);
    }
    patrol.doing = 'sheltering';
    group.x = middle.x;
    group.y = middle.y;
    // Everybody runs for it.
    keepTogether(patrol, guards, null, VALUES.patrols);
    return;
  }
  if (patrol.doing === 'chasing' || patrol.doing === 'sheltering') {
    const { next, place } = nearestOnWay(patrol.way, middle);
    patrol.next = next;
    patrol.rejoin = place;
    patrol.doing = patrol.doing === 'sheltering' ? 'leavingShade' : 'walking';
  }
  // Nobody can get to a place that somebody has built on.
  const hasReached = (place: Point) =>
    guards.some((guard) => distance(guard, place) <= VALUES.patrols.reached) ||
    isBlocked(state.blocked, Math.floor(place.x), Math.floor(place.y));
  if (patrol.rejoin && hasReached(patrol.rejoin)) patrol.rejoin = null;
  if (!patrol.rejoin) patrol.doing = 'walking';
  if (!patrol.rejoin && hasReached(patrol.way[patrol.next] as Point)) {
    patrol.next = (patrol.next + 1) % patrol.way.length;
  }
  const to = patrol.rejoin ?? (patrol.way[patrol.next] as Point);
  const { x, y } =
    patrol.doing === 'leavingShade'
      ? middle
      : (patrol.rejoin ?? nearestOnLeg(patrol.way, patrol.next, middle));
  group.x = x;
  group.y = y;
  setPosts(() => to);
  keepTogether(patrol, guards, to, VALUES.patrols);
}

/** A patrol that begins its way at the place on it that is nearest to where it starts. */
export function createPatrol(way: Point[], start: Point): Patrol {
  const { next } = nearestOnWay(way, start);
  return { way, next, rejoin: null, doing: 'walking', waitedTicks: 0 };
}

/**
 * Whether a flare that hurts units is under way, or as near as an ordinary one is when everybody is told of it.
 * A great flare is told of earlier, but patrols set out for the shade no sooner (D-60.16).
 */
function isFlareNear({ flaresHurtUnits, flare, tick }: MissionState): boolean {
  if (!flaresHurtUnits || !flare) return false;
  return tick >= flare.startTick - secondsToTicks(VALUES.flares.warning) && tick < flare.endTick;
}

/**
 * Places in the shade of the shelter that is the shortest walk away, one for each of some guards. It has
 * to have room beside whoever stands there already. None if there is no such shelter.
 */
function shadeNear(state: MissionState, from: Point, guards: readonly Unit[]): Point[] {
  const { map, blocked, units } = state;
  const others = units.filter((unit) => unit.health > 0 && !guards.includes(unit));
  const shelters = map.objects
    .map((object) =>
      objectTiles(object)
        .filter(({ kind }) => kind === TileKind.Shelter)
        .map(({ x, y }) => ({ x: x + 0.5, y: y + 0.5 }))
        .filter((place) => others.every((other) => distance(other, place) >= SHADE_ROOM)),
    )
    .filter((places) => places.length >= guards.length)
    .map((places) => ({
      places,
      apart: Math.min(...places.map((place) => distance(place, from))),
    }))
    .sort((a, b) => a.apart - b.apart);
  let shade: Point[] = [];
  let shortest = Infinity;
  for (const { places, apart } of shelters) {
    // No walk is shorter than the straight line.
    if (apart >= shortest) break;
    const walk = walkTo(blocked, from, places[0] as Point);
    if (walk >= shortest) continue;
    shade = places;
    shortest = walk;
  }
  return shade;
}

/** How far it is to walk to a place, in tiles. Infinity if it can't be reached. */
function walkTo(blocked: MissionState['blocked'], from: Point, to: Point): number {
  const goal = tileOf(to);
  let at = tileOf(from);
  if (at.x === goal.x && at.y === goal.y) return 0;
  const path = findPath(blocked, at, goal);
  const end = path.at(-1);
  if (end?.x !== goal.x || end.y !== goal.y) return Infinity;
  let walk = 0;
  for (const next of path) {
    walk += distance(at, next);
    at = next;
  }
  return walk;
}

const tileOf = ({ x, y }: Point) => ({ x: Math.floor(x), y: Math.floor(y) });

/** The place on a way that is nearest to a point, and which place of the way comes after it. */
function nearestOnWay(way: readonly Point[], from: Point): { next: number; place: Point } {
  let next = 0;
  let place = nearestOnLeg(way, 0, from);
  for (let leg = 1; leg < way.length; leg++) {
    const other = nearestOnLeg(way, leg, from);
    if (distance(other, from) >= distance(place, from)) continue;
    next = leg;
    place = other;
  }
  return { next, place };
}

/** The same on the straight line that leads to one of the places of the way. */
function nearestOnLeg(way: readonly Point[], next: number, from: Point): Point {
  const end = way[next] as Point;
  const start = way.at(next - 1) as Point;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = dx * dx + dy * dy;
  if (length === 0) return { x: end.x, y: end.y };
  const along = ((from.x - start.x) * dx + (from.y - start.y) * dy) / length;
  const share = Math.min(1, Math.max(0, along));
  return { x: start.x + share * dx, y: start.y + share * dy };
}

function middleOfAll(units: readonly Unit[]): Point {
  const sum = { x: 0, y: 0 };
  for (const { x, y } of units) {
    sum.x += x;
    sum.y += y;
  }
  return { x: sum.x / units.length, y: sum.y / units.length };
}

function isAtPost(guard: Unit): boolean {
  return !guard.guardPost || distance(guard, guard.guardPost) <= AT_POST;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
