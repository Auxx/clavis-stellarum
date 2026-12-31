/**
 * What a mission that is started on its own can be played with (REQ-APP-010). It plays the campaign
 * up to that mission by the rules of a visit, so that those alone say what is possible.
 */
import type { Scenario } from '../scenarios/scenario';
import { type CampaignMission, turnsDownCityAttack, wayTo } from './missions';
import {
  ADVANCED_RESEARCH,
  type CampaignProgress,
  HUB_BUILDINGS,
  type HubBuilding,
  MINI_GAMES,
  type MiniGame,
  NEW_CAMPAIGN,
  offersOf,
  OPEN_FROM,
  type Research,
  RESEARCH,
  RESEARCH_BUILDINGS,
  standingBuildingsOf,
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

/** Every order of these in which each upgrade comes after its building, the only ones that work. */
const ordersOf = (jobs: readonly Job[]): Job[][] =>
  jobs.length === 0
    ? [[]]
    : jobs.flatMap((job, index) => {
        const others = jobs.filter((_, other) => other !== index);
        const tooSoon = job.upgrade && others.some((other) => other.building === job.building);
        return tooSoon ? [] : ordersOf(others).map((rest) => [job, ...rest]);
      });

/** The way to a mission and what it does to the city. */
interface Way {
  readonly missions: readonly CampaignMission[];
  /** Whether an attack on the city is turned down on it, which damages the building finished first. */
  readonly damages: boolean;
}

const ways = new Map<string, Way | undefined>();

/** Looked up once for each mission, because the dialog asks for it many times. */
function wayOf({ story, harder: isHarder }: Scenario): Way | undefined {
  const harder = isHarder === true;
  const key = `${story ?? ''} ${harder}`;
  if (!ways.has(key)) {
    const missions = wayTo({ mission: story, harder });
    ways.set(key, missions && { missions, damages: turnsDownCityAttack(missions) });
  }
  return ways.get(key);
}

/**
 * Whether no order of the builds can give this, because there aren't enough visits for the research,
 * or because something needs a building or an upgrade that isn't chosen. It only saves trying each
 * order in vain, which takes too long for the five builds of mission 9 (AC-APP-010.9).
 */
function isOutOfReach(way: Way, { research, buildings, upgrades, boost }: PlayTestState): boolean {
  const visits = Math.max(0, way.missions.length + 1 - OPEN_FROM.research);
  if (research.length > visits) return true;
  const has = (all: readonly HubBuilding[], needs: HubBuilding | null) =>
    needs === null || all.includes(needs);
  if (boost && !has(buildings, MINI_GAMES[boost])) return true;
  return !research.every((id) =>
    has(Object.hasOwn(ADVANCED_RESEARCH, id) ? upgrades : buildings, NEEDS[id]),
  );
}

/**
 * The visit before the mission, with this chosen. Undefined if no campaign can be like that. Only
 * the order in which things are built matters, because it says from when on there is their research.
 * Where the way there damages a building, one that wasn't chosen is built first to take it (D-5.27).
 */
export function progressWith(
  scenario: Scenario,
  state: PlayTestState,
): CampaignProgress | undefined {
  const way = wayOf(scenario);
  if (!way || isOutOfReach(way, state)) return undefined;
  const jobs: Job[] = [
    ...state.buildings.map((building) => ({ building, upgrade: false })),
    ...state.upgrades.map((building) => ({ building, upgrade: true })),
  ];
  const damaged: Job[] = [];
  if (way.damages) {
    const building = HUB_BUILDINGS.find((id) => !state.buildings.includes(id));
    if (!building) return undefined;
    damaged.push({ building, upgrade: false });
  }
  // One build in each visit before the last, from the first in which building is open.
  const builds = Math.max(0, way.missions.length - OPEN_FROM.building);
  if (jobs.length > 0 && damaged.length + jobs.length > builds) return undefined;
  for (const order of ordersOf(jobs)) {
    const progress = finished(played(way.missions, [...damaged, ...order], state), state);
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
  const standing = standingBuildingsOf(progress);
  // What was done in a building before it was damaged stays, but it isn't among the choices.
  const isFromStanding = (id: Research) => {
    const needs = NEEDS[id];
    return needs === null || standing.includes(needs);
  };
  if (!research.every(isFromStanding)) return undefined;
  if (!buildings.every((building) => standing.includes(building))) return undefined;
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
 * for a second building, from mission 6 on, where the player's buildings are what an attack on the city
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
 * fits beside it: first the upgrades go, then the buildings, in each the one chosen first (D-45.6,
 * D-45.7).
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
    const before = state.upgrades.filter((id) => id !== chosen && buildings.includes(id));
    for (let dropped = 0; dropped <= before.length; dropped++) {
      const upgrades = [...before.slice(dropped), ...(upgrade ? [chosen] : [])];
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
