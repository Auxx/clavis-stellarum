/**
 * What a mission that is started on its own can be played with (REQ-APP-010). It plays the campaign
 * up to that mission by the rules of a visit, so that those alone say what is possible.
 */
import type { Scenario } from '../scenarios/scenario';
import { missionsAfter } from './missions';
import {
  type BasicResearch,
  type CampaignProgress,
  MINI_GAMES,
  type MiniGame,
  NEW_CAMPAIGN,
  offersOf,
  RESEARCH,
  RESEARCH_BUILDINGS,
  type ResearchBuilding,
  withBuilding,
  withMiniGameStarted,
  withMiniGameWon,
  withMissionWon,
  withResearch,
} from './visit';

/** What a player has at the start of the mission. The upgrades and advanced research of mission 6 come with plan 0.6.0-13. */
export interface PlayTestState {
  readonly research: readonly BasicResearch[];
  /** The finished one. */
  readonly building: ResearchBuilding | null;
  readonly boost: MiniGame | null;
}

/** What there is to choose from. */
export interface PlayTestOptions {
  readonly research: readonly BasicResearch[];
  readonly buildings: readonly ResearchBuilding[];
  readonly boosts: readonly MiniGame[];
}

const NOTHING: PlayTestState = { research: [], building: null, boost: null };
const ALL_RESEARCH = Object.keys(RESEARCH) as BasicResearch[];
const ALL_BOOSTS = Object.keys(MINI_GAMES) as MiniGame[];

/** The visit before the mission, with this chosen. Undefined if no campaign can be like that. */
export function progressWith(
  scenario: Scenario,
  state: PlayTestState,
): CampaignProgress | undefined {
  // Which missions were won before doesn't change what can be chosen, so any way there will do.
  const ways = [NEW_CAMPAIGN];
  for (let progress = ways.shift(); progress; progress = ways.shift()) {
    const visit = withResearchOf(progress, state);
    const offered = missionsAfter(visit.statements.map(({ mission }) => mission));
    const { story, harder = false } = scenario;
    if (offered.some((other) => other.mission === story && other.harder === harder)) {
      return finished(visit, state);
    }
    const built = state.building ? withBuilding(visit, state.building) : visit;
    for (const { mission } of offered) {
      const won = withMissionWon(built, mission);
      ways.push({ ...won, statements: [...won.statements, { mission }] });
    }
  }
  return undefined;
}

/**
 * Does the first research of this visit that is still missing. The first is as good as any, because
 * whatever one visit offers, the later ones offer too.
 */
function withResearchOf(progress: CampaignProgress, { research }: PlayTestState): CampaignProgress {
  const offered = offersOf(progress).research;
  const next = research.find((id) => offered.includes(id));
  return next ? withResearch(progress, next) : progress;
}

/** Wins the boost in the last visit, and sees whether there was time for everything. */
function finished(
  progress: CampaignProgress,
  { research, building, boost }: PlayTestState,
): CampaignProgress | undefined {
  const known = progress.research.length + (progress.visit.research ? 1 : 0);
  if (known < research.length) return undefined;
  if (building && !progress.buildings.includes(building)) return undefined;
  if (!boost) return progress;
  const started = withMiniGameStarted(progress, boost);
  return started === progress ? undefined : withMiniGameWon(started);
}

const isPossible = (scenario: Scenario, state: PlayTestState) =>
  progressWith(scenario, state) !== undefined;

/** What can be chosen with the building of this state, also in place of what is chosen now. */
export function playTestOptionsOf(
  scenario: Scenario,
  { building }: PlayTestState,
): PlayTestOptions {
  const base = { ...NOTHING, building };
  return {
    research: ALL_RESEARCH.filter((id) => isPossible(scenario, { ...base, research: [id] })),
    buildings: RESEARCH_BUILDINGS.filter((id) =>
      isPossible(scenario, { ...NOTHING, building: id }),
    ),
    boosts: ALL_BOOSTS.filter((boost) => isPossible(scenario, { ...base, boost })),
  };
}

/**
 * What the choice starts with: as much of the research that needs no building as fits
 * (AC-APP-010.4). Undefined if there is nothing to choose, as in the first two missions and in
 * whatever isn't a mission of the campaign (AC-APP-010.1).
 */
export function firstStateOf(scenario: Scenario): PlayTestState | undefined {
  const { research, buildings, boosts } = playTestOptionsOf(scenario, NOTHING);
  if (research.length + buildings.length + boosts.length === 0) return undefined;
  return research.reduce<PlayTestState>((state, id) => {
    const more = { ...state, research: [...state.research, id] };
    return isPossible(scenario, more) ? more : state;
  }, NOTHING);
}

/** Adds a research in place of one that it isn't possible with, or takes it away again. */
export function withPlayTestResearch(
  scenario: Scenario,
  state: PlayTestState,
  id: BasicResearch,
): PlayTestState {
  const without = (gone: BasicResearch) => state.research.filter((other) => other !== gone);
  if (state.research.includes(id)) return { ...state, research: without(id) };
  const ways = [state.research, ...state.research.map(without)];
  const fitting = ways
    .map((others) => ({ ...state, research: [...others, id] }))
    .find((other) => isPossible(scenario, other));
  return fitting ?? state;
}

/** Changes the building, which takes away what belongs to the one before (AC-APP-010.3). */
export function withPlayTestBuilding(
  { research, boost }: PlayTestState,
  building: ResearchBuilding | null,
): PlayTestState {
  const stays = (needs: ResearchBuilding | null) => needs === null || needs === building;
  return {
    research: research.filter((id) => stays(RESEARCH[id])),
    building,
    boost: boost && stays(MINI_GAMES[boost]) ? boost : null,
  };
}

export function withPlayTestBoost(state: PlayTestState, boost: MiniGame | null): PlayTestState {
  return { ...state, boost };
}
