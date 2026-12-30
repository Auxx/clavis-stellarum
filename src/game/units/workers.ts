import { distanceToBuilding, middleOf } from '../buildings/building';
import { buildingsOf, nearestBuilding } from '../buildings/queries';
import { secondsToTicks } from '../clock';
import { goTo } from '../combat/fight-on-the-way';
import { weaponOf } from '../combat/weapons';
import { hasGivenUp } from '../enemy/gave-up';
import type { Faction } from '../faction';
import type { MissionState } from '../mission';
import { VALUES } from '../values';
import { type Point, settle, type Unit } from './unit';

/** What a group of workers does (REQ-UNT-018). Plain data (A-1.13). */
export interface Workers {
  /** Where they live, beside their settlement: where they were when the mission started. */
  home: Point;
  /** For how many ticks in a row the other side has had them to itself. */
  takenTicks: number;
  /** For how many ticks in a row the player has left them alone, where that makes them go back. */
  aloneTicks: number;
  /**
   * Whether they go where they belong by themselves: since they last changed sides, and until the
   * player tells them something else.
   */
  onOwnWay: boolean;
  /** The camp centre that they walk to by themselves, or null while there is none. */
  campId: number | null;
}

/** The two sides that a group can belong to (AC-UNT-018.2). */
const PLAYER: Faction = 'blue';
const HOST: Faction = 'green';

/** This near their home they are there, in tiles. */
const AT_HOME = 1;

const GO_OVER_TICKS = secondsToTicks(VALUES.workers.timeToGoOver);
const GO_BACK_TICKS = secondsToTicks(VALUES.workers.timeToGoBack);

/** What a group starts with that lives at a place. */
export function newWorkers(home: Point): Workers {
  return { home, takenTicks: 0, aloneTicks: 0, onOwnWay: false, campId: null };
}

/** How far a group is with going over to the other side, from 0 to 1. For the interface too. */
export function shareGoneOver({ workers }: Pick<Unit, 'workers'>): number {
  if (!workers) return 0;
  return Math.min(
    1,
    Math.max(workers.takenTicks / GO_OVER_TICKS, workers.aloneTicks / GO_BACK_TICKS),
  );
}

/** Has a group stay with what the player tells it from now on. Other units have nothing to end. */
export function endOwnWay({ workers }: Unit): void {
  if (workers) workers.onOwnWay = false;
}

/**
 * Decides who has each group of workers, and has it walk to a camp centre of the player's or back to its
 * settlement, by whose it is (REQ-UNT-018). Must run right after movement, and before `look`, because a
 * group sees for whoever has it.
 */
export function leadWorkers(state: MissionState): void {
  let safe: Set<number> | undefined;
  for (const unit of state.units) {
    const { workers } = unit;
    if (!workers) continue;
    // Before anybody can take them in the same tick.
    if (isAtCamp(state, unit)) {
      (safe ??= new Set()).add(unit.id);
      const { id, x, y } = unit;
      state.events.push({ type: 'workersSafe', id, faction: PLAYER, x, y });
      continue;
    }
    count(state, unit, workers);
    if (shareGoneOver(unit) >= 1) goOver(state, unit, workers);
    if (workers.onOwnWay) walk(state, unit, workers);
  }
  if (!safe) return;
  const gone = safe;
  // They are no lost unit, so there is no event that they were destroyed. Nor does anybody have them as a target.
  state.units = state.units.filter(({ id }) => !gone.has(id));
}

/** The finished camp centres of the player that still stand. */
function openCamps(state: MissionState) {
  return buildingsOf(state, PLAYER, 'campCentre').filter(
    ({ finished, health }) => finished && health > 0,
  );
}

/** Whether a group of the player's is at the door of a camp centre, wherever it was going (AC-UNT-018.5). */
function isAtCamp(state: MissionState, unit: Unit): boolean {
  if (unit.faction !== PLAYER) return false;
  return openCamps(state).some((camp) => distanceToBuilding(camp, unit) <= VALUES.workers.door);
}

/** Counts how long a group has been held by the other side alone, or left alone by the player. */
function count(state: MissionState, group: Unit, workers: Workers): void {
  const { beside, near } = VALUES.workers;
  const other = otherSide(group);
  let isGuarded = false;
  let isHeld = false;
  for (const unit of state.units) {
    if (unit.faction !== group.faction && unit.faction !== other) continue;
    // Those of a side that has given up neither hold nor guard anybody.
    if (unit.health <= 0 || weaponOf(unit) === null || hasGivenUp(state, unit.faction)) continue;
    const apart = Math.hypot(unit.x - group.x, unit.y - group.y);
    if (unit.faction === other) isHeld ||= apart <= beside;
    else isGuarded ||= apart <= near;
  }
  workers.takenTicks = isHeld && !isGuarded ? workers.takenTicks + 1 : 0;
  const isLeftAlone =
    state.workersGoBack && group.faction === PLAYER && !isGuarded && !hasGivenUp(state, HOST);
  workers.aloneTicks = isLeftAlone ? workers.aloneTicks + 1 : 0;
}

function otherSide({ faction }: Unit): Faction {
  return faction === PLAYER ? HOST : PLAYER;
}

/** Gives a group to the other side, whatever it was told before. */
function goOver(state: MissionState, unit: Unit, workers: Workers): void {
  const faction = otherSide(unit);
  unit.faction = faction;
  workers.takenTicks = 0;
  workers.aloneTicks = 0;
  workers.onOwnWay = true;
  workers.campId = null;
  settle(unit);
  const { id, x, y } = unit;
  state.events.push({ type: 'workersWentOver', id, faction, x, y });
}

/** Sends a group on to where it belongs (AC-UNT-018.3, 018.4). */
function walk(state: MissionState, unit: Unit, workers: Workers): void {
  if (unit.faction !== PLAYER) {
    const { home } = workers;
    if (Math.hypot(unit.x - home.x, unit.y - home.y) > AT_HOME) goTo(state, unit, home);
    return;
  }
  const camps = openCamps(state);
  // It stays with one while that stands. Which is nearest can change on a way round something, and
  // it would turn back and forth.
  const camp = camps.find(({ id }) => id === workers.campId) ?? nearestBuilding(camps, unit);
  workers.campId = camp?.id ?? null;
  if (camp) goTo(state, unit, middleOf(camp));
  else if (unit.order) settle(unit);
}
