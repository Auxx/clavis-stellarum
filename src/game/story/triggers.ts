import { buildingsOf } from '../buildings/queries';
import { secondsToTicks } from '../clock';
import { flareStatus } from '../economy/flares';
import type { Faction } from '../faction';
import type { MissionState } from '../mission';
import type { Point, Unit } from '../units/unit';
import type { BuildingType } from '../values';
import { canSee } from '../vision';

/** Something a script asks of the mission at the end of a tick. Changes nothing. */
export type Condition = (state: MissionState) => boolean;

/** Something that can happen once in a mission. */
export interface Trigger {
  /** Unlike that of any other trigger or goal of the script. */
  name: string;
  /** It happens in the first tick at the end of which this is true. */
  when: Condition;
  /** What the script does then. It may change the mission. */
  then?: (state: MissionState) => void;
  /**
   * For what is so for a while: it has happened only as long as it is true, since the tick in
   * which it became true. So it can happen again, and `then` is done each time.
   */
  lasting?: true;
}

/** The part of the story that what happened is kept in. */
export interface HappenedStore {
  /** The tick in which each trigger and goal of the script happened, or null if it hasn't. */
  happened: Record<string, number | null>;
}

/** The player of the missions with a story. */
const PLAYER: Faction = 'blue';

/** Notes that something happened in this tick, and tells the interface. */
export function record(state: MissionState, story: HappenedStore, name: string): void {
  story.happened[name] = state.tick;
  state.events.push({ type: 'happened', name });
}

/**
 * Has everything happen whose time has come, in the order of the script, so that one sees
 * those before it in the same tick and those after it in the next.
 */
export function pullTriggers(
  state: MissionState,
  story: HappenedStore,
  triggers: readonly Trigger[],
): void {
  for (const { name, when, then, lasting } of triggers) {
    if (story.happened[name] !== null) {
      if (lasting && !when(state)) story.happened[name] = null;
      continue;
    }
    if (!when(state)) continue;
    record(state, story, name);
    then?.(state);
  }
}

/** The tick in which something happened, or null. A name the script doesn't have is a mistake in it. */
function tickOf(state: MissionState, name: string): number | null {
  const at = state.story?.happened[name];
  if (at === undefined) throw new Error(`The script has no goal or trigger "${name}"`);
  return at;
}

/** A goal is done, or a trigger has happened. */
export function happened(name: string): Condition {
  return (state) => tickOf(state, name) !== null;
}

/** A goal was done, or a trigger before this one happened, in this very tick. */
export function justHappened(name: string): Condition {
  return (state) => tickOf(state, name) === state.tick;
}

/** All of these are true. Asked in this order, and not further than the first that isn't. */
export function all(...conditions: Condition[]): Condition {
  return (state) => conditions.every((condition) => condition(state));
}

export function not(condition: Condition): Condition {
  return (state) => !condition(state);
}

/** A number of seconds have passed since something happened, or since the mission started. */
export function after(seconds: number, name?: string): Condition {
  const ticks = secondsToTicks(seconds);
  return (state) => {
    const since = name === undefined ? 0 : tickOf(state, name);
    return since !== null && state.tick >= since + ticks;
  };
}

/** Any of the player's units is within a number of tiles of a place. */
export function unitNear({ x, y }: Point, tiles: number): Condition {
  return ({ units }) =>
    units.some((unit) => unit.faction === PLAYER && Math.hypot(unit.x - x, unit.y - y) <= tiles);
}

/** No flare is about to start: it isn't announced yet, or it has started. */
export function noFlareComing(state: MissionState): boolean {
  return flareStatus(state).phase !== 'coming';
}

/** No flare is burning: it hasn't started yet, or it is over. */
export function noFlareUnderWay(state: MissionState): boolean {
  return flareStatus(state).phase !== 'under way';
}

/** A flare is burning. */
export function flareUnderWay(state: MissionState): boolean {
  return !noFlareUnderWay(state);
}

/** The player has a number of finished buildings of a type. */
export function buildingFinished(type: BuildingType, count = 1): Condition {
  return (state) =>
    buildingsOf(state, PLAYER, type).filter(({ finished }) => finished).length >= count;
}

/** The player sees a unit that isn't theirs, any or one of those that are wanted. */
export function unitSeen(wanted: (unit: Unit) => boolean = () => true): Condition {
  return (state) =>
    state.units.some(
      (unit) => unit.faction !== PLAYER && wanted(unit) && canSee(state, PLAYER, unit),
    );
}
