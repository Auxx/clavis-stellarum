import { secondsToTicks } from '../clock';
import type { MissionState } from '../mission';
import type { Point } from '../units/unit';
import { VALUES } from '../values';
import { type Condition, type HappenedStore, record } from './triggers';

/** The most goals the player has at once (AC-STO-003.1). */
export const MAX_GOALS = 3;

/** A number of a goal, or how to tell it for a mission whose harder version has another. It never changes in a mission. */
type ByVersion = number | ((state: MissionState) => number);
const numberIn = (state: MissionState, number: ByVersion): number =>
  typeof number === 'number' ? number : number(state);

/** A goal as a script has it: what it takes, and where it is. */
export type GoalRule = {
  /** Unlike that of any other goal or trigger of the script. */
  id: string;
  /** Where the goal is, in tiles, or null for nowhere. Asked again every tick until it is done. */
  place?: (state: MissionState) => Point | null;
  /** Further places that would do as well, for a goal that can be done at any of several. */
  otherPlaces?: (state: MissionState) => readonly Point[];
  /** Done too once this is true, whatever else it asks for (AC-WAR-011.10). */
  orOnce?: Condition;
} &
  /**
   * Done once this is true. It is also asked in the tick the goal comes up, before the
   * triggers of that tick, so "none of them are left" has to ask first whether they came.
   */
  (
    | { done: Condition }
    /** The same, and says how many harvesters are left on the way there (AC-WAR-008.8). */
    | { done: Condition; harvestersLeft: (state: MissionState) => number }
    /** Done once the player has the number needed. */
    | { count: (state: MissionState) => number; needed: ByVersion }
    /** Done at 100, of what is told in whole percent (AC-WAR-007.4). */
    | { percent: (state: MissionState) => number }
    /** Done this many seconds after it came up, or when the player ends the countdown if they can. */
    | { seconds: ByVersion; canEnd?: true }
  );

/** A goal of the player, as far as it has got. Plain data (A-1.13). */
export interface Goal {
  id: string;
  /** Once done, a goal stays done and nothing about it changes. */
  done: boolean;
  /** How many the player has of those needed, never more than that. Null for a goal without a count. */
  count: { now: number; needed: number } | null;
  /** How far it is, in whole percent. Left out for a goal that isn't told in percent. */
  percent?: number;
  /** How many of an opponent's harvesters are left. Left out for a goal that isn't about them. */
  harvestersLeft?: number;
  /** How long its countdown still runs. Null for a goal without one. */
  ticksLeft: number | null;
  /** Whether the player can end the countdown (AC-WAR-003.2). Left out if not. */
  canEnd?: true;
  /** In tiles. */
  place: Point | null;
  /** Further places that would do as well. None for most goals. */
  otherPlaces: Point[];
}

/** The part of the story that goals are kept in. */
export interface GoalStore extends HappenedStore {
  /** Every goal that has come up so far, the oldest first. */
  goals: Goal[];
  /** Which of the script's steps the player is at. The number of steps once all are done. */
  step: number;
  /** The tick in which the mission is won at the latest, or null before the last goal is done. */
  endsAt: number | null;
}

/** The goals of a script: those of one step come up together, once all of the one before are done. */
export type GoalSteps = readonly (readonly GoalRule[])[];

/** Brings up the goals of the step the player is at. Does nothing after the last step. */
export function bringUpGoals(state: MissionState, story: GoalStore, steps: GoalSteps): void {
  for (const rule of steps[story.step] ?? []) {
    const goal: Goal = {
      id: rule.id,
      done: false,
      count: null,
      ticksLeft: 'seconds' in rule ? secondsToTicks(numberIn(state, rule.seconds)) : null,
      ...('canEnd' in rule && { canEnd: true }),
      place: null,
      otherPlaces: [],
    };
    refresh(state, goal, rule);
    story.goals.push(goal);
  }
}

/** Brings the count and the place of a goal up to date. */
function refresh(state: MissionState, goal: Goal, rule: GoalRule): void {
  if ('count' in rule) {
    const needed = numberIn(state, rule.needed);
    goal.count = { now: Math.min(rule.count(state), needed), needed };
  }
  if ('percent' in rule) goal.percent = rule.percent(state);
  if ('harvestersLeft' in rule) goal.harvestersLeft = rule.harvestersLeft(state);
  // A copy, because the script may give a unit, which moves on.
  const place = rule.place?.(state);
  goal.place = place ? { x: place.x, y: place.y } : null;
  if (rule.otherPlaces) goal.otherPlaces = rule.otherPlaces(state).map(({ x, y }) => ({ x, y }));
}

/** Ends the countdown of a goal, which is then done in this tick. Ignored where the player can't. */
export function endCountdown({ story }: { story: GoalStore | null }, id: string): void {
  const goal = story?.goals.find((one) => one.id === id);
  if (goal?.canEnd && !goal.done) goal.ticksLeft = 0;
}

function isMet(state: MissionState, goal: Goal, rule: GoalRule): boolean {
  if (rule.orOnce?.(state)) return true;
  if ('done' in rule) return rule.done(state);
  if ('count' in rule) return goal.count !== null && goal.count.now >= goal.count.needed;
  if ('percent' in rule) return goal.percent === 100;
  return goal.ticksLeft === 0;
}

/**
 * Finds the goals that are done at the end of a tick. When all current ones are, the next
 * come up, and those that are already true are done in the same tick (AC-TUT-001.4). After
 * the last ones, the time for the last words begins, which is `lastWords` in seconds.
 */
export function advanceGoals(
  state: MissionState,
  story: GoalStore,
  steps: GoalSteps,
  lastWords: number = VALUES.story.lastWords,
): void {
  // Before new goals come up, so that a countdown doesn't lose the tick it comes up in.
  for (const goal of story.goals) {
    if (!goal.done && goal.ticksLeft) goal.ticksLeft--;
  }
  for (let rules = steps[story.step]; rules; rules = steps[story.step]) {
    // The goals of the current step are the last that came up.
    const current = story.goals.slice(-rules.length);
    rules.forEach((rule, index) => {
      const goal = current[index];
      if (!goal || goal.done) return;
      refresh(state, goal, rule);
      if (!isMet(state, goal, rule)) return;
      goal.done = true;
      record(state, story, goal.id);
    });
    if (current.some(({ done }) => !done)) return;
    story.step++;
    if (story.step === steps.length) {
      story.endsAt = state.tick + secondsToTicks(lastWords);
    }
    bringUpGoals(state, story, steps);
  }
}
