import { buildingsOf } from './buildings/queries';
import { TICK_RATE } from './clock';
import type { Side } from './faction';
import type { MissionState } from './mission';
import { storyOutcome } from './story/script';

/** How a mission ended (AC-MIS-003.1, 003.2). */
export type Outcome = 'won' | 'lost';

/** What is shown when the mission is over (AC-MIS-003.3). Plain data (A-1.13). */
export interface MissionResult {
  outcome: Outcome;
  /** How many ticks the mission lasted. */
  ticks: number;
  /** The flares that began during the mission, over or not, which the statement charges for. */
  flares: number;
  /** The player's units that were destroyed. */
  unitsLost: number;
  /** Units of red and animals that were destroyed. */
  enemiesDestroyed: number;
}

/** Which of the two conditions can end the mission. A condition the mission never had can't come true. */
export interface Judged {
  /** Red started with a camp centre, so that destroying the last of them wins. */
  win: boolean;
  /** The player started with a camp centre or a mobile camp, so that losing the last of them loses. */
  lose: boolean;
}

/** The part of the mission state that how it ends needs. */
export interface ResultStore {
  /** How many units of each side have been destroyed, by any cause. */
  destroyed: Record<Side, number>;
  judged: Judged;
  /** How many flares have begun. */
  flaresBegun: number;
  /** Set on the tick that decides the mission, and never changed afterwards. */
  result: MissionResult | undefined;
}

/** What a mission starts with in the part of the state that how it ends needs. */
export function createResultStore(): ResultStore {
  return {
    destroyed: { blue: 0, red: 0, wildlife: 0 },
    judged: { win: false, lose: false },
    flaresBegun: 0,
    result: undefined,
  };
}

/** The seconds of mission time a result took. */
export function resultTime({ ticks }: Pick<MissionResult, 'ticks'>): number {
  return ticks / TICK_RATE;
}

/** The player has a camp centre, finished or rising, or a mobile camp, or one that is being built. */
function playerHasCamp(state: MissionState): boolean {
  if (buildingsOf(state, 'blue', 'campCentre').length > 0) return true;
  if (state.units.some(({ faction, type }) => faction === 'blue' && type === 'mobileCamp')) {
    return true;
  }
  // The first in a queue is the one in progress. One that waits behind another isn't started.
  return state.buildings.some(
    ({ faction, finished, health, production }) =>
      faction === 'blue' && finished && health > 0 && production?.queue[0] === 'mobileCamp',
  );
}

/**
 * Called once the mission has a camp to win or lose by: sets what can end it from what
 * the mission starts with, so that a development scenario without a camp never ends.
 */
export function startJudging(state: MissionState): void {
  state.judged = {
    win: buildingsOf(state, 'red', 'campCentre').length > 0,
    lose: playerHasCamp(state),
  };
}

/** Adds the units destroyed in this tick to the counts. Each is destroyed once, and has one event. */
export function countDestroyedUnits(state: MissionState): void {
  for (const event of state.events) {
    if (event.type === 'destroyed' && event.kind === 'unit') state.destroyed[event.faction]++;
  }
}

/**
 * Counts a flare in the tick it starts, which each flare does once, however it was planned.
 * At the end of the tick, the flare that started in it is still the one that is planned.
 */
export function countBegunFlares(state: MissionState): void {
  if (state.flare?.startTick === state.tick) state.flaresBegun++;
}

/** How a mission without a story ends in this tick, if it does (REQ-MIS-003). */
function campOutcome(state: MissionState): Outcome | undefined {
  if (state.judged.win && buildingsOf(state, 'red', 'campCentre').length === 0) return 'won';
  if (state.judged.lose && !playerHasCamp(state)) return 'lost';
  return undefined;
}

/**
 * Decides the mission at the end of a tick, after everything destroyed is gone and
 * everything finished has come out, so that it sees how the tick ended. If both sides meet
 * their condition in the same tick, the player wins _(My call.)_ (D-30.3). A mission with a
 * story ends by its script (AC-TUT-001.3).
 */
export function decideResult(state: MissionState): void {
  if (state.result) return;
  const outcome = state.story ? storyOutcome(state, state.story) : campOutcome(state);
  if (!outcome) return;
  state.result = {
    outcome,
    ticks: state.tick,
    flares: state.flaresBegun,
    unitsLost: state.destroyed.blue,
    enemiesDestroyed: state.destroyed.red + state.destroyed.wildlife,
  };
}
