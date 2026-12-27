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

/** Something that can happen in a mission, once unless it says otherwise. */
export interface Trigger {
  /** Unlike that of any other trigger or goal of the script. */
  name: string;
  /** It happens in the first tick at the end of which this is true. */
  when: Condition;
  /**
   * Once this is true, it counts as not having happened, and can happen again. Leave out for
   * what happens only once.
   */
  until?: Condition;
  /** What the script does then. It may change the mission. */
  then?: (state: MissionState) => void;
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
  for (const { name, when, until, then } of triggers) {
    if (story.happened[name] !== null && until?.(state)) story.happened[name] = null;
    if (story.happened[name] !== null || !when(state)) continue;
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

/** A number of seconds have passed since something happened, or since the mission started. */
export function after(seconds: number, name?: string): Condition {
  const ticks = secondsToTicks(seconds);
  return (state) => {
    const since = name === undefined ? 0 : tickOf(state, name);
    return since !== null && state.tick >= since + ticks;
  };
}

/**
 * True in one tick again and again: a number of seconds after something happened, and then
 * at every interval.
 */
export function every(interval: number, first: number, name: string): Condition {
  return (state) => {
    const since = tickOf(state, name);
    if (since === null) return false;
    const ticks = state.tick - since - secondsToTicks(first);
    return ticks >= 0 && ticks % secondsToTicks(interval) === 0;
  };
}

/**
 * How often `every` with the same numbers was true before this tick, for what differs from one time to
 * the next.
 */
export function turnOf(state: MissionState, name: string, first: number, interval: number): number {
  const since = state.tick - (tickOf(state, name) ?? state.tick) - secondsToTicks(first);
  return Math.floor(since / secondsToTicks(interval));
}

/** Any of the player's units is within a number of tiles of a place. */
export function unitNear({ x, y }: Point, tiles: number): Condition {
  return ({ units }) =>
    units.some((unit) => unit.faction === PLAYER && Math.hypot(unit.x - x, unit.y - y) <= tiles);
}

/** All of these are true. Asked in this order, and not further than the first that isn't. */
export function all(...conditions: Condition[]): Condition {
  return (state) => conditions.every((condition) => condition(state));
}

/** At least one of these is true. */
export function any(...conditions: Condition[]): Condition {
  return (state) => conditions.some((condition) => condition(state));
}

export function not(condition: Condition): Condition {
  return (state) => !condition(state);
}

/** A slab is on its feet and after somebody. */
export function slabProvoked({ units }: MissionState): boolean {
  return units.some(({ grazing }) => grazing?.mood === 'provoked');
}

/** No nipper is left on the map. */
export function noPackLeft({ packs }: MissionState): boolean {
  return packs.length === 0;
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

/** A building of a faction was destroyed in this tick. */
export const buildingLost =
  (faction: Faction, type: BuildingType): Condition =>
  (state) =>
    state.events.some(
      (event) =>
        event.type === 'destroyed' &&
        event.kind === 'building' &&
        event.faction === faction &&
        event.buildingType === type,
    );

export const repairBots = ({ units }: MissionState): Unit[] =>
  units.filter(({ faction, type }) => faction === PLAYER && type === 'repairBot');

/** The player's last repair bot was destroyed in this tick, which one that takes over a building isn't. */
export function lastBotLost(state: MissionState): boolean {
  return (
    repairBots(state).length === 0 &&
    state.events.some(
      (event) =>
        event.type === 'destroyed' &&
        event.kind === 'unit' &&
        event.faction === PLAYER &&
        event.unitType === 'repairBot',
    )
  );
}

/** The player sees a unit that isn't theirs, any or one of those that are wanted. */
export function unitSeen(wanted: (unit: Unit) => boolean = () => true): Condition {
  return (state) =>
    state.units.some(
      (unit) => unit.faction !== PLAYER && wanted(unit) && canSee(state, PLAYER, unit),
    );
}
