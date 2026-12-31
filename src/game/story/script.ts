import type { MissionState } from '../mission';
import type { Outcome } from '../mission-result';
import { ARRIVAL_FEE_SCRIPT } from './arrival-fee';
import { ASSET_RECOVERY_SCRIPT } from './asset-recovery';
import { BIG_STRIKE_SCRIPT } from './big-strike';
import { COLLATERAL_SCRIPT } from './collateral';
import { DARK_EDGE_SCRIPT } from './dark-edge';
import { FIRST_INSTALMENT_SCRIPT } from './first-instalment';
import { FOUNDATION_SCRIPT } from './foundation';
import { advanceGoals, bringUpGoals, type GoalSteps, type GoalStore, MAX_GOALS } from './goals';
import { HOSTILE_TAKEOVER_SCRIPT } from './hostile-takeover';
import { HOT_EDGE_SCRIPT } from './hot-edge';
import { RUN_ON_THE_BANK_SCRIPT } from './run-on-the-bank';
import { SHOCK_TREATMENT_SCRIPT } from './shock-treatment';
import { SHORT_SUPPLY_SCRIPT } from './short-supply';
import { THROUGH_THE_GARDENS_SCRIPT } from './through-the-gardens';
import { type Condition, pullTriggers, type Trigger } from './triggers';

/**
 * How a mission with a story goes. It is code, so the mission state holds only its name
 * (A-1.13). Its functions work only from the state, so that a mission can be repeated.
 */
export interface MissionScript {
  goals: GoalSteps;
  /** When the mission is lost. */
  lost: Condition;
  /** What can happen on the way. Leave out for nothing. */
  triggers?: readonly Trigger[];
  /** The most time after the last goal for the last radio messages, in seconds. `VALUES.story.lastWords` if left out. */
  lastWords?: number;
}

/** How far the story of a mission has got. Plain data (A-1.13). */
export interface StoryState extends GoalStore {
  /** The name of the script in `SCRIPTS`. */
  script: string;
}

/** The scripts of the game, by name. */
export const SCRIPTS: Record<string, MissionScript> = {
  arrivalFee: ARRIVAL_FEE_SCRIPT,
  firstInstalment: FIRST_INSTALMENT_SCRIPT,
  foundation: FOUNDATION_SCRIPT,
  hotEdge: HOT_EDGE_SCRIPT,
  darkEdge: DARK_EDGE_SCRIPT,
  collateral: COLLATERAL_SCRIPT,
  hostileTakeover: HOSTILE_TAKEOVER_SCRIPT,
  runOnTheBank: RUN_ON_THE_BANK_SCRIPT,
  assetRecovery: ASSET_RECOVERY_SCRIPT,
  bigStrike: BIG_STRIKE_SCRIPT,
  shortSupply: SHORT_SUPPLY_SCRIPT,
  shockTreatment: SHOCK_TREATMENT_SCRIPT,
  throughTheGardens: THROUGH_THE_GARDENS_SCRIPT,
};

function scriptOf(name: string): MissionScript {
  const script = Object.hasOwn(SCRIPTS, name) ? SCRIPTS[name] : undefined;
  if (!script) throw new Error(`There is no mission script "${name}"`);
  return script;
}

/** Throws if a script can't be played: without goals, with too many at once, or with a name used twice. */
export function checkScript(name: string, { goals, triggers = [] }: MissionScript): void {
  if (goals.length === 0) throw new Error(`Mission script "${name}" has no goals`);
  for (const step of goals) {
    if (step.length === 0 || step.length > MAX_GOALS) {
      throw new Error(
        `Mission script "${name}" has ${step.length} goals at once, not 1 to ${MAX_GOALS}`,
      );
    }
  }
  const names = new Set<string>();
  for (const one of namesOf({ goals, triggers })) {
    if (names.has(one)) throw new Error(`Mission script "${name}" uses the name "${one}" twice`);
    names.add(one);
  }
}

/** The names of all that can happen: the goals, then the triggers. */
function namesOf({ goals, triggers = [] }: Pick<MissionScript, 'goals' | 'triggers'>): string[] {
  return [...goals.flat().map(({ id }) => id), ...triggers.map(({ name }) => name)];
}

/** Starts a story in a mission that is otherwise ready, so that its first goals can look at it. */
export function startStory(state: MissionState, name: string): void {
  const script = scriptOf(name);
  checkScript(name, script);
  const story: StoryState = {
    script: name,
    goals: [],
    step: 0,
    happened: Object.fromEntries(namesOf(script).map((one) => [one, null])),
    endsAt: null,
  };
  state.story = story;
  bringUpGoals(state, story, script.goals);
}

/**
 * Finds what has happened in the story at the end of a tick: first the goals, then the
 * triggers. Must run after everything destroyed is gone and everything finished has come
 * out, and before the mission is decided.
 */
export function advanceStory(state: MissionState): void {
  const { story } = state;
  if (!story) return;
  const script = scriptOf(story.script);
  advanceGoals(state, story, script.goals, script.lastWords);
  pullTriggers(state, story, script.triggers ?? []);
}

/**
 * How a mission with a story ends in this tick, if it does. After the last goal it can only
 * be won, once the last words were heard or their time is up.
 */
export function storyOutcome(state: MissionState, story: StoryState): Outcome | undefined {
  if (story.endsAt !== null) return state.tick >= story.endsAt ? 'won' : undefined;
  return scriptOf(story.script).lost(state) ? 'lost' : undefined;
}

/** Ends the last words in this tick. Ignored before the last goal is done. */
export function endLastWords({ story, tick }: MissionState): void {
  if (story && story.endsAt !== null) story.endsAt = tick;
}
