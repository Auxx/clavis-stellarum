/**
 * What a mission that is started on its own can be played with (REQ-APP-010). It plays the campaign
 * up to that mission by the rules of a visit, so that those alone say what is possible.
 */
import type { Scenario } from '../scenarios/scenario';
import { type CampaignMission, missionsAfter, type OfferedMission } from './missions';
import {
  ADVANCED_RESEARCH,
  type CampaignProgress,
  HUB_BUILDINGS,
  type HubBuilding,
  MINI_GAMES,
  type MiniGame,
  NEW_CAMPAIGN,
  offersOf,
  type Research,
  RESEARCH,
  RESEARCH_BUILDINGS,
  withBuilding,
  withMiniGameStarted,
  withMiniGameWon,
  withMissionWon,
  withResearch,
  withUpgrade,
} from './visit';

/** What a player has at the start of the mission. */
export interface PlayTestState {
  readonly research: readonly Research[];
  /** The finished ones, in the order in which they were chosen. */
  readonly buildings: readonly HubBuilding[];
  /** Those of them that have their upgrade. */
  readonly upgrades: readonly HubBuilding[];
  readonly boost: MiniGame | null;
}

/** What there is to choose from. */
export interface PlayTestOptions {
  readonly research: readonly Research[];
  readonly buildings: readonly HubBuilding[];
  readonly upgrades: readonly HubBuilding[];
  readonly boosts: readonly MiniGame[];
}

const NOTHING: PlayTestState = { research: [], buildings: [], upgrades: [], boost: null };
const NEEDS = { ...RESEARCH, ...ADVANCED_RESEARCH };
const ALL_RESEARCH = Object.keys(NEEDS) as Research[];
const ALL_BOOSTS = Object.keys(MINI_GAMES) as MiniGame[];

/** A building or an upgrade that a visit is to build. */
interface Job {
  readonly building: HubBuilding;
  readonly upgrade: boolean;
}

/**
 * The missions to win to have this one on offer. Which they were doesn't change what can be chosen,
 * so the shortest way will do. Undefined if the campaign doesn't have the mission.
 */
function wayTo({ story, harder }: Scenario): readonly CampaignMission[] | undefined {
  const isIt = (other: OfferedMission) =>
    other.mission === story && other.harder === (harder === true);
  const ways: CampaignMission[][] = [[]];
  for (let won = ways.shift(); won; won = ways.shift()) {
    const offered = missionsAfter(won);
    if (offered.some(isIt)) return won;
    ways.push(...offered.map(({ mission }) => [...won, mission]));
  }
  return undefined;
}

/** Every order of these. */
const ordersOf = <T>(all: readonly T[]): T[][] =>
  all.length === 0
    ? [[]]
    : all.flatMap((one, index) =>
        ordersOf(all.filter((_, other) => other !== index)).map((rest) => [one, ...rest]),
      );

/**
 * The visit before the mission, with this chosen. Undefined if no campaign can be like that. Only
 * the order in which things are built matters, because it says from when on there is their research.
 */
export function progressWith(
  scenario: Scenario,
  state: PlayTestState,
): CampaignProgress | undefined {
  const way = wayTo(scenario);
  if (!way) return undefined;
  const jobs: Job[] = [
    ...state.buildings.map((building) => ({ building, upgrade: false })),
    ...state.upgrades.map((building) => ({ building, upgrade: true })),
  ];
  for (const order of ordersOf(jobs)) {
    const progress = finished(played(way, order, state), state);
    if (progress) return progress;
  }
  return undefined;
}

/**
 * Wins these missions, building each job in the first visit that can. Sooner is never worse, because
 * what it adds is then there for longer.
 */
function played(
  way: readonly CampaignMission[],
  jobs: readonly Job[],
  state: PlayTestState,
): CampaignProgress {
  let progress = NEW_CAMPAIGN;
  let next = 0;
  for (const mission of way) {
    let visit = withResearchOf(progress, state);
    const job = jobs[next];
    if (job) {
      const built = (job.upgrade ? withUpgrade : withBuilding)(visit, job.building);
      if (built !== visit) next++;
      visit = built;
    }
    const won = withMissionWon(visit, mission);
    progress = { ...won, statements: [...won.statements, { mission }] };
  }
  return withResearchOf(progress, state);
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
  { research, buildings, upgrades, boost }: PlayTestState,
): CampaignProgress | undefined {
  const known = progress.research.length + (progress.visit.research ? 1 : 0);
  if (known < research.length) return undefined;
  if (!buildings.every((building) => progress.buildings.includes(building))) return undefined;
  if (!upgrades.every((building) => progress.upgrades.includes(building))) return undefined;
  if (!boost) return progress;
  const started = withMiniGameStarted(progress, boost);
  return started === progress ? undefined : withMiniGameWon(started);
}

const isPossible = (scenario: Scenario, state: PlayTestState) =>
  progressWith(scenario, state) !== undefined;

/**
 * What can be chosen with the buildings of this state, also in place of what is chosen now. The bar
 * gives nothing to a mission and its upgrade even less, so it is offered only where there is room
 * for a second building, in mission 6, where the player's buildings are what an attack on the city
 * goes for (D-56.3).
 */
export function playTestOptionsOf(
  scenario: Scenario,
  { buildings, upgrades }: PlayTestState,
): PlayTestOptions {
  const base = { ...NOTHING, buildings, upgrades };
  const upgradable = RESEARCH_BUILDINGS.filter((id) =>
    isPossible(scenario, { ...NOTHING, buildings: [id], upgrades: [id] }),
  );
  const offered: readonly HubBuilding[] =
    upgradable.length > 0 ? HUB_BUILDINGS : RESEARCH_BUILDINGS;
  return {
    research: ALL_RESEARCH.filter((id) => isPossible(scenario, { ...base, research: [id] })),
    buildings: offered.filter((id) => isPossible(scenario, { ...NOTHING, buildings: [id] })),
    upgrades: upgradable,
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
  id: Research,
): PlayTestState {
  const without = (gone: Research) => state.research.filter((other) => other !== gone);
  if (state.research.includes(id)) return { ...state, research: without(id) };
  const ways = [state.research, ...state.research.map(without)];
  const fitting = ways
    .map((others) => ({ ...state, research: [...others, id] }))
    .find((other) => isPossible(scenario, other));
  return fitting ?? state;
}

/**
 * The state with these buildings and upgrades. What belongs to a building that is gone goes with it
 * (AC-APP-010.3).
 */
function rebuilt(
  scenario: Scenario,
  { research, boost }: PlayTestState,
  buildings: readonly HubBuilding[],
  upgrades: readonly HubBuilding[],
): PlayTestState {
  const stays = (needs: HubBuilding | null) => needs === null || buildings.includes(needs);
  const kept = research.filter(
    (id) =>
      stays(NEEDS[id]) &&
      (!Object.hasOwn(ADVANCED_RESEARCH, id) || upgrades.some((other) => other === NEEDS[id])),
  );
  const state: PlayTestState = {
    research: [],
    buildings,
    upgrades,
    boost: boost && stays(MINI_GAMES[boost]) ? boost : null,
  };
  return kept.reduce((now, id) => {
    const more = { ...now, research: [...now.research, id] };
    return isPossible(scenario, more) ? more : now;
  }, state);
}

/**
 * The state with one of these buildings and upgrades that is new, and as much of what was there as
 * fits beside it: first the upgrade goes, then the building that was chosen first (D-45.6).
 */
function madeWay(
  scenario: Scenario,
  state: PlayTestState,
  chosen: HubBuilding,
  upgrade: boolean,
): PlayTestState {
  const others = state.buildings.filter((id) => id !== chosen);
  for (let gone = 0; gone <= others.length; gone++) {
    const left = others.slice(gone);
    const buildings = state.buildings.filter((id) => id === chosen || left.includes(id));
    if (!buildings.includes(chosen)) buildings.push(chosen);
    const before = state.upgrades.filter((id) => buildings.includes(id));
    for (const upgrades of upgrade ? [[chosen]] : [before, []]) {
      if (isPossible(scenario, { ...NOTHING, buildings, upgrades })) {
        return rebuilt(scenario, state, buildings, upgrades);
      }
    }
  }
  return state;
}

/** Adds a building, or takes it away again. */
export function withPlayTestBuilding(
  scenario: Scenario,
  state: PlayTestState,
  building: HubBuilding,
): PlayTestState {
  if (!state.buildings.includes(building)) return madeWay(scenario, state, building, false);
  const without = (all: readonly HubBuilding[]) => all.filter((id) => id !== building);
  return rebuilt(scenario, state, without(state.buildings), without(state.upgrades));
}

/** Upgrades a building, which also adds it, or takes the upgrade away again. */
export function withPlayTestUpgrade(
  scenario: Scenario,
  state: PlayTestState,
  building: HubBuilding,
): PlayTestState {
  if (!state.upgrades.includes(building)) return madeWay(scenario, state, building, true);
  const upgrades = state.upgrades.filter((id) => id !== building);
  return rebuilt(scenario, state, state.buildings, upgrades);
}

export function withoutPlayTestBuildings(scenario: Scenario, state: PlayTestState): PlayTestState {
  return rebuilt(scenario, state, [], []);
}

export function withPlayTestBoost(state: PlayTestState, boost: MiniGame | null): PlayTestState {
  return { ...state, boost };
}
